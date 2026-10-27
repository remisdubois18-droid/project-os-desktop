# DOC-0-SONDES — Documents entre postes, tranche DOC-0 : sondes et contrats partagés

- **Branche** : `claude/doc-0-sondes` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-42, UC-27, UC-25, UC-23, UC-13
- **État** : lancé le 2026-10-27 par ORCH (vague 38). Décisions D-47 et **D-49** (version concurrente : « version en attente », D-SD-1 A ; modèles qui voyagent avec avertissement ; périmètre léger).
- **Estimation** [H] : 5 à 9 $.

## Mission

Exécute la tranche **DOC-0** de `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` (§3, §4, §5.1) après l'avoir **lue en entier** (y compris §2.3 : les cinq défauts qui feraient échouer une réplication naïve, et la relecture adversariale). Le propriétaire a choisi D-SD-1 A : **le point attribue le numéro de version**, la version déposée en même temps par deux postes reste « en attente » sur le second jusqu'à l'accord du point (« port au retour » de `sd`), surcoût estimé 25 à 40 $ [H] porté par DOC-1/DOC-1b, pas par cette tranche.

Cette tranche ne contient **aucune logique métier** : elle pose les contrats partagés (un seul responsable à la fois, CLAUDE.md) et **prouve par des sondes** ce que la conception a seulement déduit.

À faire :
1. **Reprise de l'existant (CTRL-5, avant d'écrire)** : lis la branche **non intégrée** `origin/claude/chantier-sd-documents` (`git show`, `git grep` ; fiche `docs/conception/propositions-2026-10-17/sync-documents.md` §3.1, §4.1 — 12 000 lignes, lis seulement ce qui est nécessaire). Établis dans la fiche (« Journal ») : ce qu'elle contient réellement pour les documents (`documents.0004_marques_ouverture`, `replication: { stationTables: ['document_edit_marks'], uncapturedMethods: ['documents.*'] }`), ce qui est **réutilisable** par DOC-1 (code, essais, schémas), ce qui **entrerait en collision** (migration `0004`, `uncapturedMethods`), et propose l'ordre d'intégration et la règle de renumérotation (« celui qui s'intègre en second renumérote avant le gel »). Ne touche pas cette branche.
2. **Contrats additifs** (§4 lignes 1 à 4 de la conception) : les 5 méthodes « enregistrer » (`documents.recordCreation`, `documents.recordVersion`, …, `packs.recordPack`, voir §3.2 de la conception ; **noms et paramètres exacts à arrêter ici**, avec `API_PARAM_SCHEMAS`) dans `contracts/api/documents.ts` et `packs.ts` ; `REPLAY_ONLY_METHODS` (`contracts/capture.ts`) ; lignes du catalogue d'accès (`access/catalog.ts`, `decision.ts` : `equivalentTo` accepte une **liste** ; le type `string` reste accepté) ; `modules/types.ts` : champs **facultatifs** « localiser/poser » de `ManagedFilesDeclaration` et « sous-dossier servi » de `ObjectFileDirDeclaration`. Aucune méthode n'est implémentée : une méthode appelée directement répond `FORBIDDEN` comme `imports.apply`, et sans handler elle est déclarée « à venir » ; **aucun module ne change de comportement**.
3. **Les six sondes** (§5.1), chacune un essai dont le **résultat réel est consigné** (rouge, vert ou `it.fails` nommé) : (1) un document créé sur A après l'inscription n'atteint jamais B ; (2) `generate` sur un document à copie modifiée ouvre deux transactions ; (3) la copie de travail de A part dans l'état servi ; (4) `receive` pose le fichier hors du Dossier des documents ; (5) un `INSERT` en doublon de version au rejeu du point : refus propre ou erreur interne ? ; (6) un poste sans la méthode reçoit l'opération : arrêt explicite, saut ou divergence silencieuse ? Une sonde dont la conclusion contredit la conception est **le résultat le plus utile** : écris-la en tête de la fiche.
4. Mets à jour `tests/unit/access.test.ts` (plafond / lignes), `tests/unit/capture-declarations.test.ts` et ce que l'inventaire des contrats exige, pour que `npm run typecheck`, `capture-declarations`, `access`, `contracts*`, `recovery-fields-inventory` restent verts.

Preuve : sondes exécutées (sortie réelle citée), essais d'inventaire verts, typecheck des deux projets, lint des frontières, `lint:overlaps`. Une relecture adversariale du diff avant de pousser.

**Hors mission** : tout code de `documents/service.ts`, `packs/service.ts`, `sync/**`, migrations, renderer, DOC-1 à DOC-4 ; l'extension du magasin pour les modèles (K, DOC-2).

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/documents.ts`, `src/core/contracts/api/packs.ts`, `src/core/contracts/capture.ts` (uniquement l'ajout des méthodes « enregistrer » et de leurs noms rejouables ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/core/access/catalog.ts`, `src/core/access/decision.ts` (uniquement les lignes des nouvelles méthodes et `equivalentTo` en liste ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/backend/modules/types.ts` (uniquement les deux champs facultatifs ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/unit/access.test.ts`, `tests/unit/capture-declarations.test.ts` (uniquement les lignes et les listes des nouvelles méthodes)
- `tests/integration/collab-doc-sondes.test.ts`, `tests/unit/collab-doc-contrats.test.ts` (nouveaux)
- `docs/chantiers/DOC-0-SONDES.md` (cette fiche), `docs/revue/SONDES_DOC0_2026-10-27.md` (rapport des sondes, nouveau)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après la conception COLLAB-1-DOCUMENTS et la décision D-49.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
