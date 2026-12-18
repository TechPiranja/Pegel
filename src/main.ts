// Pegel – MVP als Web-App. Ablauf und Gestaltung nach Prototyp v0.5.
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import * as DB from './db';
import type { CheckIn, DayEntry, Focus, HelpKey, Helped, Impulse, Settings, WeekEntry } from './db';
import { CATS, SENS, PLAN, WHY, HELP, HELP_LABEL, DIS_WHAT, DIS_FEEL, MOODL, HELPED_LABEL, IMP_WHAT, IMP_BEFORE, IMP_HELP, CALM_ALT, impAlternatives } from './content';
import * as St from './stats';
import { eCls, esc, svg, face, steps, top, act, info, rad, scale, moodPick, reflBox, sw, nav, spacer } from './ui';
import { energyGauge, pointInfo } from './chart';
import * as Vis from './vis';
import { downloadJSON, downloadCSV, readBackupFile } from './export';

/* ---------------- Zustand ---------------- */
const S = {
  v: 'home',
  set: DB.DEFAULT_SETTINGS as Settings,
  energy: 0, energyDirty: false,
  sel: new Set<string>(), why: '', when: 'later' as 'today' | 'later',
  help: 'gen' as HelpKey, i: 0, helped: null as Helped | null, before: 0, after: 0,
  from: 'flow' as 'flow' | 'energy' | 'home', refl: '', reflOpen: false, idea: 0,
  per: 'Woche' as St.Period,
  dis: new Set<string>(), fl: '2', frating: '',
  dayHard: 0, dayMood: 0, dayRefl: '',
  wi: 0, weekMood: 0, weekRefl: '',
  impWhat: new Set<string>(), impBefore: new Set<string>(), impId: 0, impI: 0, impAlt: '',
  naDay: 0, naBlk: -1, naE: 0,
  undoId: 0, diaryDays: 7,
  toast: '', pendingImport: null as DB.Backup | null, importErr: ''
};
// Daten-Zwischenspeicher, wird bei jedem Seitenwechsel frisch aus der Datenbank geladen
const D = { all: [] as CheckIn[], days: [] as DayEntry[], weeks: [] as WeekEntry[], focus: null as Focus | null, focusToday: 0, imps: [] as Impulse[] };

const app = document.getElementById('app')!;
const DARK = ['calm'];
const NAVV = ['home', 'stats', 'review', 'settings'];
const now = () => Date.now();
const today = () => D.all.filter(c => c.ts >= St.startOfDay());
const impsToday = () => D.imps.filter(i => i.ts >= St.startOfDay());
const greet = () => {
  const h = new Date().getHours();
  const g = h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend';
  const n = S.set.name.trim();
  return S.set.useName && n ? `${g}, ${esc(n)}.` : `${g}.`;
};
const lastEnergy = () => D.all.length ? D.all.reduce((a, b) => (a.ts > b.ts ? a : b)).energyAfter : 3;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

/* Energie-Bogen: Tippen trägt die Energie sofort ein (mit Rückgängig) */
function homeGauge() {
  const t = today();
  const counts = [1, 2, 3, 4, 5].map(n => t.filter(c => c.energyAfter === n).length);
  const last = t.length ? t.reduce((a, b) => (a.ts > b.ts ? a : b)) : null;
  const sub = last ? `jetzt · Ø heute ${St.num1(St.avgEnergy(t))}` : '';
  return `<div class="grp"><p style="margin:0;font-weight:600">Wie viel Energie hast du gerade?</p>${energyGauge(counts, last ? last.energyAfter : null, sub, St.energyTrend(D.all))}</div>`;
}

/* Kopf-Kacheln in Muster: Vergleich mit dem Zeitraum davor (statt reiner Zählwerte) */
function periodCompare(per: St.Period, from: number, cs: CheckIn[], is: Impulse[]) {
  const pd = new Date(from);
  if (per === 'Woche') pd.setDate(pd.getDate() - 7); else if (per === 'Monat') pd.setMonth(pd.getMonth() - 1); else pd.setFullYear(pd.getFullYear() - 1);
  const pFrom = pd.getTime();
  const pcs = D.all.filter(c => c.ts >= pFrom && c.ts < from), pis = D.imps.filter(i => i.ts >= pFrom && i.ts < from);
  const prevName = { Woche: 'Vorwoche', Monat: 'Vormonat', Jahr: 'Vorjahr', Heute: 'gestern' }[per];
  const days = Math.max(1, Math.round((St.startOfDay() + St.DAY - from) / St.DAY));
  const active = new Set(cs.map(c => St.startOfDay(c.ts))).size;
  const arrow = (d: number, goodUp: boolean) => Math.abs(d) < 0.05 ? svg('arrow-right') : svg(d > 0 ? 'trending-up' : 'trending-down', (d > 0) === goodUp ? 'good' : 'bad');
  const e = cs.length ? St.avgEnergy(cs) : NaN, pe = pcs.length ? St.avgEnergy(pcs) : NaN;
  const t1 = `<div class="cmpt ${isNaN(e) ? '' : 'etile ' + eCls(e)}"><small>Energie Ø</small><b>${isNaN(e) ? '–' : St.num1(e)}</b><span>${!isNaN(e) && !isNaN(pe) ? `${arrow(e - pe, true)}${e - pe >= 0 ? '+' : '−'}${St.num1(Math.abs(e - pe))} zur ${prevName}` : `noch kein Vergleich`}</span></div>`;
  const di = is.length - pis.length;
  const t2 = `<div class="cmpt white"><small>Impulse</small><b>${is.length}</b><span>${pis.length || is.length ? `${arrow(di, false)}${di > 0 ? '+' : di < 0 ? '−' : '±'}${Math.abs(di)} zur ${prevName}` : 'keine'}</span></div>`;
  const t3 = `<div class="cmpt white"><small>Tage aktiv</small><b>${active}<em> / ${days}</em></b><span class="ring-s"><i style="width:${Math.round(active / days * 100)}%"></i></span></div>`;
  return `<div class="row3">${t1}${t2}${t3}</div>`;
}

/* Nachtragen: Stundenblöcke (Start, Länge in h) */
const BLOCKS: [number, number][] = [[0, 6], [6, 2], [8, 2], [10, 2], [12, 2], [14, 2], [16, 2], [18, 2], [20, 2], [22, 2]];
const lateLbl = (c: CheckIn) => { const h = new Date(c.ts - c.late! * 1800000).getHours(); return `${h}–${h + c.late!}`; };
const dayLbl = (k: number) => k === 0 ? 'Heute' : k === 1 ? 'Gestern' : St.fmtDate(St.startOfDay() - k * St.DAY, { weekday: 'short', day: 'numeric' });

/* Ein Tag im Tagebuch: Kopf mit Datum, Ø-Energie und Stimmung; darunter die Einträge als Zeitleiste */
function diaryDay(ds: number, cs0: CheckIn[], is: Impulse[], day: DayEntry | undefined, isToday: boolean) {
  const cs = [...cs0].sort((a, b) => a.ts - b.ts);
  const a = cs.length ? St.avgEnergy(cs) : NaN;
  type Row = { ts: number; html: string };
  const rows: Row[] = [
    ...cs.map(c => ({ ts: c.ts, html: `<li><span class="tm">${c.late ? lateLbl(c) : St.hm(c.ts)}</span><span class="dot ${eCls(c.energyAfter)}">${c.energyAfter}</span><span class="d"><b>${c.kind === 'energy' ? 'Energie notiert' : esc(c.triggers.join(', '))}</b>${c.help ? `<small>${HELP_LABEL[c.help]}${c.helped ? ' · ' + HELPED_LABEL[c.helped] : ''}</small>` : ''}${c.late ? '<small>nachgetragen</small>' : ''}${c.refl ? `<q>${esc(c.refl)}</q>` : ''}</span></li>` })),
    ...is.map(i => ({ ts: i.ts, html: `<li class="imp"><span class="tm">${St.hm(i.ts)}</span><span class="dot">${svg('smartphone')}</span><span class="d"><b>Impuls: ${esc(i.what.join(', '))}</b><small>${i.alt ? 'Stattdessen: ' + esc(i.alt) : i.before.length ? 'Davor: ' + esc(i.before.join(', ')) : 'Notiert'}</small></span></li>` }))
  ].sort((x, y) => x.ts - y.ts);
  const title = isToday ? 'Heute' : St.fmtDate(ds, { weekday: 'long' }) + (ds === St.startOfDay() - St.DAY ? ' (gestern)' : '');
  return `<section class="white diary">
    <div class="dh"><div><b>${title}</b><small>${St.fmtDate(ds, { day: 'numeric', month: 'long' })}</small></div>
      <div class="dm">${day ? `<span title="Stimmung">${face(day.mood, 28)}</span>` : ''}${!isNaN(a) ? `<span class="pill-e ${eCls(a)}">Ø ${St.num1(a)}</span>` : ''}</div></div>
    ${rows.length ? `<ol class="tl">${rows.map(r => r.html).join('')}</ol>` : '<p class="empty">Noch keine Einträge.</p>'}
    ${day && day.refl ? `<div class="dayrefl">${face(day.mood, 26)}<p>${esc(day.refl)}</p></div>` : ''}
    <button class="addlate" data-na="${Math.round((St.startOfDay() - ds) / St.DAY)}">${svg('plus')}Nachtragen</button>
  </section>`;
}

/* ---------------- Ansichten ---------------- */
const V: Record<string, () => string> = {
  /* Onboarding */
  o1: () => `<div class="ill" aria-hidden="true"><i style="width:200px;height:200px;opacity:.10"></i><i style="width:150px;height:150px;opacity:.18"></i>${face(4, 104, '#3b6a72', '#fff')}</div>
    ${steps(1, 5)}<h1 class="h1">Willkommen</h1><p class="sub" style="font-size:17px">Diese App hilft dir, Reize und Energie im Blick zu behalten und in schwierigen Momenten wieder runterzukommen.</p>
    ${spacer}<button class="btn pri" data-go="o2">Weiter</button><button class="btn txt" data-go="o5">Überspringen</button>`,
  o2: () => `${top('o1', 'Zurück')}${steps(2, 5)}<h1 class="h1">So funktioniert es</h1>
    <ul class="list">${[['plus', 'Einchecken', 'Tippe an, was gerade los ist.'], ['hand-heart', 'Was jetzt hilft', 'Kurze Schritte, eine Sache nach der anderen.'], ['check', 'Hat es geholfen?', 'Ja, ein bisschen oder nein.'], ['chart-column', 'Muster sehen', 'Unter „Muster“ siehst du, was dir guttut.']].map(x => `<li><span class="n">${svg(x[0])}</span><div><b>${x[1]}</b><small>${x[2]}</small></div></li>`).join('')}</ul>
    ${spacer}<button class="btn pri" data-go="o3">Weiter</button>`,
  o3: () => `${top('o2', 'Zurück')}${steps(3, 5)}<h1 class="h1">Wie soll die App dich ansprechen?</h1>
    <div class="grp">${rad('useName', 'ja', 'Mit meinem Namen', S.set.useName)}${S.set.useName ? `<input class="field" data-in="name" value="${esc(S.set.name)}" placeholder="Dein Name" autocomplete="given-name" maxlength="40" aria-label="Dein Name">` : ''}${rad('useName', 'nein', 'Lieber ohne Namen', !S.set.useName)}</div>
    <p class="sub">Das kannst du später in den Einstellungen ändern.</p>
    ${spacer}<button class="btn pri" data-go="o4">Weiter</button>`,
  o4: () => `${top('o3', 'Zurück')}${steps(4, 5)}<h1 class="h1">Soll die App nachfragen?</h1><p class="sub">Eine kurze Frage zu Energie und der letzten Stunde.</p>
    <div class="grp">${rad('rem', '2', 'Alle 2 Stunden', S.set.rem === '2')}${rad('rem', '4', 'Alle 4 Stunden', S.set.rem === '4')}${rad('rem', '0', 'Nur wenn ich selbst einchecke', S.set.rem === '0')}</div>
    ${info('Gut zu wissen', 'In dieser Testversion fragt die App noch nicht nach.', 'Erinnerungen kommen mit der App für iOS und Android. Deine Wahl wird schon gespeichert. Zwischen 20 und 9 Uhr und während eines Fokus fragt die App nie.')}
    ${spacer}<button class="btn pri" data-go="o5">Weiter</button>`,
  o5: () => `${top('o4', 'Zurück')}${steps(5, 5)}<h1 class="h1">Bevor es losgeht</h1>
    ${info('Wichtig', 'Pegel ist eine Alltagshilfe, keine Therapie.', 'Die App stellt keine Diagnosen. Wenn es dir dauerhaft schlecht geht, sprich mit einer Ärztin, einem Arzt oder einer Beratungsstelle.')}
    <ul class="list"><li><span class="n">${svg('lock-keyhole')}</span><div><b>Deine Daten bleiben bei dir</b><small>Gespeichert nur auf diesem Gerät, ohne Konto. Du kannst sie jederzeit exportieren oder löschen.</small></div></li></ul>
    ${spacer}<button class="btn pri" data-onbdone>Los geht's</button>`,

  /* Heute */
  home: () => {
    const t = today();
    const reize = t.filter(St.isSens).length;
    const f = D.focus;
    const fOver = f && f.plannedEnd <= now();
    return `<div><p class="sub">${St.fmtDate(now())}</p><h1 class="h1" style="font-size:24px">${greet()}</h1></div>
    ${homeGauge()}
    <div class="grp"><p class="lbl">Was möchtest du tun?</p>
    ${fOver ? act('warm', 'focusDone', 'hourglass', 'Fokus ist vorbei', 'Kurz sagen, wie er lief') : ''}
    <div class="quick">${[
      ['pri', 'c1', 'plus', 'Einchecken'],
      ['', 'imp1', 'smartphone', 'Impuls'],
      [f ? 'warm' : '', f ? (fOver ? 'focusDone' : 'focusOn') : 'focus', 'hourglass', f ? 'Fokus läuft' : 'Fokus'],
      ['calm', 'calmH', 'moon', 'Zu viel']
    ].map(q => `<button class="${q[0]}" data-go="${q[1]}"><span class="ci">${svg(q[2])}</span>${q[3]}</button>`).join('')}</div></div>
    ${Vis.dayBand(D.all, D.imps, St.startOfDay(), true)}
    <div class="grp"><p class="lbl">Heute bisher</p><div class="row3">${[[String(t.length), 'Check-ins'], [String(reize), 'Reize'], [String(impsToday().length), 'Impulse']].map(x => `<div class="flat"><b>${x[0]}</b><small>${x[1]}</small></div>`).join('')}</div></div>
    ${isStandalone() ? '' : `<button class="btn txt" data-go="install" style="font-size:15px;font-weight:500">${svg('download')}Auf den Home-Bildschirm legen</button>`}`;
  },

  /* Check-in */
  c1: () => `${top('home', 'Abbrechen', '1 von 4')}${steps(1, 4)}<h1 class="h1">Was ist gerade los?</h1><p class="sub">Tippe alles an, was passt.</p>
    ${CATS.map(c => `<div class="grp"><p class="cat">${svg(c[1])}${c[0]}</p><div class="tiles">${c[2].map(x => `<button class="tile ${S.sel.has(x[0]) ? 'on' : ''}" data-t="${esc(x[0])}" aria-pressed="${S.sel.has(x[0])}">${svg(x[1])}${x[0]}</button>`).join('')}</div></div>`).join('')}
    <div class="grp" style="margin-top:6px"><button class="btn sec" data-energyonly>Nur Energie notieren</button>
    <button class="btn pri" data-go="c2" ${S.sel.size ? '' : 'disabled'}>Weiter${S.sel.size ? ` (${S.sel.size} gewählt)` : ''}</button></div>`,
  c2: () => {
    const plan = S.sel.has(PLAN), sens = [...S.sel].some(x => SENS.includes(x));
    const opts = plan ? WHY.plan : sens ? WHY.sens : WHY.gen;
    if (!opts.includes(S.why)) S.why = opts[0];
    return `${top('c1', 'Zurück', '2 von 4')}${steps(2, 4)}<h1 class="h1">Warum genau?</h1>
    <div class="grp"><p class="lbl">${plan ? 'Der Plan hat sich geändert, weil …' : 'Wo oder wodurch?'}</p>${opts.map(o => rad('why', o, o, S.why === o)).join('')}</div>
    ${plan ? `<div class="grp"><p class="lbl">Wann betrifft dich das?</p>${rad('when', 'today', 'Heute', S.when === 'today')}${rad('when', 'later', 'Morgen oder später', S.when === 'later')}</div>` : ''}
    ${spacer}<button class="btn pri" data-start>Weiter</button>`;
  },
  help: () => {
    const st = HELP[S.help], n = st.length, last = S.i >= n - 1;
    return `${top('c2', 'Zurück', '3 von 4')}${steps(3, 4)}<h1 class="h1">Was jetzt hilft</h1>
    ${info('Schritt ' + (S.i + 1) + ' von ' + n, st[S.i])}
    ${!last ? `<div class="grp"><p class="lbl">Danach kommt</p>${st.slice(S.i + 1).map((t, k) => `<p class="sub" style="margin:0">${S.i + k + 2} · ${t}</p>`).join('')}</div>` : ''}
    ${spacer}<button class="btn pri" data-next>${last ? 'Fertig' : 'Nächster Schritt'}</button><button class="btn sec" data-go="calmF">Pause einlegen</button>`;
  },
  calm: () => `<div class="top"><button class="back" data-calmclose>${svg('x')}Schließen</button><button class="pill" data-snd aria-pressed="${S.set.sound}">${svg(S.set.sound ? 'volume-2' : 'volume-x')}${S.set.sound ? 'Klang an' : 'Klang aus'}</button></div>
    ${spacer}
    <h1 class="h1 center" style="font-size:30px">Du bist sicher.</h1><p class="sub center" style="font-size:17px">Nichts muss jetzt entschieden werden.</p>
    ${breathRing()}
    ${spacer}
    <div class="calmact"><button class="btn txt ${calmDone() ? '' : 'hidden'}" data-again>Noch eine Minute</button><button class="btn pri" data-calmclose>Mir geht's besser</button></div>`,
  ask: () => {
    const en = S.from === 'energy';
    return `${top(en ? 'c1' : 'help', 'Zurück', en ? '' : '4 von 4')}${en ? '' : steps(4, 4)}<h1 class="h1">${en ? 'Energie notieren' : 'Hat dir das geholfen?'}</h1>
    ${en ? '' : `<div class="grp"><p class="lbl">Wähle eine Antwort</p>${rad('helped', 'ja', 'Ja, hat geholfen', S.helped === 'ja')}${rad('helped', 'bisschen', 'Ein bisschen', S.helped === 'bisschen')}${rad('helped', 'nein', 'Nein, eher nicht', S.helped === 'nein')}</div>`}
    ${scale('after', en ? 'Wie viel Energie hast du gerade?' : 'Wie ist deine Energie jetzt?', S.after)}
    ${en ? '' : (S.reflOpen ? reflBox('refl', 'Was ist passiert, und wie bist du damit umgegangen? (optional)', S.refl) : `<button class="btn txt" data-reflopen>${svg('plus')}Kurz reflektieren (optional)</button>`)}
    ${en || !S.before || !S.after ? '' : `<div class="flat" style="display:flex;gap:8px;align-items:center;color:var(--m);font-size:14px">${svg('info')}Vorher ${S.before} · jetzt ${S.after}</div>`}
    ${spacer}<button class="btn pri" data-save ${(!en && !S.helped) || !S.after ? 'disabled' : ''}>Speichern</button>`;
  },

  /* Impulse */
  imp1: () => `${top('home', 'Abbrechen')}<h1 class="h1">Was wolltest du gerade tun?</h1><p class="sub">Tippe an, was passt. Das ist kein Fehler, nur eine Notiz für dich.</p>
    <div class="tiles">${IMP_WHAT.map(x => `<button class="tile ${S.impWhat.has(x[0]) ? 'on' : ''}" data-iw="${esc(x[0])}" aria-pressed="${S.impWhat.has(x[0])}">${svg(x[1])}${x[0]}</button>`).join('')}</div>
    <div class="grp"><p class="lbl">Was war davor? (wenn du magst)</p><div class="chips">${IMP_BEFORE.map(x => `<button class="chip ${S.impBefore.has(x) ? 'on' : ''}" data-ib="${esc(x)}" aria-pressed="${S.impBefore.has(x)}">${x}</button>`).join('')}</div></div>
    ${spacer}<div class="grp"><button class="btn pri" data-impsave="help" ${S.impWhat.size ? '' : 'disabled'}>Notieren und kurz innehalten</button><button class="btn sec" data-impsave="only" ${S.impWhat.size ? '' : 'disabled'}>Nur notieren</button></div>`,
  impHelp: () => {
    const n = IMP_HELP.length, last = S.impI >= n - 1;
    return `${top('home', 'Schließen', `${S.impI + 1} von ${n + 1}`)}${steps(S.impI + 1, n + 1)}<h1 class="h1">Den Impuls aushalten</h1>
    ${info('Schritt ' + (S.impI + 1) + ' von ' + n, IMP_HELP[S.impI])}
    ${!last ? `<div class="grp"><p class="lbl">Danach kommt</p>${IMP_HELP.slice(S.impI + 1).map((t, k) => `<p class="sub" style="margin:0">${S.impI + k + 2} · ${t}</p>`).join('')}</div>` : ''}
    ${spacer}<button class="btn pri" data-impnext>${last ? 'Weiter' : 'Nächster Schritt'}</button>`;
  },
  impAlt: () => {
    const alts = impAlternatives([...S.impBefore]);
    return `${top('impHelp', 'Zurück', `${IMP_HELP.length + 1} von ${IMP_HELP.length + 1}`)}${steps(4, 4)}<h1 class="h1">Was machst du stattdessen?</h1><p class="sub">Wähle eine kleine Sache. Sie muss nicht perfekt sein.</p>
    <div class="grp">${alts.map(a => rad('impAlt', a, a, S.impAlt === a)).join('')}</div>
    ${info('Gut zu wissen', 'Ein Impuls ist kein Fehler.', 'Er zeigt dir, dass gerade etwas zu viel oder zu wenig ist. Unter „Muster“ siehst du mit der Zeit, wann er oft kommt.')}
    ${spacer}<button class="btn pri" data-impdone>${S.impAlt === CALM_ALT ? 'Ruhe-Ansicht öffnen' : 'Fertig'}</button><button class="btn txt" data-go="home">Überspringen</button>`;
  },

  /* Fokus */
  focus: () => `${top('home', 'Heute')}<h1 class="h1">Fokus starten</h1><p class="sub">Eine Zeit nur für eine Sache. In der App-Version kommen währenddessen keine Erinnerungen.</p>
    <div class="grp"><p class="lbl">Wie lange?</p>${rad('fl', '1', '1 Stunde', S.fl === '1')}${rad('fl', '2', '2 Stunden', S.fl === '2')}${rad('fl', '3', '3 Stunden', S.fl === '3')}</div>
    ${info('Danach', 'Die App fragt einmal, wie der Fokus lief.')}
    ${spacer}<button class="btn pri" data-fstart>Fokus starten</button>`,
  focusOn: () => {
    const f = D.focus; if (!f) return V.focus();
    const pr = Math.min(100, Math.max(0, (now() - f.start) / (f.plannedEnd - f.start) * 100));
    return `${top('home', 'Heute')}<div class="focusc" style="--pr:${pr.toFixed(1)}%"><div class="fh">${svg('hourglass')}Fokus läuft</div><b>bis ${St.hm(f.plannedEnd)}</b><span style="opacity:.85;font-size:15px">${f.distractions.length ? `${f.distractions.length}× abgelenkt, das ist okay` : 'Eine Sache nach der anderen'}</span><div class="tr"><i></i></div></div>
    ${act('warm', 'dis', 'hand-heart', 'Ich wurde abgelenkt', 'Kurz eintragen, dann weiter')}
    ${spacer}<button class="btn sec" data-go="focusDone">Fokus beenden</button>`;
  },
  dis: () => `${top('focusOn', 'Zurück')}<h1 class="h1">Abgelenkt</h1>
    <div class="grp"><p class="lbl">Wodurch? (wenn du magst)</p><div class="chips">${DIS_WHAT.map(x => `<button class="chip ${S.dis.has(x) ? 'on' : ''}" data-d="${x}" aria-pressed="${S.dis.has(x)}">${x}</button>`).join('')}</div></div>
    <div class="grp"><p class="lbl">Wie fühlt sich das an?</p><div class="chips">${DIS_FEEL.map(x => `<button class="chip ${S.dis.has(x) ? 'on' : ''}" data-d="${x}" aria-pressed="${S.dis.has(x)}">${x}</button>`).join('')}</div></div>
    ${spacer}<button class="btn pri" data-dsave>Eintragen und weiter fokussieren</button>`,
  focusDone: () => `${top(D.focus && D.focus.plannedEnd > now() ? 'focusOn' : 'home', 'Zurück')}<h1 class="h1">Wie lief der Fokus?</h1>
    <div class="grp">${['Gut', 'Geht so', 'Schwierig'].map(x => rad('frating', x, x, S.frating === x)).join('')}</div>
    ${spacer}<button class="btn pri" data-fend ${S.frating ? '' : 'disabled'}>Fokus abschließen</button>`,

  /* Statistik */
  /* Muster: was sich über Wochen zeigt (kein „Heute“ – das steht auf der Startseite) */
  stats: () => {
    if (S.per === 'Heute') S.per = 'Woche';
    const from = St.periodStart(S.per);
    const cs = D.all.filter(c => c.ts >= from);
    const is = D.imps.filter(i => i.ts >= from);
    return `<header class="tabhead"><span class="tabic">${svg('chart-spline')}</span><div><h1 class="h1">Muster</h1><p class="sub">Was sich über Wochen und Monate zeigt</p></div></header>
    <div class="seg" role="tablist">${(['Woche', 'Monat', 'Jahr'] as St.Period[]).map(p => `<button data-per="${p}" class="${S.per === p ? 'on' : ''}" role="tab" aria-selected="${S.per === p}">${p}</button>`).join('')}</div>
    ${periodCompare(S.per, from, cs, is)}
    ${cs.length ? '' : `<p class="empty">Noch keine Einträge in diesem Zeitraum. Je öfter du eincheckst, desto mehr Muster werden sichtbar.</p>`}
    ${S.per === 'Woche' ? Vis.weekCircles(cs) + Vis.weekDots(cs)
      : S.per === 'Monat' ? Vis.monthTiles(cs) + Vis.corridor(D.all)
      : Vis.yearPixels(cs)}
    ${Vis.insightTiles(cs, is)}
    ${Vis.spectrum(cs)}
    ${Vis.rhythm(cs)}
    ${Vis.helpDiverging(cs)}
    ${Vis.triggerBubbles(cs)}
    ${Vis.moodField(cs, D.days, from)}
    ${act('', 'wk', 'sparkles', 'Wochenrückblick', 'Deine letzten 7 Tage in fünf Karten')}`;
  },

  /* Tagebuch: alle Einträge, Tag für Tag */
  review: () => {
    const nDays = S.diaryDays;
    const t0 = St.startOfDay();
    const dayDone = D.days.find(d => d.date === St.dayKey(now()));
    const cards: string[] = [];
    let shown = 0;
    for (let k = 0; k < 400 && shown < nDays; k++) {
      const ds = t0 - k * St.DAY, de = ds + St.DAY;
      const cs = D.all.filter(c => c.ts >= ds && c.ts < de), is = D.imps.filter(i => i.ts >= ds && i.ts < de);
      const day = D.days.find(d => d.date === St.dayKey(ds));
      if (k > 0 && !cs.length && !is.length && !day) continue;
      shown++;
      cards.push(diaryDay(ds, cs, is, day, k === 0));
    }
    const older = D.all.some(c => c.ts < t0 - 400 * St.DAY) || cards.length >= nDays;
    return `<header class="tabhead"><span class="tabic">${svg('book-open')}</span><div><h1 class="h1">Tagebuch</h1><p class="sub">Deine Einträge, Tag für Tag</p></div></header>
    ${act('pri', 'ev1', 'sun', dayDone ? 'Tagesabschluss ändern' : 'Heute abschließen', dayDone ? 'Schon gespeichert, du kannst ihn anpassen' : 'Zwei Fragen und kurz reflektieren')}
    ${cards.join('')}
    ${older ? `<button class="btn txt" data-more>Ältere Tage zeigen</button>` : ''}`;
  },
  na: () => {
    const ds = St.startOfDay() - S.naDay * St.DAY, nowH = new Date().getHours();
    const days = [0, 1, 2, 3, 4, 5, 6]; if (!days.includes(S.naDay)) days.push(S.naDay);
    const ok = S.naBlk >= 0 && S.naE > 0;
    return `${top('review', 'Abbrechen')}<h1 class="h1">Nachtragen</h1><p class="sub">Für eine Zeit, die schon vorbei ist.</p>
    <div class="grp"><p style="margin:0;font-weight:600">Welcher Tag?</p><div class="chips c4">${days.map(k => `<button data-naday="${k}" class="${S.naDay === k ? 'on' : ''}" aria-pressed="${S.naDay === k}">${dayLbl(k)}</button>`).join('')}</div></div>
    <div class="grp"><p style="margin:0;font-weight:600">Welche Uhrzeit?</p><div class="chips c5">${BLOCKS.map(([h, l]) => { const fut = S.naDay === 0 && h > nowH; return `<button data-nablk="${h}" class="${S.naBlk === h ? 'on' : ''}" aria-pressed="${S.naBlk === h}" ${fut ? 'disabled' : ''}>${h}–${h + l}</button>`; }).join('')}</div><div class="ends"><span>Uhr</span><span>${St.fmtDate(ds, { weekday: 'long', day: 'numeric', month: 'long' })}</span></div></div>
    ${scale('naE', 'Wie war deine Energie?', S.naE)}
    <div class="grp"><p style="margin:0;font-weight:600">Was war los? <span class="sub" style="font-weight:400">freiwillig</span></p></div>
    ${CATS.map(c => `<div class="grp"><p class="cat">${svg(c[1])}${c[0]}</p><div class="tiles">${c[2].map(x => `<button class="tile ${S.sel.has(x[0]) ? 'on' : ''}" data-t="${esc(x[0])}" aria-pressed="${S.sel.has(x[0])}">${svg(x[1])}${x[0]}</button>`).join('')}</div></div>`).join('')}
    <button class="btn pri" data-nasave ${ok ? '' : 'disabled'}>Speichern</button>`;
  },
  ev1: () => `${top('review', 'Zurück', '1 von 3')}${steps(1, 3)}<h1 class="h1">Dein Tag neigt sich dem Ende zu</h1>
    ${scale('dayHard', 'Wie anstrengend war der Tag?', S.dayHard, '1 = kaum', '5 = sehr')}
    <div class="grp"><p style="margin:0;font-weight:600">Wie hast du dich überwiegend gefühlt?</p>${moodPick('dayMood', S.dayMood)}</div>
    ${spacer}<button class="btn pri" data-go="ev2" ${S.dayHard && S.dayMood ? '' : 'disabled'}>Weiter</button>`,
  ev2: () => `${top('ev1', 'Zurück', '2 von 3')}${steps(2, 3)}<h1 class="h1">Möchtest du kurz reflektieren?</h1><p class="sub">Freiwillig. Was war heute wichtig, und wie bist du damit umgegangen?</p>
    ${reflBox('dayRefl', 'Deine Gedanken zum Tag', S.dayRefl)}
    ${spacer}<button class="btn pri" data-go="ev3">Weiter</button><button class="btn txt" data-go="ev3">Überspringen</button>`,
  ev3: () => {
    const t = today(), e = St.avgEnergy(t);
    const good = t.filter(c => c.helped === 'ja' || c.helped === 'bisschen');
    const has = t.length > 0, ef = Math.round(e);
    const note = !has ? info('Gut zu wissen', 'Heute gibt es keine Einträge zum Vergleichen.', 'Dein Gefühl zählt trotzdem.')
      : S.dayMood <= 2 && ef >= 3 ? info('Gut zu wissen', 'Dein Tag hatte auch gute Momente.', 'Das Gefühl am Abend ist oft schwerer als der ganze Tag.')
        : Math.abs(S.dayMood - ef) <= 1 ? info('Gut zu wissen', 'Dein Gefühl passt gut zu deinen Einträgen.')
          : info('Gut zu wissen', 'Dein Gefühl und deine Einträge sind verschieden.', 'Beides darf so sein. Die Einträge zeigen nur einzelne Momente.');
    return `${top('ev2', 'Zurück', '3 von 3')}${steps(3, 3)}<h1 class="h1">Dein Tag in Kürze</h1>
    <div class="cmp"><div style="background:var(--c)"><small>Dein Gefühl</small>${face(S.dayMood, 44)}<b>${MOODL[S.dayMood]}</b><small>Anstrengung ${S.dayHard} von 5</small></div>
    <div style="background:var(--s);border:1px solid var(--l)"><small>Deine Einträge</small>${has ? `${face(ef, 44)}<b>${MOODL[ef] === 'gemischt' ? 'eher gemischt' : MOODL[ef]}</b><small>Energie Ø ${St.num1(e)} von 5</small>` : '<b>keine</b><small>Heute nicht eingecheckt</small>'}</div></div>
    ${good.length ? `<div class="white"><p class="lbl">Was heute auch passiert ist</p><ul class="list" style="margin-top:8px">${good.slice(0, 4).map(c => `<li><span class="n">${svg('check')}</span><div><small style="color:var(--k);font-size:15px">${St.hm(c.ts)} · „${HELP_LABEL[c.help!]}“ hat ${c.helped === 'ja' ? '' : 'ein bisschen '}geholfen</small></div></li>`).join('')}</ul></div>` : ''}
    ${note}
    ${spacer}<button class="btn pri" data-evdone>Tag speichern</button>`;
  },
  wk: () => {
    const end = now(), from = St.startOfDay(end - 6 * St.DAY), prevFrom = from - 7 * St.DAY;
    const cs = D.all.filter(c => c.ts >= from), prev = D.all.filter(c => c.ts >= prevFrom && c.ts < from);
    const best = St.helpRates(cs)[0];
    const wd = St.busiestWeekday(cs);
    const moments = St.reflections(cs, D.days, from, 50).sort((a, b) => b.face - a.face || b.ts - a.ts);
    const m = moments[0];
    const range = `${St.fmtDate(from, { day: 'numeric', month: 'long' })} bis ${St.fmtDate(end, { day: 'numeric', month: 'long' })}`;
    const st = [
      `<span class="k">${range}</span><span class="big">Deine Woche</span>${face(4, 96, 'rgba(255,255,255,.18)', '#fff')}<span class="k">Tippe, um weiterzugehen</span>`,
      `<span class="k">Du hast eingecheckt</span><span class="big">${cs.length} Mal</span>${wd ? `<span class="mid">Am häufigsten am ${wd}.</span>` : ''}<span class="k">${prev.length ? `In den 7 Tagen davor: ${prev.length} Mal.` : 'Jeder Eintrag zählt.'}</span>${(() => { const n = D.imps.filter(i => i.ts >= from).length; return n ? `<span class="k">Dazu ${n} Impuls${n === 1 ? '' : 'e'} bemerkt.</span>` : ''; })()}`,
      best ? `<span class="k">Am besten geholfen hat dir</span><span class="big">${best.label}</span><span class="mid">in ${best.pct} % der Fälle</span>` : `<span class="k">Was dir hilft</span><span class="mid">Diese Woche hast du noch keine Hilfe bewertet. Das kommt mit der Zeit.</span>`,
      m ? `<span class="k">Ein guter Moment</span><span class="mid">„${esc(m.text)}“</span><span class="k">${St.fmtDate(m.ts, { weekday: 'long' })}${m.day ? '' : ', ' + St.hm(m.ts)}</span>${face(m.face, 64, 'rgba(255,255,255,.18)', '#fff')}` : `<span class="k">Ein guter Moment</span><span class="mid">Diese Woche gibt es noch keine Reflexion. Beim nächsten Check-in kannst du kurz eine schreiben.</span>`,
      null][S.wi];
    return `<div class="top"><button class="back" data-go="stats">${svg('x')}Schließen</button><span class="sub">${S.wi + 1} von 5</span></div><div class="sbar">${[0, 1, 2, 3, 4].map(i => `<i class="${i <= S.wi ? 'on' : ''}"></i>`).join('')}</div>
    ${st ? `<button class="story s${S.wi}" data-wnext>${st}</button>` : `<h1 class="h1">Wie war deine Woche für dich?</h1>${moodPick('weekMood', S.weekMood)}${reflBox('weekRefl', 'Was nimmst du aus dieser Woche mit? (optional)', S.weekRefl)}${spacer}<button class="btn pri" data-wkdone ${S.weekMood ? '' : 'disabled'}>Woche speichern</button>`}`;
  },

  /* Einstellungen */
  settings: () => {
    const r = (t: string, s: string | null, c: string, cls = '') => `<div class="r ${cls}"><div>${t}${s ? `<small>${s}</small>` : ''}</div>${c}</div>`;
    const val = (t: string, attr: string) => `<button class="val" ${attr}>${t}${svg('chevron-right')}</button>`;
    return `<h1 class="h1">Einstellungen</h1>
    <p class="lbl">Profil</p><div class="set">${r('Mit Namen ansprechen', null, sw('useName', S.set.useName, 'Mit Namen ansprechen'))}${S.set.useName ? r('Name', null, `<input class="field" data-in="name" value="${esc(S.set.name)}" placeholder="Dein Name" maxlength="40" aria-label="Name" style="max-width:55%">`) : ''}</div>
    <p class="lbl">Erinnerungen</p><div class="set">${r('Erinnerungen', 'Kommen mit der App-Version', sw('remOn', S.set.remOn, 'Erinnerungen'))}${r('Wie oft', null, val(S.set.rem === '0' ? 'nur selbst' : 'alle ' + S.set.rem + ' Std', 'data-remcycle'))}${r('Zeitfenster', 'Außerhalb davon ist Ruhe', '<span class="sub">9 – 20 Uhr</span>')}${r('Am Wochenende', null, sw('weekend', S.set.weekend, 'Am Wochenende'))}</div>
    <p class="lbl">Ruhe-Ansicht</p><div class="set">${r('Sanfter Klang', 'Kalimba-Ton beim Atmen', sw('sound', S.set.sound, 'Sanfter Klang'))}${r('Bewegung', 'Atemkreis animieren', sw('motion', S.set.motion, 'Bewegung'))}</div>
    <p class="lbl">Deine Daten</p><div class="set">${r('Sicherung speichern', 'Alle Daten als Datei (JSON)', val('Speichern', 'data-expjson'))}${r('Tabelle exportieren', 'Check-ins als CSV, z. B. für Excel', val('CSV', 'data-expcsv'))}${r('Sicherung laden', 'Ersetzt die Daten auf diesem Gerät', val('Laden', 'data-imp'))}${r('Alles löschen', null, val('Löschen', 'data-go="del"'))}</div>
    <input type="file" id="impfile" accept="application/json,.json" class="hidden">
    ${S.importErr ? `<div class="info" role="alert"><div class="ih">${svg('info')}Sicherung</div><b>${esc(S.importErr)}</b></div>` : ''}
    <p class="lbl">Über Pegel</p><div class="set">${r('Auf den Home-Bildschirm', isStandalone() ? 'Ist schon installiert' : 'Wichtig, damit deine Daten sicher bleiben', isStandalone() ? '' : val('Anleitung', 'data-go="install"'))}${r('Datenschutz und Hinweise', null, val('Lesen', 'data-go="about"'))}</div>
    <p class="sub" style="font-size:13px;text-align:center">Pegel ${__VERSION__} · Testversion</p>`;
  },
  install: () => {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    return `${top('settings', 'Zurück')}<h1 class="h1">Auf den Home-Bildschirm</h1>
    <p class="sub">Dann öffnet sich Pegel wie eine App, funktioniert ohne Internet, und ${ios ? 'iOS' : 'dein Handy'} löscht deine Daten nicht von selbst.</p>
    <div class="white"><p class="lbl">${ios ? 'iPhone (Safari)' : 'Android (Chrome)'}</p><ul class="list" style="margin-top:10px">${(ios
      ? [['1', 'Unten auf das Teilen-Symbol tippen', 'Das Quadrat mit dem Pfeil nach oben'], ['2', '„Zum Home-Bildschirm“ wählen', 'Eventuell etwas nach unten scrollen'], ['3', '„Hinzufügen“ tippen', 'Ab jetzt Pegel immer über das Symbol öffnen']]
      : [['1', 'Oben rechts auf die drei Punkte tippen', ''], ['2', '„Zum Startbildschirm hinzufügen“ oder „App installieren“', ''], ['3', 'Bestätigen', 'Ab jetzt Pegel immer über das Symbol öffnen']]
    ).map(x => `<li><span class="n">${x[0]}</span><div><b>${x[1]}</b>${x[2] ? `<small>${x[2]}</small>` : ''}</div></li>`).join('')}</ul></div>
    ${info('Gut zu wissen', 'Die Daten im Browser und in der Home-Bildschirm-App sind getrennt.', 'Auf dem iPhone siehst du in der App also nicht, was du vorher im Browser eingetragen hast. Mit „Sicherung speichern“ und „Sicherung laden“ kannst du sie übertragen.')}`;
  },
  about: () => `${top('settings', 'Zurück')}<h1 class="h1">Datenschutz und Hinweise</h1>
    <ul class="list">
     <li><span class="n">${svg('lock-keyhole')}</span><div><b>Nur auf diesem Gerät</b><small>Alles, was du einträgst, liegt nur in der Datenbank dieses Browsers. Es gibt kein Konto, keinen Server, keine Werbung und keine Analyse.</small></div></li>
     <li><span class="n">${svg('shield-check')}</span><div><b>Keine Verbindungen nach außen</b><small>Die App lädt nur ihre eigenen Dateien, auch die Schrift. Das ist technisch festgelegt.</small></div></li>
     <li><span class="n">${svg('download')}</span><div><b>Du hast die Kontrolle</b><small>Sicherung speichern, Tabelle exportieren oder alles löschen findest du in den Einstellungen.</small></div></li>
     <li><span class="n">${svg('info')}</span><div><b>Sicherungsdateien</b><small>Die Datei ist nicht verschlüsselt. Bewahre sie so auf wie ein Tagebuch.</small></div></li>
    </ul>
    ${info('Wichtig', 'Pegel ist eine Alltagshilfe, keine Therapie.', 'Die App stellt keine Diagnosen. Wenn es dir dauerhaft schlecht geht, sprich mit einer Ärztin, einem Arzt oder einer Beratungsstelle.')}
    <p class="sub" style="font-size:13px">Icons: Lucide (ISC-Lizenz). Schrift: Nunito (SIL Open Font License). „Pegel“ ist ein Arbeitstitel.</p>`,
  del: () => `${top('settings', 'Abbrechen')}<h1 class="h1">Alles löschen?</h1>
    ${info('Achtung', 'Alle Check-ins, Reflexionen, Tage und Einstellungen auf diesem Gerät werden gelöscht.', 'Das lässt sich nicht rückgängig machen. Wenn du sie behalten willst, speichere vorher eine Sicherung.')}
    ${spacer}<button class="btn sec" data-expjson>Vorher Sicherung speichern</button><button class="btn danger" data-delall>Ja, alles löschen</button>`,
  imp: () => {
    const b = S.pendingImport!;
    return `${top('settings', 'Abbrechen')}<h1 class="h1">Sicherung laden?</h1>
    <div class="white"><p class="lbl">In der Datei</p><p style="margin:6px 0 0">${b.checkins.length} Check-ins, ${(b.impulses ?? []).length} Impulse, ${b.days.length} Tage, ${b.weeks.length} Wochen<br><small class="sub">gespeichert am ${St.fmtDate(Date.parse(b.exportedAt) || 0, { day: 'numeric', month: 'long', year: 'numeric' })}</small></p></div>
    ${info('Achtung', 'Die Daten auf diesem Gerät werden durch die Sicherung ersetzt.')}
    ${spacer}<button class="btn pri" data-impok>Sicherung laden</button>`;
  }
};

/* ---------------- Darstellung ---------------- */
let timer: number | undefined, tick: number | undefined, ac: AudioContext | null = null, ph = 0, toastT: number | undefined;
const notes = [523.25, 587.33, 659.25, 783.99, 880];
function chime() {
  if (!ac) return;
  try {
    const t = ac.currentTime, f = notes[Math.floor(Math.random() * notes.length)];
    ([[1, 0.12], [4.0, 0.02]] as const).forEach(([m, g]) => {
      const o = ac!.createOscillator(), gn = ac!.createGain();
      o.type = 'sine'; o.frequency.value = f * m;
      gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g, t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
      o.connect(gn).connect(ac!.destination); o.start(t); o.stop(t + 2.3);
    });
  } catch { /* Ton ist optional */ }
}
function audioOn() { try { ac ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); ac.resume(); } catch { /* ohne Ton */ } }
/* Atem-Kreis: Ring füllt sich in einer Minute, Herz in der Mitte, innerer Kreis atmet (8 s) */
let calmStart = 0;
const CALM_MS = 60000;
const calmDone = () => now() - calmStart >= CALM_MS;
function breathRing() {
  const el = (now() - calmStart) / 1000, r = 104, C = 2 * Math.PI * r, done = calmDone();
  return `<div class="ring ${S.set.motion ? '' : 'still'} ${done ? 'done' : ''}" id="ring" style="--d:-${Math.min(el, 59.99).toFixed(2)}s;--b:-${(el % 8).toFixed(2)}s" aria-hidden="true">
    <svg viewBox="0 0 240 240"><circle cx="120" cy="120" r="${r}" fill="none" stroke="#2c393d" stroke-width="6"/>
    <circle class="prog" cx="120" cy="120" r="${r}" fill="none" stroke="#9fc4b4" stroke-width="6" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${done ? 0 : C.toFixed(1)}" transform="rotate(-90 120 120)" style="--c:${C.toFixed(1)}"/>
    <g class="knob"><circle cx="120" cy="${120 - r}" r="9" fill="#1b2326" stroke="#9fc4b4" stroke-width="4"/></g></svg>
    <span class="core">${svg('heart')}</span><span class="spark s1"></span><span class="spark s2"></span><span class="spark s3"></span><span class="spark s4"></span></div>
    <p class="sub center" id="phase" aria-live="polite" style="font-size:16px">${done ? 'Geschafft. Eine Minute nur für dich.' : 'Einatmen …'}</p>`;
}
function breathLoop() {
  clearInterval(timer); ph = 0;
  if (calmDone()) return;
  timer = window.setInterval(() => {
    const e = document.getElementById('phase'), ring = document.getElementById('ring');
    if (!e || !ring) { clearInterval(timer); return; }
    if (calmDone()) {
      clearInterval(timer);
      ring.classList.add('done', 'celebrate');
      e.textContent = 'Geschafft. Eine Minute nur für dich.';
      document.querySelector('[data-again]')?.classList.remove('hidden');
      if (S.set.sound) { chime(); setTimeout(chime, 350); }
      return;
    }
    const p = Math.floor((now() - calmStart) / 4000) % 2;
    if (p !== ph) { ph = p; e.textContent = ph ? 'Ausatmen …' : 'Einatmen …'; if (S.set.sound) chime(); }
  }, 250);
}

function render() {
  const v = S.v;
  const dark = DARK.includes(v);
  app.className = 'scr' + (dark ? ' dark' : '');
  document.body.classList.toggle('dark', dark);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#1b2326' : '#f4f2ee');
  app.innerHTML = `<main class="body ${NAVV.includes(v) ? 'nb' : ''}">${V[v]()}</main>${NAVV.includes(v) ? nav(v) : ''}${S.toast ? `<div class="toast" role="status">${esc(S.toast)}${S.undoId ? '<button class="undo" data-undo>Rückgängig</button>' : ''}</div>` : ''}`;
  if (v === 'calm') breathLoop(); else clearInterval(timer);
  clearInterval(tick);
  if (v === 'focusOn') tick = window.setInterval(() => { if (D.focus && D.focus.plannedEnd <= now()) go('focusDone'); else render(); }, 30000);
  if (S.toast) { clearTimeout(toastT); toastT = window.setTimeout(() => { S.toast = ''; S.undoId = 0; app.querySelector('.toast')?.remove(); }, S.undoId ? 6000 : 3500); }
}

async function load() {
  [D.all, D.days, D.weeks, D.focus, D.imps] = await Promise.all([DB.allCheckIns(), DB.allDays(), DB.allWeeks(), DB.activeFocus().then(f => f ?? null), DB.allImpulses()]);
  D.focusToday = (await DB.focusSince(St.startOfDay())).length;
}

/* Updates: neue Version wird im Hintergrund geladen und beim nächsten ruhigen Moment
   (Wechsel auf eine Hauptseite) aktiviert – nie mitten in einem Check-in. */
let updateReady = false;
const updateSW = registerSW({
  onNeedRefresh() { updateReady = true; if (NAVV.includes(S.v)) updateSW(true); },
  onRegisteredSW(_url, r) {
    if (!r) return;
    const check = () => r.update().catch(() => { });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 30 * 60000);
  }
});

async function go(v: string, toast = '') {
  if (updateReady && NAVV.includes(v)) { updateSW(true); return; }
  if (v === 'calmH') { S.from = 'home'; v = 'calm'; }
  if (v === 'calmF') { S.from = 'flow'; v = 'calm'; }
  if (v === 'calm' && S.v !== 'calm') calmStart = now();
  if (v === 'wk' && S.v !== 'wk') { S.wi = 0; S.weekMood = 0; S.weekRefl = ''; }
  if (v === 'ev1' && !S.v.startsWith('ev')) {
    const d = D.days.find(x => x.date === St.dayKey(now()));
    S.dayHard = d?.hard ?? 0; S.dayMood = d?.mood ?? 0; S.dayRefl = d?.refl ?? '';
  }
  if (v === 'focusDone') S.frating = '';
  if (v === 'imp1' && !S.v.startsWith('imp')) { S.impWhat = new Set(); S.impBefore = new Set(); S.impAlt = ''; S.impI = 0; S.impId = 0; }
  if (v !== 'settings') S.importErr = '';
  await load();
  if (v === 'home' && !S.energyDirty) S.energy = 0;
  if (!toast) S.undoId = 0;
  S.toast = toast; S.v = v; render();
  app.querySelector('.body')?.scrollTo(0, 0);
  (app.querySelector('h1') as HTMLElement | null)?.setAttribute('tabindex', '-1');
}

async function gaugeSave(n: number) {
  const id = await DB.addCheckIn({ ts: now(), kind: 'energy', triggers: [], energyAfter: n });
  await go('home', `Energie ${n} eingetragen.`); S.undoId = Number(id); render();
}
app.addEventListener('keydown', e => {
  const g = (e.target as Element).closest?.('[data-gauge]') as SVGGElement | null;
  if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); gaugeSave(+g.dataset.gauge!); }
});

async function saveSet() { await DB.saveSettings(S.set); }
function resetFlow() { S.sel = new Set(); S.why = ''; S.when = 'later'; S.i = 0; S.helped = null; S.before = 0; S.after = 0; S.refl = ''; S.reflOpen = false; }

/* ---------------- Eingaben ---------------- */
app.addEventListener('click', async e => {
  const pt = (e.target as Element).closest('[data-pt]') as SVGGElement | null;
  if (pt) {
    const q = pointInfo(+pt.dataset.pt!), el = document.getElementById('ptinfo');
    if (q && el) el.textContent = S.per === 'Heute' ? `${St.hm(q.ts)} · Energie ${q.e} · ${q.label}` : `${St.fmtDate(q.ts, { weekday: 'short', day: 'numeric', month: 'numeric' })} · Energie Ø ${St.num1(q.e)} · ${q.label}`;
    return;
  }
  const di = (e.target as Element).closest('[data-dinfo]') as HTMLElement | null;
  if (di) { const c = di.closest('.vis')?.querySelector('.dinfo'); if (c) c.textContent = di.dataset.dinfo!; return; }
  const g = (e.target as Element).closest('[data-gauge]') as SVGGElement | null;
  if (g) { await gaugeSave(+g.dataset.gauge!); return; }
  const t = (e.target as HTMLElement).closest('button'); if (!t || t.disabled) return;
  if ('undo' in t.dataset) { if (S.undoId) await DB.deleteCheckIn(S.undoId); S.undoId = 0; await go(S.v, 'Entfernt.'); return; }
  const d = t.dataset;
  if (d.go) { await go(d.go); return; }
  if (d.sc) {
    const n = +d.n!;
    if (d.sc === 'energy') { S.energy = n; S.energyDirty = true; }
    else if (d.sc === 'after') S.after = n;
    else if (d.sc === 'dayHard') S.dayHard = n;
    else if (d.sc === 'naE') S.naE = n;
    else if (d.sc === 'dayMood') S.dayMood = n;
    else if (d.sc === 'weekMood') S.weekMood = n;
  }
  else if (d.iw) { S.impWhat.has(d.iw) ? S.impWhat.delete(d.iw) : S.impWhat.add(d.iw); }
  else if (d.ib) { S.impBefore.has(d.ib) ? S.impBefore.delete(d.ib) : S.impBefore.add(d.ib); }
  else if (d.impsave) {
    S.impId = Number(await DB.addImpulse({ ts: now(), what: [...S.impWhat], before: [...S.impBefore] }));
    if (d.impsave === 'only') { await load(); await go('home', `Notiert. Heute dein ${impsToday().length}. Impuls.`); return; }
    S.impI = 0; S.impAlt = ''; await go('impHelp'); return;
  }
  else if ('impnext' in d) { if (S.impI < IMP_HELP.length - 1) S.impI++; else { await go('impAlt'); return; } }
  else if ('impdone' in d) {
    const i = (await DB.allImpulses()).find(x => x.id === S.impId);
    if (i && S.impAlt) { i.alt = S.impAlt; await DB.putImpulse(i); }
    if (S.impAlt === CALM_ALT) { await go('calmH'); return; }
    await go('home', 'Gespeichert. Du hast den Impuls bemerkt.'); return;
  }
  else if (d.t) { S.sel.has(d.t) ? S.sel.delete(d.t) : S.sel.add(d.t); }
  else if (d.na !== undefined) { S.naDay = +d.na; S.naBlk = -1; S.naE = 0; S.sel = new Set(); await go('na'); return; }
  else if (d.naday !== undefined) { S.naDay = +d.naday; if (S.naDay === 0 && S.naBlk > new Date().getHours()) S.naBlk = -1; }
  else if (d.nablk !== undefined) { S.naBlk = +d.nablk; }
  else if ('nasave' in d) {
    const b = BLOCKS.find(x => x[0] === S.naBlk)!, ds = St.startOfDay() - S.naDay * St.DAY;
    const start = new Date(ds); start.setHours(b[0]);
    const ts = Math.min(start.getTime() + b[1] * 1800000, now());
    await DB.addCheckIn({ ts, kind: S.sel.size ? 'flow' : 'energy', triggers: [...S.sel], energyAfter: S.naE, late: b[1] });
    S.sel = new Set(); await load(); await go('review', 'Nachgetragen.'); return;
  }
  else if (d.r) {
    const k = d.r, val = d.val!;
    if (k === 'useName') { S.set.useName = val === 'ja'; await saveSet(); }
    else if (k === 'rem') { S.set.rem = val as Settings['rem']; await saveSet(); }
    else if (k === 'why') S.why = val;
    else if (k === 'when') S.when = val as 'today' | 'later';
    else if (k === 'helped') S.helped = val as Helped;
    else if (k === 'fl') S.fl = val;
    else if (k === 'frating') S.frating = val;
    else if (k === 'impAlt') S.impAlt = val;
  }
  else if ('onbdone' in d) { S.set.onboarded = true; await saveSet(); navigator.storage?.persist?.().catch(() => { }); await go('home'); return; }
  else if ('esave' in d) {
    await DB.addCheckIn({ ts: now(), kind: 'energy', triggers: [], energyAfter: S.energy });
    S.energyDirty = false; await go('home', `Energie ${S.energy} gespeichert.`); return;
  }
  else if ('energyonly' in d) { S.from = 'energy'; S.after = S.energy || 0; await go('ask'); return; }
  else if ('start' in d) {
    const plan = S.sel.has(PLAN), sens = [...S.sel].some(x => SENS.includes(x));
    S.help = plan ? S.when : sens ? 'sens' : 'gen';
    S.i = 0; S.helped = null; S.before = S.energy || lastEnergy(); S.after = 0; S.from = 'flow';
    await go('help'); return;
  }
  else if ('next' in d) { if (S.i < HELP[S.help].length - 1) S.i++; else { await go('ask'); return; } }
  else if ('snd' in d) { S.set.sound = !S.set.sound; if (S.set.sound) { audioOn(); chime(); } await saveSet(); }
  else if ('again' in d) { calmStart = now(); }
  else if ('calmclose' in d) { await go(S.from === 'flow' ? 'help' : 'home'); return; }
  else if ('reflopen' in d) { S.reflOpen = true; render(); (document.getElementById('ta-refl') as HTMLTextAreaElement | null)?.focus(); return; }
  else if ('save' in d) {
    const en = S.from === 'energy';
    const c: CheckIn = en
      ? { ts: now(), kind: 'energy', triggers: [], energyAfter: S.after }
      : { ts: now(), kind: 'flow', triggers: [...S.sel], why: S.why, when: S.sel.has(PLAN) ? S.when : undefined, help: S.help, helped: S.helped!, energyBefore: S.before, energyAfter: S.after, refl: S.refl.trim() ? S.refl.trim().slice(0, 400) : undefined };
    await DB.addCheckIn(c);
    resetFlow(); S.energyDirty = false;
    await go('home', en ? 'Energie gespeichert.' : 'Gespeichert. Gut, dass du eingecheckt hast.'); return;
  }
  else if ('fstart' in d) {
    const start = now();
    await DB.putFocus({ start, plannedEnd: start + +S.fl * 3600000, distractions: [] });
    await go('focusOn'); return;
  }
  else if (d.d) { S.dis.has(d.d) ? S.dis.delete(d.d) : S.dis.add(d.d); }
  else if ('dsave' in d) {
    if (D.focus) { D.focus.distractions.push({ ts: now(), tags: [...S.dis] }); await DB.putFocus(D.focus); }
    S.dis = new Set(); await go('focusOn', "Eingetragen. Weiter geht's."); return;
  }
  else if ('fend' in d) {
    if (D.focus) { D.focus.end = Math.min(now(), D.focus.plannedEnd); D.focus.rating = S.frating; await DB.putFocus(D.focus); }
    await go('home', 'Fokus abgeschlossen.'); return;
  }
  else if (d.per) { S.per = d.per as St.Period; }
  else if ('more' in d) { S.diaryDays += 14; }
  else if ('wnext' in d) { S.wi = Math.min(4, S.wi + 1); }
  else if ('evdone' in d) {
    await DB.putDay({ date: St.dayKey(now()), ts: now(), hard: S.dayHard, mood: S.dayMood, refl: S.dayRefl.trim().slice(0, 400) });
    await go('review', 'Tag gespeichert. Schlaf gut.'); return;
  }
  else if ('wkdone' in d) {
    await DB.putWeek({ weekStart: St.dayKey(St.startOfWeek()), ts: now(), mood: S.weekMood, refl: S.weekRefl.trim().slice(0, 400) });
    S.wi = 0; await go('stats', 'Woche gespeichert.'); return;
  }
  else if (d.sw) {
    const k = d.sw as 'useName' | 'remOn' | 'weekend' | 'sound' | 'motion';
    S.set[k] = !S.set[k];
    if (k === 'sound' && S.set.sound) audioOn();
    await saveSet();
  }
  else if ('remcycle' in d) { S.set.rem = ({ '2': '4', '4': '0', '0': '2' } as const)[S.set.rem]; await saveSet(); }
  else if ('expjson' in d) { await downloadJSON(await DB.exportAll()); return; }
  else if ('expcsv' in d) { await downloadCSV(await DB.allCheckIns(), await DB.allImpulses()); return; }
  else if ('imp' in d) { (document.getElementById('impfile') as HTMLInputElement).click(); return; }
  else if ('impok' in d) {
    await DB.importAll(S.pendingImport!); S.pendingImport = null;
    S.set = await DB.loadSettings(); await go('home', 'Sicherung geladen.'); return;
  }
  else if ('delall' in d) {
    await DB.deleteAll(); S.set = { ...DB.DEFAULT_SETTINGS }; resetFlow();
    await go('o1', 'Alle Daten wurden gelöscht.'); return;
  }
  render();
});

app.addEventListener('input', e => {
  const el = e.target as HTMLInputElement | HTMLTextAreaElement;
  if (el.dataset.in === 'name') { S.set.name = el.value.slice(0, 40); saveSet(); }
  const k = el.dataset.ta as 'refl' | 'dayRefl' | 'weekRefl' | undefined;
  if (k) { S[k] = el.value.slice(0, 400); const c = document.getElementById('cnt-' + k); if (c) c.textContent = S[k].length + ' / 400'; }
});

app.addEventListener('change', async e => {
  const el = e.target as HTMLInputElement;
  if (el.id !== 'impfile' || !el.files?.[0]) return;
  try { S.pendingImport = await readBackupFile(el.files[0]); await go('imp'); }
  catch (err) { S.importErr = (err as Error).message || 'Die Datei konnte nicht gelesen werden.'; render(); }
});

// Wenn die App wieder geöffnet wird: Daten neu laden (z. B. Fokus ist inzwischen vorbei)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && NAVV.concat('focusOn').includes(S.v)) go(S.v); });

/* ---------------- Start ---------------- */
(async () => {
  try {
    S.set = await DB.loadSettings();
    await go(S.set.onboarded ? 'home' : 'o1');
  } catch {
    app.innerHTML = `<main class="body"><h1 class="h1">Pegel kann hier nicht speichern</h1><p class="sub">Der Browser erlaubt keine lokale Datenbank. Das passiert oft im privaten Modus. Öffne Pegel bitte in einem normalen Fenster.</p></main>`;
  }
})();
