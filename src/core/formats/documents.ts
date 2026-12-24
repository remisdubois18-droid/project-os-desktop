/**
 * Formats déclarés par le module Documents (chantier L). Chaque adaptateur du module
 * (`src/backend/modules/documents/*.ts`) référence ses déclarations ; le test de la matrice vérifie la
 * correspondance dans les deux sens et l'existence des preuves.
 */
import type { FormatDeclaration, OperationDeclaration } from './types';

const BENCH = 'tests/unit/formats-bench.test.ts';
const DOCX_FLOW = 'tests/integration/documents.test.ts';
const ODF_FLOW = 'tests/integration/formats-odf.test.ts';
const DOTX_FLOW = 'tests/integration/formats-dotx.test.ts';
const SHEET_FLOW = 'tests/integration/formats-classeurs.test.ts';
const SLIDES_FLOW = 'tests/integration/formats-presentations.test.ts';
/** Mission 3 de L : documents ODF à plat. */
const FLAT_BENCH = 'tests/unit/formats-plat.test.ts';
const FLAT_FLOW = 'tests/integration/formats-plat.test.ts';
/** Mission 3 de L : variantes avec macros (banc commun `BENCH`, corpus `note.docm`, `.dotm`, `.xlsm`, `.xltm`, `.pptm`, `.potm`). */
const MACRO_FLOW = 'tests/integration/formats-macros.test.ts';
/** Mission 4 de L : texte enrichi (.rtf), moteur RTF natif. */
const RTF_BENCH = 'tests/unit/formats-rtf.test.ts';
const RTF_FLOW = 'tests/integration/formats-rtf.test.ts';

/** Tranche Doc-E du mandat D-288 (L2.3-o) : preuves de « Modifier dans Project OS » et de « Diffuser », dans l'essai propre de la tranche. */
const DOC_E_FLOW = 'tests/integration/mandat-doc-e.test.ts';
/** Tranche Doc-I du mandat D-288 (relance 2, R3) : commentaires et révisions listés, en-tête et pied imprimés (marque `formats:docx:edit`). */
const DOC_I_FLOW = 'tests/integration/mandat-doc-i.test.ts';

/**
 * « Modifier dans Project OS » d'un document Word (éditeur par blocs de la tranche Doc-A ; refus hors DOCX par le module) :
 * partiel, structure conservée (F2) ; le contenu hors du sous-ensemble est verrouillé et recopié à l'identique. Les
 * paragraphes qui portent un commentaire ou une révision sont montrés comme blocs verrouillés avec leur motif
 * (`core/documents/wordml.ts`), jamais acceptés ni refusés (relecture de Doc-E, réserve R3). Chaque mot du détail a son essai
 * dans `DOC_E_FLOW` (réserve R1) : valeur reliée gardée, version concurrente refusée puis reprise, refus au-delà de 16 Mio.
 * D-288, tranche Doc-I (relance 1, R6) : commentaires et révisions sont aussi listés en lecture seule, et l'en-tête et le pied de page
 * imprimés par l'export PDF de Project OS ; preuve `DOC_I_FLOW` (et l'e2e `mandat-doc-i.spec.ts`).
 */
const DOCX_EDIT: OperationDeclaration = {
  state: 'covered',
  fidelity: 2,
  proofs: [DOC_E_FLOW, DOC_I_FLOW],
  partial: 'Titre, intertitres, champs, paragraphes et tableaux simples ; tout autre contenu reste verrouillé et gardé à l’identique ; commentaires et révisions : montrés verrouillés avec leur motif, ni acceptés ni refusés dans Project OS ; listés en lecture seule (auteur, date, texte, passage visé) ; en-tête et pied de page imprimés par l’export PDF de Project OS.',
  detail: 'la version est lue en blocs dans Project OS, complétée puis enregistrée comme nouvelle version immuable ; la version précédente reste à l’octet, valeurs reliées gardées ; version concurrente refusée avec reprise ; au-delà de 16 Mio, refus expliqué',
};

/** Tranche Doc-G du mandat D-288 (L2.3-o) : preuves de « Modifier dans Project OS » d'une présentation et d'un classeur reçus. */
const DOC_G_FLOW = 'tests/integration/mandat-doc-g-edition.test.ts';

/**
 * « Modifier dans Project OS » d'une présentation PowerPoint reçue (Doc-G, modification ciblée, D-289 Q1) : partiel, structure
 * conservée (F2) ; seules les parties touchées sont réécrites. Chaque mot du détail a son essai dans `DOC_G_FLOW` (réserve R1 de
 * Doc-E) : titre, cellule de tableau et notes corrigés, version précédente à l'octet, parties non touchées identiques, police
 * gardée, texte trouvé par la recherche.
 */
const PPTX_EDIT: OperationDeclaration = {
  state: 'covered',
  fidelity: 2,
  proofs: [DOC_G_FLOW],
  partial: 'Texte des diapositives, des tableaux et des notes ; paragraphes à mise en forme mixte, champs et cellules fusionnées verrouillés et gardés à l’identique ; disposition non recalculée.',
  detail: 'titre, cellule de tableau et notes corrigés puis enregistrés comme nouvelle version ; la version précédente reste à l’octet ; seules les parties touchées sont réécrites (masque, disposition, thème, graphique et image identiques) ; police gardée ; nouveau texte trouvé par la recherche',
};

/**
 * « Modifier dans Project OS » d'un classeur Excel reçu (Doc-G) : partiel, structure conservée (F2) ; valeurs des cellules sans
 * formule, écrites par l'écrivain des connecteurs. Chaque mot du détail a son essai dans `DOC_G_FLOW` (réserve R1 de Doc-E).
 */
const XLSX_EDIT: OperationDeclaration = {
  state: 'covered',
  fidelity: 2,
  proofs: [DOC_G_FLOW],
  partial: 'Valeurs des cellules sans formule ; cellules calculées, fusionnées, d’en-tête de tableau et texte enrichi verrouillés ; formules recalculées seulement à l’ouverture dans un tableur.',
  detail: 'valeurs corrigées sur deux feuilles puis enregistrées comme nouvelle version ; la version précédente reste à l’octet ; seules les feuilles touchées et le classeur sont réécrits ; formules gardées, recalcul demandé à l’ouverture ; nouvelle valeur trouvée par la recherche',
};

/**
 * « Diffuser » (choix de la session, à confirmer, Q7) : copie à l'identique d'une version pour un destinataire, à
 * l'emplacement choisi, sans programme tiers (format `original` de la tranche Doc-C) ; aucun envoi par messagerie : partiel.
 * Le geste est nommé comme à l'écran : « Exporter une copie (.xlsx)… » dans le menu « … » de la version (`exportCopyEntry`,
 * extension de la version ; relecture de Doc-E, réserve R2). Chaque mot du détail a son essai dans `DOC_E_FLOW` (réserve R1) :
 * destination hors de l'espace, remplacement confirmé, version altérée puis absente, présentation générée sans ses repères.
 * Partagé par les déclarations du module Documents et des conversions (PDF).
 */
export function distributeCopy(extra = ''): OperationDeclaration {
  return {
    state: 'covered',
    fidelity: 3,
    proofs: [DOC_E_FLOW],
    partial: 'Geste « Exporter une copie… » du menu de la version : copie à l’identique, à l’emplacement choisi, pour un destinataire ; aucun envoi par messagerie.',
    detail: `copie de toute version dans son format, sans programme tiers : mêmes octets, empreinte contrôlée, jamais dans le dossier de l’Espace de travail, remplacement seulement confirmé ; version altérée ou absente refusée, rien d’écrit${extra}`,
  };
}

/** Ajoute à une déclaration des opérations « Modifier dans Project OS » ou « Diffuser » (Doc-E, Doc-G), sans toucher aux autres. */
function withOperations(d: FormatDeclaration, operations: FormatDeclaration['operations'], limits: string[] = []): FormatDeclaration {
  return { ...d, operations: { ...d.operations, ...operations }, limits: [...(d.limits ?? []), ...limits] };
}

const EDIT_LIMIT = 'Modifier dans Project OS : documents réécrits et relus par l’application sous Linux ; réouverture dans Word sous Windows non vérifiée.';
/** Doc-G : présentations et classeurs reçus, modifiés par réécriture ciblée. */
const SLIDES_EDIT_LIMIT = 'Modifier dans Project OS : présentation réécrite et relue par l’application sous Linux ; réouverture dans PowerPoint sous Windows non vérifiée ; une présentation avec macros, un modèle (.potx), un diaporama (.ppsx) ou un fichier de plus de 16 Mio ne se modifie pas ici.';
const SHEET_EDIT_LIMIT = 'Modifier dans Project OS : classeur réécrit et relu par l’application sous Linux ; réouverture dans Excel sous Windows non vérifiée ; un classeur avec macros, un modèle, une feuille protégée, masquée ou de plus de 2 000 lignes ou 30 colonnes ne se modifie pas ici.';

/** Texte enrichi (mission 4, FMT-5) : lu et écrit nativement. */
const RTF_LIMITS = [
  'Texte enrichi lu et écrit nativement (moteur RTF du noyau, `core/documents/rtf.ts`, sans convertisseur) : texte du corps, des en-têtes, pieds de page et notes ; pages de code à un octet (`\\ansicpg`, `\\fcharset`), pages usuelles à plusieurs octets et `\\uN` ; imbrication de 256 groupes et 20 000 000 de caractères visibles au plus ; le reste du fichier est repris octet pour octet.',
  'Un emplacement est remplaçable hors d’un résultat de champ (sinon, problème signalé), même réparti sur plusieurs groupes RTF (forme qu’écrit LibreOffice pour une mise en forme changeante) : la valeur prend la mise en forme du début de l’emplacement ; la structure qu’il contenait (accolades, mots de contrôle, identifiants de révision) est gardée après elle.',
  'Une liste occupe une ligne de tableau (`\\trowd` … `\\row`), répétée pour chaque élément (index de ligne `\\irow` et marque `\\lastrow` repris tels quels) ; zones de texte et formes (`\\shp`) non lues : un emplacement qui s’y trouve n’est pas détecté.',
  'Valeurs repérées par des signets RTF (`pos:…`) : leur conservation après modification dans Word ou LibreOffice reste à vérifier en recette ; le marqueur de valeur absente n’est pas surligné.',
  'Contenu actif : objets incorporés ou liés (`\\objemb`, `\\objlink`, `\\objautlink`…), champs qui chargent une ressource à l’ouverture (INCLUDEPICTURE, INCLUDETEXT, LINK, DDE, DDEAUTO, IMPORT) et MACROBUTTON signalés, jamais exécutés ; métadonnées identifiantes du bloc `\\info` (auteur, dernier auteur, société, responsable), modèle attaché (`\\*\\template`) et base des liens retirés d’une copie à la demande.',
];

const PREVIEW_LIMIT = 'Aperçu : texte des paragraphes du corps (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).';
const OPENING = 'Ouverture réelle dans Word et LibreOffice non vérifiée (recette Windows).';
/** Contenu actif des paquets OOXML (relances 2 et 3 de la mission 2). */
const OOXML_ACTIVE =
  'Contenu actif : toute partie XML (type déclaré `application/xml`, `text/xml` ou `…+xml` au sens de la RFC 7303, noms de parties comparés en casse ASCII, parties de relations dans `_rels/` seulement) ou lue par l’adaptateur est analysée, quel que soit son nom ; les parties binaires (réglages d’impression, objets OLE, polices, classeurs incorporés) et les images ne sont jamais analysées comme XML ; macros, objets incorporés, contrôles ActiveX et feuilles de macros sont aussi repérés par le type de relation et le type déclaré, quel que soit leur chemin.';
const SHEET_OPENING = 'Ouverture réelle dans Excel et LibreOffice Calc non vérifiée (recette Windows).';
const SLIDES_OPENING = 'Ouverture réelle dans PowerPoint et LibreOffice Impress non vérifiée (recette Windows).';
const SHEET_PREVIEW = 'Aperçu : texte des cellules, feuille par feuille, colonnes séparées par « | » (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).';
const SLIDES_PREVIEW = 'Aperçu : texte des diapositives, dans l’ordre (F1) ; l’aperçu fidèle passe par une conversion en PDF (FMT-4).';
/** Règles communes des modèles de classeurs (mission 2, FMT-2). */
const SHEET_LIMITS = [
  'Toute valeur est écrite comme du texte, jamais comme une formule (une valeur qui commence par =, +, - ou @ reste un texte) : un nombre ou une date produit par un emplacement n’est pas calculable dans le classeur.',
  'Une liste occupe une ligne de la feuille, qui doit être la dernière ligne remplie (texte, valeur ou formule, même sans valeur affichée) et ne porter aucune formule (sinon, problème du fichier : publication refusée) ; les lignes ajoutées reprennent la mise en forme de la ligne du modèle.',
  'Lecture bornée, dès l’inspection : un modèle de classeur de plus de 1 000 000 de cellules (XLSX) ou 2 000 000 de cellules (ODS, répétitions comprises), de plus de 20 000 000 de caractères, ou dont une cellule dépasse 32 767 caractères, est refusé avec un message. Le budget de nœuds XML (ci-dessous) s’applique d’abord : une cellule remplie compte environ 6 nœuds, soit au plus environ 300 000 cellules remplies par feuille et 650 000 pour tout le classeur (XLSX ; ODS : cellules distinctes, hors répétitions).',
  'Normalisation F3 des classeurs : les cellules à emplacement et la zone utilisée de chaque feuille changent ; tout le reste de la feuille (formules, nombres, dates, styles) et des autres parties est repris à l’identique.',
];
/** Classeurs Excel : emplacements hors des cellules et tableaux (relance 1 de la mission 2, M2-L-9 et M2-L-10). */
const XLSX_OUTSIDE =
  'Emplacements pris en charge dans les cellules seulement : un emplacement dans l’en-tête ou le pied de page, une zone de texte ou une forme, ou dans une cellule à formule, est un problème du fichier (publication refusée) ; une liste n’est pas acceptée dans une feuille qui contient un tableau Excel (objet « Tableau »), ni à la dernière ligne du tableur.';
/** Limites connues des métadonnées identifiantes (revue du moment C de la relance 3, R3-L-2 et R3-L-3 ; préexistantes). */
const METADATA_LIMITS = [
  'Métadonnées : paquets OOXML, parties XML au sens de leur type déclaré (`[Content_Types].xml`, noms sans casse) ; paquets ODF, seules les parties dont le nom finit par `.xml` sont lues (ex. `manifest.rdf` n’est ni lu ni signalé).',
  'Lecture bornée pour tous les formats : dès la lecture du paquet, une partie de plus de 2 000 000 de nœuds XML (éléments, attributs, textes, commentaires) ou un fichier de plus de 4 000 000 au total est refusé ; une partie imbriquée sur plus de 256 niveaux est refusée ; une partie ODF de plus de 20 000 000 de caractères de texte (espaces `text:s` lus sur 1 000 caractères au plus, valeur non numérique comptée 1 000) est refusée ; aperçu et génération refusés, avant la construction du document (plan du rendu), puis pendant le rendu, dès que le texte réellement produit (texte répété des lignes de liste et valeurs insérées comprises) dépasse 50 000 000 de caractères, ou compte plus de 4 000 000 de nœuds XML ; un paragraphe de plus de 2 000 000 de caractères est refusé. Les parties binaires (images, médias) sont comptées aussi : environ 2 000 nœuds par Mo de données ordinaires.',
  'Type d’un paquet OOXML : celui de sa partie principale, lu dans son `Override` de `[Content_Types].xml`, sinon dans le `Default` de son extension (règle de l’OPC) ; une variante avec macros (.docm, .xlsm, .pptm) exige un type principal « macroEnabled », un classeur ou une présentation sans macros un type principal sans macros.',
  'Métadonnées reconnues par le préfixe usuel de l’élément (`dc:`, `meta:`, `cp:`), pas par l’espace de noms : un producteur qui emploie un autre préfixe peut laisser une métadonnée dans la copie.',
];

/** Documents ODF à plat (mission 3) : un seul fichier XML, même moteur que les paquets ODF. */
const FLAT_LIMITS = [
  'Document ODF à plat : un seul fichier XML (`office:document`) lu par le moteur ODF des paquets (aucun second moteur) ; le document produit est lui aussi à plat ; macros (`office:scripts`), objets et images incorporés (base64) signalés comme dans un paquet, jamais exécutés.',
  'Taille maximale du fichier et budget de nœuds XML identiques à ceux d’un paquet ; les images incorporées (base64) sont comptées comme texte.',
];

/** Variantes avec macros (mission 3) : traitement natif par l'adaptateur de la variante sans macros. */
const MACRO_LIMITS = [
  'Variante avec macros traitée nativement, sans conversion, par le même adaptateur que la variante sans macros : les macros (projet VBA, feuilles de macros Excel 4.0, contrôles) ne sont jamais exécutées ni interprétées ; elles sont signalées à l’inspection et l’import exige une confirmation explicite (EC-31).',
  'Le document produit garde la variante avec macros (.docm, .xlsm, .pptm ; un modèle .dotm, .xltm, .potm produit le document correspondant) et les macros du modèle à l’identique, pour ne retirer aucune fonction à l’utilisateur (ADR de la fiche L, choix réversible de la coordination au moment C).',
];

function wordProcessing(format: string, flow: string, generated: string, limits: string[], managed = false, what = 'paragraphes', bench = BENCH): FormatDeclaration {
  return {
    format,
    module: 'documents',
    operations: {
      import: {
        state: 'covered',
        fidelity: 3,
        proofs: [bench, flow],
        detail: `modèle : copie conservée à l’identique, emplacements, contenu actif, métadonnées identifiantes, aide à la relecture${managed ? ' ; document géré (import, nouvelle version, recherche du texte)' : ''}`,
      },
      preview: { state: 'covered', fidelity: 1, proofs: [bench, flow], detail: `texte des ${what} du rendu (données d’exemple ou du projet)` },
      generate: {
        state: 'covered',
        fidelity: 3,
        proofs: [bench, flow],
        detail: `emplacements remplis, tout le reste repris à l’identique après normalisation XML ; produit ${generated}`,
      },
      export: { state: 'covered', fidelity: 3, proofs: [bench, flow], detail: 'copie d’un modèle, métadonnées identifiantes retirées au choix (seules parties modifiées)' },
    },
    limits,
  };
}

export const DOCUMENTS_FORMATS: readonly FormatDeclaration[] = [
  withOperations(wordProcessing('docx', DOCX_FLOW, 'un document .docx', [PREVIEW_LIMIT, ...METADATA_LIMITS, OPENING], true), { edit: DOCX_EDIT, distribute: distributeCopy() }, [EDIT_LIMIT]),
  wordProcessing('dotx', DOTX_FLOW, 'un document .docx (type du paquet converti)', [PREVIEW_LIMIT, ...METADATA_LIMITS, OPENING]),
  withOperations(wordProcessing('odt', ODF_FLOW, 'un document .odt', [
    PREVIEW_LIMIT,
    'Emplacements générés repérés par des signets ODF (`pos:…`) : leur conservation après modification dans LibreOffice ou Word reste à vérifier en recette.',
    ...METADATA_LIMITS,
    OPENING,
  ], true), { distribute: distributeCopy() }),
  wordProcessing('ott', ODF_FLOW, 'un document .odt (type du paquet converti)', [PREVIEW_LIMIT, ...METADATA_LIMITS, OPENING]),
  // Mission 2 (FMT-2, partie modèles) : classeurs. Le modèle `.ots` est rattaché à la ligne `ods` de l'inventaire.
  wordProcessing('ods', SHEET_FLOW, 'un classeur .ods (un modèle .ots produit un classeur .ods)', [
    SHEET_PREVIEW,
    ...SHEET_LIMITS,
    'Emplacements générés repérés par des signets ODF (`pos:…`) dans les cellules : leur conservation après modification dans LibreOffice Calc ou Excel reste à vérifier en recette.',
    'Après l’ajout des lignes d’une liste, la dernière ligne vide de la feuille est raccourcie (ou retirée) pour que la feuille garde au plus 1 048 576 lignes ; une liste à la dernière ligne du tableur est un problème du fichier (publication refusée) ; une liste qui dépasserait encore la limite fait refuser la génération.',
    ...METADATA_LIMITS,
    SHEET_OPENING,
  ], false, 'cellules'),
  withOperations(wordProcessing('xlsx', SHEET_FLOW, 'un classeur .xlsx', [
    SHEET_PREVIEW,
    ...SHEET_LIMITS,
    'Cellules lues par l’import (`core/imports/xlsx.ts`) et écrites par les primitives des connecteurs (`core/connectors/xlsx-sheet.ts`) : aucun second lecteur ni écrivain ; valeurs écrites en texte en ligne (`inlineStr`).',
    'Relecture des divergences par des noms définis `_pos.…` (cellule et texte du modèle) : leur conservation après modification dans Excel ou LibreOffice Calc reste à vérifier en recette ; tout nom `_pos.` déjà présent dans le modèle est retiré du classeur produit ; le marqueur de valeur absente n’est pas surligné.',
    XLSX_OUTSIDE,
    OOXML_ACTIVE,
    ...METADATA_LIMITS,
    SHEET_OPENING,
  ], false, 'cellules'), { edit: XLSX_EDIT, distribute: distributeCopy() }, [SHEET_EDIT_LIMIT]),
  wordProcessing('xltx', SHEET_FLOW, 'un classeur .xlsx (type du paquet converti)', [SHEET_PREVIEW, ...SHEET_LIMITS, XLSX_OUTSIDE, OOXML_ACTIVE, ...METADATA_LIMITS, SHEET_OPENING], false, 'cellules'),
  // Mission 2 (FMT-3) : présentations. `.otp` rattaché à `odp` ; `.potx` et `.ppsx` à `pptx`.
  wordProcessing('odp', SLIDES_FLOW, 'une présentation .odp (un modèle .otp produit une présentation .odp)', [
    SLIDES_PREVIEW,
    'Une liste occupe une ligne d’un tableau de diapositive ; la hauteur du cadre du tableau n’est pas ajustée aux lignes ajoutées.',
    'Pas de relecture des valeurs dans une présentation modifiée : aucun signet n’est écrit (LibreOffice Impress 24.2 refuse d’ouvrir une présentation dont un paragraphe porte un signet ; constaté par `tests/integration/formats-libreoffice.test.ts`, mission 4) ; les divergences sont dites indisponibles (le texte reste cherchable).',
    ...METADATA_LIMITS,
    SLIDES_OPENING,
  ], false, 'diapositives'),
  withOperations(wordProcessing('pptx', SLIDES_FLOW, 'une présentation .pptx (un modèle .potx ou un diaporama .ppsx produit une présentation .pptx)', [
    SLIDES_PREVIEW,
    'Relecture des valeurs d’une présentation modifiée (écarts, FMT-PPTX) par des repères invisibles posés autour de chaque valeur générée (caractères d’étiquette Unicode dans le texte : seul le texte survit à un enregistrement par LibreOffice Impress) ; conservation éprouvée avec LibreOffice Impress 24.2 sous Linux (`tests/integration/fmt-pptx-libreoffice.test.ts`), non vérifiée dans PowerPoint ; un repère coupé dans l’éditeur fait refuser la relecture, jamais une valeur devinée ; les repères sont retirés de ce qui sort de l’Espace de travail par l’application (PDF exporté, aperçu fidèle, visionneuse, copie `.ppt`/`.pot`/`.pps`, copie du fichier d’un modèle : FMT-PPTX2), jamais du fichier gardé dans l’Espace de travail ; ils suivent le texte copié depuis l’éditeur du poste (presse-papiers, « Enregistrer sous », PDF de l’éditeur) ; un objet incorporé n’est pas nettoyé.',
    'Une liste occupe une ligne d’un tableau de diapositive ; la hauteur du cadre du tableau n’est pas ajustée aux lignes ajoutées ; le marqueur de valeur absente n’est pas surligné.',
    OOXML_ACTIVE,
    ...METADATA_LIMITS,
    SLIDES_OPENING,
  ], false, 'diapositives'), { edit: PPTX_EDIT, distribute: distributeCopy(' ; présentation générée : copie sans ses repères invisibles, contenu inchangé') }, [SLIDES_EDIT_LIMIT]),
  // Mission 3 : variantes avec macros.
  wordProcessing('docm', MACRO_FLOW, 'un document .docm (un modèle .dotm produit un document .docm)', [PREVIEW_LIMIT, ...MACRO_LIMITS, OOXML_ACTIVE, ...METADATA_LIMITS, OPENING], false, 'paragraphes'),
  wordProcessing('xlsm', MACRO_FLOW, 'un classeur .xlsm (un modèle .xltm produit un classeur .xlsm)', [SHEET_PREVIEW, ...MACRO_LIMITS, ...SHEET_LIMITS, XLSX_OUTSIDE, OOXML_ACTIVE, ...METADATA_LIMITS, SHEET_OPENING], false, 'cellules'),
  wordProcessing('pptm', MACRO_FLOW, 'une présentation .pptm (un modèle .potm produit une présentation .pptm)', [SLIDES_PREVIEW, ...MACRO_LIMITS, 'Pas de relecture des valeurs dans une présentation modifiée : les divergences sont dites indisponibles (le texte reste cherchable).', OOXML_ACTIVE, ...METADATA_LIMITS, SLIDES_OPENING], false, 'diapositives'),
  // Mission 3 : documents ODF à plat.
  wordProcessing('fodt', FLAT_FLOW, 'un document .fodt (à plat)', [PREVIEW_LIMIT, ...FLAT_LIMITS, 'Emplacements générés repérés par des signets ODF (`pos:…`) : leur conservation après modification dans LibreOffice reste à vérifier en recette.', ...METADATA_LIMITS, OPENING], true, 'paragraphes', FLAT_BENCH),
  wordProcessing('fods', FLAT_FLOW, 'un classeur .fods (à plat)', [SHEET_PREVIEW, ...FLAT_LIMITS, ...SHEET_LIMITS, ...METADATA_LIMITS, SHEET_OPENING], false, 'cellules', FLAT_BENCH),
  wordProcessing('fodp', FLAT_FLOW, 'une présentation .fodp (à plat)', [SLIDES_PREVIEW, ...FLAT_LIMITS, 'Une liste occupe une ligne d’un tableau de diapositive ; la hauteur du cadre du tableau n’est pas ajustée aux lignes ajoutées.', 'Pas de relecture des valeurs dans une présentation modifiée : aucun signet n’est écrit (LibreOffice Impress refuse de les ouvrir).', ...METADATA_LIMITS, SLIDES_OPENING], false, 'diapositives', FLAT_BENCH),
  // Mission 4 : texte enrichi.
  wordProcessing('rtf', RTF_FLOW, 'un document .rtf', [PREVIEW_LIMIT, ...RTF_LIMITS, OPENING], true, 'paragraphes', RTF_BENCH),
];
