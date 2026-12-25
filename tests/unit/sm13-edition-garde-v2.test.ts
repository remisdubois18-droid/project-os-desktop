/**
 * SM-13 — l'édition d'un brouillon garde ses membres v2 (fiche, points 4, 10 et 14).
 * - ROUGE ATTENDU : l'insertion d'un élément de pack (`packs/insert.ts`) dans un brouillon DÉCLARÉ 1 qui porte un membre neuf
 *   (cas ordinaire dès SM-14) rend un brouillon accepté, membre gardé ; dans un brouillon déclaré 2 : v2 gardée.
 * - TÉMOINS : les fonctions pures d'édition (`studio/editing.ts`, `milestone-editing.ts`) ne perdent aucun membre v2.
 * - Limite connue de SM-13, corrigée par SM-14 (Demande L2) : `changeCheckKind` garde l'`id` du prérequis (l'attente est devenue un `it`).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, PhaseCheck, PhaseDef } from '../../src/core/contracts/method';
import { validateMethodDraft } from '../../src/core/domain/method-validation';
import { blankMethod } from '../../src/core/methods/builtin';
import { formElement, insertForm, insertWorkflow, workflowElement } from '../../src/core/packs';
import { duplicateStep, moveStep, removeStep, renameStep, restoreStep } from '../../src/core/studio/editing';
import { changeCheckKind, withClosure, withDeliverableTypes, withExit } from '../../src/core/studio/milestone-editing';

type Json = Record<string, any>;
/** Définition d'essai : forme libre (membres neufs posés et lus sans contrainte de type) ; le contrat la juge à l'exécution. */
type Souple = any;

/** Méthode source des éléments de pack : une sorte avec formulaire en sections et étapes. */
function source(): MethodDefinition {
  return {
    ...structuredClone(blankMethod),
    key: 'user.source',
    version: '1.0.0',
    name: 'Source',
    objectTypes: [
      {
        key: 'tache',
        label: 'Tâche',
        pluralLabel: 'Tâches',
        refPrefix: 'T',
        traits: ['action'],
        fields: [{ key: 'cout', label: 'Coût', type: 'number' }],
        workflow: 'suivi',
        form: { sections: [{ key: 'couts', label: 'Coûts', fields: ['cout'] }] },
      },
    ],
    workflows: [{ key: 'suivi', label: 'Suivi', initial: 'a_faire', states: [{ key: 'a_faire', label: 'À faire', category: 'todo' }, { key: 'fait', label: 'Fait', category: 'done' }], transitions: [{ from: ['a_faire'], to: 'fait' }] }],
    views: [],
  };
}
/** Brouillon qui porte des membres v2 à chaque endroit ; `formatVersion` au choix (un écran n'a pas à le connaître). */
function brouillonV2(formatVersion: 1 | 2): Souple {
  const d = {
    ...structuredClone(blankMethod),
    key: 'user.cible',
    version: '1.0.0',
    name: 'Cible',
    // SM-24 (ARB-I-08 (b)) : la sorte d'un document obligatoire a un statut « fait » (sinon le brouillon de départ n'est plus accepté) :
    // le document porte une sorte « Note » qui a ses étapes ; « Action » reste sans étapes, comme avant, pour l'insertion d'étapes.
    objectTypes: [
      { key: 'action', label: 'Action', pluralLabel: 'Actions', refPrefix: 'A', traits: ['action'], fields: [{ key: 'charge', label: 'Charge', type: 'number' }] },
      { key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N', traits: ['document'], fields: [], workflow: 'wf_note' },
    ],
    workflows: [{ key: 'wf_note', label: 'Étapes de la note', initial: 'a_faire', states: [{ key: 'a_faire', label: 'À faire', category: 'todo' }, { key: 'fait', label: 'Fait', category: 'done' }] }],
    views: [],
    projectFields: [{ key: 'budget', label: 'Budget', type: 'number' }],
    phases: [
      {
        key: 'cadrage',
        label: 'Cadrage',
        color: 'blue',
        deliverableTypes: ['action'],
        exit: { id: 'pt_sortie', label: 'Fin du cadrage', description: 'Sortie', level: 'required', checks: [{ id: 'pre_un', kind: 'min_items', typeKeys: ['action'], scope: 'phase', min: 1, message: 'Une action.' }] },
        // SM-14 : un point « pour information » ne peut pas demander un document obligatoire ; le point d'essai est « obligatoire » (assertion relevée au journal de SM-14).
        points: [{ id: 'pt_revue', label: 'Revue', level: 'required', checks: [] }],
      },
      { key: 'realisation', label: 'Réalisation' },
    ],
    closure: { id: 'pt_cloture', checks: [] },
    durationUnit: 'work',
    deliverables: [{ id: 'doc_note', label: 'Note', phase: 'cadrage', point: 'pt_revue', typeKey: 'note', obligation: 'required' }],
    conditionalRules: [{ id: 'regle_un', when: { op: 'filled', field: 'budget' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_note' } }] }],
  } as Souple;
  d.formatVersion = formatVersion;
  return d;
}
const membresV2 = (d: Json) => ({ durationUnit: d.durationUnit, deliverables: d.deliverables, conditionalRules: d.conditionalRules, closure: d.closure, phase0: d.phases.find((p: Json) => p.key === 'cadrage') });

describe('SM-13 : insertion d’un élément de pack dans un brouillon v2 (juge d’un brouillon)', () => {
  for (const fv of [1, 2] as const) {
    it(`brouillon déclaré ${fv} qui porte des membres neufs : formulaire et étapes insérés, brouillon accepté, membres gardés`, () => {
      const draft = brouillonV2(fv);
      expect(validateMethodDraft(draft).issues, 'le brouillon de départ est accepté par le juge d’un brouillon').toEqual([]);
      const f = insertForm(draft, formElement(source(), 'tache'), 'action');
      expect(f.issues).toEqual([]);
      expect(f.definition).not.toBeNull();
      expect(membresV2(f.definition!)).toEqual(membresV2(draft));
      expect(f.definition!.objectTypes[0]!.form!.sections.map((s) => s.label)).toContain('Coûts');
      const w = insertWorkflow(draft, workflowElement(source(), 'suivi'), { label: 'Suivi importé', typeKey: 'action' });
      expect(w.issues).toEqual([]);
      expect(membresV2(w.definition!)).toEqual(membresV2(draft));
      expect(w.definition!.objectTypes[0]!.workflow).toBe('suivi_importe');
      // La définition rendue reste celle de l'insertion (l'écran la tient) : `formatVersion` n'y est pas réécrit.
      expect(w.definition!.formatVersion).toBe(fv);
    });
  }

  it('une insertion qui rend le brouillon fautif rend ses problèmes et aucune définition (v2 comme v1)', () => {
    const draft = brouillonV2(2);
    draft.deliverables[0].typeKey = 'inconnue';
    const r = insertForm(draft, formElement(source(), 'tache'), 'action');
    expect(r.definition).toBeNull();
    expect(r.issues.map((i) => i.message).join(' ')).toMatch(/document « Note »/);
  });
});

describe('SM-13 : TÉMOINS — les fonctions pures d’édition ne perdent aucun membre v2', () => {
  it('renommer, déplacer, dupliquer une étape', () => {
    const d = brouillonV2(2);
    const renommee = renameStep(d, 'cadrage', 'Étude');
    expect({ ...membresV2(renommee), phase0: { ...membresV2(renommee).phase0, label: 'Cadrage' } }).toEqual(membresV2(d));
    expect(membresV2(moveStep(d, 'cadrage', 1))).toEqual(membresV2(d));
    const dupliquee = duplicateStep(d, 'cadrage');
    expect(membresV2(dupliquee)).toEqual(membresV2(d));
    expect(dupliquee.phases).toHaveLength(3);
    const copie = dupliquee.phases.find((p: Json) => p.key !== 'cadrage' && p.key !== 'realisation') as Json;
    // La copie porte les mêmes membres v2, à un détail près : ses identifiants sont neufs (AUD-1 ; jamais un doublon, que la publication
    // refuse sans que la personne puisse le corriger). Tout le reste des points est identique.
    expect(copie.color).toBe('blue');
    const sansId = (pts: Json[]) => pts.map(({ id: _id, ...reste }: Json) => reste);
    expect(sansId(copie.points)).toEqual(sansId(d.phases[0].points));
    expect(copie.points.map((p: Json) => p.id)).not.toEqual(d.phases[0].points.map((p: Json) => p.id));
  });

  it('retirer puis rétablir une étape', () => {
    const d = brouillonV2(2);
    const { def: sans, removed } = removeStep(d, 'cadrage');
    expect(sans.phases.map((p: Json) => p.key)).toEqual(['realisation']);
    // Le document attendu passe à l'étape voisine, sans le point disparu (G-studio-4) ; « Annuler » le remet à sa place.
    const { point: _point, ...note } = (d.deliverables as Json)[0];
    expect((sans as Json).deliverables).toEqual([{ ...note, phase: 'realisation' }]);
    const retablie = restoreStep(sans, removed);
    expect(membresV2(retablie)).toEqual(membresV2(d));
  });

  it('`withExit`, `withClosure`, `withDeliverableTypes`', () => {
    const d = brouillonV2(2);
    const phase = d.phases[0] as PhaseDef & Json;
    const exit = { ...phase.exit!, derogable: true };
    const avecSortie = withExit(phase, exit) as Json;
    expect(avecSortie.exit).toEqual(exit);
    expect([avecSortie.color, avecSortie.points]).toEqual([phase.color, phase.points]);
    const types = withDeliverableTypes(phase, []) as Json;
    expect([types.color, types.points, types.exit]).toEqual([phase.color, phase.points, phase.exit]);
    const cloture = { ...d.closure!, derogable: true };
    const avecCloture = withClosure(d, cloture) as Json;
    expect(avecCloture.closure).toEqual(cloture);
    expect([avecCloture.durationUnit, avecCloture.deliverables, avecCloture.conditionalRules]).toEqual([d.durationUnit, d.deliverables, d.conditionalRules]);
  });

  it('`changeCheckKind` : même nature, le prérequis est rendu tel quel (identifiant gardé)', () => {
    const d = brouillonV2(2);
    const check = d.phases[0].exit.checks[0] as PhaseCheck;
    expect(changeCheckKind(check, 'min_items', d, d.phases[0])).toBe(check);
  });

  // Limite connue (fiche « Limites », Demande L2) : correctif à SM-14, qui tient `milestone-editing.ts`. Se retourne en `it` avec lui.
  it('`changeCheckKind` vers une autre nature garde l’`id` du prérequis (corrigé par SM-14, Demande L2)', () => {
    const d = brouillonV2(2);
    const check = d.phases[0].exit.checks[0] as PhaseCheck;
    const change = changeCheckKind(check, 'all_items', d, d.phases[0]) as Json;
    expect(change.kind).toBe('all_items');
    expect(change.id).toBe('pre_un');
  });
});
