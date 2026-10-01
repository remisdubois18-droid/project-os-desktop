/**
 * Fichiers d'essai tiers repris sous licence libre (décision du propriétaire R-44) : intacts, avec leur licence et leur
 * provenance (`tiers/<projet>/PROVENANCE.md`) ; revue de licence : `docs/formats/ECHANTILLONS_TIERS.md`. Essais seulement.
 */
import { join } from 'node:path';

/** Fichiers d'essai de libvisio (MPL 2.0). */
export const TIERS_DIR = join(__dirname, 'tiers', 'libvisio');

/** Fichiers repris et texte attendu (lu par LibreOffice Draw puis par le lecteur `.odg` de Project OS). */
export const LIBVISIO_SAMPLES = [
  { file: 'Visio5TextFieldsWithUnits.vsd', version: 'Visio 5', text: ['Example testing text'] },
  { file: 'Visio6TextFieldsWithUnits.vsd', version: 'Visio 2000', text: ['Text with [cm] units 1.0 cm', 'Text without any units 1.0'] },
  { file: 'Visio11TextFieldsWithUnits.vsd', version: 'Visio 2003', text: ['Number1 with unit [cm] 1 cm', 'Number 1 with [%] unit 1%'] },
] as const;
