import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { construireConfig } from './tests/helpers/config-essais.mjs';
import { profilEssais } from './tests/helpers/profil-essais.mjs';

// Le profil (délais majorés, nombre de processus) dépend du poste : voir `tests/helpers/profil-essais.mts`.
// Hors Windows, la configuration résolue est celle d'avant, à l'identique (mêmes fichiers, mêmes délais, aucun greffon) :
// `tests/helpers/profil-essais.test.ts` la compare à la liste écrite en dur. Sous Windows, profil « lent ».
export default defineConfig(construireConfig(profilEssais(), { racine: fileURLToPath(new URL('.', import.meta.url)) }));
