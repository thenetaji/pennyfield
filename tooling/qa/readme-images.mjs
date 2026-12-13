// Builds the README images: each screenshot in an iPhone 14 Pro frame from devices.css (MIT), one per feature,
// and a hero with four. Shoot the screens at the frame's screen size, under its status bar:
//   SHOTS_VIEWPORT=390x776 SHOTS_SCHEMES=dark SHOTS_OUT=.shots-readme \
//     SHOTS_ONLY=home,activity,insights-analyzer,budgets,invest-page,add-filled pnpm screenshots --app finance
//   node tooling/qa/readme-images.mjs apps/finance/.shots-readme docs/images
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const [shotsDir, outDir] = process.argv.slice(2);
if (!shotsDir || !outDir) throw new Error("usage: readme-images.mjs <shotsDir> <outDir>");

const DEVICES_CSS = "https://unpkg.com/devices.css@0.2.0/dist/devices.min.css";
const FEATURES = {
  home: "home-dark.png",
  add: "add-filled-dark.png",
  activity: "activity-dark.png",
  insights: "insights-analyzer-dark.png",
  budgets: "budgets-dark.png",
  investments: "invest-page-dark.png",
};
const HERO = ["home", "add", "activity", "insights"];

const response = await fetch(DEVICES_CSS);
if (!response.ok) throw new Error(`devices.css: HTTP ${response.status}`);
const deviceCss = await response.text();

const src = (name) => `data:image/png;base64,${readFileSync(join(shotsDir, FEATURES[name])).toString("base64")}`;

const statusIcons = `
  <svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
  <svg width="16" height="12" viewBox="0 0 16 12"><path d="M8 2.6c2.3 0 4.4.9 6 2.4l1.2-1.3A10.4 10.4 0 0 0 8 .8 10.4 10.4 0 0 0 .8 3.7L2 5a8.6 8.6 0 0 1 6-2.4Zm0 3.6c1.3 0 2.5.5 3.4 1.3l1.2-1.3A6.8 6.8 0 0 0 8 4.4c-1.8 0-3.4.7-4.6 1.8l1.2 1.3c.9-.8 2.1-1.3 3.4-1.3Zm0 3.6c-.6 0-1.1.2-1.5.6L8 12l1.5-1.6c-.4-.4-.9-.6-1.5-.6Z"/></svg>
  <svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2"/><path d="M25 4.5v4c.8-.3 1.3-1.1 1.3-2s-.5-1.7-1.3-2Z" opacity=".4"/></svg>`;

const phone = (name) => `
  <div class="device device-iphone-14-pro device-black">
    <div class="device-frame">
      <div class="device-screen screen">
        <div class="status"><span>9:41</span><span class="icons">${statusIcons}</span></div>
        <img src="${src(name)}" />
      </div>
    </div>
    <div class="device-stripe"></div><div class="device-header"></div><div class="device-sensors"></div>
    <div class="device-btns"></div><div class="device-power"></div>
  </div>`;

const css = `
  ${deviceCss}
  * { box-sizing: border-box; }
  body { margin: 0; background: transparent; }
  .device { filter: drop-shadow(0 28px 48px rgba(0, 0, 0, 0.35)); }
  .screen { display: flex; flex-direction: column; overflow: hidden; background: #000; }
  .status { height: 54px; flex: none; display: flex; align-items: center; justify-content: space-between;
            padding: 4px 30px 0 46px; color: #fff; fill: #fff;
            font: 600 17px -apple-system, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif; }
  .status .icons { display: flex; align-items: center; gap: 6px; }
  .screen img { width: 390px; height: 776px; display: block; }
  .single { display: inline-block; padding: 36px 40px 64px; }
  .single .device { zoom: 0.72; }
  .hero { width: 1600px; height: 900px; border-radius: 32px; display: flex; align-items: center; justify-content: center;
          gap: 64px; background: radial-gradient(120% 90% at 50% 0%, #23262e 0%, #0b0c0f 55%, #000 100%); }
  .hero .device { zoom: 0.68; }
  .hero .device:nth-child(even) { margin-top: 56px; }
`;

// The status bar takes the colour at the top of each screenshot, so it runs into the app's own header.
const tintStatusBars = () =>
  Promise.all(
    [...document.querySelectorAll(".screen")].map(async (screen) => {
      const img = screen.querySelector("img");
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = 4;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const [r, g, b] = ctx.getImageData(Math.floor(img.naturalWidth / 2), 1, 1, 1).data;
      screen.querySelector(".status").style.background = `rgb(${r}, ${g}, ${b})`;
    }),
  );

async function render(page, html, selector, path) {
  await page.setContent(`<style>${css}</style>${html}`, { waitUntil: "load" });
  await page.evaluate(tintStatusBars);
  await page.locator(selector).screenshot({ path, omitBackground: true });
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1600, height: 900 } });
  for (const name of Object.keys(FEATURES)) {
    await render(page, `<div class="single">${phone(name)}</div>`, ".single", join(outDir, `${name}.png`));
  }
  // 1.5× keeps the hero sharp on a README without a multi-megabyte file.
  const wide = await browser.newPage({ deviceScaleFactor: 1.5, viewport: { width: 1600, height: 900 } });
  await render(wide, `<div class="hero">${HERO.map(phone).join("")}</div>`, ".hero", join(outDir, "hero.png"));
} finally {
  await browser.close();
}
console.log(`wrote ${Object.keys(FEATURES).length + 1} images to ${outDir}`);
