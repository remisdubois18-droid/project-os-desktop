/**
 * Le sens de ce qu'une ligne reçue dit (D-532), au-delà du type de ses valeurs : l'application relit la base sans se défier d'elle, une valeur qu'elle
 * ne sait pas lire n'y entre donc pas. Le verdict ne dépend que de la ligne, ou des écritures acceptées : il est le même sur chaque ordinateur.
 */
import { spanProblem } from '../../../../core/bookings';
import { isBaselineSnapshot } from '../../../../core/domain/baselines';
import { validateMethodDefinition } from '../../../../core/domain/method-validation';
import { pushTo } from '../../../../core/domain/grouping';
import { parseFormDefinition } from '../../../../core/forms';
import { validateQuestionnaire } from '../../../../core/surveys';
import { checksumOf } from '../../../util/hash';
import { isReadablePortfolioRow } from '../../../../core/portfolio/shared-rows';
import { isFieldValue, ORIGIN_KINDS } from '../../core/items';
import { hasManagedPath, PATH_COLUMNS } from '../../../util/managed-paths';
import type { ExchangedTable, Row, Value } from './catalog';
import { foldRow, type RowView, type Write } from './fold';

type Shape = 'array' | 'object';
/** Colonnes que l'application relit comme du JSON d'une forme donnée ; vide permis. Les autres lecteurs acceptent une valeur illisible. */
const SHAPES: Readonly<Record<string, Readonly<Record<string, Shape>>>> = {
  projects: { fields: 'object', role_assignments: 'object' },
  items: { fields: 'object', origin: 'object' },
  board_card_templates: { fields: 'object' },
  board_extra: { type_keys: 'array' },
  document_template_versions: { slots: 'array', problems: 'array', bindings: 'array', notices: 'array' },
  document_versions: { bindings: 'array', reference_values: 'object', report: 'object' },
  import_batches: { settings: 'object', counts: 'object', links: 'object' },
  import_mappings: { entries: 'array', value_mappings: 'object' },
  import_rows: { before: 'object' },
  meeting_minutes: { sections: 'array' },
  meeting_minutes_drafts: { sections: 'array', generated_sections: 'array' },
  milestone_decisions: { checks: 'array' },
  project_baselines: { snapshot: 'object' },
  survey_defs: { questions: 'array', layout: 'object', results: 'object' },
  survey_responses: { answers: 'object' },
  form_defs: { definition: 'object', sent: 'object' },
  suppliers_cards: { other_names: 'array' },
};

const parse = (text: Value | undefined): unknown => {
  try {
    return typeof text === 'string' ? (JSON.parse(text) as unknown) : undefined;
  } catch {
    return undefined;
  }
};
const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Une méthode illisible fermerait tous les projets qui la suivent. Celle d'un format plus récent est juste : ce poste attend sa mise à jour. */
function isMethod(row: Row): boolean {
  const definition = parse(row.definition);
  if (!isObject(definition) || definition.key !== row.method_key || definition.version !== row.version || checksumOf(definition) !== row.checksum) return false;
  const verdict = validateMethodDefinition(definition);
  return verdict.ok || verdict.unknownFormat === true;
}

/** Vrai : l'application sait lire cette ligne. */
export function isReadable(table: ExchangedTable, row: Row): boolean {
  if (table.columns.some((c) => PATH_COLUMNS.has(c)) && !hasManagedPath(table.name, row)) return false;
  // Une taille qu'aucun fichier n'a ferait refuser l'écriture d'un fichier de projet.
  if (table.file !== null && !(Number.isSafeInteger(row[table.file.size]) && Number(row[table.file.size]) >= 0)) return false;
  for (const [column, shape] of Object.entries(SHAPES[table.name] ?? {})) {
    const text = row[column] ?? null;
    if (text === null) continue;
    const value = parse(text);
    if (value === null || !(shape === 'array' ? Array.isArray(value) : isObject(value))) return false;
  }
  if (table.scope === 'admins') return isReadablePortfolioRow(table.name, row);
  if (table.name === 'bookings_slots') return spanProblem({ startAt: String(row.start_at), endAt: String(row.end_at) }) === null;
  if (table.name === 'items') return row.origin == null || ORIGIN_KINDS.includes((parse(row.origin) as { kind: string }).kind);
  if (table.name === 'method_versions') return isMethod(row);
  if (table.name === 'project_baselines') return isBaselineSnapshot(parse(row.snapshot));
  if (table.name === 'survey_defs') {
    const { title, intro, info } = row;
    return validateQuestionnaire({ title, intro, info, questions: parse(row.questions), ...(row.layout == null ? {} : { layout: parse(row.layout) }) }).ok;
  }
  if (table.name === 'form_defs') return parseFormDefinition(parse(row.definition)) !== null && (row.sent == null || parseFormDefinition(parse(row.sent)) !== null);
  return true;
}

/** Une attribution de rôle, avec les absences qu'elle garde. */
const isRole = (v: unknown): boolean => isObject(v) && (v.person == null || typeof v.person === 'string') && (v.absences === undefined || (Array.isArray(v.absences) && v.absences.every(isObject)));

/**
 * Retire d'une colonne découpée les seules clés que l'application ne sait pas lire : le reste de la fiche se montre. `unknown` : ce que la méthode du
 * projet n'y connaît pas, ou `null` si elle n'a pas ce type de fiche.
 */
export function readableKeys(column: string, text: string, unknown: (values: Record<string, unknown>) => readonly string[] | null): string | null {
  const values = parse(text);
  if (!isObject(values)) return text;
  const fits = column === 'fields' ? isFieldValue : isRole;
  const kept = Object.entries(values).filter(([, v]) => fits(v));
  const missing = unknown(Object.fromEntries(kept));
  if (missing === null) return null;
  const dropped = new Set(missing);
  const left = kept.filter(([k]) => !dropped.has(k));
  return left.length === Object.keys(values).length ? text : `{${left.map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',')}}`;
}

/**
 * Une écriture que la base ou l'application ne peut pas lire ne cache pas la ligne d'un autre : la ligne garde ce qu'elle disait sans elle. `null` : même
 * sans les écritures en cause, il n'y a rien de lisible.
 */
export function withoutUnreadable(table: ExchangedTable, writes: readonly Write[], textOf: (sha256: string) => string, isFit: (row: Row) => boolean): RowView | null {
  const fold = (some: readonly Write[]): RowView => foldRow(table, some, textOf);
  const holds = (some: readonly Write[]): boolean => {
    const view = fold(some);
    return view.presence !== 'present' || isFit(view.values);
  };
  const births = writes.filter((w) => w.kind === 'insert' && isFit(fold([w]).values));
  const [birth] = births;
  if (!birth) return null;
  /** Colonnes qui n'ont de sens qu'ensemble : gardées ou écartées ensemble. */
  const groups = (w: Write): Write[] => {
    const by = new Map<string, Write['cells'][number][]>();
    for (const c of w.cells) {
      const id = table.together.get(c.column)?.join() ?? c.column;
      pushTo(by, id, c);
    }
    return [...by.values()].map((cells) => ({ ...w, cells }));
  };
  // Chaque écriture d'abord seule sur la ligne de départ : c'est elle, et non ce qui l'entoure, qui est en cause.
  const alone = (w: Write): boolean => holds([birth, { ...w, stamp: `${birth.stamp > w.stamp ? birth.stamp : w.stamp}~`, seen: { ...w.seen, [birth.deviceId]: birth.seq } }]);
  let kept = writes.flatMap((w): Write[] => {
    if (w.kind === 'insert') return births.includes(w) ? [w] : [];
    if (w.kind !== 'update' || alone(w)) return [w];
    const cells = groups(w).filter(alone).flatMap((g) => g.cells);
    return cells.length > 0 ? [{ ...w, cells }] : [];
  });
  if (!holds(kept)) {
    // Lisibles seules, pas ensemble : de la plus ancienne à la plus récente, celles qui tiennent avec les précédentes.
    const rest = kept.filter((w) => w.kind === 'update');
    kept = kept.filter((w) => w.kind !== 'update');
    const add = (some: readonly Write[]): void => {
      if (some.length === 0) return;
      if (holds([...kept, ...some])) kept = [...kept, ...some];
      else if (some.length > 1) {
        add(some.slice(0, some.length >> 1));
        add(some.slice(some.length >> 1));
      }
    };
    add(rest);
    kept.sort((a, b) => (a.stamp < b.stamp ? -1 : 1));
  }
  const view = fold(kept);
  return view.presence !== 'present' || isFit(view.values) ? view : null;
}

