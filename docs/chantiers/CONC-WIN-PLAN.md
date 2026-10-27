# CONC-WIN-PLAN — Conception : plan de préparation Windows 11

- **Branche** : `claude/conc-win-plan` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-01 (installation), UC-23 et UC-25 (OneNote), UC-38 (extensions à code), UC-06 (ODB), UC-36 et UC-42 (comptes, deux postes)
- **État** : lancé le 2026-10-27 par ORCH (vague 42). Décision **D-50** : Windows « après la chaîne assistants Projet » ; le jalon J1 est atteint (`AP-T5-PANNEAU`).
- **Nature** : conception seule, **aucun code, aucun workflow lancé**. **Estimation** [H] : 1 à 2 $.

## Mission

La cible du produit est Windows 11 ; tout a été prouvé sous Linux. Établis **à partir des documents et du code réels** un plan de préparation Windows 11, chiffré et ordonné, que le propriétaire pourra approuver par lots. Lis `docs/VERIFICATION_WINDOWS.md`, `docs/VERIFICATION_WINDOWS_CHECKLIST.md`, `docs/VERIFICATION_DEUX_PC.md`, `docs/RECETTE_WINDOWS_AGENT.md`, `docs/RECETTE_WINDOWS_OUTILS.md`, `docs/RECETTE_WINDOWS_REPRISE.md`, `docs/chantiers/CORR-WIN-X4.md`, `docs/chantiers/CORR-WIN-RETRAITS.md`, `docs/STATUS.md` (limites Windows), `docs/revue/PASSE_COMPLETE_2026-10-27.md` §1 B, `docs/formats/COMPOSANTS_FACULTATIFS.md`, `docs/DEVELOPMENT.md`, les workflows `.github/workflows/*windows*`, `scripts/windows/**`, `scripts/one/build.mjs`, `scripts/prepare-access.mjs` et la configuration de l'installateur. Sépare **[lu]**, **[déduit]**, **[proposé]**, **[ouvert]**. Document `docs/conception/PLAN_WINDOWS_2026-10-27.md` :
1. **État réel par sujet** : installateur de la version 0.9.0 (jamais produit ? derniers produits 0.7.0 et 0.8.0), signature (aucune, décision 7A), exécution hébergée `windows-2022` (ce qu'elle couvre), OneNote sous Windows (lecteur Linux seulement : que faudrait-il pour un lecteur Windows ? Bubblewrap n'existe pas sous Windows : alternative de confinement, licences), extensions à code sous Windows (X4 : 10 cas natifs non testés, activation fermée), ODB réel, Access sous Windows, coffre DPAPI sur un vrai compte standard, audio et micro, deux postes réels (UC-42).
2. **Ce qui peut être fait en session Cloud sans Windows réel, ce qui exige GitHub Actions Windows (facturable : accord du propriétaire, R-53), ce qui exige une machine virtuelle Windows 11 et un humain** (la recette humaine : le propriétaire exécute et juge, aucune donnée réelle).
3. **Lots ordonnés** (6 au plus) avec fichiers, preuve exigée, coût [H] en dollars de session **et** en minutes d'exécution hébergée, dépendances, risques ; ce qui ne doit **pas** être activé prématurément (extensions à code : `PLATFORM_ACTIVATION.win32.active=false`).
4. **Décisions du propriétaire** nécessaires (liste courte, avec recommandation) : exécutions facturables, périmètre (OneNote Windows ? extensions ?), poste de recette.
5. **Relecture adversariale** de ton plan (promesses non prouvables, coûts sous-estimés, dépendances oubliées).

**Hors mission** : tout code, tout workflow lancé, toute dépense.

## Fichiers attribués (seuls modifiables)

- `docs/conception/PLAN_WINDOWS_2026-10-27.md` (nouveau)
- `docs/chantiers/CONC-WIN-PLAN.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après D-50 et le jalon J1.
2026-10-27 — Lecture des sources (base `dd53e9db`), rédaction de `docs/conception/PLAN_WINDOWS_2026-10-27.md` (6 lots W0 à W5, 9 décisions, relecture adversariale). Aucun code, aucun workflow lancé, aucune dépense. Poussé sur `claude/conc-win-plan`.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
