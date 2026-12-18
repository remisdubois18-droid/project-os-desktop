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
  workflowFieldKeys,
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
    expect(() => parseElementPack(JSON.stringify(altered), checksumOf)).toThrow(/code de contrôle invalide/);
    expect(() => parseElementPack('{', checksumOf)).toThrow(/JSON invalide/);
    expect(() => parseElementPack(JSON.stringify({ format: 'project-os/method-pack' }), checksumOf)).toThrow(/méthode exportée/);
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
    expect(cmp.changed).toEqual(['statuts « Suivi » : statuts ajoutés : Abandonné']);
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
    expect(r.notes.join('\n')).toMatch(/Responsable reste dans sa section actuelle/);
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
    expect(again.issues[0]!.message).toMatch(/ne sont pas remplacés/);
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

/* ------------------------------------------------------------------------------------------------------------------
 * Relance 1 (revue du moment C, M2-G-1, M2-G-2, M2-G-4 à M2-G-7, M2-G-10) : clés différentes des libellés, cibles en
 * conflit, `otherField`, options incomplètes, workflow partagé par deux types. Ces tests détectent les mutations
 * M3 (otherField), M4 (conditions de transition), M5 (options de sameNature) et M9 (accord des clés entre types).
 * ------------------------------------------------------------------------------------------------------------------ */

/** Source dont les clés diffèrent des libellés : « budget » (Budget prévu), « plafond » (Montant plafond), « prio ». */
function sourceKeys(): MethodDefinition {
  const def: MethodDefinition = {
    ...structuredClone(blankMethod),
    key: 'user.source_cles',
    version: '1.0.0',
    name: 'Source (clés)',
    views: [],
    phases: [],
    objectTypes: [
      {
        key: 'demande',
        label: 'Demande',
        pluralLabel: 'Demandes',
        refPrefix: 'D',
        traits: [],
        workflow: 'instruction',
        fields: [
          { key: 'budget', label: 'Budget prévu', type: 'number' },
          { key: 'plafond', label: 'Montant plafond', type: 'number' },
          { key: 'prio', label: 'Priorité', type: 'enum', options: [{ key: 'basse', label: 'Basse' }, { key: 'haute', label: 'Haute' }] },
        ],
        form: { sections: [{ key: 'finances', label: 'Finances', fields: ['budget', 'plafond', 'prio'] }] },
      },
    ],
    workflows: [
      {
        key: 'instruction',
        label: 'Instruction',
        initial: 'recue',
        states: [
          { key: 'recue', label: 'Reçue', category: 'todo' },
          { key: 'instruite', label: 'Instruite', category: 'active' },
          { key: 'acceptee', label: 'Acceptée', category: 'done' },
        ],
        transitions: [
          { from: ['recue'], to: 'instruite', conditions: [{ op: 'lte', field: 'budget', otherField: 'plafond' }] },
          { from: ['instruite'], to: 'acceptee', conditions: [{ op: 'filled', field: 'budget' }, { op: 'eq', field: 'prio', value: 'haute' }] },
        ],
      },
    ],
  };
  expect(validateMethodDefinition(def).issues).toEqual([]);
  return def;
}

function oneType(fields: MethodDefinition['objectTypes'][number]['fields'], extra: Partial<MethodDefinition['objectTypes'][number]> = {}, workflows: MethodDefinition['workflows'] = []): MethodDefinition {
  const def: MethodDefinition = {
    ...structuredClone(blankMethod),
    key: 'user.cible_cles',
    version: '1.0.0',
    name: 'Cible (clés)',
    views: [],
    phases: [],
    workflows,
    objectTypes: [{ key: 'dossier', label: 'Dossier', pluralLabel: 'Dossiers', refPrefix: 'DO', traits: [], fields, ...extra }],
  };
  expect(validateMethodDefinition(def).issues).toEqual([]);
  return def;
}

describe('relance 1 : clés du pack gardées, aucun doublon (M2-G-1)', () => {
  it('clé libre dans la cible : gardée, même si elle diffère du libellé', () => {
    const r = insertForm(oneType([]), formElement(sourceKeys(), 'demande'), 'dossier');
    expect(r.issues).toEqual([]);
    expect(r.definition!.objectTypes[0]!.fields.map((f) => f.key)).toEqual(['budget', 'plafond', 'prio']);
  });

  it('formulaire puis workflow du même pack dans le même type : aucun champ en double, conditions sur les mêmes champs', () => {
    const src = sourceKeys();
    const form = insertForm(oneType([]), formElement(src, 'demande'), 'dossier').definition!;
    const r = insertWorkflow(form, workflowElement(src, 'instruction'), { label: 'Instruction', typeKey: 'dossier' });
    expect(r.issues).toEqual([]);
    expect(r.definition!.objectTypes[0]!.fields.map((f) => f.key)).toEqual(['budget', 'plafond', 'prio']);
    expect(r.notes.join(' ')).toMatch(/Champs réutilisés dans « Dossier » : Budget prévu, Montant plafond, Priorité/);
  });

  it('cible en conflit : copie suffixée, `otherField` et conditions de transition remappées (M3, M4)', () => {
    const target = oneType([
      { key: 'budget', label: 'Budget (texte)', type: 'text' },
      { key: 'plafond', label: 'Plafond (texte)', type: 'text' },
    ]);
    const r = insertWorkflow(target, workflowElement(sourceKeys(), 'instruction'), { label: 'Instruction', typeKey: 'dossier' });
    expect(r.issues).toEqual([]);
    const type = r.definition!.objectTypes[0]!;
    expect(type.fields.slice(0, 2)).toEqual(target.objectTypes[0]!.fields); // rien d'existant modifié
    expect(type.fields.slice(2).map((f) => f.key)).toEqual(['budget_2', 'plafond_2', 'prio']);
    const wf = r.definition!.workflows[0]!;
    expect(wf.transitions![0]!.conditions).toEqual([{ op: 'lte', field: 'budget_2', otherField: 'plafond_2' }]);
    expect(wf.transitions![1]!.conditions).toEqual([{ op: 'filled', field: 'budget_2' }, { op: 'eq', field: 'prio', value: 'haute' }]);
  });

  it('une version suivante du pack retrouve les copies déjà faites (clé suffixée, même libellé)', () => {
    const target = oneType([{ key: 'budget', label: 'Budget (texte)', type: 'text' }]);
    const once = insertForm(target, formElement(sourceKeys(), 'demande'), 'dossier').definition!;
    expect(once.objectTypes[0]!.fields.map((f) => f.key)).toEqual(['budget', 'budget_2', 'plafond', 'prio']);
    const next = sourceKeys();
    next.version = '1.1.0';
    next.objectTypes[0]!.form!.sections.push({ key: 'autre', label: 'Autre', fields: [] as never });
    next.objectTypes[0]!.form!.sections.pop();
    const plan = planFields(formElement(next, 'demande').fields, once.objectTypes[0]!, ['dossier']);
    expect(plan.added).toEqual([]);
    expect(plan.map.get('budget')).toBe('budget_2');
  });

  it('compléter un workflow : les champs de toutes les transitions choisies sont planifiés une seule fois', () => {
    const src = sourceKeys();
    const target = oneType([], { workflow: 'instruction_locale' }, [
      { key: 'instruction_locale', label: 'Instruction locale', initial: 'recue', states: src.workflows[0]!.states.map((s) => ({ ...s })), transitions: [{ from: '*', to: 'recue' }] },
    ]);
    const el = workflowElement(src, 'instruction');
    const ids = compareWorkflow(target.workflows[0]!, el).missingTransitions.map((t) => t.id);
    const r = completeWorkflow(target, 'instruction_locale', el, { states: [], transitions: ids });
    expect(r.issues).toEqual([]);
    // « budget » est cité par les deux transitions : une seule copie.
    expect(r.definition!.objectTypes[0]!.fields.map((f) => f.key)).toEqual(['budget', 'plafond', 'prio']);
  });
});

describe('relance 1 : nature des champs et workflows partagés (M2-G-2, M2-G-5)', () => {
  it('enum sans certaines options du pack : copié, jamais réutilisé (M5)', () => {
    const target = oneType([{ key: 'prio', label: 'Priorité', type: 'enum', options: [{ key: 'basse', label: 'Basse' }] }]);
    const plan = planFields(formElement(sourceKeys(), 'demande').fields, target.objectTypes[0]!, ['dossier']);
    expect(plan.reused).not.toContain('prio');
    expect(plan.map.get('prio')).toBe('prio_2');
    const full = oneType([{ key: 'prio', label: 'Priorité', type: 'enum', options: [{ key: 'haute', label: 'H' }, { key: 'basse', label: 'B' }, { key: 'x', label: 'X' }] }]);
    expect(planFields(formElement(sourceKeys(), 'demande').fields, full.objectTypes[0]!, ['dossier']).reused).toContain('prio');
  });

  it('calculé ou saisi fait partie de la nature : un champ saisi ne remplace pas un champ calculé du pack', () => {
    const el = formElement(source(), 'tache');
    const target = oneType([{ key: 'cout', label: 'Coût', type: 'number' }]);
    const plan = planFields(el.fields, target.objectTypes[0]!, ['dossier']);
    expect(plan.reused).not.toContain('cout');
    expect(plan.added.find((f) => f.key === 'cout_2')!.formula).toBeDefined();
  });

  it('workflow partagé par deux types dont les clés divergeraient : transition non ajoutée (M9)', () => {
    const src = sourceKeys();
    const states = src.workflows[0]!.states.map((s) => ({ ...s }));
    const def = oneType([{ key: 'budget', label: 'Budget (texte)', type: 'text' }], { workflow: 'commun' }, [
      { key: 'commun', label: 'Commun', initial: 'recue', states, transitions: [{ from: '*', to: 'recue' }] },
    ]);
    def.objectTypes.push({ key: 'autre', label: 'Autre', pluralLabel: 'Autres', refPrefix: 'AU', traits: [], fields: [], workflow: 'commun' });
    expect(validateMethodDefinition(def).issues).toEqual([]);
    const el = workflowElement(src, 'instruction');
    const t2 = transitionId(el.workflow.transitions![1]!);
    const r = completeWorkflow(def, 'commun', el, { states: [], transitions: [t2] });
    expect(r.issues).toEqual([]);
    expect(r.notes.join(' ')).toMatch(/n’auraient pas le même nom court dans tous les types/);
    expect(r.definition!.workflows[0]!.transitions).toHaveLength(1);
    // Mêmes clés dans les deux types (aucun conflit) : la transition est ajoutée, les champs apportés aux deux types.
    const clean: MethodDefinition = { ...def, objectTypes: def.objectTypes.map((t) => ({ ...t, fields: [] })) };
    const ok = completeWorkflow(clean, 'commun', el, { states: [], transitions: [t2] });
    expect(ok.issues).toEqual([]);
    expect(ok.definition!.workflows[0]!.transitions).toHaveLength(2);
    expect(ok.definition!.objectTypes.map((t) => t.fields.map((f) => f.key))).toEqual([['budget', 'prio'], ['budget', 'prio']]);
  });
});

describe('relance 1 : règles mineures (M2-G-4, M2-G-6, M2-G-7, M2-G-10)', () => {
  it('`category` : pseudo-champ sauf s’il existe un vrai champ de cette clé (règle du noyau)', () => {
    const cond = { op: 'eq' as const, field: 'category', value: 'done' };
    expect(remapCondition(cond, new Map())).toEqual(cond);
    expect(remapCondition(cond, new Map([['category', 'category_2']]))).toEqual({ ...cond, field: 'category_2' });
    const wf = { ...workflowElement(source(), 'suivi').workflow, transitions: [{ from: '*' as const, to: 'a_faire', conditions: [cond] }] };
    expect(workflowFieldKeys(wf)).toEqual([]);
    expect(workflowFieldKeys(wf, [{ key: 'category', label: 'Catégorie', type: 'text' }])).toEqual(['category']);
  });

  it('l’empreinte couvre toute l’enveloppe : nom, auteur ou clé modifiés sont détectés', () => {
    const pack = buildElementPack(meta, contentFromMethod(source(), { workflows: ['suivi'], forms: [] }, []), checksumOf);
    for (const change of [{ name: 'Autre nom' }, { author: 'Quelqu’un' }, { key: 'autre_cle' }, { createdAt: '2020-01-01T00:00:00.000Z' }]) {
      expect(() => parseElementPack(JSON.stringify({ ...pack, ...change }), checksumOf)).toThrow(/code de contrôle invalide/);
    }
  });

  it('imbrication excessive : refus « pack trop imbriqué », sans plantage', () => {
    let cond = '{"op":"filled","field":"responsable"}';
    for (let i = 0; i < 20000; i++) cond = `{"op":"not","condition":${cond}}`;
    const pack = buildElementPack(meta, contentFromMethod(source(), { workflows: ['suivi'], forms: [] }, []), checksumOf);
    const text = JSON.stringify(pack).replace('{"op":"filled","field":"responsable"}', cond);
    expect(() => parseElementPack(text, checksumOf)).toThrow(/trop imbriqué|mal formé/);
  });

  it('une portée par types (typeKeys) forgée dans un pack est refusée à la lecture', () => {
    const content = contentFromMethod(source(), { workflows: ['suivi'], forms: [] }, []);
    content.workflows[0]!.workflow.transitions![0] = { ...content.workflows[0]!.workflow.transitions![0]!, typeKeys: ['element'] };
    const pack = buildElementPack(meta, content, checksumOf);
    expect(() => parseElementPack(JSON.stringify(pack), checksumOf)).toThrow(/éléments incohérents/);
  });
});

/* ------------------------------------------------------------------------------------------------------------------
 * Relance 2 (revue de la relance 1 : R1-G-1 à R1-G-5).
 * ------------------------------------------------------------------------------------------------------------------ */

const typeWith = (fields: MethodDefinition['objectTypes'][number]['fields']): MethodDefinition['objectTypes'][number] => ({
  key: 'cible',
  label: 'Cible',
  pluralLabel: 'Cibles',
  refPrefix: 'C',
  traits: [],
  fields,
});

describe('relance 2 : un champ cible repris une seule fois par plan (R1-G-1)', () => {
  const pack: MethodDefinition['objectTypes'][number]['fields'] = [
    { key: 'cout', label: 'Coût', type: 'number' },
    { key: 'cout_2', label: 'Cout plafond', type: 'number' },
  ];

  it('deux insertions successives : chaque champ du pack retrouve SA copie, jamais la même', () => {
    const first = planFields(pack, typeWith([{ key: 'cout', label: 'Coût (texte)', type: 'text' }]), ['cible']);
    expect([...first.map.entries()]).toEqual([['cout', 'cout_2'], ['cout_2', 'cout_2_2']]);
    const after = typeWith([{ key: 'cout', label: 'Coût (texte)', type: 'text' }, ...first.added]);
    const second = planFields(pack, after, ['cible']);
    expect(second.added).toEqual([]);
    expect([...second.map.entries()]).toEqual([['cout', 'cout_2'], ['cout_2', 'cout_2_2']]);
    expect(new Set(second.map.values()).size).toBe(2);
  });

  it('une condition `lte a, otherField a_2` garde deux champs distincts après remappage', () => {
    const fields = [
      { key: 'a', label: 'Montant', type: 'number' as const },
      { key: 'a_2', label: 'Plafond', type: 'number' as const },
    ];
    const target = typeWith([
      { key: 'a', label: 'Montant (texte)', type: 'text' },
      { key: 'a_2', label: 'Montant', type: 'number' },
    ]);
    const plan = planFields(fields, target, ['cible']);
    const cond = remapCondition({ op: 'lte', field: 'a', otherField: 'a_2' }, plan.map);
    expect('otherField' in cond && cond.field !== cond.otherField).toBe(true);
    expect(plan.map.get('a')).toBe('a_2'); // copie précédente de même libellé
    expect(plan.map.get('a_2')).toBe('a_2_2'); // « a_2 » déjà pris dans ce plan : copie
  });

  it('préférence : même clé et même libellé avant une copie suffixée', () => {
    const target = typeWith([
      { key: 'cout_2', label: 'Coût', type: 'number' },
      { key: 'cout', label: 'Coût', type: 'number' },
    ]);
    expect(planFields([pack[0]!], target, ['cible']).map.get('cout')).toBe('cout');
  });
});

describe('relance 2 : compléter un workflow, accord sur le plan définitif (R1-G-2)', () => {
  it('une transition refusée qui change les suffixes n’en fait pas tester un champ sans rapport à une autre', () => {
    const states = [
      { key: 'a', label: 'A', category: 'todo' as const },
      { key: 'b', label: 'B', category: 'active' as const },
      { key: 'c', label: 'C', category: 'done' as const },
    ];
    const def: MethodDefinition = {
      ...structuredClone(blankMethod),
      key: 'user.partage',
      views: [],
      phases: [],
      workflows: [{ key: 'w', label: 'W', initial: 'a', states, transitions: [{ from: '*', to: 'a' }] }],
      objectTypes: [
        { key: 'ta', label: 'TA', pluralLabel: 'TA', refPrefix: 'TA', traits: [], workflow: 'w', fields: [{ key: 'x', label: 'X texte', type: 'text' }, { key: 'h', label: 'H texte', type: 'text' }] },
        { key: 'tb', label: 'TB', pluralLabel: 'TB', refPrefix: 'TB', traits: [], workflow: 'w', fields: [{ key: 'x_2', label: 'Commentaire', type: 'text' }] },
      ],
    };
    expect(validateMethodDefinition(def).issues).toEqual([]);
    const el = {
      workflow: {
        key: 'w',
        label: 'W',
        initial: 'a',
        states,
        transitions: [
          { from: ['a'], to: 'b', conditions: [{ op: 'gte' as const, field: 'calc', value: 0 }, { op: 'filled' as const, field: 'h' }] },
          { from: ['b'], to: 'c', conditions: [{ op: 'gte' as const, field: 'x_2', value: 10 }] },
        ],
      },
      fields: [
        { key: 'x', label: 'X', type: 'number' as const },
        { key: 'x_2', label: 'Seuil', type: 'number' as const },
        { key: 'h', label: 'H', type: 'number' as const },
        { key: 'calc', label: 'Calc', type: 'number' as const, formula: { op: 'add' as const, args: [{ field: 'x' }, { value: 1 }] } },
      ],
    };
    const ids = compareWorkflow(def.workflows[0]!, el).missingTransitions.map((t) => t.id);
    const r = completeWorkflow(def, 'w', el, { states: [], transitions: ids });
    expect(r.issues).toEqual([]);
    const added = r.definition!.workflows[0]!.transitions!.slice(1);
    // Invariant : chaque champ testé par une transition ajoutée est, dans chaque type, une copie du champ du pack.
    for (const t of added) {
      for (const c of t.conditions ?? []) {
        for (const type of r.definition!.objectTypes) {
          const f = type.fields.find((x) => x.key === (c as { field: string }).field);
          expect(f?.label).not.toBe('Commentaire');
        }
      }
    }
    // Ici : les deux transitions sont refusées (la seconde lors de la revérification du plan définitif).
    expect(added).toEqual([]);
    expect(r.notes.filter((n) => n.includes('n’auraient pas le même nom court'))).toHaveLength(2);
    expect(r.definition!.objectTypes.map((t) => t.fields.length)).toEqual([2, 1]); // aucune copie inutile
  });
});

describe('relance 2 : clés gardées telles quelles, pseudo-champ category (R1-G-3, R1-G-4)', () => {
  it('clés longues, avec `__` ou `_` final : gardées telles quelles puis retrouvées', () => {
    const keys = ['montant_hors_taxes_pour_la_periode_de_reference_x', 'a__b', 'budget_'];
    const fields = keys.map((key) => ({ key, label: key, type: 'number' as const }));
    const first = planFields(fields, typeWith([]), ['cible']);
    expect(first.added.map((f) => f.key)).toEqual(keys);
    expect(planFields(fields, typeWith(first.added), ['cible']).added).toEqual([]);
    // Clé réservée du noyau : suffixée.
    expect(planFields([{ key: 'state', label: 'État', type: 'text' }], typeWith([]), ['cible']).added[0]!.key).toBe('state_2');
  });

  it('pseudo-champ `category` du pack face à un vrai champ `category` : transition refusée (compléter), note (nouveau)', () => {
    const states = [
      { key: 'a', label: 'A', category: 'todo' as const },
      { key: 'b', label: 'B', category: 'done' as const },
    ];
    const el = { workflow: { key: 'w', label: 'W', initial: 'a', states, transitions: [{ from: ['a'], to: 'b', conditions: [{ op: 'eq' as const, field: 'category', value: 'todo' }] }] }, fields: [] };
    const def: MethodDefinition = {
      ...structuredClone(blankMethod),
      key: 'user.cat',
      views: [],
      phases: [],
      workflows: [{ key: 'w', label: 'W', initial: 'a', states, transitions: [{ from: ['b'], to: 'a' }] }],
      objectTypes: [{ ...typeWith([{ key: 'category', label: 'Catégorie', type: 'text' }]), workflow: 'w' }],
    };
    const r = completeWorkflow(def, 'w', el, { states: [], transitions: [transitionId(el.workflow.transitions[0]!)] });
    expect(r.definition!.workflows[0]!.transitions).toHaveLength(1);
    expect(r.notes.join(' ')).toMatch(/champ « category » qui changerait son sens/);
    const fresh: MethodDefinition = { ...def, workflows: [], objectTypes: [typeWith([{ key: 'category', label: 'Catégorie', type: 'text' }])] };
    const n = insertWorkflow(fresh, el, { label: 'W', typeKey: 'cible' });
    expect(n.notes.join(' ')).toMatch(/Attention : des conditions testent la catégorie du statut/);
  });
});

describe('relance 2 : empreinte de l’enveloppe (R1-G-5)', () => {
  it('chaque champ de l’enveloppe est couvert ; l’ancienne empreinte (contenu seul) est refusée', () => {
    const pack = buildElementPack(meta, contentFromMethod(source(), { workflows: ['suivi'], forms: [] }, []), checksumOf);
    const changes: Record<string, unknown>[] = [
      { key: 'autre' },
      { version: '9.9.9' },
      { name: 'Autre' },
      { description: 'Autre' },
      { author: 'Autre' },
      { createdAt: '2020-01-01T00:00:00.000Z' },
      { software: { name: 'Project OS', version: '9.9.9' } },
    ];
    for (const change of changes) expect(() => parseElementPack(JSON.stringify({ ...pack, ...change }), checksumOf), JSON.stringify(change)).toThrow(/code de contrôle invalide/);
    const legacy = { ...pack, checksum: checksumOf(pack.content) };
    expect(() => parseElementPack(JSON.stringify(legacy), checksumOf)).toThrow(/code de contrôle invalide/);
  });
});

/* ------------------------------------------------------------------------------------------------------------------
 * Relance 3 (revue de la relance 2 : R2-G-1 à R2-G-4). Détectent aussi MR4, MR5, MR6, MR9 et MR14.
 * ------------------------------------------------------------------------------------------------------------------ */

describe('relance 3 : un champ écarté n’est jamais cité (R2-G-1)', () => {
  const livrable = { key: 'livrable', label: 'Livrable lié', type: 'reference' as const, refType: 'livrable' };

  it('E9a — nouveau workflow : la transition qui cite un champ « référence » écarté n’est pas ajoutée', () => {
    const states = [
      { key: 'a', label: 'A', category: 'todo' as const },
      { key: 'b', label: 'B', category: 'done' as const },
    ];
    const el = {
      workflow: { key: 'w', label: 'W', initial: 'a', states, transitions: [{ from: ['a'], to: 'b', conditions: [{ op: 'filled' as const, field: 'livrable' }] }, { from: ['b'], to: 'a' }] },
      fields: [livrable],
    };
    const def: MethodDefinition = { ...structuredClone(blankMethod), key: 'user.e9', views: [], phases: [], workflows: [], objectTypes: [typeWith([{ key: 'livrable', label: 'Livrable (texte libre)', type: 'text' }])] };
    const r = insertWorkflow(def, el, { label: 'W', typeKey: 'cible' });
    expect(r.issues).toEqual([]);
    const tr = r.definition!.workflows[0]!.transitions!;
    expect(tr).toEqual([{ from: ['b'], to: 'a' }]);
    expect(r.notes.join(' ')).toMatch(/Transition A → B non ajoutée : elle cite un champ non inséré \(livrable\)/);
  });

  it('E9c — formulaire : la copie calculée qui cite un champ écarté n’est pas insérée (ni ce qui en dépend)', () => {
    const el = {
      key: 'f',
      label: 'F',
      fields: [
        livrable,
        { key: 'a_un_livrable', label: 'A un livrable', type: 'number' as const, formula: { op: 'if' as const, condition: { op: 'filled' as const, field: 'livrable' }, then: { value: 1 }, else: { value: 0 } } },
        { key: 'double', label: 'Double', type: 'number' as const, formula: { op: 'mul' as const, args: [{ field: 'a_un_livrable' }, { value: 2 }] } },
        { key: 'note', label: 'Note', type: 'text' as const },
      ],
      form: { sections: [{ key: 's', label: 'S', fields: ['livrable', 'a_un_livrable', 'double', 'note'] }] },
    };
    const def: MethodDefinition = { ...structuredClone(blankMethod), key: 'user.e9c', views: [], phases: [], workflows: [], objectTypes: [typeWith([{ key: 'livrable', label: 'Livrable (texte libre)', type: 'text' }])] };
    const r = insertForm(def, el, 'cible');
    expect(r.issues).toEqual([]);
    const keys = r.definition!.objectTypes[0]!.fields.map((f) => f.key);
    expect(keys).toEqual(['livrable', 'note']);
    const notes = r.notes.join(' ');
    expect(notes).toMatch(/Champ « A un livrable » non inséré : sa formule cite un champ non inséré \(livrable\)/);
    expect(notes).toMatch(/Champ « Double » non inséré : sa formule cite un champ non inséré \(a_un_livrable\)/);
  });
});

describe('relance 3 : mêmes libellés et vrai champ `category` (R2-G-2, R2-G-3)', () => {
  it('deux champs du pack de même libellé : note à la reprise', () => {
    const fields = [
      { key: 'a', label: 'A', type: 'number' as const },
      { key: 'a_2', label: 'A', type: 'number' as const },
    ];
    const el = { key: 'f', label: 'F', fields, form: { sections: [{ key: 's', label: 'S', fields: ['a', 'a_2'] }] } };
    const def: MethodDefinition = { ...structuredClone(blankMethod), key: 'user.lib', views: [], phases: [], workflows: [], objectTypes: [typeWith([])] };
    expect(insertForm(def, el, 'cible').notes.join(' ')).toMatch(/plusieurs champs de l’ensemble s’appellent « A »/);
  });

  it('un vrai champ `category` du pack est copié en `category_2` dans un type qui n’en a pas', () => {
    const plan = planFields([{ key: 'category', label: 'Catégorie', type: 'text' }], typeWith([]), ['cible']);
    expect(plan.added.map((f) => f.key)).toEqual(['category_2']);
    expect(remapCondition({ op: 'eq', field: 'category', value: 'x' }, plan.map)).toEqual({ op: 'eq', field: 'category_2', value: 'x' });
    // Type qui a déjà un vrai champ `category` de même nature : réutilisé.
    const same = planFields([{ key: 'category', label: 'Catégorie', type: 'text' }], typeWith([{ key: 'category', label: 'Catégorie', type: 'text' }]), ['cible']);
    expect(same.reused).toEqual(['category']);
  });
});

describe('relance 3 : règles de reprise et plan appliqué (R2-G-4 : MR4, MR5, MR6, MR9, MR14)', () => {
  it('MR4 — une copie suffixée n’est reprise que si son libellé est le même', () => {
    const plan = planFields([{ key: 'x', label: 'X', type: 'number' }], typeWith([{ key: 'x', label: 'X texte', type: 'text' }, { key: 'x_2', label: 'Commentaire', type: 'number' }]), ['cible']);
    expect(plan.map.get('x')).toBe('x_3');
  });

  it('MR5 — la préférence s’applique à tous les champs à la fois (pas champ par champ)', () => {
    const pack = [
      { key: 'k_2', label: 'Autre', type: 'number' as const },
      { key: 'k', label: 'Seuil', type: 'number' as const },
    ];
    const plan = planFields(pack, typeWith([{ key: 'k_2', label: 'Seuil', type: 'number' }]), ['cible']);
    expect(plan.map.get('k')).toBe('k_2'); // copie de même libellé (rang 2), préférée à la même clé seule (rang 3)
    expect(plan.map.get('k_2')).toBe('k_2_2');
  });

  it('MR6 — le suffixe d’une copie est ancré au début de la clé', () => {
    const plan = planFields([{ key: 'k', label: 'K', type: 'number' }], typeWith([{ key: 'ak_2', label: 'K', type: 'number' }]), ['cible']);
    expect(plan.map.get('k')).toBe('k');
  });

  it('MR9 — le plan appliqué est celui vérifié après les retraits', () => {
    const states = [
      { key: 'a', label: 'A', category: 'todo' as const },
      { key: 'b', label: 'B', category: 'active' as const },
      { key: 'c', label: 'C', category: 'done' as const },
    ];
    const def: MethodDefinition = {
      ...structuredClone(blankMethod),
      key: 'user.mr9',
      views: [],
      phases: [],
      workflows: [{ key: 'w', label: 'W', initial: 'a', states, transitions: [{ from: '*', to: 'a' }] }],
      objectTypes: [
        { key: 'ta', label: 'TA', pluralLabel: 'TA', refPrefix: 'TA', traits: [], workflow: 'w', fields: [{ key: 'z', label: 'Z texte', type: 'text' }] },
        { key: 'tb', label: 'TB', pluralLabel: 'TB', refPrefix: 'TB', traits: [], workflow: 'w', fields: [] },
      ],
    };
    const el = {
      workflow: {
        key: 'w',
        label: 'W',
        initial: 'a',
        states,
        transitions: [
          { from: ['a'], to: 'b', conditions: [{ op: 'filled' as const, field: 'z' }] },
          { from: ['b'], to: 'c', conditions: [{ op: 'gte' as const, field: 'z_2', value: 1 }] },
        ],
      },
      fields: [
        { key: 'z', label: 'Z', type: 'number' as const },
        { key: 'z_2', label: 'Q', type: 'number' as const },
      ],
    };
    const ids = compareWorkflow(def.workflows[0]!, el).missingTransitions.map((t) => t.id);
    const r = completeWorkflow(def, 'w', el, { states: [], transitions: ids });
    expect(r.issues).toEqual([]);
    const added = r.definition!.workflows[0]!.transitions!.slice(1);
    expect(added).toEqual([{ from: ['b'], to: 'c', conditions: [{ op: 'gte', field: 'z_2', value: 1 }] }]);
    // Chaque type reçoit « Q » sous z_2 et rien d'autre (aucune copie de « Z », issue du premier plan).
    expect(r.definition!.objectTypes.map((t) => t.fields.map((f) => `${f.key}:${f.label}`))).toEqual([['z:Z texte', 'z_2:Q'], ['z_2:Q']]);
  });

  it('MR14 — pseudo-champ `category` imbriqué (dans « non ») : transition refusée aussi', () => {
    const states = [
      { key: 'a', label: 'A', category: 'todo' as const },
      { key: 'b', label: 'B', category: 'done' as const },
    ];
    const el = { workflow: { key: 'w', label: 'W', initial: 'a', states, transitions: [{ from: ['a'], to: 'b', conditions: [{ op: 'not' as const, condition: { op: 'eq' as const, field: 'category', value: 'done' } }] }] }, fields: [] };
    const def: MethodDefinition = {
      ...structuredClone(blankMethod),
      key: 'user.mr14',
      views: [],
      phases: [],
      workflows: [{ key: 'w', label: 'W', initial: 'a', states, transitions: [{ from: ['b'], to: 'a' }] }],
      objectTypes: [{ ...typeWith([{ key: 'category', label: 'Catégorie', type: 'text' }]), workflow: 'w' }],
    };
    const r = completeWorkflow(def, 'w', el, { states: [], transitions: [transitionId(el.workflow.transitions[0]!)] });
    expect(r.definition!.workflows[0]!.transitions).toHaveLength(1);
  });
});

/* ------------------------------------------------------------------------------------------------------------------
 * Relance 4 (revue de levée de la relance 3 : LG3-1 à LG3-4, LG3-7). Détectent aussi MG4 et MG9.
 * ------------------------------------------------------------------------------------------------------------------ */

describe('relance 4 : champs écartés, ordre des retraits, copies orphelines', () => {
  const states = [
    { key: 'a', label: 'A', category: 'todo' as const },
    { key: 'b', label: 'B', category: 'active' as const },
    { key: 'c', label: 'C', category: 'done' as const },
  ];
  const livrable = { key: 'livrable', label: 'Livrable lié', type: 'reference' as const, refType: 'livrable' };
  const calc = { key: 'calc', label: 'Calcul', type: 'number' as const, formula: { op: 'if' as const, condition: { op: 'filled' as const, field: 'livrable' }, then: { value: 1 }, else: { value: 0 } } };
  const blank = (fields: MethodDefinition['objectTypes'][number]['fields']): MethodDefinition => ({
    ...structuredClone(blankMethod),
    key: 'user.r4',
    views: [],
    phases: [],
    workflows: [],
    objectTypes: [typeWith(fields)],
  });

  it('LG3-1 (MG4, MG9) — nouveau workflow : transitions citant une copie calculée écartée ou une citation imbriquée non ajoutées', () => {
    const el = {
      workflow: {
        key: 'w',
        label: 'W',
        initial: 'a',
        states,
        transitions: [
          { from: ['a'], to: 'b', conditions: [{ op: 'gte' as const, field: 'calc', value: 1 }] },
          { from: ['b'], to: 'c', conditions: [{ op: 'not' as const, condition: { op: 'any' as const, conditions: [{ op: 'filled' as const, field: 'livrable' }, { op: 'filled' as const, field: 'note' }] } }] },
          { from: ['c'], to: 'a', conditions: [{ op: 'filled' as const, field: 'note' }] },
        ],
      },
      fields: [livrable, calc, { key: 'note', label: 'Note', type: 'text' as const }],
    };
    const def = blank([
      { key: 'livrable', label: 'Livrable (texte)', type: 'text' },
      { key: 'calc', label: 'Calcul saisi', type: 'number' },
    ]);
    const r = insertWorkflow(def, el, { label: 'W', typeKey: 'cible' });
    expect(r.issues).toEqual([]);
    const tr = r.definition!.workflows[0]!.transitions!;
    expect(tr).toEqual([{ from: ['c'], to: 'a', conditions: [{ op: 'filled', field: 'note' }] }]);
    const notes = r.notes.join('\n');
    expect(notes).toMatch(/Transition A → B non ajoutée : elle cite un champ non inséré \(calc\)/);
    expect(notes).toMatch(/Transition B → C non ajoutée : elle cite un champ non inséré \(livrable\)/);
  });

  it('LG3-3 — nouveau workflow : aucune copie de champ que plus aucune transition ne cite (E11a)', () => {
    const el = {
      workflow: { key: 'w', label: 'W', initial: 'a', states, transitions: [{ from: ['a'], to: 'b', conditions: [{ op: 'filled' as const, field: 'livrable' }, { op: 'filled' as const, field: 'note' }] }, { from: ['b'], to: 'c' }] },
      fields: [livrable, { key: 'note', label: 'Note', type: 'text' as const }],
    };
    const r = insertWorkflow(blank([]), el, { label: 'W', typeKey: 'cible' });
    expect(r.issues).toEqual([]);
    expect(r.definition!.objectTypes[0]!.fields).toEqual([]);
    expect(r.notes.join(' ')).not.toMatch(/Champs ajoutés/);
    // L'écart du premier plan reste expliqué (revue LG4-2, mutation MG20).
    expect(r.notes.join(' ')).toMatch(/Champ « Livrable lié » non inséré : le type référencé « livrable » n’existe pas/);
  });

  it('LG3-3, LG3-4 — formulaire : entrée d’une copie écartée non ajoutée (E11b) ; section vide expliquée', () => {
    const el = {
      key: 'f',
      label: 'F',
      fields: [
        livrable,
        { key: 'n', label: 'N', type: 'number' as const },
        { key: 'calc2', label: 'Calcul 2', type: 'number' as const, formula: { op: 'if' as const, condition: { op: 'filled' as const, field: 'livrable' }, then: { field: 'n' }, else: { value: 0 } } },
      ],
      form: { sections: [{ key: 'liens', label: 'Liens', fields: ['livrable', 'calc2'] }] },
    };
    const r = insertForm(blank([]), el, 'cible');
    expect(r.issues).toEqual([]);
    expect(r.definition!.objectTypes[0]!.fields).toEqual([]);
    expect(r.notes).toContain('Section « Liens » non créée : ses champs ne sont pas insérés.');
  });

  it('LG3-2 — le résultat ne dépend plus de l’ordre des transitions (réessai des retraits)', () => {
    const def: MethodDefinition = {
      ...structuredClone(blankMethod),
      key: 'user.ordre',
      views: [],
      phases: [],
      workflows: [{ key: 'w', label: 'W', initial: 'a', states, transitions: [{ from: '*', to: 'a' }] }],
      objectTypes: [
        { key: 'ta', label: 'TA', pluralLabel: 'TA', refPrefix: 'TA', traits: [], workflow: 'w', fields: [{ key: 'z', label: 'Z texte', type: 'text' }] },
        { key: 'tb', label: 'TB', pluralLabel: 'TB', refPrefix: 'TB', traits: [], workflow: 'w', fields: [] },
      ],
    };
    const t1 = { from: ['a'], to: 'b', conditions: [{ op: 'filled' as const, field: 'z' }] };
    const t2 = { from: ['b'], to: 'c', conditions: [{ op: 'gte' as const, field: 'z_2', value: 1 }] };
    const fields = [
      { key: 'z', label: 'Z', type: 'number' as const },
      { key: 'z_2', label: 'Q', type: 'number' as const },
    ];
    for (const order of [[t1, t2], [t2, t1]]) {
      const el = { workflow: { key: 'w', label: 'W', initial: 'a', states, transitions: order }, fields };
      const ids = compareWorkflow(def.workflows[0]!, el).missingTransitions.map((t) => t.id);
      const r = completeWorkflow(def, 'w', el, { states: [], transitions: ids });
      expect(r.issues).toEqual([]);
      expect(r.definition!.workflows[0]!.transitions!.slice(1)).toEqual([{ from: ['b'], to: 'c', conditions: [{ op: 'gte', field: 'z_2', value: 1 }] }]);
    }
  });

  it('LG3-7 — toutes les transitions choisies refusées : « Aucun ajout fait »', () => {
    const el = { workflow: { key: 'w', label: 'W', initial: 'a', states, transitions: [{ from: ['a'], to: 'b', conditions: [{ op: 'filled' as const, field: 'x' }] }] }, fields: [{ key: 'x', label: 'X', type: 'number' as const }] };
    const def: MethodDefinition = { ...structuredClone(blankMethod), key: 'user.vide', views: [], phases: [], objectTypes: [], workflows: [{ key: 'w', label: 'W', initial: 'a', states, transitions: [{ from: '*', to: 'a' }] }] };
    const r = completeWorkflow(def, 'w', el, { states: [], transitions: [transitionId(el.workflow.transitions[0]!)] });
    expect(r.notes).toContain('Aucun ajout fait : les statuts sont inchangés.');
  });
});

/* ------------------------------------------------------------------------------------------------------------------
 * Relance 5 (revue de levée de la relance 4 : LG4-1, LG4-2, LG4-4).
 * ------------------------------------------------------------------------------------------------------------------ */

describe('relance 5 : messages exacts', () => {
  const livrable = { key: 'livrable', label: 'Livrable lié', type: 'reference' as const, refType: 'livrable' };
  const cible = (fields: MethodDefinition['objectTypes'][number]['fields']): MethodDefinition => ({
    ...structuredClone(blankMethod),
    key: 'user.r5',
    views: [],
    phases: [],
    workflows: [],
    objectTypes: [typeWith(fields)],
  });

  it('LG4-1 — section mixte (champ écarté + champ déjà placé) : « déjà placés ou ne sont pas insérés »', () => {
    const el = {
      key: 'f',
      label: 'F',
      fields: [livrable, { key: 'n', label: 'N', type: 'number' as const }],
      form: { sections: [{ key: 'liens', label: 'Liens', fields: ['livrable', 'n'] }] },
    };
    const r = insertForm(cible([{ key: 'n', label: 'N', type: 'number' }]), el, 'cible');
    expect(r.issues).toEqual([]);
    expect(r.notes).toContain('Section « Liens » non créée : ses champs sont déjà placés ou ne sont pas insérés.');
    expect(r.notes).not.toContain('Section « Liens » non créée : tous ses champs sont déjà placés.');
  });

  it('LG4-4 — champ du pack ni placé ni nécessaire : ignoré, avec une note', () => {
    const el = {
      key: 'f',
      label: 'F',
      fields: [
        { key: 'a', label: 'A', type: 'number' as const },
        { key: 'libre', label: 'Libre', type: 'text' as const },
      ],
      form: { sections: [{ key: 's', label: 'S', fields: ['a'] }] },
    };
    const r = insertForm(cible([]), el, 'cible');
    expect(r.definition!.objectTypes[0]!.fields.map((f) => f.key)).toEqual(['a']);
    expect(r.notes).toContain('Champ « Libre » de l’ensemble non placé dans une section : ignoré.');
  });

  it('LG5-1 (MG25, MG26) — entrée non placée d’une formule placée : ajoutée sans « ignoré » ; champ écarté non placé : note de l’écart seule', () => {
    const el = {
      key: 'f',
      label: 'F',
      fields: [
        { key: 'entree', label: 'Entrée', type: 'number' as const },
        { key: 'total', label: 'Total', type: 'number' as const, formula: { op: 'mul' as const, args: [{ field: 'entree' }, { value: 2 }] } },
        livrable,
      ],
      form: { sections: [{ key: 's', label: 'S', fields: ['total'] }] },
    };
    const r = insertForm(cible([]), el, 'cible');
    expect(r.issues).toEqual([]);
    expect(r.definition!.objectTypes[0]!.fields.map((f) => f.key)).toEqual(['entree', 'total']);
    expect(r.notes.filter((n) => n.includes('ignoré'))).toEqual([]);
    expect(r.notes.join(' ')).toMatch(/Champ « Livrable lié » non inséré/);
  });

  it('LG5-2 — nouveau workflow : champ du pack cité par aucune transition gardée ignoré, avec une note', () => {
    const states = [
      { key: 'a', label: 'A', category: 'todo' as const },
      { key: 'b', label: 'B', category: 'done' as const },
    ];
    const el = {
      workflow: { key: 'w', label: 'W', initial: 'a', states, transitions: [{ from: ['a'], to: 'b', conditions: [{ op: 'filled' as const, field: 'note' }] }] },
      fields: [{ key: 'note', label: 'Note', type: 'text' as const }, { key: 'libre', label: 'Libre', type: 'text' as const }, livrable],
    };
    const r = insertWorkflow(cible([]), el, { label: 'W', typeKey: 'cible' });
    expect(r.issues).toEqual([]);
    expect(r.definition!.objectTypes[0]!.fields.map((f) => f.key)).toEqual(['note']);
    expect(r.notes).toContain('Champ « Libre » de l’ensemble cité par aucune transition gardée : ignoré.');
    expect(r.notes.filter((n) => n.includes('Livrable lié') && n.includes('ignoré'))).toEqual([]);
  });

  it('LG6-1 (MG29, MG30) — workflow : entrée d’une formule citée ajoutée sans « ignoré » ; champ cité seulement par une transition retirée : « ignoré »', () => {
    const states = [
      { key: 'a', label: 'A', category: 'todo' as const },
      { key: 'b', label: 'B', category: 'active' as const },
      { key: 'c', label: 'C', category: 'done' as const },
    ];
    const el = {
      workflow: {
        key: 'w',
        label: 'W',
        initial: 'a',
        states,
        transitions: [
          { from: ['a'], to: 'b', conditions: [{ op: 'gte' as const, field: 'total', value: 1 }] },
          { from: ['b'], to: 'c', conditions: [{ op: 'filled' as const, field: 'livrable' }, { op: 'filled' as const, field: 'commentaire' }] },
        ],
      },
      fields: [
        { key: 'entree', label: 'Entrée', type: 'number' as const },
        { key: 'total', label: 'Total', type: 'number' as const, formula: { op: 'mul' as const, args: [{ field: 'entree' }, { value: 2 }] } },
        { key: 'commentaire', label: 'Commentaire', type: 'text' as const },
        livrable,
      ],
    };
    const r = insertWorkflow(cible([]), el, { label: 'W', typeKey: 'cible' });
    expect(r.issues).toEqual([]);
    expect(r.definition!.objectTypes[0]!.fields.map((f) => f.key)).toEqual(['entree', 'total']);
    const ignored = r.notes.filter((n) => n.includes('ignoré'));
    // MG29 : l'entrée « Entrée » de la formule citée est ajoutée, donc jamais dite ignorée.
    expect(ignored.some((n) => n.includes('Entrée'))).toBe(false);
    // MG30 : « Commentaire », cité seulement par la transition retirée, est dit ignoré (l'omission n'est pas silencieuse).
    expect(ignored).toEqual(['Champ « Commentaire » de l’ensemble cité par aucune transition gardée : ignoré.']);
  });
});

