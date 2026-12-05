import { z } from "zod";
export const id = z.string().uuid();
export const role = z.enum(["gm","player","display"]);
export type Role = z.infer<typeof role>;
export type Principal = { id: string; role: Role };
export const entityKind = z.enum(["npc","character","deity","pantheon","faction","location","quest","event","item","lore"]);
export const visibility = z.enum(["gm","public"]);
export const entityInput = z.object({kind:entityKind,name:z.string().trim().min(1).max(120),description:z.string().max(12000),visibility}).strict();
export const relationInput = z.object({from:id,to:id,label:z.string().trim().min(1).max(80),visibility}).strict();
export const sides = z.union([z.literal(4),z.literal(6),z.literal(8),z.literal(10),z.literal(12),z.literal(20),z.literal(100)]);
export const abilityKeys=["str","dex","con","int","wis","cha"] as const;
export type Ability=typeof abilityKeys[number];
export const abilitiesSchema=z.object({str:z.number().int().min(1).max(30),dex:z.number().int().min(1).max(30),con:z.number().int().min(1).max(30),int:z.number().int().min(1).max(30),wis:z.number().int().min(1).max(30),cha:z.number().int().min(1).max(30)}).strict();
export const skillKeys=["acrobatics","animalHandling","arcana","athletics","deception","history","insight","intimidation","investigation","medicine","nature","perception","performance","persuasion","religion","sleightOfHand","stealth","survival"] as const;
export type Skill=typeof skillKeys[number];
export const sheetInput=z.object({name:z.string().trim().min(1).max(120),ruleset:z.enum(["dnd5e-2014","dnd5e-2024"]),owner:z.enum(["gm","player"]),level:z.number().int().min(1).max(20),className:z.string().max(120),abilities:abilitiesSchema,skills:z.record(z.enum(skillKeys),z.union([z.literal(0),z.literal(1),z.literal(2)])),savingThrows:z.array(z.enum(abilityKeys)).max(6),hp:z.number().int().min(0).max(10000),maxHp:z.number().int().min(1).max(10000),armorClass:z.number().int().min(0).max(100),speed:z.number().int().min(0).max(500),inventory:z.array(z.string().trim().min(1).max(200)).max(200),spells:z.array(z.string().trim().min(1).max(200)).max(200),notes:z.string().max(12000)}).strict().refine(s=>s.hp<=s.maxHp,{message:"HP exceeds maximum"});
export type SheetInput=z.infer<typeof sheetInput>;
export type Character=SheetInput & {id:string;revision:number};
export const tokenInput=z.object({name:z.string().trim().min(1).max(80),x:z.number().int().min(0).max(19),y:z.number().int().min(0).max(13),owner:z.enum(["gm","player"]),hidden:z.boolean(),actorId:id.optional()}).strict();
export const commandSchema=z.discriminatedUnion("type",[
 z.object({type:z.literal("character.create"),id,sheet:sheetInput}).strict(),
 z.object({type:z.literal("character.update"),id,actorId:id,revision:z.number().int().nonnegative(),sheet:sheetInput}).strict(),
 z.object({type:z.literal("token.move"),id,tokenId:id,revision:z.number().int().nonnegative(),x:z.number().int().min(0).max(19),y:z.number().int().min(0).max(13)}).strict(),
 z.object({type:z.literal("token.create"),id,token:tokenInput}).strict(),
 z.object({type:z.literal("tile.paint"),id,x:z.number().int().min(0).max(19),y:z.number().int().min(0).max(13),terrain:z.enum(["stone","grass","water","wall","empty"])}).strict(),
 z.object({type:z.literal("dice.roll"),id,sides,count:z.number().int().min(1).max(20),modifier:z.number().int().min(-100).max(100),private:z.boolean()}).strict(),
 z.object({type:z.literal("draft.approve"),id,draftId:id}).strict(),
 z.object({type:z.literal("draft.discard"),id,draftId:id}).strict(),
 z.object({type:z.literal("world.create"),id,entity:entityInput}).strict(),
 z.object({type:z.literal("world.link"),id,relation:relationInput}).strict()
]);
export type Command=z.infer<typeof commandSchema>;
export type EntityInput=z.infer<typeof entityInput>;
export type Entity=EntityInput & {id:string};
export type Relation=z.infer<typeof relationInput> & {id:string};
export type Token=z.infer<typeof tokenInput> & {id:string;revision:number};
export type Tile={x:number;y:number;terrain:"stone"|"grass"|"water"|"wall"};
export type Roll={id:string;by:string;sides:number;values:number[];modifier:number;total:number;private:boolean;at:string};
export type Draft={id:string;entity:EntityInput;createdAt:string};
export type Snapshot={sequence:number;tokens:Token[];characters:Character[];tiles:Tile[];rolls:Roll[];entities:Entity[];relations:Relation[];drafts:Draft[]};
export type Receipt={ok:true;sequence:number;resourceId?:string};

export const contentKinds=["spell","creature","item","class","species","background","feat","condition","rule"] as const;
export type ContentKind=typeof contentKinds[number];
export const compendiumEntrySchema=z.object({id:z.string().min(1).max(300),kind:z.enum(contentKinds),edition:z.enum(["dnd5e-2014","dnd5e-2024"]),name:z.string().min(1).max(300),nameRu:z.string().max(300).optional(),description:z.string().max(100000),source:z.object({document:z.string().min(1).max(300),url:z.string().url(),license:z.literal("CC-BY-4.0"),attribution:z.string().min(1).max(3000)}).strict(),data:z.record(z.unknown())}).strict();
export type CompendiumEntry=z.infer<typeof compendiumEntrySchema>;
export const compendiumPackSchema=z.object({version:z.literal(1),entries:z.array(compendiumEntrySchema).max(30000)}).strict();
