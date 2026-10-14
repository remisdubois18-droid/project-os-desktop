> Revue en lecture seule du 2026-10-14, état **avant** correctifs (base `132e18f3`). Suites données : `2026-10-14-reprise-suites.md`.

# Plan de reprise — synthèse des 4 relectures indépendantes (14 oct. 2026)

Base : `codex/qualification-one-windows` (132e18f3), branche locale `claude/cool-curie-c6snmd` (non poussée).
Statut des preuves : relectures = lecture de code, aucun test exécuté par les relecteurs. [D] démontré par lecture, [S] soupçonné.
Rapports détaillés : `2026-10-14-reprise-zone-1-securite.md`, `…-zone-2-synchro-r48.md`, `…-zone-3-mc90.md`, `…-zone-4-formats-paquet-windows.md`.

## Verdict global
Aucun bloquant relevé. 14 majeurs, tous corrigeables sans refonte. Les six chantiers G/K/L/M/N/U (MC90) sont levables ; K sous réserves.
Le défaut bloquant MC88-M-1 est **fermé** (connectors.0004, empreinte figée vérifiée).

## Lot 1 — à corriger avant tout installateur (ordre de priorité)
| ID | Sujet | Réf. |
|---|---|---|
| P1 | `expectedAccountId` dans le contrat d'appel du pont (bridge.ts / main.ts) + garde `account_changed` ; MC88-U-9 à décider et essayer | K, zone 3 |
| P2 | Rotation des jetons : grâce 30 s, réponse perdue → jeton neuf perdu ; 2e rotation sans révoquer le 1er (mono-poste non tenu) ; écriture au coffre après révocation (échec = accès perdu) ; jetons sans échéance valables indéfiniment | zone 1 M-2/M-4, zone 2 M2 |
| P3 | Remise des copies (réunion, lien, partielles) notée « servie » sans accusé du poste ; retrait perdu = copie qui reste après retrait du droit | zone 2 M1 |
| P4 | Contrôle de schéma D-2 contournable : `NOT LIKE 'sqlite_%'` (le `_` est un joker) ; le test réutilise le même filtre | zone 1 M-1 |
| P5 | Réalignement : colonnes communes seulement, pertes silencieuses avec un point à schéma plus ancien (soupçonné) ; test de décalage de schéma à écrire | zone 2 M3 |
| P6 | `build/sheetjs` non préparé par une commande de paquet et absence tolérée par check-package → installateur sans SheetJS ni avis Apache-2.0 | zone 4 #1 |
| P7 | Version > 0.8.0 + garde avant installateur (#149) | zone 4 #2 |
| P8 | ACL : SID Entra ID (`S-1-12-1-*`) non gérés, échec seulement en `console.warn` | zone 1 M-3 |
| P9 | Délais : 5 cas de `sync-conflicts` (dont MC10-K-4) font un réalignement complet sous 20 s ; recette Windows rouge 3 nuits ; contrôle de non-perte trop faible | zone 2 M4 |

## Lot 2 — sécurité et exploitation
- Worker XLSB sans confinement OS (fuse `RunAsNode` non durci) — zone 4 #3.
- `nuit.ps1` / `installer-nuit.ps1` : exécutent la pointe d'une branche chaque nuit ; `-RevisionAttendue` facultatif ; `-PublierRapport` pousse avec les identifiants Git de l'utilisateur — zone 4 #4. **À durcir ou désactiver avant reprise des nuits.**
- Compte jetable laissé si suppression du profil échoue — zone 4 #5.
- « Qualification composée » (4 289 tests / 138 parcours) issue de 3 commits antérieurs à HEAD : à refaire sur HEAD — zone 4 #6.
- Frein du coffre contournable par la casse du chemin ; KDF synchrone ~7 s sur en-tête hostile ; FIFO bloquant ; pas de fsync ; pas de `.catch` sur `whenReady` ; scrypt N=2^15 ; fusibles Electron non durcis.

## Lot 3 — qualité et documentation
STATUS.md périmé ; M-5, U-8 partiels ; licence SheetJS hors `npm run licenses` ; 20/115 cases « couvertes » reposent sur un convertisseur simulé ; tests réels ONE/XLSB/ODB en `skipIf`.

## Lot 4 — Windows (inchangé, dépend du propriétaire)
Issues #4 à #8 : dix essais natifs, 27 parcours, installateur réel, micro matériel. Extensions Windows restent désactivées.

## Méthode proposée
1. Verify réel de HEAD : vitest complet (composants ONE/Access préparés), e2e Electron sous Xvfb.
2. Corriger par lots P1→P9, chaque correctif avec test rouge puis vert, branche isolée, relecture indépendante par lot (moment C), verify avant intégration.
3. Pousser seulement après verify vert. Commits en français, une tranche = UC couverts, fichiers, commande exécutée, résultat, limites.
