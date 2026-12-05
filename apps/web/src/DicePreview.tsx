import {useEffect,useRef} from "react";
import {Engine,Scene,ArcRotateCamera,HemisphericLight,Vector3,Mesh,VertexData,TransformNode,StandardMaterial,DynamicTexture,Color3,Color4,Quaternion} from "@babylonjs/core";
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
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  if(!canvas.current)return;
  let engine:Engine|undefined;
  try{
   engine=new Engine(canvas.current,true);const scene=new Scene(engine);scene.clearColor=new Color4(.09,.11,.15,1);
   const dice=displayDice(roll.sides,roll.values).slice(0,6);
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
    return {root,final};
   });
   const start=performance.now();
   engine.runRenderLoop(()=>{const t=Math.min((performance.now()-start)/1400,1);for(const [i,m] of models.entries()){
    const spin=Quaternion.RotationYawPitchRoll(Math.min(t,.7)*14+i,Math.min(t,.7)*17,Math.min(t,.7)*9);
    m.root.rotationQuaternion=t<.7?spin:Quaternion.Slerp(spin,m.final,1-Math.pow(1-(t-.7)/.3,3));
   }scene.render();if(t>=1)engine?.stopRenderLoop()});
  }catch{engine?.dispose();return}
  return()=>engine?.dispose();
 },[roll.id,roll.sides,roll.values]);
 return <div className="dice-preview"><canvas ref={canvas} width={480} height={180}/><strong>{roll.total}</strong><small>Серверный результат: {roll.values.join(", ")}. 3D-анимация заданных граней; физика пока не подключена.</small></div>
}
