/**
 * Chantier BAO-12 — droit de créer un élément dans le projet (`items.create`) ; V1 locale sans comptes ni droits (D-428) : toujours
 * acquis sur un projet modifiable. Les boutons de création du registre des parties
 * prenantes, de la reprise et du plan de communication (onglet « Communications », audit US-020) en dépendent (`creationOffer`) : refusé → pas de bouton, et la raison est dite ; « selon l'élément » → bouton
 * offert avec un avertissement (un rôle limité au type « Partie prenante » doit pouvoir créer).
 */
import type { CreationOffer } from '../../core/stakeholders';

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
