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
