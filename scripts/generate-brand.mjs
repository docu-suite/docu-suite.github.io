import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const asset = (variant, size) => `brand/docu-${variant}${size ? `-${size}.png` : '.svg'}`;
const magick = (...args) => execFileSync('magick', args, { cwd: publicDir, stdio: 'inherit' });

// Restore the avatar's original margins around the tightly framed page mark.
const mark = readFileSync(join(publicDir, asset('transparent')), 'utf8').trim();
const avatar = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1254 1254" role="img" aria-label="docu">
  <rect width="1254" height="1254" fill="#1d2421"/>
  <g transform="translate(198 193)">
${mark}
  </g>
</svg>\n`;
writeFileSync(join(publicDir, asset('dark-green')), avatar);

// Downsample one full-size render so the fine outlines stay antialiased at favicon sizes.
for (const variant of ['transparent', 'dark-green']) {
  const png = variant === 'transparent' ? 'PNG32' : 'PNG24';
  const filter = variant === 'transparent' ? 'Triangle' : 'Lanczos';
  const master = asset(variant, 1024);
  magick('-background', 'none', '-density', '192', asset(variant), '-resize', '1024x1024', '-strip', `${png}:${master}`);
  for (const size of [16, 32, 48, 64, 128, 180, 192, 256, 512]) {
    magick(master, '-filter', filter, '-resize', `${size}x${size}`, '-strip', `${png}:${asset(variant, size)}`);
  }
}
magick(...[16, 32, 48].map(size => asset('dark-green', size)), '-strip', 'favicon.ico');

// Preserve the site's original favicon URL for existing bookmarks.
copyFileSync(join(publicDir, asset('dark-green', 128)), join(publicDir, 'favicon.png'));
