import type {MapObject,ObjectBatchOperation} from "@loreforge/contracts";
/** All coordinates are integer cells. Rotate about the group's top-left bounding box. */
export function transformObjects(objects:MapObject[],op:Exclude<ObjectBatchOperation,{kind:"delete"}>):MapObject[]{
 const left=Math.min(...objects.map(o=>o.x)),top=Math.min(...objects.map(o=>o.y));
 const right=Math.max(...objects.map(o=>o.x+o.width)),bottom=Math.max(...objects.map(o=>o.y+o.height));
 return objects.map(o=>{
  switch(op.kind){
   case "move":case "duplicate":return {...o,x:o.x+op.dx,y:o.y+op.dy};
   case "rotate":return {...o,x:left+bottom-o.y-o.height,y:top+o.x-left,width:o.height,height:o.width,rotation:(((o.rotation??0)+90)%360) as MapObject["rotation"]};
   case "mirror":{
    const quarter=(o.rotation??0)%180!==0;
    const flipX=(op.axis==="x")!==quarter;
    return {...o,...(op.axis==="x"?{x:left+right-o.x-o.width}:{y:top+bottom-o.y-o.height}),...(flipX?{flipX:!o.flipX}:{flipY:!o.flipY})};
   }
   case "layer":return {...o,layer:op.layer};
   case "order":return {...o,order:op.order};
   case "opacity":return {...o,opacity:op.opacity};
   case "visibility":return {...o,hidden:op.hidden};
  }
 });
}
