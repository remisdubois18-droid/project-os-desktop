# Critique de complétude du registre D-288 (lecture seule)

**Arbre lu.** `/home/user/wt-mandat`, branche `claude/mandat-autonomie-cp`. La tête réelle est `4c6e8bcd8`, et non `c45633769` comme l'indique le registre. Entre les deux, le lot 1 a été intégré : 24 fichiers modifiés. Aucun fichier n'a été modifié, aucun essai n'a été rejoué. Le comptage des lignes du registre a été refait à la main et il est juste : 244 lignes ; oui 36, partiel 136, non 70, à qualifier 2 ; anomalies 23, déjà couverts 41 ; 19 entrées absorbées.

## 0. Base de lecture périmée (à corriger en premier)
- **En-tête.** Remplacer la tête par `4c6e8bcd8`. Les numéros de ligne ont glissé dans `src/backend/modules/meetings/service.ts` (+17 lignes), `src/backend/modules/portfolio/service.ts` (+72), `src/core/portfolio/dependencies.ts`, `critical-path.ts`, `link-timing.ts`, `src/backend/modules/sync/recovery-fields.ts`, `src/core/contracts/api/meetings.ts` (+7) et `docs/guide/07-portefeuille.md` (+4).
- **Lignes à réancrer.** RD-0a, RD-0c, RD-3a, RD-3g, L4-guide07, S10-a, S07-a, EXT-F-3, EXT-A-9, et les lignes qui citent `meetings.ts` (A1, A2, A6, E1, E2, E3, RD-1a, RD-2f, RD-2g).
- **Exemple.** L4-guide07 cite `portfolio/service.ts:702-724`. Sur la tête réelle, ces lignes traitent des dépendances ; la charge partagée est en 766-782.

## 1. Vérification par lecture du code de 13 affirmations « oui »
- **Confirmées.**
  - L2.4-f : `tests/integration/bao21-visa-circuit.test.ts:360-376`. Le chemin du registre est faux : il écrit `tests/unit`, le fichier est sous `tests/integration`.
  - L2bis-D7 : `SessionConsole.tsx:127`, et l'e2e `meetings-public-screen.spec.ts:83-104` couvre le bouton, la touche Espace et Échap.
  - L3.6-a : `klibre-kanban-colonnes.spec.ts:91,203`.
  - L4.9-a : `workload.ts:239-260`, et l'e2e `portfolio.spec.ts:116-125`.
  - L2.3-d : `bao14-recette.spec.ts:166`.
  - L2.3-i : `b1-visionneuse.spec.ts:383` (V1 et V2 vues). Cet e2e ne porte que sur le PDF.
  - EXT-D1 et EXT-D3 : `report-budget.ts:25-33,95`.
  - L3.8-c : `ReportsTab.tsx:101-103`, `tests/integration/bao-7-points.test.ts`. Le registre dit `tests/unit`, c'est inexact.
  - L2.4-b : `sm17-obligations.test.ts:90-151`.
  - L4-guide07 : le guide 07 dit « pas repris » ; l'essai `bao5-etape2.test.ts:107` impose le contraire. L'écart est réel.
- **Confirmées, preuve mal citée.**
  - RD-4c : l'arrêt de la capture n'est prouvé que par le code lu (`MeetingRecordingPanel.tsx:92-128`). Les essais `tests/integration/d229-capture-arret.test.ts` et `fin-a-accord-retire.test.ts` existent : les citer.
  - RD-3f : `proposals.spec.ts` ne teste aucun doublon. La bonne preuve est `tests/e2e/w3-3-reunion-assistee.spec.ts:292-345`.
- **Confirmée avec limite à écrire.** L2bis-E9 : la garde ne vaut que pour le même compte, dans la même minute, et elle ignore la pièce jointe (`mail-service.ts:393-397`). Cette limite pèse sur L2bis-E4 (envoi de plusieurs pièces).

## 2. Corrections de lignes existantes
1. **« oui » appuyés sur le code ou le guide seulement.** Il faut un essai, ou bien passer la ligne en « partiel ».
   - RD-3e : guide 09 seulement, sans code ni essai.
   - EXT-A-2 : `phases.ts`, `presets.ts`, aucun essai cité.
   - L3.7-d et S11-b : code seulement.
   - S04-d : code seulement.
   - L2bis-E3 : code et guide seulement.
2. **« Existe : partiel » avec « Nature : déjà couvert »** est contradictoire avec la légende. Lignes en cause : EXT-B5, S07-d, S32-b, S34-a, S34-b, S35-b.
   - EXT-B5 : l'extension B exige d'ouvrir le contenu d'un PV visé après restauration, et la ligne dit elle-même « e2e enchaîné (aucun aujourd'hui) ». Passer en option nouvelle, état ouvert.
   - S07-d : la ligne dépend de S07-b, qui est une anomalie ouverte. État ouvert.
3. **« oui / déjà couvert » avec une taille S** au lieu de « — » : L2.4-f, RD-3f, RD-4c. Mettre « — » et reporter l'essai restant dans une colonne « prochain test », ou bien passer en partiel.
4. **L4-guide07.** « Existe : oui » ne va pas avec la nature « anomalie ». Passer en « partiel » : le décompte des « oui » tombe à 35.
5. **S07-a.** Le lot 1 (L1-A) est vérifié sous Linux (U, I, E) sur `4c6e8bcd8`, d'après `SUIVI.md`. Mettre « déjà couvert (Linux) », avec Windows et la suite complète à rejouer.
6. **Récapitulatif « Écarts entre vues qui ne s'expliquent pas ».**
   - Retirer EXT-A-3 : c'est une trace par nom, pas une divergence entre vues.
   - Retirer S07-a, qui est corrigé.
   - Ajouter L4-guide07 (le guide contredit le code).
7. **L2bis-A3.** « Aucun text/calendar dans src » est faux : `caldav.ts:196,226` en contient. Écrire : « aucune partie text/calendar dans un courriel ; le type n'apparaît que dans les envois CalDAV ».
8. **Fusion RD-2g ← RD-4h.** Le motif ne parle que des notes privées. L'exigence du point 4 « réserver les sources aux personnes habilitées » (audio, transcription, extraits) n'a plus de ligne ; voir l'ajout dans « Réunion à distance ».
9. **Critères incomplets par rapport au texte du mandat.**
   - T-PPTX : ajouter dispositions et polices.
   - L2bis-D4 : ajouter « données du projet » projetées.
   - L2bis-A1 : ajouter rôles et décisions attendues.
   - L2bis-E8 : ajouter la prise de connaissance, distincte de la livraison.
   - RD-2c : ajouter la version du support horodatée.
   - RD-1c : ajouter l'étude d'accès interne et externe, de maintenance, de coût d'exploitation, de matériel, de licences, et « opérable par la DSI ».
   - RD-2 : écarter les échanges privés de la collecte.
   - TI-5 : ajouter la contribution par lien du projet.
   - TI-2 : ajouter « présenter » et « répondre ».
   - TI-Teams : ajouter salle d'attente, PowerPoint Live, partage actif, deux organisations, cycle de vie ACS.
   - TI-Zoom : ajouter le client intégré pour la présence humaine.
   - TI-Meet : noter la fin des points d'accès Media API le 15/01/2027 et la solution commerciale à qualifier.
   - L3.5-d : ajouter « V2 rend le PV obligatoire ; le projet resté en V1 ne l'exige pas ».
   - Situations : S02 (informer le demandeur), S19 (source et date), S22 (avis, puis effet dans le prochain point), S16 (commentaires ciblés, sondage accessible), S01 (fil gardé quand la demande devient projet), S04 (distinguer sponsor, responsable, suppléant, délégataire), S28 (contacts, propriétaire, date de revue), S29 (réouverture tracée).

## 3. Lignes manquantes (exigences du mandat sans ligne)
- **Lot 1 (absent du registre).**
  - Reprendre de `SUIVI.md` : L1-A et L1-B (vérifiés Linux), L1-A2, L1-A3 (D-258 Q2) et L1-B2 (ouverts).
  - Ajouter L1-B3 : le mandat (l.137) demande si le mécanisme de `QuickObjectDialog.tsx` convient au nouvel assistant, avec persistance et concurrence. Aucun verdict n'est consigné ; le fichier n'apparaît que dans les fichiers attribués de la fiche.
- **Lot 2.3.**
  - CORPUS : un jeu fictif représentatif sous `tests/fixtures`. DOCX annoté à tableaux, XLSX à formules, PPTX avec masque, graphique et notes, PDF, et binaires .doc, .xls, .ppt. L2.3-m dit « aucun échantillon ».
  - Un scénario de panne : arrêt pendant l'enregistrement natif.
  - Une vérification d'accès limité : lecteur sans droit d'écriture sur le document. Le mandat exige ces deux contrôles pour chaque lot.
  - Une marque « écart bloquant de recette » sur chaque ligne où Office reste la seule voie : L2.3-e, T-XLSX, T-PPTX, L2bis-B1, B2… Aujourd'hui seule S14-a la porte.
- **Lot 3.5.** Une panne et un accès limité, par exemple un auteur sans droit de publication.
- **Réunion à distance.**
  - « Réserver audio, transcription et extraits aux habilités ; extrait accessible au relecteur habilité » (événements 1 et 5). Existe : partiel, droits `recordings.*` dans `src/core/access/catalog.ts:790+` et `RecordingShares.tsx`.
  - « Brouillon produit depuis les seules contributions écrites quand l'oral est coupé » : RD-4f ne fait que marquer la lacune.
  - « Mesures de recette » : version, matériel, topologie, moteur, délai du brouillon, temps de relecture.
- **Assistant chez un tiers.**
  - TI-DATA : le fournisseur ne reçoit que les données approuvées par l'organisation.
  - TI-Recette : détailler les 10 cas (acceptation, refus, attente non résolue, retrait, report, annulation, deux occurrences de même nom, reconnexion, transcription le lendemain, séance sans trace). Chaque cas renseigne cinq colonnes : ce que le chef peut faire, ce que l'agent reçoit, l'action de l'hôte, les données manquantes, l'édition de CR obtenue.
  - Chronologie de la source : début, suspension, arrêt.
- **Recette finale.** Ajouter RF-1 à RF-5. Seules les étapes 1 (L3.5-d), 2 (S08) et 3 en partie (L3.6-f) sont rattachées.
  - RF-3 : Kanban, puis fiche, liste et chiffre du comité ; PV V1 visé, V2, et version présentée au décideur.
  - RF-4 : fermer et rouvrir ; retrouver décision, données sources et document visé ; deux PC Windows (hors ligne, droits sur les pièces, modifications concurrentes).
  - RF-5 : mesurer ouvertures imposées, ressaisies et divergences.
- **Conditions transverses.**
  - Correspondance avec UC-01 à UC-42. Le mandat l'exige ; seule UC-26 est citée. Il faut une colonne UC ou une table. UC sans aucune ligne : UC-01 (installation Windows), 02, 04, 05, 07, 08, 10, 11, 13, 15, 16, 23, 24 (champ renommé détecté, à appliquer aux nouveaux modèles L2.3-b et c), 36, 37, 38 (extensions), 39, 40, 41 (assistants Projet et Administration), 42.
  - Les hypothèses du premier audit : 358 réussites, PPTX de 4 diapositives relu, 6 comportements de la page publique dans Chrome.
- **Autonomie au-delà des exemples.**
  - P0 : inventaire par profil (chef de projet, suppléant, métier, décideur, prestataire, support). EXT-F-4a ne couvre que 3 profils.
  - P1 : message reçu, puis décision, version de pièce et suite communiquée ; rejoué après coupure et vérifié sur le second poste.
  - P2 GED : le dépôt n'a que WebDAV pour la source de synchronisation (`remote.ts`), rien pour les pièces.
  - Relevé des contournements réels : fichiers temporaires, copier-coller, appels, ouvertures de logiciels. Trois moments : reprise de projet, cycle de comité, passation au support.
  - Matrice des dimensions croisées (phases, méthodes, rôles, canaux, formats, droits, réseau).
  - Indicateur « gestes obligatoires démontrés / dénominateur », et âge des propositions en attente.
- **Épreuves de bout en bout.** Ajouter EBE-1 à EBE-4.
  - EBE-1 : dossier fournisseur par courriel, arbitrage, avenant et planning, mise en production, facture partielle, réserve support.
  - EBE-2 : suspension, suppléance, migration sélective, reprise.
  - EBE-3 : COPIL du partenaire. S18 l'approche sans l'enchaîner.
  - EBE-4 : clôture, bénéfice différé, leçon réutilisée sur une autre méthode. S30 et EXT-E4 sont séparés.
- **Questions.** Q1 et Q11 sont citées mais aucune liste de questions n'existe dans le registre, la fiche ou le suivi.

## 4. Structure du registre (exigences de forme du mandat)
- **Colonnes à ajouter.** Le mandat exige « preuve, variante, responsable et prochain test pour chaque point ouvert ». Ajouter « Variante », « Responsable », « Prochain test » et « Priorité » (fréquence, impact, rupture, perte, coût). Ajouter aussi « Acteur » et « Source de vérité ».
- **Niveau de preuve.** Marquer chaque preuve avec la légende de `SUIVI.md` : L code lu, U unitaire, I intégration, E essai d'écran, W Windows, H recette humaine. Aujourd'hui, code lu et essais sont mêlés.
- **Sortie externe.** Séparer la sortie imposée de l'export volontaire et du service de fond autorisé (exigence de la recette Tablettes). Exemple : L3.8-f mêle aujourd'hui les deux.

## 5. Recherche dans les branches non intégrées
Recherche dans le code de toutes les branches (632 références) des motifs webvtt, display-removed, releve_decisions, statusColumns, simulateSharedWorkload, saveNativeVersion et requestDecision : aucun résultat. Ces « non » ne sont pas contredits par une branche.
