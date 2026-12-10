# Inventaire du reste à faire — mandat D-288, lots 2 et 2 bis (tranches 1 à 22, registre A, B, C)

Arbre lu : `/home/user/wt-mandat`, branche `claude/mandat-autonomie-cp`, tête `9b69cf27d` (après la vague 7 bis).
Lecture seule : aucun fichier du dépôt modifié, aucun build ni essai lancé. Commandes : lecture, grep, git log.
Date : 2026-12-10.

## 0. Niveau de preuve et légende

- **Résultat vérifié (lecture)** : état du code relu par grep, hash d'intégration relu dans `git log`.
- **Repris des notes** : verdicts « intégré et vérifié (Linux) » des lignes V1 à V7b de `SUIVI.md` et des notes `livraisons/*.md`. Je ne les ai pas rejoués.
- Aucune ligne n'est démontrée sous Windows ni en recette humaine (Q12). « Livré » veut dire « intégré et vérifié sous Linux » selon les notes.
- Toutes les branches `claude/mandat-*` locales et distantes sont intégrées : `git rev-list` ne trouve aucun commit hors de la tête du mandat.
- Branches voisines non intégrées : `origin/claude/chantier-sd-documents` (6 commits, SD en pause). Elle touche `src/core/contracts/api/documents.ts`, `DocumentView.tsx`, `documents/service.ts` et `xlsx.ts`. CTRL-5 obligatoire avant toute tranche documents. `origin/claude/cf-courriel-suites` : 1 commit de note seulement.
- Classes du reste : **(a)** faisable maintenant sous Linux, sans décision du propriétaire ni matériel ; **(b)** bloqué par une décision du propriétaire ; **(c)** bloqué par du matériel, un service ou un fournisseur (Q12 et autres) ; **hors V1** : reporté par D-289 Q4 (poste seul, sans serveur, sans comptes).

Hashes des intégrations relus dans `git log` :

| Vague | Tranches du lot 2 ou 2 bis | Hash |
|---|---|---|
| 1 | j1 `921d968ab`, doc-b1 `f7be20d1d`, b1 `6cc4f9946`, b2 `f7b1fd52c`, doc-a `706096354` ; retouches `6bc4176ab` ; vérification `02a0a6cf8` | — |
| 2 | j2 `39bb97272`, doc-c `9c4cb45cc`, doc-h `cb6a97c10`, doc-b2 `88c5dda75`, b4 `db4d162a0` ; passages `27af351c8` ; vérification `6ad99f9ab` | — |
| 3 | j3 `bd4a286ef`, doc-e `0199324d3`, doc-b3 `cf98bef83`, l3-4b `f1b5beba8` ; vérification `cbd28381b` | — |
| 4 | doc-g `9fdb84fe1` (+ relance 2 `d73654a33`), j2b `dd6ce3613`, j3b `1c1193be3` ; assemblage `28d48ffef` ; v4-suites `5c7cbc735` | — |
| 5 | ch-rd `670a6480a` ; ch-rd-m `348054414` | — |
| 6 | Doc-0 (coordination) `71988ef78` ; s24a `f75c1fe1b` ; vérification `b86abccda` | — |
| 7 | j4a `924a316ed` ; passages `c71e3ddbd` | — |
| 7 bis | decision-motif `993916d55`, j4b `f35791611` ; passages `5219a2524` ; tête `9b69cf27d` | — |

## 1. Tranches 1 à 22 du plan : état réel et reste

| N° | Tranche | État réel | Ce qui reste | Classe du reste |
|---|---|---|---|---|
| 1 | Doc-0 (T-UC26) | Livré par la coordination, vague 6 (`71988ef78`) : D-14 révisée, FORMATS.md §1, STATUS.md UC-26. | Liste des opérations indispensables encore provisoire. | (b) Q20 |
| 2 | Doc-A (éditeur natif DOCX, PV de recette) | Livré, vague 1 (`706096354`, `6bc4176ab`). | En-têtes et pieds non imprimés par le PDF interne (limite de la note). Word réel, Windows. Deux postes réels. | (a) en-têtes : tranche V8-doc-i ; (c) Word, Windows ; deux postes : hors V1 |
| 3 | Doc-B1 (relevé, PV MEP neutres) | Livré, vague 1 (`f7be20d1d`) ; abouti par doc-b3 (vague 3). | Liste `reserves_suivies` du PV MEP toujours « à remplir » (note ch-rd-m). Choix Q-L2.3-b/c à confirmer. | (a) V8-pv-libelles ; (b) choix Q-L2.3-b/c |
| 4 | Doc-E (matrice M et D) | Livré, vague 3 (`0199324d3`). MATRICE.md régénérée avec M et D (relu). | Liste Q20 provisoire. Colonne « versionnable » absente (choix laissé à la coordination). | (b) Q20 |
| 5 | T-MOTEURS (étude) | Non commencée. Aucune étude trouvée hors SUIVI et cartographie. | Étude mesurée des moteurs. | (b) Q2 ; (c) PC Windows ordinaire |
| 6 | J1 (décideur par compte, décideur des points) | Livré, vague 1 (`921d968ab`). La règle `projectRoleUsed` couvre Studio et simulation (relu). | `roleViews` (`phases.ts` l. 550-577) ne liste toujours pas les points ni la clôture parmi les usages « décideur ». | (a) V8-jalons-suites |
| 7 | J2 (preuve au jalon) | Livré, vague 2 (`39bb97272`) ; j2b vague 4 (`dd6ce3613`) ; v4-suites (`5c7cbc735`). | Q15 ouverte (rouvrir un point quand la méthode durcit la preuve). Windows. | (b) Q15 ; (c) Windows |
| 8 | Doc-B2 (« Créer ce livrable ») | Partiel en vague 2 (`88c5dda75`), abouti par Doc-B3 en vague 3 (`cf98bef83`) et v4-suites. | Section rédigée puis enregistrée redevient « (valeur reliée) » (limite v4-suites C). Journal de génération qui compte les sections à rédiger comme valeurs absentes (`documents/service.ts` l. 3481-3488, relu). | (a) V8-doc-i et V8-pv-libelles |
| 9 | Doc-C (copie à l'identique, commentaires) | Livré, vague 2 (`9c4cb45cc`). | Ancrage d'un commentaire sur un passage ou une cellule. | (b) Q18 |
| 10 | Doc-F (relevé de préservation, original conservé) | **Non menée comme tranche.** Couverte en partie : doc-a (blocs verrouillés, recopie à l'octet), doc-g (pertes dites avant la saisie, parties non touchées identiques). | Relevé par partie sur la ligne de version (aucun `package-diff`, relu). Original d'un `.doc`/`.xls`/`.ppt` non gardé (conversion avant rangement, `documents/index.ts` l. 347-381, relu). Corpus fictif représentatif (critique de cartographie, l. 67). Corpus Office réel. | (a) V8-doc-f ; (c) corpus Word/Excel/PowerPoint |
| 11 | J3 (approbation réservée) | Livré, vague 3 (`bd4a286ef`) ; demande de décision en message à copier, j3b vague 4 (`1c1193be3`, D-290 Q19). | Simulation qui n'avertit pas d'un jalon réservé sans délégataire (`simulation.ts`, rien sur `reserved`, relu). « Mon travail » ne dit pas l'approbation réservée (`my-work/data.ts`, relu). Q24 (repli Administrateur), sans effet en V1. | (a) V8-jalons-suites ; (b) Q24 ; deux postes : hors V1 |
| 12 | Doc-G (fichiers reçus) | Livré, vague 4 (`9fdb84fe1`, `d73654a33`). | Commentaires et révisions d'un DOCX annoté non listés : S14-a reste partiel. Aperçu fidèle de la V2 (LibreOffice). Corpus réel. Trois questions de la note (langue d'un mot, point décimal, lignes ou formules). | (a) V8-doc-i ; (b) Q2 et questions doc-g ; (c) corpus |
| 13 | Doc-H (comparaison et fusion) | Livré, vague 2 (`cb6a97c10`). | Fusion de deux versions enregistrées sans brouillon ; comparaison avec une version non consécutive (suite vague 2 « à décider » par la coordination). | (a) V8-doc-h2 |
| 14 | J4 (délégation datée, visa par délégation, nature de l'avis) | Livré : s24a vague 6 (`f75c1fe1b`), j4a vague 7 (`924a316ed`), j4b vague 7 bis (`f35791611`). S24-b hors V1. | `JOURNAL_ADDABLE_KEYS` sans `phases.assignRole` (`dispatcher.ts` l. 42-49, relu). Nom de titulaire en clair dans `given_as` et `role_assignments` de l'export anonymisé (`anonymize.ts` n'en parle pas, relu). R-ANCIEN (poste ancien). | (a) V8-jalons-suites, V8-anon-roles ; R-ANCIEN : hors V1 |
| 15 | Signature électronique (étude) | Non commencée. | Étude prestataire, API, coût, licence. | (b) Q8 ; (c) prestataire |
| 16 | B-1 (console de séance) | Livré, vague 1 (`6cc4f9946`) ; écho de l'écran noir corrigé par v4-suites (P-G). | Schémas natifs non projetables (`SlidesPane.tsx` l. 14, 184-190, relu). Table des touches propre à `DocumentViewer.tsx` (l. 147-152, relu). Mémoire de reprise sans expiration (choix à confirmer). Matériel réel. | (a) V8-seance-points ; (b) choix « sans expiration » ; (c) deux écrans, télécommande, câble |
| 17 | B-2 (briques du diaporama) | Livré, vague 1 (`f7b1fd52c`). B3 (KPI daté au jour du point) et B9 (décisions reliées) aboutis avec l3-1 et l3-4. | Briques image (B4, B5, B6, B8) et notes (B10) prêtes dans l'écrivain, sans geste du chef de projet. | (a) V8-deck-doc-g, V8-b3-diaporama |
| 18 | B-4 (dossier de séance) | Livré, vague 2 (`db4d162a0`). « Proposer… » porte la version présentée (passage de la coordination ; `ProposalDialog.tsx` l. 66-67, relu). | Pas d'entrée depuis l'onglet Points (`ReportsTab.tsx` sans réunion, relu). « Saisir un élément… » sans provenance (`QuickObjectDialog.tsx`, relu). Restitution des animations (D10). Matériel réel. | (a) V8-seance-points ; (b) D10 ; (c) écrans, corpus animé |
| 19 | B-5 (messagerie) | Non commencée. Aucun `text/calendar` dans un courriel, IMAP toujours obligatoire, `AUTH PLAIN` seul, ICS en journée entière (relu). | A3, A4, A5, A7, A8, E7. | (a) A7 → V8-smtp-seul ; E7 → V8-envois ; heures d'A4 → V8-heures ; (b) Q7 pour A3, A5, A8 ; (c) SMTP de recette, Exchange, M365 |
| 20 | B-3 (éditeur de diaporama, charte .potx) | Non commencée. Reportée aux vagues 3 et 5 (`.potx`, Q12, choix du stockage du diaporama). | B1, B7 et l'insertion d'images et de notes (B4 à B6, B8, B10) ; B2 (.potx). | (a) V8-b3-diaporama (sans B2) ; (c) B2 : modèle `.potx` réel |
| 21 | B-6 (envoi d'un dossier) | Non commencée. | E4, E5, E6, A6, E8, E10. | (a) variante d'E5 → V8-envois ; (b) Q7 ; question nouvelle pour E5 « adresse sur la fiche » ; (c) SMTP avec DSN |
| 22 | B-7 (courriel rattaché, atelier, comité DSI, recette Tablettes) | Non commencée. E2, E3 et A2 déjà couverts. | S13, S16, S17, L2bis-R. | (a) S16 → V8-atelier ; partie poste seul de L2bis-R → V8-tablettes-e2e ; (b) Q7 pour S13 et l'envoi de S17 ; (c) messagerie réelle ; distance de S17 : hors V1 |

## 2. Registre détaillé, partie A : documents natifs et fichiers reçus (25 lignes)

Bilan : 5 déjà couverts avant le mandat ; 11 livrés ; 7 partiels ; 2 non commencés.

| N° | État réel | Reste | Classe |
|---|---|---|---|
| L2.3-a | Livré : doc-b2 (V2) puis doc-b3 (V3, `cf98bef83`). | Word réel. | (c) |
| L2.3-b | Livré : doc-b1 (V1, `f7be20d1d`). | Choix « toutes les décisions » à confirmer (Q-L2.3-b). | (b) |
| L2.3-c | Livré : doc-b1 et doc-b3. **Partiel** : `reserves_suivies` « à remplir » (`library-deliverables.ts` l. 243). | Relier la liste aux réserves suivies (type « Réserve » des méthodes 1.4.0 et 2.3.0). Contenu minimal à confirmer (Q-L2.3-c). | (a) V8-pv-libelles ; (b) Q-L2.3-c |
| L2.3-d | Déjà couvert. | — | — |
| L2.3-e | Livré : doc-a (V1). | Word réel, Windows. | (c) |
| L2.3-f | Déjà couvert ; plus « Mettre à jour depuis les données » (doc-a). | — | — |
| L2.3-g | Livré : doc-a. | Deux postes réels (DOC-4). | hors V1 |
| L2.3-h | Livré : doc-c (V2, `9c4cb45cc`). | Ancrage sur un passage. | (b) Q18 |
| L2.3-i | Déjà couvert ; lecture en blocs sans LibreOffice (doc-a). | Fichiers reçus : LibreOffice. | (b) Q2 |
| L2.3-j | Livré : doc-c. | — | — |
| L2.3-k | Livré : doc-a. **Partiel** : en-têtes et pieds DOCX non imprimés (`print-html.ts` ne les lit pas, relu). | Imprimer en-têtes et pieds. Fichiers reçus : LibreOffice. | (a) V8-doc-i ; (b) Q2 |
| L2.3-l | Livré : doc-b3 (e2e `mandat-doc-b3-livrables`). | — | — |
| L2.3-m | **Non commencé.** L'ancien format est converti avant rangement ; l'original n'est pas gardé (relu). | Garder l'original lié à la V1 ; essai avec un `.doc` fabriqué par LibreOffice (présent ici : `/usr/bin/soffice`). | (a) V8-doc-f ; (c) `.doc` écrit par Word |
| L2.3-n | Déjà couvert (simulé). | Recette Windows H3 à H5. | (c) |
| L2.3-o | Livré : doc-e (V3). **Partiel** : liste provisoire. | Arrêter la liste. | (b) Q20 |
| T-UC26 | Livré par la coordination (vague 6, `71988ef78`). | — | — |
| T-DOCX | **Partiel** : chaîne prouvée sur des DOCX de la bibliothèque. | DOCX « façon Word » fabriqué (tableaux, styles) et essai de la chaîne ; DOCX écrit par Word. | (a) V8-doc-f ; (c) |
| T-XLSX | Livré : doc-g (V4). | Excel réel. | (c) |
| T-PPTX | Livré : doc-g (V4). | PowerPoint réel. | (c) |
| T-PDF | Déjà couvert. | Windows. | (c) |
| T-MOTEURS | **Non commencé.** | Étude. | (b) Q2 ; (c) PC Windows |
| S14-a | **Partiel** : PPTX et XLSX livrés (doc-g) ; DOCX annoté : commentaires et révisions seulement « verrouillés avec motif » (`wordml.ts` l. 937-944), non listés. `commentParagraphTexts` existe (l. 873-878) mais ne sert qu'à la relecture du contenu. | Lister commentaires (auteur, date, passage) et révisions (D-289 Q1 : « le reste en lecture »). | (a) V8-doc-i ; (c) DOCX annoté par Word |
| S14-b | **Partiel** : pertes dites avant la saisie (doc-g) ; parties non touchées identiques (doc-a, doc-g). | Relevé par partie sur la ligne de version. | (a) V8-doc-f ; (c) corpus réel |
| S15-a | Livré : doc-a (refus sur version de base, reprise). | Deux postes réels. | hors V1 |
| S15-b | Livré : doc-h (V2). **Partiel** : fusion seulement depuis un brouillon refusé ; comparaison avec la version précédente seulement. | Comparer deux versions quelconques ; fusionner deux versions enregistrées. | (a) V8-doc-h2 |

## 3. Registre détaillé, partie B : preuve au jalon, extension A, situations 04 et 24 (25 lignes)

Bilan : 5 déjà couverts ; 18 livrés (dont 3 avec une suite) ; 1 hors V1 ; 1 non commencé.

| N° | État réel | Reste | Classe |
|---|---|---|---|
| L2.4-a | Livré : j2 (V2), option « réserves exclues » j2b (V4). | — | — |
| L2.4-b | Déjà couvert. | — | — |
| L2.4-c | Livré : j2. | — | — |
| L2.4-d | Livré : j2. | — | — |
| L2.4-e | Livré : j2 ; visa du délégataire et date déclarée j4b (V7 bis). | Relecteur sans compte : visa reçu inscrit (signature : Q8). | (b) Q8 |
| L2.4-f | Déjà couvert. | — | — |
| L2.4-g | Livré : j2. | — | — |
| L2.4-h | Livré : j2 ; sections « à rédiger » j2b. | — | — |
| L2.4-i | Livré : j2 (nouvelle version seulement). | Rouvrir un point déjà décidé ? | (b) Q15 |
| EXT-A-1 | Déjà couvert ; textes du mode réservé (j3). | — | — |
| EXT-A-2 | Déjà couvert. | — | — |
| EXT-A-3 | Livré : j1 (V1, `921d968ab`). | — | — |
| EXT-A-4 | Livré : j3 (V3). **Suite** : la simulation n'avertit pas d'un jalon réservé sans délégataire. | Avertissement « à vérifier ». | (a) V8-jalons-suites |
| EXT-A-5 | Livré sous forme de message à copier : j3b (V4), D-290 Q19 « Non en V1 ». | Demande tracée. | hors V1 (D-290 Q19) |
| EXT-A-6 | Livré : j3 (garde en équipe ; poste seul : la personne du poste décide, tracé). **Suite** : « Mon travail » ne dit pas la réserve. | Affichage dans « Mon travail ». | (a) V8-jalons-suites |
| EXT-A-7 | Livré : j3 (délégataire prévu) et j4a (dates). | — | — |
| EXT-A-8 | Livré : j3 (refus « Nommez le décideur »). | Repli de l'Administrateur. Sans effet en V1. | (b) Q24 |
| EXT-A-9 | Livré : j3 (garde unique, rejeu). | Deux postes Windows. | hors V1 / (c) |
| EXT-A-10 | Livré : j1. **Suite** : `roleViews` ne liste pas points ni clôture. | Liste des usages. | (a) V8-jalons-suites |
| S04-b | Livré : j4a (V7, `924a316ed`). | Nom de titulaire en clair dans `role_assignments` de l'export anonymisé. | (a) V8-anon-roles |
| S04-c | Livré : j4b (V7 bis, `f35791611`). | `given_as` en clair à l'export anonymisé ; R-ANCIEN. | (a) V8-anon-roles ; R-ANCIEN hors V1 |
| S04-d | Déjà couvert ; mention de délégation (j3, j4b). | — | — |
| S24-a | Livré : s24a (V6, `f75c1fe1b`), rôle au moment du visa par j4b (D-298). | — | — |
| S24-b | Hors V1 (D-289 Q4 ; EQUIPE-DROITS en pause). | — | hors V1 |
| S24-c | **Non commencé.** | Étude puis connecteur (XL). | (b) Q8 ; (c) prestataire |

## 4. Registre détaillé, partie C : réunions, supports et diffusion (46 lignes)

Bilan : 7 déjà couverts ; 10 livrés ; 7 partiels avancés par le mandat ; 20 inchangés depuis la cartographie (partiels ou absents) ; 2 hors V1.

| N° | État réel | Reste | Classe |
|---|---|---|---|
| A1 | Livré depuis la réunion (b4, V2) : point choisi et réunion précédente (`PreparationPanel.tsx` l. 7, 86-128, relu). **Partiel** : rien depuis l'onglet Points. | Bouton depuis le point. | (a) V8-seance-points |
| A2 | Déjà couvert (invitation dans l'espace). | Deux postes. | hors V1 |
| A3 | Non commencé. | Invitation iMIP par courriel. | (b) Q7 ; (c) SMTP de recette, Exchange |
| A4 | Inchangé, partiel : ICS sortant et CalDAV en journée entière (`ics.ts` l. 90-91, relu) ; la réunion n'a qu'une date (`meetings.ts` l. 279-289). | Heures de début et de fin reprises par l'ICS et CalDAV. Graph et Exchange. | (a) V8-heures ; (b) Q7 et (c) pour Outlook, Exchange, M365 |
| A5 | Inchangé, partiel (création Graph seule). | Modifier, annuler. | (b) Q7 ; (c) compte M365 |
| A6 | Inchangé, partiel. | Pièce « diffusable ». Partie invités : hors V1. Partie envoi : avec E4. | hors V1 / (b) Q7 |
| A7 | Inchangé, anomalie : IMAP obligatoire (`connectors.ts` l. 375), SMTP facultatif ; `AUTH PLAIN` seul (`mail-wire.ts` l. 696, 737). | IMAP facultatif, `AUTH LOGIN`. | (a) V8-smtp-seul ; (c) relais réel pour qualifier |
| A8 | Non commencé. | Exchange sur site. | (b) Q7 ; (c) Exchange |
| B1 | Non commencé. | Éditeur de diaporama. | (a) V8-b3-diaporama |
| B2 | Non commencé. | Charte `.potx`. | (c) modèle `.potx` réel |
| B3 | Livré : b2 et l3-1 (tuile datée du jour du point). | PowerPoint réel. | (c) |
| B4 | Partiel avancé : brique image dans l'écrivain (b2), sans geste. | Insérer un graphique. | (a) V8-b3-diaporama |
| B5 | Partiel avancé (brique). | Frise. | (a) V8-b3-diaporama |
| B6 | Partiel avancé (brique). | Photo. | (a) V8-b3-diaporama |
| B7 | Inchangé, partiel. | Cellules modifiables. Voie courte possible par doc-g (hypothèse). | (a) V8-deck-doc-g puis V8-b3-diaporama |
| B8 | Partiel avancé (brique). | Schéma. | (a) V8-b3-diaporama |
| B9 | Livré : b2 et l3-4 (`pointDeckInput`). | — | — |
| B10 | Partiel avancé : notes écrites par l'écrivain, désactivées par défaut ; le chef de projet ne peut pas les écrire. | Écrire ses notes. Voie courte par doc-g (hypothèse). | (a) V8-deck-doc-g puis V8-b3-diaporama |
| C2 | Livré : b4 et doc-g. | — | — |
| C3 | Livré : b4. | PPTX : LibreOffice. | (b) Q2 ; (c) LibreOffice sous Windows |
| D1 | Livré : b1. | Télécommande réelle. | (c) |
| D2 | Livré : b4 (« Répéter », choix de l'écran). | Deux écrans réels. | (c) |
| D3 | Inchangé, partiel. | Projeter un PPTX sans LibreOffice. | (b) Q2 ; (c) |
| D4 | Partiel avancé : PDF et images (b1, b4). | Schémas natifs, données du projet. | (a) V8-seance-points |
| D5 | Déjà couvert. | Deux écrans. | (c) |
| D6 | Déjà couvert. | Deux écrans. | (c) |
| D7 | Déjà couvert. | Recette physique. | (c) |
| D8 | Livré : b1. | Câble débranché réel. | (c) |
| D9 | Livré : b1. | Mémoire sans expiration à confirmer ; arrêt forcé sous Windows. | (b) choix ; (c) |
| D10 | Livré : b4 (signalement seulement, D-42 D6 (a)). | Restituer animations et vidéos. | (b) question restée au propriétaire ; (c) corpus animé |
| D12 | Non commencé. | Lien sans compte. Internet : hors V1. Réseau local : D-289 (4) le cite « si le relais du produit le permet » ; le relais est le point de synchronisation (SD en pause, D-282). | hors V1 / (b) à trancher |
| D13 | Non commencé. | Avec D12. | hors V1 |
| E1 | Livré : b4, « Proposer… » (coordination), source exacte r2-source. **Suite** : « Saisir un élément… » sans provenance. | Provenance de `QuickObjectDialog`. | (a) V8-seance-points |
| E2 | Déjà couvert. | — | — |
| E3 | Déjà couvert. | — | — |
| E4 | Non commencé. | Dossier à plusieurs pièces. | (b) Q7 ; (c) SMTP, M365 |
| E5 | Non commencé. Le contrat `people` interdit toute autre donnée personnelle (`people.ts` l. 6). Les traces d'envoi gardent déjà les destinataires (`connectors.ts` l. 847-865). | Variante sans donnée nouvelle : reprendre les destinataires d'un envoi précédent. Variante « adresse sur la fiche » : décision. | (a) variante → V8-envois ; (b) question nouvelle (minimisation) |
| E6 | Non commencé. | Aperçu interne ou externe ; utile surtout avec E4. `pptx-outbound.ts` en zone SD. | (b) Q7 |
| E7 | Inchangé, partiel : deux listes ; la trace SMTP n'a pas de `meetingId`. | Liste unique des envois de la réunion. | (a) V8-envois |
| E8 | Inchangé, partiel. | DSN. | (b) Q7 ; (c) SMTP avec DSN |
| E9 | Déjà couvert (limite : la garde ignore la pièce, critique l. 25). | — | — |
| E10 | Inchangé, partiel. | Protocole de recette d'envoi. | (b) Q7 ; (c) SMTP de recette |
| R | À qualifier. Aucun e2e `mandat-l2bis-tablettes` (relu). | Parcours poste seul ; protocole physique. | (a) V8-tablettes-e2e ; (c) ; parties distance : hors V1 |
| S13 | Inchangé, partiel : un courriel lu devient une proposition ; ni rattachement à la réunion ni import de pièce (relu). | Rattacher, importer la pièce, créneau. | (b) Q7 ; (c) messagerie réelle |
| S16 | Inchangé, partiel : aucune proposition depuis un sondage (relu). | « Proposer une action » depuis la synthèse. | (a) V8-atelier |
| S17 | Inchangé, partiel. | Distance : hors V1. Envoi du dossier : E4. | hors V1 / (b) Q7 |

## 5. Tranches (a) proposées (vague 8 possible)

Chaque tranche cite des chemins relus. Ordre conseillé en fin de section.

### V8-doc-i — DOCX reçu : commentaires, révisions ; PDF avec en-têtes et pieds (M)
- Geste : lire dans Project OS les commentaires et les révisions d'un DOCX reçu, et exporter en PDF sans LibreOffice un livrable avec ses en-têtes et pieds de page.
- Écarts : S14-a (partie DOCX), L2.3-k (limite de doc-a), suite v4-suites C (section rédigée redevient « valeur reliée », facultatif).
- Fichiers : `src/core/documents/wordml.ts` (l. 873-878, 937-944) ; `src/backend/modules/documents/service.ts` (`readNative`, export PDF l. 4311-4314) ; `src/core/contracts/api/documents.ts` (ajout seul à `NativeDocument`) ; `src/core/documents/print-html.ts` ; `src/renderer/features/documents/NativeEditor.tsx` ; `src/core/formats/inventory.ts` ; `docs/formats/MATRICE.md` (régénérée) ; guide 08.
- Dépendances : CTRL-5 avec `origin/claude/chantier-sd-documents` ; un seul responsable de `documents.ts` à la fois.
- Mêmes fichiers : V8-doc-f, V8-doc-h2 (contrat, service) ; V8-pv-libelles (service).

### V8-doc-f — relevé de préservation, original gardé, corpus fictif (M)
- Geste : voir sur la ligne d'une version ce qui a changé partie par partie depuis la précédente, et retrouver le fichier d'origine d'un `.doc`, `.xls` ou `.ppt` importé.
- Écarts : S14-b, L2.3-m, T-DOCX (DOCX fabriqué « façon Word »), corpus fictif de la critique (l. 67).
- Fichiers : nouveau `src/core/documents/package-diff.ts` ; `src/backend/modules/documents/package.ts` ; `service.ts` (`importedContent` l. 3528-3596, `importVersion` l. 4034) ; `src/backend/modules/documents/index.ts` (l. 347-381) ; `src/core/contracts/api/documents.ts` ; `src/renderer/features/documents/DocumentView.tsx` ; `tests/fixtures/documents/docx-builder.ts`.
- Dépendances : après V8-doc-i (contrat). LibreOffice présent ici pour fabriquer les binaires d'essai. Choix réversible : original rangé comme pièce liée à la V1. Qualification par un corpus réel : (c).
- Mêmes fichiers : V8-doc-i, V8-doc-h2 (`DocumentView.tsx`, contrat).

### V8-doc-h2 — comparer deux versions quelconques, fusion sans brouillon (M)
- Geste : choisir deux versions d'un livrable, voir leurs différences, puis fusionner deux versions déjà enregistrées en une nouvelle version, conflits tranchés par la personne.
- Écarts : S15-b (reste), suite vague 2.
- Fichiers : `src/core/documents/native-merge.ts` ; `src/renderer/features/documents/NativeMergePanel.tsx` ; `DocumentView.tsx` ; `src/core/contracts/api/documents.ts` (version de départ structurée) ; `service.ts` ; `src/backend/modules/documents/migrations.ts` (si colonne).
- Dépendances : choix de la coordination sur la provenance structurée ; après V8-doc-f.
- Mêmes fichiers : V8-doc-i, V8-doc-f.

### V8-pv-libelles — PV de mise en production et libellés justes (S)
- Geste : générer le PV de mise en production avec la liste des réserves suivies déjà remplie, et lire des libellés justes.
- Écarts : L2.3-c (suite ch-rd-m) ; suites vague 2 (libellés `documents.exportNative` l. 466 et `meetings.slideDeck` l. 357 de `catalog.ts`) ; Journal de génération (doc-b3) ; message « closez-le » (v7 bis).
- Fichiers : `src/core/documents/library-deliverables.ts` (l. 243) ; `src/core/documents/sources.ts` ou `auto-bindings.ts` ; `src/core/access/catalog.ts` et `tests/unit/equipe-droits-s2b-totaux.test.ts` (passage de la coordination, EQUIPE-DROITS en pause) ; `src/backend/modules/documents/service.ts` (l. 3481-3488) ; `src/backend/modules/docreviews/service.ts` (l. 314).
- Dépendances : aucune.
- Mêmes fichiers : V8-doc-i, V8-doc-f (service.ts).

### V8-jalons-suites — jalon réservé visible partout (S)
- Geste : être averti au Studio qu'un jalon réservé n'a pas de délégataire, lire dans « Mon travail » qu'une décision est réservée, et voir dans « Rôles du projet » les points et la clôture que décide un rôle.
- Écarts : EXT-A-4, EXT-A-6 (affichage), EXT-A-10 et suite J1 (`roleViews`), suite v7 et v7 bis (`JOURNAL_ADDABLE_KEYS` pour `phases.assignRole`).
- Fichiers : `src/core/studio/simulation.ts` (l. 357-366) ; `src/renderer/features/my-work/data.ts`, `MyWorkPage.tsx` ; `src/backend/modules/core/phases.ts` (l. 550-577) ; `src/core/contracts/entities.ts` (`ProjectRoleView.phases.as`, ajout seul) ; `src/renderer/features/projects/PhasesTab.tsx` ; `src/backend/api/dispatcher.ts` (l. 42-49).
- Dépendances : aucune.
- Mêmes fichiers : aucune autre tranche proposée.

### V8-anon-roles — anonymisation des rôles (S)
- Geste : exporter anonymisé sans qu'un nom de titulaire, écrit seulement dans les rôles du projet ou dans le rôle au moment d'un visa, reste en clair.
- Écarts : suite v7 bis (`given_as`, `role_assignments`), S04-b, S04-c.
- Fichiers : `src/backend/modules/backup/anonymize.ts` ; `tests/integration/sav-anon-inventaire.test.ts`.
- Dépendances : CTRL-5 avec SAV-FINALISATION (`anonymize.ts` transféré au mandat par v4-suites).
- Mêmes fichiers : aucune.

### V8-seance-points — préparer et tenir la séance depuis les points (M)
- Geste : depuis un point d'avancement, préparer en un clic la réunion de comité et son dossier ; projeter un schéma du projet ; garder la pièce présentée quand on saisit un élément pendant la projection.
- Écarts : L2bis-A1 (entrée Points), L2bis-D4 (schémas natifs), L2bis-E1 (`QuickObjectDialog`), suite B-1 (table des touches unique).
- Fichiers : `src/renderer/features/reports/ReportsTab.tsx` ; `src/renderer/features/meetings/MeetingsTab.tsx`, `PreparationPanel.tsx`, `QuickObjectDialog.tsx`, `SlidesPane.tsx` ; `src/renderer/features/diagrams/png-export.ts` (lecture) ; `src/renderer/components/viewer/DocumentViewer.tsx`, `deck-session.ts` ; peut-être `src/core/contracts/api/meetings.ts` et `src/backend/modules/meetings/index.ts`.
- Dépendances : aucune décision.
- Mêmes fichiers : V8-b3-diaporama (`ReportsTab.tsx`) ; V8-heures (`meetings.ts`, `MeetingsTab.tsx`).

### V8-deck-doc-g — diaporama diffusé, corrigé dans Project OS (S)
- Geste : diffuser le diaporama d'un point, puis corriger dans Project OS le texte, les notes et une cellule d'une diapositive, sans PowerPoint.
- Écarts : L2bis-B7 et B10 (voie courte), T-PPTX sur un fichier produit par Project OS.
- Hypothèse à vérifier d'abord : les repères FMT-PPTX du diaporama généré pourraient verrouiller ses paragraphes (doc-g, choix 3).
- Fichiers : nouvel e2e sous `tests/e2e/` ; si besoin `src/core/presentations/deck-build.ts` ou `src/backend/modules/documents/pptx.ts`.
- Dépendances : aucune ; à faire avant V8-b3-diaporama.
- Mêmes fichiers : V8-b3-diaporama (`deck-build.ts`).

### V8-b3-diaporama — éditeur du diaporama de comité, sans charte (L)
- Geste : réordonner, dupliquer ou retirer des diapositives, modifier textes et cellules, insérer graphique, frise, photo ou schéma, écrire ses notes ; chaque enregistrement est une version.
- Écarts : L2bis-B1, B4, B5, B6, B7, B8, B10 (B2 exclu).
- Fichiers : `src/core/presentations/deck-build.ts`, `drawingml.ts` ; `src/core/reports/deck.ts` ; `src/backend/modules/reports/service.ts` (`packageBytes` l. 235, `exportDeck` l. 627-640 : parties binaires) ; `src/core/contracts/api/reports.ts` ; `ReportsTab.tsx` et un éditeur nouveau ; `src/core/documents/chart-svg.ts` ou `src/renderer/components/chart/loader.ts` ; `src/renderer/features/projects/views/TimelineView.tsx` ; `png-export.ts`.
- Dépendances : choix de stockage du diaporama par la coordination (réversible ; par exemple un document versionné, comme l'édition diffusée de l3-4b et l3-5b) ; après V8-deck-doc-g et V8-seance-points ; nouveau droit probable (passage de la coordination). Découpage possible : images et notes (M), puis éditeur (M).
- Mêmes fichiers : V8-seance-points, V8-deck-doc-g.

### V8-atelier — conclusion d'atelier en action (S)
- Geste : depuis la synthèse d'un sondage de réunion, proposer une action ou une exigence avec l'extrait et le point d'origine, sans recopier.
- Écarts : S16.
- Fichiers : `src/renderer/features/surveys/SummaryView.tsx`, `MeetingSurveysPanel.tsx` ; réemploi de `src/renderer/features/meetings/ProposalDialog.tsx` (champ `excerpt` déjà au contrat).
- Dépendances : aucune. Tableau blanc joint à la réunion : extension M facultative (`WhiteboardEditor.tsx`).
- Mêmes fichiers : aucun conflit fort.

### V8-envois — envois de la réunion (M)
- Geste : voir dans la réunion tous ses envois (messagerie du projet et Outlook), avec destinataires, issue et version du compte rendu, et reprendre d'un clic les destinataires d'un envoi précédent.
- Écarts : L2bis-E7 ; L2bis-E5 (variante sans donnée personnelle nouvelle).
- Fichiers : `src/core/contracts/api/connectors.ts` (`MailSendTrace` l. 847-865 : `meetingId`) ; `src/backend/modules/connectors/mail-service.ts`, `migrations.ts` ; `src/renderer/features/mailsend/MinutesMailPanel.tsx` ; `src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx` ; `src/renderer/components/send-by-mail/` ; `src/core/connectors/send-choice.ts` ; `src/renderer/features/meetings/MeetingView.tsx`.
- Dépendances : CTRL-5 avec CF-FINALISATION (contrat `connectors.ts`). Serveurs simulés suffisent.
- Mêmes fichiers : V8-smtp-seul (contrat, `mail-service.ts`) ; V8-heures (module connecteurs).

### V8-smtp-seul — relais SMTP d'envoi seul (S)
- Geste : relier une messagerie d'envoi seul (relais SMTP de l'organisation, sans boîte IMAP), même si le serveur n'offre que `AUTH LOGIN`.
- Écarts : L2bis-A7 (anomalie).
- Fichiers : `src/core/contracts/api/connectors.ts` (l. 372-376) ; `src/backend/modules/connectors/mail-wire.ts` (l. 696, 737) ; `mail-service.ts` ; `src/renderer/features/connectors/MailPanel.tsx`, `ConnectionForm.tsx`.
- Dépendances : CTRL-5 CF-FINALISATION ; après V8-envois ou dans la même session (même contrat). Qualification sur le relais réel : (c).
- Mêmes fichiers : V8-envois.

### V8-heures — heures de réunion dans l'agenda exporté (M)
- Geste : donner une heure de début et de fin à une réunion, reprises par l'agenda ICS et CalDAV, avec le même identifiant à chaque déplacement.
- Écarts : L2bis-A4 (partie sans messagerie).
- Fichiers : `src/core/contracts/api/meetings.ts` ; `src/backend/modules/meetings/service.ts`, `migrations.ts` ; `src/core/connectors/ics.ts` (l. 90-91) ; `src/core/connectors/calendar.ts` ; `src/backend/modules/connectors/caldav.ts` ; `src/renderer/features/meetings/MeetingsTab.tsx`, `BeforeSession.tsx`.
- Dépendances : CTRL-5 CF-FINALISATION ; un seul responsable de `meetings.ts`. Import réel dans Outlook ou Exchange : (c).
- Mêmes fichiers : V8-seance-points (`meetings.ts`, `MeetingsTab.tsx`), V8-envois.

### V8-tablettes-e2e — recette Tablettes, partie poste seul (M)
- Geste : rejouer d'un trait, sur un poste, les deux comités de la recette Tablettes (support daté, PPTX reçu corrigé, PV PDF joint, second écran simulé, noir et reprise, réserve suivie, diffusion V1 puis V2) et compter les sorties restantes.
- Écarts : L2bis-R (partie poste seul).
- Fichiers : nouveau `tests/e2e/mandat-l2bis-tablettes.spec.ts` ; protocole physique sous `docs/chantiers/mandat-autonomie/`.
- Dépendances : après V8-seance-points et V8-deck-doc-g. Ne clôt pas la recette (matériel Q12, CLAUDE.md).
- Mêmes fichiers : aucun fichier de code.

### Ordre et groupes disjoints conseillés

- Groupe 1, en parallèle (fichiers disjoints) : V8-doc-i, V8-jalons-suites, V8-anon-roles, V8-seance-points, V8-deck-doc-g, V8-atelier, V8-envois.
- Groupe 2 : V8-doc-f (après V8-doc-i), V8-pv-libelles, V8-smtp-seul (après V8-envois), V8-heures (après V8-seance-points et V8-envois).
- Groupe 3 : V8-doc-h2 (après V8-doc-f), V8-b3-diaporama (après V8-deck-doc-g et V8-seance-points), V8-tablettes-e2e (en dernier).
- Chaque tranche : sa session (D-292), sa consigne, CTRL-5 et inscription au registre.

## 6. Suites ouvertes des vagues 4 à 7 bis liées aux lots 2 et 2 bis

| Vague | Suite | État relu | Classe |
|---|---|---|---|
| 4 | Passages j2b P1-P3, j3b porteur, l3-5 P1-P2, console instable | Faits par v4-suites (`5c7cbc735`). | — |
| 4 (v4-suites) | Section rédigée puis enregistrée redevient « (valeur reliée) » | Ouverte. | (a) V8-doc-i |
| 5 | `reserves_suivies` du PV MEP « à remplir » (ch-rd-m) | Ouverte (`library-deliverables.ts` l. 243). | (a) V8-pv-libelles |
| 5 | Fiche d'un élément sans liste des liens `relates` (ch-rd) | Ouverte. Conditions transverses, hors lots 2 et 2 bis au sens strict. | (a), hors périmètre de ce rapport |
| 6 | Rôle d'aujourd'hui sur un avis passé (s24a) | Résolu par D-298 et j4b. | — |
| 7 | Message « absente » au féminin (j4a) | Résolu : textes neutres de j4b posés à l'intégration. | — |
| 7 | `JOURNAL_ADDABLE_KEYS` du `dispatcher.ts` | Ouverte (relu). | (a) V8-jalons-suites |
| 7 bis | `given_as` et `role_assignments` en clair dans l'export anonymisé | Ouverte (relu). | (a) V8-anon-roles |
| 7 bis | Message « closez-le » (`docreviews/service.ts` l. 314) | Ouverte (relu). | (a) V8-pv-libelles |
| 7 bis | R-ANCIEN (poste ancien refuse `givenAs`, `receivedOn`) | Ouverte. | hors V1 |
| 7 bis | Windows non joué | Ouverte. | (c) Q12 |
| 2 (rappel) | Libellés inexacts au catalogue (`exportNative`, `slideDeck`) | Toujours inexacts (relu, l. 357 et 466). | (a) V8-pv-libelles |

Les suites des réunions à distance (r1, r2, r3) relèvent de la partie D du registre : hors de ce rapport.

## 7. Blocages (b) : décisions du propriétaire

| Question (texte de SUIVI, abrégé fidèlement) | Ce qu'elle bloque |
|---|---|
| **Q2** « Acceptez-vous que LibreOffice, installé à part sur les postes, reste exigé pour voir fidèlement, projeter et exporter en PDF les fichiers Office reçus ? Ou faut-il viser l'absence de tout programme tiers, au prix d'un moteur embarqué à choisir ? » | T-MOTEURS (tranche 5), L2bis-D3, C3 (PPTX), L2.3-i et L2.3-k pour les fichiers reçus, aperçu fidèle de doc-g. |
| **Q7** « Quelle messagerie cible faut-il qualifier : Exchange sur site (quelle version), Microsoft 365, relais SMTP interne ? L'invitation iCalendar envoyée par le relais SMTP suffit-elle, ou faut-il écrire directement dans l'agenda (EWS) ? Pouvez-vous fournir un serveur SMTP de recette et des destinataires fictifs ? » | B-5 (A3, A5, A8 ; Exchange et M365 d'A4), B-6 (E4, E6, E8, E10, A6 partie envoi), S13, envoi de S17. |
| **Q8** « Quel prestataire de signature électronique (ou parapheur de l'organisation) et quel logiciel de finances sont réellement employés ? La signature fait-elle partie des opérations indispensables de la recette finale ? » | Tranche 15, S24-c, visa reçu sans ressaisie (L2.4-e). |
| **Q15** « quand un projet passe à une version de méthode qui durcit la preuve d'un document déjà validé, faut-il rouvrir son point ? Aujourd'hui non, et l'aperçu de migration le dit. » | L2.4-i (comportement actuel prudent). |
| **Q18** « la mention « À propos de la version N » suffit-elle, ou faut-il ancrer un commentaire sur un passage ou une cellule ? » | L2.3-h (ancrage). |
| **Q20** « Confirmez-vous la liste provisoire des opérations indispensables de la matrice des formats ? » (« Modifier » pour DOCX, XLSX, PPTX ; « Diffuser » pour DOCX, XLSX, PPTX, PDF) | L2.3-o, T-UC26, critère de la recette finale. |
| **Q21** « La décision d'un procès-verbal de recette […] doit-elle devenir un champ structuré du type Document, contrôlé par Project OS, au lieu d'un texte libre ? » | Contrôle du PV rédigé par l'éditeur natif (lien doc-a et X-Q). |
| **Q24** « la réponse à Q3 était « Refus et nommer » ; la lecture de la coordination (D-289 (2)) y ajoutait un repli de l'Administrateur tracé. » | EXT-A-8 en équipe ; sans effet en V1. |
| Choix à confirmer Q-L2.3-b et Q-L2.3-c (doc-b1) : relevé sur toutes les décisions ; contenu minimal du PV MEP. | L2.3-b, L2.3-c. |
| Questions de doc-g : langue d'un mot qui verrouille un paragraphe ; point décimal refusé ; pas de lignes ni de formules dans un classeur reçu. | Fichiers reçus (choix prudents en place, rien de bloqué). |
| Choix de B-1 : mémoire de reprise de séance sans expiration. | L2bis-D9. |
| D10 : la question de la cartographie (restituer animations et vidéos, au-delà de D-42 D6 (a)) reste au propriétaire (b4, choix 4). | L2bis-D10. |
| **Question nouvelle à poser** : E5, ajouter une adresse facultative à la fiche d'une personne, contre le principe « aucune autre donnée personnelle » du contrat `people`. | E5 (variante « adresse sur la fiche »). |
| **À trancher** : D12 en réseau local (D-289 (4) « page publique servie par le poste au réseau local si le relais du produit le permet ») ; le relais est le point de synchronisation, SD en pause (D-282). | D12, D13 (hors V1 pour Internet). |

Choix de la coordination, non bloquants pour le propriétaire : stockage du diaporama (B-3), provenance structurée d'une version (Doc-H2), colonne « versionnable » (Doc-E).

## 8. Blocages (c) : matériel, service, fournisseur

| Moyen manquant (Q12 sauf mention) | Lignes concernées |
|---|---|
| Poste Windows | Toutes les lignes livrées (preuve W), installation, échelle d'affichage. |
| Word, Excel, PowerPoint réels et corpus produit par eux | L2.3-a, e, k, m, n ; T-DOCX, T-XLSX, T-PPTX ; S14-a, S14-b ; B3 ; doc-g ; doc-h. |
| Modèle `.potx` de l'organisation | L2bis-B2 (charte), fin de B-3. |
| Poste à deux écrans, vidéoprojecteur, télécommande, câble | L2bis-D1, D2, D5 à D9. |
| Corpus PPTX animé | L2bis-D10. |
| LibreOffice installé sous Windows | L2bis-C3, D3 (selon Q2). |
| Serveur SMTP de recette sur site (et DSN) | L2bis-A3, A7 (qualification), E4, E8, E10. |
| Exchange sur site | L2bis-A3, A4, A8. |
| Compte Microsoft 365 réel ; CalDAV réel | L2bis-A4, A5, E4 (borne de 2 Mo). |
| Messagerie cible réelle | S13. |
| Prestataire de signature (Q8) | S24-c. |
| PC Windows ordinaire pour mesurer | T-MOTEURS. |
| Deux postes sur des réseaux distincts | S15-a, L2.3-g, EXT-A-9, A2, A6, D12, D13 : hors V1 (D-289 Q4). |

## 9. Limites de cet inventaire

- Aucun essai rejoué. Les états « livré » reprennent les notes de vérification de la coordination.
- Les tailles proposées sont des estimations de lecture.
- L'hypothèse de V8-deck-doc-g (repères FMT-PPTX qui verrouilleraient le diaporama généré) n'est pas vérifiée.
- Les numéros de ligne cités valent pour la tête `9b69cf27d`.
- Aucune décision n'est prise ici. Les classements (a) supposent que la coordination accepte les choix réversibles signalés.
