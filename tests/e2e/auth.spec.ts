import { createClient } from "@libsql/client";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { chromium, expect, test, type Page } from "@playwright/test";

const adminPhone = "01712345678";
const memberPhone = "01812345678";

test.beforeAll(() => {
  const path = process.env.TAHQIQ_TEST_DB;
  if (!path || !/^\.\/\.data\/test-[a-f0-9-]{36}\.db$/.test(path)) {
    throw new Error("Playwright requires a throwaway local database.");
  }
  mkdirSync(".data", { recursive: true });
  const env = {
    ...process.env, TURSO_DATABASE_URL: `file:${path}`, APP_URL: "http://127.0.0.1:3217",
    SUPER_ADMIN_PHONE: "+8801712345678", SUPER_ADMIN_PIN: "314159",
  };
  for (const script of ["migrate", "seed-admin"]) {
    execFileSync(process.execPath, ["--import", "tsx", `scripts/${script}.ts`], { env, stdio: "inherit" });
  }
});

async function logIn(page: Page, phone: string, pin: string) {
  await page.goto("/login");
  await page.getByLabel("মোবাইল নম্বর").fill(phone);
  await page.getByLabel("পিন", { exact: true }).fill(pin);
  await page.getByRole("button", { name: "প্রবেশ করুন" }).click();
  await expect(page).toHaveURL(/\/me\/pin$/);
}

async function changePin(page: Page, current: string, next: string) {
  await page.getByLabel("বর্তমান পিন").fill(current);
  await page.getByLabel("নতুন পিন", { exact: true }).fill(next);
  await page.getByLabel("নতুন পিন আবার লিখুন").fill(next);
  await page.getByRole("button", { name: "পিন বদলান" }).click();
  await expect(page).toHaveURL("/");
}

function pdfFixture(padded = false) {
  const stream = "0.2 0.4 0.3 rg 10 10 80 80 re f\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Contents 4 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  if (padded) pdf += ("% scan padding\n").repeat(12000);
  const start = pdf.length;
  pdf += "xref\n0 5\n0000000000 65535 f \n";
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  return Buffer.from(pdf + `trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
}

test("admin creates a member, member changes PIN, topic filters work without JavaScript, members discuss and edit, and deactivation revokes access", async ({ page, browser }) => {
  test.setTimeout(105_000);
  await logIn(page, adminPhone, "314159");
  await changePin(page, "314159", "271828");
  await page.goto("/admin/users");
  const form = page.locator("form").filter({ hasText: "নতুন সদস্য" });
  await form.getByLabel("নাম", { exact: true }).fill("পরীক্ষা সদস্য");
  await form.getByLabel("মোবাইল নম্বর").fill(memberPhone);
  await form.getByLabel("অস্থায়ী পিন").fill("161803");
  await form.getByRole("button", { name: "সদস্য যোগ করুন" }).click();
  const card = page.locator("section").filter({ hasText: "পরীক্ষা সদস্য" });
  await expect(card).toBeVisible();

  const context = await browser.newContext({ baseURL: "http://127.0.0.1:3217" });
  try {
    const member = await context.newPage();
    await logIn(member, memberPhone, "161803");
    const manifest = await (await member.request.get("/manifest.webmanifest")).json();
    expect(manifest).toMatchObject({ lang: "bn", display: "standalone", start_url: "/" });
    for (const icon of manifest.icons) expect((await member.request.get(icon.src)).headers()["content-type"]).toContain("image/png");
    const assetLinks = await member.request.get("/.well-known/assetlinks.json");
    expect(assetLinks.status()).toBe(200);
    expect(await assetLinks.json()).toEqual([{
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: "app.tahqiqaat", sha256_cert_fingerprints: [Array(32).fill("AA").join(":")] },
    }]);
    await member.goto("/");
    await expect(member).toHaveURL("/me/pin");
    await changePin(member, "161803", "141421");
    expect((await member.goto("/admin/users"))?.status()).toBe(404);

    await member.goto("/");
    for (const [department, title] of [["ফিকহ", "সফরে নামাজ"], ["হাদিস", "হাদিসের সনদ"]]) {
      await member.getByRole("link", { name: "নতুন টপিক" }).click();
      await member.getByRole("radio", { name: department, exact: true }).check();
      await member.getByLabel("শিরোনাম").fill(title);
      await member.getByLabel("মাসআলা").fill("এই বিষয়ে দলিলসহ আলোচনা প্রয়োজন।");
      await expect(member.getByRole("radio", { name: department, exact: true })).toBeChecked();
      await member.getByRole("button", { name: "টপিক তৈরি করুন" }).click();
      await expect(member).toHaveURL("/");
      await expect(member.getByRole("article").first().getByRole("heading")).toHaveText(title);
    }
    const offlineScripts = await browser.newContext({
      baseURL: "http://127.0.0.1:3217",
      javaScriptEnabled: false,
      storageState: await context.storageState(),
      viewport: { width: 375, height: 800 },
    });
    try {
      const feed = await offlineScripts.newPage();
      await feed.goto("/");
      await expect(feed.getByRole("article")).toHaveCount(2);
      await feed.getByRole("link", { name: "চূড়ান্ত", exact: true }).click();
      await expect(feed.getByRole("article")).toHaveCount(0);
      await feed.getByRole("link", { name: "চলমান", exact: true }).click();
      await feed.getByLabel("বিভাগ").selectOption("fiqh");
      await feed.getByRole("button", { name: "ফিল্টার করুন" }).click();
      await expect(feed.getByRole("article")).toHaveCount(1);
      await expect(feed.getByRole("article").getByRole("heading")).toHaveText("সফরে নামাজ");
      expect(await feed.locator("body").evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(375);
    } finally {
      await offlineScripts.close();
    }

    await member.setViewportSize({ width: 375, height: 800 });
    await member.getByRole("link", { name: "সফরে নামাজ" }).click();
    await expect(member.getByRole("heading", { name: "সফরে নামাজ" })).toBeVisible();
    await expect(member).toHaveURL(/\/t\/[a-f0-9-]+$/);
    const discussionUrl = member.url();
    const composer = member.locator("details").filter({ has: member.getByText("গবেষণাপত্র জমা দিন", { exact: true }) });
    await composer.getByText("গবেষণাপত্র জমা দিন", { exact: true }).click();
    await composer.getByLabel("গবেষণার শিরোনাম").fill("সফরের দলিল");
    const evidence = "দলিল হলো الحمد لله এবং তার ব্যাখ্যা।";
    await composer.getByLabel("লেখা").fill(evidence);
    await member.reload();
    await composer.getByText("গবেষণাপত্র জমা দিন", { exact: true }).click();
    await expect(composer.getByLabel("লেখা")).toHaveValue(evidence);
    await expect(composer.getByLabel("গবেষণার শিরোনাম")).toHaveValue("সফরের দলিল");
    for (const [mime, bytes] of [["image/png", 100], ["image/webp", 151 * 1024]]) {
      const rejected = await context.request.post("/api/upload/presign", {
        headers: { Origin: "http://127.0.0.1:3217" }, data: { mime, bytes },
      });
      expect(rejected.status()).toBe(400);
    }
    const upload = composer.getByLabel("কিতাবের ছবি বা PDF");
    const originalBytes = await upload.evaluate(async (control) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 2048;
      const ctx = canvas.getContext("2d")!;
      const noise = ctx.createImageData(canvas.width, canvas.height);
      for (let i = 0; i < noise.data.length; i += 4) {
        noise.data[i] = Math.random() * 256;
        noise.data[i + 1] = Math.random() * 256;
        noise.data[i + 2] = Math.random() * 256;
        noise.data[i + 3] = 255;
      }
      ctx.putImageData(noise, 0, 0);
      const image = await new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob!), "image/png"));
      const transfer = new DataTransfer();
      transfer.items.add(new File([image], "kitab.png", { type: "image/png" }));
      (control as HTMLInputElement).files = transfer.files;
      control.dispatchEvent(new Event("change", { bubbles: true }));
      return image.size;
    });
    expect(originalBytes).toBeGreaterThan(8 * 1024 * 1024);
    await expect(composer.getByText("kitab.png", { exact: true })).toBeVisible({ timeout: 15_000 });
    await upload.setInputFiles({ name: "small.pdf", mimeType: "application/pdf", buffer: pdfFixture() });
    await expect(composer.getByText("small.pdf", { exact: true })).toBeVisible();
    await upload.setInputFiles({ name: "large.pdf", mimeType: "application/pdf", buffer: pdfFixture(true) });
    await expect(composer.getByText("large.pdf · 1", { exact: true })).toBeVisible({ timeout: 15_000 });
    await composer.getByRole("button", { name: "সংরক্ষণ করুন" }).click();
    const paper = member.locator("article[id^=paper-]");
    await expect(paper.getByRole("heading", { name: "সফরের দলিল" })).toBeVisible();
    const images = paper.getByRole("button", { name: "কিতাবের ছবি বড় করে দেখুন" });
    await expect(images).toHaveCount(2);
    const src = await images.first().locator("img").getAttribute("src");
    expect(src).toMatch(/^\/api\/attachments\//);
    const object = await context.request.get(src!);
    expect(object.headers()["content-type"]).toBe("image/webp");
    expect((await object.body()).byteLength).toBeLessThanOrEqual(153600);
    const anonymous = await browser.newContext({ baseURL: "http://127.0.0.1:3217" });
    try { expect((await anonymous.request.get(src!)).status()).toBe(403); }
    finally { await anonymous.close(); }
    await images.first().click();
    const viewer = member.getByRole("dialog", { name: "কিতাবের পৃষ্ঠা" });
    await expect(viewer).toBeVisible();
    await expect(viewer.locator("img")).toHaveJSProperty("complete", true);
    await viewer.getByRole("button", { name: "ছবি বন্ধ করুন" }).click();
    const pdf = await paper.getByRole("link", { name: "কিতাবের PDF ডাউনলোড" }).getAttribute("href");
    expect((await context.request.get(pdf!)).headers()["content-type"]).toBe("application/pdf");
    const arabic = paper.locator("p[dir=auto] span[lang=ar]");
    await expect(arabic).toHaveCSS("direction", "rtl");
    await expect(arabic).toHaveCSS("font-family", /Amiri/i);
    await expect(arabic.locator("..")).toHaveCSS("direction", "ltr");
    const composerSummary = composer.getByText("গবেষণাপত্র জমা দিন", { exact: true });
    if (await composer.evaluate((details) => (details as HTMLDetailsElement).open)) await composerSummary.click();
    await member.getByRole("button", { name: "☰ গবেষক তালিকা" }).click();
    const drawer = member.getByRole("dialog", { name: "গবেষক তালিকা" });
    const anchor = await paper.getAttribute("id");
    await drawer.getByRole("link", { name: /সফরের দলিল/ }).click();
    await expect(drawer).toBeHidden();
    await expect(member).toHaveURL(new RegExp("#" + anchor + "$"));
    await expect(paper).toBeInViewport();
    expect(await member.locator("body").evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(375);

    await page.goto("/");
    await expect(page.getByRole("article").first().getByRole("heading")).toHaveText("সফরে নামাজ");
    await page.goto(discussionUrl);
    const adminPaper = page.locator("article[id^=paper-]");
    await expect(adminPaper.getByText("সম্পাদনা করুন", { exact: true })).toHaveCount(0);
    await adminPaper.getByText("জবাব দিন", { exact: true }).click();
    await adminPaper.getByRole("button", { name: "উদ্ধৃতি যোগ করুন" }).click();
    const quoted = adminPaper.getByLabel("লেখা");
    await expect(quoted).toHaveValue(/দলিল হলো/);
    await quoted.fill("আরও একটি দলিল দেখা দরকার।");
    await adminPaper.getByRole("button", { name: "সংরক্ষণ করুন" }).click();
    await expect(page.locator("article[id^=remark-] p").filter({ hasText: /^আরও একটি দলিল দেখা দরকার।$/ })).toBeVisible();

    await member.reload();
    const reply = member.locator("article[id^=remark-]").first();
    await reply.getByText("জবাব দিন", { exact: true }).click();
    await reply.getByLabel("লেখা").fill("দলিলটি যুক্ত করব।");
    await reply.getByRole("button", { name: "সংরক্ষণ করুন" }).click();
    await expect(member.locator("article[id^=remark-] p").filter({ hasText: /^দলিলটি যুক্ত করব।$/ })).toBeVisible();
    await page.reload();
    const reviewDialog = page.getByRole("dialog", { name: "ইফতা সিদ্ধান্ত" });
    await adminPaper.getByRole("button", { name: "অনুমোদন", exact: true }).click();
    const approvalRequest = page.waitForRequest((request) => request.url().endsWith("/api/revisions/decision") && request.method() === "POST");
    await reviewDialog.getByRole("button", { name: "সিদ্ধান্ত নিশ্চিত করুন" }).click();
    const approved = (await approvalRequest).postDataJSON();
    await expect(adminPaper.getByText(/ইফতা অনুমোদিত · Super Admin/)).toBeVisible();

    const nested = page.locator("article[id^=remark-]").filter({ has: page.locator("p[dir=auto]").filter({ hasText: /^দলিলটি যুক্ত করব।$/ }) });
    await nested.getByRole("button", { name: "প্রত্যাখ্যান", exact: true }).click();
    await expect(reviewDialog.getByLabel("সিদ্ধান্তের কারণ")).toHaveAttribute("required", "");
    await reviewDialog.getByLabel("সিদ্ধান্তের কারণ").fill("সূত্রের পৃষ্ঠা উল্লেখ করুন।");
    await reviewDialog.getByRole("button", { name: "সিদ্ধান্ত নিশ্চিত করুন" }).click();
    await expect(nested.getByText(/প্রত্যাখ্যাত · Super Admin/)).toBeVisible();
    await expect(nested.getByText("সূত্রের পৃষ্ঠা উল্লেখ করুন।", { exact: true })).toBeVisible();
    await page.getByText("আলোচনার ঘটনাক্রম ও সিদ্ধান্তের নথি", { exact: true }).click();
    await expect(page.getByText(/Super Admin প্রত্যাখ্যান করেছেন · সূত্রের পৃষ্ঠা উল্লেখ করুন।/)).toBeVisible();

    await member.reload();
    await expect(paper.getByRole("button", { name: "অনুমোদন", exact: true })).toHaveCount(0);
    await paper.getByText("সম্পাদনা করুন", { exact: true }).click();
    const edit = paper.locator("details").filter({ has: member.getByText("সম্পাদনা করুন", { exact: true }) });
    await edit.getByLabel("লেখা").fill("সংশোধিত দলিল");
    await edit.getByRole("button", { name: "সংরক্ষণ করুন" }).click();
    await expect(paper.locator("p[dir=auto]").filter({ hasText: /^সংশোধিত দলিল$/ })).toBeVisible();
    await expect(images).toHaveCount(2);
    await paper.getByText("সম্পাদিত · সংস্করণ ইতিহাস", { exact: true }).click();
    await expect(paper.getByText("+ সংশোধিত দলিল", { exact: true })).toBeVisible();

    await expect(paper.getByText("আগের অনুমোদিত সংস্করণ বহাল আছে।")).toBeVisible();
    const outdated = await page.request.post("/api/revisions/decision", {
      headers: { Origin: "http://127.0.0.1:3217" }, data: approved,
    });
    expect(outdated.status()).toBe(409);

    await page.goto("/admin/users");
    await form.getByLabel("নাম", { exact: true }).fill("বোর্ড প্রধান পরীক্ষা");
    await form.getByLabel("মোবাইল নম্বর").fill("01912345678");
    await form.getByLabel("অস্থায়ী পিন").fill("123456");
    await form.getByLabel("ভূমিকা").selectOption("iftah_approver");
    await form.getByLabel("বোর্ড প্রধান").check();
    await form.getByRole("button", { name: "সদস্য যোগ করুন" }).click();
    await expect(page.getByRole("heading", { name: /বোর্ড প্রধান পরীক্ষা/ })).toBeVisible();

    await page.goto(discussionUrl);
    await page.getByRole("link", { name: "চূড়ান্ত ফতোয়া পরিচালনা" }).click();
    await page.getByRole("button", { name: "Generate Final Doc (AI)" }).click();
    await expect(page.getByLabel("শিরোনাম")).toHaveValue("সফরের চূড়ান্ত ফতোয়া");
    await page.getByRole("button", { name: "ইফতা স্বাক্ষরের জন্য জমা দিন" }).click();
    await expect(page.getByText("প্রয়োজনীয় অনুমোদনের অপেক্ষায়।")).toBeVisible();
    const publicPath = "/f/" + discussionUrl.split("/").at(-1)!;
    const reviewerContext = await browser.newContext({ baseURL: "http://127.0.0.1:3217", viewport: { width: 375, height: 812 } });
    try {
      const reviewer = await reviewerContext.newPage();
      expect((await reviewer.goto(publicPath))?.status()).toBe(404);
      await logIn(reviewer, "01912345678", "123456");
      await changePin(reviewer, "123456", "654321");
      await reviewer.goto(discussionUrl);
      await reviewer.getByRole("link", { name: "চূড়ান্ত ফতোয়ায় স্বাক্ষর" }).click();
      await reviewer.getByLabel("আপত্তির কারণ").fill("সিদ্ধান্ত পুনরায় দেখুন");
      await reviewer.getByRole("button", { name: "আপত্তি জানান" }).click();
      await expect(reviewer.getByText(/একটি আপত্তি বহাল/)).toBeVisible();
      await page.reload();
      await expect(page.getByText("প্রকাশ করুন", { exact: true })).toHaveCount(0);
      await page.getByLabel("চূড়ান্ত সিদ্ধান্ত").fill("পরিমার্জিত প্রকাশিত সিদ্ধান্ত");
      await page.getByRole("button", { name: "ইফতা স্বাক্ষরের জন্য জমা দিন" }).click();
      await expect(page.getByText(/একটি আপত্তি বহাল/)).toBeVisible();
      await reviewer.reload();
      await reviewer.getByRole("button", { name: "অনুমোদন দিন" }).click();
      await expect(reviewer.getByText("প্রয়োজনীয় অনুমোদন পাওয়া গেছে।")).toBeVisible();
    } finally { await reviewerContext.close(); }
    await page.reload();
    await page.getByText("প্রকাশ করুন", { exact: true }).click();
    await page.getByRole("button", { name: "প্রকাশ নিশ্চিত করুন" }).click();
    await expect(page.getByRole("link", { name: "চূড়ান্ত ফতোয়া / Final Doc" })).toBeVisible();
    const evidenceDb = createClient({ url: `file:${process.env.TAHQIQ_TEST_DB}` });
    try {
      const { rows } = await evidenceDb.execute("select ai_model, status, source_revision_ids from final_documents");
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ ai_model: "fixture:free", status: "published", source_revision_ids: JSON.stringify([approved.revisionId]) });
    } finally { evidenceDb.close(); }
    const publicContext = await browser.newContext({ baseURL: "http://127.0.0.1:3217", viewport: { width: 375, height: 812 } });
    try {
      const reader = await publicContext.newPage();
      await reader.goto(publicPath + "?v=1");
      await expect(reader.getByRole("heading", { name: "সফরের চূড়ান্ত ফতোয়া" })).toBeVisible();
      await expect(reader.getByText("পরিমার্জিত প্রকাশিত সিদ্ধান্ত", { exact: true })).toBeVisible();
      await expect(reader.locator('meta[property="og:title"]')).toHaveAttribute("content", "সফরের চূড়ান্ত ফতোয়া");
      await reader.emulateMedia({ media: "print" });
      await expect(reader.getByRole("button", { name: "প্রিন্ট / PDF" })).toBeHidden();
    } finally { await publicContext.close(); }

    await page.reload();
    await adminPaper.getByText("আগের অনুমোদিত সংস্করণের সিদ্ধান্ত", { exact: true }).click();
    await adminPaper.getByRole("button", { name: "সিদ্ধান্ত প্রত্যাহার", exact: true }).click();
    await reviewDialog.getByLabel("সিদ্ধান্তের কারণ").fill("দলিল পুনরায় যাচাই করুন।");
    await reviewDialog.getByRole("button", { name: "সিদ্ধান্ত নিশ্চিত করুন" }).click();
    await expect(adminPaper.getByText("আগের অনুমোদিত সংস্করণ বহাল আছে।")).toHaveCount(0);
    await expect(page.getByText(/নতুন অনুমোদিত তথ্য/)).toBeVisible();
    expect((await page.request.get(publicPath)).status()).toBe(200);
    await adminPaper.getByRole("button", { name: "অনুমোদন", exact: true }).click();
    await reviewDialog.getByRole("button", { name: "সিদ্ধান্ত নিশ্চিত করুন" }).click();
    await expect(adminPaper.getByText(/ইফতা অনুমোদিত · Super Admin/)).toBeVisible();
    await page.getByRole("link", { name: "চূড়ান্ত ফতোয়া পরিচালনা" }).click();
    await page.getByRole("button", { name: "Generate Final Doc (AI)" }).click();
    await expect(page.getByLabel("অনুমোদিত দলিল")).toHaveValue(/সংশোধিত দলিল/);
    await expect(page.getByText(/সংস্করণ 2 · নিজে সম্পাদনা করুন/)).toBeVisible();
    expect((await page.request.get(publicPath + "?v=2")).status()).toBe(404);
    expect(await (await page.request.get(publicPath)).text()).toContain("পরিমার্জিত প্রকাশিত সিদ্ধান্ত");
    await member.goto(discussionUrl);
    await member.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    const profile = mkdtempSync(".data/pwa-chrome-");
    try {
      const installContext = await chromium.launchPersistentContext(profile, {
        channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
        baseURL: "http://127.0.0.1:3217",
      });
      try {
        const installPage = installContext.pages()[0];
        await installPage.goto("/login");
        await installPage.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
        const cdp = await installContext.newCDPSession(installPage);
        const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
        expect(installabilityErrors).toEqual([]);
        await cdp.detach();
      } finally { await installContext.close(); }
    } finally { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
    await member.reload();
    await context.setOffline(true);
    try {
      await member.reload();
      await expect(member.getByText("অফলাইনে সংরক্ষিত আলোচনা")).toBeVisible();
      await expect(member.getByRole("heading", { name: "সফরে নামাজ" })).toBeVisible();
      await context.clearCookies({ name: "tq_offline" });
      await member.reload();
      await expect(member.getByRole("heading", { name: "ইন্টারনেট সংযোগ নেই" })).toBeVisible();
    } finally {
      await context.setOffline(false);
    }

    await page.goto("/admin/users");
    await card.getByRole("button", { name: "নিষ্ক্রিয় করুন" }).click();
    await expect(card.getByText("নিষ্ক্রিয়", { exact: true })).toBeVisible();
    await member.goto("/");
    await expect(member).toHaveURL("/login");
  } finally {
    await context.close();
  }
});
