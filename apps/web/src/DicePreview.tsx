import {useEffect,useRef,useState} from "react";
import {Engine,Scene,ArcRotateCamera,HemisphericLight,Vector3,Mesh,VertexData,TransformNode,StandardMaterial,DynamicTexture,Color3,Color4,Quaternion,MeshBuilder} from "@babylonjs/core";
import type {Roll} from "@loreforge/contracts";
import {diceFaces,displayDice} from "./diceGeometry";
import type {V} from "./diceGeometry";
const vec=(v:V)=>new Vector3(...v);
function orient(from:Vector3,to:Vector3){
 const dot=Math.max(-1,Math.min(1,Vector3.Dot(from,to)));
 if(dot>.999999)return Quaternion.Identity();
 const cross=Vector3.Cross(from,to);
 if(dot<-.999999){const axis=Vector3.Cross(from,Math.abs(from.y)<.9?Vector3.Up():Vector3.Right()).normalize();return Quaternion.RotationAxis(axis,Math.PI)}
 return Quaternion.RotationAxis(cross.normalize(),Math.acos(dot));
}
function mesh(scene:Scene,name:string,positions:number[],indices:number[],normals:number[],uvs?:number[]){
 const m=new Mesh(name,scene),data=new VertexData();
 data.positions=positions;data.indices=indices;data.normals=normals;if(uvs)data.uvs=uvs;data.applyToMesh(m);return m;
}
export default function DicePreview({roll}:{roll:Roll}){
 const canvas=useRef<HTMLCanvasElement>(null),[physics,setPhysics]=useState(false);
 useEffect(()=>{setPhysics(false)},[roll.id]);
 useEffect(()=>{
  if(!canvas.current)return;
  let engine:Engine|undefined,disposed=false,free: (()=>void)|undefined;
  try{
   engine=new Engine(canvas.current,true);const scene=new Scene(engine);scene.clearColor=new Color4(.09,.11,.15,1);
   const dice=(roll.groups?roll.groups.flatMap(g=>displayDice(g.sides,g.values)):displayDice(roll.sides,roll.values)).slice(0,6);
   const camera=new ArcRotateCamera("cam",-Math.PI/2,.7,Math.max(4,dice.length*2.7),Vector3.Zero(),scene);camera.setTarget(Vector3.Zero());camera.getViewMatrix();
   new HemisphericLight("light",new Vector3(1,2,-1),scene);
   const material=new StandardMaterial("bronze",scene);material.diffuseColor=new Color3(.67,.42,.18);material.specularColor=new Color3(.9,.75,.45);material.backFaceCulling=false;
   const models=dice.map((die,i)=>{
    const root=new TransformNode("die"+i,scene);root.position.x=(i-(dice.length-1)/2)*2.25;root.rotationQuaternion=Quaternion.Identity();
    const faces=diceFaces(die.sides);const positions:number[]=[],normals:number[]=[],indices:number[]=[];
    for(const f of faces){
     const start=positions.length/3;for(const p of f.vertices){positions.push(...p);normals.push(...f.normal)}
     for(let j=1;j<f.vertices.length-1;j++)indices.push(start,start+j,start+j+1);
     const n=vec(f.normal),c=vec(f.center).add(n.scale(.009)),u=vec(f.vertices[0]!).subtract(vec(f.center)).normalize(),v=Vector3.Cross(n,u).normalize();
     const size=Math.min(...f.vertices.map((a,j)=>{const b=f.vertices[(j+1)%f.vertices.length]!;const edge=vec(b).subtract(vec(a));return Vector3.Cross(edge,vec(f.center).subtract(vec(a))).length()/edge.length()}))*.68;
     const p=[c.subtract(u.scale(size)).subtract(v.scale(size)),c.add(u.scale(size)).subtract(v.scale(size)),c.add(u.scale(size)).add(v.scale(size)),c.subtract(u.scale(size)).add(v.scale(size))];
     const label=mesh(scene,"label",p.flatMap(a=>a.asArray()),[0,1,2,0,2,3],[...f.normal,...f.normal,...f.normal,...f.normal],[0,0,1,0,1,1,0,1]);label.parent=root;
     const texture=new DynamicTexture("number",{width:128,height:128},scene,false);texture.hasAlpha=true;texture.drawText(die.label(f.value),null,85,"bold 70px Arial","#ffffff","transparent",true);
     const ink=new StandardMaterial("ink",scene);ink.diffuseTexture=texture;ink.useAlphaFromDiffuseTexture=true;ink.emissiveColor=Color3.White();ink.disableLighting=true;ink.backFaceCulling=false;label.material=ink;
    }
    const body=mesh(scene,"body",positions,indices,normals);body.parent=root;body.material=material;
    const face=faces.find(f=>f.value===die.value)!;
    const final=orient(vec(face.normal),camera.position.subtract(root.position).normalize());
    return {root,final,vertices:new Float32Array(faces.flatMap(f=>f.vertices.flat())),targetX:root.position.x};
   });
   const current=engine;
   // Physics is presentation only. The server's cryptographic result is authoritative.
   // Fixed 60 Hz simulation, then a short explicit presentation alignment.
   const run=async()=>{
    try{
     const R=await import("@dimforge/rapier3d-compat");await R.init();
     if(disposed)return;
     const world=new R.World({x:0,y:-9.81,z:0});free=()=>world.free();world.timestep=1/60;
     const half=Math.max(3,dice.length*1.35);
     const floor=MeshBuilder.CreateGround("tray",{width:half*2+1,height:5},scene);floor.position.y=-1;
     const tray=new StandardMaterial("trayMaterial",scene);tray.diffuseColor=new Color3(.12,.15,.19);floor.material=tray;
     world.createCollider(R.ColliderDesc.cuboid(half+.5,.1,2.5).setTranslation(0,-1.1,0).setFriction(.65));
     for(const side of [-1,1]){
      world.createCollider(R.ColliderDesc.cuboid(.1,2,2.5).setTranslation(side*(half+.5),1,0));
      world.createCollider(R.ColliderDesc.cuboid(half+.5,2,.1).setTranslation(0,1,side*2.5));
     }
     const bodies=models.map((m,i)=>{
      const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(m.targetX*.75,2.3+i*.15,-.5).setLinvel((i%2===0?1:-1)*1.3,1.5,2.4).setAngvel({x:5+i,y:8+i,z:4-i*.2}).setLinearDamping(.25).setAngularDamping(.35).setCcdEnabled(true));
      const shape=R.ColliderDesc.convexHull(m.vertices);if(!shape)throw Error("Invalid die collider");
      world.createCollider(shape.setRestitution(.45).setFriction(.6).setDensity(1),body);return body;
     });
     setPhysics(true);
     const started=performance.now();let ticks=0;
     let settle:{pos:Vector3;rot:Quaternion}[]|undefined;
     current.runRenderLoop(()=>{
      if(disposed)return;
      const elapsed=(performance.now()-started)/1000,desired=Math.min(108,Math.floor(elapsed*60));
      while(ticks<desired){world.step();ticks++}
      if(elapsed<1.8){
       for(const [i,m] of models.entries()){const b=bodies[i]!,p=b.translation(),q=b.rotation();m.root.position.set(p.x,p.y,p.z);m.root.rotationQuaternion=new Quaternion(q.x,q.y,q.z,q.w)}
      }else{
       if(!settle)settle=models.map(m=>({pos:m.root.position.clone(),rot:m.root.rotationQuaternion!.clone()}));
       const t=Math.min(1,(elapsed-1.8)/.55),ease=1-(1-t)**3;
       for(const [i,m] of models.entries()){const old=settle[i]!;m.root.position=Vector3.Lerp(old.pos,new Vector3(m.targetX,0,0),ease);m.root.rotationQuaternion=Quaternion.Slerp(old.rot,m.final,ease)}
      }
      scene.render();if(elapsed>=2.35)current.stopRenderLoop();
     });
    }catch{
     free?.();free=undefined;if(disposed)return;setPhysics(false);
     const start=performance.now();current.runRenderLoop(()=>{const t=Math.min((performance.now()-start)/1400,1);for(const [i,m] of models.entries()){const spin=Quaternion.RotationYawPitchRoll(Math.min(t,.7)*14+i,Math.min(t,.7)*17,Math.min(t,.7)*9);m.root.rotationQuaternion=t<.7?spin:Quaternion.Slerp(spin,m.final,1-Math.pow(1-(t-.7)/.3,3))}scene.render();if(t>=1)current.stopRenderLoop()});
    }
   };void run();
  }catch{engine?.dispose();return}
  return()=>{disposed=true;engine?.dispose();free?.()};
 },[roll.id]);
 return <div className="dice-preview"><canvas ref={canvas} width={480} height={180}/><strong>{roll.total}</strong><small>Серверный результат: {roll.formula?roll.formula+" · ":""}{roll.groups?roll.groups.map(g=>(g.sign<0?"−":"+")+"D"+g.sides+" ["+g.values.map((v,i)=>g.keptIndices===undefined||g.keptIndices.includes(i)?String(v):v+" (отброшен)").join(", ")+"]").join(" "):roll.values.join(", ")}. {physics?"Физика Rapier + выравнивание заданных сервером граней.":"3D-анимация заданных граней (резервный режим)." }</small></div>
}
