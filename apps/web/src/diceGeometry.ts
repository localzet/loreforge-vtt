// Convex polyhedra, derived from standard vertex sets and duals.
export type V=[number,number,number];
export type Face={vertices:V[];normal:V;center:V;value:number};
const add=(a:V,b:V):V=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a:V,s:number):V=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=(a:V)=>Math.hypot(...a);
const unit=(a:V)=>mul(a,1/norm(a));
const mean=(a:V[])=>mul(a.reduce(add,[0,0,0]),1/a.length);
const eps=1e-6;
function hull(points:V[]):Face[]{
 const faces=new Map<string,Face>();
 for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)for(let k=j+1;k<points.length;k++){
  const a=points[i]!,b=points[j]!,c=points[k]!;
  let n=cross(sub(b,a),sub(c,a));if(norm(n)<eps)continue;n=unit(n);
  let distances=points.map(p=>dot(n,sub(p,a)));
  if(distances.some(d=>d>eps)&&distances.some(d=>d< -eps))continue;
  if(distances.some(d=>d>eps)){n=mul(n,-1);distances=distances.map(d=>-d)}
  const ids=distances.flatMap((d,l)=>Math.abs(d)<eps?[l]:[]);
  const key=ids.join(",");if(faces.has(key))continue;
  const vertices=ids.map(l=>points[l]!);const center=mean(vertices);
  const u=unit(sub(vertices[0]!,center)),v=cross(n,u);
  vertices.sort((a,b)=>Math.atan2(dot(sub(a,center),v),dot(sub(a,center),u))-Math.atan2(dot(sub(b,center),v),dot(sub(b,center),u)));
  faces.set(key,{vertices,center,normal:n,value:0});
 }
 return [...faces.values()];
}
const dual=(p:V[]):V[]=>hull(p).map(f=>mul(f.normal,1/dot(f.normal,f.center)));
const signs=[-1,1];
const phi=(1+Math.sqrt(5))/2;
const ico:V[]=signs.flatMap(a=>signs.flatMap(b=>[[0,a,b*phi],[a,b*phi,0],[b*phi,0,a]] as V[]));
function points(sides:number):V[]{
 switch(sides){
  case 4:return [[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]];
  case 6:return signs.flatMap(x=>signs.flatMap(y=>signs.map(z=>[x,y,z] as V)));
  case 8:return [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  case 12:return dual(ico);
  case 20:return ico;
  case 10:{
   const n=5,edge=2*Math.sin(Math.PI/n),diagonal=2*Math.sin(Math.PI/(2*n)),h=Math.sqrt(edge*edge-diagonal*diagonal)/2;
   return dual(signs.flatMap((y,r)=>Array.from({length:n},(_,i)=>{const a=(2*i+r)*Math.PI/n;return [Math.cos(a),y*h,Math.sin(a)] as V})));
  }
  default:throw new Error("Unsupported polyhedron");
 }
}
export function diceFaces(sides:number):Face[]{
 const p=points(sides),scale=1/Math.max(...p.map(norm)),faces=hull(p.map(v=>mul(v,scale)));
 if(faces.length!==sides)throw Error("Invalid polyhedron");
 // Match opposing faces to complementary values when symmetry allows.
 const unassigned=new Set(faces);let low=1,high=sides;
 for(const f of faces){
  if(!unassigned.has(f))continue;
  const opposite=[...unassigned].find(g=>g!==f&&dot(f.normal,g.normal)<-.99999);
  f.value=low++;unassigned.delete(f);
  if(opposite){opposite.value=high--;unassigned.delete(opposite)}
 }
 return faces;
}
export function displayDice(sides:number,values:number[]):{sides:number;value:number;label:(value:number)=>string}[]{
 const normal=(value:number)=>String(value),ones=(value:number)=>String(value%10),tens=(value:number)=>String(value%10)+"0";
 if(sides===100)return values.flatMap(v=>[{sides:10,value:Math.floor(v%100/10)||10,label:tens},{sides:10,value:v%10||10,label:ones}]);
 return values.map(value=>({sides,value,label:sides===10?ones:normal}));
}
