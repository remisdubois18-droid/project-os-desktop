/**
 * Méthode de test du chantier Documents : la méthode simple, plus un type « Note » de trait `document`
 * dont le workflow (Brouillon → À valider → Validée) est le statut documentaire. Exemple générique.
 */
import type { MethodDefinition } from '../../../src/core/contracts/method';
// Base figée (la version courante de la méthode simple évolue : risques, budget…).
import { simpleMethod_1_3_0 as simpleMethod } from '../../../src/core/methods/builtin/simple-1.3.0';

export const NOTE_METHOD_KEY = 'test.documents';

export function noteMethod(version = '1.0.0'): MethodDefinition {
  const def = structuredClone(simpleMethod) as MethodDefinition;
  def.key = NOTE_METHOD_KEY;
  def.version = version;
  def.name = 'Méthode de test documentaire';
  def.workflows.push({
    key: 'note',
    label: 'Statut documentaire',
    initial: 'brouillon',
    states: [
      { key: 'brouillon', label: 'Brouillon', category: 'todo' },
      { key: 'a_valider', label: 'À valider', category: 'active' },
      { key: 'validee', label: 'Validée', category: 'done' },
    ],
    transitions: [
      { from: ['brouillon'], to: 'a_valider', label: 'Soumettre à validation' },
      { from: ['a_valider'], to: 'validee', label: 'Valider' },
      { from: ['a_valider', 'validee'], to: 'brouillon', label: 'Repasser en brouillon' },
    ],
  });
  def.objectTypes.push({
    key: 'note',
    label: 'Note',
    pluralLabel: 'Notes',
    refPrefix: 'N',
    traits: ['document'],
    workflow: 'note',
    fields: [{ key: 'redacteur', label: 'Rédacteur', type: 'person' }],
    roles: { assignee: 'redacteur' },
  });
  return def;
}

/**
 * Version suivante : le champ projet « Objectif » change de clé (renommé), « Responsable du projet » est supprimé,
 * le champ « Échéance » des actions est renommé.
 */
export function noteMethodRenamed(version = '1.1.0'): MethodDefinition {
  const def = noteMethod(version);
  def.projectFields = def.projectFields
    .filter((f) => f.key !== 'responsable')
    .map((f) => (f.key === 'objectif' ? { ...f, key: 'objectif_projet' } : f));
  const action = def.objectTypes.find((t) => t.key === 'action')!;
  action.fields = action.fields.map((f) => (f.key === 'echeance' ? { ...f, key: 'date_limite' } : f));
  action.roles = { ...action.roles, due: 'date_limite' };
  action.rules = [];
  action.fields = action.fields.map((f) => (f.key === 'duree' ? { ...f, formula: { op: 'add', args: [{ op: 'days_between', from: { field: 'debut' }, to: { field: 'date_limite' } }, { value: 1 }] } } : f));
  def.views = def.views.map((v) => ({ ...v, columns: v.columns?.map((c) => (c === 'echeance' ? 'date_limite' : c)) }));
  return def;
}

/** Correspondances complètes du modèle de test (`docx-builder.noteBody`). */
export const NOTE_BINDINGS = [
  { slot: 'projet', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
  { slot: 'objectif', kind: 'scalar', source: 'project.fields.objectif', label: 'Projet — Objectif' },
  { slot: 'responsable', kind: 'scalar', source: 'project.fields.responsable', label: 'Projet — Responsable du projet' },
  { slot: 'redacteur', kind: 'scalar', source: 'doc.fields.redacteur', label: 'Note — Rédacteur' },
  { slot: 'statut', kind: 'scalar', source: 'doc.state', label: 'Note — Statut' },
  { slot: 'reference', kind: 'scalar', source: 'doc.ref', label: 'Note — Référence' },
  { slot: 'date', kind: 'scalar', source: 'generation.date', label: 'Date de génération' },
  {
    slot: 'actions',
    kind: 'list',
    typeKey: 'action',
    label: 'Actions',
    filter: 'open',
    columns: [
      { column: 'ref', source: 'ref', label: 'Référence' },
      { column: 'titre', source: 'title', label: 'Titre' },
      { column: 'echeance', source: 'fields.echeance', label: 'Échéance' },
    ],
  },
] as const;
