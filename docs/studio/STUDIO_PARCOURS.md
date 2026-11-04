> **Version 3 (2026-11-04), à jour des réponses du propriétaire du 2026-11-04 (D-145, qui prime sur tout), après les réponses D-139 et la passe SM-01.** Verdict de cohérence : `docs/studio/phase0/COHERENCE_V2.md`. Légende et repères : voir ci-dessous.
>
> **Légende** : **[D]** décision du propriétaire, citée · **[V]** vérifié (lu ou exécuté) · **[H]** hypothèse réversible (§50), dont tous les montants · **[P]** proposition ou choix/lecture d'ORCH, annoncé, réversible, jamais une décision du propriétaire · **[O]** point ouvert.
>
> **Repères de l'arbitrage** (`docs/studio/phase0/ARBITRAGE.md`) : `ARB-I-xx` (décisions), `ARB-E-xx` (éléments, preuves), `ARB-R-xx` (réponses, règles d'ORCH). « R-xx » seul : réponse du propriétaire du registre. Base `ab4c4d64`, relue à `ec73877`.

# Parcours utilisateur du Studio de méthodes

- **Statut** : canonique ; remplace le brouillon v0 (`docs/studio/brouillons-phase0/STUDIO_PARCOURS.md`). Constats de code à `e70d7d68`, inchangés à `ec73877` (le diff ne touche que `docs/`) [V].
- **Étape E du §59** = ce cahier + la maquette `docs/studio/maquette/studio-maquette.html` (SM-03 ; remplace le nom `index.html` du plan), 232 855 octets environ [V]. Restent : la corriger, la ranger, la faire relire, le contrôle de SM-01 : étape E **PARTIELLE**. Une maquette ne clôt aucun cas d'usage (§61) ; rien ici n'est construit.
- **Lots** (ancienne numérotation) : SM-02, 03 (ex 00b, 00c), 04 (ex 01), 06 (ex 02), 07, 08 (ex 03 a, b), 09 (ex 05), 10 (ex 07), 11 (ex 06), 12 (ex 09), 13 (ex 08), 14 à 18 (ex 10 à 14), 19 (ex 13b), 20 (ex 15), 22 à 26 (ex 17 à 21), 27, 29, 30 (ex 22, 23), 33 (ex 26) ; références : SM-31, 32, 36, 37 (étude), 38 (conditionnel). 37 lots, 783 à 1 329 $ [H] ; chemin critique 402 à 644 $ [H, calculé].

## 1. Conventions

- **Textes exacts.** Le texte entre « » est celui de l'écran, au signe près ; les e2e le comparent. Apostrophe `’` ; `‹…›` : valeur remplie ; jamais « (s) » (« 1 point à vérifier », « 2 points à vérifier ») ; « Project OS ». Un renvoi à une décision : « Note de revue » de la maquette, jamais le logiciel.
- **Versions** [P, réversible]. Version entière à trois nombres partout (« 1.0.0 », « 1.1.0 », « 2.1.0 », « 2.4.0 »), comme le logiciel (`DraftEditor.tsx:166`, `StudioPage.tsx:57`) [V] ; plus de « 1.0 » ni « 2.4 » dans un texte exact.
- **Mots.** Jusqu'à SM-27, le logiciel dit « Phase » (grande étape) et « Étapes » (états d'une carte) (ARB-R-07). Interdits (§2, §4) : node, edge, trigger, workflow, state machine, rollback, schema, payload, hook, expression, handler, JSON, API, identifiant technique, syntaxe. [P] « règle de la méthode », jamais « règle » seul ; « documents », pas « livrables » ; étape d'exemple « Bilan » (§16) ; « fourni », jamais « terminé » ; « Avancement » réservé au tableau de bord ; « exception justifiée », pas « dérogation » ; « Modèle de règle » admis.
- **Droits.** [D] REV-ST-2 : « Réglable, par défaut selon les recommandations » (`DECISIONS.md:448`) ; par défaut [P] : tout le monde voit, le responsable modifie, l'administrateur publie, archive et importe. [D] REV-ST-3 (b) : sans droit, bouton absent, jamais grisé ; réglage affiché en texte. [D] D-31 : tout compte actif crée un projet (`catalog.ts:198`) [V]. **Export en lecture seule** [P, D-133, §49] : « Exporter la version… » reste pour le compte « Lecture seule » (`studio.exportPack` est une lecture, `catalog.ts:273` ; l'Observateur a les lectures, `presets.ts:70-73`) [V] ; l'import n'est visible qu'avec `studio.importPack` (`catalog.ts:275`, administrateur).
- **Clavier et écran** (§31, §32). [V] `Modal` (`ui.tsx:138-185`) garde Tab, Échap rend le focus ; `useTabNav` (`ui.tsx:294`) ; annonces en `role="status"`. Erreur : focus sur le champ ; aucune touche ne supprime. Icône + mot, jamais la couleur seule. À 1024×640 [P] : frise verticale, panneau dessous, une colonne, sans défilement horizontal ; critère de chaque lot d'écran : « clavier seul et 1024×640 » ; SM-29 : aussi 1366×768 et 1920×1080 (ARB-E-09).
- **Maquette** [P] : fichier statique sans réseau, ni construit ni livré, `docs/studio/maquette/studio-maquette.html`, avec `<!doctype html>` et `<meta charset="utf-8">` (la copie publiée par ORCH n'en a pas). 18 écrans (E01b dans E01). Partout : « Aller au contenu » ; bandeau « Maquette : rien n’est enregistré. Ce n’est pas le logiciel. » ; « Compte : Administrateur | Lecture seule » ; compteur du Test A (§5) ; fil « Parcours §60 », replié ; aucun sélecteur « Mot des cartes ». Fonction gardée (D-133) : « Dans le logiciel : inchangé ». Contrôles de SM-24 tels qu'écrits.
- **Glossaire (ARB-I-20).** Étape : grande étape. **Statut** : état d'une carte ; **État** : colonne des versions de méthode (Brouillon, Publiée, Archivée) [D] D-139. Point de validation, jamais « Jalon » : « pour information » ou « obligatoire ». **Bloquant** : GRAVITÉ d'un problème de contrôle (« ‹n› problèmes détectés : ‹b› bloquant, ‹v› à vérifier »), jamais un niveau de point. Fourni (ARB-I-09). Archiver, Restaurer, jamais « Déprécier » ni « Remettre en service ». Modèle, Fichier de méthode, Criticité du projet : toujours qualifiés.

## 2. Données d'exemple

- **Méthode Atelier 1.0.0** (de l'espace).
  - Questions : « Criticité du projet » (Standard, Élevée, Critique ; aucun niveau imposé) ; « Le projet contient des données personnelles » (Oui, Non) ; « Fournisseur externe » (Oui, Non).
  - 4 étapes : Demande → Étude → Réalisation → Bilan. 2 points de validation, sorties de leur étape : « Validation de l’étude » (Étude), « Recette prononcée » (Réalisation) ; Demande et Bilan n'en ont pas.
  - 6 documents. Demande : « Fiche de demande » (obligatoire). Étude : « Dossier d’étude » (obligatoire, demandé pour « Validation de l’étude »), « Planning », « Analyse des données personnelles » (facultatifs). Réalisation : « Procès-verbal de recette » (obligatoire, demandé pour « Recette prononcée »). Bilan : « Bilan du projet » (obligatoire). Aucun modèle de document : il ne s'associe qu'à une méthode déjà publiée (`documents/service.ts:795-797`, `:1006-1007`) [V].
  - 2 réunions facultatives : « Réunion de lancement » (Demande), « Réunion de bilan » (Bilan).
  - 3 règles de la méthode : « Données personnelles » (données personnelles Oui : « Analyse des données personnelles » devient obligatoire) ; « Criticité élevée » (criticité au moins Élevée : « Réunion de bilan » devient obligatoire) ; « Lancement si fournisseur » (fournisseur externe Oui : « Réunion de lancement » devient obligatoire).
  - **Erreur à corriger** (§39, étape 8) : « Recette prononcée » a été retiré puis recréé ; le « Procès-verbal de recette » cite encore l'ancien point (un point recréé a un identifiant neuf).
- **Version 1.1.0** : + « Fiche de risques » (Étude) et « Guide utilisateur » (Bilan), facultatifs ; − « Réunion de bilan » ; ~ « Criticité élevée » rend obligatoire « Fiche de risques » ; ~ « Données personnelles » ajoute « ou la criticité est Critique » ; ~ « Lancement si fournisseur » ajoute « et la criticité est au moins Élevée » ; ~ « Validation de l’étude » : exception justifiée permise.
- **Projet A** : créé en 1.0.0 ; Élevée, données personnelles Oui, fournisseur Non ; Demande passée le 4 novembre, Étude en cours. **Projet B** : créé en 1.1.0 ; Standard, Non, Oui ; Demande en cours.
- **Méthode Chantiers** (E12) : 2.0.0 et 2.1.0 publiées ; brouillon 2.2.0 ; 1.0.0 archivée le 3 mars par Paul, motif « remplacée par 2.0.0 » ; brouillon 2.3.0 archivé.

## 3. Carte du parcours

**§60** (15 points, 14 flèches, suivis par le fil de la maquette) : Studio (E01) → Nouvelle méthode (E01b, puis E02, E03, E04 ou E17) → étapes (E03 p. 2, E05) → validations, documents, réunions (E03 p. 3 à 5, E06) → règles (p. 7, E08) → Essayer (E10) → Corriger (E09) → Publier (E11) → Créer un projet (E13) → Faire évoluer (E12, E05) → Nouvelle version (E11) → Anciens projets (E15) → Migrer (E16).

**§39** (rejoué en entier par `tests/e2e/sm30-recette-principale.spec.ts`, SM-30 ) :

| # | Étape du §39 | Écran | Lots | Essai du lot |
|---|---|---|---|---|
| 1 | Créer une méthode | E01b → E03 | SM-12, SM-25 | e-methode-assistant |
| 2 | 4 étapes | E03 p. 2, E05 | SM-25, SM-09 | liste SM-02 |
| 3 | 2 points de validation | E03 p. 3, E06 | SM-14 | stu-jalons |
| 4 | 6 documents | E03 p. 4, E06 | SM-17 | sm17-* |
| 5 | 2 réunions | E03 p. 5, E06 | SM-20 | sm20-* |
| 6 | 2 règles | E08 | SM-22 | sm22-* |
| 7 | Tester | E10 | SM-23 | e-methode-essai |
| 8 | Corriger une erreur (§2) | E09 | SM-10, SM-24 | studio-2, sm24-* |
| 9 | Publier la version 1 | E11 | SM-10 | packs, transition-scope |
| 10 | Créer un projet | E13 | SM-12, SM-17 | stu-depart |
| 11 | Utiliser le projet | E14 | SM-14, SM-17, SM-20 | phases |
| 12 | Modifier la méthode | E12 → E05 | SM-11 | studio, method-deprecation |
| 13 | Publier la version 2 | E11 | SM-16 | sm16-* |
| 14 | Le projet A reste en 1.0.0 | E15 | existant [V] | sm30-chaine-studio-projet |
| 15 | Projet B en 1.1.0 | E13 | existant | idem |
| 16 | Comparer les deux projets (ARB-R-14) | E18 | SM-26, SM-16 | sm26-* |
| 17 | Proposer une migration | E15 | SM-26 | migration |
| 18 | Afficher les impacts | E16 | SM-26, garde SM-06 | migration, sm06-* |
| 19 | Migrer volontairement | E16 | SM-26 | migration, stu-migration-copie |
| 20 | Aucune donnée perdue | E16, retour | SM-06 (M1), SM-26 | sm06-*, sm02-impasses |

Lots corrigés (D-139), hors des 20 étapes : SM-31 (PRINCE2 7, PMBOK 8), SM-32 (Scrum, Kanban, Cycle en V, ITIL), SM-36 (AgilePM, SAFe), SM-37 (étude programme et portefeuille), SM-38 (MSP, MoP, conditionnel) : méthodes de référence de E01.

## 4. Les écrans

### E01 — Galerie de méthodes · §13 · SM-12 · ÉTENDU

```
Méthodes
[bandeau « Créer une méthode » : E01b]
Fournies avec Project OS (14)  [Méthode simple] [Méthode par phases] [Méthode vierge] [Tableau libre] [PRINCE2 7] … [MoP]
Méthodes de l’espace (1)  [Méthode Atelier]
▸ Archivées (1)
Méthodes prêtes à l’emploi : à ajouter si vous le souhaitez
▸ Plus d’options
```
- **Textes.** Titre « Méthodes ». « Une méthode décrit les étapes, les points de validation, les documents et les réunions de vos projets. Une version publiée ne change plus : chaque projet garde la sienne. » Section « Importées », masquée si vide. Carte : « Publiée · version 1.0.0 · Brouillon 1.1.0 en cours · 4 étapes : Demande → Étude → Réalisation → Bilan · 2 points de validation · 6 documents · 2 réunions · Utilisée par 1 projet » (sans corbeille, SM-07, ni projets non lus, SM-08, ARB-I-17).
- **Méthodes de référence** [D] D-139, D-145. Les dix sont **visibles d'office** dans la rubrique « Fournies avec Project OS », après les quatre méthodes fournies, dans l'ordre de D-139 : PRINCE2 7, PMBOK 8, Scrum, Kanban, Cycle en V, AgilePM, ITIL, SAFe, MSP, MoP (SM-31, 32, 36 ; SM-38 après l'étude SM-37). Aucune n'est mise de côté : celles dont le contenu n'est pas encore rédigé le disent sur leur carte. Aucune n'est imposée. Texte sous le titre de la rubrique : « Les dix méthodes de référence sont fournies d'office, dans cet ordre de priorité. Aucune n'est imposée : la « Méthode simple » reste proposée par défaut à chaque nouveau projet. » [P]. Nom « … (inspirée de … ®) », contenu écrit avec nos mots, sources citées, aucun texte repris, le Scrum Guide compris (Q-STU-1, D-145). « Agile itératif » et « Hybride : jalons et itérations » sont **gardées** [D] D-145, sous « Méthodes prêtes à l'emploi : à ajouter si vous le souhaitez ». Un seul responsable de l'affichage d'office : le lot SM-31 [P].
- **Actions.** [Utiliser] → E13 ; [Ouvrir] → E12 ; [Copier] → E02 ; [Plus ▾] : « Nouvelle version », « Exporter » (E17), « Archiver… » (E12). Nom accessible : « Archiver la version 1.0.0 de « Méthode Atelier » » (SM-12, SM-11). Lecture seule : [Ouvrir], [Utiliser] (D-31), « Exporter la version… » (§1), sans « Nouvelle version » ni « Archiver… ».
- **Plus d'options.** Le tableau actuel de toutes les versions, gardé (D-133) ; sa colonne « Statut » devient « État » [D] D-139 (Q-MOT).

**E01b — Quatre chemins (§14).** Bandeau « Créer une méthode », quatre cartes dans cet ordre : « Adapter une méthode existante (recommandé) — Partez d’une méthode proche de la vôtre ; l’originale ne change pas. » → E02 ; « Créer avec un assistant — Quelques questions simples, puis un brouillon à essayer. » → E03 (1 action du Test A) ; « Importer un fichier — Une méthode exportée depuis Project OS. » → E17 ; « Créer une méthode vide — Pour les personnes habituées. » → E04. Sans droit de créer un brouillon, seule « Importer un fichier » peut rester, et seulement avec `studio.importPack` (`catalog.ts:275`) ; « Lecture seule » : bandeau absent.

### E02 — Adapter une méthode existante · §14 · SM-12 · ÉTENDU

```
Adapter une méthode existante
Partir de : ‹Méthode par phases ▾›
Nom de votre méthode : ‹Méthode Atelier›
▸ Plus d’options   [Annuler] [[Créer la copie]]
```
- **Actions.** [Créer la copie] crée un brouillon sous une clé neuve, puis ouvre E05 ; [Annuler] revient à E01. « Partir de » propose toute version publiée ; « Plus d'options » garde nom court et numéro.
- **Règles.** L'originale ne change pas ; copier une v1 donne une v1, identifiant neuf (ARB-I-03, ARB-R-01, SM-11). Nom vide : focus sur le champ. Échec : bandeau existant, rien n'est créé (ARB-I-06 (4)). Existe [V] : `CreateDialogs.tsx:26-57`.

### E03 — Assistant « Créer ma méthode », 7 pages · §15 · SM-25 · ÉTENDU

```
Créer ma méthode — Page 2 sur 7
Quelles sont vos grandes étapes ? Écrivez-les dans l’ordre, une par ligne.
‹Demande / Étude / Réalisation / Bilan›
Aperçu : Demande → Étude → Réalisation → Bilan (4 étapes)
[Annuler] [Retour] [Créer et essayer ma méthode] [[Suivant]]
```
- **Pages.** 1 : « Comment s’appelle votre méthode ? », puis « À quels projets s’applique-t-elle ? (facultatif) — Ce texte aide à choisir la bonne méthode ; il ne change rien au fonctionnement des projets. » 2 : les étapes ; refus « Deux étapes portent le même nom : « Étude ». » et « 100 étapes au plus. » (ARB-I-19). 3 : « Certaines étapes doivent-elles être validées ? », cases et « Nom du point : Validation de l’étude ». 4 : documents ; 5 : réunions ; 6 : niveaux (SM-15) ; 7 : « Certaines règles de la méthode changent-elles selon le projet ? », puis des modèles (SM-22).
- **Actions.** [Retour] garde les réponses. Dès la page 2, [Créer et essayer ma méthode] mène à E10 avec « Brouillon créé : rien n’est publié. » Chaque [Suivant] et [Créer et essayer ma méthode] compte 1 action du Test A.
- **Règles.** Jamais de publication automatique (§15) ; une seule transaction, une erreur ne laisse ni brouillon ni archive (ARB-I-06 (4)) ; sans objet neuf, la méthode reste en v1 ; « À quels projets » va dans `applies_to` (ARB-I-03). « Préciser davantage » garde les pages actuelles.
- **Existe** [V] : `guided-flow.ts:28-46` (« Les étapes » = états des cartes, :41), :100 (« Étape ‹n› sur ‹m› », futur « Page ‹n› sur 7 ») ; `guided.ts:644`. **Essais** : e-methode-assistant.spec ; `unit-web/e-methode-assistant.test.ts` attend l'appel à `deleteDraft` (SM-11, SM-25).

### E04 — Créer une méthode vide · §14 · SM-12 · ÉTENDU

- Nom, puis [Créer] ; une frise vide s'ouvre : « Ajoutez votre première étape. [Ajouter une étape] ». **Règle** (ARB-R-29) : sans étape ni sorte d'élément, « Vérifier la méthode » montre « Bloquant : la méthode n’a ni étape ni sorte d’élément : aucun projet ne pourrait la suivre. » [P], publication refusée. Avec des sortes et sans étape, elle reste publiable (§7). Maquette, sans sortes : vide = sans étape, document, réunion ni point.

### E05 — Frise des étapes · §16 · SM-09 · NEUF

```
Méthode Atelier · version 1.0.0 · Brouillon   [Vérifier la méthode (6 problèmes)] [Essayer ma méthode] [Publier…]
(1 Demande) → (2 Étude, choisie) → (3 Réalisation) → (4 Bilan)   [Ajouter une étape]
Étude : [◀] [▶] [Dupliquer] [Retirer…]
[Règles de la méthode]   ▸ Plus d’options   [Retour aux méthodes]
```
- **Actions.** [◀] [▶] ou Alt + flèches, glisser natif, [Dupliquer], [Retirer…] (E07) ; annonce « Étape déplacée en position 3 sur 4 » ; un clic ou Entrée ouvre E06. « Retour aux méthodes » remplace « Retour au catalogue » (`DraftEditor.tsx:324`, `:507` ; `StudioPage.tsx:61`) : SM-12 (ARB-I-23) ; SM-10 pour `DraftEditor.tsx`, dont il tient la file [P].
- **Durées des étapes** [D] D-145 (« Plus d'options ») : liste « Jours du calendrier » / « Jours de travail », **par méthode** (marqueur `durationUnit`, `'calendar'` | `'work'`). Défaut [P, proposition d'ORCH] : « Jours du calendrier », pour une nouvelle méthode comme pour une copie, tant que la personne qui écrit ne choisit pas « Jours de travail » : rien ne change en silence. Une méthode déjà publiée garde le calendrier ; en lecture seule, le réglage est du texte. Le libellé « Durée prévue (en jours du calendrier) » (E06) suit le réglage.
- **Réglages détaillés** (« Plus d'options ») : les 9 onglets actuels (`DraftEditor.tsx:40-50`) [V]. Le nom court y passe ; la vue simple n'a ni clé ni JSON.
- **Fermeture** (ARB-R-17) : pas d'enregistrement automatique ; avec des modifications, [Retour aux méthodes] ou la fermeture propose « Enregistrer », « Quitter sans enregistrer », « Annuler » (SM-10). Lecture seule : ni [Publier…] ni bouton d'édition. Une clé neuve n'est jamais celle d'une version antérieure (ARB-I-12).

### E06 — Panneau de l'étape « Étude » · §17 · SM-09, SM-14, SM-17, SM-20 · NEUF

```
Étude
Documents à fournir
  Dossier d’étude — obligatoire — demandé pour « Validation de l’étude »
  Planning — facultatif
  Analyse des données personnelles — facultatif ; obligatoire si « Le projet contient des données personnelles » est Oui (règle de la méthode « Données personnelles »)
  [Ajouter un document]
Points de validation
  Validation de l’étude — sortie de l’étape — obligatoire — exception justifiée : non   [Ajouter un point de validation]
Réunions   [Ajouter une réunion]
▸ Plus d’options
```
- **Ordre.** SM-09 montre l'existant ; SM-14 ajoute les points, SM-17 les documents, SM-20 les réunions. Focus sur le titre ; Échap le rend à l'étape de la frise [P].
- **Deux niveaux de point** [D] D-139 (Q-VALIDATIONS). « Pour information » n'arrête rien. « Obligatoire » : le passage est refusé tant que ce qui est demandé (décision, documents, réunions) manque ; les jalons actuels deviennent « obligatoires », rien ne change pour les projets. Pas de niveau « bloquant » (§1). **Exception justifiée** : réglage de chaque point (§7 « dérogeable », D-133) ; si permise, elle ouvre le passage, motif dans l'historique.
- **Points.** La sortie fait passer à l'étape suivante ; « obligatoire » par défaut (SM-13) : « La sortie d’une étape ne peut pas être « pour information ». » [P]. Refus : « Un document obligatoire ne peut pas dépendre d’un point « pour information ». » (ARB-I-08 (c)). [P] Entre deux règles de la méthode contraires, « obligatoire » l'emporte et l'écran le dit.
- **Documents.** Obligatoire dans une étape sans point (« Fiche de demande ») : « à vérifier » (ARB-I-08), rappelé au passage sans bloquer [P]. « À la fin du projet » : vérifié à la clôture (ARB-I-08).
- **Plus d'options.** Responsable ; durée (« 20 jours » ; l'unité est le **réglage de la méthode** [D] D-145, voir E05 : jours du calendrier dans les versions déjà publiées [D] D-136 (3) ; SM-33, SM-13) ; couleur (« Bleu », nom écrit, SM-14) ; prérequis de sortie actuels (conditions d'entrée reportées, ARB-R-15). Lecture seule, en texte : « Responsable : Responsable du projet · Durée : 20 jours · Couleur : Bleu ». Catégorie (SM-17), modèle (SM-19) : dans la fiche d'un document.

### E07 — Retirer une étape · §16 · SM-09 · NEUF

- **Confirmation.** « Retirer l’étape « Étude » ? Elle est citée par 1 point de validation, 3 documents et 1 règle de la méthode. Les projets qui suivent une version publiée ne changent pas. » [Annuler] [Retirer l’étape] ; puis [Annuler le retrait]. Absent en lecture seule. Focus sur [Annuler], puis sur l'étape voisine [P].
- **Dupliquer.** Clé jamais employée par une version antérieure (ARB-I-12). Reporté : « Rétablir l’étape … de la version 1.0.0 ». Existe [V] : « Retirer la phase » sans confirmation (`ViewsPhasesEditor.tsx:373`).

### E08 — Règle de la méthode en phrase · §18, §19 · SM-22 · NEUF

```
SI [Le projet contient des données personnelles ▾] [est ▾] [Oui ▾]
ALORS [Analyse des données personnelles ▾] [devient obligatoire ▾]
[+ Ajouter une condition]   [Choisir un modèle de règle]
En clair : ‹résumé›   [Annuler] [Dupliquer] [[Enregistrer]]
```
- **Choix.** « est » ou « au moins » sur une liste ordonnée (« au moins Élevée », ARB-I-13). Sur un point : « est accordé » (validé, ou validé avec réserves), « est refusé », « est passé par exception », « n’est pas encore décidé » [P] (contrat esquissé, SM-13). Effets : « devient obligatoire », « devient facultatif », « est ajouté », « est retiré » ; un point n'est visé que par les deux derniers (ARB-I-07). « ET » ou « OU » après [+ Ajouter une condition].
- **Questions.** Le « Si » ne propose que celles de la méthode, plus « Ajouter une question… » (ouvre « Champs du projet ») [P] : jamais de question créée en silence.
- **Refus.** « Ce point est déjà lu par une règle de la méthode : il ne peut pas être ajouté ou retiré par une autre. » Aucune cascade. Retirer une question lue (§40) : « Cette question est lue par la règle de la méthode « Données personnelles » : modifiez-la d’abord. » [P], bloquant à la vérification (SM-22).
- **Rétroactif** [D] D-139 (Q-RETROACTIF). Le passé est gardé : l'étape validée reste validée, rien n'est rouvert. L'élément devenu obligatoire (« manquant, devenu obligatoire le ‹date› ») s'ajoute au PROCHAIN point de validation, qui ne passe qu'avec lui ou par exception justifiée si permise. [P] Une question rendue obligatoire est demandée au point suivant, sans empêcher d'enregistrer la fiche.
- **Modèles.** Criticité, type de projet, budget, fournisseur, données personnelles, décision d'un point (« si un point est refusé »).
- **Existe** [V] : `ConditionsEditor.tsx`, `condition-builder.ts`. **Essais** : 100 règles en 50 ms au plus ; aucun « règle » seul.

### E09 — Vérifier la méthode · §22 · SM-10, SM-24 · ÉTENDU

```
6 problèmes détectés : 1 bloquant, 5 à vérifier
⛔ Bloquant : le document « Procès-verbal de recette » est demandé pour un point qui n’existe plus. [Aller au document]
⚠ À vérifier : l’étape « Demande » n’a aucun point de validation. [Aller à l’étape]
⚠ À vérifier : l’étape « Bilan » n’a aucun point de validation. [Aller à l’étape]
⚠ À vérifier : le document obligatoire « Fiche de demande » est dans une étape sans point de validation. [Aller au document]
⚠ À vérifier : le document obligatoire « Bilan du projet » est dans une étape sans point de validation. [Aller au document]
⚠ À vérifier : le document « Planning » n’est demandé par aucun point ni aucune règle de la méthode. [Aller au document]
```
- **Situation.** Atelier 1.0.0 (§2) avec son erreur ; les deux scénarios d'E10 appliquent les 3 règles de la méthode ; sans situation cachée. Comptage [P] : « étape sans point » étape par étape, la première comprise (Demande, Bilan) ; « document inutilisé » = FACULTATIF et demandé par rien (Planning) ; 1 + 2 + 2 + 1 = 6. **Écarts au §22, écrits** : « document sans modèle associé » non compté (une première version n'a jamais de modèle, `documents/service.ts:1006-1008`) [V] ; « aucune validation » compté par étape.
- **Liste unique des contrôles** (SM-24). **Bloquants** : aucun parcours, référence inexistante, règle cassée, document obligatoire sans étape, document obligatoire dépendant d’un point « pour information » (ARB-I-08), cycle, point inaccessible, identifiant incohérent, corruption de modèle (empreinte ou fichier d’un modèle associé, avec SM-19), méthode vide (ARB-R-29), champ lu par une règle puis retiré (§40, avec SM-22). **À vérifier** : étape vide (ni document, ni réunion, ni point ; comptée seule, pas aussi « sans point »), étape sans point (chaque étape), règle jamais appliquée, document inutilisé, étape très complexe, règles contradictoires possibles, document obligatoire dans une étape sans point, règle de la méthode sans effet, document que rien n’ajoute, question non obligatoire lue par une règle. **Non compté** : document sans modèle associé.
- **Correction.** [Aller au document] ouvre sa fiche (E06, « Réalisation »), focus sur « Demandé pour » ; on choisit « Recette prononcée ». Ensuite : « 5 problèmes détectés : 0 bloquant, 5 à vérifier » (E11 : « malgré 5 points à vérifier »).
- **Textes.** Sans chemin technique ni « (s) » ; « 1 problème détecté » au singulier ; « ⛔ » et « ⚠ » précèdent le mot, hors du texte comparé par les e2e [P] ; [Aller à la règle de la méthode]. Chaque problème est un bouton ; le total est annoncé.
- **Existe** [V] : `DraftEditor.tsx:108-118` (erreurs cliquables), :538-543 (« Validation : aucune erreur bloquante. Simulation : ‹n› alerte(s) ») ; `SimulationPanel.tsx:30-43`. **Essais** : un par contrôle ; 0 bloquant sur les 19 méthodes fournies (Test E).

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
- **Existe** [V] : `TrialPanel.tsx` (:357), `trial.ts`. **Essais** : e-methode-essai.spec ; `unit-web/e-methode-essai-ecran.test.ts` lit `TrialPanel.tsx` et `trial-view.ts` (SM-23).

### E11 — Publier · §23 · SM-10, SM-11, SM-16 · ÉTENDU

```
Publier « Méthode Atelier » version 1.0.0
La publication est irréversible. Une fois publiée, cette version ne peut plus être modifiée ; pour la faire évoluer, vous créerez une nouvelle version. Vos projets actuels ne changent pas.
Note de version (facultatif) ‹ ›
[Annuler] [[Publier définitivement la version 1.0.0 malgré 5 points à vérifier]]
```
- **Bouton** (ARB-I-11). « Publier définitivement la version ‹v› », suivi de « malgré ‹n› points à vérifier » s'il y en a (« malgré 1 point à vérifier ») ; remplace la case « J’ai pris connaissance… ». Corrigé, l'Atelier 1.0.0 en a 5 (E09). Bloquant : bouton désactivé et « Corrigez le problème bloquant avant de publier. [Voir le problème] ». Sans droit : pas de [Publier…].
- **Version 1.1.0** : « Ce qui change » (SM-16) ; auteur affiché (SM-11). **Gardés** [V] : [Essayer d’abord] (`DraftEditor.tsx:177-184`) ; « Je confirme la publication malgré l’impact sur les modèles de documents » (:209-213). Focus sur la note [P].
- **Existe** [V] : `DraftEditor.tsx:157-216`, :187, :199 ; [Publier…] montré sans droit (`mots-methodes.ts:23`).
- **Essais** : 15 specs e2e ; `e-methode-publication.test.ts` (:12-14, :88-101) lit le source des écrans (bouton, « erreur(s) de validation », `deleteDraft`) : SM-10, SM-11. packs.spec et transition-scope.spec ne cochent plus la case. QUATRE essais lisent les sources par `?raw` : e-methode-publication, -assistant, -essai-ecran, -mots (tout features/studio et core/studio, `e-methode-mots.test.ts:17-25`).

### E12 — Page d'une méthode : Méthode Chantiers · §23, §26 · SM-11, SM-12, SM-16 · ÉTENDU

```
Méthode Chantiers   Version actuelle 2.1.0 · Brouillon 2.2.0
[Nouvelle version] [Archiver la version 2.1.0…]
Versions : 2.1.0 publiée · 2.0.0 publiée · 1.0.0 Archivée le 3 mars par Paul : remplacée par 2.0.0 [Restaurer]
▸ Brouillons archivés (1) : brouillon 2.3.0 — [Restaurer]
Ce qui change entre 2.0.0 et 2.1.0
```
- **Restaurer une version** : « La version redevient proposée pour les nouveaux projets ; son contenu ne change pas. » (ARB-R-08). Archiver : administrateur par défaut (REV-ST-2) ; Restaurer : droit inscrit par SM-11 ; sinon, boutons absents.
- **Brouillon archivé** (ARB-I-06). Avant : « Il sera restauré en version 2.3.0. » Après [Nouvelle version], qui crée 2.3.0 : « Il sera restauré en version 2.4.0 : la version 2.3.0 existe déjà. » (numérotation sur `method_versions`, brouillons compris, `methods.ts:247-248` [V]).
- **Archiver.** Version : « Motif » obligatoire, bouton désactivé tant qu'il est vide (`StudioPage.tsx:106`, `:118`) [V]. Brouillon : « Motif (facultatif) » (ARB-I-06). L'archivée n'est plus proposée ; ses projets continuent. Le Journal ancien garde « dépréciée », « remise en service » (ARB-R-18).
- **Existe** [V] : `StudioPage.tsx:30-123`, `methods.ts:453-474`. **Essais** : method-deprecation.

### E13 — Nouveau projet · §24 · SM-12, SM-17 · ÉTENDU

```
Nouveau projet
Méthode Atelier — version 1.0.0   (déjà choisie)
Nom ‹Projet A›   Criticité du projet ‹Élevée ▾›
Le projet contient des données personnelles ‹Oui›   Fournisseur externe ‹Non›
[[Créer le projet]]
```
- **Choix de méthode** [D] D-145. La liste « Méthode » montre les dix méthodes de référence (ordre de D-139) avec les méthodes fournies et celles de l'espace ; aucune imposée ; « Méthode simple » est proposée par défaut quand on arrive sans méthode choisie.
- **Suite.** [Créer le projet] ouvre les éléments de départ, puis la fiche : « Étape en cours : Demande — Documents à fournir : Fiche de demande (obligatoire) [Créer ce document] ».
- **Règles** (ARB-R-05). Deux temps, chaque échec montré à part ; documents et réunions attendus « à fournir », jamais créés d'office. Le projet B est créé de même en 1.1.0.

### E14 — Le projet avance · §39 étape 11 · SM-14, SM-17, SM-20, SM-22 · ÉTENDU

```
Demande — passée le 4 novembre   Étude — en cours
Validation de l’étude (sortie de l’étape) : 1 sur 2 fournis — Dossier d’étude : fourni ; Analyse des données personnelles : à fournir (obligatoire parce que le projet contient des données personnelles, règle de la méthode « Données personnelles »)
[Décider : Validation de l’étude]
```
- **Décision.** « validé », « validé avec réserves », « refusé », « exception justifiée » si permise. Carte : « Statut : En cours » [D] D-139 (Q-MOT). L'étape passe sur la seule décision de sa sortie ; « pour information » n'arrête rien ; « obligatoire » refuse le passage tant qu'un élément demandé manque.
- **Fourni** [D] D-139 (Q-FOURNI). Seul un document réussi compte (« Abandonné », « Annulé » non) ; une réunion attendue doit avoir été tenue. « Terminé », l'archivage d'une carte ou une Règle automatique du Kanban ne changent rien (D-66). Les versions déjà publiées gardent leur règle (« Méthode par phases » fournie : « validés ou abandonnés »). Sinon : exception justifiée si permise, motif dans l'historique.
- **Lecture partielle** (ARB-I-17). Les nombres recomptés sur les éléments lus restent ; « Vérification incomplète : votre compte ne lit pas tous les éléments concernés. » s'y ajoute, sans nombre ni nom. Un élément non lu n'est pas montré ; le passage est calculé sur tout.
- **Dates** [P]. L'unité est celle du réglage de la méthode (E05) ; une version déjà publiée : jours du calendrier ; aucune question (E06). Exemple : 20 jours dès le lundi 2 novembre 2026 : dimanche 22 novembre (calendrier), mardi 1er décembre (travail) [V calculé].

### E15 — Projet resté en version 1.0.0 · §24 · SM-26 · ÉTENDU

```
Ce projet suit la version 1.0.0 de « Méthode Atelier ». La version 1.1.0 existe : rien ne change pour ce projet tant que vous ne changez pas de version. [Voir ce qui changerait]
```
- [Voir ce qui changerait] ouvre E16 sans rien changer ; « Comparer avec un autre projet… » ouvre E18 [P]. Publier 1.1.0 ne touche pas le projet A [V] (`tests/integration/studio.test.ts:220`).

### E16 — Changer de version, avec les impacts · §25, §26 · SM-26, SM-06 · ÉTENDU

```
Passer le projet A de la version 1.0.0 à la version 1.1.0
+ 2 nouveaux documents (Fiche de risques, Guide utilisateur) · − 1 réunion supprimée (Réunion de bilan) · ~ 3 règles de la méthode modifiées · ~ 1 validation modifiée (Validation de l’étude : exception justifiée permise)
Impact sur ce projet : La Fiche de risques devient obligatoire pour ce projet (criticité Élevée). La Réunion de bilan n’est plus demandée pour ce projet.
Éléments nouveaux restés derrière le projet (à trancher un par un) :
  1 étape ajoutée avant l’étape en cours : Cadrage   ( ) À compléter   ( ) Non applicable : projet géré sous la version 1.0.0
  (« Non applicable » demande la validation du Responsable de projet : nom et date ; [Repasser en « À compléter »] ensuite, sur la fiche du projet)
Rien n’est perdu : documents validés, décisions, historique et preuves restent. L’état d’avant est gardé : tant que rien d’autre n’est fait dans le projet, vous pourrez revenir à la version 1.0.0.
[Annuler] [[Passer à la version 1.1.0]]
```
(Croquis à refaire : « Cadrage » illustre un cas ; l'Atelier 1.1.0 n'ajoute aucune étape.)
- **Q-MIGRATION** [D] D-139, D-145. Prévenir ; noter « géré sous la version x.x » plutôt que « sans objet ». **Qui valide** [D] D-145 : le **Responsable de projet** du projet ; l'Administrateur s'il n'y en a pas ; seul sur son poste, la personne elle-même ; nom et date à l'historique. **Conception** [P] : avant « Passer à la version », la liste des éléments NOUVEAUX restés derrière le projet (étape, document, réunion, point) est montrée ; POUR CHACUN, « À compléter » ou « Non applicable : projet géré sous la version ‹x.y.z› » (validé : nom, date). Jamais de « sans objet » automatique ni de nouvel état d'étape. Un élément non tranché empêche de proposer le changement.
- **Étape ajoutée avant l'étape en cours** [D] D-145, choisie « À compléter » : le projet la **rattrape sans revenir en arrière** ; ses documents deviennent attendus au prochain point de validation ; rien n'est rouvert (une étape validée n'est jamais rouverte).
- **Repasser en « À compléter »** [D] D-145 : la même personne peut changer un « Non applicable » validé en « À compléter » (bouton [Repasser en « À compléter »] sur la fiche du projet) ; l'historique garde **les deux décisions** (la première n'est pas effacée).
- **Clôture et bilan** [D] D-145 : un « Non applicable » validé **compte comme fait** ; la décision en est la preuve, visible au bilan avec la mention de la version (« projet géré sous la version ‹x.y.z› »). Où garder la décision (colonne ou table dédiée) : SM-26.
- **Garde provisoire de SM-06** (ARB-I-05), jusqu'à SM-26 : clôture sans exception possible, ligne bloquante « Après ce changement, l’étape « Cadrage » ne pourrait plus être validée et le projet ne pourrait plus être clôturé. » ; sinon, à vérifier : « Après ce changement, l’étape « Cadrage » ne pourra plus être validée : la clôture demandera une exception justifiée. » Idem pour R1 et R2.
- **Règle** (ARB-I-04, lecture précisée [P]). Une étape validée n'est jamais rouverte : l'étape suivante est la première non passée située après l'étape décidée. Une étape non passée placée avant (P1, R2) relève de la garde, puis du choix ci-dessus, et n'est jamais rendue « active ».
- **Retour.** [Revenir à la version 1.0.0] rend un état identique, dates prévues comprises, si rien n'a suivi (`project-migration.ts:231-235`) [V] ; l'instantané omet la date prévue (:33-39) : M1, corrigé par SM-06.
- **Aucune copie de sécurité promise** [V] : un changement de version garde un instantané du projet (`project-migration.ts:132-139`) ; la sauvegarde automatique (`backup/index.ts:278`) ne sert qu'aux mises à jour de la base. Fichier du projet : format 2, refusé entre postes de versions différentes (`verify.ts:343`, puis `:344`).

### E17 — Importer avec aperçu, exporter · §27 · SM-18 · ÉTENDU

```
Importer un fichier de méthode   [Choisir un fichier…]
Fichier lisible ✓ · Version ✓ · Dépendances ✓ · Une méthode « Méthode Atelier » existe déjà : ce fichier contient sa version 1.2.0 (nouvelle version de la même méthode)
Ce qui change par rapport à 1.1.0   [Annuler] [[Importer la version 1.2.0]]
```
- **Ordre.** Lisible, version, dépendances, collisions, aperçu ; rien n'est écrit avant [Importer…], ni par un import invalide. Même identifiant : nouvelle version ; autre identifiant : autre méthode, clé neuve proposée ; sans identifiant : règle actuelle (ARB-R-01). Dépendance d'une autre empreinte : bloquante (SM-18).
- **Erreurs.** « Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié. » (ARB-I-24). « Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié. »
- **Export** (lecture : aussi en lecture seule, §1). [Exporter la version 1.1.0…] ; « Exporter sans mon nom » reste (REV-ST-3, `PackDialogs.tsx:79-84`) [V]. Texte exact [P] en v1, méthodes fournies comprises : « Le fichier contient la définition de cette version, le nom de la personne qui exporte (sauf avec « Exporter sans mon nom »), la date et un code de contrôle. Sa filiation, sa note et son texte « À quels projets » n’y sont pas. » Le fichier v1 porte DÉJÀ le nom de la personne qui exporte (`pack.ts:52`, `packs.ts:46`) [V] : jamais « v1 : la méthode seule », jamais « aucun nom ». En v2, la fin devient : « Il contient aussi sa filiation, sa note et son texte « À quels projets ». » Le Journal ne garde ni chemin ni nom de fichier (ARB-R-18, SM-04).
- **Droits.** Import visible avec `studio.importPack` seulement (§1) ; partagé : `methods.importDefinition`. Qui a `studio.importPack` sans elle importe « sur ce poste seulement, sans être partagée avec l’équipe » (`PackDialogs.tsx:265-269`) [V] : gardé (D-133), critère de SM-18 [P].
- **Existe** [V] : `PackDialogs.tsx:227`, `core/studio/pack.ts:90`. **Essais** : stu-partage-import, stu-export-anonyme.

### E18 — Comparer deux projets · §39 étape 16 · SM-26, SM-16 · NEUF

```
 | Projet A (version 1.0.0) | Projet B (version 1.1.0)
Étapes | Demande → Étude → Réalisation → Bilan | les mêmes
Points | 2 | 2 (exception justifiée permise à l’Étude)
Documents obligatoires | 5, dont Analyse des données personnelles | 4
Réunions | Lancement (facultative), Bilan (obligatoire) | Lancement (facultative)
Ce qui change entre leurs versions (repris de E12)
```
- **Lecture** (ARB-R-14). On compare les projets ; la partie basse, leurs versions ; rien n'est écrit. Lecture partielle : comme E14. En-têtes de ligne et de colonne ; chaque différence en mots ; sous 640 px, deux blocs empilés [P].

## 5. Test A et Tests B à F (§48)

**Règle de compte** [P] (ARB-R-13). Une action principale est un clic qui fait avancer le parcours (écrire, ajouter, retirer, cocher : non). Seuil : moins de 10. Test A (SM-25) : 5 étapes (Demande, Étude, Réalisation, Recette, Bilan), 2 points (« Validation de l’étude » sur Étude, « Recette prononcée » sur Recette), 3 documents obligatoires (« Dossier d’étude » demandé pour « Validation de l’étude » ; « Procès-verbal de recette » demandé pour « Recette prononcée » ; « Bilan du projet » en Bilan).

Chemin (7 clics) : 1 [Créer avec un assistant] (E01b) · 2 [Suivant], nom (E03 p. 1) · 3 [Suivant], 5 étapes (p. 2) · 4 [Suivant], 2 étapes validées (p. 3) · 5 [Créer et essayer ma méthode], 3 documents (p. 4) · 6 [Publier…] (E10) · 7 [Publier définitivement la version 1.0.0 malgré 4 points à vérifier] (E11).

**Total : 7.** SM-24 y trouve 4 points à vérifier : 2 étapes vides (Demande, Réalisation), 1 étape sans point (Bilan) et 1 document obligatoire dans une étape sans point (« Bilan du projet »). Le clic 7 les nomme, en un seul clic (ARB-I-11) ; aujourd'hui une case en plus (`DraftEditor.tsx:200-203`) [V]. Compte final : sur le produit (SM-30).

**Compteur de la maquette** [P] : seuls les 7 boutons du chemin comptent ; « interrompu » si l'on quitte l'assistant, l'essai ou la publication par le menu, le sommaire ou le fil ; « Test A » remplit les 5 étapes, 2 points et 3 documents ci-dessus.

**Tests B à F** (écrans ; preuve) : B comprendre la structure (E05, E06 ; sans ouvrir un onglet des Réglages ; SM-09, SM-30) · C règle sans syntaxe (E08 ; SM-22 critère 1) · D essayer sans vrai projet (E10 ; `total_changes` inchangé ; SM-23) · E comprendre un refus (E09, E11 ; bloquant cliquable, bouton désactivé avec sa phrase ; SM-10, SM-24) · F nouvelle version, projets intacts (E11, E15, E18 ; le projet A reste en 1.0.0 ; SM-30 critère 2).

## 6. Réponses du propriétaire (D-139, D-145) et points ouverts

Les 8 questions de la Phase 0 sont répondues [D] D-139 (`DECISIONS.md:147`) ; plus aucune n'est posée :
- **Q-FORMAT** : nouvelle forme ; méthode sans nouvelle fonction : ancienne forme ; copie de sécurité automatique avant la mise à jour de la base (`backup/index.ts`). **Q-VALIDATIONS** : « obligatoire » = « bloquant », deux niveaux (E06). **Q-FOURNI** : seul un document réussi compte (E14). **Q-RETROACTIF** : garder le passé, rappeler au prochain point (E08). **Q-MIGRATION** : « À compléter » ou « Non applicable » (E16 ; précisée par D-145). **Q-DSI** : dix méthodes de référence (E01 ; précisée par D-145). **Q-MOT** : « Statut » (carte), « État » (versions) (E01, E14). **Q-RELAIS** : reprendre avec un avertissement, méthode « à vérifier », ligne au journal technique du poste ; contrôles appliqués à la publication et à l'import (ARB-R-21, SM-04 critère 6). Q-DUREES reste retirée (D-132 (2)).

**D-145 (2026-11-04), réponses du propriétaire** [D] : changement de version (validation par le Responsable de projet ; étape ajoutée avant l'étape en cours rattrapée sans retour ; « Non applicable » repassé en « À compléter », deux décisions gardées ; « Non applicable » validé compté comme fait à la clôture, mention de la version au bilan : E16) ; dix méthodes de référence visibles d'office, aucune imposée, « Méthode simple » par défaut, « Agile itératif » et « Hybride : jalons et itérations » gardées, textes avec nos mots, sources citées (E01, E13) ; durées d'étape au choix dans chaque méthode, jours de travail ou jours du calendrier (E05, E06, E14) ; aucune version installée chez le propriétaire : le premier essai sous Windows est une installation neuve (ARB-E-05 réglé ; la mise à jour depuis une version précédente, §43, se vérifie sur une version interne).

Points ouverts restants :
- [P, proposition d'ORCH, à dire au propriétaire, D-146] Défaut « jours du calendrier » pour une nouvelle méthode ou une copie (E05) ; un seul responsable de l'affichage d'office des dix : SM-31.
- [O] Où garder la décision « non applicable » (colonne `resolution` ou table dédiée) : SM-26.
- [O] Relecture des méthodes neuves (Q-STU-7), livrable 21 « à confirmer », avis juridique des marques.
- Reporté, raison : droits du Studio face à RC-16 et RC-2 (révision générale hors Studio) ; import « depuis un document » (§14).
