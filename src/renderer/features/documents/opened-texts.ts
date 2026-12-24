/** Phrases de « Ouvert par » (D-538). */
import type { OpenedDocument } from '../../../core/contracts/api/documents-open';

const people = (names: readonly string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : names[0]!);

/** Dans la liste des documents. */
export function openedLabel({ names, where }: OpenedDocument): string {
  if (names.length === 0) return 'Ouvert ailleurs';
  return `${where === 'program' ? 'Ouvert par' : 'Modifié en ce moment par'} ${people(names)}`;
}

/** En tête de la page du document. */
export function openedNotice(o: OpenedDocument): string {
  const head = o.names.length === 0 ? 'Ce document est ouvert dans un autre logiciel, ici ou chez un collègue.' : `Ce document est ${o.where === 'program' ? 'ouvert' : 'en cours de modification'} par ${people(o.names)}.`;
  return `${head} Mieux vaut attendre qu’il soit libre avant de le modifier.`;
}
