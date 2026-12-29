/**
 * Copier un document attendu, une réunion attendue ou une validation, et les renommer sur place dans le schéma (D-913, D-914). La copie suit
 * l'original dans la même étape, avec des identifiants neufs (ARB-I-12) : les règles et les demandes qui citent l'original ne la citent pas.
 */
import type { MethodDefinition } from '../contracts/method';
import { METHOD_WRITE_LIMITS } from '../domain/method-validation';
import { updateDeliverable } from './deliverable-editing';
import { copyLabel, renameStep } from './editing';
import { methodElementIds, newMethodElementId } from './ids';
import { updateMeeting } from './meeting-editing';
import type { MapItem } from './method-map';

type Copied = { def: MethodDefinition; item: MapItem } | { refused: string };

const GONE = 'Cet élément n’existe plus.';
const after = <T>(list: readonly T[], at: number, item: T): T[] => [...list.slice(0, at + 1), item, ...list.slice(at + 1)];

export function duplicateElement(def: MethodDefinition, item: MapItem): Copied {
  const taken = new Set(methodElementIds(def));
  if (item.kind === 'document') {
    const list = def.deliverables ?? [];
    const at = list.findIndex((d) => d.id === item.id);
    if (at < 0) return { refused: GONE };
    if (list.length >= METHOD_WRITE_LIMITS.deliverables) return { refused: 'La méthode compte déjà le plus grand nombre de documents attendus.' };
    const id = newMethodElementId('deliverable', taken);
    const copy = { ...structuredClone(list[at]!), id, label: copyLabel(list[at]!.label, list.map((d) => d.label)) };
    return { def: { ...def, deliverables: after(list, at, copy) }, item: { kind: 'document', id } };
  }
  if (item.kind === 'meeting') {
    const list = def.expectedMeetings ?? [];
    const at = list.findIndex((m) => m.id === item.id);
    if (at < 0) return { refused: GONE };
    if (list.length >= METHOD_WRITE_LIMITS.expectedMeetings) return { refused: 'La méthode compte déjà le plus grand nombre de réunions attendues.' };
    const id = newMethodElementId('meeting', taken);
    const copy = { ...structuredClone(list[at]!), id, label: copyLabel(list[at]!.label, list.map((m) => m.label)) };
    return { def: { ...def, expectedMeetings: after(list, at, copy) }, item: { kind: 'meeting', id } };
  }
  if (item.kind === 'point') {
    const list = def.phases.find((p) => p.key === item.step)?.points ?? [];
    const at = list.findIndex((p) => p.id === item.id);
    if (at < 0) return { refused: GONE };
    if (list.length >= METHOD_WRITE_LIMITS.pointsPerPhase) return { refused: `Une étape compte ${METHOD_WRITE_LIMITS.pointsPerPhase} points de validation au plus.` };
    const id = newMethodElementId('point', taken);
    taken.add(id);
    const source = structuredClone(list[at]!);
    const checks = source.checks.map((c) => {
      if (!c.id) return c;
      const fresh = newMethodElementId('check', taken);
      taken.add(fresh);
      return { ...c, id: fresh };
    });
    const copy = { ...source, id, checks, label: copyLabel(source.label, list.map((p) => p.label)) };
    return { def: { ...def, phases: def.phases.map((p) => (p.key === item.step ? { ...p, points: after(list, at, copy) } : p)) }, item: { kind: 'point', step: item.step, id } };
  }
  return { refused: 'Cette case ne se copie pas.' };
}

/** Le nom d'une case du schéma ; une case sans nom propre rend la méthode telle quelle. */
export function renameElement(def: MethodDefinition, item: MapItem, label: string): MethodDefinition {
  if (item.kind === 'step') return renameStep(def, item.key, label);
  if (item.kind === 'point') return { ...def, phases: def.phases.map((p) => (p.key === item.step ? { ...p, points: (p.points ?? []).map((x) => (x.id === item.id ? { ...x, label } : x)) } : p)) };
  if (item.kind !== 'document' && item.kind !== 'meeting') return def;
  const r = item.kind === 'document' ? updateDeliverable(def, item.id, { label }) : updateMeeting(def, item.id, { label });
  return 'def' in r ? r.def : def;
}

export const canDuplicate = (item: MapItem): boolean => item.kind === 'document' || item.kind === 'meeting' || item.kind === 'point';
