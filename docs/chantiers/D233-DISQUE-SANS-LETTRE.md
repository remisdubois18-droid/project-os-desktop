# D233-DISQUE-SANS-LETTRE — disque monté sans lettre : refus limité au dossier, levable par la personne

- **UC** : UC-42, UC-26
- **État** : « actif » (lancement immédiat après le versement du moment A, D-233) ; base `integ-g48` `605b8de2` ; sessions sous Sonnet en arbre isolé ; branche `claude/d233-disque-sans-lettre` (1b-α puis 1b-β sur la même branche) ; étape 2 : `claude/d233-disque-sans-lettre-2`, annoncée, non attribuée.
- **Décision confirmée** (texte exact du propriétaire, 2026-11-15, section D-226, point 14, prise en deux temps ; lancement : D-233 par ORCH) :
  - d'abord : « a juste la 14 explique toi car sa peut être bloquant de refuser directement » (l'option (a) est retirée) ;
  - puis : « 14c, fait comme tu recommandes mais en laissant le choix car on peut pas ce permettre que suite a une erreur tout le logiciel est bloqué ».
- **Ce que la réponse et le texte de l'option (c) choisie confirment** :
  - le refus ne vaut que si **les deux signes sont réunis** : le volume du dossier diffère de celui de son dossier parent **et** son chemin réel ne se relève pas ;
  - il ne vise que les **dossiers créés par Project OS** sous la racine, jamais le dossier choisi par la personne ;
  - le texte de (c) dit que le message dit **quoi faire** (« donner une lettre au disque ou déplacer le dossier ») ; le message retenu ne conseille pas la lettre seule (décision 11 d'ORCH ; écart signalé au propriétaire, pour information, point 4 des « Points ouverts au propriétaire ») ;
  - le **choix est laissé à la personne**, sans que tout le logiciel soit bloqué.
- **Lecture d'ORCH** (écrite entre crochets au point 14 de `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`, l. 126 ; à relire par le propriétaire, non reprise comme décision) :
  - le refus ne vise que ce dossier ;
  - la personne peut le lever pour ce dossier.
- **Proposition d'ORCH** (non tranchée, à ratifier ; voir « Points ouverts au propriétaire ») :
  - la levée vaut « sur ce poste » ;
  - le choix est tracé et réversible ;
  - une autorisation illisible ne vaut pas autorisation ;
  - elle n'est jamais posée par défaut ni par une variable d'environnement.
- **Décision voisine** (confirmée) : point 13, « fait toute tes recommandations », option (a) : « un signal à l’écran, sans jamais refuser l’opération reçue » (tranche `D233-RECEPTION-SIGNAL`). Une version reçue non posée est signalée à l'écran, et l'opération reçue n'est jamais refusée : le point fait foi.
- **Statut visé** : UC-42 et UC-26, pour cette règle : « intégré (Linux) », jamais « vérifié ». La levée réelle sous Windows n'est vérifiée qu'à la troisième recette (point 10 a), et seulement si l'essai sur disque virtuel ne se saute pas.
- **Base** : `integ-g48` à `605b8de2` (D-232 intégrée, vérifiée et poussée). Tous les numéros de ligne de cette fiche sont relus sur `605b8de2` (2026-11-16), sauf mention contraire. Pour l'étape 2, la session les relit sur sa base (après `D233-RECEPTION-SIGNAL`, qui modifie `sync/contents.ts`).
- **Sessions** (décision 15 d'ORCH) : étape 1 en deux sessions, **1b-α** (backend) puis **1b-β** (interface), sur la branche `claude/d233-disque-sans-lettre` ; étape 2 sur `claude/d233-disque-sans-lettre-2`. α et β sont intégrées au même moment C : jamais un refus livré sans le choix à l'écran.

## Décisions d'ORCH (moment A, 2026-11-16)

Choix d'ORCH, réversibles. Aucun n'est une décision du propriétaire.

### Premier tour

1. **P-1 tombe.** `D231-PLACE-NFD` est close (D-232 ; registre, ligne `D231-PLACE-NFD`). `src/backend/util/place.ts` (`samePlace` inchangée ; `placeVerdict` et `readPlaceSync` nouvelles) est modifié par cette tranche par un passage (titulaire unique pendant les étapes 1 et 2, ligne `TECH.regle-place` ; précisé par la décision 17). Les `atItsPlace` de `documents/service.ts` et de `projectfile/shared.ts` sont attribués à l'étape 1 pendant sa durée (titulaire unique), puis reviennent à ORCH. `imports/service.ts` n'est pas touché.
2. **`IMPORT_PLACE` (`imports/service.ts`) et `ANON_PLACE` (`documents/package.ts`) ne sont pas alignés** sur la règle à deux signes dans cette tranche. Limite écrite : le retrait des reliquats d'import ne parcourt jamais l'entrée ; la copie anonymisée vit dans un dossier de travail privé.
3. **Rubrique « Disques montés dans un dossier »** : dans « Autres rubriques » du modèle « Complet », comme « Dossier des documents ».
4. **Branches non intégrées.**
   - `origin/claude/d3-ancien-d66-abandonne` est classée **« abandonnée, jamais intégrée »**, à ne jamais intégrer. Résultat vérifié sur l'arbre :
     - elle n'est pas un ancêtre de `605b8de2` ; base commune `f0470f0d` (lancement de D3, 2026-10-29) ;
     - ses quatre commits (`89197c15`, `c5fda5e5`, `03b71c48`, `842962c9`) sont tous absents d'`integ-g48` (`git cherry` : quatre « + ») ;
     - elle touche 27 fichiers, dont `core/handlers.ts`, `access/catalog.ts`, `contracts/api/core.ts` et `journal/action-labels.ts` ;
     - la voie est abandonnée : `docs/chantiers/D3-CARTE-TERMINEE.md` l. 111 (« La branche `claude/d3-carte-terminee` d'avant D-66 […] est **abandonnée** : sauvegardée sous `claude/d3-ancien-d66-abandonne` ») ;
     - la voie adoptée est dans `integ-g48` (`board_done`, migration `boards.0003_board_done`), l'abandonnée n'y est pas (`src/core/domain/item-done.ts` absent, aucun `items.setDone`) ;
     - sa migration `core.0013_item_done` prendrait un numéro déjà pris par `core.0013_project_trash` dans `integ-g48`.
   - `origin/claude/sm-07-studio-lecture-sans-ecriture` (information) : son seul changement de `catalog.ts` depuis sa base commune (`21526c0b`) est `callerChecked` de `workcal.get` et `workcal.setPerson`. Il vient de `0b9ce728` (Demande 24 de CAL-c, D-158), ancêtre de `605b8de2` : il est déjà dans `integ-g48` (`catalog.ts` l. 37, 453 et 466). Son seul commit sans fusion absent d'`integ-g48`, `247f9fa2`, ne touche que sa fiche. Résultat vérifié : la fusion `a212feaa` est absente aussi, mais son second parent `cb4321d6` est déjà dans `integ-g48` ; elle n'apporte rien (`git cherry` : un seul « + »).
5. **Signature de `deviceOf`** : choix laissé à la session, dans `place.ts`, écrit dans sa livraison ; pas de troisième copie. Précisé par la décision 16 : une seule définition du relevé.
6. **Points ouverts au propriétaire 1 (qui peut lever le refus en équipe) et 2 (raison obligatoire)** : la session construit la proposition d'ORCH (droit d'écrire dans l'espace, même droit que « Régler le dossier des documents de ce poste » ; personne seule : toujours ; pas de raison obligatoire). Elle la présente comme « lecture d'ORCH de « fait comme tu recommandes », réversible, à confirmer », jamais comme une décision du propriétaire. Le point 3 (disque avec lettre) reste pour information. Maintenue par ORCH au second tour (choix d'ORCH, à confirmer par le propriétaire). Au dernier tour, la conséquence pour un compte sans le droit d'écrire est écrite (décision 14-b, point 1).
7. **Rang 0 du tableau « Ordre de passage »** : D-232 intégrée et vérifiée (`605b8de2`) — condition remplie. 1a et 1b partent en parallèle sur `integ-g48` `605b8de2`.
8. **Grille des droits** : le chantier en pause « grille des droits » (UC08) n'est pas touché ; `catalog.ts` reçoit trois entrées par un passage étroit annoncé, avant les tranches en pause (précédent D-152).

### Second tour

9. **Source choisie par la personne retirée de la tranche.** L'ancienne section 8 b (méthode `chosenSourceLink`) est retirée. L'option (c) vise les dossiers créés par Project OS. La source choisie reste lue comme aujourd'hui, y compris un dossier créé par Project OS, quand la personne y choisit elle-même un fichier source ; ce même dossier reste refusé pour les gestes de document (choix d'ORCH, réversible ; précisé au dernier tour, 14-i). Pour la source choisie, `atItsPlace` garde son sens actuel (un chemin réel illisible y vaut « à sa place »). Limite écrite, pour information au propriétaire : une jonction vers un disque sans lettre sur le chemin d'une source choisie par la personne, sous la racine, n'est pas refusée. La mutation 13 du premier tour et les essais de l'ancienne section 8 b sont retirés ; un essai de garde reste (la source choisie n'est pas touchée par la règle). Les constats du relecteur sur la racine « dossier de l'espace » et sur la marche de `chosenSourceLink` tombent.
10. **Annonces P-6 dans le journal de chaque titulaire actif** des fichiers de passage (versées par ORCH le 2026-11-16, à la fin de chaque journal) :
    - `src/core/access/catalog.ts` : UC08 (`docs/conception/propositions-2026-10-17/uc08-visibilite.md`), K (`docs/chantiers/K-collaboration.md`), AP (`docs/conception/propositions-2026-10-17/assistants-projet-admin.md`), SEC (`docs/chantiers/SEC-fuites-modules.md`), IDENTITE (`docs/chantiers/CORR-IDENTITE.md`), SAV (`docs/chantiers/SAV-sauvegarde-export.md`), PIL (`docs/chantiers/PIL-pilotage-comptes-rendus.md`), CF (`docs/conception/propositions-2026-10-17/connecteurs-familles.md`) et SD (`docs/conception/propositions-2026-10-17/sync-documents.md`) ;
    - `src/backend/modules/core/handlers.ts` (file `core/**` de la zone UC08) : UC08 et SD ;
    - `src/core/contracts/api/core.ts` et `src/core/journal/action-labels.ts` (COORD) : une ligne dans `docs/coordination/LIVRAISONS.md` ;
    - `src/backend/modules/documents/service.ts` (zone SD) : `sync-documents.md` (annonce commune avec `D233-RECEPTION-SIGNAL`, versée une fois) ;
    - `src/backend/app/settings.ts` (passage étroit sur `update`), `handlers.ts`, `backend-app.ts`, `util/place.ts` et `registry.ts` : bloc de COORD dans `docs/coordination/LIVRAISONS.md` (14-c, 14-k).
    - Liste complète des tranches qui se replacent après elle sur `catalog.ts` (cellule de la table « Fichiers partagés entre sessions », registre l. 1042) : `cf-CF-Tb`, `uc08-RJ`, puis, « à leur tour », `uc08-T1a`, `uc08-T1g-n`, `uc08-T2a` (UC08), `ap-T6` (rang peut-être sans objet : `AP-T6-REPONSES`, close, a déjà touché `catalog.ts`), `ap-T9`, `ap-T15`, `ap-T14` (AP), `sd-T3`, `sd-T3d`, `sd-T11`, `sd-T4`, `sd-T4p` (SD, inscrites à leur moment A), les tranches de CF qui s'y inscrivent, `SAV-2` (rang peut-être sans objet : il n’est pas utilisé par SAV-2, CAT-1 de sa fiche), `sec-SEC-2a-cat` et `pil-PIL-CR-2`. Sur la file `core/**` (registre l. 1053) : les tranches en pause d'UC08 et de SD (`sd-T0n`, `sd-T0j`, `sd-T6r` sur `phases.ts`, aucune marquée « intégrée » au registre) ; `uc08-G1c` (retirée, remplacée par P1a, close) : sans objet. `t5` (T5-COPIER-MODELES) est close : sans objet. Preuves (dernier tour, 14-f) : `uc08-G1c` est remplacée par P1a (registre, ligne `P1a`, « clos » : « Remplace `uc08-G1c` (retirée) ») ; `AP-T6-REPONSES` (« clos », vague 40) a déjà touché `access/catalog.ts` (deux lignes) ; `SAV-sauvegarde-export.md`, CAT-1 : « le rang « `SAV-2` (six clés) » de la file de `catalog.ts` n'est pas utilisé par SAV-2 ».
    - Phrase de la grille des droits, à recopier telle quelle : « Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts reçoit trois entrées par un passage étroit annoncé, avant les tranches en pause (précédent D-152). »
11. **Message de refus** : il ne conseille jamais la lettre seule. Fin de chaque message : « … retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier) », suivie de la phrase « Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste. » (décision 14-b). Ce chemin vaut dans les trois modèles de menu (« Toutes les rubriques » reste toujours en bas, `src/core/ui/templates.ts` l. 18-19 ; chemin corrigé au dernier tour, 14-a : « Plus > » ne valait que dans « Personne seule »). L'écart avec le texte de (c), qui cite la lettre, est signalé au propriétaire pour information (point 4). Essai Windows : cas « disque avec lettre encore monté dans le dossier » : verdict `elsewhere`, `allowMount` refusé.
12. **`settings.json` : passage étroit sur `AppSettingsStore.update`** (`src/backend/app/settings.ts` l. 106-115). Texte de l'annonce (bloc de COORD dans `docs/coordination/LIVRAISONS.md`, dernier tour, 14-c) : « `src/backend/app/settings.ts` : champ `mountPermits` et passage étroit sur `AppSettingsStore.update` : si une étape après le remplacement de la mémoire échoue (dossier ou écriture), la valeur en mémoire est rétablie et l’erreur rendue, pour tous les réglages ; effet voulu sur `rememberRecent` (la liste des espaces récents de la session ne change plus si l’écriture échoue) ». C'est un défaut latent d'aujourd'hui : `this.data` est remplacé l. 109, avant `mkdirSync` l. 110 et l'écriture l. 113. Essai rouge d'abord : écriture refusée, puis `mountPermitted` reste faux, et un autre réglage garde aussi sa valeur. Attribué (1b-α) et annoncé à COORD.
13. **Essais du menu** : `tests/e2e/a1-menu-simple.spec.ts` est attribué (seulement l'entrée « Disques montés dans un dossier » de `SOUS_PLUS`, le compte des lignes et, au dernier tour (14-g), le texte seul du commentaire l. 21) et entre dans la commande e2e. L'attribution de `tests/unit/a1-menu-personne-seule.test.ts` est élargie (nombres l. 46, 50 et 64, commentaires l. 2 et 9, `KNOWN`, « Plus ») : acceptée.
14. **Wording du registre** (ligne `D233-DISQUE-SANS-LETTRE`) : « (… section D-226, point 14, option (c), « en laissant le choix » ; « pour ce dossier » : lecture d'ORCH ; « sur ce poste » : proposition d'ORCH, à ratifier) ».
15. **Découpage de l'étape 1 en deux sessions.**
    - 1b-α (backend) : `place.ts`, `settings.ts`, `mount-port.ts`, `mount-permits.ts`, contrat `api/core.ts`, `core/handlers.ts`, `catalog.ts`, `action-labels.ts`, trace, `projectfile/shared.ts`, `documents/service.ts` ; essais `d233-place-regle`, `d233-autorisations-poste`, `d233-disque-sans-lettre` et Windows ; mutations.
    - 1b-β (interface) : `features/mounts/**`, `registry.ts`, `core/ui/templates.ts`, les deux essais du menu, `a1-menu-simple.spec.ts`, l'essai unit-web et l'e2e. Elle part du commit de α une fois le contrat figé et relu.
    - α et β sont intégrées au même moment C : jamais un refus livré sans le choix à l'écran.
    - Branches : `claude/d233-disque-sans-lettre` (α puis β sur la même branche ; β part du commit de α) ; étape 2 : `claude/d233-disque-sans-lettre-2`.
16. **Précisions (mineurs du relecteur).**
    - CH-12 : deux relevés du volume existent déjà hors de `place.ts`, `IMPORT_PLACE.deviceOf` et le relevé en ligne d'`ANON_PLACE` ; ni recopiés ni modifiés.
    - Une seule définition du relevé du volume, dans `place.ts`, de forme synchrone. Si une forme asynchrone est nécessaire pour `ReservedIo`, elle est définie au même endroit, une seule fois. Les volumes sont comparés en `bigint`.
    - Mutation 12 : sur `listProjectFiles` (état « injoignable ») et l'ouverture de l'espace, pas sur `endNotices`.
    - `copyLink` tire lui-même le libellé (titre lu dans la base, « Un dossier des documents » à défaut), sans toucher ses appelants.
    - Plafond de `tests/unit/access.test.ts` atteint (85) : aucune entrée `always`.
    - Étape 2 : « relevé et verdict de place (étape 2, confirmé à son moment A) » pour `foldersInPlace` et `deepFolderInPlace` ; `FolderMemo` ; `existingAt` pour la cause seulement.
    - `sm-07` : « son seul commit sans fusion absent d'`integ-g48` » (décision 4).
17. **Questions ouvertes du premier tour.**
    - Textes de `oneExternalSnapshot` et historiques des gestes reçus qui diront « lien » : limite écrite.
    - Réglage d'essai exporté dans `projectfile/shared.ts`, sur le modèle de `COPY_PLACE` : accepté dans l'attribution.
    - `place.ts` revient à ORCH après l'étape 2.
    - Ligne `TECH.regle-place` au tableau « Responsabilités » du registre (transversal ; `samePlace`, `placeVerdict`, `readPlaceSync` ; titulaire COORD, qu'ORCH exerce ; passage de `D233-DISQUE-SANS-LETTRE` pendant les étapes 1 et 2). **Elle n'est pas inscrite au moment A** (dernier tour, 14-h) : elle l'est à l'intégration de 1b-α, quand `placeVerdict` et `readPlaceSync` existent (à `605b8de2`, seule `samePlace` existe, `src/backend/util/place.ts` l. 10-15).
    - Point 16 du propriétaire (`documents.importFile`) : si une tranche le reprend, elle passe après l'étape 1.

## Constat (résultat vérifié par lecture, non éprouvé sous Windows)

Trois contrôles de place tiennent pour « à sa place » un dossier dont le chemin réel ne se relève pas :

| Contrôle | Version lue | Lignes | Appelants |
|---|---|---|---|
| `atItsPlace` de `src/backend/modules/projectfile/shared.ts` (dossier réservé « projets-partages ») | `605b8de2` | l. 114-125 | `inspectReserved` (l. 128-153) |
| `atItsPlace` de `src/backend/modules/documents/service.ts` | `605b8de2` | l. 804-814 | `copyLink` (l. 2240-2257) ; réglages `COPY_PLACE` (l. 301). Aussi la méthode `chosenSourceLink` (l. 1392-1410, ajoutée par `a339cb12`, après `b0e1dc70`) : **hors de la règle** (décision 9) |
| `folderAtItsPlace` et `deepFolderInPlace` de `src/backend/modules/sync/contents.ts` | `605b8de2` | l. 297-307 et l. 324-343 | `foldersInPlace` (l. 366-401) ; réglages `RECEPTION_PLACE` (l. 280). `deepFolderInPlace` (relance 4 de D231-RECEPTION-PLACE) applique la même règle (« chemin réel illisible : à sa place ») |

**Hypothèse lue dans le code de libuv, non éprouvée** : sous Windows, une jonction vers un volume sans lettre n'est pas vue comme un lien par `lstat` de Node. `lstat` la suit et rend le `dev` du volume visé, et son chemin réel ne se relève pas. Elle passe donc aujourd'hui les trois contrôles.

## Résultat attendu

### 1. Une seule règle, dans `src/backend/util/place.ts` (CH-12 : aucune seconde implémentation)

- **Fonction pure `placeVerdict`.**
  - Entrées : volume du parent (`bigint` ou `null`), volume du dossier (`bigint` ou `null`), chemin attendu (`string` ou `null`), chemin réel du dossier (`string` ou `null`), plate-forme.
  - Elle rend `here`, `elsewhere` ou `unletteredMount`, selon la table ci-dessous.

| Chemin attendu | Chemin réel du dossier | Volumes | Verdict |
|---|---|---|---|
| lisible | lisible | — | `samePlace` vrai : `here` ; faux : `elsewhere` (refus dur, jamais levable, comme aujourd'hui) |
| — | illisible | tous deux relevés et différents | `unletteredMount` (seul refus levable) |
| — | illisible | même volume, ou un volume non relevé | `here` (comme aujourd'hui) |
| illisible | lisible | — | `here` (un seul signe possible) |

- **Petit relevé synchrone commun `readPlaceSync`** (injectable). Il sert à `documents` (`copyLink`), à `sync` (étape 2 : `folderAtItsPlace` et `deepFolderInPlace`) et au contrôle fait au moment d'autoriser :
  - parent du **premier niveau** sous la racine : `statSync(…, { bigint: true })`, qui suit les liens. La racine choisie peut elle-même être un lien ou une jonction ;
  - niveaux suivants : le `lstat` en `bigint` du niveau précédent, déjà relevé ;
  - dossier lui-même : `lstat` en `bigint`.
- **`projectfile` garde ses relevés asynchrones** (`ReservedIo`) et appelle seulement `placeVerdict`.
- **Relevé du volume injectable** (paramètre, jamais une variable d'environnement). Décisions 5 et 16 d'ORCH :
  - **une seule définition**, dans `place.ts`, de forme synchrone ; sa signature est choisie par la session et écrite dans sa livraison ;
  - si `ReservedIo` a besoin d'une forme asynchrone, elle est définie au même endroit, une seule fois (aujourd'hui, le parent du partage est relevé par `stat` de `fs/promises`, sans `bigint`, `shared.ts` l. 133) ;
  - les volumes sont comparés en `bigint` ;
  - `COPY_PLACE`, `RECEPTION_PLACE` (étape 2) et `ReservedIo` la portent sans recopier le relevé par défaut ;
  - CH-12 : deux relevés du volume existent déjà hors de `place.ts` et restent en place, ni recopiés ni modifiés (décision 2) : `IMPORT_PLACE.deviceOf` (`src/backend/modules/imports/service.ts` l. 1717, `(path: string) => number | bigint`, défaut `lstatSync(p).dev` l. 1726) et le relevé en ligne d'`ANON_PLACE` (`src/backend/modules/documents/package.ts` l. 553-557, `statSync(folder, { bigint: true }).dev`, sous Windows seulement) ;
  - le parent du premier niveau est relevé en suivant les liens (`statSync`) : la signature doit permettre d'injecter aussi ce relevé.
- **Jamais contrôlée** : la racine, c'est-à-dire le dossier choisi par la personne (« Dossier des documents » réglé, ou dossier de l'espace). Pour `projectfile`, le dossier partagé lui-même n'est pas contrôlé, seul « projets-partages » l'est.
- **Hors de la règle** : la source choisie par la personne (méthode `chosenSourceLink`), lue comme aujourd'hui (décision 9 ; section 8 b).

### 2. L'autorisation de la personne (proposition)

- **Magasin** : un champ `mountPermits` de `settings.json`, dans `src/backend/app/settings.ts`, sur le modèle d'`endNoticesClosed` (l. 47-55 ; valeur par défaut dans `DEFAULTS`, l. 64).
  - Il n'est jamais dans la base de l'espace, jamais sauvegardé, jamais synchronisé.
  - Forme : `z.record(identifiant d'espace, z.array({ place: 'documents' | 'partage', path, dev, ino, allowedAt, label }).catch([]).transform(50 au plus)).catch({})` ; valeur par défaut `{}`.
  - Illisible : aucune autorisation, et rien d'autre des réglages n'est perdu.
  - Écriture par `AppSettingsStore.update`, rendu sûr par le passage étroit de la décision 12 : si une étape après le remplacement de la mémoire échoue (dossier ou écriture), la valeur en mémoire est rétablie et l’erreur rendue, pour tous les réglages ; effet voulu sur `rememberRecent` (`backend-app.ts` l. 403-415 : la liste des espaces récents de la session ne change plus si l’écriture échoue ; l'ouverture de l'espace, elle, réussit toujours). Même texte que l'annonce à COORD (14-c).
- **Clé = le dossier tel qu'il est** :
  - `place` ;
  - `path` : chemin dans l'espace avec des « / », par exemple `files/documents/<id>/versions` ou `projets-partages`. Le même dossier a la même clé pour les documents et pour la réception ;
  - `dev` et `ino` : relevés en `bigint` au moment du choix, écrits en chiffres décimaux.
  - Un dossier remplacé, même par une autre jonction, change d'identité : le refus revient.
- **Une autorisation ne lève que le verdict `unletteredMount`.** Elle ne lève jamais un lien vu par `lstat` ni `elsewhere`.
- **Port des modules** : un nouveau fichier `src/backend/workspace/mount-port.ts`, sur le modèle de `documentsFolderOf` (`WeakMap<Db, string>`, `src/backend/workspace/integrity.ts` l. 17-23). Ce rattachement se fait aujourd'hui par `attachDocumentsFolder`, appelée dans `src/backend/workspace/manager.ts` (l. 292) et `src/backend/modules/documents/folder.ts` (l. 281), pas dans `BackendApp.attach`.
  - Proposition : le rattacher dans `BackendApp.attach` (`src/backend/app/backend-app.ts` l. 430), qui couvre la création et l'ouverture (appels l. 483 et 516) ; il lit les réglages à chaque appel.
  - La fonction `mountPermitted(db, clé, endroit, libellé)` dit si une autorisation correspond. Sinon, elle note le refus dans la **mémoire des refus récents**.
  - Cette mémoire est celle de la session du backend : jamais écrite sur le disque, 20 au plus par espace, sans doublon par lieu et chemin, retirée quand le dossier est autorisé.
- **Logique du poste** : un nouveau fichier `src/backend/app/mount-permits.ts`. Il lit, autorise et retire, et refait le contrôle au moment d'autoriser en appelant **la même marche que `copyLink`**, exportée de `src/backend/util/place.ts` ou rendue par le service des documents : jamais une troisième copie dans `mount-permits.ts` (CH-12). Pour `partage`, il reprend le contrôle d'`inspectReserved`.

### 3. Contrat (proposition)

Les méthodes vont dans `src/core/contracts/api/core.ts` (paramètres près des `workspace.*` existants, l. 195-220 ; résultats l. 555 et suivantes). Elles sont du poste (`workspace.*`) : jamais captées (`STATION_METHOD_PATTERNS`, `src/core/contracts/capture.ts` l. 55), donc jamais rejouées sur un autre poste. Le contrat est figé et relu à la fin de 1b-α, avant le départ de 1b-β.

- **`workspace.mounts`**, sans paramètre : rend `{ refused: StationMount[]; allowed: StationMount[] }`.
- **`workspace.allowMount { place, path, acknowledged? }`** :
  - sans `acknowledged: true` : refus `VALIDATION` (« Cochez la case pour confirmer que vous avez monté ce disque vous-même. »), rien n'est écrit ;
  - chemin mal formé (absolu, `..`, la racine elle-même, ou `partage` autre que `projets-partages`) : refus `VALIDATION` ;
  - sinon, **la même marche** que `copyLink` (la fonction commune de `place.ts` ou du service des documents, pas une copie) reprend, sans rien créer : aucun lien à aucun niveau ; chaque niveau au-dessus est `here` ou déjà autorisé ; le dossier visé doit rendre `unletteredMount` ;
  - si le dossier visé ne rend pas `unletteredMount` : refus `VALIDATION` (« Ce dossier n'est pas un disque monté sans lettre de lecteur : il n'y a rien à autoriser. Un lien, ou un dossier qui mène ailleurs, n'est jamais autorisé. ») ;
  - sinon, l'autorisation est écrite dans `settings.json`, puis tracée. Si la trace échoue, l'autorisation est retirée et l'erreur est rendue : jamais une autorisation sans trace ;
  - le résultat est le même que `workspace.mounts`.
- **`workspace.forgetMount { place, path }`** : retire toute autorisation de ce chemin pour cet espace et le trace (s'il y en avait une). Le résultat est le même que `workspace.mounts`.
- **Échec d'écriture de `settings.json`** : l'erreur est rendue et rien d'autre ne change. C'est vrai seulement avec le passage étroit de la décision 12 : aujourd'hui, `update` remplace la valeur en mémoire (l. 109) avant de créer le dossier (l. 110) et d'écrire le fichier (l. 113), et l'autorisation resterait valable en mémoire jusqu'au redémarrage.
- **`StationMount`** : `{ place, path, label, at, seenIn? }`.
  - `label` est écrit pour une personne, sans identifiant : « Dossier du document « Titre » », « Dossier « projets-partages » du dossier partagé », ou « Un dossier des documents » à défaut.
  - Pour les documents, **`copyLink` tire lui-même le libellé** (titre lu dans la base, « Un dossier des documents » à défaut), sans toucher ses appelants (décision 16). Pour le partage, `inspectReserved` le donne.
  - `seenIn` vaut `partage`, `documents` ou `synchronisation`.
  - `path` sert au geste, jamais à l'affichage : un identifiant (UUID) est un mot proscrit à l'écran.
- **Erreurs de refus** de `documents` (`CONFLICT`) : elles gagnent `details.mount: { place, path }`.

### 4. Droit (lecture d'ORCH de « fait comme tu recommandes », réversible, à confirmer ; décision 6 d'ORCH)

La session construit cette proposition telle quelle. Elle ne la présente jamais comme une décision du propriétaire.

| Méthode | Entrée proposée dans `catalog.ts` |
|---|---|
| `workspace.mounts` | `r('Voir les disques montés sans lettre de ce poste', 'documents', WS)` |
| `workspace.allowMount` | `w('Autoriser sur ce poste un disque monté sans lettre', 'documents', WS)` |
| `workspace.forgetMount` | `w('Retirer l’autorisation d’un disque monté sans lettre sur ce poste', 'documents', WS)` |

- En équipe : tout compte qui a le droit d'écrire dans l'espace. `allowMount` demande le même droit que `documents.setFolder` (`catalog.ts` l. 424, `w('Régler le dossier des documents de ce poste', 'documents', WS)`).
- En mode « Personne seule » : la personne peut toujours.
- **Compte sans le droit d'écrire dans l'espace** (décision 14-b, dernier tour ; résultat lu dans le code : l'autorisation est un réglage du poste, mais `allowMount` demande le droit d'écrire) : il ne peut pas lever le refus sur son poste. `workspace.allowMount` lui rend `FORBIDDEN` (texte du contrôle d'accès, inchangé : il est construit par `decide()`, hors attribution), rien n'est écrit. Le message de refus de place (partage, documents, pour tous les comptes) et la rubrique disent qui peut le faire : « Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste. » ; dans la rubrique, le bouton « Autoriser ce dossier sur ce poste… » est inactif, avec cette explication. Pour que l'écran le sache, proposition d'ORCH, réversible : le droit du compte déjà connu de l'interface, ou, à défaut, un champ `canAllow: boolean` dans le résultat de `workspace.mounts` (contrat figé à la fin de 1b-α). La conséquence est écrite pour information au propriétaire (point 1), avec un choix de plus.
- Pas de raison obligatoire : l'avertissement, la case à cocher et la trace (qui, quand, quel dossier) suffisent.
- Précédent d'une méthode `workspace.*` qui n'est pas `always` : `workspace.rename` (`a(…)`, l. 152).
- **Aucune entrée `always`** : le plafond de `tests/unit/access.test.ts` (l. 178, `≤ 85` ; dernier commentaire « 84 + 1 = 85 », l. 176) est atteint. 85 lignes `always(` sont relevées par motif dans `catalog.ts` (`grep -c`, non éprouvé par vitest). Une seule entrée `always` le ferait dépasser. Les entrées `r` et `w` proposées sont sans effet sur lui.

### 5. Trace (proposition)

- Actions `workspace.mount_allowed` et `workspace.mount_forgotten`, inscrites dans l'historique de l'espace ouvert (`entityKind: 'workspace'`).
- Elles portent `data: { place, path, summary }`, avec le compte choisi comme auteur. **Jamais le chemin absolu.**
  - Le précédent `documents.folder.changed` ne porte **aucun chemin** (`data: { summary, copied }`, `documents/index.ts` l. 318-327, `data` l. 325) : il n'est donc pas un précédent pour `path`.
  - `path` contient l'identifiant du document (un UUID), mot proscrit à l'écran. Le `summary` est écrit sans identifiant (même forme que le `label`), et `path` n'est jamais affiché (historique, libellés, rubrique). Si cette garantie ne peut pas être tenue, `path` est retiré de la trace.
- Le préfixe `workspace.` est propre au poste (`isStationEvent`, `src/core/sync/journal.ts` l. 89-98) : ces traces n'entrent jamais dans la concordance.
- Elles restent dans l'historique d'une sauvegarde de l'espace (chemin dans l'espace seulement) ; l'autorisation, elle, n'y est pas.
- Libellés dans `src/core/journal/action-labels.ts` (aucun libellé `workspace.*` à `605b8de2`) :
  - « Disque monté sans lettre autorisé sur ce poste » ;
  - « Autorisation d’un disque monté sans lettre retirée sur ce poste ».

### 6. Écran : une seule surface, hors des zones en pause (choix d'ORCH, réversible ; session 1b-β)

- **Où.** Une nouvelle rubrique « Disques montés dans un dossier » (clé `disques-montes`), dans un nouveau module d'interface `src/renderer/features/mounts/**`.
  - Elle est inscrite dans `src/renderer/features/registry.ts` par son import et son entrée dans `FEATURES` (l. 2-24 et 27-51).
  - Modèle « Personne seule » : rangée dans « Plus », juste après `documents-folder` (`src/core/ui/templates.ts` l. 60), comme « Dossier des documents ».
  - Modèle « Complet » (décision 3 d'ORCH) : dans « Autres rubriques », comme « Dossier des documents ». Elle n'est donc pas inscrite dans `COMPLET` (l. 36-42) : une rubrique que ce modèle ne range pas va d'elle-même dans « Autres rubriques » (`src/core/ui/resolve.ts`). L'essai « Complet inchangé » (`tests/unit/a1-menu-personne-seule.test.ts` l. 72-73, 20 entrées) reste vert sans changement.
  - Elle est toujours dans « Toutes les rubriques ».
  - Pourquoi pas dans « Dossier des documents » : `FolderSettings.tsx` est dans `features/documents/**`, zone de SD en pause.
- **Texte d'en-tête** : « Sous Windows, un disque peut être monté dans un dossier sans lettre de lecteur. Project OS ne peut pas vérifier où mène un tel dossier : il refuse de s’en servir quand c’est un dossier qu’il a créé lui-même. Le reste du logiciel continue de fonctionner. »
- **Bloc « Refusés récemment sur ce poste »** (mémoire de session) :
  - un libellé par dossier, avec l'endroit (« partage de projets », « documents », « synchronisation ») et l'heure ;
  - un bouton « Autoriser ce dossier sur ce poste… » ; pour un compte sans le droit d'écrire dans l'espace, il est inactif et la rubrique dit : « Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste. » (décision 14-b) ;
  - si la liste est vide : « Aucun dossier refusé depuis le lancement de Project OS. ».
- **Fenêtre d'autorisation** :
  - avertissement : « Project OS ne peut pas vérifier où mène ce dossier. Autorisez-le seulement si vous avez monté ce disque vous-même, à cet endroit. Sinon, quelqu’un qui peut écrire dans le dossier partagé pourrait faire lire ou écrire des fichiers ailleurs. L’autorisation vaut pour ce dossier, sur ce poste seulement ; elle tombe d’elle-même si le dossier est remplacé. » ;
  - case à cocher : « J’ai monté ce disque moi-même et j’accepte que Project OS s’en serve sans vérifier où il mène. » ;
  - boutons « Autoriser », inactif tant que la case n'est pas cochée, et « Annuler ».
- **Bloc « Autorisés sur ce poste »** : un libellé et la date par dossier, avec un bouton « Retirer l’autorisation ». Le refus revient au prochain usage.
- **Messages de refus des endroits touchés** (session 1b-α pour le partage et les documents, étape 2 pour la réception) : chacun dit quoi faire et où, ne contient aucun identifiant, et **ne conseille jamais la lettre seule** (décision 11). La fin est celle de la décision 11 (chemin « Toutes les rubriques > », qui vaut dans les trois modèles, 14-a), suivie de « Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste. » (14-b), dans les trois messages :
  - Partage (`inspectReserved`, nouveau texte pour ce seul cas) : « Le dossier partagé « X » est injoignable : « projets-partages » est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) ; Project OS ne peut pas vérifier où il mène et ne le lit pas. Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier). »
  - Documents (variante de `folderLinkRefusal` et de `templateLinkRefusal`) : « Le dossier de ce document est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et n’y a rien écrit. Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier), puis réessayez. » Pour un modèle : « Un dossier des modèles est un disque monté sans lettre… », avec la même fin, sans nom d'identifiant.
  - Réception (étape 2, une phrase du signal de `D233-RECEPTION-SIGNAL`) : « 1 version reçue n’est pas posée : un dossier de son chemin est un disque monté sans lettre de lecteur, que Project OS ne peut pas vérifier. La modification reçue est gardée. Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier), puis synchronisez de nouveau. » Elle est accordée au pluriel par `plural()`.
  - Pas de message « source choisie » : la source choisie est hors de la règle (décision 9).
  - Chemin du message tranché au dernier tour (14-a) : « Toutes les rubriques > Disques montés dans un dossier » vaut dans les trois modèles ; « Plus > » ne valait que dans « Personne seule ».

### 7. Le refus ne vise que le dossier en cause (comportement à garder, prouvé par un essai par endroit)

- **Partage** : l'état « injoignable » et le dépôt refusé. L'ouverture de l'espace, les documents et la synchronisation continuent, et les messages de fin de prêt au lancement restent silencieux.
  - Précision : il n'y a qu'un dossier réservé, donc « ce dossier » veut dire ici « le partage de projets par fichier ».
  - Chemins relus : la liste (`listProjectFiles`, `projectfile/list.ts` l. 118), les messages de fin de prêt (`endNotices`, `end-notices.ts` l. 48, par la liste) et le dépôt (`depositProject`, `shared.ts` l. 275) appellent `inspectReserved`.
  - `endNotices` avale déjà toute exception et se tait quand le dossier n'est pas prêt (`end-notices.ts` l. 63-64 et 74-75) : il ne peut pas tuer la mutation 12, qui vise donc la liste et l'ouverture de l'espace.
- **Documents** : un refus `CONFLICT` pour ce document (ou ce modèle) seulement. Les autres documents marchent.
- **Réception** : la version en cause n'est pas posée et elle est comptée dans le signal. Les autres versions sont posées dans le même cycle, l'opération reçue est appliquée et le cycle va à son terme.

### 8. Appelants de `copyLink` : son verdict change aussi les lectures

`copyLink` (`documents/service.ts` à `605b8de2`, l. 2240-2257) a **15 lignes d'appel, 16 appels** (deux sur la l. 3387). C'est le même compte qu'à `b0e1dc70` : seuls les numéros ont changé, et `isInItsPlace` s'appelle maintenant `placeOfHeld`. Un dossier tenu pour `unletteredMount` et non autorisé est rendu par `copyLink` comme un lien : tous les appelants le voient. Aucun appelant n'est modifié pour le libellé : `copyLink` le tire lui-même (décision 16). Comportement attendu pour chacun (celui déjà écrit pour un dossier remplacé par un lien, relu dans leurs commentaires ; la session le confirme et signale tout écart) :

| Ligne | Appelant | Comportement attendu avec un dossier refusé |
|---|---|---|
| 1750 | `publishTemplateVersion` (l. 1737), rejeu reçu (`held.linked`) | reçu : jamais refusé, protection omise, l'historique le dit ; local : refus par `assertTemplatePathInPlace` (l. 1751) |
| 1837 | `holdTemplateVersionFile` (l. 1818-1840), texte du refus | refus du geste local avec le texte « disque sans lettre » |
| 1848 | `placeOfHeld` (l. 1847-1858 ; `isInItsPlace` à `b0e1dc70`) | rend `link` : reçu, protection omise ; local, refus |
| 1873 | `discardTemplateDraft` (l. 1866-1904) | local : refus (`templateLinkRefusal`, geste `remove`) ; reçu : jamais refusé, rien retiré, l'historique le dit |
| 2264 | `assertTemplatePathInPlace` (l. 2263-2266 ; appelée l. 1243 et 1279 par `storeTemplateFile`, l. 1751 par la publication) | refus `CONFLICT`, rien écrit |
| 2279 | `removeTemplateFile` (l. 2278-2294 ; appelée l. 1642, 1891 et 3051) | rien retiré : rend `'folder-link'` (à `b0e1dc70`, `false`) |
| 2304 | `assertFolderInPlace` (l. 2303-2306 ; appelée l. 2685 par `generate`, l. 2894 par `writeVersion`, l. 3573 par l'ouverture) | refus `CONFLICT`, rien écrit ni changé |
| 2318 | `workingStatus` (l. 2314-2321, lecture ; appelée l. 2363 par `summary`, l. 3492, l. 4235 par `reusePlan`) | copie montrée absente, jamais lue |
| 3282 | `prepareReleve` (l. 3268-3329), copie de travail | automatique : passé ; demandé : refusé. Texte actuel : `copyReadRefusal(isOne, 'ELOOP')` (« un lien a pris sa place »). Pour la cause « disque sans lettre », la ligne de refus prend le texte de `placeRefusalOf` ; `copyReadRefusal` n'est pas modifiée |
| 3288 | `prepareReleve`, dossier `versions/` | automatique : passé ; demandé : refusé (`folderLinkRefusal`, variante) |
| 3387 (×2) | `needsRelease` (l. 3380-3389, lecture) | automatique : faux ; demandé : vrai, pour que le refus soit dit |
| 3490 | `oneExternalSnapshot` (l. 3481, relevé d'un `.one`) | automatique : passé ; sur demande : refus `copyReadRefusal(true, 'ELOOP')` (l. 3495), texte OneNote inchangé (limite, décision 17) |
| 3576 | `pathToOpen` (l. 3545), ouverture de la copie | un dossier refusé l'est d'abord par `assertFolderInPlace` (l. 3573, `opening`) : ouverture refusée, rien lu ni écrit ; l. 3576 ne retire (`removeLink`) que la copie elle-même quand elle est un lien, jamais un dossier |
| 3731 | `displaceLocalVersions` (l. 3720), version cédée à la réception (`versionsLinked`) | jamais refusé : la version cède sa place, rien n'en est gardé, l'historique le dit (« lien », limite, décision 17) |
| 3732 | idem (`recoveredLinked`) | idem |

- Un essai porte sur **une lecture** au moins (par exemple `workingStatus` ou `needsRelease` sur un dossier refusé : jamais lu, aucune exception) et sur la réception (l. 3731-3732 : jamais refusée).

### 8 b. Source choisie par la personne : hors de la règle (décision 9 d'ORCH)

- **Résultat vérifié** : la méthode `chosenSourceLink` (`documents/service.ts` l. 1392-1410) appelle `atItsPlace` directement (l. 1405), sans `copyLink`. Elle est appelée l. 1235 (`storeTemplateFile`), l. 1360 et l. 1365 (`readChosenSource`).
- **Ce qui ne change pas** : la source choisie est lue comme aujourd'hui. Pour elle, un chemin réel illisible vaut « à sa place », même sur un autre volume. Aucun refus nouveau, rien n'est noté dans la mémoire des refus récents, la fonction de message `chosenSourceLink` (l. 777-786) n'est pas touchée.
- **Seul passage permis** : si la session change la forme d'`atItsPlace` pour `copyLink`, elle adapte la seule ligne l. 1405 pour garder ce sens. Rien d'autre de la méthode ne change. Elle le dit dans sa livraison.
- **Essai de garde** (1b-α ; témoin vert avant et après, comme l'essai « autre volume et chemin lisible et juste ») : importer un modèle depuis un fichier situé sous un dossier `unletteredMount` de la racine des documents marche comme aujourd'hui. Il doit tuer la mutation 13 b (décision 14-d), journal joint. Un lien ou un dossier `elsewhere` reste refusé comme aujourd'hui (déjà éprouvé par `d231-modeles-sans-lien`).
- **Limite écrite**, pour information au propriétaire (point 5) : une jonction vers un disque sans lettre sur le chemin d'une source choisie par la personne, sous la racine, n'est pas refusée.

## Découpage en deux étapes (proposition d'ORCH), l'étape 1 en deux sessions (décision 15)

**Étape 1** : sans toucher `sync/**`. Parallèle à `D233-RECEPTION-SIGNAL` (aucun fichier commun).
- Base : `integ-g48` `605b8de2`, après l'intégration de D-232 (décision 7 d'ORCH) :
  - D231-RECEPTION-PLACE : relance 4 `a7255d30`, intégrée en `be9a45cb`, correctifs d'ORCH `a617a2ec` et `beb95686` ;
  - D231-MODELES-SANS-LIEN : relance 5 `d70f52a6`, intégrée en `b70e5008`, correctifs d'ORCH `1ea03ffb`, `7cbc13af`, `6bac8d62`, `bfbd5fb7` et `a83ba773` (`readChosenSource`, `chosenSourceLink` méthode et fonction de message, `chosenNodeVerdict`, `hasOtherName`, `removeTemplateFile`, `readBoundedFd` dans `src/backend/util/bounded-file.ts`) ;
  - D231-PAQUET-WX : relance 4 `b991d7f3`, intégrée en `feee23ce`, correctif d'ORCH `a2cfa1bf`.
- **Session 1b-α (backend)**, branche `claude/d233-disque-sans-lettre`, sur `605b8de2` : la règle, le magasin (avec le passage étroit sur `update`), le port, le contrat, le droit, la trace, et les contrôles de `projectfile` et de `documents` (avec leurs messages). Elle livre le contrat figé.
- **Session 1b-β (interface)**, même branche, partie du commit de α une fois le contrat figé et relu : la rubrique, son inscription, le menu et leurs essais.
- α et β sont intégrées au même moment C : jamais un refus livré sans le choix à l'écran. Entre α et β, la branche n'est pas intégrée.

**Étape 2** : branche `claude/d233-disque-sans-lettre-2`, après l'intégration de `D233-RECEPTION-SIGNAL` **et** de l'étape 1. C'est un moment A (P-7).
- Contrôle de la réception et de la reprise de l'existant de `deposit` dans `sync/contents.ts` :
  - `RECEPTION_PLACE` porte le relevé du volume (décisions 5 et 16) ;
  - `folderAtItsPlace` passe par `readPlaceSync` et `placeVerdict` ;
  - `foldersInPlace` et `deepFolderInPlace` : relevé et verdict de place (étape 2, confirmé à son moment A). `foldersInPlace` garde le relevé du niveau précédent, et la racine est relevée par `stat` ;
  - `FolderMemo` (`places`, le temps d'un appel) garde le verdict et le résultat de l'autorisation ;
  - `FolderRefusal` porte sa cause (`link`, `elsewhere` ou `unletteredMount`) ; `existingAt` rend cette cause, rien d'autre.
- La cause « disque sans lettre » passe dans le signal : un champ facultatif de plus dans `ContentCycle` et dans `SyncFilesSummary`, et une phrase dans `describeNotPlaced`.
  - **Règle de comptage** : la cause « disque sans lettre » est un **sous-ensemble** de `filesNotPlaced`, compté à part comme `deniedTemplates` l'est dans `denied`. Jamais de double compte, et jamais de second champ concurrent de `notPlaced`.
- Reprise de l'existant de `deposit` : la ligne reste en attente, le refus est noté dans la mémoire, et aucun nouveau compteur n'apparaît.
- L'étape 2 appelle `placeVerdict` et `readPlaceSync` sans modifier `place.ts` ; si elle doit le modifier, son moment A le dit et l'annonce. `place.ts` revient à ORCH après l'étape 2 (décision 17).

## Essais (écrits d'abord, rouges contre la base, puis verts ; journaux rouge et vert du fichier final joints)

Tous tournent sous Linux, par les paramètres injectables : `COPY_PLACE`, `RECEPTION_PLACE`, `ReservedIo`, et le relevé du volume. Le produit ne lit aucune variable d'environnement d'essai.

**Injection du partage (écart relevé sur `605b8de2`)** : `ReservedIo` n'est passé aujourd'hui que par `listProjectFiles(session, internals)` et `endNotices(input, internals)` ; le dépôt (`depositProject`, `shared.ts` l. 275, `DepositInternals` l. 219-227 sans `reservedIo`) et le chemin du dispatcher prennent `RESERVED_IO` (l. 69). Pour l'essai par le dispatcher, la session 1b-α :
- soit ajoute à `shared.ts` un réglage d'essai exporté, sur le modèle de `COPY_PLACE` (paramètre, jamais une variable d'environnement), lu par les relevés par défaut. Ce réglage est accepté dans l'attribution (décision 17) ;
- soit éprouve le partage par `listProjectFiles`, `endNotices` et `depositProject` sur une session réelle, avec des relevés injectés.
- Elle écrit son choix dans sa livraison. Aucun champ n'est ajouté à `DepositInternals` sans le dire.

**Étape 1, session 1b-α**
- `tests/unit/d233-place-regle.test.ts` : table de `placeVerdict`.
  - Même volume et chemin illisible : `here`.
  - Autre volume et chemin illisible : `unletteredMount`.
  - **Autre volume et chemin lisible et juste : `here`.** Disque ou NAS monté dans un dossier sous Linux ou macOS : témoin vert avant et après.
  - Même volume et chemin lisible mais autre : `elsewhere`.
  - Parent illisible et dossier lisible : `here`.
  - Volume non relevé : `here`.
  - Volumes comparés en `bigint` (deux valeurs au-delà de 2^53 qui diffèrent : jamais confondues).
  - Casse sous `win32`, forme sous `darwin`.
  - `readPlaceSync` : le premier niveau est relevé par `stat` et les suivants par `lstat`. Une racine qui est un lien vers un autre volume ne fait rien refuser.
- `tests/unit/d233-autorisations-poste.test.ts` :
  - `settings.json` absent ou illisible, ou entrée abîmée : aucune autorisation, et le profil et les espaces récents sont gardés ;
  - 50 au plus par espace ;
  - une autorisation de l'espace A ne vaut pas pour B ;
  - `dev` et `ino` lus sans perte (`bigint` en chiffres) ;
  - mémoire des refus bornée et sans doublon ;
  - **écriture refusée** (décision 12, essai rouge d'abord contre la base) : `update` rend l'erreur, puis `mountPermitted` reste faux, et un autre réglage (par exemple `endNoticesClosed` ou `desktopReminders`) garde sa valeur d'avant dans `get()`. Pour refuser l'écriture même sous le compte root, la session peut remplacer `settings.json` par un dossier non vide après une première écriture réussie (le renommage du temporaire échoue, `writePrivateFileDurable`, `src/backend/util/files.ts` l. 368-385) ; elle écrit sa méthode dans sa livraison ;
  - garde statique : aucun `process.env` dans `place.ts`, `mount-port.ts` et `mount-permits.ts`.
- `tests/integration/d233-disque-sans-lettre.test.ts` (application réelle par le dispatcher, espace réel, dossier des documents réglé ; partage selon le choix d'injection ci-dessus) :
  - **partage** : refus avec le nouveau message ; autorisation par `workspace.allowMount`, puis l'état redevient prêt ; dossier remplacé (autre `ino`), puis refus de nouveau ; `forgetMount`, puis refus ;
  - **le dossier choisi** (dossier partagé, racine des documents) sur un autre volume, au chemin réel illisible : jamais refusé ;
  - **documents** : générer ou ajouter une version au document A est refusé (`CONFLICT`, `details.mount`, le libellé tiré par `copyLink` porte le titre du document, sans identifiant) ; le document B marche ; après autorisation, A marche ; une autorisation présente n'aide pas un dossier remplacé par un lien ni un dossier `elsewhere` ;
  - **source choisie, garde** (décision 9 ; témoin vert avant et après, tue la mutation 13 b) : importer un modèle depuis un fichier situé sous un dossier `unletteredMount` de la racine des documents marche comme aujourd'hui (rien refusé, rien noté dans la mémoire des refus) ;
  - **le reste du logiciel** pendant chaque refus : ouverture et fermeture de l'espace, un geste d'un autre module, la liste du partage (état « injoignable », jamais une exception), et les messages au lancement silencieux ;
  - **contrat** : sans `acknowledged`, refus et rien d'écrit ; dossier non refusé (ordinaire, lien, `elsewhere`) : refus et rien d'écrit ; chemin mal formé : refus ; **compte en lecture** (décision 14-b) : `workspace.allowMount` rend `FORBIDDEN` (texte du contrôle d'accès, inchangé), rien n'est écrit ; la phrase « Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste. » est contrôlée dans les messages de refus de place (partage, documents) et dans la rubrique (essai unit-web), jamais dans le `FORBIDDEN` ;
  - **trace** : présente, avec le chemin dans l'espace seulement (le JSON ne contient pas le dossier temporaire absolu), classée propre au poste (`isStationEvent`), son `summary` sans identifiant, et `path` jamais affiché dans l'historique rendu ;
  - **lecture** : `workingStatus` ou `needsRelease` sur un dossier refusé : jamais lu, aucune exception (appelants de `copyLink`, section 8) ; réception d'une version cédée (l. 3731-3732) : jamais refusée ;
  - échec d'écriture de `settings.json` par `workspace.allowMount` : l'erreur est rendue, sans trace ni autre effet, et le dossier reste refusé au geste suivant.
- `tests/unit/d233-disque-sans-lettre-windows.test.ts` (Windows réel, sauté ailleurs) :
  - jonction vers le chemin de volume `\\?\Volume{…}\` **du même disque** : le chemin réel se relève, le verdict est `elsewhere` (refus dur, comme aujourd'hui), jamais `unletteredMount`, et `allowMount` est refusé : **aucun faux refus « sans lettre »** ;
  - dossier ordinaire : aucun refus ;
  - **si possible** (droits d'administrateur, `diskpart` présent) : disque virtuel de 64 Mo attaché sans lettre, puis point de montage (`mountvol`) et jonction vers son volume. On attend `unletteredMount`, ce qui éprouve l'hypothèse libuv, puis : autorisation, accès, retrait, refus. Ensuite, **disque avec lettre encore monté dans le dossier** (le même disque reçoit une lettre et reste monté au même point) : verdict `elsewhere`, et `allowMount` est refusé (décision 11). Le disque est détaché dans un `finally`. Sinon `skip`, avec la raison écrite : le saut ne fait pas échouer la recette. L'essai modifie la machine de la recette facturable (disque virtuel, point de montage, lettre) ; il ne lit aucune variable d'environnement côté produit.
  - ORCH ajoute ce fichier aux fichiers de la troisième recette Windows (point 10 a).
- Non-régression, sans les modifier : `d229-dossier-reserve`, `d229-copies-sans-lien-{orch,revue,r2}`, `d231-modeles-sans-lien`, `access`.
- Non-régression (proposition), parce qu'ils lisent le catalogue et les méthodes du poste : `tests/integration/recovery-fields-inventory.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`, `tests/unit/acces-lecture-seule-regle.test.ts`, `tests/unit/t10-sans-methode-ecriture.test.ts`, `tests/unit/t11-balayage.test.ts`.
- Ouverture d'un espace avec des réglages non inscriptibles (décision 14-c) : **aucun essai existant** ne l'éprouve (recherche à `605b8de2` : ni `rememberRecent` ni le texte « liste des espaces récents non enregistrée » dans `tests/`). La session 1b-α l'ajoute à `tests/integration/d233-disque-sans-lettre.test.ts` : l'ouverture réussit, et la liste des espaces récents lue par `get()` reste celle d'avant.
- Non-régression (proposition), parce que le passage sur `update` touche tous les réglages : `tests/unit/f2-nom-reglages.test.ts`, `tests/unit/tl3-reglage-touches.test.ts`, `tests/unit/a4-rappels-notification.test.ts`, `tests/unit/tl1b-notification.test.ts`, `tests/integration/v2-4-reglages-poste.test.ts`, `tests/integration/tl3-reglage-poste.test.ts`, `tests/integration/f2-nom-session.test.ts`, `tests/integration/f3b-fin-forge.test.ts`, `tests/integration/documents-dossier-partage.test.ts`.

**Étape 1, session 1b-β**
- `tests/unit-web/d233-rubrique-disques.test.ts` :
  - rendu des deux listes et des listes vides ;
  - bouton « Autoriser » inactif sans la case ;
  - compte sans le droit d'écrire dans l'espace : bouton « Autoriser ce dossier sur ce poste… » inactif et explication « Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste. » visible (décision 14-b) ;
  - « Retirer l’autorisation » ;
  - aucun mot proscrit (`tests/e2e/helpers/w4-3-mots.ts`), aucun identifiant affiché.
- `tests/e2e/d233-rubrique-disques.spec.ts` (Linux, application réelle) : la rubrique s'ouvre depuis « Plus », les listes sont vides, aucun mot proscrit, et un geste de document marche. C'est un **témoin** : le refus et sa levée à l'écran ne peuvent pas être produits sous Linux sans injection (limite).
- Essais du menu adaptés nominativement, sans affaiblissement : `tests/unit-web/a1-menu-defaut.test.ts`, `tests/unit/a1-menu-personne-seule.test.ts`, `tests/e2e/a1-menu-simple.spec.ts` (décision 13).
- Non-régression, sans les modifier : `a1-glossaire`, `ux-icones`.

**Étape 2**
- `tests/integration/d233-disque-sans-lettre-reception.test.ts` (deux postes, point réel, `RECEPTION_PLACE` injecté) :
  - la version de A n'est pas posée, elle est comptée avec sa cause, et la phrase « quoi faire » apparaît ;
  - la version de B est posée dans le même cycle ;
  - la ligne de version reçue est appliquée ;
  - autorisation, puis la version est posée au cycle suivant ; retrait, puis refus au cycle suivant (fichier présent non lu) ;
  - un niveau venu de la mémoire (`deepFolderInPlace`) suit la même règle ;
  - reprise de l'existant de `deposit` : la ligne reste en attente ;
  - lien ou `elsewhere` : jamais levés.
- Rejouer `d231-reception-place.test.ts` et les essais de `D233-RECEPTION-SIGNAL`.

**Mutations à tuer** (chacune rend un essai rouge, journal à joindre ; 1 à 13 et 13 b par la session 1b-α, 14 par l'étape 2) :
1. `&&` changé en `||` entre les deux signes ;
2. comparaison des volumes retirée ;
3. parent du premier niveau relevé par `lstat` au lieu de `stat` ;
4. clé réduite au chemin, sans `dev:ino` ;
5. autorisation appliquée à `link` ou à `elsewhere` ;
6. `acknowledged` ignoré ;
7. autorisation illisible tenue pour vraie ;
8. racine choisie contrôlée ;
9. autorisation d'un espace valable pour un autre ;
10. `forgetMount` sans effet ;
11. chemin absolu dans la trace ;
12. refus qui lève une exception au lieu de rendre l'état : dans la liste du partage (`listProjectFiles` : état « injoignable », jamais une exception) et à l'ouverture de l'espace — pas `endNotices` (section 7) ;
13. `AppSettingsStore.update` qui ne rétablit pas la valeur en mémoire après un échec du dossier ou de l'écriture (décision 12) ;
13 b. (dernier tour, 14-d) la ligne de `chosenSourceLink` qui appelle `atItsPlace` (l. 1405) suit le verdict à deux signes (`unletteredMount` tenu pour un lien, ou noté dans la mémoire des refus) : l'essai de garde de la source choisie (témoin vert avant et après) doit la tuer, journal joint ;
14. (étape 2) refus de réception qui arrête le cycle.

L'ancienne mutation 13 (`chosenSourceLink` qui laisse passer `unletteredMount`) est retirée (décision 9). La mutation 13 b (14-d) garde le sens inverse : la source choisie ne doit jamais suivre la règle nouvelle.

**Commandes à exécuter et à rendre**

- **Session 1b-α** :
  - `npm test -- tests/unit/d233-place-regle.test.ts tests/unit/d233-autorisations-poste.test.ts tests/integration/d233-disque-sans-lettre.test.ts tests/unit/d233-disque-sans-lettre-windows.test.ts tests/unit/d229-dossier-reserve.test.ts tests/integration/d229-copies-sans-lien-r2.test.ts tests/integration/d229-copies-sans-lien-orch.test.ts tests/integration/d229-copies-sans-lien-revue.test.ts tests/integration/d231-modeles-sans-lien.test.ts tests/unit/access.test.ts tests/integration/recovery-fields-inventory.test.ts tests/integration/f3b-garde-inventaire.test.ts tests/unit/acces-lecture-seule-regle.test.ts tests/unit/t10-sans-methode-ecriture.test.ts tests/unit/t11-balayage.test.ts tests/unit/f2-nom-reglages.test.ts tests/unit/tl3-reglage-touches.test.ts tests/unit/a4-rappels-notification.test.ts tests/unit/tl1b-notification.test.ts tests/integration/v2-4-reglages-poste.test.ts tests/integration/tl3-reglage-poste.test.ts tests/integration/f2-nom-session.test.ts tests/integration/f3b-fin-forge.test.ts tests/integration/documents-dossier-partage.test.ts` (l'essai Windows est sauté sous Linux, avec sa raison) ;
  - `npm run typecheck`, puis `npm run lint:boundaries` et `npm run lint:overlaps` ;
  - mutations 1 à 13 et 13 b, journaux rouges joints (13 b : tuée par l'essai de garde de la source choisie, témoin vert avant et après) ;
  - livraison : contrat figé (méthodes, paramètres, résultats, `StationMount`, `details.mount`, messages), signature du relevé du volume, choix d'injection du partage, ligne l. 1405 adaptée ou non.
- **Session 1b-β** (sur le commit de α) :
  - `npm test -- tests/unit-web/d233-rubrique-disques.test.ts tests/unit-web/a1-menu-defaut.test.ts tests/unit/a1-menu-personne-seule.test.ts tests/unit-web/a1-glossaire.test.ts tests/unit-web/ux-icones.test.ts`, puis la commande `npm test` de α, rejouée sur la tête de β ;
  - `npm run typecheck`, puis `npm run lint:boundaries` et `npm run lint:overlaps` ;
  - `npm run test:e2e -- tests/e2e/d233-rubrique-disques.spec.ts tests/e2e/a1-menu-simple.spec.ts tests/e2e/f2-partage-dossier.spec.ts tests/e2e/documents-dossier-partage.spec.ts`.
- **Étape 2** :
  - `npm test -- tests/integration/d233-disque-sans-lettre-reception.test.ts tests/integration/d231-reception-place.test.ts tests/integration/d233-reception-signal.test.ts tests/unit/d233-reception-signal-phrases.test.ts tests/integration/d233-disque-sans-lettre.test.ts tests/unit/d233-place-regle.test.ts` ;
  - `npm run typecheck`, puis `npm run lint:boundaries` et `npm run lint:overlaps` ;
  - mutation 14, journal rouge joint ; `npm run test:e2e -- tests/e2e/d233-reception-signal.spec.ts` si `SyncPage.tsx` change.
- `npm run verify` sur l'assemblage, par ORCH, au moment C (α et β ensemble ; puis l'étape 2 à son moment C).

## Hors périmètre

- `imports/service.ts` (`IMPORT_PLACE`) et `documents/package.ts` (`ANON_PLACE`) : non alignés dans cette tranche (décision 2 d'ORCH). Ils refusent déjà sur le seul signe « autre volume » (le premier partout, `imports/service.ts` l. 1726-1731 ; le second sous Windows seulement, `package.ts` l. 553-559).
- La source choisie par la personne : méthode `chosenSourceLink` (sauf la ligne l. 1405, si la forme d'`atItsPlace` change, sans changement de sens) et sa fonction de message (décision 9).
- `oneExternalSnapshot` (zone SD, modifiée par la branche en pause) : son texte de refus `copyReadRefusal(true, 'ELOOP')` reste inchangé (limite, décision 17).
- `copyReadRefusal` et les textes d'historique des gestes reçus (publication, abandon, version cédée) : inchangés (limite, décision 17).
- `changeFolder` (point 12, à la reprise de SD), `materialize` du magasin, `copyFileAtomic`.
- `documents.importFile` (point 16 du propriétaire, non répondu) : hors de la tranche ; si une tranche le reprend, elle passe après l'étape 1 (décision 17).
- Tout autre fichier de `src/`, la zone propre de CF (`src/core/connectors/**`, `src/backend/modules/connectors/**`, `src/renderer/features/connectors/**` ; hors `catalog.ts` et `sync/**`, annoncés à CF), la grille des droits (`permissions.ts`, `pilot-rights.tsx`) : le chantier en pause « grille des droits » (UC08) n'est pas touché ; `catalog.ts` reçoit trois entrées par un passage étroit annoncé (décision 8 d'ORCH).

## Partage accepté et passages (P-6)

- **Annonces P-6** (décision 10) : une annonce dans le journal de **chaque titulaire actif** des fichiers de passage, versée par ORCH le 2026-11-16 (moment A de D-233), à la fin de chaque journal. Le texte versé fait foi.
  - `catalog.ts` : UC08, K, AP, SEC, IDENTITE, SAV, PIL, CF et SD ;
  - `core/handlers.ts` (file `core/**` de la zone UC08) : UC08 et SD ; COORD aussi (ligne `TECH.capture-operations` du registre), dans la ligne de `LIVRAISONS.md` ;
  - `api/core.ts`, `action-labels.ts` (COORD) : ligne de `docs/coordination/LIVRAISONS.md` ;
  - `documents/service.ts` (zone SD) : annonce commune avec `D233-RECEPTION-SIGNAL`, dans `sync-documents.md` ;
  - `app/settings.ts` : bloc de COORD de `LIVRAISONS.md` (14-c).
  - Les annonces portent toutes la phrase exacte : « Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts reçoit trois entrées par un passage étroit annoncé, avant les tranches en pause (précédent D-152). »
- **Zone SD en pause** (`claude/chantier-sd-documents`). Partage accepté, comme pour D-231, avec une annonce d'ORCH dans le journal de `docs/conception/propositions-2026-10-17/sync-documents.md` :
  - étape 1 : `documents/service.ts`, pour les seules fonctions listées plus bas ;
  - étape 2 : `sync/contents.ts`, `sync/service.ts` (une ligne, si besoin), `src/core/contracts/api/sync.ts` (un champ facultatif) et `src/core/sync/files-summary.ts` (une phrase) ; à son moment A, l'étape 2 annonce aussi à CF (`connecteurs-familles.md`), qui tient `src/backend/modules/sync/**` « (CF8, avec SD) ».
  - La tranche durcit, par un passage, des fonctions qui restent à leurs titulaires (UC42.replication-documents, UC42.contenu-espace-point, UC42.fichiers-c5).
  - **Revue de la branche en pause (résultat vérifié, moment A)** : tête `36705141`, base commune `8df60d85` (2026-10-25, antérieure à D-229 : aucun `copyLink`, `atItsPlace` ni `COPY_PLACE` à sa base). Sur `documents/service.ts`, ses blocs touchent des champs de la classe et son constructeur, `summary`, `syncOne`, `syncPreparedOne`, `oneExternalSnapshot`, `pathToOpen`, `versionFile`, `setArchived`, `importVersion`, des types en tête de fichier et les méthodes neuves de `sd-FUITE-PC`. Aucune des fonctions de ce passage. Voisins à fusionner avec soin à la reprise de SD : `pathToOpen`, `oneExternalSnapshot` et `syncOne`, appelants de `copyLink` ou de `prepareReleve`.
- **Fonctions de tranches intégrées et closes en D-232, touchées par un passage étroit** :
  - étape 1 : `holdTemplateVersionFile` et `discardTemplateDraft`, seulement à la ligne qui lève le refus de place ; la méthode `chosenSourceLink`, seulement la ligne l. 1405 et sans changement de sens, si la forme d'`atItsPlace` change (D231-MODELES-SANS-LIEN) ;
  - étape 2 : `placeLocated`, seulement à la ligne qui lève le refus de place ; `foldersInPlace` et `deepFolderInPlace` : relevé et verdict de place (étape 2, confirmé à son moment A) (D231-RECEPTION-PLACE).
  - Si l'une de ces tranches est relancée, elle passe d'abord.
- **`src/backend/util/place.ts`** (décisions 1 et 17 d'ORCH) : `D231-PLACE-NFD` est close (D-232). La règle de place aura une ligne au registre, `TECH.regle-place` (titulaire COORD, qu'ORCH exerce), inscrite à l'intégration de 1b-α (décision 14-h : `samePlace` existe ; `placeVerdict` et `readPlaceSync` sont prévues). Cette tranche y passe pendant les étapes 1 et 2 (titulaire unique : modification à l'étape 1, session 1b-α ; appel sans modification à l'étape 2, sauf annonce à son moment A). `place.ts` revient à ORCH après l'étape 2. Les `atItsPlace` de `documents/service.ts` et de `projectfile/shared.ts` sont attribués à l'étape 1 pendant sa durée, puis reviennent à ORCH. `imports/service.ts` n'est pas touché. `samePlace` est inchangée.
- **Rangs dans les files** : la tranche passe sur `src/core/access/catalog.ts` et sur la file `core/**` **avant** les tranches en pause, qui se replaceront après elle ; le précédent est D-152. Liste complète (décision 10) :
  - `catalog.ts` : `cf-CF-Tb`, `uc08-RJ`, puis, « à leur tour », `uc08-T1a`, `uc08-T1g-n`, `uc08-T2a` (UC08), `ap-T6` (rang peut-être sans objet : `AP-T6-REPONSES`, close, a déjà touché `catalog.ts`), `ap-T9`, `ap-T15`, `ap-T14` (AP), `sd-T3`, `sd-T3d`, `sd-T11`, `sd-T4`, `sd-T4p` (SD, inscrites à leur moment A), les tranches de CF qui s'y inscrivent, `SAV-2` (rang peut-être sans objet : il n’est pas utilisé par SAV-2, CAT-1 de sa fiche), `sec-SEC-2a-cat` et `pil-PIL-CR-2` ;
  - file `core/**` : les tranches en pause d'UC08 et de SD (`sd-T0n`, `sd-T0j`, `sd-T6r` sur `phases.ts`) ; `uc08-G1c` (retirée, remplacée par P1a, close) : sans objet.
- **Files de passage, une tranche à la fois**, inscription au registre au moment A :
  - `src/core/access/catalog.ts` : trois entrées seulement ;
  - `src/backend/modules/core/handlers.ts` (file `core/**` de la zone UC08, en pause) : trois gestionnaires seulement (près des `workspace.*` existants, l. 193-205) ;
  - `src/core/journal/action-labels.ts` (COORD) : deux libellés seulement ;
  - `src/core/contracts/api/core.ts` (COORD) : trois méthodes et leurs types ; ligne du journal `docs/CONTRACTS.md` par ORCH ;
  - `src/backend/app/settings.ts` : le champ `mountPermits` et le passage étroit sur `update` (décision 12), annoncé à COORD (14-c).
- **Fichiers partagés sans chantier actif autre que COORD** (champ par champ ou ligne par ligne) : `src/backend/app/settings.ts` (`RAPPEL.notification-bureau`, A4-CORBEILLE-RAPPELS, clos), `src/backend/app/backend-app.ts` (COORD : `TECH.controle-acces-api`, `TECH.capture-operations`), `src/renderer/features/registry.ts` (COORD : `UC08.encarts-module` et autres), `src/backend/modules/projectfile/shared.ts` (D229-DOSSIER-RESERVE, F2 et D231-PLACE-NFD, clos), `src/core/ui/templates.ts`, les deux essais du menu et `tests/e2e/a1-menu-simple.spec.ts` (A1-MENU-SIMPLE et F2, clos). La ligne de COORD de `LIVRAISONS.md` cite `api/core.ts`, `action-labels.ts`, `settings.ts`, `handlers.ts`, `backend-app.ts`, `util/place.ts` et `registry.ts` (gardés par ORCH au dernier tour, 14-k).

## Ordre de passage

Proposition d'ORCH, inscrite au moment A. Rang 0 : condition remplie (décision 7 d'ORCH).

| Rang | Tranche | Fichiers | Condition |
|---|---|---|---|
| 0 | D-232 : D231-RECEPTION-PLACE (relance 4 `a7255d30`, intégrée en `be9a45cb` ; correctifs `a617a2ec`, `beb95686`), D231-MODELES-SANS-LIEN (relance 5 `d70f52a6`, intégrée en `b70e5008` ; correctifs `1ea03ffb`, `7cbc13af`, `6bac8d62`, `bfbd5fb7`, `a83ba773`), D231-PAQUET-WX (relance 4 `b991d7f3`, intégrée en `feee23ce` ; correctif `a2cfa1bf`) ; D231-PLACE-NFD close | `contents.ts`, `documents/service.ts`, `package.ts`, `util/bounded-file.ts` | **remplie** : intégrées, vérifiées et closes sur `integ-g48` `605b8de2` (`docs/revue/VERIFICATION_D232_2026-11-16.md`) |
| 1a | D233-RECEPTION-SIGNAL | `sync/contents.ts` (cycle, `receive`, erreur typée), `sync/service.ts` (`syncNowCycle`), `api/sync.ts`, `core/sync/files-summary.ts`, `SyncPage.tsx`, 3 essais | sur `integ-g48` `605b8de2`, en parallèle de 1b |
| 1b-α | D233-DISQUE-SANS-LETTRE étape 1, session backend | `place.ts`, `settings.ts`, `mount-port.ts`, `mount-permits.ts`, `backend-app.ts`, `core/handlers.ts`, `api/core.ts`, `catalog.ts`, `action-labels.ts`, `projectfile/shared.ts`, `documents/service.ts`, 4 essais | sur `integ-g48` `605b8de2`, en parallèle de 1a ; annonces P-6 versées ; `d3-ancien-d66-abandonne` classée (décision 4) |
| 1b-β | D233-DISQUE-SANS-LETTRE étape 1, session interface | `features/mounts/**`, `registry.ts`, `templates.ts`, 2 essais du menu, `a1-menu-simple.spec.ts`, 2 essais | sur le commit de α, une fois le contrat figé et relu ; même branche |
| 2 | Intégrations de 1a et de 1b, dans un ordre libre | aucun fichier commun ; `docs/CONTRACTS.md` reçoit deux lignes distinctes (`api/sync.ts`, `api/core.ts`) par ORCH | 1b : α et β au même moment C ; fusion à blanc et `npm run verify` sur l'assemblage |
| 3 | D233-DISQUE-SANS-LETTRE étape 2 (moment A, P-7) | `contents.ts` (`RECEPTION_PLACE`, `FolderRefusal`, `folderAtItsPlace`, `FolderMemo`, `deepFolderInPlace`, `foldersInPlace`, `existingAt` pour la cause, la cause dans `receive`, plus `placeLocated` si gardé), `api/sync.ts`, `files-summary.ts`, au besoin `sync/service.ts` et `SyncPage.tsx`, 1 essai | après l'intégration de 1a **et** de 1b |
| 4 | Troisième recette Windows (point 10 a, une seule exécution) | essais D231 et D233, dont `d233-disque-sans-lettre-windows.test.ts` | après le rang 3, intégré et vérifié sous Linux |

**Files par fichier** (ajouts aux cellules du registre) :

| Fichier | File |
|---|---|
| `sync/contents.ts` | D231-RECEPTION-PLACE (close, D-232) → D233-RECEPTION-SIGNAL → D233-DISQUE-SANS-LETTRE étape 2 → tranches de SD à leur reprise |
| `api/sync.ts`, `core/sync/files-summary.ts`, `sync/service.ts`, `SyncPage.tsx` | D233-RECEPTION-SIGNAL → D233-DISQUE-SANS-LETTRE étape 2 (seulement si besoin) → SD |
| `documents/service.ts` (zone SD) | … → D231-MODELES-SANS-LIEN (close, D-232) → D233-DISQUE-SANS-LETTRE étape 1 (1b-α) → `sd-FUITE-PC` (en pause) → SD ; `uc08-REGEN-P` à son tour (en file, après PIL-V) |
| `util/place.ts` | D231-PLACE-NFD (close, D-232) → D233-DISQUE-SANS-LETTRE, étapes 1 et 2 (ligne `TECH.regle-place` inscrite à l'intégration de 1b-α ; modification en 1b-α ; appel sans modification à l'étape 2) → ORCH après l'étape 2 |
| `projectfile/shared.ts` | D229-DOSSIER-RESERVE, F2, D231-PLACE-NFD (clos) → D233-DISQUE-SANS-LETTRE étape 1, 1b-α (`atItsPlace` : titulaire unique pendant sa durée, puis ORCH ; réglage d'essai éventuel) |
| `app/settings.ts` | D233-DISQUE-SANS-LETTRE étape 1, 1b-α (`mountPermits` ; passage étroit sur `update`) |
| `catalog.ts`, file `core/**` | D233-DISQUE-SANS-LETTRE étape 1 (1b-α) passe avant les tranches en pause, qui se replacent après (liste complète ci-dessus ; précédent D-152) |
| `api/core.ts` (COORD) | D233-DISQUE-SANS-LETTRE étape 1 (1b-α), une tranche de contrat à la fois |
| `action-labels.ts` (COORD) | D233-DISQUE-SANS-LETTRE étape 1 (1b-α) passe avant les libellés de SAV-2 et SAV-4 (SAV en pause), qui se replacent après (précédent D-152) ; une écriture à la fois |
| essais du menu (`a1-menu-defaut`, `a1-menu-personne-seule`, `a1-menu-simple.spec.ts`) | D233-DISQUE-SANS-LETTRE étape 1, 1b-β |

Les sessions de développement tournent sous Sonnet, en arbre isolé.

## Points ouverts au propriétaire

Les points 1 et 2 sont construits selon la lecture d'ORCH (décision 6 d'ORCH, maintenue par ORCH au second tour). Elle est réversible et reste à confirmer par le propriétaire ; ce n'est jamais une décision du propriétaire.

1. **Qui peut lever le refus en équipe.**
   - Lecture d'ORCH de « fait comme tu recommandes », réversible, à confirmer : tout compte qui a le droit d'écrire dans l'espace, le même droit que « Régler le dossier des documents de ce poste ». En mode « Personne seule », la personne peut toujours.
   - **Conséquence, pour information** (dernier tour, 14-b) : l'autorisation est un réglage du poste, mais elle demande le droit d'écrire dans l'espace. Un compte qui n'a pas ce droit (compte en lecture ; hypothèse : aussi un compte limité à un projet) ne peut donc pas lever le refus sur son propre poste : le partage reste injoignable pour lui, l'ouverture de la copie est refusée et, après l'étape 2, les versions reçues ne sont pas posées sur ce poste tant qu'un compte qui peut modifier l'espace ne l'a pas autorisé. Le message et la rubrique le disent (« Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste. ») ; le bouton est inactif avec cette explication.
   - Autres choix : l'Administrateur seul ; ou le droit « Modifier ou désactiver un compte », comme le retrait de l'exigence de code (D-50) ; ou, de plus, **« tout compte de ce poste »** (entrée `always`, comme `profile.update`, règle du poste) : cela demande de relever le plafond de `tests/unit/access.test.ts` (85, atteint), donc une décision du propriétaire.
   - La tranche construit la proposition (droit d'écrire dans l'espace).
2. **Raison obligatoire.**
   - Lecture d'ORCH de « fait comme tu recommandes », réversible, à confirmer : non. L'avertissement, la case à cocher et la trace (qui, quand, quel dossier) suffisent.
   - Autre choix : oui, une raison courte gardée dans la trace, comme D-50.
3. **Pour information** : un disque **qui a une lettre** et qui est aussi monté dans un dossier créé par Project OS est refusé depuis D-229 et D-231 (« pas à sa place »). Ce refus n'est pas levable, conformément à l'option (a) du point 8 : rien n'est lu ni écrit à travers un lien. Rien ne change ici, sauf demande contraire. L'essai Windows le vérifie (décision 11).
4. **Pour information — écart du message avec le texte de l'option (c).** Le texte de (c) dit « un message qui dit quoi faire (donner une lettre au disque ou déplacer le dossier) ». Le message retenu par ORCH (décision 11, choix d'ORCH, réversible) dit : « retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier) », puis « Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste. » (chemin valable dans les trois modèles de menu, 14-a). Raison : donner une lettre au disque sans retirer le point de montage laisse un disque avec lettre monté dans le dossier, et ce cas est refusé sans levée possible (point 3). C'est une lecture du code, non éprouvée sous Windows ; l'essai Windows sur disque virtuel le vérifie, s'il tourne. Ce n'est pas une décision du propriétaire ; il peut demander l'autre texte.
5. **Pour information — limite de la source choisie** (décision 9, choix d'ORCH, réversible) : une jonction vers un disque sans lettre sur le chemin d'une source choisie par la personne, sous la racine, n'est pas refusée, y compris un dossier créé par Project OS, quand la personne y choisit elle-même un fichier source ; ce même dossier reste refusé pour les gestes de document (choix d'ORCH, réversible ; 14-i).

## Points ouverts à ORCH

Tranchés au moment A (décisions 1 à 17) : P-1, l'alignement d'`IMPORT_PLACE` et d'`ANON_PLACE`, le rang de la rubrique dans « Complet », le classement des deux branches, la source choisie, les annonces P-6, le message, le passage sur `update`, les essais du menu, le découpage, les textes non touchés, le réglage d'essai, la ligne `TECH.regle-place`, le point 16. Tranchés au dernier tour (choix d'ORCH, réversibles) : le chemin du message (14-a), le compte sans le droit d'écrire (14-b), l'annonce du passage sur `update` (14-c), la mutation 13 b (14-d), le statut de la décision 6 (14-e), les rangs sans objet (14-f), le commentaire l. 21 de `a1-menu-simple.spec.ts` (14-g), l'inscription de `TECH.regle-place` à l'intégration de 1b-α avec le titulaire COORD (14-h), la limite de la source choisie (14-i), les fichiers de COORD de `LIVRAISONS.md` (14-k). Restent :

- **Revue des branches au lancement** : à refaire après `git fetch --all --prune` (le moment A a lu les refs locales, sans fetch).
- **`TECH.regle-place`** : à inscrire au tableau « Responsabilités » à l'intégration de 1b-α (après `TECH.chemin-dans-dossier`), responsable `COORD` (une cellule « ORCH » donnerait un bloquant `RESPONSABLE_INCONNU`, `scripts/controle/overlaps-lib.mjs` l. 89-96 et 461-465).
- **`ap-T6` et `SAV-2`** : rangs peut-être sans objet sur `catalog.ts` (preuves à la décision 10) ; leur retrait de la cellule du registre relève d'ORCH.

## Hypothèses

- Le comportement de libuv décrit au constat. Il n'est éprouvé par aucun essai : les essais Windows réels existants n'utilisent que le chemin de volume du **même** disque.
- Sous Linux, un dossier relevé par `lstat` a un chemin réel lisible. Un montage FUSE en panne, dont `realpath` échoue, serait refusé et levable, mais il est de toute façon inutilisable.
- Le nom du dossier d'un document est son identifiant, d'où des libellés sans chemin.
- Le refus d'écriture par un dossier à la place de `settings.json` vaut sous root : lu dans le code de `writePrivateFileDurable` (renommage d'un fichier sur un dossier), non éprouvé ici.

## Limites (à écrire dans le code et dans `docs/DECISIONS.md`)

- **Si l'hypothèse libuv est fausse sous Windows**, deux cas :
  - Node voit la jonction comme un lien : elle est refusée comme lien, ce qui est le refus sûr, mais il n'est pas levable ;
  - `realpath` rend un chemin `\\?\Volume{…}\` au lieu d'échouer : le verdict est `elsewhere`, non levable, et cela contredirait « laisser le choix ».
  - L'essai sur disque virtuel le montrerait. ORCH réexaminerait alors la règle, par exemple en tenant un chemin réel de cette forme pour illisible.
- **FAT32 et exFAT**, ou `ino` non persistant : l'autorisation peut cesser de correspondre (après un redémarrage, ou une entrée sortie du cache). Le refus revient et la personne autorise de nouveau : la question revient.
  - Un volume sans numéro (`ino` à 0) réduit la clé au chemin et au volume.
- Un échange du dossier entre le contrôle et l'usage reste traversé pour les dossiers, faute d'`openat` dans Node. C'est la limite déjà écrite de D-229 et D-231.
- `settings.json` est modifiable à la main par le compte du poste. L'autorisation protège contre un autre membre qui écrit dans le dossier partagé, pas contre la personne elle-même.
- **`IMPORT_PLACE` et `ANON_PLACE` non alignés** (décision 2 d'ORCH) : le retrait des reliquats d'import ne parcourt jamais l'entrée ; la copie anonymisée vit dans un dossier de travail privé.
- **Source choisie par la personne** (décision 9 d'ORCH) : une jonction vers un disque sans lettre sur le chemin d'une source choisie sous la racine n'est pas refusée, y compris un dossier créé par Project OS, quand la personne y choisit elle-même un fichier source ; ce même dossier reste refusé pour les gestes de document (choix d'ORCH, réversible ; 14-i). La source est lue comme aujourd'hui.
- **Compte sans le droit d'écrire dans l'espace** (14-b) : il ne peut pas lever le refus sur son poste ; il voit qui peut le faire, et le bouton est inactif. Un dossier refusé le reste pour lui tant qu'un compte qui peut modifier l'espace ne l'a pas autorisé sur ce poste.
- **Entre l'intégration de l'étape 1 et celle de l'étape 2**, la réception (`folderAtItsPlace` et `deepFolderInPlace`, ancienne règle) pose encore à travers un disque monté sans lettre que les documents refusent. L'ordre impose l'étape 2 avant la troisième recette Windows ; cette limite reste écrite jusque-là.
- **Textes inchangés** (décision 17) : le relevé d'un `.one` sur demande (`oneExternalSnapshot`) garde le texte OneNote générique, et les historiques des gestes reçus (publication, abandon, version cédée) disent « lien » pour un disque monté sans lettre non autorisé. Le refus est quand même noté dans la mémoire des refus récents, et la rubrique le montre.
- **Icône de la rubrique** : `ux-icones` accepte une rubrique sans icône (repli neutre signalé). La rubrique « Disques montés dans un dossier » s'en tient à ce repli ; `src/renderer/components/icons.tsx` n'est pas touché.
- La mémoire des refus se perd au redémarrage. Le dossier y revient à son prochain usage.
- La levée à l'écran n'est prouvée que sous Windows, et seulement si l'essai sur disque virtuel tourne. Sous Linux, elle est prouvée par le backend réel et l'essai de l'écran rendu, pas par un parcours de bout en bout.

## Fichiers attribués

### Étape 1, session 1b-α (backend) — branche `claude/d233-disque-sans-lettre`, base `integ-g48` `605b8de2`

- `src/backend/util/place.ts` (passage, titulaire unique pendant les étapes 1 et 2, ligne `TECH.regle-place` inscrite à l'intégration de 1b-α, décisions 1, 17 et 14-h : ajout de `placeVerdict`, de `readPlaceSync` et du relevé du volume injectable, défini une seule fois (forme synchrone ; forme asynchrone au même endroit si `ReservedIo` en a besoin, décision 16) ; `samePlace` inchangée ; rendu à ORCH après l'étape 2)
- `src/backend/app/mount-permits.ts` (nouveau)
- `src/backend/workspace/mount-port.ts` (nouveau)
- `src/backend/app/settings.ts` (seulement le champ `mountPermits`, sa borne et sa valeur par défaut ; et le passage étroit sur `AppSettingsStore.update`, l. 106-115 : si une étape après le remplacement de la mémoire échoue (dossier ou écriture), valeur en mémoire rétablie et erreur rendue, pour tous les réglages ; décisions 12 et 14-c)
- `src/backend/app/backend-app.ts` (seulement le rattachement du port dans `attach` et les méthodes `mounts`, `allowMount`, `forgetMount`, avec leur trace)
- `src/backend/modules/core/handlers.ts` (seulement les trois gestionnaires `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount`)
- `src/core/contracts/api/core.ts` (seulement ces trois méthodes et leurs types)
- `src/core/access/catalog.ts` (seulement ces trois entrées, `r` et `w`, aucune `always`)
- `src/core/journal/action-labels.ts` (seulement les deux libellés `workspace.mount_allowed`, `workspace.mount_forgotten`)
- `src/backend/modules/projectfile/shared.ts` (seulement `ReservedIo` pour le relevé du volume, `atItsPlace` (titulaire unique pendant l'étape 1, décision 1) et `inspectReserved` pour le contrôle, le libellé et le message ; et, si l'essai par le dispatcher l'exige, un réglage d'essai exporté sur le modèle de `COPY_PLACE`, accepté (décision 17), dit dans la livraison)
- `src/backend/modules/documents/service.ts` (seulement `COPY_PLACE` pour le relevé du volume, `atItsPlace` (titulaire unique pendant l'étape 1, décision 1), `copyLink` avec le libellé qu'il tire lui-même et une aide privée `placeRefusalOf`, `folderLinkRefusal`, `templateLinkRefusal`, la ligne qui lève le refus de place dans `assertFolderInPlace`, `assertTemplatePathInPlace`, `holdTemplateVersionFile`, `discardTemplateDraft` et `prepareReleve` ; et la seule ligne l. 1405 de la méthode `chosenSourceLink`, si la forme d'`atItsPlace` change, sans changement de sens (décision 9))
- `tests/unit/d233-place-regle.test.ts`
- `tests/unit/d233-autorisations-poste.test.ts`
- `tests/integration/d233-disque-sans-lettre.test.ts`
- `tests/unit/d233-disque-sans-lettre-windows.test.ts`
- Essais : section « Étape 1, session 1b-α » ; commande : « Commandes à exécuter et à rendre », session 1b-α.

### Étape 1, session 1b-β (interface) — même branche, partie du commit de α une fois le contrat figé et relu

- `src/renderer/features/mounts/**` (nouveau)
- `src/renderer/features/registry.ts` (seulement l'import et l'entrée du module `mounts`)
- `src/core/ui/templates.ts` (seulement la clé `disques-montes` dans « Plus » du modèle « Personne seule », juste après `documents-folder` ; `COMPLET` inchangé, décision 3)
- `tests/unit-web/a1-menu-defaut.test.ts` (seulement les nombres de rubriques, l. 32, 34 et 38)
- `tests/unit/a1-menu-personne-seule.test.ts` (seulement la liste `KNOWN`, l. 11-14, la liste de « Plus », l. 37, les nombres 23 des l. 46, 50 et 64, et les commentaires qui les donnent, l. 2 et 9 ; décision 13)
- `tests/e2e/a1-menu-simple.spec.ts` (seulement l'entrée « Disques montés dans un dossier » de `SOUS_PLUS`, juste après « Dossier des documents », l. 20 ; le texte seul du commentaire l. 21 (« juste après « Dossier des documents » », devenu faux, 14-g) ; et le compte des lignes : commentaire l. 88, aujourd'hui « 7 + 15 + Aide » pour 16 entrées de `SOUS_PLUS`, déjà inexact ; l'expression `DIRECTES.length + SOUS_PLUS.length + 1` de la l. 90 suit d'elle-même ; décision 13)
- `tests/unit-web/d233-rubrique-disques.test.ts`
- `tests/e2e/d233-rubrique-disques.spec.ts`
- Essais : section « Étape 1, session 1b-β » ; commande : « Commandes à exécuter et à rendre », session 1b-β.

## Étape 2 — fichiers prévus, attribués par ORCH à son moment A (non attribués avant) ; branche `claude/d233-disque-sans-lettre-2`

Numéros relus sur `605b8de2` ; la session les relit sur sa base, après `D233-RECEPTION-SIGNAL`.

- `src/backend/modules/sync/contents.ts` : seulement `RECEPTION_PLACE` (l. 280, relevé du volume), `FolderRefusal` et `folderRefusal` (l. 283-286, cause), `folderAtItsPlace` (l. 297-307), `FolderMemo` (l. 313-318, verdict gardé), `deepFolderInPlace` (l. 324-343) et `foldersInPlace` (l. 366-401) pour le relevé et le verdict de place (étape 2, confirmé à son moment A), `existingAt` (l. 1216-1229, seulement la cause rendue), `placeLocated` (l. 1185-1206, seulement la ligne qui lève le refus de place) et, dans `receive` (l. 1249-1296), le seul ajout de la cause au signal (l. 1273-1274).
- `src/core/contracts/api/sync.ts` : seulement un champ facultatif de `SyncFilesSummary`.
- `src/core/sync/files-summary.ts` : seulement une phrase de `describeNotPlaced`.
- `src/backend/modules/sync/service.ts` : seulement l'entrée de `summarizeFiles`, si le signal l'exige.
- `src/renderer/features/sync/SyncPage.tsx` : seulement si la carte « Fichiers » ne rend pas déjà la liste des phrases (une ligne, passage annoncé).
- `src/backend/util/place.ts` : appelé, non modifié, sauf annonce à son moment A.
- `tests/integration/d233-disque-sans-lettre-reception.test.ts`
- Essais : section « Étape 2 » ; commande : « Commandes à exécuter et à rendre », étape 2.

## Journal

- 2026-11-16 — **Moment A (ORCH), relecture sur `integ-g48` `605b8de2`** (lecture seule, aucun fichier du dépôt modifié) :
  - décisions d'ORCH 1 à 8 écrites (rubrique « Décisions d'ORCH ») ;
  - références relues : lignes corrigées partout ; écarts au plan relevés et ajustés (méthode `chosenSourceLink` ; `deepFolderInPlace` et `FolderMemo` pour l'étape 2 ; `placeOfHeld` au lieu d'`isInItsPlace` ; `removeTemplateFile` rend `'folder-link'` ; injection du partage ; nombres des deux essais du menu) ;
  - branches non intégrées qui touchent un fichier attribué à l'étape 1 : 116 (aucune ne touche `place.ts`, `projectfile/shared.ts`, les deux essais du menu ni un fichier nouveau ; aucune ne porte les fonctions de la tranche). 113 sont de l'ancienne lignée (base commune `a168adf8`, premier commit, sans code) ; `chantier-sd-documents` : partage accepté, aucune fonction du passage ; `d3-ancien-d66-abandonne` : classée (décision 4) ; `sm-07-studio-lecture-sans-ecriture` : changement déjà intégré (décision 4) ;
  - contrôle automatique : `node scripts/controle/check-overlaps.mjs --statique`, lancé depuis `/home/user/wt-g48` : **« Verdict : aucun chevauchement trouvé »** (0 bloquant nouveau, 0 bloquant connu, 102 points « à examiner » déjà connus). Limite : les lignes D233 ne sont pas encore au registre de l'arbre ; le contrôle est à refaire après leur inscription.
- 2026-11-16 — **Moment A (ORCH), second tour** (lecture seule de `integ-g48` `605b8de2`) :
  - décisions d'ORCH 9 à 17 écrites ; décision 6 maintenue par ORCH au second tour (choix d'ORCH, à confirmer par le propriétaire) ;
  - constats de la relecture adverse du premier tour appliqués : annonces P-6 à chaque titulaire actif et liste complète des tranches (décision 10, textes préparés dans le dossier de travail d'ORCH) ; message sans la lettre seule et cas Windows « disque avec lettre encore monté » (décision 11) ; ancienne section 8 b retirée, essai de garde gardé (décision 9 ; les constats sur la racine « dossier de l'espace » et sur la marche de `chosenSourceLink` tombent) ; passage étroit sur `AppSettingsStore.update` et essai rouge (décision 12) ; `a1-menu-simple.spec.ts` attribué et dans la commande e2e (décision 13) ; wording du registre (décision 14 ; la ligne `D233-RECEPTION-SIGNAL` est laissée à l'autre session) ; découpage α et β (décision 15) ; mineurs (décision 16) ;
  - faits relus pour ce tour : `settings.ts` l. 106-115 (`this.data` l. 109 avant l'écriture l. 113) ; `files.ts` l. 368-385 (`writePrivateFileDurable`) ; `package.ts` l. 551-557 ; `end-notices.ts` l. 63-64 et 74-75 ; `shared.ts` l. 61-69 et 133 ; `access.test.ts` l. 176-178 et 85 lignes `always(` dans `catalog.ts` ; `a1-menu-simple.spec.ts` l. 17-34, 88 et 90 ; `sm-07` : `247f9fa2` et `a212feaa` absents, `git cherry` un seul « + », `a212feaa^2` ancêtre ; journaux des titulaires et leur dernière entrée ; `overlaps-lib.mjs` l. 89-96 et 461-465 (un responsable « ORCH » serait inconnu) ;
  - contrôle automatique : `node scripts/controle/check-overlaps.mjs --statique`, lancé depuis `/home/user/wt-g48` : code de sortie 0, **« Verdict : aucun chevauchement trouvé »** (0 bloquant nouveau, 0 bloquant connu, 102 points « à examiner » déjà connus) ; même limite : lignes D233 pas encore au registre ;
  - essai en mémoire des lignes prévues (ce n'est pas le contrôle des chevauchements) : un script du dossier de travail lit le registre de l'arbre en lecture seule, y insère en mémoire les lignes de `registre.md` (deux chantiers, `UC42.signal-reception-non-posee`, `UC42.disque-sans-lettre`, `TECH.regle-place`), lit les deux fiches D233 du dossier final, puis appelle `parseRegistry`, `parseFiche`, `detectAttributionOverlaps`, `checkRegistry` et `applyKnown` de `overlaps-lib.mjs`, sans git. Résultat : aucun bloquant, verdict calculé « aucun chevauchement trouvé ». Pour cette tranche : 7 « information » (attributions conditionnelles partagées avec IDENTITE, SD, AP et SEC sur `catalog.ts` et `documents/service.ts`) et 15 « à examiner » (12 `FICHIER_ATTRIBUE_AILLEURS` sur des fichiers de COORD, 1 `FICHIER_PARTAGE` sur `documents/service.ts`, 2 `UC_PARTAGE` sur UC-42 et UC-26, communs aux deux tranches). `TECH.regle-place` est lue avec le responsable `COORD` et l'état « intégré ». Un premier passage a relevé deux `FICHIER_HORS_ATTRIBUTION` (chemins courts dans `UC42.disque-sans-lettre`) : chemins complets écrits, relevés disparus ;
  - branches non intégrées qui touchent `settings.ts` ou `a1-menu-simple.spec.ts` : 113, toutes de l'ancienne lignée `a168adf8` ; aucune autre (refs locales, sans fetch ; vérifié au dernier tour : `git merge-base` et `git diff --name-only` sur les 129 refs distantes non intégrées) ;
  - revue indépendante et verdict du moment A : à inscrire par ORCH.
- 2026-11-16 — **Moment A (ORCH), dernier tour et versement** (arbre isolé sur `605b8de2`) :
  - décisions d'ORCH 14-a à 14-k appliquées (choix d'ORCH, réversibles, jamais des décisions du propriétaire) : chemin « Toutes les rubriques > » ; compte sans le droit d'écrire (`FORBIDDEN`, explication, bouton inactif, point 1 au propriétaire) ; passage sur `update` annoncé à COORD ; mutation 13 b ; décision 6 « maintenue par ORCH » ; rangs sans objet et `uc08-REGEN-P` ; commentaire l. 21 ; `TECH.regle-place` non inscrite au moment A ; limite de la source choisie ; ligne de COORD ;
  - versés : cette fiche, les lignes du registre (chantier, `UC42.disque-sans-lettre`, files de passage), les annonces P-6 (UC08, K, AP, SEC, IDENTITE, SAV, PIL, CF, SD, COORD) ;
  - contrôle au versement, lignes D233 inscrites : `node scripts/controle/check-overlaps.mjs --statique` : code 0, « **Verdict : aucun chevauchement trouvé** », 0 bloquant nouveau, 0 bloquant connu, 114 « à examiner », 59 informations ; `--statique --chantier D233-DISQUE-SANS-LETTRE` : code 0, « aucun chevauchement trouvé », 13 « à examiner » (11 `FICHIER_ATTRIBUE_AILLEURS` sur des fichiers de COORD : `registry.ts`, `backend-app.ts`, `handlers.ts`, `api/core.ts`, tous annoncés à COORD ; 2 `UC_PARTAGE`, UC-42 et UC-26), 7 informations (attributions conditionnelles partagées avec IDENTITE, SD, AP et SEC sur `catalog.ts` et `documents/service.ts`) ;
  - état : « actif » ; lancement de 1b-α par ORCH après ce versement (D-233).
