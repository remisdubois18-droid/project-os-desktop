# 13. Comptes, rôles et travail en équipe

Cas d’usage : UC-36, UC-42. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `a7e7ec32`) |
|---|---|
| Passage en espace d’équipe, comptes, rôles, attributions, refus expliqués — UC-36 | Vérifié sous Linux pour le périmètre réduit (e2e `access.spec.ts`, `access-consequences.spec.ts`, `fin-b2-comptes.spec.ts`) ; grille complète des droits et équipe complète en pause ; Windows non vérifié |
| Code local d'un compte à la sélection (opt-in ou politique du poste — CH-96, SEC-B-15) | Intégré : empreinte scrypt dans le coffre du poste, épreuve à la sélection, invitation douce sous la politique « code exigé », retrait administrateur tracé ; aucun code par défaut (comportement inchangé) |
| Clé de récupération d’un compte administrateur (UC-36, C6, D-52 O5) | Intégré (Linux) : génération en deux temps, empreinte seule dans les réglages du poste (hors coffre), usage unique avec nouvelle clé, temporisation persistante, Journal ; e2e `code-cle-recuperation.spec.ts` ; Windows non vérifié |
| Authentification pleine (annuaire, sessions) | **Conçu, non disponible** : le code local protège l'usage dans l'application, pas les fichiers de l'espace |
| Travailler sur le même espace depuis plusieurs PC — UC-42 | `STATUS.md` : « intégré (Linux, postes simulés) hors équipe complète (SD, en pause) » ; **pas prouvé de bout en bout pour l’utilisateur** : **Rejoindre l’équipe** réussi à l’écran jusqu’à l’ouverture de l’espace ; inscription du poste **exercée sous Windows** (coffre réel DPAPI, recette du 2026-10-07 sur `afef7f9`, deux instances isolées sur un même poste) et épinglage HTTPS exercé ; restent non prouvés : deux postes physiques entre eux |
| Point de synchronisation hébergé sur ce poste (chantier O) | UC-42, lot C6 : « intégré (Linux, postes simulés) hors équipe complète (SD, en pause) » dans `STATUS.md` ; e2e `hosting.spec.ts` réussi sous Linux (point réel, adresse locale 127.0.0.1) ; parcours qualité `point-sur-ce-poste.spec.ts` **réussi sous Windows** (recette du 2026-10-07, point créé par l’écran, deux instances à coffre DPAPI) ; serveur et conteneur réels non vérifiés |
| Assistant **Mise en place de l’équipe**, jetons de compte et révocation (chantier P) | UC-42, lots C7 (a) à (c) : « intégré (Linux, postes simulés) hors équipe complète (SD, en pause) » dans `STATUS.md` ; e2e `team-setup.spec.ts` (point réel local) réussi sous Linux et **sous Windows avec coffre réel DPAPI** (`POS_P_COFFRE=1`, recette du 2026-10-07 sur `afef7f9`) ; « Rejoindre une équipe », proposé aussi sur l’accueil (`STATUS.md` : MC11-P-2 levé) : jeton révoqué refusé, puis espace d’équipe téléchargé, restauré et ouvert ; **inscription du poste exercée** (enregistrement du jeton, poste inscrit affiché) ; épinglage HTTPS exercé (refus sans empreinte, mauvaise empreinte refusée sans rien envoyer, bonne empreinte : jonction) ; reste : deux postes physiques non essayés entre eux |
| Point déménagé à une nouvelle adresse, sortie de ce poste de l’équipe (UC-42, C7 (d) et (e), chantier K) | `STATUS.md` : « écrans intégrés au moment C MC30 », parcours e2e sur point réel (e2e `sync-move-leave.spec.ts`, poste sans coffre) ; UC-42 : « intégré (Linux, postes simulés) hors équipe complète (SD, en pause) » ; **Windows non vérifié** |

## Mode individuel (par défaut)

Un espace neuf est en **mode individuel** : pas de compte, pas de mot de passe. Votre nom (saisi à la création de
l’espace, modifiable par « Modifier mon nom ») signe l’historique.

## Passer en espace d’équipe

Section **Membres et rôles**, **Passer en espace d’équipe…**. Ce passage est facultatif.

> **Limite importante** : le contrôle des droits est **local et sans authentification**. Il ne protège pas contre une
> personne qui accède directement aux fichiers de l’espace ou qui choisit un autre compte sur le poste. L’écran le
> rappelle.

Ensuite :

- onglet **Comptes** : **Nouveau compte** ;
- onglet **Rôles** : **Nouveau rôle…**, en partant d’un préréglage (administrateur, responsable de projet,
  contributeur, valideur, observateur) ou de rien, puis ajout de permissions (**Capacité**, **Ajouter la
  permission**). Les rôles sont entièrement personnalisables ; les préréglages sont des copies ;

![Rôle personnalisé](images/access-01-role.webp)

- onglet **Attributions** : un **Compte**, un **Rôle** et une **Portée** (tout l’espace ou un projet), puis
  **Attribuer**.

**Choisir mon compte** puis **Utiliser ce compte** change le compte courant, affiché dans le cadre de l’application.
Depuis le moment C MC26 (`STATUS.md`, UC-36), la liste des projets de la barre latérale est relue au changement de
compte ou de droits ; après **Quitter ce compte**, elle se vide.

## Code local d’un compte sur ce poste (CH-96)

Sur un poste partagé, choisir un compte peut être protégé par un **code local** — trois modes, au choix :

1. **Aucun code** (hors équipe, ou après retrait de l’exigence de code sur ce poste) : la sélection reste libre, comportement inchangé.
2. **Code par compte, à la demande** : chaque compte pose le sien quand il veut (**Mon code…** près du sélecteur, ou
   **Code…** sur la ligne du compte dans l’onglet **Comptes** — **6 caractères au moins à la première pose** (4 pour changer un
   code déjà posé : les codes existants ne sont pas touchés), saisi deux fois à la pose).
3. **Code exigé pour tous** : l’exigence est active par défaut dans un espace d’équipe ; une personne qui peut gérer les comptes ne la lève que par **Retirer l’exigence de code…** (Membres et rôles, avec une **Raison du retrait** et, si son compte a un code, **Votre code**), et **Remettre l’exigence de code** la rétablit (réglage propre au
   poste). Un compte qui n’a pas encore de code est **invité à le définir à sa sélection** — jamais bloqué ni perdu :
   définir le code puis le compte est choisi. Les codes déjà posés restent exigés même si le réglage est retiré.

Choisir un compte protégé demande son code. Un code erroné est refusé et **temporisé progressivement** (attente
croissante à chaque échec, jusqu’à 30 s, en mémoire seule — l’attente repart à zéro à la fermeture de
l’application). L’échec est inscrit au journal comme un refus.

> **Ce que le code est, et n’est pas** : seule une **empreinte dérivée** (scrypt) du code est conservée dans le
> **coffre des secrets du poste**, par identifiant de compte (deux comptes homonymes gardent des codes distincts).
> Le code n’entre jamais dans l’espace, le journal, les exports ou la synchronisation — posé sur un poste, il ne
> vaut que pour ce poste : un autre poste demande sa propre pose. Il protège **l’usage du compte dans
> l’application** ; il ne protège pas contre une personne qui accède directement aux fichiers de l’espace.
>
> **Coffre verrouillé ou absent** : si le coffre applicatif est verrouillé, la sélection demande son
> déverrouillage (l’invite habituelle s’ouvre, puis l’action reprend) — l’application ne fait jamais semblant
> « pas de code ». Sans coffre utilisable, poser un code est refusé explicitement (jamais en clair).
>
> **Code oublié** : l’application **ne garde aucun passe-partout caché**. Trois voies, **toutes tracées** :
> 1. **un autre administrateur** : un compte détenant « Modifier ou désactiver un compte » **retire** le code d’un autre compte
>    (**Code…**, « Retirer sans connaître le code… ») puis **invite** la personne (voir « Inviter une personne » ci-dessous) :
>    elle choisit elle-même un nouveau code ;
> 2. **la clé de récupération que *vous* avez rangée** (voir « Clé de récupération » ci-dessous), si plus aucun administrateur
>    ne connaît son code ;
> 3. **rejoindre ou restaurer** l’espace (« Rejoindre une équipe », ou une sauvegarde).
>
> Un administrateur ne **choisit plus** le code d’une autre personne et ne le connaît jamais (la réinitialisation « sans le
> code actuel » n’existe plus). Le titulaire lui-même change ou retire son code en prouvant le code actuel. L’écran de
> saisie du code le dit : « Demandez une nouvelle invitation à un administrateur de l’espace ».

### Inviter une personne

*Cas d’usage : UC-36, UC-42 — décisions D-52 (code d’invitation à usage unique) et D-53 (durée, longueur du code, jeton du point).*

Sur un poste où un code est exigé, un compte **sans code** ne se prend plus « au premier arrivé » : la personne le prend avec
une **invitation**, un code à usage unique que remet un administrateur.

**Pour l’administrateur** (compte qui peut gérer les comptes), onglet **Comptes** :

1. sur la ligne du compte sans code, **Inviter…** (ou, à la création d’un compte, la case **Remettre une invitation pour ce
   poste**, cochée par défaut) ;
2. choisir la **Durée de validité** — 3 jours par défaut, de 24 heures à 30 jours au plus — et saisir **Votre code** (il prouve
   que c’est bien vous qui invitez) ;
3. l’invitation s’affiche **une seule fois** : douze signes en trois groupes (`K7MQ-4XWD-9TNP`, sans les signes qu’on confond :
   `0 O 1 I L`). **Copier** la place dans le presse-papiers (effacé à la fermeture). Remettez-la **en main propre ou par un
   canal que vous maîtrisez**, puis cochez **J’ai remis le code** pour fermer ; sinon, **Annuler l’invitation**. Vous ne
   connaîtrez jamais le code personnel de la personne.

La ligne du compte dit où en est l’invitation, **sans jamais montrer le code** : « Sans code — invitation en attente jusqu’au
… », « … expirée », « … annulée après trop d’essais », « … annulée », « … à réémettre (elle n’est plus utilisable sur cet
ordinateur) ». **Réinviter…** remplace l’invitation en cours (l’ancienne ne vaut plus) ; **Annuler l’invitation** la retire.

**Pour la personne invitée** : **Choisir mon compte**, son nom, puis **J’ai une invitation** (ou **Utiliser ce compte**, qui
y mène). Elle saisit le **code d’invitation** (majuscules ou minuscules, tirets facultatifs) puis **choisit son code**, deux
fois — **6 caractères au moins** — et prend le compte. Le code ne sert qu’une fois ; ce code personnel est conservé comme
empreinte dans le coffre du poste, comme les autres.

Règles à connaître :

- **Cinq essais refusés** rendent l’invitation caduque (le compteur d’essais survit à un redémarrage) : il faut en émettre une
  nouvelle. Une invitation **expire** à son échéance.
- Une invitation ne vaut que **sur l’ordinateur où elle a été créée**. Elle ne suit ni « Rejoindre une équipe » ni une
  sauvegarde restaurée : l’empreinte est dans le coffre du poste, pas dans l’archive ; après un coffre remplacé ou une
  restauration, elle est « à réémettre ».
- **Poste rejoint depuis le point** : la personne dont le jeton de compte est **confirmé par le point** reprend son compte
  **sans invitation** à la fin de « Rejoindre une équipe » ; sans jeton confirmé, il faut une invitation.
- Un poste **sans coffre utilisable** ne peut pas garder de code ni d’invitation : l’émission est refusée avec l’explication
  (« choisissez un coffre dans Paramètres › Coffre »), ou l’exigence de code est retirée en connaissance de cause.
- Un administrateur qui n’a **pas encore défini son code** et quitte son compte ne peut le reprendre que par l’invitation d’un
  autre administrateur : définissez votre code d’abord (**Mon code…**).
- L’émission, la réémission, l’annulation, la prise du compte et la caducité sont **inscrites au Journal de ce poste**, sans
  aucune valeur (ni invitation, ni code) ; les refus y figurent comme refus.
- Comme tout le contrôle local, l’invitation **n’empêche pas** d’ouvrir directement les fichiers de l’espace.

### Clé de récupération

*Cas d’usage : UC-36, UC-37 (Journal) — décisions D-52 (clé de récupération remise à l’administrateur) et D-53 (une clé **par poste**, « plus tard » toléré, 6 caractères à la première pose).*

La clé de récupération sert **à une seule chose** : reprendre un compte **administrateur** de ce poste quand **plus aucun
administrateur n’en connaît le code** (tous l’ont oublié, le coffre a été remplacé ou vidé, une sauvegarde a été restaurée sur
un poste neuf). Ce n’est pas une porte dérobée : elle est créée **à votre demande**, elle est **à vous** (l’application n’en
garde que l’empreinte et ne peut pas la reconstituer), elle ne sert **qu’une fois**, chaque utilisation est **inscrite au
Journal** et vous pouvez la **révoquer** à tout moment.

**La créer.** Au passage en équipe, après avoir posé le code de votre compte, l’écran **Votre clé de récupération** s’ouvre :
25 signes en 5 groupes de 5 (`K7MQ4-XWD9T-NPA3R-H2CVB-6S8ZF`), le dernier signe étant un signe de contrôle. Elle ne s’affiche
**qu’une seule fois**. Rangez-la **hors de l’application** — dans un coffre-fort ou un endroit fermé, comme un double de clé,
**pas** dans le même ordinateur. **Copier** la place dans le presse-papiers, effacé après 60 secondes ou à la fermeture ; si
l’environnement ne le permet pas, l’écran le dit et il faut la recopier à la main (l’application n’a pas de bouton
d’impression). Pour l’activer : cocher **J’ai rangé cette clé hors de l’application**, puis saisir le **2ᵉ et le 4ᵉ groupe** de
votre copie. **Tant que ce n’est pas fait, rien n’est activé** : fermer l’écran (**Plus tard**) n’écrit aucune empreinte.

**« Plus tard » est permis**, mais un bandeau **Aucune clé de récupération pour ce poste** reste visible pour qui peut gérer
les comptes, jusqu’à ce qu’une clé soit créée. Le bandeau n’apparaît pas sur un poste **sans code** (exigence de code retirée, bandeau « Sans code sur ce poste ») : il n’y a
alors rien à récupérer. Ensuite, **Membres et rôles › Compte courant** propose **Créer une clé…** ou **Remplacer la clé…** et
**Révoquer la clé…** ; créer, remplacer ou révoquer demande **toutes les capacités** sur l’espace et **votre code**. Une
nouvelle clé n’en remplace une autre **qu’à sa confirmation** : tant qu’elle n’est pas confirmée, l’ancienne reste valable.

**L’utiliser.** Depuis **Membres et rôles › Compte courant**, **Je ne connais plus aucun code d’administrateur**, puis
**Utiliser la clé de récupération** : choisir le compte administrateur, saisir la clé (majuscules, minuscules et tirets sont
acceptés) et **choisir un nouveau code** (6 caractères au moins, saisi deux fois — le produit n’en fixe jamais). Alors :
le code est posé, le compte est choisi sur ce poste, **la clé est consommée** et **une nouvelle clé s’affiche tout de suite**
(à ranger et à confirmer de la même façon ; tant qu’elle n’est pas confirmée, elle ne sert pas encore et un bandeau
**Nouvelle clé de récupération à ranger** le rappelle). Les administrateurs voient aussi un bandeau d’information :
« La clé de récupération de ce poste a été utilisée le … pour reprendre le compte « … » ». L’utilisation est inscrite au
Journal (**Clé de récupération utilisée**), sans aucune valeur.

Ce que la clé **ne fait pas** :

- elle ne reprend qu’un compte **actif** qui détient « toutes les capacités » ; un compte ordinaire ou **désactivé** est
  refusé (un administrateur le réactive ou l’invite) ;
- une **faute de frappe** est reconnue avant tout essai (somme de contrôle) et **ne compte pas** comme un échec ; une clé
  fausse mais bien formée est **temporisée** (250 ms, doublée à chaque échec jusqu’à 15 minutes ; l’attente survit à un
  redémarrage) — jamais de blocage définitif ;
- elle est **propre au poste** : elle ne suit ni la synchronisation ni « Rejoindre une équipe » (un poste rejoint n’en a pas,
  il a son jeton) ; elle **suit une sauvegarde ordinaire** restaurée sur ce poste (l’empreinte est dans les réglages du
  poste, pas dans le coffre : un coffre perdu ne l’emporte pas) ;
- elle **n’empêche pas** d’ouvrir directement les fichiers de l’espace : comme tout le contrôle local, elle ne vaut que dans
  l’application ;
- **la perte de la clé n’est pas rattrapable par le produit** : l’application n’en garde aucune copie. Si elle est perdue,
  créez-en une autre tant qu’un administrateur peut encore ouvrir son compte ; sinon, restent un autre administrateur,
  « Rejoindre une équipe » ou une sauvegarde. Qui détient la clé peut agir sous le nom d’un administrateur de ce poste :
  rangez-la en conséquence.

## Partager un projet : propriétaire, Lecture, Modification

Dans un espace d’équipe, **toute personne qui a un compte crée ses propres projets** (sans rôle à lui donner) et en est le
**propriétaire**. Le propriétaire décide seul de qui a accès, dans l’onglet **Partage** du projet (cet onglet n’existe pas
en mode individuel). Deux niveaux seulement, sur **tout le projet** :

- **Lecture** : voir tout le projet, sans rien modifier ;
- **Modification** : tout le projet, sauf la liste des accès et le changement de propriétaire. C’est le niveau du
  « relais » pendant une absence.

Dans l’onglet : **Donner accès** (choisir la personne et le niveau), changer le niveau d’une ligne, **Retirer**. Seuls le
propriétaire et les administrateurs de l’espace voient et changent cette liste ; un compte en Modification ou en Lecture
voit seulement le rappel de la règle.

### Changer le propriétaire

Un projet a **toujours un propriétaire** : on ne peut pas retirer le dernier, ni le laisser vacant en désactivant son compte
sans passer par un transfert. **Changer le propriétaire** (propriétaire actuel ou administrateur) demande le **Nouveau
propriétaire**, ce que l’**ancien propriétaire garde** (Lecture, Modification ou aucun accès) et un **Motif** obligatoire,
conservé au Journal du projet. Les projets qui existaient avant le passage en équipe ont pour propriétaire le compte
administrateur.

Quand un propriétaire part (compte **désactivé**) ou disparaît, ses projets restent sans personne pour gérer les accès.
L’administrateur les voit dans **Membres et rôles**, onglet **Comptes**, encadré **Projets sans propriétaire actif** :
pour chaque projet, il choisit le nouveau propriétaire, ce que garde l’ancien et le motif, puis **Transférer** (c’est le même
transfert que dans l’onglet Partage).

### PMO, DSI : lire tout l’espace

Une personne qui doit **tout lire** (PMO, DSI) reçoit la case **Lit tout l’espace** dans l’onglet **Comptes** (lecture
seule, sur tous les projets). Elle ne modifie rien par ce moyen.

### Responsable (N+1) : lecture seule de l’équipe

L’administrateur renseigne, pour chaque compte, son **Responsable (N+1)** (colonne du même nom, onglet **Comptes**). Le
responsable **lit, en lecture seule**, les projets de son équipe :

- l’**équipe** est toute la chaîne : ses subordonnés directs, et leurs subordonnés, et ainsi de suite ;
- un **projet de l’équipe** est un projet qu’un subordonné **lit en entier** : il en est propriétaire, ou il y a reçu
  Lecture, Modification ou un rôle qui lui donne au moins toutes les lectures du projet, l’assistant mis à part (comme les
  préréglages Contributeur, Valideur ou Observateur). Un rôle limité à un type d’élément, à quelques éléments ou à « ce dont
  je suis responsable » n’en fait pas un projet de l’équipe : le responsable ne lit jamais plus que son collaborateur. Il n’y
  lit pas non plus l’historique des demandes à l’assistant ;
- le responsable **ne modifie rien** et n’a aucun droit sur la liste des accès. Pour qu’il prenne le relais, le propriétaire
  lui donne **Modification** sur ce projet, comme à n’importe qui ;
- son droit de lecture **n’est pas enregistré comme une attribution** : il est recalculé à chaque appel d’après la hiérarchie.
  Il n’y a donc rien à retirer à la main ; si l’administrateur retire le responsable ou coupe la chaîne, la lecture disparaît
  aussitôt, sur tous les postes après synchronisation ;
- le propriétaire d’un projet voit, dans l’onglet **Partage**, la mention « Lecture seule par la hiérarchie » avec les noms ;
- c’est **en plus** de **Lit tout l’espace** (PMO, DSI), pas à la place ;
- un compte ne peut pas devenir son propre supérieur (directement ou par la chaîne) : le changement est refusé avec un
  message ; le responsable doit être un compte actif.

### Limites

- Comme tous les droits de l’espace, ces règles sont **locales et sans authentification** : elles organisent l’usage dans
  l’application, elles ne protègent pas contre une personne qui accède directement aux fichiers de l’espace ni contre quelqu’un
  qui choisit un autre compte sur le poste (le code local facultatif limite ce second cas).
- Pas de niveau plus fin que Lecture et Modification, ni d’accès partiel à un projet par ce moyen.
- Un subordonné ajouté à un projet en simple Lecture en fait un projet de son équipe : son responsable le lit aussi.
- Aucune notification n’est envoyée à la personne à qui on donne accès.
- **Historique d’un projet** : seuls le propriétaire du projet et l’administrateur voient qui a reçu ou perdu un accès, qui a été
  refusé et le motif d’un changement de propriétaire ; chaque compte voit aussi les lignes qui parlent de lui. Un lecteur ne voit
  donc plus, par l’historique, qui est le propriétaire du projet.
- **Listes** : une liste (éléments, liens, références) ne montre que ce que le compte lit ; une dépendance vers un élément non lu
  d’un autre projet montre sa référence, son titre et son état, avec la mention « non consultable ici ».
- **Poser un lien** : on ne peut relier un élément, ou partir d’un élément, que si son compte le lit ; sinon la réponse est la même
  que pour un élément qui n’existe pas (« Élément introuvable ») ; les liens déjà posés ne changent pas.
- **Lecture partielle d’un projet** : un compte qui ne lit pas chaque élément d’un projet voit « N éléments que vous lisez » au lieu
  de « N éléments » (en-tête du projet et vue Liste), et la mention « lecture partielle » sur le tableau de bord (à l’écran et dans
  le fichier exporté) ; le tri d’une colonne, la copie d’une colonne, « Déplacer toutes les cartes », « Archiver toutes les cartes »,
  la copie d’un tableau et son enregistrement comme modèle ne lui sont pas proposés, les boutons de colonne sont grisés avec leur
  phrase, le nombre d’éléments d’une référence est celui des éléments qu’il lit, et la liste des projets ne compte que les éléments
  qu’il lit (sa carte le dit : « que vous lisez »).
- **Masquage avant un assistant en ligne** : les noms et les montants à masquer sont cherchés dans tous les éléments du projet, même
  ceux que le compte ne lit pas ; l’aperçu de l’envoi peut donc laisser deviner qu’un nom ou un montant figure quelque part dans le projet.
- Une écriture faite par un connecteur, un import ou un assistant sur un projet qui n’existe pas reçoit le même refus que sur un
  projet que le compte ne lit pas ; pour les étapes, les jalons, les photographies du planning et la migration d’un projet, ce
  refus peut encore différer (limite connue).
- L’échange entre deux postes physiques n’est pas prouvé ; les essais utilisent un point et deux postes en processus sur une
  même machine.

## Jours de travail de chaque personne (rubrique « Mes jours de travail »)

La rubrique **Mes jours de travail** (rangée sous « Plus » dans le menu « Personne seule ») sert à noter, pour chaque personne : son
**rythme de semaine** (une ou deux semaines, la seconde ancrée sur un lundi ; matin ou après-midi seulement), les **jours où elle ne
travaille pas**, et les **jours travaillés quand même**. Aucun motif d’absence n’est demandé ni gardé.

- **Qui écrit.** Chaque personne écrit les siens, rattachés à **son compte** (un compte qui change son nom affiché ne touche jamais les
  jours d’un autre). L’**Administrateur** écrit ceux de tout le monde, avec ou sans compte ; une personne **sans compte** (un
  prestataire) est rattachée à son nom, et l’Administrateur seul écrit ses jours. Tout autre compte est refusé par l’application,
  et ce refus est inscrit au Journal. En espace individuel, la seule personne écrit tous les jours.
- **Qui lit.** Chaque personne lit les siens ; l’Administrateur et les comptes qui lisent tout l’espace lisent ceux de tous. Un
  compte limité à un projet ne voit à l’écran que ses propres jours, **sauf au planning** : les jours non travaillés d’une personne
  sont montrés sur la barre de **tout élément dont elle est nommée responsable**, pendant la période de cet élément (barre
  hachurée), à tout compte qui lit ce planning. Rien n’est montré d’une personne qu’aucun élément lu par le compte ne nomme
  responsable ; mais **un compte qui écrit un élément peut y nommer n’importe quelle personne**, avec les dates de son choix, et
  voir ainsi ses jours non travaillés sur ces dates.
- **Rythme daté.** Un rythme vaut **à partir de sa date** : le passé garde l’ancien. Un rythme « comme l’équipe » remet les jours de
  l’équipe à partir de cette date.
- **Jour retiré.** Retirer un jour ne le supprime jamais : il est gardé, marqué « retiré », et se rétablit d’un geste.
- **Journal.** Il dit **qui** a changé les jours de **qui**, sans aucune date.
- **Exception accordée par le propriétaire (D-136, Q2).** Les dates de chaque personne sont **copiées sur les ordinateurs de toute
  l’équipe**, y compris ceux dont le compte ne lit pas tout l’espace : elles y sont sur le disque, et à l’écran seulement pour la
  personne, l’Administrateur, les comptes qui lisent tout l’espace et, au planning, les comptes qui lisent ce planning : sur la
  barre de tout élément dont elle est nommée responsable, pendant la période de cet élément. Un compte qui écrit un élément peut y
  nommer une personne et en choisir les dates : il voit alors ses jours non travaillés sur ces dates. L’export anonymisé retire les noms ; le dossier de récupération n’en garde rien.

**Limite actuelle.** Pour l’instant, les **règles d’échéance du tableau**, les **rappels**, les **messages**, les **boutons d’échéance** (« dans N jours de travail », « N jours de travail après » d’une carte qui se répète), les **répétitions « tous les N jours de travail »**, la **charge**, le **planning** et les **écarts des références** comptent ces jours
(voir « Jours de travail de l’équipe » ci-dessous) ; l’**échéance d’un prêt** se compte aussi en jours de travail, mais jamais
avec les jours d’une personne (voir le [chapitre 16](16-partage-de-projet.md)). Les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont toutes celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent comptées en jours du calendrier. Mettez tous les postes et le point de synchronisation à jour avant de régler une répétition « tous les N jours de travail » ou de changer la façon de compter d’une répétition : un poste resté sur une version ancienne refuse les fichiers de projet des postes à jour et ne rejoint pas l’équipe ; déjà membre, il ne voit ni cette répétition ni ce changement ; s’il modifie ou met en pause cette répétition, ou change le réglage de l’échéance qui se répète de la même carte, le point refuse ce réglage quand il porte l’autre façon de compter que celle enregistrée au point ; si un geste suivant a ramené la répétition dans la façon de compter de l’auteur, sa modification est acceptée et réécrit la répétition avec ses valeurs ; une carte qu’il crée à une date de l’ancienne façon de compter est gardée, une échéance qu’il fait avancer compte encore à l’ancienne façon, et s’il décoche puis recoche « Répéter l’échéance », l’échéance compte de nouveau à l’ancienne façon ; un point resté ancien refuse la répétition et le changement : la répétition « tous les N jours de travail » reste sur le poste qui l’a faite jusqu’au prochain réalignement de ce poste ; un changement de la façon de compter refusé par ce point déclenche ce réalignement à la même synchronisation : s’il aboutit, la copie reprend l’état du point, et le changement, la répétition neuve et toute autre écriture refusée de ce poste sont gardés dans le dossier de récupération ; s’il n’aboutit pas, le poste garde le changement refusé jusqu’au prochain réalignement réussi, essayé à chaque synchronisation. Dans les deux cas, un réglage de la même répétition encore à envoyer n’est pas appliqué à la copie réalignée : il reste à envoyer, puis le point le refuse en disant que la façon de compter a été changée sur un autre poste. Un poste d’une version sans
cette fonction ne peut pas rejoindre l’équipe tant qu’il n’est pas mis à jour. **Mettez tous les postes à jour avant de dater le
rythme de l’équipe** : un poste déjà membre resté sur une version ancienne saute ce changement (l’écran de synchronisation le
compte parmi les opérations « non appliquées ici ») et ne le rattrape pas après sa mise à jour : ce poste ne montre pas ce rythme
daté (limite connue, aucun rattrapage automatique pour l’instant) ; ses enregistrements qui ne touchent pas au rythme ne le retirent pas. Un rythme qui change au milieu d’une période
comptée s’applique jour par jour : chaque jour compté prend le rythme en vigueur ce jour-là. Le rythme de l’équipe est daté lui aussi (voir « Jours de travail de l’équipe ») : un nouveau rythme vaut à partir de sa date.

### Jours de travail de l’équipe

Dans la rubrique **Mes jours de travail**, sous vos propres jours, la partie **Jours de travail de l’équipe** donne le calendrier que
tout le monde partage. **Tout le monde le voit ; l’Administrateur seul le change** (en espace individuel, la seule personne).

- **Jours de la semaine** : cochez les jours travaillés par l’équipe. Sans réglage, l’application compte lundi à vendredi hors fériés, jours de départ. Changer
  le rythme demande la date **« à partir du »** (aujourd’hui, proposée d’office) : le nouveau rythme vaut à partir de ce jour et les jours
  d’avant gardent l’ancien. Les cases montrent le rythme en vigueur à la date choisie : changer la date les remet sur celui de ce jour-là.
  La liste **Rythme dans le temps** dit le rythme de départ (« avant le … ») puis chaque date ; une date se retire
  (gardée, marquée « retiré ») et se rétablit d’un geste. Une date déjà passée est permise (correction) : l’écran le dit, et les jours
  écoulés depuis cette date sont alors comptés avec le nouveau rythme. De même, retirer un rythme déjà commencé fait compter les jours
  écoulés depuis sa date avec le rythme d’avant : l’écran le dit aussi. Enregistrer sans toucher au rythme (une fermeture seulement) ne
  renvoie pas la liste des rythmes : un rythme daté ajouté entre-temps depuis un autre poste reste en place.
  Une personne sans rythme propre suit celui de l’équipe, jour par jour.
- **Fermetures** : une période où l’équipe ne travaille pas (pont, fermeture annuelle). Elle vaut pour tous, sauf pour la personne
  qui note ce jour travaillé.
- **Jours fériés** : les fériés légaux de métropole sont proposés d’office et comptés comme non travaillés ; décochez un férié pour le
  travailler une année donnée. La case **Alsace-Moselle** ajoute le Vendredi saint et le 26 décembre. Les fériés d’outre-mer et les jours
  propres à votre structure se notent comme des fermetures.
- **Journal** : chaque changement est inscrit avec ses dates (ce sont des jours de l’équipe, rien de personnel).
- Un rythme particulier de l’équipe (demi-journées, deux semaines), posé autrement, est gardé tel quel et dit.

**Les règles d’échéance du tableau, les rappels, les messages, les boutons d’échéance, les répétitions « tous les N jours de travail », la charge, le planning, les écarts des références et l’échéance des prêts comptent ces jours ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont toutes celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent comptées en jours du calendrier.**

### Demander une absence et la faire valider (sur ce poste)

En **espace d’équipe**, la rubrique **Mes jours de travail** propose aussi, sous vos jours, de **demander une absence** et de la
faire **valider** par un autre compte du même poste. **La validation est une aide ; elle n’est pas exigée** : chacun écrit toujours
ses propres jours directement, sans rien demander.

- **Demander.** Vous indiquez le premier jour, le dernier jour et la partie de journée (journée, matin, après-midi). **Aucun motif**
  n’est demandé ni gardé, sous aucune forme. Vous demandez pour vous-même seulement. Tant qu’elle n’est pas décidée, vous pouvez
  **retirer** votre demande ; elle reste gardée, marquée « retirée ».
- **Valider ou refuser.** Un **Administrateur**, ou votre **responsable (N+1)** direct s’il est renseigné sur votre compte, clique
  « Valider » ou « Refuser », sans texte : un refus est donné sans commentaire. **Personne ne valide sa propre demande**, même un
  Administrateur. L’application ne valide **jamais automatiquement**, même après un délai. Le droit de valider est relu à chaque
  geste : un Administrateur qui ne l’est plus, un responsable remplacé, ne lisent plus la demande.
- **Inscrire.** Une demande validée **ne compte dans aucun calcul** (échéances, charge, planning) tant que l’absence n’est pas
  **inscrite** dans les jours de la personne. L’Administrateur qui valide l’inscrit dans la foulée. Un responsable qui n’est pas
  Administrateur n’écrit pas les jours d’autrui : la personne voit « validée par … — à inscrire » et clique **Inscrire dans mes
  jours**. L’absence inscrite est une absence comme les autres : si vous la retirez de vos jours, la demande redevient « à inscrire ».
- **Qui voit la demande.** Vous, et les comptes qui peuvent la valider à cet instant. Aucun autre rôle, même celui qui lit tout
  l’espace, ne lit une demande. Rien n’est inscrit au Journal pour une demande, un retrait, un refus ou une validation : qui a
  demandé, qui a décidé et quand sont gardés dans la demande. L’absence inscrite laisse au Journal la ligne habituelle (qui a changé
  les jours de qui, sans les dates).
- **La demande reste sur ce poste.** Elle n’est pas envoyée aux autres postes par la synchronisation et ne figure ni dans l’export,
  ni dans l’export anonymisé, ni dans un fichier de projet. Elle figure dans la **sauvegarde complète** de ce poste, et là
  seulement : dates et états, sans motif. Cette sauvegarde peut quitter le poste : restaurée sur un autre ordinateur, elle y rend
  les demandes ; quand elle sert d’état initial d’un point, le point vide la table des demandes à son chargement. Dans une équipe
  à plusieurs postes, la demande n’est visible que sur le poste où elle a été faite : la personne qui valide doit ouvrir son compte
  sur ce poste. Seule l’absence inscrite est copiée sur les autres postes, comme toute autre absence.

**Limites.** Un Administrateur seul dans l’équipe et sans responsable ne peut faire valider sa demande par personne : il écrit ses
jours directement. Une personne sans compte ne fait pas de demande : l’Administrateur écrit ses jours. Aucune notification n’est
envoyée : la personne qui valide voit le nombre de demandes en attente en ouvrant la rubrique. Comme pour tous les droits de ce
chapitre, ces règles sont appliquées par l’application, sur des comptes **sans authentification** tant qu’aucun code n’est
exigé, et les fichiers de l’espace se lisent hors de l’application : les comptes d’un même poste partagent le même disque.

- **Demandes qui se chevauchent.** Seule une demande en attente aux mêmes dates et à la même partie de journée est refusée :
  deux demandes en attente qui se chevauchent (par exemple du 10 au 14 mars et du 12 au 13 mars) sont acceptées et se décident
  séparément.
- **Absence déjà couverte.** « Inscrite » se lit sur une absence aux mêmes dates et à la même partie de journée. Une demande
  validée déjà couverte par une absence plus large (saisie directement) reste donc « à inscrire » ; l’inscrire ajoute une seconde
  absence dans la plus large, sans effet sur les calculs.
- **Jours saisis au nom de la personne avant son compte.** Si l’Administrateur a écrit les jours d’une personne par son nom avant
  la création de son compte, inscrire l’absence masquerait ces jours saisis à son nom. L’application refuse alors l’inscription et
  le dit, y compris à la personne elle-même, qui ne lit pas cette ligne : la demande reste « à inscrire » jusqu’à ce qu’un
  Administrateur ait reporté ces jours sur le compte.
- **Longues listes.** Les demandes en attente sont toujours montrées, d’abord (dans la limite de 1 000) ; au-delà des 500 demandes
  décidées ou retirées les plus récentes, les plus anciennes ne sont plus montrées (elles restent gardées).

## Refus et aperçu des permissions

Tout ce qui n’est pas accordé est refusé. Le refus est expliqué et tracé au journal. Le refus dit l’opération par son nom en
français ; le nom technique reste au Journal, pour l’administrateur. *(EQUIPE-DROITS, étape 3b.)*

![Opération refusée](images/access-02-refus.webp)

Le tableau **Permissions effectives** montre, pour un compte et une portée, ce qui est accordé et par quel rôle. Le
dépliant « Règles et limites du contrôle des droits » détaille les limites (pas d’élévation de privilèges, écritures
indirectes).

![Permissions effectives](images/access-03-apercu.webp)

Une note « Conséquences pour ce compte » avertit des effets surprenants d’un rôle (par exemple un droit d’écriture
sans droit de lecture : aucun projet visible).

![Conséquences pour ce compte](images/access-05-consequences.webp)

## Travailler à plusieurs postes — non disponible de bout en bout

> `STATUS.md` décrit UC-42 comme « intégré (Linux, postes simulés) hors équipe complète (SD, en pause) » : le point sur ce poste (C6) et les assistants d’équipe (C7 (a)
> à (c)) sont intégrés. **Rejoindre une équipe depuis un autre PC n’est pas prouvé de bout en bout** : le parcours
> e2e ouvre bien l’espace d’équipe rejoint ; l’enregistrement du jeton et l’inscription du poste y échouaient faute
> de coffre sous Linux, et ont été **exercés avec succès sous Windows** avec un coffre réel DPAPI (recette du
> 2026-10-07, deux instances isolées sur un même poste). Restent non prouvés : le déroulé entre **deux postes
> physiques** distincts, et les fichiers (documents, pièces jointes, enregistrements) ne sont pas synchronisés.

### Héberger le point sur ce poste

Section **Point sur ce poste** (après le passage en espace d’équipe) : choisissez le **Dossier du point**, puis **Créer
et démarrer le point**. Le **jeton d’amorçage** n’est affiché **qu’une seule fois** : notez-le, puis **J’ai noté le
jeton**. Par défaut, le point écoute seulement sur ce poste (« Joignable depuis » : « ce poste seulement ») ; le choix
« les autres postes du réseau » exige un certificat et une clé (HTTPS) et n’est pas vérifié hors de ce poste. **Arrêter le point**, **Démarrer le point** et
**Sauvegarder** (archive du dossier du point) sont disponibles. Le point n’est pas relancé automatiquement au
démarrage de l’application.

> **Point à certificat autosigné** (`docs/exploitation/POINT_SYNCHRONISATION.md`, §6) : l’empreinte du certificat du
> point se saisit dans trois écrans (`STATUS.md`, UC-42 : « écrans de saisie intégrés au moment C MC36 (configuration
> et déménagement) et au moment C MC38 (« Rejoindre une équipe », P `9302753`, fonction de normalisation de K) ; Windows
> non vérifié ») : [Rejoindre une équipe](#mettre-en-place-léquipe), [Point de synchronisation](#point-de-synchronisation)
> et [Point déménagé](#point-déménagé-à-une-nouvelle-adresse--windows-non-vérifié).
>
> Sans empreinte saisie, un poste ne joint pas un point à certificat autosigné : le message dit « Certificat du point
> non reconnu (DEPTH_ZERO_SELF_SIGNED_CERT) : certificat autosigné, d’une autorité interne, expiré ou à un autre nom.
> Rien n’a été envoyé. … ». Dans **Rejoindre une équipe**, rien n’est fait. Dans le formulaire d’adresse de **Point de
> synchronisation**, et à l’étape 3 de **Mise en place de l’équipe** (qui n’a pas de champ d’empreinte : saisissez alors
> l’empreinte dans **Point de synchronisation**), l’adresse s’enregistre, mais les échanges avec le point sont refusés de
> la même façon (par exemple l’émission des jetons à l’étape 4). Au déménagement (**Point déménagé**), sans empreinte,
> vers un point à certificat non reconnu, le message est le même (« Certificat du point non reconnu (…) : … ») et
> l’adresse n’est pas changée.

![Point créé : jeton affiché une fois](images/hosting-01-jeton.webp)

![Point relancé à la même adresse](images/hosting-02-en-marche.webp)

### Mettre en place l’équipe

Section **Mise en place de l’équipe** : un assistant en étapes.

1. **Sauvegarder l’espace maintenant…** avant tout changement.
2. Ouvrir **Membres et rôles** pour passer en espace d’équipe et créer les comptes.
3. Enregistrer l’**adresse du point** (HTTPS exigé hors de ce poste) ; un lien mène à **Point sur ce poste**.
4. Émettre le **jeton de chaque compte** (affiché une seule fois ; bouton **Copier le jeton** : le jeton est effacé du
   presse-papiers après 60 s, à la fermeture du panneau ou de l’application, s’il s’y trouve encore ; copié au clavier (Ctrl+C), il n’est pas effacé par l’application), et le **révoquer** si besoin : le point le refuse ensuite. L’écran prévient qu’une fois
   copié, le jeton passe par le presse-papiers du système : son historique peut le garder, et sa synchronisation entre
   appareils, si elle est activée, l’envoyer hors de ce poste.

![Assistant après la sauvegarde](images/team-setup-01-sauvegarde.webp)

![Jeton d’un compte, affiché une seule fois](images/team-setup-02-jeton.webp)

**Rejoindre une équipe** demande l’adresse du point, le jeton du compte, un dossier vide et, si le point a un
certificat autosigné ou d’une autorité interne, l’**Empreinte du certificat du point (facultatif)** donnée par
l’administrateur du point (64 caractères hexadécimaux, deux-points et espaces admis ; une saisie illisible est refusée
avec un message, sans rien envoyer). Il est proposé dans l’assistant (onglet **Rejoindre une équipe**) et sur
l’**accueil**, sans espace ouvert. Les refus sont expliqués (jeton trop court ou révoqué, dossier non vide). Le bouton
est **Rejoindre l’équipe**.

![Rejoindre : refus d’un dossier non vide](images/team-setup-03-rejoindre.webp)

Dans le parcours e2e (`team-setup.spec.ts`, point local en HTTPS à certificat autosigné), une empreinte illisible est
refusée, la jonction sans empreinte puis avec une mauvaise empreinte échoue, et avec la bonne empreinte l’espace
d’équipe est téléchargé et ouvert. Ce parcours d’épinglage a été **exercé sous Windows** à la recette du 2026-10-07
(coffre réel DPAPI : jonction complète et poste inscrit). Sur la
capture, produite sous Linux, les notifications visibles sont celles des essais refusés juste avant (sans empreinte : « Certificat
du point non reconnu (DEPTH_ZERO_SELF_SIGNED_CERT) : … Rien n’a été envoyé. … » ; mauvaise empreinte : « Le certificat présenté par le point n’a pas l’empreinte épinglée sur ce
poste… ») et celle du coffre du poste, indisponible : le poste n’y est pas inscrit. La synchronisation après la
jonction **n’est pas prouvée entre deux postes physiques**.

![Rejoint par HTTPS avec l’empreinte : espace ouvert, poste non inscrit faute de coffre](images/team-setup-05-rejoint-https-epingle.webp)

Avec un jeton valide, l’espace d’équipe est téléchargé depuis le point, restauré et ouvert. Dans l’environnement de
test sous Linux, le coffre du poste est indisponible : l’enregistrement du jeton et l’inscription échouent ensuite, et
l’application le dit ; sous Windows, où le coffre DPAPI est disponible, la jonction se termine par l’inscription du
poste. Tant qu’aucun compte n’est choisi sur ce poste, les opérations sont refusées : choisissez votre
compte dans **Membres et rôles**. Un jeton révoqué est refusé dès la tentative, avant toute ouverture, avec le
message « Le point refuse ce jeton : vérifiez son adresse et sa valeur. » Sur la capture, refaite sous Windows, Bob a
choisi son compte dans **Membres et rôles** et la section **Point de synchronisation** affiche « poste inscrit » ;
sans coffre (par exemple sous Linux), une notification dirait au contraire que ce poste n’est pas inscrit.

![Rejoint depuis l’accueil : espace ouvert, poste inscrit (coffre Windows), compte Bob choisi](images/team-setup-04-rejoint-depuis-accueil.webp)

### Point de synchronisation

La section **Point de synchronisation** montre l’état de la synchronisation de ce poste. En espace individuel, elle
indique « rien n’est activé ». En espace d’équipe, elle montre l’adresse et le profil d’hébergement du point, le jeton
de ce poste (gardé dans le coffre du poste) et le journal des opérations de ce poste. La réplication (entités du noyau et
droits de l’équipe) est testée sur serveur simulé ; un essai sur un point réel de ce poste existe, hors
`npm run verify`, et ne vaut pas vérification (UC-42, ligne de détail de l’état).

Depuis le moment C MC25 (`STATUS.md`, UC-42), quand le
point refuse une modification parce qu’une condition n’est pas remplie (par exemple un champ exigé par le cycle de la
méthode), le refus dit les faits et rien n’est renvoyé ; les messages citent les libellés des statuts.

#### Empreinte du certificat du point — Windows non vérifié

Dans la configuration du point, le champ **Empreinte du certificat du point (facultatif)** sert à un point dont le
certificat est autosigné ou vient d’une autorité interne. Saisissez l’empreinte SHA-256 donnée par l’administrateur du
point (64 caractères hexadécimaux, deux-points et espaces admis) ; une saisie illisible est signalée sous le champ et
rien n’est envoyé. Le jeton n’est alors envoyé qu’à un point qui présente ce certificat ; **ni l’autorité, ni le nom,
ni les dates du certificat ne sont contrôlés**. Champ vide : validation habituelle du certificat (ou empreinte déjà
épinglée gardée). Une empreinte épinglée est affichée (« Empreinte épinglée pour cette adresse ») avec le bouton
**Retirer l’empreinte**. Un certificat expiré dont l’empreinte est la bonne reste accepté ; au renouvellement du
certificat, l’empreinte change et la nouvelle est à saisir sur **chaque** poste (§6 de
`docs/exploitation/POINT_SYNCHRONISATION.md`). La capture ci-dessous montre le champ vide ; aucune ne montre encore une empreinte saisie.

![Point de synchronisation (configuration seulement)](images/sync-01-configuration.webp)

### Point déménagé à une nouvelle adresse — Windows non vérifié

En espace d’équipe, la section **Point de synchronisation** contient le cadre **Point déménagé à une nouvelle
adresse**, pour le cas où le point de l’équipe change de serveur ou de nom. Il est réservé aux comptes qui ont la
permission « Suivre le point déménagé à une nouvelle adresse » ; sinon l’écran le dit (« Réservé aux comptes qui ont
la permission … : le compte utilisé ici ne l’a pas. Demandez-la à un administrateur de l’équipe. »).

1. Saisissez la **Nouvelle adresse du point** (adresse `https`, `http` seulement vers ce poste lui-même) et, si
   besoin, le **Profil d’hébergement à la nouvelle adresse** (« inchangé » par défaut) et l’**Empreinte du certificat
   du point (facultatif)**. Champ vide : l’empreinte déjà épinglée est attendue à la nouvelle adresse, sauf si vous
   cochez **Aucune empreinte à la nouvelle adresse** (épinglage retiré ; validation habituelle du certificat).
2. **Suivre le point à cette adresse** : avant tout envoi du jeton, l’application lit l’identité du point à la
   nouvelle adresse (jusqu’à 10 s).
   - Si c’est **un autre point**, rien n’est changé et aucun jeton n’y est envoyé ; pour rejoindre ce point, l’écran
     renvoie à l’assistant « Rejoindre une équipe ».

![Autre point : déménagement refusé](images/sync-move-01-refus.webp)

   - Si c’est **le même point**, « Adresse changée : … » : la file d’envoi est conservée, sans réinscription.

![Même point : adresse changée](images/sync-move-02-accepte.webp)

> L’écran le rappelle : sans empreinte épinglée, l’identité du point est publique. Elle protège d’une erreur
> d’adresse, pas d’un serveur hostile qui la recopierait ; vérifiez l’adresse avant de valider. Avec une empreinte,
> l’identité est lue sur la connexion épinglée : un serveur sans le certificat du point est refusé.

### Sortie de ce poste de l’équipe — Windows non vérifié

Le cadre **Sortie de ce poste de l’équipe** (permission « Faire quitter l’équipe à ce poste ») arrête la
synchronisation de ce poste avec le point. **Faire quitter l’équipe à ce poste…** ouvre une confirmation qui liste les
conséquences avant d’agir : le nœud de ce poste est détaché au point, le jeton et l’adresse du point sont effacés sur ce
poste, les opérations non encore envoyées sont gardées ici et présentées au journal, les copies de contenus partagés
par l’équipe (transcriptions) reçues sur ce poste en sont retirées, aucune autre donnée de l’espace n’est effacée, et
le retour au mode individuel reste possible.

![Confirmation de la sortie](images/sync-leave-01-confirmation.webp)

**Quitter l’équipe** : « Ce poste a quitté l’équipe », avec le nombre d’opérations non envoyées gardées ici ; l’état
du poste est affiché, et le retour au mode individuel se fait dans **Membres et rôles**. Dans le parcours e2e (poste
sans coffre), le nœud du poste est illisible : le message le dit (« non détaché au point »).

![Résultat de la sortie](images/sync-leave-02-resultat.webp)

> Pendant une synchronisation de cet espace, l’inscription du poste, le suivi d’un point déménagé et la sortie de
> l’équipe sont refusés, sans rien changer : « Synchronisation en cours pour cet espace : attendez la fin du cycle avant
> … (rien n’est changé). » Une synchronisation peut durer jusqu’à environ 30 minutes d’envoi, plus la réception.
> Inversement, pendant l’un de ces changements, **Synchroniser maintenant** n’est pas lancé (« Changement du lien de ce
> poste au point en cours … : synchronisation non lancée ; réessayez à la fin de ce changement. »). Raison : une sortie
> faite pendant un envoi repris faisait refuser pour toujours, au point, les opérations encore en route (relecture
> croisée du 2026-10-16). Vérifié sous Linux seulement.

> **Deux personnes modifient la même note** (notes générales d'une réunion, notes d'un point d'ordre du jour, compte associé à un rôle de projet) : le point garde la première valeur reçue, la seconde apparaît dans **Point de synchronisation › Conflits de synchronisation** avec les deux valeurs ; « Saisir… » (notes générales) ou « Prendre acte » règle le conflit et les deux postes retrouvent la même valeur à la synchronisation suivante. Vérifié sous Linux, deux instances d'une même machine.
