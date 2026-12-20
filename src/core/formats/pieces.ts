/**
 * Formats importés comme pièce d'un projet par le module Documents (mission 4 de L, part de L dans FMT-6) : document
 * géré (fichier conservé à l'identique, versions, ouverture dans l'éditeur du poste), texte lu en lecture seule pour
 * l'aperçu (`documents.previewFile`) et la recherche ; ni modèle ni génération. Lecteurs :
 * `src/backend/modules/documents/readers.ts`.
 */
import type { FormatDeclaration } from './types';

const BENCH = 'tests/unit/formats-pieces.test.ts';
const FLOW = 'tests/integration/formats-pieces.test.ts';

const PIECE_LIMIT = 'Importé comme pièce d’un projet (document géré : fichier conservé à l’identique, versions, ouverture dans l’éditeur du poste) ; ni modèle, ni génération ; aucun contenu n’est exécuté.';

function piece(format: string, what: string, preview: string, limits: string[], more: FormatDeclaration['operations'] = {}): FormatDeclaration {
  return {
    format,
    module: 'documents',
    operations: {
      import: { state: 'covered', fidelity: 1, proofs: [BENCH, FLOW], detail: `${what} importé comme document géré du projet ; texte lu pour la recherche` },
      preview: { state: 'covered', fidelity: 1, proofs: [BENCH, FLOW], detail: preview },
      ...more,
    },
    limits: [PIECE_LIMIT, ...limits],
  };
}

export const PIECES_FORMATS: readonly FormatDeclaration[] = [
  {
    format: 'one', module: 'documents',
    operations: {
      import: { state: 'covered', fidelity: 1,
        partial: 'Sections textuelles ONE sur Linux x64 avec lecteur préparé et sonde concluante ; Windows et ONEPKG non qualifiés.',
        proofs: ['tests/integration/documents-one.test.ts'],
        detail: 'pages Unicode et tableau fictifs lus par le moteur existant audité, original binaire conservé à l’identique, texte indexé et versions contrôlées ; aucune lecture silencieusement vide' },
      preview: { state: 'covered', fidelity: 1,
        partial: 'Texte des pages seulement sur Linux x64 avec lecteur préparé ; mise en forme et pièces jointes non rendues.',
        proofs: ['tests/integration/documents-one.test.ts'],
        detail: 'paragraphes par page, ordre et niveaux conservés ; tableau aplati avec perte annoncée, texte échappé dans l’interface ; contenu non pris en charge refusé sans aperçu tronqué' },
    },
    limits: [PIECE_LIMIT,
      'Lecteur onenote_parser 2.0.0 sous exception MPL ciblée, révision/source/notice/binaire épinglés ; processus séparé sans accès FileSystem du parseur, entrée par octets. Quotas natifs Linux vérifiés et sonde réelle exigée ; exécution confinée par Bubblewrap (sans réseau, sans fichier de l’hôte, environnement vidé), requis sur le poste : sans lui, lecture indisponible.',
      'Texte lu pour une source de 16 Mio au plus : 256 pages, 10 000 blocs, 1 Mio de texte, profondeur 64 et 100 000 nœuds ; limites dépassées, corruption, contenu inconnu, encre, mathématiques ou avertissement : refus atomique, original et versions préservés. Source de plus de 16 Mio (taille relevée avant toute lecture, sans suivre les liens ; décision D-SD-14 A) : acceptée comme document sans lancer le lecteur, copiée en entier, sans texte extrait ni aperçu, avec la mention « texte non extrait : fichier trop gros pour le lecteur » (`tests/integration/documents-one-gros.test.ts`).',
      'Qualification sur corpus binaire fictif généré : Unicode, pages/niveaux, tableau réel et refus encre/inconnu/avertissement. Lectures indépendantes de quatre témoins ; ouverture dans Microsoft OneNote non vérifiée. Les autres codes de pertes prévus ne sont pas des capacités qualifiées sans témoin réel.',
      'Aucune édition, génération, export dérivé, extraction de pièce jointe ni activation de lien. Mise en forme réduite au texte et pertes visibles. Windows et ONEPKG non qualifiés ; composant absent/altéré ou sonde échouée : lecture indisponible avec explication.',
    ],
  },
  piece('wordxml', 'document XML Word 2003 (racine `w:wordDocument`)', 'texte des paragraphes du corps (tabulations et sauts de ligne compris)', [
    'Un fichier `.xml` qui n’est ni un document Word 2003 ni un XML de projet (MSPDI, lu comme planning) est refusé à l’aperçu avec une explication (importé sans texte cherchable).',
  ]),
  piece('msg', 'message électronique `.eml` (MIME) ou Outlook `.msg` (fichier composé OLE)', 'expéditeur, destinataires, date, objet, texte du message (texte brut, sinon HTML réduit à son texte) et liste des pièces jointes', [
    'Pièces jointes listées (nom, type, taille), jamais ouvertes ni extraites ; `.eml` : 16 niveaux de parties imbriquées et 1 000 parties au plus ; `.msg` : fichier composé lu en lecture seule (chaînes de secteurs contrôlées, 100 000 entrées de répertoire au plus), corps RTF compressé seul non lu.',
  ]),
  piece('odg', 'dessin ODF (`.odg`, modèle `.otg`, à plat `.fodg`)', 'texte de chaque page (cadres, formes, tableaux)', ['Aperçu fidèle et export en PDF par le convertisseur facultatif (module Draw ; ligne PDF de la matrice). Export du dessin dans son format courant : copie exacte, sans convertisseur ; changement de format ODG, OTG ou FODG par LibreOffice facultatif, mise en forme à relire.'], { export: { state: 'covered', fidelity: 2, converter: true, proofs: ['tests/integration/formats-office-export.test.ts'], detail: 'export de la version vers ODG, OTG ou FODG ; copie exacte sans convertisseur si le format reste identique, conversion facultative sinon ; destination hors de l’espace, aucune nouvelle version' } }),
  piece('odf', 'formule ODF', 'texte de la formule (annotation StarMath, sinon texte des éléments MathML)', []),
  piece('vsdx', 'diagramme Visio `.vsdx`', 'texte des formes de chaque page', ['`.vsd` (binaire) : texte lu par conversion (convertisseur facultatif, LibreOffice Draw → `.odg`, puis lecteur `.odg`) pour l’aperçu, prouvé sur trois fichiers d’essai de libvisio (Visio 5, 2000, 2003 ; MPL 2.0, décision R-44, revue `docs/formats/ECHANTILLONS_TIERS.md`) par `tests/integration/formats-libreoffice.test.ts` (ouvert par LibreOffice sous Linux, essai ignoré sans LibreOffice complet) ; sans convertisseur : refus « à faire sur ce poste » ; texte non cherchable (non lu à l’import) ; aperçu fidèle et export en PDF de `.vsdx` et `.vsd` par le convertisseur facultatif (module Draw ; ligne PDF de la matrice) ; export du graphe des dépendances en `.vsdx` : action « Exporter le schéma pour Visio (.vsdx)… » de la rubrique « Dépendances » d’un projet et du Portefeuille (`portfolio.exportDependenciesVsdx`, coordination ; destination par la fenêtre commune, R-41), sur l’écrivain pur de L (`core/formats/vsdx-writer.ts` : disposition en couches, liens fléchés qui ne traversent aucune forme) ; preuves `tests/integration/portfolio-export-vsdx.test.ts` et `tests/e2e/portfolio-export-vsdx.spec.ts` ; fichier de l’écrivain relu par Project OS et ouvert par LibreOffice Draw sous Linux (essai `formats-libreoffice`, ignoré sans LibreOffice complet) ; ouverture dans Visio non vérifiée.'], {
    // Export du graphe des dépendances (MC19-L-1, choix de la coordination) : action de la coordination sur l'écrivain pur
    // de L ; preuve marquée par la coordination.
    export: {
      state: 'covered',
      fidelity: 2,
      proofs: ['tests/integration/portfolio-export-vsdx.test.ts'],
      detail: 'graphe des dépendances (un élément par objet, une flèche par dépendance, libellés) exporté en `.vsdx` par « Exporter le schéma pour Visio (.vsdx)… » (rubrique « Dépendances » d’un projet et Portefeuille, `portfolio.exportDependenciesVsdx`) ; écrivain pur `core/formats/vsdx-writer.ts` ; relu par le lecteur `vsdx` ; contenu et liens fidèles, mise en page simple (couches), pas un dessin Visio retravaillé',
    },
  }),
  {
    // Planification (produit à part) : aperçu du texte d'un planning importé comme pièce ; lecture unique de l'import (R).
    format: 'mpp',
    module: 'documents',
    operations: {
      preview: { state: 'covered', partial: 'MPX et XML de projet seulement ; MPP binaire non pris en charge', fidelity: 1, proofs: [BENCH, FLOW], detail: 'planning MPX (`.mpx`) ou XML de projet (MSPDI, en `.xml`) : titre, tâches (nom, dates, jalons, prédécesseurs, ressources) et ressources, une ligne par élément ; lecture unique de l’import (`core/imports/{mpx,mspdi}.ts`, chantier R)' },
      export: {
        state: 'covered', partial: 'MPX et XML de projet seulement ; MPP binaire non pris en charge',
        fidelity: 2,
        proofs: ['tests/unit/formats-mspdi-writer.test.ts', 'tests/integration/formats-planning-export.test.ts'],
        detail: 'version d’un planning MPX ou XML de projet exportée en XML de projet (MSPDI) par Project OS, sans convertisseur (`documents.exportProjectXml`, « Exporter en XML de projet… ») : tâches (identifiants, nom, hiérarchie, dates, durée, jalon, % achevé, notes, prédécesseurs typés), ressources et affectations ; relu par la lecture unique de R ; fichier dérivé hors de l’espace, jamais une nouvelle version',
      },
    },
    limits: [PIECE_LIMIT, '`.mpp` binaire : lecture non prouvée : aucun lecteur libre adopté par Project OS (LibreOffice ne lit pas ce format ; la lecture de R couvre MPX et XML de projet ; des lecteurs libres existent hors JavaScript, par exemple MPXJ en Java) et aucun échantillon repris (R-44, `docs/formats/ECHANTILLONS_TIERS.md`) ; enregistrer en XML depuis l’outil de planification ; export en XML de projet : début à 08:00 et fin à 17:00 (les dates lues n’ont pas d’heure), UID non numériques, nuls ou en double (dès le second) renumérotés (un lien vers un UID en double vise sa première occurrence), décalages des liens non exportés (`1FS+2d` devient un lien FS sans décalage), export XML ou PDF refusé (rien d’écrit) dès que le lecteur signale un problème de lecture : tâche ou ressource avant la définition des champs, valeur perdue, note orpheline, date illisible, lecture bornée. Ces problèmes sont aussi annoncés dans l’aperçu. Une tâche entièrement vide peut être ignorée sans perte ; destination par la fenêtre commune (remplacement seulement s’il est confirmé, R-41) ; ouverture dans un outil de planification (Microsoft Project, ProjectLibre) non vérifiée. Texte d’aperçu borné (libellés de colonne coupés à 200 caractères, 20 000 lignes par table, 5 millions de caractères au total ; ligne trop longue coupée), coupure annoncée en tête de l’aperçu et en dernier paragraphe.'],
  },
];
