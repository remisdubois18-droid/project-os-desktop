# Vérification ciblée de levée : relance produit LM4 du chantier M

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-30.** La vérification a été faite de 09:43Z à 10:02Z environ ; c'est la date réelle, alors que le modèle de rapport indiquait 2026-09-29. Tout s'est fait en lecture seule sur le dépôt principal : aucun commit, aucun push, aucun checkout, aucune écriture dans ses fichiers. Écritures dans `.git` : un `git fetch origin` (références distantes seulement), puis l'ajout et le retrait du worktree jetable `$SP/lev6-M` (`git worktree remove --force`, puis `git worktree prune`). Retrait vérifié, et `git status` du dépôt principal est vide.

**Têtes vérifiées**
- **Branche du chantier** `origin/claude/chantier-m-fournisseurs` : `e458761` au début et à la fin (`git ls-remote` à 10:01Z). Base commune avec l'assemblage : `95d065a`. Trois commits non intégrés :
  - `f9faa76` (23:52:01Z) : produit (LM4-1 à LM4-5, écran « Fournisseurs ») et trousse Windows (TW2-1 à TW2-10) ;
  - `474e4d8` (23:52:17Z) : fiche seule (M-8 désigne `f9faa76`) ;
  - `e458761` (23:58:26Z) : fiche seule (vérification consignée).
- **Assemblage** `origin/claude/cool-curie-c6snmd` : `9124e7f` (2026-09-30T08:02:14Z) au début et à la fin.
- **Fusion à blanc** : `9124e7f` + `e458761` donne `6f4a785`, sans conflit, 12 fichiers :
  - produit : `recordings/service.ts`, `api/recordings.ts`, `providers/catalog.ts`, `ProvidersPage.tsx`, `tests/integration/recordings.test.ts`, fiche M ;
  - trousse : 6 fichiers sous `tests/fixtures/recordings/stt-eval/**`.
- **Migrations** : aucune nouvelle, aucune modifiée ; rien à figer.
- **Trousse, non revue ici** (elle a un autre relecteur). Elle ne touche pas au produit [V] :
  - ses 6 fichiers sont tous sous `tests/fixtures/recordings/stt-eval/**` (`.py`, `.md`) ;
  - rien dans `src/`, `scripts/`, `package.json` ni dans la configuration de vitest ou de Playwright ne cite `stt-eval` (`grep`) ;
  - l'installateur n'emballe que `dist/**` (`electron-builder.yml`, `files:`) ;
  - vitest ne lit que des `*.test.ts`.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `git fetch origin` ; `git log` ; `git show --stat` des 3 commits | dépôt principal (lecture) | `f9faa76` : 12 fichiers. `474e4d8` et `e458761` : `docs/chantiers/M-fournisseurs.md` seul. |
| `git worktree add --detach $SP/lev6-M 9124e7f`, lien `node_modules`, `git merge --no-edit origin/claude/chantier-m-fournisseurs` | `lev6-M` | fusion `6f4a785`, aucun conflit |
| Comparaison des fichiers modifiés avec la fiche M (« Fichiers attribués », l. 152-166) et le registre (UC30, UC31) | `lev6-M` | Les 12 fichiers sont tous attribués à M : `src/core/providers/**`, `src/renderer/features/providers/**`, `src/core/contracts/api/recordings.ts`, `src/backend/modules/recordings/**`, `tests/integration/recordings*.test.ts`, `tests/fixtures/recordings/**`, fiche. Aucun fichier d'un autre responsable. |
| `node scripts/controle/check-overlaps.mjs --chantier M` | `lev6-M` | assemblage `9124e7f` ; M `e458761`, base `95d065a`, 3 commits ; bloquants 0, à examiner 0 ; « **Verdict : aucun chevauchement trouvé** » |
| `npm run typecheck` ; `npm run lint:boundaries` | `lev6-M` | `exit=0` ; « Frontières d'architecture : conformes » |
| `npx vitest run` sur 12 fichiers :<br>- `tests/integration/{recordings,access-recordings,capture-precablage,providers-access,providers-loopback,providers-simulated,providers}.test.ts` ;<br>- `tests/unit/{capture-declarations,media-gate,migrations-frozen,providers,recordings}.test.ts` | `lev6-M` | **12 fichiers réussis ; 216 tests réussis, 1 ignoré** ; `exit=0` |
| `npx vitest run tests/integration/recordings.test.ts --reporter=verbose` | `lev6-M` | **68 réussis** (62 à la revue précédente : un test retiré, sept ajoutés). Nouveaux :<br>- LM4-1 (V1), (V1b), (V2), (V2b) ;<br>- LM4-2 (V8b), (V11) ;<br>- LM4-3. |
| `npx vitest run tests/integration/zz-lev6-M-essais.test.ts` (11 essais du relecteur, W1 à W11) | `lev6-M` | **11 réussis** (relevés plus bas) |
| `npx vitest run tests/integration/zz-lev5-M-anciens.test.ts` (18 essais V1 à V13 de la revue précédente, rejoués sans changement) | `lev6-M` | **17 réussis, 1 échec attendu** : V7, qui prouvait l'absence de borne. Il échoue désormais : « Capture en pause : morceau refusé (reçu plus de 5 s après la pause) ». |
| `node scripts/build.mjs`, puis `node scripts/run-e2e.mjs tests/e2e/zz-lev6-M.spec.ts tests/e2e/recordings.spec.ts:148` | `lev6-M` | build `exit=0` ; **2 réussis** : le parcours de capture du chantier (27,0 s) et l'essai e2e du relecteur (27,5 s) |
| `python3 $SP/lev6-M-mutations.py` : 17 mutations, chacune suivie des tests du chantier (R), puis des essais du relecteur (E), puis d'un `git checkout` | `lev6-M` | **R : 13 détectées sur 17. R ou E : 15 sur 17.** Les deux mutations non détectées (L4, L6) sont équivalentes. `git status` propre après chacune. |
| `git blame --line-porcelain` de la fiche (branche M), puis `$SP/lev5-M-ts.py` (heure écrite comparée à l'heure du commit) | dépôt principal (lecture) | **aucune** heure postérieure à son commit |
| Journal de la coordination `$SP/mc6-verify.log` (terminé à 09:42Z, assemblage `wt-mc6` `50ac077`) | lecture du journal seul | **`exit=1`**, le journal s'arrête après vitest :<br>- frontières conformes ; chevauchements : 0 (mode statique) ;<br>- vitest : 151 fichiers réussis, 4 échoués, 1 ignoré ; **1 864 tests réussis, 4 échoués, 7 ignorés** ;<br>- les 4 échecs sont des « Hook timed out in 10000ms » dans `beforeEach` de `formats-classeurs`, `proposals-kinds`, `documents-export-vues` et `risks` ; aucun fichier de M n'en fait partie ;<br>- e2e : non lancé. |
| `git worktree remove --force $SP/lev6-M`, puis `git worktree prune` | dépôt principal | worktree retiré ; `git status` vide |

Pièces conservées :
- essais : `$SP/essais-mc6-M.test.ts.txt` (essais d'intégration W1 à W11, puis l'essai e2e en commentaire ; jamais versionnés) ;
- mutations : `$SP/lev6-M-mutations.py`, journaux et `resultats.json` dans `$SP/lev6-M-mut/` ;
- autres journaux : `$SP/lev6-M-{overlaps,typecheck,bound,vitest,essais,essais-anciens,build,e2e,mutations}.log`, `$SP/lev6-M-blame.txt`.

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LM4-1 (test déterministe après la lecture de l'accord ; cas de la reprise) | **levé** | **Démarrage [V]**<br>- Méthode : `avantTransaction(remplace)` (`recordings.test.ts`) remplace `session.tx`. Le crochet est armé au retour de `meetings.get` et inscrit le changement juste avant la première transaction, donc après la lecture de l'accord (`service.ts:665`).<br>- Le message « a changé pendant le démarrage » n'existe que dans la relecture (`service.ts:682-684`) : c'est donc bien elle qui est atteinte.<br>- Vérifiés : trace `discarded` « non démarrée » (une seule), aucune trace `started`, micro désarmé (`allows` faux), aucune capture ni aucun fichier.<br>**Reprise [V]** : essai W1. La première transaction de `recoverCapture` s'ouvre alors que le `.webm` est déjà publié et que le partiel a disparu : le crochet de V2 et V2b atteint la relecture (`:879`) et non le premier contrôle. Le statut `discarded` exigé par le test l'atteste aussi : le premier contrôle ne l'écrit pas.<br>**Mutations** : A1 détectée par N6, V1 et V1b (deux tests déterministes désormais) ; B1 par N12, V2 et V2b. |
| LM4-2 (V1, V1b, V2, V2b, V8b, V11 repris) | **levé** | [V] Les six essais sont repris dans `recordings.test.ts`.<br>[V] Les mutations A2, A5, B3, C3 et D1, non détectées à la revue précédente, sont **toutes détectées** par les tests du chantier (tableau des mutations). D1 est rejouée à l'identique (vraie fusion des deux `try`, `index.ts:54-75`). |
| LM4-3 (fenêtre courte pour un morceau reçu en pause, ou contrat ajusté ; test) | **levé** | **Code [V]** : `CAPTURE_LATE_MS = 5_000` (`service.ts:133`). L'heure de la pause est gardée en mémoire (`pausedAt`, `:751`) et effacée à la reprise (`:769`). En pause, refus `VALIDATION` au-delà de 5 s ou sans heure connue (`:724-729`).<br>**Ordre des contrôles** : accord relu d'abord (`:719`), puis renvoi ignoré, puis fenêtre. Le micro n'est armé que si la capture est active (`:739`) : la fenêtre ne réarme jamais.<br>**Contrat ajusté** (`api/recordings.ts:160-165`) : « dans les 5 s qui suivent la pause ; refusé au-delà (la capture reste en pause) ».<br>**Test du chantier** : 4 s accepté, 6 s et 1 h refusés, micro jamais armé, nouvelle fenêtre après une reprise.<br>**Essais du relecteur [V]**<br>- W2 : 5,000 s accepté, 5,001 s refusé. Après le refus : aucun octet écrit sur le disque, aucun morceau compté, capture en pause, `armed` nul. Le numéro refusé est accepté après la reprise.<br>- W3 : un renvoi hors fenêtre est ignoré sans écriture.<br>- W4 et W5 : après un retrait ou un accord remplacé pendant la pause, un morceau reçu une heure plus tard termine la capture (`discarded`, rien gardé). R-31 passe avant la fenêtre.<br>- W8 : la fenêtre est propre à chaque capture.<br>- W10 : après une réouverture, la capture est interrompue et tout morceau est refusé.<br>- L'ancien essai V7 échoue désormais (borne en place).<br>**e2e du relecteur [V]** : panneau réel, source simulée. Une pause de 7 s suivie de « Arrêter et conserver » donne une capture `finished` et aucune alerte ; même résultat pour une pause de 7 s, puis une reprise, puis un arrêt. La livraison de `recorder.stop()` depuis la pause fait **0 octet** et n'est donc pas envoyée. |
| LM4-4 (heures de réception) | **levé** | [V] Lignes 774 et 926 de la fiche : « heure nominale de la livraison : 09:50Z ; entrée écrite à 09:49Z, commit `98c46ee` » et « 12:45Z ; entrée écrite à 12:34Z, commit `f541723` ».<br>[V] `git blame` : aucune heure de la fiche n'est postérieure à son commit. |
| LM4-5 (fichiers et limites) | **levé** | [V] La relance précédente a désormais sa liste de fichiers et ses limites (fiche, « ajouté par LM4-5 »). La liste est conforme au `--stat` relevé à la revue précédente.<br>[V] La relance actuelle a aussi les siennes : fichiers conformes au `git diff --stat` ; limites : micro réel et Windows, heure du poste, retrait pendant la capture en cours sans e2e. |
| LM4-6 (libellé `open_failed`) | **levé** (par la coordination) | [V] `JournalPage.tsx:78` : « Traitement à l'ouverture non fait » (commit `03501ad`). |
| Écran « Fournisseurs » (demande de la livraison, R-34) | **fait** | [V] Page (`ProvidersPage.tsx:224-225`) : « Le moteur local n'est pas encore disponible : une évaluation des candidats est en cours (…) ; aucun n'est choisi à ce jour ».<br>[V] Catalogue (`catalog.ts:229`) : « Évaluation des moteurs locaux en cours (…) ; aucun n'est choisi : conçu, jamais activable ».<br>[V] `status: 'designed'` et `evidence: null` sont inchangés. `grep` de `src/` : aucun texte ne présente un moteur local comme choisi ou disponible, et aucun nom de moteur n'apparaît dans le produit (essai W11).<br>[V] « Conçu » et non activable restent testés (`tests/unit/providers.test.ts:54`, `tests/integration/providers.test.ts:69-71`, `tests/e2e/providers.spec.ts:48-49`). |

**Changement des contrats partagés [V]**
- **`api/recordings.ts`** : seul le commentaire JSDoc de `recordings.appendCapture` change (3 lignes). Le schéma zod, les types et les signatures sont inchangés.
  - Le comportement est **restreint**, pas additif : au-delà de 5 s, un morceau en pause est refusé.
  - Son seul client est le panneau de M (`MeetingRecordingPanel.tsx`). Hors de M, seul `src/core/access/catalog.ts` cite la méthode (règle d'accès), sans changement.
- **`catalog.ts`** : un commentaire et la chaîne `compatibility` de `transcription-local`. Aucun type, statut ou champ ne change. Les tests `providers*` sont réussis.
- **Effet sur les autres modules** : aucun.

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LM5-1 | information | **La fenêtre borne le temps, pas la quantité.**<br>[V] Essai W6 : 40 morceaux de 1 Mio acceptés en 4 s de pause (41 943 140 o), capture en pause, `armed` nul.<br>R-31 n'est pas enfreint : l'accord est relu à chaque morceau, le micro reste désarmé et l'écran coupe les pistes. Le contrat (« dans les 5 s ») est exact. | Facultatif : n'accepter qu'un ou deux morceaux après la pause, ou l'écrire dans le contrat (« tout morceau reçu dans les 5 s »). |
| LM5-2 | information | **Fenêtre mesurée avec l'horloge du poste.**<br>[V] Essai W7 : horloge reculée d'une heure pendant la pause, morceau accepté (écart négatif). M l'a écrit dans ses limites. | Refuser aussi un écart négatif, ou mesurer l'écart avec une horloge monotone (en plus de l'horloge injectable des tests). |
| LM5-3 | information | **`pausedAt` n'est pas effacée à l'arrêt, à l'abandon ni au retrait.**<br>[V] Essai W9 : l'entrée reste présente dans les trois cas.<br>Aucun effet fonctionnel : identifiants uniques, entrée lue seulement en pause, table perdue à la fermeture de l'espace.<br>Les mutations L4 (entrée non effacée à la reprise) et L6 (heure absente = acceptée) sont équivalentes ou visent un chemin inatteignable sans panne de transaction. | Effacer l'entrée dans `endWithoutRecording` et `stopCapture`. |
| LM5-4 | information | **Borne exacte non testée par le chantier.**<br>[V] Mutation L5 (`>` devient `>=`) : non détectée par `recordings.test.ts` (4 s et 6 s seulement) ; détectée par l'essai W2 (5,000 s). | Ajouter le cas 5,000 s accepté et 5,001 s refusé. |
| LM5-5 | information | **Texte « aucun n'est choisi » sans test.**<br>[V] Mutation P1 (catalogue : « Moteur local choisi et disponible (whisper.cpp retenu) ») : non détectée par les tests `providers*` ; détectée par l'essai W11.<br>Le statut « conçu, jamais activable », qui compte pour R-34, reste testé. | Facultatif : une assertion sur le texte (unitaire ou e2e `providers.spec.ts`). |
| LM5-6 | information | **« Pause de plus de 5 s, puis arrêt » sans parcours e2e du chantier.**<br>C'est le cas où la fenêtre pourrait refuser la dernière livraison de l'enregistreur et afficher une alerte après un arrêt réussi.<br>[V] Essai e2e du relecteur (Electron, source simulée) : livraison de 0 octet à l'arrêt, donc aucun envoi, aucun refus, aucune alerte, capture `finished`.<br>[H] Micro réel et Windows : non vérifiés. | Reprendre ce parcours dans `tests/e2e/recordings.spec.ts`. |
| LM5-7 | information (coordination) | **`docs/CONTRACTS.md:335`** (fichier de la coordination) dit encore « borne à préciser, LM4-3 ». | À l'intégration, inscrire : fenêtre de 5 s ; refus `VALIDATION` au-delà, capture toujours en pause ; comportement restreint, signature inchangée ; seul client : le panneau de M. |

Aucun bloquant, aucune réserve.

## Mutations

Tests lancés :
- **R** = tests du chantier (`tests/integration/recordings.test.ts`, 68 tests ; pour P1, `tests/unit/providers.test.ts` et `tests/integration/providers{,-simulated}.test.ts`) ;
- **E** = essais du relecteur (`zz-lev6-M-essais.test.ts`, W1 à W11).

`git status` était propre après chaque mutation. Les mutations A1 à D1 reprennent, à l'identique, celles de la revue précédente (`$SP/lev5-M-mutations.py`).

| Mutation | Fichier | Résultat |
|---|---|---|
| A1 relecture du démarrage retirée | `recordings/service.ts` | **détectée (R : N6, LM4-1 V1, V1b)**. Détectée désormais par des tests déterministes. |
| A2 trace `discarded` du démarrage refusé supprimée | `recordings/service.ts` | **détectée (R : V1, V1b)**. Non détectée à la revue précédente. |
| A5 relecture du démarrage sans identifiant (accord remplacé accepté) | `recordings/service.ts` | **détectée (R : V1b)**. Non détectée à la revue précédente. |
| B1 relecture de la reprise retirée | `recordings/service.ts` | détectée (R : N12, V2, V2b) |
| B3 statut `discarded` non écrit au refus de reprise | `recordings/service.ts` | **détectée (R : V2, V2b)**. Non détectée à la revue précédente. |
| C1 micro réarmé par un morceau en pause | `recordings/service.ts` | détectée (R : test de base, LM4-3) ; détectée (E : W2, W6, W7, W8) |
| C3 accord non relu pour un morceau en pause | `recordings/service.ts` | **détectée (R : V8b)**, non détectée à la revue précédente ; détectée (E : W5) |
| D1 un seul `try` à l'ouverture | `recordings/index.ts` | **détectée (R : V11)**. Non détectée à la revue précédente. |
| L1 fenêtre retirée (état de `47e56f0`) | `recordings/service.ts` | détectée (R : LM4-3) ; détectée (E : W2, W8) |
| L2 fenêtre de 60 s au lieu de 5 s | `recordings/service.ts` | détectée (R : LM4-3) ; détectée (E : W2, W8) |
| L3 heure de pause non gardée | `recordings/service.ts` | détectée (R : test de base, LM4-3) ; détectée (E) |
| L4 heure de pause non effacée à la reprise | `recordings/service.ts` | non détectée (R, E). **Équivalente** : la pause suivante réécrit l'heure (LM5-3). |
| L5 borne incluse (`>` devient `>=`) | `recordings/service.ts` | **non détectée (R)** ; détectée (E : W2) (LM5-4) |
| L6 heure de pause absente = morceau accepté | `recordings/service.ts` | non détectée (R, E). Chemin inatteignable sans panne de transaction (LM5-3). |
| L7 fenêtre mesurée depuis le démarrage de la capture | `recordings/service.ts` | détectée (R : LM4-3) |
| L8 refus hors fenêtre remplacé par un réarmement et une écriture | `recordings/service.ts` | détectée (R : LM4-3) ; détectée (E : W2, W8) |
| P1 catalogue : moteur local annoncé « choisi et disponible » (texte seul) | `core/providers/catalog.ts` | **non détectée (R)** ; détectée (E : W11) (LM5-5) |

**Total**
- Tests du chantier : **13 mutations détectées sur 17**. Sans les deux mutations équivalentes (L4, L6) : 13 sur 15.
- Avec les essais du relecteur : **15 sur 17**.
- Les six mutations à rejouer (A1, A2, A5, B3, C3, D1) sont **toutes détectées par les tests du chantier**, ainsi que B1 et C1.

## Vérité du compte rendu

Fiche M : « 2026-09-29T23:43Z — relance produit intégrée… » et « Relance du 2026-09-29 soir (LIV-20260929-2345-M) — compte rendu », partie « Produit (mineurs LM4) ».

- **Exact [V]**
  - **Heures** :
    - réception inscrite à 23:43Z, « heure lue par `date -u` » : cohérente avec le tir du déclencheur (23:42:18Z, `LIVRAISONS.md`) ;
    - les trois commits sont postérieurs (23:52Z à 23:58Z) ;
    - aucune heure de la fiche n'est postérieure à son commit.
  - **LM4-1** : crochet sur `session.tx`, armé après la lecture de l'accord ; démarrage (V1, V1b) et reprise (V2, V2b) ; message, trace, micro, fichiers et réouverture sont conformes à la description.
  - **LM4-2** : « Mutations A1, A2, A5, B1, B3, C3 et D1 […] toutes détectées par `recordings.test.ts` (68 tests) » : vrai, 7 sur 7 ici, et le fichier compte bien 68 tests.
  - **LM4-3** :
    - fenêtre de 5 s, heure gardée en mémoire, capture interrompue après une réouverture (W10), micro jamais réarmé, contrat ajusté, test (4 s, 6 s, 1 h, nouvelle fenêtre) : tout est vrai ;
    - « mutation de la fenêtre détectée » : vrai (L1, L2, L3, L7, L8).
  - **LM4-4 et LM4-5** : faits comme écrit.
  - **Écran « Fournisseurs »** : texte cité exact, dans la page et dans le catalogue, sans annoncer de choix.
  - **Fichiers** : la liste de la relance est égale au `git diff --stat` (12 fichiers) et reste dans l'attribution de M.
  - **Limites** : « la fenêtre de 5 s repose sur l'heure du poste » est exact (W7).
  - **Compte des tests** : « 1 846 tests réussis, 7 ignorés ; e2e 72 » est cohérent. La base en comptait 1 840 (vérification de la coordination sur `95d065a`, citée à la revue précédente), et 6 tests nets ont été ajoutés. Aucun parcours e2e n'a été ajouté. `package.json` est inchangé, donc aucune dépendance n'a été ajoutée.
- **Incomplet [V]** (information seulement)
  - La fenêtre borne le temps, non le nombre de morceaux (LM5-1).
  - Le parcours « pause de plus de 5 s, puis arrêt » n'est ni testé ni cité dans les limites (LM5-6).
- **Non vérifié [H]**
  - « `npm run verify` → code 0 » et « `npm run licenses` → code 0 » sur la base `95d065a` et l'arbre de `f9faa76` : non rejoués (consigne). Six minutes séparent `f9faa76` (23:52Z) de `e458761` (23:58Z), ce qui est court pour un `verify` complet si celui-ci a été lancé après le commit.
  - Le `verify` de la coordination sur l'assemblage `wt-mc6` a donné `exit=1` : 4 dépassements de délai de `beforeEach` dans des fichiers d'autres chantiers, sous la charge de la machine. Aucun échec dans les fichiers de M, mais ce `verify` ne corrobore pas encore la sortie 0.
  - Micro réel et Windows : non vérifiés.

## Verdict : levée

- **Constats levés** :
  - LM4-1 à LM4-5, avec leurs preuves : tests déterministes qui atteignent la relecture (sonde W1), gardes détectées par les tests du chantier, fenêtre de 5 s bornée et testée, heures et compte rendu corrigés ;
  - LM4-6, fait par la coordination ;
  - texte de l'écran « Fournisseurs », sans annonce de choix (R-34).
- **Points à risque vérifiés** :
  - R-31 intact : l'accord est relu avant la fenêtre (W4, W5) ;
  - la fenêtre ne réarme jamais le micro et refuse tout morceau au-delà de 5 s (W2, L8) ;
  - les six mutations A1, A2, A5, B3, C3 et D1 sont détectées par les tests de M ;
  - les changements de contrat sont sans effet hors de M.
- **Nouveaux constats** : LM5-1 à LM5-7, tous au niveau information.
- **Intégration** : elle reste subordonnée à un `npm run verify` vert de la coordination sur l'assemblage. Le passage `mc6` s'est arrêté à `exit=1` sur 4 dépassements de délai sans rapport avec M.
- Aucune décision du propriétaire n'est prise ici.

## Suites données par la coordination (2026-09-30)

- **Intégration** : relance produit LM4 de M (`f9faa76`, `474e4d8`, `e458761`) fusionnée sur `claude/cool-curie-c6snmd`
  par le commit qui publie cette vérification, avec K, N, L et G ; `npm run verify` sur l’assemblage des cinq branches (migration `sync.0004_origin_at` figée) : vitest 1 869 tests réussis, 7 ignorés (155 fichiers, 1 ignoré) ; e2e 74 réussis, 1 ignoré (bac à sable non root, connu) ; sortie 0 (un premier passage, lancé pendant les relectures, avait échoué sur 4 délais de préparation de tests hors des chantiers, sans échec d’assertion ; les 4 fichiers passent seuls, 50 sur 50). LM5-7 : journal de `docs/CONTRACTS.md` mis à
  jour par la coordination (fenêtre de 5 s ; comportement restreint, signature inchangée ; seul client : le panneau de M).
- **Relance suivante (facultatif, information)** : LM5-1 (nombre de morceaux après la pause, ou texte du contrat),
  LM5-2 (écart d'horloge négatif ou horloge monotone), LM5-3 (`pausedAt` effacée à l'arrêt, à l'abandon, au retrait),
  LM5-4 (cas 5,000 s et 5,001 s), LM5-5 (texte « aucun n'est choisi » testé), LM5-6 (parcours e2e « pause de plus de
  5 s, puis arrêt »).
