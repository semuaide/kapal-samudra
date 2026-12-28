import { chromium } from "playwright-core";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const DIST = "/workspace/kapal-samudra/dist";
const OUT_DIR = "/workspace/kapal-samudra/previews";
fs.mkdirSync(OUT_DIR, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  let rel = urlPath.startsWith("/kapal-samudra/") ? urlPath.slice("/kapal-samudra/".length) : urlPath.replace(/^\//, "");
  if (!rel || rel.endsWith("/")) rel += "index.html";
  const fp = path.join(DIST, rel);
  if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
    const ext = path.extname(fp);
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(fp).pipe(res);
  } else {
    res.writeHead(404);
    res.end("Not found");
  }
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const BASE_URL = `http://127.0.0.1:${port}/kapal-samudra/`;

const consoleErrors = [];
const pageErrors = [];

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || undefined,
  args: [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});

try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await page.goto(BASE_URL, { waitUntil: "networkidle", timeout: 20000 });
  await page.waitForTimeout(1400);

  await page.screenshot({ path: path.join(OUT_DIR, "01-title.png") });

  const robotsMeta = await page.locator('meta[name="robots"]').getAttribute("content");
  const robotsResp = await page.request.get(`http://127.0.0.1:${port}/kapal-samudra/robots.txt`);
  const robotsBody = await robotsResp.text();

  await page.locator("[data-start-game]").click();
  await page.waitForTimeout(700);

  await page.evaluate(() => {
    const eng = window.__KAPTEN_ENGINE__;
    if (eng) {
      eng.setJoystick(0.28, -0.85);
      eng.triggerBroadside();
    }
  });
  await page.waitForTimeout(450);
  await page.evaluate(() => {
    const eng = window.__KAPTEN_ENGINE__;
    if (eng) eng.triggerBroadside();
  });
  await page.waitForTimeout(300);

  const layoutCheck = await page.evaluate(() => {
    const rects = {};
    for (const id of ["helm-joystick", "btn-cannon", "btn-surge", "hud-hp-text"]) {
      const el = document.getElementById(id);
      if (el) {
        const r = el.getBoundingClientRect();
        rects[id] = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      }
    }
    return rects;
  });

  await page.screenshot({ path: path.join(OUT_DIR, "02-gameplay.png") });

  await page.evaluate(() => {
    const eng = window.__KAPTEN_ENGINE__;
    if (eng) eng.debugTriggerEnd(true);
  });
  await page.waitForTimeout(700);

  const coverLoaded = await page.evaluate(() => {
    const img = document.querySelector(".reward-cover");
    return Boolean(img && img.complete && img.naturalWidth > 20);
  });

  await page.screenshot({ path: path.join(OUT_DIR, "03-reward.png") });

  await page.locator(".btn-read-mini").click();
  await page.waitForTimeout(300);
  const chapterCount = await page.locator(".ch-tab").count();

  console.log(JSON.stringify({
    consoleErrors,
    pageErrors,
    robotsMeta,
    robotsTxtOk: robotsBody.includes("Disallow: /"),
    layoutCheck,
    coverLoaded,
    chapterCount,
  }, null, 2));
} finally {
  await browser.close();
  server.close();
}
