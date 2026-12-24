/**
 * M1-MOTS-MOTEUR, étape 1 — les raisons de refus du moteur partagé (`workflow.ts`, `conditions.ts`, `fields.ts`) disent
 * « élément » et « étapes », pas « objet » ni « workflow ». Preuve : unitaire (fonctions pures, appelées à l'exécution).
 * La structure de chaque réponse (allowed, nombre de raisons, derogable, commentRequired, transition) est figée avec les
 * valeurs d'avant le chantier : seul le texte change.
 */
import { describe, expect, it } from 'vitest';
import type { Condition, FieldDef, MethodDefinition, ObjectTypeDef, WorkflowDef } from '../../src/core/contracts/method';
import { evaluateCondition, linkedResolver, type LinkedCandidate } from '../../src/core/domain/conditions';
import { applyFieldPatch } from '../../src/core/domain/fields';
import { decideCreation, decideTransition } from '../../src/core/domain/item-decisions';
import { checkTransition, transitionOptions } from '../../src/core/domain/workflow';

/** Mots du périmètre « moteur » (cercle 1) : workflow, objet, trait, Studio (dérogation : étape 5). */
const MOTS = /\b(workflows?|objets?|traits?|Studio)\b/i;
const sansMot = (reasons: readonly string[]) => {
  for (const r of reasons) expect(r, r).not.toMatch(MOTS);
};

const WORKFLOW: WorkflowDef = {
  key: 'flux',
  label: 'Flux',
  initial: 'a_faire',
  states: [
    { key: 'a_faire', label: 'À faire', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'termine', label: 'Terminé', category: 'done' },
    { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
  ],
  transitions: [
    { from: ['a_faire'], to: 'en_cours', label: 'Commencer' },
    { from: ['en_cours'], to: 'termine', label: 'Terminer', conditions: [{ op: 'filled', field: 'responsable', message: 'Le responsable est obligatoire.' }], derogable: true },
    { from: '*', to: 'abandonne', label: 'Abandonner', commentRequired: true },
    { from: ['a_faire'], to: 'termine', typeKeys: ['autre'] },
  ],
};

describe('checkTransition : phrases du moteur', () => {
  const subject = (state: string | null) => ({ title: 'T', state, fields: {} });

  it('état inconnu : phrase inchangée', () => {
    const r = checkTransition(WORKFLOW, subject('a_faire'), 'nulle_part');
    expect(r).toEqual({ allowed: false, reasons: ['Statut inconnu : nulle_part.'], transition: null, commentRequired: false, derogable: false });
  });

  it('déjà à l’état : « L’élément … »', () => {
    const r = checkTransition(WORKFLOW, subject('a_faire'), 'a_faire');
    expect(r).toEqual({ allowed: false, reasons: ['L’élément est déjà au statut « À faire ».'], transition: null, commentRequired: false, derogable: false });
    sansMot(r.reasons);
  });

  it('passage non déclaré pour aucun type : « … n’est pas prévu par les statuts du type. »', () => {
    const r = checkTransition(WORKFLOW, subject('a_faire'), 'abandonne', [], 'tache');
    expect(r.allowed).toBe(true); // déclaré par « * »
    const undeclared = checkTransition(WORKFLOW, subject('en_cours'), 'a_faire', [], 'tache');
    expect(undeclared).toEqual({
      allowed: false,
      reasons: ['Le passage de « En cours » à « À faire » n’est pas prévu par les statuts du type.'],
      transition: null,
      commentRequired: false,
      derogable: false,
    });
    sansMot(undeclared.reasons);
  });

  it('passage prévu pour d’autres types seulement : « … pour ce type d’élément. »', () => {
    const r = checkTransition(WORKFLOW, subject('a_faire'), 'termine', [], 'tache');
    expect(r).toEqual({
      allowed: false,
      reasons: ['Le passage de « À faire » à « Terminé » n’est pas prévu pour ce type d’élément.'],
      transition: null,
      commentRequired: false,
      derogable: false,
    });
    sansMot(r.reasons);
  });

  it('état de départ absent : « (aucun) » inchangé', () => {
    const r = checkTransition(WORKFLOW, subject(null), 'termine', [], 'tache');
    expect(r.reasons).toEqual(['Le passage de « (aucun) » à « Terminé » n’est pas prévu par les statuts du type.']);
  });

  it('condition non remplie : exception possible, raison de la condition inchangée', () => {
    const r = checkTransition(WORKFLOW, subject('en_cours'), 'termine', [], 'tache');
    expect(r).toMatchObject({ allowed: false, reasons: ['Le responsable est obligatoire.'], commentRequired: false, derogable: true });
    expect(r.transition?.to).toBe('termine');
  });

  it('commentaire obligatoire, passage permis : structure inchangée', () => {
    const r = checkTransition(WORKFLOW, subject('a_faire'), 'abandonne', [], 'tache');
    expect(r).toMatchObject({ allowed: true, reasons: [], commentRequired: true, derogable: false });
    expect(r.transition?.label).toBe('Abandonner');
  });

  it('flux libre (sans transitions) : tout passage permis', () => {
    const libre: WorkflowDef = { ...WORKFLOW, transitions: undefined as unknown as WorkflowDef['transitions'] };
    delete (libre as { transitions?: unknown }).transitions;
    expect(checkTransition(libre, subject('a_faire'), 'termine')).toEqual({ allowed: true, reasons: [], transition: null, commentRequired: false, derogable: false });
  });

  it('transitionOptions : mêmes options, mêmes raisons rendues sans mot interdit', () => {
    const options = transitionOptions(WORKFLOW, subject('en_cours'), [], 'tache');
    expect(options.map((o) => [o.to, o.allowed, o.derogable, o.commentRequired, o.reasons.length])).toEqual([
      ['termine', false, true, false, 1],
      ['abandonne', true, false, true, 0],
    ]);
    for (const o of options) sansMot(o.reasons);
  });
});

/* ---------------------------------------------------------------------------------------------- Éléments liés */

const def = {
  objectTypes: [
    { key: 'reunion', label: 'Réunion', pluralLabel: 'Réunions', workflow: 'reunion', fields: [] },
    {
      key: 'reserve',
      label: 'Réserve',
      pluralLabel: 'Réserves',
      workflow: 'reserve',
      fields: [
        { key: 'reunion', label: 'Réunion', type: 'reference', refType: 'reunion' },
        { key: 'responsable', label: 'Responsable', type: 'text' },
      ],
    },
  ],
  workflows: [
    { key: 'reunion', label: 'R', initial: 'planifiee', states: [{ key: 'planifiee', label: 'Planifiée', category: 'todo' }] },
    {
      key: 'reserve',
      label: 'RS',
      initial: 'ouverte',
      states: [
        { key: 'ouverte', label: 'Ouverte', category: 'active' },
        { key: 'bloquante', label: 'Bloquante', category: 'active' },
      ],
    },
  ],
} as unknown as MethodDefinition;

const item = (id: string, state: string, fields: Record<string, string | null> = {}): LinkedCandidate => ({ id, typeKey: 'reserve', title: `Réserve ${id}`, state, fields, deletedAt: null });
const subject = { title: 'Séance', state: 'planifiee', fields: {} };
const resolve = (items: LinkedCandidate[]) => ({ linked: linkedResolver(def, 'M', { items }) });
const viaRef = { reference: 'reunion' } as const;

describe('evaluateCondition linked : phrases', () => {
  it('sans résolveur : « Les éléments liés ne peuvent pas être vérifiés ici … d’un élément existant. »', () => {
    const c: Condition = { op: 'linked', typeKey: 'reserve', via: viaRef, require: 'none' };
    const r = evaluateCondition(c, subject);
    expect(r).toEqual({ ok: false, reasons: ['Les éléments liés ne peuvent pas être vérifiés ici : la condition n’est évaluée qu’à la transition d’un élément existant.'] });
    sansMot(r.reasons);
  });

  it('none : un élément, plusieurs éléments, avec états', () => {
    const none: Condition = { op: 'linked', typeKey: 'reserve', via: viaRef, require: 'none' };
    const one = evaluateCondition(none, subject, resolve([item('a', 'ouverte', { reunion: 'M' })]));
    expect(one).toEqual({ ok: false, reasons: ['Il ne doit rester aucun élément « Réserve » lié (1 trouvé).'] });
    const two = evaluateCondition(none, subject, resolve([item('a', 'ouverte', { reunion: 'M' }), item('b', 'ouverte', { reunion: 'M' })]));
    expect(two).toEqual({ ok: false, reasons: ['Il ne doit rester aucun élément « Réserve » lié (2 trouvés).'] });
    const states = evaluateCondition({ ...none, states: ['bloquante'] }, subject, resolve([item('a', 'bloquante', { reunion: 'M' })]));
    expect(states).toEqual({ ok: false, reasons: ['Il ne doit rester aucun élément « Réserve » à l’état « Bloquante » lié (1 trouvé).'] });
    expect(evaluateCondition(none, subject, resolve([])).ok).toBe(true);
    sansMot([...one.reasons, ...two.reasons, ...states.reasons]);
  });

  it('min : singulier et pluriel', () => {
    const items = [item('a', 'ouverte', { reunion: 'M' })];
    const one = evaluateCondition({ op: 'linked', typeKey: 'reserve', via: viaRef, require: 'min', count: 1 }, subject, resolve([]));
    expect(one).toEqual({ ok: false, reasons: ['Il faut au moins 1 élément « Réserve » lié (0 trouvé).'] });
    const three = evaluateCondition({ op: 'linked', typeKey: 'reserve', via: viaRef, require: 'min', count: 3 }, subject, resolve(items));
    expect(three).toEqual({ ok: false, reasons: ['Il faut au moins 3 éléments « Réserve » liés (1 trouvé).'] });
    sansMot([...one.reasons, ...three.reasons]);
  });

  it('filled : un élément, plusieurs éléments, plus de trois', () => {
    const filled: Condition = { op: 'linked', typeKey: 'reserve', via: viaRef, require: 'filled', field: 'responsable' };
    const one = evaluateCondition(filled, subject, resolve([item('a', 'ouverte', { reunion: 'M', responsable: null })]));
    expect(one).toEqual({ ok: false, reasons: ['Le champ « Responsable » est à renseigner sur 1 élément « Réserve » : « Réserve a ».'] });
    const many = evaluateCondition(filled, subject, resolve(['a', 'b', 'c', 'd'].map((id) => item(id, 'ouverte', { reunion: 'M', responsable: null }))));
    expect(many).toEqual({ ok: false, reasons: ['Le champ « Responsable » est à renseigner sur 4 éléments « Réserve » : « Réserve a », « Réserve b », « Réserve c »….'] });
    sansMot([...one.reasons, ...many.reasons]);
  });

  it('message configuré : repris tel quel (jamais réécrit)', () => {
    const c: Condition = { op: 'linked', typeKey: 'reserve', via: viaRef, require: 'none', message: '{n} objets restent' };
    expect(evaluateCondition(c, subject, resolve([item('a', 'ouverte', { reunion: 'M' })]))).toEqual({ ok: false, reasons: ['1 objets restent'] });
  });
});

describe('applyFieldPatch : champ référence invalide', () => {
  it('« … doit référencer un élément. »', () => {
    const defs: FieldDef[] = [{ key: 'lien', label: 'Lien', type: 'reference', refType: 'reunion' }];
    const r = applyFieldPatch(defs, {}, { lien: 12 });
    expect(r.issues).toEqual([{ path: 'fields.lien', message: '« Lien » doit référencer un élément.' }]);
    expect(r.values).toEqual({});
    expect(applyFieldPatch(defs, {}, { lien: '' }).issues).toEqual([]);
  });
});

describe('décisions d’éléments (E1) : mêmes décisions, mots du moteur', () => {
  const TYPE: ObjectTypeDef = { key: 'tache', label: 'Tâche', pluralLabel: 'Tâches', refPrefix: 'T', traits: ['action'], workflow: 'flux', fields: [{ key: 'lien', label: 'Lien', type: 'reference', refType: 'tache' }] };

  it('decideCreation : référence invalide', () => {
    const r = decideCreation({ type: TYPE, workflow: WORKFLOW, title: ' T ', fields: { lien: 5 }, references: () => [], phaseIssues: [] });
    expect(r.title).toBe('T');
    expect(r.state).toBe('a_faire');
    expect(r.issues).toEqual([{ path: 'fields.lien', message: '« Lien » doit référencer un élément.' }]);
  });

  it('decideTransition : déjà à l’état, non prévu, exception, commentaire', () => {
    const move = (state: string | null, to: string, over: Partial<Parameters<typeof decideTransition>[0]> = {}) =>
      decideTransition({ workflow: WORKFLOW, type: TYPE, item: { title: 'T', state, fields: {} }, to, ...over });
    expect(move('a_faire', 'a_faire')).toEqual({ allowed: false, message: 'L’élément est déjà au statut « À faire ».', reasons: ['L’élément est déjà au statut « À faire ».'], derogable: false });
    expect(move('en_cours', 'a_faire')).toMatchObject({ allowed: false, message: 'Le passage de « En cours » à « À faire » n’est pas prévu par les statuts du type.', derogable: false });
    expect(move('en_cours', 'termine')).toMatchObject({ allowed: false, reasons: ['Le responsable est obligatoire.'], derogable: true });
    expect(move('en_cours', 'termine', { derogation: { reason: 'Urgence' } })).toEqual({
      allowed: true,
      comment: 'Urgence',
      derogation: { reason: 'Urgence', unmetConditions: ['Le responsable est obligatoire.'] },
    });
    expect(move('a_faire', 'abandonne')).toMatchObject({ allowed: false, derogable: false });
    expect(move('a_faire', 'abandonne', { comment: ' Plus utile ' })).toEqual({ allowed: true, comment: 'Plus utile', derogation: null });
  });
});
