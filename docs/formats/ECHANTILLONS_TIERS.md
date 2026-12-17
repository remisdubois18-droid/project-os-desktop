# Revue de licence des fichiers d'essai tiers (décision du propriétaire R-44, demande L-13 (1))

Rédigée par le chantier L le 2026-10-01, pour relecture par un relecteur indépendant au moment C qui les intègre.
**Rectifiée le 2026-10-01 (revue MC20-L, constats MC20-L-1, L-2, L-7)** : propriétés réelles des fichiers, société,
chemins de gabarits Visio, décompte. **État : fichiers acceptés tels quels par le propriétaire (décision R-45, option (a), 2026-10-01 vers 18:50Z,
`git show 36ebb85d1:docs/coordination/reponses/REP-20261001-1850-R-45.md`)** : licence MPL 2.0 tirée de la déclaration du projet ;
modèles et gabarits Microsoft et propriétés (nom du contributeur, société, date) gardés, fichiers intacts ; conditions de
R-44 toujours en vigueur (essais seulement, mention de licence et de provenance à côté, revue exacte).
Complétée au tour suivant (revue MC21-L, constat MC21-L-1) : traces exactes de Microsoft dans les trois fichiers.
Conditions de R-44 : provenance exacte, licence vérifiée fichier par fichier, aucun fichier sans licence claire,
fichiers intacts avec leur mention, essais seulement (jamais l'installateur), aucune donnée réelle (les propriétés
réelles des trois fichiers ont été acceptées par R-45).

## Projets examinés

| Format | Projet libre | Fichiers d'essai | Lecteur disponible ici | Décision |
|---|---|---|---|---|
| `.vsd` (Visio binaire) | libvisio (`https://github.com/LibreOffice/libvisio`, révision `49fb9d3a9d21d4374cad782925e48c577a41f5be`) | 18 `.vsd` dans « src/test/data/ » (dépôt amont) | oui : LibreOffice Draw (convertisseur facultatif, qui emploie libvisio), puis le lecteur `.odg` de Project OS | **3 fichiers repris** (ci-dessous) |
| `.pub` (Publisher) | libmspub (`https://github.com/LibreOffice/libmspub`, révision `7ebeea33cb55608b9f7bdaad314079eee99734ba`) | **aucun** fichier `.pub` dans le dépôt (vérifié : `find -iname '*.pub'` vide) ; d'autres projets libres en publient peut-être (Apache POI, licence Apache 2.0) : non vérifié | LibreOffice Draw | **aucun fichier** : limite « lecture non prouvée faute d'échantillon » gardée |
| `.one` (OneNote) | — | non recherché | **aucun adopté par Project OS** : LibreOffice ne lit pas ce format ; des lecteurs libres existent hors JavaScript (libone, Apache Tika) | **aucun fichier** : un échantillon ne prouverait rien sans lecteur ; limite gardée |
| `.mpp` (Project binaire) | — | non recherché | **aucun adopté par Project OS** : LibreOffice ne lit pas ce format ; la lecture de R couvre le MPX et le XML de projet seulement ; des lecteurs libres existent hors JavaScript (MPXJ, Java, LGPL) | **aucun fichier** : limite gardée |

## Fichiers repris : examen fichier par fichier

Les trois fichiers sont des fichiers d'essai **construits pour les tests de libvisio** (champs de texte avec unités,
Visio 5, 2000 et 2003), ajoutés et modifiés uniquement par un contributeur du projet (Bartosz Kosiorek, commits de
correction tdf#126292). Contenu lu par LibreOffice : textes d'essai (« Example testing text », « Text with [cm] units
1.0 cm », « Number1 with unit [cm] 1 cm »…).

**Propriétés du document, lues dans les fichiers eux-mêmes** (flux OLE `SummaryInformation` et
`DocumentSummaryInformation`, décodés par le lecteur de fichiers composés de Project OS ; rectifié : la première
version de cette revue les disait « vides », ayant regardé le `meta.xml` produit par LibreOffice, qui ne les reporte
pas) :

| Fichier | Propriétés | Autres traces |
|---|---|---|
| `Visio5TextFieldsWithUnits.vsd` | auteur « kosiorek » | gabarit `C:\Program Files (x86)\Visio\Solutions\Forms and Charts\Forms Shapes.VSS` (flux `VisioDocument`, compressé) : gabarit livré avec Microsoft Visio |
| `Visio6TextFieldsWithUnits.vsd` | auteur « kosiorek » | gabarit `C:\Visio6\Solutions\Forms and Charts\Forms Shapes.VSS` (flux `VisioDocument`, compressé) : gabarit livré avec Microsoft Visio |
| `Visio11TextFieldsWithUnits.vsd` | auteur et dernier auteur « Bartosz Kosiorek » ; société « TomTom » ; application « Microsoft Visio », version 14.0 (Visio 2010) ; dernier enregistrement 2019-07-11T05:13:43Z ; propriété personnalisée `_TemplateID` « TC010497201033 » (identifiant d'un modèle Microsoft Office, langue 1033) | gabarits `C:\Program Files (x86)\Microsoft Office\Office14\visio content\1033\BASFLO_M.VSS` et `…\1033\XFUNC_M.VSS` (flux `VisioDocument`, compressé) : gabarits livrés avec Microsoft Visio 2010 |

Méthode de lecture (rectifiée, MC21-L-1) : propriétés des flux OLE `SummaryInformation` et `DocumentSummaryInformation`
(deux jeux, dont les propriétés personnalisées) ; chemins lus après décompression (LZ77, tampon de 4 096 octets, comme
libvisio) du flux `VisioDocument`, où ils ne paraissent sinon qu'en fragments ; outil de lecture employé hors du dépôt
(`olefile`, bibliothèque Python sous licence BSD, installée dans le bloc-notes de la session, jamais une dépendance de
Project OS), recoupé par le lecteur `core/documents/cfb.ts` pour les propriétés. Chaque trace ci-dessus a été relue
dans les fichiers eux-mêmes ; aucune n'est « à confirmer ».

Conséquences, soumises au propriétaire et tranchées par R-45 (option (a) : fichiers acceptés tels quels) : (1) **condition 4 de R-44** : ces propriétés sont des données
réelles et personnelles (nom d'un contributeur, nom d'une société), publiques dans le dépôt de libvisio ; les fichiers
devant rester intacts, elles ne peuvent pas être retirées ; (2) **condition 1** : la société « TomTom » laisse ouverte la
question de qui détenait les droits sur le fichier `Visio11…` quand il a été fait ; **les trois fichiers** ont été faits avec des modèles ou des gabarits livrés avec Microsoft Visio (`Forms Shapes.VSS` pour
`Visio5…` et `Visio6…` ; `BASFLO_M.VSS`, `XFUNC_M.VSS` et le modèle `TC010497201033` pour `Visio11…`) : des formes
maîtres de Microsoft peuvent y être incorporées ; la déclaration de licence du contributeur auprès
de The Document Foundation n'a pas été vérifiée d'ici. Faits établis par la revue MC20-L-1 : les sources de
« src/test/ » (dépôt amont) portent l'en-tête MPL, pas les données ; le passage du projet à la seule MPL 2.0 (2014, accord de tous les
contributeurs) est antérieur aux fichiers (2019, 2024).

| Fichier | Provenance (dépôt, révision, chemin) | Licence du fichier | Constat |
|---|---|---|---|
| `Visio5TextFieldsWithUnits.vsd` | libvisio, `49fb9d3a…`, « src/test/data/Visio5TextFieldsWithUnits.vsd » (dépôt amont) (ajouté `2ae59769…`) | MPL 2.0 | voir « Fondement » |
| `Visio6TextFieldsWithUnits.vsd` | libvisio, `49fb9d3a…`, « src/test/data/Visio6TextFieldsWithUnits.vsd » (dépôt amont) (ajouté `9bf6a307…`, modifié `8f7348ff…`) | MPL 2.0 | voir « Fondement » |
| `Visio11TextFieldsWithUnits.vsd` | libvisio, `49fb9d3a…`, « src/test/data/Visio11TextFieldsWithUnits.vsd » (dépôt amont) (ajouté `9bf6a307…`, modifié `2ae59769…`) | MPL 2.0 | voir « Fondement » |

**Fondement (identique pour les trois), retenu par le propriétaire (R-45, option (a) : « licence MPL 2.0 tirée de la déclaration du projet »)** : un fichier binaire `.vsd` ne peut pas porter l'en-tête de la MPL.
La MPL 2.0 (Exhibit A) admet que la mention soit placée « dans un emplacement (tel qu'un fichier LICENSE dans un
répertoire pertinent) où un destinataire la chercherait » : le dépôt place le texte de la licence à sa racine
(`COPYING.MPL`) et son `README` déclare « The library is available under MPL 2.0 license » ; les fichiers sont versionnés
dans ce dépôt par un contributeur du projet et listés dans la distribution des essais (« src/test/Makefile.am » (dépôt amont),
`EXTRA_DIST`). Aucun fichier du répertoire ne porte d'autre licence ni de réserve. Classement : **licence claire au
niveau du projet, appliquée à chaque fichier faute de mention propre** — c'est le seul point d'appréciation de cette
revue, tranché par le propriétaire (R-45, option (a)).

Fichiers **non repris**, et pourquoi : les `.vsd` nommés d'après un rapport d'anomalie (`fdo86729-*`, `tdf76829-*`,
`tdf154379-*`) peuvent venir de pièces jointes déposées par des tiers dans le suivi des anomalies : leur auteur premier
n'est pas établi ; les autres ne sont pas nécessaires (trois versions de Visio suffisent pour la preuve).

## Conditions d'usage, vérifiées

- **Intacts** : copie octet pour octet ; empreintes SHA-256 dans `tests/fixtures/formats/tiers/libvisio/PROVENANCE.md`,
  contrôlées par `tests/unit/formats-tiers.test.ts`.
- **Mention à côté** : `COPYING.MPL` (texte intact du dépôt) et `PROVENANCE.md` dans le même répertoire.
- **Essais seulement** : rangés sous `tests/` ; `electron-builder.yml` ne reprend que `dist/**` et `package.json` ;
  vérifié sur le paquet construit (compte rendu de la fiche L, 2026-10-01).
- **MPL 2.0 et redistribution** : la MPL permet de redistribuer les fichiers sous leur forme d'origine, avec le texte de
  la licence et l'accès à leur forme source (ici les fichiers eux-mêmes, au dépôt cité). Aucun fichier n'est modifié ni
  intégré au produit : aucune obligation sur le code de Project OS.

## Complément de recherche du 12 octobre 2026

Les recherches effectuées lors des corrections de l’audit sont décrites dans
`CORRECTIONS_AUDIT_2026-10-12.md` (archivé : `git show 36ebb85d1:docs/formats/CORRECTIONS_AUDIT_2026-10-12.md`).
MPXJ et onenote.rs ont été consultés à une révision précise ; Apache POI possède des échantillons PUB.
Aucun de ces nouveaux échantillons tiers n’a été ajouté au corpus du produit. Le fichier PUB examiné possède
un chemin personnel et n’a donc pas été retenu comme fichier fictif. Ces constats complètent les recherches
historiques ci-dessus ; ils ne constituent ni adoption d’un lecteur ni validation du format.

## Réalisation Publisher du 12 octobre 2026

Après la recherche initiale, COORD a autorisé un corpus dérivé expurgé avec réouverture prouvée.
Deux témoins à contenu de démonstration d’Apache POI (`Sample.pub`, `Simple.pub`, révision
`f3688f45b0de8934fb32736ba14efc5bbca4a580`) ont été retenus sous **Apache-2.0**.
Les métadonnées d’auteur et les chemins personnels ont été remplacés par des valeurs fictives de
même longueur ; aucun secteur ni offset n’est déplacé. Les fichiers originaux ne sont pas repris.

Les dérivés sont sous `tests/fixtures/formats/tiers/apache-poi/`, accompagnés des textes `LICENSE`
et `NOTICE`, des empreintes originales/dérivées, du journal exact des offsets modifiés et de la
[provenance](../../tests/fixtures/formats/tiers/apache-poi/PROVENANCE.md).
LibreOfficeDev 26.8 a réellement converti les deux originaux puis les deux dérivés sous Linux : les
paragraphes lus par Project OS sont identiques avant/après. Le pipeline d’import conserve le PUB,
indexe le texte et affiche l’aperçu via ODG ; les essais réels sont séparés des tests avec sorties enregistrées.
Cela lève l’absence de corpus PUB signalée plus haut ; aucune bibliothèque POI n’est ajoutée au produit.
La réouverture dans Publisher Windows et la fidélité visuelle restent non vérifiées.
