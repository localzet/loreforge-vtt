export type DiceTerm={sides:4|6|8|10|12|20|100;count:number;sign:1|-1};
export type DiceGroup={sides:DiceTerm["sides"];values:number[];sign:1|-1};
export type ParsedFormula={terms:DiceTerm[];modifier:number;normalized:string};
export function parseDiceFormula(raw:string):ParsedFormula{
 if(typeof raw!=="string"||raw.length>160)throw new RangeError("Formula too long");
 const input=raw.replace(/\s+/g,"").toLowerCase();
 if(!input)throw new RangeError("Empty formula");
 const terms:DiceTerm[]=[];let modifier=0,pos=0,totalDice=0,constantCount=0;
 const token=/([+-]?)(?:(\d*)d(100|20|12|10|8|6|4)|(\d+))/y;
 while(pos<input.length){
  token.lastIndex=pos;const match=token.exec(input);if(!match||pos>0&&!match[1])throw new RangeError("Use NdS terms separated by + or -");
  const sign:1|-1=match[1]==="-"?-1:1;
  if(match[3]){
   const count=match[2]?Number(match[2]):1,sides=Number(match[3]) as DiceTerm["sides"];
   if(!Number.isSafeInteger(count)||count<1||count>20||terms.length>=10)throw new RangeError("Dice group limit");
   totalDice+=count;if(totalDice>40)throw new RangeError("At most 40 dice");
   terms.push({sides,count,sign});
  }else{
   const n=Number(match[4]);if(!Number.isSafeInteger(n)||n>1000||++constantCount>10)throw new RangeError("Modifier limit");
   modifier+=sign*n;if(Math.abs(modifier)>1000)throw new RangeError("Modifier limit");
  }
  pos=token.lastIndex;
 }
 if(!terms.length)throw new RangeError("At least one dice term required");
 const normalized=terms.map((t,i)=>(t.sign<0?"-":i?"+":"")+t.count+"d"+t.sides).join("")+(modifier?modifier>0?"+"+modifier:String(modifier):"");
 return {terms,modifier,normalized};
}
export function evaluateDiceFormula(parsed:ParsedFormula,random:(sides:number)=>number){
 const groups:DiceGroup[]=parsed.terms.map(t=>({sides:t.sides,sign:t.sign,values:Array.from({length:t.count},()=>{const v=random(t.sides);if(!Number.isInteger(v)||v<1||v>t.sides)throw Error("Invalid RNG result");return v})}));
 const total=groups.reduce((sum,g)=>sum+g.sign*g.values.reduce((a,b)=>a+b,0),parsed.modifier);
 return {groups,modifier:parsed.modifier,total,formula:parsed.normalized};
}
