**HIST `78061ecd` : approuvée (N-H1 fermé ; aucun bloquant, aucun majeur ; 3 mineurs). uc08-LIRE-f `2301681c` : approuvée.** Arbre détaché `2301681c` sous /dev/shm, retiré à la fin. Fichiers : `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/revhist3/`.

1. **N-H1 fermé [V].** J'ai rejoué mes sondes, plus le cas d'un projet renommé : Carla reçoit 0 événement hors projet et aucun nom de projet non lu ; Vp reçoit le refus de Xs avec le motif neutre ; P5 à P7 restent fermés. Correction de mon rapport LH2 : ma sonde du Journal pour Vp demandait `limit: 500`, au-delà du maximum de 200, donc elle échouait sans rien vérifier. Rejouée avec 200, elle confirme que le Journal neutralise le motif.
   **Copie fidèle, sauf un écart [V/H].** `audit.ts` n'a pas bougé depuis `536fd49c`. Ces parties sont équivalentes au Journal : `OBJECT_CONTENT_EVENTS` (listes identiques), la définition de l'administrateur (`decideServiceWrite` passe par `decide`), les noms actuels et passés, SEC-5. Seul écart : le refus du compte lui-même reste en clair dans `history.list`, alors que le Journal neutralise tous les motifs (sonde R3 sur Vp). Je n'ai trouvé aucune fuite par là, car un nom devenu illisible est rattrapé par `neutralNames`. Mais la règle n'est plus la même dans les deux : aligner, ou écrire l'écart (**mineur**).
2. **Elles échouent maintenant [V]** : LM4 (cas uc08-LIRE-f), HM2 (Itm), HM4 (Ty).
   **Mes 4 mutations nouvelles.**
   - NM3 (SEC-5 contournée par le raccourci) : attrapée.
   - NM2 (administrateur = la gestion des droits seule) : survit, et elle n'est pas équivalente. Sous cette mutation, un gestionnaire délégué (groupe `access`) reçoit 59 événements hors projet qui nomment « Secret ». Aucun cas n'essaie ce compte (**mineur**).
   - NM4 (pas de neutralisation pour le lecteur de tout) : survit. Il recevrait alors les motifs des refus d'autres comptes (**mineur**).
   - NM5 (noms neutralisés selon la liste du compte au lieu de `projects.get`) : survit, mais sans effet sur les fuites, car le nom d'un projet listé est déjà visible.
3. **Pas de régression pour un compte légitime, aucune décision contredite.**
   - Aucun écran ne lit `history.list` hors projet [H]. Le Journal (UC-37) passe par `backup.auditQuery`, qui applique déjà SEC-5 au gestionnaire délégué. L'écran des droits ne lit pas l'historique.
   - SEC-5 (DECISIONS l. 235, « Administrateur seul ») et la règle 6 de la fiche le demandent. Je n'ai trouvé aucune décision contraire.
   - Le changement ne touche que l'API (`history.list` sans projet, `GET /v1/history`) : à porter au journal des contrats et dans les guides.
**Vérifications [V].** Essais ciblés (8 motifs) : 112 fichiers, 997 verts, 7 ignorés, 0 rouge. `typecheck` OK, `lint:boundaries` conforme, `lint:overlaps` sans chevauchement. Coût d'`history.list` pour Pat, compte partiel sur 1 000 événements : 37 → 38-45 ms.
