import {test,expect} from "@playwright/test";
const gmToken="gm-ci-token-000000000000000000000001",playerToken="player-ci-token-000000000000000001";
test("character studio: preview, assignment, private values and responsive fields",{timeout:90000},async({browser,request})=>{
 const g=await browser.newContext(),p=await browser.newContext(),gm=await g.newPage(),player=await p.newPage();
 const headers=(token:string)=>({Authorization:"Bearer "+token});
 const session=async(token:string)=>(await (await request.get("/api/v1/session",{headers:headers(token)})).json()).snapshot;
 const cmd=async(data:object)=>request.post("/api/v1/commands",{headers:headers(gmToken),data:{id:crypto.randomUUID(),...data}});
 const name="E2E resources "+crypto.randomUUID().slice(0,8),actorName=name+" actor";
 try{
  await gm.goto("/");await gm.getByLabel("Токен доступа").fill(gmToken);await gm.getByRole("button",{name:"Войти",exact:true}).click();
  await expect(gm.locator("header")).toContainText("Онлайн");
  await gm.getByRole("button",{name:"Чарники и правила",exact:true}).click();
  const studio=gm.locator(".sheet-template-studio");
  await studio.getByLabel("Название",{exact:true}).fill(name);
  for(const [key,label,kind] of [["gold","Gold","number"],["silver","Silver","number"],["total","Total","calculated"]]){
   await studio.getByRole("button",{name:"Добавить поле",exact:true}).click();
   const field=studio.locator(".sheet-field-editor").last();
   await field.getByLabel("Ключ поля").fill(key!);await field.getByLabel("Название поля").fill(label!);
   await field.getByLabel("Тип поля").selectOption(kind!);
   await field.getByLabel("Секция").fill("Resources");
   if(kind==="number")await field.getByLabel("Ширина").selectOption("half");
  }
  const formula=studio.locator(".sheet-field-editor").last();
  await formula.getByLabel("Константа").fill("2");await formula.getByRole("button",{name:"Добавить слагаемое"}).click();
  await studio.getByRole("button",{name:"Переместить вверх: Silver",exact:true}).click();
  const preview=studio.locator(".sheet-preview");
  await preview.getByLabel("Gold",{exact:true}).fill("4");await expect(preview.locator("output")).toHaveText("6");
  await expect(preview.locator(".sheet-half")).toHaveCount(2);
  await studio.getByRole("button",{name:"Сохранить шаблон",exact:true}).click();
  await expect.poll(async()=> (await session(gmToken)).templates.some((t:{name:string})=>t.name===name)).toBe(true);
  const template=(await session(gmToken)).templates.find((t:{name:string})=>t.name===name);
  expect(template.fields.map((f:{key:string})=>f.key)).toEqual(["silver","gold","total"]);
  expect((await session(playerToken)).templates.some((t:{id:string})=>t.id===template.id)).toBe(false);
  const sheet={name:actorName,ruleset:"dnd5e-2024",owner:"player",level:1,className:"Fighter",abilities:{str:10,dex:10,con:10,int:10,wis:10,cha:10},skills:{},savingThrows:[],hp:10,maxHp:10,armorClass:10,speed:30,inventory:[],spells:[],notes:"",templateId:template.id,customValues:{gold:3}};
  const created=await cmd({type:"character.create",sheet});expect(created.ok()).toBeTruthy();const actorId=(await created.json()).resourceId;
  await studio.getByLabel("Шаблон чарника").selectOption(template.id);
  await expect(studio.getByRole("button",{name:"Сохранить шаблон",exact:true})).toBeDisabled();
  await player.goto("/");await player.getByLabel("Токен доступа").fill(playerToken);await player.getByRole("button",{name:"Войти",exact:true}).click();await expect(player.locator("header")).toContainText("Онлайн");
  await player.getByRole("button",{name:"Чарники и правила",exact:true}).click();
  const actorPanel=player.locator(".workspace-slot[data-workspace=character] > .panel").first();
  await actorPanel.locator("select").first().selectOption(actorId);
  const layout=actorPanel.locator(".sheet-layout");await expect(layout.getByLabel("Gold",{exact:true})).toHaveValue("3");
  await expect(layout.locator("output")).toHaveText("5");
  await layout.getByLabel("Gold",{exact:true}).fill("7");await expect(layout.locator("output")).toHaveText("9");
  await actorPanel.getByRole("button",{name:"Сохранить",exact:true}).click();
  await expect.poll(async()=> (await session(gmToken)).characters.find((a:{id:string})=>a.id===actorId).customValues.gold).toBe(7);
  await player.setViewportSize({width:390,height:844});await expect(layout.locator(".sheet-section-grid")).toBeVisible();
  expect(await layout.locator(".sheet-section-grid").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length)).toBe(1);
  await expect(player.locator(".sheet-template-studio")).toHaveCount(0);
 }finally{await g.close();await p.close()}
});
