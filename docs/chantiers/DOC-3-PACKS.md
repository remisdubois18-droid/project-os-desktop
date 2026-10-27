# DOC-3-PACKS — Documents entre postes, tranche DOC-3 : packs

- **Branche** : `claude/doc-3-packs` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-42, UC-13 (packs de publication)
- **État** : livré sur la branche le 2026-10-27 (base `20ffa89d52c4415d1420768672b6ca3584b80dff`, vérifiée = `origin/claude/scr-integration`) ; preuve et limites ci-dessous. Décisions D-47, D-49, D-51.
- **Estimation** [H] : 3 à 6 $.

## Mission

Exécute la tranche **DOC-3** de `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` (§3.8, §5.5, §6), après avoir lu la conception **en entier** et le rapport des sondes `docs/revue/SONDES_DOC0_2026-10-27.md` (en particulier la sonde 5 : un doublon est un refus `CONFLICT` générique « Cette valeur est déjà utilisée. » ; la sonde 6 : une méthode inconnue d'un poste ancien est sautée avec une trace). DOC-0 a posé le contrat `packs.record` (rejeu seul, schéma strict, `PACK_RECORD_METHODS_PENDING`, ligne du catalogue, `REPLAY_ONLY_METHODS`, `recovery-fields.ts` : `none()`).

À faire (rouge d'abord, puis vert) :
1. **`packs/service.ts`, `packs/index.ts`** : `packs.create` et `packs.import` se **journalisent sous** `packs.record` (`journalUnder`, patron des imports) avec le pack **complet** (clé, version, nom, contenu, somme de contrôle, origine, source) ; `packs.import` ne porte plus son `path` ; `packs.create` lit un modèle **à l'origine seulement** (au rejeu on n'exécute aucune lecture, on écrit le résultat). **Un seul chemin d'écriture des lignes** (`applyRecord`) appelé par le geste local et par le rejeu ; le rejeu reprend `at` et le compte de l'opération pour que les lignes soient **identiques à l'octet** (concordance, `SELECT *`). `packs.record` appelée directement : `FORBIDDEN` (gestionnaire livré : le répartiteur ne répond plus `UNSUPPORTED`). Déclaration `replication` du module `packs` (table `packs_versions`, `uncapturedMethods` explicite pour ce qui reste propre au poste).
2. **Même clé et même version sur deux postes avec des contenus différents** : le second est refusé par le point avec le message existant « existe déjà dans l'espace » (et non le générique) ; le pack du perdant va au **dossier de récupération** (`sync/recovery-fields.ts`, classer `packs.create`, `packs.import`, `packs.record` comme la conception le décrit) — **sans effacer ni écraser** ; même contenu : idempotent.
3. Retire `packs.record` de `PACK_RECORD_METHODS_PENDING` (la liste devient vide ; le balayage `tests/qualite/droits-balayage.spec.ts` la lit) et le texte neutre du refus `REPLAY_ONLY_METHODS` si DOC-1a ne l'a pas déjà rendu neutre (`src/backend/api/dispatcher.ts`, une phrase ; **ne le fais qu'une fois**, vérifie la tête avant).
4. Essais `tests/integration/packs-replication-deux-postes.test.ts` (nouveau, deux postes simulés comme `imports-replication-deux-postes.test.ts` : pack créé sur A (avec référence de modèle) présent sur B, **identique** ; import ; même clé et version en parallèle → refus présenté + récupération ; compte en lecture seule ; trois espaces identiques ; aucun chemin ni octet dans `sync_ops.params` ; pack rejoué deux fois → une ligne ; `packs.resolveTemplates` sur B affiche « modèle non résolu » tant que DOC-2 n'est pas livré) et adaptation de `recovery-fields-inventory`, `capture-declarations`, `packs*` existants.

Preuve : essais rouges d'abord ; `npm run typecheck` des deux projets ; lint des frontières ; `packs*`, `recovery-fields-inventory`, `capture-declarations`, `access.test.ts`, `collab-doc-contrats`, `collab-doc-sondes` (les sondes 1 à 6 ne portent pas sur les packs : elles doivent rester vertes) ; e2e `packs.spec.ts` (deux passes après `node scripts/build.mjs`). Une relecture adversariale de ton diff avant de pousser.

**Hors mission** : documents et modèles (DOC-1a, DOC-2), `sync/**` (hors `recovery-fields.ts`), migrations (aucune), contrats autres que `packs.ts`.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/packs/service.ts`, `src/backend/modules/packs/index.ts` (uniquement la réplication : `packs.record`, `applyRecord`, déclaration `replication` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/core/contracts/api/packs.ts` (uniquement la liste `PACK_RECORD_METHODS_PENDING` et les types de `packs.record` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/backend/modules/sync/recovery-fields.ts` (uniquement les lignes `packs.*` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/backend/api/dispatcher.ts` (uniquement le texte du refus de `REPLAY_ONLY_METHODS`, si DOC-1a ne l'a pas déjà fait)
- `tests/integration/packs-replication-deux-postes.test.ts` (nouveau) ; `tests/integration/recovery-fields-inventory.test.ts`, `tests/unit/capture-declarations.test.ts`, `tests/unit/collab-doc-contrats.test.ts` (uniquement ce que la livraison de `packs.record` change)
- `docs/chantiers/DOC-3-PACKS.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après la conception COLLAB-1-DOCUMENTS et le rapport des sondes DOC-0.
2026-10-27 — Essais `packs-replication-deux-postes.test.ts` écrits d'abord : 6 sur 6 rouges (`packs.create` restait `local`).
2026-10-27 — `packs.record` livré : `commit` (geste local, journalise sous `packs.record` puis `applyRecord` à l'instant de l'opération), `record` (rejeu), `applyRecord` (chemin unique, idempotent à contenu égal, refus « existe déjà dans l’espace » sinon), `replication` du module, `summary` ajouté au contrat `packs.record`, `PACK_RECORD_METHODS_PENDING` vide, classement `recovery-fields.ts`, texte de `REPLAY_ONLY_METHODS` rendu neutre (une fois).
2026-10-27 — Vert : 6 essais nouveaux, `packs*`, inventaire, déclarations, accès, contrats, sondes ; typecheck des deux projets ; frontières ; e2e `packs.spec.ts` (2 passes).

## Demandes au coordinateur

- **Dossier de récupération du pack perdant (limite)** : `recovery.ts` ne verse que les entrées `create` d'objets à identifiant créé ; un pack n'en crée pas. `packs.record` est classée `whole(['content'])` : le **contenu** du pack du perdant est versé (au réalignement), mais clé, version et nom restent au journal (`sync_ops.params`). Pour les verser, `enteredValues` devrait accepter plusieurs champs `whole` (ou un `create` sans identifiant créé) : demande à K (`sync/recovery-fields.ts` hors lignes `packs.*`).
- **Deux échecs préexistants** (identiques sans mes changements) : `sync-dossier-recuperation.test.ts` (13 bis) et (20 bis), réunions (`meetings.updateNotes`, `meetings.updateAgendaPoint`) : à confier à la zone des réunions / K.
- **Concordance** : deux postes qui importent le **même** fichier hors ligne donnent des lignes de même empreinte mais `added_at`/`added_by` propres à chaque poste ; le point garde la première (idempotent, aucun refus voulu), l'autre poste garde la sienne : écart de ces deux colonnes seulement, à traiter par K (réalignement) si on veut l'effacer.
- **Pack installé par une extension** (`extensions.install` appelle `packs.import` en imbriqué) : reste local, comme avant (opération de premier niveau à chemin local). À décider si l'installation d'extension doit un jour partager ses packs.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
