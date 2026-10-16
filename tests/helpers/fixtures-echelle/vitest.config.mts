// Configuration du Vitest séparé de `tests/helpers/profil-essais.test.ts` : la configuration livrée (même construction),
// appliquée aux seuls fichiers de ce dossier. Le profil vient de l'environnement (`POS_TEST_PROFIL`, `POS_TEST_ECHELLE`).
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { construireConfig } from '../config-essais.mjs';
import { profilEssais } from '../profil-essais.mjs';

export default defineConfig(
  construireConfig(profilEssais(), {
    racine: fileURLToPath(new URL('../../..', import.meta.url)),
    include: ['tests/helpers/fixtures-echelle/*.fixture.ts'],
  }),
);
