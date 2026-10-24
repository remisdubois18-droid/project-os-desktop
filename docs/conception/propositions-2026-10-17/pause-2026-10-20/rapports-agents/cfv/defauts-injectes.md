# CF-V, partie code — défauts injectés (construction du 2026-10-24)

Arbre : `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/wt-cfv` (branche locale `cfv-build`, partie de `415815a0`), code construit `1020bc10`, essai `70434736`.
Script : `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cfv/scripts/defauts_cfv.py` (repris de la sonde de la reprise 2 ; état sain lu dans l'arbre construit ; E1 à E5 et E7 ajoutés).
Pour chaque défaut : écriture du défaut, `npm run typecheck`, `npx vitest run tests/unit/connectors-verification.test.ts tests/unit/connectors-policy.test.ts --reporter=json`, rétablissement des trois fichiers (`catalog.ts`, `catalog/webdav.ts`, l'essai) contrôlé octet pour octet. `TMPDIR=…/scratchpad/cfv/tmp`.
Sorties : `…/scratchpad/cfv/defauts/<défaut>.json`, `<défaut>-typecheck.txt`, `resultats.jsonl` ; journal `…/scratchpad/cfv/defauts-journal.txt` (fin : « rétabli : prototype sain recopié et contrôlé », code 0 — le libellé « prototype » est hérité du script de la sonde : c'est l'état construit de l'arbre qui est recopié). Après le passage, `git status --short` vide.

Avant les défauts : 40 sur 40 (27 de l'essai nouveau, 13 de `connectors-policy`). À la tête sans le code : 21 rouges, 6 verts sur 27 (`tete-essai-rouge.txt` ; ne compte pas, critère (4)).

Cas : V-1 ; V-2 ; V-3 (a) à (k) de la reprise 2, (l) à (p) de la relecture 5 (M1) ; V-4 (a) à (e) ; V-5 (a) à (c), (d) de la relecture 5 (M1) ; « policy » = `tests/unit/connectors-policy.test.ts`.

| Défaut | Ce qu’il change | Contrôle de types | Vitest (code) | Cas rouges constatés | Prévu | Concordance | Exemple de message |
|---|---|---|---|---|---|---|---|
| D1 | run non contrôlé | 0 | 1 | V-3 (a) (b) (o) | V-3 (a) (b) (o) | exacte | AssertionError: expected true to be false // Object.is equality |
| D2 | date non contrôlée | 0 | 1 | V-3 (c) (d) | V-3 (c) (d) | exacte | AssertionError: expected true to be false // Object.is equality |
| D3 | libellé du fournisseur rendu pour un connecteur vérifié | 0 | 1 | V-2 ; V-4 (b) ; V-5 (c) | V-2 ; V-4 (b) ; V-5 (c) | exacte | AssertionError: expected 'vérifié sur un compte réel' to be 'vérifié (serveur simulé, application …' // Object |
| D4 | OFFICE_FILE_ENTRIES ignorée | 0 | 1 | V-4 (a) | V-4 (a) | exacte | AssertionError: expected [ …(2) ] to deeply equal [ …(2) ] |
| D5 | état non contrôlé (attribut lu sur une entrée conçue) | 0 | 1 | V-5 (a) (b) (d) | V-5 (a) (b) (d) | exacte | AssertionError: expected true to be false // Object.is equality |
| D6 | attribut ignoré (libellé de la tête) | 0 | 1 | V-2 ; V-4 (b) | V-2 ; V-4 (b) | exacte | AssertionError: expected 'testé sur serveur simulé' to be 'vérifié (serveur simulé, application …' // Object.i |
| D7 | attribut posé sur une entrée de la version (webdav) | 0 | 1 | V-1 | V-1 | exacte | AssertionError: expected [ 'webdav' ] to deeply equal [] |
| D8 | LOCAL_TESTED_LABEL ignoré | 0 | 1 | V-1 ; V-4 (a) (c) (d) (e) ; policy | V-1 ; V-4 (a) (c) (d) (e) ; policy | exacte | AssertionError: expected 'testé sur serveur simulé' to be 'testé (tests automatisés du dépôt)' // Object.is eq |
| D9 | run contrôlé par sa présence seulement | 0 | 1 | V-3 (b) (o) | V-3 (b) (o) | exacte | AssertionError: expected true to be false // Object.is equality |
| D10 | date contrôlée par sa forme seulement | 0 | 1 | V-3 (d) (p) ; V-4 (e) | V-3 (d) (p) ; V-4 (e) | exacte | AssertionError: expected true to be false // Object.is equality |
| D11 | tête non contrôlée | 0 | 1 | V-3 (e) (f) (l) (m) | V-3 (e) (f) (l) (m) | exacte | AssertionError: expected true to be false // Object.is equality |
| D12 | longueur de la tête non contrôlée | 0 | 1 | V-3 (f) (m) | V-3 (f) (m) | exacte | AssertionError: expected true to be false // Object.is equality |
| D13 | liste d’e2e vide acceptée | 0 | 1 | V-3 (g) | V-3 (g) | exacte | AssertionError: expected true to be false // Object.is equality |
| D14 | forme des e2e non contrôlée | 0 | 1 | V-3 (h) (n) | V-3 (h) (n) | exacte | AssertionError: expected true to be false // Object.is equality |
| D15 | plateforme non contrôlée | 0 | 1 | V-3 (i) | V-3 (i) | exacte | AssertionError: expected true to be false // Object.is equality |
| D16 | base non contrôlée | 0 | 1 | V-4 (c) | V-4 (c) | exacte | AssertionError: expected [ …(2) ] to deeply equal [ …(2) ] |
| D17 | auteur de la recette humaine non contrôlé | 0 | 1 | V-3 (j) ; V-4 (d) | V-3 (j) ; V-4 (d) | exacte | AssertionError: expected true to be false // Object.is equality |
| D18 | date de la recette humaine non contrôlée | 0 | 1 | V-3 (p) ; V-4 (e) | V-3 (p) ; V-4 (e) | exacte | AssertionError: expected true to be false // Object.is equality |
| D19 | recette humaine contrôlée pour les seuls fichiers Office | 0 | 1 | V-3 (j) (p) | V-3 (j) (p) | exacte | AssertionError: expected true to be false // Object.is equality |
| D20 | recette humaine omise du libellé | 0 | 1 | V-4 (b) | V-4 (b) | exacte | AssertionError: expected [ …(2) ] to deeply equal [ …(2) ] |
| D21 | attribut rend activable | 0 | 1 | V-5 (b) | V-5 (b) | exacte | AssertionError: expected true to be false // Object.is equality |
| D22 | identifiant non contrôlé | 0 | 1 | V-3 (k) | V-3 (k) | exacte | AssertionError: expected true to be false // Object.is equality |
| D23 | présence de l’attribut non contrôlée | 1 | 1 | V-1 ; V-5 (c) | V-1 ; V-5 (c) | exacte | TypeError: Cannot read properties of undefined (reading 'date') |
| E1 | tête en majuscules acceptée | 0 | 1 | V-3 (l) | V-3 (l) | exacte | AssertionError: expected true to be false // Object.is equality |
| E2 | tête sans borne haute | 0 | 1 | V-3 (m) | V-3 (m) | exacte | AssertionError: expected true to be false // Object.is equality |
| E3 | some au lieu de every sur les e2e | 0 | 1 | V-3 (n) | V-3 (n) | exacte | AssertionError: expected true to be false // Object.is equality |
| E4 | run sans ancre de début | 0 | 1 | V-3 (o) | V-3 (o) | exacte | AssertionError: expected true to be false // Object.is equality |
| E5 | date de la recette contrôlée pour les seuls fichiers Office | 0 | 1 | V-3 (p) | V-3 (p) | exacte | AssertionError: expected true to be false // Object.is equality |
| E7 | état verified accepté (seul designed refusé) | 0 | 1 | V-5 (d) | V-5 (d) | exacte | AssertionError: expected true to be false // Object.is equality |

29 sur 29 conformes à la prédiction ; défauts sans rouge : []

---

# Finitions 1 de CF-V (2026-10-24, après la relecture 1 de la construction) — défauts injectés

Arbre : même arbre, code et essai corrigés `766d0e6b` (V-3 (q) à (x), V-6 ; `null` refusé). Script :
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cfv/scripts/defauts_cfv_r1.py` (repris de `defauts_cfv.py` ;
D18, D23 et E5 récrits pour le texte corrigé, même effet ; N1 à N12 repris des formes du script de la relecture 1, `relecture-1/scripts/defauts_r1.py` ;
F1 à F3 nouveaux ; `src/backend/modules/connectors/service.ts` ajouté aux fichiers rétablis, pour N11). Même méthode : défaut, `npm run typecheck`,
les deux essais en rapport JSON, rétablissement des quatre fichiers contrôlé octet pour octet. Tableau : `scripts/tableau_r1.py`.
Sorties : `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cfv/reprise-1/defauts/` (`<défaut>.json`, `<défaut>-typecheck.txt`, `resultats.jsonl`),
journal `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cfv/reprise-1/defauts-journal.txt` (fin : « rétabli : état de l’arbre recopié et contrôlé octet pour octet », code 0) ;
`git status --short` vide après le passage.

Avant les défauts : 49 sur 49 (36 de l'essai, 13 de `connectors-policy`). Cas nouveaux : V-3 (q) e2e suivi d'un suffixe, (r) e2e précédé
d'un préfixe, (s) e2e qui remonte d'un dossier, (t) date suivie d'un suffixe, (u) date précédée d'un préfixe, (v) identifiant vide,
(w) attribut `null`, (x) recette humaine `null` hors fichier Office ; V-6 catalogue servi (`connectorCatalog()`, caldav injecté).

Défauts nouveaux : N1 à N5 et N11 (relecture 1, verts sur l'essai de la construction) ; N6 à N10 et N12 (relecture 1, déjà rouges, rejoués) ;
F1 « date sans ancre de début » (`x2026-11-02`, signalé [P] par la relecture sans être joué) ; F2 « attribut `null` non refusé »
(`v === undefined`) ; F3 « recette humaine `null` non refusée » (`h !== null` retiré).

| Défaut | Ce qu’il change | Contrôle de types | Vitest (code) | Cas rouges constatés | Prévu | Concordance | Exemple de message |
|---|---|---|---|---|---|---|---|
| D1 | run non contrôlé | 0 | 1 | V-3 (a) (b) (o) | V-3 (a) (b) (o) | exacte | AssertionError: expected true to be false // Object.is equality |
| D2 | date non contrôlée | 0 | 1 | V-3 (c) (d) (t) (u) | V-3 (c) (d) (t) (u) | exacte | AssertionError: expected true to be false // Object.is equality |
| D3 | libellé du fournisseur rendu pour un connecteur vérifié | 0 | 1 | V-2 ; V-4 (b) ; V-5 (c) ; V-6 | V-2 ; V-4 (b) ; V-5 (c) ; V-6 | exacte | AssertionError: expected 'vérifié sur un compte réel' to be 'vérifié (serveur simulé, application …' // Object |
| D4 | OFFICE_FILE_ENTRIES ignorée | 0 | 1 | V-4 (a) | V-4 (a) | exacte | AssertionError: expected [ …(2) ] to deeply equal [ …(2) ] |
| D5 | état non contrôlé (attribut lu sur une entrée conçue) | 0 | 1 | V-5 (a) (b) (d) | V-5 (a) (b) (d) | exacte | AssertionError: expected true to be false // Object.is equality |
| D6 | attribut ignoré (libellé de la tête) | 0 | 1 | V-2 ; V-4 (b) ; V-6 | V-2 ; V-4 (b) ; V-6 | exacte | AssertionError: expected 'testé sur serveur simulé' to be 'vérifié (serveur simulé, application …' // Object.i |
| D7 | attribut posé sur une entrée de la version (webdav) | 0 | 1 | V-1 ; V-6 | V-1 ; V-6 | exacte | AssertionError: expected [ 'webdav' ] to deeply equal [] |
| D8 | LOCAL_TESTED_LABEL ignoré | 0 | 1 | V-1 ; V-4 (a) (c) (d) (e) ; policy | V-1 ; V-4 (a) (c) (d) (e) ; policy | exacte | AssertionError: expected 'testé sur serveur simulé' to be 'testé (tests automatisés du dépôt)' // Object.is eq |
| D9 | run contrôlé par sa présence seulement | 0 | 1 | V-3 (b) (o) | V-3 (b) (o) | exacte | AssertionError: expected true to be false // Object.is equality |
| D10 | date contrôlée par sa forme seulement | 0 | 1 | V-3 (d) (p) ; V-4 (e) | V-3 (d) (p) ; V-4 (e) | exacte | AssertionError: expected true to be false // Object.is equality |
| D11 | tête non contrôlée | 0 | 1 | V-3 (e) (f) (l) (m) | V-3 (e) (f) (l) (m) | exacte | AssertionError: expected true to be false // Object.is equality |
| D12 | longueur de la tête non contrôlée | 0 | 1 | V-3 (f) (m) | V-3 (f) (m) | exacte | AssertionError: expected true to be false // Object.is equality |
| D13 | liste d’e2e vide acceptée | 0 | 1 | V-3 (g) | V-3 (g) | exacte | AssertionError: expected true to be false // Object.is equality |
| D14 | forme des e2e non contrôlée | 0 | 1 | V-3 (h) (n) (q) (r) (s) | V-3 (h) (n) (q) (r) (s) | exacte | AssertionError: expected true to be false // Object.is equality |
| D15 | plateforme non contrôlée | 0 | 1 | V-3 (i) | V-3 (i) | exacte | AssertionError: expected true to be false // Object.is equality |
| D16 | base non contrôlée | 0 | 1 | V-4 (c) | V-4 (c) | exacte | AssertionError: expected [ …(2) ] to deeply equal [ …(2) ] |
| D17 | auteur de la recette humaine non contrôlé | 0 | 1 | V-3 (j) ; V-4 (d) | V-3 (j) ; V-4 (d) | exacte | AssertionError: expected true to be false // Object.is equality |
| D18 | date de la recette humaine non contrôlée | 0 | 1 | V-3 (p) ; V-4 (e) | V-3 (p) ; V-4 (e) | exacte | AssertionError: expected true to be false // Object.is equality |
| D19 | recette humaine contrôlée pour les seuls fichiers Office | 0 | 1 | V-3 (j) (p) (x) | V-3 (j) (p) (x) | exacte | AssertionError: expected true to be false // Object.is equality |
| D20 | recette humaine omise du libellé | 0 | 1 | V-4 (b) | V-4 (b) | exacte | AssertionError: expected [ …(2) ] to deeply equal [ …(2) ] |
| D21 | attribut rend activable | 0 | 1 | V-5 (b) | V-5 (b) | exacte | AssertionError: expected true to be false // Object.is equality |
| D22 | identifiant non contrôlé | 0 | 1 | V-3 (k) (v) | V-3 (k) (v) | exacte | AssertionError: expected true to be false // Object.is equality |
| D23 | présence de l’attribut non contrôlée | 1 | 1 | V-1 ; V-3 (w) ; V-5 (c) ; V-6 | V-1 ; V-3 (w) ; V-5 (c) ; V-6 | exacte | TypeError: Cannot read properties of undefined (reading 'date') |
| E1 | tête en majuscules acceptée | 0 | 1 | V-3 (l) | V-3 (l) | exacte | AssertionError: expected true to be false // Object.is equality |
| E2 | tête sans borne haute | 0 | 1 | V-3 (m) | V-3 (m) | exacte | AssertionError: expected true to be false // Object.is equality |
| E3 | some au lieu de every sur les e2e | 0 | 1 | V-3 (n) | V-3 (n) | exacte | AssertionError: expected true to be false // Object.is equality |
| E4 | run sans ancre de début | 0 | 1 | V-3 (o) | V-3 (o) | exacte | AssertionError: expected true to be false // Object.is equality |
| E5 | date de la recette contrôlée pour les seuls fichiers Office | 0 | 1 | V-3 (p) | V-3 (p) | exacte | AssertionError: expected true to be false // Object.is equality |
| E7 | état verified accepté (seul designed refusé) | 0 | 1 | V-5 (d) | V-5 (d) | exacte | AssertionError: expected true to be false // Object.is equality |
| N1 | e2e sans ancre de fin | 0 | 1 | V-3 (q) | V-3 (q) | exacte | AssertionError: expected true to be false // Object.is equality |
| N2 | e2e sans ancre de début | 0 | 1 | V-3 (r) | V-3 (r) | exacte | AssertionError: expected true to be false // Object.is equality |
| N3 | nom d’e2e qui admet la barre oblique | 0 | 1 | V-3 (s) | V-3 (s) | exacte | AssertionError: expected true to be false // Object.is equality |
| N4 | date sans ancre de fin | 0 | 1 | V-3 (t) | V-3 (t) | exacte | AssertionError: expected true to be false // Object.is equality |
| F1 | date sans ancre de début | 0 | 1 | V-3 (u) | V-3 (u) | exacte | AssertionError: expected true to be false // Object.is equality |
| N5 | identifiant vide accepté | 0 | 1 | V-3 (v) | V-3 (v) | exacte | AssertionError: expected true to be false // Object.is equality |
| N6 | auteur de la recette sans trim | 0 | 1 | V-3 (j) | V-3 (j) | exacte | AssertionError: expected true to be false // Object.is equality |
| N7 | recette exigée pour les fichiers locaux au lieu des fichiers Office | 0 | 1 | V-4 (a) | V-4 (a) | exacte | AssertionError: expected [ …(2) ] to deeply equal [ …(2) ] |
| N8 | date de la recette humaine affichée à la place de celle de l’exécution | 0 | 1 | V-4 (b) | V-4 (b) | exacte | AssertionError: expected [ …(2) ] to deeply equal [ …(2) ] |
| N9 | run sans ancre de fin | 0 | 1 | V-3 (b) | V-3 (b) | exacte | AssertionError: expected true to be false // Object.is equality |
| N10 | tête affichée à la place du numéro d’exécution | 0 | 1 | V-2 ; V-4 (b) ; V-6 | V-2 ; V-4 (b) ; V-6 | exacte | AssertionError: expected 'vérifié (serveur simulé, application …' to be 'vérifié (serveur simulé, application  |
| N11 | catalogue servi : attribut retiré avant le libellé (service.ts, hors CF-V) | 0 | 1 | V-6 | V-6 | exacte | AssertionError: expected 'testé sur serveur simulé' to be 'vérifié (serveur simulé, application …' // Object.i |
| N12 | libellé qualifié aussi pour verified | 0 | 1 | V-5 (d) | V-5 (d) | exacte | AssertionError: expected 'vérifié (serveur simulé, application …' to be 'vérifié sur un compte réel' // Object |
| F2 | attribut null non refusé (v === undefined) | 0 | 1 | V-3 (w) ; V-5 (c) | V-3 (w) ; V-5 (c) | exacte | TypeError: Cannot read properties of null (reading 'date') |
| F3 | recette humaine null non refusée | 0 | 1 | V-3 (x) ; V-5 (c) | V-3 (x) ; V-5 (c) | exacte | TypeError: Cannot read properties of null (reading 'date') |

44 sur 44 conformes à la prédiction ; défauts sans rouge : []
