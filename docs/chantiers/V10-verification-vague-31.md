# V10 — Vérification de la tête finale après CONN-S3c-2 : suite vitest complète (composants préparés) et e2e des connecteurs

- **Branche** : `claude/v10-verification` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : preuve d'intégration (CLAUDE.md « Restitution ») ; UC-39 (descripteur Azure DevOps Server)
- **État** : lancé le 2026-10-26 par ORCH (vague 32)
- **Estimation** [H] : 0,5 à 1 $, surtout de l'attente de tests.

## Mission

V9a a vérifié la tête `76f142c6` (vitest complet, composants OneNote et Access préparés : 6 958 essais réussis, 1 échec connu `formats-matrix` pour `formats:odb:import`, 67 ignorés). Depuis, ORCH a fusionné **CONN-S3c-2** (descripteur Azure DevOps Server : `src/core/connectors/descriptors/azure-devops-server.ts`, `catalog/azure-devops-server.ts`, lignes de `descriptors/index.ts` et de `catalog.ts`) et mis à jour la documentation. Cette passe confirme la **tête finale** sur le produit assemblé. **Aucune correction de code.**

1. `npm ci --ignore-scripts` ; `npm run typecheck` ; `npm run lint:boundaries` ; `node scripts/controle/check-overlaps.mjs --statique` ; `node docs/guide/verifier-guide.mjs` (nombre d'écarts).
2. **Préparation des composants** (constatée fonctionnelle par V9a et V9b ; détail et durées dans `docs/formats/COMPOSANTS_FACULTATIFS.md`, section « Préparer OneNote et Access dans une session Cloud ») : bubblewrap par apt ; `rustup toolchain install 1.90.0 --profile minimal` puis `node scripts/one/build.mjs --cargo "$(rustup which --toolchain 1.90.0 cargo)" --rustc "$(rustup which --toolchain 1.90.0 rustc)"` ; `NODE_USE_ENV_PROXY=1 npm run prepare:access` ; `node scripts/ensure-electron.mjs`. Ne tente pas l'ODB réel.
3. **Suite vitest complète** : `PROJECT_OS_REQUIRE_ACCESS=1 npx vitest run` en tâche de fond (sortie dans un fichier, ≈ 14 minutes) ; compte passés / échoués / ignorés / échecs attendus (`it.fails`). Référence V9a : 6 958 / 1 / 67 / 5. Tout échec autre que `formats-matrix.test.ts:128` (`formats:odb:import`) est **nouveau** : cause (fichier:ligne, message réel), relance isolée, chantier probable (`git log -S`).
4. **e2e des connecteurs et fournisseurs** : `node scripts/build.mjs` puis, pour chaque fichier de `tests/e2e` dont le nom contient `connectors`, `provider` ou `sources`, `node scripts/run-e2e.mjs tests/e2e/<fichier>` ; **deux passes** pour `connectors-sources.spec.ts` (écran « Depuis un outil » qui lit le catalogue, donc touché par la nouvelle entrée) et `connectors.spec.ts`. Liste ce que tu as trouvé.

Règles : **aucune correction de code** (tu ne modifies que le rapport et ta fiche) ; tu ne peux pas conclure « vérifié » sur un essai que tu n'as pas exécuté : liste ce qui n'a pas tourné et pourquoi ; aucun chiffre inventé. Si `Electron failed to install correctly` apparaît, c'est un échec de `scripts/ensure-electron.mjs` (trois tentatives automatiques) à rapporter avec le message complet. Si `tests/unit/controle-chevauchements-portee.test.ts` échoue sous la charge, relance-le seul et note-le comme instabilité.

## Fichiers attribués (seuls modifiables)

- `docs/revue/VERIFICATION_V10_2026-10-26.md`
- `docs/chantiers/V10-verification-vague-31.md` (cette fiche)

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B) après la fusion de CONN-S3c-2 (`40367284`) et des rapports V9a et V9b.

2026-10-26 — V10 exécutée sur 17696db : vitest 6 972 réussis / 1 échec connu (formats-matrix:128, ODB) / 67 ignorés / 5 attendus ; e2e connecteurs et fournisseurs réussis (deux passes pour connectors-sources et connectors). Rapport : `docs/revue/VERIFICATION_V10_2026-10-26.md`.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, aucune correction de code.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle au dépôt.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : SHA vérifié, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
