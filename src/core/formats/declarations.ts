/**
 * Liste agrégée des déclarations de formats (chantier L ; nom fixé par la fiche du chantier). Un module qui publie ses
 * déclarations dans ses propres fichiers le signale à la coordination, qui fait ajouter ici la ligne d'import
 * (NOUVEAU-KLMN-3). Tant qu'un module n'y figure pas, ses lignes restent « non déclaré par son module ».
 * Branchés : module Documents (L), import de projets et journal (coordination, EC-45, relance 2 de L), connecteurs
 * (chantier M, intégré ; relance 3 de L) ; export des vues de la méthode (L, mission 3) ; conversions par le
 * convertisseur facultatif et formats importés comme pièce (L, mission 4) ; formats du lot R6 de l'import (chantier R,
 * `imports/formats-extra.ts`, branchés par L sur choix de la coordination, LIV-20260930-2210-L).
 */
import { AUDIT_FORMATS } from '../backup/formats';
import { CONNECTORS_FORMATS } from '../connectors/formats';
import { IMPORTS_FORMATS } from '../imports/formats';
import { IMPORTS_FORMATS_EXTRA } from '../imports/formats-extra';
import { CONVERSIONS_FORMATS } from './conversions';
import { DOCUMENTS_FORMATS } from './documents';
import { PIECES_FORMATS } from './pieces';
import { VIEWS_FORMATS } from './views';
import type { FormatDeclaration } from './types';

export const FORMAT_DECLARATIONS: readonly FormatDeclaration[] = [...DOCUMENTS_FORMATS, ...CONVERSIONS_FORMATS, ...PIECES_FORMATS, ...VIEWS_FORMATS, ...IMPORTS_FORMATS, ...IMPORTS_FORMATS_EXTRA, ...AUDIT_FORMATS, ...CONNECTORS_FORMATS];
