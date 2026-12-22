import { randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const account = { name: "E2E Owner", email: "e2e@relay.test", password: process.env.E2E_PASSWORD ?? `e2e-${randomBytes(12).toString("hex")}` };
let wid = "";
let projectId = "";
let conversationId = "";

/** Unsafe API calls need the session's CSRF token. */
async function api<T = unknown>(request: APIRequestContext, method: "post" | "put" | "patch", path: string, data: unknown): Promise<T> {
  const me = await (await request.get("/api/auth/me")).json();
  const res = await request[method](path, { data, headers: { "x-csrf-token": me.csrfToken } });
  expect(res.ok(), `${method} ${path}: ${await res.text()}`).toBeTruthy();
  return res.json();
}

const collect = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
};

test.describe.serial("Relay", () => {
  // Every test gets a fresh browser context, so sign in again once the account exists.
  test.beforeEach(async ({ page }, info) => {
    const request = page.request;
    if (!wid) return;
    const me = await request.get("/api/auth/me");
    if (me.ok()) return;
    const res = await request.post("/api/auth/login", { data: { email: account.email, password: account.password }, headers: { origin: info.project.use.baseURL ?? "" } });
    expect(res.ok(), await res.text()).toBeTruthy();
  });

  test("first-run setup creates the account and a workspace", async ({ page }) => {
    const errors = collect(page);
    await page.goto("/");
    await expect(page).toHaveURL(/\/setup/);
    await page.getByLabel("Your name").fill(account.name);
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Password").fill(account.password);
    await page.getByLabel("Company or workspace name").fill("Acme");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/w\/wsp_[^/]+\/home/);
    wid = page.url().split("/w/")[1]!.split("/")[0]!;
    expect(wid).toMatch(/^wsp_/);
    await expect(page.getByRole("heading", { name: "Acme" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("create project, employees and a team through the API, then see them in the UI", async ({ page }) => {
    await page.goto(`/w/${wid}/home`);
    const req = page.request;
    const project = await api(req, "post", `/api/w/${wid}/projects`, { name: "Portal", description: "Customer portal", directory: process.cwd() });
    projectId = project.id;
    const maya = await api(req, "post", `/api/w/${wid}/employees`, { name: "Maya", role: "Backend Engineer", provider: "mock", model: "mock-1", effort: "medium" });
    const leo = await api(req, "post", `/api/w/${wid}/employees`, { name: "Leo", role: "Reviewer", provider: "mock", model: "mock-1", effort: "medium" });
    const nina = await api(req, "post", `/api/w/${wid}/employees`, { name: "Nina", role: "Designer", provider: "mock", model: "mock-1", effort: "medium" });
    const team = await api(req, "post", `/api/w/${wid}/teams`, { name: "Platform" });
    await api(req, "put", `/api/w/${wid}/teams/${team.id}/members`, { employeeIds: [maya.id, leo.id, nina.id] });
    await api(req, "put", `/api/w/${wid}/projects/${projectId}/assignments`, { teamIds: [team.id], employeeIds: [] });
    const conv = await api(req, "post", `/api/w/${wid}/conversations`, { projectId, title: "Auth module", participantIds: [maya.id, leo.id, nina.id] });
    conversationId = conv.id;
    await api(req, "post", `/api/w/${wid}/conversations`, { projectId, title: "Planning", participantIds: [maya.id] });

    await page.goto(`/w/${wid}/projects/${projectId}?tab=team`);
    await expect(page.getByText("Maya").first()).toBeVisible();
    await page.goto(`/w/${wid}/teams`);
    await expect(page.getByText("Platform").first()).toBeVisible();
    await page.goto(`/w/${wid}/employees`);
    await expect(page.getByText("Nina").first()).toBeVisible();
  });

  test("a message streams an employee reply and survives a refresh", async ({ page }) => {
    const errors = collect(page);
    await page.goto(`/w/${wid}/conversations/${conversationId}`);
    await page.getByPlaceholder(/^Message /).fill("@Maya build an authentication module");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("@Maya build an authentication module")).toBeVisible();
    await expect(page.getByText(/authentication module/i).nth(1)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Backend Engineer/).first()).toBeVisible();
    await page.reload();
    await expect(page.getByText("@Maya build an authentication module")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("handoff scenario produces review findings", async ({ page }) => {
    await page.goto(`/w/${wid}/conversations/${conversationId}`);
    await page.getByRole("button", { name: "Demo scenarios" }).click();
    await page.getByRole("menuitem", { name: /Handoff/ }).click();
    await expect(page.getByText("Review findings")).toBeVisible({ timeout: 45_000 });
    await expect(page.getByText(/has been notified/)).toBeVisible({ timeout: 45_000 });
  });

  test("two tabs see the same live conversation", async ({ page, context }) => {
    const other = await context.newPage();
    await page.goto(`/w/${wid}/conversations/${conversationId}`);
    await other.goto(`/w/${wid}/conversations/${conversationId}`);
    await page.getByPlaceholder(/^Message /).fill("@Nina sketch the sign-in screen");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(other.getByText("@Nina sketch the sign-in screen")).toBeVisible({ timeout: 15_000 });
    await other.close();
  });

  test("concurrent scenario shows two employees working", async ({ page }) => {
    await page.goto(`/w/${wid}/conversations/${conversationId}`);
    await page.getByRole("button", { name: "Demo scenarios" }).click();
    await page.getByRole("menuitem", { name: /Concurrent/ }).click();
    await expect(page.getByText(/work in parallel/).first()).toBeVisible({ timeout: 20_000 });
  });

  test("blocked scenario can be resolved and failure can be retried", async ({ page }) => {
    await page.goto(`/w/${wid}/conversations/${conversationId}`);
    await page.getByRole("button", { name: "Demo scenarios" }).click();
    await page.getByRole("menuitem", { name: /Blocked/ }).click();
    const answer = page.getByPlaceholder(/answer|Answer|resolve/i).first();
    await expect(answer).toBeVisible({ timeout: 30_000 });
    await answer.fill("Use server-side sessions.");
    await page.getByRole("button", { name: /Resolve|Send answer|Unblock/ }).first().click();
    await page.getByRole("button", { name: "Demo scenarios" }).click();
    await page.getByRole("menuitem", { name: /Execution failure/ }).click();
    await expect(page.getByRole("button", { name: /Retry/ }).first()).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: /Retry/ }).first().click();
  });

  test("CRM contacts and opportunities persist", async ({ page }) => {
    const errors = collect(page);
    await page.goto(`/w/${wid}/crm`);
    await expect(page.getByRole("tab", { name: /Contacts/ })).toBeVisible();
    await page.getByRole("tab", { name: /Contacts/ }).click();
    await page.getByRole("button", { name: /New contact|Add contact/ }).first().click();
    await page.getByLabel("Name").fill("Dana Reyes");
    await page.getByRole("button", { name: /^(Create|Save|Add)/ }).last().click();
    await expect(page.getByText("Dana Reyes")).toBeVisible();
    await page.reload();
    await page.getByRole("tab", { name: /Contacts/ }).click();
    await expect(page.getByText("Dana Reyes")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("usage and settings pages load real data", async ({ page }) => {
    const errors = collect(page);
    await page.goto(`/w/${wid}/usage`);
    await expect(page.getByText(/simulated/i).first()).toBeVisible();
    await page.goto(`/w/${wid}/providers`);
    await expect(page.getByRole("heading", { name: "Providers" }).first()).toBeVisible();
    await page.goto(`/w/${wid}/appearance`);
    await expect(page.getByRole("heading", { name: "Appearance" }).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("open in editor reports a result or a copyable command", async ({ page }) => {
    await page.goto(`/w/${wid}/projects/${projectId}`);
    await page.getByRole("button", { name: /Open in/ }).first().click();
    await expect(page.getByText(/Opened|command|not available|Copy/i).first()).toBeVisible({ timeout: 15_000 });
  });

  test("unauthenticated API access is rejected and sign-out works", async ({ page, browser }) => {
    const anon = await browser.newContext();
    const res = await anon.request.get(`/api/w/${wid}/projects`);
    expect(res.status()).toBe(401);
    await anon.close();
    await page.goto(`/w/${wid}/home`);
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: /Sign out/i }).click();
    await expect(page).toHaveURL(/\/login/);
    const after = await page.request.get(`/api/w/${wid}/projects`);
    expect(after.status()).toBe(401);
  });
});
