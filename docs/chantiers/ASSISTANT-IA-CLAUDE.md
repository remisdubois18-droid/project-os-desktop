# ASSISTANT-IA-CLAUDE — Assistant IA branché sur Claude

- **Branche** : `claude/project-thread-iu2frk` (PR vers `main`)
- **UC** : UC-40 (fournisseurs), UC-41 (assistants IA) ; EP-15 « assistant cité » de l'audit du 2026-12-11
  (US-049 / AI-02 : réponses citant leurs sources, refus si aucune source ; US-050 / SEC-08 : masquage)
- **Décision** : D-318 (propriétaire, 2026-12-14 : assistant en premier, Claude par clé API, aperçu une fois par
  conversation)
- **Niveau** : 2 (Opus, effort moyen) : nouvelle fonction sur le moteur existant des assistants, données envoyées
  hors du poste

## Ce qui est livré

| Partie | Fichiers | Contenu |
|---|---|---|
| Connexion Claude en un geste | `src/backend/modules/providers/service.ts` (`connectClaude`), `src/core/providers/claude.ts`, contrat `providers.connectClaude` | Réutilise ou crée la connexion Anthropic « Claude », clé au coffre, liste des modèles, choix du plus récent des Opus (sinon Sonnet), 16 000 jetons et 180 s, test ; n'active rien |
| Réponses de Claude | `src/core/providers/protocols.ts` | Blocs de réflexion ignorés ; refus de Claude et limite atteinte avant tout texte dits en mots fixes ; test de connexion à 1 024 jetons |
| Conversation | `src/backend/modules/providers/context-pack.ts`, `contexts/project.ts`, `src/core/providers/ask.ts`, contrat `history` | Échanges précédents bornés, neutralisés, hors du bloc de données, couverts par l'aperçu et l'empreinte |
| Écran | `src/renderer/features/providers/AssistantPage.tsx`, `AssistantConversation.tsx`, `AnswerView.tsx`, `AssistantsTab.tsx`, `assistant.css`, `index.tsx` ; menu (`src/core/ui/templates.ts`, `shell/menu/model.ts`, `components/icons.tsx`) | Rubrique « Assistant IA » (branchement, accord, conversation sur un projet choisi) ; onglet « Assistant IA » du projet ; aperçu à la première question ; questions proposées ; refus d'une réponse sans source vérifiée ; titres des sources |
| Nettoyage | `ProjectAssistantPanel.tsx` | L'ancien panneau à question unique est remplacé ; restent les pièces communes (aperçu, textes d'échec) |

## Vérifications exécutées

- `npm run typecheck`, `node scripts/check-boundaries.mjs`, `node scripts/controle/check-overlaps.mjs --statique` : verts.
- `vitest run tests/unit tests/unit-web` : 16 365 verts, 14 rouges, tous OneNote (composant non préparé dans la
  session, attendu).
- Intégration ciblée (fournisseurs, gardes F3B, masquage, `assistant-claude`) : 45 fichiers verts après ajout de
  `providers.connectClaude` à l'inventaire F3B.
- e2e (après `node scripts/build.mjs`) : `assistant-ia-claude` (nouveau, serveur Claude simulé), les 15 parcours des
  fournisseurs et assistants, et 13 parcours du menu et des rubriques : tous verts.

## Relecture indépendante (Opus, distincte de la session)

Aucun point bloquant. Corrigé : balises `<echanges-…>` protégées du masquage (un jeton pris pour un IBAN les
altérait, ~5 % des envois hors du poste) ; `providers.connectClaude` dans `SECRET_METHOD_PATTERNS` ; « Changer de
clé » garde le modèle choisi ; clé jamais vérifiée dite comme telle (champ de la clé rouvert) ; aperçu remontré si la
connexion, la destination, le modèle ou les données changent, et sélecteur de connexion inactif pendant un envoi ;
tour retiré (question rendue au champ) si l'envoi est refusé avant de partir. Gardé tel quel (mineur) : les crochets
des références sont retirés des échanges neutralisés ; l'historique compte dans la limite de taille du contexte.

## Limites et points ouverts

- **Serveur simulé seulement** : aucune clé Anthropic réelle n'a été essayée. Le premier essai réel est à faire par
  le propriétaire (rubrique « Assistant IA », sa clé).
- Les montants (classe « Montants ») restent à cocher dans « Fournisseurs » (accord de classe propre).
- L'assistant ne crée ni ne modifie rien lui-même ; les changements qu'il propose depuis la conversation sont traités par
  le chantier ASSISTANT-IA-ACTIONS (D-324).
