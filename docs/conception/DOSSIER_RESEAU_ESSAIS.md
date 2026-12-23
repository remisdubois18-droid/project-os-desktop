# Dossier partagé Windows : ce qui a été essayé, ce qui en découle

Essai du 22/12/2026, demandé par la question 8 de D-485. Il se lance à la main :
`.github/workflows/essai-dossier-partage.yml`, onglet Actions de GitHub, « Run workflow ». Le code est dans `tests/reseau/`.

## Comment c'est mesuré

- Un vrai partage SMB sur une machine Windows Server 2025 jetable. Le client et le serveur sont ceux de Windows.
- Deux « postes » : deux programmes séparés, chacun avec sa propre connexion au partage (`\\localhost\pos` et
  `\\<nom de la machine>\pos`).
- Un lecteur `P:` passe par un relais (`tests/reseau/relais.mjs`). Le relais coupe le partage de deux façons : coupure
  **franche** (la connexion est refusée) et coupure **muette** (le serveur reste connecté mais ne
  répond plus).
- Les gestes sont faits par les **fonctions du produit** (`writeFileAtomic`, `renameWithRetrySync`, `probeFolder`,
  `WorkspaceLock`, API `documents.*`, `backup.*`, `workspace.*`), pas par des copies.
- Les écritures et les coupures sont rejouées sous Linux avec Samba, comme second avis.
- Un **écart** est décrit et ne rend pas le passage rouge. Une donnée perdue ou mélangée le rend rouge.

Passages cités : **W** = tâches Windows, **L** = tâches Linux du passage 51149997814 ; les autres sont
cités par leur numéro. Le journal de chaque tâche porte le tableau complet.

## Constats

### Écrire, renommer, verrouiller

| Geste | Attendu | Constaté | Preuve |
|---|---|---|---|
| Écrire puis remplacer un fichier de 1 Mo | réussi, un seul fichier | réussi en 17 à 33 ms (W), par l'adresse réseau comme par la lettre | W, L |
| Remplacer un fichier que l'autre poste lit | aucune lecture tronquée | W : 369 remplacements, 1 137 lectures, aucune abîmée | W, L |
| Déposer un fichier dont le nom existe déjà | refusé, rien d'écrasé | refusé (`CONFLICT`), premier fichier intact | W, L |
| Deux postes écrivent sans arrêt le même fichier | fichier final entier | entier ; mais 28 à 42 % des gestes échouent selon le passage (W), car les deux postes partagent le même nom provisoire | W, L |
| Renommer un dossier de 50 fichiers | réussi | réussi en 2 ms | W, L |
| Renommer un dossier par-dessus un dossier vide | réussi ou refusé, rien de perdu | **refusé sous Windows** (`EPERM`), accepté sous Linux | W, L |
| Renommer un dossier dont l'autre poste lit un fichier | réussi, ou refusé et intact | **refusé** en 1,9 s (`EPERM`), dossier intact ; réussi une fois le fichier fermé. Linux l'accepte | W, L |
| Retirer un fichier que l'autre poste lit, puis réécrire ce nom | nom libre tout de suite | **écart** : le retrait est dit réussi, mais le nom reste pris jusqu'à la fermeture ; réécrire échoue (`EPERM`, 1,9 s) | W |
| Deux postes prennent et rendent le même verrou | jamais tenu à deux | W : plus de 560 prises chacun, jamais à deux ; 20 refus sur 20 juste après la prise | W, L |
| Écrire un fichier à la racine même du partage | réussi | réussi, par l'adresse et par la lettre | W, L |
| Même geste quand le partage est la racine d'un disque du serveur | réussi | **écart** : refusé (`EPERM`, création de dossier) ; cause probable, non isolée | 51140576009 |

### Fichier tenu ouvert par un autre programme

Trois façons de tenir le fichier : fermé à tous, lecture permise (comme Word), tout permis. Résultat identique (W) :

| Geste | Attendu | Constaté |
|---|---|---|
| Le remplacer | remplacé, ou refusé et intact | refusé en 1,9 s (`EPERM`), ancien fichier intact, aucun reste |
| Renommer son dossier | refusé, dossier intact | refusé en 1,9 s (`EPERM`), dossier intact |
| Le lire | possible, sauf fermé à tous | possible ; `EBUSY` immédiat s'il est fermé à tous |
| Recommencer une fois le fichier fermé | réussi | réussi en moins de 20 ms |

Le produit réessaie huit fois pendant 1,8 s : c'est le délai mesuré. Il ne dit pas que le fichier est ouvert ailleurs.

### Partage coupé, puis rétabli

| Geste | Attendu | Franche | Muette | Preuve |
|---|---|---|---|---|
| Coupure pendant le remplacement d'un gros fichier : ancien fichier | intact | intact, un reste `.project-os-tmp` | intact, même reste | W, L |
| Même geste : quand l'échec est-il dit ? | moins de 30 s | 10 s | **écart** : plus de 240 s (227 s au passage 51140576009) | W |
| Retour du partage, réécrire ce fichier | réussi, sans reste | réussi, reste retiré | réussi, reste retiré | W, L |
| Retour du partage, **déposer de nouveau** un fichier neuf sous le même nom | réussi | **écart** : refusé (`CONFLICT`) tant qu'on n'efface pas le reste à la main | **écart** : même refus | W |
| Contrôle « joignable » de l'écran (`probeFolder`) | dit injoignable en 6 s | 5 s | 5 s | W, L |
| Contrôle d'avant une écriture (`probeFolderSync`) | dit injoignable en 6 s | 6 s, à la limite | **écart** : plus de 240 s | W |
| Écrire un petit fichier | refusé en 30 s | 6 s | **écart** : plus de 240 s | W |
| Un fichier du partage est-il là ? | « injoignable », pas « absent » | code `UNKNOWN` en 6 s | **écart** : pas de réponse en 240 s | W |
| Lire le disque du poste après quatre contrôles sans réponse | immédiat | **écart** : 1 s d'attente | **écart** : plus de 240 s | W |
| Générer un document (application entière) | refusé, message juste | **écart** : 6 s, mais « le fichier du modèle est illisible » au lieu de « injoignable » | **écart** : plus de 240 s | W |
| Lire la liste des projets pendant ce temps | moins de 1 s | **écart** : 6 s | **écart** : plus de 240 s | W |
| Le partage redevient joignable | sans relancer | 30 s | moins de 1 s | W |
| Générer un document après le retour | réussi sans relancer | réussi | réussi | W |

Le refus d'un nouveau dépôt est voulu par le code (`src/backend/modules/projectfile/write.ts`) et le message dit quel
fichier supprimer. L'écart est que l'application n'enlève pas elle-même le reste d'un dépôt que la coupure a interrompu.

**Depuis (chantier `partage-coupe`).** Corrigés : le message qui accusait le fichier du modèle, « absent » dit pour un partage coupé, et le
reste qui empêchait un nouveau dépôt. Les contrôles, la fiche et les déplacements d'un dossier de projet, et les projets partagés, passent
par un programme à part : la liste des projets ne les attend plus. Créer, ouvrir ou modifier un document reste direct, donc encore bloquant.
Constaté sur le partage Windows (passage 51168059144) : après une coupure franche ou muette, le même dépôt réussit et aucun provisoire ne
reste. Les autres écarts du tableau tiennent aux accès encore directs. Détail et ordre : [DOSSIER_PARTAGE_ACCES.md](DOSSIER_PARTAGE_ACCES.md).

Douze coupures franches à un instant quelconque pendant des remplacements : fichier entier douze fois sur douze, six
restes provisoires (W ; dix sous L). La lettre du lecteur reste utilisable. Linux bloque dans les mêmes cas, plus longtemps en coupure franche (10 à 20 s ; plus de 240 s pour un gros fichier).
Le nouveau dépôt sous le même nom y réussit, parce que l'écriture bloquée se termine et range elle-même son reste.

### Retard entre deux postes

| Geste de l'autre poste | Windows | Linux |
|---|---|---|
| Fichier neuf, remplacé, retiré ; dossier renommé | vu en 16 ms au plus | vu en 0,6 à 1,6 s par son nom, tout de suite dans la liste |
| Reprise du verrou, sue de l'autre poste | 1 ms | **écart** : 1 s |
| Contenu remplacé par un autre de même taille, relu sans arrêt | vu en 15 ms | **pas vu en 40 s** (mémoire du client Linux) |

### Noms, chemins, droits, place

| Geste | Attendu | Constaté | Preuve |
|---|---|---|---|
| Accents, « œ », emoji, `CON`, `a:b?c*d`, point final, passés par `portableFileName` | écrits et vus de l'autre poste | conforme | W, L |
| Mêmes noms interdits **sans** `portableFileName` | refusés | `CON.txt`, « fin. » et « espace  » sont **acceptés** ; `a?b` est refusé ; `a:b` aussi, mais il laisse un fichier nommé `a` | W |
| « été » écrit de deux façons (Unicode NFC, NFD) | mesure | deux fichiers distincts | W, L |
| `Note.txt` puis `NOTE.TXT` | un seul fichier | un seul sous Windows, et il prend le second nom | W |
| Chemin de 378 et 391 signes, dossier renommé compris | réussi | réussi | W, L |
| Nom de 254 signes | refus clair | refusé (`ENOENT`, sans dire que le nom est trop long) : l'écriture ajoute un suffixe provisoire de 15 signes, la copie un de 52 (200 signes : réussi ; 215 : refusé) | W, L |
| Partage en lecture seule | dit, rien de touché | le contrôle dit que le droit d'écrire manque ; écriture refusée, fichier intact | W, L |
| Disque du serveur plein | refusé, ancien fichier intact, aucun reste | refusé (`ENOSPC`), ancien intact, aucun reste ; un petit fichier passe encore ensuite | W, L |

### Copier beaucoup de fichiers

Fichiers de 100 Ko, un par un, avec la copie du produit (W, L) :

| Réseau | Windows | Linux |
|---|---|---|
| 200 fichiers, disque du poste | 1,8 s | 0,6 s |
| 200 fichiers, partage sans retard | 2,8 s | 2,0 s |
| 200 fichiers, partage à 10 ms aller-retour | 270 s (1,3 s par fichier) | 25 s (0,1 s par fichier) |
| 50 fichiers, partage à 40 ms aller-retour | 148 s (3,0 s par fichier) | 22 s (0,4 s par fichier) |

Le relais retarde chaque paquet, et les minuteries de Windows sont plus grossières : le chiffre Windows est **sans doute
exagéré**. Le sens reste sûr : la durée monte vite avec le retard du réseau.

### Documents, sauvegarde, Espace de travail

| Geste | Attendu | Constaté (W) |
|---|---|---|
| Dossier des documents (D-33) réglé sur le partage, document généré | réussi | réussi en 0,2 s |
| Sauvegarde de 160 Mo vers le partage, contrôlée, restaurée | réussi | 3,8 s, 1,3 s et 2,1 s |
| Coupure franche pendant la sauvegarde | échec dit, rien sous le nom final | conforme ; sauvegarde précédente intacte |
| Sauvegarde suivante | réussie, sans reste | **écart** : réussie, mais le dossier `.posbackup-en-cours-…` de la première reste |
| Encore une sauvegarde, application relancée | réussie, reste retiré | conforme : 2,7 s, reste retiré |
| Espace de travail créé sur le partage (jamais conseillé) | réussi, signalé « dossier réseau » | conforme, par l'adresse et par la lettre |
| L'ouvrir depuis un second poste | refusé | refusé (`WORKSPACE_LOCKED`) |
| Coupure franche pendant la saisie | erreur dite, rien de faussement enregistré | conforme : 139 éléments dits enregistrés, 139 retrouvés |

L'écart et l'échec Linux ci-dessous viennent de l'ancienne façon de faire, où la base et l'archive se préparaient sur le partage. Depuis
`sauvegarde-partage`, elles se préparent sur le poste (règle 11) ; les anciens dossiers `.posbackup-en-cours-…` sont retirés avant la copie.

Sur un montage Linux (Samba), la sauvegarde échouait (« database is locked ») et l'Espace de travail
ne se crée pas (passage 51132970898, tâche « Linux, produit », retirée depuis). Cause probable : les verrous de SQLite
sur ce montage. Windows n'est pas touché.

Essais existants rejoués avec leurs dossiers sur le partage : 

- Dix fichiers de `tests/integration/` : 137 réussis, 7 sautés (W). Deux des sept, et `workspace-lock.test.ts` en entier,
  sont écartés parce que leur attendu ne vaut pas sur un partage ; raisons dans `tests/reseau/essais-existants.txt`.
- Parcours d'écran `documents-dossier-partage` et `f2-partage-dossier` : les trois réussis au passage 51159830296, écran
  de 1440 x 900. À 1024 x 768, taille par défaut de la machine, le menu de gauche est replié (ERG-04) et `f2` échoue.

### Second essai, l'application entière (23/12/2026, passage 51243724638, demandes 220 et 223 comprises)

Un seul passage. La partie « application » est nouvelle : l'application assemblée travaille sur le partage, que le relais coupe.

| Geste, sous Windows | Constaté |
|---|---|
| Coupure franche ou muette pendant un document produit, une version enregistrée, un import, un export, une pièce jointe | refusé et dit, « injoignable » ou « ne répond pas », en 5 s ; un document produit pendant une coupure muette : 30 s |
| Un autre écran pendant ce temps | 5 ms au plus (**plus de 240 s** au premier essai) |
| Coupure muette 15, 45, 75 puis 120 ms après le début d'un enregistrement | dossier et application d'accord, aucun fichier en trop |
| Retour du partage | tout repart sans relancer ; copie du projet à jour, sans reste |
| Sauvegarde de l'ensemble, un projet rangé dans son dossier | créée en 2,3 s, relue en 0,7 s |

- Sous Linux, mêmes résultats, sauf la sauvegarde : « database is locked », comme plus haut. Elle prépare la base à côté de sa destination, contre la
  règle 11. Corrigé par le chantier `sauvegarde-partage`.
- Coupure **pendant** une sauvegarde : l'essai s'était arrêté avant ; mesurée ci-dessous.
- Les écarts des parties « coupures » et « abandon » restent, et c'est voulu : elles mesurent l'accès **direct**, que l'application n'emploie plus pour
  les documents, les projets et les fichiers choisis.

### Troisième essai, la sauvegarde (23/12/2026, passages 51261360978 et 51265093978, demande 227)

Le second passage reprend le premier après correction de l'essai : il choisit ses fichiers comme une personne, et exige que le silence soit dit. Aucun
écart dans les parties « produit » et « application », sous Windows comme sous Linux. Chiffres du second passage, sous Windows :

| Geste | Constaté |
|---|---|
| Sauvegarde de 160 Mo vers le partage, contrôlée, restaurée | 5,6 s, 2,2 s et 2,4 s |
| Coupure franche pendant l'envoi | échec dit en 9,5 s ; la précédente se relit ; reste retiré à la sauvegarde suivante |
| Coupure muette, puis sauvegarder, contrôler ou restaurer | refusé en 5 s : « Le dossier choisi ne répond plus » |
| Coupure muette pendant l'envoi | « L'envoi n'est pas confirmé » en 38 s ; la précédente se relit |
| Un autre écran pendant ce temps | 3 ms au plus |
| Retour du partage | sauvegarde réussie en 0,7 s, relue, sans reste |
| Lancer le programme à part, première et deuxième fois | 66 ms : loin des 0,8 s de l'écran des sauvegardes |

- Sous Linux, la sauvegarde réussit maintenant (0,5 s) : l'échec « database is locked » a disparu.
- La sauvegarde de l'ensemble a pris 10,1 s une fois au premier passage, et 0,7 s au second. Cause non trouvée.
- La partie « coupures » du second passage tournait encore à l'écriture de ces lignes. Elle mesure l'accès direct, que la sauvegarde n'emploie plus.

## Règles à suivre

Pour tout code qui lit ou écrit dans un dossier partagé (dossier de projet de D-485 compris). Chaque règle se vérifie par
le geste indiqué, que `tests/reseau/` sait rejouer.

1. **Jamais d'accès au partage dans la partie locale sans délai.** Un appel bloqué y arrête tout, même la liste des
   projets. Faire l'accès dans un programme ou un fil à part que l'on peut abandonner. *Vérifier : partage coupé en
   muet, la liste des projets répond en moins d'une seconde.*
2. **Un seul contrôle « joignable » en cours par dossier.** Chaque contrôle sans réponse garde un fil de Node ; au
   quatrième, même le disque du poste attend. *Vérifier : quatre contrôles pendant une coupure, puis une lecture locale
   immédiate.*
3. **« Absent » et « injoignable » sont deux réponses.** Pendant une coupure, Windows rend `UNKNOWN`.
   `ENOENT` ne veut dire « absent » que si le dossier réglé répond au même moment. Ne jamais conclure avec `existsSync`,
   qui répond « non » dans les deux cas. *Vérifier : partage coupé, aucun fichier
   n'est dit manquant.*
4. **Un fichier refusé en `EPERM` ou `EBUSY` est ouvert ailleurs, ou protégé.** Garder l'ancien, le dire (« ouvert par
   un autre programme »), réessayer plus tard. *Vérifier : fichier tenu ouvert, message clair, ancien contenu intact.*
5. **Ne pas compter sur le renommage d'un dossier de projet.** Il est refusé dès qu'une personne y a un fichier ouvert.
   Le nom affiché peut changer sans que le dossier change ; le renommage attend. *Vérifier : dossier dont un fichier est
   ouvert, le projet reste utilisable sous l'ancien nom.*
6. **Un nouveau nom pour un nouveau fichier.** Ne pas réécrire un nom tout juste supprimé ; ne pas renommer un dossier
   par-dessus un autre, même vide. *Vérifier : supprimer un fichier lu ailleurs, puis publier.*
7. **Un seul poste écrit un fichier donné.** Sinon, un nom provisoire propre à chaque poste. *Vérifier : deux postes
   écrivent ensemble, aucun échec.*
8. **Tout nom passe par `portableFileName` et par la forme Unicode NFC**, et se compare sans tenir compte des majuscules.
   Un nom fait 200 signes au plus. *Vérifier : `CON`, « fin. », « été » sous ses deux formes.*
9. **Toujours travailler dans un sous-dossier du partage**, jamais à sa racine : l'écriture y échoue si le partage est la
   racine d'un disque. *Vérifier : dossier réglé sur `\\serveur\partage`, message clair ou sous-dossier créé.*
10. **Ranger après une coupure.** Au retour du partage, retirer les restes que l'application reconnaît
    (`*.project-os-tmp`, `.posbackup-en-cours-*`), et seulement ceux-là. Un reste ne doit jamais empêcher un nouveau
    dépôt. *Vérifier : coupure pendant un dépôt, puis dépôt réussi sous le même nom, aucun reste.*
11. **Pas de base SQLite ouverte sur le partage.** La préparer sur le disque du poste, puis copier le fichier fini.
    *Vérifier : aucun `-wal` ni `-journal` sur le partage pendant une sauvegarde.*
12. **Copier beaucoup de fichiers se fait en arrière-plan**, avec avancement, arrêt et reprise. *Vérifier : 200 fichiers
    avec un retard de 10 ms, l'application reste utilisable.*

## Ce que cet essai ne prouve pas

- Le vrai serveur de l'entreprise : sa version, ses réglages, ses copies de sécurité, un espace DFS ou un NAS.
- L'antivirus du poste et du serveur, qui ouvrent les fichiers juste après leur écriture.
- Les droits du domaine : ici un seul compte, administrateur de la machine.
- Une coupure de réseau réelle : câble, Wi-Fi, VPN, mise en veille. La coupure muette imite un serveur figé ; les durées
  de blocage seront autres.
- Une lettre de lecteur non reconnectée à l'ouverture de session.
- Deux ordinateurs distincts : les deux « postes » sont deux connexions depuis la même machine Windows.
- Les fichiers hors connexion de Windows, et OneDrive ou SharePoint synchronisés.
- Word lui-même : le fichier est tenu par un programme qui l'ouvre avec les mêmes permissions.
- La durée réelle des copies sur un réseau lent (voir plus haut).
