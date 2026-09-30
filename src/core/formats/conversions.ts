/**
 * Formats traités par le module Documents **au moyen du convertisseur facultatif** du poste (mission 4 de L ; FMT-4 et
 * FMT-5 ; ADR-L3-2). Déclarations à part des adaptateurs (`documents.ts`) : aucune n'a d'adaptateur propre ; chaque
 * opération couverte l'est « avec convertisseur » (`converter: true`), prouvée par un convertisseur simulé et par le
 * comportement sans convertisseur.
 */
import type { FormatDeclaration } from './types';

const PDF_FLOW = 'tests/integration/formats-pdf.test.ts';

/** Limites communes des conversions. */
export const CONVERSION_LIMITS = [
  'Convertisseur facultatif : LibreOffice déjà installé sur le poste (jamais téléchargé ni fourni) ; détecté par la variable `PROJECT_OS_CONVERTER`, le `PATH` ou ses chemins usuels, et essayé par une conversion témoin par famille (texte, classeur, présentation) ; sans lui, l’opération est à faire et le dit.',
  'Conversion isolée : copie du fichier dans un dossier temporaire supprimé ensuite, profil jetable, macros désactivées et liens non mis à jour dans ce profil (réglages de LibreOffice 24.2 ; effet non vérifié ici), délai de 120 s, taille du résultat bornée à 50 Mo.',
  'Conversion réelle non vérifiée dans l’environnement de développement (LibreOffice sans Writer, Calc ni Impress) : chaîne prouvée avec un convertisseur simulé ; fidélité réelle à vérifier en recette.',
];

export const CONVERSIONS_FORMATS: readonly FormatDeclaration[] = [
  {
    format: 'pdf',
    module: 'documents',
    operations: {
      export: {
        state: 'covered',
        fidelity: 3,
        converter: true,
        proofs: [PDF_FLOW],
        detail: 'export PDF d’une version de document (textes, classeurs et présentations des formats du module) par le convertisseur facultatif : fichier dérivé écrit hors de l’espace, jamais une nouvelle version ; en-tête PDF contrôlé avant l’écriture ; sans convertisseur pour la famille du document : refus expliqué, rien d’écrit',
      },
    },
    limits: [...CONVERSION_LIMITS, 'Aperçu fidèle par le PDF (lecteur PDF de Chromium) : à faire.'],
  },
];
