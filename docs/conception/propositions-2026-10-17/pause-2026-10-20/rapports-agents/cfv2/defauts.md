# cf-CF-V2 — défauts joués (bornes de la tête et de la date)

Arbre `…/scratchpad/wt-cfv2` (branche `cfv2-build`, partie de `7830032e`). Script : `…/scratchpad/cfv2/scripts/defauts_cfv2.py`.
Chaque défaut est écrit dans `src/core/connectors/catalog.ts`, puis `npm run typecheck`, puis Vitest sur
`tests/unit/connectors-verification.test.ts` et `tests/unit/connectors-policy.test.ts` (rapport JSON), puis rétablissement
contrôlé octet pour octet. Deux passes : **avant** = essai de `7830032e` (36 cas + 13 de `connectors-policy` = 49) ; **après** = essai
de cette tranche (45 cas + 13 = 58). Journaux : `defauts-journal-avant.txt`, `defauts-journal-apres.txt` ; rapports bruts :
`defauts-avant/`, `defauts-apres/` (`resultats.jsonl`). Empreintes de `catalog.ts` et de l'essai avant et après les deux passes :
identiques (`sha-avant-defauts.txt`, `sha-apres-defauts.txt`, « sha identiques »). Contrôle de types : 0 pour chaque défaut.

État sain : avant 49 sur 49 ; après 58 sur 58.

| Id | Défaut (dans `catalog.ts`) | Avant (essai de `7830032e`) | Après (cette tranche) : cas rouges | Prévu | Concordance |
|---|---|---|---|---|---|
| G1 | tête `{8,40}` : tête de 7 refusée | **vert** 49/49 | V-2 (b) (« expected false to be true ») | V-2 (b) | exacte |
| G2 | tête `{7,39}` : tête de 40 refusée | **vert** 49/49 | V-2 (c) | V-2 (c) | exacte |
| G2b | tête `{7,41}` : tête de 41 acceptée | rouge : V-3 (m) | V-3 (m) (« expected true to be false ») | V-3 (m), déjà présent | exacte ; la borne 41 était déjà couverte, aucun sous-cas ajouté |
| G3 | tête `{6,40}` : tête de 6 acceptée | **vert** 49/49 | V-3 (y) | V-3 (y) | exacte |
| G4 | date partagée (`calendarDate`) : mois et jour `\d{1,2}` | **vert** 49/49 | V-3 (z), (aa), (ac), (ad) | (z), (aa), (ac), (ad) | exacte |
| G4b | date partagée : jour `\d{1,2}` | **vert** | V-3 (aa), (ad) | (aa), (ad) | exacte |
| G4c | date partagée : mois `\d{1,2}` | **vert** | V-3 (z), (ac) | (z), (ac) | exacte |
| G5 | date partagée : année `\d{4,}` | **vert** | V-3 (ab), (ae) | (ab), (ae) | exacte |
| G4v | date de l'exécution seule (`v.date`) : mois et jour `\d{1,2}` | **vert** | V-3 (z), (aa) | (z), (aa) | exacte |
| G5v | date de l'exécution seule : année `\d{4,}` | **vert** | V-3 (ab) | (ab) | exacte |
| H4 | date de la recette humaine seule (`h.date`) : mois et jour `\d{1,2}` | **vert** | V-3 (ac), (ad) | (ac), (ad) | exacte |
| H4b | date de la recette humaine seule : jour `\d{1,2}` | **vert** | V-3 (ad) | (ad) | exacte |
| H4c | date de la recette humaine seule : mois `\d{1,2}` | **vert** | V-3 (ac) | (ac) | exacte |
| H5 | date de la recette humaine seule : année `\d{4,}` | **vert** | V-3 (ae) | (ae) | exacte |

Bilan : avant, 13 défauts sur 14 verts (G2b seul rouge, par (m)) ; après, **14 rouges sur 14, chacun exactement sur ses cas
prévus**, aucun cas rouge en trop. G1 à G5 sont ceux de la relecture 2 de CF-V (M2), formes identiques ; G2b, G4b, G4c, G4v, G5v,
H4, H4b, H4c, H5 sont ajoutés par cette tranche (variantes par champ et équivalents pour la recette humaine). Les défauts « seule »
introduisent une copie `calendarDateH` à l'expression relâchée et ne l'appellent que pour le champ visé.

Le code est juste : aucun changement de `src/core/connectors/catalog.ts` (`git diff --quiet` sur ce fichier, code 0).
