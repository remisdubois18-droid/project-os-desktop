/**
 * Liste agrégée des déclarations de formats (chantier L ; nom fixé par la fiche du chantier). Un module qui publie ses
 * déclarations dans ses propres fichiers le signale à la coordination, qui fait ajouter ici la ligne d'import
 * (NOUVEAU-KLMN-3). Tant qu'un module n'y figure pas, ses lignes restent « non déclaré par son module ».
 * Branchés : module Documents (L), import de projets et journal (coordination, EC-45, relance 2 de L). À venir :
 * connecteurs (M), après leur intégration.
 */
import { AUDIT_FORMATS } from '../backup/formats';
import { IMPORTS_FORMATS } from '../imports/formats';
import { DOCUMENTS_FORMATS } from './documents';
import type { FormatDeclaration } from './types';

export const FORMAT_DECLARATIONS: readonly FormatDeclaration[] = [...DOCUMENTS_FORMATS, ...IMPORTS_FORMATS, ...AUDIT_FORMATS];
