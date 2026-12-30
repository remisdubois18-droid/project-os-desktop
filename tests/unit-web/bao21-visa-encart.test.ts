/**
 * BAO-21, étape 3 (UC-27, UC-36) : encart « Visas » de la fiche d'un document, rendu statique. L'état est écrit (« 2 visas sur 3,
 * 1 réserve »), jamais seulement une couleur ; un visa inscrit par un autre n'est jamais dit « posé par » le relecteur ; la version
 * visée et la version non visée sont dites ; un changement montre sa cause ; les gestes proposés suivent les gardes rendues par le
 * noyau ; une lecture en échec est dite ; la limite est dite ; l'encart ne s'affiche que pour un type qui porte le trait `document`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DocReviewCircuit, DocReviewList, DocReviewReviewer } from '../../src/core/contracts/api/docReviews';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { VISA_LIMIT_MESSAGE } from '../../src/core/doc-reviews';
import { docReviewsFeature } from '../../src/renderer/features/docreviews';
import { VisaPanelView, VisasUnread, type VisaPanelViewProps } from '../../src/renderer/features/docreviews/VisaPanelView';
import {
  VISAS_NOT_DECIDING,
  VISAS_NO_VERSIONS,
  VISAS_NONE,
  VISAS_UNREAD,
  checkOpenDraft,
  checkVisaDraft,
  emptyOpenDraft,
  openParams,
  reviewerActions,
  visaParams,
  type VisaMode,
} from '../../src/renderer/features/docreviews/visa-model';
import { itemFieldMarks } from '../../src/renderer/features/registry';

const reviewer = (o: Partial<DocReviewReviewer>): DocReviewReviewer => ({
  id: 'r1', position: 0, accountId: null, name: 'Lucie', verdict: null, reason: null, inscribed: false, source: null, givenByName: null, givenAt: null, changeCause: null, canInscribe: false, canChange: false, ...o,
});
const circuit = (o: Partial<DocReviewCircuit> = {}): DocReviewCircuit => ({
  id: 'c1', documentId: 'd1', version: 2, versionId: 'v2', dueOn: '2027-03-12', state: 'open', openedByName: 'Paul', openedAt: '2027-03-01T09:00:00.000Z', endedByName: null, endedAt: null, rev: 1,
  reviewers: [
    reviewer({ id: 'r1', verdict: 'favorable_with_reserves', reason: 'Chapitre 3 à préciser', givenByName: 'Lucie', givenAt: '2027-03-02T10:00:00.000Z', changeCause: 'Précision reçue', canChange: true }),
    reviewer({ id: 'r2', position: 1, name: 'Marc' }),
    reviewer({ id: 'r3', position: 2, name: 'Maître Durand', verdict: 'favorable', inscribed: true, source: 'courriel du 3 mars', givenByName: 'Paul', givenAt: '2027-03-03T10:00:00.000Z' }),
  ],
  ...o,
});
const list = (circuits: DocReviewCircuit[] = [circuit()]): DocReviewList => ({ documentId: 'd1', circuits });
const noop = () => undefined;
const props = (o: Partial<VisaPanelViewProps> = {}): VisaPanelViewProps => ({
  list: list(),
  versions: [{ id: 'v1', version: 1 }, { id: 'v2', version: 2 }],
  currentVersion: 2,
  mode: { kind: 'idle' },
  busy: false,
  error: null,
  fieldError: null,
  notice: null,
  onMode: noop,
  onSubmit: noop,
  ...o,
});
const html = (o: Partial<VisaPanelViewProps> = {}) => renderToStaticMarkup(createElement(VisaPanelView, props(o)));
const text = (o: Partial<VisaPanelViewProps> = {}) => html(o).replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

describe('encart « Visas » : état écrit', () => {
  it('titre, état en toutes lettres, version, date souhaitée, ouvreur', () => {
    const t = text();
    expect(html()).toContain('data-testid="visa-panel"');
    expect(t).toContain('Visas');
    expect(t).toContain('2 visas sur 3, 1 réserve');
    expect(t).toContain('Circuit ouvert');
    expect(t).toContain('version 2');
    expect(t).toContain('12/03/2027');
    expect(t).toContain('ouvert par Paul');
    expect(t).toContain(VISAS_NOT_DECIDING);
    // Le mot réservé au signal des documents (« version à examiner ») n'est pas employé.
    expect(t).not.toMatch(/examiner/i);
  });

  it('chaque relecteur : visa attendu, ligne ancienne « posé par », visa reçu « inscrit par », jamais « posé par » le relecteur', () => {
    const t = text();
    expect(t).toMatch(/Visa de Lucie : Favorable avec réserves, posé par Lucie le /);
    expect(t).toContain('Motif : Chapitre 3 à préciser');
    expect(t).toMatch(/Changé le .* — cause : Précision reçue/);
    expect(t).toContain('Marc : visa attendu');
    expect(t).toMatch(/Visa de Maître Durand : Favorable, inscrit sur ce poste par Paul \(nom du profil\) le .*, source : courriel du 3 mars/);
    expect(t).not.toContain('posé par Maître Durand');
    expect(t).not.toContain('posé par Paul');
    expect(t).toContain('historique');
  });

  it('une version plus récente n’est pas visée : l’encart le dit', () => {
    expect(text({ currentVersion: 3 })).toContain('Ces visas portent sur la version 2 ; la version 3 n’est pas visée.');
    expect(text({ currentVersion: 2 })).not.toContain('n’est pas visée');
  });

  it('circuit clos ou retiré : dit en toutes lettres ; circuits précédents repliés', () => {
    const closed = circuit({ id: 'c0', state: 'closed', endedByName: 'Paul', endedAt: '2027-03-05T09:00:00.000Z', version: 1 });
    const t = text({ list: list([circuit(), closed]) });
    expect(t).toContain('Circuits précédents (1)');
    expect(t).toContain('Circuit clos : 2 visas sur 3, 1 réserve');
    expect(text({ list: list([circuit({ state: 'withdrawn', endedByName: 'Paul', endedAt: '2027-03-05T09:00:00.000Z' })]) })).toContain('Circuit retiré');
  });

  it('aucun circuit, visas non lus, limite dite', () => {
    expect(text({ list: list([]) })).toContain(VISAS_NONE);
    const unread = renderToStaticMarkup(createElement(VisasUnread));
    expect(unread).toContain(VISAS_UNREAD);
    expect(unread).not.toContain('Ouvrir un circuit');
    const solo = text({ list: list([circuit({ reviewers: [reviewer({ name: 'Lucie', verdict: 'favorable', inscribed: true, source: 'papier signé', givenByName: 'Rémi', givenAt: '2027-03-03T10:00:00.000Z' })] })]) });
    expect(solo).toContain(VISA_LIMIT_MESSAGE);
    expect(solo).toMatch(/Visa de Lucie : Favorable, inscrit sur ce poste par Rémi \(nom du profil\) le .*, source : papier signé/);
  });
});

describe('encart « Visas » : gestes proposés', () => {
  it('les boutons suivent les gardes rendues par le noyau, et nomment le relecteur', () => {
    const mine = circuit({ reviewers: [reviewer({ id: 'r2', name: 'Marc' }), reviewer({ id: 'r3', name: 'Maître Durand', canInscribe: true })] });
    const h = html({ list: list([mine]) });
    expect(h).not.toContain('data-testid="visa-inscribe-r2"');
    expect(h).toContain('data-testid="visa-inscribe-r3"');
    expect(h).toContain('Inscrire le visa reçu : Maître Durand');
    expect(h).toContain('data-testid="visa-close"');
    expect(h).toContain('data-testid="visa-withdraw"');
    const confirm = html({ list: list([mine]), mode: { kind: 'end', end: 'withdraw', circuitId: 'c1' } });
    expect(confirm).toContain('data-testid="visa-end-confirm"');
    expect(confirm).toContain('Le document ne change pas d’état');
    expect(confirm).not.toContain('data-testid="visa-inscribe-r3"');
    expect(reviewerActions(reviewer({ canChange: true, verdict: 'favorable', inscribed: true, name: 'Durand' }))).toEqual([{ action: 'change', label: 'Changer le visa reçu : Durand' }]);
    expect(reviewerActions(reviewer({}))).toEqual([]);
  });

  it('ouvrir : proposé sans circuit ouvert, pas pendant un circuit ouvert ; la version courante est proposée', () => {
    expect(html()).not.toContain('data-testid="visa-open"');
    expect(html({ list: list([]) })).toContain('data-testid="visa-open"');
    expect(html({ list: list([circuit({ state: 'closed' })]) })).toContain('data-testid="visa-open"');
    // Document sans version : pas d'ouverture, et c'est dit.
    const noVersions = html({ list: list([]), versions: [] });
    expect(noVersions).not.toContain('data-testid="visa-open"');
    expect(noVersions).toContain(VISAS_NO_VERSIONS);
    const draft = emptyOpenDraft([{ id: 'v1', version: 1 }, { id: 'v2', version: 2 }], 2);
    expect(draft).toMatchObject({ versionId: 'v2', reviewers: [], extra: '', dueOn: '' });
    const form = html({ list: list([]), mode: { kind: 'open', draft } });
    expect(form).toContain('data-testid="visa-open-form"');
    expect(form).toMatch(/<option value="v2" selected="">Version 2/);
    // Aucun compte proposé (poste seul) ; aucun mot sur des droits.
    expect(form).not.toContain('data-testid="visa-open-accounts"');
    expect(form.replace(/<[^>]+>/g, ' ')).not.toMatch(/ne lit pas|droit de|permission|n’a pas accès/i);
  });

  it('changer, inscrire : motif, cause et source demandés là où il faut', () => {
    const base = { verdict: 'unfavorable' as const, reason: '', cause: '', source: '' };
    const mode = (action: 'inscribe' | 'change', reviewerId = 'r1'): VisaMode => ({ kind: 'visa', action, reviewerId, draft: base });
    const change = html({ mode: mode('change') });
    expect(change).toContain('id="visa-cause"');
    expect(change).toContain('Cause du changement');
    const inscribe = html({ mode: mode('inscribe', 'r3') });
    expect(inscribe).toContain('data-testid="visa-form"');
    expect(inscribe).toContain('Favorable avec réserves');
    expect(inscribe).toContain('Défavorable');
    expect(inscribe).toContain('id="visa-source"');
    expect(inscribe).not.toContain('id="visa-cause"');
  });
});

describe('contrôles avant l’appel (les mêmes règles que le noyau)', () => {
  it('motif exigé pour une réserve ou un refus, cause exigée pour un changement, source exigée pour un visa reçu', () => {
    const d = { verdict: 'unfavorable' as const, reason: '', cause: '', source: '' };
    expect(checkVisaDraft('inscribe', d)).toMatchObject({ path: 'reason' });
    expect(checkVisaDraft('inscribe', { ...d, verdict: 'favorable', source: 'courriel' })).toBeNull();
    expect(checkVisaDraft('change', { ...d, reason: 'Motif' })).toMatchObject({ path: 'cause' });
    expect(checkVisaDraft('change', { ...d, reason: 'Motif', cause: 'Cause' })).toBeNull();
    expect(checkVisaDraft('inscribe', { ...d, reason: 'Motif' })).toMatchObject({ path: 'source' });
    expect(checkVisaDraft('inscribe', { ...d, reason: 'Motif', source: 'courriel' })).toBeNull();
  });

  it('paramètres envoyés : seulement ce que le geste demande', () => {
    const d = { verdict: 'favorable' as const, reason: '  ', cause: ' Cause ', source: ' courriel ' };
    expect(visaParams('inscribe', 'r3', { ...d, reason: 'Bien' })).toEqual({ reviewerId: 'r3', verdict: 'favorable', reason: 'Bien', source: ' courriel ' });
    expect(visaParams('change', 'r3', d)).toEqual({ reviewerId: 'r3', verdict: 'favorable', cause: ' Cause ', source: ' courriel ' });
    expect(visaParams('inscribe', 'r3', d)).toEqual({ reviewerId: 'r3', verdict: 'favorable', source: ' courriel ' });
  });

  it('ouverture : au moins un relecteur, jamais deux fois le même nom', () => {
    const versions = [{ id: 'v1', version: 1 }, { id: 'v2', version: 2 }];
    const draft = emptyOpenDraft(versions, 2);
    expect(checkOpenDraft(draft)).toMatchObject({ path: 'reviewers' });
    expect(checkOpenDraft({ ...draft, reviewers: [{ accountId: null, name: 'Lucie' }, { accountId: null, name: 'Lucie' }] })).toMatchObject({ path: 'reviewers' });
    const ok = { ...draft, reviewers: [{ accountId: null, name: 'Lucie' }, { accountId: null, name: 'Maître Durand' }], dueOn: '2027-03-12' };
    expect(checkOpenDraft(ok)).toBeNull();
    expect(openParams('d1', ok, versions)).toEqual({ documentId: 'd1', versionId: 'v2', version: 2, reviewers: ok.reviewers, dueOn: '2027-03-12' });
    expect(openParams('d1', { ...ok, dueOn: '' }, versions)).toEqual({ documentId: 'd1', versionId: 'v2', version: 2, reviewers: ok.reviewers });
  });
});

describe('point d’extension', () => {
  it('l’encart est inscrit dans `itemFieldMarks` et ne rend rien pour un type sans le trait `document`', () => {
    const mark = itemFieldMarks().find((m) => m.key === 'docreviews-visas');
    expect(mark).toBeDefined();
    expect(docReviewsFeature.itemFieldMarks).toHaveLength(1);
    const item = { id: 'i1' } as Item;
    const def = { objectTypes: [] } as unknown as MethodDefinition;
    const action = { key: 'action', traits: ['action'] } as unknown as ObjectTypeDef;
    expect(mark!.render({ projectId: 'p1', item, type: action, def })).toBeNull();
    expect(mark!.render({ projectId: 'p1', item, type: { key: 'note', traits: ['document'] } as unknown as ObjectTypeDef, def })).not.toBeNull();
  });
});

describe('projet partagé (D-535)', () => {
  const moi = reviewer({ id: 'r1', mine: true, canGive: true, canInscribe: true });
  const partage = (r: DocReviewReviewer): DocReviewList => ({ ...list([circuit({ reviewers: [r] })]), members: ['Lucie', 'Paul'] });

  it('« Donner mon visa » remplace « Inscrire le visa reçu » ; ni source ni date', () => {
    expect(reviewerActions(moi)).toEqual([{ action: 'give', label: 'Donner mon visa' }]);
    expect(reviewerActions(reviewer({ mine: true, verdict: 'favorable', canChange: true }))).toEqual([{ action: 'changeOwn', label: 'Changer mon visa' }]);
    const draft = { verdict: 'favorable' as const, reason: '', cause: '', source: '' };
    const h = html({ list: partage(moi), mode: { kind: 'visa', action: 'give', reviewerId: 'r1', draft } });
    expect(h).toContain('Donner ce visa');
    expect(h).not.toContain('visa-source');
    expect(h).not.toContain('visa-received-on');
    expect(checkVisaDraft('give', draft)).toBeNull();
    expect(checkVisaDraft('give', { ...draft, verdict: 'unfavorable' })?.path).toBe('reason');
    expect(checkVisaDraft('changeOwn', draft)?.path).toBe('cause');
    expect(visaParams('give', 'r1', draft)).toEqual({ reviewerId: 'r1', verdict: 'favorable' });
    expect(visaParams('changeOwn', 'r1', { ...draft, cause: 'Vu' })).toEqual({ reviewerId: 'r1', verdict: 'favorable', cause: 'Vu' });
  });

  it('les membres sont proposés à l’ouverture ; aucun geste sans la Modification des Documents', () => {
    const vide: DocReviewList = { ...list([]), members: ['Lucie', 'Paul'] };
    expect(html({ list: vide, mode: { kind: 'open', draft: emptyOpenDraft([{ id: 'v2', version: 2 }], 2) } })).toContain('<option value="Lucie">');
    expect(html({ list: vide })).toContain('visa-open');
    expect(html({ list: { ...vide, readOnly: 'Droit manquant' } })).not.toContain('<button');
    expect(html({ list: { ...partage(moi), readOnly: 'Droit manquant' } })).not.toContain('<button');
  });
});
