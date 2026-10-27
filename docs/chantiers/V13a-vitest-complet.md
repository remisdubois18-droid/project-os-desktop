# V13a — Vérification : suite vitest complète sur la tête d'intégration de la vague 44

- **Branche** : `claude/v13a-vitest` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : preuve d'intégration (CLAUDE.md « Restitution »), tous les UC touchés par les vagues 36 et 37
- **État** : lancé le 2026-10-27 par ORCH (vague 45)
- **Estimation** [H] : 0,5 à 1,2 $, surtout de l'attente.

## Mission

La tête a beaucoup changé depuis V12 (vagues 39 à 44) : conflits à deux postes S2 à S4, documents entre postes (DOC-0, DOC-1a, DOC-1d, DOC-3), assistants Projet et Administration (T1a à T7), code par défaut en équipe (C1 à C3b…), correctifs d'écran. **Aucune suite complète n'a tourné depuis V12.** Cette passe la lance **dans un conteneur neuf, composants préparés**. **Aucune correction de code.**

### Préparation du conteneur (dans l'ordre, noter durée et sortie)

1. `npm ci --ignore-scripts`.
2. `apt-get update -qq && apt-get install -y -qq bubblewrap` (0.9.0 constatée).
3. `rustup toolchain install 1.90.0 --profile minimal`, puis `node scripts/one/build.mjs --cargo "$(rustup which --toolchain 1.90.0 cargo)" --rustc "$(rustup which --toolchain 1.90.0 rustc)"` → `build/one/linux-x64`.
4. `NODE_USE_ENV_PROXY=1 npm run prepare:access` → `build/access`.
5. `node scripts/build.mjs` puis `node scripts/ensure-electron.mjs`.

6. `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
7. Suite complète : `PROJECT_OS_REQUIRE_ACCESS=1 npx vitest run > <fichier de sortie> 2>&1` en tâche de fond (≈ 15 à 20 minutes) ; attends la fin et **lis le résumé final** ; ne conclus pas sur une sortie partielle. Si le conteneur redémarre, relance en découpant par dossier (`tests/unit`, `tests/unit-web`, `tests/integration`) et dis-le.

### À rendre

- SHA vérifié ; comptes fichiers et essais **passés / échoués / ignorés / échecs attendus (`it.fails`)**, comparés à V12a (7 088 passés, 2 échoués dont le connu `formats-matrix.test.ts:128`, 67 ignorés, 3 attendus : voir `docs/revue/VERIFICATION_V12A_2026-10-27.md`) : **explique chaque écart**.
- Pour chaque échec : fichier:ligne, message réel, **connu ou nouveau**, relancé seul. Les échecs « OneNote » ne doivent plus exister une fois les composants préparés ; l'ODB réel (`formats:odb:import`) reste le seul échec connu attendu. `tests/unit/controle-chevauchements-portee.test.ts` peut échouer sous charge : relance-le seul et note l'instabilité.
- Pour chaque essai ignoré lié à un composant : motif réel, groupé par motif.
- Les `it.fails` restants : liste nominative (le seul `it.fails` volontaire connu est L2 de `sync-capacites-equipe.test.ts` ; A2, A3, A5, A6, RV1 sont devenus des `it` ; **liste tout autre** `it.fails` et dis s'il est attendu).

Règles : **aucune correction de code** ; tu ne peux pas conclure « vérifié » sur ce que tu n'as pas exécuté ; aucun chiffre inventé.

## Fichiers attribués (seuls modifiables)

- `docs/revue/VERIFICATION_V13A_2026-10-27.md`
- `docs/chantiers/V13a-vitest-complet.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B).
2026-10-27 — Exécution réelle sur a658157 (SHA complet a65815795265be7c1278154cfeeafcc6217b0917) : préparation, typecheck, frontières, chevauchements OK ; suite complète : 7 440 passés, 5 échoués (formats-matrix:128 connu ; audit-identity-vault ×2 et assistant-accord ×2 NOUVEAUX), 67 ignorés, 1 attendu. Rapport : docs/revue/VERIFICATION_V13A_2026-10-27.md. (Une ligne antérieure annonçant « 86487ca / sync-page-empreinte » n'était pas reproductible et a été remplacée.)

## Demandes au coordinateur

- Au responsable de l'accès (via ORCH) : `tests/integration/audit-identity-vault.test.ts:30` (cas `code exigé=false`) échoue : `access.setStationPolicy({ requireCode:false })` exige désormais l'accusé de l'avertissement.
- Au responsable des assistants (via ORCH) : `tests/unit-web/assistant-accord.test.ts:46` et `:55` attendent 2 assistants ; le catalogue en expose 3 (Administration). Hors de mes fichiers attribués.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
