/**
 * Lecture MPX (Microsoft Project Exchange, `.mpx`, format texte de Microsoft Project 4.x et d'autres outils de
 * planification) sans dépendance — lot R6 du chantier R (EC-45, UC-06). Lecture unique du dépôt, réutilisée en
 * lecture seule par le module Documents (aperçu, chantier L) et par l'import (NOUVEAU-V7-10). Logique pure : le
 * décodage des octets est fait par l'appelant (`decodeBytes` ; l'en-tête indique souvent « ANSI », Windows-1252).
 *
 * Structure lue : enregistrement d'en-tête `MPX` (le caractère qui suit `MPX` est le séparateur) ; enregistrement 12
 * (ordre des dates et séparateur) ; 30 (en-tête de projet : titre) ; 40/41 et 50 (ressources) ; 60/61 et 70
 * (tâches) ; 71 (notes de la tâche précédente). Les colonnes gardent le libellé donné par le fichier (enregistrements
 * 40 et 60) ; à défaut, un libellé connu du numéro de champ, sinon « Champ MPX n » : aucun champ n'est inventé ni
 * retiré. Les dates sont converties en `AAAA-MM-JJ` selon l'ordre déclaré par le fichier (enregistrement 12) ; une
 * date illisible reste telle quelle et est signalée. Les champs sont analysés par la lecture CSV commune (guillemets
 * doublés, séparateur dans un champ).
 */
import type { ImportDelimiter } from '../contracts/api/imports';
import { parseCsv, type CsvIssue, type CsvTable } from './csv';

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
  tasks: MpxTable;
  resources: MpxTable;
  issues: CsvIssue[];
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

export function parseMpx(text: string): MpxProject {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const issues: CsvIssue[] = [];
  if (!isMpx(src)) {
    return { program: '', version: '', charset: '', delimiter: ',', title: '', dateOrder: 'MDY', tasks: emptyTable(), resources: emptyTable(), issues: [{ line: 1, message: 'Ce fichier ne commence pas par un en-tête MPX.' }] };
  }
  const delimiter = src[3]!;
  const project: MpxProject = { program: '', version: '', charset: '', delimiter, title: '', dateOrder: 'MDY', tasks: emptyTable(), resources: emptyTable(), issues };
  if (!IMPORT_DELIMITERS.includes(delimiter)) {
    issues.push({ line: 1, message: `Séparateur MPX « ${delimiter} » non pris en charge (virgule, point-virgule ou tabulation seulement).` });
    return project;
  }
  const parsed = parseCsv(src, delimiter as ImportDelimiter);
  issues.push(...parsed.issues);
  let dateSeparator = '/';
  let taskLabels: string[] | null = null;
  let resourceLabels: string[] | null = null;
  const lastRows: { table: MpxTable | null } = { table: null };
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
    const [code, ...cells] = rec.cells;
    const kind = (code ?? '').trim();
    if (!kind && cells.every((c) => !c.trim())) continue;
    switch (kind) {
      case 'MPX':
        project.program = cells[0]?.trim() ?? '';
        project.version = cells[1]?.trim() ?? '';
        project.charset = cells[2]?.trim() ?? '';
        break;
      case '12': {
        const order = Number(cells[0]);
        if (Number.isInteger(order) && order >= 0 && order < DATE_ORDERS.length) project.dateOrder = DATE_ORDERS[order]!;
        if (cells[3]?.trim()) dateSeparator = cells[3].trim();
        break;
      }
      case '30':
        // En-tête de projet : premier champ « Projet » (nom du projet), puis société, responsable…
        project.title = (cells[0] ?? '').trim();
        break;
      case '40':
        resourceLabels = cells;
        break;
      case '41': {
        const ids = cells.map((c) => Number(c.trim())).filter((n) => Number.isInteger(n) && n > 0);
        setHeaders(project.resources, ids, label(ids, resourceLabels, MPX_RESOURCE_FIELDS), rec.line);
        break;
      }
      case '60':
        taskLabels = cells;
        break;
      case '61': {
        const ids = cells.map((c) => Number(c.trim())).filter((n) => Number.isInteger(n) && n > 0);
        setHeaders(project.tasks, ids, label(ids, taskLabels, MPX_TASK_FIELDS), rec.line);
        break;
      }
      case '50':
      case '70': {
        const t = kind === '70' ? project.tasks : project.resources;
        if (!t.fieldIds.length) {
          issues.push({ line: rec.line, message: `Ligne ${rec.line} : ${kind === '70' ? 'tâche' : 'ressource'} avant la définition de ses champs (enregistrement ${kind === '70' ? '61' : '41'}), ignorée.` });
          lastRows.table = null;
          break;
        }
        const out: string[] = t.fieldIds.map((id, i) => {
          const raw = (cells[i] ?? '').trim();
          if (kind === '70' && TASK_DATE_FIELDS.has(id) && raw && raw.toUpperCase() !== 'NA') {
            const iso = mpxDate(raw, project.dateOrder, dateSeparator);
            if (iso) return iso;
            issues.push({ line: rec.line, message: `Ligne ${rec.line} : date illisible « ${raw} » (${t.table.headers[i]}), gardée telle quelle.` });
          }
          return raw.toUpperCase() === 'NA' ? '' : raw;
        });
        const extra = cells.slice(t.fieldIds.length).filter((c) => c.trim());
        t.table.rows.push({ line: rec.line, cells: out, issue: extra.length ? `Ligne ${rec.line} : ${extra.length} valeur(s) hors des champs déclarés.` : null });
        lastRows.table = t;
        break;
      }
      case '71': {
        // Notes de la tâche précédente : colonne « Notes » ajoutée si besoin.
        const t = project.tasks;
        const row = lastRows.table === t ? t.table.rows[t.table.rows.length - 1] : undefined;
        if (!row) {
          issues.push({ line: rec.line, message: `Ligne ${rec.line} : note sans tâche, ignorée.` });
          break;
        }
        let col = t.fieldIds.indexOf(14);
        if (col < 0) {
          t.fieldIds.push(14);
          t.table.headers.push('Notes');
          for (const r of t.table.rows) r.cells.push('');
          col = t.fieldIds.length - 1;
        }
        const note = cells.join(delimiter).trim();
        row.cells[col] = row.cells[col] ? `${row.cells[col]}\n${note}` : note;
        break;
      }
      default:
        // Autres enregistrements (calendriers, affectations, options) : non lus, sans effet sur les tables.
        break;
    }
  }
  return project;
}
