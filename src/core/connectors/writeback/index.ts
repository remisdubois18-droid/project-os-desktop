/** Renvoi vers l'outil (D-589) : adaptateurs fournis et conversion d'une valeur de Project OS vers le texte de l'outil. */
import { SOURCE_CELL_MAX, recordsOfPage, type RestSourceDescriptor } from '../descriptor';
import { splitMulti } from '../../imports';
import { readTarget, sameValue, showTarget, targetLabel, writeTarget, type ReadResult, type TargetValue, type ValueContext } from '../values';
import { azureDevopsWriteback } from './azure-devops';
import { githubWriteback } from './github';
import { gitlabWriteback } from './gitlab';
import { jiraWriteback } from './jira';
import { openprojectWriteback } from './openproject';
import { redmineWriteback } from './redmine';
import { trelloWriteback } from './trello';
import { sameLabels, type ToolStatus, type WriteKind, type WritebackAdapter } from './types';

export * from './types';

export const WRITEBACK_ADAPTERS: readonly WritebackAdapter[] = [jiraWriteback, gitlabWriteback, openprojectWriteback, redmineWriteback, githubWriteback, trelloWriteback, azureDevopsWriteback];
export const writebackAdapterOf = (descriptorId: string): WritebackAdapter | null => WRITEBACK_ADAPTERS.find((a) => a.descriptors.includes(descriptorId)) ?? null;

/** Correspondance des statuts, saisie ou confirmée par la personne : état de Project OS → statut de l'outil. */
export type StatusMap = Record<string, ToolStatus>;

/** Cellules d'un enregistrement seul, converties comme à la lecture ; `null` : écarté par le descripteur (carte archivée, demande de fusion). */
export function recordCells(d: Pick<RestSourceDescriptor, 'records'>, raw: unknown): { id: string; cells: Map<string, string> } | null {
  const page = recordsOfPage({ records: { ...d.records, at: '/record' } }, { record: [raw] }, []);
  const row = page.rows[0];
  return row ? { id: row[0]!, cells: new Map(d.records.columns.map((c, i) => [c.label, row[i + 1]!])) } : null;
}
/** Texte coupé à la lecture : jamais réécrit, sa fin serait perdue. */
export const isCutCell = (cell: string): boolean => cell.length >= SOURCE_CELL_MAX;

/** Même valeur des deux côtés ; pour des étiquettes, l'ordre ne compte pas. */
export function sameOutgoing(kind: WriteKind, a: TargetValue, b: TargetValue): boolean {
  return sameValue(a, b) || (kind === 'labels' && typeof a === 'string' && typeof b === 'string' && sameLabels(a, b));
}

/**
 * Valeur de l'outil montrée dans l'aperçu (affichage seul : la comparaison et l'envoi gardent la cellule) : écrite comme celle de
 * Project OS ; un statut par son nom dans l'outil. La cellule telle quelle si elle ne se lit pas, ou si la lecture en laisse une
 * partie de côté (correspondance « laisser vide ») : l'envoi pourrait l'effacer, elle doit se voir.
 */
export function shownCell(ctx: ValueContext, field: { target: string; kind: WriteKind }, cell: string, read: ReadResult, statuses: StatusMap): string {
  if (field.kind === 'status') return Object.values(statuses).find((s) => s.value === cell)?.label ?? cell;
  if (!read.ok) return cell;
  const kept = Array.isArray(read.value) ? read.value.length >= splitMulti(cell).length : read.value !== null || cell.trim() === '';
  return kept ? showTarget(ctx, field.target, read.value) : cell;
}

export type Outgoing = { ok: true; text: string; ref: string | null } | { ok: false; reason: string };

/** Libellés de l'outil que la lecture convertit vers cette clé, s'il n'y en a qu'un. */
function mappedBack(ctx: ValueContext, target: string, key: string): string | null {
  const raws = Object.entries(ctx.valueMappings?.[target] ?? {}).filter(([, v]) => v === key).map(([raw]) => raw);
  return raws.length === 1 ? raws[0]! : null;
}

/**
 * Texte à écrire dans l'outil pour une valeur de Project OS. Règle : le texte écrit, relu comme à la lecture suivante, doit
 * redonner **la même valeur** ; sinon rien n'est envoyé et le motif est dit. Un statut vient toujours de la correspondance
 * enregistrée par la personne.
 */
export function outgoingText(ctx: ValueContext, field: { target: string }, kind: WriteKind, value: TargetValue, statuses: StatusMap): Outgoing {
  const name = targetLabel(ctx.type, field.target);
  let text: string;
  let ref: string | null = null;
  if (kind === 'status') {
    const s = Object.prototype.hasOwnProperty.call(statuses, String(value)) ? statuses[String(value)] : undefined;
    if (!s) return { ok: false, reason: `Aucun statut de l’outil n’est choisi pour « ${writeTarget(ctx, field.target, value)} ».` };
    text = s.value;
    ref = s.ref;
  } else if (value === null || value === '') {
    if (field.target === 'title') return { ok: false, reason: 'Un titre vide n’est pas envoyé.' };
    text = '';
  } else if (Array.isArray(value)) text = value.map((v) => mappedBack(ctx, field.target, v) ?? String(writeTarget(ctx, field.target, [v]))).join('; ');
  else if (kind === 'date') text = String(value);
  else text = mappedBack(ctx, field.target, String(value)) ?? String(writeTarget(ctx, field.target, value));
  if (isCutCell(text)) return { ok: false, reason: 'Texte trop long pour être relu en entier : il n’est pas envoyé.' };
  const back = readTarget(ctx, field.target, text);
  if (!back.ok || !sameValue(back.value, value)) return { ok: false, reason: `« ${name} » : la valeur, une fois relue dans l’outil, ne redonnerait pas celle de Project OS. Vérifiez la correspondance des valeurs.` };
  return { ok: true, text, ref };
}

/** Proposition de correspondance, à confirmer : le seul statut de l'outil que la lecture convertit vers cet état. */
export function proposedStatuses(ctx: ValueContext, target: string, states: readonly string[], statuses: readonly ToolStatus[]): StatusMap {
  const out: StatusMap = {};
  for (const state of states) {
    const found = statuses.filter((s) => statusReadsBack(ctx, target, state, s.value));
    if (found.length === 1) out[state] = found[0]!;
  }
  return out;
}
export function statusReadsBack(ctx: ValueContext, target: string, state: string, value: string): boolean {
  const r = readTarget(ctx, target, value);
  return r.ok && sameValue(r.value, state);
}
