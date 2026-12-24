/** Choix proposés pour la portée d'un accord : portées admises par la permission, types d'élément lus dans les méthodes des projets. */
import type { ExtensionScope } from '../../../core/contracts/api/extensions';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { readsAndSends } from '../../../core/extensions/permissions';
import { call } from '../../api/client';

type ScopeKind = ExtensionScope['kind'];

/** Vrai si cette permission ne s'accorde que pour un seul projet : lecture d'une extension reliée au réseau (FDP-12). */
export const isOneProjectRead = (permission: string, requested: readonly string[]): boolean => permission === 'data.read' && readsAndSends(requested);

/** Portées admises : un panneau s'affiche dans l'accueil ou dans un projet ; une lecture reliée au réseau ne porte que sur un projet. */
export function scopeKinds(permission: string, requested: readonly string[]): readonly ScopeKind[] {
  if (permission === 'ui.panel') return ['project', 'workspace'];
  return isOneProjectRead(permission, requested) ? ['project', 'type', 'object'] : ['project', 'type', 'object', 'workspace'];
}

export interface TypeChoice {
  key: string;
  label: string;
}

/**
 * Types d'élément d'un projet, ou de tous les projets (`projectId` vide), par nom. Deux types de même nom dans des méthodes différentes sont
 * départagés par le nom de leur méthode.
 */
export async function typeChoices(projects: readonly ProjectSummary[], projectId: string): Promise<TypeChoice[]> {
  const used = new Map(projects.filter((p) => !projectId || p.id === projectId).map((p) => [`${p.methodKey}@${p.methodVersion}`, { key: p.methodKey, version: p.methodVersion }]));
  const methods = await Promise.all([...used.values()].map((ref) => call('methods.get', ref)));
  const found = new Map<string, { label: string; methods: Set<string> }>();
  for (const m of methods) {
    for (const t of m.definition.objectTypes) {
      const known = found.get(t.key) ?? { label: t.label, methods: new Set<string>() };
      known.methods.add(m.name);
      found.set(t.key, known);
    }
  }
  const all = [...found].map(([key, t]) => ({ key, label: t.label, from: [...t.methods].join(', ') }));
  return all
    .map(({ key, label, from }) => ({ key, label: all.some((o) => o.key !== key && o.label === label) ? `${label} (${from})` : label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
}
