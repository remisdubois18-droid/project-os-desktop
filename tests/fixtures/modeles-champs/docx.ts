/** Modèle Word de la méthode à champs du chantier B2 (Node seulement : le projet de l'interface ne l'importe pas). */
import { p, writeDocx } from '../documents/docx-builder';

/** Modèle Word dont les emplacements portent les noms des champs de `champsMethod`. */
export function writeChampsDocx(path: string): string {
  const body = [
    p('Projet : {{projet}}'),
    p('Nature : {{nature}}'),
    p('Échéance : {{echeance}}'),
    p('Montant : {{montant}}'),
    p('Rédacteur : {{redacteur}}'),
    p('Référence : {{reference}}'),
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>',
  ].join('');
  return writeDocx(path, body, 'En-tête');
}
