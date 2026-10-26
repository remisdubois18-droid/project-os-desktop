# REP-IMP — Réplication des éléments créés par un import entre les postes de l'équipe

- **Branche** : `claude/rep-imp-replication-imports` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-06, UC-42
- **État** : lancé le 2026-10-26 par ORCH (vague 22)
- **Source** : décision D-44 (propriétaire, 2026-10-26 : « lancer un chantier de réplication ») ; constat de CONN-S1b (`docs/chantiers/CONN-S1b-cle-externe.md`, journal de la première vérification et points ouverts 1 et 2) : `imports.execute` est journalisée `local` (motif `local-path`, paramètre `sourcePath`, `src/backend/modules/sync/recovery-fields.ts`, `src/backend/api/dispatcher.ts` `localPathKeys`) ; module `imports` sans `replication` (`src/backend/modules/imports/index.ts`) ; essai de preuve du constat : `tests/integration/imports-cle-externe-deux-postes.test.ts`
- **Estimation** [H] : 5 à 9 $ (étape 0 seule : 1 à 2 $).

## Mission

**Constat (vérifié par CONN-S1b-2, 2026-10-26)** : sur un montage à deux postes, après `imports.execute` sur A, le journal de A contient `[imports.execute, local, local-path]`, `sync.syncNow` envoie 0 opération, et B n'a **aucun** élément importé. La réplication fonctionne par **rejeu d'opérations** (méthode et paramètres), pas par copie de lignes ; un import reçoit un **chemin de fichier du poste** : il ne peut pas être rejoué ailleurs. Résultat : sur une équipe, les éléments importés restent sur le poste importateur, les lots d'import ne sont pas annulables par un autre poste et la clé de ticket (D-41) n'est utile qu'au poste importateur.

**Mission** : faire en sorte que les éléments (et leur provenance : lot, `externalKey`, `externalSource`) créés ou mis à jour par un import **parviennent aux autres postes** par le mécanisme de réplication existant, **sans** rejouer la lecture du fichier du poste, et que l'**annulation d'un lot** (`imports.revert`) ait le même effet partout.

**Étape 0 (conception, bornée à 2 $, sans modifier le code produit)** : lis le contrat de capture (`src/core/contracts/capture.ts`, `ReplicationDeclaration`, `docs/CONTRACTS.md`), `dispatcher.ts` (`record()`, appels imbriqués `ctx.app.call`, rejeu sous le compte auteur, identifiants imposés acceptés seulement d'un rejeu du module `sync`), `src/backend/modules/imports/service.ts` (comment un lot crée ses éléments : appels imbriqués à `items.*` ou écritures directes), `recovery-fields.ts` et les essais `capture-declarations`, `recovery-fields-inventory`, `sync-*`. Compare **au moins trois options chiffrées** (par exemple : (A) l'import journalise ses effets comme appels imbriqués réplicables `items.create` / `items.update` et une méthode de lot réplicable, `execute` restant locale pour la lecture du fichier ; (B) deuxième méthode `imports.apply` prenant les lignes déjà converties plutôt qu'un chemin, rejouable ; (C) déclaration de réplication de tables du module). Pour chacune : coût, effet sur l'ordre et les identifiants, conflit avec `imports.revert`, risque de sécurité (aucune lecture de fichier ni chemin du poste ne voyage ; droits de l'auteur revalidés au rejeu), taille des opérations. Consigne la comparaison et ta recommandation dans la fiche. **Tu poursuis seulement si l'option recommandée ne demande ni migration, ni modification du contrat partagé, ni modification de `dispatcher.ts` / `capture.ts` / `journal.ts`** ; sinon tu t'arrêtes après l'étape 0 (commit, push, main rendue) : ORCH décidera avec le propriétaire.

**Preuve exigée (si tu poursuis)** : essais écrits d'abord et constatés rouges : à deux postes (point + A + B), après un import sur A et `sync.syncNow`, B voit les éléments avec la même provenance et la même clé externe ; un second import sur B avec le même export met à jour sans doublon par la clé externe ; l'annulation du lot sur A retire (ou rétablit) les éléments sur B ; un import refusé ou partiel (compte partiel) ne diffuse rien de refusé ; aucun chemin ni contenu de fichier du poste dans les opérations journalisées ; `tests/integration/imports-cle-externe-deux-postes.test.ts` **adapté** (il épingle aujourd'hui le constat inverse) ; essais d'import, de capture et d'inventaire existants verts (`imports*.test.ts`, `capture-declarations`, `recovery-fields-inventory`, `migrations-frozen`) ; `typecheck`, `lint:boundaries`. Pas de suite complète.

**Hors mission** : remplacer la réplication par copie de lignes, réplication de fichiers (pièces jointes, C5), contrats partagés hors ajout facultatif approuvé par ORCH, profils d'import, connecteurs, `convert.ts`, `plan.ts`.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/imports/service.ts`, `src/backend/modules/imports/index.ts` (uniquement la réplication des effets d'un lot et son annulation ; zone H/DATA, passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/modules/sync/recovery-fields.ts` (uniquement les lignes de l'inventaire des méthodes d'import ; passage accordé le 2026-10-26 par ORCH, P-6 ; zone SD)
- `tests/integration/imports-cle-externe-deux-postes.test.ts` (adaptation), `tests/integration/imports-replication-deux-postes.test.ts` (nouveau), `tests/unit/capture-declarations.test.ts` et `tests/unit/recovery-fields-inventory.test.ts` (uniquement les lignes du module `imports`)
- `docs/guide/10-import.md` (uniquement la phrase sur le poste importateur, à corriger ; passage accordé le 2026-10-26 par ORCH, P-6), `docs/CONTRACTS.md` (uniquement une ligne du journal si un contrat facultatif est ajouté avec l'accord d'ORCH)
- `docs/chantiers/REP-IMP-replication-imports.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B), sur validation du propriétaire (D-44). Zone synchronisation tenue par la session SD (non réveillée) : le passage est accordé par ORCH pour ces seuls fichiers. Parallèle aux chantiers de connecteurs (fichiers disjoints).

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
