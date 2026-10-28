# 9. Réunions et enregistrements

Cas d’usage : UC-29 à UC-35. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `dfb816a9`) |
|---|---|
| Préparer une réunion (ordre du jour, dossier) — UC-29 | Vérifié sous Linux (e2e `meetings.spec.ts`) |
| Tenir la réunion : participants, notes, pièces jointes — UC-30 | Vérifié sous Linux, sans audio (e2e `meetings.spec.ts`) |
| Accord d’enregistrement, notice, import d’un fichier audio — UC-30 | Intégré sous Linux (`STATUS.md` : « vérifié (Linux) sans audio ; enregistrement … intégrés ») ; e2e `recordings.spec.ts` avec un fichier audio fabriqué pour le test |
| Capture du micro dans l’écran de la réunion — UC-30 | **Simulé seulement** : testé avec une source audio simulée (faux périphérique Chromium, Linux et Windows hébergé) ; micro réel non vérifié (`STATUS.md` : « enregistrement et capture du micro intégrés (Linux et Windows hébergé, faux périphérique Chromium ; micro réel non vérifié) ») |
| Transcription par un moteur externe — UC-31 | **Simulé seulement** (serveur simulé ; jamais activée dans le parcours à l’écran) |
| Transcription locale — UC-31 | **Conçu, non disponible** (moteur non inclus) |
| Compte rendu par type de réunion — UC-32 | Vérifié sous Linux (rédaction manuelle) |
| Lot « séance et compte rendu » (clôture contrôlée, saisie en séance, console, brouillon à la clôture, export HTML/Word) — UC-30, UC-32 | Intégré à la branche `claude/scr-integration` ; ce chapitre décrit ce que le code de l’écran et du module fait ; **parcours à l’écran non rejoué par l’auteur de ce texte** (voir `CAPTURES_A_RELIRE.md`) |
| Écran public et diapositives de la séance (console, notes de l’orateur, écran noir) — UC-30 | `STATUS.md`, UC-30 (2026-10-26) : e2e `meetings-public-screen.spec.ts`, `meetings-slides.spec.ts`, `meetings-slide-page.spec.ts` réussis sous Linux (V7 finale) ; **jamais vus à la main par un humain** ; champ `diapo` contrôlé sans décodage complet de l’image, `publicScreen.*` hors catalogue de droits ; le rendu passe par LibreOffice facultatif ; poste à deux écrans non vérifié ; Windows non essayé |
| Examiner les propositions — UC-33, UC-34 | Vérifié sous Linux (e2e `meetings.spec.ts`, `proposals.spec.ts`) |
| Retrouver les éléments validés dans le projet — UC-35 | Vérifié sous Linux |
| Gains rapides du lot U1 (ergonomie) | `STATUS.md`, paragraphe sur l’ergonomie : « Vérifié sous Linux (e2e `ux-gains-rapides.spec.ts`, `ux-droits-sans-trace.spec.ts`, essais unitaires de U) » ; **Windows non vérifié** |
| Réunion en trois zones nommées « avant / pendant / après » (lot UI) | Intégré à l’assemblage local (branche `devin/ui-tranche-d`, tranche C du lot UI) ; vérifié par les tests automatisés du lot (essai unitaire `ux-reunion-avant-pendant-apres.test.ts`, zones retrouvées à l’écran par `ux-mon-travail-liste.spec.ts`) ; état non encore recopié dans STATUS.md ; **Windows non vérifié par la recette humaine** |

Tout ce chapitre, hors transcription par un moteur externe, fonctionne **sans IA et sans réseau**.

L’entrée **Réunions** du menu latéral liste aussi, hors d’un projet, les réunions de tous les projets actifs que
votre compte peut lire, et ouvre la réunion choisie dans son projet (voir le [chapitre 1](01-installer-demarrer.md)).

![Réunions de tous les projets](images/s-01-reunions-globales.webp)

## L’écran d’une réunion : trois zones

L’écran d’une réunion range ses onglets sous **trois zones nommées**, dans l’ordre du déroulement :

- **Avant — préparation** : ordre du jour, dossier ;
- **Pendant — notes** : la tenue (participants, notes, pièces jointes, propositions) ;
- **Après — compte rendu et suites** : propositions à examiner et compte rendu.

L’en-tête de la réunion résume l’essentiel sans ouvrir une zone : type, date, état, nombre de participants, marque
« compte rendu publié », lecture seule éventuelle. Passer d’une zone à l’autre reste votre choix — aucune transition
n’est forcée ; les noms des onglets eux-mêmes sont inchangés.

![Réunion en trois zones : avant, pendant, après](images/ui-d-04-reunion-zones.webp)

## Préparer une réunion

1. Ouvrez le projet, onglet **Réunions**, puis **Planifier une réunion**.
2. Donnez un **Objet** (par exemple « Comité de suivi ») ; la **Date de la réunion** est proposée à aujourd’hui.
   **Planifier** : la réunion reçoit une référence (R-1).
3. L’application propose des éléments réels du projet : actions ouvertes, en retard ou à échéance proche, décisions à
   instruire, suites de la réunion précédente. Le bouton **Ajouter à l’ordre du jour**, en face d’un élément (par exemple A-1), le reprend.
4. Ajoutez vos propres points avec **Nouveau point** puis **Ajouter le point** ; réordonnez-les avec les boutons
   **↑** et **↓**.

![Ordre du jour préparé](images/c01-preparation.webp)

## Tenir la réunion

Onglet **Tenue** de la réunion :

- **Participants** : **Nom du participant**, puis **Ajouter le participant** ; la **Présence** (présent, excusé,
  absent) se règle à l’ajout ou ensuite.
- **Notes** : une zone par point, puis **Enregistrer les notes**. Tant que ce n’est pas fait, « Modifications non
  enregistrées » s’affiche. Cochez **Point incertain** si un point reste à confirmer. Les **Notes générales** ont leur
  propre bouton.
- **Pièces jointes** : indiquez le **Chemin du fichier à joindre**, puis **Joindre**. Le fichier est copié dans
  l’espace. Un fichier introuvable est signalé (« Fichier introuvable ou illisible. »).
- Si l’application se ferme avant l’enregistrement d’une saisie, elle la retrouve au retour : « Saisie non enregistrée
  retrouvée », bouton **Reprendre la saisie**.

### Le point courant et le minuteur

Dans **Notes par point**, un bandeau indique « Point 2 sur 5 », le point courant et « Suivant : … » (ou « Dernier point
de l’ordre du jour »). **Précédent** et **Suivant** changent de point ; seul le point courant est affiché, mais une
note non enregistrée d’un autre point n’est pas perdue. Le **minuteur** (**Démarrer**, **Pause**, **Reprendre**,
**Remettre à zéro**) mesure la durée du point ; il repart de zéro quand vous changez de point. Le point courant et le
minuteur ne servent qu’à l’écran : rien n’en est enregistré dans la réunion.

### Écran public (projection)

**Projeter** (dans le bandeau de la console) ouvre une seconde fenêtre « Écran public » : sur un écran secondaire,
en plein écran, s’il y en a un ; sinon dans une fenêtre ordinaire. Elle montre **seulement le titre du point courant
et le chronomètre**, sur fond noir : jamais vos notes, ni le point suivant, ni une donnée du projet, et on n’y saisit
rien. **Suivant** et **Précédent** y changent le titre. **Écran noir** (ou la touche **Espace** ou **Échap** dans la
fenêtre publique) masque tout ; la même commande rétablit l’affichage. **Arrêter la projection** ferme la fenêtre ;
elle se ferme aussi quand vous quittez l’étape « Tenue », changez de réunion, changez ou fermez l’espace, ou fermez la
fenêtre principale. Le choix de l’écran et le plein écran physiques ne sont pas encore vérifiés sur un poste à deux écrans.

**Diapositives.** Si une présentation (`.pptx`, `.ppt`, `.odp`…) est jointe à la réunion, le volet « Diapositives » de la
console (étape « Tenue ») la propose : **Afficher les diapositives** montre la diapositive courante et la suivante, avec
**Diapositive précédente** et **Diapositive suivante**, indépendamment du point en cours (aucun lien automatique entre
diapositive et point). Les **notes de l’orateur** de la diapositive courante s’affichent dans la console seulement.
Quand la projection est ouverte, l’écran public montre la diapositive courante en plein écran sur fond noir (image
fixe : ni animation, ni transition, ni vidéo) ; **Écran noir** reste prioritaire et **Fermer les diapositives** rend
l’écran public au titre et au chronomètre. Le rendu passe par le convertisseur facultatif (LibreOffice) : sans lui, ou
si le rendu échoue, la console l’indique et propose **Ouvrir le .pptx**. Les images sont jetables : rien n’est
enregistré ni synchronisé.

### Saisir un objet en séance

Sous chaque point (et sous les notes générales), **Saisir un objet…** ouvre un formulaire : choisissez la **Nature de
l’objet** (les types viennent de la méthode du projet, hors le type de la réunion elle-même), le titre et les champs,
puis **Enregistrer l’objet**. L’objet est créé dans le registre du projet **et** ajouté à l’ordre du jour de la réunion ;
il apparaîtra dans les sections du compte rendu qui listent ce type. Si l’ajout à l’ordre du jour échoue, l’objet reste
créé et le bouton devient **Réessayer l’ajout à l’ordre du jour** (il n’est pas créé deux fois). Le bouton n’est
proposé que si l’ordre du jour n’est pas figé. À la différence d’une proposition (ci-dessous), l’objet est créé tout de suite.

### Avant de tenir la réunion : les présences

Tant qu’un participant a une présence « inconnue », le bandeau **À faire avant de tenir la réunion** les nomme. Le passage
de la réunion à l’état « Tenue » est refusé avec le même message : indiquez présent, excusé ou absent pour chacun. Si la
méthode a déclaré cette transition dérogeable, **Déroger…** (dans « Fiche et statut ») permet de passer quand même,
avec une justification obligatoire inscrite à l’historique. Les autres contrôles de clôture (par exemple une réserve
bloquante encore ouverte) dépendent de la méthode : voir [Conditions sur les objets liés](03-methodes-studio.md).

## Proposer des actions et des décisions

Sur un point, **Proposer une action ou une décision** ouvre un dialogue : nature (action ou décision), **Intitulé**,
**Responsable**, **Échéance**. L’**Extrait source** reprend la note du point. Si l’intitulé ressemble à un élément
existant, une alerte de doublon s’affiche (sans bloquer). **Enregistrer la proposition**.

![Dialogue de proposition](images/c02-proposition.webp)

**Rien n’entre dans le projet à ce stade** : l’onglet de la réunion affiche « Propositions (2 en attente) » et la liste
des actions du projet est inchangée.

## Rédiger et publier le compte rendu

Quand la réunion passe à l’état « Tenue » (ou autre état terminé), le **brouillon du compte rendu est généré
automatiquement**, s’il n’en existe pas déjà. Si cette génération échoue, la clôture reste valide, l’historique le note et
le bouton **Générer le brouillon** (onglet **Compte rendu**) relance. Les sections dépendent du type de réunion ; par exemple :
« Participants », « Faits et échanges », « Décisions et actions validées », « Propositions en attente », « Points
incertains ». Une section peut aussi lister les objets d’un type (voir le [chapitre 3](03-methodes-studio.md)). Corrigez le
texte, **Enregistrer les corrections**.

![Brouillon du compte rendu](images/c03-compte-rendu-brouillon.webp)

**Si les données ont changé** (note, objet, proposition…) depuis la génération du brouillon, un avertissement « Données
modifiées depuis la génération du brouillon » s'affiche et **Publier est refusé**. Utilisez **Régénérer à partir de la
réunion** puis **Confirmer la régénération** : les corrections faites à la main dans le brouillon sont alors remplacées. Les
versions déjà publiées ne sont jamais touchées.

**Publier la version 1** fige le compte rendu. Une correction ultérieure crée une version 2 avec un **Motif de la
correction** obligatoire ; la version 1 reste intacte et consultable (toutes les versions publiées sont conservées et
listées sous « Versions publiées »). L’application indique quelles sections changeront avant la publication, et refuse de
publier s’il n’y a aucune différence.

![Compte rendu publié et figé](images/c05-compte-rendu-publie.webp)

### Exporter un compte rendu publié

Sous chaque version publiée, choisissez le **Format** (**Page web (HTML)** ou **Document Word (DOCX)**) puis :

- **Ranger dans la réunion** : une copie est jointe à la réunion (onglet Tenue, Pièces jointes), sous le nom
  `CR-<référence>-v<version>.html` ou `.docx`. Une seule copie par version et par format ; refaire l’export n’en ajoute pas.
  Le bouton est inactif si la réunion est en lecture seule ;
- **Enregistrer sous…** : le fichier est écrit à l’emplacement que vous choisissez, **hors du dossier de l’espace**.

Seules les versions publiées s’exportent, pas le brouillon.

### Ouvrir des diapositives jointes

Un fichier de diapositives (.pptx) se joint comme toute pièce (**Joindre** dans l’onglet **Tenue**). Le bouton **Ouvrir**
de sa ligne l’ouvre avec le programme de votre poste ; il est inactif si le fichier est indisponible (la ligne dit
pourquoi). Les diapositives se montrent aussi dans la séance et à l’écran public : voir **Diapositives** plus haut
(étape « Tenue »).

## Examiner les propositions

Onglet **Propositions** de la réunion. Chaque carte montre l’extrait source et le point d’origine. Pour chaque
proposition :

- **Accepter** : l’élément est créé dans le projet (par exemple A-2) ;
- **Modifier puis accepter** : corrigez (échéance, responsable…), puis **Accepter avec ces modifications** ;
- **Rejeter** : un **Motif du rejet** est obligatoire, puis **Confirmer le rejet**.

Les doublons possibles entre propositions sont signalés ; accepter demande alors une confirmation (« J’ai vérifié :
accepter »).

![Propositions examinées](images/c04-examen.webp)

L’élément accepté apparaît sous **la même référence** dans les onglets Actions, Kanban, Planning et Calendrier ; sa
fiche indique « validée par … » et « modifiée avant validation ». L’onglet **Propositions** du projet regroupe aussi
les propositions venant d’autres sources (assistants, extensions) ; une proposition devenue périmée (objet modifié
depuis) ne peut plus être acceptée, seulement rejetée.

## Réunion suivante et statuts

Une nouvelle réunion rappelle la **réunion précédente** et suggère ses suites (par exemple A-2).

![Réunion suivante](images/c06-reunion-suivante.webp)

Une fois le compte rendu publié, l’écran de la réunion propose **Marquer la réunion comme tenue** ; si la méthode
exige un commentaire, refuse le passage (les raisons sont alors affichées) ou propose plusieurs états terminés, il
propose à la place **Changer le statut dans « Fiche et statut »**. Le bouton **Fiche et
statut** fait passer la réunion à **Tenue** (l’ordre du jour est alors figé) ou **Annulée** (lecture seule).

![Réunion annulée en lecture seule](images/c08-reunion-annulee.webp)

## Enregistrer une réunion (facultatif)

L’enregistrement n’est jamais fait par défaut. Il exige, pour chaque réunion, un **accord d’enregistrement** tracé.
Dans l’écran de la réunion, le panneau **Transcription** réunit tout le parcours : prévenir les participants, enregistrer
avec le micro ou importer un fichier audio, transcrire. La rubrique **Enregistrements** du menu garde les réglages
(conservation, notice) et le partage des transcriptions. La suite de ce chapitre décrit ce que le code de l’écran fait ; le
parcours n’a été joué qu’avec un faux moteur et un faux micro (voir « Transcrire depuis l’écran de la réunion », plus bas).

### Régler la conservation et la notice

Rubrique **Enregistrements** du menu latéral :

- **Conservation** : l’en-tête de la page l’indique, aucune durée de conservation n’est réglée par défaut (rien n’est
  supprimé). Le responsable de
  l’espace peut fixer une **Durée (jours) — vide : aucune règle** séparément pour l’audio et pour la transcription, avec une **Justification
  (finalité)** obligatoire. **Aperçu de ce qui serait supprimé** montre l’effet avant tout.
- **Notice aux participants** : l’application propose un **brouillon**. Il ne dit que des faits sur le produit (le son et le
  texte restent sur ce poste ; rien n’est envoyé ailleurs sans un choix visible) ; la finalité, le responsable et la personne à
  qui s’adresser restent des passages entre crochets « [à compléter : … ] » que **votre organisation** remplace par son
  propre texte. Tant qu’un passage reste, l’écran dit « À compléter avant d’enregistrer : » avec les champs concernés, le bouton
  **Enregistrer la notice** reste inactif et le module refuse la notice. L’application ne fournit aucun texte juridique ; le
  brouillon est à relire par le propriétaire avant tout usage réel.

### Prévenir les participants, donner l’accord, importer un fichier audio

Dans le panneau **Transcription** de la réunion, l’étape **Prévenir les participants** montre la notice (ou le brouillon à
compléter, pour un compte qui peut l’enregistrer ; sinon « Demandez à un responsable d’enregistrer la notice aux participants. »).
Une fois la notice enregistrée, cochez « Les participants ont reçu l’information ci-dessus » : l’accord d’enregistrement est donné
**à votre premier geste**, quand vous cliquez sur **Démarrer l’enregistrement** ou sur **Importer un fichier audio…**, jamais
avant. La case est décochée après la décision. L’accord est aussi demandé pour un fichier que vous possédez déjà : il porte sur la
conservation du son dans l’espace, et rien n’est décidé à votre place. **Retirer l’accord** (rubrique **Enregistrements**) est
toujours possible ; l’historique des accords est conservé.

Formats acceptés à l’import : .wav, .mp3, .m4a, .aac, .ogg, .oga, .opus, .webm, .flac, 500 Mo au plus. **Les fichiers .mp4
(enregistrements de Teams ou de Zoom, par exemple) ne sont pas acceptés.**

![Notice, accord et audio importé (rubrique Enregistrements)](images/m04-enregistrement.webp)

### Capturer le micro — simulé seulement

Dans le panneau **Transcription**, l’étape **Source du son** propose **Démarrer l’enregistrement** seulement si l’accord est en
vigueur ou prêt à être donné (notice enregistrée et case cochée). Pendant la capture, « ● Enregistrement en cours » s’affiche,
avec **Pause**, **Reprendre** et **Arrêter et conserver**. Un retrait d’accord arrête la capture.

![Capture en cours (source audio simulée ; capture antérieure au panneau « Transcription »)](images/m05-capture.webp)

> Ce parcours n’est prouvé qu’avec une **source audio simulée** par le navigateur intégré (faux périphérique Chromium,
> sous Linux et sous Windows hébergé). Le **micro réel** et un **poste Windows réel** ne sont pas vérifiés (recette
> `VERIFICATION_WINDOWS.md`, étapes H6).

### Transcription — non disponible en pratique

La section **Fournisseurs** affiche la transcription locale comme « conçu » (non disponible) et la transcription
externe comme « testé sur serveur simulé ». Dans le parcours testé, le moteur externe n’est jamais activé et aucun
audio n’est envoyé. Ne comptez pas sur la transcription dans cette version.

## Transcrire depuis l’écran de la réunion

> **Ce qui n’a jamais été essayé.** Tous les essais de cette section ont utilisé un **faux moteur** et un **faux micro**,
> sous Linux. Le vrai moteur n’a **jamais transcrit un vrai enregistrement** dans l’application, aucun poste Windows ni micro
> réel n’a servi, et aucune personne n’a lu ces écrans pour dire s’ils sont plus simples. Ce que ce texte dit de la qualité, de la
> vitesse et des durées est **provisoire**. La procédure pour l’essayer vraiment est dans
> [`docs/qualite/ESSAI_REEL_TRANSCRIPTION.md`](../qualite/ESSAI_REEL_TRANSCRIPTION.md).

La transcription est facultative et se fait **sur ce poste** : le son et le texte ne sont envoyés nulle part
(« La transcription se fait sur ce poste : le son et le texte ne sont envoyés nulle part. »).

### Les étapes

1. Ouvrez la réunion : le panneau **Transcription** montre en haut l’état du moteur.
2. **Prévenir les participants** : notice enregistrée, case « Les participants ont reçu l’information ci-dessus » cochée
   (voir plus haut).
3. **Source du son** : **Démarrer l’enregistrement** puis **Arrêter et conserver**, ou **Importer un fichier audio…**.
4. Sous l’enregistrement, choisissez la **Langue de l’enregistrement** (le français est la langue essayée jusqu’ici ; les autres
   peuvent donner des résultats moins sûrs ; **Détecter la langue** est proposé), puis cliquez sur **Transcrire**. Le choix
   « Où transcrire ? » n’apparaît que s’il y a plusieurs possibilités (par exemple un service en ligne activé).
5. Une barre montre l’avancement : « Préparation du moteur (une seule fois) » au tout premier usage, « Préparation du son »,
   « Repérage des passages parlés », puis « Transcription en cours » avec le pourcentage et le temps écoulé ; une estimation
   « Il reste environ … » n’apparaît qu’après 5 % et 30 secondes de travail.
6. Le texte s’affiche sous l’enregistrement, avec la phrase « Relisez le texte : une transcription automatique peut contenir des
   erreurs, surtout si le son est mauvais. » et **Copier le texte**. Si rien n’est reconnu, l’écran dit « Aucune parole n’a été
   reconnue ». Les valeurs enregistrées avec la transcription (moteur, modèle) sont dans le bloc replié **Détails techniques**.

Aucun bouton ne corrige le texte dans cette version du panneau.

### L’état du moteur et que faire s’il manque

La ligne d’état du panneau dit l’une de ces phrases :

- « Moteur de transcription : prêt » ;
- « Moteur de transcription : à préparer » : le moteur est présent ; il se prépare (contrôle, puis activation) au premier clic
  sur **Transcrire**, en une seule fois ;
- « Moteur de transcription : ne démarre pas » : le dernier contrôle a échoué ; **Transcrire** le refait, et la cause est dans
  **Détails techniques** ;
- « Moteur de transcription non installé : voici comment faire » : ce poste n’a pas le moteur. Il est livré avec l’installateur
  complet de l’application (le modèle pèse environ 390 Mo) ; réinstallez avec cette version. Sans moteur, vous pouvez toujours
  enregistrer et relire vos réunions.

En équipe, préparer le moteur est un droit d’administration : un compte qui ne l’a pas voit « Demandez à un responsable de
préparer la transcription. ». La rubrique **Fournisseurs** garde le réglage détaillé du moteur (bouton **Vérifier le moteur**).
Un service de transcription en ligne, s’il est activé, garde l’aperçu des données envoyées et sa case d’accord à chaque envoi.

### Annuler

Pendant la transcription, **Annuler la transcription** demande confirmation dans la ligne (« Annuler la transcription ? Le travail
déjà fait sera perdu. », **Oui, annuler** ou **Continuer**). L’annulation arrête le moteur et **ne conserve rien** ; l’écran dit
« Transcription annulée : rien n’a été conservé. Vous pouvez recommencer quand vous voulez. ». Un service en ligne ne peut pas
être arrêté une fois l’envoi parti. Si vous quittez la réunion pendant une transcription, elle continue : au retour, le panneau
se rattache et la barre reprend.

### Les réunions longues

Les seuils ci-dessous sont des **hypothèses non mesurées sur un poste réel** : l’essai réel doit les remplacer.

- dès **1 h** d’enregistrement, l’écran avertit que la transcription sera longue ;
- dès **2 h**, il dit « très long » : la mémoire du poste peut manquer, vous pouvez essayer mais découper est plus sûr ;
- au-delà de **4 h**, la transcription est refusée avec une phrase claire ;
- le moteur dispose d’un délai de **deux fois la durée** du son (au moins 1 h, au plus 8 h) ; passé ce délai, il est arrêté et rien
  n’est conservé ;
- tant qu’aucune mesure du poste n’existe, le temps annoncé est **0,8 fois la durée** du son (estimation prudente) ; avec le mode
  de mesure, c’est la médiane des vitesses mesurées.

Le son est entièrement préparé en mémoire avant d’être remis au moteur (environ 115 Mo par heure) : pour un enregistrement très
long, l’écran dit que la mémoire a manqué (« La mémoire du poste n’a pas suffi pour préparer ce son. ») et propose de découper.
Le découpage automatique n’existe pas.

### Le mode de mesure (facultatif)

Le bloc replié **Mesure (facultatif)**, désactivé par défaut, garde sur ce poste la durée et les erreurs de chaque transcription
(« jamais le texte, ni le son, ni le nom d’un fichier »). Cochez **Mesurer les prochaines transcriptions** pour l’activer ; le
tableau montre les dix dernières lignes, avec une vitesse lisible (« 2 fois plus vite que le son ») ; **Copier le résumé** met
dans le presse-papiers un résumé de nombres à relire avant de l’envoyer ; **Effacer les mesures** vide le journal (cent lignes
au plus, aucun envoi, aucune synchronisation). Activer ou effacer la mesure laisse une trace dans le **Journal**
(« Mesure de la transcription réglée »), comme l’annulation (« Transcription annulée »).
