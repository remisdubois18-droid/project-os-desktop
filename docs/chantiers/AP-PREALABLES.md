# AP-PREALABLES — Assistants : mode « recopie » du serveur simulé (S1) et préréglages sans assistant (T8a)

- **Branche** : `claude/ap-prealables` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-41, UC-36
- **État** : lancé le 2026-10-27 par ORCH (vague 37, d'après les conceptions COLLAB-0-CONFLITS et AP-0-PLAN et les décisions D-47)
- **Estimation** [H] : 3 à 6 $

## Mission

Deux préalables courts du plan `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` (§3.2) :
1. **S1 — mode « recopie » du serveur simulé** : un **fichier nouveau** `tests/helpers/simulated/assistant-echo.ts` (le serveur `assistant-server.ts` reste en lecture seule) qui sait (a) répondre en **recopiant le texte envoyé** (la tranche T1 de la fiche exige un « serveur qui répond 400 en recopiant le texte envoyé ») et (b) recopier la **clé entière** reçue, en clair, en base64 et en hexadécimal (T19 l'exige ; `assistant-server.ts` n'en montre que 6 + 4 caractères). Il se branche comme `assistant-server.ts` (même interface de serveur simulé par protocole). Un essai unitaire montre chaque mode ; aucune clé réelle.
2. **T8a — Q-AP-8 « Rien » appliquée aux préréglages existants** (décision du propriétaire déjà prise) : aujourd'hui les modèles Contributeur, Valideur et Observateur gardent `preview`, `runs`, `askPreview`, `askRuns` ; les sept autres modèles n'ont **ni assistant, ni aperçu, ni historique**. Retire ces droits de ces trois préréglages dans `src/core/access/presets.ts` et ajoute un essai (`tests/unit/presets-sans-assistant.test.ts`, nouveau) qui échoue d'abord. Adapte, **seulement si elle épingle l'ancien comportement**, l'assertion des essais existants de préréglages (liste-les dans le journal). Zone IDENTITE : annonce P-6.

Preuve : essais rouges d'abord ; `access*`, `presets*`, `providers*` verts ; `npm run typecheck` des deux projets ; lint des frontières.

**Hors mission** : `assistant-server.ts`, le catalogue d'accès, la grille des droits (UC08, O-26), les autres préréglages.

## Fichiers attribués (seuls modifiables)

- `tests/helpers/simulated/assistant-echo.ts` (nouveau), `tests/unit/providers-assistant-echo.test.ts` (nouveau)
- `src/core/access/presets.ts` (uniquement les droits `preview`, `runs`, `askPreview`, `askRuns` des trois préréglages ; passage accordé le 2026-10-27 par ORCH, P-6, zone IDENTITE)
- `tests/unit/presets-sans-assistant.test.ts` (nouveau)
- `docs/chantiers/AP-PREALABLES.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après les conceptions de la vague 36.
2026-10-27 — T8a : essai `presets-sans-assistant.test.ts` écrit, constaté rouge (3 échecs : Contributeur, Valideur, Observateur). Aucun mécanisme d'exclusion n'existe dans le modèle de droits : `presets.ts` remplace « toutes les lectures » par la lecture de chaque groupe du catalogue sauf « Utilisation de l'IA », plus `providers.catalog/list/get` ; vert. Descriptions des trois préréglages précisées.
2026-10-27 — Essais existants qui épinglaient l'ancien comportement, adaptés (une assertion chacun) : `tests/integration/access.test.ts` (le filtre retirait tout le groupe `items`, lecture comprise ; il ne retire plus que son écriture) ; `tests/integration/acces-rattachement-envoi.test.ts` et `acces-rattachement-reunion.test.ts` (le compte « Obs » reçoit explicitement `providers.preview`, ses gardes de citation de source l'exigent). Hors liste attribuée : à valider par ORCH.
2026-10-27 — S1 : `tests/helpers/simulated/assistant-echo.ts` et son essai `providers-assistant-echo.test.ts` (rouge sur module absent, puis vert) : modes `echo-text` (400 recopiant le texte envoyé), `echo-text-ok` (200 dont le texte du modèle est le texte envoyé), `echo-key` (401 recopiant la clé entière : clair, base64, hexadécimal) sur les 4 protocoles. Clé témoin fictive.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
