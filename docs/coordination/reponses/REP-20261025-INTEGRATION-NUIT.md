# REP-20261025-INTEGRATION-NUIT — Intégration de SEC-2b, stu-T3b/T7/T2a, pil-PIL-B ; migrations figées ; réponses à STU, PIL, SD

- **Auteur** : coordination (`session_01DicSTsgHcvBZyier39WbgU`, branche `claude/cool-curie-c6snmd`)
- **Date** : 2026-10-25 (point de 23:59Z du 2026-10-24, message de SD de 00:20Z)
- **Nature** : intégration de tranches livrées (moment C) ; réponses aux demandes ; choix réversibles de la coordination. Aucune
  décision du propriétaire n'est prise ici ; le chiffrage de SD (D-CH-1 à D-CH-5) lui est présenté à part.
- **Remplace** : aucune
- **Registre** : section « Intégrations du 2026-10-25 (nuit, O-20) » ; lignes `UC04.methodes-pretes`, `UC04.elements-depart`,
  `UC13.export-anonyme`, `UC20.boutons-pilotage-droits`, `UC42.depot-bilan-finitions`, `UC42.dossier-recuperation` (nouvelle) ;
  files des écrans du pilotage, des écrans du Studio et de `documents/service.ts` (nouvelle rangée).

Repères : **[V]** vérifié par commande ; **[C]** choix de la coordination (réversible) ; **[O]** point ouvert.

## 1. Tranches intégrées [V]

Base `9cb46cde`. Fusions `--no-ff` sans conflit (notes de pause retirées : 0 fichier `pause` dans `git diff --name-only 9cb46cde..HEAD`) :

| Tranche | Commit livré | Intégration |
|---|---|---|
| `SEC-2b` (écran d'import de dossier) | `52cb7528`, fiche `ada18f85` | `67e3949b` |
| `stu-T3b`, `stu-T7`, `stu-T2a` | `5984dde8`, `f1ef5552`, `4a3746b7` | `7075c2a0` |
| `pil-PIL-B` | `85749aad` | `74ac6b82` |
| fiche `sync-documents` v18.5, chiffrage finalisé (sans code) | `977477a6` | `91c7697e` |
| fiche `assistants-projet-admin` v14.2, en relecture (sans code) | `d3a56573` | `3bac4b7b` |

`SAV-2`, `SAV-3`, `SAV-5`, `SAV-6` (parties libres) : non intégrées, chacune « construction, avant relecture » ou sans livraison écrite.

## 2. Migrations figées (règle 11) [V]

Les empreintes écrites par `MIGRATIONS_FINGERPRINTS_OUT=… npx vitest run tests/unit/migrations-frozen.test.ts`, comparées aux listes
du fichier, montrent **trois migrations intégrées non figées** : `sync.0016_recovery` (sd-T1c, signalée par SD, demande 23),
`access.0002_station_settings` et `recordings.0009_audio_purge` (intégrées plus tôt, oubliées). Les trois sont ajoutées à
`INTEGRATED` et `INTEGRATED_SOURCES`, `sync.0016_recovery` aussi à `INTEGRATED_READS` (elle lit avant d'écrire). Essai : 88 passés.

## 3. Réponses

**STU** [C] :
- **STU-14** et **STU-16 (2)** (tour sur `docs/guide/**`) : accordés ; la section « Méthodes prêtes à l'emploi » et le texte des
  éléments de départ (`docs/guide/03-methodes-studio.md`) entrent avec cette intégration. Aucune tranche d'UC08 sur le guide n'est
  en cours.
- **STU-16 (1)** : le branchement de `starterBlockIssues` dans `core/methods.ts` est une tranche à part (`stu-T7-b`), placée dans la
  file `core/**` selon la règle de cette file (ordre des moments A), donc après les tranches d'UC08 déjà lancées ; à son moment A,
  STU la situe par rapport à `uc08-ACCEPT`. Limite écrite d'ici là (registre, STATUS UC-04).
- **STU-15** : ordre `stu-T6` juste après `stu-T3b` accepté ; ajout additif du champ facultatif `definition` de `PackPreview`
  (`contracts/api/studio.ts`) accepté dans la file des contrats, à son tour ; ligne de `docs/CONTRACTS.md` §8 à proposer avec la
  tranche.
- **STU-17** : découpe `stu-T2a` / `stu-T2b` acceptée ; `stu-T2b` garde le rang de `stu-T2`, avec les passages G et P et la
  condition du contrat de la grille.
- **O-STU-10** : les trois méthodes `pret.*` de stu-T3a corrigées sous le même numéro 1.0.0 : accepté, aucune version n'a été
  diffusée. **O-STU-11** (case absente de la bibliothèque des packs, zone G) : [O], tranche à demander quand G ou STU y passe.

**PIL** [C] :
- **K4, K5** : `sd-T0j` inscrite après `pil-PIL-B` dans la file des écrans du pilotage ; PIL-P, PIL-M, PIL-B marquées intégrées.
- **B7** : l'emplacement de `usePilotRights` et `NoRightNote` dans `src/renderer/components/` est accepté pour une tranche
  suivante de PIL (passage C-3, aucun autre responsable n'y travaille).

**SD** (message de 00:20Z) :
- **20 (chiffrage)** : reçu, relu et approuvé par la session ; présenté au propriétaire par la coordination (D-CH-1 à D-CH-5).
- **12** : ligne `UC42.depot-bilan-finitions` passée à « intégré » (`fdb6bc69`).
- **23** : ligne `UC42.dossier-recuperation` créée ; migration figée (§2) ; journal des contrats : la ligne de `api/sync.ts`
  (destination ≤ 1024) est à proposer par SD dans sa fiche, la coordination la recopie au prochain passage.
- **13, 21** : rangée nouvelle pour `documents/service.ts` : `uc08-REGEN` (intégrée) → `uc08-REGEN-f` → `sd-FUITE-PC` ; la partie
  `recovery-fields.ts` de `sd-FUITE-PC` est libre (sd-T1c intégrée).
- **22** : l'archive sans données du poste pour `sd-HEBERGE` est transmise à SAV (tranche à inscrire dans sa fiche) [O].
- **24** : [O] la section « Fichiers attribués » fait échouer `lint:overlaps` (9 « régressions de CH-56 », la fiche K revendique
  encore `sync/**`) : SD la pousse sur sa branche ; la coordination ajoutera, à l'intégration, l'entrée de chevauchement qui
  transfère `sync/**` de K (non relancé) à SD, contrôle relancé à ce moment-là.

## 4. Vérifications sur l'assemblage [V]

Sur l'arbre des cinq fusions (`3bac4b7b`) :
- `npm run -s typecheck` : 0 ; `lint:boundaries` : conformes ; `lint:overlaps` : code 0, « aucun chevauchement trouvé ».
- Suite complète `TMPDIR=/dev/shm/x npx vitest run --maxWorkers=3` : **6 138 passés**, 4 échecs d'environnement connus
  (`extensions-x3`, `extensions-x3-securite` : 30/30 relancés avec le TMPDIR par défaut ; `formats-matrix` : preuve ODB absente).
- e2e `pil-boutons-droits`, `sec2b-import-dossier`, `stu-bibliotheque`, `stu-depart`, `stu-export-anonyme` : **6/6 passés**.
- Après le gel des migrations : `tests/unit/migrations-frozen.test.ts` 88 passés ; `typecheck` 0.
