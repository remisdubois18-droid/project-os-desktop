/**
 * Formats traités par le module Documents au moyen du convertisseur facultatif du poste (mission 4 de L ; FMT-4 et
 * FMT-5 ; ADR-L3-2). Déclarations à part des adaptateurs (`documents.ts`) : aucune n'a d'adaptateur propre ; chaque
 * opération couverte l'est « avec convertisseur » (`converter: true`), prouvée par un convertisseur simulé et par le
 * comportement sans convertisseur. Exceptions : l’export XLSB emploie le moteur local SheetJS figé, sans LibreOffice ; la
 * diffusion d’un PDF (tranche Doc-E) est une copie à l’identique, sans convertisseur.
 */
import { distributeCopy } from './documents';
import type { FormatDeclaration } from './types';

const PDF_FLOW = 'tests/integration/formats-pdf.test.ts';
const LEGACY_FLOW = 'tests/integration/formats-binaires.test.ts';

/** Limites communes des conversions. */
export const CONVERSION_LIMITS = [
  'Convertisseur facultatif : LibreOffice déjà installé sur le poste (jamais téléchargé ni fourni) ; détecté par la variable `PROJECT_OS_CONVERTER`, le `PATH` ou ses chemins usuels, et essayé par une conversion témoin par famille (texte, classeur, présentation, dessin) ; sans lui, l’opération est à faire et le dit.',
  'Conversion isolée : copie du fichier dans un dossier temporaire supprimé ensuite, profil jetable, macros désactivées et liens non mis à jour dans ce profil (réglages de LibreOffice 24.2 ; ouvert par LibreOffice sous Linux : image liée par HTTP, aucune requête avec ce profil ; non vérifié sous Windows), délai de 120 s (arrêt de tout l’arbre de processus ; sous Windows par `taskkill /T`, non vérifié), taille du résultat bornée à 50 Mo.',
  'Chaîne prouvée avec un convertisseur simulé et, quand LibreOffice complet est installé, ouverte par LibreOffice 24.2.7 sous Linux (`tests/integration/formats-libreoffice.test.ts`, ignoré sans LibreOffice) ; ni vérifiée sous Windows ni recette Word, Excel ou PowerPoint ; fidélité réelle à vérifier en recette.',
];

export const CONVERSIONS_FORMATS: readonly FormatDeclaration[] = [
  {
    format: 'pdf',
    module: 'documents',
    operations: {
      preview: {
        state: 'covered',
        fidelity: 3,
        converter: true,
        proofs: [PDF_FLOW],
        detail: 'aperçu fidèle d’une version de document : PDF produit par le convertisseur facultatif dans le dossier temporaire du système (jamais dans l’Espace de travail), montré dans son dossier pour être ouvert dans la visionneuse du poste',
      },
      export: {
        state: 'covered',
        fidelity: 3,
        converter: true,
        proofs: [PDF_FLOW],
        detail: 'export PDF d’une version de document (textes, classeurs et présentations des formats du module) par le convertisseur facultatif : fichier dérivé écrit hors de l’Espace de travail, jamais une nouvelle version ; en-tête PDF contrôlé avant l’écriture ; sans convertisseur pour la famille du document : refus expliqué, rien d’écrit',
      },
      // Tranche Doc-E (D-288, L2.3-o) : un PDF reçu ou produit se diffuse en copie à l'identique, sans convertisseur.
      distribute: distributeCopy(' ; sans convertisseur'),
    },
    limits: [...CONVERSION_LIMITS, 'Ce convertisseur ne sert qu’aux versions de documents : les vues de la méthode et les plannings importés comme pièce sont imprimés en PDF par Project OS, **sans convertisseur** (ligne « Export des vues » du PDF).', 'Aperçu fidèle : PDF montré dans son dossier (l’ouverture directe n’est permise que pour les fichiers de l’Espace de travail, EC-32 ; L-11, option (c)) ; dossier privé de la session (0700, fichiers 0600), vidé à la fermeture de l’Espace de travail (L-12) et, au plus tard, à la sortie de l’application.'],
  },
  {
    // Mission 4 (FMT-6) : publication importée comme pièce (fichier conservé), aperçu fidèle et export en PDF par le
    // module Draw du convertisseur facultatif.
    format: 'pub',
    module: 'documents',
    operations: {
      import: { state: 'covered', fidelity: 1, converter: true, proofs: ['tests/integration/formats-publisher.test.ts'], detail: 'publication importée par Documents comme pièce conservée à l’identique ; texte des pages et tableaux lu par LibreOffice Draw vers ODG puis par le lecteur ODG partagé, indexé pour la recherche ; même instantané pour la lecture et le fichier conservé' },
      preview: { state: 'covered', fidelity: 3, converter: true, proofs: [PDF_FLOW], detail: 'aperçu textuel F1 par conversion ODG avec limites annoncées ; aperçu fidèle par PDF produit par le convertisseur facultatif (module Draw), montré dans son dossier' },
      export: { state: 'covered', fidelity: 3, converter: true, proofs: [PDF_FLOW], detail: 'export PDF d’une version de la publication par le convertisseur facultatif (module Draw), hors de l’Espace de travail' },
    },
    limits: [
      ...CONVERSION_LIMITS,
      'Import et nouvelle version par Documents : convertisseur Draw requis ; refus avant écriture si absent, source non reconnue, conversion invalide, délai ou limite dépassés. Publication de 50 Mo au plus, texte de 20 000 paragraphes et 5 millions de caractères au plus. Original conservé, note de conversion ; mise en page, images et objets incorporés non indexés ; ni modèle ni génération. Les modifications externes de la copie de travail et l’import documentaire par lots ne déclenchent pas cette indexation : réimporter la version depuis Documents pour rendre son texte cherchable.',
      'Conversion réellement vérifiée sous Linux avec LibreOfficeDev 26.8 sur deux fichiers de démonstration Apache POI, dérivés expurgés de même taille sous Apache-2.0 (provenance, transformations, empreintes et licences dans tests/fixtures/formats/tiers/apache-poi). Tests de pipeline avec sorties ODG enregistrées distingués des conversions réelles ; ces dernières sont ignorées si Draw manque. Réouverture et fidélité visuelle dans Microsoft Publisher Windows non vérifiées.',
    ],
  },
  legacy('doc', 'document Word 97-2003 (.doc, .dot)', 'docx', 'Word', true),
  legacy('xls', 'classeur Excel 97-2003 (.xls, .xlt)', 'xlsx', 'Excel', true),
  legacy('xlsb', 'classeur Excel binaire (.xlsb)', 'xlsx', 'Excel', false),
  legacy('ppt', 'présentation PowerPoint 97-2003 (.ppt, .pot, .pps)', 'pptx', 'PowerPoint', true),
];

/**
 * Format binaire ancien (FMT-5) : importé par conversion vers le format OOXML de la même famille ; le modèle ou le
 * document conservé est le fichier converti (aperçu et génération : ceux de l'adaptateur OOXML).
 */
function legacy(format: string, label: string, target: string, suite: string, generate: boolean): FormatDeclaration {
  const common = { state: 'covered' as const, converter: true as const, proofs: [LEGACY_FLOW] };
  return {
    format,
    module: 'documents',
    importAsTemplate: true,
    operations: {
      import: { ...common, fidelity: 2, detail: `${label} importé comme modèle ou document par conversion en .${target} (copie isolée ; le fichier converti est contrôlé par l’adaptateur .${target} comme un fichier importé : budget de nœuds, contenu actif, métadonnées) ; trace « Converti depuis … par LibreOffice x.y : relisez la mise en forme » dans la description du modèle ou la note de version` },
      preview: { ...common, fidelity: 1, detail: `aperçu du fichier converti (texte, comme pour .${target})` },
      ...(format !== 'xlsb' ? { export: { ...common, proofs: ['tests/integration/formats-office-export.test.ts'], fidelity: 2 as const, detail: `version de document exportée en ${label} par le convertisseur facultatif, famille et structure du fichier produit contrôlées ; destination hors de l’Espace de travail, source et versions conservées` } } : {}),
      ...(format === 'xlsb' ? { export: { state: 'covered' as const, fidelity: 2 as const, proofs: ['tests/unit/documents-xlsb.test.ts'],
        partial: 'Petits XLSX/XLTX sans formules : 8 feuilles, 10 000 cellules/positions et 1 million de caractères au plus ; fonctions complexes et structures non conservées refusées, présentation approchée.',
        detail: 'export dérivé XLSB par SheetJS CE 0.20.3 officiel local Apache-2.0, sans convertisseur Office : valeurs/types/positions, noms/ordre/visibilité des feuilles, fusions et formats numériques du profil conservés ; retour contrôlé, pertes de présentation confirmées avant écriture ; origine et versions conservées',
      } } : {}),
      ...(generate ? { generate: { ...common, fidelity: 2, detail: `génération d’un document .${target} à partir du modèle converti (jamais un fichier binaire ${suite})` } } : {}),
    },
    limits: [
      ...(format === 'xlsb' ? CONVERSION_LIMITS.map(limit => `Import/aperçu XLSB uniquement : ${limit}`) : CONVERSION_LIMITS),
      `À l’import, le fichier d’origine n’est pas conservé dans l’Espace de travail (seul le fichier converti l’est). ${format === 'xlsb' ? 'L’export XLSB conserve sa source XLSX/XLTX et produit une copie dérivée avec le moteur local livré ; LibreOffice ne propose pas de filtre d’écriture XLSB.' : 'Export binaire dérivé par LibreOffice : mise en forme et fonctions avancées à relire dans le fichier produit ; ouverture dans Microsoft Office non vérifiée.'}`,
      ...(format === 'xlsb' ? [
        'Export : source de 5 Mio / ZIP décompressé de 20 Mio au plus ; données bornées avant moteur, processus séparé, délai de 30 s et résultat de 10 Mio au plus. Tas V8 limité à 256 Mio, pas de quota RAM OS revendiqué. Composant absent ou altéré, formule même avec cache, plage nommée, protection, cellule hors borne, nombre altéré ou sortie incohérente : refus sans écriture.',
        'Présentation non fidèle : polices/couleurs, dimensions, mise en page, vues et hyperliens retirés ; métadonnées remplacées. Styles nommés, commentaires, dessins, connexions, contrôles, filtres et lignes/colonnes masquées ou groupées refusés. F2 s’applique uniquement à la structure du profil accepté, sans prétention Excel complète.',
        'Validation de retour par le même moteur SheetJS, distincte de la preuve externe : ouvertures LibreOfficeDev 26.8 sous Linux de sources et XLSB produits, comparaison indépendante XML des valeurs/types/adresses/feuilles/fusions et dates 1900/1904 (tests/integration/documents-xlsb.test.ts ; ignoré si LibreOffice absent). Aucune recette Microsoft Excel ou Windows revendiquée.',
      ] : []),
      'Import d’un document (et non d’un modèle) : la trace de la conversion n’est pas écrite sur sa première version (champ de note absent de `documents.importFile`).',
    ],
  };
}
