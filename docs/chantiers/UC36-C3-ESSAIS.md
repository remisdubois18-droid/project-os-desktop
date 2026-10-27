# UC36-C3-ESSAIS — Code par défaut en équipe (UC-36), tranche C3 : adaptation des essais d'intégration et de qualité

- **Branche** : `claude/uc36-c3-essais` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-36
- **État** : lancé le 2026-10-27 par ORCH (vague 43, après C1). Décisions D-50, D-52.
- **Estimation** [H] : 2 à 4 $.

## Mission

Exécute la tranche **C3** de `docs/conception/CODE_PAR_DEFAUT_EQUIPE_2026-10-27.md` (§3.1 liste des essais qui supposent la sélection libre, §3.3 comptes d'essai, §3.4 coffre et trousseau, §4.2 « C3 »), avec `docs/chantiers/UC36-C1-NOYAU.md` (« Demandes » 3 et 4 : les 22 constructions directes `new BackendApp(` sans `testEnv()` prennent désormais le défaut produit `by-team` ; C1 a ajouté l'option « équipe sans exigence » dans `tests/helpers/backend.ts`). **Ta tranche ne touche aucun code applicatif** : tu adaptes les essais dont l'objet n'est pas le code par défaut pour qu'ils gardent leur sens, et tu prouves que ceux dont l'objet **est** le code par défaut le testent.

À faire :
1. Lance les suites qui touchent aux comptes, à l'équipe et à la synchronisation (`access*`, `sync-*`, `team-setup*`, `workspace*`, `backup*`, `hosting*`, `meetings*`, `connectors*`, `providers*`, `imports*`, `documents*`, `recordings*`, tests de `tests/unit` qui construisent des comptes) et **liste les essais rouges** ; pour chacun, dis s'il suppose la sélection libre d'un compte (alors : option « équipe sans exigence », sans toucher à son objet) ou s'il révèle un **défaut de C1** (alors : « Demandes au coordinateur », sans adapter).
2. `tests/qualite/aides.ts` et les parcours `tests/qualite/*.spec.ts` qui choisissent un compte : `ensureTestVault` + pose du code, ou dérogation tracée, comme C1 le permet ; **n'affaiblis aucune règle de sécurité** et n'ajoute aucune dérogation silencieuse.
3. Rejoue les parcours qualité concernés (`apt-get install -y -qq gnome-keyring libsecret-tools dbus`, `node scripts/build.mjs`, `node scripts/ensure-electron.mjs`, puis `sh tests/qualite/avec-trousseau.sh <fichier>`) : `roles-projet-equipe`, `equipe-deux-instances`, `reinscription-poste`, `coffre-restart`, `sauvegarde-equipe`, `propositions-deux-postes`, `droits-interface`, `droits-propagations`, `droits-balayage` ; dis lesquels passent, lesquels échouent (cause réelle) et lesquels tu as adaptés.

Preuve : sorties réelles citées ; `npm run typecheck` ; lint des frontières ; aucune suppression d'essai. **Hors mission** : `src/**`, e2e `access-code`, `team-setup`, `access` (C2), reverrouillage (C4), invitation (C5), clé (C6).

## Fichiers attribués (seuls modifiables)

- `tests/helpers/*.ts` (uniquement l'option déjà posée par C1 et ses usages), `tests/qualite/aides.ts` et `tests/qualite/*.spec.ts` (uniquement l'obtention d'un compte ; passage accordé le 2026-10-27 par ORCH, P-6)
- les essais d'intégration et unitaires listés au §3.1 de la conception et ceux que ton premier passage montre rouges (uniquement l'option « équipe sans exigence » ; **jamais** leur objet)
- `docs/chantiers/UC36-C3-ESSAIS.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après la conception CONC-UC36 et le retour de C1.
2026-10-27 — Départ vérifié : `claude/uc36-c3-essais` = `claude/scr-integration` = `f81c718aea5815257c5e89898ba160c72dbf7271` (C1 intégré).
2026-10-27 — Premier passage (avant toute modification) : 5 fichiers d'intégration rouges (10 essais, tous « Ce poste exige un code par compte ») ; 5 parcours qualité sur 9 rouges (même cause).
2026-10-27 — Option `codeRequirement: 'off'` ajoutée aux 5 constructions directes rouges + la fixture de qualification Windows ; `choisirCompte` (aides qualité) : coffre utilisable + pose du premier code + choix avec le code, sans dérogation ; 4 spec qualité adaptés.
2026-10-27 — Rejeu : les 5 fichiers d'intégration verts sauf 1 essai déjà rouge à la tête (hors sujet) ; 9 parcours qualité + `point-sur-ce-poste` verts.

## Demandes au coordinateur

1. **Essais rouges déjà à la tête, sans lien avec le code par défaut** (non touchés, aucune adaptation possible dans mes fichiers) : `capture-precablage` « N5 » et `tests/unit/sync-fichiers-objets` (module documents : `uncapturedMethods`/dossier propre au poste déclarés, essai qui attend `undefined`) ; `tests/unit/presets-sans-assistant` (3 essais, `providers.answers` dans les lectures accordées) ; `documents-one` (4) et `formats-pieces` ONE, `formats-matrix` (lecteur OneNote facultatif absent ici). À router vers leurs responsables (documents, assistant, formats).
2. **`tests/e2e/team-setup.spec.ts:440`** (Demande 3 de C1) : hors fichiers attribués, e2e de C2 ; non rejoué ici.
3. **Fixture `tests/fixtures/extensions/windows-qualification/cases.ts`** : option `codeRequirement: 'off'` ajoutée (elle choisit un compte avec un vrai gestionnaire de coffre) ; **non rejouée** (qualification Windows/Electron) : à confirmer par le rejeu de la recette Windows.
4. **Parcours qualité sans coffre** : `droits-interface`, `droits-balayage`, `sauvegarde-equipe` utilisent `launch` (pas de coffre) : ils passent sans changement grâce à la dérogation automatique de C1 (poste sans coffre) ; ils n'exercent donc pas le chemin « code posé ». Laissés tels quels (non rouges).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
