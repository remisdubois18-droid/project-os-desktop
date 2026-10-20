**Verdict : non approuvée** — 0 bloquant, 2 majeurs, 6 mineurs (relecture hostile de `d02400eb` sur `4239f2f9`, 2026-10-20).

## Exécuté [V]
- `acces-*` : 16 fichiers, 220/220. `typecheck`, `lint:boundaries`, `lint:overlaps` : sortie 0.
- Suite complète `--maxWorkers=3` (1647 s) : 5406 réussis, 12 échecs, 5 échecs attendus, 139 ignorés. 10 échecs d'environnement connus (documents-one ×4, extensions-x3 ×1, x3-securite ×2, formats-pieces ×2, formats-matrix ×1), plus formats-office-export ×2 (délai de 20 s dépassé sous charge ; relancé seul : 13/13). `acces-canaux-reunion` et `acces-citations` sont verts dans la suite.
- Sondes (`zz-sonde-frr.test.ts`, 37/37) ; B1 rejoué rouge avec le `service.ts` parent.

## Majeurs
1. **Suppression déduite par différence** : fuite nouvelle, introduite par FRR. `produced[]` vient de `items.list`, qui exclut les supprimés (`core/items.ts` l. 110). `resultItem` vient de `items.get`, qui rend les supprimés. Quand l'admin supprime MODIFIEE ou PRODUITE, Mia reçoit `inProduced:false` avec un `resultItem` réduit (`deletedAt:null`) ; après rétablissement, `inProduced:true` (sonde P1). L'état actuel d'un objet illisible est donc lisible, contre D-UC08-7 (1) et §2.3 (« état retiré »). Au parent, rien de tel : objet retiré des deux côtés. Le constructeur l'a rangé en « limite » sans décision. Remède : rendre la présence de l'entrée réduite indépendante de la suppression, avec la même règle pour `produced[]` et `resultItem`.
2. **Régression d'un lecteur de tout : aucun essai ne peut la voir.** B6 ne passe que par le raccourci `readsEveryItem(account, null)` (Noor a une portée « espace »). Aucun essai d'intégration ne fait passer par la réduction un compte qui lit l'élément cité. Mutation N3 (élément cité = `resultItemId`) : les 80 essais FRR restent verts, alors que la sonde montre Pat (lit tout le projet) et Tom (lit tous les types) privés des champs, de `expected`, `toState` et `stale` de MAJ et TRANS. Le code actuel est juste (P2 : Pat, Tom, Noor égaux à la base), mais le §2.6 exige qu'un filtre qui retire trop échoue. Remède : Pat dans B6, et un lecteur des actions sur le poste détenteur.

## Mineurs
- m1. Wo (écrit la réunion sans la lire) reçoit désormais le titre consigné par `updateNotes`. L'essai adapté de preparation-divergences exige ce titre, alors que l'ancien exigeait son absence. D-UC08-7 (1) ne vise que « une personne qui lit les réunions ». Le cas relève d'E1 (C-11) : à acter, ou réduction réservée au lecteur de la réunion.
- m2. La provenance consignée est rendue au lieu de `manual` (la fiche dit « modèle `itemFromCopy` »). Rien de neuf n'est divulgué : l'historique rend déjà `data.modified` à Mia (P3), et la proposition rend déjà `decidedBy` et `decidedAt`. Écart à inscrire dans la fiche.
- m3. B5d : vérifier « non FORBIDDEN » suffit (P0 : OK pour Bea, Cara, Gil ; FORBIDDEN pour Mia). En revanche, l'absence d'écriture exigée par la matrice n'est pas vérifiée.
- m4. G1 classe `recordings.*` et `recordingShares.*` en bloc : une méthode nouvelle de ces familles passerait sans échec, contrairement à ce que dit le commentaire de l'essai.
- m5. Fiche : l'attendu « titre consigné retiré → A1 » est faux. A1 garde la copie au point, pas le code de FRR. A1 n'est pas vide : N8 le fait échouer.
- m6. La ligne STATUS proposée (« M1-d fermé ») va trop loin : le majeur 1 reste ouvert. Hors FRR et sans régression : `proposals.reject` rend à Rex, qui ne lit que les réunions, MAJFZQ, `expected` et `baseRev` (P4 ; E1, C-11).

## Vérifié sans défaut
- Canaux i1 à i7 de `get`, `updateNotes`, `setMeetingType`, `schedule` et `createProposal` : conformes, aucun oracle trouvé. B9 est protégé deux fois : `meetingCreations` et la garde sur `origin.proposalId`. `meetings.rejectProposal` ne traite que des créations en attente (`meeting_proposals`, `meetings/service.ts` l. 1077) : la ligne i3 s'applique entière.
- Ajustements de la matrice justifiés par le code : faits clés limités à responsable, échéance et date (`core/meetings/minutes.ts` l. 37-52) ; C7 laisse le rejet à C7b et RJ ; C6c affirme le refus d'E2 (`c674e4a3`, assertion plus forte) ; A4 tolère DEFAUT dans une liste exacte ; A3 (Bea lit les actions, Cara vérifiée vide). B5d : voir m3.
- Performance : une requête par lot de plus (index `events_entity`). Avec 304 objets produits : Mia 86 ms (90 au parent), Pat 75 ms (66), Camille 61 ms (59).
- Fichiers : exactement les 5 fichiers permis ; aucun contrat ni migration. Documentation et registre (FRR encore « en file ») : à la coordination.

## Mutations nouvelles (appliquées, puis retirées)
| Mutation | Essais rouges |
|---|---|
| N1 : `stale` gardé | i6 (unitaire), B7, C1 |
| N2 : i3 trop filtré | i3 (unitaire), B1, C1, non-régression « projet » |
| **N3 : élément cité = `resultItemId`** | **aucun : 80/80 verts** |
| N4 : `createProposal` sans `proposalFor` | G1 seul |
| N7 : garde `proposalId` retirée | F2 (unitaire) seul |
| N8 : copie sans la section « validé » | A1, E2 |

Les deux arbres `/dev/shm/revfrr` sont retirés. L'arbre du constructeur est inchangé (propre, `d02400eb`). Preuves : `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/revfrr/` (`sonde-resultats.txt`, `zz-sonde-frr.test.ts`, `mut-*.log`, `full-summary.txt`).
