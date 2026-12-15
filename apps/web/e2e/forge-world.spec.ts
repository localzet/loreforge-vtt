import {test,expect} from "@playwright/test";
import {randomUUID} from "node:crypto";
const gmToken="gm-ci-token-000000000000000000000001";
test("Forge previews a floor before activating it for players",async({page,request})=>{
 const headers={Authorization:"Bearer "+gmToken};
 const session=async()=>{const r=await request.get("/api/v1/session",{headers});if(!r.ok())throw Error("Session HTTP "+r.status());return (await r.json()).snapshot};
 const command=async(data:object)=>request.post("/api/v1/commands",{headers,data:{id:randomUUID(),...data}});
 const previousSceneId=(await session()).scene.id,name="Forge: E2E "+randomUUID().slice(0,8);
 const maps=["01 — Lower","02 — Main","03 — Upper"].map(label=>({format:"loreforge-map",version:1,name:name+" · "+label,width:8,height:8,cellFeet:5,visionRadius:5,tiles:[{x:2,y:2,terrain:"stone"}],walls:[],lights:[],objects:[{name:"Chest",kind:"crate",modelKey:"chest",x:2,y:2,width:1,height:1,hidden:false}]}));
 try{
  const imported=await command({type:"scene.importStack",sceneId:previousSceneId,maps,activeIndex:1});
  expect(imported.ok(),await imported.text()).toBeTruthy();
  const response=await request.get("/forge-assets/models/chest.json");expect(response.ok()).toBeTruthy();
  const model=await response.json();expect(model.indices.length).toBeGreaterThan(0);expect(model.positions.length/3).toBeGreaterThan(0);
  await page.goto("/");await page.getByLabel("Токен доступа").fill(gmToken);await page.getByRole("button",{name:"Войти",exact:true}).click();await expect(page.locator("header")).toContainText("Онлайн");
  await page.getByRole("button",{name:"3D-уровни",exact:true}).click();await expect(page.locator(".stack-workbench")).toBeVisible();
  const lower=page.locator(".stack-level-row").getByRole("button",{name:maps[0].name,exact:true});
  await expect(lower).toBeVisible();await lower.click();
  await expect(page.locator(".stack-hud")).toContainText("ARCHIVED LEVEL");
  expect((await session()).scene.name).toBe(maps[1].name);
  const activate=page.getByRole("button",{name:"Активировать этаж для игроков",exact:true});
  await expect(activate).toBeEnabled();
  await Promise.all([
   page.waitForEvent("dialog").then(async dialog=>{
    const type=dialog.type(),message=dialog.message();
    await dialog.accept();
    expect(type).toBe("confirm");
    expect(message).toBe("Переключить общую сцену без переноса токенов?");
   }),
   activate.click(),
  ]);
  await expect.poll(async()=> (await session()).scene.name).toBe(maps[0].name);
  await expect(page.locator(".table-heading h2")).toHaveText(maps[0].name);
  await expect(page.locator(".stack-hud")).toContainText("ACTIVE SCENE");
  await expect(page.locator(".stack-object-row")).toContainText("Chest");
 }finally{
  const restored=await command({type:"scene.activate",sceneId:previousSceneId});expect(restored.ok(),await restored.text()).toBeTruthy();
 }
});
