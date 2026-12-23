# Sauvegarder vers un dossier partagé sans bloquer l'application

État : mis en œuvre le 23/12/2026 (`backup/away.ts`, `shared/backup-files.ts`, `shared/place.ts`, `workspace/shared-pieces.ts`).

Page de choix du chantier `sauvegarde-partage` (23/12/2026). Elle prolonge `DOSSIER_PARTAGE_ACCES.md`, dont les règles restent valables.
Les choix sont des **propositions** relues par la coordination ; rien ici n'est une décision du propriétaire. Aucun ne change le format
d'une sauvegarde : tous peuvent être repris plus tard.

## Le problème de départ

**[vérifié dans le code]** Une sauvegarde, un contrôle, une restauration, un dossier de projet exporté et le ménage des anciennes copies
touchent eux-mêmes le dossier partagé. Un essai de 5 s précède le geste, mais un serveur qui se tait **pendant** le geste fige toute la partie
locale : plus aucun écran ne répond, et l'application ne se ferme pas proprement.

## 1. Où l'archive se prépare

- **Voie A** : l'archive est finie et relue sur le disque du poste, puis posée par le programme à part.
- **Voie B** : la partie locale fabrique l'archive et envoie chaque bloc au programme, qui l'écrit sur le partage.

**[mesuré]** Linux, partage simulé limité à 110 Mo/s (un réseau d'entreprise courant), sauvegarde chiffrée et relue :

| Voie | Taille | Durée | Place sur le poste | Mémoire, avant et au plus haut | Plus longue pause de la partie locale |
|---|---|---|---|---|---|
| Directe (aujourd'hui) | 160 Mo | 6,6 s | 0 | 194 et 285 Mo | 0,4 s |
| A | 160 Mo | 7,0 s, dont 1,4 s avant l'envoi | 163 Mo | 194 et 289 Mo | 0,3 s |
| B | 160 Mo | 6,4 s | 3 Mo | 194 et 245 Mo, plus 134 pour le programme | 0,4 s |
| Directe (aujourd'hui) | 2 Go | 79 s | 0 | 195 et 345 Mo | **5,5 s** |
| A | 2 Go | 84 s, dont 13 s avant l'envoi | 2,05 Go | 194 et 325 Mo | 1,0 s |
| B | 2 Go | 77 s | 3 Mo | 194 et 265 Mo, plus 145 pour le programme | 0,4 s |

Non mesuré : Windows, un vrai serveur, un antivirus.

**[choix] Voie A pour un partage.** Elle coûte 6 % de temps et la place d'une archive. En échange :

- L'archive est entière et vérifiée au bout de 13 s, quel que soit le serveur. Après, il ne reste qu'une copie de fichier.
- Aucun contenu ne passe par message entre les deux programmes, et aucune clé ne sort de la partie locale : règle déjà posée.
- La base et ses fichiers de travail ne sont **jamais** sur le partage.
- La copie est un geste qu'on sait déjà mener, arrêter, relire et recommencer. La voie B demanderait un écrivain à distance, et une
  relecture du ZIP à travers le réseau.

La pause d'une seconde à 2 Go vient de l'instantané de la base, pas du partage : elle existe aujourd'hui aussi.

**[choix] Le disque du poste garde l'accès direct**, comme une clé USB ou un disque externe : ni plus lent, ni différent, ni plus gourmand en
place. Est un partage : un chemin `\\serveur\…`, ou un lecteur que Windows (ou Linux) dit être un lecteur réseau. La question est posée par
le programme à part, puisque même cette question peut figer.

## 2. Le disque du poste est trop plein

Contrôle en deux temps, avant d'écrire : la taille de la base pour l'instantané, puis la taille totale de l'archive. Il faut cette place, plus la
marge déjà utilisée ailleurs. Refus : « Il manque de la place sur ce poste pour préparer la sauvegarde : il faut 2,1 Go, il reste 800 Mo. » Il
propose deux issues : libérer de la place, ou choisir un disque branché à ce poste. La sauvegarde précédente n'est pas touchée. Une sauvegarde programmée le dit de la même façon, et réessaie comme pour une autre panne.

Lire une sauvegarde depuis un partage (question 4) demande la même place, et se refuse de la même façon.

## 3. Ce qui reste après un arrêt brutal

- **Sur le poste** : un dossier `project-os-sauvegarde-…` dans le dossier temporaire du compte Windows, ouvert au seul compte de la personne.
  Il contient ce que contient déjà le dossier de travail d'aujourd'hui, plus l'archive finie. Il est marqué, et retiré à la fin du geste ; après
  un arrêt brutal, au lancement suivant ou à la sauvegarde suivante. Un dossier dont le programme vit encore n'est jamais retiré.
- **Du clair dans deux cas seulement**, le temps du geste : un dossier de projet déchiffré ou extrait vers un serveur est d'abord fini, en
  clair, dans ce dossier privé ; un dossier exporté dont les documents sont sur un serveur y passe pièce par pièce. Après un arrêt brutal,
  ces fichiers restent jusqu'au lancement suivant. L'instantané d'un espace chiffré, lui, est chiffré. Une archive n'est en clair que si la personne n'a pas mis de mot
  de passe, comme aujourd'hui ; elle est alors sur son poste, où l'Espace de travail se trouve déjà.
- **Sur le partage** : un seul fichier, au nom provisoire, marqué au nom du poste. Il est retiré au passage suivant, lui seul (règle 10). Le
  nom choisi n'apparaît qu'une fois la copie entière et relue. Avant une copie, le programme retire aussi les anciens dossiers
  `.posbackup-en-cours-…` que les versions précédentes ont pu laisser.

## 4. Lire depuis un partage

Contrôler, restaurer, remplacer un fichier abîmé et relire un dossier exporté ouvrent un fichier **choisi** : le programme l'apporte entier sur le
poste, dans le même dossier privé, et le module travaille là. L'avancement est dit, et l'arrêt possible.

- Une copie chiffrée apportée est gardée 10 minutes, ou jusqu'à la fermeture de l'Espace de travail (sans espace ouvert, un arrêt de
  l'application la laisse jusqu'au lancement suivant) : on contrôle, puis on restaure, sans la faire voyager deux fois. Elle n'est
  réutilisée que si le fichier du partage n'a pas changé. Une archive en clair n'est jamais gardée.
- Limite acceptée : un contrôle de 2 Go fait venir 2 Go, là où l'accès direct lisait de toute façon tout le fichier pour le vérifier.
- Le ménage des anciennes copies ne lit que des noms, des tailles et des en-têtes : il est mené **dans** le programme.

## 5. Une longue copie et un contrôle ne se gênent pas

La copie a son propre programme pour l'emplacement : la question « ce dossier répond-il ? » garde le sien. Si l'un se tait, l'autre n'est pas
accusé à sa place. Coût : un programme de plus (environ 50 Mo) pendant la copie seulement.

Un serveur est dit muet après 30 s **sans avancer**, jamais parce que la copie est longue : elle est écrite pour de bon tous les 32 Mo. Pendant ce temps le reste de l'application travaille.

## Ordre des étapes

1. Préparer sur le poste (instantané, archive, relecture).
2. Envoyer sous un nom provisoire, relire sur le partage, donner le nom choisi.
3. **Ensuite seulement** : Journal, rappel, « dernière sauvegarde », date de sauvegarde des dossiers de projet, ménage des anciennes copies.

Une coupure avant la fin de 2 : rien sous le nom choisi, rien au Journal, aucune ancienne copie retirée. Une coupure juste après, quand seule la
réponse s'est perdue : la sauvegarde programmée reconnaît sa copie au passage suivant, à son en-tête, et ne la refait pas. Si un autre
programme la tient ouverte, trois passages attendent de pouvoir la lire. Une sauvegarde faite à la main dit « l'envoi n'est pas confirmé : ce
dossier est resté tel quel, ou contient le nouveau fichier, entier », car personne ne peut alors le savoir.

Annuler, fermer ou verrouiller n'attend pas le partage : le geste est abandonné tout de suite, le programme s'arrête de son côté.

L'écran des sauvegardes n'attend un emplacement que 0,8 s. Le premier lancement du programme à part, qu'un antivirus peut ralentir, a son
propre délai (3 s au plus) : un disque branché n'est pas dit injoignable parce que ce programme démarre.

## Limites

- Les copies d'avant une mise à jour et d'avant un effacement sont écrites dans l'Espace de travail. Elles ne sont sur un partage que si
  l'Espace de travail y est lui-même, ce qui reste signalé et déconseillé.
- Un partage que le système ne présente pas comme tel (sous Linux : montage FUSE, comme `sshfs`) est traité comme un disque du poste.
- Un raccourci du poste qui mène à un serveur est jugé sur son seul texte : il est traité comme le poste.
- Une copie programmée arrivée entière, dont la réponse s'est perdue juste avant un arrêt de l'application, reste sur le partage sans être
  suivie : elle se restaure, mais la rotation ne la retirera jamais.
- Restaurer **vers** un partage (choisir le dossier du nouvel espace sur un serveur) reste direct, pour la même raison.
