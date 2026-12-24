/**
 * BAO-21, étape 3 : « Pour vous » et le circuit de visa, calcul pur à partir d'événements `document_review` (forme fixée : `ref`,
 * `title`, `circuitId`, `version`, `reviewers` à l'ouverture, `reviewer`, `verdict` pour un visa).
 *
 * Lignes : « visa posé » et « visa changé » (un autre a visé sur un circuit que j'ai ouvert). Mes propres gestes exclus ; un
 * circuit retiré n'a plus de ligne ; rien n'est deviné d'un circuit dont l'ouverture n'est pas lue.
 */
import { describe, expect, it } from 'vitest';
import { computeForYou, type ActivityMe, type ActivityProjectInput } from '../../src/core/activity';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin';
import { activityLineMeta } from '../../src/renderer/features/reminders/activity-model';

const PAUL = 'acc-paul';
const LUCIE = 'acc-lucie';
const MARC = 'acc-marc';
const NAMES: Record<string, string> = { [PAUL]: 'Paul', [LUCIE]: 'Lucie', [MARC]: 'Marc' };
const PEOPLE = [{ name: 'Lucie' }, { name: 'Paul' }, { name: 'Marc' }];
const me = (id: string): ActivityMe => ({ actorId: id, name: NAMES[id]! });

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

describe('« Pour vous » : visa posé sur ma demande', () => {
  it('un relecteur vise le circuit que j’ai ouvert : une ligne par relecteur, avec le visa', () => {
    const e = [opened(), visa('visaGiven', LUCIE, LUCIE, 'favorable_with_reserves', { reason: 'Chapitre 3' }), visa('visaGiven', MARC, MARC, 'favorable')];
    expect(lines(e, PAUL)).toEqual([
      expect.objectContaining({ key: `visa:c1:${MARC}`, kind: 'visa_given', itemId: 'd1', by: 'Marc', verdict: 'favorable', seq: e[2]!.seq, version: 2 }),
      expect.objectContaining({ key: `visa:c1:${LUCIE}`, kind: 'visa_given', itemId: 'd1', by: 'Lucie', verdict: 'favorable_with_reserves', seq: e[1]!.seq }),
    ]);
    // Un circuit ouvert par une autre personne ne fait aucune ligne, même quand mon nom y est cité.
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

  it('visa d’un relecteur inscrit par une autre personne (projet partagé, D-535) : la ligne dit de qui il vient', () => {
    const [ligne] = lines([opened(), visa('visaInscribed', MARC, LUCIE, 'favorable', { source: 'courriel' })], PAUL);
    expect(ligne).toMatchObject({ by: 'Marc', receivedFrom: 'Lucie' });
    expect(activityLineMeta(ligne!, 'hier')).toContain('Marc a inscrit le visa reçu de Lucie sur la version 2 : Favorable');
    const [change] = lines([opened(), visa('visaInscribed', MARC, LUCIE, 'favorable'), visa('visaChanged', MARC, LUCIE, 'unfavorable', { inscribed: true })], PAUL);
    expect(activityLineMeta(change!, 'hier')).toContain('Marc a changé le visa reçu de Lucie');
    expect(lines([opened(), visa('visaGiven', LUCIE, LUCIE, 'favorable')], PAUL)[0]).not.toHaveProperty('receivedFrom');
  });

  it('circuit dont l’ouverture n’est pas lue (hors de l’horizon) : rien n’est deviné', () => {
    expect(kinds([visa('visaGiven', LUCIE, LUCIE, 'favorable')], PAUL)).toEqual([]);
  });

  it('circuit clos : les visas posés restent dits ; circuit retiré : plus de ligne', () => {
    const base = [opened(), visa('visaGiven', LUCIE, LUCIE, 'favorable')];
    expect(kinds([...base, review('closed', MARC, {})], PAUL)).toEqual(['visa_given']);
    expect(kinds([...base, review('withdrawn', MARC, {})], PAUL)).toEqual([]);
  });

  it('document supprimé : plus de ligne ; restauré : la ligne revient', () => {
    const base = [opened(), visa('visaGiven', LUCIE, LUCIE, 'favorable')];
    const del = { ...review('x', PAUL, {}), entityKind: 'item', action: 'deleted', data: { ref: 'N-d1' } } as HistoryEvent;
    expect(kinds([...base, del], PAUL)).toEqual([]);
    const back = { ...review('x', PAUL, {}), entityKind: 'item', action: 'restored', data: { ref: 'N-d1' } } as HistoryEvent;
    expect(kinds([...base, del, back], PAUL)).toEqual(['visa_given']);
  });

  it('données malformées : ignorées sans erreur', () => {
    const bad = [review('opened', PAUL, { circuitId: 7 }), opened(), visa('visaGiven', LUCIE, null, 'inconnu'), review('visaGiven', LUCIE, { reviewer: null, verdict: 3 })];
    expect(() => lines(bad, PAUL)).not.toThrow();
    expect(kinds(bad, PAUL)).toEqual([]);
  });
});
