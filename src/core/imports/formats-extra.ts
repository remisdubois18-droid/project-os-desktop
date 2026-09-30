/**
 * Déclarations des formats du lot R6 (chantier R, EC-45) — fichier NOUVEAU et NON BRANCHÉ (NOUVEAU-V7-09) : ni
 * `formats.ts` ni la liste agrégée (`core/formats/declarations.ts`, chantier L) ni `docs/formats/MATRICE.md` ne sont
 * modifiés par R. Le branchement, la régénération de la matrice et la correction de sa limite UTF-16 sont faits par la
 * coordination.
 *
 * État honnête au lot R6 : les lectures sont écrites et testées (`tests/unit/imports-formats-extra.test.ts`), mais
 * l'import ne les appelle pas encore — le contrat `ImportSource.format` n'admet que `csv` et `xlsx` (demande R-3).
 * Aucune case n'est donc « couverte » : `untested` ne doit PAS être branché tel quel ; à la réponse à R-3, R branche
 * le service, prouve les cases par des tests d'intégration marqués (`formats:vcf:preview`…) et passe ces
 * déclarations à `covered`.
 *
 * Clés de l'inventaire (`core/formats/inventory.ts`) : `vcf` (contacts) et `mpp` (planification, extensions `.mpp` et
 * `.mpx`, « et XML de projet »). Le `.mpp` binaire reste hors mission (convertisseur et licence).
 */
import type { FormatDeclaration } from '../formats/types';

/** Limite commune rappelée pour la matrice (correction de la limite UTF-16 : coordination, NOUVEAU-V7-09). */
export const UTF16_LIMIT = 'UTF-16 LE avec BOM (« Texte Unicode ») lu de bout en bout ; UTF-16 BE ou sans BOM signalé et refusé (enregistrer en UTF-8).';

export const IMPORTS_FORMATS_EXTRA: readonly FormatDeclaration[] = [
  {
    format: 'vcf',
    module: 'imports',
    operations: {
      preview: { state: 'untested', fidelity: 1, detail: 'Lecture vCard 2.1, 3.0 et 4.0 prête (`src/core/imports/vcard.ts`, une fiche = une ligne) ; non branchée à l’import (demande R-3).' },
      import: { state: 'untested', fidelity: 2, detail: 'Contacts importés comme objets avec les correspondances et contrôles du CSV, après branchement (demande R-3).' },
    },
    limits: ['Photos, logos, sons et clés gardés sans être décodés ; fiches imbriquées (AGENT) rattachées à la fiche englobante.', UTF16_LIMIT],
  },
  {
    format: 'mpp',
    module: 'imports',
    operations: {
      preview: {
        state: 'untested',
        fidelity: 1,
        detail: 'Lecture MPX (`src/core/imports/mpx.ts`) et XML de projet MSPDI (`src/core/imports/mspdi.ts`) prête : tâches, dates, jalons, prédécesseurs, ressources ; non branchée à l’import (demande R-3).',
      },
      import: { state: 'untested', fidelity: 2, detail: 'Tâches importées comme objets (dates converties, liens de prédécesseurs en texte) après branchement (demande R-3).' },
    },
    limits: [
      '.mpp binaire non lu (convertisseur et licence, hors mission) : enregistrer en XML depuis l’outil de planification.',
      'Aucun calendrier appliqué : durées en heures telles que le fichier les donne ; dépendances importées comme texte, pas encore comme liens.',
      'MPX : dates selon l’ordre déclaré par le fichier (enregistrement 12) ; année sur deux chiffres lue 2000 à 2069 ou 1970 à 1999.',
    ],
  },
];
