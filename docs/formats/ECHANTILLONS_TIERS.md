# Revue de licence des fichiers d'essai tiers (décision du propriétaire R-44, demande L-13 (1))

Rédigée par le chantier L le 2026-10-01, pour relecture par un relecteur indépendant au moment C qui les intègre.
**Rectifiée le 2026-10-01 (revue MC20-L, constats MC20-L-1, L-2, L-7)** : propriétés réelles des fichiers, société,
chemins de gabarits Visio, décompte. **État : en attente de la décision du propriétaire (question R-45)** ; le commit
qui reprend les fichiers (`2220019`) reste sur la branche de L, non intégré ; un retrait se fera par un nouveau commit. Conditions de R-44 : provenance exacte, licence vérifiée fichier par fichier, aucun fichier
sans licence claire, fichiers intacts avec leur mention, essais seulement (jamais l'installateur), aucune donnée réelle.

## Projets examinés

| Format | Projet libre | Fichiers d'essai | Lecteur disponible ici | Décision |
|---|---|---|---|---|
| `.vsd` (Visio binaire) | libvisio (`https://github.com/LibreOffice/libvisio`, révision `49fb9d3a9d21d4374cad782925e48c577a41f5be`) | 18 `.vsd` dans `src/test/data/` | oui : LibreOffice Draw (convertisseur facultatif, qui emploie libvisio), puis le lecteur `.odg` de Project OS | **3 fichiers repris** (ci-dessous) |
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
| `Visio5TextFieldsWithUnits.vsd` | auteur « kosiorek » | fragments d'un chemin d'installation de Visio dans le flux `VisioDocument` (`C:\Progr…(x86)\V…isio\Sol…utions\…`) : fichier fait à partir d'un gabarit livré avec Microsoft Visio [à confirmer] |
| `Visio6TextFieldsWithUnits.vsd` | auteur « kosiorek » | fragments d'un chemin de Visio (`C:\V…isio6\So…lutions\`) : gabarit livré avec Microsoft Visio [à confirmer] |
| `Visio11TextFieldsWithUnits.vsd` | auteur et dernier auteur « Bartosz Kosiorek » ; société « TomTom » ; application « Microsoft Visio » ; dernier enregistrement 2019-07-11T05:13:43Z | — |

Conséquences, à trancher par le propriétaire (R-45) : (1) **condition 4 de R-44** : ces propriétés sont des données
réelles et personnelles (nom d'un contributeur, nom d'une société), publiques dans le dépôt de libvisio ; les fichiers
devant rester intacts, elles ne peuvent pas être retirées ; (2) **condition 1** : la société « TomTom » laisse ouverte la
question de qui détenait les droits sur le fichier `Visio11…` quand il a été fait ; des formes maîtres d'un gabarit de
Microsoft Visio peuvent être incorporées dans `Visio5…` et `Visio6…` ; la déclaration de licence du contributeur auprès
de The Document Foundation n'a pas été vérifiée d'ici. Faits établis par la revue MC20-L-1 : les sources de
`src/test/` portent l'en-tête MPL, pas les données ; le passage du projet à la seule MPL 2.0 (2014, accord de tous les
contributeurs) est antérieur aux fichiers (2019, 2024).

| Fichier | Provenance (dépôt, révision, chemin) | Licence du fichier | Constat |
|---|---|---|---|
| `Visio5TextFieldsWithUnits.vsd` | libvisio, `49fb9d3a…`, `src/test/data/Visio5TextFieldsWithUnits.vsd` (ajouté `2ae59769…`) | MPL 2.0 | voir « Fondement » |
| `Visio6TextFieldsWithUnits.vsd` | libvisio, `49fb9d3a…`, `src/test/data/Visio6TextFieldsWithUnits.vsd` (ajouté `9bf6a307…`, modifié `8f7348ff…`) | MPL 2.0 | voir « Fondement » |
| `Visio11TextFieldsWithUnits.vsd` | libvisio, `49fb9d3a…`, `src/test/data/Visio11TextFieldsWithUnits.vsd` (ajouté `9bf6a307…`, modifié `2ae59769…`) | MPL 2.0 | voir « Fondement » |

**Fondement proposé par L (identique pour les trois ; non retenu par la revue MC20-L-1 sans décision du propriétaire)** : un fichier binaire `.vsd` ne peut pas porter l'en-tête de la MPL.
La MPL 2.0 (Exhibit A) admet que la mention soit placée « dans un emplacement (tel qu'un fichier LICENSE dans un
répertoire pertinent) où un destinataire la chercherait » : le dépôt place le texte de la licence à sa racine
(`COPYING.MPL`) et son `README` déclare « The library is available under MPL 2.0 license » ; les fichiers sont versionnés
dans ce dépôt par un contributeur du projet et listés dans la distribution des essais (`src/test/Makefile.am`,
`EXTRA_DIST`). Aucun fichier du répertoire ne porte d'autre licence ni de réserve. Classement : **licence claire au
niveau du projet, appliquée à chaque fichier faute de mention propre** — c'est le seul point d'appréciation de cette
revue ; si le relecteur le juge insuffisant, les trois fichiers sont retirés et la limite « lecture non prouvée faute
d'échantillon » revient pour `.vsd`.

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
