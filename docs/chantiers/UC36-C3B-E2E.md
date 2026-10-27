# UC36-C3B-E2E — Code par défaut en équipe (UC-36), tranche C3b : e2e qui passent par l'ancien dialogue « Passer en équipe »

- **Branche** : `claude/uc36-c3b-e2e` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-36 (et les UC des parcours concernés : UC-42, UC-09, UC-31…)
- **État** : lancé le 2026-10-27 par ORCH (vague 44, après C2). Décisions D-50, D-52.
- **Estimation** [H] : 1 à 3 $.

## Mission

C2 (fusionnée) a remplacé le dialogue « Passer en équipe » : avec un coffre utilisable il exige « Code de votre compte » + « Confirmer le code » ; **sans coffre (cas Linux des e2e)** le bouton n'existe plus : il faut « Passer sans code, en connaissance de cause… », cocher la case, puis « Passer en équipe sans code » (**dérogation tracée**, O4). Onze e2e passent encore par l'ancien dialogue et sont donc **rouges** (liste : `grep -n "name: 'Passer en équipe'" tests/e2e/*.spec.ts`, hors `access.spec.ts`, `access-code.spec.ts`, `team-setup.spec.ts` déjà adaptés par C2) : `access-consequences`, `access-consequences-reach`, `copie-partielle`, `hosting`, `meetings-invite`, `partage-projet` (2 passages), `recordings-shares`, `stu-bibliotheque`, `sync`. Lis `docs/chantiers/UC36-C2-ECRANS.md` (journal et demandes) et les adaptations de `tests/e2e/access.spec.ts` (code posé) et `tests/e2e/team-setup.spec.ts` (dérogation) comme modèles.

À faire :
1. **Une aide partagée** (par exemple `passerEnEquipe(page, { code?: string })` dans `tests/e2e/app.ts` ou le fichier d'aides existant des e2e) : sans coffre, passe par la dérogation tracée ; avec `code`, pose le code. **Aucune règle de sécurité n'est affaiblie** : l'application n'est pas modifiée, seuls les parcours d'essai choisissent le chemin de dérogation que le produit prévoit pour un poste sans coffre.
2. Adapte les onze e2e pour utiliser l'aide, **sans changer leur objet** ; rejoue chacun **deux fois** après `node scripts/build.mjs` (`node scripts/run-e2e.mjs <fichiers>`) et cite les résultats. Si l'un échoue pour une autre cause, classe-le (stable-rouge avec cause réelle, instable, environnement) et écris-le en « Demandes au coordinateur » sans y toucher davantage.
3. Rejoue aussi `tests/e2e/team-setup.spec.ts` **5 fois** : C2 a relevé un échec unique non reproduit (`toBeVisible`, 40 s) ; dis si tu le reproduis et, si oui, la cause (fichier:ligne) ; sinon, dis combien de passes tu as faites.

Preuve : sorties réelles citées ; `npm run typecheck` ; lint des frontières. **Hors mission** : `src/**` (écrans de C2, noyau de C1), tests d'intégration et unitaires.

## Fichiers attribués (seuls modifiables)

- `tests/e2e/access-consequences.spec.ts`, `tests/e2e/access-consequences-reach.spec.ts`, `tests/e2e/copie-partielle.spec.ts`, `tests/e2e/hosting.spec.ts`, `tests/e2e/meetings-invite.spec.ts`, `tests/e2e/partage-projet.spec.ts`, `tests/e2e/recordings-shares.spec.ts`, `tests/e2e/stu-bibliotheque.spec.ts`, `tests/e2e/sync.spec.ts` (uniquement le passage en équipe ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/e2e/app.ts` ou le fichier d'aides e2e existant (uniquement l'aide ajoutée)
- `docs/chantiers/UC36-C3B-E2E.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après le retour de C2.
2026-10-27 — Départ vérifié : `claude/uc36-c3b-e2e` = `claude/scr-integration` = `f709626ea1a7117eedc7827962da5ed81c00ad17`.
2026-10-27 — Aide `passerEnEquipe(page, { code? })` ajoutée à `tests/e2e/app.ts` (sans `code` : dérogation tracée ; avec `code` : `ensureTestVault` puis code posé). Onze passages des neuf fichiers remplacés ; `expect` ajouté à l'import Playwright existant de `app.ts`.
2026-10-27 — Passe 1 : 11/13 verts ; deux rouges pour une **autre** cause que le dialogue : `access-consequences-reach` (2ᵉ test) et `copie-partielle`, second poste rejoint par `sync.join` puis `access.selectAccount` refusé (« Ce poste exige un code par compte… »). Corrigé dans ces deux fichiers par `access.setAccountCode` puis `selectAccount` avec le code (coffre de test déjà garanti), dans le même esprit que `team-setup.spec.ts`.
2026-10-27 — Rejouées après `node scripts/build.mjs` : deux passes complètes des neuf fichiers, 13/13 chacune. `team-setup.spec.ts` : voir « Résultat team-setup » ci-dessous.

## Résultat team-setup

33 passes au total, 1 échec : la **passe 5** de la première série de 5 (`toBeVisible` en échec, « element(s) not found », ≈ 39 s, même signature que l'échec relevé par C2). Le rapport de cette passe a été écrasé par la passe suivante avant lecture : **ligne et cause non établies**. Ensuite 12 passes puis 15 passes sous charge CPU artificielle (4 boucles) : toutes vertes, sans reproduction. Classement : **instable, rare (≈ 1 sur 33 ici, 1 sur ≈ 10 chez C2), cause inconnue**.

## Demandes au coordinateur

1. **Instabilité de `team-setup.spec.ts`** (hors périmètre de cette tranche, fichier de C2) : reproduite une fois sur 33 passes, cause non établie faute de rapport conservé. À rejouer en boucle avec `--trace on` conservé (ne pas relancer dans le même dossier `test-results`) ; candidat à qualifier par le propriétaire du fichier.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
