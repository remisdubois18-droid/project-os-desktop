> Bilan de reprise du 2026-12-05 (D-282), rédigé par un relecteur indépendant en lecture seule pour la coordination ; repères [V] vérifié, [H] hypothèse, [P] proposition. *(Orchestrateur, D-282.)*

## Avis moment A — SEC-4A (`/home/user/wt-i72`, `de80fe5f9`) : **prête avec corrections**

Lecture seule, aucun fichier modifié, aucun vitest lancé. Verdict P-3 : **aucun chevauchement trouvé** (contrôle statique, exit 0), avec un point « à examiner » à corriger dans la fiche (C8).

### 1. R1 et R2 — résultat vérifié (lecture du code)
- **R1 existe** : `imports/service.ts` l. 1634-1650, `reportCsv(this.get(id))` l. 1643 ; gestionnaire `imports/index.ts` l. 38. Le filtre `imports.get` de `access/service.ts` l. 1902-1928 ne passe pas. Le balayage l'écrit en limite (l. 339) et l'affirme par la boucle l. 594.
- **R2 existe** : `toBatch`, `list`, `get` l. 1491-1541 rendent tout sans garde (nom de fichier, empreinte, `storedPath`, nombres, auteur, motif). Le filtre `imports.list` (l. 1681-1693) ne touche que `revertible.reasons` ; celui de `imports.get` ne neutralise que les lignes liées à un élément non lu.
- **Historique** : un événement d'import exige bien tout le projet (`elementEvents` l. 3128, `entireProjectReader` l. 3103-3111).
- « Le lot ne garde que le nom de son auteur » : exact (`created_by` texte, l. 1287, 1507).

### 2. Garde dans le module sans toucher `access/service.ts` — possible, avec trois pièges
Deux décisions à blanc sont déjà offertes par `session.checkServiceWrite` ; aucune n'est exactement la règle de l'historique.

| | Décision | Écart avec l'historique |
|---|---|---|
| (a) | `reads.project(id) && reads.allItems(id)` de `imports/reads.ts` (l. 114-116), déjà instancié par `readDecider(this.s, 'import', this.guests)` | Plus stricte : lecture sans condition seulement. Un compte qui couvre tout par des portées « type » ne voit plus les lots. |
| (b) | `projects.get` + `items.get` avec `everyItem: 'withDeleted'` (`types.ts` l. 717 ; `access/service.ts` l. 899-903 ; modèle `reports/service.ts` l. 186-195) | Plus large : compte les lectures « invité » (`derived: true`). Vraie aussi pour un projet dont tous les éléments présents sont lus. |

L'historique, lui, est : fiche + (sans condition, ou permissions ordinaires couvrant chaque élément, `derived: false`).

**Proposition : (a).** Elle est au plus strict (D-267), conforme à D-275 (« lire tout le projet se juge par la Lecture du projet », l'invitation ne compte pas), sans code nouveau, et à l'abri des pièges « invité » et « copie partielle ». Avec (b), Dora, qui ne lit que les décisions d'un projet ne contenant que des décisions, verrait un lot de risques entièrement en erreur, lignes du fichier comprises.

**Piège 1 (bloquant si non écrit).** `this.get(id)` sert en interne de réponse à `execute`/`apply` (l. 1058), l. 1373, `revert` (l. 1606) et `recordDocuments` (l. 1785). Une garde posée dans `get()` ferait échouer l'import d'un compte partiel après l'écriture validée. La garde doit vivre dans les gestionnaires (`index.ts` l. 36-38) ou dans des méthodes publiques distinctes.

**Piège 2 (« aucun oracle » mal spécifié).** Pour un compte partiel, un identifiant inexistant ne rend pas `NOT_FOUND` : le contrôle d'accès lève `FORBIDDEN` avec `neutralReadMessage` (l. 239-240, 1309-1325) et les détails `{capability, label, account, projectId: null}`. Un lot caché atteint le gestionnaire, puisque `imports.get` est prouvé par `ENTITY_READS`. Si le module lève `NOT_FOUND « Lot d'import introuvable : <id> »` (l. 1419), les deux réponses diffèrent. Le module ne peut qu'en recopier le texte (import entre modules interdit), copie fragile. Déduit par lecture, à confirmer par l'essai rouge.

**Piège 3 (reste, hors de portée du module).** La décision `imports.get` continue de servir ailleurs dans `access/service.ts` : `ENTITY_READS.imports` (l. 227) et `fileReaders` (dossier `files/imports`, l. 5656, fichier source du lot). `imports.revert` rend aussi `this.get(id)` à qui connaît l'identifiant. À écrire comme point ouvert transmis à EQUIPE-DROITS, pas à corriger ici.

### 3. Q1 au plus strict
- **Cohérent** avec D-267 (3) (« Oui, ne rien révéler »), avec D-275 (dont (17) : importer exigera Modification sur toutes les rubriques, donc le compte partiel importateur disparaît à terme) et avec la règle de l'historique. Rien dans D-260 ne s'y oppose (survol par mots-clés seulement). C'est une décision de coordination, réversible, pas du propriétaire : à garder étiquetée ainsi.
- **Conséquence incomplètement dite.** Le compte partiel qui importe (usage légitime aujourd'hui, `partialAccount` l. 607) garde la réponse de l'import, mais :
  - il **ne peut plus annuler son propre lot** à l'écran : l'annulation n'existe que dans la liste (`BatchEntry`, `BatchReport.tsx` l. 85-140) ;
  - le bouton **« Exporter le compte rendu »** de l'écran de résultat (`ImportWizard.tsx` l. 300, `DocumentsImport.tsx` l. 463, `BatchReport.tsx` l. 35) échouera après R1 + Q1 ;
  - l'onglet Imports reste visible (`menu/model.ts` l. 24) avec une liste vide, qui se lira « aucun import ».
- Aucun fichier `src/renderer/features/imports/**` n'est attribué. Il faut soit l'accepter et l'écrire (guide, journal), soit le décider.

### 4. Fichiers, essais, mutations, guide, `ACCESS_NOTICES`
- **Essais existants qui rougiront probablement** (par lecture) :
  - `tests/integration/acces-fuites-balayage-complet.test.ts` l. 255-277 (Ivo : `seen[0]`, `imports.get` ; Tom par portées « type » rougit avec (a)), sondes l. 507-513 et « aucune sonde refusée » l. 583 — au-delà des seules l. 339 et 594 attribuées ;
  - `tests/integration/acces-fuites-balayage.test.ts` l. 198 et suivantes (Ivo, `imports.get`) ;
  - `tests/integration/acces-fuites-executions-assistant.test.ts` l. 230-246 (M7) et l. 247-280 (M10, Dana) ;
  - `tests/integration/sec2b-ecran-import-parcours.test.ts` l. 649 (Rita), et l. 160-167 ;
  - `tests/integration/sec2b-ecran-import-dossier.test.ts` l. 106-113.
- **À vérifier** (non tranché par lecture) : `access-review-r3.test.ts` T6 l. 189-210 (les codes changent si la lecture du lot passe avant `prepareExportTarget` : garder la destination contrôlée d'abord), `coord-d268-refus-element.test.ts` l. 240, `imports-access.test.ts`, e2e `imports-access.spec.ts` l. 69 et `sec2b-import-dossier.spec.ts` l. 164 et 297.
- **R1 par appel imbriqué** : faisable (`ctx.app.call('imports.get', …)`, modèle `portfolio/export-vsdx.ts` l. 27-33). `exportReport` doit alors recevoir le détail, et un rôle qui aurait `imports.exportReport` sans `imports.get` sera refusé (à dire).
- **Mutations** : justes, mais il en manque trois : garde posée dans le `get()` interne, réponse du lot caché différente de celle d'un identifiant inconnu, et (b) à la place de (a) (invité à tous les éléments).
- **Guide** : `docs/guide/10-import.md`, § « Annuler un lot » l. 61-64 (« chaque lot est listé avec son auteur ») et l. 45 (export du compte rendu).
- **`ACCESS_NOTICES`** : dans `src/backend/modules/access/service.ts` l. 173, phrase l. 177 : « Limites écrites : fichiers écrits par un module (rapport d'import, document généré) ». Elle deviendra fausse après R1, or ce fichier est en lecture seule pour SEC-4A. La fiche se contredit.

### 5. Contrôles exécutés
- `node scripts/controle/check-overlaps.mjs --statique --chantier SEC-4A` : exit 0, 0 bloquant. **1 « à examiner »** : `access/service.ts` vu comme attribué à PIL et à SEC-4A, parce que la ligne « Lecture seule » est sous « Fichiers attribués ». 4 informations (SEC / SEC-4A sur `imports/**` et le balayage ; CH-137).
- `git log --all --oneline -5 -- src/backend/modules/imports` : dernier commit `3028e6032` (BAO-2 relance 2), intégré. Parmi les 40 branches les plus récentes, aucune ne diffère de sa base sur `imports/**`, le balayage complet, `docs/guide/10-import.md` ou `src/renderer/features/imports/**`. Je n'ai pas fait `git fetch --all --prune` (P-8).

### Corrections demandées (`docs/chantiers/SEC-4A-IMPORTS-LOTS.md`)
- **C1 — § Décisions, Q1.** Remplacer « même règle que l'historique des imports » par la décision exacte : `reads.project && reads.allItems` (sans condition ; ni invitation, ni copie, ni portées « type » couvrantes), ou dire explicitement que c'est (b) et accepter ses écarts.
- **C2 — § Fichiers attribués, `index.ts`.** Remplacer « l. 38, seulement » par « gestionnaires `imports.list`, `imports.get`, `imports.exportReport`, l. 36-38 ».
- **C3 — § Fichiers attribués, `service.ts`.** Ajouter « une aide privée de décision "lit tout le projet" ». Ajouter au § Travail 2 : « la garde ne vit pas dans le `get()` interne (l. 1058, 1373, 1606, 1785) ; essai : Dora importe des décisions, reçoit le détail, puis `list` rend `[]` et `get` répond comme pour un lot inexistant ».
- **C4 — § Travail 2.** Préciser « répond comme un lot inexistant **pour ce même compte** : même code, message et détails que pour un identifiant inconnu (`FORBIDDEN` neutre de `access/service.ts` l. 1319-1325, à relever par l'essai rouge) ; si l'égalité demande de toucher `access/service.ts`, arrêter et l'écrire en limite ».
- **C5 — § Décisions, Q1, conséquence.** Ajouter : plus d'annulation de son propre lot à l'écran, export du compte rendu refusé depuis l'écran de résultat, onglet Imports visible et vide. Dire si `src/renderer/features/imports/BatchReport.tsx` est attribué ou si la limite est acceptée.
- **C6 — § Fichiers attribués, balayage.** Élargir à l. 255-277, 507-513 et 583 ; nommer dès la fiche les quatre autres fichiers d'essais du point 4.
- **C7 — `ACCESS_NOTICES`.** Remplacer la puce par : « l. 177 de `access/service.ts` ("rapport d'import") devient fausse ; SEC-4A ne la modifie pas ; demande transmise à EQUIPE-DROITS (P-9), ou retouche d'une ligne par la coordination à l'intégration ».
- **C8 — Forme.** Sortir la ligne « Lecture seule : `access/service.ts` » de « Fichiers attribués » (section à part), pour lever le signal du contrôle. Corriger de même la ligne CH-307 du registre (l. 1729) pour C2, C3 et C6.
- **C9 — § Travail 4 et 5.** Ajouter les trois mutations du point 4. Ajouter aux vérifications `acces-fuites-executions-assistant`, `sec2b-ecran-import-*`, `coord-d268-refus-element`, l'e2e `imports-access.spec.ts`, et le contrôle du guide s'il s'applique (`docs/guide/verifier-guide.mjs`).
- **C10 — Point ouvert au journal.** Le reste du piège 3 (`ENTITY_READS.imports`, `fileReaders`, réponse d'`imports.revert`), transmis à EQUIPE-DROITS.

**Point ouvert pour la coordination** : le choix (a) ou (b) de C1, et l'acceptation des pertes d'usage de C5.
