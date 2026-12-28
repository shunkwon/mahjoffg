// Mahjoffg favicon — "Pixel Sky Window" (8x8 mosaic clipped to a rounded rectangle).
//   node concepts/sky-window/make-favicon.mjs
// writes out/ and verifies every generated file against the 8x8 grid and corner geometry.
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SKY, WHITE, rrect, png, unpng } from '../ribbon-m/lib.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const OUT = HERE + 'out/';
const TAG = 'mahjoffg-sky-window-20261228b';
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
// Matches the repo's canonical chip corner radius (RX = 7 in 32-unit space = 21.875%)
const RADIUS_RATIO = 7 / 32;
const SVG_RX = +(N * RADIUS_RATIO).toFixed(4); // 1.75 in viewBox 0..8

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

function renderRoundedIcon(size, cell, { opaqueBg = null, ss = 16 } = {}) {
  const art = N * cell;
  if (art > size || (size - art) % 2 !== 0) {
    throw new Error(`cannot centre ${N}×${cell} inside ${size}`);
  }
  const margin = (size - art) / 2;
  const radius = art * RADIUS_RATIO;
  const hit = rrect(margin, margin, margin + art, margin + art, radius);
  const data = new Uint8ClampedArray(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      const inBox = x >= margin && x < margin + art && y >= margin && y < margin + art;
      if (!inBox) {
        if (opaqueBg) {
          data[o] = opaqueBg[0]; data[o + 1] = opaqueBg[1]; data[o + 2] = opaqueBg[2]; data[o + 3] = 255;
        }
        continue;
      }

      const rgb = PALETTE[GRID[((y - margin) / cell) | 0][((x - margin) / cell) | 0]];

      // Fast path: pixel lies strictly outside the four radius×radius corner boxes → 100% covered
      const lx = x - margin, ly = y - margin;
      const inCorner =
        (lx < radius || lx + 1 > art - radius) &&
        (ly < radius || ly + 1 > art - radius);

      let cov = 1;
      if (inCorner) {
        let inside = 0;
        for (let j = 0; j < ss; j++) {
          const sy = y + (j + 0.5) / ss;
          for (let i = 0; i < ss; i++) {
            if (hit(x + (i + 0.5) / ss, sy)) inside++;
          }
        }
        cov = inside / (ss * ss);
      }

      if (opaqueBg) {
        data[o]     = Math.round(rgb[0] * cov + opaqueBg[0] * (1 - cov));
        data[o + 1] = Math.round(rgb[1] * cov + opaqueBg[1] * (1 - cov));
        data[o + 2] = Math.round(rgb[2] * cov + opaqueBg[2] * (1 - cov));
        data[o + 3] = 255;
      } else {
        const a = Math.round(cov * 255);
        if (a > 0) {
          data[o] = rgb[0]; data[o + 1] = rgb[1]; data[o + 2] = rgb[2]; data[o + 3] = a;
        }
      }
    }
  }
  return { img: { w: size, h: size, data }, margin, art, radius };
}

function buildSvg() {
  const rects = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      rects.push(`    <rect x="${c}" y="${r}" width="1" height="1" fill="${HEX[GRID[r][c]]}"/>`);
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" role="img" aria-label="Mahjoffg">\n` +
    `  <defs>\n` +
    `    <clipPath id="r"><rect width="${N}" height="${N}" rx="${SVG_RX}" ry="${SVG_RX}"/></clipPath>\n` +
    `  </defs>\n` +
    `  <g clip-path="url(#r)" shape-rendering="crispEdges">\n` +
    rects.join('\n') +
    `\n  </g>\n` +
    `</svg>\n`
  );
}

// Target sizes:
// - Browser favicons & "any" PWA icons: transparent ground with crisp 8x8 mosaic inside a 21.875% rounded rect.
// - apple-180 & maskable icons: opaque #ffffff ground with concentric rounded-rect sky window inside safe zone.
const SPECS = [
  { suffix: '16',           size: 16,  cell: 2,  opaqueBg: null,  maskable: false },
  { suffix: '32',           size: 32,  cell: 4,  opaqueBg: null,  maskable: false },
  { suffix: 'apple-180',    size: 180, cell: 18, opaqueBg: WHITE, maskable: false },
  { suffix: '192',          size: 192, cell: 24, opaqueBg: null,  maskable: false },
  { suffix: '512',          size: 512, cell: 64, opaqueBg: null,  maskable: false },
  { suffix: 'maskable-192', size: 192, cell: 13, opaqueBg: WHITE, maskable: true  },
  { suffix: 'maskable-512', size: 512, cell: 36, opaqueBg: WHITE, maskable: true  },
];

const svgText = buildSvg();
writeFileSync(`${OUT}${TAG}.svg`, svgText);

let checks = 0;
const assert = (cond, msg) => {
  checks++;
  if (!cond) throw new Error('CHECK FAILED: ' + msg);
};

assert(svgText.match(/<rect /g)?.length === N * N + 1, 'svg has clipPath rect + 64 pixel rects');
assert(svgText.includes(`rx="${SVG_RX}"`), `svg clipPath uses rx="${SVG_RX}"`);

for (const spec of SPECS) {
  const { img, margin, art, radius } = renderRoundedIcon(spec.size, spec.cell, { opaqueBg: spec.opaqueBg });
  const file = `${OUT}${TAG}-${spec.suffix}.png`;
  const bytes = png(img, { opaque: !!spec.opaqueBg });
  writeFileSync(file, bytes);

  const back = unpng(readFileSync(file));
  assert(back.w === spec.size && back.h === spec.size, `${spec.suffix}: exact ${spec.size}×${spec.size}`);

  if (spec.maskable) {
    const cornerR = Math.hypot(art / 2, art / 2);
    assert(cornerR <= spec.size * 0.40, `${spec.suffix}: bounds inside 80% safe circle`);
  }

  // Verify the four outer corners are clipped cleanly (transparent on non-opaque, pure white on opaque)
  const corners = [
    [margin, margin],
    [margin + art - 1, margin],
    [margin, margin + art - 1],
    [margin + art - 1, margin + art - 1],
  ];
  for (const [cx, cy] of corners) {
    const o = (cy * spec.size + cx) * 4;
    if (spec.opaqueBg) {
      assert(
        back.data[o] === 255 && back.data[o + 1] === 255 && back.data[o + 2] === 255 && back.data[o + 3] === 255,
        `${spec.suffix}: clipped corner (${cx},${cy}) is ground white`
      );
    } else {
      assert(back.data[o + 3] === 0, `${spec.suffix}: clipped corner (${cx},${cy}) is transparent`);
    }
  }

  // Verify every interior non-corner pixel matches the exact 8x8 grid RGB with full opacity
  let mismatches = 0;
  for (let y = margin; y < margin + art; y++) {
    for (let x = margin; x < margin + art; x++) {
      const lx = x - margin, ly = y - margin;
      if ((lx < radius || lx + 1 > art - radius) && (ly < radius || ly + 1 > art - radius)) continue;
      const o = (y * spec.size + x) * 4;
      const want = PALETTE[GRID[(ly / spec.cell) | 0][(lx / spec.cell) | 0]];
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
  assert(mismatches === 0, `${spec.suffix}: interior pixel-exact readback (${mismatches} mismatches)`);
  console.log(`  ok  ${TAG}-${spec.suffix}.png  (${spec.size}×${spec.size}, cell=${spec.cell}px, rx=${radius.toFixed(1)}px, ${bytes.length} B)`);
}

console.log(`  ok  ${TAG}.svg  (${Buffer.byteLength(svgText)} B)`);
console.log(`\nAll ${checks} icon checks passed.`);
