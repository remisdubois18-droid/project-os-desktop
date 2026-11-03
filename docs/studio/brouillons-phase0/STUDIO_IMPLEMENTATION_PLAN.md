> **BROUILLON v0 de la Phase 0 (2026-11-03), NON VALIDÉ.** Contrôle final de cohérence : **non atteinte** (3 incohérences bloquantes, une vingtaine d'importantes, maquette non produite). Document conservé pour la passe de mise en cohérence ; ne pas s'en servir pour construire. Version de référence à venir dans `docs/studio/`.

# Plan de développement du Studio de méthodes (Phase 0, étape D)

Mission du propriétaire : `docs/studio/MISSION_STUDIO.md`, §59 étape D. Contenu exigé : §34, §35, §36 à §46, §51 à §53, §56 et §58. Décision de lancement : D-133 (`docs/DECISIONS.md:141`).

- **Version.** C'est la deuxième version du plan. Elle corrige la première d'après quatre relectures adversariales : vérité du code, couverture et cohérence, règles du propriétaire, faisabilité et découpage. Le §0 liste les corrections. L'annexe A dit ce que j'ai relu ou exécuté pour les faire.
- **Base.** Branche `claude/scr-integration`, tête **`eecede93`** [V exécuté].
  - Le contexte annonce `2b7d6f00`. La tête en descend par `81a2546e` (D-133), `ea72dbcd`, `db5c93b3` (D-134) et `eecede93` (D-135).
  - Entre `81a2546e` et `eecede93`, aucun fichier du Studio ni du moteur de méthodes n'a changé (`git diff --stat`, 57 fichiers, relevé de la première version) [V].
- **Entrées.**
  - L'état actuel (B), l'architecture cible (C) et le parcours (E), avec leurs relectures.
  - Le registre, la procédure de contrôle des chevauchements, les fiches CAL et F3D (non suivies) et la fiche CORR-T12-REPRISE.
  - Les branches non intégrées (`git branch -a`), dont `claude/chantier-uc08-visibilite`.
- **Lecture seule.** Je n'ai créé ni modifié aucun fichier du dépôt. Un seul script de calcul des sommes a été écrit hors du dépôt, sous `…/scratchpad/studio-phase0/plan-corr/`. `git status --porcelain` montre, avant comme après, deux fiches non suivies déjà présentes : `docs/chantiers/CAL-JOURS-DE-TRAVAIL.md` et `docs/chantiers/F3D-RETOUR-LECTURE-SEULE.md`.
- **Nature du document.** C'est un plan : rien n'est construit. Les montants en dollars sont des hypothèses non calibrées, probablement basses.

**Légende**

| Marque | Sens |
|---|---|
| **[V]** | Vérifié. « lu » : lu dans le code sur `eecede93`. « exécuté » : commande lancée. « par la relecture » : mesure faite par une relecture adversariale, non relancée ici. |
| **[D]** | Décision du propriétaire (citée). |
| **[H]** | Hypothèse (§50 : mineure, réversible, prise pour avancer). |
| **[P]** | Proposition. Rien n'est appliqué. |
| **[O]** | Point ouvert. |

---

## 0. Corrections de cette version

| # | Problème relevé par les relectures | Correction | Où |
|---|---|---|---|
| 1 | P1 n'était qu'un cas parmi d'autres : toute étape non passée placée derrière l'étape courante devient inatteignable | Défaut requalifié en trois cas, plus la réouverture d'une étape passée. `planMethodMigration` reçoit l'état des lignes de phases. Les sondes R1 et R2 deviennent des essais. La question « Migration » couvre les trois cas. | SM-02, SM-21, §7 |
| 2 | Les bornes (cible §4.8) refusent « 10 fois le jeu du §33 » que SM-01 devait accepter | Multiplicateur 3 proposé, fixé une seule fois. Critère 3 de SM-01 scindé : parties v1 en SM-01, objets v2 en SM-08, qui étend le générateur. | §3.6, SM-01, SM-08 |
| 3 | L'identifiant universel et la filiation étaient des champs v2 : soit toute copie passait en v2, soit les collisions par uid ne marchaient pas | uid et filiation sortis de la définition : colonnes de `method_versions` et `lineage` de l'enveloppe. La v1 reste intacte. Règle de collision écrite pour une méthode sans uid. | SM-08, SM-14 |
| 4 | Les files « une tranche à la fois » du registre étaient ignorées (`core/**`, `access/service.ts`, `recovery-fields.ts`, `DraftEditor.tsx`, `catalog.ts`) | Ajout du §3.7. Vagues refaites : la file du noyau rend SM-01 → SM-02 → SM-03 → SM-06 → SM-08… séquentiels. SM-12 sort de cette file. | §3.7, §5 |
| 5 | Une implémentation concurrente non relue (uc08-LST) vise le même fichier que SM-03 | Son sort est décidé avant le moment A de SM-03. SM-03 est réduit en conséquence, ou la fonction lui est transférée. | SM-00a, SM-03 |
| 6 | `milestone_decisions.point_id` serait jugé « hostile » par la vérification du fichier du projet | Colonne nommée `point_key`. Règle de l'aller-retour « donner, puis reprendre » pour toute colonne neuve. Essais ajoutés. | §3.3, SM-10, SM-13, SM-21 |
| 7 | SM-08 oubliait des consommateurs du schéma v1 strict (risques, finance, copie L5-3, packs, extensions) | Inventaire au moment A, fichiers ajoutés, constante distincte, essai « aucun appel hors du lecteur » | SM-08 |
| 8 | Le contrat v2 était figé avant des réponses qui le fixent | SM-08 est bloqué aussi par « Validations ». Le format v2 reste provisoire jusqu'à SM-25. Ajout de SM-08b (révision) et de SM-24a (écart DSI). | SM-08, SM-08b, SM-24a |
| 9 | Des lots « parallèles » partageaient `DraftEditor.tsx` ; la liste de fichiers de SM-06 était incomplète | SM-07 extrait la fenêtre de publication. SM-06 passe après SM-07. SM-01 ne touche plus aucun écran. Listes complétées. | SM-01, SM-06, SM-07, §5.1 |
| 10 | Les nombres étaient faux (lots, totaux, chemin critique) | Recalculés par script | §1, §5 |
| 11 | La question « Durées » attribuait les jours calendaires au propriétaire (R-11) et était orientée | Question réécrite. Formules en jours de travail ajoutées (question laissée par CAL). | §7, SM-26, questions |
| 12 | Archiver un brouillon gardait sa place clé@version (refus, numérotation, import, `.posprojet`) | Table d'archive qui libère la place. `createDraft` reçoit une définition, ce qui supprime les effacements techniques. Message de `verify.ts:315` corrigé. | SM-06 |
| 13 | La justification de performance (756 ms) contredisait la mesure | Un jalon coûte environ 24 ms [H]. La recherche par clé n'est faite que si la mesure dépasse le seuil. | §3.6, SM-10 |
| 14 | La non-régression se limitait aux 15 e2e qui portent le nom du Studio | SM-00b relève les e2e touchés et attribue chaque spec à un lot. Critère : « mêmes parcours, sélecteurs mis à jour ». | §3.2, SM-00b, lots d'écran |
| 15 | D-60 (14) était sous-évaluée | SM-03 traite `detail`, `ok` et la corbeille. SM-13 traite « N sur M fournis ». | SM-03, SM-13 |
| 16 | La création du projet en une transaction franchissait la frontière du module des réunions | Crochet déclaré au contrat, contrôle de droit par élément, repli écrit | SM-08, SM-13 |
| 17 | « Étape tient dans une seule constante » est faux | H-P4 retirée. Ajout de SM-27. | SM-05, SM-27 |
| 18 | « Durées » : la cible disait « pas ici », le plan disait SM-26 | SM-26 en est responsable (à reporter dans C) | SM-26 |
| 19 | Test A : la case de confirmation était oubliée et le seuil était assoupli | Seuil « moins de 10 ». La confirmation passe dans le bouton de publication. « Créer et essayer ma méthode » est dans SM-20. La preuve humaine tranche. | SM-07, SM-20, §10 |
| 20 | La maquette du §59 E n'était pas produite | Ajout de SM-00c. Le contrôle de cohérence des quatre documents est exigé avant SM-05 et SM-08. | SM-00a, SM-00c |
| 21 | « Comparer les deux » (§39, étape 16) était lu de deux façons | Les deux lectures sont couvertes : versions (SM-12) et projets (SM-21) | §9 |
| 22 | Le modèle de document et la catégorie d'un livrable n'avaient pas de lot | Catégorie dans SM-13, modèle dans SM-13b | SM-13, SM-13b |
| 23 | Couleur, conditions d'entrée, « Rétablir l'étape », identifiants de transition, méthode par défaut, marqueur de bloc | Chacun est rattaché à un lot ou reporté avec sa raison | §2.2 |
| 24 | Une méthode publiable pouvait être impossible à réimporter | Critère d'aller-retour au plafond | SM-01 |
| 25 | La garde JSON refusait `category`, propriété de chaque état | Garde JSON et clés de champ séparées. Essai ajouté. | SM-01 |
| 26 | `sync()` et le portefeuille | Points d'écriture alignés, fonction pure partagée, critère étendu au portefeuille | SM-03 |
| 27 | Les études §8-§9 et les sondes restaient hors du dépôt | SM-00a les range. SM-00b reprend `perf.ts`. | SM-00a, SM-00b |
| 28 | « Au moins X » dans un brouillon | Intention à stocker (cible), sinon constat | SM-11, SM-17, SM-19 |
| 29 | La nouvelle barre de publication aurait bloqué le relais d'un projet déjà échangé | Fichier du projet accepté et signalé, jamais bloqué | SM-01 |
| 30 | « Archiver » posé en question alors que la réponse était appliquée | Question retirée : application de la mission (§4, §23) et de D-64 (1) | SM-06, §7 |
| 31 | Boutons selon les droits tranchés par une hypothèse | REV-ST-3 (b) [D] appliquée | SM-09 |
| 32 | « Livraison » posée trop tôt | Reportée au moment A de SM-25 | §7, SM-25 |
| 33 | `git revert` est impossible pour un lot avec migration | Migration corrective. Intégration seulement à TERMINÉ. | §3.1, §11 |
| 34 | La « version précédente » n'était pas établie | SM-00b l'établit avec ORCH et le propriétaire | SM-00b, §11 |
| 35 | Aucun registre des écarts de référence | `ECARTS.md` et script de régénération | SM-00b |
| 36 | Inventaires `recovery-fields`, `f3b-garde-inventaire`, `f1a-classement-tables` | Ajoutés aux fichiers des lots ; rang dans les files | §3.3, lots |
| 37 | `parseDefinition` servait à la fois l'API et le moteur | Deux accès : définition stockée, modèle interprété | SM-08 |
| 38 | Le critère de SM-00a était inatteignable (RESPONSABLE_CLOS) | `UC13.brouillon-conflit` passe à COORD, état « bloqué » | SM-00a |
| 39 | F3D et CAL ne sont pas suivis | Dépendances marquées [H]. Inscription par ORCH. F3D en vague 0. | §6, SM-00a |
| 40 | L'essai des migrations figées ne contrôle pas que sa liste est complète | Essai de complétude ajouté | CORR-MIGRATIONS-FIGEES |
| 41 | Le Journal garde les anciens mots | Limite écrite et essai | SM-06, SM-10 |
| 42 | Contrôle des présences : règle venue de la DSI dans le noyau (D-09) | Option de méthode, active par défaut | SM-15 |
| 43 | Nom du fichier exporté inscrit au Journal | Ni chemin ni nom | SM-01 |
| 44 | Aucun relevé des vulnérabilités des dépendances | `npm audit` dans SM-25 | SM-25, §12 |
| 45 | Matrice de traçabilité absente | Critère ajouté à SM-00a | SM-00a, §15 |
| 46 | Journaux de chargement et de sauvegarde | Critères ajoutés à SM-08 et SM-16 | SM-08, SM-16 |
| 47 | Attributs du §7 sans critère | Critères ajoutés | SM-11, SM-13, SM-15 |
| 48 | Fonctions dessinées dans le cahier sans lot | Rattachées | SM-05, SM-09, SM-13, SM-17, SM-20 |
| 49 | Citations fausses | Corrigées | annexe A |
| 50 | « ProjetOS » | « Project OS » partout à l'écran | questions, SM-08, SM-09 |

---

## 1. Résumé

1. **33 lots du Studio, plus deux à part.**
   - Les 33 lots : `SM-00a`, `SM-00b`, `SM-00c`, `SM-01` à `SM-27`, `SM-08b`, `SM-13b` et `SM-24a`.
   - Les deux à part : `CORR-MIGRATIONS-FIGEES`, petite correction hors Studio, et `SM-14b`, la signature, facultative.
   - Chaque lot a une session, une branche `claude/sm-NN-<nom>`, une fiche `docs/chantiers/SM-NN-<nom>.md` et un seul détenteur par fichier de contrat.
   - [V lu] L'identifiant « SM-… » n'est rattaché à aucun chantier d'une seule lettre (`scripts/controle/overlaps-lib.mjs:89-96`).
   - Par rapport à la première version (28 lots), cinq lots s'ajoutent : `SM-00c`, `SM-08b`, `SM-13b`, `SM-24a` et `SM-27`.
2. **Ordre.** On corrige d'abord les défauts prouvés, sans changer le format (§62 : l'intégrité d'abord). On passe ensuite le contrat, puis les fonctions neuves en tranches complètes : moteur, écran et essais dans le même lot.
3. **Le registre impose une série sur le noyau.** La file `src/backend/modules/core/{methods,project-migration,migrations,handlers,phases,projects}.ts` veut « une tranche à la fois sur l'ensemble de ces fichiers » (registre, ligne 940 à `eecede93`) [V lu]. F3D, `SM-01`, `SM-02`, `SM-03`, `SM-06`, `SM-08`, `SM-10`, `SM-13`, `SM-21` et `SM-26` passent donc **l'un après l'autre**. Le parallélisme ne vaut qu'en dehors de cette file (§3.7, §5.1).
4. **Estimation totale : 723 à 1 210 $ [H]**, pour les 33 lots du Studio et `CORR-MIGRATIONS-FIGEES`. Ne sont pas comptés :
   - `SM-14b` (12 à 20 $) ;
   - le travail d'ORCH (moments A et C, `npm run verify`, revues), environ +10 à 20 % [H] ;
   - F3D (14 à 26 $, fiche F3D [H]) et CAL ;
   - l'essai Windows.

   Les relectures ont ajouté du travail réel : la maquette, le modèle de document, le changement de mot, l'analyse d'écart DSI, la révision du contrat et les lots élargis.
5. **Ce qui peut partir sans réponse structurante : environ 212 à 348 $ [H].**
   - Ce sont les vagues 0 à 5 sans `SM-08` : `SM-00a`, `SM-00b`, `SM-00c`, `CORR-MIGRATIONS-FIGEES`, `SM-01` à `SM-07` et `SM-09`.
   - Ces lots ne touchent ni le format ni une règle métier. Ils n'attendent pas le mot « Étape » : la frise garde le mot actuel jusqu'à `SM-27`.
   - D-133 demande pourtant les réponses avant les lots : c'est l'objet de la question **« Départ »** (§7).
6. **Chemin critique : 14 sessions à la suite, 404 à 655 $ [H]** (§5.2). Si F3D n'est pas intégré avant, il s'ajoute en tête.
7. **Les questions « Format » (Q-ARC-1) et « Validations » (Q-ARC-2) bloquent `SM-08`, donc 19 lots.** Il faut les poser en premier. Le format v2 reste **provisoire jusqu'à `SM-25`** : aucune version v2 n'est publiée dans un espace réel avant la livraison.
8. **Méthode DSI.** `SM-24a` (analyse d'écart) et `SM-24` (conversion) attendent la source (A7, `docs/ANALYSE.md:124`). D'ici là, la non-régression du §38 est remplacée par la **parité des 19 méthodes fournies**. Leur référence est relevée par `SM-00b` avant toute modification du moteur. Toute différence voulue passe par le registre des écarts.
9. **Chantiers en cours** (§6) :
   - F3D et CAL sont des fiches **non suivies**, absentes du registre : chaque dépendance qui les cite est marquée [H].
   - uc08-LST est construite mais pas relue, sur `access/service.ts`.
   - Des tranches SD et AP sont en pause dans les files du registre.
   - CORR-T12-REPRISE ne partage aucun fichier avec le Studio. T12 est clos (D-134).
10. **Vocabulaire** (§3.5).
    - « Règle » est pris par les « Règles automatiques ». « Modèle » est pris trois fois.
    - « Étape » veut dire « grande étape » d'après la mission (§4, §16, D-133). Le mot pour l'avancement d'une carte attend la réponse ; `SM-27` l'applique partout.
    - Collisions nouvellement signalées : « Statut », « Avancement », « Clôture », « Restaurer » et « terminé ».
11. **Questions au propriétaire.** Ce plan en pose deux : **« Départ »** et **« Durées »**, réécrite. Il propose la liste unique de 8 questions au plus que `SM-00a` posera (§7).
    - « Livraison » est reportée au moment A de `SM-25`.
    - « Archiver » et « Droits » ne sont pas posées : des décisions existent déjà (mission §4 et §23, D-64 (1), REV-ST-3 (b)).

---

## 2. Ordre du §34 adapté à l'existant

### 2.1 Correspondance

| §34 | Lots du plan | Écart et raison |
|---|---|---|
| Lot 0 — Audit et préparation | `SM-00a` (ORCH), `SM-00b`, `SM-00c`, `CORR-MIGRATIONS-FIGEES` | **Découpé en quatre.** Registre et documents ; références avant tout changement du moteur ; maquette du §59 E ; migrations figées. |
| Lot 1 — Modèle de données | `SM-06` (stockage des versions), `SM-08` (format v2), `SM-08b` (révision) | Le modèle générique existe déjà en grande partie (B §4). Les versions ne dépendent d'aucune question de format ; le format v2, si. |
| Lot 2 — Moteur générique | `SM-03`, `SM-08`, puis `SM-10`, `SM-13`, `SM-15` et `SM-17` | Le moteur exécute déjà toute méthode v1 sans code (B §1, §5). Ce qui manque s'ajoute objet par objet. |
| Lot 3 — Versionnement | `SM-06` | **Placé tôt.** Il prépare « Archiver » dans la galerie. |
| Lot 4 — Galerie | `SM-09` | Après `SM-06` (`StudioPage.tsx`). |
| Lot 5 — Éditeur d'étapes | `SM-05` | **Avancé en vague 1**, après la maquette et le contrôle de cohérence. |
| Lot 6 — Livrables, validations, réunions | `SM-10`, `SM-13`, `SM-13b`, `SM-15` | **Découpé en quatre.** Le modèle de document a un autre responsable (module Documents). |
| Lot 7 — Criticité | `SM-11` | Petit lot, en parallèle. |
| Lot 8 — Règles conditionnelles | `SM-17` | Après les objets que les règles visent. |
| Lot 9 — Simulateur | `SM-18` | Après les règles. |
| Lot 10 — Contrôles avant publication | `SM-01`, `SM-07`, `SM-19` | **Découpé en trois.** La barrière métier (`SM-01`) vient tôt, car P3 est un défaut prouvé. L'écran (`SM-07`) vient tôt pour le Test E. Les contrôles des objets neufs (`SM-19`) viennent quand ces objets existent. |
| Lot 11 — Assistant | `SM-20` | Après tous les objets qu'il crée. |
| Lot 12 — Import / export | `SM-14` (+ `SM-14b`) | Après le calcul des différences. |
| Lot 13 — Migration | `SM-02`, `SM-12`, `SM-21` | **Découpé en trois.** `SM-02` corrige d'abord les pertes et les impasses (§25, §62). |
| Lot 14 — Polish, accessibilité, performances | `SM-27`, `SM-22`, plus `SM-04`, `SM-16` et `SM-23` | Le changement de mot (`SM-27`) passe avant les finitions. Le journal technique est avancé pour que les lots y écrivent. |
| Lot 15 — Documentation et release | `SM-25` | Chaque lot documente sa part ; `SM-25` assemble, livre et recette. |
| §41 — Méthode DSI | `SM-24a`, `SM-24` | Bloqués par la source (A7). |
| D-132 (2) — Jours de travail | `SM-26` | **Lot ajouté.** Le Studio en est responsable : la fiche CAL lui laisse la durée des étapes et les formules (fiche CAL [H], lignes 209 et 326-327). |

### 2.2 Éléments reportés, avec leur raison

| Élément | Source | Décision du plan | Raison |
|---|---|---|---|
| Conditions d'entrée d'une étape | Mission §7 (« conditions d'entrée éventuelles ») ; cible §6, priorité basse | **Reporté.** Inscrit dans `STUDIO_DEVELOPMENT_STATUS.md` comme « reporté ». | La cible les définit comme les prérequis de la sortie de l'étape précédente : rien de neuf dans le moteur. Priorité basse (cible §6). À reprendre si l'usage le demande. |
| 0 étape dans une méthode | Mission §7 (« de 1 à N étapes ») | **Écart gardé et écrit** | Les méthodes simple, vierge et tableau libre l'emploient. §49 : ne rien supprimer. |
| Méthode proposée par défaut, devenue un réglage de l'espace | Cible §8, §13 | **Reporté** jusqu'à la réponse « DSI » ; la constante `builtin.simple` reste (H-P13) | Le réglage n'a d'objet que si la méthode DSI devient la méthode proposée. Petit lot à créer après la réponse si elle le demande. |
| Marqueur de format par bloc `modules.<id>.formatVersion` | Cible §3.2, O-STU-12 | **Reporté.** `SM-14` écrit seulement `requires.modules` (blocs présents). | Aucun module ne change encore le format de son bloc. |
| Mode graphique | §20 | Non construit ; `SM-08` le prépare : aucune position dans la définition | §20, §49 |
| Import « depuis un document » | §14 | Non construit (H-P12) | Il reconstruirait une méthode de façon approximative, ce que le §41 interdit |
| Signature du fichier de méthode | Cible §10.3 | `SM-14b`, facultatif, après `SM-25` | Un fichier non signé reste importable (H-A11) |
| « Rétablir l'étape … de la version 1.0 » | Cible §4.7 | **Rattaché à `SM-05`** | C'est le contrepoids de la clé neuve jamais réutilisée |
| Identifiants des transitions et des prérequis | Cible §4.4 | **Rattachés** : prérequis à `SM-10`, transitions à `SM-12`, seulement dans un brouillon déjà en v2 | Les écrire dans une méthode v1 la ferait passer en v2 (H-A2) |
| Couleur d'étape | Mission §7 ; cible §4.4 | **Rattachée à `SM-10`** | Format v2 |

---

## 3. Règles communes à tous les lots

### 3.1 Déroulé d'un lot (§35 dans la procédure de la maison)

| Étape §35 | Ce qui est fait | Par qui |
|---|---|---|
| — | **Moment A** (`docs/chantiers/controle/PROCEDURE.md`) : `git fetch --all --prune` ; fiche `SM-NN` ; lignes au registre ; **rang dans chaque file de passage touchée (§3.7)** ; `node scripts/controle/check-overlaps.mjs --chantier SM-NN` ; revue indépendante ; base = tête réelle de `claude/scr-integration`, SHA cité à l'étape 0. | ORCH |
| 1. Analyser | Rouvrir chaque fichier:ligne du plan (ils bougent). Relever par `grep` les fichiers réellement touchés, appels compris. | Session |
| 2. Critères | Ceux du plan, précisés dans la fiche. Tout écart passe par « Demandes au coordinateur ». | Session |
| 3. Fichiers | Seulement les « Fichiers attribués », **specs e2e comprises** (§3.2). | Session |
| 4-5. Écrire, développer | Écrire les essais d'abord et les constater rouges quand c'est possible, puis le code. | Session |
| 6-7. Exécuter, corriger | `npm run check`, puis les e2e du lot, puis `npm run verify`. | Session |
| 8. Intégration | **Moment C** : fusion à blanc, `npm run verify` complet, revue indépendante, diff des specs e2e relu, référence modifiée seulement par le registre des écarts (`SM-00b`). **Une migration n'est intégrée que lorsque le lot est TERMINÉ** : elle est figée dès son intégration (règle 11, `docs/chantiers/README.md:113-115`). | ORCH |
| 9. Parcours manuel | Lancer l'application (`npm run dev`) et faire le parcours du lot, avec captures si le lot touche un écran. Sinon, écrire « rien vu par une personne ». | Session |
| 10. Documenter | Revue §56 dans la fiche ; section de `docs/studio/STUDIO_ARCHITECTURE.md` ; journal des contrats (`docs/CONTRACTS.md`) si un contrat change ; guide si le lot est visible (file `docs/guide/**`, §3.7). | Session |
| 11. Suivant | Mise à jour de `docs/studio/STUDIO_DEVELOPMENT_STATUS.md` et de la matrice de traçabilité. | ORCH |

**Règle de clôture (§56).** Un lot est « TERMINÉ » seulement s'il est intégré, exécutable, visible et testé **sur le produit assemblé**. Sinon il est « PARTIEL » ou « BLOQUÉ ».

### 3.2 Socle d'essais commun

Chaque lot doit passer ce socle au moment C.

- **Contrôles.** `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
- **Fichiers d'essai à `eecede93`.** 1 436 : unit 370, unit-web 210, intégration 618, e2e 221, qualité 17 [V exécuté, `git ls-files`].
- **vitest complet, en tranches.** Seul échec permanent toléré : `formats-matrix`. Il vient d'un composant ODB absent du poste et n'a rien à voir avec le Studio (D-134).
- **e2e complet.** Dernier résultat consigné : 455 réussis, 6 ignorés, 0 échec (D-134).
- **Non-régression.**
  - parité des 19 méthodes fournies (`SM-00b`), **modifiée seulement par le registre des écarts** `tests/fixtures/studio-reference/ECARTS.md` ;
  - `tests/unit/builtin-frozen.test.ts` ;
  - `tests/unit/stu-bibliotheque.test.ts`, dont la garde `Expression_Besoin` (`:116-118`) ;
  - `tests/unit/migrations-frozen.test.ts`, avec son essai de complétude (`CORR-MIGRATIONS-FIGEES`) ;
  - `tests/integration/e-methode-essai-parite.test.ts` ;
  - `tests/integration/phases.test.ts` ;
  - `tests/integration/studio.test.ts:189-220` (§37 : le projet reste en 1.0.0).
- **e2e touchés par le Studio.** Ce ne sont pas seulement les 15 qui portent son nom (`studio`, `studio-2`, `studio-garde-sortie`, `e-methode-assistant`, `e-methode-essai`, `method-deprecation`, `migration`, `packs`, `stu-*` ×7).
  - [V exécuté, relevé partiel du 2026-11-03] 31 specs nomment la rubrique « Méthodes ».
  - 27 citent un nom d'onglet de l'éditeur (`DraftEditor.tsx:40-50`). Certains sont des homonymes d'onglets de projet et restent à trier. Exemples hors du Studio : `milestone-suggestion`, `workflow-models`, `phase-roles`, `project-form`, `view-columns`, `transition-scope`, `pil-champ-personne`, `dashboard`, `cockpit`.
  - **`SM-00b` dresse la liste exacte** et l'attribue lot par lot (§4).
  - Critère commun : « mêmes parcours ; sélecteurs mis à jour ; diff des specs relu au moment C ».
- **À partir de `SM-06`.** Les deux espaces de référence de `SM-00b` s'ouvrent, migrent et restent lisibles : celui de la version réellement installée et celui de la tête.
- **À partir de `SM-24`.** L'oracle de la méthode DSI.

### 3.3 Fichiers communs, inventaires, migrations et aller-retour du fichier du projet

- **Fichiers en ajout seul, fusionnés par ORCH.** C'est la pratique de T9, T11 et T12 (D-123, D-127).
  - `src/renderer/features/studio/mots-methodes.ts` ;
  - `docs/ergonomie/GLOSSAIRE_METHODES.md` : l'essai `tests/unit-web/e-methode-mots.test.ts` lit le code et ce glossaire ;
  - `docs/CONTRACTS.md` (journal) ;
  - `docs/studio/STUDIO_ARCHITECTURE.md`, avec une section par domaine.

  **Attention [V lu] :** `src/core/access/catalog.ts`, `tests/unit/access.test.ts`, `src/backend/modules/sync/recovery-fields.ts`, `src/core/journal/action-labels.ts` et `docs/guide/**` ont **leur propre file** au registre (§3.7). Ce ne sont pas des fichiers libres.
- **Inventaires.** Leurs déclencheurs ont été relus [V lu] :
  - une **table neuve** doit être classée dans `tests/unit/f1a-classement-tables.test.ts` ;
  - une **méthode d'API d'écriture neuve**, ou un paramètre déclaré, doit être classée dans `src/backend/modules/sync/recovery-fields.ts`. Sinon `tests/integration/recovery-fields-inventory.test.ts:6-12` et `tests/integration/f3b-garde-inventaire.test.ts:1-4` échouent ;
  - le plafond de `tests/unit/access.test.ts` suit le catalogue ;
  - `tests/integration/assert-writable-inventory.ts` (file de la ligne 936) est à vérifier au moment A de tout lot qui ajoute un chemin d'écriture dans un projet.
- **Numéros de migration réservés [P].** Dernière migration intégrée : `core.0013_project_trash` (`src/backend/modules/core/migrations.ts:397`) [V].

  | Migration | Lot |
  |---|---|
  | `core.0014` | `SM-06` |
  | `core.0015` | `SM-08` |
  | `core.0016` | `SM-10` |
  | `core.0017` | `SM-13` |
  | `core.0018` | `SM-21` |

  Si un autre chantier prend un numéro `core.` avant, on décale et on le note. Chaque lot qui ajoute une migration remplit `INTEGRATED`, `INTEGRATED_READS` et `INTEGRATED_SOURCES` de `tests/unit/migrations-frozen.test.ts`.
- **Règle de l'aller-retour du fichier du projet [P].** Toute colonne neuve d'une table de portée projet passe un essai « donner, puis reprendre un projet » qui la remplit.
  - Raison [V lu] : `src/backend/modules/projectfile/verify.ts:194` juge « hostile » toute colonne `id` ou `*_id` dont la valeur n'est pas l'UUID d'une ligne du fichier (`:55` liste les exceptions, `:196-203` contrôle les références).
  - Donc **aucun nom de colonne neuve ne finit par `_id`** s'il ne porte pas un UUID de ligne. Un événement d'un projet garde un `entity_id` UUID (`:244`).

### 3.4 Un seul détenteur par contrat à la fois

Le contrat de méthode appartient à COORD (registre, ligne 78). Le précédent est F3D, « seul responsable pendant le lot » (fiche F3D [H]). De la même façon, COORD **prête** le contrat à un lot au moment B, puis le reprend à l'intégration. La file des contrats (registre, ligne 943) veut une tranche de contrat à la fois.

| Contrat | Fichiers | Détenteur pendant le lot | Ensuite |
|---|---|---|---|
| Stockage et API des versions | `src/core/contracts/api/core.ts` (`methods.*`), `src/core/contracts/entities.ts` (`MethodVersionSummary`) | `SM-06` | COORD |
| Format v2, lecteur, identité, API des objets neufs, crochet de module | `src/core/contracts/method.ts`, `method-v2.ts` (neuf), `api/core.ts`, `api/meetings.ts`, `api/studio.ts` (`studio.diff`), `entities.ts`, `src/backend/modules/types.ts` (`BackendModule`) | `SM-08` | COORD |
| Révision du contrat v2 | mêmes fichiers | `SM-08b` (conditionnel) | COORD |
| Fichier de méthode v2 | `src/core/studio/pack.ts`, `src/core/contracts/api/studio.ts` | `SM-14` | COORD |
| Signature | `src/core/contracts/project-signature.ts` | responsable du fichier du projet (`SM-14b`) | — |
| Droits | `src/core/access/catalog.ts` (file de la ligne 930) | lots, à leur rang | module `access` |

**Règle.** Un lot ne modifie jamais un contrat détenu par un autre. S'il en a besoin, il l'écrit dans « Demandes au coordinateur ».

### 3.5 Vocabulaire et collisions à signaler

| Mot | Déjà pris (où) [V] | Règle dans les lots |
|---|---|---|
| Règle | « Règles automatiques » du Kanban (T12), consigne « jamais « règles » seul » (`kanban-rules-messages.ts:3`) ; contrôles de cohérence ; libellé « Règle » d'une condition liée (`WorkflowsEditor.tsx:80`) | Écran : « Si… alors… » ou « règle de la méthode « … » », **jamais « règle » seul, au Studio comme dans les écrans des projets** (`SM-17`). Code : `conditionalRules`. |
| Étape | Onglet « Étapes » des états d'un élément (`mots-methodes.ts:54`, `DraftEditor.tsx:44`) ; messages du moteur (`src/core/domain/workflow.ts:61`) ; Kanban ; glossaire (`GLOSSAIRE_METHODES.md:12`, `:19`, `:39`) ; progressions « Étape ‹n› sur ‹m› ». **147 fichiers source** contiennent le mot [V exécuté par la relecture]. | Mission (§4, §16, D-133) : « Étape » = grande étape. Le mot de l'avancement d'une carte attend la question n° 8 (§7). **`SM-27` applique les deux en une fois.** D'ici là, les écrans neufs gardent le mot actuel, « Phase », lu dans une constante. |
| Statut | Volet « Statut » de la fiche d'un élément (D-73) ; colonne « Statut » du catalogue des méthodes (Brouillon, Publiée, Dépréciée) ; statut des documents et des risques | Collision à signaler si « Statut » devient le mot de l'avancement d'une carte. La colonne des versions pourrait devenir « État de la version » (`SM-27`). |
| Avancement | Indicateur « Avancement » du tableau de bord ; phrase du Kanban « … ni l’avancement du projet » | Ne pas l'employer pour l'état d'une carte sans le signaler (le parcours E l'emploie, H-E1 : à reporter). |
| Clôture | Étape « Clôture » de `builtin.phases` et jalon de clôture du projet | « Fin du projet » pour l'acte final, à confirmer avec le cahier E. |
| Restaurer | Corbeille, projets supprimés, sauvegardes | « Restaurer » une version veut dire « la proposer de nouveau », jamais « revenir à son contenu ». Une phrase l'explique sur le bouton (`SM-06`). |
| Terminé / fourni | Case « Terminé » du Kanban (D-62 (1)), qui ne fait jamais avancer le projet (D-66, D-69) | Un document est « fourni » quand un élément rattaché est dans un état de catégorie `done` de son flux. **Jamais par la case du Kanban.** À l'écran : « fourni » (`SM-13`). |
| Modèle | Modèles documentaires, modèles d'étapes (`workflow-models.ts`), **modèles de tableau** (T9b, D-125) | « Modèles de règles », « Modèle de document » : toujours avec un complément. |
| Archiver | D-64 (1) : un seul mot, restaurable | « Archiver » et « Restaurer » partout (`SM-06`). Les anciennes lignes du Journal gardent « dépréciée » (limite écrite). |
| Point de validation, Jalon | Trait `milestone` ; « Jalon « … » » dans les résumés du Journal | « Point de validation » à l'écran. Le trait est gardé. Les anciennes lignes du Journal ne changent pas. |
| Essayer, Simulation, Vérifier | Onglet « Simulation » et bouton « Essayer ma méthode » | « Essayer ma méthode » et « Vérifier la méthode ». « Validation » est réservé aux décisions humaines. |
| Pack | Pack d'éléments, extensions | « Fichier de méthode » à l'écran. |
| Criticité | Niveaux des risques | « Criticité du projet ». |
| Bibliothèque | `METHOD_LIBRARY`, bibliothèque documentaire | Pas employé pour les règles. |
| Project OS / ProjetOS | « Project OS » à l'écran (`verify.ts:304`, `PackDialogs.tsx:241`) | « Project OS » dans tout texte d'écran et dans les questions. |

### 3.6 Seuils de performance et jeu de mesure (§33) [P]

- **Où mesurer.** Sur le poste Linux de développement (4 cœurs), seuils calibrés par `SM-00b`. Une mesure sous Windows est faite une fois (`SM-25`).
- **Jeu de mesure** : celui du §33 (30 étapes, 200 livrables, 100 règles, 50 réunions, 4 niveaux de criticité). Il est généré par `perf.ts` de la Phase 0, rangé par `SM-00a` et repris par `SM-00b`. Les variantes A et B sont celles de l'inventaire : A = 11 types et 260 prérequis ; B = 210 types et 30 prérequis [V lu, `perf-resultats.txt`].
- **Multiplicateur des bornes : 3 [P], fixé une seule fois dans la cible §4.8 (à reporter).** Raisons :
  - **10 fois** le jeu donne, pour la variante B, 2 100 types et environ 2,8 Mio de JSON compact (281,7 Kio × 10).
  - Le fichier exporté est indenté (2,4 à 2,8 fois plus gros) et l'import refuse au-delà de 5 Mo (B §8). Ce volume ne pourrait donc pas faire l'aller-retour.
  - **3 fois** donne 90 étapes, 600 livrables, 300 règles, 150 réunions attendues, 630 types (variante B) et environ 845 Kio. Cela tient sous une borne canonique de 1,75 Mio (= 5 Mo ÷ 2,8) et respecte « cent étapes au plus » (E03, page 3).
  - Conséquences pour la cible §4.8 (à reporter) : borne des types **au moins 630** (proposition 1 000) ; borne des règles 300 atteinte exactement (proposition 500) ; borne canonique 1,75 Mio, ou export non indenté.
  - Les éléments de départ restent à 50 (`method.ts:564`, schéma v1 figé). Le générateur ne les multiplie pas.

| Mesure (§33) | Seuil proposé | Aujourd'hui | Rendue mesurable par |
|---|---|---|---|
| Ouverture du Studio (galerie de 30 méthodes) | ≤ 1 s | non mesuré [O] | `SM-00b`, `SM-09` |
| Chargement d'une grosse méthode dans l'éditeur | ≤ 1,5 s | non mesuré | `SM-00b`, `SM-05` |
| Déplacement d'une étape (30 étapes), jusqu'à l'affichage | ≤ 100 ms | non mesuré | `SM-05` |
| Recalcul des règles (100 règles, un projet) | ≤ 50 ms | — | `SM-17` |
| Essai : changer une réponse de scénario | ≤ 300 ms | — | `SM-18` |
| Vérification avant publication, jeu du §33 | ≤ 500 ms à l'écran ; ≤ 100 ms dans le noyau | validation 21 à 25 ms, « publication » métier 28 à 37 ms [V lu, `perf-resultats.txt`] | `SM-01`, `SM-19` |
| Ouverture d'un projet (méthode du jeu, 4 000 éléments) | ≤ 1,5 s à l'écran ; **un jalon ≤ 100 ms** | **Un jalon ≈ 24 ms** [H, extrapolé : 756 ms pour 30 jalons et la clôture, variante A, soit 31 évaluations ; un seul appelant réel, `src/backend/modules/core/phases.ts:126`]. Variante B : 5,7 ms pour les 31. À mesurer jalon par jalon par `SM-00b`. | `SM-00b`, `SM-10` |

La « recherche par clé » dans le calcul des jalons n'est **pas** faite par défaut. Elle ne l'est que si la mesure d'un jalon dépasse le seuil (`SM-10`). Le coût suit le nombre de prérequis × éléments, pas la recherche des types (variante A contre variante B) : le « REMPLACÉ » de la cible §3.5 devient une hypothèse à mesurer (à reporter).

### 3.7 Files de passage du registre à renégocier (moment A, `SM-00a`)

Lignes du registre relevées à `eecede93` [V lu]. Elles sont désignées par leur fichier, car les numéros bougent.

| File (ligne à `eecede93`) | Contenu actuel | Lots SM concernés | Ce que fait `SM-00a` |
|---|---|---|---|
| `core/{methods,project-migration,migrations,handlers,phases,projects}.ts` (940) | « une tranche à la fois sur l'ensemble de ces fichiers ». `sd-T0n`, `sd-T0j` et `sd-T6r` gardent leur rang, puis `stu-T3a`, `stu-T4` et `stu-T5`. | F3D, `SM-01`, `SM-02`, `SM-03`, `SM-06`, `SM-08`, `SM-08b`, `SM-10`, `SM-13`, `SM-21`, `SM-26` ; `SM-27` s'il touche un message du noyau | Retire ou reclasse les tranches SD (arrêtées par RC-3) et STU (STU clos). Inscrit F3D puis les SM dans l'ordre du §5. Annonces P-6 aux sessions en pause. |
| `access/service.ts` (932) | `uc08-FRR` → `uc08-FIP-a` → `uc08-RO-2` → … ; `sd-T4` ; `pil-PIL-V` | `SM-03`, seulement si uc08-LST est abandonnée | Fait décider le sort d'uc08-LST ; donne le rang de `SM-03` |
| `sync/recovery-fields.ts` (934) | `sd-T1c` (intégrée) → `sd-FUITE-PC` → `cf-CF-Tb` → `ap-T15` → `ap-T14` ; tranches de SD | `SM-06`, `SM-08` ; `SM-04` si l'export est classé « écriture » | Rang face aux tranches SD, CF et AP en pause |
| `catalog.ts`, `access.test.ts` (930) | `ap-T17` (intégrée) → `sd-T1c` (intégrée) → `cf-CF-Tb` → `uc08-RJ` ; puis UC08 et AP « à leur tour » | `SM-04`, `SM-06`, `SM-08`, `SM-12` | Rang |
| Écrans du Studio, `simulation.ts`, `method-validation.ts`, `studio/packs.ts` (941) | Tranches de STU dans son ordre | `SM-01`, `SM-05`, `SM-06`, `SM-08`, `SM-09`, `SM-12`, `SM-14`, `SM-19`, `SM-22`, `SM-27` | STU est clos : file réécrite pour les SM. Elle doit préciser si elle vaut fichier par fichier, ce que ce plan suppose [H-P19]. |
| `DraftEditor.tsx` et `methods.updateDraft` (942) | `ap-T11` d'abord ; elle n'est ni intégrée ni présente sur `origin/claude/chantier-ap-assistants` [V par la relecture] | `SM-05`, `SM-07`, `SM-06`, `SM-17`, `SM-18`, `SM-27`, `SM-22` | Rang ou retrait d'`ap-T11`, avec annonce P-6. `PublishDialog.tsx`, neuf (`SM-07`), suit : `SM-07` → `SM-06` → `SM-12`. |
| Contrats (943) | « une tranche de contrat à la fois » | `SM-06`, `SM-08`, `SM-08b`, `SM-14` | Inscrit la suite des détenteurs (§3.4) |
| `journal/action-labels.ts` (944) | une écriture à la fois | `SM-06` (actions `archived`, `restored`, `draft_archived`) | Rang |
| `documents/service.ts`, zone SD (935) | `uc08-REGEN-f` → `sd-FUITE-PC` → … | `SM-13b` | Rang, ou passage au responsable du module Documents |
| `docs/guide/**` (938) | `uc08-RO-2` → `uc08-FIP-b` → `uc08-T2b` ; les autres sessions demandent leur tour | `SM-05`, `SM-06`, `SM-16`, `SM-25` et chaque lot visible | Rang |

---

## 4. Les lots

Chaque fiche de lot suit ce gabarit : objectif ; ce qui existe et sert de base ; ce qui est à faire ; fichiers ; critères d'acceptation ; essais ; dépendances, lots en parallèle et blocages ; estimation.

- Les essais du socle (§3.2) ne sont pas répétés.
- Les noms de fichiers neufs sont des propositions [P].
- Le responsable exact de chaque fichier existant se relève au moment A par `check-overlaps`.
- **Les specs e2e adaptées par un lot font partie de ses fichiers.** Leur liste exacte vient de `SM-00b`. Celles citées ici sont un relevé partiel.

### Vague 0 — Préparation

#### SM-00a — Registre, files de passage, documents et preuves de la Phase 0 (ORCH) — §34 Lot 0, §51 à §53, §59

**Objectif.**
- Pouvoir attribuer chaque fichier d'un lot SM sans `ATTRIBUTION_DOUBLE`, `RESPONSABLE_CLOS` ni `HORS_ATTRIBUTION`.
- Partir de documents vrais et cohérents.
- Garder dans le dépôt les preuves de la Phase 0.

**Ce qui existe et sert de base [V].**
- STU est « actif » mais à l'arrêt (registre, ligne 92). G est « actif » sans session (ligne 64).
- Les fonctions `UC09.*`, `UC12.*`, `UC13.*` et `UC14.*` sont à COORD ou à STU.
- Les files de passage du §3.7.
- Les fiches F3D et CAL ne sont pas suivies (`git status`) et sont absentes du registre.
- Branche `claude/chantier-uc08-visibilite`, non intégrée : `abc36fbd` « PAUSE (non livré) — uc08-LST : construite et vérifiée par le constructeur, NON relue (une liste ne rend que ce que le compte lit) ». 22 fichiers, 2 543 lignes ajoutées [V exécuté], dont environ +403 sur `access/service.ts` [V par la relecture].
- Les inventaires, études et sondes de la Phase 0 sont seulement dans le dossier temporaire d'une session (`…/scratchpad/studio-phase0/`).

**À faire.**
1. **Registre.**
   - Clore G. Clore STU, ou transférer ses fichiers en propre (`src/core/methods/library/**`, `milestone-editing.ts`, `MilestoneEditor.tsx`…).
   - Transférer `UC13.boutons-droits` à `SM-09`.
   - Passer `UC13.brouillon-conflit` (« en développement ») à COORD, état « bloqué », avec la limite RC-3. On peut aussi la passer à « abandonné » avec sa raison. Sans ce transfert, clore STU donne `RESPONSABLE_CLOS` : règle `overlaps-lib.mjs:466-468`, états permis `:22-31` [V lu] ; simulation de la relecture [V par la relecture].
   - Mettre `UC42.replication-packs` à son état réel (DOC-3 est clos).
   - Désigner les fonctions par leur identifiant, pas par le numéro de ligne.
2. **Files de passage (§3.7).** Pour chaque file : retirer ou reclasser les tranches UC08, SD, AP et STU ; écrire les annonces P-6 aux sessions en pause ; inscrire les SM à leur rang ; faire préciser la portée de la ligne 941.
3. **F3D et CAL.** Faire committer les deux fiches et les inscrire au registre (CTRL-5) avant de figer l'ordre des lots qui en dépendent. Inscrire F3D dans la file `core/**` avant `SM-01`. Si F3D ne part pas, écrire l'ordre inverse et ses annonces P-6.
4. **uc08-LST.** Décision d'ORCH avant le moment A de `SM-03` : relecture adversariale puis intégration, ou abandon écrit avec sa raison.
5. **Documents.**
   - Ranger B, C, D et E dans `docs/studio/` après leurs corrections.
   - Corriger les documents périmés (B §2.16).
   - Créer `docs/studio/STUDIO_DEVELOPMENT_STATUS.md`, avec la matrice de traçabilité, et `docs/studio/STUDIO_ARCHITECTURE.md`, qui décrit l'architecture **réelle actuelle**.
6. **Preuves de la Phase 0.**
   - Sous `docs/studio/phase0/` : les neuf inventaires ; l'étude de marché UX (une fiche par solution, selon le §8) et l'étude technique (une fiche par composant, selon le §9 : projet, URL, licence, version, usage, contraintes, obligations). Elles sont marquées « partiel : résumés de recherche, pages non chargées [W] ».
   - Sous `tests/fixtures/studio-phase0/`, comme sources non lancées par `verify` tant qu'un lot ne les convertit pas : les sondes P1 à P5 (`probe/interpretation.test.ts`), M1 à M4 (`modele.scratch.test.ts`), R1 et R2 (`relecture/impasses.relecture.test.ts`), les bancs `perf.ts`, `robust2.ts` et leurs résultats.
7. **Questions.** Poser une seule fois la liste unique du §7, 8 questions au plus, dans l'ordre.
8. **Contrôle de cohérence** des quatre documents et de la maquette (§59, dernière phrase), après `SM-00c`. La liste des écarts résolus ou ouverts est écrite dans `STUDIO_DEVELOPMENT_STATUS.md`.

**Fichiers.** `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` ; `docs/chantiers/README.md` ; les fiches F3D et CAL (commit seulement) ; `docs/studio/**` ; les documents périmés de B §2.16 ; `tests/fixtures/studio-phase0/**` (neuf).

**Critères d'acceptation.**
1. `node scripts/controle/check-overlaps.mjs --statique` ne trouve aucun chevauchement, **STU et G clos compris**.
2. Chaque file du §3.7 cite les lots SM à leur rang, ou un transfert écrit. Les annonces P-6 sont consignées.
3. Les fiches F3D et CAL sont suivies et inscrites. Sinon, chaque dépendance qui les cite reste marquée [H] dans ce plan.
4. Le sort d'uc08-LST est écrit.
5. Les deux documents permanents existent, avec les sections du §51 et du §52. **La matrice liste un identifiant `B-§NN.n` par exigence de la mission (§1 à §63), chacun rattaché à un lot ou marqué « reporté, raison ».**
6. Les études et les sondes sont dans le dépôt. L'état actuel dit « partiel » pour les §8 et §9.
7. Les questions sont posées une fois, 8 au plus, dans l'ordre du §7.
8. Le contrôle de cohérence est écrit avant le moment A de `SM-05` et de `SM-08`.

**Essais.** Le contrôle des chevauchements. C'est un lot sans code.

**Dépendances, parallèle et blocages.**
- Dépend de : documents B à E corrigés.
- En parallèle avec : `SM-00b` (après l'étape 6), `SM-00c`, `CORR-MIGRATIONS-FIGEES`, F3D.
- Bloqué par : aucune question. C'est le travail de coordination de la Phase 0, qui pose les questions.

**Estimation : 8 à 15 $ [H].**

#### SM-00b — Références de non-régression, registre des écarts, espaces de référence, banc de mesure — §34 Lot 0, §33, §38, §43

**Objectif.**
- Relever, **avant toute modification du moteur**, ce que donnent aujourd'hui les 19 méthodes fournies.
- Garder un espace créé par la version **réellement installée** et un espace créé par la tête.
- Mesurer les performances de départ.
- Lister les e2e touchés.
- Fixer la règle des écarts expliqués (§38 : toute différence doit être expliquée).

**Ce qui existe et sert de base [V].**
- 11 versions `builtin.` et 8 méthodes `pret.`.
- Les essais de parité de l'essai en mémoire.
- `perf.ts` de la Phase 0, rangé par `SM-00a`.
- 0.9.0 n'a jamais eu d'installateur (`docs/DELIVERY_PLAN.md:161`, « Version 0.9.0 ; aucun installateur construit depuis »). Les recettes ont eu lieu en 0.7.0 et 0.8.0 (`docs/VERIFICATION_DEUX_PC.md:53-54`) [V lu].

**À faire.**
1. **Essai de référence** `tests/integration/sm00-reference.test.ts` [P]. Pour chacune des 19 méthodes, il joue un projet scripté avec une horloge et des identifiants fixes :
   - validation et constats de la simulation ;
   - création, éléments de chaque type, passages permis ou refusés avec leurs motifs ;
   - aperçu des phases après chaque décision et aperçu de clôture ;
   - compteurs du tableau de bord ;
   - indicateurs du portefeuille ;
   - plans de migration entre versions successives d'une même clé.

   Les résultats sont rangés en JSON dans `tests/fixtures/studio-reference/`.
2. **Registre des écarts** `tests/fixtures/studio-reference/ECARTS.md` et script `scripts/fixtures/regenerer-reference-studio.mjs` [P].
   - Le script régénère la référence et affiche le diff.
   - Chaque écart est rattaché à un lot et à une ligne du registre, relue au moment C.
   - Au moment C, ORCH vérifie que la référence n'a changé que par ce chemin.
   - Écarts déjà prévus :
     - `SM-01` : P3 bloquant, `hasOwn` ;
     - `SM-03` : textes des prérequis, projets à la corbeille ;
     - `SM-10` : lecture de `closure.deciderRole`. Les 8 méthodes `pret.*` le déclarent [V par la relecture] ;
     - `SM-19` : `trapped_cycle` éventuel, méthode vide.
3. **Espaces de référence.**
   - **Version précédente** : la dernière version réellement installée chez le propriétaire, établie avec ORCH et le propriétaire [O]. La candidate est 0.8.0.
   - Cet espace est fabriqué depuis le commit de cette version par `git worktree`, hors du dépôt. Le clone est superficiel, mais les commits de recette sont présents [V par la relecture].
   - **Tête** : un second espace.
   - Chaque espace est une archive `.posbackup` non chiffrée de 2 Mo au plus [H]. Contenu :
     - des projets sur 4 méthodes fournies et 2 méthodes de bibliothèque ;
     - des décisions des 4 genres ;
     - une migration suivie d'un retour arrière ;
     - un brouillon, une version dépréciée ;
     - des dates prévues de jalon ;
     - un modèle documentaire ;
     - **un projet sans lignes de phases**.
4. **Banc.**
   - Reprendre `perf.ts` comme générateur du jeu du §33 (`tests/fixtures/studio-volumineuse.ts` [P]), parties v1, avec le multiplicateur du §3.6. `SM-08` l'étendra aux objets v2.
   - Mesures du noyau : validation, simulation, publication, `parsePack`, **un seul jalon** (variantes A et B), plan de migration.
   - Mesures des écrans dans `tests/qualite/studio-performance.spec.ts`, hors `verify` : ouverture du Studio, ouverture du gros brouillon, « Monter » une phase, publication, ouverture d'un projet.
5. **Relevé des e2e touchés** (§3.2), par `grep` sur :
   - la rubrique « Méthodes » ;
   - les 9 noms d'onglets ;
   - les textes appelés à changer : « Retour au catalogue », « Abandonner ce brouillon », « Déprécier », « Remettre en service », « J’ai pris connaissance », « Étape ‹n› sur », « Importer un pack », « Décider le jalon », « Phases et jalons » ;
   - les écrans des projets que des lots modifient (`PhasesTab`, `MigrationPanel`, `NewProjectWizard`, `ProjectSheet`).

   Le résultat est un tableau « spec → lot qui l'adapte », inscrit dans `STUDIO_DEVELOPMENT_STATUS.md`.
6. Les valeurs de départ sont reportées dans `STUDIO_DEVELOPMENT_STATUS.md`.

**Fichiers.** Seulement des fichiers neufs : `tests/fixtures/studio-reference/**`, `tests/fixtures/espace-reference/**`, `scripts/fixtures/espace-reference.mjs`, `scripts/fixtures/regenerer-reference-studio.mjs`, `tests/fixtures/studio-volumineuse.ts`, `scripts/mesure-studio.mjs`, `tests/qualite/studio-performance.spec.ts`, `tests/integration/sm00-reference.test.ts`. **Aucun fichier de `src/` n'est modifié.**

**Critères d'acceptation.**
1. L'essai de référence passe deux fois de suite à l'identique : il est déterministe.
2. Chaque archive se restaure dans un dossier vide : la plus ancienne avec le code de sa version, celle de la tête avec le code actuel.
3. Les mesures sont consignées avec le poste, la date et la tête, **dont la mesure d'un seul jalon**.
4. `ECARTS.md` et le script existent. Le script échoue si la référence change sans ligne au registre.
5. Le tableau des e2e touchés existe, et chaque spec y est rattachée à un lot.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-00a`, étape 6 (sondes rangées).
- En parallèle avec : `SM-00a`, `SM-00c`, F3D.
- Doit être intégré **avant** `SM-01`, `SM-03`, `SM-05` et `SM-08`.
- Bloqué par : la question « Départ » (§7).

**Estimation : 12 à 25 $ [H].** Le banc est repris de la Phase 0 au lieu d'être réécrit. L'espace de la version précédente et le relevé des e2e s'ajoutent.

#### SM-00c — Maquette cliquable du parcours — §59 étape E, §60

**Objectif.** Produire la « première maquette fonctionnelle du parcours utilisateur » (§59 E), décrite au cahier `STUDIO_PARCOURS.md` §9, avant la refonte de l'éditeur.

**À faire.**
- Un seul fichier statique, sans serveur, sans réseau, sans dépendance : `docs/studio/maquette/index.html` [P]. ORCH peut aussi le publier en page privée.
- Les 17 écrans du cahier, corrigé, avec les données d'exemple du §2.6.
- Le parcours du §60 enchaîné au clic.
- Le clavier et le focus des fiches.
- Un bandeau permanent : « Maquette : rien n’est enregistré. Ce n’est pas le logiciel. »
- Aucune règle Exempleville ni DSI (D-09, A7).

**Critères d'acceptation.**
1. Les 15 étapes du §60 se suivent au clic, dans l'ordre.
2. Le bandeau est présent sur chaque écran.
3. Aucun script externe ni appel réseau (recherche `http`, `fetch`).
4. La frise se parcourt aux flèches. Échap ferme une fenêtre et rend le focus.
5. Le fichier n'est ni construit ni livré avec l'application.

**Limite.** Une maquette ne clôt aucun cas d'usage (§61, `CLAUDE.md`). Un essai humain sur la maquette est un signal, pas une recette.

**Dépendances, parallèle et blocages.**
- Dépend de : `STUDIO_PARCOURS.md` corrigé.
- En parallèle avec : `SM-00a`, `SM-00b`.
- Bloqué par : la question « Départ ».
- Fait par ORCH ou par une session sans code.

**Estimation : 8 à 15 $ [H].**

#### CORR-MIGRATIONS-FIGEES — Migrations figées, liste complète (hors Studio, ORCH)

**Objectif.** Respecter la règle des migrations figées **et** prouver que la liste est complète (§46 : « 0 migration non testée »).

**Ce qui manque [V].**
- Trois migrations intégrées ne figurent pas dans `tests/unit/migrations-frozen.test.ts` : `meetings.0004_minutes_source_fingerprint`, `meetings.0005_minutes_choice` (`src/backend/modules/meetings/migrations.ts:129`, `:140`) et `recordings.0010_transcript_correction` (`src/backend/modules/recordings/migrations.ts:360`).
- L'essai ne contrôle que les entrées qu'il contient. Aucune assertion inverse n'existe (`:404-418`, `it.each(Object.entries({...FROZEN, ...RELEASED_0_4_0, ...INTEGRATED}))`) [V lu].

**À faire.**
- Un essai de complétude : « toute migration de `BACKEND_MODULES` figure dans `FROZEN` ∪ `RELEASED_0_4_0` ∪ `INTEGRATED` ».
- Il doit être constaté rouge, puis vert après l'ajout des trois lignes (avec leurs lectures et leurs sources).

**Fichier.** `tests/unit/migrations-frozen.test.ts`.

**Critères d'acceptation.**
1. L'essai de complétude échoue avant l'ajout des trois migrations et passe après.
2. Les trois empreintes sont citées.

**Estimation : 4 à 8 $ [H].**

### Vague 1 — Garde du noyau, journal technique, frise

#### SM-01 — Garde d'entrée, bornes, barre unique de publication et d'import — §28, §29, §40 ; UC-12, UC-13, UC-42

**Objectif.**
- Plus aucun fichier hostile ne provoque d'erreur `INTERNAL`.
- Une méthode qui ne peut pas être publiée n'entre pas non plus par l'import d'un fichier de méthode ni par la bibliothèque.
- Le relais d'un projet (D-61) n'est **jamais** bloqué par la nouvelle barre.

**Ce qui existe et sert de base [V lu].**
- La garde `findForbiddenKey` du fichier du projet (`src/core/domain/project-file.ts:28-49` : profondeur 64, clés `__proto__`, `constructor` et `prototype`). Elle est recopiée et généralisée, pas déplacée.
- La revalidation à la publication (`methods.ts:418-451`) et `moduleBlockIssues`.
- La règle `impossible_rule` (`src/core/studio/simulation.ts:14`).
- À l'import, les blocs de modules invalides sont « signalés, jamais refusés » (`methods.ts:385`).
- Le fichier du projet passe par `importDefinition` (`projectfile/take.ts:176`, `projectfile/apply.ts:74`).
- La propriété `category` de chaque état est obligatoire (`method.ts:216-220`).

**À faire.**
- **Garde JSON avant zod** (`src/core/domain/input-guard.ts` [P]) :
  - profondeur, nombre d'éléments par liste, longueur des textes ;
  - **elle ne refuse comme clé JSON, à toute profondeur, que `__proto__`, `constructor` et `prototype`** ;
  - elle est appelée par `methods.validate`, `createDraft`, `updateDraft`, `importDefinition` et `parsePack` ;
  - les bornes s'appliquent **à l'écriture seulement** (H-A9), avec les valeurs de la cible §4.8 et le multiplicateur du §3.6.
- **Clés de champ, contrôle séparé.** À l'écriture d'un brouillon, une **clé de champ** (champ de projet ou de type) `category`, `constructor`, `prototype` ou `__proto__` est refusée. `RESERVED_FIELD_KEYS` (`method.ts:34`) reste inchangé, pour que les versions stockées restent lisibles. La propriété `category` d'un état n'est pas visée.
- **`valueOf` ne lit que les clés propres** (`Object.hasOwn`, `conditions.ts:124-129`). **`sortKeys` traite une clé propre `__proto__`** (`canonical.ts`).
- **Barre unique : zéro bloquant.** Les bloquants sont :
  - les erreurs de validation ;
  - les blocs de modules invalides ;
  - un prérequis impossible (P3) ;
  - un contrôle « erreur » impossible.

  La barre s'applique à la publication, à l'import d'un fichier de méthode (`studio.importPack`, `methods.importDefinition`) et à l'ajout depuis la bibliothèque.
- **Fichier de projet reçu (« Reprendre », « Rendre »).**
  - La version publiée qu'il embarque est acceptée comme aujourd'hui, **si son empreinte est valide**. Elle a été publiée ailleurs sous les règles d'alors.
  - Les constats bloquants y deviennent « à vérifier » : ils sont signalés à la reprise et inscrits au journal technique (`SM-04`).
  - Il n'y a donc aucun effet rétroactif (H-A12, cible §12).
  - Mécanisme [P] : un paramètre interne de `importDefinition` (origine « fichier du projet »), non exposé dans l'API. Un argument est ajouté dans `take.ts` et dans `apply.ts`, par passage annoncé au responsable du fichier du projet.
- **Message d'empreinte** (`pack.ts:102-106`) : « Le fichier est abîmé ou a été modifié ».
- **Export.** Il est borné lui aussi. **Toute version publiable, au plafond, s'exporte et se réimporte.** Le Journal de l'export ne garde **ni le chemin ni le nom du fichier** (`studio/packs.ts:65-67` ; cible §11 et §15).
- **Aucun écran.** Le refus de publication est affiché par la synthèse de `SM-07`.

**Fichiers.**
- Nouveau `src/core/domain/input-guard.ts`.
- `src/backend/modules/core/methods.ts` (file `core/**`).
- `src/core/studio/pack.ts` ; `src/backend/modules/studio/packs.ts` (file 941).
- `src/core/domain/conditions.ts` (`valueOf` seulement) ; `src/core/domain/canonical.ts`.
- `src/core/studio/simulation.ts` (file 941, niveau des constats).
- `src/backend/modules/projectfile/{take,apply}.ts` : un argument chacun, par passage.

**Critères d'acceptation.**
1. Un fichier imbriqué sur 2 000 niveaux, d'environ 98 Kio, est refusé par une phrase française, sans `INTERNAL`.
2. Les clés JSON `__proto__`, `constructor` et `prototype` sont refusées à toute profondeur. Une clé de champ `category` est refusée à l'écriture d'un brouillon. **Un état qui porte sa propriété `category` reste accepté.** `filled('constructor')` est faux sur des champs vides.
3. **(a)** Les parties v1 du jeu du §33, multipliées par le facteur du §3.6 (étapes, types, y compris la variante B, champs, options, transitions, prérequis, contrôles de cohérence), sont acceptées. Au-delà des bornes, la phrase nomme le genre d'élément en trop, sans chemin technique. **(b)** Les bornes des objets v2 sont vérifiées par `SM-08`.
4. La sonde P3 (prérequis impossible) est refusée par `methods.publish` avec une phrase française (essai d'intégration). L'affichage relève de `SM-07`.
5. L'import d'un fichier de méthode, ou depuis la bibliothèque, qui porte un bloc de module invalide est refusé. Le nombre de lignes de `method_versions` reste le même.
6. **Un `.posprojet` dont la méthode porte un bloc invalide ou un prérequis impossible se reprend comme aujourd'hui**, avec un avis « à vérifier » et une ligne au journal technique.
7. Au rejeu, la garde et le schéma s'appliquent toujours.
8. Les 19 méthodes fournies passent avec 0 bloquant. Leurs empreintes sont inchangées.
9. Une méthode de 9,8 Mio est refusée par la borne de taille **avant** zod. La durée est mesurée et comparée aux 373 ms d'aujourd'hui.
10. Une version au plafond s'exporte puis se réimporte à l'identique. Le Journal de l'export ne contient ni chemin ni nom de fichier.

**Essais.**
- Unitaires : `tests/unit/sm01-garde.test.ts` (profondeur, nombre, clés JSON, clés de champ, état avec `category`, `hasOwn`, `sortKeys`).
- Intégration : `tests/integration/sm01-barre-publication.test.ts` (publication, import d'un fichier, bibliothèque, fichier du projet accepté et signalé, rejeu, aller-retour au plafond).
- e2e : `tests/e2e/sm01-import-refuse.spec.ts` (fichier hostile → phrase simple, avec la fenêtre d'import existante).
- Robustesse §40 : import corrompu, méthode extrêmement volumineuse.
- Performance : validation du jeu du §33 ≤ 100 ms dans le noyau.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-00a` (files de passage), `SM-00b` ; F3D, s'il est rangé avant dans la file `core/**` [H].
- En parallèle avec : `SM-04`, `SM-05`.
- Bloqué par : aucune question. Hypothèses H-A9 et H-A12 de la cible.

**Estimation : 25 à 40 $ [H].**

#### SM-04 — Journal technique local — §47 (aucun UC du catalogue)

**Objectif.** Pouvoir diagnostiquer, sur le poste et sans donnée sensible, une erreur de chargement, de validation, de migration, d'import, de sauvegarde ou de règle.

**Ce qui existe [V].**
- Une erreur inattendue est seulement écrite sur la sortie d'erreur (`src/backend/api/dispatcher.ts:373-378`).
- Il n'existe aucun journal technique.

**À faire [P].**
- **Fichier `src/backend/app/tech-log.ts`.**
  - Une ligne JSON par événement, rotation de 5 fichiers de 1 Mio.
  - Emplacement : le dossier de données de l'application, **hors de l'espace** (H-A10).
  - Une liste fermée de champs permis : horodatage, code, `clé@version`, identifiants techniques, nombres, durées, chemins de constat.
- **Branchements.** Dans `backend-app.ts`, puis l'erreur `INTERNAL` du répartiteur.
- **Bouton « Exporter le journal technique »**, dans la rubrique Aide. Sa méthode d'API est inscrite au catalogue à son rang. Elle est classée dans `recovery-fields.ts` si elle est de nature « écriture ».
- **Les autres points d'écriture** sont posés par les lots qui touchent ces fonctions, chacun avec un critère :
  - `SM-01` : fichier du projet signalé ;
  - `SM-07` : refus de publication ;
  - `SM-08` : chargement ;
  - `SM-14` : import ;
  - `SM-16` : sauvegarde ;
  - `SM-17` : règles ;
  - `SM-21` : migration.

**Fichiers.** Nouveau `src/backend/app/tech-log.ts` ; `src/backend/app/backend-app.ts` ; `src/backend/api/dispatcher.ts` (responsable à relever) ; un fichier de `src/renderer/features/help/` ; `catalog.ts` et `access.test.ts` (file 930).

**Critères d'acceptation.**
1. Un essai d'injection fait passer des valeurs de champs, des titres, des noms et des chemins : **aucun** n'apparaît dans le fichier.
2. La rotation garde 5 fichiers au plus.
3. L'export ne fait aucun appel réseau.

**Essais.**
- Unitaires : `tests/unit/sm04-journal-technique.test.ts`.
- Intégration : une erreur `INTERNAL` provoquée donne une ligne sans paramètre.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-00a`.
- En parallèle avec : `SM-01`, `SM-05`.
- Bloqué par : aucune question.

**Estimation : 8 à 15 $ [H].**

#### SM-05 — Frise des étapes et panneau d'étape — §16, §17 ; §34 Lot 5 ; UC-09

**Objectif.**
- Montrer la méthode comme une frise « Demande → Étude → Réalisation → Validation → Clôture ».
- Sélectionner une étape affiche son contenu.
- Les fonctions avancées passent derrière « Plus d'options ».

**Ce qui existe et sert de base [V].**
- Les cartes de phases en `<ol>` : ajout, « Monter » et « Descendre », renommage (`ViewsPhasesEditor.tsx:263-397`).
- « Retirer » **sans confirmation** (`:373`).
- Les clés tirées du libellé à la création (`src/core/studio/editing.ts:24-31`).
- L'éditeur des jalons (`MilestoneEditor.tsx`).
- La garde de sortie interne au Studio (`DraftEditor.tsx:261-269`, `setLeaveGuard` et `confirmLeaveDraft`).
- Les 9 onglets (`DraftEditor.tsx:40-50`).

**À faire.**
- **Frise** (`PhaseTimeline.tsx`). Une liste ordonnée horizontale, qui passe à la verticale sur une fenêtre étroite. Déplacement par boutons, par **Alt + flèche** et par glisser natif, jamais seulement par glisser. Pas de canvas (§49).
- **Libellés.** Ils sont lus dans une constante de `mots-methodes.ts`, qui garde le mot actuel, **« Phase »**, jusqu'à `SM-27`. Le lot ne choisit aucun mot.
- **Panneau de l'étape sélectionnée** (`StepPanel.tsx`). Il montre ce qui existe aujourd'hui :
  - documents et livrables = `deliverableTypes` ;
  - point de validation = jalon de sortie, avec `MilestoneEditor` ;
  - réunions = éléments de départ de type réunion rattachés à l'étape, en lecture, avec un lien vers l'onglet Modules ;
  - activités, si la méthode en propose ;
  - « Plus d'options » : responsable, durée, exception, prérequis avancés.

  Les sections « Points », « Livrables » et « Réunions » sont remplacées plus tard par `SM-10`, `SM-13` et `SM-15`, chacune par un fichier propre et une ligne d'import.
- **Dupliquer une étape.** La copie reçoit une clé neuve, qu'**aucune version antérieure** de la méthode n'a employée (cible §4.7).
- **Rétablir une étape retirée d'une version antérieure.** L'action reprend volontairement son ancienne clé (cible §4.7) : c'est le contrepoids de la clé neuve.
- **Suppression contrôlée.**
  - Une confirmation liste ce qui cite l'étape (prérequis, livrables attendus, éléments de départ). Elle dit : « les projets des versions publiées ne changent pas ».
  - « Annuler le retrait » reste offert jusqu'à la modification suivante (E07, H-E16).
- **« Plus d'options ».** L'éditeur ouvre sur la frise. Les 9 onglets restent accessibles, avec les **mêmes noms accessibles**, derrière « Plus d'options ▸ Réglages détaillés » : rien n'est retiré (§49).
- **`canonicalJson`** n'est plus recalculé à chaque rendu (`DraftEditor.tsx:259`).
- **e2e.** Une aide commune `ouvrirReglagesDetailles(page)` [P] dans `tests/e2e/`. Les specs qui ouvrent un onglet de l'éditeur l'appellent d'abord.

**Fichiers.**
- `src/renderer/features/studio/DraftEditor.tsx` (file 942) ; `ViewsPhasesEditor.tsx`, `studio.css` (file 941) ; `mots-methodes.ts` (ajout) ; `src/core/studio/editing.ts` ; nouveaux `PhaseTimeline.tsx` et `StepPanel.tsx`.
- **Specs e2e** de la liste de `SM-00b` qui ouvrent un onglet de l'éditeur. Relevé partiel [V exécuté] : `studio`, `studio-2`, `stu-jalons`, `stu-depart`, `stu-bibliotheque`, `stu-migration-copie`, `e-methode-assistant`, `packs`, `milestone-suggestion`, `workflow-models`, `phase-roles`, `project-form`, `view-columns`, `transition-scope`, `pil-champ-personne`. Plus l'aide commune.

**Critères d'acceptation.**
1. Créer 4 étapes, les renommer, déplacer, dupliquer et retirer, **au clavier seulement**. Chaque déplacement est annoncé (« Étape déplacée en position 3 sur 5 »).
2. Retirer une étape citée demande une confirmation qui liste les citations. « Annuler le retrait » rend l'état d'avant.
3. Une étape retirée en 1.0 puis rétablie en 1.1 garde sa clé de 1.0. Une étape neuve reçoit une clé qu'aucune version n'a employée.
4. Aucune clé ni aucun JSON n'est visible dans la vue simple.
5. Les 9 onglets restent accessibles.
6. **Mêmes parcours e2e. Sélecteurs mis à jour par l'aide commune. Diff des specs relu au moment C. Toute la liste de `SM-00b` est verte.**
7. Déplacer une étape parmi 30 prend 100 ms au plus (§3.6).

**Essais.**
- Unitaires : `tests/unit/sm05-etapes-edition.test.ts` (dupliquer, clé neuve, rétablir, impacts d'un retrait).
- Écran : `tests/unit-web/sm05-frise.test.ts`.
- e2e : `tests/e2e/sm05-frise.spec.ts`.
- Robustesse §40 : suppression d'une phase utilisée.
- Performance : la mesure de `SM-00b`, rejouée.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-00a`, dont le contrôle de cohérence des quatre documents (§59) ; `SM-00c` (maquette) ; `SM-00b` ; rang d'`ap-T11` dans la file 942.
- En parallèle avec : `SM-01`, `SM-04`.
- Bloqué par : aucune question. Le mot « Étape » est appliqué par `SM-27`.

**Estimation : 40 à 60 $ [H].** L'adaptation des e2e est comprise.

### Vague 2

#### SM-02 — Migration sans perte (M1) et étapes inatteignables (P1 généralisé) — §25 ; UC-14

**Objectif.**
- Un retour arrière rend **toutes** les colonnes des phases.
- Une migration ne mène plus à un projet dont une étape ne peut plus être atteinte.

**Ce qui existe et sert de base [V lu].**
- L'instantané `PhaseRowSnapshot` (`project-migration.ts:33-39`) n'a pas `planned_end`.
- La migration garde `project.currentPhase` (`:175`).
- `sync()` insère les nouvelles phases en `pending` (`core/phases.ts:109`).
- Seule la phase courante se décide. La suivante est `def.phases[index + 1]` (`:344`, `:358`).
- La clôture exige que toutes les phases soient `passed` (`:400`).
- Le plan ne bloque que la disparition de la phase courante (`domain/migration.ts:134-136`).
- Sondes exécutées hors du dépôt par la relecture [V par la relecture] :
  - P1 : insertion avant l'étape en cours ;
  - R1 : toutes passées, « bilan » ajouté à la fin → courante `null`, `phasesComplete=false`, `canClose=false` ;
  - R2 : la clôture placée en tête → `[cloture pending, cadrage passed, realisation active]`.

  Dans les trois cas, le plan de migration a `blocking=[]`.

**Défaut requalifié.** Après une migration, **une étape non passée n'est plus atteignable depuis l'étape courante**. Trois cas :
- (a) une étape est **insérée** avant l'étape courante (P1) ;
- (b) une étape non passée est **déplacée** avant l'étape courante (R2) ;
- (c) une étape est **ajoutée quand le projet n'a plus d'étape courante**, parce que toutes sont passées (R1).

S'y ajoute un quatrième cas [V lu, non exécuté] :
- (d) une étape **déjà passée** placée après l'étape courante serait **rouverte** à la sortie de celle-ci. `core/phases.ts:358-362` met « active » l'étape suivante sans regarder son état.

**À faire.**
- **M1.** L'instantané couvre **toutes** les colonnes de `project_phases`. Un essai énumère `PRAGMA table_info` pour attraper une colonne future.
- **Détection.** `planMethodMigration` reçoit l'état des lignes `project_phases` (clé → statut), et non plus seulement `currentPhase`. La détection des cas (a) à (d) est une fonction pure, dans `domain/migration.ts`.
- **Garde temporaire [H-P2].**
  - Pour (a), (b) et (c), si la clôture n'est pas dérogeable, le plan ajoute à `blocking` une phrase par cas. Par exemple : « La nouvelle version place l’étape « X » avant l’étape en cours : ce projet ne pourrait plus être clôturé. »
  - Avec une clôture dérogeable, la migration reste permise, comme aujourd'hui.
  - Le cas (d) et les avertissements de la clôture dérogeable sont traités par `SM-21`, qui a les champs de plan déclarés par `SM-08`. `SM-02` ne change aucun contrat.
  - La garde est réversible : `SM-21` la remplace par la réponse à « Migration ».

**Fichiers.** `src/backend/modules/core/project-migration.ts` (file `core/**`) ; `src/core/domain/migration.ts`.

**Critères d'acceptation.**
1. La sonde M1 devient un essai : date prévue 2027-03-01, migration, retour arrière, et la date est bien 2027-03-01.
2. Migration puis retour arrière : les tables du projet sont identiques, Journal mis à part.
3. **P1, R1, R2 et un déplacement simple deviennent des essais.** Avec une clôture non dérogeable, la migration est refusée par la phrase du cas, et le projet reste dans sa version.
4. Avec une clôture dérogeable, ces migrations restent permises, comme aujourd'hui.
5. Une étape ajoutée **après** l'étape courante n'est pas signalée : aucun faux positif.
6. Le cas (d) est décrit par un essai qui constate le comportement actuel, pour `SM-21`.

**Essais.**
- Intégration : `tests/integration/sm02-migration-sans-perte.test.ts`, `tests/integration/sm02-impasses.test.ts`.
- e2e : `tests/e2e/sm02-migration-garde.spec.ts`.
- Non-régression : `integration/project-migration.test.ts`, `e2e/migration.spec.ts`, `e2e/stu-migration-copie.spec.ts`.
- Robustesse §40 : suppression d'une phase utilisée.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-01` (file `core/**`), `SM-00b`.
- F3D [H, fiche non suivie] touche la même fonction `migrate` et `revert` et la ligne bloquante du plan (`:94-95`). F3D est rangé avant `SM-01` dans la file.
- En parallèle avec : `SM-07`.
- Bloqué par : aucune question. Le traitement définitif attend « Migration » (`SM-21`).

**Estimation : 12 à 20 $ [H].**

#### SM-07 — Problèmes de la méthode : synthèse, liens directs, publication expliquée, garde de fermeture — §22, §40, §48 (Test E) ; UC-12, UC-13

**Objectif.**
- Afficher « 3 problèmes détectés : 1 bloquant, 2 à vérifier », avec une icône **et** du texte (§31 : jamais la couleur seule).
- Chaque problème mène à l'élément, y compris depuis la fenêtre de publication.
- Fermer l'application ne fait jamais perdre un brouillon en silence.

**Ce qui existe et sert de base [V lu].**
- Les problèmes sont déjà cliquables dans l'éditeur (`DraftEditor.tsx:108-121`, `paths.ts:28-50`).
- La fenêtre de publication est dans le même fichier (`export function PublishDialog`, `DraftEditor.tsx:123`). Elle n'est pas cliquable.
- La fenêtre de publication a une case « J’ai pris connaissance de ces alertes… », exigée quand des alertes existent (`:197-203`).
- Le chemin technique est affiché (`:116`).
- Aucun gestionnaire de fermeture de fenêtre : `main.ts:149` n'écoute que `closed`.

**À faire.**
- **Extraire `PublishDialog` dans `PublishDialog.tsx`, sans changement de comportement.** Les lots suivants (`SM-06` pour la note, `SM-12` pour « Ce qui change ») tiennent ce fichier à leur tour.
- `ProblemSummary.tsx`, utilisé dans l'éditeur et dans la fenêtre de publication. Les problèmes y sont cliquables.
- Les messages zod sont traduits en français (`src/core/studio/issue-text.ts` [P]). Le chemin technique n'est plus montré. « Vérifier la méthode » remplace le mot technique.
- **Confirmation des points « à vérifier » dans le geste de publication [H-P17].** Le bouton dit « Publier la version ‹v› malgré ‹n› point(s) à vérifier », au lieu d'une case séparée.
  - La confirmation reste explicite et rien n'est retiré (§49). Sans point à vérifier, le bouton garde son texte actuel.
  - Raison : tenir le Test A (§48) sans masquer d'avertissement (§22 garde « étape vide » parmi les avertissements).
- **Fermeture de la fenêtre.** `beforeunload` côté écran et `will-prevent-unload` côté processus principal. Trois choix : « Enregistrer », « Quitter sans enregistrer », « Annuler ».
- **Pas d'enregistrement automatique [H-P10].** C'est un revirement de la cible §7, à reporter dans la cible. Raisons : il multiplierait les écritures répliquées dans `method_versions` et les conflits de `baseChecksum` ; la garde de fermeture suffit au §40.
- Journal technique : refus de publication.

**Fichiers.**
- `src/renderer/features/studio/DraftEditor.tsx` (file 942) ; nouveau `PublishDialog.tsx`.
- `paths.ts`, `SimulationPanel.tsx`.
- Nouveaux `ProblemSummary.tsx` et `src/core/studio/issue-text.ts`.
- `src/main/main.ts` (gestionnaire de fermeture).
- **Specs e2e** : `packs.spec`, `transition-scope.spec` (elles cochent la case [V exécuté]), `studio-garde-sortie.spec`, `studio-2.spec`.

**Critères d'acceptation.**
1. Après l'extraction, la publication se comporte à l'identique (e2e existants verts).
2. La fenêtre de publication liste les bloquants. Un clic amène à l'élément. La sonde P3 y est refusée par sa phrase.
3. Aucun message en anglais, aucun chemin technique.
4. Avec des points à vérifier, la publication se confirme par le bouton qui les nomme. Sans point, rien ne change.
5. Fermer la fenêtre avec un brouillon modifié ouvre le dialogue. « Annuler » garde la saisie. « Quitter sans enregistrer » laisse le brouillon enregistré intact en base.
6. Sans modification, la fermeture est directe.
7. Mêmes parcours e2e, sélecteurs mis à jour, diff relu.

**Essais.**
- Écran : `tests/unit-web/sm07-synthese.test.ts`.
- e2e : `tests/e2e/sm07-problemes.spec.ts`, `tests/e2e/sm07-fermeture.spec.ts`.
- Robustesse §40 : fermeture pendant une modification.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-05` (`DraftEditor.tsx`), `SM-01` (barrière métier), `SM-04`.
- En parallèle avec : `SM-02`.
- Bloqué par : aucune question.

**Estimation : 20 à 30 $ [H].**

### Vague 3

#### SM-03 — Confidentialité (D-60 (14)) et lecture sans écriture (D-61) — UC-09, UC-20, UC-36, UC-42

**Objectif.**
- Un compte à lecture partielle n'apprend rien d'un projet ni d'un élément qu'il ne lit pas.
- Une lecture n'écrit plus dans une table répliquée.

**Ce qui existe et sert de base [V lu].**
- **Garantie écrite non tenue.** Le service d'accès annonce des listes filtrées, « objets lus seulement ; un objet non lu n'est ni nommé ni compté » (`access/service.ts:155`). Or il ne filtre que `failing` (`:1409-1411`).
- Le texte de `all_items` (« N sur M conforme(s) », `domain/phases.ts:48`) et celui de `min_items` (« N élément(s) pour M attendu(s) », `:60`) comptent tous les éléments. Le drapeau `ok` aussi.
- `projectCount` compte **tous** les projets, corbeille comprise (`methods.ts:49`, `COUNT(*) FROM projects` sans `deleted_at` ; colonne `projects.deleted_at`, `core/migrations.ts:401`).
- `overview()` et `closureOverview()` écrivent par `sync()` (`core/phases.ts:99-115`, appelé en `:138` et `:398`). Le portefeuille lit directement `project_phases` (`portfolio/service.ts:171`, « même lecture que `PhaseService.rows`, recopiée », et `:474`).

**Moment A.** Le sort d'uc08-LST est décidé (`SM-00a`) :
- **intégrée** : `SM-03` emploie son mécanisme de filtrage et ne touche que `methods.ts`, `domain/phases.ts`, `core/phases.ts` et le portefeuille ;
- **abandonnée** : la fonction est transférée d'UC08 à `SM-03` (ligne du registre déplacée), et `access/service.ts` est pris à son rang dans la file 932.

**À faire.**
- **`projectCount`.** Les projets à la corbeille sont exclus. Pour un compte à lecture partielle, seuls les projets lus sont comptés. L'événement `deprecated`, réservé à l'administrateur (`backup/audit.ts:6-8`), garde le total.
- **Textes des prérequis.** `all_items` et `min_items` sont recalculés **sur les seuls éléments lus**.
- **Drapeau `ok`.** Il reste calculé sur tous les éléments : le passage reste vrai pour tout le monde. Pour un compte à lecture partielle dont le contrôle couvre des éléments non lus, l'écran dit « Vérification incomplète : votre compte ne lit pas tous les éléments concernés. » Il n'affiche alors ni « Rempli » ni « Non rempli », ni nombre, ni nom [H-P16, O].
- **Lecture sans écriture.**
  - `overview()` et `closureOverview()` n'écrivent plus rien.
  - Les lignes manquantes sont calculées en mémoire par une fonction pure partagée (`src/core/domain/phase-rows.ts` [P]), employée par les écrans des phases **et par le portefeuille**.
  - Les lignes ne sont écrites qu'aux points d'écriture : création (initialisation), décision, plan, rôle, migration.
  - La réception d'un `.posprojet` n'écrit rien de plus : ses lignes viennent du fichier, les manquantes sont complétées en mémoire et écrites à l'écriture suivante.

**Fichiers.**
- `src/backend/modules/core/methods.ts` et `core/phases.ts` (file `core/**`).
- `src/core/domain/phases.ts` ; nouveau `src/core/domain/phase-rows.ts`.
- `src/backend/modules/portfolio/service.ts` (passage ; F clos, responsable à relever).
- `src/backend/modules/access/service.ts`, seulement si uc08-LST est abandonnée.

**Critères d'acceptation.**
1. Un compte qui ne lit qu'un projet sur trois voit `projectCount` ≤ 1. Un projet à la corbeille n'est pas compté.
2. Un compte qui ne lit que le type « réunion » voit des textes `all_items` et `min_items` qui ne comptent que les réunions. Si le contrôle couvre des éléments non lus, il voit la phrase « Vérification incomplète… » et jamais « 1 sur 1 conforme(s) » à côté de « Non rempli ».
3. `phases.overview` et `phases.closureOverview` font **0 écriture**, mesuré par `total_changes()` avant et après, et n'émettent aucune opération répliquée.
4. Sur les projets de référence de `SM-00b`, **dont un projet sans lignes de phases**, l'affichage est identique avant et après : onglet des phases, clôture, **indicateurs du portefeuille** (`portfolio/service.ts:465-480`) et cockpit.

**Essais.**
- Intégration : `tests/integration/sm03-d60-methodes.test.ts`, `tests/integration/sm03-d60-controles.test.ts` (`all_items`, `min_items`, `ok`, corbeille), `tests/integration/sm03-lecture-sans-ecriture.test.ts`.
- Non-régression : `integration/phases.test.ts`, `e2e/stu-jalons.spec.ts`, essais du portefeuille.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-02` (file `core/**`), `SM-00b`, sort d'uc08-LST.
- En parallèle avec : aucun lot du Studio (file `core/**`).
- Bloqué par : aucune question (D-60 (14), confirmée par D-114).

**Estimation : 15 à 25 $ [H].**

### Vague 4

#### SM-06 — Versionnement : Archiver, brouillon archivé, note de version, auteur — §23, §26 ; §34 Lot 3 ; UC-13, UC-37

**Objectif.**
- Avoir les états Brouillon, Publiée et Archivée.
- Rendre une version publiée immuable dans toutes ses colonnes.
- Ne plus jamais effacer un brouillon, sans casser la création, l'import ni la reprise d'un projet.

**Décisions appliquées, sans question.**
- **« Archiver » et « Archivée »** sont imposés par la mission (§4, §23), confirmée par D-133.
- **Un brouillon abandonné est archivé, restaurable.** C'est l'application au Studio de D-64 (1), « un seul mot, restaurable, pas de suppression définitive (D-60 (2) maintenu) » [D].
- H-A3 de la cible devient l'application de ces décisions. Seul le mécanisme reste une hypothèse [H-P11].

**Ce qui existe et sert de base [V lu].**
- `methods.deprecate` et `methods.reinstate` (`methods.ts:453-499`).
- La numérotation est calculée sur toutes les lignes de la clé (`:247-248`).
- Refus si la version existe (`:262-263`) ou si la clé est prise (`:252-254`).
- Un import échoue avec `CONFLICT` si un brouillon occupe la place (`:363-368`).
- `deleteDraft` fait un `DELETE` réel (`:332-339`).
- `projectfile/verify.ts:315` dit « … en brouillon : publiez-la ou supprimez-la ».
- Retours arrière techniques par `deleteDraft` : `guided-flow.ts:224-238` et `DraftEditor.tsx:408-412`. Abandon : `DraftEditor.tsx:472`.
- Libellé « Dans l’espace, dépréciée » (`LibraryDialog.tsx:20`).
- Résumés enregistrés au Journal : `methods.ts:474`, `:495`, affichés tels quels (`projects/history-text.ts:104-113`).

**À faire.**
- **Migration `core.0014_method_release` [P].**
  - Colonne `release_note` sur `method_versions`.
  - Le déclencheur protège aussi `name`, `description`, `origin`, `created_by`, `published_*` et `release_note`.
  - **Table d'archive des brouillons** `method_draft_archive` (identifiant UUID, `method_key`, `version`, `name`, `definition`, `checksum`, `origin`, `archived_at`, `archived_by`). Portée espace, déclarée comme `method_versions` (portées et tables répliquées de `core/index.ts`, classement `f1a`).
- **Archiver un brouillon** = déplacer sa ligne de `method_versions` vers la table d'archive, dans une seule transaction. **La place clé@version est libérée.** Conséquences :
  - la numérotation, calculée sur `method_versions`, ne saute plus ;
  - recréer la même version est possible ;
  - importer la même clé@version est possible ;
  - un `.posprojet` bloqué par un brouillon à la même place se débloque en archivant ce brouillon. Le message de `verify.ts:315` devient « … en brouillon : publiez-la ou archivez-la, puis recommencez. Rien n’a été modifié. »
- **Restaurer un brouillon archivé.** Il revient en brouillon à la même version si elle est libre et supérieure à la dernière publiée. Sinon, il prend la version mineure suivante libre, et la personne en est prévenue.
- **Plus d'effacement technique.**
  - `methods.createDraft` accepte une `definition` initiale facultative, dans une seule transaction.
  - L'assistant et le chemin de conflit l'emploient. Leurs appels `deleteDraft` (`guided-flow.ts:238`, `DraftEditor.tsx:412`) sont retirés.
  - Un échec ne laisse rien, ni brouillon ni archive.
  - La définition voyage dans les paramètres de l'opération : le rejeu est identique [H].
- **Contrat, tout facultatif.**
  - `deleteDraft` reste au contrat pour le rejeu d'anciennes opérations ; il archive.
  - Nouvelles méthodes : `methods.archiveDraft`, `methods.restoreDraft` et `methods.archiveMethod` (toutes les versions publiées, un seul motif).
  - `methods.publish` reçoit `note`.
  - `MethodVersionSummary` expose `createdBy`, `publishedBy` et `releaseNote`.
- **Écrans.**
  - « Archiver… », « Restaurer » et « Archivée » remplacent « Déprécier… », « Remettre en service » et « Dépréciée » (`StudioPage.tsx:67-68`, `method-choices.ts:14`, `LibraryDialog.tsx:20`, `mots-methodes.ts:14`).
  - Le texte d'abandon ne dit plus « supprimé définitivement » (`mots-methodes.ts:43-47`).
  - La page d'une version montre « Version actuelle 2.1 » et « Brouillon 2.2 » côte à côte, et une rubrique repliée **« Brouillons archivés »** (à dessiner dans le cahier E, E12).
  - « Restaurer » une version porte une phrase : « la version redevient proposée ; pour repartir de son contenu : Nouvelle version ».
  - « Nouvelle version » est offerte depuis **toute** version.
  - Le champ « Note de version » apparaît dans `PublishDialog.tsx`.
- **Journal.** Actions `archived`, `restored` et `draft_archived`, avec leurs libellés (file 944). La note est dans `published`.
- **Journal mixte [H-P18].** Les événements ne changent jamais : les anciennes lignes gardent « dépréciée » et « remise en service ». La limite est écrite dans le guide et les notes de version.

**Fichiers.**
- Base et noyau : `src/backend/modules/core/{migrations,methods}.ts` (file `core/**`) ; `src/backend/modules/core/index.ts`.
- Contrats : `src/core/contracts/api/core.ts`, `src/core/contracts/entities.ts` (file 943).
- Droits et inventaires : `catalog.ts`, `access.test.ts` (file 930) ; `recovery-fields.ts` (file 934) ; `tests/integration/f3b-garde-inventaire.test.ts` ; `tests/unit/f1a-classement-tables.test.ts` ; `tests/unit/migrations-frozen.test.ts` ; `src/core/journal/action-labels.ts` (file 944).
- Écrans : `StudioPage.tsx`, `MethodViewer.tsx`, `CreateDialogs.tsx`, `LibraryDialog.tsx` (file 941) ; `src/renderer/features/projects/method-choices.ts` ; `mots-methodes.ts` ; `DraftEditor.tsx` (file 942) ; `PublishDialog.tsx` ; `guided-flow.ts` ; `CreateMethodWizard.tsx`.
- Fichier du projet : `src/backend/modules/projectfile/verify.ts`, message de `:315`, par passage.
- **Specs e2e** : `method-deprecation.spec`, les 3 fichiers qui citent « Abandonner ce brouillon » [V exécuté], ceux qui citent « Remettre en service », `e-methode-assistant.spec`.

**Critères d'acceptation.**
1. Une requête SQL directe `UPDATE method_versions SET name = …` sur une version publiée échoue.
2. Archiver un brouillon le retire de la liste et le montre sous « Brouillons archivés ». « Restaurer » le rend identique (même empreinte).
3. Après l'archivage du brouillon 1.1 : on peut recréer 1.1, le numéro suivant ne saute pas, un import de la même clé@1.1 passe, et un `.posprojet` bloqué par ce brouillon est accepté.
4. Un échec de l'assistant après la création ne laisse aucun brouillon, archivé ou non.
5. La note est enregistrée et relue. L'auteur est affiché.
6. Une version archivée n'est plus proposée aux nouveaux projets ni comme cible de migration. Ses projets continuent.
7. `method-deprecation.spec` suit le même parcours avec les nouveaux mots. Les specs de la liste de `SM-00b` sont vertes.
8. Les deux espaces de référence s'ouvrent et migrent.
9. Un ancien événement du Journal s'affiche comme avant. Les nouveaux emploient les nouveaux mots.

**Essais.**
- Intégration : `tests/integration/sm06-versionnement.test.ts`, `tests/integration/sm06-archive-brouillon.test.ts` (critères 2 à 4).
- Unitaires : `tests/unit/sm06-migration-core-0014.test.ts`.
- e2e : `tests/e2e/sm06-archiver.spec.ts`.
- Migration de base : depuis les deux espaces de référence.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-03` (file `core/**`), `SM-07` (`DraftEditor.tsx`, `PublishDialog.tsx`) ; F3D [H] (`entities.ts`).
- En parallèle avec : aucun lot du Studio.
- Bloqué par : aucune question.

**Estimation : 35 à 55 $ [H].**

**[O] Limites au rejeu.**
- Un poste ancien qui reçoit `deleteDraft` efface chez lui.
- Un poste ancien refuse `methods.publish` reçu avec `note` : les paramètres sont des `z.strictObject`.

La compatibilité suppose le même contrat des deux côtés (D-67). C'est une limite acceptée tant que l'équipe est arrêtée (RC-3).

### Vague 5

#### SM-08 — Contrat v2 : format, lecteur, deux accès, identité, consommateurs, crochet, parité — §11, §12 ; §34 Lots 1 et 2 ; UC-07 à UC-14, UC-42

**Objectif.**
- Une méthode peut porter les objets neufs de la cible §4.4, tous facultatifs : livrables, réunions attendues, points de validation multiples, criticité, règles « Si… alors… ».
- Toute version v1 stockée est lue, copiée et interprétée **exactement** comme aujourd'hui.

**Ce qui existe et sert de base [V].**
- Le schéma v1 (`method.ts:486-515`), figé. Il refuse `formatVersion` 2 [V exécuté par l'inventaire : « définition formatVersion 2 : ok=false »].
- `parseDefinition` sert à la fois l'API (`record()`, `methods.ts:114-116`) et le moteur (`:118-133`).
- `createDraft` copie `source.definition` (`:247`). Un import identique est reconnu par l'empreinte (`:362-363`).
- Consommateurs qui revalident **toute** la définition avec le schéma v1 strict [V exécuté, `grep`] :
  - `src/core/risks/config.ts:114`, par `validateMethodBlock` (`risks/index.ts:29`) ;
  - `src/core/finance/config.ts:132` (`finance/index.ts:25`) ;
  - `src/backend/modules/core/projects.ts:61` : copie L5-3, qui revient en silence à un simple pointeur.
- Constante `METHOD_FORMAT_VERSION` employée par :
  - `core/extensions/manifest.ts:55` ;
  - `backend/modules/extensions/service.ts:2280` ;
  - `core/packs/format.ts:142` ;
  - `core/studio/guided.ts:636` ;
  - `methods.ts:55`.
- La filiation existe déjà en colonne : `derived_from_key` (`core/migrations.ts:332-375`).

**Statut du contrat.**
- Le format v2 est **provisoire jusqu'à `SM-25`**. Aucune version v2 n'est publiée dans un espace réel avant la livraison.
- `SM-08b` le révise après les réponses « Migration », « Rétroactif » et « Durées » si elles arrivent après le début de `SM-08`.
- `SM-24a` (écart avec la méthode DSI) passe avant `SM-08` si la source est désignée à temps.

**À faire.**
- **Inventaire au moment A** : `grep -rn "MethodDefinitionSchema\|METHOD_FORMAT_VERSION\|buildPack" src`.
- **Schéma v2** dans un nouveau `src/core/contracts/method-v2.ts`. Le schéma v1 ne change pas.
- **Lecteur** `readMethodDefinition` dans un nouveau `src/core/domain/method-reader.ts`.
- **Deux accès distincts [H-P3].**
  - `storedDefinition()` : la définition stockée, rendue par `methods.get` et copiée par `createDraft`.
  - `interpretedModel()` : le modèle interprété, valeurs par défaut v2 remplies, réservé au moteur.

  `parseDefinition` est scindé en conséquence. Le Studio n'édite et ne copie jamais le modèle interprété.
- **Constantes.** `METHOD_FORMAT_VERSION` reste 1 et veut dire « v1 ». `METHOD_FORMAT_LATEST = 2` désigne la version la plus récente lue.
- **Consommateurs**, par passages annoncés :
  - `risks/config.ts` et `finance/config.ts` valident par le lecteur, v1 ou v2. E est clos : COORD ;
  - `projects.ts:61` lit par le lecteur : plus de repli silencieux, refus clair si le format est inconnu ;
  - `packs/format.ts` garde la v1 pour les packs d'éléments (G) ;
  - `extensions/manifest.ts` et `extensions/service.ts` déclarent leur compatibilité avec `METHOD_FORMAT_LATEST` (moment B avec N, actif).
- **Écriture minimale** (H-A2) : un brouillon reste en v1 tant qu'il n'emploie aucun objet neuf.
- **Identité et filiation hors de la définition [H-P15].**
  - Colonnes `method_uid` et `derived_from_version` sur `method_versions` (`core.0015_method_lineage`), sur le modèle de `derived_from_key`.
  - Elles sont exportées dans `lineage` (`SM-14`). La v1 reste intacte : copier une v1 donne une v1.
  - L'uid est donné dans les paramètres de l'opération, calculé avant l'appel, comme la clé et la version de l'assistant (`guided-flow.ts:205`). Le rejeu donne donc le même uid sur chaque poste [H].
  - Les méthodes existantes n'ont pas d'uid.
- **Règle de collision**, appliquée par `importDefinition` :
  - même clé et deux uid : même uid = nouvelle version de la même méthode ; uid différent = autre méthode, une clé de remplacement est proposée ;
  - un côté **sans uid** (les 19 fournies, toute méthode antérieure à `SM-08`) : règle actuelle. Même version et même empreinte = identique ; sinon refus, avec une clé de remplacement proposée.
  - Les préfixes `builtin.` et `pret.` restent réservés.
- **`meta` v2** ne porte que `appliesTo` (§15, question 2). Y répondre fait passer le brouillon en v2, ce que dira la question « Format ».
- **Contrôle croisé des objets neufs** : références existantes, identifiants uniques, effets permis, opération `point` admise seulement dans `when`, niveau « info » interdit à une sortie et à la clôture. Le champ `phase` d'un livrable ou d'une réunion attendue est **requis** : `null` = vérifié à la clôture ; absent = erreur de structure [P, à reporter dans la cible].
- **Bornes v2** à l'écriture. **Extension du générateur de `SM-00b` aux objets v2** (livrables, réunions attendues, règles).
- **Ajouts d'API, tous facultatifs**, déclarés ici pour stabiliser le contrat :
  - `phases.decide.pointKey` ;
  - `items.create/update.methodElement` ;
  - `projects.create.starters`, avec identifiants calculés avant l'appel [H] ;
  - `projects.obligations` (lecture) ;
  - `studio.diff` (lecture, `api/studio.ts`) ;
  - champs facultatifs de `MigrationPlan` ;
  - `meetings.schedule.methodElement`.
- **Crochet de module** pour `SM-13` : `createStarterItems` [P], facultatif, dans `BackendModule` (`src/backend/modules/types.ts`). Le noyau l'appelle dans sa transaction sans importer le module, sur le modèle de `validateMethodBlock` (`types.ts:749`).
- **Inventaires.** Tous les nouveaux paramètres d'écriture sont classés dans `recovery-fields.ts`. Les nouvelles lectures sont inscrites au catalogue.
- **Journal technique** : erreur de chargement (empreinte invalide, format trop récent).
- **Documentation.** ADR « Format de méthode v2, lecteur multi-versions, règles conditionnelles » [P] ; ligne au journal des contrats ; sections « Format », « Lecteur » et « Identifiants » de `STUDIO_ARCHITECTURE.md`.
- **Aucune donnée de présentation** (position, coordonnée) dans le schéma (§20).

**Fichiers.**
- Contrat et lecteur : `src/core/contracts/method.ts` (union, constante) ; nouveaux `method-v2.ts`, `method-reader.ts`, `src/core/studio/ids.ts` ; `src/core/domain/method-model.ts` ; `method-validation.ts` (file 941).
- Noyau : `src/backend/modules/core/{methods,migrations,projects}.ts` (file `core/**`).
- API et types : `src/core/contracts/api/{core,meetings,studio}.ts` ; `entities.ts` ; `src/backend/modules/types.ts`.
- Par passages : `src/core/risks/config.ts`, `src/core/finance/config.ts`, `src/core/packs/format.ts`, `src/core/extensions/manifest.ts`, `src/backend/modules/extensions/service.ts`.
- Inventaires et droits : `recovery-fields.ts` ; `f3b-garde-inventaire.test.ts` ; `catalog.ts` et `access.test.ts` ; `migrations-frozen.test.ts`.
- Générateur : `tests/fixtures/studio-volumineuse.ts`.
- Documentation : `docs/ARCHITECTURE_DECISIONS.md` ; `docs/CONTRACTS.md`.

**Critères d'acceptation.**
1. La parité `SM-00b` montre 0 différence, ou chaque différence est une ligne de `ECARTS.md`.
2. Pour chacune des 19 méthodes, la partie v1 du modèle interprété est identique à la définition stockée.
3. Une définition v1 dont seul `formatVersion` passe à 2 est valide et interprétée à l'identique.
4. `formatVersion` 3, ou une clé inconnue, est refusé par une seule phrase, celle du cahier : « Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. »
5. **Copier une v1 donne une v1 : même contenu hors `key`, `version` et `name`.** Un brouillon sans objet neuf garde la forme v1 et la même empreinte. L'empreinte d'un import identique est inchangée. Au premier objet neuf, le brouillon passe en v2 sans que la personne le voie.
6. Un identifiant en double, une référence cassée ou un effet interdit est bloquant.
7. Une version stockée qui dépasse les bornes, insérée directement en base, reste lisible.
8. Les anciens appels, sans les nouveaux paramètres, se comportent comme aujourd'hui.
9. Le cycle complet sur une méthode v2 fonctionne par l'API : création, publication, projet, réouverture.
10. **Une méthode v2 qui porte un bloc risques ou finance se valide et se publie.**
11. **La copie partielle (L5-3) d'un projet sur une méthode v2 garde la définition embarquée.**
12. **(Critère 3b de `SM-01`)** Les parties v2 du jeu du §33, multipliées par le facteur du §3.6, sont acceptées.
13. Une erreur de chargement produit une ligne du journal technique, sans donnée interdite.
14. Un essai `grep` prouve qu'aucun fichier n'appelle `MethodDefinitionSchema` hors du lecteur.
15. Collisions : même uid, uid différent, sans uid. Chaque cas a son essai.

**Essais.**
- Unitaires : `tests/unit/sm08-lecteur.test.ts`, `tests/unit/sm08-ecriture-minimale.test.ts`, `tests/unit/sm08-un-seul-lecteur.test.ts`.
- Intégration : `tests/integration/sm08-parite.test.ts`, `tests/integration/sm08-v2-cycle.test.ts`, `tests/integration/sm08-consommateurs.test.ts` (risques, finance, L5-3), `tests/integration/sm08-collisions.test.ts`.
- Robustesse §40 : identifiant dupliqué, import d'une version future.
- Performance : lecture des 19 méthodes × 100 dans le cache.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-06` (contrats, file `core/**`), `SM-01`, `SM-00b` ; contrôle de cohérence de `SM-00a` ; `SM-24a`, si la source DSI est désignée à temps.
- En parallèle avec : `SM-09`.
- Bloqué par : **« Format » (Q-ARC-1)** et **« Validations » (Q-ARC-2)**. La liste des niveaux d'un point est enregistrée dans le format.

**Estimation : 55 à 85 $ [H].**

#### SM-09 — Galerie de méthodes — §13, §14 ; §34 Lot 4 ; UC-04, UC-13

**Objectif.**
- Afficher des cartes par section : « Fournies avec Project OS », « Méthodes de l’espace », « Importées » et « Archivées » (repliée).
- Proposer une recherche.
- Proposer sur chaque carte : Utiliser, Ouvrir, Copier, Nouvelle version, Archiver, Exporter.
- Proposer quatre chemins de création, « Adapter une méthode existante (recommandé) » en premier.

**Ce qui existe et sert de base [V].**
- Le tableau du catalogue (`StudioPage.tsx:278-356`).
- Copier, Nouvelle méthode, « Créer ma méthode », Exporter.
- `LibraryDialog.tsx` et l'import (`PackDialogs.tsx`).
- Le choix de la méthode, seulement dans `NewProjectWizard.tsx`, avec `builtin.simple` par défaut (`:24`).

**À faire.**
- `MethodGallery.tsx` et `MethodCard.tsx`. Le tableau reste derrière « Plus d'options » (§49).
- Recherche (E01). Page 1 d'« Adapter » : choisir la méthode à adapter (E02).
- **Utiliser.** Ouvre la création de projet avec la méthode et la version déjà choisies. La création passe toujours par `projects.create`.
- **Archiver une méthode entière**, par `methods.archiveMethod` (`SM-06`).
- **Boutons selon les droits : REV-ST-3 (b) [D]**, « boutons absents sans droit », actée par le propriétaire (« Tout acter », `docs/revue/REVUE_2026-10-20.md:149`).
  - Une entrée qui demande un droit que le compte n'a pas est **absente**, jamais grisée.
  - « Désactivé, avec sa raison » est réservé aux causes qui ne tiennent pas aux droits (par exemple « Seule une version publiée s’exporte »).
  - RC-2 (« on a surement plus besoin de droit ») ne la contredit pas : si la grille des droits est simplifiée plus tard, le masquage n'a plus d'effet. Dans un espace d'une seule personne, l'administrateur voit tout.
- **Méthode par défaut.** Elle reste la constante actuelle (H-P13, §2.2).
- **Attribut `data-method`** gardé sur les cartes : les e2e existants s'en servent.

**Fichiers.**
- `src/renderer/features/studio/{StudioPage,CreateDialogs,LibraryDialog,PackDialogs}.tsx`, `labels.ts` (file 941) ; nouveaux `MethodGallery.tsx` et `MethodCard.tsx`.
- `src/renderer/features/projects/NewProjectWizard.tsx` (paramètre de présélection seulement ; zone U ou COORD, à relever) ; `method-choices.ts`.
- **Specs e2e** : `studio`, `stu-bibliotheque`, `packs`, `stu-export-anonyme`, `method-deprecation` (liste de `SM-00b`).

**Critères d'acceptation.**
1. Les quatre sections sont visibles. « Archivées » est repliée.
2. La recherche filtre les cartes. Sans résultat, une phrase et « Effacer la recherche ».
3. « Utiliser » crée un projet sur la version choisie.
4. Les quatre chemins de création sont présents. « Adapter » liste les méthodes à adapter.
5. Un compte en lecture seule **ne voit** ni « Archiver » ni « Publier ».
6. Mêmes parcours e2e, sélecteurs mis à jour, diff relu.
7. La galerie de 30 méthodes s'ouvre en 1 s au plus.

**Essais.**
- Écran : `tests/unit-web/sm09-galerie.test.ts`.
- e2e : `tests/e2e/sm09-galerie.spec.ts`.
- Performance : ouverture du Studio.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-06`.
- En parallèle avec : `SM-08`.
- Bloqué par : aucune question.

**Estimation : 25 à 40 $ [H].**

### Vague 6

#### SM-10 — Points de validation : plusieurs par étape, niveaux, exception par point, couleur — §7, §17 ; §34 Lot 6 ; UC-09, UC-20, UC-22

**Objectif.**
- Une étape peut porter, en plus de sa décision de sortie, de 0 à N points intermédiaires.
- Chaque point a un niveau (*information*, *obligatoire*, *bloquant*) et sa propre exception.
- L'étape a une couleur, toujours affichée avec son nom.

**Ce qui existe et sert de base [V].**
- Le jalon de sortie, les prérequis et les quatre genres de décision (`core/phases.ts:50-55`). Les motifs obligatoires.
- L'évaluation dans `domain/phases.ts`, avec un seul appelant (`core/phases.ts:126`).
- `MilestoneEditor.tsx`, `milestone-editing.ts`, `PhasesTab.tsx` et `ClosurePanel.tsx`.
- Le décideur attendu est une information : il est tracé au Journal et ne bloque pas (`core/phases.ts:352-388`).

**À faire.**
- **Migration `core.0016_validation_points`.** Ajoute la colonne **`milestone_decisions.point_key`**, nulle par défaut.
  - Le nom ne finit pas par `_id` : sinon la vérification du fichier du projet jugerait « hostile » toute décision de point (`verify.ts:194`, §3.3).
  - Les événements d'une décision gardent un `entity_id` UUID (`verify.ts:244`).
- **Évaluation des points** selon la réponse à « Validations ». Le point de sortie d'une version v1 est *bloquant*.
- **Exception** portée par chaque point.
- **Couleur d'étape** (`Phase_v2.color`), dans « Plus d'options » du panneau. Elle est **toujours affichée avec le nom, jamais seule**.
- **Identifiants des prérequis neufs**, écrits seulement quand le brouillon est déjà en v2 (`milestone-editing.ts`).
- **Dupliquer et la liste des impacts d'un retrait** (`SM-05`) sont étendus aux points.
- **Écrans.** Section « Points de validation » du panneau (`StepPoints.tsx`). Côté projet, liste des points dans l'onglet Phases, avec « Décider ».
- **Performance.** Un jalon sur le jeu de mesure se calcule en 100 ms au plus. Aujourd'hui, environ 24 ms [H] (§3.6). Des tables d'accès par clé ne sont ajoutées **que si** la mesure dépasse le seuil.
- **`closure.deciderRole`** est lu aussi à la clôture. Les 8 méthodes `pret.*` le déclarent : c'est un écart inscrit dans `ECARTS.md`. L'effet est seulement une mention au Journal.
- **Journal mixte.** Les anciens résumés « Jalon « … » » (`core/phases.ts:283-284`, `:387`) ne changent pas. La limite est écrite.

**Fichiers.**
- `src/backend/modules/core/{phases,migrations}.ts` (file `core/**`) ; `src/core/domain/phases.ts`.
- `src/core/studio/milestone-editing.ts` ; `MilestoneEditor.tsx` ; nouveau `StepPoints.tsx` ; `StepPanel.tsx` (une ligne et la couleur).
- `src/renderer/features/projects/{PhasesTab,ClosurePanel}.tsx` (zone R ou COORD, CH-40, à relever).
- `migrations-frozen.test.ts`.
- **Specs e2e** : `stu-jalons`, `phases`, `milestone-suggestion` (liste de `SM-00b`).

**Critères d'acceptation.**
1. Deux points intermédiaires peuvent être décidés à tout moment pendant l'étape. La décision garde `point_key`.
2. Les décisions restent en ajout seul : le déclencheur est inchangé.
3. Un point *information* ne bloque jamais. Un point *obligatoire* empêche la sortie tant qu'il n'a pas de décision. Un point *bloquant* l'empêche sans décision favorable et sans prérequis remplis, sauf exception permise.
4. Pour une méthode v1, `integration/phases.test.ts` et la parité ne bougent pas, hors l'écart `deciderRole` inscrit.
5. **Un jalon se calcule en 100 ms au plus, mesuré jalon par jalon.**
6. Les 2 points du §39 (étape 3) se créent au Studio et se décident dans le projet.
7. La couleur s'affiche avec le nom. Aucune information n'est portée par la couleur seule.
8. **Donner, puis reprendre un projet qui porte une décision de point** : le fichier est accepté, et la décision revient intacte.

**Essais.**
- Unitaires : `tests/unit/sm10-points.test.ts` (matrice des niveaux).
- Intégration : `tests/integration/sm10-points-api.test.ts`, `tests/integration/sm10-aller-retour-fichier.test.ts`.
- e2e : `tests/e2e/sm10-points.spec.ts`.
- Migration de base : depuis les deux espaces de référence.
- Performance : un jalon.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-08` (file `core/**`), `SM-05` (panneau).
- En parallèle avec : `SM-11`, `SM-12`.
- Bloqué par : « Validations » (Q-ARC-2), par `SM-08`.

**Estimation : 35 à 55 $ [H].**

#### SM-11 — Criticité du projet — §7, §17 ; §34 Lot 7 ; UC-09, UC-11

**Objectif.**
- Désigner un champ de projet en liste comme « Criticité du projet ».
- Ses niveaux sont les options du champ, dans l'ordre.
- La criticité peut être calculée par une grille (formule `lookup` ou « si »).
- Elle est visible dans la fiche du projet et utilisable par les règles et par l'essai.

**Ce qui existe et sert de base [V].**
- Les champs de projet en liste, avec formules (`method.ts:176-206` ; une formule peut produire une liste, `:75-79`).
- L'éditeur de formules.
- Les niveaux des risques, gardés à part.

**À faire.**
- `CriticalityEditor.tsx`, placé dans « Questions du projet » : pas de nouvel onglet.
- La fonction pure `src/core/studio/criticality.ts` [P].
- **« Au moins X ».** L'intention est conservée quand la liste des niveaux d'un brouillon change. Le mécanisme est choisi par la cible : comparaison sur le rang de l'option, ou marqueur recalculé à l'enregistrement. À défaut, `SM-19` le signale.
- La fiche du projet affiche « Criticité du projet ».

**Fichiers.** `src/renderer/features/studio/FieldsEditor.tsx` ; nouveaux `CriticalityEditor.tsx` et `src/core/studio/criticality.ts` ; `src/renderer/features/projects/ProjectSheet.tsx` (zone U ou CORR-UC07, à relever).

**Critères d'acceptation.**
1. Désigner, ordonner et renommer les niveaux sans voir de clé.
2. Une méthode sans criticité ne montre rien.
3. Une criticité calculée par grille donne le niveau attendu pour 4 couples de réponses.
4. « Au moins Élevée » reste juste après l'ajout d'un niveau « Très critique » au-dessus dans le brouillon, ou un constat le dit.

**Essais.**
- Unitaires : `tests/unit/sm11-criticite.test.ts`.
- e2e : `tests/e2e/sm11-criticite.spec.ts`.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-08`.
- En parallèle avec : `SM-10`, `SM-12`.
- Bloqué par : aucune question.

**Estimation : 10 à 20 $ [H].**

#### SM-12 — Différences entre deux versions, « Ce qui change » — §25, §26 ; §34 Lot 13 (partie 1) ; UC-13, UC-14

**Objectif.** Afficher « + 2 nouveaux livrables · − 1 réunion supprimée · ~ 3 règles modifiées · ~ 1 validation modifiée » :
- avant publication ;
- entre deux versions quelconques ;
- plus tard, à l'import et à la migration.

**Ce qui existe et sert de base [V].**
- `planMethodMigration` (`domain/migration.ts:98-201`) compare les types, les champs et les états.
- Le module `studio` du dorsal sert déjà ses méthodes en lisant les méthodes par la session (`studio/packs.ts:29`, `s.methods.get`) [V lu].

**À faire.**
- La fonction pure `diffMethods(a, b)` dans un nouveau `src/core/domain/method-diff.ts`. Elle compare par identifiant :
  - étapes ajoutées, retirées, déplacées ou renommées ;
  - points et prérequis ;
  - livrables, réunions et règles ;
  - types, champs, états et transitions ;
  - rôles, vues, tableau de bord, éléments de départ et blocs.

  Pour une version v1, la comparaison se fait par position et par contenu.
- **`studio.diff` est servi par le module `studio`** (`src/backend/modules/studio/diff.ts` [P]), et non par le noyau. Le lot reste ainsi **hors de la file `core/**`**.
- **Identifiants des transitions neuves**, écrits par `WorkflowsEditor.tsx` quand le brouillon est déjà en v2.
- **Écran `ChangesView.tsx`** : dans `PublishDialog.tsx` (comparaison avec la version publiée) et dans la page d'une version (comparaison de deux versions au choix ; §39, étape 16, lecture « versions »).

**Fichiers.** Nouveaux `src/core/domain/method-diff.ts`, `src/backend/modules/studio/diff.ts` et `ChangesView.tsx` ; `src/backend/modules/studio/index.ts` (gestionnaire) ; `PublishDialog.tsx` ; `StudioPage.tsx` ou `MethodViewer.tsx` (file 941) ; `WorkflowsEditor.tsx` ; `catalog.ts` (file 930).

**Critères d'acceptation.**
1. Chaque genre d'objet est vu ajouté, retiré, modifié, déplacé ou renommé. Un simple renommage est dit « renommé, sans effet ».
2. M2 rejoué : deux versions qui diffèrent par des phases et des prérequis donnent des différences non vides. Aujourd'hui, le plan en montre 0 (B §7).
3. La même fonction sert au Studio et à l'API.
4. Dans un brouillon v2, une transition neuve reçoit un identifiant, et le diff la suit par identifiant.

**Essais.**
- Unitaires : `tests/unit/sm12-diff.test.ts`.
- Intégration : `tests/integration/sm12-diff-api.test.ts`.
- e2e : `tests/e2e/sm12-ce-qui-change.spec.ts`.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-08` (contrat `studio.diff`), `SM-07` (`PublishDialog.tsx`), `SM-06` et `SM-09` (page de version).
- En parallèle avec : `SM-10`, `SM-11`.
- Bloqué par : aucune question.

**Estimation : 20 à 35 $ [H].**

### Vague 7

#### SM-13 — Livrables nommés, catégories et création du projet en une seule fois — §7, §17 ; §34 Lot 6 ; UC-05, UC-09, UC-23

**Objectif.**
- Une étape porte des livrables **nommés**, par exemple « Note de cadrage » : description, catégorie, obligatoire ou facultatif, point de validation de rattachement.
- Le projet montre ce qui est fourni.
- Un livrable obligatoire rattaché à un point *bloquant* empêche de sortir de l'étape tant qu'il manque.

**Ce qui existe et sert de base [V].**
- `deliverableTypes`, qui ne sert qu'à l'affichage (`PhasesTab.tsx:369-386`).
- La convention des méthodes de bibliothèque : option `nature` et `min_items`.
- Les éléments de départ. **L'écran les crée un appel après l'autre** : réunions par `meetings.schedule` (module des réunions), autres éléments par `items.create` (`NewProjectWizard.tsx:138-146`).
- Les modules du dorsal sont isolés : seules des exceptions nominatives, fixées par contrat, sont permises (`scripts/check-boundaries.mjs:20-37`). Le noyau n'importe pas le module des réunions.

**À faire.**
- **Obligations.** La fonction pure `resolveObligations(modèle, réponses du projet, décisions)` dans un nouveau `src/core/domain/obligations.ts`.
  - Ici, avec les valeurs par défaut seulement.
  - Elle est **branchée ici** dans les vérifications des points, avec les champs du projet. `SM-17` ajoutera les règles sans toucher à `core/**`.
- **« Fourni » [H, à reporter dans la cible et le cahier].** Un élément rattaché dont l'état est de catégorie `done` dans le flux de son type. **Jamais la case « Terminé » du Kanban** (D-62 (1)) **ni les Règles automatiques**, qui ne font jamais avancer le projet (D-66, D-69).
- **Migration `core.0017_method_element`.** Ajoute `items.method_element`.
- **Catégories** (`deliverableCategories`). Ajouter, renommer et ordonner les catégories dans « Plus d'options » du formulaire d'un document. La catégorie est affichée dans le panneau et dans le projet.
- **Création du projet en une seule fois [P].**
  - `projects.create` reçoit `starters`. Les éléments du noyau sont créés dans la transaction du projet.
  - **Les réunions de départ passent par le crochet `createStarterItems`**, déclaré par `SM-08` et fourni par le module des réunions (passage annoncé à son responsable). Le noyau l'appelle dans sa transaction.
  - **Chaque élément est contrôlé avec la capacité de sa méthode d'API** (`items.create`, `meetings.schedule`) pour le compte qui crée le projet. Un refus annule tout, avec une phrase.
  - **Repli écrit**, si le responsable des réunions refuse le crochet : l'atomicité est limitée aux éléments du noyau. Les réunions de départ sont créées ensuite, appel par appel, avec un état visible « Réunion de départ non créée » et « Réessayer ».
- **Création de projet (E13).** « Créer le projet » passe sur la page des éléments de départ : le projet n'est créé qu'à la fin. C'est un changement de comportement, écrit dans la revue du lot.
- **Compte « ‹N› sur ‹M› fournis ».** Il est calculé **après le filtrage des droits**. Si des éléments non lus sont concernés, la règle de `SM-03` s'applique (« Vérification incomplète… »).
- **Dupliquer et la liste des impacts d'un retrait** sont étendus aux livrables.
- **Écrans.** Section « Documents / Livrables » du panneau (`StepDeliverables.tsx`). Côté projet, « Livrables attendus : 2 sur 6 fournis », avec « Joindre un élément ».
- **Avancement.** Les nombres d'avancement ne changent pas [H-P6].

**Fichiers.**
- Nouveau `src/core/domain/obligations.ts` ; `src/core/domain/phases.ts`.
- `src/backend/modules/core/{phases,items,projects,handlers,migrations}.ts` (file `core/**` ; `handlers.ts` est aussi visé par F3D [H]).
- `src/backend/modules/meetings/index.ts` (fourniture du crochet, par passage).
- Nouveau `StepDeliverables.tsx` ; `StepPanel.tsx` (une ligne).
- `src/renderer/features/projects/{PhasesTab,NewProjectWizard}.tsx`.
- `migrations-frozen.test.ts`.
- **Specs e2e** : `stu-depart`, `stu-bibliotheque` et les specs de création de projet (liste de `SM-00b`).

**Critères d'acceptation.**
1. Six livrables, avec description et catégorie, se créent au Studio sans clé visible (§39, étape 4). Les catégories sont gérées et affichées.
2. Une panne injectée après le troisième élément ne laisse **ni projet ni élément**, réunions comprises. En cas de repli : ni projet ni élément du noyau ; les réunions restent visibles « non créées », et la limite est écrite.
3. Un droit refusé pour un seul élément n'en crée aucun.
4. Un livrable obligatoire bloque la sortie *bloquante* jusqu'à ce qu'un élément rattaché soit dans un état de catégorie `done`. Le message nomme le livrable. **La case « Terminé » du Kanban et les Règles automatiques n'ont aucun effet sur un livrable.**
5. Un livrable facultatif ne bloque jamais.
6. Les méthodes v1, et la convention `nature` de la bibliothèque, ne changent pas (parité).
7. Les compteurs du tableau de bord sont identiques sur les projets de référence.
8. Un compte à lecture partielle ne voit dans la liste **et dans le compte** que les éléments rattachés qu'il lit (D-60 (14)).
9. **Donner, puis reprendre un projet** dont un élément porte `method_element` : le fichier est accepté, et le rattachement revient intact.

**Essais.**
- Unitaires : `tests/unit/sm13-obligations.test.ts`.
- Intégration : `tests/integration/sm13-livrables-api.test.ts`, `tests/integration/sm13-creation-atomique.test.ts`, `tests/integration/sm13-d60-compte.test.ts`, `tests/integration/sm13-aller-retour-fichier.test.ts`.
- e2e : `tests/e2e/sm13-livrables.spec.ts`.
- Migration de base : depuis les deux espaces de référence.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-10` (file `core/**`, points), `SM-08` (crochet, paramètres) ; F3D [H] (`handlers.ts`).
- En parallèle avec : `SM-14`.
- Bloqué par : aucune question.

**Estimation : 45 à 70 $ [H].**

#### SM-14 — Fichier de méthode v2 : export, import, aperçu — §27 ; §34 Lot 12 ; UC-13, UC-42

**Objectif.**
- Un fichier portable contient la définition, la version, la note, la filiation, les dépendances (modèles désignés par empreinte) et les exigences.
- Il est vérifié dans l'ordre de la cible §10.3, prévisualisé avec « ce qui change », et importé en une seule transaction.

**Ce qui existe et sert de base [V].**
- Le pack v1 (`pack.ts`), lisible pour toujours.
- L'export sans nom.
- L'aperçu et les collisions (`studio/packs.ts:88-191`) ; l'empreinte relue à l'import.
- L'enveloppe du pack d'éléments (`core/packs/format.ts:9-11`).
- Les extensions fabriquent aussi des packs de méthode (`extensions/service.ts`, `buildPack` vers `:2250`, constante en `:2280`).

**À faire.**
- **Enveloppe v2.** Empreinte sur **toute** l'enveloppe ; `requires` (format de méthode, et `modules` = blocs présents), `release`, `lineage` (colonnes de `SM-08`), `dependencies` et `software`.
- **Export.** Une méthode v1 sans dépendance s'exporte encore en v1 [H].
- **Collisions.** Règle de `SM-08` : même uid, uid différent, **sans uid** (méthodes antérieures et 19 fournies : règle actuelle).
- **Dépendances.** Elles sont écrites depuis les modèles cités par les livrables, format de `SM-08`. Le contrôle de leur présence à l'import est ajouté par `SM-13b`.
- **Aperçu** avec `diffMethods` (`SM-12`) et l'analyse (`SM-01`).
- **Journal** sans chemin ni nom de fichier ; journal technique.
- **Packs fabriqués par les extensions.** Lecture et écriture compatibles v2, par passage avec N (moment B).
- **Mot à l'écran.** « Fichier de méthode ».

**Fichiers.** `src/core/studio/pack.ts` ; `src/backend/modules/studio/packs.ts` (file 941) ; `src/core/contracts/api/studio.ts` (détenu par `SM-14`) ; `src/renderer/features/studio/PackDialogs.tsx` (file 941) ; `src/backend/modules/extensions/service.ts` (passage N) ; **specs e2e** `stu-partage-import`, `stu-export-anonyme`, `packs`, `studio`.

**Critères d'acceptation.**
1. Lecture v1 et v2. Une version future est refusée par la phrase unique de `SM-08`.
2. Un octet modifié, n'importe où, est refusé.
3. Les dépendances absentes sont listées « à vérifier », sans bloquer.
4. Même uid : « nouvelle version de la même méthode ». Uid différent sous la même clé : une nouvelle clé est proposée. Sans uid : la règle actuelle s'applique, essai sur une méthode fournie.
5. Un import qui échoue n'écrit **aucune** ligne.
6. Un pack fabriqué par une extension se lit en v2.
7. Mêmes parcours e2e, sélecteurs mis à jour.

**Essais.**
- Unitaires : `tests/unit/sm14-enveloppe.test.ts`.
- Intégration : `tests/integration/sm14-import-export.test.ts`.
- e2e : `tests/e2e/sm14-fichier-methode.spec.ts`.
- Robustesse §40 : import corrompu, version future, identifiant dupliqué.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-12`, `SM-06` (note), `SM-08` (uid, `lineage`), `SM-04`.
- En parallèle avec : `SM-13`.
- Bloqué par : aucune question.

**Estimation : 25 à 40 $ [H].**

#### SM-14b — Signature du fichier de méthode (facultatif)

- **Objectif.** Signature Ed25519 facultative, sur le mécanisme du fichier du projet (`project-signature.ts`). Le responsable de ce contrat fait le lot.
- **Hypothèse.** Un fichier non signé reste importable (H-A11).
- **[O]** Refuser les fichiers non signés serait une règle de sécurité : elle revient au propriétaire.
- **Place dans le plan.** Hors du chemin critique, après `SM-25`.
- **Estimation : 12 à 20 $ [H].**

### Vague 8

#### SM-13b — Modèle de document d'un livrable — §7, §27 ; UC-23, UC-24

**Objectif.** Rattacher un modèle de document à un livrable, l'exporter avec le fichier de méthode et dire à l'import s'il est présent.

**Ce qui existe [V par la relecture].**
- Le lien va du modèle vers la méthode : `document_templates (… method_key, type_key …)` (`documents/migrations.ts:11-24`).
- Un modèle exige une version publiée de la méthode (`documents/service.ts:795-799`).

**Préalable.** La cible fixe le sens qui fait foi et la règle de cohérence avec `method_key` et `type_key`, y compris pour une méthode encore en brouillon (à reporter). [P] Le lien du module Documents reste la référence. Le livrable ne porte qu'une référence `templateId` et `sha256`.

**À faire.**
- Choisir un modèle dans le formulaire d'un document (`StepDeliverables.tsx`).
- Le module Documents expose un **service de lecture** par empreinte : présent ou absent. Il est ouvert par passage annoncé : exception nominative de frontière, ou service de session.
- Une ligne dans l'aperçu d'import : « présent dans votre espace » ou « manquant ».
- La suite des modèles lors d'une copie de méthode (STU-5 b) est à cadrer avec le responsable du module Documents.

**Fichiers.**
- Module Documents (`documents/service.ts`, file 935 ; `documents/index.ts`), par passage au responsable (L ou SD).
- `StepDeliverables.tsx`.
- `src/backend/modules/studio/packs.ts` (un appel) et `PackDialogs.tsx` (une ligne), après `SM-14`.

**Critères d'acceptation.**
1. Choisir un modèle publié de la méthode.
2. Le lien est exporté (`dependencies`).
3. À l'import, un modèle présent est dit présent, un modèle manquant est dit manquant, sans bloquer.
4. La règle de cohérence de la cible tient pour un brouillon.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-13`, `SM-14`, décision de la cible.
- En parallèle avec : `SM-15`, `SM-16`.
- Bloqué par : aucune question au propriétaire. Il faut l'accord du responsable du module Documents.

**Estimation : 15 à 30 $ [H].**

#### SM-15 — Réunions attendues — §7, §17 ; §34 Lot 6 ; UC-09, UC-29

**Objectif.**
- Une étape ou un point de validation déclare des réunions attendues : objectif, sorte, rôles des participants, obligatoire ou facultative.
- Le projet les planifie et les suit.

**Ce qui existe et sert de base [V].**
- Les sortes de réunion dans `modules.meetings` (`src/core/meetings/config.ts:55-65`).
- Les éléments de départ de type réunion ; `meetings.schedule`.
- Le contrôle des présences à la fin d'une réunion (`src/core/meetings/closure.ts:9-17`, `meetings/service.ts:1373-1387`). D'après B, il « vient de la première version FPD, liée à la DSI » (`SCR-A2-cloture.md:6`).

**À faire.**
- `expectedMeetings` dans `obligations.ts`, avec la vérification implicite « une réunion rattachée, terminée ».
- `meetings.schedule` avec `methodElement`.
- Section « Réunions » du panneau (`StepMeetings.tsx`). Dans le projet, « Planifier » depuis la réunion attendue.
- **Contrôle des présences : option de la méthode, active par défaut [H-P5].**
  - C'est un réglage du bloc `modules.meetings`, écrit seulement quand l'auteur le désactive.
  - Absent, le comportement actuel est inchangé : aucune régression.
  - La règle devient une donnée et non plus une règle du noyau (D-09).
  - À présenter au propriétaire à la recette, sans question maintenant.
- **Dupliquer et la liste des impacts d'un retrait** sont étendus aux réunions.

**Fichiers.** `src/core/domain/obligations.ts` ; `src/backend/modules/meetings/service.ts` (F3D y touche `editable` [H]) ; `src/core/meetings/{closure,config}.ts` ; nouveau `StepMeetings.tsx` ; `StepPanel.tsx` (une ligne) ; `PhasesTab.tsx` ; **specs e2e** des réunions touchées (liste de `SM-00b`).

**Critères d'acceptation.**
1. Deux réunions se déclarent au Studio (§39, étape 5).
2. **L'objectif et les rôles d'une réunion attendue sont affichés et exportés.**
3. « Planifier » crée une réunion de la bonne sorte, rattachée.
4. Une réunion obligatoire non terminée bloque le point *bloquant* auquel elle est rattachée.
5. Les essais des réunions restent verts, dont le contrôle des présences. Une méthode qui désactive le contrôle permet de terminer une réunion sans qualifier les présences.

**Essais.**
- Intégration : `tests/integration/sm15-reunions-api.test.ts`, `tests/integration/sm15-presences-option.test.ts`.
- e2e : `tests/e2e/sm15-reunions.spec.ts`.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-13` (`obligations.ts`, `method_element`, crochet) ; F3D [H].
- En parallèle avec : `SM-13b`, `SM-16`.
- Bloqué par : aucune question.

**Estimation : 25 à 40 $ [H].**

#### SM-16 — Sauvegarde, restauration et mise à jour depuis la version précédente (essais) — §30, §43, livrable 29 ; UC-03

**Objectif.**
- Prouver qu'une restauration complète rend tout le Studio, et le dire quand un modèle vit dans un dossier partagé.
- Prouver la mise à jour depuis la version **réellement installée**.

**Ce qui existe et sert de base [V].** L'archive `.posbackup` (`backup/archive.ts`), le message du dossier partagé (`archive.ts:268-271`), `tests/integration/backup-interruptions.test.ts`.

**À faire.**
- **Essai de restauration complète.** Il prépare :
  - des méthodes v1 et v2 ;
  - un brouillon, un brouillon archivé, une version archivée ;
  - une note ;
  - un modèle documentaire ;
  - des décisions avec `point_key` ;
  - un élément rattaché ;
  - un projet migré.

  Il restaure dans un dossier vide, et aussi « comme copie ». Il compare les listes, les empreintes, les décisions, les migrations et les fichiers de modèles.
- **Essais de mise à jour** depuis les deux espaces de `SM-00b`.
- **Journal technique** : une erreur de sauvegarde ou de restauration produit une ligne.
- **Documentation.** Plan de sauvegarde dans `STUDIO_ARCHITECTURE.md` ; quelques lignes de `docs/guide/02-espace-sauvegarde.md` (file 938).

**Fichiers.** Nouveaux `tests/integration/sm16-restauration-studio.test.ts` et `tests/integration/sm16-mise-a-jour.test.ts` ; branchement du journal technique dans le module de sauvegarde (zone SAV, par passage) ; documents.

**Critères d'acceptation.**
1. Après restauration, tout est identique.
2. Les deux espaces de référence s'ouvrent, migrent et gardent leurs projets, avec la parité.
3. Une interruption pendant la sauvegarde ne laisse aucune archive partielle (essai existant, rejoué).
4. **Une erreur de sauvegarde produit une ligne du journal technique, sans donnée interdite.**

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-13`. L'essai est **relancé et étendu dans `SM-25`**, pour couvrir les réunions et les règles.
- En parallèle avec : `SM-13b`, `SM-15`.
- Bloqué par : aucune question.

**Estimation : 8 à 15 $ [H].**

### Vague 9

#### SM-17 — Règles « Si… alors… » et modèles de règles — §18, §19 ; §34 Lot 8 ; UC-09, UC-11

**Objectif.** Construire par des clics, sans aucune syntaxe : « Si [le projet contient des données personnelles] est [oui], alors [l'analyse RGPD] [devient obligatoire] ».

**Ce qui existe et sert de base [V].**
- Le langage `Condition` et son interpréteur fermé (`conditions.ts:172-238`).
- `condition-builder.ts` ; `ConditionsEditor.tsx:150-161` (au-delà de deux niveaux, en lecture seule) ; `condition-analysis.ts`.
- Les modèles d'étapes copiés sans lien (`workflow-models.ts:25-90`).

**À faire.**
- **Moteur.** `conditionalRules` dans `resolveObligations`, branchée par `SM-13` : valeurs par défaut, puis toutes les règles vraies, puis l'effet le plus exigeant l'emporte et la contradiction est signalée (cible §5.5 et §5.6).
  - L'opération `point` lit l'état d'un point. Si un point a plusieurs décisions, **la dernière compte** [H, à reporter dans la cible].
  - **Terminaison.** Un effet ne peut pas viser un point qu'une condition d'une règle lit : c'est un bloquant de publication (`SM-19`). Aucune règle ne peut donc changer l'entrée d'une autre [P, à reporter dans la cible §5.5].
  - Une règle impossible à évaluer ne libère jamais une obligation. Elle est notée au journal technique.
  - Les explications respectent le masquage de la fiche du projet (D-60 (14)).
  - « Rétroactif » : l'affichage suit la réponse. Si la réponse demande une donnée datée, l'entrée de `resolveObligations` est étendue par `SM-08b`.
- **Studio.**
  - `RulesEditor.tsx` et `RuleSentence.tsx` : ET dans un bloc, OU entre les blocs.
  - « Modèles de règles » (`src/core/studio/rule-models.ts` [P]) : selon la criticité, le type de projet, le budget, un fournisseur, les données personnelles ou l'état d'un point. Chaque modèle propose de créer la question du projet qu'il demande.
  - Page « Ce qui dépend d'une condition » (`DependsOnView.tsx`).
  - « Au moins X » : l'intention est gardée selon le mécanisme choisi par la cible (`SM-11`).
- **Projet.**
  - Les obligations s'affichent avec « pourquoi ».
  - **Aperçu à la création (E13)** : « Ce que la méthode demandera pour ce projet », calculé avant que le projet existe par la même fonction pure, sur les réponses saisies, dans l'écran. Aucune API neuve.
  - **Confirmation** quand on change une réponse qui commande une règle (E14, H-E22) : la liste de ce qui change.
- **Phrases des opérateurs.** Elles sont écrites une seule fois. Aujourd'hui elles sont recopiées dans `conditions.ts:163-170` et `condition-builder.ts:12-20`.
- **Vocabulaire.** « règle de la méthode « … » » ou « Si… alors… », jamais « règle » seul, **au Studio comme dans les écrans des projets**. Les règles ne sont pas numérotées à l'écran. Le glossaire est mis à jour.

**Fichiers.**
- Moteur : `src/core/domain/obligations.ts` ; `src/core/domain/conditions.ts` (table des phrases seulement) ; `src/core/studio/condition-builder.ts` ; nouveau `src/core/studio/rule-models.ts`.
- Écrans : nouveaux `RulesEditor.tsx`, `RuleSentence.tsx` et `DependsOnView.tsx` ; `DraftEditor.tsx` (une ligne, file 942) ; `StepPanel.tsx` (une ligne) ; `src/renderer/features/projects/{PhasesTab,NewProjectWizard,ProjectSheet}.tsx`.
- Documents et essais : `docs/ergonomie/GLOSSAIRE_METHODES.md` ; `tests/unit-web/e-methode-mots.test.ts`.

**Critères d'acceptation.**
1. Deux règles se créent par des phrases (§39, étape 6). Aucune syntaxe n'est visible (Test C du §48).
2. Les quatre effets fonctionnent. Les effets interdits sont impossibles à l'écran et refusés par le dorsal.
3. Changer une réponse du projet recalcule les obligations à la lecture. Aucune migration n'est nécessaire, et le résultat n'est stocké nulle part.
4. Une contradiction donne l'effet le plus exigeant, signalé à l'écran.
5. **Pour toute méthode publiable, le résultat ne dépend pas de l'ordre des règles, et aucune règle ne peut changer l'entrée d'une autre** (essai de propriété, avec le contrôle de publication de `SM-19`).
6. Un compte qui ne lit pas le champ « budget » voit « obligatoire selon une règle de la méthode », sans la valeur [H].
7. Les décisions déjà prises ne changent pas. L'affichage d'une obligation apparue après coup suit la réponse à « Rétroactif ».
8. Le calcul de 100 règles sur 30 étapes prend 50 ms au plus.
9. Aucun écran du Studio ni des projets n'affiche « règle » seul.
10. L'aperçu de la création de projet donne, pour 3 jeux de réponses, les obligations que donnera le projet créé.
11. « Au moins Élevée » reste juste après l'ajout d'un niveau au-dessus dans le brouillon, ou un constat le dit.

**Essais.**
- Unitaires : `tests/unit/sm17-regles.test.ts`, `tests/unit/sm17-propriete.test.ts`.
- Intégration : `tests/integration/sm17-regles-api.test.ts`.
- e2e : `tests/e2e/sm17-regles.spec.ts`.
- Robustesse §40 : règle contradictoire, suppression d'un champ utilisé par une règle.
- Performance : recalcul des règles.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-15` (`obligations.ts`), `SM-11` (criticité), `SM-10` (opération `point`), `SM-13` (branchement).
- En parallèle avec : aucun lot du moteur.
- Bloqué par : **« Rétroactif » (Q-ARC-5)**.

**Estimation : 45 à 65 $ [H].**

### Vague 10 (en parallèle)

#### SM-18 — « Essayer ma méthode » : scénarios, étapes, validations, obligations, comparaison — §21 ; §34 Lot 9 ; UC-12

**Objectif.**
- On choisit des réponses, par exemple « Criticité : Standard », « Données personnelles : Oui », « Fournisseur externe : Non ».
- On voit aussitôt les étapes, les points de validation, les documents, les réunions, les obligations et les blocages, avec leur raison.
- On peut comparer deux scénarios. Aucun vrai projet n'est créé.

**Ce qui existe et sert de base [V].**
- L'essai en mémoire avec les vraies règles (`trial.ts`). Il ne joue pas aujourd'hui les phases, les jalons ni les modules (`:11-13`).
- `trial-view.ts`, `TrialPanel.tsx`, le bac d'essai et la simulation.

**À faire.**
- L'essai joue les décisions de phase et `resolveObligations` en mémoire, avec les mêmes fonctions que le moteur.
- `ScenarioCompare.tsx` (texte et icône, jamais la couleur seule).
- **Une seule entrée « Essayer ma méthode »**, avec « Vérifier » et « Essayer ». Les trois outils sont gardés (H-A16, §49).

**Fichiers.** `src/core/studio/{trial,sandbox}.ts` ; `src/renderer/features/studio/{TrialPanel.tsx,trial-view.ts}` ; nouveau `ScenarioCompare.tsx` ; `DraftEditor.tsx` (l'entrée, file 942) ; **spec e2e** `e-methode-essai`.

**Critères d'acceptation.**
1. Les trois réponses de l'exemple du §21 affichent tous les éléments listés.
2. Deux scénarios s'affichent côte à côte, et leurs différences sont marquées.
3. Aucune écriture : le nombre de lignes et d'événements reste le même.
4. Pour chaque scénario de référence, l'essai donne le même résultat que le moteur.
5. Changer une réponse prend 300 ms au plus.

**Essais.**
- Unitaires : `tests/unit/sm18-essai.test.ts`.
- Intégration : `tests/integration/sm18-essai-parite.test.ts`.
- e2e : `tests/e2e/sm18-essayer.spec.ts` (§39, étape 7 ; Test D).
- Performance : changement de réponse.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-17`.
- En parallèle avec : `SM-19`, `SM-20`, `SM-21`.
- Bloqué par : aucune question.

**Estimation : 25 à 40 $ [H].**

#### SM-19 — Contrôles avant publication des objets neufs — §22 ; §34 Lot 10 (partie 2) ; UC-12, UC-13

**Objectif.** Couvrir tous les cas du §22, chacun avec un lien vers l'élément.

**Ce qui existe et sert de base.** Les 13 règles de simulation (`simulation.ts`), `condition-analysis.ts:190` (condition jamais vraie), la barrière de `SM-01` et la synthèse de `SM-07`.

**À faire.**
- **Bloquants** :
  - aucun parcours possible ;
  - référence inexistante ;
  - règle cassée ;
  - **livrable obligatoire sans étape** ;
  - cycle impossible ;
  - validation inaccessible ;
  - identifiant incohérent ;
  - modèle corrompu ;
  - **livrable dont le type n'a pas de flux d'états** (il ne pourrait jamais être « fourni ») ;
  - **effet qui vise un point lu par une condition d'une règle**.
- **Définition de « livrable obligatoire sans étape » [P, à reporter dans la cible et le cahier].** Est bloquant un livrable obligatoire dont l'étape ou le point de rattachement n'existe pas, y compris dans une méthode sans étape avec un `phase` non nul. `phase: null` explicite = vérifié à la clôture du projet : c'est valide. `phase` absent est une erreur de structure (`SM-08`). Un essai par cas.
- **À vérifier** :
  - étape vide (§22 la range parmi les avertissements : elle n'est pas masquée) ;
  - aucune validation ;
  - règle jamais applicable ;
  - livrable inutilisé ;
  - document non associé ;
  - étape très chargée (seuil [P], calibré sur le jeu du §33) ;
  - contradiction possible ;
  - **liste des niveaux d'un champ cité par une règle « au moins » modifiée après la règle**, si la cible garde la traduction en `in`.
- **Méthode vide** (aucun type, aucune étape) : bloquant « aucun parcours possible ». **C'est un changement de comportement :** une telle méthode est publiable aujourd'hui (B §14, §40). Vérification faite : `builtin.blank` a des types (`blank-1.1.0.ts:18`) et `phases: []` (`:68`). Elle n'est donc pas vide et reste publiable [V par la relecture]. L'écart est inscrit dans `ECARTS.md`.
- **0 étape** reste admise : écart au §7 gardé pour la raison du §49 (§2.2).
- **Cycle sans issue** (`trapped_cycle`) : bloquant seulement si aucune des 19 méthodes ne le déclenche (cible §12) [H].

**Fichiers.** `src/core/studio/simulation.ts` (file 941) ; `src/core/studio/condition-analysis.ts` ; `src/renderer/features/studio/{paths.ts,SimulationPanel.tsx}`.

**Critères d'acceptation.**
1. Chaque cas a un essai et un lien qui fonctionne.
2. Les 19 méthodes fournies donnent 0 bloquant.
3. §39, étape 8 : une erreur, un clic, la correction, puis la publication.
4. Test E du §48 : la raison est lisible.
5. Une méthode sans type ni étape n'est plus publiable. `builtin.blank` l'est toujours.

**Essais.**
- Unitaires : `tests/unit/sm19-analyse.test.ts`.
- e2e : `tests/e2e/sm19-corriger.spec.ts`.
- Robustesse §40 : méthode vide.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-17`, `SM-07`.
- En parallèle avec : la vague 10.
- Bloqué par : aucune question.

**Estimation : 15 à 25 $ [H].**

#### SM-20 — Assistant de création étendu — §15 ; §34 Lot 11 ; §48 Test A ; UC-09, UC-13

**Objectif.** Poser les questions 1 à 8 du §15, chacune facultative quand elle peut l'être, et produire un brouillon jamais publié. Tenir le Test A : **moins de 10 actions principales**.

**Ce qui existe et sert de base [V].**
- Les 7 pages de l'assistant (`guided-flow.ts:38-46`). Leurs « étapes » sont celles d'un élément. La progression dit « Étape ‹n› sur 7 ».
- `guided.ts:644` produit `phases: []`.
- L'assistant ne publie jamais.

**À faire.**
- Ajouter les questions suivantes :
  - 2 : « À quels projets s'applique-t-elle ? » → `meta.appliesTo`, ce qui fait passer le brouillon en v2 si on y répond ;
  - 3 : grandes étapes ;
  - 4 : validations ;
  - 5 : documents ;
  - 6 : réunions ;
  - 7 : niveaux d'importance → criticité ;
  - 8 : modèles de règles.
- La progression dit « Page ‹n› sur 8 ».
- **Les 7 pages actuelles restent toutes, derrière « Préciser davantage »**, avec leurs réponses, leurs textes et leurs essais. Le chemin de `e-methode-assistant.spec` passe par ce bouton.
- **« Créer et essayer ma méthode »** : crée le brouillon, ouvre l'éditeur, puis ouvre aussitôt « Essayer ma méthode ».

**Fichiers.** `src/core/studio/guided.ts` ; `src/renderer/features/studio/{guided-flow.ts,CreateMethodWizard.tsx}` ; **specs** `e-methode-assistant.spec`, `tests/unit-web/e-methode-assistant.test.ts`.

**Critères d'acceptation.**
1. Le brouillon produit est valide, avec 0 bloquant, et n'est jamais publié.
2. Les anciennes pages restent atteignables par « Préciser davantage » et donnent les mêmes réponses qu'avant.
3. « Créer et essayer ma méthode » ouvre l'essai sur le brouillon créé.
4. **Test A du §48.** Une méthode de 5 étapes, 2 documents et 2 points de validation est créée, essayée et publiée en **moins de 10 actions principales**, selon la règle de compte du cahier (§10), qui est une hypothèse [H]. L'e2e rapporte aussi **le total des gestes**, navigation et confirmations comprises. **Seule la preuve humaine de `SM-25` tranche le Test A.**

**Essais.**
- Unitaires : `tests/unit/sm20-assistant.test.ts`.
- Non-régression : `integration/e-methode-assistant.test.ts`.
- e2e : `tests/e2e/sm20-assistant.spec.ts`.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-17`. Les questions 2 à 6 peuvent partir dès `SM-15`, si ORCH découpe le lot. `SM-06` (`guided-flow.ts` déjà modifié).
- En parallèle avec : la vague 10.
- Bloqué par : aucune question. Le mot de la page 3 est appliqué par `SM-27`.

**Estimation : 25 à 40 $ [H].**

#### SM-21 — Migration d'un projet : impacts complets, étapes inatteignables, comparaison de deux projets — §25, §39 ; §34 Lot 13 (partie 2) ; UC-14

**Objectif.**
- Avant une migration volontaire, montrer :
  - les différences ;
  - la position des étapes ajoutées, retirées ou **déplacées** par rapport à l'étape en cours ;
  - les obligations avant et après, **pour ce projet** ;
  - les points déjà décidés qui disparaissent ;
  - les éléments rattachés ;
  - les modèles concernés.
- Migrer sans rien perdre.
- Comparer deux projets.

**Ce qui existe et sert de base [V].** Le plan, la migration, le retour arrière et `MigrationPanel.tsx` ; `documents.checkMethodVersion` ; le changement vers une copie (REV-ST-1) ; la détection et la garde de `SM-02`.

**À faire.**
- Champs du plan déclarés par `SM-08` : impacts, avertissements, et le cas (d) de `SM-02`.
- **Traitement définitif des cas (a), (b), (c) et (d)** selon la réponse à « Migration ». Par exemple : `core.0018_phase_resolution` (`project_phases.resolution`, « sans objet ») et une clôture qui compte « passées **ou** sans objet ». La garde temporaire de `SM-02` est alors retirée.
- **Comparer deux projets** (§39, étape 16, lecture « projets ») : version de la méthode, étapes, obligations résolues, côte à côte (`ProjectsCompare.tsx` [P]). Seuls les projets lus par le compte, et les explications masquées selon D-60 (14). Aucune API neuve.
- Avis « Nouvelle version disponible » sur le projet, désactivable [P].
- Journal technique.

**Fichiers.**
- `src/core/domain/migration.ts`.
- `src/backend/modules/core/{project-migration,phases,migrations}.ts` (file `core/**`).
- `src/renderer/features/projects/{MigrationPanel,ProjectPage}.tsx` (`ProjectPage.tsx` est aussi visé par F3D [H]) ; nouveau `ProjectsCompare.tsx`.
- `migrations-frozen.test.ts`.
- **Specs e2e** : `migration`, `stu-migration-copie`.

**Critères d'acceptation.**
1. §39, étapes 17 à 20 : le plan affiche le résumé du §25 et les impacts.
2. La migration est faite volontairement. Aucune donnée historique ne disparaît : décisions, événements, documents validés, valeurs (instantané), dates prévues.
3. Migration puis retour arrière : tables identiques, Journal mis à part.
4. **P1, R1, R2, le déplacement et la réouverture (d)** donnent le comportement choisi par le propriétaire.
5. **Donner, puis reprendre un projet qui porte une étape « sans objet »** : le fichier est accepté, et la résolution revient intacte.
6. Deux projets, l'un en 1.0, l'autre en 1.1, se comparent : version, étapes, obligations.

**Essais.**
- Intégration : `tests/integration/sm21-migration-impacts.test.ts`, `tests/integration/sm21-retour-arriere-identique.test.ts`, `tests/integration/sm21-impasses.test.ts` (P1, R1, R2, d), `tests/integration/sm21-aller-retour-fichier.test.ts`.
- e2e : `tests/e2e/sm21-migration.spec.ts`, `tests/e2e/sm21-comparer-projets.spec.ts`.
- Non-régression : `project-migration.test.ts`.
- Migration de base : depuis les deux espaces de référence.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-12`, `SM-17`, `SM-02`, `SM-13` (file `core/**`) ; F3D [H].
- En parallèle avec : la vague 10.
- Bloqué par : **« Migration »** (question unique, §7 n° 3).

**Estimation : 35 à 55 $ [H].**

### Vague 11

#### SM-27 — « Étape » et le mot de l'avancement d'une carte, partout — §4 ; D-133 ; UC-09

**Objectif.** Appliquer en une seule fois :
- « Étape » = grande étape (mission §4, §16) ;
- le mot choisi par le propriétaire pour l'avancement d'une carte (§7, question n° 8).

**Ce qui existe [V exécuté par les relectures].**
- « étape » apparaît dans 147 fichiers source, dont 70 fichiers d'interface (193 occurrences, 36 dans `features/projects`, 11 dans `features/studio`) et 46 du noyau.
- Côté essais : 129 fichiers e2e et unit-web, 397 fichiers en tout.
- Exemples : le moteur (`src/core/domain/workflow.ts:61`), le glossaire (`GLOSSAIRE_METHODES.md:12`, `:19`, `:39`), le Kanban, les progressions « Étape ‹n› sur ‹m› ».
- La constante de l'onglet du Studio (`mots-methodes.ts:54`) n'en est qu'une.

**À faire.**
- **Inventaire au moment A**, par `grep` : chaque occurrence classée selon son sens (grande étape, état d'une carte, progression).
- **Passages annoncés** : M1 (mots du moteur), zone du Kanban (T*), S (guide), glossaire.
- **Collisions.**
  - « Statut » (volet de la fiche, colonne des versions, documents, risques) : la colonne des versions peut devenir « État de la version ».
  - « Avancement » (indicateur du tableau de bord).
  - Les progressions « Étape ‹n› sur ‹m› » deviennent « Page ‹n› sur ‹m› » ou gardent leur mot, selon l'inventaire.
- Phrase du Kanban de D-66 (« la colonne ne change jamais l’étape ») mise à jour.
- La frise et les écrans neufs passent de « Phase » au mot « Étape » (une constante).
- Essais unit-web et e2e mis à jour.

**Fichiers.** Selon l'inventaire. Les zones d'autres responsables sont touchées par passage, à leur rang (§3.7).

**Critères d'acceptation.**
1. Aucun écran n'emploie « étape » au sens de l'état d'une carte.
2. L'essai de mots (`e-methode-mots`) est étendu.
3. Mêmes parcours e2e, sélecteurs mis à jour, diff relu.
4. Le glossaire, le guide et la phrase du Kanban sont alignés.

**Dépendances, parallèle et blocages.**
- Dépend de : la réponse. Il passe après les lots d'écran de la vague 10 et avant `SM-22` et `SM-23`. Si la réponse arrive tôt, ORCH peut le placer dans un créneau où aucun lot d'écran ne tient ces fichiers.
- En parallèle avec : `SM-24`.
- Bloqué par : **la question n° 8 (§7)**.

**Estimation : 25 à 45 $ [H].**

#### SM-08b — Révision du contrat v2 (conditionnel)

- **Objectif.** Intégrer au contrat v2 les réponses arrivées après le début de `SM-08` :
  - « Migration » : champs du plan, `resolution` ;
  - « Rétroactif » : entrée datée de `resolveObligations`, historique filtré selon les droits ou date d'apparition stockée ;
  - « Durées » : unité de durée, fonctions de formule ;
  - l'écart DSI (`SM-24a`).
- **Règle.** Avant `SM-23` et `SM-25`. Aucune version v2 n'est publiée dans un espace réel avant la livraison : la révision ne casse aucune donnée réelle. Toute colonne passe par une **nouvelle** migration (règle 11).
- **Fichiers.** `method-v2.ts`, `method-reader.ts`, `api/core.ts`, `entities.ts`, `obligations.ts`. Le contrat est prêté par COORD, au premier créneau libre de la file `core/**` si un fichier du noyau est touché.
- **Critères.** La parité est inchangée. Les essais des lots qui dépendent du contrat restent verts.
- **Sans objet** si les réponses arrivent avant `SM-08`.
- **Estimation : 5 à 12 $ [H].**

### Vague 12

#### SM-22 — Finitions : mots simples, accessibilité, petit écran, performance — §2, §4, §31 à §33, §49 ; §34 Lot 14

**Objectif.** Le Studio est lisible par un non-informaticien, utilisable au clavier, dans les deux thèmes, à 200 % de zoom, sur une petite fenêtre. Il tient les seuils du §3.6.

**Ce qui existe [V].**
- Les clés sont affichées en `<code>` sur la plupart des écrans.
- La ligne « format project-os/method v1 » (`DraftEditor.tsx:580`).
- Le bloc brut en JSON (`ModulesEditor.tsx:191`) et l'extrait JSON du bandeau du mode expert.

**À faire.**
- Retirer le jargon dans la vue normale. Les clés restent visibles derrière « Plus d'options » pour l'expert.
- **Aucun JSON à l'écran, quel que soit le mode** (§49). L'extrait du bandeau et le bloc brut sont remplacés par des phrases.
- Contrôler, pour l'accessibilité :
  - le parcours §39, étapes 1 à 9, au clavier seul ;
  - un focus toujours visible ;
  - un contraste d'au moins 4,5:1 dans les deux thèmes ;
  - des noms accessibles pour la frise, le panneau et les règles ;
  - des erreurs compréhensibles ;
  - aucune information portée par la couleur seule.
- Contrôler trois tailles de fenêtre [P] : 1024 × 640, 1366 × 768, 2560 × 1440.
- Mesurer les écrans et corriger ce qui dépasse les seuils.

**Fichiers.** Les écrans du Studio, par passage annoncé, après tous les lots d'écran et `SM-27` ; `tests/qualite/studio-performance.spec.ts` ; nouveaux `tests/e2e/sm22-accessibilite.spec.ts` et `tests/e2e/sm22-petit-ecran.spec.ts` ; specs e2e touchées.

**Critères d'acceptation.**
1. Chaque point de la liste a un essai ou une capture relue.
2. Aucun JSON à l'écran.
3. Tous les seuils du §3.6 sont tenus sur le poste de mesure.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-09`, `SM-18`, `SM-19`, `SM-20`, `SM-21`, `SM-27`.
- En parallèle avec : `SM-23`, `SM-24`.
- Bloqué par : aucune question.

**Estimation : 25 à 45 $ [H].**

**[O]** Un outil d'audit automatique comme `axe-core` est sous licence MPL-2.0. Il faut l'évaluer (`docs/DEPENDENCIES.md`, règles 0 à 4) avant de l'adopter. Sinon, les contrôles sont écrits à la main.

#### SM-23 — Parcours de recette automatisé — §37, §39, §48

**Objectif.** Un seul e2e joue les 20 étapes du §39 dans l'application assemblée (§9), avec les preuves automatisables des Tests A à F du §48 (§10). L'étape 16 couvre les deux lectures : versions et projets.

**Fichiers.** Nouveaux `tests/e2e/sm23-recette-principale.spec.ts` et `tests/integration/sm23-chaine-studio-projet.test.ts`. Ce dernier couvre la chaîne du §37 : Studio → Publication → Création du projet → Exécution.

**Critères d'acceptation.**
1. Les 20 étapes réussissent trois fois de suite.
2. La durée est consignée, ainsi que le total des gestes du Test A.
3. L'étape 20 compare les tables avant et après.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-18`, `SM-19`, `SM-21`, `SM-27`.
- En parallèle avec : `SM-22`. Les deux doivent être verts ensemble à l'intégration.
- Bloqué par : aucune question.

**Estimation : 12 à 25 $ [H].**

#### SM-24a — Analyse d'écart entre la méthode DSI et le format v2 — §38, §41

- **Objectif.** Savoir **avant `SM-08`**, ou au plus tard avant `SM-08b`, si la méthode DSI s'exprime dans le format v2. Exemples : jalons à l'intérieur d'une étape, étapes selon la criticité, étapes conditionnelles ou parallèles. B le classe comme risque qui devient bloquant (B §6).
- **Déclenchement.** Dès que le propriétaire désigne la source (question n° 5, §7). Rien n'est lu avant.
  - Une compétence « methodo-projet » existe dans l'environnement des sessions. Elle n'est une source que si le propriétaire la désigne (A7).
- **Produit.** Un tableau « exprimable / non exprimable / à valider » dans `docs/studio/dsi/`. Aucune règle n'entre dans le code ni dans le noyau (D-09). `Expression_Besoin` n'y revient pas.
- **Critère.** Chaque notion de la source est classée, avec sa citation. Les manques alimentent `SM-08` ou `SM-08b`.
- **Estimation : 4 à 8 $ [H]**, sans compter le temps du propriétaire.

#### SM-24 — Méthode DSI : conversion en donnée et preuve d'équivalence — §19, §38, §41 ; UC-04

**Objectif.** La méthode DSI devient un **fichier de méthode**, produit par une chaîne reproductible depuis la source désignée par le propriétaire. Elle n'est jamais une règle du noyau (D-09, D-133). Son équivalence est prouvée par des scénarios que le propriétaire valide.

**À faire.** Cible §18.3 :
1. **Source figée**, avec son empreinte SHA-256. Une source qui contient du code est lue comme du texte, jamais exécutée.
2. **Table de correspondance relue** (`docs/studio/dsi/` [P]). Chaque élément cite sa source. Un élément sans source n'est pas créé, ou il est marqué « à valider ».
3. **Script `scripts/convertir-methode-dsi.mjs`** [P], sans réseau. Relancé, il donne la même empreinte.
4. **Analyse** : 0 bloquant.
5. **Oracle de scénarios** `tests/fixtures/dsi-oracle/**`, **validé par le propriétaire**, pour **chaque niveau de criticité**.
6. **Essai** `tests/integration/sm24-dsi-non-regression.test.ts`. Toute différence fait échouer l'essai, ou entre au registre des écarts expliqués, validé par le propriétaire.
7. **Tableau « ancienne représentation contre nouvelle »** joint au rapport du lot.
8. **Modèles de règles DSI**, seulement après validation.
9. **La garde `Expression_Besoin`** est étendue à ce fichier.

**Critères d'acceptation.** Les points 3 à 9 sont tenus. **Le propriétaire a signé l'oracle et le registre des écarts.**

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-24a`, `SM-17`, `SM-18`, `SM-14`.
- En parallèle avec : `SM-22`, `SM-23`, `SM-27`.
- Bloqué par : **la question DSI (§7 n° 5)** : source, puis forme de livraison.

**Estimation : 30 à 60 $ [H]**, sans compter le temps du propriétaire pour valider l'oracle.

### Vague 13

#### SM-25 — Documentation, notes de version, préparation de la release, recette finale — §42 à §46, §57 ; §34 Lot 15

**Objectif.** Livrer une version installable conforme au mode de diffusion actuel (NSIS par utilisateur, sans mise à jour automatique, `electron-builder.yml`). Elle est documentée, recettée et auditée.

**À faire.**
- **Moment A.** Si la source DSI n'est toujours pas fournie, poser la question **« Livraison »** (Studio d'abord, méthode DSI ensuite ?), avec les coûts de chaque option, dont la **seconde recette Windows** qu'imposerait une livraison en deux temps (D-62 (3) : « un gros test une fois tout terminé »).
- **Version précédente.** Celle établie par `SM-00b`. **Numéro de version** choisi avec ORCH : 0.9.0 n'a jamais été diffusée (`DELIVERY_PLAN.md:161`) [O].
- **Documentation utilisateur**, courte et visuelle. Les 8 sujets du §42, dans `docs/guide/03-methodes-studio.md` et `05-phases-jalons.md` (file 938). Captures vérifiées par `docs/guide/verifier-guide.mjs`.
- **Documentation développeur.** `docs/studio/STUDIO_ARCHITECTURE.md` complet (§14.2), plus les renvois depuis `docs/ARCHITECTURE.md`.
- **Notes de version** dans `docs/NOTES_DE_VERSION.md` [P]. Il n'en existe aucune aujourd'hui [V, recherche vide]. Elles disent notamment :
  - « un espace mis à jour ne se rouvre plus avec la version précédente » ;
  - le Journal mixte ;
  - les changements de comportement voulus (méthode vide, création de projet, confirmation de publication).
- **Vérifications du §43.**
  - toutes les migrations (figées, liste complète, mise à jour depuis la version précédente, échec simulé) ;
  - l'empaquetage (`npm run dist:win`, `npm run licenses`) ;
  - une installation propre ;
  - la mise à jour depuis la version précédente ;
  - la sauvegarde et la restauration (`SM-16`, étendu aux réunions et aux règles) ;
  - toute la suite.
- **Vulnérabilités des dépendances livrées.** `npm audit --omit=dev` sur le poste d'intégration, hors chemin de l'application. Le résultat est consigné. **Règle : 0 critique, ou une dérogation écrite.**
- **Windows.** `windows-2022` sur GitHub Actions, sur autorisation de dépense (`cost_authorized`), puis recette humaine sous Windows 11 (D-62 ; `docs/VERIFICATION_WINDOWS.md:19-31`).
- **Test A, preuve humaine** : une personne non informaticienne, sans aide.
- **Audit final du §57** par une session indépendante. Il cherche à prouver que le travail **n'est pas** réussi.
- Exécution de la checklist du §13 et des critères du §12.

**Critères d'acceptation.** Ceux du §12. **La mise en production est décidée par le propriétaire** (`CLAUDE.md` : aucune validation officielle à la place d'un humain).

**Dépendances, parallèle et blocages.**
- Dépend de : tous les lots ; `SM-24`, selon la réponse à « Livraison ».
- Bloqué par : « Livraison », posée ici si elle est nécessaire.

**Estimation : 15 à 30 $ [H]**, sans compter le coût de l'essai Windows et le temps du propriétaire.

### Lot libre

#### SM-26 — Durées d'étape et formules en jours de travail — D-132 (2) ; UC-09, UC-11, UC-20

**Objectif.** Appliquer la réponse à « Durées » :
- la durée indicative d'une étape (`suggestedDurationDays`) ;
- de **nouvelles** fonctions de formule en jours de travail (par exemple `add_workdays`, `workdays_between` [P]).

Les fonctions existantes `days_between` et `add_days` ne changent pas (D-133). Le Studio en est responsable : la fiche CAL le lui confie [H, fiche non suivie, lignes 209 et 326-327].

**Ce qui existe [V lu].**
- Aujourd'hui, la durée est comptée en **jours calendaires**. C'est un **choix technique** (écart EC-38, commentaire `method.ts:403-407`), **pas une décision du propriétaire**. R-11 dit seulement « dates de jalons facultatives, suggérables, tracées » (`DECISIONS.md:26`, `USE_CASES.md:22`).
- Une date suggérée n'est jamais enregistrée comme date prévue (`method.ts:403-406`, `core/phases.ts:240`).
- La fonction de calendrier de CAL-b est à venir.

**Fichiers.** `src/backend/modules/core/phases.ts` (date suggérée, file `core/**`) ; `src/core/domain/expressions.ts` (nouvelles fonctions) ; le contrat v2 pour les nouvelles fonctions ou une unité, par `SM-08b` ou par passage auprès de COORD.

**Critères d'acceptation.** Ils dépendent de l'option choisie.
- Option 1 : une version publiée avant le lot donne les mêmes dates proposées ; une nouvelle version donne les dates en jours de travail.
- Option 2 : toutes les dates **proposées** changent, mais aucune date déjà fixée ne bouge (essai).

Dans tous les cas :
- les nouvelles fonctions donnent le résultat attendu avec le calendrier choisi par CAL, jours fériés compris ;
- l'écran de migration annonce les dates proposées qui changent.

**Dépendances, parallèle et blocages.**
- Dépend de : `SM-08`, CAL-b intégré [H].
- Bloqué par : **« Durées »** et CAL Q1 (« le calendrier de qui ? »).

**Estimation : 12 à 22 $ [H]** (option 1).

---

## 5. Ordonnancement

### 5.1 Vagues et lots en parallèle

Le tableau est un contrôle fait sur les listes de fichiers de ce plan **et** sur les files du registre (§3.7) [P]. Il sera **refait par `check-overlaps` au moment A de chaque lot**. Les fichiers marqués « file » se passent un lot à la fois, dans l'ordre des vagues.

| Vague | Lots en parallèle | Fichiers principaux tenus (aucun en commun hors files) | Condition de départ |
|---|---|---|---|
| 0 | `SM-00a` (ORCH), `SM-00b`, `SM-00c`, `CORR-MIGRATIONS-FIGEES` (ORCH), F3D (hors Studio [H]), `SM-24a` (dès la source) | registre, documents, `docs/studio/**` / fichiers neufs d'essai et de référence / maquette / `migrations-frozen` / fichiers de F3D (`project-migration.ts`, `handlers.ts`, `entities.ts`, `meetings/service.ts`, `ProjectPage.tsx`) | documents B à E corrigés ; « Départ » pour `SM-00b`, `SM-00c` et CORR |
| 1 | `SM-01`, `SM-04`, `SM-05` | `methods.ts` (file `core/**`), `input-guard.ts`, `pack.ts`, `studio/packs.ts`, `conditions.ts`, `canonical.ts`, `simulation.ts`, `take.ts`, `apply.ts` / `tech-log.ts`, `dispatcher.ts`, `backend-app.ts`, `catalog.ts` (file) / `DraftEditor.tsx` (file), `ViewsPhasesEditor.tsx`, `editing.ts`, `PhaseTimeline.tsx`, `StepPanel.tsx`, specs de l'éditeur | `SM-00a` et `SM-00b` intégrés ; F3D rangé avant `SM-01` ; `SM-00c` et contrôle de cohérence pour `SM-05` |
| 2 | `SM-02`, `SM-07` | `project-migration.ts` (file `core/**`), `domain/migration.ts` / `DraftEditor.tsx` (file), `PublishDialog.tsx`, `ProblemSummary.tsx`, `issue-text.ts`, `paths.ts`, `SimulationPanel.tsx`, `main.ts` | `SM-01` ; `SM-05` et `SM-04` pour `SM-07` |
| 3 | `SM-03` | `core/phases.ts`, `methods.ts` (file `core/**`), `domain/phases.ts`, `phase-rows.ts`, `portfolio/service.ts`, `access/service.ts` (si LST abandonnée) | `SM-02` ; sort d'uc08-LST |
| 4 | `SM-06` | `core/migrations.ts`, `methods.ts` (file `core/**`), `api/core.ts`, `entities.ts` (file contrats), `StudioPage.tsx`, `LibraryDialog.tsx`, `DraftEditor.tsx`, `PublishDialog.tsx`, `guided-flow.ts`, `CreateMethodWizard.tsx`, `verify.ts`, `recovery-fields.ts`, `action-labels.ts` (files) | `SM-03`, `SM-07` |
| 5 | `SM-08`, `SM-09` | `method.ts`, `method-v2.ts`, `method-reader.ts`, `method-validation.ts`, `methods.ts`, `projects.ts`, `core/migrations.ts`, `types.ts`, `api/*`, `risks/config.ts`, `finance/config.ts`, `packs/format.ts`, `extensions/*` / `StudioPage.tsx`, `CreateDialogs.tsx`, `LibraryDialog.tsx`, `PackDialogs.tsx`, `labels.ts`, `NewProjectWizard.tsx`, `MethodGallery.tsx` | `SM-06` ; **« Format » et « Validations »** pour `SM-08` |
| 6 | `SM-10`, `SM-11`, `SM-12` | `core/phases.ts`, `core/migrations.ts` (file `core/**`), `domain/phases.ts`, `milestone-editing.ts`, `StepPoints.tsx`, `StepPanel.tsx`, `PhasesTab.tsx`, `ClosurePanel.tsx` / `FieldsEditor.tsx`, `CriticalityEditor.tsx`, `ProjectSheet.tsx` / `method-diff.ts`, `studio/diff.ts`, `studio/index.ts`, `ChangesView.tsx`, `PublishDialog.tsx`, `MethodViewer.tsx`, `WorkflowsEditor.tsx` | `SM-08` ; `SM-07` et `SM-09` pour `SM-12` |
| 7 | `SM-13`, `SM-14` | `core/{phases,items,projects,handlers,migrations}.ts` (file `core/**`), `obligations.ts`, `meetings/index.ts`, `StepDeliverables.tsx`, `PhasesTab.tsx`, `NewProjectWizard.tsx` / `pack.ts`, `studio/packs.ts`, `api/studio.ts`, `PackDialogs.tsx`, `extensions/service.ts` | `SM-10` ; `SM-12` et `SM-04` pour `SM-14` |
| 8 | `SM-13b`, `SM-15`, `SM-16` | module Documents, `StepDeliverables.tsx`, `studio/packs.ts` (un appel), `PackDialogs.tsx` (une ligne) / `obligations.ts`, `meetings/service.ts`, `src/core/meetings/*`, `StepMeetings.tsx`, `PhasesTab.tsx` / essais seulement | `SM-13` ; `SM-14` pour `SM-13b` |
| 9 | `SM-17` | `obligations.ts`, `conditions.ts`, `condition-builder.ts`, écrans des règles, `PhasesTab.tsx`, `NewProjectWizard.tsx`, `ProjectSheet.tsx` | `SM-15`, `SM-11` ; **« Rétroactif »** |
| 10 | `SM-18`, `SM-19`, `SM-20`, `SM-21` | `trial.ts`, `TrialPanel.tsx`, `DraftEditor.tsx` (file) / `simulation.ts`, `condition-analysis.ts`, `SimulationPanel.tsx`, `paths.ts` / `guided.ts`, `guided-flow.ts`, `CreateMethodWizard.tsx` / `domain/migration.ts`, `project-migration.ts`, `core/phases.ts`, `core/migrations.ts` (file `core/**`), `MigrationPanel.tsx`, `ProjectPage.tsx`, `ProjectsCompare.tsx` | `SM-17` ; **« Migration »** pour `SM-21` |
| 11 | `SM-27`, `SM-24` (si débloqué), `SM-08b` (conditionnel) | textes selon l'inventaire / `scripts/`, `docs/studio/dsi/`, fixtures DSI / contrat v2 | vague 10 ; **question n° 8** pour `SM-27` ; **DSI** pour `SM-24` |
| 12 | `SM-22`, `SM-23` | écrans du Studio / e2e neufs | `SM-27` |
| 13 | `SM-25` | documents, `package.json` | tout ; « Livraison » si nécessaire |
| libre | `SM-26` ; `SM-14b` (après `SM-25`) | `core/phases.ts` (file `core/**`), `expressions.ts` | `SM-08`, CAL-b ; **« Durées »** |

`StepPanel.tsx` et `PhasesTab.tsx` reçoivent une modification par lot, à des vagues différentes. `PublishDialog.tsx` passe de `SM-07` à `SM-06`, puis à `SM-12`.

### 5.2 Chemin critique

```
SM-00b ─► SM-01 ─► SM-02 ─► SM-03 ─► SM-06 ─► SM-08 ─► SM-10 ─► SM-13 ─► SM-15 ─► SM-17 ─► SM-21 ─► SM-27 ─► SM-22 ─► SM-25
 (réf.)   (file core/** à partir d'ici, jusqu'à SM-13)  (« Format »,      (« Validations »)        (« Rétroactif ») (« Migration ») (mot)
                                                         « Validations »)
```

- **14 sessions à la suite, 404 à 655 $ [H]** : somme des fourchettes de ces lots, calculée par script.
- Si F3D n'est pas intégré avant `SM-01`, il s'ajoute en tête (14 à 26 $, hors Studio, fiche [H]).
- **Branche presque aussi longue :** `SM-00c` → `SM-05` → `SM-07`, qui rejoint `SM-06` (68 à 105 $), contre `SM-00b` → `SM-01` → `SM-02` → `SM-03` (64 à 110 $).
- Les autres lots se glissent dans les vagues.

### 5.3 Estimations

| Lot | $ [H] | Lot | $ [H] |
|---|---|---|---|
| `SM-00a` | 8-15 | `SM-13` | 45-70 |
| `SM-00b` | 12-25 | `SM-13b` | 15-30 |
| `SM-00c` | 8-15 | `SM-14` | 25-40 |
| `CORR-MIGRATIONS-FIGEES` | 4-8 | `SM-15` | 25-40 |
| `SM-01` | 25-40 | `SM-16` | 8-15 |
| `SM-02` | 12-20 | `SM-17` | 45-65 |
| `SM-03` | 15-25 | `SM-18` | 25-40 |
| `SM-04` | 8-15 | `SM-19` | 15-25 |
| `SM-05` | 40-60 | `SM-20` | 25-40 |
| `SM-06` | 35-55 | `SM-21` | 35-55 |
| `SM-07` | 20-30 | `SM-22` | 25-45 |
| `SM-08` | 55-85 | `SM-23` | 12-25 |
| `SM-08b` (conditionnel) | 5-12 | `SM-24a` (bloqué) | 4-8 |
| `SM-09` | 25-40 | `SM-24` (bloqué) | 30-60 |
| `SM-10` | 35-55 | `SM-25` | 15-30 |
| `SM-11` | 10-20 | `SM-26` | 12-22 |
| `SM-12` | 20-35 | `SM-27` | 25-45 |
| | | `SM-14b` (facultatif) | 12-20 |

- **Total des 33 lots du Studio : 719 à 1 202 $ [H]. Avec `CORR-MIGRATIONS-FIGEES` : 723 à 1 210 $.** Hors `SM-14b`, hors F3D et CAL [V calculé par script].
- **Sans la méthode DSI** (`SM-24a` et `SM-24`) : 689 à 1 142 $. C'est le chiffre à donner dans « Livraison ».
- **Sans réponse structurante**, sous réserve de « Départ » : 212 à 348 $.
- **Non compté** : le travail d'ORCH, environ +10 à 20 % [H], et l'essai Windows.
- **Hausse depuis la première version** (577 à 973 $, ou 581 à 981 $ selon le paragraphe, deux totaux contradictoires) : 5 lots neufs, adaptation des e2e attribuée aux lots, consommateurs du schéma, crochet de module, archive des brouillons.
- **Repères de calibrage** : D1A, environ 13,9 $ ; D2A, environ 17,3 $ ; T12c, 12 à 22 $ pour 42 fichiers et environ 2 500 lignes ; F3D, 14 à 26 $.

---

## 6. Chantiers en cours et zones d'autres responsables

| Chantier | État [V] | Fichiers communs avec le Studio | Conduite proposée [P] |
|---|---|---|---|
| **F3D** (copie rendue en lecture seule, D-132 (4)) | Fiche **non suivie** (`git status`), absente du registre, non lancée, 14 à 26 $ | `project-migration.ts` (garde dans `migrate` et `revert`, ligne bloquante `:94-95`), `handlers.ts`, `entities.ts`, `meetings/service.ts` (`editable`), `ProjectPage.tsx`. Relevé sur la fiche non suivie, section « Fichiers attribués » [H]. | `SM-00a` la fait committer et inscrire. **F3D en vague 0, rang avant `SM-01` dans la file `core/**`.** Sinon, ORCH écrit l'ordre inverse avec les annonces P-6. Chaque dépendance de `SM-02`, `SM-06`, `SM-13`, `SM-15` et `SM-21` envers F3D est [H] tant que la fiche n'est pas suivie. |
| **CAL-JOURS-DE-TRAVAIL** | Fiche **non suivie**, absente du registre, Q1 à Q3 posées au propriétaire | `catalog.ts`, `migrations-frozen`, `f3b-garde-inventaire` (files) ; aucun écran du Studio. CAL laisse au Studio la durée des étapes et les formules [H, fiche non suivie]. | `SM-26` dépend de CAL-b. « Durées » couvre aussi les formules. |
| **UC08** | « Actif » (registre, ligne 89) ; branche `claude/chantier-uc08-visibilite` en pause : **uc08-LST construite, non relue** (22 fichiers) [V exécuté] | `access/service.ts` (`SM-03`) | Sort d'uc08-LST décidé avant `SM-03` (`SM-00a`) ; rang dans la file 932. |
| **SD, AP, CF** (en pause, RC-3) | Tranches inscrites dans les files 930, 934, 935, 940, 942 | `recovery-fields.ts`, `catalog.ts`, `documents/service.ts`, `core/phases.ts`, `DraftEditor.tsx` (`ap-T11`) | Retrait ou nouveau rang par `SM-00a`, annonces P-6. |
| **N** (extensions, actif) | — | `extensions/manifest.ts`, `extensions/service.ts` (`SM-08`, `SM-14`) | Moment B avec N. |
| **G** (packs, « actif » sans session) | — | `core/packs/format.ts` | Clos ou transféré par `SM-00a`. |
| **E** (risques et budget, clos) | — | `risks/config.ts`, `finance/config.ts` (`SM-08`) | Par COORD. |
| **CORR-T12-REPRISE** | Actif (D-135, registre ligne 246) | Aucun : `rules-due.ts`, `use-due-rules.ts`, `use-rules-state.ts`, `use-automations.ts`, guide 04 | Aucune contrainte. |
| **T12** | **Clos** (D-134) | Vocabulaire « Règles automatiques » réservé | §3.5. Glossaire et aide de T12 tenus par S. |
| **STU, G** | « Actifs » sans session (lignes 92, 64) | Fichiers du Studio | Clos ou transférés par `SM-00a` ; `UC13.brouillon-conflit` passe à COORD, état « bloqué ». |
| **Module Documents (L ou SD)** | — | Modèles de document (`SM-13b`), STU-5 b | Passage au responsable ; rang dans la file 935. |
| **Module des réunions** | Responsable à relever au moment A | Crochet `createStarterItems` (`SM-13`), `meetings/service.ts` (`SM-15`) | Passage annoncé. Repli de `SM-13` écrit si refus. |
| **Zones U, R** | — | `NewProjectWizard.tsx`, `ProjectSheet.tsx`, `PhasesTab.tsx`, `ClosurePanel.tsx` (CH-40, CH-48, CH-70) | À relever au moment A. |

---

## 7. Questions au propriétaire et lots bloqués

**Liste unique proposée** pour `SM-00a`. Elle compte 8 questions au plus, chacune posée **une seule fois**, dans cet ordre. Le texte de chaque question est sans code, sans chemin et sans marque de travail (D-59).

| N° | En-tête | Origine | Objet | Ce qu'elle bloque | Ce qui avance en attendant |
|---|---|---|---|---|---|
| 1 | « Format » | C (Q-ARC-1), à corriger (notes) | Réaction d'un poste plus ancien à une méthode qui emploie les nouvelles fonctions. L'uid et la filiation ne comptent plus comme nouvelles fonctions ; la question « À quels projets ? », si. | **`SM-08`, donc 19 lots** | Vagues 0 à 4 et `SM-09` |
| 2 | « Validations » | C (Q-ARC-2) | Sens d'« obligatoire » et de « bloquant ». Le cas d'un document obligatoire dans une étape sans point de validation y est rattaché (à reporter dans C). | `SM-08` (format), puis `SM-10` et la suite | Idem |
| 3 | « Migration » | B (« Ajout étape ») = C (Q-ARC-3), **un seul en-tête** | Étape devenue inatteignable après une migration : **insertion avant, déplacement avant, ajout quand tout est passé**, et réouverture d'une étape déjà validée | Traitement définitif dans `SM-21` | `SM-02` pose une garde temporaire [H-P2] |
| 4 | « Rétroactif » | C (Q-ARC-5) | Obligation apparue après coup | `SM-17` (affichage) ; `SM-08b` si une donnée datée est demandée | Le moteur et l'éditeur de `SM-17` |
| 5 | « Méthode DSI » | B (« Source DSI ») **puis** C (Q-ARC-4), **fusionnées : la source d'abord** | Quelle source officielle (une compétence « methodo-projet » existe dans l'environnement : la désignez-vous ?), puis sous quelle forme. L'option « installée d'office » reviendrait sur D-133 et sur `CLAUDE.md` (à retirer ou à signaler). | `SM-24a`, `SM-24`, méthode proposée par défaut | Tout le reste |
| 6 | « Durées » | **Ce plan (Q-PLAN-2), réécrite** | Durée d'une étape et nouvelles formules en jours de travail | `SM-26` | Tout |
| 7 | « Départ » | **Ce plan, nouvelle** | Laisser partir la préparation et les corrections avant les réponses (D-133) | Vagues 0 (sauf `SM-00a`) à 5, hors `SM-08` | `SM-00a` (coordination de la Phase 0) |
| 8 | « Mot de l'avancement » | B (« Mot Étape »), **réduite** | La mission dit « Étape » pour les grandes étapes (§4, §16) : seul reste le mot pour l'avancement d'une carte (« Statut » est déjà employé ailleurs, à signaler) | `SM-27` | Tout ; les écrans gardent le mot actuel |

**Non posées, avec leur raison.**
- **« Archiver »**. La mission impose « Archiver » et « Archivée » (§4, §23, D-133). D-64 (1) dit « un seul mot, restaurable, pas de suppression définitive (D-60 (2) maintenu) » [D]. `SM-06` les applique. Seule la limite du rejeu sur un poste ancien reste écrite [O].
- **« Livraison »**. Elle n'est pas structurante avant `SM-25`. Elle est posée au moment A de `SM-25` si la source DSI manque encore, avec le coût d'une seconde recette Windows.
- **Droits du Studio**. REV-ST-3 (b), « boutons absents sans droit », est actée par le propriétaire (« Tout acter », `REVUE_2026-10-20.md:149`) [D]. RC-2 (`RECADRAGE_2026-10-25.md:15`) annonce une révision générale des droits, sans contredire ce point pour le Studio.

---

## 8. Couverture des 30 livrables du §58

| # | Livrable | Existant réutilisé | Lots | Preuve finale |
|---|---|---|---|---|
| 1 | Studio intégré dans Project OS | Rubrique « Méthodes » | tous | `SM-23` et `SM-25` sur le produit assemblé |
| 2 | Modèle de données générique | Format v1, `method_versions` | `SM-06`, `SM-08`, `SM-08b` | `sm08-parite`, `sm08-v2-cycle` |
| 3 | Moteur de méthodes générique | Conditions, phases, migrations | `SM-03`, `SM-08`, `SM-10`, `SM-13`, `SM-15`, `SM-17` | Parité, `sm17-regles` |
| 4 | Galerie | Catalogue en tableau | `SM-09` | `sm09-galerie.spec` |
| 5 | Création de méthode | « Nouvelle méthode » | `SM-09` (quatre chemins) | `sm09-galerie.spec`, `studio.spec` |
| 6 | Duplication | « Copier » | `SM-09`, `SM-05` (étape) | `sm09`, `sm05-frise.spec` |
| 7 | Assistant | « Créer ma méthode » | `SM-20` | `sm20-assistant.spec` |
| 8 | Frise des étapes | Cartes `<ol>` | `SM-05`, `SM-27` (mot) | `sm05-frise.spec` |
| 9 | Points de validation | Jalon de sortie | `SM-10` | `sm10-points.spec` |
| 10 | Livrables | `deliverableTypes` | `SM-13`, `SM-13b` (modèle) | `sm13-livrables.spec` |
| 11 | Réunions | Types, éléments de départ | `SM-15` | `sm15-reunions.spec` |
| 12 | Criticité | Champs en liste | `SM-11` | `sm11-criticite.spec` |
| 13 | Règles conditionnelles | Langage `Condition` | `SM-17` | `sm17-regles.spec` |
| 14 | Simulateur | Essai, bac d'essai, simulation | `SM-18` | `sm18-essayer.spec` |
| 15 | Validation avant publication | Validation, simulation | `SM-01`, `SM-07`, `SM-19` | `sm01-barre-publication`, `sm19-corriger.spec` |
| 16 | Publication | `methods.publish` | `SM-06` (note), `SM-07` | `sm06-versionnement`, `sm07-problemes.spec` |
| 17 | Versions | Versions immuables | `SM-06`, `SM-12` | `sm06`, `sm12-ce-qui-change.spec` |
| 18 | Archivage | « Déprécier » | `SM-06`, `SM-09` | `sm06-archiver.spec`, `sm06-archive-brouillon` |
| 19 | Import / export | Pack v1 | `SM-14`, `SM-13b` (+ `SM-14b`) | `sm14-fichier-methode.spec` |
| 20 | Migration de projets | Plan, migration, retour arrière | `SM-02`, `SM-12`, `SM-21` | `sm21-migration.spec`, `sm21-impasses` |
| 21 | Méthode DSI migrée | aucun | `SM-24a`, `SM-24` (bloqués par la source) | `sm24-dsi-non-regression` et oracle signé |
| 22 | Tests unitaires | 370 + 210 fichiers | tous | `npm run test` |
| 23 | Tests d'intégration | 618 fichiers ; §37 (`studio.test.ts:189-220`) | tous, `SM-23` | `sm23-chaine-studio-projet` |
| 24 | Tests de non-régression | Empreintes figées | `SM-00b` (référence et écarts), `SM-24` | Parité, `ECARTS.md`, oracle DSI |
| 25 | Tests de migration | `project-migration.test.ts`, `migrations-frozen` | `SM-02`, `SM-06`, `SM-08`, `SM-10`, `SM-13`, `SM-16`, `SM-21`, `CORR-MIGRATIONS-FIGEES` | `sm16-mise-a-jour`, `sm21-retour-arriere-identique`, complétude des migrations figées |
| 26 | Documentation utilisateur | Guide 03, 05 | chaque lot visible, `SM-25` | Guide relu, `verifier-guide.mjs` |
| 27 | Documentation développeur | `ARCHITECTURE.md` (en partie périmé) | `SM-00a`, chaque lot, `SM-25` | `STUDIO_ARCHITECTURE.md` relu au moment C |
| 28 | Notes de version | aucune | `SM-25` | `docs/NOTES_DE_VERSION.md` |
| 29 | Plan de sauvegarde et restauration | `.posbackup` | `SM-16`, §11 de ce plan | `sm16-restauration-studio` |
| 30 | Version installable | NSIS, `dist:win` | `SM-25` | Installation propre et mise à jour depuis la version précédente sous Windows 11 |

---

## 9. Scénario de recette du §39

L'essai unique est `tests/e2e/sm23-recette-principale.spec.ts` (`SM-23`). Les essais de chaque lot couvrent déjà chaque étape séparément.

| # | Étape §39 | Lot qui la rend possible | Essai du lot | Remarque |
|---|---|---|---|---|
| 1 | Créer une méthode | existant ; `SM-09`, `SM-20` | `sm09-galerie.spec`, `sm20-assistant.spec` | « Adapter » ou l'assistant |
| 2 | Créer 4 étapes | `SM-05` | `sm05-frise.spec` | |
| 3 | Créer 2 points de validation | `SM-10` (déjà possible avec 2 sorties d'étape) | `sm10-points.spec` | |
| 4 | Ajouter 6 livrables | `SM-13` | `sm13-livrables.spec` | |
| 5 | Ajouter 2 réunions | `SM-15` | `sm15-reunions.spec` | |
| 6 | Ajouter 2 règles | `SM-17` | `sm17-regles.spec` | |
| 7 | Tester la méthode | `SM-18` | `sm18-essayer.spec` | Sans vrai projet |
| 8 | Corriger une erreur | `SM-07`, `SM-19` | `sm19-corriger.spec` | Problème cliquable |
| 9 | Publier la version 1 | existant ; `SM-06` (note) | `sm06-versionnement` | |
| 10 | Créer un projet | existant ; `SM-09` (« Utiliser »), `SM-13` (une seule transaction, réunions par le crochet) | `sm13-creation-atomique` | |
| 11 | Utiliser le projet | `SM-10`, `SM-13`, `SM-15`, `SM-17` | e2e de ces lots | Décider un point, joindre un livrable, planifier une réunion, changer une réponse |
| 12 | Modifier la méthode | existant (« Nouvelle version ») ; `SM-06` | `sm06-versionnement` | |
| 13 | Publier la version 2 | existant ; `SM-12` (« Ce qui change ») | `sm12-ce-qui-change.spec` | |
| 14 | Le projet existant reste en version 1 | existant (`studio.test.ts:189-220`) | rejoué dans `sm23` | |
| 15 | Créer un nouveau projet en version 2 | existant | rejoué dans `sm23` | |
| 16 | Comparer les deux | `SM-12` (versions) **et** `SM-21` (projets) | `sm12-ce-qui-change.spec`, `sm21-comparer-projets.spec` | Les deux lectures sont couvertes [H-P22] : « les deux » suit la création du second projet, mais la comparaison des versions est la plus utile avant de migrer. |
| 17 | Proposer une migration du premier projet | existant ; `SM-21` (avis) | `sm21-migration.spec` | |
| 18 | Afficher les impacts | `SM-21` | `sm21-migration-impacts` | |
| 19 | Migrer volontairement | existant ; `SM-21` | `sm21-migration.spec` | |
| 20 | Aucune donnée historique perdue | `SM-02`, `SM-21` | `sm21-retour-arriere-identique` | Tables comparées |

---

## 10. Critères de réussite utilisateur (§48)

| Test | Preuve automatique (lot) | Preuve humaine (`SM-25`) |
|---|---|---|
| A — méthode simple en **moins de 10** actions principales | Gestes comptés par l'e2e (`SM-20`, `SM-23`) selon la règle de compte du cahier [H], avec le **total des gestes** rapporté | **Une personne non informaticienne, sans aide. C'est elle qui tranche.** |
| B — comprendre visuellement la structure | Frise et panneau (`SM-05`) | Elle décrit la méthode à voix haute |
| C — règle sans syntaxe | Aucune syntaxe à l'écran (`SM-17`) | Elle crée une règle seule |
| D — essayer sans vrai projet | Aucune écriture (`SM-18`) | Elle compare deux scénarios |
| E — comprendre un refus de publication | Synthèse cliquable (`SM-07`, `SM-19`) | Elle corrige seule |
| F — nouvelle version sans toucher aux projets | §39, étape 14 (`SM-23`) | Constat sur deux projets |

**Compte du Test A.** Avec la case séparée de la fenêtre de publication, le parcours du cahier donne 10 actions principales : le seuil « moins d'une dizaine » ne serait pas tenu. Une méthode de 5 étapes, 2 documents et 2 points a au moins une étape vide, qui est « à vérifier » (§22). La confirmation passe donc dans le bouton de publication (`SM-07`, H-P17). Le compte est à refaire dans le cahier (à reporter).

---

## 11. Plan de retour arrière (§44)

**Ce qui existe [V].**
- Une sauvegarde de sécurité est faite avant les migrations de base, par le crochet `beforeMigrate`, avec progression et annulation (`src/backend/workspace/manager.ts:233`, `:285-290`).
- Un espace plus récent que le logiciel est refusé (`WORKSPACE_TOO_NEW`, `src/backend/db/migrations.ts:41`, `:57`).
- `quick_check` tourne à l'ouverture.
- La restauration se fait seulement dans un dossier vide.

| Exigence §44 | Dispositif |
|---|---|
| Copie de sécurité | La sauvegarde automatique avant migration, plus une recommandation écrite dans les notes de version : exporter une sauvegarde `.posbackup` à la main avant d'installer la nouvelle version. |
| Version précédente | **L'installateur de la dernière version réellement installée**, établie par `SM-00b` (0.8.0 candidate [O] ; **0.9.0 n'a jamais eu d'installateur**, `DELIVERY_PLAN.md:161`). Il est gardé à côté du nouveau, à la remise [P]. Un espace non migré se rouvre avec lui. |
| Procédure de restauration | (1) **Migration échouée.** La transaction est annulée. L'espace reste tel quel et se rouvre avec l'ancienne ou la nouvelle version, ce qu'un essai prouve (`SM-25`). (2) **Migration réussie, défaut découvert ensuite.** Soit on restaure la sauvegarde automatique avec l'ancienne version, et les saisies faites depuis la mise à jour sont perdues : **c'est à dire avant d'installer**. Soit on attend un correctif. Les méthodes v2 et leurs projets ne sont pas lisibles par l'ancienne version. |
| Contrôle d'intégrité | `quick_check` à l'ouverture ; empreinte de chaque méthode vérifiée à la première lecture de la session (`methods.ts:119-133`) ; ouverture de chaque projet ; l'essai `sm16-mise-a-jour` ; journal technique. |
| Côté développement | **Lot sans migration** : il entre par un commit de fusion, qu'on peut annuler par `git revert -m 1` tant que rien n'est livré. **Lot avec migration** (`SM-06`, `SM-08`, `SM-10`, `SM-13`, `SM-21`) : une migration est figée dès son intégration (règle 11 ; `migrations-frozen.test.ts:1-7`, `:405`). **Le retour arrière est donc une migration corrective, jamais un revert.** C'est pourquoi la migration n'est intégrée que lorsque le lot est TERMINÉ (§3.1). |

**Essai du plan (`SM-25`).** Sur une copie de l'espace de la version précédente, une migration est forcée à échouer. Résultat attendu :
- l'espace est inchangé ;
- la sauvegarde existe ;
- l'application ancienne le rouvre.

---

## 12. Critères de mise en production (§46)

La mise en production n'est **autorisée que si** toutes les conditions ci-dessous sont remplies. La **décision appartient au propriétaire**.

| Critère | Définition vérifiable |
|---|---|
| 0 test critique en échec | Tous les essais du socle (§3.2) et tous les essais `sm*` passent, sous Linux et sur `windows-2022`. Seul échec toléré : `formats-matrix` (composant ODB absent, hors Studio, D-134), écrit dans les problèmes connus. |
| 0 migration non testée | **L'essai de complétude des migrations figées passe** (`CORR-MIGRATIONS-FIGEES`). `core.0014` à `core.0018` ont chacune une empreinte figée, un essai de leur SQL, la mise à jour depuis les deux espaces de référence, et un essai d'échec et d'annulation. |
| 0 vulnérabilité critique connue | Chaque menace du §28 (cible §11) a son essai : profondeur, taille, clés interdites, empreinte forgée, version future, bloc invalide, nom de fichier hostile, aller-retour du fichier du projet. **`npm audit --omit=dev` ne donne aucune vulnérabilité critique dans les dépendances livrées, ou une dérogation écrite** (`SM-25`). `npm run licenses` est vert. Une revue de sécurité indépendante est faite. |
| 0 erreur bloquante connue | Aucun problème « bloquant » dans `STUDIO_DEVELOPMENT_STATUS.md` ni dans `docs/qualite/ANOMALIES.md`. |
| 0 perte fonctionnelle | Chaque fonction de la liste du §49 (B §12) a un essai vert : **les e2e de la liste de `SM-00b`**, pas seulement les 15 qui portent le nom du Studio, et les essais d'intégration nommés. Les renommages voulus (« Déprécier » → « Archiver ») et les changements de comportement écrits (méthode vide, création de projet, confirmation de publication) ne sont pas des pertes. |
| Problèmes mineurs acceptés | Écrits dans les problèmes connus et dans les notes de version, avec leur contournement : Journal mixte, limites du rejeu (RC-3). |

---

## 13. Recette finale (§45) — liste de contrôle

Légende : **A** = essai automatique (lot) ; **H** = recette humaine sous Windows 11 ; **W** = `windows-2022`.

| Domaine | Point | A | H | W |
|---|---|---|---|---|
| Fonctionnel | Création (4 chemins) | `SM-09`, `SM-20` | oui | oui |
| Fonctionnel | Modification (frise, panneau, « Plus d'options ») | `SM-05` | oui | oui |
| Fonctionnel | Duplication (méthode, étape) ; rétablir une étape | `SM-09`, `SM-05` | oui | oui |
| Fonctionnel | Publication avec note, refus expliqué | `SM-06`, `SM-07`, `SM-19` | oui | oui |
| Fonctionnel | Archivage et restauration (méthode, version, brouillon) | `SM-06` | oui | oui |
| Fonctionnel | Versionnement, « ce qui change » | `SM-06`, `SM-12` | oui | oui |
| Fonctionnel | Règles, criticité | `SM-17`, `SM-11` | oui | oui |
| Fonctionnel | Simulation, deux scénarios | `SM-18` | oui | oui |
| Fonctionnel | Import / export (v1, v2, refus, modèle présent ou manquant) | `SM-14`, `SM-13b` | oui | oui |
| Fonctionnel | Migration d'un projet, retour arrière, comparaison de deux projets | `SM-21` | oui | oui |
| UX | Utilisateur débutant (Tests A à F) | `SM-23` | **oui, personne non informaticienne** | — |
| UX | Utilisateur expert (9 onglets, clés derrière « Plus d'options », aucun JSON) | `SM-05`, `SM-22` | oui | — |
| UX | Erreurs compréhensibles (français, sans chemin technique) | `SM-07`, `SM-22` | oui | — |
| UX | Navigation claire, clavier, thèmes, zoom, petite fenêtre | `SM-22` | oui | oui |
| Technique | Persistance (réouverture) | tous | oui | oui |
| Technique | Performances (§3.6) | `SM-22` | mesure sous Windows | oui |
| Technique | Intégrité (immuabilité, empreintes, garde) | `SM-01`, `SM-06` | — | oui |
| Technique | Migrations de base (depuis la version précédente, échec simulé) | `SM-16`, `SM-25` | oui | oui |
| Technique | Sécurité (menaces du §28, vulnérabilités des dépendances) | `SM-01`, `SM-14`, `SM-03`, `SM-25` | — | oui |
| Compatibilité | Installation propre | `SM-25` | oui | oui |
| Compatibilité | Mise à jour depuis la version réellement installée, avec un vrai espace | `SM-16` | oui (copie d'un espace réel) | oui |
| Compatibilité | Anciens projets (ouvrir, décider, clôturer, donner, reprendre) | parité, `SM-16`, aller-retour du fichier du projet | oui | oui |
| Compatibilité | Anciennes méthodes (v1 lue, copiée en v1, publiée) | `SM-08` | oui | oui |
| Compatibilité | Deux vrais PC | — | [O] équipe arrêtée (RC-3) : hors recette, limite écrite | — |

---

## 14. Documents permanents (§51, §52)

### 14.1 `docs/studio/STUDIO_DEVELOPMENT_STATUS.md` (§51)

- **Créé par** `SM-00a`.
- **Tenu par** ORCH. Il est mis à jour **après chaque intégration**, à partir de la revue §56 écrite dans la fiche du lot. Les lots ne l'écrivent pas eux-mêmes, ce qui évite les conflits entre lots parallèles.
- **Sections** (§51) :
  - Terminé ;
  - En cours ;
  - À faire ;
  - Reporté, avec la raison (§2.2) ;
  - Décisions prises (avec le numéro D-) ;
  - Hypothèses (H-A, H-P, H-E) ;
  - Risques ;
  - Dette technique ;
  - Tests (dernières commandes, nombres, tête, date) ;
  - Problèmes connus ;
  - Prochain chantier.

  S'y ajoutent :
  - la **matrice de traçabilité** (§15) ;
  - les **mesures de performance** (§3.6) ;
  - le **tableau des e2e touchés** (`SM-00b`) ;
  - le **contrôle de cohérence** des quatre documents et de la maquette (`SM-00a`).
- **Règle de reprise.** Une nouvelle session doit pouvoir reprendre avec ce seul fichier, plus la fiche du lot suivant.
- **Preuves de la Phase 0.** Elles sont rangées par `SM-00a` sous `docs/studio/phase0/` et `tests/fixtures/studio-phase0/`.

### 14.2 `docs/studio/STUDIO_ARCHITECTURE.md` (§52)

Il décrit **seulement ce qui est intégré**. Ce qui est prévu reste dans `STUDIO_TARGET_ARCHITECTURE.md`.

**Plan du document :**
1. Couches réelles.
2. Format et lecteur (définition stockée, modèle interprété).
3. Identifiants et filiation.
4. Validation et analyse.
5. Versions et stockage (dont l'archive des brouillons).
6. Moteur : points, obligations, règles.
7. Migration d'un projet.
8. Fichier de méthode.
9. Sécurité et bornes.
10. Journal technique.
11. Sauvegarde et restauration.
12. Performances mesurées.
13. Essais : où, et ce qu'ils prouvent.
14. Extension future (mode graphique).
15. Écarts avec l'architecture cible.

**Règle.** Un lot qui change un domaine met à jour **sa section** dans la même branche. Au moment C, la revue indépendante vérifie deux choses :
- chaque [P] de la cible devenu réel y est décrit ;
- rien n'y est décrit qui n'existe pas.

Les lignes périmées de `docs/ARCHITECTURE.md` sont corrigées dans le même lot.

---

## 15. Traçabilité (§53) et revue après chaque lot (§56)

**Liste initiale des besoins.** `SM-00a` dresse la matrice : **un identifiant `B-§NN.n` par exigence de la mission, du §1 au §63**. Chacun est rattaché à un lot ou marqué « reporté, raison » (critère 5 de `SM-00a`).

**Chaîne à tenir, pour chaque besoin.**
- **Besoin** : `B-§NN.n` [P], par exemple `B-25.2` pour « ne jamais perdre les dates prévues », avec le § de la mission, l'UC et la décision.
- **Conception** : la section de `STUDIO_TARGET_ARCHITECTURE.md`.
- **Implémentation** : le lot, le commit d'intégration et les fichiers.
- **Test** : le fichier, nommé `sm<NN>-…`, et le titre de l'essai, qui commence par l'identifiant du besoin.
- **Résultat** : la commande, les nombres, la tête, la date et le poste.

Une simple recherche (`grep`) sur l'identifiant suffit à suivre la chaîne. Aucun outil n'est ajouté (§55 : ne pas surarchitecturer) [H]. Un besoin sans essai est écrit « non couvert ».

**Exemples**

| Besoin | Conception | Implémentation | Test | Résultat |
|---|---|---|---|---|
| `B-25.2` §25 « ne jamais perdre » ; UC-14 | Cible §9.3 (`planned_end`) | `SM-02`, `project-migration.ts` | `sm02-migration-sans-perte` : « B-25.2 date prévue rendue au retour arrière » | À remplir à l'intégration |
| `B-25.4` §25 projet jamais bloqué par une migration | Cible §9.2, §9.3 | `SM-02`, `SM-21` | `sm02-impasses`, `sm21-impasses` : « B-25.4 R1, R2, P1 » | — |
| `B-28.1` §28 import malveillant | Cible §4.8, §11 | `SM-01`, `input-guard.ts` | `sm01-garde` : « B-28.1 2 000 niveaux refusés sans INTERNAL » | — |
| `B-18.1` §18 « devient obligatoire » | Cible §5.4 | `SM-17`, `obligations.ts` | `sm17-regles` | — |
| `B-24.1` §24 projet en version 1 | Cible §8 | existant | `studio.test.ts:189-220`, `sm23` (étape 14) | — |
| `B-38.1` §38 méthode DSI identique | Cible §18 | `SM-24` | `sm24-dsi-non-regression` | Bloqué (source) |

Le registre garde une ligne par fonction (UC), avec sa colonne « Preuve ».

**Revue après chaque lot (§56).** Elle est écrite dans la fiche du lot, puis reprise par ORCH :

```
LOT SM-NN — NOM
Objectif
Réalisé
Fichiers principaux modifiés (dont specs e2e adaptées)
Décisions (D-, H-, choix d'ORCH)
Écarts de référence (lignes de ECARTS.md)
Tests exécutés (commandes exactes)
Résultats (nombres, tête, date, poste)
Problèmes connus
Risques restants
État : TERMINÉ / PARTIEL / BLOQUÉ
```

« TERMINÉ » exige que la fonction soit intégrée, exécutable, visible et testée sur le produit assemblé.

---

## 16. Hypothèses du plan et points ouverts

### 16.1 Hypothèses (§50 : mineures, réversibles)

| Code | Hypothèse |
|---|---|
| H-P1 | Les lots s'appellent `SM-NN`, sur des branches `claude/sm-NN-<nom>`. COORD prête les contrats à un lot à la fois (précédent F3D). |
| H-P2 | La garde temporaire de `SM-02` refuse la migration dans les cas (a), (b) et (c) seulement si la clôture n'est pas dérogeable. `SM-21` la remplace. |
| H-P3 | Deux accès : la définition stockée (API, copie) et le modèle interprété (moteur). Le modèle interprété garde la forme v1 et y ajoute les champs neufs remplis par défaut. Aucun consommateur existant n'est réécrit, sauf ceux qui revalidaient avec le schéma v1 strict. |
| H-P4 | *Retirée.* « Étape » ne tient pas dans une seule constante : `SM-27` remplace cette hypothèse. |
| H-P5 | Le contrôle des présences d'une réunion devient une option de la méthode, active par défaut : aucun comportement ne change (`SM-15`). |
| H-P6 | Les livrables et réunions attendus **n'entrent pas** dans l'avancement : les nombres des projets existants ne changent pas. |
| H-P7 | *Remplacée par la décision REV-ST-3 (b)* (boutons absents sans droit) [D]. |
| H-P8 | Lire `closure.deciderRole` ajoute seulement une mention au Journal (`core/phases.ts:388`). C'est un écart inscrit dans `ECARTS.md`. |
| H-P9 | *Remplacée par un point ouvert* : le numéro de la version livrée se choisit avec ORCH au moment A de `SM-25` (0.9.0 n'a jamais été diffusée). |
| H-P10 | Pas d'enregistrement automatique des brouillons : la garde de fermeture suffit au §40. C'est un revirement de la cible §7, écrit avec sa raison (écritures répliquées, conflits de `baseChecksum`). |
| H-P11 | Le mécanisme de l'archivage d'un brouillon : table d'archive qui libère la place clé@version ; `createDraft` avec une définition initiale ; `deleteDraft` gardé pour le rejeu, et il archive. La règle elle-même applique D-64 (1). |
| H-P12 | L'import « depuis un document » (§14) n'est pas construit. |
| H-P13 | La méthode par défaut des nouveaux projets reste `builtin.simple` tant que la question DSI n'est pas tranchée. |
| H-P14 | Le multiplicateur des bornes est 3, et non 10 (§3.6). |
| H-P15 | L'uid et la filiation vivent dans des colonnes de `method_versions` et dans `lineage`, hors de la définition. L'uid est calculé avant l'appel, pour un rejeu identique. |
| H-P16 | Un compte à lecture partielle voit « Vérification incomplète : votre compte ne lit pas tous les éléments concernés », sans état, nombre ni nom. |
| H-P17 | La confirmation des points « à vérifier » passe dans le bouton de publication. |
| H-P18 | Journal mixte accepté : les anciens événements gardent leurs mots. |
| H-P19 | La file de la ligne 941 vaut fichier par fichier ; `SM-00a` le fait préciser. |
| H-P20 | La création des réunions de départ passe par un crochet de module, avec un repli écrit. |
| H-P21 | `studio.diff` est servi par le module `studio`, hors de la file du noyau. |
| H-P22 | L'étape 16 du §39 est couverte dans ses deux lectures : versions et projets. |
| H-P23 | Un document est « fourni » par un élément rattaché dans un état de catégorie `done`, jamais par la case « Terminé » du Kanban. |
| H-P24 | Si un point a plusieurs décisions, la dernière compte pour les règles. |

Les hypothèses H-A1 à H-A16 de l'architecture cible restent valables, avec les corrections signalées à reporter dans la cible.

### 16.2 Points ouverts [O]

- **Départ** des vagues 0 à 5 avant les réponses (D-133) : question n° 7.
- **Version réellement installée** chez le propriétaire, base de la mise à jour et du retour arrière (`SM-00b`).
- **Numéro de la version livrée** (`SM-25`).
- **Sort d'uc08-LST** (`SM-00a`, avant `SM-03`).
- **Inscription de F3D et CAL** au registre ; rang de F3D.
- **Rang ou retrait** des tranches SD, AP, CF et STU dans les files du §3.7.
- **Accord du responsable des réunions** sur le crochet `createStarterItems` ; sinon le repli de `SM-13` s'applique.
- **Accord du responsable du module Documents** sur le lien des modèles (`SM-13b`) et sur la suite des modèles lors d'une copie (STU-5 b).
- **Compte à lecture partielle sur un contrôle agrégé** (H-P16) : lecture restrictive de D-60 (14) par ORCH, à présenter au propriétaire si elle gêne.
- **Limites du rejeu** sur un poste ancien (`deleteDraft`, paramètre `note`) : équipe arrêtée (RC-3).
- **Outil d'accessibilité** : `axe-core` est sous MPL-2.0, licence à évaluer.
- **Responsables exacts** de `dispatcher.ts`, `portfolio/service.ts`, `meetings/service.ts`, `PhasesTab.tsx`, `ProjectSheet.tsx` et `NewProjectWizard.tsx`, à relever au moment A.
- **Libellés des décisions** (par exemple GO / NO GO) : non traités. Ils restent tels quels si personne ne les demande.
- **Pas de recette sur deux vrais PC** (RC-3).

---

## Annexe A — Provenance

**Relu dans le code et les documents pour cette correction [V lu], sur `eecede93`.**
- Registre :
  - files de passage, lignes 930 à 944 ;
  - fonctions `UC13.*` (533 à 536) ;
  - `UC42.replication-packs` (**ligne 587**, et non 586) ;
  - chantiers G (64), COORD (78), STU (92).
- `scripts/controle/overlaps-lib.mjs:22-31` (états), `:466-468` (`RESPONSABLE_CLOS`).
- `scripts/check-boundaries.mjs:15-37` (exceptions nominatives).
- `docs/chantiers/README.md:110-115` (règle 11) ; `docs/DELIVERY_PLAN.md:158-161` ; `docs/VERIFICATION_DEUX_PC.md:50-56`.
- `docs/DECISIONS.md:26` (D-18, R-11), `:68-72` (D-60 à D-64), `:122` (D-114), `:140-141` (D-132, D-133) ; `docs/USE_CASES.md:22` (UC-09, R-11).
- `docs/revue/REVUE_2026-10-20.md:149` (REV-ST-3) ; `docs/revue/RECADRAGE_2026-10-25.md:14-18` (RC-1 à RC-5).
- `docs/studio/MISSION_STUDIO.md` : §4, §22, §23, §33, §39, §43, §44, §46 à §48, §59.
- Fiche CAL (non suivie), lignes 13, 46, 209 et 326-328 ; fiche F3D (non suivie), lignes 396 à 410.
- `src/backend/modules/projectfile/verify.ts:50-58`, `:190-205`, `:240-248`, `:310-316`.
- `src/backend/modules/core/methods.ts:45-50`, `:244-270`, `:330-340`, `:358-390`, `:474`, `:495`.
- `src/backend/modules/core/phases.ts:96-116`, `:340-362`, `:396-404` ; `src/backend/modules/core/project-migration.ts:30-40`, `:170-178` ; `src/core/domain/migration.ts:130-138`.
- `src/core/domain/phases.ts:44-62` ; `src/backend/modules/access/service.ts:153-156`, `:1405-1412` ; `src/backend/modules/portfolio/service.ts:168-175`, `:470-480`.
- `src/backend/modules/core/migrations.ts:96`, `:399-401` ; `src/backend/modules/core/index.ts:40-52`.
- `src/backend/modules/risks/index.ts:25-31` ; `src/backend/modules/finance/index.ts:22-27` ; `src/backend/modules/core/projects.ts:55-64`.
- `src/backend/modules/studio/index.ts` (en entier) ; `src/backend/modules/studio/packs.ts` (appels `s.methods`).
- `src/renderer/features/studio/DraftEditor.tsx:38-52`, appels de `deleteDraft`, `PublishDialog` (`:123`), case (`:203`), `methods.publish` (`:426`) ; `guided-flow.ts` (appels `createDraft`, `deleteDraft`, `:231`) ; `CreateMethodWizard.tsx:567-569` ; `LibraryDialog.tsx:20`, `:82`.
- `src/renderer/features/projects/NewProjectWizard.tsx:136-148` ; `src/renderer/features/projects/history-text.ts:104`.
- `src/core/contracts/method.ts:214-216`, `:400-408` ; `src/core/studio/milestone-editing.ts:128-133`.
- `tests/unit/migrations-frozen.test.ts:1-8`, `:400-420` ; `tests/integration/recovery-fields-inventory.test.ts:1-12`.
- `…/scratchpad/studio-phase0/perf-resultats.txt` (variantes A et B, robustesse).

**Exécuté (lecture seule) pour cette correction [V exécuté].**
- `git rev-parse --short HEAD` → `eecede93` ; `git log --oneline -5` ; `git status --porcelain` → 2 fiches non suivies, préexistantes, identique avant et après.
- `git branch -a` ; `git log HEAD..origin/claude/chantier-uc08-visibilite` → `d705ade1`, `abc36fbd` (uc08-LST, non relue) ; `git diff --stat HEAD...origin/claude/chantier-uc08-visibilite` → 22 fichiers, 2 543 lignes ajoutées.
- `grep -rn "MethodDefinitionSchema\|METHOD_FORMAT_VERSION" src` (inventaire des consommateurs).
- `grep -rn evaluateMilestone src` → un seul appelant, `core/phases.ts:126`.
- Décompte des specs e2e par `grep` (onglets, rubrique « Méthodes », textes) ; décompte des fichiers d'essai par `git ls-files` (370, 210, 618, 221, 17).
- Somme des fourchettes par un script Python hors du dépôt (`…/scratchpad/studio-phase0/plan-corr/sommes.py`).

**Repris des relectures adversariales, non relancé ici [V par la relecture].**
- Sondes R1 et R2 (`relecture/impasses.relecture.test.ts`).
- 147 fichiers source qui contiennent « étape ».
- 104 identifiants de migration.
- Simulation de la clôture de STU (`RESPONSABLE_CLOS`).
- Absence d'`ap-T11` sur `origin/claude/chantier-ap-assistants`.
- Les 8 méthodes `pret.*` qui déclarent `closure.deciderRole`.
- `builtin.blank` non vide.
- Les 19 méthodes sans alerte `warning`.

**Corrections de citations.**
- L'instantané des phases est bien en `project-migration.ts:33-39`, comme le disait l'étape B. La « correction » de la première version de ce plan (« `:32-38` ») était fausse et est retirée.
- `UC42.replication-packs` est à la ligne 587 du registre, et non 586. Les fonctions sont désormais désignées par leur identifiant.
- Fichiers d'essai à `eecede93` : 1 436, et non 1 420.
- `projectCount` : calculé en `methods.ts:49` (requête `SELECT`), rendu en `:83`.
- `method-choices.ts` est dans `src/renderer/features/projects/`.
- Le contrôle des présences est dans `src/core/meetings/closure.ts:9-17`, et non `meetings/closure.ts`.
- La règle `impossible_rule` est décrite en `simulation.ts:14`.

**Non exécuté pour cette étape.** Aucun essai du dépôt, aucune construction. Les résultats cités viennent des étapes B et C, des relectures, ou des décisions (D-134 : e2e complet 455 réussis, 6 ignorés, 0 échec).
