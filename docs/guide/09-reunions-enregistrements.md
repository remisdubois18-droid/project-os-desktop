# 9. Réunions et enregistrements

Cas d’usage : UC-29 à UC-35. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `dfb816a9`) |
|---|---|
| Préparer une réunion (ordre du jour, dossier) — UC-29 | Vérifié sous Linux (e2e `meetings.spec.ts`) |
| Tenir la réunion : participants, notes, pièces jointes — UC-30 | Vérifié sous Linux, sans audio (e2e `meetings.spec.ts`) |
| Accord d’enregistrement, notice, import d’un fichier audio — UC-30 | Intégré sous Linux (`STATUS.md` : « vérifié (Linux) sans audio ; enregistrement … intégrés ») ; e2e `recordings.spec.ts` avec un fichier audio fabriqué pour le test |
| Capture du micro dans l’écran de la réunion — UC-30 | **Simulé seulement** : testé avec une source audio simulée (faux périphérique Chromium, Linux et Windows hébergé) ; micro réel non vérifié (`STATUS.md` : « enregistrement et capture du micro intégrés (Linux et Windows hébergé, faux périphérique Chromium ; micro réel non vérifié) ») |
| Transcription par un moteur externe — UC-31 | **Simulé seulement** (serveur simulé ; jamais activée dans le parcours à l’écran) |
| Transcription locale — UC-31 | Intégré (Linux) (`STATUS.md` : « moteur local embarqué (parcours e2e avec travailleur factice ; moteur réel sans essai reproductible) ») ; **jamais exercée avec le vrai moteur ni avec un vrai enregistrement** ; le modèle de reconnaissance n’est pas dans le dépôt |
| Compte rendu par type de réunion — UC-32 | Vérifié sous Linux (rédaction manuelle) |
| Choisir comment préparer le compte rendu (mes notes, texte parlé classé par point, résumé par une IA) ; corriger un texte transcrit — UC-32, UC-31 | **Intégré (Linux)** : essais d’intégration et unitaires, parcours à l’écran par essai automatisé ; **jamais essayé avec un vrai enregistrement, un vrai moteur de transcription ni un vrai service d’IA** ; espace individuel seulement ; Windows non essayé |
| Lot « séance et compte rendu » (clôture contrôlée, saisie en séance, console, brouillon à la clôture, export HTML/Word) — UC-30, UC-32 | Intégré à la branche `claude/scr-integration` ; ce chapitre décrit ce que le code de l’écran et du module fait ; **parcours à l’écran non rejoué par l’auteur de ce texte** (voir `CAPTURES_A_RELIRE.md`) |
| Écran public et diapositives de la séance (console, notes de l’orateur, écran noir) — UC-30 | `STATUS.md`, UC-30 (2026-10-26) : e2e `meetings-public-screen.spec.ts`, `meetings-slides.spec.ts`, `meetings-slide-page.spec.ts` réussis sous Linux (V7 finale) ; **jamais vus à la main par un humain** ; champ `diapo` contrôlé sans décodage complet de l’image, `publicScreen.*` hors catalogue de droits ; le rendu passe par LibreOffice facultatif ; poste à deux écrans non vérifié ; Windows non essayé |
| Examiner les propositions — UC-33, UC-34 | Vérifié sous Linux (e2e `meetings.spec.ts`, `proposals.spec.ts`) |
| Retrouver les éléments validés dans le projet — UC-35 | Vérifié sous Linux |
| Gains rapides du lot U1 (ergonomie) | `STATUS.md`, paragraphe sur l’ergonomie : « Vérifié sous Linux (e2e `ux-gains-rapides.spec.ts`, `ux-droits-sans-trace.spec.ts`, essais unitaires de U) » ; **Windows non vérifié** |
| Réunion en trois zones nommées « avant / pendant / après » (lot UI) | Intégré à l’assemblage local (branche `devin/ui-tranche-d`, tranche C du lot UI) ; vérifié par les tests automatisés du lot (essai unitaire `ux-reunion-avant-pendant-apres.test.ts`, zones retrouvées à l’écran par `ux-mon-travail-liste.spec.ts`) ; état non encore recopié dans STATUS.md ; **Windows non vérifié par la recette humaine** |

Tout ce chapitre fonctionne **sans IA et sans réseau**, sauf deux usages facultatifs que vous déclenchez vous-même : la
transcription par un moteur externe et, pour le compte rendu, le résumé rédigé par une IA.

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
l’écran public au titre et au chronomètre. Le rendu passe par LibreOffice (gratuit, installé à part) : sans lui, la
console écrit « Pour voir ce fichier dans l’application, installez LibreOffice (gratuit). », donne la marche à suivre
(l’adresse s’affiche en texte à copier) et propose **Vérifier de nouveau** ; si le rendu échoue, elle l’indique et propose
**Ouvrir le .pptx**. Les images sont jetables : rien n’est enregistré ni synchronisé.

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

### Choisir comment préparer le compte rendu

En tête de l’onglet **Compte rendu**, le bloc **Comment préparer ce compte rendu ?** propose trois choix, **par réunion** ;
le choix reste le vôtre et rien n’est imposé :

- **Mes notes** (par défaut) : le brouillon reprend les notes tapées, comme décrit plus haut. Tant que vous n’enregistrez
  rien, le bloc reste replié sur une ligne et rien ne change pour vous.
- **Le texte parlé** : le texte de l’enregistrement transcrit est repris **sous chaque point** de l’ordre du jour, sous
  vos notes, introduit par « Texte parlé : » ; celui d’un point incertain va dans « Points incertains ». Les sections
  « Décisions et actions validées », « Propositions en attente » et « Points incertains » restent distinctes : le texte
  parlé s’y ajoute, il ne les remplace jamais. Les propositions faites par un assistant à partir de la transcription y
  figurent avec la mention « proposée par un assistant » (rien n’est créé sans validation).
- **Un résumé rédigé par une IA** (facultatif) : ajoute au brouillon une section « Résumé proposé par une IA », vide ; il n’est proposé que si un service d’IA est activé pour les résumés (grisé sinon, avec la raison).

**Où commence chaque point ?** Aucune donnée ne relie encore un point de l’ordre du jour à un instant de l’audio : c’est
vous qui l’indiquez. Dans la liste des passages du texte, **Un point commence ici** pose le début d’un point à cet
instant (**Retirer le repère** le défait). L’écran dit combien de points ont un repère (« 2 points sur 4 ont un repère »).
Règle de classement : un passage appartient au point dont le repère est le dernier repère placé avant lui ; ce qui vient
avant le premier repère, ou tout le texte s’il n’y a aucun repère, est repris en un bloc « Texte parlé non classé ». Un
saut de paragraphe est inséré quand deux passages sont séparés d’au moins 2 secondes (valeur de départ **jamais essayée
sur de la vraie parole**).

**Corriger le texte.** **Corriger** ouvre un passage en place ; **Enregistrer la correction** crée une **nouvelle version**
du texte : l’original est gardé, jamais modifié. Un seul enregistrement sert à un compte rendu.

**Après un changement** (choix, repère, texte corrigé), le brouillon existant n’est pas modifié tout seul : le bandeau
« Données modifiées depuis la génération du brouillon » apparaît, et c’est **Générer le brouillon** ou **Régénérer à partir
de la réunion** qui applique le choix. « Utiliser ce choix pour mes prochaines réunions » en fait votre choix habituel
(jamais pour le résumé par une IA). Sans transcription au moment de la génération, le brouillon est tiré des notes et
l’écran le dit.

**Espace d’équipe.** Le texte parlé et le résumé ne sont proposés **qu’en espace individuel** : les enregistrements restent
sur le poste alors que les brouillons voyagent. En équipe, seul « Mes notes » est proposé, et aucun enregistrement n’est
lu. La copie remise à un invité ne contient jamais le brouillon quand il reprend du texte parlé.

**Conservation.** Le texte repris dans le compte rendu fait partie du compte rendu : la durée de conservation des
transcriptions ne l’efface pas (elle efface chaque version de la transcription séparément). Un texte parlé trop long pour
un compte rendu (plus de 150 000 caractères) est **refusé avec un message**, jamais coupé.

> Limites : aucun vrai enregistrement ni vrai moteur n’a servi aux essais (fichiers fabriqués, faux moteur, serveur
> simulé de trois phrases de 3 secondes). Captures du guide non refaites pour ce bloc.

### Résumé rédigé par une IA (facultatif)

Le choix **Un résumé rédigé par une IA** ajoute au brouillon une section « Résumé proposé par une IA », **vide** : rien n’est
envoyé tant que vous ne le décidez pas. Il est grisé, avec la raison dite, s’il n’y a **aucune transcription**, en **espace
d’équipe**, ou si **aucun service d’IA n’est activé pour les résumés**.

- **L’accord se donne par assistant.** Dans « Fournisseurs », la case **Réunion — résumé** est distincte de « Réunion —
  actions » : une connexion accordée à « Réunion — actions » ne couvre pas le résumé. Pour une connexion **déjà activée**, il
  faut la désactiver puis la réactiver en cochant « Réunion — résumé » (l’écran le rappelle).
- **Ce qui part.** **Voir ce qui serait envoyé** montre la destination, la taille, si le texte quitte ce poste ou y reste,
  et le texte exact : consignes fixes et **toute la transcription retenue** (corrigée à la main si elle l’a été), **en une
  seule demande**, sans découpage. Au-delà de 120 000 caractères (proposition de départ, à ratifier), la demande est
  refusée avec un message, rien n’est coupé. Le texte parlé est traité comme une donnée : une phrase qui ressemble à une
  consigne part telle quelle, entre les balises, et la consigne fixe interdit de la suivre.
- **L’accord d’enregistrement de la réunion** est contrôlé avant l’envoi et après la réponse : retiré pendant l’envoi, la
  réponse n’est pas conservée.
- **Le résumé reçu est une proposition non officielle**, marquée « Proposition rédigée par une IA — non officielle, à
  relire ». **Reprendre dans le compte rendu** l’écrit dans la section réservée, avec une ligne de provenance (assistant,
  modèle, destination, « repris par <nom> le <date> ») ; **Ne pas le reprendre** l’abandonne. Il ne remplace jamais « Décisions
  et actions validées », « Propositions en attente » ni « Points incertains » ; les actions restent celles de « Réunion —
  actions », validées une à une.
- **Rien n’est gardé ailleurs** : le résumé non repris n’est pas conservé (il n’apparaît pas dans les « Réponses gardées »
  du projet). Repris, il fait partie du compte rendu : la durée de conservation des transcriptions ne l’efface pas.

> Limites : la **qualité** d’un résumé et la tenue de la consigne sur un vrai modèle sont **inconnues** (essais avec un
> serveur simulé seulement, jamais un vrai service d’IA). Espace individuel seulement.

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

### Régler la conservation et la notice

Section **Enregistrements** du menu latéral :

- **Conservation** : l’en-tête de la page l’indique, aucune durée de conservation n’est réglée par défaut (rien n’est
  supprimé). Le responsable de
  l’espace peut fixer une **Durée (jours) — vide : aucune règle** séparément pour l’audio et pour la transcription, avec une **Justification
  (finalité)** obligatoire. **Aperçu de ce qui serait supprimé** montre l’effet avant tout.
- **Notice aux participants** : rédigée par vous (**Finalité**, **Responsable**, **Destinataires**, **À qui
  s’adresser**), puis **Enregistrer la notice**. L’application ne fournit aucun texte juridique.

### Donner l’accord et importer un fichier audio

Choisissez le **Projet** et la **Réunion**. Cochez « Les participants ont reçu l’information ci-dessus », puis
**Accorder l’enregistrement**. Vous pouvez alors **Importer un fichier audio…** existant.

![Notice, accord et audio importé](images/m04-enregistrement.webp)

**Retirer l’accord** est toujours possible ; l’historique des accords est conservé.

### Capturer le micro — simulé seulement

Dans l’écran de la réunion, le panneau **Enregistrement** propose **Démarrer l’enregistrement** seulement si un accord
est en vigueur. Pendant la capture, « ● Enregistrement en cours » s’affiche, avec **Pause**, **Reprendre** et
**Arrêter et conserver**. Un retrait d’accord arrête la capture.

![Capture en cours (source audio simulée)](images/m05-capture.webp)

> Ce parcours n’est prouvé qu’avec une **source audio simulée** par le navigateur intégré (faux périphérique Chromium,
> sous Linux et sous Windows hébergé). Le **micro réel** et un **poste Windows réel** ne sont pas vérifiés (recette
> `VERIFICATION_WINDOWS.md`, étapes H6).

### Transcription

Deux chemins existent dans le produit, **aucun n’a été exercé avec un vrai enregistrement** :

- **Moteur local embarqué** : le texte reste sur le poste, aucun audio ne part. Il est branché et son parcours est essayé
  avec un **faux moteur** ; le vrai moteur n’a pas d’essai reproductible. Le modèle de reconnaissance (Whisper « small »)
  **n’est pas dans le dépôt** (il se récupère par `scripts/fetch-local-stt.mjs`) et le moteur n’est embarqué que dans
  l’installateur Windows ; ailleurs la transcription locale reste indisponible.
- **Moteur externe** : essayé sur un **serveur simulé** seulement. L’audio ne part qu’avec un accord d’envoi tracé pour cet
  envoi.

Le texte obtenu se **corrige à la main** dans l’onglet **Compte rendu** (voir « Choisir comment préparer le compte
rendu »). Le panneau de transcription de l’écran de la réunion est décrit ailleurs.
