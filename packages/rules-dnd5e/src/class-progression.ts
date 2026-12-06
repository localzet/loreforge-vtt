import type {ClassKey,ClassLevel,SheetInput,Ability} from "@loreforge/contracts";
const table:number[][]=[
 [],[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2,1],[4,3,3,3,2,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]
];
const full=new Set<ClassKey>(["bard","cleric","druid","sorcerer","wizard"]);
const hit:Record<ClassKey,6|8|10|12>={barbarian:12,bard:8,cleric:8,druid:8,fighter:10,monk:8,paladin:10,ranger:10,rogue:8,sorcerer:6,warlock:8,wizard:6};
const requirements:Record<ClassKey,Ability[][]>={barbarian:[["str"]],bard:[["cha"]],cleric:[["wis"]],druid:[["wis"]],fighter:[["str"],["dex"]],monk:[["dex","wis"]],paladin:[["str","cha"]],ranger:[["dex","wis"]],rogue:[["dex"]],sorcerer:[["cha"]],warlock:[["cha"]],wizard:[["int"]]};
export type ClassProgression={totalLevel:number;proficiency:number;casterLevel:number;slots:{level:number;max:number}[];pact:{level:number;max:number}|null;hitDice:{sides:6|8|10|12;count:number}[];warnings:string[]};
export function classProgression(edition:SheetInput["ruleset"],classes:ClassLevel[],abilities:SheetInput["abilities"]):ClassProgression{
 const totalLevel=classes.reduce((n,c)=>n+c.level,0);
 if(!classes.length||classes.some(c=>!Number.isInteger(c.level)||c.level<1||c.level>20)||new Set(classes.map(c=>c.key)).size!==classes.length||totalLevel<1||totalLevel>20)throw RangeError("Invalid class levels");
 const multi=classes.length>1,warnings:string[]=[];
 let casterLevel=0,pact:ClassProgression["pact"]=null;
 const dice=new Map<6|8|10|12,number>();
 for(const c of classes){
  const sides=hit[c.key];dice.set(sides,(dice.get(sides)??0)+c.level);
  if(multi&&!requirements[c.key].some(group=>group.every(k=>abilities[k]>=13)))warnings.push(c.key+": multiclass ability prerequisite not met");
  if(full.has(c.key))casterLevel+=c.level;
  else if(c.key==="paladin"||c.key==="ranger"){
   if(!multi)casterLevel+=edition==="dnd5e-2014"&&c.level===1?0:Math.ceil(c.level/2);
   else casterLevel+=edition==="dnd5e-2024"?Math.ceil(c.level/2):Math.floor(c.level/2);
  }else if(c.thirdCaster){
   if(!["fighter","rogue"].includes(c.key)||c.level<3)throw RangeError("Invalid third caster");
   casterLevel+=multi?Math.floor(c.level/3):Math.ceil(c.level/3);
  }
  if(c.key==="warlock")pact={level:Math.min(5,Math.ceil(c.level/2)),max:c.level===1?1:c.level<11?2:c.level<17?3:4};
 }
 casterLevel=Math.min(20,casterLevel);
 // Single-class third casters at levels 3 and 4 use the class-specific table,
 // which matches ceiling(level / 3); multiclass contributions round down.
 return {totalLevel,proficiency:2+Math.floor((totalLevel-1)/4),casterLevel,slots:table[casterLevel]!.map((max,i)=>({level:i+1,max})),pact,hitDice:[...dice.entries()].map(([sides,count])=>({sides,count})),warnings};
}
