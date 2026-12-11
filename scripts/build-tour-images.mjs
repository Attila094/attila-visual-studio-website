/**
 * Turns a folder of renders into the files a 360° tour loads.
 *
 *   node scripts/build-tour-images.mjs "<source folder>" <public output folder>
 *
 * e.g.
 *   node scripts/build-tour-images.mjs "projects/Rád/RAD - panorama" public/media/architecture/epiteszet/rad-tour
 *
 * Every 2:1 image is taken to be an equirectangular panorama and becomes
 *   <name>.webp        4096×2048 — the largest texture every phone GPU takes
 *   <name>-thumb.webp  384×192   — the variant menu and the loading backdrop
 * Anything else (a plan, an axo) is kept at its own size as <name>.webp.
 *
 * <name> is the source file name, lower-cased, with spaces and underscores
 * turned into hyphens: "RAD_livingroom_1.jpg" → "rad-livingroom-1.webp".
 * The sources are never touched.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const PANO_WIDTH = 4096;
const THUMB_WIDTH = 384;

const [src, out] = process.argv.slice(2);
if (!src || !out) {
  console.error('usage: node scripts/build-tour-images.mjs <source folder> <output folder>');
  process.exit(1);
}
fs.mkdirSync(out, { recursive: true });

const slug = (file) =>
  path
    .parse(file)
    .name.toLowerCase()
    .replace(/[\s_]+/g, '-');

for (const file of fs.readdirSync(src)) {
  if (!/\.(jpe?g|png|tiff?|webp)$/i.test(file)) continue;
  const input = path.join(src, file);
  const { width, height } = await sharp(input).metadata();
  const name = slug(file);

  if (width === height * 2) {
    // Panoramas smaller than 4096 are scaled up to it, so every variant in a
    // group is sampled alike and a crossfade does not show a jump in
    // sharpness. It cannot add detail: render at 4096+ where you can.
    await sharp(input)
      .resize(PANO_WIDTH, PANO_WIDTH / 2, { kernel: 'lanczos3' })
      .webp({ quality: 82, effort: 5 })
      .toFile(path.join(out, `${name}.webp`));
    await sharp(input)
      .resize(THUMB_WIDTH, THUMB_WIDTH / 2)
      .webp({ quality: 70 })
      .toFile(path.join(out, `${name}-thumb.webp`));
    console.log(`pano   ${file} (${width}×${height}) → ${name}.webp, ${name}-thumb.webp`);
  } else {
    await sharp(input).webp({ quality: 90 }).toFile(path.join(out, `${name}.webp`));
    console.log(`image  ${file} (${width}×${height}) → ${name}.webp`);
  }
}
