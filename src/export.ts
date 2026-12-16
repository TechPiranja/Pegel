// Export als Datei. Auf dem Handy über das Teilen-Menü, sonst als Download.
import type { Backup, CheckIn, Impulse } from './db';
import { validateBackup } from './db';
import { HELP_LABEL, HELPED_LABEL } from './content';
import { dayKey, hm } from './stats';

async function deliver(name: string, type: string, text: string) {
  const file = new File([text], name, { type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (matchMedia('(pointer:coarse)').matches && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: name }); return; }
    catch (e) { if ((e as DOMException).name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function downloadJSON(b: Backup) {
  await deliver(`pegel-sicherung-${dayKey(Date.now())}.json`, 'application/json', JSON.stringify(b, null, 1));
}

// CSV für Excel (Semikolon, BOM). Zellen, die mit = + - @ beginnen, werden entschärft (Formel-Injektion).
const cell = (v: unknown) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export async function downloadCSV(cs: CheckIn[], is: Impulse[] = []) {
  const head = ['Datum', 'Uhrzeit', 'Art', 'Was war los', 'Warum / davor', 'Wann', 'Hilfe / stattdessen', 'Hat geholfen', 'Energie vorher', 'Energie nachher', 'Reflexion'];
  const rows = [...cs.map(c => ({ ts: c.ts, c })), ...is.map(i => ({ ts: i.ts, i }))].sort((a, b) => a.ts - b.ts).map(x => 'i' in x ? [
    dayKey(x.ts), hm(x.ts), 'Impuls', x.i.what.join(', '), x.i.before.join(', '), '', x.i.alt ?? '', '', '', '', ''
  ] : (c => [
    dayKey(c.ts), hm(c.ts), c.kind === 'energy' ? 'Nur Energie' : 'Check-in', c.triggers.join(', '), c.why, c.when === 'today' ? 'heute' : c.when === 'later' ? 'später' : '',
    c.help ? HELP_LABEL[c.help] : '', c.helped ? HELPED_LABEL[c.helped] : '', c.energyBefore, c.energyAfter, c.refl
  ])(x.c));
  const text = '﻿' + [head, ...rows].map(r => r.map(cell).join(';')).join('\r\n');
  await deliver(`pegel-eintraege-${dayKey(Date.now())}.csv`, 'text/csv', text);
}

export async function readBackupFile(f: File): Promise<Backup> {
  if (f.size > 20 * 1024 * 1024) throw new Error('Die Datei ist zu groß.');
  let data: unknown;
  try { data = JSON.parse(await f.text()); } catch { throw new Error('Die Datei ist keine gültige Sicherung.'); }
  return validateBackup(data);
}
