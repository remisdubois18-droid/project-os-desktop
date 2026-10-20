# Reprise après la pause du 2026-10-20 — session SD (synchronisation des documents)

Écrit le 2026-10-20 vers 16 h 40 Z, à la demande de pause générale du propriétaire relayée par la coordination.
Branche : `claude/chantier-sd-documents`. Fiche : `docs/conception/propositions-2026-10-17/sync-documents.md` (**v18**,
commit `3dd4b40`, **refusée** par sa relecture ; la v18.1 n'a pas été écrite, d'où cette note séparée).
Session : `session_01PvLLxH7yqfDNb7mFXGptJ2`.

## 1. État des tranches

| Tranche | État | Derniers commits | Remarque |
|---|---|---|---|
| `sd-T12b` (évaluation du serveur fourni) | **faite, intégrée** par la coordination (`128724b4`) | `5d79c39`, `b3a33b6`, `4ca7f52`, `bffbfa6` | approuvée à la 3ᵉ relecture hostile ; verdicts ONLYOFFICE et Collabora `non établi`. Sans objet pour la construction depuis Q-SD-22 (aucun serveur fourni) ; reste comme information |
| `sd-T3a-f` (bilan des dépôts refusés, gardes de course par lien) | **faite, livrée** sur la branche, **non intégrée** (registre : « prévu », `UC42.depot-bilan-finitions`) | `3fc1dfe`, `c76c0dd` | relecture hostile **approuvée**, 2 mineurs corrigés (essai (14), borne `LIMIT 2000` citée). Essais ciblés 40/40, typecheck, lint:boundaries, lint:overlaps sans chevauchement ; suite complète 5370 verts, 10 rouges d'environnement connus identiques sans la modification. Titres de commit sans l'identifiant de tranche (règle O-20 venue après) : non réécrits |
| `sd-T1c` (dossier de récupération, D-SD-9 A) | **à moitié**, **non livrée**, non relue | `5c63a0f` (contrat, quatre méthodes `always`), `b7298bd` (**PAUSE**, état du worktree), `2bed432` (**PAUSE**, fusion sur la branche) | construction interrompue par un redémarrage de la session, puis par la pause. Fichiers : `sync/{recovery,recovery-fields}.ts` (nouveaux), `sync/{index,realign,service}.ts`, `renderer/features/sync/{RecoveryFolder.tsx,SyncPage.tsx}`, `tests/integration/sync-dossier-recuperation.test.ts` (nouveau), deux essais de réalignement modifiés. **Aucun rapport de l'agent** ; état des essais **inconnu** ; essai temporaire et scripts de l'agent rangés dans `pause-2026-10-20/sd-T1c/scratch/` |
| Fiche v18.1 | **non commencée** sur le dépôt (aucune modification trouvée) | v18 = `3dd4b40` | voir §3 et §4 |

## 2. Ordre à la reprise

1. Fusionner `origin/claude/cool-curie-c6snmd` (au moins `c08a1ac9` et `e6403753`, plus ce qui aura suivi).
2. **Fiche v18.1** (Opus 5.5 xhigh) : corriger le majeur et les 6 mineurs de la relecture v18 (§4), et porter Q-SD-20 à Q-SD-23
   (§5) : T13s retirée, Q-SD-18 à Q-SD-21 sans objet, T13 réécrite (écran qui présente les solutions, connecteur prêt par
   solution, champs exacts avec aide « où trouver cette donnée », essai qui échoue si un champ n'a pas d'aide, procédure
   au guide demandée à la coordination), §6 sans T13s (somme par script), §3.5 : demandes à la coordination (STATUS UC-26,
   registre UC26, `DEPENDENCIES.md` « Éditeur Office intégré (UC-26) », annotation de la rangée n° 18). Puis relecture hostile.
3. **sd-T1c** : reprendre depuis `2bed432` (construction, Opus 5.5 high) : inventaire de ce qui est fait contre la
   spécification, essais capables d'échouer (mutations), essais de réalignement de `cf-E1b` rejoués, suite complète ;
   retirer `pause-2026-10-20/sd-T1c/scratch/` une fois inutile ; titres de commit avec `sd-T1c`. Relecture hostile.
   **Livraison seulement quand `sd-T3a-f` est marquée « intégré »** au registre (une tranche à la fois sur `sync/service.ts`).
4. Suite de la fiche dans l'ordre (T1d, T0, T0k…).

## 3. Agents arrêtés et ce qu'ils avaient produit

- **Construction de `sd-T1c`** (Opus high, worktree `.claude/worktrees/agent-a092d7d33c7148b3b`) : interrompu par le
  redémarrage du processus de la session ; produit : `5c63a0f` et les changements sauvegardés en `b7298bd`. Pas de rapport.
- **Finitions v18.1 de la fiche** (Opus xhigh, dans l'arbre principal) : interrompu de même ; **rien produit** sur le dépôt.
  Deux compléments lui avaient été envoyés (Q-SD-22, Q-SD-23) : repris au §2 point 2.
- Aucun autre agent en cours. Les worktrees `agent-a10ccf4f…`, `agent-a351d3ee…`, `agent-a3ff70ae…`, `agent-ae39ff95…` n'ont
  aucun changement non commité et leur contenu est sur la branche (commits recopiés). Les rapports des agents étaient dans
  le dossier scratchpad de la session (non conservé) ; l'essentiel est repris ici et dans la fiche.

## 4. Relectures hostiles et leurs constats

- **Fiche v18** (`3dd4b40`) : **refusée**, 1 majeur, 6 mineurs, à traiter en v18.1 :
  - majeur : le cas (ii) était compté comme entièrement répondu alors que Q-SD-18/19 ne couvraient pas les limites
    gratuites ni l'administrateur à chaque mise à jour d'ONLYOFFICE — **réglé depuis** par Q-SD-20 et Q-SD-21, puis rendu
    sans objet par Q-SD-22 ;
  - mineur 1 : état de coordination périmé (`ap-T17` intégrée `bdf95890` ; file de `catalog.ts` sans `uc08-ACC-1b` ;
    renvois « registre l. 552 » et « l. 543-559 » à recaler sur la table « ordre de passage » qui commence l. 557,
    `catalog.ts` l. 571 ; lignes de `DECISIONS.md` décalées ; T12b intégrée et inscrite ; demandes 1 à 10 du §3.5 faites ou
    répondues ; T3a-f sur sa ligne `UC42.depot-bilan-finitions` ; réserve de `lint:overlaps` (lignes UC26/UC42 non lues) ;
    zone SD et `uc08-FIP-a/-b`) ;
  - mineur 2 : une seule condition de départ pour T1c, alignée sur O-20 ; identifiant de tranche dans les titres ;
  - mineur 3 : UC08-SIMPLIFIER et UC08-RO-IMPORT non relevées ; effet sur T5 à écrire ;
  - mineur 4 : six fraudes passent les contrôles (6d)/(6e) du bloc de T12b (marque [H] seule, « pas établi », hôte refusé
    en majuscules ou avec `:443`, `src-12:` sans espace, point (vi) vidé) et une copie conforme est rendue à tort — à décrire
    ou renforcer (moindre enjeu depuis Q-SD-22) ;
  - mineur 5 : §1.3 decies (c) efface la portée et les marques [S]/[N] de la note T12b ;
  - mineur 6 : essai (5) de T13s — sans objet depuis Q-SD-22.
- **sd-T3a-f** : approuvée ; signalé hors tranche : la boucle d'envoi (`sync/service.ts:2669-2670`) n'envoie jamais
  l'écriture du titulaire si 2000 écritures d'un autre compte la précèdent (point ouvert ou tranche future `T1s`, 1 à 2
  cycles [H]) — à demander à la coordination.
- **sd-T1c** : aucune relecture (non livrée).

## 5. Questions au propriétaire

- **Aucune question en attente.** Réponses reçues le 2026-10-20 et écrites dans `docs/DECISIONS.md` : Q-SD-18, Q-SD-19,
  Q-SD-20, Q-SD-21, puis **Q-SD-22** (connecteur seulement, aucun serveur fourni) et **Q-SD-23** (solutions présentées,
  connecteur prêt par solution, données exactes à saisir avec une courte procédure qui dit où les trouver).
  Leurs « lectures de la session » sont à confirmer par le propriétaire au besoin.
- Condition humaine (pas une question) : l'avis juridique, réduit par Q-SD-22 à la question du lien entre le connecteur
  et un serveur AGPL (note T12 §5), reste la condition de construction de T13.

## 6. Messages de la coordination reçus et pas encore appliqués

- **`c08a1ac9`** (fusionné dans la branche en `56ceda6`) : appliqué pour la fusion ; **non encore porté dans la fiche** :
  corrections demandées (« ap-T17 en file / non intégrée » l. 863, 1080, 4568 ; file avec `uc08-ACC-1b` l. 223, 854 ; renvois
  « registre l. 552 » et « l. 543-559 » ; « Demande 2 sans réponse ») ; règle O-20 (identifiant de tranche dans les titres ;
  tranche intégrée quand le registre la marque « intégré ») ; `sd-T1c` suivante sur `catalog.ts` et première sur
  `recovery-fields.ts` ; `documents/{index,managed}.ts` et `sync-server/authority.ts` restent à SD (C-3) ; limite connue de
  `lint:overlaps`.
- **`e6403753`** (« reste du point 52 de CF (CH-105) et UC40/UC41 à AP ») : **non fusionné**, non lu en détail.
