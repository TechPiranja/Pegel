// Inhalte aus Prototyp v0.5. Texte hier ändern, nicht in den Ansichten.
import type { HelpKey } from './db';

export const CATS: [string, string, [string, string][]][] = [
  ['Reize', 'zap', [['Reizüberflutung', 'zap'], ['Zu laut', 'ear'], ['Zu hell', 'sun'], ['Zu viele Menschen', 'users']]],
  ['In mir', 'waves', [['Unruhe', 'waves'], ['Shutdown-Gefühl', 'battery-low'], ['Körperlich unwohl', 'heart-pulse'], ['Erschöpft', 'moon']]],
  ['Situation', 'calendar-x', [['Plan hat sich geändert', 'calendar-x'], ['Soziale Erschöpfung', 'users'], ['Ich habe gemaskt', 'drama']]]
];
export const SENS = ['Reizüberflutung', 'Zu laut', 'Zu hell', 'Zu viele Menschen'];
export const PLAN = 'Plan hat sich geändert';

export const WHY = {
  plan: ['Etwas Neues kommt dazu', 'Etwas fällt aus', 'Etwas wird verschoben', 'Ort oder Personen anders'],
  sens: ['Draußen unterwegs', 'Bei der Arbeit', 'Zu Hause', 'Weiß nicht'],
  gen: ['Ein Gespräch', 'Zu viel auf einmal', 'Kein klarer Grund', 'Weiß nicht']
};

export const HELP: Record<HelpKey, string[]> = {
  later: ['Das betrifft erst später. Heute muss dich das nicht stressen.', 'Schreib in einem Satz auf, was neu ist. Dann ist es aus dem Kopf.', 'Plane es morgen früh in Ruhe ein.'],
  today: ['Nimm dir kurz eine Pause. Setz dich hin.', 'Atme ein paar Mal tief durch. Langsam aus.', 'Was ist der allererste kleine Schritt?', 'Der Rest vom Tag bleibt, wie er war.'],
  sens: ['Weniger Reiz, wenn es geht: Kopfhörer auf, Licht runter oder Raum wechseln.', 'Atme ein paar Mal tief durch.', 'Hände fest aneinanderdrücken, zehn Sekunden.'],
  gen: ['Nimm dir kurz eine Pause.', 'Atme ein paar Mal tief durch.', 'Was brauchst du jetzt: Ruhe, Bewegung oder etwas Vertrautes?']
};
// Kurzname der Hilfe für Statistik und Rückblick (Annahme: so benannt, im Prototyp nur Beispiele)
export const HELP_LABEL: Record<HelpKey, string> = {
  later: 'Später planen', today: 'Pause, kleiner Schritt', sens: 'Weniger Reize', gen: 'Pause und Ruhe'
};

export const IDEAS = ['Kopfhörer auf, deine ruhige Playlist', 'Hände fest aneinanderdrücken, zehn Sekunden', 'Unter die schwere Decke', 'Etwas Kaltes trinken', 'Langsam hin und her schaukeln'];
export const DIS_WHAT = ['Nachricht', 'Geräusch', 'Person', 'Eigene Gedanken', 'Körper'];
export const DIS_FEEL = ['Okay', 'Genervt', 'Raus aus dem Flow', 'Unruhig'];
export const MOODL = ['', 'sehr unglücklich', 'eher unglücklich', 'gemischt', 'eher glücklich', 'glücklich'];
export const HELPED_LABEL = { ja: 'geholfen', bisschen: 'ein bisschen', nein: 'nicht geholfen' } as const;

/* Impulse: flüchten wollen, zum Handy greifen */
export const IMP_WHAT: [string, string][] = [['Social Media öffnen', 'at-sign'], ['Zum Handy greifen', 'smartphone'], ['Wegdriften, abschalten', 'cloud-fog'], ['Etwas anderes', 'shuffle']];
export const IMP_BEFORE = ['Überforderung', 'Langeweile', 'Warten', 'Unangenehme Aufgabe', 'Schweres Gefühl', 'Müde', 'Weiß nicht'];
// Kurze Schritte, um den Impuls auszuhalten (angelehnt an „Urge Surfing“)
export const IMP_HELP = [
  'Gut bemerkt. Den Impuls zu erkennen ist der wichtigste Schritt.',
  'Leg das Handy kurz weg oder dreh es um. Atme dreimal langsam aus.',
  'Der Drang ist wie eine Welle. Er wird stärker und ebbt nach ein paar Minuten wieder ab. Du musst nichts tun.'
];
export const CALM_ALT = 'Ruhe-Ansicht öffnen';
// Alternativen passend zu „Was war davor?“
export const IMP_ALT: Record<string, string[]> = {
  'Überforderung': ['Reize runter: Kopfhörer auf oder Licht dimmen', 'Kurz in einen ruhigen Raum gehen', CALM_ALT],
  'Langeweile': ['Fünf Dinge anschauen, die du gerade siehst', 'Kurz aufstehen und strecken', 'Etwas trinken'],
  'Warten': ['Fünf Dinge anschauen, die du gerade siehst', 'Füße fest auf den Boden drücken, Schultern locker', 'Etwas trinken'],
  'Unangenehme Aufgabe': ['Nur zwei Minuten mit dem ersten kleinen Schritt', 'Aufschreiben, was genau daran schwer ist', 'Eine kurze Pause mit Absicht, dann zurück'],
  'Schweres Gefühl': ['Hand auf Brust oder Bauch, das Gefühl leise benennen', 'Etwas Festes oder Kaltes in die Hand nehmen', CALM_ALT],
  'Müde': ['Augen zu, eine Minute nichts tun', 'Etwas trinken', 'Kurz ans Fenster oder an die frische Luft'],
  '': ['Fünf Dinge anschauen, die du gerade siehst', 'Kurz aufstehen und strecken', CALM_ALT]
};
export function impAlternatives(before: string[]) {
  const keys = before.filter(b => IMP_ALT[b]);
  const all = (keys.length ? keys : ['']).flatMap(k => IMP_ALT[k]);
  const uniq = [...new Set(all)].filter(x => x !== CALM_ALT).slice(0, 3);
  return [...uniq, CALM_ALT];
}
