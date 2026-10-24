# cf-CF1a — fiche `connecteurs-familles` corrigée (reprise 2 de la finition 3, 2026-10-23) : compte rendu

Arbre : `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/wt-cf1a`, branche locale
`cf1a-build`. Au départ : tête `913bed62`, `git status` vide. **Commit : `abae1a3a`** « cf-CF1a : fiche corrigée (CF-V, REV-*,
restes) », fiche seule (+992 / −218 lignes). Après lui, `git status` est vide. Rien n'est poussé. `/home/user/project-os-desktop` :
`git status` vide ; `node_modules` du dépôt principal intact (293 entrées, `.vite-temp` daté 2026-10-23 14:52:42 comme avant, aucun
fichier nouveau sous `.vite`). Le `.patch` du défaut injecté n'est pas appliqué (`grep -c "cfg.spreadsheet.idColumn === ''"` sur
`service.ts` : 0).

Dans la suite, `…/cf1a/` désigne `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/`.
Marques : [V] vérifié par commande ou lecture ; [P] proposé ou déduit ; [O] ouvert.

**UC couvert** : UC-39, tranche cf-CF1a (conception et livraison) et CF-V (partie code, plan d'essais). Aucun code du dépôt n'est changé ;
le statut d'UC-39 ne change pas.

**Fichier modifié** : `docs/conception/propositions-2026-10-17/connecteurs-familles.md` (seul).

**Fichiers écrits hors dépôt** (bloc-notes) :
- ce compte rendu ; `…/cf1a/questions-proprietaire.md` (« aucune ») ;
- `…/cf1a/fiche-reprise-2/` : prototype (`prototype/catalog.ts`, `catalog.ts.tete`, `catalog.diff`, `connectors-verification.test.ts`),
  sorties des défauts (`defauts/D1.json` à `D23.json`, `D*-typecheck.txt`, `resultats.jsonl`, `defauts-journal.txt`), sorties saines
  (`sain-typecheck.txt`, `sain-boundaries.txt`, `sain-rejoues.txt`, `sain-apres-defauts.txt`, `tete-avec-essai.txt`), contrôle des
  chevauchements (`overlaps-apres.txt`, `overlaps-final.txt`), contrôle des citations (`verif-citations.txt`), copie de la fiche avant
  (`fiche-avant.md`) et scripts (`scripts/`) ;
- dépôt nu de la P-8 `…/cf1a/p8-reprise` : têtes avancées ajoutées (`coord2`, `sec2`, `stu2`, `sav2`, `pil2`).

## 1. Ce qui a été fait, défaut par défaut (relecture de la finition 3)

### Défaut 1 (motif du refus) : CF-V, partie code — fait [V, sonde]
- **Plan d'essais refait** (§3.3) : 21 essais. V-1 (catalogue de la version : aucune entrée ne porte l'attribut, paires `[id, libellé]`
  des 13 entrées, `OFFICE_FILE_ENTRIES`) ; V-2 (libellé qualifié exact) ; V-3 en onze sous-cas, un par contrôle (a sans `run`, b `run`
  non numérique, c date mal formée, d date invalide, e tête non hexadécimale, f tête trop courte, g aucun e2e, h e2e de mauvaise forme,
  i plateforme autre, j recette incomplète hors fichier Office, k entrée sans identifiant) ; V-4 en cinq (a sans recette, b avec
  recette, c base croisée, d auteur vide, e date de recette invalide) ; V-5 en trois (a entrée conçue, b `connectorActivatable` sur
  `carddav` réel chargé par `vi.resetModules()` + `vi.doMock`, avec témoin, c « compte réel » absent du catalogue **et** de toutes les
  entrées d'essai).
- **Forme précisée** : type `ConnectorLabelInput` ; `verificationComplete` exige aussi un identifiant non vide, et une recette humaine
  complète dès qu'elle est présente.
- **Défauts nommés D1 à D23**, au moins un par cas et par sous-cas, un par contrôle de `verificationComplete` (`run`, date, `head`, `e2e`,
  `platform`, `basis`, recette humaine, fichier Office, état, présence, identifiant), plus le libellé (D3, D6, D8, D20), l'activation
  (D21) et le catalogue de la version (D7). Tableau des cas rouges constatés au §3.3.
- **Sonde** : copie `git archive` de `913bed62` sous `…/cf1a/sonde-cfv` (je n'ai pas fait de `git worktree add`, qui aurait écrit
  dans `/home/user/project-os-desktop/.git/worktrees/`) ; `node_modules` en dossier de 295 liens vers le dépôt principal, sans `.vite`
  ni `.vite-temp` (Vitest a créé les siens dans la copie) ; `TMPDIR=…/cf1a/tmp` ; prototype copié dans la copie seulement. Pour chaque
  défaut : `npm run typecheck`, puis l'essai nouveau et `connectors-policy.test.ts` (rapport JSON), puis rétablissement contrôlé octet pour
  octet. **Copie retirée ensuite.**
- **Résultats** : **23 défauts, 23 rouges sur les cas prévus**. Contrôle de types à 0 pour chacun, sauf D23 (11 erreurs « 'v' is possibly
  'undefined' », rouge voulu ; V-1 et V-5 (c) rouges aussi). Prototype sain : 21 sur 21, et 34 sur 34 avec `connectors-policy`, avant et
  après les défauts. `typecheck` et `lint:boundaries` à 0. Neuf fichiers rejoués (essai nouveau, `connectors-policy`, `-contract`,
  `providers-textes`, `connectors-webdav`, `-caldav`, `-mail`, `unit-web/connectors-source-form`, `connectors-descriptor-source`) :
  142 sur 142. Essai nouveau sur le catalogue de la tête : 15 rouges, 6 verts, faute de `verificationComplete` ; ce rouge ne compte pas.
- **Prédiction corrigée** : D3 → V-2, V-4 (b) et V-5 (c), constaté. L'assertion `connectorActivatable` ne peut plus rester verte quel
  que soit le code : D21 la rend rouge.
- §3.5 point 4, en-tête et §0 corrigés. **CF-V (partie code) est rendue prête** ; les défauts restent à rejouer par la tranche sur son
  code (« Terminé », §3.3).

### Défaut 2 : « met à jour ce qu'il voit » — fait
- La formule devient « met à jour ce que sa grille lui permet de modifier, et qu'il voit (REV-DR-8, REV-DR-9, REV-DR-10) ». Passages
  corrigés : §0, §1.1 (lignes REV-DR-8, REV-DR-9, UC08-RO-IMPORT), §2.16, §2.24, §3.1 (CF-G), §4.
- Citation exacte de la préparation : « Pour Carla, si Marc l'ouvre, elle ne met à jour que ses actions, sans rien créer. »
- G-1 porte sur des objets modifiables, avec le sous-cas « vu mais non modifiable → mise à jour refusée » et son défaut.
- **REV-DR-10 citée au §1.1** : cellules recopiées par script depuis `REVUE_2026-10-20.md` et `DECISIONS.md`.
- La phrase « les autres décisions ne touchent pas cette fiche » est remplacée par la liste de celles que la fiche emploie.

### Défaut 3 : REV-IA-1 — fait
- Au §2.11, point 16, ce que dit chaque source est séparé :
  - [D] : « laissé le choix » ;
  - [C] : la lecture de la coordination, **encore à confirmer par le propriétaire** (`PLAN_REPRISE_2026-10-20.md`, §(e), point 2) ;
  - [P] : le secret est **saisi par l'administrateur**, selon l'exemple acté de REV-IA-5 (b) ;
  - [O] : la saisie « par la personne si Marc la lui confie », tirée du texte de l'option 1, n'est pas retenue.
- CF-RC dépend de cette confirmation. C'est écrit au §0, §1.1, §3.1, §3.3, §3.5, §4, §5 (point 55) et §7. La coordination tient la
  confirmation ; ce n'est pas une question de la session CF.
- Aucune trace de la confirmation n'existe ni à `913bed62`, ni sur la coordination à `70102898` (`git grep`).
- La divergence avec la fiche SD (`sd` à `b258c5e7`, l. 4696-4697 : secret du connecteur de coédition au point) est inscrite au
  point 55, au §2.11 et au §2.24, comme point de coordination.

### Défaut 4 : messagerie — fait
- « Régler les connexions » est limitée au réglage des comptes : `mailCreate`, `mailArchive`, `mailSetSecret`, `mailTest`.
- Le rattachement des lectures et des gestes d'usage est en [O] au point 54. Leur nature d'aujourd'hui reste inchangée d'ici le contrat.
- Constat de la P-8 de contenu [V, lecture] : la fiche UC08 v18 (`uc08` à `1dd06a78`, non intégrée, « à relire ») range autrement :
  - tout `mail*` ;
  - `create` et `update` de toute connexion, sous sa ligne « Connexions et réglages » ;
  - `testRemote`, sous « Importer et connecteurs ».
- Ces divergences sont écrites au point 54. Le contrat de la grille les tranche ; je ne modifie pas la fiche UC08.

### Défaut 5 : restes contradictoires — faits
- §2.14 : colonne « Responsable » relue au registre à `1e6f63f7`, ligne par ligne. Les fichiers de la zone CF passent à CF ;
  `status.ts` et `secret-binding.ts` à AP ; `sync/**` à SD.
- §3.5 : les cinq files de la table d'ordre de passage qui touchent la fiche sont citées (l. 574, 577, 578, 579, 580). Aucune ne
  touche CF1a ni CF-V.
- §3.4 :
  - les files du registre sont reprises : `connectors-portees` et `connectors-station` avec `ap-T6`, `ap-T15`, `ap-T14` ;
    `assert-writable-inventory` ; `recovery-fields` ;
  - CF-RC est ajoutée aux lignes `contracts/api/connectors.ts`, `connectors/index.ts` et `migrations.ts` ;
  - `connectors-lecteur-partiel` est adapté par CF-G.
- §0 : minimum des six familles 10,9 à 16,4 ; minimum de sortie 33,2 à 51,9, reste 29,8 à 46,8 (sans CF-RC : 32,2 à 50,1).
- §2.18 : chaque numéro de ligne porte sa tête :
  - messages l. 79-119 ;
  - `expectRefusedEverywhere` l. 148 ;
  - règles 1 et 4 l. 77-80 et 101-104 ;
  - `TREATED_REMOTE_KINDS` l. 35, à `1e6f63f7` ;
  - règle 5 et entrée de catalogue l. 106-113.
- §6 : le risque « Double attribution » est marqué fermé.

### Défaut 6 : M3 — fait
- L'en-tête, le §0, l'entrée « Livraisons à intégrer », les limites et le §8.12 disent « M3 fait pour la fiche ».
- À la relecture, `defauts-injectes.md` et `reprise-3.md` manquaient : l'agent de la reprise 3 avait été interrompu.
- `913bed62`, postérieur à la relecture, met le premier à jour et reconstitue le second. La fiche dit les deux états.

### Défaut 7 : responsables proposés — fait (demandes à la coordination)
Les propositions sont aux §2.16, §3.3 (CF-G, CF-RC), §5 (point 54) et §6.
- **Fonction « domaine vu en entier »** : un seul responsable proposé (CTRL-5), **UC08**, avec SEC en variante.
  - La fonction se calcule sur les lignes de la grille (`domains.ts` de la fiche UC08 v18).
  - Elle est voisine du prédicat « lit chaque élément » (C-32 de cette fiche).
  - `partial-write.ts` est déjà à UC08.
  - La fiche UC08 v18 range l'application de la règle chez SEC et CF ; c'est compatible : chacun l'appelle sans la récrire.
- **Lignes proposées au §6, au format du registre** : `UC08.domaine-vu-en-entier` (UC08), `UC39.droits-grille` (CF-G, CF) et
  `UC39.reglages-equipe` (CF-RC, CF).
- **Mécanisme commun de réglage d'équipe** : signalé comme fonction sans responsable, à désigner (proposition [P] : COORD).
- **Je n'écris pas le registre.**

### Informations I1 à I4
- I1 : la ponctuation de mise en page est dite au §1.1.
- I2 : `c08a1ac9` ajoute la ligne au registre et `e6403753` lève la retenue. Corrigé dans l'en-tête, au §0 et au §3.5.
- I3 : les lectures ouvertes aujourd'hui sont écrites au §2.16 (`presets.ts:10`, l. 31, 44, 59) et au point 54.
- I4 : la manière d'intégrer est écrite dans « Livraisons à intégrer ».

### Demandes de la consigne, en plus
- **Précondition REV-DR-11 de CF1b**, écrite dans le détail de CF1b (§3.3), d'après la relecture 4 (§6, point 1) :
  - avec une entrée injectée, un compte qui ne voit pas tout le projet crée 3 objets par une source ;
  - le tableur local en crée 2 ;
  - condition d'intégration : CF-G intégrée, G-1 et G-2 verts.
  Risque ajouté au §6.
- **« Livraisons à intégrer », entrée `cf-CF1a`** :
  - commits de finition (`b25248e4`, `913bed62`, et le commit de cette reprise par son titre) ;
  - vérifications des finitions (3 fois 589 sur 589 ; N3 et les deux défauts du pic rouges) ;
  - manière d'intégrer : les 31 fichiers à l'état de `cf1a-build` (+3 062 / −94 depuis `4cd5738a`) et la fiche, sans `pause-2026-10-20/` ;
  - ce qui reste : e2e et suite complète.
- **§8.13** ajouté (réponses). **Annexe finale** : la relecture, texte reçu, identique octet pour octet à `…/cf1a/relecture-fiche.md`
  (même empreinte sha256 `c37ad9fe…`).
- **P-8 rafraîchie** (§3.5, « Vérifié en reprise 2 ») :
  - `sec`, `stu`, `sav` et `pil` ont avancé ; aucune branche ne touche la zone CF ni les fichiers de CF1a ou de CF-V ; seule `sd`
    touche `src/core/access/catalog.ts` ;
  - la coordination est à `70102898`, non fusionnée : documents seulement, et son registre dit « avec CF : aucun » ;
  - les numéros du registre cités sont ceux de `1e6f63f7`.

## 2. Vérifications exécutées

| Commande ou parcours | Résultat | Sortie |
|---|---|---|
| `git status` (départ, puis après le commit), `wt-cf1a` et dépôt principal | vide, vide | — |
| Sonde : `npm run typecheck` (prototype sain) | code 0 | `fiche-reprise-2/sain-typecheck.txt` |
| Sonde : `npm run lint:boundaries` | « Frontières d'architecture : conformes. », code 0 | `sain-boundaries.txt` |
| Sonde : 9 fichiers Vitest (essai nouveau et rejoués), `--maxWorkers=3` | 142 sur 142, code 0 | `sain-rejoues.txt` |
| Sonde : 23 défauts (`scripts/defauts_cfv.py`) | 23 rouges sur les cas prévus ; `tsc` 0 sauf D23 ; rétablis octet pour octet | `defauts/`, `defauts-journal.txt` |
| Sonde : sain après les défauts | 34 sur 34 | `sain-apres-defauts.txt` |
| Sonde : essai nouveau sur le catalogue de la tête | 15 rouges, 6 verts (« verificationComplete is not a function ») | `tete-avec-essai.txt` |
| `node scripts/controle/check-overlaps.mjs --statique` (= `npm run lint:overlaps`), fiche finale | code 0, « aucun chevauchement trouvé » ; bloquants 0 et 0 ; à examiner 131 ; informations 9 (comme avant) | `overlaps-apres.txt`, `overlaps-final.txt` |
| Citations ajoutées contre leurs sources (`scripts/verif_citations.py`, blancs normalisés) | 17 sur 17 | `verif-citations.txt` |
| Annexe finale contre `relecture-fiche.md` ; annexes précédentes contre la fiche d'avant | identique ; intactes | — |
| Cellules des tableaux Markdown (hors blocs `~~~~`) | 0 ligne au nombre de cellules différent de son en-tête | — |
| P-8 : `git ls-remote origin`, têtes avancées copiées dans `…/cf1a/p8-reprise`, `git diff --name-only` depuis `976bcdce` ; lecture des fiches `sd` et `uc08` | voir §1 | — |

Non exécutés : e2e (dont `providers.spec.ts` pour CF-V), suite Vitest complète, `npm run verify`. La fiche ne touche pas le code.

## 3. Limites et points ouverts

- [O] La reprise 2 n'est pas relue.
- [P] CF-V est prête sur la foi du prototype. Les 23 défauts restent à rejouer par la tranche sur le code construit, avec l'e2e
  `providers.spec.ts`.
- [O] **CF-RC** attend la confirmation, par le propriétaire, de la lecture de REV-IA-1. La coordination la tient (plan de reprise,
  §(e), point 2).
- [O] **Points de coordination nouveaux** :
  - secret du connecteur de coédition (SD : au point ; CF : coffre de chaque PC) ;
  - rattachement de `create`, `update`, `testRemote` et `mail*` aux lignes de la grille (divergences avec la fiche UC08 v18) ;
  - inscription des trois lignes proposées au §6 ;
  - responsable du mécanisme commun de réglage d'équipe.
- [O] CF1a : e2e et suite complète avant la livraison (session) ; intégration et `npm run verify` (coordination).
- La P-8 de contenu ne couvre que les fiches `sd` et `uc08`, sur les points de cette reprise. La coordination à `70102898` n'est pas
  fusionnée dans `cf1a-build` : la fiche reste écrite au registre de `1e6f63f7`.

## 4. Questions au propriétaire

Aucune (`…/cf1a/questions-proprietaire.md`).
