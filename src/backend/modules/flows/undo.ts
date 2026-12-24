/**
 * Annuler un geste défait aussi ce que les automatismes avaient fait à cause de lui (D-603). Ce qu'ils ont écrit est gardé le temps de la
 * session, dans une table temporaire : un lot annulé la remet avec le reste. Ce qui a changé depuis n'est jamais écrasé : il reste, et c'est dit.
 */
import type { FieldValues, Item } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { jsonEqual } from '../../../core/domain/canonical';
import { hasItemRight } from '../../../core/domain/project-writable';
import type { WorkspaceSession } from '../../workspace/session';
import type { UndoTarget } from '../types';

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
    this.s.db.exec('CREATE TEMP TABLE IF NOT EXISTS flow_memory (n INTEGER PRIMARY KEY, item TEXT NOT NULL, was TEXT NOT NULL, fired TEXT NOT NULL)');
  }

  /**
   * Après un geste d'une personne ; `was` : ce qu'il a changé, tel que c'était avant. Sans effet, il est quand même retenu s'il en recouvre un
   * autre : annuler le second ne défait pas le premier.
   */
  keep(item: string, was: FieldValues, fired: readonly Fired[]): void {
    const keys = Object.keys(was);
    if (keys.length === 0 || (fired.length === 0 && this.over(item, keys).length === 0)) return;
    this.s.db.run('INSERT INTO flow_memory (item, was, fired) VALUES (?, ?, ?)', item, JSON.stringify(was), JSON.stringify(fired));
    this.s.db.run('DELETE FROM flow_memory WHERE n <= (SELECT MAX(n) FROM flow_memory) - ?', KEPT);
  }

  /**
   * Ce que le geste annulé avait réveillé, dans l'ordre ; oublié aussitôt. Une fiche annule d'un coup plusieurs enregistrements du même champ :
   * tous ceux qui séparent la valeur d'aujourd'hui de celle qui revient. Un changement de statut peut revenir en deux appels, ses champs
   * ensuite : ils restent notés, sans effet, pour ne pas défaire à la place un geste plus ancien.
   */
  take(item: string, to: UndoTarget): Fired[] {
    const goal: FieldValues = to === null ? {} : 'state' in to ? { [STATE_KEY]: to.state } : to.fields;
    const keys = to === null ? [STATE_KEY] : Object.keys(goal);
    const rows = this.over(item, keys);
    // Un champ remis seul n'annule pas le changement de statut qui l'avait rempli.
    const barrier = keys.includes(STATE_KEY) ? -1 : rows.findIndex((r) => STATE_KEY in r.was);
    const mine = barrier < 0 ? rows : rows.slice(0, barrier);
    // Champ par champ : jusqu'à l'enregistrement qui partait de la valeur qui revient, sinon le dernier.
    const reach = keys.map((k) => {
      const back = to === null ? -1 : mine.findIndex((r) => k in r.was && jsonEqual(r.was[k] ?? null, goal[k] ?? null));
      return back >= 0 ? back : mine.findIndex((r) => k in r.was);
    });
    const taken = mine.filter((r, i) => keys.some((k, n) => k in r.was && i <= reach[n]!));
    for (const r of taken) {
      const rest = to === null ? [] : Object.entries(r.was).filter(([k]) => !keys.includes(k));
      if (rest.length === 0) this.s.db.run('DELETE FROM flow_memory WHERE n = ?', r.n);
      else this.s.db.run("UPDATE flow_memory SET was = ?, fired = '[]' WHERE n = ?", JSON.stringify(Object.fromEntries(rest)), r.n);
    }
    return taken.reverse().flatMap((r) => r.fired);
  }

  /** Gestes retenus sur ces champs, le dernier d'abord. */
  private over(item: string, keys: readonly string[]): { n: number; was: FieldValues; fired: Fired[] }[] {
    return this.s.db
      .all<{ n: number; was: string; fired: string }>('SELECT n, was, fired FROM flow_memory WHERE item = ? ORDER BY n DESC', item)
      .map((r) => ({ n: r.n, was: JSON.parse(r.was) as FieldValues, fired: JSON.parse(r.fired) as Fired[] }))
      .filter((r) => keys.some((k) => k in r.was));
  }
}

/** Champs que deux lectures d'un élément ne portent pas pareil. */
export const changedKeys = (a: FieldValues, b: FieldValues): string[] => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !jsonEqual(a[k] ?? null, b[k] ?? null));
export const pickFields = (item: Pick<Item, 'fields'>, keys: readonly string[]): FieldValues => Object.fromEntries(keys.map((k) => [k, item.fields[k] ?? null]));

/** Une personne s'en est servie depuis : sous-élément, commentaire, lien, temps passé, déplacement. Le supprimer emporterait son travail. */
const usedSince = (s: WorkspaceSession, id: string, flow: string): boolean =>
  !!s.db.get(
    `SELECT 1 AS x WHERE EXISTS (SELECT 1 FROM events WHERE entity_id = ?1 AND correlation_id IS NOT ?2)
     OR EXISTS (SELECT 1 FROM items WHERE parent_id = ?1 AND deleted_at IS NULL) OR EXISTS (SELECT 1 FROM links WHERE from_id = ?1 OR to_id = ?1)
     OR EXISTS (SELECT 1 FROM timesheets_entries WHERE item_id = ?1)`,
    id, flow,
  );

/** Le droit de supprimer se vérifie avant : un refus à la validation annulerait aussi le geste de la personne. */
function mayDelete(s: WorkspaceSession, item: Item): boolean {
  const teamRights = s.teamRightsOf?.(s, item.projectId);
  return !teamRights || hasItemRight({ teamRights }, s.projects.methodOf(s.projects.get(item.projectId)), item.typeKey, 'delete');
}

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
          if (item.rev !== e.rev || usedSince(s, item.id, flow) || !mayDelete(s, item)) return false;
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
