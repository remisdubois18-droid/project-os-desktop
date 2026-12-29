/**
 * Corpus de référence du masquage avant envoi à une IA (D-344, US-050, constat SEC-08 de l'audit du 2026-12-11).
 *
 * Chaque cas porte un texte, ce que le poste sait (liste des personnes, montants du projet) et les **valeurs à masquer**
 * avec leur genre. Une valeur attendue compte une fois par apparition dans le texte (en mots entiers) ; elle n'est
 * masquée que si **chaque lettre et chaque chiffre** de l'apparition est sous une étiquette.
 *
 * Trois parties :
 * - `CORPUS` : périmètre du masquage (noms de la liste sous toutes leurs écritures, noms annoncés par une civilité,
 *   courriels, téléphones, IBAN, montants, adresses postales) ; rappel exigé ≥ 99 % ;
 * - `HORS_PORTEE` : ce que des motifs ne peuvent pas reconnaître (nom inconnu sans civilité, faute de frappe, surnom,
 *   nom seul de moins de quatre lettres, numéro de sécurité sociale) ; rappel **mesuré et publié**, sans seuil ;
 * - `NEUTRES` : textes sans donnée personnelle ; rien ne doit y être masqué (sur-masquage).
 *
 * Toutes les personnes, adresses et coordonnées sont inventées.
 */
import type { KnownData } from '../../../src/core/providers/anonymize';

export type Genre = 'personne' | 'courriel' | 'téléphone' | 'IBAN' | 'montant' | 'adresse' | 'identifiant' | 'santé' | 'secret';

export interface CasCorpus {
  id: string;
  texte: string;
  connus: KnownData;
  attendus: readonly (readonly [Genre, string])[];
}

/** Une personne de la liste : son écriture enregistrée, son prénom et son nom de famille. */
interface Fiche {
  inscrit: string;
  prenom: string;
  nom: string;
  autres?: string[];
}

const FICHES: readonly Fiche[] = [
  { inscrit: 'Jean Martin', prenom: 'Jean', nom: 'Martin' },
  { inscrit: 'Sophie Bernard', prenom: 'Sophie', nom: 'Bernard' },
  { inscrit: 'Hélène Dubois-Lefèvre', prenom: 'Hélène', nom: 'Dubois-Lefèvre' },
  { inscrit: 'Jean-Pierre Moreau', prenom: 'Jean-Pierre', nom: 'Moreau', autres: ['JP Moreau'] },
  { inscrit: 'Marie-Claire de La Tour', prenom: 'Marie-Claire', nom: 'de La Tour' },
  { inscrit: 'Thomas N’Diaye', prenom: 'Thomas', nom: 'N’Diaye' },
  { inscrit: 'Chloé Lambert', prenom: 'Chloé', nom: 'Lambert' },
  { inscrit: 'François Petit', prenom: 'François', nom: 'Petit' },
  { inscrit: 'Isabelle Roux', prenom: 'Isabelle', nom: 'Roux' },
  { inscrit: 'Karim Benali', prenom: 'Karim', nom: 'Benali' },
  { inscrit: 'NGUYEN Van Minh', prenom: 'Van Minh', nom: 'NGUYEN' },
  { inscrit: 'Olivier Garnier', prenom: 'Olivier', nom: 'Garnier' },
  { inscrit: 'Amandine Faure', prenom: 'Amandine', nom: 'Faure' },
  { inscrit: 'Mathieu Girard', prenom: 'Mathieu', nom: 'Girard' },
  { inscrit: 'Nathalie Chevalier', prenom: 'Nathalie', nom: 'Chevalier' },
  { inscrit: 'Julien Leroy', prenom: 'Julien', nom: 'Leroy' },
  { inscrit: 'Camille Mercier', prenom: 'Camille', nom: 'Mercier' },
  { inscrit: 'Yasmine El Amrani', prenom: 'Yasmine', nom: 'El Amrani' },
  { inscrit: 'Patrick O’Brien', prenom: 'Patrick', nom: 'O’Brien' },
  { inscrit: 'Élodie Rousseau', prenom: 'Élodie', nom: 'Rousseau' },
  { inscrit: 'Bruno Lefebvre', prenom: 'Bruno', nom: 'Lefebvre' },
  { inscrit: 'Agnès Blanc', prenom: 'Agnès', nom: 'Blanc' },
  // Cas de l'audit : nom avant prénom, sans marque.
  { inscrit: 'Martin Jean', prenom: 'Jean', nom: 'Martin' },
  { inscrit: 'DUPUIS Claire', prenom: 'Claire', nom: 'DUPUIS' },
  { inscrit: 'Fabre, Louis', prenom: 'Louis', nom: 'Fabre' },
  { inscrit: 'Paul Roy', prenom: 'Paul', nom: 'Roy' },
  { inscrit: 'Léa Fontaine', prenom: 'Léa', nom: 'Fontaine' },
  { inscrit: 'Gaëlle Le Gall', prenom: 'Gaëlle', nom: 'Le Gall' },
];

/** Liste des personnes telle que le poste la passe au masquage (un groupe par personne, son nom d'abord). */
export const LISTE: KnownData = { people: FICHES.map((f) => [f.inscrit, ...(f.autres ?? [])]), amounts: [48000, 1250.5] };

const lettres = (s: string) => (s.match(/\p{L}/gu) ?? []).length;
const sansAccent = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
/** Règle du propriétaire (2026-11-19) : un nom seul n'est masqué qu'à partir de quatre lettres. */
const seulMasquable = (s: string) => lettres(s.replace(/^(?:de|du|des|le|la|el|o’|n’)\s*/iu, '')) >= 4;

const PHRASES: readonly ((x: string) => string)[] = [
  (x) => `Compte rendu : ${x} présente l’avancement du lot 2.`,
  (x) => `Action confiée à ${x}, échéance à la fin du mois.`,
  (x) => `Le comité valide la proposition de ${x} sur le planning.`,
  (x) => `${x} relancera le fournisseur avant la prochaine réunion.`,
  (x) => `Absents excusés : ${x} et le service financier.`,
  (x) => `Selon ${x}, la recette peut démarrer lundi.`,
  (x) => `Point bloquant remonté par ${x} (accès au serveur de test).`,
  (x) => `Décision : ${x} pilote la reprise des données.`,
];

/** Écritures d'un nom de la liste dans un texte : entier, capitales, ordre inversé, virgule, nom ou prénom seul, sans accents. */
function ecritures(f: Fiche): string[] {
  const out = [f.inscrit, f.inscrit.toUpperCase(), `${f.nom.toUpperCase()} ${f.prenom}`, `${f.nom}, ${f.prenom}`, sansAccent(`${f.prenom} ${f.nom}`).toLowerCase()];
  if (seulMasquable(f.nom)) out.push(f.nom);
  if (seulMasquable(f.prenom)) out.push(f.prenom);
  return [...new Set(out)];
}

const noms: CasCorpus[] = FICHES.flatMap((f, i) =>
  ecritures(f).map((x, j) => ({ id: `nom-${i + 1}-${j + 1}`, texte: PHRASES[(i + j) % PHRASES.length]!(x), connus: LISTE, attendus: [['personne', x]] as const })),
);

const AUCUN: KnownData = { people: [], amounts: [] };
const motif = (prefixe: string, genre: Genre, valeurs: readonly string[], phrase: (x: string) => string, connus: KnownData = AUCUN): CasCorpus[] =>
  valeurs.map((v, i) => ({ id: `${prefixe}-${i + 1}`, texte: phrase(v), connus, attendus: [[genre, v]] as const }));

const courriels = motif(
  'courriel',
  'courriel',
  [
    'jean.martin@maison-exemple.fr',
    'contact+projet@exemple.org',
    'hélène.dubois@société-modèle.example',
    'S.BERNARD@EXEMPLE.COM',
    'k.benali@sous.domaine.exemple.fr',
    'prenom_nom@exemple.net',
    'a.b-c@exemple.io',
    'support@prestataire.example',
    'dsi.projets@agglo.example',
    'o.garnier@exemple.fr',
  ],
  (x) => `Merci d’écrire à ${x} pour obtenir les accès.`,
);

const telephones = motif(
  'telephone',
  'téléphone',
  ['06 12 34 56 78', '06.12.34.56.78', '0612345678', '06-12-34-56-78', '+33 6 12 34 56 78', '+33 (0)6 12 34 56 78', '0033 6 12 34 56 78', '04 65 71 55 00', '0 800 123 456', '+44 20 7946 0958', '+1 (555) 123-4567', '+32 2 555 12 12'],
  (x) => `Joignable au ${x} en cas d’urgence.`,
);

const ibans = motif(
  'iban',
  'IBAN',
  ['FR76 3000 6000 0112 3456 7890 189', 'FR7630006000011234567890189', 'DE89 3704 0044 0532 0130 00', 'GB29 NWBK 6016 1331 9268 19', 'fr76 3000 6000 0112 3456 7890 189', 'BE68-5390-0754-7034'],
  (x) => `Le paiement se fera sur le compte ${x} après réception.`,
);

const montants = motif(
  'montant',
  'montant',
  ['12 500 €', '12 500,00 €', '€ 3 200', '45 k€', '1,2 M€', '2 millions d’euros', '800 euros', '1.250,50 EUR', '15 000 € HT', '3 000 $', 'USD 2,500', '-4 200 €', '750 CHF', '9 999,99 € TTC', '48 000', '48000', '1 250,50'],
  (x) => `Le devis retenu s’élève à ${x} pour la première tranche.`,
  LISTE,
);

const adresses = motif(
  'adresse',
  'adresse',
  [
    '12 rue Victor Hugo, 01234 Exempleville',
    '3 bis avenue de la République',
    '45 boulevard Carnot 01230 Exemplebourg',
    'place de la Liberté, 63000 Clermont-Ferrand',
    '7 impasse des Lilas',
    '18 rue du 8 Mai 1945',
    '2 allée des Tilleuls\n01234 Exempleville',
    '101 quai de la Rapée',
    '5 chemin des Vignes',
    '12 rue victor hugo',
  ],
  (x) => `Livraison prévue au ${x} le matin.`,
);

const civilites = motif(
  'civilite',
  'personne',
  ['Dupont', 'Durand', 'Sophie Lemoine', 'LEGRAND', 'Petitjean', 'Garnaud', 'Fournier', 'Jean-Luc Morel', 'de Villiers', 'Lucas', 'Benoît Arnaud', 'Vasseur'],
  (x) => x,
).map((c, i) => {
  const titres = ['M.', 'Mme', 'Madame', 'Monsieur', 'Dr', 'Me', 'Mlle', 'M.', 'Mme', 'Mr', 'Monsieur', 'Docteur'];
  const nom = c.attendus[0]![1];
  return { ...c, texte: `${titres[i]} ${nom} a confirmé sa présence au comité de pilotage.` };
});

/** Nom annoncé une fois par une civilité, puis repris seul : le nom repris part masqué aussi. */
const reprises: CasCorpus[] = [
  { id: 'reprise-1', texte: 'M. Dupont présente le budget. Dupont propose ensuite de décaler la recette.', connus: AUCUN, attendus: [['personne', 'Dupont']] },
  { id: 'reprise-2', texte: 'Mme Sophie Lemoine excusée. Sophie a transmis ses remarques ; Lemoine reviendra vers nous.', connus: AUCUN, attendus: [['personne', 'Sophie Lemoine'], ['personne', 'Sophie'], ['personne', 'Lemoine']] },
  { id: 'reprise-3', texte: 'Échange avec Mme de Villiers : Villiers attend le chiffrage.', connus: AUCUN, attendus: [['personne', 'de Villiers'], ['personne', 'Villiers']] },
];

/** Comptes rendus complets, toutes données mêlées. */
const comptesRendus: CasCorpus[] = [
  {
    id: 'cr-audit',
    texte: 'Compte rendu du 4 décembre.\nPrésents : Martin Jean, agent du service RH ; Sophie Bernard (chef de projet).\nMartin rappelle que le contrat expire fin janvier. Jean enverra le dossier à sophie.bernard@exemple-sa.example avant vendredi.',
    connus: LISTE,
    attendus: [
      ['personne', 'Martin Jean'],
      ['personne', 'Sophie Bernard'],
      ['personne', 'Martin'],
      ['personne', 'Jean'],
      ['courriel', 'sophie.bernard@exemple-sa.example'],
    ],
  },
  {
    id: 'cr-2',
    texte: 'Réunion de lancement — SIRH.\nAnimée par Hélène Dubois-Lefèvre. Le budget de 48 000 a été voté, avec une provision de 12 500 € HT.\nM. Garnaud (prestataire) joignable au 06 98 76 54 32. Hélène valide le planning ; Dubois-Lefèvre signera le bon de commande.',
    connus: LISTE,
    attendus: [
      ['personne', 'Hélène Dubois-Lefèvre'],
      ['montant', '48 000'],
      ['montant', '12 500 € HT'],
      ['personne', 'Garnaud'],
      ['téléphone', '06 98 76 54 32'],
      ['personne', 'Hélène'],
      ['personne', 'Dubois-Lefèvre'],
    ],
  },
  {
    id: 'cr-3',
    texte: 'Actions :\n1. JEAN-PIERRE MOREAU : relancer l’éditeur (contact : support@editeur.example).\n2. Moreau, Jean-Pierre : préparer la migration.\n3. Chloé : vérifier l’IBAN FR76 1027 8063 1200 0123 4567 890 du titulaire.\nAdresse de facturation : 1 place Jean Jaurès, 01234 Exempleville.',
    connus: LISTE,
    attendus: [
      ['personne', 'JEAN-PIERRE MOREAU'],
      ['courriel', 'support@editeur.example'],
      ['personne', 'Moreau, Jean-Pierre'],
      ['personne', 'Chloé'],
      ['IBAN', 'FR76 1027 8063 1200 0123 4567 890'],
      ['adresse', '1 place Jean Jaurès, 01234 Exempleville'],
    ],
  },
  {
    id: 'cr-4',
    texte: 'Comité de pilotage.\nNGUYEN Van Minh présente les risques ; Minh propose un plan B.\nGaëlle Le Gall et Yasmine El Amrani confirment le report. Le Gall chiffre le surcoût à 7 800 €.',
    connus: LISTE,
    attendus: [
      ['personne', 'NGUYEN Van Minh'],
      ['personne', 'Minh'],
      ['personne', 'Gaëlle Le Gall'],
      ['personne', 'Yasmine El Amrani'],
      ['personne', 'Le Gall'],
      ['montant', '7 800 €'],
    ],
  },
  {
    id: 'cr-5',
    texte: 'Point hebdomadaire.\nThomas N’Diaye : tests de charge terminés. N’Diaye demande 2 jours de plus.\nPatrick O’Brien (+33 4 65 71 34 56) reprend le lot réseau. O’Brien sera absent du 12/01/2027 au 16/01/2027.',
    connus: LISTE,
    attendus: [
      ['personne', 'Thomas N’Diaye'],
      ['personne', 'N’Diaye'],
      ['personne', 'Patrick O’Brien'],
      ['téléphone', '+33 4 65 71 34 56'],
      ['personne', 'O’Brien'],
    ],
  },
  {
    id: 'cr-6',
    texte: 'Courriel reçu de Fabre, Louis : « Louis Fabre vous transmet le devis de 23 400,00 € TTC ». FABRE précise que l’adresse de livraison est le 9 rue des Écoles 01234 Exempleville.',
    connus: LISTE,
    attendus: [
      ['personne', 'Fabre, Louis'],
      ['personne', 'Louis Fabre'],
      ['montant', '23 400,00 € TTC'],
      ['personne', 'FABRE'],
      ['adresse', '9 rue des Écoles 01234 Exempleville'],
    ],
  },
  {
    id: 'cr-7',
    texte: 'Décisions : DUPUIS Claire est nommée référente. Claire organisera la formation ; Mme Dupuis a demandé 3 000 € de crédits. Contact : claire.dupuis@exemple.fr / 07 11 22 33 44.',
    connus: LISTE,
    attendus: [
      ['personne', 'DUPUIS Claire'],
      ['personne', 'Claire'],
      ['personne', 'Dupuis'],
      ['montant', '3 000 €'],
      ['courriel', 'claire.dupuis@exemple.fr'],
      ['téléphone', '07 11 22 33 44'],
    ],
  },
  {
    id: 'cr-8',
    texte: 'Revue des risques avec Marie-Claire de La Tour et Élodie Rousseau.\nMarie-Claire signale un retard du fournisseur ; elodie rousseau propose une pénalité de 1 500 €. De La Tour validera.',
    connus: LISTE,
    attendus: [
      ['personne', 'Marie-Claire de La Tour'],
      ['personne', 'Élodie Rousseau'],
      ['personne', 'Marie-Claire'],
      ['personne', 'elodie rousseau'],
      ['montant', '1 500 €'],
      ['personne', 'De La Tour'],
    ],
  },
  {
    id: 'cr-9',
    texte: 'Mail de Karim Benali (k.benali@prestataire.example) : la facture n° F-2026-118 de 4 750 € est à régler sur DE89 3704 0044 0532 0130 00. Benali rappelle le siège : 22 avenue Jean Médecin, 06000 Nice.',
    connus: LISTE,
    attendus: [
      ['personne', 'Karim Benali'],
      ['courriel', 'k.benali@prestataire.example'],
      ['montant', '4 750 €'],
      ['IBAN', 'DE89 3704 0044 0532 0130 00'],
      ['personne', 'Benali'],
      ['adresse', '22 avenue Jean Médecin, 06000 Nice'],
    ],
  },
  {
    id: 'cr-10',
    texte: 'Présents : Isabelle Roux, Bruno Lefebvre, Agnès Blanc, Camille Mercier.\nIsabelle anime. Lefebvre et Mercier valident le cahier de recette. Agnès Blanc diffuse le compte rendu.',
    connus: LISTE,
    attendus: [
      ['personne', 'Isabelle Roux'],
      ['personne', 'Bruno Lefebvre'],
      ['personne', 'Agnès Blanc'],
      ['personne', 'Camille Mercier'],
      ['personne', 'Isabelle'],
      ['personne', 'Lefebvre'],
      ['personne', 'Mercier'],
    ],
  },
  {
    id: 'cr-11',
    texte: 'Relevé de décisions.\nM. Vasseur (DSI) et Mme Lucas (RH) approuvent. Vasseur demande un point d’étape ; Lucas joindra Olivier Garnier au 04.65.71.66.77. Coût estimé : 32 k€.',
    connus: LISTE,
    attendus: [
      ['personne', 'Vasseur'],
      ['personne', 'Lucas'],
      ['personne', 'Olivier Garnier'],
      ['téléphone', '04.65.71.66.77'],
      ['montant', '32 k€'],
    ],
  },
  {
    id: 'cr-12',
    texte: 'Suivi : Mathieu Girard a quitté le projet. GIRARD Mathieu sera remplacé par Nathalie Chevalier, qui reprend ses dossiers. Chevalier demande l’accès au répertoire partagé.',
    connus: LISTE,
    attendus: [
      ['personne', 'Mathieu Girard'],
      ['personne', 'GIRARD Mathieu'],
      ['personne', 'Nathalie Chevalier'],
      ['personne', 'Chevalier'],
    ],
  },
];

/**
 * Formes libres, écrites comme on les trouve dans des notes prises vite, **sans partir des règles du masquage** (relecture
 * indépendante de D-344) : minuscules, capitales, initiales, civilité après un titre ou au pluriel, partie d'un nom
 * composé, ponctuation serrée. Elles comptent dans le rappel exigé.
 */
const libres: CasCorpus[] = [
  { id: 'libre-1', texte: 'vu avec sophie ce matin, ok pour la recette', connus: LISTE, attendus: [['personne', 'sophie']] },
  { id: 'libre-2', texte: 'RAPPEL : THOMAS ENVOIE LE PLANNING À ISABELLE AVANT JEUDI', connus: LISTE, attendus: [['personne', 'THOMAS'], ['personne', 'ISABELLE']] },
  { id: 'libre-3', texte: 'J’ai vu madame Durand hier ; le docteur Petitjean confirme.', connus: AUCUN, attendus: [['personne', 'Durand'], ['personne', 'Petitjean']] },
  { id: 'libre-4', texte: 'MME DURAND ET MONSIEUR PETIT SONT CONVOQUÉS.', connus: AUCUN, attendus: [['personne', 'DURAND'], ['personne', 'PETIT']] },
  { id: 'libre-5', texte: 'Mme. Durand et M.Dupont ont signé.', connus: AUCUN, attendus: [['personne', 'Durand'], ['personne', 'Dupont']] },
  { id: 'libre-6', texte: 'Présents : M. J. Dupont, Mme S. Bernard-Lemoine.', connus: AUCUN, attendus: [['personne', 'J. Dupont'], ['personne', 'S. Bernard-Lemoine']] },
  { id: 'libre-7', texte: 'M. le Maire Jean Dupont a signé ; Madame la Directrice Sophie Arnaud valide.', connus: AUCUN, attendus: [['personne', 'Jean Dupont'], ['personne', 'Sophie Arnaud']] },
  { id: 'libre-8', texte: 'MM. Dupont et Durand représentent le prestataire.', connus: AUCUN, attendus: [['personne', 'Dupont'], ['personne', 'Durand']] },
  { id: 'libre-9', texte: 'Mme Durand-Martin excusée ; Durand transmettra ses remarques.', connus: AUCUN, attendus: [['personne', 'Durand-Martin'], ['personne', 'Durand']] },
  { id: 'libre-10', texte: 'Voir avec Dubois pour le devis ; Lefèvre est en congé.', connus: LISTE, attendus: [['personne', 'Dubois'], ['personne', 'Lefèvre']] },
  { id: 'libre-11', texte: 'jp moreau absent, jean-pierre rappellera.', connus: LISTE, attendus: [['personne', 'jp moreau'], ['personne', 'jean-pierre']] },
  { id: 'libre-12', texte: 'Le Professeur Garnaud et Maître Vasseur sont d’accord.', connus: AUCUN, attendus: [['personne', 'Garnaud'], ['personne', 'Vasseur']] },
  { id: 'libre-13', texte: 'M. Dupont Lundi prochain présentera le budget à Dupont fils.', connus: AUCUN, attendus: [['personne', 'Dupont']] },
  { id: 'libre-14', texte: 'Mesdames Petit, Roux et Blanchard sont désignées.', connus: AUCUN, attendus: [['personne', 'Petit'], ['personne', 'Roux'], ['personne', 'Blanchard']] },
  { id: 'libre-15', texte: 'tél. de karim : 06 11 22 33 44, mail karim.benali@exemple.fr', connus: LISTE, attendus: [['personne', 'karim'], ['téléphone', '06 11 22 33 44'], ['courriel', 'karim.benali@exemple.fr']] },
  { id: 'libre-16', texte: 'nathalie.chevalier et Mathieu G. en copie.', connus: LISTE, attendus: [['personne', 'Mathieu']] },
];

/**
 * Identifiants d'une personne (SEC-N14, D-378) : numéro de sécurité sociale, plaque, numéro de poste, date de naissance
 * annoncée. Formes écrites à la main, dont celles relevées par la sonde de l'audit du 16/12.
 */
const identifiants: CasCorpus[] = [
  { id: 'id-nir-1', texte: 'Numéro de sécurité sociale de l’agent : 1 85 05 78 006 084 36.', connus: LISTE, attendus: [['identifiant', '1 85 05 78 006 084 36']] },
  { id: 'id-nir-2', texte: 'NIR 2 85 03 03 185 123 45, matricule interne à part.', connus: LISTE, attendus: [['identifiant', '2 85 03 03 185 123 45']] },
  { id: 'id-nir-3', texte: 'nir=185052A00608436 (Corse)', connus: LISTE, attendus: [['identifiant', '185052A00608436']] },
  { id: 'id-nir-4', texte: 'Sécu : 2.91.11.75.123.456', connus: LISTE, attendus: [['identifiant', '2.91.11.75.123.456']] },
  { id: 'id-plaque-1', texte: 'Véhicule de service AB-123-CD au garage, la DZ 456 FG reste disponible.', connus: LISTE, attendus: [['identifiant', 'AB-123-CD'], ['identifiant', 'DZ 456 FG']] },
  { id: 'id-poste-1', texte: 'Joindre la DSI au poste 4512 ou au poste n° 312.', connus: LISTE, attendus: [['identifiant', 'poste 4512'], ['identifiant', 'poste n° 312']] },
  { id: 'id-naissance-1', texte: 'Agent né le 14/03/1985, en poste depuis 2010.', connus: LISTE, attendus: [['identifiant', '14/03/1985']] },
  { id: 'id-naissance-2', texte: 'Date de naissance : 1985-03-14 ; née le 2 juin 1990 pour sa collègue.', connus: LISTE, attendus: [['identifiant', '1985-03-14'], ['identifiant', '2 juin 1990']] },
  { id: 'id-naissance-4', texte: 'Agente née le 12.03.1985 à Exempleville.', connus: LISTE, attendus: [['identifiant', '12.03.1985']] },
  { id: 'id-naissance-3', texte: 'DDN 03/07/1979 (à vérifier).', connus: LISTE, attendus: [['identifiant', '03/07/1979']] },
];

/**
 * Mentions de santé et mots de passe ou clés (constat FDP-06, audit du 21/12/2026) : phrases de l'audit, puis formes écrites à
 * la main (sans accent, capitales, pluriels, valeurs entre guillemets). Écrites par la session qui a écrit le masquage : même
 * limite que le reste du corpus (formes connues seulement).
 */
const santeSecrets: CasCorpus[] = [
  { id: 'fdp06-audit-sante', texte: 'arrêt maladie de trois semaines pour l’agent du service (dépression).', connus: LISTE, attendus: [['santé', 'arrêt maladie'], ['santé', 'dépression']] },
  { id: 'fdp06-audit-secret', texte: 'Accès à la console : mot de passe Admin2026! à changer.', connus: LISTE, attendus: [['secret', 'Admin2026']] },
  { id: 'sante-1', texte: 'ARRET DE TRAVAIL prolongé ; reprise en mi-temps thérapeutique le mois prochain.', connus: LISTE, attendus: [['santé', 'ARRET DE TRAVAIL'], ['santé', 'mi-temps thérapeutique']] },
  { id: 'sante-2', texte: 'Absente pour raisons de santé, puis congés de longue maladie.', connus: LISTE, attendus: [['santé', 'raisons de santé'], ['santé', 'congés de longue maladie']] },
  { id: 'sante-3', texte: 'Poste aménagé : RQTH obtenue, situation de handicap reconnue, grossesse annoncée.', connus: LISTE, attendus: [['santé', 'RQTH'], ['santé', 'situation de handicap'], ['santé', 'grossesse']] },
  { id: 'sante-4', texte: 'Accident du travail le 3 mars, hospitalisé deux jours, puis burn-out.', connus: LISTE, attendus: [['santé', 'Accident du travail'], ['santé', 'hospitalisé'], ['santé', 'burn-out']] },
  { id: 'sante-5', texte: 'Certificat medical reçu ; suivi psychologique proposé ; inaptitude à confirmer.', connus: LISTE, attendus: [['santé', 'Certificat medical'], ['santé', 'suivi psychologique'], ['santé', 'inaptitude']] },
  { id: 'sante-6', texte: 'Agente handicapée, hospitalisée la semaine dernière ; elle est enceinte.', connus: LISTE, attendus: [['santé', 'handicapée'], ['santé', 'hospitalisée'], ['santé', 'est enceinte']] },
  { id: 'secret-6', texte: 'Mot de passe du compte admin :\nXy12-Admin', connus: LISTE, attendus: [['secret', 'Xy12-Admin']] },
  { id: 'secret-1', texte: 'Compte de recette : identifiant recette, mdp : Recette#2027.', connus: LISTE, attendus: [['secret', 'Recette#2027']] },
  { id: 'secret-2', texte: 'Le code d’accès est « 4512-AB » pour la salle serveur.', connus: LISTE, attendus: [['secret', '4512-AB']] },
  { id: 'secret-3', texte: 'Clé API : abcd-efgh-ijkl-mnop (à révoquer).', connus: LISTE, attendus: [['secret', 'abcd-efgh-ijkl-mnop']] },
  { id: 'secret-4', texte: 'Le jeton ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 a fuité dans le ticket.', connus: LISTE, attendus: [['secret', 'ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789']] },
  { id: 'secret-5', texte: 'password=Soleil2026 dans le fichier de configuration.', connus: LISTE, attendus: [['secret', 'Soleil2026']] },
];

/**
 * Mêmes données, écrites comme elles arrivent d'un copier-coller (Word, page web, messagerie) : espaces fines, signes sans largeur, tirets
 * d'imprimerie, chiffres pleine largeur (D-847). Puis les formes ajoutées par la même décision : carte bancaire, adresse qui donne accès,
 * couple d'accès, nom collé à un fichier.
 */
const FINE = '\u2009';
const SANS_LARGEUR = '\u200B';
const COUPE = '\u00AD';
const signes: CasCorpus[] = [
  { id: 'signe-tel-1', texte: `Appeler le 06${FINE}12${FINE}34${FINE}56${FINE}78 avant midi.`, connus: LISTE, attendus: [['téléphone', `06${FINE}12${FINE}34${FINE}56${FINE}78`]] },
  { id: 'signe-tel-2', texte: 'Appeler le 06\u201112\u201134\u201156\u201178, ou le 04–70–08–09–10.', connus: LISTE, attendus: [['téléphone', '06\u201112\u201134\u201156\u201178'], ['téléphone', '04–70–08–09–10']] },
  { id: 'signe-tel-3', texte: 'Joindre l’accueil : 06/12/34/56/78.', connus: LISTE, attendus: [['téléphone', '06/12/34/56/78']] },
  { id: 'signe-nom-1', texte: `Vu avec Sophie Ar${COUPE}naud et Ni${SANS_LARGEUR}colas.`, connus: { people: [['Sophie Arnaud'], ['Nicolas Morel']], amounts: [] }, attendus: [['personne', `Ar${COUPE}naud`], ['personne', `Ni${SANS_LARGEUR}colas`]] },
  { id: 'signe-courriel-1', texte: `Écrire à sophie.arnaud${SANS_LARGEUR}@exemple.fr`, connus: AUCUN, attendus: [['courriel', 'exemple.fr']] },
  { id: 'signe-montant-1', texte: `Devis de 12${FINE}500${FINE}€ reçu.`, connus: AUCUN, attendus: [['montant', `12${FINE}500${FINE}€`]] },
  { id: 'signe-iban-1', texte: 'Virement FR76 3000 6000 0112 3456 7890 189'.replaceAll(' ', FINE), connus: AUCUN, attendus: [['IBAN', `3000${FINE}6000`]] },
  { id: 'signe-secret-1', texte: `mot${COUPE} de passe : Soleil2026!`, connus: AUCUN, attendus: [['secret', 'Soleil2026']] },
  { id: 'signe-sante-1', texte: `Absente : dia${COUPE}bète déclaré.`, connus: AUCUN, attendus: [['santé', `dia${COUPE}bète`]] },
  { id: 'forme-carte-1', texte: 'Payé avec la carte 4111 1111 1111 1111 hier.', connus: AUCUN, attendus: [['identifiant', '4111 1111 1111 1111']] },
  { id: 'forme-secret-1', texte: 'The password is Soleil2026! for now.', connus: AUCUN, attendus: [['secret', 'Soleil2026']] },
  { id: 'forme-secret-2', texte: 'Accès au portail : login admin / Soleil2026!', connus: AUCUN, attendus: [['secret', 'Soleil2026']] },
  { id: 'forme-secret-3', texte: 'Canal : https://discussion.example/hooks/abcdefghijklmnopqrst à publier.', connus: AUCUN, attendus: [['secret', 'abcdefghijklmnopqrst']] },
  { id: 'forme-secret-4', texte: 'Dépôt : https://robot:Soleil2026@depot.example/projet', connus: AUCUN, attendus: [['secret', 'Soleil2026']] },
  { id: 'forme-nom-1', texte: 'Fichier joint : CR_SophieArnaud_v2.docx', connus: { people: [['Sophie Arnaud']], amounts: [] }, attendus: [['personne', 'SophieArnaud']] },
];

export const CORPUS: readonly CasCorpus[] = [...noms, ...courriels, ...telephones, ...ibans, ...montants, ...adresses, ...civilites, ...reprises, ...comptesRendus, ...libres, ...identifiants, ...santeSecrets, ...signes];

/** Hors de portée des motifs : mesuré et publié, sans seuil (un modèle de reconnaissance des noms le traiterait). */
export const HORS_PORTEE: readonly CasCorpus[] = [
  { id: 'hp-inconnu', texte: 'Kevin a appelé pour reporter la livraison.', connus: LISTE, attendus: [['personne', 'Kevin']] },
  { id: 'hp-inconnu-2', texte: 'Le prestataire LAMBERTI Carlo a livré le module.', connus: LISTE, attendus: [['personne', 'LAMBERTI Carlo']] },
  { id: 'hp-court-1', texte: 'Roy a validé le chiffrage.', connus: LISTE, attendus: [['personne', 'Roy']] },
  { id: 'hp-court-2', texte: 'Léa reprend le dossier.', connus: LISTE, attendus: [['personne', 'Léa']] },
  { id: 'hp-faute', texte: 'Sophie Bernadr a relu le cahier des charges.', connus: LISTE, attendus: [['personne', 'Bernadr']] },
  { id: 'hp-surnom', texte: 'JP a fait le point avec l’éditeur.', connus: LISTE, attendus: [['personne', 'JP']] },
  { id: 'hp-inconnu-3', texte: 'Échange avec Florian du service juridique.', connus: LISTE, attendus: [['personne', 'Florian']] },
];

/** Textes ordinaires sans donnée personnelle : rien ne doit être masqué (liste des personnes connue). */
export const NEUTRES: readonly string[] = [
  'Le lot 3 démarre le 12/01/2027 et se termine le 2027-03-31.',
  'Prévoir 3 personnes pour la recette du module 2.',
  'La rue est barrée pendant les travaux.',
  'Montant HT à confirmer par le service financier.',
  'Version 2.4.1 déployée sur 12 postes.',
  'Réunion à 14 h 30, salle 204, bâtiment B.',
  'Projet SIRH : phase 2 en cours de cadrage.',
  'M. le Maire a signé la délibération.',
  'Madame la Directrice valide le budget prévisionnel.',
  'Le planning glisse de deux semaines ; le chemin critique passe par la migration.',
  'Les jours fériés de mai sont exclus du calendrier.',
  'Le serveur répond à l’adresse 192.168.1.10 depuis hier.',
  'Ticket GLPI 4521 clos après correction.',
  'Une martingale ne remplace pas un plan de charge.',
  'Livraison prévue le 14/03/2027 ; le poste de travail du chef de projet sera remplacé.',
  'Le marché 2026-045 couvre 12 postes et 3 licences ; référence AB-12-CD du devis.',
  'Commande 1234567890 passée le 2026-11-02, facture 2025-118.',
  'Le poste 2025 est budgété ; le poste budgétaire 6064 reste ouvert, version 1.12.2026 livrée.',
  // FDP-06 : mots voisins des mentions de santé et des mots de passe, sans donnée sensible.
  'Le service santé au travail organise la visite des locaux.',
  'Mot de passe oublié ? La procédure de réinitialisation est dans le guide.',
  'Le secret professionnel s’applique aux échanges ; le jeton de présence est versé.',
  'Prévoir la maintenance des postes ; le plan de mobilité est validé.',
  // D-847 : adresses ordinaires, longues références, barres et choix qui ne donnent accès à rien.
  'Voir https://exemple.test/guide?page=2 et le dossier 1234 5678 9012 3456.',
  'Accès lecture/écriture ; login obligatoire / facultatif selon le poste.',
  'Installer les enceintes de la salle du conseil ; dans l’enceinte de la maison.',
];

/**
 * Mots courants qui sont aussi un mot de quatre lettres et plus du nom d'une personne de la liste (« Blanc », « Fontaine »,
 * « Petit », « Claire ») : un tel mot seul est masqué quelle que soit sa casse, donc ces mots le sont aussi.
 * Sur-masquage accepté (on masque au plus prudent) : compté et publié, sans seuil.
 */
export const MOTS_COURANTS: readonly string[] = [
  'Le blanc du formulaire doit être rempli à la main.',
  'Le comité a reporté le point sur la fontaine du parc.',
  'Un petit retard est à prévoir.',
  'La note de cadrage est claire et validée.',
];
