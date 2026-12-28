// Mahjoffg favicon — "Pixel Sky Window" (8x8 mosaic echoing the WebGL sky field).
//   node concepts/sky-window/make-favicon.mjs
// writes out/ and verifies every pixel of every generated file against the grid.
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SKY, WHITE, canvas, fill, png, unpng } from '../ribbon-m/lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const OUT = HERE + 'out/';
const TAG = 'mahjoffg-sky-window-20261228a';
mkdirSync(OUT, { recursive: true });

// 6-step sky ramp anchored to the homepage WebGL shader (SKY_DEEP = #49A5E8, GROUND = #FFFFFF)
const PALETTE = {
  0: WHITE,              // #ffffff cloud white
  1: [0xE0, 0xF1, 0xFC], // #e0f1fc cloud mist edge
  2: [0xA6, 0xD7, 0xF8], // #a6d7f8 light sky / cloud halo
  3: [0x6E, 0xBB, 0xF0], // #6ebbf0 mid sky
  4: SKY,                // #49a5e8 homepage SKY_DEEP
  5: [0x32, 0x90, 0xDC], // #3290dc deep zenith sky
};
const HEX = Object.fromEntries(
  Object.entries(PALETTE).map(([k, [r, g, b]]) => [
    k,
    '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join(''),
  ])
);

const N = 8;
const GRID = [
  [4, 5, 5, 5, 4, 4, 3, 2],
  [5, 5, 4, 4, 3, 2, 1, 2],
  [4, 4, 3, 4, 3, 1, 0, 1],
  [4, 3, 2, 3, 4, 3, 2, 3],
  [3, 2, 0, 1, 3, 4, 4, 4],
  [2, 0, 0, 0, 1, 3, 4, 5],
  [1, 0, 0, 0, 0, 2, 3, 4],
  [3, 2, 1, 1, 2, 3, 4, 4],
];

function renderIcon(size, cell) {
  const art = N * cell;
  if (art > size || (size - art) % 2 !== 0) {
    throw new Error(`cannot centre ${N}×${cell} inside ${size}`);
  }
  const margin = (size - art) / 2;
  const img = canvas(size, size, WHITE);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      fill(img, margin + c * cell, margin + r * cell, cell, cell, PALETTE[GRID[r][c]]);
    }
  }
  return { img, margin, art };
}

function buildSvg() {
  const rects = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      rects.push(`  <rect x="${c}" y="${r}" width="1" height="1" fill="${HEX[GRID[r][c]]}"/>`);
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" ` +
    `shape-rendering="crispEdges" role="img" aria-label="Mahjoffg">\n` +
    rects.join('\n') +
    '\n</svg>\n'
  );
}

// Target sizes: exact integer cells everywhere (zero fractional anti-aliasing).
// Maskable icons fit all four corners strictly inside the W3C 80%-diameter safe circle (r <= 0.40 * size).
const SPECS = [
  { suffix: '16',           size: 16,  cell: 2,  maskable: false },
  { suffix: '32',           size: 32,  cell: 4,  maskable: false },
  { suffix: 'apple-180',    size: 180, cell: 18, maskable: false }, // 144px art + 18px white frame
  { suffix: '192',          size: 192, cell: 24, maskable: false },
  { suffix: '512',          size: 512, cell: 64, maskable: false },
  { suffix: 'maskable-192', size: 192, cell: 13, maskable: true  }, // 104px art, corner r=73.54 <= 76.8
  { suffix: 'maskable-512', size: 512, cell: 36, maskable: true  }, // 288px art, corner r=203.65 <= 204.8
];

const svgText = buildSvg();
writeFileSync(`${OUT}${TAG}.svg`, svgText);

let checks = 0;
const assert = (cond, msg) => {
  checks++;
  if (!cond) throw new Error('CHECK FAILED: ' + msg);
};

assert(svgText.match(/<rect /g)?.length === N * N, 'svg has all 64 crisp rects');

for (const spec of SPECS) {
  const { img, margin, art } = renderIcon(spec.size, spec.cell);
  const file = `${OUT}${TAG}-${spec.suffix}.png`;
  const bytes = png(img, { opaque: true });
  writeFileSync(file, bytes);

  // Read back and verify every single pixel
  const back = unpng(readFileSync(file));
  assert(back.w === spec.size && back.h === spec.size, `${spec.suffix}: exact ${spec.size}×${spec.size}`);

  if (spec.maskable) {
    const cornerR = Math.hypot(art / 2, art / 2);
    assert(cornerR <= spec.size * 0.40, `${spec.suffix}: corners (${cornerR.toFixed(2)}px) inside 80% safe circle (${(spec.size * 0.40).toFixed(2)}px)`);
  }

  let mismatches = 0;
  for (let y = 0; y < spec.size; y++) {
    for (let x = 0; x < spec.size; x++) {
      const o = (y * spec.size + x) * 4;
      const inArt = x >= margin && x < margin + art && y >= margin && y < margin + art;
      const want = inArt
        ? PALETTE[GRID[((y - margin) / spec.cell) | 0][((x - margin) / spec.cell) | 0]]
        : WHITE;
      if (
        back.data[o] !== want[0] ||
        back.data[o + 1] !== want[1] ||
        back.data[o + 2] !== want[2] ||
        back.data[o + 3] !== 255
      ) {
        mismatches++;
      }
    }
  }
  assert(mismatches === 0, `${spec.suffix}: pixel-exact readback (${mismatches} mismatches)`);
  console.log(`  ok  ${TAG}-${spec.suffix}.png  (${spec.size}×${spec.size}, cell=${spec.cell}px, margin=${margin}px, ${bytes.length} B)`);
}

console.log(`  ok  ${TAG}.svg  (${Buffer.byteLength(svgText)} B)`);
console.log(`\nAll ${checks} icon checks passed.`);
