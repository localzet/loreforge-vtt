import type {Command,Snapshot,Tile,TerrainArt} from "@loreforge/contracts";
type WithoutId<T>=T extends unknown?Omit<T,"id">:never;
const materials=[["stone","Камень"],["grass","Трава"],["water","Вода"],["difficult","Труднопроходимая местность"],["wall","Стена"]] as const;
export function TerrainArtControls({snapshot,send}:{snapshot:Snapshot;send:(c:WithoutId<Command>)=>void}){
 const art:TerrainArt=snapshot.scene.terrainArt??{style:"flat",atlases:[]};
 const update=(next:TerrainArt)=>send({type:"map.terrainArt",sceneId:snapshot.scene.id,art:next});
 const assign=(terrain:Tile["terrain"],assetId:string)=>update({style:"textured",atlases:[...art.atlases.filter(a=>a.terrain!==terrain),...(assetId?[{terrain,assetId}]:[])]});
 return <details><summary>Текстуры материалов / Autotile</summary><label>Оформление <select aria-label="Оформление материалов" value={art.style} onChange={e=>update({...art,style:e.target.value as TerrainArt["style"]})}><option value="flat">Однотонное</option><option value="textured">Текстурное</option></select></label>
 <p className="muted">Атлас 4×4: маска N=1, E=2, S=4, W=8, индекс слева направо сверху вниз. Загрузите атлас как PNG/JPEG/WebP в библиотеку изображений. Без атласа используются встроенные художественные текстуры Kenney (CC0).</p>
 {materials.map(([terrain,label])=><label key={terrain}>{label} <select aria-label={"Атлас: "+label} value={art.atlases.find(a=>a.terrain===terrain)?.assetId??""} onChange={e=>assign(terrain,e.target.value)}><option value="">Встроенная текстура Kenney</option>{(snapshot.mapAssets??[]).map(a=><option key={a.assetId} value={a.assetId}>{a.name} · {a.license}</option>)}</select></label>)}<small>Только оформление. Не меняет стоимость движения, стены, освещение или туман. У соседей за туманом маска считается только из известных клеток.</small></details>
}
