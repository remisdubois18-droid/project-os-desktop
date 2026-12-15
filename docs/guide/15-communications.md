# 15. Communications

Cas d’usage : UC-23 à UC-25, UC-32. [Retour au sommaire](README.md)

**État (source : `STATUS.md`, commit `a7e7ec32`)** : livré par les chantiers COM-1a et COM-1b et reporté au tableau
d’état du dépôt aux lignes UC-23 à UC-25 et UC-32 (rien n’est annoncé ici comme terminé). Preuves : essais unitaires
et d’intégration ; parcours e2e `communications.spec.ts` sous Linux (presse-papiers lu côté principal) ; la réplication
des modèles entre deux postes n’est prouvée qu’en intégration (essai à deux postes en processus, aucun e2e, aucun essai
sur deux postes réels). Non vérifié : le collage dans Outlook, Teams et Word réels ; les 16 modèles standard sont des
brouillons à valider par le propriétaire.

## À quoi ça sert

La rubrique **Communications** d’un projet prépare des textes **prêts à copier** : point d’avancement, relance, alerte de
retard, alerte de risque, demande de décision, compte rendu. Vous choisissez un modèle, l’application remplit les valeurs
réelles du projet, vous cliquez sur **Copier**, puis vous collez dans votre messagerie, Teams ou Word.

L’application ne planifie rien. L’envoi par courriel est **possible mais facultatif** (voir « Envoyer par courriel ») :
toujours après l’aperçu exact du message et votre accord ; sans messagerie reliée, **Copier** suffit.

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

## Demande de décision d’un jalon

Pour demander une décision de jalon (par exemple le **Go MEP** à Marie Martin), ouvrez la rubrique **Étapes et jalons** du
projet et cliquez sur **Préparer la demande de décision…** : sous le jalon de l’étape, sur chaque point de validation qui a
un décideur, ou dans **Clôture du projet**. La fenêtre **Demande de décision** part du modèle standard « Demande de
décision » et le remplit avec :

- le **destinataire** : la personne nommée au rôle décideur (et, pour un jalon à approbation réservée, les délégataires
  prévus par la méthode). Project OS ne connaît que son nom : vous choisissez son adresse dans votre messagerie ;
- le **jalon** : sortie de l’étape, point de validation ou clôture du projet (repris aussi dans l’objet) ;
- les **documents contrôlés à ce jalon**, avec leur référence, la **version à transmettre** (la version courante) et la
  version validée si elle est différente, et la **preuve exigée** par la méthode. Quand plusieurs éléments portent le
  même document, le message cite celui que cite « Documents à fournir » : celui qui fait preuve, sinon le premier en cours ;
- **ce qui manque** : les prérequis non remplis, avec le même texte que l’écran du jalon (pour une sortie d’étape, les points
  obligatoires non décidés ; pour la clôture, « Toutes les étapes doivent d’abord avoir passé leur jalon » tant que c’est vrai).

Choisissez le format, puis **Copier** et collez le message dans votre messagerie. L’aperçu montre ce qui sera copié (la ligne
« Objet : … » au seul format mail) ; une valeur absente, comme votre nom pour la signature, est signalée « À compléter dans le
texte copié ». Pour joindre la version, **Ouvrir le document** mène à sa fiche ; la fenêtre cite le bouton exact de la ligne de
cette version, par exemple **Exporter une copie (.docx)…**, seulement si la version est intacte. Le texte reste affiché et
sélectionnable, même si la copie échoue (presse-papiers indisponible).

Rien n’est enregistré : ni envoi, ni suivi de la demande, ni ligne au Journal (D-290, Q19). Si personne n’est nommé au rôle
décideur, le bouton est remplacé par « Nommez le décideur dans « Rôles du projet » ». Sur un point déjà validé ou passé par
exception, le bouton n’est plus proposé.

Document que vos droits ne permettent pas de lire : sa **référence** et sa **version** ne sont jamais citées, et il n’apparaît
pas dans « Documents à examiner » (le message dit seulement combien de documents ne sont pas lisibles avec vos droits). Son
nom, tiré de la méthode, peut figurer dans « Ce qui manque », avec la mention « pièce non vérifiable ». Si la lecture échoue
pour une autre raison (panne), la référence est citée avec « version non lue (la lecture a échoué, réessayez) ».

La relève d’une personne indisponible (Portefeuille, « Charge partagée », voir le [chapitre 7](07-portefeuille.md)) prépare de même un message **par projet**, avec les seules actions reprises dans ce projet ; **Copier** le met dans le presse-papiers, rien n’est envoyé ni enregistré.

## Envoyer par courriel

À côté de **Copier**, **Envoyer par courriel** ouvre une boîte d’envoi. Le texte envoyé est celui du format
**Mail (objet + corps)**, aux valeurs réelles du projet, quel que soit le format de copie choisi.

1. **Voie d’envoi** : la **messagerie du projet** (compte SMTP relié au projet, page Connecteurs) ou **votre compte
   Outlook** (Microsoft 365, connecté sur ce poste), selon ce qui est relié et permis. S’il y a deux voies, vous choisissez.
   Aucune autre voie : ce sont celles de la page Connecteurs. Sans aucune, la boîte le dit : « Aucune messagerie reliée à
   ce projet ni compte Outlook connecté : voyez la page Connecteurs. » Si la lecture des messageries échoue, la boîte
   montre l’erreur et ne dit pas qu’aucune messagerie n’est reliée.
2. **Destinataires** : adresses complètes, séparées par des virgules, saisies à chaque envoi ; **50 au plus** par envoi
   (au-delà : « Trop de destinataires : 50 au plus par envoi »).
3. **Compte rendu joint** (par les deux voies) : si la communication cite une réunion dont le compte rendu est publié,
   vous pouvez joindre sa dernière version publiée, en document Word ou en page web. Rien n’est joint d’office.
4. **Voir le message exact** : le message est préparé par l’application tel qu’il partira. L’objet et le texte sont relus
   dans ce message, puis le message exact est montré (une pièce jointe y est résumée, jamais affichée en entier).
5. Cochez la case d’accord, puis **Envoyer**. Sans la case, rien ne part. Changer la voie, un destinataire, le texte ou la
   pièce efface l’aperçu et l’accord : il faut revoir le message, même si vous remettez ensuite la saisie comme avant.
   Un envoi refusé les efface aussi.
6. **En équipe, l’accord vaut pour un seul compte.** Si le compte du poste change (ou si des comptes ou des droits sont
   modifiés) pendant que la boîte est ouverte, l’aperçu et l’accord sont effacés : la personne suivante doit revoir le
   message et cocher elle-même. Un envoi préparé sous un compte ne part jamais sous un autre : l’application le refuse.

L’envoi est refusé avant tout aperçu si l’objet est vide ou s’il reste une valeur « à compléter » (la liste est donnée ;
**Copier** reste possible).

Limites : les adresses saisies **ne sont gardées nulle part par l’écran** (boîte refermée puis rouverte : champ vide) ; la
**trace** d’un envoi (destinataires et objet, jamais le texte) est celle de la voie employée : celle de la messagerie du
projet suit le projet d’un poste à l’autre, comme aujourd’hui. La liste des envois de la messagerie du projet (page
« Connecteurs », « Envois ») nomme la pièce jointe d’un envoi fait depuis cette version, après les destinataires
(« , pièce jointe CR-R-1-v1.docx ») ; la trace garde aussi sa taille et son empreinte, jamais son contenu. Les envois
faits avant cette version restent affichés sans pièce, même s’ils en avaient une. Dans l’export anonymisé, ce nom de
pièce suit la règle des textes : un nom de personne connu de l’espace et une adresse y sont remplacés, un nom inconnu
reste (le produit nomme la pièce d’après la référence de la réunion, « CR-R-1-v1.docx », jamais d’après son titre). Le Journal du projet garde le nom de
la pièce, sa version, son format et son empreinte, jamais son contenu. Le
même texte renvoyé dans la minute aux mêmes destinataires par la messagerie du projet est refusé, même avec une autre
pièce : attendez la minute suivante.

**Adresses dans le Journal (messagerie du projet).** Chaque envoi réussi par la messagerie du projet inscrit au Journal du
projet un événement « envoyé » dont le résumé cite l’objet et **les adresses des destinataires en clair** (jamais le
texte). Cet événement suit le projet : il part avec l’**export** du projet et avec la **synchronisation d’équipe** vers
les autres postes. Ces adresses restent au Journal, comme pour un envoi par Microsoft 365.
L’**export anonymisé** les remplace par des adresses fictives, dans ce résumé comme dans la trace de
l’envoi ; l’export complet et la synchronisation d’équipe les gardent en clair. N’employez donc pas cette voie pour des
adresses qui ne doivent pas figurer au Journal du projet.

**Pièce jointe : ce que l’aperçu montre.** Sans pièce jointe, le message montré est le message remis, octet
pour octet (essayé). Avec une pièce jointe, l’écran ne montre pas le contenu encodé de la pièce (« non affiché ici ») :
il en donne le nom, la version, la taille et l’empreinte SHA-256. L’égalité octet pour octet entre l’écran et le message
remis n’est donc pas vérifiable à l’œil pour la pièce. Pour la messagerie du projet, un essai compare le message préparé
par l’application et le message reçu par le serveur simulé, pièce comprise : ils sont égaux octet pour octet ; l’essai à
l’écran contrôle l’empreinte de la pièce reçue.

**Phrase d’envoi du compte rendu (réglage du projet).** Sous la communication, la section **Phrase d’envoi du compte rendu
(projet)** règle le texte prérempli des panneaux d’envoi du compte rendu d’une réunion (messagerie du projet et Outlook)
pour ce projet ; elle l’emporte sur la phrase de l’espace (page Connecteurs), qui l’emporte sur celle du produit. Le champ
part de la phrase employée aujourd’hui ; **Régler pour ce projet** l’enregistre, **Revenir à la phrase de l’espace** retire
le réglage du projet. La phrase reste modifiable à chaque envoi ; sans pièce jointe, c’est la phrase du produit sans pièce
jointe qui sert. Variables permises : `{{projet}}`, `{{reunion}}`, `{{version_compte_rendu}}`, `{{date}}` (toute autre est
refusée, avec la liste) ; 1 000 caractères au plus ; un morceau entre crochets disparaît quand une de ses variables n’a pas
de valeur, crochets compris ; hors crochets, une variable sans valeur est retirée seule, jamais écrite « à compléter ». La
phrase réglée suit le projet d’un poste à l’autre et dans le fichier du projet. Une phrase réglée ailleurs pendant que vous
modifiez le champ n’efface pas votre modification : l’écran le dit et propose **Reprendre la version reçue**.

Essais faits contre des serveurs de messagerie et un service Microsoft 365 **simulés** seulement, jamais contre un
serveur réel.

## Droits

Lire et copier les communications d’un projet demande de pouvoir **lire** le projet ; en créer, copier un standard, modifier
ou archiver demande le droit de **modification** du projet. Sans ce droit, les boutons d’écriture n’apparaissent pas.

- Envoi par courriel : la messagerie du projet n’est proposée qu’à qui peut préparer **et** envoyer un message par elle
  (droit de nature administration, en équipe) ; Outlook, qu’à qui peut envoyer un courriel Microsoft 365 pour ce projet,
  depuis son propre compte. Une voie non permise n’est pas proposée, et la boîte ne provoque aucun refus au Journal.
- Phrase d’envoi du compte rendu : la lire suit la lecture des communications du projet ; la régler pour le projet suit
  leur modification (un Responsable de projet le peut ; un Contributeur ou un Observateur la lisent seulement) ; la régler
  pour l’espace demande l’administration. Un refus ne dit ni si une phrase est réglée, ni son texte ; l’écran ne propose
  pas ce qui n’est pas permis et ne provoque aucun refus au Journal. La phrase de l’espace est rangée dans le groupe
  « Communications », en nature administration : un rôle sur mesure qui reçoit cette nature dans ce groupe sur tout l’espace
  peut donc la régler, comme le veut le catalogue des droits, et aucun rôle prédéfini ne change.

## Parties prenantes et plan de communication

Chantier BAO-12. **État** : livré sur la branche du chantier, étape par étape ; rien n’est annoncé ici comme terminé tant que
l’intégration n’est pas vérifiée sur le produit assemblé. Preuves : essais unitaires, d’intégration et parcours e2e `bao12-*`.

La rubrique **Parties prenantes** d’un projet (famille « Gouverner » du menu du projet) n’apparaît que si la **méthode du projet est configurée**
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

Sous-onglet **Matrice RACI** de la rubrique « Parties prenantes », présent si la configuration de la méthode désigne des types
d’activité (l’exemple recommandé prend les types d’action, de livrable et de demande de changement de la méthode ; il ne
remplit aucune lettre).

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

Le plan s’affiche **en tête de la rubrique « Communications »**, au-dessus de vos textes : un seul endroit pour communiquer. Il est
présent si la configuration de la méthode désigne un type pour le plan (l’exemple recommandé ajoute le type « Communication
prévue »). La rubrique « Parties prenantes » garde le registre, la carte et la matrice RACI, avec un lien vers le plan.

- Une **ligne du plan** dit quoi communiquer, **à qui** (une partie prenante du registre) et **pour quand** (une échéance).
  « Nouvel élément : Communication prévue » propose les parties prenantes du projet et les **communications du projet**
  (celles de « Vos communications », juste en dessous) ; le titre de la communication choisie est proposé comme objet.
- **Rappels** : une ligne ouverte apparaît dans les rappels comme tout élément qui a une échéance — « Échéances proches » à
  l’approche de la date, puis « En retard » une fois la date passée. Marquez la ligne **faite** : elle en sort.
- **Ouvrir**, sur une ligne, sélectionne sa communication dans « Vos communications », où vous copiez le texte prêt à coller.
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

## Rapport d’avancement ou de comité

Le modèle standard **Rapport d’avancement ou de comité** reprend le dernier **point d’avancement** du projet (onglet
« Points d’avancement », voir le [chapitre 4](04-projets-vues.md)) : sa **météo** (`{{meteo}}`, symbole, mot et date du
point) et son commentaire (`{{meteo_commentaire}}`), ce qui a été **fait depuis le point précédent** (`{{fait_depuis}}` :
éléments terminés, nouveaux, annulés, échéances déplacées ; « Premier point : rien à comparer. » pour le premier), puis
l’avancement, les retards, les éléments bloqués, les **écarts** (`{{ecarts}}` : dates qui ont bougé depuis la dernière
référence, totaux prévu, commandé et payé du budget au jour du point), les risques ouverts, les décisions attendues et les
prochaines échéances (prochaine action, prochaine réunion). C’est un brouillon neutre, à adapter comme les autres.

Ces quatre valeurs sont calculées par le logiciel à partir des points enregistrés, jamais saisies ici ; sans point, elles
restent « à compléter ». Chacun n’y voit que les éléments qu’il peut lire, et les écarts seulement s’il peut lire la
référence ou le budget.

Depuis un point de la rubrique « Points d’avancement », **Préparer le rapport** ouvre cette rubrique sur ce point : un bandeau dit « Rapport du point du JJ/MM/AAAA », votre copie de « Rapport d’avancement ou de comité » est sélectionnée (sans copie, « Ajouter ce standard » est déjà réglé sur ce modèle), et un point supprimé entre-temps est dit introuvable, jamais remplacé par le dernier ; ouvert directement, l’onglet reprend le dernier point. Le point garde le nom de la personne responsable de chaque élément en retard, tel qu’il était écrit le jour du point : le texte « Relance d’éléments en retard » propose donc cette personne dans « Responsable à relancer », même si l’élément a été réaffecté depuis. Un point fait avant cette règle ne garde aucun nom : la liste des retards du responsable y reste « à compléter ».
**Exporter en Word** écrit le rapport du point dans un fichier `.docx`, à l’endroit que vous choisissez hors du dossier de
l’espace ; si votre projet a sa propre copie du modèle, c’est elle qui est utilisée.
**Exporter en PDF** écrit le même rapport, mot pour mot, dans un fichier `.pdf` (A4 portrait), au même genre d’endroit ; il
demande l’application de bureau (ailleurs, un message dit que l’impression est indisponible).

Limites : l’onglet ne s’ouvre pas encore directement sur ce modèle ;
dans les fichiers Word et PDF, les jours de retard sont comptés du lundi au vendredi (le calendrier de l’équipe n’y est pas lu) ;
les écarts de dates comparent la référence à l’état actuel du projet, pas à l’état du jour du point.
