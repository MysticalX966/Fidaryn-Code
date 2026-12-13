// @effect-diagnostics nodeBuiltinImport:off - One-shot build script reading and writing generated icon assets.
import * as NodeFSP from "node:fs/promises";
import sharp from "sharp";
import { resolveWebIconOverrides, type WebAssetBrand } from "./lib/brand-assets.ts";
import { encodePngIco, WINDOWS_ICON_SIZES } from "./lib/icon-export.ts";

// Run from the repository root with: node scripts/export-fidaryn-icons.ts [--check]
const check = process.argv.includes("--check");

async function saveIcon(path: string, bytes: Buffer) {
  if (check) {
    const current = await NodeFSP.readFile(path);
    if (!bytes.equals(current))
      throw new Error(`Regenerate ${path} with node scripts/export-fidaryn-icons.ts`);
    return;
  }
  await NodeFSP.writeFile(path, bytes);
}
const variants = [
  {
    directory: "dev",
    prefix: "blueprint",
    webPrefix: "blueprint",
    brand: "development",
    background: "#1a2233",
  },
  {
    directory: "nightly",
    prefix: "nightly",
    webPrefix: "nightly",
    brand: "nightly",
    background: "#0b0f17",
  },
  {
    directory: "prod",
    prefix: "black",
    webPrefix: "fidaryn-black",
    brand: "production",
    background: "#121826",
  },
] as const satisfies ReadonlyArray<{
  directory: string;
  prefix: string;
  webPrefix: string;
  brand: WebAssetBrand;
  background: string;
}>;

for (const variant of variants) {
  const root = "assets/" + variant.directory;
  const symbol = await NodeFSP.readFile(root + "/app-icon.icon/Assets/text.svg", "utf8");
  const svg = symbol.replace(">", `><rect width="64" height="64" fill="${variant.background}"/>`);
  const raster = (size: number) =>
    sharp(Buffer.from(svg), { density: 1200 }).resize(size, size).png().toBuffer();
  const desktop = await raster(1024);
  for (const target of ["ios", "macos", "universal"]) {
    await saveIcon(`${root}/${variant.prefix}-${target}-1024.png`, desktop);
  }
  for (const [fileName, size] of [
    ["web-favicon-16x16", 16],
    ["web-favicon-32x32", 32],
    ["web-apple-touch-180", 180],
    ["web-icon-192x192", 192],
    ["web-icon-512x512", 512],
  ] as const) {
    await saveIcon(`${root}/${variant.webPrefix}-${fileName}.png`, await raster(size));
  }
  for (const [fileName, sizes] of [
    ["web-favicon", [16, 32, 48]],
    ["windows", WINDOWS_ICON_SIZES],
  ] as const) {
    const images = await Promise.all(
      sizes.map(async (size) => ({ size, contents: await raster(size) })),
    );
    await saveIcon(`${root}/${variant.webPrefix}-${fileName}.ico`, encodePngIco(images));
  }
}

for (const { sourceRelativePath, targetRelativePath } of resolveWebIconOverrides(
  "production",
  "apps/web/public",
)) {
  await saveIcon(targetRelativePath, await NodeFSP.readFile(sourceRelativePath));
}
