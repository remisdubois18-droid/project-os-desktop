# REP-20261009-2200-K-U-VUE-PARTIELLE — Comptes à portée partielle : une vue qui dit qu'elle est partielle

## Modèle (code de `5aac9c15`)

- **Définition** : `projectReach` (`backend/modules/access/reach.ts`, partagé poste/point) — `entire` (« Lire un
  projet » sans règle sur l'espace ou ce projet), `partial` (lecture de portée type ou objet dans le projet, ou
  lecture à règle couvrant le projet, ex. « seulement mes éléments »), `guest` (invité à une réunion), `none`.
- **Transmission** : `access.myPermissions().reach` (badges de `ProjectsPage`, tableau « Réception par projet ») ;
  rien dans `ProjectDetail`/`ProjectSummary`.
- **Deux situations réelles de `partial`** :
  - (a) **poste du compte restreint** (cas R-48) : le projet n'existe qu'en **copie partielle** (L5-3b) —
    `projects.get`/`items.list` répondent par la copie (`projectDetailFromCopy`, statut neutre, aucun état
    d'objet, `moduleData` vide) sans le dire ; les onglets qui appellent d'autres méthodes échouent ;
  - (b) **poste partagé**, compte restreint choisi sur un poste qui détient tout l'espace : `projects.list` liste
    le projet (`readsWithin`) avec des **compteurs calculés sur tous les objets** (écart et fuite : nombre
    d'objets illisibles) ; `projects.get` est refusé (page du projet en erreur) ; `items.list` sans `typeKeys`
    refusé. `readsWithin` ignore les lectures à règle couvrant le projet alors que `projectReach` les compte :
    badge « Partie » possible pour un projet absent de la liste.
- **Écrans concernés** : liste des projets (compteurs), page du projet (bandeau, onglets, vues Liste/Kanban/
  Planning/Calendrier, fiche, historique, création), « Mes actions », portefeuille (refus brut), page de
  synchronisation, réunions où le compte est invité (aucun écran de lecture de la copie : seule la liste existe).

## Décision (coordination)

### Serveur (module `access`, chantier K)

1. **Une seule notion** : « lecture partielle d'un projet » ⇔ `projectReach(...) === 'partial'` (même fonction que
   le point). `readsWithin` est remplacé par elle dans le filtrage de `projects.list`, le nom des refus et
   `authorizeServiceWrite` (projet nommé ou masqué) — plus de badge sans projet listé.
2. **Permission dérivée « lecture partielle »** (calque de `copyReadGranted`, lectures seules, cible **réelle**) :
   - `projects.get` accordé ; résultat **réduit** par `filterResult` à la projection de la copie partielle
     (identifiant, nom, méthode ; `description` vide, `fields` vides, `moduleData` vide, phase `null`) — jamais
     plus que ce que le point mettrait dans un document `project` ;
   - `items.list` accordé ; résultat filtré objet par objet par la décision de `items.get` (mêmes règles que l'API) ;
   - `projects.list` : pour un projet en lecture partielle, `counts` **recalculés sur les seuls objets lisibles**.
   Jamais une écriture ; toute autre méthode garde sa décision actuelle.
3. **Contrat** (`core/contracts/entities.ts`, ajout facultatif) :
   `export interface ProjectVisibility { partial: true; source: 'copy' | 'rules' }` et
   `visibility?: ProjectVisibility` dans `ProjectDetail` et `ProjectSummary` — posé par `projectDetailFromCopy`/
   `projectSummaryFromCopy` (`'copy'`) et par la projection du point 2 (`'rules'`) ; absent pour un projet entier.

### Écrans (chantier U)

Textes exacts ; marque `data-partial="copy|rules"` sur la page du projet.

- **Bandeau** de la page du projet (`role="note"`, `aria-label="Vue partielle"`) :
  - `rules` : « Vue partielle : votre compte ne voit dans ce projet que les éléments qu’il peut lire. D’autres
    éléments peuvent exister : leur absence ici ne veut pas dire qu’ils n’existent pas. Lecture seule. »
  - `copy` : « Copie partielle reçue par ce poste : seuls les éléments que votre compte peut lire y sont, en lecture
    seule. D’autres éléments peuvent exister dans le projet. »
- **Onglets** en vue partielle : vues de la méthode, « Fiche projet », « Historique » seulement ; masqués :
  tableau de bord, phases, références, propositions, onglets des modules — le bandeau ajoute : « Tableau de bord,
  phases, documents, réunions et autres rubriques : non disponibles en vue partielle. » Aucun bouton de création
  ni d'écriture (création d'élément, transitions, modification, suppression, liens).
- **Compteurs et listes vides** : « N élément(s) visible(s) dans votre périmètre » ; liste vide : titre « Aucun
  élément visible dans votre périmètre », texte « D’autres éléments peuvent exister dans ce projet. » (Liste,
  Kanban, Planning, Calendrier). Carte de `ProjectsPage` d'un projet partiel : « N élément(s) visible(s) » au lieu
  des compteurs globaux.
- **Fiche projet** partielle : nom et méthode ; « Les champs du projet ne sont pas disponibles en vue partielle. »
- **Élément** ouvert en vue partielle : lecture seule ; liens refusés → « Liens non disponibles en vue partielle. »
- **Historique** en vue partielle : note « Historique limité aux éléments que votre compte peut lire. » ; vide :
  « Aucun événement visible dans votre périmètre. » (la récupération auprès du point est l'objet d'un lot suivant).
- **Mes actions** (compte choisi en mode équipe) : textes vides suffixés « dans votre périmètre ».
- **Portefeuille** refusé : « Portefeuille non disponible pour votre compte : il exige la lecture de tout
  l’espace. » au lieu d'une erreur brute.
- **Synchronisation** : si `reach` contient `partial` ou `guest` : « Ce poste ne reçoit qu’une partie de
  l’espace : P projet(s) en partie, I projet(s) en invité. »
- **Réunions où vous êtes invité** (dans « Mes actions ») : liste (`meetings.listInvited`) ; chaque réunion s'ouvre
  en lecture seule (`meetings.getGuestCopy`) — objet, date, type, projet, notes générales, ordre du jour,
  participants, compte rendu publié, objets produits, pièces jointes (nom et taille ; ouverture : lot suivant,
  d'ici là « Fichier non disponible sur ce poste »). Bandeau : « Vous êtes invité à cette réunion : copie en
  lecture seule, le projet ne vous est pas ouvert. »

## Fichiers attribués

K : `src/backend/modules/access/service.ts`, `src/backend/modules/access/reach.ts`,
`src/backend/modules/core/projects.ts` (visibilité des copies), `src/core/contracts/entities.ts` (ajout).
U : `src/renderer/features/projects/**`, `src/renderer/features/my-work/**`,
`src/renderer/features/portfolio/**` (message de refus seulement), `src/renderer/features/sync/**` (une note),
nouveaux composants sous `src/renderer/features/meetings/` pour la copie invitée.
`tests/**` ; fiches K et U (entrées datées). Rien d'autre.

## Essais attendus

Accès (intégration) : compte à règle « seulement mes éléments » et compte de portée type, sur un poste qui
détient tout : `projects.list` (projet listé, compteurs = objets lisibles), `projects.get` réduit (aucun champ,
`moduleData` vide, `visibility.source = 'rules'`), `items.list` filtré, écriture toujours refusée, méthode hors
liste refusée, compte `entire` inchangé, compte `none` refusé ; copie partielle : `visibility.source = 'copy'`.
Sécurité : jamais un objet illisible dans une liste ni un compteur ; projet masqué jamais nommé.
E2E : compte restreint — bandeau, onglets réduits, compteur « visibles », liste vide explicite, aucune création ;
compte entier — rien ne change ; invité — liste puis copie de réunion ouverte en lecture seule.
Régressions : `access*`, `copies-*`, `acces-copies`, `projects*`, e2e `access-*`, `portfolio*`, `my-work*`.
