import {useEffect,useRef,useState} from "react";
import cytoscape from "cytoscape";
import type {Entity,Relation} from "@loreforge/contracts";
export default function WorldGraph({entities,relations}:{entities:Entity[];relations:Relation[]}){
 const host=useRef<HTMLDivElement>(null),[selected,setSelected]=useState<string|null>(null),[query,setQuery]=useState("");
 useEffect(()=>{
  if(!host.current)return;
  const matching=entities.filter(e=>!query||e.name.toLowerCase().includes(query.toLowerCase())).slice(0,300),ids=new Set(matching.map(e=>e.id));
  const cy=cytoscape({container:host.current,elements:[...matching.map(e=>({data:{id:e.id,label:e.name,kind:e.kind,secret:e.visibility==="gm"?"yes":"no"}})),...relations.filter(r=>ids.has(r.from)&&ids.has(r.to)).slice(0,1000).map(r=>({data:{id:r.id,source:r.from,target:r.to,label:r.label}}))],style:[
   {selector:"node",style:{"label":"data(label)","font-size":10,"color":"#e7e8eb","text-wrap":"wrap","text-max-width":"90px","text-valign":"bottom","text-margin-y":5,"background-color":"#567da7","width":28,"height":28}},
   {selector:"node[kind = 'deity']",style:{"background-color":"#b58a54"}},
   {selector:"node[secret = 'yes']",style:{"border-width":2,"border-style":"dashed","border-color":"#d4af7a"}},
   {selector:"edge",style:{"label":"data(label)","font-size":9,"color":"#aeb9ca","line-color":"#65758a","target-arrow-color":"#65758a","target-arrow-shape":"triangle","curve-style":"bezier","width":1}},
   {selector:":selected",style:{"background-color":"#dfb978","line-color":"#dfb978"}}
  ],layout:{name:"cose",animate:false,padding:30},minZoom:.2,maxZoom:3});
  cy.on("tap","node",e=>setSelected(e.target.id()));return()=>cy.destroy()
 },[entities,relations,query]);
 const node=entities.find(e=>e.id===selected);
 return <><h3>Граф мира</h3><input placeholder="Фильтр узлов" value={query} onChange={e=>setQuery(e.target.value)}/><div className="graph" ref={host}/>{node&&<article><h3>{node.name}</h3><p>{node.description}</p></article>}<small>Показано до 300 разрешённых узлов и 1000 связей.</small></>
}
