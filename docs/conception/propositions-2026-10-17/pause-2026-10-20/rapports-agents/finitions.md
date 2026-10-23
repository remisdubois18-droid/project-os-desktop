# CF1a, finitions d'après la relecture adverse 4 (2026-10-23)

Arbre `…/scratchpad/wt-cf1a`, branche locale `cf1a-build`. Un commit ajouté à `b25248e4`, non poussé : « cf-CF1a, finitions :
témoin de seconde synchronisation, R-5 b borné sous charge, comptes rendus ».

Dans la suite, `…/cf1a/` désigne `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/`.

UC couvert : UC-39, tranche CF1a (moteur des sources entrantes réseau, lecture seule, aucune entrée activable). Le statut d'UC-39
ne change pas. Aucun code de production n'est changé.

Statut : [V] = vérifié par exécution ; [P] = déduit ; [O] = ouvert.

## Où les essais ont tourné

- Aucun Vitest lancé dans `wt-cf1a`, dont `node_modules` est un lien vers le dépôt principal.
- Copie `…/cf1a/sonde-fin` : recopie de `wt-cf1a` sans `.git` ; son `node_modules` est un dossier de 295 liens vers
  `/home/user/project-os-desktop/node_modules/*`, **sans `.vite` ni `.vite-temp`** (Vitest y a créé ses propres dossiers, réels).
- `TMPDIR=…/cf1a/tmp`. Les fichiers changés dans `wt-cf1a` ont été recopiés dans la copie avant chaque vérification ; `diff -rq`
  de `docs`, `src` et `tests` vide avant les vérifications finales.
- Le `.patch` `cf1a-defaut-injecte-non-a-appliquer.patch` n'a pas été appliqué.

## M1 : témoin de seconde synchronisation [V]

- `tests/integration/connectors-rest.test.ts`, bloc R-5 : nouveau cas « coupure signalée aussi à une seconde synchronisation
  (relecture 4, M1, témoin T1) ». Synchronisation appliquée sans coupure (« Étiquettes » reliée à la description, `outcome`
  `applied`), puis cellule reliée de 12 000 caractères ; à l'analyse suivante : `first` faux, aucun problème, avertissement exact
  « Source : 1 valeur(s) de plus de 10 000 caractères coupée(s) … ».
- Code sain : vert (145 à 158 ms).
- **Défaut N3** (`if (cutWarning && first) warnings.push(cutWarning);` dans `service.ts`) : `tsc` 0, **rouge**, seul cas rouge
  sur 56 (« expected [] to deeply equal [ Array(1) ] »), puis rétabli (`diff -rq` vide). Sortie :
  `…/cf1a/finitions/defauts/N3-coupure-premiere-seulement.txt`.

## M2 : R-5 b borné sous charge [V]

- Correction vérifiée de la relecture 4 appliquée (`relecture-4/proposition/r5b-arret-premiere-mesure.diff`) : arrêt à la
  première mesure sous le seuil (`if (peak < 20 * MIB) break;`), titre et commentaire du cas à jour. Même assertion.
- Code sain : une seule lecture. Seul : 1 729 ms, pic 7,95 Mio (`finitions/rest-sain.txt`). Dans les trois passages des 43 fichiers :
  2 214, 1 609 et 1 775 ms (pics 7,95 ; 4,98 ; 5,25 Mio). Sous 12 boucles `node -e 'for(;;){}'` sur 4 cœurs : 11 227 ms, pic
  6,45 Mio, vert (`finitions/r5b-sature-node12.txt` ; la relecture 4 voyait ce cas dépasser 20 s sous la même charge). Boucles
  arrêtées ensuite (aucune restante).
- Défauts du pic, mesurés trois fois chacun, **tous deux rouges** (`tsc` 0, rétablis) :
  - « corps gardés » : 40,03 / 40,10 / 40,08 Mio, « expected 41977830 to be less than 20971520 », 5 065 ms ;
  - « octets gardés » : 40,03 / 39,11 / 40,09 Mio, « expected 41008769 to be less than 20971520 », 5 517 ms.
  Sorties : `finitions/defauts/R5b-*.txt`, `finitions/defauts/resultats.jsonl`.

## M3 : comptes rendus et fiche [V, lecture]

- `…/cf1a/reprise-3.md` écrit (reconstitué d'après `git show ec0ea5d3`, `defauts-reprise-3/`, `stabilite-reprise-3/`, les sorties
  `reprise-3-*.txt` et la relecture 4 ; l'agent de la reprise 3 avait été interrompu).
- `…/cf1a/defauts-injectes.md` : sections « Relecture 4 » (19 défauts, 17 rouges, N3 et N4 verts, témoins T1 à T3) et
  « Finitions » (N3, « corps gardés », « octets gardés », tous rouges) ajoutées.
- Fiche `docs/conception/propositions-2026-10-17/connecteurs-familles.md` :
  - §2.3, « Bornes mémoire » : coupure essayée à une seconde synchronisation (M1, N3 rouge), la limite « essayé qu'à une première
    synchronisation » retirée ; pic de R-5 b : arrêt à la première mesure, durées mesurées, limite [O] remplacée par une limite [P]
    (une saturation plus forte peut encore atteindre le délai) ;
  - §3.2, lignes R-5 b et R-5 c du tableau des essais.
- Recopiés dans `docs/conception/propositions-2026-10-17/pause-2026-10-20/rapports-agents/` : `defauts-injectes.md` (mis à jour),
  `reprise-3.md`, `relecture-4.md` et ce compte rendu (`finitions.md`), nouveaux sauf le premier.

## Vérifications exécutées [V]

Dans `…/cf1a/sonde-fin`, sur le contenu de ce commit.

| Commande | Résultat | Sortie |
|---|---|---|
| `npm run typecheck` | code 0 | `…/cf1a/finitions/typecheck.txt` |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. », code 0 | `…/cf1a/finitions/boundaries.txt` |
| `npm run lint:overlaps` | « aucun chevauchement trouvé », code 0 (rejoué après la recopie des comptes rendus) | `…/cf1a/finitions/overlaps.txt` |
| 43 fichiers Vitest `tests/**/connectors*.test.ts` et `tests/**/acces-fuites*.test.ts`, `--maxWorkers=3`, trois passages | **3 fois 43 fichiers sur 43, 589 essais sur 589** (588 de la relecture 4, plus le cas M1), code 0 | `…/cf1a/finitions/passages-journal.txt`, `passage-{1,2,3}.txt`, `fichiers.txt` |
| `connectors-rest.test.ts` seul | 56 sur 56 | `…/cf1a/finitions/rest-sain.txt` |
| Défauts N3, « corps gardés », « octets gardés » | 3 rouges, `tsc` 0, rétablis | `…/cf1a/finitions/defauts/` |

Scripts (hors dépôt) : `…/cf1a/finitions-scripts/sonder-fin.py` (copie de `relecture-4/scripts/sonder4.py`, chemins de la copie,
rétablissement contrôlé par `diff -rq`) et `…/cf1a/finitions-scripts/passages.sh`.

## Fichiers modifiés

- `tests/integration/connectors-rest.test.ts` ;
- `docs/conception/propositions-2026-10-17/connecteurs-familles.md` (§2.3 et lignes R-5 b, R-5 c du §3.2) ;
- `docs/conception/propositions-2026-10-17/pause-2026-10-20/rapports-agents/` : `defauts-injectes.md` (modifié), `reprise-3.md`,
  `relecture-4.md`, `finitions.md` (nouveaux).

Intacts : `src/` entier (dont `src/core/contracts` et `src/core/access/catalog.ts`), migrations, `docs/CONTRACTS.md`,
`docs/STATUS.md`, `docs/DECISIONS.md`, `docs/chantiers/**`, `package.json`. `/home/user/project-os-desktop` : `git status` vide,
297 entrées dans `node_modules`, dates de `node_modules/.vite-temp` (2026-10-23 14:52:42, vide) et de
`node_modules/.vite/vitest/…/results.json` (2026-10-20 16:29:13) inchangées.

## Limites et points ouverts

- **Texte de la fiche hors du périmètre assigné, encore à l'état d'avant les finitions [O]** : le paragraphe « Bilan des défauts
  joués » et « Stabilité » sous le tableau du §3.2 (N3 « vert … à corriger par la session », R-5 b « dépasse le délai d'essai
  (M2) »), l'entrée « Livraisons à intégrer » (« À faire par la session avant la poussée : M1 … M2 … ») et le récapitulatif de la
  relecture 4 (« M1 … non corrigé », « M2 … non corrigé »). À mettre à jour par le responsable de la fiche ou de la livraison.
- Non exécuté ici : e2e (`connectors-sources`, `connectors`, `connectors-webdav`, `providers`), suite Vitest complète,
  `npm run verify`. Je n'annonce pas « terminé » : le critère reste `npm run verify` vert sur le produit assemblé.
- R-5 b : sous une saturation plus forte que 12 boucles sur 4 cœurs, le délai de 20 s peut encore être atteint [P].
- REV-DR-11 côté connecteurs (relecture 4, §6) : précondition de CF1b, inchangé [O].
- Rien n'a été poussé. Aucune décision du propriétaire n'est requise.
