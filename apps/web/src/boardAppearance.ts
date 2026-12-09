import type {Cell,Light} from "@loreforge/contracts";
export function lightColor(cell:Cell,lights:Light[]):{color:string;opacity:number}{
 let best=-1,nearest:Light|undefined;
 for(const light of lights){const distance=Math.hypot(cell.x-light.x,cell.y-light.y);if(distance>light.radius)continue;const weight=1-distance/(light.radius+1);if(weight>best){best=weight;nearest=light}}
 const appearance=nearest?.appearance;return {color:appearance?.color??"#ffc56c",opacity:appearance?Math.min(.38,.16*appearance.intensity/1.8):.16};
}
export function tintMatrix(color:string){const r=parseInt(color.slice(1,3),16)/255,g=parseInt(color.slice(3,5),16)/255,b=parseInt(color.slice(5,7),16)/255;return `${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0`}
