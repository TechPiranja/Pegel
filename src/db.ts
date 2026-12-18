// Lokale Datenbank (IndexedDB). Es gibt keinen Server: nichts verlässt das Gerät.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export type Helped = 'ja' | 'bisschen' | 'nein';
export type HelpKey = 'later' | 'today' | 'sens' | 'gen';

export interface CheckIn {
  id?: number;
  ts: number;                 // Zeitpunkt (ms)
  kind: 'flow' | 'energy';    // voller Check-in oder nur Energie
  triggers: string[];         // „Was ist los?“
  why?: string;
  when?: 'today' | 'later';
  help?: HelpKey;
  helped?: Helped;
  energyBefore?: number;      // 1–5
  energyAfter: number;        // 1–5
  late?: number;              // nachgetragen: Länge des Stundenblocks (h), ts = Blockmitte
  refl?: string;              // max. 400 Zeichen
}
// Impuls: flüchten wollen, zum Handy greifen – unabhängig von der Energie
export interface Impulse {
  id?: number;
  ts: number;
  what: string[];             // was wolltest du tun?
  before: string[];           // was war davor? (optional)
  alt?: string;               // gewählte Alternative
}
export interface DayEntry { date: string; ts: number; hard: number; mood: number; refl: string }
export interface WeekEntry { weekStart: string; ts: number; mood: number; refl: string }
export interface Focus {
  id?: number;
  start: number;
  plannedEnd: number;
  end?: number;
  distractions: { ts: number; tags: string[] }[];
  rating?: string;            // „Wie lief der Fokus?“
}
export interface Settings {
  onboarded: boolean;
  name: string;
  useName: boolean;
  rem: '2' | '4' | '0';
  remOn: boolean;
  weekend: boolean;
  sound: boolean;
  motion: boolean;
}
export const DEFAULT_SETTINGS: Settings = {
  onboarded: false, name: '', useName: true, rem: '2', remOn: true, weekend: false, sound: false, motion: true
};

interface PegelDB extends DBSchema {
  checkins: { key: number; value: CheckIn; indexes: { ts: number } };
  days: { key: string; value: DayEntry };
  weeks: { key: string; value: WeekEntry };
  focus: { key: number; value: Focus; indexes: { start: number } };
  impulses: { key: number; value: Impulse; indexes: { ts: number } };
  kv: { key: string; value: unknown };
}

let dbp: Promise<IDBPDatabase<PegelDB>> | null = null;
export function db() {
  dbp ??= openDB<PegelDB>('pegel', 2, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
      const c = d.createObjectStore('checkins', { keyPath: 'id', autoIncrement: true });
      c.createIndex('ts', 'ts');
      d.createObjectStore('days', { keyPath: 'date' });
      d.createObjectStore('weeks', { keyPath: 'weekStart' });
      const f = d.createObjectStore('focus', { keyPath: 'id', autoIncrement: true });
      f.createIndex('start', 'start');
      d.createObjectStore('kv');
      }
      if (oldVersion < 2) {
        const i = d.createObjectStore('impulses', { keyPath: 'id', autoIncrement: true });
        i.createIndex('ts', 'ts');
      }
    }
  });
  return dbp;
}

export async function loadSettings(): Promise<Settings> {
  const s = (await (await db()).get('kv', 'settings')) as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) };
}
export async function saveSettings(s: Settings) { await (await db()).put('kv', s, 'settings'); }

export async function addCheckIn(c: CheckIn) { return (await db()).add('checkins', c); }
export async function deleteCheckIn(id: number) { await (await db()).delete('checkins', id); }
export async function checkInsSince(from: number, to = Infinity): Promise<CheckIn[]> {
  return (await db()).getAllFromIndex('checkins', 'ts', IDBKeyRange.bound(from, to === Infinity ? Number.MAX_SAFE_INTEGER : to));
}
export async function allCheckIns() { return (await db()).getAll('checkins'); }

export async function putDay(d: DayEntry) { await (await db()).put('days', d); }
export async function getDay(date: string) { return (await db()).get('days', date); }
export async function allDays() { return (await db()).getAll('days'); }
export async function putWeek(w: WeekEntry) { await (await db()).put('weeks', w); }
export async function allWeeks() { return (await db()).getAll('weeks'); }

export async function putFocus(f: Focus) { return (await db()).put('focus', f); }
export async function activeFocus(): Promise<Focus | undefined> {
  const all = await (await db()).getAll('focus');
  return all.find(f => f.end === undefined);
}
export async function focusSince(from: number) {
  return (await db()).getAllFromIndex('focus', 'start', IDBKeyRange.lowerBound(from));
}

export async function addImpulse(i: Impulse) { return (await db()).add('impulses', i); }
export async function putImpulse(i: Impulse) { return (await db()).put('impulses', i); }
export async function allImpulses() { return (await db()).getAll('impulses'); }

/* ---------- Export / Import / Löschen ---------- */
export interface Backup {
  app: 'pegel'; version: 1; exportedAt: string;
  settings: Settings; checkins: CheckIn[]; days: DayEntry[]; weeks: WeekEntry[]; focus: Focus[]; impulses?: Impulse[];
}
export async function exportAll(): Promise<Backup> {
  const d = await db();
  return {
    app: 'pegel', version: 1, exportedAt: new Date().toISOString(),
    settings: await loadSettings(),
    checkins: await d.getAll('checkins'), days: await d.getAll('days'),
    weeks: await d.getAll('weeks'), focus: await d.getAll('focus'),
    impulses: await d.getAll('impulses')
  };
}

// Prüft eine Sicherungsdatei streng, bevor etwas überschrieben wird.
export function validateBackup(x: unknown): Backup {
  const fail = (m: string): never => { throw new Error(m); };
  if (!x || typeof x !== 'object') fail('Keine gültige Datei.');
  const b = x as Record<string, unknown>;
  if (b.app !== 'pegel' || b.version !== 1) fail('Das ist keine Pegel-Sicherung.');
  for (const k of ['checkins', 'days', 'weeks', 'focus']) if (!Array.isArray(b[k])) fail('Die Datei ist unvollständig.');
  const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const str = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
  const strArr = (v: unknown) => Array.isArray(v) && v.length <= 50 && v.every(s => str(s, 100));
  (b.checkins as unknown[]).forEach(c0 => {
    const c = c0 as Record<string, unknown>;
    if (!num(c.ts, 0, 1e14) || !num(c.energyAfter, 1, 5) || !strArr(c.triggers) || (c.refl !== undefined && !str(c.refl, 400))) fail('Ein Check-in in der Datei ist fehlerhaft.');
  });
  (b.days as unknown[]).forEach(d0 => {
    const d = d0 as Record<string, unknown>;
    if (!str(d.date, 10) || !num(d.hard, 1, 5) || !num(d.mood, 1, 5) || !str(d.refl, 400)) fail('Ein Tag in der Datei ist fehlerhaft.');
  });
  (b.weeks as unknown[]).forEach(w0 => {
    const w = w0 as Record<string, unknown>;
    if (!str(w.weekStart, 10) || !num(w.mood, 1, 5) || !str(w.refl, 400)) fail('Eine Woche in der Datei ist fehlerhaft.');
  });
  (b.focus as unknown[]).forEach(f0 => {
    const f = f0 as Record<string, unknown>;
    if (!num(f.start, 0, 1e14) || !num(f.plannedEnd, 0, 1e14) || !Array.isArray(f.distractions)) fail('Ein Fokus in der Datei ist fehlerhaft.');
  });
  if (b.impulses !== undefined) {
    if (!Array.isArray(b.impulses)) fail('Die Datei ist unvollständig.');
    (b.impulses as unknown[]).forEach(i0 => {
      const i = i0 as Record<string, unknown>;
      if (!num(i.ts, 0, 1e14) || !strArr(i.what) || !strArr(i.before) || (i.alt !== undefined && !str(i.alt, 100))) fail('Ein Impuls in der Datei ist fehlerhaft.');
    });
  }
  return b as unknown as Backup;
}

export async function importAll(b: Backup) {
  const d = await db();
  const tx = d.transaction(['checkins', 'days', 'weeks', 'focus', 'impulses', 'kv'], 'readwrite');
  await Promise.all([tx.objectStore('checkins').clear(), tx.objectStore('days').clear(), tx.objectStore('weeks').clear(), tx.objectStore('focus').clear(), tx.objectStore('impulses').clear()]);
  for (const x of b.impulses ?? []) await tx.objectStore('impulses').put(x);
  for (const c of b.checkins) await tx.objectStore('checkins').put(c);
  for (const x of b.days) await tx.objectStore('days').put(x);
  for (const x of b.weeks) await tx.objectStore('weeks').put(x);
  for (const x of b.focus) await tx.objectStore('focus').put(x);
  await tx.objectStore('kv').put({ ...DEFAULT_SETTINGS, ...b.settings, onboarded: true }, 'settings');
  await tx.done;
}

export async function deleteAll() {
  const d = await db();
  const tx = d.transaction(['checkins', 'days', 'weeks', 'focus', 'impulses', 'kv'], 'readwrite');
  await Promise.all(['checkins', 'days', 'weeks', 'focus', 'impulses', 'kv'].map(s => tx.objectStore(s as 'kv').clear()));
  await tx.done;
}
