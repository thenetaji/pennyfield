// Renders the logo SVGs from mark.mjs to the PNGs in assets/images with headless Chromium. Run from the repo root:
//   node apps/finance/assets/logo/render.mjs
// Opaque outputs are flattened (no alpha channel): App Store Connect rejects an iOS icon with alpha.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { PNG } from "pngjs";

import {
  androidBackground,
  androidForeground,
  androidMonochrome,
  appIcon,
  appIconDark,
  appIconTinted,
  favicon,
  MARKS,
} from "./mark.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const images = join(here, "..", "images");

const [main, ...alternates] = MARKS;
const outputs = [
  { name: "icon", svg: appIcon(main), size: 1024, opaque: true },
  { name: "icon-dark", svg: appIconDark(main), size: 1024 },
  { name: "icon-tinted", svg: appIconTinted(main), size: 1024, opaque: true },
  { name: "android-icon-foreground", svg: androidForeground(main), size: 1024 },
  { name: "android-icon-monochrome", svg: androidMonochrome(main), size: 1024 },
  { name: "android-icon-background", svg: androidBackground(), size: 1024, opaque: true },
  { name: "favicon", svg: favicon(main), size: 196, opaque: true },
  // Alternate icons for expo-alternate-app-icons, plus a small preview of every icon for the Settings picker.
  ...alternates.flatMap((m) => [
    { name: `app-icons/${m.id}`, svg: appIcon(m), size: 1024, opaque: true },
    { name: `app-icons/${m.id}-dark`, svg: appIconDark(m), size: 1024 },
    { name: `app-icons/${m.id}-tinted`, svg: appIconTinted(m), size: 1024, opaque: true },
    { name: `app-icons/${m.id}-android`, svg: androidForeground(m), size: 1024 },
  ]),
  ...MARKS.map((m) => ({ name: `app-icons/preview-${m.id}`, svg: appIcon(m), size: 180, opaque: true })),
];

/** Drops the alpha channel over black: Chromium screenshots are always RGBA. */
function flatten(file) {
  const png = PNG.sync.read(readFileSync(file));
  const { data } = png;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    data[i] = Math.round(data[i] * a);
    data[i + 1] = Math.round(data[i + 1] * a);
    data[i + 2] = Math.round(data[i + 2] * a);
    data[i + 3] = 255;
  }
  writeFileSync(file, PNG.sync.write(png, { colorType: 2 }));
}

// Playwright's own build when it is downloaded; otherwise CHROMIUM_PATH or a preinstalled Chromium.
const executablePath = [
  chromium.executablePath(),
  process.env.CHROMIUM_PATH,
  "/opt/pw-browsers/chromium",
].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage();
  for (const out of outputs) {
    const file = join(images, `${out.name}.png`);
    mkdirSync(dirname(file), { recursive: true });
    if (!out.name.startsWith("app-icons/")) writeFileSync(join(here, `${out.name}.svg`), out.svg);
    await page.setViewportSize({ width: out.size, height: out.size });
    const sized = out.svg.replace(
      'width="1024" height="1024"',
      `width="${out.size}" height="${out.size}"`,
    );
    await page.setContent(
      `<html><body style="margin:0;background:transparent">${sized}</body></html>`,
    );
    await page.screenshot({
      path: file,
      omitBackground: !out.opaque,
      clip: { x: 0, y: 0, width: out.size, height: out.size },
    });
    if (out.opaque) flatten(file);
    console.log(`wrote ${out.name}.svg and ${out.name}.png (${out.size}px)`);
  }
} finally {
  await browser.close();
}
