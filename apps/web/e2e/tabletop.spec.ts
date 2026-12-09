import {test,expect} from "@playwright/test";
const gmToken="gm-ci-token-000000000000000000000001";
const playerToken="player-ci-token-000000000000000001";
test("two browsers: login, permission-filtered tokens, move, dice",async({browser})=>{
 const g=await browser.newContext(),p=await browser.newContext();const gm=await g.newPage(),player=await p.newPage();
 try{
  for(const [page,token] of [[gm,gmToken],[player,playerToken]] as const){await page.goto("/");await page.getByLabel("Токен доступа").fill(token);await page.getByRole("button",{name:"Войти",exact:true}).click();await expect(page.locator("header")).toContainText("Онлайн")}
  await gm.locator(".token-creation summary").click();await expect(gm.getByLabel("Имя токена")).toBeVisible();
  await gm.getByLabel("Имя токена").fill("E2E hero");await gm.getByRole("button",{name:"Добавить токен"}).click();
  await expect(player.getByRole("button",{name:"E2E hero",exact:true})).toBeVisible();
  await gm.getByLabel("Имя токена").fill("E2E secret");await gm.locator(".tabletop").getByLabel("Владелец",{exact:true}).selectOption("gm");await gm.locator(".tabletop").getByLabel("Скрытый",{exact:true}).check();await gm.getByRole("button",{name:"Добавить токен"}).click();
  await expect(gm.getByRole("button",{name:"E2E secret",exact:true})).toBeVisible();
  await expect(player.getByRole("button",{name:"E2E secret",exact:true})).toHaveCount(0);
  await player.getByRole("button",{name:"E2E hero",exact:true}).click();await player.getByRole("button",{name:"Клетка 3, 3",exact:true}).click();
  await expect.poll(async()=>gm.getByRole("button",{name:"E2E hero",exact:true}).evaluate(el=>el.style.left)).toBe("12.5%");
  await player.getByRole("button",{name:"D20",exact:true}).click();
  await expect(player.locator(".rolls li").first()).toContainText("1d20");await expect(gm.locator(".rolls li").first()).toHaveText(await player.locator(".rolls li").first().innerText());
  await expect(player.locator(".dice-preview strong")).toBeVisible();
  await expect(player.locator(".dice-preview canvas")).toBeVisible();
 }finally{await g.close();await p.close()}
});

test("raster object library: upload, stamp, fog-filtered rendering",{timeout:90000},async({browser,request})=>{
 const g=await browser.newContext(),p=await browser.newContext(),gm=await g.newPage(),player=await p.newPage();
 const headers=(token:string)=>({Authorization:"Bearer "+token});
 const cmd=async(data:object)=>request.post("/api/v1/commands",{headers:headers(gmToken),data:{id:crypto.randomUUID(),...data}});
 const session=async()=>{const response=await request.get("/api/v1/session",{headers:headers(gmToken)});const body=await response.json();if(!response.ok())throw Error("Session HTTP "+response.status()+": "+JSON.stringify(body));if(!body.snapshot)throw Error("Session response has no snapshot: "+JSON.stringify(body));return body.snapshot};
 const previousSceneId=(await session()).scene.id;
 try{
  const sceneCreate=await cmd({type:"scene.create",name:"Asset editor test",width:6,height:6});expect(sceneCreate.ok()).toBeTruthy();
  const sceneId=(await sceneCreate.json()).resourceId;
  const fog=await cmd({type:"fog.configure",sceneId,enabled:true,visionRadius:1});expect(fog.ok(),`fog.configure failed (${fog.status()}): ${await fog.text()}`).toBeTruthy();
  for(const [page,token] of [[gm,gmToken],[player,playerToken]] as const){await page.goto("/");await page.getByLabel("Токен доступа").fill(token);await page.getByRole("button",{name:"Войти",exact:true}).click();await expect(page.locator("header")).toContainText("Онлайн")}
  const image=await gm.evaluate(()=>{const c=document.createElement("canvas");c.width=32;c.height=32;const ctx=c.getContext("2d")!;ctx.fillStyle="#a65c44";ctx.fillRect(0,0,32,32);return c.toDataURL("image/png").split(",")[1]!});
  await gm.getByText("Настройки карты и сцены",{exact:true}).click();
  await gm.getByText("Редактор объектов / Object studio",{exact:true}).click();
  await gm.getByText(/Библиотека изображений \/ Asset library/).click();
  await gm.getByText("Загрузить изображение",{exact:true}).click();
  await gm.getByLabel("Файл ассета").setInputFiles({name:"E2E rug.png",mimeType:"image/png",buffer:Buffer.from(image,"base64")});
  await gm.getByLabel("Автор",{exact:true}).fill("Test author");
  await gm.getByLabel("Лицензия",{exact:true}).fill("CC0-1.0");
  await gm.getByRole("button",{name:"Проверить",exact:true}).click();
  await gm.getByRole("button",{name:"Импортировать набор",exact:true}).click();
  const card=gm.locator(".asset-card").filter({hasText:"E2E rug"});
  await expect(card).toBeVisible({timeout:15000});
  const assetId=await card.getAttribute("data-asset-id");expect(assetId).toBeTruthy();
  await card.click();await gm.getByRole("button",{name:"Клетка 2, 2",exact:true}).click();
  await expect(gm.locator(".map-decoration .map-object-image")).toHaveCount(1,{timeout:15000});
  await expect(player.locator(".map-decoration .map-object-image")).toHaveCount(0);
  expect((await request.get("/api/v1/map-assets/"+assetId,{headers:headers(playerToken)})).status()).toBe(404);
  await gm.getByText("Текстуры материалов / Autotile",{exact:true}).click();
  await gm.getByLabel("Атлас: Трава",{exact:true}).selectOption(assetId);
  expect((await cmd({type:"tile.paint",sceneId,x:1,y:1,terrain:"grass"})).ok()).toBeTruthy();
  await expect(gm.locator(".terrain-art use")).toHaveCount(1,{timeout:15000});
  await expect(player.locator(".terrain-art use")).toHaveCount(0);
  const reveal=await cmd({type:"fog.reveal",sceneId,cells:[{x:1,y:1}]});
  expect(reveal.ok(),`fog.reveal HTTP ${reveal.status()}: ${await reveal.text()}`).toBeTruthy();
  await expect(player.locator(".map-decoration .map-object-image")).toHaveCount(1,{timeout:15000});
  await expect(player.locator(".terrain-art use")).toHaveCount(1,{timeout:15000});
  expect((await request.get("/api/v1/map-assets/"+assetId,{headers:headers(playerToken)})).ok()).toBeTruthy();
  await gm.getByRole("button",{name:"Завершить расстановку"}).click();
  await gm.getByText(/Менеджер слоёв \/ Layers/).click();
  await gm.getByRole("checkbox",{name:/E2E rug/}).check();
  await gm.getByRole("button",{name:"Перенести на слой"}).click();
  await gm.getByRole("textbox",{name:"Название набора"}).fill("E2E saved rug");
  await gm.getByRole("button",{name:"Сохранить группу как набор"}).click();
  await gm.getByText(/Мои наборы \/ Saved prefabs/).click();
  await expect(gm.getByRole("button",{name:"E2E saved rug · 1",exact:true})).toBeVisible();
  await gm.getByRole("button",{name:"Скрыть от игроков",exact:true}).click();
  await expect(player.locator(".map-decoration .map-object-image")).toHaveCount(0);
  await expect(player.locator(".terrain-art use")).toHaveCount(1);
 }finally{try{await cmd({type:"scene.activate",sceneId:previousSceneId})}finally{await g.close();await p.close()}}
});

test("named players, private chat and fog-authorized map image",{timeout:90000},async({browser,request})=>{
 const aliceToken="alice-ci-token-00000000000000000001",bobToken="bob-ci-token-000000000000000000001";
 const contexts=await Promise.all([browser.newContext(),browser.newContext(),browser.newContext()]);
 const [gm,alice,bob]=await Promise.all(contexts.map(c=>c.newPage()));
 const headers=(token:string)=>({Authorization:"Bearer "+token});
 const cmd=async(data:object,token=gmToken)=>{
  const response=await request.post("/api/v1/commands",{headers:headers(token),data:{id:crypto.randomUUID(),...data}});
  return response;
 };
 const session=async(token:string)=>(await (await request.get("/api/v1/session",{headers:headers(token)})).json()).snapshot;
 const previousSceneId=(await session(gmToken)).scene.id;
 try{
  const created=await cmd({type:"scene.create",name:"Fog test",width:5,height:5});expect(created.ok()).toBeTruthy();
  const sceneId=(await created.json()).resourceId;
  expect((await cmd({type:"fog.configure",sceneId,enabled:true,visionRadius:1})).ok()).toBeTruthy();
  for(const [page,token] of [[gm!,gmToken],[alice!,aliceToken],[bob!,bobToken]] as const){
   await page.goto("/");await page.getByLabel("Токен доступа").fill(token);await page.getByRole("button",{name:"Войти",exact:true}).click();
   await expect(page.locator("header")).toContainText("Онлайн");
  }
  const image=await gm!.evaluate(()=>{const c=document.createElement("canvas");c.width=250;c.height=250;const ctx=c.getContext("2d")!;ctx.fillStyle="#a5a17b";ctx.fillRect(0,0,250,250);ctx.fillStyle="#224477";ctx.fillRect(50,50,100,100);return c.toDataURL("image/png").split(",")[1]!});
  await gm!.getByText("Настройки карты и сцены",{exact:true}).click();
  await gm!.getByText("Фоновая карта (изображение)",{exact:true}).click();
  await gm!.getByLabel("Загрузить карту").setInputFiles({name:"map.png",mimeType:"image/png",buffer:Buffer.from(image,"base64")});
  await expect.poll(async()=>!!(await session(gmToken)).scene.backgroundTilesId,{timeout:20000}).toBeTruthy();
  const assetId=(await session(gmToken)).scene.backgroundId;
  await expect(gm!.locator("img.map-background")).toHaveCount(1);
  await expect(alice!.locator("img.map-background")).toHaveCount(0);
  expect((await request.get("/api/v1/map-background/"+assetId,{headers:headers(aliceToken)})).status()).toBe(404);
  expect((await cmd({type:"fog.reveal",sceneId,cells:[{x:0,y:0}]})).ok()).toBeTruthy();
  const revealed=await session(aliceToken);
  expect(revealed.scene.backgroundTilesId).toBe(assetId);
  expect(revealed.explored).toContainEqual({x:0,y:0});
  const tileResponse=await request.get("/api/v1/map-tiles/"+assetId+"?cells=0%2C0%3B4%2C4",{headers:headers(aliceToken)});
  expect(tileResponse.ok()).toBeTruthy();expect(Object.keys(await tileResponse.json())).toEqual(["0,0"]);
  await expect(alice!.locator("img.map-tile")).toHaveCount(1,{timeout:15000});
  await expect(bob!.locator("img.map-tile")).toHaveCount(1,{timeout:15000});
  await expect.poll(()=>alice!.locator("img.map-tile").evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
  const a=await cmd({type:"token.create",sceneId,token:{name:"Alice hero",x:1,y:1,owner:"player:alice",hidden:false}});
  expect(a.ok()).toBeTruthy();const tokenId=(await a.json()).resourceId;
  await expect(alice!.getByRole("button",{name:"Alice hero",exact:true})).toBeVisible();
  expect((await cmd({type:"token.move",sceneId,tokenId,revision:0,x:2,y:1},bobToken)).status()).toBe(403);
  expect((await cmd({type:"token.move",sceneId,tokenId,revision:0,x:2,y:1},aliceToken)).ok()).toBeTruthy();
  await alice!.getByLabel("Сообщение",{exact:true}).fill("Private test message");
  await alice!.getByLabel("Только GM",{exact:true}).check();
  await alice!.getByRole("button",{name:"Отправить",exact:true}).click();
  await expect(gm!.getByRole("log")).toContainText("Private test message");
  await expect(alice!.getByRole("log")).toContainText("Private test message");
  await expect(bob!.getByRole("log")).not.toContainText("Private test message");
 }finally{try{await cmd({type:"scene.activate",sceneId:previousSceneId})}finally{await Promise.all(contexts.map(c=>c.close()))}}
});