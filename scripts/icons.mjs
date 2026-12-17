// Erzeugt src/icons.ts aus lucide-static (ISC-Lizenz). Aufruf: node scripts/icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const names = ['house','chart-column','history','settings','chevron-right','check','info','moon','hourglass','plus','volume-2','volume-x','sun','lock-keyhole','hand-heart','arrow-left','x','zap','waves','calendar-x','users','drama','battery-low','heart-pulse','ear','sparkles','download','upload','trash-2','shield-check','file-text','bell-off','smartphone','at-sign','cloud-fog','shuffle','hand','trending-up','trending-down','arrow-right','activity','heart','book-open','chart-spline','chevron-down'];
const out = {};
for (const n of names) {
  const s = readFileSync(new URL(`../node_modules/lucide-static/icons/${n}.svg`, import.meta.url), 'utf8');
  out[n] = s.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s+/g, ' ').trim();
}
writeFileSync(new URL('../src/icons.ts', import.meta.url), '// Generiert von scripts/icons.mjs – Lucide Icons (ISC-Lizenz)\nexport const ICO: Record<string, string> = ' + JSON.stringify(out, null, 1) + ';\n');
console.log('ok', names.length);
