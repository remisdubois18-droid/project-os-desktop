# 11. Extensions

Cas d’usage : UC-38. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `a7e7ec32`) |
|---|---|
| Extensions de contenu (méthodes, modèles) : inspection, installation, désactivation, désinstallation | Vérifié sous Linux (e2e `extensions.spec.ts`, `extension-origin.spec.ts`) |
| Créer une extension depuis l’espace | Vérifié sous Linux (e2e `extensions.spec.ts`) |
| Extensions qui exécutent du code : inspection, signature, accords de permissions | Intégré sous Linux (e2e `extensions-code.spec.ts`, `extensions-x3.spec.ts`, `extensions-schedule.spec.ts`, `extensions-apply.spec.ts`) |
| Exécution isolée du code | Intégré sous Linux (parcours isolé rejoué hors de l’écran, en utilisateur non root) ; **non activée sous Windows ni macOS** (refus explicite) |
| Vérification de sécurité des extensions à code (X4) | **Non terminée** (`STATUS.md`, UC-38 : « X4 non fait » ; revue indépendante « satisfait sous réserves sous Linux » ; essai d’évasion par code natif X4-1 à faire ; décision R-43 du 2026-10-01 : cet essai doit être mené sur un poste de recette Linux autorisé, « X4 reste « non fait » » jusque-là) |
| Compte rendu des écritures appliquées sans confirmation, avec rappel de l’accès au réseau (décision R-36) | Intégré sous Linux (`STATUS.md`, UC-38 : relance 3 de N « levée sous réserves » ; e2e `extensions-applied.spec.ts` avec un hôte d’essai simulé) ; compte rendu complet dans chaque ligne de l’activité, exécution planifiée comprise (`STATUS.md` : réserve LN5-1 levée) |

Une extension n’est **jamais obligatoire** : l’application fonctionne sans.

## Installer une extension de contenu

Une extension de contenu apporte des méthodes et des modèles de documents, sans code.

1. Rubrique **Extensions** (partie **Paramètres**), **Installer une extension…**, puis **Parcourir…** (fichier `.posext`).
2. L’application inspecte le fichier **sans rien écrire** et affiche le rapport d’inspection : nom, version,
   « Permissions demandées : aucune », « Code exécutable : aucun signalé », contenu ajouté.

![Rapport d’inspection](images/extensions-02-inspection.webp)

3. **Installer l’extension**. Elle apparaît « Active » ; ses méthodes portent la mention « Issue de l’extension … ».

![Extension installée](images/extensions-03-installee.webp)

Une extension de contenu qui contiendrait du code, un script ou un modèle à macros est **refusée dès l’inspection** :
le bouton d’installation reste désactivé.

![Extension de contenu refusée : code signalé](images/extensions-01-refus-code.webp)

La méthode apportée se choisit ensuite dans l’assistant **Nouveau projet**, comme les autres.

## Désactiver ou désinstaller

Bouton **Détails** de l’extension :

- **Désactiver…** (avec un **Motif**) : la méthode n’est plus proposée pour les nouveaux projets ; les projets
  existants restent intacts. La désactivation est réversible.
- **Désinstaller…** : « Aucune méthode, version, modèle ni donnée n’est retiré ». Les éléments restent disponibles.

![Extension désinstallée, éléments conservés](images/extensions-04-desinstallee.webp)

Chaque opération est inscrite au **Journal**.

## Créer une extension depuis l’espace

**Créer une extension…** : cochez les méthodes et modèles à partager, donnez un **Nom de l’extension**, un
**Identifiant** et un **Fichier de destination**, puis **Créer le fichier**. Les métadonnées identifiantes des modèles
sont retirées, mais **cela ne rend pas un modèle anonyme** : l’application vous invite à relire le contenu visible
(texte, en-têtes, images) avant de partager.

## Extensions qui exécutent du code

> **Intégré sous Linux, non activé sous Windows ni macOS.** La **vérification de sécurité (X4) n’est pas terminée**
> (`STATUS.md`, UC-38) : l’essai d’évasion par code natif n’est pas fait. N’installez que des extensions dont vous
> connaissez l’auteur. Sur un poste où aucun environnement isolé n’est vérifié,
> l’exécution est **refusée explicitement, sans repli**. Les captures ci-dessous viennent d’un environnement de test
> où c’est le cas.

À l’inspection, l’application affiche la **signature** (« Signée par … » ou « Non signée — non vérifiée ») et les
**permissions demandées**. Vous accordez chaque permission une à une ; celles qui en ont une demandent une **Portée** (tout
l’espace, un projet, un type d’objet ou un objet), et l’installation reste impossible tant qu’elle n’est pas choisie.

**Par défaut, une extension non signée est refusée** (D-350). Pour en installer une, décochez « Exiger une signature
valide » dans la **Politique de signature de l’espace** ; elle exige alors une case d’acceptation supplémentaire et reste
marquée « non vérifiée ».

**Éditeur vérifié ou non reconnu** (D-378). Une signature prouve que le paquet n’a pas été modifié et qu’il est signé
par une certaine clé ; elle ne prouve pas le nom d’éditeur que le paquet déclare (n’importe qui peut signer sous le nom
« Structure de … »). Seule une clé **approuvée** dans l’espace vaut « Éditeur vérifié », sous le nom donné à
l’approbation. Une autre clé est présentée comme « Signée par la clé … — **éditeur non reconnu** (nom déclaré par le
paquet, non prouvé) ». Tant que la signature est exigée, l’installation d’une extension signée par une clé inconnue
montre son **empreinte** (64 caractères, par groupes de quatre) et une case « L’empreinte est identique à celle que
l’éditeur m’a communiquée », avec le **nom sous lequel l’approuver** (proposé : le nom déclaré ; mettez celui de
l’éditeur à qui vous avez demandé l’empreinte) : demandez cette empreinte à l’éditeur par un autre moyen que le fichier (courrier, site
officiel, téléphone) et comparez-la avant de cocher. La clé rejoint alors les **éditeurs approuvés** de la politique de
signature (approbation inscrite au Journal) ; les extensions suivantes de la même clé sont reconnues d’emblée. Retirer
une clé de la liste arrête ses extensions à code jusqu’à une nouvelle approbation.

![Accord des permissions](images/extensions-code-01-accord.webp)

Permissions possibles, telles que les écrans les présentent :

- **Lire des données** (dans la portée accordée) ;
- **Proposer des écritures** : l’extension crée des **propositions**, qu’une personne valide ;
- **Lire un fichier choisi** : chaque fichier est choisi par vous ;
- **Réseau : hôtes déclarés** : hôte par hôte ; le réseau local demande un accord à part ;
- **Panneaux** : afficher un panneau dans les écrans **Mon travail** et **Projets** de l’espace, ou dans l’écran d’un
  projet (texte, listes, tableaux, liens vers des objets lisibles) ;
- **Planification** : exécutions à intervalle, de 15 minutes à 7 jours, sans valeur par défaut (le parcours testé
  choisit 30 minutes) ;
- **Appliquer sans confirmation** (`data.apply`) : si l’extension demande aussi l’accès au réseau, un avertissement
  rappelle que tout ce qu’elle reçoit du réseau, y compris la réponse d’un assistant (IA), pourrait être appliqué sans
  confirmation.

![Avertissement avant l’accord data.apply](images/extensions-apply-01-avertissement.webp)

**Texte d’un panneau.** Un panneau n’accepte aucun caractère invisible ou trompeur : caractères de contrôle (le saut de
ligne n’est permis que dans un paragraphe ou une note, et jamais le retour chariot), marques de direction, trait d’union
conditionnel, caractères de largeur nulle, étiquettes, non-caractères. Une extension qui envoie un tel texte reçoit un
refus qui nomme le caractère (par exemple « caractère interdit (U+00AD) ») et rien n’est affiché. Un panneau déjà publié
pendant la séance est revérifié à chaque affichage : s’il ne respecte plus ces règles, il n’est plus montré. Les emoji
composés (une famille, un drapeau, une touche) sont admis et affichés entiers, dans le panneau comme dans le nom de
l’extension et le message de fin d’une exécution ; dans ce nom et ce message, un caractère invisible est remplacé par « ? ». La même règle vaut pour ce que vous tapez ou collez dans
un champ texte d’un panneau : une valeur qui porte un tel caractère est refusée avec le même motif.

Sans environnement isolé, **Exécuter** échoue avec un message clair, tracé dans l’« Activité de l’extension ».

![Exécution refusée sans environnement isolé](images/extensions-code-02-echec-explicite.webp)

Quand une extension a reçu l’accord `data.apply`, ses écritures appliquées sans confirmation sont rendues visibles dans
son **Activité** (« appliquées sans confirmation » (« appliquée » à 1)), avec un rappel de son accès au réseau et un lien vers
l’historique du projet. La capture, prise par un parcours de test où l’hôte d’exécution est simulé, montre l’Activité
d’une extension : « 1 appliquée sans confirmation — accès au réseau », le compte rendu « 1 écriture appliquée sans
confirmation » avec l’élément modifié (A-1), le bouton **Voir l’historique du projet** et le rappel de l’accès au réseau.

![Activité d’une extension : compte rendu d’une écriture appliquée sans confirmation, lien vers l’historique et rappel de l’accès au réseau](images/extensions-applied-01-activite.webp)

Les accords et les planifications d’une extension valent **pour ce poste seulement** : un accord donné sur un autre
poste n’ouvre aucun droit ici (`STATUS.md`, UC-38 : EC-46, limite écrite).

La **Politique de signature de l’espace** permet de fixer un plafond des permissions accordables.

![Politique de l’espace](images/extensions-x3-02-politique.webp)

Lors d’une mise à jour, les accords à reconduire sont listés ; un accord `data.apply` est retiré si la nouvelle
version relaie une IA.
