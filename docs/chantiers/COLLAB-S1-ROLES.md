# COLLAB-S1-ROLES — Conflits à deux postes, tranche S1 : rôles de projet (A6 et RV1)

- **Branche** : `claude/collab-s1-roles` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-42, UC-09
- **État** : lancé le 2026-10-27 par ORCH (vague 37, d'après les conceptions COLLAB-0-CONFLITS et AP-0-PLAN et les décisions D-47)
- **Estimation** [H] : 3 à 6 $

## Mission

Exécute la **tranche S1** de `docs/conception/COLLAB_CONFLITS_2026-10-27.md` (§4.2 lignes A6 et RV1, §5, §6 « S1 »), après l'avoir **lue en entier** (y compris la relecture adversariale §7 et les limites §8). Décisions retenues par ORCH le 2026-10-27 d'après les recommandations du document (D-48) : Q1 on **reprend** A6 et RV1 ici (la fiche `sync-documents` en pause ne les livre pas) ; Q2 **le point gagne en le disant, arbitrage humain, jamais le dernier écrivain en silence** ; Q3 « personne + compte » est **une paire** ; Q9 **écriture canonique seule** (pas de migration dans cette tranche).

À faire (rouge d'abord, puis vert) :
1. **A6** : `phases.assignRole` inscrit dans l'événement `role_assigned` une clé `roles.<clé>.accountId` (valeur effective : `person ? accountId : null`) **seulement si elle change** ; la clé `roles.<clé>` (personne) reste inchangée ; l'essai A1 (`tests/integration/sync-capacites-equipe.test.ts:904-926`) reste vert.
2. **RV1** : `assignRole` écrit la colonne JSON `role_assignments` sous forme **canonique** (clés de rôles triées, forme interne fixe) pour que le texte soit indépendant de l'ordre des rejeux.
3. `servedValue` / `recovery-fields` : déclarer la nouvelle clé comme le document le décrit ; `ConflictsSection.tsx` : libellé lisible (« compte associé au rôle « chef » »), le compte s'affiche par son nom, pas par son identifiant.
4. Les essais `it.fails` **A6 (l. 934) et RV1 (l. 956)** deviennent des `it` ordinaires **dans cette tranche** ; ajoute `tests/integration/sync-roles-conflits.test.ts` (cas du §6 S1 : compte seul des deux côtés, personne + compte dans **une** carte, compte retiré, trois postes, rôle A + rôle B dans les deux ordres, mode individuel).
5. Aucun changement de protocole, de `authority.ts`, de `conflicts.ts` ni de contrat partagé ; si tu en trouves besoin, écris-le en « Demandes au coordinateur » et arrête-toi.

Preuve : essais écrits d'abord et constatés rouges ; `sync-capacites-equipe`, `phases*`, `recovery-*` (dont `recovery-fields-inventory`), `capture-declarations` verts ; `npm run typecheck` des deux projets ; lint des frontières ; `tests/qualite/roles-projet-equipe.spec.ts` rejoué (`apt-get install -y -qq gnome-keyring libsecret-tools dbus`, `node scripts/build.mjs`, `node scripts/ensure-electron.mjs`, `sh tests/qualite/avec-trousseau.sh roles-projet`). Une relecture adversariale de ton diff avant de pousser.

**Hors mission** : A2, A3 (tranche S2), A5 (tranche S3), la preuve à deux instances de toutes les tranches (S4), la migration de normalisation du JSON, `src/core/sync/*`, `sync-server/authority.ts`, `protocol.ts`.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/core/phases.ts` (uniquement `assignRole` : clé `roles.<clé>.accountId` et écriture canonique ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/backend/modules/sync/recovery.ts`, `src/backend/modules/sync/recovery-fields.ts` (uniquement la déclaration de la clé `roles.<clé>.accountId` et sa valeur servie)
- `src/renderer/features/sync/ConflictsSection.tsx` (uniquement les libellés de clé)
- `tests/integration/sync-capacites-equipe.test.ts` (uniquement A6 et RV1 : `it.fails` → `it` ; A2, A3, A5 restent `it.fails`)
- `tests/integration/sync-roles-conflits.test.ts` (nouveau)
- `docs/chantiers/COLLAB-S1-ROLES.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après les conceptions de la vague 36.
2026-10-27 — Essais écrits d'abord : A6 et RV1 (`it.fails` → `it`) et 7 essais de `sync-roles-conflits.test.ts` constatés rouges (9 échecs sur 9).
2026-10-27 — `assignRole` : clé `roles.<clé>.accountId` (valeur effective, seulement si elle change), colonne écrite en forme canonique (rôles triés, forme interne `{person, accountId, label}`) ; `servedValue` lit le compte ; libellé « compte associé au rôle « chef » » et compte présenté par son nom (repli « un compte de l’espace », jamais l’identifiant). Essais verts (44 passés, 3 `it.fails` attendus : A2, A3, A5).
2026-10-27 — Relecture adversariale du diff : entrées anciennes sans `accountId` lues comme `null` (écriture canonique les complète, même contenu partout) ; retrait d'un rôle (`person: null`) inscrit aussi le compte qui passe à `null` ; aucune clé de compte quand il ne change pas (A1 inchangé) ; `access.accounts` refusé à un compte non administrateur → repli sans identifiant. Aucun défaut retenu.

## Demandes au coordinateur

- `src/backend/modules/sync/recovery-fields.ts` (non modifié) : déclarer `accountId` comme champ saisi de `phases.assignRole` (clé `roles.{roleKey}.accountId`) rend rouge `tests/integration/recovery-fields-inventory.test.ts:123` (attend exactement le seul champ `person`), fichier hors attribution. À faire par le responsable de ce test : ajouter `{ path: 'accountId', key: 'roles.{roleKey}.accountId' }` dans `RECOVERY_FIELDS['phases.assignRole']` et mettre à jour cette attente. Sans cela, le dossier de récupération ne verse pas le compte d'une saisie de rôle non retenue (la personne l'est toujours).
- Migration de normalisation du JSON des rôles : non faite (Q9, hors mission) ; une ligne existante garde son ordre jusqu'à la prochaine écriture de rôle sur le projet.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
