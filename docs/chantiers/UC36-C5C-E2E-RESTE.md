# UC36-C5C-E2E-RESTE — Code par défaut en équipe (UC-36), tranche C5c : les six e2e dont l'obtention d'un compte n'a pas suivi

- **Branche** : `claude/uc36-c5c-e2e-reste` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-36, UC-42, UC-11
- **État** : lancé le 2026-10-27 par ORCH (vague 46), **en parallèle** de UC36-C5B-RACCORD (`claude/uc36-c5b-raccord`, en cours). Décisions D-52, D-53.
- **Estimation** [H] : 3 à 6 $.

> **État (2026-10-27)** : « e2e à jour du code par défaut en équipe » pour les six fichiers — 9 tests, deux passes complètes vertes. Aide partagée écrite par cette session : `tests/e2e/helpers/compte-equipe.ts` (`git fetch origin claude/uc36-c5b-raccord` : la branche jumelle n'existait pas encore au départ ; ORCH dédoublonnera). Écarts à lire dans « Demandes au coordinateur ».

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
2026-10-27 — Départ : `claude/uc36-c5c-e2e-reste` = `2bf2658` (tête réelle). `git fetch origin claude/uc36-c5b-raccord` : branche absente → aide écrite ici. `npm ci --ignore-scripts`, `node scripts/ensure-electron.mjs`, `node scripts/build.mjs`.
2026-10-27 — Base constatée rouge avant toute modification : 9 échecs dans les six fichiers (journaux de passage).
2026-10-27 — Aide `tests/e2e/helpers/compte-equipe.ts` ; essais adaptés (voir « Demandes au coordinateur » 2 et 3). Essai 1 : `claimAccount` sans inscription → refus (cause 2) ; inscription dans le coffre de l'application → 7 fichiers verts sauf rouvertures en processus (code absent du coffre actif) et `sync-move-leave` ; corrigés comme dit en 3.
2026-10-27 — Preuve : `node scripts/build.mjs`, puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur les six fichiers, deux passes : 9/9 puis 9/9 ; `access-code`, `access`, `team-setup` (inchangés) : 3/3 ; `npm run typecheck` (deux projets) et `npm run lint:boundaries` conformes. Une capture relue (`sync-conflicts-01`).

## Demandes au coordinateur

1. **Cause commune établie** (log + `MembersPage.tsx:303-345`, `access/index.ts:62-73`, `sync/service.ts:1011-1050`) : sous l'exigence de code (`PROJECT_OS_REQUIRE_ACCESS=1`, mode « par équipe »), `access.selectAccount` d'un compte sans code est refusé (`setup-required`) ; les specs ne prenaient pas de compte. Les neuf échecs avaient bien cette cause (le second poste est monté en processus, mode `off`, donc `selectAccount` y passe ; c'est l'application Electron, sous l'exigence, qui refuse).
2. **D-G n'est utilisable dans l'application qu'après inscription du poste dans SON coffre** : `sync.node` est « lu dans le coffre seulement ». Les postes montés en processus par le harnais inscrivent leur nœud dans un coffre en mémoire, illisible pour l'application → `claimAccount` sans invitation est refusé (« indiquez le code d'invitation »), et l'invitation est impossible (aucun compte administrateur sur ce poste pour l'émettre : `assertCanInvite`). Chemin pris par les specs : `ensureTestVault`, `sync.setToken` puis `sync.register` avec le jeton du compte (le poste est inscrit comme l'utilisateur qui ouvre cet espace), puis `access.claimAccount` sans invitation. **Aucun contournement dans le produit.**
3. **Conséquences sur les specs, à valider par ORCH** :
   - `sync-capacites` (essais 2 et 4) et `stu-partage-import` : le poste est désormais inscrit avec coffre dans l'application ; le renvoi au point part **de l'application** (`envoyerDepuisLePoste`, mêmes assertions : 1 ou 2 opérations, `sent`, `refused: 0`, reçues par A), et non plus d'un poste rouvert en processus : le compte pris dans l'application a son code dans le coffre de l'application, le coffre en mémoire du harnais ne peut plus le rechoisir (« code absent du coffre actif »). La relecture des tables se fait toujours en processus, sans rechoisir de compte.
   - `sync-move-leave` : la prémisse « nœud absent du coffre de l'application » (RW-K-1, MC30-K-2 : « non détaché au point ») **n'est plus atteignable sous l'exigence de code** : le poste doit être inscrit pour prendre un compte. La sortie dit maintenant « nœud détaché au point » (branche ajoutée, anciennes branches gardées) ; l'écriture « non envoyée » est faite dans l'application après l'inscription (l'inscription envoyait l'écriture faite en processus) ; le compteur « 1 écrite(s) localement » devient un motif numérique (le journal compte aussi invitations et prise de compte, « secret du poste ») avec contrôle qu'`items.update` y figure une seule fois, locale. **Perte de couverture e2e** : « nœud absent du coffre → non détaché » n'est plus exercé dans ce spec. Décision demandée : couvrir ce cas ailleurs (intégration) ou après C6.
   - Les autres comptes (Lou, Noé) de `sync-move-leave` sont pris à l'écran par invitation émise par Camille (« J’ai une invitation ») ; Camille y revient par l'épreuve du code, comme l'utilisateur.
4. Observation cosmétique (non corrigée, hors périmètre) : sur les captures, le bandeau « Aucun coffre chiffré en service » reste affiché après `ensureTestVault` (état lu avant la création du coffre de test).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.

