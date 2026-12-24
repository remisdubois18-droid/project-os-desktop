/**
 * Chargeur de « Pour vous » (BAO-21, étape 2 ; UC-16, UC-37, UC-42), séparé du chargeur des rappels : il ne les retarde pas et est
 * annulé à la sortie de l'espace (`cancelActivity`, comme `cancelReminders`).
 *
 * Source unique : `history.list` (genres `item`, `comment` et, depuis l'étape 3, `document_review`), appelé projet par projet.
 * Aucun `items.get` : titres et références viennent des événements. Une lecture en échec est **dite**, jamais une liste vide trompeuse.
 *
 * Personnes (pour reconnaître une mention) : `profile.get` passé à `peopleFrom`, complété par la liste des personnes (`people.list`),
 * comme les écrans des projets ; le centre des rappels est monté hors du contexte des personnes. L'acteur du poste est l'identifiant
 * du profil, celui que l'historique garde pour les gestes du poste.
 */
import { computeForYou, type ActivityResult } from '../../../core/activity';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { peopleFrom, withPeopleList } from '../../components/people-context';
import { ensureLatest, loadGenerations, SupersededLoadError } from '../../api/load-generations';

/** Horizon lu : 14 jours, et au plus 200 événements par projet (l'écran le dit). */
export const ACTIVITY_DAYS = 14;
export const ACTIVITY_EVENTS_PER_PROJECT = 200;

export interface ActivitySkipped {
  /** Projets dont la lecture a échoué. */
  failed: number;
}

export interface ActivityLoad {
  /** `false` : personne de l'écran inconnue (ni fiche « moi », ni nom de profil) : aucune ligne n'est calculée. */
  identified: boolean;
  result: ActivityResult;
  /** Marque « vu jusqu'ici » de ce poste ; `null` : jamais posée, ou non lue. */
  mark: number | null;
  /** La marque a pu être lue, donc peut s'écrire. */
  markAvailable: boolean;
  /** Lecture de la marque « vu » en échec : toutes les lignes paraissent nouvelles, et c'est dit. */
  seenFailed?: boolean;
  /** Plus grand numéro d'ordre lu (ce que « Tout marquer comme vu » pose). */
  lastSeq: number | null;
  skipped: ActivitySkipped;
  /** Dans une équipe (D-540), les gestes des collègues arrivent d'eux-mêmes. */
  team?: boolean;
}

const generations = loadGenerations();

/** À appeler quand le centre est démonté (espace quitté) : le chargement en cours cesse d'appeler le noyau. */
export const cancelActivity = (): void => generations.cancel();

export const EMPTY_ACTIVITY: ActivityLoad = {
  identified: false,
  result: { lines: [], mentionsUnread: false },
  mark: null,
  markAvailable: false,
  lastSeq: null,
  skipped: { failed: 0 },
};

export async function loadActivity(now: Date = new Date()): Promise<ActivityLoad> {
  const isLatest = generations.start();
  const profile = await call('profile.get');
  ensureLatest(isLatest);
  const profileName = profile.name.trim();
  const peopleList = await call('people.list', undefined).catch(() => null);
  ensureLatest(isLatest);
  // RCD-01 (audit du 21/12/2026) : « moi » est la fiche marquée « moi » de la liste des personnes (D-319), comme « Mon travail »
  // (`currentPerson`) ; sans fiche « moi » ou liste illisible, le nom du profil.
  const own = peopleList?.people.find((p) => p.me);
  const ownName = own?.name.trim() ?? '';
  const meName = ownName || profileName || null;
  if (meName === null) return EMPTY_ACTIVITY;
  const people = withPeopleList(peopleFrom(profile), peopleList);
  let seenFailed = false;
  const seen = await call('activity.seen').catch(() => {
    seenFailed = true;
    return { seq: null };
  });
  ensureLatest(isLatest);

  const team = await call('team.presence').catch(() => null);
  ensureLatest(isLatest);

  const skipped: ActivitySkipped = { failed: 0 };
  const list: ProjectSummary[] = await call('projects.list', { status: ['active'] });
  ensureLatest(isLatest);
  const inputs: Parameters<typeof computeForYou>[0][number][] = [];
  for (const summary of list) {
    if (summary.copy || summary.handedBack) continue;
    try {
      ensureLatest(isLatest);
      const detail = await call('projects.get', { id: summary.id });
      ensureLatest(isLatest);
      const events = await call('history.list', { projectId: summary.id, kinds: ['item', 'comment', 'document_review'], limit: ACTIVITY_EVENTS_PER_PROJECT });
      inputs.push({ id: summary.id, name: summary.name, code: summary.code, definition: detail.method.definition, events });
    } catch (e) {
      if (e instanceof SupersededLoadError) throw e;
      skipped.failed++;
    }
  }
  ensureLatest(isLatest);
  const since = new Date(now.getTime() - ACTIVITY_DAYS * 86_400_000).toISOString();
  const result = computeForYou(inputs, { actorId: profile.id, name: meName, otherNames: own?.aliases.map((a) => a.name) ?? [], ownMarks: team?.ownMarks ?? [] }, people, { since });
  let lastSeq: number | null = null;
  for (const p of inputs) for (const e of p.events) lastSeq = lastSeq === null ? e.seq : Math.max(lastSeq, e.seq);
  return { identified: true, result, mark: seen.seq, markAvailable: !seenFailed, ...(seenFailed ? { seenFailed } : {}), lastSeq, skipped, team: team?.team ?? false };
}
