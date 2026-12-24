/**
 * Rendu sans navigateur de la Frise et du Calendrier d'un projet (relecture du Planning) : éléments d'exemple de la méthode simple, et contexte
 * de projet au plus simple. Les modules remplacés le sont dans chaque essai (`vi.mock` ne se partage pas).
 */
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin/simple';

export const def = structuredClone(simpleMethod) as MethodDefinition;

/** Action du projet d'exemple : référence, début et échéance facultatifs. */
export const action = (ref: string, debut: string | null, echeance: string | null, extra: Partial<Item> = {}): Item =>
  ({ id: ref, projectId: 'p1', typeKey: 'action', ref, title: `Titre ${ref}`, state: 'a_faire', rev: 1, deletedAt: null, fields: { ...(debut ? { debut } : {}), ...(echeance ? { echeance } : {}) }, ...extra }) as unknown as Item;

export const context = (items: Item[], method: MethodDefinition = def, project: object = {}) =>
  ({ project: { id: 'p1', name: 'Projet d’essai', status: 'active', rev: 1, fields: {}, methodKey: method.key, methodVersion: method.version, ...project }, method: { definition: method }, items, openItem: () => undefined, openTab: () => undefined }) as never;

/** Case du calendrier au jour `iso`. */
export const cell = (html: string, iso: string): string => html.split(`data-date="${iso}"`)[1]!.split('</td>')[0]!;
