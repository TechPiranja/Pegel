// Bausteine aus Prototyp v0.5. Alle Texte, die von Nutzerinnen kommen, laufen durch esc().
import { ICO } from './icons';
import { MOODL } from './content';

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const svg = (n: string, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${ICO[n] ?? ''}</svg>`;

const FACE_C: Record<number, [string, string]> = { 1: ['#f1e3d8', '#a8684b'], 2: ['#f1e3d8', '#a8684b'], 3: ['#ece9e3', '#69737a'], 4: ['#dce8e6', '#3b6a72'], 5: ['#dce8e6', '#3b6a72'] };
const MOUTH: Record<number, string> = { 1: 'M14 29.5 Q20 22.5 26 29.5', 2: 'M14.5 28.5 Q20 25 25.5 28.5', 3: 'M14.5 27 L25.5 27', 4: 'M14 25.5 Q20 30.5 26 25.5', 5: 'M13 24.5 Q20 33 27 24.5' };
export const face = (l0: number, sz = 36, bg?: string, fg?: string) => {
  const l = Math.min(5, Math.max(1, Math.round(l0) || 3));
  const c = FACE_C[l]; bg ??= c[0]; fg ??= c[1];
  return `<svg width="${sz}" height="${sz}" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="${bg}"/><circle cx="14.5" cy="17" r="2" fill="${fg}"/><circle cx="25.5" cy="17" r="2" fill="${fg}"/>${l <= 2 ? `<path d="M11.5 12.5 L16.5 11 M28.5 12.5 L23.5 11" stroke="${fg}" stroke-width="1.8" stroke-linecap="round"/>` : ''}<path d="${MOUTH[l]}" fill="none" stroke="${fg}" stroke-width="2.2" stroke-linecap="round"/></svg>`;
};

export const steps = (n: number, of: number) => `<div class="steps">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div>`;
export const top = (back: string, label: string, right?: string) =>
  `<div class="top"><button class="back" data-go="${back}">${svg(label === 'Abbrechen' || label === 'Schließen' ? 'x' : 'arrow-left')}${label}</button>${right ? `<span class="sub">${right}</span>` : ''}</div>`;
export const act = (cls: string, go: string, ic: string, t: string, s: string, attr = '') =>
  `<button class="act ${cls}" ${go ? `data-go="${go}"` : ''} ${attr}><span class="ci">${svg(ic)}</span><span class="tx"><b>${t}</b><small>${s}</small></span>${svg('chevron-right')}</button>`;
export const info = (h: string, b: string, p?: string) => `<div class="info"><div class="ih">${svg('info')}${h}</div><b>${b}</b>${p ? `<p style="margin-top:6px">${p}</p>` : ''}</div>`;
export const rad = (k: string, val: string, label: string, on: boolean) => `<button class="rad ${on ? 'on' : ''}" data-r="${k}" data-val="${esc(val)}" aria-pressed="${on}">${label}</button>`;
const energyKeys = ['energy', 'after', 'naE'];
export const eCls = (v: number) => isNaN(v) ? '' : 'e' + Math.min(5, Math.max(1, Math.round(v)));
export const scale = (key: string, title: string, cur: number, lo = '1 = sehr leer', hi = '5 = voll') =>
  `<div class="grp"><p style="margin:0;font-weight:600">${title}</p><div class="scale">${[1, 2, 3, 4, 5].map(n => `<button data-sc="${key}" data-n="${n}" class="${cur === n ? 'on' : ''} ${energyKeys.includes(key) ? 'e' + n : ''}" aria-pressed="${cur === n}" aria-label="${n} von 5">${n}</button>`).join('')}</div><div class="ends"><span>${lo}</span><span>${hi}</span></div></div>`;
export const moodPick = (k: string, cur: number) =>
  `<div class="mood">${[1, 2, 3, 4, 5].map(n => `<button data-sc="${k}" data-n="${n}" class="${cur === n ? 'on' : ''}" aria-pressed="${cur === n}" aria-label="${MOODL[n]}">${face(n, 34)}${n}</button>`).join('')}</div><div class="ends"><span>1 = unglücklich</span><span>5 = glücklich</span></div>`;
export const reflBox = (k: string, q: string, val: string) =>
  `<div class="grp"><label class="lbl" for="ta-${k}">${q}</label><textarea class="field" id="ta-${k}" data-ta="${k}" maxlength="400" placeholder="Ein, zwei Sätze reichen.">${esc(val)}</textarea><p class="count" id="cnt-${k}">${val.length} / 400</p></div>`;
export const sw = (k: string, on: boolean, label: string) => `<button class="sw ${on ? 'on' : ''}" data-sw="${k}" role="switch" aria-checked="${on}" aria-label="${label}"></button>`;
export const NAV: [string, string, string][] = [['home', 'Heute', 'house'], ['stats', 'Muster', 'chart-spline'], ['review', 'Tagebuch', 'book-open'], ['settings', 'Einstellungen', 'settings']];
export const nav = (v: string) => `<nav class="nav">${NAV.map(n => `<button data-go="${n[0]}" class="${v === n[0] ? 'on' : ''}" ${v === n[0] ? 'aria-current="page"' : ''}><span>${svg(n[2])}</span>${n[1]}</button>`).join('')}</nav>`;
export const spacer = '<div style="flex:1"></div>';
