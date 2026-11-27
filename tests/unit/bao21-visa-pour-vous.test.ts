/**
 * BAO-21, étape 3 : « Pour vous » et le circuit de visa, calcul pur à partir d'événements `document_review` (forme fixée : `ref`,
 * `title`, `circuitId`, `version`, `reviewers` à l'ouverture, `reviewer`, `verdict` pour un visa).
 *
 * Lignes : « visa demandé » (je suis relecteur nommé, par mon compte, d'un circuit ouvert par un autre, tant qu'il est ouvert et que
 * je n'ai pas visé) ; « visa posé » et « visa changé » (un autre a visé sur un circuit que j'ai ouvert). Mes propres gestes exclus ;
 * un circuit clos ou retiré ne demande plus rien ; rien n'est deviné d'un circuit dont l'ouverture n'est pas lue.
 */
import { describe, expect, it } from 'vitest';
import { computeForYou, type ActivityMe, type ActivityPerson, type ActivityProjectInput } from '../../src/core/activity';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin';

const PAUL = 'acc-paul';
const LUCIE = 'acc-lucie';
const MARC = 'acc-marc';
const NAMES: Record<string, string> = { [PAUL]: 'Paul', [LUCIE]: 'Lucie', [MARC]: 'Marc' };
const PEOPLE: ActivityPerson[] = [{ name: 'Lucie', accountId: LUCIE }, { name: 'Paul', accountId: PAUL }, { name: 'Marc', accountId: MARC }];
const me = (id: string): ActivityMe => ({ team: true, accountId: id, actorId: id, name: NAMES[id]! });

let seq = 0;
function review(action: string, by: string, data: Record<string, unknown>, doc = 'd1'): HistoryEvent {
  seq += 1;
  return {
    seq,
    id: `e${seq}`,
    at: new Date(Date.UTC(2026, 10, 27, 8, seq)).toISOString(),
    actorId: by,
    actorName: NAMES[by] ?? by,
    projectId: 'p1',
    entityKind: 'document_review',
    entityId: doc,
    action: `docReview.${action}`,
    changes: [],
    data: { ref: `N-${doc}`, title: `Document ${doc}`, circuitId: 'c1', version: 2, ...data },
    correlationId: null,
  };
}
const reviewers = (...ids: (string | null)[]) => ids.map((id) => ({ accountId: id, name: id ? NAMES[id]! : 'Maître Durand' }));
const opened = (by = PAUL, who = reviewers(LUCIE, MARC, null), more: Record<string, unknown> = {}) => review('opened', by, { reviewers: who, ...more });
const visa = (action: 'visaGiven' | 'visaChanged' | 'visaInscribed', by: string, reviewer: string | null, verdict: string, more: Record<string, unknown> = {}) =>
  review(action, by, { reviewer: { accountId: reviewer, name: reviewer ? NAMES[reviewer]! : 'Maître Durand' }, verdict, inscribed: action === 'visaInscribed', ...more });
const project = (events: HistoryEvent[]): ActivityProjectInput => ({ id: 'p1', name: 'Projet Alpha', definition: simpleMethod, events: [...events].reverse() });
const lines = (events: HistoryEvent[], who: string) => computeForYou([project(events)], me(who), PEOPLE).lines;
const kinds = (events: HistoryEvent[], who: string) => lines(events, who).map((l) => l.kind);

describe('« Pour vous » : visa demandé', () => {
  it('relecteur nommé par son compte, circuit ouvert par un autre : une ligne qui ouvre le document', () => {
    const e = [opened()];
    expect(lines(e, LUCIE)).toEqual([
      expect.objectContaining({ key: 'visa-request:c1', kind: 'visa_request', projectId: 'p1', projectName: 'Projet Alpha', itemId: 'd1', ref: 'N-d1', title: 'Document d1', by: 'Paul', seq: e[0]!.seq, at: e[0]!.at, version: 2 }),
    ]);
    expect(kinds(e, MARC)).toEqual(['visa_request']);
  });

  it('mes propres gestes exclus : l’ouvreur n’a aucune ligne ; s’il se nomme lui-même relecteur non plus', () => {
    expect(kinds([opened()], PAUL)).toEqual([]);
    expect(kinds([opened(PAUL, reviewers(PAUL, LUCIE))], PAUL)).toEqual([]);
  });

  it('reconnu par l’identifiant du compte, jamais par le nom : un relecteur sans compte qui porte mon nom n’est pas moi', () => {
    expect(kinds([opened(PAUL, [{ accountId: null, name: 'Lucie' }])], LUCIE)).toEqual([]);
    expect(kinds([opened(PAUL, [{ accountId: MARC, name: 'Lucie' }])], LUCIE)).toEqual([]);
  });

  it('une fois mon visa posé, la demande est servie ; un changement de mon visa ne la rouvre pas', () => {
    expect(kinds([opened(), visa('visaGiven', LUCIE, LUCIE, 'favorable')], LUCIE)).toEqual([]);
    expect(kinds([opened(), visa('visaGiven', LUCIE, LUCIE, 'favorable'), visa('visaChanged', LUCIE, LUCIE, 'unfavorable')], LUCIE)).toEqual([]);
    // Le visa d'un autre relecteur ne sert pas ma demande.
    expect(kinds([opened(), visa('visaGiven', MARC, MARC, 'favorable')], LUCIE)).toEqual(['visa_request']);
  });

  it('un circuit clos ou retiré ne demande plus rien', () => {
    expect(kinds([opened(), review('closed', PAUL, {})], LUCIE)).toEqual([]);
    expect(kinds([opened(), review('withdrawn', PAUL, {})], LUCIE)).toEqual([]);
    // Un autre circuit du même document, encore ouvert, demande toujours.
    const again = [opened(), review('withdrawn', PAUL, {}), opened(PAUL, reviewers(LUCIE), { circuitId: 'c2', version: 3 })];
    expect(lines(again, LUCIE)).toEqual([expect.objectContaining({ key: 'visa-request:c2', version: 3 })]);
  });

  it('document supprimé : plus de ligne ; restauré : la ligne revient', () => {
    const del = { ...review('x', PAUL, {}), entityKind: 'item', action: 'deleted', data: { ref: 'N-d1' } } as HistoryEvent;
    expect(kinds([opened(), del], LUCIE)).toEqual([]);
    const back = { ...review('x', PAUL, {}), entityKind: 'item', action: 'restored', data: { ref: 'N-d1' } } as HistoryEvent;
    expect(kinds([opened(), del, back], LUCIE)).toEqual(['visa_request']);
  });

  it('poste seul : aucun compte, aucune ligne (tous les gestes sont ceux du poste)', () => {
    const solo: ActivityMe = { team: false, accountId: null, actorId: 'profil', name: 'Lucie' };
    const e = [review('opened', 'profil', { reviewers: [{ accountId: null, name: 'Lucie' }] })];
    expect(computeForYou([project(e)], solo, [{ name: 'Lucie', accountId: null }]).lines).toEqual([]);
    // Projet reçu d'une autre personne : le relecteur n'y est qu'un nom, jamais reconnu comme « moi ».
    const received = [review('opened', 'autre-poste', { reviewers: [{ accountId: null, name: 'Lucie' }] })];
    expect(computeForYou([project(received)], solo, [{ name: 'Lucie', accountId: null }]).lines).toEqual([]);
  });
});

describe('« Pour vous » : visa posé sur ma demande', () => {
  it('un relecteur vise le circuit que j’ai ouvert : une ligne par relecteur, avec le visa', () => {
    const e = [opened(), visa('visaGiven', LUCIE, LUCIE, 'favorable_with_reserves', { reason: 'Chapitre 3' }), visa('visaGiven', MARC, MARC, 'favorable')];
    expect(lines(e, PAUL)).toEqual([
      expect.objectContaining({ key: `visa:c1:${MARC}`, kind: 'visa_given', itemId: 'd1', by: 'Marc', verdict: 'favorable', seq: e[2]!.seq, version: 2 }),
      expect.objectContaining({ key: `visa:c1:${LUCIE}`, kind: 'visa_given', itemId: 'd1', by: 'Lucie', verdict: 'favorable_with_reserves', seq: e[1]!.seq }),
    ]);
    // Les relecteurs n'ont pas de ligne pour le visa d'un autre : ce n'est pas leur demande.
    expect(kinds(e, LUCIE)).toEqual([]);
    expect(kinds(e, MARC)).toEqual([]);
  });

  it('visa changé : la ligne du relecteur devient « changé », avec le dernier visa et la date du changement', () => {
    const e = [opened(), visa('visaGiven', LUCIE, LUCIE, 'unfavorable', { reason: 'Budget' }), visa('visaChanged', LUCIE, LUCIE, 'favorable', { before: { verdict: 'unfavorable', reason: 'Budget' }, cause: 'Budget ajouté' })];
    expect(lines(e, PAUL)).toEqual([expect.objectContaining({ key: `visa:c1:${LUCIE}`, kind: 'visa_changed', verdict: 'favorable', by: 'Lucie', seq: e[2]!.seq, at: e[2]!.at })]);
  });

  it('le visa reçu que j’ai inscrit moi-même est mon geste : aucune ligne', () => {
    expect(kinds([opened(), visa('visaInscribed', PAUL, null, 'favorable', { source: 'courriel' })], PAUL)).toEqual([]);
  });

  it('circuit dont l’ouverture n’est pas lue (hors de l’horizon) : rien n’est deviné', () => {
    expect(kinds([visa('visaGiven', LUCIE, LUCIE, 'favorable')], PAUL)).toEqual([]);
  });

  it('circuit clos : les visas posés restent dits ; circuit retiré : plus de ligne', () => {
    const base = [opened(), visa('visaGiven', LUCIE, LUCIE, 'favorable')];
    expect(kinds([...base, review('closed', MARC, {})], PAUL)).toEqual(['visa_given']);
    expect(kinds([...base, review('withdrawn', MARC, {})], PAUL)).toEqual([]);
  });

  it('données malformées : ignorées sans erreur', () => {
    const bad = [review('opened', PAUL, { reviewers: 'x', circuitId: 7 }), review('visaGiven', LUCIE, { reviewer: null, verdict: 3 }), review('opened', PAUL, { reviewers: [null, 3, { accountId: LUCIE }] })];
    expect(() => lines(bad, LUCIE)).not.toThrow();
    expect(kinds(bad, LUCIE)).toEqual(['visa_request']);
  });
});
