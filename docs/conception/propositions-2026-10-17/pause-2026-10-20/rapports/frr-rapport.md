# Rapport FRR (fuites-reunion-reponses, UC-08 M1-d) — finitions après la relecture hostile

- **Commit** `6c8d7f5f` (amend de `d02400eb`, un seul commit ; parent `4239f2f9` ; non poussé ; arbre `23cd993d`). Arbre de travail : `/home/user/project-os-desktop/.claude/worktrees/agent-a3af460e754d95364` (HEAD détachée, propre).
- **Fichiers** (les 5 de la tranche, rien d'autre) : `src/backend/modules/access/service.ts`, `src/backend/modules/access/citations.ts`, `tests/integration/acces-canaux-reunion.test.ts`, `tests/unit/acces-citations.test.ts`, `tests/integration/acces-fuites-preparation-divergences.test.ts`. Aucun contrat, aucune migration. Réponse de `proposals.create` inchangée (E1).
- **UC** : UC-08 (M1-d), UC-29.

## Corrections de la relecture [V]

### Majeur 1 : suppression déduite par différence (corrigé)
- Nouvelle fonction pure `reducedCreations(proposals, readsItem, records)` dans `citations.ts`. Elle donne **une seule règle** pour `produced[]` et `resultItem`. L'entrée réduite existe si trois conditions sont réunies : une création acceptée est listée dans la réunion ; l'objet est illisible ; son événement `created` consigne cette proposition. La fonction ne reçoit ni l'objet actuel ni sa suppression, donc la présence de l'entrée n'en dépend pas.
- Dans `service.ts`, `produced[]` contient les objets lisibles de la liste du module, puis les entrées réduites dans l'ordre des propositions. Les entrées réduites ne viennent plus de `items.list`, qui excluait les supprimés. `resultItem` d'une création illisible est la même entrée, prise dans la même table.
- Essai **B10** (sonde P1) : l'administratrice supprime MODIFIEE, puis PRODUITE, et les rétablit. Sonde : elle voit bien la suppression. La réponse de Mia à `meetings.get`, `updateNotes`, `setMeetingType` et `schedule` reste égale à celle d'avant la suppression. Le rétablissement est fait dans un `finally`. **Rouge** avec `service.ts` et `citations.ts` de `d02400eb` (journal `frr2/rouge-d02400eb.log`).

### Majeur 2 : régression d'un lecteur de tout (corrigé)
- **B6** : Pat (lit tout le projet, portée « projet ») passe par la réduction. Sa réponse doit être égale à celle de la base, comme Noor.
- **B6b** : Tom (lit les réunions et les actions) sur le poste détenteur. Les objets lus sont rendus comme dans la base, et MODIFIEE et DOCP sont réduits. Les propositions qui citent une action (PRODUITE, MAJ, TRANS, NOUVEAU, ATTENTE, REJ) sont égales à la base. Pour MAJ, `fields`, `baseRev` et `expected` doivent être présents ; pour TRANS, `toState`. DECISION et DOCP passent par i2, avec un objet issu égal à l'entrée de `produced[]`.
- **Mutation N3** (élément cité = `resultItemId`) : **rouge** sur `citedItemOf` (unitaire), B6 et B6b. Avant ces ajouts, aucun essai ne la voyait.

### m1 : Wo, rédacteur qui ne lit pas la réunion (corrigé)
- L'entrée réduite n'est rendue qu'à un compte qui lit la réunion (`reads.item(meetingId)`, méthode `meetingReductions`). Pour `createProposal`, la réunion est la source de la proposition. Un compte qui ne lit pas la réunion retrouve le comportement d'avant FRR : `produced[]` sans objet illisible, et `resultItem` à `null`.
- **Interprétation [P]** : les réductions i2 et i6 ne font que retirer des informations. Je les garde pour ce compte, au lieu de lui rendre les champs comme avant FRR.
- L'attente d'absence de preparation-divergences est rétablie pour Wo : `produced` vide, aucun `resultItem`, « Résultat caché » absent. La proposition acceptée a des champs vides. Mutation N10 (garde retirée) : ce cas passe au rouge.

### m3 : B5d (corrigé)
Bea, Cara et Gil lisent toujours DOCP. En plus, `items.update`, `items.delete` et `documents.setArchived` sur DOCP doivent répondre FORBIDDEN, et DOCP doit rester inchangé pour l'administratrice (`items.get` égal avant et après).

### m4 : G1 (corrigé)
Les 26 méthodes `recordings.*` et les 21 méthodes `recordingShares.*` sont classées une par une : `recording`, `share`, et `rattachement` pour `publishProposals`. La liste est fermée : `families.filter(m => !(m in CHANNELS))` doit être vide. Mutation N12 (une méthode retirée du classement, ce qui imite une méthode nouvelle) : G1 passe au rouge.

## Notes de fiche (m2, m5, m6 : rien à coder)
- **m2** : la fiche (§2.3, i1) dit « modèle `itemFromCopy` », qui pose une provenance `manual`. FRR rend la provenance consignée par l'événement `created`, qui contient `validatedBy`, `validatedAt` et `modified`. Rien de neuf n'est divulgué : l'historique rend déjà `data.modified` (sonde P3), et la proposition rend `decidedBy` et `decidedAt`. Écart à inscrire dans la fiche, ou à faire acter.
- **m5** : l'attendu de la fiche « titre consigné retiré → A1 » est faux. A1 vérifie la copie construite au point (`sync-server/authority.ts`), pas le code de FRR. A1 n'est pas une ligne vide : la mutation N8 le fait échouer, avec E2. La mutation « titre consigné retiré » fait échouer B1, C1, B6b, F2 et 6 cas de preparation-divergences.
- **m6** : la ligne STATUS ne peut dire « M1-d fermé » que parce que le majeur 1 est corrigé (B10 vert ici, rouge à `d02400eb`). Hors FRR : `proposals.reject` rend à Rex (qui lit les réunions et a le groupe `proposals` en écriture) MAJFZQ, `expected` et `baseRev` (sonde P4). Cela relève d'E1 (C-11), sans régression.

## Commandes et résultats [V]
- `npx vitest run tests/integration/acces-* tests/unit/acces-*` : 16 fichiers, **225/225** (220 avant : B6b, B10 et 3 cas unitaires de `reducedCreations` sont nouveaux).
- Les 3 essais de la tranche : 85/85 (acces-canaux-reunion 33, acces-citations 13, preparation-divergences inchangé en nombre).
- Version précédente de la tranche (`service.ts` et `citations.ts` de `d02400eb`) avec les essais nouveaux : 2 échecs, **B10** (majeur 1) et le cas Wo (m1) ; 70 réussis.
- `npm run typecheck` : sortie 0. `lint:boundaries` : « conformes », sortie 0. `lint:overlaps` : « aucun chevauchement trouvé », sortie 0.
- `node scripts/build.mjs` (sortie 0), puis `node scripts/run-e2e.mjs tests/e2e/meetings.spec.ts tests/e2e/meetings-invite.spec.ts tests/e2e/providers-meeting-source.spec.ts` : **6/6**.
- Suite complète (`TMPDIR=/dev/shm/frr/tmp npx vitest run --maxWorkers=3`, 1145 s) : **5413 réussis**, 10 échecs, 5 échecs attendus, 139 ignorés. Les 10 échecs sont tous d'environnement et connus : documents-one ×4, extensions-x3 ×1, extensions-x3-securite ×2, formats-pieces intégration ×1, formats-pieces unitaire ×1, formats-matrix ×1. Aucun dépassement de délai pendant ce passage.

## Mutations (appliquées une à une, rouge montré, retirées ; script `frr2/mutations.py`, `frr2/run-mut.sh`, résultats `frr2/mutations.txt`)
| Mutation | Essais rouges |
|---|---|
| N1 : `stale` gardé | i6 (unitaire), B7, C1 |
| N2 : i3 trop filtré | i3 (unitaire), B1, B6, B6b, C1, non-régression « projet » |
| **N3 : élément cité = `resultItemId`** | **`citedItemOf` (unitaire), B6 (Pat), B6b (Tom)** — 0 rouge avant |
| N4 : `createProposal` sans `proposalFor` | G1 |
| N7 : garde `proposalId` retirée | 2 cas unitaires (`producedFor`, `reducedCreations`) |
| N8 : copie au point sans la section « validé » (`authority.ts`) | A1, E2 |
| m1 : objet illisible non créé par la réunion rendu | B1, B9, C1, cas updateNotes et setMeetingType de preparation-divergences |
| m2 : titre consigné vide | F2, B1, B6b, C1, 6 cas de preparation-divergences |
| m3a : titre actuel de l'objet (APRES) | unitaire (indépendance), B1, C1 |
| m3b : titre proposé (DECISION) | unitaire, B1, B6b, C1, 6 cas de preparation-divergences |
| **N9 : entrée réduite seulement si l'objet figure dans la liste (suppression)** | **B10** |
| **N10 : réduction sans lecture de la réunion** | **cas Wo (preparation-divergences)** |
| **N11 : `resultItem` retiré si l'objet est supprimé** | **B10** |
| **N12 : une méthode `recordings.*` non classée** | **G1** |

Après chaque mutation, le fichier a été restauré ; arbre propre à la fin (`git status` vide).

## Ligne proposée — journal des contrats (CONTRACTS.md §8)
| 2026-10-20 | `src/backend/modules/access/service.ts`, `access/citations.ts` (coordination ; tranche FRR de la fiche `uc08-visibilite`, D-UC08-7 (1), D-UC08-8) | Comportement de `meetings.get`, `updateNotes`, `setMeetingType`, `schedule` et `createProposal` pour un compte qui ne lit pas tout. Au lecteur de la réunion, l'objet illisible créé par une proposition de création de la réunion est rendu réduit (ref, titre consigné par l'événement `created`, provenance consignée ; état et champs vides, rev 0) dans `produced[]` et `resultItem`, par une seule règle, que l'objet soit supprimé ou non. Tout autre objet illisible reste retiré, comme pour un compte qui ne lit pas la réunion. Propositions i2 et i6 neutralisées (champs, `expected`, `toState`, `baseRev` ; `stale` faux). `proposals.create` inchangé (E1) | Aucun schéma modifié. Plus ouvert : titres consignés et décidés. Plus strict : champs proposés et indices. Les entrées réduites sont placées en fin de `produced[]` |

## Ligne proposée — STATUS UC-08
UC-08 M1-d fermé par FRR (`6c8d7f5f`, après relecture hostile). Les réponses de la réunion rendent au lecteur de la réunion les titres consignés des objets qu'elle a créés, sans dépendre de leur suppression, et neutralisent champs et indices (i1 restreint, i2, i3, i6). Essai partagé `acces-canaux-reunion` créé (lignes FRR, FHL et vides ; B6 avec Pat, B6b, B10 ; G1 fermé méthode par méthode). Restent : M1-g (FIP-a, FIP-b), et la contre-relecture des corrections de FRR (§2.6).

## Limites et points ouverts
- **Ordre de `produced[]`** : pour un compte qui passe par la réduction, les entrées réduites suivent les objets lisibles, dans l'ordre des propositions, et non plus dans l'ordre `type_key, seq`. C'est voulu : une position tirée de la liste dirait la suppression. Le lecteur de tout l'espace garde l'ordre du module.
- **Lien `produced_by` retiré** : l'entrée réduite est tirée des propositions et non des liens. Si le lien `produced_by` d'un objet créé par la réunion est retiré (`links.delete`), l'objet disparaît pour l'administratrice et pour les lecteurs de l'objet, mais le lecteur de la réunion qui ne le lit pas garde l'entrée réduite. C'est un choix prudent : rien n'est déductible, et la réunion montre ce qu'elle a écrit. La différence entre comptes est à faire acter.
- **m1, interprétation [P]** : un compte qui écrit la réunion sans la lire garde les réductions i2 et i6. Lui rendre les champs comme avant FRR serait plus ouvert, et D-UC08-7 ne le demande pas.
- **Titre absent sans historique** : sans événement `created` lisible (copie partielle, historique incomplet), aucune entrée réduite n'est rendue (refus prudent).
- **Écart de séquence, écrit en tête de l'essai** : le poste détenteur n'envoie que les opérations du titulaire de son jeton. E2 et F1 au point portent donc sur des écritures de l'administratrice.
- **Ajustements de la matrice v14** (inchangés depuis le rapport précédent) : CHAMP et NOUVEAU passent par `responsable` ; C7 couvre le seul refus d'acceptation ; C6c est relevé refusé ; A4 tolère DEFAUT ; A3 rend SECRETE-S à Bea, qui lit les actions.
- **E2E** : aucun parcours ne montre un lecteur partiel sur l'écran de la réunion. Seuls les e2e existants ont été rejoués (6/6).
- **Documentation non mise à jour** (fichiers non permis) : CONTRACTS.md, STATUS, fiche (notes m2, m5, m6, ordre de `produced[]`, lien retiré) et registre (FRR encore « en file »). À faire par la coordination. La contre-relecture indépendante reste due (§2.6).
- Preuves : `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/frr2/` (`mutations.txt`, `mut-*.log`, `rouge-d02400eb.log`, `acces.log`, `e2e.log`, `full.log`).
