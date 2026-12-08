import {defineConfig} from "@playwright/test";
export default defineConfig({testDir:"./e2e",timeout:60000,workers:1,use:{baseURL:process.env.E2E_URL??"http://127.0.0.1:3100",headless:true,trace:"retain-on-failure",screenshot:"only-on-failure",launchOptions:{args:["--enable-webgl","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]}}});
