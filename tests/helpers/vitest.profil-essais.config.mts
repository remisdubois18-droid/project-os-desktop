// Essais du profil d'exécution (`tests/helpers/**/*.test.ts`), hors de la suite pour que la configuration hors Windows
// reste strictement celle d'avant : `npx vitest run --config tests/helpers/vitest.profil-essais.config.mts`.
// Même construction que `vitest.config.mts` (profil du poste compris : lent sous Windows), autres fichiers seulement.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { INCLUDE_PROFIL, construireConfig } from './config-essais.mjs';
import { profilEssais } from './profil-essais.mjs';

export default defineConfig(construireConfig(profilEssais(), { racine: fileURLToPath(new URL('../..', import.meta.url)), include: INCLUDE_PROFIL }));
