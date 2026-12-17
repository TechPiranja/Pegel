// Ruhige Visualisierungen (Moodboard 17.12.2026). Alles SVG/HTML, keine Bibliothek.
import type { CheckIn, DayEntry, Impulse } from './db';
import { esc } from './ui';
import * as St from './stats';
import { E_ARC, E_INK } from './chart';
import { HELP_LABEL } from './content';

export const E_TILE: Record<number, string> = { 1: '#f5dcd4', 2: '#f7e4cf', 3: '#f4ecc9', 4: '#e4ecd2', 5: '#d6e7df' };
const M = '#5c666d', LINE = '#d4cfc6';
const lvl = (v: number) => Math.min(5, Math.max(1, Math.round(v)));
const card = (title: string, body: string, right = '') =>
  `<div class="white vis"><div class="vh"><p class="lbl">${title}</p>${right ? `<small class="sub">${right}</small>` : ''}</div>${body}</div>`;

/* Tagesdurchschnitte */
export function dayAverages(cs: CheckIn[]) {
  const m = new Map<number, CheckIn[]>();
  cs.forEach(c => { const k = St.startOfDay(c.ts); m.set(k, [...(m.get(k) ?? []), c]); });
  return new Map([...m.entries()].map(([k, xs]) => [k, { avg: St.avgEnergy(xs), n: xs.length, plan: xs.some(St.isPlan) }]));
}

/* 1. Tag als Farbband: jede Energiestufe gilt bis zum nächsten Eintrag */
export function dayBand(cs0: CheckIn[], is: Impulse[], dayStart = St.startOfDay(), compact = false): string {
  const cs = cs0.filter(c => c.ts >= dayStart && c.ts < dayStart + St.DAY).sort((a, b) => a.ts - b.ts);
  if (!cs.length) return compact ? '' : card('Dein Tag als Farbband', '<p class="empty">Noch keine Einträge heute.</p>');
  const H = 3600000, W = 340, x0h = Math.min(6, new Date(cs[0].ts).getHours()), x0 = dayStart + x0h * H;
  // Das Band wächst mit dem Tag: bis jetzt plus etwas Luft, mindestens 9 Stunden, höchstens bis Mitternacht
  const isToday = dayStart === St.startOfDay(), x1h = isToday ? Math.min(24, Math.max(x0h + 9, Math.ceil((Date.now() - dayStart) / H) + 2)) : 24, x1 = dayStart + x1h * H;
  const x = (t: number) => 8 + (t - x0) / (x1 - x0) * (W - 16);
  const end = Math.min(Math.max(Date.now(), cs[cs.length - 1].ts + 15 * 60000), x1);
  let s = `<rect x="8" y="6" width="${W - 16}" height="44" rx="14" fill="#ece9e3"/>`;
  cs.forEach((c, i) => {
    const a = x(c.ts), b = x(i < cs.length - 1 ? cs[i + 1].ts : end), w = Math.max(6, b - a - 3), e = c.energyAfter;
    s += `<rect x="${(a + 1.5).toFixed(1)}" y="6" width="${w.toFixed(1)}" height="44" rx="${Math.min(14, w / 2).toFixed(1)}" fill="${E_ARC[e]}"/>`;
    if (w > 22) s += `<text x="${(a + 1.5 + w / 2).toFixed(1)}" y="33" text-anchor="middle" font-size="13" font-weight="700" fill="${E_INK[e]}">${e}</text>`;
  });
  s += is.filter(i => i.ts >= x0 && i.ts < x1).map(i => `<line x1="${x(i.ts)}" x2="${x(i.ts)}" y1="58" y2="68" stroke="${M}" stroke-width="2" stroke-linecap="round"/>`).join('');
  s += Array.from({ length: 9 }, (_, i) => i * 3).filter(h => h >= x0h && h <= x1h - 1).map(h => `<text x="${x(dayStart + h * H)}" y="86" text-anchor="middle" font-size="11" fill="${M}">${h}</text>`).join('');
  return card('Dein Tag als Farbband', `<svg viewBox="0 0 ${W} 92" role="img" aria-label="Tag als Farbband, ${cs.length} Einträge">${s}</svg>${compact ? '' : '<p class="cap">Jede Farbe gilt bis zum nächsten Eintrag. Striche darunter: Impulse.</p>'}`);
}

/* 2. Woche als Kreise (Mo–So, heute umrandet, Zukunft gestrichelt) */
export function weekCircles(cs: CheckIn[], weekStart = St.startOfWeek()): string {
  const av = dayAverages(cs), today = St.startOfDay();
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(weekStart); d.setDate(d.getDate() + i); return d.getTime(); });
  return card('Deine Woche', `<div class="wk">${days.map((d, i) => {
    const a = av.get(d), fut = d > today;
    const st = a ? `background:${E_ARC[lvl(a.avg)]};color:${E_INK[lvl(a.avg)]}` : '';
    return `<div class="${d === today ? 'today' : ''}${!a ? ' none' : ''}${fut ? ' fut' : ''}" ${a ? `data-dinfo="${esc(St.fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))} · Ø ${St.num1(a.avg)} · ${a.n} ${a.n === 1 ? 'Eintrag' : 'Einträge'}"` : ''}><i style="${st}">${a ? lvl(a.avg) : ''}</i>${'MDMDFSS'[i]}</div>`;
  }).join('')}</div><p class="cap dinfo" aria-live="polite">Tippe auf einen Tag.</p>`);
}

/* 3. Punkte statt Linie: jeder Eintrag ein Punkt, eine Spalte pro Tag */
export function weekDots(cs: CheckIn[], weekStart = St.startOfWeek()): string {
  const W = 340, H = 170, x = (i: number) => 34 + i * (W - 50) / 6, y = (e: number) => H - 28 - (e - 1) * (H - 46) / 4;
  let s = [1, 3, 5].map(e => `<line x1="22" x2="${W - 4}" y1="${y(e)}" y2="${y(e)}" stroke="${LINE}" stroke-dasharray="2 4"/><text x="6" y="${y(e) + 4}" font-size="11" fill="${M}">${e}</text>`).join('');
  for (let i = 0; i < 7; i++) {
    const d0 = weekStart + i * St.DAY, xs = cs.filter(c => c.ts >= d0 && c.ts < d0 + St.DAY).sort((a, b) => a.ts - b.ts);
    // gleiche Stufe nebeneinander statt übereinander
    const byE = new Map<number, number>();
    xs.forEach(c => { const k = byE.get(c.energyAfter) ?? 0; byE.set(c.energyAfter, k + 1); });
    const placed = new Map<number, number>();
    xs.forEach(c => {
      const e = c.energyAfter, k = placed.get(e) ?? 0, n = byE.get(e)!; placed.set(e, k + 1);
      s += `<circle cx="${(x(i) + (k - (n - 1) / 2) * 9).toFixed(1)}" cy="${y(e)}" r="6.5" fill="${E_ARC[e]}" stroke="#fff" stroke-width="2"/>`;
    });
    s += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="12" fill="${M}">${'MDMDFSS'[i]}</text>`;
  }
  return card('Jeder Eintrag ein Punkt', `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Einträge der Woche als Punkte">${s}</svg>`);
}

/* 4. Monat als Kacheln */
export function monthTiles(cs: CheckIn[], monthStart = St.startOfMonth()): string {
  const av = dayAverages(cs), today = St.startOfDay();
  const first = new Date(monthStart), offset = (first.getDay() + 6) % 7;
  const nDays = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  let h = ['M', 'D', 'M', 'D', 'F', 'S', 'S'].map(d => `<i class="h">${d}</i>`).join('') + '<i class="blank"></i>'.repeat(offset);
  for (let d = 1; d <= nDays; d++) {
    const t = new Date(first.getFullYear(), first.getMonth(), d).getTime(), a = av.get(t);
    h += a
      ? `<i class="${t === today ? 'today' : ''}" style="background:${E_ARC[lvl(a.avg)]};color:${E_INK[lvl(a.avg)]}" data-dinfo="${esc(St.fmtDate(t, { weekday: 'long', day: 'numeric', month: 'long' }))} · Ø ${St.num1(a.avg)} · ${a.n} ${a.n === 1 ? 'Eintrag' : 'Einträge'}">${d}</i>`
      : `<i class="e ${t === today ? 'today' : ''}">${d}</i>`;
  }
  return card(St.fmtDate(monthStart, { month: 'long', year: 'numeric' }), `<div class="px">${h}</div><p class="cap dinfo" aria-live="polite">Tippe auf einen Tag.</p>`);
}

/* 5. Jahr als Pixel: 12 Zeilen, 31 Spalten */
export function yearPixels(cs: CheckIn[], yearStart = St.startOfYear()): string {
  const av = dayAverages(cs), y0 = new Date(yearStart).getFullYear(), c = 10, W = 18 + 31 * c;
  let s = '';
  for (let m = 0; m < 12; m++) {
    s += `<text x="0" y="${m * c + 8}" font-size="8" fill="${M}">${'JFMAMJJASOND'[m]}</text>`;
    const n = new Date(y0, m + 1, 0).getDate();
    for (let d = 1; d <= n; d++) {
      const a = av.get(new Date(y0, m, d).getTime());
      s += `<rect x="${14 + (d - 1) * c}" y="${m * c}" width="${c - 2}" height="${c - 2}" rx="2" fill="${a ? E_ARC[lvl(a.avg)] : '#ece9e3'}"/>`;
    }
  }
  return card(`Dein Jahr ${y0}`, `<svg viewBox="0 0 ${W} ${12 * c}" role="img" aria-label="Jahr in Pixeln, ${av.size} Tage mit Einträgen">${s}</svg>`);
}

/* 6. Dein üblicher Bereich (Korridor aus deinen eigenen Tagen) */
export function corridor(cs: CheckIn[]): string {
  const av = dayAverages(cs.filter(c => c.ts >= St.startOfDay() - 59 * St.DAY));
  const vals = [...av.values()].map(v => v.avg).sort((a, b) => a - b);
  if (vals.length < 10) return card('Dein üblicher Bereich', `<p class="empty">Kommt, sobald du an etwa 10 Tagen eingetragen hast (jetzt: ${vals.length}).</p>`);
  const q = (p: number) => vals[Math.min(vals.length - 1, Math.max(0, Math.round(p * (vals.length - 1))))];
  const lo = q(0.25), hi = q(0.75);
  const days = Array.from({ length: 14 }, (_, i) => St.startOfDay() - (13 - i) * St.DAY);
  const W = 340, H = 130, x = (i: number) => 22 + i * (W - 36) / 13, y = (e: number) => H - 22 - (e - 1) / 4 * (H - 40);
  let s = `<rect x="10" y="${y(hi + .15)}" width="${W - 20}" height="${Math.max(8, y(lo - .15) - y(hi + .15))}" rx="12" fill="#d6e7df"/>`;
  const pts = days.map((d, i) => ({ i, a: av.get(d) })).filter(p => p.a);
  s += `<path d="${pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i)},${y(p.a!.avg).toFixed(1)}`).join(' ')}" fill="none" stroke="#3b6a72" stroke-width="2" stroke-linejoin="round"/>`;
  s += pts.map(p => `<circle cx="${x(p.i)}" cy="${y(p.a!.avg).toFixed(1)}" r="5" fill="${E_ARC[lvl(p.a!.avg)]}" stroke="#3b6a72" stroke-width="1.5"/>`).join('');
  s += [0, 7, 13].map(i => `<text x="${x(i)}" y="${H - 4}" text-anchor="middle" font-size="11" fill="${M}">${St.fmtDate(days[i], { day: 'numeric', month: 'numeric' })}</text>`).join('');
  const below = pts.filter(p => p.a!.avg < lo - .15).length;
  return card('Dein üblicher Bereich', `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Letzte 14 Tage im Vergleich zu deinem üblichen Bereich">${s}</svg>`, `${St.num1(lo)}–${St.num1(hi)}${below ? ` · ${below}× darunter` : ''}`);
}

/* 7. Was hilft dir? Energie danach minus davor, je Hilfe */
export function helpDiverging(cs: CheckIn[]): string {
  const m = new Map<string, number[]>();
  cs.forEach(c => { if (c.help && c.energyBefore) m.set(HELP_LABEL[c.help], [...(m.get(HELP_LABEL[c.help]) ?? []), c.energyAfter - c.energyBefore]); });
  const rows = [...m.entries()].map(([k, d]) => ({ k, v: St.avg(d), n: d.length })).sort((a, b) => b.v - a.v);
  if (!rows.length) return card('Was hilft dir?', '<p class="empty">Noch keine Hilfen mit Energie vorher und nachher.</p>');
  return card('Was hilft dir?', `<div class="dv">${rows.map(r => {
    const pos = r.v >= 0, w = Math.min(1, Math.abs(r.v) / 2) * 50;
    return `<div><span>${esc(r.k)}</span><span class="t"><i style="${pos ? 'left:50%' : 'right:50%'};width:${w}%;background:${pos ? E_ARC[5] : E_ARC[1]}"></i></span><em style="color:${pos ? E_INK[5] : E_INK[1]}">${pos ? '+' : '−'}${St.num1(Math.abs(r.v))}</em></div>`;
  }).join('')}</div>`, 'nachher − vorher');
}

/* 8. Gefühlsfeld: Tagesabschluss (Stimmung) gegen Energie des Tages */
export function moodField(cs: CheckIn[], days: DayEntry[], from: number): string {
  const av = dayAverages(cs);
  const pts = days.filter(d => d.ts >= from).map(d => { const [yy, mm, dd] = d.date.split('-').map(Number); const a = av.get(new Date(yy, mm - 1, dd).getTime()); return a ? { mood: d.mood, e: a.avg, date: d.date } : null; }).filter(Boolean) as { mood: number; e: number; date: string }[];
  if (!pts.length) return card('Gefühl und Energie', '<p class="empty">Kommt, sobald du Tage abschließt (Tagebuch → Heute abschließen).</p>');
  const W = 320, H = 200, x = (m: number) => 30 + (m - 1) / 4 * (W - 60), y = (e: number) => 34 + (5 - e) / 4 * (H - 56);
  const Q: [number, number, string, number][] = [[0, 0, 'angespannt', 2], [1, 0, 'lebendig', 4], [0, 1, 'erschöpft', 1], [1, 1, 'ruhig', 5]];
  let s = Q.map(([c, r, t, e]) => `<rect x="${c * W / 2 + 2}" y="${r * H / 2 + 2}" width="${W / 2 - 4}" height="${H / 2 - 4}" rx="16" fill="${E_TILE[e]}"/><text x="${c * W / 2 + 14}" y="${r * H / 2 + 22}" font-size="12" font-weight="700" fill="${E_INK[e]}">${t}</text>`).join('');
  const seen = new Map<string, number>();
  s += pts.map(p => { const key = `${p.mood}|${Math.round(p.e * 2)}`, k = seen.get(key) ?? 0; seen.set(key, k + 1); const j = k ? (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 9 : 0; return `<circle cx="${(x(p.mood) + j).toFixed(1)}" cy="${y(p.e).toFixed(1)}" r="8" fill="${E_ARC[lvl(p.e)]}" stroke="#fff" stroke-width="2"/>`; }).join('');
  return card('Gefühl und Energie', `<svg viewBox="0 0 ${W} ${H + 20}" role="img" aria-label="${pts.length} abgeschlossene Tage nach Stimmung und Energie">${s}<text x="${W / 2}" y="${H + 16}" text-anchor="middle" font-size="11" fill="${M}">Stimmung beim Tagesabschluss →</text></svg>`);
}


/* Energie-Spektrum: Anteil jeder Stufe als ein Band */
export function spectrum(cs: CheckIn[]): string {
  if (!cs.length) return '';
  const n = [1, 2, 3, 4, 5].map(e => cs.filter(c => c.energyAfter === e).length), tot = cs.length;
  const segs = n.map((k, i) => ({ e: i + 1, p: k / tot })).filter(x => x.p > 0);
  return card('Dein Energie-Spektrum', `<div class="spec">${segs.map(x => `<span class="${'e' + x.e}" style="flex:${x.p}">${x.p >= .08 ? `<b>${Math.round(x.p * 100)}%</b>` : ''}</span>`).join('')}</div>
    <div class="spec-l"><span>1 leer</span><span>5 voll</span></div>`);
}

/* Rhythmus: Wochentag × Tageszeit, Feld in der Farbe der Durchschnitts-Energie */
export function rhythm(cs: CheckIn[]): string {
  if (cs.length < 5) return '';
  const slots = [[6, 9], [9, 12], [12, 15], [15, 18], [18, 21], [21, 24]];
  const cell = (wd: number, s0: number, s1: number) => cs.filter(c => { const d = new Date(c.ts); return (d.getDay() + 6) % 7 === wd && d.getHours() >= s0 && d.getHours() < s1; });
  let h = '<i class="h"></i>' + slots.map(s => `<i class="h">${s[0]}</i>`).join('');
  for (let wd = 0; wd < 7; wd++) {
    h += `<i class="h">${'MDMDFSS'[wd]}</i>`;
    h += slots.map(([a, b]) => { const xs = cell(wd, a, b); if (!xs.length) return '<i class="e"></i>'; const v = St.avgEnergy(xs); return `<i style="background:${E_ARC[lvl(v)]}" data-dinfo="${['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'][wd]}, ${a}–${b} Uhr · Ø ${St.num1(v)} · ${xs.length}×"></i>`; }).join('');
  }
  return card('Dein Rhythmus', `<div class="rh">${h}</div><p class="cap dinfo" aria-live="polite">Wochentag und Uhrzeit. Tippe auf ein Feld.</p>`);
}

/* Erkenntnis-Kacheln statt Sätze */
export function insightTiles(cs: CheckIn[], is: Impulse[]): string {
  const tiles: string[] = [];
  const dv = new Map<string, number[]>();
  cs.forEach(c => { if (c.help && c.energyBefore) dv.set(HELP_LABEL[c.help], [...(dv.get(HELP_LABEL[c.help]) ?? []), c.energyAfter - c.energyBefore]); });
  const best = [...dv.entries()].map(([k, d]) => ({ k, v: St.avg(d) })).sort((a, b) => b.v - a.v)[0];
  if (best && best.v > 0) tiles.push(`<div class="it e5"><small>Hilft am meisten</small><b>${esc(best.k)}</b><span>+${St.num1(best.v)} Energie</span></div>`);
  const trig = St.topTriggers(cs, 1)[0];
  if (trig) tiles.push(`<div class="it e2"><small>Häufigster Auslöser</small><b>${esc(trig[0])}</b><span>${trig[1]}×</span></div>`);
  const ix = St.impulseSummary(is);
  if (ix.window) tiles.push(`<div class="it neutral"><small>Impulse meist</small><b>${ix.window}</b><span>${ix.n}× insgesamt</span></div>`);
  if (ix.topBefore) tiles.push(`<div class="it neutral"><small>Vor Impulsen oft</small><b>${esc(ix.topBefore[0])}</b><span>${ix.topBefore[1]}×</span></div>`);
  const av = dayAverages(cs), days = [...av.entries()];
  if (days.length >= 3) { const b = days.sort((x, y) => y[1].avg - x[1].avg)[0]; tiles.push(`<div class="it ${'e' + lvl(b[1].avg)}"><small>Bester Tag</small><b>${St.fmtDate(b[0], { weekday: 'short', day: 'numeric', month: 'numeric' })}</b><span>Ø ${St.num1(b[1].avg)}</span></div>`); }
  return tiles.length ? `<div class="its">${tiles.join('')}</div>` : '';
}

/* Auslöser als Blasen, Größe nach Häufigkeit */
export function triggerBubbles(cs: CheckIn[]): string {
  const t = St.topTriggers(cs, 8);
  if (!t.length) return '';
  const max = t[0][1];
  return card('Auslöser', `<div class="bub">${t.map(([k, n]) => { const sz = 0.75 + 0.5 * n / max; return `<span style="font-size:${(13 * sz).toFixed(1)}px;padding:${(6 * sz).toFixed(1)}px ${(12 * sz).toFixed(1)}px">${esc(k)} <b>${n}</b></span>`; }).join('')}</div>`);
}
