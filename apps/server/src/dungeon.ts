import type {Tile,Cell} from "@loreforge/contracts";
/** Deterministic room-and-corridor generator. Seed is not used for game RNG. */
export function generateDungeon(width:number,height:number,seed:number,wanted:number):{tiles:Tile[];rooms:{x:number;y:number;width:number;height:number}[]}{
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<12||height<12||width>60||height>60||!Number.isInteger(wanted)||wanted<2||wanted>20)throw RangeError("Invalid dungeon dimensions");
 let state=seed>>>0;
 const next=()=>{state=(state+0x6d2b79f5)>>>0;let t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296};
 const int=(min:number,max:number)=>min+Math.floor(next()*(max-min+1));
 const floors=new Set<string>(),rooms:{x:number;y:number;width:number;height:number}[]=[];
 const carve=(x:number,y:number)=>{if(x>0&&y>0&&x<width-1&&y<height-1)floors.add(x+","+y)};
 const center=(r:{x:number;y:number;width:number;height:number}):Cell=>({x:r.x+Math.floor(r.width/2),y:r.y+Math.floor(r.height/2)});
 for(let attempt=0;attempt<wanted*100&&rooms.length<wanted;attempt++){
  const w=int(3,Math.min(9,width-4)),h=int(3,Math.min(9,height-4)),r={x:int(1,width-w-1),y:int(1,height-h-1),width:w,height:h};
  if(rooms.some(p=>r.x<p.x+p.width+1&&r.x+r.width+1>p.x&&r.y<p.y+p.height+1&&r.y+r.height+1>p.y))continue;
  for(let y=r.y;y<r.y+h;y++)for(let x=r.x;x<r.x+w;x++)carve(x,y);
  const old=rooms.at(-1);if(old){const a=center(old),b=center(r);if(next()<.5){for(let x=Math.min(a.x,b.x);x<=Math.max(a.x,b.x);x++)carve(x,a.y);for(let y=Math.min(a.y,b.y);y<=Math.max(a.y,b.y);y++)carve(b.x,y)}else{for(let y=Math.min(a.y,b.y);y<=Math.max(a.y,b.y);y++)carve(a.x,y);for(let x=Math.min(a.x,b.x);x<=Math.max(a.x,b.x);x++)carve(x,b.y)}}
  rooms.push(r);
 }
 // Very small maps may fit only one room. Always create a connected usable floor.
 if(!rooms.length)throw Error("Dungeon generation failed");
 const tiles:Tile[]=Array.from({length:width*height},(_,i)=>({x:i%width,y:Math.floor(i/width),terrain:floors.has(i%width+","+Math.floor(i/width))?"stone":"wall"}));
 return {tiles,rooms};
}
