import type {Ability,Skill,SheetInput} from "@loreforge/contracts";
export const skillAbility:Record<Skill,Ability>={acrobatics:"dex",animalHandling:"wis",arcana:"int",athletics:"str",deception:"cha",history:"int",insight:"wis",intimidation:"cha",investigation:"int",medicine:"wis",nature:"int",perception:"wis",performance:"cha",persuasion:"cha",religion:"int",sleightOfHand:"dex",stealth:"dex",survival:"wis"};
export function abilityModifier(score:number){if(!Number.isInteger(score)||score<1||score>30)throw new RangeError("Invalid ability score");return Math.floor((score-10)/2)}
export function proficiencyBonus(level:number){if(!Number.isInteger(level)||level<1||level>20)throw new RangeError("Invalid level");return 2+Math.floor((level-1)/4)}
export function skillModifier(sheet:SheetInput,skill:Skill){return abilityModifier(sheet.abilities[skillAbility[skill]])+proficiencyBonus(sheet.level)*(sheet.skills[skill]??0)}
export function saveModifier(sheet:SheetInput,ability:Ability){return abilityModifier(sheet.abilities[ability])+(sheet.savingThrows.includes(ability)?proficiencyBonus(sheet.level):0)}
export function pointBuyCost(score:number){const costs=[0,1,2,3,4,5,7,9];if(!Number.isInteger(score)||score<8||score>15)throw new RangeError("Point buy scores must be 8–15");return costs[score-8]!}
export function pointBuyTotal(scores:number[]){if(scores.length!==6)throw new RangeError("Six scores required");return scores.reduce((sum,n)=>sum+pointBuyCost(n),0)}
export function averageDice(count:number,sides:number,modifier=0){if(!Number.isInteger(count)||count<1||!Number.isInteger(sides)||sides<2||!Number.isFinite(modifier))throw new RangeError("Invalid dice");return count*(sides+1)/2+modifier}
export function d20SuccessChance(modifier:number,dc:number,mode:"normal"|"advantage"|"disadvantage"="normal"){const p=Math.max(0,Math.min(1,(21-Math.ceil(dc-modifier))/20));return mode==="advantage"?1-(1-p)**2:mode==="disadvantage"?p*p:p}

const threshold2014=[[25,50,75,100],[50,100,150,200],[75,150,225,400],[125,250,375,500],[250,500,750,1100],[300,600,900,1400],[350,750,1100,1700],[450,900,1400,2100],[550,1100,1600,2400],[600,1200,1900,2800],[800,1600,2400,3600],[1000,2000,3000,4500],[1100,2200,3400,5100],[1250,2500,3800,5700],[1400,2800,4300,6400],[1600,3200,4800,7200],[2000,3900,5900,8800],[2100,4200,6300,9500],[2400,4900,7300,10900],[2800,5700,8500,12700]];
const threshold2024=[[50,75,100],[100,150,200],[150,225,400],[250,375,500],[500,750,1100],[600,1000,1400],[750,1300,1700],[1000,1700,2100],[1300,2000,2600],[1600,2300,3100],[1900,2900,4100],[2200,3700,4700],[2600,4200,5400],[2900,4900,6200],[3300,5400,7800],[3800,6100,9800],[4500,7200,11700],[5000,8700,14200],[5500,10700,17200],[6400,13200,22000]];
export function encounterBudget(edition:"dnd5e-2014"|"dnd5e-2024",levels:number[],monsters:{xp:number;count:number}[]){
 if(!levels.length||levels.length>20||levels.some(l=>!Number.isInteger(l)||l<1||l>20))throw new RangeError("Invalid party levels");
 if(monsters.some(m=>!Number.isInteger(m.xp)||m.xp<0||!Number.isInteger(m.count)||m.count<0||m.count>1000))throw new RangeError("Invalid monster group");
 const table=edition==="dnd5e-2014"?threshold2014:threshold2024;
 const budget=table[0]!.map((_,i)=>levels.reduce((sum,l)=>sum+table[l-1]![i]!,0));
 const rawXp=monsters.reduce((sum,m)=>sum+m.xp*m.count,0),count=monsters.reduce((sum,m)=>sum+m.count,0);
 let multiplier=1;
 if(edition==="dnd5e-2014"&&count){const factors=[.5,1,1.5,2,2.5,3,4,5];let index=count===1?1:count===2?2:count<=6?3:count<=10?4:count<=14?5:6;if(levels.length<3)index++;else if(levels.length>=6)index--;multiplier=factors[index]!}
 const adjustedXp=rawXp*multiplier;
 const difficulty=!count?"empty":edition==="dnd5e-2024"?(adjustedXp<=budget[0]!?"low":adjustedXp<=budget[1]!?"moderate":adjustedXp<=budget[2]!?"high":"over-budget"):(adjustedXp>=budget[3]!?"deadly":adjustedXp>=budget[2]!?"hard":adjustedXp>=budget[1]!?"medium":adjustedXp>=budget[0]!?"easy":"trivial");
 return {budget,rawXp,adjustedXp,multiplier,difficulty};
}

export {classProgression} from "./class-progression.js";
export type {ClassProgression} from "./class-progression.js";
