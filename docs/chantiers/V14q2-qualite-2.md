# V14q2 — Suite qualité (parcours exploratoires), seconde moitié

- **Branche** : `claude/v13q2-qualite-2` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-06, UC-30 à UC-35, UC-34, UC-36, UC-38, UC-42 (import UTF-16, réunion assistée, extension, propositions à deux postes, rôles de projet, sauvegarde en équipe)
- **État** : lancé le 2026-10-27 par ORCH (vague 46, après les conflits à deux postes S4, le code par défaut en équipe C1 à C5 et les documents entre postes)
- **Estimation** [H] : 0,6 à 1,5 $

### Préparation (dans l'ordre, noter durée et sortie ; commandes constatées fonctionnelles par V9a, V9b et V10, détail dans `docs/formats/COMPOSANTS_FACULTATIFS.md`)

1. `npm ci --ignore-scripts`.
2. `apt-get update -qq && apt-get install -y -qq bubblewrap`.
3. `rustup toolchain install 1.90.0 --profile minimal`, puis `node scripts/one/build.mjs --cargo "$(rustup which --toolchain 1.90.0 cargo)" --rustc "$(rustup which --toolchain 1.90.0 rustc)"`.
3bis. **Lecteur OneNote portable (D-57, nouveau)** : `rustup target add wasm32-unknown-unknown --toolchain 1.90.0`, puis `NODE_USE_ENV_PROXY=1 node scripts/one/prepare-wasm.mjs --rustc "$(rustup which --toolchain 1.90.0 rustc)"` (épinglage du composant `rust-std` wasm), puis `node scripts/one/build.mjs --target wasm --cargo "$(rustup which --toolchain 1.90.0 cargo)" --rustc "$(rustup which --toolchain 1.90.0 rustc)"` → `build/one/win32-x64/project-os-one.wasm` (707 915 octets attendus, zéro import). Sans ce module, 13 essais `tests/unit/one-wasm-*` échouent : ce n'est pas une régression, c'est une préparation manquante.
4. `NODE_USE_ENV_PROXY=1 npm run prepare:access` (JDK 21 déjà présent).
5. `node scripts/build.mjs` puis `node scripts/ensure-electron.mjs` (n'exécute pas `install.js` d'Electron à la main ; trois tentatives automatiques ; toute erreur « failed to install correctly » est un échec d'E2E-ELEC à rapporter avec son message complet).

## Mission

Rejouer sur la tête réelle au démarrage (**cite le SHA**) la **suite qualité** `tests/qualite/` (parcours exploratoires du chantier Q, **hors `npm run verify`**, donc jamais couverte par V7 à V10 : le dernier passage documenté date du **2026-09-30** sur `7644a5a`, `docs/qualite/passage-2026-09-30.md`). Elle exerce de vrais parcours à deux instances de l'application, les droits en mode équipe, l'import UTF-16, la sauvegarde en équipe, la réinscription d'un poste, la coupure du point de synchronisation. Dans cette passe : seconde moitié (8 fichiers).

### Préparation supplémentaire pour le trousseau (poste de test seulement)

`apt-get install -y -qq gnome-keyring libsecret-tools dbus` (`dbus-run-session` et `xvfb-run` sont déjà présents). Lance ensuite **toujours** par `sh tests/qualite/avec-trousseau.sh <filtre de fichier>` (il redirige HOME et XDG_* vers un dossier temporaire retiré à la fin ; sans trousseau réel Electron refuse les secrets et des tests s'ignorent pour la mauvaise raison).

### Fichiers à passer, un par un

- `import-utf16`, `parcours3-reunion-assistee`, `parcours5-extension`, `point-sur-ce-poste`, `propositions-deux-postes`, `reinscription-poste`, `roles-projet-equipe`, `sauvegarde-equipe`

Pour chaque fichier : essais passés / échoués / ignorés avec leur motif réel. **Relance seul chaque échec** (avec `QA_PREUVE=1` si le test porte une marque `test.fail()`). Lis `docs/qualite/ANOMALIES.md` (QA-01 à QA-15 (QA-13 à QA-15 corrigées)) : pour chaque anomalie dont un test figure dans ta partie, dis son **état à la tête** (toujours reproduite / corrigée : le test passe sans marque / non rejouée et pourquoi), avec la ligne de test. Tout échec sans anomalie correspondante est **nouveau** : décris-le comme une anomalie (étapes, attendu, obtenu, gravité bloquante / majeure / mineure) dans ton rapport, sans le corriger.


## Fichiers attribués (seuls modifiables)

- `docs/revue/VERIFICATION_V14Q2_2026-10-27.md`
- `docs/chantiers/V14q2-qualite-2.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B), après les fusions des vagues 45 et 46 (C5b, C5c, C6, QA-15, toast, DOC-1b, DOC-2, ONE-W3B).

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, **aucune correction de code** : tu rapportes ce qui marche et ce qui ne marche pas, rien d'autre.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Tu ne peux pas conclure « vérifié » ni « fonctionnel » sur un parcours que tu n'as pas exécuté : liste ce qui n'a pas tourné et pourquoi. Aucun chiffre inventé. Pour chaque échec : cause (fichier:ligne, message réel), relance isolée, **connu ou nouveau**.
- Ne tente pas l'ODB réel (profil Debian 13 non préparable ici).
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : SHA vérifié, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
