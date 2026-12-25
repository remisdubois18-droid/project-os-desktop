/**
 * Choix selon le budget (D-576 ; contrat : `core/contracts/api/portfolio-selection.ts`). La base ne garde que les limites et les choix
 * de la personne ; les chiffres viennent des projets actifs et des demandes non terminées, relus à chaque fois, et ce qui est retenu
 * est recalculé (`core/portfolio/selection.ts`). Propre à l'Espace de travail : rien ne voyage avec le fichier d'un projet.
 */
import type { PortfolioSelection, PortfolioSelections, SelectionCandidate, SelectionEntry } from '../../../core/contracts/api/portfolio-selection';
import { SELECTION_MAX } from '../../../core/contracts/api/portfolio-selection';
import type { ArbitrationSelection } from '../../../core/contracts/api/portfolio-demand';
import { PosError } from '../../../core/contracts/errors';
import { nameTaken } from '../../../core/portfolio/names';
import { solveSelection } from '../../../core/portfolio/selection';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { listRequests } from './demand';
import { portfolioPriorities, readCriteria } from './priorities';
import type { PortfolioService } from './service';

export const SELECTION_RULES: readonly string[] = [
  'L’essai retient l’ensemble qui a le plus fort total de scores sans dépasser le budget ni les jours disponibles.',
  'Un projet dont le budget est vide n’a pas de coût connu : saisissez-le dans l’essai.',
  'Un projet né d’une demande garde les jours de la demande, et son coût tant que son budget est vide.',
  'Un projet compte pour son budget prévu, une demande pour son coût prévu. Un coût saisi dans l’essai ne change ni l’un ni l’autre.',
  'Ce que vous retenez passe avant le calcul et prend sa part du budget ; ce que vous écartez n’est jamais repris.',
  'Un élément sans note complète, sans coût ou dans une autre devise n’est jamais retenu par le calcul : la raison est écrite.',
  'C’est une aide : rien ne change dans les projets ni dans les demandes. La décision s’enregistre comme arbitrage.',
];

interface SelectionTableRow {
  id: string;
  name: string;
  budget: number | null;
  currency: string;
  load_days: number | null;
  note: string;
  entries: string;
  archived_at: string | null;
  updated_at: string;
  updated_by: string;
  rev: number;
}

const toSelection = (r: SelectionTableRow): PortfolioSelection => ({
  id: r.id,
  name: r.name,
  budget: r.budget,
  currency: r.currency,
  loadDays: r.load_days,
  note: r.note,
  entries: parseJson<SelectionEntry[]>(r.entries, []),
  archivedAt: r.archived_at,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
  rev: Number(r.rev),
});

function selectionRow(s: WorkspaceSession, id: string): SelectionTableRow {
  const row = s.db.get<SelectionTableRow>('SELECT * FROM portfolio_selections WHERE id = ?', id);
  if (!row) throw new PosError('NOT_FOUND', 'Essai introuvable.', { id });
  return row;
}

const OPEN_REQUESTS: ReadonlySet<string> = new Set(['new', 'qualifying', 'postponed', 'accepted']);

/** Projets actifs puis demandes non terminées, avec leur score, leur coût et leur charge du moment. */
function candidatesOf(s: WorkspaceSession, svc: PortfolioService, today: string): SelectionCandidate[] {
  const priorities = new Map(portfolioPriorities(s, svc, false).rows.map((r) => [r.projectId, r]));
  const programs = new Map(s.db.all<{ id: string; name: string }>('SELECT id, name FROM portfolio_programs').map((p) => [p.id, p.name]));
  const all = listRequests(s).requests;
  const origins = new Map(all.flatMap((r) => (r.projectId ? [[r.projectId, r] as const] : [])));
  const projects = svc.overview(today, false).rows.map((r): SelectionCandidate => {
    const p = priorities.get(r.projectId);
    const budget = r.budget.applicable ? r.budget.value : null;
    const origin = origins.get(r.projectId);
    // Rien de prévu au budget : le coût n'est pas connu. Le compter pour zéro retiendrait le projet comme s'il était gratuit.
    const planned = budget?.planned || null;
    const asked = planned === null ? (origin?.cost ?? null) : null;
    return {
      kind: 'project',
      id: r.projectId,
      ref: r.code,
      name: r.name,
      program: r.program?.name ?? null,
      direction: r.direction,
      score: p?.score ?? null,
      scores: p?.scores ?? {},
      cost: planned ?? asked,
      currency: asked !== null ? origin!.currency : (budget?.currency ?? '€'),
      loadDays: origin?.loadDays ?? null,
      ...(asked !== null ? { costFrom: origin!.ref } : {}),
    };
  });
  const requests = all
    .filter((r) => OPEN_REQUESTS.has(r.status))
    .map((r): SelectionCandidate => ({
      kind: 'request',
      id: r.id,
      ref: r.ref,
      name: r.title,
      program: r.programId ? (programs.get(r.programId) ?? null) : null,
      direction: r.direction || null,
      score: r.score,
      scores: r.scores,
      cost: r.cost,
      currency: r.currency,
      loadDays: r.loadDays,
    }));
  return [...projects, ...requests];
}

export function listSelections(s: WorkspaceSession, svc: PortfolioService, today: string): PortfolioSelections {
  return {
    selections: s.db.all<SelectionTableRow>('SELECT * FROM portfolio_selections ORDER BY created_at, id').map(toSelection),
    candidates: candidatesOf(s, svc, today),
    criteria: readCriteria(s),
    rules: [...SELECTION_RULES],
  };
}

function checkName(s: WorkspaceSession, name: string, exceptId: string | null): void {
  const refused = nameTaken('Un essai', name, s.db.all<{ id: string; name: string }>('SELECT id, name FROM portfolio_selections WHERE archived_at IS NULL'), exceptId);
  if (refused) throw new PosError('VALIDATION', refused);
}

type SelectionInput = {
  id?: string | undefined;
  rev?: number | undefined;
  name: string;
  budget: number | null;
  currency: string;
  loadDays: number | null;
  note?: string | undefined;
  entries: SelectionEntry[];
};

/** Un choix « automatique » sans chiffre saisi ne dit rien : il n'est pas gardé. */
const meaningful = (entries: readonly SelectionEntry[]) => entries.filter((e) => e.mode !== 'auto' || e.cost !== null || e.loadDays !== null);

export function saveSelection(s: WorkspaceSession, p: SelectionInput): PortfolioSelection {
  return s.tx(() => {
    const entries = JSON.stringify(meaningful(p.entries));
    const at = s.now();
    const by = s.actor.name;
    if (!p.id) {
      const n = s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM portfolio_selections WHERE archived_at IS NULL')!.n;
      if (n >= SELECTION_MAX) throw new PosError('VALIDATION', `Au plus ${SELECTION_MAX} essais en cours : mettez-en un de côté avant d’en créer un autre.`);
      checkName(s, p.name, null);
      const id = s.newEntityId();
      s.db.run(
        `INSERT INTO portfolio_selections (id, name, budget, currency, load_days, note, entries, archived_at, created_at, created_by, updated_at, updated_by, rev)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 1)`,
        id, p.name, p.budget, p.currency, p.loadDays, p.note ?? '', entries, at, by, at, by,
      );
      s.record({ projectId: null, entityKind: 'portfolio_selection', entityId: id, action: 'portfolio.selection_created', data: { summary: `Essai de choix « ${p.name} » créé` } });
      return toSelection(selectionRow(s, id));
    }
    const before = selectionRow(s, p.id);
    if (p.rev !== Number(before.rev)) throw new PosError('CONFLICT', 'Cet essai a été modifié entre-temps. Rechargez-le puis recommencez.', { currentRev: Number(before.rev), expectedRev: p.rev ?? null });
    if (before.archived_at !== null) throw new PosError('FORBIDDEN', 'Cet essai est mis de côté : remettez-le pour le modifier.');
    const changes = [
      { field: 'name', before: before.name as unknown, after: p.name as unknown },
      { field: 'budget', before: before.budget, after: p.budget },
      { field: 'currency', before: before.currency, after: p.currency },
      { field: 'loadDays', before: before.load_days, after: p.loadDays },
      { field: 'note', before: before.note, after: p.note ?? before.note },
      { field: 'entries', before: before.entries, after: entries },
    ].filter((c) => c.before !== c.after);
    if (changes.length === 0) return toSelection(before);
    if (before.name !== p.name) checkName(s, p.name, p.id);
    s.db.run(
      'UPDATE portfolio_selections SET name = ?, budget = ?, currency = ?, load_days = ?, note = ?, entries = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
      p.name, p.budget, p.currency, p.loadDays, p.note ?? before.note, entries, at, by, p.id,
    );
    // Les choix, un par ligne, ne sont pas recopiés au Journal : seule la modification y est dite.
    s.record({
      projectId: null,
      entityKind: 'portfolio_selection',
      entityId: p.id,
      action: 'portfolio.selection_updated',
      changes: changes.filter((c) => c.field !== 'entries'),
      data: { summary: `Essai de choix « ${p.name} » modifié` },
    });
    return toSelection(selectionRow(s, p.id));
  });
}

export function archiveSelection(s: WorkspaceSession, id: string, archived: boolean): PortfolioSelection {
  return s.tx(() => {
    const before = selectionRow(s, id);
    if ((before.archived_at !== null) === archived) return toSelection(before);
    if (!archived) checkName(s, before.name, id);
    const at = s.now();
    s.db.run('UPDATE portfolio_selections SET archived_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', archived ? at : null, at, s.actor.name, id);
    s.record({
      projectId: null,
      entityKind: 'portfolio_selection',
      entityId: id,
      action: archived ? 'portfolio.selection_archived' : 'portfolio.selection_restored',
      data: { summary: `Essai de choix « ${before.name} » ${archived ? 'mis de côté' : 'remis'}` },
    });
    return toSelection(selectionRow(s, id));
  });
}

/** Essai tel qu'il est au moment de l'arbitrage : limites, résultat et une ligne par projet ou demande. */
export function frozenSelection(s: WorkspaceSession, svc: PortfolioService, id: string, today: string): ArbitrationSelection {
  const sel = toSelection(selectionRow(s, id));
  return { name: sel.name, budget: sel.budget, currency: sel.currency, loadDays: sel.loadDays, note: sel.note, outcome: solveSelection(sel, candidatesOf(s, svc, today)) };
}

/** Demande devenue projet : dans chaque essai, le choix et les chiffres saisis pour elle passent au projet, sans remplacer les siens. */
export function followRequest(s: WorkspaceSession, request: { id: string; ref: string }, projectId: string): void {
  for (const r of s.db.all<{ id: string; name: string; entries: string }>('SELECT id, name, entries FROM portfolio_selections WHERE instr(entries, ?) > 0', request.id)) {
    const entries = parseJson<SelectionEntry[]>(r.entries, []);
    const has = entries.some((e) => e.kind === 'project' && e.id === projectId);
    const next = entries.flatMap((e): SelectionEntry[] => (e.kind !== 'request' || e.id !== request.id ? [e] : has ? [] : [{ ...e, kind: 'project', id: projectId }]));
    s.db.run('UPDATE portfolio_selections SET entries = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', JSON.stringify(next), s.now(), s.actor.name, r.id);
    s.record({ projectId: null, entityKind: 'portfolio_selection', entityId: r.id, action: 'portfolio.selection_updated', data: { summary: `Essai de choix « ${r.name} » : la demande ${request.ref} y est remplacée par son projet` } });
  }
}

/**
 * Effacement définitif d'un projet (D-379) : il est retiré des choix de chaque essai. Né d'une demande, qui redevient « acceptée », il lui
 * rend le choix de la personne, sans les chiffres saisis pour lui. À appeler tant que la demande cite encore le projet.
 */
export function purgeSelections(s: WorkspaceSession, projectId: string): number {
  let n = 0;
  const origin = s.db.get<{ id: string }>('SELECT id FROM portfolio_requests WHERE project_id = ?', projectId)?.id;
  for (const r of s.db.all<{ id: string; entries: string }>('SELECT id, entries FROM portfolio_selections WHERE instr(entries, ?) > 0', projectId)) {
    const entries = parseJson<SelectionEntry[]>(r.entries, []);
    const back = origin !== undefined && !entries.some((e) => e.id === origin) ? origin : null;
    const kept = entries.flatMap((e): SelectionEntry[] => (e.id !== projectId ? [e] : back !== null && e.mode !== 'auto' ? [{ kind: 'request', id: back, mode: e.mode, cost: null, loadDays: null }] : []));
    n += s.db.run('UPDATE portfolio_selections SET entries = ?, rev = rev + 1 WHERE id = ?', JSON.stringify(kept), r.id).changes;
  }
  return n;
}
