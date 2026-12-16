// Energie-Verlauf: alle Einträge chronologisch als Linie (SVG, ohne Bibliothek).
import type { CheckIn, Impulse } from './db';
import { esc } from './ui';
import { ICO } from './icons';
import * as St from './stats';

const W = 340, H = 170, L = 26, R = 10, T = 10, B = 40; // Ränder; unten Platz für Achse + Impuls-Striche
const P = { line: '#3b6a72', plan: '#a5633f', grid: '#e0dcd4', ink: '#5c666d', imp: '#69737a', surface: '#fff' };

function domain(p: St.Period): [number, number, { t: number; l: string }[]] {
  const s = St.periodStart(p);
  if (p === 'Heute') {
    const ticks = [6, 9, 12, 15, 18, 21, 24].map(h => ({ t: s + h * 3600000, l: String(h) }));
    return [s + 6 * 3600000, s + 24 * 3600000, ticks];
  }
  if (p === 'Woche') return [s, s + 7 * St.DAY, ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((l, i) => ({ t: s + (i + 0.5) * St.DAY, l }))];
  if (p === 'Monat') {
    const e = new Date(s); e.setMonth(e.getMonth() + 1);
    return [s, e.getTime(), [1, 8, 15, 22, 29].map(d => ({ t: s + (d - 1) * St.DAY, l: d + '.' }))];
  }
  const e = new Date(s); e.setFullYear(e.getFullYear() + 1);
  return [s, e.getTime(), ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'].map((l, i) => { const d = new Date(s); d.setMonth(i); d.setDate(15); return { t: d.getTime(), l }; })];
}

export interface PointInfo { ts: number; e: number; plan: boolean; label: string }
let points: PointInfo[] = [];
export const pointInfo = (i: number) => points[i];

export function energyLine(p: St.Period, cs0: CheckIn[], is: Impulse[]): string {
  const cs = [...cs0].sort((a, b) => a.ts - b.ts);
  let [x0, x1, ticks] = domain(p);
  if (p === 'Heute' && cs.length) x0 = Math.min(x0, St.startOfDay() + Math.floor(new Date(cs[0].ts).getHours()) * 3600000);
  const x = (t: number) => L + (t - x0) / (x1 - x0) * (W - L - R);
  const y = (e: number) => T + (5 - e) / 4 * (H - T - B);
  if (p === 'Heute') {
    points = cs.map(c => ({ ts: c.ts, e: c.energyAfter, plan: St.isPlan(c), label: c.kind === 'energy' ? 'Nur Energie' : c.triggers.join(', ') }));
  } else {
    // Über mehrere Tage: ein Punkt je Tag (Durchschnitt), sonst wird die Linie unlesbar
    const byDay = new Map<number, CheckIn[]>();
    cs.forEach(c => { const k = St.startOfDay(c.ts); byDay.set(k, [...(byDay.get(k) ?? []), c]); });
    points = [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([d, xs]) => ({
      ts: d + St.DAY / 2, e: Math.round(St.avgEnergy(xs) * 10) / 10, plan: xs.some(St.isPlan),
      label: `${xs.length} ${xs.length === 1 ? 'Eintrag' : 'Einträge'}${xs.some(St.isPlan) ? ', mit Planänderung' : ''}`
    }));
  }
  const grid = [1, 3, 5].map(e => `<line x1="${L}" x2="${W - R}" y1="${y(e)}" y2="${y(e)}" stroke="${P.grid}" stroke-width="1"/><text x="${L - 8}" y="${y(e) + 4}" text-anchor="end" font-size="11" fill="${P.ink}">${e}</text>`).join('');
  const axis = ticks.filter(k => k.t >= x0 && k.t <= x1).map(k => `<text x="${x(k.t)}" y="${H - B + 16}" text-anchor="middle" font-size="11" fill="${P.ink}">${k.l}</text>`).join('');
  const path = points.length > 1 ? `<path d="${points.map((q, i) => `${i ? 'L' : 'M'}${x(q.ts).toFixed(1)},${y(q.e).toFixed(1)}`).join(' ')}" fill="none" stroke="${P.line}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` : '';
  // Punkte: normal = Kreis, mit Planänderung = Raute in Orange (Form + Farbe, nicht nur Farbe)
  const dots = points.map((q, i) => {
    const cx = x(q.ts), cy = y(q.e);
    const mark = q.plan
      ? `<rect x="${cx - 5}" y="${cy - 5}" width="10" height="10" transform="rotate(45 ${cx} ${cy})" fill="${P.plan}" stroke="${P.surface}" stroke-width="2"/>`
      : `<circle cx="${cx}" cy="${cy}" r="5" fill="${P.line}" stroke="${P.surface}" stroke-width="2"/>`;
    return `<g data-pt="${i}" style="cursor:pointer">${mark}<circle cx="${cx}" cy="${cy}" r="16" fill="transparent"/></g>`;
  }).join('');
  const imps = is.filter(i => i.ts >= x0 && i.ts <= x1).map(i => `<line x1="${x(i.ts)}" x2="${x(i.ts)}" y1="${H - B + 22}" y2="${H - B + 32}" stroke="${P.imp}" stroke-width="2" stroke-linecap="round"/>`).join('');
  const avg = cs.length ? St.num1(St.avgEnergy(cs)) : '–';
  const aria = cs.length ? `Energieverlauf: ${cs.length} Einträge, Durchschnitt ${avg}. ` + points.slice(-12).map(q => `${p === 'Heute' ? St.hm(q.ts) : St.fmtDate(q.ts, { weekday: 'short', day: 'numeric' })} Energie ${q.e}`).join(', ') : 'Noch keine Einträge';
  return `<div class="white"><div style="display:flex;justify-content:space-between;align-items:baseline"><p class="lbl">Energie im Verlauf${p === 'Heute' ? '' : ' (Ø je Tag)'}</p><small class="sub" style="font-size:12px">Ø ${avg}</small></div>
    ${cs.length ? `<svg class="line" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria)}">${grid}${axis}${path}${dots}${imps}</svg>
    <p class="sub" id="ptinfo" aria-live="polite" style="font-size:13px;min-height:20px;margin:2px 0 4px">Tippe auf einen Punkt für Details.</p>
    <div class="legend"><span><i class="lg-dot"></i>Energie</span><span><i class="lg-dia"></i>mit Planänderung</span>${is.some(i => i.ts >= x0 && i.ts <= x1) ? '<span><i class="lg-imp"></i>Impuls</span>' : ''}</div>`
      : '<p class="empty" style="margin-top:6px">Noch keine Einträge in diesem Zeitraum.</p>'}</div>`;
}

/* Energie-Bogen für die Startseite: 5 feste Segmente, jedes direkt antippbar */
const ARC = { 1: ['#eaa69d', '#6e1f18'], 2: ['#f0bf95', '#6b3410'], 3: ['#e7d47e', '#54460a'], 4: ['#bfd486', '#3a4b0c'], 5: ['#98cba2', '#1f4d29'] } as Record<number, [string, string]>;
const INK = { 1: '#8c2b22', 2: '#874316', 3: '#665510', 4: '#4a5e12', 5: '#285f34' } as Record<number, string>;
export function energyGauge(counts: number[], current: number | null, sub: string, trend: St.Trend, selected = 0): string {
  const cx = 170, cy = 182, r = 128, sw = 30, gap = 2.2; // Grad
  const pt = (deg: number, rad = r) => [cx + rad * Math.cos(deg * Math.PI / 180), cy - rad * Math.sin(deg * Math.PI / 180)];
  const seg = (n: number) => {
    const a0 = 180 - (n - 1) * 36 - (n === 1 ? 0 : gap / 2), a1 = 180 - n * 36 + (n === 5 ? 0 : gap / 2);
    const [x0, y0] = pt(a0), [x1, y1] = pt(a1), mid = (a0 + a1) / 2;
    const [lx, ly] = pt(mid), [ox, oy] = pt(mid, r + sw / 2 + 14);
    const on = selected === n;
    return `<g class="gseg" data-gauge="${n}" role="button" tabindex="0" aria-label="Energie ${n} eintragen, heute ${counts[n - 1]} Mal">
      <path d="M${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)}" fill="none" stroke="${ARC[n][0]}" stroke-width="${on ? sw + 6 : sw}"/>
      <text x="${lx.toFixed(1)}" y="${(ly + 6).toFixed(1)}" text-anchor="middle" font-size="17" font-weight="600" fill="${ARC[n][1]}">${n}</text>
      ${counts[n - 1] ? `<text x="${ox.toFixed(1)}" y="${(oy + 4).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="600" fill="#5c666d">${counts[n - 1]}×</text>` : ''}
      <path d="M${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)}" fill="none" stroke="transparent" stroke-width="${sw + 22}"/>
    </g>`;
  };
  const centre = current === null
    ? `<text x="${cx}" y="${cy - 34}" text-anchor="middle" font-size="16" fill="#5c666d">Tippe auf den Bogen,</text><text x="${cx}" y="${cy - 12}" text-anchor="middle" font-size="16" fill="#5c666d">wie viel Energie du hast</text>`
    : `<text x="${cx}" y="${cy - 30}" text-anchor="middle" font-size="58" font-weight="600" fill="${INK[Math.round(current)]}">${current}</text>
       <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="14" fill="#5c666d">${esc(sub)}</text>`;
  return `<div class="gauge"><svg viewBox="0 0 340 196" role="group" aria-label="Energie heute">${[1, 2, 3, 4, 5].map(seg).join('')}${centre}</svg>
    ${trend ? `<p class="gtrend">${'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + (ICO[trend.icon] ?? '') + '</svg>'}Trend: ${trend.label}</p>` : ''}</div>`;
}
