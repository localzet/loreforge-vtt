import {test,expect} from "@playwright/test";
test("workspaces and keyboard map navigation",async({page})=>{
 await page.goto("/?view=table");await page.getByLabel("Токен доступа").fill("player-ci-token-000000000000000001");await page.getByRole("button",{name:"Войти",exact:true}).click();
 await expect(page.locator("header")).toContainText("Онлайн");
 await expect(page.locator(".layout")).toHaveAttribute("data-view","table");
 const first=page.getByRole("button",{name:"Клетка 1, 1",exact:true});await first.focus();await page.keyboard.press("ArrowRight");await expect(page.getByRole("button",{name:"Клетка 2, 1",exact:true})).toBeFocused();
 await page.getByRole("button",{name:"Чарники и правила",exact:true}).click();await expect(page.locator(".tabletop")).not.toBeVisible();await expect(page.locator(".layout")).toHaveAttribute("data-view","character");
 await page.getByRole("button",{name:"Игровой стол",exact:true}).click();await expect(page.locator(".tabletop")).toBeVisible();
 await expect(page.getByRole("button",{name:"Игровой стол",exact:true})).toHaveAttribute("aria-pressed","true");
});
