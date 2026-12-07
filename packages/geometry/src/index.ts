import type {Cell,Wall,Tile,SceneMeta,Light,MapArea} from "@loreforge/contracts";
export const key=(p:Cell)=>p.x+","+p.y;
export const inBounds=(scene:SceneMeta,p:Cell)=>Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.y>=0&&p.x<scene.width&&p.y<scene.height;
type Point={x:number;y:number};
const center=(p:Cell):Point=>({x:p.x+.5,y:p.y+.5});
const orient=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const eps=1e-8;
const within=(a:Point,b:Point,p:Point)=>Math.min(a.x,b.x)-eps<=p.x&&p.x<=Math.max(a.x,b.x)+eps&&Math.min(a.y,b.y)-eps<=p.y&&p.y<=Math.max(a.y,b.y)+eps;
export function segmentsIntersect(a:Point,b:Point,c:Point,d:Point){
 const x=orient(a,b,c),y=orient(a,b,d),z=orient(c,d,a),w=orient(c,d,b);
 if(x*y<0&&z*w<0)return true;
 return Math.abs(x)<eps&&within(a,b,c)||Math.abs(y)<eps&&within(a,b,d)||Math.abs(z)<eps&&within(c,d,a)||Math.abs(w)<eps&&within(c,d,b);
}
function wallBlocks(a:Point,b:Point,walls:Wall[]){
 return walls.some(w=>!w.open&&segmentsIntersect(a,b,{x:w.ax,y:w.ay},{x:w.bx,y:w.by}));
}
export function lineVisible(from:Cell,to:Cell,blocked:Set<string>,walls:Wall[]){
 if(key(from)===key(to))return true;
 const a=center(from),b=center(to);
 if(wallBlocks(a,b,walls))return false;
 const steps=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)*4);
 for(let i=1;i<steps;i++){const p={x:Math.floor(a.x+(b.x-a.x)*i/steps),y:Math.floor(a.y+(b.y-a.y)*i/steps)};if(key(p)!==key(from)&&key(p)!==key(to)&&blocked.has(key(p)))return false}
 return true;
}
export function visibleCells(scene:SceneMeta,origins:Cell[],tiles:Tile[],walls:Wall[]):Cell[]{
 const blocked=new Set(tiles.filter(t=>t.terrain==="wall").map(key)),found=new Map<string,Cell>(),r=scene.visionRadius;
 for(const from of origins){for(let y=Math.max(0,from.y-r);y<Math.min(scene.height,from.y+r+1);y++)for(let x=Math.max(0,from.x-r);x<Math.min(scene.width,from.x+r+1);x++){
  const p={x,y};if((x-from.x)**2+(y-from.y)**2>r*r||found.has(key(p)))continue;
  if(lineVisible(from,p,blocked,walls))found.set(key(p),p);
 }}
 return [...found.values()];
}
const cardinal=[[1,0],[-1,0],[0,1],[0,-1]] as const;
const diagonalSteps=[[1,1],[1,-1],[-1,1],[-1,-1]] as const;
function neighbors(scene:SceneMeta,p:Cell,blocked:Set<string>,walls:Wall[],allowed?:ReadonlySet<string>){
 const pass=(n:Cell)=>inBounds(scene,n)&&!blocked.has(key(n))&&(!allowed||allowed.has(key(n)));
 const edge=(a:Cell,b:Cell)=>!wallBlocks(center(a),center(b),walls);
 const result:{cell:Cell;diagonal:boolean}[]=[];
 const steps=scene.movementMode&&scene.movementMode!=="orthogonal"?[...cardinal,...diagonalSteps]:cardinal;
 for(const [dx,dy] of steps){
  const n={x:p.x+dx,y:p.y+dy};if(!pass(n)||!edge(p,n))continue;
  const diagonal=dx!==0&&dy!==0;
  if(diagonal){
   const a={x:p.x+dx,y:p.y},b={x:p.x,y:p.y+dy};
   if(!pass(a)||!pass(b)||!edge(p,a)||!edge(p,b)||!edge(a,n)||!edge(b,n))continue;
  }
  result.push({cell:n,diagonal});
 }
 return result;
}
export function findPath(scene:SceneMeta,from:Cell,to:Cell,tiles:Tile[],walls:Wall[],allowed?:ReadonlySet<string>):Cell[]|null{
 if(!inBounds(scene,from)||!inBounds(scene,to))return null;
 const blocked=new Set(tiles.filter(t=>t.terrain==="wall").map(key));
 if(blocked.has(key(to))||allowed&&!allowed.has(key(to)))return null;
 const queue=[from],seen=new Map<string,Cell|null>([[key(from),null]]);
 for(let i=0;i<queue.length;i++){const p=queue[i]!;if(key(p)===key(to)){const result=[p];let prev=seen.get(key(p));while(prev){result.push(prev);prev=seen.get(key(prev))}return result.reverse()}
  for(const {cell:n} of neighbors(scene,p,blocked,walls,allowed)){if(seen.has(key(n)))continue;seen.set(key(n),p);queue.push(n)}
 }
 return null;
}
/** Least-cost movement using bounded half-cell integer buckets.
 * Entering difficult terrain costs two cells; leaving it does not.
 * Unknown cells and closed walls remain forbidden. */
export function movementCost(scene:SceneMeta,from:Cell,to:Cell,tiles:Tile[],walls:Wall[],allowed?:ReadonlySet<string>):number|null{
 if(!inBounds(scene,from)||!inBounds(scene,to))return null;
 const blocked=new Set(tiles.filter(t=>t.terrain==="wall").map(key));
 const difficult=new Set(tiles.filter(t=>t.terrain==="difficult").map(key));
 const dest=key(to);if(blocked.has(dest)||allowed&&!allowed.has(dest))return null;
 const start=key(from),limit=6*scene.width*scene.height;
 const best=new Map<string,number>([[start,0]]),buckets:Cell[][]=Array.from({length:limit+1},()=>[]);
 buckets[0]!.push(from);
 for(let cost=0;cost<=limit;cost++)for(const p of buckets[cost]!){
  const k=key(p);if(best.get(k)!==cost)continue;if(k===dest)return cost/2;
  for(const {cell:n,diagonal} of neighbors(scene,p,blocked,walls,allowed)){
   const nk=key(n),step=diagonal&&scene.movementMode==="diagonal-1.5"?3:2;
   const next=cost+step*(difficult.has(nk)?2:1);
   if(next>limit||next>=(best.get(nk)??Infinity))continue;
   best.set(nk,next);buckets[next]!.push(n);
  }
 }
 return null;
}
export function knownWall(w:Wall,explored:Set<string>){
 const steps=Math.max(1,Math.ceil(Math.hypot(w.bx-w.ax,w.by-w.ay)*2));
 for(let i=0;i<=steps;i++){const x=w.ax+(w.bx-w.ax)*i/steps,y=w.ay+(w.by-w.ay)*i/steps;
  if(![Math.floor(x-.01),Math.floor(x+.01)].some(a=>[Math.floor(y-.01),Math.floor(y+.01)].some(b=>explored.has(key({x:a,y:b})))))return false;
 }
 return true;
}

export function illuminatedCells(scene:SceneMeta,lights:Light[],tiles:Tile[],walls:Wall[]):Cell[]{
 const blocked=new Set(tiles.filter(t=>t.terrain==="wall").map(key)),found=new Map<string,Cell>();
 for(const l of lights){
  for(let y=Math.max(0,l.y-l.radius);y<Math.min(scene.height,l.y+l.radius+1);y++)for(let x=Math.max(0,l.x-l.radius);x<Math.min(scene.width,l.x+l.radius+1);x++){
   const p={x,y};if(found.has(key(p))||(x-l.x)**2+(y-l.y)**2>l.radius*l.radius)continue;
   if(lineVisible(l,p,blocked,walls))found.set(key(p),p);
  }
 }
 return [...found.values()];
}
export function darkVisibleCells(scene:SceneMeta,origins:(Cell&{darkvision?:number})[],tiles:Tile[],walls:Wall[],lit:Cell[]):Cell[]{
 if(scene.lighting!=="dark")return visibleCells(scene,origins,tiles,walls);
 const lightKeys=new Set(lit.map(key)),blocked=new Set(tiles.filter(t=>t.terrain==="wall").map(key)),found=new Map<string,Cell>();
 for(const from of origins){
  const r=Math.max(scene.visionRadius,from.darkvision??0);
  for(let y=Math.max(0,from.y-r);y<Math.min(scene.height,from.y+r+1);y++)for(let x=Math.max(0,from.x-r);x<Math.min(scene.width,from.x+r+1);x++){
   const p={x,y},d=(x-from.x)**2+(y-from.y)**2;
   if(found.has(key(p)))continue;
   if(d!==0&&!(d<=scene.visionRadius**2&&lightKeys.has(key(p)))&&d>(from.darkvision??0)**2)continue;
   if(lineVisible(from,p,blocked,walls))found.set(key(p),p);
  }
 }
 return [...found.values()];
}
export function areaCells(scene:SceneMeta,area:Pick<MapArea,"from"|"to"|"kind">):Cell[]{
 const {from:a,to:b}=area,dx=b.x-a.x,dy=b.y-a.y,r2=dx*dx+dy*dy,result:Cell[]=[];
 if(area.kind==="line"){
  const steps=Math.max(Math.abs(dx),Math.abs(dy),1),seen=new Set<string>();
  for(let i=0;i<=steps;i++){const p={x:Math.round(a.x+dx*i/steps),y:Math.round(a.y+dy*i/steps)};if(inBounds(scene,p)&&!seen.has(key(p))){seen.add(key(p));result.push(p)}}return result;
 }
 for(let y=0;y<scene.height;y++)for(let x=0;x<scene.width;x++){
  if(area.kind==="circle"?(x-a.x)**2+(y-a.y)**2<=r2:x>=Math.min(a.x,b.x)&&x<=Math.max(a.x,b.x)&&y>=Math.min(a.y,b.y)&&y<=Math.max(a.y,b.y))result.push({x,y});
 }
 return result;
}
