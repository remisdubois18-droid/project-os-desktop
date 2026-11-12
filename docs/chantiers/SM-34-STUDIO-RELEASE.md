# SM-34-STUDIO-RELEASE — Documentation, notes de version, release, recette finale (§42 à §46, §57)

- **Branche** : `claude/sm-34-studio-release`, depuis la tête `10a66ffd` (D-211 ; tous les lots du Studio clos jusqu’à D-210).
- **Identifiant de chantier** : `SM-34-STUDIO-RELEASE` (lot SM-34 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, critères (1) à (8) ; `docs/studio/MISSION_STUDIO.md` §42 à §46, §57 ; ARB-E-03, ARB-R-11 de `docs/studio/phase0/ARBITRAGE.md`).
- **UC** : aucun UC neuf. Le lot ferme le Studio (UC-07 à UC-14, UC-19, UC-20, UC-22 touchés par la documentation et la recette) sans nouvelle fonction de l’application, sauf trois petits correctifs reçus (R2, R6, SM-30 D3) et, si ARB-R-11 le permet, la visibilité d’office des méthodes de référence au format 2 dans la galerie.
- **Décisions citées** : D-211 (lancement), D-206 (galerie, ARB-R-11), D-208 (D3 captures, D5 registre), D-210 (R2, R6, SM-30 D3, SM-29 R4), D-139 (réponses du propriétaire), D-145 (jours de travail).
- **Dépend de** : tous les lots du Studio (clos). **Estimation** : 15 à 30 $ [H] (plan), hors essai Windows et temps du propriétaire.
- **Rien n’est vu par une personne, rien n’est essayé sous Windows.** Tout ce qui est « vérifié » ici l’est sous Linux, dans le conteneur, par une commande exécutée et citée.

## Légende

**[D]** décision citée · **[V]** vérifié (lu ou exécuté, commande citée) · **[H]** hypothèse · **[P]** proposition, réversible · **[O]** point ouvert.

## Inventaire de départ ([V] lu à `10a66ffd`) : §42 à §46 et §57, un par un

### §42 — Documentation

| Exigence | État réel | À faire |
|---|---|---|
| Guide : créer une méthode | `docs/guide/03-methodes-studio.md` (559 lignes, un chapitre pour tout le Studio) : sections « Créer une méthode : quatre chemins », « Créer ma méthode en sept pages ». Pas de page séparée. | Une page courte et visuelle (`docs/guide/studio/`). |
| Ajouter une étape | Section « Frise des étapes » du chapitre 3. | Une page. |
| Ajouter un document | Section « Documents attendus » dans `05-phases-jalons.md:113`. | Une page. |
| Créer une règle | Section « Règles de la méthode « Si… alors… » » dans `05-phases-jalons.md:153`. | Une page. |
| Essayer sa méthode | Section « Essayer ma méthode » du chapitre 3. | Une page. |
| Publier | Section « Vérifier et publier » du chapitre 3. | Une page. |
| Créer une nouvelle version | Section « Publier et versionner » du chapitre 3. | Une page. |
| Migrer un projet | Section « Migrer un projet vers une nouvelle version » du chapitre 3. | Une page. |
| Captures | 120 fichiers dans `docs/guide/images` ; `CAPTURES_A_RELIRE.md` ne parle que des captures R-48. Plusieurs captures du Studio montrent encore « Phases » (D-208 D3). | Liste exacte des captures à refaire par une personne (`CAPTURES_A_RELIRE.md`). |
| Documentation technique, 9 sujets | `docs/studio/STUDIO_ARCHITECTURE.md` (108 lignes, architecture) ; ADR-0019 à ADR-0029 dans `docs/ARCHITECTURE_DECISIONS.md` (contrat, points, documents, fichier, réunions, modèle, règles, essai, assistant, contrôles, changement de version) ; `docs/CONTRACTS.md`. Aucun document ne couvre les 9 sujets de façon rangée (architecture, modèle de données, moteur de règles, versionnement, migrations, format import/export, extension future, tests, sécurité). | Un dossier `docs/studio/technique/` : neuf pages, chacune citant le code et les ADR existants (pas de règle recopiée). |

### §43 — Préparation de la release

| Exigence | État réel | À faire |
|---|---|---|
| Versionner le produit | `package.json` : `0.9.0` ; aucune étiquette git (`git tag` vide) ; historique de 170 commits. | Proposer le numéro dans les notes de version ; ne pas fixer à la place d’ORCH. |
| Vérifier toutes les migrations | Migrations `core.0014` à `core.0017` du Studio (`src/backend/modules/core/migrations.ts:405-479`) ; essais SM-21 (`sm21-mise-a-jour`, `sm21-restauration-studio`). | Rejouer ; liste des migrations à sens unique pour les notes. |
| Vérifier le packaging | `npm run dist:linux`, `dist:win` (scripts). Rien rejoué pour le Studio. | Essayer `dist:linux` dans le conteneur si le réseau le permet ; sinon le dire. |
| Installation propre | Espace créé à vide par les essais d’intégration ; rien de nommé « installation propre ». | Essai neuf `tests/integration/sm34-*`. |
| Mise à jour depuis la version précédente | Espace « avant Studio » de SM-02 (`tests/fixtures/espace-reference/`, fabriqué avant `core.0014`) ; `sm21-mise-a-jour.test.ts`. | Essai de bout en bout avec la procédure écrite ; version installée : aucune désignée (dire). |
| Sauvegardes et restauration | `backup/index.ts`, `sm21-restauration-studio`. | Procédure écrite + essai de restauration d’une sauvegarde d’avant le Studio. |
| Toute la suite de tests | vitest et e2e (voir « Fin »). | Exécuter en fin de lot. |
| Notes de version | Aucun fichier. | `docs/studio/NOTES_DE_VERSION.md`. |

### §44 — Retour arrière

| Exigence | État réel | À faire |
|---|---|---|
| Copie de sécurité avant migration | Faite par `backup/index.ts` (« before-migration »), prouvée par SM-21 (2) et (4). | Citer. |
| Version précédente | Aucune version installée désignée. | Dire ; la procédure explique quoi garder. |
| Procédure de restauration | Aucune procédure écrite pour le Studio. | `docs/exploitation/RETOUR_ARRIERE_STUDIO.md` **essayée** dans le conteneur ; liste pas à pas Windows pour le propriétaire. |
| Contrôle d’intégrité | `backup.inspect` (valide, motif, migrations). | Intégré à la procédure. |

### §45 — Recette finale

Liste exhaustive à écrire : `docs/studio/RECETTE_FINALE.md`, une ligne par entrée du §45 (fonctionnel 11, UX 4, technique 5, compatibilité 4), chacune avec preuve (essai, commande, résultat) ou « non vérifié ». Sources de preuves déjà là : SM-30 (parcours), SM-29 (finitions, performances), SM-21, SM-26, SM-23. « Utilisateur débutant / expert » : une personne non informaticienne doit le faire (SM-30, §48) → écrit tel quel.

### §46 — Mise en production (cinq zéros)

| Critère | État | À faire |
|---|---|---|
| 0 test critique en échec | Échecs connus du conteneur : `formats-matrix`, `documents-one`, `formats-pieces`, `one-wasm-*` (ENV, hors Studio). | Rejouer et classer. |
| 0 migration non testée | `core.0014` à `core.0017` | Une ligne par migration avec son essai. |
| 0 vulnérabilité critique connue | ARB-E-03 : relevé du 2026-11-03, 0 critique, 4 hautes ; MAJ-DEPENDANCES-SECURITE clos. | Audit complet refait, commandes citées. |
| 0 erreur bloquante connue | — | Rapport d’audit §57. |
| 0 perte fonctionnelle identifiée | — | Parité SM-02 (essai) citée. |

### §57 — Audit final

Aucun rapport rangé. À faire : `docs/studio/AUDIT_FINAL_SM34.md` (bugs, incohérences, dette, UX, sécurité, migrations, régressions, cas limites, dépendances inutiles, code mort, fonctions partielles), par une **relecture indépendante** (agent en lecture seule, hors de ma production), chaque défaut corrigé ou écrit.

## Reçu de D-211, un par un

| # | Reçu | État réel | Décision de départ |
|---|---|---|---|
| 1 | Galerie : méthodes de référence au format 2 d’office | `gallery.ts:169` : `REFERENCE_METHOD_KEYS` ne contient que les six méthodes de version 1 (`pret.etapes`… `pret.services`) ; AgilePM et SAFe (SM-36) et les `2.0.0` ne sont pas listés. ARB-R-11 : « aucune version v2 publiée dans un espace réel avant la livraison ; le format reste révisable jusqu’à SM-34 ». | **[P pour ORCH]** les montrer d’office à la livraison ; **faire** seulement si la recette du §45 est verte (la règle ARB-R-11 vise la publication, pas la visibilité dans une galerie ; une carte « pas encore dans l’espace » n’écrit rien). Voir l’étape 6. |
| 2 | Dialogue de la bibliothèque : mention de version sur deux cartes de même nom | `LibraryDialog.tsx` à lire à l’étape 6. | À faire avec le point 1. |
| 3 | Captures qui montrent « Phases » | `CAPTURES_A_RELIRE.md` : captures R-48 seulement. | Liste exacte (fichier, section du guide, ce qu’il faut refaire, commande de régénération). Je ne les refais pas : « à refaire par une personne ». |
| 4 | Registre : lignes `actif` anciennes | 77 lignes contiennent « actif » ; lignes K, N, R, U, S, SD, DATA, FORMATS, CF, PIL, QA, Q, SEC, SAV, CAL-JOURS-DE-TRAVAIL listées ci-dessus. | Une ligne par ligne : fermer ou transférer (P-5), avec la décision qui la clôt ; aucune fermeture sans preuve que les fichiers sont clos. |
| 5 | R2 : une seule fonction de chemin d’un document | `methods.ts` recopie `documents/folder.ts` (à relire). | Essai rouge, mutation, un seul responsable. |
| 6 | R6 : instruments de relevé en double | `tests/e2e/helpers/sm29-releves.ts` et `tests/qualite/studio-performance.spec.ts`. | Une seule aide. |
| 7 | SM-30 D3 : phrase « devient facultatif » pour un document nouveau | Fichier à retrouver. | « … est ajouté (facultatif) pour ce projet » ; essai rouge d’abord. |
| 8 | Questions au propriétaire | `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` absent. | À écrire : thème sombre, marques et éditions, SM-22 D6, points ouverts de D-196 à D-210 qui demandent une décision métier. |

## Fichiers attribués (liste FERMÉE ; tout autre fichier = Demande)

- **Documentation neuve** : `docs/guide/studio/` (huit pages et un sommaire), `docs/studio/technique/` (neuf pages), `docs/studio/NOTES_DE_VERSION.md`, `docs/studio/RECETTE_FINALE.md`, `docs/studio/AUDIT_FINAL_SM34.md`, `docs/studio/AUDIT_DEPENDANCES_SM34.md`, `docs/exploitation/RETOUR_ARRIERE_STUDIO.md`, `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md`, cette fiche.
- **Documentation existante (retouches nommées)** : `docs/guide/CAPTURES_A_RELIRE.md`, `docs/guide/README.md` (renvoi), `docs/guide/03-methodes-studio.md` (renvoi), `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` (lignes anciennes et ligne SM-34), `docs/chantiers/README.md` (ligne du lot), `docs/STATUS.md`, `docs/studio/STUDIO_DEVELOPMENT_STATUS.md`, `docs/studio/STUDIO_ARCHITECTURE.md` (renvoi), `docs/DECISIONS.md` (proposition pour ORCH).
- **Code (étroit)** : `src/core/studio/gallery.ts`, `src/renderer/features/studio/LibraryDialog.tsx`, `src/backend/modules/core/methods.ts` et `src/backend/modules/documents/folder.ts` (R2, retouche d’une fonction), `src/backend/modules/core/project-migration.ts` (phrase de SM-30 D3, retouche d’une fonction ; trouvé par la revue de lancement, ajouté ici avant tout code), les aides d’essais de R6 (`tests/e2e/helpers/sm29-releves.ts`, `tests/qualite/studio-performance.spec.ts`).
- **Retouche de plus (annoncée avant tout code)** : `src/backend/workspace/integrity.ts` (la fonction de chemin y est définie : le module `core` ne peut pas importer le module `documents`, `lint:boundaries` l’a refusé au premier essai ; fichier de DATA, clos et transféré à COORD) ; `folder.ts` la reprend par un `export … from`.
- **Essais neufs** : `tests/integration/sm34-*`, `tests/unit/sm34-*`, `tests/unit-web/sm34-*`.
- **Jamais** : les contrats, les méthodes fournies (figées), les migrations, `Expression_Besoin`, une règle propre à une organisation.

## Demandes au coordinateur (ORCH)

- **D1** — ligne `SM-34-STUDIO-RELEASE` au registre (je l’inscris `actif`, moment A de ce lancement) et au tableau de `docs/chantiers/README.md`.
- **D2** — numéro de version du produit (0.9.0 aujourd’hui) : proposition dans les notes de version, non appliquée.
- **D3** — entrée `D-212` pour ce lot : texte proposé en fin de fiche.

## Règles de travail

`CLAUDE.md` ; essai rouge d’abord et mutation constatée pour tout code ; `npm run typecheck` à 0 à chaque commit ; `lint:boundaries` et `lint:overlaps` propres ; apostrophe ’ ; « Étape », « Statut », « État », « exception justifiée », « fourni » / « tenue » ; aucun « (s) ». Pousser après l’étape 0 et après chaque étape.

## Plan des étapes

0. Fiche (ce commit). 1. Audit des dépendances (ARB-E-03). 2. Retour arrière : procédure, essai de restauration, essai installation propre et mise à jour. 3. Corrections de code reçues (R2, R6, SM-30 D3). 4. Documentation technique (9 sujets) et guide (8 pages). 5. Registre, captures à relire, questions au propriétaire. 6. Galerie (après la recette). 7. Recette §45, rapport d’audit §57, notes de version, STATUS. 8. Suites complètes, restitution.

## Journal

(Une ligne par étape : SHA, constats [V], rouges constatés, mutations, écarts à la fiche, preuves.)

2026-11-12 — **Étape 0.** Départ `10a66ffd`, branche `claude/sm-34-studio-release`. `npm ci` fait (375 paquets), `npm run typecheck` : 0 erreur. Contrôle `check-overlaps --chantier SM-34-STUDIO-RELEASE` : « Chantier inconnu » (aucune ligne au registre : D1). Historique git tronqué à 170 commits et sans étiquette : aucune « version installée d’avant le Studio » n’existe comme code à reconstruire ; l’espace « avant Studio » est l’archive de SM-02, fabriquée par le code d’avant `core.0014`.

2026-11-12 — **Étape 1 (audit des dépendances).** `docs/studio/AUDIT_DEPENDANCES_SM34.md` : `npm audit` 9 alertes (0 critique, 0 haute, 6 moyennes, 3 basses), `--omit=dev` 0 ; `npm run licenses` sortie 0 ; neuf alertes jugées une par une (outil de construction seulement, rien de livré) ; aucune dépendance directe inutilisée. Aucune mise à jour faite (proposée aux questions).

2026-11-12 — **Revue indépendante de lancement (moment A, agent en lecture seule).** Verdict : **« chevauchement à résoudre »** pour `methods.ts`, `project-migration.ts`, `documents/folder.ts` et `docs/guide/**` (files d’UC08 et de SD, chantiers non relancés), libres pour tout le neuf, `gallery.ts`, `LibraryDialog.tsx`, les aides d’essais. Constats retenus : (2) R2 : la copie est à `methods.ts:864` (`damagedTemplateIssues`) ; (3) R6 : la spec de qualité garde `releveContraste` et `releveFocus` ; (4) `sm12-galerie.test.ts:97` fige les six clés : à adapter avec la galerie ; (5) `project-migration.ts` (~150) porte la phrase de SM-30 D3 : ajouté à la liste fermée. Non vérifié par la revue : ancêtres de branches (clone superficiel), troisième copie éventuelle des relevés dans `studio-*.ts`. **Suite donnée** : le passage de SM-34 sur ces fichiers (une retouche de fonction chacun) est inscrit au tableau d’ordre de passage du registre, état `corrigé sur branche`, **levé seulement par l’intégration vérifiée** (P-5) ; il s’appuie sur la décision D-211 d’ORCH, qui nomme R2, R6 et SM-30 D3 ; je ne touche à aucun autre fichier de ces zones.

2026-11-12 — **Registre (D-208 D5, lignes `actif` anciennes), une ligne par ligne.** Fermées (`clos`) avec la décision citée dans la ligne : **R, U, S, Q, QA, DATA, FORMATS** (sessions Codex et Devin arrêtées par le propriétaire, reprise par la coordination seule le 2026-10-14, `STATUS.md` en-tête ; branches `codex/*` absentes), **N** (X1 et X2 intégrés, `ecedcf3`), **CAL-JOURS-DE-TRAVAIL** (D-182, D-189). **K : non fermée** : la fonction `UC42.epinglage-point` (CH-56, fichiers de SD et d’AP) lui reste attribuée ; fermer K la rendait orpheline ou ravivait CH-56. **SD, CF, PIL, SEC, SAV : non fermées** — aucune décision de clôture trouvée ; SD et CF sont en pause (« arrêt général maintenu », `DECISIONS.md`), leur travail n’est pas terminé : décision de clôture **à ORCH** (question dans `QUESTIONS_PROPRIETAIRE_STUDIO.md`, section ORCH). Quatorze fonctions dont le responsable est devenu clos (FMT.one-composant, UC38.qualification-windows, UC40.fournisseurs-documents, UC23.formats-suites, UC21.mesure-electron-windows, UC42.fichiers-c5, UC42.partage-enregistrements, UC42.replication-partielle, UC30.reunions-partagees, UC21.extremites-remplacement, ERGO.ecran-projet, ERGO.ecrans-prioritaires, TECH.integrite-audit, et la ligne de K ci-dessus laissée) : **13 transférées à COORD** (P-1) avec la mention dans la ligne. `npm run lint:overlaps` : **sortie 0**, 0 bloquant nouveau, 0 connu (110 « à examiner », information).

2026-11-12 — **Limite du contrôle** : `node scripts/controle/check-overlaps.mjs --chantier SM-34-STUDIO-RELEASE` (avec fusion à blanc de 413 branches) s’arrête par manque de mémoire de Node (« OOMErrorHandler ») dans ce conteneur ; le mode statique (`lint:overlaps`) passe. Le contrôle avec fusion à blanc n’est donc **pas** vérifié ici (à refaire sur un poste avec plus de mémoire ou avec `NODE_OPTIONS=--max-old-space-size`).

2026-11-12 — **Étape 2 (retour arrière).** `docs/exploitation/RETOUR_ARRIERE_STUDIO.md` (procédure, preuve, liste pas à pas Windows pour le propriétaire). Essai neuf `tests/integration/sm34-retour-arriere.test.ts` : **3 verts** — installation propre ; mise à jour de l’espace « avant Studio » (SM-02) sans perte, copie « before-migration » restaurée dans un dossier vide à l’état d’avant (migrations et lignes identiques, écriture d’après absente), remise à jour refaite ; quatre migrations du Studio sans retour. Mutation constatée : motif de la copie `before-migration` → `manual` : l’essai de retour arrière rouge ; annulée. Essai écrit après le procédé (la procédure existait par SM-21), non rouge d’abord — dit. Limite : l’ancien exécutable n’est pas rejoué.

2026-11-12 — **Étape 3a (R2, une seule fonction de chemin d’un document).** Rouge d’abord : `tests/unit/sm34-chemin-document.test.ts` (2 rouges sur 3 : `methods.ts` ne l’appelle pas, recopie `DOCUMENTS_FILES_PREFIX` et `documentsFolderOf`). Premier code : import de `documents/folder.ts` dans `methods.ts` → **`lint:boundaries` refuse** (« le module backend « core » ne peut pas importer « documents » »). Écart dit : la fonction est **déplacée** dans `src/backend/workspace/integrity.ts` (à côté de `documentsFolderOf` et du préfixe) ; `documents/folder.ts` la reprend par `export { resolveDocumentPath } from '../../workspace/integrity'` (importeurs inchangés) ; `methods.ts` l’appelle. Vert : essai de source 3/3, `sm29-publication-modeles` et `collab-doc-sondes` verts, typecheck 0, frontières conformes. **Mutation constatée** : `folder !== null` remplacé par `false` → `collab-doc-sondes` « le fichier absent est posé dans le Dossier réglé » rouge ; annulée.

2026-11-12 — **Étape 3b (SM-30 D3, phrase d’un document nouveau).** Fichier : `src/backend/modules/core/project-migration.ts` (`impactsOf`, `compare`). Rouge d’abord : `tests/integration/sm13-cycle-v2.test.ts:165` attend « Le document « Bilan » est ajouté (facultatif) pour ce projet. », reçoit « … devient facultatif … ». Code : un élément absent de l’ancienne version et facultatif est « ajouté (facultatif) » ; un nouvel élément **obligatoire** garde « devient obligatoire » ; un élément déjà présent garde « devient facultatif ». Même règle pour les réunions (« La réunion « … » est ajoutée (facultative) pour ce projet. ») : extension à l’identique, dite, **sans essai propre** (aucun essai existant ne crée une réunion nouvelle facultative). Vert : `sm13-cycle-v2` et `sm26-changement-version` (30/30). La mutation est le rouge d’avant le code (retrait de la branche `!old && !o.required` = l’état de départ).

2026-11-12 — **Étape 3c (R6, instruments de relevé en double).** Rouge d’abord : `tests/unit/sm34-releves.test.ts` (8 rouges sur 9 : la spec de qualité n’importe pas l’aide et définit `CODE_CONTRASTE`, `CODE_FOCUS`, `CODE_DEBORDEMENT`, `releveContraste`, `releveFocus`, `releveDebordement`, `fenetre`). Code : `tests/qualite/studio-performance.spec.ts` perd ses 133 lignes de copie et importe `tests/e2e/helpers/sm29-releves.ts` (copie fidèle, relue côte à côte) ; typecheck 0. Aucune troisième copie (`grep getImageData|CODE_CONTRASTE|releveContraste` : seuls ces deux fichiers). Vert : 9/9. **Non rejoué ici** : la spec elle-même (Playwright, application construite) — rejouée avec l’e2e complet de fin de lot.

2026-11-12 — **Étape 4/5 (en cours).** Guide `docs/guide/studio/` : 8 pages + sommaire écrits par un agent, `node docs/guide/verifier-guide.mjs` sortie 0 (120 images, 42 états, 46 citations) ; les mentions « Vérifié sous Linux » des pages renvoient à des e2e que l’agent n’a pas exécutés : **rejoués par l’e2e complet de fin de lot** ; captures manquantes ou de l’ancien écran listées dans `CAPTURES_A_RELIRE.md`. `docs/QUESTIONS_PROPRIETAIRE_STUDIO.md` écrit (9 questions). Dialogue de la bibliothèque (D-206) : le nom accessible de « Ajouter à l’espace » dit la version ; rouge d’abord (`tests/unit-web/sm34-bibliotheque-version.test.ts`, 1 rouge sur 2), vert, `sm11`/`sm12` écrans 60/60.

2026-11-12 — **Étapes 5 à 8 (fin).** Audit §57 (agent indépendant, lecture seule) : `docs/studio/AUDIT_FINAL_SM34.md` ; aucun bloquant ; A-1 et A-2 (documents périmés) corrigés ; **A-3** (`add_days` « NaN-NaN-NaN ») corrigé, essai rouge d’abord (`sm34-add-days-bornes`) ; 11 mineurs écrits (une quinzaine d’essais épinglent les textes en cause ; le contrat n’est pas touché). Documentation technique : 9 pages + sommaire (`docs/studio/technique/`, ~416 renvois fichier:ligne, contrôlés seulement contre la longueur des fichiers puis relus en partie ; les numéros de `STUDIO_ARCHITECTURE.md` sont périmés, trois corrigés). `docs/studio/RECETTE_FINALE.md` (§45 cochée sur preuve), `NOTES_DE_VERSION.md`. **Galerie : non faite** — la recette du §45 n’est pas verte (cases « débutant » et « expert » sans personne, pas d’essai Windows) et personne n’a relu les contenus des méthodes de référence au format 2 ; **proposition à ORCH** : les montrer d’office à la livraison une fois la recette humaine faite (`REFERENCE_METHOD_KEYS` + carte de la dernière version dans `gallery.ts`, et adapter `sm12-galerie.test.ts:97`, `sm31-methodes-reference.test.ts`). Fermeture du registre : un essai de portée (`controle-chevauchements-portee`) prenait Q, devenue close et sans constat : il prend SD (annoncé, correction d’essai).

**Résultats exacts.** typecheck 0 ; `lint:boundaries` conformes ; `lint:overlaps` sortie 0 ; vitest complet : 1 408 fichiers (1 398 réussis, 3 ignorés, 7 en échec), 15 507 essais (15 339 réussis, 147 ignorés, 1 échec attendu, 20 échecs : `documents-one` 4, `formats-pieces` 2, `formats-matrix` 1, `one-wasm-component` 10, `one-wasm-parity` 2, plus `controle-chevauchements-portee` 1 corrigé, 4/4 verts) ; e2e complet 557 réussis, 7 ignorés, 2 échecs (`documents-one` connu ; `f1b-signature-fichier` instable, 2/2 relancé seul) ; `studio-performance` 2/2.

**Critères du plan, un par un** : (1) §46 tenu **en partie** sur les preuves exécutables (deux lignes ◐ ; corrigé à l’intégration g42, D-212) ; (2) installation propre et mise à jour : essai exécuté (`sm34-retour-arriere`, `sm21-mise-a-jour`), ancien exécutable non rejoué ; (3) restauration selon la procédure écrite : essayée ; Windows : liste du propriétaire ; (4) `STATUS.md` ne dit pas « TERMINÉ » ; (5) guide 8 pages (images partielles, `CAPTURES_A_RELIRE.md`) et 9 pages techniques ; (6) recette cochée avec preuves, deux cases ☐ (personne) ; (7) audit rangé, défauts corrigés ou écrits ; (8) notes de version : changements, choix d’ORCH, migrations à sens unique.

**D-212 proposée pour ORCH** : « SM-34 : branche prête à intégrer (preuves ci-dessus) ; registre : R, U, S, Q, QA, DATA, FORMATS, N, CAL-JOURS-DE-TRAVAIL clos, K, SD, CF, PIL, SEC, SAV laissées ; galerie format 2 : à décider (Q5) ; neuf questions au propriétaire. Rien vu par une personne ni sous Windows. »

## Clôture (ORCH, 2026-11-12)

SM-34 intégré et clos par l'intégration g42 (D-212) ; correctifs de revue, réponses aux Demandes et points ouverts : D-212.
