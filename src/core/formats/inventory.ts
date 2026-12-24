/**
 * Inventaire des formats confirmé par le propriétaire (R-02, R-20) : repris de `docs/conception/FORMATS.md` §3, sans
 * aucun retrait. Les cibles sont des propositions (entre crochets dans FORMATS.md), jamais un état : l'état vient
 * des déclarations des modules (`declarations.ts`) et de leurs preuves. Chantier L.
 */
import type { ExpectedTargets, Fidelity, FormatOperation, InventoryFormat } from './types';

const DOC = 'documents' as const;

/** Import de données dans un projet (UC-06, coordination) : relance 1 de L, NOUVEAU-C-L-2. */
/** Export des vues de la méthode (mission 3 de L, point 4 : UC-16, fin de FMT-2). */
const views = (e: 1 | 2 | 3) => ({ module: 'views' as const, targets: { import: null, preview: null, generate: null, export: e } });

const imports = (i: 1 | 2 | 3) => ({ module: 'imports' as const, targets: { import: i, preview: null, generate: null, export: null } });
/** Import avec aperçu sans écriture (comme le CSV) : contacts et planification (lot R6, NOUVEAU-V7-09, LIV-20260930-2210-L). */
const importsPreview = (i: 1 | 2 | 3) => ({ module: 'imports' as const, targets: { import: i, preview: 1 as const, generate: null, export: null } });

type Target = Fidelity | null;

/**
 * Cibles I, P, G, E du module Documents ; « Modifier dans Project OS » (M), « Diffuser » (D) et opérations indispensables en
 * option (tranche Doc-E du mandat D-288, L2.3-o) : absentes, M et D sont sans objet.
 */
const docs = (i: Target, p: Target, g: Target, e: Target, more: { edit?: Fidelity; distribute?: Fidelity; essential?: readonly FormatOperation[] } = {}): ExpectedTargets => ({
  module: DOC,
  targets: { import: i, preview: p, generate: g, export: e, ...(more.edit ? { edit: more.edit } : {}), ...(more.distribute ? { distribute: more.distribute } : {}) },
  ...(more.essential ? { essential: more.essential } : {}),
});

/**
 * Opérations indispensables (liste provisoire, choix de la session à confirmer avec la DSI, Q20) : les fichiers Word, Excel,
 * PowerPoint et PDF que le chef de projet reçoit ou produit doivent pouvoir être modifiés (sauf le PDF) et diffusés sans quitter
 * Project OS (D-288 ; D-289 pour les fichiers reçus : modifications ciblées). Le texte ODF a ses cibles M et D sans être
 * indispensable. Tous les autres formats : M et D sans objet.
 */
const OFFICE_ESSENTIAL: readonly FormatOperation[] = ['edit', 'distribute'];
const OFFICE = { edit: 3, distribute: 3, essential: OFFICE_ESSENTIAL } as const;

export const FORMAT_INVENTORY: readonly InventoryFormat[] = [
  /* ------------------------------------------------------------ Traitement de texte (FORMATS.md §3.1) */
  { key: 'docx', extensions: ['.docx'], label: 'Document Word', family: 'text', origin: 'Microsoft, LibreOffice', lot: 'existant', expected: [docs(3, 3, 3, 3, OFFICE)] },
  { key: 'dotx', extensions: ['.dotx'], label: 'Modèle Word', family: 'text', origin: 'Microsoft', lot: 'FMT-1', expected: [docs(3, 3, 3, 3)], note: 'un modèle produit un document .docx' },
  { key: 'odt', extensions: ['.odt'], label: 'Texte ODF', family: 'text', origin: 'LibreOffice (et Microsoft)', lot: 'FMT-1', expected: [docs(3, 3, 3, 3, { edit: 3, distribute: 3 })] },
  { key: 'ott', extensions: ['.ott'], label: 'Modèle de texte ODF', family: 'text', origin: 'LibreOffice (et Microsoft)', lot: 'FMT-1', expected: [docs(3, 3, 3, 3)], note: 'un modèle produit un document .odt' },
  { key: 'docm', extensions: ['.docm', '.dotm'], label: 'Document ou modèle Word avec macros', family: 'text', origin: 'Microsoft', lot: 'mission 3 de L', expected: [docs(2, 2, 2, 2)], note: 'macros jamais exécutées, signalées', technicalNote: 'EC-31' },
  { key: 'doc', extensions: ['.doc', '.dot'], label: 'Word 97-2003 (binaire)', family: 'text', origin: 'Microsoft', lot: 'FMT-5', expected: [docs(2, 2, 2, 2)], note: 'par conversion (convertisseur facultatif)' },
  { key: 'rtf', extensions: ['.rtf'], label: 'Texte enrichi', family: 'text', origin: 'Microsoft, LibreOffice', lot: 'FMT-5', expected: [docs(2, 2, 2, 2)] },
  { key: 'fodt', extensions: ['.fodt'], label: 'Texte ODF à plat', family: 'text', origin: 'LibreOffice', lot: 'mission 3 de L', expected: [docs(2, 2, 2, 2)] },
  { key: 'wordxml', extensions: ['.xml'], label: 'XML Word 2003', family: 'text', origin: 'Microsoft', lot: 'FMT-6', expected: [docs(1, 1, null, null)] },

  /* ------------------------------------------------------------ Tableur (§3.2) */
  {
    key: 'xlsx',
    extensions: ['.xlsx'],
    label: 'Classeur Excel',
    family: 'spreadsheet',
    origin: 'Microsoft, LibreOffice',
    lot: 'FMT-2',
    expected: [
      { module: 'imports', targets: { import: 2, preview: 1, generate: null, export: null } },
      { module: 'connectors', targets: { import: 2, preview: null, generate: null, export: 3 } },
      // Mission 2 : un classeur peut être importé comme MODÈLE par le module Documents (copie à l'identique).
      docs(3, 3, 3, 3, OFFICE),
      views(2),
    ],
  },
  // Modèle Excel sans macros : séparé de `.xlsm` en mission 2 (modèles de classeurs, FMT-2) ; aucune extension retirée.
  { key: 'xltx', extensions: ['.xltx'], label: 'Modèle Excel', family: 'spreadsheet', origin: 'Microsoft', lot: 'FMT-2', expected: [docs(3, 3, 3, 3)], note: 'un modèle produit un classeur .xlsx' },
  { key: 'xlsm', extensions: ['.xlsm', '.xltm'], label: 'Classeur ou modèle Excel avec macros', family: 'spreadsheet', origin: 'Microsoft', lot: 'mission 3 de L', expected: [docs(2, 2, 2, 2)], note: 'macros jamais exécutées' },
  { key: 'xlsb', extensions: ['.xlsb'], label: 'Classeur Excel binaire', family: 'spreadsheet', origin: 'Microsoft', lot: 'FMT-5', expected: [docs(2, 2, null, 2)], note: 'par conversion' },
  { key: 'xls', extensions: ['.xls', '.xlt'], label: 'Excel 97-2003 (binaire)', family: 'spreadsheet', origin: 'Microsoft', lot: 'FMT-5', expected: [docs(2, 2, 2, 2)], note: 'par conversion' },
  { key: 'ods', extensions: ['.ods', '.ots'], label: 'Classeur ODF', family: 'spreadsheet', origin: 'LibreOffice (et Microsoft)', lot: 'FMT-2', expected: [docs(2, 2, 3, 3), views(2)] },
  { key: 'fods', extensions: ['.fods'], label: 'Classeur ODF à plat', family: 'spreadsheet', origin: 'LibreOffice', lot: 'mission 3 de L', expected: [docs(2, 2, 2, 2)] },
  {
    key: 'csv',
    extensions: ['.csv'],
    label: 'Valeurs séparées (CSV)',
    family: 'spreadsheet',
    origin: 'les deux',
    lot: 'existant',
    expected: [
      { module: 'imports', targets: { import: 2, preview: 1, generate: null, export: null } },
      { module: 'connectors', targets: { import: 2, preview: null, generate: null, export: 2 } },
      { module: 'audit', targets: { import: null, preview: null, generate: null, export: 2 } },
      views(2),
    ],
  },

  /* ------------------------------------------------------------ Présentation (§3.3) */
  { key: 'pptx', extensions: ['.pptx', '.potx', '.ppsx'], label: 'Présentation PowerPoint', family: 'presentation', origin: 'Microsoft, LibreOffice', lot: 'FMT-3', expected: [docs(2, 3, 3, 3, OFFICE)] },
  { key: 'pptm', extensions: ['.pptm', '.potm'], label: 'Présentation PowerPoint avec macros', family: 'presentation', origin: 'Microsoft', lot: 'mission 3 de L', expected: [docs(2, 2, 2, 2)], note: 'macros jamais exécutées' },
  { key: 'ppt', extensions: ['.ppt', '.pot', '.pps'], label: 'PowerPoint 97-2003 (binaire)', family: 'presentation', origin: 'Microsoft', lot: 'FMT-5', expected: [docs(2, 2, 2, 2)], note: 'par conversion' },
  { key: 'odp', extensions: ['.odp', '.otp'], label: 'Présentation ODF (et modèle)', family: 'presentation', origin: 'LibreOffice', lot: 'FMT-3', expected: [docs(2, 3, 3, 3)] },
  // Présentation ODF à plat : fichier XML unique, pas une archive (séparée de `.odp` en mission 2 : aucune extension retirée).
  { key: 'fodp', extensions: ['.fodp'], label: 'Présentation ODF à plat', family: 'presentation', origin: 'LibreOffice', lot: 'mission 3 de L', expected: [docs(2, 3, 3, 3)] },

  /* ------------------------------------------------------------ Autres familles des suites (§3.4) */
  { key: 'odg', extensions: ['.odg', '.otg', '.fodg'], label: 'Dessin ODF', family: 'drawing', origin: 'LibreOffice', lot: 'FMT-6', expected: [docs(2, 2, null, 2)] },
  { key: 'odf', extensions: ['.odf'], label: 'Formule ODF', family: 'formula', origin: 'LibreOffice', lot: 'FMT-6', expected: [docs(1, 1, null, null)] },
  { key: 'odb', extensions: ['.odb'], label: 'Base de données ODF', family: 'database', origin: 'LibreOffice', lot: 'FMT-6', expected: [imports(2)], note: 'import des tables' },
  { key: 'accdb', extensions: ['.accdb', '.mdb'], label: 'Base de données Access', family: 'database', origin: 'Microsoft', lot: 'FMT-6', expected: [imports(2)], note: 'import des tables' },
  { key: 'msg', extensions: ['.msg', '.eml'], label: 'Message électronique', family: 'mail', origin: 'Microsoft', lot: 'FMT-6', expected: [docs(1, 1, null, null)], note: 'import comme pièce' },
  {
    key: 'ics',
    extensions: ['.ics'],
    label: 'Agenda (iCalendar)',
    family: 'calendar',
    origin: 'les deux',
    lot: 'FMT-6',
    expected: [
      { module: 'connectors', targets: { import: 2, preview: null, generate: null, export: 2 } },
      importsPreview(2),
    ],
  },
  { key: 'vcf', extensions: ['.vcf'], label: 'Contacts (vCard)', family: 'calendar', origin: 'les deux', lot: 'FMT-6', expected: [importsPreview(2)] },
  { key: 'pdf', extensions: ['.pdf'], label: 'PDF', family: 'pdf', origin: 'sortie commune aux deux suites', lot: 'FMT-4', expected: [docs(null, 3, null, 3, { distribute: 3, essential: ['distribute'] }), views(2)], note: 'export de tout document, prévisualisation fidèle (convertisseur facultatif) ; vues et plannings imprimés par Project OS' },

  /* ------------------------------------------------------------ Produits vendus à part (§3.5, R-20) */
  { key: 'mpp', extensions: ['.mpp', '.mpx'], label: 'Planification de projet (et XML de projet)', family: 'project', origin: 'produit à part', lot: 'FMT-6', expected: [importsPreview(2), docs(null, 1, null, 2)], note: 'MPX et XML de projet : tâches, dates, dépendances et ressources. MPP binaire par le lecteur facultatif préparé sur le poste (MPXJ, Java 21), pas fourni avec l’installation (décision ouverte) ; sinon, enregistrer en XML dans l’outil de planification.' },
  { key: 'vsdx', extensions: ['.vsdx', '.vsd'], label: 'Diagramme', family: 'diagram', origin: 'produit à part', lot: 'FMT-6', expected: [docs(1, 3, null, 2)], note: 'import comme pièce ; export du graphe des dépendances' },
  { key: 'one', extensions: ['.one'], label: 'Bloc-notes', family: 'notes', origin: 'produit à part', lot: 'FMT-6', expected: [docs(1, 1, null, null)], note: 'lecteur local facultatif. Sections de texte et tableaux textuels, pages et pertes visibles ; original conservé, aucun éditeur ni rendu complet.', technicalNote: 'testé sous Linux, Windows non qualifié ; onenote_parser 2.0.0 audité sous exception MPL ciblée ; corpus binaire fictif redistribuable, aucun contenu historique en quarantaine repris (R-44, `docs/formats/ECHANTILLONS_TIERS.md`). Sections ONE seulement ; ONEPKG non qualifié.' },
  { key: 'pub', extensions: ['.pub'], label: 'Publication', family: 'publication', origin: 'produit à part', lot: 'FMT-6', expected: [docs(1, 3, null, 3)], note: 'import comme pièce, aperçu par conversion, export en PDF' },
];

export function inventoryFormat(key: string): InventoryFormat | undefined {
  return FORMAT_INVENTORY.find((f) => f.key === key);
}
