/**
 * E1-METHODE-GUIDEE, étape 3a — la décision de création et de passage d'un élément, extraite de `items.ts` dans un fichier
 * pur du noyau (`item-decisions.ts`), appelée par le service **et** par l'essai. Preuve : unitaire (fonctions pures). La non-régression
 * du service est prouvée par les essais existants de `items*`, `rules*`, `transition*`, rejoués sans modification.
 */
import { describe, expect, it } from 'vitest';
import type { ObjectTypeDef, WorkflowDef } from '../../src/core/contracts/method';
import { decideCreation, decideTransition, rejectComputedFields } from '../../src/core/domain/item-decisions';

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
    { from: ['en_cours'], to: 'termine', label: 'Terminer', conditions: [{ op: 'filled', field: 'responsable', message: 'Le responsable est obligatoire pour terminer.' }], derogable: true },
    { from: '*', to: 'abandonne', label: 'Abandonner', commentRequired: true },
  ],
};

const TYPE: ObjectTypeDef = {
  key: 'tache',
  label: 'Tâche',
  pluralLabel: 'Tâches',
  refPrefix: 'T',
  traits: ['action'],
  workflow: 'flux',
  fields: [
    { key: 'total', label: 'Total', type: 'number', formula: { op: 'mul', args: [{ field: 'quantite' }, { value: 2 }] } },
    { key: 'quantite', label: 'Quantité', type: 'number', min: 0 },
    { key: 'requis', label: 'Champ requis', type: 'text', required: true },
    { key: 'responsable', label: 'Responsable', type: 'person' },
  ],
  rules: [{ key: 'qte_positive', severity: 'error', message: 'La quantité doit dépasser 5.', condition: { op: 'gt', field: 'quantite', value: 5 } }],
};

const create = (over: Partial<Parameters<typeof decideCreation>[0]> = {}) =>
  decideCreation({ type: TYPE, workflow: WORKFLOW, title: '  Une tâche  ', fields: { requis: 'x', quantite: 7 }, references: () => [], phaseIssues: [], ...over });

describe('decideCreation : mêmes problèmes, même ordre que items.create', () => {
  it('titre rogné, état initial du flux, valeurs calculées, aucun problème', () => {
    const d = create();
    expect(d.issues).toEqual([]);
    expect(d.title).toBe('Une tâche');
    expect(d.state).toBe('a_faire');
    expect(d.values).toEqual({ requis: 'x', quantite: 7, total: 14 });
  });
  it('type sans flux : état nul', () => {
    expect(create({ workflow: undefined }).state).toBeNull();
  });
  it('ordre : champ calculé saisi, valeurs invalides, titre, obligatoires, références, phase', () => {
    const d = create({
      title: '   ',
      fields: { total: 3, quantite: -1 },
      references: (values) => [{ path: 'fields.lien', message: `Référence (total vu : ${String(values.total)})` }],
      phaseIssues: [{ path: 'phase', message: 'Étape inconnue : x.' }],
    });
    expect(d.issues.map((i) => i.path)).toEqual(['fields.total', 'fields.quantite', 'title', 'fields.requis', 'fields.lien', 'phase']);
    expect(d.issues.find((i) => i.path === 'title')!.message).toBe('Le titre est obligatoire.');
    expect(d.issues.find((i) => i.path === 'fields.total')!.message).toBe('Le champ « Total » est calculé automatiquement et ne se saisit pas.');
    // Les références reçoivent les valeurs déjà calculées.
    expect(d.issues.find((i) => i.path === 'fields.lien')!.message).toContain('Référence');
  });
  it('les contrôles du type ne sont évalués que s’il n’y a eu aucun autre problème', () => {
    const rule = create({ fields: { requis: 'x', quantite: 3 } });
    expect(rule.issues).toEqual([{ path: 'rules.qte_positive', message: 'La quantité doit dépasser 5.' }]);
    const other = create({ fields: { quantite: 3 } });
    expect(other.issues.map((i) => i.path)).toEqual(['fields.requis']);
    const phase = create({ fields: { requis: 'x', quantite: 3 }, phaseIssues: [{ path: 'phase', message: 'P' }] });
    expect(phase.issues.map((i) => i.path)).toEqual(['phase']);
  });
  it('rejectComputedFields : un seul message par champ calculé saisi', () => {
    expect(rejectComputedFields(TYPE, { total: 1, quantite: 2 })).toHaveLength(1);
    expect(rejectComputedFields(TYPE, undefined)).toEqual([]);
  });
});

const move = (state: string | null, to: string, over: Partial<Parameters<typeof decideTransition>[0]> = {}) =>
  decideTransition({ workflow: WORKFLOW, type: TYPE, item: { title: 'T', state, fields: { requis: 'x', quantite: 7 } }, to, ...over });

describe('decideTransition : mêmes décisions que items.transition', () => {
  it('passage permis sans commentaire', () => {
    expect(move('a_faire', 'en_cours')).toEqual({ allowed: true, comment: null, derogation: null });
  });
  it('même état, passage non prévu : la raison du moteur partagé, première raison en message', () => {
    expect(move('a_faire', 'a_faire')).toMatchObject({ allowed: false, message: 'L’élément est déjà au statut « À faire ».', derogable: false });
    const undeclared = move('a_faire', 'termine');
    expect(undeclared).toMatchObject({ allowed: false, reasons: [expect.stringContaining('n’est pas prévu')], derogable: false });
  });
  it('commentaire obligatoire : refusé sans commentaire, permis avec (rogné)', () => {
    expect(move('a_faire', 'abandonne')).toEqual({ allowed: false, message: 'Un commentaire justifiant ce changement de statut est obligatoire.', reasons: ['Un commentaire justifiant ce changement de statut est obligatoire.'], derogable: false });
    expect(move('a_faire', 'abandonne', { comment: '   ' })).toMatchObject({ allowed: false });
    expect(move('a_faire', 'abandonne', { comment: '  Plus utile  ' })).toEqual({ allowed: true, comment: 'Plus utile', derogation: null });
  });
  it('condition non remplie : refus dérogeable ; exception justifiée : permis, tracée avec les conditions non remplies', () => {
    const blocked = move('en_cours', 'termine');
    expect(blocked).toEqual({ allowed: false, message: 'Le responsable est obligatoire pour terminer.', reasons: ['Le responsable est obligatoire pour terminer.'], derogable: true });
    expect(move('en_cours', 'termine', { derogation: { reason: '   ' } })).toMatchObject({ allowed: false, derogable: true });
    expect(move('en_cours', 'termine', { derogation: { reason: ' Urgence ' } })).toEqual({
      allowed: true,
      comment: 'Urgence',
      derogation: { reason: 'Urgence', unmetConditions: ['Le responsable est obligatoire pour terminer.'] },
    });
    // Un commentaire à part garde la priorité sur le motif pour le commentaire.
    expect(move('en_cours', 'termine', { comment: 'Voir ticket', derogation: { reason: 'Urgence' } })).toMatchObject({ allowed: true, comment: 'Voir ticket' });
  });
  it('contrôles du type sur l’état d’arrivée : toutes les erreurs, jamais dérogeables', () => {
    const t: ObjectTypeDef = { ...TYPE, rules: [{ key: 'pas_termine', severity: 'error', message: 'Pas terminé tant que le total est vide.', condition: { op: 'any', conditions: [{ op: 'neq', field: 'state', value: 'en_cours' }, { op: 'filled', field: 'total' }] } }] };
    const r = decideTransition({ workflow: WORKFLOW, type: t, item: { title: 'T', state: 'a_faire', fields: {} }, to: 'en_cours' });
    expect(r).toEqual({ allowed: false, message: 'Pas terminé tant que le total est vide.', reasons: ['Pas terminé tant que le total est vide.'], derogable: false });
  });
  it('calcul écarté parce qu’il sort de ses limites : contrôles et conditions le lisent toujours (D-619)', () => {
    const over = { op: 'gt', field: 'tot', value: 500 } as const;
    const t: ObjectTypeDef = {
      ...TYPE,
      fields: [{ key: 'm', label: 'Montant', type: 'number' }, { key: 'tot', label: 'Total', type: 'number', max: 1000, formula: { op: 'mul', args: [{ field: 'm' }, { value: 1 }] } }],
      rules: [{ key: 'cher', severity: 'error', message: 'Trop cher.', condition: { op: 'not', condition: over } }],
    };
    const go = (type: ObjectTypeDef, workflow: WorkflowDef, m: number) => decideTransition({ workflow, type, item: { title: 'T', state: 'a_faire', fields: m > 1000 ? { m } : { m, tot: m } }, to: 'en_cours' });
    expect([400, 900, 5000].map((m) => go(t, WORKFLOW, m).allowed)).toEqual([true, false, false]);
    const wf: WorkflowDef = { ...WORKFLOW, transitions: [{ from: ['a_faire'], to: 'en_cours', conditions: [{ op: 'not', condition: over }] }] };
    expect([400, 900, 5000].map((m) => go({ ...t, rules: [] }, wf, m).allowed)).toEqual([true, false, false]);
  });
  it('objets liés : sans résolveur la condition échoue (jamais franchie en silence) ; avec résolveur, elle est jugée', () => {
    const wf: WorkflowDef = { ...WORKFLOW, transitions: [{ from: ['a_faire'], to: 'termine', conditions: [{ op: 'linked', typeKey: 'tache', via: { link: 'produced_by' }, require: 'none' }] }] };
    const without = decideTransition({ workflow: wf, type: TYPE, item: { title: 'T', state: 'a_faire', fields: {} }, to: 'termine' });
    expect(without).toMatchObject({ allowed: false });
    expect(without.allowed === false && without.reasons[0]).toContain('Les éléments liés ne peuvent pas être vérifiés ici');
    const none = decideTransition({
      workflow: wf,
      type: TYPE,
      item: { title: 'T', state: 'a_faire', fields: { quantite: 7 } },
      to: 'termine',
      linked: () => ({ objects: [], typeLabel: 'Tâche', pluralLabel: 'Tâches', stateLabels: {}, fields: [] }),
    });
    expect(none).toEqual({ allowed: true, comment: null, derogation: null });
  });
});
