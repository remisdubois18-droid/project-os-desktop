/**
 * Grilles de déploiement ajoutées à une méthode (D-779) : l'exemple recommandé, une grille au choix (migration, inventaire…), et ses étapes.
 * Fonctions pures : la définition reçue n'est jamais changée, aucun élément de même clé n'est remplacé. Des exemples à valider par une
 * personne : aucune règle propre à une organisation.
 */
import type { FieldDef, MethodDefinition, ObjectTypeDef, TransitionDef, WorkflowDef } from '../contracts/method';
import { decidedByPeople } from '../domain/flows';
import { findType, findWorkflow } from '../domain/method-model';
import { move, uniqueFieldKey, uniqueKey, uniqueRefPrefix } from '../studio/editing';
import { endAfterStart } from '../studio/example-type';
import { setModuleBlock } from '../studio/module-blocks';
import { equipmentTypesOf, isEquipmentField } from './equipment';
import { ROLLOUT_MODULE_ID, resolveRolloutConfig, STEPS_MAX, validateRolloutConfig, type RolloutConfig, type RolloutGrid, type RolloutStep } from './config';

const WORKFLOW_KEY = 'cycle_deploiement';
const WAVE_WORKFLOW_KEY = 'cycle_vague';
const WAVE_KEY = 'vague_deploiement';
const REASON_KEY = 'raison_blocage';

const equipmentLink = (refType: string): FieldDef => ({ key: 'materiel_deploye', label: 'Matériel', type: 'references', refType, description: 'Le matériel reçu qui concerne cette ligne.' });

export interface GridSpec {
  /** Type existant à suivre ; absent : un type nouveau, à ce nom. */
  typeKey?: string;
  label: string;
  pluralLabel: string;
  description?: string;
  prefix?: string;
  kinds: readonly string[];
  steps: readonly string[];
}

export interface GridPreset extends GridSpec {
  key: 'deploiement' | 'migration' | 'inventaire';
  name: string;
}

export const GRID_PRESETS: readonly GridPreset[] = [
  {
    key: 'deploiement',
    name: 'Déploiement',
    label: 'Cible à déployer',
    pluralLabel: 'Cibles à déployer',
    description: 'Un site, un poste, un service ou une application à déployer, avec la date prévue et la date de fin de chaque étape.',
    prefix: 'CD',
    kinds: ['Site', 'Service', 'Poste', 'Application'],
    steps: ['Préparation', 'Installation', 'Vérification', 'Mise en service'],
  },
  {
    key: 'migration',
    name: 'Migration',
    label: 'Élément à migrer',
    pluralLabel: 'Éléments à migrer',
    description: 'Un compte, une application ou un lot de données à migrer, avec la date prévue et la date de fin de chaque étape.',
    prefix: 'MG',
    kinds: ['Compte', 'Application', 'Données', 'Serveur'],
    steps: ['Préparation', 'Copie', 'Vérification', 'Bascule'],
  },
  {
    key: 'inventaire',
    name: 'Inventaire',
    label: 'Élément à inventorier',
    pluralLabel: 'Éléments à inventorier',
    description: 'Un lieu ou un matériel à inventorier, avec la date prévue et la date de fin de chaque étape.',
    prefix: 'IV',
    kinds: ['Lieu', 'Matériel', 'Logiciel'],
    steps: ['Relevé', 'Contrôle', 'Correction des écarts'],
  },
];

function targetWorkflow(key: string): WorkflowDef {
  // Quitter un blocage efface sa raison ; elle reste dans l'historique.
  const to = (state: string): TransitionDef => ({ from: '*', to: state, set: [{ field: REASON_KEY, to: 'clear' }] });
  return {
    key,
    label: 'Cycle d’un déploiement',
    initial: 'a_faire',
    states: [
      { key: 'a_faire', label: 'À faire', category: 'todo' },
      { key: 'en_cours', label: 'En cours', category: 'active' },
      { key: 'bloque', label: 'Bloqué', category: 'active', blocked: true },
      { key: 'termine', label: 'Terminé', category: 'done' },
      { key: 'abandonne', label: 'Abandonné', category: 'cancelled' },
    ],
    transitions: [to('a_faire'), to('en_cours'), { from: '*', to: 'bloque', ask: [{ field: REASON_KEY, required: true }] }, to('termine'), to('abandonne')],
  };
}

function waveWorkflow(key: string): WorkflowDef {
  return {
    key,
    label: 'Cycle d’une vague',
    initial: 'a_venir',
    states: [
      { key: 'a_venir', label: 'À venir', category: 'todo' },
      { key: 'en_cours', label: 'En cours', category: 'active' },
      { key: 'terminee', label: 'Terminée', category: 'done' },
      { key: 'annulee', label: 'Annulée', category: 'cancelled' },
    ],
  };
}

function waveType(def: MethodDefinition, key: string, workflow: string): ObjectTypeDef {
  return {
    key,
    label: 'Vague',
    pluralLabel: 'Vagues',
    refPrefix: uniqueRefPrefix('VA', def.objectTypes.map((t) => t.refPrefix)),
    titleLabel: 'Nom',
    description: 'Un groupe de lignes déployées ensemble, entre deux dates.',
    traits: [],
    workflow,
    fields: [
      { key: 'debut', label: 'Début', type: 'date' },
      { key: 'fin', label: 'Fin', type: 'date' },
      { key: 'responsable', label: 'Responsable', type: 'person' },
      { key: 'notes', label: 'Notes', type: 'longtext' },
    ],
    roles: { start: 'debut', due: 'fin', assignee: 'responsable', description: 'notes' },
    rules: [endAfterStart('debut', 'fin', 'La fin de la vague ne peut pas précéder son début.')],
  };
}

const stepFields = (label: string): [string, string] => [`${label} : prévu le`, `${label} : fait le`];

/** Ajoute les deux dates d'une étape aux champs d'un type, et rend l'étape. Deux dates du même nom, d'un réglage retiré, reprennent du service. */
function withStep(fields: FieldDef[], steps: readonly RolloutStep[], label: string): RolloutStep {
  const key = uniqueKey(label, steps.map((s) => s.key));
  const used = new Set(steps.flatMap((s) => [s.plannedField, s.doneField]));
  const add = (text: string, wanted: string): string => {
    const known = fields.find((f) => f.type === 'date' && !f.formula && f.label === text && !used.has(f.key));
    if (known) return known.key;
    const field: FieldDef = { key: uniqueFieldKey(wanted, fields), label: text, type: 'date' };
    fields.push(field);
    return field.key;
  };
  const [planned, done] = stepFields(label);
  return { key, label, plannedField: add(planned, `${key}_prevu`), doneField: add(done, `${key}_fait`) };
}

const cleaned = (names: readonly string[]): string[] => [...new Map(names.map((n) => n.trim()).filter(Boolean).map((n) => [n.toLocaleLowerCase('fr'), n])).values()];

/** Une grille de plus. Un type existant garde ses champs et ses statuts : seules les dates des étapes, la vague et la raison lui sont ajoutées. */
export function withRolloutGrid(def: MethodDefinition, spec: GridSpec): MethodDefinition {
  const out: MethodDefinition = structuredClone(def);
  const current = resolveRolloutConfig(out).config;
  const workflow = (key: string, make: (key: string) => WorkflowDef, sound: (w: WorkflowDef) => boolean): string => {
    const known = out.workflows.find((w) => w.key === key);
    if (known && sound(known)) return key;
    const free = known ? uniqueKey(key, out.workflows.map((w) => w.key)) : key;
    out.workflows.push(make(free));
    return free;
  };
  let wave = current?.waveType;
  if (wave === undefined) {
    const known = findType(out, WAVE_KEY);
    // Vagues d'un réglage retiré puis remis : les mêmes, avec ce qu'elles contiennent.
    if (known?.roles?.start && known.roles.due && known.workflow) wave = known.key;
    else {
      const key = uniqueKey(WAVE_KEY, out.objectTypes.map((t) => t.key));
      out.objectTypes.push(waveType(out, key, workflow(WAVE_WORKFLOW_KEY, waveWorkflow, (w) => w.states.some((s) => s.category === 'done'))));
      wave = key;
    }
  }
  const names = cleaned(spec.steps).slice(0, STEPS_MAX);
  const steps: RolloutStep[] = [];
  const own = spec.typeKey === undefined ? undefined : findType(out, spec.typeKey);
  const fields: FieldDef[] = own ? own.fields : [];
  const add = (field: FieldDef): string => {
    // Champ d'une grille retirée puis remise : le même, avec ce qui y est saisi.
    const known = fields.find((f) => f.key === field.key && f.type === field.type && f.refType === field.refType && !f.formula);
    if (known) {
      if (field.options) known.options = [...field.options, ...(known.options ?? []).filter((o) => !field.options!.some((x) => x.key === o.key))];
      return known.key;
    }
    const key = uniqueFieldKey(field.key, fields);
    fields.push({ ...field, key });
    return key;
  };
  const kinds = cleaned(spec.kinds);
  const kindOptions = kinds.reduce<{ key: string; label: string }[]>((list, label) => [...list, { key: uniqueKey(label, list.map((o) => o.key)), label }], []);
  const kindField = own || kinds.length === 0 ? undefined : add({ key: 'nature', label: 'Nature', type: 'enum', options: kindOptions });
  const placeField = own ? undefined : add({ key: 'lieu', label: 'Lieu ou service', type: 'text', description: 'Où, ou pour qui : il sert à regrouper les lignes.' });
  const waveField = add({ key: 'vague', label: 'Vague', type: 'reference', refType: wave });
  const person = own ? undefined : add({ key: 'responsable', label: 'Responsable', type: 'person' });
  for (const label of names) steps.push(withStep(fields, steps, label));
  const skippedField = add({ key: 'etapes_sans_objet', label: 'Étapes sans objet', type: 'multienum', options: steps.map((s) => ({ key: s.key, label: s.label })), description: 'Les étapes qui ne concernent pas cette ligne : elles ne comptent pas.' });
  const reasonField = add({ key: REASON_KEY, label: 'Raison du blocage', type: 'text' });
  // Une méthode qui suit son matériel relie chaque ligne nouvelle à ce qui a été reçu ; pour un type déjà là, le lien se choisit au Studio.
  const received = equipmentTypesOf(out)[0];
  const equipmentField = own || received === undefined ? undefined : add(equipmentLink(received));
  const notes = own ? undefined : add({ key: 'notes', label: 'Notes', type: 'longtext' });
  let typeKey = own?.key;
  if (typeKey === undefined) {
    typeKey = uniqueKey(spec.label, out.objectTypes.map((t) => t.key));
    out.objectTypes.push({
      key: typeKey,
      label: spec.label.trim(),
      pluralLabel: spec.pluralLabel.trim() || spec.label.trim(),
      refPrefix: uniqueRefPrefix(spec.prefix ?? spec.label, out.objectTypes.map((t) => t.refPrefix)),
      titleLabel: 'Nom',
      ...(spec.description ? { description: spec.description } : {}),
      // Une ligne déployée est du travail fait : elle compte dans l'avancement du projet.
      traits: ['action'],
      workflow: workflow(WORKFLOW_KEY, targetWorkflow, (w) => w.states.some((s) => s.blocked) && w.states.some((s) => s.category === 'done')),
      fields,
      roles: { ...(steps[0] ? { start: steps[0].plannedField, due: steps[steps.length - 1]!.plannedField } : {}), ...(person ? { assignee: person } : {}), ...(notes ? { description: notes } : {}) },
    });
  }
  const grid: RolloutGrid = { typeKey, waveField, ...(kindField ? { kindField } : {}), ...(placeField ? { placeField } : {}), reasonField, skippedField, ...(equipmentField ? { equipmentField } : {}), steps };
  return setModuleBlock(out, ROLLOUT_MODULE_ID, { waveType: wave, grids: [...(current?.grids ?? []), grid] } satisfies RolloutConfig);
}

/** L'exemple recommandé : une grille de déploiement et ses vagues. Sans effet si la méthode a déjà un bloc. */
export function withRecommendedRollout(def: MethodDefinition): MethodDefinition {
  return def.modules?.[ROLLOUT_MODULE_ID] !== undefined ? structuredClone(def) : withRolloutGrid(def, GRID_PRESETS[0]!);
}

/* ------------------------------------------------------------------------------------------------ Régler les étapes d'une grille */

/** Change une grille et, au besoin, les champs de son type ; la grille reste cohérente avec le champ « Étapes sans objet ». */
function editGrid(def: MethodDefinition, typeKey: string, edit: (grid: RolloutGrid, type: ObjectTypeDef) => RolloutGrid | null): MethodDefinition {
  const out: MethodDefinition = structuredClone(def);
  const { config } = resolveRolloutConfig(out);
  const grid = config?.grids.find((g) => g.typeKey === typeKey);
  const type = findType(out, typeKey);
  if (!config || !grid || !type) return out;
  const next = edit(grid, type);
  if (next === null) return out;
  const skipped = type.fields.find((f) => f.key === next.skippedField);
  if (skipped) {
    // Un choix retiré reste proposé : des lignes l'ont peut-être gardé.
    const gone = (skipped.options ?? []).filter((o) => !next.steps.some((s) => s.key === o.key));
    skipped.options = [...next.steps.map((s) => ({ ...skipped.options?.find((o) => o.key === s.key), key: s.key, label: s.label })), ...gone];
  }
  return setModuleBlock(out, ROLLOUT_MODULE_ID, { ...config, grids: config.grids.map((g) => (g.typeKey === typeKey ? next : g)) });
}

/** Début et fin de la ligne, quand ils sont la première et la dernière date prévue, suivent l'ordre des étapes. */
function followRoles(type: ObjectTypeDef, before: readonly RolloutStep[], after: readonly RolloutStep[]): void {
  const roles = type.roles;
  if (!roles || before.length === 0 || after.length === 0) return;
  if (roles.start === before[0]!.plannedField) roles.start = after[0]!.plannedField;
  if (roles.due === before[before.length - 1]!.plannedField) roles.due = after[after.length - 1]!.plannedField;
}

export const addGridStep = (def: MethodDefinition, typeKey: string, label: string): MethodDefinition =>
  editGrid(def, typeKey, (grid, type) => {
    if (label.trim() === '' || grid.steps.length >= STEPS_MAX) return null;
    // Clé neuve : celle d'une étape retirée reste dans « Étapes sans objet », elle ne reprend pas du service.
    const known = (type.fields.find((f) => f.key === grid.skippedField)?.options ?? []).map((o) => ({ key: o.key }) as RolloutStep);
    const steps = [...grid.steps, withStep(type.fields, [...grid.steps, ...known], label.trim())];
    followRoles(type, grid.steps, steps);
    return { ...grid, steps };
  });

export const renameGridStep = (def: MethodDefinition, typeKey: string, stepKey: string, label: string): MethodDefinition =>
  editGrid(def, typeKey, (grid, type) => {
    const step = grid.steps.find((s) => s.key === stepKey);
    if (!step || label.trim() === '') return null;
    // Les noms donnés d'office aux deux dates suivent ; un nom choisi à la main reste.
    const [was, now] = [stepFields(step.label), stepFields(label.trim())];
    [step.plannedField, step.doneField].forEach((key, i) => {
      const field = type.fields.find((f) => f.key === key);
      if (field && field.label === was[i]) field.label = now[i]!;
    });
    return { ...grid, steps: grid.steps.map((s) => (s.key === stepKey ? { ...s, label: label.trim() } : s)) };
  });

export const moveGridStep = (def: MethodDefinition, typeKey: string, index: number, delta: number): MethodDefinition =>
  editGrid(def, typeKey, (grid, type) => {
    const steps = move(grid.steps, index, delta);
    followRoles(type, grid.steps, steps);
    return { ...grid, steps };
  });

/** Retire l'étape de la grille. Ses deux dates restent des champs du type : rien de ce qui est saisi n'est perdu. */
export const removeGridStep = (def: MethodDefinition, typeKey: string, stepKey: string): MethodDefinition =>
  editGrid(def, typeKey, (grid, type) => {
    if (grid.steps.length < 2) return null;
    const steps = grid.steps.filter((s) => s.key !== stepKey);
    followRoles(type, grid.steps, steps);
    return { ...grid, steps };
  });

/** Retire une grille ; sans grille, la rubrique disparaît. Les types et leurs éléments restent. */
export function withoutGrid(def: MethodDefinition, typeKey: string): MethodDefinition {
  const { config } = resolveRolloutConfig(def);
  const grids = config?.grids.filter((g) => g.typeKey !== typeKey) ?? [];
  return setModuleBlock(def, ROLLOUT_MODULE_ID, config && grids.length > 0 ? { ...config, grids } : undefined);
}

/** Réglage retiré en entier, même faux. */
export const withoutRollout = (def: MethodDefinition): MethodDefinition => setModuleBlock(def, ROLLOUT_MODULE_ID, undefined);

/** Types existants qui peuvent devenir les lignes d'une grille : des statuts dont un termine, ni vague, ni déjà suivis, ni finis par la décision d'une personne (livrable, jalon…). */
export function gridTypes(def: MethodDefinition): ObjectTypeDef[] {
  const { config } = resolveRolloutConfig(def);
  const taken = new Set([config?.waveType, ...(config?.grids.map((g) => g.typeKey) ?? [])]);
  return def.objectTypes.filter((t) => !taken.has(t.key) && !decidedByPeople(t) && findWorkflow(def, t.key)?.states.some((s) => s.category === 'done'));
}

/** Change les champs facultatifs d'une grille (nature, lieu). `null` : le résultat ne tiendrait pas, rien ne change. */
export function setGridField(def: MethodDefinition, typeKey: string, field: 'kindField' | 'placeField' | 'equipmentField', value: string): MethodDefinition | null {
  const next = editGrid(def, typeKey, (grid) => {
    const { [field]: _old, ...rest } = grid;
    return value === '' ? rest : { ...rest, [field]: value };
  });
  return validateRolloutConfig(next.modules?.[ROLLOUT_MODULE_ID], next).config ? next : null;
}

/** Relie une grille au matériel des achats, par un champ « Matériel » ajouté au type de ses lignes ou déjà là. Sans matériel suivi : rien ne change. */
export const withGridEquipment = (def: MethodDefinition, typeKey: string): MethodDefinition =>
  editGrid(def, typeKey, (grid, type) => {
    const types = equipmentTypesOf(def);
    if (types.length === 0) return null;
    const known = type.fields.find((f) => isEquipmentField(f, types) && !f.formula);
    if (known) return { ...grid, equipmentField: known.key };
    const field = equipmentLink(types[0]!);
    const key = uniqueFieldKey(field.key, type.fields);
    type.fields.push({ ...field, key });
    return { ...grid, equipmentField: key };
  });

/** Les grilles sans leur champ « Matériel » quand la méthode ne suit plus de matériel : le déploiement et ses étapes restent. */
export function withoutLostEquipment(def: MethodDefinition): MethodDefinition {
  const block = def.modules?.[ROLLOUT_MODULE_ID] as RolloutConfig | undefined;
  if (!Array.isArray(block?.grids) || !block.grids.some((g) => g?.equipmentField !== undefined)) return def;
  const types = equipmentTypesOf(def);
  const grids = block.grids.map((g) => {
    const field = findType(def, g.typeKey)?.fields.find((f) => f.key === g.equipmentField);
    if (g.equipmentField === undefined || !field || isEquipmentField(field, types)) return g;
    const { equipmentField: _lost, ...rest } = g;
    return rest;
  });
  return setModuleBlock(def, ROLLOUT_MODULE_ID, { ...block, grids });
}
