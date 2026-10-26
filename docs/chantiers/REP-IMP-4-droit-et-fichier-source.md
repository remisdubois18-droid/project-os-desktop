# REP-IMP-4 — Réplication des imports : droit d'exécution aligné (A) et fichier source d'un lot antérieur à l'inscription (I)

- **Branche** : `claude/rep-imp-replication-imports-4` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-06, UC-42
- **État** : lancé le 2026-10-26 par ORCH (vague 25)
- **Source** : demandes au coordinateur 1 (A) et 2 (I) de `docs/chantiers/REP-IMP-3-durcissement-replication.md` (REP-IMP-3 fusionné) ; revue adversariale d'ORCH (constats confirmés par vérification contradictoire) ; décision 4 de REP-IMP-2 (le fichier source ne quitte pas le poste importateur)
- **Estimation** [H] : 3 à 7 $ ; arrêt à 10 $.

## Mission

REP-IMP-3 a corrigé dix des douze défauts et laissé deux demandes que seul un changement hors de sa zone permet.

**A — le droit exigé au rejeu doit être exactement celui d'`imports.execute`.** État actuel : `imports.apply` est une capacité distincte ; pour éviter une divergence permanente, REP-IMP-3 **refuse avant toute écriture**, en équipe avec point, l'import d'un auteur qui ne pourrait pas faire rejouer `imports.apply` (message clair). C'est sûr mais gênant : un rôle accordé **par capacité** (`imports.preview` + `imports.execute`) ne peut plus importer en équipe, sans que le droit manquant ait un sens pour la personne. **Voulu** : le contrôle de rejeu de `imports.apply` s'évalue **comme celui d'`imports.execute`** (même capacité, même portée de projet), sans jamais rendre `imports.apply` appelable directement (`REPLAY_ONLY_METHODS` reste la seule porte) et sans élargir aucun droit existant. Deux pistes données par REP-IMP-3, à choisir après lecture de `src/core/access/decision.ts` (`selectorCovers`) et `catalog.ts` (`CapabilityPrecision`) : (1) un champ **facultatif** « capacité équivalente » (`imports.apply` ← `imports.execute`) lu par `selectorCovers` pour le cas `capability` ; (2) ne pas relever le plafond de 66 des méthodes « toujours permises » de `tests/unit/access.test.ts` sauf si la piste (1) est impossible et si tu l'écris au journal avec la raison. Après correction, **retire le refus préalable** devenu inutile (ou ne le garde que pour un auteur qui n'a vraiment pas `imports.execute`) et rejoue l'essai rouge de REP-IMP-3 (`A … n’a que « imports.execute »`) : l'import doit **voyager**.

**I — le fichier source d'un lot importé avant l'inscription du poste ne doit pas quitter le poste.** État actuel (défaut reproduit par REP-IMP-3, essai `it.fails`) : le fichier conservé d'un lot fait **avant** que le poste rejoigne l'équipe est dans l'état initial envoyé au point puis, par `objectFileDirs`, dans l'état servi aux autres postes — colonnes que la personne avait **exclues** de l'import comprises. Cela contredit la décision 4 et le guide. **Voulu** : ce fichier ne quitte jamais le poste (comme pour les lots faits après l'inscription, où `stored_path` est nul sur les autres postes). REP-IMP-3 a trouvé les contraintes : retirer `objectFileDirs` du module `imports` (ou le déclarer `stationFileDirs`) casse les essais `sync-etat-reduit-fichiers-objets` et `sync-fichiers-objets` (ils épinglent que le fichier suit sa ligne : **adapte-les à la nouvelle règle**) et le contrôle d'intégrité (« fichier conservé référencé par la base absent » sur le poste rejoint, la ligne gardant `stored_path`) : traite `import_batches.stored_path` **dans l'état envoyé et servi** (valeur nulle pour les lignes dont le fichier ne voyage pas) plutôt que d'affaiblir le contrôle d'intégrité. Passe l'essai `it.fails` en `it`.

**Arrêts obligatoires** (note l'état en tête de la fiche, pousse, rends la main) : une migration, un changement du format de `sync_ops` ou du contrat `sync` devient nécessaire ; la piste retenue pour A élargit un droit existant ; plus de 10 $.

**Hors mission** : `dispatcher.ts` et `BackendApp.dispatcher` (public : décris seulement), `call-context.ts`, `capture.ts`, `journal.ts`, tout autre défaut de la revue (traités par REP-IMP-3).

**Première étape** : lis `docs/chantiers/REP-IMP-3-durcissement-replication.md` (journal A et I, demandes 1 et 2) et ses essais `tests/integration/imports-replication-durcissement.test.ts`, puis `decision.ts`, `catalog.ts`, `modules/imports/index.ts`, `modules/sync/` (état initial, état réduit, `objectFileDirs`).

**Preuve exigée** : essais rouges d'abord (A : rôle par capacité qui voyage ; I : l'essai `it.fails` devenu `it`, plus un essai « lot fait après l'inscription » inchangé) puis verts ; `npx vitest run tests/unit/access tests/integration/acces tests/unit/imports tests/integration/imports tests/integration/sync tests/unit/sync-fichiers-objets tests/integration/capture tests/unit/migrations-frozen tests/unit/capture-declarations tests/unit/recovery-fields-inventory` ; `typecheck`, `lint:boundaries`. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/core/access/decision.ts` (uniquement le cas `capability` de `selectorCovers` pour l'équivalence), `src/core/access/catalog.ts` (uniquement `CapabilityPrecision` et les lignes d'`imports.apply` et d'`imports.execute`), `tests/unit/access.test.ts` et `tests/integration/acces-canaux-reunion.test.ts` (uniquement ces lignes)
- `src/backend/modules/imports/service.ts` (uniquement `declareReplication` et le refus préalable de A), `src/backend/modules/imports/index.ts` (uniquement la déclaration des dossiers de fichiers pour I)
- `src/backend/modules/sync/` (uniquement l'état initial et l'état réduit : la valeur de `import_batches.stored_path` et les dossiers de fichiers qui voyagent, pour I ; si un autre fichier de ce dossier est nécessaire, demande au coordinateur d'abord), `src/backend/workspace/integrity.ts` (aucune modification attendue : écris une demande si elle devient nécessaire)
- Essais : `tests/integration/imports-replication-durcissement.test.ts`, `tests/integration/imports-replication-deux-postes.test.ts`, `tests/integration/sync-etat-reduit-fichiers-objets.test.ts`, `tests/unit/sync-fichiers-objets.test.ts` (uniquement les attentes qui épinglent « le fichier du lot suit sa ligne »), essais d'accès voisins (uniquement les lignes d'`imports.apply`)
- `docs/guide/10-import.md` (uniquement les phrases sur les droits et sur le fichier source), `docs/CONTRACTS.md` (une ligne du journal), `docs/chantiers/REP-IMP-3-durcissement-replication.md` (une ligne : A et I traités), `docs/chantiers/REP-IMP-4-droit-et-fichier-source.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B) après la fusion de REP-IMP-3 (`REP-IMP-3` : 5,52 $, 10 défauts sur 12 corrigés, A partiel et I non corrigé).
2026-10-26 — Étape A : essai rouge (rôle `imports.preview` + `imports.execute`, refus « imports.apply » au lieu de voyager) puis vert. Piste (1) retenue : champ facultatif `equivalentTo` (`catalog.ts`, `imports.apply` ← `imports.execute`) lu par `selectorCovers` (cas `capability`) ; plafond de 66 inchangé. Aucun droit élargi : `imports.apply` reste rejeu seul (`REPLAY_ONLY_METHODS`), les sélecteurs de groupe/nature/tout couvraient déjà les deux. Refus préalable de `declareReplication` retiré (redondant : l'appelant a passé le contrôle d'`imports.execute`, même capacité et même portée). Essais : `access.test.ts` (équivalence, sens unique), durcissement A (voyage + refus sans `imports.execute`).
2026-10-26 — Étape I : essai `it.fails` de REP-IMP-3 passé en `it`, constaté rouge (fichier dans le point) ; ajout d'un essai « lot fait après l'inscription » (déjà vert, inchangé) et d'assertions `stored_path` nul chez le point et B + `requireFilesOnDisk`. Correctif : `imports` déclare `stationFileDirs: ['imports']` (plus d'`objectFileDirs`) et une nouvelle déclaration générique `replication.stationColumns` (`import_batches.stored_path`) lue par `sync` (`nullStationColumns` dans `station.ts`, appelée à l'état initial, à la jonction et dans l'état réduit) ; vert. Essais adaptés (le fichier ne suit plus sa ligne) : `sync-etat-reduit-fichiers-objets` (dont point d'avant : `olderPointModules` ignore aussi les deux déclarations), `sync-fichiers-objets`, `sync-portees-coordination` (une ligne, hors attribution : épingle la déclaration d'`imports`). Guide et `CONTRACTS.md` mis à jour.
2026-10-26 — Vérifications : `typecheck`, `lint:boundaries` conformes ; commande de la fiche : 124 fichiers verts, 1367 essais, 6 `expected fail` (5 préexistants + l'essai de la demande 1 ci-dessous). Une relecture de diff faite.

2026-10-26 — Demande 1 (réalignement : `nullStationColumns` et report du `stored_path` des lots du poste) traitée par REP-IMP-5.

## Demandes au coordinateur

1. **`src/backend/modules/sync/realign.ts` (hors attribution)** : appeler `nullStationColumns(db, modules, present)` (`station.ts`) sur la copie préparée du réalignement, au même endroit que le retrait des dossiers propres au poste. Sans cela : (a) face à un point d'avant REP-IMP-4 qui sert encore `stored_path` renseigné, le réalignement échoue à la réouverture (« fichier conservé référencé par la base absent », données d'origine conservées) — essai `it.fails` « point plus ancien : le réalignement… » dans `sync-etat-reduit-fichiers-objets.test.ts`, à convertir en `it` ; (b) face à un point à jour, le poste réaligné perd le chemin du fichier de ses propres lots (le fichier reste sur disque, le lot ne le désigne plus) : une remise du `stored_path` d'origine pour les lots du poste serait le correctif complet. Limite dite au guide.
2. **`src/backend/modules/types.ts` et `tests/integration/sync-portees-coordination.test.ts` (hors attribution, touchés)** : ajout de `ReplicationDeclaration.stationColumns` (champ facultatif, commenté) et adaptation d'une attente. Nécessaires à I sans coder `import_batches` en dur dans `sync` ; à ratifier ou refuser.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
