import {test,expect} from "@playwright/test";
const gm="gm-ci-token-000000000000000000000001";
for(const viewport of [{width:1440,height:900},{width:1280,height:720},{width:390,height:844}]){
 test("design layout "+viewport.width+"x"+viewport.height,async({page},info)=>{
  await page.setViewportSize(viewport);await page.goto("/");
  const token=page.getByLabel("Токен доступа");await expect(token).toBeVisible();
  await page.screenshot({path:info.outputPath("design-login.png"),fullPage:true});
  await expect(page.locator(".account-login-fields").getByText("Логин",{exact:true})).toBeVisible();
  await expect(page.locator(".account-login-fields").getByText("Пароль",{exact:true})).toBeVisible();
  const login=await page.locator(".login").boundingBox(),input=await token.boundingBox();
  expect(login&&input).toBeTruthy();expect(input!.height).toBeGreaterThanOrEqual(44);
  expect(input!.x-login!.x).toBeGreaterThanOrEqual(16);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width+1);
  await token.fill(gm);await page.getByRole("button",{name:"Войти",exact:true}).click();
  await expect(page.locator("header")).toContainText("Онлайн");
  await expect(page.locator(".layout")).toHaveAttribute("data-view","table");
  const board=page.locator(".board-scroll"),inspector=page.locator(".map-inspector"),dice=page.locator(".dice-panel");
  await expect(board).toBeVisible();await expect(dice).toBeVisible();
  await page.screenshot({path:info.outputPath("design-table.png")});
  const map=await board.boundingBox(),settings=await inspector.boundingBox(),rail=await dice.boundingBox();
  expect(map&&settings&&rail).toBeTruthy();
  expect(map!.y).toBeLessThan(viewport.height*(viewport.width<600?.66:.43));
  expect(Math.min(map!.height,viewport.height-map!.y)).toBeGreaterThan(viewport.width<600?120:250);
  expect(settings!.y).toBeGreaterThan(map!.y+map!.height);
  await expect(inspector).not.toHaveAttribute("open","");
  expect(await board.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(2);
  await expect(page.getByRole("button",{name:"Чат",exact:true})).toHaveAttribute("aria-pressed","true");
  if(viewport.width>850){const tabletop=await page.locator(".tabletop").boundingBox(),dock=await page.locator(".session-rail").boundingBox();expect(tabletop&&dock).toBeTruthy();expect(dock!.y).toBeGreaterThan(tabletop!.y+tabletop!.height-1);expect(rail!.y).toBeGreaterThanOrEqual(dock!.y-1);expect(rail!.x+rail!.width).toBeLessThanOrEqual(dock!.x+dock!.width+1)}
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width+1);
  await page.getByRole("button",{name:"Бой",exact:true}).click();await expect(page.getByRole("heading",{name:"Бой",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Чат",exact:true}).click();await expect(page.getByRole("heading",{name:"Чат сессии"})).toBeVisible();
  await inspector.locator("summary").first().click();await expect(page.getByText("Фоновая карта (изображение)",{exact:true})).toBeVisible();
  await inspector.locator("summary").first().click();
  await page.getByRole("button",{name:"Мир и Codex",exact:true}).click();await expect(page.locator(".world")).toBeVisible();
  await page.screenshot({path:info.outputPath("design-world.png")});
  await page.getByRole("button",{name:"Игровой стол",exact:true}).click();
  await expect(page.getByLabel("Инструмент карты")).toBeVisible();
 });
}
