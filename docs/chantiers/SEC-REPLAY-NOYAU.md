# SEC-REPLAY-NOYAU — Le cœur refuse, au rejeu, un identifiant imposé qui n'a pas la forme d'un identifiant de l'application

- **Branche** : `claude/sec-replay-noyau` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-42, UC-27 ; sécurité (membre d'équipe hostile, partage de projet à venir)
- **État** : prévu le 2026-10-28 (vague 47, ORCH), **suite de `SEC-REPLAY-IDENTIFIANTS`** (fusionné) dont la demande 1 désigne la cause racine dans le cœur. Départ requis : la tête qui contient la fusion de `claude/sec-replay-identifiants`.
- **Estimation** [H] : 2 à 5 $ (arrête et écris l'état en tête de cette fiche à 7 $).

## Contexte (constaté par SEC-REPLAY-IDENTIFIANTS, essais rouges exécutés)

Une opération forgée, **acceptée par le point**, imposait aux postes récepteurs un identifiant comme `../../../hors-espace-sec` : des fichiers ont été **écrits** et **supprimés hors de l'espace** d'un poste récepteur (documents, pièces jointes de réunion, enregistrements). SEC a fermé, un par un, les endroits qui **bâtissent un chemin** (`replayIdSchema` pour les documents et leurs versions, `assertPathId` pour les réunions et pièces jointes, `assertMeetingDirId` pour les enregistrements). **La cause reste ouverte** : `WorkspaceSession.newEntityId()` (`src/backend/workspace/session.ts`, vers les lignes 245-262) rend tel quel, au rejeu, l'identifiant de `createdIds`, et `syncOperationSchema` (`src/core/sync/protocol.ts:151`, `createdIds: z.array(id)`) ne borne que la longueur. Résultat : `items.create` à identifiant hostile est accepté ; tout futur module qui bâtirait un chemin d'un identifiant d'entité répliquée serait vulnérable tant que le cœur ne borne pas l'identifiant.

Partage de projet entre chefs de projet (D-59, F1) : ce chantier doit être **intégré avant tout échange réel entre deux PC**.

## Mission

1. **Essai rouge d'abord** (`tests/integration/sec-replay-noyau-*.test.ts`, réutilise le montage « point + deux postes » de `tests/integration/sec-replay-identifiants-documents.test.ts`) : une opération forgée dont `createdIds` contient `../x`, `..\\x`, un chemin absolu, un nom réservé (`CON`), un octet nul, 64 points, une chaîne de 64 caractères sans forme d'identifiant, est **acceptée par le point puis appliquée** sur un second poste (rouge) pour au moins `items.create` et une autre méthode captée qui crée une entité répliquée.
2. **Correction** : au rejeu, `newEntityId()` refuse (`PosError('VALIDATION', …, « rien n'a été appliqué »)`) un identifiant imposé qui n'a pas la forme `UUID_PATTERN` (`src/core/domain/ids.ts`) ; la transaction est annulée comme pour la divergence existante. Étudie s'il faut aussi borner `createdIds` dans `syncOperationSchema` (refus au point, **avant** de le journaliser) : si tu le fais, mesure l'effet sur un journal existant (un point ou un poste qui contient déjà des opérations à identifiants d'une autre forme ne doit pas être bloqué en silence : cite le cas et propose un traitement à part, ne l'invente pas). Message en français clair, sans identifiant technique.
3. **Compatibilité** : prouve que **tous** les identifiants réellement créés par l'application passent le motif (un seul site d'insertion d'élément selon SEC : `core/items.ts`, `newEntityId` → `newId()`, mais **audite chaque table répliquée** : tout `newEntityId()` du dépôt, et toute entité répliquée créée autrement que par `newEntityId()`). Les essais existants dont les fixtures utilisent des identifiants non conformes sont adaptés **si et seulement si** l'identifiant de fixture est imposé au rejeu ; cite chaque adaptation.
4. **Lignes déjà empoisonnées** : SEC n'a livré aucun nettoyage (demande 2 de SEC : `meetings.removeAttachment` rejoué chez un récepteur supprimerait un fichier hors de l'espace si la ligne à chemin hostile existe déjà). Constate par un essai à **deux postes** (non exécuté par SEC) si le rejeu de `meetings.removeAttachment` sur une ligne de pièce jointe à chemin hostile **déjà présente** supprime un fichier hors de l'espace ; si oui, borne la suppression au dossier de la réunion (même forme de refus) — c'est un correctif de ce chantier, pas une migration.
5. **Limites** en clair : ce que tu n'as pas pu forger ni borner.

Preuve : essais rouges puis verts, sorties citées ; `npm run typecheck` des deux projets ; lint des frontières ; `sec-*`, `sync-*`, `documents*`, `doc-*`, `meetings*`, `recordings*`, `imports*`, `workspace*`, `capture-declarations`, `migrations-frozen`, `collab-doc`, `point-*`, `packs*` verts ; e2e `sync*.spec.ts` et `documents*.spec.ts` en deux passes après `node scripts/build.mjs` (préparation : voir les règles ci-dessous). Une relecture adversariale de ton propre diff. **Aucune règle de sécurité n'est assouplie**, aucune variable de contournement dans le produit. **Statut visé : « intégré (Linux), postes simulés »**.

**Hors mission** : nouvelles fonctions, refonte du dossier de récupération, migration de données, partage de projet (F1).

## Fichiers attribués (seuls modifiables)

- `src/backend/workspace/session.ts` (uniquement `newEntityId()` et son garde au rejeu ; passage accordé le 2026-10-28 par ORCH, P-6)
- `src/core/sync/protocol.ts` (uniquement le motif de `createdIds` de `syncOperationSchema` si ton étude le justifie ; passage accordé le 2026-10-28 par ORCH, P-6)
- `src/core/domain/ids.ts` (uniquement si une aide manque ; passage accordé le 2026-10-28 par ORCH, P-6)
- `src/backend/modules/meetings/service.ts` (uniquement la suppression d'une pièce jointe au rejeu, point 4, si l'essai la prouve forgeable ; passage accordé le 2026-10-28 par ORCH, P-6)
- `tests/integration/sec-replay-noyau-*.test.ts` (nouveaux) et, pour l'adaptation d'une fixture d'identifiant (point 3), l'essai existant concerné, cité dans le journal
- `docs/chantiers/SEC-REPLAY-NOYAU.md` (cette fiche)

## Journal

2026-10-28 — Fiche écrite par ORCH d'après la demande 1 et la demande 2 de `SEC-REPLAY-IDENTIFIANTS`.
2026-10-28 — Départ vérifié : tête `49b7deef4c0071d7525a18e95a0c094dc9b26bdf` (contient la fusion `1de9bf9` de sec-replay-identifiants).
2026-10-28 — Essais rouges `tests/integration/sec-replay-noyau-identifiants.test.ts` écrits avant le correctif : 12 rouges sur 13 (9 `items.create` hostiles acceptés et appliqués : état `applied`, 2 `checklist.add`, et `meetings.removeAttachment` rejoué sur une ligne déjà empoisonnée : **le fichier hors de l'espace est supprimé**, constaté).
2026-10-28 — Correctif : `newEntityId()` refuse au rejeu (`VALIDATION`, rien appliqué) un identifiant sans forme `UUID_PATTERN` ; `removeAttachment` refuse (`VALIDATION`) un chemin hors de `files/meetings/<réunion>/` ou une réunion à identifiant non conforme. Essais : 13/13 verts.
2026-10-28 — Preuves : typecheck node+web, lint:boundaries verts ; 137 fichiers d'essais ciblés verts hors `documents-one` (4 échecs préexistants constatés aussi sans correctif) ; e2e deux passes.
2026-10-28 — Audit : `newEntityId()` (communications, ui, checklists, recordings/shares, meetings, access, imports) passe par le garde ; les autres `newId()` (session.record, recordings, providers, extensions, sync) sont des identifiants locaux non imposés au rejeu. Aucune fixture existante adaptée (aucun essai existant rouge).

2026-10-29 — **Annonce d'ORCH (P-6) : passage accordé à F2-DEPOT-DOSSIER** (D-63, F1A intégrée) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/F2-DEPOT-DOSSIER.md` : `src/backend/modules/sync/recovery-fields.ts` (entrées `projectfile.*` seulement) et `src/backend/modules/backup/audit.ts` (entrées de libellés et regex `SUMMARY_SUBJECT` : extension confirmée par ORCH). Passage limité à ce que la fiche F2 écrit (« uniquement … ») ; aucune session ne tourne pour SEC-REPLAY-NOYAU.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à F3-RELAIS-PROJET** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/F3-RELAIS-PROJET.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour SEC-REPLAY-NOYAU.

2026-10-30 — **Annonce d'ORCH (P-6) : passages accordés à CORR-VERSION-PROJET** (D-63) pour les fichiers de cette zone listés dans « Fichiers attribués » de `docs/chantiers/CORR-VERSION-PROJET.md`, « uniquement » ce que cette fiche écrit ; aucune session ne tourne pour SEC-REPLAY-NOYAU.

## Demandes au coordinateur

(vide)

## Limites

- `syncOperationSchema.createdIds` **non borné** (décision d'étude) : le garde du cœur refuse déjà l'opération au point (qui la rejoue) avant qu'elle soit appliquée ; resserrer le schéma ferait échouer la lecture de tout journal contenant déjà une opération à identifiant d'une autre forme (blocage silencieux d'un `pull`). Non mesuré sur un journal réel ; si ORCH le souhaite, traitement à part (tolérance de lecture + refus en écriture).
- Le point refuse par le rejeu : un point qui ne rejouerait pas une méthode (sans module correspondant) n'est pas couvert par ce garde.
- Lignes empoisonnées : seule la suppression de pièce jointe est bornée ; aucun nettoyage ni migration des lignes existantes (hors mission).
- Seuls `items.create`, `checklist.add` et `meetings.removeAttachment` ont un essai forgé ; les autres appelants de `newEntityId()` relèvent du même garde, non forgés un à un.
- `tests/integration/documents-one.test.ts` : 4 échecs **préexistants** (lecteur OneNote facultatif absent), identiques sans mon correctif.
- e2e (`node scripts/build.mjs` puis `run-e2e.mjs`, deux passes) : tous les `sync*.spec.ts` et `documents*.spec.ts` verts sauf `documents-one.spec.ts` (échec aux deux passes, message « lecteur OneNote facultatif absent » : composant non préparé dans ce conteneur ; non comparé à une base sans mon correctif, cause lisible sans rapport avec les identifiants).
- Statut : « intégré (Linux), postes simulés » pour le garde, sous réserve de ces deux échecs de composant absent.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
