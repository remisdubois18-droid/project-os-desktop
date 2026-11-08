/**
 * Essai de structure (20) de la tranche T1c (`sync-documents` §2.8, D-SD-9 A) : la liste des champs saisis
 * (`src/backend/modules/sync/recovery-fields.ts`) classe **toutes** les méthodes d'écriture des modules réels, et chaque
 * déclaration est cohérente avec le schéma des paramètres de sa méthode.
 *
 * Rouge si :
 * - une méthode d'écriture (nature `write` ou `admin` du catalogue d'accès) d'un module **avec** `replication`
 *   (capturable ou non captée) ou **sans** `replication` (au moins `studio.importPack`) n'est pas classée — hors
 *   méthodes du poste (`STATION_METHOD_PATTERNS` : jamais journalisées) ;
 * - une méthode classée n'existe plus, ou est une méthode du poste ;
 * - un champ déclaré n'est pas dans le schéma des paramètres de sa méthode (`fields.*` exige le paramètre `fields`) ;
 * - une clé paramétrée nomme un paramètre absent du schéma ;
 * - une entrée `update` a un champ sans clé de changement, ou une entrée `no-replicated-effect` n'écrit pas sa raison ;
 * - une entrée `whole` (« valeur entière ») nomme un paramètre écrit absent du schéma, ou verse un champ qu'elle ne
 *   déclare pas écrit.
 *
 * Les clés de changement déclarées sont, elles, vérifiées sur une chaîne réelle par l'essai (20 bis)
 * (`sync-dossier-recuperation.test.ts`) : une clé mal nommée y est rouge.
 *
 * Chaque tranche qui ajoute une méthode d'écriture la classe dans la même tranche (ordre de passage du registre pour
 * `recovery-fields.ts`). À partir de T0 (`pinnedFields`) et de T0n (`pointFields`), ces tranches ajoutent ici leur
 * propre contrôle (un champ déclaré saisi ne figure pas dans ces listes).
 */
import { describe, expect, it } from 'vitest';
import { buildRules } from '../../src/core/access/catalog';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { matchesMethodPattern, STATION_METHOD_PATTERNS } from '../../src/core/contracts/capture';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { declaredFieldsOf, enteredValues, keyParamsOf, RECOVERY_FIELDS, type RecoveryFields } from '../../src/backend/modules/sync/recovery-fields';

const RULES = buildRules(API_MODULE_PARAMS);

/** Clés de premier niveau d'un schéma zod (objet, union d'objets, enveloppes `optional`, `pipe`…). */
function topKeys(schema: unknown, depth = 0): Set<string> | null {
  const def = (schema as { _zod?: { def?: Record<string, unknown> } } | null)?._zod?.def;
  if (!def || depth > 6) return null;
  if (def.type === 'object') return new Set(Object.keys((def.shape as Record<string, unknown>) ?? {}));
  if (def.type === 'union') {
    const out = new Set<string>();
    for (const o of (def.options as unknown[]) ?? []) for (const k of topKeys(o, depth + 1) ?? []) out.add(k);
    return out;
  }
  for (const inner of [def.innerType, def.in, def.schema]) {
    if (inner) {
      const k = topKeys(inner, depth + 1);
      if (k) return k;
    }
  }
  return null;
}

/** Méthodes d'écriture des modules réels, hors méthodes du poste, avec leur module et le schéma de leurs paramètres. */
function writeMethods(): { method: string; module: string; replicated: boolean; schema: unknown }[] {
  const out: { method: string; module: string; replicated: boolean; schema: unknown }[] = [];
  const byId = new Map(BACKEND_MODULES.map((m) => [m.id, m]));
  for (const [module, schemas] of Object.entries(API_MODULE_PARAMS)) {
    for (const [method, schema] of Object.entries(schemas)) {
      const rule = RULES.get(method);
      if (!rule || rule.nature === 'read') continue;
      if (matchesMethodPattern(method, STATION_METHOD_PATTERNS)) continue;
      out.push({ method, module, replicated: !!byId.get(module)?.replication, schema });
    }
  }
  return out;
}

const schemaOf = (method: string): unknown => {
  for (const schemas of Object.values(API_MODULE_PARAMS)) if (Object.prototype.hasOwnProperty.call(schemas, method)) return (schemas as Record<string, unknown>)[method];
  return undefined;
};

/** Défauts de la liste : un message par défaut. */
function defects(list: Readonly<Record<string, RecoveryFields>>): string[] {
  const problems: string[] = [];
  const methods = writeMethods();
  const known = new Set(Object.values(API_MODULE_PARAMS).flatMap((s) => Object.keys(s)));
  for (const m of methods) {
    if (!Object.prototype.hasOwnProperty.call(list, m.method)) problems.push(`non classée : ${m.method} (module ${m.module}, ${m.replicated ? 'avec' : 'sans'} réplication)`);
  }
  for (const [method, entry] of Object.entries(list)) {
    if (!known.has(method)) {
      problems.push(`classée mais inexistante : ${method}`);
      continue;
    }
    if (matchesMethodPattern(method, STATION_METHOD_PATTERNS)) problems.push(`méthode du poste classée : ${method}`);
    if (entry.kind === 'no-replicated-effect') {
      if (!entry.reason.trim()) problems.push(`raison absente : ${method}`);
      continue;
    }
    const keys = topKeys(schemaOf(method));
    if (!keys) {
      problems.push(`schéma illisible : ${method}`);
      continue;
    }
    for (const c of entry.counts ?? []) if (!keys.has(c)) problems.push(`compte hors schéma : ${method}.${c}`);
    if (entry.kind === 'whole') {
      // « Valeur entière » : chaque paramètre écrit est dans le schéma ; chaque champ versé est un paramètre écrit.
      if (!entry.writes.length) problems.push(`paramètres écrits absents : ${method}`);
      for (const w of entry.writes) if (!keys.has(w)) problems.push(`paramètre écrit hors schéma : ${method}.${w}`);
      for (const f of declaredFieldsOf(entry)) if (!entry.writes.includes(f.path)) problems.push(`champ versé hors des paramètres écrits : ${method}.${f.path}`);
    }
    for (const f of declaredFieldsOf(entry)) {
      const base = f.path === 'fields.*' ? 'fields' : f.path;
      if (!keys.has(base)) problems.push(`champ hors schéma : ${method}.${f.path}`);
      if (entry.kind === 'update') {
        const key = f.key ?? f.path;
        if (!key.trim()) problems.push(`clé de changement absente : ${method}.${f.path}`);
      }
      for (const p of keyParamsOf(f)) if (!keys.has(p)) problems.push(`clé paramétrée par un paramètre absent : ${method}.${f.path} → {${p}}`);
    }
  }
  return problems;
}

describe('T1c (20) — liste des champs saisis : structure', () => {
  it('vert le premier jour : toutes les méthodes d’écriture classées, champs dans le schéma, clés paramétrées résolues', () => {
    expect(defects(RECOVERY_FIELDS)).toEqual([]);
    // Modules sans réplication compris (écritures journalisées « locales ») : au moins `studio.importPack`, `none`.
    expect(BACKEND_MODULES.find((m) => m.id === 'studio')?.replication).toBeUndefined();
    expect(RECOVERY_FIELDS['studio.importPack']).toMatchObject({ kind: 'none' });
    // Documents (DOC-1a) : module répliqué ; une création non retenue verse le titre et les champs saisis.
    expect(BACKEND_MODULES.find((m) => m.id === 'documents')?.replication).toBeDefined();
    expect(RECOVERY_FIELDS['documents.recordCreation']).toMatchObject({ kind: 'create' });
    expect(declaredFieldsOf(RECOVERY_FIELDS['documents.recordCreation']!).map((f) => f.path)).toEqual(['title', 'fields.*']);
    expect(declaredFieldsOf(RECOVERY_FIELDS['documents.importFile']!).map((f) => f.path)).toContain('title');
    // Rôle : clé paramétrée par `roleKey`, normalisation déclarée.
    expect(declaredFieldsOf(RECOVERY_FIELDS['phases.assignRole']!)).toEqual([{ path: 'person', key: 'roles.{roleKey}', normalize: 'trim-empty-null' }, { path: 'accountId', key: 'roles.{roleKey}.accountId' }]);
    // Assez de méthodes pour que l'essai ne soit pas vide par erreur de lecture du catalogue.
    expect(writeMethods().length).toBeGreaterThan(100);
  });

  it('rouge si une méthode capturable d’un module avec réplication n’est pas classée', () => {
    const { ['items.update']: _gone, ...rest } = RECOVERY_FIELDS;
    expect(defects(rest)).toContain('non classée : items.update (module core, avec réplication)');
  });

  it('rouge si une méthode non captée d’un module avec réplication n’est pas classée', () => {
    const { ['connectors.apply']: _gone, ...rest } = RECOVERY_FIELDS;
    expect(defects(rest)).toContain('non classée : connectors.apply (module connectors, avec réplication)');
  });

  it('rouge si une méthode d’écriture d’un module sans réplication (`studio.importPack`) n’est pas classée', () => {
    const { ['studio.importPack']: _gone, ...rest } = RECOVERY_FIELDS;
    expect(defects(rest)).toContain('non classée : studio.importPack (module studio, sans réplication)');
  });

  it('rouge si une méthode « enregistrer » des documents (DOC-1a) n’est pas classée', () => {
    const { ['documents.recordVersion']: _gone, ...rest } = RECOVERY_FIELDS;
    expect(defects(rest)).toContain('non classée : documents.recordVersion (module documents, avec réplication)');
  });

  it('rouge si un champ déclaré n’est pas dans le schéma des paramètres', () => {
    expect(defects({ ...RECOVERY_FIELDS, 'items.update': { kind: 'update', fields: ['title', 'readValue'] } })).toContain('champ hors schéma : items.update.readValue');
    expect(defects({ ...RECOVERY_FIELDS, 'finance.setCapacity': { kind: 'update', fields: ['fields.*'] } })).toContain('champ hors schéma : finance.setCapacity.fields.*');
  });

  it('rouge si une clé paramétrée nomme un paramètre absent', () => {
    const wrong = defects({ ...RECOVERY_FIELDS, 'phases.assignRole': { kind: 'update', fields: [{ path: 'person', key: 'roles.{roleId}' }] } });
    expect(wrong).toContain('clé paramétrée par un paramètre absent : phases.assignRole.person → {roleId}');
  });

  it('rouge si une entrée `update` a un champ sans clé de changement, ou une méthode « sans effet répliqué » sans raison', () => {
    expect(defects({ ...RECOVERY_FIELDS, 'items.update': { kind: 'update', fields: [{ path: 'title', key: ' ' }] } })).toContain('clé de changement absente : items.update.title');
    expect(defects({ ...RECOVERY_FIELDS, 'connectors.create': { kind: 'no-replicated-effect', reason: '' } })).toContain('raison absente : connectors.create');
  });

  it('rouge si une entrée « valeur entière » nomme un paramètre écrit hors schéma, ou verse un champ qu’elle ne déclare pas écrit', () => {
    expect(defects({ ...RECOVERY_FIELDS, 'meetings.updateNotes': { kind: 'whole', writes: ['generalNotes', 'notesInconnues'], fields: ['generalNotes'] } })).toContain('paramètre écrit hors schéma : meetings.updateNotes.notesInconnues');
    expect(defects({ ...RECOVERY_FIELDS, 'meetings.updateAgendaPoint': { kind: 'whole', writes: ['title'], fields: ['title', 'notes'] } })).toContain('champ versé hors des paramètres écrits : meetings.updateAgendaPoint.notes');
  });

  it('« valeur entière » : versée seulement si l’opération a écrit et si le champ est le seul paramètre écrit présent', () => {
    const facts = { created: false, changes: null };
    expect(enteredValues('checklist.rename', { id: 'r', text: ' Texte ' }, { ...facts, transactions: 1 }).values).toEqual({ text: 'Texte' });
    expect(enteredValues('checklist.rename', { id: 'r', text: 'Texte' }, { ...facts, transactions: 0 }).values).toEqual({});
  });

  // COLLAB-S2-REUNIONS : les réunions inscrivent leurs changements par clé (`generalNotes`, `agenda.<id>.<champ>`) ; leurs
  // méthodes sont des entrées `update`, versées seulement pour la clé réellement changée (avant ≠ après).
  it('réunions : `update` par clé (`generalNotes`, `agenda.<id>.title|notes`), jamais un champ non changé', () => {
    expect(RECOVERY_FIELDS['meetings.updateNotes']).toMatchObject({ kind: 'update' });
    expect(declaredFieldsOf(RECOVERY_FIELDS['meetings.updateAgendaPoint']!)).toEqual([{ path: 'title', key: 'agenda.{id}.title', normalize: 'trim' }, { path: 'notes', key: 'agenda.{id}.notes' }]);
    const base = { created: false, transactions: 1 };
    expect(enteredValues('meetings.updateNotes', { meetingId: 'r', generalNotes: 'Texte' }, { ...base, changes: [{ key: 'generalNotes', before: '', after: 'Texte' }] }).values).toEqual({ generalNotes: 'Texte' });
    expect(enteredValues('meetings.updateNotes', { meetingId: 'r', generalNotes: 'Texte' }, { ...base, changes: [] }).values).toEqual({});
    expect(enteredValues('meetings.updateAgendaPoint', { id: 'p', notes: 'N' }, { ...base, changes: [{ key: 'agenda.p.notes', before: '', after: 'N' }] }).values).toEqual({ 'agenda.p.notes': 'N' });
    expect(enteredValues('meetings.updateAgendaPoint', { id: 'p', title: ' T ' }, { ...base, changes: [{ key: 'agenda.p.title', before: 'Ancien', after: 'T' }] }).values).toEqual({ 'agenda.p.title': 'T' });
    // Titre égal à celui en place : non versé ; seule la clé changée l'est.
    expect(enteredValues('meetings.updateAgendaPoint', { id: 'p', title: 'En place', notes: 'N' }, { ...base, changes: [{ key: 'agenda.p.notes', before: '', after: 'N' }] }).values).toEqual({ 'agenda.p.notes': 'N' });
  });

  it('rouge si une méthode classée n’existe plus ou est une méthode du poste', () => {
    expect(defects({ ...RECOVERY_FIELDS, 'items.inconnue': { kind: 'none' } })).toContain('classée mais inexistante : items.inconnue');
    expect(defects({ ...RECOVERY_FIELDS, 'sync.syncNow': { kind: 'none' } })).toContain('méthode du poste classée : sync.syncNow');
  });

  // CAL-i, Demande I4 : « sans effet répliqué » dit tout ce que le don écrit, la copie des jours portés par un prêt comprise.
  it('`projectfile.give` : la raison nomme le fichier, les relais du poste, l’événement du poste et la copie des jours portés par un prêt', () => {
    const entry = RECOVERY_FIELDS['projectfile.give'];
    expect(entry?.kind).toBe('no-replicated-effect');
    const reason = entry?.kind === 'no-replicated-effect' ? entry.reason : '';
    for (const part of [
      'un fichier dans le dossier partagé de ce poste',
      'table du poste des relais',
      'un événement propre au poste',
      'pour un prêt, la copie des jours de travail portés par le prêt',
      'jamais répliquée ni servie par le point',
      'un don définitif retire',
      'aucune écriture répliquée',
    ]) {
      expect(reason, part).toContain(part);
    }
  });

  it('liste blanche : une méthode non classée ne verse rien, même avec des paramètres saisis', () => {
    expect(enteredValues('items.inconnue', { title: 'X' }, { created: true, changes: [{ key: 'title', before: null, after: 'X' }] })).toEqual({ values: {}, counts: {} });
  });
});
