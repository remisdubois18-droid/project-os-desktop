# D234-CHANGEMENT-DOSSIER — changer le « Dossier des documents » sans jamais lire ni écrire à travers un lien

- **UC** : UC-02, UC-42. Fonction touchée : le réglage « Dossier des documents » de P4B (UC-25 et UC-27, cités en fonction touchée et en non-régression).
- **État** : « prévu » (moment A, 2026-11-16, D-234). Passe à « actif » au lancement de l'étape a, juste après le versement de ce moment A.
- **Branche** : `claude/d234-changement-dossier`. Deux étapes sur la même branche, un seul moment C (choix 3 d'ORCH). Arbre isolé, deux relecteurs adverses. **Niveau des sessions** (grille du propriétaire du 2026-11-16, rappelée ici ; c'est ORCH qui annonce le niveau au lancement) : partie serveur de l'étape a (contrat, `sha256Fd`, `sourceFd`, `beforePublish`) et étape b : **niveau 3** (effort élevé ; critère d : sécurité et droits d'accès), signalé au propriétaire ; partie écran de l'étape a (`FolderSettings.tsx` et son essai) : **niveau 2** (effort moyen).
- **Base** : étape a sur `integ-g48` au commit du versement de ce moment A (code de `944221f7`, qui contient `D233-RECEPTION-SIGNAL`). Étape b sur `integ-g48` après l'intégration de l'étape 1 de `D233-DISQUE-SANS-LETTRE` (1b-α, 1b-β et 1c) **et** de `D234-IMPORT-DOCUMENT-SANS-LIEN` (décision O-2 d'ORCH). Détail : « Base et ordre de passage ».
- **Statut visé** : UC-02 et UC-42, pour cette règle : « intégré (Linux) », jamais « vérifié » (UC-42 reste non vérifié, REV-EQ-5). La partie Windows n'est éprouvée qu'à la troisième recette Windows (une seule exécution, point 10 a), et seulement par les cas qui ne s'y ignorent pas.
- **Numéros de ligne** : relus sur `integ-g48` `944221f7` (arbre `/home/user/wt-g48`). Pour les fichiers de la tranche, ils sont ceux de `ee7c81c4` (`git diff --stat ee7c81c4 944221f7` ne touche aucun fichier de `src/backend/modules/documents/`, `src/backend/util/`, `src/core/contracts/api/documents.ts`, `src/renderer/features/documents/` ni `docs/guide/` ; résultat vérifié). Ceux marqués « `50ea7ab2` » viennent du commit de 1b-α (branche `claude/d233-disque-sans-lettre`, relu par `git show`) : la session les relit sur sa base.

## Décisions

### Décisions confirmées du propriétaire (texte exact)

- **Point 12, le 2026-11-16 (D-234)** : « 12 il faut lancer la correction des maintenant ». Option (a) du point 12 : « une tranche dédiée qui reprend les lectures et créations sans lien des tranches D-229 à D-231 », lancée tout de suite (la réponse du 2026-11-15 la plaçait « à la reprise de la zone »).
- **Point 17, le 2026-11-16 (D-234)**, message cité en entier au point 17 de la section D-226 de `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (l. 129) : « 17 j'ai pas tout compris mais il faut la (b) Pas de raison obligatoire : il y a déjà un avertissement, une case à cocher et une trace (qui, quand, quel dossier). (d) Un fichier que vous choisissez vous-même reste lu comme aujourd’hui : vous l’avez désigné en connaissance de cause. et enfin « tout compte du poste » pour (a). »
- **Points 15 et 17 (c), le 2026-11-16 (D-234)** : « 15 et 17 c'est bon je suis tes recommandations » (même fichier, l. 127 et l. 129). Point 15 : option (a), risque ratifié pour une source de **modèle**, rien n'est construit. Point 17 (c) : confirmé, le message ne conseille pas de donner seulement une lettre au disque.
- **Point 14, le 2026-11-15 (D-233)** : « 14c, fait comme tu recommandes mais en laissant le choix car on peut pas ce permettre que suite a une erreur tout le logiciel est bloqué ». Option (c), telle que consignée (`docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` l. 126) : « le choix laissé à la personne : le refus ne vise que le dossier en cause, jamais le reste du logiciel ». La suite consignée, « et elle peut le lever pour ce dossier », est une **lecture d'ORCH (D-233, `docs/DECISIONS.md` l. 241), à confirmer**, comme l'ajout de D-233 qu'« aucun refus ne soit livré sans le choix à l'écran ».

### Lectures d'ORCH, à confirmer (jamais des décisions du propriétaire)

- **Point 15 étendu à cette tranche** : les fichiers de l'ancien dossier sont lus par la même suite que les modèles (`withChosenSource`, choix 14) ; la même course du second nom y vaut. Que la ratification du point 15 vaille aussi ici est une lecture d'ORCH, à confirmer (point au propriétaire 3 ; même lecture que pour l'import, décision O-9).

### Choix d'ORCH (moment A, 2026-11-16 ; réversibles, à confirmer ; jamais des décisions du propriétaire)

1. **Les deux racines ne sont jamais contrôlées.** L'ancien et le nouveau « Dossier des documents » sont choisis par la personne ; comme partout depuis D-229, ils peuvent être un lien, une jonction ou un lecteur associé. Seuls les dossiers et fichiers que Project OS parcourt ou crée **sous** ces racines sont lus et créés sans suivre de lien. Quand les documents sont dans l'espace, la racine est `files/documents` de l'espace (`documentsRoot`, `folder.ts` l. 36-38) ; au retour dans l'espace, si elle n'existe pas encore (la création de l'espace ne fait que `files/`, `workspace/manager.ts` l. 184), **la racine seule** est créée, sans contrôle, comme aujourd'hui (`mkdir` récursif, l. 258), avant toute marche.
2. **Conduite en cas d'élément refusé** (section 5) :
   - le reste est copié et vérifié ; rien n'est lu ni écrit à travers l'élément refusé ; il est listé à l'écran avec quoi faire ; l'ancien dossier n'est jamais vidé ;
   - **critère qui retient le réglage (décision O-4)** : un élément refusé ne retient le réglage que s'il contient un fichier enregistré selon la base (version, ou copie de travail) **qui n'est pas déjà présent, au même contenu (empreinte SHA-256 de la base), à sa place dans la nouvelle racine** ; sinon la personne peut choisir « Changer quand même » (case à cocher, pas de raison ; trace : qui et quand, avec le nombre d'éléments refusés, sans le dossier, section 9) ;
   - le retour des documents dans l'espace reste strict pour les versions enregistrées absentes de l'espace (même critère de présence ; sinon l'espace ne s'ouvrirait plus).

   À confirmer par le propriétaire (point ouvert 1).
3. **Deux étapes, une branche, un seul moment C.** L'étape a ne dépend d'aucun travail en cours. L'étape b appelle les aides de l'étape 1 de D233 (`walkPlaceSync`, `refusalOf`, consultation sans note) et de `D234-IMPORT-DOCUMENT-SANS-LIEN` (`withChosenSource`) : elle part après l'intégration des deux (décisions O-2 et O-11). Jamais une copie de la marche ni de la suite en attendant (CH-12).
4. **Disque monté sans lettre dans le nouveau dossier : conforme à 14 (c).** Cette tranche s'y conforme partout, nouvelle racine comprise :
   - **avant le changement**, ce dossier n'est pas encore en usage : l'autorisation du poste ne peut pas y être **donnée** (`mountCandidate` ne lit que la racine en usage : `refusalOf(path, path)`, `documents/service.ts` l. 2334-2335, `50ea7ab2`). Une autorisation déjà donnée pour **ce même dossier** (même chemin dans l'espace, même volume, même numéro : clé de `MountPermits`, `mount-permits.ts` l. 6-8, `50ea7ab2`) y est **reconnue** par la consultation sans note (`mountPermitted(…, { note: false })`, livrée par 1c, avenant D-234 de D233, choix A12). Sans autorisation, l'élément est refusé **seul**, sans note dans la mémoire des refus récents (la rubrique proposerait un geste qui échouerait : `allow` rend « Ce dossier n’est pas un disque monté sans lettre de lecteur : il n’y a rien à autoriser », `mount-permits.ts` l. 27, `50ea7ab2`) ;
   - **le choix reste à la personne** : « Changer quand même » (choix 2) ;
   - **après le changement**, le dossier est en usage : chaque élément refusé pour cette cause est relevé une fois par `placeInUse` (`refusalOf`), qui le **note** ; la rubrique « Disques montés dans un dossier » propose alors de l'autoriser, et le geste réussit ;
   - **pour recopier ensuite les documents manquants** : changer vers l'ancien dossier, puis revenir au nouveau ; au retour, l'autorisation est reconnue et les fichiers manquants sont copiés, sans rien écraser.

   Autre conduite, **exception à 14 (c) que seul le propriétaire peut décider** : refuser sans levée possible avant le changement. Point ouvert au propriétaire 2.
5. **Second nom** : un fichier à plus d'un nom (lien physique), côté ancien ou côté nouveau, est refusé et listé, comme pour les modèles (D-232) et la réception (D231-RECEPTION-PLACE).
6. **Échec d'écriture du nouveau dossier** (place insuffisante, droits, support) : la copie s'arrête, le réglage n'est pas changé, les copies déjà faites restent ; une nouvelle tentative les trouve « déjà présentes à l'identique » ; message explicite. C'est la conduite d'aujourd'hui (`folder.ts` l. 255-265), gardée. **Tout échec de `copyFileAtomic` arrête** : elle rend la même erreur `INTERNAL` pour une lecture et pour une écriture (`util/files.ts` l. 170-173). « Illisible » ne vise que les échecs **avant** `copyFileAtomic` (ouverture, relevé du descripteur, lecture d'un dossier) : listé, n'arrête pas les autres.
7. **Conflits** (un fichier déjà présent avec un autre contenu, hors des éléments refusés) : inchangés, tout est refusé avant toute copie (`folder.ts` l. 248-254 ; essai existant `tests/integration/documents-dossier-partage.test.ts` l. 116). Hors périmètre.
8. **Copies en flux : une par genre, jamais une troisième** (même texte que le choix 5 de `D234-IMPORT-DOCUMENT-SANS-LIEN`) :
   - `D234-IMPORT-DOCUMENT-SANS-LIEN` tient `copyFdToNewFile`, simple découpage de `copyToNewFile` (copie synchrone, temporaire dans le dossier des documents, sans borne, D-SD-5) ;
   - cette tranche tient deux options de `copyFileAtomic` (copie asynchrone, publication sans remplacer, ligne `TECH.ecriture-atomique`, titulaire COORD, par un passage annoncé) : `sourceFd` (lire un descripteur reçu) et `beforePublish` (contrôle appelé après la copie dans le temporaire, avant la publication ; choix 15) ;
   - ce sont les deux copies en flux qui existent déjà (`documents/service.ts` l. 445-518 ; `util/files.ts` l. 127-175), chacune étendue pour partir d'un descripteur. **Aucune des deux tranches n'appelle l'aide de l'autre. Aucune troisième boucle de copie n'est écrite.**
   - Raison : chaque appelant garde le genre de copie qu'il a aujourd'hui (`changeFolder` copie par `copyFileAtomic`, l. 259 ; l'import par `copyToNewFile`) ; passer `copyToNewFile` en asynchrone changerait tout le service, synchrone (`documents/service.ts` l. 303). Aucune promesse de rapidité n'en est tirée (choix 17).
9. **Aucune importation de valeur de `documents/service.ts` dans `folder.ts`.** `service.ts` importe déjà `folder.ts` (l. 76 ; l. 77 à `50ea7ab2`). Les liens inverses d'aujourd'hui ne sont que des `import type` (`conversions.ts` l. 20, `one.ts` l. 17, `view.ts` l. 13, `office-export.ts` l. 15, `planning-export.ts` l. 13). Le service rend à la place, par **une** méthode publique nouvelle (`folderChangeGuard`, section 6), ce que `changeFolder` doit appeler ; le gestionnaire `documents.setFolder` la lui passe.
10. **Messages** : ils finissent par `MOUNT_ADVICE` seule. `MOUNT_WHO` n'est jamais reprise (la réponse 17 (a) la rend fausse ; 1c la retire). Le nouveau dossier a son propre texte (choix 4).
11. **Règle d'affichage** : aucun identifiant (UUID) à l'écran, dans un message ou dans la trace ; aucun chemin dans la trace (règle existante, `documents/index.ts` l. 318). La trace ne porte que des nombres (section 9).
12. **Un fichier à la fois.** Chaque fichier est ouvert, contrôlé, utilisé et fermé avant le suivant : jamais plus de deux descripteurs ouverts (source et cible). Le plan et la copie **ouvrent chacun** le fichier et refont chacun tous leurs contrôles (le plan ferme chaque fichier avant le suivant).
13. **Une seule marche « relever, créer un niveau, relever de nouveau » (CH-12 ; décision O-1).** `walkPlaceSync` est écrite par la session 1c de D233 dans `src/backend/util/place.ts` (fonction de `TECH.regle-place`), avec `refusalOf` réécrite sur elle, la consultation sans note et l'aide de disque virtuel : les quatre demandes P-9 de cette tranche, acceptées dans l'avenant D-234 de D233 (section 5 bis, choix A12). Jamais deux interprétations des niveaux d'un chemin. Spécification qui garde le comportement de `refusalOf` : `walkPlaceSync` rend, pour le premier niveau qui n'est pas un dossier ordinaire à sa place, un **verdict typé** (`link` ; `elsewhere`, jonction hors de sa place ; `unletteredMount`, disque sans lettre ; `other`, autre chose qu'un dossier) ; c'est l'appelant qui décide : `refusalOf` traduit `other` par `null` comme aujourd'hui (l. 2317, `50ea7ab2`) ; `changeFolder` le traduit par un refus. Avec la création demandée, elle crée le premier niveau absent sans `recursive` (`EEXIST` toléré), puis relève de nouveau **tous** les niveaux ; un `unletteredMount` que l'appelant admet (consultation sans note) laisse la marche continuer (forme exacte écrite par D233). Elle existe aujourd'hui deux fois sous d'autres noms, `foldersInPlace` (`sync/contents.ts` l. 384-419, passée à `walkPlaceSync` par l'étape 2 de D233) et la création du dossier réservé (`projectfile/shared.ts` l. 339-347, plus tard). **`folder.ts` n'écrit aucune boucle de marche ni de création** et ne réinterprète aucun niveau.
14. **Une seule lecture de la source (CH-12 ; décision O-2).** `withChosenSource` (écrite par `D234-IMPORT-DOCUMENT-SANS-LIEN`, ligne `TECH.lecture-source-choisie`) porte toute la suite « relever, ouvrir sans suivre de lien, relever le nombre de noms, vérifier, user, refaire la marche, `chosenNodeVerdict`, refaire la marche ». L'étape b l'appelle pour chaque fichier de l'ancienne racine, et aussi pour chaque fichier déjà présent ou publié dans la nouvelle racine qu'elle relit ; elle ne réécrit jamais cette suite. Réglages qui lui manquent, demandés par P-9 à `D234-IMPORT-DOCUMENT-SANS-LIEN` avant le départ de l'étape b (forme et noms choisis par elle, signature figée au commit relu ; jamais une copie) :
    - (1) **la marche en paramètre** : par défaut la méthode `chosenSourceLink`, inchangée pour l'import et les modèles (17 (d)) ; pour cette tranche, `placeInUse` (règle à deux signes, `refusalOf`) côté ancien, la marche de la nouvelle racine (`walkPlaceSync` sans création) côté nouveau ;
    - (2) **une forme asynchrone écrite sur les mêmes étapes** (`use` rend une promesse, attendue avant les contrôles d'après ; les contrôles d'avant et d'après sont communs aux deux formes), jamais une seconde suite ;
    - (3) **un refus rendu comme verdict typé** (`link`, `names`, `changed`, `unreadable`, refus de la marche) au lieu d'une erreur portant les textes de l'import ;
    - (4) **`verify()` remis à `use`** : les contrôles d'après de la suite (relevé du descripteur : taille, date et nombre de noms inchangés ; marche refaite ; `chosenNodeVerdict` ; marche refaite), que `use` appelle avant de publier ; faits par `verify()`, ils ne sont pas refaits ;
    - (5) **un crochet d'essai entre la marche et l'ouverture** : par `vi.mock` de `node:fs` (`openSync`), comme les essais de `D234-IMPORT-DOCUMENT-SANS-LIEN`, jamais une variable d'environnement.
    - Réglages arrêtés par ORCH (D-234) : `walk` pour (1), l'usage asynchrone pour (2), `refusal` pour (3), `verify` pour (4) ; (5) sans réglage de plus.
15. **Aucun octet écrit avant le verdict (sécurité ; décision O-3).** Pour chaque fichier lu sous une racine : relever les niveaux → ouvrir sans suivre de lien → `fstat` → nombre de noms → **refaire la marche et `chosenNodeVerdict` sur le descripteur ouvert** → seulement alors lire ou copier les octets (le descripteur est épinglé : ce qui est lu est le nœud vérifié) → `fstat` après la copie (taille et date inchangées) → refaire la marche et `chosenNodeVerdict` → publier. Rien du nœud ouvert n'est écrit nulle part (temporaire, nouveau dossier) avant le premier verdict. La publication vient après les contrôles d'après : `copyFileAtomic` appelle `beforePublish` entre la fin de la copie dans son temporaire et `publishWithoutReplace` ; s'il rend faux, le temporaire est retiré et rien n'est publié. Le temporaire de `copyFileAtomic` est déjà créé en exclusif (`'wx'`, l. 145). **Précision d'ORCH, à confirmer** : il garde les droits d'aujourd'hui, pas 0o600, parce qu'il devient le fichier publié par lien physique (0o600 fermerait le document aux autres comptes d'un dossier partagé) ; rien n'y est écrit avant le premier verdict. Limite résiduelle : même classe que le point 15 (choix d'ORCH, lecture à confirmer).
16. **Demandes croisées à D233 (P-9), acceptées dans l'avenant D-234 de sa fiche (choix A12)** : (1) signatures figées au commit relu de 1c ; (2) `walkPlaceSync` et `refusalOf` réécrite sur elle (choix 13) ; (3) la consultation sans note (`mountPermitted(…, { note: false })`) ; (4) l'aide de disque virtuel dans `tests/helpers/d233-disque-virtuel.ts`. Cette tranche ne modifie ni `place.ts`, ni `mount-port.ts`, ni `mount-permits.ts`, ni `refusalOf`.
17. **Pas de promesse de rapidité (décision O-6).** Le changement reste synchrone dans le processus principal pour ses marches et relevés, comme la liste d'aujourd'hui (`folder.ts` l. 160-176 ; backend dans le processus principal, `src/main/main.ts` l. 387) ; seule la copie des octets est asynchrone. Le nombre d'appels au système par fichier augmente : de l'ordre de 50 à 60 (quatre à six marches de deux ou trois niveaux, chacune `statSync`, `lstatSync` et `realpathSync.native` par niveau, plus ouverture, relevés et publication), contre une dizaine aujourd'hui ; estimation par lecture, **non mesurée**. Sur un partage réseau, le changement peut être lent. Pas de réécriture asynchrone dans cette tranche (changement de structure). Mesure demandée à la troisième recette Windows (durée pour un nombre de fichiers donné), sinon point ouvert. Point au propriétaire 6, pour information.

## Constat (résultat vérifié par lecture sur `944221f7`, identique à `ee7c81c4` pour ces fichiers ; non éprouvé)

`changeFolder` (`src/backend/modules/documents/folder.ts` l. 204-285) suit les liens à chaque étape, dans l'ancien comme dans le nouveau dossier :

| Étape | Lignes | Ce qui suit un lien aujourd'hui |
|---|---|---|
| Liste de l'ancien dossier (`listFiles`) | l. 160-176 | `existsSync(root)` (l. 162) ; `readdirSync` (l. 164, sans `try` : un dossier illisible fait échouer tout le changement) d'un dossier relevé par `lstat` juste avant (l. 169), sans revoir qu'il n'a pas été remplacé. Un lien est **ignoré en silence** (l. 170-171). Une jonction vers un disque sans lettre, que Node voit comme un dossier (hypothèse de D-232, point 14), est parcourue. Le dossier réservé `projets-partages` est sauté (l. 167). |
| Contrôle des éléments du nouveau dossier | l. 226-238 | Un nom connu (`modeles`, `projets-partages`, identifiant d'un document de l'espace, l. 227) est admis sans regarder ce que c'est : un lien de ce nom passe. |
| Présence et empreintes (plan) | l. 240-247 | `existsSync(dst)` (l. 244) suit les liens ; `hashFile` (l. 178-185, par le chemin) lit la source et la cible à travers un lien (l. 245). |
| Copie | l. 255-265 | `mkdir(…, { recursive: true })` (l. 258) crée à travers un dossier lien ; `copyFileAtomic` (l. 259) ouvre la source par son chemin (`util/files.ts` l. 143) et, côté cible, crée le dossier en suivant les liens (l. 136) et relève la cible par `existsSync` (l. 140) ; la vérification relit la cible par son chemin (l. 260). |
| Fichiers manquants | l. 268-278 | `existsSync` (l. 271) : un lien compte comme présent. |
| Réglage | l. 280-284 | `input.store(target)` écrit `documentsFolders[identifiant d'espace] = chemin` dans `settings.json` (`documents/index.ts` l. 312-316 ; `app/settings.ts` l. 38), puis `attachDocumentsFolder` (l. 281). |

Conséquences (lues, non éprouvées) :

- **Lire hors du dossier** : un membre qui peut écrire dans l'ancien dossier partagé y remplace une version ou le dossier d'un document par un lien vers un fichier local du poste qui change de dossier. Ce fichier est copié dans le nouveau dossier, lisible par d'autres.
- **Écrire hors du dossier** : un membre qui peut écrire dans le nouveau dossier (déjà rempli par un autre poste) y remplace `modeles` ou le dossier d'un document par un lien. La copie crée des dossiers et écrit des fichiers ailleurs sur le poste.
- **Échec silencieux** : un dossier lien de l'ancien dossier est sauté sans rien dire ; ses fichiers enregistrés comptent seulement dans `missing`, et le réglage change quand même vers un dossier partagé (seul le retour dans l'espace refuse, l. 272-278).

## Chemin complet relu (résultat vérifié par lecture)

- **Écran** : `src/renderer/features/documents/FolderSettings.tsx`. `choose` (l. 45-53) demande un dossier (`shell.chooseDirectory`, l. 48), puis `change` (l. 30-43) appelle `documents.setFolder { folderPath }` (l. 35). « Ranger de nouveau les documents dans l'espace » appelle `change(null)` (l. 98-102). Erreur : `ErrorBanner` (l. 67). Succès : bloc `done` (l. 105-110), texte attendu par `tests/e2e/documents-dossier-partage.spec.ts` l. 97. `ApiError` porte `details` (`src/renderer/api/client.ts` l. 13-20).
- **Contrat** : `src/core/contracts/api/documents.ts`. Paramètres de `documents.setFolder` l. 1023 (`z.strictObject({ folderPath })`) ; résultat `DocumentsFolderChange` l. 523-530 (`copied`, `alreadyThere`, `missing`, en plus de `DocumentsFolderState` l. 512-521) ; l. 1103.
- **Gestionnaire** : `src/backend/modules/documents/index.ts` l. 306-329 : `changeFolder({ db, workspaceDir, folder, store })`, puis la trace `documents.folder.changed` (l. 319-327 ; `data: { summary, copied }`, aucun chemin). Le service des documents est à portée par `d()` (l. 149).
- **Droit et récupération** : `w('Régler le dossier des documents de ce poste', 'documents', WS)` (`src/core/access/catalog.ts` l. 424) ; récupération `none()` (`src/backend/modules/sync/recovery-fields.ts` l. 190). Rien à changer ; la session 1c de D233 ne doit pas non plus le changer (sa mutation 17).
- **Ancien dossier** : jamais vidé. **Hors de `changeFolder`** : l'ouverture avec un dossier indiqué (`station-folder.ts`, P4C, P4D) ne copie rien (« Hors périmètre »).

### Ce que fait le code aujourd'hui en cas d'échec partiel (résultat vérifié par lecture)

- **Refus avant la copie** (dossier relatif, dans l'espace, injoignable, éléments étrangers, conflits) : rien n'est copié, rien n'est réglé (l. 207-214, l. 226-238, l. 248-254).
- **Erreur pendant la copie** (`copyFileAtomic` lève, l. 259) : les fichiers déjà copiés restent ; le réglage n'est pas changé ; aucun retour arrière.
- **Copie qui ne correspond pas à l'original** (l. 260-263) : cette copie est retirée (`rm`, l. 261), refus `INTERNAL`, réglage inchangé ; **tout le reste du changement s'arrête**.
- **Écriture de `settings.json` qui échoue** (`input.store`, l. 280) : les copies restent, le dossier n'est pas rattaché ; le passage de 1b-α sur `AppSettingsStore.update` (valeur rétablie si l'écriture échoue) corrige la mémoire. Cette tranche ne touche pas `settings.ts`.
- **Dossier lien, ou illisible, de l'ancien dossier** : sauté en silence, ou échec de tout le changement (`readdirSync` l. 164).

## Aides réutilisées (CH-12 : appelées, jamais recopiées)

| Aide | Fichier | Où elle en est | Usage ici |
|---|---|---|---|
| `walkPlaceSync` (verdict typé, création d'un niveau à la fois) ; `readPlaceSync`, `placeReads`, `PlaceReads`, `PlaceLevel`, `placeVerdict` (`50ea7ab2` l. 50-161) | `src/backend/util/place.ts` | écrite par 1c (choix A12 de l'avenant) ; intégrée avec l'étape 1 de D233 | marche et création des dossiers sous la **nouvelle** racine |
| `refusalOf` (méthode privée, l. 2311-2327, `50ea7ab2`), réécrite par 1c sur `walkPlaceSync`, même comportement | `src/backend/modules/documents/service.ts` | 1b-α, 1c | jugement de chaque dossier de la **racine en usage** (l'ancienne avant le changement, la nouvelle juste après), par `folderChangeGuard().placeInUse` |
| `withChosenSource` (suite commune ; réglages de la demande P-9, choix 14) | `src/backend/modules/documents/service.ts` | écrite par `D234-IMPORT-DOCUMENT-SANS-LIEN` (`TECH.lecture-source-choisie`) | chaque fichier lu sous une racine, par `folderChangeGuard().withSource` |
| `mountPermitted` avec `{ note: false }`, `mountLabelOf`, `MOUNT_ADVICE` | `src/backend/workspace/mount-port.ts` | 1b-α ; 1c (consultation sans note, `MOUNT_WHO` retirée) | autorisation reconnue dans le nouveau dossier (sans note) ; libellé sans identifiant ; fin des messages |
| `copyFileAtomic` (l. 127-175), **options `sourceFd` et `beforePublish` ajoutées ici** (étape a) | `src/backend/util/files.ts` | intégrée (`TECH.ecriture-atomique`, COORD) ; passage annoncé | copie asynchrone du descripteur vérifié ; temporaire propre à l'appel en `'wx'` (l. 145) ; publication sans remplacer (`publishWithoutReplace`, l. 168) après `beforePublish` |
| `chosenNodeVerdict` (l. 746-752) | `src/backend/modules/documents/service.ts` | intégrée (D-232) | dans la suite commune |
| `openNoFollowSync` (l. 58), `NoFollowPlatform` (l. 20), `NO_FOLLOW_OPEN` (l. 27) | `src/backend/util/bounded-file.ts` | intégrée (D229-LIEN-BORNE) | dans la suite commune ; `NO_FOLLOW_OPEN.flag` pour les cas sans `O_NOFOLLOW` |
| `READ_NONBLOCK` (`bounded-file.ts` l. 12) | `src/backend/util/bounded-file.ts` | intégrée (`TECH.fichiers-prives`, COORD) | ouverture non bloquante, dans la suite commune |
| `sha256File` (l. 14-27) | `src/backend/util/hash.ts` | intégrée (`TECH.ecriture-atomique`) ; **`sha256Fd` extraite ici** (étape a) | empreinte d'un descripteur vérifié ; `hashFile` de `folder.ts` (l. 178-185) est retirée |
| `TEMP_SUFFIX` (`util/files.ts` l. 21), `isTemporary` (`folder.ts` l. 157), `PROJECT_FILES_DIR` (`project-file.ts` l. 131) | — | intégrées | temporaires ignorés par la liste ; dossier réservé sauté |
| `requiredFiles` (`workspace/integrity.ts` l. 112 ; chemin, empreinte et taille de chaque version) | — | intégrée | fichiers enregistrés sous un élément refusé, et leur empreinte (choix 2) |

Non réutilisées, et pourquoi :

- `foldersInPlace`, `deepFolderInPlace`, `folderAtItsPlace`, `FolderMemo` (`sync/contents.ts` l. 315-419) : privées à la réception (zone SD) ; leur création d'un niveau est mise en commun dans `walkPlaceSync` par D233, jamais recopiée.
- `copyToNewFile` et `copyFdToNewFile` : copie synchrone, l'autre genre (choix 8). `readBoundedFd` et `readChosenSource` : lecture en mémoire bornée à la taille d'un modèle, alors qu'un document n'a pas de taille maximale (D-SD-5).
- `copyLink`, `atItsPlace`, `placeOfHeld` : privés, un seul signe ; `refusalOf` est la marche à deux signes de la racine en usage.
- `tempBeside` (`documents/service.ts` l. 434) : `copyFileAtomic` nomme son temporaire elle-même (l. 137).
- `requireConfinedPath` (`util/files.ts` l. 50-79), donc l'option `within` : elle contrôlerait la racine, contre le choix 1. `within` n'est jamais passée.

## Frontière avec `D234-IMPORT-DOCUMENT-SANS-LIEN` (arbitrage d'ORCH, même texte dans les deux fiches)

- **Copies en flux** : une par genre (choix 5 de `D234-IMPORT-DOCUMENT-SANS-LIEN` = choix 8 de `D234-CHANGEMENT-DOSSIER`). `D234-IMPORT-DOCUMENT-SANS-LIEN` écrit `copyFdToNewFile` (synchrone, sans borne, D-SD-5) ; `D234-CHANGEMENT-DOSSIER` tient les options `sourceFd` et `beforePublish` de `copyFileAtomic` (asynchrone, ligne `TECH.ecriture-atomique`, titulaire COORD, passage annoncé). Aucune n'appelle l'autre ; aucune troisième copie.
- **Lecture de la source choisie** : une seule suite, `withChosenSource` (ligne `TECH.lecture-source-choisie`, créée par `D234-IMPORT-DOCUMENT-SANS-LIEN`, seul responsable) : ouvrir sans suivre de lien, relever le nombre de noms, refaire la marche et `chosenNodeVerdict` sur le descripteur ouvert, user, relever le descripteur (noms, taille, date), refaire la marche, `chosenNodeVerdict`, refaire la marche. Aucun octet n'est écrit avant le premier verdict. `D234-CHANGEMENT-DOSSIER` étape b l'appelle pour chaque fichier de l'ancienne racine et ne réécrit jamais cette suite ; s'il lui manque un réglage, elle le demande par P-9 à `D234-IMPORT-DOCUMENT-SANS-LIEN` avant son départ, jamais par une copie. Réglages arrêtés par ORCH (D-234) : `walk`, `refusal`, l'usage asynchrone et `verify` (les contrôles d'après remis à `use`, qui les appelle avant de publier ; faits une fois, jamais refaits) ; le crochet d'essai entre la marche et l'ouverture passe par `vi.mock` de `node:fs` (`openSync`), sans réglage de plus. Signature figée au commit relu de `D234-IMPORT-DOCUMENT-SANS-LIEN`.
- **Ordre** : `D234-CHANGEMENT-DOSSIER` étape b part après l'intégration de l'étape 1 de D233 et de `D234-IMPORT-DOCUMENT-SANS-LIEN`.
- **`documents/index.ts`** : une seule file, la ligne existante `src/backend/modules/documents/{index,managed}.ts` du registre, même bloc dans les deux fiches. `D234-IMPORT-DOCUMENT-SANS-LIEN` : gestionnaires `documents.importFile` et `documents.importVersion`, importation de la ligne des conversions ; `D234-CHANGEMENT-DOSSIER` étape b : gestionnaire `documents.setFolder`.
- **`documents/service.ts`** : `D234-IMPORT-DOCUMENT-SANS-LIEN` écrit `withChosenSource`, `chosenRootPlace`, `copyFdToNewFile`, `stageChosenSource`, `stageChosenImport`, `withChosenSourceCopy` et passe sur `copyToNewFile`, `readChosenSource`, `isUnderWorkspaceRoots`, `storeTemplateFile`, `inPrivateDirectory`, `importedContent` ; `D234-CHANGEMENT-DOSSIER` étape b ajoute seulement la méthode publique `folderChangeGuard`. `chosenNodeVerdict`, appelée par les deux, n'est modifiée par aucune.
- **`documents.importFile`** (méthode du service) reste à FORMATS ; `D234-IMPORT-DOCUMENT-SANS-LIEN` ne fait qu'en durcir la lecture de la source.
- Annonces P-6 réciproques dans le journal de chacune des deux fiches.
- **Ordre de départ** : celui de la section « Ordre de départ », identique dans les trois fiches.

## Résultat attendu

### 1. Marche sous chaque racine (étape b)

- **Racine en usage** (l'ancienne avant le changement) : chaque dossier parcouru est jugé par `folderChangeGuard().placeInUse('files/documents/<chemin>')`, qui rend `refusalOf` du service (section 6). Lien ou dossier qui mène ailleurs : refusé, sans levée possible. Disque monté sans lettre : lu s'il est autorisé sur ce poste ; sinon refusé, noté dans la mémoire des refus récents, et proposé par la rubrique. Un niveau `other` n'est pas un refus de place (comportement de `refusalOf`) : l'ouverture échoue alors, l'élément est « illisible ».
- **Nouvelle racine** : chaque dossier est relevé, et au besoin créé, par `walkPlaceSync` (choix 13). Verdict `link`, `elsewhere` ou `other` : refusé, sans levée possible. `unletteredMount` : admis seulement si une autorisation de ce poste désigne ce même dossier (consultation sans note, choix 4) ; sinon refusé, sans note. Juste après un « Changer quand même », chaque élément refusé pour cette cause est relevé une fois par `placeInUse` (qui le note).
- **Réglage d'essai** : `folder.ts` exporte `FOLDER_CHANGE` (étape b) : `reads` (via `placeReads`), `platform`, et des crochets appelés entre un contrôle et un usage (`beforeSource`, `beforeCopy`, `beforeRecheck`, `afterCreate`, `betweenFiles` ; section « Essais »). Ce n'est qu'un point d'injection, comme `COPY_PLACE` : le produit ne le change jamais et ne lit aucune variable d'environnement. Côté racine en usage, les essais injectent par `COPY_PLACE` (`documents/service.ts` l. 302, `50ea7ab2`) ; l'ouverture sans `O_NOFOLLOW`, par `NO_FOLLOW_OPEN.flag` ; l'intervalle entre la marche et l'ouverture, par `vi.mock` de `node:fs` (`openSync` ; choix 14, demande 5).
- **La liste** (`listFiles`) ne descend que dans un dossier jugé à sa place. Un dossier refusé, illisible (`EACCES`) ou disparu pendant la liste (`ENOENT`, autre poste) est listé comme refusé, avec ce qu'il contient selon la base, sans être lu. Un fichier qui est un lien est listé comme refusé, jamais ignoré en silence ; un élément spécial (tube, périphérique) est listé (« pas un fichier ordinaire »). **Le dossier réservé `projets-partages` reste sauté** (l. 167) : ni copié ni jugé par cette tranche ; il reste à ses titulaires (`D229-DOSSIER-RESERVE`, F2, place « partage » de D233).

### 2. Un fichier de l'ancien dossier (étape b)

Par `folderChangeGuard().withSource(chemin, placeInUse, use)` (suite commune, choix 14), un fichier à la fois, au plan (empreinte si la cible existe déjà) puis à la copie, chacun avec sa propre ouverture (choix 12), dans l'ordre du choix 15 :

1. dossiers du chemin jugés par `placeInUse` ;
2. ouverture sans suivre de lien (`ELOOP` → `link`) ; échec d'ouverture → « illisible » ;
3. relevé du descripteur (`held`) : fichier ordinaire, **un seul nom** ;
4. **premier verdict**, avant tout octet lu ou écrit : marche refaite, `chosenNodeVerdict(held, lstat du chemin)` = `same`, marche refaite ;
5. `use(fd, verify)` : au plan, `sha256Fd(fd)` ; à la copie, `copyFileAtomic(chemin, cible, { failure: copyFailure, sourceFd: fd, beforePublish })` ;
6. `beforePublish({ size, sha256, temp })`, écrit dans `folder.ts` : `verify()` (contrôles d'après de la suite : taille, date et nombre de noms du descripteur inchangés, marche refaite, `chosenNodeVerdict`, marche refaite), puis marche de la cible refaite (`walkPlaceSync` sans création) ; faux → temporaire retiré, rien publié, élément listé (« a changé » ou cause de la marche) ;
7. publication (`publishWithoutReplace`, dans `copyFileAtomic`) ;
8. fermeture du descripteur, par la suite.

### 3. Un fichier du nouveau dossier (étape b)

1. **Dossiers**, seulement pendant la phase de copie, **après** le verdict des conflits (rien n'est créé avant, comme aujourd'hui, l. 248-258) : `walkPlaceSync` avec création (un niveau à la fois, sans `recursive`, puis tous les niveaux relevés de nouveau) → crochet `afterCreate` → `walkPlaceSync` sans création juste avant la copie. Le `mkdir` récursif de `folder.ts` (l. 258) est retiré.
2. **Fichier déjà là** (plan) : relevé par `lstat` en `bigint`, jamais par `existsSync`. Lien (même mort), élément spécial ou second nom : refusé, jamais compté « déjà présent ». Fichier ordinaire : lu par la suite commune (marche de la nouvelle racine) et `sha256Fd`. Même contenu : « déjà présent à l'identique ». Contenu différent : conflit (choix 7).
3. **Copie** : côté cible, `copyFileAtomic` garde son ordre (l'essai de `D233-RECEPTION-SIGNAL`, `tests/integration/d233-reception-signal.test.ts` l. 528-538, l'espionne) : `mkdirSync(dirname(cible), { recursive: true })` (l. 136, sans effet sur un dossier déjà contrôlé ; il suit un dossier échangé juste avant, limite écrite) → `existsSync(cible)` (l. 140) → temporaire `'wx'` (l. 145) → lecture **du descripteur reçu**, à des positions explicites depuis 0, sans le fermer → `beforePublish` → `publishWithoutReplace` (l. 168 : lien physique, qui ne suit pas un lien posé à la place de la cible ; `EEXIST` → élément refusé « a changé » ; sans liens physiques, contrôle puis renommage, limite existante).
4. **Après la publication** : la cible est relue par la suite commune (marche de la nouvelle racine) : un seul nom, même empreinte que la copie (le contrôle d'aujourd'hui, l. 260, fait sur un descripteur). Si le second nom est le temporaire de cet appel (même numéro de nœud que la cible, nom reçu par `beforePublish`), resté parce que son retrait a échoué (`util/files.ts` l. 317), son retrait est retenté et la copie est bonne (hypothèse Windows, troisième recette). Tout autre écart : la copie publiée est retirée après la marche refaite ; élément refusé, « vérifiez ce dossier » (limite écrite).
5. **Présence** (fichiers manquants, l. 268-278, et critère du choix 2) : un fichier n'est présent que si ses dossiers sont à leur place (`walkPlaceSync` sans création) et que `lstat` voit un fichier ordinaire à un seul nom. Pour le critère du choix 2, une version doit en plus avoir l'empreinte de la base, lue par la suite commune ; la copie de travail, sans empreinte en base, compte présente à ce seul relevé (précision d'ORCH, à confirmer).

### 4. `sha256Fd`, `sourceFd` et `beforePublish` (étape a ; passage sur `TECH.ecriture-atomique`)

- `sha256Fd(fd)` dans `util/hash.ts` : empreinte en flux d'un descripteur numérique, lu par `read` asynchrone de `node:fs` à des positions explicites depuis 0, sans le fermer. `sha256File` devient « ouvrir, `sha256Fd`, fermer » : une seule boucle d'empreinte, comportement inchangé pour ses appelants (`recordings/service.ts`, `sync/service.ts`, `util/export-target.ts`, `util/files.ts`), non modifiés. (`point-admin/archive.ts` a sa propre fonction synchrone, l. 134-138 : hors de ce passage.)
- `copyFileAtomic` gagne `sourceFd?: number` : `source` n'est pas ouvert ; le descripteur est lu depuis 0 et jamais fermé par `copyFileAtomic`. Et `beforePublish?: (copy: { size; sha256; temp }) => Promise<boolean>` : appelé après `output.sync()` et la fermeture du temporaire, avant `publishWithoutReplace` ; faux → temporaire retiré, résultat `null` (rien publié) ; une exception y est une erreur comme une autre (arrêt, choix 6). Sans ces options, rien ne change : une seule boucle de copie, ordre `mkdirSync` (l. 136) → `existsSync` (l. 140) → ouverture → temporaire `'wx'` (l. 145) → `publishWithoutReplace` (l. 168) gardé. Ses cinq autres appels (`recordings/service.ts` l. 1149, `sync/contents.ts` l. 1205, `sync/recovery.ts` l. 827, `util/export-target.ts` l. 164 et l. 168) ne sont pas modifiés.
- Précédent : `readBoundedFd`, extraite de `readBoundedFile` en D-232 (lire ce qui a été contrôlé, sans rouvrir le chemin).

### 5. Ce qui arrive à un document dont le dossier ou le fichier est refusé

Pour tous : rien n'est lu ni écrit à travers l'élément ; il est listé à l'écran avec quoi faire ; l'ancien dossier n'est jamais vidé ; les autres fichiers sont copiés et vérifiés.

| Élément refusé | Côté | Ce qui est dit (proposition ; `X` : libellé sans identifiant, tiré de `mountLabelOf`, par exemple « Dossier du document « Titre » », suivi au besoin de « , une version » ou « , la copie de travail ») | Quoi faire |
|---|---|---|---|
| Dossier ou fichier remplacé par un lien | ancien | « X est un lien : Project OS ne le suit pas et ne l'a pas copié. » | remettre à sa place le dossier ou le fichier d'origine, puis recommencer |
| Dossier qui mène ailleurs (`elsewhere`) | ancien ou nouveau | « X ne mène pas à l'endroit attendu : Project OS ne l'a pas lu (côté nouveau : n'y a rien écrit). » | même conduite |
| Disque monté sans lettre, non autorisé | ancien | « X est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et ne l'a pas copié. » + `MOUNT_ADVICE` + « , puis recommencez le changement. » | autoriser dans la rubrique (dossier en usage), ou remettre un dossier ordinaire ; puis recommencer |
| Disque monté sans lettre, non autorisé | nouveau | « Dans le nouveau dossier, X est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et n'y a rien écrit. Retirez ce point de montage et remettez à sa place un dossier ordinaire, puis recommencez le changement. Vous pouvez aussi changer quand même, puis autoriser ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier) : pour y recopier ensuite ses documents, revenez à l'ancien dossier puis à celui-ci. » | choix 4 |
| Autre chose qu'un dossier là où un dossier est attendu (`other`) | nouveau | « Dans le nouveau dossier, X n'est pas un dossier : Project OS n'y a rien écrit. » | retirer cet élément, puis recommencer |
| Fichier à plus d'un nom | ancien ou nouveau | « X a un autre nom ailleurs sur le disque (lien physique) : Project OS ne l'a pas copié. » | retirer l'autre nom, puis recommencer |
| Lien, fichier spécial ou second nom à la place d'un fichier déjà présent | nouveau | « Dans le nouveau dossier, X est un lien (ou n'est pas un fichier ordinaire) : Project OS ne l'a ni lu ni remplacé. » | retirer cet élément, puis recommencer |
| Dossier illisible ou disparu pendant la liste | ancien | « X n'a pas pu être lu (droits du dossier partagé, ou dossier retiré par un autre poste). » | rétablir l'accès, puis recommencer |
| Fichier qui ne s'ouvre pas, ou qui change pendant la copie | ancien | « X n'a pas pu être lu jusqu'au bout (ouvert dans un éditeur ?). » | fermer le document, puis recommencer |

Le texte du nouveau dossier ne reprend pas `MOUNT_ADVICE` mot pour mot (son « ou autorisez ce dossier » serait faux avant le changement) ; il en reprend le chemin de menu (`mount-port.ts` l. 55, `50ea7ab2`) : si 1c change ce chemin, la session le relit.

**Le réglage** (choix 2 d'ORCH ; aujourd'hui, un dossier lien est sauté et le réglage change quand même) :

- **Aucun élément refusé** : comme aujourd'hui.
- **Éléments refusés dont chaque fichier enregistré** (selon la base : `requiredFiles(db)` filtré comme à la l. 269, et `document_details.working_path`, sous le chemin refusé) **est déjà présent, au même contenu, à sa place dans la nouvelle racine** (section 3, point 5) : le changement se fait, la liste est rendue avec le résultat.
- **Au moins un fichier enregistré sous un élément refusé, absent de la nouvelle racine ou d'un autre contenu** : les autres fichiers sont copiés ; le réglage n'est **pas** changé ; le refus `CONFLICT` porte la liste (`details`) et le compte des fichiers copiés. Deux sorties :
  - corriger, puis recommencer : les fichiers déjà copiés sont « déjà présents à l'identique » ;
  - **« Changer quand même »** (`acceptRefused: true`, case à cocher, pas de raison) : le changement se fait ; les documents en cause sont introuvables depuis ce poste jusqu'à leur remise en place ; leur ancienne copie reste dans l'ancien dossier ; un disque monté sans lettre du nouveau dossier est noté pour la rubrique (choix 4) ; la trace le dit (nombres seulement).
- **Retour des documents dans l'espace** (`folderPath: null`) : strict, comme aujourd'hui (l. 272-278), selon le même critère de présence : une version enregistrée absente de l'espace (ou d'un autre contenu) empêche le retour, et `acceptRefused` n'y change rien. Ainsi, après espace → B avec « Changer quand même », le retour dans l'espace réussit sans confirmation : les fichiers sont restés dans `files/documents` de l'espace. Une copie de travail refusée seule laisse le choix « Changer quand même ».
- **Jamais un échec silencieux** : tout élément sauté est dans `refused` (au plus 50 décrits) et compté dans `refusedCount`.
- **Ce qui arrêtait tout** : une copie qui ne correspond pas à l'original (l. 260-263) n'arrête plus le changement ; elle n'est pas publiée (ou est retirée) et listée (« a changé »). Une écriture impossible arrête toujours (choix 6).

**Après un « Changer quand même »** : un nouveau changement vers le dossier déjà en usage ne copie rien (`same`, `folder.ts` l. 217 et 221). **Pour retrouver les documents** : changer de nouveau vers l'ancien dossier, où leurs fichiers sont restés ; remettre le nouveau dossier en ordre, ou y autoriser le disque monté (choix 4) ; puis recommencer le changement vers le nouveau dossier, qui copie les fichiers manquants. Écrit à l'écran (section 8) et au guide (points 1 et 3).

### 6. Ce que le service rend à `changeFolder` (étape b ; un seul passage sur `documents/service.ts`)

- **Une méthode publique nouvelle de `DocumentService`** : `folderChangeGuard(): FolderChangeGuard`, à côté de `mountCandidate` (l. 2334, `50ea7ab2`). Elle rend :
  - `placeInUse(relativePath)` : `refusalOf(relativePath)` réduit à `{ cause, path, label }`, sans volume ni numéro. Elle juge la racine **en usage au moment de l'appel** (`this.abs`, l. 922-923, `50ea7ab2`, par `documentsFolderOf`) : l'ancienne pendant le plan et la copie, la nouvelle juste après `attachDocumentsFolder` ;
  - `withSource(chemin, marche, use)` : `withChosenSource` avec les réglages du choix 14, appelée sans modification.
- Le type `FolderChangeGuard` est déclaré dans `folder.ts` (importation de type dans `service.ts`, ligne qui importe déjà `./folder`).
- `refusalOf`, `withChosenSource` et `chosenNodeVerdict` ne sont pas modifiées par cette tranche.
- La consultation sans note (choix 4) est appelée directement par `folder.ts` dans `mount-port.ts` (module `workspace`), avec `mountLabelOf` : `folder.ts` a la base (`input.db`).
- `ChangeFolderInput` (`folder.ts` l. 190-197) gagne le champ `guard`. Seul appelant : le gestionnaire `documents.setFolder` (résultat vérifié : `grep -rln changeFolder src tests` ne trouve que `folder.ts`, `index.ts` et un commentaire de `tests/integration/f2-dossier-reserve.test.ts`), qui passe `d().folderChangeGuard()`.

### 7. Contrat (proposition ; figé et relu à la fin de l'étape a ; journal `docs/CONTRACTS.md` par ORCH)

- `documents.setFolder` : `z.strictObject({ folderPath, acceptRefused: z.boolean().optional() })`.
- `DocumentsFolderChange` gagne `refused?: DocumentsFolderRefusal[]` et `refusedCount?: number`, absents sans refus.
- `DocumentsFolderRefusal` : `{ side: 'old' | 'new'; label: string; cause: 'link' | 'elsewhere' | 'unletteredMount' | 'otherName' | 'notRegular' | 'changed' | 'unreadable'; advice: string; holdsRecorded: boolean }` (`notRegular` couvre aussi `other`). `label` et `advice` sont écrits pour une personne, sans identifiant ni chemin sous la racine.
- Refus bloquant : `PosError('CONFLICT', message, { refused, refusedCount, copied, alreadyThere })`. Le droit de `documents.setFolder` ne change pas.

### 8. Écran (`FolderSettings.tsx`, étape a)

- Un refus qui porte `details.refused` : la liste des éléments (libellé, côté, quoi faire), le nombre de fichiers déjà copiés, et « Le dossier des documents n'a pas été changé : les documents restent lus depuis l'ancien dossier, qui n'a pas été vidé. ».
- Si au moins un élément a `holdsRecorded` : une case « Je comprends que ces documents seront introuvables depuis ce poste jusqu'à ce que leurs fichiers soient remis en place. » et un bouton « Changer quand même », inactif tant que la case n'est pas cochée ; il rappelle `documents.setFolder` avec le même dossier et `acceptRefused: true`. Sous la case : « Pour les retrouver ensuite, revenez à l'ancien dossier : leurs fichiers y sont restés. »
- Après un changement qui a laissé des éléments refusés : le bloc `done` garde son texte (l. 107-108, attendu par l'e2e existant), suivi de la liste. Les textes viennent du serveur (`advice`).

### 9. Trace

- `documents.folder.changed` (`documents/index.ts` l. 319-327) gagne `refused` (nombre) et `accepted` (vrai seulement après « Changer quand même »). Elle dit **qui et quand** (portés par la trace elle-même) et le nombre d'éléments refusés. **Pas le dossier** : le chemin est propre au poste et la trace peut être partagée (règle existante, l. 318). Jamais un titre ni un identifiant ; le `summary` est inchangé.

### 10. Branchement de la règle à deux signes de D233

- Racine en usage : `refusalOf` (réécrite par 1c sur `walkPlaceSync`), par `folderChangeGuard`. Nouvelle racine : `walkPlaceSync` → `readPlaceSync` → `placeVerdict`. Cette tranche ne recopie ni la table de `placeVerdict`, ni le relevé du volume, ni la marche, ni la création, ni la suite de lecture.
- Si une revue change une signature avant le départ de l'étape b, l'étape b part de la forme intégrée ; après son départ, elle s'adapte en fusionnant `integ-g48` avant son moment C.
- 17 (d) ne s'applique pas ici : aucun fichier n'est choisi par la personne ; elle choisit seulement le dossier, jamais contrôlé (choix 1).

## Base et ordre de passage

**Résultat vérifié par lecture** (2026-11-16) :

- `D233-RECEPTION-SIGNAL` : **intégrée localement** dans `integ-g48` en `944221f7` ; vérification complète au moment C de D-234. `git diff --name-only ee7c81c4 944221f7` ne touche aucun fichier de cette tranche ; `sync/contents.ts` appelle `copyFileAtomic` (l. 1205) sans les options nouvelles.
- `claude/d233-disque-sans-lettre` : 1b-α en `50ea7ab2`, 1b-β en `99f011aa`, sur `ee7c81c4` ; **aucun fichier de l'étape a**. 1c (avenant D-234) : `catalog.ts`, `api/core.ts`, `core/handlers.ts`, `backend-app.ts`, `mount-permits.ts`, `mount-port.ts`, `projectfile/shared.ts`, `util/place.ts` (`walkPlaceSync`), `documents/service.ts` (`folderLinkRefusal`, `templateLinkRefusal`, `refusalOf`), `features/mounts/**`, `tests/helpers/d233-disque-virtuel.ts`, essais : aucun fichier de l'étape a.
- `D234-IMPORT-DOCUMENT-SANS-LIEN` : `documents/service.ts`, `documents/index.ts`, un essai : aucun fichier de l'étape a.
- **Branches non intégrées (P-8)**, refs locales et distantes, sans `git fetch` (lecture seule ; journal `r4-branches.txt` du dossier de travail) : `git for-each-ref refs/heads refs/remotes`, refs non ancêtres de `944221f7`, base commune de chacune, `git diff --name-only <base> <ref>` sur `folder.ts`, `documents/index.ts`, `documents/service.ts`, `api/documents.ts`, `FolderSettings.tsx`, `util/hash.ts`, `util/files.ts`, `util/place.ts` et le guide 08. **130 refs** :
  - 114 de l'ancienne lignée (base `a168adf8`, premier commit sans code, classée « sans travail concurrent » en D-233) : 113 touchent ces chemins (création depuis rien), aucune `folder.ts`, `FolderSettings.tsx` ni `place.ts` ; une n'en touche aucun (`origin/codex/register-windows-qualification-2026-10-13`) ;
  - 13 sur des bases propres, sans aucun fichier commun : CF, PIL, SAV, SEC, STU, UC08 (`origin/claude/chantier-*`), `sm-07`, `sm-09`, `sm-23`, `v11c-revue-ecrans`, `scr-v6b-verification`, `d3-ancien-d66-abandonne`, `origin/codex/register-one-windows-ci` ;
  - `origin/claude/chantier-sd-documents` (base `8df60d85` : `documents/index.ts`, `documents/service.ts`, `api/documents.ts` ; voir « Partage accepté ») ; `claude/d233-disque-sans-lettre` (base `ee7c81c4` : `service.ts`, `place.ts`, attendus) ; `origin/claude/recette-windows` (aucune base commune ; journaux de recettes d'octobre).
- `folder.ts` porte aussi la ligne du passage étroit de SM-34 (registre l. 1055) : `SM-34-STUDIO-RELEASE` est « clos » (D-212) ; aucun titulaire actif ne l'y attend.

### Ordre de départ (même texte dans les trois fiches)

1. Versement du moment A de D-234 (un commit sur `integ-g48`).
2. En parallèle : session 1c de D233 (depuis `99f011aa`, branche `claude/d233-disque-sans-lettre`) ; D234-CHANGEMENT-DOSSIER étape a (depuis le commit du versement) ; D234-IMPORT-DOCUMENT-SANS-LIEN (depuis le commit du versement).
3. Moments C, ordre libre : étape 1 de D233 (1b-α, 1b-β et 1c ensemble) ; D234-IMPORT. La seconde intégrée fusionne `integ-g48` avant son moment C.
4. D234-CHANGEMENT-DOSSIER étape b, après les deux (O-2) ; en parallèle, étape 2 de D233 (réception), sans fichier commun.
5. Moment C commun de l'étape a et de l'étape b de CHANGEMENT (un seul moment C) ; moment C de l'étape 2 de D233.
6. Troisième recette Windows (point 10 (a), une seule exécution), après l'intégration de tout ce qui précède.

**Fichiers par rang** : étape a (rang 2) : `util/hash.ts`, `util/files.ts`, `api/documents.ts`, `FolderSettings.tsx`, essais `d234-flux-descripteur`, `d234-dossier-refuses` et cas par l'API publique de `d234-changement-dossier`, aucun fichier commun avec les autres départs (résultat vérifié). Étape b (rang 4) : `folder.ts`, `documents/index.ts` (gestionnaire `documents.setFolder`), `documents/service.ts` (`folderChangeGuard` seulement), guide 08, essais restants et e2e ; aucun fichier commun avec l'étape 2 de D233 (`sync/**`).

**Pourquoi l'étape b attend** : elle appelle `walkPlaceSync`, `refusalOf` réécrite, la consultation sans note (1c) et `withChosenSource` avec ses réglages (D234-IMPORT), figés aux commits relus. Écrire une marche ou une suite dans `folder.ts` en attendant ferait une seconde implémentation (CH-12).

**Échéance en vigueur** : tout finir pour le samedi 2026-11-21. Risque : le chemin critique est 1c (avec les quatre demandes P-9), l'intégration de l'étape 1 de D233 et de D234-IMPORT (avec les réglages P-9 de `withChosenSource`), l'étape b, son moment C, puis la troisième recette ; un retard de l'un repousse l'étape b. Rien n'est promis pour samedi (point ouvert à ORCH 9).

## Fichiers attribués

Liste fermée. Rien d'autre n'est modifié.

### Étape a — branche `claude/d234-changement-dossier`, base `integ-g48` au commit du versement (code de `944221f7`)

- `src/backend/util/hash.ts` (seulement `sha256Fd`, nouvelle, et `sha256File` réécrite sur elle, l. 14-27 ; passage sur `TECH.ecriture-atomique`)
- `src/backend/util/files.ts` (seulement les options `sourceFd` et `beforePublish` de `copyFileAtomic`, l. 127-175, et son commentaire l. 118-126 ; ordre interne gardé, section 4 ; passage sur `TECH.ecriture-atomique`)
- `src/core/contracts/api/documents.ts` (seulement `acceptRefused` dans les paramètres de `documents.setFolder`, l. 1023 ; `refused` et `refusedCount` dans `DocumentsFolderChange`, l. 523-530 ; le type `DocumentsFolderRefusal`)
- `src/renderer/features/documents/FolderSettings.tsx` (seulement la liste des refus, la case et « Changer quand même » ; le texte du bloc `done`, l. 105-110, inchangé)
- `tests/unit/d234-flux-descripteur.test.ts` (nouveau)
- `tests/unit-web/d234-dossier-refuses.test.ts` (nouveau)
- `tests/integration/d234-changement-dossier.test.ts` (nouveau ; à l'étape a, seulement les cas qui passent par l'API publique ; aucun cas qui importe `FOLDER_CHANGE`)

`folder.ts` n'est pas touché à l'étape a.

### Étape b — même branche, après la fusion d'`integ-g48` qui contient l'étape 1 de D233 et D234-IMPORT

- `src/backend/modules/documents/folder.ts` (seulement `changeFolder`, `listFiles`, `ChangeFolderInput` (champ `guard`), le type `FolderChangeGuard`, le retrait de `hashFile`, le réglage d'essai exporté `FOLDER_CHANGE` et les textes des refus ; aucune boucle de marche, de création ni de lecture contrôlée ; `probeFolder`, `probeFolderSync`, `assertFolderWritable`, `folderState`, `checkFolderAtOpen`, `whereMissing`, `documentsRoot`, `resolveDocumentPath` inchangés)
- `src/backend/modules/documents/index.ts` (seulement le gestionnaire `documents.setFolder`, l. 306-329 : `guard`, `acceptRefused` et la trace ; aucune importation ajoutée)
- `src/backend/modules/documents/service.ts` (seulement la méthode publique nouvelle `folderChangeGuard`, à côté de `mountCandidate`, et l'importation de type de `FolderChangeGuard` dans la ligne qui importe déjà `./folder`)
- `docs/guide/08-documents-modeles.md` (seulement les points 1 et 3 de la section « Ranger les documents dans un dossier partagé de l'entreprise », l. 338-343 : éléments refusés, « Changer quand même », comment retrouver les documents, disque monté du nouveau dossier, retour dans l'espace)
- `tests/unit/d234-changement-dossier-windows.test.ts` (nouveau)
- `tests/e2e/d234-changement-dossier.spec.ts` (nouveau)
- `tests/integration/d234-changement-dossier.test.ts` (suite : cas qui passent par `FOLDER_CHANGE`, `COPY_PLACE` ou `NO_FOLLOW_OPEN`)

**Appelés sans modification** : `src/backend/util/place.ts`, `src/backend/workspace/mount-port.ts`, `src/backend/util/bounded-file.ts`, `publishWithoutReplace` et `TEMP_SUFFIX` de `src/backend/util/files.ts`, `requiredFiles` de `src/backend/workspace/integrity.ts`, et dans `documents/service.ts` : `refusalOf`, `withChosenSource`, `chosenNodeVerdict`, `COPY_PLACE`.

### Responsable de chaque fonction touchée (CTRL-5)

| Fonction | Responsable | Ce que fait cette tranche |
|---|---|---|
| Changement du dossier des documents (`changeFolder`, `listFiles`, `documents.setFolder`, écran de P4B) | `D234-CHANGEMENT-DOSSIER` (ligne `UC02.changement-dossier-sans-lien`, nouvelle) ; P4B est clos | la durcit |
| Copie atomique en flux, empreinte (`copyFileAtomic`, `sha256File`) | `TECH.ecriture-atomique` (COORD) | passage annoncé : `sourceFd`, `beforePublish`, `sha256Fd` |
| Règle de place (`readPlaceSync`, `placeVerdict`, `walkPlaceSync`) | `TECH.regle-place` (COORD ; `place.ts` tenu par D233 pendant ses étapes 1 et 2, qui écrit `walkPlaceSync` en 1c) | appelle |
| Lecture d'une source sous une racine (`withChosenSource`) | `TECH.lecture-source-choisie` (ligne créée par `D234-IMPORT-DOCUMENT-SANS-LIEN`) | appelle, par `folderChangeGuard` ; réglages demandés par P-9 |
| Autorisation d'un disque monté (`refusalOf`, `mountCandidate`, `mountPermitted`, magasin) | `UC42.disque-sans-lettre` (D233) | appelle, par `folderChangeGuard` et la consultation sans note |
| Relevé final d'un nœud (`chosenNodeVerdict`) | `D231-MODELES-SANS-LIEN` (close), puis ORCH | appelle, dans la suite commune |

## Partage accepté et passages (P-6)

- **Zone SD en pause** (`claude/chantier-sd-documents`, tête `36705141`, base commune `8df60d85`). Revue du moment A (résultat vérifié, `git diff --name-only 8df60d85 origin/claude/chantier-sd-documents`) : parmi les fichiers de cette tranche, la branche ne touche que `documents/index.ts` (commit `cb6a028d` « PAUSE (non livré) — sd-FUITE-PC » : `syncWithOne(…, { conserve: true })` dans les deux chemins `.one` du gestionnaire `documents.importVersion` ; déclaration `replication`), `api/documents.ts` (types `WorkingCopyAuthor`, `DocumentEditOpening`, `DocumentOpenReason`, champs de `DocumentSummary`, résultat de `documents.pathToOpen`) et `documents/service.ts` (types en tête, champs de la classe, méthodes de `sd-FUITE-PC`, `prepareReleve`). Ni `documents.setFolder`, ni `DocumentsFolderChange`, ni `mountCandidate` et ses voisines, ni `folder.ts`, ni `FolderSettings.tsx`. Partage accepté, comme pour D-231 et D-233. `FolderSettings.tsx` (étape a) est dans la zone SD (`src/renderer/features/documents/**`, registre l. 88) : annoncé dès l'étape a.
- **`D234-IMPORT-DOCUMENT-SANS-LIEN`** : frontière ci-dessus ; deux fichiers partagés, fonctions disjointes, l'une après l'autre (étape b après son intégration) ; demandes P-9 (choix 14), annonce 3.
- **`D233-DISQUE-SANS-LETTRE`** : appels sans modification ; méthode `folderChangeGuard` à côté de `mountCandidate` ; demandes P-9 acceptées (choix 16, avenant choix A12) ; rappel : 1c réécrit `refusalOf` sur `walkPlaceSync` dans `documents/service.ts` (décision O-1 ; annoncé par l'avenant et par le bloc de la ligne `documents/service.ts`).
- **UC08** (« actif », session sans activité depuis le 2026-10-25, D-152) : trois files de sa zone partagée ou de ses tranches : `docs/guide/**` (registre l. 1054), `documents/{index,managed}.ts` (l. 1056 : `uc08-FIP-a` y prend son tour) et `documents/service.ts` (l. 1051 : `uc08-REGEN-P` en file, `uc08-FF` si S4 est rouge). Cette tranche passe avant les tranches en pause d'UC08 de ces files (précédent D-152), qui se replacent après elle. Elle ne touche ni `catalog.ts`, ni `access/**`, ni `core/**`.
- **COORD** (`docs/coordination/LIVRAISONS.md`) : `util/hash.ts` et `util/files.ts` : passage sur `TECH.ecriture-atomique` (l. 545) ; `util/files.ts` porte aussi `TECH.retrait-lecture-seule` (l. 546), `UC30.ecran-reunion` (l. 584), `TECH.fichiers-prives` (l. 653 : `writePrivateFileDurable`, `READ_NONBLOCK`) et `makeWritable` de `D229-COPIES-SANS-LIEN` (l. 338) : **aucune de ces fonctions n'est touchée** ; `api/documents.ts` (journal `docs/CONTRACTS.md` par ORCH) ; les points 1 et 3 du guide 08.
- **Signes « UC partagé »** du contrôle automatique (conclusions écrites, P-4) : UC-25 et UC-27 (avec L et SD) : fonction touchée (réglage de P4B) et non-régression, comme dans le précédent T10 ; aucune fonction de L ni de SD n'est reprise ; L, « actif » au registre (l. 69), n'a pas été visé par les annonces de D-231 et D-233 pour `documents/**` : même lecture ici, à confirmer par ORCH. UC-02 (avec SAV) : aucun fichier de SAV touché ; `tests/integration/backup-dossier-documents.test.ts` rejoué. UC-42 : ligne de fonction propre (`UC02.changement-dossier-sans-lien`).
- **`FolderSettings.tsx`** figure aussi dans `UC25.onenote-actions-pdf` (CORR-V11C-DOCS, intégrée : alerte du dossier à la restauration) : non touchée ; `tests/unit-web/restauration-alerte-dossier.test.ts` rejoué.
- **CF** : non concerné (aucun fichier de `sync/**`). **K**, **AP**, **SEC**, **IDENTITE**, **PIL** : non concernés.

### Textes des annonces P-6 (à recopier tels quels, à la fin de chaque journal, au versement)

**1. `docs/conception/propositions-2026-10-17/sync-documents.md` (SD)**

> 2026-11-16 — **Annonce d’ORCH (P-6) : passage accordé à D234-CHANGEMENT-DOSSIER** (D-234 ; décision du propriétaire du 2026-11-16, section D-226, point 12, option (a) : « 12 il faut lancer la correction des maintenant »). Partage accepté avec la branche en pause `claude/chantier-sd-documents` (revue du moment A sur `integ-g48` `944221f7`, base commune `8df60d85` : parmi les fichiers de ce passage, elle ne touche que le gestionnaire `documents.importVersion` de `documents/index.ts` (commit `cb6a028d`, `sd-FUITE-PC`), des types de `src/core/contracts/api/documents.ts` et des blocs de `documents/service.ts` qui ne portent ni sur `mountCandidate` ni sur ses voisines ; aucun de ses blocs ne porte sur `documents.setFolder`, `DocumentsFolderChange`, `folder.ts` ni `FolderSettings.tsx`). Les fonctions restent à leurs titulaires ; uniquement :
> - **étape a** (lancée après ce versement) : `src/renderer/features/documents/FolderSettings.tsx`, seulement la liste des éléments refusés, la case et le bouton « Changer quand même » ; le texte du bloc « Réglage enregistré » (l. 105-110) et l’alerte de restauration de CORR-V11C-DOCS sont inchangés ;
> - **étape b** (après l’intégration de l’étape 1 de `D233-DISQUE-SANS-LETTRE` et de `D234-IMPORT-DOCUMENT-SANS-LIEN`) : `src/backend/modules/documents/folder.ts` (seulement `changeFolder`, `listFiles`, `ChangeFolderInput`, le type `FolderChangeGuard`, le retrait de `hashFile`, le réglage d’essai exporté `FOLDER_CHANGE` et les textes des refus) ; `src/backend/modules/documents/index.ts` (seulement le gestionnaire `documents.setFolder`, l. 306-329) ; `src/backend/modules/documents/service.ts` (seulement la méthode publique nouvelle `folderChangeGuard`, à côté de `mountCandidate`, qui appelle sans les modifier `refusalOf` et `withChosenSource`, et une importation de type dans la ligne qui importe déjà `./folder`) ;
> - **rappel** : la session 1c de `D233-DISQUE-SANS-LETTRE` réécrit `refusalOf` sur `walkPlaceSync` (`src/backend/util/place.ts`), sans changer son comportement (avenant D-234 de sa fiche) ;
> - **ordre** : `documents/service.ts` : … → `D231-MODELES-SANS-LIEN` (close, D-232) → `D233-DISQUE-SANS-LETTRE` étape 1 (1b-α, 1b-β, 1c ; 1c : `folderLinkRefusal`, `templateLinkRefusal` et `refusalOf`, réécrite sur `walkPlaceSync`) et `D234-IMPORT-DOCUMENT-SANS-LIEN`, en parallèle, ordre d’intégration libre, fonctions disjointes → `D234-CHANGEMENT-DOSSIER` étape b (méthode `folderChangeGuard` seulement), après les deux → `sd-FUITE-PC` (en pause) → SD ; `uc08-FF` (si S4 est rouge) et `uc08-REGEN-P` à leur tour ; `documents/index.ts` : `D234-IMPORT-DOCUMENT-SANS-LIEN` → `D234-CHANGEMENT-DOSSIER` étape b → `sd-FUITE-PC` (en pause) → les autres suites de SD et `uc08-FIP-a` à leur rang ; `folder.ts` et `FolderSettings.tsx` : cette tranche seule (SM-34, close, D-212, est déjà passée sur `folder.ts`).
>
> « Uniquement » ce que `docs/chantiers/D234-CHANGEMENT-DOSSIER.md` écrit dans « Fichiers attribués ». Aucune session ne tourne pour ce titulaire.

**2. `docs/chantiers/D233-DISQUE-SANS-LETTRE.md` (journal ; titulaire de `place.ts`, `mount-port.ts`, `mount-permits.ts` et `refusalOf`)**

> 2026-11-16 — **Annonce d’ORCH (P-6) et demandes (P-9) de D234-CHANGEMENT-DOSSIER** (D-234 ; point 12, option (a)). L’étape b de cette tranche, après l’intégration de l’étape 1 (1b-α, 1b-β et 1c) et de `D234-IMPORT-DOCUMENT-SANS-LIEN`, **appelle sans les modifier** `walkPlaceSync`, `readPlaceSync`, `placeReads`, `PlaceReads` et `PlaceLevel` (`src/backend/util/place.ts`), `mountPermitted` (avec `{ note: false }`), `mountLabelOf` et `MOUNT_ADVICE` (`src/backend/workspace/mount-port.ts` ; jamais `MOUNT_WHO`), et, par une méthode publique nouvelle `folderChangeGuard` ajoutée à côté de `mountCandidate` dans `src/backend/modules/documents/service.ts`, la marche privée `refusalOf`. Demandes, acceptées par l’avenant D-234 de cette fiche (section 5 bis, choix A12 ; décision O-1 d’ORCH) : (1) signatures figées au commit relu de 1c ; (2) `walkPlaceSync` écrite par 1c dans `place.ts`, `refusalOf` réécrite sur elle sans changer son comportement ; `walkPlaceSync` rend pour le premier niveau qui n’est pas un dossier ordinaire un verdict typé (`link`, `elsewhere`, `unletteredMount`, `other`) et laisse l’appelant décider : `refusalOf` traduit `other` par `null` comme aujourd’hui, `changeFolder` par un refus ; aucun autre appelant ne réinterprète un niveau ; (3) la consultation sans note ; (4) l’aide de disque virtuel dans `tests/helpers/d233-disque-virtuel.ts`. `D234-CHANGEMENT-DOSSIER` ne modifie jamais `place.ts`.

**3. `docs/chantiers/D234-IMPORT-DOCUMENT-SANS-LIEN.md` (journal ; annonce réciproque et demandes P-9)**

> 2026-11-16 — **Annonce d’ORCH (P-6) et demandes (P-9) de D234-CHANGEMENT-DOSSIER** (D-234 ; point 12, option (a)). Deux fichiers partagés, fonctions disjointes : `src/backend/modules/documents/index.ts` (son étape b : le gestionnaire `documents.setFolder` seulement) et `src/backend/modules/documents/service.ts` (son étape b : la méthode publique nouvelle `folderChangeGuard` et une importation de type seulement). `withChosenSource` et `chosenNodeVerdict` ne sont modifiées que par cette tranche, ou par aucune. Son étape b part après l’intégration de cette tranche et de l’étape 1 de D233 (décision O-2) et appelle `withChosenSource` pour chaque fichier de l’ancienne racine, et pour chaque fichier qu’elle relit dans la nouvelle, sans jamais réécrire la suite. Demandes (P-9), à livrer avec cette tranche, forme et noms choisis par elle, signature figée au commit relu : (1) la marche en paramètre (par défaut la méthode `chosenSourceLink`, inchangée pour l’import et les modèles) ; (2) une forme asynchrone écrite sur les mêmes étapes, jamais une seconde suite ; (3) un refus rendu comme verdict typé au lieu d’une erreur portant les textes de l’import ; (4) `verify()` remis à `use` : les contrôles d’après, appelables avant une publication, non refaits s’ils ont été faits ; (5) un crochet d’essai entre la marche et l’ouverture, jamais lu d’une variable d’environnement. Copies en flux : une par genre (choix 8 de `D234-CHANGEMENT-DOSSIER` = choix 4 de cette fiche) ; aucune des deux tranches n’appelle l’aide de copie de l’autre.

**4. `docs/coordination/LIVRAISONS.md` (COORD)**

> 2026-11-16 — **Annonces d’ORCH (P-6) à COORD** (D-234 ; décision du propriétaire du 2026-11-16, section D-226, point 12, option (a)) : **D234-CHANGEMENT-DOSSIER**, étape a, pour `src/backend/util/hash.ts` (seulement `sha256Fd`, nouvelle, et `sha256File` réécrite sur elle : une seule boucle d’empreinte) et `src/backend/util/files.ts` (seulement les options `sourceFd` (lire un descripteur reçu, jamais fermé) et `beforePublish` (contrôle après la copie dans le temporaire, avant la publication ; faux : rien publié) de `copyFileAtomic`, et son commentaire ; ordre `mkdirSync` → `existsSync` → ouverture → temporaire `'wx'` → `publishWithoutReplace` gardé ; `TECH.retrait-lecture-seule`, `UC30.ecran-reunion`, `TECH.fichiers-prives` et `makeWritable` non touchées) : passages sur `TECH.ecriture-atomique`, sans changement pour les appelants d’aujourd’hui ; description et preuve de la ligne complétées par ORCH à l’intégration ; `src/core/contracts/api/documents.ts` (seulement les paramètres et le résultat de `documents.setFolder` et le type `DocumentsFolderRefusal` ; ligne du journal `docs/CONTRACTS.md` par ORCH). Étape b : `docs/guide/08-documents-modeles.md` (seulement les points 1 et 3 de « Ranger les documents dans un dossier partagé de l’entreprise » ; rang inscrit dans la file `docs/guide/**`). « Uniquement » ce que `docs/chantiers/D234-CHANGEMENT-DOSSIER.md` écrit dans « Fichiers attribués ».

**5. `docs/conception/propositions-2026-10-17/uc08-visibilite.md` (UC08)**

> 2026-11-16 — **Annonce d’ORCH (P-6) : passages accordés à D234-CHANGEMENT-DOSSIER** (D-234 ; décision du propriétaire du 2026-11-16, section D-226, point 12, option (a)), à l’étape b, pour `docs/guide/08-documents-modeles.md` (file `docs/guide/**` : seulement les points 1 et 3 de la section « Ranger les documents dans un dossier partagé de l’entreprise », l. 338-343), pour `src/backend/modules/documents/index.ts` (file où `uc08-FIP-a` prend son tour : seulement le gestionnaire `documents.setFolder`) et pour `src/backend/modules/documents/service.ts` (file où `uc08-REGEN-P`, et `uc08-FF` si S4 est rouge, prennent leur tour : seulement la méthode publique nouvelle `folderChangeGuard` et une importation de type), « uniquement » ce que `docs/chantiers/D234-CHANGEMENT-DOSSIER.md` écrit dans « Fichiers attribués ». Elle passe avant les tranches en pause de ces files (`uc08-RO-2`, `uc08-RJ`, `uc08-FIP-b`, `uc08-T2b` sur `docs/guide/**` ; `uc08-FIP-a` sur `documents/index.ts` ; `uc08-FF` et `uc08-REGEN-P` sur `documents/service.ts`), qui se replacent après elle (précédent D-152) ; leurs rangs restent fixés à leur moment A. Le chantier en pause « grille des droits » (UC08) n’est pas touché : ni `catalog.ts`, ni `access/**`, ni `core/**`. Aucune session ne tourne pour UC08.

## Lignes du registre (à verser par ORCH ; texte exact)

Bloc 1 — section « Chantiers », nouvelle ligne juste après `D233-DISQUE-SANS-LETTRE` ; bloc 2 — section « Responsabilités », nouvelle ligne juste après `UC42.disque-sans-lettre` ; blocs 3 à 6 — ajouts **à la fin de la cellule « File »** de lignes existantes, avant le « | » final (aucune nouvelle ligne de file) : bloc 3, `documents/service.ts` (l. 1051), après le bloc de `D234-IMPORT-DOCUMENT-SANS-LIEN` ; bloc 4, `documents/{index,managed}.ts` (l. 1056), **même bloc dans les deux fiches D234** ; bloc 5, `docs/guide/**` (l. 1054) ; bloc 6, passage de SM-34 (l. 1055). Aucun bloc sur `util/place.ts` (cette tranche ne le modifie pas) ni dans la cellule « Preuve » de `TECH.ecriture-atomique` (complétée à l'intégration, point ouvert à ORCH 4). Texte exact : rendu d'ORCH, champ « registre ».

## Essais (écrits d'abord, rouges contre la base, puis verts ; journaux rouge et vert du fichier final joints)

Tous tournent sous Linux, par réglages injectables (`FOLDER_CHANGE` à l'étape b ; `COPY_PLACE`, `NO_FOLLOW_OPEN`, `PlaceReads` et `vi.mock` de `node:fs` pour `openSync`) ; le produit ne lit aucune variable d'environnement d'essai. Un fichier témoin **hors** des deux racines n'est jamais lu ni écrit ; là où l'état final ne suffit pas, les crochets observent ce qui se passe entre deux étapes (section « Mutations »). Liens réels sous Linux ; `it.skipIf` avec la raison dans le titre là où un lien ne peut pas être créé ou si le compte est root (droits).

**Témoins de non-régression** (conduite d'aujourd'hui, écrits comme tels, **verts avant et après**, jamais annoncés rouges) : 14, 15, 16, 21, 22, 25, 27.

**Rouges contre la base** : un cas n'est rouge que par son assertion. À l'étape b, la session commite d'abord `FOLDER_CHANGE` et ses points d'appel sans changer la conduite, joue les cas (journal rouge), puis change `changeFolder`.

**Étape a**

- `tests/unit/d234-flux-descripteur.test.ts` :
  - `sha256Fd` donne la même empreinte que `sha256File` (vide, petit, plusieurs Mio) ; lu depuis 0 même après une lecture ; descripteur encore ouvert après ;
  - `copyFileAtomic(…, { sourceFd })` : copie le nœud ouvert même si le chemin `source` a été remplacé après l'ouverture (empreinte rendue = celle de l'original) ; lit depuis 0 après un `sha256Fd` ; laisse le descripteur ouvert ; `maxBytes` et `CONFLICT` inchangés ;
  - `beforePublish` : appelé avec la taille, l'empreinte et le nom du temporaire, après la copie et avant la publication ; faux → cible absente, temporaire retiré, résultat `null` ; vrai → publication ; exception → erreur `INTERNAL` ;
  - le premier `mkdirSync` de `copyFileAtomic` vient avant toute ouverture, avec ou sans les options (espion, comme `d233-reception-signal`) ;
  - sans les options, rien ne change (`tests/unit/files.test.ts`, `tests/unit/files-ancetres.test.ts`, `tests/integration/d233-reception-signal.test.ts` et `tests/integration/d231-reception-place.test.ts` rejoués).
- `tests/unit-web/d234-dossier-refuses.test.ts` (écran rendu, appels simulés) : liste sans identifiant (aucun motif UUID) ; la case commande « Changer quand même », qui rappelle `documents.setFolder` avec `acceptRefused: true` ; « Pour les retrouver ensuite, revenez à l'ancien dossier » montré ; « Réglage enregistré : … » suivi de la liste ; sans `holdsRecorded`, pas de bouton.
- `tests/integration/d234-changement-dossier.test.ts`, **cas par l'API publique** (application réelle, `documents.setFolder`, liens réels, aucun import de `FOLDER_CHANGE`) : 1 à 8, 10 a, 11 à 13, 17, 24, 26 et 28, **rouges contre la base** ; témoins 14, 15, 16, 25 et 27.

**Cas** :

1. Ancien dossier : une version remplacée par un **lien de fichier** vers un fichier hors des racines. Rien n'en est lu ; listé (`link`, `old`, `holdsRecorded`) ; réglage inchangé (`CONFLICT`) ; les autres fichiers copiés et vérifiés.
2. Même cas, puis `acceptRefused: true` : le changement se fait ; `refused` et `missing` le disent ; la trace porte `refused` et `accepted`, sans chemin ni titre.
3. Ancien dossier : le **dossier d'un document** remplacé par un lien vers un dossier hors des racines : rien n'est lu au-delà, listé ; les autres copiés (aujourd'hui sauté en silence).
4. Ancien dossier : `modeles` remplacé par un lien : tous les modèles listés, rien lu.
5. Ancien dossier : **lien physique** (second nom hors des racines) : `otherName`, rien copié.
6. Nouveau dossier déjà rempli : le dossier d'un document connu est un **lien de dossier** vers un dossier témoin : rien n'est créé ni écrit à travers ; témoin vide.
7. Nouveau dossier : la cible est un **lien de fichier** (mort, puis vers un fichier témoin) : jamais « déjà présente », jamais lue, jamais remplacée ; listée.
8. Nouveau dossier : la cible a un **second nom** : refusée, jamais « déjà présente ».
9. **Remplacements entre contrôle et usage** (étape b, crochets) :
   - a. `beforeSource` (après la liste, avant l'appel de la suite) remplace le fichier par un lien vers le témoin : refusé `link`, rien du témoin publié ;
   - b. `beforeCopy` (dans `use`, après le premier verdict, avant `copyFileAtomic`) remplace le fichier par un autre contenu : l'empreinte reçue par `beforeRecheck` est celle de l'original ; rien publié ; listé « a changé » ;
   - c. crochet de la suite entre la marche et l'ouverture : un dossier de l'ancien dossier échangé contre un lien vers un dossier témoin, puis remis par `beforeCopy` : refusé au premier verdict, `beforeRecheck` jamais appelé, rien du témoin écrit nulle part (décision O-3) ;
   - d. `afterCreate` échange un niveau créé du nouveau dossier contre un lien vers un dossier témoin : vu par la marche d'avant la copie ; `beforeRecheck` jamais appelé ; témoin vide ;
   - e. `beforeCopy` échange le dossier de la cible contre un lien vers un dossier témoin (après la marche d'avant la copie) : le temporaire est écrit à travers le lien (**limite connue** : c'est la copie du nœud vérifié, jamais un fichier lu hors des racines) ; la marche de la cible dans `beforePublish` le voit : rien publié, temporaire retiré, élément signalé ;
   - f. `beforeRecheck` agrandit la source : rien publié, listé « a changé ».
10. **Fichier illisible** : a. un fichier de l'ancien dossier sans droit de lecture dès le départ (API publique ; aujourd'hui tout s'arrête) ; b. le crochet `betweenFiles` de `FOLDER_CHANGE` (`folder.ts`, entre deux fichiers ; rien dans la boucle de `copyFileAtomic`) retire le droit de lecture du fichier suivant après son plan : dans les deux cas, listé « illisible », les autres copiés, réglage selon le choix 2.
11. Élément refusé qui ne contient rien d'enregistré (un lien posé à côté des versions) : changement sans confirmation, élément listé.
12. Recommencer après correction : fichiers déjà copiés « déjà présents à l'identique », le reste copié, le réglage change.
13. Retour dans l'espace avec une version refusée **absente de l'espace** : refus `VALIDATION` comme aujourd'hui, avec la liste ; `acceptRefused` sans effet.
14. Les **racines elles-mêmes** sont des liens (ancienne et nouvelle) : changement normal (témoin).
15. L'ancien dossier n'est jamais vidé, octet pour octet (témoin).
16. Écriture impossible dans le nouveau dossier (dossier d'un document déjà présent, sans droit d'écriture ; ignoré sous root) : arrêt, réglage inchangé, copies faites gardées, message explicite (témoin, API publique).
17. Après « Changer quand même » avec un lien de dossier côté nouveau : un second changement vers le même dossier ne copie rien ; un changement vers l'ancien dossier rend les documents lisibles ; après correction, un dernier changement vers le nouveau copie les manquants.
24. **Critère du choix 2 (décision O-4)** : a. espace → B avec « Changer quand même » (`B/<id>` est un lien), puis retour dans l'espace : réussit **sans confirmation** ; b. B → A partagé, quand A contient déjà les fichiers de `B/<id>` (refusé) au même contenu : réussit sans `acceptRefused` ; c. même cas avec une version de A d'un autre contenu que la base : `CONFLICT` avec `holdsRecorded`.
25. Ancien dossier : `projets-partages` contient un fichier : ni copié, ni jugé, ni listé (témoin).
26. Nouveau dossier : `B/<id>` est un fichier ordinaire là où un dossier est attendu (`other`) : refusé, listé, le reste copié (aujourd'hui : erreur, tout s'arrête).
27. Retour dans l'espace sur un espace où `files/documents` n'a jamais existé : la racine est créée, le retour réussit (témoin).
28. Ancien dossier : le dossier d'un document sans droit de lecture (ignoré sous root) : refusé, listé avec `holdsRecorded` d'après la base, le reste copié (aujourd'hui : tout échoue).

**Cas Windows simulés sous Linux** (étape b ; `reads` et `platform: 'win32'` par `FOLDER_CHANGE`, `COPY_PLACE` côté racine en usage, `NO_FOLLOW_OPEN.flag = 0`) :

18. Ancien dossier : un dossier de document rend `unletteredMount` : refusé et noté (`workspace.mounts`) ; `workspace.allowMount` ; puis le changement le copie.
19. Nouveau dossier, `unletteredMount` (choix 4) : a. sans autorisation : refusé seul, rien écrit, le reste copié ; avant le changement, `workspace.mounts` ne le montre pas ; b. « Changer quand même » : `workspace.mounts` le montre aussitôt ; `workspace.allowMount` réussit ; c. retour à l'ancien dossier, puis au nouveau : autorisation reconnue sans note, fichiers manquants copiés dans le disque monté.
20. `elsewhere` des deux côtés : refus dur, jamais levé par une autorisation.
21. Un seul signe (autre volume, chemin lisible et juste ; ou chemin illisible sur le même volume), côté ancien par `COPY_PLACE` : copié (témoin de faux refus).
22. Casse différente du chemin réel sous `win32`, côté ancien par `COPY_PLACE` : copié (témoin, `samePlace`).
23. Ouverture sans `O_NOFOLLOW` : un lien de fichier est refusé ; un échange entre la liste et l'ouverture (`beforeSource`) est refusé.

**Cas propres à Windows** — `tests/unit/d234-changement-dossier-windows.test.ts`, ignorés hors Windows (`describe.skipIf(process.platform !== 'win32')`, raison dans le titre), joués à la troisième recette : jonction (`symlinkSync(…, 'junction')`) à la place du dossier d'un document, dans l'ancien puis dans le nouveau dossier : refusée ; lien symbolique de fichier : ignoré avec sa raison si `EPERM` ; lien physique NTFS : `otherName` ; jonction posée par `beforeSource` à la place d'un dossier déjà relevé : refusée ; jonction vers un disque sans lettre, par `tests/helpers/d233-disque-virtuel.ts` (1c) ; mesure de durée (choix 17) : nombre de fichiers et durée écrits au journal, sans seuil.

**Non-régression, sans les modifier** (commande de l'étape b) : `tests/integration/documents-dossier-partage.test.ts`, `dossier-partage-realignement.test.ts`, `documents-dossier-poste-neuf.test.ts`, `documents-dossier-accueil.test.ts`, `backup-dossier-documents.test.ts`, `f2-dossier-reserve.test.ts`, `f2-liste.test.ts`, `f2-depot.test.ts`, `f1b-gardes-usage.test.ts`, `collab-doc-sondes.test.ts`, `documents-replication-deux-postes.test.ts`, `d229-copies-sans-lien-orch.test.ts` (racine par un lien, l. 196-199), `d231-modeles-sans-lien.test.ts` (racine par un lien de dossier, l. 350-353), `d231-reception-place.test.ts`, `d233-reception-signal.test.ts`, `d233-disque-sans-lettre.test.ts`, `d234-import-document-sans-lien.test.ts` ; `tests/unit/d229-dossier-reserve.test.ts`, `f2-liste-lien-windows.test.ts`, `d233-place-regle.test.ts`, `d233-autorisations-poste.test.ts`, `files.test.ts`, `files-ancetres.test.ts` ; `tests/unit-web/restauration-alerte-dossier.test.ts` ; e2e `documents-dossier-partage.spec.ts`, `documents-dossier-poste-neuf.spec.ts`, `documents-dossier-accueil.spec.ts`. Les 40 fichiers d'essai qui appellent `documents.setFolder` et ceux des autres appelants de `copyFileAtomic` sont joués par `npm run verify` au moment C.

**e2e** — `tests/e2e/d234-changement-dossier.spec.ts` (application assemblée, Linux, lien réel ; dialogue natif simulé comme `documents-dossier-partage.spec.ts` l. 17-21) : un dossier de document de l'ancien dossier partagé est un lien ; « Changer de dossier… » : la liste s'affiche, sans identifiant ; le réglage reste l'ancien ; les autres fichiers sont dans le nouveau dossier ; cocher, puis « Changer quand même » : réglage changé, liste rappelée ; l'ancien dossier est intact.

## Mutations à tuer (chacune rend un essai rouge ; journal à joindre ; décision O-5)

La session voit chaque mutation tuée et corrige la table si un essai ne la tue pas. Les mutations de la suite commune (ouverture sans suivre de lien, nombre de noms, `chosenNodeVerdict`, relevé de taille) sont dans la table de `D234-IMPORT-DOCUMENT-SANS-LIEN`.

| N° | Mutation | Essai | Différence observée (original / mutant) |
|---|---|---|---|
| 1 | `sha256Fd` lit depuis la position courante, ou ferme le descripteur | unit | empreinte de tout le fichier / empreinte du reste, ou `EBADF` au second usage |
| 2 | `sha256File` garde sa propre boucle | revue + `grep` (une seule boucle `read` dans `hash.ts`) ; pas d'espion (appel interne au module) | une boucle / deux |
| 3 | `copyFileAtomic` ignore `sourceFd` et rouvre `source` | unit (chemin remplacé après l'ouverture) | empreinte rendue de l'original / du remplaçant |
| 4 | `sourceFd` lu depuis la position courante, ou fermé | unit (après `sha256Fd`) | taille copiée entière / 0, ou descripteur encore ouvert / `EBADF` |
| 5 | `mkdirSync` de `copyFileAtomic` déplacé après l'ouverture | unit (espion) ; `d233-reception-signal` | ordre des appels espionnés |
| 6 | `beforePublish` appelé après `publishWithoutReplace`, ou ignoré | unit (rappel qui rend faux) | cible absente / présente |
| 7 | `folder.ts` ouvre la source lui-même (`openSync`) au lieu de `withSource` | 9 a | refus `link`, rien du témoin publié / contenu du témoin copié (ou refus `changed`) |
| 8 | `folder.ts` appelle `copyFileAtomic` sans `sourceFd` | 9 b | empreinte reçue par `beforeRecheck` : de l'original / du remplaçant |
| 9 | Marche par défaut (`chosenSourceLink`) au lieu de `placeInUse` côté ancien | 18 | refusé et noté / copié sans autorisation |
| 10 | Marche du nouveau dossier retirée (`mkdir` récursif) | 6 | témoin vide / copie écrite dans le témoin |
| 11 | Marche d'avant la copie retirée | 9 d | `beforeRecheck` jamais appelé, témoin vide / appelé, temporaire dans le témoin |
| 12 | Marche de la cible retirée de `beforePublish` | 9 e | rien publié dans le témoin / copie publiée dans le témoin |
| 13 | `existsSync` gardé pour la cible | 7 | élément listé `link`, témoin jamais lu / `CONFLICT` du changement entier, ou comparaison avec le témoin |
| 14 | Élément refusé ignoré en silence | 3, 11 | `refused` contient l'élément / vide |
| 15 | `acceptRefused` ignoré : toujours changer, puis jamais changer | 1, 2 | `CONFLICT` puis changement / changement sans case, ou `CONFLICT` répété |
| 16 | `holdsRecorded` toujours faux | 1 | `CONFLICT` / réglage changé |
| 17 | `holdsRecorded` sans relevé de présence (critère O-4 retiré) | 24 a, 24 b | changement sans confirmation / `CONFLICT` |
| 18 | `acceptRefused` accepté pour le retour dans l'espace | 13 | `VALIDATION` / retour fait |
| 19 a | Nouvelle racine jugée par `placeInUse` avant le changement, ou autorisation appliquée à `elsewhere` | 19 a, 20 | `workspace.mounts` vide, refus dur / refus noté, ou `elsewhere` admis |
| 19 b | Refus du nouveau dossier non relevé par `placeInUse` après « Changer quand même » | 19 b | rubrique montre le dossier / vide |
| 19 c | Consultation sans note ignorée | 19 c | fichiers copiés au retour / dossier refusé |
| 20 | `placeInUse` tient `unletteredMount` pour à sa place | 18 | refusé et noté / copié |
| 21 | Un fichier de l'ancien dossier retiré après copie | 15 | ancien dossier intact / fichier absent |
| 22 | Chemin, titre ou identifiant dans la trace, ou identifiant dans `label` | 2, unit-web | aucun / motif trouvé |
| 23 | Option `within` passée à `copyFileAtomic` | 14 | changement fait / refus de la racine lien |
| 24 | Boucle de marche, de création ou de lecture contrôlée écrite dans `folder.ts` | revue + `git diff` (aucun `mkdirSync`, `lstatSync` de niveau ni `openNoFollowSync` dans `folder.ts`) | — |
| 25 | Saut de `projets-partages` retiré | 25 | fichier absent du nouveau dossier et de `refused` / copié ou listé |
| 26 | Verdict `other` du nouveau dossier admis | 26 | élément listé, le reste copié / erreur, tout s'arrête |
| 27 | Échec d'ouverture traité comme un arrêt du changement | 10 a, 10 b, 28 | listé « illisible », les autres copiés / `INTERNAL`, copie arrêtée |

## Commandes à exécuter et à rendre

- **Étape a** :
  - `npm test -- tests/unit/d234-flux-descripteur.test.ts tests/unit-web/d234-dossier-refuses.test.ts tests/unit/files.test.ts tests/unit/files-ancetres.test.ts tests/unit-web/restauration-alerte-dossier.test.ts tests/integration/d233-reception-signal.test.ts tests/integration/d231-reception-place.test.ts` ;
  - journal rouge des cas 1 à 8, 10 a, 11 à 13, 17, 24, 26 et 28 contre la base, et vert des témoins 14, 15, 16, 25 et 27 ;
  - `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` ;
  - mutations 1 à 6 ; livraison : contrat figé (paramètre, types, `details` du refus, textes) et signatures de `sha256Fd`, `sourceFd` et `beforePublish`.
- **Étape b** (sur `integ-g48` qui contient l'étape 1 de D233 et D234-IMPORT, fusionné) :
  - journal rouge des cas 9, 10 b, 18 à 20 et 23 contre la base fusionnée munie de `FOLDER_CHANGE` sans changement de conduite ; vert des témoins 21 et 22 ;
  - `npm test -- tests/integration/d234-changement-dossier.test.ts tests/unit/d234-changement-dossier-windows.test.ts tests/unit/d234-flux-descripteur.test.ts tests/unit-web/d234-dossier-refuses.test.ts` suivi de tous les fichiers de « Non-régression » ;
  - `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` ;
  - `node docs/guide/verifier-guide.mjs` : aucun message nouveau par rapport à la base (relevé du 2026-11-16 sur `944221f7` : code 1, 120 messages, tous « n'est plus produite par les e2e », dus aux captures absentes) ;
  - `npm run test:e2e -- tests/e2e/d234-changement-dossier.spec.ts tests/e2e/documents-dossier-partage.spec.ts tests/e2e/documents-dossier-poste-neuf.spec.ts tests/e2e/documents-dossier-accueil.spec.ts` ;
  - mutations 7 à 27, journaux rouges joints ;
  - `git diff --stat <base> -- src/backend/modules/documents/service.ts` : une méthode ajoutée et une importation de type ; `git diff <base> -- src/backend/util/place.ts` : vide ;
  - livraison : base fusionnée, signatures appelées, écart éventuel de comportement signalé.
- `npm run verify` sur l'assemblage, par ORCH, au moment C (étapes a et b ensemble).

## Hors périmètre

- `documents/service.ts`, sauf `folderChangeGuard` : `copyLink`, `atItsPlace`, `refusalOf`, `mountCandidate`, la méthode `chosenSourceLink`, `readChosenSource`, `withChosenSource`, `copyToNewFile`, `copyFdToNewFile`, `documents.importFile` (D234-IMPORT ; fonction à FORMATS).
- `util/place.ts`, `workspace/mount-port.ts`, `app/mount-permits.ts`, `app/settings.ts` (étape 1 de D233) ; la rubrique « Disques montés dans un dossier » ; qui peut autoriser (point 17 (a)) ; la réception (`sync/**`, étape 2 de D233).
- `util/files.ts` hors des options `sourceFd` et `beforePublish` : `publishWithoutReplace`, `requireConfinedPath`, `writeFileAtomic`, le côté cible de `copyFileAtomic` (l. 136, l. 140), le retrait en lecture seule.
- Les conflits de contenu (choix 7) ; les contrôles de la racine (`probeFolder`, `probeFolderSync`, `folderState`, liste des éléments inconnus, l. 226-238).
- Le dossier réservé `projets-partages` : sauté par `listFiles` (l. 167), ni copié ni jugé ; il reste à ses titulaires (`D229-DOSSIER-RESERVE`, F2, place « partage » de D233).
- L'ouverture d'un espace avec un dossier indiqué (`workspace/station-folder.ts`, P4C, P4D) : son relevé de présence, qui suit les liens, reste une limite écrite.
- `catalog.ts`, `recovery-fields.ts`, `action-labels.ts`, la grille des droits (UC08), la zone CF.

## Points ouverts au propriétaire

Textes exacts à verser dans `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` : rendu d'ORCH, champ « owner_points ».

1. **Conduite quand un élément est refusé** (choix 2 d'ORCH, à confirmer) : les autres fichiers sont copiés ; l'élément refusé est listé avec quoi faire ; l'ancien dossier n'est jamais vidé. Le réglage ne change pas si un élément refusé contient un document enregistré qui ne se trouve pas déjà, au même contenu, dans le nouveau dossier, sauf si vous choisissez « Changer quand même » (case à cocher, pas de raison ; trace : qui et quand, avec le nombre d'éléments refusés ; pas le dossier, car le chemin est propre au poste et la trace peut être partagée). Le retour dans l'espace reste refusé s'il manque une version enregistrée dans l'espace. Autres choix : (b) changer sans demander, en listant ; (c) ne jamais changer tant qu'un élément est refusé. Recommandation : la conduite décrite (rien n'est perdu en silence ; une erreur sur un document ne bloque ni le reste ni le logiciel, votre réponse au point 14).
2. **Disque monté sans lettre dans le nouveau dossier** (choix 4 d'ORCH, conforme à 14 (c), à confirmer) : avant le changement, ce dossier ne peut pas encore être autorisé ; il est refusé seul, le reste est copié, et vous gardez le choix : « Changer quand même », puis l'autoriser ; pour y recopier ses documents, revenir à l'ancien dossier, puis au nouveau. Autre choix, exception à 14 (c) : le refuser sans levée possible. Recommandation : la conduite décrite.
3. **Point 15 appliqué au changement de dossier** (lecture d'ORCH, à confirmer) : votre ratification du point 15 vaut aussi pour les fichiers lus par cette tranche.
4. **Pour information** : un fichier à deux noms (lien physique) est refusé. Si un serveur sauvegarde ou dédoublonne par liens physiques, tous les documents auraient deux noms : aucun ne serait copié, et après « Changer quand même » tous seraient introuvables depuis ce poste. Un lien physique ne peut viser qu'un fichier du même volume : la menace ne concerne que des dossiers sur un disque local du poste. Hypothèse non éprouvée ; précédent D-232.
5. **Pour information, limite** : rien n'est lu ni écrit avant la vérification du fichier ouvert. Un dossier du nouveau dossier échangé contre un lien exactement pendant l'écriture n'est vu qu'avant la publication : la copie (un document de l'espace, vérifié) peut avoir été écrite un instant ailleurs, puis retirée ; l'élément est signalé. Même genre de risque que les points 4, 9 et 15.
6. **Pour information, limite** : le changement de dossier fait plus de vérifications par fichier (de l'ordre de cinq fois plus d'appels au système) ; sur un partage réseau, il peut être lent, et la fenêtre peut attendre. Ce n'est pas mesuré ; mesure demandée à la troisième recette Windows.

## Points ouverts à ORCH

1. **Frontière** (décision O-2) : verser le même texte dans les deux fiches, puce « Lecture de la source choisie » comprise, et le même bloc 4 (ordre `D234-IMPORT-DOCUMENT-SANS-LIEN` → `D234-CHANGEMENT-DOSSIER` étape b ; plus d'« ordre libre » entre elles, donc plus d'exception à « un chantier à la fois » pour elles).
2. **Demandes P-9 à `D234-IMPORT-DOCUMENT-SANS-LIEN`** (choix 14, annonce 3) : les faire accepter par sa fiche avant le départ de sa session ; déclarer figée la signature de `withChosenSource` au commit relu.
3. **Signatures figées de D233** au commit relu de 1c (avenant, demande 1).
4. **Ligne `TECH.ecriture-atomique`** : description et preuve complétées à l'intégration (`sha256Fd`, `sourceFd`, `beforePublish` ; commit et `d234-flux-descripteur`), au lieu d'un bloc au versement.
5. Ajouter `tests/unit/d234-changement-dossier-windows.test.ts` et les essais D234 à la demande de la troisième recette (`.github/recette-windows.demande.json`).
6. Après `git fetch --all --prune` et le versement : `check-overlaps --statique`, `--statique --chantier D234-CHANGEMENT-DOSSIER`, puis le contrôle en mode git `--chantier D234-CHANGEMENT-DOSSIER` (étape 4 du moment A, PROCEDURE.md), et de même pour D233 et D234-IMPORT ; rejouer le relevé P-8.
7. **L** (« actif », l. 69) : confirmer qu'aucune annonce ne lui est due pour `documents/**`, comme en D-231 et D-233.
8. **`docs/STATUS.md`** : ligne « Lancés, non intégrés sur cette tête » remplacée au versement (rendu d'ORCH, champ « status »).
9. **Échéance** du samedi 2026-11-21 : chemin critique écrit dans « Base et ordre » ; à arbitrer si 1c ou D234-IMPORT glisse.
10. **Précisions à confirmer** : droits du temporaire de `copyFileAtomic` (choix 15, pas 0o600) ; présence d'une copie de travail sans empreinte (section 3, point 5).
11. **Mineurs reportés de la revue r3** : (a) après un « Changer quand même », si la trace échoue, le réglage et le rattachement restent écrits sans trace (inverse de `allow` de D233) : rétablir (passage sur le gestionnaire, essai à écrire) ou l'écrire en limite ; (b) les refus notés pour un disque monté de l'ancienne racine restent dans la mémoire des refus récents après le changement, et « Autoriser » échoue alors (`NOT_A_MOUNT`) : demande P-9 de plus à D233 (retirer ces refus au changement, ou les filtrer par `mountCandidate`) ou limite.

## Hypothèses

- Les versions écrites par Project OS n'ont qu'un nom (`publishWithoutReplace` pose un lien physique puis retire le temporaire, `util/files.ts` l. 305-318). Non éprouvé sur un partage réseau.
- Sous Windows, une jonction vers un dossier qui a une lettre est vue comme un lien par `lstat` de Node (base des corrections de D-229 ; non vérifié ici). Le comportement de libuv pour une jonction vers un disque sans lettre (D-232, point 14) : hypothèse lue, non éprouvée.
- Le compte qui change le dossier a le droit d'écrire sur tout l'espace (cible `WS` ; `src/core/access/decision.ts` l. 37-58) : il lit donc les titres montrés dans la liste. Non éprouvé pour des règles par objet.
- Une lecture asynchrone d'un descripteur numérique par `read` de `node:fs` se comporte, pour un fichier ouvert en `READ_NONBLOCK`, comme celle d'un `FileHandle` (documentation de Node, non éprouvée ici).
- Une autorisation de D233 désigne un dossier par son chemin dans l'espace, son volume et son numéro (`mount-permits.ts` l. 6-8, `50ea7ab2`), quelle que soit la racine : la reconnaître dans un dossier pas encore en usage ne l'étend à aucun autre dossier. Lu, non éprouvé.
- Sous Windows ou sur un partage SMB, un retrait différé du temporaire (antivirus, suppression en attente) peut laisser deux noms un moment (section 3, point 4) : à éprouver à la troisième recette.

## Limites (à écrire dans le code et dans `docs/DECISIONS.md`)

- Courses entre un contrôle et l'usage pour les dossiers (pas d'`openat` dans Node) : réduites par le premier verdict avant tout octet, les marches refaites et le contrôle avant publication, pas fermées. Côté nouveau, dans `copyFileAtomic`, le `mkdirSync` récursif (l. 136), `existsSync` (l. 140) et l'ouverture du temporaire (l. 145) suivent un dossier échangé juste avant : le temporaire (copie du nœud vérifié) peut être écrit un instant ailleurs, puis retiré (essai 9 e). La vraie course du second nom (point 15, ratifié pour les modèles ; ici lecture d'ORCH, à confirmer) vaut aussi ici.
- Une copie publiée puis reconnue fausse est retirée par son chemin, après la marche refaite : si le dossier est échangé exactement entre cette marche et le retrait, le retrait vise l'autre endroit.
- Un élément refusé dont le contenu n'a pas été lu est décrit d'après la base, pas d'après le disque ; la présence d'une copie de travail dans la nouvelle racine se juge sans empreinte.
- Les documents en cause après un « Changer quand même » sont introuvables depuis ce poste jusqu'à leur remise en place ; un changement vers le même dossier ne copie rien. Le retour vers l'ancien dossier est refusé en entier (conflit, choix 7) dès qu'une copie de travail, hors élément refusé, a été modifiée dans le nouveau.
- Durée : synchrone dans le processus principal pour les marches et relevés, de l'ordre de cinq fois plus d'appels au système par fichier qu'aujourd'hui, non mesuré (choix 17).
- Mineurs reportés (point ouvert à ORCH 11) : trace d'un « Changer quand même » qui échoue ; refus de l'ancienne racine gardés dans la mémoire des refus récents.
- FAT32, exFAT, partages réseau et OneDrive : non éprouvés (numéro de fichier 0 : recoupement par taille et date dans `chosenNodeVerdict` ; publication par renommage là où les liens physiques manquent ; une autorisation de disque monté s'y réduit au chemin si le numéro manque).
- Rien ne tourne sous Windows avant la troisième recette ; les cas Windows y sont joués une seule fois.

## Journal

- 2026-11-16 — **Moment A (ORCH), rédactions r1 à r3** (lecture seule de `integ-g48` `ee7c81c4` puis `944221f7`, de `50ea7ab2` et `99f011aa`) : réponse au point 12 consignée ; chemin relu ; aides inventoriées ; frontière des copies en flux ; une seule file pour `documents/index.ts` ; annonces P-6 exactes ; disque monté du nouveau dossier conforme à 14 (c) ; essais de l'étape a limités à l'API publique ; une seule marche de création ; contrôle automatique simulé sans chevauchement.
- 2026-11-16 — **Moment A (ORCH), rédaction r4**, après la revue du tour 3 (neuf importants, seize mineurs), par les décisions d'ORCH O-1 à O-7, O-11, O-12 et O-16 :
  - `walkPlaceSync` écrite par 1c, verdict typé avec `other`, voie de repli supprimée partout (O-1) ; bloc de registre sur `place.ts` retiré ;
  - chaque fichier lu sous une racine par `withChosenSource`, avec cinq réglages demandés par P-9 à D234-IMPORT ; étape b après D233 étape 1 et D234-IMPORT (O-2) ; frontière au texte commun ;
  - aucun octet avant le premier verdict ; option `beforePublish` de `copyFileAtomic` pour publier après les contrôles (O-3) ;
  - critère de présence au même contenu (O-4), essais 24 a à c ;
  - témoins 16, 21, 22 ; cas 10 reformulé (crochet `betweenFiles` dans `folder.ts`) ; table des mutations avec la différence observée, mutations de l'ouverture et de `sourceFd` réécrites (O-5) ;
  - promesse de rapidité retirée, limite écrite (O-6) ; annonce à UC08 et bloc 3 avec `documents/service.ts`, `uc08-FF` et `uc08-REGEN-P` (O-7) ; ordre unique sur `documents/service.ts` (O-11) ; point 17 cité en entier avec sa source (O-12) ; niveaux des sessions (O-16) ; « Ordre de départ » commun ;
  - mineurs traités : guide points 1 et 3 ; `TECH.fichiers-prives` et `makeWritable` ; trace sans dossier ; `projets-partages` gardé (cas 25, mutation 25) ; bloc 8 retiré ; relevé P-8 complet (130 refs, rejoué) et contrôle en mode git ; point 14 et échéance ; création après les conflits ; racine de l'espace créée (cas 27) ; « illisible » avant `copyFileAtomic` seulement ; dossier illisible (cas 28) ; temporaire de l'appel reconnu ; numéros de ligne et `archive.ts` corrigés ; liens physiques au propriétaire. Reportés : point ouvert à ORCH 11.
  - contrôle automatique simulé : voir le rendu d'ORCH (champ « summary »).

2026-11-16 — **Annonce d’ORCH (P-6) et réponses aux demandes (P-9) de cette tranche, par D233-DISQUE-SANS-LETTRE** (avenant D-234, section 5 bis, choix A12 ; décision O-1 d’ORCH). La session 1c de D233 (point 17 (a) du propriétaire : « tout compte du poste ») retire `MOUNT_WHO` de `src/backend/workspace/mount-port.ts` (l’étape b finit ses messages de refus par `MOUNT_ADVICE` seule) et **prend les quatre demandes**, dans sa partie serveur : (1) ORCH déclare figées au moment C de l’étape 1 de D233, par une ligne de son journal, les signatures de `readPlaceSync`, `placeReads`, `PlaceReads`, `PlaceLevel`, `walkPlaceSync` et de son verdict, `refusalOf`, `mountPermitted`, `mountLabelOf`, `MOUNT_ADVICE`, des libellés `MOUNT_LABEL_*`, de `MountPermits.view`, `allow` et `forget` et de l’aide de disque virtuel ; tout changement ultérieur est annoncé ici d’abord ; (2) `walkPlaceSync` est écrite dans `src/backend/util/place.ts` par 1c, seul écrivain : pour le premier niveau qui n’est pas un dossier ordinaire, elle rend un verdict typé (lien, jonction hors de sa place, disque sans lettre, autre chose qu’un dossier : `other`) et c’est l’appelant qui décide : `refusalOf`, réécrite sur elle sans changer son comportement, traduit `other` par `null` ; `changeFolder` le traduit par un refus ; aucun autre appelant ne réinterprète un niveau ; la voie de repli de cette tranche est supprimée ; (3) consultation sans note : option `{ note: false }` de `mountPermitted` ; (4) aide de disque virtuel : `tests/helpers/d233-disque-virtuel.ts`, interface `avecDisqueVirtuel(ctx, dossier, async (disque) => { … })`. Fichier partagé : `src/backend/modules/documents/service.ts`, où 1c ne touche que `folderLinkRefusal`, `templateLinkRefusal` et `refusalOf`, fonctions disjointes de `folderChangeGuard`. Ordre (décisions O-2 et O-11) : `D234-IMPORT-DOCUMENT-SANS-LIEN` et l’étape 1 de D233 (1b-α, 1b-β, 1c) partent en parallèle ; ordre d’intégration libre ; fonctions disjointes (1c touche `folderLinkRefusal`, `templateLinkRefusal` et `refusalOf`, réécrite sur `walkPlaceSync`). L’étape b de cette tranche part après les deux. Étape 2 de D233 ensuite, en parallèle de l’étape b, sans fichier commun.

2026-11-16 — **Annonce d’ORCH (P-6), réciproque** : `D234-IMPORT-DOCUMENT-SANS-LIEN` (D-234 ; point 16, option (a)) partage deux fichiers avec cette tranche. `src/backend/modules/documents/index.ts` : `D234-IMPORT-DOCUMENT-SANS-LIEN` (gestionnaires `documents.importFile` et `documents.importVersion`, importation l. 16) puis cette tranche, étape b (gestionnaire `documents.setFolder`), même bloc de file dans les deux fiches. `src/backend/modules/documents/service.ts` : `D234-IMPORT-DOCUMENT-SANS-LIEN` écrit `withChosenSource`, `chosenRootPlace`, `copyFdToNewFile`, `stageChosenSource`, `stageChosenImport`, `withChosenSourceCopy` et passe sur `copyToNewFile`, `readChosenSource`, `isUnderWorkspaceRoots`, `storeTemplateFile`, `inPrivateDirectory`, `importedContent` ; cette tranche, étape b, ajoute `folderChangeGuard`. L’étape b **appelle** `withChosenSource` (ligne `TECH.lecture-source-choisie`) pour chaque fichier de l’ancienne racine et ne réécrit jamais sa suite ; un réglage manquant se demande par P-9 avant son départ. Elle part après l’intégration de l’étape 1 de D233 et de `D234-IMPORT-DOCUMENT-SANS-LIEN`. Copies en flux : une par genre (choix 5 de `D234-IMPORT-DOCUMENT-SANS-LIEN` = choix 8 de cette fiche), aucune n’appelle l’autre. `chosenNodeVerdict` n’est modifiée par aucune.

2026-11-16 — **Annonce d’ORCH (P-6)** : `D235-MODELE-ANCIEN-FORMAT` (D-235 ; décision du propriétaire, section D-226, point 8, option (a) ; annoncée en section D-234, point 11, renvoi IMP-4 ; moment A lu sur `integ-g48` `23e06b32`) partage deux fichiers avec l’étape b de cette tranche (en cours, tête `72979b0e`, qui depuis `23e06b32` ne touche que `folder.ts` dans `documents/`). `src/backend/modules/documents/index.ts` : elle touche seulement les gestionnaires `documents.importTemplate`, `documents.importTemplateVersion` et `documents.inspectFile` (aucune importation) ; l’étape b touche seulement le gestionnaire `documents.setFolder`. `src/backend/modules/documents/service.ts` : elle touche seulement le commentaire de `withChosenSourceCopy` ; l’étape b ajoute `folderChangeGuard`. **Partage accepté** : fonctions disjointes, ordre d’intégration libre ; la seconde intégrée fusionne `integ-g48` avant son moment C (exception écrite à « une tranche à la fois », choix d’ORCH, réversible, à confirmer). `withChosenSource` (`TECH.lecture-source-choisie`), que l’étape b appelle, n’est pas touchée ; aucun réglage nouveau n’est demandé. Rien ne change dans les fichiers attribués de l’étape b.

2026-11-16 — **Intégration (D-236)** : étape a `ed244c13` (niveau 1), étape b `d4c0ff67`, `ed15971c`, `f03db024`, `6b7196e8`, `ba119724` (niveau 3), intégrées en `803979ca` ; vérification complète au moment C de D-236. Décisions d'ORCH prises pendant le développement (réversibles) :
- O-17 : la liste `refused` (50 au plus) range d'abord les éléments qui retiennent le réglage.
- Retour dans l'espace : une version absente **ou d'un autre contenu** (empreinte) lève `VALIDATION`, `acceptRefused` sans effet.
- Copie de travail : un élément refusé qui est une copie de travail, ou un dossier refusé **ou illisible** qui en contient une selon la base, retient toujours le réglage (« Changer quand même » ; au retour dans l'espace : `CONFLICT`) ; conséquence : les cas 17, 24 a et 24 b demandent la case (essais adaptés ; le critère O-4 reste éprouvé sur `modeles`).
- Textes : libellé écrit une fois (« Dans l’ancien dossier : » + texte ; côté nouveau, le texte commence par « Dans le nouveau dossier, » suivi d'une minuscule) ; trois textes hors tableau acceptés (ancien `notRegular`, nouveau `changed`, nouveau `unreadable`) ; dossier du nouveau côté remplacé par un lien ; second nom côté nouveau « ni lu ni remplacé » ; aucun chemin ni identifiant dans les messages ni `details`.
- Relecture impossible après publication (`EBUSY`) : la copie est laissée en place et vérifiée de nouveau à la fin ; si elle reste illisible, elle est listée et retient le réglage si elle porte un document.
- Limites écrites dans le code : dossiers vides créés dans le nouveau dossier avant un refus de la source ; après un changement, les refus notés pour un disque monté de l'ancien dossier restent dans la mémoire des refus récents jusqu'au relevé suivant (« Autoriser » rend alors un refus clair) ; essais Windows écrits, jamais joués (troisième recette) ; durée du changement non mesurée.

2026-11-17 — **troisième recette Windows (run 43980723481, tête 6b90a053, D-238)** : mesure (choix 17) : « 25 fichiers copiés et vérifiés en 329 ms (disque local, win32) ». Échec du cas « disque virtuel sans lettre monté dans le dossier d’un document du nouveau dossier » : verdict `elsewhere` au lieu de `unletteredMount` (refus sûr, rien écrit dans le disque ; le reste de l’essai, autorisation et recopie, non joué). Cause non établie ; hypothèse d’ORCH, non vérifiée : point de montage donné à `mountvol` en forme courte (`RUNNER~1`), comparé au chemin réel du parent en forme longue ; possible aussi : deux disques virtuels d’essai créés en même temps sous le même nom de volume (l’essai jumeau de D233 a été sauté). Passage étroit d’ORCH (P-6) sur l’aide `tests/helpers/d233-disque-virtuel.ts` : un seul disque à la fois (verrou dans le dossier temporaire commun du système, corrigé après relecture : la première version le posait dans le dossier propre à chaque fichier d’essai et n’excluait rien), nom de volume propre à chaque appel, relevé du chemin réel écrit au journal avant l’essai ; attentes inchangées. Le parcours « Autoriser » d’un disque sans lettre reste **non éprouvé sous Windows**.
