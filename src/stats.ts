// Auswertungen – alles wird lokal aus den eigenen Einträgen berechnet.
import type { CheckIn, HelpKey, DayEntry, Impulse } from './db';
import { SENS, PLAN, HELP_LABEL } from './content';

export const DAY = 86400000;
export const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date | number) => { const x = new Date(d); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
export const startOfDay = (d: Date | number = Date.now()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
export const startOfWeek = (d: Date | number = Date.now()) => { const x = new Date(startOfDay(d)); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return x.getTime(); };
export const startOfMonth = (d: Date | number = Date.now()) => { const x = new Date(startOfDay(d)); x.setDate(1); return x.getTime(); };
export const startOfYear = (d: Date | number = Date.now()) => { const x = new Date(startOfMonth(d)); x.setMonth(0); return x.getTime(); };
export const hm = (t: number) => { const x = new Date(t); return `${pad(x.getHours())}:${pad(x.getMinutes())}`; };
export const fmtDate = (t: number, o: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) => new Intl.DateTimeFormat('de-DE', o).format(t);
export const num1 = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const isSens = (c: CheckIn) => c.triggers.some(t => SENS.includes(t));
export const isPlan = (c: CheckIn) => c.triggers.includes(PLAN);
export const avg = (xs: number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
export const avgEnergy = (cs: CheckIn[]) => avg(cs.map(c => c.energyAfter));

export type Period = 'Heute' | 'Woche' | 'Monat' | 'Jahr';
export const periodStart = (p: Period) => ({ Heute: startOfDay, Woche: startOfWeek, Monat: startOfMonth, Jahr: startOfYear })[p]();

export interface Bar { label: string; value: number; plan: boolean }
export function bars(p: Period, cs: CheckIn[]): Bar[] {
  const by = (labels: string[], idx: (c: CheckIn) => number): Bar[] => labels.map((label, i) => {
    const in_ = cs.filter(c => idx(c) === i);
    return { label, value: avgEnergy(in_), plan: in_.some(isPlan) };
  });
  if (p === 'Heute') return by(['6', '9', '12', '15', '18', '21'], c => { const h = new Date(c.ts).getHours(); return h < 6 ? -1 : Math.min(5, Math.floor((h - 6) / 3)); });
  if (p === 'Woche') return by(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'], c => (new Date(c.ts).getDay() + 6) % 7);
  if (p === 'Monat') return by(['W1', 'W2', 'W3', 'W4', 'W5'], c => Math.min(4, Math.floor((new Date(c.ts).getDate() - 1) / 7)));
  return by(['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'], c => new Date(c.ts).getMonth());
}

// Wirksamkeit je Hilfe: ja = 1, ein bisschen = 0,5, nein = 0
export function helpRates(cs: CheckIn[]) {
  const m = new Map<HelpKey, { n: number; s: number }>();
  for (const c of cs) if (c.help && c.helped) {
    const e = m.get(c.help) ?? { n: 0, s: 0 };
    e.n++; e.s += c.helped === 'ja' ? 1 : c.helped === 'bisschen' ? 0.5 : 0;
    m.set(c.help, e);
  }
  return [...m.entries()].map(([k, e]) => ({ key: k, label: HELP_LABEL[k], n: e.n, pct: Math.round(e.s / e.n * 100) }))
    .sort((a, b) => b.pct - a.pct || b.n - a.n);
}

export function topTriggers(cs: CheckIn[], n = 3) {
  const m = new Map<string, number>();
  cs.forEach(c => c.triggers.forEach(t => m.set(t, (m.get(t) ?? 0) + 1)));
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

export interface Refl { ts: number; face: number; text: string; day: boolean }
export function reflections(cs: CheckIn[], days: DayEntry[], from: number, n = 3): Refl[] {
  const a: Refl[] = cs.filter(c => c.refl).map(c => ({ ts: c.ts, face: c.energyAfter, text: c.refl!, day: false }));
  const b: Refl[] = days.filter(d => d.refl && d.ts >= from).map(d => ({ ts: d.ts, face: d.mood, text: d.refl, day: true }));
  return [...a, ...b].sort((x, y) => y.ts - x.ts).slice(0, n);
}

const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export function busiestWeekday(cs: CheckIn[]) {
  if (!cs.length) return null;
  const c = new Array(7).fill(0); cs.forEach(x => c[new Date(x.ts).getDay()]++);
  return WD[c.indexOf(Math.max(...c))];
}

export function impulseSummary(is: Impulse[]) {
  const before = new Map<string, number>();
  is.forEach(i => i.before.filter(b => b !== 'Weiß nicht').forEach(b => before.set(b, (before.get(b) ?? 0) + 1)));
  const topBefore = [...before.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  const hours = new Array(8).fill(0); // 3-Stunden-Fenster
  is.forEach(i => hours[Math.floor(new Date(i.ts).getHours() / 3)]++);
  const hmax = Math.max(...hours);
  const window = is.length >= 3 && hmax >= 2 ? `${pad(hours.indexOf(hmax) * 3)}–${pad(hours.indexOf(hmax) * 3 + 3)} Uhr` : null;
  const alts = new Map<string, number>();
  is.forEach(i => i.alt && alts.set(i.alt, (alts.get(i.alt) ?? 0) + 1));
  const topAlt = [...alts.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  return { n: is.length, topBefore, window, topAlt };
}

// Trend der letzten Einträge (bis 6, aus den letzten 24 Stunden)
export type Trend = { key: 'up' | 'down' | 'wave' | 'flat'; label: string; icon: string } | null;
export function energyTrend(cs: CheckIn[], nowTs = Date.now()): Trend {
  const xs = cs.filter(c => c.ts >= nowTs - DAY).sort((a, b) => a.ts - b.ts).slice(-6).map(c => c.energyAfter);
  if (xs.length < 3) return null;
  const n = xs.length, mx = (n - 1) / 2, my = avg(xs);
  const slope = xs.reduce((s, y, i) => s + (i - mx) * (y - my), 0) / xs.reduce((s, _, i) => s + (i - mx) ** 2, 0);
  const d = xs.slice(1).map((y, i) => Math.sign(y - xs[i])).filter(Boolean);
  const turns = d.slice(1).filter((s, i) => s !== d[i]).length;
  const range = Math.max(...xs) - Math.min(...xs);
  if (turns >= 2 && range >= 2) return { key: 'wave', label: 'schwankt', icon: 'activity' };
  if (slope >= 0.3) return { key: 'up', label: 'steigt', icon: 'trending-up' };
  if (slope <= -0.3) return { key: 'down', label: 'sinkt', icon: 'trending-down' };
  return { key: 'flat', label: 'bleibt gleich', icon: 'arrow-right' };
}
