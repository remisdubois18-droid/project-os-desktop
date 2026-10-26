# V9a — Vérification : suite vitest complète avec les composants facultatifs préparés (OneNote, Access)

- **Branche** : `claude/v9a-vitest-composants` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : preuve d'intégration (CLAUDE.md « Restitution ») ; UC-06 (import Access), UC-25 (documents OneNote)
- **État** : lancé le 2026-10-26 par ORCH (vague 31)
- **Estimation** [H] : 0,5 à 1 $, surtout de l'attente de tests.

## Mission

Les passes V7 et V8 ont laissé **7 échecs vitest « connus »** (`documents-one` ×4, `formats-pieces` ×2, `formats-matrix` ×1) et des essais ignorés (Access) parce que les composants facultatifs n'étaient **pas préparés** sur le poste de vérification. ORCH a constaté le 2026-10-26, dans son propre conteneur (Ubuntu 24.04, root), que la préparation est possible : cette passe le **prouve à partir d'un conteneur neuf** et rejoue toute la suite avec les composants présents. **Aucune correction de code.**

### Préparation (à exécuter dans l'ordre, noter durée et sortie de chaque étape)

1. `npm ci --ignore-scripts`.
2. Bubblewrap (prérequis du lecteur OneNote sous Linux) : `apt-get update -qq && apt-get install -y -qq bubblewrap` (miroir Ubuntu joignable ; version 0.9.0 constatée ; `bwrap --version`).
3. Rust 1.90.0 **exactement** (le script de construction l'exige) : `rustup toolchain install 1.90.0 --profile minimal`, puis
   `node scripts/one/build.mjs --cargo "$(rustup which --toolchain 1.90.0 cargo)" --rustc "$(rustup which --toolchain 1.90.0 rustc)"` → sortie `build/one/linux-x64` (143 fichiers constatés, hors ligne depuis les sources épinglées du dépôt).
4. Lecteur Access (JDK 21 déjà installé ; `java -version` à noter) : `NODE_USE_ENV_PROXY=1 npm run prepare:access` → `build/access` (Jackcess 5.0.3, empreinte épinglée).
5. `node scripts/ensure-electron.mjs`.
6. Suite complète : `PROJECT_OS_REQUIRE_ACCESS=1 npx vitest run` en tâche de fond, sortie dans un fichier, attends la fin (≈ 15 à 20 minutes) ; ne conclus pas sur une sortie partielle.

### Ce qu'ORCH a déjà constaté (sert à comparer, à **refaire** : rien n'est repris sans ta propre exécution)

- Access préparé : `imports-access`, `imports-access-cleanup`, `imports-access-leftover`, `imports-access-leftover-interne` : 52 essais réussis.
- OneNote construit : `documents-one` (intégration), `formats-pieces` (intégration et unitaire), `one-component`, `one-contract` réussis ; **seul échec restant** `formats-matrix.test.ts:128` pour la preuve `formats:odb:import`. L'ODB réel ne se prépare pas ici : profil Debian 13 / LibreOffice Base 25.2 / Bubblewrap 0.12.0 exact, miroirs Debian refusés par le proxy. **Ne tente pas de le contourner** et n'assouplis aucune garde.
- LibreOffice complet (Writer, Impress, Draw 24.2.7) est présent : `formats-libreoffice`, `formats-publisher`, `formats-office-export` : 55 essais réussis sans ignoré.

### À rendre

- Comptes avant/après : fichiers et essais passés / échoués / ignorés / échecs attendus (`it.fails`), à comparer à V8a (6 876 passés, 7 échoués, 141 ignorés).
- Pour chaque échec : cause (fichier:ligne, message réel), **connu ou nouveau**, relancé seul. Pour chaque essai encore ignoré lié à un composant : motif réel (liste groupée par motif).
- Les commandes de préparation exactes qui ont fonctionné (ORCH les reportera dans `docs/DEVELOPMENT.md` et `docs/formats/COMPOSANTS_FACULTATIFS.md`) et celles qui n'ont pas fonctionné, avec le message.
- Si `tests/unit/controle-chevauchements-portee.test.ts` échoue sous la charge de la suite complète, relance-le seul et note-le comme instabilité (déjà observé).

Règles : **aucune correction de code** (tu ne modifies que le rapport et ta fiche) ; tu ne peux pas conclure « vérifié » sur un essai que tu n'as pas exécuté : liste ce qui n'a pas tourné et pourquoi ; aucun chiffre inventé.

## Fichiers attribués (seuls modifiables)

- `docs/revue/VERIFICATION_V9A_2026-10-26.md`
- `docs/chantiers/V9a-vitest-composants.md` (cette fiche)

## Journal

2026-10-26 — V9a exécutée sur 76f142c : préparation OneNote+Access réussie ; vitest complet 6 958 passés, 1 échoué (formats-matrix:128, ODB réel, connu), 67 ignorés, 5 attendus. Rapport : `docs/revue/VERIFICATION_V9A_2026-10-26.md`.

2026-10-26 — Fiche écrite par ORCH (moment A/B) après le constat de préparation faisable des composants OneNote et Access dans le conteneur d'ORCH.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, aucune correction de code : typecheck, lint des frontières et suite vitest, rien d'autre.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle au dépôt (les installations de préparation restent dans le conteneur).
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : SHA vérifié, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
