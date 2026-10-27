# UC36-C5C-E2E-RESTE — Code par défaut en équipe (UC-36), tranche C5c : les six e2e dont l'obtention d'un compte n'a pas suivi

- **Branche** : `claude/uc36-c5c-e2e-reste` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-36, UC-42, UC-11
- **État** : lancé le 2026-10-27 par ORCH (vague 46), **en parallèle** de UC36-C5B-RACCORD (`claude/uc36-c5b-raccord`, en cours). Décisions D-52, D-53.
- **Estimation** [H] : 3 à 6 $.

## Mission

La vérification V13b2 (puis un rejeu d'ORCH sur la tête avec C5, 3 passes) montre **9 échecs e2e stables** dans six fichiers, tous venus du même changement : en équipe, un compte ne se prend plus sans code (C3) ni sans invitation ou jeton confirmé du point (C5) ; les specs choisissent encore le compte comme avant. Échecs (`tests/e2e/…`, ligne du test) :
- `sync-capacites.spec.ts` : `:34`, `:131`, `:230`, `:328` (bouton « Alpha » ou texte attendu introuvable sur le second poste, après « Utiliser ce compte » sans compte pris) ;
- `sync-conflicts.spec.ts:20`, `sync-dossier-recuperation.spec.ts:24`, `sync-move-leave.spec.ts:38` (région attendue absente : aucun compte choisi sur le poste, alerte « aucun compte n’est choisi sur ce poste pour cet espace d’équipe ») ;
- `stu-partage-import.spec.ts:23` (« Aperçu du pack » introuvable : l'import est refusé faute de compte) ;
- `uc08-copie-regle.spec.ts:74` (`access.selectAccount` → VALIDATION « Ce poste exige un code par compte : « Lou » n'en a pas encore ici… »).

Lis `CLAUDE.md`, `docs/chantiers/UC36-C3B-E2E.md`, `docs/chantiers/UC36-C5-INVITATION.md` et `docs/chantiers/UC36-C5B-RACCORD.md` (ta jumelle : elle fait les **trois autres** e2e rouges de la même cause, le Journal, `client.ts` et la suite qualité ; **tu ne touches à aucun de ses fichiers**), `docs/conception/INVITATION_ET_CLE_RECUPERATION_2026-10-27.md` (D-G : le titulaire du jeton du point confirmé prend son compte **sans** invitation, `access.claimAccount` sans `invitationSecret`), le contrat `src/core/contracts/api/access.ts` (`issueInvitation`, `claimAccount`, `selectAccount`, `setAccountCode`), `src/renderer/features/access/MembersPage.tsx` (`CurrentAccount` : épreuve du code, « J’ai une invitation »), `src/renderer/features/access/Invitation.tsx`, `tests/e2e/app.ts`, `tests/e2e/helpers/`.

À faire :
1. **Pour chacun des six fichiers, établis la cause exacte** (log de l'échec, capture d'écran, fichier:ligne du pas qui n'obtient pas de compte) avant de corriger ; les neuf échecs ne sont qu'une hypothèse commune d'ORCH.
2. **Fais passer chaque spec par le vrai chemin du produit** sous l'exigence de code, **sans l'affaiblir** : premier compte d'un espace d'équipe = celui que crée `access.enableTeam` (son code est posé à la création : vérifie) ; **second poste inscrit avec le jeton du compte** (`sync.join` avec `sync.issueAccountToken`) = `access.claimAccount({ accountId, secret })` sans `invitationSecret` (D-G) ; autre compte du même poste = invitation émise par un administrateur (`access.issueInvitation`) puis `access.claimAccount({ accountId, invitationSecret, secret })`. Quand le spec choisit le compte **à l'écran** (« Choisir mon compte » puis « Utiliser ce compte »), fais-le comme l'utilisateur : épreuve du code (champ de code puis validation) ou invitation (« J’ai une invitation ») ; sinon prends le compte par l'API **avant** d'ouvrir l'écran et fais que l'écran le retrouve. N'ajoute **aucun** contournement dans le produit (pas de variable d'environnement, pas d'option cachée) ; n'enlève pas l'exigence de code dans les essais.
3. **Aide partagée** : avant d'en écrire une, `git fetch origin claude/uc36-c5b-raccord` et regarde si ta jumelle a déjà poussé une aide d'obtention de compte (`tests/e2e/app.ts`, `tests/qualite/aides.ts`) ; si oui, **réutilise-la** (ne la modifie pas) ; sinon écris la tienne dans `tests/e2e/helpers/compte-equipe.ts` (nouveau, à toi) et dis-le en tête de ta fiche : ORCH dédoublonnera à l'intégration.
4. Ces specs ne changent pas d'objet : mêmes assertions, mêmes captures (les captures `shot(...)` restent), mêmes noms de tests.
5. Rejoue chaque spec **deux fois** après `node scripts/build.mjs` (`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichier>` ; préparation d'un conteneur neuf : `npm ci --ignore-scripts`, `apt-get update -qq && apt-get install -y -qq bubblewrap`, `rustup toolchain install 1.90.0 --profile minimal` puis `node scripts/one/build.mjs --cargo … --rustc …`, `NODE_USE_ENV_PROXY=1 npm run prepare:access`, `node scripts/ensure-electron.mjs`). Une capture relue par spec.

Preuve : sorties réelles citées ; `npm run typecheck` des deux projets ; lint des frontières ; les six specs verts en deux passes ; `access-code.spec.ts`, `access.spec.ts` et `team-setup.spec.ts` inchangés (`team-setup` a une instabilité rare connue, session INSTAB-TEAM-SETUP : ne la confonds pas avec ton travail). **Statut visé : « e2e à jour du code par défaut en équipe »**, jamais « vérifié » au-delà de ces six fichiers.

**Hors mission** : tout fichier de ta jumelle ; C6 (clé de récupération) ; C4 (reverrouillage) ; le code du produit (si un défaut du produit apparaît, écris-le en « Demandes au coordinateur » sans le corriger).

## Fichiers attribués (seuls modifiables)

- `tests/e2e/sync-capacites.spec.ts`, `tests/e2e/sync-conflicts.spec.ts`, `tests/e2e/sync-dossier-recuperation.spec.ts`, `tests/e2e/sync-move-leave.spec.ts`, `tests/e2e/stu-partage-import.spec.ts`, `tests/e2e/uc08-copie-regle.spec.ts` (uniquement l'obtention d'un compte ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/e2e/helpers/compte-equipe.ts` (nouveau, seulement si ta jumelle n'a pas poussé d'aide)
- `docs/chantiers/UC36-C5C-E2E-RESTE.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après V13b2 et le rejeu d'ORCH sur la tête `05beb832`.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.

