> **PÉRIMÉ (SM-34, audit §57 A-1)** : ce suivi date de la phase 0 (2026-11-04) et ne dit plus l'état du produit. L'état réel est `docs/STATUS.md`, les décisions D-190 à D-211 et `docs/studio/RECETTE_FINALE.md`. Les « à faire » et « Aucun lot SM livré » ci-dessous ne valent plus.

> **Version 2 (2026-11-04), après les réponses du propriétaire (D-139, qui priment sur tout) et la passe SM-01.** Verdict de cohérence : `docs/studio/phase0/COHERENCE_V2.md`. Légende et repères : voir ci-dessous.
> **[D]** décision du propriétaire, citée · **[V]** vérifié (lu ou exécuté) · **[H]** hypothèse réversible (§50), dont tous les montants · **[P]** proposition ou choix/lecture d'ORCH, annoncé, réversible, jamais une décision du propriétaire · **[O]** point ouvert.
> Repères de l'arbitrage (`docs/studio/phase0/ARBITRAGE.md`) : `ARB-I-xx` (décisions), `ARB-E-xx` (éléments, preuves), `ARB-R-xx` (réponses, règles d'ORCH) ; « R-xx » seul : réponse du propriétaire du registre. « E09 », « E01b » : écrans du parcours.

# Studio de méthodes — journal de développement

Base `ab4c4d64`, relue à `ec73877` (code à `e70d7d68`, `src/` inchangé depuis). Au 2026-11-04 ; tenu par ORCH à chaque intégration (§51).

En mots simples : le logiciel n'a pas changé. Vos réponses sont inscrites (D-139, D-145) ; aucune version n'est installée chez vous : le premier essai sous Windows est une installation neuve, plus aucune ligne de fait à poser.

## 1. Terminé
- Phase 0 : inventaire, sondes, 15 licences, audit des paquets [V] ; six documents, arbitrage ; relectures du 2026-11-03.
- Aucun lot SM livré ; `src/` du Studio inchangé [V].

## 2. En cours
- SM-01 (cette passe) : D-139 intégré, B3 réglé, légende et repères uniques, matrice §11. Verdict : `COHERENCE_V2.md`.
- Étape E du §59 (SM-03) : **PARTIELLE** tant que `docs/studio/maquette/studio-maquette.html` n'est pas relue par une personne.
- Hors Studio : F3D actif (:248) ; SM-04, 06, 11, 13, 17, 19, 20, 26 passent après lui. CAL-a actif, sans fichier commun ; CAL-b libre (D-138). STU (:92), UC08 (:89), G (:64) « actifs » à l'arrêt : SM-01.

## 3. À faire
- Peut partir [P] : SM-01, SM-02 ; SM-03 après SM-01 (dépend de lui pour E09) ; SM-05 ; SM-37 (étude, vague 0) ; CORR-MIGRATIONS-FIGEES et MAJ-DEPENDANCES-SECURITE. SM-04, 06, 07 après F3D ; SM-08 après uc08-LST.
- Vagues : SM-31, 32, 36 en 6 avec SM-27 ; SM-38 en 7, après SM-37 ; SM-33 inchangé.
- Files du registre [P] :
  - `core/**` (942) : F3D → SM-04 → 06 → 07 → 11 → 13 → 14 → 17 → 26 ; SM-28, SM-33 au moment A. Écrans et `studio/packs.ts` (943) : SM-04 → 09 → 11 → 12 → 13 → 16 → 18 → 19 → 24 → 27 → 29.
  - `DraftEditor.tsx` (944) : SM-09 → 10 → 11 → 23 → 27 → 29 ; `PublishDialog.tsx` : SM-10 → 11 → 16. `documents/service.ts` (937) : F3D → SM-19.
  - `PhasesTab`, `ClosurePanel` (948) : SM-14 → 17 → 20 → 22. `NewProjectWizard`, `MigrationPanel` (949) : SM-12 → 22 → 26.
  - `access/service.ts` (934) : attente : uc08-LST, FIP-a, RO-2, T1a, T1c, T1g-n, FIP-b (si elle le touche), T2a, sd-T4 ; LIRE, HIST, PIL-V2 intégrés. SM-08 après leur sort.

## 4. Décisions prises
**[D] du propriétaire**
- D-139 (2026-11-04), réponses aux 8 questions, une ligne chacune :
  - Q-FORMAT : nouvelle forme acceptée ; sans nouvelle fonction, l'ancienne reste ; copie automatique avant la mise à jour de la base (`backup/index.ts`).
  - Q-VALIDATIONS : « obligatoire » = « bloquant » ; deux niveaux (« pour information », « obligatoire ») ; exception justifiée = réglage du point.
  - Q-FOURNI : seul un document réussi compte ; réunion attendue = tenue.
  - Q-RETROACTIF : garder le passé ; rappel au prochain point.
  - Q-MIGRATION : prévenir ; par élément nouveau, « À compléter » ou « Non applicable : projet géré sous la version ‹x.y.z› », validé ; jamais de « sans objet » automatique (suite : D-145).
  - Méthodes : aucune méthode interne ni mention d'organisation livrée ; méthodes de référence, dans l'ordre PRINCE2 7, PMBOK 8, Scrum, Kanban, Cycle en V, AgilePM, ITIL, SAFe, MSP, MoP.
  - Q-MOT : « Statut » (carte) ; « État » (colonne des versions).
  - Q-RELAIS : reprendre le projet avec avertissement ; ARB-R-21 devient [D] ; critère (6) de SM-04 libéré.
- D-145 (2026-11-04) : « non applicable » validé par le Responsable de projet (Administrateur à défaut), réversible, compté fait à la clôture ; étape « à compléter » avant l'étape en cours rattrapée sans retour ; dix méthodes visibles d'office, « Agile itératif » et « Hybride » gardées, textes avec nos mots, sources citées ; durées au choix de chaque méthode ; aucune version installée.
- D-133 : « une méthode est une donnée » ; ne rien supprimer ; arbitrage avant toute décision difficilement réversible (§50). D-132 (2) : jours de travail ; D-136 (3) : versions publiées en jours du calendrier.
- D-64 (1) : Kanban « Archiver » ; D-66, D-69 : le Kanban n'avance jamais le projet. D-60 (14), D-114 : lecture partielle. D-61 : relais par paquet. D-63 : ORCH lance tout chantier prêt sans chevauchement, jamais décision métier ni de sécurité. D-31 : tout compte actif crée un projet. REV-ST-1, REV-ST-2 (« Réglable, par défaut selon les recommandations »), REV-ST-3 (b), Q-STU-1, Q-STU-6. CLAUDE.md : rien d'obligatoire en réseau, cloud ou IA.

**[P] choix d'ORCH, réversibles, annoncés** : brouillon archivé (ARB-I-06) ; « Archiver / Restaurer » ; méthode vide bloquante (ARB-R-29) ; bouton de publication (ARB-I-11) ; garde provisoire de SM-06 jusqu'à SM-26 (ARB-I-05) ; étape validée jamais rouverte (ARB-I-04) ; corbeille hors des comptes ; bornes ×3 (ARB-I-19) ; pas d'enregistrement automatique (ARB-R-17) ; projet en deux temps (ARB-R-05) ; présences en option (ARB-R-30) ; trois règles jointes à Q-VALIDATIONS (document d'une étape sans point rappelé sans bloquer ; question rendue obligatoire demandée au point suivant ; « obligatoire » l'emporte) ; versions à trois nombres (« 1.0.0 ») ; « règle de la méthode », « documents », « Bilan », « exception justifiée » ; « Exporter » gardé en lecture seule (`studio.exportPack`), « Importer » avec `studio.importPack` seulement ; fichier du projet au format 2 ; livrable 21 remplacé par « méthodes de référence » (à confirmer).

**Reportés [P]** : « Rétablir l'étape » (ARB-I-12) ; conditions d'entrée (ARB-R-15) ; mode graphique (§20) ; méthode par défaut réglable (ARB-R-19, `builtin.simple` reste) ; import depuis un document (§14).

**Écarts au §22 [P], écrits** : « document sans modèle associé » non compté (une première version n'a jamais de modèle, `documents/service.ts:1006-1008`) ; « aucune validation » compté étape par étape. Même texte dans TARGET §5.6 et SM-24.

## 5. Hypothèses et points ouverts
- [H] **37 lots**, 783 à 1 329 $ (SM-28, SM-38 conditionnels) ; SM-35 facultatif 12 à 20 $ ; hors Studio 4–8 et 6–15 $. Chemin critique SM-01 → 03 → 09 → 10 → 11 → 13 → 14 → 17 → 20 → 22 → 26 → 27 → 29 → 34 : 402 à 644 $ ; SM-31, 32, 36, 37, 38 parallèles.
- [O] Demandes au coordinateur (fiche SM-01) : amendement de l'engagement de D-133 si des lots partent avant SM-01 terminé ; stockage de Q-MIGRATION (SM-26) ; unité par défaut d'une copie de v1 [P] « jours du calendrier » ; étude du §8 : lot ou report.
- [O] Sources des méthodes de référence : aucune page d'éditeur ouverte (ARBITRAGE).

## 6. Risques
- Contrat v2 révisable jusqu'à SM-34 (ARB-R-11), avec le marqueur d'unité des durées (SM-33).
- « Étape » : 158 fichiers de `src`, 411 d'essais (ARB-R-07).
- uc08-LST (`abc36fbd`, +113/−10 sur `access/service.ts`, +519/−73 sur 6 fichiers ; tête `d705ade1`) non relue.
- Ne pas toucher `canonicalJson` (`canonical.ts:6-16`) : l'empreinte d'une version portant `__proto__` changerait.
- Moment A : CAL-g contre SM-07, 08 ; CAL-i contre SM-11, 13 ; SM-33 après CAL-b, CAL-c.
- Méthodes de référence : marques, licences ; SM-38 attend l'étude SM-37. Rien sous Windows.

## 7. Dette technique
- `deleteDraft` efface (`methods.ts:332-339`) ; `record()` sans schéma (`:114-133`) ; schéma v1 : 12 fichiers, 19 appels (ARB-I-14) ; `valueOf` lit les clés héritées (`conditions.ts:124-129`).
- « Étapes » = états d'une carte (`mots-methodes.ts:54`) ; « dérogation » une fois (`remote-history.tsx:139`) ; seule borne : 10 Mio (`api/common.ts:48`).

## 8. Tests
- `npm run verify` s'arrête ici à `formats-matrix` (D-134) : e2e à part. Dernier e2e complet : 456 réussis (D-138) [V lu].
- Studio : 15 specs e2e, 9 autres ouvrent l'éditeur ; « Publier définitivement… » : 15 e2e, 1 unit-web. QUATRE unit-web lisent les sources (`?raw`) : `e-methode-publication` (SM-10, 11), `-assistant` (SM-11, 25), `-essai-ecran` (SM-23), `-mots` (tous les fichiers de `features/studio`, `core/studio`, `:17-25`).
- Sondes compilées par `typecheck`. SM-02 remplit : référence des 19 méthodes (§38), un seul point, 2 seuils du §33, « essai → lot », relevé d'accessibilité.

## 9. Problèmes connus
**a) Produit [V]**
- P1, R1, R2 (`canClose` faux ; `core/phases.ts:358-361`) ; étape validée rouverte ; M1 : SM-06, puis SM-26.
- P3 publiable ; plantage à 2 000 niveaux ; `filled('constructor')` ; blocs invalides importés : SM-04. Lectures qui écrivent (`phases.overview`, `closureOverview`, `portfolio/service.ts:493`), corbeille comptée : SM-07.
- `all_items`, `min_items` comptent des éléments non lus (`domain/phases.ts:48`, `:60`), « Utilisée par N projets » (`access/service.ts:155`) : écart à D-60 (14), SM-08.
- `verify.ts:315` : SM-11. STU-5 b : SM-19. Fichier du projet refusé entre versions (`verify.ts:343-344`) : reste au format 2.
- `npm audit` : 29 failles au rejeu, 0 critique, 4 hautes (electron, zod, vite, undici) ; devDependencies sauf `pdfjs-dist`. 3 migrations non figées : CORR.

**b) Documents et maquette** : déjà corrigés avant SM-01 [V] : Test A compté 7, « aménagement » absent, méthode vide bloquante. Réglés par SM-01 (`COHERENCE_V2.md`) : B3, doctype, charset, export en lecture seule, import sans droit, versions à trois nombres, E16 sans copie promise.

## 10. Prochain chantier
SM-01 (ORCH) : `COHERENCE_V2.md`, registre, uc08-LST, demandes au coordinateur, ligne ARB-E-05. En parallèle : SM-02, SM-05, SM-37, CORR, MAJ ; SM-03 après SM-01.

## 11. Matrice de traçabilité (§53)
Une ligne par paragraphe (sous-lignes .a, .b). « smNN » : essai du lot SM-NN.

| Id | Exigence | Lot(s) | Essai | État |
|---|---|---|---|---|
| B-§01 | Méthode = donnée, rien en dur | SM-04, 13 | sm02-reference | à faire |
| B-§02 | Non informaticien, sans jargon | SM-27, 29, 34 | e-methode-mots, SM-34 | à faire |
| B-§03 | Simple par défaut, progressif | SM-09, 29 | Test A (SM-30) | à faire |
| B-§04 | Vocabulaire français simple | SM-27 | e-methode-mots | à faire |
| B-§05 | Comprendre avant de coder | Phase 0, SM-01 | COHERENCE_V2 | en vigueur |
| B-§06 | Inventaire, cartographie, dette | Phase 0, SM-02 | CURRENT_STATE | partiel (SM-02) |
| B-§07.a | Méthode : id, état, version | SM-11, 13 | sm11, sm13 | à faire |
| B-§07.b | Étapes, couleur ; conditions d'entrée | SM-09, 14 | e2e frise ; entrée reportée (ARB-R-15) | partiel |
| B-§07.c | Points : « pour information » / « obligatoire » ([D]) | SM-14 | sm14 | à faire |
| B-§07.d | Documents, catégorie, modèle | SM-17, 19 | sm17, sm19 | à faire |
| B-§07.e | Réunions, rôles, obligation | SM-20 | sm20 | à faire |
| B-§07.f | Criticité facultative | SM-15 | sm15 | à faire |
| B-§07.g | Règles conditionnelles | SM-22 | sm22 | à faire |
| B-§07.h | Champs de projet | SM-22, 15 | sm22 | à faire |
| B-§07.i | Version publiée immuable | SM-11, 13 | sm11 | partiel |
| B-§08 | Étude des solutions existantes | aucun | tableau [H] v0 | partiel ; reporté, raison : aucun composant adopté ; demande au coordinateur |
| B-§09 | Licences des composants adoptés | SM-01, MAJ, SM-31 à 38 | `check-licenses.mjs` | en vigueur |
| B-§10 | Couches Studio → définition → moteur | SM-13, 26 | TARGET | partiel |
| B-§11 | Modèle générique, `schemaVersion` ≠ `methodVersion` | SM-13, 28 | sm13 | à faire |
| B-§12 | Identifiants stables | SM-13, 09 | sm13 (renommage) | à faire |
| B-§13 | Galerie et ses actions | SM-12, 11 | e2e galerie | à faire |
| B-§14.a | Quatre chemins | SM-12, 25, 18 | e2e SM-12 | à faire |
| B-§14.b | Import depuis un document | aucun | — | reporté (aucun format ; extraction approximative ou par IA) |
| B-§15 | Assistant, jamais publié seul | SM-25 | e-methode-assistant | à faire |
| B-§16 | Frise de l'éditeur | SM-09 | e2e SM-09 | à faire |
| B-§17 | Panneau d'étape, « Plus d'options » | SM-09, 14, 17, 20 | e2e SM-09 | à faire |
| B-§18 | Règles en phrases, ET / OU | SM-22 | sm22 | à faire |
| B-§19 | Bibliothèque de règles | SM-22 | sm22 | à faire |
| B-§20 | Mode graphique | aucun | — | reporté (après les parcours simples, ARB-R-24) |
| B-§21 | Essayer ma méthode, comparer | SM-23 | e-methode-essai | à faire |
| B-§22.a | Contrôles bloquants (liste SM-24) | SM-24, 19, 22 | sm24 | à faire |
| B-§22.b | Avertissements ; écarts écrits (§4) | SM-24 | sm24 | partiel (écrit) |
| B-§22.c | Problèmes cliquables, « b bloquant, v à vérifier » | SM-10 | sm10 | à faire |
| B-§23 | États Brouillon, Publiée, Archivée | SM-11 | sm11 | à faire |
| B-§24 | Projet garde sa version | SM-13, 26 | A reste 1.0.0 après 1.1.0 (SM-30) | à faire |
| B-§25 | Migration volontaire (D-145) | SM-16, 26 | sm26 | à faire |
| B-§26 | Retour à une ancienne version | SM-11, 12 | sm11 | à faire |
| B-§27 | Import / export portable | SM-18 | sm18 | à faire |
| B-§28 | Sécurité, moteur contrôlé | SM-04, 18, 22, 34 | sm04, audit | à faire |
| B-§29 | Intégrité côté métier | SM-04, 24 | sm04 | à faire |
| B-§30 | Sauvegarde, restauration | SM-21 | sm21-restauration-studio | à faire |
| B-§31 | Accessibilité | SM-29, 02 | relevé SM-02, e2e SM-29 | à faire |
| B-§32 | Petit écran, grande résolution | SM-29, 02 | 1024×640, 1366×768 | à faire |
| B-§33 | Performance, gros jeu | SM-02, 29 | studio-performance | à faire |
| B-§34 | Plan en lots | SM-01 | PLAN §2 | en vigueur |
| B-§35 | Déroulé d'un lot | chaque lot | PLAN §3.1 | en vigueur |
| B-§36 | Tests unitaires de la logique | chaque lot | essai par critère | à faire |
| B-§37 | Intégration Studio → projet | SM-30 | sm30-chaine-studio-projet | à faire |
| B-§38 | Non-régression : 19 méthodes fournies | SM-02, 31, 32, 36 | sm02-reference | à faire |
| B-§39 | Recette en 20 étapes | SM-30 | sm30-recette-principale | à faire |
| B-§40 | Robustesse | SM-04, 13, 18, 21, 22 | sm04, sm21 | à faire |
| B-§41 | Méthodes de référence (D-139, D-145) | SM-31, 32, 36, 37, 38 | sm02-reference | à faire |
| B-§42 | Documentation | SM-34 | critère (5) | à faire |
| B-§43 | Préparation de la release | SM-34, CORR, MAJ | critère (2) | à faire |
| B-§44 | Retour arrière | SM-21, 34 | migration forcée à échouer | à faire |
| B-§45 | Checklist de recette | SM-34 | critère (6) | à faire |
| B-§46 | Mise en production | SM-34, CORR, MAJ | critère (1), audit | à faire |
| B-§47 | Journal technique | SM-05 et lots (J) | injection rejouée | à faire |
| B-§48 | Tests A à F | SM-09 (B), 22 (C), 23 (D), 10 et 24 (E), 30 (F, A), 11 (F) | sm30 | à faire |
| B-§49 | Interdits | chaque lot | revue §56 | en vigueur |
| B-§50 | Hypothèses, arbitrage | tous | ARBITRAGE ; [H] | en vigueur |
| B-§51 | Journal STATUS | ORCH | ce fichier | en vigueur |
| B-§52 | ARCHITECTURE à jour | chaque lot | réécriture | en vigueur |
| B-§53 | Traçabilité | SM-01 | ce tableau | en vigueur |
| B-§54 | Git : lots limités | chaque lot | `check-overlaps` (CTRL-5) | en vigueur |
| B-§55 | Qualité du code | chaque lot | typecheck, lint | en vigueur |
| B-§56 | Revue après chaque lot | chaque lot | fiche du lot | en vigueur |
| B-§57 | Audit final indépendant | SM-34 | critère (7) | à faire |
| B-§58 | 30 livrables (21 : méthodes de référence [P]) | tous, SM-34 | cette matrice | à faire |
| B-§59 | Étapes A à E cohérentes | Phase 0, SM-01, 03 | COHERENCE_V2 ; maquette | partiel (E) |
| B-§60 | Parcours final | SM-30 | sm30-recette-principale | à faire |
| B-§61 | Rien de simulé | chaque lot | exécution réelle | en vigueur |
| B-§62 | Priorité : données d'abord | chaque lot | revue §56 | en vigueur |
| B-§63 | État des lieux réel | Phase 0 | CURRENT_STATE | en vigueur |
| B-RC | Droits du Studio face à RC-16 / RC-2 | aucun | — | reporté (révision générale hors Studio) |

## 12. Journal des mises à jour
- 2026-11-03 : création, relectures.
- 2026-11-04 : D-139, lots SM-31, 32, 36, 37, 38, matrice refaite, B3 (SM-01).

## 13. Mesures et relevés de départ (SM-02, avant tout changement du moteur)
**Poste, date, tête** [V exécuté] : conteneur Linux 6.18 x86_64, 4 cœurs Xeon 2,1 GHz, 16 Go, Node 22.23.4, Electron 44.7.0 sous xvfb ; 2026-11-04 ; tête `9b17250` (`scr-integration`) plus les essais SM-02, `src/` inchangé. Deux passages, valeurs en ms « passage 1 / 2 ». Rien sous Windows, rien vu par une personne. Banc : `tests/qualite/studio-performance.spec.ts`, jeu `tests/fixtures/studio-volumineuse.ts` (§33 : 30 étapes, 200 livrables, 100 règles, 50 réunions ; ×3 : 90, 600, 300, 150).

| Médiane | ×1 | ×3 (modules à 50) | ×3 complet |
|---|---|---|---|
| Noyau : validation / simulation | 23 / 30 · 3 / 4 | 56 / 60 · 9 / 9 | 57 / 60 · 9 / 10 |
| API « valider » (aller-retour) | 208 / 213 | 457 / 528 | 564 / 518 |
| API « importer » (1 essai) | 744 / 490 | 1 424 / 1 037 | 1 430 / 1 037 |
| Éditeur : copie ouverte, validée, simulée (1 essai) | 531 / 404 | 512 / 537 | 513 / 531 |
| Onglet « Simulation » (1 essai) | 68 / 53 | 55 / 57 | 64 / 65 |
| Projet de 200 éléments ouvert | 113 / 131 | 103 / 111 | 102 / 96 |

Page « Méthodes » : 61 / 59 avec les 11 versions fournies seules, 66 / 69 avec les trois jeux en plus (14). « Essayer ma méthode » ×1 : 83 / 52. **Seuils [H]** : le plan n'en fixe pas ; proposés à ORCH, environ 5 fois la mesure : page « Méthodes » ≤ 0,5 s ; grosse méthode ouverte ≤ 2 s (×1) et ≤ 3 s (×3) ; validation par l'API ≤ 1 s (×1) et ≤ 2,5 s (×3) ; projet ouvert ≤ 0,7 s. La galerie de 30 méthodes (SM-12, ≤ 1 s) n'existe pas encore : non mesurée.
**Constat [V]** : le ×3 complet dépasse deux plafonds actuels des blocs de modules, 50 types de réunion et 50 éléments de départ : l'import l'accepte, la validation du noyau aussi, mais son brouillon affiche 2 erreurs bloquantes (« Cinquante éléments de départ au plus. », « Too big: expected array to have <=50 items »). SM-04 pose les bornes ×3 (ARB-I-19) ; le jeu « modules à 50 » sert de mesure sans cette limite.

**Essai → lot [P]** (lots tirés du plan et de l'en-tête de chaque essai ; à confirmer par ORCH) :

| Essai | Lot(s) qui le changent ou le relancent |
|---|---|
| `sm02-reference` + `ECARTS.md` | SM-04 (7), SM-13 (parité), SM-31, 32, 36 (lignes d'ajout) |
| `sm02-impasses` (P1, R1, R2) | SM-06 les inverse ; SM-26 définitif |
| `sm02-espace-reference` | SM-11 (`core.0014`), SM-21 |
| `builtin-frozen`, `stu-bibliotheque`, `migrations-frozen` | SM-11, SM-13, SM-31, 32, 36 |
| `e-methode-publication` (`?raw`), `studio`, `studio-2`, `studio-garde-sortie` (e2e) | SM-10, SM-11 |
| `e-methode-assistant` (`?raw`) et son e2e | SM-11, SM-25 |
| `e-methode-essai-ecran` (`?raw`), `e-methode-essai-parite`, `e-methode-essai` (e2e) | SM-23 |
| `e-methode-mots` (`?raw`, tout `features/studio` et `core/studio`) | tout lot d'écran neuf ; SM-27 |
| `phases`, `stu-jalons`, `phase-roles`, `m1-mots-refus`, `milestone-suggestion` (e2e) | SM-06, 09, 14, 17, 20, 22, 26 ; SM-33 (dernier) |
| `stu-migration-copie`, `method-deprecation`, `stu-brouillon-conflit` (e2e) | SM-26 ; SM-11 ; SM-11 |
| `packs`, `stu-partage-import` (e2e), `packs.test` | SM-18 |
| `stu-depart` (e2e) | SM-24 |
| `dashboard`, `project-form`, `transition-scope`, `view-columns`, `workflow-models` (e2e) | SM-13 (lecteur unique), SM-09 |
| `ux-gains-rapides`, `ux-garde-sortie`, `ux-personnalisation`, `pil-champ-personne` (e2e) | SM-27, SM-29 |
| `f1a-classement-tables`, `recovery-fields.ts`, `catalog.ts`, plafond d'`access.test.ts` | SM-11, 14, 17, 26 ; SM-04 |

**Accessibilité et petit écran, état actuel [V exécuté]** (test « studio-accessibilite » du même fichier ; Electron réel ; 4 écrans : page « Méthodes », éditeur « Général », éditeur « Phases », « Essayer ma méthode » ; l'instrument détecte un texte pâle et un bouton sans focus posés exprès) : clavier, 60 appuis sur Tab : 58, 29, 31 et 5 contrôles distincts atteints, focus jamais perdu, **aucun contrôle sans indicateur de focus** ; la fenêtre « Essayer ma méthode » garde le focus, Échap la ferme et rend le focus à son bouton. Contraste AA : **0 texte sous le seuil** sur 191, 114, 127 et 173. 1366×768 et 1024×640 : aucun défilement horizontal ; seule la fenêtre « Essayer ma méthode » a, à 1024×640, 3 contrôles dont le bord dépasse (liste « Type », liste « Priorité », « Ajouter la carte »). Zoom 200 % (632×400 utiles) : aucun défilement horizontal, 6 contrôles de cette fenêtre dépassent. **Non couvert** : lecteur d'écran, flèches de la liste d'onglets, contraste des icônes et bordures, défilement vertical, lecture par une personne.
