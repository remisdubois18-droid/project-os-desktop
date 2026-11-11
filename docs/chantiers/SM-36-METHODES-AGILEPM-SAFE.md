# SM-36-METHODES-AGILEPM-SAFE — Méthodes de référence 3 : AgilePM et SAFe, neuves en 1.0.0

- **Branche** : `claude/sm-36-methodes-agilepm-safe` (depuis la tête de `claude/scr-integration` extraite par ORCH, **`312516b5`**, D-205).
- **Identifiant de chantier** : `SM-36-METHODES-AGILEPM-SAFE` (lot SM-36 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, § « SM-36 » ; critères de SM-31 hors 1.0.0 ; `docs/studio/phase0/ARBITRAGE.md` : Q-STU-1 (marques), § « Méthodes de référence : sources consultées », lignes AgilePM et SAFe, « ARB-… SM-36 »).
- **UC** : UC-13 (galerie des méthodes) et UC-07 (choix de méthode d’un projet), seulement par la bibliothèque `pret.*` ; aucun UC neuf.
- **Décisions** : D-133 (une méthode est une donnée), D-139 (méthodes de référence, ordre : …, AgilePM, ITIL, SAFe, MSP, MoP), D-145 (nos mots, marques, aucune imposée), D-09 (jamais codées dans le noyau), D-205 (lancement). SM-37 (étude, close) renvoie le niveau programme et le portefeuille : question au propriétaire, SM-38 conditionnel.
- **Estimation** : 30 à 50 $ [H] (plan).

## Cartographie de départ ([V lu] à `312516b5`)

- **Bibliothèque** `src/core/methods/library/index.ts` : huit entrées, une par version, `METHOD_LIBRARY` (la plus récente d’une clé d’abord), chaque version est un fichier figé `<nom>-<version>.ts` à définition littérale autonome. Les huit sont au **format 1** (`formatVersion: 1`). Clés `pret.` réservées (`METHOD_LIBRARY_PREFIX`, `isLibraryKey`, `studio/library.ts`) ; jamais installées d’office : ajout sur demande par `methods.importDefinition` (origine « library_added »). Aucun fichier `agilepm` ni `safe` n’existe.
- **Contrat** : `core/contracts/method.ts` (v1) et `method-v2.ts` (v2 : `points`, `deliverables`, `expectedMeetings`, `projectCriticality`, `conditionalRules`, `durationUnit`, `deliverableCategories`). Je ne les modifie pas.
- **Barre de vérification** : `validateMethodDefinition` (`core/domain/method-validation.ts`) ; blocs de modules `validateRisksBlock`, `validateFinanceBlock`, `validateMeetingsConfig` ; `methodChecks` / `milestoneProblems` (`studio/milestone-editing.ts`, « à vérifier ») ; `simulateMethod` (zéro alerte) ; `starterBlockIssues`. Barre de publication : `methods.publish` / `methods.validate` de `core/methods.ts` (essais SM-04 : `sm04-garde-entree.test.ts` (7) fait passer les méthodes fournies).
- **Export / import** : `studio.exportPack` → `studio.readPack` → `studio.importPack` (SM-18), empreinte `checksumOf` ; essai modèle : `sm04-garde-entree.test.ts` (« se réimporte à l’identique »).
- **Essais qui comptent les méthodes fournies** [V lu] : `tests/unit/stu-bibliotheque.test.ts` (huit méthodes, table `FROZEN` des empreintes : une empreinte par version, sinon « à épingler ») ; `tests/integration/sm02-reference.test.ts` (« 19 » : `ATTENDUES`, dossier `tests/fixtures/studio-reference/*.json`, `ECARTS.md`, script `scripts/fixtures/regenerer-reference-studio.mjs`) ; `tests/fixtures/studio-reference/calculer-reference.ts` (commentaire « 19 ») ; `tests/unit/sm24-controles.test.ts` (« 19 », `toHaveLength(19)`) ; mentions « 19 » dans `sm04-garde-entree`, `sm13-controles-croises`, `sm13-lecteur`, `sm13-contrat-v2`, `sm14-points-domaine`, `sm15-criticite`, `sm16-diff-reference` (boucles sur `METHOD_LIBRARY`, comptes dans les titres) ; `tests/unit/d1b-colonnes-domaine.test.ts:344` (`≥ 14`). Le compte exact est relevé par exécution, pas supposé.
- **Galerie** `core/studio/gallery.ts:169` `REFERENCE_METHOD_KEYS` (six clés : PRINCE2, PMBOK, Scrum, Kanban, Cycle en V, ITIL) : montre d’office les méthodes de référence ; **hors de mes fichiers** → Demande 1. Sans cette ligne, AgilePM et SAFe se trouvent déjà dans « Méthodes prêtes à l’emploi » (ajout sur demande), jamais imposées.
- **Branches non intégrées** [V exécuté : `git fetch --all --prune`, 418 branches distantes ; `git grep -il 'agilepm\|pret.safe\|safe-1.0.0'` sur `src` et `tests` de chacune] : aucune occurrence d’une méthode AgilePM ou SAFe (les seules lignes trouvées sont des essais de galerie qui citent `pret.agile`, autre méthode). Lots voisins : `sm-33` (durées, clos), `sm-37` (étude, close). SM-31 + SM-32 (versions 2.0.0 de six méthodes, lot parallèle) : branche non encore poussée à cette heure ; il ajoute des lignes à `library/index.ts`, à `stu-bibliotheque.test.ts` et aux mêmes comptes : **ORCH résout à la fusion** (D-205).
- **Format 2 « quand il sert »** : aucune méthode de la bibliothèque n’est en v2 aujourd’hui. Le plan (SM-31) l’autorise « seulement quand il sert » ; la v2 est PROVISOIRE jusqu’à SM-34 (en-tête de `method-v2.ts`, ARB-R-11) et « aucune v2 publiée dans un espace réel avant SM-34 » (SM-30 (3)) : ici elle est **ajoutée sur demande** par l’administrateur d’un espace, pas publiée d’office. Voir « Choix à lire ».

## Choix à lire (réversibles ; [D] décision citée, [P] proposition, [H] hypothèse, [O] ouvert)

1. **Clés, noms, version** [P] : `pret.agilepm` « Agile à échéance fixe (inspirée d’AgilePM®) » et `pret.safe` « Équipes d’équipes agiles (inspirée de SAFe®) », en **1.0.0**. Aucune édition dans le nom : AgilePM (v2, 2014) et SAFe 6.0 sont **non vérifiés** (ARBITRAGE) et ne sont écrits nulle part à l’écran.
2. **Phrase de marque** [D Q-STU-1, wording [P] d’ARBITRAGE] : AgilePM : « AgilePM® est une marque de l’Agile Business Consortium Ltd ; cette méthode n’est ni affiliée ni approuvée par lui ; aucun texte officiel n’est repris. » SAFe : « SAFe® est une marque déposée de Scaled Agile, Inc. ; cette méthode n’est ni affiliée ni approuvée par Scaled Agile, Inc. ; aucun texte officiel n’est repris. » « Déposée » n’est écrit que pour SAFe, comme dans ARBITRAGE. Aucun logo, aucune formule de certification ou de partenariat.
3. **Contenu** [D D-145] : rédigé par nous, structure publique de haut niveau (cycle de vie, principes et rôles, techniques de l’agilité) sans reproduire de texte, de tableau ni de schéma. **Structure relevée de mémoire, à confirmer dans l’édition payante** (ARBITRAGE, ligne AgilePM) : dit tel dans la fiche de sources et au journal.
4. **SAFe : niveau projet et équipes d’équipes seulement** [D plan] ; le programme (financement, flux de valeur, portefeuille, épopées) n’est pas fourni, il est renvoyé à SM-37 / SM-38 (question du propriétaire en cours). **Limite écrite dans la description de la méthode**, donc à l’écran (galerie, page de la méthode, ajout), sans numéro de lot ni clé technique.
5. **Format** [P] : **v2** pour les deux, car il sert : points de validation (obligatoire / pour information), documents et réunions attendus, criticité du projet, une règle de la méthode d’exemple par méthode. Valeurs d’exemple, modifiables, marquées comme telles. [O] si le propriétaire préfère la v1 tant que SM-34 n’a pas livré, retirer les membres v2 est un petit changement (deux fichiers).
6. **Aucune règle propre à une organisation** : aucune valeur ne reprend une règle de la DSI Exempleville ; `Expression_Besoin` n’est jamais réintroduit (aucun livrable de ce nom ni de ce sens ; le besoin vit dans le « cadrage » de la méthode, sous un autre libellé, rédigé ici).

## Critères du lot, un par un (D-205 ; ceux de SM-31 hors 1.0.0)

1. **0 bloquant** : `validateMethodDefinition` (`method-validation.ts`) et la barre de publication de `core/methods.ts` (`methods.validate` puis `methods.publish` d’un projet d’essai) ne rendent aucun bloquant pour chaque méthode ; aussi `methodChecks`, `milestoneProblems`, blocs de modules, `simulateMethod` : zéro.
2. **Export puis import dans un espace vide : même empreinte** (`studio.exportPack` → `studio.readPack` → `studio.importPack`, espace créé à vide).
3. **Nom et phrase de marque relus** : essai des motifs exacts (nom ≤ 105 signes, « (inspirée d… ®) » en fin de nom, phrase de marque en tête de description, « ni affiliée ni approuvée ») ; relecture indépendante.
4. **Relecture indépendante** par un agent Sonnet **sans cette fiche** : aucun texte de manuel ; résultat consigné au journal.
5. **Limite de SAFe visible** : phrase dans la description ; essai ; capture de la page de la méthode dans l’e2e si l’écran la montre.
6. (Hors critères de la mission, repris de SM-31 (6) [P]) visibilité d’office dans la galerie : **Demande 1**, non faite ici.

## Fichiers attribués (liste FERMÉE ; tout autre fichier = Demande)

- **Neufs** : `src/core/methods/library/agilepm-1.0.0.ts`, `src/core/methods/library/safe-1.0.0.ts`.
- **Ajouts de lignes seulement** : `src/core/methods/library/index.ts` (deux imports, deux entrées, deux exports).
- **Essais neufs** : `tests/**/sm36-*` (unit : contenu, marques, limite, pas de texte de manuel ; integration : barre de publication, export/import, projet d’essai jusqu’à la clôture ; e2e si possible).
- **Essais existants qui comptent les méthodes fournies** : mise à jour du compte seulement (« 19 » → « 21 », `FROZEN`, `ATTENDUES`, fichiers de référence SM-02 neufs avec ligne d’`ECARTS.md`) ; chaque retouche **inscrite au journal**.
- **Documentation** : cette fiche ; fiche de sources du lot `docs/studio/references/SOURCES_AGILEPM_SAFE.md` (neuve : structure publique suivie, « aucun texte repris », origine de chaque libellé).

**Non attribués — Demande** : `core/contracts/**` (**jamais**), `core/phases.ts`, `obligations.ts`, `project-migration.ts` (SM-26), `core/methods.ts`, `method-validation.ts`, `studio/gallery.ts`, `studio/library.ts`, écrans, registre, README des chantiers ; `.claude/worktrees` (jamais commité).

**Jamais** : modifier une méthode fournie ou une version publiée (mêmes empreintes) ; coder une méthode dans le noyau ; reproduire un texte de manuel, un tableau ou un schéma ; logo, badge, formule de certification ; règle propre à une organisation ; réintroduire `Expression_Besoin` ; « dérogation » (écrire « exception justifiée ») ; « (s) » ; « terminé » à la place de « fourni » / « tenue » ; écrire les éditions non vérifiées comme des faits.

## Plan d’essais (rouges d’abord, mutation constatée pour chaque vert)

- `tests/unit/sm36-methodes.test.ts` : présence et clés ; 0 bloquant ; v2 lue sans perte ; marques exactes ; limite de SAFe ; absence de mots interdits, de « (s) », d’`Expression_Besoin`, d’édition non vérifiée à l’écran ; aucune clé technique dans les libellés ; empreintes épinglées ; compte des méthodes fournies.
- `tests/integration/sm36-barre-et-reimport.test.ts` : espace vide → `methods.importDefinition` + publication d’une copie : 0 bloquant ; `exportPack` → `readPack` → `importPack` dans un autre espace : même empreinte ; projet d’essai créé sur chaque méthode.

## Journal

(Une ligne par étape.)

2026-11-11 — **Étape 0** : tête `312516b5` ; plan SM-31 / SM-36 / SM-37, ARBITRAGE (Q-STU-1, sources, lignes AgilePM et SAFe), étude SM-37, `CLAUDE.md`, modèle SM-22, procédure de contrôle lus ; code relu (voir « Cartographie de départ »). `git fetch --all --prune` fait, 418 branches parcourues : rien en double.

## Demandes au coordinateur

1. **Galerie** : `REFERENCE_METHOD_KEYS` (`studio/gallery.ts:169`, six clés) n’a ni `pret.agilepm` ni `pret.safe` ; l’ordre de D-139 les place après `pret.services` (AgilePM) et après ITIL (SAFe). Sans la ligne, elles restent « prêtes à l’emploi, à ajouter » (jamais imposées). À traiter avec le mécanisme d’office de SM-31 (D-148).
2. **Registre** : ligne `SM-36-METHODES-AGILEPM-SAFE` à inscrire par ORCH (état `actif`), fonctions : méthodes `pret.agilepm@1.0.0` et `pret.safe@1.0.0`.
3. **Fusion avec SM-31/32** : `index.ts`, `stu-bibliotheque.test.ts`, `sm02-reference.test.ts`, `ECARTS.md`, comptes « 19 » : ORCH résout (D-205).

## Limites

(Mises à jour à la fin du lot.)

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune décision métier prise à la place du propriétaire : propose, ORCH soumet. Restitution : critères un par un, fichiers, commandes et résultats, limites, Demandes. **Rien n’est vu par une personne ni essayé sous Windows.**
