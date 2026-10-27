# Vérification V11b2 — passe e2e complète, fichiers M à Z (2026-10-27)

Session de vérification, **aucune correction de code**. Branche `claude/v11b2-e2e-m-z`.

## SHA vérifié

`8f6bfc242a1ab7660517c564ee7a9bbc00e45231` (tête de `claude/scr-integration` au démarrage ; `git rev-parse origin/claude/scr-integration` identique ; fiche présente). `git diff --stat 17696dbf..HEAD -- src tests scripts package.json` : vide → code identique à `17696dbf` / `6fe716e4` (résultat vérifié).

## Préparation (commandes exécutées, toutes en succès)

| Étape | Commande | Durée | Sortie |
|---|---|---|---|
| 1 | `npm ci --ignore-scripts` | 10 s | OK |
| 2 | `apt-get update -qq && apt-get install -y -qq bubblewrap` | 6 s | bubblewrap 0.9.0, `/usr/bin/bwrap` |
| 3 | `rustup toolchain install 1.90.0 --profile minimal` puis `node scripts/one/build.mjs --cargo … --rustc …` | 54 s | `build/one/linux-x64`, 143 fichiers, binaire 1 056 704 octets, cible qualifiée |
| 4 | `NODE_USE_ENV_PROXY=1 npm run prepare:access` | 5 s | « Lecteur Access préparé et testé : build/access (Jackcess 5.0.3) » |
| 5 | `node scripts/build.mjs` puis `node scripts/ensure-electron.mjs` | 14 s | Build OK ; Electron : tentative 1/3 échouée (`AssertionError assert(!this.paused)`, `undici/lib/dispatcher/client-h1.js:374`, réseau/proxy lors du téléchargement), tentative 2 réussie : « Binaire d'Electron installé et prêt … après 2 tentatives ». Pas d'erreur « failed to install correctly ». |

## Passe e2e

Commande, pour chacun des 70 fichiers `tests/e2e/[m-z]*.spec.ts`, un par un : `node scripts/run-e2e.mjs tests/e2e/<fichier> --reporter=list` (journaux conservés dans la session ; code de sortie 0 pour les 70).

**Total : 70 fichiers, 103 essais — 102 passés, 1 ignoré, 0 échoué, 0 instable.** Durée cumulée ≈ 850 s.

Aucun échec : pas de relance isolée nécessaire, pas de cause à rapporter.

### Essai ignoré

- `tests/e2e/vault.spec.ts:89` « empaqueté : trousseau du système (DPAPI)… » — motif réel (ligne 90) : `test.skip(!process.env.PROJECT_OS_E2E_EXECUTABLE, 'nécessite l’exécutable empaqueté …')` ; variable non posée, pas d'exécutable empaqueté ici. Attendu par la fiche. Ce parcours n'a **pas** tourné.

### Comptes par fichier (passés / ignorés / échoués / instables)

| Fichier | P | I | É | Inst |
|---|---|---|---|---|
| meetings-invite | 2 | 0 | 0 | 0 |
| meetings-public-screen | 2 | 0 | 0 | 0 |
| meetings-slide-page | 1 | 0 | 0 | 0 |
| meetings-slides | 2 | 0 | 0 | 0 |
| meetings | 3 | 0 | 0 | 0 |
| method-deprecation | 1 | 0 | 0 | 0 |
| migration | 3 | 0 | 0 | 0 |
| milestone-suggestion | 1 | 0 | 0 | 0 |
| module-data | 1 | 0 | 0 | 0 |
| opening-progress | 1 | 0 | 0 | 0 |
| packs | 1 | 0 | 0 | 0 |
| partage-projet | 2 | 0 | 0 | 0 |
| permissions | 3 | 0 | 0 | 0 |
| phase-roles | 1 | 0 | 0 | 0 |
| phases | 1 | 0 | 0 | 0 |
| pil-boutons-droits | 1 | 0 | 0 | 0 |
| pil-champ-personne | 1 | 0 | 0 | 0 |
| pil-mon-travail | 1 | 0 | 0 | 0 |
| pil-voir-tout | 1 | 0 | 0 | 0 |
| portfolio-export-vsdx | 1 | 0 | 0 | 0 |
| portfolio | 1 | 0 | 0 | 0 |
| print-port | 1 | 0 | 0 | 0 |
| project-form | 1 | 0 | 0 | 0 |
| proposals | 1 | 0 | 0 | 0 |
| providers-meeting-source | 1 | 0 | 0 | 0 |
| providers | 1 | 0 | 0 | 0 |
| rappels | 3 | 0 | 0 | 0 |
| recordings-micro | 1 | 0 | 0 | 0 |
| recordings-shares | 2 | 0 | 0 | 0 |
| recordings | 2 | 0 | 0 | 0 |
| resilience | 1 | 0 | 0 | 0 |
| risks | 2 | 0 | 0 | 0 |
| rules | 1 | 0 | 0 | 0 |
| sauvegarde-programmee | 1 | 0 | 0 | 0 |
| save-dialog | 1 | 0 | 0 | 0 |
| scr-seance-compte-rendu | 1 | 0 | 0 | 0 |
| sec2b-import-dossier | 2 | 0 | 0 | 0 |
| sec2c-journal | 1 | 0 | 0 | 0 |
| securite-ipc | 3 | 0 | 0 | 0 |
| stu-bibliotheque | 1 | 0 | 0 | 0 |
| stu-brouillon-conflit | 1 | 0 | 0 | 0 |
| stu-depart | 1 | 0 | 0 | 0 |
| stu-export-anonyme | 1 | 0 | 0 | 0 |
| stu-jalons | 1 | 0 | 0 | 0 |
| stu-migration-copie | 2 | 0 | 0 | 0 |
| stu-partage-import | 1 | 0 | 0 | 0 |
| studio-2 | 2 | 0 | 0 | 0 |
| studio-garde-sortie | 1 | 0 | 0 | 0 |
| studio | 3 | 0 | 0 | 0 |
| sync-capacites | 4 | 0 | 0 | 0 |
| sync-conflicts | 1 | 0 | 0 | 0 |
| sync-dossier-recuperation | 1 | 0 | 0 | 0 |
| sync-move-leave | 1 | 0 | 0 | 0 |
| sync | 1 | 0 | 0 | 0 |
| team-setup | 1 | 0 | 0 | 0 |
| tranche1 | 4 | 0 | 0 | 0 |
| transition-scope | 1 | 0 | 0 | 0 |
| uc08-copie-regle | 1 | 0 | 0 | 0 |
| uc08-lecture-limitee | 1 | 0 | 0 | 0 |
| ux-charte-captures | 1 | 0 | 0 | 0 |
| ux-droits-sans-trace | 1 | 0 | 0 | 0 |
| ux-gains-rapides | 1 | 0 | 0 | 0 |
| ux-garde-sortie | 1 | 0 | 0 | 0 |
| ux-mon-travail-liste | 3 | 0 | 0 | 0 |
| ux-personnalisation | 1 | 0 | 0 | 0 |
| ux-six-familles | 2 | 0 | 0 | 0 |
| vault | 2 | 1 | 0 | 0 |
| view-columns | 1 | 0 | 0 | 0 |
| workflow-models | 1 | 0 | 0 | 0 |
| workspace-lock | 1 | 0 | 0 | 0 |

## Limites et points ouverts

- **Plage M–Z uniquement** : `documents-one.spec.ts` et `imports-access.spec.ts` / `imports-odb.spec.ts` / `extensions-host.spec.ts` commencent par d, i, e : hors `[m-z]`, **non joués ici**. Les composants OneNote et Access ont été préparés et construits avec succès, mais aucun des fichiers M–Z attribués ne les exerce à ma connaissance (je n'ai pas cherché de dépendance indirecte) ; la preuve OneNote/Access relève de la session A–L (V11b1). L'ODB réel n'a pas été tenté (consigne).
- Exécutable empaqueté non disponible : `vault.spec.ts:89` ignoré, parcours empaqueté non vérifié.
- Exécution sous `xvfb-run` en root dans un conteneur Linux ; ni Windows ni macOS. Bac à sable non-root (`POS_E2E_SANDBOX_USER`) non exercé.
- Premier téléchargement d'Electron échoué par une assertion undici (réseau/proxy), résolu automatiquement à la 2ᵉ tentative ; à surveiller comme source d'instabilité de préparation, pas d'un test.
- Les comptes ci-dessus viennent des lignes de synthèse de Playwright (`--reporter=list`) ; une passe verte e2e ne remplace pas la vérification des UC non couverts par ces fichiers.
