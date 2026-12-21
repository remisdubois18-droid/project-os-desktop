/**
 * D-378, constat SEC-N14 — sonde indépendante du masquage écrite par l'audit du 16/12 (formes de l'auditeur, non tirées
 * du corpus du dépôt ; personnes et coordonnées inventées), rejouée ici telle quelle. Avant D-378 : 26/26 dans le
 * périmètre annoncé, 1/12 hors périmètre. Après : identifiants (date de naissance annoncée, numéro de sécurité sociale,
 * plaque, numéro de poste) masqués, 5/12 hors périmètre. Restent en clair, par choix : les noms de trois lettres de la
 * liste (règle des quatre lettres confirmée par le propriétaire le 17/12/2026 ; surlignés à l'aperçu), les noms
 * inconnus sans civilité (surlignés à l'aperçu). Mentions de santé masquées depuis FDP-06 (audit du 21/12/2026) : 7/12.
 */
import { describe, expect, it } from 'vitest';
import { mesurer } from '../helpers/mesure-anonymisation';

const LISTE = { people: [['Jean Martin'], ['Sophie Bernard'], ['Hélène Dubois-Lefèvre'], ['Karim Benali'], ['Anne-Laure de La Fontaine'], ['Luc Roy']], amounts: [48500, 1250.5] };
type Cas = { id: string; perimetre: 'annoncé' | 'hors'; texte: string; attendus: [string, string][] };
const CAS: Cas[] = [
  // Dans le périmètre annoncé par D-344 : personnes de la liste sous d'autres écritures, coordonnées, montants.
  { id: 'a-initiale-apres', perimetre: 'annoncé', texte: 'Relecture confiée à MARTIN J. et à BERNARD S. avant vendredi.', attendus: [['personne', 'MARTIN'], ['personne', 'BERNARD']] },
  { id: 'a-parentheses', perimetre: 'annoncé', texte: 'Pilote : Martin (Jean) ; suppléante : Bernard (Sophie).', attendus: [['personne', 'Martin'], ['personne', 'Jean'], ['personne', 'Bernard'], ['personne', 'Sophie']] },
  { id: 'a-sans-accent', perimetre: 'annoncé', texte: 'Helene Dubois-Lefevre transmet le dossier a Karim BENALI.', attendus: [['personne', 'Helene'], ['personne', 'Dubois-Lefevre'], ['personne', 'Karim'], ['personne', 'BENALI']] },
  { id: 'a-particule', perimetre: 'annoncé', texte: 'Mme de La Fontaine préside ; Anne-Laure rédige le relevé.', attendus: [['personne', 'La Fontaine'], ['personne', 'Anne-Laure']] },
  { id: 'a-possessif', perimetre: 'annoncé', texte: 'Le service de Benali reprend l’action ; l’équipe Dubois-Lefèvre valide.', attendus: [['personne', 'Benali'], ['personne', 'Dubois-Lefèvre']] },
  { id: 'a-courriel', perimetre: 'annoncé', texte: 'Écrire à jean.martin+projets@structure-exemple.fr ou à S.BERNARD@VILLE-EXEMPLE.FR.', attendus: [['courriel', 'jean.martin+projets@structure-exemple.fr'], ['courriel', 'S.BERNARD@VILLE-EXEMPLE.FR']] },
  { id: 'a-telephones', perimetre: 'annoncé', texte: 'Joindre le 04.65.71.55.00, le 0465715500, le +33 (0)4 65 71 55 00 ou le 06-12-34-56-78.', attendus: [['téléphone', '04.65.71.55.00'], ['téléphone', '0465715500'], ['téléphone', '06-12-34-56-78']] },
  { id: 'a-iban', perimetre: 'annoncé', texte: 'RIB du prestataire : fr76 3000 6000 0112 3456 7890 189 (BIC AGRIFRPP).', attendus: [['IBAN', 'fr76 3000 6000 0112 3456 7890 189']] },
  { id: 'a-montants', perimetre: 'annoncé', texte: 'Budget de 48 500 € HT, dont 1 250,50 EUR de formation et 48,5 k€ engagés.', attendus: [['montant', '48 500 €'], ['montant', '1 250,50 EUR']] },
  { id: 'a-adresse', perimetre: 'annoncé', texte: 'Livraison au 12 bis, rue de la République, 01234 Exempleville, bâtiment C.', attendus: [['adresse', '12 bis, rue de la République']] },
  { id: 'a-civilite-inconnu', perimetre: 'annoncé', texte: 'Selon Mme Kowalczyk-Nguyen et M. O’Brien, le lot est conforme ; Kowalczyk-Nguyen signera.', attendus: [['personne', 'Kowalczyk-Nguyen'], ['personne', 'O’Brien']] },
  // Hors du périmètre annoncé (motifs) : ce qu'un vrai compte rendu contient aussi.
  { id: 'h-court', perimetre: 'hors', texte: 'Roy valide ; Luc relance le fournisseur.', attendus: [['personne', 'Roy'], ['personne', 'Luc']] },
  { id: 'h-inconnu-sans-civilite', perimetre: 'hors', texte: 'Tour de table : Nadège, Thibault et Fatoumata Diallo sont d’accord.', attendus: [['personne', 'Nadège'], ['personne', 'Thibault'], ['personne', 'Fatoumata Diallo']] },
  { id: 'h-identifiants', perimetre: 'hors', texte: 'Agent né le 14/03/1985, NIR 2 85 03 03 185 123 45, matricule A12345, véhicule AB-123-CD.', attendus: [['identifiant', '14/03/1985'], ['identifiant', '2 85 03 03 185 123 45'], ['identifiant', 'AB-123-CD']] },
  { id: 'h-sante', perimetre: 'hors', texte: 'Arrêt maladie de trois semaines pour le chef de projet du lot 2 (hospitalisation).', attendus: [['santé', 'Arrêt maladie'], ['santé', 'hospitalisation']] },
  { id: 'h-signature', perimetre: 'hors', texte: 'Cordialement,\nC. Benali — Direction des systèmes d’information — poste 4512', attendus: [['personne', 'Benali'], ['identifiant', 'poste 4512']] },
];

describe('sonde de l’audit du 16/12 (SEC-N14, D-378)', () => {
  const mesure = (perimetre: Cas['perimetre']) => mesurer(CAS.filter((c) => c.perimetre === perimetre).map((c) => ({ id: c.id, texte: c.texte, connus: LISTE, attendus: c.attendus as never })));

  it('périmètre annoncé : tout est masqué', () => {
    const m = mesure('annoncé');
    expect(m.fuites).toEqual([]);
    expect(m.masquees).toBe(26);
  });

  it('hors périmètre : identifiants et mentions de santé masqués ; ce qui reste en clair est connu et nommé', () => {
    const m = mesure('hors');
    // FDP-06 (audit du 21/12/2026) : les mentions de santé sont masquées (« Santé n ») : 7 sur 12, contre 5 avant.
    expect(m.masquees).toBe(7);
    expect(m.fuites.map((f) => f.valeur)).toEqual(['Roy', 'Luc', 'Nadège', 'Thibault', 'Fatoumata Diallo']);
  });
});
