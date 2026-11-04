# SM-05-STUDIO-JOURNAL-TECHNIQUE — Journal technique local du poste

- **Branche** : `claude/sm-05-journal-technique` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `SM-05-STUDIO-JOURNAL-TECHNIQUE` (lot SM-05 de `docs/studio/STUDIO_IMPLEMENTATION_PLAN.md`, section « SM-05 »).
- **UC** : aucun UC fonctionnel ; mission du Studio §47 (observabilité : diagnostiquer les erreurs de chargement, validation, migration, import, sauvegarde, exécution d'une règle, sans données sensibles). Les lots suivants (SM-04 : méthode « à vérifier » au relais, D-139 Q-RELAIS) y écrivent.
- **Décisions** : D-133, D-139 (Q-RELAIS : « une ligne est écrite dans le journal technique du poste »).
- **Estimation** : 8 à 15 $ [H].

## Mission

**Étape 0** (aucun code) : SHA ; lis la section SM-05 du plan, `src/backend/api/dispatcher.ts` (traduction en INTERNAL, sortie d'erreur actuelle vers la ligne 377), l'emplacement des fichiers du poste hors de l'espace (dossier de l'application, comme les réglages du poste), la page Aide (`src/renderer/features/help/HelpPage.tsx`) et la façon dont un fichier est déjà exporté par l'utilisateur ailleurs dans le produit (boîte d'enregistrement du processus principal) ; écris au journal le chemin le plus court et la **liste exacte des fichiers** que tu vas toucher, choisie dans les fichiers attribués.

**Étape 1 — essais rouges d'abord** : (1) essai d'injection réutilisable : un événement qui porte des valeurs, des titres, des noms de personnes et des chemins n'en écrit **aucun** (liste fermée de champs : horodatage, code, clé@version de méthode, identifiants techniques, nombres, durées) ; (2) au plus 5 fichiers de 1 Mio, rotation ; (3) un INTERNAL du répartiteur donne une ligne, sans les paramètres de l'appel ; (4) aucun appel réseau ; (5) un e2e : « Exporter le journal technique » dans l'Aide rend un fichier ; essais d'inventaire verts.

**Étape 2 — correction** ; **étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps, vitest ciblé puis complet, build puis e2e COMPLET. Journal, limites.

## Fichiers attribués (seuls modifiables)

- Nouveaux : `src/backend/app/tech-log.ts`, `tests/unit/sm05-journal-technique.test.ts`, `tests/integration/sm05-journal-technique.test.ts`, `tests/e2e/sm05-journal-technique.spec.ts`.
- `src/backend/api/dispatcher.ts` (uniquement l'écriture d'une ligne à la traduction en INTERNAL ; COORD ; passage accordé le 2026-11-04 par ORCH).
- `src/main/main.ts`, `src/main/shell-handlers.ts` et `src/preload/preload.ts` (uniquement l'export du fichier par la boîte d'enregistrement, si l'étape 0 montre qu'il faut un canal ; COORD ; passage accordé le 2026-11-04 par ORCH).
- `src/core/contracts/api/index.ts` et `src/backend/modules/registry.ts` (uniquement une entrée chacun, si l'étape 0 montre qu'il faut une méthode d'API ; COORD ; CAL-b y ajoute aussi une entrée : ajout seul) et le fichier de contrat neuf qui va avec, s'il en faut un.
- `src/core/access/catalog.ts` (uniquement la ligne de la méthode d'export, si elle existe ; COORD, K).
- `src/renderer/features/help/HelpPage.tsx` (uniquement le bouton « Exporter le journal technique » ; U ; passage accordé le 2026-11-04 par ORCH).
- `docs/chantiers/SM-05-STUDIO-JOURNAL-TECHNIQUE.md` (cette fiche).

## Journal

(Une ligne par étape.)

2026-11-04 — **Accord d'ORCH avant lancement** (D-144, demande du propriétaire « lance aussi les lots du Studio qui sont prêts »). CAL-b tourne en parallèle sur `index.ts`, `registry.ts`, `catalog.ts` (ajouts seuls des deux côtés) ; SM-02, SM-03 et MAJ-DEPENDANCES-SECURITE sur d'autres fichiers. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée. Leçons : e2e COMPLET avant de livrer ; droit lu puis appel `decisionFor`/`callFor` (D-121) ; aucune lecture ajoutée au tableau de bord ; pousse souvent.

2026-11-04 — **Étape 0 (aucun code).** Branche `claude/sm-05-journal-technique` à `b00b14e924b3369281c5ac43bd89710dce0e2799` (= tête de `claude/scr-integration`). Lu : section SM-05 du plan, §47, D-139 (Q-RELAIS), `dispatcher.ts:377` (sortie d'erreur INTERNAL ; les lignes 208, 350, 368, 386 sont d'autres `console.error`), `settings.ts` (fichiers du poste dans `app.getPath('userData')`), `HelpPage.tsx`, `shell-handlers.ts` (`shell.chooseSaveTarget` existe déjà : boîte d'enregistrement, aucun canal à ajouter), `export-target.ts` (`prepareExportTarget` / `writeExportFile`, utilisés par `packs.export`). **Chemin le plus court** : (a) `tech-log.ts` : journal (champs en liste fermée, rotation 5 × 1 Mio, aucune écriture tant que le dossier n'est pas configuré) et module `techlog` à une méthode `techlog.export {path, overwrite}` ; (b) `dispatcher.ts` : une ligne au journal à la traduction en INTERNAL (code de méthode seul, aucun paramètre ni message) ; (c) `main.ts` : un appel de configuration du dossier `<userData>/logs` ; (d) un contrat neuf `techlog.ts`, une entrée dans `index.ts`, `registry.ts`, `catalog.ts` ; (e) `HelpPage.tsx` : bouton « Exporter le journal technique » (`shell.chooseSaveTarget` puis `techlog.export`). **Liste exacte des fichiers touchés** : `src/backend/app/tech-log.ts` (neuf), `src/core/contracts/api/techlog.ts` (neuf, contrat), `src/backend/api/dispatcher.ts`, `src/main/main.ts`, `src/core/contracts/api/index.ts`, `src/backend/modules/registry.ts`, `src/core/access/catalog.ts`, `src/renderer/features/help/HelpPage.tsx`, les trois essais neufs, cette fiche. **Non touchés** : `shell-handlers.ts`, `preload.ts` (aucun canal nécessaire).

2026-11-04 — **Étape 1 (essais rouges, constatés).** `tests/unit/sm05-journal-technique.test.ts` (injection réutilisable : `INJECTION`, `expectNoSensitive` ; liste fermée ; rotation 5 × 1 Mio, à petite et à vraie taille ; sans dossier ; dossier impossible ; aucun fetch ni module réseau), `tests/integration/sm05-journal-technique.test.ts` (INTERNAL d'un gestionnaire = une ligne avec méthode et code système, sans paramètre ni message ; erreur attendue = aucune ligne ; export, conflit, remplacement ; inventaires), `tests/e2e/sm05-journal-technique.spec.ts`. Rouge constaté : « Cannot find module … tech-log » (deux fichiers vitest en échec).

2026-11-04 — **Étape 2 (code minimal).** `src/backend/app/tech-log.ts` (journal, `techLogModule`, méthode `techlog.export`), contrat `src/core/contracts/api/techlog.ts`, une entrée dans `index.ts`, `registry.ts`, `catalog.ts` (ajouts seuls), `dispatcher.ts` (`logInternal` aux trois traductions en INTERNAL : gestionnaire, contrôle d'accès, filtrage ; méthode et code système seulement), `main.ts` (dossier `<poste>/logs`, ligne `STATION_START`), `HelpPage.tsx` (bouton, droit lu par `decisionFor` puis `callFor`, résultat en ligne). Deux défauts trouvés au vitest complet et corrigés : pluriel écrit à la main (`ui-plural-unique`) ; `ToastProvider` absent des essais d'écran de l'Aide (résultat en ligne au lieu d'un toast) ; plafond de 83 méthodes « toujours permises » (`access.test.ts`) : la méthode est une lecture de l'espace au catalogue, le plafond n'est pas touché.

2026-11-04 — **Étape 3 (preuve, Linux).** typecheck, `lint:boundaries`, `lint:overlaps` et `check-overlaps --statique --chantier SM-05-STUDIO-JOURNAL-TECHNIQUE` : verts. Vitest ciblé : 16 essais de SM-05 verts (injection, liste fermée, rotation, INTERNAL, réseau, export, inventaires). Vitest complet (1 206 fichiers) : 11 fichiers rouges, dont 4 causés par ce lot (`ui-plural-unique`, `a1-aide-fonctions`, `ux-aide-etats`, `ux-comprendre-les-champs`, `access.test.ts`), corrigés puis rejoués isolément : verts. Restent rouges les échecs connus du conteneur (lecteur OneNote facultatif absent) : `documents-one`, `formats-pieces` (intégration et unit), `formats-matrix`, `one-wasm-component`, `one-wasm-parity` ; non corrigés. Build puis **e2e complet : 456 réussis, 1 échec (`documents-one`, connu), 7 ignorés** ; `sm05-journal-technique.spec.ts` réussi. Le vitest complet n'a pas été rejoué en entier après les deux dernières corrections (fichiers concernés rejoués seuls, verts).

2026-11-04 — **Intégration et clôture par ORCH (D-151)** : fusion avec SM-03B ; conflit d'ajout avec CAL-b dans `src/core/contracts/api/index.ts` et `src/backend/modules/registry.ts` (deux modules neufs `workcal` et `techlog`) résolu en gardant les deux ; produit assemblé : typecheck, frontières, chevauchements verts ; vitest complet (seul échec permanent `formats-matrix`) ; **e2e complet 458 réussis, 0 échec** (dont `sm05-journal-technique`). Chantier clos.

## Demandes au coordinateur

Aucune. Plafond de `access.test.ts` (83 « toujours permises ») non touché : la méthode est une lecture de l'espace. Si la coordination préfère un droit « toujours permis » du poste (Aide hors espace ouvert), la demande est de relever le plafond à 84 dans `tests/unit/access.test.ts` et de passer l'entrée du catalogue à `always(…)`.

## Limites

- Rien vu par une personne : bouton, texte et message de l'Aide jamais regardés à l'écran ; essai e2e sous Linux seulement, boîte d'enregistrement simulée.
- Rien sous Windows (droits du dossier du journal, rotation d'un fichier ouvert, remplacement atomique).
- Les trois traductions en INTERNAL du répartiteur écrivent une ligne (méthode, code système) ; les autres `console.error` du répartiteur (revalidation, fin d'opération) n'en écrivent pas. Les erreurs de chargement, validation, migration, import, sauvegarde et exécution de règle du §47 ne sont journalisées que si elles se traduisent en INTERNAL : les lots suivants (SM-04 « à vérifier » au relais, D-139) appellent `logTech` pour leurs propres codes.
- Le journal n'est pas chiffré (aucune donnée sensible par construction, droits 0600/0700 sous POSIX) et un export est un fichier ordinaire choisi par la personne.
- Le droit exigé est la lecture de l'espace : sans espace ouvert, l'export n'est pas proposé comme « toujours permis ».

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucune donnée sensible au journal technique. Exécute réellement les vérifications. Restitution : fichiers, commandes et résultats, limites.
