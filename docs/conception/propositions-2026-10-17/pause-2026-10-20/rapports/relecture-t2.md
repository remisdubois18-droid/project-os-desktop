Verdict : **non approuvée** — 0 bloquant, 4 majeurs, 9 mineurs (fiche `uc08-visibilite` v17 tour 2, tête `094e1efa`).

# Relecture d'architecte hostile — fiche `uc08-visibilite` v17, tour 2

- **Objet** : `docs/conception/propositions-2026-10-17/uc08-visibilite.md` (1 199 lignes) à `094e1efa`, tête de
  `claude/chantier-uc08-visibilite` ; comparée au tour 1 (`8adfbe26`, rapport `…/scratchpad/v17/relecture-t1.md`).
- **Base réelle** [V] : `094e1efa` = `e56869dc` + le commit de la fiche ; `e5a35efb` = `df8988fc` (fusion de la
  coordination `157fb758`) + UC08-REGEN, UC08-SIMPLIFIER (`4239f2f9`) + UC08-RO-IMPORT (`e5a35efb`). E2 (`c674e4a3`),
  ACC-1a (`ac9058c7`), RO-1 (`785839a7`), T8-b (`f0876a86`), `sd-T3a`, `sd-T2c`, `ap-T0` sont bien intégrées.
- **Rien n'a été modifié dans le dépôt.** Essais et sondes dans un arbre détaché
  (`git worktree add --detach /dev/shm/rev17t2/tree 094e1efa`, `node_modules` relié, `TMPDIR=/dev/shm/rev17t2/tmp`),
  retiré à la fin. E2-b (`8c915873`) et FRR relues seulement dans leur description.
- **Sondes, correctif et sorties** :
  `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/v17/rev-t2/`.

Légende : **[V]** vérifié (commande, fichier:ligne à la tête relue) ; **[P]** proposition de correction.

---

## 1. Les défauts du tour 1

| Défaut du tour 1 | Traité ? |
|---|---|
| **B1** (document lié par un lien inter-projets) | **oui** : l'exception porte sur l'élément enregistré qui est la cible même, `item.projectId === target.projectId`, désignation lue avec la méthode de ce projet (§1.2, RO-2 point 1) ; cas rouges et trois mutations (§3, RO-2) ; cas unitaire et sa mutation dans RO-1s ; la contrainte pour les documents liés est écrite au §3.6. Les documents liés sont de toute façon refusés en première version |
| **M1** (régénération) | **non, en partie** : voir **majeur 1** |
| **M2** (essais existants cassés par RO-2) | **non, en partie** : voir **majeurs 2 et 3** |
| m1 (P-8 périmé) | oui à `e5a35efb`, **à nouveau périmé** à la tête relue : voir mineur 5 |
| m2 (motivation du cas d'acceptation) | oui, sans objet : RO-1s retire `ACCEPTANCES` et réécrit l'essai |
| m3 (cas négatif des guides) | **oui** [V] : `not.toMatch(/ce qui reste permis/)` porte sur toute la cellule ; j'ai rejoué la sonde de l'auteur — mutation « ce qui reste permis » : 4 vérifications fausses ; mutation « partage omis » : 2 fausses |
| m4 (gardes incapables d'échouer) | oui pour l'essentiel (`details.capability` et `readOnly: true`) ; une garde reste sans mutation : mineur 7 |
| m5 (interprétations [P]) | oui : (a), (b), (c) reportées au §3.6 ; (d) écrit [P] « par construction » et seuls `providers.test` et l'assistant Administration attribués à une décision |
| m6 (ordre, registre) | oui : ACC-1b reportée, l'ordre suit la table du registre, l. 534 et 578 signalées (C-21) |
| m7 (comptes en dur) | **oui** [V] : RO-1s n'assert que `['items.transition', 'items.update']` ; les comptes sont des valeurs de sonde. Vérifié par exécution de `buildRules` : 89 au prédicat, 2 « partielles », 87 « refusées », comme la fiche |
| m8 (E2-b sur `recordingGuard.defer`) | **oui** [V] : le code construit (`8c915873`) reconnaît l'extraction par `callInfo().method === 'recordings.extractActions' && info.depth > 0` et pas par `defer` ; la description de la fiche correspond au code |
| m9 (exactitude) | oui pour les trois points cités ; nouveaux écarts : mineur 9 |

---

## 2. Défauts majeurs

### Majeur 1 — UC08-REGEN n'est pas traduite : un compte de portée `entire` qui ne lit pas tout régénère et reçoit ce qu'il ne lit pas

**La décision** (`docs/DECISIONS.md` l. 211) : « celui qui génère le CDC complet doit tout voir, et celui qui ne remplit
qu'une partie ne voit que sa partie ».

**Ce que la fiche en fait** : RO-2 refuse la régénération **au compte de portée `partial`** (§1.3.1, §3 RO-2, essai Zoé) ;
la limite M1-h (§1.2, §2.8) ne nomme qu'un seul cas restant : « un compte de portée `none` qui écrit les documents sans
lire le projet garde la génération ».

**Sonde** `zz-rev17t2-sondes.test.ts`, cas « UC08-REGEN » [V, sortie `sondes-t2.out`] :
- méthode `test.documents`, modèle « Note » qui liste les actions ouvertes, document CDC généré par l'administrateur,
  puis action « Action SECRET-REGEN » créée ;
- compte Zed : capacité `projects.get` sur l'espace (sans règle) **et** lecture/écriture du seul type `note` ;
- `accountReach(Zed, projet)` vaut **`entire`** (`reach.ts` l. 54-83 : `projects.get` sans règle suffit), donc le prédicat
  de RO-2 ne s'applique jamais ;
- `items.get` de l'action : **`FORBIDDEN`** ; `documents.generate({ documentId })` : **accepté** ;
- `documents.previewFile` rend ensuite « A-1 », « Action SECRET-REGEN » (`previewHasSecret: true`), avec et sans la garde
  de RO-2 (`ro2s: "1"` et `"0"`).

**Conséquence.**
- Ce compte ne « voit » pas tout le projet (une seule famille d'objets lue), et pourtant il génère le document complet et
  en obtient le contenu : la décision n'est pas tenue, et ce n'est pas le cas `none` de la limite M1-h.
- `reach` ne mesure pas « tout voir » : il mesure « détient « Lire un projet » ». Toute la traduction de UC08-REGEN
  repose sur ce raccourci.
- Le cas est réaliste : un rédacteur de notes auquel on donne la fiche du projet.
- La fiche affirme par ailleurs « Je bouche toutes les fuites (sécurité) » (§0.1) et range M1 « non tenu » sans ce cas.

**Correction** [P].
- Écrire la limite réelle : la régénération complète reste ouverte à **tout compte qui détient « Lire un projet », même
  s'il ne lit pas tous les types** — ou la conditionner à une lecture effective de tous les objets repris par le modèle
  (critère déjà employé par `documents.previewTemplate`, `access/service.ts` l. 1227 : réservé à qui lit tout l'espace).
- Au minimum : cas d'essai « compte `entire` qui ne lit qu'un type » dans RO-2 ou dans la tranche qui portera UC08-REGEN,
  et M1-h corrigée (elle ne couvre aujourd'hui que `none`).

### Majeur 2 — La sonde `ro2s` exclut `authorizeServiceWrite`, que RO-2 modifie : deux cas existants de plus, dont un fichier non listé

**Ce que dit la fiche.**
- RO-2 point 2 (§3, l. 612-614) applique « la même règle » dans `authorizeServiceWrite` (l. 598-631), « défense en
  profondeur : en première version, les opérations de service d'un compte partiel — import, connecteur, publication,
  extraction — sont déjà refusées à leur appel de premier niveau ».
- §1.5, borne de la sonde : « `authorizeServiceWrite` non touché par la sonde (**aucune opération de service d'un compte
  partiel n'y arrive** : leur appel de premier niveau est refusé avant) ».

**Sonde** (`sonde-ro2s-check-et-servicewrite.patch`, `resultats-suite.txt`, `ro2s.log`) : la garde de l'auteur, **plus la
même garde dans `authorizeServiceWrite`** (hors rejeu reçu, après une décision de service accordée), puis
`npx vitest run tests/integration tests/unit`, et chaque fichier rouge rejoué sans la sonde.

| Fichier | Avec la sonde | Témoin seul | Fiche |
|---|---|---|---|
| `acces-fuites-preparation-divergences.test.ts` | 16 / 39 | 39 verts | 16, listé |
| `acces-rattachement-reunion.test.ts` | **10 / 21** | 21 verts | **9**, listé |
| `acces-resume-projet-partiel.test.ts` | **1 / 17** | 17 verts | **absent de la fiche** |
| `connectors-lecteur-partiel.test.ts` | 1 / 1 | vert | 1, listé (zone CF) |
| `connectors-references-uniques.test.ts` | **1 / 13** | 13 verts | **absent** (majeur 3) |
| `documents-one`, `extensions-x3-securite`, `extensions-x3`, `formats-pieces` ×2, `formats-matrix`, `import-bornes` | 4, 2, 1, 1, 1, 1, 1 | mêmes échecs | environnement |

Les deux cas que la borne cachait, traces `sw-refused` (`ro2s.log`) :
- `acces-rattachement-reunion.test.ts` l. 224-243, « écriture de service (opération « assistant ») : **Gus** (portée objet
  sur Copil) acceptée (garde) » : la décision à blanc `meetings.createProposal` de **E2 règle 3**
  (`assertCitableSource`, `core/proposals.ts` l. 356) est refusée à Gus (portée `partial`), donc
  `ProposalService.create` lève « La source indiquée n'existe pas ou ce compte ne peut pas y rattacher une
  proposition. » C'est une **garde d'E2** que RO-2 retourne : à adapter, et la revue de RO-2 doit vérifier qu'E2 reste
  rouge sous sa propre mutation (ce que la fiche demande déjà pour les 9 autres cas, l. 657-659) ;
- `acces-resume-projet-partiel.test.ts` l. 262-271 : `session.checkServiceWrite({ operation import, accountId: Tiw,
  method: 'items.create', target: { projectId: beta, typeKey: 'action' } })` est attendu `{ allowed: true }` ; Tiw lit et
  écrit le seul type « action » sur Beta (portée `partial`) → `{ allowed: false }`. Ce fichier n'est cité que dans les
  essais **adaptés par T1a**, pas dans ceux de RO-2.

**Pourquoi la borne est fausse** : `checkServiceWrite` n'est pas seulement atteint par une opération de service lancée par
un appel de premier niveau du même compte. Il est appelé **à blanc**, en boucle, par l'analyse d'un connecteur et d'un
import (`documents/service.ts`, `imports/service.ts`, `connectors/**`), et **directement par des essais**. La
conclusion « aucune opération de service d'un compte partiel n'y arrive » ne vaut donc pas.

**Correction** [P] : refaire la sonde avec la garde dans les deux fonctions (correctif joint) ; ajouter les deux fichiers
à la liste de RO-2 avec leur responsable ; traiter la garde d'E2 comme les 9 autres cas.

### Majeur 3 — RO-2 point 2 évalue le prédicat à chaque décision à blanc : une borne de charge existante passe de 21 s à ~100 s, pour un compte **non partiel**

**Mesure** [V].
- `tests/integration/connectors-references-uniques.test.ts`, cas **R5n7** (5 000 lignes, `connectors.analyse`), borne
  écrite l. 347 : `expect(ms).toBeLessThan(30_000)`.
- Sans la sonde, le fichier seul : **13 essais verts, 21,1 s** au total.
- Avec la garde dans `check()` **et** `authorizeServiceWrite` : l'analyse mesure **96 309 ms** (suite complète) et
  **105 441 ms** (fichier seul) → l'essai échoue.
- Le compte de l'essai (Bob, `partialTeam()` l. 280-303) détient une lecture de nature sur l'espace **sans règle** : sa
  portée est `entire`, pas `partial`. **Aucun refus** n'est tracé pour lui (`ro2s.log`) : le coût vient du seul calcul du
  prédicat.

**Cause.** La règle de RO-2 ne s'applique qu'à un compte `partial`, mais il faut **savoir** s'il l'est : `reachFor`
(`access/service.ts` l. 2330 → `projectReach`, `reach.ts` l. 54-83) parcourt les permissions détenues et les règles de
lecture du catalogue. Point 2 place ce calcul dans `authorizeServiceWrite`, que l'analyse d'un connecteur appelle **une
fois par ligne** (ici 5 000). Le §2.6 « Charge » ne parle que de l'évaluation de la désignation (« une lecture de
l'élément, une méthode de projet »), jamais du prédicat lui-même.

**Correction** [P].
- Mémoriser le prédicat par (compte, projet) pour la durée de l'appel, comme `listedMemo` (l. 762) le fait déjà pour la
  liste des projets, et l'écrire au §2.6 ;
- ajouter une mesure à l'essai de RO-2 (ou rejouer R5n7) comme garde de charge, puisque la borne existe déjà ;
- `connectors-references-uniques.test.ts` entre dans la liste des essais que RO-2 touche (zone CF).

### Majeur 4 — L'exception unique rend l'élément entier à un compte qui ne le lit pas : fuite non relevée, affirmation inexacte

**La fiche** : « en première version, une personne désignée qui ne lit pas l'action n'en reçoit rien de plus (ni lecture,
ni « Mon travail ») » (§1.2, l. 163-164) ; §1.8 (E1) ne cite que Wil, un compte **non partiel** qui écrit les actions
sans les lire.

**Sonde** `zz-rev17t2-sondes.test.ts`, cas « Exception unique » [V, `sondes-t2.out`, `ro2s-sondes.log`] :
- Rémi lit le seul type `reunion` et **écrit** le type `action` (rôles plausibles : il tient les réunions et travaille
  ses actions) → portée `partial` ;
- il est désigné (`responsable: 'Rémi'`) sur une action dont la description contient « SECRET-DESIGNE » ;
- `items.get` de cette action : **`FORBIDDEN`** ;
- `items.update` : **accepté** (la garde de RO-2 le classe `designated` : trace `designated items.update Rémi`), et la
  réponse rend **l'élément entier**, description comprise (`responseHasSecret: true`).

**Conséquence.** La seule écriture que la première version garde est aussi un canal de lecture de ce que le compte ne lit
pas (M1 : « Aucune lecture ne rend au compte une donnée qu'il ne lit pas »). Ce n'est pas RO-2 qui l'ouvre — c'est l'état
d'aujourd'hui (famille E1) — mais c'est RO-2 qui **choisit de le garder**, et la phrase du §1.2 dit le contraire. Le
propriétaire a décidé l'exception (Q-DES-W, UC08-SIMPLIFIER) sans que la réponse de l'écriture lui soit décrite.

**Correction** [P] : corriger la phrase du §1.2 (elle ne vaut que pour les trois modes de D-UC08-ACC) ; écrire la limite
au §2.8 et dans la cellule des guides (une personne désignée qui ne lit pas l'action, mais dont les rôles l'autorisent,
en reçoit le contenu par la réponse de la modification) ; ajouter le cas à l'essai de RO-2 (aujourd'hui Carla « lit et
écrit les objets de Q », donc la fuite n'y apparaît pas) ; rattacher explicitement ce cas à E1 (C-11).

---

## 3. Défauts mineurs

**m1 — RO-1s et RO-2 ne s'accordent pas sur `designatedIn` : la classe de refus `designated` est inatteignable.**
- RO-1s règle 3 : « refus `designated` si `designatedIn === targetProjectId`, sinon `read_only` » (l. 524), et son essai
  vérifie `items.delete`, `items.restore`, `items.create`, `proposals.create`, `links.create`,
  `documents.importVersion` → **refus `designated`** « avec `designatedIn` = projet de la cible » (l. 535-536).
- Mais RO-2 ne calcule `designatedIn` **que pour `DESIGNATED_WRITES`** (l. 608). À l'exécution, `designatedIn` est donc
  toujours `null` pour ces six méthodes : le refus est `read_only`, jamais `designated`.
- Résultat : le message le plus utile (« … peut en modifier les champs et en changer l'état ; toute autre écriture lui est
  refusée. ») n'est jamais montré, et six cas de l'essai décrivent un état que l'appelant ne produit pas.
- [P] soit calculer `designatedIn` dès que `target.objectId` existe, soit retirer la classe `designated` et ses cas.

**m2 — Une garde de la cellule des guides devient fausse pour le compte dont elle parle (R1).**
- La cellule garde « « Préparer le compte rendu » reste ouvert à tout rédacteur de la réunion, qui peut relire le titre et
  les faits clés actuels d'éléments qu'il ne lit pas » [D R1, D-UC08-7 (2)], et le §4.1 traduit R1 par « préparation
  inchangée ».
- Or « Préparer le compte rendu » est `meetings.generateMinutes` (**écriture**, `catalog.ts` l. 261), que RO-2 refuse au
  compte partiel (§1.3.1 ; essai Rémi). R1 vise justement le rédacteur « qui ne lit pas tous les éléments repris ».
- Vérifié [V : `guides-check.mjs`] : après le texte de RO-2, la clause R1 est toujours dans la cellule des deux guides.
- [P] dire dans la cellule et au §4.1 que R1 reste vraie pour un rédacteur **non partiel**, et que pour un rédacteur
  partiel la préparation est reportée avec Q-RO.

**m3 — La recommandation d'usage annoncée n'est écrite par aucune tranche.**
- §2.8 : « un rédacteur qui doit tenir une réunion reçoit une lecture de tout le projet […] [P : recommandation d'usage à
  écrire au guide] ».
- Le texte exact que RO-2 écrit (point 4, vérifié par la sonde) ne la contient pas, et aucune autre tranche ne touche les
  guides avant FIP-b. [P] l'ajouter au texte de RO-2 ou retirer l'annonce.

**m4 — Fenêtre entre RJ et RO-2 : une écriture reportée est livrée, et le guide la dit refusée.**
- RJ (n° 2) peut être intégrée avant RO-2 (n° 4) : §3.3. Après RJ, la cible de `meetings.rejectProposal` est typée, donc
  la décision ordinaire **accepte** le rejet d'un compte partiel qui écrit les réunions (Rémi) — une écriture que
  UC08-SIMPLIFIER reporte. La fiche le sait (essai de RO-2 : « garde si RJ n'est pas intégrée, rouge sinon ») mais ne
  l'écrit pas comme limite, et la cellule des guides, jusqu'à RO-2, continue de dire « ce rejet, décidé par Q-RO : conçu,
  non disponible » (`guide-limites-uc08.test.ts` l. 61).
- [P] limite écrite au §2.5/§2.8, ou RJ après RO-2 (le §3.1 le permet : « RJ si intégrée après RO-2 » pour les guides).

**m5 — P-8 à nouveau périmé à la tête relue.** Après `git fetch --all --prune` [V] :

| Branche | Fiche (§1.6) | Réel |
|---|---|---|
| `claude/chantier-sd-documents` | « **absente du dépôt** » | `b3a33b62`, 4 commits (fiche v17.1, **T12b construite**) |
| `claude/chantier-ap-assistants` | `25da0a15`, « aucun fichier » | `370eefdc`, 11 commits, dont `80250b0c` **`ap-T17` construite** : `src/core/access/catalog.ts` et `tests/unit/access.test.ts` |

`ap-T17` est la **tête de la file de `catalog.ts`** devant RJ : la ligne « aucun fichier » pour AP est fausse et le moment
A de RJ devra la relire. (La fiche dit son P-8 fait « à `e56869dc` » : l'écart est postérieur, mais il touche la tranche
n° 2.) Les branches anciennes restent sans commit postérieur au 2026-10-13 [V].

**m6 — RJ : « aucun essai existant ne change » n'est pas revérifié à la tête.** Le [V] renvoie à la relecture du tour 1
(`8adfbe26`), avant E2, `ap-T0` et T8-b. Deux dépendances nouvelles existent : `acces-lecture-seule-regle.test.ts`
(intégré) assert `MEETING_MODULE_METHODS` = « les `meetings.*` de `MEETING_WRITES` de règle `entity` ou `moduleEntity` »
(l. 377-383) — vrai avant comme après RJ [V : lecture] — et `tests/unit/access.test.ts` a grossi de 145 lignes avec
`ap-T17`. [P] rejouer la ligne de RJ sur la suite au moment A (1 commande), puisque les essais sont lançables.

**m7 — Une garde de RO-2 sans mutation.** « Rémi … `meetings.rejectProposal` : refusé (garde si RJ n'est pas intégrée,
rouge sinon) » (l. 679-680) : dans l'état « RJ non intégrée », le refus vient de la décision ordinaire (`decision.ts`
l. 58-59) et l'essai passerait même si RO-2 ne faisait rien. Aucune mutation n'est nommée. [P] nommer la mutation
(prédicat vidé) ou porter le cas par un compte dont le refus ne peut venir que de RO-2.

**m8 — Les détails du refus sont décrits comme s'ils remplaçaient ceux de `check()`.** RO-2 écrit « `details:
{ capability: method, readOnly: true }` » (l. 611) ; `check()` pose aujourd'hui `capability`, `label`, `account`,
`projectId` et, le cas échéant, `objectId` (l. 830-836), avec le masquage du projet. [P] écrire « les détails habituels
de `check()`, plus `readOnly: true` », faute de quoi un refus de lecture seule perdrait le nom masqué et le libellé.

**m9 — Exactitude.**
- `access/service.ts` fait **3 263** lignes, non 3 264 (l. 227).
- `designatedOn` commence l. **44** (l. 237 et §1.2 l. 147 disent « l. 43-58 ») ; `designationFieldsOf` l. 21 ✓.
- La fiche annonce « tête réelle `e56869dc` » alors que la tête de la branche est `094e1efa` (son propre commit) : à
  relire une fois commitée, comme le tour 1 l'avait déjà relevé.
- §1.5 : « 5 521 essais dans 506 fichiers » ✓ [V : ma propre exécution donne 5 521].

---

## 4. UC08-SIMPLIFIER : application fidèle (point 2 de la consigne)

**Ce qui est fidèle** [V].
- **Exception unique**, traduite plus étroitement que la décision, jamais plus largement : `items.update` et
  `items.transition` (`catalog.ts` l. 185, 187), sur **l'élément enregistré visé**, **du projet de la cible**, dont le
  type porte le trait `action` et où le nom figure dans un champ `person` (`designatedOn`, `designation.ts` l. 44-59) ;
  « selon ses rôles » rattaché à Q-DES-W, qui emploie ces mots.
- **Rien d'autre n'est ouvert** : vérifié en exécutant `buildRules(API_MODULE_PARAMS)`
  (`zz-rev17t2-ro1s.test.ts`, sortie `ro1s.out`) — 365 règles, **0** sans précision, **89** écritures ou administrations
  précisées de cible autre que l'espace ; avec le modèle de RO-1s : **2 « partielles »**
  (`['items.transition','items.update']`, exactement la décision), **87 « refusées »**, **0 incohérence** entre règle et
  aperçu, **0** combinaison `not_write`, **0** règle hors prédicat avec un aperçu non nul. Les chiffres de la fiche
  (§1.5) sont confirmés, cette fois par exécution et non par lecture statique.
- **Mutations de RO-1s capables d'échouer** [V, `ro1s.out`] : « égalité de projet retirée » → `designatedIn` d'un autre
  projet **passe** (`{"pass":"designated"}`) au lieu d'être refusé → le cas B1 échoue ; « `items.delete` ajoutée à
  `DESIGNATED_WRITES` » → `items.delete` passe → le cas échoue.
- **Reports** : les décisions reportées sont exactement celles que UC08-SIMPLIFIER nomme, et son propre texte couvre
  Q-RO-IA, Q-RO-SH, Q-DES-DOC, UC08-RELIRE-DOC et le mode `read_write` de Q-DES-W ; UC08-TRANSCRIRE est reportée avec
  Q-RO, dont sa propre réponse la fait dépendre ; UC08-RJ-TOUS est construite pour les comptes non partiels et reportée
  pour les comptes partiels (part de Q-RO).
- **Rien de reporté ne subsiste dans une tranche de la première version** [V, lecture de chaque tranche] : T1b n'ouvre
  que « les champs et l'état d'une action où le compte est désigné » (plus de documents liés) ; T2a ne donne plus de
  droits de document ; §2.2 ne contient plus `access.myDesignatedItems` ; §2.4 ne contient plus `partial-write.ts` pour
  RO-2, ni `recordings/**`, ni `meetings.setDesignatedAccess` ; §3.4 retire C10b et les gardes de rejet des comptes
  partiels.
- **Fuites toujours couvertes** : FRR (M1-d), FIP-a et FIP-b (M1-g, Q-DOC), E2-b (M3), T1a/T1c (vue partielle),
  T1g-n/T1g-e (M7), FHL et T1e intégrées. Aucune tranche qui fermait une fuite n'a été reportée.
- **UC08-RO-IMPORT** : `imports.execute` (`catalog.ts` l. 344), `connectors.run` (l. 395), `connectors.apply` (l. 386)
  refusés ; comme la règle est « refus par défaut » et non une liste fermée, les autres écritures d'import et de
  connecteur (`imports.recordDocuments`, `connectors.*`) sont refusées aussi — la table du §1.3.1 ne peut donc rien
  ouvrir par omission.
- **Cibles d'espace** : `providers.ask` et `askPreview` de l'assistant Administration n'ont **pas** de `projectId`
  (`contracts/api/providers.ts` l. 109-114), donc la cible est l'espace (`targets.ts` l. 142) : Q-AP-ADM est bien tenue
  sans règle particulière.

**Ce qui ne l'est pas** : majeur 1 (UC08-REGEN), majeur 4 (l'exception rend l'élément entier), m1, m2, m4.

**À signaler, écrit mais lourd de conséquence** : « cible d'espace hors du prédicat par construction » laisse ouvertes
**82** écritures ou administrations précisées de cible « espace » (`ro1s.out`), dont `extensions.run`, `projects.create`,
`methods.publish`, `backup.restore`. Leurs effets dans un projet ne sont arrêtés que par le point 2 de RO-2
(`authorizeServiceWrite`) — ce qui rend les majeurs 2 et 3 d'autant plus importants : c'est le seul verrou des écritures
de service d'un compte partiel.

---

## 5. Ordre des 12 tranches et table du registre (point 3)

**Conforme** [V, registre à `094e1efa`] :
- `catalog.ts` (l. 552) : `ap-T17` → `sd-T1c` → `uc08-RJ` → ~~`uc08-ACC-1b`~~ → tranches d'AP ; la fiche reprend cette
  file et fait partir RJ « quand `sd-T1c` est intégrée » ✓ ;
- `access/service.ts` (l. 554) : `uc08-FRR` → `uc08-FIP-a` → `uc08-RO-2` → ~~`uc08-ACC-3`~~ ✓ ;
- `docs/guide/**` (l. 559) : `uc08-RO-2` → `uc08-FIP-b` → ~~`uc08-ACC-4`~~, remplacée par T2b ✓ ;
- `providers/service.ts` (l. 553) : `uc08-E2-b` → `ap-T0p` → … ✓ ;
- C-21 demande d'inscrire T1a, T1c, T1g-n, T2a, T2b et, au besoin, RJ, et de corriger les l. 534 et 578 ✓ — les deux
  lignes périmées existent bien à ces numéros [V].
- Les douze tranches et leurs attentes sont cohérentes entre le §3.3, le §3.2 et le §6 ; la somme des estimations fait
  bien **40 à 63 h** [V : addition].

**Réserves** : m4 (fenêtre RJ/RO-2) ; m5 (`ap-T17`, tête de la file de `catalog.ts`, construite et non intégrée, alors
que la fiche écrit « aucun fichier » pour AP) ; majeurs 2 et 3 ajoutent deux fichiers d'essais à la zone de RO-2
(`acces-resume-projet-partiel.test.ts`, `connectors-references-uniques.test.ts`), dont un hors zone UC08.

---

## 6. Essais capables d'échouer (point 4)

- **RO-1s** : oui [V] — modèle exécuté contre `buildRules`, les deux mutations nommées font échouer leur cas ; la
  cohérence à énoncé unique est vérifiée sur les 89 capacités du prédicat. Réserve : m1 (six cas dans un état que RO-2 ne
  produit pas).
- **RO-2** : capables d'échouer pour l'essentiel (Carla, B1 avec trois mutations, Tia, Rexia, UC08-RO-IMPORT,
  UC08-REGEN, `providers.test`, aperçu, rejeu reçu). Réserves : m7 (une garde sans mutation) ; aucun cas ne couvre la
  fuite du majeur 4 ; aucune garde de charge alors que la borne R5n7 existe (majeur 3) ; la liste des essais existants
  touchés est incomplète (majeur 2).
- **RJ** : capables d'échouer (mutations « `acceptProposal` typée aussi », « résolution par l'historique cassée ») et
  l'essai n'emploie plus que des comptes non partiels, la garde d'acceptation étant portée par Basile — la réponse au
  M2 du tour 1 est bonne. Réserve : m6 (la ligne de RJ n'a pas été rejouée à cette tête).
- **Guides** : les cas négatifs attrapent les deux mutations essayées [V].

---

## 7. Références vérifiées à la tête `094e1efa` (point 5)

Toutes exactes sauf m9 :
- `access/service.ts` : l. 97, 103, 118, 433, 467, 587, 598-631, 680, **699-709** (`accountWritesInProject`, `sd-T3a`),
  715, 733, 741-837 (756, 762, 772-782, 789-799, 803-822, **823**, 828, 830), 914, 984, 1227, 1792, 1803, 1812, 1817,
  2121, 2145, 2207, 2236, 2272, 2283, 2324, 2330, 3197, et l. 696-697 (règle écrite par `sd-T3a`).
- `partial-write.ts` (256 lignes) : listes l. 29-112, `PartialWriteCall` l. 133, textes l. 156-171, `partialWriteRule`
  l. 190, `partialWriteRefused` l. 214, `resolvesToMeeting` l. 224, `partialWritePreview` l. 244 ; essai 394 lignes ;
  **aucun import dans `src/`** [V : `grep`].
- `designation.ts` : `designationFieldsOf` l. 21, `designatedOn` l. 44 (fiche : 43).
- `catalog.ts` : l. 5-7, 79, 81, 184-189, 191-192, 196-203, 259-260, 261 (`generateMinutes`), 297-316, 344, 386, 395,
  421-426, 654.
- `targets.ts` : l. 134-216 (138-142, 155-157), 222-233, 240-249 ; `decision.ts` l. 58-59 ; `reach.ts` l. 54-83.
- `meetings/service.ts` : l. 241, 1085, 1088, 1108, 1129 ; `meetings/access.ts` l. 16-41 ; `meetings/guests.ts` l. 25-43.
- `core/proposals.ts` : l. 328-330, **356** (`assertCitableSource`), 518-520, 550 ; `core/handlers.ts` : l. 40, 114-122,
  **135** (`assertLinkKindCreatable`), **156** (`assertProducedByRemovable`).
- `providers/service.ts` (après `ap-T0`) : `prepare` l. 771, `preview` l. 814, `run` l. 818, `recordingGuard.defer`
  l. 927 ; `documents/service.ts` (après `sd-T2c`) : `dataContext` l. 1400, `docContext` l. 1422, `generate` l. 1682,
  appel l. 1737 ; `authority.ts` l. 1843, 2032 ; `sync/service.ts` l. 814-822 ; `entities.ts` l. 487.
- Guides : cellule UC-08 d'`etats.md` l. 16 et de `03-methodes-studio.md` l. 9 ; `guide-limites-uc08.test.ts` cas
  l. 46-51, 55-58, 59-66, 67-75, 76-81 ✓ — et les **6 cas** que RO-2 réécrit (3 par guide) sont exactement ceux-là
  (46, 59, 67) [V].
- Registre : l. 88, 89, 191, 254, 261, 307, 534, 539-541, 543-559, 574, 578.
- `DECISIONS.md` : l. 91-146, 148-176, 179-185, 202-213 ; Q-AP-ADM l. 216 sur la branche AP ; SEC-1/SEC-3 sur la branche
  SEC.
- **Décisions citées mot pour mot** : UC08-REGEN, UC08-RO-IMPORT et UC08-SIMPLIFIER sont recopiées fidèlement (y compris
  la réponse brute du propriétaire sur la régénération et la mention « Revu aussitôt par UC08-SIMPLIFIER ») ; les
  citations du tour 1 restent exactes.

---

## 8. Non vérifié

- E2-b et FRR : seule la description de la fiche a été relue (consigne) ; le commit `8c915873` n'a été lu que pour m8.
- Aucun e2e (`npm run test:e2e`), aucun `npm run verify`.
- RO-2 n'existe pas : ma sonde en est une borne basse (prédicat + exception, dans `check()` **et**
  `authorizeServiceWrite`) ; le texte des refus, l'aperçu et les guides ne sont pas exécutés dans l'application.
- Le texte de RO-2 pour les guides n'a été essayé que par la sonde de l'auteur (que j'ai rejouée), pas par
  `guide-limites-uc08.test.ts` réécrit.
- `tests/unit/import-bornes-enregistrement.test.ts` et `imports-planning-bornes` : échecs de charge, avec et sans sonde,
  comme la fiche le dit.

## 9. Nettoyage

Arbre `/dev/shm/rev17t2/tree` retiré (`git worktree remove --force`), `/dev/shm/rev17t2` supprimé ; le dépôt est
inchangé (`git status` propre, tête `094e1efa`).
