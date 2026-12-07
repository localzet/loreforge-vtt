export type DiceTerm={sides:4|6|8|10|12|20|100;count:number;sign:1|-1;selection?:{kind:"kh"|"kl"|"dh"|"dl";count:number};extra?:{kind:"r"|"!";count:number}};
export type DiceGroup={sides:DiceTerm["sides"];values:number[];sign:1|-1;keptIndices?:number[]};
export type ParsedFormula={terms:DiceTerm[];modifier:number;normalized:string};
export function parseDiceFormula(raw:string):ParsedFormula{
 if(typeof raw!=="string"||raw.length>160)throw new RangeError("Formula too long");
 const input=raw.replace(/\s+/g,"").toLowerCase();
 if(!input)throw new RangeError("Empty formula");
 const terms:DiceTerm[]=[];let modifier=0,pos=0,totalDice=0,maxDraws=0,constantCount=0;
 const token=/([+-]?)(?:(\d*)d(100|20|12|10|8|6|4)(?:(kh|kl|dh|dl|r|!)(\d+))?|(\d+))/y;
 while(pos<input.length){
  token.lastIndex=pos;const match=token.exec(input);if(!match||pos>0&&!match[1])throw new RangeError("Use NdS terms separated by + or -");
  const sign:1|-1=match[1]==="-"?-1:1;
  if(match[3]){
   const count=match[2]?Number(match[2]):1,sides=Number(match[3]) as DiceTerm["sides"];
   if(!Number.isSafeInteger(count)||count<1||count>20||terms.length>=10)throw new RangeError("Dice group limit");
   totalDice+=count;if(totalDice>40)throw new RangeError("At most 40 dice");
   const kind=match[4],n=Number(match[5]);
   if(kind==="r"||kind==="!"){
    if(!Number.isSafeInteger(n)||n<1||n>(kind==="r"?sides:3))throw new RangeError("Invalid reroll value or explosion limit");
    maxDraws+=count*(kind==="r"?2:1+n);
    terms.push({sides,count,sign,extra:{kind,count:n}});
   }else if(kind){
    if(!Number.isSafeInteger(n)||n<1||n>count||(kind.startsWith("d")&&n===count))throw new RangeError("Invalid keep/drop count");
    maxDraws+=count;terms.push({sides,count,sign,selection:{kind:kind as NonNullable<DiceTerm["selection"]>["kind"],count:n}});
   }else{maxDraws+=count;terms.push({sides,count,sign})}
   if(maxDraws>80)throw new RangeError("At most 80 possible draws including extra dice");
  }else{
   const n=Number(match[6]);if(!Number.isSafeInteger(n)||n>1000||++constantCount>10)throw new RangeError("Modifier limit");
   modifier+=sign*n;if(Math.abs(modifier)>1000)throw new RangeError("Modifier limit");
  }
  pos=token.lastIndex;
 }
 if(!terms.length)throw new RangeError("At least one dice term required");
 const normalized=terms.map((t,i)=>(t.sign<0?"-":i?"+":"")+t.count+"d"+t.sides+(t.selection?t.selection.kind+t.selection.count:t.extra?t.extra.kind+t.extra.count:"")).join("")+(modifier?modifier>0?"+"+modifier:String(modifier):"");
 return {terms,modifier,normalized};
}
export function evaluateDiceFormula(parsed:ParsedFormula,random:(sides:number)=>number){
 const groups:DiceGroup[]=parsed.terms.map(t=>{
  const draw=()=>{const v=random(t.sides);if(!Number.isInteger(v)||v<1||v>t.sides)throw Error("Invalid RNG result");return v};
  const values:number[]=[],kept:number[]=[];
  for(let i=0;i<t.count;i++){
   let v=draw();values.push(v);
   if(t.extra?.kind==="r"&&v===t.extra.count){v=draw();values.push(v)}
   kept.push(values.length-1);
   if(t.extra?.kind==="!")for(let extra=0;extra<t.extra.count&&v===t.sides;extra++){
    v=draw();values.push(v);kept.push(values.length-1);
   }
  }
  const group:DiceGroup={sides:t.sides,sign:t.sign,values};
  if(t.extra?.kind==="r")group.keptIndices=kept;
  if(t.selection){
   const {kind,count}=t.selection,highest=kind.endsWith("h"),drop=kind.startsWith("d");
   // Preserve original roll order; ties are resolved by original die index.
   const ranked=values.map((value,index)=>({value,index})).sort((a,b)=>(highest?b.value-a.value:a.value-b.value)||a.index-b.index);
   const chosen=new Set(ranked.slice(0,count).map(x=>x.index));
   group.keptIndices=values.map((_,i)=>i).filter(i=>chosen.has(i)!==drop);
  }
  return group;
 });
 const total=groups.reduce((sum,g)=>sum+g.sign*g.values.reduce((a,b,i)=>a+(g.keptIndices===undefined||g.keptIndices.includes(i)?b:0),0),parsed.modifier);
 return {groups,modifier:parsed.modifier,total,formula:parsed.normalized};
}
