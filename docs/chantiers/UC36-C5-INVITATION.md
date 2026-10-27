# UC36-C5-INVITATION — Code par défaut en équipe (UC-36), tranche C5 : code d'invitation à usage unique

- **Branche** : `claude/uc36-c5-invitation` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-36 (comptes et droits), UC-42 (rejoindre une équipe)
- **État** : lancé le 2026-10-27 par ORCH (vague 44, après C1, C2 et C3). Décisions D-50, **D-52** (O2 « code d'invitation à usage unique »), **D-53** (D-A : l'administrateur ne choisit plus le code d'un autre compte ; D-C : 72 h par défaut, jusqu'à 30 jours ; D-D : 6 caractères minimum à la première pose ; D-G : jeton du point confirmé = preuve suffisante si le titulaire est lisible depuis `access`).
- **Estimation** [H] : 2 à 3 $.

## Mission

Exécute la tranche **C5** de `docs/conception/INVITATION_ET_CLE_RECUPERATION_2026-10-27.md` (§1 état réel, **§2 en entier**, §4.2 contrats, §4.3 « C5 », §5 relecture adversariale, §6), après l'avoir lue **en entier**, ainsi que `docs/conception/CODE_PAR_DEFAUT_EQUIPE_2026-10-27.md` (§2.2, §2.5) et les fiches des tranches fusionnées `UC36-C1-NOYAU.md`, `UC36-C2-ECRANS.md`, `UC36-C3-ESSAIS.md` (journaux et demandes). C6 (clé de récupération) et C4 (reverrouillage) **suivent** : ne les anticipe pas, mais écris les aides (normalisation, empreinte, compteur persistant) pour qu'elles soient réutilisables.

À faire (rouge d'abord, puis vert) :
1. **Émission** (`access.issueInvitation`) : forme (12 signes, alphabet lisible sans `0 O 1 I L`, tirage sans biais), **repère + empreinte salée** en base (clés texte de `access_station_settings`, propres au poste, **jamais la valeur**), durée 72 h par défaut et au plus 30 jours, affichage **une seule fois** à l'administrateur ; **réémission** invalide l'ancienne ; **révocation** (`access.revokeInvitation`).
2. **Prise du compte** (`access.claimAccount`, « toujours permise », appelant sans compte) : un code juste **une fois**, deux appels simultanés → **un seul vainqueur**, invitation expirée refusée, **5 échecs puis caduque** (le compteur est **persistant** : un redémarrage ne le remet pas à zéro), la personne pose alors son code (6 caractères minimum à la première pose, codes existants intacts) ; fin du « premier arrivé » pour un compte sans code ; le jeton du point confirmé suffit à prendre le compte sans invitation **seulement si** le titulaire est lisible depuis `access` (D-G) ; sinon invitation aussi ; coffre absent, verrouillé ou remplacé, poste restauré (⇒ invitation inutilisable) : comportements de la conception §2.6 et §2.7.
3. **D-A** : supprime la réinitialisation « l'administrateur choisit le code d'un autre compte » (la remplacer par retrait du code + invitation) ; adapte les essais et les textes qui l'utilisaient (liste-les) ; le message du **code oublié** de C2 pointe désormais vers « demandez une nouvelle invitation ».
4. **Journal** : émission, réémission, révocation, prise, caducité tracées **sans aucune valeur** (ni invitation, ni code) ; `access.denied` pour les refus.
5. **Écrans** : `MembersPage.tsx` (émettre, voir l'état sans valeur, réémettre, révoquer), écran de choix de compte (`SelectCodeDialog` ou équivalent : « J'ai une invitation »), `team-setup/JoinWizard.tsx` / `JoinFinish.tsx` (reprise de l'invitation à la jonction si la conception le prévoit), textes en français clair ; guide `docs/guide/13-comptes-equipe.md` (une section « Inviter une personne »).
6. Contrats additifs (`src/core/contracts/api/access.ts` : `access.issueInvitation`, `access.revokeInvitation`, `access.claimAccount`, `AccessStatus.invitation` sans valeur) ; `src/core/access/catalog.ts` : `issueInvitation` et `revokeInvitation` **non** « toujours permises » (droit de gérer les comptes ou « toutes les capacités »), `claimAccount` « toujours permise » ; le nom de tout paramètre secret se termine par `…Secret` (verrouillé par l'essai du catalogue) ; méthodes **non captées** (`access/index.ts`) ; **aucune migration de schéma**.
7. Essais (rouges d'abord) : `tests/integration/code-invitation.test.ts` (nouveau ; **ce nom, pas `access-*`**), `tests/unit/access.test.ts` (lignes et plafond du catalogue), `tests/unit-web/code-invitation*.test.ts`, e2e `tests/e2e/code-invitation.spec.ts` (créer un compte → invitation → prendre le compte → travailler ; coffre utilisable en e2e : `ensureTestVault` comme les e2e de C2) ; **aide d'essai partagée** `passerEnEquipe` de C3b si elle est fusionnée à ton départ, sinon la tienne.
8. **Preuve visuelle** : ouvre chaque écran dans l'application assemblée, **lis les captures** et dis ce qui est affiché.

Preuve : essais rouges d'abord ; `npm run typecheck` des deux projets ; lint des frontières ; `access*`, `code-defaut*`, `team-setup*`, `sync-*`, `capture-declarations`, `recovery-fields-inventory`, `unit-web` verts ; e2e `access.spec.ts`, `access-code.spec.ts`, `code-defaut-rattrapage.spec.ts`, `team-setup.spec.ts`, `code-invitation.spec.ts` (deux passes après `node scripts/build.mjs`). Une relecture adversariale de ton diff avant de pousser (contournement de l'invitation, rejeu, course, valeur dans une trace, compte désactivé, poste restauré).

**Hors mission** : clé de récupération (C6), reverrouillage au lancement (C4), `src/core/sync/*`, protocole, toute migration.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/access/service.ts`, `src/backend/modules/access/invitation.ts` (nouveau), `src/backend/modules/access/pin.ts`, `src/backend/modules/access/index.ts` (uniquement l'invitation et la suppression de la réinitialisation à code choisi ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/core/contracts/api/access.ts`, `src/core/access/catalog.ts` (uniquement les trois méthodes, `AccessStatus.invitation` et leurs lignes ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/renderer/features/access/*`, `src/renderer/features/team-setup/*` (uniquement l'invitation et le message du code oublié)
- `tests/integration/code-invitation.test.ts`, `tests/e2e/code-invitation.spec.ts`, `tests/unit-web/code-invitation*.test.ts` (nouveaux), `tests/unit/access.test.ts` (uniquement le catalogue), `tests/integration/access-pin*.test.ts` et les essais qui utilisaient la réinitialisation à code choisi (uniquement ce que D-A change)
- `docs/guide/13-comptes-equipe.md` (uniquement la section « Inviter une personne » et le code oublié)
- `docs/chantiers/UC36-C5-INVITATION.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après la conception CONC-UC36-ADD et D-52, D-53.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
