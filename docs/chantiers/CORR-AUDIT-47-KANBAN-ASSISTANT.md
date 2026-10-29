# CORR-AUDIT-47-KANBAN-ASSISTANT — Corrections de l'audit croisé de la vague 47 : écran du Kanban et assistant de méthodes

- **Branche** : `claude/corr-audit-47-kanban-assistant` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-16 (Kanban), UC-07 et UC-12 (assistant de méthodes et essai) ; accessibilité au clavier
- **État** : prévu le 2026-10-28 au soir (vague 47, ORCH), lancé par ORCH après le moment A. Source : audit croisé indépendant `wf_5f63dea2-19e` (cinq relecteurs en lecture seule, chaque défaut vérifié par **deux** refuteurs ; 24 défauts confirmés, 6 réfutés) sur la tête `99507c97`. Les défauts de cette fiche sont ceux des dimensions « Kanban » (7) et « assistant » (3) ; ceux des données et de la sécurité sont dans `CORR-AUDIT-47-DONNEES-SECURITE.md` (autre session, fichiers disjoints) ; la documentation est corrigée par ORCH.
- **Estimation** [H, hypothèse non calibrée] : 6 à 14 $. Le coût de ta session est lu par ORCH ; **aucun seuil en dollars ne t'arrête**. Tu t'arrêtes, en écrivant l'état en tête de cette fiche, quand une étape te laisserait un état non prouvé.
- **Statut visé** : « intégré (Linux) », jamais « vérifié » : aucun Windows, aucune personne devant l'écran, aucun lecteur d'écran réel.

## Contexte : ce que l'audit a confirmé (relu dans le code par deux refuteurs)

Chaque point cite le fichier et la ligne de la tête `99507c97` (dossier `src/renderer/features/projects/views/` pour les fichiers du Kanban) ; relis-les dans ton arbre avant de coder.

**Kanban**

1. **MAJEUR — ajout rapide : le type de la carte reste celui du tableau précédent** (`KanbanQuickAdd.tsx` ligne 56, `useState(types[0]?.key ?? view.typeKeys[0]!)` posé une seule fois). La page du projet rend la vue Kanban sans clé : passer d'un tableau Kanban à un autre du même projet **réutilise l'instance**, et les colonnes (clé = clé d'étape) et leur ajout rapide sont réutilisés dès que deux tableaux partagent des clés d'étape. L'ajout crée alors un élément d'un type qui n'est pas dans la vue : la carte n'apparaît pas sur le tableau où l'on vient d'écrire, le champ se vide comme si l'ajout avait réussi, et « Fiche complète… » ouvre une fiche de ce type. Cas réel : « Méthode hybride » 1.0.0 (« Tableau des tâches » de type `tache`, « Tableau des actions » de type `action`, mêmes cinq clés d'étape), « Méthode agile » et « Itérations courtes » (histoire et tâche). L'essai e2e de D2A bascule entre deux tableaux du **même** type : il ne joue pas ce cas.
2. **MINEUR — tableau libre sans colonne : « Colonnes » ne fait rien puis la fenêtre s'ouvre toute seule** (`KanbanView.tsx` ligne 455, `KanbanColumnsPanel.tsx` ligne 64, `KanbanModeNote.tsx` lignes 49-53). Le bouton met `panelOpen` à vrai, mais le panneau rend `null` quand il n'y a aucune colonne ; à la première colonne ajoutée, la fenêtre « Colonnes du tableau » s'ouvre d'elle-même et prend le focus.
3. **MINEUR — « Déroger… » périmé** (`KanbanView.tsx` lignes 78, 177, 401). `refused` n'est effacé que par un nouveau déplacement ou une réussite : si la carte est passée à l'étape visée par un autre chemin (la fiche), « Déroger… » ouvre la fenêtre de motif et « Confirmer » ne fait rien (le déplacement sort sur « déjà à cette étape » sans message ni fermeture).
4. **MINEUR — filtre « En retard » : déposer la carte dans une colonne terminée la fait sortir du filtre sans le dire** (`KanbanView.tsx` ligne 290, `kanban-filter.ts` lignes 151-162). L'annonce dit « position 1 sur 1 » dans la colonne d'arrivée alors que la carte disparaît ; au clavier, le focus est perdu. D2A ne traite la sortie du filtre que pour la pose d'une étiquette.
5. **MINEUR — ajout rapide : Échap, « Annuler » ou « Fiche complète… » font perdre le focus au clavier** (`KanbanQuickAdd.tsx` lignes 63-67 et 169) : le formulaire est démonté sans rendre le focus (les panneaux voisins le font : `KanbanColumnsPanel.tsx` lignes 75-83).
6. **MINEUR — filtre : « Effacer » du bandeau, ou la pose d'une étiquette qui fait sortir la carte, laissent le focus sur la page** (`KanbanFilterBar.tsx` ligne 64 ; fenêtre « Étiquettes » rendue au niveau du tableau).
7. **MINEUR — étiquette retirée alors qu'elle est cochée dans le filtre** (`KanbanView.tsx` ligne 152, `kanban-filter.ts` lignes 81 et 94-97, `KanbanFilterBar.tsx` lignes 52 et 95) : `filter.labelIds` n'est jamais recalé sur les étiquettes qui existent ; l'identifiant reste, le filtre reste actif, **toutes** les cartes sont masquées, le bandeau dit « N cartes masquées par le filtre » sans critère et la fenêtre « Filtrer » n'a plus rien de coché à décocher (aussi quand l'étiquette est retirée depuis un autre poste).

**Assistant de méthodes et essai (E1)**

8. **MINEUR — l'essai compte les retards avec la date UTC, le vrai tableau de bord avec la date locale** (`src/renderer/features/studio/TrialPanel.tsx` ligne 304, `new Date().toISOString().slice(0, 10)` ; le tableau de bord, le planning et les listes passent par `toIsoDate(new Date())` de `src/core/domain/dates.ts`). À Paris, entre minuit et 1 h (hiver), l'essai et le vrai tableau de bord ne donnent pas le même nombre de cartes en retard.
9. **MINEUR — retirer le premier nom de « Autre chose » reporte ses choix des étapes 3 et 4 sur le nom suivant** (`src/renderer/features/studio/guided-flow.ts` lignes 132-151, clés `autre:<position>` de `answers.kinds` dans `src/core/studio/guided.ts` ligne 96) : `withOtherNames` ne renumérote pas ; les choix du nom retiré (étapes, tableau libre, informations) passent au nom qui prend sa place, ceux de ce nom sont jetés.
10. **MINEUR — un calendrier décoché et grisé à la page 6 est quand même construit, et l'échéance décochée est rajoutée** (`guided-flow.ts` lignes 159-163, `CreateMethodWizard.tsx` ligne 432, `guided.ts` lignes 600-611) : `withInfo` ne retire pas « calendar » ni « timeline » de `answers.views` quand les deux informations de date sont décochées ; si Liste et Kanban sont aussi décochées, « Suivant » reste actif et le brouillon contient un calendrier.

**Défaut réfuté par l'audit (ne le rouvre pas)** : « l'essai ne compte jamais en retard une carte sans étapes qui porte l'échéance, contrairement au vrai moteur ».

## Mission

Pour **chaque** point : **essai rouge d'abord**, constaté rouge et cité ; correction minimale, sans changer un autre comportement ; essai vert ; une ligne de Journal ; **un commit par point** (ou par groupe de points qui partagent exactement la même cause, dit au Journal). Textes visibles en français clair, sans jargon interne, **sans mot du glossaire** (`docs/ergonomie/GLOSSAIRE.md`, `GLOSSAIRE_METHODES.md`), jamais d'icône sans accord. **Aucune règle de sécurité n'est affaiblie.**

Orientations (tu les ajustes si le code te montre mieux, et tu le dis) :

1. **Ajout rapide** : le type d'une carte créée vient de la vue **courante** (recalé quand `view.typeKeys` change, ou instance de la vue/des colonnes réinitialisée par une clé propre à la vue). Essai : deux tableaux d'un même projet, types différents, mêmes clés d'étape, jeu de données de « Méthode hybride » ; une carte ajoutée depuis le second tableau est du type du second **et** s'affiche sur lui ; « Fiche complète… » ouvre une fiche du bon type ; un titre à moitié saisi ne passe pas d'un tableau à l'autre.
2. **« Colonnes » sans colonne** : ne montre pas un bouton qui ne fait rien (le masquer, ou ouvrir un panneau qui dit quoi faire), et ne garde pas `panelOpen` vrai quand rien ne s'est ouvert.
3. **« Déroger… »** : l'état `refused` suit l'état réel des cartes (effacé quand la carte a changé d'étape) ; un « Confirmer » qui ne peut rien faire ne laisse jamais la fenêtre ouverte et inerte (fermeture et phrase claire).
4. **Sortie du filtre par un déplacement** : l'annonce dit la vérité (« n'est plus affichée : elle ne correspond plus au filtre », comme à la pose d'une étiquette) et le focus va à un contrôle sensé (le tableau, l'en-tête de la colonne d'arrivée ou la carte suivante : ta décision, dite).
5. **Focus de l'ajout rapide** : après Échap, « Annuler » et « Fiche complète… » (et à la fermeture de la fiche), le focus revient au bouton « + Ajouter une carte » de la colonne.
6. **Focus du filtre** : après « Effacer », et après une pose d'étiquette qui fait sortir la carte, le focus est rendu à un contrôle visible (le bouton « Filtrer » ou le tableau).
7. **Filtre et étiquettes retirées** : `filter.labelIds` est recalé sur les étiquettes existantes (en s'appuyant sur ce qui existe déjà, sans écrire une seconde source de vérité) ; une étiquette retirée sort du filtre, avec une phrase dans la zone d'état (« Le filtre par l'étiquette « Urgent » a été retiré : elle n'existe plus ») ; si le filtre devient vide, le bandeau disparaît.
8. **Date de l'essai** : même fonction de date que le vrai tableau de bord ; essai qui force un fuseau (variable `TZ` du processus d'essai, **dans l'essai seulement**, jamais dans le produit) et compare avec `computeCockpit` à la même date.
9. **Noms de « Autre chose »** : retirer un nom renumérote (ou ré-indexe) ses choix ; ceux des autres noms restent attachés à **leur** nom. Essai de l'enchaînement réel des gestes (ajouter deux noms, régler le premier en tableau libre, ajouter une information au second, retirer le premier).
10. **Calendrier et échéance** : quand les informations de date sont décochées, les vues qui en dépendent sont retirées de `answers.views` ; l'échéance décochée n'est pas rajoutée ; « Suivant » (page 6) reflète une vue réellement construite ; essai de l'enchaînement réel (cocher Calendrier, revenir, décocher les dates, page 6, récapitulatif).

Une **relecture adversariale** de ton propre diff, une passe, avec ces questions : la correction d'un point en défait-elle un autre (l'ordre des cartes, le rang d'un dépôt parmi des cartes masquées, la limite de cartes, les compteurs, les annonces, le clavier Alt + flèches) ? un focus rendu peut-il voler le focus pendant une saisie ? un essai qui passait repose-t-il sur le comportement que tu changes (alors adapte-le, cite-le, n'affaiblis aucune assertion de sens) ?

**Preuve** : essais rouges puis verts, sorties citées (avec le nombre d'essais **ignorés**) ; `npm run typecheck` des deux projets ; `npm run lint:boundaries` ; `npm run lint:overlaps` ; vitest, commande exacte et fichiers réellement exécutés listés : `npx vitest run corr-audit-47 d1a- d1b- d2a- d2b- e-methode tests/unit-web migrations-frozen` ; e2e après `node scripts/build.mjs` : `corr-audit-47-kanban`, `d1a-kanban-ordre`, `d1b-kanban-colonnes`, `d2a-kanban-etiquettes-filtres`, `d2b-kanban-commentaires-pieces`, `e-methode-assistant`, `e-methode-essai`, `tranche1`, **deux passes** (les deux essais de `d1a-kanban-ordre` aux lignes 237 et 432 sont connus pour être sensibles au temps : rejoue seuls avant de conclure). **Dans un essai e2e, n'emploie jamais `check()` ou `uncheck()` sur une case dont l'état vient de l'écriture au serveur : clique, puis attends l'état.** Pas de lancement complet de vitest ni des e2e : ORCH les lance à l'intégration. Captures relues (dis ce que tu y vois).

**Hors mission** : le serveur, la réplication, les droits, le Journal (autre fiche) ; l'aide intégrée et le glossaire (ORCH) ; « Voir » une pièce (D2B-bis) ; de nouvelles fonctions du Kanban ; les raisons de refus du moteur partagé (« objet », « workflow ») ; Windows.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/projects/views/KanbanView.tsx` (uniquement les correctifs 2, 3, 4, 6 et 7 ; fichier de D1A, D1B, D2A et D2B ; passage accordé le 2026-10-28 par ORCH, P-6)
- `src/renderer/features/projects/views/KanbanQuickAdd.tsx` (uniquement les correctifs 1 et 5 ; passage accordé le 2026-10-28 par ORCH, P-6)
- `src/renderer/features/projects/views/KanbanFilterBar.tsx` (uniquement les correctifs 6 et 7 ; passage accordé le 2026-10-28 par ORCH, P-6)
- `src/renderer/features/projects/views/KanbanModeNote.tsx` et `src/renderer/features/projects/views/KanbanColumnsPanel.tsx` (uniquement le correctif 2 ; fichiers de D1B ; passage accordé le 2026-10-28 par ORCH, P-6)
- `src/renderer/features/projects/views/kanban-filter.ts` et `src/renderer/features/projects/views/kanban-filter-messages.ts` (uniquement les correctifs 4 et 7 ; fichiers de D2A ; passage accordé le 2026-10-28 par ORCH, P-6)
- `src/renderer/features/studio/TrialPanel.tsx` (uniquement le correctif 8 ; passage accordé le 2026-10-28 par ORCH, P-6)
- `src/renderer/features/studio/guided-flow.ts` (uniquement les correctifs 9 et 10 ; passage accordé le 2026-10-28 par ORCH, P-6)
- `src/renderer/features/studio/CreateMethodWizard.tsx` et `src/core/studio/guided.ts` (uniquement ce que les correctifs 9 et 10 exigent ; passage accordé le 2026-10-28 par ORCH, P-6)
- Essais nouveaux : `tests/unit-web/corr-audit-47-kanban.test.ts`, `tests/unit-web/corr-audit-47-assistant.test.ts`, `tests/unit/corr-audit-47-assistant-gestes.test.ts`, `tests/e2e/corr-audit-47-kanban.spec.ts`
- `docs/chantiers/CORR-AUDIT-47-KANBAN-ASSISTANT.md` (cette fiche)

**Pas touchés, et à ne pas toucher** : `src/backend/**`, `src/core/contracts/**`, `src/core/access/**`, `src/renderer/features/help/**`, `docs/guide/**`, le registre, `docs/DECISIONS.md`, `docs/STATUS.md`, `src/renderer/features/projects/ProjectPage.tsx` (si la clé de la vue y manque, écris la demande : tu corriges dans les fichiers de ta liste), les essais existants (rejoués, jamais modifiés ; **sauf** un essai que ton correctif rend rouge **par construction** : cite-le un par un en « Demandes », ne l'adapte qu'après l'accord écrit d'ORCH au Journal). Tout autre fichier : écris la demande en « Demandes au coordinateur » et continue sans.

## Journal

2026-10-28 — Fiche écrite par ORCH d'après le résultat de l'audit croisé `wf_5f63dea2-19e` (défauts confirmés par deux refuteurs).
2026-10-28 — Point 9 (noms de « Autre chose »). Rouge constaté : `npx vitest run tests/unit/corr-audit-47-assistant-gestes.test.ts` → « expected 'free' to be 'default' » (le second nom héritait du tableau libre du premier retiré). Cause : `withOtherNames` ne renumérotait pas les clés `autre:<position>`. Correction : `withOtherNames(a, noms, retiré?)` jette les choix du nom retiré et fait reculer ceux des suivants ; l'écran (`CreateMethodWizard.tsx`, bouton « Retirer le nom N ») passe la position. Vert : 2 essais.
2026-10-28 — Point 10 (calendrier et échéance). Rouge constaté (même commande) : « expected [ 'list', 'timeline', 'calendar' ] to deeply equal [ 'list' ] », « pageProblem … expected null not to be null ». Cause : `withInfo` ne retirait pas `calendar`/`timeline` de `answers.views`. Correction : `withInfo` ne garde que les vues que `viewAvailability` (source unique) déclare disponibles ; l'échéance n'est donc plus rajoutée et « Suivant » (page 6) reflète une vue réellement construite. Vert : 5 essais du fichier. Points 9 et 10 : deux commits séparés (causes distinctes, même fichier).
2026-10-28 — Point 8 (date de l'essai). Rouge constaté : `npx vitest run tests/unit-web/corr-audit-47-assistant.test.ts` → « expected '2026-01-15' to be '2026-01-16' » (TZ=Europe/Paris forcée dans l'essai seulement, horloge simulée 23 h 30 UTC). Correction : `TrialPanel.tsx` utilise `toIsoDate(new Date())` comme le tableau de bord. Vert : 2 essais (dont retard de l'essai = `computeCockpit` à la même date) ; 113 essais e-methode inchangés verts.
2026-10-29 — Essais Kanban écrits d'abord, constatés ROUGES (`node scripts/build.mjs` puis `node scripts/run-e2e.mjs corr-audit-47-kanban` : 8 échoués sur 8, chacun pour la raison du défaut) : point 1 « titre de la carte » encore présent après le changement de tableau (Expected 0, Received 1) ; point 5 focus « inactive » après Échap ; point 2 fenêtre « Colonnes » ouverte seule (dialog Expected 0, Received 1) ; point 3 « Déroger… » encore là (Expected 0, Received 1) ; point 4 annonce « A-1 est maintenant en position 1 sur 1 dans « Terminée ». » ; point 6 focus « inactive » (pose d'étiquette, puis « Effacer ») ; point 7 bandeau encore là (Expected 0, Received 1). Le fichier des essais est livré dans un seul commit (il couvre les points 1 à 7) ; chaque correction a ensuite son commit et sa ligne.

## Demandes au coordinateur

(La session les ajoute ici, numérotées, avec le chemin du fichier concerné.)

## Limites

(La session écrit ici ce qu'elle n'a pas pu forger, mesurer ou corriger, et ce qui n'est prouvé que par lecture.)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier. Ne lance jamais `git stash` ni `git checkout <réf> -- .` dans ton dépôt de travail.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » ou « vérifié » sans preuve exécutée.
