/**
 * Mandat D-288, tranche j4b (S04-c, D-297, D-298, D-301 ; UC-20, UC-27) — règles pures du noyau.
 *
 * (a) Règle de preuve unique (`carrierEvidence`, cadrage J4 § 4.2) : pour le rôle « Responsable du budget » de Marie Martin, un visa de
 *     Luc Petit compte s'il est daté (date déclarée, sinon jour du visa en place) dans une absence de Marie, non retirée, dont Luc est
 *     un délégataire relevé, d'un rôle prévu pour ce visa (M1 : délégataires du jalon réservé dont le rôle du visa est le décideur).
 *     Le visa accepté donne une note, jamais un manque ; les refus sont des manques aux phrases du cadrage § 2.2.
 * (b) Délégataires prévus du visa (M1) : jalon réservé seulement, et seulement pour son rôle décideur.
 * (c) Relevé du rôle au moment du visa (D-298, `visaStandingOf`) et ses textes ; date déclarée d'un visa reçu (D-301).
 * (d) Textes neutres des absences (« absence de … », jamais « absente »).
 */
import { describe, expect, it } from 'vitest';
import type { ProjectRoleAbsence } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { receivedDatesText, receivedOnError, sameStanding, visaStandingText, type VisaStanding } from '../../src/core/doc-reviews';
import { interpretMethod } from '../../src/core/domain/method-reader';
import {
  carrierEvidence,
  deliverableStatuses,
  evidenceRoleOf,
  proofWords,
  visaDayOf,
  visaDelegateRoles,
  visaStandingOf,
  type DocumentEvidenceFacts,
  type EvidenceReviewer,
  type EvidenceRole,
  type EvidenceSources,
} from '../../src/core/domain/obligations';
import { absenceLineText, holderAbsenceText } from '../../src/core/domain/role-absence';
import { phasesMethod } from '../../src/core/methods/builtin';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Instant du jour local donné à 10 h (le jour local qui compte ne dépend pas du fuseau de l'essai). */
const at = (day: string, hour = 10): string => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!, hour, 0, 0).toISOString();
};

const LUC = { roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null };
const ABSENCE: ProjectRoleAbsence = { id: 'abs1', from: '2026-12-10', to: '2026-12-20', holder: { person: 'Marie Martin', accountId: null }, delegates: [LUC] };

function roles(opts: { absences?: ProjectRoleAbsence[]; holder?: string; holderAccount?: string | null; suppleant?: string | null; suppleantAccount?: string | null } = {}): Record<string, EvidenceRole> {
  return {
    resp_budget: { key: 'resp_budget', label: 'Responsable du budget', person: opts.holder ?? 'Marie Martin', accountId: opts.holderAccount ?? null, ...(opts.absences ? { absences: opts.absences } : {}) },
    suppleant: { key: 'suppleant', label: 'Suppléant', person: opts.suppleant === undefined ? 'Luc Petit' : opts.suppleant, accountId: opts.suppleantAccount ?? null },
  };
}
const sourcesOf = (r: Record<string, EvidenceRole>): Pick<EvidenceSources, 'role'> => ({ role: (k) => r[k] ?? { key: k, label: k, person: null, accountId: null } });
const visa = (name: string, verdict: string | null, day: string, more: Partial<EvidenceReviewer> = {}): EvidenceReviewer => ({ accountId: null, name, verdict, givenAt: at(day), ...more });
const facts = (...reviewers: EvidenceReviewer[]): DocumentEvidenceFacts => ({ versions: 2, currentVersion: 2, lastValidatedVersion: 2, circuits: [{ version: 2, state: 'open', reviewers }] });
const DOC = { evidence: { level: 'visa' as const, visaRoles: ['resp_budget'] } };
const M1 = (k: string) => (k === 'resp_budget' ? ['suppleant'] : []);
const judge = (f: DocumentEvidenceFacts, r = roles({ absences: [ABSENCE] }), delegates: (k: string) => readonly string[] = M1, d: Souple = DOC) => carrierEvidence(d, true, f, sourcesOf(r), delegates);
const texts = (x: { gaps: { text: string }[] }) => x.gaps.map((g) => g.text);
const MISSING = 'visa de Marie Martin (« Responsable du budget ») manquant sur la version 2';
const NOTE = 'visé par Luc Petit pour Marie Martin, absence du 10/12 au 20/12';

describe('j4b (a) — visa par délégation lu par la règle de preuve unique', () => {
  it('Luc vise pendant l’absence : preuve faite, avec une note (jamais un manque)', () => {
    expect(judge(facts(visa('Luc Petit', 'favorable', '2026-12-15')))).toEqual({ gaps: [], version: 2, notes: [{ kind: 'delegation', text: NOTE }] });
  });

  it('bornes comprises : le 10 et le 20 acceptés ; le 9 et le 21 refusés, avec la phrase « hors de l’absence »', () => {
    for (const day of ['2026-12-10', '2026-12-20']) expect(judge(facts(visa('Luc Petit', 'favorable', day))).gaps, day).toEqual([]);
    for (const day of ['2026-12-09', '2026-12-21']) {
      const r = judge(facts(visa('Luc Petit', 'favorable', day)));
      expect(r.version, day).toBeNull();
      expect(r.notes, day).toBeUndefined();
      expect(texts(r), day).toEqual([`visa de Luc Petit (« Suppléant ») du ${day.slice(8)}/12, hors de l’absence de Marie Martin (du 10/12 au 20/12) : il ne vaut pas pour « Responsable du budget »`, MISSING]);
      expect(r.gaps.map((g) => g.kind)).toEqual(['delegation', 'visa']);
    }
  });

  it('date déclarée (D-301) : un visa reçu le 19, inscrit le 21, compte ; la date déclarée l’emporte sur la date d’inscription', () => {
    const r = visa('Luc Petit', 'favorable', '2026-12-21', { receivedOn: '2026-12-19' });
    expect(visaDayOf(r)).toBe('2026-12-19');
    expect(judge(facts(r)).gaps).toEqual([]);
    // Et l'inverse : inscrit pendant l'absence mais déclaré donné après, il ne compte pas.
    expect(judge(facts(visa('Luc Petit', 'favorable', '2026-12-15', { receivedOn: '2026-12-21' }))).version).toBeNull();
  });

  it('aucune absence déclarée : refus dit, puis le manque du titulaire', () => {
    expect(texts(judge(facts(visa('Luc Petit', 'favorable', '2026-12-15')), roles()))).toEqual([
      'visa de Luc Petit (« Suppléant ») : aucune absence de Marie Martin déclarée à cette date dans « Rôles du projet »',
      MISSING,
    ]);
  });

  it('absence retirée : sans effet, comme sans absence', () => {
    const r = judge(facts(visa('Luc Petit', 'favorable', '2026-12-15')), roles({ absences: [{ ...ABSENCE, withdrawnAt: at('2026-12-12') }] }));
    expect(r.version).toBeNull();
    expect(texts(r)[0]).toContain('aucune absence de Marie Martin déclarée à cette date');
  });

  it('titulaire remplacé : l’absence de Marie ne vaut plus pour Paul Durand, titulaire d’aujourd’hui', () => {
    const r = judge(facts(visa('Luc Petit', 'favorable', '2026-12-15')), roles({ absences: [ABSENCE], holder: 'Paul Durand' }));
    expect(r.version).toBeNull();
    expect(texts(r)).toContain('visa de Paul Durand (« Responsable du budget ») manquant sur la version 2');
  });

  it('délégataire non prévu (Paul Durand vise le 15) : refus dit', () => {
    expect(texts(judge(facts(visa('Paul Durand', 'favorable', '2026-12-15'))))).toEqual([
      'visa de Paul Durand : cette personne ne tient aucun rôle délégataire prévu par la méthode pour « Responsable du budget »',
      MISSING,
    ]);
  });

  it('méthode sans délégataire pour ce visa (jalon indicatif, ou rôle de visa non décideur) : refus dit une fois', () => {
    const r = judge(facts(visa('Luc Petit', 'favorable', '2026-12-15'), visa('Paul Durand', 'favorable', '2026-12-15')), undefined, () => []);
    expect(texts(r)).toEqual(['la méthode ne prévoit aucun délégataire pour le visa du rôle « Responsable du budget » sur ce document', MISSING]);
  });

  it('variante A+ : le délégataire relevé dans l’absence compte, même si « Suppléant » est tenu aujourd’hui par Paul ; Paul non', () => {
    const today = roles({ absences: [ABSENCE], suppleant: 'Paul Durand' });
    expect(judge(facts(visa('Luc Petit', 'favorable', '2026-12-15')), today).gaps).toEqual([]);
    expect(texts(judge(facts(visa('Paul Durand', 'favorable', '2026-12-15')), today))).toEqual([
      'visa de Paul Durand (« Suppléant ») : le délégataire nommé quand l’absence de Marie Martin du 10/12 au 20/12 a été déclarée est Luc Petit',
      MISSING,
    ]);
  });

  it('homonyme : un délégataire relevé avec compte se compare par le compte, jamais par le nom', () => {
    const withAccount: ProjectRoleAbsence = { ...ABSENCE, delegates: [{ ...LUC, accountId: 'acc-luc' }] };
    const r = roles({ absences: [withAccount], suppleantAccount: 'acc-luc' });
    expect(judge(facts(visa('Luc Petit', 'favorable', '2026-12-15')), r).version).toBeNull();
    expect(judge(facts(visa('Luc Petit', 'favorable', '2026-12-15', { accountId: 'acc-autre' })), r).version).toBeNull();
    expect(judge(facts(visa('Luc Petit', 'favorable', '2026-12-15', { accountId: 'acc-luc' })), r).gaps).toEqual([]);
  });

  it('visa changé après la fin de l’absence : la date du visa en place change, il tombe hors des dates', () => {
    expect(judge(facts(visa('Luc Petit', 'favorable', '2026-12-22'))).version).toBeNull();
  });

  it('défavorable et réserves : mêmes phrases que pour le titulaire, avec « pour Marie Martin »', () => {
    expect(texts(judge(facts(visa('Luc Petit', 'unfavorable', '2026-12-15'))))).toEqual(['visa défavorable de Luc Petit pour Marie Martin (« Responsable du budget ») sur la version 2']);
    const excluded = { evidence: { ...DOC.evidence, reserves: 'excluded' } };
    expect(texts(judge(facts(visa('Luc Petit', 'favorable_with_reserves', '2026-12-15')), undefined, M1, excluded))).toEqual([
      'visa de Luc Petit pour Marie Martin (« Responsable du budget ») avec réserves sur la version 2 : la méthode demande un visa favorable sans réserve',
    ]);
    // Réserves acceptées par la méthode : la preuve est faite.
    expect(judge(facts(visa('Luc Petit', 'favorable_with_reserves', '2026-12-15'))).gaps).toEqual([]);
  });

  it('le visa du titulaire prime : Marie vise elle-même, aucune note ; visa d’une autre version : sans effet', () => {
    expect(judge(facts(visa('Marie Martin', 'favorable', '2026-12-15'), visa('Luc Petit', 'favorable', '2026-12-15')))).toEqual({ gaps: [], version: 2 });
    const otherVersion: DocumentEvidenceFacts = { ...facts(), circuits: [{ version: 1, state: 'closed', reviewers: [visa('Luc Petit', 'favorable', '2026-12-15')] }] };
    expect(judge(otherVersion).version).toBeNull();
  });

  it('sans date de visa (port d’avant) : jamais de délégation (repli fermé) ; projets sans absence : texte d’avant', () => {
    expect(judge(facts({ accountId: null, name: 'Luc Petit', verdict: 'favorable' })).version).toBeNull();
    // Méthode et projet d'avant (aucune absence, aucun délégataire) : le visa d'un tiers ne change pas le texte.
    expect(texts(carrierEvidence(DOC, true, facts(visa('Paul Durand', 'favorable', '2026-12-15')), sourcesOf(roles())))).toEqual([MISSING]);
  });

  it('preuve gardée avec la décision : la note n’apparaît qu’avec le numéro de version (ligne `document_proof`)', () => {
    const proof = [{ label: 'Délibération budgétaire', version: 2, notes: [NOTE] }];
    expect(proofWords(proof, true)).toBe(`« Délibération budgétaire » version 2 (${NOTE})`);
    expect(proofWords(proof, false)).toBe('« Délibération budgétaire »');
  });
});

/** Méthode : point « Arbitrage budgétaire » (réservé ou indicatif) ; « Délibération budgétaire » à visa du rôle donné, contrôlée au point. */
function methode(approval: 'reserved' | 'indicative', visaRole = 'resp_budget'): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = 'user.j4b';
  d.formatVersion = 2;
  d.projectRoles = [{ key: 'resp_budget', label: 'Responsable du budget' }, { key: 'suppleant', label: 'Suppléant' }, { key: 'chef', label: 'Chef de projet' }];
  d.objectTypes.push({ key: 'delib', label: 'Délibération', pluralLabel: 'Délibérations', refPrefix: 'DEL', traits: ['document'], workflow: d.objectTypes[0].workflow, fields: [] });
  const point = { id: 'pt_arbitrage', label: 'Arbitrage budgétaire', level: 'required', deciderRole: 'resp_budget', ...(approval === 'reserved' ? { approval, delegateRoles: ['suppleant'] } : {}), checks: [] };
  d.phases = d.phases.map((p: Souple, i: number) => (i === 0 ? { ...p, points: [point] } : p));
  d.deliverables = [{ id: 'doc_delib', label: 'Délibération budgétaire', phase: d.phases[0].key, point: 'pt_arbitrage', typeKey: 'delib', obligation: 'required', evidence: { level: 'visa', visaRoles: [visaRole] } }];
  return d as MethodDefinition;
}

describe('j4b (b) — délégataires prévus du visa (M1) et règle unique au niveau du document attendu', () => {
  const doneState = (def: MethodDefinition) => def.workflows.find((w) => w.key === def.objectTypes[0]!.workflow)!.states.find((s) => s.category === 'done')!.key;
  const status = (def: MethodDefinition, r: Record<string, EvidenceRole>) => {
    const model = interpretMethod(def);
    const item: Souple = { id: 'it1', projectId: 'p1', typeKey: 'delib', methodElement: 'doc_delib', state: doneState(def), deletedAt: null };
    const sources: EvidenceSources = { documents: new Map([['it1', facts(visa('Luc Petit', 'favorable', '2026-12-15'))]]), ...sourcesOf(r) };
    return deliverableStatuses(model, [item], undefined, undefined, sources)[0]!;
  };

  it('jalon réservé, rôle du visa décideur : « Suppléant » prévu ; document fourni avec la note', () => {
    const def = methode('reserved');
    expect(visaDelegateRoles(interpretMethod(def), { kind: 'point', phaseKey: def.phases[0]!.key, pointId: 'pt_arbitrage' }, 'resp_budget')).toEqual(['suppleant']);
    const s = status(def, roles({ absences: [ABSENCE] }));
    expect(s.provided).toBe(true);
    expect(s.evidence.notes).toEqual([{ kind: 'delegation', text: NOTE }]);
  });

  it('jalon indicatif : aucun délégataire prévu, refus dit', () => {
    const def = methode('indicative');
    expect(visaDelegateRoles(interpretMethod(def), { kind: 'point', phaseKey: def.phases[0]!.key, pointId: 'pt_arbitrage' }, 'resp_budget')).toEqual([]);
    const s = status(def, roles({ absences: [ABSENCE] }));
    expect(s.provided).toBe(false);
    expect(s.evidence.gaps[0]!.text).toBe('la méthode ne prévoit aucun délégataire pour le visa du rôle « Responsable du budget » sur ce document');
  });

  it('rôle du visa qui ne décide pas le jalon : aucun délégataire prévu pour ce visa', () => {
    const def = methode('reserved', 'chef');
    expect(visaDelegateRoles(interpretMethod(def), { kind: 'point', phaseKey: def.phases[0]!.key, pointId: 'pt_arbitrage' }, 'chef')).toEqual([]);
  });

  it('aide unique `evidenceRoleOf` : absences portées seulement si le rôle en a ; rôle inconnu : non attribué', () => {
    const views = [{ key: 'resp_budget', label: 'Responsable du budget', person: 'Marie Martin', accountId: null, absences: [ABSENCE] }, { key: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null }];
    expect(evidenceRoleOf('resp_budget', views)).toEqual({ key: 'resp_budget', label: 'Responsable du budget', person: 'Marie Martin', accountId: null, absences: [ABSENCE] });
    expect(evidenceRoleOf('suppleant', views)).toEqual({ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null });
    expect(evidenceRoleOf('chef', views, () => 'Chef de projet')).toEqual({ key: 'chef', label: 'Chef de projet', person: null, accountId: null });
  });
});

describe('j4b (c) — relevé du rôle au moment du visa (D-298) et date déclarée (D-301)', () => {
  const views = (suppleant = 'Luc Petit') => [
    { key: 'resp_budget', label: 'Responsable du budget', person: 'Marie Martin', accountId: null, inMethod: true, absences: [ABSENCE] },
    { key: 'suppleant', label: 'Suppléant', person: suppleant, accountId: null, inMethod: true },
  ];
  const LUC_19: VisaStanding = {
    roles: [{ key: 'suppleant', label: 'Suppléant' }],
    delegations: [{ roleKey: 'resp_budget', label: 'Responsable du budget', holder: 'Marie Martin', from: '2026-12-10', to: '2026-12-20', asKey: 'suppleant', asLabel: 'Suppléant' }],
  };

  it('Luc le 19/12 : « Suppléant », par délégation de Marie ; le 21/12 : « Suppléant » seulement', () => {
    expect(visaStandingOf({ accountId: null, name: 'Luc Petit' }, views(), '2026-12-19')).toEqual(LUC_19);
    expect(visaStandingOf({ accountId: null, name: 'Luc Petit' }, views(), '2026-12-21')).toEqual({ roles: [{ key: 'suppleant', label: 'Suppléant' }], delegations: [] });
    expect(visaStandingOf({ accountId: null, name: 'Marie Martin' }, views(), '2026-12-19')).toEqual({ roles: [{ key: 'resp_budget', label: 'Responsable du budget' }], delegations: [] });
  });

  it('relevé figé : « Suppléant » passé à Paul après le visa — le relevé gardé dit toujours Luc ; recalculé aujourd’hui, il différerait', () => {
    const gardé = visaStandingOf({ accountId: null, name: 'Luc Petit' }, views(), '2026-12-19');
    const recalculé = visaStandingOf({ accountId: null, name: 'Luc Petit' }, views('Paul Durand'), '2026-12-19');
    // Le délégataire est celui relevé dans l'absence (A+) ; seul le rôle tenu change.
    expect(recalculé.roles).toEqual([]);
    expect(sameStanding(gardé, recalculé)).toBe(false);
    expect(visaStandingText({ givenAs: gardé, todayLabels: [], receivedOn: null, inscribedOn: null })).toBe(
      'rôle « Suppléant » au moment du visa ; par délégation de Marie Martin (« Responsable du budget »), absence du 10/12 au 20/12',
    );
  });

  it('textes : deux dates d’un visa reçu ; visa sans relevé : « rôle d’aujourd’hui » ; rien sinon', () => {
    expect(visaStandingText({ givenAs: LUC_19, todayLabels: ['Suppléant'], receivedOn: '2026-12-19', inscribedOn: '2026-12-21' })).toBe(
      'rôle « Suppléant » au moment du visa ; par délégation de Marie Martin (« Responsable du budget »), absence du 10/12 au 20/12 ; visa du 19/12, inscrit le 21/12',
    );
    expect(visaStandingText({ givenAs: null, todayLabels: ['RSSI'], receivedOn: null, inscribedOn: '2026-12-21' })).toBe('rôle d’aujourd’hui : « RSSI »');
    expect(visaStandingText({ givenAs: null, todayLabels: ['RSSI', 'Référent métier'], receivedOn: null, inscribedOn: null })).toBe('rôles d’aujourd’hui : « RSSI », « Référent métier »');
    expect(visaStandingText({ givenAs: { roles: [], delegations: [] }, todayLabels: ['RSSI'], receivedOn: null, inscribedOn: null })).toBeNull();
    expect(receivedDatesText('2026-12-30', '2027-01-04')).toBe('visa du 30/12/2026, inscrit le 04/01/2027');
  });

  it('date déclarée : jamais dans le futur, jamais avant l’ouverture du circuit ; le jour même et le jour d’ouverture acceptés', () => {
    expect(receivedOnError('2026-12-19', '2026-12-21', '2026-12-05')).toBeNull();
    expect(receivedOnError('2026-12-21', '2026-12-21', '2026-12-21')).toBeNull();
    expect(receivedOnError('2026-12-22', '2026-12-21', '2026-12-05')).toBe('La date du visa reçu (22/12/2026) est dans le futur : saisissez le jour où le visa a été donné.');
    expect(receivedOnError('2026-12-04', '2026-12-21', '2026-12-05')).toBe(
      'La date du visa reçu (04/12/2026) est avant l’ouverture du circuit (05/12/2026) : un visa ne peut pas précéder le circuit.',
    );
    expect(receivedOnError('2026-02-30', '2026-12-21', null)).toBe('La date du visa reçu n’est pas une date du calendrier.');
  });
});

describe('j4b (d) — textes neutres des absences (question de j4a sur le genre)', () => {
  it('« absence de Marie Martin du … au … », jamais « absente »', () => {
    expect(absenceLineText(ABSENCE)).toBe('absence de Marie Martin du 10/12 au 20/12 — délégataire prévu : Luc Petit (« Suppléant »)');
    expect(holderAbsenceText({ id: 'abs1', from: '2026-12-10', to: '2026-12-20', holder: 'Marie Martin', delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }] })).toBe(
      'Absence de Marie Martin du 10/12 au 20/12 : Luc Petit peut décider à sa place.',
    );
  });
});
