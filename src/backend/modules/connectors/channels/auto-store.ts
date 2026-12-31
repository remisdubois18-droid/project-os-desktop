/**
 * Avis automatiques d'un canal (D-1350) : réglage, accord et file d'attente, propres au poste comme le canal.
 *
 * `noteItem` est appelé dans la transaction du geste : un geste annulé par son échec n'est jamais annoncé. Rien ne part d'ici.
 */
import { autoGesture, autoMerge, autoValues, type AutoGestures, type AutoSpec } from '../../../../core/connectors/channels/auto';
import { autoSpecSchema, type ChannelAuto } from '../../../../core/contracts/api/connectors-canaux';
import type { Item } from '../../../../core/contracts/entities';
import { sameName } from '../../../../core/domain/workcal-resolve';
import { findType } from '../../../../core/domain/method-model';
import type { PersonNameHolder, ProjectFilter } from '../../../../core/people/fields';
import { checksumOf } from '../../../util/hash';
import { parseJson } from '../../../util/json';
import type { WorkspaceSession } from '../../../workspace/session';
import { checkRow, countChanges } from '../health/store';

export interface AutoRow {
  channel_id: string;
  project_id: string;
  spec: string;
  active: number;
  since: string;
  owner_id: string;
  owner_name: string;
  /** Empreinte du dossier de l'Espace de travail : une copie ouverte ailleurs n'envoie rien. */
  place: string;
  /** Le même qu'au coffre, renouvelé à chaque message : une sauvegarde restaurée ou une adresse changée ailleurs ne l'a plus. */
  token: string;
  stopped: string | null;
  failures: number;
  retry_at: string | null;
  last_error: string | null;
}

export interface WaitingRow {
  item_id: string;
  created: number;
  before: string;
  after: string;
  first_at: string;
  last_at: string;
  /** Avance à chaque geste : un geste fait pendant un envoi n'est pas oublié. */
  gestures: number;
}

/** Une reprise ou une synchronisation rapporte un travail fait ailleurs : elle n'est pas annoncée, comme pour les automatismes (D-603). */
const REPRISE = /^(imports|connectors)\./;

export const autoPlace = (s: WorkspaceSession): string => checksumOf({ kind: 'channel-auto-place', path: s.db.path });

export const ELSEWHERE = 'Cet Espace de travail vient d’une copie ou d’une sauvegarde, ou l’adresse du canal a été changée ailleurs.';

export const gesturesOf = (w: Pick<WaitingRow, 'created' | 'before' | 'after'>): AutoGestures => ({ created: !!w.created, before: parseJson(w.before, {}), after: parseJson(w.after, {}) });

export const autoRow = (s: WorkspaceSession, channelId: string): AutoRow | undefined => s.db.get<AutoRow>('SELECT * FROM connector_channel_autos WHERE channel_id = ?', channelId);

/** Réglage illisible : aucun accord. */
export function specOf(r: Pick<AutoRow, 'spec'>): AutoSpec | null {
  const parsed = autoSpecSchema.safeParse(parseJson<unknown>(r.spec, null));
  return parsed.success ? parsed.data : null;
}

/** `token` : celui du coffre ; `undefined` : coffre verrouillé, on ne sait pas. */
export function autoSummary(s: WorkspaceSession, channelId: string, token: string | null | undefined): ChannelAuto | null {
  const r = autoRow(s, channelId);
  const spec = r && specOf(r);
  if (!r || !spec) return null;
  const moved = !!r.active && (r.place !== autoPlace(s) || (token !== undefined && token !== r.token));
  const def = s.projects.methodOf(s.projects.get(r.project_id));
  const waiting = s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM connector_channel_waiting WHERE channel_id = ?', channelId)!.n;
  return {
    active: !!r.active && !moved,
    spec,
    since: r.since,
    by: r.owner_name,
    mine: r.owner_id === s.actor.id,
    stopped: moved ? ELSEWHERE : r.stopped,
    waiting: Number(waiting),
    unsure: unsureOf(s, channelId),
    problem: r.active && !moved && r.last_error ? { text: r.last_error, again: r.failures > 0 } : null,
    typeLabels: spec.types.flatMap((t) => findType(def, t)?.pluralLabel ?? []),
  };
}

/** Éléments partis sans réponse sûre de l'outil, comptés jusqu'à « J'ai vu » (D-1488), avec l'état de la connexion. */
export const noteUnsure = (s: WorkspaceSession, channelId: string, count: number): void => countChanges(s, 'channel', channelId, count);
export const unsureOf = (s: WorkspaceSession, channelId: string): number => Number(checkRow(s, 'channel', channelId)?.changed_count ?? 0);

/**
 * Éléments retirés de la file (`item` : celui-ci seulement) alors qu'un essai a peut-être déjà été publié : ils sont comptés, puisque rien ne
 * le confirmera plus. Rend leur nombre.
 */
export function dropWaiting(s: WorkspaceSession, channelId: string, item?: string): number {
  const last = s.db.get<{ outcome: string; at: string }>("SELECT outcome, at FROM connector_channel_sends WHERE channel_id = ? AND kind = 'auto' ORDER BY at DESC, rowid DESC LIMIT 1", channelId);
  const tried = last?.outcome === 'unknown' && Number(autoRow(s, channelId)?.failures ?? 0) > 0 ? last.at : null;
  const gone = s.db.all<{ item_id: string; first_at: string }>('SELECT item_id, first_at FROM connector_channel_waiting WHERE channel_id = ?', channelId).filter((w) => item === undefined || w.item_id === item);
  const unsure = tried === null ? 0 : gone.filter((w) => w.first_at <= tried).length;
  if (unsure > 0) noteUnsure(s, channelId, unsure);
  for (const w of gone) s.db.run('DELETE FROM connector_channel_waiting WHERE channel_id = ? AND item_id = ?', channelId, w.item_id);
  return unsure;
}

/** Retire l'accord ; `reason` : dit à la personne, `null` si c'est elle qui arrête. Rend vrai s'il y en avait un. */
export function revokeAuto(s: WorkspaceSession, channelId: string, reason: string | null): boolean {
  const was = !!autoRow(s, channelId)?.active;
  dropWaiting(s, channelId);
  s.db.run('UPDATE connector_channel_autos SET active = 0, stopped = ?, failures = 0, retry_at = NULL, last_error = NULL WHERE channel_id = ?', was ? reason : null, channelId);
  return was;
}

/** Note un geste sur un élément pour chaque canal qui l'annonce ; `before` : `null` à la création. Ne fait jamais échouer le geste. */
export function noteItem(s: WorkspaceSession, item: Item, before: Item | null): void {
  if (REPRISE.test(s.callInfo().method ?? '')) return;
  try {
    const rows = s.db.all<AutoRow>('SELECT * FROM connector_channel_autos WHERE project_id = ? AND active = 1 AND owner_id = ?', item.projectId, s.actor.id).filter((r) => r.place === autoPlace(s));
    if (rows.length === 0) return;
    s.tx(() => {
      const def = s.projects.methodOf(s.projects.get(item.projectId));
      const now = autoValues(def, item);
      const at = s.clockNow();
      for (const r of rows) {
        const spec = specOf(r);
        if (!spec?.types.includes(item.typeKey)) continue;
        const changed = before ? autoGesture(spec.events, autoValues(def, before), now) : spec.events.includes('created') ? { before: {}, after: now } : null;
        if (!changed) continue;
        const known = s.db.get<WaitingRow>('SELECT * FROM connector_channel_waiting WHERE channel_id = ? AND item_id = ?', r.channel_id, item.id);
        const next: AutoGestures = { created: !before, ...changed };
        const all = known ? autoMerge(gesturesOf(known), next) : next;
        s.db.run(
          `INSERT INTO connector_channel_waiting (channel_id, item_id, project_id, created, before, after, first_at, last_at, gestures) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
           ON CONFLICT (channel_id, item_id) DO UPDATE SET created = excluded.created, before = excluded.before, after = excluded.after, last_at = excluded.last_at, gestures = gestures + 1`,
          r.channel_id, item.id, item.projectId, all.created ? 1 : 0, JSON.stringify(all.before), JSON.stringify(all.after), at, at,
        );
        s.notify({ entityKind: 'connector_channel', entityId: r.channel_id, projectId: item.projectId, action: 'connector_channel.waiting' });
      }
    });
  } catch (e) {
    console.error('[connectors] avis automatique', e instanceof Error ? e.message : e);
  }
}

/** Noms de personnes en attente d'envoi : ils suivent un renommage, sans jamais retenir un retrait. */
export class WaitingPersonNames implements PersonNameHolder {
  readonly what = ['changement à annoncer', 'changements à annoncer'] as const;
  constructor(private readonly s: WorkspaceSession) {}

  usage(): number {
    return 0;
  }

  replace(from: string, to: string, _correlationId: string, within?: ProjectFilter): number {
    let n = 0;
    for (const w of this.s.db.all<WaitingRow & { channel_id: string; project_id: string }>('SELECT * FROM connector_channel_waiting')) {
      if (within?.(w.project_id) === false) continue;
      const { before, after } = gesturesOf(w);
      const renamed = (v: AutoGestures['before']) => JSON.stringify(v.who ? { ...v, who: v.who.map((x) => (sameName(x, from) ? to : x)) } : v);
      const next = [renamed(before), renamed(after)] as const;
      if (next[0] === JSON.stringify(before) && next[1] === JSON.stringify(after)) continue;
      this.s.db.run('UPDATE connector_channel_waiting SET before = ?, after = ? WHERE channel_id = ? AND item_id = ?', ...next, w.channel_id, w.item_id);
      n += 1;
    }
    return n;
  }
}
