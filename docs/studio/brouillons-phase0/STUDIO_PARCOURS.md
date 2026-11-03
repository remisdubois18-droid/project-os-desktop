> **BROUILLON v0 de la Phase 0 (2026-11-03), NON VALIDÉ.** Contrôle final de cohérence : **non atteinte** (3 incohérences bloquantes, une vingtaine d'importantes, maquette non produite). Document conservé pour la passe de mise en cohérence ; ne pas s'en servir pour construire. Version de référence à venir dans `docs/studio/`.

# Parcours utilisateur du Studio de méthodes (Phase 0, étape E : PARTIELLE)

Mission du propriétaire : `docs/studio/MISSION_STUDIO.md`, §59 étape E (« Produire la première maquette fonctionnelle du parcours utilisateur »). Parcours de référence : §60. Scénario de recette : §39. Critères : §48. Le nom de ce fichier est fixé par D-133 (`docs/DECISIONS.md:141`).

- **État de l'étape E : PARTIELLE [V].** Ce document est le **cahier** de la maquette : écrans, textes, actions, clavier, données d'exemple. **La maquette cliquable elle-même n'est pas produite.** Cette session était en lecture seule, et aucun lot du plan ne la construit encore (`git grep` sur toutes les références distantes : aucune maquette). Le §9 dit ce qu'elle doit faire et propose le lot qui la produira (SM-00c [P]). Le §59 demande aussi de « vérifier que ces quatre éléments sont cohérents entre eux » **avant** une refonte structurelle. Ce contrôle doit donc porter sur B, C, D **et** E, maquette comprise, avant la vague 1 (SM-05), et pas seulement avant SM-08 (à reporter dans le plan, voir « notes »).
- **Base.** Branche `claude/scr-integration`, tête **`eecede93`** [V]. Entre `2b7d6f00` (tête annoncée) et `eecede93`, aucun des fichiers d'écran relus ici n'a changé (`git diff --stat 2b7d6f00 HEAD` vide sur `src/renderer/features/studio`, `src/core/studio`, `src/core/methods`, `src/core/contracts/method.ts`, `NewProjectWizard.tsx`, `MigrationPanel.tsx`, `PhasesTab.tsx`, `ProjectSheet.tsx`, `components/ui.tsx`, `components/Menu.tsx`) [V].
- **Entrées.** L'état actuel (étape B), l'architecture cible (étape C), le plan (étape D), puis les quatre relectures adversariales (vérité du code, couverture et cohérence, règles du propriétaire, faisabilité). Chaque correction de cette version a été vérifiée dans le code à `eecede93` (annexe B).
- **Lecture seule.** Aucun fichier du dépôt n'a été créé ni modifié. Une sonde a été lancée **hors du dépôt** (annexe B). `git status --porcelain` est identique avant et après : seulement deux fiches non suivies, déjà présentes (`docs/chantiers/CAL-JOURS-DE-TRAVAIL.md`, `docs/chantiers/F3D-RETOUR-LECTURE-SEULE.md`). `node_modules/.vite` n'a pas bougé.
- **Nature du document.** C'est un cahier. Il sert à construire la maquette, puis à écrire les e2e. **Rien de ce qui est décrit ici n'est construit.** Une maquette ne clôt aucun cas d'usage (`CLAUDE.md`, mission §61).

**Légende**

| Marque | Sens |
|---|---|
| **[V]** | Vérifié : lu dans le code ou exécuté, à la tête `eecede93`. |
| **[D]** | Décision du propriétaire (citée). |
| **[H]** | Hypothèse (§50 : mineure, réversible, prise pour avancer). |
| **[P]** | Proposition. Rien n'est appliqué. |
| **[O]** | Point ouvert. |

| Sort d'un écran ou d'une partie | Sens |
|---|---|
| **EXISTE** | Présent aujourd'hui, relu dans le code, gardé tel quel. |
| **ÉTENDU** | Présent aujourd'hui, complété ou réorganisé sans rien retirer (§49). |
| **NEUF** | Absent aujourd'hui. |

---

## 1. Résumé

1. **18 écrans couvrent le parcours du §60 et les 20 étapes du §39** (§3). Pour chaque écran : croquis, textes exacts, actions, ce qui est caché derrière « Plus d'options », états, clavier et focus, existant contre neuf, lot du plan et noms visés par les e2e. L'écran E18 (« Comparer deux projets ») est ajouté pour l'étape 16 du §39 [H-E27].
2. **Test A (§48)** : créer, essayer et publier une méthode de 5 étapes, 2 documents et 2 points de validation.
   - Avec la case de confirmation actuelle : **10 actions principales**. Une étape au moins reste vide (5 étapes pour 2 points et 2 documents), elle est signalée « à vérifier », et la case « J’ai lu le point à vérifier… » est alors obligatoire.
   - Avec H-E19 (la confirmation passe dans le bouton final) : **9 actions principales**.
   - Le seuil du propriétaire est « moins d'une dizaine » (§48), soit **moins de 10**. Il n'est tenu qu'avec H-E19. La règle de compte est une hypothèse d'ORCH (H-E25) : **seule la preuve humaine (SM-25) tranche**.
   - Aujourd'hui, le même résultat demande environ 22 actions, sans document nommé [V lu, compté sur le code, non exécuté].
3. **Ce qui existe déjà et sert de base** [V] :
   - le catalogue, Copier, Nouvelle version ;
   - l'assistant « Créer ma méthode » en 7 pages ;
   - l'éditeur en 9 onglets, l'éditeur des jalons, les conditions ;
   - « Essayer ma méthode » avec des cartes, la simulation, la publication avec rappel d'essai ;
   - l'import avec aperçu ;
   - le choix de la méthode à la création d'un projet ;
   - le panneau « Version de la méthode » et la migration avec retour arrière.
4. **Ce qui est neuf** :
   - la galerie en cartes et ses quatre chemins ;
   - la frise des étapes et le panneau d'étape ;
   - les documents nommés, les réunions attendues, les points pendant l'étape ;
   - l'éditeur « Si… alors… » et les modèles de règles ;
   - la synthèse « N problèmes » cliquable partout ;
   - les scénarios d'essai et leur comparaison ;
   - « Ce qui change » et la note de version ;
   - le résumé « + 2 nouveaux livrables… » avant une migration ;
   - « Utiliser » depuis la galerie ;
   - la comparaison de deux projets.
5. **Aucune question nouvelle au propriétaire dans ce document.** Trois règles métier ne sont **pas** tranchées ici (§11.3) : un document obligatoire dans une étape sans point de validation nommé, le sens exact de « fourni », et le sort d'un élément archivé au tableau. Elles sont à rattacher à la question « Validations » (Q-ARC-2) de l'étape C. Les choix de ce cahier sont 30 hypothèses (§10), toutes de texte, de disposition ou de valeur par défaut. Une seule (H-E19) change un comportement existant : elle est signalée comme telle.
6. **Le mot pour l'état d'un élément n'est pas choisi ici.** Le cahier suit l'option recommandée de la question « Mot Étape » de l'étape B : « Étape » pour une grande étape, **⟦Statut⟧** pour l'état d'un élément. Chaque libellé qui dépend de la réponse est marqué ⟦…⟧ et listé au §2.3.1, avec les fichiers réellement touchés. Ce n'est pas « une seule constante » : 147 fichiers source contiennent le mot « étape », tous sens et commentaires compris [V exécuté].
7. **Collisions de vocabulaire** (§8) : Étape, Statut, Avancement, Règle, Jalon / Point de validation, Clôture, Archiver / Déprécier, Restaurer, Terminé / fourni, Validation, Pack, Modèle, Question.
8. **Droits à l'écran** : une action qui demande un droit que le compte n'a pas est **absente** (REV-ST-3 (b), « Tout acter » [D], `docs/revue/REVUE_2026-10-20.md:149`). « Désactivé avec sa raison » est réservé aux causes qui ne tiennent pas aux droits.
9. **Essais existants touchés** (annexe C) [V exécuté] :
   - 31 e2e ouvrent la rubrique « Méthodes » par l'écran ;
   - 14 cliquent un onglet de l'éditeur, dont 8 hors des 15 e2e qui portent le nom du Studio ;
   - 21 nomment un bouton d'une ligne du catalogue avec sa version exacte.

   La non-régression ne se réduit pas aux 15 e2e du Studio.

---

## 2. Conventions du cahier

### 2.1 Croquis

| Notation | Sens |
|---|---|
| `+---+` et `\|` | cadre d'une page, d'une fenêtre ou d'une carte |
| `[[ Texte ]]` | bouton principal (un seul par zone) |
| `[ Texte ]` | bouton |
| `[ Texte v ]` | liste de choix |
| `‹ texte ›` | zone de saisie ; le texte entre chevrons est un exemple |
| `(o)` / `( )` | choix unique, retenu ou non |
| `[x]` / `[ ]` | case cochée ou non |
| `▸` / `▾` | partie repliée ou dépliée (« Plus d'options ») |
| `(x)` `(!)` `(i)` | pastille **avec son mot** : bloquant, à vérifier, information. Jamais la couleur seule (§31). |
| `◆` | l'étape se termine par un point de validation ; le nom accessible le dit en toutes lettres |
| `⟦Texte⟧` | libellé qui dépend d'une question au propriétaire ; la maquette montre l'option recommandée ; les autres valeurs sont au §2.3.1 |

### 2.2 Textes exacts

- Le texte entre guillemets français est **le texte à l'écran**, au signe près. Les e2e comparent ces textes.
- On écrit l'apostrophe typographique `’`, comme le code (par exemple `Méthodes prêtes à l’emploi`, `LibraryDialog.tsx:161`).
- `‹nom›` désigne une valeur remplie par le logiciel.
- Les nombres passent par `plural` : jamais « (s) » dans un texte nouveau (`GLOSSAIRE_METHODES.md`, « Phrases »).
- **Le nom du logiciel est « Project OS »**, comme aujourd'hui à l'écran (`PackDialogs.tsx:241`, `verify.ts:303-313`), et non « ProjetOS » comme dans la mission [H-E15]. Les autres documents doivent reprendre ce nom et la même rédaction des messages (voir « notes »).

### 2.3 Mots employés

| Notion | Mot à l'écran | Remarque |
|---|---|---|
| Phase | **Étape** | Mot de la mission (§4, §16). Il dépend de la question « Mot Étape » (étape B) : l'option 2 garderait « Phase ». Il n'est pas marqué ⟦…⟧ à chaque occurrence, mais il fait partie de la liste du §2.3.1. |
| État d'un élément (aujourd'hui l'onglet « Étapes ») | **⟦Statut⟧** | Option recommandée de la question B [H-E1]. « Statut » est **déjà** le mot de la fiche d'un élément pour cette valeur (`ItemEditor.tsx:420`). Il nomme aussi l'état d'une version de méthode : collision au §8, traitée par H-E30. |
| Jalon de sortie ou point intermédiaire | **Point de validation** | « Jalon » reste pour la date prévue (« jalon le 12 mars ») tant que la question « Mot Étape » n'est pas tranchée [H-E2]. |
| Décision de fin de projet | **Fin du projet** (Studio) | Pour ne pas confondre avec une étape nommée « Clôture » [H-E28]. |
| Livrable nommé | **Document / Livrable** (titre de section), « document » dans une phrase | Un document attendu est « **fourni** », jamais « terminé » [H-E14]. |
| Réunion attendue | **Réunion** | |
| Règle conditionnelle | **Règle de la méthode**, ou la phrase « Si… alors… » | Jamais « règle » seul, au Studio **comme dans les écrans du projet** (§8). |
| Champ de projet utilisé par une règle | **Question du projet** | Les réponses d'un essai : « Réponses du scénario ». |
| Criticité du projet | **Criticité du projet** | Celle des risques reste « niveau du risque ». |
| Analyse avant publication | **Vérifier la méthode** | « Validation » est réservé aux décisions humaines. |
| Essai | **Essayer ma méthode** | Un seul point d'entrée [H-A16 de la cible]. |
| Pack de méthode | **Fichier de méthode** | « Pack d'éléments » ne change pas. |
| Version dépréciée | **Archivée** ; boutons « Archiver… » et « Restaurer » | Pour un brouillon : selon la décision « Archiver » (question B, ou application de D-64 (1) et de la mission §4, §23 si la liste unique de SM-00a retire la question). |

**Mots interdits à l'écran** (§2, §4) : JSON, base de données, API, identifiant, clé, BPMN, machine à états, expression, programmation, script, syntaxe, node, edge, trigger, workflow, state machine, rollback, schema, payload, hook, handler.
- **Aucun JSON à l'écran, quel que soit le mode** (§49, « Ne pas exposer le JSON »). Aujourd'hui, le bandeau d'un bloc de module inattendu montre un extrait JSON (`ModulesEditor.tsx:191`, `JSON.stringify(block).slice(0, 200)`) [V]. Il devient : « Bloc de forme inattendue : il est conservé tel quel, sans être affiché. Retirez-le pour repartir de l’exemple. » [P, à porter par SM-22].
- Le mot « clé », déjà visible dans « Réglages détaillés (mode expert) », y reste toléré : la mission admet le vocabulaire technique hors de « l'expérience utilisateur normale » (§4). Il disparaît de la vue simple.
- Un essai d'écran (`tests/unit-web/e-methode-mots.test.ts`, qui lit déjà le glossaire) est étendu à ces écrans **et aux écrans du projet** touchés par le Studio (PhasesTab, MigrationPanel, création du projet) [P].

#### 2.3.1 Libellés qui dépendent de la question « Mot Étape »

La maquette montre l'option recommandée. Changer de réponse touche **de nombreux fichiers**, pas une constante [V exécuté, `grep -rli "étape"`, tous sens et commentaires compris] :
- `src` : 147 fichiers `.ts`/`.tsx` (renderer 70, dont 37 dans `features/projects` et 11 dans `features/studio` ; core 46 ; backend 30) ;
- `tests` : 397 fichiers (e2e 42, unit-web 87) ;
- `docs/guide` : 10 fichiers.

Ce sont des plafonds. L'inventaire exact revient au lot de renommage déclenché par la réponse (SM-27 [P], à reporter dans le plan).

| Libellé (maquette) | Aujourd'hui (fichier:ligne) [V] | Si « Garder Phases / Étapes » | Si « État » |
|---|---|---|---|
| Onglet expert « ⟦Statuts⟧ » | « Étapes » (`mots-methodes.ts:54`, onglet `DraftEditor.tsx:44`) | « Étapes » | « États » |
| Page de l'assistant « ⟦Les statuts⟧ » | « Les étapes » (`guided-flow.ts:41`) | « Les étapes » | « Les états » |
| Messages de l'assistant (« Écrivez au moins deux ⟦statuts⟧. », etc.) | `guided.ts:225-244`, `:561`, `:715` | inchangés | « états » |
| Raison de refus du moteur partagé (« … n’est pas prévu par les ⟦statuts⟧ du type ») | « par les étapes du type » (`core/domain/workflow.ts:61`, M1-MOTS-MOTEUR) | inchangée | « états » |
| Kanban : « ⟦Statut⟧ « X » » sur une carte ; « ne change ni son ⟦statut⟧ » | `kanban-columns-messages.ts:12-42` (`:36` `Étape « … »`) ; `kanban-rules-messages.ts:21` (« ni l’étape ») ; `automation-rule-text.ts:34` | inchangés | « état » |
| Alerte de simulation « ⟦Statuts⟧ inutilisés » | « Étapes inutilisées » (`SimulationPanel.tsx:19`) | inchangée | « États inutilisés » |
| Textes de l'essai (« range les cartes par ⟦statut⟧ ») | `trial-view.ts:15`, `:29` | inchangés | « état » |
| Glossaire | `GLOSSAIRE_METHODES.md:12`, `:19`, `:39` | inchangé | réécrit |
| Grandes étapes : « Étape », « Étapes de la méthode », « Étape en cours » | « Phase », « Phases », « Phase en cours » (`ViewsPhasesEditor.tsx`, `PhasesTab.tsx:379`) | « Phase… » | « Étape… » |
| Onglet du projet « Étapes et validations » | « Phases et jalons » (`projectNavAdapter.ts:142` ; 12 fichiers d'essai le citent) | inchangé | « Étapes et validations » |

Ces fichiers relèvent de plusieurs responsables : Studio, moteur (M1), Kanban (T*), guide (S), glossaire. Le renommage passe donc par des passages annoncés (procédure CTRL-5), pas par un lot d'écran du Studio.

### 2.4 Clavier, focus et droits communs (EXISTE, réutilisé partout)

- **Fenêtres** (`Modal`, `src/renderer/components/ui.tsx:138-230`) [V] :
  - le focus initial va sur le contrôle `data-autofocus`, sinon sur le premier champ (`:160-165`) ;
  - Tab et Maj+Tab restent dans la fenêtre ;
  - Échap ferme la fenêtre du dessus seulement ;
  - à la fermeture, le focus revient au bouton qui l'a ouverte.
- **Onglets** (`useTabNav`, `ui.tsx:275-323`, fonction `:294`) [V] : un seul arrêt de tabulation ; flèches gauche et droite, Début et Fin ; Entrée et Espace activent. **La frise reprend ce modèle** (E05).
- **Menus** (`Menu.tsx:1-10`) [V] : Entrée, Espace ou flèche bas ouvrent le menu ; les flèches circulent ; Échap ferme le menu seul. Le composant sait déjà afficher une entrée désactivée avec sa raison, lue et atteignable aux flèches. **Le menu « Plus » des cartes le reprend** (E01).
- **Droits [D] REV-ST-3 (b), « boutons absents sans droit »** (`REVUE_2026-10-20.md:149`) :
  - une action qui demande un droit que le compte n'a pas **n'apparaît pas** : ni bouton, ni entrée de menu ;
  - « désactivé avec sa raison » sert seulement aux causes qui ne tiennent pas aux droits, par exemple « Seule une version publiée s’exporte. » ou « Une méthode fournie se copie : utilisez « Copier ». ».

  RC-2 (« on a surement plus besoin de droit », `RECADRAGE_2026-10-25.md`) ne contredit pas cette règle : un compte qui a tous les droits voit tout. Elle reste vraie quel que soit le sort de la grille des droits.
- **Garde de sortie** : quitter l'éditeur avec un brouillon modifié demande confirmation. L'éditeur passe par `setLeaveGuard` et `confirmLeaveDraft` (`DraftEditor.tsx:62-69`, `:261-269`). Les fenêtres de création utilisent `useDirtyGuard` (`CreateDialogs.tsx:50`, `CreateMethodWizard.tsx:581`) [V].
- **Annonces** : les messages d'état sont dans une zone `role="status"` et `aria-live="polite"`, comme « Toutes les modifications sont enregistrées » (`DraftEditor.tsx:501-503`) [V].
- **Erreur de saisie** : le focus va au premier champ en erreur, comme à la création d'un projet (`NewProjectWizard.tsx:330`) [V].
- **« Plus d'options »** : élément natif `<details>` / `<summary>`, déjà employé au Studio (`PackDialogs.tsx`, `LibraryDialog.tsx`, classe `studio-details`) [V]. Il s'ouvre au clavier par Entrée ou Espace.
- **Aucune touche ne supprime.** La touche Retour arrière ou Suppr ne retire jamais une étape, un document ou une règle (D-64, cible §17).

### 2.5 Tailles d'écran (§32)

Trois tailles sont vérifiées [P, plan SM-22] : 1024 × 640 (petite), 1366 × 768 (standard), 2560 × 1440 (grande). Le zoom va jusqu'à 200 %. Sous 1100 pixels de large :
- la frise passe à la verticale ;
- le panneau d'étape passe sous la frise ;
- les cartes de la galerie passent sur une colonne.

Aucun défilement horizontal de la page.

### 2.6 Données d'exemple de la maquette

Ce sont des **exemples** : aucune règle d'une organisation réelle, aucune règle Exempleville (D-09, D-133), aucun `Expression_Besoin`.

- **Méthode Atelier** (méthode de l'espace).
  - Questions du projet :
    - « Criticité du projet » : Standard, Élevée, Critique (niveaux d'exemple) ;
    - « Le projet contient des données personnelles » : oui ou non ;
    - « Fournisseur externe » : oui ou non.
  - Étapes (4) : Demande → Étude → Réalisation → Bilan. L'étape d'exemple s'appelle « Bilan », et non « Clôture », pour ne pas se confondre avec la fin du projet (§8, H-E28).
  - Points de validation (2) : « Validation de l’étude » (fin d'Étude) et « Recette prononcée » (fin de Réalisation).
  - Documents (6) :
    - Demande : « Fiche de demande » (obligatoire) ;
    - Étude : « Dossier d’étude » (obligatoire, demandé pour « Validation de l’étude »), « Planning » (facultatif), « Analyse des données personnelles » (facultatif) ;
    - Réalisation : « Procès-verbal de recette » (obligatoire, demandé pour « Recette prononcée ») ;
    - Bilan : « Bilan du projet » (obligatoire).
  - Réunions (2) : « Réunion de lancement » (Demande, facultative) et « Réunion de bilan » (Bilan, facultative).
  - Règles de la méthode (3) :
    - « Données personnelles » : Si « Le projet contient des données personnelles » est « Oui », alors « Analyse des données personnelles » devient obligatoire.
    - « Criticité élevée » : Si la criticité du projet est au moins « Élevée », alors « Réunion de bilan » devient obligatoire.
    - « Lancement si fournisseur » : Si « Fournisseur externe » est « Oui », alors « Réunion de lancement » devient obligatoire.
  - Version 1.0 publiée. **Projet A** créé en 1.0 : criticité Élevée, données personnelles Oui, fournisseur Non ; étape en cours : Étude.
  - Version 1.1 :
    - + « Fiche de risques » (Étude, facultatif) ; + « Guide utilisateur » (Bilan, facultatif) ;
    - − « Réunion de bilan » ;
    - ~ « Données personnelles » (« ou bien la criticité est « Critique » ») ; ~ « Criticité élevée » (vise maintenant « Fiche de risques ») ; ~ « Lancement si fournisseur » (« et aussi la criticité est au moins « Élevée » ») ;
    - ~ « Validation de l’étude » (exception justifiée permise).

    **Projet B** est créé en 1.1 (criticité Standard, données personnelles Non, fournisseur Oui ; étape en cours : Demande).
- **Méthode Chantiers** (exemple du §23) : versions 2.0 et 2.1 publiées, brouillon 2.2, version 1.0 archivée, brouillon 2.3 archivé. Elle ne sert qu'à l'écran E12.

Le §39 demande « 2 règles ». La maquette en a 3, pour montrer « ~ 3 règles modifiées » du §25 : « Lancement si fournisseur » vient d'un modèle de règle choisi dans l'assistant ; les deux autres sont ajoutées dans l'éditeur.

### 2.7 Rubriques de chaque fiche d'écran

**Croquis · Textes · Actions · Plus d'options · États · Clavier et focus · Existe ou neuf · Lots et essais.** Les noms accessibles cités sont ceux que les e2e viseront, par `getByRole(rôle, { name })`.

---

## 3. Carte du parcours

### 3.1 Parcours du §60

| §60 | Écran(s) | Sort |
|---|---|---|
| Studio | E01 Galerie | ÉTENDU |
| → Nouvelle méthode | E01 (bandeau des quatre chemins) → E02, E03, E04 ou E17 | ÉTENDU |
| → Ajouter mes étapes | E03 page 3, E05 frise | NEUF |
| → Ajouter mes validations | E03 page 4, E06 | ÉTENDU |
| → Ajouter mes documents | E03 page 5, E06 | NEUF (documents nommés) |
| → Ajouter mes réunions | E03 page 6, E06 | NEUF |
| → Ajouter éventuellement mes règles | E03 page 8, E08 | NEUF |
| → Essayer ma méthode | E10 | ÉTENDU |
| → Corriger les problèmes | E09 | ÉTENDU |
| → Publier | E11 | ÉTENDU |
| → Créer un projet avec cette méthode | E13 (« Utiliser ») | ÉTENDU |
| → Faire évoluer la méthode | E12 (« Nouvelle version ») → E05 | ÉTENDU |
| → Publier une nouvelle version | E11 (« Ce qui change ») | ÉTENDU |
| → Conserver les anciens projets sans changement | E15 | EXISTE (+ un avis) |
| → Migrer volontairement un projet si nécessaire | E16 | ÉTENDU |

### 3.2 Scénario du §39 (données du §2.6)

| # | Étape du §39 | Écran | Lot du plan | Essai du lot |
|---|---|---|---|---|
| 1 | Créer une méthode | E01 → E03 | existant ; SM-09, SM-20 | `sm20-assistant.spec` |
| 2 | Créer 4 étapes | E03 page 3 ou E05 | SM-05 | `sm05-frise.spec` |
| 3 | Créer 2 points de validation | E03 page 4 ou E06 | SM-10 | `sm10-points.spec` |
| 4 | Ajouter 6 livrables | E03 page 5 ou E06 | SM-13 | `sm13-livrables.spec` |
| 5 | Ajouter 2 réunions | E03 page 6 ou E06 | SM-15 | `sm15-reunions.spec` |
| 6 | Ajouter 2 règles | E08 | SM-17 | `sm17-regles.spec` |
| 7 | Tester la méthode | E10 | SM-18 | `sm18-essayer.spec` |
| 8 | Corriger une erreur | E09 | SM-07, SM-19 | `sm19-corriger.spec` |
| 9 | Publier la version 1 | E11 | existant ; SM-06 | `sm06-versionnement` |
| 10 | Créer un projet | E13 | existant ; SM-09, SM-13 | `sm13-livrables-api` |
| 11 | Utiliser le projet | E14 | SM-10, SM-13, SM-15, SM-17 | e2e de ces lots |
| 12 | Modifier la méthode | E12 → E05 | existant ; SM-06 | `sm06-versionnement` |
| 13 | Publier la version 2 | E11 | existant ; SM-12 | `sm12-ce-qui-change.spec` |
| 14 | Le projet existant reste en version 1 | E15 | existant (`studio.test.ts:189-220`) | rejoué dans `sm23` |
| 15 | Créer un projet en version 2 | E13 | existant | rejoué dans `sm23` |
| 16 | Comparer les deux **projets** | E18 (et sa partie « Ce qui change entre leurs versions », tirée de E12) | SM-21 [P], après SM-12 et SM-17 | `sm21-comparer-projets.spec` [P] |
| 17 | Proposer une migration du premier projet | E15 | existant ; SM-21 | `sm21-migration.spec` |
| 18 | Afficher les impacts | E16 | SM-21 | `sm21-migration-impacts` |
| 19 | Migrer volontairement | E16 | existant ; SM-21 | `sm21-migration.spec` |
| 20 | Aucune donnée historique perdue | E16 (retour arrière) | SM-02, SM-21 | `sm21-retour-arriere-identique` |

**Lecture de l'étape 16** [H-E27]. « 15. créer un nouveau projet en version 2 ; 16. comparer les deux » : « les deux » suit immédiatement deux projets (le projet A resté en version 1, le projet B en version 2). Le cahier lit donc « comparer les deux projets ». La comparaison des deux versions (E12) en est une partie. Le plan (§9, SM-12) doit le reprendre : aujourd'hui SM-12 ne compare que des versions (voir « notes »).

**Numéros de version** [H-E4]. « Nouvelle version » propose la version mineure suivante, comme aujourd'hui (`bumpMinor` : `CreateDialogs.tsx:45` pour la proposition à l'écran, `methods.ts:248` au dorsal) [V]. La « version 1 » et la « version 2 » du §39 sont donc 1.0 puis 1.1, sauf si l'on choisit 2.0 dans « Plus d'options ».

---

## 4. Les écrans

### E01 — Galerie de méthodes, avec les quatre chemins de création (§13, §14)

**Croquis** (compte administrateur)

```text
+------------------------------------------------------------------------------------------+
| Méthodes                                                                                 |
| Une méthode décrit les étapes, les points de validation, les documents et les réunions   |
| de vos projets. Une version publiée ne change plus : chaque projet garde la sienne.      |
|                                                                                          |
| Créer une méthode                                                                        |
| +------------------------+ +------------------------+ +-----------------+ +------------+ |
| | Adapter une méthode    | | Créer avec un          | | Importer un     | | Créer une  | |
| | existante (recommandé) | | assistant              | | fichier         | | méthode    | |
| | Partez d’une méthode   | | Quelques questions     | | Une méthode     | | vide       | |
| | proche de la vôtre ;   | | simples, puis un       | | exportée depuis | | Pour les   | |
| | l’originale ne change  | | brouillon à essayer.   | | Project OS.     | | personnes  | |
| | pas.                   | |                        | |                 | | habituées. | |
| +------------------------+ +------------------------+ +-----------------+ +------------+ |
|                                                                                          |
| Rechercher une méthode ‹                                   ›                             |
|                                                                                          |
| Fournies avec Project OS (4)                                                             |
| +------------------------------------+ +------------------------------------+            |
| | Méthode par phases                 | | Méthode simple                     |            |
| | Publiée · version 1.3              | | Publiée · version 1.6              |            |
| | 3 étapes : Cadrage → Réalisation   | | Sans étapes : les projets avancent |            |
| |   → Clôture                        | |   librement.                       |            |
| | Utilisée par 2 projets             | | Utilisée par 5 projets             |            |
| | [[ Utiliser ]] [ Ouvrir ] [ Copier ] [ Plus v ]                         |            |
| +------------------------------------+ +------------------------------------+            |
|                                                                                          |
| Méthodes de l’espace (1)                                                                 |
| +------------------------------------------------------------------+                     |
| | Méthode Atelier                                                  |                     |
| | Publiée · version 1.0          Brouillon 1.1 en cours            |                     |
| | 4 étapes : Demande → Étude → Réalisation → Bilan                 |                     |
| | 2 points de validation · 6 documents · 2 réunions                |                     |
| | Utilisée par 1 projet                                            |                     |
| | [[ Utiliser ]] [ Ouvrir ] [ Reprendre le brouillon 1.1 ] [ Plus v ]                    |
| +------------------------------------------------------------------+                     |
|                                                                                          |
| ▸ Archivées (1)                                                                          |
|                                                                                          |
| Méthodes prêtes à l’emploi : 8 méthodes complètes, à ajouter à l’espace si vous le       |
| souhaitez.   [ Voir les méthodes prêtes à l’emploi… ]                                    |
|                                                                                          |
| ▸ Plus d’options                                                                         |
+------------------------------------------------------------------------------------------+
```

**Textes**

- Titre : « Méthodes ». Il ne change pas, c'est le nom de la rubrique (`index.tsx:10`).
- Phrase d'introduction : « Une méthode décrit les étapes, les points de validation, les documents et les réunions de vos projets. Une version publiée ne change plus : chaque projet garde la sienne. »
- Bandeau : « Créer une méthode » et quatre boutons-cartes, dans cet ordre :
  - « Adapter une méthode existante (recommandé) » : « Partez d’une méthode proche de la vôtre ; l’originale ne change pas. »
  - « Créer avec un assistant » : « Quelques questions simples, puis un brouillon à essayer. »
  - « Importer un fichier » : « Une méthode exportée depuis Project OS. »
  - « Créer une méthode vide » : « Pour les personnes habituées. »
- Sections :
  - « Fournies avec Project OS (‹n›) » ;
  - « Méthodes de l’espace (‹n›) » ;
  - « Importées (‹n›) », masquée si elle est vide ;
  - « Archivées (‹n›) », repliée : les méthodes dont toutes les versions publiées sont archivées.
- Carte (une par méthode, sur sa dernière version publiée) :
  - nom ;
  - « Publiée · version ‹1.0› » ou « Brouillon · version ‹1.0› » ;
  - « Brouillon ‹1.1› en cours » si un brouillon existe ;
  - le résumé : « ‹4› étapes : ‹Demande → Étude → Réalisation → Bilan› », ou « Sans étapes : les projets avancent librement. » ;
  - « ‹2› points de validation · ‹6› documents · ‹2› réunions », chaque partie seulement si elle n'est pas nulle ;
  - « Utilisée par ‹1› projet » : compte limité aux projets lisibles par le compte (D-60 (14), lot SM-03) ;
  - le libellé « Prête à l’emploi » et l'origine « extension », gardés tels qu'aujourd'hui.
- Menu « Plus » : « Nouvelle version », « Exporter… », « Archiver… ».
  - Une entrée qui demande un droit que le compte n'a pas est **absente** [D] REV-ST-3 (b).
  - Une entrée indisponible pour une autre raison reste et dit pourquoi : « Nouvelle version — une méthode fournie se copie », « Exporter… — seule une version publiée s’exporte ».
- Ligne de la bibliothèque : « Méthodes prêtes à l’emploi : 8 méthodes complètes, à ajouter à l’espace si vous le souhaitez. » et le bouton « Voir les méthodes prêtes à l’emploi… ».

**Actions**

| Action | Effet | Présente si |
|---|---|---|
| Adapter une méthode existante (recommandé) | ouvre E02 | droit d'écrire un brouillon |
| Créer avec un assistant | ouvre E03 | même droit |
| Importer un fichier | ouvre E17 | toujours (un compte sans droit de partage importe sur ce poste, comme aujourd'hui) |
| Créer une méthode vide | ouvre E04 | droit d'écrire un brouillon |
| Utiliser | ouvre E13, avec la méthode et sa dernière version publiée déjà choisies | une version publiée existe et le compte a le droit de créer un projet |
| Ouvrir | page de la version (E12), ou l'éditeur (E05) pour un brouillon | toujours |
| Copier | ouvre E02, méthode déjà choisie (dernière version publiée) | droit d'écrire un brouillon |
| Reprendre le brouillon ‹1.1› | ouvre E05 | un brouillon existe et le compte a le droit de l'écrire |
| Plus ▸ Nouvelle version | ouvre la fenêtre de E12 | méthode de l'espace et droit d'écrire un brouillon ; sinon désactivé avec sa raison (méthode fournie) |
| Plus ▸ Exporter… | fenêtre d'export (E17, fin) | toujours ; désactivé avec sa raison sans version publiée |
| Plus ▸ Archiver… | fenêtre d'archivage (E12) | droit d'archiver (administrateur par défaut, REV-ST-2) |
| Voir les méthodes prêtes à l’emploi… | fenêtre existante « Méthodes prêtes à l’emploi » | toujours |

**Actions sur une version précise** [H-E29]. Une carte agit sur la **dernière** version publiée. Les actions sur une version plus ancienne (consulter, copier, nouvelle version depuis elle) se font :
- depuis la page de la méthode (E12, liste des versions) ;
- ou depuis le tableau de « Plus d'options ».

Les noms accessibles gardent la version complète, comme aujourd'hui (`StudioPage.tsx:322-344`) : « Copier « ‹nom› » v‹1.6.0› ». Les 21 e2e qui nomment ainsi un bouton du catalogue (annexe C) restent écrivables. Huit d'entre eux copient « Méthode simple » v1.3.0, une version plus ancienne que la dernière (1.6.0) : leur chemin passe par E12 ou par le tableau. Ce travail revient à SM-09.

**Plus d'options** (repli en bas de page) :
- « Afficher toutes les versions en tableau » : le tableau actuel, **gardé** (§49). Colonnes : Méthode, Version, « ⟦État de la version⟧ » (aujourd'hui « Statut », `StudioPage.tsx:286` ; H-E30), Origine, Projets, Actions.
- « Afficher les noms courts des méthodes » : la clé, pour l'expert.

**États**

| État | Affichage |
|---|---|
| Chargement | « Chargement des méthodes… » (indicateur existant) |
| Vide | Impossible en pratique : les méthodes fournies sont installées à l'ouverture (`core/methods.ts:135-163`). Texte prévu : « Aucune méthode dans cet espace. » et le bandeau « Créer une méthode ». |
| Recherche sans résultat | « Aucune méthode ne correspond à « ‹texte› ». » et [ Effacer la recherche ] |
| Erreur de lecture | Bandeau d'erreur existant : « La liste des méthodes n’a pas pu être lue : ‹raison›. » et [ Réessayer ] |
| Compte en lecture seule | Le bandeau des quatre chemins ne montre que « Importer un fichier » ; les cartes n'offrent ni « Copier », ni « Reprendre le brouillon », ni « Archiver… » (REV-ST-3 (b)). |
| Succès | Après un archivage : « « ‹Méthode Atelier› » version ‹1.0› archivée. Elle reste visible dans « Archivées ». » |

**Clavier et focus**
- Ordre de tabulation : les quatre chemins, la recherche, puis chaque carte. Une carte est un groupe (`role="group"`, nom = nom de la méthode) qui contient Utiliser, Ouvrir, Copier et Plus.
- Retour à la galerie : le focus revient sur le bouton « Ouvrir » de la carte quittée [P].
- « Archivées » est un repli natif.

**Existe ou neuf**
- EXISTE : la page « Méthodes » (`StudioPage.tsx:251-360`). Elle contient :
  - le tableau (`:278-356`) et sa colonne « Statut » (`:286`) ;
  - les boutons « Méthodes prêtes à l’emploi… », « Importer un pack… », « Créer ma méthode » et « Nouvelle méthode » (`:265-272`) ;
  - la phrase « Trois façons de commencer » (`:260`) ;
  - Modifier, Abandonner, Consulter, Copier, Nouvelle version et Exporter, avec la version dans le nom accessible (`:322-344`) ;
  - le nombre de projets (`:318`) et l'attribut `data-method` (`:297`).
- ÉTENDU :
  - le tableau devient des cartes par section ; le tableau reste derrière « Plus d'options » ;
  - « Créer ma méthode » n'est plus le bouton principal : c'est « Adapter », recommandé par le §14 ;
  - « Nouvelle version » s'offre depuis toute version (E12), et non plus seulement la plus récente (`:339`).
- NEUF : « Utiliser », la recherche, la section « Archivées », le résumé des étapes sur la carte.
- Gardé tel quel : l'attribut `data-method="‹clé›@‹version›"` sur chaque carte (e2e existants).

**Lots et essais.** SM-09 (galerie, recherche, actions par version, boutons absents sans droit), SM-06 (Archiver), SM-03 (compte des projets). e2e à garder verts ou à adapter dans SM-09 : `studio`, `stu-bibliotheque`, `packs`, `stu-export-anonyme`, `method-deprecation`, et les 21 fichiers de l'annexe C qui nomment un bouton du catalogue. Noms visés : `button « Utiliser « Méthode Atelier » »`, `button « Adapter une méthode existante (recommandé) »`, `group « Méthode Atelier »`.

---

### E02 — Adapter une méthode existante (§14, chemin recommandé)

**Croquis**

```text
+------------------------------------------------------------------+
| Adapter une méthode existante                                [x] |
| 1 sur 2 — Quelle méthode voulez-vous adapter ?                   |
|                                                                  |
| (o) Méthode par phases · version 1.3                             |
|     3 étapes : Cadrage → Réalisation → Clôture                   |
| ( ) Méthode simple · version 1.6                                 |
|     Sans étapes                                                  |
| ( ) Méthode Atelier · version 1.0                                |
|     4 étapes : Demande → Étude → Réalisation → Bilan             |
|                                                                  |
| Vous n’y trouvez pas votre bonheur ?                             |
| [ Voir les méthodes prêtes à l’emploi… ]                         |
|                                        [ Annuler ] [[ Suivant ]] |
+------------------------------------------------------------------+

+------------------------------------------------------------------+
| Adapter une méthode existante                                [x] |
| 2 sur 2 — Le nom de votre méthode                                |
|                                                                  |
| La méthode « Méthode par phases » reste intacte : votre copie    |
| est une nouvelle méthode de l’espace, modifiable librement.      |
|                                                                  |
| Nom de votre méthode *  ‹ Copie de Méthode par phases        ›   |
| ▸ Plus d’options                                                 |
|                          [ Annuler ] [ Retour ] [[ Créer le brouillon ]] |
+------------------------------------------------------------------+
```

**Textes**
- Titre : « Adapter une méthode existante ». Aujourd'hui : « Copier « ‹nom› » v‹version› » (`CreateDialogs.tsx:57`).
- Pages : « 1 sur 2 — Quelle méthode voulez-vous adapter ? » et « 2 sur 2 — Le nom de votre méthode ».
- Texte de la copie :
  - pour une méthode fournie ou prête à l'emploi, le texte d'aujourd'hui (`CreateDialogs.tsx:98-102`) : « La méthode ‹fournie› reste intacte : la copie est une nouvelle méthode de l’espace, modifiable librement. » ;
  - pour une méthode de l'espace, NEUF (aujourd'hui aucun texte) : « La méthode « ‹nom› » reste intacte : votre copie est une nouvelle méthode de l’espace, modifiable librement. »
- Nom proposé : « Copie de ‹nom› » (`copyName`, existant, `CreateDialogs.tsx:41`).
- Bouton final : « Créer le brouillon » (existant, `:86`).

**Plus d'options**
- « Nom court de la méthode » : la clé, avec l'aide existante « Sert à reconnaître la méthode quand vous l’échangez. » (`mots-methodes.ts:58-59`).
- « Numéro de version » : « 1.0.0 », avec l'aide « Par exemple 1.0.0. »

Ces deux champs sont visibles d'emblée aujourd'hui (`CreateDialogs.tsx:106-118`). Ils passent derrière « Plus d'options » [H-E5].

**Actions.** Choisir une méthode publiée de l'espace : fournie, de l'espace ou importée (la version publiée la plus récente ; une ancienne version se copie depuis E12). « Voir les méthodes prêtes à l’emploi… » ouvre la fenêtre existante : on ajoute d'abord la méthode à l'espace (droit d'import), puis on l'adapte. La décision Q-STU-6 « Sur demande » [D] est respectée, et aucun droit ne change [H-E6].

**États**
- Aucune méthode publiée : « Aucune méthode publiée à adapter : créez-en une avec l’assistant. »
- Nom vide : « Suivant » et « Créer le brouillon » sont désactivés, et la raison s'affiche sous le champ : « Donnez un nom à votre méthode. » (même message que `guided.ts:283`).
- Nom court invalide (Plus d'options) : message existant (`CreateDialogs.tsx:111`).
- Échec : bandeau « Création impossible » et la raison.
- Succès : avis existant « Brouillon créé : ‹nom› v‹version› » (`StudioPage.tsx:173`). L'éditeur E05 s'ouvre.

**Clavier et focus.** Les méthodes sont des choix radio ; les flèches les parcourent. Page 2 : focus dans le nom. Entrée valide.

**Existe ou neuf.** EXISTE : la fenêtre de copie (`CreateDialog`, `CreateDialogs.tsx:30-122`) et la copie au dorsal (`methods.ts:225-293`). NEUF : la page 1 (choisir la méthode à adapter), car aujourd'hui « Copier » part d'une ligne du catalogue ; le texte de copie pour une méthode de l'espace.

**Lots et essais.** SM-09. e2e : `studio.spec` (« parcours 2 : méthode personnalisée, de la copie à la nouvelle version ») reste vert, son chemin étant adapté par SM-09.

---

### E03 — Assistant « Créer ma méthode » : les 8 questions du §15

**Principe.**
- Une question par page.
- Les questions 2, 6, 7 et 8 sont facultatives : une réponse vide ou « Non » suffit, et « Suivant » passe à la suite.
- L'assistant produit **un brouillon, jamais une version publiée**. Il ne fait que `createDraft` puis `updateDraft`, et `deleteDraft` pour défaire un brouillon vide si la seconde écriture échoue (`guided-flow.ts:224-240`, `:238`) [V].
- Les sept pages actuelles restent toutes accessibles, derrière « Préciser davantage » (page R) [H-E7].
- **Format.** Répondre aux pages 2 et 5 à 8 crée des objets du format v2 (cible §4.4) : le brouillon passe alors en v2 (question « Format », Q-ARC-1). Les pages 1, 3 et 4 restent en v1.

**Cadre commun**

```text
+--------------------------------------------------------------------------+
| Créer ma méthode                                                     [x] |
| Page 3 sur 8 — Vos grandes étapes                                        |
|                                                                          |
|   (contenu de la page)                                                   |
|                                                                          |
|   (raison du refus de « Suivant », s’il y en a une)                       |
|                                          [ Annuler ] [ Retour ] [[ Suivant ]] |
+--------------------------------------------------------------------------+
```

- **Titre** : « Créer ma méthode » (existant, `CreateMethodWizard.tsx:611`).
- **Progression** : « Page ‹3› sur 8 — ‹titre› ». Aujourd'hui elle dit « Étape 2 sur 7 » (`guided-flow.ts:96-101`). Le mot « Étape » y prendrait un autre sens : il est remplacé par « Page » [H-E3].
- **Boutons** : « Annuler », « Retour », « Suivant » (existants, `CreateMethodWizard.tsx:517-555`).
- **Raison du refus** : affichée sous la page, dans une zone `role="status"` (existant, `:509-513`).

**Page 1 — « Le nom de votre méthode »** (EXISTE, `CreateMethodWizard.tsx:117-128`)

```text
Comment s’appelle votre méthode ?
Nom de la méthode *        ‹ Méthode Atelier                          ›
À quoi sert-elle ? (facultatif)
‹                                                                     ›
```

Raison du refus : « Donnez un nom à votre méthode. » (`guided.ts:283`).

**Page 2 — « À quels projets ? »** (NEUF, facultative)

```text
À quels projets s’applique-t-elle ? (facultatif)
‹ Les projets de l’atelier qui durent plus d’un mois                  ›
Ce texte aide à choisir la bonne méthode ; il ne change rien au
fonctionnement des projets.
```

Donnée : `meta.appliesTo` (format v2, SM-08). Le texte est affiché sur la carte de la galerie et au choix de la méthode d'un projet.

**Page 3 — « Vos grandes étapes »** (NEUF)

```text
Quelles sont vos grandes étapes ?
Écrivez-les dans l’ordre, une par ligne.
‹ Demande                                                             ›
‹ Étude                                                               ›
‹ Réalisation                                                         ›
‹ Bilan                                                               ›
Aperçu : Demande → Étude → Réalisation → Bilan   (4 étapes)

[ Partir de l’exemple : Demande → Étude → Réalisation → Validation → Clôture ]
( ) Mes projets n’ont pas d’étapes : ils avancent librement.
```

- La liste est **vide au départ**. Aucun cycle n'est imposé (D-18) : l'exemple n'est qu'un bouton [H-E8]. Il reprend l'exemple de la mission (§16), qui contient « Validation » et « Clôture » : deux collisions signalées au §8.
- Raisons du refus :
  - « Écrivez au moins une étape, ou choisissez « Mes projets n’ont pas d’étapes ». » ;
  - « Deux étapes portent le même nom : « ‹Étude› ». » ;
  - « ‹borne› étapes au plus. » La valeur suit la borne de la cible §4.8, en cours de recalcul après relecture : 100 aujourd'hui dans la cible, alors que l'exigence « 10 fois le jeu du §33 » demanderait 300.
- Donnée : `phases[]`, au format v1 [V : `method.ts:394-410`]. Aujourd'hui l'assistant produit toujours `phases: []` (`guided.ts:644`).

**Page 4 — « Vos validations »** (NEUF)

```text
Certaines étapes doivent-elles être validées ?
Pour passer d’une étape à la suivante, une personne décide toujours :
« validé », « validé avec réserves » ou « refusé ».
Cochez les étapes dont cette décision doit porter un nom : c’est un point
de validation. Vous pourrez ensuite lui demander des documents à vérifier.

[ ] Demande
[x] Étude          Nom du point : ‹ Validation de l’étude        ›
[x] Réalisation    Nom du point : ‹ Recette prononcée            ›
[ ] Bilan
```

- Nom proposé : « Validation de « ‹étape› » », modifiable.
- **Ce que fait le moteur aujourd'hui** [V lu, `src/backend/modules/core/phases.ts:343-346`]. Une étape avec ou sans jalon de sortie prend le même chemin : une décision humaine (validé, validé avec réserves, refusé), avec des prérequis vides si le jalon n'en a pas. L'exception justifiée n'est offerte que si la méthode la permet (`derogable`, faux sans jalon). La page ne promet donc pas une « simple décision » opposée à une « validation » : un point de validation **nomme** la décision et pourra porter des vérifications [H-E9].
- Le niveau du point (bloquant, obligatoire ou pour information) ne se choisit pas ici. Il reste celui d'aujourd'hui, en attendant la réponse « Validations » (Q-ARC-2).
- Page masquée si la page 3 dit « pas d'étapes ».

**Page 5 — « Vos documents indispensables »** (NEUF ; la page actuelle « Les documents » est déplacée en page R)

```text
Quels documents sont indispensables ?
Pour chaque étape, un document par ligne. Ils seront obligatoires, et
vérifiés au moment de passer à l’étape suivante.

Demande       ‹ Fiche de demande                                      ›
              Vérifié au passage à l’étape suivante.
              [ Donner un nom à cette décision ]
Étude         ‹ Dossier d’étude                                       ›
              Demandé pour « Validation de l’étude »
Réalisation   ‹ Procès-verbal de recette                              ›
              Demandé pour « Recette prononcée »
Bilan         ‹ Bilan du projet                                       ›
              Vérifié à la fin du projet.

Les documents facultatifs, les modèles et les catégories s’ajoutent
ensuite, étape par étape.
```

- Les documents écrits ici sont **obligatoires** : la question dit « indispensables ».
- Ils sont rattachés au point de validation de l'étape, s'il y en a un, sinon à la décision de fin de l'étape (cible §4.4).
- **[O] Règle métier non tranchée** (§11.3, a). Dans une étape **sans point nommé**, un document obligatoire bloque-t-il la décision de fin d'étape, ou est-il seulement rappelé ? La maquette écrit « Vérifié au passage à l’étape suivante. » sans dire si cela bloque. Le cas est à rattacher à la question « Validations ».
- « Donner un nom à cette décision » [P] revient à la page 4 avec l'étape cochée : c'est l'option B proposée par la relecture. Elle rend la vérification visible, sans trancher son niveau.
- Pour la dernière étape, « Vérifié à la fin du projet. » ne s'affiche que si l'auteur rattache le document à la fin du projet (E06) ; par défaut, la règle est la même que pour les autres étapes.
- Raisons du refus : « Un nom de document est vide. » (`guided.ts:295`) ; « Deux documents de l’étape « ‹Étude› » portent le même nom. »
- Donnée : `deliverables[]` (format v2, SM-13).

**Page 6 — « Vos réunions »** (NEUF, facultative)

```text
Quelles réunions sont nécessaires ? (facultatif)
Nom                        Quand                            Obligatoire
‹ Réunion de lancement › [ Pendant « Demande »       v ]   [ ]
‹ Réunion de bilan     › [ Pendant « Bilan »         v ]   [ ]
[ Ajouter une réunion ]
```

- La liste « Quand » propose « Pendant « ‹étape› » » pour chaque étape, puis « Tout au long du projet ».
- « Obligatoire » est décoché par défaut.
- Donnée : `expectedMeetings[]` (format v2, SM-15).

**Page 7 — « Niveaux d’importance »** (NEUF, facultative)

```text
Existe-t-il plusieurs niveaux d’importance ou de complexité ?
(o) Non, tous mes projets se traitent de la même façon.
( ) Oui :
    Nom de la question  ‹ Criticité du projet                         ›
    Niveaux, du plus faible au plus fort (exemples, à changer) :
    ‹ Standard › ‹ Élevée › ‹ Critique ›  [ Ajouter un niveau ]
    [x] Demander ce niveau à la création de chaque projet
```

- Les noms de niveaux sont des **exemples**, dits comme tels (Q-STU-3 [D] pour les valeurs d'exemple).
- La case « Demander ce niveau… » est cochée par défaut : la question est alors obligatoire à la création du projet [H-E10].
- Donnée : un champ de projet de type liste, désigné par `projectCriticality` (format v2, SM-11).

**Page 8 — « Règles selon le projet »** (NEUF, facultative)

```text
Certaines règles changent-elles selon le projet ?
(o) Non, pas pour l’instant.
( ) Oui, à partir d’un modèle de règle :
    [ ] Selon la criticité du projet
        Si la criticité du projet est au moins [ Élevée v ],
        alors [ Réunion de bilan v ] [ devient obligatoire v ].
    [x] Selon la présence d’un fournisseur
        Cette règle a besoin de la question « Fournisseur externe » (oui ou non).
        Elle sera ajoutée aux questions du projet.
        Si « Fournisseur externe » est « Oui »,
        alors [ Réunion de lancement v ] [ devient obligatoire v ].
    [ ] Selon les données personnelles
    [ ] Selon le type de projet
    [ ] Selon le budget
Les autres règles s’écrivent ensuite, en phrases, dans « Règles de la méthode ».
```

- Les cibles proposées sont **seulement** les documents et réunions déjà écrits aux pages 5 et 6.
- Un modèle est une phrase à compléter, copiée dans la méthode sans lien gardé (cible §5.8).
- Le modèle « Selon l’état d’un point de validation » n'est offert que dans l'éditeur (E08), pour que la page reste courte.

**Page R — « Voici votre méthode »** (EXISTE, `CreateMethodWizard.tsx:454` ; contenu ÉTENDU)

```text
Voici votre méthode
« Méthode Atelier » — Les projets de l’atelier qui durent plus d’un mois
Demande → Étude ◆ → Réalisation ◆ → Bilan
- Demande : Fiche de demande (obligatoire, vérifiée au passage à l’étape suivante) ; Réunion de lancement
- Étude : Dossier d’étude (obligatoire) ; point « Validation de l’étude »
- Réalisation : Procès-verbal de recette (obligatoire) ; point « Recette prononcée »
- Bilan : Bilan du projet (obligatoire) ; Réunion de bilan
- Si « Fournisseur externe » est « Oui », alors « Réunion de lancement » devient obligatoire.
Elle sera créée en brouillon : rien n’est publié tant que vous ne le décidez pas.

[ Préciser davantage : ce que vous suivez, ⟦les statuts⟧ des éléments, les informations, les vues ]

               [ Annuler ] [ Retour ] [ Créer le brouillon ] [[ Créer et essayer ma méthode ]]
```

- « Préciser davantage » ouvre, dans l'ordre, les pages actuelles : « Ce que vous suivez », « ⟦Les statuts⟧ » (aujourd'hui « Les étapes », `guided-flow.ts:41`), « Les informations », « Les sortes de documents » (aujourd'hui « Les documents ») et « Les vues ». Elles gardent leurs réponses, leurs textes et leurs essais ; seuls leurs titres changent.
- Sans « Préciser davantage », les réponses par défaut sont les suivantes [H-E7] :
  - « Des actions » ;
  - « Des documents » si la page 5 en contient ;
  - « Des réunions » si la page 6 en contient ;
  - les ⟦statuts⟧ proposés ;
  - les vues Liste et Kanban (comme `INITIAL`, `CreateMethodWizard.tsx:572`).

  [V exécuté] Avec ces réponses, l'assistant actuel produit un brouillon valide et la simulation ne donne **aucune alerte ni information** (sonde de l'annexe B, trois cas). Les alertes existantes n'ajoutent donc rien au compte du Test A.
- « Créer et essayer ma méthode » crée le brouillon, ouvre l'éditeur (E05), puis ouvre aussitôt « Essayer ma méthode » (E10). « Créer le brouillon » (existant) ouvre seulement l'éditeur.

**États de l'assistant**
- Erreur de création : bandeau existant « Création impossible » et les phrases existantes (`guided-flow.ts:226-239`), par exemple « Votre méthode n’a pas pu être créée : ‹raison›. Vos réponses sont gardées : vous pouvez réessayer. »
- Le brouillon vide créé avant l'échec est retiré par `deleteDraft` (`guided-flow.ts:238`). [O] Si l'abandon d'un brouillon devient un archivage (SM-06), ce retour arrière technique doit rester un effacement : sinon un brouillon vide archivé apparaît à chaque échec. Le plan doit séparer les deux cas (voir « notes »).
- Double clic : un seul brouillon (verrou existant, `CreateMethodWizard.tsx:589-604`).
- Fermeture avec des réponses : garde de sortie existante (`useDirtyGuard`, `:581`).
- Succès : avis existant « Votre méthode « ‹nom› » est prête, en brouillon : essayez-la, puis publiez-la quand elle vous convient. » (`StudioPage.tsx:179`).

**Clavier et focus**
- Le focus va sur le premier champ de chaque page (`data-autofocus`, existant pour le nom, `:122`).
- Page 3 : Entrée à la fin d'une ligne crée la ligne suivante ; l'aperçu de la frise est annoncé (« 4 étapes ») dans la zone d'état.
- Pages 4 et 6 : chaque case et chaque liste a un nom complet, par exemple « L’étape « Étude » se termine par un point de validation » ou « Quand a lieu « Réunion de lancement » ».

**Existe ou neuf.** EXISTE : la fenêtre, la navigation, la raison du refus, la création sûre et les 7 pages (`guided-flow.ts:28-46`, `CreateMethodWizard.tsx`). NEUF : les pages 2 à 8 du §15, « Préciser davantage », la progression « Page ‹n› sur 8 » et le bouton « Créer et essayer ma méthode ». ÉTENDU : le récapitulatif.

**Lots et essais.** SM-20 (dépend de SM-17 ; les pages 2 à 6 peuvent partir dès SM-15). Le « À faire » et les critères de SM-20 doivent nommer « Préciser davantage », « Page ‹n› sur 8 » et « Créer et essayer ma méthode ». Son critère « Les anciennes pages fonctionnent comme avant » devient « les anciennes pages restent accessibles derrière « Préciser davantage », avec les mêmes réponses » (voir « notes »). e2e à adapter : `e-methode-assistant.spec` (son chemin passe par « Préciser davantage » ; il clique aussi les onglets « Types d’éléments », « Vues » et « Simulation »), `tests/unit-web/e-methode-assistant.test.ts`. Neuf : `sm20-assistant.spec`, qui compte les actions du Test A (§5).

---

### E04 — Créer une méthode vide (§14, personnes habituées)

```text
+------------------------------------------------------------+
| Créer une méthode vide                                 [x] |
| Nom de la méthode *  ‹ Méthode Atelier                  ›  |
| ▸ Plus d’options  (Nom court de la méthode, Numéro de version) |
|                         [ Annuler ] [[ Créer le brouillon ]] |
+------------------------------------------------------------+
```

- **Textes.** Titre « Créer une méthode vide » ; aujourd'hui « Nouvelle méthode » (`CreateDialogs.tsx:57`). Bouton « Créer le brouillon » (existant, `:86`).
- **Effet.** Le brouillon a une définition vide (`emptyDefinition`, `methods.ts:52`, appelée `:259`) [V]. L'éditeur E05 s'ouvre sur la frise vide.
- **États, clavier.** Comme E02, page 2.
- **Existe ou neuf.** EXISTE : `CreateDialog` de genre `blank`. ÉTENDU : le titre et le repli « Plus d’options » [H-E5].
- **Essais.** `studio.spec` reste vert, avec son libellé mis à jour (6 fichiers d'essai citent « Nouvelle méthode », annexe C).

---

### E05 — Éditeur principal : frise des étapes (§16)

**Croquis** (fenêtre standard ; sur une petite fenêtre, la frise est verticale et le panneau passe dessous)

```text
+------------------------------------------------------------------------------------------+
| Méthode Atelier   Brouillon · version 1.0          Toutes les modifications sont enregistrées |
| [ Retour aux méthodes ] [ Enregistrer le brouillon ] [ Essayer ma méthode ]              |
| [ (x) 1 bloquant · (!) 2 à vérifier ] [[ Publier… ]] [ Plus v ]                          |
+------------------------------------------------------------------------------------------+
| 3 problèmes détectés : (x) 1 bloquant · (!) 2 à vérifier          [ Voir les problèmes ] |
+------------------------------------------------------------------------------------------+
| Étapes de la méthode                                                                     |
|                                                                                          |
|  [ 1 Demande ] → [ 2 Étude ◆ ] → [[ 3 Réalisation ◆ ]] → [ 4 Bilan ] → [ Fin du projet ] |
|                                                              [ + Ajouter une étape ]     |
|  ◆ : l’étape se termine par un point de validation.                                      |
|                                                                                          |
|  ▸ Plus d’options : Questions du projet · Criticité du projet · Règles de la méthode     |
|    (Si… alors…) · Catégories de documents · Rôles du projet · Réglages détaillés         |
|    (mode expert)                                                                         |
+------------------------------------------------------------------------------------------+
|  Panneau de l’étape sélectionnée (écran E06)                                             |
+------------------------------------------------------------------------------------------+
```

**Textes**
- En-tête : « ‹nom› », « Brouillon · version ‹1.0› ».
- État d'enregistrement (existant, `DraftEditor.tsx:501-503`) : « Modifications non enregistrées » ou « Toutes les modifications sont enregistrées ».
- Boutons :
  - « Retour aux méthodes » (aujourd'hui « Retour au catalogue », `:507` ; 6 fichiers d'essai le citent) [H-E11] ;
  - « Enregistrer le brouillon » (existant) ;
  - « Essayer ma méthode » (existant, `mots-methodes.ts:20`) ;
  - pastille des problèmes « (x) ‹1› bloquant · (!) ‹2› à vérifier », ou « Aucun problème » ;
  - « Publier… » (existant). Il est **absent** pour un compte qui n'a pas le droit de publier (REV-ST-3 (b)). À sa place : « La publication est faite par un administrateur de l’espace. » [P]. Aujourd'hui il est montré à tous, puis refusé (`mots-methodes.ts:23`) ;
  - « Plus » :
    - « Archiver ce brouillon » (aujourd'hui « Abandonner ce brouillon », `mots-methodes.ts:43`, montré seulement avec le droit, `DraftEditor.tsx:325`, `:513-524`), selon la décision « Archiver » ;
    - « Exporter… », désactivé avec la raison « Seule une version publiée s’exporte. ».
- Frise : titre « Étapes de la méthode » ; chaque étape « ‹n› ‹nom› » ; le repère « ◆ » ; le bouton final « Fin du projet » ; « + Ajouter une étape » ; la légende « ◆ : l’étape se termine par un point de validation. »
- Ajout : un champ en place, « Nom de la nouvelle étape ‹ › », avec [ Ajouter ] et [ Annuler ].
- « Fin du projet » ouvre le panneau « Fin du projet » : c'est l'actuel « Jalon de clôture du projet » (`ViewsPhasesEditor.tsx:392`), avec son bilan obligatoire. Le mot « Clôture » n'est pas employé au Studio pour cet acte (H-E28, §8).

**Actions**

| Action | Effet |
|---|---|
| Cliquer une étape | la sélectionne ; son contenu s'affiche dans le panneau (E06) |
| + Ajouter une étape | ajoute l'étape à la fin et la sélectionne ; la clé est neuve et n'a servi dans aucune version antérieure (cible §4.7) |
| Déplacer avant ou après (panneau, ou Alt+flèche) | change l'ordre |
| Glisser une étape | même effet, jamais la seule façon de faire [H-E12] |
| Fin du projet | panneau de fin du projet |
| Plus d'options ▸ … | ouvre la page correspondante, dans l'éditeur |

**Plus d'options (niveau de la méthode)**
- « Questions du projet » : l'actuel onglet « Champs du projet » (`DraftEditor.tsx:42`), en vue simple : nom de la question, sorte de réponse, obligatoire ou non.
- « Criticité du projet » (SM-11).
- « Règles de la méthode (Si… alors…) » (E08).
- « Catégories de documents » (NEUF, format v2 `deliverableCategories`) : ajouter, renommer, ordonner, retirer avec confirmation. Une catégorie citée par un document ne se retire qu'après confirmation qui liste ces documents. Lot SM-13 [P, absent du plan aujourd'hui].
- « Rôles du projet » : l'existant `ProjectRolesEditor`.
- « Réglages détaillés (mode expert) » : **les 9 onglets d'aujourd'hui**, sans rien retirer (`DraftEditor.tsx:40-50`), avec leur bandeau (`:533-536`).
  - Les onglets gardent leurs noms, sauf « Étapes », qui suit la question « Mot Étape » (⟦Statuts⟧, §2.3.1).
  - Les e2e qui les cliquent (14 fichiers, annexe C) n'ont qu'un geste à ajouter : ouvrir « Réglages détaillés ».
  - L'onglet « Phases » y montre les mêmes données que la frise.

**États**

| État | Affichage |
|---|---|
| Aucune étape | « Pas encore d’étape. Une méthode peut aussi n’en avoir aucune : ses projets avancent alors sans étapes. » et [[ Ajouter une étape ]]. La méthode à 0 étape est gardée (B §4.8). |
| Aucune étape sélectionnée | Panneau : « Choisissez une étape dans la frise pour voir son contenu. » À l'ouverture, la première étape est sélectionnée. |
| Chargement | indicateur existant |
| Erreur d'enregistrement | bandeau existant « Enregistrement impossible » (`:531`) |
| Brouillon modifié ailleurs | fenêtre existante « Brouillon modifié ailleurs », avec ses quatre choix (`:622-669`) |
| Version déjà publiée | texte existant « Cette version est publiée : elle ne peut plus être modifiée. » (`:319-327`) |
| Succès | avis existant « Brouillon enregistré » |

**Clavier et focus**
- La frise est une liste ordonnée, `<ol aria-label="Étapes de la méthode">`.
- **Un seul arrêt de tabulation**, sur l'étape sélectionnée, comme les onglets (`ui.tsx:294-323`) :
  - flèche gauche et flèche droite (haut et bas en vertical), Début, Fin ;
  - Entrée ou Espace sélectionne ;
  - l'étape sélectionnée porte `aria-current="true"`.
- **Alt + flèche gauche ou droite** déplace l'étape qui a le focus [H-E12]. Le focus reste sur elle. Annonce : « Étape « Réalisation » déplacée en position 2 sur 4. »
- Ajout : Entrée dans « Nom de la nouvelle étape » ajoute l'étape et garde le focus dans le champ, pour en saisir une autre. Annonce : « Étape « ‹nom› » ajoutée en position ‹5› sur ‹5›. »
- Nom accessible d'une étape : « Étape 2 sur 4 : Étude, se termine par le point de validation « Validation de l’étude » ».

**Existe ou neuf**
- EXISTE :
  - l'en-tête de l'éditeur, l'enregistrement explicite, le conflit, la garde de sortie, la validation continue ;
  - les cartes de phases en `<ol>`, avec ajout, « Monter », « Descendre », « Retirer » et renommage (`ViewsPhasesEditor.tsx:263-397`) ;
  - le jalon de clôture (`:392`).
- NEUF : la frise horizontale, la sélection, le déplacement au clavier par Alt+flèche, le glisser, la clé neuve jamais réutilisée, la page « Catégories de documents ».
- ÉTENDU :
  - l'éditeur s'ouvre sur la frise ; les 9 onglets passent derrière « Plus d'options » (§3, §17) ;
  - le texte « Clé … format project-os/method v1 » (`:580`) n'est plus visible hors du mode expert ;
  - plus aucun extrait JSON, mode expert compris (§2.3).
- Pas d'enregistrement automatique (H-P10 du plan) : la garde de fermeture de la fenêtre (SM-07) suffit.
- **[O] Non dessinés ici** : les conditions d'entrée d'une étape (§7 ; cible §6, priorité basse) et l'action « Rétablir l'étape « ‹nom› » de la version ‹1.0› » (cible §4.7). Le plan doit les reporter avec leur raison, ou leur donner un lot (voir « notes »).

**Lots et essais.** SM-05 (frise et panneau), SM-07 (pastille, fermeture, « Publier… » absent sans droit), SM-13 (catégories), SM-22 (aucun JSON). Seuil : déplacer une étape parmi 30 en 100 ms au plus (plan §3.6). e2e à garder ou à adapter : `studio-garde-sortie`, `stu-jalons`, `stu-brouillon-conflit`, et les 14 fichiers qui cliquent un onglet de l'éditeur (annexe C), dont 8 hors des 15 e2e du Studio. Neuf : `sm05-frise.spec`. Noms visés : `list « Étapes de la méthode »`, `button « Étape 3 sur 4 : Réalisation… »`, `button « + Ajouter une étape »`.

---

### E06 — Panneau d'une étape (§17)

**Croquis**

```text
+------------------------------------------------------------------------------------------+
| Étape 3 sur 4 : Réalisation                                                              |
| Nom de l’étape ‹ Réalisation ›     Description (facultatif) ‹                          › |
| [ Déplacer avant ] [ Déplacer après ] [ Dupliquer ] [ Retirer… ]                         |
|                                                                                          |
| Documents / Livrables (1)                                                                |
|   Procès-verbal de recette — obligatoire · demandé pour « Recette prononcée »            |
|                                                              [ Modifier ] [ Retirer ]    |
|   [ + Ajouter un document ]                                                              |
|                                                                                          |
| Points de validation (1)                                                                 |
|   ◆ Recette prononcée — à la fin de l’étape · une personne décide                        |
|                                                              [ Modifier ] [ Retirer ]    |
|   [ + Ajouter un point de validation ]                                                   |
|                                                                                          |
| Réunions (0)                                                                             |
|   Aucune réunion prévue dans cette étape.                                                |
|   [ + Ajouter une réunion ]                                                              |
|                                                                                          |
| ▸ Plus d’options pour cette étape                                                        |
|     Responsable de l’étape · Durée indicative · Couleur · Règles qui concernent cette    |
|     étape · Actions proposées au démarrage · Sortes d’éléments attendues                 |
+------------------------------------------------------------------------------------------+
```

**Textes**
- Titre : « Étape ‹3› sur ‹4› : ‹nom› ». Champs : « Nom de l’étape », « Description (facultatif) ».
- Boutons : « Déplacer avant », « Déplacer après », « Dupliquer », « Retirer… ». Noms accessibles complets : « Déplacer l’étape « Réalisation » avant « Étude » ».
- Sections : « Documents / Livrables (‹n›) », « Points de validation (‹n›) », « Réunions (‹n›) ». La section « Actions proposées (‹n›) » n'apparaît que si la méthode propose des actions de départ dans cette étape (« si le modèle le nécessite », §17).
- Lignes :
  - « ‹nom› — obligatoire · demandé pour « ‹point› » » ;
  - « ‹nom› — obligatoire · vérifié au passage à l’étape suivante » (étape sans point nommé, §11.3 a) ;
  - « ‹nom› — facultatif » ;
  - « ◆ ‹nom› — à la fin de l’étape · une personne décide » ;
  - « ‹nom› — pendant l’étape · une personne décide » ;
  - « ‹réunion› — obligatoire » ou « — facultative ».
- Sections vides :
  - « Aucun document demandé dans cette étape. » ;
  - « Pas de point de validation nommé : une personne décide du passage à l’étape suivante. » ;
  - « Aucune réunion prévue dans cette étape. »
- Une ligne modifiée par une règle porte une mention : « peut devenir obligatoire selon une règle de la méthode » [lien vers E08].

**Formulaire « Ajouter un document »** (en place, dans la section)

```text
Nouveau document
Nom du document *       ‹ Procès-verbal de recette                     ›
(o) Facultatif   ( ) Obligatoire
Demandé pour            [ le point de validation « Recette prononcée » v ]
Il compte comme fourni quand l’élément rattaché arrive à un ⟦statut⟧ final
(par exemple « Validé »). La case « Terminé » d’un tableau n’y compte jamais.
▸ Plus d’options
    Catégorie                         [ Aucune v ]   (catégories de la méthode)
    Modèle de document                [ Aucun v ]
    [ ] Proposer de le créer au démarrage de chaque projet
    Sorte d’élément                   [ Document v ]   (sortes qui ont des ⟦statuts⟧)
                                   [ Annuler ] [[ Ajouter le document ]]
```

- « Facultatif » est choisi par défaut dans l'éditeur, pour que rien ne bloque sans le vouloir. Les documents de l'assistant, eux, sont obligatoires, car la question dit « indispensables » [H-E13].
- « Demandé pour » propose chaque point de validation de l'étape, puis « la décision de fin de l’étape (passage à l’étape suivante) ». Sur le panneau « Fin du projet », il propose « la fin du projet ».
- **Aucun réglage « compte comme fourni quand »** (la version précédente du cahier en proposait un ; il est retiré). Le sens de « fourni » est celui de la cible (§4.4), précisé au §11.3 (b) et à faire relire par le propriétaire. Le cahier n'ajoute aucune donnée au format.
- « Sorte d'élément » ne propose que les sortes qui ont des ⟦statuts⟧ (un flux d'états). Un document d'une sorte sans ⟦statut⟧ ne pourrait être fourni que par la case « Terminé » du tableau, qui n'alimente aucun calcul du projet [D] D-66 (2) : il est refusé (E09, bloquant).
- « Catégorie » propose les catégories de la page « Catégories de documents » (E05) [P, SM-13].
- « Modèle de document » propose les modèles de « Modèles de documents » déjà rattachés à cette méthode et à la sorte choisie. Aujourd'hui le lien va **du modèle vers la méthode** (`document_templates.method_key` + `type_key`, `documents/migrations.ts:11-24`), et plusieurs opérations exigent une version publiée de la méthode (`documents/service.ts:795-799`) [V lu].
  - Pour une méthode jamais publiée, la liste est vide, avec la raison : « Aucun modèle : un modèle se relie à une méthode dans « Modèles de documents ». »
  - [O] Le sens du lien qui fait foi (méthode → modèle, ou modèle → méthode) est à fixer par la cible ; son lot est à créer avec le module Documents (voir « notes »).

**Formulaire « Ajouter un point de validation »**

```text
Nouveau point de validation
Nom *          ‹ Recette prononcée                                   ›
Quand ?        (o) À la fin de l’étape : on passe ensuite à l’étape suivante
               ( ) Pendant l’étape : une décision à prendre avant la fin
▸ Plus d’options
    Importance                 (o) Bloquant  ( ) Obligatoire  ( ) Pour information
                               « Pour information » : indisponible pour la fin de l’étape.
    Qui décide                 [ Aucun rôle v ]
    [ ] Exception justifiée permise (motif obligatoire, tracé)
    Ce qui doit être prêt avant (prérequis)   [ + Tous les éléments… ] [ + Au moins N éléments… ] [ + Fiche du projet… ]
    Description                ‹                                       ›
                               [ Annuler ] [[ Ajouter le point de validation ]]
```

- « À la fin de l’étape » est désactivé si l'étape a déjà un point de fin, avec la raison : « L’étape a déjà un point de validation à la fin : « ‹nom› ». »
- **Importance** est « Bloquant » par défaut : c'est le comportement d'aujourd'hui.
- **« Pour information » est désactivé quand « À la fin de l’étape » est choisi**, avec la raison écrite et reliée au choix (`aria-describedby`) : « Une décision de fin d’étape fait passer à l’étape suivante : elle ne peut pas être « pour information ». » La cible l'interdit (§4.4, « exit et closure : … « info » interdit »), et SM-08 en fait une erreur. Même règle sur le panneau « Fin du projet ».
- **[O] Les phrases des trois niveaux attendent la réponse « Validations » (Q-ARC-2).** Phrases provisoires, tirées de la proposition de la cible §6 :
  - « Bloquant : on ne sort pas de l’étape sans une décision favorable. » ;
  - « Obligatoire : une décision doit être prise, même défavorable. » ;
  - « Pour information : n’empêche jamais d’avancer. »
- Les prérequis réutilisent tels quels les boutons et l'éditeur actuels (`MilestoneEditor.tsx:245-331`, boutons `:318-329`).

**Formulaire « Ajouter une réunion »**

```text
Nouvelle réunion
Nom *              ‹ Réunion de bilan                                  ›
Objectif (facultatif) ‹ Tirer les enseignements du projet              ›
(o) Facultative   ( ) Obligatoire
Rattachée à        [ l’étape « Bilan » v ]   (ou un de ses points de validation)
▸ Plus d’options
    Sorte de réunion            [ Réunion v ]   (sortes de réunion de la méthode)
    Participants attendus (rôles) [ ] Pilote  [ ] Commanditaire
    [ ] Proposer de la planifier au démarrage de chaque projet
                                    [ Annuler ] [[ Ajouter la réunion ]]
```

**Plus d'options pour cette étape**
- « Responsable de l’étape » : l'actuel « Rôle pilote de la phase » (`ViewsPhasesEditor.tsx:325-350`).
- « Durée indicative (jours, facultatif) », avec l'aide « Sert à proposer une date pour la fin de l’étape ; jamais imposée. » Le texte actuel dit « jalon de sortie » (`:316`). [O] Les jours sont aujourd'hui calendaires (`method.ts:403`) ; la question « Durées » (Q-PLAN-2) est en attente.
- « Couleur de l’étape » : NEUF, format v2 ; toujours accompagnée du nom, jamais seule. Lot SM-10 [P, absent du plan aujourd'hui].
- « Règles qui concernent cette étape » : liste de phrases et lien vers E08.
- « Actions proposées au démarrage » : les éléments de départ rattachés à l'étape (`starter-items.ts:195`, `:205`) [V].
- « Sortes d’éléments attendues » : l'actuel « Éléments attendus dans la phase » (`MilestoneEditor.tsx:26-51`), gardé.

**États**
- Champ requis vide : le bouton d'ajout est désactivé, et la raison s'affiche sous le champ : « Donnez un nom au document. »
- Nom en double dans l'étape : « Cette étape a déjà un document « ‹nom› ». »
- Succès : le formulaire se referme, la ligne apparaît, et l'annonce dit « Document « ‹nom› » ajouté à l’étape « ‹étape› ». » Le focus va sur le bouton « + Ajouter un document ».
- Avant SM-13 (vague 1), la section « Documents / Livrables » montre les sortes d'éléments cochées (`deliverableTypes`), seule donnée disponible. « Réunions » montre alors en lecture les éléments de départ de sorte réunion rattachés à l'étape, avec le lien « Modifier dans les réglages détaillés » (plan SM-05).

**Clavier et focus.** Chaque section est un titre de niveau 3, atteignable par les commandes de titres d'un lecteur d'écran. Un formulaire ouvert met le focus dans son premier champ. Échap referme le formulaire (garde de sortie s'il est rempli) et rend le focus au bouton qui l'a ouvert.

**Existe ou neuf.** EXISTE : les champs de phase, de rôle et de durée, l'éditeur des jalons et des prérequis, les sortes d'éléments attendues. NEUF : le panneau par sélection, les documents nommés, les points pendant l'étape, les réunions rattachées, la couleur, la catégorie et le modèle d'un document.

**Lots et essais.** SM-05 (panneau, avec les données d'aujourd'hui), SM-10 (points, couleur, « Pour information » interdit en fin d'étape), SM-13 (documents, catégories, modèle avec le module Documents), SM-15 (réunions), SM-11 (criticité). e2e : `stu-jalons`, `stu-depart` restent verts (chemins adaptés). Neufs : `sm10-points.spec`, `sm13-livrables.spec`, `sm15-reunions.spec`.

---

### E07 — Retirer ou dupliquer une étape (§16, « suppression contrôlée »)

**Croquis**

```text
+--------------------------------------------------------------------------+
| Retirer l’étape « Réalisation » ?                                    [x] |
|                                                                          |
| Ce qui est rattaché à cette étape sera retiré du brouillon avec elle :   |
|  - 1 document : Procès-verbal de recette                                 |
|  - 1 point de validation : Recette prononcée                             |
|  - aucune réunion                                                        |
| (!) 1 règle de la méthode cite un élément de cette étape :               |
|     « Si la criticité du projet est au moins « Élevée », alors           |
|       « Procès-verbal de recette » devient obligatoire. »                |
|     Elle ne pourra plus s’appliquer : la vérification vous demandera     |
|     de la corriger.                                                      |
|                                                                          |
| Les projets qui utilisent une version publiée ne changent pas.           |
|                                    [ Annuler ] [[ Retirer l’étape ]]     |
+--------------------------------------------------------------------------+
```

**Textes**
- Titre : « Retirer l’étape « ‹nom› » ? »
- Phrases :
  - « Ce qui est rattaché à cette étape sera retiré du brouillon avec elle : » suivi de la liste ;
  - « ‹n› règle de la méthode cite un élément de cette étape : » ;
  - « Les projets qui utilisent une version publiée ne changent pas. »
- Boutons : « Annuler », qui a le focus par défaut, et « Retirer l’étape » (danger).
- Après le retrait : « Étape « ‹nom› » retirée. » et [ Annuler le retrait ]. Ce bouton reste offert jusqu'à la modification suivante [H-E16].
- Étape sans rien de rattaché : la fenêtre ne montre que « Les projets qui utilisent une version publiée ne changent pas. »
- **Dupliquer** : pas de fenêtre. Une étape « ‹nom› (copie) » est insérée juste après, avec des copies de ses documents, points et réunions ; les identifiants sont neufs. Elle est sélectionnée, et le focus va dans son nom. Annonce : « Étape « Réalisation (copie) » ajoutée en position 4 sur 5. »

**Clavier et focus.** À l'ouverture, le focus va sur « Annuler » (`data-autofocus`), pour qu'aucune frappe ne retire l'étape par erreur. Après le retrait, le focus va sur l'étape précédente de la frise, ou sur la suivante s'il s'agissait de la première.

**Existe ou neuf.** EXISTE : « Retirer » une phase, **sans confirmation** (`ViewsPhasesEditor.tsx:373-375`) [V]. La validation signale ensuite les références cassées. NEUF : la confirmation qui liste ce qui est rattaché, « Annuler le retrait », « Dupliquer ».

**Construction par étapes.** SM-05 construit « Dupliquer », « Retirer… » et « Annuler le retrait » sur les seules données v1 : nom, description, sortes attendues, jalon et prérequis, éléments de départ. Les documents, les points pendant l'étape, les réunions et les règles n'existent qu'après SM-13, SM-10, SM-15 et SM-17. **Chacun de ces lots étend « Dupliquer » et la liste des impacts d'un retrait à ses objets** [P, à reporter dans le plan].

**Lots et essais.** SM-05, puis SM-10, SM-13, SM-15 et SM-17 pour les extensions. Neufs : `sm05-etapes-edition.test.ts` (impacts d'un retrait, clé neuve), `sm05-frise.spec`.

---

### E08 — Règles de la méthode : éditeur en phrase SI … ALORS … et modèles de règles (§18, §19)

**Croquis : la liste**

```text
+------------------------------------------------------------------------------------------+
| Règles de la méthode                                                                     |
| Une règle de la méthode change ce qui est demandé à un projet selon ses réponses.        |
| Elle ne fait jamais avancer le projet et ne décide rien à la place d’une personne.       |
|                                                                                          |
| Données personnelles                                                                     |
|    Si « Le projet contient des données personnelles » est « Oui »,                       |
|    alors « Analyse des données personnelles » devient obligatoire.  [ Modifier ] [ Retirer ] |
| Criticité élevée                                                                         |
|    Si la criticité du projet est au moins « Élevée »,                                    |
|    alors « Réunion de bilan » devient obligatoire.                  [ Modifier ] [ Retirer ] |
| Lancement si fournisseur                                                                 |
|    Si « Fournisseur externe » est « Oui »,                                               |
|    alors « Réunion de lancement » devient obligatoire.              [ Modifier ] [ Retirer ] |
|                                                                                          |
| [[ + Nouvelle règle ]] [ Partir d’un modèle de règle… ] [ Ce qui dépend d’une condition ] |
+------------------------------------------------------------------------------------------+
```

Les règles ne sont pas numérotées : on les désigne par leur nom, partout (§2.3).

**Croquis : l'éditeur** (fenêtre « Nouvelle règle de la méthode »)

```text
+------------------------------------------------------------------------------------------+
| Nouvelle règle de la méthode                                                         [x] |
|                                                                                          |
| SI                                                                                       |
|   [ Le projet contient des données personnelles v ] [ est v ]       [ Oui v ]  [ Retirer ] |
|   [ + Et aussi… ]                                                                        |
| OU BIEN                                                                                  |
|   [ Criticité du projet v ]                         [ est au moins v ] [ Critique v ] [ Retirer ] |
|   [ + Et aussi… ]                                                                        |
| [ + Ou bien… ]                                                                           |
|                                                                                          |
| ALORS                                                                                    |
|   [ Analyse des données personnelles v ]            [ devient obligatoire v ]  [ Retirer ] |
|   [ + Autre effet ]                                                                      |
|                                                                                          |
| Nom de la règle (facultatif) ‹ Données personnelles                                    › |
|                                                                                          |
| En clair : Si « Le projet contient des données personnelles » est « Oui », ou bien si la |
| criticité du projet est « Critique », alors « Analyse des données personnelles »         |
| devient obligatoire.                                                                     |
|                                                                                          |
| [ + Ajouter une question du projet… ]                                                    |
|                                              [ Annuler ] [[ Enregistrer la règle ]]      |
+------------------------------------------------------------------------------------------+
```

**Textes et listes**
- Titres : « Règles de la méthode », « Nouvelle règle de la méthode », « Modifier la règle de la méthode « ‹nom› » ».
- Mots de structure : « SI », « OU BIEN », « ALORS », « + Et aussi… », « + Ou bien… », « + Autre effet ».
- Première liste (« sur quoi porte la condition ») :
  - les questions du projet ;
  - « Criticité du projet » ;
  - « Le point de validation « ‹nom› » » (§19, « selon statut d'un jalon »).
- Deuxième liste (« comment comparer »), selon la sorte de réponse (cible §5.3) :

| Sorte de réponse | Comparaisons proposées |
|---|---|
| Liste | « est », « n’est pas », « est l’un de » ; « est au moins », pour une liste ordonnée comme la criticité |
| Oui ou non | « est » « Oui » ou « Non » |
| Nombre, date | « est supérieur à », « est au moins », « est inférieur à », « est au plus » |
| Toute question | « est renseigné », « n’est pas renseigné » |
| Point de validation | « est accordé », « est refusé », « n’est pas encore décidé », « est passé par exception » |

- Liste des effets (liste fermée, cible §5.4) : « devient obligatoire », « devient facultatif », « est ajouté », « n’apparaît pas pour ce projet ».
- Cibles : les documents, les réunions, les points de validation « pendant l’étape » et les questions du projet. Les points de fin d'étape sont exclus : on ne vise jamais la sortie d'une étape (cible §5.4).
- **Règle qui lit un point de validation** [P] : ses effets ne peuvent viser qu'un document, une réunion ou une question, **jamais un point de validation**. La liste ne les propose pas, avec la raison : « Une règle qui dépend d’un point de validation ne peut pas en ajouter ou en retirer un autre. » Sans cette limite, deux règles pourraient s'ajouter et se retirer mutuellement des points. La garantie « aucune cascade » de la cible (§5.5) n'est pas tenue par le modèle actuel, d'après la relecture. La règle définitive revient à la cible (voir « notes »).
- Phrase « En clair : … » toujours visible, mise à jour à chaque choix (zone d'état).
- « + Ajouter une question du projet… » ouvre une petite fenêtre : « Question * ‹ › », « Sorte de réponse : (o) Oui ou non ( ) Liste de choix ( ) Nombre ( ) Date », « [ ] Obligatoire à la création du projet », [[ Ajouter la question ]].

**Fenêtre « Partir d’un modèle de règle »**

```text
Modèles de règles
Un modèle est une phrase à compléter : rien n’est imposé, la règle copiée se modifie librement.
( ) Selon la criticité du projet
    Si la criticité du projet est au moins [ … ], alors [ … ] devient obligatoire.
( ) Selon le type de projet
( ) Selon le budget
    Si « Budget » est supérieur à [ … ], alors [ … ] devient obligatoire.
( ) Selon la présence d’un fournisseur
( ) Selon les données personnelles
( ) Selon l’état d’un point de validation
    Si le point de validation [ … ] est refusé, alors le document [ … ] est ajouté.
Cette règle a besoin de la question « Budget ». Elle n’existe pas encore.  [ Créer la question ]
                                              [ Annuler ] [[ Utiliser ce modèle ]]
```

- Les modèles sont génériques. **Aucun n'est tiré de la méthode DSI** : il faut d'abord sa source (A7, `docs/ANALYSE.md:124`), puis la validation de ses modèles (cible §18.4).
- Les seuils restent vides (« [ … ] ») : aucun seuil imposé (D-18).

**Plus d'options.** Aucune dans l'éditeur de règle : tout ce qu'une règle sait faire se voit. La page « Ce qui dépend d’une condition » liste, pour chaque question et chaque point, les documents, réunions et points qui en dépendent (cible §3.1, « index inverse »).

**États**

| État | Affichage |
|---|---|
| Liste vide | « Aucune règle de la méthode pour l’instant : tous les projets de cette méthode ont les mêmes documents, réunions et validations. » |
| Phrase incomplète | « Enregistrer la règle » est désactivé ; raison : « Choisissez ce que la règle change. » ou « Choisissez la réponse de la condition 1. » |
| Contradiction possible (à vérifier) | « (!) Avec la règle de la méthode « ‹nom› », ce document peut être à la fois obligatoire et facultatif : c’est obligatoire qui l’emporte. » (cible §5.6) |
| Contradiction certaine (bloquant) | « (x) Cette règle dit le contraire de la règle de la méthode « ‹nom› » dans exactement le même cas : retirez l’une des deux. » |
| Règle cassée (bloquant, vue dans E09) | « (x) La règle de la méthode « ‹nom› » cite la question « ‹question› », qui a été retirée : elle ne peut plus s’appliquer. » |
| Succès | La règle apparaît dans la liste ; annonce « Règle de la méthode « ‹nom› » enregistrée. » |

**Clavier et focus**
- Chaque liste a un nom complet : « Question de la condition 1 », « Comparaison de la condition 1 », « Réponse de la condition 1 », « Élément concerné par l’effet 1 », « Effet 1 ». Les conditions actuelles nomment déjà ainsi leurs listes (`ConditionsEditor.tsx:193`, « Champ de la condition ‹n› » ; `:211`, `:228`).
- « + Et aussi… » ajoute une ligne au bloc et met le focus dans sa première liste.
- « OU BIEN » est un séparateur annoncé, entre deux groupes (`role="group"`, nom « Bloc 1 », « Bloc 2 »).
- ET et OU ne se mélangent jamais sur une même ligne (cible §5.3). Au-delà de deux niveaux, la condition s'affiche en phrase, en lecture seule, comme aujourd'hui (`ConditionsEditor.tsx:150-161`).

**Existe ou neuf**
- EXISTE, pour les passages et les prérequis :
  - le constructeur de conditions, avec un seul choix ET ou OU pour toute la liste (`ConditionsEditor.tsx:171-180`) ;
  - « Ajouter une condition » (`:275`) et la phrase « Résumé : … » (`:277`) ;
  - le principe de la copie sans lien des modèles d'étapes (`workflow-models.ts:1-8`).
- NEUF : les règles au niveau de la méthode, les effets, les blocs (ET dans un bloc, OU entre blocs), les modèles de règles, « Ce qui dépend d’une condition ».

**Vocabulaire.** Le titre est « Règles de la méthode », jamais « Règles » seul. La consigne existe déjà pour le Kanban (`kanban-rules-messages.ts:3`) [V]. Le Journal du projet dit déjà « par la règle « ‹nom› » » pour une Règle automatique (`history-text.ts:111`) : une règle de la méthode doit donc toujours être qualifiée, dans le Studio comme dans les écrans du projet.

**Lots et essais.** SM-17 (dépend de SM-10, SM-11 et SM-15). Neufs : `sm17-regles.spec`, `sm17-regles.test.ts` (aucune cascade possible ; effets d'une règle qui lit un point).

---

### E09 — Vérifier la méthode : « 3 problèmes détectés », cliquables (§22)

**Croquis : le bandeau, sous l'en-tête de l'éditeur (E05) et dans la fenêtre de publication (E11)**

```text
| 3 problèmes détectés : (x) 1 bloquant · (!) 2 à vérifier          [ Voir les problèmes ] |
```

**Croquis : le panneau**

```text
+------------------------------------------------------------------------------------------+
| Vérifier la méthode                                                                  [x] |
| 3 problèmes détectés                                                                     |
|                                                                                          |
| (x) 1 bloquant — à corriger avant de publier                                             |
|     (x) La règle de la méthode « Criticité élevée » cite la question « Criticité du      |
|         projet », qui a été retirée : elle ne peut plus s’appliquer. [ Aller à la règle ] |
|                                                                                          |
| (!) 2 à vérifier — la publication reste possible                                         |
|     (!) L’étape « Bilan » est vide : aucun document, aucun point de validation, aucune   |
|         réunion.                                                    [ Aller à l’étape ]  |
|     (!) La question « Fournisseur externe » n’est pas obligatoire : un projet qui n’y    |
|         répond pas n’aura aucune des obligations qui en dépendent. [ Aller à la question ] |
|                                                                                          |
| ▸ (i) 1 information                                                                      |
+------------------------------------------------------------------------------------------+
```

**Textes**
- Synthèse : « ‹N› problèmes détectés », puis « (x) ‹X› bloquants — à corriger avant de publier » et « (!) ‹Y› à vérifier — la publication reste possible », accordés par `plural`.
- Les informations sont repliées : « (i) ‹Z› informations » [H-E17].
- Sans problème : « Aucun problème détecté. Vous pouvez essayer votre méthode, puis la publier. »
- Chaque problème : la pastille, **le mot** (« bloquant », « à vérifier »), la phrase, puis un bouton « Aller à … » (« à l’étape », « au document », « à la règle », « à la question », « au point de validation »).

**Messages du §22** (textes proposés [P] ; ‹…› est rempli par le logiciel)

| §22 | Niveau | Message | Aller à |
|---|---|---|---|
| Aucun parcours possible | bloquant | « Aucun projet ne pourrait jamais terminer l’étape « ‹nom› » : le point « ‹point› » demande ‹raison›, ce qui est impossible. » | le point |
| Référence inexistante | bloquant | « « ‹élément› » cite « ‹nom› », qui n’existe plus dans la méthode. » | l'élément |
| Règle cassée | bloquant | « La règle de la méthode « ‹nom› » cite ‹la question / le document› « ‹nom› », qui a été retiré(e) : elle ne peut plus s’appliquer. » | la règle |
| Livrable obligatoire sans étape [P, sens précisé] | bloquant | « Le document « ‹nom› » est obligatoire, mais l’étape à laquelle il est rattaché n’existe pas : rattachez-le à une étape ou à la fin du projet. » | le document |
| Cycle impossible | bloquant ou à vérifier (cible §12) | « Les éléments « ‹sorte› » peuvent tourner sans fin entre « ‹état› » et « ‹état› » sans jamais se terminer. » | les ⟦statuts⟧ des éléments (mode expert) |
| Validation inaccessible | bloquant | « Le point de validation « ‹nom› » ne peut jamais être décidé : ‹raison›. » | le point |
| (même famille) Document d'une sorte sans ⟦statut⟧ [P] | bloquant | « Le document « ‹nom› » est d’une sorte qui n’a pas de ⟦statuts⟧ : il ne pourrait jamais être fourni. Choisissez une autre sorte. » | le document |
| Identifiant incohérent | bloquant | « Deux éléments de la méthode se confondent (« ‹nom› ») : le fichier de cette méthode est abîmé. Copiez la méthode ou importez une version saine. » | — |
| Corruption de modèle | bloquant | « La méthode est abîmée et ne peut pas être lue entièrement. Rien n’a été modifié. » | — |
| Étape vide | à vérifier | « L’étape « ‹nom› » est vide : aucun document, aucun point de validation, aucune réunion. » | l'étape |
| Aucune validation | à vérifier | « Aucune étape n’a de point de validation nommé : les projets passeront d’une étape à l’autre par une décision, sans rien vérifier. » | la frise |
| Règle jamais exécutée | à vérifier | « La règle de la méthode « ‹nom› » ne s’appliquera jamais : ‹raison›. » | la règle |
| Livrable inutilisé | à vérifier | « Le document « ‹nom› » est facultatif et aucune règle de la méthode ne le rend obligatoire ni ne l’ajoute. » | le document |
| Document non associé [P, sens précisé] | à vérifier | « La sorte de document « ‹sorte› » n’est demandée par aucun document attendu : aucune étape ne la vérifie. » | la sorte (mode expert) |
| Phase extrêmement complexe | à vérifier | « L’étape « ‹nom› » demande ‹n› documents et ‹m› points de validation : pensez à la découper. » (seuil à calibrer, plan SM-19) | l'étape |
| Question non obligatoire utilisée par une règle | à vérifier | « La question « ‹nom› » n’est pas obligatoire : un projet qui n’y répond pas n’aura aucune des obligations qui en dépendent. » [H-E10] | la question |

- **« Livrable obligatoire sans étape »** [P]. Rattacher un document à la fin du projet (`phase: null` dans la cible) est valide : il est vérifié à la fin du projet, qui existe toujours (`closure` facultatif, « Absent : clôture par simple décision humaine », `method.ts:508-509`) [V]. Le contrôle vise donc un document obligatoire dont l'étape **n'existe pas** : fichier importé, ou définition écrite hors du Studio, puisque E07 retire les documents avec leur étape. C'est un cas particulier de « référence inexistante », dit avec un message propre au document. La cible et SM-19 doivent reprendre cette définition, avec un essai par cas (voir « notes »).
- **« Document non associé »** [P]. Un document obligatoire est toujours vérifié à la fin de son étape ou à la fin du projet. Un document facultatif relève de « livrable inutilisé ». Le cahier lit donc « document non associé » comme une sorte de document qu'aucun document attendu ne cite. Les brouillons de l'assistant n'en ont pas : il ne crée la sorte « Document » que si la page 5 en contient.
- Les 13 alertes actuelles de la simulation restent toutes, avec leurs titres existants : « État inaccessible », « Impasse », « Condition impossible », etc. (`SimulationPanel.tsx:14-28`).

**Actions**
- « Voir les problèmes » ouvre le panneau.
- « Aller à … » ferme le panneau, sélectionne l'étape dans la frise, ouvre la section ou la fenêtre concernée et met le focus sur l'élément. Le mécanisme est celui d'aujourd'hui (`navigate`, `DraftEditor.tsx:330-336` ; `targetOf`, `paths.ts:28-50`), étendu aux étapes et aux règles.

**États.** Pendant la vérification : « Vérification en cours… » (aujourd'hui « Validation en cours… », `DraftEditor.tsx:540`). La vérification est continue : pas de bouton à cliquer. Une erreur de vérification devient un problème bloquant, avec sa phrase.

**Clavier et focus.** La pastille de l'en-tête est un bouton ; nom accessible : « Problèmes de la méthode : 1 bloquant, 2 à vérifier ». Le panneau est une fenêtre ; le focus initial va sur le premier « Aller à … ». Après « Aller à », le focus est sur l'élément, et l'annonce dit « Étape « Bilan ». »

**Existe ou neuf**
- EXISTE :
  - les erreurs bloquantes cliquables dans l'éditeur (`IssuesList`, `DraftEditor.tsx:108-121`) et les alertes avec « Voir » (`SimulationPanel.tsx:30-46`) ;
  - la phrase « ‹N› erreur(s) de validation bloquent la publication » (`DraftEditor.tsx:557`) ;
  - la phrase « Validation : aucune erreur bloquante. Simulation : … » (`:543`).
- NEUF :
  - la synthèse unique « N problèmes · X bloquants · Y à vérifier » ;
  - les messages du tableau ci-dessus qui n'existent pas encore ;
  - les problèmes cliquables **dans la fenêtre de publication**, qui ne l'est pas aujourd'hui (`:186-193`).
- RETIRÉ DE LA VUE SIMPLE :
  - le chemin technique affiché après chaque erreur (`:116`) ;
  - les messages zod en anglais (B §7).

**Lots et essais.** SM-07 (synthèse, traduction), SM-01 (barrière métier), SM-19 (contrôles neufs, dont les deux définitions précisées ci-dessus). e2e : `studio-2.spec` reste vert. Neufs : `sm07-problemes.spec`, `sm19-corriger.spec` (§39, étape 8 ; Test E). Noms visés : `button « Problèmes de la méthode : 1 bloquant, 2 à vérifier »`, `button « Aller à la règle »`.

---

### E10 — Essayer ma méthode : deux scénarios comparés (§21)

**Croquis**

```text
+------------------------------------------------------------------------------------------+
| Essayer ma méthode                                                                   [x] |
| Ceci est un projet d’essai : il n’existe qu’à l’écran. Rien n’est enregistré et aucun    |
| projet n’est créé.                                                                       |
| [ Le projet ] [ Les cartes ]                                       [x] Comparer deux scénarios |
|                                                                                          |
|                     Scénario A                    | Scénario B                           |
| Criticité du projet [ Standard v ]                | [ Critique v ]                       |
| Données personnelles[ Oui v ]                     | [ Oui v ]                            |
| Fournisseur externe [ Non v ]                     | [ Oui v ]                            |
| --------------------------------------------------+------------------------------------- |
| Demande → Étude ◆ → Réalisation ◆ → Bilan         | identique                            |
|                                                                                          |
| Étape « Demande »                                                                        |
|   Documents obligatoires : Fiche de demande       | Fiche de demande                     |
|   Réunions : Réunion de lancement (facultative)   | Réunion de lancement (obligatoire)   |
|                                                   |   parce que « Fournisseur externe »  |
|                                                   |   est « Oui » (règle de la méthode   |
|                                                   |   « Lancement si fournisseur »)      |
| Étape « Étude » ◆ Validation de l’étude                                                  |
|   Documents obligatoires : Dossier d’étude ;      | identique                            |
|   Analyse des données personnelles (règle de la   |                                      |
|   méthode « Données personnelles »)               |                                      |
| ...                                                                                      |
| Étape « Bilan » : Réunion de bilan (facultative)  | Réunion de bilan (obligatoire, règle |
|                                                   |   de la méthode « Criticité élevée ») |
|                                                                                          |
| Différences entre A et B (2)                                                             |
|   B : « Réunion de lancement » devient obligatoire (règle de la méthode                  |
|       « Lancement si fournisseur »).                                                     |
|   B : « Réunion de bilan » devient obligatoire (règle de la méthode « Criticité élevée »). |
|                                                                                          |
| Blocages possibles (scénario A)                                                          |
|   « Validation de l’étude » : on ne pourra pas valider tant que « Dossier d’étude » et   |
|   « Analyse des données personnelles » ne sont pas fournis.                              |
|                                                                                          |
| [ Dérouler le scénario A ]                                     [ Recommencer ]           |
|                                                                                          |
| ▸ Ce que cet essai ne montre pas                                                         |
|                [ Fermer ] [ Continuer à modifier ] [[ Publier… ]] [ Archiver ce brouillon ] |
+------------------------------------------------------------------------------------------+
```

**Textes**
- Titre « Essayer ma méthode » et introduction : existants (`trial-view.ts:11`).
- Onglets : « Le projet » (NEUF) et « Les cartes » (l'essai actuel, gardé).
- Case : « Comparer deux scénarios ».
- Colonnes : « Scénario A », « Scénario B ». Les réponses sont les questions du projet.
- Sections :
  - « Étape « ‹nom› » », puis « Documents obligatoires », « Documents facultatifs », « Réunions », « Points de validation » ;
  - « Différences entre A et B (‹n›) » ;
  - « Blocages possibles (scénario ‹A›) ».
- Explication d'une obligation : « parce que « ‹question› » est « ‹réponse› » (règle de la méthode « ‹nom› ») ». Jamais « règle » seul, jamais un numéro.
- « Dérouler le scénario A » ouvre un pas-à-pas :

  ```text
  Étape en cours : Étude
  [ ] « Dossier d’étude » est fourni
  [x] « Analyse des données personnelles » est fournie
  [ Décider « Validation de l’étude » : validé ]
  Résultat : refusé — il manque « Dossier d’étude ».
  ```

  La raison vient du moteur lui-même, jamais d'une seconde règle de texte.
- Liste « Ce que cet essai ne montre pas » : existante (`trial-view.ts:22-31`). Quand SM-18 sera fait, la ligne « Les phases et les jalons. » (`:23`) en sort.
- Pied de fenêtre : existant (`TrialPanel.tsx:353-368`). « Abandonner ce brouillon » devient « Archiver ce brouillon » selon la décision « Archiver ». « Publier… » et « Archiver ce brouillon » sont absents sans le droit (REV-ST-3 (b)).

**Actions**
- Changer une réponse : le résultat est recalculé en 300 millisecondes au plus (plan §3.6).
- Cocher « Comparer deux scénarios » : la colonne B apparaît, avec une copie des réponses de A.
- « Dérouler » : pas-à-pas en mémoire.
- « Recommencer » : remet les réponses vides.
- « Publier… » ouvre E11, comme aujourd'hui.

**Plus d'options.** Aucune : l'essai est déjà une fonction d'appoint. L'onglet « Les cartes » garde l'essai actuel, et le mode expert garde le bac d'essai et la simulation (H-A16 de la cible ; §49).

**États**

| État | Affichage |
|---|---|
| Méthode sans question | La colonne des réponses dit « Cette méthode ne pose aucune question au projet : tous ses projets ont les mêmes documents et réunions. » La case « Comparer » est désactivée avec cette raison. |
| Méthode sans étape | « Cette méthode n’a pas d’étapes : l’onglet « Les cartes » montre comment avancent les éléments. » |
| Réponse vide | Les obligations qui dépendent de la question sont marquées « dépend de « ‹question› », pas encore répondue ». |
| Règle impossible à évaluer | « (!) La règle de la méthode « ‹nom› » n’a pas pu être appliquée : l’obligation est gardée. » (cible §5.5 : jamais libérée) |
| Méthode avec problème bloquant | L'essai reste possible, avec un bandeau : « Cette méthode a 1 problème bloquant : l’essai peut être faux à cet endroit. [ Voir les problèmes ] » |

Les scénarios **ne sont pas enregistrés** dans la méthode : ils vivent tant que la fenêtre est ouverte [H-E18].

**Clavier et focus**
- Chaque réponse a un nom complet : « Criticité du projet, scénario A ».
- La comparaison est un tableau à en-têtes de lignes et de colonnes, lisible par un lecteur d'écran.
- Après un changement, la zone d'état annonce « Scénario B : 2 différences avec le scénario A. »
- Les différences sont marquées par le mot (« obligatoire », « ajouté »), jamais par la couleur seule.

**Existe ou neuf.** EXISTE : l'essai des cartes avec les vraies règles (`TrialPanel.tsx`, `core/studio/trial.ts:1-13`) et sa parité avec le moteur (`e-methode-essai-parite.test.ts`). NEUF : l'onglet « Le projet », les réponses, les étapes, points, documents, réunions et obligations, les blocages, la comparaison, le pas-à-pas. Aujourd'hui l'essai exclut les phases, les jalons et les modules (`trial.ts:11-13`).

**Lots et essais.** SM-18 (dépend de SM-17). e2e à garder : `e-methode-essai.spec`. Neufs : `sm18-essayer.spec` (§39, étape 7 ; Test D), `sm18-essai-parite.test.ts`.

---

### E11 — Publier (§23 ; publication d'une nouvelle version)

**Croquis** (avec H-E19)

```text
+------------------------------------------------------------------------------------------+
| Publier « Méthode Atelier » version 1.1                                              [x] |
| La publication est irréversible. Une fois publiée, cette version ne peut plus être       |
| modifiée ni supprimée (on peut seulement l’archiver pour qu’elle ne soit plus proposée) ; |
| pour la faire évoluer, vous créerez une nouvelle version. Vos projets actuels ne changent |
| pas.                                                                                      |
|                                                                                          |
| Vous n’avez pas encore essayé cette méthode telle qu’elle est maintenant. [ Essayer d’abord ] |
|                                                                                          |
| Vérification : aucun problème bloquant · (!) 1 à vérifier         [ Voir les problèmes ] |
| En publiant, vous confirmez avoir lu le point à vérifier.                                |
|                                                                                          |
| Ce qui change par rapport à la version 1.0                                               |
|   + 2 nouveaux livrables · − 1 réunion supprimée · ~ 3 règles modifiées                  |
|   · ~ 1 validation modifiée                                         [ Voir le détail ]   |
|                                                                                          |
| Modèles de documents : aucun modèle publié pour cette méthode.                           |
|                                                                                          |
| Note de version (facultatif)                                                             |
| ‹ Ajout des documents de risques ; réunion de bilan remplacée.                         › |
| Affichée avec la version, et avant la migration d’un projet.                             |
|                                 [ Annuler ] [[ Publier définitivement la version 1.1 ]]  |
+------------------------------------------------------------------------------------------+
```

**Textes**
- Titre : « Publier « ‹nom› » version ‹1.1› » (existant, `DraftEditor.tsx:159`).
- Texte d'irréversibilité : existant (`mots-methodes.ts:10-16`). Un seul changement : « la mettre de côté » devient « l’archiver ». Le mot « irréversible » reste en gras : 14 essais le cherchent (`:9`).
- Rappel d'essai et « Essayer d’abord » : existants (`:18-19`).
- Vérification :
  - sans problème : « Vérification : aucun problème bloquant. » ;
  - avec un bloquant : « Publication impossible : ‹1› problème bloquant à corriger. », suivi de la liste **cliquable** (E09).
- **Points à vérifier** [H-E19] :
  - aujourd'hui, une case est exigée dès qu'il y a une alerte : « J’ai pris connaissance de ces alertes et je confirme la publication » (`DraftEditor.tsx:197-205` ; condition du bouton `:165`) [V lu] ;
  - le cahier propose de la remplacer par la phrase « En publiant, vous confirmez avoir lu ‹le point› à vérifier. », placée juste au-dessus du bouton final, dont le libellé ne change pas. Le clic sur le bouton vaut confirmation ;
  - c'est **un changement de comportement existant** (une case en moins), réversible et sans perte : la confirmation reste, portée par le bouton. À confirmer au moment A de SM-07. Deux fichiers e2e cochent la case aujourd'hui (annexe C). Sans H-E19, la case reste et le Test A compte 10 actions (§5).
- « Ce qui change par rapport à la version ‹1.0› » : résumé de `diffMethods`. Pour une première version : « C’est la première version de cette méthode. »
- Impact documentaire : textes existants (`DraftEditor.tsx:71-106`), avec sa case existante « Je confirme la publication malgré l’impact sur les modèles de documents » (`:209-213`), **gardée** : elle protège des documents, pas une alerte de méthode.
- « Note de version (facultatif) », avec l'aide « Affichée avec la version, et avant la migration d’un projet. »
- Bouton : « Publier définitivement la version ‹1.1› » (existant, `:165-167` ; 15 fichiers e2e le citent).
- Succès : avis existant « Version ‹1.1› publiée ». La page de la version (E12) s'ouvre, avec le bouton « Utiliser » mis en avant.
- Refus de droit : le bouton « Publier… » est absent sans le droit (E05). Le texte existant « Publier est réservé aux administrateurs : demandez à un administrateur de publier cette version. » (`mots-methodes.ts:23`) reste pour le cas où le droit est retiré pendant que la fenêtre est ouverte.

**Plus d'options.** « Numéro de version » est en lecture seule ici : il est fixé à la création du brouillon (`DraftEditor.tsx:580-581`). Le détail de « Ce qui change » se déplie par genre d'objet.

**États.**
- Le bouton de publication est désactivé tant que l'un de ces cas reste (règles d'aujourd'hui, `:165`, moins la case des alertes avec H-E19) :
  - il y a un problème bloquant ;
  - l'impact documentaire est en cours de calcul ;
  - un risque documentaire n'est pas confirmé.

  La raison est écrite sous le bouton : « Publication impossible : corrigez d’abord le problème bloquant. »
- Brouillon modifié ailleurs : fenêtre de conflit existante.

**Clavier et focus.** Le focus initial va sur le premier lien « Aller à … » s'il y a un bloquant, sinon sur « Annuler ». Un clic sur « Aller à … » ferme la fenêtre et mène à l'élément (E09).

**Existe ou neuf.** EXISTE : la fenêtre, l'irréversibilité, le rappel d'essai, les alertes, l'impact documentaire, l'enregistrement avant publication (`DraftEditor.tsx:123-217`). NEUF : les problèmes cliquables, « Ce qui change », la note de version, la confirmation portée par le bouton (H-E19).

**Lots et essais.** SM-07 (H-E19 à décider, problèmes cliquables), SM-06 (note), SM-12 (ce qui change). e2e à garder : `e-methode-essai.spec`, `stu-brouillon-conflit.spec`, `stu-jalons.spec` ; les deux fichiers qui cochent la case sont adaptés si H-E19 est retenue. Neufs : `sm12-ce-qui-change.spec`, `sm06-versionnement`.

---

### E12 — Page d'une méthode : version actuelle 2.1, brouillon 2.2, Nouvelle version, Archiver (§23, §26)

**Croquis** (exemple du §23 : « Méthode Chantiers » ; dans le scénario du §39, les mêmes lignes disent 1.0 et 1.1)

```text
+------------------------------------------------------------------------------------------+
| Méthode Chantiers                                                                        |
| Version actuelle : 2.1 · publiée le 12 octobre 2026 par Camille Martin                   |
| Brouillon : 2.2 · modifié le 2 novembre 2026          [ Reprendre le brouillon 2.2 ]     |
| [ Retour aux méthodes ] [[ Utiliser ]] [ Nouvelle version ] [ Copier ] [ Plus v ]        |
|                                                                                          |
| Note de la version 2.1 : « Réunion de chantier hebdomadaire ajoutée. »                   |
|                                                                                          |
| Versions                                                                                 |
|   Version  ⟦État de la version⟧                     Projets                              |
|   2.2      Brouillon                                         [ Ouvrir ]                  |
|   2.1      Publiée                                  3        [ Ouvrir ] [ Copier ]       |
|   2.0      Publiée                                  1        [ Ouvrir ] [ Copier ]       |
|   1.0      Archivée le 3 septembre 2026 :           0        [ Ouvrir ] [ Copier ]       |
|            « Remplacée par la 2.0 »                          [ Restaurer ]               |
|            Restaurer la rend de nouveau proposée aux nouveaux projets ; pour repartir   |
|            de son contenu, utilisez « Nouvelle version ».                                |
|   ▸ Brouillons archivés (1)                                                              |
|   [ Comparer deux versions… ]                                                            |
|                                                                                          |
| Demande → Préparation ◆ → Travaux ◆ → Réception     (frise en lecture)                   |
| Panneau de l’étape sélectionnée, en lecture                                              |
+------------------------------------------------------------------------------------------+
```

**Fenêtre « Nouvelle version »**

```text
+------------------------------------------------------------------+
| Nouvelle version de « Méthode Chantiers »                    [x] |
| Partir de la version :                                           |
|   (o) 2.1 (actuelle)                                             |
|   ( ) 2.0                                                        |
|   ( ) 1.0 (archivée)                                             |
| Le brouillon 2.3 reprend le contenu de la version 2.1. Les       |
| projets existants resteront sur leur version tant qu’ils n’auront |
| pas été migrés.                                                  |
| ▸ Plus d’options   (Numéro du brouillon : 2.3)                   |
|                         [ Annuler ] [[ Créer le brouillon 2.3 ]] |
+------------------------------------------------------------------+
```

- Si un brouillon existe déjà : « Un brouillon 2.2 existe déjà (modifié le 2 novembre 2026). » avec [[ Reprendre le brouillon 2.2 ]] et [ Créer un autre brouillon (2.3) ] [H-E20].
- Le texte « reprend le contenu de la version… » est existant (`CreateDialogs.tsx:93-97`). Le choix de la version de départ est NEUF : aujourd'hui on part de la version dont on a ouvert la page (`StudioPage.tsx:65`) [V]. Partir d'une ancienne version (§26) est déjà possible dans les données : M2, rejouée à l'étape B, donne 1.0.0 → brouillon 1.2.0 identique.
- [O] Un brouillon archivé garde aujourd'hui sa place clé@version, et la numérotation calcule sur toutes les versions (`methods.ts:248`). Le numéro proposé (2.3 dans l'exemple) dépend donc de la règle que SM-06 fixera pour les brouillons archivés (voir « notes »).

**Fenêtre « Archiver »**

```text
+------------------------------------------------------------------+
| Archiver « Méthode Chantiers » version 2.0 ?                 [x] |
| La version ne sera plus proposée pour les nouveaux projets ni    |
| comme cible de migration. Sa définition reste inchangée ; le     |
| projet qui l’utilise continue de fonctionner. Vous pourrez la    |
| restaurer.                                                       |
| Motif de l’archivage *  ‹ Remplacée par la 2.1                 › |
| Enregistré avec votre nom et la date dans le journal.            |
| ▸ Plus d’options                                                 |
|   [ ] Archiver toutes les versions publiées de la méthode        |
|                              [ Annuler ] [[ Archiver la version ]] |
+------------------------------------------------------------------+
```

- Textes repris de la fenêtre actuelle « Déprécier » (`StudioPage.tsx:100-121`), mots remplacés : « Déprécier » devient « Archiver », « remettre en service » devient « restaurer », « Motif de la dépréciation » devient « Motif de l’archivage ».
- Restaurer : avis « Version ‹2.0› restaurée : elle est de nouveau proposée aux nouveaux projets. » Aujourd'hui : « Version ‹v› remise en service » (`:47`).
- « Restaurer » ne ramène pas un projet ni la méthode à cette version. Le mot sert déjà à la corbeille, aux projets supprimés, aux cartes et aux modèles de carte (§8). La phrase sous le bouton lève l'ambiguïté [H-E26].
- « Archiver toutes les versions publiées » : NEUF [P, plan SM-06].

**Rubrique « Brouillons archivés »** (NEUF, SM-06, selon la décision « Archiver »)

```text
▾ Brouillons archivés (1)
  2.3  Archivé le 28 octobre 2026 par Camille Martin     [ Restaurer le brouillon 2.3 ]
```

Elle donne un écran au critère de SM-06 « réapparaît sous « Brouillons archivés » ».

**Textes de la page**
- « Version actuelle : ‹2.1› · publiée le ‹date› par ‹nom› » : l'auteur est NEUF à l'écran (stocké, non exposé aujourd'hui, B §4.6).
- « Brouillon : ‹2.2› · modifié le ‹date› ».
- États d'une version : « Brouillon », « Publiée », « Archivée » (aujourd'hui « Dépréciée », `method-choices.ts:14` ; « Dans l’espace, dépréciée », `LibraryDialog.tsx:20`). Titre de colonne « ⟦État de la version⟧ » [H-E30].
- Numéros : « 2.1 » pour 2.1.0 dans la vue simple ; le numéro complet est dans « Plus d’options », dans les noms accessibles et dans le fichier exporté [H-E21].
- **Journal** [O]. Les lignes déjà écrites gardent leur résumé enregistré, qui ne change jamais : « Version 1.0 de « … » dépréciée — motif : … » (`core/methods.ts:474`), « … remise en service » (`:495`). Le Journal affiche ce résumé tel quel (`history-text.ts:104-113`). Sans mesure, le Journal mêlera donc « dépréciée » et « archivée ». Le cahier propose [P] de rendre le texte de ces genres d'événements à partir de leur action (`deprecated`, `reinstated`) plutôt que du résumé, avec un essai. Sinon, la limite (Journal mixte) doit être écrite dans la note de version. Décision de SM-06 (voir « notes »).

**Comparer deux versions…** : deux listes (« Version de départ », « Version d’arrivée »), puis le résumé « + … · − … · ~ … » et le détail par genre d'objet. Un simple renommage est dit « renommé, sans effet » (cible §9.1).

**États**
- Version archivée ouverte : bandeau « Cette version est archivée : elle n’est plus proposée aux nouveaux projets. » et [ Restaurer ] (si le compte en a le droit).
- Méthode fournie ou prête à l'emploi : « Nouvelle version » est désactivé avec sa raison : « Une méthode fournie se copie : utilisez « Copier ». » (règle existante, `StudioPage.tsx:65`).
- Compte sans droit : « Nouvelle version », « Archiver… », « Restaurer » et « Reprendre le brouillon » sont absents (REV-ST-3 (b)).
- Lecture impossible : bandeau d'erreur existant.

**Clavier et focus.** La liste des versions est un tableau. Les boutons d'une ligne ont un nom complet : « Restaurer la version 1.0 », « Copier « Méthode Chantiers » v2.0.0 ». Les fenêtres suivent les conventions du §2.4.

**Existe ou neuf**
- EXISTE : la page de version, « Copier », « Nouvelle version », « Exporter… », « Déprécier… » et « Remettre en service » (`StudioPage.tsx:30-79`, boutons `:65-68`), la consultation (`MethodViewer.tsx`).
- ÉTENDU : les mots d'archivage, la liste des versions avec ses actions, le choix de la version de départ.
- NEUF : l'affichage côte à côte « Version actuelle / Brouillon », l'auteur, la note, la comparaison, l'archivage de la méthode entière, les brouillons archivés.

**Lots et essais.** SM-06 (archivage, brouillons archivés, Journal), SM-12 (comparaison), SM-09 (actions par version). e2e : `method-deprecation.spec`, avec les mots nouveaux et le même comportement. Neufs : `sm06-archiver.spec`, `sm12-ce-qui-change.spec`.

---

### E13 — Créer un projet avec la méthode (« Utiliser », §24)

**Croquis**

```text
+------------------------------------------------------------------------------------------+
| Nouveau projet — informations                                                        [x] |
| Page 1 sur 2                                                                             |
| Méthode : Méthode Atelier, version 1.1                         [ Changer de méthode ]    |
| Champs obligatoires : Nom du projet, Criticité du projet.                                |
|                                                                                          |
| Nom du projet *                        ‹ Rénovation de l’atelier B                   ›   |
| Criticité du projet *                  [ Élevée v ]                                      |
| Le projet contient des données personnelles  ( ) Oui (o) Non                             |
| Fournisseur externe                    (o) Oui ( ) Non                                   |
| ▸ Paramètres avancés  (code du projet, version de la méthode)                            |
|                                                                                          |
| Ce que la méthode demandera pour ce projet                                               |
|   4 étapes · 2 points de validation · 5 documents obligatoires · 2 réunions obligatoires |
|   « Réunion de lancement » est obligatoire parce que « Fournisseur externe » est « Oui ». |
|                                                                                          |
|                                    [ Annuler ] [[ Continuer ]]                           |
+------------------------------------------------------------------------------------------+

+------------------------------------------------------------------------------------------+
| Nouveau projet — éléments de départ                                                  [x] |
| Page 2 sur 2                                                                             |
| Cochez ce que vous voulez créer tout de suite. Le reste pourra être ajouté plus tard.    |
| [x] Fiche de demande (document, étape « Demande »)                                       |
| [x] Réunion de lancement (réunion, étape « Demande »)  Date * ‹ 12/11/2026 ›             |
| [ ] Planning (document, étape « Étude »)                                                 |
|                                   [ Retour ] [[ Créer le projet ]]                       |
+------------------------------------------------------------------------------------------+
```

**Textes**
- Titres existants : « Nouveau projet — choisir une méthode », « Nouveau projet — informations » (`NewProjectWizard.tsx:373`), « Nouveau projet — éléments de départ » (`:160`).
- **Progression : « Page ‹n› sur ‹m› »** (aujourd'hui « Étape ‹n› sur ‹m› », `:398-400`, et « Étape 3 sur 3 », `:175`) [H-E3]. Le mot « Étape » y désignait une page de fenêtre : il est retiré. Avec « Utiliser », la page du choix de méthode est sautée : « Page 1 sur 2 », puis « Page 2 sur 2 ». Huit fichiers d'essai citent « Étape ‹n› sur » (annexe C).
- « Méthode : ‹nom›, version ‹1.1› » avec « Changer de méthode » (revient à la page du choix de méthode, existante).
- Phrase des champs obligatoires : existante (`requiredFieldsSentence`, `:30-33`).
- NEUF : « Ce que la méthode demandera pour ce projet », le résumé recalculé à chaque réponse, avec les explications « parce que… ».
- Bouton final : « Créer le projet », **déplacé** sur la page des éléments de départ (voir ci-dessous).

**Actions et changement de comportement**
- **Aujourd'hui** [V lu] :
  - « Créer le projet » est sur la page des informations (`NewProjectWizard.tsx:373`, `:392`) ;
  - le projet existe déjà quand s'ouvre la page des éléments de départ (`:82`, « le projet existe déjà ») ;
  - chaque élément y est créé **un par un** (`:139-145`, `items.create` ou `meetings.schedule`).
- **Neuf** [P, SM-13] :
  - deux pages, « Continuer » sur la première, puis « Créer le projet » sur la page des éléments de départ ;
  - le projet **et** les éléments cochés sont créés en une seule fois : rien n'est créé si une partie échoue.

  C'est un **changement de comportement**. Il dépend d'une question d'architecture : les réunions de départ sont créées par le module des réunions, que le noyau ne peut pas appeler dans sa transaction sans mécanisme déclaré (relecture de la cible §8 et de SM-13). Tant que ce point n'est pas réglé, l'écran garde l'enchaînement actuel.
- Une méthode sans éléments de départ garde une seule page d'informations, avec « Créer le projet » (comme aujourd'hui, `:297-300`).
- « Paramètres avancés » est existant (`:448-456`) et contient la version de la méthode.
- **Aperçu des obligations** [P, SM-17]. Le projet n'existe pas encore : le résumé ne peut pas venir de `projects.obligations`, qui lit un projet. Il est calculé par la fonction pure `resolveObligations`, appelée sur la version choisie et les réponses saisies. Il ne cite que les questions affichées dans le formulaire.

**Plus d'options.** « Paramètres avancés » existant : code du projet, version de la méthode (versions publiées non archivées).

**États**
- Champ obligatoire vide : « Continuer » est désactivé, et le focus va au premier champ en erreur (existant).
- Méthode archivée entre-temps : « Cette version a été archivée : choisissez-en une autre. » (refus du noyau, `projects.ts:297-300`).
- Échec : « Le projet n’a pas été créé : ‹raison›. Rien n’a été enregistré. » (seulement avec la création en une fois).
- Succès : le projet s'ouvre (existant).

**Clavier et focus.** Comme aujourd'hui : focus dans « Nom du projet » (`autoFocus`, `:437`). Le résumé des obligations est une zone d'état polie, annoncée quand une réponse change.

**Existe ou neuf.**
- EXISTE : l'assistant de création en 2 ou 3 pages ; les éléments de départ décochables (Q-STU-4 [D]) ; la méthode recommandée `builtin.simple` (`:24`), qui reste la valeur par défaut tant que la question « Méthode DSI » n'est pas tranchée (H-P13 du plan).
- NEUF : l'entrée « Utiliser » avec la méthode déjà choisie, « Page ‹n› sur ‹m› », l'aperçu des obligations, le déplacement de « Créer le projet » et la création en une fois.

**Lots et essais.** SM-09 (présélection), SM-13 (deux pages, création en une fois), SM-17 (aperçu par fonction pure, explications). e2e à garder ou à adapter : `stu-depart`, `stu-bibliotheque`. Neufs : `sm09-galerie.spec`, `sm13-livrables-api`.

---

### E14 — Le projet avance (§39, étape 11)

Onglet du projet « Phases et jalons » (`projectNavAdapter.ts:142`). Son nom suit la réponse « Mot Étape » ; la proposition est « Étapes et validations » [H-E2].

```text
+------------------------------------------------------------------------------------------+
| (v) Demande → (2) Étude → (3) Réalisation → (4) Bilan          (frise existante du projet) |
|                                                                                          |
| Étape en cours : Étude                                                                   |
| Documents attendus — 1 sur 3 fournis                                                     |
|   (v) Dossier d’étude — fourni (« Validé »)                                              |
|   ( ) Analyse des données personnelles — obligatoire parce que « Le projet contient des  |
|       données personnelles » est « Oui » (règle de la méthode « Données personnelles »)  |
|                                                                [ Joindre un élément ]    |
|   ( ) Planning — facultatif                                    [ Joindre un élément ]    |
| Réunions attendues                                                                       |
|   aucune dans cette étape                                                                |
| ◆ Validation de l’étude — à la fin de l’étape                                            |
|   (x) Non rempli — « Analyse des données personnelles » n’est pas fournie.               |
|   [[ Décider « Validation de l’étude »… ]]                                               |
|   Validation impossible tant que les prérequis ne sont pas remplis.                      |
+------------------------------------------------------------------------------------------+
```

- **Textes existants gardés** :
  - « Phase en cours : ‹nom› » (`PhasesTab.tsx:379`) devient « Étape en cours : ‹nom› » selon la réponse « Mot Étape » ;
  - « Décider le jalon… » (`:429`) devient « Décider « ‹point› »… » ;
  - « Validation impossible tant que les prérequis ne sont pas remplis. » (`:431`) ;
  - les décisions « Validé », « Validé avec réserves », « Refusé », « Passage par exception justifiée » (`:20-25`) ;
  - la liste des prérequis avec ✓ et ✗ **et** les mots « Rempli » / « Non rempli » (`:43-60`, `:52`).
- **Neuf** :
  - « Documents attendus — ‹1› sur ‹3› fournis », avec « Joindre un élément ». Un document est « fourni » quand un élément rattaché est arrivé à un ⟦statut⟧ final ; on affiche le nom de ce ⟦statut⟧ (« Validé »), jamais « terminé » [H-E14 ; définition au §11.3 b] ;
  - « Réunions attendues », avec « Planifier » ;
  - les points pendant l'étape ;
  - les explications « parce que… », toujours avec « règle de la méthode « ‹nom› » ».
- **Confidentialité (D-60 (14), confirmée par D-114 [D])** [P] :
  - le nombre « ‹1› sur ‹3› fournis » est calculé **après** le filtrage des droits. Pour un compte qui ne lit pas tous les éléments du projet, la ligne devient « Documents attendus — état selon les éléments que vous pouvez lire » ;
  - un document dont aucun élément rattaché n'est lisible par le compte affiche « rien de visible pour vous », **qu'il existe ou non un élément** : la phrase ne révèle donc rien. Aujourd'hui, le texte « N sur M conforme(s) » d'un prérequis compte tous les éléments, alors que seule la liste `failing` est filtrée (`domain/phases.ts:48` ; `access/service.ts:1409-1411`) [V lu] ;
  - les explications « parce que… » sont masquées pour un compte qui ne lit pas la question : « obligatoire selon une règle de la méthode », sans la valeur (plan SM-17) ;
  - un essai D-60 (14) le prouve dans SM-13 (le nombre, pas seulement la liste).
- **Changer une réponse qui commande une règle** (fiche du projet) : une confirmation liste ce qui change, par exemple « Changer « Criticité du projet » de « Élevée » à « Standard » modifie ce qui est demandé à ce projet : « Réunion de bilan » ne sera plus obligatoire. », avec [ Annuler ] et [[ Changer ]]. Aucun droit nouveau [H-E22]. Ce qui arrive à une étape déjà validée suit la réponse « Rétroactif » (Q-ARC-5).
- **Le tableau ne fournit rien** [D] D-66 : cocher « Terminé » sur une carte, la déplacer, ou une Règle automatique, ne change jamais l'état « fourni » d'un document. Les Règles automatiques sautent déjà les cartes à ⟦statuts⟧ (`automation-rules.ts:319`, `why: 'steps'`) [V lu], et la case « Terminé » n'existe aujourd'hui que sur les cartes sans ⟦statuts⟧ (`KanbanCard.tsx:50`). D-65 prévoit pourtant de l'étendre aux projets à étapes : la définition doit donc l'exclure explicitement. Un essai le prouve dans SM-13 [P].
- **Journal** [O] : les décisions déjà enregistrées gardent leur résumé « Jalon « ‹nom› » : … » (`core/phases.ts:383-385`), affiché tel quel. Même traitement que E12 (rendu depuis l'action, ou limite écrite), décision de SM-10.
- **[O] Décision d'une étape sans point nommé** : la fenêtre actuelle propose « Validé », « Validé avec réserves » et « Refusé ». Ces mots ont peu de sens sans validation ; ils attendent la réponse « Validations ».
- **Lots** : SM-10, SM-13, SM-15, SM-17. e2e : `stu-jalons`.

---

### E15 — Projet resté en version 1.0 (§24)

**Croquis : fiche du projet A, après la publication de la version 1.1**

```text
+------------------------------------------------------------------------------------------+
| (i) Une nouvelle version de la méthode existe (1.1). Votre projet reste en 1.0 tant que  |
|     vous ne décidez pas de changer.  [ Voir ce qui change ] [ Ne plus afficher pour ce projet ] |
|                                                                                          |
| Méthode : Méthode Atelier, version 1.0 · créé par Camille Martin le 3 novembre 2026      |
|                                                                                          |
| Version de la méthode                                                                    |
| Méthode Atelier [1.0]                                                                    |
|   Version 1.1 [plus récente]   « Ajout des documents de risques ; réunion de bilan       |
|   remplacée. »                                       [ Examiner la migration vers 1.1 ]  |
|   [ Comparer avec un autre projet… ]                                                     |
+------------------------------------------------------------------------------------------+
```

- **Textes existants** :
  - « Méthode : ‹nom›, version ‹v› · créé par … » (`ProjectSheet.tsx:96`) ;
  - le titre « Version de la méthode » (`MigrationPanel.tsx:329`) ;
  - « · aucune version plus récente publiée » (`:333`) ;
  - les repères « plus récente » et « antérieure » ;
  - « Examiner la migration vers ‹v› » (`:342`) ;
  - « Changer pour une copie de cette méthode » (`:350`).
- **Neuf** :
  - l'avis en tête du projet, qu'on peut masquer [P, plan §9.5]. Le choix « Ne plus afficher pour ce projet » est une **préférence du compte**, rangée dans les préférences d'écran existantes (`ui_preferences`, portée `account`, `src/backend/modules/ui/index.ts:64` ; D-114 [D]). Elle n'est servie qu'à ce compte et le suit d'un PC à l'autre (RC-7) ; elle n'écrit rien dans le projet [H-E23] ;
  - la note de version à côté de chaque version proposée ;
  - « Voir ce qui change », qui ouvre le résumé de E16 sans rien migrer ;
  - « Comparer avec un autre projet… », qui ouvre E18.
- **Ce qui ne change pas** [V] : publier la 1.1 n'écrit rien dans le projet (`methods.ts:418-452`). Le projet garde `method_version` = 1.0 (M2, rejouée à l'étape B ; `integration/studio.test.ts:189-220`).
- **États.** Projet clos : pas de migration proposée (condition existante `project.status === 'active'`, `MigrationPanel.tsx:335`). Version 1.0 archivée : le projet continue, et l'avis dit « La version 1.0 de votre projet est archivée : elle n’est plus proposée aux nouveaux projets. Votre projet continue de fonctionner. »
- **Clavier.** L'avis est une région nommée « Nouvelle version de la méthode » ; ses deux boutons ont un nom complet.
- **Lots et essais.** SM-21 (avis, préférence), SM-06 (note). e2e : `migration.spec`, `stu-migration-copie.spec` ; rejoué dans `sm23` (§39, étape 14 ; Test F).

---

### E16 — Migration volontaire d'un projet (§25)

**Croquis**

```text
+------------------------------------------------------------------------------------------+
| Migration vers la version 1.1                                                        [x] |
| Le projet passe de la version 1.0 à la version 1.1 (14 éléments).                        |
| Note de la version 1.1 : « Ajout des documents de risques ; réunion de bilan remplacée. » |
|                                                                                          |
| Ce qui change dans la méthode                                                            |
|   + 2 nouveaux livrables                                                                 |
|   − 1 réunion supprimée                                                                  |
|   ~ 3 règles modifiées                                                                   |
|   ~ 1 validation modifiée                                           [ Voir le détail ]   |
|                                                                                          |
| Ce que cela change pour ce projet (étape en cours : Étude)                               |
|   + « Fiche de risques » devient obligatoire à l’étape « Étude » : la criticité de ce     |
|     projet est « Élevée » (règle de la méthode « Criticité élevée », modifiée). Elle     |
|     n’est pas encore fournie : « Validation de l’étude » la demandera.                   |
|   + « Guide utilisateur » (facultatif) à l’étape « Bilan ».                               |
|   − « Réunion de bilan » n’est plus demandée. Aucune réunion de ce type n’était planifiée. |
|   ~ « Validation de l’étude » : une exception justifiée devient possible.                |
|   = « Réunion de lancement » : sans changement pour ce projet (fournisseur : Non).       |
|                                                                                          |
| Rien de ce qui est fait n’est perdu : documents validés, décisions, historique, preuves  |
| et valeurs restent tels quels. Vous pourrez annuler la migration tant que rien n’a changé |
| dans le projet.                                                                          |
|                                                                                          |
| ▸ Changements de configuration (types et champs) : aucun changement de type ni de champ. |
|                                                                                          |
|                                   [ Annuler ] [[ Migrer vers la version 1.1 ]]           |
+------------------------------------------------------------------------------------------+
```

**Textes**
- Titre, phrase « Le projet passe de la version ‹1.0› à la version ‹1.1› (‹n› éléments). » et bouton « Migrer vers la version ‹1.1› » : existants (`MigrationPanel.tsx:116-140`, bouton `:123`).
- « Ce qui change dans la méthode » : quatre lignes « + / − / ~ », chacune avec son mot (§31). C'est le résumé littéral du §25.
- « Ce que cela change pour ce projet (étape en cours : ‹nom›) » : une ligne par impact, avec le signe, la phrase et la raison (toujours « règle de la méthode « ‹nom› » »).
- Phrase de garantie : « Rien de ce qui est fait n’est perdu : documents validés, décisions, historique, preuves et valeurs restent tels quels. Vous pourrez annuler la migration tant que rien n’a changé dans le projet. »
- Sections existantes, inchangées et repliées si elles sont vides :
  - « Changements de configuration » (`:182-223`) ;
  - « États qui disparaissent » (`:234-255`) ;
  - « Éléments à corriger après migration » (`:259-268`) ;
  - « Valeurs qui seront retirées », avec la case « J’accepte le retrait de … (elles restent consultables dans l’historique) » (`:272-282`) ;
  - « Modèles de documents à revoir » (`:167-169`).
- Garde P1 (plan SM-02), bloquante : « Migration impossible : la nouvelle version ajoute l’étape « ‹nom› » avant l’étape en cours ; ce projet ne pourrait plus être clôturé. » La relecture de l'étape B a montré que le défaut est plus large : toute étape non passée placée derrière l'étape en cours, par insertion, par déplacement, ou par ajout quand toutes les étapes sont passées. La garde et sa phrase suivront la requalification faite dans B, C et D. Le traitement définitif attend la réponse « Migration ».
- Après la migration :
  - avis existant « Projet migré vers la version ‹1.1› » (`:95`) ;
  - ligne d'historique « ‹date› · 1.0 → 1.1 · ‹nom› » et [ Annuler la migration ] (`:369-381`) ;
  - confirmation du retour, existante : « Revenir ‹…› ? Les éléments reprendront leurs valeurs d’avant la migration. » (`:317`).

**Plus d'options.** « Voir le détail » déplie la liste par genre d'objet. Les tableaux techniques (types, champs, états) restent repliés.

**États**
- Calcul en cours : indicateur existant.
- Bloquant : le bouton est désactivé, et la raison est écrite au-dessus.
- Valeurs perdues non acceptées : le bouton est désactivé (existant).
- Échec : « La migration n’a pas eu lieu : ‹raison›. Le projet est resté en version 1.0. »
- Succès : comme ci-dessus. La date prévue d'un jalon est rendue intacte au retour arrière : c'est la correction M1 de SM-02.

**Clavier et focus.** Le focus initial va sur « Annuler » si le plan perd des valeurs, sinon sur le premier « Voir le détail ». Les quatre lignes du résumé forment une liste ; chaque signe a un texte pour les lecteurs d'écran : « ajouté », « retiré », « modifié ».

**Existe ou neuf.** EXISTE : la fenêtre, les types, champs et états, les contrôles violés, les valeurs perdues, l'impact documentaire, le retour arrière (`MigrationPanel.tsx:105-283`, `:310-394`). NEUF : le résumé par genre d'objet (étapes, points, documents, réunions, règles), les impacts pour ce projet, la note, la garde P1. Aujourd'hui le plan ne compare ni les phases, ni les jalons, ni les prérequis (M2 : 0 différence, étape B).

**Lots et essais.** SM-02 (M1 et garde P1), SM-12 (différences), SM-21 (impacts). e2e à garder : `migration.spec`, `stu-migration-copie.spec`. Neufs : `sm21-migration.spec`, `sm21-migration-impacts`, `sm21-retour-arriere-identique` (§39, étapes 17 à 20).

---

### E17 — Importer un fichier de méthode, avec aperçu (§27) ; exporter

**Croquis**

```text
+------------------------------------------------------------------------------------------+
| Importer un fichier de méthode                                                       [x] |
| [ Choisir un fichier… ]   methode-atelier-1.1.json                                       |
| ▸ Plus d’options  (saisir le chemin du fichier)                                          |
|                                                                                          |
| Méthode Atelier — version 1.1                                                            |
| Exportée le 3 novembre 2026 par Camille Martin, avec Project OS 0.10.0. Fichier intact.  |
| Demande → Étude ◆ → Réalisation ◆ → Bilan                                                |
| 4 étapes · 2 points de validation · 8 documents · 1 réunion · 3 règles de la méthode     |
|                                                                                          |
| Ce qui change par rapport à votre version 1.0                                            |
|   + 2 nouveaux livrables · − 1 réunion supprimée · ~ 3 règles modifiées                  |
|   · ~ 1 validation modifiée                                         [ Voir le détail ]   |
|                                                                                          |
| Vérification : aucun problème bloquant · (!) 1 à vérifier          [ Voir ]              |
| Documents associés : « Modèle de procès-verbal » — présent dans votre espace.            |
|                                                                                          |
| (i) Nouvelle version de votre méthode « Méthode Atelier ».                               |
|                                                       [ Annuler ] [[ Importer ]]         |
+------------------------------------------------------------------------------------------+
```

**Textes**
- Titre : « Importer un fichier de méthode ». Aujourd'hui : « Importer un pack de méthode » (`PackDialogs.tsx:227`) [H-E24].
- « Choisir un fichier… » remplace « Parcourir… » suivi de « Lire le pack » (`:254`, `:257`). La lecture est automatique après le choix. Le champ du chemin complet passe dans « Plus d’options ».
- Aperçu :
  - la ligne « … · exporté le … par … avec … · code de contrôle vérifié » (`:121-124`) devient « Exportée le ‹date› par ‹nom›, avec Project OS ‹version›. Fichier intact. » La clé passe dans « Plus d'options ».
  - sans signature (SM-14b) : « Auteur non vérifié. »
  - la frise, et les nombres d'étapes, de points, de documents, de réunions et de règles ;
  - « Ce qui change par rapport à votre version ‹1.0› » (NEUF, SM-12) ;
  - la vérification (SM-01) ;
  - « Documents associés » (NEUF, SM-14) : « présent dans votre espace », ou « manquant : à vérifier, l’import reste possible ». [O] Cette ligne dépend du sens du lien méthode ↔ modèle, à fixer par la cible (E06).
- Statut (repris des badges actuels « Nouvelle version », « Déjà présente », « Conflit », `:272`) :
  - « (i) Nouvelle version de votre méthode « ‹nom› ». » ;
  - « (i) Cette version est déjà présente à l’identique : rien ne sera modifié. » ;
  - « (!) Votre espace a déjà une méthode « ‹nom› » version ‹1.1› avec un autre contenu. Elle ne sera pas remplacée. »

  Dans le cas du conflit, le champ « Importer sous la clé » (`:276`) devient « Importer celle-ci comme une autre méthode, nommée : ‹ Méthode Atelier (importée) › ». Le nom court est calculé, et visible dans « Plus d'options ».
- Refus, dans l'ordre de la cible §10.3. Chacun se termine par « Rien n’a été modifié dans votre espace. » **Ces rédactions sont les seules** : la cible (§4.2) et le plan (SM-08, critère 4) doivent les reprendre au signe près (voir « notes »).
  - « Ce fichier est trop gros pour une méthode (plus de 5 Mo). »
  - « Ce fichier n’est pas un fichier de méthode de Project OS. »
  - « Cette méthode est trop complexe ou mal construite : elle est refusée par prudence. » (garde d'entrée, SM-01)
  - « Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. »
  - « Le fichier est abîmé ou a été modifié. » (SM-01 ; aujourd'hui « Le pack a été modifié après son export », `pack.ts:102-106`)
  - « La méthode contient ‹1› problème bloquant : elle ne peut pas être importée. [ Voir ] » (aujourd'hui « La méthode contient des erreurs : elle ne peut pas être importée. », `PackDialogs.tsx:141`)
- Droit limité : texte existant « Votre compte n’a pas le droit « Importer une définition de méthode » : la méthode sera importée sur ce poste seulement, sans être partagée avec l’équipe. » (`:267-268`). Ce n'est pas un bouton grisé : l'import reste possible, sa portée change.
- Succès : avis existant « Méthode importée : ‹nom› v‹version› ». La page de la version s'ouvre.

**Export** (fenêtre existante, `PackDialogs.tsx:25-113`). Le titre devient « Exporter « ‹nom› » version ‹v› » (aujourd'hui `:57`). La case « Exporter sans mon nom » et son aide sont gardées (`:84`). « Fichier de destination » est gardé (`:89`). Dans le texte, « Le pack contient… » (`:80`) devient « Le fichier contient… ».

**Clavier et focus.** Après le choix du fichier, le focus va au titre de l'aperçu (nom de la méthode). En cas de refus, il va au message d'erreur (`role="alert"`, existant).

**Existe ou neuf.** EXISTE : l'import avec aperçu, les collisions sans remplacement, la nouvelle clé, la vérification d'empreinte, le droit limité (`PackDialogs.tsx:116-288`, `studio/packs.ts:88-191`). NEUF : « Ce qui change », les documents associés, les messages de refus en clair, le nom à la place de la clé. Pas d'import « depuis un document » : il reconstruirait une méthode de façon approximative (H-P12 du plan ; §41).

**Lots et essais.** SM-14, SM-01, SM-12. e2e à garder ou à adapter : `studio.spec` (packs), `stu-partage-import.spec`, `stu-export-anonyme.spec`, `packs.spec` (3 fichiers citent « Importer un pack » et « Lire le pack »). Neuf : `sm14-fichier-methode.spec`.

---

### E18 — Comparer deux projets (§39, étape 16) — NEUF [H-E27]

**Croquis**

```text
+------------------------------------------------------------------------------------------+
| Comparer deux projets                                                                [x] |
| Cette page compare seulement : rien n’est modifié.                                       |
| Premier projet  [ Projet A — Méthode Atelier, version 1.0 v ]                            |
| Second projet   [ Projet B — Méthode Atelier, version 1.1 v ]                            |
|                                                                                          |
|                         Projet A                         | Projet B                      |
| Méthode                 Méthode Atelier, version 1.0     | Méthode Atelier, version 1.1  |
| Étape en cours          Étude                            | Demande                       |
| Étapes                  Demande → Étude ◆ → Réalisation ◆ → Bilan | identique            |
| Documents obligatoires  5, dont « Analyse des données    | 4                             |
|   pour ce projet          personnelles » (règle de la    |                               |
|                           méthode « Données personnelles ») |                            |
| Réunions obligatoires   1 : Réunion de bilan             | 1 : Réunion de lancement      |
| Points de validation    2                                | 2                             |
|                                                                                          |
| Ce qui change entre leurs versions (1.0 → 1.1)                                           |
|   + 2 nouveaux livrables · − 1 réunion supprimée · ~ 3 règles modifiées                  |
|   · ~ 1 validation modifiée                                         [ Voir le détail ]   |
|                                                                                          |
| Le projet A reste en version 1.0 tant que vous ne décidez pas de le migrer.              |
|                                    [ Fermer ] [ Examiner la migration du projet A… ]     |
+------------------------------------------------------------------------------------------+
```

- **Entrée** : « Comparer avec un autre projet… » dans le panneau « Version de la méthode » d'un projet (E15). Le premier projet est celui de la fiche ; le second se choisit parmi les projets de la même méthode, ou d'une copie descendante.
- **Textes** : ceux du croquis. Les obligations sont résolues pour chaque projet avec ses propres réponses (`resolveObligations`, SM-17). Les différences de version sont celles de `diffMethods` (SM-12). « Examiner la migration du projet A… » ouvre E16.
- **Confidentialité** (D-60 (14)) : seuls les projets lisibles par le compte sont proposés ; les nombres et les explications suivent les règles de E14.
- **États** : un seul projet sur cette méthode : « Aucun autre projet de cette méthode à comparer. » ; deux projets sur la même version : « Les deux projets utilisent la même version : seules leurs réponses diffèrent. »
- **Clavier** : deux listes nommées « Premier projet » et « Second projet » ; le tableau a des en-têtes de lignes et de colonnes.
- **Existe ou neuf** : NEUF. Il réutilise E12 (« Comparer deux versions… ») pour la partie version.
- **Lots et essais** : SM-21 [P], après SM-12 et SM-17. Le plan doit l'inscrire, ou retirer « et projets » de son §9 et justifier une autre lecture (voir « notes »). Neuf : `sm21-comparer-projets.spec` [P], rejoué dans `sm23`.

---

## 5. Test A (§48) : compte des actions principales

**Règle de compte** [H-E25, hypothèse d'ORCH, non décidée par le propriétaire] :
- Une **action principale** est un geste qui exprime une décision de la personne :
  - choisir un chemin ;
  - remplir un champ (une saisie complète compte pour un, quelle que soit sa longueur) ;
  - cocher une case ;
  - créer, essayer, publier.
- La **navigation** n'en est pas : « Suivant », « Retour », « Fermer ». La **confirmation** d'une action déjà comptée non plus (« Publier définitivement… »). Les deux sont comptées à part.
- **Seuil** : « en moins d'une dizaine d'actions principales » (§48), soit **moins de 10**, et non « au plus 10 ». L'e2e rapporte le nombre d'actions principales, le nombre de gestes de navigation ou de confirmation et leur **total**. **La preuve qui tranche reste humaine** : une personne non informaticienne, sans aide (plan §10, SM-25).

C'est la lecture de l'exemple du §3 : « créer une méthode ; créer 5 étapes ; ajouter quelques livrables ; définir deux validations ; tester ; publier ».

**Parcours cible** (méthode de 5 étapes, 2 documents, 2 points de validation)

| # | Geste | Écran | Action principale | Navigation ou confirmation |
|---|---|---|---|---|
| 1 | « Créer avec un assistant » | E01 | 1 | |
| 2 | Saisir le nom | E03 p. 1 | 2 | |
| — | « Suivant » ×2 (la page 2 est facultative, laissée vide) | E03 | | 2 |
| 3 | « Partir de l’exemple », ou écrire 5 lignes | E03 p. 3 | 3 | |
| — | « Suivant » | | | 3 |
| 4-5 | Cocher deux étapes validées | E03 p. 4 | 4, 5 | |
| — | « Suivant » | | | 4 |
| 6-7 | Écrire deux documents indispensables | E03 p. 5 | 6, 7 | |
| — | « Suivant » ×4 (pages 6, 7 et 8 laissées à « Non ») | | | 8 |
| 8 | « Créer et essayer ma méthode » | E03 R | 8 | |
| 9 | « Publier… » (depuis l'essai) | E10 | 9 | |
| (10) | Cocher « J’ai lu le point à vérifier… » — **seulement sans H-E19** | E11 | (10) | |
| — | « Publier définitivement la version 1.0 » | E11 | | 9 |

**Pourquoi la case apparaît.** Avec 5 étapes, 2 points et 2 documents, au moins une étape n'a ni document, ni point, ni réunion. La vérification la signale « à vérifier » (« Étape vide », §22 la range parmi les avertissements, et le cahier la garde à ce niveau). Aujourd'hui, toute alerte de publication exige une case (`DraftEditor.tsx:165`, `:197-205`) [V lu]. Les alertes existantes de la simulation n'ajoutent rien : les brouillons de l'assistant n'en produisent aucune [V exécuté, annexe B].

**Résultat**

| Hypothèse | Actions principales | Navigation ou confirmation | Total des gestes | Seuil « < 10 » |
|---|---|---|---|---|
| Sans H-E19 (case actuelle) | **10** | 9 | 19 | **non tenu** |
| Avec H-E19 (confirmation dans le bouton final) | **9** | 9 | 18 | tenu, sans marge |
| Avec H-E19 et trois documents | 10 | 9 | 19 | non tenu |

Si la personne tape ses 5 étapes au lieu de prendre l'exemple, le compte ne change pas : une zone, une ligne par étape (page 3).

**Aujourd'hui** [V lu, compté sur le code, non exécuté] :

| # | Geste |
|---|---|
| 1 | « Créer ma méthode » |
| 2 | le nom |
| 3-4 | cocher « Des actions » et « Des documents » (rien n'est coché au départ, `guided.ts:80`, `:286`) |
| 5 | « Créer le brouillon », après 6 « Suivant » |
| 6 | onglet « Phases » (l'assistant ne crée aucune phase, `guided.ts:644`) |
| 7-16 | 5 × (libellé + « Ajouter la phase ») |
| 17-18 | cocher la sorte « Documents » dans deux phases : ce sont des sortes, **pas des documents nommés** |
| 19-20 | nommer deux jalons |
| 21 | « Essayer ma méthode » |
| 22 | « Publier… », puis la confirmation |

Soit **environ 22 actions principales**, sans document nommé.

**Les choix qui permettent les 9 actions.** Ils sont tous réversibles :
- les quatre chemins sont visibles dans la galerie ;
- les étapes s'écrivent une par ligne ;
- l'assistant pose la question des validations et celle des documents ;
- « Créer et essayer ma méthode » fait les deux en un geste ;
- on publie depuis l'essai (le bouton existe déjà, `TrialPanel.tsx:356-358`) ;
- la confirmation des points à vérifier est portée par le bouton final (H-E19, seul choix qui change un comportement existant).

Pour garder une marge sous le seuil, deux leviers restent possibles, sans être retenus ici : fusionner les pages 4 et 5 en un tableau « étape · nom du point · documents indispensables », ou cocher une étape « validée » dès qu'on lui donne un document indispensable. Ils seront jugés sur la maquette (§9).

---

## 6. Tests B à F (§48)

| Test | Écran | Ce que la maquette doit permettre de constater | Preuve automatique (lot) |
|---|---|---|---|
| B — comprendre la structure | E05, E06 | la frise et le panneau, sans ouvrir un onglet technique | `sm05-frise.spec` |
| C — règle sans syntaxe | E08 | la phrase « Si… alors… » faite de listes, et « En clair » | `sm17-regles.spec` (aucun texte technique) |
| D — essayer sans vrai projet | E10 | deux scénarios ; aucune écriture | `sm18-essayer.spec` |
| E — comprendre un refus de publication | E09, E11 | « 1 bloquant », la phrase, « Aller à … » | `sm19-corriger.spec` |
| F — nouvelle version sans toucher aux projets | E11, E15, E18 | le projet A reste en 1.0, le projet B est en 1.1 | rejoué dans `sm23` (§39, étapes 14 à 16) |

---

## 7. Synthèse : ce qui existe déjà, ce qui est neuf

| Écran | Existe aujourd'hui (fichier:ligne) [V] | Neuf | Lot(s) |
|---|---|---|---|
| E01 Galerie | Tableau, boutons, origine, nombre de projets (`StudioPage.tsx:251-360`) ; `data-method` (`:297`) | Cartes, sections, « Utiliser », recherche, « Archivées », bandeau des 4 chemins, boutons absents sans droit | SM-09, SM-06, SM-03 |
| E02 Adapter | Fenêtre de copie (`CreateDialogs.tsx:30-122`) | Choix de la méthode à adapter ; texte de copie d'une méthode de l'espace | SM-09 |
| E03 Assistant | 7 pages, navigation, création sûre (`guided-flow.ts:28-46`, `:224-240` ; `CreateMethodWizard.tsx`) | Pages 2 à 8 du §15 ; « Page ‹n› sur 8 » ; « Créer et essayer » ; « Préciser davantage » | SM-20 |
| E04 Vide | `CreateDialog` de genre `blank` (`CreateDialogs.tsx:57`) | Titre, repli « Plus d'options » | SM-09 |
| E05 Frise | Cartes de phases en `<ol>`, Monter, Descendre, Ajouter (`ViewsPhasesEditor.tsx:263-397`) ; en-tête de l'éditeur (`DraftEditor.tsx:491-536`) ; 9 onglets (`:40-50`) | Frise, sélection, Alt+flèche, glisser, onglets derrière « Plus d'options », « Fin du projet », catégories de documents | SM-05, SM-07, SM-13 |
| E06 Panneau | Champs de phase, rôles, durée ; jalon et prérequis (`MilestoneEditor.tsx:245-331`) ; sortes attendues (`:26-51`) | Documents nommés, points pendant l'étape, réunions rattachées, couleur, catégorie, modèle | SM-05, SM-10, SM-13, SM-15 |
| E07 Retirer, dupliquer | « Retirer » sans confirmation (`ViewsPhasesEditor.tsx:373-375`) | Confirmation listée, « Annuler le retrait », « Dupliquer » | SM-05, puis SM-10, SM-13, SM-15, SM-17 |
| E08 Règles | Constructeur de conditions (`ConditionsEditor.tsx:140-280`) ; principe des modèles copiés (`workflow-models.ts:1-8`) | Règles de la méthode, effets, blocs ET/OU, modèles de règles, « Ce qui dépend… » | SM-17 |
| E09 Vérifier | Erreurs cliquables (`DraftEditor.tsx:108-121`) ; alertes avec « Voir » (`SimulationPanel.tsx:30-46`) | Synthèse unique, messages du §22, liens dans la publication | SM-07, SM-01, SM-19 |
| E10 Essayer | Essai des cartes (`TrialPanel.tsx`, `trial.ts`) ; textes (`trial-view.ts:11-31`) | Onglet « Le projet », scénarios, comparaison, pas-à-pas | SM-18 |
| E11 Publier | Fenêtre de publication (`DraftEditor.tsx:123-217`) ; textes (`mots-methodes.ts:10-23`) | Liens vers les problèmes, « Ce qui change », note, confirmation dans le bouton (H-E19) | SM-07, SM-06, SM-12 |
| E12 Méthode, versions | Page de version (`StudioPage.tsx:30-123`) ; consultation (`MethodViewer.tsx`) | « Version actuelle / Brouillon », auteur, versions et leurs actions, version de départ, comparaison, Archiver, brouillons archivés | SM-06, SM-12, SM-09 |
| E13 Nouveau projet | Assistant de projet (`NewProjectWizard.tsx`), éléments de départ créés un par un (`:139-145`) | Entrée « Utiliser », « Page ‹n› sur ‹m› », aperçu des obligations, « Créer le projet » déplacé, création en une fois | SM-09, SM-13, SM-17 |
| E14 Projet | Frise du projet, prérequis, décisions (`PhasesTab.tsx:20-60`, `:360-460`) | Documents attendus, réunions, points pendant l'étape, « parce que… », compte filtré par les droits | SM-10, SM-13, SM-15, SM-17 |
| E15 Projet en 1.0 | « Version de la méthode » (`MigrationPanel.tsx:326-394`) ; fiche (`ProjectSheet.tsx:95-109`) | Avis (préférence du compte), note, « Voir ce qui change », « Comparer avec un autre projet… » | SM-21, SM-06 |
| E16 Migration | Fenêtre de migration et retour arrière (`MigrationPanel.tsx:105-283`) | Résumé « + − ~ », impacts pour le projet, garde P1 | SM-02, SM-12, SM-21 |
| E17 Import, export | Import avec aperçu et collisions (`PackDialogs.tsx:116-288`) ; export (`:25-113`) | « Ce qui change », documents associés, refus en clair | SM-14, SM-01, SM-12 |
| E18 Comparer deux projets | — | Tout | SM-21 [P] |

**Rien n'est retiré** (§49). Ce qui passe derrière « Plus d'options » reste atteignable :
- les 9 onglets ;
- le tableau du catalogue ;
- le nom court ;
- le numéro de version ;
- le chemin du fichier ;
- les pages actuelles de l'assistant.

Une seule fonction change de forme : la case de confirmation des alertes, remplacée par le bouton final (H-E19). Elle est à confirmer par SM-07.

---

## 8. Vocabulaire : collisions à signaler

| Mot | Sens déjà pris à l'écran [V] | Choix de ce cahier |
|---|---|---|
| **Étape** | 1. États d'un élément : onglet « Étapes » (`mots-methodes.ts:54`, `DraftEditor.tsx:44`), page « Les étapes » (`guided-flow.ts:41`), messages de l'assistant (`guided.ts:230-244`), raison de refus du moteur partagé (`workflow.ts:61`), « Étape « X » » sur une carte (`kanban-columns-messages.ts:36`). 2. Progression de l'assistant : « Étape 2 sur 7 » (`guided-flow.ts:100`). 3. Progression de la création d'un projet : « Étape 1 sur 2 », « Étape 3 sur 3 » (`NewProjectWizard.tsx:400`, `:175`). 4. D-64 (3) : la citation du propriétaire dit « la méthode ne prend pas en compte les tableaux du Kanban » ; « y compris ceux dont la méthode a des étapes » est une reformulation d'ORCH (`DECISIONS.md:72`). 5. La mission appelle « étape » une phase (§4, §16). | « Étape » = phase, selon l'option recommandée de la question « Mot Étape » (étape B), non appliquée. Les progressions disent « Page ‹n› sur ‹m› » [H-E3]. L'état d'un élément est marqué ⟦Statut⟧ (§2.3.1). **Pas un seul endroit à changer** : voir la liste des fichiers du §2.3.1. |
| **Statut** | 1. État d'un élément : volet « Statut » de la fiche (`ItemEditor.tsx:405`, `:420`), Journal « Statut : X → Y » (`history-text.ts:180-181`), champ « Statut » des conditions (`ConditionsEditor.tsx:146`), colonne `state` = « Statut » (`labels.ts:67`), « utilisez le volet « Statut » » (`kanban-columns-messages.ts:14`) ; D-73 (résultat d'ORCH, non une décision du propriétaire) parle du « volet « Statut » de la fiche ». 2. État d'une version de méthode : colonne « Statut » du catalogue, valeurs Brouillon, Publiée, Dépréciée (`StudioPage.tsx:286` ; `labels.ts:57-58`). 3. Documents et risques : colonnes « Statut » (`DocumentView.tsx:370`, `RisksTab.tsx:151`), qui sont aussi l'état d'un élément de ces sortes (B §2.8). | Si « Statut » est retenu pour l'état d'un élément, il garde ce sens partout, et l'état d'une version est toujours qualifié : « ⟦État de la version⟧ » [H-E30]. La question « Mot Étape » de l'étape B doit dire que « Statut » est déjà le mot de la fiche et qu'il nomme aussi l'état d'une version (voir « notes »). |
| **Avancement** | Encart « Avancement » du tableau de bord (`CockpitView.tsx:116`, `:277`) ; colonne « Avancement » du portefeuille (`IndicatorsPanel.tsx:344`) ; Kanban « ne change ni son étape, ni l’avancement du projet » (`kanban-columns-messages.ts:14`) | **Non employé** pour l'état d'un élément. La version précédente du cahier proposait « L’avancement » : ce mot n'était pas parmi les options posées au propriétaire, et il entre en collision. Il est retiré. |
| **Règle** | « Règles automatiques » du Kanban (T12), avec la consigne « jamais « règles » seul » (`kanban-rules-messages.ts:3`, `:9-11`) ; leur aide dit « Une règle… » (`:20-21`) ; le Journal du projet dit « par la règle « ‹nom› » » pour une Règle automatique (`history-text.ts:111`) ; « Contrôles de cohérence » ; libellé « Règle » d'une condition liée (`WorkflowsEditor.tsx:80`) | « Règles de la méthode », « règle de la méthode « ‹nom› » » et la phrase « Si… alors… », **au Studio comme dans les écrans du projet** (E10, E14, E16, E18). Jamais « règle » seul, jamais une règle numérotée. L'essai de mots s'étend aux écrans du projet (§2.3). |
| **Jalon / Point de validation** | Onglet « Phases et jalons » (`projectNavAdapter.ts:142`) ; « Décider le jalon… » (`PhasesTab.tsx:429`) ; « Jalon de clôture du projet » (`ViewsPhasesEditor.tsx:392`) ; « jalon le ‹date› » (`PhasesTab.tsx:35`) ; résumé du Journal « Jalon « ‹nom› » : … » (`core/phases.ts:383-385`) ; trait `milestone` | « Point de validation » au Studio et pour la décision ; « jalon » seulement pour la date prévue, en attendant la réponse « Mot Étape » [H-E2]. Les lignes du Journal déjà écrites gardent « Jalon » (E14). |
| **Clôture** | `builtin.phases` a une étape « Clôture » avec son point « Validation de la clôture » (`phases-1.3.0.ts:277-283`), **et** un jalon de clôture du projet distinct (`closure`, `:287`) ; « Clôture du projet » et « Clôturer le projet » (`ClosurePanel.tsx:110`, `:30`) ; « Jalon de clôture du projet » (`ViewsPhasesEditor.tsx:392`) ; l'exemple de la mission finit par l'étape « Clôture » (§16) | Au Studio, l'acte final s'appelle « Fin du projet » (frise, panneau, « Demandé pour : la fin du projet ») ; l'étape d'exemple de la Méthode Atelier s'appelle « Bilan » [H-E28]. Les écrans du projet gardent « Clôture du projet » : la collision y reste pour une méthode qui a une étape « Clôture » [P : « Fin du projet » partout, à juger par SM-10 ou SM-22]. |
| **Validation** | L'exemple de la mission a une étape « Validation » (§16) ; « Validation de la méthode » (technique, `DraftEditor.tsx:538`) ; « Validation : aucune erreur bloquante » (`:543`) ; « Point de validation » | « Vérifier la méthode » pour l'analyse ; « validation » réservé aux décisions humaines. Le bouton « Partir de l’exemple » garde les noms de la mission, collision comprise : la personne peut renommer. |
| **Archiver / Déprécier / Mettre de côté / Abandonner / Remettre en service** | `StudioPage.tsx:67-68`, `:101-118` ; `mots-methodes.ts:14`, `:43-47` ; `method-choices.ts:14` ; `LibraryDialog.tsx:20` (« Dans l’espace, dépréciée »), `:82-85` ; résumés du Journal « … dépréciée », « … remise en service » (`core/methods.ts:474`, `:495`) ; « Mettre de côté » des Règles automatiques (`kanban-rules-messages.ts:41`, autre sens) | « Archiver » et « Restaurer » partout, D-64 (1) [D] (« un seul mot, restaurable »). Pour un brouillon : selon la décision « Archiver » (§2.3). Les lignes du Journal déjà écrites gardent leurs mots (E12). |
| **Restaurer** | Corbeille des éléments (`restore-item.tsx:44-45`), projets supprimés (`TrashedProjects.tsx:83-84`), cartes et colonnes archivées (`use-archive-state.ts:143`, `:158`), modèles de carte (`kanban-template-messages.ts:44`), communications (`CommunicationsTab.tsx:236`), restauration d'une sauvegarde | « Restaurer » une version archivée la rend de nouveau proposée ; il ne ramène ni un projet ni la méthode à cette version (§26 parle de « retour à une version antérieure », qui passe par « Nouvelle version »). Une phrase sous le bouton le dit [H-E26]. |
| **Terminé / fourni** | Catégorie d'état `done` = « Terminé » (`labels.ts:21`) ; case « Terminé » du tableau, « un simple repère » (`KanbanCard.tsx:50`, D-65, D-66 (2)) ; les Règles automatiques peuvent cocher « Terminé » ou archiver (`kanban-rules-messages.ts:16`, `:21`) ; prérequis « Au moins 1 élément « X » est terminé » (`milestone-editing.ts:131`) | Un document attendu est « **fourni** » ; on affiche le nom du ⟦statut⟧ atteint (« Validé »), jamais « terminé » [H-E14]. La case « Terminé » du tableau ne fournit jamais un document (E14). |
| **Pack** | « Importer un pack… » (`StudioPage.tsx:266`), packs d'éléments, extensions | « Fichier de méthode » pour la méthode [H-E24] ; « pack d'éléments » ne change pas. |
| **Simulation / Essayer / Vérifier** | Onglet « Simulation » (`DraftEditor.tsx:49`) ; « Essayer ma méthode » | « Vérifier la méthode » (analyse) ; « Essayer ma méthode » (essai). |
| **Modèle** | Modèles de documents, modèles d'étapes, modèles de tableau (T9b, D-125), modèles de carte | Toujours qualifié : « Modèles de règles », « Modèle de document ». |
| **Question** | Questions de l'assistant ; champs de la fiche du projet (« Champs du projet », `DraftEditor.tsx:42`) | « Question du projet » pour un champ de projet ; l'assistant dit « Page », pas « Question ». |
| **Catalogue / Galerie** | « Retour au catalogue » (`DraftEditor.tsx:507`, `StudioPage.tsx:61`) | « Retour aux méthodes » [H-E11] : le mot « galerie » n'est pas affiché, la rubrique s'appelle « Méthodes ». |
| **Criticité** | Niveaux des risques (module Risques) | « Criticité du projet ». |
| **Project OS / ProjetOS** | « Project OS » à l'écran ; « ProjetOS » dans la mission et dans certains textes de la cible et du plan | « Project OS » [H-E15], dans tous les documents. |

---

## 9. La maquette cliquable : état, ce qu'elle doit faire, et ne pas faire

**État : NON PRODUITE** [V]. Aucune maquette n'existe dans le dépôt ni dans les branches distantes (`git grep`, annexe B). L'étape E du §59 est donc **PARTIELLE** : ce cahier en est la spécification. Ce statut doit figurer dans `STUDIO_DEVELOPMENT_STATUS.md` (SM-00a) et dans le contrôle de cohérence exigé par le §59 (voir « notes »).

**Lot proposé : SM-00c « Maquette du parcours »** [P], en vague 0, par ORCH ou une session dédiée. Il touche seulement un fichier neuf. Critères d'acceptation proposés :
1. Un seul fichier statique, sans serveur, sans dépendance nouvelle, avec les données fictives du §2.6. Emplacement au choix d'ORCH : `docs/studio/maquette/parcours.html` [P], ou une page privée publiée.
2. Un bandeau permanent : « Maquette : rien n’est enregistré. Ce n’est pas le logiciel. »
3. Le parcours du §60 se fait au clic, de bout en bout, et les 20 étapes du §39 s'y montrent, E18 compris.
4. Les noms accessibles de l'annexe A et le clavier de chaque fiche (§2.4) : frise, menus, fenêtres.
5. Deux comptes au choix : administrateur, et compte en lecture seule (boutons absents, REV-ST-3 (b)).
6. Un sélecteur de mots pour la question « Mot Étape » (⟦Statut⟧, « État », statu quo), pour que le propriétaire juge sur pièce.
7. Les deux variantes du Test A (avec et sans H-E19), chacune avec son compteur de gestes.
8. Relue par au moins une personne. C'est un signal, pas une recette.

**Elle ne doit pas :**
- être livrée, ni appeler le moteur ;
- servir de preuve qu'un lot est fait (§61, `CLAUDE.md`) ;
- contenir une règle métier présentée comme réelle ;
- contenir une règle Exempleville ou DSI (D-09, A7).

**Ce qu'elle apporte.** Avant le code, un avis sur les mots et la disposition, et une réponse plus facile à la question « Mot Étape ». Les e2e réutilisent ensuite les mêmes noms accessibles. Un essai humain sur la maquette est un signal, **pas** une recette (§45).

**Contrôle de cohérence (§59).** Il porte sur les quatre documents (B, C, D, E) **et** la maquette. Il doit passer avant le premier lot qui refond l'éditeur (SM-05, vague 1), et pas seulement avant SM-08.

---

## 10. Hypothèses du cahier (§50 : mineures, réversibles)

| Code | Hypothèse | Pourquoi elle est réversible |
|---|---|---|
| H-E1 | Le cahier est écrit avec l'option recommandée de la question « Mot Étape » : « Étape » = phase, ⟦Statut⟧ = état d'un élément. Aucune réponse n'est appliquée ; les libellés dépendants sont listés au §2.3.1. | Texte, mais réparti dans de nombreux fichiers (147 fichiers source citent « étape », tous sens confondus) : un lot de renommage est nécessaire après la réponse. |
| H-E2 | « Point de validation » pour la décision ; « jalon » reste pour la date prévue et l'onglet du projet jusqu'à la réponse « Mot Étape ». | Texte |
| H-E3 | Les progressions disent « Page ‹n› sur ‹m› » : assistant (« Page ‹n› sur 8 ») et création de projet (« Page 1 sur 2 » avec « Utiliser »). | Texte ; 8 fichiers d'essai citent « Étape ‹n› sur » |
| H-E4 | « Nouvelle version » propose la version mineure suivante, comme aujourd'hui ; 2.0 se choisit dans « Plus d'options ». | Comportement existant |
| H-E5 | Le nom court et le numéro de version passent derrière « Plus d'options » dans les fenêtres de création. | Disposition |
| H-E6 | « Adapter » liste les méthodes publiées de l'espace (fournies, de l'espace, importées) ; la bibliothèque reste « sur demande » (Q-STU-6 [D]) et les droits ne changent pas. | Aucun droit nouveau |
| H-E7 | Les 7 pages actuelles de l'assistant restent, derrière « Préciser davantage » ; sans elles, les réponses par défaut sont déduites des pages 5 et 6. | Rien n'est retiré |
| H-E8 | La liste des étapes de l'assistant est vide au départ ; l'exemple est un bouton (D-18 : aucun cycle imposé). | Disposition |
| H-E9 | Quitter une étape demande toujours une décision humaine ; un point de validation nomme cette décision et porte ses vérifications. C'est le comportement existant (`core/phases.ts:343-346`). | Comportement existant |
| H-E10 | La question de criticité créée par l'assistant est obligatoire à la création du projet ; une question non obligatoire utilisée par une règle est signalée « à vérifier ». | Choix de l'auteur ; avertissement seulement |
| H-E11 | « Retour au catalogue » devient « Retour aux méthodes ». | Texte ; 6 fichiers d'essai |
| H-E12 | Alt + flèche déplace une étape ; le glisser existe en plus, jamais seul ; aucune touche ne supprime. | Ajout |
| H-E13 | Dans l'éditeur, un document ou une réunion ajouté est « Facultatif » par défaut ; les documents de l'assistant sont obligatoires. | Valeur par défaut |
| H-E14 | À l'écran, un document attendu est « fourni », jamais « terminé » ; on affiche le nom du ⟦statut⟧ atteint. Aucun réglage par document : le sens de « fourni » suit la cible et attend la relecture du propriétaire (§11.3 b). | Texte ; aucune donnée ajoutée |
| H-E15 | Le logiciel s'appelle « Project OS » à l'écran. | Texte |
| H-E16 | « Annuler le retrait » d'une étape reste offert jusqu'à la modification suivante. | Disposition |
| H-E17 | Les problèmes de niveau « information » sont repliés. | Disposition |
| H-E18 | Les scénarios d'essai ne sont pas enregistrés dans la méthode. | Aucune donnée créée ; les enregistrer dans la définition toucherait le format (question « Format ») |
| H-E19 | La confirmation des points à vérifier passe dans le bouton final : la case disparaît, une phrase la remplace. **Change un comportement existant** (`DraftEditor.tsx:197-205`) ; à confirmer au moment A de SM-07. | Une case à remettre ; 2 fichiers e2e la cochent |
| H-E20 | Si un brouillon existe déjà, « Nouvelle version » propose d'abord de le reprendre. | Disposition |
| H-E21 | Numéro affiché sans le « .0 » final dans la vue simple (« 2.1 ») ; complet dans « Plus d'options », dans les noms accessibles et dans le fichier exporté. | Affichage |
| H-E22 | Changer une réponse qui commande une règle demande une confirmation qui liste ce qui change ; aucun droit nouveau. | Disposition |
| H-E23 | « Ne plus afficher » l'avis de nouvelle version est une préférence du compte, dans les préférences d'écran existantes (`ui_preferences`, portée `account`, D-114) ; rien n'est écrit dans le projet. | Préférence d'écran |
| H-E24 | « Fichier de méthode » remplace « pack » dans les fenêtres d'import et d'export de méthode. | Texte ; 3 fichiers d'essai citent « Importer un pack » |
| H-E25 | Règle de compte du Test A (§5) : actions principales, navigation et confirmation comptées à part ; seuil « moins de 10 » ; la preuve finale reste humaine. | Mesure d'appoint ; ce n'est pas le critère du propriétaire |
| H-E26 | « Restaurer » une version archivée est accompagné de la phrase « Restaurer la rend de nouveau proposée aux nouveaux projets ; pour repartir de son contenu, utilisez « Nouvelle version ». » | Texte |
| H-E27 | L'étape 16 du §39 compare les deux **projets** (E18), version comprise. | Écran en lecture seule ; aucune donnée |
| H-E28 | Au Studio, l'acte final s'appelle « Fin du projet » ; l'étape d'exemple de la Méthode Atelier s'appelle « Bilan ». | Texte et données d'exemple |
| H-E29 | Une carte de la galerie agit sur la dernière version publiée ; les actions sur une version précise passent par la page de la méthode (E12) et par le tableau (« Plus d'options ») ; les noms accessibles gardent la version complète. | Disposition ; 21 fichiers e2e nomment un bouton versionné |
| H-E30 | L'état d'une version est toujours qualifié (« ⟦État de la version⟧ ») pour ne pas se confondre avec le ⟦statut⟧ d'un élément. | Texte |

---

## 11. Points ouverts, questions déjà posées, règles à faire relire, fonctions à porter

### 11.1 Questions déjà posées, dont dépendent ces écrans (non reposées ici)

| Question | Écrans touchés | Ce que montre la maquette en attendant |
|---|---|---|
| « Mot Étape » (étape B) | tous ; E03, E05, E13, E14 surtout | Option recommandée, marquée ⟦…⟧ ; sélecteur de mots dans la maquette (§9) |
| « Archiver » au Studio (étape B, ou application de D-64 (1)) | E01, E05, E10, E12 | « Archiver ce brouillon », restaurable (H-A3 de la cible) ; rubrique « Brouillons archivés » |
| « Migration » (étape B = Q-ARC-3) | E16 | Garde temporaire P1 (SM-02), à élargir aux trois cas relevés |
| « Format » (Q-ARC-1) | E03 pages 2 et 5 à 8 ; E06 ; E08 ; E17 | Écrans dessinés ; ils ne se construisent qu'après SM-08 |
| « Validations » (Q-ARC-2) | E03 p. 4 et 5, E06 (importance), E14 | Phrases provisoires, « Bloquant » par défaut ; et les trois règles du §11.3, à y rattacher |
| « Méthode DSI » (Q-ARC-4) et source A7 | E01 (méthode proposée), E08 (modèles DSI) | Aucun contenu DSI ; `builtin.simple` reste la méthode proposée |
| « Rétroactif » (Q-ARC-5) | E14, E16 | Les décisions passées ne changent pas ; l'affichage d'une obligation tardive attend |
| « Durées » (Q-PLAN-2) | E06 (durée indicative) | Texte actuel, en jours calendaires |
| « Livraison » (Q-PLAN-1) | — | — |

**Droits à l'écran** : [D] REV-ST-3 (b), « boutons absents sans droit », s'applique (§2.4). RC-2 ne change pas cette règle. Ce n'est plus un point ouvert du cahier.

### 11.2 Aucune question nouvelle

Chaque choix de ce cahier est un texte, une disposition ou une valeur par défaut, réversible et sans perte (§10). H-E19 change un comportement existant, mais sans perte ni règle métier ; elle est soumise à SM-07. Aucun choix ne touche :
- le format de données. Le réglage « Compte comme fourni quand », qui en ajoutait un, est **retiré** (E06). Les objets dessinés (documents, réunions, points, criticité, règles, catégories, couleur, `appliesTo`) sont ceux de l'esquisse v2 de la cible (§4.4) ;
- une migration destructive ;
- l'architecture. La création du projet « en une fois » (E13) en dépend, mais le cahier ne la tranche pas ;
- une licence ;
- une fonction existante, qui serait supprimée ;
- une règle métier du moteur. Celles qui restent ouvertes sont listées au §11.3, sans être tranchées.

### 11.3 Règles métier que le cahier ne tranche pas (à faire relire par le propriétaire, avec la question « Validations »)

Le moteur recalcule ces règles à chaque lecture. Une fois une version v2 publiée, les changer modifierait en silence les projets existants (§23). Elles doivent donc être relues **avant** le lot de contrat SM-08, et rattachées à la question « Validations » (Q-ARC-2) de l'étape C (voir « notes »).

- **(a) Document obligatoire dans une étape sans point de validation nommé** (E03 p. 5, E06). La cible ajoute une vérification implicite à la sortie de l'étape (§4.4). Que fait-elle ?
  - Option A : elle rappelle « à vérifier » sans bloquer.
  - Option B : elle bloque, comme un point « bloquant ».
  - Dans les deux cas, l'assistant propose de nommer la décision (« Donner un nom à cette décision », [P]).
- **(b) Sens de « fourni »**. Proposition [P], alignée sur la cible (§4.4, « dans un état terminé ») et sur D-66 :
  - un document attendu est fourni quand un élément rattaché (`items.method_element`) est dans un ⟦statut⟧ de catégorie « fait » (`done`) de sa sorte ;
  - jamais par la case « Terminé » du tableau (D-66 (2), D-65), ni par une Règle automatique ;
  - une sorte sans ⟦statuts⟧ est refusée (E09, bloquant) ;
  - un élément « Annulé » (`cancelled`) ne fournit pas. Les prérequis de `builtin.phases` acceptent pourtant « validés ou abandonnés » (`phases-1.3.0.ts:271-283`) : le choix est au propriétaire ;
  - un élément à la corbeille ne compte pas, comme aujourd'hui (`items.list` ne lit que `deleted_at IS NULL`, `core/items.ts:131`) [V lu].
- **(c) Élément archivé au tableau**. Proposition [P] : l'archivage d'une carte ne change pas « fourni ». C'est cohérent avec D-66 (le tableau ne fait ni avancer ni reculer le projet) et avec les prérequis d'aujourd'hui : l'archive d'une carte est rangée par le module des tableaux (`boards/migrations.ts:164`), et l'élément reste lu par `items.list` [V lu].

### 11.4 Fonctions dessinées et lot qui doit les porter

Le plan doit inscrire chaque ligne dans le « À faire » et les critères du lot nommé, ou la retirer du cahier (voir « notes »).

| Fonction | Écran | Lot | Dans le plan aujourd'hui |
|---|---|---|---|
| Recherche d'une méthode | E01 | SM-09 | absente |
| Actions par version, noms accessibles avec la version complète | E01, E12 | SM-09 | absentes ; 21 e2e concernés |
| Boutons absents sans droit (REV-ST-3 (b)), dont « Publier… » dans l'éditeur | E01, E05, E10, E12 | SM-09, SM-07 | SM-09 tranche par H-P7, sans citer REV-ST-3 (b) |
| « Préciser davantage », « Page ‹n› sur 8 », « Créer et essayer ma méthode » | E03 | SM-20 | absents ; critère 2 de SM-20 contraire |
| « Annuler le retrait » | E07 | SM-05 | absent |
| Extension de « Dupliquer » et des impacts d'un retrait aux points, documents, réunions et règles | E07 | SM-10, SM-13, SM-15, SM-17 | absente |
| Couleur d'une étape | E06 | SM-10 | absente |
| « Pour information » interdit en fin d'étape, à l'écran | E06 | SM-10 | contrôle au contrat seulement (SM-08) |
| Catégories de documents (gestion et affichage) | E05, E06 | SM-13 | absente |
| Modèle de document d'un document attendu | E06, E17 | SM-13 + module Documents (passage P-6) | renvoyé en [O] |
| Deux pages, « Créer le projet » déplacé, création en une fois | E13 | SM-13 | présente, mais les réunions de départ traversent le module des réunions |
| Aperçu des obligations avant que le projet existe | E13 | SM-17 (fonction pure sur les réponses saisies) | absent |
| Confirmation d'un changement de réponse | E14 | SM-17 | absente |
| Compte « fournis » calculé après le filtrage des droits | E14 | SM-13 | le critère 7 ne vise que la liste |
| Essai : la case « Terminé » et les Règles automatiques n'ont aucun effet sur un document attendu | E14 | SM-13 | absent |
| Journal : anciens résumés (« dépréciée », « Jalon « … » ») | E12, E14 | SM-06, SM-10 | absent |
| Brouillons archivés (rubrique) | E12 | SM-06 | critère sans écran, dessiné ici |
| Avis « Nouvelle version disponible » et préférence du compte | E15 | SM-21 | présent (avis) |
| Comparer deux projets | E18 | SM-21 | absent (PLAN §9, ligne 16) |
| Aucun JSON à l'écran, mode expert compris | E05 | SM-22 | absent |
| Confirmation des points à vérifier dans le bouton | E11 | SM-07 | à décider |
| « Fin du projet » au Studio, étape d'exemple « Bilan » | E05 | SM-05 | — |
| Essai de mots étendu aux écrans du projet | E10, E14, E16, E18 | SM-17 | le critère 9 ne vise que le Studio |
| Renommage selon la réponse « Mot Étape » | tous | lot dédié (SM-27 [P]) | absent ; H-P4 (« une seule constante ») est faux |
| Maquette | — | SM-00c [P] | absente |
| Conditions d'entrée d'une étape ; « Rétablir l'étape … de la version 1.0 » | — | à reporter avec leur raison, ou un lot | absents |

### 11.5 Points ouverts [O]

- D-60 (14) : « Utilisée par ‹n› projets » (E01, E12), les nombres « fournis » (E14) et les explications « parce que… » (E14, E18). Les essais restent à écrire (SM-03, SM-13, SM-17).
- Fenêtre de décision d'une étape **sans** point de validation nommé (E14) : ses mots attendent la réponse « Validations ».
- Seuil d'une « étape très chargée » (E09) : à calibrer sur le jeu du §33 (SM-19).
- Borne du nombre d'étapes (E03 p. 3) : suit le recalcul des bornes de la cible §4.8.
- Création du projet en une fois (E13) : mécanisme pour les réunions de départ, à fixer par la cible (§8) et SM-13.
- Sens du lien méthode ↔ modèle de document (E06, E17) : à fixer par la cible.
- Brouillon archivé : numérotation proposée (E12) et retour arrière technique de l'assistant (E03), à régler par SM-06.
- Mesures d'écran (§33) : aucune n'est faite. Les seuils du plan §3.6 s'appliqueront aux écrans E01, E05, E10 et E13.
- Aucun de ces écrans n'a été vu par une personne, ni essayé sous Windows (D-62).

---

## Annexe A — Noms accessibles à viser par les e2e [P]

| Écran | Rôle et nom |
|---|---|
| E01 | `button « Adapter une méthode existante (recommandé) »`, `button « Créer avec un assistant »`, `button « Importer un fichier »`, `button « Créer une méthode vide »`, `group « ‹nom de la méthode› »`, `button « Utiliser « ‹nom› » »`, `button « Copier « ‹nom› » v‹version complète› »`, `button « Plus d’actions pour « ‹nom› » »` ; attribut `data-method` gardé |
| E03 | `dialog « Créer ma méthode »`, `textbox « Nom de la méthode »`, `textbox « Vos étapes, une par ligne »`, `checkbox « L’étape « ‹nom› » se termine par un point de validation »`, `button « Préciser davantage… »`, `button « Créer et essayer ma méthode »` |
| E05 | `list « Étapes de la méthode »`, `button « Étape ‹n› sur ‹m› : ‹nom›… »`, `button « + Ajouter une étape »`, `button « Fin du projet »`, `button « Problèmes de la méthode : ‹x› bloquant, ‹y› à vérifier »` ; onglets du mode expert inchangés (`tab « Types d’éléments »`…, `tab « ⟦Statuts⟧ »`) |
| E06 | `heading « Étape ‹n› sur ‹m› : ‹nom› »`, `button « + Ajouter un document »`, `button « + Ajouter un point de validation »`, `button « + Ajouter une réunion »`, `button « Retirer l’étape « ‹nom› »… »`, `radio « Pour information »` (désactivé en fin d'étape, avec sa raison) |
| E08 | `heading « Règles de la méthode »`, `combobox « Question de la condition 1 »`, `combobox « Effet 1 »`, `status` (« En clair : … ») |
| E09 | `dialog « Vérifier la méthode »`, `button « Aller à la règle »`… |
| E10 | `dialog « Essayer ma méthode »`, `checkbox « Comparer deux scénarios »`, `combobox « Criticité du projet, scénario A »` |
| E11 | `dialog « Publier « ‹nom› » version ‹v› »`, `textbox « Note de version (facultatif) »`, `button « Publier définitivement la version ‹v› »` (existant) |
| E12 | `button « Nouvelle version »`, `radio « 2.1 (actuelle) »`, `button « Restaurer la version ‹v› »`, `button « Restaurer le brouillon ‹v› »`, `button « Comparer deux versions… »` |
| E13 | `dialog « Nouveau projet — informations »`, `status` (« Ce que la méthode demandera pour ce projet »), `button « Continuer »`, `button « Créer le projet »` |
| E15 | `region « Nouvelle version de la méthode »`, `button « Examiner la migration vers ‹v› »` (existant), `button « Comparer avec un autre projet… »` |
| E16 | `dialog « Migration vers la version ‹v› »`, `list « Ce qui change dans la méthode »`, `button « Migrer vers la version ‹v› »` (existant) |
| E17 | `dialog « Importer un fichier de méthode »`, `button « Choisir un fichier… »`, `button « Importer »` |
| E18 | `dialog « Comparer deux projets »`, `combobox « Premier projet »`, `combobox « Second projet »` |

## Annexe B — Provenance

**Relu dans le code en rédigeant [V]**, à la tête `eecede93` :
- `docs/studio/MISSION_STUDIO.md` : §1 à §4, §7, §13 à §27, §31, §32, §39, §48 à §50, §59 à §63.
- `docs/DECISIONS.md` : lignes 72 à 74 (D-64 à D-66), 81 (D-73), 122 (D-114), 141 à 143 (D-133 à D-135), 352 à 358 (Q-STU-1 à Q-STU-7).
- `docs/revue/REVUE_2026-10-20.md:145-149` (REV-ST-1 à REV-ST-3) ; `docs/revue/RECADRAGE_2026-10-25.md:12-20` (RC-1 à RC-7).
- `docs/ergonomie/GLOSSAIRE_METHODES.md` : en entier, dont `:12`, `:19`, `:39`.
- Écrans du Studio :
  - `src/renderer/features/studio/StudioPage.tsx` (en entier), `mots-methodes.ts` (en entier), `labels.ts` (en entier, 67 lignes), `CreateDialogs.tsx` (en entier, 122 lignes), `index.tsx` ;
  - `DraftEditor.tsx:36-52`, `:100-220`, `:255-275`, `:325-340`, `:495-590` ; `guided-flow.ts` (en entier) ;
  - `CreateMethodWizard.tsx:117-128`, `:440-629` ;
  - `ViewsPhasesEditor.tsx:260-397`, `MilestoneEditor.tsx:1-60`, `:230-331`, `ConditionsEditor.tsx:140-280` ;
  - `trial-view.ts` (en entier), `TrialPanel.tsx:300-375`, `SimulationPanel.tsx:1-48`, `ModulesEditor.tsx:186-194` ;
  - `PackDialogs.tsx:18-288` ; `LibraryDialog.tsx:1-30`, `:80-114`, `:155-188`.
- Noyau du Studio : `src/core/studio/simulation.ts:1-70`, `trial.ts:1-30`, `guided.ts:40-92`, `:221-299`, `:557-565`, `:640-648`, `:711-716`, `milestone-editing.ts:115-135`, `workflow-models.ts:1-30`, `starter-items.ts:160-235`.
- Moteur et dorsal : `src/core/domain/workflow.ts:61` ; `src/core/domain/automation-rules.ts:305-322` ; `src/core/domain/automation-rule-text.ts:34` ; `src/core/domain/phases.ts:48` ; `src/core/contracts/method.ts:505-512` ; `src/backend/modules/core/phases.ts:120-140`, `:300-395`, `:401-426` ; `src/backend/modules/core/methods.ts:20`, `:52`, `:73-83`, `:225-300`, `:457-495` ; `src/backend/modules/core/items.ts:131` ; `src/backend/modules/access/service.ts:1400-1414` ; `src/backend/modules/documents/service.ts:790-822` ; `src/backend/modules/documents/migrations.ts:11-24` ; `src/backend/modules/boards/migrations.ts:164` ; `src/backend/modules/ui/index.ts:64`.
- Méthodes fournies : `builtin/phases-1.3.0.ts` (libellés des phases, `:270-292`) ; versions de `builtin/simple-*.ts`.
- Écrans des projets : `NewProjectWizard.tsx:20-35`, `:80-180`, `:290-460` ; `MigrationPanel.tsx:90-396` ; `PhasesTab.tsx:15-60`, `:370-435` ; `ProjectSheet.tsx:95-112` ; `ItemEditor.tsx:400-425` ; `ClosurePanel.tsx:20-125` ; `CockpitView.tsx:110-120`, `:270-295` ; `history-text.ts:95-118`, `:175-185` ; `method-choices.ts` ; `projectNavAdapter.ts:142` ; `views/kanban-rules-messages.ts:1-45` ; `views/kanban-columns-messages.ts:10-45` ; `views/KanbanCard.tsx:40-60` ; `portfolio/IndicatorsPanel.tsx:85-95`, `:340-346`.
- Composants : `src/renderer/components/ui.tsx:124-230`, `:275-323` ; `Menu.tsx:1-10`.

**Exécuté (lecture seule)**
- `git rev-parse --short HEAD` → `eecede93` ; `git branch --show-current` → `claude/scr-integration`.
- `git diff --stat 2b7d6f00 HEAD` sur les fichiers d'écran relus → vide.
- `git branch -a` et `git grep` sur toutes les références distantes : aucune maquette, aucun `STUDIO_PARCOURS` hors de `docs/DECISIONS.md` de deux branches.
- `wc -l` : `CreateDialogs.tsx` 122, `labels.ts` 67, `DraftEditor.tsx` 715, `StudioPage.tsx` 361, `mots-methodes.ts` 64, `NewProjectWizard.tsx` 482, `ConditionsEditor.tsx` 280, `ui.tsx` 461.
- `grep -rli "étape"` : `src` 147 fichiers (renderer 70, core 46, backend 30) ; `tests` 397 (e2e 42, unit-web 87) ; `docs/guide` 10.
- Décomptes d'essais de l'annexe C (`grep -rl` sur `tests` et `tests/e2e`).
- **Sonde** `/tmp/claude-0/-home-user-project-os-desktop/e9dd576e-a829-543a-98e2-9dc0c5d3b861/scratchpad/studio-phase0/parcours/assistant-alertes.test.ts`, avec la configuration `…/studio-phase0/vitest.parcours.config.mjs`, lancée depuis le dépôt avec `TMPDIR=…/studio-phase0/tmp-relance`. Elle construit le brouillon de l'assistant actuel (`buildGuidedDraft`) pour trois jeux de réponses (« Des actions » ; plus « Des documents » ; plus « Des réunions » ; vues Liste et Kanban), puis le valide et lance `simulateMethod`. **Valeurs relevées** : validation `ok: true`, **0 alerte, 0 information**, `phases: 0` dans les trois cas. La sonde n'a pas d'assertion qui porte sur ces valeurs : seules les valeurs relevées comptent.
- `git status --porcelain` → les deux fiches non suivies préexistantes, rien d'autre, avant et après ; `node_modules/.vite` inchangé (date de modification identique).

**Non exécuté.** Aucun essai du dépôt, aucune construction, aucun lancement de l'application. Le compte « aujourd'hui » du Test A (§5) est fait sur le code, pas mesuré à l'écran. La maquette n'est pas produite.

## Annexe C — Essais existants que ce cahier touche [V exécuté, `eecede93`]

**e2e qui ouvrent la rubrique « Méthodes » par l'écran : 31 fichiers.** `a1-menu-simple`, `audit-unsaved-forms`, `b2-modeles-champs`, `corr-audit-47-kanban`, `dashboard`, `e-methode-assistant`, `e-methode-essai`, `extension-origin`, `klibre-kanban-colonnes`, `m1-mots-refus`, `method-deprecation`, `milestone-suggestion`, `packs`, `phase-roles`, `pil-champ-personne`, `project-form`, `stu-bibliotheque`, `stu-brouillon-conflit`, `stu-depart`, `stu-export-anonyme`, `stu-jalons`, `stu-migration-copie`, `stu-partage-import`, `studio-2`, `studio-garde-sortie`, `studio`, `transition-scope`, `ux-gains-rapides`, `ux-personnalisation`, `view-columns`, `workflow-models`. S'y ajoute `migration`, par le projet.

**e2e qui cliquent un onglet de l'éditeur : 14 fichiers.** Ils sont touchés par SM-05 (onglets derrière « Plus d'options ») et, pour « Étapes », par le renommage.

| Fichier | Onglets cliqués | Parmi les 15 e2e du Studio ? |
|---|---|---|
| `studio` | Étapes, Types d’éléments, Simulation, Phases, Vues | oui |
| `studio-2` | Types d’éléments, Modules, Général | oui |
| `e-methode-assistant` | Types d’éléments, Vues, Simulation | oui |
| `packs` | Types d’éléments, Étapes, Vues | oui |
| `stu-jalons` | Phases, Simulation | oui |
| `stu-depart` | Modules | oui |
| `workflow-models` | Étapes, Types d’éléments | **non** |
| `transition-scope` | Simulation, Étapes | **non** |
| `milestone-suggestion` | Phases | **non** |
| `phase-roles` | Phases | **non** |
| `pil-champ-personne` | Phases, Types d’éléments | **non** |
| `project-form` | Champs du projet | **non** |
| `view-columns` | Vues | **non** |
| `dashboard` | Tableau de bord (onglet de l'éditeur, `:36`) | **non** |

**e2e qui nomment un bouton d'une ligne du catalogue avec sa version exacte : 21 fichiers** (touchés par SM-09, H-E29). Huit copient « Méthode simple » v1.3.0, plus ancienne que la dernière (1.6.0) : `studio`, `studio-garde-sortie`, `stu-jalons`, `stu-migration-copie`, `ux-gains-rapides`, `project-form`, `stu-brouillon-conflit`, `dashboard`.

**Textes appelés à changer** (fichiers de `tests/` qui les citent ; entre parenthèses, dont e2e) :

| Texte | Fichiers |
|---|---|
| « Retour au catalogue » | 6 (5) |
| « Abandonner » | 15 (6) |
| « Étape ‹n› sur » | 8 (4) |
| « Importer un pack » | 3 (3) |
| « Lire le pack » | 3 (3) |
| « Déprécier » | 1 (1) |
| « Dépréciée » | 3 (2) |
| « Remettre en service » | 3 (2) |
| « mettre de côté » | 7 (3), dont des essais des Règles automatiques (autre sens, non touchés) |
| « Créer ma méthode » | 3 (1) |
| « Nouvelle méthode » | 6 (5) |
| « Décider le jalon » | 5 (4) |
| « Phases et jalons » | 12 (9) |
| « Jalon de clôture » | 1 (1) |
| « J’ai pris connaissance » (case de H-E19) | 2 (2) |
| « Publier définitivement » | 15 e2e (inchangé) |
| onglet « Étapes » (renommage ⟦Statuts⟧) | 4 e2e |

La non-régression d'un lot d'écran du Studio porte donc sur ces fichiers, pas seulement sur les 15 e2e qui portent le nom du Studio. Chaque lot doit déclarer ceux qu'il adapte (voir « notes »).
