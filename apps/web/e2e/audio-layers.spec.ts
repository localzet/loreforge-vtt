import {test,expect} from "@playwright/test";
const gmToken="gm-ci-token-000000000000000000000001",playerToken="alice-ci-token-00000000000000000001";
function wav(){
 const size=8000*2*10,b=Buffer.alloc(44+size);
 b.write("RIFF",0);b.writeUInt32LE(36+size,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(size,40);return b;
}
test("three independent audio players and local mixer",{timeout:90000},async({page:gm,browser,request})=>{
 const ctx=await browser.newContext(),player=await ctx.newPage();
 gm.setDefaultTimeout(12000);player.setDefaultTimeout(12000);
 const headers=(token:string)=>({Authorization:"Bearer "+token});
 const assets:string[]=[],name="E2E mix "+crypto.randomUUID().slice(0,8);
 const command=(data:object)=>request.post("/api/v1/commands",{headers:headers(gmToken),data:{id:crypto.randomUUID(),...data}});
 try{
  // Один файл в трёх независимых плеерах; используем одну загрузку, чтобы не исчерпать общий лимит.
  const response=await request.post("/api/v1/media",{headers:{...headers(gmToken),"Content-Type":"audio/wav","X-Track-Name":encodeURIComponent(name)},data:wav()});
  expect(response.status()).toBe(201);const assetId=(await response.json()).assetId;assets.push(assetId);
  for(const [page,token] of [[gm,gmToken],[player,playerToken]] as const){
   await page.goto("/");await page.getByLabel("Токен доступа").fill(token);await page.getByRole("button",{name:"Войти",exact:true}).click();
   await expect(page.locator("header")).toContainText("Онлайн");await page.getByRole("button",{name:"Звук",exact:true}).click();
  }
  const gmPanel=gm.locator("section.panel").filter({has:gm.getByRole("heading",{name:"Звук и атмосфера"})});
  const playerPanel=player.locator("section.panel").filter({has:player.getByRole("heading",{name:"Звук и атмосфера"})});
  expect((await command({type:"media.play",assetId,loop:true})).status()).toBe(200);
  const music=playerPanel.locator('audio[data-audio-channel="music"]');
  await expect.poll(()=>music.evaluate((a:HTMLAudioElement)=>a.readyState)).toBeGreaterThan(0);
  await playerPanel.getByRole("button",{name:"Включить звук",exact:true}).click();
  for(const [channel,title] of [["ambience","Атмосфера"],["effects","Эффекты"]] as const){
   const g=gmPanel.locator('details[data-audio-channel="'+channel+'"]'),p=playerPanel.locator('details[data-audio-channel="'+channel+'"]');
   await g.locator("summary").click();await p.locator("summary").click();
   await g.getByLabel("Трек: "+title,{exact:true}).selectOption(assetId);
   await g.getByLabel("Повтор: "+title).check();
   await g.getByRole("button",{name:"Запустить: "+title,exact:true}).click();
   await expect.poll(()=>p.locator("audio").evaluate((a:HTMLAudioElement)=>a.readyState)).toBeGreaterThan(0);
   await p.getByRole("button",{name:"Включить: "+title,exact:true}).click();
  }
  const ambience=playerPanel.locator('details[data-audio-channel="ambience"] audio'),effects=playerPanel.locator('details[data-audio-channel="effects"] audio');
  for(const audio of [music,ambience,effects])await expect.poll(()=>audio.evaluate((a:HTMLAudioElement)=>a.paused)).toBe(false);
  await playerPanel.getByLabel("Громкость: Атмосфера",{exact:true}).fill("0.2");
  await expect.poll(()=>ambience.evaluate((a:HTMLAudioElement)=>a.volume)).toBeCloseTo(.2);
  expect(await music.evaluate((a:HTMLAudioElement)=>a.volume)).toBeCloseTo(.6);
  expect(await effects.evaluate((a:HTMLAudioElement)=>a.volume)).toBeCloseTo(.6);
  await gmPanel.getByRole("button",{name:"Пауза: Атмосфера",exact:true}).click();
  await expect.poll(()=>ambience.evaluate((a:HTMLAudioElement)=>a.paused)).toBe(true);
  for(const audio of [music,effects])expect(await audio.evaluate((a:HTMLAudioElement)=>a.paused)).toBe(false);
  await gmPanel.getByRole("button",{name:"Стоп: Эффекты",exact:true}).click();
  await expect(effects).toHaveCount(0);
  expect((await request.get("/api/v1/media/"+assetId,{headers:headers(playerToken)})).status()).toBe(200);
 }finally{try{for(const assetId of assets)await command({type:"media.remove",assetId})}finally{await ctx.close()}}
});
