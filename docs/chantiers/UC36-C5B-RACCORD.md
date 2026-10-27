# UC36-C5B-RACCORD — Code par défaut en équipe (UC-36), tranche C5b : raccord des essais, du Journal et des restes de C5

- **Branche** : `claude/uc36-c5b-raccord` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-36, UC-42, UC-37 (Journal)
- **État** : lancé le 2026-10-27 par ORCH (vague 46, après C5 fusionnée). Décisions D-52, D-53.
- **Estimation** [H] : 2 à 4 $.

## Mission

C5 (invitation, fusionnée) a été écrite **avant** C3b : le refus de `access.setAccountCode` pour un **autre** compte (« invitation exigée ») casse les parcours que C3b avait adaptés par `setAccountCode` puis `selectAccount`. **Constaté par exécution sur la tête** : e2e rouges `access-consequences-reach.spec.ts:201`, `connectors-equipe-bandeau.spec.ts:62`, `copie-partielle.spec.ts:86` ; unit-web rouges `tests/unit-web/assistant-accord.test.ts` (2 essais : T7 a ajouté la case « Administration » ; les attentes datent de T4) ; `tests/integration/audit-identity-vault.test.ts` (2 essais « code exigé=false », rouges depuis C1 : `setStationPolicy { requireCode: false }` sans avertissement acquitté) ; `tests/qualite/aides.ts` (`choisirCompte`, demande 3 de C5, non essayé). Lis `docs/chantiers/UC36-C5-INVITATION.md` (journal, limites, demandes **1 à 8**), `UC36-C3B-E2E.md`, `UC36-C2-ECRANS.md`, `UC36-C3-ESSAIS.md`.

À faire (rouge d'abord quand c'est du code, puis vert) :
1. **E2E et aides** : fais passer les trois e2e et `choisirCompte` par le **vrai chemin** du produit sous l'exigence : invitation émise par un administrateur du poste puis prise du compte (`access.issueInvitation` puis `access.claimAccount { invitationSecret, secret }`), ou, pour un second poste rejoint dont aucun compte n'est choisi, l'inscription du poste avec le jeton confirmé (comme `team-setup.spec.ts`, C5) ; ajoute une aide partagée (par exemple `prendreCompte(page, nom, code)` dans `tests/e2e/app.ts`) et utilise-la. **Aucune règle de sécurité n'est affaiblie, aucune variable d'environnement de contournement n'est ajoutée au produit.** Rejoue chaque fichier deux fois (`node scripts/build.mjs`, `node scripts/run-e2e.mjs <fichiers>`).
2. **Parcours qualité** (`apt-get install -y -qq gnome-keyring libsecret-tools dbus`, `node scripts/ensure-electron.mjs`, `sh tests/qualite/avec-trousseau.sh <fichier>`) : `choisirCompte` adapté ; rejoue `roles-projet-equipe`, `equipe-deux-instances`, `reinscription-poste`, `point-sur-ce-poste`, `sauvegarde-equipe`, `propositions-deux-postes`, `droits-interface`, `droits-propagations`, `droits-balayage` (au moins ceux qui choisissent un second compte) et dis le résultat de chacun.
3. **Essais rouges sans lien avec l'invitation** : `assistant-accord.test.ts` (attentes à jour avec la case « Administration » : lis `AssistantConsentChoices.tsx` ; **ne change pas l'objet** des essais) ; `audit-identity-vault.test.ts` « code exigé=false » (le retrait passe désormais par l'avertissement acquitté : adapte l'appel en suivant `docs/chantiers/UC36-C1-NOYAU.md`, sans supprimer l'essai).
4. **Journal** (demande 4 de C5) : libellés pour le genre `access_invitation` (« Invitation ») et les actions `access.invitation_issued` (« Invitation émise »), `access.invitation_revoked` (« Invitation annulée »), `access.invitation_locked` (« Invitation caduque »), `access.account_claimed` (« Compte pris avec une invitation ») dans `JournalPage.tsx`, `history-text.ts`, `action-labels.ts` ; distingue aussi le **retrait** et la **remise** de l'exigence de code (`access.station_policy_set`, demande 2 de C2) ; plus aucun identifiant brut à l'écran (capture lue).
5. **Client** (demande 5 de C5) : `src/renderer/api/client.ts` apprend le compte courant aussi de `access.claimAccount` ; retire alors la relecture manuelle faite par l'écran.
6. **Choix d'ORCH à appliquer** (D-53, à confirmer par le propriétaire) : `INVITE_ON_CREATE_DEFAULT` **cochée** par défaut (la conception la veut cochée ; adapte les e2e qui créent des comptes par l'écran) ; **« Modifier ou désactiver un compte » suffit à inviter** (demande 7 de C5) : si le moindre changement sûr est dans le service et le catalogue (même schéma que `setStationPolicy` : méthode permise, contrôle de la capacité dans le service), fais-le avec ses essais ; sinon écris pourquoi en « Demandes au coordinateur » ; **le code de son propre compte compte 6 caractères au moins dès la première pose** (D-D, rattrapage et passage en équipe compris) **sans toucher aux codes existants** : si l'écran de C2 dit encore 4, corrige le texte et le contrôle, avec essais.
7. Ne fais **pas** C6 (clé de récupération) ni C4 (reverrouillage) ; ne modifie pas `LIMIT_NOTICE`.

Preuve : sorties réelles citées ; `npm run typecheck` des deux projets ; lint des frontières ; `access*`, `code-*`, `team-setup*`, `unit-web`, `audit-*` ciblés verts ; e2e rejoués deux fois ; captures du Journal et de l'écran des membres **lues**. Une relecture adversariale de ton diff avant de pousser.

## Fichiers attribués (seuls modifiables)

- `tests/e2e/access-consequences-reach.spec.ts`, `tests/e2e/copie-partielle.spec.ts`, `tests/e2e/connectors-equipe-bandeau.spec.ts`, `tests/e2e/access.spec.ts`, `tests/e2e/code-invitation.spec.ts`, `tests/e2e/app.ts` et les e2e qui créent des comptes par l'écran si le choix 6 les casse (uniquement l'obtention d'un compte ; passage accordé le 2026-10-27 par ORCH, P-6), `tests/qualite/aides.ts` et `tests/qualite/*.spec.ts` (uniquement `choisirCompte` et son usage)
- `tests/unit-web/assistant-accord.test.ts`, `tests/integration/audit-identity-vault.test.ts`, `tests/integration/code-invitation.test.ts`, `tests/integration/code-defaut-equipe.test.ts`, `tests/unit/access.test.ts` (uniquement ce que les choix 6 changent), `tests/unit-web/code-*.test.ts`
- `src/renderer/features/history/JournalPage.tsx`, `src/renderer/features/projects/history-text.ts`, `src/core/journal/action-labels.ts` (uniquement les libellés listés), `src/renderer/api/client.ts` (uniquement la liste des méthodes qui changent le compte courant), `src/renderer/features/access/*` (uniquement `INVITE_ON_CREATE_DEFAULT`, le texte et le contrôle des 6 caractères, la relecture manuelle retirée), `src/backend/modules/access/service.ts`, `src/core/access/catalog.ts` (uniquement le choix « gérer les comptes suffit à inviter » et les 6 caractères ; passage accordé le 2026-10-27 par ORCH, P-6)
- `docs/chantiers/UC36-C5B-RACCORD.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après le retour de C5 et les échecs constatés par ORCH sur la tête.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
