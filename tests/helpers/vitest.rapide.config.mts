// Suite rapide (US-024) : `npm run test:rapide`. Même construction que `vitest.config.mts` (profil du poste compris), avec
// les fichiers de `INCLUDE_RAPIDE` moins `EXCLURE_RAPIDE` (`config-essais.mts`). La suite complète reste `npm test`.
// Profil normal : un processus par cœur (la suite complète garde le défaut de Vitest, cœurs - 1) ; profil lent : inchangé.
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { EXCLURE_RAPIDE, INCLUDE_RAPIDE, construireConfig } from './config-essais.mjs';
import { profilEssais } from './profil-essais.mjs';

const profil = profilEssais();
const rapide = profil.nom === 'normal' && profil.maxWorkers === undefined ? { ...profil, maxWorkers: availableParallelism() } : profil;
export default defineConfig(construireConfig(rapide, { racine: fileURLToPath(new URL('../..', import.meta.url)), include: INCLUDE_RAPIDE, exclude: EXCLURE_RAPIDE }));
