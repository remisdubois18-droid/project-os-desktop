# Moment C des relances 1 des chantiers K, L, M, N — 2026-09-28

Relances livrées à 09:32Z (LIV-20260928-0915-K, -L, -M, -N). Têtes examinées : K `b632831`, L `9f2b0c1`, M `98c46ee`,
N `4f8d22e` ; base de coordination `8b98a64`.

## Contrôles et fusion à blanc (coordination)

- `node scripts/controle/check-overlaps.mjs --chantier K|L|M|N` : aucun bloquant nouveau ; seuls les constats déjà
  connus CH-35 (N), CH-36 (M), CH-37 (L), que les relances devaient corriger.
- Fusion à blanc K+L+M+N (arbre temporaire, `c440a80`) **avec le branchement de l'hôte isolé dans `main.ts`** (N-1) :
  **sans conflit** ; `npm run verify` : 966 tests réussis (4 ignorés), 56 e2e réussis, 1 ignoré (parcours non root,
  rejoué ci-dessous) ; code 0.
- Parcours positif de l'hôte isolé rejoué avec l'utilisateur non root `ubuntu` du conteneur (N-3) :
  `tests/e2e/extensions-host.spec.ts` 2 réussis sur la fusion d'essai (sonde durcie positive).

## Revues indépendantes (quatre agents distincts, lecture seule)

Rapports complets, publiés tels quels : `revues/2026-09-28-moment-C-relance1-{K,L,M,N}.md` (essais reproductibles de K
et N à côté).

| Chantier | Verdict | Bloquant | À corriger | Décision de la coordination |
|---|---|---|---|---|
| K | aucun chevauchement trouvé | **R1-K-1** (régression démontrée) : après la règle anti-élévation, le dernier détenteur de « toutes les capacités » peut se retirer ou se désactiver ; plus personne ne peut alors rétablir l'administration ni revenir au mode individuel | R1-K-2 renommage d'un compte et règle `@moi` ; R1-K-3 portée des fichiers ouverts contournable (`..`, majuscules) ; R1-K-4 `documents.inspectFile` ; R1-K-5 refus d'autres projets visibles par `history.list` ; R1-K-6 `portfolio.targets` non filtré | **Non intégré** ; relance 2 (LIV-20260928-1025-K) ; R1-K-2 : option (a) retenue (renommage réservé à « toutes les capacités » quand la règle `@moi` est en jeu), l'option (b) relevant de R-12, ouverte |
| L | aucun chevauchement trouvé ; CH-37 corrigé dans le code | **R1-L-1** (régression démontrée) : les parties Basic telles que LibreOffice les écrit (déclaration de type) deviennent des « parties illisibles » ; un ODT à macros accepté ne peut plus être importé avec retrait des métadonnées, ni versé à la bibliothèque générique | R1-L-2 (adresses externes non vues : `..` dans une adresse interne, objet OLE en ligne, adresses de formulaires et XForms) ; R1-L-3 (partie DOCX en UTF-16 refusée, pseudo-métadonnées « Partie illisible » dans `identifying`) | **Non intégré** ; relance 2 (LIV-20260928-1040-L) ; « contenu actif ODF complet » non reporté avant correction ; attribution de l'aperçu et de l'export « XML de projet » d'un `.mpp` : module Documents (L), import des tâches : import de projets (coordination) |
| M | aucun chevauchement trouvé ; CH-36 corrigé sur branche | aucun | R1-M-1 (démontré, sécurité) : un secret suit un changement d'hôte fait sur un autre poste ; R1-M-2 : authentification WebDAV par jeton affichée « testée » sans test (R-26) | **Non intégré** (correctifs courts avant intégration) ; relance 2 (LIV-20260928-1030-M) |
| N | aucun chevauchement trouvé ; CH-35 corrigé sur branche ; aucun contournement de l'isolation | aucun | R1-N-1 (mode équipe : existence d'objets et texte du contrôle d'accès révélés au code isolé) ; R1-N-2 (accords conservés après désinstallation, repris par un autre paquet non signé) ; R1-N-3 (même version, contenu différent : ancien code en service, historique inexact) | **Non intégré** (correctifs avant intégration) ; relance 2 (LIV-20260928-1035-N) ; R1-N-2 tranché par la coordination au titre de R-29 (décision déléguée) : accords retirés à la désinstallation, reconfirmation pour une mise à jour non signée, accords gardés pour une mise à jour signée par la même clé ; écart N-5 accepté (pas d'espace `mnt` distinct sous Chromium, racine de fichiers contrôlée) |

## Suites

- Chaque chantier pousse sa relance 2 ; la coordination refait alors un moment C ciblé (contrôle, fusion à blanc,
  `npm run verify`, revue indépendante des seuls correctifs) et intègre.
- Missions 2 (moment A, revue indépendante en cours) : envoyées après l'intégration de chaque chantier.
- Travaux de la coordination prêts, intégrés avec K : EC-43 (cible d'accès des identifiants des réunions ; test qui
  échoue sans le correctif) ; EC-45 (déclarations des formats de l'import et du journal ; branchement demandé à L).

## Non vérifié

Windows et macOS ; `safeStorage` réel ; serveurs WebDAV et API de fournisseurs réels ; ouverture réelle des formats ;
évasion par code natif du bac à sable (lot X4) ; deux postes réels sur un même espace.
