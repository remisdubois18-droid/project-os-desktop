/**
 * Déclaration des formats pris en charge — type publié par le chantier L (lot FMT-0, décision R-02 et R-20,
 * conception `docs/conception/FORMATS.md` §2). Logique pure, sans dépendance.
 *
 * Règles :
 * - chaque module qui traite un format le déclare DANS SES PROPRES FICHIERS avec ce type (revue du moment A,
 *   NOUVEAU-KLMN-3) ; la liste agrégée est `declarations.ts` (chantier L) ;
 * - une opération n'est « couverte » que si au moins un test du dépôt la prouve : chaque fichier cité (test Vitest,
 *   `tests/unit` ou `tests/integration`) est exécuté par `tests/unit/formats-matrix.test.ts`, et la marque
 *   `proofTag(format, opération)` doit figurer dans le titre d'un test réellement PASSÉ (ni ignoré, ni « à faire », ni
 *   en échec ; le titre d'un bloc `describe` ne compte pas) ; la vérification échoue sinon ;
 * - « non testé » : le code accepte le format pour cette opération, sans test qui le prouve ;
 * - une opération absente de la déclaration reste « à faire » (cible de l'inventaire) : aucun format n'est retiré en
 *   silence ; un module qui n'a encore rien déclaré laisse ses lignes « non déclaré par son module », jamais
 *   « couvert ».
 */

export const FORMAT_OPERATIONS = ['import', 'preview', 'generate', 'export'] as const;
export type FormatOperation = (typeof FORMAT_OPERATIONS)[number];

export const OPERATION_LABELS: Record<FormatOperation, string> = {
  import: 'Importer',
  preview: 'Prévisualiser',
  generate: 'Générer',
  export: 'Exporter',
};

/** Fidélité (FORMATS.md §2) : F1 texte seul, F2 structure conservée, F3 fidèle. F0 = non pris en charge. */
export type Fidelity = 1 | 2 | 3;

export const FIDELITY_LABELS: Record<Fidelity, string> = {
  1: 'texte seul',
  2: 'structure conservée',
  3: 'fidèle',
};

export const FORMAT_FAMILIES = [
  'text',
  'spreadsheet',
  'presentation',
  'drawing',
  'formula',
  'database',
  'mail',
  'calendar',
  'pdf',
  'project',
  'diagram',
  'notes',
  'publication',
] as const;
export type FormatFamily = (typeof FORMAT_FAMILIES)[number];

export const FAMILY_LABELS: Record<FormatFamily, string> = {
  text: 'Traitement de texte',
  spreadsheet: 'Tableur',
  presentation: 'Présentation',
  drawing: 'Dessin',
  formula: 'Formules',
  database: 'Base de données',
  mail: 'Messagerie',
  calendar: 'Agenda et contacts',
  pdf: 'PDF',
  project: 'Planification de projet (produit à part)',
  diagram: 'Diagrammes (produit à part)',
  notes: 'Notes (produit à part)',
  publication: 'Publication (produit à part)',
};

/**
 * Modules qui traitent des formats, avec leur responsable au registre des responsabilités (pour dire à qui revient
 * une ligne « non déclarée »).
 */
export const FORMAT_MODULES = {
  documents: { label: 'Documents', owner: 'chantier L' },
  imports: { label: 'Import de projets', owner: 'coordination' },
  audit: { label: 'Journal', owner: 'coordination' },
  connectors: { label: 'Connecteurs', owner: 'chantier M' },
  // Mission 3 de L (point 4) : export des vues de la méthode (`documents.exportView`), déclaré par L.
  views: { label: 'Export des vues', owner: 'chantier L' },
} as const;
export type FormatModule = keyof typeof FORMAT_MODULES;

/** Opération déclarée par un module pour un format. */
export type OperationDeclaration =
  | {
      state: 'covered';
      fidelity: Fidelity;
      /** Fichiers de test Vitest (chemins depuis la racine du dépôt) dont un test passé porte la marque `proofTag(format, opération)`. */
      proofs: string[];
      /** Ce qui est couvert, en une phrase. */
      detail: string;
      /**
       * Couvert **seulement si un convertisseur facultatif est présent sur le poste** (mission 4 de L, FMT-4 et FMT-5 ;
       * ADR-L3-2) : la chaîne du produit est prouvée (convertisseur simulé, comportement sans convertisseur) ; la
       * conversion réelle dépend du convertisseur et de sa version (limite écrite dans la déclaration).
       */
      converter?: true;
      /** Sous-ensemble seulement : restriction affichée dans la case principale, jamais seulement en infobulle. */
      partial?: string;
    }
  | {
      state: 'untested';
      /** Fidélité visée par le code (sans preuve). */
      fidelity?: Fidelity;
      detail: string;
    };

export interface FormatDeclaration {
  /** Clé de l'inventaire (`inventory.ts`). */
  format: string;
  module: FormatModule;
  operations: Partial<Record<FormatOperation, OperationDeclaration>>;
  /** Import comme modèle après conversion ; distinct de la génération dans le format source (XLSB → XLSX). */
  importAsTemplate?: true;
  /** Limites connues, écrites telles quelles dans la matrice et à l'écran. */
  limits?: string[];
}

/** Cible attendue d'un module pour un format ; `null` = sans objet pour ce module. */
export interface ExpectedTargets {
  module: FormatModule;
  targets: Partial<Record<FormatOperation, Fidelity | null>>;
}

export interface InventoryFormat {
  key: string;
  /** Extensions (minuscules, avec le point). */
  extensions: string[];
  label: string;
  family: FormatFamily;
  /** Suites ou produits d'origine (information). */
  origin: string;
  /** Lot prévu (FORMATS.md §5). */
  lot: string;
  /** Modules attendus et cibles proposées (FORMATS.md §3, entre crochets). */
  expected: ExpectedTargets[];
  /** Précision de l'inventaire (conversion nécessaire, contenu actif…), affichée sous le nom : sans identifiant technique (demande U-4). */
  note?: string;
  /**
   * Précision technique (référence d'écart ou de décision, chemin du dépôt) : seulement dans « Détails techniques » et
   * dans `docs/formats/MATRICE.md` (MC73-L-2).
   */
  technicalNote?: string;
}

/** Marque qu'un test doit porter dans son titre pour prouver une case de la matrice. */
export function proofTag(format: string, operation: FormatOperation): string {
  return `formats:${format}:${operation}`;
}
