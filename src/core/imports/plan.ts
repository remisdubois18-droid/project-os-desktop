/**
 * Plan d'import (UC-06), calcul pur : correspondances, conversion ligne par ligne, rapprochement avec les objets
 * existants, doublons dans le fichier, décisions proposées puis retenues. Le backend complète ce plan en rejouant
 * les écritures du noyau dans une transaction annulée (contrôles bloquants, conditions de transition) avant
 * de le présenter : c'est ce plan, confirmé par un humain, qui est exécuté.
 */
import type {
  ImportColumn,
  ImportDecision,
  ImportRowPreview,
  ImportSettings,
  ImportTargetOption,
  ImportValueChoice,
} from '../contracts/api/imports';
import { IMPORT_MAX_ROWS } from '../contracts/api/imports';
import type { FieldValue, FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { jsonEqual } from '../domain/canonical';
import { displayValue } from '../domain/fields';
import { findState, findWorkflow } from '../domain/method-model';
import { autoMatch, convertCell, normalizeLabel, resolveChoice, splitMulti } from './convert';
import type { CsvTable } from './csv';
import { importTargets, statePath, suggestMapping } from './mapping';

export interface PlanInput {
  table: CsvTable;
  def: MethodDefinition;
  type: ObjectTypeDef;
  /** Objets non supprimés du projet (tous types : références ; type importé : rapprochement). */
  existing: Item[];
  /** Phase courante du projet (phase par défaut d'un objet créé), `null` sinon. */
  currentPhase: string | null;
  settings: ImportSettings;
  fileName: string;
}

/** Ligne planifiée : aperçu + ce que l'exécution doit écrire. */
export interface PlannedRow extends ImportRowPreview {
  /** Titre à écrire (`null` = inchangé pour une mise à jour). */
  titleValue: string | null;
  /** Champs à écrire (colonnes associées, cellules non vides ; choix « laisser vide » = `null`). */
  patch: FieldValues;
  /** États successifs à parcourir par le workflow (vide = aucun changement de statut). */
  statePath: string[];
  /** Phase à écrire (`undefined` = défaut du noyau à la création, inchangée en mise à jour). */
  phaseValue: string | null | undefined;
  /** Libellé de provenance : fichier, ligne et référence d'origine. */
  sourceLabel: string;
}

export interface Plan {
  columns: ImportColumn[];
  targets: ImportTargetOption[];
  valueChoices: ImportValueChoice[];
  rows: PlannedRow[];
  problems: string[];
}

const CHOICE_KINDS = new Set(['state', 'phase']);

function targetValues(t: ImportTargetOption): { key: string; label: string }[] {
  return t.values;
}

function isChoiceTarget(t: ImportTargetOption): boolean {
  return CHOICE_KINDS.has(t.kind) || t.fieldType === 'enum' || t.fieldType === 'multienum';
}

export function buildPlan(input: PlanInput): Plan {
  const { table, def, type, settings } = input;
  const targets = importTargets(def, type);
  const targetByKey = new Map(targets.map((t) => [t.key, t]));
  const suggested = suggestMapping(table.headers, targets);
  const problems: string[] = [];

  let mapping = suggested;
  if (settings.mapping) {
    if (settings.mapping.length !== table.headers.length) {
      problems.push(`Les correspondances fournies (${settings.mapping.length}) ne correspondent pas aux ${table.headers.length} colonnes du fichier : elles ont été proposées à nouveau.`);
    } else {
      mapping = settings.mapping;
    }
  }
  mapping = mapping.map((m) => {
    if (m !== '' && !targetByKey.has(m)) {
      problems.push(`Cible inconnue pour le type « ${type.label} » : ${m}.`);
      return '';
    }
    return m;
  });
  const counts = new Map<string, number>();
  for (const m of mapping) if (m) counts.set(m, (counts.get(m) ?? 0) + 1);
  for (const [m, n] of counts) if (n > 1) problems.push(`« ${targetByKey.get(m)!.label} » est associé à ${n} colonnes : gardez-en une seule.`);
  if (!mapping.includes('title') && !mapping.includes('ref')) {
    problems.push('Associez une colonne au titre (ou, pour des mises à jour seulement, à la référence).');
  }
  if (table.headers.length === 0) problems.push('Le fichier est vide : aucune ligne d’en-tête.');
  else if (table.rows.length === 0) problems.push('Le fichier ne contient aucune ligne de données après l’en-tête.');
  if (table.rows.length > IMPORT_MAX_ROWS) problems.push(`Le fichier contient ${table.rows.length} lignes : la limite est de ${IMPORT_MAX_ROWS} par import.`);

  const columns: ImportColumn[] = table.headers.map((header, index) => ({
    index,
    header,
    target: mapping[index] ?? '',
    suggested: suggested[index] ?? '',
    samples: table.rows
      .map((r) => r.cells[index]!.trim())
      .filter((v) => v !== '')
      .slice(0, 3),
  }));
  const col = (key: string) => mapping.indexOf(key);

  /* ---------------------------------------------- Correspondances de valeurs (états, phases, options) */
  const valueChoices: ImportValueChoice[] = [];
  const choiceIndex = new Map<string, ImportValueChoice>();
  mapping.forEach((key, index) => {
    const t = targetByKey.get(key);
    if (!t || !isChoiceTarget(t)) return;
    const human = settings.valueMappings?.[key];
    for (const r of table.rows) {
      const cell = r.cells[index]!.trim();
      if (!cell) continue;
      const parts = t.fieldType === 'multienum' ? splitMulti(cell) : [cell];
      for (const raw of parts) {
        const id = `${key}\u0000${raw}`;
        let choice = choiceIndex.get(id);
        if (!choice) {
          const automatic = autoMatch(targetValues(t), raw);
          const resolved = resolveChoice(targetValues(t), raw, human);
          choice = { target: key, targetLabel: t.label, raw, count: 0, mappedTo: resolved === undefined ? null : (resolved ?? ''), automatic, candidates: targetValues(t) };
          choiceIndex.set(id, choice);
          if (valueChoices.length < 1000) valueChoices.push(choice);
        }
        choice.count++;
      }
    }
  });

  /* ------------------------------------------------------------------------------ Objets existants */
  const typeItems = input.existing.filter((i) => i.typeKey === type.key && !i.deletedAt);
  const byRef = new Map(input.existing.filter((i) => !i.deletedAt).map((i) => [i.ref.toUpperCase(), i]));
  const byTitle = new Map<string, Item[]>();
  for (const it of typeItems) {
    const k = normalizeLabel(it.title);
    byTitle.set(k, [...(byTitle.get(k) ?? []), it]);
  }
  const lookupRef = (ref: string) => {
    const it = byRef.get(ref.trim().toUpperCase());
    return it ? { id: it.id, typeKey: it.typeKey } : null;
  };
  const refLabel = (id: FieldValue | undefined): string => {
    if (typeof id !== 'string') return '';
    return input.existing.find((i) => i.id === id)?.ref ?? id;
  };

  const workflow = findWorkflow(def, type.key);
  const refSeen = new Map<string, number>(); // référence → première ligne
  const titleSeen = new Map<string, { line: number; ref: string | null }>(); // titre → première ligne
  const claimed = new Map<string, number>(); // objet rapproché → ligne

  const rows: PlannedRow[] = table.rows.map((r, index) => {
    const errors: { column: string | null; message: string }[] = [];
    const warnings: string[] = [];
    if (r.issue) errors.push({ column: null, message: r.issue });
    const cells: ImportRowPreview['cells'] = [];
    const patch: FieldValues = {};
    let titleValue: string | null = null;
    let refValue: string | null = null;
    let stateKey: string | null | undefined;
    let phaseValue: string | null | undefined;

    mapping.forEach((key, ci) => {
      if (!key) return;
      const t = targetByKey.get(key)!;
      const raw = r.cells[ci]!;
      const trimmed = raw.trim();
      const header = table.headers[ci]!;
      if (t.kind === 'title') {
        if (trimmed.length > 500) errors.push({ column: header, message: 'Le titre dépasse 500 caractères.' });
        else if (trimmed) titleValue = trimmed;
        cells.push({ target: key, label: t.label, raw, display: trimmed });
      } else if (t.kind === 'ref') {
        refValue = trimmed || null;
        cells.push({ target: key, label: t.label, raw, display: trimmed });
      } else if (t.kind === 'state' || t.kind === 'phase') {
        if (!trimmed) {
          cells.push({ target: key, label: t.label, raw, display: '' });
          return;
        }
        const resolved = resolveChoice(t.values, trimmed, settings.valueMappings?.[key]);
        if (resolved === undefined) {
          errors.push({ column: header, message: `${t.label} inconnu(e) : « ${trimmed} » (valeurs : ${t.values.map((v) => v.label).join(', ')}). Choisissez une correspondance.` });
          cells.push({ target: key, label: t.label, raw, display: '' });
          return;
        }
        const label = t.values.find((v) => v.key === resolved)?.label ?? '';
        if (t.kind === 'state') stateKey = resolved;
        else phaseValue = resolved;
        cells.push({ target: key, label: t.label, raw, display: label });
      } else {
        const f = type.fields.find((x) => `field:${x.key}` === key)!;
        const c = convertCell(f, raw, { valueMap: settings.valueMappings?.[key], lookupRef });
        // La colonne est indiquée à part : le libellé du champ en tête du message serait redondant.
        if (c.error) errors.push({ column: header, message: c.error.replace(`« ${f.label} » : `, '') });
        else if (c.value !== null) patch[f.key] = c.value;
        else if (trimmed && (f.type === 'enum' || f.type === 'multienum')) patch[f.key] = null; // « laisser vide » choisi
        cells.push({ target: key, label: t.label, raw, display: f.type === 'reference' ? refLabel(c.value) : c.display });
      }
    });

    /* --------------------------------------------------------------------------- Rapprochement */
    let match: ImportRowPreview['match'] = null;
    let ambiguous: ImportRowPreview['ambiguous'] = [];
    const rv = refValue as string | null;
    const tv = titleValue as string | null;
    if (rv) {
      const it = byRef.get(rv.toUpperCase());
      if (it && it.typeKey === type.key) match = { itemId: it.id, ref: it.ref, title: it.title, by: 'ref' };
      else if (it) warnings.push(`La référence « ${rv} » désigne un élément d’un autre type (${it.ref} « ${it.title} ») : pas de rapprochement par référence.`);
    }
    if (!match && tv) {
      const same = byTitle.get(normalizeLabel(tv)) ?? [];
      if (same.length === 1) match = { itemId: same[0]!.id, ref: same[0]!.ref, title: same[0]!.title, by: 'title' };
      else if (same.length > 1) {
        ambiguous = same.map((i) => ({ itemId: i.id, ref: i.ref, title: i.title }));
        warnings.push(`${same.length} objets portent déjà ce titre (${same.map((i) => i.ref).join(', ')}) : aucun rapprochement proposé.`);
      }
    }
    if (rv && !match) {
      warnings.push(`Référence « ${rv} » absente du projet : l’objet reçoit une référence du projet, « ${rv} » est gardée dans sa provenance.`);
    }

    /* --------------------------------------------------------------------------------- Doublons */
    // Même référence ; ou même titre, sauf si les deux lignes portent des références différentes (simple alerte).
    let duplicateOf: number | null = null;
    if (rv) {
      const first = refSeen.get(normalizeLabel(rv));
      if (first !== undefined) {
        duplicateOf = first;
        warnings.push(`Doublon de la ligne ${first} (même référence).`);
      } else refSeen.set(normalizeLabel(rv), r.line);
    }
    if (duplicateOf === null && tv) {
      const first = titleSeen.get(normalizeLabel(tv));
      if (!first) titleSeen.set(normalizeLabel(tv), { line: r.line, ref: rv ? normalizeLabel(rv) : null });
      else if (first.ref && rv && first.ref !== normalizeLabel(rv)) {
        warnings.push(`Même titre que la ligne ${first.line}, avec une autre référence : vérifiez qu’il ne s’agit pas d’un doublon.`);
      } else {
        duplicateOf = first.line;
        warnings.push(`Doublon de la ligne ${first.line} (même titre).`);
      }
    }
    if (match && duplicateOf === null) {
      const other = claimed.get(match.itemId);
      if (other !== undefined) {
        duplicateOf = other;
        warnings.push(`La ligne ${other} est déjà rapprochée de ${match.ref} : doublon probable.`);
      } else claimed.set(match.itemId, r.line);
    }

    /* ------------------------------------------------------------------------------- Décisions */
    const allowed: ImportDecision[] = [];
    if (errors.length === 0) {
      if (match) allowed.push('update');
      if (tv) allowed.push('create');
      if (allowed.length === 0) errors.push({ column: null, message: rv ? 'Titre vide et référence introuvable : la ligne ne peut ni créer ni mettre à jour un objet.' : 'Titre vide : la ligne ne peut pas créer d’objet.' });
      else allowed.push('skip');
    }
    const proposed: ImportDecision | null = errors.length ? null : duplicateOf !== null ? 'skip' : match ? 'update' : 'create';
    const requested = settings.decisions?.[String(index)];
    const decision: ImportDecision | null = errors.length ? null : requested && allowed.includes(requested) ? requested : proposed;

    /* -------------------------------------------------------- Statut visé et changements prévus */
    let path: string[] = [];
    let state: ImportRowPreview['state'] = null;
    const changes: ImportRowPreview['changes'] = [];
    const current = match ? typeItems.find((i) => i.id === match!.itemId) ?? null : null;
    if (workflow && decision && decision !== 'skip') {
      const from = decision === 'update' && current ? current.state : workflow.initial;
      const to = stateKey ?? (decision === 'create' ? workflow.initial : from);
      if (to) {
        const p = statePath(workflow, from, to);
        if (p === null) {
          errors.push({
            column: null,
            message: `Le statut « ${findState(workflow, to)?.label ?? to} » n’est pas atteignable depuis « ${findState(workflow, from)?.label ?? from} » selon le workflow.`,
          });
        } else {
          path = p;
          state = { key: to, label: findState(workflow, to)?.label ?? to, steps: p.map((k) => findState(workflow, k)?.label ?? k) };
        }
      }
    }
    if (decision === 'update' && current) {
      // Rapprochement par titre : titres identiques après normalisation, le titre existant est conservé.
      if (match!.by === 'title') titleValue = null;
      if (titleValue !== null && titleValue !== current.title) changes.push({ label: 'Titre', before: current.title, after: titleValue });
      for (const [k, v] of Object.entries(patch)) {
        if (jsonEqual(current.fields[k] ?? null, v)) {
          delete patch[k];
          continue;
        }
        const f = type.fields.find((x) => x.key === k);
        const show = (x: FieldValue | undefined) => (f?.type === 'reference' ? refLabel(x) : displayValue(f, x ?? null));
        changes.push({ label: f?.label ?? k, before: show(current.fields[k]), after: show(v) });
      }
      if (path.length) changes.push({ label: 'Statut', before: findState(workflow, current.state)?.label ?? '', after: state?.label ?? '' });
      if (phaseValue !== undefined && phaseValue !== current.phase) {
        changes.push({ label: 'Phase', before: def.phases.find((p) => p.key === current.phase)?.label ?? '', after: def.phases.find((p) => p.key === phaseValue)?.label ?? '' });
      } else if (phaseValue === current.phase) phaseValue = undefined;
    }

    const finalDecision = errors.length ? null : decision;
    const status: ImportRowPreview['status'] = errors.length
      ? 'error'
      : finalDecision === 'skip'
        ? 'skip'
        : finalDecision === 'create'
          ? 'create'
          : changes.length
            ? 'update'
            : 'unchanged';
    // Réponse H-5 : une décision qui arrive dans un état terminé est signalée et demandera une confirmation distincte.
    const decisionTaken =
      (status === 'create' || (status === 'update' && path.length > 0)) &&
      type.traits.includes('decision') &&
      !!state &&
      findState(workflow, state.key)?.category === 'done';
    if (decisionTaken) warnings.push(`Décision importée comme prise (statut « ${state!.label} ») : confirmation distincte demandée avant l’import.`);
    const sourceLabel = `${input.fileName}, ligne ${r.line}${rv && !(match && match.by === 'ref') ? ` (référence d’origine « ${rv} »)` : ''}`;
    return {
      index,
      line: r.line,
      title: titleValue ?? current?.title ?? '',
      status,
      proposed: errors.length ? null : proposed,
      decision: finalDecision,
      allowed: errors.length ? [] : allowed,
      match,
      ambiguous,
      duplicateOf,
      cells,
      state,
      changes,
      errors,
      warnings,
      decisionTaken,
      titleValue: finalDecision === 'update' && titleValue === current?.title ? null : titleValue,
      patch,
      statePath: path,
      phaseValue,
      sourceLabel,
    };
  });

  return { columns, targets, valueChoices, rows, problems };
}

/** Compte des lignes par statut. */
export function countStatuses(rows: { status: ImportRowPreview['status'] }[]): Record<ImportRowPreview['status'], number> {
  const counts = { create: 0, update: 0, unchanged: 0, skip: 0, error: 0 };
  for (const r of rows) counts[r.status]++;
  return counts;
}

/** Aperçu public d'une ligne planifiée (sans les données d'exécution). */
export function toPreviewRow(r: PlannedRow): ImportRowPreview {
  const { titleValue: _t, patch: _p, statePath: _s, phaseValue: _ph, sourceLabel: _l, ...preview } = r;
  return preview;
}
