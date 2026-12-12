import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { chromium, devices } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const fixture = (name) => fs.readFileSync(path.join(root, "test", "fixtures", name));
const artifacts = "/opt/cursor/artifacts";

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".txt": "text/plain; charset=utf-8",
  ".pdf": "application/pdf"
};

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const decoded = decodeURIComponent(url.pathname);
    const file = path.resolve(root, "." + decoded);
    if (file !== root && !file.startsWith(root + path.sep)) {
      res.writeHead(403);
      res.end();
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end("missing");
        return;
      }
      res.writeHead(200, {
        "content-type": types[path.extname(file)] || "application/octet-stream",
        "cache-control": "no-store"
      });
      res.end(data);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, base: "http://127.0.0.1:" + server.address().port });
    });
  });
}

function pngSize(buf) {
  assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

async function predict(page, sex) {
  await page.locator("#dob").fill("2023-03-07");
  await page.locator("#measDate").fill("2026-11-30");
  await page.locator("#ttt").fill(sex === "bull" ? "62" : "75");
  await page.locator(sex === "bull" ? "#btnBull" : "#btnCow").click();
  await page.locator("#predictBtn").click();
  await page.locator("#results").waitFor({ state: "visible" });
  await page.locator("#shareBtn").click();
  await page.locator("#shareModal").waitFor({ state: "visible" });
  await page.waitForFunction(() => {
    const canvas = document.getElementById("shareCanvas");
    return canvas && Number(canvas.dataset.cardHeight) > 0 && canvas.dataset.sex;
  });
}

let server;
let base;
let browser;

test.before(async () => {
  fs.mkdirSync(artifacts, { recursive: true });
  ({ server, base } = await startServer());
  browser = await chromium.launch({
    executablePath: "/usr/local/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });
});

test.after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test("manual fallback builds an untainted PNG and a one-page PDF", async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  await page.goto(base + "/index.html", { waitUntil: "networkidle" });
  await predict(page, "cow");

  assert.equal(await page.locator("#shareNative").isVisible(), false);

  const bare = await page.evaluate(async () => {
    const canvas = document.getElementById("shareCanvas");
    let tainted = false;
    try { canvas.toDataURL("image/png"); } catch (err) { tainted = true; }
    return { tainted, photo: canvas.dataset.photoDrawn, sex: canvas.dataset.sex };
  });
  assert.equal(bare.tainted, false);
  assert.equal(bare.photo, "0");
  assert.equal(bare.sex, "Cow");

  await page.locator("#sharePaste").fill(fixture("outlaw-ally.html").toString("utf8"));
  await page.locator("#shareFillPaste").click();
  await page.waitForFunction(() => document.getElementById("pedSire").value === "AVENGER ECR");
  assert.equal(await page.locator("#shareName").inputValue(), "ECR Outlaw Ally");
  assert.equal(await page.locator("#pedDam").inputValue(), "ECR Sure Outlaw");
  assert.equal(await page.locator("#pedPgs").inputValue(), "COWBOY TUFF CHEX");
  assert.equal(await page.locator("#pedPgd").inputValue(), "ECR HOUSTON TARI");
  assert.equal(await page.locator("#pedMgs").inputValue(), "Desperado ECR");
  assert.equal(await page.locator("#pedMgd").inputValue(), "ECR Phoebe Ann Moses");
  assert.match(await page.locator("#shareMeasurements").inputValue(), /75" TTT · 11\/30\/2026/);
  await page.waitForFunction(() => document.getElementById("shareCanvas").dataset.animalName === "ECR Outlaw Ally");

  await page.locator("#shareName").fill("ECR Outlaw Ally  ");
  await page.waitForFunction(() => document.getElementById("shareCanvas").dataset.animalName === "ECR Outlaw Ally");

  await page.locator("#sharePhoto").setInputFiles(path.join(root, "laura.jpg"));
  await page.waitForFunction(() => document.getElementById("shareCanvas").dataset.photoDrawn === "1");

  const sample = await page.evaluate(() => {
    const canvas = document.getElementById("shareCanvas");
    const rect = JSON.parse(canvas.dataset.photoRect);
    const scale = canvas.width / Number(canvas.dataset.cardWidth);
    const ctx = canvas.getContext("2d");
    const px = ctx.getImageData(
      Math.round((rect.x + rect.w / 2) * scale),
      Math.round((rect.y + rect.h / 2) * scale),
      1,
      1
    ).data;
    const bottom = ctx.getImageData(Math.round(canvas.width / 2), canvas.height - 4, 1, 1).data;
    let tainted = false;
    try { canvas.toDataURL("image/png"); } catch (err) { tainted = true; }
    return {
      tainted,
      photo: Array.from(px),
      bottom: Array.from(bottom),
      mature: canvas.dataset.mature,
      width: canvas.width,
      height: canvas.height
    };
  });
  assert.equal(sample.tainted, false);
  assert.equal(sample.mature, "93.3");
  assert.ok(sample.width >= 2000 && sample.height >= 2400);
  const photoIsCream = sample.photo[0] > 235 && sample.photo[1] > 230 && sample.photo[2] > 210;
  const photoIsNavy = sample.photo[0] < 30 && sample.photo[1] < 50 && sample.photo[2] < 80;
  assert.equal(photoIsCream || photoIsNavy, false, "photo pixel " + sample.photo.join(","));
  assert.ok(Math.abs(sample.bottom[0] - 14) < 8 && Math.abs(sample.bottom[1] - 31) < 8, "footer was clipped");

  const [pngDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#sharePng").click()
  ]);
  const pngPath = path.join(artifacts, "share-card-preview.png");
  await pngDownload.saveAs(pngPath);
  const png = pngSize(fs.readFileSync(pngPath));
  assert.equal(png.width, sample.width);
  assert.equal(png.height, sample.height);
  assert.ok(fs.statSync(pngPath).size > 80000);

  const [pdfDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#sharePdf").click()
  ]);
  const pdfPath = path.join(artifacts, "share-card.pdf");
  await pdfDownload.saveAs(pdfPath);
  const pdf = fs.readFileSync(pdfPath);
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  const pdfHead = pdf.subarray(0, 1200).toString("latin1");
  assert.match(pdfHead, /\/Type \/Page\b/);
  assert.match(pdfHead, /\/Count 1/);
  assert.match(pdfHead, /\/Filter \/FlateDecode/);
  assert.ok(pdf.length > 30000);

  await page.screenshot({ path: path.join(artifacts, "share-panel-desktop.png"), fullPage: false });
  assert.deepEqual(errors, []);
  await page.close();
});

test("a blocked Hired Hand fetch stays usable, and a permitted fetch fills photo and pedigree", async () => {
  const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
  await page.goto(base + "/index.html", { waitUntil: "networkidle" });
  await predict(page, "cow");

  await page.route("https://www.blueduckfarmtx.com/**", (route) => route.abort("failed"));
  await page.locator("#shareUrl").fill("https://www.blueduckfarmtx.com/Default.aspx?AnimalID=161611");
  await page.locator("#shareLoad").click();
  await page.waitForFunction(() => /could not be read|blocked/i.test(document.getElementById("shareStatus").textContent));
  assert.equal(await page.locator("#shareFallback.attention").count(), 1);

  await page.locator("#sharePaste").fill(fixture("pasted-page.txt").toString("utf8"));
  await page.locator("#shareFillPaste").click();
  await page.waitForFunction(() => document.getElementById("pedPgs").value.includes("COWBOY TUFF CHEX"));
  assert.match(await page.locator("#pedPgs").inputValue(), /108\.1/);
  assert.equal(await page.locator("#shareName").inputValue(), "ECR Outlaw Ally");

  await page.unroute("https://www.blueduckfarmtx.com/**");
  await page.route("https://www.blueduckfarmtx.com/**", (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    headers: { "access-control-allow-origin": "*" },
    body: fixture("outlaw-ally.html")
  }));
  await page.route("https://media.hiredhandsoftware.com/**", (route) => route.fulfill({
    status: 200,
    contentType: "image/jpeg",
    headers: { "access-control-allow-origin": "*" },
    body: fs.readFileSync(path.join(root, "laura.jpg"))
  }));
  await page.locator("#shareLoad").click();
  await page.waitForFunction(() => document.getElementById("shareCanvas").dataset.photoDrawn === "1");
  assert.match(await page.locator("#shareStatus").textContent(), /Loaded ECR Outlaw Ally/);
  assert.equal(await page.locator("#pedDam").inputValue(), "ECR Sure Outlaw");

  const bullPage = page;
  await bullPage.locator("#shareClose").click();
  await bullPage.locator("#btnBull").click();
  await bullPage.locator("#ttt").fill("62");
  await bullPage.locator("#predictBtn").click();
  await bullPage.locator("#shareBtn").click();
  await bullPage.waitForFunction(() => document.getElementById("shareCanvas").dataset.sex === "Bull");
  const mature = await bullPage.locator("#matureValue").innerText();
  const cardMature = await bullPage.locator("#shareCanvas").getAttribute("data-mature");
  assert.match(mature, new RegExp(cardMature));
  await page.close();
});

test("mobile layout keeps the actions on screen and native share sends the PNG", async () => {
  const context = await browser.newContext({
    ...devices["iPhone 13"],
    acceptDownloads: true
  });
  await context.addInitScript(() => {
    const share = async (data) => {
      const file = data.files && data.files[0];
      window.__shared = {
        type: file && file.type,
        name: file && file.name,
        text: data.text || ""
      };
    };
    const canShare = (data) => !!(data && data.files && data.files.length);
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: canShare });
  });
  const page = await context.newPage();
  await page.goto(base + "/index.html", { waitUntil: "networkidle" });
  await predict(page, "cow");
  await page.locator("#sharePaste").fill(fixture("pasted-page.txt").toString("utf8"));
  await page.locator("#shareFillPaste").click();
  await page.waitForFunction(() => document.getElementById("shareCanvas").dataset.animalName === "ECR Outlaw Ally");

  await page.evaluate(() => { document.getElementById("shareModal").scrollTop = 0; });
  const box = await page.locator("#sharePng").boundingBox();
  assert.ok(box && box.height >= 44);
  const overflow = await page.evaluate(() => {
    const panel = document.querySelector(".share-panel");
    const img = document.getElementById("sharePhotoThumb");
    const hint = document.getElementById("sharePhotoHint");
    const zone = document.getElementById("shareDrop").getBoundingClientRect();
    const hintBox = hint.getBoundingClientRect();
    return {
      overflow: panel.scrollWidth > panel.clientWidth + 2,
      imgDisplay: getComputedStyle(img).display,
      hintCovers: hintBox.width > zone.width * 0.7
    };
  });
  assert.equal(overflow.overflow, false);
  assert.equal(overflow.imgDisplay, "none");
  assert.equal(overflow.hintCovers, true);
  await page.screenshot({ path: path.join(artifacts, "share-panel-mobile.png") });

  await page.locator("#shareNative").click();
  await page.waitForFunction(() => window.__shared && window.__shared.type === "image/png");
  const shared = await page.evaluate(() => window.__shared);
  assert.match(shared.name, /\.png$/);
  assert.match(shared.text, /ECR Outlaw Ally/);
  assert.match(shared.text, /93\.3/);
  await context.close();
});
