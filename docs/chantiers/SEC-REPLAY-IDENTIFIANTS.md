# SEC-REPLAY-IDENTIFIANTS — Un identifiant ou un nom reçu d'un autre poste ne doit jamais bâtir un chemin hors du dossier prévu (audit et correctifs)

- **Branche** : `claude/sec-replay-identifiants` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-42, UC-27, UC-25 ; sécurité (membre d'équipe hostile)
- **État** : lancé le 2026-10-27 par ORCH (vague 46), sur la demande 5 de `docs/chantiers/DOC-2-MODELES.md` et la relecture de DOC-2 (qui a trouvé et corrigé le cas des modèles). **Interrompu le 2026-10-27 par le propriétaire (la session n'avait rien poussé ; elle annonçait « écriture hors espace de B prouvée » pour un `documentId` forgé, non conservée) ; relancé le 2026-10-28 (vague 47) avec la même fiche : refais l'audit et les essais rouges depuis le début.** Le mode équipe reste dans le produit (D-59) : ce chantier est prioritaire avant tout partage réel entre deux PC.
- **Estimation** [H] : 3 à 6 $ (arrête et écris l'état en tête de cette fiche à 9 $).

## Mission

DOC-2 a trouvé, par un essai « identifiant hostile » **rouge**, qu'une opération de rejeu `documents.recordTemplate` acceptée au point portait un `templateId` quelconque (le contrat `idSchema` ne borne que la longueur : `src/core/contracts/api/common.ts:7`, `z.string().min(1).max(64)`), et que le récepteur en bâtissait le chemin de fichier : refusé depuis, par `UUID_PATTERN` (`src/core/domain/ids.ts`). **Les mêmes méthodes de rejeu de DOC-1a, `documents.recordCreation` et `documents.recordVersion`, dérivent aussi un chemin d'un identifiant imposé** (`files/documents/<documentId>/versions/…`, `versionPath` dans `src/backend/modules/documents/service.ts`) : **non sondées**. Un membre d'équipe qui a le droit d'écrire peut-il, par une opération forgée acceptée au point, faire écrire un fichier **hors** de `files/documents/` sur chaque poste récepteur (`documentId` du genre `../…`) ?

Lis `CLAUDE.md`, `docs/chantiers/DOC-2-MODELES.md` (journal, relecture adversariale, demande 5), `docs/chantiers/DOC-1A-DOCUMENTS.md`, `docs/chantiers/DOC-1B-REDUIT.md`, `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` (§3.2 à §3.5), puis le code : `src/backend/modules/documents/{service,index}.ts`, `src/core/contracts/api/documents.ts` (`recordedVersions`, `recordedFileRefs`, `portableName`), `src/core/domain/ids.ts`, `src/backend/modules/sync/{contents,service}.ts` (réception), et le mécanisme d'essai « identifiant hostile » de `tests/integration/doc-modeles-deux-postes.test.ts` / `doc-modeles-point.test.ts` (**réutilise leur montage** pour forger l'opération acceptée au point).

À faire (rouge d'abord, puis vert) :
1. **Audit** : liste **tous** les endroits où un identifiant, un numéro ou un nom **reçu dans une opération rejouée** (ou lu d'une ligne répliquée) bâtit un chemin de fichier ou de dossier sur un poste : `documents.recordCreation`, `documents.recordVersion` (`documentId`, identifiants de versions, `fileName`, `workingName`), tous les modules qui déclarent `objectFileDirs` ou `managedFiles` (documents, imports `files/imports/<lot>`, réunions `files/meetings/<réunion>` et pièces jointes, enregistrements, connecteurs, extensions…), la copie de travail, les dossiers de récupération (`recovered/`, `sync_recovery_items`). Pour chacun : **forgé ou non forgeable** (par quoi est-il borné : contrat, `UUID_PATTERN`, `portableName`, dérivation par le récepteur d'un nom déjà validé), avec fichier:ligne.
2. **Essais rouges** pour chaque cas **forgeable** : opération forgée (identifiant hostile `../x`, `..\\x`, absolu, nom réservé, séparateur, octet nul, 64 caractères de `.`) **acceptée par le point** puis rejouée par un second poste : constate où le fichier atterrit (ou que rien n'est écrit) et **rouge** s'il sort du dossier prévu.
3. **Correction** au plus près du contrat ou du gestionnaire (même forme que DOC-2 : refus `VALIDATION`, « rien n'a été appliqué », **au point comme au récepteur**) : borner ces identifiants à la forme d'un identifiant créé par l'application (`UUID_PATTERN`) là où l'application les crée toujours ainsi ; **ne casse aucun document existant** (vérifie que les identifiants réellement créés — `newId()` — passent le motif ; un identifiant ancien d'une autre forme doit être cité et traité à part, jamais refusé en silence). Ne change pas le comportement des appels légitimes.
4. Un essai de **non-régression** par correction (un identifiant normal passe) ; l'essai « deux postes » de DOC-1a continue de passer.
5. **Limites** : ce que tu n'as pas pu forger ni borner, en clair.

Preuve : essais rouges puis verts, sorties citées ; `npm run typecheck` des deux projets ; lint des frontières ; `documents*`, `doc-*`, `sync-*`, `workspace*`, `backup*`, `recovery-*`, `capture-declarations`, `migrations-frozen`, `meetings*`, `imports*`, `recordings*` verts ; e2e `documents*.spec.ts` et `sync*.spec.ts` en deux passes après `node scripts/build.mjs` (préparation d'un conteneur neuf : `npm ci --ignore-scripts`, `apt-get update -qq && apt-get install -y -qq bubblewrap`, `rustup toolchain install 1.90.0 --profile minimal` puis `node scripts/one/build.mjs --cargo … --rustc …`, `NODE_USE_ENV_PROXY=1 npm run prepare:access`, `node scripts/ensure-electron.mjs`). Une relecture adversariale de ton propre diff. **Aucune règle de sécurité n'est assouplie**, aucune variable de contournement dans le produit. **Statut visé : « intégré (Linux) »**.

**Hors mission** : version en attente, nouvelles fonctions, refonte du dossier de récupération.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/documents/service.ts`, `src/backend/modules/documents/index.ts` (uniquement la validation des identifiants et noms reçus ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/core/contracts/api/documents.ts`, `src/core/contracts/api/common.ts` (uniquement le motif d'identifiant des méthodes de rejeu, sans changer `idSchema` des méthodes d'usage ; passage accordé le 2026-10-27 par ORCH, P-6), `src/core/domain/ids.ts` (uniquement si une aide manque)
- `src/backend/modules/meetings/*`, `src/backend/modules/imports/*`, `src/backend/modules/recordings/*`, `src/backend/modules/connectors/*`, `src/backend/modules/sync/{contents,service,station,realign}.ts` (uniquement la validation d'un identifiant ou d'un nom reçu **prouvée forgeable par un essai rouge de cette fiche** ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/integration/sec-replay-identifiants-*.test.ts` (nouveaux)
- `docs/chantiers/SEC-REPLAY-IDENTIFIANTS.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après la demande 5 de DOC-2.

## Demandes au coordinateur

(aucune pour l'instant)

## Limites

(à remplir)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.

