import { chromium } from "@playwright/test";
const BASE = "http://127.0.0.1:7799";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
// login (account already created in prior script)
await page.goto(BASE + "/login", { waitUntil: "networkidle" });
await page.getByLabel("Email").fill("audit@relay.test");
await page.getByLabel("Password").fill("audit-password-12345");
await page.getByRole("button", { name: /sign in|log in/i }).click();
await page.waitForURL(/\/w\/wsp_/, { timeout: 15000 });
const wid = page.url().split("/w/")[1].split("/")[0];
console.log("wid:", wid);
const req = page.request;
// need csrf for unsafe calls
async function unsafe(method, path, data) {
  return await page.evaluate(async ({ method, path, data }) => {
    const me = await (await fetch("/api/auth/me")).json();
    const res = await fetch(path, { method: method.toUpperCase(), headers: { "content-type": "application/json", "x-csrf-token": me.csrfToken }, body: JSON.stringify(data) });
    const text = await res.text();
    if (!res.ok) return { _error: text.slice(0, 500) };
    try { return JSON.parse(text); } catch { return {}; }
  }, { method, path, data });
}
const project = await unsafe("post", `/api/w/${wid}/projects`, { name: "Portal", description: "Customer portal", directory: process.cwd() });
const maya = await unsafe("post", `/api/w/${wid}/employees`, { name: "Maya", role: "Backend Engineer", provider: "mock", model: "mock-1", effort: "medium" });
const leo = await unsafe("post", `/api/w/${wid}/employees`, { name: "Leo", role: "Reviewer", provider: "mock", model: "mock-1", effort: "medium" });
const team = await unsafe("post", `/api/w/${wid}/teams`, { name: "Platform" });
await unsafe("put", `/api/w/${wid}/teams/${team.id}/members`, { employeeIds: [maya.id, leo.id] });
await unsafe("put", `/api/w/${wid}/projects/${project.id}/assignments`, { teamIds: [team.id], employeeIds: [] });
const conv = await unsafe("post", `/api/w/${wid}/conversations`, { projectId: project.id, title: "Auth module", participantIds: [maya.id, leo.id] });
console.log("ids:", JSON.stringify({ project: project?.id, maya: maya?.id, leo: leo?.id, conv: conv?.id, convErr: conv?._error }));
await unsafe("post", `/api/w/${wid}/conversations/${conv.id}/messages`, { content: "@Maya build an authentication module" });
// screenshots
await page.goto(`${BASE}/w/${wid}/home`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await page.screenshot({ path: "/tmp/audit-03-home-data.png", fullPage: true });
await page.goto(`${BASE}/w/${wid}/conversations`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await page.screenshot({ path: "/tmp/audit-04-conv-list.png", fullPage: true });
await page.goto(`${BASE}/w/${wid}/conversations/${conv.id}`, { waitUntil: "networkidle" });
await page.waitForTimeout(4000);
await page.screenshot({ path: "/tmp/audit-05-chat-thread.png", fullPage: true });
// composer slash state
const box = page.getByRole("textbox", { name: "Message" });
await box.fill("/");
await page.waitForTimeout(600);
try { await page.screenshot({ path: "/tmp/audit-06-slash.png", fullPage: false }); } catch {}
await box.fill("@Ma");
await page.waitForTimeout(500);
await page.screenshot({ path: "/tmp/audit-07-mention.png", fullPage: false });
// side chat open
try {
  await page.getByTestId("side-chat-toggle").click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "/tmp/audit-08-sidechat.png", fullPage: true });
} catch (e) { console.log("sidechat toggle fail", String(e).slice(0,300)); }
await page.goto(`${BASE}/w/${wid}/employees`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.screenshot({ path: "/tmp/audit-09-employees.png", fullPage: true });
await page.goto(`${BASE}/w/${wid}/boards`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.screenshot({ path: "/tmp/audit-10-boards.png", fullPage: true });
await page.goto(`${BASE}/w/${wid}/artifacts`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.screenshot({ path: "/tmp/audit-11-artifacts.png", fullPage: true });
await page.goto(`${BASE}/w/${wid}/usage`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.screenshot({ path: "/tmp/audit-12-usage.png", fullPage: true });
await page.goto(`${BASE}/w/${wid}/providers`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.screenshot({ path: "/tmp/audit-13-providers.png", fullPage: true });
// dark appearance
await page.goto(`${BASE}/w/${wid}/appearance`, { waitUntil: "networkidle" });
await page.waitForTimeout(1000);
await page.screenshot({ path: "/tmp/audit-14-appearance.png", fullPage: true });
// mobile chat
const mob = await browser.newPage({ viewport: { width: 390, height: 844 } });
await mob.goto(`${BASE}/w/${wid}/conversations/${conv.id}`, { waitUntil: "networkidle" });
await mob.waitForTimeout(2500);
await mob.screenshot({ path: "/tmp/audit-15-mobile-chat.png", fullPage: true });
await browser.close();
console.log("done");
