/**
 * Chantier BAO-12 — jeux d'essai : méthode d'essai (méthode simple 1.3.0 + exemple recommandé des parties prenantes) et
 * fabrique d'éléments. **Noms fictifs seulement** (aucune personne réelle, aucune coordonnée).
 */
import type { Item } from '../../../src/core/contracts/entities';
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { simpleMethod_1_3_0 } from '../../../src/core/methods/builtin';
import { withRecommendedStakeholders } from '../../../src/core/stakeholders';

/** Noms fictifs des essais. */
export const NOMS = {
  claire: 'Claire Vasselin-Moreau',
  octave: 'Octave Lemarchand',
  ines: 'Inès Rochebrune',
} as const;

export function methodeEssai(key = 'test.parties', name = 'Méthode de test parties prenantes'): MethodDefinition {
  return withRecommendedStakeholders({ ...structuredClone(simpleMethod_1_3_0), key, version: '1.0.0', name });
}

let seq = 0;
export function element(typeKey: string, title: string, fields: Record<string, unknown> = {}, extra: Partial<Item> = {}): Item {
  seq++;
  return {
    id: `id-${seq}`,
    projectId: 'p',
    typeKey,
    ref: `X-${seq}`,
    title,
    state: null,
    fields,
    phase: null,
    origin: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
    ...extra,
  } as Item;
}

export const partie = (title: string, fields: Record<string, unknown> = {}, extra: Partial<Item> = {}): Item => element('partie_prenante', title, fields, extra);
