import type {DiceGroup} from "./dice.js";
export {parseDiceFormula,evaluateDiceFormula} from "./dice.js";
export type {DiceGroup,DiceTerm,ParsedFormula} from "./dice.js";
import { z } from "zod";
export const id = z.string().uuid();
export const role = z.enum(["gm","player","display"]);
export type Role = z.infer<typeof role>;
export type Principal = { id: string; role: Role };
export const ownerSchema=z.string().regex(/^(gm|player|player:[a-z0-9][a-z0-9_-]{0,39})$/);
export type Owner= z.infer<typeof ownerSchema>;
export const entityKind = z.enum(["npc","character","deity","pantheon","faction","location","quest","event","item","lore","journal"]);
export const visibility = z.enum(["gm","public"]);
export const entityInput = z.object({kind:entityKind,name:z.string().trim().min(1).max(120),description:z.string().max(12000),visibility,date:z.string().max(80).optional(),status:z.enum(["planned","active","completed","failed"]).optional()}).strict();
export const relationInput = z.object({from:id,to:id,label:z.string().trim().min(1).max(80),visibility}).strict();
export const sides = z.union([z.literal(4),z.literal(6),z.literal(8),z.literal(10),z.literal(12),z.literal(20),z.literal(100)]);
export const abilityKeys=["str","dex","con","int","wis","cha"] as const;
export type Ability=typeof abilityKeys[number];
export const abilitiesSchema=z.object({str:z.number().int().min(1).max(30),dex:z.number().int().min(1).max(30),con:z.number().int().min(1).max(30),int:z.number().int().min(1).max(30),wis:z.number().int().min(1).max(30),cha:z.number().int().min(1).max(30)}).strict();
export const skillKeys=["acrobatics","animalHandling","arcana","athletics","deception","history","insight","intimidation","investigation","medicine","nature","perception","performance","persuasion","religion","sleightOfHand","stealth","survival"] as const;
export type Skill=typeof skillKeys[number];
export const damageTypes=["acid","bludgeoning","cold","fire","force","lightning","necrotic","piercing","poison","psychic","radiant","slashing","thunder"] as const;
export type DamageType=typeof damageTypes[number];
export const conditionKeys=["blinded","charmed","deafened","frightened","grappled","incapacitated","invisible","paralyzed","petrified","poisoned","prone","restrained","stunned","unconscious"] as const;
export const slotSchema=z.object({level:z.number().int().min(1).max(9),max:z.number().int().min(0).max(20),used:z.number().int().min(0).max(20)}).strict().refine(s=>s.used<=s.max);
export const resourceSchema=z.object({key:z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),name:z.string().trim().min(1).max(80),max:z.number().int().min(0).max(1000),used:z.number().int().min(0).max(1000),reset:z.enum(["short","long","manual"])}).strict().refine(r=>r.used<=r.max);
export const hitDieSides=z.union([z.literal(6),z.literal(8),z.literal(10),z.literal(12)]);
export type HitDieSides=z.infer<typeof hitDieSides>;
export const hitDicePoolSchema=z.object({sides:hitDieSides,max:z.number().int().min(0).max(20),used:z.number().int().min(0).max(20)}).strict().refine(d=>d.used<=d.max);
export type HitDicePool=z.infer<typeof hitDicePoolSchema>;
export const hitDiceSelectionSchema=z.array(z.object({sides:hitDieSides,count:z.number().int().min(1).max(20)}).strict()).min(1).max(4).refine(a=>new Set(a.map(x=>x.sides)).size===a.length&&a.reduce((n,x)=>n+x.count,0)<=20);
export function summarizeHitDice(pools:readonly HitDicePool[]):HitDicePool{
 return {sides:pools[0]?.sides??8,max:pools.reduce((n,p)=>n+p.max,0),used:pools.reduce((n,p)=>n+p.used,0)};
}
/** Reconfigure capacities without silently restoring spent dice when size changes. */
export function reconcileHitDice(previous:readonly HitDicePool[],capacities:readonly {sides:HitDieSides;count:number}[]):HitDicePool[]{
 const pools=capacities.map(h=>({sides:h.sides,max:h.count,used:Math.min(h.count,previous.find(p=>p.sides===h.sides)?.used??0)})).sort((a,b)=>a.sides-b.sides);
 let remaining=Math.min(summarizeHitDice(previous).used,summarizeHitDice(pools).max)-summarizeHitDice(pools).used;
 for(const p of pools){const extra=Math.min(remaining,p.max-p.used);p.used+=extra;remaining-=extra}
 return pools;
}
export const vitalsSchema=z.object({temporaryHp:z.number().int().min(0).max(10000),deathSuccesses:z.number().int().min(0).max(3),deathFailures:z.number().int().min(0).max(3),stable:z.boolean(),dead:z.boolean(),concentrating:z.string().max(120),exhaustion:z.number().int().min(0).max(6),conditions:z.array(z.enum(conditionKeys)).max(14),resistances:z.array(z.enum(damageTypes)).max(13),immunities:z.array(z.enum(damageTypes)).max(13),vulnerabilities:z.array(z.enum(damageTypes)).max(13),slots:z.array(slotSchema).max(9),resources:z.array(resourceSchema).max(30),hitDice:hitDicePoolSchema,hitDicePools:z.array(hitDicePoolSchema).min(1).max(4).optional()}).strict().refine(v=>new Set(v.slots.map(s=>s.level)).size===v.slots.length&&new Set(v.resources.map(r=>r.key)).size===v.resources.length,{message:"Duplicate resource or spell slot"}).refine(v=>{if(!v.hitDicePools)return true;const p=v.hitDicePools,h=summarizeHitDice(p);return new Set(p.map(x=>x.sides)).size===p.length&&p.every(x=>x.max>0)&&h.max<=20&&h.max===v.hitDice.max&&h.used===v.hitDice.used&&h.sides===v.hitDice.sides},{message:"Invalid mixed hit dice or inconsistent legacy aggregate"});
export type Vitals=z.infer<typeof vitalsSchema>;
export const defaultVitals=():Vitals=>({temporaryHp:0,deathSuccesses:0,deathFailures:0,stable:false,dead:false,concentrating:"",exhaustion:0,conditions:[],resistances:[],immunities:[],vulnerabilities:[],slots:[],resources:[],hitDice:{sides:8,max:0,used:0}});
export const actionCostSchema=z.enum(["action","bonus","reaction"]);
export type ActionCost=z.infer<typeof actionCostSchema>;
export const combatCostRefSchema=z.object({sceneId:id,combatId:id,tokenId:id,round:z.number().int().min(1),economyRevision:z.number().int().nonnegative()}).strict();
export type CombatCostRef=z.infer<typeof combatCostRefSchema>;
export const attackProfileSchema=z.object({key:z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),name:z.string().trim().min(1).max(80),ability:z.enum(abilityKeys),proficient:z.boolean(),attackBonus:z.number().int().min(-20).max(20),damageCount:z.number().int().min(1).max(10),damageSides:z.union([z.literal(4),z.literal(6),z.literal(8),z.literal(10),z.literal(12)]),damageBonus:z.number().int().min(-20).max(100),addAbilityToDamage:z.boolean(),damageType:z.enum(damageTypes),actionCost:actionCostSchema.optional()}).strict();
export type AttackProfile=z.infer<typeof attackProfileSchema>;
export const classKeys=["barbarian","bard","cleric","druid","fighter","monk","paladin","ranger","rogue","sorcerer","warlock","wizard"] as const;
export type ClassKey=typeof classKeys[number];
export const classLevelSchema=z.object({key:z.enum(classKeys),level:z.number().int().min(1).max(20),subclass:z.string().max(120),thirdCaster:z.boolean().default(false)}).strict().refine(c=>!c.thirdCaster||(["fighter","rogue"].includes(c.key)&&c.level>=3),{message:"Third caster requires fighter/rogue level 3+"});
export type ClassLevel=z.infer<typeof classLevelSchema>;
const customKey=z.string().regex(/^[a-z][a-z0-9_]{0,39}$/).refine(k=>!["constructor","prototype"].includes(k));
const customNumber=z.number().finite().min(-1000000).max(1000000);
// Optional presentation metadata only; no executable markup or changes to value semantics.
const customFieldBase={key:customKey,label:z.string().trim().min(1).max(80),section:z.string().trim().min(1).max(60).optional(),span:z.enum(["half","full"]).optional()};
export const customFieldSchema=z.discriminatedUnion("kind",[
 z.object({...customFieldBase,kind:z.literal("text")}).strict(),
 z.object({...customFieldBase,kind:z.literal("number")}).strict(),
 z.object({...customFieldBase,kind:z.literal("checkbox")}).strict(),
 z.object({...customFieldBase,kind:z.literal("calculated"),base:customNumber,terms:z.array(z.object({field:customKey,multiplier:z.number().finite().min(-100).max(100)}).strict()).max(12)}).strict()
]);
export const sheetTemplateInput=z.object({name:z.string().trim().min(1).max(100),fields:z.array(customFieldSchema).min(1).max(40)}).strict().superRefine((t,ctx)=>{
 const numeric=new Set(t.fields.filter(f=>f.kind==="number").map(f=>f.key));
 if(new Set(t.fields.map(f=>f.key)).size!==t.fields.length)ctx.addIssue({code:z.ZodIssueCode.custom,message:"Duplicate field key"});
 if(t.fields.some(f=>f.kind==="calculated"&&f.terms.some(term=>!numeric.has(term.field))))ctx.addIssue({code:z.ZodIssueCode.custom,message:"Formula must reference numeric input fields"});
});
export type SheetTemplateInput=z.infer<typeof sheetTemplateInput>;
export type SheetTemplate=SheetTemplateInput&{id:string;revision:number};
export type CustomField=z.infer<typeof customFieldSchema>;
export const customValuesSchema=z.record(customKey,z.union([z.string().max(2000),customNumber,z.boolean()])).refine(v=>Object.keys(v).length<=40);
export type CustomValues=z.infer<typeof customValuesSchema>;
export function customFieldValue(field:CustomField,values:CustomValues):string|number|boolean{
 if(field.kind==="calculated")return field.terms.reduce((n,t)=>n+(typeof values[t.field]==="number"?values[t.field] as number:0)*t.multiplier,field.base);
 const value=Object.hasOwn(values,field.key)?values[field.key]:undefined;
 return field.kind==="number"?(typeof value==="number"?value:0):field.kind==="checkbox"?value===true:typeof value==="string"?value:"";
}
export const sheetInput=z.object({name:z.string().trim().min(1).max(120),ruleset:z.enum(["dnd5e-2014","dnd5e-2024"]),owner:ownerSchema,level:z.number().int().min(1).max(20),className:z.string().max(120),abilities:abilitiesSchema,skills:z.partialRecord(z.enum(skillKeys),z.union([z.literal(0),z.literal(1),z.literal(2)])),savingThrows:z.array(z.enum(abilityKeys)).max(6),hp:z.number().int().min(0).max(10000),maxHp:z.number().int().min(1).max(10000),armorClass:z.number().int().min(0).max(100),speed:z.number().int().min(0).max(500),inventory:z.array(z.string().trim().min(1).max(200)).max(200),spells:z.array(z.string().trim().min(1).max(200)).max(200),notes:z.string().max(12000),species:z.string().max(120).optional(),subclass:z.string().max(120).optional(),background:z.string().max(120).optional(),vitals:vitalsSchema.optional(),attacks:z.array(attackProfileSchema).max(30).optional(),classLevels:z.array(classLevelSchema).min(1).max(12).optional(),compendiumRefs:z.array(z.string().min(1).max(300)).max(500).optional(),templateId:id.optional(),customValues:customValuesSchema.optional()}).strict().refine(s=>s.hp<=s.maxHp,{message:"HP exceeds maximum"}).refine(s=>!s.classLevels||(new Set(s.classLevels.map(c=>c.key)).size===s.classLevels.length&&s.classLevels.reduce((sum,c)=>sum+c.level,0)===s.level),{message:"Class levels must be unique and sum to character level"});
export type SheetInput=z.infer<typeof sheetInput>;
export type Condition=typeof conditionKeys[number];
export type TimedCondition={condition:Condition;combatId:string;remainingRounds:number};
export type Character=SheetInput & {id:string;revision:number;timedConditions?:TimedCondition[]};
/** Permanent conditions and server-managed combat durations are independent. */
export function effectiveConditions(actor:Character):Condition[]{return [...new Set([...(actor.vitals?.conditions??[]),...(actor.timedConditions??[]).map(e=>e.condition)])]}
export const pointSchema=z.object({x:z.number().int().min(0).max(59),y:z.number().int().min(0).max(59)}).strict();
export const wallInput=z.object({ax:z.number().finite().min(0).max(60),ay:z.number().finite().min(0).max(60),bx:z.number().finite().min(0).max(60),by:z.number().finite().min(0).max(60),door:z.boolean(),open:z.boolean()}).strict().refine(w=>w.ax!==w.bx||w.ay!==w.by,{message:"Zero-length wall"});
export const forgeColor=z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const forgeMaterialSchema=z.object({color:forgeColor,roughness:z.number().finite().min(.05).max(1),metallic:z.number().finite().min(0).max(1),emissive:forgeColor,emission:z.number().finite().min(0).max(2)}).strict();
export type ForgeMaterial=z.infer<typeof forgeMaterialSchema>;
export const forgeAtmosphereSchema=z.object({weather:z.enum(["none","mist","rain","snow","embers"]),fogDensity:z.number().finite().min(0).max(.08),fogColor:forgeColor,ambient:z.number().finite().min(.05).max(2),exposure:z.number().finite().min(.15).max(2),sunColor:forgeColor,sunIntensity:z.number().finite().min(0).max(2),glow:z.number().finite().min(0).max(1),particleRate:z.number().int().min(0).max(250),wind:z.number().finite().min(-2).max(2)}).strict();
export type ForgeAtmosphere=z.infer<typeof forgeAtmosphereSchema>;
export const forgeLightSchema=z.object({color:forgeColor,intensity:z.number().finite().min(0).max(4),flicker:z.number().finite().min(0).max(1),height:z.number().finite().min(.2).max(4)}).strict();
export type ForgeLight=z.infer<typeof forgeLightSchema>;
export const lightInput=z.object({appearance:forgeLightSchema.optional(),x:z.number().int().min(0).max(59),y:z.number().int().min(0).max(59),radius:z.number().int().min(1).max(20)}).strict();
export const areaInput=z.object({name:z.string().trim().min(1).max(80),from:pointSchema,to:pointSchema,kind:z.enum(["circle","square","line"]),color:z.enum(["amber","blue","red","green"]),hidden:z.boolean()}).strict();
export type MapArea=z.infer<typeof areaInput>&{id:string};
export const mapAssetMime=z.enum(["image/png","image/jpeg","image/webp"]);
export const mapAssetMetadata=z.object({name:z.string().trim().min(1).max(120),category:z.string().trim().min(1).max(80),author:z.string().trim().min(1).max(160),license:z.string().trim().min(1).max(240),tags:z.array(z.string().trim().min(1).max(40)).max(12),source:z.string().trim().max(400).optional(),pack:z.string().trim().max(120).optional(),width:z.number().int().min(1).max(20),height:z.number().int().min(1).max(20)}).strict();
export const MAX_MAP_ASSET_BYTES=512*1024;
export const mapAssetInput=mapAssetMetadata.extend({assetId:id,mime:mapAssetMime,bytes:z.number().int().min(1).max(MAX_MAP_ASSET_BYTES)}).strict();
export type MapAsset=z.infer<typeof mapAssetInput>;
export const mapAssetEntrySchema=z.object({asset:mapAssetInput,base64:z.string().min(4).max(Math.ceil(MAX_MAP_ASSET_BYTES/3)*4),sha256:z.string().regex(/^[0-9a-f]{64}$/)}).strict();
export const mapAssetPackSchema=z.object({format:z.literal("loreforge-map-assets"),version:z.literal(1),assets:z.array(mapAssetEntrySchema).min(1).max(32)}).strict();
export type MapAssetPack=z.infer<typeof mapAssetPackSchema>;
export const builtinModelKeys=["chest","barrel","column","stairs","rocks","gate","trap","wood-support","banner","coin","dirt","floor-detail","floor","shield-rectangle","shield-round","stones","wall-half","wall-narrow","wall-opening","wall","weapon-spear","weapon-sword","wood-structure"] as const;
export type BuiltinModelKey=typeof builtinModelKeys[number];
export const mapObjectInput=z.object({material:forgeMaterialSchema.optional(),modelKey:z.enum(builtinModelKeys).optional(),name:z.string().trim().min(1).max(80),x:z.number().int().min(0).max(59),y:z.number().int().min(0).max(59),width:z.number().int().min(1).max(20),height:z.number().int().min(1).max(20),kind:z.enum(["table","chair","crate","tree","rock","stairs","marker"]),hidden:z.boolean(),layer:z.enum(["ground","prop","overlay"]).optional(),order:z.number().int().min(-100).max(100).optional(),opacity:z.number().finite().min(0.1).max(1).optional(),assetId:id.optional(),rotation:z.union([z.literal(0),z.literal(90),z.literal(180),z.literal(270)]).optional(),flipX:z.boolean().optional(),flipY:z.boolean().optional()}).strict();
export type MapObject=z.infer<typeof mapObjectInput>&{id:string};
export const mapPrefabSchema=z.object({id,name:z.string().trim().min(1).max(80),objects:z.array(mapObjectInput).min(1).max(32)}).strict().superRefine((p,ctx)=>{
 if(Math.min(...p.objects.map(o=>o.x))!==0||Math.min(...p.objects.map(o=>o.y))!==0||p.objects.some(o=>o.x+o.width>60||o.y+o.height>60))ctx.addIssue({code:"custom",message:"Prefab must have normalized bounds"});
});
export type MapPrefab=z.infer<typeof mapPrefabSchema>;
export const objectBatchOperation=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("move"),dx:z.number().int().min(-59).max(59),dy:z.number().int().min(-59).max(59)}).strict(),
 z.object({kind:z.literal("duplicate"),dx:z.number().int().min(-59).max(59),dy:z.number().int().min(-59).max(59)}).strict(),
 z.object({kind:z.literal("rotate")}).strict(),
 z.object({kind:z.literal("mirror"),axis:z.enum(["x","y"])}).strict(),
 z.object({kind:z.literal("layer"),layer:z.enum(["ground","prop","overlay"])}).strict(),
 z.object({kind:z.literal("order"),order:z.number().int().min(-100).max(100)}).strict(),
 z.object({kind:z.literal("opacity"),opacity:z.number().finite().min(.1).max(1)}).strict(),
 z.object({kind:z.literal("visibility"),hidden:z.boolean()}).strict(),
 z.object({kind:z.literal("delete")}).strict()
]);
export type ObjectBatchOperation=z.infer<typeof objectBatchOperation>;
export const terrainKind=z.enum(["stone","grass","water","difficult","wall"]);
export const forgeTerrainMaterialsSchema=z.object({stone:forgeMaterialSchema.optional(),grass:forgeMaterialSchema.optional(),water:forgeMaterialSchema.optional(),difficult:forgeMaterialSchema.optional(),wall:forgeMaterialSchema.optional()}).strict();
export type ForgeTerrainMaterials=z.infer<typeof forgeTerrainMaterialsSchema>;
export const terrainArtSchema=z.object({style:z.enum(["flat","textured"]),atlases:z.array(z.object({terrain:terrainKind,assetId:id}).strict()).max(5)}).strict().superRefine((art,ctx)=>{
 if(new Set(art.atlases.map(a=>a.terrain)).size!==art.atlases.length)ctx.addIssue({code:"custom",message:"Duplicate terrain atlas"});
});
export type TerrainArt=z.infer<typeof terrainArtSchema>;
export const mapFileSchema=z.object({
 atmosphere:forgeAtmosphereSchema.optional(),terrainMaterials:forgeTerrainMaterialsSchema.optional(),format:z.literal("loreforge-map"),version:z.literal(1),name:z.string().trim().min(1).max(120),
 width:z.number().int().min(5).max(60),height:z.number().int().min(5).max(60),cellFeet:z.number().finite().min(1).max(100),
 visionRadius:z.number().int().min(1).max(15),movementMode:z.enum(["orthogonal","diagonal","diagonal-1.5"]).optional(),visionMode:z.enum(["party","individual"]).optional(),lighting:z.enum(["ambient","dark"]).optional(),terrainArt:terrainArtSchema.optional(),areas:z.array(areaInput).max(30).optional(),tiles:z.array(pointSchema.extend({terrain:z.enum(["stone","grass","water","difficult","wall"])})).max(3600),
 walls:z.array(wallInput).max(500),lights:z.array(lightInput).max(100),objects:z.array(mapObjectInput).max(300).default([])
}).strict().superRefine((map,ctx)=>{
 const issue=(message:string)=>ctx.addIssue({code:z.ZodIssueCode.custom,message});
 if(new Set(map.tiles.map(t=>t.x+","+t.y)).size!==map.tiles.length)issue("Duplicate terrain cells");
 if(map.tiles.some(t=>t.x>=map.width||t.y>=map.height)||map.lights.some(t=>t.x>=map.width||t.y>=map.height))issue("Cell outside map");
 if(map.walls.some(w=>w.ax>map.width||w.bx>map.width||w.ay>map.height||w.by>map.height||(!w.door&&w.open)))issue("Invalid wall");
 if(map.areas?.some(a=>[a.from,a.to].some(p=>p.x>=map.width||p.y>=map.height)))issue("Area outside map");
 if(map.objects.some(o=>o.x+o.width>map.width||o.y+o.height>map.height))issue("Object outside map");
});
export type MapFile=z.infer<typeof mapFileSchema>;
export type Cell=z.infer<typeof pointSchema>;
export type Wall=z.infer<typeof wallInput>&{id:string};
export type Light=z.infer<typeof lightInput>&{id:string};
export const floorLinkInput=z.object({name:z.string().trim().min(1).max(80),from:z.object({sceneId:id,x:z.number().int().min(0).max(59),y:z.number().int().min(0).max(59)}).strict(),to:z.object({sceneId:id,x:z.number().int().min(0).max(59),y:z.number().int().min(0).max(59)}).strict()}).strict();
export const floorLinkSchema=floorLinkInput.extend({id}).strict();
export type FloorLink=z.infer<typeof floorLinkSchema>;
export type SceneMeta={atmosphere?:ForgeAtmosphere;terrainMaterials?:ForgeTerrainMaterials;terrainArt?:TerrainArt;movementMode?:"orthogonal"|"diagonal"|"diagonal-1.5";visionMode?:"party"|"individual";lighting?:"ambient"|"dark";areas?:MapArea[];cellFeet?:number;id:string;name:string;width:number;height:number;fog:boolean;visionRadius:number;backgroundId?:string;backgroundTilesId?:string};
export const tokenInput=z.object({name:z.string().trim().min(1).max(80),x:z.number().int().min(0).max(59),y:z.number().int().min(0).max(59),owner:ownerSchema,hidden:z.boolean(),darkvision:z.number().int().min(0).max(20).optional(),actorId:id.optional()}).strict();
export const draftBundleNode=z.object({key:z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/),entity:entityInput,sheet:sheetInput.optional()}).strict();
export const draftEndpoint=z.discriminatedUnion("type",[z.object({type:z.literal("existing"),id}).strict(),z.object({type:z.literal("new"),key:z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/)}).strict()]);
export const draftBundleEdge=z.object({from:draftEndpoint,to:draftEndpoint,label:z.string().trim().min(1).max(80),visibility}).strict();
export const draftBundleInput=z.object({title:z.string().trim().min(1).max(120),nodes:z.array(draftBundleNode).min(1).max(20),edges:z.array(draftBundleEdge).max(60)}).strict();
export type DraftBundleInput=z.infer<typeof draftBundleInput>;
export type DraftBundle=DraftBundleInput&{id:string;createdAt:string};
export const rollMode=z.enum(["normal","advantage","disadvantage"]);
export type RollMode=z.infer<typeof rollMode>;
export const ruleResourceSchema=z.discriminatedUnion("kind",[z.object({kind:z.literal("slot"),level:z.number().int().min(1).max(9)}).strict(),z.object({kind:z.literal("custom"),key:z.string().min(1).max(40)}).strict()]);
export const ruleSaveSchema=z.object({ability:z.enum(abilityKeys),dc:z.discriminatedUnion("kind",[z.object({kind:z.literal("fixed"),value:z.number().int().min(1).max(40)}).strict(),z.object({kind:z.literal("spell"),ability:z.enum(abilityKeys)}).strict()])}).strict();
const ruleWhen=z.enum(["always","failure","success"]);
export const ruleEffectSchema=z.discriminatedUnion("kind",[
 z.object({kind:z.literal("damage"),formula:z.string().min(1).max(160),damageType:z.enum(damageTypes),onSave:z.enum(["none","half","full"])}).strict(),
 z.object({kind:z.literal("heal"),formula:z.string().min(1).max(160),when:ruleWhen}).strict(),
 z.object({kind:z.literal("condition"),condition:z.enum(conditionKeys),operation:z.enum(["add","remove"]),when:ruleWhen,durationRounds:z.number().int().min(1).max(100).optional()}).strict()
]);
export const ruleInput=z.object({name:z.string().trim().min(1).max(100),description:z.string().max(2000),edition:z.enum(["dnd5e-2014","dnd5e-2024"]),save:ruleSaveSchema.optional(),cost:z.object({resource:ruleResourceSchema,amount:z.number().int().min(1).max(20)}).strict().optional(),concentration:z.boolean(),playerRequestable:z.boolean().optional(),actionCost:actionCostSchema.optional(),effects:z.array(ruleEffectSchema).min(1).max(8)}).strict();
export type RuleInput=z.infer<typeof ruleInput>;
export type RuleEffect=z.infer<typeof ruleEffectSchema>;
export type RuleDefinition=RuleInput&{id:string;revision:number};
/** Только явно опубликованное название, без внутренних формул и условий. */
export type RequestableRule=Pick<RuleDefinition,"id"|"revision"|"name"|"edition">;
export type RuleRequest={id:string;by:string;ruleId:string;ruleRevision:number;actorId:string;revision:number;sceneId:string;combat?:{id:string;round:number};note:string};
export const preparationActionSchema=z.discriminatedUnion("type",[
 z.object({type:z.literal("character.create"),sheet:sheetInput}).strict(),
 z.object({type:z.literal("character.update"),actorId:id,revision:z.number().int().nonnegative(),sheet:sheetInput}).strict(),
 z.object({type:z.literal("scene.import"),map:mapFileSchema}).strict(),
 z.object({type:z.literal("scene.generate"),name:z.string().trim().min(1).max(120),width:z.number().int().min(12).max(60),height:z.number().int().min(12).max(60),seed:z.number().int().min(0).max(4294967295),rooms:z.number().int().min(2).max(20)}).strict(),
 z.object({type:z.literal("rule.save"),ruleId:id.optional(),revision:z.number().int().nonnegative().optional(),rule:ruleInput}).strict()
]);
export type PreparationAction=z.infer<typeof preparationActionSchema>;
export type PreparationDraft={id:string;title:string;createdAt:string;action:PreparationAction};
export const extensionManifestSchema=z.object({key:z.string().regex(/^[a-z][a-z0-9.-]{2,79}$/),version:z.string().regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}$/),name:z.string().trim().min(1).max(100),author:z.string().trim().min(1).max(100),license:z.enum(["CC-BY-4.0","CC0-1.0","MIT","private"]),description:z.string().max(2000)}).strict();
export const extensionPackSchema=z.object({format:z.literal("loreforge-extension"),apiVersion:z.literal(1),manifest:extensionManifestSchema,rules:z.array(ruleInput).max(20),templates:z.array(sheetTemplateInput).max(20)}).strict().refine(p=>p.rules.length+p.templates.length>0,{message:"Empty extension"});
export type ExtensionPack=z.infer<typeof extensionPackSchema>;
export const installedExtensionSchema=z.object({manifest:extensionManifestSchema,installedAt:z.string().datetime(),ruleIds:z.array(id).max(20),templateIds:z.array(id).max(20)}).strict();
export type InstalledExtension=z.infer<typeof installedExtensionSchema>;
export const audioMime=z.enum(["audio/mpeg","audio/ogg","audio/wav"]);
export const audioTrackInput=z.object({name:z.string().trim().min(1).max(120),assetId:id,mime:audioMime,bytes:z.number().int().min(1).max(16*1024*1024),durationMs:z.number().int().min(1).max(86400000).optional()}).strict();
export type AudioTrack=z.infer<typeof audioTrackInput>;
export const audioPlaylistInput=z.object({name:z.string().trim().min(1).max(100),trackIds:z.array(id).min(1).max(32)}).strict().refine(p=>new Set(p.trackIds).size===p.trackIds.length,{message:"Duplicate playlist track"});
export type AudioPlaylistInput=z.infer<typeof audioPlaylistInput>;
export type AudioPlaylist=AudioPlaylistInput&{id:string;revision:number};
export const audioLayerSchema=z.enum(["ambience","effects"]);
export type AudioLayer=z.infer<typeof audioLayerSchema>;
export type AudioPlayback={assetId:string;startedAt:number;positionMs:number;paused:boolean;loop:boolean;generation:string;playlist?:{id:string;revision:number;index:number;auto?:boolean}};
export const commandSchema=z.discriminatedUnion("type",[
 z.object({type:z.literal("extension.install"),id,pack:extensionPackSchema}).strict(),
 z.object({type:z.literal("extension.detach"),id,key:z.string().max(80)}).strict(),
 z.object({type:z.literal("media.add"),id,track:audioTrackInput}).strict(),
 z.object({type:z.literal("media.rename"),id,assetId:id,name:z.string().trim().min(1).max(120)}).strict(),
 z.object({type:z.literal("media.remove"),id,assetId:id}).strict(),
 z.object({type:z.literal("media.play"),id,assetId:id,loop:z.boolean(),channel:audioLayerSchema.optional()}).strict(),
 z.object({type:z.literal("media.playlist.save"),id,playlistId:id.optional(),revision:z.number().int().nonnegative().optional(),playlist:audioPlaylistInput}).strict(),
 z.object({type:z.literal("media.playlist.delete"),id,playlistId:id,revision:z.number().int().nonnegative()}).strict(),
 z.object({type:z.literal("media.playlist.start"),id,playlistId:id,revision:z.number().int().nonnegative(),index:z.number().int().min(0).max(31),auto:z.boolean().optional()}).strict(),
 z.object({type:z.literal("media.playlist.advance"),id,generation:id}).strict(),
 z.object({type:z.literal("media.playlist.step"),id,generation:id,direction:z.union([z.literal(-1),z.literal(1)])}).strict(),
 z.object({type:z.literal("media.pause"),id,generation:id,channel:audioLayerSchema.optional()}).strict(),
 z.object({type:z.literal("media.resume"),id,generation:id,channel:audioLayerSchema.optional()}).strict(),
 z.object({type:z.literal("media.stop"),id,generation:id,channel:audioLayerSchema.optional()}).strict(),
 z.object({type:z.literal("map.movementMode"),id,sceneId:id,mode:z.enum(["orthogonal","diagonal","diagonal-1.5"])}).strict(),
 z.object({type:z.literal("map.terrainArt"),id,sceneId:id,art:terrainArtSchema}).strict(),
 z.object({type:z.literal("map.atmosphere"),id,sceneId:id,atmosphere:forgeAtmosphereSchema.nullable()}).strict(),
 z.object({type:z.literal("map.material"),id,sceneId:id,terrain:terrainKind,material:forgeMaterialSchema.nullable()}).strict(),
 z.object({type:z.literal("object.material"),id,sceneId:id,objectId:id,material:forgeMaterialSchema.nullable()}).strict(),
 z.object({type:z.literal("light.appearance"),id,sceneId:id,lightId:id,appearance:forgeLightSchema.nullable()}).strict(),
 z.object({type:z.literal("map.lighting"),id,sceneId:id,lighting:z.enum(["ambient","dark"])}).strict(),
 z.object({type:z.literal("area.create"),id,sceneId:id,area:areaInput}).strict(),
 z.object({type:z.literal("area.delete"),id,sceneId:id,areaId:id}).strict(),
 z.object({type:z.literal("template.save"),id,templateId:id.optional(),revision:z.number().int().nonnegative().optional(),template:sheetTemplateInput}).strict(),
 z.object({type:z.literal("template.delete"),id,templateId:id,revision:z.number().int().nonnegative()}).strict(),
 z.object({type:z.literal("preparation.approve"),id,proposalId:id}).strict(),
 z.object({type:z.literal("preparation.discard"),id,proposalId:id}).strict(),
 z.object({type:z.literal("rule.save"),id,ruleId:id.optional(),revision:z.number().int().nonnegative().optional(),rule:ruleInput}).strict(),
 z.object({type:z.literal("rule.delete"),id,ruleId:id,revision:z.number().int().nonnegative()}).strict(),
 z.object({type:z.literal("rule.execute"),id,ruleId:id,ruleRevision:z.number().int().nonnegative(),actorId:id,revision:z.number().int().nonnegative(),targets:z.array(z.object({actorId:id,revision:z.number().int().nonnegative(),mode:rollMode}).strict()).min(1).max(20),combatCost:combatCostRefSchema.optional()}).strict(),
 z.object({type:z.literal("rule.request"),id,sceneId:id,ruleId:id,ruleRevision:z.number().int().nonnegative(),actorId:id,revision:z.number().int().nonnegative(),note:z.string().trim().max(300)}).strict(),
 z.object({type:z.literal("rule.request.approve"),id,requestId:id,targets:z.array(z.object({actorId:id,revision:z.number().int().nonnegative(),mode:rollMode}).strict()).min(1).max(20),combatCost:combatCostRefSchema.optional()}).strict(),
 z.object({type:z.literal("rule.request.cancel"),id,requestId:id}).strict(),
 z.object({type:z.literal("scene.import"),id,map:mapFileSchema}).strict(),
 z.object({type:z.literal("scene.importStack"),id,sceneId:id,maps:z.array(mapFileSchema).min(2).max(6),activeIndex:z.number().int().min(0).max(5),links:z.array(z.object({name:z.string().trim().min(1).max(80),from:z.object({floor:z.number().int().min(0).max(5),x:z.number().int().min(0).max(59),y:z.number().int().min(0).max(59)}).strict(),to:z.object({floor:z.number().int().min(0).max(5),x:z.number().int().min(0).max(59),y:z.number().int().min(0).max(59)}).strict()}).strict()).max(24).optional()}).strict(),
 z.object({type:z.literal("mapAsset.register"),id,assets:z.array(mapAssetInput).min(1).max(32)}).strict(),
 z.object({type:z.literal("prefab.capture"),id,sceneId:id,name:z.string().trim().min(1).max(80),objectIds:z.array(id).min(1).max(32)}).strict(),
 z.object({type:z.literal("prefab.delete"),id,prefabId:id}).strict(),
 z.object({type:z.literal("object.create"),id,sceneId:id,object:mapObjectInput}).strict(),
 z.object({type:z.literal("object.batch"),id,sceneId:id,objectIds:z.array(id).min(1).max(100),operation:objectBatchOperation}).strict(),
 z.object({type:z.literal("object.stamp"),id,sceneId:id,objects:z.array(mapObjectInput).min(1).max(32)}).strict(),
 z.object({type:z.literal("object.update"),id,sceneId:id,objectId:id,object:mapObjectInput}).strict(),
 z.object({type:z.literal("object.delete"),id,sceneId:id,objectId:id}).strict(),
 z.object({type:z.literal("scene.generate"),id,name:z.string().trim().min(1).max(120),width:z.number().int().min(12).max(60),height:z.number().int().min(12).max(60),seed:z.number().int().min(0).max(4294967295),rooms:z.number().int().min(2).max(20)}).strict(),
 z.object({type:z.literal("map.paintRect"),id,sceneId:id,from:pointSchema,to:pointSchema,terrain:z.enum(["stone","grass","water","difficult","wall","empty"])}).strict(),
 z.object({type:z.literal("map.scale"),id,sceneId:id,cellFeet:z.number().min(1).max(100)}).strict(),
 z.object({type:z.literal("map.redo"),id,sceneId:id}).strict(),
 z.object({type:z.literal("dice.formula"),id,formula:z.string().min(1).max(160),private:z.boolean(),label:z.string().max(120).optional()}).strict(),
 z.object({type:z.literal("dice.macro.save"),id,macroId:id.optional(),name:z.string().trim().min(1).max(80),formula:z.string().min(1).max(160),private:z.boolean()}).strict(),
 z.object({type:z.literal("dice.macro.delete"),id,macroId:id}).strict(),
 z.object({type:z.literal("dice.macro.roll"),id,macroId:id}).strict(),
 z.object({type:z.literal("character.attack"),id,actorId:id,revision:z.number().int().nonnegative(),targetId:id,targetRevision:z.number().int().nonnegative(),attackKey:z.string().max(40),mode:rollMode,cover:z.union([z.literal(0),z.literal(2),z.literal(5)]),combatCost:combatCostRefSchema.optional()}).strict(),
 z.object({type:z.literal("character.damage"),id,actorId:id,revision:z.number().int().nonnegative(),amount:z.number().int().min(0).max(10000),damageType:z.enum(damageTypes),critical:z.boolean()}).strict(),
 z.object({type:z.literal("character.rest"),id,actorId:id,revision:z.number().int().nonnegative(),rest:z.enum(["short","long"]),hitDice:z.number().int().min(0).max(20),hitDiceBySize:hitDiceSelectionSchema.optional()}).strict(),
 z.object({type:z.literal("character.deathSave"),id,actorId:id,revision:z.number().int().nonnegative()}).strict(),
 z.object({type:z.literal("character.spend"),id,actorId:id,revision:z.number().int().nonnegative(),resource:z.discriminatedUnion("kind",[z.object({kind:z.literal("slot"),level:z.number().int().min(1).max(9)}),z.object({kind:z.literal("custom"),key:z.string().max(40)})]),amount:z.number().int().min(1).max(20)}).strict(),
 z.object({type:z.literal("character.concentration"),id,actorId:id,revision:z.number().int().nonnegative(),spell:z.string().max(120)}).strict(),
 z.object({type:z.literal("character.concentrationSave"),id,actorId:id,revision:z.number().int().nonnegative(),damage:z.number().int().min(1).max(10000)}).strict(),
 z.object({type:z.literal("map.background.tiles"),id,sceneId:id,backgroundId:id}).strict(),
 z.object({type:z.literal("map.background"),id,sceneId:id,backgroundId:id.nullable()}).strict(),
 z.object({type:z.literal("chat.send"),id,text:z.string().trim().min(1).max(2000),private:z.boolean()}).strict(),
 z.object({type:z.literal("dice.manual"),id,sides,values:z.array(z.number().int().min(1).max(100)).min(1).max(20),modifier:z.number().int().min(-100).max(100),private:z.boolean(),label:z.string().trim().max(120).optional()}).strict(),
 z.object({type:z.literal("token.update"),id,sceneId:id,tokenId:id,revision:z.number().int().nonnegative(),name:z.string().trim().min(1).max(80),owner:ownerSchema,hidden:z.boolean(),darkvision:z.number().int().min(0).max(20).optional(),actorId:id.nullable()}).strict(),
 z.object({type:z.literal("bundle.approve"),id,bundleId:id}).strict(),
 z.object({type:z.literal("bundle.discard"),id,bundleId:id}).strict(),

 z.object({type:z.literal("combat.economy"),id,sceneId:id,combatId:id,tokenId:id,round:z.number().int().min(1),economyRevision:z.number().int().nonnegative(),kind:z.enum(["action","bonus","reaction"]),delta:z.union([z.literal(-1),z.literal(1)])}).strict(),
 z.object({type:z.literal("combat.dash"),id,context:combatCostRefSchema}).strict(),
 z.object({type:z.literal("combat.setup"),id,sceneId:id,tokenIds:z.array(id).min(1).max(100),enforceMovement:z.boolean().optional()}).strict(),
 z.object({type:z.literal("combat.initiative"),id,sceneId:id,combatId:id,tokenId:id,value:z.number().int().min(-20).max(100).optional()}).strict(),
 z.object({type:z.literal("combat.begin"),id,sceneId:id,combatId:id}).strict(),
 z.object({type:z.literal("combat.next"),id,sceneId:id,combatId:id,round:z.number().int().min(1),turnTokenId:id}).strict(),
 z.object({type:z.literal("combat.end"),id,sceneId:id,combatId:id}).strict(),
 z.object({type:z.literal("character.hp"),id,actorId:id,revision:z.number().int().nonnegative(),delta:z.number().int().min(-10000).max(10000)}).strict(),
 z.object({type:z.literal("token.delete"),id,sceneId:id,tokenId:id}).strict(),

 z.object({type:z.literal("scene.create"),id,name:z.string().trim().min(1).max(120),width:z.number().int().min(5).max(60),height:z.number().int().min(5).max(60)}).strict(),
 z.object({type:z.literal("scene.activate"),id,sceneId:id}).strict(),
 z.object({type:z.literal("floorLink.create"),id,sceneId:id,link:floorLinkInput}).strict(),
 z.object({type:z.literal("floorLink.delete"),id,sceneId:id,linkId:id}).strict(),
 z.object({type:z.literal("floorLink.travel"),id,sceneId:id,linkId:id,tokens:z.array(z.object({id,revision:z.number().int().nonnegative()}).strict()).min(1).max(20)}).strict(),
 z.object({type:z.literal("wall.create"),id,sceneId:id,wall:wallInput}).strict(),
 z.object({type:z.literal("wall.toggle"),id,sceneId:id,wallId:id}).strict(),
 z.object({type:z.literal("wall.delete"),id,sceneId:id,wallId:id}).strict(),
 z.object({type:z.literal("light.create"),id,sceneId:id,light:lightInput}).strict(),
 z.object({type:z.literal("light.delete"),id,sceneId:id,lightId:id}).strict(),
 z.object({type:z.literal("fog.configure"),id,sceneId:id,enabled:z.boolean(),visionRadius:z.number().int().min(1).max(15)}).strict(),
 z.object({type:z.literal("fog.reveal"),id,sceneId:id,cells:z.array(pointSchema).min(1).max(400)}).strict(),
 z.object({type:z.literal("fog.reset"),id,sceneId:id}).strict(),
 z.object({type:z.literal("fog.visionMode"),id,sceneId:id,mode:z.enum(["party","individual"])}).strict(),
 z.object({type:z.literal("map.undo"),id,sceneId:id}).strict(),

 z.object({type:z.literal("character.create"),id,sheet:sheetInput}).strict(),
 z.object({type:z.literal("character.update"),id,actorId:id,revision:z.number().int().nonnegative(),sheet:sheetInput}).strict(),
 z.object({type:z.literal("token.move"),id,sceneId:id.optional(),teleport:z.boolean().optional(),movementContext:combatCostRefSchema.optional(),tokenId:id,revision:z.number().int().nonnegative(),x:z.number().int().min(0).max(59),y:z.number().int().min(0).max(59)}).strict(),
 z.object({type:z.literal("token.create"),id,sceneId:id.optional(),token:tokenInput}).strict(),
 z.object({type:z.literal("tile.paint"),id,sceneId:id.optional(),x:z.number().int().min(0).max(59),y:z.number().int().min(0).max(59),terrain:z.enum(["stone","grass","water","difficult","wall","empty"])}).strict(),
 z.object({type:z.literal("dice.roll"),id,sides,count:z.number().int().min(1).max(20),modifier:z.number().int().min(-100).max(100),private:z.boolean(),mode:rollMode.optional(),label:z.string().trim().max(120).optional()}).strict(),
 z.object({type:z.literal("draft.approve"),id,draftId:id}).strict(),
 z.object({type:z.literal("draft.discard"),id,draftId:id}).strict(),
 z.object({type:z.literal("world.update"),id,entityId:id,revision:z.number().int().nonnegative(),entity:entityInput}).strict(),
 z.object({type:z.literal("world.unlink"),id,relationId:id}).strict(),
 z.object({type:z.literal("world.create"),id,entity:entityInput}).strict(),
 z.object({type:z.literal("world.link"),id,relation:relationInput}).strict()
]);
export type Command=z.infer<typeof commandSchema>;
export type EntityInput=z.infer<typeof entityInput>;
export type Entity=EntityInput & {id:string;revision:number};
export type Relation=z.infer<typeof relationInput> & {id:string};
export type Token=z.infer<typeof tokenInput> & {id:string;revision:number};
export type Tile={x:number;y:number;terrain:"stone"|"grass"|"water"|"difficult"|"wall"};
export type ChatMessage={id:string;by:string;text:string;private:boolean;at:string};
export type DiceMacro={id:string;owner:string;name:string;formula:string;private:boolean};
export type Roll={id:string;formula?:string;groups?:DiceGroup[];mode?:RollMode;manual?:boolean;label?:string;by:string;sides:number;values:number[];modifier:number;total:number;private:boolean;at:string};
export const draftTargetSchema=z.object({entityId:id,revision:z.number().int().nonnegative()}).strict();
export type DraftTarget=z.infer<typeof draftTargetSchema>;
export type Draft={id:string;entity:EntityInput;createdAt:string;target?:DraftTarget};
export type ActionEconomy={action:number;bonus:number;reaction:number};
export type Combatant={tokenId:string;initiative:number|null;economy?:ActionEconomy;economyRevision?:number;movementBase?:number;movementRemaining?:number};
export type Combat={enforceMovement?:boolean;id:string;phase:"setup"|"active";round:number;turnTokenId:string|null;combatants:Combatant[]};
// Internal compact exploration memory; never included in the public Snapshot type.
export type VisionMemory={owner:string;bits:string};
export type SceneData={individualExplored?:VisionMemory[];combat:Combat|null;scene:SceneMeta;tokens:Token[];tiles:Tile[];walls:Wall[];lights:Light[];objects:MapObject[];explored:Cell[]};
export type Snapshot={floorLinks?:FloorLink[];requestableRules?:RequestableRule[];ruleRequests?:RuleRequest[];mapPrefabs?:MapPrefab[];mapAssets?:MapAsset[];extensions?:InstalledExtension[];audioTracks?:AudioTrack[];audioPlaylists?:AudioPlaylist[];audioPlayback?:AudioPlayback|null;audioChannels?:Partial<Record<AudioLayer,Omit<AudioPlayback,"playlist">>>;illuminated?:Cell[];areaCells?:{id:string;name:string;color:MapArea["color"];cells:Cell[]}[];sequence:number;combat:Combat|null;scene:SceneMeta;scenes:SceneMeta[];walls:Wall[];lights:Light[];objects:MapObject[];explored:Cell[];visible:Cell[];tokens:Token[];characters:Character[];tiles:Tile[];rolls:Roll[];macros:DiceMacro[];rules:RuleDefinition[];templates:SheetTemplate[];chat:ChatMessage[];entities:Entity[];relations:Relation[];drafts:Draft[];bundles:DraftBundle[];preparations:PreparationDraft[]};
export type Receipt={ok:true;sequence:number;resourceId?:string};

export const contentKinds=["spell","creature","item","class","species","background","feat","condition","rule"] as const;
export type ContentKind=typeof contentKinds[number];
export const compendiumEntrySchema=z.object({id:z.string().min(1).max(300),kind:z.enum(contentKinds),edition:z.enum(["dnd5e-2014","dnd5e-2024"]),name:z.string().min(1).max(300),nameRu:z.string().max(300).optional(),description:z.string().max(100000),source:z.object({document:z.string().min(1).max(300),url:z.string().url().refine(u=>/^https?:\/\//i.test(u),{message:"HTTP(S) source URL required"}),license:z.literal("CC-BY-4.0"),attribution:z.string().min(1).max(3000)}).strict(),data:z.record(z.string(),z.unknown())}).strict();
export type CompendiumEntry=z.infer<typeof compendiumEntrySchema>;
export const compendiumPackSchema=z.object({version:z.literal(1),entries:z.array(compendiumEntrySchema).max(30000)}).strict();
