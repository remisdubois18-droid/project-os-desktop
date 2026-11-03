> **Version 1 (2026-11-03), après la passe de mise en cohérence de la Phase 0.** Contrôle final : **cohérence partielle** — 3 points bloquants restaient (questions différentes d'un document à l'autre, règle du relais non posée, nombres de l'exemple E09) ; les deux premiers sont réglés par la liste FINALE des 8 questions de `docs/studio/phase0/COHERENCE_V1.md`, qui prime sur les questions citées ici ; le troisième et 21 points non bloquants sont à corriger par le lot SM-01 avant tout lot de code qui en dépend. Repères : I-xx, E-xx, AR-xx et ARB-I-xx, ARB-E-xx, ARB-R-xx désignent les mêmes repères de l'arbitrage (`docs/studio/phase0/ARBITRAGE.md`) ; « R-xx » seul : réponse du propriétaire du registre.

# Parcours utilisateur du Studio de méthodes

- **Statut** : canonique ; remplace le brouillon v0 (`docs/studio/brouillons-phase0/STUDIO_PARCOURS.md`). **Base `ab4c4d64`**, relue à `e70d7d68`, qui n'ajoute que CORR-T12-REPRISE (intégré et clos, D-138), sans fichier cité ici [V exécuté, `git diff --stat`].
- **Repères** : I-xx, E-xx et AR-xx renvoient à l'arbitrage de la Phase 0 (décisions, glossaire, 8 questions, choix d'ORCH, maquette), que SM-01 range dans `docs/studio/phase0/ARBITRAGE.md` [P]. AR-xx s'écrivait R-xx, numéros des réponses du propriétaire (`DECISIONS.md:20`, `:26`).
- **Étape E du §59** = ce cahier + la maquette `docs/studio/maquette/index.html` (SM-03). Une maquette existe hors du dépôt (dossier de session, `studio-maquette/studio-maquette.html`, 193 685 octets) [V exécuté, `ls`] ; sa relecture la refuse en l'état. Restent : la corriger selon ce cahier, la ranger, la faire relire par une personne, le contrôle de cohérence de SM-01. Étape E : **PARTIELLE**. Une maquette ne clôt aucun cas d'usage (§61) ; rien ici n'est construit.
- **Légende** : [D] décision du propriétaire · [V] vérifié, lu ou exécuté · [H] hypothèse · [P] proposition, choix ou lecture d'ORCH, réversible, jamais une décision du propriétaire · [O] point ouvert. Écran : EXISTE, ÉTENDU, NEUF.
- **Lots** (ancienne numérotation) : SM-02 et SM-03 (ex 00b, 00c), SM-04 (ex 01), SM-06 (ex 02), SM-07 et SM-08 (ex 03 a, 03 b), SM-09 (ex 05), SM-10 (ex 07), SM-11 (ex 06), SM-12 (ex 09), SM-13 (ex 08), SM-14 à SM-18 (ex 10 à 14), SM-19 (ex 13b), SM-20 (ex 15), SM-22 à SM-26 (ex 17 à 21), SM-27 (ex 27), SM-29 et SM-30 (ex 22, 23), SM-31 (ex 24a), SM-32 (ex 24), SM-33 (ex 26). 34 lots, 709 à 1 191 $ [H] (675 à 1 123 $ sans la DSI) ; chemin critique 385 à 629 $ par le noyau, 394 à 629 $ par la maquette et la frise.

## 1. Conventions

- **Textes exacts.** Le texte entre « » est celui de l'écran, au signe près ; les e2e le comparent. Apostrophe `’` ; `‹…›` : valeur remplie ; jamais « (s) » (« 1 point à vérifier », « 2 points à vérifier ») ; « Project OS ». Un renvoi à une question du propriétaire va en « Note de revue » dans la maquette, jamais dans un texte du logiciel.
- **Versions.** « 1.0 » abrège ‹v› ; le logiciel affiche « 1.0.0 » (`DraftEditor.tsx:166`, `StudioPage.tsx:57`) [V], et l'e2e compare ‹v› affiché. [O] SM-01 tranche avant SM-10 et SM-11 : version entière dans les textes, ou un lot qui raccourcit l'affichage et adapte ses specs. La maquette écrit toutes les versions de la même façon.
- **Mots.** Ceux du glossaire ; jusqu'à SM-27, le logiciel dit « Phase » (grande étape) et « Étapes » (états d'une carte) (AR-07). Interdits (§2, §4) : node, edge, trigger, workflow, state machine, rollback, schema, payload, hook, expression, handler, JSON, API, identifiant technique, syntaxe. Ni règle DSI ou Exempleville, ni « Expression du besoin ».
- **Choix d'ORCH à annoncer** [P] : « règle de la méthode », jamais « règle » seul (Règles automatiques du Kanban), là où la mission dit « Règle » (§4) et « ~ 3 règles modifiées » (§25) ; « document » pour « livrable » ; étape d'exemple « Bilan », pas « Validation → Clôture » (§16). « Modèle de règle » est admis.
- **Droits.** [D] REV-ST-2 : « Réglable, par défaut selon les recommandations » (`DECISIONS.md:446`) ; répartition par défaut, lecture de la coordination [P] : tout le monde voit, le responsable modifie, l'administrateur publie, archive et importe. [D] REV-ST-3 (b) : sans droit, bouton absent, jamais grisé ; un réglage s'affiche en texte. [D] D-31 : tout compte actif crée un projet (`catalog.ts:198`) [V]. [O] RC-16 et RC-2 peuvent changer ces droits. Un bouton désactivé dit sa raison (un bloquant).
- **Clavier** [V] : `Modal` (`ui.tsx:138-185`) garde Tab dans la fenêtre ; Échap ferme et rend le focus ; frise et onglets suivent `useTabNav` (`ui.tsx:294`) ; annonces dans `role="status"`. Une erreur met le focus sur le champ ; aucune touche ne supprime.
- **Écran** (§31, §32) : icône + mot, jamais la couleur seule. À 1024×640 : frise verticale, panneau dessous, une colonne, sans défilement horizontal [P]. Chaque lot d'écran a le critère « clavier seul et 1024×640 » ; SM-29 essaie aussi 1366×768 et 1920×1080 (E-09).
- **Maquette** [P] : fichier statique sans réseau, ni construit ni livré ; dans le dépôt avec `<!doctype html>` et `<meta charset="utf-8">`, la page privée en étant une copie sans enveloppe. 18 écrans (E01b dans E01). Partout : « Aller au contenu » ; bandeau « Maquette : rien n’est enregistré. Ce n’est pas le logiciel. » ; « Compte : Administrateur | Lecture seule » ; « Mot des cartes : Statut | État » ; compteur du Test A (§5) ; fil « Parcours §60 », replié. L'élément choisi porte un mot ou une coche. Une fonction gardée (D-133) est une entrée « Dans le logiciel : inchangé ». Les contrôles sont ceux de SM-24 tels qu'écrits, sans situation cachée.
- **Glossaire, extrait (I-20).** Étape : grande étape. Statut (Q-MOT) : état d'une carte, jamais « Avancement ». Point de validation, jamais « Jalon ». Fourni (I-09), jamais « terminé ». Archiver, Restaurer, jamais « Déprécier » ni « Remettre en service ». Modèle, Fichier de méthode, Criticité du projet : toujours qualifiés.

## 2. Données d'exemple

Sans règle ni domaine d'une organisation réelle.

- **Méthode Atelier 1.0** (méthode de l'espace).
  - Questions : « Criticité du projet » (Standard, Élevée, Critique ; aucun niveau imposé) ; « Le projet contient des données personnelles » (Oui, Non) ; « Fournisseur externe » (Oui, Non).
  - 4 étapes : Demande → Étude → Réalisation → Bilan. 2 points de validation, sorties de leur étape : « Validation de l’étude » (Étude), « Recette prononcée » (Réalisation) ; Demande et Bilan n'en ont pas.
  - 6 documents. Demande : « Fiche de demande » (obligatoire). Étude : « Dossier d’étude » (obligatoire, demandé pour « Validation de l’étude »), « Planning » et « Analyse des données personnelles » (facultatifs). Réalisation : « Procès-verbal de recette » (obligatoire, demandé pour « Recette prononcée »). Bilan : « Bilan du projet » (obligatoire). Aucun modèle de document : un modèle ne s'associe qu'à une méthode déjà publiée (`documents/service.ts:795-797`, `:1006-1007`) [V].
  - 2 réunions facultatives : « Réunion de lancement » (Demande), « Réunion de bilan » (Bilan).
  - 3 règles de la méthode : « Données personnelles » (données personnelles Oui : « Analyse des données personnelles » devient obligatoire) ; « Criticité élevée » (criticité au moins Élevée : « Réunion de bilan » devient obligatoire) ; « Lancement si fournisseur » (fournisseur externe Oui : « Réunion de lancement » devient obligatoire). Le §39 en demande 2 ; la troisième vient d'un modèle.
  - **Erreur à corriger** (§39, étape 8) : dans le brouillon, « Recette prononcée » a été retiré puis recréé ; le « Procès-verbal de recette » cite encore l'ancien point (un point recréé a un identifiant neuf).
- **Version 1.1** : + « Fiche de risques » (Étude) et « Guide utilisateur » (Bilan), facultatifs ; − « Réunion de bilan » ; ~ « Criticité élevée » rend obligatoire « Fiche de risques » ; ~ « Données personnelles » ajoute « ou la criticité est Critique » ; ~ « Lancement si fournisseur » ajoute « et la criticité est au moins Élevée » ; ~ « Validation de l’étude » : exception justifiée permise.
- **Projet A** : créé en 1.0 ; Élevée, données personnelles Oui, fournisseur Non ; Demande passée le 4 novembre, Étude en cours. **Projet B** : créé en 1.1 ; Standard, Non, Oui ; Demande en cours.
- **Méthode Chantiers** (E12) : 2.0 et 2.1 publiées ; brouillon 2.2 ; 1.0 archivée le 3 mars par Paul, motif « remplacée par 2.0 » ; brouillon 2.3 archivé.

## 3. Carte du parcours

**§60** (15 points, 14 flèches, suivis dans l'ordre par le fil de la maquette) : Studio (E01) → Nouvelle méthode (E01b, puis E02, E03, E04 ou E17) → étapes (E03 p. 2, E05) → validations (p. 3, E06) → documents (p. 4, E06) → réunions (p. 5, E06) → éventuellement règles (p. 7, E08) → Essayer (E10) → Corriger (E09) → Publier (E11) → Créer un projet (E13) → Faire évoluer (E12, E05) → Nouvelle version (E11, « Ce qui change ») → Anciens projets conservés (E15) → Migrer volontairement (E16).

**§39** (rejoué en entier par `tests/e2e/sm30-recette-principale.spec.ts`, SM-30) :

| # | Étape du §39 | Écran | Lots | Essai du lot |
|---|---|---|---|---|
| 1 | Créer une méthode | E01b → E03 | SM-12, SM-25 | e-methode-assistant |
| 2 | 4 étapes | E03 p. 2, E05 | SM-25, SM-09 | liste SM-02 |
| 3 | 2 points de validation | E03 p. 3, E06 | SM-14 | stu-jalons |
| 4 | 6 livrables | E03 p. 4, E06 | SM-17 | sm17-* |
| 5 | 2 réunions | E03 p. 5, E06 | SM-20 | sm20-* |
| 6 | 2 règles | E08 | SM-22 | sm22-* |
| 7 | Tester | E10 | SM-23 | e-methode-essai |
| 8 | Corriger une erreur (§2) | E09 | SM-10, SM-24 | studio-2, sm24-* |
| 9 | Publier la version 1 | E11 | SM-10 | packs, transition-scope |
| 10 | Créer un projet | E13 | SM-12, SM-17 | stu-depart |
| 11 | Utiliser le projet | E14 | SM-14, SM-17, SM-20 | phases |
| 12 | Modifier la méthode | E12 → E05 | SM-11 | studio, method-deprecation |
| 13 | Publier la version 2 | E11 | SM-16 | sm16-* |
| 14 | Le projet A reste en 1.0 | E15 | existant [V] `studio.test.ts:220` | sm30-chaine-studio-projet |
| 15 | Projet B en 1.1 | E13 | existant | idem |
| 16 | Comparer les deux projets (AR-14) | E18 | SM-26, SM-16 | sm26-* |
| 17 | Proposer une migration | E15 | SM-26 | migration |
| 18 | Afficher les impacts | E16 | SM-26, garde SM-06 | migration, sm06-* |
| 19 | Migrer volontairement | E16 | SM-26 | migration, stu-migration-copie |
| 20 | Aucune donnée perdue | E16, retour | SM-06 (M1), SM-26 | sm06-*, sm02-impasses |

## 4. Les écrans

### E01 — Galerie de méthodes · §13 · SM-12 · ÉTENDU

```
Méthodes
[bandeau « Créer une méthode » : E01b]
Fournies avec Project OS (4)  [carte] [carte] [carte] [carte]
Méthodes de l’espace (1)  [Méthode Atelier]
▸ Archivées (1)
Méthodes prêtes à l’emploi : à ajouter si vous le souhaitez
▸ Plus d’options
```
- **Textes.** Titre « Méthodes ». « Une méthode décrit les étapes, les points de validation, les documents et les réunions de vos projets. Une version publiée ne change plus : chaque projet garde la sienne. » Section « Importées », masquée si vide. Carte : « Publiée · version 1.0 · Brouillon 1.1 en cours · 4 étapes : Demande → Étude → Réalisation → Bilan · 2 points de validation · 6 documents · 2 réunions · Utilisée par 1 projet », nombre sans la corbeille (SM-07) ni les projets non lus (SM-08, I-17).
- **Actions.** [Utiliser] → E13 ; [Ouvrir] → E12 ; [Copier] → E02 ; [Plus ▾] : « Nouvelle version », « Exporter » (E17), « Archiver… » (E12). Le nom accessible porte la version : « Archiver la version 1.0 de « Méthode Atelier » » (SM-12, SM-11). Lecture seule : [Ouvrir] et [Utiliser] (D-31).
- **Plus d'options.** Le tableau actuel de toutes les versions, gardé (D-133) ; sa colonne « Statut » devient « État » si Q-MOT retient « Statut ».
- **Existe** [V] : tableau (`StudioPage.tsx:280-355`), colonne « Statut » (:286), nombre de projets (:318), actions nommées avec la version (:322-344). **Neuf** : cartes, sections, [Utiliser]. **Essais** : studio, stu-bibliotheque, packs, stu-export-anonyme, method-deprecation.

**E01b — Quatre chemins (§14).** Bandeau « Créer une méthode », quatre cartes dans cet ordre : « Adapter une méthode existante (recommandé) — Partez d’une méthode proche de la vôtre ; l’originale ne change pas. » → E02 ; « Créer avec un assistant — Quelques questions simples, puis un brouillon à essayer. » → E03 (1 action du Test A) ; « Importer un fichier — Une méthode exportée depuis Project OS. » → E17 ; « Créer une méthode vide — Pour les personnes habituées. » → E04. Sans droit de créer un brouillon, seule « Importer un fichier » peut rester, pour un compte qui a « Importer un pack de méthode » (`studio.importPack`, `catalog.ts:275`, E17) ; le compte « Lecture seule » de la maquette n'a aucun de ces droits : bandeau absent. Existe [V] : « Trois façons de commencer » et quatre boutons (`StudioPage.tsx:260-272`).

### E02 — Adapter une méthode existante · §14 · SM-12 · ÉTENDU

```
Adapter une méthode existante
Partir de : ‹Méthode par phases ▾›
Nom de votre méthode : ‹Méthode Atelier›
▸ Plus d’options   [Annuler] [[Créer la copie]]
```
- **Actions.** [Créer la copie] crée un brouillon sous une clé neuve, puis ouvre E05 ; [Annuler] revient à E01. « Partir de » propose toute version publiée ; « Plus d'options » garde nom court et numéro.
- **Règles.** L'originale ne change pas ; copier une v1 donne une v1, avec un identifiant neuf (I-03, AR-01, SM-11). Nom vide : focus sur le champ. Échec : bandeau existant, rien n'est créé (I-06 (4)).
- **Existe** [V] : fenêtre de copie (`CreateDialogs.tsx:26-57`), garde de sortie (:50), numéro proposé (:45). **Essais** : studio, stu-bibliotheque.

### E03 — Assistant « Créer ma méthode », 7 pages · §15 · SM-25 · ÉTENDU

```
Créer ma méthode — Page 2 sur 7
Quelles sont vos grandes étapes ? Écrivez-les dans l’ordre, une par ligne.
‹Demande / Étude / Réalisation / Bilan›
Aperçu : Demande → Étude → Réalisation → Bilan (4 étapes)
[Annuler] [Retour] [Créer et essayer ma méthode] [[Suivant]]
```
- **Pages.** 1 : « Comment s’appelle votre méthode ? », puis « À quels projets s’applique-t-elle ? (facultatif) — Ce texte aide à choisir la bonne méthode ; il ne change rien au fonctionnement des projets. » 2 : les étapes ; refus « Deux étapes portent le même nom : « Étude ». » et « 100 étapes au plus. » (I-19). 3 : « Certaines étapes doivent-elles être validées ? », des cases et « Nom du point : Validation de l’étude ». 4 : documents ; 5 : réunions ; 6 : niveaux (SM-15) ; 7 : « Certaines règles de la méthode changent-elles selon le projet ? », puis des modèles (SM-22).
- **Actions.** [Retour] garde les réponses. Dès la page 2, [Créer et essayer ma méthode] mène à E10 avec « Brouillon créé : rien n’est publié. » Chaque [Suivant] et [Créer et essayer ma méthode] compte 1 action du Test A ; écrire, ajouter ou retirer dans une page n'en compte aucune.
- **Règles.** Jamais de publication automatique (§15) ; une seule transaction : une erreur ne laisse ni brouillon ni archive (I-06 (4)) ; sans objet neuf, la méthode reste en v1 ; « À quels projets » va dans `applies_to` (I-03). « Préciser davantage » garde les pages actuelles.
- **Existe** [V] : 7 pages (`guided-flow.ts:28-46`), où « Les étapes » désigne les états des cartes (:41) ; « Étape ‹n› sur ‹m› » (:100), qui devient « Page ‹n› sur 7 » ; aucune grande étape créée (`guided.ts:644`) ; effacement après échec (`guided-flow.ts:238`).
- **Essais** : e-methode-assistant.spec ; `tests/unit-web/e-methode-assistant.test.ts`, qui attend aussi l'appel à `deleteDraft` (SM-11, SM-25).

### E04 — Créer une méthode vide · §14 · SM-12 · ÉTENDU

- **Écran.** Nom, puis [Créer] ; une frise vide s'ouvre : « Ajoutez votre première étape. [Ajouter une étape] ».
- **Règle** (AR-29). Sans étape ni sorte d'élément, « Vérifier la méthode » montre « Bloquant : la méthode n’a ni étape ni sorte d’élément : aucun projet ne pourrait la suivre. » [P], et la publication est refusée. Avec des sortes et sans étape, elle reste publiable (écart gardé au §7). La maquette, sans sortes, tient pour vide une méthode sans étape, document, réunion ni point.
- **Existe** [V] : « Nouvelle méthode » (`StudioPage.tsx:272`), demande `blank` (`CreateDialogs.tsx:26`), définition vide (`methods.ts:52-66`).

### E05 — Frise des étapes · §16 · SM-09 · NEUF

```
Méthode Atelier · version 1.0 · Brouillon   [Vérifier la méthode (12 problèmes)] [Essayer ma méthode] [Publier…]
(1 Demande) → (2 Étude, choisie) → (3 Réalisation) → (4 Bilan)   [Ajouter une étape]
Étude : [◀] [▶] [Dupliquer] [Retirer…]
[Règles de la méthode]   ▸ Plus d’options   [Retour aux méthodes]
```
- **Actions.** [◀] [▶] ou Alt + flèches, glisser natif, [Dupliquer], [Retirer…] (E07) ; annonce « Étape déplacée en position 3 sur 4 » ; un clic ou Entrée ouvre E06. Barre : E09, E10, E11, E08. « Retour aux méthodes » remplace « Retour au catalogue » (`DraftEditor.tsx:324`, `:507` ; `StudioPage.tsx:61`) : SM-12 selon I-23 ; SM-10 dans `DraftEditor.tsx`, dont il tient la file [P].
- **Réglages détaillés** (« Plus d'options ») : les 9 onglets sous leurs noms actuels, Général, Champs du projet, Types d’éléments, Étapes, Vues, Tableau de bord, Phases, Modules, Simulation (`DraftEditor.tsx:40-50`) [V] ; maquette : non fonctionnels, noms futurs en note de revue. Le nom court y passe ; la vue simple n'a ni clé ni JSON.
- **Fermeture** (AR-17) : pas d'enregistrement automatique ; avec des modifications, [Retour aux méthodes] ou la fermeture propose « Enregistrer », « Quitter sans enregistrer », « Annuler » (SM-10).
- **Règles.** Lecture seule : ni [Publier…] ni bouton d'édition. Une clé neuve n'est jamais celle d'une version antérieure (I-12). Déplacer une étape parmi 30 : 100 ms au plus.
- **Existe** [V] : liste des phases, Monter, Descendre, Retirer, « Ajouter la phase » (`ViewsPhasesEditor.tsx:281`, :367-388) ; clé affichée (`DraftEditor.tsx:500`).

### E06 — Panneau de l'étape « Étude » · §17 · SM-09, SM-14, SM-17, SM-20 · NEUF

```
Étude
Documents à fournir
  Dossier d’étude — obligatoire — demandé pour « Validation de l’étude »
  Planning — facultatif
  Analyse des données personnelles — facultatif ; obligatoire si « Le projet contient des données personnelles » est Oui (règle de la méthode « Données personnelles »)
  [Ajouter un document]
Points de validation
  Validation de l’étude — sortie de l’étape — bloquant — exception justifiée : non   [Ajouter un point de validation]
Réunions   [Ajouter une réunion]
▸ Plus d’options
```
- **Ordre.** SM-09 montre l'existant ; SM-14 ajoute les points, SM-17 les documents, SM-20 les réunions. Focus sur le titre ; Échap rend le focus à l'étape de la frise [P].
- **Points.** La sortie fait passer à l'étape suivante ; « bloquante » par défaut, jamais « pour information » (SM-13) : « La sortie d’une étape ne peut pas être « pour information ». » [P]. Les autres points se décident pendant l'étape, selon leur niveau (Q-VALIDATIONS) ; « pour information » n'arrête jamais rien. « Exception justifiée » se règle point par point, quelle que soit la réponse (§7 « dérogeable », D-133) [P]. Refus : « Un document obligatoire ne peut pas dépendre d’un point « pour information ». » (I-08 (c)).
- **Documents.** Obligatoire dans une étape sans point (« Fiche de demande ») : « à vérifier » (I-08), rappelé au passage sans bloquer [P]. « À la fin du projet » : vérifié à la clôture (I-08).
- **Plus d'options.** Responsable ; durée (« 20 jours » : jours du calendrier dans les versions publiées [D] D-136 (3), nouvelles versions selon Q-DUREES) ; couleur (« Bleu », nom écrit, SM-14) ; prérequis de sortie actuels (conditions d'entrée reportées, AR-15). Lecture seule, en texte : « Responsable : Responsable du projet · Durée : 20 jours · Couleur : Bleu ». Catégorie (SM-17) et modèle (SM-19) : dans la fiche d'un document.
- **Existe** [V] : « Éléments attendus dans la phase ‹n› (livrables, activités) » (`MilestoneEditor.tsx:27-32`), jalon et prérequis (:114, :245-331) ; durée et rôle pilote (`method.ts:402-409`).

### E07 — Retirer une étape · §16 · SM-09 · NEUF

- **Confirmation.** « Retirer l’étape « Étude » ? Elle est citée par 1 point de validation, 3 documents et 1 règle de la méthode. Les projets qui suivent une version publiée ne changent pas. » [Annuler] [Retirer l’étape] ; ensuite, [Annuler le retrait] rend l'état d'avant. Absent en lecture seule. Focus sur [Annuler], puis sur l'étape voisine [P].
- **Dupliquer.** Clé jamais employée par une version antérieure (I-12). Reporté : « Rétablir l’étape … de la version 1.0 ».
- **Existe** [V] : « Retirer la phase » agit sans confirmation (`ViewsPhasesEditor.tsx:373`).

### E08 — Règle de la méthode en phrase · §18, §19 · SM-22 · NEUF

```
SI [Le projet contient des données personnelles ▾] [est ▾] [Oui ▾]
ALORS [Analyse des données personnelles ▾] [devient obligatoire ▾]
[+ Ajouter une condition]   [Choisir un modèle de règle]
En clair : ‹résumé›   [Annuler] [Dupliquer] [[Enregistrer]]
```
- **Choix.** « est » ou « au moins » sur une liste ordonnée (« au moins Élevée », I-13). Sur un point : « est accordé » (validé, ou validé avec réserves), « est refusé », « est passé par exception », « n’est pas encore décidé » [P] (contrat esquissé, SM-13). Effets : « devient obligatoire », « devient facultatif », « est ajouté », « est retiré » ; un point n'est visé que par les deux derniers (I-07). « ET » ou « OU » après [+ Ajouter une condition].
- **Questions.** Le « Si » ne propose que celles de la méthode, plus « Ajouter une question… », qui ouvre « Champs du projet » [P] : jamais de question créée en silence.
- **Refus.** « Ce point est déjà lu par une règle de la méthode : il ne peut pas être ajouté ou retiré par une autre. » Aucune cascade. Retirer une question lue (§40) : « Cette question est lue par la règle de la méthode « Données personnelles » : modifiez-la d’abord. » [P], bloquant à la vérification (SM-22 ou SM-24, fixé par SM-01).
- **Modèles.** Criticité, type de projet, budget, fournisseur, données personnelles, statut d'un point (« si un point est refusé ») ; DSI avec SM-32.
- **Choix d'ORCH** [P], hors des questions : deux règles de la méthode contradictoires, « obligatoire » l'emporte et l'écran le dit ; une question rendue obligatoire est demandée au point suivant, sans empêcher d'enregistrer la fiche. Obligation née après coup : Q-RETROACTIF.
- **Existe** [V] : `ConditionsEditor.tsx`, `condition-builder.ts`. **Essais** : 3 règles de l'Atelier sans syntaxe ; 100 règles en 50 ms au plus ; aucun « règle » seul.

### E09 — Vérifier la méthode · §22 · SM-10, SM-24 · ÉTENDU

```
12 problèmes détectés : 1 bloquant, 11 à vérifier
⛔ Bloquant : le document « Procès-verbal de recette » est demandé pour un point qui n’existe plus. [Aller au document]
⚠ À vérifier : l’étape « Demande » n’a aucun point de validation. [Aller à l’étape]
⚠ À vérifier : le document obligatoire « Fiche de demande » est dans une étape sans point de validation. [Aller au document]
⚠ À vérifier : le document « Planning » n’est demandé par aucun point ni aucune règle de la méthode. [Aller au document]
[Voir les 8 autres points à vérifier]
```
- **Situation.** Atelier 1.0 (§2) avec son erreur, après les deux scénarios d'E10, qui appliquent chacune des 3 règles de la méthode. Contrôles de SM-24 tels qu'écrits, chaque étape comptée, la première comprise [P] : 1 bloquant ; à vérifier, 2 étapes sans point (Demande, Bilan), 2 documents obligatoires dans une étape sans point (Fiche de demande, Bilan du projet), 1 document inutilisé (Planning), 6 documents sans modèle associé.
- **Correction.** [Aller au document] ouvre sa fiche (E06, « Réalisation »), focus sur « Demandé pour » ; on choisit « Recette prononcée ». Ensuite : « 11 problèmes détectés : 0 bloquant, 11 à vérifier ».
- **Comptes** [O]. SM-01 tranche avant SM-10 et SM-24 : « aucun point » vaut-il par étape ou pour la méthode (§22 : « aucune validation ») ? « Sans modèle associé » compte-t-il, alors qu'une première version n'a jamais de modèle (§2) ? Par méthode et sans les modèles : « 4 problèmes détectés : 1 bloquant, 3 à vérifier », puis « 3 problèmes détectés : 0 bloquant, 3 à vérifier ». « Corruption de modèle » (§22, bloquant) n'a pas de lot : SM-24 avec SM-19 [P].
- **Textes.** Français, sans chemin technique ni « (s) » ; « ⛔ » et « ⚠ » précèdent le mot, masqués aux lecteurs d'écran [P] ; [Aller à la règle de la méthode]. Chaque problème est un bouton ; le total est annoncé.
- **Existe** [V] : erreurs cliquables avec chemin technique (`DraftEditor.tsx:108-118`) ; alertes et [Voir] (`SimulationPanel.tsx:30-43`) ; « Validation : aucune erreur bloquante. Simulation : ‹n› alerte(s) » (`DraftEditor.tsx:538-543`). **Essais** : un par contrôle ; P3 bloquante ; 0 bloquant sur les 19 méthodes fournies (Test E).

### E10 — Essayer ma méthode · §21 · SM-23 · ÉTENDU

```
Scénario 1 (colonne gauche) : Criticité Standard · Données personnelles Oui · Fournisseur Non
Scénario 2 (colonne droite) : Critique · Non · Oui
Dans chaque colonne : étapes, points, documents, réunions, obligations, blocages
Analyse des données personnelles : obligatoire — seulement dans le scénario 1
Réunion de lancement, Réunion de bilan : obligatoires — seulement dans le scénario 2
Aucun projet n’est créé.
[Changer une réponse] [Ajouter un scénario] [Revenir à la méthode] [Publier…]
```
- **Règles.** Une réponse changée recalcule en 300 ms au plus ; rien n'est écrit (`total_changes` inchangé). « obligatoire » écrit, jamais la couleur seule. [Publier…] → E11 (1 action du Test A), absent sans droit. Chaque colonne est une région nommée [P]. L'essai avec des cartes et l'onglet « Simulation » restent.
- **Existe** [V] : `TrialPanel.tsx` (dont [Publier…], :357), `trial.ts`, `sandbox.ts`. **Essais** : e-methode-essai.spec ; `tests/unit-web/e-methode-essai-ecran.test.ts`, qui lit le source de `TrialPanel.tsx` et `trial-view.ts` (SM-23) ; scénarios de la maquette (Test D).

### E11 — Publier · §23 · SM-10, SM-11, SM-16 · ÉTENDU

```
Publier « Méthode Atelier » version 1.0
La publication est irréversible. Une fois publiée, cette version ne peut plus être modifiée ; pour la faire évoluer, vous créerez une nouvelle version. Vos projets actuels ne changent pas.
Note de version (facultatif) ‹ ›
[Annuler] [[Publier définitivement la version 1.0 malgré 11 points à vérifier]]
```
- **Bouton** (I-11). « Publier définitivement la version ‹v› », suivi de « malgré ‹n› points à vérifier » s'il y en a (« malgré 1 point à vérifier ») ; il remplace la case « J’ai pris connaissance… ». L'Atelier 1.0 corrigé en a 11 (3 avec le compte par méthode, E09). Bloquant : bouton désactivé et « Corrigez le problème bloquant avant de publier. [Voir le problème] ». Sans droit : pas de [Publier…].
- **Version 1.1** : « Ce qui change » (SM-16) ; auteur affiché (SM-11). **Gardés** [V] : [Essayer d’abord] (`DraftEditor.tsx:177-184`) ; « Je confirme la publication malgré l’impact sur les modèles de documents » (:209-213). Focus sur la note [P].
- **Existe** [V] : fenêtre (`DraftEditor.tsx:157-216`), « erreur(s) », « alerte(s) » (:187, :199) ; [Publier…] montré sans droit, refusé après coup (`mots-methodes.ts:23`).
- **Essais** : 15 specs e2e et 1 essai unit-web : `tests/unit-web/e-methode-publication.test.ts` (:12-14, :88-101) lit le source des écrans (nom du bouton, « erreur(s) de validation », appels à `deleteDraft`) : SM-10, SM-11. packs.spec et transition-scope.spec ne cochent plus la case.

### E12 — Page d'une méthode : Méthode Chantiers · §23, §26 · SM-11, SM-12, SM-16 · ÉTENDU

```
Méthode Chantiers   Version actuelle 2.1 · Brouillon 2.2
[Nouvelle version] [Archiver la version 2.1…]
Versions : 2.1 publiée · 2.0 publiée · 1.0 Archivée le 3 mars par Paul : remplacée par 2.0 [Restaurer]
▸ Brouillons archivés (1) : brouillon 2.3 — [Restaurer]
Ce qui change entre 2.0 et 2.1
```
- **Restaurer une version** : « La version redevient proposée pour les nouveaux projets ; son contenu ne change pas. » (AR-08).
- **Brouillon archivé** (I-06). Avant : « Il sera restauré en version 2.3. » Après [Nouvelle version], qui crée 2.3 : « Il sera restauré en version 2.4 : la version 2.3 existe déjà. » (numérotation calculée sur `method_versions`, brouillons compris, `methods.ts:247-248` [V], dont le brouillon archivé est sorti).
- **Archiver.** Version : « Motif » obligatoire, bouton désactivé tant qu'il est vide, comme aujourd'hui (`StudioPage.tsx:106`, `:118`) [V]. Brouillon : « Motif (facultatif) » (I-06). L'archivée n'est plus proposée ; ses projets continuent. Le Journal ancien garde « dépréciée », « remise en service » (AR-18).
- **Droits.** Archiver : administrateur par défaut (REV-ST-2) ; Restaurer : droit inscrit par SM-11 ; sinon, boutons absents.
- **Existe** [V] : page de version (`StudioPage.tsx:30-123`), « Déprécier… », « Remettre en service » (:67-68), motif (`methods.ts:453-474`), auteur stocké (:41-43), brouillon effacé (:332-339). **Essais** : method-deprecation, specs qui citent « Abandonner ce brouillon » ou « Remettre en service », `e-methode-publication.test.ts`.

### E13 — Nouveau projet · §24 · SM-12, SM-17 · ÉTENDU

```
Nouveau projet
Méthode Atelier — version 1.0   (déjà choisie)
Nom ‹Projet A›   Criticité du projet ‹Élevée ▾›
Le projet contient des données personnelles ‹Oui›   Fournisseur externe ‹Non›
[[Créer le projet]]
```
- **Suite.** [Créer le projet] ouvre les éléments de départ (existant), puis la fiche : « Étape en cours : Demande — Documents à fournir : Fiche de demande (obligatoire) [Créer ce document] ».
- **Règles** (AR-05). Deux temps, chaque échec montré à part ; documents et réunions attendus « à fournir », jamais créés d'office. Le projet B est créé en 1.1 de la même façon.
- **Existe** [V] : « Étape ‹n› sur ‹m› » (`NewProjectWizard.tsx:400`, futur « Page ‹n› sur ‹m› », SM-27), éléments de départ un par un (:137-155). **Essais** : stu-depart, e2e de création de projet.

### E14 — Le projet avance · §39 étape 11 · SM-14, SM-17, SM-20, SM-22 · ÉTENDU

```
Demande — passée le 4 novembre   Étude — en cours
Validation de l’étude (sortie de l’étape) : 1 sur 2 fournis — Dossier d’étude : fourni ; Analyse des données personnelles : à fournir (obligatoire parce que le projet contient des données personnelles, règle de la méthode « Données personnelles »)
[Décider : Validation de l’étude]
```
- **Décision.** « validé », « validé avec réserves », « refusé », « exception justifiée » si permise. L'étape passe sur la seule décision de sa sortie ; « pour information » n'arrête rien.
- **Carte.** « Statut : En cours » ou « État : En cours », selon le sélecteur.
- **Fourni** (I-09). Élément rattaché dans un état de catégorie « fait » ; « Terminé », l'archivage d'une carte ou une Règle automatique du Kanban ne changent rien (D-66). « Abandonné » : Q-FOURNI ; obligation née après coup : Q-RETROACTIF.
- **Lecture partielle** (I-17). Les nombres recomptés sur les seuls éléments lus restent ; la phrase « Vérification incomplète : votre compte ne lit pas tous les éléments concernés. » s'y ajoute, sans nombre ni nom. Ce qui dépend d'une réponse ou d'un élément non lu n'est pas montré ; le passage reste calculé sur tout.
- **Dates.** Aucune fin prévue pour « Étude » : elle dépend de Q-DUREES.
- **Existe** [V] : « Phase en cours : ‹nom› » (`PhasesTab.tsx:379`), « Décider le jalon… » (:429). **Essais** : phases, stu-jalons, milestone-suggestion.

### E15 — Projet resté en version 1.0 · §24 · SM-26 · ÉTENDU

```
Ce projet suit la version 1.0 de « Méthode Atelier ». La version 1.1 existe : rien ne change pour ce projet tant que vous ne changez pas de version. [Voir ce qui changerait]
```
- [Voir ce qui changerait] ouvre E16 sans rien changer ; « Comparer avec un autre projet… » ouvre E18 [P]. Publier 1.1 ne touche pas le projet A [V] (`tests/integration/studio.test.ts:220`).
- **Existe** [V] : « Version de la méthode » (`MigrationPanel.tsx:329`), « Examiner la migration vers ‹v› » (:340-342), historique (:369-385). **Essais** : sm30-chaine-studio-projet.

### E16 — Changer de version, avec les impacts · §25, §26 · SM-26, SM-06 · ÉTENDU

```
Passer le projet A de la version 1.0 à la version 1.1
+ 2 nouveaux documents (Fiche de risques, Guide utilisateur) · − 1 réunion supprimée (Réunion de bilan) · ~ 3 règles de la méthode modifiées · ~ 1 validation modifiée (Validation de l’étude : exception justifiée permise)
Impact sur ce projet : La Fiche de risques devient obligatoire pour ce projet (criticité Élevée). La Réunion de bilan n’est plus demandée pour ce projet.
Rien n’est perdu : documents validés, décisions, historique et preuves restent. L’état d’avant est gardé : tant que rien d’autre n’est fait dans le projet, vous pourrez revenir à la version 1.0.
[Annuler] [[Passer à la version 1.1]]
```
- **Retour.** [Revenir à la version 1.0] rend un état identique, dates prévues comprises, si aucun événement n'a suivi (`project-migration.ts:231-235`) [V]. L'instantané omet aujourd'hui la date prévue (:33-39) : M1, corrigé par SM-06.
- **Aucune copie de sécurité promise** [V] : le changement garde un instantané du projet (`project-migration.ts:132-139`) ; la sauvegarde automatique (`backup/index.ts:278`, `beforeMigrate`) ne sert qu'aux mises à jour de la base. Le détail actuel reste dans « Plus d'options » (`MigrationPanel.tsx:182-259`), valeurs retirées gardées dans l'historique (:270-282).
- **Étape ajoutée derrière le projet** : « 1 étape ajoutée avant l’étape en cours : Cadrage ». Maquette : un aperçu replié par option de Q-MIGRATION. D'ici la réponse, garde de SM-06 (I-05) : clôture sans exception possible, ligne bloquante « Après ce changement, l’étape « Cadrage » ne pourrait plus être validée et le projet ne pourrait plus être clôturé. » ; sinon, à vérifier : « Après ce changement, l’étape « Cadrage » ne pourra plus être validée : la clôture demandera une exception justifiée. » Même règle pour les cas R1 et R2.
- **Règle** (I-04, lecture précisée [P]). Une étape validée n'est jamais rouverte : l'étape suivante est la première non passée située après l'étape décidée. Une étape non passée placée avant (P1, R2) relève de la garde I-05, puis de Q-MIGRATION : décider l'étape en cours ne la rend jamais « active ».
- **Existe** [V] : « Migrer vers la version ‹v› », refusé s'il y a un bloquant (`MigrationPanel.tsx:116-123`) ; « Annuler la migration » (:378). **Essais** : migration, stu-migration-copie, sm02-impasses (P1, R1, R2).

### E17 — Importer avec aperçu, exporter · §27 · SM-18 · ÉTENDU

```
Importer un fichier de méthode   [Choisir un fichier…]
Fichier lisible ✓ · Version ✓ · Dépendances ✓ · Une méthode « Méthode Atelier » existe déjà : ce fichier contient sa version 1.2 (nouvelle version de la même méthode)
Ce qui change par rapport à 1.1   [Annuler] [[Importer la version 1.2]]
```
- **Ordre.** Lisible, version, dépendances, collisions, aperçu ; rien n'est écrit avant [Importer…], ni par un import invalide. Collisions : même identifiant, nouvelle version ; autre identifiant, autre méthode et nouvelle clé proposée ; sans identifiant, règle actuelle (AR-01).
- **Erreurs.** « Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié. » (I-24). « Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié. »
- **Export.** [Exporter la version 1.1…] ; « Exporter sans mon nom » reste (REV-ST-3, `PackDialogs.tsx:79-84`) [V]. Texte [P] en v1, méthodes fournies comprises : « Le fichier contient la définition de cette version, le nom de la personne qui exporte (sauf avec « Exporter sans mon nom »), la date et un code de contrôle. Sa filiation, sa note et son texte « À quels projets » n’y sont pas. » En v2, la dernière phrase devient : « Il contient aussi sa filiation, sa note et son texte « À quels projets ». » Le Journal ne garde ni chemin ni nom de fichier (AR-18, SM-04).
- **Droits.** Import partagé : `methods.importDefinition`, administrateur. Un compte qui n'a que « Importer un pack de méthode » (`studio.importPack`, `catalog.ts:275`) importe « sur ce poste seulement, sans être partagée avec l’équipe » (`PackDialogs.tsx:265-269`) [V] : gardé (D-133), critère de SM-18 [P].
- **Existe** [V] : « Importer un pack de méthode » (`PackDialogs.tsx:227`), version future (`core/studio/pack.ts:90`). **Essais** : stu-partage-import, stu-export-anonyme, packs, studio.

### E18 — Comparer deux projets · §39 étape 16 · SM-26, SM-16 · NEUF

```
                       | Projet A (version 1.0)                       | Projet B (version 1.1)
Étapes                 | Demande → Étude → Réalisation → Bilan        | les mêmes
Points                 | 2                                            | 2 (exception justifiée permise à l’Étude)
Documents obligatoires | 5, dont Analyse des données personnelles     | 4
Réunions               | Lancement (facultative), Bilan (obligatoire) | Lancement (facultative)
Ce qui change entre leurs versions (repris de E12)
```
- **Lecture** (AR-14). On compare les projets ; la partie basse compare leurs versions ; rien n'est écrit. Lecture partielle : comme E14.
- **Écran.** En-têtes de ligne et de colonne ; chaque différence en mots ; sous 640 px, deux blocs empilés (A, puis B) [P]. **Essais** : sm26-*, étape 16 de sm30-recette-principale.

## 5. Test A et Tests B à F (§48)

**Règle de compte** [P] (AR-13). Une action principale est un clic qui fait avancer le parcours ; écrire, ajouter, retirer ou cocher dans une page n'en est pas une. Seuil : moins de 10. Méthode : 5 étapes, 2 points de validation, 3 documents (SM-25).

| # | Clic | Écran |
|---|---|---|
| 1 | [Créer avec un assistant] | E01b |
| 2 | [Suivant] (nom) | E03 p. 1 |
| 3 | [Suivant] (5 étapes) | E03 p. 2 |
| 4 | [Suivant] (2 étapes validées) | E03 p. 3 |
| 5 | [Créer et essayer ma méthode] (3 documents) | E03 p. 4 |
| 6 | [Publier…] | E10 |
| 7 | [Publier définitivement la version 1.0 malgré ‹n› points à vérifier] | E11 |

**Total : 7.** Avec SM-24 tel qu'écrit, cette méthode a au moins 6 points à vérifier (3 étapes sans point, 3 documents sans modèle) : le clic 7 les nomme et reste un seul clic (I-11). Aujourd'hui : une case en plus (`DraftEditor.tsx:200-203`), aucune étape créée (`guided.ts:644`) [V]. Le compte qui tranche est fait sur le produit (SM-30), confirmé par une personne.

**Compteur de la maquette** [P] : seuls les 7 boutons du chemin comptent ; il affiche « interrompu » si l'on quitte l'assistant, l'essai ou la publication par le menu, le sommaire ou le fil ; le remplissage « Test A » saisit 5 étapes, 2 points et 3 documents, pas la Méthode Atelier. La maquette n'est qu'un signal.

| Test | Écrans | Preuve |
|---|---|---|
| B — comprendre la structure | E05, E06 | sans ouvrir un onglet des Réglages ; SM-09, SM-30 |
| C — règle sans syntaxe | E08 | SM-22, critère 1 |
| D — essayer sans vrai projet | E10 | `total_changes` inchangé ; SM-23 |
| E — comprendre un refus | E09, E11 | bloquant cliquable, bouton désactivé avec sa phrase ; SM-10, SM-24 |
| F — nouvelle version, projets intacts | E11, E15, E18 | le projet A reste en 1.0 ; SM-30, critère 2 |

## 6. Points ouverts liés aux questions

| Question | Option recommandée | Lot |
|---|---|---|
| Q-MOT [Mot carte] | « Statut » (E01, E05, E14) | SM-27 |
| Q-VALIDATIONS [Validations] | Obligatoire : une décision. Bloquant : tout est prêt (E06, E14) | SM-13, SM-14 |
| Q-FOURNI [Fourni] | Seul un document réussi compte (E14) | SM-17, SM-20 |
| Q-RETROACTIF [Rétroactif] | Garder le passé, le rappeler au point suivant (E08, E14) | SM-22 |
| Q-MIGRATION [Migration] | Prévenir, puis noter l'étape « sans objet » (E16 ; d'ici là, garde I-05) | SM-26 |
| Q-DUREES [Durées] | Jours de travail pour les nouvelles versions (E06, E14) | SM-33 |
| Q-FORMAT [Format] | Refuser clairement et demander la mise à jour (E17) | SM-13 |
| Q-DSI [Méthode DSI] | La compétence « methodo-projet » (E01) | SM-31, SM-32 |

- **Q-FORMAT** ne touche que le fichier de méthode : un fichier du projet est déjà refusé entre postes dont les versions de structure diffèrent (`projectfile/service.ts:272`, `verify.ts:89-100`, avant le contrôle de la méthode en `:344`) [V].
- **Q-DUREES**, exemple : 20 jours dès le lundi 2 novembre 2026 donnent le dimanche 22 novembre en jours du calendrier, le mardi 1er décembre en jours de travail (11 novembre férié, premier jour non compté comme `addWorkdays`, branche non intégrée `claude/cal-a-domaine`) [V calculé].
- **Q-DSI** : livrée d'office ou sur demande, et le sens de « méthode de référence fournie » (D-133), restent ouverts [O].

Autres [O] : écriture des versions (§1) ; comptes d'E09 ; droits du Studio (RC-16, RC-2). Fait à demander à part (E-05) : la version installée chez le propriétaire, pour l'espace « avant Studio » (AR-09).
