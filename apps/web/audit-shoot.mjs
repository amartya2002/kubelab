import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:7799";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(2000);
await page.screenshot({ path: "/tmp/audit-01-setup.png", fullPage: true });
console.log("setup url:", page.url());
console.log("setup errors:", errors.slice(0, 5));
try {
  await page.getByLabel("Your name").fill("Audit Owner");
  await page.getByLabel("Email").fill("audit@relay.test");
  await page.getByLabel("Password").fill("audit-password-12345");
  await page.getByLabel("Company or workspace name").fill("Acme");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/w\/wsp_/, { timeout: 15000 });
  console.log("workspace url:", page.url());
  await page.waitForTimeout(2000);
  await page.screenshot({ path: "/tmp/audit-02-home-empty.png", fullPage: true });
} catch (e) {
  console.log("setup flow failed:", String(e).slice(0, 500));
  await page.screenshot({ path: "/tmp/audit-02-fail.png", fullPage: true });
}
await browser.close();
