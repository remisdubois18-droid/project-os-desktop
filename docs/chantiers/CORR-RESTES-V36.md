# CORR-RESTES-V36 — Restes des corrections de la vague 36 : réunion sans point, clôture et partages, champ de référence obligatoire

- **Branche** : `claude/corr-restes-v36` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-30, UC-22, UC-07
- **État** : livré le 2026-10-27, poussé sur `claude/corr-restes-v36` (essais rouges puis verts ; e2e `recordings`, `meetings-public-screen`, `studio` verts ; pilotes visuels V11c non rejoués, voir Journal)
- **Estimation** [H] : 3 à 5 $

## Mission

Trois restes laissés dans les « Demandes au coordinateur » des corrections de la vague 36 :
1. **UC-30 — console de séance sans point** (`CORR-MINEURS-PASSE.md`) : `SessionConsole` accepte désormais la propriété facultative `meetingId` ; sans elle (appel actuel) le défaut n'est **pas corrigé dans l'application assemblée**. Passe `meetingId={detail.meeting.id}` dans `src/renderer/features/meetings/SessionPanel.tsx` (≈ l. 234) et prouve par un essai d'écran, puis par l'e2e `meetings-slides` ou `meetings-public-screen`, qu'une réunion **sans point** avec une présentation jointe propose « Projeter ».
2. **UC-22 — clôture et partages d'enregistrement** (`CORR-UC22-CLOTURE-ENR.md`) : le service refuse maintenant les écritures d'enregistrement sur un projet clôturé, mais `src/backend/modules/recordings/shares.ts` (partages R-35) n'a pas la garde, et `RecordingsPage.tsx` (`RecordingCard`) laisse actifs les boutons de transcription et d'extraction (refusés avec le message commun mais non grisés). Mets la même garde (`projects.assertWritable`, même code et même message) sur les écritures de partage, **la lecture et l'export restent permis**, et grise les boutons avec la phrase « Projet clôturé : lecture seule. ». Essai d'intégration étendu dans un nouveau fichier.
3. **UC-07 — champ de fiche projet « Référence » obligatoire** (`CORR-UC07-REFERENCE.md`) : un champ de référence **obligatoire** sur la fiche projet rend la création **impossible** (aucun élément n'existe à la création) et le Studio le publie sans alerte. Choix retenu par ORCH : **le Studio refuse la publication** d'une méthode dont la fiche projet porte un champ de type référence marqué obligatoire, avec un message clair (« Un champ « Référence à un élément » ne peut pas être obligatoire sur la fiche projet : aucun élément n'existe encore à la création du projet. Rendez-le facultatif. »), dans `src/core/domain/method-validation.ts` (cherche l'endroit exact ; si la règle doit vivre ailleurs, écris la demande). Les méthodes déjà publiées ne changent pas (l'assistant « Nouveau projet » les explique déjà). Essais rouges d'abord (`tests/unit/method-validation-reference-obligatoire.test.ts`, nouveau).

Preuve : essais écrits d'abord et constatés rouges ; `recordings*`, `cloture-enregistrements`, `meetings*`, `method-validation*`, `studio*` verts ; e2e `recordings`, `meetings-public-screen`, `studio*` pertinents rejoués ; `npm run typecheck` des deux projets ; lint des frontières ; pilotes concernés si possible. Une relecture adversariale de ton diff avant de pousser.

**Hors mission** : `projects.create` et ses règles de champs obligatoires, le contrat `recordings`, `AssistantsTab.tsx` et `reads.ts` (reprise par AP), la rétention des enregistrements.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/meetings/SessionPanel.tsx` (uniquement la transmission de `meetingId` à `SessionConsole` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/backend/modules/recordings/shares.ts` (uniquement la garde de projet clôturé ; passage accordé le 2026-10-27 par ORCH, P-6, zone M), `src/renderer/features/recordings/RecordingsPage.tsx` (uniquement les boutons de transcription et d'extraction d'un projet clôturé ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/core/domain/method-validation.ts` (uniquement la règle « champ de référence obligatoire sur la fiche projet » ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/integration/cloture-partages-enregistrements.test.ts`, `tests/unit/method-validation-reference-obligatoire.test.ts`, `tests/unit-web/session-console-meeting-id.test.ts` (nouveaux)
- `docs/chantiers/CORR-RESTES-V36.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après les conceptions de la vague 36.
2026-10-27 — Essais écrits d'abord, constatés rouges : `session-console-meeting-id` (rendu réel de `SessionPanel`, réunion sans point : pas de « Projeter »), `cloture-partages-enregistrements` (partage accepté sur projet clôturé), `method-validation-reference-obligatoire` (publication acceptée). Les essais de grisage (`projectReadOnly`, `ReadOnlyNote`) ont été écrits avec le code : non constatés rouges.
2026-10-27 — UC-30 : `meetingId={detail.meeting.id}` transmis à `SessionConsole`. UC-22 : `assertProjectWritable` (même refus que `projects.assertWritable`) sur `publish`, `publishProposals`, `requestGrant`, `decideGrant` à l'origine seulement (jamais au rejeu reçu ou du point) ; boutons de transcription, d'extraction et de publication des actions grisés avec « Projet clôturé : lecture seule. ». UC-07 : la validation de méthode refuse un champ `reference` obligatoire dans `projectFields` (chemin `projectFields[i]`).
2026-10-27 — Vérifié : vitest ciblé (recordings, cloture-*, meetings, method-validation, studio, session-console, mineurs-passe, builtin : 39 fichiers, 392 essais verts) ; `npm run typecheck` (deux projets) et `npm run lint:boundaries` propres ; e2e `recordings` (2), `meetings-public-screen` (2), `studio` (3) verts. Pilotes V11c non rejoués (pas de captures nouvelles).

## Demandes au coordinateur

- `src/renderer/features/recordings/RecordingShares.tsx` (`ShareBlock`, hors attribution) : ses boutons de partage ne sont pas grisés sur un projet clôturé (le service les refuse avec le message commun). À faire avec `projectReadOnly` exporté par `RecordingsPage.tsx`.
- Décision à confirmer (ORCH) : les arrêts, retraits d'accord, purges et retraits de conservation de partages restent permis sur un projet clôturé (retrait de données, balayages automatiques) ; seules les écritures qui créent ou décident un partage sont gardées.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
