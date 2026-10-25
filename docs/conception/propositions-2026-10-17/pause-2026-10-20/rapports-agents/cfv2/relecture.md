Verdict : approuvée

# Relecture (hostile : essais, code, fiche) de la tranche cf-CF-V2, session CF (UC-39), 2026-10-25

**Objet.** Arbre `…/scratchpad/wt-cfv2`, branche locale `cfv2-build`, `git diff 7830032e..HEAD` (tête `2e1d228c`, un commit
« cf-CF-V2 : bornes de la tête et de la date essayées ; fiche à jour ») : `tests/unit/connectors-verification.test.ts` (+26 / −2) et
`docs/conception/propositions-2026-10-17/connecteurs-familles.md` (+67 / −5). Lus aussi : `…/cfv2/finition.md`, `…/cfv2/defauts.md`,
le script `…/cfv2/scripts/defauts_cfv2.py`, les journaux `…/cfv2/defauts-journal-{avant,apres}.txt`, et la source de M2 :
`…/scratchpad/cfv/relecture-2.md` (§2, §2 bis, §7 M2). Dans la suite, `…/` désigne
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/`. Mes sorties sont sous
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cfv2/relecture/`.

**Méthode.** Je n'ai modifié ni `wt-cfv2` ni le dépôt principal. Copie de sonde `…/cfv2/sonde` faite par `git archive HEAD`
(`2e1d228c`), `node_modules` en dossier réel de liens vers chaque entrée de `/home/user/project-os-desktop/node_modules` (295 liens),
sans `.vite` ni `.vite-temp` (les caches se sont créés dans la copie). `TMPDIR=…/cfv2/tmp` pour toutes les commandes. Défauts écrits par
mon script `relecture/scripts/defauts_relecture.py` (formes récrites : quantificateurs, mais aussi formes « longueur » et paramètre
d'expression ajouté à `calendarDate` au lieu de la copie `calendarDateH` du constructeur) ; pour chacun : écriture dans `catalog.ts`,
`npm run typecheck`, Vitest en rapport JSON (essai de CF-V et `connectors-policy`), relevé des cas rouges, rétablissement contrôlé
octet pour octet. Deux passes : **avant** = essai de `7830032e` (49 cas) ; **après** = essai de cette tranche (58 cas). À la fin,
`src/`, `tests/` et `docs/` de la copie comparés à `git archive HEAD` (`diff -r` : identiques), puis copie retirée. Le `git fetch` est
fait dans **un dépôt nu à moi** (`relecture/nu.git`, objets du dépôt principal en lecture par `alternates`), pour ne rien écrire dans
`/home/user/project-os-desktop/.git` ; retiré ensuite.

**Marques.** [V] : vérifié par exécution ou par lecture du texte cité. [P] : déduit ou proposé. [O] : ouvert.

## Le verdict en bref

- **Rien de bloquant ni de majeur ; aucun essai incapable d'échouer** [V, §1]. Chacun des neuf cas ajoutés (V-2 (b), V-2 (c), V-3 (y) à
  (ae)) devient rouge avec son défaut, rejoué par moi sous la forme de la relecture 2 et sous une forme autre ; chaque défaut était vert
  contre l'essai de `7830032e` (49 sur 49) et devient rouge **exactement sur ses cas prévus**, aucun rouge en trop.
- **Aucun changement de code** [V, §3] : seuls l'essai et la fiche changent ; `src/`, `package.json` et tous les interdits sont
  intacts (`git diff --quiet`, code 0). Le code est juste sur toutes les valeurs essayées (sonde, §2).
- **Fiche** [V, §4] : l'entrée `cf-CF-V2` et la limite M2 de `cf-CF-V` sont exactes sur les essais, les nombres et les commandes ; le
  bloc « État à `7830032e` » du §3.5 est exact contre le registre, **y compris à la tête relue après fetch (`1079ea7f`)** : aucune ligne
  qui touche CF n'a changé. Trois imprécisions mineures (M2 à M4).
- **Régressions : aucune** [V, §5] : `typecheck` 0 ; `lint:boundaries` conformes ; **`lint:overlaps` « aucun chevauchement trouvé »,
  0 bloquant, code 0** (sortie identique à celle du constructeur) ; essai ciblé 45 sur 45 ; 39 fichiers `connectors*` : 587 sur 587.
- **Quatre mineurs** : **M1** (essai partiel) : l'autre côté des quantificateurs de la date reste sans cas (mes deux défauts inventés
  X1 et X2 sont **verts**), alors que la fiche dit M2 « couverte » ; **M2** (fiche) : « livrée sur `claude/chantier-cf-connecteurs` »
  est écrit avant la relecture et avant la fusion ; **M3** (fiche) : le §3.5 cite la coordination à `73a39f98`, qui a avancé
  (`1079ea7f`, validation du format de la grille, C-34) ; **M4** (attribution) : la table des fichiers dit l'essai « CF-V seulement ».
- **Informations** : I1 à I4 (§6).

## 1. Défauts rejoués (G1 à G5, équivalents de la recette humaine) [V]

Journaux : `relecture/defauts-journal-avant.txt` et `relecture/defauts-journal-apres.txt` (fin : « empreintes identiques »,
« rétabli … octet pour octet », code 0) ; rapports bruts : `relecture/defauts-avant/`, `relecture/defauts-apres/`
(`resultats.jsonl`). État sain : avant 49 sur 49, après 58 sur 58. Contrôle de types : 0 pour chaque défaut.

| Id (le mien) | Défaut écrit par moi dans `catalog.ts` | Avant (`7830032e`) | Après : cas rouges (message) | Prévu par la tranche | Concordance |
|---|---|---|---|---|---|
| G1 | tête `{8,40}` | vert 49/49 | V-2 (b) (« expected false to be true ») | V-2 (b) | exacte |
| G2 | tête `{7,39}` | vert | V-2 (c) (même message) | V-2 (c) | exacte |
| G3 | tête `{6,40}` | vert | V-3 (y) (« expected true to be false ») | (y) | exacte |
| G4 | date partagée : mois et jour `\d{1,2}` | vert | (z), (aa), (ac), (ad) | (z), (aa), (ac), (ad) | exacte |
| G5 | date partagée : année `\d{4,}` | vert | (ab), (ae) | (ab), (ae) | exacte |
| G1L (forme autre) | tête `[0-9a-f]+` et `length < 8 \|\| length > 40` | vert | V-2 (b) | V-2 (b) | exacte |
| G2L (forme autre) | tête `length >= 40` refusée | vert | V-2 (c) | V-2 (c) | exacte |
| G3L (forme autre) | tête `length < 6` seule refusée | vert | (y) | (y) | exacte |
| G4m | date partagée : mois seul `\d{1,2}` | vert | (z), (ac) | (z), (ac) (G4c) | exacte |
| G4j | date partagée : jour seul `\d{1,2}` | vert | (aa), (ad) | (aa), (ad) (G4b) | exacte |
| E4 | date de l'exécution seule (paramètre d'expression) : mois et jour `\d{1,2}` | vert | (z), (aa) | (z), (aa) (G4v) | exacte |
| E5 | date de l'exécution seule : année `\d{4,}` | vert | (ab) | (ab) (G5v) | exacte |
| R4 | date de la recette humaine seule : mois et jour `\d{1,2}` | vert | (ac), (ad) | (ac), (ad) (H4) | exacte |
| R4m | recette humaine seule : mois `\d{1,2}` | vert | (ac) | (ac) (H4c) | exacte |
| R4j | recette humaine seule : jour `\d{1,2}` | vert | (ad) | (ad) (H4b) | exacte |
| R5 | recette humaine seule : année `\d{4,}` | vert | (ae) | (ae) (H5) | exacte |

La tête de 41 caractères reste couverte par le sous-cas existant (m) (G2b du constructeur, que je n'ai pas rejoué : la relecture 1 de
CF-V l'avait déjà vu rouge, et (m) n'a pas changé). Mes 16 rejeux concordent avec les 14 lignes de `…/cfv2/defauts.md` (formes
différentes, mêmes cas). Chaque rouge est une assertion (`toBe`), jamais une exception ni un fichier qui ne se charge pas.

**Équivalents de la recette humaine.** (ac) à (ae) sont posés sur une entrée réseau qui n'est pas un fichier Office : la recette y est
facultative, mais une recette présente et mal formée refuse l'attribut (`catalog.ts` l. 109) ; c'est la même branche de code que pour
`file-spreadsheet` et `webdav` (V-4 (e)). Les défauts « recette seule » (R4, R4m, R4j, R5) ne voient que (ac) à (ae), et les défauts
« exécution seule » (E4, E5) que (z) à (ab) : les deux champs ont chacun leur garde.

## 2. Défauts inventés par cette relecture [V]

| Id | Défaut | Avant | Après |
|---|---|---|---|
| **X1** | date partagée : mois et jour `\d{2,3}` (trois chiffres acceptés) | vert 49/49 | **vert 58/58** |
| **X2** | date partagée : année `\d{3,4}` (trois chiffres acceptés) | vert | **vert 58/58** |
| X1r (variante) | recette humaine seule : mois et jour `\d{2,3}` | vert | **vert** |
| X2r (variante) | recette humaine seule : année `\d{3,4}` | vert | **vert** |

**Ce ne sont pas des mutants équivalents** [V, sonde temporaire `relecture/scripts/zz-sonde-relecture.test.ts`, posée dans la copie
seulement puis retirée ; relevés `relecture/sonde-{sain,X1,X2}.txt`] :
- code sain : `2026-011-02`, `2026-11-002`, `202-11-02`, recettes `2026-011-05` et `202-11-05` : **refusés**, libellé d'aujourd'hui ;
  tête de 7 et de 40 : acceptées, libellé qualifié exact ; tête de 6, `2026-1-02`, `2026-11-2`, `20260-11-02` : refusés. **Le code
  est juste.**
- sous X1 : `2026-011-02` **accepté et affiché** « vérifié (serveur simulé, application assemblée, recette Windows du 2026-011-02,
  exécution 39000000000) » ; `2026-11-002` de même ; recette `2026-011-05` affichée « recette humaine du 2026-011-05 » (`Number('011')`
  vaut 11 : le contrôle de date calendaire passe) ;
- sous X2 : `202-11-02` **accepté et affiché** « recette Windows du 202-11-02 » (l'an 202 passe l'aller-retour `Date.UTC` ; les années
  de 0 à 99, ramenées à 19xx, sont refusées par lui : `26-11-02` reste refusé même sous X2).

Les cas ajoutés couvrent donc **un côté de chaque quantificateur** : le mois et le jour d'**un** chiffre (borne basse de `{2}`),
l'année de **cinq** chiffres (borne haute de `{4}`). L'autre côté (mois ou jour de trois chiffres, année de trois chiffres) n'a pas de
cas. C'est le fond de **M1** (§6).

## 3. Changements de code et fichiers [V]

- `git diff --name-status 7830032e HEAD` : la fiche et l'essai, rien d'autre ; `--numstat` : fiche +67 / −5, essai +26 / −2 (exact
  dans `finition.md` et dans la fiche).
- `git diff --quiet 7830032e HEAD --` sur `src`, `package.json`, `src/core/connectors/catalog.ts`, `docs/CONTRACTS.md`,
  `docs/STATUS.md`, `docs/chantiers`, `docs/DECISIONS.md`, `src/core/contracts`, `src/core/access/catalog.ts` : code 0 pour chacun ;
  aucun chemin de migration dans le diff. **Aucun changement de code ; donc aucun changement non justifié.**
- L'essai : seules des données (`HEAD_7`, `HEAD_40`, sept entrées de `V3`), deux `it` nouveaux, l'ajout de `HEAD_7` et `HEAD_40` à V-5
  (c), et le commentaire d'en-tête. Aucune assertion existante n'est changée ni affaiblie (les deux lignes retirées sont le commentaire
  d'en-tête et la ligne de V-5 (c), remplacée par la même liste augmentée). 244 lignes, 45 cas (36 + 2 + 7) : exact.
- Commit : titre « cf-CF-V2 : … », lignes d'attribution présentes ; **non poussé** (`git branch -r --contains HEAD` : vide ;
  `git ls-remote` : `claude/chantier-cf-connecteurs` = `7830032e`). `git status` de l'arbre : vide, avant comme après ma relecture.
- Le constructeur a joué ses défauts **dans l'arbre lui-même** (son script écrit dans `wt-cfv2` puis rétablit) : empreintes de
  `catalog.ts` et de l'essai identiques avant et après (`sha-avant-defauts.txt`, `sha-apres-defauts.txt`), `git status` vide, et ma
  copie `git archive HEAD` est identique au commit : aucune trace ne reste.

## 4. Fiche [V]

### 4.1 Entrée `cf-CF-V2` de « Livraisons à intégrer » et limite M2 de `cf-CF-V`

| Affirmation | Constat |
|---|---|
| Cas ajoutés V-2 (b), (c), V-3 (y) à (ae), valeurs citées ; (m) pour 41 ; V-5 (c) augmentée | exact (essai l. 59-60, 92-98, 154-163, 216) |
| 244 lignes, 45 cas au lieu de 36 ; +26 / −2 | exact |
| Défauts : avant 13 verts sur 14 (G2b rouge par (m)) ; après 14 rouges sur 14, chacun sur ses cas | concorde avec les journaux du constructeur et avec mes rejeux (§1) |
| Essai ciblé 45/45 ; `connectors*` 587/587 (39 fichiers) ; `typecheck`, `lint:boundaries`, `lint:overlaps` code 0 | rejoué par moi : identique (§5) |
| Aucun contrat touché ; ligne STATUS : aucune, statut inchangé | exact : essais seuls, aucun comportement nouveau |
| Limites : tranche non relue ; suite complète, `verify`, e2e non joués ; I1 et I2 de la relecture 2 laissés ; aucun essai sous Windows | exact ; le choix de ne pas jouer les e2e est juste (aucun fichier de `src/` ne change) |
| Limite M2 de `cf-CF-V` : « **couverte par cf-CF-V2** (bornes « 7 à 40 caractères » de la tête et quantificateurs de la date `AAAA-MM-JJ`, y compris celle de la recette humaine) » | **trop large** pour les quantificateurs : un côté seulement (X1, X2 verts) — M1 |
| En-tête de l'entrée : « **livrée sur `claude/chantier-cf-connecteurs`, à intégrer** » ; §3.5 : « est livrée de même, à intégrer » ; paragraphe d'état de la section : « livrée, à intégrer » | **inexact à la tête** : le commit n'est que sur `cfv2-build`, non poussé, non relu — M2 |

### 4.2 Bloc « État à `7830032e` » du §3.5, contre le registre après fetch

`git fetch` (dépôt nu à moi) à 04:13:04 puis 04:13:58 UTC ; `git ls-remote` le confirme : **`origin/claude/cool-curie-c6snmd` =
`1079ea7f`** (« Coordination : format de la grille validé avec choix (C-34), intégration UC08, stu-C2, pil-PIL-V vérifiée
(REP-20261025-POINT-0344) »), deux commits de coordination après `73a39f98` (`79d24b83` à 03:50, `1079ea7f` à 04:01:56, heures de
commit). La copie du registre lue par le constructeur (`…/cfv2/tmp/registre.md`, 03:59) est identique octet pour octet à celle de
`73a39f98` (`cmp`) : il a lu la tête de son moment. Registres extraits : `relecture/reg-73a39f98.md`, `relecture/reg-1079ea7f.md`.

| Affirmation du bloc | à `73a39f98` | à `1079ea7f` (après fetch) |
|---|---|---|
| Branche CF `7830032e` (« Merge branch 'cfta-build' … ») = `origin/claude/chantier-cf-connecteurs` | exact | exact (`ls-remote`) |
| CF1a et CF-V intégrées, `89194cf6` ancêtre de `7830032e` ; registre « Intégrations du 2026-10-24 au soir (O-20) », l. 793 ; `UC39.libelle-verifie` « intégré », l. 204 | exact | exact sur le fond ; la section O-20 est **maintenant l. 801** (section nouvelle de huit lignes insérée l. 767) ; l. 204 inchangée |
| CF-Ta livrée (relecture 3 approuvée, `…/cfta/relecture-3.md` l. 1) ; `bc6e0d69` fusionnée par `7830032e` ; `7830032e` non ancêtre de la coordination (code 1) ; `UC39.valeurs-recues` absente du registre | exact | exact (`merge-base --is-ancestor 7830032e 1079ea7f` : 1 ; `valeurs-recues` : 0 ligne) |
| Aucune tranche prête | exact | exact |
| CF-Tb : DT-1 accordée (`REP-20261025-POINT-0158.md` §3, l. 46) ; file de `access/catalog.ts` (l. 595) et de `recovery-fields.ts` (l. 599), mot pour mot | exact | **l. 595 et 599 identiques** octet pour octet |
| `sd-FUITE-PC` non intégrée et non construite (deux commits de fiche, `930fc86a`, `b717476c`) | exact | exact : sur les 126 branches distantes, `--grep FUITE` ne donne que ces deux commits ; une seule branche non intégrée touche `recovery-fields.ts` après `1079ea7f` (`chantier-sav-sauvegarde-export`, `9b07489f`, fusion de l'assemblage `9cb46cde`, pas une tranche) |
| CF-G : contrat de la grille non écrit ; « aucune mention … dans les réponses de la coordination autre que « attend le contrat de la grille » » ; DT-6 sans réponse | exact (`REP-20261023-STU-SAV-PIL-SEC.md` l. 40 : « il n'est pas écrit à ce jour ») | contrat **toujours non écrit** (`docs/CONTRACTS.md` : 0 mention de « grille »), mais **`REP-20261025-POINT-0344.md` §3 valide le format de la grille (C-34)** et demande à UC08 trois corrections (D1 à D3) avant son commit de contrat G0 ; G1a attend le chiffrage du propriétaire. La parenthèse n'est plus vraie — M3 |
| DT-2 à DT-6 sans réponse ; registre : DT-1 seulement, l. 595 et 599 | exact | exact (`git grep -E "DT-[1-6]"` sur `docs/coordination` : la seule ligne DT-1 de 0158) |

Les deux commits nouveaux de la coordination ne touchent **aucun fichier de la zone CF** (`git diff --stat 73a39f98 1079ea7f` sur
`src/core/connectors`, `src/backend/modules/connectors`, `src/core/access/catalog.ts`, `sync/recovery-fields.ts`,
`tests/unit/connectors*` : vide). **Les conclusions du §3.5 restent justes** ; seuls la tête citée, un numéro de ligne et la parenthèse
de CF-G sont à rafraîchir.

## 5. Régressions (dans la sonde) [V]

| Commande | Résultat | Sortie (`…/cfv2/relecture/`) |
|---|---|---|
| `npm run typecheck` | code 0 | `typecheck.txt` |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. », code 0 | `boundaries.txt` |
| `npm run lint:overlaps` (statique : lit la fiche de l'arbre, donc celle de la tranche) | « **aucun chevauchement trouvé** », bloquants nouveaux 0, bloquants connus 0, code 0 ; sortie identique à `…/cfv2/overlaps.txt` du constructeur (hors horodatage, `diff` vide) | `overlaps.txt`, `overlaps-diff.txt` |
| essai ciblé | 45 sur 45 | `essai-cible.txt` |
| 39 fichiers `tests/{unit,integration,unit-web}/connectors*` (même liste que le constructeur, l'aide `connectors-usage-guard-commun.ts` mise à part), `--maxWorkers=3` | **587 sur 587**, code 0 | `connectors-essais.txt`, `connectors-liste.txt` |

Non rejoués : suite complète, `npm run verify`, construction et e2e (aucun fichier de `src/` ne change ; à la coordination, sur
l'assemblage).

## 6. Défauts restants

### M1. Mineur (essai partiel) : l'autre côté des quantificateurs de la date n'a pas de cas ; la fiche dit M2 « couverte »

**Constat [V, §2].** X1 (`\d{2,3}` pour le mois et le jour) et X2 (`\d{3,4}` pour l'année), et leurs variantes « recette seule »,
laissent les 58 cas verts ; sous X1, `2026-011-02` est qualifié et affiché tel quel dans le libellé ; sous X2, `202-11-02` de même.
La fiche écrit pourtant (entrée `cf-CF-V`, « Limite des essais (relecture 2, M2) ») : « **couverte par cf-CF-V2** (… quantificateurs
de la date `AAAA-MM-JJ`, y compris celle de la recette humaine …) ».

**Pourquoi mineur.** Le code est juste (§2). La tranche a fait exactement la voie (a) demandée par M2 (cas nommés de G3 à G5, plus
(aa) et la recette humaine) ; X1 et X2 sont de la même gravité que G4 et G5 : une forme voisine qualifiée, jamais « compte réel », jamais
activable. La tête, elle, est couverte des deux côtés (6 et 41 refusés, 7 et 40 acceptés).

**Correction attendue (avant l'intégration, ou inscrite en limite).** Au choix :
- **(a)** deux sous-cas de V-3 : (af) date à trois chiffres de mois ou de jour (`2026-011-02` ou `2026-11-002`) ; (ag) année de trois
  chiffres (`202-11-02`) ; et, si la tranche veut garder la symétrie de la recette humaine, (ah) et (ai) sur `humanRecipe.date` ; X1,
  X2 (et X1r, X2r) joués rouges. Fichier : l'essai seul.
- **(b)** ramener la phrase de la fiche : « bornes de la tête couvertes ; date : mois et jour d'un chiffre et année de cinq chiffres
  couverts ; trois chiffres de mois, de jour ou d'année : sans cas ».

### M2. Mineur (fiche, état) : « livrée » est écrit avant la relecture et avant la fusion

**Constat [V].** L'en-tête de l'entrée dit « **livrée sur `claude/chantier-cf-connecteurs`, à intégrer** » ; le §3.5, sous la marque
[V], « `cf-CF-V2` … est livrée de même, à intégrer » (« de même » que CF-Ta, dont la livraison a été fusionnée par `7830032e`) ; le
paragraphe d'état de la section, « livrée, à intégrer ». À la tête, le commit n'est que sur `cfv2-build` (`git branch -r --contains
HEAD` : vide), ce que la même entrée dit (« non poussée ») ; et la tranche n'est pas relue (« Limites » : « tranche non relue »),
alors que la règle de la section est « une entrée par tranche construite et relue ».

**Correction attendue (texte seul, au commit de livraison).** Après ce verdict : « relecture 1 approuvée le 2026-10-25 » à la place de
« tranche non relue » ; « livrée » seulement une fois `cfv2-build` fusionnée dans la branche CF (comme pour CF-Ta, `bc6e0d69` puis
`7830032e`). Si le commit reste tel quel, écrire « construite sur `cfv2-build`, à relire » dans les trois endroits.

### M3. Mineur (fiche, §3.5) : la tête de coordination citée a avancé

**Constat [V, §4.2].** Après fetch, la coordination est à `1079ea7f`, non à `73a39f98`. Sur le registre, rien ne change pour CF (l.
204, 595, 599 identiques), mais la section « Intégrations du 2026-10-24 au soir (O-20) » est maintenant l. 801, et
`REP-20261025-POINT-0344.md` §3 valide le format du contrat de la grille (C-34), ce qui rend fausse la parenthèse de CF-G (« aucune
mention … autre que « attend le contrat de la grille » »). Le constructeur a lu la tête de son moment (copie du registre identique à
`73a39f98`) ; `1079ea7f` a été commis 9 minutes avant le commit de la tranche.

**Pourquoi mineur.** Le bloc est daté et ses numéros de ligne valent « à cette tête » ; les conclusions (aucune tranche prête ; CF-Tb
après `sd-FUITE-PC` ; CF-G pas prête, contrat non écrit, G0 attendu d'UC08) restent justes.

**Correction attendue (texte seul).** Au prochain passage sur la fiche : tête `1079ea7f` (ou la tête du moment), « l. 801 », et pour
CF-G : « format du contrat validé par la coordination avec choix (C-34, REP-20261025-POINT-0344 §3) ; commit de contrat G0 d'UC08
attendu (corrections D1 à D3), puis G1a après le chiffrage du propriétaire ; DT-6 sans réponse ». À regarder alors : les choix (2),
(4) et (7) de C-34 (stockage dans `access_settings`, trois lignes d'administration, champ `createScope`) touchent le détail prévu de
CF-G (lignes « Importer et connecteurs » et « Régler les connexions », §3.3) [P].

### M4. Mineur (attribution des fichiers) : la table de la fiche dit l'essai « CF-V seulement »

**Constat [V].** Le §3.4 (l. 4317) écrit « `tests/unit/connectors-verification.test.ts` (nouveau, v12) | CF-V seulement », et
« Fichiers attribués » (l. 5073) range l'essai sous « CF-V, partie code (`UC39.libelle-verifie`) ». `cf-CF-V2` modifie ce fichier
sans que la table le dise. `lint:overlaps` reste à 0 (la fonction et la session sont les mêmes) : le contrôle n'est pas mis en défaut,
mais la table d'ordre de passage, que lit la procédure CTRL-5, est inexacte.

**Correction attendue (texte seul).** « CF-V → `cf-CF-V2` (essais seuls) ; ensuite, une tranche qui change `verificationComplete` ou
le libellé » à la l. 4317, et `cf-CF-V2` ajoutée à la ligne « CF-V, partie code » de « Fichiers attribués ».

### Informations (sans correction exigée)

- **I1. Commentaires de l'essai.** L'en-tête (l. 5-7) et le commentaire l. 90-91 nomment « H4, H4b, H5 » ; `defauts.md` et la fiche en
  comptent quatre (H4c manque), plus G2b, G4b, G4c, G4v, G5v. La ligne 7 est coupée court (« … V-3 (y) à (ae)). Aucune entrée du
  catalogue »). Sans effet sur les essais.
- **I2. Restes d'état ailleurs dans la fiche (antérieurs à la tranche).** Le premier bloc de tête (l. 1-13) dit encore CF-Ta « **À
  relire** (finitions), puis à intégrer seule » ; le §0 (l. 330) « Vague 3, tour 3 : prête, **CF-Ta**, seule … pas prêtes : CF-Tb
  (demande de tour DT-1) » ; le titre l. 4559 « Détail de construction de CF-Ta (… à relire) » ; l'entrée `cf-CF-V` finit son en-tête
  par « prête à intégrer » alors qu'elle est marquée « intégrée, `89194cf6` ». Tous datés, mais le nouveau bloc du §3.5 ne remplace que
  les blocs « État de départ » et suivants. [P] Une ligne en tête de fiche qui renvoie au §3.5 « État à … » suffirait.
- **I3. Témoins de longueur.** `toHaveLength(7)` et `toHaveLength(40)` de V-2 (b) et (c) portent sur les données d'essai, non sur le
  code : ils ne peuvent pas échouer par un défaut du code, et ce n'est pas leur rôle (ils gardent la donnée si quelqu'un la change).
  Les deux autres assertions de chaque cas échouent sous G1 / G1L et G2 / G2L. Je ne les compte pas comme essais incapables d'échouer.
- **I4. Ce qui reste hors cas, comme la relecture 2 l'acceptait.** Gardes hors du type (G6 à G9, G13) et gestionnaire
  `connectors.catalog` (G11) : toujours sans cas, écrit en limite par la tranche.

## 7. Dépôt principal, arbre et propreté [V, `relecture/depot-principal-avant.txt`, `relecture/depot-principal-apres.txt`]

- **Dépôt principal** : `HEAD` `7830032e` avant (04:12:57 UTC) et après (04:33:14) ; `git status` vide ; `node_modules/.vite`
  (2026-10-20 12:28) et `.vite-temp` (2026-10-24 22:32) inchangés ; aucun fichier de `node_modules` (profondeur 4) plus récent que mon
  repère de départ ; la référence `origin/claude/cool-curie-c6snmd` du dépôt principal est restée à `73a39f98` (mon fetch s'est fait
  dans mon dépôt nu). Note honnête : `.git/index` du dépôt principal porte l'heure 04:12:51, celle de mon premier `git status` de
  contrôle (rafraîchissement de l'index par git, taille inchangée, 335 126 octets) ; aucun autre fichier touché.
- **Arbre `wt-cfv2`** : `HEAD` `2e1d228c`, `git status --short` vide avant et après, aucun fichier plus récent que mon repère ;
  seules des lectures (`git diff`, `git log`, `git show`, `git archive`).
- **Nettoyage** : copie `…/cfv2/sonde` et dépôt nu `relecture/nu.git` retirés. Le fichier d'essai temporaire du §2 n'a existé que dans
  la copie ; son texte est gardé sous `relecture/scripts/zz-sonde-relecture.test.ts`. Les dossiers temporaires de Vitest restent sous
  `…/cfv2/tmp`, comme ceux du constructeur.
