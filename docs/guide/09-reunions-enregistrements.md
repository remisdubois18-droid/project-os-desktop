# 9. Réunions et enregistrements

Cas d’usage : UC-29 à UC-35. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, copie du 2026-12-17) |
|---|---|
| Préparer une réunion (ordre du jour, dossier) — UC-29 | Vérifié sous Linux (e2e `meetings.spec.ts`) |
| Heures de réunion reprises par l’agenda exporté — L2bis-A4 | Vérifié sous Linux (e2e `mandat-heures.spec.ts`, fichier ICS) ; CalDAV sur serveur simulé seulement ; aucun vrai Outlook ni Exchange essayé |
| Tenir la réunion : participants, notes, pièces jointes — UC-30 | Vérifié sous Linux, sans audio (e2e `meetings.spec.ts`) |
| Accord d’enregistrement, notice, import d’un fichier audio — UC-30 | Intégré sous Linux (`STATUS.md` : « vérifié (Linux) sans audio ; enregistrement … intégrés ») ; e2e `recordings.spec.ts` avec un fichier audio fabriqué pour le test |
| Son du poste mêlé au micro (visio tenue dans l’outil d’un autre) — UC-30 | **Simulé seulement** (tranche rd-0e) : garde, choix de la source, refus et mélange essayés sous Linux avec un son du poste simulé (e2e `mandat-rd-0e.spec.ts`) ; le vrai son du poste (Windows ; macOS à vérifier) n’a jamais été capté |
| Capture du micro dans l’écran de la réunion — UC-30 | **Simulé seulement** : testé avec une source audio simulée (faux périphérique Chromium, Linux et Windows hébergé) ; micro réel non vérifié (`STATUS.md` : « enregistrement et capture du micro intégrés (Linux et Windows hébergé, faux périphérique Chromium ; micro réel non vérifié) ») |
| Transcription par un moteur externe — UC-31 | **Simulé seulement** : vérifié sous Linux sur serveur simulé (e2e `fin-b2-transcription-externe.spec.ts` : accord d’envoi distinct, un seul envoi, aucun envoi après retrait) ; jamais avec un vrai service |
| Transcription locale — UC-31 | Intégré (Linux) (`STATUS.md` : « moteur local : parcours vérifié (Linux) avec travailleur factice ; moteur réel sans essai reproductible ») ; **jamais exercée avec le vrai moteur ni avec un vrai enregistrement** ; le modèle de reconnaissance n’est pas dans le dépôt |
| Compte rendu par type de réunion — UC-32 | Vérifié sous Linux (rédaction manuelle) |
| Choisir comment préparer le compte rendu (mes notes, texte parlé classé par point, résumé par une IA) ; corriger un texte transcrit — UC-32, UC-31 | **Intégré (Linux)** : essais d’intégration et unitaires, parcours à l’écran par essai automatisé ; **jamais essayé avec un vrai enregistrement, un vrai moteur de transcription ni un vrai service d’IA**  ; Windows non essayé |
| Lot « séance et compte rendu » (clôture contrôlée, saisie en séance, console, brouillon à la clôture, export HTML/Word) — UC-30, UC-32 | Intégré à la branche `claude/scr-integration` ; ce chapitre décrit ce que le code de l’écran et du module fait ; **parcours à l’écran non rejoué par l’auteur de ce texte** (voir `CAPTURES_A_RELIRE.md`) |
| Écran public et diapositives de la séance (console, notes de l’orateur, écran noir) — UC-30 | `STATUS.md`, UC-30 (2026-10-26) : e2e `meetings-public-screen.spec.ts`, `meetings-slides.spec.ts`, `meetings-slide-page.spec.ts` réussis sous Linux (V7 finale) ; **jamais vus à la main par un humain** ; champ `diapo` contrôlé sans décodage complet de l’image, `publicScreen.*` hors catalogue de droits ; le rendu passe par LibreOffice facultatif ; poste à deux écrans non vérifié ; Windows non essayé |
| Examiner les propositions — UC-33, UC-34 | Vérifié sous Linux (e2e `meetings.spec.ts`, `proposals.spec.ts`) |
| Retrouver les éléments validés dans le projet — UC-35 | Vérifié sous Linux |
| Gains rapides du lot U1 (ergonomie) | Vérifié sous Linux (e2e `ux-gains-rapides.spec.ts`) |
| Réunion en trois zones nommées « avant / pendant / après » (lot UI) | Intégré à l’assemblage local (branche `devin/ui-tranche-d`, tranche C du lot UI) ; vérifié par les tests automatisés du lot (essai unitaire `ux-reunion-avant-pendant-apres.test.ts`, zones retrouvées à l’écran par `ux-mon-travail-liste.spec.ts`) ; état non encore recopié dans STATUS.md ; **Windows non vérifié par la recette humaine** |

Tout ce chapitre fonctionne **sans IA et sans réseau**, sauf deux usages facultatifs que vous déclenchez vous-même : la
transcription par un moteur externe et, pour le compte rendu, le résumé rédigé par une IA.

La rubrique **Réunions** de la partie **Portefeuille** liste aussi, hors d’un projet, les réunions de tous les projets
actifs, et ouvre la réunion choisie dans son projet (voir le [chapitre 1](01-installer-demarrer.md)). La période et la
recherche n’apparaissent qu’une fois une réunion inscrite.

![Réunions de tous les projets](images/s-01-reunions-globales.webp)

## L’écran d’une réunion : trois zones

L’écran d’une réunion range ses onglets sous **trois zones nommées**, dans l’ordre du déroulement :

- **Avant** : l’onglet **Préparation** (participants, ordre du jour, pièces jointes) ;
- **Pendant** : l’onglet **Pendant la réunion** (vérifications du micro, participants, notes, pièces jointes, propositions) ;
- **Après** : propositions à examiner et compte rendu.

Le mot « Tenue » désigne l’état d’une réunion terminée, jamais un onglet.

Ces trois zones viennent juste sous l’en-tête de la réunion : l’ordre du jour se lit dès l’ouverture (D-370). Les outils
des modules, **enregistrement et transcription**, **sondages de la réunion**, **invitation et envoi du compte rendu**, sont
rangés dessous, dans le bloc **Enregistrement, transcription, sondages et envois**. Il est replié tant que vous ne l’avez
pas ouvert ; un clic sur son titre l’ouvre ou le replie, et ce choix est gardé sur ce poste. Replié, un enregistrement en
cours continue. La liste des réunions du projet, à gauche, reste en vue quand vous descendez dans une réunion. En arrivant
sur la page Réunions, la prochaine réunion à venir est ouverte d’office à droite ; une réunion tenue passe dans
**Passées**, même le jour même.

Le **Tableau de bord** du projet (encart « Prochaine réunion »), **Mon travail** et la recherche ouvrent tous la page de la
réunion, onglet **Préparation** ; la fiche générale reste accessible par **Fiche et statut**.

L’en-tête de la réunion résume l’essentiel sans ouvrir une zone : type, date, état, nombre de participants, marque
« compte rendu publié », lecture seule éventuelle. Le jour de la réunion et après, tant qu’elle n’est ni tenue ni annulée,
il propose **Clore la réunion** et **Annuler la réunion**. Passer d’une zone à l’autre reste votre choix — aucune
transition n’est forcée.

![Réunion en trois zones : avant, pendant, après](images/ui-d-04-reunion-zones.webp)

## Préparer une réunion

1. Ouvrez le projet, rubrique **Réunions**, puis **+ Réunion** (en haut à droite de la page).
2. Donnez un **Objet** (par exemple « Comité de suivi ») ; la **Date de la réunion** est proposée à aujourd’hui.
   Facultatif : le choix **En salle ou à distance** (En salle, À distance, En salle et à distance) et le **Lien d’accès** (lien Teams, Zoom ou Meet collé).
   Seules les adresses `https://` et `http://` sont acceptées ; un autre lien est refusé avant l’envoi et **Planifier**
   reste grisé. **Planifier** : la réunion reçoit une référence (R-1). Une réunion planifiée sans modalité dit « Non
   précisé ».
   Vous pouvez donner une **heure de début** et une **heure de fin** à la réunion (facultatives : sans elles, la réunion
   dure la journée entière). Une fin qui n’est pas après le début est refusée. L’heure se change ensuite dans la ligne repliée
   **Horaire et accès à la réunion** de la Préparation, et apparaît dans la liste des réunions. Une réunion ne peut pas passer minuit : l’heure de fin
   est celle du même jour, après l’heure de début. Pour une séance qui se prolonge au-delà de minuit, planifiez deux réunions.
   **Invitation d’un partenaire.** Si vous avez reçu l’invitation d’un partenaire (Teams, Zoom, Meet ou autre),
   enregistrez-la depuis votre messagerie (fichier `.ics`), puis **Importer une invitation de calendrier (.ics)…** : l’objet, la date, la
   modalité « À distance » et le lien d’accès sont repris dans le dialogue, avec la plateforme reconnue d’après le lien
   (« Plateforme reconnue d’après le lien : Microsoft Teams. »). Vérifiez, puis **Planifier**. L’heure de l’invitation est
   reprise dans la description de la réunion (« Heure de l’invitation : 14:00 (fuseau …). ») ; une heure écrite en temps
   universel (UTC) est convertie à l’heure de votre poste, et la date suit (une réunion à 23 h 30 UTC passe au lendemain à
   Paris) ; une heure écrite avec un fuseau nommé est reprise telle quelle. Le lien est cherché dans les champs prévus pour
   lui, puis dans le texte de l’invitation, où seul un lien de Teams, Zoom, Meet ou Webex est pris (jamais un lien d’aide).
   Un fichier qui n’est pas une
   invitation, trop gros (plus de 512 Kio), qui annule la réunion ou qui en contient plusieurs est refusé, et rien n’est
   repris ; un lien autre que `https://` ou `http://` est écarté. Une réunion récurrente : seule la première date est
   reprise (l’invitation de la série, pas celle d’une séance déplacée). Project OS n’écrit rien chez le partenaire.
3. Sous l’ordre du jour, **Reprendre depuis le dossier** (replié, avec le nombre d’éléments à proposer) liste des éléments
   réels du projet : actions ouvertes, en retard ou à échéance proche, décisions à instruire, suites de la réunion
   précédente. Le bouton **Ajouter à l’ordre du jour**, en face d’un élément (par exemple A-1), le reprend.
4. Ajoutez vos propres points avec **Nouveau point** puis **Ajouter le point** ; réordonnez-les avec les boutons
   **↑** et **↓**.
5. **Documents de la réunion** : choisissez un **point d’avancement** pour ajouter ses décisions attendues à l’ordre du jour et
   **Joindre le diaporama du point** ; **Reprendre les participants et leurs rôles** de la réunion précédente ; joignez une
   **version** choisie d’un document du projet (**Joindre cette version** : le fichier « v2-… » tel quel, l’original reste
   dans Documents). **Répéter** ouvre chaque pièce projetable comme en séance (diapositives, notes, effets non restitués,
   motif d’un échec), puis **Essayer l’écran de projection** sur l’écran choisi parmi ceux du poste.

**Depuis un point d’avancement.** Dans la rubrique « Points d’avancement », **Préparer la réunion de comité…** sur un point
ouvre la rubrique « Réunions » : si la méthode a un type de réunion de comité, la prochaine réunion de comité ouverte à venir est
proposée ; sinon, la prochaine réunion ouverte à venir (une réunion terminée ou annulée ne l’est jamais). À défaut, une
**Nouvelle réunion**, dont vous réglez l’objet, la
date et le type. **Préparer la réunion** ajoute les décisions attendues du point à l’ordre du jour et joint ses pièces au
dossier de séance, chacune à sa version du jour du point ; d’un document diffusé plusieurs fois, seule la dernière édition
diffusée est jointe. Une pièce altérée, sans version ou déjà jointe est dite et laissée de côté. La réunion s’ouvre, le point déjà choisi dans ses Documents de la réunion
(**Joindre le diaporama du point** reste un geste de votre part). Dans l’onglet **Pendant la réunion**, la liste **Présentation** propose aussi les
**Schémas du projet** (version enregistrée, projetée comme une image). Quand vous **Saisissez un élément…** pendant la
projection d’une pièce de la réunion, la pièce et la diapositive affichées à l’ouverture du formulaire sont notées sur le point
de l’élément (« Saisi pendant « v2-… », diapositive n. ») ; le nom d’une version jointe depuis Documents porte son numéro
(« v2-… »), celui du diaporama du point n’en porte pas ; comme toute note de point, cette
phrase est reprise par le compte rendu, et vous pouvez la modifier ou l’effacer dans l’onglet **Pendant la réunion**. Rien n’est noté pendant la
projection d’un document ou d’un schéma du projet : seules les pièces de la réunion le sont.

### Horaire et accès à la réunion

Dans la **Préparation**, la ligne repliée **Horaire et accès à la réunion** dit déjà l’horaire et la modalité ; un clic
l’ouvre. L’ouvrir n’enregistre rien.

- **Horaire** : **Modifier l’horaire**, heure de début et de fin (facultatives).
- **Accès à la réunion** : en salle ou à distance (« Non précisé » si rien n’a été choisi) et l’hôte du lien.
  **Ouvrir le lien** demande d’abord votre confirmation (Project OS montre l’adresse exacte) ; **Copier le lien** le
  copie, puis vide le presse-papiers au bout d’une minute (le lien peut porter le code de la réunion) : collez-le
  aussitôt. **Modifier la modalité et le lien** puis **Enregistrer**. À distance ou en hybride : « La séance se tient dans
  l’outil du lien ; Project OS capte le micro de ce poste, et aussi le son du poste si vous choisissez « Micro et son du poste ». » Le lien n’est jamais repris au compte rendu ni montré à
  l’écran public ; le Journal dit seulement que le lien a été posé, changé ou retiré, jamais son texte.
- **Plateforme et compte rendu de l’hôte** (à distance, en hybride ou avec un lien) : la plateforme reconnue d’après le
  lien (Microsoft Teams, Zoom, Google Meet, Webex, ou « Autre plateforme ») et ce qu’on peut espérer en obtenir
  (enregistrement, transcription, compte rendu de l’hôte) : « à qualifier » pour une plateforme reconnue, tant qu’aucun
  fichier réel de cette plateforme n’a été essayé avec Project OS, « sans source » sinon. Un **message pour demander le
  compte rendu à l’hôte** est prêt (objet, titre, date et plateforme, jamais le lien) : **Copier le message**, puis
  envoyez-le depuis votre messagerie (le presse-papiers est vidé ensuite). Si la séance « À distance » n’a ni
  enregistrement ni transcription repris, le compte rendu porte une section **Source du compte rendu** : « Séance sans
  source orale : … établi d’après les notes prises pendant la séance. »

Les rôles des participants se lisent dans **Participants** ; pour reprendre ceux de la réunion précédente, utilisez
**Reprendre les participants et leurs rôles** dans les Documents de la réunion, où se trouvent aussi
**Répéter** et le choix de l’écran de projection.

### Avant de démarrer : micro, son, notice et accord

En tête de l’onglet **Pendant la réunion**, le bloc replié **Avant de démarrer : micro, son, notice et accord** rassemble
les vérifications d’avant l’enregistrement. L’ouvrir n’enregistre rien.

- **Micro** : **Tester le micro** (le même test que dans le panneau Transcription : rien n’est enregistré, 30 secondes au
  plus ; pendant le test, « Démarrer l’enregistrement » est indisponible partout).
- **Son** : **Jouer un son d’essai** (une seconde, sur la sortie son du poste).
- **Notice et accord, compte rendu** : notice d’information enregistrée ou non, accord d’enregistrement en vigueur ou
  non, préparation du compte rendu choisie ou non (« Prêt » ou « À faire »).
- **Ouvrir l’enregistrement et la transcription** ouvre le bloc des outils : c’est là, à côté de **Démarrer
  l’enregistrement**, que se choisit le **Son à enregistrer** (**Micro seul** par défaut, ou **Micro et son du poste**,
  voir « Capturer le son du poste ») et que se lit l’état du moteur de transcription.

![Ordre du jour préparé](images/c01-preparation.webp)

## Tenir la réunion

Dans la liste, une réunion **Passée** encore « Planifiée » est marquée **À clore**, avec **Marquer tenue** et **Annuler** :
rien ne change sans votre clic. Le jour même, **Clore la réunion** se trouve dans l’en-tête de la réunion.

Onglet **Pendant la réunion** :

- **Participants** : **Nom du participant**, puis **Ajouter le participant** ; la **Présence** (présent, excusé,
  absent) se règle à l’ajout ou ensuite.
- **Notes** : une zone par point, puis **Enregistrer les notes**. Tant que ce n’est pas fait, « Modifications non
  enregistrées » s’affiche. Cochez **Point incertain** si un point reste à confirmer. Les **Notes générales** ont leur
  propre bouton.
- **Décision prise en séance** : sous un point qui traite une décision encore à prendre, **Enregistrer la décision prise
  en séance** ouvre une fenêtre (date préremplie avec le jour de la réunion ; **Décideur** demandé s’il est exigé et vide) ;
  la décision passe à « Prise », la réunion est notée dans le **Registre des décisions** et le brouillon du compte rendu
  l’écrit dans « Décisions et actions validées ». Tout est enregistré ensemble ou rien : si la méthode refuse, rien ne change.
  Un brouillon fait avant cet enregistrement est périmé : régénérez-le avant de publier.
- **Notes privées** : sous les notes de chaque point et sous les notes générales, une zone à part, **Notes privées
  (restent sur ce poste, jamais dans le compte rendu)**, puis **Enregistrer la note privée**. Une note privée n’entre
  jamais dans le brouillon, la version publiée, un export (compte rendu, données, fichier ou dossier du projet), le
  Journal, la recherche ni une demande à l’IA ; elle n’a pas de bouton **Proposer…**. Elle est relue à la réouverture
  et gardée par la sauvegarde complète de ce poste. Exception à la reprise d’une saisie décrite plus bas : une note privée
  **non enregistrée** n’est gardée nulle part et se perd si l’application se ferme ; enregistrez-la. Ce que vous tapez dans la zone **Notes** ordinaire, en revanche,
  fait le compte rendu : ne confondez pas les deux zones. 
- **Pièces jointes** : indiquez le **Chemin du fichier à joindre**, puis **Joindre**. Le fichier est copié dans
  l’espace. Un fichier introuvable est signalé (« Fichier introuvable ou illisible. »).
- Si l’application se ferme avant l’enregistrement d’une saisie, elle la retrouve au retour : « Saisie non enregistrée
  retrouvée », bouton **Reprendre la saisie**.

### Le point courant et le minuteur

En tête de la console, la modalité de la réunion (« À distance », « Non précisé »…) avec **Ouvrir le lien** et
**Copier le lien** quand un lien d’accès est donné. Le lien reste dans la console : la salle ne le voit pas.

Dans **Notes par point**, un bandeau indique « Point 2 sur 5 », le point courant et « Suivant : … » (ou « Dernier point
de l’ordre du jour »). **Précédent** et **Suivant** changent de point ; seul le point courant est affiché, mais une
note non enregistrée d’un autre point n’est pas perdue. Le **minuteur** (**Démarrer**, **Pause**, **Reprendre**,
**Remettre à zéro**) mesure la durée du point ; il repart de zéro quand vous changez de point. Le minuteur ne sert qu’à
l’écran.

**Journal de séance.** Pendant la réunion, Project OS note sur ce poste, avec l’heure, chaque passage à un point (et le point
en cours à l’ouverture de l’onglet **Pendant la réunion**), chaque diapositive affichée et la fermeture des diapositives ; pour une pièce de la
réunion, il note aussi son nom et son empreinte. Rien d’autre : ni note, ni titre, ni image, ni son. Ce journal reste sur
ce poste avec la réunion (5 000 lignes au plus par réunion ; au-delà, plus rien n’est noté) ; il ne voyage pas avec le
fichier du projet. Il sert à poser les repères de séance du texte parlé (voir « Choisir comment préparer le compte
rendu »). Si le journal ne peut pas être écrit (projet clôturé, par exemple), la séance et la projection continuent.

### Écran public (projection)

**Projeter** (dans le bandeau de la console) ouvre une seconde fenêtre « Écran public » : sur un écran secondaire,
en plein écran, s’il y en a un ; sinon dans une fenêtre ordinaire. Elle montre **seulement le titre du point courant
et le chronomètre**, sur fond noir, et l’état de la collecte pendant un enregistrement de la réunion : jamais vos notes, ni le point suivant, ni une donnée du projet, et on n’y saisit
rien. **Suivant** et **Précédent** y changent le titre. **Écran noir** (ou la touche **Espace** ou **Échap** dans la
fenêtre publique) masque tout ; la même commande rétablit l’affichage. **Arrêter la projection** ferme la fenêtre ;
elle se ferme aussi quand vous quittez l’onglet « Pendant la réunion », changez de réunion, changez ou fermez l’espace, ou fermez la
fenêtre principale. Le choix de l’écran et le plein écran physiques ne sont pas encore vérifiés sur un poste à deux écrans.

**État de la collecte.** Quand le micro de la réunion enregistre, un bandeau fixe en bas de l’écran public le dit à la
salle : « Enregistrement en cours », « Enregistrement suspendu » (pause) ou « Enregistrement interrompu » (capture
coupée par une fermeture ou un arrêt brutal, en attente de **Conserver la partie enregistrée** ou **Supprimer**). Rien
d’autre n’y figure : ni nom, ni heure, ni titre de réunion. La console indique ce que la salle lit (« La salle voit :
Enregistrement en cours »). **Écran noir** masque aussi ce bandeau. Le bandeau couvre le bas de la diapositive
projetée. Il suit l’état enregistré par l’application, pas le micro lui-même : un micro coupé ou débranché pendant la capture s’affiche
« Enregistrement interrompu » ; une nouvelle capture remet « Enregistrement en cours ». Si le micro tombe pendant une pause, ou après un envoi
refusé, la salle lit aussi « Enregistrement interrompu ». Si l’arrêt n’a pas pu être enregistré, la salle peut encore lire « Enregistrement en cours » alors que
rien n’enregistre. Les invités à distance ne voient rien.

**Diapositives.** Si une présentation (`.pptx`, `.ppt`, `.odp`…) est jointe à la réunion, le volet « Diapositives » de la
console (onglet « Pendant la réunion ») la propose : **Afficher les diapositives** montre la diapositive courante et la suivante, avec
**Diapositive précédente** et **Diapositive suivante**, indépendamment du point en cours (aucun lien automatique entre
diapositive et point). Les **notes de l’orateur** de la diapositive courante s’affichent dans la console seulement.
Quand la projection est ouverte, l’écran public montre la diapositive courante en plein écran sur fond noir (image
fixe : ni animation, ni transition, ni vidéo) ; **Écran noir** reste prioritaire et **Fermer les diapositives** rend
l’écran public au titre et au chronomètre. Le rendu passe par LibreOffice (gratuit, installé à part) : sans lui, la
console écrit « Pour voir ce fichier dans l’application, installez LibreOffice (gratuit). », donne la marche à suivre
(l’adresse s’affiche en texte à copier) et propose **Vérifier de nouveau** ; si le rendu échoue, elle l’indique et propose
**Ouvrir le .pptx**. Les images sont jetables : rien n’est enregistré.
Le volet propose aussi les documents du projet que vous pouvez lire (PDF et images sans LibreOffice, fichiers Office
convertis ; version courante, dont le numéro s’affiche) et l’on y change de diapositive au clavier ou à la télécommande
(Page suivante ou flèche droite, Page précédente ou flèche gauche, **B** pour l’écran noir), sauf pendant une saisie. Si
l’écran de projection est débranché, l’écran public se replie dans une fenêtre ordinaire et revient en plein écran au
rebranchement ; après une fermeture ou un arrêt brutal, le retour dans l’onglet « Pendant la réunion » propose **Reprendre la projection** (même
point, minuteur en pause, même diapositive, gardés sur ce poste seulement) ou **Repartir du début**.

### Saisir un élément en séance

Sous chaque point (et sous les notes générales), **Saisir un élément…** ouvre un formulaire : choisissez la **Nature de
l’élément** (les types viennent de la méthode du projet, hors le type de la réunion elle-même), le titre et les champs,
puis **Enregistrer l’élément**. L’élément est créé dans le registre du projet **et** ajouté à l’ordre du jour de la réunion ;
il apparaîtra dans les sections du compte rendu qui listent ce type. Si l’ajout à l’ordre du jour échoue, l’élément reste
créé et le bouton devient **Réessayer l’ajout à l’ordre du jour** (il n’est pas créé deux fois). Le bouton n’est
proposé que si l’ordre du jour n’est pas figé. À la différence d’une proposition (ci-dessous), l’élément est créé tout de suite.

### Avant de tenir la réunion : les présences

Tant qu’un participant a une présence « inconnue », le bandeau **À faire avant de tenir la réunion** les nomme. Le passage
de la réunion à l’état « Tenue » est refusé avec le même message : indiquez présent, excusé ou absent pour chacun. Si la
méthode a déclaré cette transition dérogeable, **Exception justifiée…** (dans « Fiche et statut ») permet de passer quand même,
avec une justification obligatoire inscrite à l’historique. Les autres contrôles de clôture (par exemple une réserve
bloquante encore ouverte) dépendent de la méthode : voir [Conditions sur les éléments liés](03-methodes-studio.md).

## Proposer des actions et des décisions

Sur un point, **Proposer une action ou une décision** ouvre un dialogue : nature (action ou décision), **Intitulé**,
**Responsable**, **Échéance**. Si la méthode du projet déclare un type d’exigence (rôle « exigences » de « Recette et
qualité », d’office dans Cycle en V 2.3.0 et Agile à échéance fixe 1.3.0), le bouton devient **Proposer une action, une
décision ou une exigence** et la nature **Exigence** s’ajoute, avec les champs de ce type. L’**Extrait source** reprend la note du point. Si l’intitulé ressemble à un élément
existant, une alerte de doublon s’affiche (sans bloquer). **Enregistrer la proposition**.

![Dialogue de proposition](images/c02-proposition.webp)

**Rien n’entre dans le projet à ce stade** : l’onglet de la réunion affiche « À valider (2 en attente) » et la liste
des actions du projet est inchangée.

## Rédiger et publier le compte rendu

Quand la réunion passe à l’état « Tenue » (ou autre état terminé), le **brouillon du compte rendu est généré
automatiquement**, s’il n’en existe pas déjà. Si cette génération échoue, la clôture reste valide, l’historique le note et
le bouton **Rédiger le compte rendu** (onglet **Compte rendu**) relance. Sans texte, l’onglet **Compte rendu** propose
**Rédiger le compte rendu** : les sections s’ouvrent, préremplies avec ce que la réunion contient déjà, et le curseur est
posé dans la première. Les sections dépendent du type de réunion ; par exemple :
« Participants », « Faits et échanges », « Décisions et actions validées », « Propositions en attente », « Points
incertains ». Une section peut aussi lister les objets d’un type (voir le [chapitre 3](03-methodes-studio.md)). Corrigez le
texte, **Enregistrer les corrections**.

![Brouillon du compte rendu](images/c03-compte-rendu-brouillon.webp)

**Si les données ont changé** (note, objet, proposition…) depuis la génération du brouillon, un avertissement « Données
modifiées depuis la génération du brouillon » s'affiche et **Publier est refusé**. Enregistrez d’abord vos corrections (tant qu’elles ne le sont pas, **Régénérer à partir de la réunion** est grisé),
puis utilisez **Régénérer à partir de la réunion** et **Confirmer la régénération** : vos corrections enregistrées
sont gardées et le nouveau texte de la réunion est repris. Si une même phrase a changé à la fois dans vos corrections
et dans la réunion, Project OS montre les deux textes de la section : choisissez **Garder ma correction**, **Prendre
le nouveau texte** ou **Écrire le texte** (**Retirer la section** si la réunion ne la produit plus), puis
**Appliquer** ; **Annuler** ne change rien. Un message dit ensuite ce qui a été fait, par exemple « 1 correction
gardée, 1 section reprise de la réunion ». Un brouillon préparé avant cette version est régénéré comme avant : ses
corrections sont remplacées, et l’écran le dit. Des corrections retrouvées après une fermeture inattendue doivent
d’abord être rétablies et enregistrées, ou ignorées. Les versions déjà publiées ne sont jamais touchées.

**Publier la version 1** fige le compte rendu. Une correction ultérieure crée une version 2 avec un **Motif de la
correction** obligatoire ; la version 1 reste intacte et consultable (toutes les versions publiées sont conservées et
listées sous « Versions publiées »). L’application indique quelles sections changeront avant la publication, et refuse de
publier s’il n’y a aucune différence.

Le compte rendu dit **les éléments liés tels qu’au jour de la réunion** (titre, état, champs affichés), retrouvés dans leur
historique : publié trois jours plus tard, il dit encore ouverte une réserve levée ou supprimée le lendemain. Si l’historique d’un élément ne permet pas de retrouver cet
état (élément plus ancien que l’historique, ou créé après la réunion), rien n’est deviné : son état actuel est repris et un
encadré le dit. Une fois la version 1 publiée, cet état est gardé : corriger une coquille ne change pas les réserves qu’il
dit ouvertes, et la version 2 se publie sans régénérer. Si l’état a changé depuis la réunion, un encadré vous le dit. Pour reprendre l’état d’aujourd’hui, cochez **Reprendre l’état d’aujourd’hui des éléments liés** en régénérant ;
l’encadré dit alors « repris à votre demande le … ». Quand une réserve inscrite à l’ordre du jour est levée pendant la
réunion, le brouillon propose une ligne « Réserve … levée le … » sous le point : gardez-la, corrigez-la ou supprimez-la.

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

**Après la clôture.** Quand une réunion enregistrée est clôturée, Project OS propose **Transcrire et préparer le brouillon**. Rien
n’est lancé sans ce clic. Enregistrez d’abord vos corrections en cours. Le clic transcrit le son sur ce poste puis régénère le
brouillon en gardant vos corrections enregistrées ; si votre choix était « Mes notes », ou si vous n’aviez encore rien choisi, il prend
« Le texte parlé » pour cette réunion ; un choix « texte parlé » ou IA est gardé. Un brouillon ancien n’est jamais remplacé par ce
bouton, et rien n’est alors changé, pas même votre choix : utilisez « Régénérer à partir de la réunion », qui vous demande
confirmation. Le bloc « Préparer le compte rendu » dit où en est chaque étape, et si le brouillon a été préparé avec le texte parlé.
Si l’application est fermée pendant la transcription, le bloc dit « interrompue » au retour : cliquez sur **Relancer**. Un service en
ligne n’est jamais appelé par ce bouton : il passe par l’aperçu et votre accord, dans le panneau « Transcription ».

**Où commence chaque point ?** Quand la séance a été enregistrée par le micro de ce poste pendant la réunion, Project OS
pose lui-même un **repère de séance** pour chaque point : le moment où vous êtes passé à ce point pour la première fois
après le début de l’enregistrement (seuls **Suivant** et **Précédent** changent de point ; Page suivante et la
télécommande changent la diapositive, qui est notée à part). Le point en cours au début de
l’enregistrement commence à 0:00. Les pauses sont retirées du calcul. Chaque repère dit son origine, par exemple « 2.
Budget — commence à 12:30 — posé par la séance (passage au point à 10:14) », et l’écran les compte (« 4 points sur 4 ont
un repère (3 posés par la séance) »). Limites : un seul repère par point (si vous revenez à un point, ce qui suit reste au
point d’avant) ; aucun repère après une capture interrompue dont l’heure n’est pas connue, ni au-delà de la fin du texte ;
**aucun repère de séance pour un enregistrement importé** (son ou transcription), l’écran le dit. Vous gardez la main :
dans la liste des passages du texte, **Un point commence ici** pose le début d’un point à cet instant ; un repère posé à
la main n’est jamais remplacé. **Retirer le repère** retire un repère, qu’il soit posé à la main ou par la séance : un
repère de séance retiré n’est plus jamais proposé, même après une relance de l’application.
Règle de classement : un passage appartient au point dont le repère est le dernier repère placé avant lui ; ce qui vient
avant le premier repère, ou tout le texte s’il n’y a aucun repère, est repris en un bloc « Texte parlé non classé ». Un
saut de paragraphe est inséré quand deux passages sont séparés d’au moins 2 secondes (valeur de départ **jamais essayée
sur de la vraie parole**). Quand un passage porte le nom de son intervenant (transcription importée d’un tiers, par
exemple un VTT Teams), le texte parlé le reprend : « Paul Durand : Le budget révisé est prêt… », avec un nouveau
paragraphe à chaque changement d’intervenant ; un passage sans nom reste sans nom (jamais « inconnu ») : s’il suit un
passage nommé, il ouvre un paragraphe sans nom, pour qu’on ne l’attribue pas à la personne d’avant. Les **propos non
recueillis** de la capture (voir « Capturer le micro ») sont dits à leur place, sous le point concerné, par exemple
« Propos non recueillis de 10:12 à 10:19 (pause) » ; une capture interrompue l’est à la fin du point en cours. Le nom des
intervenants et ces phrases n’apparaissent qu’avec **Le texte parlé** : **Mes notes** ne change pas. Un brouillon que
vous avez corrigé garde vos corrections quand vous le régénérez. Un brouillon déjà généré dont seuls les noms des
intervenants changeraient n’est pas dit « modifié depuis la génération » : régénérez-le pour les voir apparaître.

**Corriger le texte.** **Corriger** ouvre un passage en place ; **Enregistrer la correction** crée une **nouvelle version**
du texte : l’original est gardé, jamais modifié. Un seul enregistrement sert à un compte rendu.

**Après un changement** (choix, repère, texte corrigé), le brouillon existant n’est pas modifié tout seul : le bandeau
« Données modifiées depuis la génération du brouillon » apparaît, et c’est **Régénérer à partir
de la réunion** qui applique le choix. Vos corrections enregistrées dans le brouillon sont gardées à la régénération ; en cas de doute, Project OS vous demandera quel texte retenir. Un résumé rédigé par une IA, déjà repris dans le brouillon, est gardé lui aussi. « Utiliser ce choix pour mes prochaines réunions » en fait votre choix habituel
(jamais pour le résumé par une IA). Sans transcription au moment de la génération, le brouillon est tiré des notes et
l’écran le dit.

La copie remise à un invité ne contient jamais le brouillon quand il reprend du texte parlé.

**Conservation.** Le texte repris dans le compte rendu fait partie du compte rendu : la durée de conservation des
transcriptions ne l’efface pas (elle efface chaque version de la transcription séparément). Un texte parlé trop long pour
un compte rendu (plus de 150 000 caractères) est **refusé avec un message**, jamais coupé.

> Limites : aucun vrai enregistrement ni vrai moteur n’a servi aux essais (fichiers fabriqués, faux moteur, serveur
> simulé de trois phrases de 3 secondes). Captures du guide non refaites pour ce bloc.

### Résumé rédigé par une IA (facultatif)

Le choix **Un résumé rédigé par une IA** ajoute au brouillon une section « Résumé proposé par une IA », **vide** : rien n’est
envoyé tant que vous ne le décidez pas. Il est grisé, avec la raison dite, s’il n’y a **aucune transcription**, ou si **aucun service d’IA n’est activé pour les résumés**.

- **L’accord se donne par assistant.** Dans « Services d’IA », la case **Réunion — résumé** est distincte de « Réunion —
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

- **Ranger dans la réunion** : une copie est jointe à la réunion (onglet « Pendant la réunion », Pièces jointes), sous le nom
  `CR-<référence>-v<version>.html` ou `.docx`. Une seule copie par version et par format ; refaire l’export n’en ajoute pas.
  Le bouton est inactif si la réunion est en lecture seule ;
- **Enregistrer sous…** : le fichier est écrit à l’emplacement que vous choisissez, **hors du dossier de l’espace**.

Seules les versions publiées s’exportent, pas le brouillon.

**Avec un modèle de l’organisation** (CR-MODELE) : si l’espace a au moins un modèle de compte rendu **publié** (chapitre 8,
« Modèle de compte rendu de réunion »), cochez **Avec un modèle de l’organisation**, choisissez le **Modèle** et le
**Format**. Le choix se fait à chaque export ; le modèle publié en dernier est proposé d’abord. Sans la case, l’export reste
la page web ou le Word simple ci-dessus, inchangé (les courriels joignent toujours ce fichier simple).

- le fichier est au format du modèle : **Word** pour un modèle Word, **ODT** pour un modèle ODT (pas de conversion de l’un
  à l’autre) ; **PDF** seulement si **LibreOffice est installé** sur le poste, sinon le choix est grisé avec le message
  « LibreOffice n’est pas installé » ;
- la copie rangée s’appelle `CR-<référence>-v<version>-<nom du modèle>-m<version du modèle>-<empreinte>.<extension>` : le
  nom du modèle (40 signes au plus), la version du modèle publiée utilisée et 8 signes tirés du contenu. Si le modèle change
  de version, si le modèle est renommé ou si une donnée lue change, une **nouvelle** copie est rangée et l’ancienne reste ;
  un même export refait ne s’ajoute pas ;
- le fichier est rempli avec la version **publiée** du compte rendu choisie (jamais le brouillon) ; il faut pouvoir lire la
  réunion, sinon l’export est refusé et rien n’est rangé.

**Limite connue** : si le type de la réunion a changé après la publication, le champ « type de réunion » du modèle donne la
clé du type de la version publiée (pas son libellé).

### Ouvrir des diapositives jointes

Un fichier de diapositives (.pptx) se joint comme toute pièce (**Joindre** dans l’onglet **Pendant la réunion**). Le bouton **Ouvrir**
de sa ligne l’ouvre avec le programme de votre poste ; il est inactif si le fichier est indisponible (la ligne dit
pourquoi). Les diapositives se montrent aussi dans la séance et à l’écran public : voir **Diapositives** plus haut
(onglet « Pendant la réunion »).

### Envoyer un compte rendu publié par courriel

Sous l’en-tête de la réunion, le panneau **Envoyer le compte rendu (messagerie du projet)** joint une version publiée à un
message, après aperçu exact et accord ; il ne paraît que si une messagerie est reliée au projet. Le panneau **Outlook** fait de même depuis votre compte Microsoft 365. Voir le chapitre des connecteurs.
Dans les deux panneaux, le texte du message est prérempli d’une phrase type, modifiable avant l’aperçu (« Reprendre la
phrase type » la rétablit).
Vous pouvez noter l’**adresse d’un participant** (facultative) dans la liste des participants. À l’envoi, **Ajouter les
participants** reprend les adresses connues et vous dit qui n’en a pas.
La phrase préremplie est celle réglée pour le projet (onglet Communications), sinon pour l’espace (page Connecteurs),
sinon celle du produit ; sans pièce jointe, la phrase du produit sans pièce jointe.

## Examiner les propositions

Onglet **À valider** de la réunion. Chaque carte montre l’extrait source et le point d’origine. Pour chaque
proposition :

- **Accepter** : l’élément est créé dans le projet (par exemple A-2) ;
- **Modifier puis accepter** : corrigez (échéance, responsable…), puis **Accepter avec ces modifications** ;
- **Rejeter** : un **Motif du rejet** est obligatoire, puis **Confirmer le rejet**.

Les doublons possibles entre propositions sont signalés ; accepter demande alors une confirmation (« J’ai vérifié :
accepter »).

**Source d’une proposition.** Sous chaque proposition, Project OS dit quand et où elle a été faite : l’heure, l’instant dans
l’enregistrement, le point, et la pièce projetée avec sa diapositive et son empreinte. Un instant qu’il ne peut pas connaître est dit
tel quel : avant le début de l’enregistrement, pendant une pause, après une interruption. **Lire le passage** ouvre le texte parlé,
dans « Compte rendu », au passage autour de cet instant. Pour une action extraite par l’assistant, la citation est cherchée dans le
texte retenu ; sinon « passage non retrouvé ».

![Propositions examinées](images/c04-examen.webp)

### Propositions de l’assistant, point par point (facultatif)

Un assistant reste facultatif : sans lui, tout ce qui précède se fait à la main. Avec lui (rubrique **Assistant IA** du projet,
**Réunion source** choisie, ou extraction depuis la transcription), le compte rendu envoyé revient sous forme de propositions de
quatre natures : **action**, **décision**, **réserve** et **question**. Elles apparaissent dans l’onglet **À valider** de la
réunion, section **Propositions de l’assistant, point par point**, rangées sous le point de l’ordre du jour d’où elles viennent
(ou **Hors ordre du jour**). Chacune garde son extrait.

- Le point est retrouvé sur votre poste, d’après l’intitulé rendu par l’assistant ou la place de l’extrait dans le texte envoyé :
  les intitulés de l’ordre du jour ne sont pas envoyés.
- Chaque nature devient un élément du type prévu par la méthode : une action du type choisi, une décision du premier type de
  décision, une réserve du type déclaré pour les réserves dans « Recette et qualité ». Une question devient une action (y
  répondre). Si la méthode n’a pas de type pour une nature, la proposition n’est pas créée et un avertissement le dit.
- **Ce qui n’a pas été décidé arrive « à confirmer »** : une négation (« lundi non validé », « la décision n’est pas prise »,
  « pas encore arbitré »), un point non tranché (« reste à valider », « en suspens », « à revoir »), une hypothèse (« si le budget
  suit », « sauf avis contraire »), une date remplacée (« mardi, finalement jeudi », « Mardi ? Non, jeudi ») ou reportée, une
  question, ou une décision ou une réserve dont l’extrait n’a pas été retrouvé. Project OS le relève lui-même dans le texte :
  l’assistant peut ajouter cette prudence, jamais la retirer.
- **Date remplacée** : la carte montre la date retenue, relevée dans le texte (« à confirmer : date remplacée, date retenue
  « jeudi » »). Si l’assistant a aussi proposé une échéance, un avertissement le dit à l’envoi : vérifiez-la avant d’accepter.
- **Accepter** crée l’élément ; pour une proposition « à confirmer », un second geste est demandé (**Je confirme : accepter**),
  ici comme dans la rubrique **Assistant IA**. Un doublon possible d’un élément ou d’une autre proposition est signalé ; accepter
  demande alors **J’ai vérifié : accepter**. **Corriger puis accepter** ouvre la fiche à corriger. **Écarter** la retire, avec
  un motif facultatif.
- Tant qu’elle n’est pas acceptée, une proposition « à confirmer » figure au compte rendu dans la section des points à confirmer
  du type de réunion (par exemple « Points à confirmer »), jamais parmi les décisions ou actions fermes ; si le type n’a pas
  cette section, elle reste parmi les propositions en attente avec la mention « à confirmer ».
- Une réponse de l’assistant mal formée (texte libre, réponse coupée, nature inconnue) est refusée et le message le dit : aucune
  proposition n’est créée.


La justesse de ce relevé sur de vrais comptes rendus en français n’a pas encore été mesurée : relisez chaque proposition.

L’élément accepté apparaît sous **la même référence** dans les onglets Actions, Kanban, Planning et Calendrier ; sa
fiche indique « validée par … » et « modifiée avant validation ». La rubrique **Propositions** du projet regroupe aussi
les propositions venant d’autres sources (assistants, extensions) ; une proposition devenue périmée (objet modifié
depuis) ne peut plus être acceptée, seulement rejetée.

## Réunion suivante et statuts

Une nouvelle réunion rappelle la **réunion précédente** et suggère ses suites (par exemple A-2).

![Réunion suivante](images/c06-reunion-suivante.webp)

Une fois le compte rendu publié, l’écran d’une réunion encore à venir propose **Marquer la réunion comme tenue** ; si la méthode
exige un commentaire, refuse le passage (les raisons sont alors affichées) ou propose plusieurs états terminés, il
propose à la place **Changer le statut dans « Fiche et statut »**. **Clore la réunion** (en-tête) ou le bouton **Fiche et
statut** font passer la réunion à **Tenue** (l’ordre du jour est alors figé) ou **Annulée** (lecture seule).

![Réunion annulée en lecture seule](images/c08-reunion-annulee.webp)

## Enregistrer une réunion (facultatif)

L’enregistrement n’est jamais fait par défaut. Il exige, pour chaque réunion, un **accord d’enregistrement** tracé.
Dans l’écran de la réunion, le panneau **Transcription** réunit tout le parcours : prévenir les participants, enregistrer
avec le micro ou importer un fichier audio, transcrire. La rubrique **Enregistrements** du menu garde les réglages
(conservation, notice) et le partage des transcriptions. La suite de ce chapitre décrit ce que le code de l’écran fait ; le
parcours n’a été joué qu’avec un faux moteur et un faux micro (voir « Transcrire depuis l’écran de la réunion », plus bas).

### Régler la conservation et la notice

Rubrique **Enregistrements** (partie **Portefeuille**) :

- **Conservation** : tant qu’aucune durée n’a été choisie pour l’espace, le bloc **Combien de temps garder les
  enregistrements ?** propose **12 mois** (cochés d’avance), **Une autre durée** (en jours) ou **Sans limite : rien n’est
  effacé**, avec **Pourquoi cette durée (obligatoire)** (une phrase est proposée pour les 12 mois, à changer si besoin) et
  la case **Effacer automatiquement ce qui dépasse cette durée (à chaque ouverture de l’espace)**, décochée : sans elle,
  l’effacement se fait quand vous appliquez la règle.
  **Rien n’est réglé ni effacé tant que vous n’avez pas cliqué sur Valider cette durée** ; sans validation, les
  enregistrements sont gardés sans limite, comme avant. La durée choisie vaut pour le son et pour les transcriptions. Si
  des enregistrements dépassent déjà cette durée, rien n’est effacé et l’effacement automatique n’est pas activé : le
  message le dit, et l’aperçu se revoit d’abord (voir ci-dessous). Ce bloc ne revient plus une fois un choix fait, même
  « sans limite ».
- Ensuite, le responsable de l’espace peut changer la **Durée (jours) — vide : aucune règle** séparément pour l’audio et
  pour la transcription, avec une **Justification (finalité)** obligatoire (pour une règle jamais choisie, le champ propose
  365 jours). **Aperçu de ce qui serait supprimé** montre l’effet avant tout. Après **Appliquer la règle**, un encadré
  **Et les sauvegardes ?** dit quelles sauvegardes en gardent encore une copie (voir la partie Effacement et sauvegardes,
  plus bas).
- **Notice aux participants** : l’application propose un **brouillon**. Il ne dit que des faits sur le produit (le son et le
  texte restent sur ce poste ; rien n’est envoyé ailleurs sans un choix visible) ; la finalité, le responsable et la personne à
  qui s’adresser restent des passages entre crochets « [à compléter : … ] » que **votre organisation** remplace par son
  propre texte. Tant qu’un passage reste, l’écran dit « À compléter avant d’enregistrer : » avec les champs concernés, le bouton
  **Enregistrer la notice** reste inactif et le module refuse la notice. L’application ne fournit aucun texte juridique ; le
  brouillon est à relire par le propriétaire avant tout usage réel.

### Date d’effacement de chaque enregistrement

Quand une durée est réglée, chaque enregistrement dit sous son nom **Son :** « effacement prévu le … », avec la durée et
« à la première ouverture de l’espace après cette date. » ; chaque transcription dit de même **Transcription :**
« effacement prévu le … ». Si l’effacement automatique n’est pas activé, la phrase dit « effacement quand la règle sera
appliquée » (rubrique **Enregistrements**). Une date dépassée est dite telle quelle (« durée de conservation dépassée
depuis le … »). Sans durée, aucune date n’est affichée.

### Effacement et sauvegardes

Effacer (règle de conservation appliquée, corbeille vidée, projet effacé définitivement) ne touche pas les sauvegardes
déjà faites. Après chacun de ces gestes, l’encadré **Et les sauvegardes ?** le dit : les sauvegardes faites avant le jour
et l’heure de l’effacement contiennent encore ce qui a été effacé ; puis, selon vos réglages, combien de sauvegardes
programmées en gardent une copie et la date à laquelle la rotation (garder les N dernières) les aura remplacées si chaque sauvegarde
programmée réussit (la rotation efface au plus vingt sauvegardes par passage) ; si la programmation garde tout, elles ne
sont jamais remplacées. Celles que la rotation n’effacera jamais (ancien dossier de sauvegarde, mises à l’écart, en lecture
seule ou modifiées) sont comptées à part : à effacer à la main ; celles d’un dossier injoignable au moment de l’effacement
(clé débranchée, dossier absent) aussi, sans date : elles y sont peut-être encore. Les sauvegardes de sécurité faites
avant une mise à jour de l’espace (sous-dossier « files/backup/auto ») ne sont jamais remplacées. Les copies faites à la
main restent telles quelles. Project OS ne modifie ni n’efface aucune de ces sauvegardes : à vous de les effacer à la main
si une personne demande l’effacement de sa voix.

### Prévenir les participants, donner l’accord, importer un fichier audio

Dans le panneau **Transcription** de la réunion, l’étape **Prévenir les participants** montre la notice (ou le brouillon à
compléter).
Une fois la notice enregistrée, tant qu’aucune durée de conservation n’est choisie, le panneau montre aussi le bloc
**Combien de temps garder les enregistrements ?** (12 mois proposés, voir plus haut) ; il ne bloque pas l’enregistrement.
Cochez « Les participants ont reçu l’information ci-dessus » : l’accord d’enregistrement est donné
**à votre premier geste**, quand vous cliquez sur **Démarrer l’enregistrement** ou sur **Importer un fichier audio…**, jamais
avant. La case est décochée après la décision. L’accord est aussi demandé pour un fichier que vous possédez déjà : il porte sur la
conservation du son dans l’espace, et rien n’est décidé à votre place. **Retirer l’accord** (rubrique **Enregistrements**) est
toujours possible ; l’historique des accords est conservé.

Formats acceptés à l’import : .wav, .mp3, .m4a, .aac, .ogg, .oga, .opus, .webm, .flac, 500 Mo au plus. **Les fichiers .mp4
(enregistrements de Teams ou de Zoom, par exemple) ne sont pas acceptés.**

### Importer la transcription d’une séance organisée par un tiers

Quand la séance est organisée par quelqu’un d’autre (un partenaire sur Teams, Zoom ou Meet, par exemple) et que son
organisateur vous a remis la transcription, cliquez sur **Importer une transcription…** dans l’étape **Source du son**. Le
dialogue demande :

- le fichier (**Choisir le fichier…**) : .vtt, .srt ou .txt, codé en UTF-8, 10 Mio au plus ;
- la **Plateforme** (Teams, Zoom, Meet ou autre) ;
- **Autorisée par** : la personne qui a autorisé la collecte, par exemple l’hôte de la séance ;
- la **Date de l’autorisation**, facultative.

Le bouton **Importer** reste inactif tant que le fichier, la plateforme et « Autorisée par » manquent. L’accord
d’enregistrement de la réunion est exigé comme pour un fichier audio (donné à ce premier geste si la case d’information est
cochée). Project OS garde le texte et ses horodatages, **pas le fichier** : seuls son nom, sa taille et son empreinte sont
notés. Un fichier mal formé est refusé dans le dialogue, qui reste ouvert, avec la ligne en cause (par exemple *Ligne 8 :
horodatage illisible*), et rien n’est ajouté.

La carte de l’enregistrement porte le badge **Transcription importée (sans son)** et sa provenance (« Teams — autorisée par
Marie Martin (hôte) le 08/12/2026 »). Elle n’a pas d’étape **Transcrire** : il n’y a pas de son. L’intervenant n’est écrit
devant un passage que lorsque le fichier le marque sans doute possible (balise `<v Nom>` d’un WebVTT, celle des exports de
Teams) ; un nom écrit dans le texte (`Paul Durand: …`, exports de Zoom) reste dans le texte tel quel, et aucun nom n’est
deviné. Le texte suit la règle de conservation des **Transcriptions** ; il se corrige et sert au compte rendu comme une
transcription faite sur ce poste. Un fichier .txt sans horodatage donne un seul passage « sans repère de temps ».

> Essayé avec des fichiers fictifs seulement (façon Teams, façon Zoom, .srt, .txt). Aucun vrai fichier de Teams, de Zoom ni de
> Meet n’a été importé.

![Notice, accord et audio importé (rubrique Enregistrements)](images/m04-enregistrement.webp)

### Capturer le micro — simulé seulement

Dans le panneau **Transcription**, l’étape **Source du son** propose **Démarrer l’enregistrement** seulement si l’accord est en
vigueur ou prêt à être donné (notice enregistrée et case cochée). Pendant la capture, « ● Enregistrement en cours » s’affiche,
avec **Pause**, **Reprendre** et **Arrêter et conserver**. Un retrait d’accord arrête la capture.

**Tester le micro avant la séance.** Dans l'étape **Source du son**, **Tester le micro** ouvre le micro pour 30 secondes au plus,
sans accord d'enregistrement : rien n'est enregistré ni gardé, seul le niveau du son est montré. Un voyant « Micro ouvert pour un
test — rien n'est enregistré » reste affiché ; la barre de niveau dit « Bon », « Faible » ou « Aucun son ». Le test s'arrête seul au
bout de 30 secondes, ou sur **Arrêter le test** ; le micro est alors libéré. Le test est indisponible pendant une capture, et
**Démarrer l'enregistrement** est indisponible pendant un test : arrêtez le test d'abord. Si le micro manque ou est refusé par le
système, le panneau le dit.

**Propos non recueillis.** Project OS note les moments où il n’a pas capté le son : une pause, l’arrêt du micro, une capture
interrompue (fermeture ou arrêt brutal de l’application). Le panneau les liste pendant la capture, puis la carte de
l’enregistrement, par exemple : *Propos non recueillis de 10:12 à 10:19 (pause)*, *Propos non recueillis à partir de 10:12
(capture interrompue)*. Quand l’heure n’est pas connue, la phrase dit la durée déjà enregistrée (*Propos non recueillis après
00:42:10 d’enregistrement (capture interrompue)*) : aucune heure n’est inventée. Une capture faite avant cette version ne dit rien.
L’heure d’une capture interrompue est celle de la dernière écriture de son fichier sur le disque. Avec **Le texte parlé**,
le compte rendu reprend ces phrases sous le point concerné.

![Capture en cours (source audio simulée ; capture antérieure au panneau « Transcription »)](images/m05-capture.webp)

> Ce parcours n’est prouvé qu’avec une **source audio simulée** par le navigateur intégré (faux périphérique Chromium,
> sous Linux et sous Windows hébergé). Le **micro réel** et un **poste Windows réel** ne sont pas vérifiés (recette
> `VERIFICATION_WINDOWS.md`, étapes H6).

### Capturer le son du poste — simulé seulement

Quand la réunion se tient dans l’outil de visio d’un autre (Teams, Zoom…), le micro de ce poste ne capte que votre voix.
Pour enregistrer aussi les voix que vous entendez dans votre casque, choisissez **Micro et son du poste** sous **Son à
enregistrer**, dans l’étape **Source du son** du panneau Transcription, avant **Démarrer
l’enregistrement**. Les mêmes règles s’appliquent : rien n’est capté sans l’accord d’enregistrement, et le son du poste
n’est ouvert qu’entre le démarrage et l’arrêt ou la pause.

- Le son du poste est **mêlé** à votre micro : un seul enregistrement, transcrit comme les autres. Pendant la capture, le
  panneau affiche « ● Enregistrement en cours » suivi de « (micro et son du poste) » ; le Journal dit la source au démarrage et à la
  conservation.
- **Aucune image n’est enregistrée.** Le système peut fournir une image de la fenêtre de Project OS en même temps que le
  son : elle est arrêtée aussitôt. Ni l’écran ni la fenêtre d’une autre application ne sont jamais demandés.
- Utilisez un **casque** : avec des haut-parleurs, le micro reprend aussi le son du poste (écho).
- Le son du poste n’est prévu que sous **Windows** (macOS à vérifier). Ailleurs, ou si le système le refuse, le panneau
  dit « Son du poste indisponible ou refusé » ou « Son du poste non capté » ; rien n’est enregistré : choisissez **Micro
  seul** pour enregistrer quand même.
- Si le son du poste s’arrête pendant la capture (fin du partage par le système), le panneau dit « Le son du poste n’est
  plus capté : seul le micro est enregistré. » Si le micro tombe, la capture s’interrompt comme d’habitude et la salle lit
  « Enregistrement interrompu ».

> Ce parcours n’est prouvé que sous Linux, avec un **son du poste simulé** à la place de celui du système (le son du
> système n’existe pas sous Linux dans le navigateur intégré). La vraie capture sur un poste Windows reste à vérifier.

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

### Ne pas garder le son

Dans l’étape **Transcrire**, la case **Ne pas garder le son après la transcription** est **décochée** par défaut. Cochée, le son
est supprimé du poste une fois le texte enregistré ; il est gardé si la transcription échoue, est annulée ou n’est pas
conservée (accord retiré pendant l’envoi, par exemple). La carte dit alors **Son supprimé après la transcription** (et non
« Audio supprimé (conservation) »), et le **Journal** garde « Son supprimé après la transcription (choix de la personne) ». Les sauvegardes déjà faites ne sont pas modifiées.

### Compte rendu publié

Dans **Réglages** (rubrique **Enregistrements**), sous les deux règles de conservation, une ligne en lecture dit : **Compte
rendu publié :** « conservé, jamais supprimé par Project OS. Ses versions publiées sont figées. » Aucune durée ne se règle pour lui
dans cette version.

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

 La rubrique **Services d’IA** (partie **Paramètres**) garde le réglage détaillé du moteur (bouton **Vérifier le moteur**).
Un service de transcription en ligne, s’il est activé, garde l’aperçu des données envoyées et sa case d’accord à chaque envoi.

### Annuler

Pendant la transcription, **Annuler la transcription** demande confirmation dans la ligne (« Annuler la transcription ? Les passages déjà
reçus, s’il y en a, seront gardés comme transcription partielle. », **Oui, annuler** ou **Continuer**). L’annulation arrête le moteur. Les
passages déjà reçus ne sont pas perdus : ils forment une transcription **partielle**, signalée « Partielle (jusqu’à 12 min) », que vous relisez et
corrigez comme les autres ; l’écran le dit (« Les passages reçus avant l’arrêt sont gardés comme transcription partielle », avec
son numéro et sa durée) et propose de relancer la transcription. Si aucun passage n’a été reçu, rien n’est conservé et l’écran dit
« Transcription annulée : rien n’a été conservé. Vous pouvez recommencer quand vous voulez. ». Une panne du moteur garde de même les passages
reçus. Une nouvelle partielle ne remplace la précédente que si elle va au moins aussi loin ; sinon la précédente reste la dernière et l’écran
le dit. Un compte rendu préparé depuis une partielle le dit ; « Préparer le compte rendu » propose alors
de relancer la transcription. Relancez la transcription pour obtenir le texte complet : elle remplace la partielle, qui reste consultable,
repliée. Une transcription complète déjà enregistrée n’est jamais remplacée par une partielle. Un service en ligne ne peut pas être arrêté une
fois l’envoi parti. Si vous quittez la réunion pendant une transcription, elle continue : au retour, le panneau se rattache et la barre reprend.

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

## Sondages et questionnaires

La rubrique **Sondages** d’un projet (espace « Réunions et communication » du menu du projet) sert à recueillir des avis : satisfaction après une réunion, retour
d’expérience, choix d’une date, vote. Tout se fait sur le poste, sans serveur ni service en ligne.

Un résultat de sondage est une **information** : il n’écrit jamais une décision. Une décision reste à saisir par une personne,
dans le registre des décisions.

### Créer un sondage

**+ Sondage** (en haut à droite de la page) propose quatre modèles de départ (satisfaction après une réunion, retour d’expérience, choix d’une date,
vote) et deux modes :

- **Nominatif** : chaque réponse porte le nom du répondant ;
- **Anonyme** : aucun nom ; les réponses entrent par l’urne ou par la recopie de bulletins, et la synthèse n’apparaît
  qu’après la clôture.

Le sondage est créé en **brouillon**. Vous y réglez le titre, la consigne, un texte d’information sur l’usage des réponses
(montré en tête de la page de réponse) et les questions : note sur une échelle, oui ou non, un choix, plusieurs choix,
commentaire, réponse courte, nombre, date. Pour un choix de date, chaque créneau s’écrit en clair dans une option
(par exemple : lundi 4 mai, 9 h). Une question ne propose jamais une liste de personnes et n’a jamais de réponse préremplie.

**Ouvrir le sondage** fige le questionnaire, le mode et le seuil : un sondage ouvert ne se modifie plus (faites-en une
**copie** pour le changer). 

### Sondage nominatif

Le sondage ouvert, **Saisir une réponse** enregistre la réponse d’une personne sous son nom (réponse reçue à l’oral, sur
papier ou par courriel). Une réponse est **posée en entier** : elle remplace, elle ne complète pas. Si une réponse existe
déjà sous ce nom, l’écran propose trois gestes : **Remplacer la réponse**, **Garder les deux** (deux personnes portent ce
nom) ou **Annuler l’envoi**. Fermer cette fenêtre (Échap, la croix, un clic à côté) annule l’envoi : rien n’est enregistré,
et votre saisie reste à l’écran. La synthèse se lit à tout moment ; un sondage nominatif clos peut être rouvert.

### Sondage anonyme

Les bulletins d’un sondage anonyme restent sur ce poste jusqu’à la clôture. Deux façons de déposer un bulletin :

- **Ouvrir l’urne** : vous choisissez un **code de l’urne**, puis l’urne occupe toute la fenêtre. Chaque personne répond à
  son tour ; après chaque envoi la page se vide et ne montre jamais la réponse précédente. Il n’y a pas de bouton
  « Annuler ». Échap, les raccourcis, la navigation et la fermeture de la fenêtre ne ferment pas l’urne : seul le code la
  ferme. Ce code n’est gardé nulle part ; si vous le perdez, l’urne ne se ferme qu’en arrêtant l’application depuis le
  système (les bulletins déjà déposés sont gardés). Après un code faux, un délai est imposé avant l’essai suivant : 1 seconde,
  puis 2, puis 4, et ainsi de suite jusqu’à 30 secondes ; pendant ce délai aucun code n’est accepté, même le bon.
  Copier, couper, coller, glisser un texte et le menu du clic droit sont bloqués dans l’urne : un texte ne passe pas d’un
  répondant au suivant par le presse-papiers. Un refus qui ne tient pas à la réponse elle-même (sondage clos
  entre-temps, panne) vide la page (la réponse refusée ne reste pas affichée), et une phrase demande de prévenir la
  personne qui tient l’urne : seul un refus qui dit quelle réponse corriger laisse la saisie à l’écran.
  **Réponse abandonnée.** Une personne qui commence à répondre puis s’en va sans envoyer laisse ses réponses **affichées**
  jusqu’à ce que la personne suivante les change ou envoie : l’urne n’a pas de bouton pour vider la page, et ne la vide pas
  seule après un temps. Restez près de l’urne, et demandez à chacun d’envoyer sa réponse avant de partir.
- **Recopier un bulletin** : pour un bulletin reçu sur papier ou à l’oral. Aucun nom n’est demandé ni enregistré.

Tant que le sondage est ouvert, l’écran montre seulement le **nombre de bulletins reçus**. **Clore le sondage** calcule la
synthèse une seule fois, puis **supprime les bulletins**. Un sondage anonyme clos ne se rouvre pas.

**Seuil d’anonymat.** La synthèse n’est montrée qu’à partir d’un nombre de réponses : 5 par défaut, que vous pouvez
augmenter, jamais diminuer. Le seuil vaut pour le sondage et pour chaque question : sous le seuil, l’écran dit seulement
qu’il n’y a pas assez de réponses pour garantir l’anonymat, sans aucun chiffre ni commentaire. Une clôture sous le seuil ne garde
donc aucun résultat : attendez d’avoir assez de bulletins avant de clore.

**Ce que l’anonymat garantit.** Aucun nom, aucune heure et aucun ordre d’arrivée ne sont enregistrés avec une réponse. Les
réponses d’une même personne ne sont pas reliées entre elles : un commentaire ne peut pas être rapproché d’une note. Les
bulletins ne partent ni dans le fichier du projet, ni dans l’historique. Déposer un bulletin, ouvrir ou fermer l’urne n’écrit aucune ligne au Journal.

**Ce que l’anonymat ne garantit pas.** L’écran le dit à la création du sondage et en tête de l’urne :

- l’organisateur présent à l’urne voit qui passe, et voit le compteur monter ;
- l’organisateur peut ajouter des bulletins par la recopie ;
- l’organisateur a pu lire les bulletins papier qu’il recopie ;
- si tout le monde répond la même chose, chacun sait ce que chacun a répondu ;
- un commentaire peut révéler son auteur (un nom, un style, un fait connu) ;
- tant que le sondage est ouvert, une sauvegarde complète de l’espace contient les bulletins, sans nom ni date, et les
  garde après la clôture ; une personne qui lit directement le fichier de la base, ou qui compare deux sauvegardes faites
  entre deux bulletins, peut retrouver une réponse ;
- si le poste est perdu avant la clôture, ses bulletins sont perdus ; restauré depuis une sauvegarde, il perd les
  bulletins déposés après elle.

Autre limite, dite ici seulement :

- un projet **clos** ou **prêté** alors qu’un sondage anonyme y est encore ouvert garde ses bulletins bruts sur ce poste : ni la clôture du sondage ni son retrait ne sont possibles tant que le projet n’est pas de nouveau modifiable
  (projet rouvert, ou écriture d’un projet prêté acceptée par vous), et rien d’autre ne les supprime. Closez vos sondages
  anonymes avant de clore ou de prêter le projet.

**Sauvegarde et export de l’espace.** Tant qu’un sondage anonyme est ouvert, une **sauvegarde complète** de l’espace faite
sur ce poste contient ses bulletins, sans nom ni date : l’écran du sondage ouvert le rappelle. Une sauvegarde faite
à ce moment-là les garde, même après la clôture du sondage ; une sauvegarde faite après la clôture ne les contient plus.
Gardez ces sauvegardes comme vous garderiez l’urne elle-même, ou faites vos sauvegardes après la clôture. L’**export des
données de l’espace** (avec ou sans l’option qui masque les noms) ne contient pas les bulletins.

Retirer un sondage anonyme ouvert supprime les bulletins déjà déposés, sans les compter : l’écran le dit avant le retrait.

### Synthèse et export

La synthèse montre, par question, le nombre de réponses, puis : effectifs et parts pour un choix ou un oui / non (l’option
la plus choisie est **mise en avant**, jamais retenue à votre place) ; moyenne, médiane, minimum, maximum et répartition
pour une note ou un nombre ; liste triée pour une date ; liste des textes pour un commentaire. Chaque barre est doublée de
son nombre et de sa part.

**Exporter** écrit un fichier CSV ou un classeur ODS à l’emplacement que vous choisissez (jamais dans le dossier de
l’espace) :

- **Synthèse** : une ligne par option ou par indicateur ;
- **Commentaires seuls** : une ligne par texte, dans un ordre tiré au hasard à chaque export ;
- **Réponses, une ligne par réponse** : sondage nominatif seulement, pour qui peut modifier le projet.

Un sondage anonyme n’a jamais d’export « une ligne par personne », et son export est refusé avant la clôture et sous le
seuil.

### Réponse par fichier (sondage nominatif)

Pour une personne qui répond **depuis un autre poste** (elle n’a pas besoin de l’application) :

1. Dans le sondage nominatif ouvert, bloc **Réponse par fichier** : **Exporter le questionnaire en fichier**
   (`.possondage`). Le fichier porte le titre, la consigne et les questions ; aucun identifiant du projet ni du sondage.
2. **Copier l’invitation** donne un texte prêt à coller dans votre courriel ou votre message (texte, mail, Teams ou Word).
   L’application n’envoie rien : vous joignez vous-même le fichier.
3. La personne, dans son application : rubrique **Sondages** d’un de ses projets, **Répondre à un questionnaire reçu**. Elle
   ouvre le fichier, saisit son nom et ses réponses, puis **enregistre son fichier de réponse** (`.posreponse`) et vous le
   renvoie. Rien n’est enregistré dans son espace : seul ce fichier est écrit.
4. Vous importez le fichier reçu par **Importer un fichier de réponse**. Le même fichier ne s’importe pas deux fois. Si une
   réponse existe déjà sous ce nom, l’écran propose de la remplacer, de garder les deux ou d’annuler l’envoi ; fermer cette
   fenêtre annule l’import.

Limites :

- la réponse par fichier est **nominative**. Elle n’existe pas pour un sondage anonyme : celui qui reçoit un fichier sait
  qui le lui envoie ;
- le **nom** porté par un fichier de réponse est **libre** : la personne l’écrit elle-même, rien ne le vérifie, et quiconque
  détient le fichier de questionnaire peut répondre sous le nom de son choix. Le nom du fichier lui-même est libre aussi
  (la personne le choisit en l’enregistrant). C’est vous qui savez de qui vous avez reçu le fichier ;
- la personne doit avoir l’application, et au moins un projet pour atteindre la rubrique « Sondages » ; sinon, recopiez sa
  réponse vous-même (**Saisir une réponse**) ;
- un fichier n’est refusé au second import que tant que sa réponse est dans le sondage : si vous retirez ou remplacez cette
  réponse, le même fichier peut être importé de nouveau ;
- un double clic sur un fichier de questionnaire ne l’ouvre pas dans l’application : passez par le bouton.

### Sondage d’une réunion

Dans l’écran d’une réunion, le panneau **Sondages de la réunion** rattache un sondage à cette réunion et porte sa synthèse dans
le compte rendu. Il n’apparaît qu’à qui peut lire les sondages du projet.

1. **Nouveau sondage pour cette réunion** : choisissez un modèle et un mode (nominatif ou anonyme). Le sondage est créé en
   brouillon, rattaché à la réunion. Le questionnaire se règle, s’ouvre et se clôt dans la rubrique **Sondages** du projet
   (bouton **Ouvrir la rubrique « Sondages »**) : rien de cela n’est refait dans le panneau.
2. **Sondage nominatif ouvert** : les participants notés **présents** sont proposés. Pour chacun, le panneau dit « a répondu »
   ou « pas encore », et **Saisir sa réponse** ouvre le questionnaire sous son nom ; **Saisir une réponse sous un autre nom**
   reste possible. 
3. **Sondage anonyme** : le panneau ne montre **aucun nom**, aucune liste de présents et aucun décompte. Rien ne rapproche la
   liste des présents et les bulletins ; l’urne, la recopie d’un bulletin et la clôture se font dans la rubrique **Sondages**,
   
   sur ce poste.
4. **Sondage clos** : **Ajouter la synthèse au compte rendu**. Le bouton n’existe que si le brouillon du compte rendu a été
   généré. Une
   fenêtre montre le **texte exact** qui sera ajouté, avec un avertissement ; rien n’est écrit tant que vous n’avez pas
   confirmé. Le texte entre dans une section **Sondages**, à la fin du brouillon ; vous le corrigez ensuite comme toute autre
   section, avant de publier.
5. **Sondage clos** : **Proposer une action depuis la synthèse** (**Proposer une action ou une exigence depuis la synthèse** si la
   méthode du projet déclare un type d'exigence). La synthèse s'ouvre ; chaque réponse choisie porte un bouton du même nom. Il ouvre
   la fenêtre **Proposer** de la réunion, avec l'extrait déjà rempli : le sondage, la question et la réponse choisie, sans le nom
   des répondants. Rien n'est enregistré tant que vous n'avez pas cliqué **Enregistrer la proposition** ; la proposition attend ensuite
   son examen dans la rubrique « Propositions ». Le bouton n'existe que si vous pouvez proposer depuis cette réunion. Une décision ne peut
   pas être proposée ainsi : un résultat de sondage n'est pas une décision.

Ce que le texte contient :

- le nombre de réponses reçues, puis, par question, les effectifs, les parts, la moyenne et les options les plus choisies ;
- **sondage nominatif** : chaque commentaire tel qu’il a été écrit, **avec le nom de son auteur**. Les notes et les choix
  restent des effectifs, sans nom. Les résultats réels sont montrés quel que soit le nombre de réponses ;
- **commentaire sur plusieurs lignes** : la première ligne suit le tiret (et le nom, pour un sondage nominatif) ; chaque ligne
  suivante reste sur sa ligne, **décalée de quatre espaces**. Une ligne décalée appartient donc toujours au commentaire qui la
  précède, même si elle commence par un tiret ou par un nom. Aucun mot n’est retiré ; les lignes vides du commentaire ne sont
  pas reprises ;
- **très longs blancs** : dans un commentaire, un nom, un titre ou un libellé, une suite de dix espaces, tabulations ou
  caractères invisibles ou plus, sur une même ligne, devient **un seul espace** dans le compte rendu (dans Word, une telle
  suite ferait passer la fin du texte à la ligne, comme la réponse d’une autre personne). Aucun mot n’est retiré ; le texte
  rangé dans le sondage ne change pas ;
- **sondage anonyme** : chaque commentaire tel qu’il a été écrit, **sans nom**, et seulement à partir de 5 réponses (ou du
  seuil du sondage), pour le sondage comme pour chaque question. En dessous, le compte rendu porte une seule phrase et aucun
  chiffre.

Le compte rendu donne le résultat ; il n’écrit **aucune décision** ni aucune proposition. Une décision reste à saisir par une
personne.

Limites :

- un commentaire repris dans l’extrait d’une proposition est lisible par qui lit les propositions de la réunion, même sans lire les
  sondages ; raccourcissez l’extrait dans la fenêtre si besoin ;
- **le compte rendu sort plus loin que la rubrique « Sondages »**. Tant que la section « Sondages » est dans le brouillon, les
  invités de la réunion ne reçoivent pas le brouillon ; ils reçoivent le compte rendu une fois publié, qui sort aussi en Word,
  en page web, par courriel et avec le fichier du projet. Les textes des commentaires en font partie — avec le nom de leur
  auteur pour un sondage nominatif. Relisez l’aperçu avant de confirmer ;
- dès que la section « Sondages » est retirée du brouillon (son texte vidé), les invités reçoivent de nouveau le brouillon ;

- dans Word et dans la page web, une ligne de suite d’un commentaire reste une ligne à part : seul son décalage la distingue
  d’une réponse. Si vous corrigez le texte dans le brouillon, gardez ce décalage ;
- un commentaire anonyme peut révéler son auteur par ce qu’il dit, et une réponse unanime dit ce que chacun a répondu : les
  limites de l’anonymat écrites plus haut valent aussi dans le compte rendu ;
- le texte ajouté est une **photo** : sa première ligne porte la date de l’ajout, et il ne suit pas le sondage. Si un sondage nominatif
  est rouvert puis clos de nouveau, ajoutez sa synthèse une seconde fois et retirez l’ancienne à la main ;
- ajouter deux fois la même synthèse l’écrit deux fois : retirez le doublon dans le brouillon ;
- **Régénérer à partir de la réunion** garde la section « Sondages » telle quelle, corrections comprises ; pour la retirer,
  videz son texte et enregistrez : la section disparaît du brouillon, et le compte rendu publié ensuite ne porte ni son
  titre ni son texte. Un compte rendu déjà publié n’est jamais modifié ;
- si le brouillon a été modifié par quelqu’un d’autre entre l’aperçu et la confirmation, le panneau le relit et refait
  l’ajout une fois ; s’il change encore, un message vous demande de recommencer ;
- un sondage ne se rattache à une réunion qu’à sa création, depuis ce panneau ; la copie d’un sondage n’est rattachée à
  aucune réunion ;
- si la réunion est supprimée, le sondage reste dans la rubrique « Sondages », sans mention de la réunion ;
- le panneau ouvre la rubrique « Sondages », pas directement le sondage choisi ;
- aucun rappel de sondage à clore, aucun export PDF du compte rendu, aucune réponse depuis un autre poste autrement que par fichier : ces
  fonctions ne font pas partie de cette version.
