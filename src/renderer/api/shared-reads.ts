/**
 * Lectures demandées par plusieurs parties de l'écran (RCI-06, audit du 21/12/2026) : un seul appel, la même réponse pour toutes. Elle sert
 * encore un instant aux lectures qui s'enchaînent. Une écriture, d'où qu'elle vienne, oublie tout (`forgetSharedReads`) : une lecture partie
 * avant elle n'est jamais rejointe après elle, car une donnée périmée serait pire qu'une lecture de trop.
 */
import type { ApiResponse } from '../../core/contracts/api';
import { inReadLane, wantedAgain } from './read-lane';

/** Lectures vues en double après une écriture (mesure `tests/qualite/lectures-volume.spec.ts`) ; leur réponse n'est jamais modifiée par l'écran. */
const SHARED: ReadonlySet<string> = new Set(['items.list', 'people.list', 'profile.get', 'projects.get', 'projects.list', 'proposals.list', 'workcal.get', 'workspace.current']);

/** Méthode qui ne fait que lire, d'après son nom : elle ne périme aucune lecture en cours. Dans le doute, elle les périme. */
const READS = /\.(?:(?:get|list)(?:[A-Z]\w*)?|counts?|current|overview|register|read|seen|panels|progress|info|filesToCheck|relays|summary|conflicts|week|workdays)$/;

/** Suivi d'un travail en cours : jamais dans la file des lectures (`read-lane.ts`), son avancement s'afficherait en retard. */
const DIRECT = /\.progress$/;

/** Durée pendant laquelle une réponse sert encore, si rien n'a été écrit. */
export const SHARED_FOR_MS = 1_000;
/** Au-delà, une lecture restée sans réponse n'est plus rejointe : l'écran suivant fait la sienne (durée écoulée, pas l'heure du poste). */
export const JOINED_FOR_MS = 5_000;

const known = new Map<string, { since: number; reply: Promise<ApiResponse> }>();

/** Une écriture a abouti, ou des données ont changé ailleurs : plus aucune réponse d'avant ne sert. */
export function forgetSharedReads(): void {
  known.clear();
}

export async function throughSharedReads(method: string, params: unknown, batch: string | undefined, send: () => Promise<ApiResponse>): Promise<ApiResponse> {
  if (batch !== undefined || !SHARED.has(method)) {
    const reads = batch === undefined && READS.test(method);
    try {
      return await (reads && !DIRECT.test(method) ? inReadLane(send) : send());
    } finally {
      if (!reads) forgetSharedReads();
    }
  }
  const key = `${method} ${JSON.stringify(params ?? null)}`;
  const shared = known.get(key);
  if (shared && performance.now() - shared.since < JOINED_FOR_MS) {
    wantedAgain(shared.reply);
    return shared.reply;
  }
  const mine = inReadLane(send);
  known.set(key, { since: performance.now(), reply: mine });
  const forget = () => {
    if (known.get(key)?.reply === mine) known.delete(key);
  };
  // Une lecture refusée n'est pas resservie : la suivante la refait.
  mine.then((r) => (r.ok ? void setTimeout(forget, SHARED_FOR_MS) : forget()), forget);
  return mine;
}
