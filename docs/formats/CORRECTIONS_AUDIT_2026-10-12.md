# Corrections des formats après l’audit du 12 octobre 2026

L’audit original reste immuable. Cette livraison corrige FONC-001 et FONC-003, fournit une partie des fonctions
manquantes de FONC-002 et répare les vérifications de formats concernées par QA-004. Elle ne clôt pas tous les formats.

## Comportements livrés

- Un planning qui perd une tâche, une ressource, une note ou une valeur à la lecture annonce le problème dans
  l’aperçu. L’export XML et PDF est refusé avant l’écriture, même si le remplacement de la destination a été accepté.
  La source et une destination préexistante restent identiques. Les lignes entièrement vides restent sans conséquence.
- Les quatre cases du groupe MPP/MPX deviennent « partiellement pris en charge ». « MPX et XML de projet seulement ;
  MPP binaire non pris en charge » reste visible dans le tableau principal, sans ouvrir de détail.
- Une version de document peut être exportée vers DOC, DOT, XLS, XLT, PPT, POT, PPS, ODG, OTG ou FODG dans le dialogue
  « Exporter dans un autre format… ». Les familles incompatibles, suffixes erronés et sorties malformées sont refusés.
  Le convertisseur facultatif existant est réutilisé : filtres fermés, profil jetable, macros et liens désactivés,
  limites de temps et taille conservées. Le résultat OLE est contrôlé par le lecteur OLE existant, avec le flux
  attendu de la famille ; le résultat ODF est relu par le lecteur existant. Une copie Draw dans le même format ne
  demande aucun convertisseur. Aucun export n’ajoute de version ni ne remplace une destination sans confirmation.
- Un fichier ICS peut être prévisualisé et importé par **Import de projets**, avec les correspondances, contrôle,
  provenance, conservation de source et annulation du pipeline existant. Le lecteur des connecteurs est réutilisé.
  Les problèmes de lecture et récurrences bloquent l’import. Jours/heures/fuseaux sont conservés tels qu’écrits,
  sans conversion de fuseau ; la fin d’une journée entière est exclusive. Alarmes, participants, pièces jointes et
  heure de fin ne deviennent pas des champs. Le connecteur agenda entrant reste une fonction distincte à faire.
- Une publication PUB importée depuis **Documents**, y compris une nouvelle version, conserve ses octets d’origine
  et reçoit un texte cherchable, lu par conversion facultative LibreOffice Draw vers ODG puis par le lecteur partagé.
  L’aperçu du texte utilise ce même chemin. Convertisseur absent, source non reconnue, sortie invalide ou limites
  dépassées : refus avant création. L’instantané privé sert à la fois au fichier et au texte ; la note de version
  précise la conversion et les limites. L’indexation ne porte pas sur les images, objets incorporés ou mise en page.

## Vérifications

- `formats-planning-export` : perte avant définition, valeur excédentaire, source et destination conservées,
  refus XML/PDF, ligne vide encore acceptée.
- `formats-office-export` : dix extensions réelles converties puis rouvertes dans LibreOfficeDev 26.8 sous Linux,
  texte retrouvé par Project OS ; corpus fictif enregistré, provenance et SHA-256 à côté des fichiers. Tests
  reproductibles du pipeline avec résultats de conversion enregistrés et refus de faux binaire OOXML renommé.
- `formats-ics-import` : aperçu sans écriture, import et retour arrière, date impossible, fichier tronqué,
  récurrences/exception et fuseau.
- `audit-formats.spec.ts` : export DOT depuis une version dans Electron, avertissement de fidélité et mention
  MPP non pris en charge visibles. Dialogue d’enregistrement et convertisseur simulés dans cet essai UI ; les
  conversions réelles ci-dessus sont distinctes.
- `formats-publisher` : deux publications de démonstration dérivées d’Apache POI sous Apache-2.0, métadonnées
  expurgées sans changer les offsets et réouverture réelle prouvée ; imports et aperçus réellement convertis sous
  Linux, octets PUB conservés et texte retrouvé. Tests de pipeline avec sorties enregistrées annoncés comme tels,
  refus/quotas/nettoyage et cohérence fichier/texte malgré changement de source vérifiés séparément.
- QA-004 : messages MIME et MPX en CRLF explicites dans le corpus (octets exacts, sans conversion Git), un PID
  zombie Linux est distingué d’un processus encore exécutant, et la version `LibreOfficeDev` est reconnue.
  Le contrôle réseau exige un témoin HTTP joignable par LibreOffice avant de juger la garde du produit.
  Si le paquet du poste n’a pas de fournisseur HTTP fonctionnel, cet essai reste **ignoré et non vérifié**,
  jamais réussi par zéro requête.

Les logs datés sont conservés dans `/workspace/corrections-project-os-2026-10-12/preuves/formats-*.log`.
Les tests d’une branche et les essais Linux ne remplacent pas la vérification de l’assemblage ni la recette Windows.
L’ouverture dans Microsoft Word, Excel, PowerPoint et Project n’a pas été vérifiée.

## État historique de la première tranche du 12 octobre

La matrice de cette première tranche contenait 125 cases applicables : 115 couvertes selon leurs preuves et limites, 4 partielles
(MPP/MPX) et les 6 cases suivantes à faire. Ce total compte les déclarations actuelles par module et opération ;
il ne constitue pas un taux de validation Office.

| Case à faire | Constat et prochaine réalisation nécessaire |
|---|---|
| XLSB — export | LibreOffice installé offre un lecteur XLSB, aucun filtre d’écriture XLSB. Un écrivain ou convertisseur supplémentaire, ses licences et sa fidélité doivent être validés. |
| ODB — import de tables | Un ODB peut référencer une base externe ou embarquer HSQLDB/Firebird. Aucun adaptateur adopté ne les ouvre ici ; ne pas exécuter arbitrairement ses connexions/macros. Import de CSV/XLSX exporté par Base utilisable entre-temps. |
| ACCDB/MDB — import de tables | MDB Tools propose les utilitaires `mdb-tables`/`mdb-export` ; aucun utilitaire Windows facultatif n’est installé/configuré, borné et testé par Project OS. Pas de lecture revendiquée. |
| ICS — import du connecteur | L’import ponctuel par Import de projets est fourni ; les changements entrants d’un agenda connecté ne sont pas reportés dans le projet. |
| ONE — import et aperçu | Un lecteur existe (`onenote.rs`), mais aucun adaptateur natif/Windows facultatif n’est intégré ni validé. |

MPP binaire reste exclu des cases partielles. MPXJ est un candidat réel à un adaptateur MPP → MSPDI ; le statut
« partiel » empêche de confondre l’existence de ce composant avec une capacité déjà livrée.

Le suivi du 13 octobre est distinct : Access et le connecteur ICS sont intégrés,
ODB reste partiel ; ONE et l'export XLSB sont désormais partiels dans leurs profils
testés. La matrice générée actuelle comporte 123 cases applicables, dont 115
couvertes et 8 partielles, sans case à faire. Ces déclarations ne constituent
aucune qualification Windows, Excel ou OneNote ; FONC-002 demeure partielle et
FONC-004 ouverte. Les preuves finales de la relance sont consignées séparément.

Publisher : le texte des versions capturées automatiquement après modification externe et des fichiers repris
par l’import documentaire en lot n’est pas indexé par conversion. Réimporter depuis Documents pour cette lecture.
Les tests Linux ne prouvent pas la fidélité visuelle ou la réouverture dans Publisher Windows.

## Composants et corpus examinés, sans adoption implicite

Sources Git consultées dans un dossier de recherche extérieur au dépôt, références exactes :

| Composant | Révision | Licence constatée | Résultat de la recherche |
|---|---|---|---|
| [MPXJ](https://github.com/joniles/mpxj) | `7ccc95353be81028e074e8b1ce634add8716dd0c` | LGPL-2.1-or-later, `pom.xml` et `LICENSE` | Bibliothèque Java lisant MPP et écrivant MSPDI ; chaîne transitive, bornes, isolation, paquet facultatif et corpus à vérifier avant intégration. Aucun blocage de principe attribué à cette licence. |
| [onenote.rs](https://github.com/msiemens/onenote.rs) | `fa4d7a044324af3bfe68727704a9789a08b36a3c` | MPL-2.0, `LICENSE` et `Cargo.toml` | Lecteur Rust 1.85 minimum, pas un module JavaScript installé. Son README distingue des échantillons tiers MIT et AGPL-3.0-or-later : licence du moteur ≠ licence de tout son corpus. Aucun échantillon repris. |
| [MDB Tools](https://github.com/mdbtools/mdbtools) | `bcfb12631ab7d08b3532b538cde0b69f0e2100f9` | GPL-2.0 dans `COPYING` ; bibliothèques à examiner séparément | Utilitaires de tables/export disponibles en source ; aucune redistribution binaire décidée ni nouvelle dépendance imposée. |
| [Apache POI](https://github.com/apache/poi) | `f3688f45b0de8934fb32736ba14efc5bbca4a580` | Apache-2.0, `legal/LICENSE` | Le dépôt contient des PUB de démonstration. Les originaux ne sont pas repris ; deux dérivés aux métadonnées expurgées, avec transformations contrôlées et réouverture réelle prouvée, sont livrés dans le corpus Publisher. Aucun moteur POI adopté. |

Les absences d’adaptateur et de preuve restent des travaux ouverts ; elles ne sont présentées ni comme une
impossibilité technique ni comme une demande d’autorisation générale pour poursuivre les autres corrections.
