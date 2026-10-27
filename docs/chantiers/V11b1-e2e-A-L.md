# V11b1 — Passe e2e complète, fichiers A à L, composants préparés

- **Branche** : `claude/v11b1-e2e-a-l` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : preuve d'intégration (tous les UC couverts par les e2e A à L)
- **État** : lancé le 2026-10-27 par ORCH (vague 33, « passe sur tout » demandée par le propriétaire)
- **Estimation** [H] : 0,4 à 0,8 $, surtout de l'attente

### Préparation (dans l'ordre, noter durée et sortie ; commandes constatées fonctionnelles par V9a, V9b et V10, détail dans `docs/formats/COMPOSANTS_FACULTATIFS.md`)

1. `npm ci --ignore-scripts`.
2. `apt-get update -qq && apt-get install -y -qq bubblewrap`.
3. `rustup toolchain install 1.90.0 --profile minimal`, puis `node scripts/one/build.mjs --cargo "$(rustup which --toolchain 1.90.0 cargo)" --rustc "$(rustup which --toolchain 1.90.0 rustc)"`.
4. `NODE_USE_ENV_PROXY=1 npm run prepare:access` (JDK 21 déjà présent).
5. `node scripts/build.mjs` puis `node scripts/ensure-electron.mjs` (n'exécute pas `install.js` d'Electron à la main ; trois tentatives automatiques ; toute erreur « failed to install correctly » est un échec d'E2E-ELEC à rapporter avec son message complet).

## Mission

Passe e2e **complète** de l'application assemblée sur la tête finale `6fe716e4` (code identique à `17696dbf` : seuls des fichiers de documentation ont changé depuis V10, vérifié par `git diff 17696dbf..6fe716e4 -- src tests scripts package.json` vide), avec les **composants OneNote et Access préparés** (contrairement à V7 et V8, où `documents-one.spec.ts:18` et `imports-access.spec.ts` échouaient ou s'ignoraient). Dernière passe e2e complète : V8, tête `067d757`. Depuis : binaire d'Electron (tentatives), CONN-S3c-2 (catalogue des connecteurs).

Pour chacun des fichiers `tests/e2e/[a-l]*.spec.ts`, un par un : `node scripts/run-e2e.mjs tests/e2e/<fichier>` (avec `PROJECT_OS_REQUIRE_ACCESS=1` pour `imports-access`). Compte fichiers, essais passés / échoués / ignorés / instables. **Relance seul chaque fichier en échec** : passe (instabilité) ou non (échec réel). Les essais ignorés : motif réel de chacun. Échec connu avant cette passe : aucun avec les composants préparés ; ignorés attendus : `extensions-host` (bac à sable non-root), `imports-odb` ×2, `vault.spec.ts:89` (exécutable empaqueté).


## Fichiers attribués (seuls modifiables)

- `docs/revue/VERIFICATION_V11B1_2026-10-27.md`
- `docs/chantiers/V11b1-e2e-A-L.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B).
2026-10-27 — V11b1 : préparation OK (OneNote, Access, build, Electron à la 2e tentative) ; passe A–L sur 8f6bfc2 : 62 fichiers, 85 passés, 3 ignorés, 0 échec. Rapport : docs/revue/VERIFICATION_V11B1_2026-10-27.md.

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
