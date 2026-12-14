# REGISTRE-OUVRIR-ELEMENT — Ouvrir la décision depuis le registre ; responsable proposé par l'assistant

- **Branche** : `claude/project-thread-xnbzdg` (PR vers `main`)
- **UC** : UC-17, UC-20 (décisions), UC-21 (portefeuille, demandes, arbitrages), UC-41 (assistant IA), UC-33 / UC-35 (propositions validées, D-08)
- **Décision** : D-332
- **Niveau** : 2 (Opus, effort moyen) : navigation partagée et données envoyées à l'assistant

## Ce qui est livré

| Partie | Fichiers | Contenu |
|---|---|---|
| Repère d'arrivée | `src/renderer/components/anchor-focus.{ts,css}`, `shell/navigation.tsx`, `shell/WorkspaceLayout.tsx`, `features/types.ts`, `projects/ProjectPage.tsx` | `anchor` facultatif des routes et du paramètre d'ouverture d'un onglet ; ligne `data-anchor` montrée, mise en évidence et focalisée une fois |
| Registre | `src/core/decisions/index.ts`, `features/decisions/DecisionsPage.tsx`, `DecisionsTab.tsx`, `backend/modules/portfolio/decisions.ts` | Cible d'un jalon avec repère ; clôture ouverte dans « Fiche projet » ; repères des arbitrages et demandes transmis |
| Écrans d'arrivée | `portfolio/PortfolioPage.tsx`, `arbitrations/ArbitrationsPanel.tsx`, `requests/RequestsPage.tsx`, `projects/PhasesTab.tsx`, `projects/ClosurePanel.tsx` | Onglet « Arbitrages » sur l'arbitrage ; fiche de la demande ouverte ; décision de jalon ou de clôture montrée |
| Responsable proposé | `src/core/providers/ask-proposals.ts`, `backend/modules/providers/contexts/{project,types}.ts`, `ask-service.ts` | Clé `responsable` à la création, nature `responsable` ; seulement parmi les fiches déjà nommées dans les éléments envoyés, classe « Personnes » cochée ; nom hors liste écarté |

## Vérifications exécutées

- `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` : verts.
- Vitest : `tests/unit-web` complet, essais de l'assistant, des fournisseurs, du registre, des demandes, du masquage et des classes de données (537 fichiers, verts après `git fetch --unshallow`).
- e2e : `registre-decisions-ouvrir` (nouveau : demande, arbitrage, jalon, clôture, depuis l'espace et depuis le projet) et voisins `registre-decisions`, `demandes-programmes-arbitrages`, `assistant-ia-actions`, `assistant-ia-claude`, `mandat-l3-1b-communications`, `mandat-decision-motif` : verts.

## Relecture indépendante (Opus, distincte de la session)

Aucun point bloquant. Corrigé : la liste envoyée se limite aux personnes déjà nommées dans les éléments envoyés (et non toute la liste de l'espace, que l'accord de la classe « Personnes » ne couvre pas), sans marque « personne qui pose la question » ; liste retirée si la borne retire la classe ; une demande d'ouverture n'est montrée qu'une fois (pas de focus repris après une écriture ou un retour sur l'onglet) ; repère d'arbitrage écrit à un seul endroit (`arbitrationDecisionAnchor`).

## Limites

- Une personne qui n'est encore nommée dans aucun élément envoyé ne peut pas être proposée comme responsable.
- Un nom très court peut échapper au masquage (limite connue d'IA-ANON, inchangée).
- Serveur Claude simulé seulement : premier essai réel à faire avec la clé du propriétaire.
