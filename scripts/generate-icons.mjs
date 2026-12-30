// Generates the PWA icon set from an original vector emblem.
// Run with: npm run icons
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const iconsDir = path.join(root, 'public', 'icons');
await mkdir(iconsDir, { recursive: true });

const plane = `
  <path d="M256 78
    C266 78 272 98 274 126
    L280 214
    L408 282
    L408 310
    L280 274
    L276 356
    L328 394
    L328 414
    L256 398
    L184 414
    L184 394
    L236 356
    L232 274
    L104 310
    L104 282
    L232 214
    L238 126
    C240 98 246 78 256 78 Z" />
`;

/** @param {{maskable?: boolean}} options */
function emblemSvg({ maskable = false } = {}) {
  const scale = maskable ? 0.82 : 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0c2a40"/>
      <stop offset="0.55" stop-color="#071521"/>
      <stop offset="1" stop-color="#040b13"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.28" r="0.7">
      <stop offset="0" stop-color="#1ea7ff" stop-opacity="0.38"/>
      <stop offset="1" stop-color="#1ea7ff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#56d5ff"/>
      <stop offset="0.55" stop-color="#1684ff"/>
      <stop offset="1" stop-color="#0b47b8"/>
    </linearGradient>
    <linearGradient id="ground" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ffad4d"/>
      <stop offset="0.55" stop-color="#e57420"/>
      <stop offset="1" stop-color="#a5440e"/>
    </linearGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#c9f2ff" stop-opacity="0.95"/>
      <stop offset="0.5" stop-color="#5eb8ff" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#ffb461" stop-opacity="0.85"/>
    </linearGradient>
    <clipPath id="disc"><circle cx="256" cy="256" r="164"/></clipPath>
    <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#000814" flood-opacity="0.55"/>
    </filter>
  </defs>
  <rect width="512" height="512" rx="${maskable ? 0 : 112}" fill="url(#bg)"/>
  <rect width="512" height="512" rx="${maskable ? 0 : 112}" fill="url(#glow)"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <circle cx="256" cy="256" r="190" fill="#071521" opacity="0.65" filter="url(#shadow)"/>
    <circle cx="256" cy="256" r="188" fill="none" stroke="url(#rim)" stroke-width="4" opacity="0.8"/>
    <g clip-path="url(#disc)">
      <rect x="70" y="70" width="372" height="186" fill="url(#sky)"/>
      <rect x="70" y="256" width="372" height="210" fill="url(#ground)"/>
      <rect x="70" y="247" width="372" height="18" fill="#fff" opacity="0.16"/>
      <g stroke="#ffffff" stroke-opacity="0.28" stroke-width="3" stroke-linecap="round">
        <path d="M112 160 H190"/><path d="M322 160 H400"/>
        <path d="M128 190 H206"/><path d="M306 190 H384"/>
        <path d="M128 356 H206"/><path d="M306 356 H384"/>
        <path d="M112 386 H190"/><path d="M322 386 H400"/>
      </g>
    </g>
    <!-- cyan and amber arcs riding the outer ring -->
    <path d="M118 168 A188 188 0 0 1 218 73" fill="none" stroke="#45c8ff" stroke-width="22" stroke-linecap="round"/>
    <path d="M394 168 A188 188 0 0 0 294 73" fill="none" stroke="#ff9a3d" stroke-width="22" stroke-linecap="round"/>
    <g fill="#ffffff" filter="url(#shadow)">
      ${plane}
    </g>
    <circle cx="256" cy="70" r="9" fill="#071521" stroke="#ffffff" stroke-width="4"/>
  </g>
</svg>`;
}

const svg = emblemSvg();
await writeFile(path.join(root, 'public', 'favicon.svg'), svg);

async function render(svgText, size, file, options = {}) {
  await sharp(Buffer.from(svgText), { density: 384 })
    .resize(size, size)
    .png()
    .toFile(path.join(iconsDir, file));
  console.log(`wrote icons/${file}`);
}

await render(svg, 192, 'icon-192.png');
await render(svg, 512, 'icon-512.png');
await render(emblemSvg({ maskable: true }), 512, 'icon-maskable-512.png');
await render(svg, 180, 'apple-touch-icon.png');
await render(svg, 32, 'favicon-32.png');
