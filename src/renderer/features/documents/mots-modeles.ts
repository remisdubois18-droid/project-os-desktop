/**
 * Les mots simples des écrans des modèles de documents et de la génération (B2, étape 6). Un seul fichier : un changement de mot
 * est une ligne ici, décrite dans `docs/ergonomie/GLOSSAIRE_MODELES.md` (statut « proposé », `GLOSSAIRE.md` n'est pas touché).
 * Les extraits que le contrôle du guide épingle (`docs/guide/verifier-guide.mjs`) restent écrits tels quels dans
 * `TemplatesPage.tsx` et `TemplateView.tsx`. Les messages du service, du compte rendu de génération et du journal gardent
 * l'ancien vocabulaire (limite écrite à la fiche). La table des mots remplacés est dans le glossaire (et dans l'essai
 * `b2-mots-modeles`) : ce fichier ne les contient plus.
 */
import { plural } from '../../components/text';

export const MOTS = {
  /** Champs d'un modèle : titre de l'éditeur de liens, enregistrement, détection. */
  champsATitre: (version: number) => `Champs à remplir (version ${version})`,
  liensEnregistres: 'Liens enregistrés',
  enregistrerLiens: 'Enregistrer les liens',
  liensFiges: 'Version publiée : ses liens sont figés. Importez une nouvelle version pour les modifier.',
  aucunChamp: 'Aucun champ à remplir détecté dans ce fichier. Ajoutez par exemple {{objectifs}} dans le document (Word ou LibreOffice).',
  champsDetectes: (n: number) => plural(n, 'champ à remplir détecté', 'champs à remplir détectés'),
  champsListe: 'Champs à remplir',
  placerChamps: 'Placez des champs à remplir {{nom}} dans le texte, et {{liste.colonne}} dans une ligne de tableau à répéter. Le fichier est copié dans l’Espace de travail ; l’original n’est jamais modifié.',
  partiesSousCondition: 'Une partie peut ne paraître que dans certains cas (Word et .odt) : {{si budget}} seul sur une ligne avant, {{fin si}} seul sur une ligne après.',
  partiesCachees: (parts: readonly { condition: string; shown: boolean }[]) => {
    const hidden = [...new Set(parts.filter((p) => !p.shown).map((p) => `« ${p.condition} »`))];
    return hidden.length === 0 ? null : `${plural(hidden.length, 'condition non remplie, sa partie n’est pas montrée', 'conditions non remplies, leurs parties ne sont pas montrées')} : ${hidden.join(', ')}.`;
  },
  problemesSyntaxe: (n: number) => `${plural(n, 'problème de syntaxe signalé', 'problèmes de syntaxe signalés')} après import.`,
  importe: (name: string, n: number) => `Modèle importé : ${name} (${plural(n, 'champ à remplir détecté', 'champs à remplir détectés')})`,
  nouvelleVersionIndice: 'Les liens des champs conservés sont repris.',
  introuvableMethode: ' (introuvable dans la méthode)',
  /** Modèle de compte rendu : ses données viennent d'une réunion, pas d'une méthode. */
  reunionExemple: 'Choisissez une réunion pour relier aussi ses champs et chaque section de son compte rendu. Ce choix sert seulement ici : il n’est pas gardé.',
  absenteDeLExemple: ' (absente de la réunion d’exemple)',
  corrigerLiens: 'et corrigez les liens avant de changer la version des projets.',

  /** Méthode du modèle (ex-rattachement, association). */
  sansMethode: 'Sans méthode',
  choisirMethode: 'Choisir la méthode',
  retirerMethode: 'Retirer la méthode',
  methodeRetiree: 'Méthode retirée (modèle conservé)',
  methodeChoisie: 'Méthode choisie',
  memeMethode: 'Même méthode (les liens sont repris)',
  autreMethode: 'Une autre méthode ou un autre type (les liens qu’elle comprend sont repris)',
  copieCreee: (name: string, unlinked: number) =>
    `Copie créée : ${name}.${unlinked === 0 ? '' : ` ${unlinked === 1 ? 'Un champ reste' : `${unlinked} champs restent`} à relier avant de la publier.`}`,
  donneesReliees: (n: number) => `Champs à remplir et leurs données (${n})`,
  sansMethodeAChoisir: 'Sans méthode (à choisir plus tard)',
  methodeDeLaCopie: 'Méthode de la copie',
  titrePanneauMethode: 'Méthode du modèle',
  panneauMethode:
    'Ce modèle n’a pas de méthode : il est conservé tel quel. Choisissez-la quand vous le décidez pour relier ses champs à remplir aux données, le publier et générer des documents.',
  avecMethode: 'Avec une méthode',
  publicationApresMethode: 'Publication possible après le choix d’une méthode.',
  modeleBibliotheque:
    'Modèle de la bibliothèque générique de l’Espace de travail : sans méthode, métadonnées identifiantes retirées. Ce retrait ne rend pas le modèle anonyme : relisez son contenu visible (texte, noms, logos, images) avant de le partager. Copiez-le pour l’adapter et lui choisir une méthode.',
  importPrive: 'privé (à adapter, à relier à une méthode maintenant ou plus tard)',
  importBibliotheque: 'Bibliothèque générique de l’Espace de travail (sans méthode, métadonnées identifiantes retirées de la copie)',
  ajoutCopie: (name: string) => `Modèle ajouté à l’Espace de travail : ${name} (copie modifiable, sans méthode)`,
  fournis:
    'Exemples livrés avec l’application, anonymes et sans appartenance : aucun nom, logo, coordonnée ni auteur, des champs à remplir neutres. Ajoutez-en une copie à votre Espace de travail pour l’adapter et lui choisir ensuite, si vous le souhaitez, une méthode.',
  methodeFacultative: 'Facultatif : le modèle est conservé sans méthode et pourra en recevoir une plus tard.',
  methodeAucune: '— Aucune (choisir plus tard) —',
  aucunTypeDocument: 'Cette méthode n’a aucun type de document (usage « document ») : ajoutez-en un dans Méthodes, ou gardez le modèle sans méthode.',

  /** Validation d'une version : la méthode par son nom, jamais par sa clé. */
  toutLie: (methodName: string, methodVersion: string) => `Tous les champs sont reliés à des données de la méthode « ${methodName} » (version ${methodVersion}).`,
  problemesBloquants: (n: number, methodName: string, methodVersion: string) =>
    `${plural(n, 'problème bloquant', 'problèmes bloquants')} avec la méthode « ${methodName} » (version ${methodVersion}).`,
  publierExplication: 'Publier rend cette version utilisable pour générer des documents ; ses liens avec les données ne changent plus.',

  /** Aperçu. */
  donneesExemple: 'Données d’exemple',
  valeursAbsentes: (n: number) => plural(n, 'valeur absente signalée', 'valeurs absentes signalées'),
  /** Mandat D-288, Doc-B3 (relecture R2, passage de la coordination) : sections « à rédiger », comptées à part des données manquantes. */
  sectionsARediger: (n: number) => plural(n, 'section à rédiger', 'sections à rédiger'),

  /** Génération. */
  autresInformations: 'Autres informations (facultatif)',
  champObligatoire: 'Ce champ est obligatoire.',
  generationAide: 'Les valeurs proviennent des données du projet selon les liens du modèle.',
  /** D-1312 : réponses demandées pour un procès-verbal. */
  aEcrire: 'À écrire dans le procès-verbal (facultatif)',
  /** Régénération : rien n'est gardé des réponses d'avant, l'écran le dit au lieu de laisser « À rédiger » sans un mot. */
  aEcrireEncore: 'Vos réponses de la version précédente ne sont pas reprises : écrivez-les de nouveau. Une case laissée vide devient « À rédiger ».',
  aEcrireAide: 'Une case laissée vide reste « À rédiger » dans le document. Aucune décision n’est proposée à votre place.',
  /** NOV-01 : l'impasse propose le chemin qui aboutit (modèles fournis), puis seulement l'import d'un modèle à soi. */
  aucunModele: 'Ce projet n’a pas encore de modèle de document prêt. Les modèles fournis (note de cadrage, relevé de décisions, procès-verbal…) se préparent en un clic :',
  /** Même impasse, là où la fenêtre ne sait pas préparer un modèle fourni (régénération, génération depuis une liste, autre module). */
  aucunModeleAilleurs: 'Ce projet n’a pas encore de modèle de document prêt. Dans la rubrique Documents du projet, « Créer un livrable (note de cadrage…) » prépare un modèle fourni ; pour un document à vous, importez et publiez votre modèle dans « Modèles de documents ».',
  aucunModeleSuite: 'Pour un document à vous, importez et publiez votre modèle dans « Modèles de documents ».',
  creerNoteCadrage: 'Créer une note de cadrage',
  autreLivrable: 'Autre modèle fourni…',
  /** STU-14, ERG-16 : page « Modèles de documents » d'un espace sans modèle : les exemples fournis existent, ils sont montrés. */
  aucunModeleAVous: (n: number) => `Aucun modèle à vous pour l’instant — ${plural(n, 'exemple fourni', 'exemples fournis')} ci-dessus`,
  aucunModeleAVousSuite: 'Ajoutez un exemple à vos modèles pour l’adapter, ou importez votre propre fichier. Dans un projet, « Créer un livrable (note de cadrage…) » prépare lui-même le modèle fourni.',
  /** NOV-01 : bouton des livrables fournis dans l'onglet Documents (principal tant que le projet n'a aucun modèle prêt). */
  creerLivrable: 'Créer un livrable (note de cadrage…)',
  /** NOV-01 : avant de générer un livrable, rubriques vides de la fiche projet qu'il reprend. */
  rubriquesVides: (n: number, label: string) =>
    `${n === 1 ? 'Une rubrique de la fiche projet reprise par' : `${n} rubriques de la fiche projet reprises par`} « ${label} » ${n === 1 ? 'est vide : la remplir maintenant ?' : 'sont vides : les remplir maintenant ?'}`,
  rubriquesVidesSuite: 'Si vous générez quand même, chaque rubrique vide est signalée dans le document, à compléter. Le modèle est déjà prêt : « Créer ce livrable » le reprendra.',
  /** NOV-01, point 4 : la même chose, dite dans la fenêtre « Générer un document », avec un lien vers la fiche. */
  rubriquesVidesModele: (labels: readonly string[]) => {
    const n = labels.length;
    const noms = n > 4 ? `${labels.slice(0, 3).join(', ')} et ${n - 3} autres` : labels.join(', ');
    return `${n === 1 ? 'Une rubrique de la fiche projet reprise par ce modèle est vide' : `${n} rubriques de la fiche projet reprises par ce modèle sont vides`} : ${noms}.`;
  },
  remplirFiche: 'Remplir la fiche projet',
  saisiePerdue: 'Le titre et les champs saisis ici ne sont pas gardés. Vous les saisirez de nouveau au retour de la fiche projet.',
  resumeRefus: (n: number, labels: string[]) => `${plural(n, 'champ est', 'champs sont')} à corriger : ${labels.join(', ')}.`,

  /** Panneau des champs et fichier d'un modèle. */
  reglerDansMethodes: 'Régler ces champs dans Méthodes',
  choisirPourVoir: 'Choisissez la méthode pour voir les champs à remplir et leur contrôle.',
  champsDuDocument: 'Champs du document',
  rienEnregistre: 'Rien n’est enregistré tant que vous ne cliquez pas sur « Enregistrer les liens ».',
  fichierRemplace: (n: number) => `Fichier remplacé : ${n === 0 ? 'aucun lien repris' : plural(n, 'lien repris', 'liens repris')}`,
  recreeSansRien: 'rien n’a changé',
  deuxModeles: 'les deux modèles existent maintenant, rien n’est perdu. Supprimez celui dont vous n’avez plus besoin.',
} as const;
