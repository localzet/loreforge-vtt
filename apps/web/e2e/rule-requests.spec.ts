import {test,expect} from "@playwright/test";
const gmToken="gm-ci-token-000000000000000000000001",playerToken="alice-ci-token-00000000000000000001",otherToken="bob-ci-token-000000000000000000001";
test("player requests are private and GM approves the chosen target",async({page:gm,browser,request})=>{
 test.setTimeout(90000);
 const playerContext=await browser.newContext();
 const player=await playerContext.newPage();
 gm.setDefaultTimeout(10000);player.setDefaultTimeout(10000);
 const headers=(token:string)=>({Authorization:"Bearer "+token});
 const session=async(token:string)=>(await (await request.get("/api/v1/session",{headers:headers(token)})).json()).snapshot;
 const cmd=async(data:object)=>{const r=await request.post("/api/v1/commands",{headers:headers(gmToken),data:{id:crypto.randomUUID(),...data}});expect(r.ok()).toBeTruthy();return (await r.json()).resourceId as string};
 const unique="Request "+crypto.randomUUID().slice(0,8),note="Please cast "+unique;
 const sheet={name:unique+" caster",owner:"player:alice",ruleset:"dnd5e-2024",level:1,className:"Wizard",abilities:{str:10,dex:10,con:10,int:10,wis:10,cha:10},skills:{},savingThrows:[],hp:10,maxHp:10,armorClass:10,speed:30,inventory:[],spells:[],notes:""};
 try{
  console.log("Rule requests E2E: seeding");
  const actorId=await cmd({type:"character.create",sheet}),targetId=await cmd({type:"character.create",sheet:{...sheet,name:unique+" target",owner:"gm"}});
  const ruleId=await cmd({type:"rule.save",rule:{name:unique,edition:"dnd5e-2024",description:"Hidden formula details",concentration:false,playerRequestable:true,effects:[{kind:"damage",formula:"1d4",damageType:"fire",onSave:"none"}]}});
  for(const [page,token] of [[gm!,gmToken],[player!,playerToken]] as const){await page.goto("/");await page.getByLabel("Токен доступа").fill(token);await page.getByRole("button",{name:"Войти",exact:true}).click();await expect(page.locator("header")).toContainText("Онлайн");await page.getByRole("button",{name:"Чарники и правила",exact:true}).click()}
  console.log("Rule requests E2E: sessions opened");
  const playerPanel=player!.locator("section.panel").filter({has:player!.getByRole("heading",{name:"Запросить действие / Request action",exact:true})});
  await playerPanel.getByLabel("Мой персонаж").selectOption(actorId);
  // Обёрнутый label содержит также текст вариантов select; exact здесь ненадёжен.
  await playerPanel.getByLabel("Действие").selectOption(ruleId);
  await playerPanel.getByLabel("Цель и намерение").fill(note);
  await playerPanel.getByRole("button",{name:"Запросить действие",exact:true}).click();
  const pending=playerPanel.locator("article").filter({hasText:note});
  await expect(pending).toHaveCount(1);
  await expect(pending.getByText(note,{exact:true})).toBeVisible();
  const queued=(await session(playerToken)).ruleRequests.find((r:{note:string})=>r.note===note);
  expect(queued).toBeDefined();
  expect((await session(otherToken)).ruleRequests.some((r:{note:string})=>r.note===note)).toBe(false);
  expect((await session(playerToken)).rules).toEqual([]);
  expect((await session(playerToken)).requestableRules.find((r:{id:string})=>r.id===ruleId)).toEqual({id:ruleId,revision:0,name:unique,edition:"dnd5e-2024"});
  expect((await session(gmToken)).characters.find((a:{id:string})=>a.id===targetId).hp).toBe(10);
  console.log("Rule requests E2E: request visible and private");
  const review=gm!.locator(".rule-request").filter({hasText:note});
  await review.getByText("Выбрать цели и подтвердить",{exact:true}).click();
  await review.getByRole("checkbox",{name:unique+" target",exact:true}).check();
  gm!.once("dialog",d=>d.accept());await review.getByRole("button",{name:"Утвердить запрос",exact:true}).click();
  console.log("Rule requests E2E: approval submitted");
  await expect(review).toHaveCount(0);
  await expect.poll(async()=> (await session(playerToken)).ruleRequests.some((r:{id:string})=>r.id===queued.id)).toBe(false);
  await expect(pending).toHaveCount(0);
  await expect(playerPanel.getByRole("button",{name:"Запросить действие",exact:true})).toBeEnabled();
  await expect.poll(async()=> (await session(gmToken)).characters.find((a:{id:string})=>a.id===targetId).hp).toBeLessThan(10);
  console.log("Rule requests E2E: authoritative damage verified");
 }finally{await playerContext.close()}
});
