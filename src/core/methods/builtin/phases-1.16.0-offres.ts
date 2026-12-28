/** Méthode fournie « par phases » 1.16.0 : motif du choix d'une offre (D-798). Même champ que l'exemple du Studio, écrit ici en toutes lettres. */
import type { FieldDef } from '../../contracts/method';

export const DEVIS_CHAMPS: FieldDef[] = [{ key: 'motif_choix', label: 'Motif du choix', type: 'longtext', description: 'Pourquoi cette offre est retenue ou écartée.' }];
export const DEVIS_REGLAGE = { choiceReasonField: 'motif_choix' };
