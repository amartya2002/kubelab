import { expect, test } from "@playwright/test";

test("tab rails keep one hover layer aligned to its hovered tab", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Your name").fill("Tab Tester");
  await page.getByLabel("Email").fill("tabs@relay.test");
  await page.getByLabel("Password").fill("tabs-password-12345");
  await page.getByLabel("Company or workspace name").fill("Tabs");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/w\/wsp_[^/]+\/home/);

  const workspaceId = page.url().split("/w/")[1]!.split("/")[0]!;
  await page.goto(`/w/${workspaceId}/usage`);
  const rail = page.locator("[data-slot='tabs-list']").first();
  const target = rail.getByRole("tab", { name: "By project" });
  await target.hover();

  const indicator = rail.locator(".selection-indicator");
  await expect(indicator).toHaveCount(1);
  await expect(indicator).toHaveCSS("opacity", "1");
  await expect.poll(async () => indicator.evaluate((el, tab) => {
    const a = el.getBoundingClientRect();
    const b = (tab as HTMLElement).getBoundingClientRect();
    return Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1;
  }, await target.elementHandle())).toBe(true);

  await page.mouse.move(0, 0);
  await expect(indicator).toHaveCSS("opacity", "0");

  await rail.getByRole("tab", { name: "By employee" }).hover();
  await expect(indicator).toHaveCSS("opacity", "0");
});
