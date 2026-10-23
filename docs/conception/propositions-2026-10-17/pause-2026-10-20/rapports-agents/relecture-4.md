Verdict : approuvée

# Relecture adverse 4 de CF1a (reprise 3 : code, essais, sécurité), 2026-10-23

**Objet.** Branche locale `cf1a-build` à `1e6f63f7`, dans l'arbre `…/scratchpad/wt-cf1a`. La reprise 3 est le commit
`ec0ea5d3`, sur `a46a5b12` (relu et refusé par la relecture 3). Depuis `ec0ea5d3`, la tête n'ajoute que des fusions de la
coordination : aucune ne touche `src/backend/modules/connectors`, `src/core/connectors` ni les essais des connecteurs. La seule
différence de code est `src/core/access/catalog.ts`, une ligne : libellé « Utilisation de l'IA » (`80250b0c`, AP).

**Le verdict en bref.**
- Il ne reste rien de bloquant ni de majeur.
- Aucun essai incapable d'échouer : chaque essai ajouté ou changé par la reprise 3 devient rouge avec son défaut.
- Aucun essai instable sous la charge réelle : cinq passages sous charge et la suite complète sont verts.
- Trois mineurs restent, à corriger pendant la livraison (étape 3 de `REPRISE.md`) :
  - M1 : l'avertissement de coupure n'est essayé qu'à une première synchronisation ;
  - M2 : R-5 b (pic) dure 2,5 fois plus longtemps et n'a plus de marge face au délai de 20 s quand le processeur est saturé
    artificiellement ;
  - M3 : la fiche et le compte rendu de la reprise 3 ne sont pas à jour.
- Un point ouvert sur REV-DR-11 : le chemin n'existe que dans les essais. Il doit être fermé avant CF1b.

**Où sont les sorties.** Dans la suite, `…/cf1a/` désigne
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/`. Mes sorties sont sous
`…/cf1a/relecture-4/`.

**Où j'ai travaillé.** Dans la copie `…/cf1a/sonde-r4`, créée par `git worktree add --detach` de `HEAD` (`1e6f63f7`).
- Son `node_modules` est un dossier de liens vers `/home/user/project-os-desktop/node_modules`, sans `.vite`. Le cache de
  Vitest est donc resté dans la copie.
- `TMPDIR` vaut `…/cf1a/tmp`.
- La copie est retirée à la fin (voir « Nettoyage »).

**Statut des affirmations.** [V] = vérifié par exécution ou par lecture du code cité ; [P] = déduit, non exécuté ; [O] = ouvert.

---

## 1. Ce que j'ai relu

- `git diff a46a5b12..ec0ea5d3` en entier : 6 fichiers, 122 lignes ajoutées, 44 retirées.
- L'état à `HEAD` de `sources/rest.ts`, `sources/index.ts`, `descriptor.ts` (`recordsOfPage`, `sourceTable`, `canonicalSource`),
  `remote.ts` (`allowedUrl`, `exchangeTyped`, `exchange`) et `paging.ts`.
- Dans `rate-limit.ts` et `descriptor-source.ts` : `descriptors/index.ts`.
- Dans `service.ts` : `sourceContext`, `snapshot`, `testRemote`, `analyseFull` jusqu'à l'empreinte, `applyRemote`, `applyCore`,
  `refusals`.
- Les fichiers `connectors-rest.test.ts` et `connectors-descriptor.test.ts` en entier.
- `relecture-3.md`, `REPRISE.md`, `rapports-agents/defauts-reprise-3/resultats.jsonl` et le journal `…/cf1a/stabilite-reprise-3/`.
- REV-DR-8 à REV-DR-12 de `docs/DECISIONS.md`, `docs/revue/PLAN_REPRISE_2026-10-20.md` (§c et §d), et le §2.24 de la fiche
  (l. 2797 à 2805).

**Le défaut injecté non commité** (`cf1a-defaut-injecte-non-a-appliquer.patch`) :
- je ne l'ai pas appliqué ;
- il est absent de `HEAD` : `grep -c "cfg.spreadsheet.idColumn === ''"` rend 0 dans `service.ts`, et la ligne 758 porte le contrôle
  entier [V] ;
- il est textuellement identique au défaut I5 de la relecture 3, déjà joué rouge sur R-1, « clé et colonnes ».

## 2. Corrections de la relecture 3 : vérification

| Défaut (relecture 3) | Correction de la reprise 3 | Juste ? | Preuve [V] |
|---|---|---|---|
| **1. Majeur.** R-5 b (pic) instable | 40 pages de 1 Mio, budget de 5 × 10 Mio, seuil de 20 Mio, meilleure de trois (forme `r5b-pic-40-pages.diff` de la relecture 3) | Oui pour le **seuil**. La durée est traitée en M2 | 5 passages sous charge et suite complète : verts (§4). « Corps gardés » : pics 40,03 / 39,09 / 40,09 Mio → **rouge**. « Octets gardés » : 40,03 / 39,11 / 42,05 → **rouge** |
| **2. Mineur.** Avertissement dans l'empreinte ; une colonne non reliée faisait refuser | Les deux voies à la fois. (a) `recordsOfPage(d, body, linked)` ne compte que les colonnes reliées. (b) `Analysis.cutWarning` est filtré de `shown.warnings` dans l'empreinte. W7 ajouté à R-3, plus un cas « même forme canonique, avertissement apparu » | Oui. Le filtre est exact, à la chaîne près ; il ne vaut que pour une source (`readSource`). L'empreinte garde `fileSha`, c'est-à-dire la forme canonique des colonnes reliées : une donnée reliée qui change avant la coupure est toujours refusée | W7 : rouge seulement avec les deux voies retirées (K3 : 3 rouges). « Avertissement dans l'empreinte » (filtre retiré) : **rouge**, cas « avertissement de coupure hors de l'empreinte ». « Coupures des colonnes non reliées comptées » (K1) : **rouge** (unitaire et R-5 c : « colonne non reliée coupée : expected 1 to be +0 ») |
| **3. Mineur.** R-6 dépendait de l'horloge réelle | `seen.afterExchange` dans l'enveloppe de l'échange ; `vi.spyOn(Date, 'now')` avancé de 300 ms par échange ; budget de 450 ms ; aucun délai réel ; `mockRestore` dans un `finally` | Oui (forme `r6-horloge.diff` de la relecture 3) | Le cas dure 112 à 171 ms sous charge et 119 ms dans la suite. I2 (contrôle retiré) : **rouge** (« promise resolved … instead of rejecting »). J2 (contrôle après l'échange) : **rouge** (« aucune requête : expected [ { method: 'GET' … } ] ») |
| **4. Mineur.** Compte des coupures essayé à 1 seulement | R-5 c : deux cellules reliées coupées, une par page (tickets 1 et 3, `pages` = 2), « 2 valeur(s) » exigé ; l'unitaire compte 3 | Oui | J1 (« 1 valeur(s) » figé) : **rouge**. Inventé N10 (coupures de la dernière page oubliées) : **rouge** |
| 5. Information : documentation | Non faite : la fiche décrit encore la reprise 2 | — | Voir M3 |

**Rejeu des défauts nommés** [V]. Script : `…/cf1a/relecture-4/scripts/sonder4.py`. Méthode, pour chaque défaut :
- remplacement exact, une seule occurrence exigée ;
- `tsc -p tsconfig.node.json` ;
- fichiers d'essai visés ;
- si tout est vert : les 43 fichiers des connecteurs et des fuites d'accès ;
- puis rétablissement, et `git diff --quiet HEAD` vrai après chaque passage.

Les sorties sont sous `…/cf1a/relecture-4/defauts/` (`<id>.txt` et `resultats.jsonl`) ; le journal est
`…/cf1a/relecture-4/defauts-journal.txt`. Le contrôle de types vaut 0 pour tous.

| Défaut nommé | Résultat |
|---|---|
| « corps gardés » (R5b-corps-gardes) | rouge, R-5 b (pic) |
| « octets gardés » (R5b-octets-gardes) | rouge, R-5 b (pic) |
| W7 « avertissement dans l'empreinte » | rouge, R-3 « avertissement de coupure hors de l'empreinte » |
| « coupures de colonnes non reliées » (K1) | rouge, unitaire et R-5 c |
| forme exacte de la reprise 2 (K3) | rouge, 3 cas (W7, R-3, R-5 c) |
| I2 | rouge, R-6 budget |
| J2 | rouge, R-6 budget |
| J1/W8 | rouge, R-5 c |
| « quota dans l'empreinte » | rouge, R-3 « quota restant qui baisse » |

## 3. Défauts inventés par cette relecture [V]

| Id | Défaut plausible | Résultat |
|---|---|---|
| N1 | coupures comptées par ligne, pas par cellule | rouge (unitaire : « expected 2 to be 3 ») |
| N2 | `readRest` passe toutes les colonnes du descripteur comme reliées | rouge (R-5 c) |
| **N3** | **avertissement de coupure à la première synchronisation seulement** (`if (cutWarning && first)`) | **vert sur les 55 cas, puis sur les 43 fichiers (588 sur 588)** : voir M1 |
| N4 | empreinte d'une source sans aucun avertissement (`warnings: []`) | vert sur les 43 fichiers : sans conséquence aujourd'hui (information I1) |
| N5 | colonnes comptées décalées d'un rang (`descriptorHeaders` au lieu des colonnes) | rouge (unitaire) |
| N6 | **sécurité** : adresse suivante non contrôlée si elle commence par l'adresse configurée (préfixe de texte) | rouge, 4 cas R-4 b (« /api/v4evil/x : expected { ok: true … } ») |
| N7 | **sécurité** : motif d'un refus qui reprend `www-authenticate` | rouge, R-8 « secret masqué » (« not to match /bearer\|authorization/i ») |
| N8 | `<` au lieu de `<=` : une cellule de 10 000 caractères tout juste est coupée | rouge, 3 cas, dont « 10 000 caractères tout juste » |
| N9 | budget d'octets jamais décompté | rouge, R-5 b (50 pages) |
| N10 | coupures de la dernière page non ajoutées | rouge, R-5 c |

**Témoins** [V] : `…/cf1a/relecture-4/temoins/sonde-relecture-r4.test.ts`, posé dans la copie puis retiré. Sortie sur le code livré :
`…/cf1a/relecture-4/temoins-code-livre.txt`, 3 sur 3.
- **T1** : une synchronisation appliquée sans coupure, puis une cellule reliée de 12 000 caractères. À l'analyse suivante
  (`first` faux), l'avertissement « 1 valeur(s) » doit paraître. Résultat : vert sur le code livré, **rouge avec N3**
  (`…/cf1a/relecture-4/defauts/N3-temoin-T1.txt`).
- **T2 et T3** : constats sur REV-DR-11, voir le §6.

## 4. Stabilité [V]

Script : `…/cf1a/relecture-4/scripts/stabilite.sh` ; journal : `…/cf1a/relecture-4/stabilite/journal.txt`.

Chaque passage lance deux Vitest en même temps, comme « D-charge » de la relecture 3 :
- les 43 fichiers `tests/**/connectors*.test.ts` et `tests/**/acces-fuites*.test.ts`, avec `--maxWorkers=3` ;
- `connectors-rest.test.ts`, en verbeux.

Les 43 fichiers sont les 41 de la relecture 3, plus `tests/unit/connectors.test.ts` et `tests/integration/connectors.test.ts`.

| Passage | 43 fichiers | `connectors-rest` en même temps | Pics de R-5 b (Mio) | Durée de R-5 b (pic) |
|---|---|---|---|---|
| 1 | 588 sur 588 | 55 sur 55 | 7,92 ; 5,04 ; 8,09 | 7 262 ms |
| 2 | 588 sur 588 | 55 sur 55 | 8,01 ; 2,12 ; 5,09 | 6 380 ms |
| 3 | 588 sur 588 | 55 sur 55 | 8,02 ; 8,05 ; 8,07 | 6 014 ms |
| 4 | 588 sur 588 | 55 sur 55 | 7,92 ; 8,08 ; 5,08 | 7 198 ms |
| 5 | 588 sur 588 | 55 sur 55 | 7,97 ; 8,02 ; 8,08 | 6 646 ms |

Sur ces cinq passages :
- la meilleure mesure vaut au plus 8,02 Mio, pour un seuil de 20 ; la mesure isolée la plus haute vaut 8,09 Mio ;
- les deux défauts nommés montent de 39 à 42 Mio ;
- la marge est donc d'au moins 2 fois de part et d'autre du seuil.

**Suite Vitest complète**, lancée une fois dans la copie (`npx vitest run`) :
- 5 618 réussis, 8 échecs, 5 échecs attendus, 141 ignorés, sur 525 fichiers ;
- les 8 échecs sont **les mêmes 8** que ceux de l'environnement relevés à la base `4cd5738a` (`…/cf1a/echecs-env-a-la-base.txt`) :
  lecteur OneNote facultatif absent (`documents-one` 4, `formats-pieces` 2), Chromium (1), `formats-matrix` (1) ;
- aucun échec ne touche aux connecteurs ;
- R-5 b (pic) : vert en 5 383 ms ; R-5 b (50 pages) : 889 ms ; R-6 budget : 119 ms.

Sorties : `…/cf1a/relecture-4/suite-complete.txt` et `suite-complete.json`.

**Processeur saturé artificiellement** (`…/cf1a/relecture-4/stabilite/sature-journal.txt`) : voir M2.

## 5. Défauts restants

### M1. Mineur (essai partiel) : l'avertissement de coupure n'est essayé qu'à une première synchronisation

**Constat [V].** Tous les cas qui exigent l'avertissement analysent une connexion jamais appliquée, donc `first` est vrai :
- R-5 c, analyses `exact`, `unlinked` et `a` ;
- R-3, analyse `b` du cas « hors de l'empreinte ».

Le défaut N3 (`if (cutWarning && first) warnings.push(cutWarning)`) est donc invisible : 588 sur 588. Une source déjà
synchronisée couperait alors en silence à chaque analyse suivante, et c'est ce que le défaut 7 de la relecture 2 interdisait.

**Correction attendue.** Ajouter T1 à R-5 c ou à R-3 : appliquer une première synchronisation, faire passer une cellule reliée
au-delà de 10 000 caractères, puis exiger « 1 valeur(s) » à l'analyse suivante. Nommer et jouer le défaut N3, qui devient rouge
avec T1 (preuve ci-dessus).

### M2. Mineur (marge de durée) : R-5 b (pic) n'a plus de marge sous saturation artificielle

**Constat [V].** Passer de 16 à 40 pages multiplie la durée du cas par environ 2,5 : de 3,5 s dans les passages de la reprise 3 à
6 à 7,3 s dans les miens sous charge, et 5,4 s dans la suite complète. Le délai d'essai est de 20 s (`DELAIS.test`, profil normal).

| Charge | Durée du cas | Résultat | Sortie |
|---|---|---|---|
| 8 boucles `node -e 'for(;;){}'` sur 4 cœurs | 17 353 ; 19 000 ; 19 605 ms | vert, mais à moins de 3 s du délai | `sature-node8-*.txt` |
| 12 boucles `node` | 3 passages sur 3 | rouge : « Test timed out in 20000ms » | `sature-node12-*.txt` |
| 12 boucles `bash` | 4 passages sur 4 | rouge, même délai | `sature-*.txt` |

Dans ces rouges, le seuil de mémoire n'est jamais en cause : c'est le délai d'essai. Les sorties sont sous
`…/cf1a/relecture-4/stabilite/`.

La relecture 3 avait vu ce même cas vert sous 12 boucles `node`, en 15,8 s : la marge annoncée était déjà faible et, sur cette
machine, elle a disparu.

**Pourquoi mineur, et non « instable ».**
- Sous toutes les charges réelles mesurées, le cas est vert : 5 passages sur 5, plus la suite complète, avec au moins 2,7 fois de
  marge sur le délai.
- Les rouges ne viennent qu'avec 2 à 3 fois plus de processus actifs que de cœurs.
- La recette Windows multiplie le délai par 6 (`ECHELLE_LENT`).

Le risque reste un `npm run verify` rouge sur un poste local très chargé [P].

**Correction proposée, vérifiée [V].** Fichier : `…/cf1a/relecture-4/proposition/r5b-arret-premiere-mesure.diff`.
- Principe : s'arrêter à la première mesure sous le seuil (`if (peak < 20 * MIB) break;`).
- L'assertion est la même, puisque « la meilleure de trois sous le seuil » équivaut à « l'une des trois sous le seuil ».
- Sur le code sain, le cas ne fait alors qu'une lecture ; un défaut est toujours mesuré trois fois.

| Passage | Durée | Pics (Mio) | Résultat |
|---|---|---|---|
| Seul | 1 826 ; 2 099 ms | — | vert |
| 12 boucles `node` | 11 525 à 12 765 ms | 6,41 à 6,45 | vert |
| « corps gardés » | — | 41,45 ; 39,14 ; 39,12 | rouge |
| « octets gardés » | — | 41,46 ; 39,16 ; 40,13 | rouge |

Sorties : `…/cf1a/relecture-4/proposition/P-*.txt` et `P-journal.jsonl`.

Autre voie : donner au cas un délai explicite (`it(…, 60_000)`), puisqu'il mesure de la mémoire et non une durée.

### M3. Mineur (documentation, prévu à l'étape 3 de `REPRISE.md`) : la fiche et le compte rendu de la reprise 3 manquent

**Constat [V, lecture].** La fiche décrit encore la reprise 2 :
- §2.3, « Bornes mémoire », l. 1259 à 1262 : coupure comptée sur toutes les colonnes et avertissement sans réserve d'empreinte ;
- §3.2, ligne R-5 b (l. 3205) : « 16 pages de 1 Mio sous 6 Mio », pic de 14 Mio pour le défaut ;
- §3.2, ligne R-5 c (l. 3206) : `cut` = 1 ;
- l'entrée de CF1a dans « Livraisons à intégrer » : 41 fichiers, 508 essais, 132 verts dans les 7 fichiers.

`rapports-agents/reprise-3.md` n'existe pas : l'agent a été interrompu.

**Correction attendue, avec la livraison.**
1. Dans la fiche :
   - mettre à jour les lignes ci-dessus ;
   - ajouter W7, le cas « hors de l'empreinte », T1 (M1) et les défauts K1, K2, K3, N3 ;
   - écrire les comptes de cette relecture : 43 fichiers, 588 essais, 55 cas dans `connectors-rest`.
2. Dans les limites :
   - la marge de durée de R-5 b (M2, ou sa correction) ;
   - la limite déjà écrite (une différence au-delà de 10 000 caractères n'est pas vue, et une coupure qui seule change n'est pas
     un conflit, voir le cas R-3 ajouté).
3. Dans `defauts-injectes.md` : les défauts de la reprise 3 et ceux-ci.

## 6. Cohérence avec REV-DR-11 [V]

Rappel. REV-DR-11 : « ligne « Importer et connecteurs », règle par domaine ; fermée par défaut sauf Administrateur et
Responsable ; rien créé dans un domaine qu'on ne voit pas en entier ». REV-DR-12 (f) : connexions réservées à l'administrateur.

**Dans le produit, CF1a n'ouvre aucun chemin qui contredise REV-DR-11 [V].**
- `PROVIDED_DESCRIPTORS = []` (`src/core/connectors/descriptors/index.ts:10`).
- Aucune entrée de `src/core/connectors/catalog/*.ts` ne porte de `descriptor` (`grep` vide).
- Le contexte d'usage par défaut (`usageContextFor`) ne rend donc aucun descripteur, et toute source est refusée partout :
  `connectors-usage-guard.test.ts`, « source REST refusée », et « connexion `rest` rangée : refusée partout, 0 requête », verts
  dans mes 5 passages.
- Les droits des méthodes `connectors.*` sont inchangés.
- Les commits de CF1a (`4cd5738a..ec0ea5d3`) ne touchent ni `src/core/access/catalog.ts`, ni `src/core/contracts`, ni
  `src/backend/db`, ni `docs/CONTRACTS.md`, ni `docs/STATUS.md`, ni `docs/DECISIONS.md`, ni `docs/chantiers`, ni `package.json`
  (`git diff --stat` vide).

**Mais le moteur, une fois une entrée activable, contredirait REV-DR-11 [V, constat].** Témoin T2, avec l'entrée d'essai injectée
comme dans `connectors-rest.test.ts` :
- Coline lit un seul objet du projet ; elle a `items.create`, `items.update` et le groupe « Connecteurs » ;
- elle lance l'analyse puis l'application d'une source créée par l'administratrice ;
- **3 objets sont créés**, dans un projet dont elle ne voit pas l'objet « Objet caché ».

Le témoin T3 montre la même chose avec un tableur local (2 objets créés) : c'est **le chemin d'avant CF1a**. La source réutilise les
écritures du noyau (`refusals`, `authorizeServiceWrite`) sans y ajouter de règle, et l'import a sa propre garde (`partialAccount`,
`imports/service.ts:515`), absente des connecteurs. Ce n'est donc pas un défaut introduit par CF1a.

**Point ouvert [O], à inscrire à la fiche (étape 3 de `REPRISE.md` : « REV-DR-11 dans la fiche »).** `PLAN_REPRISE` (§c) attribue
à CF « REV-DR-11 et UC08-RO-IMPORT côté connecteurs ». Il faut :
1. faire de cette règle une **précondition de CF1b**, c'est-à-dire de la première entrée activable : aucune entrée de source ne
   devient activable avant que la création par un connecteur soit refusée à un compte qui ne voit pas tout le domaine ;
2. transformer T2 en essai, avec la création refusée et le même motif que l'import ;
3. réviser le §2.24 de la fiche (l. 2797 à 2805), qui cite encore D-UC08-2 et Q-PART, remplacées par REV-DR-9 et REV-DR-11.

Pour le tableur existant (T3), la décision revient à la coordination : même règle, autre tranche de CF.

## 7. Sécurité [V]

- **`GET` seulement.**
  - `readRest` et `probeRest` n'appellent que `exchange(…, 'GET', …)`, et la reprise 3 ne touche aucun échange.
  - R-1 (`['GET', 'GET', 'GET', 'GET']`), R-2 (« jamais `PROPFIND` ») et R-8 (`run` : `Set(['GET'])`) sont verts dans tous mes
    passages.
  - Les écritures `PATCH`, `PUT`, `POST` et `DELETE` ne sont jamais reprises (R-7 b, 4 cas verts).
- **Adresses contrôlées avant l'envoi.**
  - `exchangeTyped` refuse avant tout appel une autre origine, un identifiant dans l'adresse ou un chemin hors de la base
    (limite de segment, après résolution de `..` et `%2e%2e`).
  - La première page (`resourceUrl`, différente de `remote.url`) passe aussi par ce contrôle.
  - `snapshot` refait `remoteProblems` avant la lecture.
  - N6 est rouge sur 4 cas.
- **Secret jamais repris.**
  - Le nouvel avertissement ne porte qu'un compte et la constante 10 000.
  - `statusProblem` ne reprend ni corps ni en-tête ; `snapshot` et `testRemote` passent par `scrub`.
  - N7 est rouge (R-8).
  - Les en-têtes fixes d'un descripteur ne peuvent pas remplacer l'authentification : `Authorization`, `Cookie`,
    `Proxy-Authorization` et `Host` sont refusés par le schéma (R-10, verts).
- **Règle d'usage.**
  - `assertUsable` est refait avant toute lecture, toute analyse, toute application et tout test.
  - La lecture emploie le descripteur que la règle a jugé (`sourceContext`, `this.usage`).
  - La reprise 3 n'y touche pas.
- **Aucune entrée activable hors essais** : voir le §6.
  - Le contexte d'essai est injecté par `useGuardEnvironment({ usage })`, et les `vi.mock` restent dans leurs fichiers
    (`pool: 'forks'`).
  - L'e2e R-12 (« aucun choix « Depuis un outil » ») n'a pas été rejoué ici.
- **Horloge d'essai** (R-6). `vi.spyOn(Date, 'now')` est rétabli dans un `finally`. Pendant le cas, `lastExchange` reçoit une
  date d'essai de 600 ms en avance. Effet seulement sur l'éligibilité à la reprise unique d'un `GET` coupé, sans conséquence pour
  les cas suivants (R-7 a un serveur neuf par cas) [V, lecture].

## 8. Informations

- **I1.** Le défaut N4 (empreinte d'une source sans avertissements) n'est vu par aucun essai.
  - Pour une source, les avertissements de niveau synchronisation sont la phrase fixe « Source entrante… », « Première
    synchronisation… » (tiré de `first`, dans l'empreinte), ceux du plan (tirés des lignes, dans l'empreinte) et la coupure
    (exclue à dessein).
  - N4 est donc sans effet aujourd'hui [P].
  - Aucune correction demandée. À reconsidérer si un avertissement de source vient un jour de données hors de l'empreinte.
- **I2.** L'heure d'écriture de `/home/user/project-os-desktop/node_modules/.vite/vitest/da39a3ee…/results.json` est
  `2026-10-20 16:29:13`.
  - C'est une écriture de Vitest lancé dans `wt-cf1a`, dont `node_modules` est un **lien** vers le dépôt principal, sans doute par
    l'agent de la reprise 3 [P].
  - Le fichier n'est pas suivi et `git status` reste vide, mais c'est une écriture dans le dépôt principal.
  - Recommandation : lancer Vitest seulement dans une copie dont `node_modules` est un dossier de liens, comme les relectures 3 et
    4. Je n'ai rien changé à ce fichier (même heure avant et après).
  - **Écart de ma part, à corriger dans la méthode.** Mon dossier de liens excluait `.vite`, mais **pas `.vite-temp`**.
    - Vite écrit dans ce dossier les fichiers temporaires de chargement de `vitest.config.mts`, puis les efface. Ces écritures ont
      donc traversé le lien jusqu'à `/home/user/project-os-desktop/node_modules/.vite-temp/`.
    - Le dossier existait déjà : il était compté dans les 297 entrées au départ.
    - Il est vide à la fin, mais sa date est devenue `2026-10-23 14:52:42`.
    - Rien d'autre n'a changé : 297 entrées dans `node_modules`, `git status` du dépôt principal vide.
    - Une prochaine copie doit exclure `.vite` **et** `.vite-temp` des liens.
- **I3.** L'affirmation « `Retry-After: 5`, durée < 1 500 ms » (R-6) est inchangée ; l'information de la relecture 3 tient.

## 9. Vérifications exécutées

Toutes tournent dans `…/cf1a/sonde-r4`, à `1e6f63f7`.

| Commande | Résultat | Sortie |
|---|---|---|
| `npm run typecheck` | code 0 | `…/cf1a/relecture-4/typecheck.txt` |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. », code 0 | `…/cf1a/relecture-4/boundaries.txt` |
| `npm run lint:overlaps` | « aucun chevauchement trouvé », code 0 | `…/cf1a/relecture-4/overlaps.txt` |
| 43 fichiers des connecteurs et des fuites d'accès, 5 passages, `--maxWorkers=3`, avec `connectors-rest` en même temps | 5 fois 588 sur 588 ; 5 fois 55 sur 55 | `…/cf1a/relecture-4/stabilite/` |
| Suite Vitest complète | 5 618 réussis ; 8 échecs, tous ceux de l'environnement de la base | `…/cf1a/relecture-4/suite-complete.txt` |
| 19 défauts (9 nommés, 10 inventés) | 17 rouges ; N3 vert (M1) ; N4 vert (I1) | `…/cf1a/relecture-4/defauts/` |
| Témoins T1 à T3 | 3 sur 3 sur le code livré ; T1 rouge avec N3 | `…/cf1a/relecture-4/temoins-code-livre.txt` |
| R-5 b sous saturation, puis la proposition de M2 | voir M2 | `…/cf1a/relecture-4/stabilite/sature-*`, `…/cf1a/relecture-4/proposition/` |

Les scripts sont sous `…/cf1a/relecture-4/scripts/` : `stabilite.sh`, `sature.sh`, `sature-node.sh`, `sonder4.py` et
`proposition-r5b.py`.

**Non vérifié [O].**
- Les e2e, dont R-12 (`connectors-sources`) : la reprise 3 ne touche ni l'interface ni les specs.
- `npm run verify` complet.
- Le comportement sous Windows.

## 10. Ce qu'il faut pour livrer

Ces points relèvent de l'étape 3 de `REPRISE.md`. Aucun n'est une condition de cette approbation du code.

1. M1 : ajouter T1, puis nommer et jouer N3.
2. M2 : appliquer `r5b-arret-premiere-mesure.diff`, ou donner au cas un délai explicite, puis rejouer les deux défauts nommés.
3. M3 : mettre à jour la fiche, `defauts-injectes.md` et l'entrée « Livraisons à intégrer » ; écrire le compte rendu de la
   reprise 3.
4. Le §6 : inscrire REV-DR-11 comme précondition de CF1b, avec l'essai tiré de T2, et réviser le §2.24.
5. Rejouer `typecheck`, `lint:boundaries`, `lint:overlaps`, les e2e (`connectors-sources`, `connectors`, `connectors-webdav`,
   `providers`) et la suite complète, sans appliquer le `.patch` du défaut injecté.

## 11. Nettoyage [V]

- La copie `…/cf1a/sonde-r4` est retirée :
  - les 296 liens de son `node_modules` et son cache `.vite` local sont supprimés ;
  - `git worktree remove --force`, puis `git worktree prune`.
- `git worktree list` ne montre plus que le dépôt principal et `wt-cf1a`, tous deux à `1e6f63f7`.
- Le fichier de témoins a été retiré de la copie avant la suite complète. Chaque défaut a été rétabli, et
  `git diff --quiet HEAD` était vrai après chacun.
- **`git -C …/scratchpad/wt-cf1a status` est vide** (0 ligne), à `1e6f63f7`. Je n'y ai fait aucune modification ni aucun commit,
  et je n'y ai lancé aucun Vitest.
- `/home/user/project-os-desktop` :
  - `git status` est vide ;
  - `node_modules` compte toujours 297 entrées ;
  - `results.json` garde sa date de 2026-10-20 16:29 ;
  - seule la date du dossier vide `node_modules/.vite-temp` a changé (I2).
- Aucun processus restant : boucles actives arrêtées, aucun Vitest en cours.
- Rien n'a été poussé.
