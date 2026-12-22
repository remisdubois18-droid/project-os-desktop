/**
 * Chargeur de « Pour vous » (BAO-21, étape 2 ; UC-16, UC-37, UC-42), séparé du chargeur des rappels : il ne les retarde pas et est
 * annulé à la sortie de l'espace (`cancelActivity`, comme `cancelReminders`).
 *
 * Source unique : `history.list` (genres `item`, `comment` et, depuis l'étape 3, `document_review`), appelé projet par projet par `call`
 * (`readProjectRights` permet tout en V1, D-313). Le résultat est déjà
 * réduit aux éléments que le compte lit (`filterHistoryEvents`). Aucun `items.get` : titres et références viennent des événements.
 * Une lecture sautée (échec) est **dite**, jamais une liste vide trompeuse.
 *
 * Identité : la règle de `readScreenScope` (compte courant en équipe, nom du profil hors équipe), appliquée à **une seule** lecture de
 * `access.status`, celle dont viennent aussi le compte et les personnes (relance 1 : deux lectures pouvaient nommer deux comptes). Si
 * le compte de la lecture des droits n'est plus celui-là (changement de compte pendant le chargement), le chargement s'arrête sans autre
 * appel (`SupersededLoadError`) : l'avis du changement de compte en relance un. Personnes (pour reconnaître une mention) : la
 * même composition que les écrans des projets — `access.status` et `profile.get` passés à `peopleFrom`, complétés par la liste des
 * personnes (`people.list`, lue seulement avec le droit) ; le centre des rappels est monté hors du contexte des personnes. L'acteur
 * du poste hors équipe est l'identifiant du profil (`profile.get`), celui que l'historique garde pour les gestes du poste.
 */
import { computeForYou, type ActivityResult } from '../../../core/activity';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { call } from '../../api/client';
import { peopleFrom, withPeopleList } from '../../components/people-context';
import { loadGenerations, readProjectRights, SupersededLoadError } from '../../components/permissions';

/** Horizon lu : 14 jours, et au plus 200 événements par projet (l'écran le dit). */
export const ACTIVITY_DAYS = 14;
export const ACTIVITY_EVENTS_PER_PROJECT = 200;

export interface ActivitySkipped {
  /** Projets dont l'historique n'est pas lu faute de droit. */
  projects: number;
  /** Projets dont la lecture a échoué. */
  failed: number;
  /** Liste des projets non lue. */
  list?: boolean;
}

export interface ActivityLoad {
  /** `false` : personne de l'écran inconnue (aucun compte choisi, ou lecture en échec) : aucune ligne n'est calculée. */
  identified: boolean;
  team: boolean;
  result: ActivityResult;
  /** Marque « vu jusqu'ici » de ce poste et de ce compte ; `null` : jamais posée, ou non lue. */
  mark: number | null;
  /** La marque peut s'écrire (compte choisi). */
  markAvailable: boolean;
  /** Lecture de la marque « vu » en échec : toutes les lignes paraissent nouvelles, et c'est dit. */
  seenFailed?: boolean;
  /** Plus grand numéro d'ordre lu (ce que « Tout marquer comme vu » pose). */
  lastSeq: number | null;
  skipped: ActivitySkipped;
}

const RIGHTS = ['projects.get', 'history.list'] as const;
const generations = loadGenerations();

/** À appeler quand le centre est démonté (espace quitté) : le chargement en cours cesse d'appeler le noyau. */
export const cancelActivity = (): void => generations.cancel();

export const EMPTY_ACTIVITY: ActivityLoad = {
  identified: false,
  team: false,
  result: { lines: [], mentionsUnread: false },
  mark: null,
  markAvailable: false,
  lastSeq: null,
  skipped: { projects: 0, failed: 0 },
};

export async function loadActivity(now: Date = new Date()): Promise<ActivityLoad> {
  const isLatest = generations.start();
  const ensure = () => {
    if (!isLatest()) throw new SupersededLoadError();
  };
  const profile = await call('profile.get');
  ensure();
  const team = false;
  const accountId = null;
  const profileName = profile.name.trim();
  const peopleList = await call('people.list', undefined).catch((e: unknown) => {
    if (e instanceof SupersededLoadError) throw e;
    return null;
  });
  ensure();
  // RCD-01 (audit du 21/12/2026) : « moi » est la fiche marquée « moi » de la liste des personnes (D-319), comme « Mon travail »
  // (`currentPerson`) ; sans fiche « moi » ou liste illisible, le nom du profil.
  const ownName = peopleList?.people.find((p) => p.me)?.name.trim() ?? '';
  const meName = ownName || profileName || null;
  if (meName === null) return { ...EMPTY_ACTIVITY, team };
  const people = withPeopleList(peopleFrom(profile), peopleList);
  let seenFailed = false;
  const seen = await call('activity.seen').catch(() => {
    seenFailed = true;
    return { available: false, seq: null };
  });
  ensure();

  const rights = await readProjectRights(RIGHTS, isLatest);
  rights.ensureCurrent();
  const skipped: ActivitySkipped = { projects: 0, failed: 0 };
  const list: ProjectSummary[] | null = await call('projects.list', { status: ['active'] });
  rights.ensureCurrent();
  const inputs: Parameters<typeof computeForYou>[0][number][] = [];
  if (list === null) skipped.list = true;
  for (const summary of list ?? []) {
    if (summary.copy || summary.handedBack) continue;
    try {
      const can = await rights.forProject(summary.id, false);
      if (!can('projects.get') || !can('history.list')) {
        skipped.projects++;
        continue;
      }
      rights.ensureCurrent();
      const detail = await call('projects.get', { id: summary.id });
      rights.ensureCurrent();
      const events = await call('history.list', { projectId: summary.id, kinds: ['item', 'comment', 'document_review'], limit: ACTIVITY_EVENTS_PER_PROJECT });
      inputs.push({ id: summary.id, name: summary.name, code: summary.code, definition: detail.method.definition, events });
    } catch (e) {
      if (e instanceof SupersededLoadError) throw e;
      skipped.failed++;
    }
  }
  rights.ensureCurrent();
  const since = new Date(now.getTime() - ACTIVITY_DAYS * 86_400_000).toISOString();
  const me = { team, accountId, actorId: team ? accountId : profile.id, name: meName };
  const result = computeForYou(inputs, me, people, { since });
  let lastSeq: number | null = null;
  for (const p of inputs) for (const e of p.events) lastSeq = lastSeq === null ? e.seq : Math.max(lastSeq, e.seq);
  return { identified: true, team, result, mark: seen.seq, markAvailable: seen.available, ...(seenFailed ? { seenFailed } : {}), lastSeq, skipped };
}
