/**
 * Liens entre tâches d'un planning importé (D-411, constat DATA-N08 ; UC-06, UC-16) : noyau pur, sans base.
 *
 * Les lectures de planning (XML de projet `mspdi.ts`, MPX `mpx.ts`, `.mpp` `mpp.ts`) joignent à la table des tâches, ligne
 * par ligne, l'identifiant de la tâche (`key`) et ses prédécesseurs (`PlanningTaskLinks`), à côté de la colonne de texte
 * « Prédécesseurs » qui reste lisible et associable comme avant. Ce module :
 * - lit la liste de prédécesseurs écrite par Microsoft Project (MPX, champ 70 : « 2 », « 3FS+2d », « 4DD+1j;5 ») ;
 * - convertit un décalage en jours de travail (8 h par jour, 5 jours par semaine, 20 jours par mois, comme les réglages
 *   par défaut de Microsoft Project) ;
 * - prépare les liens à créer entre les lignes gardées de l'import (`planImportLinks`) : un lien « B dépend de A » de type
 *   FS, SS, FF ou SF, avec un décalage entier de −365 à 365 jours (ce que le planning de Project OS gère, `link-timing.ts`).
 *
 * Règles (choix de la session D-411, réversibles) :
 * - tâche prédécesseur absente du fichier, ou ligne non importée (ignorée, en erreur) à l'un des deux bouts : lien ignoré, compté ;
 * - type de lien non reconnu : lien ignoré, compté ;
 * - un élément lié à lui-même, ou la même paire deux fois dans le fichier : ignoré, compté ;
 * - décalage illisible (pourcentage, temps écoulé, unité inconnue) ou hors de −365 à 365 jours : le lien est créé **sans** décalage
 *   et compté comme « ajusté » ; décalage fractionnaire (4 h = 0,5 j) : arrondi au jour entier le plus proche, compté « ajusté ».
 * Les refus du noyau (dépendance circulaire, lien déjà présent autrement) sont comptés par le service, qui rejoue la création.
 */
import type { DependencyType } from '../contracts/entities';
import { LAG_MAX, LAG_MIN } from '../domain/link-timing';

/** Prédécesseur d'une tâche, tel que lu du fichier. */
export interface PlanningPredecessor {
  /** Identifiant de la tâche prédécesseur, comparé aux `key` des lignes de la même table. */
  key: string;
  /** Type reconnu ; `null` : code de type non géré (cité par `raw`). */
  type: DependencyType | null;
  /** Décalage en jours de travail (fractionnaire possible) ; `0` sans décalage ; `null` : décalage présent mais non lisible. */
  lagDays: number | null;
  /** Texte court du lien pour les messages (« 3SS+2j », « 4 type 7 »). */
  raw: string;
}

/** Identifiant et prédécesseurs d'une ligne de la table des tâches (même ordre que `CsvTable.rows`). */
export interface PlanningTaskLinks {
  /** Identifiant que les autres tâches citent ; vide : la tâche ne peut pas être citée. */
  key: string;
  predecessors: PlanningPredecessor[];
}

/** Codes de type, anglais (Microsoft Project, MPXJ) et français (Microsoft Project en français). */
const TYPE_CODES: Readonly<Record<string, DependencyType>> = {
  FS: 'fs',
  SS: 'ss',
  FF: 'ff',
  SF: 'sf',
  FD: 'fs', // fin → début
  DD: 'ss', // début → début
  DF: 'sf', // début → fin
};

/** Type d'un code (« SS », « dd ») ; `null` si non géré. */
export function dependencyTypeOf(code: string): DependencyType | null {
  return TYPE_CODES[code.trim().toUpperCase()] ?? null;
}

/** Jours de travail par unité de décalage (8 h par jour, 5 jours par semaine, 20 jours par mois) ; absentes : non lues. */
const UNIT_DAYS: ReadonlyArray<[RegExp, number]> = [
  [/^(m|mn|min|mins|minute|minutes)$/, 1 / 480],
  [/^(h|hr|hrs|hour|hours|heure|heures)$/, 1 / 8],
  [/^(d|dy|day|days|j|jr|jour|jours)$/, 1],
  [/^(w|wk|wks|week|weeks|s|sem|semaine|semaines)$/, 5],
  [/^(mo|mon|mons|month|months|ms|mois)$/, 20],
];

/**
 * Décalage en jours de travail d'une valeur et d'une unité de Microsoft Project ; sans unité : jours. `null` : unité non lue
 * (temps écoulé « ed », « jé », pourcentage « % », année, unité inconnue).
 */
export function lagDaysOf(value: number, unit: string): number | null {
  if (!Number.isFinite(value)) return null;
  const u = unit.trim().toLowerCase().replace(/\.$/, '');
  if (u === '') return value;
  for (const [re, days] of UNIT_DAYS) if (re.test(u)) return value * days;
  return null;
}

/** Unités du lecteur `.mpp` (`MPP_LAG_UNITS`) : minutes, heures, jours, semaines, mois ; écoulées, années et pourcentages non lus. */
export function mppLagDays(value: number, unit: string): number | null {
  const days: Readonly<Record<string, number>> = { m: 1 / 480, h: 1 / 8, d: 1, w: 5, mo: 20 };
  return unit in days ? value * days[unit]! : null;
}

/**
 * Liste de prédécesseurs écrite par Microsoft Project (colonne « Prédécesseurs » d'un MPX) : entrées séparées par « ; » ou
 * « , » ; chacune « numéro », « numéro + type » ou « numéro + type ± décalage unité » (« 2 », « 3FS », « 4SS+2d », « 5FD-1,5j »).
 * Une entrée illisible est rendue avec `type: null` (comptée comme non gérée), jamais devinée.
 */
export function parsePredecessorList(text: string): PlanningPredecessor[] {
  const out: PlanningPredecessor[] = [];
  const src = text.trim();
  if (src === '') return out;
  // Une entrée : numéro, type facultatif (lettres), décalage facultatif (signe, nombre à virgule seulement s'il est suivi d'une unité, unité).
  const entry = /\s*(\d+)\s*([A-Za-z]{2})?\s*(?:([+-])\s*(\d+(?:[.,]\d+(?=\s*[^\d\s;,+-]))?)?\s*([^\s\d;,+-][^;,]*?)?)?\s*(?:[;,]|$)/y;
  let at = 0;
  while (at < src.length) {
    entry.lastIndex = at;
    const m = entry.exec(src);
    if (!m || m[0] === '') {
      // Reste illisible : une entrée non gérée jusqu'au prochain séparateur.
      const next = src.slice(at).search(/[;,]/);
      const raw = (next < 0 ? src.slice(at) : src.slice(at, at + next)).trim();
      if (raw) out.push({ key: '', type: null, lagDays: null, raw: raw.slice(0, 40) });
      at = next < 0 ? src.length : at + next + 1;
      continue;
    }
    at = entry.lastIndex;
    const [whole, key, code, sign, number, unit] = m;
    const raw = whole.trim().replace(/[;,]$/, '').trim().slice(0, 40);
    const type = code === undefined ? 'fs' : dependencyTypeOf(code);
    let lagDays: number | null = 0;
    if (sign) {
      const n = Number((number ?? '').replace(',', '.'));
      lagDays = number ? lagDaysOf(sign === '-' ? -n : n, unit ?? '') : null;
    }
    out.push({ key: key!, type, lagDays, raw });
  }
  return out;
}

/** Lien à créer : la ligne `from` dépend de la ligne `to` (index des lignes). */
export interface ImportLinkCandidate {
  from: number;
  to: number;
  type: DependencyType;
  /** Décalage entier, de −365 à 365. */
  lagDays: number;
  /** Ligne du fichier de la tâche qui porte le lien (messages). */
  line: number;
  /** Décalage arrondi ou non repris : phrase dite dans le bilan ; absent : lien repris tel quel. */
  adjusted?: string;
}

export interface ImportLinksPlan {
  candidates: ImportLinkCandidate[];
  /** Liens écartés avant toute écriture, avec la phrase qui dit pourquoi. */
  ignored: string[];
}

/** Lignes gardées par l'import : créées, mises à jour, inchangées (rapprochées d'un élément). */
const KEPT = new Set(['create', 'update', 'unchanged']);

const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

/**
 * Liens à créer entre les lignes gardées (`rows[i]` correspond à `links[i]`). Une tâche absente du fichier ou d'une ligne non
 * importée, un type non géré, un lien vers soi-même ou en double : écarté avec sa phrase. Le service rejoue ensuite chaque
 * création par le noyau (cycle, lien déjà présent).
 */
export function planImportLinks(rows: readonly { index: number; line: number; status: string }[], links: readonly PlanningTaskLinks[]): ImportLinksPlan {
  const candidates: ImportLinkCandidate[] = [];
  const ignored: string[] = [];
  const rowOfKey = new Map<string, number>();
  const ambiguous = new Set<string>();
  links.forEach((l, i) => {
    if (!l.key || i >= rows.length) return;
    if (rowOfKey.has(l.key)) ambiguous.add(l.key);
    else rowOfKey.set(l.key, i);
  });
  const seen = new Set<string>();
  links.forEach((l, i) => {
    const row = rows[i];
    if (!row) return;
    for (const p of l.predecessors) {
      const at = `Ligne ${row.line}, lien « ${p.raw} »`;
      if (!KEPT.has(row.status)) {
        ignored.push(`${at} : cette tâche n’est pas importée.`);
        continue;
      }
      if (p.type === null) {
        ignored.push(`${at} : type de lien non géré (types gérés : fin → début, début → début, fin → fin, début → fin).`);
        continue;
      }
      if (!p.key || ambiguous.has(p.key)) {
        ignored.push(`${at} : ${p.key ? `deux tâches du fichier portent le numéro ${p.key}` : 'tâche prédécesseur illisible'}.`);
        continue;
      }
      const j = rowOfKey.get(p.key);
      if (j === undefined) {
        ignored.push(`${at} : la tâche ${p.key} est absente du fichier lu.`);
        continue;
      }
      const target = rows[j]!;
      if (!KEPT.has(target.status)) {
        ignored.push(`${at} : la tâche ${p.key} (ligne ${target.line}) n’est pas importée.`);
        continue;
      }
      if (j === i) {
        ignored.push(`${at} : une tâche ne peut pas dépendre d’elle-même.`);
        continue;
      }
      const pair = `${i}>${j}`;
      if (seen.has(pair)) {
        ignored.push(`${at} : lien en double vers la tâche ${p.key}.`);
        continue;
      }
      seen.add(pair);
      let lagDays = 0;
      let adjusted: string | undefined;
      if (p.lagDays === null) adjusted = `${at} : décalage non repris (pourcentage, temps écoulé ou unité inconnue) ; lien créé sans décalage.`;
      else {
        const whole = Math.round(p.lagDays);
        if (whole < LAG_MIN || whole > LAG_MAX) adjusted = `${at} : décalage de ${fmt(p.lagDays)} j hors des limites (${LAG_MIN} à ${LAG_MAX} jours) ; lien créé sans décalage.`;
        else {
          lagDays = whole === 0 ? 0 : whole; // jamais « -0 »
          if (whole !== p.lagDays) adjusted = `${at} : décalage de ${fmt(p.lagDays)} j arrondi à ${fmt(lagDays)} j (jours entiers seulement).`;
        }
      }
      candidates.push({ from: row.index, to: target.index, type: p.type, lagDays, line: row.line, ...(adjusted ? { adjusted } : {}) });
    }
  });
  return { candidates, ignored };
}

/**
 * Identifiants et prédécesseurs des tâches d'un MPX (champ 90 « N° », que citent les prédécesseurs, et champ 70
 * « Prédécesseurs »), lus par numéro de champ (le libellé de la colonne peut venir du fichier). `undefined` : le fichier
 * n'a pas de colonne de prédécesseurs. Sans colonne « N° », aucune tâche ne peut être citée : chaque lien est compté
 * comme visant une tâche absente.
 */
export function mpxTaskLinks(tasks: { fieldIds: readonly number[]; table: { rows: readonly { cells: readonly string[] }[] } }): PlanningTaskLinks[] | undefined {
  const pred = tasks.fieldIds.indexOf(70);
  if (pred < 0) return undefined;
  const id = tasks.fieldIds.indexOf(90);
  return tasks.table.rows.map((r) => ({ key: id >= 0 ? (r.cells[id] ?? '').trim() : '', predecessors: parsePredecessorList(r.cells[pred] ?? '') }));
}
