# ASSISTANT-IA-ACTIONS — L'assistant IA propose, le chef de projet valide

- **Branche** : `claude/project-thread-c06caa` (PR vers `main`)
- **UC** : UC-41 (assistants IA), UC-33 / UC-35 (propositions validées par une personne, D-08)
- **Décision** : D-324
- **Niveau** : 2 (Opus, effort moyen) : nouvelle fonction sur le moteur de l'assistant et le mécanisme des propositions

## Ce qui est livré

| Partie | Fichiers | Contenu |
|---|---|---|
| Lecture des changements | `src/core/providers/ask-proposals.ts` | Consignes fixes, lecture de la clé `changements` (créer, état, échéance), au plus 5, références vérifiées seulement |
| Moteur | `src/backend/modules/providers/ask-service.ts`, `context-pack.ts`, `contexts/project.ts`, `contexts/types.ts`, `answer.ts` | Consignes envoyées si le projet se modifie ; propositions du noyau créées dans la transaction de la trace ; avertissements complets pour l'appelant, nombre seul dans la trace |
| Contrat | `src/core/contracts/api/providers.ts` | `AskResult.proposals` |
| Écran | `AssistantConversation.tsx`, `AssistantPage.tsx`, `AssistantsTab.tsx`, `projects/ProposalsTab.tsx` | Propositions sous la réponse (Accepter / Rejeter), raison de l'assistant, validables aussi dans « Propositions » ; question « Proposer les prochaines actions » |

## Vérifications exécutées

- `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` : verts.
- Vitest ciblé (fournisseurs, assistants, masquage, propositions) et nouveaux essais : verts.
- e2e : `assistant-ia-actions` (nouveau) et 12 parcours voisins (assistant Claude, propositions, accords, réunion assistée, tableau de bord) : verts.

## Relecture indépendante (Opus, distincte de la session)

Aucun point bloquant. Corrigé : une erreur inattendue sur un changement ne retire que ce changement (la réponse reste
gardée) ; texte retraduit calculé une seule fois pour la réponse et les changements.

## Limites

- Responsable proposé depuis D-332 (parmi les fiches nommées dans le projet) ; aucun autre champ que titre, description, échéance et responsable.
- Serveur Claude simulé seulement : premier essai réel à faire avec la clé du propriétaire.
