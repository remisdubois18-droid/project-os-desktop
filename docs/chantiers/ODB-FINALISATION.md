# ODB-FINALISATION — Import des bases LibreOffice (.odb) : documents à jour, conduite hors Debian 13, essais réels préparés

- Chantier inscrit le 2026-12-05 par la coordination (D-282 : finaliser les anciens chantiers actifs) ; reprend les restes de ODB
  (`CORR-ODB.md`) et ODB-PACK (`CORR-ODB-PACK.md`), d'après leur bilan de reprise (lecture seule, niveau 1) ; passage CH-308.
  ODB-PACK : rien ne reste dans ses fichiers ; il sera clos par la coordination à l'intégration de la tranche 1. La preuve réelle sur
  Debian 13 (tranche « T-D ») attend une décision du propriétaire (P1) et n'est pas dans cette consigne. *(Orchestrateur, moment A, D-282.)*

## Décisions de la coordination (D-267, au plus prudent, réversibles)

- La règle de la preuve est déjà tranchée par le propriétaire (D-267, réponse 4 : « Oui, comme pour Access ») : Q10 et le point
  (a).5 de `DECISIONS_OUVERTES_PROPRIETAIRE.md` sont **répondus** ; les documents qui les disent ouverts sont faux.
- **Pas de lecteur `.odb` sous Windows dans ce chantier** (à proposer au propriétaire, P2) ; en attendant, l'écran donne la
  **conduite** : ouvrir la base dans LibreOffice Base, copier la table dans Calc, l'enregistrer en XLSX ou CSV, puis l'importer
  (même conduite que pour `.mpp` et `.ods`, qui ne sont pas lus directement).
- Bubblewrap reste exigé en version `0.12.0` exacte tant qu'une preuve ne montre pas autre chose ; les ressources ODB restent dans le
  paquet Windows (inertes) jusqu'à la prochaine recette Windows ; la matrice dit « dernière preuve réelle : 13 octobre 2026 ».

## Tranche 1 — documents et conduite hors Debian 13 (niveau 2 : Sonnet 5.5, effort moyen)

Branche `claude/odb-fin-1`, partie de `claude/orch-sauvegarde`. **UC** : UC-06. *(Orchestrateur, moment A, D-282.)*

1. **Documents** : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` (Q10 seulement : répondue par D-267 (4)) ;
   `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (point (a).5 et la ligne Debian de la section (d) seulement : répondus) ;
   `docs/formats/COMPOSANTS_FACULTATIFS.md` (l. 58-80 et section ODB : plus d'« échec de formats-matrix », ODB rangé comme Access) ;
   `docs/chantiers/CORR-ODB.md` et `docs/chantiers/CORR-ODB-PACK.md` (note d'état : accord A/B du 13 octobre, restes repris ici).
2. **Conduite hors Debian 13** : `src/backend/modules/imports/odb.ts` (les deux messages `PLATFORM_UNSUPPORTED` seulement : la
   conduite ci-dessus, en mots simples, avec « XLSX ou CSV ») ; `src/renderer/features/imports/ImportWizard.tsx` (l. ~276-278 : pas de
   bouton « Réessayer le lecteur ODB » quand l'état est `unsupported`) ; `docs/formats/ODB.md` (paragraphe « Disponibilité ») ;
   ligne `limits` d'ODB dans `src/core/imports/formats.ts` si elle doit le dire, avec `docs/formats/MATRICE.md` régénéré par l'outil du
   dépôt. **Ne pas toucher** le texte `partial` que `tests/e2e/formats.spec.ts` l. 145 vérifie mot pour mot.
3. **Essais rouges d'abord** : `tests/unit/imports-odb.test.ts` (le message contient « XLSX ou CSV », aucun code technique) ;
   nouveau `tests/e2e/imports-odb-conduite.spec.ts` (sur ce poste, qui n'est pas un Debian 13 préparé : pas de bouton « Réessayer » ;
   choisir `resources/odb/probes/hsqldb.odb` est refusé avec la conduite, sans aucune écriture). **Mutations** : retirer la conduite ;
   rendre le bouton.
4. Vérifications : `npm run typecheck`, `npm run lint:boundaries`, vitest des essais ODB et de la matrice (un à la fois),
   `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/imports-odb-conduite.spec.ts
   tests/e2e/formats.spec.ts`. **Jamais** : le registre, `.github/`, `odb-isolation.ts`, la passerelle Python, les bornes de sécurité.

## Tranche 2 — essais réels préparés, sans machine Debian (niveau 1 : Opus 5.5, effort moyen)

Branche `claude/odb-fin-2`, partie de `claude/orch-sauvegarde` ; en parallèle de la tranche 1 (fichiers distincts). **UC** : UC-06.

1. `tests/fixtures/imports/odb/e2e-installation.ts` : ne plus monter `/workspace` sans condition (l. ~52 ; Bubblewrap refuse une
   source absente) : monter le dépôt courant et seulement des dossiers qui existent ; profil de polices « bureau ».
2. `tests/fixtures/imports/odb/runtime.ts` : reprendre le commit `f0567502d` de `origin/reprise/2026-10-14-odb-nonregression`
   (séparation des polices des essais de données et des essais de bureau) ; dire au journal ce qui est repris, ligne par ligne.
3. Nouveau `tests/unit/odb-fixtures.test.ts` (portage vitest de `tests/odb-fonts/profile.node.mjs` sur une arborescence fictive).
   Rouges d'abord : le lanceur ne contient pas un `/workspace` absent ; le profil bureau choisit `/usr/share/fonts`.
4. Vérifications : `npm run typecheck`, vitest des essais unitaires ODB. Aucun code produit ; **jamais** `src/`, le registre,
   `.github/`. La preuve réelle (tranche T-D) n'est pas faite ici.

## Fichiers attribués

- Tranche 1 : `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` (Q10), `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` ((a).5 et ligne Debian de
  (d)), `docs/formats/COMPOSANTS_FACULTATIFS.md`, `docs/formats/ODB.md`, `docs/formats/MATRICE.md` (régénéré), `docs/chantiers/CORR-ODB.md`,
  `docs/chantiers/CORR-ODB-PACK.md`, `src/backend/modules/imports/odb.ts` (messages `PLATFORM_UNSUPPORTED`),
  `src/renderer/features/imports/ImportWizard.tsx` (bouton du lecteur ODB), `src/core/imports/formats.ts` (ligne `limits` d'ODB),
  `tests/unit/imports-odb.test.ts`, `tests/e2e/imports-odb-conduite.spec.ts` (nouveau), ce journal.
- Tranche 2 : `tests/fixtures/imports/odb/e2e-installation.ts`, `tests/fixtures/imports/odb/runtime.ts`,
  `tests/unit/odb-fixtures.test.ts` (nouveau), ce journal.

## Journal
