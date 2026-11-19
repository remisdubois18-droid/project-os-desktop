# 15. Communications

Cas d’usage : UC-23 à UC-25, UC-32. [Retour au sommaire](README.md)

**État (source : `STATUS.md`, commit `a7e7ec32`)** : livré par les chantiers COM-1a et COM-1b et reporté au tableau
d’état du dépôt aux lignes UC-23 à UC-25 et UC-32 (rien n’est annoncé ici comme terminé). Preuves : essais unitaires
et d’intégration ; parcours e2e `communications.spec.ts` sous Linux (presse-papiers lu côté principal) ; la réplication
des modèles entre deux postes n’est prouvée qu’en intégration (essai à deux postes en processus, aucun e2e, aucun essai
sur deux postes réels). Non vérifié : le collage dans Outlook, Teams et Word réels ; les 16 modèles standard sont des
brouillons à valider par le propriétaire.

## À quoi ça sert

L’onglet **Communications** d’un projet prépare des textes **prêts à copier** : point d’avancement, relance, alerte de
retard, alerte de risque, demande de décision, compte rendu. Vous choisissez un modèle, l’application remplit les valeurs
réelles du projet, vous cliquez sur **Copier**, puis vous collez dans votre messagerie, Teams ou Word.

L’application **n’envoie rien** et ne planifie rien : pas d’adresse, pas d’annuaire, aucune connexion à une messagerie.

## Modèles standard et modèles à vous

- **Modèle standard** → **Ajouter ce standard** copie un modèle dans le projet ; vous le modifiez ensuite librement. Les
  **16 standards** fournis sont génériques et **proposés à titre de brouillon** : ils ne sont pas une règle. Ce sont :
  Point d’avancement, Compte rendu de réunion, Demande de décision, Relance d’éléments en retard, Alerte de retard,
  Alerte de risque, Convocation de réunion, Ordre du jour, Demande d’information, Lancement de projet, Clôture d’étape,
  Clôture de projet, Bilan mensuel, Changement de planning, Escalade, Remerciements et fin de mission.
- **Nouvelle communication** crée un modèle vide. **Archiver** le retire de la liste (case **Afficher les archivées**).
- Un modèle = un **titre** (pour le retrouver), un **objet** et un **corps**. Dans le corps, `## ` devant une ligne fait un
  intertitre, `- ` une puce, et `{{nom}}` est remplacé par une valeur du projet. **Insérer une valeur** propose la liste.

Valeurs disponibles : projet, étape, date, auteur, avancement, retards, éléments bloqués, décisions attendues, prochaine
réunion, prochaine action, responsable, retards du responsable, risques ouverts, réunion, version et sections du compte rendu.

## Valeurs absentes

Une valeur qui n’existe pas (pas de réunion à venir, auteur inconnu, risques non configurés…) est écrite **« à compléter »**
dans le texte copié et signalée au-dessus de l’aperçu : l’application n’invente jamais de valeur. Une liste vide mais connue
(aucun retard) s’écrit « Aucun élément en retard. ».

## Relance et compte rendu

- **Relance** : choisissez le **Responsable à relancer** ; le texte reprend ses seuls éléments en retard.
- **Compte rendu** : choisissez la réunion ; le texte reprend la **dernière version publiée** du compte rendu, section par
  section, telle quelle. Ce module ne génère pas de compte rendu : publiez-le d’abord dans l’onglet Réunions.

## Choisir le format puis copier

| Format | Ce qui est copié |
|---|---|
| Texte brut | Le corps, intertitres en clair, puces « - » |
| Mail (objet + corps) | « Objet : … » puis le corps |
| Teams (Markdown simple) | Objet et intertitres en gras (`**…**`), puces « - » |
| Word (mise en forme riche) | Texte et HTML ensemble : intertitres, listes à puces, collage mis en forme dans Word |

La copie est faite par l’application elle-même (pas par la page). Le texte copié est celui de l’aperçu, enregistré ou non.

## Droits

Lire et copier les communications d’un projet demande de pouvoir **lire** le projet ; en créer, copier un standard, modifier
ou archiver demande le droit de **modification** du projet. Sans ce droit, les boutons d’écriture n’apparaissent pas.

## Parties prenantes et plan de communication

Chantier BAO-12. **État** : livré sur la branche du chantier, étape par étape ; rien n’est annoncé ici comme terminé tant que
l’intégration n’est pas vérifiée sur le produit assemblé. Preuves : essais unitaires, d’intégration et parcours e2e `bao12-*`.

L’onglet **Parties prenantes** d’un projet (groupe « Pilotage ») n’apparaît que si la **méthode du projet est configurée**
pour cela. Aucune méthode installée d’office ne l’est : c’est voulu. Pour la configurer : **Méthodes** → ouvrir un brouillon →
**Réglages détaillés** → **Types d’éléments** → bloc **Parties prenantes** → **Partir de l’exemple recommandé**. L’exemple
ajoute seulement ce qui manque (le type « Partie prenante », ses statuts, le champ « Personne », la configuration) et ne
remplace rien : une méthode « Management de projet » de la bibliothèque garde son type tel quel. C’est une proposition à
adapter, pas une règle.

### Registre et carte influence × intérêt

- **Nouvel élément : Partie prenante** fait d’abord **choisir la personne** dans la liste des personnes de l’espace (la même
  que celle des champs « personne » ; aucune autre liste de noms n’existe), puis propose son nom comme titre. Pour un groupe
  (« Riverains »), laissez la personne vide et écrivez le titre.
- Le **registre** liste chaque partie prenante : nom, personne, influence, intérêt, attentes, statut. Un clic ouvre la fiche.
- La **carte** est une grille : une ligne par niveau d’influence (du plus fort au plus faible), une colonne par niveau
  d’intérêt (du plus faible au plus fort). Chaque case écrit son libellé s’il y en a un, son nombre de parties prenantes et
  leur liste : rien n’est dit par la seule couleur, tout se parcourt au clavier. Une partie prenante **sans influence ou sans
  intérêt** n’est pas placée : elle est listée sous la carte, avec la raison.
- **Aucune coordonnée** : l’exemple ne prévoit ni courriel, ni téléphone, ni organisme (décision en attente du propriétaire).
- L’influence, l’intérêt et les attentes sont des **appréciations sur des personnes** : n’écrivez que ce qui sert le projet.
  Toute personne qui peut lire ce type d’élément dans le projet les lit ; pour restreindre, réglez les droits de ce type
  dans **Membres et rôles**.

Limites de cette étape :

- **Nom non reconnu.** Le nom d’une personne n’est masqué (envoi à une IA en ligne, export anonymisé) que s’il est connu du
  poste : personne choisie dans le champ « Personne », liste des personnes, ou compte. Une partie prenante nommée **seulement
  par son titre** porte au registre la mention « nom non reconnu : il ne sera pas masqué » : son nom part en clair vers une IA
  en ligne et reste en clair dans l’export anonymisé (essais `bao12-ia-masquage` et `bao12-anonymise` ; correction demandée au
  chantier de l’export anonymisé).
- Les libellés des cases et le sens des échelles viennent de la configuration de la méthode ; l’écran du Studio pose
  l’exemple mais n’offre pas encore de les modifier un par un.
- Une méthode déjà publiée ne change pas : il faut publier une nouvelle version, puis y faire passer le projet.

### Matrice RACI

Sous-onglet **Matrice RACI** de l’onglet « Parties prenantes », présent si la configuration de la méthode désigne des types
d’activité (l’exemple recommandé prend les types d’action et de livrable de la méthode).

- **Lignes** : les activités ouvertes (choisissez « Toutes » pour voir aussi les terminées et annulées). **Colonnes** : les
  parties prenantes. Dans chaque case, une liste propose **R** (réalise), **A** (approuve et rend compte), **C** (consulté),
  **I** (informé) ou « — ». Tout se fait au clavier ; les lettres sont écrites, jamais dites par une couleur.
  Votre choix est enregistré après un court instant, ou dès que vous quittez la case : au clavier, les lettres survolées
  par les flèches ne sont pas enregistrées.
- Une lettre posée est un **lien** entre la partie prenante et l’activité : elle suit le projet d’un poste à l’autre comme
  les autres liens. Recharger l’écran rend la même matrice.
- **Aucune règle n’est imposée** : la colonne « À vérifier » signale une ligne sans « A » ou avec plusieurs « A », sans
  rien empêcher (décision en attente du propriétaire).
- **Case « à corriger »** : si deux postes remplissent la même case avant de se synchroniser, ou si un changement s’arrête
  en chemin, la case porte deux lettres. Elles sont toutes montrées ; choisissez « Garder … seulement ».
- **Droits** : lire la matrice demande de lire les liens du projet. Poser une lettre demande le droit de **créer un lien**
  pour le projet ; la changer ou la retirer demande en plus le droit de **supprimer un lien**. Sans ce second droit, vous ne
  remplissez que les cases vides, et l’écran le dit. Avec un droit d’écriture limité à certains types d’éléments, la matrice
  reste en lecture : l’application ne tente rien sans votre clic sur « Essayer de modifier quand même », et le noyau refuse
  alors l’écriture (refus inscrit au Journal).

Limites de cette étape :

- **Historique** : une lettre y apparaît comme un lien ordinaire (« est lié à ») ; la lettre elle-même n’y est pas écrite.
- Un droit d’écriture limité au type « Partie prenante » ne suffit pas pour poser une lettre (le droit de créer un lien se
  donne pour tout le projet).
- La **même lettre** posée dans la **même case** sur deux postes avant synchronisation n’est pas rejouée proprement par la
  synchronisation (opération reçue en échec) : chaque poste montre la lettre, mais un retrait fait sur un poste peut ne pas
  être suivi sur l’autre. Défaut du noyau signalé à la coordination (essai `bao12-raci-deux-postes`, cas attendu en échec).
- Non essayé sur deux postes réels : seulement en intégration, deux postes et un point dans le même processus.

### Plan de communication

Sous-onglet **Plan de communication** de l’onglet « Parties prenantes », présent si la configuration de la méthode désigne un
type pour le plan (l’exemple recommandé ajoute le type « Communication prévue »).

- Une **ligne du plan** dit quoi communiquer, **à qui** (une partie prenante du registre) et **pour quand** (une échéance).
  « Nouvel élément : Communication prévue » propose les parties prenantes du projet et les **communications du projet**
  (celles de l’onglet « Communications ») ; le titre de la communication choisie est proposé comme objet.
- **Rappels** : une ligne ouverte apparaît dans les rappels comme tout élément qui a une échéance — « Échéances proches » à
  l’approche de la date, puis « En retard » une fois la date passée. Marquez la ligne **faite** : elle en sort.
- **Ouvrir les communications** affiche l’onglet « Communications », où vous copiez le texte prêt à coller.
- Le plan garde le **titre** de la communication. Si elle est renommée, supprimée, archivée, ou si deux communications portent
  le même titre, la ligne le dit (« communication introuvable », « communication archivée »…) : rien n’est deviné.

Limites de cette étape :

- **Rien n’est envoyé** et **aucune ligne n’est répétée** automatiquement : la « Fréquence » est une information. Pour une
  communication mensuelle, créez une ligne par échéance.
- Une communication renommée n’est pas suivie : corrigez le titre dans la ligne du plan.
- L’envoi à une IA en ligne de la liste des destinataires possibles (champ « référence ») n’existe pas sur cette branche ;
  il sera à vérifier quand cette fonction sera intégrée.

### Reprendre des parties prenantes d’un autre projet

Dans « Registre et carte », **Reprendre d’un autre projet…** copie des parties prenantes d’un projet que vous pouvez lire
vers le projet ouvert.

- Seuls les projets que vous pouvez lire sont proposés ; la fenêtre ne montre que le titre et la personne de chaque partie
  prenante, jamais une appréciation.
- **Par défaut, seuls le titre et la personne sont repris.** L’influence, l’intérêt et les attentes sont des appréciations
  écrites pour le projet d’origine : elles sont décochées. Si vous les cochez, la fenêtre vous prévient qu’elles seront lues
  dans ce projet (décision en attente du propriétaire sur ce réglage par défaut).
- Avant de valider, la fenêtre écrit ce qui est repris, ce qui ne l’est pas, et ce qui ne peut pas l’être (un champ absent
  ou d’une autre sorte dans ce projet, une référence à un élément de l’autre projet, un champ calculé).
- Chaque partie prenante reprise est un **nouvel élément** du projet, créé à l’état initial et visible dans l’historique.
  Le projet d’origine n’est pas modifié, et les deux fiches vivent ensuite séparément.
- Une partie prenante déjà présente (même personne ou même titre) est signalée et décochée.

Limites de cette étape :

- **Ne sont jamais repris** : le statut, les lettres de la matrice RACI, les lignes du plan de communication.
- Aucun lien n’est gardé avec la fiche d’origine : une correction faite dans un projet n’est pas reportée dans l’autre.
- Si une création échoue en cours de reprise, celles déjà faites restent ; la fenêtre dit combien ont été créées.

### Précisions ajoutées après la seconde relecture (relance 1)

- **Boutons de création.** « Nouvel élément » (registre, plan) et « Reprendre d’un autre projet… » ne sont montrés que si
  votre compte a le droit de créer un élément dans le projet ; sinon l’écran écrit pourquoi. Avec un droit limité à certains
  types d’éléments, le bouton est offert avec un avertissement : l’enregistrement peut être refusé (refus inscrit au Journal).
- **Retirer ou changer une lettre avec un droit « selon l’élément ».** Comme pour la création, rien n’est tenté sans votre
  clic sur « Essayer de changer ou de retirer quand même » ; en attendant, vous ne remplissez que les cases vides.
- **Case « en double ».** Si la même lettre a été posée dans la même case sur deux postes, la case porte la mention « en
  double » : choisissez « Retirer le doublon » (il faut le droit de supprimer un lien).
- **Activité ou partie prenante disparue.** Si l’activité ou la partie prenante d’une case est supprimée entre votre choix
  et l’enregistrement, rien n’est écrit et l’écran le dit.
- **Changement de compte.** Les écritures de la matrice et de la reprise partent au nom du compte pour lequel l’écran a lu
  vos droits : si le compte du poste change entre-temps, le noyau les refuse sans rien faire.
- **Reprise depuis un projet à plusieurs types de partie prenante.** La fenêtre propose tous les types du projet
  d’origine ; les éléments repris sont créés dans le type affiché au registre du projet ouvert.
- **Échelles de sens différents.** Si, dans un type existant, l’influence et l’intérêt ne sont pas écrits dans le même sens
  (l’un du plus fort au plus faible, l’autre l’inverse), l’exemple recommandé règle le sens de chaque échelle : la carte
  reste juste. Limite : le sens n’est reconnu que sur les clés d’options de l’exemple (« faible », « forte », « fort ») ;
  avec d’autres clés, il se règle dans la configuration de la méthode.
- **Même retrait sur deux postes.** Si deux postes retirent la même lettre avant de se synchroniser, la matrice finit
  juste partout, mais la synchronisation compte une opération refusée et une opération reçue non appliquée (« Lien
  introuvable »). Défaut du noyau signalé à la coordination (essai `bao12-raci-deux-postes`, cas attendu en échec).
- **Export anonymisé en espace d’équipe.** Le Journal porte les titres des parties prenantes ; l’export anonymisé ne garde
  aucun nom d’une personne choisie dans le champ « Personne », Journal compris (essai `bao12-anonymise`). La limite « nom
  non reconnu » ci-dessus vaut aussi pour le Journal.

## Limites connues

- **Synchronisation entre postes (COM-1b)** : les communications d’un projet, donc les modèles que vous y avez ajoutés
  ou modifiés, suivent le projet d’un poste à l’autre par la synchronisation d’équipe, avec les droits du projet
  (lecture pour consulter et copier, modification pour écrire). Essai à deux postes passé ; non essayé avec des postes réels.
- Le collage dans Outlook, Teams et Word réels n’a pas été essayé ici : à vérifier sur votre poste.
- Aucun modèle commun à plusieurs projets pour l’instant : la synchronisation se fait projet par projet (la base prévoit
  un `project_id` vide, mais aucun écran n’en crée ; décision ouverte).
