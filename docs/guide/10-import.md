# 10. Importer un projet déjà commencé

Cas d’usage : UC-06. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `0b22c44`) |
|---|---|
| Import CSV (UTF-8, Windows-1252 ; séparateur détecté) et XLSX à feuille simple | Vérifié sous Linux (e2e `imports.spec.ts`) |
| Import CSV en UTF-16 | UTF-16 avec marque d’ordre (BOM, « Texte Unicode » d’Excel), petit- ou gros-boutiste : lu ; UTF-16 sans marque : lu quand son motif d’octets est net ; motif ambigu : refusé, avec le conseil d’enregistrer en CSV UTF-8. Prouvé par des tests unitaires et d’intégration (`imports-utf16-detection.test.ts`, `imports-utf16.test.ts`), **pas par un parcours e2e**. La limite affichée par l’écran « Formats pris en charge » est corrigée (QA-03, `f8de8b3`) |
| Aperçu sans écriture, erreurs par ligne et colonne | Vérifié sous Linux |
| Mise à jour d’un projet existant, rapprochement, annulation d’un lot | Vérifié sous Linux |
| Import de documents existants d’un dossier | Vérifié sous Linux |
| Décisions importées comme prises, confirmation distincte | Vérifié sous Linux |
| Limites de taille (EC-57, EC-58, relances de R) | CSV lu en temps linéaire ; tableau de plus de 500 colonnes ou de 5 000 000 de cellules, ou texte de plus de 100 000 caractères : import refusé avec un message ; depuis le moment C MC18, CSV de plus de 5 000 lignes refusé avant le plan (un CSV de 5 millions de lignes est refusé en 0,25 s au lieu de figer l’application) ; depuis le moment C MC19, le classeur XLSX est lu de façon bornée (1,1 million de lignes refusé en 0,6 s) ; depuis le moment C MC21 (limite MC19-R-1 levée), un classeur ou un CSV suivi seulement de lignes vides est lu comme complet ; une valeur placée après la coupe fait refuser le fichier avec un message exact, jamais perdue en silence |
| Contacts `.vcf`, planifications `.mpx`, XML de projet (MSPDI) — lot R6 du chantier R | `STATUS.md` : « `.vcf`, `.mpx`, XML de projet, Access `.mdb`/`.accdb` et ODB (Linux Debian 13 seulement) intégrés » ; e2e `imports-formats-extra.spec.ts` pour le MPX seulement, les autres par des tests |

## Importer un tableau de suivi

1. Menu **Import** : « Importer un projet déjà commencé ».
2. Choisissez **Nouveau projet** (nom et méthode) ou un **Projet** existant.
3. **Parcourir…** (fichier CSV ou XLSX ; aussi contacts `.vcf`, planification `.mpx` ou XML de projet, voir le tableau), **Type d’objet à importer** (action, décision…), **Analyser le fichier**.
4. **Correspondances** : l’encodage et le séparateur détectés sont affichés. Chaque colonne a une destination
   proposée, modifiable. Une valeur inconnue de la méthode (par exemple un statut « Suspendue ») doit être associée à
   une valeur existante. Pour un classeur, choisissez la **Feuille du classeur**.

![Correspondances](images/h01-correspondances.webp)

5. **Voir l’aperçu** : « rien n’est encore enregistré ». Chaque ligne est présentée (à créer, à mettre à jour,
   inchangée, en erreur). Une erreur est expliquée par ligne et colonne (par exemple « 31/02/2026 : cette date
   n’existe pas ») ; **rien n’est corrigé en silence**. Pour un projet existant, les lignes sont rapprochées par
   référence puis par titre ; les doublons sont signalés.

![Aperçu](images/h02-apercu.webp)

6. **Importer N ligne(s)** : tout est écrit en une fois. Le compte rendu peut être enregistré (**Exporter le compte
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
projet a un type de document (les méthodes fournies n’en ont pas : voir le [chapitre 8](08-documents-modeles.md)). Les fichiers temporaires (par exemple
`~$…docx`) sont écartés. Les documents importés gardent leur provenance « import ».

![Documents importés, tracés à l’historique](images/h07-documents.webp)

## Réutiliser une correspondance (export mensuel)

À l’étape **Correspondances** d’un projet existant, **Enregistrer sous…** mémorise la destination de chaque colonne par
son **nom** (par projet et type d’élément). Au prochain export, **Appliquer…** reporte ces destinations même si les
colonnes ont changé d’ordre. Une colonne enregistrée absente du fichier ou une colonne nouvelle est **signalée** et
reste non importée : rien n’est deviné. Limites : une ligne du fichier correspond à un élément (pas de somme de
plusieurs lignes) et le rapprochement avec les éléments existants se fait par titre.

## Importer l'export d'un outil de gestion de projet

À l'étape **Correspondances**, le menu **Profil d'outil** pré-remplit les destinations des colonnes d'après l'export de
Jira (Cloud ou Data Center, même export), Microsoft Project (export CSV ou Excel de la liste des tâches ; les fichiers
XML et MPX sont déjà lus), Smartsheet, Asana ou monday.com, ou d'après l'export d'un outil **sur site** : Redmine,
OpenProject, GitLab auto-hébergé ou Azure DevOps Server (Jira Data Center et Microsoft Project Server produisent les
mêmes exports que Jira et Microsoft Project : utilisez ces profils). **Appliquer le profil** remplit aussi la correspondance des
statuts de l'outil (« To Do », « In Progress », « Done »… vers les états de la méthode du projet) lorsqu'un état de la
méthode porte un libellé équivalent ; sinon la valeur reste à choisir à la main.

- **C'est une suggestion** : toute destination se corrige ; une colonne non reconnue est listée et n'est pas importée.
  Seuls le titre, la référence, le statut, la phase et les champs que la méthode possède sont visés.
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
- **Essayé sur fichier fabriqué.** Les noms de colonnes viennent de la mémoire de la documentation des outils, sans
  page lue à la source : ils sont à confirmer sur un export réel lors d'une recette. Les formats de date propres à un
  outil (par exemple « 30/Sep/26 »), s'ils diffèrent de ceux que l'import lit, apparaissent comme lignes en erreur dans
  l'aperçu, jamais comme dates fausses.
- **Rapprochement** : d'abord par le **numéro de ticket de l'outil** (cible « Clé externe » : « Issue key » de Jira,
  « Task ID » d'Asana, « ID » de monday.com, « Unique ID » de Microsoft Project, identifiant de ligne de Smartsheet),
  puis par la référence ProjectOS (colonne « Référence ProjectOS » ajoutée à l'export), puis par le titre. Le numéro est
  gardé dans la provenance de chaque élément **créé** par l'import : à la réimportation, un ticket dont le titre a
  changé est retrouvé et mis à jour, sans doublon. L'aperçu et le compte rendu disent « retrouvé par le numéro de
  ticket de l'outil ». Un numéro n'est comparé qu'aux éléments importés par le même profil.
- **Limites du numéro de ticket.** Un élément créé avant, ou à la main, n'a pas de numéro : il reste rapproché par la
  référence ou le titre (un titre modifié crée alors un doublon, annulable par lot), et l'import ne lui ajoute pas le
  numéro. Deux éléments portant le même numéro ne sont jamais rapprochés par numéro. Un numéro en double dans le fichier
  est signalé, pas fusionné. **Les éléments importés sont partagés avec l'équipe** (avec leur numéro de ticket, leur lot et
  son annulation) ; **le fichier source reste sur le poste importateur** : sur un autre poste, le lot est visible mais
  le fichier d'origine n'y est pas conservé. En équipe, un lot dont les lignes converties dépassent 4 Mo est refusé (rien
  n'est importé) : scindez le fichier. Un lot importé avant cette version n'existe que sur son poste importateur. Un compte qui ne
  lit pas tous les éléments ne retrouve que ceux qu'il lit. « ID » de Microsoft Project (simple numéro de ligne) n'est
  pas pris pour numéro de ticket.
- **Rien n'est renvoyé à l'outil** : l'import est une lecture de fichier, sans réseau.
- Le changement de statut apporté par un import ne s'annule pas par lot (il passe par le workflow de l'élément) ; les
  autres modifications et les créations s'annulent. Un lot retrouvé par numéro de ticket qui change un statut ne
  s'annule donc pas non plus.
