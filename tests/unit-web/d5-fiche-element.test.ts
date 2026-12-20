/**
 * Chantier D5 de l'audit du 18/12/2026 — fiche d'un élément (GES-02, PAR-06, VIS-11) : parents proposés parmi les types qui vont ensemble,
 * pied sans bouton bleu quand tout est enregistré, sections secondaires repliées et retirées d'une réunion, statut cliquable dans la Liste.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item, TransitionOption } from '../../src/core/contracts/entities';
import type { WorkflowDef } from '../../src/core/contracts/method';
import { findType, findWorkflow } from '../../src/core/domain/method-model';
import { parentTypeFits } from '../../src/core/domain/wbs-tree';
import { hybride_1_3_0 as def } from '../../src/core/methods/library/hybride-1.3.0';
import { footerSaves, PHASE_HELP_TOGGLE, SAVE_RULE } from '../../src/renderer/features/projects/ItemEditor';
import { MoreOptions, MORE_OPTIONS_LABEL, moreOptionsSummary, sideParts } from '../../src/renderer/features/projects/item-more-options';
import { LIST_STATE_BUSY, LIST_STATE_LOADING, LIST_STATE_OPEN, ListStateCell, listStateEntries, listStateLabel } from '../../src/renderer/features/projects/ListStateCell';
import { parentChoices } from '../../src/renderer/features/projects/wbs/WbsSection';

const item = (id: string, ref: string, typeKey: string): Item => ({ id, ref, typeKey, title: id, deletedAt: null, rev: 1, state: null, fields: {} }) as unknown as Item;
const type = (key: string) => findType(def, key)!;

describe('D5 — parent proposé dans la fiche (GES-02)', () => {
  it('même type, ou deux types de travail (action, livrable) ; jamais une réunion, un risque, une décision sous une action', () => {
    const t = (key: string) => ({ typeKey: key, traits: type(key).traits });
    expect(parentTypeFits(t('action'), t('action'))).toBe(true);
    expect(parentTypeFits(t('action'), t('histoire'))).toBe(true); // action sous un livrable
    expect(parentTypeFits(t('tache'), t('histoire'))).toBe(true);
    for (const other of ['reunion', 'risque', 'decision', 'document', 'ligne_budgetaire']) expect(parentTypeFits(t('action'), t(other))).toBe(false);
    // Types sans trait (élément de méthode, type créé au Studio) : du travail, découpables avec une action.
    expect(parentTypeFits({ typeKey: 'tache', traits: [] }, { typeKey: 'lot', traits: [] })).toBe(true);
    expect(parentTypeFits({ typeKey: 'histoire', traits: [] }, { typeKey: 'fonctionnalite', traits: ['deliverable'] })).toBe(true);
    expect(parentTypeFits({ typeKey: 'lot', traits: [] }, { typeKey: 'reunion', traits: ['meeting'] })).toBe(false);
    expect(parentTypeFits(t('reunion'), t('reunion'))).toBe(true);
    expect(parentTypeFits(t('risque'), t('action'))).toBe(false);
  });

  it('la liste « Parent » d’une action ne mêle plus risques, réunions, décision : la règle n’est appliquée qu’avec la méthode', () => {
    const a1 = item('a1', 'A-1', 'action');
    const all = [a1, item('a2', 'A-2', 'action'), item('l1', 'L-1', 'histoire'), item('r1', 'R-1', 'reunion'), item('rq1', 'RQ-1', 'risque'), item('d1', 'D-1', 'decision')];
    expect(parentChoices(a1, all, [], def).map((c) => c.ref)).toEqual(['A-2', 'L-1']);
    expect(parentChoices(a1, all).map((c) => c.ref)).toEqual(['A-2', 'D-1', 'L-1', 'R-1', 'RQ-1']);
  });
});

describe('D5 — une seule façon de valider la fiche (GES-02, PAR-06)', () => {
  it('fiche enregistrée (même pendant un changement de statut) : « Fermer » seul ; saisie en cours ou création : « Annuler » et le bouton bleu', () => {
    expect(footerSaves('edit', false)).toBe(false);
    expect(footerSaves('edit', true)).toBe(true);
    expect(footerSaves('create', false)).toBe(true);
  });
  it('phrases simples : règle du statut, aide de l’étape', () => {
    expect(SAVE_RULE).toBe('Un clic sur un statut l’enregistre aussitôt.');
    expect(PHASE_HELP_TOGGLE).not.toContain('jalon compte');
  });
});

describe('D5 — sections de la fiche par type (GES-02)', () => {
  it('une réunion : ni découpage, ni avancement réel, ni copie ; une action : tout, liste à cocher comprise', () => {
    expect(sideParts(type('reunion'), def)).toEqual({ checklist: false, breakdown: false, progress: false, reuse: false });
    // Une réunion qui porte déjà un parent, des sous-éléments ou un avancement les montre toujours (rien n'est caché).
    expect(sideParts(type('reunion'), def, { breakdown: true, progress: true })).toEqual({ checklist: false, breakdown: true, progress: true, reuse: false });
    expect(sideParts(type('action'), def)).toEqual({ checklist: true, breakdown: true, progress: true, reuse: true });
  });
  it('le repli dit ce qu’il contient et le nombre de sous-éléments', () => {
    expect(moreOptionsSummary(sideParts(type('action'), def), 3)).toBe('liste à cocher, découpage (3 sous-éléments), avancement réel, provenance, historique et autres gestes');
    expect(moreOptionsSummary(sideParts(type('reunion'), def), 0)).toBe('provenance, historique et autres gestes');
  });
  it('« Plus d’options » est replié à l’ouverture et garde son contenu dans la page', () => {
    const html = renderToStaticMarkup(createElement(MoreOptions, { summary: 'historique', children: createElement('p', null, 'contenu') }));
    expect(html).toContain(MORE_OPTIONS_LABEL);
    expect(html).not.toMatch(/<details[^>]*open/);
    expect(html).toContain('contenu');
  });
});

describe('D5 — statut cliquable dans la Liste (PAR-06)', () => {
  const opt = (to: string, allowed: boolean, extra: Partial<TransitionOption> = {}): TransitionOption => ({ to, label: to, allowed, commentRequired: false, reasons: allowed ? [] : ['Responsable à remplir.'], derogable: false, ...extra });
  it('lecture en cours, puis un passage par statut (refus grisé avec sa raison), puis « Ouvrir la fiche »', () => {
    const none = () => undefined;
    expect(listStateEntries(null, null, none, none).map((e) => e.label)).toEqual([LIST_STATE_LOADING, LIST_STATE_OPEN]);
    const entries = listStateEntries([opt('en_cours', true), opt('termine', false)], null, none, none);
    expect(entries.map((e) => [e.key, e.disabled ?? null])).toEqual([
      ['en_cours', null],
      ['termine', 'Responsable à remplir.'],
      ['open', null],
    ]);
    expect(entries.at(-1)?.separatorBefore).toBe(true);
    // Pendant un envoi, aucun second choix n'est possible.
    expect(listStateEntries([opt('en_cours', true)], null, none, none, true)[0]?.disabled).toBe(LIST_STATE_BUSY);
  });
  it('un choix permis appelle le passage ; « Ouvrir la fiche » ouvre la fiche', () => {
    const ran: string[] = [];
    const entries = listStateEntries([opt('en_cours', true)], null, (t) => ran.push(t.to), () => ran.push('fiche'));
    entries.forEach((e) => e.onSelect());
    expect(ran).toEqual(['en_cours', 'fiche']);
  });
  it('projet en lecture : simple pastille, sans bouton ; sinon un bouton nommé avec le statut actuel', () => {
    const wf = findWorkflow(def, 'action') as WorkflowDef;
    const a = { ...item('a1', 'A-1', 'action'), state: wf.initial } as Item;
    const label = wf.states.find((s) => s.key === wf.initial)!.label;
    expect(renderToStaticMarkup(createElement(ListStateCell, { item: a, workflow: wf, readOnly: true, onOpen: () => undefined }))).not.toContain('<button');
    expect(listStateLabel('A-1', label)).toBe(`Changer le statut de A-1 (actuellement : ${label})`);
  });
});
