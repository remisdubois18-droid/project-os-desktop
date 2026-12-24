# 3. Méthodes et Studio

[Retour au sommaire](README.md)

Une **méthode** décrit ce que contient un projet : types d’éléments (actions, décisions, risques…), champs,
formulaires, états et transitions, étapes, vues, tableau de bord et modules. Le **Studio** permet de la modifier
**sans programmer**.

## La galerie des méthodes

Rubrique **Méthodes** (partie **Studio**). Chaque méthode a **une carte**, rangée dans une rubrique :

- **Fournies avec Project OS** : les méthodes fournies (Méthode simple, Méthode par phases, Méthode vierge, Tableau libre),
  puis les méthodes de référence (voir « Méthodes prêtes à l’emploi ») ;
- **Méthodes de l’Espace de travail** : celles que vous avez créées ou copiées, brouillons compris ;
- **Importées** : celles qui viennent d’un fichier (rubrique absente s’il n’y en a pas) ;
- **Archivées** (repliée) : les méthodes de l’Espace de travail ou importées dont toutes les versions sont archivées.

Une carte dit l’état et la version (« Publiée · version 1.0.0 », avec « · Brouillon 1.1.0 en cours » s’il y en a un), les étapes
(« 3 étapes : Cadrage → Réalisation → Clôture »), le nombre de points de validation (les étapes qui ont une sortie) et
« Utilisée par 1 projet » (les projets de l’Espace de travail, corbeille exclue, toutes versions de la méthode). Les
documents et les réunions attendus n’y figurent pas encore. Si le contenu d’une méthode ne peut pas être lu, sa carte le dit
(« Le contenu de cette méthode n’a pas pu être lu. ») et garde ses boutons.

![Catalogue des méthodes](images/studio-01-catalogue.webp)

**Chercher une méthode** ne garde que les cartes qui portent vos mots : le nom, la description, une étape ou un type
d’élément. Les accents et les majuscules ne comptent pas.

Les boutons d’une carte agissent sur la version qu’elle décrit :

- **Utiliser** ouvre la création d’un projet avec cette méthode et cette version déjà choisies (« Retour » permet d’en
  changer) ;
- **Ouvrir** montre la version ; **Retour aux méthodes** ramène à la galerie ;
- **Copier** crée une méthode à vous à partir de celle-ci (l’originale ne change pas) ;
- **Plus** range **Nouvelle version** (jamais pour une méthode fournie ni prête à l’emploi), **Exporter la version…** et
  **Archiver…** (motif obligatoire) ;
- une méthode archivée montre **Ouvrir** et **Restaurer**.

### Créer une méthode : cinq chemins

Le bouton **Nouvelle méthode**, en haut, déplie le bandeau **Créer une méthode**, qui propose :

- **Adapter une méthode existante (recommandé)** : choisissez la méthode de départ dans **Partir de**, donnez un **Nom de
  la méthode**, puis **Créer le brouillon** ;
- **Partir d’un projet** : choisissez un projet et les éléments à reprendre. Le brouillon garde la méthode du projet, et ces
  éléments sont proposés à chaque nouveau projet. Ceux que la méthode proposait déjà
  sont gardés. Les personnes, adresses, téléphones, dates et liens ne sont pas repris. Le projet ne change pas ;
- **Créer avec un assistant** : quelques questions (voir « Créer ma méthode par questions ») ;
- **Importer un fichier** : une méthode exportée depuis Project OS (voir « Partager une méthode ou des éléments ») ;
- **Créer une méthode vide** : un nom, puis **Créer le brouillon**.

Le **Nom court de la méthode** et le **Numéro de version** sont rangés sous **Plus d’options** de la fenêtre ; ils s’affichent
d’eux-mêmes s’ils sont en erreur. Une méthode publiée ne se modifie jamais : on crée une **Nouvelle version**. Un brouillon
dont vous n’avez plus besoin s’**archive** : rien n’est effacé, il se restaure (voir « Versions : archiver et restaurer »).

### Plus d’options : toutes les versions

En bas de la page, **Plus d’options** (replié) garde le tableau **Toutes les versions** : une ligne par version, avec les
colonnes Méthode, Version, **État** (Brouillon, Publiée ou Archivée), Origine, Projets et les gestes **Consulter**, **Copier**,
**Nouvelle version**, **Exporter**, **Modifier** et **Archiver** un brouillon. C’est le seul endroit de la page qui montre le
nom court d’une méthode.

Tant que le brouillon a des modifications non enregistrées, l’éditeur l’indique (« Modifications non enregistrées ») ;
quitter l’écran — autre rubrique, projet, ou **Changer d’Espace de travail** — demande alors une confirmation. Un nouveau clic
sur **Méthodes** revient à la galerie.

La zone « Validation de la méthode » signale les erreurs en continu ; cliquer sur une erreur amène au champ en cause.

## Créer ma méthode en sept pages

**Créer ma méthode** ouvre une fenêtre en sept pages. Le fil dit où vous en êtes (« Page 2 sur 7 », avec le titre de la page) :
**Nom de la méthode**, **Les étapes**, **Les validations**, **Les documents attendus**, **Les réunions attendues**,
**Les niveaux**, **Les règles de la méthode**. « Retour » garde vos réponses. Une étape retirée à la page 2 emporte sa
validation, ses documents et ses réunions : l’écran le dit. **Préciser davantage** ouvre l’assistant par questions décrit
plus bas. **Créer et essayer ma méthode** crée le brouillon et ouvre directement **Essayer ma méthode** ; rien n’est publié.

## Créer ma méthode par questions

**Créer avec un assistant** (deuxième chemin du bandeau « Créer une méthode ») ouvre la fenêtre « Créer ma méthode », qui pose quelques questions, une page à la fois, puis crée un
**brouillon ordinaire**. Rien n’est publié. « Retour » ne perd aucune réponse ; « Annuler » demande une confirmation si
vous avez déjà répondu à quelque chose. Le fil d’étapes (« Étape 2 sur 7 ») dit où vous en êtes, et « Suivant » reste
grisé, avec la raison écrite dessous, tant que la page n’est pas complète.

1. **Le nom** : « Comment s’appelle votre méthode ? » et, si vous voulez, « À quoi sert-elle ? ». Le logiciel choisit tout
   seul le nom court de la méthode (il ne vous le demande jamais) et la version 1.0.0.
2. **Ce que vous suivez** : des actions, des décisions, des risques, des documents, des réunions, « autre chose » (jusqu’à
   trois noms). Les risques reprennent l’exemple du module Risques : ses valeurs sont **à relire** avant de vous en servir.
3. **Les statuts** : « Des statuts fixes » (l’un des cinq modèles, ou « Écrire mes statuts » : pas commencé, en cours,
   bloqué, terminé, abandonné, « dans l’ordre » ou « librement ») ou « Un tableau libre : je crée mes colonnes dans
   chaque projet ». Les autres choses que vous suivez reçoivent des statuts proposés, que **Changer** remplace.
4. **Les informations** : pour chaque sorte d’élément, description, responsable, échéance, début, priorité (cases) et
   **Ajouter une information** (texte, nombre, date, oui ou non, liste de choix, personne, lien ; « obligatoire », sauf pour
   un document, dont l’ajout ne demande aucune valeur). Une décision a toujours un décideur et une date de décision ; une
   réunion a toujours une date.
5. **Les documents** (si vous en suivez) : les sortes de documents, par exemple « Compte rendu » ou « Rapport ». Vos modèles
   s’importent ensuite dans « Modèles de documents ».
6. **Les vues** : liste, tableau (Kanban), calendrier, planning. Le calendrier et le planning sont grisés, avec la raison,
   tant qu’aucune date n’est choisie et toujours pour un tableau libre créé par l’assistant.
7. **Récapitulatif** : « Voici votre méthode » en phrases, puis **Créer le brouillon**.

Le brouillon s’ouvre dans l’éditeur habituel. Ses **Réglages avancés** (bascule en haut de l’éditeur) sont le **mode
expert** : tout ce que l’assistant a préparé s’y modifie, partie par partie, et un brouillon retouché à la main
s’enregistre et se relance comme un autre. **Il n’y a pas de retour de l’éditeur vers les questions** : pour refaire l’assistant, archivez le brouillon et
recommencez.

**Un tableau libre créé par l’assistant** n’a ni statuts, ni échéance, ni début : une carte sans statuts ne peut pas être terminée, elle serait
« en retard » pour toujours si elle avait une échéance. Le tableau de bord ne compte donc ni cartes terminées ni cartes en
retard pour ce tableau, et le calendrier, le planning et le « modèle d’exemple » de tableau de suivi des documents ne lui
sont pas proposés. Vous pouvez ajouter une échéance en mode expert, en sachant l’effet sur les retards.

Le « Tableau libre » **fourni avec le logiciel** (version 1.2.0) est une autre méthode : il a un responsable, un début et une
échéance facultatifs, un Calendrier et un Planning. Ces dates ne changent ni l’avancement ni le tableau de bord (voir « Un
tableau avec dates et responsable » dans le guide des projets).

**Ce que l’assistant ne règle pas** (mode expert) : les liens entre éléments (le champ « référence à un élément »), les
étapes et jalons, les rôles de projet, les contrôles de cohérence, les formules, le budget et la charge, les éléments de
départ, le tableau de bord composé (sauf pour le tableau libre). Il ne pose aucune limite de cartes (réglage du projet).
La création écrit **une seule** opération (**créer le brouillon** avec sa définition), que le Journal garde comme pour un
brouillon fait à la main.

## Méthodes prêtes à l’emploi

**Méthodes prêtes à l’emploi…** (rubrique « Méthodes prêtes à l’emploi : à ajouter si vous le souhaitez » de la galerie) présente des méthodes complètes, inspirées des approches les plus
utilisées : **Étapes contrôlées (inspirée de PRINCE2®)**, **Scrum : itérations courtes**, **Kanban : flux continu**,
**Cycle en V**, **Services et changements (inspirée d’ITIL®)**, **Agile itératif**, **Agile à échéance fixe**, **Équipes d’équipes agiles**, **Management de projet (inspirée du
PMBOK® Guide)** et **Hybride : jalons et itérations**. Chacune apporte actions, décisions, réunions (avec leurs propres types de réunion), documents, risques,
budget, charge, étapes et jalons, et quelques éléments de départ proposés à la création d’un projet (voir plus bas). Aucune n’est installée
d’office : cliquez sur **Ajouter à l’Espace de travail** ; la fenêtre montre la version la plus récente de chaque méthode, les autres sont repliées dessous ; l’ajout est définitif (une version ajoutée peut être archivée, puis restaurée). Dans le tableau « Toutes les versions », son origine est **Prête à l’emploi**.

**Versions nouvelles « Registre des documents »**. Chacune de ces méthodes a des versions nouvelles (2.1.0 pour Étapes contrôlées, Management de projet, Scrum, Kanban, Cycle en V et Services et changements ; 1.1.0 pour Agile itératif, Agile à échéance fixe, Équipes d’équipes agiles et Hybride) : elles portent la vue « Registre des documents » à la place de la vue « Documents ». Des versions plus récentes encore (2.2.0 pour les six premières, 1.2.0 pour les quatre autres) gardent cette vue et nomment les montants d’une dépense du budget « Montant commandé » et « Montant payé » (au lieu de « Montant engagé » et « Montant réalisé ») ; les clés des champs ne changent pas. D’autres (2.3.0 pour les six premières, 1.3.0 pour les quatre autres) ajoutent un type d’élément **Réserve** (statuts Ouverte, Bloquante, Levée ; un champ de description) et le rôle « réserves » de « Recette et qualité » (Cycle en V 2.3.0 et Agile à échéance fixe 1.3.0 déclarent en plus le rôle « exigences », pour qu’une réunion puisse proposer une exigence) : après un « Validé avec réserves », la fenêtre **Suivre ces réserves ?** s’ouvre sans passer par le Studio (voir le [chapitre 5](05-phases-jalons.md)). Les plus récentes (2.4.0 et 1.4.0) ajoutent à la fiche d’un document les rubriques du procès-verbal de mise en production et du dossier d’exploitation, facultatives et repliées (voir le [chapitre 8](08-documents-modeles.md)). Elles ne sont pas installées d’office non plus : ajoutez-les par **Méthodes prêtes à l’emploi…**. Les anciennes versions restent proposées, sans changement ; un projet existant garde sa version jusqu’à ce qu’une personne la change par la migration de version, qui conserve ses éléments et ses vues.

**Méthodes de référence dans la galerie**. Six de ces méthodes ont d’office une carte dans « Fournies avec Project
OS », dans cet ordre : Étapes contrôlées (inspirée de PRINCE2® 7), Management de projet (inspirée du PMBOK® Guide,
8e édition), Scrum : itérations courtes, Kanban : flux continu, Cycle en V, Services et changements (inspirée d’ITIL®). Aucune n’est imposée : la
« Méthode simple » reste proposée par défaut à chaque nouveau projet. **Limites** : la carte se **voit** d’office, mais la
méthode ne **sert** à un projet qu’après **Ajouter à l’Espace de travail** sur sa carte (même effet que dans la fenêtre :
ajout définitif ; la phrase est écrite au-dessus des cartes) ou après l’avoir choisie dans « Nouveau projet ». Dans les deux
cas, c’est la **version la plus récente** qui est ajoutée. Une fois la méthode dans l’Espace de travail, la carte décrit la version que vous
employez ; une version fournie plus récente s’ajoute par la fenêtre « Méthodes prêtes à l’emploi… ». Quatre autres méthodes de référence
prévues n’existent pas encore et n’ont pas de carte ; ces six méthodes figurent aussi dans la fenêtre « Méthodes prêtes à
l’emploi ». « Agile itératif » et « Hybride : jalons et itérations » ne s’ajoutent que par cette fenêtre.

Toutes les valeurs sont des exemples : pour les adapter, **copiez** la méthode (une méthode prête à l’emploi ne reçoit
pas de nouvelle version dans l’Espace de travail, comme une méthode fournie). Les noms courts commençant par `pret.` sont réservées à ces
méthodes. ITIL®, PRINCE2® (PeopleCert) et PMBOK® (Project Management Institute) sont des marques de leurs titulaires ; ces méthodes n’en reprennent aucun
texte et ne sont ni affiliées ni approuvées.

## Éléments de départ

Une méthode peut proposer des **éléments de départ** : documents à rédiger, premières actions, première réunion… À la création
d’un projet, une **étape 3 « Éléments de départ »** les liste, cochés sauf ceux que la méthode propose décochés : décochez ceux
dont vous n’avez pas besoin, renseignez la date d’une réunion ou une personne si on vous la demande, puis **Créer les
éléments cochés**. Le projet est déjà créé à cette étape : **Passer cette étape** ne crée rien de plus. Un élément qui ne peut
pas être créé (valeur refusée, par exemple) est signalé avec sa raison, sans annuler le projet ni les autres éléments ;
**Réessayer les éléments en échec** le recrée. Une méthode sans éléments de départ garde un assistant en deux étapes.
Une réunion de départ absente du projet (étape quittée sur un échec, décochée, ou projet créé avant) reste proposée dans le projet, rubrique **Réunions**,
**Planifier une réunion**, champ **Réunion prévue par la méthode** : elle y est créée dans son étape prévue, et jamais une seconde
fois, même si une réponse s’est perdue (la réunion déjà créée est retrouvée).

Au Studio, onglet **Modules**, section **Éléments de départ** : **Type du nouvel élément de départ**, **Titre du nouvel élément
de départ** et **Ajouter l’élément de départ** ; pour chacun, l’étape, le type de réunion, des valeurs d’exemple et
**Proposé coché à la création d’un projet**. Un élément de départ ne nomme aucune personne et ne fixe aucune date. Leurs
problèmes empêchent la publication de la méthode ; une méthode importée qui en contient est ajoutée avec un avertissement. Un
élément ou une propriété venus d’une version plus récente du logiciel sont conservés tels quels et ignorés.

## Types d’éléments et champs

Onglet **Types d’éléments** : **Nouveau type d’élément**, puis, pour un type, **Libellé du nouveau champ**, **Type du
nouveau champ** (texte, nombre, date, liste, personne, référence…) et **Ajouter le champ**. Chaque champ a ses options
(obligatoire, valeur par défaut, bornes).

**Libellé au pluriel** : à l’ajout d’un type, le Studio propose le pluriel de son libellé (« Contribution » → « Contributions »,
« Bureau » → « Bureaux », « Ligne budgétaire » → « Lignes budgétaires », « Demande de changement » → « Demandes de changement » ; un
sigle comme « PV » ne change pas). Ce n’est qu’une proposition : corrigez-la dans **Libellé au pluriel** si elle ne convient pas. Elle
ne suit pas un renommage du libellé fait ensuite, et un type existant n’est jamais modifié. Le pluriel sert aux vues, aux étapes, aux
jalons et à la création d’un projet. Un préfixe invariable reste tel quel (« Avant-projet » → « Avant-projets »).

![Champ ajouté](images/studio-02-champ.webp)

**Champ calculé (formule)** : un éditeur guidé compose la formule (opérations, champs), signale les incohérences (par
exemple multiplier un texte) et montre un **aperçu** avec des valeurs d’exemple.

![Formule et aperçu](images/studio-09-formule.webp)

**Onglet « Analyses »** : dans le même onglet, la case **« Onglet « Analyses » dans les projets de cette méthode »** donne aux projets de
la méthode la rubrique « Analyses » (SWOT, Ishikawa, Pareto, matrice de décision ; voir le chapitre 6, « Analyses du projet »). Elle est utile
pour une méthode complète et peut alourdir une méthode simple. La **copie** d’une méthode prête à l’emploi garde l’onglet : la case y
arrive cochée ; décochez-la si les projets de la copie n’en ont pas besoin. La copie d’une autre méthode reprend la case telle quelle.

**Présentation** : un nombre peut s’écrire comme un **montant**, un **pourcentage**, une **note** en étoiles ou un **avancement**
en barre, avec son **unité** et son nombre de **décimales montrées**. Un texte court peut être une **adresse électronique** ou un
**téléphone** : une saisie qui n’en a pas la forme est refusée. La présentation ne change pas la valeur enregistrée.

### Plusieurs personnes

Le type de champ **Plusieurs personnes** cite des participants, des contributeurs ou des valideurs. Les noms viennent de la liste des
personnes : renommer ou fusionner une fiche les met à jour. Une personne citée sur une action la retrouve dans **Mon travail**.

Le **responsable** reste un champ **Personne** : une seule personne répond de l’élément. La charge et le coût ne comptent que lui.

Une liste et un Kanban se **regroupent** par ce champ : l’élément paraît sous chaque personne citée. Glisser une carte d’une personne à
l’autre échange ces deux noms et garde les autres. La frise du **Planning** se regroupe de la même façon, à l’écran et dans son PDF.

### Totaux sur les éléments liés

L’onglet **Totaux** d’un type compte ou additionne les éléments reliés à chaque élément. Exemple : le budget des actions d’un lot.

1. Écrivez le **Nom du nouveau total**, puis **Ajouter le total**.
2. Choisissez le **Calcul** : nombre d’éléments, somme, moyenne, plus petite ou plus grande valeur, part terminée.
3. Choisissez les **Éléments comptés**, comment ils sont **reliés**, et le **Champ à lire**.
4. **Compter seulement certains éléments** ajoute une condition, par exemple un statut.

Le total se met à jour tout seul. Il se lit dans la fiche, et devient une colonne à choisir dans l’onglet **Vues**. Les éléments
annulés ne comptent pas. Un total ne peut pas servir dans une formule.

Un modèle de document peut aussi le reprendre : choisissez-le parmi les données du document, ou comme colonne d’une liste. Le document
écrit la valeur du jour. La changer dans le fichier ne change aucune donnée.

### Champs affichés ou obligatoires dans certains cas

- **Afficher seulement dans certains cas** : le champ n’apparaît que si la condition est vraie (« Domaine est égal à Matériel »).
  Un champ déjà rempli reste affiché : rien n’est jamais effacé.
- **Obligatoire seulement dans certains cas** : le champ est exigé quand la condition est vraie et que le champ est affiché.
- **Choix proposés selon** : les choix d’une liste dépendent d’une autre liste (« Domaine », puis « Cause »). Cochez, pour chaque
  choix, les cas où il est proposé ; sans case cochée, il l’est toujours. Changer la première liste vide la seconde si le choix ne va plus.
- **Ne plus proposer** une option : elle disparaît des nouvelles saisies. Les éléments qui la portent la gardent.

Ces réglages valent aussi pour les **champs du projet**. L’onglet **Simulation** signale une condition qui ne peut jamais être vraie.

### Formulaires en sections

**Organiser en sections** regroupe les champs d’un type en sections (repliables). Les champs non placés vont dans
« Autres informations ». Chaque section tient sur une ligne : un clic l’ouvre. L’aperçu du formulaire est affiché. Dans le projet, une section repliée s’ouvre d’elle-même
si un de ses champs est en erreur.

![Sections du formulaire](images/studio2-01-sections.webp)

La **fiche projet** s’organise de la même façon (onglet **Champs du projet**, « Mise en page de la fiche projet »).

![Sections de la fiche projet](images/ec10-01-studio.webp)

## Frise des étapes

Un brouillon de méthode s’ouvre sur la **Vue simple** : sa **frise des étapes**, la suite des étapes d’un projet, de gauche à
droite (de haut en bas dans une fenêtre étroite). Cliquez une étape, ou placez-vous dessus et appuyez sur **Entrée** : son panneau
s’affiche dessous (nom et couleur de l’étape, documents à fournir, réunions à tenir, points de validation, activités) et le curseur
se place sur son titre. **Échap** vous ramène à l’étape de la frise. Sous le panneau, la liste **Ce que vous pouvez adapter** mène
d’un clic aux champs du projet, aux types d’éléments et à leurs champs, aux statuts, aux vues, aux règles et au nom de la méthode.

En haut de l’éditeur, une barre reste à l’écran quand vous faites défiler la page : **Retour aux méthodes**, **Annuler**,
**Rétablir**, **Enregistrer le brouillon**, **Essayer ma méthode** et **Publier…**. Le menu **…**, au bout de la barre, garde **Archiver ce brouillon…**. **Annuler**
(Ctrl+Z) revient sur la dernière modification du brouillon, quelle qu’elle soit (une saisie, ou le retrait d’un champ, d’un statut,
d’un type, d’une vue, d’une règle, d’une étape) ; **Rétablir** (Ctrl+Y) la remet. Dans un champ de saisie, Ctrl+Z annule la frappe
de ce champ. Deux étapes qui portent le même nom sont signalées sous le nom de l’étape et dans les points à vérifier.

- **Ajouter une étape** : une étape neuve est ajoutée à la fin ; son nom est sélectionné, tapez le vôtre.
- **Renommer** : champ « Nom de l’étape » du panneau.
- **Déplacer** : boutons « Déplacer l’étape plus tôt » et « Déplacer l’étape plus tard », ou **Alt + flèches** sur l’étape, ou
  glisser-déposer. Le logiciel annonce « Étape déplacée en position 3 sur 4 ».
- **Dupliquer l’étape** : la copie suit l’étape d’origine, avec son contenu et sa propre clé interne.
- **Retirer l’étape…** : une confirmation liste ce qui cite l’étape (point de validation, éléments attendus, éléments de départ) et
  rappelle que les projets qui suivent une version publiée ne changent pas. Ses documents et réunions attendus passent à l’étape
  suivante, ou à la précédente si c’était la dernière. Juste après, **Annuler le retrait** remet l’étape à sa
  place.

Une étape neuve ou dupliquée (ajoutée par la frise ou par l’onglet « Étapes ») ne reprend **jamais** la clé interne d’une étape d’une
version antérieure de la méthode ni de la méthode dont elle est la copie, ni celle d’une étape retirée pendant votre session, ni une
clé que le brouillon cite encore : un projet qui suit une ancienne version garde ainsi le sens de ses étapes. Si la clé d’une étape
retirée a été reprise entre-temps, **Annuler le retrait** la remet quand même, sous une clé neuve, et le dit (ce qui la citait avant
ne lui est plus rattaché). Le nom court de la méthode ne se montre que dans les réglages avancés ; les problèmes de la méthode, eux, sont toujours listés en français en haut de l’éditeur, sans chemin technique (certains messages du noyau citent encore une clé interne ; voir « Vérifier et publier »). « Rétablir l’étape … de la version 1.0.0 » n’existe pas encore.

Juste sous la barre, une bascule : **Vue simple** ou **Réglages avancés** (elle remplace, depuis la version 0.9.1, les deux
replis « Plus d’options » puis « Réglages détaillés »). Les réglages avancés montrent les dix parties de la méthode, avec les
mêmes noms et le même contenu qu’avant, rangées en trois familles : **Contenu** (Général, Étapes, Champs du projet, Types
d’éléments, Statuts, Modules), **Règles et contrôles** (Règles de la méthode, Simulation) et **Affichage** (Vues, Tableau de bord).
Chaque partie longue montre une liste à gauche et une seule fiche à droite : dans « Étapes », une étape à la fois, puis « Clôture
du projet », « Rôles de projet » et « Durées des étapes » ; dans « Vues », une vue à la fois ; dans « Types d’éléments », un type
à la fois, en quatre parties (Champs, Identité et usages, Formulaire, Contrôles de cohérence). Un champ ou un prérequis de jalon
tient sur une ligne ; **Modifier** l’ouvre, **Replier** le referme, et un seul est ouvert à la fois. Un problème de la liste en
haut de l’éditeur ouvre de lui-même la bonne partie, la bonne fiche et le bon champ. L’onglet « Étapes » règle toujours
les prérequis des jalons ; le bouton « Ouvrir les réglages de l’étape » y mène directement. Un seul mot par chose : une **étape**
est une grande étape de la méthode (la frise, l’onglet « Étapes », le jalon) ; un **statut** est l’état d’une carte ou d’un élément
(l’onglet « Statuts » en règle la liste). Déplacer une carte dans un tableau ne change jamais son statut ni l’étape du projet.

## États et transitions (statuts)

Onglet **Statuts** : ajoutez des statuts (avec leur catégorie : à faire, en cours, terminé…), réordonnez-les, ajoutez
des transitions (**Depuis**, **Vers**) et, si besoin, des **conditions** (par exemple « Responsable est renseigné »).
Une transition peut exiger un commentaire ou autoriser une exception justifiée, et peut être **limitée à certains types**
quand plusieurs types partagent les mêmes statuts.

![Transition conditionnée](images/studio-03-transition.webp)

De nouveaux statuts peuvent partir d’un **modèle de départ** (par exemple « Rédaction et relecture ») : il est **copié**
dans la méthode puis librement modifiable. Ces modèles sont des propositions, pas des règles validées.

![Modèle de statuts copié](images/ec37-01-modele-copie.webp)

### Champs demandés et mises à jour automatiques

Dans une transition, **Champs demandés** choisit ce que la personne remplit au moment où elle change le statut (« Solution » pour
terminer). Cochez **Réponse obligatoire** pour refuser le passage sans réponse ; une exception justifiée n’en dispense pas. Une
condition de la transition peut porter sur un champ demandé : elle est jugée avec la réponse.

**Mises à jour automatiques** remplit des champs sans rien demander : une valeur, la date du jour, la personne qui change le statut,
ou rien (le champ est vidé). **Seulement s’il est vide** garde ce qui est déjà écrit. Le statut, les réponses et les mises à jour
sont enregistrés ensemble, avec une seule ligne dans l’historique.

### Conditions sur les éléments liés

Sous les conditions d’une transition, le bloc **Éléments liés** pose une règle sur *d’autres* éléments reliés à celui qui change
de statut. Exemple : pas de clôture d’une réunion tant qu’il reste une réserve bloquante ouverte. **Ajouter une condition
sur les éléments liés** puis :

- **Type d’élément lié** (réserve, action…, selon les types de votre méthode) ;
- **Relié par** : un lien (à choisir dans une liste, par exemple « Issu de la réunion ») ou un champ « référence » de l’élément lié ;
- **Règle** : « aucun élément ne doit être dans ces statuts », « au moins un nombre d’éléments » (**Nombre minimum**) ou « chaque
  élément a un champ renseigné » (**Champ à renseigner**) ;
- **Statuts des éléments liés** (aucun coché : tous) ;
- **Message d’explication** (« {n} » est remplacé par le nombre d’éléments concernés).

Quand la condition n’est pas remplie, la transition est refusée avec ce message ; si elle permet une exception justifiée, **Exception justifiée…**
reste possible avec une justification. Les types, statuts et genres de lien sont ceux de **votre** méthode : le noyau n’en
impose aucun.

## Contrôles et exceptions justifiées

Un **contrôle** empêche une saisie incohérente (par exemple « L’échéance ne peut pas précéder la date de début. ») ou
affiche une alerte au tableau de bord. Quand la méthode l’autorise, une transition bloquée peut être franchie par
**Exception justifiée…**, avec un motif obligatoire, inscrit à l’historique.

![Exception justifiée, inscrite à l’historique](images/10-derogation.webp)

## Points de validation

Dans le panneau d’une étape, la liste **Points de validation** règle ce qu’il faut décider avant de passer à l’étape suivante,
en plus du jalon de sortie. **Ajouter un point de validation** crée un point ; chaque point a un libellé, une description facultative,
des prérequis et l’un de **deux niveaux**, écrits en toutes lettres :

- **Pour information** : le point n’arrête rien. Il n’a pas d’exception justifiée (le réglage n’est même pas proposé).
- **Obligatoire** : l’étape ne se passe pas tant que le point n’est pas décidé. Le réglage **Exception justifiée permise** se
  fait **point par point** : il n’est montré que pour un point obligatoire.

Un point neuf est « Obligatoire ». **Monter**, **Descendre** et **Retirer** changent l’ordre ou enlèvent le point (le retrait
détache aussi ce qui le citait). Passer un point à « Pour information » est refusé, par une phrase qui nomme le document, tant
qu’un document obligatoire le demande ; la vérification avant publication refuse aussi cette combinaison. Tout se fait au clavier.

Pour chaque document attendu, la liste **Preuve exigée au jalon** choisit ce que le passage vérifie : **Déclaration simple** (par
défaut : un statut « fait » suffit, comme avant), **Pièce obligatoire**, **Version identifiée** ou **Visas nominatifs** ; pour les visas,
cochez les **rôles du projet** qui doivent viser et la **version visée** (la version courante ou la version validée). Une pièce ne se
dépose que sur une sorte de document ; des visas sans rôle, ou un rôle absent de la méthode, bloquent la publication. Le réglage ne
vaut que pour la version que vous publiez.

Sous les rôles et la version visée, la case **Un visa « Favorable avec réserves » ne suffit pas** demande un visa favorable sans
réserve : non cochée (par défaut, comme avant), un visa avec réserves fait preuve ; cochée, il ne la fait pas, et le chef de projet
voit le manque et l’endroit où agir. Un visa « Défavorable » ne fait jamais preuve. La case n’existe qu’au niveau **Visas nominatifs** ;
une méthode qui porterait ce réglage à un autre niveau est refusée à la vérification. Les méthodes fournies ne le portent pas
Un poste équipé d’une version plus ancienne de Project OS refuse une version de
méthode qui porte ce réglage.

Dès qu’un jalon a un rôle décideur (sortie d’étape dans l’onglet **Étapes** des réglages, point de validation ou clôture sous
**Décideurs attendus**), l’**Approbation** se choisit : **Rôle indicatif** (par défaut, comme avant) ou **Approbation réservée au rôle**,
avec les cases **Délégataires prévus** ; une approbation réservée sans décideur, ou un délégataire inconnu, en double ou égal au
décideur, bloque la publication, et retirer le décideur retire aussi ce réglage.
Les délégataires prévus d’un jalon réservé valent aussi pour le visa exigé du rôle décideur sur un document contrôlé à ce jalon :
pendant une absence déclarée du titulaire, le visa du délégataire nommé dans l’absence compte à sa place (chapitre 5, « Visa par
délégation au jalon »). Un jalon indicatif, ou un rôle de visa qui ne décide pas ce jalon, n’a aucun délégataire de visa.
Un jalon réservé sans aucun délégataire prévu est signalé « à vérifier » par l’essai de la méthode (« si le titulaire est absent,
personne ne pourra décider ») ; ce signalement ne bloque jamais la publication.

La **couleur de l’étape** se choisit dans une liste de huit couleurs nommées (Bleu, Vert, Orange, Rouge, Violet, Gris, Turquoise,
Rose) ou « Aucune » ; le nom est toujours écrit à côté de l’échantillon, jamais l’échantillon seul. Une couleur que la liste ne
connaît pas s’affiche « Couleur personnalisée ».

Poser un point ou une couleur n’oblige à rien : une méthode qui n’en a aucun garde sa forme d’avant, et les projets existants ne
changent pas. La décision des points, côté projet, est décrite au chapitre 5 (Étapes et jalons).

## Règles de la méthode : comparer un nombre ou une date

Les règles de la méthode « Si… alors… » sont décrites au chapitre 5 (« Règles de la méthode »). Dans la ligne **Si**, la liste
**Comparaison** dépend du type de la question choisie :

- une question **nombre** : « est », « est inférieur à », « est inférieur ou égal à », « est supérieur à », « est supérieur ou égal à » ;
  la valeur se saisit à la française (« 40 000 », « 12,5 ») et s’enregistre comme un nombre ; la ligne **En clair** l’écrit « 40 000 » ;
- une question **date** : « est », « est avant le », « est au plus tard le », « est après le », « est au plus tôt le », avec un champ
  date ; la ligne **En clair** écrit la date JJ/MM/AAAA ;
- une question **à liste** d’au moins trois choix : « est » et « au moins » ; toute autre question : « est » ;
- toutes les questions : « est renseigné » et « n’est pas renseigné », sans valeur à donner. Une case à cocher se compare à Oui ou Non.

**Sans réponse** à la question, une comparaison (« inférieur », « supérieur », « avant », « après »…) est **fausse** : la règle ne
s’applique pas tant que la réponse manque. L’écran le redit sous la règle. Si le type de la question change après coup (un nombre
devenu un texte), la comparaison reste affichée et une phrase sous la règle dit qu’elle ne s’applique pas ; rien ne bloque.
Exemple : « Si « Montant estimé » est inférieur à « 40 000 », alors « Délibération budgétaire » est retiré » : à 20 000 la délibération
est retirée ; à 40 000, à 60 000 ou sans réponse, elle reste demandée.

## Vues et tableau de bord

Onglet **Vues** : ajoutez des vues (liste, Kanban, planning, calendrier), choisissez les types et les colonnes. Quand une
vue Kanban n’affiche que des types sans statuts, une remarque rappelle que c’est un **tableau libre** : la méthode ne fixe
pas de statuts pour ces cartes. Dans tous les projets, les colonnes du tableau sont à la personne qui l’utilise, et déplacer une
carte ne change jamais son statut ni ne la termine.

Sous **À l’ouverture**, choisissez le point de départ d’une vue :

- **Montrer seulement certains éléments** : par exemple une vue « Risques forts » où la criticité vaut « Forte ». Un élément
  ajouté depuis cette vue reçoit la valeur demandée. Un encart du tableau de bord qui liste la vue suit la même condition.
- **Montrer seulement une période** : par exemple « Échéance, dans les 30 prochains jours », avec ou sans les retards. La période suit
  le jour où la vue est ouverte. Elle s’ajoute à la condition. Un élément sans cette date n’y figure pas.
- **Trier par**, **Regrouper par** et **Masquer les éléments terminés ou annulés**, pour une liste.
- **Lignes du tableau**, pour un Kanban.

Chacun garde la main dans son projet : voir [Travailler dans la liste](04-projets-vues.md#travailler-dans-la-liste).

Onglet **Tableau de bord** : **Composer le tableau de bord** (encarts à ajouter, retirer, ordonner ; liste d’une vue
filtrée par état).

![Tableau de bord composé](images/ec13-01-studio.webp)

## Modules

Onglet **Modules** : Risques, Budget et charge, Réunions. Chaque module est « Non configuré » par défaut. **Partir de
l’exemple recommandé** remplit des valeurs marquées « Valeurs d’exemple non validées » : ce sont des exemples, à
adapter. Les seuils incohérents sont refusés.

![Module Risques](images/studio2-03-risques.webp)

### Sections de compte rendu qui listent des éléments

Dans le bloc **Réunions**, chaque type de réunion a ses **Sections du compte rendu**. Pour une section, la **Nature**
« Liste d’éléments d’un type » fait lister dans le compte rendu les éléments d’un type de votre méthode. Réglez :

- **Type d’élément listé** ;
- **Statuts retenus** (aucun coché : tous les statuts) ;
- **Champs affichés dans la ligne du compte rendu** : ceux que vous cochez sont ajoutés à la ligne de chaque élément, avec leur libellé ;
- **Genre de lien** (facultatif) : vide, la section reprend les éléments de l’ordre du jour de la réunion ; sinon, ceux reliés par ce genre de lien.

Changer le type remet à zéro les statuts et champs choisis. Une section de cette nature sans type est refusée.
Les éléments saisis en séance (chapitre [Réunions](09-reunions-enregistrements.md)) rejoignent l’ordre du jour et donc ces listes.

## Simuler

Onglet **Simulation** : l’application signale les statuts inaccessibles, les impasses, les conditions impossibles. Le
simulateur interactif montre, pour un exemple, quelles transitions sont autorisées ou bloquées et pourquoi.
Les constatations de gravité « Information » (par exemple « Tableau libre ») n’empêchent jamais la publication.

![Simulation](images/studio-04-simulation.webp)

### Essayer ma méthode

**Essayer ma méthode** (en haut de l’éditeur d’un brouillon) ouvre un **projet d’essai** : il n’existe qu’à l’écran, rien
n’est enregistré, aucun projet n’est créé, et fermer la fenêtre fait tout disparaître. Il travaille sur la définition
affichée, enregistrée ou non. Vous y ajoutez des cartes, vous les faites passer d’un
statut à l’autre, vous voyez les passages refusés avec **la raison que donne le logiciel lui-même** (commentaire obligatoire,
exception justifiée, condition non remplie), les compteurs (terminées, abandonnées, ouvertes, en retard, bloquées, cartes par
colonne) et, pour un tableau libre, vous créez des colonnes et vous y placez les cartes (seul le nombre de cartes par colonne
est compté).

L’essai joue **les mêmes règles que le logiciel pour les passages, les champs, les contrôles du type et les colonnes
libres** : **il ne montre
pas** : les étapes et jalons, les modules, les liens entre éléments et les conditions sur les éléments liés (l’écran dit « n’est pas essayée ici »), les rappels, les actions automatiques à la clôture, les vues Planning et Calendrier ; son tableau est
simplifié (pas de glisser, pas d’ordre manuel ; il range les cartes par statut pour montrer les passages ; dans un vrai
projet, déplacer une carte change son statut, sauf si le projet choisit des colonnes libres). Les raisons de refus d’un passage
sont celles du moteur partagé, dans les mêmes mots que les autres textes de « Méthodes » (« élément », « statuts »). L’onglet
**Simulation**, dans les réglages avancés, reste utile pour les alertes de la méthode ; chacun renvoie à l’autre.

Dans l’onglet **Scénarios**, chaque point de validation dit aussi le **rôle qui décide** (« non précisé par la méthode » s’il
n’y en a pas), et la section **Indicateurs de ce projet** dit, pour chaque indicateur du portefeuille, s’il sera calculable ou
« non applicable » avec la raison (le projet est alors exclu des totaux, jamais compté comme zéro) ; pour chaque encart du tableau
de bord, s’il sera calculable ou s’il restera affiché vide ou à 0, car le tableau de bord du projet montre toujours ses encarts.
Ils dépendent de la méthode et non des réponses.

## Publier et versionner

**Enregistrer le brouillon**, puis **Publier…** : la fenêtre de publication dit en clair que la publication est
**irréversible** : une fois publiée, la version ne peut plus être modifiée ; pour la faire évoluer, vous créez une nouvelle
version, et vos projets actuels ne changent pas. Un champ **Note de version (facultatif)** permet de dire ce qui change : elle
est montrée sur la page de la version, avec le nom de la personne qui a publié et la date, et ne peut plus être modifiée. Elle affiche aussi la simulation et l’**impact sur les modèles de documents** (une correspondance cassée
demande une confirmation explicite). Si vous n’avez pas encore essayé la méthode **telle qu’elle est maintenant**, un rappel le
dit avec **Essayer d’abord** (il ferme cette fenêtre et ouvre l’essai) : il revient dès que vous modifiez la méthode après
l’essai, et il ne bloque jamais la publication.

### Vérifier et publier

En haut de l’éditeur, la zone **Validation de la méthode** donne une seule liste, avec un seul comptage : « **6 problèmes
détectés : 1 bloquant, 5 à vérifier** » (« 1 problème détecté » au singulier). Chaque ligne commence par une croix et **Bloquant** ou
un triangle et **À vérifier** (l’icône n’est pas lue par un lecteur d’écran : le mot dit la même chose), puis la phrase, puis un bouton qui
mène à l’élément : **Aller à l’étape**, **Aller au document**, **Aller à l’élément**. Un clic met cet élément au point
(clavier : Tab jusqu’au bouton, Entrée). Quand il y a des problèmes, le bouton **Vérifier la méthode (6 problèmes)** de l’en-tête de l’éditeur mène à cette liste et lui donne le focus. L’onglet **Simulation** emploie les mêmes mots (**Bloquant**, **À vérifier**, **Information**). Aucun chemin technique n’est affiché, et les messages de validation sont en
français (ceux de l’enregistrement refusé aussi). Limite : certains messages du noyau citent encore une clé interne, par
exemple « Colonne inconnue : responsable. » ou « Le contrôle « r1 » utilise un champ inconnu : charge_test. ». Dans la zone de validation de l’éditeur, la phrase « Validation : aucune erreur bloquante. » n’apparaît que sans aucun
problème (la fenêtre de publication, elle, la montre dès qu’aucun problème n’est bloquant, au-dessus des points à vérifier) ; avec des points à vérifier, seule la phrase de comptage (« 1 problème détecté : 0 bloquant, 1 à vérifier ») est
affichée. Quand deux problèmes ont le même texte, une précision les distingue : « (étape 2) », « (type 2, champ 1) », sinon
« (1 sur 2) » ; la même précision se lit dans l’onglet Simulation, l’onglet Modules et la fenêtre de publication.

- **Bloquant** : la méthode ne peut pas être publiée (erreur de structure, configuration d’un module invalide, condition de
  jalon qui ne peut jamais être remplie, contrôle bloquant jamais satisfait).
- **À vérifier** : un point probable de défaut (alerte de simulation) ; il n’empêche pas de publier.

Dans la fenêtre de publication, le bouton dit ce qui reste à vérifier : **Publier définitivement la version 1.0.0** quand il
n’y a rien, **Publier définitivement la version 1.0.0 malgré 5 points à vérifier** (ou « malgré 1 point à vérifier ») sinon.
Il remplace l’ancienne case « J’ai pris connaissance… » : cliquer le bouton vaut confirmation. S’il y a un bloquant, le
bouton est désactivé et la phrase **Corrigez le problème bloquant avant de publier.** apparaît, suivie de la liste des
bloquants : chaque ligne a son propre **Voir le problème** ; la fenêtre se ferme et l’élément de cette ligne est mis au point. Un brouillon qui a une erreur de structure (un nom vide, par exemple) ne
s’enregistre pas : corrigez-le d’abord.

**Retour aux méthodes** (anciennement « Retour au catalogue ») quitte l’éditeur ; avec des modifications non enregistrées,
une confirmation demande si l’on quitte sans enregistrer. **Fermer la fenêtre** de l’application avec un brouillon modifié
ouvre un dialogue à trois choix : **Enregistrer** (la fenêtre se ferme seulement si l’enregistrement réussit ; sinon le dialogue se ferme, la fenêtre reste ouverte et l’erreur s’affiche dans l’éditeur), **Quitter sans enregistrer** (le brouillon
enregistré reste tel qu’il était) ou **Annuler** (on reste) ; pendant l’enregistrement, les trois boutons sont grisés et Échap, la croix ou un clic à côté ne ferment pas le dialogue. Après **Annuler** ou Échap, le focus revient au champ que vous aviez quitté. Rien n’est jamais enregistré automatiquement. Après un arrêt brutal, le brouillon en cours est proposé à la réouverture : **Reprendre ce brouillon** remet vos modifications à l’écran, à enregistrer. Sans modification,
la fenêtre se ferme directement. Les autres formulaires gardés (les fiches, l’assistant « Nouveau projet »…) posent la même question à la fermeture de la fenêtre, dans un autre dialogue, « Quitter sans enregistrer ? », avec
d’autres boutons : **Continuer la saisie**, **Abandonner les modifications** et, si chaque saisie sait s’enregistrer, **Enregistrer et fermer**. Les libellés
diffèrent donc de ceux du Studio (Enregistrer, Quitter sans enregistrer, Annuler).

**Archiver un brouillon** : un seul geste, un seul libellé : **Archiver** dans le tableau « Toutes les versions » (sous « Plus d’options » ; après une confirmation : « Archiver le
brouillon « … » v1.0.0 ? Il quitte la liste des méthodes ; rien n’est effacé : vous pourrez le restaurer depuis « Brouillons
archivés ». Les versions publiées ne sont pas touchées. »), **Archiver ce brouillon…** dans le menu **…** de l’éditeur (une fenêtre avec un
**Motif (facultatif)**) et dans l’essai (confirmation simple, sans motif). Une version publiée ne s’archive pas ainsi (voir plus bas).

Si le brouillon a été enregistré ailleurs depuis que vous l’avez ouvert, **Enregistrer le brouillon** et **Publier…**
n’écrasent ni ne publient rien : la fenêtre **Brouillon modifié ailleurs** propose **Garder la mienne** (vos
modifications remplacent l’autre version), **Prendre l’autre version** (vos modifications non enregistrées sont
abandonnées), **Copier la mienne dans un nouveau brouillon** (vos modifications vont dans la version suivante de la
méthode ; le brouillon ouvert reprend l’autre version) ou **Décider plus tard** (vos modifications restent à l’écran ; le
choix revient au prochain enregistrement). C’est une protection : sur un même poste, aucun parcours ne modifie
aujourd’hui un brouillon pendant qu’il est ouvert.

![Impact avant publication](images/studio2-04-impact.webp)

Après publication, les projets existants **restent sur leur version**. Une nouvelle version n’affecte que les
nouveaux projets, ou ceux que vous faites changer de version.

![Versions et projets](images/studio-07-versions.webp)

### Versions : archiver et restaurer

- **Archiver une version** : sur la page d’une version publiée, **Archiver la version 1.0.0…** demande un **motif** obligatoire. La version n’est plus proposée pour les nouveaux projets ni comme
  cible d’un changement de version ; son contenu ne change pas, et les projets qui l’utilisent continuent. La page montre
  « Archivée le … par … : motif ». **Restaurer** la rend de nouveau proposée.
- **Version actuelle · Brouillon** : la page d’une version rappelle la dernière version publiée et le brouillon en cours.
- **Liste « Versions »** : quand la méthode a plusieurs versions, la page les liste — les brouillons d’abord
  (« 2.2.0 · Brouillon », **Ouvrir le brouillon**), puis les versions de la plus récente à la plus ancienne (« 2.1.0 · Publiée »,
  « 1.0.0 · Archivée le … par … : motif ») — avec **Ouvrir** pour les autres versions et **Restaurer** pour une autre version
  archivée. C’est par elle qu’on rejoint le brouillon d’une méthode déjà publiée.
- **Brouillons archivés** : un brouillon archivé n’est jamais effacé. La section repliée **Brouillons archivés (n)**, dans la
  galerie et sur la page d’une méthode, annonce où il sera rendu : « Il sera restauré en version 2.3.0. » Si cette version
  existe déjà, ou si une version plus récente a été publiée, il prend la mineure suivante : « Il sera restauré en version 2.4.0 :
  la version 2.3.0 existe déjà. » La place d’un brouillon archivé est libérée : on peut recréer ou importer la même version.
- **Une méthode dont le brouillon est archivé** garde son nom court réservé : créer une nouvelle méthode du même nom donne un
  nom court libre (par exemple `…_2`), sans erreur ; un nom court **saisi à la main** qui est celui d’un brouillon archivé est
  refusé (« Ce nom court est déjà pris par un brouillon archivé : restaurez-le depuis « Brouillons archivés », ou choisissez un
  autre nom court ») : changez aussi le nom court, il ne suit plus le nom une fois saisi.
- **Journal** : **Archivage** et **Restauration** (versions et brouillons) et **Brouillon archivé** sont inscrits ; les anciennes
  lignes « Dépréciation », « Remise en service » et « Brouillon supprimé » ne changent pas.
- **Mise à jour à sens unique** : la première ouverture d’un Espace de travail avec cette version ajoute la table des brouillons archivés.
  Une sauvegarde automatique est faite avant. Un Espace de travail mis à jour ne se rouvre plus avec la version précédente (seul retour : la
  copie faite avant, au prix du travail fait depuis), et un fichier du projet fabriqué par un poste à jour est refusé par un
  poste plus ancien (« version plus récente de Project OS que la vôtre »).

![Version archivée](images/studio-04-depreciation.webp)

## Imprimer la fiche d’une méthode

**Fiche à imprimer…**, sur la page d’une version, écrit un PDF ou un classeur Excel. Il dit les étapes, les documents et réunions
attendus, les règles, les statuts, les champs et les vues. Il se lit sans Project OS.

## Partager une méthode ou des éléments

- **Méthode entière** : **Exporter la version…** (sous « Plus » d’une carte) ou **Exporter…** (page d’une version) produit un
  fichier (`.json`) ; **Importer un fichier** (bandeau « Créer une méthode ») dans un autre Espace de travail ouvre la fenêtre « Importer
  un fichier de méthode », qui montre un aperçu. Une méthode déjà présente n’est jamais remplacée en silence.
- **Le fichier porte le nom de la personne qui exporte**, avec la date et le nom du logiciel ; **Exporter sans mon nom** le laisse
  vide. Un nom écrit dans la méthode elle-même (description, textes) y reste.
- **Signer avec la clé de ce poste** permet à la personne qui importe de vérifier de quel poste vient le fichier. Si la case
  est grisée parce que la version est dans l’ancien format (méthodes fournies ou prêtes à l’emploi, versions publiées avant
  la 0.9.1, anciens fichiers importés), cliquez sur **Préparer pour la signature…** : Project OS crée en brouillon une nouvelle
  version, ou une copie pour une méthode fournie ou prête à l’emploi, avec le même contenu. Publiez-la, puis exportez-la : la case est disponible. La version d’origine et les projets qui la
  suivent ne changent pas.
- **Avant d’importer, l’aperçu dit « Ce qui change »** par rapport à la version précédente de la même méthode, et rien n’est écrit
  tant que vous n’avez pas validé. Un fichier d’une méthode au format 2 garde aussi son origine (la note de version, « À quels
  projets », la filiation) : s’il vient de la même méthode que celle de l’Espace de travail, il s’ajoute comme **nouvelle version** ; s’il vient
  d’une autre méthode qui porte le même nom court, la fenêtre demande un autre nom court. Un modèle de document que la méthode attend et qui
  n’est pas dans l’Espace de travail est signalé « à vérifier » ; un modèle qui n’a pas le contenu attendu bloque l’import.
- **Fichier refusé** : « Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié. » ; ou, pour un fichier
  d’une version plus récente de Project OS : « Cette méthode a été créée par une version plus récente de Project OS : mettez Project
  OS à jour pour l’importer. Rien n’a été modifié. » Une ligne est ajoutée au journal technique du poste (jamais le nom ni le chemin
  du fichier).

![Aperçu de l’import d’un fichier de méthode](images/studio-08-apercu-import.webp)

- **Éléments réutilisables** (bouton **Éléments réutilisables** sous **Autres gestes**, en bas de la page **Méthodes**) : partagez seulement des statuts ou des formulaires. **Créer un
  ensemble…** depuis une méthode, **Exporter…**, puis **Importer un ensemble…** ailleurs ; au Studio, « Insérer un formulaire
  (ou des statuts) depuis un ensemble d’éléments réutilisables » montre ce que fera l’insertion avant de l’appliquer.

![Insertion d’un formulaire depuis des éléments réutilisables](images/packs-03-insertion-formulaire.webp)

## Passer un projet à une nouvelle version

Dans le projet, rubrique **Fiche projet**, **Examiner le passage à la version …** présente l’impact : nouveaux champs, statuts à
faire correspondre, valeurs perdues à confirmer, usages retirés (les éléments sont conservés), modèles de documents
à revoir. **Ce qui ne servira plus** nomme les automatismes que la nouvelle version arrête, et les tableaux ajoutés au projet dont le
type d’élément n’existe plus. Rien n’est supprimé.

![Impact d’un changement de version](images/11-migration-impact.webp)

**Passer à la version …** applique le changement, avec un instantané. **Annuler le changement de version** revient en arrière
tant que le projet n’a pas été modifié depuis. Les personnes reviennent sous leur nom d’aujourd’hui. Une personne retirée de la liste
entre-temps y revient aussi ; la fenêtre le dit avant.

**Un champ qui change de type** garde ses valeurs quand rien ne se perd :

- un choix vers **Plusieurs choix**, et l’inverse s’il n’y a qu’un choix ;
- un nombre, une date, un oui/non ou un choix vers un texte : « 3,5 », « 24/12/2026 », « Oui », le nom du choix ;
- un texte vers un nombre ou une date, s’il est écrit exactement ainsi : « 1 250,5 », « 24/12/2026 » (jour, puis mois) ;
- un texte vers un choix, s’il porte exactement son nom ;
- un texte vers une ou plusieurs personnes, et l’inverse.

Tout le reste est listé sous **Valeurs qui seront retirées**, et attend votre accord. Par exemple, « 007 » ne devient pas 7.

**Un type d’élément retiré** bloque le changement tant que des éléments l’utilisent, même dans **Éléments supprimés**. La fenêtre dit
combien y sont : supprimez-les définitivement, puis recommencez.

### Passer plusieurs projets ensemble

Sur la page d’une version, le bloc **Projets** dit quels projets suivent la méthode, et dans quelle version. **Passer des
projets à la version …** examine ceux qui sont en retard. Un projet **Prêt à passer** change de version avec les autres ;
la fenêtre dit ce qui changera pour lui, automatismes arrêtés compris. Un projet qui demande un choix (un statut à remplacer, une valeur à perdre) s’ouvre
avec **Ouvrir**, et vous choisissez dans sa fiche.

### Passer à une copie de sa méthode

Un projet peut passer à une **copie** de sa méthode faite dans l’Espace de travail (par exemple une copie de la Méthode simple
retouchée pour votre organisation). Dans **Fiche projet**, la section **Changer pour une copie de cette méthode** liste
les copies qui en descendent, même par copies successives ; **Examiner le passage à « … »** montre le même impact
qu’un changement de version, puis **Passer à « … »** l’applique. Les éléments, leurs valeurs et leur historique sont gardés ;
l’historique des changements de version nomme les deux méthodes. **Annuler le changement de version** rend la méthode, la version et l’étape
d’origine tant que rien n’a changé. Si vous aviez personnalisé le tableau de bord de la méthode d’origine et
qu’aucun projet n’utilise encore la copie, votre disposition est reprise pour la copie (l’examen l’annonce ; vos projets de
la méthode d’origine gardent la leur) et un bandeau invite à la revoir ; une annulation du passage ne la retire pas
(**Revenir à la méthode** dans le tableau de bord le fait). Un projet ne passe jamais à une méthode sans lien avec la sienne, ni de la copie
vers la méthode d’origine autrement que par cette annulation. Limites : les modèles de documents de l’ancienne méthode
ne servent plus au projet (l’écran le dit) ; une copie importée d’un autre Espace de travail n’est pas proposée.

### Estimation à trois points et type Jalon

Dans un brouillon de méthode, onglet **Types d’éléments**, l’encart **Estimation à trois points** ajoute à un type de
votre choix :

- trois champs nombre à saisir : **Optimiste**, **Probable** et **Pessimiste** ;
- deux champs calculés : **Charge estimée** = (optimiste + 4 × probable + pessimiste) ÷ 6, arrondie à l’unité, et
  **Écart type** = (pessimiste − optimiste) ÷ 6, à un chiffre après la virgule ;
- deux contrôles bloquants : optimiste ≤ probable, et probable ≤ pessimiste (si les deux ordres sont faux, les deux phrases
  s’affichent). Ils ne s’appliquent que si les trois valeurs sont saisies : une carte sans estimation, ou avec une ou deux
  valeurs seulement, s’enregistre. Chacun s’ouvre et se modifie dans le constructeur simple des contrôles, comme les autres.

Exemple : 2, 4 et 12 donnent une charge estimée de 5 et un écart type de 1,7.

Si la méthode a un bloc de charge pour ce type (**Budget et charge**), une case, décochée au départ, propose de prendre
**Charge estimée** comme champ de charge. Un champ de charge calculé ne se saisit plus à la main : la charge du type est
alors toujours la charge estimée. L’ancien champ de charge reste dans le type (retirez-le vous-même si vous n’en voulez
plus). L’unité du bloc de charge est rappelée dans l’aide de chaque champ.

Un type qui porte déjà une estimation à trois points (une règle « estimation_trois_points… ») ne peut pas la recevoir une seconde
fois : l’encart le dit et le bouton reste grisé.

Tout reste dans la méthode : les champs, la formule et les contrôles se modifient ensuite comme les autres, et rien n’est
enregistré avant **Enregistrer le brouillon**. Les méthodes fournies ne contiennent pas l’estimation : appliquez l’encart à
votre copie. Limite : la fiche affiche l’écart type avec un point décimal (« 1.7 »),
comme tout champ calculé aujourd’hui.

Dans le même onglet, l’encart **Type Jalon** ajoute un type « Jalon » : un point de repère daté du projet, avec un titre,
un champ **Date**, un **Responsable** facultatif et ses propres statuts, **Prévu** (à faire) et **Atteint** (terminé).
Cochez les vues qui montreront les jalons : la frise (**Planning**) et le **Calendrier** sont cochés d’office, les autres
non. Le type, ses statuts et ses champs se modifient ensuite comme les autres.

Dans le projet :

- la frise dessine un jalon comme un **point** (losange) à sa date ; son nom pour les lecteurs d’écran dit « …, jalon le
  12 mars 2027 » ;
- le calendrier écrit **Jalon** devant sa référence ;
- le tableau de bord montre le **prochain jalon** prévu (au lieu de « La méthode du projet ne définit pas de jalons ») ;
  dans une méthode à étapes, cet encart reste celui du jalon de l’étape en cours ;
- les rappels le placent dans le groupe **Jalons** quand sa date approche ou est dépassée ; il ne figure ni parmi les
  échéances proches, ni parmi les rappels des cartes du Kanban.

Seuls les types qui portent le trait « jalon » sont dessinés ainsi : une réunion ou une décision datée reste une barre,
sans le mot « Jalon ». Les jalons d’étape (décisions de passage d’une étape à la suivante) ne changent pas. Limites :
l’export PDF de la frise dessine encore un jalon comme une barre d’un jour ; si l’élément de ce type a aussi un début et une
échéance, la frise le place au milieu de cette période (le losange est centré sur la barre) alors que son nom accessible et
son infobulle donnent l’échéance : pour un jalon, ne renseignez que la date.

## Exemple : un jalon budgétaire et une consultation

Claire, cheffe de projet, est aussi l’autrice de la méthode « Aménagement de quartier » 1.0.0 (quatre étapes : Cadrage, Études,
Travaux, Réception). Deux projets la suivent : « Square des Tilleuls » et « Rue des Écoles ». Elle prépare une version 1.1.0, sans
rien programmer, puis la donne au seul premier projet. Dans la 1.0.0, onglet **Champs du projet**, la fiche porte « Montant
estimé » (nombre) ; chaque projet y répond à sa création (60 000 pour le square, 20 000 pour la rue).

1. **Méthodes**, bouton **Nouvelle version** de la ligne « Aménagement de quartier » v1.0.0, puis **Créer le brouillon** : la 1.1.0
   est un brouillon, la 1.0.0 ne bouge pas.
2. **Types d’éléments** : « Contribution » dans **Nouveau type d’élément**, puis **Ajouter le type** ; le libellé au pluriel « Contributions » est proposé. Puis trois champs :
   « Canal » (liste), « Date » (date) et « Avis » (texte long). Onglet **Vues** : une vue « Contributions » qui n’affiche que ce
   type.
3. Frise des étapes : **Ajouter une étape**, nommée « Consultation », puis **Déplacer l’étape plus tôt** jusqu’à la deuxième place.
   Placez une étape nouvelle après l’étape où en sont vos projets : rien de nouveau ne reste alors derrière eux au changement de version.
   Dans son panneau, **Ajouter une réunion** « Réunion publique », facultative. Si la méthode n’a pas encore de sorte « réunion »,
   l’écran le dit ; à côté, **Ajouter le type « Réunion »** ajoute au brouillon le type « Réunion » (pluriel « Réunions », usage
   « Réunion », statuts « À faire », « En cours », « Terminé »), puis la réunion demandée, et l’écran dit « Type « Réunion » ajouté au
   brouillon (usage « Réunion ») ». Si un type nommé « Réunion » existe déjà sans cet usage, aucun second type n’est ajouté : cochez
   son usage « Réunion » dans **Types d’éléments**.
4. **Réglages avancés**, partie **Étapes**, fiche **Rôles de projet** : **Ajouter le rôle** « Responsable du budget », puis « Suppléant ».
5. Panneau de l’étape « Cadrage » : **Ajouter un point de validation** « Arbitrage budgétaire ». Choisissez son **Rôle décideur**
   (« Responsable du budget »), puis **Approbation réservée au rôle** et le délégataire prévu « Suppléant ». Sans décideur,
   l’approbation réservée n’est pas proposée ; retirer le décideur retire aussi la réservation.
6. Même panneau : **Ajouter un document** « Délibération budgétaire », obligatoire, demandé pour « Arbitrage budgétaire », avec la
   preuve **Visas nominatifs** et la case du rôle « Responsable du budget ». Tant qu’aucun rôle n’est coché, la validation compte
   un problème bloquant : **Publier…** ouvre la fenêtre, mais **Publier définitivement** reste grisé.
7. Onglet **Règles de la méthode** : la règle « Petit montant ». Question « Montant estimé », comparaison « est inférieur à »,
   valeur « 40 000 » : si le montant est inférieur à 40 000, alors « Arbitrage budgétaire » est retiré et « Délibération
   budgétaire » est retiré. Sans réponse, ou à 40 000 tout juste, la règle ne s’applique pas.
8. Onglet **Tableau de bord** : **Composer le tableau de bord**, puis l’encart **Liste de la vue « Contributions »**.
9. **Essayer ma méthode** : un scénario à 20 000, un autre à 60 000. Le point et la délibération n’apparaissent que dans le second,
   avec le rôle qui décide. Rien n’est écrit.
10. **Publier…**, puis, dans « Square des Tilleuls » seul, **Fiche projet**, **Examiner le passage à la version 1.1.0** et **Passer à
    la version 1.1.0**. « Rue des Écoles » reste en 1.0.0, sans le point ni le type « Contribution ».

Dans « Square des Tilleuls », rubrique **Étapes et jalons** : Claire écrit Marie Martin pour « Responsable du budget » et Luc Petit
pour « Suppléant » (**Enregistrer** sur chaque ligne). Elle crée la délibération depuis sa ligne (**Créer ce document**), y dépose
la version 1 et la passe à « Terminé ». Tant que le visa manque, le point dit « visa de Marie Martin (« Responsable du budget »)
manquant sur la version 1 » et sa décision ne propose que « Refusé ». Dans la fiche de la délibération, elle ouvre un circuit de
visa, inscrit le visa reçu de Marie Martin avec sa source, puis valide le point. Sur un poste seul, la personne du poste décide ;
l’historique garde la décision.

Limites :

- une règle de la méthode ne vise qu’un point d’étape, jamais une sortie d’étape ni la clôture : le jalon budgétaire est donc un
  point d’étape ;
- aucun écran ne règle « ce point ne s’applique que si une règle l’ajoute » : la règle dit donc « est retiré » sous le seuil ;
- le jalon budgétaire est un document visé et une décision humaine : il ne lit pas les montants du module Budget.
