# Vérification V4 de l'assemblage SCR avec P0-INT (tête a93ef17) — 2026-10-25

Chantier SCR-V4. Assemblage `claude/scr-integration` (a93ef17, qui contient P0-INT : règle « pour modifier il faut voir », historique filtré, PIL-V2). Branche de travail `claude/scr-v4-verification-p0`. Linux x64, `npm ci --ignore-scripts`. Référence : `VERIFICATION_V3_SCR_2026-10-25.md` (7 échecs vitest OneNote, 1 e2e OneNote). La base n'a pas été ré-exécutée. Les sorties brutes sont restées dans le scratchpad de la session, hors dépôt.

## Résultat

- **Vitest : 7 échecs, tous OneNote (les 7 connus). Aucun échec nouveau.**
- **E2E : 170 essais sur les 121 fichiers de `tests/e2e` : 164 passés, 1 échoué, 5 ignorés.** L'échec est `documents-one.spec.ts:18` (OneNote, connu). **Aucun échec nouveau.**
- Aucun échec attribuable à la règle LIRE sur un parcours réel (réunions, saisie rapide, export, enregistrements) : ces parcours passent. `meetings.spec.ts:17` passe.
- `studio.spec.ts:23` (échec nouveau de la V3) passe : corrigé par SCR-F5 (67dd9a2, sélecteur exact).
- Aucun correctif ni demande consignée : rien de nouveau à traiter.

## Commandes et sorties

| Commande | Résultat |
|---|---|
| `npm ci --ignore-scripts` | ok |
| `npm run typecheck` | exit 0 |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes » |
| `node scripts/controle/check-overlaps.mjs --statique` | exit 0, « aucun chevauchement trouvé » |
| `node scripts/build.mjs` | exit 0 (`dist/`, 26 paquets) |
| `npx vitest run` (complet, résumé final lu) | Test Files : 4 échoués, 590 passés, 3 ignorés (597). Tests : **7 échoués**, 6 342 passés, 5 « expected fail », 141 ignorés (6 495). 785 s |
| `node scripts/run-e2e.mjs --reporter=list` (tous les fichiers) | 164 passés, 1 échoué, 5 ignorés (13,0 min, 1 worker) |

Écart avec la V3 : +2 fichiers et +32 tests vitest passés, +1 e2e passé (studio corrigé). Les échecs sont identiques.

## Échecs vitest (7), connus : lecteur OneNote facultatif absent

`tests/integration/documents-one.test.ts` (4), `tests/integration/formats-pieces.test.ts` (faux ONE), `tests/unit/formats-pieces.test.ts` (ONE lecteur asynchrone), `tests/unit/formats-matrix.test.ts` (preuves ONE manquantes).

## Ignorés e2e (5) : composants facultatifs absents ici

`extensions-host.spec.ts:293` (bac à sable réel, utilisateur non root désigné absent), `imports-access.spec.ts:25` (Access), `imports-odb.spec.ts:24` ×2 (ODB, bwrap interne), `vault.spec.ts:89` (trousseau DPAPI, Windows).

## Limites

- Composants facultatifs (OneNote, Access/ODB, bac à sable, DPAPI/Windows) non qualifiés ici.
- La base n'a pas été ré-exécutée ; la comparaison s'appuie sur la V3. La liste des 7 échecs vitest a été comparée par fichier et par titre, pas test par test à la V3 (le rapport V3 les liste par fichier).
- Vitest et e2e lancés l'un après l'autre, 1 worker, sans charge concurrente.
- La couverture de la règle LIRE se limite aux tests existants ; aucun scénario supplémentaire n'a été écrit.
