/**
 * Annuler un geste défait aussi ce que les automatismes avaient fait à cause de lui (D-603). Ce qu'ils ont écrit est gardé le temps de la
 * session, dans une table temporaire : un lot annulé la remet avec le reste. Ce qui a changé depuis n'est jamais écrasé : il reste, et c'est dit.
 */
import type { FieldValues, Item } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { jsonEqual } from '../../../core/domain/canonical';
import type { WorkspaceSession } from '../../workspace/session';

/** Une chose écrite par un automatisme. */
export type Effect =
  | { kind: 'state'; item: string; to: string }
  | { kind: 'fields'; item: string; before: FieldValues; after: FieldValues }
  | { kind: 'made'; gesture: string; id: string }
  | { kind: 'create'; item: string; rev: number };

/** Un automatisme qui a agi. */
export interface Fired {
  run: string;
  flow: string;
  name: string;
  item: string;
  effects: Effect[];
}

/** Ce que change un geste de statut ; les autres gestes portent la clé de leurs champs. */
export const STATE_KEY = '@state';
const KEPT = 500;

export class FlowMemory {
  constructor(private readonly s: WorkspaceSession) {}

  open(): void {
    this.s.db.exec('CREATE TEMP TABLE IF NOT EXISTS flow_memory (n INTEGER PRIMARY KEY, item TEXT NOT NULL, keys TEXT NOT NULL, fired TEXT NOT NULL)');
  }

  /** Après un geste d'une personne. Sans effet, il est quand même retenu s'il en recouvre un autre : annuler le second ne défait pas le premier. */
  keep(item: string, keys: readonly string[], fired: readonly Fired[]): void {
    if (keys.length === 0 || (fired.length === 0 && !this.last(item, keys))) return;
    this.s.db.run('INSERT INTO flow_memory (item, keys, fired) VALUES (?, ?, ?)', item, JSON.stringify(keys), JSON.stringify(fired));
    this.s.db.run('DELETE FROM flow_memory WHERE n <= (SELECT MAX(n) FROM flow_memory) - ?', KEPT);
  }

  /** Ce que le dernier geste sur ces champs (ou sur le statut) avait réveillé ; oublié aussitôt. */
  take(item: string, keys: readonly string[]): Fired[] {
    const row = this.last(item, keys);
    if (!row) return [];
    this.s.db.run('DELETE FROM flow_memory WHERE n = ?', row.n);
    return JSON.parse(row.fired) as Fired[];
  }

  private last(item: string, keys: readonly string[]): { n: number; fired: string } | undefined {
    return this.s.db
      .all<{ n: number; keys: string; fired: string }>('SELECT n, keys, fired FROM flow_memory WHERE item = ? ORDER BY n DESC', item)
      .find((r) => (JSON.parse(r.keys) as string[]).some((k) => keys.includes(k)));
  }
}

/** Champs que deux lectures d'un élément ne portent pas pareil. */
export const changedKeys = (a: FieldValues, b: FieldValues): string[] => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !jsonEqual(a[k] ?? null, b[k] ?? null));
export const pickFields = (item: Pick<Item, 'fields'>, keys: readonly string[]): FieldValues => Object.fromEntries(keys.map((k) => [k, item.fields[k] ?? null]));

/** Défait une chose écrite par l'automatisme `flow` ; `false` : elle a changé depuis, ou ne se défait plus. */
export function revert(s: WorkspaceSession, e: Effect, flow: string): boolean {
  try {
    return s.tx(() => {
      if (e.kind === 'made') {
        s.itemHooks.gestures.get(e.gesture)?.undo(s, e.id);
        return true;
      }
      const item = s.items.get(e.item);
      if (item.deletedAt) return e.kind === 'create';
      const at = { id: item.id, rev: item.rev, correlationId: flow };
      switch (e.kind) {
        case 'create':
          if (item.rev !== e.rev) return false;
          s.items.delete(at);
          return true;
        case 'state':
          if (item.state !== e.to) return false;
          s.items.undoTransition(at);
          return true;
        case 'fields': {
          const mine = Object.keys(e.after).filter((k) => jsonEqual(item.fields[k] ?? null, e.after[k] ?? null));
          if (mine.length > 0) s.items.update({ ...at, fields: Object.fromEntries(mine.map((k) => [k, e.before[k] ?? null])) });
          return mine.length === Object.keys(e.after).length;
        }
      }
    });
  } catch (err) {
    if (err instanceof PosError) return false;
    throw err;
  }
}
