import {useEffect,useRef} from "react";
import {Engine,Scene,ArcRotateCamera,HemisphericLight,Vector3,MeshBuilder,StandardMaterial,Color3,Color4} from "@babylonjs/core";
import type {Roll} from "@loreforge/contracts";
export default function DicePreview({roll}:{roll:Roll}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  if(!canvas.current||![4,6,8,12,20].includes(roll.sides))return;
  let engine:Engine|undefined;
  try{
   engine=new Engine(canvas.current,true);const scene=new Scene(engine);scene.clearColor=new Color4(.09,.11,.15,1);
   const camera=new ArcRotateCamera("cam",-Math.PI/2,1.05,4,Vector3.Zero(),scene);camera.setTarget(Vector3.Zero());
   new HemisphericLight("light",new Vector3(1,2,-1),scene);
   const mat=new StandardMaterial("bronze",scene);mat.diffuseColor=new Color3(.67,.42,.18);mat.specularColor=new Color3(.9,.75,.45);
   const types:Record<number,number>={4:0,8:1,12:2,20:3};
   const mesh=roll.sides===6?MeshBuilder.CreateBox("die",{size:1.35},scene):MeshBuilder.CreatePolyhedron("die",{type:types[roll.sides]!,size:1.15},scene);mesh.material=mat;
   const start=performance.now();
   engine.runRenderLoop(()=>{const t=Math.min((performance.now()-start)/1000,1.2);mesh.rotation.set(t*5,t*7,t*2);scene.render();if(t>=1.2)engine?.stopRenderLoop()});
  }catch{engine?.dispose();return}
  return()=>engine?.dispose();
 },[roll.id,roll.sides]);
 return <div className="dice-preview">{[4,6,8,12,20].includes(roll.sides)&&<canvas ref={canvas} width={220} height={130}/>}<strong>{roll.total}</strong><small>Серверный результат • визуальный предпросмотр, не физический бросок</small></div>
}
