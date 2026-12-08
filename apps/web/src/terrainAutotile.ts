import type {Tile} from "@loreforge/contracts";
export const terrainKey=(x:number,y:number)=>x+","+y;
/** Only pass the already-authorized projected tiles. Unknown neighbors never influence masks. */
export function terrainMasks(tiles:readonly Tile[]){
 const cells=new Map(tiles.map(t=>[terrainKey(t.x,t.y),t.terrain]));
 return tiles.map(t=>({...t,mask:[[0,-1,1],[1,0,2],[0,1,4],[-1,0,8]].reduce((mask,[dx,dy,bit])=>cells.get(terrainKey(t.x+dx!,t.y+dy!))===t.terrain?mask|bit!:mask,0)}));
}
export function atlasCell(mask:number){if(!Number.isInteger(mask)||mask<0||mask>15)throw Error("Invalid terrain mask");return {x:mask%4,y:Math.floor(mask/4)}}
