# D233-DISQUE-SANS-LETTRE — disque monté sans lettre : refus limité au dossier, levable par la personne

- **UC** : UC-42, UC-26
- **État** : « actif » (lancement immédiat après le versement du moment A, D-233) ; base `integ-g48` `605b8de2` ; sessions sous Sonnet en arbre isolé ; branche `claude/d233-disque-sans-lettre` (1b-α, puis 1b-β, puis 1c sur la même branche ; 1c : avenant D-234) ; étape 2 : `claude/d233-disque-sans-lettre-2`, attribuée à son moment A (2026-11-16, lu sur `integ-g48` `8d3602eb` ; section « Étape 2 » des « Fichiers attribués »), lancée après le moment C de l'étape 1 (1b-α, 1b-β et 1c), depuis le commit de cette intégration.
- **Décision confirmée** (texte exact du propriétaire, 2026-11-15, section D-226, point 14, prise en deux temps ; lancement : D-233 par ORCH) :
  - d'abord : « a juste la 14 explique toi car sa peut être bloquant de refuser directement » (l'option (a) est retirée) ;
  - puis : « 14c, fait comme tu recommandes mais en laissant le choix car on peut pas ce permettre que suite a une erreur tout le logiciel est bloqué ».
- **Ce que la réponse et le texte de l'option (c) choisie confirment** :
  - le refus ne vaut que si **les deux signes sont réunis** : le volume du dossier diffère de celui de son dossier parent **et** son chemin réel ne se relève pas ;
  - il ne vise que les **dossiers créés par Project OS** sous la racine, jamais le dossier choisi par la personne ;
  - le texte de (c) dit que le message dit **quoi faire** (« donner une lettre au disque ou déplacer le dossier ») ; le message retenu ne conseille pas la lettre seule (décision 11 d'ORCH, confirmée par le propriétaire le 2026-11-16, point 17 (c) : « 15 et 17 c'est bon je suis tes recommandations » ; point 4 des « Points ouverts au propriétaire ») ;
  - le **choix est laissé à la personne**, sans que tout le logiciel soit bloqué.
- **Lecture d'ORCH** (écrite entre crochets au point 14 de `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`, l. 126 ; à relire par le propriétaire, non reprise comme décision) :
  - le refus ne vise que ce dossier ;
  - la personne peut le lever pour ce dossier.
- **Proposition d'ORCH** (non tranchée, à ratifier ; voir « Points ouverts au propriétaire ») :
  - la levée vaut « sur ce poste » ;
  - le choix est tracé et réversible ;
  - une autorisation illisible ne vaut pas autorisation ;
  - elle n'est jamais posée par défaut ni par une variable d'environnement.
- **Décision du propriétaire du 2026-11-16** (D-234, point 17, message cité en entier comme au point 17 de la section D-226 de `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`) : « 17 j'ai pas tout compris mais il faut la (b) Pas de raison obligatoire : il y a déjà un avertissement, une case à cocher et une trace (qui, quand, quel dossier). (d) Un fichier que vous choisissez vous-même reste lu comme aujourd’hui : vous l’avez désigné en connaissance de cause. et enfin « tout compte du poste » pour (a). » Effets : section « Avenant D-234 ». Ce que « tout compte du poste » veut dire dans le code est une lecture d'ORCH, réversible, à confirmer (avenant, section 2). Le point 17 (c) est confirmé ensuite, le même jour, après une nouvelle explication : « 15 et 17 c'est bon je suis tes recommandations ».
- **Décision voisine** (confirmée) : point 13, « fait toute tes recommandations », option (a) : « un signal à l’écran, sans jamais refuser l’opération reçue » (tranche `D233-RECEPTION-SIGNAL`). Une version reçue non posée est signalée à l'écran, et l'opération reçue n'est jamais refusée : le point fait foi.
- **Statut visé** : UC-42 et UC-26, pour cette règle : « intégré (Linux) », jamais « vérifié ». La levée réelle sous Windows n'est vérifiée qu'à la troisième recette (point 10 a), et seulement si l'essai sur disque virtuel ne se saute pas.
- **Base** : `integ-g48` à `605b8de2` (D-232 intégrée, vérifiée et poussée). Tous les numéros de ligne de cette fiche sont relus sur `605b8de2` (2026-11-16), sauf mention contraire. Pour l'étape 2, la session les relit sur sa base (après `D233-RECEPTION-SIGNAL`, qui modifie `sync/contents.ts`).
- **Sessions** (décision 15 d'ORCH ; avenant D-234) : étape 1 en trois sessions, **1b-α** (backend), puis **1b-β** (interface), puis **1c** (« tout compte du poste », D-234, en deux parties : serveur, puis écran), sur la branche `claude/d233-disque-sans-lettre` ; étape 2 sur `claude/d233-disque-sans-lettre-2`. α, β et 1c sont intégrées au même moment C : jamais un refus livré sans le choix à l'écran, ni avec le droit d'avant D-234.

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
6. **Points ouverts au propriétaire 1 (qui peut lever le refus en équipe) et 2 (raison obligatoire)** : **répondus par le propriétaire le 2026-11-16** (D-234, point 17). Décision du propriétaire (texte exact) : « tout compte du poste » pour (a) ; « (b) Pas de raison obligatoire ». Lecture d'ORCH, réversible, à confirmer (avenant D-234, sections 2 et 5, choix A10) : tout compte actif choisi sur ce poste, même en lecture seule ou limité à un projet, par la marque `anyAccount` sur les trois méthodes, et non par une entrée `always` comme le décrivait l'option ; un poste sans compte choisi ou un compte désactivé ne peut pas lever le refus ; retirer une autorisation et voir la liste sont aussi ouverts à tout compte actif ; le plafond des méthodes toujours permises (85) n'est pas relevé. En mode « Personne seule », la personne le peut toujours. Avant D-234, 1b-α (`50ea7ab2`) a construit la lecture d'ORCH d'alors (droit d'écrire dans l'espace, même droit que « Régler le dossier des documents de ce poste » ; décision 14-b pour un compte sans ce droit) et 1b-β (`99f011aa`) l'écran qui va avec : la session 1c les remplace avant le moment C (avenant D-234). Le point 3 (disque avec lettre) reste pour information.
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
11. **Message de refus** : il ne conseille jamais la lettre seule. Fin de chaque message : « … retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier) », sans autre phrase (la phrase de la décision 14-b, « Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste. », écrite par 1b-α dans les messages et recopiée par 1b-β dans la rubrique, est retirée par la session 1c : avenant D-234). Ce chemin vaut dans les trois modèles de menu (« Toutes les rubriques » reste toujours en bas, `src/core/ui/templates.ts` l. 18-19 ; chemin corrigé au dernier tour, 14-a : « Plus > » ne valait que dans « Personne seule »). L'écart avec le texte de (c), qui cite la lettre, est signalé au propriétaire pour information (point 4). Essai Windows : cas « disque avec lettre encore monté dans le dossier » : verdict `elsewhere`, `allowMount` refusé.
12. **`settings.json` : passage étroit sur `AppSettingsStore.update`** (`src/backend/app/settings.ts` l. 106-115). Texte de l'annonce (bloc de COORD dans `docs/coordination/LIVRAISONS.md`, dernier tour, 14-c) : « `src/backend/app/settings.ts` : champ `mountPermits` et passage étroit sur `AppSettingsStore.update` : si une étape après le remplacement de la mémoire échoue (dossier ou écriture), la valeur en mémoire est rétablie et l’erreur rendue, pour tous les réglages ; effet voulu sur `rememberRecent` (la liste des espaces récents de la session ne change plus si l’écriture échoue) ». C'est un défaut latent d'aujourd'hui : `this.data` est remplacé l. 109, avant `mkdirSync` l. 110 et l'écriture l. 113. Essai rouge d'abord : écriture refusée, puis `mountPermitted` reste faux, et un autre réglage garde aussi sa valeur. Attribué (1b-α) et annoncé à COORD.
13. **Essais du menu** : `tests/e2e/a1-menu-simple.spec.ts` est attribué (seulement l'entrée « Disques montés dans un dossier » de `SOUS_PLUS`, le compte des lignes et, au dernier tour (14-g), le texte seul du commentaire l. 21) et entre dans la commande e2e. L'attribution de `tests/unit/a1-menu-personne-seule.test.ts` est élargie (nombres l. 46, 50 et 64, commentaires l. 2 et 9, `KNOWN`, « Plus ») : acceptée.
14. **Wording du registre** (ligne `D233-DISQUE-SANS-LETTRE`) : « (… section D-226, point 14, option (c), « en laissant le choix » ; « pour ce dossier » : lecture d'ORCH ; « sur ce poste » : proposition d'ORCH, à ratifier) ».
15. **Découpage de l'étape 1 en trois sessions (1c : avenant D-234).**
    - 1b-α (backend) : `place.ts`, `settings.ts`, `mount-port.ts`, `mount-permits.ts`, contrat `api/core.ts`, `core/handlers.ts`, `catalog.ts`, `action-labels.ts`, trace, `projectfile/shared.ts`, `documents/service.ts` ; essais `d233-place-regle`, `d233-autorisations-poste`, `d233-disque-sans-lettre` et Windows ; mutations.
    - 1b-β (interface) : `features/mounts/**`, `registry.ts`, `core/ui/templates.ts`, les deux essais du menu, `a1-menu-simple.spec.ts`, l'essai unit-web et l'e2e. Elle part du commit de α une fois le contrat figé et relu.
    - α et β sont intégrées au même moment C : jamais un refus livré sans le choix à l'écran.
    - Branches : `claude/d233-disque-sans-lettre` (α, puis β, puis 1c sur la même branche ; β part du commit de α, 1c de `99f011aa`, partie serveur puis partie écran : avenant D-234, choix A4) ; étape 2 : `claude/d233-disque-sans-lettre-2`.
    - Avenant D-234 : session **1c** (« tout compte du poste »), intégrée au même moment C que α et β.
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

## Avenant D-234 (2026-11-16)

Base de lecture : `integ-g48` `944221f7`. Hors synchronisation, son code est celui de `ee7c81c4` et de `605b8de2` (`git diff --name-only` ne liste, pour ces deux écarts, que des fichiers de `docs/` et de la synchronisation). Les numéros de ligne marqués `50ea7ab2` (1b-α) ou `99f011aa` (1b-β) sont relus dans ces commits. La session 1c relit tout sur sa base (choix A4).

### 1. Décisions du propriétaire (2026-11-16)

- **Point 17** (message cité en entier, comme au point 17 de la section D-226 de `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`) : « 17 j'ai pas tout compris mais il faut la (b) Pas de raison obligatoire : il y a déjà un avertissement, une case à cocher et une trace (qui, quand, quel dossier). (d) Un fichier que vous choisissez vous-même reste lu comme aujourd’hui : vous l’avez désigné en connaissance de cause. et enfin « tout compte du poste » pour (a). »
  - **(a) renversé** : « tout compte du poste » peut lever le refus. Cette réponse remplace la lecture d'ORCH de la décision 6 (« droit d'écrire dans l'espace ») et la décision 14-b (un compte sans ce droit ne peut pas lever le refus). Ce que « tout compte du poste » veut dire dans le code est une **lecture d'ORCH** (section 2), pas la décision elle-même.
  - **(b) confirmé** : « Pas de raison obligatoire ».
  - **(d) confirmé** : « Un fichier que vous choisissez vous-même reste lu comme aujourd’hui » ; la source choisie par la personne reste hors de la règle (décision 9).
  - **(c) confirmé ensuite, le même jour**, après une nouvelle explication (texte exact : « 15 et 17 c'est bon je suis tes recommandations ») : le message ne conseille pas la lettre seule (décision 11).
- **Points voisins du même jour, hors de cette fiche** : 12 (« il faut lancer la correction des maintenant ») : tranche `D234-CHANGEMENT-DOSSIER` ; 15 (« je comprend pas explique toi mieux », puis la même phrase que pour (c)) : risque ratifié, rien à construire ; 16 (« oui lance le chantier de suite ») : tranche `D234-IMPORT-DOCUMENT-SANS-LIEN`.

### 2. Lecture d'ORCH de (a) (réversible, à confirmer ; jamais une décision du propriétaire)

- **Ce que l'option disait.** Le texte que le propriétaire avait sous les yeux décrivait « tout compte de ce poste » comme une entrée `always` (« comme `profile.update`, règle du poste »), qui demande de relever le plafond des méthodes toujours permises (fiche, point 1 des « Points ouverts au propriétaire », l. 468 à `ee7c81c4` ; `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` l. 129, texte commité).
- **Ce qu'ORCH construit, et qui diffère.** La marque `anyAccount` (« permise à tout compte actif de l'équipe ») sur les trois méthodes : **tout compte actif choisi sur ce poste**. Les écarts avec une entrée `always` (section 3, dernière colonne) :
  - un poste sans compte choisi, en équipe, ne peut pas lever le refus (avec `always`, il le pourrait) ;
  - un compte désactivé ne le peut pas (avec `always`, il le pourrait) ;
  - le plafond des méthodes toujours permises (85) n'est pas relevé.
- **Raisons.**
  - La réponse (b) s'appuie sur « une trace (qui, quand, quel dossier) ». Avec `always`, un poste sans compte choisi ou un compte désactivé écrirait la trace au nom du **profil du poste** (`syncActor`, `src/backend/modules/access/service.ts` l. 878-882 : un compte absent ou inactif laisse le profil comme auteur), pas d'un compte de l'équipe. Avec `anyAccount`, la trace nomme toujours un compte actif.
  - Un compte désactivé ne doit plus agir dans l'espace : c'est la règle de `decide` pour toute méthode qui n'est pas `always` (`src/core/access/decision.ts` l. 245-247).
  - Le commentaire de la marque le dit : « Aucune méthode « toujours permise » en plus » (`src/core/access/catalog.ts` l. 27).
- **Extension, à confirmer (choix A10).** La réponse porte sur « qui peut lever le refus », c'est-à-dire `workspace.allowMount`. ORCH ouvre aussi à tout compte actif `workspace.forgetMount` (retirer une autorisation, même posée par un autre compte) et `workspace.mounts` (voir les deux listes).
- « Du poste » se lit aussi comme un appui à la proposition d'ORCH « la levée vaut sur ce poste » : lecture, pas décision.
- L'autorisation reste un réglage du poste. Elle vaut donc pour **tous les comptes** qui ouvrent cet espace sur ce poste, quel que soit le compte qui l'a posée. La trace dit lequel.
- Ces écarts sont écrits au propriétaire, pour information et à confirmer (point 1 des « Points ouverts au propriétaire »).

### 3. Résultat vérifié par lecture : la marque `anyAccount` réalise « tout compte actif de ce poste », sans relever le plafond

**Confirmé**, avec une condition sur le résultat de `workspace.mounts` (titres, fin de cette section).

- **La marque.** `anyAccount` (`src/core/access/catalog.ts` l. 22-29) : « Accordée à tout compte actif de l'équipe […] même sans aucune attribution ». Elle est réservée aux « méthodes qui n'ouvrent aucune donnée de projet **par elles-mêmes** » (l. 24-26). Elle porte aujourd'hui sur 9 méthodes : `methods.list` et `methods.get` (l. 192-193), `projects.list` (l. 208), `projects.create` (l. 211, une méthode `w`), les quatre `boardmodel.*` (l. 905-908) et `search.run` (l. 1004).
- **La décision.** `decide` (`src/core/access/decision.ts` l. 233-294), l. 268-275 : si aucune attribution ne couvre la cible, que la méthode porte `anyAccount`, que la cible est l'espace (`target.projectId === null`) et qu'elle est résolue, l'appel est accordé (« permise à tout compte actif de l’équipe »). Les trois méthodes visent `WS` (`{ kind: 'workspace' }`, `catalog.ts` l. 98) : la cible est l'espace, jamais `unresolved` (`src/core/access/targets.ts` l. 104-105 et 136-137). La nature (`r` ou `w`) n'entre pas dans `decide`.
- **L'aperçu.** `effectiveCapability` (l. 304-328), l. 315-316 : « Permise à tout compte actif de l’équipe. » `access.myPermissions` montre donc les trois méthodes accordées à tout compte actif.
- **Le plafond.** `tests/unit/access.test.ts` compte les méthodes de statut `always` (l. 120) et les borne à 85 (l. 178 ; dernier commentaire « 84 + 1 = 85 », l. 176). Une méthode `anyAccount` garde le statut `precise` (garde de `tests/unit/partage-projet.test.ts` l. 101). **Le plafond n'est pas relevé.** 85 lignes `always(` dans `catalog.ts` (`grep -c`) ; 1b-α n'en ajoute aucune (`50ea7ab2`, `catalog.ts` l. 153-157).

| Cas | Ce qui décide (relu à `944221f7`) | Avec `anyAccount` sur les trois méthodes (choix d'ORCH) | Avec une entrée `always` (texte de l'option) |
|---|---|---|---|
| Compte actif sans attribution | `decide` l. 268-275 | permis | permis (`decide` l. 236) |
| Compte en lecture seule (rôle de lecture sur tout l'espace) | aucune attribution d'écriture ne couvre ; puis l. 268-275 | **permis** (1b-α : `FORBIDDEN`) | permis |
| Compte limité à un projet | ses attributions de projet ne couvrent pas une cible « espace » (`scopeCovers`) ; puis l. 268-275 | **permis** (1b-α : `FORBIDDEN`) | permis |
| Compte dont la permission porte une règle | règle sans objet visé : `failedRules`, rien d'accepté (l. 257-262) ; puis l. 268-275 | permis | permis |
| Compte désactivé | l. 245-247 : « Opération refusée : le compte « X » est désactivé. » | **refusé** | **permis**, trace au nom du profil du poste (`syncActor` l. 880) |
| Poste sans compte choisi, en équipe | l. 237-244 : « Opération refusée : aucun compte n’est choisi sur ce poste pour cet espace d’équipe. Choisissez votre compte dans « Membres et rôles ». » | **refusé** ; `workspace.mounts` aussi : la rubrique ne se remplit pas sans compte | **permis**, trace au nom du profil du poste |
| Compte protégé dont le coffre a perdu le code | `callerAccount` (`src/backend/modules/access/service.ts` l. 721-728) lève avant `decide` | refusé, comme toute méthode non `always` | permis, sauf marque `callerChecked` (`check`, l. 990-995) |
| Mode « Personne seule » | `check` s'arrête l. 981 (`if (!this.isTeam()) return;`) | permis, inchangé | permis |
| Garde « lire l'élément » | l. 1013-1031 : elle exige un élément ; une cible « espace » n'en a pas (`elementOf`, l. 827-829) | sans effet | non jouée (`always` sort avant, l. 990-995) |
| Lecture seule d'un compte de portée partielle (`partialWriteRule`, `src/core/access/partial-write.ts` l. 193-214) | appelée **nulle part** hors de son fichier (`grep` sur `src/` à `944221f7`) ; la tranche RO-2 d'UC08, en pause, l'appliquera | sans effet aujourd'hui ; demande transmise à UC08 (P-9, choix A8) | sans effet |
| Espace « ouvert en lecture seule » | aucun mode d'ouverture en lecture seule (seul `src/backend/workspace/station-folder.ts` l. 42 ouvre une base en lecture seule, hors session) ; une base qui refuse l'écriture fait échouer la trace | l'autorisation est retirée, l'erreur rendue (jamais une autorisation sans trace : `50ea7ab2`, `mount-permits.ts` l. 109-135) | idem |
| Projet prêté ou donné | `lentWriteGate`, appelée seulement pour une écriture dans un projet (`src/backend/modules/core/projects.ts` l. 197-229, `phases.ts` l. 736 et 775) | sans effet (cible « espace ») | sans effet |
| Copie reçue « en lecture seule » | garde `write` de `src/backend/modules/core/handlers.ts` l. 128-139, autour des gestionnaires d'objets et de projets seulement | sans effet | sans effet |
| Autres gardes des modules | `guardApi` : `access` (`access/index.ts` l. 159-172) et `meetings` (`items.transition` seulement, `meetings/index.ts` l. 101-107) | sans effet | sans effet |
| Écriture d'une opération de service | `authorizeServiceWrite` ne joue que pendant une opération de service (`session.ts` l. 429-438) | sans effet | sans effet |
| Plafond de `tests/unit/access.test.ts` (l. 178) | compte des méthodes `always` | inchangé (85) | 88 > 85 : essai rouge |

- **La trace (qui).** `session.record` (`src/backend/workspace/session.ts` l. 441-462) écrit l'auteur `historyActor` (l. 221-224) : le compte actif choisi sur ce poste (`syncActor`, `access/service.ts` l. 878-882) ou, en mode « Personne seule », le profil du poste. **Ce qui change** : l'auteur peut désormais être un compte en lecture seule ou limité à un projet ; la trace le nomme toujours (`events.actor_name`). Sans compte choisi, ou avec un compte désactivé, rien n'est écrit : le refus vient avant le gestionnaire. La trace est sans projet : elle n'est rendue qu'à un administrateur de l'espace (choix A3).
- **Les listes gardées des méthodes `anyAccount`** passent de 9 à 12. Il y en a quatre, pas une :
  - `tests/unit/partage-projet.test.ts` l. 96-101 (liste exacte, statut `precise`) et l. 104-114 (`decide` : compte actif permis, compte désactivé refusé ; boucle l. 106) ;
  - `tests/integration/access.test.ts` l. 158-160 (méthodes accordées à un compte sans attribution, lues par `access.myPermissions` ; le commentaire l. 158 dit encore « cinq ») ;
  - `tests/qualite/droits-balayage.spec.ts` l. 74-77 et 114-115 (`ANY_ACCOUNT`, « les neuf ») : suite qualité, hors `npm run verify` (configuration propre, `tests/qualite/playwright.config.ts`) ;
  - `tests/qualite/droits-propagations.spec.ts` l. 49-53 : attend **5** méthodes accordées, déjà faux à `ee7c81c4` (9 depuis T9b ; lu, non lancé), même suite qualité. Corrigé par 1c (5 → 12, choix A6).
- **Branches non intégrées** (P-8, refs locales, sans `git fetch` : lecture seule) : `git log --remotes --not ee7c81c4 -S anyAccount -- src tests` ne rend rien ; aucune ne contient `workspace.mounts` ; aucune branche `claude/d234-*`. Balayage par base commune sur les fichiers de 1c : journal de cette fiche, entrée de l'avenant (C-37).
- **Condition : un résultat sans donnée de projet.** Le commentaire de la marque (l. 24-26) la réserve aux méthodes qui n'ouvrent aucune donnée de projet par elles-mêmes ; les listes qui en ont sont filtrées (`projects.list`, `search.run`). Or `workspace.mounts` rend des libellés avec le **titre** d'un document ou le **nom** d'un modèle (`mountLabelOf`, `50ea7ab2`, `mount-port.ts` l. 70-83 : « Dossier du document « Titre » »), et `filterResult` (`access/service.ts` l. 1196 et suivantes), seul endroit où le résultat d'un appel est filtré (`filterApiResult`, `access/index.ts` l. 174-181, appliqué à chaque résultat par `dispatcher.ts` l. 395), n'a aucun cas pour elle. Sans filtre, un compte limité au projet P lirait le titre d'un document du projet Q. Avant D-234, ce compte recevait `FORBIDDEN` sur `workspace.mounts` (`r(…, WS)`) : la question est neuve. D'où le choix A2 : un cas de plus dans `filterResult`, décidé par la règle existante des fichiers sources (décision O-14 d'ORCH).

### 4. Ce que 1b-α (`50ea7ab2`) et 1b-β (`99f011aa`) ont construit (résultat vérifié par lecture des commits)

- **Catalogue** : `catalog.ts` l. 153-157 : commentaire « lecture d'ORCH de « fait comme tu recommandes », à confirmer » (l. 153-154) et trois entrées `r` et `w` sur `WS` (l. 155-157) ; aucune `always`.
- **Contrat** : `api/core.ts` l. 174-200 : `StationMount` et `StationMounts`, avec `canAllow: boolean` (l. 198-199). Mineur, pour la revue de 1b-α : le bloc est inséré entre le commentaire « État du nom de session du poste (F2) » (l. 173) et `NameStatus` (l. 202), qui perd son commentaire.
- **Gestionnaires** : `core/handlers.ts` l. 185-196 : `canAllowMount`, qui lit `access.myPermissions` (l. 190-196) ; l. 219-228 : les trois gestionnaires, qui rendent `ctx.app.mounts(await canAllowMount())`. `backend-app.ts` l. 384-386 : `mounts(canAllow)`. `mount-permits.ts` l. 88-94 : `view(workspaceId, canAllow)` ; traces l. 129 (`workspace.mount_allowed`) et l. 145 (`workspace.mount_forgotten`), dont le résumé reprend le libellé gardé.
- **Phrase de 14-b, côté serveur** : `mount-port.ts` l. 56-57 : `MOUNT_WHO` (« Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste. »), ajoutée à la fin de trois messages : `projectfile/shared.ts` l. 151-152 (`unletteredText`, constante du module hors d'`inspectReserved` ; importation l. 35), `documents/service.ts` l. 713 (`folderLinkRefusal`) et l. 752 (`templateLinkRefusal`) (importation l. 72). Libellés génériques déjà là : `MOUNT_LABEL_DOCUMENTS` (l. 60, exporté) et `MOUNT_LABEL_TEMPLATES` (l. 61, non exporté) ; `mountLabelOf` l. 70-83.
- **Écran (1b-β)** : `features/mounts/MountsPage.tsx` l. 106 : `const locked = !mounts.canAllow;` ; l. 121-123 : explication `MOUNTS_WHO` montrée quand `locked` ; **deux boutons** inactifs quand `locked` : « Autoriser ce dossier sur ce poste… » (l. 142) et « Retirer l’autorisation » (l. 168), `disabled={busy || locked}`, avec `aria-describedby`. `features/mounts/mounts-model.ts` l. 15-16 : `MOUNTS_WHO`, **seconde copie** de la phrase de 14-b.
- **Essais** :
  - `tests/integration/d233-disque-sans-lettre.test.ts` : l. 60 (`WHO`), l. 62-65 (messages attendus avec `WHO`), l. 167 (`canAllow` vrai), l. 515-544 (compte en lecture : `FORBIDDEN`, `canAllow` faux l. 532 et vrai l. 542 ; l. 535 et 541 sur `WHO`) ;
  - `tests/unit/d233-autorisations-poste.test.ts` l. 150-156 (`canAllow` ; l. 156 `view('A', false)`) ;
  - `tests/unit-web/d233-rubrique-disques.test.ts` : l. 15 (lit `mount-port.ts` en texte), l. 85 (phrase absente pour un compte qui peut), l. 116-138 (état inactif : l. 118 « Autoriser… », l. 126 « Retirer l’autorisation », l. 130-133 compare `MOUNTS_WHO` à `MOUNT_WHO` lue dans le source du serveur, l. 136-138), l. 231 (rendu « compte sans le droit »), l. 246 (`MOUNTS_WHO` dans le contrôle des mots), et `canAllow` dans les données des l. 54, 67, 71, 89, 102, 143, 190, 227 et 230 ;
  - `tests/e2e/d233-rubrique-disques.spec.ts` : aucun `canAllow` ni `MOUNT_WHO` (`git grep` sur `99f011aa`).

### 5. Choix d'ORCH (réversibles, à confirmer ; aucun n'est une décision du propriétaire)

- **A1. `canAllow` retiré du contrat** (plutôt que gardé toujours vrai). Raisons :
  - avec `anyAccount` sur les trois méthodes, tout appelant qui reçoit le résultat de `workspace.mounts` peut aussi appeler `workspace.allowMount` et `workspace.forgetMount` : même cible, même marque, même chemin dans `decide` (section 3). Le champ vaudrait toujours vrai : un champ mort du contrat ;
  - le contrat d'origine de cette fiche (§ 3) ne rendait que `{ refused, allowed }` ;
  - il n'a jamais été livré : 1b-α, 1b-β et 1c sont intégrées au même moment C ; une seule ligne du journal `docs/CONTRACTS.md` par ORCH, pour le contrat final ;
  - les gestionnaires ne lisent plus `access.myPermissions` : `canAllowMount` est supprimée. Ce retrait va dans la partie écran de 1c (section 6) : jusque-là, avec `anyAccount`, `canAllowMount` rend vrai pour tout compte qui peut appeler `workspace.mounts`.
- **A2. Titre montré par la règle existante du module des droits pour un fichier sous `files/`, au point unique de filtrage des résultats** (décision O-14 d'ORCH ; CH-12 : jamais une seconde règle). `workspace.mounts`, `workspace.allowMount` et `workspace.forgetMount` rendent tous trois `StationMounts` ; leur résultat passe par `filterResult` comme celui de tout appel (`filterApiResult`, `src/backend/modules/access/index.ts` l. 174-181, appliqué par le dispatcher à chaque résultat, `src/backend/api/dispatcher.ts` l. 395). La partie serveur de 1c, par un passage étroit annoncé (P-6 : UC08, file du registre l. 1048, et IDENTITE, PIL et SD ; précédents D-152 et `UC36-C1-NOYAU`) :
  - **extrait en une seule méthode** (nom libre, par exemple `readsFile(account, path)`) la règle que `check` applique aux fichiers sources (`src/backend/modules/access/service.ts` l. 1075-1078 à `944221f7` : `resolveTarget({ kind: 'path', param: 'path', outside: 'workspace' }, { path }, this.lookup)`, puis `fileReaders(this.lookup.relativeFile!(path))`, puis `decide` pour chaque lecture rendue) ; `check` l'appelle à la place de ces lignes, sans changer son comportement (la garde « fichier hors de l'espace : permis », l. 1074, et le message de refus restent dans `check`) ;
  - ajoute **un cas** pour les trois méthodes dans le `switch` des résultats objets de `filterResult` (l. 1205-1239), qui appelle cette méthode pour chaque entrée des deux listes, avec le chemin complet (dossier de l'espace suivi de `path`, comme le paramètre que lit `check`) : libellé gardé si elle répond vrai ; sinon « Un dossier des documents » (`MOUNT_LABEL_DOCUMENTS`) pour `files/documents/<id>/…` et « Un dossier des modèles » (`MOUNT_LABEL_TEMPLATES`, exporté par 1c) pour `files/documents/modeles/<id>/…` ; libellé générique aussi si `relativeFile` ne place pas le chemin dans l'espace (hypothèse : jamais, par construction) ;
  - mode « Personne seule » : rien n'est filtré (`if (!this.isTeam()) return result;`, l. 1200) ; dossier du partage : `MOUNT_LABEL_SHARED`, inchangé ; les deux listes (refusés récemment et autorisés) sont filtrées ;
  - **le chemin (`path`) reste rendu** (décision O-13 d'ORCH) : il sert à autoriser et à retirer ; jamais affiché (contrat `api/core.ts` l. 184-185 à `50ea7ab2`). L'identifiant d'un document qu'il contient est aléatoire, sans titre ni contenu. Limite, pour information au propriétaire : depuis D-234, un compte limité à un projet reçoit, dans cette rubrique, l'identifiant du dossier d'un document d'un autre projet ; avant D-234, `workspace.mounts` lui était refusé.
  - **Ce que répond la règle existante** (résultat vérifié par lecture à `944221f7` et `50ea7ab2`, aucun essai lancé) : `fileReaders` (l. 4906-4915) rend, pour `files/documents/…`, `items.get`, `documents.get`, `documents.pathToOpen` et `shell.openPath` ; `resolveTarget` (`src/core/access/targets.ts` l. 194-213) retient le premier segment qui est un UUID : un document donne l'objet et son projet ; un modèle, élément connu hors projet (traces `document_template` sans projet, `documents/service.ts` l. 1161 et suivantes), donne l'espace ; `decide` (`src/core/access/decision.ts` l. 233-294) : une portée de projet ne couvre pas la cible « espace » (`scopeCovers`, l. 53-58), seul `shell.openPath` (`anyScope`, `catalog.ts` l. 188) y passe sur n'importe quelle portée. D'où :
    - **rôle en lecture seule de 1b-α** (groupes `projects` et `documents` en lecture, sur tout l'espace ; `tests/integration/d233-disque-sans-lettre.test.ts` l. 520-526 à `50ea7ab2`) : `documents.get` (groupe `documents`, `catalog.ts` l. 385) couvre le document : **titre montré** ; le modèle (cible « espace », portée « tout l'espace ») : **nom montré** ;
    - rôle limité au projet Q (groupe `documents` en lecture sur Q) : document de Q : titre ; document de P : « Un dossier des documents » ; modèle : « Un dossier des modèles » ;
    - rôle qui n'a que la lecture des modèles (groupe `templates`) : « Un dossier des modèles » (`documents.getTemplate` n'est pas une lecture de `fileReaders`) ;
    - compte sans attribution : libellés génériques.
  - **Écartés** : la décision `items.get` seule (`itemReader`), une décision `documents.getTemplate` à part et une aide `mountSubjectOf` (brouillon r3) : une seconde règle à côté de celle des fichiers ; un filtre dans `core/handlers.ts` (brouillon r2). `mountLabelOf` reste la seule lecture du chemin dans `mount-port.ts`.
  - `settings.json` garde le libellé avec le titre (fichier du poste, lisible par la session du système, comme la base de l'espace : limite écrite).
- **A3. Résumé de la trace : le libellé gardé, sans calcul par auteur.** Les deux traces (`workspace.mount_allowed`, `workspace.mount_forgotten`, `mount-permits.ts` l. 129 et 145 à `50ea7ab2`) ont `projectId: null` (l. 160). Un événement sans projet n'est rendu qu'à un administrateur de l'espace : `history.list` (`filterHistoryEvents`, `access/service.ts` l. 2412 : `if (!e.projectId && !admin) return false;`) et le Journal (`src/backend/modules/backup/audit.ts` l. 8 et 891, SEC-5). Limite écrite : un administrateur qui ne lit pas ce document voit son titre dans la trace, comme pour toute trace d'espace de 1b-α.
- **A4. Base et découpage de 1c** (ordre de départ d'ORCH, rang 2 ; décision O-16) : 1c part de `99f011aa`, en deux parties lancées séparément sur la même branche : la partie serveur d'abord, puis la partie écran, depuis le commit de la partie serveur relu par ORCH (section 6). Les numéros de ligne de cet avenant sont ceux de `50ea7ab2`, `99f011aa` et `944221f7` ; chaque partie les relit sur sa base.
- **A5. `MOUNT_WHO` et `MOUNTS_WHO` retirées, pas reformulées.** Tout compte actif peut autoriser : la rubrique suffit, aucune phrase « qui » n'est utile. Les fiches D234 ne reprennent jamais `MOUNT_WHO`.
- **A6. `tests/qualite/droits-propagations.spec.ts` corrigé par 1c.** C'est le second fichier de la ligne de fonction `UC36.essais-qualite-anyaccount` (registre l. 682), avec `droits-balayage.spec.ts`. Ses l. 49-53 lisent `access.myPermissions` sans projet pour un compte sans portée ; `decide` accorde alors toute méthode `anyAccount` (`decision.ts` l. 268-275). L'essai attend 5 méthodes ; il y en a 9 depuis T9b, et 12 après 1c. 1c écrit la liste exacte des 12 et `toBe(12)`, avec un commentaire qui cite T9b et D-234. Annonce à COORD (P6-10).
- **A7. Texte de la réception de l'étape 2 aligné sur les textes neutres de la relance 1 du signal** (décision R5 d'ORCH : « version » au lieu de « version reçue », « la modification est gardée »), sans la phrase de 14-b (section 7).
- **A8. Demande à UC08 (P-9).** Quand RO-2 appliquera `partialWriteRule`, `workspace.allowMount` et `workspace.forgetMount` (réglages du poste, `anyAccount`, D-234) doivent passer pour un compte de portée partielle ; sinon sa règle 8 les refuserait par défaut (`partial-write.ts` l. 210-213). Seconde demande : une future tranche de filtrage d'UC08 garde le cas `workspace.*` de `filterResult` et la méthode extraite des fichiers (A2) tels quels, ou les reprend, sans écrire une autre règle.
- **A9. Phrases de la grille des droits**, à recopier telles quelles dans chaque annonce de 1c qui touche ces fichiers :
  - `catalog.ts` : « Le chantier en pause « grille des droits » (UC08) n'est pas touché ; catalog.ts : les trois entrées workspace.mounts, workspace.allowMount et workspace.forgetMount reçoivent la marque anyAccount, par un passage étroit annoncé, avant les tranches en pause (précédent D-152 ; D-234). »
  - `access/service.ts` : « Le chantier en pause « grille des droits » (UC08) n'est pas touché ; access/service.ts : la règle des fichiers sources de check est extraite en une seule méthode, sans changer son comportement, et un cas pour workspace.mounts, workspace.allowMount et workspace.forgetMount est ajouté à filterResult, qui l'appelle (titre d'un document ou nom d'un modèle rendu au seul compte que cette règle laisse lire le dossier), par un passage étroit annoncé, avant les tranches en pause (précédent D-152 ; D-234). »
- **A10. Retirer une autorisation et voir la liste, aussi pour tout compte actif.** La réponse (a) nomme seulement « qui peut lever le refus ». ORCH pose la même marque sur `workspace.forgetMount` et `workspace.mounts`. Raisons : retirer rend le poste plus strict (le refus revient au prochain usage) et n'ouvre aucune donnée ; un compte qui a autorisé par erreur doit pouvoir revenir sur son geste, même en lecture seule ; la liste sert à agir, ses titres sont filtrés (A2). Conséquence, pour information : un compte peut retirer une autorisation posée par un autre ; la trace nomme celui qui retire. Autre choix : `workspace.forgetMount` garde le droit d'écrire dans l'espace (entrée `w` sans marque) ; la liste gardée passe alors de 9 à 11, et le bouton « Retirer l’autorisation » garde un état inactif (donc `canAllow` ou un champ voisin).
- **A11. 1c ne porte pas les corrections des revues de α et de β.** Si ORCH les lui confie, il ajoute avant le lancement, à sa mission et à ses fichiers attribués, les lignes exactes de ces revues, et le dit dans les annonces.
- **A12. Les quatre demandes P-9 de `D234-CHANGEMENT-DOSSIER` sont prises par la partie serveur de 1c** (section 5 bis ; décidé par ORCH, D-234, décision O-1 : la voie de repli de la fiche sœur est supprimée). Raison : `place.ts` a un seul titulaire pendant les étapes 1 et 2 de D233 (registre l. 1068) ; `mount-port.ts`, `mount-permits.ts` et `refusalOf` sont des fonctions de cette tranche (ligne `UC42.disque-sans-lettre`). Un seul écrivain de `walkPlaceSync`, et une seule interprétation des niveaux d'un chemin (CH-12).

### 5 bis. Demandes reçues de `D234-CHANGEMENT-DOSSIER` (P-9) et réponses (choix A12)

Source : brouillon r3 de la fiche sœur (choix 14 ; annonce au journal de cette fiche). Chaque demande est recopiée ici (P-9, CH-10).

1. **Signatures figées.** Demande : déclarer figées, au commit livré de 1c ou à l'intégration de l'étape 1, les signatures de `readPlaceSync`, `placeReads`, `refusalOf`, `mountPermitted`, `mountLabelOf` et `MOUNT_ADVICE`. **Réponse : acceptée.** ORCH les déclare figées **au moment C de l'étape 1** (l'étape b de la fiche sœur part après lui et après l'intégration de `D234-IMPORT-DOCUMENT-SANS-LIEN` : décisions O-2 et O-11), par une ligne du journal de cette fiche : `readPlaceSync`, `placeReads`, `PlaceReads`, `PlaceLevel`, `walkPlaceSync` et son verdict (demande 2), `refusalOf` (méthode privée, appelée par `mountCandidate` et par `folderChangeGuard` de la fiche sœur), `mountPermitted` (avec l'option de la demande 3), `mountLabelOf`, `MOUNT_ADVICE`, `MOUNT_LABEL_DOCUMENTS`, `MOUNT_LABEL_TEMPLATES`, `MOUNT_LABEL_SHARED`, `MountPermits.view`, `allow` et `forget`, et l'aide de disque virtuel (demande 4). Un changement après cette déclaration est annoncé dans le journal de la fiche sœur avant d'être fait.
2. **`walkPlaceSync` dans `place.ts`, `refusalOf` réécrite sur elle.** **Réponse : acceptée** (mission serveur, point S5 ; décision O-1). La fonction relève les niveaux par `readPlaceSync` et rend, pour le **premier niveau qui n'est pas un dossier ordinaire à sa place**, un verdict typé : `link` (lien), `elsewhere` (jonction qui mène hors de sa place), `unletteredMount` (disque monté sans lettre que l'appelant n'admet pas ; l'admission est une fonction passée par l'appelant, consultée pour ce seul verdict), **`other` (autre chose qu'un dossier)** ; sinon aucun verdict. **C'est l'appelant qui décide** : `refusalOf` traduit `other` par `null`, comme aujourd'hui (l. 2317 à `99f011aa`), et garde « niveau demandé à l'autorisation : rendu sans consultation ni note » (`candidate`, l. 2323) et la consultation qui note le refus ; `changeFolder` de la fiche sœur traduit `other` par un refus. Aucun autre appelant ne réinterprète un niveau. Avec la création demandée, la fonction crée le premier niveau absent sans `recursive` (`EEXIST` toléré), puis relève de nouveau **tous** les niveaux, jusqu'au dernier ; la création est un paramètre injectable, jamais une variable d'environnement. L'étape 2 de cette fiche l'appelle dans `foldersInPlace` (`sync/contents.ts`) ; l'étape b de la fiche sœur l'appelle pour le nouveau dossier. `refusalOf` est dans `src/backend/modules/documents/service.ts` (zone SD) : passage annoncé à SD (P6-09, R-10).
3. **Consultation sans note.** **Réponse : acceptée** (point S6) : option `{ note: false }` de `mountPermitted` (`mount-port.ts` l. 43-51 à `50ea7ab2`), portée par `MountPort.permitted` (l. 28) et `MountPermits.permitted` (`mount-permits.ts` l. 65-74), qui ne note alors aucun refus ; défaut : la note, comme aujourd'hui.
4. **Aide de disque virtuel.** **Réponse : acceptée** (point S7) : le bloc du disque virtuel (`tests/unit/d233-disque-sans-lettre-windows.test.ts` l. 108-154 à `50ea7ab2` : création et attache sans lettre par `diskpart`, identifiant du volume, `mountvol`, lettre donnée ensuite, détache dans `finally`) passe dans `tests/helpers/d233-disque-virtuel.ts` (nouveau), avec l'interface `avecDisqueVirtuel(ctx, dossier, async (disque) => { … await disque.donnerLettre() … })` : elle saute (`ctx.skip`) avec les mêmes raisons qu'aujourd'hui (droits d'administrateur, `diskpart`, création, identifiant du volume, point de montage, lettre libre), monte le volume sans lettre sur `dossier` avant d'appeler la fonction, et démonte et détache toujours (`finally`), même après un échec. L'essai de D233 l'appelle ; les gestes du produit restent dans la fonction passée. Limite : sous Linux, ce déplacement n'est prouvé que par `npm run typecheck` et par le saut de l'essai ; il ne tourne qu'à la troisième recette Windows.

### 6. Session 1c (« tout compte du poste »), en deux parties

- **Base** : `99f011aa`, branche `claude/d233-disque-sans-lettre`, en arbre isolé (ordre de départ, rang 2). Intégrée **au même moment C que 1b-α et 1b-β** (rang 3) ; entre-temps, la branche n'est pas intégrée. **Statut visé** : UC-42 et UC-26, pour cette règle : « intégré (Linux) », jamais « vérifié » (UC-42 reste non vérifié, REV-EQ-5).
- **Deux parties, lancées séparément, dans cet ordre** (choix A4 ; niveaux : en-tête) :
  1. **Partie serveur** (niveau 3), depuis `99f011aa` : droits, titres, messages du serveur, demandes P-9. Elle laisse `canAllow` et la constante `MOUNT_WHO` en place : avec `anyAccount`, `canAllowMount` (`core/handlers.ts` l. 190-196) rend vrai pour tout compte qui peut appeler `workspace.mounts`, et la rubrique compile et reste juste sans changement.
  2. **Partie écran** (niveau 2), depuis le commit de la partie serveur **relu par ORCH** : retrait de `canAllow` (contrat, gestionnaires, écran), de `MOUNT_WHO` et de sa copie `MOUNTS_WHO`, et de l'état inactif des deux boutons.
  - Fichiers des deux parties : `mount-port.ts`, `mount-permits.ts`, `tests/integration/d233-disque-sans-lettre.test.ts` et `tests/unit/d233-autorisations-poste.test.ts`, touchés l'un après l'autre, jamais en même temps.
- **Mission de la partie serveur** :
  - S1. `catalog.ts` : `{ anyAccount: true }` sur `workspace.mounts`, `workspace.allowMount` et `workspace.forgetMount` ; leur commentaire cite D-234 (« tout compte du poste », point 17 (a) ; lecture d'ORCH : `anyAccount`, jamais `always` ; plafond 85 inchangé ; titres filtrés par `filterResult`). Le commentaire du champ `anyAccount` (l. 22-29) reçoit une phrase qui nomme ces trois réglages du poste et leur résultat filtré. Groupe, libellés et natures inchangés.
  - S2. Listes gardées, 9 → 12, chacune avec un commentaire qui cite D-234 : `tests/unit/partage-projet.test.ts` (l. 96-101 ; boucle l. 106 étendue aux trois méthodes) ; `tests/integration/access.test.ts` (l. 158-160 ; « cinq » corrigé) ; `tests/qualite/droits-balayage.spec.ts` (`ANY_ACCOUNT` l. 77, « les douze » l. 114 ; et, décision O-15, l'assertion de la l. 150 « toute écriture exécutée contient `alpha.id` » exempte les méthodes de **la même liste** `ANY_ACCOUNT`, jamais une seconde liste, avec un commentaire qui cite D-234 : avec `anyAccount`, `workspace.forgetMount` s'exécute pour Bob sans rien retirer) ; `tests/qualite/droits-propagations.spec.ts` (l. 49-53 : liste exacte des 12, `toBe(12)`, commentaire ; choix A6).
  - S3. Phrase de 14-b retirée des **trois** messages du serveur : `projectfile/shared.ts`, `unletteredText` (l. 151-152) et l'importation (l. 35) ; `documents/service.ts`, `folderLinkRefusal` (l. 713) et `templateLinkRefusal` (l. 752), et l'importation (l. 72). La constante `MOUNT_WHO` reste exportée de `mount-port.ts`, sans usage côté serveur, jusqu'à la partie écran (l'essai unit-web la lit dans le source).
  - S4. Titres (A2) : la règle des fichiers sources extraite en une seule méthode de `access/service.ts`, appelée par `check` et par un cas des trois méthodes dans `filterResult`, et les importations de ce cas ; `MOUNT_LABEL_TEMPLATES` exporté de `mount-port.ts`. La trace garde le libellé (A3) : `mount-permits.ts` ne change pas ses deux résumés.
  - S5. `walkPlaceSync` (demande P-9 n° 2) : fonction nouvelle de `src/backend/util/place.ts` (contrat de la section 5 bis), et `refusalOf` (`documents/service.ts` l. 2311-2329 à `99f011aa`) réécrite sur elle sans changer son comportement. Rien d'autre dans `place.ts` : `samePlace`, `placeVerdict`, `readPlaceSync` et `placeReads` inchangées.
  - S6. Consultation sans note (demande n° 3) : option `{ note: false }` de `mountPermitted`, `MountPort.permitted` et `MountPermits.permitted`.
  - S7. Aide de disque virtuel (demande n° 4) : `tests/helpers/d233-disque-virtuel.ts` (nouveau) et son appel par `tests/unit/d233-disque-sans-lettre-windows.test.ts`.
- **Mission de la partie écran** :
  - E1. `canAllow` retiré (A1) : `StationMounts` = `{ refused, allowed }` ; `canAllowMount` supprimée (`core/handlers.ts` l. 185-196) ; les trois gestionnaires (l. 219-228) rendent `ctx.app.mounts()` ; `MountPermits.view` et `BackendApp.mounts` sans ce paramètre.
  - E2. `MOUNT_WHO` supprimée de `mount-port.ts` (l. 56-57) ; sa copie `MOUNTS_WHO` (`mounts-model.ts` l. 15-16), son affichage (`MountsPage.tsx` l. 121-123) et l'essai qui les compare (`d233-rubrique-disques.test.ts` l. 130-133, et l'importation du source l. 15 si elle ne sert plus).
  - E3. Dans la rubrique, `locked` supprimé : **les deux boutons** « Autoriser ce dossier sur ce poste… » et « Retirer l’autorisation » sont actifs, sauf pendant un geste (`busy`) ; `aria-describedby` de l'explication retiré ; la case de la fenêtre reste exigée. L'état inactif, son explication et leurs essais (l. 116-138, 231) sont retirés ; `canAllow` sort des données d'essai.
- **Fichiers que 1c ne touche pas** : `src/backend/app/settings.ts`, `src/core/journal/action-labels.ts`, `src/renderer/features/registry.ts`, `src/core/ui/templates.ts`, les essais du menu, `tests/e2e/d233-rubrique-disques.spec.ts` (aucun `canAllow` ni `MOUNT_WHO` à `99f011aa`), `tests/unit/access.test.ts` (plafond lu, jamais modifié), et, dans `access/service.ts`, tout ce qui n'est pas S4 : ni `decide`, ni `filterHistoryEvents`, ni le reste de `check`.
- **Essais de la partie serveur, écrits d'abord, rouges contre `99f011aa`** (journaux rouge et vert du fichier final joints ; « R » rouge d'abord, « T » témoin vert avant et après ; les attentes de titre suivent la réponse de la règle existante, A2) :
  - `tests/integration/d233-disque-sans-lettre.test.ts`, en remplacement de l'essai « la lecture seule » de 1b-α (l. 515-544) :
    - (R) **compte en lecture seule** (le rôle de 1b-α : groupes `projects` et `documents` en lecture, sur tout l'espace) : `workspace.mounts` rend le dossier refusé d'un document avec son titre et celui d'un modèle avec son nom ; `workspace.allowMount` réussit ; `mountPermits` est écrit ; la trace `workspace.mount_allowed` nomme ce compte (`events.actor_name`) et porte le libellé gardé ; puis le compte propriétaire génère le document **sans nouvelle autorisation** (elle vaut pour tout le poste) ;
    - (R) **compte en lecture seule qui retire** : `workspace.forgetMount` réussit sur une autorisation posée par le compte propriétaire ; `mountPermits` est vidé ; la trace `workspace.mount_forgotten` nomme ce compte ; le refus revient au geste suivant (A10) ;
    - (R) **compte limité au projet Q** (groupe `documents` en lecture sur Q seulement ; dossiers refusés d'un document de P, d'un document de Q et d'un modèle) : `workspace.mounts` rend « Un dossier des documents » pour P, le titre pour Q, « Un dossier des modèles » pour le modèle ; le JSON entier du résultat ne contient jamais le titre du document de P ni le nom du modèle (rien n'est affirmé sur l'identifiant : décision O-13) ; le résultat de `workspace.allowMount` sur le dossier de P est filtré de même ; puis, P restant autorisé, `workspace.forgetMount` sur Q rend « Un dossier des documents » pour P dans « Autorisés » ; la trace nomme ce compte ; le compte propriétaire voit ensuite le titre de P dans « Autorisés » ;
    - (R) **compte qui n'a que la lecture des modèles** (groupe `templates`) : « Un dossier des modèles » (la règle des fichiers ne lit pas `documents.getTemplate`) ;
    - (R) **compte sans aucune attribution** : `workspace.mounts` réussit, libellés d'un document et d'un modèle génériques ; `workspace.allowMount` réussit ;
    - (T) **aucun compte choisi** (`access.leaveAccount`) : les trois méthodes rendent `FORBIDDEN` avec le texte du contrôle d'accès ; rien n'est écrit ;
    - (T si l'application le permet) **compte désactivé** gardé choisi : `FORBIDDEN`, rien écrit ; sinon la livraison le dit (l'essai de `decide` de `partage-projet.test.ts` le couvre) ;
    - (R) **messages** : les textes exacts des refus de partage, de document **et de modèle** (`templateLinkRefusal`) n'ont plus la phrase de 14-b ; aucun ne contient « peut modifier l’espace » ;
    - (T) mode « Personne seule » : les autres essais de 1b-α, une fois retirée la phrase de 14-b de leurs textes attendus (l. 60-65), restent verts ; les titres y sont rendus.
  - `tests/unit/d233-autorisations-poste.test.ts` : (R) `permitted(…, { note: false })` rend vrai pour un dossier autorisé, faux sinon, et la liste des refusés reste vide ; (T) sans l'option, le refus est noté comme avant.
  - `tests/unit/d233-marche-place.test.ts` (nouveau) : (R) `walkPlaceSync` crée un niveau à la fois, jamais `recursive` (espion de la création injectée) ; (R) `EEXIST` relance le relevé ; (R) un lien posé à la place d'un niveau juste créé est refusé (relevé refait) ; (R) l'admission n'est consultée que pour `unletteredMount`, jamais pour un lien ni pour `elsewhere` ; (R) un fichier ordinaire à la place d'un niveau rend le verdict `other` ; (R) sans création, rien n'est créé et le premier niveau absent arrête la marche ; (T) `refusalOf`, par `mountCandidate` et par les essais de 1b-α et de D231 : un fichier ordinaire à la place d'un niveau ne donne aucun refus de place (comportement gardé).
  - Règle des fichiers sources : (T) les essais existants de `check` sur les fichiers sources restent verts sans changement (la session les nomme dans sa livraison, `git grep -l "le fichier source" tests/`) ; `git grep -n "fileReaders(" src` ne montre que sa définition et la méthode extraite.
  - `tests/unit/partage-projet.test.ts` (R) : 12 méthodes, toutes `precise` ; un compte sans rôle a les trois méthodes du poste ; un compte désactivé ne les a pas. `tests/integration/access.test.ts` (R) : un compte sans attribution a 12 méthodes accordées.
  - `tests/qualite/droits-balayage.spec.ts` et `tests/qualite/droits-propagations.spec.ts` : 12 méthodes ; le second essai du balayage vert avec l'exemption de la l. 150 ; lancés si l'environnement le permet (`sh tests/qualite/avec-trousseau.sh droits-balayage droits-propagations`), sinon « non lancés » avec la raison.
- **Mutations de la partie serveur** (journal rouge joint pour chacune ; entre parenthèses, la différence observée entre l'original et le mutant) :
  - 15. `anyAccount` retiré de `workspace.allowMount` seul : essais « lecture seule », « limité à un projet » et « sans attribution » rouges (`FORBIDDEN` au lieu du résultat) ; garde de `partage-projet` rouge (11 méthodes au lieu de 12) ;
  - 16. `always(...)` au lieu d'`anyAccount` pour `workspace.allowMount` : plafond de `access.test.ts` rouge (86 au lieu de 85 au plus) ; essai « aucun compte choisi » rouge (succès au lieu de `FORBIDDEN`) ;
  - 17. `anyAccount` posé aussi sur `documents.setFolder` : listes gardées de `partage-projet` et d'`access` (intégration) rouges (13 au lieu de 12) ;
  - 18. phrase de 14-b remise à la fin d'un message (partage, document ou modèle) : essai « messages » rouge (texte exact différent) ;
  - 19. cas `workspace.*` retiré de `filterResult` : essais « limité à un projet » et « sans attribution » rouges (titre de P et nom du modèle présents au lieu des libellés génériques) ;
  - 20. cas gardé pour `workspace.mounts` seul : essai « limité à un projet » rouge (titre de P dans le résultat de `workspace.allowMount`) ;
  - 20 b. `workspace.forgetMount` retiré seul du cas : essai « limité à un projet » rouge (titre de P dans le résultat de `workspace.forgetMount`) ;
  - 21. dans le cas, la méthode extraite remplacée par la décision `items.get` seule (seconde règle) : essai « lecture seule » rouge (« Un dossier des documents » au lieu du titre : le rôle de 1b-α n'a pas le groupe `items`) ;
  - 21 b. modèle toujours générique : essai « lecture seule » rouge (« Un dossier des modèles » au lieu du nom) ;
  - 22. trace écrite au nom du profil du poste au lieu du compte choisi : essai « la trace nomme le compte » rouge (`actor_name` du profil au lieu du compte) ;
  - 25. `anyAccount` retiré de `workspace.forgetMount` seul : essai « lecture seule qui retire » rouge (`FORBIDDEN` au lieu du retrait), garde de `partage-projet` rouge (11 au lieu de 12) ;
  - 26. `walkPlaceSync` crée avec `recursive: true` : essai « un niveau à la fois » rouge (un appel au lieu d'un par niveau) ;
  - 27. `walkPlaceSync` consulte l'admission pour un lien ou pour `elsewhere` : essai de l'admission rouge (appel compté au lieu de zéro) ;
  - 28. relevé non refait après une création : essai « lien posé à la place d'un niveau juste créé » rouge (aucun verdict au lieu de `link`) ;
  - 29. `refusalOf` traduit `other` par un refus : témoin « fichier ordinaire, aucun refus de place » rouge (refus au lieu de `null`) ;
  - 30. option `{ note: false }` ignorée : essai « consultation sans note » rouge (un refus noté au lieu d'aucun).
- **Essais de la partie écran, écrits d'abord, rouges contre le commit de la partie serveur relu** :
  - `tests/integration/d233-disque-sans-lettre.test.ts` : (R) **contrat** : les clés du résultat de `workspace.mounts` sont exactement `allowed` et `refused` (l. 167 retirée) ;
  - `tests/unit/d233-autorisations-poste.test.ts` : `view` sans `canAllow` (l. 150-156) ;
  - `tests/unit-web/d233-rubrique-disques.test.ts` : (R) « Autoriser ce dossier sur ce poste… » et « Retirer l’autorisation » sont actifs sans `canAllow` ; (T) les deux sont inactifs pendant un geste (l. 142-147) ; (R) la rubrique ne contient nulle part « peut modifier l’espace », et `mounts-model.ts` n'exporte plus `MOUNTS_WHO` ; un libellé générique est rendu tel quel ; aucun mot proscrit, aucun identifiant.
- **Mutations de la partie écran** : 23. `canAllow` remis dans le résultat : essai du contrat rouge (clé `canAllow` en plus) ; 24. état inactif remis sur « Retirer l’autorisation » seul : essai unit-web rouge (bouton inactif au lieu d'actif) ; 31. explication `MOUNTS_WHO` remise à l'écran : essai unit-web rouge (« peut modifier l’espace » trouvé).
- **Commandes à exécuter et à rendre** :
  - partie serveur : `npm test -- tests/integration/d233-disque-sans-lettre.test.ts tests/unit/d233-autorisations-poste.test.ts tests/unit/d233-place-regle.test.ts tests/unit/d233-marche-place.test.ts tests/unit/d233-disque-sans-lettre-windows.test.ts tests/unit-web/d233-rubrique-disques.test.ts tests/unit/partage-projet.test.ts tests/integration/access.test.ts tests/unit/access.test.ts tests/unit/acces-lecture-seule-regle.test.ts tests/unit/t10-sans-methode-ecriture.test.ts tests/unit/t11-balayage.test.ts tests/integration/t12-echeances-droits.test.ts tests/integration/sm11-versions.test.ts tests/integration/recovery-fields-inventory.test.ts tests/integration/f3b-garde-inventaire.test.ts tests/integration/d231-modeles-sans-lien.test.ts tests/integration/d229-copies-sans-lien.test.ts tests/integration/d229-copies-sans-lien-revue.test.ts tests/integration/d229-copies-sans-lien-r2.test.ts tests/integration/d229-copies-sans-lien-orch.test.ts tests/unit/d229-dossier-reserve.test.ts`, les essais des fichiers sources qu'elle a nommés, puis les commandes `npm test` de 1b-α et de 1b-β ; `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` ; `npm run test:e2e -- tests/e2e/partage-projet.spec.ts tests/e2e/access.spec.ts` ; `sh tests/qualite/avec-trousseau.sh droits-balayage droits-propagations`, si l'environnement le permet ; mutations 15 à 30 ;
  - partie écran : la même commande `npm test`, `npm run typecheck`, les deux contrôles `lint`, `npm run test:e2e -- tests/e2e/d233-rubrique-disques.spec.ts tests/e2e/a1-menu-simple.spec.ts tests/e2e/partage-projet.spec.ts tests/e2e/access.spec.ts` ; mutations 23, 24 et 31 ;
  - livraison de chaque partie : fichiers et fonctions touchés, `git diff <base> -- src/backend/util/place.ts` (serveur : seulement `walkPlaceSync` et ses importations) ; serveur : nom et signature de la méthode extraite, cas de `filterResult`, signatures de `walkPlaceSync` et de `mountPermitted`, messages finaux, essai du compte désactivé fait ou non ; écran : contrat final (`StationMounts`).
- **Limites** :
  - l'autorisation vaut pour tous les comptes de ce poste, quel que soit celui qui l'a posée ; tout compte actif peut aussi la retirer (A10) ; la trace nomme le compte ;
  - un compte désactivé, ou un poste sans compte choisi en équipe, ne peut ni autoriser ni retirer : texte du contrôle d'accès, inchangé ;
  - `settings.json` garde le titre du document dans le libellé (fichier du poste) ; la trace aussi, lue par un administrateur seul (A3) ; un compte limité à un projet reçoit dans `path` l'identifiant du dossier d'un document d'un autre projet (A2, O-13) ;
  - hypothèse : sous Windows, le chemin réel d'un disque monté sans lettre ne se relève pas (définition de 1b-α), donc `relativeFile` place son dossier dans l'espace ; sinon le libellé est générique pour tous, jamais un titre de trop ; à voir à la troisième recette Windows ;
  - quand RO-2 d'UC08 appliquera `partialWriteRule`, il devra laisser passer les deux méthodes d'écriture (A8) ;
  - l'aide de disque virtuel n'est éprouvée qu'à la troisième recette Windows ; la levée à l'écran n'est prouvée que sous Windows, comme pour 1b-β.

### 7. Étape 2 : texte de la réception (aligné sur la relance 1 du signal, A7)

Les textes neutres de la relance 1 de `D233-RECEPTION-SIGNAL` sont intégrés localement dans `integ-g48` `944221f7` : `describeNotPlaced` (`src/core/sync/files-summary.ts` l. 37), singulier l. 44 : « 1 version (document ou modèle) n’est pas posée à sa place : […] et la modification est gardée : le point fait foi. » La phrase de l'étape 2, accordée par `plural()` :

- singulier : « 1 version n’est pas posée : un dossier de son chemin est un disque monté sans lettre de lecteur, que Project OS ne peut pas vérifier. La modification est gardée. Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier), puis synchronisez de nouveau. »
- pluriel : « 2 versions ne sont pas posées : un dossier de leur chemin est un disque monté sans lettre de lecteur, que Project OS ne peut pas vérifier. Les modifications sont gardées. Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier), puis synchronisez de nouveau. »
- Aucune phrase « qui peut autoriser » (D-234).
- `foldersInPlace` passe sur `walkPlaceSync` (création comprise), écrite par 1c (choix A12) ; l'étape 2 ne modifie pas `place.ts`.
- Règle de comptage (moment A de l'étape 2, résultat vérifié par lecture de `8d3602eb`) : ces versions sont un **sous-ensemble** de `notPlaced`. La phrase générique ne compte que les autres. Détail : section « Étape 2 » des « Fichiers attribués ».

### 8. Ordre de départ (même texte dans les trois fiches du moment A ; choix d'ORCH, D-234)

1. Versement du moment A de D-234 (un commit sur `integ-g48`).
2. En parallèle : session 1c de D233 (depuis `99f011aa`, branche `claude/d233-disque-sans-lettre`) ; D234-CHANGEMENT-DOSSIER étape a (depuis le commit du versement) ; D234-IMPORT-DOCUMENT-SANS-LIEN (depuis le commit du versement).
3. Moments C, ordre libre : étape 1 de D233 (1b-α, 1b-β et 1c ensemble) ; D234-IMPORT. La seconde intégrée fusionne `integ-g48` avant son moment C.
4. D234-CHANGEMENT-DOSSIER étape b, après les deux (O-2) ; en parallèle, étape 2 de D233 (réception), sans fichier commun.
5. Moment C commun de l'étape a et de l'étape b de CHANGEMENT (un seul moment C) ; moment C de l'étape 2 de D233.
6. Troisième recette Windows (point 10 (a), une seule exécution), après l'intégration de tout ce qui précède.

Pour cette fiche : `D233-RECEPTION-SIGNAL` est déjà intégré localement dans `integ-g48` `944221f7` (vérification complète au moment C de D-234). Au rang 2, 1c se fait en deux parties, serveur puis écran (section 6). Au rang 3 : fusion à blanc, `npm run verify` sur l'assemblage ; ORCH y déclare les signatures figées (section 5 bis, demande 1) et verse une ligne de `docs/CONTRACTS.md` pour le contrat final d'`api/core.ts` (sans `canAllow`). Au rang 4, l'étape 2 (moment A, P-7) appelle `walkPlaceSync` sans modifier `place.ts` ; aucun fichier commun avec l'étape b (`folder.ts`, `documents/index.ts`, `folderChangeGuard` de `documents/service.ts` d'un côté ; `sync/**` de l'autre). Échéance : tout finir pour le samedi 2026-11-21 (directive en vigueur).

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

### 4. Droit (décision du propriétaire du 2026-11-16, D-234, point 17 (a) : « tout compte du poste » ; lecture d'ORCH, réversible, à confirmer : marque `anyAccount` ; session 1c)

- **Décision du propriétaire** (texte exact) : « tout compte du poste » pour (a) : il peut lever le refus.
- **Lecture d'ORCH, réversible, à confirmer** (avenant D-234, section 2) : tout compte actif choisi sur ce poste, par la marque `anyAccount`, et non par une entrée `always` comme le décrivait l'option. Retirer une autorisation et voir la liste suivent la même règle (choix A10).
- 1b-α (`50ea7ab2`) a construit l'état d'avant D-234 (entrées `r` et `w` sans marque, droit d'écrire dans l'espace, décision 14-b) ; 1b-β (`99f011aa`) l'écran qui va avec. La session 1c pose l'état final ci-dessous, avant le moment C.

| Méthode | Entrée dans `catalog.ts` (état final, session 1c) |
|---|---|
| `workspace.mounts` | `r('Voir les disques montés sans lettre de ce poste', 'documents', WS, { anyAccount: true })` |
| `workspace.allowMount` | `w('Autoriser sur ce poste un disque monté sans lettre', 'documents', WS, { anyAccount: true })` |
| `workspace.forgetMount` | `w('Retirer l’autorisation d’un disque monté sans lettre sur ce poste', 'documents', WS, { anyAccount: true })` |

- En équipe : **tout compte actif choisi sur ce poste**, même en lecture seule ou limité à un projet (`decide`, `src/core/access/decision.ts` l. 268-275 ; cible « espace »). Résultat vérifié par lecture : section 3 de l'avenant.
- Refusés, avec le texte du contrôle d'accès (inchangé, construit par `decide()`, hors attribution) : un compte désactivé (l. 245-247), un poste sans compte choisi (l. 237-244), un compte protégé dont le coffre a perdu le code (`callerAccount`, `access/service.ts` l. 721-728).
- En mode « Personne seule » : la personne peut toujours.
- L'autorisation vaut pour tous les comptes de ce poste, quel que soit celui qui l'a posée ; tout compte actif peut aussi la retirer, même posée par un autre (choix A10) ; la trace nomme le compte.
- Pas de raison obligatoire (décision du propriétaire, D-234, point 17 (b)) : l'avertissement, la case à cocher et la trace (qui, quand, quel dossier) suffisent.
- Le résultat des trois méthodes ne porte le titre d'un document (ou le nom d'un modèle) qu'au compte que cette règle laisse lire le dossier ; sinon « Un dossier des documents » (« Un dossier des modèles »), dans les deux listes. Filtre fait au seul endroit où les résultats sont filtrés : un cas de `filterResult` (`src/backend/modules/access/service.ts`), décidé par la règle existante des fichiers sources de `check`, extraite en une seule méthode (décision O-14 d'ORCH), par un passage étroit annoncé (choix A2 d'ORCH : la marque `anyAccount` est réservée aux méthodes qui n'ouvrent aucune donnée de projet par elles-mêmes, `catalog.ts` l. 24-26).
- `canAllow` n'est pas dans le contrat final (choix A1 d'ORCH) ; les boutons « Autoriser ce dossier sur ce poste… » et « Retirer l’autorisation » de la rubrique sont actifs pour tout compte qui la voit, sauf pendant un geste.
- **Aucune entrée `always`** : le plafond de `tests/unit/access.test.ts` (l. 178, `≤ 85` ; dernier commentaire « 84 + 1 = 85 », l. 176) n'est pas relevé. Une entrée `anyAccount` garde le statut `precise` (`tests/unit/partage-projet.test.ts` l. 101).
- Listes gardées des méthodes `anyAccount`, de 9 à 12 : `tests/unit/partage-projet.test.ts` l. 96-101, `tests/integration/access.test.ts` l. 158-160, `tests/qualite/droits-balayage.spec.ts` l. 75-77 et 115, `tests/qualite/droits-propagations.spec.ts` l. 49-53 (attente de 5, fausse depuis T9b, corrigée).
- Précédents de la marque : `projects.create` (l. 211, une méthode `w`), `search.run` (l. 1004, résultat filtré).

### 5. Trace (proposition)

- Actions `workspace.mount_allowed` et `workspace.mount_forgotten`, inscrites dans l'historique de l'espace ouvert (`entityKind: 'workspace'`).
- Elles portent `data: { place, path, summary }`, avec le compte choisi comme auteur (depuis D-234, lecture d'ORCH : tout compte actif choisi sur ce poste, même en lecture seule ou limité à un projet ; en mode « Personne seule », le profil du poste ; `session.record`, `src/backend/workspace/session.ts` l. 441-462). Le `summary` garde le libellé, titre compris ; ces traces sont sans projet (`projectId: null`) et ne sont rendues qu'à un administrateur de l'espace (`history.list` et Journal, SEC-5 ; choix A3 d'ORCH). **Jamais le chemin absolu.**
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
  - un libellé par dossier, avec l'endroit (« partage de projets », « documents », « synchronisation ») et l'heure ; le titre d'un document n'est montré qu'au compte que la règle des fichiers du module des droits laisse lire ce dossier, sinon « Un dossier des documents » (choix A2 d'ORCH, session 1c) ;
  - un bouton « Autoriser ce dossier sur ce poste… », actif pour tout compte qui voit la rubrique (D-234 ; lecture d'ORCH). 1b-β (`99f011aa`) le rend inactif, avec « Retirer l’autorisation », pour un compte sans le droit d'écrire dans l'espace, et montre l'explication de 14-b (`MOUNTS_WHO`) ; la session 1c retire cet état et cette explication ;
  - si la liste est vide : « Aucun dossier refusé depuis le lancement de Project OS. ».
- **Fenêtre d'autorisation** :
  - avertissement : « Project OS ne peut pas vérifier où mène ce dossier. Autorisez-le seulement si vous avez monté ce disque vous-même, à cet endroit. Sinon, quelqu’un qui peut écrire dans le dossier partagé pourrait faire lire ou écrire des fichiers ailleurs. L’autorisation vaut pour ce dossier, sur ce poste seulement ; elle tombe d’elle-même si le dossier est remplacé. » ;
  - case à cocher : « J’ai monté ce disque moi-même et j’accepte que Project OS s’en serve sans vérifier où il mène. » ;
  - boutons « Autoriser », inactif tant que la case n'est pas cochée, et « Annuler ».
- **Bloc « Autorisés sur ce poste »** : un libellé et la date par dossier, avec un bouton « Retirer l’autorisation », actif pour tout compte qui voit la rubrique (D-234 ; choix A10 d'ORCH ; 1b-β le rend inactif sans le droit d'écrire dans l'espace, la session 1c retire cet état). Le titre d'un document n'est montré qu'au compte que la même règle laisse lire ce dossier (choix A2). Le refus revient au prochain usage.
- **Messages de refus des endroits touchés** (session 1b-α pour le partage et les documents, étape 2 pour la réception) : chacun dit quoi faire et où, ne contient aucun identifiant, et **ne conseille jamais la lettre seule** (décision 11). La fin est celle de la décision 11 (chemin « Toutes les rubriques > », qui vaut dans les trois modèles, 14-a), dans les trois messages, sans autre phrase (la phrase de 14-b, « Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste. », écrite par 1b-α, est retirée par la session 1c, D-234) :
  - Partage (`inspectReserved`, nouveau texte pour ce seul cas) : « Le dossier partagé « X » est injoignable : « projets-partages » est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) ; Project OS ne peut pas vérifier où il mène et ne le lit pas. Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier). »
  - Documents (variante de `folderLinkRefusal` et de `templateLinkRefusal`) : « Le dossier de ce document est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et n’y a rien écrit. Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier), puis réessayez. » Pour un modèle : « Un dossier des modèles est un disque monté sans lettre… », avec la même fin, sans nom d'identifiant.
  - Réception (étape 2, une phrase du signal de `D233-RECEPTION-SIGNAL`, alignée sur les textes neutres de sa relance 1, intégrée dans `integ-g48` `944221f7` (`describeNotPlaced`, `src/core/sync/files-summary.ts` l. 37-44), décision R5 d'ORCH : « version » et non « version reçue », « la modification est gardée ») : « 1 version n’est pas posée : un dossier de son chemin est un disque monté sans lettre de lecteur, que Project OS ne peut pas vérifier. La modification est gardée. Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier), puis synchronisez de nouveau. » Au pluriel, par `plural()` : « 2 versions ne sont pas posées : un dossier de leur chemin […]. Les modifications sont gardées. […] » Aucune phrase « qui peut autoriser » (D-234).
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

## Découpage en deux étapes (proposition d'ORCH), l'étape 1 en trois sessions (décision 15 ; avenant D-234)

**Étape 1** : sans toucher `sync/**`. Parallèle à `D233-RECEPTION-SIGNAL` (aucun fichier commun).
- Base : `integ-g48` `605b8de2`, après l'intégration de D-232 (décision 7 d'ORCH) :
  - D231-RECEPTION-PLACE : relance 4 `a7255d30`, intégrée en `be9a45cb`, correctifs d'ORCH `a617a2ec` et `beb95686` ;
  - D231-MODELES-SANS-LIEN : relance 5 `d70f52a6`, intégrée en `b70e5008`, correctifs d'ORCH `1ea03ffb`, `7cbc13af`, `6bac8d62`, `bfbd5fb7` et `a83ba773` (`readChosenSource`, `chosenSourceLink` méthode et fonction de message, `chosenNodeVerdict`, `hasOtherName`, `removeTemplateFile`, `readBoundedFd` dans `src/backend/util/bounded-file.ts`) ;
  - D231-PAQUET-WX : relance 4 `b991d7f3`, intégrée en `feee23ce`, correctif d'ORCH `a2cfa1bf`.
- **Session 1b-α (backend)**, branche `claude/d233-disque-sans-lettre`, sur `605b8de2` : la règle, le magasin (avec le passage étroit sur `update`), le port, le contrat, le droit, la trace, et les contrôles de `projectfile` et de `documents` (avec leurs messages). Elle livre le contrat figé.
- **Session 1b-β (interface)**, même branche, partie du commit de α une fois le contrat figé et relu : la rubrique, son inscription, le menu et leurs essais.
- **Session 1c** (« tout compte du poste », avenant D-234), même branche, depuis `99f011aa`, en deux parties, serveur puis écran (avenant, choix A4) : marque `anyAccount` sur les trois méthodes, listes gardées, retrait de la phrase de 14-b (serveur et écran), de `canAllow` et de l'état inactif des deux boutons, titres montrés au seul compte que la règle des fichiers laisse lire le dossier (cas de `filterResult`) ; et, à la demande de `D234-CHANGEMENT-DOSSIER` (P-9, avenant, choix A12) : `walkPlaceSync` dans `place.ts`, `refusalOf` réécrite sur elle, consultation des autorisations sans note, aide de disque virtuel dans `tests/helpers/`.
- α, β et 1c sont intégrées au même moment C : jamais un refus livré sans le choix à l'écran, ni avec le droit d'avant D-234. Entre α, β et 1c, la branche n'est pas intégrée.

**Étape 2** : branche `claude/d233-disque-sans-lettre-2`, après l'intégration de l'étape 1 (α, β et 1c) ; `D233-RECEPTION-SIGNAL`, relance 1 comprise, est déjà intégrée localement (`integ-g48` `944221f7`), vérification complète au moment C de D-234. C'est un moment A (P-7).
- Contrôle de la réception et de la reprise de l'existant de `deposit` dans `sync/contents.ts` (moment A de l'étape 2, choix d'ORCH, réversibles ; détail dans la section « Étape 2 » des « Fichiers attribués ») :
  - `foldersInPlace` trie ses parties par `isPlacePart` (exportée par `src/backend/util/place.ts` depuis `e75a6c22`), puis appelle `walkPlaceSync` (écrite par 1c), création comprise. Il n'y a plus de seconde marche (CH-12) : `folderAtItsPlace`, `deepFolderInPlace`, `placePlatform` et `realOf` sont retirées. Une partie refusée, ou une erreur `EINVAL`, devient `FolderRefusal` de cause `outside` ;
  - `RECEPTION_PLACE` porte les relevés injectables, sur le modèle de `COPY_PLACE` : chemin réel, plate-forme, `stat` et `lstat` ;
  - `FolderMemo` ne garde plus de verdict de place. Il garde seulement le résultat de l'autorisation, par niveau, le temps d'un appel ;
  - `FolderRefusal` porte sa cause (`link`, `elsewhere`, `unletteredMount`, `other`, ou `outside` pour un chemin hors de la racine) ; `existingAt` rend cette cause, rien d'autre.
- La cause « disque sans lettre » passe dans le signal : un ensemble facultatif de plus dans `ContentCycle` (`filesNotPlacedUnlettered`) et un champ facultatif de plus dans `SyncFilesSummary` (`notPlacedUnlettered`). `summarizeFiles` les compte. `describeNotPlaced` reçoit une phrase.
  - **Règle de comptage** : la cause « disque sans lettre » est un sous-ensemble de `filesNotPlaced` au cycle (comme `spaceDenied` dans `filesDenied`) ; au bilan, `notPlaced` garde le total et `notPlacedUnlettered` en est une partie ; jamais de double compte, jamais de second champ concurrent.
- Reprise de l'existant de `deposit` : la ligne reste en attente, le refus est noté dans la mémoire, et aucun nouveau compteur n'apparaît.
- L'étape 2 appelle `placeVerdict`, `readPlaceSync` et `walkPlaceSync` (écrite par la session 1c à la demande de `D234-CHANGEMENT-DOSSIER`, avenant D-234, choix A12 ; `foldersInPlace` passe sur elle, création comprise) sans modifier `place.ts` ; si elle doit le modifier, son moment A le dit et l'annonce. `place.ts` revient à ORCH après l'étape 2 (décision 17).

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
  - **contrat** : sans `acknowledged`, refus et rien d'écrit ; dossier non refusé (ordinaire, lien, `elsewhere`) : refus et rien d'écrit ; chemin mal formé : refus ; **compte en lecture** (décision 14-b ; essai de 1b-α, **renversé par la session 1c**, D-234 : voir l'avenant) : `workspace.allowMount` rend `FORBIDDEN` (texte du contrôle d'accès, inchangé), rien n'est écrit ; la phrase « Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste. » est contrôlée dans les messages de refus de place (partage, documents) et dans la rubrique (essai unit-web), jamais dans le `FORBIDDEN` ;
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
  - compte sans le droit d'écrire dans l'espace : bouton « Autoriser ce dossier sur ce poste… » inactif et explication « Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste. » visible (décision 14-b ; essai de 1b-β, **renversé par la session 1c**, D-234 : voir l'avenant) ;
  - « Retirer l’autorisation » ;
  - aucun mot proscrit (`tests/e2e/helpers/w4-3-mots.ts`), aucun identifiant affiché.
- `tests/e2e/d233-rubrique-disques.spec.ts` (Linux, application réelle) : la rubrique s'ouvre depuis « Plus », les listes sont vides, aucun mot proscrit, et un geste de document marche. C'est un **témoin** : le refus et sa levée à l'écran ne peuvent pas être produits sous Linux sans injection (limite).
- Essais du menu adaptés nominativement, sans affaiblissement : `tests/unit-web/a1-menu-defaut.test.ts`, `tests/unit/a1-menu-personne-seule.test.ts`, `tests/e2e/a1-menu-simple.spec.ts` (décision 13).
- Non-régression, sans les modifier : `a1-glossaire`, `ux-icones`.

**Étape 2** (moment A du 2026-11-16 ; « R » : rouge contre la base de la session, puis vert ; « T » : témoin, vert avant et après ; journaux rouge et vert du fichier final joints)

- `tests/integration/d233-disque-sans-lettre-reception.test.ts` (nouveau). Montage :
  - deux postes et un point réel, sur le modèle de `d231-reception-place.test.ts` ;
  - chaque cas est joué pour les deux racines : le dossier de l'espace, et un « Dossier des documents » réglé ;
  - le disque monté sans lettre est imité par injection, jamais par une variable d'environnement : `RECEPTION_PLACE.lstat` rend, pour le dossier du document A (`files/documents/<id>`), un volume (`dev`) autre que celui de son parent, et `RECEPTION_PLACE.realpath` lève pour ce dossier ;
  - `COPY_PLACE` reçoit **les mêmes fonctions**, pour que `workspace.allowMount` (`mountCandidate`) relève le même dossier, avec la même clé (section 2) ;
  - contre la base, `RECEPTION_PLACE` ne lit ni `lstat` ni `stat` : les cas « R » y sont rouges pour cette raison ;
  - après chaque cas, l'essai remet à zéro `RECEPTION_PLACE.realpath`, `.platform`, `.stat` et `.lstat`, et `COPY_PLACE` (ses relevés injectés retirés, `realpath` rendu à celui de Node), comme le fait `d231-reception-place.test.ts`.
  - (R) **non autorisé** : la version de A n'est pas posée (fichier absent, aucun dossier créé sous le dossier de A, rien lu ni écrit à travers lui : espion de `fs` sur ce chemin). `sync.status().files` porte `notPlaced: 1` et `notPlacedUnlettered: 1`. Le bandeau rend la phrase exacte de la section 7 de l'avenant (singulier), et la phrase générique est absente. `workspace.mounts` rend ce dossier dans `refused`, avec `seenIn: 'synchronisation'` et le libellé « Dossier du document « Titre » » ;
  - (R) **le refus ne vise que ce dossier** : dans le même cycle, la version du document B (un autre dossier du même projet) et une version de modèle sont posées. La ligne de version reçue de A est appliquée (`document_versions`). Le cycle va à son terme : bilan `last_files` écrit, aucune erreur rendue par `sync.now`. Ce cas est rouge contre la base par ses attentes sur A ; ses attentes sur B sont des témoins ;
  - (R) **autorisation, puis retrait** : `workspace.allowMount { place: 'documents', path: 'files/documents/<id>', acknowledged: true }` réussit, et la version de A est posée au cycle suivant (empreinte vérifiée, lecture seule) ; `workspace.forgetMount`, puis au cycle suivant le fichier présent n'est ni ouvert ni lu (espion : aucun `openSync` sur ce chemin) et il est compté `notPlaced: 1`, `notPlacedUnlettered: 1` ;
  - (T) **autorisé avant le cycle : posé** : l'autorisation est posée d'abord, puis la version est posée au premier cycle, sans compte ni phrase. Ce cas est vert contre la base, où la règle d'avant pose déjà ;
  - (R) **deux versions sous le même dossier refusé, dans un même appel** : les deux sont comptées, jamais une seule ; la phrase est au pluriel (texte exact) ;
  - (R) **un seul relevé de l'autorisation par niveau et par appel** : un port d'essai compté (`attachMountPort`) est consulté une fois pour les deux versions d'un même dossier dans un même appel, et de nouveau au cycle suivant (jamais gardé d'un cycle à l'autre) ;
  - (R) **disque monté entre deux lignes d'un même appel** : l'injection passe au dossier de la seconde version après la pose de la première. La seconde est refusée : aucun verdict de place n'est gardé (il remplace le cas « niveau venu de la mémoire » : `deepFolderInPlace` est retirée) ;
  - (R) **reprise de l'existant de `deposit`** : fichier hérité au chemin, contenu absent du magasin. La ligne reste en attente et aucun nouveau compteur n'apparaît (`notPlacedUnlettered` absent du bilan, comme pour un lien). Le refus est noté : `workspace.mounts` le rend avec `seenIn: 'synchronisation'`. Rien n'est rangé au magasin ;
  - (T) **lien ou `elsewhere` : jamais levés**, même avec une autorisation écrite à la main dans `mountPermits` pour ce chemin, ce volume et ce numéro. Le lien (vrai lien symbolique) et la jonction imitée (chemin réel injecté qui mène ailleurs, comme le cas « jonction simulée » de D231) restent refusés. Ils sont comptés dans la phrase générique seulement (`notPlacedUnlettered` absent) ;
  - (T) **niveaux au-dessus de la racine des documents** (racine : le dossier de l'espace ; `files` ou `files/documents` imité comme disque sans lettre) : la version est posée comme avant l'étape 2, sans consultation ni note (choix d'ORCH, réversible : alignement sur `refusalOf`, qui ne juge jamais sa racine) ;
  - (T) **partie refusée par `isPlacePart`, sous Linux** : une ligne locale dont le chemin relatif contient « \ » (par exemple `files/documents/<id>/a\b/v1.txt`, nom ordinaire sous Linux) donne une partie refusée. La version est comptée non posée (phrase générique, `notPlacedUnlettered` absent), rien n'est créé ni lu hors de la racine, et le cycle va à son terme (les autres versions sont posées). Au dépôt, la même ligne reste en attente, sans compteur nouveau. Témoin : sur la base, la ligne n'est pas posée non plus. Le cas vérifie qu'une erreur `EINVAL` n'arrête jamais le cycle.
- `tests/unit/d233-disque-sans-lettre-reception-phrases.test.ts` (nouveau) :
  - (R) `describeNotPlaced` : texte exact au singulier (`notPlaced: 1, notPlacedUnlettered: 1`) et au pluriel (`2, 2`), une seule ligne, sans la phrase générique ;
  - (R) mélange `notPlaced: 3, notPlacedUnlettered: 1` : phrase générique « 2 versions (document ou modèle) ne sont pas posées… » puis la phrase « 1 version n’est pas posée : un dossier de son chemin est un disque monté sans lettre… », dans cet ordre (choix d'ORCH, réversible : la phrase générique reste en tête), puis la phrase « non vérifiée » si `unverified` est présent ;
  - (R) champ incohérent (`notPlacedUnlettered` plus grand que `notPlaced`) : borné à `notPlaced`, jamais un nombre négatif ;
  - (R) aucune phrase ne contient « (s) », un mot proscrit (`motsInterdits`), « reçue », « qui peut » ni un conseil de donner une lettre au disque ; chacune des deux formes de la phrase du disque finit par `MOUNT_ADVICE` suivi de « , puis synchronisez de nouveau. » ;
  - (R) **égalité avec `MOUNT_ADVICE`** : l'essai importe la constante de `src/backend/workspace/mount-port.ts` si les frontières des essais l'admettent (`npm run lint:boundaries`), sinon il la lit dans le source. La phrase de `files-summary.ts` contient ce texte exact ; un écart d'un seul caractère rend l'essai rouge ;
  - (R) `summarizeFiles` : `notPlacedUnlettered` est absent quand rien n'est compté (jamais `0` écrit). Il compte les seuls chemins présents aussi dans `notPlaced` : `notPlaced = {a, b}` et `notPlacedUnlettered = {b, c}` donnent 1 ;
  - (T) sans `notPlacedUnlettered`, les phrases et les bilans de `tests/unit/d233-reception-signal-phrases.test.ts` sont inchangés (ce fichier n'est pas modifié).
- Témoins de non-régression du signal, sans les modifier : `tests/integration/d233-reception-signal.test.ts` (sauf le titre seul du cas (7), l. 510), `tests/unit/d233-reception-signal-phrases.test.ts`, `tests/unit-web/d233-reception-signal-bandeau.test.ts`, `tests/e2e/d233-reception-signal.spec.ts`, `tests/unit/fin-a-fichiers-phrases.test.ts`, `tests/integration/aud-7-fichiers-refuses.test.ts`, `tests/integration/fin-a-fichiers-etat.test.ts`.
- Rejouer `tests/integration/d231-reception-place.test.ts`. Un seul cas change, par passage : « (relance 2) marche des dossiers… » (l. 845-875), dont la borne de coût l. 869-872 suppose la mémoire des chemins réels retirée ici. Ce cas passe à « relevée de nouveau à chaque ligne, jamais gardée d'un cycle à l'autre ». Sa borne devient : chaque ligne d'un même dossier coûte le même nombre de `realpath` que la première (`n` égal à trois fois `one`). Son titre et l'en-tête (18) (l. 41-44, « coût borné… ») sont mis au même sens. Aucun autre contrôle de ce fichier ne change. Les cas des relances 3 et 4 (jonction imitée comme libuv, dossier remplacé entre deux lignes) restent verts sans changement. En particulier, les deux cas « chemin réel de la racine illisible » de la relance 4 restent verts **sans passage** : l. 1284, « (relance 4) chemin réel de la racine illisible, dossier des versions remplacé entre deux lignes par un autre dossier (autre identité) : revu, la seconde version n’y est pas posée », et l. 1310, « (relance 4) chemin réel de la racine illisible, deux versions sous un dossier refusé (jonction simulée) dans un même appel : le verdict de refus gardé vaut pour la seconde ». Ils exigent qu'une jonction plus bas soit refusée quand la racine est illisible. Ils passent grâce au correctif c2 de la session 1c sur `readPlaceSync` (demande P-9 acceptée par ORCH, option (a) ; voir le constat et le point ouvert 4), jamais par une règle locale de la réception.
- Non-régression de l'étape 1, sans les modifier : `tests/integration/d233-disque-sans-lettre.test.ts`, `tests/unit/d233-marche-place.test.ts`, `tests/unit/d233-place-regle.test.ts`, `tests/unit/d233-autorisations-poste.test.ts`.

**Mutations à tuer** (chacune rend un essai rouge, journal à joindre ; 1 à 13 et 13 b par la session 1b-α, 14 par l'étape 2, 15 à 31, 20 b et 21 b par la session 1c) :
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
14. (étape 2) refus de réception qui arrête le cycle : `receive` lève sur le premier `unletteredMount`. Rouge : cas « le refus ne vise que ce dossier ». La différence sûre est l'absence de la version de B (au lieu d'être posée) ; l'erreur éventuelle rendue par `sync.now` n'est pas une attente. Mutations de l'étape 2 ajoutées au moment A (journal rouge joint pour chacune ; entre parenthèses, la différence observée entre l'original et le mutant) :
   - 14 b. `receive` s'arrête sans erreur (`return`) au premier refus de dossier : cas « le refus ne vise que ce dossier » (version de B absente au lieu de posée) ;
   - 14 c. admission toujours vraie (l'autorisation n'est plus lue) : cas « non autorisé » (version posée au lieu d'absente ; `notPlacedUnlettered` absent au lieu de 1) ;
   - 14 d. admission toujours fausse : cas « autorisé avant le cycle » et « autorisation, puis retrait » (version absente au lieu de posée) ;
   - 14 e. clé de l'autorisation sans le préfixe `files/documents/` quand la racine est le « Dossier des documents » réglé : cas « autorisation, puis retrait », racine réglée (version absente au lieu de posée après l'autorisation) ;
   - 14 f. consultation sans note (`{ note: false }`) à la réception : cas « non autorisé » et « reprise de l'existant » (`refused` vide au lieu d'un dossier vu en `synchronisation`) ;
   - 14 g. cause perdue (`existingAt` rend `refused` sans cause) : cas « non autorisé » (`notPlacedUnlettered` absent au lieu de 1 ; phrase générique au lieu de la phrase du disque) ;
   - 14 h. un lien ou `elsewhere` levé par une autorisation (la réception admet tout niveau dont la clé est autorisée, quelle que soit la cause) : cas « lien ou `elsewhere` : jamais levés » (version posée au lieu d'absente) ;
   - 14 i. version comptée dans `filesNotPlacedUnlettered` sans l'être dans `filesNotPlaced` : cas « non autorisé » (`notPlaced` absent au lieu de 1) ;
   - 14 j. la phrase générique compte `notPlaced` au lieu de `notPlaced − notPlacedUnlettered` (double compte) : essai unitaire du mélange (« 3 versions… » au lieu de « 2 versions… ») et du singulier (deux lignes au lieu d'une) ;
   - 14 k. `summarizeFiles` rend la taille de `notPlacedUnlettered` sans l'intersection avec `notPlaced` : essai unitaire (2 au lieu de 1) ;
   - 14 l. mémoire de l'autorisation retirée de `FolderMemo` (consultation à chaque marche) : cas « un seul relevé par niveau et par appel » (2 consultations au lieu d'une) ;
   - 14 m. mémoire du verdict de place remise, gardée par le **seul chemin** le temps d'un appel : cas « disque monté entre deux lignes » (seconde version posée au lieu d'absente). Une mémoire « chemin et `dev:ino` » survit à ce cas, puisque le dossier imité change de volume. Ce sont les cas de la relance 4 de D231 qui la couvrent (jonction imitée comme libuv, qui garde l'identité) ;
   - 14 n. niveaux au-dessus de la racine des documents consultés et refusés : témoin « niveaux au-dessus de la racine des documents » (version absente au lieu de posée).
15. à 31. (session 1c, avenant D-234) : `anyAccount` retiré de `workspace.allowMount` ; `always` au lieu d'`anyAccount` ; `anyAccount` posé aussi sur `documents.setFolder` ; phrase de 14-b remise ; cas `workspace.*` retiré de `filterResult` ; cas gardé pour `workspace.mounts` seul (20) ou sans `workspace.forgetMount` (20 b) ; décision `items.get` seule à la place de la règle des fichiers (21) ; modèle toujours générique (21 b) ; trace au nom du profil du poste ; `canAllow` remis ; état inactif remis sur « Retirer l’autorisation » ; `anyAccount` retiré de `workspace.forgetMount` ; `walkPlaceSync` récursive ; admission consultée pour un lien ou `elsewhere` ; relevé non refait après une création ; `refusalOf` qui refuse un niveau `other` ; option `{ note: false }` ignorée ; explication `MOUNTS_WHO` remise. Détail et essais qui les tuent : section 6 de l'avenant.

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
- **Étape 2** (branche `claude/d233-disque-sans-lettre-2`, depuis le commit du moment C de l'étape 1 ; niveau à annoncer par ORCH) :
  - essais rouges d'abord, sur la base de la session : `npm test -- tests/integration/d233-disque-sans-lettre-reception.test.ts tests/unit/d233-disque-sans-lettre-reception-phrases.test.ts`, journal rouge joint ;
  - puis, sur la tête : `npm test -- tests/integration/d233-disque-sans-lettre-reception.test.ts tests/unit/d233-disque-sans-lettre-reception-phrases.test.ts tests/integration/d231-reception-place.test.ts tests/integration/d233-reception-signal.test.ts tests/unit/d233-reception-signal-phrases.test.ts tests/unit-web/d233-reception-signal-bandeau.test.ts tests/unit/fin-a-fichiers-phrases.test.ts tests/integration/aud-7-fichiers-refuses.test.ts tests/integration/fin-a-fichiers-etat.test.ts tests/integration/d233-disque-sans-lettre.test.ts tests/unit/d233-marche-place.test.ts tests/unit/d233-place-regle.test.ts tests/unit/d233-autorisations-poste.test.ts`, journal vert joint ;
  - `npm run typecheck`, puis `npm run lint:boundaries` et `npm run lint:overlaps` ;
  - `npm run test:e2e -- tests/e2e/d233-reception-signal.spec.ts` (témoin : `SyncPage.tsx` ne change pas, mais les lignes du bandeau changent) ;
  - mutations 14 à 14 n, journal rouge joint pour chacune ;
  - `git diff <base> -- src/backend/util/place.ts src/backend/workspace/mount-port.ts src/backend/app/mount-permits.ts src/backend/modules/documents/ src/renderer/features/sync/SyncPage.tsx` : vide ;
  - livraison : fonctions touchées et retirées de `contents.ts` ; nom et signature de l'aide d'admission ; forme finale de `RECEPTION_PLACE`, de `FolderRefusal` et de `FolderMemo` ; champs `filesNotPlacedUnlettered` et `notPlacedUnlettered` ; phrases finales ; nombre de `realpath` par ligne mesuré par le cas de coût de D231 (avant et après).
- **Session 1c** (depuis `99f011aa`, partie serveur puis partie écran) : section 6 de l'avenant D-234.
- `npm run verify` sur l'assemblage, par ORCH, au moment C (α, β et 1c ensemble ; puis l'étape 2 à son moment C).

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
- **Annonces P-6 de la session 1c** (avenant D-234), versées par ORCH à la fin de chaque journal : les titulaires de `catalog.ts` (UC08, K, AP, SEC, IDENTITE, SAV, PIL, CF, SD), avec la première phrase du choix A9 ; `access/service.ts` (UC08, IDENTITE, PIL, SD), avec la seconde ; `core/handlers.ts` (UC08, SD) ; `documents/service.ts` (SD ; deux messages et `refusalOf` seulement) ; `tests/integration/access.test.ts` (K) ; COORD dans `docs/coordination/LIVRAISONS.md` (`api/core.ts`, `handlers.ts`, `backend-app.ts`, `util/place.ts`, `tests/unit/partage-projet.test.ts`, `tests/qualite/droits-balayage.spec.ts`, `tests/qualite/droits-propagations.spec.ts`) ; `D234-CHANGEMENT-DOSSIER` et `D234-IMPORT-DOCUMENT-SANS-LIEN` (journaux de leurs fiches, versées avec cet avenant ou avant lui). Demandes transmises à UC08 (P-9) : choix A8.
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
| 1a | D233-RECEPTION-SIGNAL | `sync/contents.ts` (cycle, `receive`, erreur typée), `sync/service.ts` (`syncNowCycle`), `api/sync.ts`, `core/sync/files-summary.ts`, `SyncPage.tsx`, 3 essais | sur `integ-g48` `605b8de2`, en parallèle de 1b ; livré `35ccab1b`, relance 1 `7f750822`, correctifs d'ORCH `c0ee9a66` ; intégré localement dans `integ-g48` `944221f7`, vérification complète au moment C de D-234 |
| 1b-α | D233-DISQUE-SANS-LETTRE étape 1, session backend | `place.ts`, `settings.ts`, `mount-port.ts`, `mount-permits.ts`, `backend-app.ts`, `core/handlers.ts`, `api/core.ts`, `catalog.ts`, `action-labels.ts`, `projectfile/shared.ts`, `documents/service.ts`, 4 essais | sur `integ-g48` `605b8de2`, en parallèle de 1a ; annonces P-6 versées ; `d3-ancien-d66-abandonne` classée (décision 4) |
| 1b-β | D233-DISQUE-SANS-LETTRE étape 1, session interface | `features/mounts/**`, `registry.ts`, `templates.ts`, 2 essais du menu, `a1-menu-simple.spec.ts`, 2 essais | sur le commit de α, une fois le contrat figé et relu ; même branche |
| 1c | D233-DISQUE-SANS-LETTRE étape 1, session « tout compte du poste » (avenant D-234), en deux parties : serveur, puis écran | `catalog.ts`, `access/service.ts` (règle des fichiers sources extraite, un cas de `filterResult`), `api/core.ts`, `core/handlers.ts`, `backend-app.ts`, `mount-permits.ts`, `mount-port.ts`, `util/place.ts` (`walkPlaceSync`), `projectfile/shared.ts`, `documents/service.ts` (deux messages, `refusalOf`), `features/mounts/**`, 4 essais de la tranche et 1 nouveau, 4 listes gardées, `tests/helpers/d233-disque-virtuel.ts` (nouveau) | depuis `99f011aa` (avenant, choix A4), même branche ; la partie écran part de la partie serveur relue ; en parallèle de `D234-IMPORT-DOCUMENT-SANS-LIEN` et de l'étape a de `D234-CHANGEMENT-DOSSIER` ; signatures déclarées figées par ORCH au moment C de l'étape 1 (avenant, section 5 bis) |
| 2 | Intégrations de 1a et de 1b, dans un ordre libre | aucun fichier commun ; `docs/CONTRACTS.md` reçoit deux lignes distinctes (`api/sync.ts`, `api/core.ts` dans sa forme finale, sans `canAllow`) par ORCH | 1a : intégrée localement dans `integ-g48` `944221f7` ; 1b : α, β et 1c au même moment C ; fusion à blanc et `npm run verify` sur l'assemblage |
| 3 | D233-DISQUE-SANS-LETTRE étape 2 (moment A, P-7) | `contents.ts` (`RECEPTION_PLACE`, `FolderRefusal`, `folderAtItsPlace`, `FolderMemo`, `deepFolderInPlace`, `foldersInPlace`, `existingAt` pour la cause, la cause dans `receive`, plus `placeLocated` si gardé), `api/sync.ts`, `files-summary.ts`, au besoin `sync/service.ts` et `SyncPage.tsx`, 1 essai | après l'intégration de 1b (α, β et 1c) ; 1a, relance 1 comprise, est intégrée (`944221f7`) ; `foldersInPlace` sur `walkPlaceSync` (1c), sans modifier `place.ts` ; en parallèle de l'étape b de `D234-CHANGEMENT-DOSSIER` (aucun fichier commun) |
| 4 | Troisième recette Windows (point 10 a, une seule exécution) | essais D231 et D233, dont `d233-disque-sans-lettre-windows.test.ts` | après le rang 3, intégré et vérifié sous Linux, et après `D234-CHANGEMENT-DOSSIER` et `D234-IMPORT-DOCUMENT-SANS-LIEN` |

**Files par fichier** (ajouts aux cellules du registre) :

| Fichier | File |
|---|---|
| `sync/contents.ts` | D231-RECEPTION-PLACE (close, D-232) → D233-RECEPTION-SIGNAL → D233-DISQUE-SANS-LETTRE étape 2 → tranches de SD à leur reprise |
| `api/sync.ts`, `core/sync/files-summary.ts`, `sync/service.ts`, `SyncPage.tsx` | D233-RECEPTION-SIGNAL → D233-DISQUE-SANS-LETTRE étape 2 (seulement si besoin) → SD |
| `documents/service.ts` (zone SD) | … → D231-MODELES-SANS-LIEN (close, D-232) → `D234-IMPORT-DOCUMENT-SANS-LIEN` et l'étape 1 de `D233-DISQUE-SANS-LETTRE` (1b-α, 1b-β, 1c) partent en parallèle ; ordre d'intégration libre ; fonctions disjointes (1c touche `folderLinkRefusal`, `templateLinkRefusal` et `refusalOf`, réécrite sur `walkPlaceSync`). `D234-CHANGEMENT-DOSSIER` étape b après les deux. Étape 2 de D233 ensuite, en parallèle de l'étape b, sans fichier commun (décision O-11 d'ORCH) → `sd-FUITE-PC` (en pause) → SD ; `uc08-REGEN-P` à son tour (en file, après PIL-V) |
| `util/place.ts` | D231-PLACE-NFD (close, D-232) → D233-DISQUE-SANS-LETTRE, étapes 1 et 2 (ligne `TECH.regle-place` inscrite à l'intégration de 1b-α ; modification en 1b-α, puis en 1c : `walkPlaceSync` seulement, demande P-9 de `D234-CHANGEMENT-DOSSIER`, avenant D-234, choix A12 ; appel sans modification à l'étape 2 et par l'étape b de `D234-CHANGEMENT-DOSSIER`) → ORCH après l'étape 2 |
| `projectfile/shared.ts` | D229-DOSSIER-RESERVE, F2, D231-PLACE-NFD (clos) → D233-DISQUE-SANS-LETTRE étape 1, 1b-α (`atItsPlace` : titulaire unique pendant sa durée, puis ORCH ; réglage d'essai éventuel), puis 1c (D-234 : seulement `MOUNT_WHO` retirée de `unletteredText` et de l'importation) |
| `app/settings.ts` | D233-DISQUE-SANS-LETTRE étape 1, 1b-α (`mountPermits` ; passage étroit sur `update`) |
| `catalog.ts`, file `core/**` | D233-DISQUE-SANS-LETTRE étape 1 (1b-α, puis 1c : marque `anyAccount` sur les trois mêmes entrées et mêmes gestionnaires, D-234) passe avant les tranches en pause, qui se replacent après (liste complète ci-dessus ; précédent D-152) |
| `api/core.ts` (COORD) | D233-DISQUE-SANS-LETTRE étape 1 (1b-α, puis 1c : `canAllow` retiré de `StationMounts`, jamais livré), une tranche de contrat à la fois |
| `action-labels.ts` (COORD) | D233-DISQUE-SANS-LETTRE étape 1 (1b-α) passe avant les libellés de SAV-2 et SAV-4 (SAV en pause), qui se replacent après (précédent D-152) ; une écriture à la fois |
| essais du menu (`a1-menu-defaut`, `a1-menu-personne-seule`, `a1-menu-simple.spec.ts`) | D233-DISQUE-SANS-LETTRE étape 1, 1b-β |
| `tests/unit/partage-projet.test.ts`, `tests/integration/access.test.ts`, `tests/qualite/droits-balayage.spec.ts`, `tests/qualite/droits-propagations.spec.ts` (listes gardées des méthodes `anyAccount`) | D233-DISQUE-SANS-LETTRE étape 1, 1c (9 → 12, et 5 → 12 pour la dernière, D-234) |
| `access/service.ts` (UC08, en pause) | D233-DISQUE-SANS-LETTRE étape 1, 1c (seulement la règle des fichiers sources de `check` extraite en une méthode, sans changer son comportement, un cas `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` de `filterResult` qui l'appelle, et ses importations, D-234) passe avant les tranches en pause, qui se replacent après (précédent D-152) |

Les sessions de développement tournent en arbre isolé, au niveau que leur donne la grille du propriétaire du 2026-11-16 (annoncé par ORCH au lancement) ; session 1c : partie serveur au niveau 3 (critère d : sécurité et droits d'accès), partie écran au niveau 2 (avenant D-234, décision O-16 d'ORCH).

## Points ouverts au propriétaire

Les points 1, 2, 4 et 5 ont reçu la réponse du propriétaire le 2026-11-16 (D-234, point 17 (a), (b), (c) et (d)). Pour le point 1, ce que « tout compte du poste » veut dire dans le code est une lecture d'ORCH, réversible, à confirmer : ses écarts avec le texte de l'option sont écrits au point 1, pour information. Le point 3 est pour information.

1. **Qui peut lever le refus en équipe — répondu** (D-234, point 17 (a), texte exact : « et enfin « tout compte du poste » pour (a) »).
   - Décision du propriétaire : « tout compte du poste » peut lever le refus.
   - Lecture d'ORCH, réversible, à confirmer : tout compte actif choisi sur ce poste, même en lecture seule ou limité à un projet, construit par la session 1c avec la marque `anyAccount` (« permise à tout compte actif de l’équipe »). Le plafond des méthodes toujours permises (85) n'est pas relevé. En mode « Personne seule », la personne le peut toujours (comportement du code : `check` s'arrête hors équipe, `access/service.ts` l. 981).
   - **Pour information, à confirmer : deux écarts avec le texte de l'option.**
     - L'option décrivait une entrée `always` (règle du poste). Avec la marque retenue, un poste sans compte choisi, ou un compte désactivé, ne peut pas lever le refus. Avec `always`, il le pourrait, et la trace porterait alors le nom du profil du poste au lieu d'un compte, alors que la réponse (b) compte sur « qui » dans la trace.
     - La réponse porte sur « lever le refus ». ORCH ouvre aussi à tout compte actif le retrait d'une autorisation, même posée par un autre compte, et la liste des disques (choix A10). Autre choix : le retrait garde le droit d'écrire dans l'espace.
   - Pour information : l'autorisation vaut pour tous les comptes de ce poste, quel que soit celui qui l'a posée, et la trace le nomme ; un compte que la règle des fichiers ne laisse pas lire le dossier d'un document voit « Un dossier des documents » au lieu de son titre (choix A2 d'ORCH, réversible) ; un compte limité à un projet reçoit, sans l'afficher, l'identifiant aléatoire du dossier d'un document d'un autre projet (décision O-13 d'ORCH).
2. **Raison obligatoire — tranché** (D-234, point 17 (b), texte exact : « (b) Pas de raison obligatoire : il y a déjà un avertissement, une case à cocher et une trace (qui, quand, quel dossier). »). Aucune raison n'est demandée : l'avertissement, la case à cocher et la trace (qui, quand, quel dossier) restent.
3. **Pour information** : un disque **qui a une lettre** et qui est aussi monté dans un dossier créé par Project OS est refusé depuis D-229 et D-231 (« pas à sa place »). Ce refus n'est pas levable, conformément à l'option (a) du point 8 : rien n'est lu ni écrit à travers un lien. Rien ne change ici, sauf demande contraire. L'essai Windows le vérifie (décision 11).
4. **Écart du message avec le texte de l'option (c) — confirmé** (point 17 (c), texte exact du 2026-11-16, après une nouvelle explication : « 15 et 17 c'est bon je suis tes recommandations »). Le texte de (c) dit « un message qui dit quoi faire (donner une lettre au disque ou déplacer le dossier) ». Le message retenu par ORCH (décision 11, confirmée par le propriétaire le 2026-11-16) dit : « retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier) » (chemin valable dans les trois modèles de menu, 14-a), sans autre phrase depuis D-234. Raison : donner une lettre au disque sans retirer le point de montage laisse un disque avec lettre monté dans le dossier, et ce cas est refusé sans levée possible (point 3). C'est une lecture du code, non éprouvée sous Windows ; l'essai Windows sur disque virtuel le vérifie, s'il tourne. Le propriétaire peut demander l'autre texte.
5. **Source choisie par la personne — tranché** (D-234, point 17 (d), texte exact : « (d) Un fichier que vous choisissez vous-même reste lu comme aujourd’hui : vous l’avez désigné en connaissance de cause. »). Limite gardée (décision 9) : une jonction vers un disque sans lettre sur le chemin d'une source choisie par la personne, sous la racine, n'est pas refusée, y compris dans un dossier créé par Project OS, quand la personne y choisit elle-même un fichier source ; ce même dossier reste refusé pour les gestes de document (14-i).

## Points ouverts à ORCH

Tranchés au moment A (décisions 1 à 17) : P-1, l'alignement d'`IMPORT_PLACE` et d'`ANON_PLACE`, le rang de la rubrique dans « Complet », le classement des deux branches, la source choisie, les annonces P-6, le message, le passage sur `update`, les essais du menu, le découpage, les textes non touchés, le réglage d'essai, la ligne `TECH.regle-place`, le point 16. Tranchés au dernier tour (choix d'ORCH, réversibles) : le chemin du message (14-a), le compte sans le droit d'écrire (14-b ; renversé par le propriétaire, D-234 : session 1c), l'annonce du passage sur `update` (14-c), la mutation 13 b (14-d), le statut de la décision 6 (14-e), les rangs sans objet (14-f), le commentaire l. 21 de `a1-menu-simple.spec.ts` (14-g), l'inscription de `TECH.regle-place` à l'intégration de 1b-α avec le titulaire COORD (14-h), la limite de la source choisie (14-i), les fichiers de COORD de `LIVRAISONS.md` (14-k). Restent :

- **Revue des branches au lancement** : à refaire après `git fetch --all --prune` (le moment A a lu les refs locales, sans fetch).
- **`TECH.regle-place`** : à inscrire au tableau « Responsabilités » à l'intégration de 1b-α (après `TECH.chemin-dans-dossier`), responsable `COORD` (une cellule « ORCH » donnerait un bloquant `RESPONSABLE_INCONNU`, `scripts/controle/overlaps-lib.mjs` l. 89-96 et 461-465).
- **`ap-T6` et `SAV-2`** : rangs peut-être sans objet sur `catalog.ts` (preuves à la décision 10) ; leur retrait de la cellule du registre relève d'ORCH.
- **Avenant D-234** : `tests/qualite/droits-propagations.spec.ts`, faux depuis T9b (5 méthodes attendues, 9), corrigé par 1c (choix A6) ; les deux demandes P-9 à UC08 (choix A8) ; les quatre demandes P-9 de `D234-CHANGEMENT-DOSSIER`, prises par 1c (choix A12, décision O-1), et la déclaration des signatures figées au moment C de l'étape 1 (avenant, section 5 bis) ; le commentaire de `NameStatus` déplacé par 1b-α (`50ea7ab2`, `api/core.ts` l. 173), à signaler à sa revue ; les revues de α et de β et leurs corrections (choix A11) ; la consignation de l'intégration du signal, condition du versement de l'avenant (en-tête).

## Hypothèses

- Le comportement de libuv décrit au constat. Il n'est éprouvé par aucun essai : les essais Windows réels existants n'utilisent que le chemin de volume du **même** disque.
- Sous Linux, un dossier relevé par `lstat` a un chemin réel lisible. Un montage FUSE en panne, dont `realpath` échoue, serait refusé et levable, mais il est de toute façon inutilisable.
- Le nom du dossier d'un document est son identifiant, d'où des libellés sans chemin.
- Le refus d'écriture par un dossier à la place de `settings.json` vaut sous root : lu dans le code de `writePrivateFileDurable` (renommage d'un fichier sur un dossier), non éprouvé ici.
- (Avenant D-234) Sous Windows, le chemin réel d'un disque monté sans lettre ne se relève pas (définition de 1b-α) : `relativeFile` place donc son dossier dans l'espace, et la règle des fichiers s'applique au libellé ; sinon le libellé est générique pour tous, jamais un titre de trop. À voir à la troisième recette Windows.
- (Avenant D-234) Le cas `workspace.*` de `filterResult` voit tout résultat de ces trois méthodes : `filterApiResult` est appliqué par le dispatcher à chaque résultat (`dispatcher.ts` l. 395) ; non relu pour un appel imbriqué (`ctx.app.call`) d'un autre module, aucun n'appelant ces méthodes à `944221f7` (hypothèse, à éprouver par l'essai « limité à un projet »).
- (Avenant D-234) Aucune autre garde que le contrôle d'accès ne bloque une méthode `write` du poste à cible « espace » (relu : `guardApi` de `access` et `meetings`, garde des copies reçues, garde des projets prêtés, écritures de service). `partialWriteRule` n'est appelée nulle part à `944221f7`.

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
- **Tout compte du poste peut autoriser** (D-234, point 17 (a) ; lecture d'ORCH, à confirmer : tout compte actif choisi sur ce poste) : l'autorisation vaut pour tous les comptes de ce poste, quel que soit celui qui l'a posée, et tout compte actif peut la retirer (choix A10) ; la trace nomme ce compte. Un compte désactivé, ou un poste sans compte choisi en équipe, ne peut pas lever le refus (texte du contrôle d'accès, inchangé). Quand RO-2 d'UC08 appliquera `partialWriteRule`, il devra laisser passer `workspace.allowMount` et `workspace.forgetMount` (choix A8). `settings.json` garde le titre du document dans le libellé (fichier du poste) ; la trace aussi, rendue à un administrateur seul (SEC-5). L'écran ne montre le titre qu'au compte que la règle des fichiers sources laisse lire ce dossier (cas de `filterResult`) ; le chemin reste rendu : un compte limité à un projet y reçoit l'identifiant aléatoire du dossier d'un document d'un autre projet (décision O-13 d'ORCH).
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

### Étape 1, session 1c, partie serveur (« tout compte du poste », avenant D-234 ; niveau 3) — même branche, depuis `99f011aa` (avenant, choix A4)

- `src/core/access/catalog.ts` (seulement les trois entrées `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` : marque `anyAccount` et leur commentaire ; et une phrase du commentaire du champ `anyAccount`, l. 22-29 à `ee7c81c4`)
- `src/backend/modules/access/service.ts` (zone UC08, en pause : seulement la règle des fichiers sources de `check`, l. 1075-1078 à `944221f7`, extraite en une seule méthode que `check` appelle, sans changer son comportement ; un cas `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` dans le `switch` des résultats objets de `filterResult`, l. 1205-1239, qui l'appelle ; et les importations de ce cas ; passage étroit annoncé, choix A2 et A9, décision O-14)
- `src/backend/workspace/mount-port.ts` (seulement `MOUNT_LABEL_TEMPLATES` exporté, et l'option `{ note: false }` de `mountPermitted` et de `MountPort.permitted`)
- `src/backend/app/mount-permits.ts` (seulement `permitted` avec l'option de la consultation sans note)
- `src/backend/util/place.ts` (seulement `walkPlaceSync`, nouvelle, et ses importations ; demande P-9 n° 2 de `D234-CHANGEMENT-DOSSIER`, choix A12, décision O-1)
- `src/backend/modules/projectfile/shared.ts` (seulement `unletteredText`, texte de l'état « injoignable » pour un disque monté sans lettre : retrait de `MOUNT_WHO` ; et `MOUNT_WHO` retiré de l'importation, l. 35 à `50ea7ab2`)
- `src/backend/modules/documents/service.ts` (seulement `folderLinkRefusal` et `templateLinkRefusal`, variante « disque monté sans lettre » : retrait de `MOUNT_WHO` ; `MOUNT_WHO` retiré de l'importation, l. 72 à `50ea7ab2` ; et `refusalOf`, l. 2311-2329 à `99f011aa`, réécrite sur `walkPlaceSync` sans changer son comportement)
- `tests/integration/d233-disque-sans-lettre.test.ts`
- `tests/unit/d233-autorisations-poste.test.ts`
- `tests/unit/d233-marche-place.test.ts` (nouveau)
- `tests/unit/d233-disque-sans-lettre-windows.test.ts` (seulement l'appel de l'aide de disque virtuel, à la place du bloc déplacé)
- `tests/helpers/d233-disque-virtuel.ts` (nouveau : le bloc du disque virtuel, interface `avecDisqueVirtuel`, sans changement d'étapes ni de raisons de saut)
- `tests/unit/partage-projet.test.ts` (seulement la liste des méthodes `anyAccount`, l. 96-101, la boucle l. 106 et leurs commentaires)
- `tests/integration/access.test.ts` (seulement l. 158-160 : liste des méthodes accordées sans attribution et son commentaire)
- `tests/qualite/droits-balayage.spec.ts` (seulement `ANY_ACCOUNT`, l. 77, le commentaire l. 114, et l'assertion l. 149-150 avec son commentaire : méthodes de la même liste exemptées, décision O-15)
- `tests/qualite/droits-propagations.spec.ts` (seulement l. 49-53 : liste des méthodes encore accordées, leur nombre et le commentaire)

### Étape 1, session 1c, partie écran (niveau 2) — même branche, depuis le commit de la partie serveur relu par ORCH

- `src/core/contracts/api/core.ts` (seulement `StationMounts` : retrait de `canAllow` et de son commentaire)
- `src/backend/modules/core/handlers.ts` (seulement les trois gestionnaires `workspace.mounts`, `workspace.allowMount`, `workspace.forgetMount` et le retrait de `canAllowMount`)
- `src/backend/app/backend-app.ts` (seulement `mounts` : paramètre `canAllow` retiré)
- `src/backend/app/mount-permits.ts` (seulement `view` sans `canAllow`)
- `src/backend/workspace/mount-port.ts` (seulement le retrait de `MOUNT_WHO`)
- `src/renderer/features/mounts/**` (seulement l'état inactif lié à `canAllow` des boutons « Autoriser ce dossier sur ce poste… » et « Retirer l’autorisation », `MOUNTS_WHO` et son explication)
- `tests/integration/d233-disque-sans-lettre.test.ts` (seulement l'essai du contrat et `canAllow` dans les essais de 1b-α)
- `tests/unit/d233-autorisations-poste.test.ts` (seulement `view`, l. 150-156)
- `tests/unit-web/d233-rubrique-disques.test.ts`
- Essais, mutations et commandes des deux parties : section 6 de l'avenant D-234.

### Étape 2 (réception) — branche `claude/d233-disque-sans-lettre-2`, attribuée au moment A de l'étape 2 (2026-11-16)

**Base et lancement** (choix d'ORCH, réversibles) : `integ-g48`, au commit du moment C de l'étape 1 (1b-α, 1b-β et 1c intégrées ensemble), après la déclaration des signatures figées (avenant, section 5 bis, demande 1) ; en parallèle de l'étape b de `D234-CHANGEMENT-DOSSIER`, sans fichier commun ; arbre isolé ; niveau à annoncer par ORCH ; statut visé : UC-42 et UC-26, pour cette règle, « intégré (Linux) », jamais « vérifié ». Constat, règle de comptage, résultat attendu, fichiers non touchés, limites et points ouverts : section « Étape 2 (réception) : moment A du 2026-11-16 », ci-dessous.

Fichiers attribués, seulement pour les fonctions nommées :

- `src/backend/modules/sync/contents.ts` : seulement les éléments suivants :
  - `RECEPTION_PLACE` (relevés injectables) ;
  - `FolderRefusal` et `folderRefusal` (cause) ;
  - `FolderMemo` et `newFolderMemo` (mémoire de l'admission) ;
  - `foldersInPlace` (tri des parties par `isPlacePart`, appel de `walkPlaceSync`, erreur `EINVAL` traduite en refus de cause `outside`) ;
  - une aide d'admission privée nouvelle ;
  - le retrait de `folderAtItsPlace`, de `deepFolderInPlace`, de `placePlatform` et de `realOf` ;
  - `existingAt` (la cause rendue seulement) ;
  - `placeLocated` (la seule ligne qui appelle `foldersInPlace`, si sa forme change) ;
  - `countFailedPlacement` (la seule ligne qui compte « non posée » : ajout de la cause) ;
  - dans `ManagedFiles.receive`, le seul compte de la cause (branche `refused`) ;
  - dans `deposit` et `receive`, la ligne de la mémoire, si sa forme change ;
  - un champ facultatif de `ContentCycle` ;
  - les importations ;
  - le texte seul des commentaires devenus inexacts dans ces fonctions (mémoire des verdicts, « remplacé par un lien ou sorti de sa place »).
- `src/core/contracts/api/sync.ts` : seulement le champ facultatif `notPlacedUnlettered` de `SyncFilesSummary` et son commentaire (la ligne du journal des contrats est écrite par ORCH).
- `src/core/sync/files-summary.ts` : seulement une entrée et une sortie de `summarizeFiles`, et dans `describeNotPlaced` la phrase du disque et le compte de la phrase générique.
- `src/backend/modules/sync/service.ts` : seulement l'entrée ajoutée à l'appel de `summarizeFiles` dans `syncNowCycle`.
- `tests/integration/d231-reception-place.test.ts` : seulement le cas « (relance 2) marche des dossiers… » (l. 845-875 : titre, commentaire et borne) et le texte de l'en-tête (18) (l. 41-44). Fichier d'ORCH, tranche close : passage étroit.
- `tests/integration/d233-reception-signal.test.ts` : seulement le titre du cas (7) (l. 510, « verdict gardé le temps de l’appel »), aucun contrôle changé. Fichier de `D233-RECEPTION-SIGNAL` : passage étroit annoncé.
- `tests/integration/d233-disque-sans-lettre-reception.test.ts` (nouveau).
- `tests/unit/d233-disque-sans-lettre-reception-phrases.test.ts` (nouveau).
- Essais : section « Essais », « Étape 2 » ; commandes : « Commandes à exécuter et à rendre », « Étape 2 ».

## Étape 2 (réception) : moment A du 2026-11-16 (constat, règle de comptage, résultat attendu, limites, points ouverts)

### Constat (résultat vérifié par lecture de `integ-g48` `8d3602eb` ; non éprouvé sous Windows)

L'étape 1 et la session 1c ne touchent ni `sync/**`, ni `core/sync/**`, ni `api/sync.ts`. Commandes : `git diff --name-only ee7c81c4 e75a6c22`, et la même chose pour `ed244c13` et `79ea4b9c` depuis `8d3602eb`. Les numéros ci-dessous valent donc sur la base de la session, sauf intégration d'une autre tranche entre-temps : la session les relit.

`src/backend/modules/sync/contents.ts` à `8d3602eb` :

- importations : `realpathSync` (l. 16) ; `samePlace` (l. 29), seule importation de `util/place.ts` ;
- `ContentCycle` (l. 66-144) : `filesNotPlaced?` (l. 119-128, chemins absolus) et `filesUnverified?` (l. 129-135), ajoutés par le signal ;
- `RECEPTION_PLACE` (l. 290-296) : `{ realpath?, platform? }` seulement, sans `stat` ni `lstat` ;
- `FolderRefusal` (l. 298-299, classe locale sans cause), `NotVerifiable` (l. 300-301, ajoutée par le signal), `folderRefusal` (l. 302-304) ;
- `placePlatform` (l. 306-307) et `realOf` (l. 308) ;
- `folderAtItsPlace` (l. 310-325) : compare les chemins réels du parent et du dossier, et rend « à sa place » si un chemin réel ne se relève pas (l. 321-323) ;
- `FolderMemo` et `newFolderMemo` (l. 327-336) : `places` (verdicts) et `roots` (chemins réels des racines) ;
- `deepFolderInPlace` (l. 338-361) ;
- `foldersInPlace` (l. 363-419) : **seconde marche**, avec son propre `lstat` (l. 392 et 402), sa propre création (`mkdirSync`, l. 397-401, `EEXIST` toléré) et le verdict gardé par `memo` (l. 406-415) ;
- `Existing` (l. 421-422) ;
- `deposit` : mémoire l. 1019, `existingAt` l. 1041, `refused` sans compteur l. 1042 ;
- `placeLocated` (l. 1192-1224) : `foldersInPlace(…, true, folders)` (l. 1204), `NotVerifiable` levée (l. 1211, ajoutée par le signal) ;
- `existingAt` (l. 1226-1247) : `refused` pour une `FolderRefusal`, `absent` pour toute autre erreur (l. 1235-1239) ;
- `rootOf` (l. 1249-1260) : le « Dossier des documents » réglé s'il contient le chemin, sinon le dossier de l'espace ;
- `classifyPresent` (l. 1262-1273, ajoutée par le signal) : jamais appelée pour `absent` ni pour `refused` ;
- `countFailedPlacement` (l. 1275-1298, ajoutée par le signal) : `NotVerifiable` donne « non vérifiée » (l. 1284-1287). Sinon, second relevé `existingAt` (l. 1289) : `classifyPresent` si le fichier est présent, et « non posée » (l. 1297) si le résultat est absent ou refusé, ou si ce relevé lève ;
- `ManagedFiles.receive` (l. 1300-1353) : mémoire l. 1307 ; `existingAt` l. 1329 ; `refused` compté « non posée » l. 1330-1333 ; `placeLocated` l. 1344 ; `countFailedPlacement` l. 1349. `ContentFlows.receive` (l. 559) porte les contenus partagés : il n'est pas concerné.

Autres fichiers à `8d3602eb` :

- `src/core/sync/files-summary.ts` : `summarizeFiles` (l. 6-30 ; `notPlaced`, `unverified` l. 27-28) ; `describeNotPlaced` (l. 32-54, phrase générique l. 40-46).
- `src/core/contracts/api/sync.ts` : `SyncFilesSummary` (l. 42-69 ; `notPlaced?` l. 56-63, `unverified?` l. 64-68).
- `src/backend/modules/sync/service.ts` : morceau « versions non posées » des `parts` (l. 3258-3261, total, « détail dans Fichiers »), entrée de `summarizeFiles` (l. 3275-3278).
- `src/renderer/features/sync/SyncPage.tsx` : `NotPlacedNotice` rend toutes les lignes de `describeNotPlaced` (l. 277 et 412-424), la première en gras. **Aucun changement nécessaire.**

`walkPlaceSync` (`e75a6c22`, `src/backend/util/place.ts` l. 233 et suivantes, partie serveur de 1c avec les correctifs des revues ; `db0f5faa` en était la première forme) :

- elle relève par `readPlaceSync` : `stat` de la racine, chemin réel de la racine, puis, pour chaque niveau, `lstat` et chemin réel ;
- elle rend le premier verdict `link`, `other`, `elsewhere` ou `unletteredMount` non admis ;
- elle ne consulte `admits` que pour `unletteredMount` ;
- avec `create`, elle crée un niveau à la fois, puis relève tout de nouveau ;
- elle ne garde **aucune mémoire** d'un appel à l'autre ;
- depuis `e75a6c22`, elle vérifie d'abord ses parties : chaque partie doit passer `isPlacePart` (exportée : jamais vide, `.`, `..`, ni avec « / », « \ » ou le caractère nul) et le chemin doit rester sous la racine. Sinon elle lève une erreur de code `EINVAL`, avant tout relevé et toute création ;
- **écart bloquant relevé par la relecture** : à `e75a6c22`, quand le chemin réel de la racine ne se relève pas, `readPlaceSync` n'a aucun chemin attendu (`expected` vaut `null`) et rend `here` pour une jonction plus bas. `folderAtItsPlace` la refuse aujourd'hui, car il compare au chemin réel du parent, et les deux cas « chemin réel de la racine illisible » de la relance 4 de `d231-reception-place.test.ts` (l. 1284 et l. 1310) l'exigent. **Option (a) retenue par ORCH** : la demande P-9 est acceptée et confiée à la session 1c (correctif c2, sur `claude/d233-1c-serveur`, au-dessus de `e75a6c22` ; commit `ff5f9b09`). Dans `readPlaceSync`, quand la racine est illisible, le chemin attendu d'un niveau est le chemin réel du niveau précédent suivi du nom, s'il a été lu, et sinon il n'y a aucune attente. Quand la racine est lisible, rien ne change. L'étape 2 appelle la marche corrigée, sans modifier `place.ts`.

`refusalOf` (`documents/service.ts`, `e75a6c22`) en est l'exemple d'appel :

- sa racine est `files/documents` de l'espace, ou le dossier réglé, jamais jugée ;
- sa clé est `files/documents/` suivi de `level.rel` ;
- l'endroit est `documents` et l'autorisation est consultée avec note ;
- elle traduit `other` par « aucun refus de place ».

`MountSeenIn` prévoit déjà `synchronisation` (`mount-port.ts`, `e75a6c22`). `wellFormedMountPath` (`mount-permits.ts` l. 37-41) n'accepte pour les documents qu'un chemin sous `files/documents/`.

### Règle de comptage (tranchée par lecture du code ; remplace l'hypothèse de l'avenant, section 7)

**Les versions refusées pour un disque monté sans lettre sont un sous-ensemble de `notPlaced`.** Preuve par lecture de `8d3602eb` :

- toute `FolderRefusal` de la réception devient `refused` dans `existingAt` (l. 1238) ;
- `refused` n'est compté qu'à deux lignes, toutes deux « non posée » : `receive` l. 1330-1333 et `countFailedPlacement` l. 1297 (second relevé). `classifyPresent` n'est jamais appelée pour `refused` (l. 1290-1291 ; dans `receive`, la branche l. 1330-1333 passe à la ligne suivante avant l. 1334-1340) ;
- `filesNotPlaced` est un ensemble de chemins absolus : une version n'y est comptée qu'une fois par cycle ;
- `deposit` ne compte rien pour `refused` (l. 1042).

D'où la règle, à construire :

- **Cycle.** `filesNotPlacedUnlettered?: Set<string>` (chemins absolus) est rempli **aux deux mêmes lignes** que `filesNotPlaced`, et seulement quand la cause du refus rendu par `existingAt` est `unletteredMount`. Pour `countFailedPlacement`, c'est la cause du second relevé, celui qui décide du compte. L'inclusion est donc vraie par construction, comme `spaceDenied` dans `filesDenied`.
- **Bilan.** `SyncFilesSummary.notPlaced` garde son sens : le total, inchangé pour un lecteur d'avant l'étape 2, ainsi que le morceau des `parts` de `syncNowCycle`. Le champ additif `notPlacedUnlettered?: number` compte les chemins de `filesNotPlacedUnlettered` **présents aussi** dans `filesNotPlaced`. Il est absent quand il vaut 0 et n'est jamais plus grand que `notPlaced`.
- **Phrases.** La phrase générique compte `notPlaced − notPlacedUnlettered` et n'est écrite que si ce nombre est positif. La phrase du disque compte `notPlacedUnlettered`. Il n'y a jamais de double compte, ni de second champ concurrent de `notPlaced`. Choix d'ORCH, réversible : le bilan garde le total, au lieu de deux champs disjoints comme `denied` et `deniedTemplates`, pour ne changer ni le sens de `notPlaced` ni les bilans déjà écrits.

### Résultat attendu (choix d'ORCH, réversibles, sauf mention)

1. **`foldersInPlace` passe sur `walkPlaceSync`, création comprise (CH-12 : plus de seconde marche).**
   - Il garde le contrôle « chemin hors de la racine » (l. 386-387 : refus de cause `outside`). `foldersInPlace` trie ses parties par `isPlacePart` (exportée par `src/backend/util/place.ts` depuis `e75a6c22`) ; une partie refusée, ou une erreur `EINVAL`, devient `FolderRefusal` de cause `outside` ; à la réception, la version est comptée non posée (phrase générique), jamais un arrêt du cycle ; au dépôt, la ligne reste en attente.
   - Il appelle `walkPlaceSync(root, rel.split(sep), { reads, create, admits })` :
     - `reads` : relevés de `RECEPTION_PLACE`, par `placeReads`, sur le modèle de `copyReads` de `documents/service.ts` ;
     - `create` : `true` pour la pose, `false` pour le relevé ;
     - `admits` : l'aide d'admission (point 3).
   - Tout verdict rendu est un refus (`FolderRefusal` avec sa cause), `other` compris : ce poste ne pose jamais une version sous autre chose qu'un dossier, comme aujourd'hui (l. 405). C'est cet appelant qui décide, conformément au contrat de `walkPlaceSync`.
   - `folderAtItsPlace`, `deepFolderInPlace`, `placePlatform`, `realOf` et l'importation de `samePlace` sont retirées.
   - Effet voulu : chaque niveau est rejugé à chaque marche (relances 3 et 4 de D231 couvertes sans mémoire).
   - Coût : un `realpath` de la racine et un par niveau, pour chaque ligne (limite, point ouvert 1).
2. **`RECEPTION_PLACE`** : `{ realpath?, platform?, stat?, lstat? }`, mêmes champs que `COPY_PLACE`. Les essais existants, qui ne règlent que `realpath` et `platform`, restent valides.
3. **Admission** : une aide privée nouvelle du module, nom libre, par exemple `admitsMount(memo, root, level)`.
   - **Clé.**
     - Si la racine est le « Dossier des documents » réglé (`documentsFolderOf`) : `files/documents/` suivi de `level.rel`.
     - Si la racine est le dossier de l'espace et que `level.rel` commence par `files/documents/` : `level.rel`.
     - Sinon, c'est-à-dire pour les niveaux `files` et `files/documents` au-dessus de la racine des documents : **admis sans consultation ni note**, comme avant l'étape 2 et comme `refusalOf`, qui ne les juge pas. Un lien ou `elsewhere` y reste refusé, car `walkPlaceSync` ne consulte jamais l'admission pour eux.
     - La même clé que les documents : le même dossier a la même clé pour les documents et pour la réception (section 2).
   - **Consultation.** `mountPermitted(db, { place: 'documents', path, dev: level.dev, ino: level.ino }, 'synchronisation', mountLabelOf(db, 'documents', path))`, **avec note** : un refus non autorisé est noté pour la rubrique « Disques montés dans un dossier ». La consultation sans note (`{ note: false }`) n'est pas employée ici.
   - **Mémoire.** `FolderMemo` devient `{ admitted: Map<string, boolean> }`, clé « chemin dans l'espace, `dev:ino` », le temps d'un appel de `receive` ou de `deposit`, jamais d'un cycle à l'autre. Une seule consultation et une seule note par niveau et par appel, même quand `walkPlaceSync` consulte de nouveau après une création. Aucun verdict de place n'y est gardé.
4. **Disque sans lettre autorisé sur ce poste : version posée** (vérification habituelle de la pose : empreinte, lecture seule). **Non autorisé** : la version n'est pas posée. Elle est comptée « non posée » et « disque sans lettre », et le refus est noté pour la rubrique. **Jamais de refus de l'opération reçue** : la ligne est appliquée, les autres versions du cycle sont posées, le cycle va à son terme (décision du propriétaire, point 13, option (a) : « un signal à l’écran, sans jamais refuser l’opération reçue »). Reprise de l'existant de `deposit` : la ligne reste en attente, le refus est noté, aucun compteur nouveau.
5. **`FolderRefusal`** porte `cause: 'link' | 'elsewhere' | 'unletteredMount' | 'other' | 'outside'`. `existingAt` rend `{ at, stat, cause? }` : la cause seulement, rien d'autre.
6. **Signal** :
   - un ensemble `filesNotPlacedUnlettered?` dans `ContentCycle`, avec son commentaire « parmi `filesNotPlaced` » ;
   - `notPlacedUnlettered?` dans `SyncFilesSummary`, avec son commentaire et la ligne du journal `docs/CONTRACTS.md` par ORCH au moment C ;
   - `summarizeFiles` : une entrée et une sortie de plus (règle de comptage) ;
   - `syncNowCycle` : une seule entrée ajoutée à l'appel de `summarizeFiles` (l. 3276). Le morceau des `parts` (l. 3258-3261) reste le total, inchangé ;
   - `describeNotPlaced` : la phrase de la section 7 de l'avenant (choix A7), accordée par `plural()`, et la phrase générique réduite aux autres versions.
     - Singulier : « 1 version n’est pas posée : un dossier de son chemin est un disque monté sans lettre de lecteur, que Project OS ne peut pas vérifier. La modification est gardée. Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier), puis synchronisez de nouveau. »
     - Pluriel : « 2 versions ne sont pas posées : un dossier de leur chemin est un disque monté sans lettre de lecteur, que Project OS ne peut pas vérifier. Les modifications sont gardées. Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier), puis synchronisez de nouveau. »
     - La fin reprend le texte de `MOUNT_ADVICE` (`mount-port.ts`), recopié dans `core/sync/files-summary.ts`. Le noyau (`src/core/`) ne peut pas importer `src/backend/`. Un essai unitaire vérifie l'égalité : il importe `MOUNT_ADVICE` si les frontières des essais l'admettent, sinon il lit le source de `mount-port.ts`, comme le faisait l'essai unit-web de 1b-β (choix d'ORCH, réversible : un seul texte de référence, et une copie gardée par un essai).
     - Aucune phrase « qui peut autoriser » (D-234).
7. **`SyncPage.tsx`** : non touché. La carte « Fichiers » rend déjà toutes les lignes (`NotPlacedNotice`).
8. **`place.ts`, `mount-port.ts`, `mount-permits.ts`, `documents/**`** : appelés, jamais modifiés.

### Non touchés par l'étape 2

- `src/backend/util/place.ts`, `src/backend/workspace/mount-port.ts`, `src/backend/app/mount-permits.ts`, `src/backend/modules/documents/**` ;
- `src/renderer/features/sync/SyncPage.tsx` ;
- dans `contents.ts` : `classifyPresent`, `NotVerifiable`, `openPlaced`, `presentHasContent`, `rootOf` et le reste de `deposit`, de `receive` et de `placeLocated`.

### Limites (à écrire dans le code et dans `docs/DECISIONS.md` à l'intégration)

- Le disque monté sans lettre n'est imité à la réception que par injection sous Linux. Le comportement réel de libuv n'y est pas éprouvé (hypothèse de la fiche, « Constat »).
- **Coût** : sans mémoire des chemins réels, chaque ligne à `locate` coûte un `realpath` de la racine et un par niveau, à chaque cycle. Sur un « Dossier des documents » partagé en réseau, le cycle peut ralentir. Ce coût n'est pas mesuré.
- Les niveaux `files` et `files/documents` sous le dossier de l'espace ne sont jamais jugés comme disque sans lettre, ni par les documents ni par la réception. Un lien ou `elsewhere` y reste refusé à la réception.
- La reprise de l'existant de `deposit` ne dit rien à l'écran de la synchronisation. Le dossier apparaît dans la rubrique, avec l'endroit « synchronisation ».
- La fin de la phrase recopie `MOUNT_ADVICE`. Un essai garde l'égalité des deux textes, pas une importation commune.
- La mémoire des refus se perd au redémarrage (limite de l'étape 1).

### Points ouverts

1. **ORCH, coût** : mesurer à la troisième recette Windows, sur un dossier partagé, le temps d'un cycle à plusieurs centaines de versions. S'il est trop long, une tranche ultérieure ajoute une mémoire **dans `walkPlaceSync`** (`place.ts`, une seule définition), jamais une marche locale. Le passage sur le cas de coût de D231 est accepté ici (choix d'ORCH, réversible).
2. **ORCH, niveaux au-dessus de la racine des documents** : `files` et `files/documents` admis sans consultation (point 3 du résultat attendu). L'autre choix est de les refuser sans levée possible : la réception serait alors plus stricte que les documents, sans moyen de lever le refus.
3. **ORCH, Windows réel** : aucun cas de réception sur disque virtuel n'est prévu (`tests/unit/d233-disque-sans-lettre-windows.test.ts` et `avecDisqueVirtuel` sont à l'étape 1, session 1c). Proposition : ajouter ce cas à la troisième recette, par une attribution à part.
4. **ORCH, signatures et correctif c2** : l'étape 2 dépend de `walkPlaceSync(root: string, parts: readonly string[], options: PlaceWalkOptions = {}): PlaceWalkVerdict | null`, de `isPlacePart(part: string): boolean` et de `mountPermitted(db, key, seenIn, label, options)`, tels qu'à `e75a6c22`, puis du commit `ff5f9b09`, le correctif de `readPlaceSync` pour une racine illisible, demandé par ORCH à la session 1c. Le lancement de l'étape 2 attend l'intégration de `ff5f9b09` dans l'étape 1. Si la relecture ou la partie écran les change avant leur déclaration de signatures figées, ce moment A est relu.
5. **ORCH, P-8** : `git fetch --all --prune` au versement, puis le même balayage des branches.
6. **ORCH** : revue indépendante du moment A (P-2), puis versement des blocs du registre et des annonces P-6.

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
- 2026-11-16 — **Avenant D-234 (ORCH), élargissement (moment B de la procédure), relecture sur `integ-g48` `944221f7`** (lecture seule ; fiche, registre et code hors synchronisation identiques à `ee7c81c4`) :
  - décision du propriétaire du 2026-11-16, point 17 (message cité en entier, avenant, section 1) : (a) renversé (« tout compte du poste »), (b) et (d) confirmés ; (c) confirmé ensuite, le même jour (« 15 et 17 c'est bon je suis tes recommandations ») ;
  - lecture d'ORCH de (a), réversible, à confirmer : tout compte actif choisi sur ce poste (marque `anyAccount`, et non `always` comme le décrivait l'option) ; retrait d'une autorisation et liste ouverts de même (choix A10) ;
  - résultat vérifié par lecture : `anyAccount` réalise cette lecture sans relever le plafond (85) ; quatre listes gardées, et l'attente de `droits-propagations.spec.ts`, fausse depuis T9b, corrigée par 1c (choix A6) ; aucune autre garde ne bloque une écriture du poste à cible « espace » ; `workspace.mounts` rend des titres : un cas de `filterResult`, décidé par la règle existante des fichiers sources de `check`, extraite en une seule méthode (choix A2, décision O-14 : le rôle en lecture seule de 1b-α voit le titre, `documents.get` couvrant le fichier) ; le chemin reste rendu (décision O-13) ; la trace, sans projet, n'est rendue qu'à un administrateur (choix A3) ;
  - état de 1b-α (`50ea7ab2`) et de 1b-β (`99f011aa`) lu dans leurs commits : `canAllow`, `MOUNT_WHO` et sa copie `MOUNTS_WHO`, deux boutons inactifs, essai du compte en lecture ;
  - demandes P-9 de `D234-CHANGEMENT-DOSSIER` prises par la partie serveur de 1c (choix A12, décision O-1 : plus de voie de repli dans la fiche sœur, un seul écrivain de `walkPlaceSync`) : signatures figées au moment C de l'étape 1, `walkPlaceSync` (verdict typé, `other` compris) et `refusalOf` réécrite sur elle, consultation sans note, aide de disque virtuel ;
  - session 1c conçue en deux parties, depuis `99f011aa` (serveur au niveau 3, puis écran au niveau 2, décision O-16), intégrée au même moment C que α et β ; balayage qualité : méthodes `ANY_ACCOUNT` exemptées de l'assertion de la l. 150 (décision O-15) ; ordre de départ commun aux trois fiches du moment A (avenant, section 8) ;
  - branches non intégrées (P-8, refs locales, sans `git fetch` : lecture seule) : base commune de chaque ref avec `integ-g48` et `git diff --name-only <base> <ref>` sur les fichiers de 1c : 118 refs touchent l'un d'eux ; 113 sont de l'ancienne lignée (base `a168adf8`, classée « sans travail concurrent » par D-233) ; `claude/d233-disque-sans-lettre` (cette tranche) ; deux branches en pause, `origin/claude/chantier-sd-documents` (`documents/service.ts` : aucune de ses fonctions n'est une fonction de 1c) et `origin/claude/chantier-uc08-visibilite` (`access/service.ts` : ses ajouts à `filterResult` sont des cas du `switch` des listes ; elle ne touche pas la règle des fichiers sources de `check` : `git diff <base> <ref>` n'a aucune ligne avec `fileReaders`, `relativeFile` ou `sources ??`) ; `origin/claude/sm-07-studio-lecture-sans-ecriture` (close ; seul son commit de journal `247f9fa2` n'a pas d'équivalent intégré, sans code) ; `origin/claude/d3-ancien-d66-abandonne` (abandonnée, décision 4) ;
  - contrôle automatique simulé (ce n'est pas le contrôle au versement) : avenant, partie 7 ;
  - à faire par ORCH au versement : conditions de l'en-tête ; `git fetch --all --prune`, puis le même balayage des branches non intégrées par base commune sur les fichiers de 1c, puis `node scripts/controle/check-overlaps.mjs --chantier D233-DISQUE-SANS-LETTRE` en mode complet (fusion à blanc de `claude/d233-disque-sans-lettre` comprise) et `--statique`, avec les trois fiches du moment A et leurs blocs du registre ; annonces P-6 de 1c ; lignes du registre ; revue indépendante.

2026-11-16 — **Annonce d’ORCH (P-6) : D234-IMPORT-DOCUMENT-SANS-LIEN** (D-234 ; point 16, option (a) ; point 17 (d)) partage `src/backend/modules/documents/service.ts` avec l’étape 1 de cette tranche, fonctions disjointes (revue du moment A sur `99f011aa` et sur l’arbre de révision de 1b-α ; 1c touche `folderLinkRefusal`, `templateLinkRefusal` et `refusalOf`). Elle écrit `withChosenSource`, `chosenRootPlace`, `copyFdToNewFile`, `stageChosenSource`, `stageChosenImport`, `withChosenSourceCopy` et passe sur `copyToNewFile`, `readChosenSource`, `isUnderWorkspaceRoots`, `storeTemplateFile` (chemin contrôlé), `inPrivateDirectory` et `importedContent`. Elle **appelle sans les modifier** la méthode `chosenSourceLink` et `atItsPlace`, et compte sur la décision 9 de cette fiche (la source choisie reste hors de la règle à deux signes ; point 17 (d)). L’essai H de `tests/integration/d234-import-document-sans-lien.test.ts` le garde ; sa variante à deux signes H2 est ajoutée par ORCH au moment C de la seconde des deux intégrations. Départ en parallèle de l’étape 1, ordre d’intégration libre ; la seconde intégrée fusionne `integ-g48` avant son moment C. Elle ne touche ni `src/backend/util/place.ts`, ni `mount-port.ts`, ni `mount-permits.ts`, ni l’écran.

2026-11-16 — **Annonce d’ORCH (P-6) et demandes (P-9) de D234-CHANGEMENT-DOSSIER** (D-234 ; point 12, option (a)). L’étape b de cette tranche, après l’intégration de l’étape 1 (1b-α, 1b-β et 1c) et de `D234-IMPORT-DOCUMENT-SANS-LIEN`, **appelle sans les modifier** `walkPlaceSync`, `readPlaceSync`, `placeReads`, `PlaceReads` et `PlaceLevel` (`src/backend/util/place.ts`), `mountPermitted` (avec `{ note: false }`), `mountLabelOf` et `MOUNT_ADVICE` (`src/backend/workspace/mount-port.ts` ; jamais `MOUNT_WHO`), et, par une méthode publique nouvelle `folderChangeGuard` ajoutée à côté de `mountCandidate` dans `src/backend/modules/documents/service.ts`, la marche privée `refusalOf`. Demandes, acceptées par l’avenant D-234 de cette fiche (section 5 bis, choix A12 ; décision O-1 d’ORCH) : (1) signatures figées au commit relu de 1c ; (2) `walkPlaceSync` écrite par 1c dans `place.ts`, `refusalOf` réécrite sur elle sans changer son comportement ; `walkPlaceSync` rend pour le premier niveau qui n’est pas un dossier ordinaire un verdict typé (`link`, `elsewhere`, `unletteredMount`, `other`) et laisse l’appelant décider : `refusalOf` traduit `other` par `null` comme aujourd’hui, `changeFolder` par un refus ; aucun autre appelant ne réinterprète un niveau ; (3) la consultation sans note ; (4) l’aide de disque virtuel dans `tests/helpers/d233-disque-virtuel.ts`. `D234-CHANGEMENT-DOSSIER` ne modifie jamais `place.ts`.
- 2026-11-16 — **Moment A de l'étape 2 (ORCH), relecture sur `integ-g48` `8d3602eb`** (lecture seule ; `walkPlaceSync` et `isPlacePart` lues dans `e75a6c22`, partie serveur de 1c ; correctif c2 de `readPlaceSync` demandé, commit `ff5f9b09`) :
  - constat relu : la seconde marche de `foldersInPlace`, ses deux comparaisons (`folderAtItsPlace`, `deepFolderInPlace`) et sa mémoire (`FolderMemo`) ; les ajouts du signal (`NotVerifiable`, `classifyPresent`, `countFailedPlacement`) ; `SyncPage.tsx` rend déjà toutes les phrases ;
  - choix d'ORCH, réversibles : `foldersInPlace` sur `walkPlaceSync`, création comprise ; les deux comparaisons et la mémoire des verdicts sont retirées ; `FolderMemo` ne garde plus que l'admission ; les niveaux au-dessus de la racine des documents sont admis sans consultation ; la consultation se fait avec note (endroit `synchronisation`) ; le bilan garde le total de `notPlaced` et reçoit `notPlacedUnlettered` (sous-ensemble) ; la phrase générique vient en tête ; la fin de la phrase est recopiée de `MOUNT_ADVICE` et gardée par un essai ; le cas de coût de D231 et le titre du cas (7) du signal changent par passage ;
  - règle de comptage tranchée par lecture : sous-ensemble de `notPlaced` (deux lignes de compte seulement ; `classifyPresent` jamais appelée pour `refused` ; ensemble de chemins) ;
  - branches non intégrées (P-8 ; refs locales et `refs/remotes`, sans `git fetch`) : base commune de chaque ref avec `integ-g48`, puis `git diff --name-only <base> <ref>` sur les fichiers de l'étape 2 et du signal. 539 refs lues, dont 133 non intégrées ; 103 touchent l'un de ces fichiers, toutes de l'ancienne lignée (base `a168adf8`). `origin/claude/recette-windows` n'a aucune base commune : c'est une branche orpheline de rapports de recette, sans `src/`. Aucune autre ref ne touche ces fichiers. En particulier, `claude/d233-1c-serveur` (`e75a6c22`), `claude/d233-disque-sans-lettre` (`99f011aa`), `claude/d234-changement-dossier` (`ed244c13`), `claude/d234-import-document-sans-lien` (`79ea4b9c`) et `origin/claude/chantier-sd-documents` (seul `sync/recovery-fields.ts` sous `sync/`) n'en touchent aucun ;
  - contrôle automatique simulé, qui n'est pas le contrôle au versement. Il est lancé sur une copie des fichiers suivis de `8d3602eb`, où sont insérés cette fiche, les blocs du registre et les quatre annonces P-6, avec `node scripts/controle/check-overlaps.mjs --statique --racine <copie>`. Résultat : code 0, « **Verdict : aucun chevauchement trouvé** », 0 bloquant nouveau, 0 bloquant connu, 123 « à examiner » et 90 informations (copie sans ces textes : 122 et 73) ;
  - même copie, avec `--chantier D233-DISQUE-SANS-LETTRE` : code 0, « aucun chevauchement trouvé », 0 bloquant ;
    - 15 « à examiner » : les 14 d'avant, plus un `ATTRIBUTION_DOUBLE` sur `tests/integration/d233-reception-signal.test.ts`, attribué à `D233-RECEPTION-SIGNAL` ; c'est le passage sur le titre du cas (7), annoncé ;
    - 28 informations : les 11 d'avant, plus 17 attributions conditionnelles partagées sur les fichiers de la synchronisation, dont 12 avec K et SD (CH-113, zone de K tenue par SD) et 5 avec `D233-RECEPTION-SIGNAL` (`contents.ts`, `service.ts`, `api/sync.ts`, `files-summary.ts`, essai D231) ;
  - relecture indépendante : verdict « à corriger » (un bloquant : racine au chemin réel illisible ; trois importants : `EINVAL`, comptage, essai des phrases ; mineurs), corrigé en r2 ; bloquant levé par l'option (a), correctif c2 de la session 1c ;
  - `docs/STATUS.md` inchangé ;
  - à faire par ORCH au versement : `git fetch --all --prune` et le même balayage ; contrôle complet (`--chantier D233-DISQUE-SANS-LETTRE`) et `--statique` ; revue indépendante ; annonces P-6 (SD, CF, `D233-RECEPTION-SIGNAL`, COORD) ; lignes du registre.

2026-11-16 — **Étape 1 vérifiée, étape 2 intégrée (D-236)** : étape 1 vérifiée sur `23e06b32` et poussée ; étape 2 `6bc14550`, correctifs `72bf1eb2` et `a81af096` (niveau 3), relecture adverse conforme, intégrée en `ee4610cc` ; vérification complète au moment C de D-236. Décisions d'ORCH (réversibles) : `readPlaceSync` s'arrête après un dossier de verdict `elsewhere` (aucun niveau relevé au-delà d'une jonction qui mène ailleurs ; passage sur `src/backend/util/place.ts`, deux attentes de `tests/unit/d233-place-regle.test.ts` accordées) ; une ligne locale ancienne dont un dossier porte « \ » sous Linux reste en attente au dépôt et non posée à la réception (limite écrite) ; titres et commentaires de `tests/integration/d231-reception-place.test.ts` accordés (aucun contrôle changé). Limite : sous un disque monté sans lettre non autorisé, les niveaux présents sont encore relevés avant le verdict (rien créé ni lu) ; coût du relevé sans mémoire non mesuré sur un partage réseau.

2026-11-17 — **Annonce d'ORCH (P-6), passage étroit (accessibilité, suite de D-235)** : dans `src/renderer/features/mounts/MountsPage.tsx`, chaque bouton d'une ligne (« Autoriser ce dossier sur ce poste… », « Retirer l'autorisation ») est décrit par le libellé de son dossier (`aria-describedby` vers le libellé de la ligne, identifiants tirés de `useId`) ; le nom du bouton reste son texte visible ; aucun texte visible changé. Essai `tests/unit-web/d233-rubrique-disques.test.ts` : un cas ajouté ; le cas « sont actifs, sans aucune donnée de droit » interdisait tout `aria-describedby` (contre le retour de la phrase « qui peut ») : il exige maintenant que chaque description désigne le libellé du dossier de sa ligne, et toujours aucune phrase « qui ». Rouge constaté avant le correctif, vert après (32 cas) ; trois mutations tuées (description vers la mauvaise ligne, description absente, description vers une phrase « qui »). Parcours `d233-rubrique-disques` vert.

2026-11-17 — **troisième recette Windows (run 43980723481, tête 6b90a053, D-238)** : `tests/unit/d233-disque-sans-lettre-windows.test.ts` : dossier ordinaire et jonction vers le chemin de volume du même disque (verdict `elsewhere`) **réussis sous Windows réel** ; cas du disque virtuel sans lettre **sauté** (raison non écrite au journal). Dans `d234-changement-dossier-windows`, le même disque a donné `elsewhere` au lieu de `unletteredMount` (voir la fiche D234-CHANGEMENT-DOSSIER). L’hypothèse libuv (chemin réel illisible pour un disque monté sans lettre) reste **non confirmée**. Passage étroit d’ORCH (P-6) sur l’aide `tests/helpers/d233-disque-virtuel.ts` (verrou, nom de volume unique, relevé au journal) ; attentes inchangées.

## Avenant D-240 (2026-11-17) : disque monté dans un dossier sous Windows réel — étape 3

**Faits établis par la quatrième recette (run 44005515555, `5c64d857`, résultat vérifié dans le journal)** : un disque virtuel attaché **sans lettre** et monté par `mountvol` dans le dossier d'un document a un chemin réel **lisible** : `realpathSync.native` rend le point de montage lui-même, tel qu'il a été donné à `mountvol` (ici en forme courte `RUNNER~1`), **suivi d'une barre finale** (`…\<id>\`) ; le parent rend sa forme longue (`…\runneradmin\…\partage-B`). Le produit compare `join(chemin réel du parent, nom)` au chemin réel du dossier, à la casse près seulement : barre finale et forme courte font conclure « mène ailleurs » (`elsewhere`, refus dur, jamais levable). L'hypothèse de libuv (« chemin réel illisible ») est **fausse pour un point de montage** ; elle reste à éprouver pour une jonction vers `\\?\Volume{…}\` d'un disque qui n'a ni lettre ni point de montage.

**Défaut** : un disque monté comme dossier sous Windows (installation normale que la réponse 14 du propriétaire ne voulait pas bloquer : option (a) retirée, option (c) « deux signes réunis ») est refusé à tort, sans le choix laissé à la personne. Le refus est sûr (rien n'est écrit), mais il contredit la décision 14 (c).

**Conduite (lecture d'ORCH de la décision 14 (c), réversible)** :
1. Comparaison de place (`samePlace`, `util/place.ts`, une seule définition, CH-12) : une barre finale du chemin réel ne compte pas (sauf la racine d'un volume, `C:\` ou `/`).
2. Un dossier dont le chemin réel est **le chemin même par lequel Project OS l'a atteint** (le chemin relevé, sans la barre finale, à la casse près sous Windows) est à sa place, même écrit sous une autre forme que le chemin réel du parent (forme courte ou longue d'un nom) : c'est le cas d'un point de montage posé à cet endroit. Seul un point de montage réel produit ce cas (il faut les droits d'administrateur) ; une jonction vers un volume rend le chemin de ce volume ou rien.
3. Rien d'autre ne change : chemin réel illisible et autre volume → `unletteredMount` (levable) ; chemin réel lisible ailleurs (disque avec lettre, jonction vers un autre dossier) → `elsewhere`.
4. Essais Windows réels : le disque virtuel monté par `mountvol` est **à sa place** (aucun refus ; les documents sont écrits sur le disque) ; le cas « disque monté sans lettre » levable se joue par une **jonction** vers `\\?\Volume{…}\` d'un disque virtuel sans lettre ni point de montage (attendu : `unletteredMount`, puis autorisation, accès, retrait, refus ; si Windows rend un chemin lisible, le relevé l'écrit au journal et l'essai échoue avec le fait observé, jamais sauté) ; l'aide écrit au journal la raison de chaque saut.

**Limites écrites** : un point de montage donné sous une forme qui n'est ni celle du chemin relevé ni celle du chemin réel du parent reste refusé (`elsewhere`) ; non éprouvé sous Windows avant une cinquième recette.

2026-11-17 — **Étape 3 éprouvée sous Windows réel (D-246, septième recette, run 44087969949)** : `d233-disque-sans-lettre-windows` 4 sur 4 et `d234-changement-dossier-windows` 8 sur 8, aucun saut. Relevés : `mountvol` → chemin réel = point de montage avec barre finale, à sa place ; jonction vers `\\?\Volume{…}\` d'un disque sans lettre ni point de montage → chemin réel illisible (ENOENT), `unletteredMount`, « Autoriser », accès, retrait, refus ; lettre `R:` → « R:\ », `elsewhere`. Création des disques d'essai : `automount enable` avant chaque création (D-244). Limites écrites dans D-246.
