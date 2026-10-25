# F7d — Contrat `documents.setFolder`/`checkFolder` (nom du paramètre) et sauvegarde avant migration

- **Branche** : `claude/f7d-contrat-dossier-sauvegarde` (depuis `claude/scr-integration`)
- **UC** : UC-02, UC-03, UC-23 (P4B)
- **État** : lancé le 2026-10-25 par ORCH (vague 16)
- **Source** : `docs/revue/VERIFICATION_V5A_2026-10-25.md` et `docs/revue/VERIFICATION_V5B_2026-10-25.md` (échecs nouveaux n° 6 et 7 de V5a) ; `docs/chantiers/P4B-dossier-partage.md`
- **Estimation** [H] : 2-3 h d'agent.

## Mission

Deux points que V5a a laissés « à trancher ». **Un seul responsable : toi.**

A. **Nom du paramètre de chemin local.** `tests/unit/capture-declarations.test.ts:144` (règle P3-1) interdit les paramètres de méthode nus `file`, `folder`, `dir`, `filename` : un chemin local du poste doit porter un nom reconnu par `LOCAL_PATH_PARAM` (`src/core/contracts/capture.ts:63`, ex. `folderPath`), pour que le contrat de capture ne le réplique jamais. P4B a déclaré `folder` dans `documents.setFolder` et `documents.checkFolder` (`src/core/contracts/api/documents.ts` ~l. 687-689). **Décision d'ORCH : renommer le paramètre en `folderPath`** (pas d'exception à la règle, pas de double nom), dans le contrat, le gestionnaire (`src/backend/modules/documents/index.ts`, `folder.ts`), l'écran (`src/renderer/features/documents/FolderSettings.tsx`), le catalogue des droits et `recovery-fields.ts` s'ils citent le nom, et les essais qui appellent la méthode. Aucun autre changement de comportement ; l'essai `capture-declarations` doit passer sans être modifié ; ajoute la ligne au journal de `docs/CONTRACTS.md` (rien d'autre n'a encore consommé ce contrat : il date de P4B, jamais publié).

B. **Sauvegarde avant migration.** `tests/integration/workspace-chemin-long.test.ts:245` (« refus ENOENT sur un chemin long ») : `backupBeforeMigrate` rend `INTERNAL` (« no such table: workspace_meta ») au lieu de `VALIDATION`, parce que le code de P4B (`src/backend/modules/backup/archive.ts` ~l. 375-392, note des documents non inclus) écrit dans `workspace_meta` avant le contrôle attendu. **Établis d'abord, par lecture et par essai, si une base d'une version antérieure peut ne pas avoir `workspace_meta` au moment de la sauvegarde avant migration** (cherche la migration qui crée la table et sa date, `src/backend/workspace/**`, `documentsFolderOf` dans `integrity.ts`). Si oui : c'est une **vraie régression** (une migration qui ne peut plus s'ouvrir) → rends l'écriture de la note tolérante (table absente : aucun dossier partagé n'a pu être réglé, donc aucune note, pas d'erreur) et ajoute un essai d'une base ancienne sans cette table. Si non : corrige l'essai (crée la table) et dis pourquoi dans le journal. Dans les deux cas l'essai `workspace-chemin-long` doit redevenir vert avec son attente d'origine (`VALIDATION`) et l'erreur ne doit pas changer pour l'utilisateur.

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/documents.ts` (uniquement les paramètres de `documents.setFolder` et `documents.checkFolder` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/documents/index.ts` (uniquement les gestionnaires `documents.setFolder`, `documents.checkFolder`, `documents.getFolder` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/documents/folder.ts` (uniquement le fichier nouveau du réglage « Dossier des documents » de P4B ; P4B clos ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/renderer/features/documents/FolderSettings.tsx` (uniquement le fichier nouveau du réglage « Dossier des documents » de P4B ; P4B clos ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/backup/archive.ts` (uniquement l'écriture de la note des documents non inclus (P4B) ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/catalog.ts` (uniquement les lignes `documents.setFolder`, `documents.checkFolder`, `documents.getFolder` si elles citent le nom du paramètre ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/sync/recovery-fields.ts` (uniquement les lignes `documents.setFolder`, `documents.checkFolder` si elles citent le nom du paramètre ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/integration/documents-dossier-partage.test.ts`, `tests/integration/documents-access.test.ts`, `tests/integration/backup-dossier-documents.test.ts` (uniquement les appels renommés ; passage accordé le 2026-10-25 par ORCH, P-6)
- `tests/integration/workspace-chemin-long.test.ts` (uniquement si l'essai doit créer la table ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/F7d-contrat-dossier-sauvegarde.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A). F7b (essais en retard, catalogue des droits de la sauvegarde) et F7c (e2e du dossier partagé) tournent en parallèle sur d'autres fichiers ; `catalog.ts` : F7b ne touche que les lignes `backup.*`, toi que les lignes `documents.*Folder`.

2026-10-25 — F7d, point A fait : `folder` → `folderPath` dans `documents.setFolder`/`checkFolder` (contrat, gestionnaires, `FolderSettings.tsx`, appels des 3 essais d'intégration). `catalog.ts` et `recovery-fields.ts` ne citent pas le nom du paramètre : inchangés. `folder.ts` : noms internes et résultat `DocumentsFolderState.folder` inchangés (le paramètre n'y est pas exposé). `capture-declarations.test.ts` passe sans modification (5/5). Ligne ajoutée au journal de `docs/CONTRACTS.md`.

2026-10-25 — F7d, point B, conclusion : **pas de régression**, correction de l'essai. Preuves : (1) `workspace_meta` est créée par `core.0001_init` (`src/backend/modules/core/migrations.ts`), première migration du noyau, jamais supprimée ni renommée (aucun DROP/RENAME/ALTER dans `src`) ; (2) à la création (`manager.ts` ~l. 160-180) `migrate` s'exécute avant l'insertion des méta puis l'écriture du manifeste en dernier : un dossier sans manifeste n'est jamais pris pour un espace ; (3) à l'ouverture, `requireDataIntegrity(db)` précède `pendingMigrations` et le crochet `beforeMigrate` ; un espace ouvrable a donc `core.0001` appliquée. Seule la base `:memory:` vide de l'essai (`workspace-chemin-long.test.ts:239`) n'a pas la table. L'essai crée désormais la table ; attente `VALIDATION` d'origine inchangée, `archive.ts` non modifié, erreur inchangée pour l'utilisateur. Avant/après : essai rouge (INTERNAL « no such table ») sans le correctif, 19/19 verts avec.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>`.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Ne jamais affaiblir une assertion de sécurité : si un refus attendu n'a plus lieu par décision voulue, déplace l'assertion sur une écriture qui reste interdite et prouve-le par une sonde avant/après.
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
