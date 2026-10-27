# CORR-MINEURS-PASSE — Petits défauts mineurs de la passe complète (Studio, formats, console de séance, connexion à un outil)

- **Branche** : `claude/corr-mineurs-passe` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-10, UC-25, UC-30, UC-39
- **État** : lancé le 2026-10-27 par ORCH (vague 36, d'après les réponses du propriétaire à la passe complète : décisions D-47)
- **Estimation** [H] : 2 à 4 $

## Mission

Quatre défauts mineurs, confirmés par la passe complète (`docs/revue/PASSE_COMPLETE_2026-10-27.md`), sans rapport entre eux :

1. **UC-10, Studio** : dans la carte « Condition sur les objets liés », le texte `// Changer de type repart d'une condition neuve : …` s'affiche à la lettre à l'écran (`src/renderer/features/studio/WorkflowsEditor.tsx`, ≈ l. 44 : un commentaire de code mal placé dans le JSX). Le transformer en vraie aide (phrase en français sous le champ) ou le supprimer.
2. **UC-25, formats** : `documents.oneStatus` n'est appelé par aucun écran : la personne apprend que le lecteur OneNote est absent, refusé ou prêt seulement à l'import. Afficher son état (disponible / absent / refusé, avec la raison courte) dans l'écran « Formats pris en charge » (`src/renderer/features/documents/FormatsPage.tsx`).
3. **UC-30, console de séance** : sans point à l'ordre du jour, `SessionConsole.tsx` (≈ l. 68) s'arrête sur une phrase et n'affiche ni le bouton « Projeter » ni le volet des diapositives, alors qu'une présentation peut être jointe à la réunion. Garder la phrase d'aide mais ne pas masquer la projection quand une pièce jointe présentable existe (lis le composant pour voir ce qui dépend d'un point courant ; si l'écran public ne peut pas fonctionner sans point, dis-le et ne change rien d'autre).
4. **UC-39, connexion à un outil** : le menu « Authentification » du formulaire propose par défaut « Identifiant et mot de passe d'application » (Basic) pour Redmine et GitLab dont les descripteurs n'acceptent que le jeton. Ne proposer que les authentifications que le descripteur choisi accepte, et préselectionner la première (`ConnectionForm.tsx` ≈ l. 112 et 352, `RestSourceForm.tsx`).

Preuve : essais d'écran écrits d'abord et constatés rouges (`tests/unit-web/`, sans import de `src/backend/`) ; e2e `connectors-sources.spec.ts` (deux passes) et `documents-one.spec.ts` rejoués verts ; pilotes concernés relancés, captures lues ; `npm run typecheck` des deux projets avant de pousser.

**Hors mission** : le simulateur de workflow (« objets liés » toujours « bloqué » : limite écrite), la décision sur « Statut » proposé d'office, les notifications, les assistants.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/studio/WorkflowsEditor.tsx` (uniquement le texte de la carte « Condition sur les objets liés » ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/renderer/features/documents/FormatsPage.tsx` (uniquement l'affichage de l'état du lecteur OneNote)
- `src/renderer/features/meetings/SessionConsole.tsx` (uniquement le cas « ordre du jour vide »)
- `src/renderer/features/connectors/ConnectionForm.tsx`, `src/renderer/features/connectors/sources/RestSourceForm.tsx` (uniquement les authentifications proposées pour une source REST ; passage dans la zone CF en arrêt général)
- `tests/unit-web/mineurs-passe-v11.test.ts` (nouveau)
- `docs/chantiers/CORR-MINEURS-PASSE.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après `docs/revue/PASSE_COMPLETE_2026-10-27.md`.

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
