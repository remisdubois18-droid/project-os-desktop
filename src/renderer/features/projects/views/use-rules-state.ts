/**
 * État de la fenêtre « Règles des cartes sans statut » (T12a/T12b, UC-37) : lecture des règles, des colonnes et des étiquettes du tableau,
 * écritures directes. Copie partielle : aucun appel, ni entrée, ni fenêtre. L'état est propre à chaque tableau : tout est relu quand `projectId` ou
 * `viewKey` change ; aucune valeur de l'ancien n'est gardée (leçon 6). La pause est
 * celle de T11 (`automation.setPaused`).
 */
import { useCallback, useMemo, useState } from 'react';
import type { RulesState } from '../../../../core/contracts/api/rules';
import type { RuleSpec } from '../../../../core/domain/automation-rules';
import type { NameLookup } from '../../../../core/domain/automation-rule-text';
import { call, toApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { wakeAfterPause } from './rules-due';

interface Loaded {
  hidden: boolean;
  state: RulesState | null;
  columns: { id: string; label: string }[];
  allColumns: { id: string; label: string }[];
  labels: { id: string; name: string }[];
}
const EMPTY: Loaded = { hidden: true, state: null, columns: [], allColumns: [], labels: [] };

export interface RulesUi {
  ready: boolean;
  error: string | null;
  /** Copie, ou règles pas encore lues : ni entrée, ni fenêtre. */
  hidden: boolean;
  state: RulesState | null;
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

/** Règles et exécutions de ce tableau : un projet peut en avoir plusieurs (D-606), dont les colonnes n'ont pas de nom ici. Le plafond reste celui du projet. */
export function rulesOfBoard(state: RulesState, viewKey: string): RulesState {
  const elsewhere = new Set(state.rules.filter((r) => r.viewKey !== viewKey).map((r) => r.id));
  return elsewhere.size === 0 ? state : { ...state, rules: state.rules.filter((r) => !elsewhere.has(r.id)), runs: state.runs.filter((r) => !elsewhere.has(r.ruleId)) };
}

export function useRulesState(a: { projectId: string; viewKey: string; skip: boolean; writable: boolean }): RulesUi {
  const { projectId, viewKey, skip, writable } = a;
  const q = useQuery<Loaded>(
    async () => {
      if (skip) return EMPTY;
      const state = rulesOfBoard((await call('rule.list', { projectId })) as RulesState, viewKey);
      const board = (await call('board.get', { projectId, viewKey })) as { columns: { id: string; label: string }[] };
      const archived = ((await call('board.getArchive', { projectId, viewKey })) as { columns: { columnId: string }[] }).columns.map((c) => c.columnId);
      const labels = ((await call('label.get', { projectId })) as { labels: { id: string; name: string }[] }).labels;
      const all = board.columns.map((c) => ({ id: c.id, label: c.label }));
      return { hidden: false, state, columns: all.filter((c) => !archived.includes(c.id)), allColumns: all, labels: labels.map((l) => ({ id: l.id, name: l.name })) };
    },
    [projectId, viewKey, skip],
    (notices) => notices.some((n) => (n.projectId === projectId && (n.entityKind === 'board' || n.entityKind === 'label')) || (n.entityKind === 'project' && n.entityId === projectId)),
  );
  const [busy, setBusy] = useState(false);
  const data = q.data ?? EMPTY;
  const { reload } = q;
  const names = useMemo<NameLookup>(
    () => ({ column: (id) => data.allColumns.find((c) => c.id === id)?.label ?? null, label: (id) => data.labels.find((l) => l.id === id)?.name ?? null }),
    [data.allColumns, data.labels],
  );
  const run = useCallback(
    async (method: string, params: unknown): Promise<string | null> => {
      if (data.hidden) return 'Les règles sont encore en chargement : réessayez dans un instant.';
      setBusy(true);
      try {
        await (call as unknown as (m: string, p: unknown) => Promise<unknown>)(method, params);
        reload();
        if (method === 'automation.setPaused') wakeAfterPause({ projectId, paused: (params as { paused: boolean }).paused });
        return null;
      } catch (e) {
        return toApiError(e).message;
      } finally {
        setBusy(false);
      }
    },
    [data.hidden, reload, projectId],
  );
  return {
    ready: skip || q.data !== undefined || q.error !== null,
    error: q.error ? q.error.message : null,
    hidden: data.hidden,
    state: data.state,
    writable,
    busy,
    columns: data.columns,
    labels: data.labels,
    names,
    reload,
    save: (x) => (x.id === undefined ? run('rule.create', { projectId, viewKey, name: x.name, spec: x.spec }) : run('rule.update', { projectId, id: x.id, name: x.name, spec: x.spec })),
    setEnabled: (id, enabled) => run('rule.update', { projectId, id, enabled }),
    setAside: (id, aside) => run(aside ? 'rule.archive' : 'rule.restore', { projectId, id }),
    setPaused: (paused) => run('automation.setPaused', { projectId, paused }),
    setCap: (maxPerHour) => run('rule.setCap', { projectId, maxPerHour }),
  };
}
