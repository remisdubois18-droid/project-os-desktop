# Vérification V6a de l'assemblage SCR (tête 9ba3788) — 2026-10-25

Chantier SCR-V6a. Assemblage `claude/scr-integration` (9ba3788, contenant tout le plan v1). Branche de travail `claude/scr-v6a-verification` (identique à la tête). Linux x64, `npm ci --ignore-scripts`. Référence : `VERIFICATION_V5A_2026-10-25.md`. **Rien n'a été corrigé** (ni code ni essais) ; seul ce fichier est ajouté. Les sorties brutes sont restées dans le scratchpad de la session, hors dépôt. Les e2e n'étaient pas demandés et n'ont pas été lancés.

## Résultat

- **Vitest : 7 échecs = exactement les 7 connus (OneNote). Aucun échec nouveau.** Les 7 échecs « nouveaux » de V5a (corrigés par F7a, F7b, F7d) passent maintenant.
- typecheck, frontières, chevauchements (0 bloquant) : conformes. Guide : 13 lignes d'écart, identiques en nombre à la référence ; aucune ligne nouvelle.

## Commandes et sorties

| Commande | Résultat |
|---|---|
| `npm ci --ignore-scripts` | ok (≈9 s) |
| `npm run typecheck` | exit 0 |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes » |
| `node scripts/controle/check-overlaps.mjs --statique` | exit 0 ; « Bloquants nouveaux (0) », « Bloquants déjà connus (0) », 241 points « à examiner par la revue » ; verdict « aucun chevauchement trouvé » |
| `node docs/guide/verifier-guide.mjs` | exit 1, 13 lignes d'écart (liste ci-dessous) |
| `npx vitest run` (complet, résumé final lu) | Test Files : **4 échoués**, 609 passés, 3 ignorés (616). Tests : **7 échoués**, 6 666 passés, 5 « expected fail », 141 ignorés (6 819). Durée 780 s |

Écart avec la V5a : +3 tests au total, +10 tests passés, échecs 14 → 7.

## Les 13 lignes du guide (recopiées)

1. etats.md : UC-01 « intégré » ≠ STATUS.md « vérifié (Linux) »
2. etats.md : UC-06 « vérifié (Linux) ; formats du lot R6 intégrés (Linux) » ≠ STATUS.md « vérifié (Linux) pour CSV et XLSX ; `.vcf`, `.mpx`, XML de projet, Access `.mdb`/`.accdb` et ODB (Linux Debian 13 seulement) intégrés ; `.mpp` binaire non pris en charge »
3. etats.md : UC-08 « vérifié (Linux), hors droits » ≠ STATUS.md « vérifié (Linux), hors visibilité réglée par vue ou par champ »
4. etats.md : UC-22 « vérifié (Linux) » ≠ STATUS.md « vérifié (Linux) pour clôture, bilan, lecture seule et réouverture ; archivage du projet intégré »
5. etats.md : UC-23 « vérifié (Linux), Word non vérifié » ≠ STATUS.md « vérifié (Linux) pour DOCX, ODT, bibliothèque générique et contenu actif ; autres formats partiels selon `docs/formats/MATRICE.md` ; Word non vérifié »
6. etats.md : UC-28 « vérifié (Linux) » ≠ STATUS.md « vérifié (Linux) pour DOCX ; ODF et classeurs prouvés en intégration seulement ; divergences des présentations non prises en charge »
7. etats.md : UC-30 « vérifié (Linux) sans audio ; enregistrement et capture du micro intégrés (Linux, source audio simulée ; micro réel et Windows non vérifiés) » ≠ STATUS.md « vérifié (Linux) sans audio ; enregistrement et capture du micro intégrés (Linux et Windows hébergé, faux périphérique Chromium ; micro réel non vérifié) »
8. etats.md : UC-31 « intégré (Linux), moteur externe testé sur serveur simulé » ≠ STATUS.md « intégré (Linux) : moteur externe (serveur simulé) et moteur local embarqué (parcours e2e avec travailleur factice ; moteur réel sans essai reproductible) »
9. 09-reunions-enregistrements.md : citation de STATUS.md absente de la ligne UC-30 : « enregistrement et capture du micro intégrés (Linux, source audio simulée ; micro réel et Windows non vérifiés) »
10. 10-import.md : citation de STATUS.md absente de STATUS.md : « formats du lot R6 intégrés (Linux) »
11. 03-methodes-studio.md : commit de référence de STATUS.md absent
12. 15-communications.md : commit de référence de STATUS.md absent
13. référence afef7f9 : commit inconnu de git ou sans docs/STATUS.md

Ce sont les mêmes sujets que la V5a (états UC-01/06/08/22/23/28/30/31, citations UC-30 et R6, commits de référence, `afef7f9`) : aucune ligne nouvelle repérée.

## Échecs connus (7, OneNote), inchangés

- `tests/integration/documents-one.test.ts` (4) : encre réelle ; import/aperçu de deux pages Unicode ; quatre cellules du tableau ; synchronisation d'une copie ONE modifiée.
- `tests/integration/formats-pieces.test.ts` (1) : faux ONE.
- `tests/unit/formats-pieces.test.ts` (1) : ONE par le vrai lecteur asynchrone.
- `tests/unit/formats-matrix.test.ts` (1) : preuves des cases « couvertes » (ONE).

## Échecs NOUVEAUX

Aucun.

## Limites

- Les 13 lignes du guide n'ont pas été comparées une à une à une liste de base du lot précédent (non disponible) ; la comparaison porte sur le nombre (13) et les sujets, cités dans le rapport V5a.
- Pas d'e2e lancés (non demandés) ; composants facultatifs (OneNote, etc.) non qualifiés.
- Vitest lancé seul, après les contrôles rapides, sans autre charge ; une seule exécution (pas de relance, le processus n'est pas mort).
- Cette vérification ne prouve pas l'intégration du produit assemblé par e2e ; elle couvre typecheck, frontières, chevauchements, guide et vitest.
