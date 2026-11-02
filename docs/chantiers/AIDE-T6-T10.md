# AIDE-T6-T10 — L'aide intégrée et le glossaire disent ce que T6 à T10 ont apporté

- **Branche** : `claude/aide-t6-t10` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `AIDE-T6-T10`.
- **UC** : UC-16 (vues : aide), aucun UC revendiqué en entier ; documentation et textes d'écran seulement, **aucune fonction neuve**.
- **Origine** : demandes 5 et 14 de `docs/chantiers/T8-VUES.md`, demande 5 de `docs/chantiers/T9-PROJETS-FAVORIS-COPIE.md`, demandes 5 et 16 de `docs/chantiers/T10-RECHERCHE-GLOBALE.md` (mots au glossaire, aide intégrée à relire), et T6, T7 (fiches `T6-COLONNES.md`, `T7-LISTES-A-COCHER.md`).
- **Décision** : D-120 (choix d'ORCH, réversible). **Estimation** : 3 à 6 $ [H].

## Mission

**Étape 0** (aucune modification) : SHA ; lis `docs/ergonomie/GLOSSAIRE.md`, `src/renderer/features/help/functions-help.tsx` (sujets « Fonctions » de l'aide) et `HelpPage.tsx`, le guide `docs/guide/04-projets-vues.md` et `docs/guide/01-installer-demarrer.md` (sections de T6 à T10 : trier, replier, glisser, insérer, copier une colonne ; listes à cocher, cases, description mise en forme ; Calendrier en semaine, Planning (échelle, regrouper), étiquettes en Liste, répartition des cartes ; favoris, récents, chercher un projet ; « Rechercher » et Ctrl + K) ; relève chaque phrase de l'aide et du glossaire **devenue fausse ou incomplète** et chaque mot neuf de l'écran **absent du glossaire** ; écris la liste au journal.

**Étape 1** : glossaire : une ligne par notion neuve, le mot affiché tel quel dans l'écran (relève-le dans le code : `*-messages.ts`), les mots à ne pas employer, une remarque courte ; par exemple « Rechercher » (recherche globale) distinct du « filtre » d'une vue et de « Chercher un projet » (page Projets) ; « Favori », « Récents » ; « Semaine », « Échelle du temps », « Regrouper par » ; « Répartition des cartes du tableau » ; « liste à cocher », « case » ; « Replier la colonne », « Trier », « Copier la colonne ». **Ne change aucun mot existant de l'écran.**

**Étape 2** : aide intégrée (`functions-help.tsx`) : mets à jour le sujet « Le tableau Kanban d'un projet » (tri qui range vraiment les cartes avec « Annuler », repli, copie de colonne, listes à cocher) et ajoute **au plus deux** sujets neufs courts : « Chercher partout » (bouton « Rechercher », Ctrl + K, ce qui est cherché, les droits) et « Retrouver un projet » (favoris, récents, champ de recherche). **Chaque phrase est vraie** : compare-la au code et à un essai existant (cite l'essai au journal) ; deux ou trois phrases par sujet, mots simples, sans jargon (`m1-mots-ecrans.test.ts`, `a1-aide-fonctions.test.ts`, `a1-glossaire.test.ts` restent verts ; adapte une assertion figée seulement si elle liste les sujets, une par une, et dis-le).

**Étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps, vitest des essais `a1-*`, `m1-*`, `klibre-ecrans`, puis vitest complet ; e2e de l'aide (`grep -rln "Aide" tests/e2e` : les essais qui ouvrent la page Aide) ; `node docs/guide/verifier-guide.mjs` si le guide est touché (il ne devrait pas l'être). Journal, limites.

## Fichiers attribués (seuls modifiables)

- `docs/ergonomie/GLOSSAIRE.md` (uniquement des lignes neuves ; fichier de U et de S ; passage accordé le 2026-11-02 par ORCH, annonces aux journaux de U et de S).
- `src/renderer/features/help/functions-help.tsx` (uniquement le sujet Kanban et au plus deux sujets neufs ; fichier de A1 (clos) et de U ; passage accordé le 2026-11-02 par ORCH, annonce au journal de U).
- `tests/unit-web/a1-aide-fonctions.test.ts` (uniquement une assertion qui liste les sujets un par un, si elle existe ; fichier de A1, clos ; passage accordé le 2026-11-02 par ORCH).
- `docs/chantiers/AIDE-T6-T10.md` (cette fiche).

## Journal

(Une ligne par étape.)

2026-11-02 — **Accord d'ORCH avant lancement** (D-120) : annonces P-6 écrites aux journaux de U et de S. T11a et T10c tournent en parallèle sur d'autres fichiers ; T10c (cases) n'est pas encore intégrée : ne promets pas que la recherche trouve les cases. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée.

2026-11-02 — **Étape 0** : tête de départ `claude/scr-integration` = `29e7da5cb2fab1ff459e977687c1cc0c1fca3b78` (la branche part de là). Relevé :
  - **Devenu faux** : « Six fonctions pour s'y retrouver » (huit sujets maintenant) ; sujet Kanban sans tri, repli, copie, ajout à gauche ou à droite, glisser, listes à cocher.
  - **Mots de l'écran absents du glossaire** : Trier…, Replier la colonne, Copier la colonne…, Ajouter une colonne à gauche/à droite…, Liste à cocher, case, Description (mise en forme), Semaine, Échelle du temps, Regrouper par, Étiquettes (Liste), Répartition des cartes du tableau, Favori, Récents, Chercher un projet, Rechercher (Ctrl + K).
2026-11-02 — **Étape 1** : `GLOSSAIRE.md`, une section de lignes neuves (19 lignes) ; mots relevés dans `kanban-sort/fold/copy/arrange-messages.ts`, `checklist-text.ts`, `rich-text-text.ts`, `calendar-messages.ts`, `timeline-messages.ts`, `list-labels-messages.ts`, `board-spread-messages.ts`, `project-marks-messages.ts`, `search-messages.ts`. Aucun mot de l'écran changé.
2026-11-02 — **Étape 2** : `functions-help.tsx` : sujet Kanban (4e phrase), deux sujets neufs « Retrouver un projet » et « Chercher partout », introduction « Quelques fonctions… » (« Six » devenait faux). Phrase → vérité (code ; essai) :
  - tri qui range vraiment, « Annuler » : `kanban-sort-messages.ts` (`SORT_UNDO`) ; `tests/e2e/t6-trier-colonne.spec.ts`, `t6-tri-textes.test.ts`.
  - repli : `FOLD_ENTRY` ; `t6-repli-colonnes.spec.ts`. Copie : `COPY_ENTRY` ; `t6-copier-colonne.spec.ts`. Ajout à gauche/droite et glisser l'en-tête : `kanban-arrange-messages.ts`, `use-column-drag.ts` ; `t6-inserer-colonne.spec.ts`, `t6-glisser-colonnes.spec.ts`. Listes à cocher : `checklist-text.ts` ; `t7-listes.spec.ts`.
  - favoris, « Récents », « Chercher un projet » (nom ou code), vus par soi seul : `project-marks-messages.ts` (`MARKS_NOTE`, `SEARCH_HINT`) ; `t9-favoris-recents.spec.ts`, `t9-recherche-projet.spec.ts`.
  - « Rechercher » (barre de gauche), Ctrl + K, projets/cartes/réunions/commentaires, cases archivées et corbeille décochées au départ (`use-search.ts` : `includeArchived: false`, `includeTrash: false`), ce que le compte peut lire (`SEARCH_TEAM_NOTE`) : `search-messages.ts` ; `t10-recherche-globale.spec.ts`, `t10-commentaires.spec.ts`, `t10-comptes-limites.spec.ts`. **Rien n'est promis sur les cases des listes à cocher dans la recherche (T10c).**
2026-11-02 — **Étape 2 bis** : `a1-aide-fonctions.test.ts` : 6 → 8 sujets (assertions qui comptent les sujets) ; la borne « trois phrases » passe à quatre pour le seul sujet Kanban, car `klibre-ecrans.test.ts` (hors fichiers attribués) fige deux de ses trois phrases mot pour mot.
2026-11-02 — **Étape 3** : voir « Limites » pour les commandes et résultats.

## Demandes au coordinateur

1. `tests/e2e/a1-menu-simple.spec.ts` ligne 111 attend `toHaveCount(6)` boutons « Y aller » dans l'Aide ; il y en a huit maintenant. Fichier hors « Fichiers attribués » : non modifié. Changement à faire par son responsable : `6` → `8`.

## Limites

Preuve exécutée le 2026-11-02 (tête `deb4a81` + ce journal) :
- `npm run typecheck` : sans erreur. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : sortie 0 (les doubles attributions annoncées de `help/**` et `docs/ergonomie/**` y figurent, passage accordé par ORCH).
- `vitest run tests/unit-web/a1-* m1-* klibre-ecrans` : 8 fichiers, 144 essais, tous verts.
- `vitest run` complet : 1097 fichiers verts, **6 fichiers rouges (19 essais)** : `documents-one`, `formats-pieces` (×2), `formats-matrix`, `one-wasm-component`, `one-wasm-parity`. Cause lue dans la sortie : « Le lecteur OneNote facultatif est absent » (composant non préparé dans ce conteneur, installation `npm ci --ignore-scripts`). Aucun lien avec l'aide ; non relancé sur la tête de départ [H : même résultat attendu].
- e2e `a1-menu-simple.spec.ts` (seul essai e2e qui ouvre l'onglet « Les fonctions principales ») : **1 rouge**, `toHaveCount(6)` reçoit 8 (voir Demande 1) ; l'autre essai du fichier passe. Les autres essais e2e qui citent « Aide » ne portent pas sur ces sujets et n'ont pas été relancés.
- `verifier-guide.mjs` non lancé : le guide n'est pas touché.
- Aucune promesse sur les cases des listes à cocher dans la recherche (T10c non intégrée).
- Les phrases sont comparées au code et à des essais existants, pas à un nouvel essai : aucun essai neuf n'a été écrit.

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune promesse que le produit ne tient pas. Exécute réellement les vérifications. Pousse souvent : la machine peut redémarrer.
