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
