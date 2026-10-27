# CORR-UC34-ALERTES — Assistants : valider une proposition avec les alertes de doublon et de contradiction

- **Branche** : `claude/corr-uc34-alertes` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-34
- **État** : lancé le 2026-10-27 par ORCH (vague 36, d'après les réponses du propriétaire à la passe complète : décisions D-47)
- **Estimation** [H] : 2 à 4 $

## Mission

La passe complète (UC-34, contre-vérifiée) a relevé : les propositions d'un assistant (notes de réunion ou transcription) se valident, dans l'onglet « Assistants » (`src/renderer/features/providers/AssistantsTab.tsx`, ≈ l. 41) et dans le panneau « Propositions des assistants » de la réunion (`MeetingProposalsPanel.tsx`), par un simple bouton « Valider » (`proposals.accept` direct), **sans alerte de doublon ni de contradiction et sans confirmation**. Le critère d'UC-34 dit : « doublons et contradictions sont signalés comme alertes à arbitrer ». La même proposition saisie dans l'écran de la réunion (`src/renderer/features/projects/ProposalsTab.tsx`, `sourceKind 'meeting'`) affiche ces alertes et demande « J'ai vérifié : accepter ». Un doublon est probable car l'assistant redécouvre des actions déjà saisies.

À faire : sur les deux écrans de l'assistant, afficher avant la validation les alertes de doublon et de contradiction **que le noyau fournit déjà** (cherche comment `ProposalsTab.tsx` les obtient : même appel, même composant) et exiger la même confirmation « J'ai vérifié : accepter » quand une alerte existe ; sans alerte, le comportement actuel (un clic) reste. Réutilise le composant ou la fonction existante plutôt que de recopier ; si une extraction partagée est nécessaire, fais-la dans un nouveau fichier de `src/renderer/features/projects/` ou `providers/` et dis-le. Aucun changement des contrats partagés.

Preuve : essais d'écran (`tests/unit-web/`, sans import de `src/backend/`) écrits d'abord et constatés rouges (proposition avec doublon → alerte et confirmation ; sans doublon → un clic) ; e2e du parcours assistant (cherche `git grep -l "Assistants" tests/e2e`) rejoué ; `npm run typecheck` des deux projets.

**Hors mission** : le noyau des propositions (`proposals.*`), les contrats, la détection des doublons elle-même, les assistants Projet et Administration (chantier AP à venir).

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/providers/AssistantsTab.tsx` (uniquement la validation d'une proposition ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/renderer/features/providers/MeetingProposalsPanel.tsx` (uniquement la validation d'une proposition)
- `src/renderer/features/projects/ProposalAlerts.tsx` (nouveau, uniquement si une extraction partagée est nécessaire)
- `src/renderer/features/projects/ProposalsTab.tsx` (uniquement l'usage du composant extrait, si créé)
- `tests/unit-web/assistants-validation-alertes.test.ts` (nouveau)
- `docs/chantiers/CORR-UC34-ALERTES.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après `docs/revue/PASSE_COMPLETE_2026-10-27.md`.

## Demandes au coordinateur

- `src/renderer/features/providers/reads.ts` (non attribué) : `assistantsReads.proposals` ne lit que les propositions `sourceKind: 'ai'`. Les alertes de doublon des écrans de l'assistant ne comparent donc une proposition qu'aux objets du projet et aux autres propositions d'assistant en attente, pas aux propositions saisies depuis une réunion. À élargir par le responsable du fichier si le propriétaire le veut.
- `tests/e2e/providers.spec.ts` (non attribué) : le parcours « alerte → J'ai vérifié : accepter » n'a pas d'e2e (les deux e2e de l'assistant ne couvrent que le cas sans alerte, resté à un clic). À ajouter par le responsable du fichier.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
2026-10-27 — CORR-UC34-ALERTES : alertes calculées côté écran avec `proposalAlerts` du noyau (même fonction que la réunion, sur les objets du projet déjà chargés et les propositions en attente) et affichées par `AlertList` de la réunion ; `ValidationControls` : sans alerte « Valider » = un clic, avec alerte « Valider » ouvre « J'ai vérifié : accepter » (note de décision « Acceptée après vérification de N alerte(s) »). Aucun nouveau fichier de composant, aucun contrat modifié. Essais `assistants-validation-alertes.test.ts` : 4 rouges puis 4 verts. Typecheck des deux projets propre ; e2e `providers` et `providers-meeting-source` verts en deux passes. Limite : voir Demandes.
