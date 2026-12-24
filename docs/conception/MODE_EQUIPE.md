# Mode équipe : architecture

Page de choix de la branche `version-2` (D-530, D-531), écrite le 24/12/2026 avant le code. Chaque point est marqué **[confirmé]**
(décision du propriétaire), **[vérifié]** (code lu ou essai lancé), **[proposé]** ou **[ouvert]**.

## La réponse courte

**[proposé]** Chaque personne garde sa base complète sur son ordinateur et travaille sans réseau. Chaque enregistrement produit un
**lot de changements**, signé par l'ordinateur et chiffré. Les lots passent par un **dossier partagé** ou par un **petit serveur** :
même lot, même contrôle, seul le transport change. Aucun transport ne lit le contenu.

Deux postes qui ont reçu les mêmes lots ont le même état, quel que soit l'ordre d'arrivée. Une saisie écartée est gardée et montrée.

## Ce qui est déjà décidé

| Point | Source |
|---|---|
| Local d'abord ; jamais de serveur, d'abonnement ou d'IA obligatoire | D-01, D-26 **[confirmé]** |
| L'équipe choisit où passent ses données : dossier partagé ou petit serveur, les deux seront construits | D-26, REV-EQ-2, REV-EQ-3, carte du 24/12/2026 **[confirmé]** |
| Trois droits : Lecture (tout le projet), Modification et Suppression par rubrique ; des profils nommés | D-275, D-276, D-277 **[confirmé]** |
| Avancer une tâche répétée est une Modification | D-279 **[confirmé]** |
| Accès retiré : les heures faites restent au projet, les heures prévues passent à qui reprend | D-278 **[confirmé]** |
| Plusieurs ordinateurs par personne, chacun retirable | REV-EQ-4 **[confirmé]** |
| Pas de serveur de coédition fourni | REV-EQ-1 **[confirmé]** |
| Documents, comptes rendus et pièces lisibles dans le dossier du projet, par qui a accès au dossier | D-485 **[confirmé]** |
| Son, transcriptions et notes privées ne quittent pas le poste | D-303, D-485 **[confirmé]** |

## Pourquoi ne pas reprendre l'ancien code

L'ancien mode équipe (retiré par D-313, dernière version : `02ff0408b`) faisait **rejouer chaque appel** par un serveur, puis par chaque
poste. **[vérifié]** Ses cinq conflits à deux postes (D-47) avaient trois causes, toutes dues au rejeu : écriture invisible pour la
détection, texte dépendant de l'ordre, valeur recalculée ailleurs. Un document généré ne se rejoue pas. Et sans serveur, personne ne
fixe l'ordre.

**[proposé]** On échange donc **les lignes changées**, relevées dans la transaction. L'ancienne objection était que cela contourne les
droits : ici, chaque poste contrôle le droit de l'auteur sur chaque ligne reçue, avant de l'écrire.

Repris de l'ancien code, à relire avant emploi : l'horloge (`core/sync/hlc.ts`), les rubriques et profils
(`core/access/profiles.ts`, `domains.ts`), la place des méthodes (`catalog.ts`), des écrans (`features/access`, `team-setup`,
`sync`) et leurs essais. Repris du produit : les portées de tables (`tableScopes`), les données propres au poste
(`replication.stationTables`), les contrôles d'un fichier de projet reçu (`projectfile/verify.ts`), les signatures
(`projectfile/signature.ts`), les enveloppes de clé (`workspace/recovery-key.ts`), l'accès aux partages (`src/backend/shared`).

## Les mots

| À l'écran | Dans le code | Sens |
|---|---|---|
| Équipe | `team` | des personnes, leurs ordinateurs, les projets partagés ; une équipe au plus par Espace de travail |
| Membre | `member` | une personne de l'équipe, liée à une fiche de personne |
| Ordinateur | `device` | un poste d'un membre : une clé de signature et une clé de chiffrement |
| — | `scope` | ce qui s'échange ensemble : l'équipe (méthodes, personnes, modèles) ou un projet |
| — | `op` | un lot de changements : une transaction, une portée |

Un projet n'est partagé que par un geste. Un projet non partagé ne sort jamais. L'Espace de travail reste personnel.

## Le lot de changements

Contrat : `src/core/contracts/team.ts`.

- **Relevé** : des déclencheurs temporaires de SQLite notent les lignes écrites, dans la transaction. Rien n'est ajouté au schéma, et
  aucune écriture n'est oubliée, même celle d'un module neuf. **[vérifié]** 40 000 écritures relevées en 0,18 s ; une annulation les
  retire ; un interrupteur coupe le relevé pendant l'application d'un lot reçu. `INSERT OR REPLACE` ne signale pas la
  ligne remplacée : ses emplois actuels ne visent que des tables propres au poste, et un essai devra le garder vrai.
- **Case** : une colonne d'une ligne. Un champ JSON déclaré (`items.fields`…) se découpe par clé, pour que deux personnes changent deux
  champs de la même fiche sans se gêner.
- **Numéro** : un compteur par ordinateur et par portée, sans trou, et l'empreinte du lot d'avant. Un lot manquant ou réécrit se voit.
- **Ce que l'auteur avait reçu** (`seen`) : le dernier lot de chaque ordinateur, numéro et empreinte. Un lot n'est jugé qu'une fois ceux-là
  reçus. C'est aussi ce qui distingue « après » de « en même temps ».
- **Colonnes propres au poste** : `rev`, `events.seq`, la chaîne du Journal. Elles se recalculent ici. Un numéro propre au poste ne part jamais,
  ni dans une colonne qui le cite : l'événement voyage sous son `id`.
- **Effet net** : une ligne au plus par clé dans un lot. Un texte de plus de 256 Kio (une méthode) part comme contenu à part.
- **Version** : un lot porte la liste des migrations de l'auteur, en empreinte. Un poste plus ancien garde le lot et demande la mise à jour ; un
  poste plus récent l'accepte si les tables et colonnes citées existent encore.

## Réunir deux saisies

Règle dans `src/core/team/merge.ts`, éprouvée par ordres d'arrivée tirés au hasard.

Chaque case garde **toutes les écritures qu'aucune autre n'avait vues**. La plus récente (horloge logique) se montre. S'il en reste
d'autres, de valeur différente, c'est un conflit. Une nouvelle saisie, faite en ayant tout vu, le referme.

| Situation | Résultat |
|---|---|
| Deux champs différents de la même fiche | les deux gardés |
| Le même champ, même valeur | rien à dire |
| Le même champ, deux valeurs | la plus récente se montre, l'autre est gardée : « À vérifier » |
| « Modifié le », « modifié par » | la plus récente, sans alerte |
| Une ligne retirée ici, modifiée là | elle reste, et c'est dit |
| Suppression définitive | elle l'emporte toujours, et efface aussi les valeurs écartées |
| Deux tâches créées hors ligne avec le même numéro | la première garde A-12, l'autre prend le numéro suivant ; le Journal le note |
| Deux lignes interdites ensemble (même lien deux fois) | une seule reste, la plus ancienne |
| Boucle entre tâches (A après B, B après A) | le lien le plus récent est mis de côté, et c'est dit |
| Deux décisions de jalon en même temps | les deux au Journal, la dernière compte, conflit montré |
| Deux versions d'un document | les deux gardées ; la plus récente est la version en cours |

**[proposé]** Aucun conflit ne bloque le travail. L'IA ne tranche jamais un conflit.

### Refuser après coup

Un retrait d'accès peut arriver après les lots qu'il refuse. Trois règles :

1. **Reçu et accepté sont deux choses.** Un lot refusé compte comme reçu : ceux qui l'avaient vu ne restent pas en attente.
2. **L'état ne dépend que des lots acceptés.** Les cases touchées par un lot devenu refusé se recalculent depuis les lots gardés, et la valeur qu'il
   avait dépassée revient.
3. **Un lot se garde tant qu'un ordinateur actif ne l'a pas reçu**, même dépassé, même effacé. Ensuite aucune coupure honnête ne peut l'atteindre : le
   contenu d'une suppression définitive disparaît alors pour de bon.

### Du registre aux tables

Une contrainte de la base ne refuse jamais un lot, sinon le résultat dépendrait de l'ordre. Le registre garde tout ; les tables en sont l'image.

- **Parent absent** : une ligne dont le parent obligatoire est retiré ou effacé ne s'écrit pas dans la table. Elle revient avec lui.
- **Numéros et noms uniques** (référence d'une fiche, code d'un projet, nom d'une personne, numéro de version) : en cas de double, la ligne créée la
  première garde le sien ; les suivantes en reçoivent un dérivé, calculé partout de la même façon et jamais envoyé comme une saisie.
- **Horloge fausse** : un lot trop en avance sur l'heure du poste attend, il n'est pas refusé. À l'envoi, la saisie reste ici et la personne est prévenue.

## Membres, droits et retrait

- Le créateur ouvre l'équipe : son ordinateur signe l'acte de départ. Toute la suite (invitation, profil, retrait) est une chaîne de lots
  signés, contrôlée par chaque poste (`src/core/team/acts.ts`). L'invitation porte l'empreinte du lot d'ouverture.
- **Rang des administrateurs** : on ne retire, ne nomme ou n'équipe que quelqu'un nommé après soi. Deux retraits croisés n'ont donc qu'une issue, même
  si l'un antidate. Conséquence : personne d'autre ne retire le créateur. **[confirmé]** le 2026-12-24 : un autre administrateur doit pouvoir le retirer ; à faire (D-545)
- Personne ne se retire ni ne se démet lui-même comme membre (un voleur le ferait) : on part en retirant ses ordinateurs.
- Un ordinateur retiré n'exclut plus personne. Entre deux ordinateurs d'une même personne qui se retirent l'un l'autre sans s'être vus, les deux
  sortent. Un administrateur retire le volé : ce que le voleur a fait ensuite tombe, le travail écarté revient.
- Un membre retiré qui revient reçoit un nouveau membre, relié
  à la même fiche de personne.
- **Deux lots sous le même numéro** (poste copié, fraude) : chaque lot cite l'empreinte de ceux qu'il a reçus, donc cela se voit. La preuve, déposée par
  n'importe quel membre, écarte l'ordinateur à partir de là dans cette portée ; il ne reçoit plus de clé, et un administrateur le
  retire.
- **Deux qualités hors profils** : administrateur de l'équipe, et responsable d'un projet (tous les droits sur lui, dont le partage).
- **Contrôle, deux fois** : avant l'écriture, sur le poste de l'auteur (le geste est refusé avec sa raison) ; à la réception, sur chaque
  poste, ligne par ligne : table et type d'élément donnent la rubrique, le genre d'écriture donne le droit.
- **Retrait ou baisse de droit** : l'acte porte le dernier lot reçu de chaque ordinateur concerné (la coupure). Ce qui vient après est jugé
  selon la **nouvelle** règle, partout de la même façon : refusé après un retrait, limité aux nouveaux droits après une baisse. Un retrait doit citer chaque portée :
  celles qu'il oublie se complètent d'elles-mêmes au passage d'un administrateur (`openCuts`).
- **Un administrateur reçoit les lots de tous les projets partagés**, même sans en avoir la clé : il contrôle leur signature et leur suite, sans
  pouvoir les ouvrir. C'est ce qui lui permet de compléter un retrait partout. Un lot reçu fermé s'ouvre plus tard si la clé lui est remise.
- **Tâche répétée** (D-279) : l'archivage de la fiche avancée est accepté avec le seul droit de Modification quand le même lot crée la suivante de la
  même série. Le poste qui reçoit le lit dans les lignes, jamais dans le nom du geste.
- Un lot refusé reste sur le poste de son auteur, lisible, à proposer à nouveau. Rien ne se perd en silence.
- **Limite** : un transport malveillant peut taire un retrait à un poste. Le nouveau secret d'échange empêche alors ce poste de lire la suite.
- **Limite à dire à l'écran** : une personne retirée garde ce qu'elle a déjà reçu. Les droits ne protègent pas les fichiers lisibles du dossier
  d'un projet : c'est le partage Windows qui le fait.

## Clés

- Par ordinateur : une clé de signature (Ed25519) et une clé d'échange (X25519), dans le coffre du poste, jamais dans la base ni dans une
  sauvegarde.
- Par portée : une clé d'échange de 32 octets, enfermée pour chaque ordinateur qui y a droit. Elle change à chaque retrait, et si une clé
  a été remise à quelqu'un d'écarté depuis (`usableKeyId`) ; les
  anciennes restent lisibles pour relire l'historique.
- Un lot est chiffré (AES-256-GCM), puis signé, en-tête compris.
- **Invitation** : l'administrateur donne un code à usage unique, valable sept jours, par un autre canal. L'invité demande à entrer, prouve qu'il
  a le code sans l'écrire, et un ordinateur d'administrateur lui remet les clés. L'écran des deux côtés montre le même mot de contrôle.
- **Base restaurée ou copiée** : deux ordinateurs auraient le même compteur. L'identité vit hors de la base ; si la base est en retard sur ce
  que l'ordinateur a déjà envoyé, elle prend une identité neuve, signée par l'ancienne, et rattrape le retard.
- Plus aucun administrateur joignable : une feuille de secours imprimée d'avance par un administrateur inscrit son nouvel ordinateur. **[proposé]**, à faire (D-547) :
  elle compte comme un ordinateur de plus de cet administrateur, n'ouvre que la portée « équipe » et sert une fois.

## Les deux transports

Même contrat (`TeamTransport`) : dernier numéro de chaque ordinateur, lire une suite, déposer une suite, déposer et lire un contenu.

| | Dossier partagé | Petit serveur |
|---|---|---|
| Installation | un dossier du réseau | un programme sur un ordinateur allumé, ou chez un hébergeur choisi |
| Délai visé | environ dix secondes | environ une seconde |
| Hors du bureau | par le VPN | oui |
| Ce qu'il voit | identifiants au hasard, dates, tailles | la même chose |
| Écriture | chaque ordinateur n'écrit que dans son propre sous-dossier : jamais deux auteurs sur un fichier | ajout seul, numéro contrôlé |
| Entrée | droits du partage | signature d'un défi par la clé de l'ordinateur ; accès de 24 heures au plus, coupé au retrait (US-055) |

- Dossier : `.project-os-equipe/`, un sous-dossier par ordinateur, des suites de lots qu'on ne réécrit jamais, un petit fichier « où j'en suis »
  remplacé d'un coup. Tout accès passe par le programme à part des partages (D-490).
- **Instantané** : l'état complet d'une portée, chiffré, signé par un administrateur ou un responsable du projet, avec ce qu'il contient. La portée
  « équipe » n'en a pas : ses lots se gardent tous et se rejouent depuis l'ouverture. Il fait entrer un nouvel ordinateur et permet
  de retirer les lots que tous ont reçus. Un ordinateur absent depuis 90 jours repart d'un instantané ; ses saisies non envoyées sont gardées.
- L'équipe peut changer de transport : les lots se recopient tels quels.

## Ce qui voyage

| Contenu | Portée | Remarque |
|---|---|---|
| Éléments, liens, tableau, planning, risques, budget, réunions, comptes rendus, commentaires, Journal du projet | projet | tables `project` et `link` d'aujourd'hui |
| Méthodes, modèles de documents, fiches de personnes, jours de travail, critères du portefeuille | équipe | ajout ou modification réservés (« Sur toute l'équipe ») |
| Temps, affectations, capacités | `time`, à part du projet | US-054 ; jamais dans le dossier du projet ; chacun modifie les siens, la rubrique Temps couvre ceux des autres |
| Taux des personnes | responsables du projet | **[confirmé]** le 2026-12-24 : le chef de projet voit ceux des personnes de son projet, les autres membres non ; à faire (D-544) |
| Notes écrites avec les heures | l'auteur, et qui gère les temps | **[confirmé]** le 2026-12-24 ; à faire (D-544) |
| Fichiers des documents et des pièces | projet | chiffrés par contenu ; rangés lisibles dans le dossier du projet quand le poste y a accès |
| Demandes et arbitrages du portefeuille | `admins` | **[confirmé]** le 2026-12-24 : administrateurs seulement, la Lecture d'un projet ne les ouvre pas ; à faire (D-543) |
| Son, transcriptions, notes privées, préférences, connexions et secrets | jamais | |

Un dossier de projet n'est tenu aujourd'hui que par un Espace de travail à la fois. En équipe, tous les postes s'en servent : un seul écrit
la copie chiffrée, chacun écrit les documents qu'il produit.

## Lots de travail

Ordre : le socle, puis les lots 2 à 6 ensemble, puis 7 à 12 ensemble.

| Lot | Contenu | Dépend de | Fichiers attribués | Décision |
|---|---|---|---|---|
| 1. Socle | contrat des lots, réunion des saisies, horloge, profils, calcul de l'équipe ; cette page | — | `src/core/team/`, `src/core/contracts/team.ts` | D-531 |
| 2. Relevé et application | déclencheurs, cases, application, numéros en double, boucles, recalcul après un refus, reprise après arrêt | 1 | `modules/team/changes/` | D-532 |
| 3. Équipe et clés | création, invitation, ordinateurs, retrait, clés, base restaurée | 1 | `modules/team/members/`, `modules/team/keys/` | D-533 |
| 4. Dossier partagé | dépôt, lecture, instantanés, ménage, partage qui coupe | 1 | `modules/team/transport/folder/` | D-534 |
| 5. Droits | rubrique de chaque table, refus avant l'écriture et à la réception, profils, gestes grisés avec leur raison | 1 | `modules/team/rights/`, `core/team/rights/` | D-535 |
| 6. Écrans de l'équipe | page Équipe, invitation, partage d'un projet, état des échanges | 1 | `renderer/features/team/` | D-536 |
| 7. À vérifier | conflits, saisies refusées, choix d'une valeur, Journal | 2, 6 | `features/team/review/` | D-537 |
| 8. Documents | contenus, versions simultanées, dossier de projet tenu à plusieurs, « ouvert par » | 2, 3, 4 | `modules/documents`, `projectfolder`, `projectcopy` | D-538 |
| 9. Temps et charge | temps, affectations, capacités, visa, reprise après un retrait (D-278) | 2, 5 | `modules/timesheets`, `resources`, `people` | D-539 |
| 10. Vie d'équipe | mentions, avis, « confié à moi », qui est là, qui modifie cette fiche | 2, 4, 6 | `modules/team/life/`, « Mon travail » | D-540 |
| 11. Petit serveur | programme, installation Windows et conteneur, sauvegarde, changement de transport | 3, 4 | `team-server/` (sous `src`), `modules/team/transport/server/` | D-541 |
| 12. Preuve | trois postes réels assemblés, coupures, arrêts brutaux, relecture de sécurité, guide, recette Windows | tous | `equipe/` (sous `tests`) | D-542 |

Un seul lot modifie le contrat : le 1. Un autre lot qui a besoin d'un changement le demande au fil du mode équipe.

## Comment on saura que c'est vrai

1. Trois postes, 10 000 gestes au hasard, livrés dans le désordre, en double et avec des trous : mêmes tables à la fin, colonnes propres au poste exceptées.
2. Un arrêt brutal à chaque étape d'un envoi et d'une réception : rien de perdu, rien en double.
3. Un lot réécrit, rejoué, signé par un autre ou au-delà du droit de son auteur : refusé partout.
4. Rien de lisible dans le dossier d'équipe ni sur le serveur (recherche de mots témoins).
5. Deux vrais ordinateurs Windows et un vrai partage, avec le propriétaire. Avant cela, UC-36 et UC-42 ne sont pas « vérifiés ».

## Points ouverts

- Seul administrateur parti ou ordinateur volé, sans autre administrateur : une nouvelle équipe, ou la feuille de secours (D-547).
- Reprise après une panne : sauvegarde remise sur un autre ordinateur, dossier d'échange perdu, équipe ouverte par erreur (D-546).
- Projet partagé dont le responsable est parti, ou déjà présent en copie chez un collègue (D-548).
- Changer le nom d'un membre, d'un ordinateur ou de l'équipe (D-549).
- Commenter un projet ouvert en Lecture : **[proposé]** oui, ses propres commentaires seulement ; le propriétaire peut dire non.
- Deux administrateurs qui se retirent l'un l'autre sans s'être vus : règle à écrire (D-545).
- Taux, notes des temps et arbitrages : décidés, ils ne partent pas tant que D-543 et D-544 ne sont pas faites.
- Mise à jour de Project OS dans une équipe : tous les postes doivent suivre ; jusque-là, les plus anciens attendent.
