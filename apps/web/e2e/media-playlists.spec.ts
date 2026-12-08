import {test,expect} from "@playwright/test";
const gmToken="gm-ci-token-000000000000000000000001",playerToken="alice-ci-token-00000000000000000001";
// Генерируем собственную короткую PCM-дорожку, без внешних файлов.
function wav(){
 const size=8000*2*30,b=Buffer.alloc(44+size);
 b.write("RIFF",0);b.writeUInt32LE(36+size,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(size,40);return b;
}
test("GM playlist editor confirms saves and shares only active audio",async({page:gm,browser,request})=>{
 test.setTimeout(90000);
 const ctx=await browser.newContext(),player=await ctx.newPage();
 gm.setDefaultTimeout(12000);player.setDefaultTimeout(12000);
 const headers=(token:string)=>({Authorization:"Bearer "+token});
 const session=async(token:string)=>(await (await request.get("/api/v1/session",{headers:headers(token)})).json()).snapshot;
 const name="E2E playlist "+crypto.randomUUID().slice(0,8),names=[name+" A",name+" B"];
 const assets:string[]=[];let listId:string|undefined;
 const command=async(data:object)=>request.post("/api/v1/commands",{headers:headers(gmToken),data:{id:crypto.randomUUID(),...data}});
 try{
  for(const name of names){
   const response=await request.post("/api/v1/media",{headers:{...headers(gmToken),"Content-Type":"audio/wav","X-Track-Name":encodeURIComponent(name)},data:wav()});
   expect(response.status()).toBe(201);assets.push((await response.json()).assetId);
  }
  for(const [page,token] of [[gm,gmToken],[player,playerToken]] as const){
   await page.goto("/");await page.getByLabel("Токен доступа").fill(token);await page.getByRole("button",{name:"Войти",exact:true}).click();
   await expect(page.locator("header")).toContainText("Онлайн");await page.getByRole("button",{name:"Звук",exact:true}).click();
  }
  const gmPanel=gm.locator("section.panel").filter({has:gm.getByRole("heading",{name:"Звук и атмосфера"})});
  const playerPanel=player.locator("section.panel").filter({has:player.getByRole("heading",{name:"Звук и атмосфера"})});
  await gmPanel.getByText(/^Плейлисты атмосферы/).click();
  const select=gmPanel.getByLabel("Плейлист",{exact:true}),editor=gmPanel.getByLabel("Название плейлиста");
  await editor.fill(name);
  for(const id of assets){await gmPanel.getByLabel("Добавить трек в плейлист").selectOption(id);await gmPanel.getByRole("button",{name:"Добавить",exact:true}).click()}
  await gmPanel.getByRole("button",{name:"Сохранить плейлист",exact:true}).click();
  await expect.poll(async()=> (await session(gmToken)).audioPlaylists.find((l:{name:string})=>l.name===name)?.id).toBeTruthy();
  listId=(await session(gmToken)).audioPlaylists.find((l:{name:string})=>l.name===name).id;
  await expect(select).toHaveValue(listId!);
  await editor.fill(name+" renamed");
  gm.once("dialog",d=>d.dismiss());await select.selectOption("");await expect(select).toHaveValue(listId!);await expect(editor).toHaveValue(name+" renamed");
  await gmPanel.getByRole("button",{name:"Сохранить плейлист",exact:true}).click();
  await expect.poll(async()=> (await session(gmToken)).audioPlaylists.find((l:{id:string})=>l.id===listId)?.revision).toBe(1);
  await expect(editor).toBeEnabled();
  await gmPanel.getByRole("button",{name:"1. "+names[0],exact:true}).click();
  await expect(playerPanel.getByText(names[0]+" · воспроизведение",{exact:true})).toBeVisible();
  expect((await session(playerToken)).audioPlaylists).toEqual([]);
  expect((await session(playerToken)).audioPlayback.playlist).toBeUndefined();
  expect((await request.get("/api/v1/media/"+assets[1],{headers:headers(playerToken)})).status()).toBe(404);
  const audio=playerPanel.locator('audio[data-audio-channel="music"]');
  await expect.poll(()=>audio.evaluate((el:HTMLAudioElement)=>el.readyState)).toBeGreaterThan(0);
  const firstSrc=await audio.getAttribute("src");expect(firstSrc).toMatch(/^blob:/);
  await playerPanel.getByRole("button",{name:"Включить звук",exact:true}).click();
  await expect.poll(()=>audio.evaluate((el:HTMLAudioElement)=>el.paused)).toBe(false);
  await gmPanel.getByRole("button",{name:"Следующий",exact:true}).click();
  await expect(playerPanel.getByText(names[1]+" · воспроизведение",{exact:true})).toBeVisible();
  await expect(audio).toHaveAttribute("src",/^blob:/);
  await expect(audio).not.toHaveAttribute("src",firstSrc!);
  await expect.poll(()=>audio.evaluate((el:HTMLAudioElement)=>el.paused)).toBe(false);
  expect((await request.get("/api/v1/media/"+assets[0],{headers:headers(playerToken)})).status()).toBe(404);
  await gmPanel.getByRole("button",{name:"Пауза",exact:true}).click();
  await expect(playerPanel.getByText(names[1]+" · пауза",{exact:true})).toBeVisible();
  await expect.poll(()=>audio.evaluate((el:HTMLAudioElement)=>el.paused)).toBe(true);
  await gmPanel.getByRole("button",{name:"Стоп",exact:true}).click();
  await expect(playerPanel.getByText("Нет активного трека",{exact:true})).toBeVisible();
  await expect(audio).not.toHaveAttribute("src",/./);
  await expect.poll(()=>audio.evaluate((el:HTMLAudioElement)=>el.paused)).toBe(true);
 }finally{
  try{
   if(listId){const list=(await session(gmToken)).audioPlaylists.find((l:{id:string})=>l.id===listId);if(list)await command({type:"media.playlist.delete",playlistId:list.id,revision:list.revision})}
   for(const assetId of assets)await command({type:"media.remove",assetId});
  }finally{await ctx.close()}
 }
});
