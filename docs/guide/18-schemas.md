# 18. Schémas et tableau blanc

[Retour au sommaire](README.md)

La rubrique **Schémas** d’un projet sert à dessiner, au choix :

- une **carte d’idées** : une idée centrale et ses branches ;
- une **procédure** : des étapes, des décisions, un début et une fin, rangés par acteur ;
- un **tableau blanc** : des formes, des notes, du texte, des flèches et des tracés à main levée, posés librement (voir
  « Le tableau blanc », plus bas).

Il est présent dès que la méthode du projet a un type de document.

Un schéma est un **document du projet**. Il se retrouve donc aussi dans la rubrique « Documents », avec ses versions.
**Chaque enregistrement fait une nouvelle version** ; les versions précédentes sont gardées.

## Créer un schéma

1. Ouvrez la rubrique **Schémas**, puis cliquez sur **Nouveau schéma**.
2. Donnez un titre et choisissez la sorte : **Carte d’idées**, **Procédure** ou **Tableau blanc**. Si la méthode a
   plusieurs types de document, choisissez-en un.
3. Cliquez sur **Créer le schéma** : il s’ouvre avec son premier nœud (le titre, pour une carte ; « Début », pour une
   procédure) ; un tableau blanc s’ouvre vide.

## Ce que montre l’écran

- À gauche, le **dessin**. Un nœud se déplace à la souris ; un lien se tire d’un nœud vers un autre.
- À droite, le **plan du schéma** : la même carte, en liste. Il est toujours présent et se lit avec un lecteur
  d’écran. C’est lui qui porte la sélection.
- Sous le plan, le **nœud choisi** : son libellé, sa couleur, la tâche reliée, ses liens.

## Tout faire au clavier

Placez-vous dans le plan du schéma (touche Tab), puis :

| Geste | Touches |
|---|---|
| Choisir un nœud | flèches haut et bas |
| Ajouter une branche sous le nœud choisi | Alt + N, saisir le libellé, Entrée |
| Renommer | F2 (ou double clic dans le dessin), saisir, Entrée (Échap abandonne) |
| Relier à un autre nœud | Alt + L, choisir le nœud, puis « Relier » |
| Déplacer | Alt + flèches (avec Maj : grand pas) |
| Supprimer | Suppr |
| Annuler le dernier changement, le rétablir | Ctrl + Z, Ctrl + Y |
| Enregistrer | Ctrl + S |

Chaque changement est annoncé par une courte phrase au-dessus du dessin. **Disposer automatiquement** range la carte
de gauche à droite.

Supprimer une branche supprime aussi ses sous-branches ; l’application le demande d’abord.

## Relier une branche à une tâche

Dans « Nœud choisi », la liste **Tâche reliée** propose les tâches du projet. La branche montre alors la référence et
le titre de la tâche, et **ce titre suit la tâche** quand elle est renommée.

- Le schéma ne garde qu’un **lien** vers la tâche, jamais son titre. Le plan rangé pour la recherche ne le contient pas
  non plus.
- Une tâche supprimée s’affiche « Tâche non accessible », sans rien dire de plus.
- Une branche peut rester libre : « Aucune (branche libre) ».
- Une branche « fille » ne crée pas de sous-tâche : le lien dit seulement « cette branche désigne cette tâche ».

**Créer une tâche depuis une branche.** Pour une branche libre, « Créer une tâche depuis cette branche » propose de créer
la tâche dans le projet : choisissez son type, puis « Créer la tâche et relier la branche ». Le libellé de la branche
devient le titre de la tâche. La tâche est créée et le schéma enregistré avec son lien (et avec vos changements
en cours) en une seule fois : si l’un des deux échoue, **rien n’est écrit** et l’écran le dit.

**Ouvrir la tâche** : une fois un nœud relié, ce bouton ouvre la fiche de la tâche.

## Dessiner une procédure

Une procédure se lit par ses liens, dans le sens des flèches.

- **Ajouter une étape** (Alt + N) crée l’étape suivante, reliée à l’étape choisie et placée dans le même couloir.
- **Forme** donne son rôle à un nœud : **Début** et **Fin** sont arrondis (la fin a un trait épais), **Décision** est un
  losange, **Étape** un rectangle.
- Une décision a plusieurs sorties : reliez-la à chaque suite (« Relier à »), puis donnez un libellé à chaque lien
  (« Oui », « Non »). Un lien peut revenir à une étape précédente.
- **Couloirs** : ajoutez un couloir par acteur dans le panneau « Couloirs », puis rangez chaque étape dans le sien
  (« Couloir (acteur) »). Deux couloirs ne portent jamais le même nom. Un couloir sans étape se dessine
  vide, sous les autres. Retirer un couloir garde ses étapes, sans couloir.
- **Disposer automatiquement** range la procédure de gauche à droite et chaque couloir en bande.

Le plan numérote les étapes dans l’ordre de lecture et écrit les décisions en clair : « 7. Décision : Avis favorable ?
(couloir : Direction) — si « Oui » alors étape 8 ; si « Non » alors étape 4 ».

## Le tableau blanc

Un tableau blanc se dessine librement : rien n’est rangé automatiquement. Il est enregistré, versionné, exporté et
imprimé comme les autres schémas.

À la création, **Point de départ** propose un tableau vide ou des sections déjà posées : idées, retour d’expérience, pour et
contre, effort et effet. Elles se changent librement.

**Ce que montre l’écran.** En haut, une barre d’**outils** et le **minuteur** :

- **Sélection** : choisir un élément, le déplacer, le redimensionner par ses poignées, tirer une flèche d’un élément vers
  un autre ; glisser le fond déplace la vue ; la molette et les boutons en bas du dessin zooment.
- **Note**, **Texte**, **Rectangle**, **Ellipse**, **Losange**, **Section** : à la souris, choisissez l’outil puis cliquez dans le
  dessin pour poser l’élément. Au clavier, **Entrée** sur le bouton le pose tout de suite. L’outil revient ensuite sur
  « Sélection » et le texte de l’élément est prêt à être tapé.
- **Flèche** : un clic sur un élément, puis sur un autre.
- **Crayon** : un tracé à main levée, à la souris, au stylet ou au doigt, avec la couleur et l’épaisseur choisies
  (fin, moyen, épais). Un tracé très long est coupé et l’écran le dit sous le dessin.
- **Gomme** : un clic sur un tracé, ou un glisser en travers, le retire entier.
- **Vote** : un clic sur une note ajoute un vote, Maj + clic en retire un.

À droite, le **plan du tableau blanc** : les textes des éléments de haut en bas, puis de gauche à droite, hors section
d’abord, puis chaque section avec ce qu’elle contient ; les flèches
(« A → B ») ; puis le nombre de tracés à main levée, qui n’ont pas d’équivalent en texte. Sous le plan, l’**élément
choisi** : son texte, sa couleur, la tâche reliée (pour une note), ses flèches.

**Sections.** Une section est un cadre titré. Prenez-la par son titre : tout ce qu’elle contient la suit. Agrandir une section ne
déplace rien, et la supprimer garde son contenu.

**Plusieurs éléments.** Tirez un cadre en tenant **Maj**, ou cliquez en tenant **Ctrl**. À droite, vous pouvez alors :

- **Aligner** ou répartir à distance égale ; un élément verrouillé sert de repère ;
- **Grouper** : un clic choisit ensuite tout le groupe, un second clic un seul élément ;
- **Dupliquer**, **Verrouiller** la position, ou supprimer ;
- **Changer ces notes en tâches** : chaque note libre donne un élément du projet, relié à la note. Le tableau blanc est
  enregistré en même temps ; en cas d’échec, rien n’est écrit.

**Atelier.** **Plusieurs notes…** pose une note par ligne de texte. Les notes les plus votées sont classées à droite. Les votes
sont un simple compte : aucun nom n’est gardé. Le minuteur n’est pas enregistré.

**Notes.** Une note est jaune tant qu’on ne lui donne pas d’autre couleur, et son texte peut tenir sur plusieurs lignes
(30 lignes et 2 000 signes au plus). Dans le texte d’une note, **Entrée fait un retour à la ligne** ; **Ctrl + Entrée**
valide, Échap abandonne. Les lignes vides au début et à la fin d’une note sont retirées à l’enregistrement. Une note peut
désigner une tâche du projet (« Tâche reliée »), comme une branche de carte d’idées : seul le lien est rangé, et le
titre suit la tâche. Une forme ou un texte reste libre.

**Au clavier**, depuis le plan du tableau blanc :

| Geste | Touches |
|---|---|
| Choisir un élément | flèches haut et bas |
| Choisir plusieurs éléments | Maj + flèches haut et bas ; Ctrl + flèches puis Ctrl + barre d’espacement pour des éléments séparés ; Ctrl + A pour tout |
| Ajouter une note, un texte, une forme ou une section | Alt + N, flèches gauche et droite pour choisir, Entrée |
| Modifier le texte | F2, saisir, Entrée (dans une note : Ctrl + Entrée) |
| Tirer une flèche vers un autre élément | Alt + L, choisir l’élément, puis « Relier » |
| Déplacer | Alt + flèches (avec Maj : grand pas) |
| Supprimer (avec ses flèches) | Suppr |
| Dupliquer | Ctrl + D |
| Annuler le dernier changement, le rétablir | Ctrl + Z, Ctrl + Y |
| Enregistrer | Ctrl + S |

**Le crayon n’a pas d’équivalent au clavier** : un tracé se dessine à la souris, au stylet ou au doigt. Tout le reste se
fait aussi au clavier. L’écran le rappelle quand le crayon est pris.

**Exports.** **SVG**, **PDF** et **PNG**, comme les autres schémas. L’export pour Visio (.vsdx) n’est pas proposé pour
un tableau blanc.

**Limites.**

- **Images** : un tableau blanc reçoit des images **PNG** et **JPEG**, par collage (Ctrl + V) ou par dépôt d’**un seul
  fichier** à la fois. L’image est posée au centre de la vue (collage) ou là où elle est déposée, sous les notes, les
  formes et les tracés. Elle se choisit dans le plan ou à la souris, se décrit (F2 : la description est lue par le
  lecteur d’écran et écrite dans le plan), se déplace (Alt + flèches, souris), change de taille (largeur et hauteur, dans
  le panneau), se supprime (Suppr) et s’annule (Ctrl + Z). Aucune flèche ne part d’une image ni n’y arrive.
- **Bornes des images** : 1 Mio par image, 2 Mio et 20 images par tableau blanc, 4 096 points de côté par image, et
  environ 33 millions de points en tout (deux images de 4 096 × 4 096). Le type est jugé par le contenu du fichier, pas
  par son nom : un SVG, un GIF, un WebP ou un PDF sont refusés, et l’application dit pourquoi (« Collage refusé : … »,
  « Dépôt refusé : … »).
- **Métadonnées retirées** : l’image est redessinée avant d’être rangée. L’auteur, la date, la position GPS, le profil
  de couleur et les commentaires du fichier d’origine ne sont pas gardés. Un JPEG reste un JPEG (qualité 90 %), un PNG
  reste un PNG. Comme le profil de couleur est retiré, les couleurs d’une photo à profil large peuvent changer très
  légèrement.
- **Aucune image distante** : une adresse collée ou déposée, ou une image copiée depuis une page web (elle porte son
  adresse), n’est jamais suivie ni chargée. Enregistrez d’abord l’image, ou faites une capture d’écran, puis collez le
  fichier.
- **Une image peut montrer des noms** (une capture d’écran, une photo de tableau) : l’application ne les voit pas. Seule
  sa description est un texte, remplacé comme les autres par l’export anonymisé. L’image voyage avec le document :
  elle est dans la sauvegarde complète et dans le fichier de projet, jamais dans l’export des données.
- Un tableau blanc qui porte une image est écrit dans un format plus récent encore : une version plus ancienne de
  l’application dit « écrit par une version plus récente » et l’ouvre en lecture seule sur sa dernière version
  lisible. Sans image, rien ne change. Dans un SVG exporté, l’image est incluse dans le fichier ; un logiciel ancien peut ne pas
  l’afficher.
- Une section, un groupe, un verrou ou un vote demandent aussi un format plus récent, avec le même message sur une version plus
  ancienne.
- Tout autre fichier ne se colle ni ne se dépose sur un tableau blanc.
- Un tableau blanc compte au plus 2 000 éléments, 2 000 tracés et 100 000 points de tracé en tout ; son fichier, 4 Mio.
- **Image PNG d’un grand tableau blanc** : elle est réduite comme celle des schémas, et l’application le dit (« Schéma
  trop grand pour une image à sa taille : il a été réduit pour tenir dans 16 384 points de côté… »). Le SVG et le PDF
  gardent tout le détail. Pour un tableau blanc aux bornes, l’image est réduite au 1/25 et ses textes ne se lisent
  plus : exportez alors en SVG. Un tel tableau blanc peut mettre une demi-minute à s’ouvrir, et son image autant à se
  faire ; si le poste ne peut pas la faire, l’application le dit et propose le SVG ou le PDF.
- **Impression (PDF) d’un très grand tableau blanc** : au-delà de 20 Mio, elle est refusée (« Impression impossible : le
  document dépasse 20 Mio. Réduisez le contenu, puis recommencez. ») ; rien n’est écrit, et l’export en **SVG** reste
  possible (jusqu’à 34 Mio environ pour un tableau blanc aux bornes).
- À l’écran, une flèche part du côté droit d’un élément et arrive au côté gauche de l’autre ; dans l’image exportée,
  elle va de bord à bord. Le lien est le même.
- Un tableau blanc est écrit dans un format plus récent que la carte et la procédure : une version de l’application
  antérieure aux tableaux blancs ne sait pas le lire.

## Enregistrer

**Enregistrer** fait la version suivante. Si quelqu’un a enregistré une version depuis que vous avez ouvert le schéma,
l’enregistrement est refusé et rien n’est écrasé : fermez, rouvrez le schéma, puis refaites vos changements sur la
dernière version.

## Exporter

Les exports partent de la **version enregistrée** : enregistrez d’abord. Le fichier est écrit à l’emplacement de votre
choix ; un fichier existant n’est remplacé qu’après votre confirmation.

Le menu **Exporter** propose :

- **Exporter en SVG…** : une image vectorielle, fidèle au dessin.
- **Exporter pour Visio (.vsdx)…** : un dessin Visio **simplifié**. Il garde les nœuds, les liens et leurs libellés. Il
  **ne garde pas** la disposition (les formes sont rangées en colonnes), ni les losanges de décision, ni les couleurs,
  ni les couloirs dessinés : la forme et le couloir d’une étape sont écrits dans son libellé (« Décision : Avis
  favorable ? [Direction] »). L’application le rappelle avant d’exporter.
- **Exporter en PDF…** : le dessin, puis le **plan textuel** du schéma, sur une page A4 en paysage, avec la référence
  du document, sa version et la date de production. Un grand schéma est réduit pour tenir dans la largeur de la page.
- **Exporter en PNG…** : une image du dessin, sur fond blanc, deux fois plus fine que l’affichage (une fois pour un
  grand schéma). L’image a au plus 16 384 points de côté et 67 108 864 points de surface : seul un schéma qui ne
  tient pas à sa taille dans ces bornes (une procédure d’une soixantaine d’étapes en ligne, par exemple) est **réduit**
  pour y tenir, et l’application le dit ; ses libellés peuvent alors être
  petits. Pour un très grand schéma, préférez le **SVG** ou le **PDF**, qui gardent tout le détail. Si l’image ne peut
  pas être faite sur le poste, ou si elle est refusée pour sa taille, l’application le dit et renvoie à ces deux formats.

## Limites à connaître

- Un libellé est du **texte simple** : 300 caractères au plus, sans saut de ligne (sauf le texte d’une note de tableau
  blanc, qui peut tenir sur plusieurs lignes). Une image ou un fichier ne se colle
  pas dans une carte d’idées ni une procédure (le tableau blanc reçoit des images PNG et JPEG) ; d’un texte mis en
  forme, seul le texte est gardé.
- Un schéma compte au plus 2 000 nœuds et 10 000 liens ; son fichier, 4 Mio.
- Dans l’image exportée, un libellé trop long pour son nœud est coupé et fini par « … » ; le plan le garde en entier.
- Les liens sont des traits droits : deux liens de sens opposés entre les mêmes nœuds se superposent (une flèche à
  chaque bout) ; leurs libellés et le plan les distinguent.
- Un fichier de schéma modifié hors de l’application est relu avec méfiance. Si la dernière version n’est plus un
  schéma valide, l’application ouvre la **dernière version valide** (parmi les vingt précédentes) **en lecture seule**
  et le dit en haut de l’éditeur ; rien n’est considéré comme modifié. Pour repartir de cette version, choisissez
  **Repartir de cette version** : **Enregistrer** fait alors la version suivante à partir d’elle, rien d’ancien n’est
  réécrit. Les exports reviennent après cet enregistrement. Si aucune n’est valide, ou si le fichier a été altéré sur le
  disque, l’application refuse de l’ouvrir et dit pourquoi ; les versions restent dans la rubrique « Documents ».
- Un schéma **écrit par une version plus récente de l’application** n’est pas lu par
  une version plus ancienne. L’application le dit, ouvre la dernière version qu’elle sait lire **en lecture seule** et
  n’enregistre rien : le travail déjà fait n’est jamais masqué. Mettez l’application à jour pour modifier ce
  schéma.
- Échap, pendant la saisie d’un libellé, l’abandonne ; le bouton **Enregistrer** est actif dès qu’un libellé est tapé,
  même avant Entrée.
- Un libellé en cours de saisie compte : ajouter un nœud (Alt + N), enregistrer (Ctrl + S) ou créer une tâche depuis
  la branche le prennent tel qu’il est tapé, sans attendre Entrée.
- Dans la rubrique « Documents », le bouton **Ouvrir dans Schémas** mène au schéma. « Ouvrir pour modifier » lancerait un
  programme du poste, qui ne connaît pas ce format.
- La mention « React Flow », en bas du dessin, nomme la bibliothèque qui l’affiche. Un clic dessus n’ouvre rien.
