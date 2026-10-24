# REP-20261024-INTEGRATION-SOIR — Intégration de sept livraisons (CF, UC08, SD, AP, SEC, STU, PIL)

- **Auteur** : coordination (`session_01DicSTsgHcvBZyier39WbgU`, branche `claude/cool-curie-c6snmd`)
- **Date** : 2026-10-24 (point de 22:12Z)
- **Nature** : intégration de tranches livrées (moment C). Aucune décision du propriétaire n'est prise ici.
- **Remplace** : aucune
- **Registre** : section « Intégrations du 2026-10-24 au soir (O-20) » ; lignes `UC39.libelle-verifie`, `UC15.mon-travail-me-concerne`,
  `UC04.methodes-pretes` ; files de `catalog.ts` et `recovery-fields.ts`.

Repères : **[V]** vérifié par commande ; **[C]** choix de la coordination (réversible) ; **[O]** point ouvert.

## 1. Tranches intégrées [V]

Base `34932a51`. Une fusion `--no-ff` par branche, sans conflit, dans cet ordre (REGEN avant SD : table d'ordre de passage sur
`documents/service.ts`) :

| Tranche | Branche, commit livré | Intégration | Exclu |
|---|---|---|---|
| `cf-CF1a`, `cf-CF-V` | `claude/chantier-cf-connecteurs`, `57566341` | `89194cf6` | notes de pause |
| `uc08-REGEN` (+ fiche v19, à relire) | `claude/chantier-uc08-visibilite`, `0568e518` | `c0e0344e` | notes de pause |
| `sd-T1c` (+ fiche v18.4, chiffrage v18.3) | `claude/chantier-sd-documents`, `28b1e3d6` | `bf4ba3da` | notes de pause |
| `ap-T0p` | `claude/chantier-ap-assistants`, `42794e68` | `a094b3f7` | notes de pause |
| `SEC-2a`, `2c`, `2d`, `2e`, `2f`, `2g` | `claude/chantier-sec-fuites-modules`, `eaadadfe` | `536fd49c` | sondes de la pause |
| `stu-T3a` | `claude/chantier-stu-studio-methodes`, `f219f7db` | `e1edf134` | `stu-T3b` (en cours, non livré) |
| `pil-PIL-M` | `claude/chantier-pil-pilotage-cr`, `52b019f2` | `1bd09f37` | rien |

Les commits marqués « PAUSE (non livré) » sont dans l'historique de quatre branches : leur code a été repris et relu par les
tranches livrées ensuite ; leurs notes (`pause-2026-10-20/`) sont retirées de l'assemblage à la fusion
(`git diff --name-only 34932a51..HEAD | grep -ic pause` : 0). Le correctif « défaut injecté, à ne pas appliquer » de CF n'est
pas entré.

`SAV-2` n'est pas intégrée : « construction, avant relecture » sur sa branche.

## 2. Points relus par la coordination

- **Dérogation `declareQualificationHost`** (engagement de REP-20261024-INTEGRATION-STU-SAV-PIL §2, D-SEC-9) [V] : posée seulement
  par l'hôte de recette dans son propre processus (ensemble faible du module, hors de l'objet hôte) ; ni un paquet, ni un appel, ni
  `status()` ne peuvent la poser ; l'essai NJ4 construit le paquet du processus principal avec les options de `scripts/build.mjs` et
  vérifie qu'aucune déclaration n'y figure. **Acceptée.**
- **SEC-2a avant D-SEC-11** : intégrée tout de suite par décision du propriétaire (SEC-8, « Intégrer tout de suite »), lenteur
  écrite comme limite dans `docs/STATUS.md` (UC-21). D-SEC-11 reste à UC08.

## 3. Vérifications sur l'assemblage [V]

Exécutées le 2026-10-24 sur l'arbre des sept fusions (`1bd09f37`) :

- `npm run -s typecheck` : code 0 ; `lint:boundaries` : conformes ; `lint:overlaps` : « aucun chevauchement trouvé ».
- Suite complète `TMPDIR=/dev/shm/x npx vitest run --maxWorkers=3` : **6 036 passés**, 4 échecs dans 3 fichiers, tous
  d'environnement connus : `extensions-x3`, `extensions-x3-securite` (relancés avec le TMPDIR par défaut : 30/30 passés),
  `formats-matrix` (preuve ODB absente du conteneur).
- e2e `connectors-sources`, `pil-mon-travail`, `sec2c-journal`, `stu-bibliotheque`, `sync-dossier-recuperation`,
  `extensions-applied`, `extensions-code` : **9/9 passés**.
