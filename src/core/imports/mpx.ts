/**
 * Lecture MPX (Microsoft Project Exchange, `.mpx`, format texte de Microsoft Project 4.x et d'autres outils de
 * planification) sans dépendance — lot R6 du chantier R (EC-45, UC-06). Lecture unique du dépôt, réutilisée en
 * lecture seule par le module Documents (aperçu, chantier L) et par l'import (NOUVEAU-V7-10). Logique pure : le
 * décodage des octets est fait par l'appelant (`decodeBytes` ; l'en-tête indique souvent « ANSI », Windows-1252).
 *
 * Structure lue : enregistrement d'en-tête `MPX` (le caractère qui suit `MPX` est le séparateur) ; enregistrement 11 (heures
 * par jour et par semaine, D-411) ; 12 (ordre des dates et séparateur) ; 30 (en-tête de projet : titre) ; 40/41 et 50 (ressources) ; 60/61 et 70
 * (tâches) ; 71 (notes de la tâche précédente). Les colonnes gardent le libellé donné par le fichier (enregistrements
 * 40 et 60) ; à défaut, un libellé connu du numéro de champ, sinon « Champ MPX n » : aucun champ n'est inventé ni
 * retiré. Les dates sont converties en `AAAA-MM-JJ` selon l'ordre déclaré par le fichier (enregistrement 12) ; une
 * date illisible reste telle quelle et est signalée. Les champs sont analysés par la lecture CSV commune (guillemets
 * doublés, séparateur dans un champ).
 */
import { plural } from '../domain/text';
import type { ImportDelimiter } from '../contracts/api/imports';
import { LONGTEXT_MAX } from '../domain/fields';
import { CSV_MAX_RECORD_CELLS_WIDE, CSV_MAX_TOTAL_CELLS, parseCsv, type CsvIssue, type CsvTable } from './csv';

/** Numéros de champ de tâche (enregistrement 61) : libellés utilisés quand le fichier ne donne pas le sien (60). */
export const MPX_TASK_FIELDS: Readonly<Record<number, string>> = {
  1: 'Nom',
  2: 'WBS',
  3: 'Niveau hiérarchique',
  14: 'Notes',
  20: 'Travail',
  40: 'Durée',
  44: '% achevé',
  50: 'Début',
  51: 'Fin',
  // D-337 : mêmes libellés que la table du XML de projet (l'avancement et la référence se lisent par ces libellés). Numéros vérifiés sur la
  // correspondance de MPXJ (`MPXTaskField` : 56 et 57 référence, 58 et 59 réel).
  56: 'Début de référence',
  57: 'Fin de référence',
  58: 'Début réel',
  59: 'Fin réelle',
  70: 'Prédécesseurs',
  71: 'Successeurs',
  72: 'Noms des ressources',
  81: 'Jalon',
  90: 'N°',
  95: 'Priorité',
  98: 'Identificateur unique',
  99: 'Numéro hiérarchique',
};

/** Numéros de champ de tâche contenant une date (début, fin, dates au plus tôt / tard, références, contrainte). */
const TASK_DATE_FIELDS = new Set([50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 68]);

/** Numéros de champ de ressource (enregistrement 41). */
export const MPX_RESOURCE_FIELDS: Readonly<Record<number, string>> = {
  1: 'Nom',
  2: 'Initiales',
  3: 'Groupe',
  11: 'Adresse de messagerie',
  40: 'N°',
  49: 'Identificateur unique',
};

/**
 * Bornes de lecture d'un planning (MPX et XML de projet, revues MC14-R-1, MC15-R-1 à R-4) : appliquées **pendant**
 * l'analyse, pour que la mémoire reste proportionnelle au fichier (aucune table qui croît plus vite que lui, aucune valeur
 * construite au-delà de ce qui est gardé). Choix réversibles, à revoir.
 *
 * Toute coupure est inscrite dans `cut` (et, si des données sont perdues, dans `issues`). **Tout appelant doit montrer
 * `cut` à la personne** (aperçu d'import, aperçu des pièces de L, texte rangé pour la recherche) : une table rendue sans
 * son `cut` serait une coupure silencieuse. `mspdiTaskTable` verse aussi ses propres coupures dans `project.cut`.
 * La borne de lignes (50 000) est au-dessus de celle du texte de L (20 000) : L annonce sa propre coupure.
 */
export interface PlanningLimits {
  /** Champs déclarés au plus par définition de table (enregistrements 61 et 41 ; colonnes). */
  maxFields: number;
  /** Lignes au plus par table (tâches, ressources). */
  maxRows: number;
  /** Cellules au plus, toutes tables comprises. */
  maxCells: number;
  /** Caractères au plus par valeur (au-delà : coupée et signalée) ; égale à la limite d'un texte long du noyau. */
  maxValueChars: number;
  /** Caractères au plus produits pour une table (XML de projet : noms de ressources recopiés par tâche). */
  maxTableChars: number;
}

export const PLANNING_LIMITS: Readonly<PlanningLimits> = {
  maxFields: 500,
  maxRows: 50_000,
  maxCells: 1_000_000,
  maxValueChars: LONGTEXT_MAX,
  maxTableChars: 20_000_000,
};

/** Position de coupure qui ne sépare jamais une paire de substitution (emoji : jamais de « � », revue MC16-R-4). */
function safeEnd(value: string, end: number): number {
  if (end <= 0) return 0;
  const c = value.charCodeAt(end - 1);
  return c >= 0xd800 && c <= 0xdbff ? end - 1 : end;
}

/** Identifiant ou libellé cité dans un message, coupé (un identifiant de 150 000 caractères n'est pas recopié). */
export function quoteShort(value: string, max = 40): string {
  return value.length <= max ? value : `${value.slice(0, safeEnd(value, max - 1))}…`;
}

/** Copie indépendante d'une chaîne : une tranche ne garde plus vivante la chaîne d'origine (moteur V8, MC15-R-2). */
function detach(value: string): string {
  return new TextDecoder().decode(new TextEncoder().encode(value));
}

/** Valeur coupée à `max` caractères, marque « … » comprise (copie détachée) ; `cut(longueur)` appelée à chaque coupure. */
export function clipValue(value: string, max: number, cut: (length: number) => void): string {
  if (value.length <= max) return value;
  cut(value.length);
  // Marque « … » comprise dans la limite : une valeur coupée n'est jamais recoupée plus loin.
  return `${detach(value.slice(0, safeEnd(value, Math.max(0, max - 1))))}…`;
}

/**
 * Jointure bornée (MC15-R-2) : n'assemble que les `max` premiers caractères, sans construire la chaîne entière ;
 * `cut(nombre d'éléments)` appelée si tout ne tient pas.
 */
export function joinBounded(parts: readonly string[], separator: string, max: number, cut: (count: number) => void): string {
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    const piece = (i ? separator : '') + parts[i]!;
    if (out.length + piece.length > max) {
      cut(parts.length);
      const room = max - out.length - 1;
      return room >= 0 ? `${out}${detach(piece.slice(0, safeEnd(piece, room)))}…` : `${detach(out.slice(0, safeEnd(out, Math.max(0, max - 1))))}…`;
    }
    out += piece;
  }
  return out;
}

/** Message d'une valeur coupée (vrai à l'import, où la coupure bloque, comme à l'aperçu). */
export const valueCutMessage = (where: string, length: number, max: number) =>
  `${where} : valeur de ${length} caractères, au-delà de la limite de ${max} caractères d’un texte ; coupée à la lecture.`;

export interface MpxTable {
  /** Numéros de champ, dans l'ordre des colonnes (enregistrement 61 ou 41). */
  fieldIds: number[];
  table: CsvTable;
}

export interface MpxProject {
  /** Programme et version de l'en-tête (`Microsoft Project for Windows`, `4.0`). */
  program: string;
  version: string;
  /** Jeu de caractères déclaré (`ANSI`, `MAC`, `DOS`…), information seulement. */
  charset: string;
  delimiter: string;
  title: string;
  /** Ordre des dates déclaré (enregistrement 12) : `MDY`, `DMY` ou `YMD` ; `MDY` par défaut (défaut du format). */
  dateOrder: 'MDY' | 'DMY' | 'YMD';
  /**
   * D-411 (relecture) : heures de travail par jour et par semaine (enregistrement 11, réglages par défaut du projet : champs 4 et 5,
   * comme MPXJ les lit) ; absentes ou illisibles : non posées (8 h et 40 h par défaut chez qui s'en sert).
   */
  hoursPerDay?: number;
  hoursPerWeek?: number;
  tasks: MpxTable;
  resources: MpxTable;
  issues: CsvIssue[];
  /** Coupures faites par les bornes (`PlanningLimits`) ; vide si tout a été lu. */
  cut: string[];
}

const DATE_ORDERS = ['MDY', 'DMY', 'YMD'] as const;
const IMPORT_DELIMITERS: readonly string[] = [';', ',', '\t'];

/** Vrai si le texte commence par un en-tête MPX. */
export function isMpx(text: string): boolean {
  return /^﻿?MPX[^\r\n]/.test(text);
}

/**
 * Date MPX (`15/10/26 08:00`, `10/15/2026`, `Lun 15/10/26`) → `AAAA-MM-JJ` selon l'ordre et le séparateur déclarés ;
 * `null` si illisible. Années sur deux chiffres : 2000 à 2069 pour 00 à 69, 1970 à 1999 sinon (choix technique noté
 * dans la fiche R, à revoir).
 */
export function mpxDate(value: string, order: MpxProject['dateOrder'], separator = '/'): string | null {
  const v = value.trim().replace(/^[^\d]+/, '');
  if (!v) return null;
  const datePart = v.split(/\s+/)[0]!;
  const parts = datePart.split(separator);
  if (parts.length !== 3 || parts.some((p) => !/^\d{1,4}$/.test(p))) return null;
  const n = parts.map(Number) as [number, number, number];
  let [y, m, d] = order === 'YMD' ? [n[0], n[1], n[2]] : order === 'DMY' ? [n[2], n[1], n[0]] : [n[2], n[0], n[1]];
  const yearDigits = (order === 'YMD' ? parts[0] : parts[2])!.length;
  if (yearDigits <= 2) y += y < 70 ? 2000 : 1900;
  else if (yearDigits !== 4) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

function emptyTable(): MpxTable {
  return { fieldIds: [], table: { headers: [], headerLine: 0, rows: [], emptyLines: 0, issues: [] } };
}

export function parseMpx(text: string, limits: Readonly<PlanningLimits> = PLANNING_LIMITS): MpxProject {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const issues: CsvIssue[] = [];
  if (!isMpx(src)) {
    return { program: '', version: '', charset: '', delimiter: ',', title: '', dateOrder: 'MDY', tasks: emptyTable(), resources: emptyTable(), issues: [{ line: 1, message: 'Ce fichier ne commence pas par un en-tête MPX.' }], cut: [] };
  }
  const delimiter = src[3]!;
  const project: MpxProject = { program: '', version: '', charset: '', delimiter, title: '', dateOrder: 'MDY', tasks: emptyTable(), resources: emptyTable(), issues, cut: [] };
  if (!IMPORT_DELIMITERS.includes(delimiter)) {
    issues.push({ line: 1, message: `Séparateur MPX « ${delimiter} » non pris en charge (virgule, point-virgule ou tabulation seulement).` });
    return project;
  }
  // Bornes de la lecture partagée (revue IMPV-1, chantier CH-60) : la lecture CSV voyait tout le fichier avant que les
  // bornes du planning ne s'appliquent — un MPX de 50 Mio coûtait plus d'un gigaoctet d'enregistrements et de cellules
  // à l'aperçu. Enregistrements : quelques fois la borne de lignes (en-têtes, deux tables, redéfinitions, notes,
  // enregistrements inconnus), jamais moins de 20 000 ; cellules : quelques fois la borne gardée (codes
  // d'enregistrement, champs hors déclaration, notes), jamais moins que la borne cumulée du CSV. Une coupure est
  // signalée dans `cut` et `issues`, jamais en silence ; une fin sans valeur (`blankTail`) reste un fichier complet.
  const maxRecords = Math.max(4 * limits.maxRows, 20_000);
  const maxTotalCells = Math.max(4 * limits.maxCells, CSV_MAX_TOTAL_CELLS);
  const parsed = parseCsv(src, delimiter as ImportDelimiter, { maxRecords, maxRecordCells: CSV_MAX_RECORD_CELLS_WIDE, maxTotalCells });
  issues.push(...parsed.issues);
  let dateSeparator = '/';
  let taskLabels: string[] | null = null;
  let resourceLabels: string[] | null = null;
  const lastRows: { table: MpxTable | null } = { table: null };
  // Bornes (MC14-R-1) : cellules comptées au fil de la lecture ; chaque coupure signalée une fois.
  let cells = 0;
  const cutOnce = new Set<string>();
  const cut = (key: string, line: number, message: string, asIssue = true) => {
    if (cutOnce.has(key)) return;
    cutOnce.add(key);
    project.cut.push(message);
    if (asIssue) issues.push({ line, message });
  };
  const defined = new Set<'41' | '61'>();
  // Nombre de champs déclarés (avant la borne `maxFields`), par genre : seules les valeurs au-delà sont « hors des champs
  // déclarés » (MC18-L-5) ; celles des champs coupés sont déjà annoncées par la coupure des champs.
  const declaredCount = new Map<'41' | '61', number>();
  // Tables dont la lecture s'est arrêtée : les notes qui suivent sont ignorées sans message « note sans tâche » (MC15-R-4).
  const stopped = new Set<MpxTable>();
  const notesCut = new Set<CsvTable['rows'][number]>();
  // Lecture arrêtée à une borne totale alors que du texte à valeur restait (IMPV-1) : la suite n'a pas été lue, la
  // coupure est signalée comme les autres (un fichier à fin sans valeur, `blankTail`, reste complet).
  if (parsed.truncated && !parsed.blankTail) {
    const line = parsed.records[parsed.records.length - 1]?.line ?? 1;
    const tooLong =
      parsed.records.length >= maxRecords
        ? `Ligne ${line} : plus de ${maxRecords} enregistrements lus ; la lecture du fichier s’arrête ici (le reste n’est pas lu).`
        : `Ligne ${line} : plus de ${maxTotalCells} valeurs lues ; la lecture du fichier s’arrête ici (le reste n’est pas lu).`;
    cut('lecture', line, tooLong);
  }
  const declare = (kind: '41' | '61', raw: string[], line: number): number[] | null => {
    if (defined.has(kind)) {
      cut(`redef-${kind}`, line, `Ligne ${line} : nouvelle définition des champs (enregistrement ${kind}) ignorée ; la première définition est gardée.`);
      return null;
    }
    defined.add(kind);
    let ids = raw.map((c) => Number(c.trim())).filter((n) => Number.isInteger(n) && n > 0);
    // Identifiants valides seulement (MC19-R-6) : une virgule finale ou un identifiant invalide ne compte pas.
    declaredCount.set(kind, ids.length);
    if (ids.length > limits.maxFields) {
      cut(`fields-${kind}`, line, `Ligne ${line} : ${ids.length} champs déclarés ; seuls les ${limits.maxFields} premiers sont lus.`);
      ids = ids.slice(0, limits.maxFields);
    }
    return ids;
  };
  const label = (ids: number[], labels: string[] | null, known: Readonly<Record<number, string>>) =>
    ids.map((id, i) => (labels?.[i]?.trim() ? labels[i]!.trim() : (known[id] ?? `Champ MPX ${id}`)));
  const setHeaders = (t: MpxTable, ids: number[], headers: string[], line: number) => {
    t.fieldIds = ids;
    const seen = new Map<string, number>();
    t.table.headers = headers.map((h) => {
      const k = h.toLowerCase();
      const c = (seen.get(k) ?? 0) + 1;
      seen.set(k, c);
      return c > 1 ? `${h} (${c})` : h;
    });
    t.table.headerLine = line;
  };
  for (const rec of parsed.records) {
    const [code, ...cells_] = rec.cells;
    const kind = (code ?? '').trim();
    if (!kind && cells_.every((c) => !c.trim())) continue;
    switch (kind) {
      case 'MPX':
        project.program = cells_[0]?.trim() ?? '';
        project.version = cells_[1]?.trim() ?? '';
        project.charset = cells_[2]?.trim() ?? '';
        break;
      case '11': {
        // Réglages par défaut : unité de durée, durée fixe, unité de travail, heures par jour, heures par semaine… (D-411).
        const hours = (v: string | undefined) => {
          const n = Number((v ?? '').trim().replace(',', '.'));
          return (v ?? '').trim() !== '' && Number.isFinite(n) && n > 0 && n <= 168 ? n : undefined;
        };
        const day = hours(cells_[3]);
        const week = hours(cells_[4]);
        if (day !== undefined && day <= 24) project.hoursPerDay = day;
        if (week !== undefined) project.hoursPerWeek = week;
        break;
      }
      case '12': {
        const order = Number(cells_[0]);
        if (Number.isInteger(order) && order >= 0 && order < DATE_ORDERS.length) project.dateOrder = DATE_ORDERS[order]!;
        if (cells_[3]?.trim()) dateSeparator = cells_[3].trim();
        break;
      }
      case '30':
        // En-tête de projet : premier champ « Projet » (nom du projet), puis société, responsable…
        project.title = (cells_[0] ?? '').trim();
        break;
      case '40':
        resourceLabels = cells_;
        break;
      case '41': {
        const ids = declare('41', cells_, rec.line);
        if (ids) setHeaders(project.resources, ids, label(ids, resourceLabels?.slice(0, ids.length) ?? null, MPX_RESOURCE_FIELDS), rec.line);
        break;
      }
      case '60':
        taskLabels = cells_;
        break;
      case '61': {
        const ids = declare('61', cells_, rec.line);
        if (ids) setHeaders(project.tasks, ids, label(ids, taskLabels?.slice(0, ids.length) ?? null, MPX_TASK_FIELDS), rec.line);
        break;
      }
      case '50':
      case '70': {
        const t = kind === '70' ? project.tasks : project.resources;
        if (!t.fieldIds.length) {
          cut(`undefined-${kind}`, rec.line, `Ligne ${rec.line} : ${kind === '70' ? 'tâche' : 'ressource'} avant la définition de ses champs (enregistrement ${kind === '70' ? '61' : '41'}), ignorée.`);
          lastRows.table = null;
          break;
        }
        if (t.table.rows.length >= limits.maxRows) {
          cut(`rows-${kind}`, rec.line, `Ligne ${rec.line} : plus de ${limits.maxRows} ${kind === '70' ? 'tâches' : 'ressources'} ; la lecture de cette table s’arrête ici (notes suivantes ignorées).`);
          stopped.add(t);
          lastRows.table = null;
          break;
        }
        if (cells_.length === 0 || cells_.every((c) => !c.trim())) {
          // Ligne entièrement vide : ignorée (aucune cellule construite), comptée dans le signalement.
          // Aucune donnée perdue : information seulement (`cut`), pas un problème de lecture.
          cut(`empty-${kind}`, rec.line, `Ligne ${rec.line} : ${kind === '70' ? 'tâche' : 'ressource'} vide ignorée (et les suivantes du même genre).`, false);
          lastRows.table = null;
          break;
        }
        if (cells + t.fieldIds.length > limits.maxCells) {
          cut('cells', rec.line, `Ligne ${rec.line} : plus de ${limits.maxCells} valeurs lues ; la lecture des tables s’arrête ici (notes suivantes ignorées).`);
          stopped.add(project.tasks).add(project.resources);
          lastRows.table = null;
          break;
        }
        cells += t.fieldIds.length;
        const clip = (v: string) =>
          clipValue(v, limits.maxValueChars, (n) => cut(`value-${rec.line}`, rec.line, valueCutMessage(`Ligne ${rec.line}`, n, limits.maxValueChars)));
        const out: string[] = t.fieldIds.map((id, i) => {
          const raw = clip((cells_[i] ?? '').trim());
          if (kind === '70' && TASK_DATE_FIELDS.has(id) && raw && raw.toUpperCase() !== 'NA') {
            const iso = mpxDate(raw, project.dateOrder, dateSeparator);
            if (iso) return iso;
            issues.push({ line: rec.line, message: `Ligne ${rec.line} : date illisible « ${raw} » (${t.table.headers[i]}), gardée telle quelle.` });
          }
          return raw.toUpperCase() === 'NA' ? '' : raw;
        });
        const extra = cells_.slice(t.fieldIds.length).filter((c) => c.trim());
        // MC18-L-5 : valeurs perdues annoncées aussi dans `cut` (une fois par table), pour les lecteurs qui ne montrent
        // pas `issue` de chaque ligne (pièces de L) ; l'import les montre déjà par ligne.
        const declaredKind = kind === '70' ? '61' : '41';
        if (cells_.slice(Math.max(declaredCount.get(declaredKind) ?? 0, t.fieldIds.length)).some((c) => c.trim())) {
          cut(`extra-${kind}`, rec.line, `Ligne ${rec.line} : ${plural(cells_.slice(Math.max(declaredCount.get(declaredKind) ?? 0, t.fieldIds.length)).filter((c) => c.trim()).length, 'valeur ignorée', 'valeurs ignorées')} au-delà des champs déclarés (et dans les ${kind === '70' ? 'tâches' : 'ressources'} suivantes).`);
        }
        t.table.rows.push({ line: rec.line, cells: out, issue: extra.length ? `Ligne ${rec.line} : ${plural(extra.length, 'valeur', 'valeurs')} hors des champs déclarés.` : null });
        lastRows.table = t;
        break;
      }
      case '71': {
        // Notes de la tâche précédente : colonne « Notes » ajoutée si besoin.
        const t = project.tasks;
        const row = lastRows.table === t ? t.table.rows[t.table.rows.length - 1] : undefined;
        if (!row) {
          if (!stopped.has(t)) issues.push({ line: rec.line, message: `Ligne ${rec.line} : note sans tâche, ignorée.` });
          break;
        }
        let col = t.fieldIds.indexOf(14);
        if (col < 0) {
          // Une seule définition est lue : la colonne « Notes » n'est ajoutée qu'une fois (MC14-R-1).
          if (cells + t.table.rows.length > limits.maxCells) {
            cut('cells', rec.line, `Ligne ${rec.line} : plus de ${limits.maxCells} valeurs lues ; les notes ne sont plus lues.`);
            break;
          }
          cells += t.table.rows.length;
          t.fieldIds.push(14);
          t.table.headers.push('Notes');
          for (const r of t.table.rows) r.cells.push('');
          col = t.fieldIds.length - 1;
        }
        // Note cumulée d'une même tâche bornée comme une valeur (MC15-R-4) : rien n'est assemblé au-delà de la limite.
        if (notesCut.has(row)) break; // notes déjà coupées : les suivantes sont ignorées (coupure déjà signalée)
        const before = row.cells[col] ?? '';
        const note = cells_.join(delimiter).trim();
        const joined = joinBounded(before ? [before, note] : [note], '\n', limits.maxValueChars, () => {
          notesCut.add(row);
          cut(`note-${rec.line}`, rec.line, valueCutMessage(`Ligne ${rec.line} (notes de la tâche)`, before.length + note.length + (before ? 1 : 0), limits.maxValueChars));
        });
        row.cells[col] = joined;
        break;
      }
      default:
        // Autres enregistrements (calendriers, affectations, options) : non lus, sans effet sur les tables.
        break;
    }
  }
  return project;
}
