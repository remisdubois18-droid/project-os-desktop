**LIRE `444d36ae` : approuvée pour le code (aucun bloquant, aucun majeur ; B1, M1, M2 et L1 à L4 fermés ; 2 mineurs). Une réserve de procédure : aucun passage C-3 sur `session.ts` n'est inscrit au registre (C-39, ancien M3), à régler avant l'intégration.**
**HIST `4a7c0c40` : approuvable pour D-SEC-5 (M1, M2 et H1 à H4 fermés), avec 1 majeur à trancher par la coordination avant l'intégration : la règle 6 de la fiche n'est pas tenue. Le défaut existait avant HIST et elle ne l'aggrave pas. 3 mineurs.**
Arbre détaché `4a7c0c40`, retiré à la fin. [V] = vérifié par sonde, essai ou mutation ; [H] = lu dans le code. Fichiers : `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/revlh2/`.

## LIRE
- **B1 fermé [V].** L'annonce P-6 est juste : la fiche (§3.1, l. 672-674) prévoit ce refus. L'essai de Vic vérifie : ni `objectId` ni fuite, rien d'écrit, création toujours `REFUSED_CORE`. Vic n'apprend rien que `items.get` ne lui dise déjà.
- **M1 fermé partout.** [V P1, P1b, P2] Ora et OraV ont des refus identiques pour « haute » et « normale », en appel direct comme en service. [H] Les décisions à blanc passent par `decidedForCaller` puis `serviceReadRequired`, avant la capacité ; la voie des réunions garde le message unique d'ACCEPT ; `access.effective` reste au niveau du projet.
- **M2 fermé [V P2].** Nob et Ora : `target: null`, sans SECRET ni identifiant ; le cas Lec est essayé. `connectors.apply` ne relaie plus aucune valeur.
- **L1 à L4** sont couverts (Gui, Wil, WilP), la ligne corrompue aussi (`acces-rattachement-reunion`). **O-20 réglée** : la ligne 597 du registre inscrit LIRE et HIST.
- **PIL-V [V N-P1 ; H].** Ordre de `check()` : LIRE, capacité, invité et copie, fichiers, PIL-V. LIRE ne s'applique jamais aux trois méthodes de PIL-V (cible : le projet). 12 appels refusés, 12 traces, aucun `readRequired`, rien d'un élément. PIL-V ferme l'ancien mineur `baselines.capture` (`changeId`), sauf pour une demande supprimée.
- **Choix nouveaux : justifiés.** Jamais d'`objectId` : la cible peut être un élément que l'appel ne nommait pas. `projectId` n'est rendu que si le projet est dans la liste du compte (M2R1-K-1). L'adaptation de V5 découle de M1 ; la mutation LM6 (masquage du refus ordinaire retiré) est attrapée par 3 autres essais.
- **Existence [V N-L1].** Un élément illisible et un identifiant inconnu reçoivent des refus différents. C'est conforme au §2.6 et cela existait déjà, en pire : l'ancien refus disait le type.
- **Limites annoncées, confirmées [V].** `links.create` (P3) et `links.delete` restent permis. Rec est refusé sur `recordConsent` (P8).
- **Mineurs.**
  - La mutation LM4 survit : les écritures de service `proposals.*` peuvent sortir de LIRE sans qu'aucun essai échoue. Quasi équivalente, car `check()` et la lecture qu'exige ACCEPT protègent en amont.
  - « Voir » a deux sens : PIL-V et REGEN comptent l'invitation, LIRE et HIST non. À unifier (D-PIL-2).
- **Coût [V].** 2 000 écritures de service : 457 ms sur la base, 493 à 568 ms avec LIRE, machine chargée.

## HIST
- **M1 et M2 fermés [V P5, P6, P7, N-H2].** Carla ne reçoit ni lien, ni `dec`, `decQ`, ni SECRET-REUNION ; la proposition tirée de la réunion secrète arrive neutralisée. Sec et SecO reçoivent `alertsAtDecision: []`. `divergence_applied` est réduit [H].
- **H1 à H4** sont couverts. Le raccourci fonctionne [V] : history.list de Marc en 8 ms ; celui de Pat passe de 6 à 37 ms (filtre attendu).
- **H2 (l'invitation ne compte pas) : justifié** par le Journal (B-1) et `reach.ts`, mais il contredit la fiche, règle 1 (l. 688) : la fiche est à corriger (mineur).
- **Majeur [V N-H1] : les deux limites sont des fuites.** Elles existaient avant HIST, qui les réduit sans les fermer, alors que la règle 6 (l. 697) dit « même règle que le Journal ».
  - Carla, avec l'historique de l'espace, reçoit hors projet « … — le projet « Secret » » (`access.role_created`), un projet hors de sa liste. Elle reçoit aussi le motif et l'`objectId` du refus d'un autre compte.
  - Vp, qui lit tout Travaux, reçoit dans l'historique de Travaux le motif du refus de Xs : « accordée seulement sur le projet « Secret » ».
  - Le Journal ne rend aucun des deux (SEC-5, `NEUTRAL_DENIAL_MESSAGE`, `neutralNames`). Il faut appliquer ces règles dans `filterHistoryEvents`, ou acter la limite avec une tranche de suite.
- **Mineurs (mutations survivantes).** Le raccourci peut perdre `projects.get` (HM2), et « tout le projet » peut ignorer les éléments supprimés (HM4), sans qu'aucun essai échoue.

## Mutations et vérifications
- **10 mutations nouvelles**, retirées après. LIRE : LM1 à LM3, LM5 et LM6 attrapées, LM4 survit. HIST : HM1 et HM3 attrapées, HM2 et HM4 survivent.
- Essais ciblés (8 motifs, `pil*` compris) : 112 fichiers, 991 verts, 7 ignorés, 0 rouge.
- `typecheck` OK ; `lint:boundaries` conforme ; `lint:overlaps` sans chevauchement. P4 n'existe pas dans les sondes du premier tour.
