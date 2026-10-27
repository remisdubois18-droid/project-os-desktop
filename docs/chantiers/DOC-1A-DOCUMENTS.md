# DOC-1A-DOCUMENTS — Documents entre postes, tranche DOC-1a : documents, versions et fichiers

- **Branche** : `claude/doc-1a-documents` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-42, UC-27, UC-25
- **État** : lancé le 2026-10-27 par ORCH (vague 39, après DOC-0). Décisions D-47, D-49, **D-51** (DOC-1 coupé en DOC-1a, DOC-1c, DOC-1b).
- **Estimation** [H] : 16 à 26 $ (DOC-0 observée : 3,69 $ pour 5 à 9 $ estimés). Au-delà de 1,5 × : arrête, commit, pousse, écris l'état en tête de la fiche.

## Mission

Exécute la tranche **DOC-1** de `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` (§2.3 C1 à C10, §3, §4, §5.2, §6, §7 relecture, §8), après l'avoir lue **en entier**, ainsi que le rapport des sondes `docs/revue/SONDES_DOC0_2026-10-27.md` (**les résultats réels priment sur les hypothèses de la conception** : sonde 5 doublon = `CONFLICT` générique « Cette valeur est déjà utilisée. » ; sonde 6 poste ancien = opération sautée avec trace ; le répartiteur répond `UNSUPPORTED` tant qu'une méthode n'a pas de gestionnaire). DOC-0 a posé les contrats (`documents.recordCreation`, `documents.recordVersion` ; `recordTemplate` et `recordTemplateVersion` restent « à venir » pour DOC-2 ; `ManagedFilesDeclaration.locate`, `ObjectFileDirDeclaration.servedSubdir`, `equivalentTo` en liste).

**Décisions d'ORCH (D-51)** : la branche en pause `claude/chantier-sd-documents` (sd-FUITE-PC, marque d'ouverture, aucun essai) **n'est pas relancée** et tu n'y touches pas ; **tu construis la base de la copie de travail** (table propre au poste `document_working_copies`, `stationTables`) et prends la migration **`documents.0004`** (renumérote-la si `migrations-frozen` ou la tête l'exige ; sd-FUITE-PC passera à 0005 si elle est relancée). La version concurrente est, dans cette tranche, **refusée avec reprise** (jamais écrasée) ; la « version en attente » (D-SD-1 A, numéro attribué par le point) est la tranche **DOC-1c**, après toi.

À faire (rouge d'abord, puis vert) :
1. **Réordonner en trois temps** (C3) `generate`, `importFile`, `importVersion`, `syncOne`/`syncExternal`, `setArchived` : *préparer* (lire, rendre, copier à côté, empreintes) → *déclarer* (`journalUnder`) → *écrire en une seule transaction* (relevé éventuel **et** nouvelle version) ; la sonde 2 (deux transactions) doit passer à une.
2. **`applyRecord` partagé** par le geste local et le rejeu, **`newEntityId()`** pour les identifiants (C2), gestionnaires `documents.recordCreation` et `documents.recordVersion` (rejeu seul : appel direct `FORBIDDEN`, texte du refus `REPLAY_ONLY_METHODS` rendu neutre dans `src/backend/api/dispatcher.ts` — une phrase, **vérifie la tête avant : DOC-3 peut l'avoir fait**), reprise de `at` et du compte de l'opération pour des lignes **identiques à l'octet** (concordance C9), `content_text` ≤ 1 Mio voyage sinon `text: null` recalculé par le récepteur.
3. **Octets** (§3.3) : `document_versions` en `managedFiles` (`project_id` : migration avec remplissage ; le déclencheur d'immutabilité est levé puis recréé **dans la même migration**, C7), `fileRefs` au premier niveau, chemin **dérivé** et jamais reçu, `withoutContent` au-delà de 128 Mio (D-SD-5), refus de tout segment non portable ; **extension `locate` lue** par `sync/contents.ts` (dépôt et réception : vérification de l'**empreinte** du fichier présent, jamais un écrasement, aucune copie locale recréée en Dossier des documents partagé : la sonde 4 doit se retourner) ; **`servedSubdir` lue** par `reduced.ts` et `station.ts` (la copie de travail ne quitte plus le poste : la sonde 3 doit se retourner).
4. **Base de la copie de travail** (C4, §3.4) : `syncOne` compare à **sa base**, plus à la dernière version ; trois cas à la réception d'une version (copie intacte rafraîchie ou signalée, copie modifiée gardée avec message, copie absente recréée) ; avertissement macros **D-SD-6 A** avant la première ouverture d'une version à macros reçue d'un autre membre.
5. **Version concurrente refusée avec reprise** : contrôle explicite `baseVersionId` dans `recordVersion` avec le message nommant l'auteur et le numéro (« Lou a ajouté la version 3 avant vous ; votre fichier est conservé. ») ; le travail non retenu va au **dossier de récupération** fichier compris avec l'action « Enregistrer comme version N+1 » (nouvelle opération, aucun nouveau dépôt) ; document archivé, supprimé ou projet clôturé au rejeu → refus `CONFLICT` explicite.
6. **Poste ancien (sonde 6, D-51)** : pas de négociation de version ; l'opération `documents.record*` sautée par un poste qui ne la connaît pas doit produire un **message visible à l'écran de synchronisation** (« Ce poste doit être mis à jour : une opération sur les documents n'a pas pu être appliquée. ») au lieu de la seule trace du cycle (passage accordé dans `sync/service.ts` pour ce message **seulement**) ; ligne du guide `docs/guide/08-documents-modeles.md` (R-ANCIEN : mettre tous les postes à jour avant le premier document d'équipe).
7. **Droits** (§3.6) : lignes du catalogue déjà posées par DOC-0 ; essais compte en lecture seule, projet non lu, accès partiel (D-SD-2 B : ni fichier ni versions), dépôt par écrivain limité ; `recovery-fields.ts` : classer les `documents.*` captées.
8. **Retourne les assertions des sondes** 1 à 4 dans `tests/integration/collab-doc-sondes.test.ts` (la colonne « À retourner par DOC-1 » du rapport) et retire `documents.recordCreation` et `recordVersion` de `DOCUMENT_RECORD_METHODS_PENDING` (les deux autres restent).

Essais (rouges d'abord) : deux postes simulés (point + A + B) — document généré sur A visible sur B, **même fichier à l'octet près** ; import ; nouvelle version ; relevé d'une modification hors application ; archivage ; « B ouvre, A ajoute v2, B n'enregistre pas de fausse v3 » ; copie modifiée de B conservée ; Dossier des documents partagé : aucune copie recréée, empreinte vérifiée ; fichier de 128 Mio + 1 → `withoutContent` ; contenu absent du point → « réessayer » ; trois espaces identiques (empreintes comparées) ; aucun chemin ni octet dans `sync_ops.params` ; `tests/integration/documents-replication-deux-postes.test.ts` (nouveau) ; adaptation de `documents-dossier-partage`, `sync-etat-reduit-fichiers-objets`, `sync-fichiers-objets`, `documents-portees`, `recovery-fields-inventory`, `capture-declarations`, `migrations-frozen`, `collab-doc-sondes`.

Preuve : `npm run typecheck` des deux projets ; lint des frontières ; `documents*`, `sync-*`, `recovery-*`, `capture-declarations`, `access.test.ts`, `migrations-frozen` verts ; e2e `documents*.spec.ts` et `sync*.spec.ts` rejoués (deux passes après `node scripts/build.mjs`) ; **statut maximal : « intégré (Linux), deux postes simulés »** — la preuve à deux instances réelles est la tranche DOC-4. Une relecture adversariale **du code** avant de pousser.

**Hors mission** : modèles (DOC-2), packs (DOC-3), version en attente (DOC-1c), preuve à deux instances (DOC-4), négociation de version du protocole, `src/core/sync/*` et `sync-server/*` (sauf demande écrite).

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/documents/service.ts`, `src/backend/modules/documents/index.ts`, `src/backend/modules/documents/migrations.ts`, `src/backend/modules/documents/folder.ts` (uniquement la réplication : réordonnancement en trois temps, `applyRecord`, gestionnaires `documents.recordCreation` et `documents.recordVersion`, migration `0004`, base de la copie de travail, déclaration `replication` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/core/contracts/api/documents.ts` (uniquement les types des deux gestionnaires livrés et la liste `DOCUMENT_RECORD_METHODS_PENDING`)
- `src/backend/modules/sync/contents.ts`, `src/backend/modules/sync/reduced.ts`, `src/backend/modules/sync/station.ts`, `src/backend/modules/sync/realign.ts` (uniquement la lecture de `locate` et de `servedSubdir` ; passage accordé le 2026-10-27 par ORCH, P-6), `src/backend/modules/sync/recovery-fields.ts` (uniquement les lignes `documents.*`), `src/backend/modules/sync/service.ts` (uniquement le message du poste ancien)
- `src/backend/api/dispatcher.ts` (uniquement le texte du refus de `REPLAY_ONLY_METHODS`), `src/renderer/features/documents/*` et `src/renderer/features/sync/*` (uniquement l'avertissement macros, l'action « Enregistrer comme version N+1 » et le message du poste ancien ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/integration/documents-replication-deux-postes.test.ts` (nouveau ; uniquement ce nom, passage accordé par ORCH, P-6) ; `tests/integration/collab-doc-sondes.test.ts` ; adaptations de `documents-dossier-partage`, `sync-etat-reduit-fichiers-objets`, `sync-fichiers-objets`, `documents-portees`, `recovery-fields-inventory`, `capture-declarations`, `migrations-frozen` (uniquement ce que la livraison change) ; e2e `documents*.spec.ts` si un parcours change
- `docs/guide/08-documents-modeles.md` (uniquement la ligne R-ANCIEN et le statut de la réplication)
- `docs/chantiers/DOC-1A-DOCUMENTS.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après la conception COLLAB-1-DOCUMENTS, le rapport des sondes DOC-0 et D-51.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
