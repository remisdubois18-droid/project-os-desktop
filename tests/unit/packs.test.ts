/**
 * Chantier G, mission 2 — packs d'éléments (UC-13, EC-39, ADR G-2) : format, lecture sans exécution, pack altéré
 * refusé, extraction d'éléments, remappage des clés, insertion dans un brouillon sans rien effacer ni imposer.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { blankMethod } from '../../src/core/methods/builtin';
import {
  buildElementPack,
  compareContents,
  compareWorkflow,
  completeWorkflow,
  contentFromMethod,
  ELEMENT_PACK_FORMAT,
  formElement,
  insertForm,
  insertWorkflow,
  parseElementPack,
  planFields,
  remapCondition,
  remapExpression,
  serializeElementPack,
  transitionId,
  workflowElement,
  type ElementPackContent,
} from '../../src/core/packs';

const checksumOf = (v: unknown) => createHash('sha256').update(canonicalJson(v)).digest('hex');

/** Méthode source : un type « Tâche » avec formulaire en sections, formule, workflow conditionné. */
function source(): MethodDefinition {
  const def: MethodDefinition = {
    ...structuredClone(blankMethod),
    key: 'user.source',
    version: '1.0.0',
    name: 'Source',
    views: [],
    phases: [],
    objectTypes: [
      { key: 'livrable', label: 'Livrable', pluralLabel: 'Livrables', refPrefix: 'L', traits: [], fields: [] },
      {
        key: 'tache',
        label: 'Tâche',
        pluralLabel: 'Tâches',
        refPrefix: 'T',
        traits: ['action'],
        workflow: 'suivi',
        fields: [
          { key: 'responsable', label: 'Responsable', type: 'person' },
          { key: 'priorite', label: 'Priorité', type: 'enum', options: [{ key: 'basse', label: 'Basse' }, { key: 'haute', label: 'Haute' }] },
          { key: 'charge', label: 'Charge', type: 'number', min: 0 },
          { key: 'taux', label: 'Taux', type: 'number' },
          { key: 'cout', label: 'Coût', type: 'number', formula: { op: 'mul', args: [{ field: 'charge' }, { field: 'taux' }] } },
          { key: 'livrable', label: 'Livrable lié', type: 'reference', refType: 'livrable' },
          { key: 'note', label: 'Note', type: 'longtext' },
        ],
        form: {
          sections: [
            { key: 'pilotage', label: 'Pilotage', fields: ['responsable', 'priorite', 'livrable'] },
            { key: 'couts', label: 'Coûts', description: 'Estimation', collapsed: true, fields: ['cout'] },
          ],
        },
      },
    ],
    workflows: [
      {
        key: 'suivi',
        label: 'Suivi',
        initial: 'a_faire',
        states: [
          { key: 'a_faire', label: 'À faire', category: 'todo' },
          { key: 'en_cours', label: 'En cours', category: 'active' },
          { key: 'valide', label: 'Validé', category: 'done' },
        ],
        transitions: [
          { from: ['a_faire'], to: 'en_cours', conditions: [{ op: 'filled', field: 'responsable' }], typeKeys: ['tache'] },
          { from: ['en_cours'], to: 'valide', conditions: [{ op: 'gte', field: 'cout', value: 0 }] },
          { from: '*', to: 'a_faire' },
        ],
      },
    ],
  };
  expect(validateMethodDefinition(def).issues).toEqual([]);
  return def;
}

const REF = { sha256: 'a'.repeat(64), name: 'Compte rendu', format: 'docx' };
const meta = { key: 'suivi_taches', version: '1.0.0', name: 'Suivi des tâches', description: '', author: '', createdAt: '2026-09-29T10:00:00.000Z', software: { name: 'Project OS', version: '0.6.0' } };

/** Méthode cible : un type « Action » qui a déjà un champ « responsable » (même nature) et « charge » en texte. */
function target(): MethodDefinition {
  const def: MethodDefinition = {
    ...structuredClone(blankMethod),
    key: 'user.cible',
    version: '1.0.0',
    name: 'Cible',
    views: [],
    phases: [],
    objectTypes: [
      {
        key: 'action',
        label: 'Action',
        pluralLabel: 'Actions',
        refPrefix: 'A',
        traits: [],
        fields: [
          { key: 'responsable', label: 'Responsable', type: 'person' },
          { key: 'charge', label: 'Charge (texte)', type: 'text' },
        ],
      },
    ],
    workflows: [],
  };
  expect(validateMethodDefinition(def).issues).toEqual([]);
  return def;
}

describe('format project-os/element-pack', () => {
  it('extraction : workflow sans typeKeys, champs cités et dépendances de formules ; formulaire et ses champs', () => {
    const def = source();
    const w = workflowElement(def, 'suivi');
    expect(w.workflow.transitions!.every((t) => t.typeKeys === undefined)).toBe(true);
    expect(w.fields.map((f) => f.key)).toEqual(['responsable', 'charge', 'taux', 'cout']);
    const f = formElement(def, 'tache');
    expect(f.fields.map((x) => x.key)).toEqual(['responsable', 'priorite', 'charge', 'taux', 'cout', 'livrable']);
    expect(() => formElement({ ...def, objectTypes: def.objectTypes.map((t) => ({ ...t, form: undefined })) }, 'tache')).toThrow(/pas de formulaire en sections/);
  });

  it('aller-retour : le pack relu est identique ; aucune appartenance obligatoire (auteur vide)', () => {
    const content = contentFromMethod(source(), { workflows: ['suivi'], forms: ['tache'] }, [REF]);
    const pack = buildElementPack(meta, content, checksumOf);
    expect(pack.format).toBe(ELEMENT_PACK_FORMAT);
    const back = parseElementPack(serializeElementPack(pack), checksumOf);
    expect(back).toEqual(pack);
  });

  it('pack altéré, mal formé, trop gros ou pack de méthode : refusés avec un message clair', () => {
    const pack = buildElementPack(meta, contentFromMethod(source(), { workflows: ['suivi'], forms: [] }, []), checksumOf);
    const altered = structuredClone(pack);
    altered.content.workflows[0]!.workflow.label = 'Changé';
    expect(() => parseElementPack(JSON.stringify(altered), checksumOf)).toThrow(/empreinte invalide/);
    expect(() => parseElementPack('{', checksumOf)).toThrow(/JSON invalide/);
    expect(() => parseElementPack(JSON.stringify({ format: 'project-os/method-pack' }), checksumOf)).toThrow(/pack de méthode/);
    expect(() => parseElementPack(JSON.stringify({ ...pack, formatVersion: 9 }), checksumOf)).toThrow(/plus récente/);
    expect(() => parseElementPack(JSON.stringify({ ...pack, extra: 1 }), checksumOf)).toThrow(/mal formé/);
    expect(() => parseElementPack(' '.repeat(1024 * 1024 + 1), checksumOf)).toThrow(/taille maximale/);
  });

  it('élément incohérent (condition sur un champ absent) : refusé par la validation du noyau', () => {
    const content: ElementPackContent = contentFromMethod(source(), { workflows: ['suivi'], forms: [] }, []);
    content.workflows[0]!.fields = [];
    const pack = buildElementPack(meta, content, checksumOf);
    expect(() => parseElementPack(JSON.stringify(pack), checksumOf)).toThrow(/éléments incohérents/);
  });

  it('comparaison de deux versions : ajouts, retraits et modifications', () => {
    const a = contentFromMethod(source(), { workflows: ['suivi'], forms: [] }, [REF]);
    const b = contentFromMethod(source(), { workflows: ['suivi'], forms: ['tache'] }, []);
    b.workflows[0]!.workflow.states.push({ key: 'abandonne', label: 'Abandonné', category: 'cancelled' });
    const cmp = compareContents(a, b);
    expect(cmp.added).toEqual(['formulaire « Tâche »']);
    expect(cmp.removed).toEqual(['référence au modèle « Compte rendu »']);
    expect(cmp.changed).toEqual(['workflow « Suivi » : états ajoutés : Abandonné']);
  });
});

describe('remappage des clés', () => {
  it('conditions et formules : champs, autre champ, correspondance, conditions des « si » ; pseudo-champs intacts', () => {
    const map = new Map([['charge', 'charge_2'], ['priorite', 'prio']]);
    expect(remapCondition({ op: 'all', conditions: [{ op: 'gte', field: 'charge', otherField: 'taux' }, { op: 'eq', field: 'state', value: 'x' }] }, map)).toEqual({
      op: 'all',
      conditions: [{ op: 'gte', field: 'charge_2', otherField: 'taux' }, { op: 'eq', field: 'state', value: 'x' }],
    });
    expect(
      remapExpression({ op: 'if', condition: { op: 'not', condition: { op: 'filled', field: 'charge' } }, then: { op: 'lookup', field: 'priorite', table: { basse: 1 } }, else: { op: 'round', arg: { field: 'charge' } } }, map),
    ).toEqual({ op: 'if', condition: { op: 'not', condition: { op: 'filled', field: 'charge_2' } }, then: { op: 'lookup', field: 'prio', table: { basse: 1 } }, else: { op: 'round', arg: { field: 'charge_2' } } });
  });

  it('plan : réutilise un champ de même nature, copie sous une clé nouvelle sinon, écarte une référence sans type', () => {
    const el = formElement(source(), 'tache');
    const plan = planFields(el.fields, target().objectTypes[0]!, ['action']);
    expect(plan.reused).toEqual(['responsable']);
    expect(plan.map.get('charge')).not.toBe('charge'); // « charge » existe en texte : copie
    expect(plan.added.find((f) => f.label === 'Coût')!.formula).toEqual({ op: 'mul', args: [{ field: plan.map.get('charge') }, { field: 'taux' }] });
    expect(plan.skipped).toEqual([expect.objectContaining({ key: 'livrable' })]);
  });
});

describe('insertion dans un brouillon (sans effacer ni imposer)', () => {
  it('formulaire : champs existants regroupés, sections ajoutées, formules remappées, brouillon valide', () => {
    const draft = target();
    const r = insertForm(draft, formElement(source(), 'tache'), 'action');
    expect(r.issues).toEqual([]);
    const action = r.definition!.objectTypes[0]!;
    // Rien d'existant n'est retiré ni modifié.
    expect(action.fields.slice(0, 2)).toEqual(draft.objectTypes[0]!.fields);
    expect(action.form!.sections.map((s) => s.label)).toEqual(['Informations générales', 'Pilotage', 'Coûts']);
    const couts = action.form!.sections[2]!;
    expect(couts).toMatchObject({ description: 'Estimation', collapsed: true });
    expect(r.notes.join('\n')).toMatch(/Responsable reste\(nt\) dans sa section actuelle/);
    expect(r.notes.join('\n')).toMatch(/Champ « Livrable lié » non inséré/);
    expect(r.notes.join('\n')).toMatch(/Champs à renseigner pour les calculs : Charge, Taux/);
    expect(validateMethodDefinition(r.definition!).issues).toEqual([]);
    // Le brouillon d'origine n'est pas modifié.
    expect(draft.objectTypes[0]!.form).toBeUndefined();
  });

  it('nouveau workflow : clé nouvelle, attribué à un type sans workflow, conditions remappées', () => {
    const draft = target();
    const r = insertWorkflow(draft, workflowElement(source(), 'suivi'), { label: 'Suivi importé', typeKey: 'action' });
    expect(r.issues).toEqual([]);
    const wf = r.definition!.workflows[0]!;
    expect(wf).toMatchObject({ key: 'suivi_importe', label: 'Suivi importé' });
    const action = r.definition!.objectTypes[0]!;
    expect(action.workflow).toBe('suivi_importe');
    const costKey = action.fields.find((f) => f.label === 'Coût')!.key;
    expect(wf.transitions![1]!.conditions).toEqual([{ op: 'gte', field: costKey, value: 0 }]);
    // Un type qui a déjà un workflow n'est pas modifié.
    const again = insertWorkflow(r.definition!, workflowElement(source(), 'suivi'), { label: 'Encore', typeKey: 'action' });
    expect(again.definition).toBeNull();
    expect(again.issues[0]!.message).toMatch(/n’est pas remplacé/);
  });

  it('nouveau workflow sans type alors que ses conditions citent des champs : refusé, expliqué', () => {
    const r = insertWorkflow(target(), workflowElement(source(), 'suivi'), { label: 'Seul' });
    expect(r.definition).toBeNull();
    expect(r.issues[0]!.message).toMatch(/champ inconnu/);
    expect(r.notes.join(' ')).toMatch(/attribuez-le à un type/);
  });

  it('compléter un workflow existant : comparaison proposée, seuls les ajouts choisis sont appliqués', () => {
    const base = insertWorkflow(target(), workflowElement(source(), 'suivi'), { label: 'Suivi', typeKey: 'action' }).definition!;
    const el = workflowElement(source(), 'suivi');
    el.workflow.states.push({ key: 'abandonne', label: 'Abandonné', category: 'cancelled' });
    el.workflow.states[0] = { ...el.workflow.states[0]!, label: 'Nouveau' };
    el.workflow.transitions!.push({ from: ['en_cours'], to: 'abandonne', commentRequired: true }, { from: ['a_faire'], to: 'abandonne' });
    const wf = base.workflows[0]!;
    const cmp = compareWorkflow(wf, el);
    expect(cmp.missingStates.map((s) => s.key)).toEqual(['abandonne']);
    expect(cmp.differingStates.map((d) => d.key)).toEqual(['a_faire']);
    expect(cmp.missingTransitions.map((t) => t.id)).toEqual(['en_cours>abandonne', 'a_faire>abandonne']);
    const r = completeWorkflow(base, wf.key, el, { states: ['abandonne'], transitions: [transitionId({ from: ['en_cours'], to: 'abandonne' })] });
    expect(r.issues).toEqual([]);
    const next = r.definition!.workflows[0]!;
    expect(next.states.map((s) => s.label)).toEqual(['À faire', 'En cours', 'Validé', 'Abandonné']); // libellé existant conservé
    expect(next.transitions!.length).toBe(wf.transitions!.length + 1);
    // Workflow libre : aucune transition proposée (elles le restreindraient).
    expect(compareWorkflow({ ...wf, transitions: undefined }, el)).toMatchObject({ targetIsFree: true, missingTransitions: [] });
  });
});
