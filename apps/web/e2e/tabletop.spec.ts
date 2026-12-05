import {test,expect} from "@playwright/test";
const gmToken="gm-ci-token-000000000000000000000001";
const playerToken="player-ci-token-000000000000000001";
test("two browsers: login, permission-filtered tokens, move, dice",async({browser})=>{
 const g=await browser.newContext(),p=await browser.newContext();const gm=await g.newPage(),player=await p.newPage();
 try{
  for(const [page,token] of [[gm,gmToken],[player,playerToken]] as const){await page.goto("/");await page.getByLabel("Токен доступа").fill(token);await page.getByRole("button",{name:"Войти",exact:true}).click();await expect(page.locator("header")).toContainText("Онлайн")}
  await gm.getByLabel("Имя токена").fill("E2E hero");await gm.getByRole("button",{name:"Добавить токен"}).click();
  await expect(player.getByRole("button",{name:"E2E hero",exact:true})).toBeVisible();
  await gm.getByLabel("Имя токена").fill("E2E secret");await gm.getByLabel("Владелец").selectOption("gm");await gm.locator(".tabletop").getByLabel("Скрытый",{exact:true}).check();await gm.getByRole("button",{name:"Добавить токен"}).click();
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
