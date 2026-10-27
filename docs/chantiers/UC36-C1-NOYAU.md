# UC36-C1-NOYAU — Code par défaut en équipe (UC-36), tranche C1 : noyau de la règle

- **Branche** : `claude/uc36-c1-noyau` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-36 (comptes et droits)
- **État** : lancé le 2026-10-27 par ORCH (vague 42). Décisions D-50 et **D-52** (O1 reverrouillage, O2 code d'invitation, O4 dérogation, O5 clé de récupération : **tranches C4, C5, C6, hors de celle-ci** ; O3, O6, O7 : choix d'ORCH ci-dessous).
- **Estimation** [H] : 2 à 3 $.

## Mission

Exécute la tranche **C1** de `docs/conception/CODE_PAR_DEFAUT_EQUIPE_2026-10-27.md` (§1 état réel, §2.1 déclencheur, §2.3 points 1 et 4, §2.4 retrait, §2.6 chemins internes, §3.1 à 3.3 effets, §4.1 contrats, §4.2 « C1 », §5 relecture adversariale), après l'avoir lue **en entier**. Lis aussi la fiche `docs/chantiers/CONC-UC36-CODE-DEFAUT.md` et `docs/DECISIONS.md` D-50 et D-52.

Périmètre de cette tranche (**noyau seulement**, pas d'écran) :
1. **Exigence dérivée** `codeRequired(espace)` = `team == 1` **et** pas de dérogation sur ce poste **et** pas dans le chemin interne du point (le serveur du point appelle `access.selectAccount` sans code, `authority.ts` vers la ligne 2507 : ce chemin **ne doit pas casser** ; option de construction pour le harnais de test). **O3** : `team = 1` est le seul déclencheur ; en usage individuel (`team = 0`) rien ne change. La règle est **calculée**, pas écrite (aucune migration de schéma, aucune ligne ajoutée) ; les codes déjà posés restent exigés quoi qu'il arrive.
2. **Dérogation** par la clé `code_waiver` de `access_station_settings` (propre au poste, jamais répliquée, jamais un secret : compte, date, raison). **O7** : une ancienne ligne `require_code = '0'` est lue comme **absente** (l'exigence s'applique) ; `'1'` est conservée. **O6** : le retrait est réservé à un compte qui détient « Modifier ou désactiver un compte » **et** prouve son identité par **son propre code** (re-saisie), sauf poste sans aucun code défini (même avertissement) ; l'activation reste libre pour tout compte. **O4** : un poste sans coffre peut passer en équipe sans code, **tracé comme dérogation** (Journal : qui, quand, raison ; aucun secret).
3. **Contrats** (additifs) : `AccessStatus.codeRequirement` (champs : `effective`, `source` parmi `team-default`, `station`, `waived`, et facultatifs `waivedBy`, `waivedAt`, `reason`) et `needsOwnCode` ; `access.setStationPolicy` accepte `acknowledged`, `reason`, `secret` de preuve (l'ancien appel `requireCode` seul reste valide pour activer) ; `access.setStationPolicy` sort de la catégorie « toujours permise » **pour le sens « retrait »** (autre ligne du catalogue, même méthode) ; l'essai du catalogue le verrouille.
4. **Journal** : action `access.station_policy_set` conservée, avec un changement `codeRequirement` (avant « exigé », après « retiré ») et `data.summary` = « Exigence de code retirée sur ce poste par « X » : « raison » » ; la remise de l'exigence trace l'inverse ; refus (mauvais code, capacité absente) tracés `access.denied` ; **jamais le code**.
5. Essais **écrits d'abord et constatés rouges** : nouveau défaut en équipe, dérogation (avertissement acquitté, raison obligatoire, preuve du code), ancien `'0'` lu comme absent, poste sans coffre, code oublié (réinitialisation par un second administrateur déjà en place : conservée), tous administrateurs sans code (jamais enfermer dehors : §5.2), chemin interne du point, usage individuel inchangé, journal sans secret. Fichiers de test : `tests/integration/code-defaut-equipe.test.ts` (nouveau ; **ce nom, pas `access-*`**), adaptation de `tests/integration/access-pin*.test.ts` et `tests/unit/access.test.ts` (ligne du catalogue), `tests/helpers/backend.ts` (option « équipe sans exigence » pour les constructions directes qui supposent la sélection libre : liste du §3.1).
6. **Hors mission** : écrans (C2), adaptation des e2e et essais de qualité (C3), reverrouillage au lancement (C4, O1), code d'invitation (C5, O2), clé de récupération (C6, O5), migration de schéma, `src/core/sync/*`, protocole.

Preuve : essais rouges d'abord ; `npm run typecheck` des deux projets ; lint des frontières ; `access*`, `sync-*`, `team-setup*`, `capture-declarations`, `recovery-fields-inventory`, `workspace*` ciblés verts ; e2e `access.spec.ts`, `access-code.spec.ts`, `team-setup.spec.ts` rejoués (le défaut change la sélection de compte : **dis lesquels cassent et lesquels tu adaptes**, deux passes après `node scripts/build.mjs`). Une relecture adversariale de ton diff avant de pousser (contournements, verrouillage de tous les administrateurs, compte désactivé, double écran de code).

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/access/service.ts`, `src/backend/app/backend-app.ts` (uniquement l'exigence dérivée, la dérogation, la preuve de code et l'option de construction ; passage accordé le 2026-10-27 par ORCH, P-6), `src/backend/sync-server/authority.ts` (uniquement le paramètre interne du chemin du point, si nécessaire)
- `src/core/contracts/api/access.ts` (uniquement `AccessStatus.codeRequirement`, `needsOwnCode` et les paramètres de `setStationPolicy`), `src/core/access/catalog.ts` (uniquement la ligne du retrait ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/integration/code-defaut-equipe.test.ts` (nouveau), `tests/integration/access-pin*.test.ts`, `tests/unit/access.test.ts` (uniquement la ligne du catalogue), `tests/helpers/backend.ts` (uniquement l'option), et les essais qui supposent la sélection libre listés au §3.1 (uniquement l'option ajoutée)
- `docs/chantiers/UC36-C1-NOYAU.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après la conception CONC-UC36 et les réponses D-52.
2026-10-27 — Départ vérifié : `claude/uc36-c1-noyau` = `claude/scr-integration` = `dd53e9dbb72b4ae386e6bbed89555d85bda980e6`.
2026-10-27 — Essais `tests/integration/code-defaut-equipe.test.ts` (17) écrits d'abord : 16 rouges, 1 vert (usage individuel).
2026-10-27 — Noyau construit (exigence dérivée, `code_waiver`, preuve du code, option `codeRequirement`, chemin interne du point, dérogation automatique sans coffre) : 17/17 verts ; `access-pin` et `tests/unit/access.test.ts` adaptés.
2026-10-27 — Typecheck des deux projets et frontières verts ; e2e `access` et `access-code` verts (deux passes), `team-setup` rouge (attendu, voir « Demandes »).

## Demandes au coordinateur

1. **`src/backend/modules/access/index.ts` modifié hors liste** (3 lignes, pas d'autre moyen) : le gestionnaire `access.setStationPolicy` ne transmettait que `requireCode` (les nouveaux paramètres `acknowledged`, `reason`, `secret` n'atteignaient pas le service) et le mode `codeRequirement` de l'application doit être donné au service. À ratifier ou à reprendre par le responsable du fichier.
2. **Catalogue** : le catalogue est une table par méthode, il ne peut pas porter deux lignes pour `access.setStationPolicy`. `access.setStationPolicy` **reste « toujours permise »** (activer = libre, O6) ; le sens « retrait » est contrôlé par le service (capacité « Modifier ou désactiver un compte » + preuve du code propre), verrouillé par l'essai du catalogue sur le motif. Une vraie ligne distincte demanderait un second nom de méthode (contrat) : décision du coordinateur.
3. **e2e à adapter en C3** (hors fichiers attribués) : `tests/e2e/team-setup.spec.ts:440` — sur la seconde instance (espace rejoint, sans coffre en e2e Linux), Bob ne peut plus être choisi : « Ce poste exige un code par compte, mais il ne peut pas en conserver… ». À adapter par `ensureTestVault` + pose du code, ou par la dérogation. `access.spec.ts` et `access-code.spec.ts` passent sans changement (premier poste sans coffre : dérogation automatique ; l'écran lit encore `requireCode` brut : C2).
4. **Constructions directes** (22 fichiers `new BackendApp(` sans `testEnv()`, §3.1) : non instruites ici (C3) ; elles prennent le défaut produit `by-team`.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
