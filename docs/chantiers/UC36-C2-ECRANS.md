# UC36-C2-ECRANS — Code par défaut en équipe (UC-36), tranche C2 : écrans et rattrapage

- **Branche** : `claude/uc36-c2-ecrans` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-36 (comptes et droits), UC-42 (rejoindre une équipe)
- **État** : lancé le 2026-10-27 par ORCH (vague 43, après C1). Décisions D-50, D-52, D-53.
- **Estimation** [H] : 2 à 3 $.

## Mission

Exécute la tranche **C2** de `docs/conception/CODE_PAR_DEFAUT_EQUIPE_2026-10-27.md` (§2.2 moment de la demande, §2.3 rattrapage, §2.4 retrait « en connaissance de cause » **texte d'avertissement exact**, §2.5 code oublié, §3.2, §3.6 accessibilité, §4.2 « C2 »), après l'avoir lue **en entier**, et `docs/chantiers/UC36-C1-NOYAU.md` (journal et demandes). C1 (fusionnée) a livré le noyau : `AccessStatus.codeRequirement`, `needsOwnCode`, `access.setStationPolicy` avec `acknowledged`, `reason`, `secret`. **L'écran lit encore `requireCode` brut** : c'est à toi de le brancher.

À faire (rouge d'abord, puis vert) :
1. **Passage en équipe** (`EnableTeamDialog`) : un seul écran, deux champs « Code de votre compte » et confirmation, atomiques avec le passage ; si le code ne peut pas être posé (coffre absent ou verrouillé), le passage n'est **pas** fait en silence sans code : l'écran explique et propose de déverrouiller ou créer le coffre, ou la **dérogation tracée** (O4, D-52) avec l'avertissement.
2. **Dialogue de retrait de l'exigence** (§2.4) avec le **texte exact** de la conception (titre « Retirer l’exigence de code sur ce poste ? », corps, case obligatoire « Je comprends que n’importe quel utilisateur de ce poste pourra agir sous le nom d’un compte sans code. », champ « Raison du retrait », champ « Votre code » si l'administrateur en a un, boutons « Garder l’exigence » par défaut et « Retirer l’exigence »), focus initial sur « Garder l’exigence », bandeau durable « Sans code sur ce poste — retiré par X le … » tant que la dérogation existe, remise de l'exigence.
3. **Rattrapage d'un poste déjà en équipe sans code** (§2.3) : au lancement, le compte déjà choisi continue de travailler ; **bandeau persistant et invite modale** « Un code est désormais demandé en équipe sur ce poste. Définissez le vôtre. » avec « Définir mon code » et « Plus tard » (valable la session seulement) ; jamais de blocage de l'administration.
4. **Rejoindre une équipe** (`team-setup/JoinWizard.tsx`) : étape finale « Choisir mon compte et définir mon code » au lieu du renvoi à Membres. Textes du **code oublié** (§2.5) : « Code oublié ? Demandez à un administrateur de l'espace de le réinitialiser (Membres et rôles, onglet Comptes, « Code… »). Vous en définirez un nouveau. ».
5. e2e (application assemblée) : `tests/e2e/access-code.spec.ts` réécrit (code exigé d'office après le passage en équipe), `tests/e2e/team-setup.spec.ts` (**ligne ≈ 440** : sur la seconde instance sans coffre en e2e Linux, Bob ne peut plus être choisi : adapte par `ensureTestVault` + pose du code ou par la dérogation, et dis lequel), `tests/e2e/access.spec.ts`, et un e2e nouveau `tests/e2e/code-defaut-rattrapage.spec.ts` (poste existant sans code → bandeau et invite ; retrait avec avertissement tracé au Journal ; remise) ; essais web `tests/unit-web/code-defaut*.test.ts` (**sans importer `src/backend`**). **Preuve visuelle** : ouvre chaque écran dans l'application assemblée, **lis les captures** et dis ce qui est affiché.

Preuve : essais rouges d'abord ; `npm run typecheck` des deux projets ; lint des frontières ; `access*`, `team-setup*` et `unit-web` verts ; e2e rejoués deux fois après `node scripts/build.mjs` ; accessibilité clavier (étiquettes, rôles de dialogue, focus). Une relecture adversariale de ton diff avant de pousser.

**Hors mission** : reverrouillage au lancement (C4), code d'invitation (C5), clé de récupération (C6), adaptation des essais d'intégration et de qualité (C3), noyau (C1 : si tu y trouves un défaut, écris-le en « Demandes au coordinateur »).

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/access/*` (uniquement le dialogue de retrait, le bandeau, l'invite de rattrapage, le passage en équipe et les textes du code oublié), `src/renderer/features/team-setup/*`, `src/renderer/shell/WorkspaceLayout.tsx` (uniquement le bandeau ; passage accordé le 2026-10-27 par ORCH, P-6) et les feuilles de style de ces écrans
- `tests/e2e/access-code.spec.ts`, `tests/e2e/team-setup.spec.ts`, `tests/e2e/access.spec.ts` (uniquement ce que le code par défaut change), `tests/e2e/code-defaut-rattrapage.spec.ts` (nouveau), `tests/unit-web/code-defaut*.test.ts` (nouveaux)
- `docs/chantiers/UC36-C2-ECRANS.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après la conception CONC-UC36 et le retour de C1.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
