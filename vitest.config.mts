import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { construireConfig } from './tests/helpers/config-essais.mjs';
import { profilEssais } from './tests/helpers/profil-essais.mjs';

// Le profil (délais majorés, nombre de processus) dépend du poste : voir `tests/helpers/profil-essais.mts`.
// Hors Windows, la configuration résolue est celle d'avant, à l'identique (mêmes fichiers, mêmes délais, aucun greffon) :
// `tests/helpers/profil-essais.test.ts` la compare à la liste écrite en dur. Sous Windows, profil « lent ».
const config = construireConfig(profilEssais(), { racine: fileURLToPath(new URL('.', import.meta.url)) });

// Rejeu de la recette Windows sous le Node d'Electron (étape « Read-only removals under Electron's Node » seulement) :
// `POS_TEST_REJEU_ELECTRON=1` ajoute le montage `tests/setup-rejeu-electron.ts` (`process.defaultApp`). Variable absente :
// configuration ci-dessus, inchangée.
const rejeu = process.env.POS_TEST_REJEU_ELECTRON;
if (rejeu !== undefined && rejeu !== '' && rejeu !== '1') throw new Error(`POS_TEST_REJEU_ELECTRON vaut « 1 » ou est absente (reçu « ${rejeu} »).`);
const setupFiles = (fichiers: string | string[] | undefined): string[] => (fichiers === undefined ? [] : Array.isArray(fichiers) ? fichiers : [fichiers]);

export default defineConfig(rejeu === '1' ? { ...config, test: { ...config.test, setupFiles: [...setupFiles(config.test?.setupFiles), 'tests/setup-rejeu-electron.ts'] } } : config);
