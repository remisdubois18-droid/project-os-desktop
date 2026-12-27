/**
 * Reprise des valeurs d'un document à un autre (UC-25, UC-27, UC-28 ; B3). Noyau pur, sans base ni fichier : le service
 * lit les versions et décide des droits, ce module classe les valeurs et bâtit les phrases.
 *
 * Deux sortes de valeurs, jamais mélangées : les **champs du document** (`Item.fields`) et les **valeurs saisies dans le
 * fichier** de la version source (emplacements liés à une donnée du projet). Les données du projet ne sont jamais
 * écrites ici ni ailleurs par la reprise : « Reporter dans la donnée » reste le geste explicite.
 */
import type { FieldValue } from '../contracts/entities';
import type { Divergence, ReuseLine, ReuseState } from '../contracts/api/documents';
import type { FieldDef } from '../contracts/method';
import { displayValue, isEmpty, normalizeFieldValue } from '../domain/fields';
import { plural } from '../domain/text';
import type { BuiltModel } from './sources';
import { UUID_PATTERN } from '../domain/ids';
import { isLinkField } from '../domain/link-fields';

/** Bornes d'une reprise : une valeur plus longue n'est jamais tronquée, elle n'est pas reprise. */
export const REUSE_LIMITS = { valueChars: 10_000, values: 200, labelChars: 300, keyChars: 120, refChars: 40, labelsInSentence: 10 } as const;

export type { ReuseLine, ReuseState };

export const REUSE_STATE_LABELS: Record<ReuseState, string> = {
  will: 'Sera repris',
  same: 'Déjà identique',
  missing: 'Manque dans le document d’origine',
  differs: 'Diffère',
  cannot: 'Ne peut pas être repris',
};

const MORE_THAN = (n: number) => `Au-delà de ${n} valeurs par reprise, les suivantes ne sont pas reprises.`;

function make(kind: ReuseLine['kind'], key: string, label: string, state: ReuseState, reason: string, extra: Partial<ReuseLine> = {}): ReuseLine {
  const carriable = state === 'will' || state === 'differs';
  return { kind, key, label, state, reason, value: null, shown: null, dataValue: null, carriable, defaultChecked: state === 'will', ...extra };
}

/** Garde le nombre de valeurs reprises sous la borne : les suivantes passent à « ne peut pas être repris ». */
function capCarriable(lines: ReuseLine[], limit: number): ReuseLine[] {
  let seen = 0;
  return lines.map((l) => {
    if (!l.carriable) return l;
    seen += 1;
    return seen <= limit ? l : make(l.kind, l.key, l.label, 'cannot', MORE_THAN(limit));
  });
}

const sameValue = (a: FieldValue, b: FieldValue): boolean => JSON.stringify(a) === JSON.stringify(b);
const lengthOf = (v: FieldValue): number => (typeof v === 'string' ? v.length : Array.isArray(v) ? v.join(', ').length : 0);

export const REFERENCE_FIELD_REASON = 'Ce champ désigne un élément du projet : choisissez-le vous-même.';

/**
 * Plan des champs du document. `target` : champs du type du nouveau document ; `source` et `sourceValues` : ceux du
 * document d'origine ; `current` : valeurs de départ du formulaire (valeurs par défaut). Appariement par clé, vérifié
 * par type et par `normalizeFieldValue` du champ cible. Un champ « référence » n'est jamais repris (voie ii : aucune
 * décision de lecture à prendre, donc aucun oracle) ; un champ absent de l'autre document n'est jamais inventé.
 */
export function planFields(p: { target: readonly FieldDef[]; source: readonly FieldDef[]; sourceValues: Record<string, FieldValue | undefined>; current: Record<string, FieldValue | undefined> }): ReuseLine[] {
  const lines: ReuseLine[] = [];
  for (const def of p.target) {
    const srcDef = p.source.find((d) => d.key === def.key);
    const raw = p.sourceValues[def.key];
    if (def.formula) {
      if (!isEmpty(raw)) lines.push(make('field', def.key, def.label, 'cannot', 'Ce champ est calculé par l’application : il ne se reprend pas.'));
      continue;
    }
    if (!srcDef || isEmpty(raw)) {
      const why = srcDef ? 'Ce champ est vide dans le document d’origine.' : 'Ce champ n’existe pas dans le document d’origine.';
      lines.push(make('field', def.key, def.label, 'missing', def.required ? `${why} Il est obligatoire : vous devrez le remplir.` : why));
      continue;
    }
    if (def.type === 'file') {
      lines.push(make('field', def.key, def.label, 'cannot', 'Ce champ désigne des pièces jointes du document d’origine : joignez-les au nouveau.'));
      continue;
    }
    if (isLinkField(def)) {
      lines.push(make('field', def.key, def.label, 'cannot', REFERENCE_FIELD_REASON));
      continue;
    }
    const { value, issue } = normalizeFieldValue(def, raw);
    if (srcDef.type !== def.type) {
      lines.push(make('field', def.key, def.label, 'cannot', issue ?? 'Ce champ n’est pas du même type dans le document d’origine.'));
      continue;
    }
    if (issue || value === null) {
      lines.push(make('field', def.key, def.label, 'cannot', issue ?? 'Cette valeur n’est pas valable pour ce champ.'));
      continue;
    }
    if (lengthOf(value) > REUSE_LIMITS.valueChars) {
      lines.push(make('field', def.key, def.label, 'cannot', `Valeur trop longue pour être reprise (plus de ${REUSE_LIMITS.valueChars} signes) : saisissez-la vous-même.`));
      continue;
    }
    const currentNorm = normalizeFieldValue(def, p.current[def.key]).value;
    const shown = displayValue(def, value);
    if (currentNorm === null) lines.push(make('field', def.key, def.label, 'will', 'Reprise du document d’origine.', { value, shown }));
    else if (sameValue(currentNorm, value)) lines.push(make('field', def.key, def.label, 'same', 'Le nouveau document aura déjà cette valeur.', { shown }));
    else lines.push(make('field', def.key, def.label, 'differs', `Le nouveau document aurait « ${displayValue(def, currentNorm)} » : à vous de choisir.`, { value, shown }));
  }
  return capCarriable(lines, REUSE_LIMITS.values);
}

/* ------------------------------------------------------------------ Emplacements */

export interface BindingLite {
  kind: string;
  slot: string;
  source?: string | undefined;
  label: string;
}

export type SlotsAvailability = { available: true } | { available: false; reason: string };

/** Une version vue par la disponibilité. `startedFrom` : version dont son fichier est la suite (0 : aucune, page écrite ici) ; absent : la précédente. */
export interface ReadableVersion {
  version: number;
  source: string;
  startedFrom?: number | undefined;
}

const NOT_READ_BACK = 'Le format de ce document ne permet pas de relire les valeurs saisies dans le fichier : seuls les champs du document sont repris.';
const IMPORTED = 'Cette version vient d’un fichier importé, sans les repères de l’application : ses valeurs ne sont pas relues, seuls les champs du document sont repris.';
const NOT_FROM_MODEL = 'Ce document ne vient pas d’un modèle : les valeurs saisies dans le fichier ne sont pas relues, seuls les champs du document sont repris.';
const OLDER_GENERATION = 'Cette version repart d’une version d’avant la dernière génération : ses valeurs ne sont pas relues, seuls les champs du document sont repris.';

/**
 * Les valeurs du fichier sont-elles relisibles ? Décidé d'après la **lignée** de la version cible : on remonte de version de départ en
 * version de départ. Une saisie faite dans Project OS (`startedFrom`) ou dans l'éditeur du poste (`external`) garde les repères du
 * modèle ; un fichier importé d'ailleurs n'en a pas. Le départ doit être la dernière génération, celle que relit la section des écarts.
 * Jamais d'après le résultat des écarts, qui dirait « manque » partout.
 */
export function slotsAvailability(versions: readonly ReadableVersion[], targetVersion: number, readsBack: boolean): SlotsAvailability {
  if (!readsBack) return { available: false, reason: NOT_READ_BACK };
  const known = versions.filter((v) => v.version <= targetVersion).sort((a, b) => a.version - b.version);
  let at = known[known.length - 1];
  while (at && at.source !== 'generated') {
    if (at.source === 'imported' && at.startedFrom === undefined) return { available: false, reason: IMPORTED };
    const { version, startedFrom = version - 1 } = at;
    at = known.filter((v) => v.version < version && v.version <= startedFrom).pop();
  }
  if (!at) return { available: false, reason: NOT_FROM_MODEL };
  if (at !== known.filter((v) => v.source === 'generated').pop()) return { available: false, reason: OLDER_GENERATION };
  return { available: true };
}

const norm = (s: string | null): string | null => {
  if (s === null) return null;
  const t = s.replace(/[  ]/g, ' ').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
  return t === '' ? null : t;
};

const isProject = (s: string | null | undefined): s is string => typeof s === 'string' && s.startsWith('project.');
const isDocField = (s: string | null | undefined): s is string => typeof s === 'string' && s.startsWith('doc.fields.');
const SCALAR_KINDS = new Set<Divergence['kind']>(['document_changed', 'data_changed', 'both_changed', 'removed_from_document']);

/**
 * Plan des valeurs saisies dans le fichier. Appariement par **source de donnée** (`project.fields.objectif`), jamais par
 * nom d'emplacement. Seuls les emplacements scalaires liés à une donnée du projet sont repris ; les autres sont dits
 * (emplacement lié à un champ du document, liste) ou ignorés (`doc.ref`, `generation.*`, propres à chaque document).
 */
export function planSlots(p: {
  targetBindings: readonly BindingLite[];
  sourceBindings: readonly BindingLite[];
  divergences: readonly Divergence[];
  availability: SlotsAvailability;
}): { lines: ReuseLine[]; notes: string[] } {
  if (!p.availability.available) return { lines: [], notes: [p.availability.reason] };
  const lines: ReuseLine[] = [];
  const sourceScalars = p.sourceBindings.filter((b) => b.kind === 'scalar');
  const scalarDivs = p.divergences.filter((d) => d.rowKey === null && d.column === null && SCALAR_KINDS.has(d.kind) && d.source !== null);
  const targetSources = new Set<string>();

  for (const t of p.targetBindings) {
    if (t.kind !== 'scalar' || !isProject(t.source)) continue;
    targetSources.add(t.source);
    const siblings = sourceScalars.filter((b) => b.source === t.source);
    if (siblings.length === 0) {
      lines.push(make('slot', t.slot, t.label, 'missing', 'Cette donnée n’est reliée à aucun champ à remplir du document d’origine.'));
      continue;
    }
    const divs = siblings.map((s) => scalarDivs.find((d) => d.slot === s.slot && d.source === t.source) ?? null);
    const seen = new Set(divs.map((d) => (d ? `doc:${norm(d.documentValue) ?? ''}` : 'data')));
    if (siblings.length > 1 && seen.size > 1) {
      lines.push(make('slot', t.slot, t.label, 'cannot', 'Le document d’origine porte plusieurs valeurs différentes pour cette même donnée : saisissez-la vous-même.'));
      continue;
    }
    const d = divs[0];
    if (!d) {
      lines.push(make('slot', t.slot, t.label, 'same', 'Le document d’origine porte déjà la valeur des données du projet.'));
      continue;
    }
    if (d.kind === 'removed_from_document') {
      lines.push(make('slot', t.slot, t.label, 'missing', 'Le document d’origine n’a plus de valeur à cet endroit.', { dataValue: d.referenceValue }));
      continue;
    }
    const value = d.documentValue;
    if (value === null) {
      lines.push(make('slot', t.slot, t.label, 'missing', 'Le document d’origine n’a pas de valeur à cet endroit.', { dataValue: d.referenceValue }));
    } else if (value.length > REUSE_LIMITS.valueChars) {
      lines.push(make('slot', t.slot, t.label, 'cannot', `Valeur trop longue pour être reprise (plus de ${REUSE_LIMITS.valueChars} signes).`, { dataValue: d.referenceValue }));
    } else if (d.kind === 'document_changed') {
      lines.push(make('slot', t.slot, t.label, 'will', 'Valeur saisie dans le document d’origine, différente des données du projet.', { value, shown: value, dataValue: d.referenceValue }));
    } else if (d.kind === 'both_changed') {
      lines.push(make('slot', t.slot, t.label, 'differs', 'La valeur du document et les données du projet ont changé chacune de leur côté : à vous de choisir.', { value, shown: value, dataValue: d.referenceValue }));
    } else {
      lines.push(make('slot', t.slot, t.label, 'differs', 'Le document d’origine porte l’ancienne valeur : les données du projet ont changé depuis.', { value, shown: value, dataValue: d.referenceValue }));
    }
  }

  const typed = (d: Divergence) => d.kind === 'document_changed' || d.kind === 'both_changed';
  // Valeurs saisies sur une donnée du projet que le nouveau modèle ne relie pas : dites, jamais perdues sans ligne.
  for (const d of scalarDivs) {
    if (isProject(d.source) && typed(d) && !targetSources.has(d.source)) {
      lines.push(make('slot', `source:${d.slot}`, d.label, 'cannot', 'Le modèle choisi n’a pas de champ à remplir pour cette donnée.'));
    }
  }
  // Emplacements liés à un champ du document : le champ de l'élément fait foi.
  for (const d of scalarDivs) {
    if (isDocField(d.source) && typed(d)) {
      lines.push(
        make('slot', `doc:${d.slot}`, d.label, 'cannot', 'C’est un champ de ce document : la nouvelle version le relit dans sa fiche. Reportez-le d’abord avec « Reporter dans la donnée ».'),
      );
    }
  }
  // Listes : leurs lignes viennent des données du projet ; une ligne par liste modifiée.
  const listSlots = [...new Set(p.divergences.filter((d) => d.rowKey !== null).map((d) => d.slot))];
  for (const slot of listSlots) {
    const label = p.sourceBindings.find((b) => b.kind === 'list' && b.slot === slot)?.label ?? slot;
    lines.push(make('list', `list:${slot}`, label, 'cannot', 'Cette liste ne peut pas être reprise : ses lignes viennent des données du projet.'));
  }
  return { lines: capCarriable(lines, REUSE_LIMITS.values), notes: [] };
}

/** Applique les valeurs reprises au modèle de rendu : texte remplacé, `values` inchangé (il garde la donnée). */
export function applyCarriedValues(built: BuiltModel, carried: Record<string, string>): BuiltModel {
  const scalars = { ...built.model.scalars };
  const done = new Set<string>();
  for (const [slot, text] of Object.entries(carried)) {
    const cur = scalars[slot];
    if (!cur) continue;
    scalars[slot] = { label: cur.label, text };
    done.add(slot);
  }
  return {
    ...built,
    model: { ...built.model, scalars },
    missing: built.missing.filter((m) => !(m.rowKey === null && m.column === null && done.has(m.slot))),
  };
}

/* ------------------------------------------------------------------ Trace et phrases */

export type CarryOverValue = { key: string; label: string; kind: 'field' | 'slot' };

/** Cas 1 et 2 (B3) : le document d'origine est dans le même projet. */
export interface SameProjectTrace {
  /** Référence du document d'origine (jamais son titre ni le nom de son projet). */
  fromRef: string;
  fromVersion: number;
  /** Clé et libellé de chaque valeur reprise, jamais le texte de la valeur. */
  values: CarryOverValue[];
}

/**
 * Cas 3 (B4) : le document d'origine est dans un autre projet. Aucune référence, aucun titre, aucun nom : deux identifiants
 * opaques seulement, gardés pour revérifier une opération rejouée. Les libellés sont ceux des champs du projet cible.
 */
export interface OtherProjectTrace {
  kind: 'other_project';
  fromVersion: number;
  values: { key: string; label: string; kind: 'field' }[];
  source: { projectId: string; documentId: string };
}

export type CarryOverTrace = SameProjectTrace | OtherProjectTrace;

export const isOtherProjectTrace = (t: CarryOverTrace): t is OtherProjectTrace => 'kind' in t;

const REF_PATTERN = /^[\p{L}\p{N} ._-]+$/u;
const TRACE_KEYS = ['fromRef', 'fromVersion', 'values'];
const OTHER_TRACE_KEYS = ['kind', 'fromVersion', 'values', 'source'];
const SOURCE_KEYS = ['projectId', 'documentId'];
const ENTRY_KEYS = ['key', 'label', 'kind'];
const hasOnly = (o: Record<string, unknown>, keys: string[]) => Object.keys(o).every((k) => keys.includes(k)) && keys.every((k) => k in o);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function parseValues(values: unknown, fieldsOnly: boolean): CarryOverValue[] | null {
  if (!Array.isArray(values) || values.length < 1 || values.length > REUSE_LIMITS.values) return null;
  const out: CarryOverValue[] = [];
  for (const v of values) {
    if (!isObject(v) || !hasOnly(v, ENTRY_KEYS)) return null;
    if (typeof v.key !== 'string' || v.key.length < 1 || v.key.length > REUSE_LIMITS.keyChars) return null;
    if (typeof v.label !== 'string' || v.label.length < 1 || v.label.length > REUSE_LIMITS.labelChars) return null;
    if (v.kind !== 'field' && !(v.kind === 'slot' && !fieldsOnly)) return null;
    out.push({ key: v.key, label: v.label, kind: v.kind });
  }
  return out;
}

const validVersion = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 1_000_000;

/**
 * Garde stricte de la partie « reprise » d'un compte rendu reçu d'un autre poste (non validé par le contrat : enregistrement
 * libre). Rend la trace (forme de B3 ou forme du cas 3) ou `null` ; ne lève jamais.
 */
export function parseCarryOver(report: unknown): CarryOverTrace | null {
  if (!isObject(report) || !isObject(report.carryOver)) return null;
  const c = report.carryOver;
  if (hasOnly(c, OTHER_TRACE_KEYS)) {
    const { kind, fromVersion, values, source } = c;
    if (kind !== 'other_project' || !validVersion(fromVersion)) return null;
    if (!isObject(source) || !hasOnly(source, SOURCE_KEYS)) return null;
    const { projectId, documentId } = source;
    if (typeof projectId !== 'string' || typeof documentId !== 'string' || !UUID_PATTERN.test(projectId) || !UUID_PATTERN.test(documentId) || projectId === documentId) return null;
    const list = parseValues(values, true);
    if (!list) return null;
    return { kind: 'other_project', fromVersion, values: list as OtherProjectTrace['values'], source: { projectId, documentId } };
  }
  if (!hasOnly(c, TRACE_KEYS)) return null;
  const { fromRef, fromVersion, values } = c;
  if (typeof fromRef !== 'string' || fromRef.length < 1 || fromRef.length > REUSE_LIMITS.refChars || !REF_PATTERN.test(fromRef)) return null;
  if (!validVersion(fromVersion)) return null;
  const list = parseValues(values, false);
  if (!list) return null;
  return { fromRef, fromVersion, values: list };
}

const countText = (n: number) => plural(n, 'valeur reprise', 'valeurs reprises');

/** D'où viennent les valeurs, dans les phrases : un nom pour le même projet, une formule fixe pour un autre projet. */
const originText = (t: CarryOverTrace) => (isOtherProjectTrace(t) ? 'd’un document d’un autre projet de la même méthode' : `du document ${t.fromRef}`);

/** Ligne du compte rendu de génération (`notices`). */
export function carryOverSentence(t: CarryOverTrace): string {
  const shown = t.values.slice(0, REUSE_LIMITS.labelsInSentence).map((v) => v.label);
  const rest = t.values.length - shown.length;
  const labels = rest > 0 ? `${shown.join(', ')}, et ${plural(rest, 'autre', 'autres')}` : shown.join(', ');
  return `${countText(t.values.length)} ${originText(t)} (version ${t.fromVersion}) : ${labels}.`;
}

/** Fin de la phrase de l'événement « généré » : la même à l'origine et au rejeu. */
export function carryOverEventSuffix(t: CarryOverTrace): string {
  return ` — ${countText(t.values.length)} ${originText(t)} (version ${t.fromVersion})`;
}

/** Phrase d'ensemble du plan d'une reprise depuis un autre projet : ce qui n'est jamais repris. */
export const OTHER_PROJECT_NOTE = 'Seuls les champs du document sont repris : ni les données de l’autre projet, ni les valeurs saisies dans son fichier, ni les champs qui désignent un élément.';

export interface SourceRefusal {
  code: 'VALIDATION' | 'IMMUTABLE';
  message: string;
}

/**
 * Refus clairs d'une source d'un autre projet, **à n'appeler qu'après** la décision de lecture (ils disent des choses que
 * seul un lecteur du document peut apprendre). Ordre : document supprimé, projet supprimé (seulement si le projet porte
 * une date de suppression), méthode. Un projet clôturé ou archivé reste une source valide : la source n'est jamais écrite.
 */
export function checkOtherProjectSource(p: { targetMethodKey: string; sourceMethodKey: string; sourceProject: object; documentDeleted: boolean }): SourceRefusal | null {
  if (p.documentDeleted) return { code: 'IMMUTABLE', message: 'Le document d’origine a été supprimé : restaurez-le pour reprendre ses valeurs.' };
  if ((p.sourceProject as { deletedAt?: unknown }).deletedAt) return { code: 'IMMUTABLE', message: 'Le projet du document d’origine a été supprimé : restaurez-le pour reprendre ses valeurs.' };
  if (p.sourceMethodKey !== p.targetMethodKey) return { code: 'VALIDATION', message: 'Ce document appartient à un projet d’une autre méthode : la reprise entre méthodes différentes n’existe pas.' };
  return null;
}

/** Phrase quand la copie de travail du document a été modifiée hors de l'application et n'est pas encore enregistrée. */
export function unsavedCopySentence(nextVersion: number): string {
  return `Le fichier a été modifié hors de l’application : enregistrez-le d’abord (« Enregistrer comme version ${nextVersion} » dans le document), puis reprenez ses valeurs.`;
}

/** Phrase d'ensemble : modification non enregistrée du document d'origine (cas 2 et 3), le plan reste calculé. */
export const UNSAVED_SOURCE_NOTE = 'Modification non enregistrée du document d’origine : elle n’est pas reprise.';
