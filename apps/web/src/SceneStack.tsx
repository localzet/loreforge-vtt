import {useEffect,useRef,useState} from "react";
import {Engine,Scene,ArcRotateCamera,HemisphericLight,DirectionalLight,PointLight,Vector3,Color3,Color4,StandardMaterial,MeshBuilder,Mesh,TransformNode,VertexData,GlowLayer,Texture,ParticleSystem,DynamicTexture,GizmoManager,PointerEventTypes,ShadowGenerator,Node} from "@babylonjs/core";
import {fetchAsset} from "./mapAssetFiles";
import {terrainMasks,atlasCell} from "./terrainAutotile";
import type {Command,Snapshot,SceneData,MapObject} from "@loreforge/contracts";
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
type Intent=WithoutId<Command>;
type Level=Pick<SceneData,"scene"|"tiles"|"walls"|"lights"|"objects"|"tokens">;
type GizmoMode="position"|"rotation"|"scale";
const colors={stone:"#81766a",grass:"#455b3b",water:"#226272",difficult:"#7a5938",wall:"#51483e"};
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
export default function SceneStack({snapshot,access,send}:{snapshot:Snapshot;access:string;send:(c:Intent)=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),view=useRef<{alpha:number;beta:number;radius:number;target:Vector3}|null>(null),sendRef=useRef(send);sendRef.current=send;
 const [ids,setIds]=useState<string[]>([snapshot.scene.id]),[remote,setRemote]=useState<Level[]>([]),[active,setActive]=useState(snapshot.scene.id);
 const [gap,setGap]=useState(5),[ghost,setGhost]=useState(.27),[isolate,setIsolate]=useState(false),[lights,setLights]=useState(true),[wallHeight,setWallHeight]=useState(1.7),[weather,setWeather]=useState<"none"|"mist"|"snow"|"rain">("none"),[brightness,setBrightness]=useState(.82),[refresh,setRefresh]=useState(0),[error,setError]=useState(""),[renderError,setRenderError]=useState("");
 const [edit3d,setEdit3d]=useState(false),[gizmoMode,setGizmoMode]=useState<GizmoMode>("position"),[selectedObjectId,setSelectedObjectId]=useState<string|null>(null);
 useEffect(()=>{setIds([snapshot.scene.id]);setActive(snapshot.scene.id);setSelectedObjectId(null)},[snapshot.scene.id]);
 const selected=ids.filter(id=>snapshot.scenes.some(s=>s.id===id));const key=selected.filter(id=>id!==snapshot.scene.id).join(",");
 useEffect(()=>{setRemote([]);setError("");if(!key)return;const ctrl=new AbortController();void fetch("/api/v1/map-levels?ids="+encodeURIComponent(key),{headers:{Authorization:"Bearer "+access},signal:ctrl.signal,cache:"no-store"}).then(async r=>{if(!r.ok)throw Error("Не удалось загрузить уровни");const data=await r.json() as Level[];if(!ctrl.signal.aborted)setRemote(data)}).catch(e=>{if(!ctrl.signal.aborted)setError(String(e.message??e))});return()=>ctrl.abort()},[key,access,refresh]);
 const levels=selected.flatMap(id=>{const l=id===snapshot.scene.id?snapshot:remote.find(s=>s.scene.id===id);return l?[l]:[]});
 const selectedObject=snapshot.objects.find(o=>o.id===selectedObjectId)??null;
 useEffect(()=>{
  if(!canvas.current||!levels.length)return;
  let engine:Engine|undefined,observer:ResizeObserver|undefined,disposed=false,gizmos:GizmoManager|undefined;
  const abort=new AbortController(),urls:string[]=[];let cameraRef:ArcRotateCamera|undefined;
  try{
   engine=new Engine(canvas.current,true,{preserveDrawingBuffer:false,stencil:true,antialias:true});const scene=new Scene(engine);scene.clearColor=new Color4(.055,.061,.075,1);
   scene.imageProcessingConfiguration.toneMappingEnabled=true;scene.imageProcessingConfiguration.exposure=brightness;scene.imageProcessingConfiguration.contrast=1.16;
   const max=Math.max(...levels.map(l=>Math.max(l.scene.width,l.scene.height))),height=(levels.length-1)*gap;
   const camera=new ArcRotateCamera("editor-camera",-Math.PI/2.7,Math.PI/3.2,Math.max(max*1.75,height*1.8,12),new Vector3(0,height/2,0),scene);camera.lowerRadiusLimit=3;camera.upperRadiusLimit=250;camera.wheelPrecision=12;camera.panningSensibility=80;camera.attachControl(canvas.current,true);cameraRef=camera;if(view.current){camera.alpha=view.current.alpha;camera.beta=view.current.beta;camera.radius=view.current.radius;camera.setTarget(view.current.target)}
   const ambient=new HemisphericLight("ambient",new Vector3(0,1,0),scene);ambient.intensity=lights?brightness:1.1;ambient.groundColor=new Color3(.16,.13,.11);
   const sun=new DirectionalLight("key",new Vector3(-.6,-1,.4),scene);sun.position.set(-max,max*1.6,max);sun.intensity=.9;sun.diffuse=new Color3(1,.87,.72);
   const shadows=new ShadowGenerator(1024,sun);shadows.useBlurExponentialShadowMap=true;shadows.blurKernel=24;
   const glow=new GlowLayer("emissive",scene,{blurKernelSize:32});glow.intensity=.38;
   const flicker:PointLight[]=[],flames:Mesh[]=[],objectNodes=new Map<string,TransformNode>();
   if(weather==="mist"){scene.fogMode=Scene.FOGMODE_EXP2;scene.fogColor=new Color3(.23,.25,.29);scene.fogDensity=.025}
   if(weather==="snow"||weather==="rain"){const tex=new DynamicTexture("weather",{width:32,height:32},scene,false),ctx=tex.getContext();ctx.clearRect(0,0,32,32);ctx.fillStyle="#ffffff";ctx.fillRect(weather==="rain"?14:10,weather==="rain"?2:10,weather==="rain"?3:12,weather==="rain"?28:12);tex.update();const particles=new ParticleSystem("weather",700,scene);particles.particleTexture=tex;particles.emitter=new Vector3(0,height+10,0);particles.minEmitBox=new Vector3(-max/2,0,-max/2);particles.maxEmitBox=new Vector3(max/2,0,max/2);particles.minSize=weather==="rain"?.10:.08;particles.maxSize=weather==="rain"?.25:.17;particles.minLifeTime=1.5;particles.maxLifeTime=4;particles.emitRate=180;particles.direction1=new Vector3(-.2,-1,0);particles.direction2=new Vector3(.3,-1,.3);particles.minEmitPower=weather==="rain"?7:1.8;particles.maxEmitPower=weather==="rain"?11:3;particles.color1=new Color4(.8,.87,1,.65);particles.color2=new Color4(1,1,1,.8);particles.colorDead=new Color4(1,1,1,0);particles.start()}
   const textureCache=new Map<string,Promise<Texture>>();
   const textureFor=(id:string)=>{const existing=textureCache.get(id);if(existing)return existing;const promise=fetchAsset(id,access,abort.signal).then(blob=>{if(disposed)throw Error("Scene disposed");const url=URL.createObjectURL(blob);urls.push(url);return new Texture(url,scene,false,true)});textureCache.set(id,promise);return promise};
   const mat=(name:string,color:string,alpha:number,emissive=false)=>{const m=new StandardMaterial(name,scene);m.diffuseColor=Color3.FromHexString(color);m.specularColor=new Color3(.24,.2,.16);m.specularPower=48;m.alpha=alpha;if(emissive)m.emissiveColor=m.diffuseColor.scale(.8);return m};
   const box=(name:string,x:number,y:number,z:number,dx:number,dy:number,dz:number,m:StandardMaterial,parent:TransformNode)=>{const mesh=MeshBuilder.CreateBox(name,{width:dx,height:dy,depth:dz},scene);mesh.parent=parent;mesh.position.set(x,y,z);mesh.material=m;mesh.receiveShadows=true;shadows.addShadowCaster(mesh);return mesh};
   const cylinder=(name:string,x:number,y:number,z:number,diameter:number,depth:number,m:StandardMaterial,parent:TransformNode)=>{const mesh=MeshBuilder.CreateCylinder(name,{diameter,height:depth,tessellation:12},scene);mesh.parent=parent;mesh.position.set(x,y,z);mesh.material=m;mesh.receiveShadows=true;shadows.addShadowCaster(mesh);return mesh};
   levels.forEach((level,index)=>{
    const current=level.scene.id===active;if(isolate&&!current)return;
    const alpha=current?1:ghost;if(alpha===0)return;
    const root=new TransformNode("level:"+level.scene.id,scene);root.position.y=index*gap;
    const w=level.scene.width,h=level.scene.height;
    const materials=Object.fromEntries(Object.entries(colors).map(([k,c])=>[k,mat(k+index,c,alpha)])) as Record<keyof typeof colors,StandardMaterial>;
    const wood=mat("wood"+index,"#81502e",alpha),metal=mat("metal"+index,"#b09461",alpha),stone=materials.stone,leaves=mat("leaves"+index,"#43633b",alpha),fire=mat("fire"+index,"#ffad48",alpha,true);
    const masked=terrainMasks(level.tiles);
    for(const kind of Object.keys(colors) as (keyof typeof colors)[]){
     const positions:number[]=[],indices:number[]=[],normals:number[]=[],uvs:number[]=[];
     const atlas=level.scene.terrainArt?.style==="textured"?level.scene.terrainArt.atlases.find(a=>a.terrain===kind):undefined;
     for(const tile of masked.filter(t=>t.terrain===kind)){
      const x=tile.x-w/2,z=tile.y-h/2,offset=positions.length/3;
      positions.push(x,0,z,x,0,z+.985,x+.985,0,z+.985,x+.985,0,z);normals.push(0,1,0,0,1,0,0,1,0,0,1,0);indices.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
      const cell=atlasCell(tile.mask),u=(cell.x+.005)/4,v=1-(cell.y+.005)/4,ur=(cell.x+.995)/4,vr=1-(cell.y+.995)/4;uvs.push(u,v,u,vr,ur,vr,ur,v);
      if(kind==="wall")box("wall tile",x+.5,wallHeight/2,z+.5,.98,wallHeight,.98,materials.wall,root);
     }
     if(indices.length){const mesh=new Mesh("terrain:"+kind,scene),data=new VertexData();data.positions=positions;data.indices=indices;data.normals=normals;data.uvs=uvs;data.applyToMesh(mesh);mesh.parent=root;mesh.material=materials[kind];mesh.material.backFaceCulling=false;mesh.receiveShadows=true;if(atlas)void textureFor(atlas.assetId).then(t=>{if(!disposed){mesh.material=mat("atlas:"+kind+index,"#ffffff",alpha);const material=mesh.material as StandardMaterial;material.diffuseTexture=t;material.backFaceCulling=false}}).catch(()=>{})}
    }
    for(const a of level.walls){const dx=a.bx-a.ax,dz=a.by-a.ay;if(a.door&&a.open){}const wall=box(a.door?"door":"wall",(a.ax+a.bx)/2-w/2,wallHeight/2,(a.ay+a.by)/2-h/2,Math.max(.15,Math.hypot(dx,dz)),wallHeight,.18,a.door?wood:materials.wall,root);wall.rotation.y=-Math.atan2(dz,dx)+(a.door&&a.open?Math.PI/2:0)}
    const prop=(o:MapObject)=>{
     const node=new TransformNode(o.name,scene);node.parent=root;node.position.set(o.x+o.width/2-w/2,0,o.y+o.height/2-h/2);node.rotation.y=(o.rotation??0)*Math.PI/180;node.metadata={objectId:o.id,sceneId:level.scene.id};objectNodes.set(o.id,node);
     const b=(name:string,x:number,y:number,z:number,dx:number,dy:number,dz:number,m:StandardMaterial)=>box(name,x,y,z,dx,dy,dz,m,node);
     const c=(name:string,x:number,y:number,z:number,diameter:number,depth:number,m:StandardMaterial)=>cylinder(name,x,y,z,diameter,depth,m,node);
     const dx=o.width*.86,dz=o.height*.86;
     if(o.assetId){const plane=MeshBuilder.CreateGround("asset:"+o.name,{width:dx,height:dz},scene);plane.parent=node;plane.position.y=.045+(o.layer==="overlay"?.04:0);plane.scaling.x=o.flipX?-1:1;plane.scaling.z=o.flipY?-1:1;const image=mat("image:"+o.id,"#ffffff",alpha*(o.opacity??1));plane.material=image;plane.setEnabled(false);void textureFor(o.assetId).then(t=>{if(disposed)return;image.diffuseTexture=t;image.useAlphaFromDiffuseTexture=true;image.backFaceCulling=false;plane.setEnabled(true)}).catch(()=>{});return}
     if(o.kind==="table"||o.kind==="chair"){const top=o.kind==="table"?.72:.42;b("top",0,top,0,dx,.12,dz,wood);for(const x of [-1,1])for(const z of [-1,1])c("leg",x*dx*.38,top/2,z*dz*.38,.12,top,wood);if(o.kind==="chair")b("back",0,.74,-dz*.42,dx,.55,.09,wood)}
     else if(o.kind==="crate"){b("crate",0,.36,0,dx,.72,dz,wood);for(const x of [-1,1])for(const z of [-1,1])b("brace",x*dx*.38,.38,z*dz*.38,.075,.78,.075,metal)}
     else if(o.kind==="stairs"){for(let j=0;j<7;j++){const y=(j+1)*.19;b("step",0,y/2,-dz/2+(j+.5)*dz/7,dx,y,dz/7,stone)}}
     else if(o.kind==="tree"){c("trunk",0,.65,0,.2,1.3,wood);for(const [x,z,size] of [[0,0,1],[-.2,.12,.72],[.18,-.12,.78]] as const){const crown=MeshBuilder.CreateSphere("crown",{diameter:Math.max(dx,dz)*size,segments:10},scene);crown.parent=node;crown.position.set(x,1.45,z);crown.material=leaves;shadows.addShadowCaster(crown)}}
     else if(o.kind==="rock"){const rock=MeshBuilder.CreatePolyhedron("rock",{type:1,size:.55},scene);rock.parent=node;rock.position.y=.36;rock.scaling.set(dx,1,dz);rock.material=stone;shadows.addShadowCaster(rock)}
     else c("marker",0,.08,0,Math.max(dx,dz),.16,metal);
    };
    level.objects.forEach(prop);
    for(const t of level.tokens){const marker=MeshBuilder.CreateCylinder("token:"+t.name,{height:.18,diameter:.72,tessellation:24},scene);marker.parent=root;marker.position.set(t.x+.5-w/2,.12,t.y+.5-h/2);marker.material=mat("token"+t.id,t.hidden?"#847b83":t.owner==="gm"?"#b65b50":"#6aab86",alpha,true);shadows.addShadowCaster(marker)}
    if(lights)level.lights.slice(0,24).forEach((l,i)=>{const x=l.x+.5-w/2,z=l.y+.5-h/2;cylinder("torch",x,.9,z,.12,1.8,wood,root);const flame=MeshBuilder.CreateSphere("flame",{diameter:.22,segments:8},scene);flame.parent=root;flame.position.set(x,1.85,z);flame.material=fire;flames.push(flame);if(current&&i<6){const lamp=new PointLight("torchlight",new Vector3(x,index*gap+1.85,z),scene);lamp.diffuse=new Color3(1,.54,.18);lamp.intensity=1.8;lamp.range=l.radius;flicker.push(lamp)}});
   });
   if(edit3d&&active===snapshot.scene.id){
    gizmos=new GizmoManager(scene);gizmos.usePointerToAttachGizmos=false;gizmos.positionGizmoEnabled=gizmoMode==="position";gizmos.rotationGizmoEnabled=gizmoMode==="rotation";gizmos.scaleGizmoEnabled=gizmoMode==="scale";
    if(gizmos.gizmos.positionGizmo)gizmos.gizmos.positionGizmo.snapDistance=1;
    if(gizmos.gizmos.rotationGizmo)gizmos.gizmos.rotationGizmo.snapDistance=Math.PI/2;
    if(gizmos.gizmos.scaleGizmo)gizmos.gizmos.scaleGizmo.snapDistance=.1;
    const target=selectedObjectId?objectNodes.get(selectedObjectId):undefined;gizmos.attachToNode(target??null);
    const persist=()=>{if(!target||!selectedObject)return;const width=clamp(Math.round(selectedObject.width*Math.abs(target.scaling.x)),1,20),height=clamp(Math.round(selectedObject.height*Math.abs(target.scaling.z)),1,20),x=clamp(Math.round(target.position.x+w/2-width/2),0,snapshot.scene.width-width),y=clamp(Math.round(target.position.z+h/2-height/2),0,snapshot.scene.height-height),degrees=Math.round(target.rotation.y*180/Math.PI),rotation=((Math.round(degrees/90)*90%360)+360)%360 as NonNullable<MapObject["rotation"]>;const {id,...object}=selectedObject;sendRef.current({type:"object.update",sceneId:snapshot.scene.id,objectId:id,object:{...object,x,y,width,height,rotation}})};
    gizmos.gizmos.positionGizmo?.onDragEndObservable.add(persist);gizmos.gizmos.rotationGizmo?.onDragEndObservable.add(persist);gizmos.gizmos.scaleGizmo?.onDragEndObservable.add(persist);
    scene.onPointerObservable.add(info=>{if(info.type!==PointerEventTypes.POINTERPICK||!info.pickInfo?.pickedMesh)return;let node:Node|null=info.pickInfo.pickedMesh;while(node){const meta=node.metadata as {objectId?:string;sceneId?:string}|null;if(meta?.objectId&&meta.sceneId===snapshot.scene.id){setSelectedObjectId(meta.objectId);return}node=node.parent}});
   }
   const e=engine;observer=new ResizeObserver(()=>e.resize());observer.observe(canvas.current);e.runRenderLoop(()=>{const time=performance.now()/1000;flicker.forEach((lamp,i)=>{lamp.intensity=1.6+.24*Math.sin(time*8+i*2)+.12*Math.sin(time*13+i)});flames.forEach((flame,i)=>{flame.scaling.y=1+.18*Math.sin(time*9+i)});scene.render()});setRenderError("");
  }catch(e){engine?.dispose();engine=undefined;setRenderError("3D недоступно: "+String(e))}
  return()=>{disposed=true;abort.abort();if(cameraRef)view.current={alpha:cameraRef.alpha,beta:cameraRef.beta,radius:cameraRef.radius,target:cameraRef.target.clone()};observer?.disconnect();gizmos?.dispose();engine?.dispose();urls.forEach(url=>URL.revokeObjectURL(url))};
 },[snapshot.scene.id,snapshot.scene.width,snapshot.scene.height,snapshot.tiles,snapshot.walls,snapshot.objects,snapshot.lights,snapshot.tokens,remote,ids,active,gap,ghost,isolate,lights,wallHeight,weather,brightness,access,edit3d,gizmoMode,selectedObjectId,selectedObject]);
 function toggle(id:string){if(ids.includes(id)){if(ids.length===1)return;const next=ids.filter(x=>x!==id);setIds(next);if(active===id)setActive(next[0]!)}else if(ids.length<6){setIds([...ids,id]);setActive(id)}}
 function reorder(id:string,delta:number){const next=[...ids],i=next.indexOf(id),j=i+delta;if(i<0||j<0||j>=next.length)return;[next[i],next[j]]=[next[j]!,next[i]!];setIds(next)}
 const editable=edit3d&&active===snapshot.scene.id;
 return <section className="scene-stack"><div className="stack-controls"><strong>WORLD EDITOR / 3D</strong><label>Разнос этажей <input type="range" min={2} max={14} step={.5} value={gap} onChange={e=>setGap(Number(e.target.value))}/>{gap} кл.</label><label>Высота стен <input type="range" min={.15} max={3} step={.05} value={wallHeight} onChange={e=>setWallHeight(Number(e.target.value))}/></label><label><input type="checkbox" checked={isolate} onChange={e=>setIsolate(e.target.checked)}/>Изоляция</label><label>Прозрачность этажей <input type="range" min={0} max={1} step={.05} value={ghost} onChange={e=>setGhost(Number(e.target.value))}/></label><label><input type="checkbox" checked={lights} onChange={e=>setLights(e.target.checked)}/>Свет и FX</label><label>Экспозиция <input type="range" min={.15} max={1.5} step={.05} value={brightness} onChange={e=>setBrightness(Number(e.target.value))}/></label><label>Атмосфера <select value={weather} onChange={e=>setWeather(e.target.value as typeof weather)}><option value="none">Чисто</option><option value="mist">Туман</option><option value="rain">Дождь</option><option value="snow">Снег</option></select></label><button onClick={()=>setRefresh(n=>n+1)}>Обновить</button></div>
 <div className="stack-modebar"><label><input aria-label="Редактировать объекты в 3D" type="checkbox" checked={edit3d} onChange={e=>{setEdit3d(e.target.checked);if(!e.target.checked)setSelectedObjectId(null)}}/>Редактирование 3D</label>{edit3d&&<div className="stack-gizmo-tools" role="group" aria-label="Инструменты трансформации">{([["position","↔","Перемещение"],["rotation","⟳","Вращение"],["scale","⤢","Масштаб"]] as const).map(([id,icon,label])=><button key={id} aria-pressed={gizmoMode===id} onClick={()=>setGizmoMode(id)}><span>{icon}</span>{label}</button>)}</div>}<small>{editable?"Gizmo привязан к активной сцене; изменения сохраняются на сервере.": "Выберите активный этаж для просмотра; архивные этажи защищены от правок."}</small></div>
 <div className="stack-workbench"><aside className="stack-outliner"><section><h3>Иерархия / Outliner</h3>{snapshot.scenes.map(s=><div className="stack-level-row" key={s.id}><input type="checkbox" aria-label={"Показать этаж "+s.name} checked={ids.includes(s.id)} disabled={!ids.includes(s.id)&&ids.length>=6} onChange={()=>toggle(s.id)}/><button className={s.id===active?"selected":""} onClick={()=>setActive(s.id)}>{s.name}</button>{ids.includes(s.id)&&<span>{ids.indexOf(s.id)+1}</span>}</div>)}</section><section><h3>Объекты / Objects</h3>{snapshot.objects.length?snapshot.objects.map(o=><button className="stack-object-row" key={o.id} aria-pressed={selectedObjectId===o.id} disabled={!editable} onClick={()=>setSelectedObjectId(o.id)}><span>{o.assetId?"▧":"◇"}</span>{o.name}<small>{o.kind}</small></button>):<small>В активной сцене пока нет объектов.</small>}</section></aside>
 <div className="stack-viewport"><canvas className="stack-canvas" ref={canvas} aria-label="Интерактивная 3D-карта"/><div className="stack-hud"><span>{active===snapshot.scene.id?"ACTIVE SCENE":"ARCHIVED LEVEL"}</span><span>{levels.length} этаж(а) · {snapshot.objects.length} объектов в текущей сцене</span></div></div>
 <aside className="stack-properties"><h3>Инспектор / Details</h3>{selectedObject&&editable?<><strong>{selectedObject.name}</strong><small>{selectedObject.kind} · {selectedObject.layer??"prop"}</small><dl><div><dt>Позиция</dt><dd>{selectedObject.x+1}, {selectedObject.y+1}</dd></div><div><dt>Размер</dt><dd>{selectedObject.width} × {selectedObject.height}</dd></div><div><dt>Поворот</dt><dd>{selectedObject.rotation??0}°</dd></div><div><dt>Прозрачность</dt><dd>{Math.round((selectedObject.opacity??1)*100)}%</dd></div></dl><button className="danger" onClick={()=>{sendRef.current({type:"object.delete",sceneId:snapshot.scene.id,objectId:selectedObject.id});setSelectedObjectId(null)}}>Удалить объект</button></>:<p className="muted">{editable?"Выберите объект в Outliner или в окне 3D.":"Для редактирования выберите текущую сцену и включите режим 3D."}</p>}</aside></div>
 <div className="stack-status"><span>Babylon.js · realtime viewport</span><span>{renderError||error||"Готово"}</span><span>Камера: orbit / pan / zoom</span></div>
 <small>3D-просмотр строится из реальных сцен кампании. Доступны этажи, прозрачность, сечение стен, освещение, туман, дождь и снег. Gizmo перемещения, вращения и масштаба редактирует декоративные объекты активной сцены; сервер сохраняет изменения. Архивные уровни доступны только для просмотра. Импортированные изображения — текстурные декали; GLB/PBR-модели пока не поддерживаются.</small></section>
}
