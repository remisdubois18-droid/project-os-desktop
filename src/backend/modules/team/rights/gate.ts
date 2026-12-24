/**
 * Refus avant l'écriture et à la réception (D-535). Chez l'auteur, `checkOwnLots` est appelé par le relevé (D-532) juste avant la validation de la
 * transaction : une erreur l'annule en entier. À la réception, `judgeReceived` rend la raison, gardée avec le lot.
 */
import { PosError } from '../../../../core/contracts/errors';
import type { MethodDefinition } from '../../../../core/contracts/method';
import type { ProjectTeamRights } from '../../../../core/contracts/entities';
import type { TeamProjectScope, TeamScope } from '../../../../core/contracts/team';
import { teamScopeKey } from '../../../../core/contracts/team';
import type { TeamOpRef, TeamRefusal, TeamState } from '../../../../core/team/acts';
import { TEAM_RUBRICS } from '../../../../core/team/profiles';
import { lotAuthor } from '../../../../core/team/rights/author';
import { judgeLot, projectKey, projectRight, refusalMessage, rightOn, withoutLocalErasures, type JudgedLot, type MethodRef, type Refusal, type RightsFacts } from '../../../../core/team/rights/judge';
import type { WorkspaceSession } from '../../../workspace/session';
import { teamHere, type TeamHere } from './port';

export type LotRefusal = { from: 'team'; reason: TeamRefusal } | { from: 'rows'; refusal: Refusal };

/** Juge un lot reçu, morceaux réunis. `null` : accepté. */
export function judgeReceived(team: TeamState, ref: TeamOpRef, lot: JudgedLot, facts: RightsFacts): LotRefusal | null {
  const verdict = lotAuthor(team, ref);
  if (!verdict.ok) return { from: 'team', reason: verdict.reason };
  const refusal = judgeLot(lot, verdict.author, facts);
  return refusal && { from: 'rows', refusal };
}

const TEAM_REFUSALS: Readonly<Record<TeamRefusal, string>> = {
  unknown: 'Cet ordinateur n’est pas inscrit dans l’équipe : rien n’a été enregistré.',
  removed: 'Cet ordinateur a été retiré de l’équipe : rien n’a été enregistré dans ce projet partagé.',
  forked: 'L’équipe a écarté cet ordinateur, car une copie de ses données a servi ailleurs. Rien n’a été enregistré.',
  project: 'Ce projet n’est plus partagé : rien n’a été enregistré.',
  access: refusalMessage({ code: 'noAccess' }),
};

/**
 * Refuse un geste de la personne avant son enregistrement, et rend les lots à envoyer. Ils ne sont pas toujours ceux reçus : effacer un projet
 * privé retire sa trace du Journal d'un projet partagé ici seulement (`withoutLocalErasures`). `factsOf` : ce que cet ordinateur sait de la portée.
 */
export function checkOwnLots(session: WorkspaceSession, lots: readonly JudgedLot[], factsOf: (scope: TeamScope) => Omit<RightsFacts, 'typeTraits'>): JudgedLot[] {
  const here = teamHere(session);
  if (!here) return [];
  const typeTraits = typeTraitsOf(session);
  const kept: JudgedLot[] = [];
  for (const whole of lots) {
    const verdict = lotAuthor(here.state, here.nextRef(whole.scope));
    if (!verdict.ok) throw new PosError('FORBIDDEN', TEAM_REFUSALS[verdict.reason]);
    const lot = withoutLocalErasures(whole, verdict.author);
    if (lot.rows.length === 0) continue;
    const facts = factsOf(lot.scope);
    const refusal = judgeLot(lot, verdict.author, {
      known: facts.known.bind(facts),
      value: facts.value.bind(facts),
      itemType: facts.itemType.bind(facts),
      projectMethod: facts.projectMethod.bind(facts),
      typeTraits,
    });
    if (refusal) throw new PosError('FORBIDDEN', refusalMessage(refusal));
    kept.push(lot);
  }
  return kept;
}

/** Traits de chaque type d'une version de méthode installée ici. Une version publiée ne change plus ; un brouillon se relit. */
export function typeTraitsOf(session: WorkspaceSession): RightsFacts['typeTraits'] {
  const known = session.service('team.rights.traits', () => new Map<string, ReadonlyMap<string, readonly string[]>>());
  return (method: MethodRef) => {
    const id = `${method.key} ${method.version}`;
    const cached = known.get(id);
    if (cached) return cached;
    const row = session.db.get<{ definition: string; status: string }>('SELECT definition, status FROM method_versions WHERE method_key = ? AND version = ?', method.key, method.version);
    if (!row) return null;
    const traits = new Map((JSON.parse(row.definition) as MethodDefinition).objectTypes.map((t) => [t.key, t.traits]));
    if (row.status !== 'draft') known.set(id, traits);
    return traits;
  };
}

/* ------------------------------------------------------------------ Ce que la personne de cet ordinateur peut faire */

/**
 * La portée partagée d'un projet. Deux ordinateurs ont pu partager le même projet : celle ouverte à la personne d'abord. Un collègue qui partage
 * sa copie sans rien ouvrir à la personne ne touche pas au projet qu'elle tient ici : `null`.
 */
export function sharedScope(here: TeamHere, projectId: string): TeamProjectScope | null {
  const scopes = here.state.listProjects().filter((p) => p.id === projectId).sort((a, b) => (teamScopeKey(a) < teamScopeKey(b) ? -1 : 1));
  return scopes.find((p) => here.state.accessOf(p, here.memberId).kind !== 'none') ?? scopes.find((p) => here.state.tookPart(p, here.memberId)) ?? null;
}

/** Droits de la personne de cet ordinateur dans un projet ; `null` : projet non partagé, rien n'est limité. */
export function myRights(session: WorkspaceSession, projectId: string): ProjectTeamRights | null {
  const here = teamHere(session);
  const scope = here && sharedScope(here, projectId);
  if (!here || !scope) return null;
  const verdict = lotAuthor(here.state, here.nextRef(scope));
  const right = (verdict.ok ? verdict.author.projects.get(projectKey(scope)) : undefined) ?? projectRight({});
  return { owner: right.owner, rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, rightOn(right, r)])) as ProjectTeamRights['rights'] };
}
