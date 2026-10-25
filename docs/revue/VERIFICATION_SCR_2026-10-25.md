# Vérification de l'assemblage séance + compte rendu — 2026-10-25

Chantier SCR-V. UC : UC-10, UC-30, UC-31, UC-32. Assemblage : `claude/scr-integration` (343c3a17). Base : `origin/claude/orchestration-base` (0b996446). Linux x64, Node 22.22.0, `npm ci --ignore-scripts`. Sorties résumées depuis des exécutions réelles ; la base a été exécutée dans un worktree séparé.

## Résultat

**Deux régressions nouvelles** (essais d'accès, tous deux côté test, voir plus bas) ; sept échecs connus d'environnement (lecteur OneNote absent), identiques sur la base. Typecheck et frontières : conformes. `lint:overlaps` : 7 bloquants nouveaux dans le registre. E2E réunions : 13/13 passés.

## Commandes et résultats

| Commande | Assemblage | Base |
|---|---|---|
| `npm run typecheck` | exit 0 | non lancé |
| `npm run lint:boundaries` | conformes | non lancé |
| `npm run lint:overlaps` | **exit 1** : 7 bloquants nouveaux | 0 bloquant, « aucun chevauchement » |
| `npx vitest run` | 584 fichiers : 576 passés, 5 échoués, 3 ignorés ; 6423 essais : **6268 passés, 9 échoués**, 141 ignorés, 5 « expected fail » (851 s) | 571 fichiers : 564 passés, 4 échoués, 3 ignorés ; 6379 essais : **6226 passés, 7 échoués**, 141 ignorés, 5 « expected fail » (809 s) |
| `node scripts/build.mjs` | exit 0 | non lancé |
| `node scripts/run-e2e.mjs tests/e2e/meetings.spec.ts tests/e2e/meetings-invite.spec.ts tests/e2e/providers-meeting-source.spec.ts` | 6/6 passés | non lancé |
| `node scripts/run-e2e.mjs` sur `recordings`, `recordings-shares`, `phases`, `stu-jalons`, `pil-boutons-droits` | 7/7 passés | non lancé |

Écart 44 essais (6423 − 6379) = essais ajoutés par SCR-A1 à A5.

## Échecs connus (aussi sur la base, 7)

Cause commune : « Le lecteur OneNote facultatif est absent » (composant non préparé dans cet environnement).
- `tests/integration/documents-one.test.ts` : 4 essais.
- `tests/integration/formats-pieces.test.ts` : « faux ONE : import refusé… ».
- `tests/unit/formats-pieces.test.ts` : « ONE passe par le vrai lecteur asynchrone ».
- `tests/unit/formats-matrix.test.ts` : « chaque case couverte est prouvée » (preuves ONE manquantes).

## Échecs nouveaux (2), absents de la base

Les deux sont dans `tests/integration/acces-canaux-reunion.test.ts`. Cause : le comportement voulu des chantiers a changé, le test n'a pas suivi.

1. **G1** (ligne 970) : `meetings.exportMinutes` (ajouté par SCR-A5, `src/core/access/catalog.ts:271`) n'est pas classé dans `CHANNELS` du test (liste fermée volontaire). Correctif : classer la méthode (même classe que lecture du compte rendu publié, droit `meetings` / `item('meetingId')`) dans le test.
2. **C8** (ligne 802, `items.transition … to: 'tenue'`) : refus « La présence de ces 3 participants n'est pas qualifiée : Bea, Cara, Gil » (`src/core/meetings/closure.ts:17`, SCR-A2). Le contrôle de clôture exige maintenant une présence qualifiée avant `tenue`. Correctif : dans le test, qualifier la présence des participants (`meetings.updateParticipant`) avant la transition.

Non corrigés : le fichier de test n'est pas parmi ceux modifiés par SCR-A1 à A5 (`git diff --name-only origin/claude/orchestration-base...HEAD`), donc hors périmètre de SCR-V. Demande consignée dans la fiche.

## `lint:overlaps` : 7 bloquants `RESPONSABLE_CLOS`

Lignes 200-207 du registre (`UC10.condition-objets-lies`, `UC32.section-par-type`, `UC32.empreinte-source`, `UC30.cloture-controles`, `UC32.export-fichier`, `UC30.brouillon-a-la-cloture`, `UC10.validation-condition-liee`) : chantier clos mais fonction toujours « livré sur branche ». Ce n'est pas du code ; le registre doit passer ces lignes à « intégré » (fichier hors périmètre SCR-V). Le contrôle statique affiche en outre « Assemblage : non déterminé » ; 253 points « à examiner par la revue » (attributions doubles préexistantes) ne sont pas bloquants.

## Limites

- La fiche se contredit : sa mission demande la suite complète, ses « Règles de travail » l'interdisent. J'ai suivi la mission et la consigne de lancement (suite complète sur les deux branches), au prix d'environ 28 min de test.
- Seuls 8 des 18 fichiers e2e mentionnant réunion / compte rendu / clôture ont tourné ; les 10 autres (connecteurs, documents, extensions, imports, providers, sec2b, team-setup, ux-gains-rapides, pil-voir-tout, recordings-micro) ne sont pas exécutés. L'e2e n'a pas été lancé sur la base.
- Typecheck et frontières non lancés sur la base.
- `npm ci --ignore-scripts` : aucun script d'installation joué ; le binaire Electron présent a suffi pour l'e2e.
- Les composants facultatifs (OneNote, micro réel, LibreOffice, Windows) ne sont pas qualifiés ici.
