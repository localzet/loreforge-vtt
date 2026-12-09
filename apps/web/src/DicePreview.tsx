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
export default function DicePreview({roll,onSettled,animate=true}:{roll:Roll;animate?:boolean;onSettled:(id:string)=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),[settled,setSettled]=useState(false),[unavailable,setUnavailable]=useState(false);
 const notify=useRef(onSettled);notify.current=onSettled;
 const allDice=roll.groups?roll.groups.flatMap(g=>displayDice(g.sides,g.values)):displayDice(roll.sides,roll.values);
 const visibleCount=Math.min(allDice.length,12);
 useEffect(()=>{
  if(!canvas.current)return;
  let engine:Engine|undefined,disposed=false;
  const finish=()=>{if(!disposed){setSettled(true);notify.current(roll.id)}};
  try{
   engine=new Engine(canvas.current,true);const scene=new Scene(engine);scene.clearColor=new Color4(.055,.05,.045,1);
   const dice=allDice.slice(0,12),cols=Math.min(dice.length,4),rows=Math.ceil(dice.length/Math.max(1,cols));
   const camera=new ArcRotateCamera("cam",-Math.PI/2,.42,Math.max(4.6,cols*3.1,rows*4.5),Vector3.Zero(),scene);camera.setTarget(Vector3.Zero());camera.getViewMatrix();
   new HemisphericLight("light",new Vector3(1,2,-1),scene);
   const material=new StandardMaterial("bronze",scene);material.diffuseColor=new Color3(.19,.12,.07);material.specularColor=new Color3(.95,.68,.3);material.backFaceCulling=false;
   const models=dice.map((die,i)=>{
    const root=new TransformNode("die"+i,scene);root.position.x=(i%cols-(Math.min(cols,dice.length-Math.floor(i/cols)*cols)-1)/2)*2.25;root.position.z=(Math.floor(i/cols)-(rows-1)/2)*2.25;root.rotationQuaternion=Quaternion.Identity();
    const faces=diceFaces(die.sides);const positions:number[]=[],normals:number[]=[],indices:number[]=[];
    for(const f of faces){
     const start=positions.length/3;for(const p of f.vertices){positions.push(...p);normals.push(...f.normal)}
     for(let j=1;j<f.vertices.length-1;j++)indices.push(start,start+j,start+j+1);
     const n=vec(f.normal),c=vec(f.center).add(n.scale(.009)),u=vec(f.vertices[0]!).subtract(vec(f.center)).normalize(),v=Vector3.Cross(n,u).normalize();
     const size=Math.min(...f.vertices.map((a,j)=>{const b=f.vertices[(j+1)%f.vertices.length]!;const edge=vec(b).subtract(vec(a));return Vector3.Cross(edge,vec(f.center).subtract(vec(a))).length()/edge.length()}))*.68;
     const p=[c.subtract(u.scale(size)).subtract(v.scale(size)),c.add(u.scale(size)).subtract(v.scale(size)),c.add(u.scale(size)).add(v.scale(size)),c.subtract(u.scale(size)).add(v.scale(size))];
     const label=mesh(scene,"label",p.flatMap(a=>a.asArray()),[0,1,2,0,2,3],[...f.normal,...f.normal,...f.normal,...f.normal],[0,0,1,0,1,1,0,1]);label.parent=root;
     const texture=new DynamicTexture("number",{width:128,height:128},scene,false);texture.hasAlpha=true;texture.drawText(die.label(f.value),null,85,"bold 70px Arial","#ffdc8d","transparent",true);
     const ink=new StandardMaterial("ink",scene);ink.diffuseTexture=texture;ink.useAlphaFromDiffuseTexture=true;ink.emissiveColor=Color3.White();ink.disableLighting=true;ink.backFaceCulling=false;label.material=ink;
    }
    const body=mesh(scene,"body",positions,indices,normals);body.parent=root;body.material=material;body.enableEdgesRendering(.96);body.edgesWidth=1.5;body.edgesColor=new Color4(.85,.55,.18,.85);
    const face=faces.find(f=>f.value===die.value)!;
    let final=orient(vec(face.normal),Vector3.Up());
    if(die.sides===4){const support=faces.find(f=>f!==face)!;const base=orient(vec(support.normal),Vector3.Down());const direction=vec(face.normal).rotateByQuaternionToRef(base,new Vector3());const desired=camera.position.subtract(root.position);const yaw=Math.atan2(desired.x,desired.z)-Math.atan2(direction.x,direction.z);final=Quaternion.RotationAxis(Vector3.Up(),yaw).multiply(base)}
    const vertices=faces.flatMap(f=>f.vertices).map(vec);
    return {root,final,vertices,target:root.position.clone()};
   });
   const current=engine;
   // Animate to the server-authoritative face before the final contact. No second roll.
   const floor=MeshBuilder.CreateGround("tray",{width:Math.max(4,cols*2.6),height:Math.max(4,rows*2.7)},scene);floor.position.y=-1;
   const tray=new StandardMaterial("trayMaterial",scene);tray.diffuseColor=new Color3(.09,.07,.05);floor.material=tray;
   const started=performance.now(),duration=1550;
   current.runRenderLoop(()=>{
    if(disposed)return;
    const t=animate?Math.min(1,(performance.now()-started)/duration):1,remaining=1-t;
    for(const [i,m] of models.entries()){
     const ease=remaining*remaining;
     const spin=Quaternion.RotationAxis(new Vector3(1,.35+i*.11,.7).normalize(),ease*Math.PI*2*(3.25+i*.12));
     const q=spin.multiply(m.final);m.root.rotationQuaternion=q;
     const bottom=Math.min(...m.vertices.map(v=>v.rotateByQuaternionToRef(q,new Vector3()).y));
     const bounce=t<.58?Math.sin(Math.PI*t/.58)*1.8:t<.82?Math.sin(Math.PI*(t-.58)/.24)*.62:Math.sin(Math.PI*(t-.82)/.18)*.16;
     m.root.position.set(m.target.x+(i%2===0?-1:1)*remaining*.65,-1-bottom+Math.max(0,bounce),m.target.z+remaining*.8);
    }
    try{scene.render()}catch{current.stopRenderLoop();setUnavailable(true);finish();return}if(t>=1){current.stopRenderLoop();finish()}
   });
  }catch{engine?.dispose();setUnavailable(true);finish();return}
  return()=>{disposed=true;engine?.dispose()};
 },[roll.id]);
 return <div className="dice-preview">{!unavailable&&<canvas ref={canvas} width={480} height={visibleCount>4?260:180}/>}<strong aria-live="polite">{settled?roll.total:"Бросок…"}</strong>{settled&&<small>Серверный результат: {roll.formula?roll.formula+" · ":""}{roll.groups?roll.groups.map(g=>(g.sign<0?"−":"+")+"D"+g.sides+" ["+g.values.map((v,i)=>g.keptIndices===undefined||g.keptIndices.includes(i)?String(v):v+" (отброшен)").join(", ")+"]").join(" "):roll.values.join(", ")}. {unavailable?"3D недоступно.":allDice.length>visibleCount?`Показано ${visibleCount} из ${allDice.length} кубиков.`:"Грани согласованы с сервером."}</small>}</div>
}
