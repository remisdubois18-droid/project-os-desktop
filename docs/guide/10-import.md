# 10. Importer un projet déjà commencé

Cas d’usage : UC-06. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, copie du 2026-12-17) |
|---|---|
| Import CSV (UTF-8, Windows-1252 ; séparateur détecté) et XLSX à feuille simple | Vérifié sous Linux (e2e `imports.spec.ts`) |
| Import CSV en UTF-16 | UTF-16 avec marque d’ordre (BOM, « Texte Unicode » d’Excel), petit- ou gros-boutiste : lu ; UTF-16 sans marque : lu quand son motif d’octets est net ; motif ambigu : refusé, avec le conseil d’enregistrer en CSV UTF-8. Prouvé par des tests unitaires et d’intégration (`imports-utf16-detection.test.ts`, `imports-utf16.test.ts`), **pas par un parcours e2e**. La limite affichée par l’écran « Formats pris en charge » est corrigée (QA-03, `f8de8b3`) |
| Aperçu sans écriture, erreurs par ligne et colonne | Vérifié sous Linux |
| Mise à jour d’un projet existant, rapprochement, annulation d’un lot | Vérifié sous Linux |
| Import de documents existants d’un dossier | Vérifié sous Linux |
| Décisions importées comme prises, confirmation distincte | Vérifié sous Linux |
| Limites de taille (EC-57, EC-58, relances de R) | CSV lu en temps linéaire ; tableau de plus de 500 colonnes ou de 5 000 000 de cellules, ou texte de plus de 100 000 caractères : import refusé avec un message ; depuis le moment C MC18, CSV de plus de 5 000 lignes refusé avant le plan (un CSV de 5 millions de lignes est refusé en 0,25 s au lieu de figer l’application) ; depuis le moment C MC19, le classeur XLSX est lu de façon bornée (1,1 million de lignes refusé en 0,6 s) ; depuis le moment C MC21 (limite MC19-R-1 levée), un classeur ou un CSV suivi seulement de lignes vides est lu comme complet ; une valeur placée après la coupe fait refuser le fichier avec un message exact, jamais perdue en silence |
| Menu Profil d’outil (Jira, Microsoft Project, Smartsheet, Asana, monday.com, Redmine, OpenProject, GitLab, Azure DevOps Server, GLPI) et numéro de ticket — UC-06 | `STATUS.md`, UC-06 (2026-10-26) : e2e `imports-profils.spec.ts` (Jira, Asana, Redmine, numéro de ticket) réussi sous Linux sur **fichiers fabriqués** ; les autres profils par essais unitaires seulement ; colonnes lues dans le code pour Redmine, OpenProject et GitLab, **non lues à la source ([N])** pour les six autres ; recette sur export réel à faire par le propriétaire. GLPI (2026-12-05, D-284) : e2e `imports-glpi.spec.ts` réussi sous Linux, **essayé sur fichier fabriqué** d'après le code de GLPI 9.5, 10 et 11 ; recette sur un vrai export GLPI à faire par le propriétaire (version installée inconnue, D-284) |
| Contacts `.vcf`, planifications `.mpx`, XML de projet (MSPDI) — lot R6 du chantier R | `STATUS.md` : « `.vcf`, `.mpx`, XML de projet, Access `.mdb`/`.accdb` et ODB (Linux Debian 13 seulement) intégrés » ; e2e `imports-formats-extra.spec.ts` pour le MPX seulement, les autres par des tests |

Hiérarchie d'un planning (BAO-2, non encore intégré au produit assemblé à cette révision) : pour un XML de projet, un MPX
ou un `.mpp`, la case **Garder la hiérarchie** (cochée par défaut) range chaque tâche sous la tâche du niveau au-dessus ;
prouvé par des essais d'intégration sur un XML de projet et un MPX écrits pour l'essai (`bao2-import.test.ts`), pas par un
parcours e2e ni sur un `.mpp` réel ; les autres formats s'importent à plat.

## Importer un tableau de suivi

1. Menu **Import** : « Importer un projet déjà commencé ».
2. Choisissez **Nouveau projet** (nom et méthode) ou un **Projet** existant.
3. **Parcourir…** (fichier CSV ou XLSX ; aussi contacts `.vcf`, planification `.mpx` ou XML de projet, voir le tableau), **Type d’élément à importer** (action, décision…), **Analyser le fichier**.
4. **Correspondances** : l’encodage et le séparateur détectés sont affichés. Chaque colonne a une destination
   proposée, modifiable. Une valeur inconnue de la méthode (par exemple un statut « Suspendue ») doit être associée à
   une valeur existante. Pour un classeur, choisissez la **Feuille du classeur**.

![Correspondances](images/h01-correspondances.webp)

5. **Voir l’aperçu** : « rien n’est encore enregistré ». Chaque ligne est présentée (à créer, à mettre à jour,
   inchangée, en erreur). Une erreur est expliquée par ligne et colonne (par exemple « 31/02/2026 : cette date
   n’existe pas ») ; **rien n’est corrigé en silence**. Les dates à barre oblique sont toujours lues
   **jour/mois/année** (« 10/09/2026 » = 10 septembre). Si une colonne en contient que l’on peut aussi lire
   mois/jour (jour et mois de 12 ou moins, différents), l’aperçu affiche un bandeau d’avertissement, non bloquant, et
   marque chaque ligne concernée : vérifiez avant d’appliquer, et corrigez le fichier en AAAA-MM-JJ si l’export est
   américain. Pour un projet existant, les lignes sont rapprochées par
   référence puis par titre ; les doublons sont signalés.

![Aperçu](images/h02-apercu.webp)

6. **Importer N lignes** (« Importer 1 ligne » s’il n’y en a qu’une) : tout est écrit en une fois. Le compte rendu peut être enregistré (**Exporter le compte
   rendu…**). 

![Compte rendu](images/h03-compte-rendu.webp)

Chaque élément importé garde sa **provenance** (fichier, ligne, référence d’origine).

![Provenance d’une action importée](images/h04-provenance.webp)

## Décisions déjà prises

Une décision importée avec un statut « prise » est signalée ; l’import demande une **confirmation distincte**, tracée
à votre nom.

![Confirmation tracée](images/h09-decisions.webp)

## Annuler un lot

Onglet **Imports** du projet : chaque lot est listé avec son auteur. **Annuler ce lot…** (motif obligatoire) défait
les créations et mises à jour du lot.

![Après annulation du lot](images/h06-annulation.webp)

## Importer des documents existants

Onglet **Imports**, **Importer des documents…**, choisissez un dossier. Ce bouton n’apparaît que si la méthode du
projet a un type de document (les méthodes fournies en ont un depuis leurs versions 1.6.0, 1.3.0 et 1.1.0 ; un projet plus ancien doit d’abord migrer sa méthode : voir le [chapitre 8](08-documents-modeles.md)). Les fichiers temporaires (par exemple
`~$…docx`) sont écartés. Les documents importés gardent leur provenance « import ».

![Documents importés, tracés à l’historique](images/h07-documents.webp)

### Plusieurs versions d’un même document dans le dossier

Quand le dossier contient par exemple `PV recette v1.docx`, `PV recette v2.docx` et `PV recette final.docx`, l’écran les
propose, sous **Versions d’un même document**, comme les trois versions d’un seul document « PV recette ». Sont reconnues en
fin de nom, après un espace, un tiret, un point ou un souligné, les marques `v1`, `V2`, `ver 2`, `version 3`, `v1.2` (entre
parenthèses ou crochets ou non) et `final`, `finale`, `définitif`, `définitive`, `VF`.
Seuls des fichiers de **même nom** (à la marque près, sans tenir compte des majuscules ni des accents) et de **même
extension** sont proposés ensemble : un `.doc` et un `.docx`, ou un `.docx` et un `.pdf`, restent des documents séparés.

- **Ordre** : d’après la marque du nom (fichier sans marque d’abord, puis les numéros, puis la version finale), puis la date
  du fichier. Un fichier plus ancien qu’une version qui le précède est signalé (« … est plus ancien que … : vérifiez l’ordre
  des versions »), comme un fichier sans numéro ou deux fichiers de même marque.
- **Corriger** : **Monter** et **Descendre** changent l’ordre ; **Séparer** fait d’un fichier un document à part (titré
  d’après son nom) ; **Rétablir les groupes proposés** revient à la proposition. Rien n’est regroupé sans être montré.
- **Import** : le premier fichier **coché** du groupe crée le document (un fichier décoché est simplement sauté : le suivant
  devient la version 1), les suivants lui sont ajoutés comme versions 2, 3…, chacune avec la note « Importé du dossier … :
  fichier … ». Si un fichier du groupe est en erreur, les versions suivantes de ce groupe ne sont pas importées (« la version
  précédente de ce document n’a pas pu être importée »). Si un document du
  titre du groupe est apparu depuis la lecture du dossier, le groupe n’est pas importé. Un `.doc` converti garde son
  fichier d’origine pour chaque version (voir le [chapitre 8](08-documents-modeles.md)).
- Un groupe dont le titre est déjà celui d’un document du projet est montré, mais ses fichiers ne sont pas cochés : l’import
  n’ajoute jamais de version à un document qui existait avant lui. Si vous les cochez quand même, un **nouveau** document de
  ce titre est créé avec ces versions ; le document existant ne change pas.
- **Annuler le lot** : un lot d’import de documents s’annule depuis la liste des imports ; chaque document créé est retiré
  (il passe dans la rubrique **Éléments supprimés**, d’où il se restaure avec ses versions). L’annulation est refusée si un document a été modifié ou a reçu une
  nouvelle version depuis l’import, ou pour un lot ancien dont les documents ne portent pas la provenance du lot.

Limite : essayé sur des fichiers fabriqués et des `.doc` écrits par LibreOffice, pas sur un poste Windows ni sur des
fichiers Word réels.

## Réutiliser une correspondance (export mensuel)

À l’étape **Correspondances** d’un projet existant, **Enregistrer sous…** mémorise la destination de chaque colonne par
son **nom** (par projet et type d’élément). Au prochain export, **Appliquer…** reporte ces destinations même si les
colonnes ont changé d’ordre. Une colonne enregistrée absente du fichier ou une colonne nouvelle est **signalée** et
reste non importée : rien n’est deviné. Limites : une ligne du fichier correspond à un élément (pas de somme de
plusieurs lignes) et le rapprochement avec les éléments existants se fait par titre.

## Planning : tâches de même nom (D-379)

Dans un planning (XML de Microsoft Project, `.mpx`, `.mpp`), deux tâches peuvent porter le même nom (« Essais »,
« Recette » dans deux phases). Leur **identificateur unique** les distingue : les deux sont créées, avec l’avertissement
« Même titre que la ligne N, avec un autre identifiant ». Au réimport du **même fichier** (même nom de fichier), chaque
tâche est retrouvée par cet identifiant : rien n’est créé en double, et une tâche renommée est mise à jour. Un autre
planning qui réutilise les mêmes numéros n’est jamais rapproché par eux (seulement par le titre) ; s’il porte le même
nom de fichier, l’application le reconnaît quand la plupart des tâches retrouvées par identifiant ont un autre titre,
le dit dans l’aperçu (« autre planning probable ») et ne rapproche alors que par le titre. En tête de l’aperçu,
une ligne dit combien de lignes seront **ignorées**, avec **Voir les lignes ignorées**.

## Planning : liens entre les tâches (D-424)

Pour la table **Tâches** d'un planning (XML de Microsoft Project, `.mpx`, `.mpp`), la case **Recréer les liens entre
les tâches** est cochée par défaut à l'étape **Correspondances**. Les prédécesseurs du fichier deviennent des liens
« dépend de » du projet, **dans la même opération que les tâches** : fin → début, début → début, fin → fin, début → fin,
avec leur décalage en jours de travail. Un décalage en heures est compté avec la durée du jour du fichier (XML de
projet : réglage « minutes par jour » ; MPX : heures par jour des réglages du projet ; à défaut, et pour un `.mpp`,
8 h par jour, 5 jours par semaine). Le Gantt calcule alors marges, chemin
critique et recalcul comme pour des liens posés à la main.

- L'aperçu le dit avant toute écriture : « 3 liens seront créés, 1 ignoré (…) », avec **Voir le détail des liens
  ignorés ou ajustés**. Le compte rendu de l'import redit le même bilan (« 3 liens créés… »), ainsi que l'historique.
- **Ignorés et comptés** : lien vers une tâche absente du fichier, ou vers une ligne qui n'est pas importée (ignorée
  ou en erreur) ; type de lien inconnu ; tâche liée à elle-même ou lien en double ; **dépendance circulaire** (refusée
  par le planning, le premier lien posé est gardé) ; lien déjà présent dans le projet avec un autre type ou un autre
  décalage (laissé tel quel, jamais changé sans vous).
- **Créés, mais ajustés** (comptés à part) : un décalage d'une fraction de jour est arrondi au jour entier le plus
  proche (4 h → 1 j) ; un décalage en pourcentage, en temps écoulé ou hors de −365 à 365 jours n'est pas repris (lien
  créé sans décalage).
- **Réimportation du même fichier** : un lien déjà présent avec le même type et le même décalage n'est pas recréé
  (« déjà présent ») : aucun doublon. Le réimport ajoute des liens, il n'en retire jamais : un lien retiré du fichier
  **reste** dans le projet (retirez-le à la main) ; un lien retiré à la main dans le projet mais toujours présent dans
  le fichier est **recréé** au réimport suivant (décochez la case pour l'éviter). Un réimport où aucune tâche ne
  change mais où des liens manquent crée **seulement ces liens** (bouton **Créer N liens**, D-461) ; s'il n'y a ni
  tâche ni lien à écrire, l'aperçu le dit (« Rien à importer ») et le bouton reste grisé.
- **Annuler le lot** retire aussi les liens créés par cet import.
- MPX : les prédécesseurs sont lus de la colonne **Prédécesseurs** (« 2 », « 3FS+2d », « 4DD+1j ») et désignent les
  tâches par leur **N°** ; un fichier sans colonne N° ne peut donc relier aucune tâche (tous ses liens sont comptés
  comme visant une tâche absente). Un fichier sans colonne Prédécesseurs donne le bilan « 0 lien » avec la phrase
  « Le fichier ne contient pas de colonne de prédécesseurs ».
- Décochée, la case n'importe aucun lien, comme avant ; la colonne de texte **Prédécesseurs** reste associable à un
  champ texte dans les deux cas.

Limite : essayé sur les plannings de référence du dépôt et sur des fichiers fabriqués, pas sur un planning réel ouvert
dans Microsoft Project ; un `.mpp` passe par le même calcul, éprouvé sur un résultat synthétique du lecteur seulement.

## Importer un planning Microsoft Project `.mpp` (lecteur facultatif)

Chantier IMP-MPP (2026-11-18), **non encore intégré au produit assemblé** à cette révision. Le fichier `.mpp` est lu
par l'assistant d'import comme un XML de projet ou un `.mpx` : tables **Tâches** et **Ressources**, mêmes
correspondances, aperçu sans écriture, empreinte et annulation du lot. La table des tâches donne, en plus des colonnes
du XML de projet, **Types des liens** (FS, SS, FF, SF) et **Décalages des liens** (« +1 j », « -4 h », tels que le
fichier les donne), dans l'ordre de la colonne **Prédécesseurs** : associez-les à des champs texte pour les garder.
Les liens eux-mêmes sont recréés par la case **Recréer les liens entre les tâches** (voir plus haut).

- Le lecteur est **facultatif** : MPXJ 16.11.0 (licence LGPL-2.1, non modifié) dans un processus Java séparé. Il se
  prépare une fois sur le poste par `npm run prepare:mpp`, avec un JDK 21 installé séparément. Absent, l'import d'un
  `.mpp` est refusé avec la conduite à tenir : enregistrer le planning en XML de projet (ou en MPX) depuis l'outil de
  planification ; les autres formats ne sont pas gênés.
- Aucun envoi réseau pendant la lecture. Un fichier **protégé par mot de passe** est refusé (jamais contourné) ; une
  **version inconnue** du format est refusée avec la même conduite.
- Lus : Project 98 à 2019 et suivants (formats MPP8, MPP9, MPP12, MPP14), vérifiés sous Linux sur les fichiers d'essai
  du projet MPXJ ; ni Microsoft Project ni Windows qualifiés. Non importés : calendriers, coûts, champs personnalisés,
  sous-projets. Durées en heures selon les heures par jour du projet ; aucun calendrier appliqué aux dates.
- L'application installée ne contient pas ce lecteur (empaquetage et diffusion du composant LGPL : décision
  ouverte, `docs/formats/MPP.md`) : l'import d'un `.mpp` y répond que le lecteur n'est pas fourni avec cette
  installation, et qu'il faut enregistrer le planning en XML depuis Microsoft Project.
- **Hiérarchie** (BAO-2) : pour la table **Tâches** d'un `.mpp`, d'un XML de projet ou d'un MPX, la case **Garder la
  hiérarchie** est cochée par défaut. Chaque tâche est rangée sous la tâche du niveau au-dessus (colonne « Niveau
  hiérarchique ») ; l'aperçu l'indique (« sous la ligne N ») avant toute écriture. Une tâche dont la tâche parente est
  ignorée ou en erreur (y compris refusée au contrôle de l'aperçu) est rangée sous l'ancêtre importé le plus proche ; un saut de niveau ou un planning de plus de
  10 niveaux est rattaché au dernier niveau permis ; chaque cas porte un avertissement. Une tâche rapprochée d'un élément
  existant devient le parent des tâches créées sous elle, mais **garde son propre parent**. Décochée, l'import reste à
  plat, comme avant. « Annuler le lot » retire aussi les sous-éléments créés. 

## Importer l'export d'un outil de gestion de projet

À l'étape **Correspondances**, le menu **Profil d’outil** pré-remplit les destinations des colonnes d'après l'export de
Jira (Cloud ou Data Center, même export), Microsoft Project (export CSV ou Excel de la liste des tâches ; les fichiers
XML et MPX sont déjà lus), Smartsheet, Asana ou monday.com, ou d'après l'export d'un outil **sur site** : Redmine,
OpenProject, GitLab auto-hébergé, Azure DevOps Server ou GLPI (export CSV de la liste des tickets) (Jira Data Center et Microsoft Project Server produisent les
mêmes exports que Jira et Microsoft Project : utilisez ces profils). **Appliquer le profil** remplit aussi la correspondance des
statuts de l'outil (« To Do », « In Progress », « Done »… vers les états de la méthode du projet) lorsqu'un état de la
méthode porte un libellé équivalent ; sinon la valeur reste à choisir à la main.

- **C'est une suggestion** : toute destination se corrige ; une colonne non reconnue est listée et n'est pas importée.
  Seuls le titre, la référence, le statut, l’étape et les champs que la méthode possède sont visés.
- **Langue de l'export.** Redmine et OpenProject écrivent les en-têtes dans la langue de l'interface de l'utilisateur
  qui exporte : les profils reconnaissent le français et l'anglais ; une autre langue donne des colonnes non reconnues,
  à choisir à la main (jamais une valeur fausse). Redmine écrit « ; » en français et « , » en anglais : l'assistant
  détecte le séparateur. GitLab écrit toujours ses en-têtes en anglais. Un statut renommé par l'administrateur de
  l'outil n'est pas reconnu : il reste une valeur à faire correspondre à la main.
- **Ce qui a été lu à la source.** Les en-têtes de Redmine, d'OpenProject et de GitLab ont été lus dans le code libre de
  l'outil (le 2026-10-26, détail en tête de `src/core/imports/profiles.ts`). Ceux d'Azure DevOps Server (code fermé)
  restent **[N] : non établis**, tout comme les statuts par défaut d'OpenProject et d'Azure DevOps, et les états
  « Résolu » et « Commentaire » de Redmine (laissés à la main). Pour GitLab, le rapprochement se fait sur l'adresse du
  ticket (colonne « URL »), unique sur l'instance : deux projets GitLab peuvent donc être importés dans un même projet
  ProjectOS sans confusion. Si l'export n'a plus de colonne « URL », ou si un projet GitLab est renommé ou déplacé
  (son adresse change), les tickets déjà importés ne sont plus retrouvés par la clé et le rapprochement se fait par titre.
  Pour GLPI, le format a été lu dans le code de GLPI 9.5, 10 et 11 (le 2026-12-05) : en-têtes en français ou en anglais,
  séparateur de la préférence de l'utilisateur (« ; » par défaut), numéro « ID » en clé externe, statuts « Nouveau »,
  « En cours (Attribué) », « En cours (Planifié) », « En attente », « Résolu » et « Clos » rattachés (« Validation » de
  GLPI 11 reste à choisir). Le numéro est gardé tel que GLPI l'écrit (« 1 234 » avec le format de nombre par défaut) :
  gardez le même format de nombre d'un export à l'autre. **Essayé sur fichier fabriqué ; recette sur un vrai export
  GLPI à faire par le propriétaire (version installée inconnue, D-284).**
- **Données personnelles (GLPI).** Par prudence, le profil GLPI ne reprend aucune colonne de personne, de compte ou de
  groupe (demandeur, observateur, technicien, groupes, rédacteur…) ni de texte libre (description, suivis, solution) :
  elles apparaissent sous « Colonnes non reconnues » et ne sont importées que si vous leur choisissez une destination.
- **Essayé sur fichier fabriqué.** Les noms de colonnes viennent de la mémoire de la documentation des outils, sans
  page lue à la source : ils sont à confirmer sur un export réel lors d'une recette. Les formats de date propres à un
  outil (par exemple « 30/Sep/26 »), s'ils diffèrent de ceux que l'import lit, apparaissent comme lignes en erreur dans
  l'aperçu, jamais comme dates fausses.
- **Rapprochement** : d'abord par le **numéro de ticket de l'outil** (cible « Clé externe » : « Issue key » de Jira,
  « Task ID » d'Asana, « ID » de monday.com, « Unique ID » de Microsoft Project, identifiant de ligne de Smartsheet),
  puis par la référence ProjectOS (colonne « Référence ProjectOS » ajoutée à l'export), puis par le titre. Le numéro est
  gardé dans la provenance de chaque élément **créé** par l'import : à la réimportation, un ticket dont le titre a
  changé est retrouvé et mis à jour, sans doublon. L'aperçu et le compte rendu disent « retrouvé par le numéro de
  ticket de l'outil ». Un numéro n'est comparé qu'aux éléments importés par le même profil. Un élément rapproché par son
  titre ou sa référence garde aussi le numéro du ticket : au lot suivant du même outil, il est retrouvé par ce numéro, même
  si le ticket a été renommé. Annuler le lot oublie ce numéro. La fiche d'un élément créé par l'import dit « Repris de
  <outil> le <date> », avec son numéro.
- **Limites du numéro de ticket.** Un élément créé avant, ou à la main, n'a pas de numéro : il reste rapproché par la
  référence ou le titre (un titre modifié crée alors un doublon, annulable par lot), et l'import ne lui ajoute pas le
  numéro. Deux éléments portant le même numéro ne sont jamais rapprochés par numéro. Un numéro en double dans le fichier
  est signalé, pas fusionné. « ID » de Microsoft
  Project (simple numéro de ligne) n'est pas pris pour numéro de ticket.
- Une ligne dont le numéro de ticket dépasse 500 caractères, ou dont le libellé d'origine dépasse 2 000, est refusée dès l'aperçu.
- **Rien n'est renvoyé à l'outil** : l'import est une lecture de fichier, sans réseau.
- Le changement de statut apporté par un import ne s'annule pas par lot (il passe par un passage d’étape, depuis la fiche de l'élément) ; les
  autres modifications et les créations s'annulent. Un lot retrouvé par numéro de ticket qui change un statut ne
  s'annule donc pas non plus.
