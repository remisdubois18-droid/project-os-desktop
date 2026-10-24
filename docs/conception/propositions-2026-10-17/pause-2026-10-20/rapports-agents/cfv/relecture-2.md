Verdict : approuvée

# Relecture 2 (hostile : code et essais) des finitions 1 de cf-CF-V, partie code, 2026-10-24

**Objet.** Arbre `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/wt-cfv`, branche locale
`cfv-build`, `git diff 30fa9812..HEAD` (tête `1ca4185f`), soit deux commits :
- `766d0e6b` « cf-CF-V : finitions 1 — sous-cas V-3 (q) à (x), V-6 catalogue servi, null refusé (relecture 1, M1, I1, I2) » :
  `src/core/connectors/catalog.ts` (2 lignes changées) et `tests/unit/connectors-verification.test.ts` (+35 / −3) ;
- `1ca4185f` « cf-CF-V : fiche — finitions 1 (…) » : `docs/conception/propositions-2026-10-17/connecteurs-familles.md` (+81 / −16).

Lus aussi : `…/cfv/relecture-1.md`, `…/cfv/reprise-1.md`, `…/cfv/construction.md`, `…/cfv/defauts-injectes.md` (section
« Finitions 1 »), le script `…/cfv/scripts/defauts_cfv_r1.py` et les sorties `…/cfv/reprise-1/` (tableau, e2e, essais voisins,
construction). Dans la suite, `…/` désigne `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/`.
Mes sorties sont sous `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cfv/relecture-2/`.

**Méthode.** Je n'ai modifié ni `wt-cfv` ni le dépôt principal. Copie de sonde `…/cfv/sonde-f1` faite par `git archive HEAD`
(`1ca4185f`), `node_modules` en dossier réel de liens vers chaque entrée de `/home/user/project-os-desktop/node_modules` (paquets,
dossiers de portée, `.bin`, `.package-lock.json`), sans `.vite` ni `.vite-temp` ; les caches de Vite et Vitest se sont créés dans la
copie. `TMPDIR=…/cfv/tmp` pour toutes les commandes. Défauts joués par mon script `…/cfv/relecture-2/scripts/defauts_r2.py`, écrit
pour cette relecture (formes des défauts récrites, non copiées) : pour chacun, écriture, `npm run typecheck`, Vitest en rapport JSON,
relevé des cas rouges, rétablissement contrôlé octet pour octet ; à la fin, `src/` et `tests/` de la copie comparés à `git archive
HEAD` (`diff -r` : identiques). La copie et mon dépôt nu de la P-8 sont retirés.

**Marques.** [V] : vérifié par exécution ou par lecture du texte cité. [P] : déduit ou proposé. [O] : ouvert.

## Le verdict en bref

- **Rien de bloquant ni de majeur ; aucun essai incapable d'échouer** [V]. Chacun des neuf cas ajoutés devient rouge avec son défaut
  nommé, rejoué par moi : (q) N1, (r) N2, (s) N3, (t) N4, (u) F1, (v) N5, (w) F2, (x) F3, V-6 N11. Chacune des quatre assertions de
  V-6 a un défaut qui la rend rouge.
- **M1, M2, I1, I2 et I5 de la relecture 1 sont traités** [V] (§1). Seule la table d'ordre de passage du registre garde ses numéros
  de ligne périmés : elle est sous `docs/chantiers/**`, interdit, et renvoyée à la coordination, ce qui est juste.
- **V-6 ne crée pas de fragilité inacceptable** [V, §3] : 1,3 s, aucune défaillance silencieuse (toutes ses pannes possibles sont
  rouges), stable sur cinq répétitions et deux ordres mélangés. Mais le couplage qu'il crée avec `service.ts` n'est pas écrit dans la
  fiche (M1 ci-dessous).
- **Fiche** [V, §4] : le bloc CF-V du §3.3 et l'entrée `cf-CF-V` de « Livraisons à intégrer » sont exacts. La base « tests du dépôt »
  est marquée lecture [P] de D-CF-1, à confirmer [O], aux endroits demandés.
- **Fichiers** [V, §5] : seuls `catalog.ts`, l'essai et la fiche changent. Aucun fichier interdit n'est touché.
- **Régressions : aucune** [V, §6] : `typecheck` 0 ; `lint:boundaries` 0 ; `lint:overlaps` 0, sortie identique à celle de la reprise ;
  50 fichiers `connectors*` et `providers*` : 654 sur 654.
- **Deux mineurs** : **M1** (traçabilité) : le couplage de V-6 avec `service.ts` est absent de la fiche ; **M2** (essai partiel) :
  les bornes écrites « 7 à 40 » de la tête et les quantificateurs de « AAAA-MM-JJ » n'ont pas de cas (5 défauts verts, G1 à G5).
- **Informations** : I1 à I5 (§7).

## 1. Suite donnée à la relecture 1 [V]

| Point | Attendu | Fait | Constat |
|---|---|---|---|
| **M1** (5 propriétés écrites sans cas ; phrase [V] fausse, l. 4091 à `30fa9812`) | voie (a) : 5 sous-cas et défauts N1 à N5 rejoués, ou voie (b) : phrase ramenée | voie (a), plus F1 (ancre de début de la date, que la relecture 1 signalait sans la jouer) : V-3 (q) à (v), l. 76-81 de l'essai ; phrase corrigée, l. 4125-4127 de la fiche | **traité** : les six sous-cas sont ceux que la relecture 1 proposait, mot pour mot ; chacun rouge avec son défaut (§2) ; la phrase dit maintenant ce qui était inexact et ce qui le couvre |
| **M2** (base « tests du dépôt » présentée comme D-CF-1) | aucun changement de code ; [P] dans `construction.md` et dans « Livraisons à intégrer » (lignes STATUS et journal) ; point [O] avant la première exécution qualifiante d'un fichier local | fiche §3.3 point 1 (l. 3966-3970 : « **lecture [P] de D-CF-1** … **à confirmer [O]** ») ; §2.23 (l. 3059) ; ligne du journal (l. 5099) et ligne STATUS (l. 5105) : « lecture proposée de D-CF-1, à confirmer » ; « Limites » (l. 5141-5143) ; `construction.md` l. 36, 45, 50 | **traité**. Les deux lignes à recopier disent « lecture proposée » plutôt que « [P] » : c'est le bon choix pour un texte destiné à `STATUS.md` et au journal, où les marques de la fiche n'ont pas cours. Aucune autre mention de la fiche n'attribue la base à D-CF-1 (`grep « tests du dépôt »` : 12 lignes, relues) |
| **I1** (chemin servi sans garde, N11) | [P] un cas qui injecte l'attribut et lit `connectorCatalog()` | V-6 (l. 200-219 de l'essai) | **traité** ; N11 rouge sous trois formes (§2) ; limite : le gestionnaire `connectors.catalog` lui-même n'est pas couvert (I1 ci-dessous) |
| **I2** (`null` lève `TypeError`) | [P] tests `== null` et un sous-cas | `v == null` (l. 100) ; `h !== null &&` dans la condition de la recette (l. 109) ; V-3 (w) et (x) | **traité** ; le code refuse `null` sans exception, pour l'attribut comme pour la recette, Office ou non ; F2, F3 et ma variante F3b rouges |
| **I5** (restes de texte) | « Fichiers attribués » ; listes « chaque cas a au moins un défaut » ; « Terminé » | « Fichiers attribués » l. 4441 (« construite le 2026-10-24, relue, à intégrer ») ; paragraphe « Construction et finitions 1 » l. 4096-4099 ; « Terminé » l. 4147 cite D1 à D23, E1 à E5, E7, N1 à N12, F1 à F3 | **traité**, sauf la table d'ordre de passage du registre (interdit, laissée à la coordination, c'est dit) |
| I3, I4, I6 | aucune correction exigée | inscrits [P] dans « Limites » (l. 5143-5146) | conforme |

**Le code corrigé est juste** [V, lecture et sonde]. `verificationComplete` (l. 97-112) : `v == null` refuse `undefined` et `null`
avant toute lecture de champ ; la recette `null` rend `!(false)`, donc `false` ; la règle des fichiers Office (l. 110) ne voit plus
jamais `null`, déjà refusé. Le contrôle de types accepte les deux comparaisons à `null` (code 0). `connectorStatusLabel` n'a pas changé.

## 2. Défauts joués (sonde `…/cfv/sonde-f1`, script `…/cfv/relecture-2/scripts/defauts_r2.py`)

État sain avant les défauts : 49 sur 49 (`sain.txt` : 36 cas de l'essai, 13 de `connectors-policy`). Pour les défauts du service et du
module, j'ai ajouté cinq fichiers voisins qui lisent le catalogue servi (`connectors-contract`, `connectors-webdav`, `connectors-caldav`,
`connectors-mail`, `connectors-source-form`) : 150 cas. Journal : `…/cfv/relecture-2/defauts-journal.txt` (fin : « rétabli : fichiers
de la sonde recopiés et contrôlés octet pour octet », code 0) et `defauts-journal-d7.txt` ; rapports bruts : `…/relecture-2/defauts/`.
Contrôle de types à 0 pour tous les défauts.

**Rejoués (défauts nommés des cas ajoutés)** :

| Id | Défaut (forme écrite par moi) | Cas rouges constatés (message) | Prévu par la fiche | Concordance |
|---|---|---|---|---|
| N1 | e2e sans `$` | V-3 (q) (« expected true to be false ») | V-3 (q) | exacte |
| N2 | e2e sans `^` | V-3 (r) | V-3 (r) | exacte |
| N3 | nom d'e2e qui admet `\/` | V-3 (s) | V-3 (s) | exacte |
| N4 | date sans `$` | V-3 (t) | V-3 (t) | exacte |
| F1 | date sans `^` | V-3 (u) | V-3 (u) | exacte |
| N5 | `\|\| d.id === ''` retiré | V-3 (v) | V-3 (v) | exacte |
| F2 | `v === undefined` | V-3 (w), V-5 (c) (« TypeError: Cannot read properties of null (reading 'date') ») | V-3 (w), V-5 (c) | exacte |
| F3 | `h !== null &&` retiré | V-3 (x), V-5 (c) (même `TypeError`) | V-3 (x), V-5 (c) | exacte |
| F3b (variante, à moi) | `h != null && !(…)` : recette `null` prise pour absente | V-3 (x) (« expected true to be false ») | — | (x) voit aussi cette forme, par assertion et non par exception |
| N11a | `service.ts:177` calcule le libellé sur `{ status, transport }` | V-6 (« expected 'testé sur serveur simulé' to be 'vérifié (serveur simulé, …' ») | V-6 | exacte |
| N11b (variante) | service : attribut retiré de l'entrée avant le libellé | V-6 (« expected undefined to deeply equal { date: '2026-11-02', …(5) } ») | — | rouge |
| N11c (variante) | service : libellé juste, attribut non transmis | V-6 (même message) | — | rouge : le témoin `toEqual` voit l'attribut perdu même quand le libellé est bon |
| G10 (à moi) | service : `activatable` faux quand l'attribut est posé | V-6 (« expected false to be true ») | — | la troisième assertion de V-6 peut échouer |
| D7 (rejoué) | attribut posé sur `catalog/webdav.ts` | V-1, V-6 (« expected [ 'webdav', 'caldav' ] to deeply equal [ 'caldav' ] ») | V-1, V-6 | exacte ; la quatrième assertion de V-6 peut échouer |

Aucun des cinq fichiers voisins ne voit N11a, N11b, N11c ni G10 (149 verts sur 150) : V-6 est bien la seule garde de ce chemin.

**Inventés par cette relecture, verts** (code sain en §2 bis) :

| Id | Défaut | Résultat |
|---|---|---|
| G1 | tête `{8,40}` : l'empreinte courte de 7 caractères, forme par défaut de `git rev-parse --short`, est refusée | **vert**, 49 sur 49 |
| G2 | tête `{7,39}` : l'empreinte complète de 40 caractères est refusée | **vert** |
| G3 | tête `{6,40}` : 6 caractères acceptés | **vert** |
| G4 | date `(\d{1,2})` pour le mois et le jour : `2026-1-02` accepté, puis affiché « recette Windows du 2026-1-02 » | **vert** |
| G5 | année `(\d{4,})` : `20260-11-02` accepté | **vert** |
| G6 | `typeof v.run !== 'string'` retiré : `run` numérique accepté | **vert** |
| G7 | `Array.isArray(v.e2e)` retiré : un e2e donné en chaîne lève `TypeError` (`every`), donc ferait échouer tout le catalogue servi | **vert** |
| G8 | `typeof e === 'string'` retiré : un e2e imbriqué (`[['tests/e2e/x.spec.ts']]`) accepté | **vert** |
| G9 | `typeof h.by === 'string'` retiré : un auteur numérique lève `TypeError` (`trim`) | **vert** |
| G13 | nom d'e2e vide (`*` au lieu de `+`) : `tests/e2e/.spec.ts` accepté | **vert** |
| G11 | module : `connectors.catalog` (`index.ts:59`) retire l'attribut et rabat le libellé | **vert**, 150 sur 150 |

G1 à G5 fondent M2 ; G6 à G9 et G13, l'information I2 ; G11, l'information I1.

### 2 bis. Sonde du code sain (fichier d'essai temporaire, dans la copie seulement, retiré) [V, `…/relecture-2/sonde-releve.txt`]

Tête de 7 et tête de 40 : acceptées, libellé qualifié exact. Refusés, sans exception, avec le libellé d'aujourd'hui : tête de 6,
`2026-1-02`, `2026-11-2`, `20260-11-02`, `run` numérique, e2e en chaîne, e2e imbriqué, nom d'e2e vide, auteur numérique. **Le code est
juste sur toutes les valeurs des défauts G** ; ce qui manque, ce sont des cas.

## 3. V-6 et sa dépendance à `src/backend/modules/connectors/service.ts` [V sauf mention]

**Ce que V-6 prouve.** Les quatre assertions ont chacune un défaut rouge (§2) : attribut transmis (N11b, N11c), libellé qualifié exact
(N11a, et D3, D6, N10 d'après la reprise), `activatable` vrai (G10), seule `caldav` porte l'attribut (D7). Le témoin `toEqual` montre
que la simulation de `catalog/caldav` prend effet : V-6 ne peut pas passer « à vide ».

**Robustesse mesurée.**
- Durée : 1,36 s (import de tout le graphe du service après `vi.resetModules()`), pour un délai de 20 s (`DELAIS.test`, majoré sous
  Windows) (`sain.txt`).
- Cinq répétitions : 36 sur 36 chaque fois ; deux ordres mélangés (`--sequence.shuffle`, graines 7 et 12345) : 36 sur 36
  (`repetitions.txt`). V-6 avant V-1 ne perturbe pas V-1 : les liaisons statiques du haut du fichier ne sont pas touchées par
  `resetModules`, et le bloc `finally` retire la simulation.
- Même environnement que les essais d'intégration (`environment: 'node'`, `pool: 'forks'`, une isolation par fichier) ; 75 autres fichiers de
  `tests/unit` importent déjà `src/backend/modules/**`. `lint:boundaries` : conforme.
- Sans isolation (`--no-isolate`), 16 fichiers sur 17 échouent au chargement de `tests/setup-tmpdir.ts`, V-6 ou non : ce mode n'est
  pas pris en charge par la préparation du dépôt ; je n'en tire aucune conclusion (`sans-isolement.txt`).

**Pannes possibles de V-6, toutes rouges (aucune verte à tort)** [P, d'après le texte] :
- `connectorCatalog` renommé ou doté d'un paramètre : rouge ;
- `catalog/caldav.ts` qui gagnerait un second export lu par `catalog.ts`, ou une seconde entrée : la simulation ne rend que
  `caldavEntries` et pose l'attribut sur toutes ses entrées ; rouge, à corriger dans l'essai. V-5 (b) a la même forme pour `carddav`
  (acceptée par la relecture 1) ;
- `caldav` qui changerait d'état ou de transport : rouge.

**Évolutions prévues** [V, fiche] : `connectors.catalog` « reste indépendant de tout espace ouvert » (l. 2194) et aucune tranche ne
prévoit de changer `connectorCatalog()`. Mais `service.ts` est dans une file de huit tranches (l. 4243 : CF1a, puis CF-T, CF-G, CF-W,
CF8, CF-RC, CF5, CF-W2), toutes de la session CF ; l'essai est « CF-V seulement » (l. 4265). Une mise à jour de V-6 resterait donc dans
une seule zone, mais elle devrait être écrite (M1).

**P-8 du jour** [V, `…/relecture-2/p8.txt`, `p8/fichiers.txt`] : `ls-remote` à 21:53:55 UTC, comparé à celui de la relecture 1 (21:18).
- Quatre branches ont avancé : `ap` (`0ace00ad` au moment de ma copie), `pil` (`52b019f2`), `sav` (`35f89436`), `stu` (`46df36dc`) ;
  copiées dans un dépôt nu à moi (retiré).
- **Aucune ne touche** un fichier `connectors*`, `catalog*`, `ProvidersPage.tsx`, `providers/status.ts`, `contracts/api/connectors.ts`
  ni la fiche. `stu` touche `src/core/contracts/method.ts`, dont `service.ts` n'importe qu'un type.
- `claude/chantier-cf-connecteurs` est toujours à `415815a0` : **rien n'a été poussé** (`git branch -r --contains HEAD` : vide).

**Conclusion** : fragilité acceptable. Le coût est faible, les pannes possibles sont bruyantes, et la garde comble un trou réel
(N11 était vert).

## 4. Fiche : bloc CF-V du §3.3 et entrée `cf-CF-V` de « Livraisons à intégrer » [V]

| Affirmation de la fiche | Constat |
|---|---|
| En-tête (l. 72-75) : 36 cas, neuf de plus ; 44 défauts, 44 rouges | 36 cas comptés (V-1, V-2, V-3 (a) à (x) = 24, V-4 × 5, V-5 × 4, V-6) ; 23 + 6 + 12 + 3 = 44 défauts ; tableau de la reprise relu : 44 « exacte » |
| Point 5 (l. 3986-3988) : `null` refusé sans exception | exact (§1, F2, F3) |
| Fichier 2 (l. 3996-3998) : 36 cas aux finitions 1, `766d0e6b` | exact |
| V-3 (q) à (x) (l. 4014-4017) : valeurs | identiques à l'essai, l. 76-84 |
| V-6 (l. 4036-4041) : `service.ts:176-178`, mode d'injection, quatre assertions, `finally`, N11 hors fichiers de CF-V | exact (`grep -n connectorCatalog` : l. 176) |
| Table des défauts, lignes N1 à F3 (l. 4079-4088) | formes et cas exacts ; mes rejeux concordent (§2) |
| « Construction et finitions 1 » (l. 4096-4099) : défauts par cas | concorde avec `reprise-1/tableau.md` ; ceux que j'ai rejoués concordent |
| Phrase corrigée (l. 4125-4127) | exacte, voir §1 |
| « Finitions 1 » (l. 4133-4146) : 49 sur 49, 654 sur 654, `build` 0, e2e 11 sur 11 | 49 et 654 rejoués par moi ; `build` et e2e lus dans `reprise-1/build.txt` (code 0) et `reprise-1/e2e.txt` (« 11 passed ») |
| §3.5, table (l. 4388) : « finitions 1 : 44 rouges sur 44 » | exact |
| Livraisons, « Fichiers » (l. 5080-5082) : `catalog.ts` +64 / −1 à `766d0e6b`, deux lignes changées depuis `1020bc10` ; essai de 220 lignes, 36 cas | exact (`git diff --numstat`) |
| Livraisons, « Non touchés » | exact (§5) |
| Livraisons, lignes STATUS et journal : base « tests du dépôt » dite lecture proposée, à confirmer | exact (M2 de la relecture 1 traité) |
| Livraisons, « Limites » (l. 5141-5150) | exact, mais incomplet : le couplage de V-6 manque (M1) ; « prête à intégrer » (l. 5073) précède cette relecture (I3) |

## 5. Fichiers et attribution [V]

- `git diff --name-status 30fa9812..HEAD` : la fiche, `src/core/connectors/catalog.ts`, `tests/unit/connectors-verification.test.ts`.
  Les deux derniers sont ceux de CF-V (« Fichiers attribués », l. 4460) ; la fiche est dans la zone de la session CF.
- `git diff --stat 415815a0..HEAD` restreint aux interdits est **vide** : `docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/chantiers/**`,
  `docs/DECISIONS.md`, `src/core/contracts/**`, migrations (`src/backend/**/migrations*`), `src/core/access/catalog.ts`,
  `src/core/providers/status.ts`, `src/renderer/features/providers/ProvidersPage.tsx`, et aussi `package.json`, `catalog/**`,
  `service.ts`, `tests/unit/access.test.ts`.
- Commits : titres « cf-CF-V : … », lignes d'attribution présentes, non poussés.

## 6. Régressions (dans la sonde) [V]

| Commande | Résultat | Sortie (`…/cfv/relecture-2/`) |
|---|---|---|
| `npm run typecheck` | code 0 | `typecheck.txt` |
| `npm run lint:boundaries` | « Frontières d’architecture : conformes. », code 0 | `boundaries.txt` |
| `npm run lint:overlaps` | « aucun chevauchement trouvé », bloquants 0 et 0, code 0 ; aucune mention de `catalog.ts` des connecteurs ni de l'essai ; sortie identique à `reprise-1/overlaps-apres-fiche.txt` (`diff` vide) | `overlaps.txt`, `overlaps-diff.txt` |
| essai de CF-V et `connectors-policy` | 49 sur 49 | `sain.txt` |
| 50 fichiers `tests/{unit,integration,unit-web}/connectors*` et `providers*` (liste identique à `…/cfv/essais-voisins-liste.txt`), `--maxWorkers=3` | **654 sur 654**, code 0 | `essais-voisins.txt`, `voisins-liste.txt` |

Non rejoués par moi : la construction de l'application et les e2e (le code de `src/` qui va dans l'application ne change que de deux
lignes, `verificationComplete`, sur des valeurs qu'aucune entrée ne porte) ; la suite complète et `npm run verify` (à la coordination).

## 7. Défauts restants

### M1. Mineur (traçabilité) : le couplage de V-6 avec `service.ts` n'est pas écrit dans la fiche

**Constat [V].** V-6 importe `src/backend/modules/connectors/service.ts` et garde `connectorCatalog()`, qui n'est pas à CF-V. Le compte
rendu le dit (`reprise-1.md`, « Limites » : « si `service.ts` change sa façon de bâtir le catalogue, V-6 devra suivre »). La fiche, que
lit la coordination, ne le dit nulle part :
- « Limites et points ouverts laissés » de l'entrée `cf-CF-V` (l. 5141-5150) : rien ;
- « couplage d'essais » (l. 4395-4397) : « CF-V rejoue `connectors-policy`, `connectors-contract`, `providers-*` et l'e2e » ; or c'est
  maintenant aussi l'inverse : une tranche qui touche `service.ts` doit rejouer `connectors-verification.test.ts` ;
- §3.5, point 2 (l. 4352-4354), « fichiers disjoints … ni un fichier de CF1a » : vrai pour les fichiers modifiés, mais l'essai de CF-V
  lit désormais un fichier de CF1a ;
- table des fichiers : `service.ts` (l. 4243, file de huit tranches) et l'essai (l. 4265, « CF-V seulement ») ne se renvoient pas l'un à
  l'autre.

**Pourquoi mineur.** Toutes ces tranches sont de la session CF : une mise à jour de V-6 resterait dans une seule zone. La règle « la
seconde intégrée rejoue les essais de l'autre » et l'habitude de rejouer `connectors-*` couvrent déjà le rejeu. Une panne de V-6 serait
rouge, jamais verte à tort (§3).

**Correction attendue (texte seul, fiche).** Une phrase dans « Limites » de l'entrée et dans « couplage d'essais » : « V-6 lit
`connectorCatalog()` de `service.ts` (CF1a, puis la file de la l. 4243) : toute tranche qui touche `service.ts` rejoue
`connectors-verification.test.ts` ; une tranche qui change la construction du catalogue servi met V-6 à jour (zone CF) ». Et un renvoi
dans la ligne `service.ts` ou dans la ligne de l'essai de la table des fichiers.

### M2. Mineur (essai partiel) : les bornes écrites de la tête et les quantificateurs de la date n'ont pas de cas

**Constat [V, §2].** La fiche écrit (§3.3, point 5) : `head` « de 7 à 40 caractères hexadécimaux minuscules » ; date « au format
`AAAA-MM-JJ` ». Cinq défauts plausibles laissent les 49 cas verts :
- G1 (`{8,40}`) refuse une empreinte de 7 caractères, la forme courte par défaut de git. G2 (`{7,39}`) refuse l'empreinte complète.
  Aucun cas n'accepte une tête de 7 ni de 40 caractères (seule `913bed62`, 8 caractères, est acceptée).
- G3 (`{6,40}`) accepte 6 caractères ; le cas (f) essaie 5.
- G4 (`\d{1,2}`) accepte `2026-1-02` et l'affiche tel quel dans le libellé ; G5 (`\d{4,}`) accepte `20260-11-02`.

**Pourquoi mineur.** Le code est juste (§2 bis). Les ancres et les formes relevées par la relecture 1 ont leur cas. La fiche n'affirme
plus que « chaque propriété écrite a son cas » (la phrase est corrigée), et « chaque contrôle a son défaut » reste vrai à l'échelle du
contrôle. G1 et G2 refuseraient à tort, sans jamais rien qualifier de faux ; ils seraient vus à la première exécution qualifiante
(critère « libellé qualifié affiché »). G3 à G5 laisseraient passer des formes voisines, sans « compte réel » ni activation. C'est la
même gravité que M1 de la relecture 1.

**Correction attendue (avant l'intégration, ou inscrite en limite).** Deux voies, au choix :
- **(a)** Ajouter à V-2 deux positifs (tête de 7 caractères, tête de 40 caractères : libellé qualifié exact) et à V-3 trois sous-cas
  (tête de 6 ; date `2026-1-02` ; date `20260-11-02`), chacun avec son défaut nommé (G1 à G5) joué rouge. Fichier : l'essai, à CF-V.
- **(b)** Écrire la limite dans la fiche (§3.3, « Finitions 1 », et « Limites » de l'entrée) : « bornes 7 et 40 de la tête et nombre de
  chiffres de la date : sans cas ».

### Informations (sans correction exigée)

- **I1. Le gestionnaire `connectors.catalog` n'est pas couvert (G11).** V-6 appelle `connectorCatalog()` ; un défaut dans
  `index.ts:59` qui retirerait l'attribut et rabattrait le libellé reste vert, sur 150 cas avec les voisins. Le risque est faible : une
  ligne, sans calcul. La fiche dit « catalogue servi (`connectorCatalog()`, … chemin de `connectors.catalog`) » : c'est exact pour la
  fonction, un peu large pour la méthode. [P] La tranche d'exécution de CF-V (critère « libellé qualifié affiché ») le couvrira par
  l'écran.
- **I2. Gardes hors du type sans cas (G6 à G9, G13).** `typeof v.run`, `Array.isArray(v.e2e)`, `typeof e`, `typeof h.by` et le `+` du
  nom d'e2e sont justes (§2 bis) mais aucun cas ne les voit. Pour G7 et G9, le retrait ferait lever `TypeError` et tomber tout le
  catalogue servi : c'est le motif même de (w) et (x). Le type les interdit et `catalog/<id>.ts` passe le contrôle de types, comme pour
  `null`. [P] Trois sous-cas (e2e en chaîne, `run` numérique, auteur numérique) rendraient le traitement de I2 homogène.
- **I3. « Prête à intégrer » avant cette relecture.** L'entrée (l. 5073) dit « prête à intégrer », alors que « Limites » dit
  « finitions 1 faites, non relues ». Avec ce verdict, il suffit de remplacer « non relues » par « relues (relecture 2 approuvée,
  2026-10-24) » et de citer M1 et M2.
- **I4. Commentaires du code.** `catalog.ts` l. 14 et l. 65 rattachent l'ensemble à « D-CF-1 = A, Q-CF-B », et l. 76 décrit la base
  « tests du dépôt » sans la marquer comme lecture [P]. M2 de la relecture 1 excluait tout changement du code ; à reprendre au prochain
  passage sur le fichier, ou à la confirmation [O] de la base.
- **I5. Restes de texte historiques.** La ligne `catalog.ts` de la table des fichiers (l. 4260) dit encore « CF-V (partie code,
  **prête** en finition 3 …) » ; « Terminé » (l. 4150) cite « l'essai, 176 lignes et 21 cas », mesure du prototype. Les deux sont datés
  et justes pour leur date, mais trompeurs à la lecture rapide.

## 8. Dépôt principal, arbre et propreté [V, `…/relecture-2/depot-principal-avant.txt`, `depot-principal-apres.txt`]

- **Dépôt principal** : `HEAD` `415815a0` avant (21:48:11 UTC) et après (22:04:19 UTC) ; `git status` vide ; `node_modules/.vite`
  (12:28, 20 octobre) et `.vite-temp` (20:52:38) inchangés ; aucune écriture dans `node_modules` (profondeur 4) entre les deux relevés.
  Note honnête : mes `git status` de contrôle (dépôt principal et `wt-cfv`) ont créé puis retiré leur verrou ; la date des dossiers
  `.git` et `.git/worktrees/wt-cfv` a donc changé (22:05:44), mais aucun fichier de `.git` n'est plus récent que mon relevé de départ
  (`find -type f -newer` : vide ; `.git/index` 20:56:13, `.git/worktrees/wt-cfv/index` 21:44:45, inchangés).
- **Arbre `wt-cfv`** : `HEAD` `1ca4185f`, `git status --short` vide, aucun fichier plus récent que mon relevé de départ ; seules des
  lectures (`git diff`, `git log`, `git archive`, `git ls-remote`).
- **Nettoyage** : copie `…/cfv/sonde-f1` et dépôt nu de la P-8 retirés. Le fichier d'essai temporaire de la §2 bis n'a existé que dans la
  copie ; son texte est gardé sous `…/relecture-2/scripts/zz-sonde-r2.test.ts`. Les dossiers temporaires de Vitest restent sous
  `…/cfv/tmp`, comme ceux des passages précédents.
