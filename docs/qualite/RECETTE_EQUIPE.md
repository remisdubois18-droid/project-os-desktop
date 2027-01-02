# Recette du mode équipe sur deux ordinateurs

Deux façons de la jouer. Seule, sur GitHub : deux Windows 11 complets et séparés, chacun son compte, son horloge et sa carte réseau, avec un vrai
partage réseau entre les deux (choix du propriétaire, 28/12/2026, faute de deux postes). À la main, sur deux vrais ordinateurs : comptez une heure,
avec des projets d'essai seulement. Elle garde son utilité avant de confier l'outil à une vraie équipe, voir « Ce que l'essai seul ne montre pas ».

## La jouer seule

Lancer « Essai dossier partagé (à la main) », partie `deux-ordinateurs` : environ 45 minutes. Le code est dans `tests/deux-ordinateurs/`. Pour mettre
l'essai au point sans attendre Windows : `npm run build`, puis `node tests/deux-ordinateurs/a-blanc.mjs`, cinq minutes sous Linux.

### Ce que l'essai seul ne montre pas

- Le Wi-Fi et la veille d'un vrai portable. La veille jouée est la veille prolongée de Windows ; le réseau est coupé comme un câble débranché.
- Un antivirus, un pare-feu ou des réglages d'entreprise.
- La fenêtre de Windows où l'on choisit le dossier : l'essai répond à sa place.
- L'installateur remis aux personnes : il refuse d'être piloté. L'essai prend le même code, dans un paquet de recette jamais diffusé.
- Le petit serveur : essayé ailleurs, pas par cette recette.
- À l'étape 7, un risque changé hors réseau ; à l'étape 11, le message affiché à la personne en Lecture. L'essai vérifie que le geste est refusé.

## Avant de commencer

- La même version de Project OS sur les deux ordinateurs, **A** et **B**, chacun avec un Espace de travail neuf.
- Un dossier partagé **vide**, que les deux ordinateurs ouvrent et où ils peuvent écrire.
- Les étapes 4 et 10 demandent une version où les documents se partagent en équipe (D-538).
- De quoi couper le réseau de B : Wi-Fi ou câble.

## Pas à pas

| N° | Geste | Ce qu'on doit voir | Vu ? |
|---|---|---|---|
| 1 | A : **Équipe**, **Créer une équipe…**, choisir le dossier partagé | L'équipe est créée, « Tout est à jour » | |
| 2 | A : **Inviter une personne…**. B : **J'ai reçu un code…**, même dossier | Trois mots identiques sur A et B | |
| 3 | A : faire entrer B | B voit l'équipe en moins de deux minutes | |
| 4 | A : créer un projet, trois actions, un document ; le partager avec B en Modification | B voit le projet, les actions et le document | |
| 5 | A et B : changer en même temps deux champs différents de la même action | Les deux changements sont là, des deux côtés | |
| 6 | A et B : changer en même temps le titre de la même action | Un seul titre, le même des deux côtés ; l'autre saisie se retrouve | |
| 7 | B : couper le réseau, créer deux actions, changer un risque | B continue de travailler ; rien ne se perd | |
| 8 | B : remettre le réseau | A reçoit tout sans rien demander | |
| 9 | B : créer une action, puis fermer Project OS aussitôt par le Gestionnaire des tâches ; le rouvrir | L'action est là une seule fois, sur B puis sur A | |
| 10 | B : pendant l'envoi d'un document de plus de 50 Mo, couper le réseau puis le remettre | Le document s'ouvre sur A, entier | |
| 11 | A : passer B en Lecture | B ne peut plus changer le projet, et l'écran dit pourquoi | |
| 12 | A : rendre la Modification à B | B travaille de nouveau | |
| 13 | A : ouvrir le dossier partagé dans l'Explorateur, puis un des fichiers dans le Bloc-notes | Aucun nom de projet, de personne ou de document lisible | |
| 14 | A : retirer B de l'équipe, puis créer une action | B l'apprend et ne reçoit pas la nouvelle action | |
| 15 | Mettre les deux ordinateurs en veille dix minutes, puis les réveiller | Les échanges reprennent seuls | |

Refaire les étapes 1 à 9 avec le [petit serveur](../guide/SERVEUR-EQUIPE.md) si vous comptez vous en servir.

## Résultat

| Date | Version | Windows des deux ordinateurs | Dossier partagé ou serveur | Étapes à revoir |
|---|---|---|---|---|
| 29/12/2026 | 0.10.5 (d2a07774d), essai seul | Windows 11 Entreprise, deux machines séparées, 90 secondes d'écart entre les horloges | Dossier partagé (Samba) | Aucune : les 15 étapes passent |

Mesuré le 29/12/2026 : entrée dans l'équipe 10 s après l'accord ; projet, actions et document reçus en 29 s ; coupure annoncée en 11 s, sans ralentir
les lectures (45 ms au plus) ; tout arrive une seule fois 8 à 13 s après le retour du réseau ; document de 60 Mo coupé en plein envoi, reçu au bit
près en 126 s ; droits changés en 11 à 30 s ; après dix minutes de veille, mot de passe redemandé et échanges repris seuls en 10 à 26 s ; aucun nom
lisible dans les 37 fichiers du partage ; la personne retirée l'apprend en 29 s et ne reçoit pas la suite.

Pour une étape qui échoue, notez l'heure et le message affiché, sans copier de contenu confidentiel.
