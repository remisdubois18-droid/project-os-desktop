# V11c — Revue des écrans récents par captures lues (UC-39, UC-06, UC-30, UC-02, UC-23)

- **Branche** : `claude/v11c-revue-ecrans` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-39, UC-06, UC-30, UC-02, UC-03, UC-23, UC-25
- **État** : lancé le 2026-10-27 par ORCH (vague 33, « passe sur tout » demandée par le propriétaire)
- **Estimation** [H] : 1 à 2,5 $ (lecture d'images)

## Mission

Les écrans ajoutés ces dernières semaines n'ont **jamais été vus** : seuls des e2e automatisés les ont parcourus. Cette passe pilote l'application assemblée (Electron réel sous Xvfb, via Playwright et les aides de `tests/e2e/helpers`), **prend des captures à chaque étape et les lit** (outil de lecture d'images), puis rapporte ce qu'on y voit de défectueux. Ce n'est **pas** une recette humaine : dis-le dans le rapport ; une capture qui te paraît correcte ne prouve pas qu'une personne s'y retrouverait.

### Préparation

### Préparation (dans l'ordre, noter durée et sortie ; commandes constatées fonctionnelles par V9a, V9b et V10, détail dans `docs/formats/COMPOSANTS_FACULTATIFS.md`)

1. `npm ci --ignore-scripts`.
2. `apt-get update -qq && apt-get install -y -qq bubblewrap`.
3. `rustup toolchain install 1.90.0 --profile minimal`, puis `node scripts/one/build.mjs --cargo "$(rustup which --toolchain 1.90.0 cargo)" --rustc "$(rustup which --toolchain 1.90.0 rustc)"`.
4. `NODE_USE_ENV_PROXY=1 npm run prepare:access` (JDK 21 déjà présent).
5. `node scripts/build.mjs` puis `node scripts/ensure-electron.mjs` (n'exécute pas `install.js` d'Electron à la main ; trois tentatives automatiques ; toute erreur « failed to install correctly » est un échec d'E2E-ELEC à rapporter avec son message complet).

### Parcours à capturer (une capture par étape utile, JPEG qualité ≈ 70, fenêtre 1280×800, ≤ 150 Kio chacune)

1. **UC-39 — « Depuis un outil »** (récents : Redmine, GitLab auto-hébergé, OpenProject, Azure DevOps Server). Page des connecteurs, choix de chaque outil, formulaire, aide de l'adresse, paramètre « Projet » d'Azure DevOps Server, version de l'API, création de la connexion contre le serveur simulé (profils de `tests/helpers/simulated/rest-profiles/`, voir `tests/e2e/connectors-sources.spec.ts` pour la mise en route), test de connexion, analyse, aperçu, application, message de refus 401. Note si les quatre outils sont proposés et se comportent de la même façon.
2. **UC-06 — assistant d'import** : menu « Profil d'outil » (neuf outils), import d'un export Redmine en français (`tests/fixtures/imports/redmine/`), aperçu, correspondances, application, second export modifié (mise à jour sans doublon), annulation du lot. Le menu doit nommer les outils ; les colonnes `[N]` (Jira, MS Project, Smartsheet, Asana, monday.com, Azure DevOps) sont **non vérifiées** : ne dis rien de leur justesse.
3. **UC-30 — séance de réunion** : console, écran public (deuxième fenêtre), diapositives (pdf.js ; LibreOffice présent pour produire un PDF d'essai), écran noir, notes de l'orateur, compte rendu (voir `tests/e2e/meetings-public-screen.spec.ts`, `meetings-slides.spec.ts`, `meetings-slide-page.spec.ts`).
4. **UC-02 / UC-03 — dossier partagé des documents** : invite à l'ouverture d'un espace dont les documents sont dans un dossier non réglé, restauration sur poste neuf (voir `tests/e2e/documents-dossier-accueil.spec.ts`, `documents-dossier-poste-neuf.spec.ts`).
5. **UC-23 / UC-25 — OneNote** : import et aperçu d'un `.one` d'essai (voir `tests/e2e/documents-one.spec.ts`).

### À rapporter, par écran

Ce que la capture montre ; défauts visibles (texte tronqué ou débordant, mots anglais, libellé trompeur, état vide sans consigne, bouton sans effet, contraste, chevauchement, message d'erreur incompréhensible, incohérence entre deux écrans du même outil) classés bloquant / majeur / mineur ; ce que tu n'as pas pu faire et pourquoi. Chemin des captures : `docs/revue/captures-v11/` (noms parlants). Les scripts de pilotage que tu écris vont dans `docs/revue/captures-v11/scripts/` (hors suite de tests, non exécutés par `npm test`).


## Fichiers attribués (seuls modifiables)

- `docs/revue/VERIFICATION_V11C_2026-10-27.md`
- `docs/revue/captures-v11/**` (captures et scripts de pilotage, uniquement ce dossier)
- `docs/chantiers/V11c-revue-ecrans.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B).
2026-10-27 — V11c exécutée sur la tête `8f6bfc242a1ab7660517c564ee7a9bbc00e45231` : préparation OK ; cinq parcours (UC-39 ×4 outils, UC-06, UC-30, UC-02/03, UC-23/25) pilotés ; 127 captures, ~60 lues ; 22 défauts (0 bloquant, 7 majeurs dont 1 à confirmer, 15 mineurs) ; limites dans `docs/revue/VERIFICATION_V11C_2026-10-27.md`. Aucune correction de code.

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
