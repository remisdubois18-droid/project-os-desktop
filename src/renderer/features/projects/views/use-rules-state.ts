/**
 * État de la fenêtre « Règles automatiques » (T12a/T12b, UC-37) : lecture des règles, des colonnes et des étiquettes du tableau, droits lus **sans trace**
 * (`readProjectRights` : jamais un appel refusé au compte courant, piège 1), écritures sous le compte pour lequel les droits ont été lus (`callFor`, D-121).
 * Un compte qui ne lit pas les règles ne voit ni entrée, ni fenêtre (une fois, sans refus inscrit). Copie partielle : aucun appel. L'état est propre à chaque
 * tableau et à chaque compte : tout est relu quand `projectId`, `viewKey` ou le compte change ; aucune valeur de l'ancien n'est gardée (leçon 6). La pause est
 * celle de T11 (`automation.setPaused`).
 */
import { useCallback, useMemo, useState } from 'react';
import type { RulesState } from '../../../../core/contracts/api/rules';
import type { RuleSpec } from '../../../../core/domain/automation-rules';
import type { NameLookup } from '../../../../core/domain/automation-rule-text';
import { callFor, toApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { readProjectRights } from '../../../components/permissions';
import { wakeAfterPause } from './rules-due';

const METHODS = ['rule.list', 'rule.create', 'rule.setCap', 'automation.setPaused', 'board.get', 'board.getArchive', 'label.get'] as const;

interface Loaded {
  hidden: boolean;
  state: RulesState | null;
  write: boolean;
  pause: boolean;
  cap: boolean;
  columns: { id: string; label: string }[];
  allColumns: { id: string; label: string }[];
  labels: { id: string; name: string }[];
  /** Compte pour lequel les droits ont été lus (`undefined` hors équipe ; `null` : équipe sans compte choisi). */
  account: Awaited<ReturnType<typeof readProjectRights>>['account'];
}
const EMPTY: Loaded = { hidden: true, state: null, write: false, pause: false, cap: false, columns: [], allColumns: [], labels: [], account: null };

export interface RulesUi {
  ready: boolean;
  error: string | null;
  /** Le compte ne lit pas les règles : ni entrée, ni fenêtre. */
  hidden: boolean;
  state: RulesState | null;
  canWrite: boolean;
  canPause: boolean;
  canSetCap: boolean;
  /** Projet modifiable (actif, pas une copie) : sinon les règles se lisent seulement. */
  writable: boolean;
  busy: boolean;
  /** Colonnes vivantes du tableau (choix de l'éditeur) et noms de toutes (phrases). */
  columns: { id: string; label: string }[];
  labels: { id: string; name: string }[];
  names: NameLookup;
  reload: () => void;
  save: (a: { id?: string; name: string; spec: RuleSpec }) => Promise<string | null>;
  setEnabled: (id: string, enabled: boolean) => Promise<string | null>;
  setAside: (id: string, aside: boolean) => Promise<string | null>;
  setPaused: (paused: boolean) => Promise<string | null>;
  setCap: (maxPerHour: number) => Promise<string | null>;
}

export function useRulesState(a: { projectId: string; viewKey: string; skip: boolean; writable: boolean }): RulesUi {
  const { projectId, viewKey, skip, writable } = a;
  const q = useQuery<Loaded>(
    async () => {
      if (skip) return EMPTY;
      const rights = await readProjectRights(METHODS);
      const ok = await rights.forProject(projectId);
      if (!ok('rule.list') || !ok('board.get')) return EMPTY;
      const call = (m: string, p: unknown) => (callFor as (acc: unknown, m: string, p: unknown) => Promise<unknown>)(rights.account, m, p);
      const state = (await call('rule.list', { projectId })) as RulesState;
      const board = (await call('board.get', { projectId, viewKey })) as { columns: { id: string; label: string }[] };
      const archived = ok('board.getArchive') ? ((await call('board.getArchive', { projectId, viewKey })) as { columns: { columnId: string }[] }).columns.map((c) => c.columnId) : [];
      const labels = ok('label.get') ? ((await call('label.get', { projectId })) as { labels: { id: string; name: string }[] }).labels : [];
      const all = board.columns.map((c) => ({ id: c.id, label: c.label }));
      return { hidden: false, state, write: ok('rule.create'), pause: ok('automation.setPaused'), cap: ok('rule.setCap'), columns: all.filter((c) => !archived.includes(c.id)), allColumns: all, labels: labels.map((l) => ({ id: l.id, name: l.name })), account: rights.account };
    },
    [projectId, viewKey, skip],
    (notices) => notices.some((n) => (n.projectId === projectId && (n.entityKind === 'board' || n.entityKind === 'label')) || n.entityKind.startsWith('access') || (n.entityKind === 'project' && n.entityId === projectId)),
  );
  const [busy, setBusy] = useState(false);
  const data = q.data ?? EMPTY;
  const names = useMemo<NameLookup>(
    () => ({ column: (id) => data.allColumns.find((c) => c.id === id)?.label ?? null, label: (id) => data.labels.find((l) => l.id === id)?.name ?? null }),
    [data.allColumns, data.labels],
  );
  const run = useCallback(
    async (method: string, params: unknown): Promise<string | null> => {
      if (data.hidden || data.account === null) return 'Choisissez un compte.';
      setBusy(true);
      try {
        await (callFor as (acc: unknown, m: string, p: unknown) => Promise<unknown>)(data.account, method, params);
        q.reload();
        if (method === 'automation.setPaused') wakeAfterPause({ projectId, paused: (params as { paused: boolean }).paused });
        return null;
      } catch (e) {
        return toApiError(e).message;
      } finally {
        setBusy(false);
      }
    },
    [data.account, q.reload, projectId],
  );
  return {
    ready: skip || q.data !== undefined || q.error !== null,
    error: q.error ? q.error.message : null,
    hidden: data.hidden,
    state: data.state,
    canWrite: data.write && writable,
    canPause: data.pause && writable,
    canSetCap: data.cap && writable,
    writable,
    busy,
    columns: data.columns,
    labels: data.labels,
    names,
    reload: q.reload,
    save: (x) => (x.id === undefined ? run('rule.create', { projectId, viewKey, name: x.name, spec: x.spec }) : run('rule.update', { projectId, id: x.id, name: x.name, spec: x.spec })),
    setEnabled: (id, enabled) => run('rule.update', { projectId, id, enabled }),
    setAside: (id, aside) => run(aside ? 'rule.archive' : 'rule.restore', { projectId, id }),
    setPaused: (paused) => run('automation.setPaused', { projectId, paused }),
    setCap: (maxPerHour) => run('rule.setCap', { projectId, maxPerHour }),
  };
}
