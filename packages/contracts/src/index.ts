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
export const tokenInput=z.object({name:z.string().trim().min(1).max(80),x:z.number().int().min(0).max(19),y:z.number().int().min(0).max(13),owner:z.enum(["gm","player"]),hidden:z.boolean()}).strict();
export const commandSchema=z.discriminatedUnion("type",[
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
export type Snapshot={sequence:number;tokens:Token[];tiles:Tile[];rolls:Roll[];entities:Entity[];relations:Relation[];drafts:Draft[]};
export type Receipt={ok:true;sequence:number;resourceId?:string};
