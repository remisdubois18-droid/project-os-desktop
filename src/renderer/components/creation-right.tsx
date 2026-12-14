/**
 * Chantier BAO-12 — droit de créer un élément dans le projet (`items.create`), lu **sans trace** (`decisionFor` : aperçu des
 * droits, aucun appel « pour voir ») avec le compte pour lequel il a été décidé. Les boutons de création du registre des parties
 * prenantes, de la reprise et du plan de communication (onglet « Communications », audit US-020) en dépendent (`creationOffer`) : refusé → pas de bouton, et la raison est dite ; « selon l'élément » → bouton
 * offert avec un avertissement (un rôle limité au type « Partie prenante » doit pouvoir créer).
 */
import type { CreationOffer } from '../../core/stakeholders';
import { useQuery } from '../api/hooks';
import { decisionFor, type Decision } from './permissions';

/** `undefined` tant que le droit n'est pas lu (aucun bouton de création n'est alors montré). */
export function useCreationRight(projectId: string): Decision | undefined {
  return useQuery(() => decisionFor('items.create', projectId), [projectId]).data;
}

export function CreationNotice({ offer }: { offer: CreationOffer }) {
  if (offer.notice === 'no-right') {
    return (
      <p className="small muted" role="status" data-stk="creation-refusee">
        Vous n’avez pas le droit de créer un élément dans ce projet : rien ne peut être ajouté ici.
      </p>
    );
  }
  if (offer.notice === 'by-type') {
    return (
      <p className="small muted" role="status" data-stk="creation-selon-type">
        Vos droits de création dépendent du type d’élément : l’enregistrement peut être refusé, et un refus est inscrit au Journal.
      </p>
    );
  }
  return null;
}
