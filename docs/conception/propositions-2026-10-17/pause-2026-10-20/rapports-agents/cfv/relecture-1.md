Verdict : approuvée

# Relecture 1 (hostile : code, essais, contrats) de cf-CF-V, partie code, 2026-10-24

**Objet.** Arbre `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/wt-cfv`, branche locale
`cfv-build` : `git diff claude/chantier-cf-connecteurs..HEAD` (`415815a0..30fa9812`), soit trois commits :
- `70434736` « cf-CF-V : essais d'abord — attribut de vérification et libellé qualifié (rouges à la tête) » ;
- `1020bc10` « cf-CF-V : attribut de vérification, verificationComplete et libellé qualifié (UC-39, UC39.libelle-verifie) » ;
- `30fa9812` « cf-CF-V : fiche — construction, défauts joués, livraison ».

Lus aussi : `…/scratchpad/cfv/construction.md`, `…/scratchpad/cfv/defauts-injectes.md` et les sorties brutes de la construction
(`…/scratchpad/cfv/defauts/*.json`) ; la fiche (§2.14, §2.23, bloc CF-V du §3.3, critère du §3.5, « Fichiers attribués »,
« Livraisons à intégrer ») ; le défaut M1 de `…/scratchpad/cf1a/relecture-5.md` ; le registre (lignes CF, AP, `UC39.libelle-verifie`,
`TECH.etats-integration`, table d'ordre de passage) ; `docs/DECISIONS.md` (D-CF-1, Q-CF-B).
Dans la suite, `…/` désigne `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/`.
Mes sorties sont sous `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cfv/relecture-1/`.

**Méthode.** Je n'ai pas modifié l'arbre. J'ai travaillé dans une copie de sonde, `…/cfv/sonde-r1` : `git archive` de `30fa9812`,
`node_modules` en dossier de liens vers le dépôt principal, sans `.vite` ni `.vite-temp`. J'ai pris `TMPDIR=…/cfv/relecture-1/tmp`
pour Vitest et le `TMPDIR` par défaut pour les e2e. La copie est retirée à la fin.

**Marques.** [V] : vérifié par exécution ou par lecture du texte cité. [P] : déduit ou proposé. [O] : ouvert.

## Le verdict en bref

- **Rien de bloquant ni de majeur. Aucun essai incapable d'échouer** [V] : chacun des 27 cas du nouvel essai devient rouge avec au
  moins un défaut nommé, d'après mes rejeux et les sorties brutes de la construction, que j'ai recoupées.
- **D-CF-1 est respectée** [V] : aucune entrée du catalogue ne porte l'attribut, aucun libellé ne change, aucun libellé ne contient
  « compte réel ». L'état `verified` et `PROVIDER_STATUSES` ne changent pas, et l'attribut ne rend rien activable.
- **Défauts rejoués** : les 6 défauts nommés de la relecture 5 (E1 à E5, E7) et 5 défauts nommés de la fiche (D3, D7, D16, D21, D23).
  Les 11 sont rouges, chacun exactement sur les cas prévus.
- **Défauts inventés** : 12. Six sont rouges (N6 à N10, N12). Six restent verts :
  - N1 à N5 sont cinq propriétés que la fiche écrit pour la forme de l'attribut et qu'aucun cas ne voit ;
  - N11 est hors des fichiers de CF-V : un retrait de l'attribut dans `service.ts` passe inaperçu.
- **Deux mineurs** :
  - **M1** : la phrase [V] de la fiche « Chaque propriété écrite de la forme a désormais son cas » (l. 4091) est inexacte (N1 à N5) ;
  - **M2** : la base « tests du dépôt » pour un fichier local est une lecture [P] de D-CF-1, mais la construction ne la signale pas
    comme telle, et la ligne proposée pour STATUS l'attribue à D-CF-1.
- **Régressions : aucune** [V].
  - `typecheck` et `lint:boundaries` : code 0.
  - `lint:overlaps` : code 0, sortie identique à celle de la construction.
  - Essais voisins (connecteurs et fournisseurs) : 645 sur 645.
  - Construction de l'application : `build` code 0.
  - e2e touchés : 11 sur 11. Mon filtre en a pris quatre de plus que la construction (7).

## 1. Conformité à la fiche (§2.14, §2.23, §3.3 points 1 à 6, §3.5) [V]

| Exigence de la fiche | Code (`src/core/connectors/catalog.ts` à `30fa9812`) | Constat |
|---|---|---|
| 1. type `ConnectorVerification` (`date`, `run`, `head`, `e2e`, `platform: 'windows'`, `basis`, `humanRecipe?`) | l. 66-80 | conforme |
| 2. `verification?` dans `ConnectorCatalogDescriptor`, additif, sur aucune entrée | l. 62 ; `grep verification src/` : seuls `catalog.ts` et le module `documents/one.ts`, sans rapport | conforme |
| 3. `OFFICE_FILE_ENTRIES = ['file-spreadsheet', 'webdav']` | l. 83 | conforme (lecture [P] de Q-CF-B, dite) |
| 4. `ConnectorLabelInput` | l. 86 | conforme |
| 5. `verificationComplete` : état `simulated`, présence, identifiant non vide, date `AAAA-MM-JJ` calendaire, `run` en chiffres, `head` hexadécimal minuscule de 7 à 40 caractères, e2e non vides de forme `tests/e2e/<nom>.spec.ts`, `windows`, base selon le transport, recette complète si elle est présente, recette exigée pour un fichier Office | l. 97-112, `calendarDate` l. 88-94 | conforme ; ancres `^…$` présentes partout (sonde §4 : `.spec.ts.bak`, identifiant vide, `0050-01-01` refusés) |
| 6. libellé exact « vérifié (<basis>, application assemblée, recette Windows du <date>, exécution <run>[, recette humaine du <date>]) », sinon le libellé d'aujourd'hui ; signature compatible ; `connectorActivatable` non touché | l. 135-147 | conforme ; les appels `{ status, transport }` (`connectors-policy.test.ts:86-87`, `service.ts:177`, `connectors-source-form.test.ts:52`) passent le contrôle de types |
| Forme du prototype de la reprise 2 | `diff` du prototype (`…/cf1a/fiche-reprise-2/prototype/catalog.diff`) avec le diff construit | identique, plus 4 lignes de commentaire d'en-tête ; l'essai = prototype + 6 sous-cas + import inutilisé retiré (I1 de la relecture 5) |
| Essai : V-1 à V-5 de la reprise 2 + V-3 (l) à (p) + V-5 (d) (M1 de la relecture 5) | `tests/unit/connectors-verification.test.ts` (188 lignes, 27 cas) | conforme ; les six sous-cas demandés sont ceux de M1, mot pour mot |

**Le chemin jusqu'à l'écran existe sans changement** [V].
- `connectorCatalog()` (`service.ts:177`) transmet l'entrée entière (`{ ...d, statusLabel: connectorStatusLabel(d), … }`).
- Ma sonde le confirme : une entrée `caldav` injectée par `vi.doMock` est servie avec le libellé qualifié exact (`…/relecture-1/sonde-releve.txt`).
- `ProvidersPage.tsx` affiche `badgeText(statusLabel)`. `badgeText` ne fait que mettre une majuscule : la qualification n'est jamais
  tronquée à l'écran.

## 2. D-CF-1, Q-CF-B et entrée « vérifiée » sans recette [V sauf mention]

- **Aucune entrée n'est vérifiée** :
  - V-1 l'exige entrée par entrée, sur les 13 libellés ;
  - D7 (attribut posé sur `webdav`) le rend rouge, rejoué ;
  - aucun fichier `catalog/<outil>.ts` n'est modifié.
- **« Compte réel »** : jamais dans le libellé qualifié. Mon défaut N12 (libellé qualifié aussi pour `verified`) est rouge sur V-5 (d) ;
  le défaut D3 de la fiche est rouge sur V-2, V-4 (b) et V-5 (c).
- **Q-CF-B** : la recette humaine est exigée pour `file-spreadsheet` et `webdav`, même quand `webdav` relie un fichier CSV. C'est plus
  strict que la lecture de la fiche (« quand le fichier relié est un classeur XLSX ») et c'est sans risque.
  - Mon défaut N7 (recette exigée pour les fichiers locaux au lieu des fichiers Office) est rouge sur V-4 (a).
- **Une entrée ne peut être dite vérifiée sans recette qu'en écrivant l'attribut à la main.** C'est voulu par la fiche : l'attribut
  est posé par la tranche d'exécution, et le code ne peut pas savoir si un numéro d'exécution est réel. V-1 fait office de garde
  aujourd'hui : toute entrée qui reçoit l'attribut le rend rouge.
- **Base « tests du dépôt »** : voir M2. Ma sonde le constate : `file-calendar` (fichier local, pas Office), avec la base « tests du
  dépôt » et sans recette humaine, reçoit « vérifié (tests du dépôt, application assemblée, recette Windows du …) ».

## 3. Fichiers, attribution, contrats

- **Fichiers touchés** (`git diff --name-status`) : `catalog.ts` (M), `tests/unit/connectors-verification.test.ts` (A) et la fiche (M).
  Les deux premiers sont ceux que la fiche attribue à CF-V (« Fichiers attribués » ; registre, `UC39.libelle-verifie`). La fiche est
  dans la zone de la session CF.
- **Interdits non touchés** [V, `git diff --stat` vide] : `docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/chantiers/**`,
  `docs/DECISIONS.md`, `src/core/contracts/**`, les migrations, `src/core/access/catalog.ts`, `tests/unit/access.test.ts`,
  `src/core/providers/status.ts`, `ProvidersPage.tsx`, `package.json`, `catalog/<outil>.ts`.
- **`ProvidersPage.tsx`** : non touché, à juste titre.
  - La fiche ne le demande pas à CF-V (§2.23 : « v13 : `ProvidersPage.tsx` affiche déjà `statusLabel`, il n'est pas modifié »).
  - La table d'ordre de passage du registre (l. 597) dit « `cf-CF-V` n'y touche plus ».
- **Contrat** : `ConnectorCatalogEntry` (`contracts/api/connectors.ts:564`) étend `ConnectorCatalogDescriptor` ; la réponse de
  `connectors.catalog` gagne donc `verification?` sans que le fichier de contrat change.
  - La construction le dit : ligne proposée pour le journal des contrats, dans « Livraisons à intégrer » et dans `construction.md`.
  - Le changement est additif, et il n'existe pas de schéma de sortie qui retirerait le champ.
  - **Aucun contrat n'est changé sans être annoncé.**
- **`lint:overlaps`** : code 0, « aucun chevauchement trouvé », 0 bloquant ; ma sortie est identique à `…/cfv/overlaps-apres-fiche.txt`.
  Parmi les 189 points « à examiner », aucun ne porte sur `src/core/connectors/catalog.ts` ni sur l'essai.
- **P-8 du jour** (21:18 UTC, `…/relecture-1/p8.txt`) : `ls-remote`, puis copie de toutes les branches `claude/*` dans un dépôt nu à moi,
  retiré à la fin.
  - Sept branches ont avancé : `ap` (6), `pil` (5), `sav` (2), `sd` (9), `sec` (24), `stu` (9), `uc08` (13).
  - **Aucune ne touche** `catalog.ts`, `catalog/**`, l'essai, `service.ts`, `contracts/api/connectors.ts`, `status.ts`, ni aucun
    fichier `connectors*` ou `ProvidersPage.tsx`.
  - `recette-windows` n'a aucun ancêtre commun avec la tête : c'est un journal des recettes.
  - `claude/chantier-cf-connecteurs` est à `415815a0` à distance : **rien n'a été poussé**.

## 4. Défauts joués (script `…/cfv/relecture-1/scripts/defauts_r1.py`, dans la sonde)

Pour chaque défaut, le script :
1. écrit le défaut ;
2. lance `npm run typecheck` ;
3. lance Vitest (rapport JSON) sur `connectors-verification.test.ts` et `connectors-policy.test.ts`, plus cinq fichiers voisins pour N11 ;
4. rétablit les fichiers et contrôle le rétablissement octet pour octet.

État sain avant les défauts : 40 sur 40 (`sain.txt`). Sorties : `…/relecture-1/defauts/`, `defauts-journal.txt` (fin : « rétabli et
contrôlé octet pour octet », code 0).

**Rejoués** (défauts nommés) :

| Id | Défaut | Contrôle de types | Cas rouges constatés | Prévu |
|---|---|---|---|---|
| E1 | tête en majuscules (`/^[0-9a-fA-F]{7,40}$/`) | 0 | V-3 (l) | V-3 (l) |
| E2 | tête sans borne haute (`{7,}`) | 0 | V-3 (m) | V-3 (m) |
| E3 | `some` au lieu de `every` sur les e2e | 0 | V-3 (n) | V-3 (n) |
| E4 | `run` sans ancre de début (`/\d+$/`) | 0 | V-3 (o) | V-3 (o) |
| E5 | date de la recette contrôlée pour les seuls fichiers Office | 0 | V-3 (p) | V-3 (p) |
| E7 | état `verified` accepté (seul `designed` refusé) | 0 | V-5 (d) | V-5 (d) |
| D3 | libellé du fournisseur rendu pour un connecteur vérifié | 0 | V-2, V-4 (b), V-5 (c) | idem |
| D7 | attribut posé sur `catalog/webdav.ts` | 0 | V-1 | V-1 |
| D16 | base non comparée au transport | 0 | V-4 (c) | V-4 (c) |
| D21 | attribut rend activable | 0 | V-5 (b) | V-5 (b) |
| D23 | présence de l'attribut non contrôlée | 1 (11 × TS18048 « 'v' is possibly 'undefined' ») | V-1, V-5 (c) | idem |

**Inventés par cette relecture** :

| Id | Défaut | Contrôle de types | Résultat |
|---|---|---|---|
| N1 | e2e sans ancre de fin (`tests/e2e/x.spec.ts.bak` accepté) | 0 | **vert**, 40 sur 40 |
| N2 | e2e sans ancre de début (`../tests/e2e/x.spec.ts` accepté) | 0 | **vert**, 40 sur 40 |
| N3 | nom d'e2e qui admet `/` (`tests/e2e/../../x.spec.ts` accepté) | 0 | **vert**, 40 sur 40 |
| N4 | date sans ancre de fin (`2026-11-02x` accepté, puis affiché dans le libellé) | 0 | **vert**, 40 sur 40 |
| N5 | identifiant vide accepté (`d.id === ''` retiré) | 0 | **vert**, 40 sur 40 |
| N6 | auteur de la recette sans `trim` | 0 | rouge, V-3 (j) |
| N7 | recette exigée pour `transport: 'file'` au lieu d'`OFFICE_FILE_ENTRIES` | 0 | rouge, V-4 (a) |
| N8 | date de la recette humaine affichée à la place de celle de l'exécution | 0 | rouge, V-4 (b) |
| N9 | `run` sans ancre de fin (`/^\d+/`) | 0 | rouge, V-3 (b) |
| N10 | tête affichée à la place du numéro d'exécution | 0 | rouge, V-2, V-4 (b) |
| N11 | `service.ts:177` retire l'attribut avant le libellé (hors des fichiers de CF-V) | 0 | **vert**, 141 sur 141 (avec `connectors-webdav`, `-caldav`, `-mail`, `connectors-source-form`, `connectors-contract`) |
| N12 | libellé qualifié aussi pour l'état `verified` | 0 | rouge, V-5 (d) |

**Chaque cas a au moins un défaut rouge** [V] : mes rejeux, plus les sorties brutes de la construction, relues fichier par fichier
(`…/cfv/defauts/D*.json`, `E*.json`). Par exemple :
- V-3 (a) avec D1, (c) avec D2, (e) avec D11, (g) avec D13, (h) avec D14, (i) avec D15, (k) avec D22 ;
- V-4 (d) avec D17, V-4 (e) avec D18 ;
- V-5 (a) avec D5.

Les 29 prédictions de `defauts-injectes.md` concordent avec ces sorties. **Aucun essai n'est incapable d'échouer.**

## 5. Sonde de robustesse (fichier d'essai temporaire, dans la sonde seulement) [V, `…/relecture-1/sonde-releve.txt`]

- `verification: null` et `humanRecipe: null` lèvent `TypeError` (« Cannot read properties of null »). Comme `connectorCatalog()`
  calcule le libellé de chaque entrée, une telle valeur ferait échouer tout le catalogue. **Ce n'est pas un défaut** : le type le
  refuse, et un fichier `catalog/<id>.ts` passe par `npm run typecheck`. Voir I2.
- **Refusés** : e2e donné en chaîne, `tests/e2e/x.spec.ts.bak`, identifiant vide, `run` numérique, auteur numérique, date `0050-01-01`,
  `webdav` sans recette.
- **Acceptés** : `tests/e2e/..spec.ts` (limite écrite par la construction) et une date future (`2099-12-31`), que la fiche n'interdit pas.
  Voir I3.

## 6. Régressions [V]

| Commande (dans la sonde) | Résultat | Sortie |
|---|---|---|
| `npm run typecheck` | code 0 | `…/relecture-1/typecheck.txt` |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. », code 0 | `boundaries.txt` |
| `npm run lint:overlaps` | « aucun chevauchement trouvé », 0 bloquant, code 0 | `overlaps.txt` |
| essai ciblé + `connectors-policy` | 40 sur 40 | `sain.txt` |
| 50 fichiers `tests/{unit,integration,unit-web}/connectors*` et `providers*` (même liste que la construction), `--maxWorkers=3` | 645 sur 645 | `essais-voisins.txt` |
| `node scripts/build.mjs` | code 0 | `build.txt` |
| `node scripts/run-e2e.mjs providers connectors connectors-webdav connectors-mail connectors-sources` (`TMPDIR` par défaut) | **11 sur 11** : les 7 de la construction, plus `connectors-equipe-bandeau`, `connectors-lignes-signalees`, `connectors-rapprochement` et `providers-meeting-source`, pris par le filtre de préfixe | `e2e.txt` |

## 7. Défauts restants

### M1. Mineur (essai partiel, et affirmation [V] inexacte de la fiche) : cinq propriétés écrites de la forme qu'aucun cas ne voit

**Constat [V, §4].** La fiche dit, au §3.3, point 5 (et le commentaire du type le reprend) : e2e « chacun de la forme
`tests/e2e/<nom>.spec.ts` », date « au format `AAAA-MM-JJ` », « `d.id` chaîne non vide ».

Cinq défauts plausibles laissent les 27 cas verts :
- N1, ancre de fin des e2e ;
- N2, ancre de début des e2e ;
- N3, `/` admise dans le nom d'un e2e ;
- N4, ancre de fin de la date, pour l'exécution comme pour la recette : le libellé afficherait alors « recette Windows du 2026-11-02x » ;
- N5, identifiant vide.

Par analogie, l'ancre de début de la date n'a pas non plus de cas : la date `x2026-11-02` serait acceptée. Je ne l'ai pas jouée [P].

Or la fiche affirme, l. 4091, au paragraphe « Construction » marqué [V] : « **Chaque propriété écrite de la forme a désormais son
cas** (relecture 5, M1, levé) ». Cette phrase est fausse. La relecture 5 avait noté que son propre M1 « ne contredi[sait] pas la
fiche » ; celui-ci la contredit.

**Pourquoi mineur.**
- Le code est juste : les ancres sont présentes, et la sonde du §5 refuse les valeurs correspondantes.
- Le critère (4) du §3.5 (« un défaut nommé par cas et par contrôle ») est rempli, et aucun essai n'est incapable d'échouer.
- L'attribut est écrit à la main par la tranche d'exécution et passe le contrôle de types.
- Aucun de ces écarts ne rend un connecteur activable ni n'affiche « compte réel ».

**Correction attendue (avant l'intégration).** Deux voies, au choix :
- **(a)** Ajouter à V-3 cinq sous-cas, chacun avec le défaut nommé qui le rend rouge (N1 à N5), et rejouer ces défauts :
  - e2e `tests/e2e/connectors.spec.ts.bak` ;
  - e2e `x/tests/e2e/connectors.spec.ts` ;
  - e2e `tests/e2e/../connectors.spec.ts` ;
  - date `2026-11-02x` (et, si on le souhaite, `x2026-11-02`) ;
  - identifiant `''`.
- **(b)** Ramener la phrase de la l. 4091 à ce qui est vérifié : « les six propriétés relevées par la relecture 5 ont leur cas ».

Les fichiers concernés sont l'essai et la fiche, tous deux attribués à CF-V.

### M2. Mineur (traçabilité) : la base « tests du dépôt » d'un fichier local est une lecture [P] de D-CF-1, présentée comme D-CF-1

**Constat [V].** D-CF-1 (`docs/DECISIONS.md:125`) dit : « un connecteur est « vérifié » après un essai contre un serveur simulé, dans
l'application assemblée, avec la recette Windows ».

Le code (l. 77 et 107) qualifie aussi un connecteur à fichier local, qui n'a pas de serveur, avec la base « tests du dépôt ». La sonde
le montre : `file-calendar`, sans recette humaine, reçoit « vérifié (tests du dépôt, application assemblée, recette Windows du …) ».

La fiche le propose bien, dans le bloc [P, v13] du §3.3, point 1, et au §2.23 (« base selon le transport »). Mais :
- `construction.md` (« Limites », l. 43 ; « Décisions et travaux encore ouverts ») ne marque comme lecture [P] que
  `OFFICE_FILE_ENTRIES`, et pas cette base ;
- la ligne proposée pour `docs/STATUS.md` (fiche, l. 5051) écrit « (D-CF-1 = A, Q-CF-B) — « vérifié (serveur simulé ou tests du
  dépôt, … ) » », ce qui attribue la base « tests du dépôt » à la décision du propriétaire ;
- la ligne proposée pour le journal des contrats écrit la même chose sans marque.

Cela va contre la consigne « Sépare dans tes rapports : décision confirmée, hypothèse, proposition » (`CLAUDE.md`).

**Pourquoi mineur.** Aucune entrée ne porte l'attribut. La lecture est raisonnable : `STATUS.md:86` dit déjà « vérifié (Linux) » pour
les fichiers. Rien ne change à l'écran.

**Correction attendue.** Aucun changement du code. Il faut :
- marquer [P] la base « tests du dépôt » dans `construction.md` et dans l'entrée « Livraisons à intégrer » (lignes STATUS et journal) ;
- l'inscrire comme point à confirmer (propriétaire ou coordination, [O]) avant la première exécution qualifiante d'un connecteur à
  fichier local (`file-spreadsheet`, `file-calendar`).

### Informations (sans correction exigée)

- **I1. Chemin servi sans garde (N11).**
  - Constat : si `service.ts:177` passait `{ status, transport }` au lieu de l'entrée entière, aucun essai ne le verrait. Le libellé
    qualifié ne s'afficherait pas, sans erreur.
  - Pourquoi ce n'est pas un défaut de CF-V : ce n'est pas un fichier de CF-V, et le chemin fonctionne aujourd'hui (ma sonde, §1).
  - [P] À la tranche d'exécution de CF-V (critère « libellé qualifié affiché »), ou dès maintenant dans l'essai de CF-V : ajouter un
    cas qui injecte l'attribut par `vi.doMock` et lit `connectorCatalog()`, comme le fait ma sonde.
- **I2. Valeur `null` hors du type.** `verificationComplete` lève une exception sur `verification: null` ou `humanRecipe: null`. Le type
  l'interdit, mais l'essai suppose ailleurs des valeurs hors du type (`loose`, V-3 (a) et (i)).
  - [P] Remplacer `v === undefined` et `h !== undefined` par des tests `== null` rendrait le contrôle total. Coût : deux caractères et
    un sous-cas.
- **I3. Dates futures.** Aucun contrôle « date passée » ; les dates d'essai (2026-11-02, 2026-11-05) sont postérieures au jour de la
  construction. La fiche ne demande rien. [P] À considérer pour le plan de `RECETTE_CONNECTEURS.md`.
- **I4. Descripteurs apportés plus tard** (CF-S, CF-X).
  - [P] Une entrée de catalogue construite à partir d'un descripteur installé ne devra pas pouvoir porter `verification`. Sinon, un
    fichier fourni par un tiers afficherait « vérifié (…) ».
  - Rien n'existe aujourd'hui [V, `grep`] ; à écrire dans ces tranches.
- **I5. Restes de texte dans la fiche.**
  - « Fichiers attribués » (l. 4391) dit encore « CF-V partie code (prête, §3.5) ».
  - Les listes « Chaque contrôle a son défaut » et « Chaque cas a au moins un défaut » (l. 4060-4064) ne citent ni les sous-cas
    (l) à (p) et V-5 (d), ni E1 à E5 et E7. Le paragraphe « Construction » qui suit les complète.
  - Le critère « Terminé » (l. 4097) ne cite que D1 à D23.
  - La table d'ordre de passage du registre cite « fiche v13, l. 3565 et 3623 », numéros d'une version antérieure. Ce texte est à la
    coordination.
- **I6. Ensemble Office futur.** `microsoft-graph` et `google` (conçus) pourront ouvrir des fichiers Office. La tranche qui les rendra
  « testés » devra les ajouter à `OFFICE_FILE_ENTRIES`. V-1 compare la liste exacte, mais n'oblige pas à l'étendre.

## 8. Dépôt principal, arbre et propreté [V, `…/relecture-1/depot-principal-avant-r1.txt`, `depot-principal-apres-r1.txt`]

- **Dépôt principal** :
  - `HEAD` reste à `415815a0`, et `git status` est vide ;
  - aucune écriture dans `node_modules/.vite` ni dans `.vite-temp` depuis le relevé de la construction (20:56:13), ni dans
    `node_modules` (profondeur 4) depuis la création de ma sonde (21:12) ;
  - le seul `results.json` daté de 20:53:23 est antérieur à la création de l'arbre (20:53:41).
  - Une note honnête : mon `git status` de contrôle du dépôt principal (21:25:00) a créé puis retiré son verrou. La date du dossier
    `.git` a donc changé, mais aucun fichier n'a été modifié (`.git/index` est inchangé).
- **Arbre** `wt-cfv` : `HEAD` `30fa9812`, `git status --short` vide, non modifié par cette relecture.
- **Nettoyage** : la sonde `…/cfv/sonde-r1` et le dépôt nu de la P-8 sont retirés.
- **Commits** : titres « cf-CF-V : … » ; aucun n'est poussé (`git branch -r --contains 30fa9812` : vide).
