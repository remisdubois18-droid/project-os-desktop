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

## Demandes au coordinateur

## Limites

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune promesse que le produit ne tient pas. Exécute réellement les vérifications. Pousse souvent : la machine peut redémarrer.
