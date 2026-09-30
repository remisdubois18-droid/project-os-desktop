# Vérification ciblée de levée : chantier M, partie 1 — produit (LM5-1 à LM5-6)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.

**Date : 2026-09-30.** La vérification a eu lieu de 14:08Z à 15:13Z environ, en lecture seule sur le dépôt principal : aucun commit, aucun push, aucun checkout, aucune écriture dans ses fichiers. Le travail s'est fait dans le worktree jetable `$SP/lev7-M`. Celui d'une tentative interrompue a été retiré au préalable. Le mien a été retiré à la fin (`git worktree remove --force`, puis `git worktree prune`).

Étiquettes : [V] fait vérifié, [H] hypothèse, [P] proposition. La conception (partie de M de l'ADR-K8 et EC-54) est relue par un autre relecteur. Je n'ai vérifié ici qu'une chose à son sujet : aucun code de partage ni d'EC-54 n'a été écrit.

**Têtes vérifiées**
- **Branche du chantier** `origin/claude/chantier-m-fournisseurs` : `538d1c2` au début (14:10Z) et à la fin (`git ls-remote`, 14:51Z et 15:12Z). Base commune avec l'assemblage : `1675b8b`.
- **Six commits non intégrés** :

  | Commit | Heure | Contenu |
  |---|---|---|
  | `f93bb7e` | 10:46:36Z | produit (LM5-1 à LM5-5, 4 fichiers), trousse (TW3, 3 fichiers), fiche (ADR, EC-54) |
  | `308d7e1` | 10:47:23Z | fiche seule |
  | `fef103b` | 10:53:56Z | fiche seule |
  | `c39fdaa` | 12:58:57Z | fusion de l'assemblage (fichiers de la coordination seulement) |
  | `03472bf` | 13:21:58Z | trousse TW4 (11 fichiers) |
  | `538d1c2` | 13:30:55Z | fiche seule |

- **Assemblage** `origin/claude/cool-curie-c6snmd` : `d8ea387` (14:03:29Z) au début ; `e9875fa` à 14:51Z, puis `7644a5a` à la fin (15:12:51Z). Il a avancé pendant la vérification ; je ne l'ai pas examiné. La fusion à blanc et tous les essais portent sur `d8ea387`, comme demandé.
- **Fusion à blanc** `d8ea387` + `538d1c2` : `aabbd30`, sans conflit, 17 fichiers (+511 −80) :
  - produit : `service.ts`, `api/recordings.ts`, `tests/integration/recordings.test.ts`, `tests/unit/providers.test.ts` ;
  - trousse : 12 fichiers sous `tests/fixtures/recordings/stt-eval/windows/**` ;
  - la fiche M.
- **Migrations** : aucune nouvelle, aucune modifiée.

## Commandes et résultats exacts

| Commande | Où | Résultat |
|---|---|---|
| `git worktree remove --force $SP/lev7-M` (tentative interrompue), puis `git worktree prune` | dépôt principal | ancien worktree retiré |
| `git worktree add --detach $SP/lev7-M d8ea387`, lien `node_modules`, `git merge --no-edit origin/claude/chantier-m-fournisseurs` | `lev7-M` | fusion `aabbd30`, sans conflit, 17 fichiers |
| `git show --stat` des six commits | dépôt (lecture) | voir « Têtes vérifiées » ; `f93bb7e` : 8 fichiers (+195 −36) |
| Comparaison avec la fiche M (« Fichiers attribués », l. 152-166) et le registre (UC30, UC31) | `lev7-M` | les 17 fichiers sont attribués à M ; aucun fichier d'un autre responsable |
| `node scripts/controle/check-overlaps.mjs --chantier M` | `lev7-M` | mode complet, assemblage `d8ea387`, M `538d1c2` (6 commits) ; bloquants 0, à examiner 0, informations 0 ; « **Verdict : aucun chevauchement trouvé** » ; `exit=0` |
| `npm run typecheck` ; `npm run lint:boundaries` | `lev7-M` | `exit=0` ; « Frontières d'architecture : conformes » |
| `npx vitest run` sur 12 fichiers : `tests/integration/{recordings,access-recordings,capture-precablage,providers-access,providers-loopback,providers-simulated,providers}.test.ts`, `tests/unit/{capture-declarations,media-gate,migrations-frozen,providers,recordings}.test.ts` | `lev7-M` | **12 fichiers réussis ; 217 tests réussis, 1 ignoré** ; `exit=0` |
| `npx vitest run tests/integration/recordings.test.ts` | `lev7-M` | **68 réussis** (même nombre qu'à la revue précédente : LM5-2 et LM5-4 sont des assertions ajoutées au test LM4-3) |
| `npx vitest run tests/integration/zz-lev7-M-essais.test.ts` (mes essais X1 à X4) | `lev7-M` | **4 réussis** (relevés plus bas) |
| `python3 $SP/lev7-M-mut-produit.py` (9 mutations, suivies de `recordings.test.ts`, `unit/providers`, `integration/providers`, `providers-simulated`, puis `git checkout`) | `lev7-M` | **6 détectées sur 9** ; `git status` propre après chacune |
| `grep -rn -E 'recordingsTeam\|recording_share\|recording_excerpts\|publishProposals\|recording_received_copies\|share_policy' src tests` | `lev7-M` | **aucun résultat** : pas de code de partage ni d'EC-54 |
| `git diff d8ea387 HEAD -- src/core/contracts/api/recordings.ts` | `lev7-M` | 2 lignes remplacées, **dans le commentaire JSDoc** de `recordings.appendCapture` seulement ; schéma zod et types inchangés |
| `git diff --stat` sur `package.json`, `electron-builder.yml`, migrations | `lev7-M` | aucun changement |
| `git blame --line-porcelain` de la fiche (branche M), puis comparaison des heures écrites aux heures des commits | dépôt (lecture) | aucune heure postérieure à son commit (voir « Vérité du compte rendu ») |
| Journal de la coordination `$SP/mc7-verify.log` (fini à 14:12:20Z, assemblage des cinq branches `wt-mc7`) | lecture seule | **`exit=0`** : vitest 156 fichiers réussis, 1 ignoré, **1 886 tests réussis, 7 ignorés** ; e2e **76 réussis** (5,2 min) |
| `git worktree remove --force $SP/lev7-M`, puis `git worktree prune`, `git status --porcelain` | dépôt principal | worktree retiré ; statut vide |

Pièces conservées (jamais versionnées) :
- essais : `$SP/essais-mc7-M.test.ts.txt` (X1 à X4, puis les essais de la trousse, partie 2) ;
- journaux : `$SP/lev7-M-logs/{overlaps,typecheck,bound,vitest}.log`, `mut-produit.{log,json}`, `blame.txt`.

## État des constats de la revue précédente

| N° | État | Preuve |
|---|---|---|
| LM5-1 (la fenêtre borne le temps, pas la quantité) | **levé** (texte du contrat) | [V] Le commentaire de `recordings.appendCapture` dit désormais « **tout morceau reçu dans les 5 s qui suivent la pause** (horloge du poste ; un écart négatif est refusé) ». Seul le commentaire change.<br>[V] Essai X3 : cinq morceaux de 1 Mio reçus en 4,5 s après la pause sont tous acceptés ; la capture reste en pause, micro désarmé. |
| LM5-2 (horloge du poste, écart négatif) | **levé** (écart négatif refusé ; horloge monotone non retenue) | [V] `service.ts:727-729` : `ecart = NaN` si l'heure de pause manque ; refus si `!(ecart >= 0 && ecart <= CAPTURE_LATE_MS)`.<br>[V] Test du chantier : horloge reculée d'1 min, refus.<br>[V] Essai X1 : −1 ms refusé, 0 ms accepté.<br>[V] Mutation PM2 (écart négatif accepté) détectée.<br>Reste un message inexact (LM6-1) et la limite d'un saut d'horloge en avant (X4, information LM6-5). |
| LM5-3 (`pausedAt` non effacée à l'arrêt, à l'abandon, au retrait) | **levé** | [V] Code : `this.pausedAt.delete(c.id)` ajouté dans `endWithoutRecording` (`:643`, qui sert à l'abandon, au retrait, à l'accord remplacé et au cas « aucun son reçu ») et dans `stopCapture` (`:829`).<br>[V] Essai X2, qui lit l'instance réelle du service : l'entrée disparaît à la reprise, à l'arrêt, à l'abandon et au retrait de l'accord pendant la pause ; la table est vide à la fin.<br>Aucun test du chantier : les mutations PM5 et PM6 ne sont pas détectées. Elles sont sans effet observable par l'API (information LM6-3). |
| LM5-4 (borne exacte non testée) | **levé** | [V] Test du chantier : 5,000 s acceptée, 5,001 s refusée (`recordings.test.ts:1504-1507`).<br>[V] Mutations PM1 (`<` au lieu de `<=`) et PM3 (fenêtre de 5,001 s) détectées ; PM1 est l'ancienne L5 de la revue précédente, non détectée alors. |
| LM5-5 (texte « aucun n'est choisi » sans test) | **levé** pour le catalogue ; la page n'est pas testée | [V] `tests/unit/providers.test.ts:55-59` : `compatibility` contient « Évaluation des moteurs locaux en cours » et « aucun n'est choisi » ; libellé « Transcription locale (moteur à choisir) ».<br>[V] Mutations PM7 (ancienne P1 : « Moteur local choisi et disponible (whisper.cpp retenu) ») et PM8 (libellé nommant whisper.cpp) détectées.<br>[V] PM9 (texte de `ProvidersPage.tsx:225` remplacé par « whisper.cpp est choisi ») : non détectée ; aucun test ne cite ce texte (`grep`). Information LM6-2. |
| LM5-6 (e2e « pause de plus de 5 s, puis arrêt ») | **non levé** (facultatif ; déclaré « non fait ») | [V] Aucun parcours ajouté (`tests/e2e` inchangé). Le compte rendu le dit. L'essai e2e du relecteur de la revue précédente reste la seule preuve (livraison de 0 octet à l'arrêt). |

**Changement de contrat partagé [V]**
- `api/recordings.ts` : commentaire seul. Le comportement devient un peu plus restreint : un écart négatif est désormais refusé.
- Seul client : le panneau de M (`MeetingRecordingPanel.tsx`). Aucun effet sur les autres modules.
- Le journal `docs/CONTRACTS.md:335` ne mentionne pas encore l'écart négatif (LM6-4).

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée [P] |
|---|---|---|---|
| LM6-1 | mineur | **Message inexact pour un écart négatif.**<br>[V] Essai X1 : un morceau reçu 1 ms *avant* l'heure de pause (horloge reculée) est refusé avec « Capture en pause : morceau refusé (reçu plus de 5 s après la pause). »<br>Le test du chantier ne vérifie que le code `VALIDATION` dans ce cas. | Message distinct, par exemple « horloge du poste reculée depuis la pause : morceau refusé », et assertion sur ce message. |
| LM6-2 | information | **Texte de la page « Fournisseurs » non testé.**<br>[V] Mutation PM9 non détectée : aucun test ne lit `ProvidersPage.tsx:224-225`.<br>Le catalogue, lui, est testé (PM7, PM8). | Facultatif : assertion e2e dans `providers.spec.ts` (« aucun n'est choisi à ce jour »). |
| LM6-3 | information | **LM5-3 sans test.**<br>[V] PM5 et PM6 non détectées : l'effacement de `pausedAt` n'a pas d'effet observable par l'API (identifiants uniques, entrée lue seulement en pause).<br>Mon essai X2 prouve le comportement en lisant l'instance du service. | Facultatif : reprendre X2 (crochet sur `pauseCapture` qui capture l'instance). |
| LM6-4 | information (coordination) | **`docs/CONTRACTS.md:335`** (fichier de la coordination) ne dit pas « tout morceau dans les 5 s » ni « écart négatif refusé ». | À l'intégration, ajouter : « 2026-09-30 (LM5-1, LM5-2) : tout morceau reçu dans les 5 s ; écart négatif refusé (horloge du poste) ; commentaire seul, signature inchangée ». |
| LM6-5 | information | **La fenêtre reste mesurée avec l'horloge murale.**<br>[V] Essai X4 : un saut d'horloge de +6 s juste après la pause fait refuser le morceau en retard. Ce morceau porte de l'audio d'avant la pause, qui est perdu.<br>C'est écrit dans le contrat (« horloge du poste ») ; le cas est rare. | Facultatif : horloge monotone (`performance.now()`) en plus de l'horloge injectable des tests. |

Aucun bloquant, aucune réserve.

## Mutations

- **Tests lancés** : `tests/integration/recordings.test.ts` (68 tests), `tests/unit/providers.test.ts`, `tests/integration/providers.test.ts` et `providers-simulated.test.ts`.
- **Restauration** : chaque mutation est annulée par `git checkout --`. `git status --porcelain` est propre après chacune ; seul mon fichier d'essai, non suivi, reste présent pendant la vérification.

| Mutation | Fichier | Résultat |
|---|---|---|
| PM1 borne exclue (`ecart < CAPTURE_LATE_MS` : 5,000 s refusée) | `recordings/service.ts` | **détectée** (test LM4-3, assertion LM5-4) |
| PM2 écart négatif accepté (LM5-2 annulé) | `recordings/service.ts` | **détectée** (assertion LM5-2) |
| PM3 fenêtre de 5,001 s | `recordings/service.ts` | **détectée** (assertion LM5-4) |
| PM4 fenêtre retirée (tout morceau en pause accepté) | `recordings/service.ts` | **détectée** (test LM4-3) |
| PM5 `pausedAt` non effacée dans `endWithoutRecording` | `recordings/service.ts` | non détectée : équivalente par l'API (LM6-3) ; X2 non rejoué sur elle [H : il la détecterait] |
| PM6 `pausedAt` non effacée dans `stopCapture` | `recordings/service.ts` | non détectée : équivalente par l'API (LM6-3) ; X2 non rejoué sur elle [H : il la détecterait] |
| PM7 catalogue : moteur local annoncé « choisi et disponible (whisper.cpp retenu) » (ancienne P1) | `core/providers/catalog.ts` | **détectée** (`unit/providers`, LM5-5) |
| PM8 libellé du catalogue nommant whisper.cpp | `core/providers/catalog.ts` | **détectée** (`unit/providers`, LM5-5) |
| PM9 texte de la page : « whisper.cpp est choisi » | `features/providers/ProvidersPage.tsx` | **non détectée** (LM6-2) |

**Total : 6 détectées sur 9**, dont 6 sur 7 hors des deux mutations équivalentes (PM5, PM6). Toutes les mutations qui visent un comportement observable de LM5-1, LM5-2, LM5-4 et du texte du catalogue sont détectées.

[H, lecture] Mon essai X2 n'a pas été rejoué sur PM5 et PM6 ; il devrait échouer, puisqu'il vérifie `pausedAt.has(id) === false` après l'abandon, le retrait et l'arrêt.

## Vérité du compte rendu

Fiche M, « Relance du 2026-09-30 (LIV-20260930-1040-M) — compte rendu », partie « Produit (facultatif, LM5) ».

**Exact [V]**
- **LM5-1 à LM5-5** : faits comme écrit (voir le tableau d'état).
- **LM5-6** : « non fait (facultatif) », ce qui est vrai.
- **Fichiers** : la liste (`service.ts`, `api/recordings.ts`, `recordings.test.ts`, `unit/providers.test.ts`, `stt-eval/**`, fiche) est égale au `--stat` de `f93bb7e`.
- **Limites** : « micro réel et Windows non vérifiés » est exact.
- **Heures** :
  - « LIV-20260930-1040-M reçu » est inscrit à 10:42Z ; le déclencheur a été tiré à 10:41:48Z (`LIVRAISONS.md`) ;
  - `f93bb7e` est à 10:46:36Z, `fef103b` (verify consigné) à 10:53:56Z ;
  - `git blame` : aucune heure de la fiche n'est postérieure à son commit.
- **Contrat** : « commentaire seul » est vrai.
- **Conception** : aucun code de partage ni d'EC-54 (`grep`).

**Non vérifié [H]**
- « `npm run verify` → code 0, 1 869 tests réussis, 7 ignorés ; e2e 74 » (base `561a63e` + `f93bb7e`) : non rejoué (consigne). Ces chiffres sont cohérents :
  - ils égalent ceux de la coordination sur `561a63e`, et `f93bb7e` n'ajoute aucun test (assertions seulement) ;
  - la fenêtre de 7 min entre `f93bb7e` et `fef103b` est compatible avec la durée d'un `verify` complet sur cette machine : celui de la coordination a pris environ 8 min (vitest 150 s, e2e 5,2 min).
- Micro réel et Windows : non vérifiés.

## Verdict : levée

- LM5-1 à LM5-5 sont levés et vérifiés : tests du chantier, mutations détectées, essais X1 à X4.
- LM5-6, facultatif, reste ouvert ; c'est déclaré.
- Aucun code de partage ni d'EC-54. Le contrat ne change que dans son commentaire, sans effet hors de M. Aucun chevauchement.
- Les nouveaux constats (LM6-1 à LM6-5) sont mineurs ou informatifs.
- L'intégration reste subordonnée au `npm run verify` de la coordination sur l'assemblage. Celui de `mc7` est à `exit=0`, sur un assemblage que je n'ai pas examiné.
- Aucune décision du propriétaire n'est prise ici.

## Suites données par la coordination (2026-09-30)

- Branche `538d1c2` intégrée à l'assemblage après `npm run verify` et contrôle des chevauchements (moment C de ce jour ; commit d'intégration cité au registre).
- LM6-4 : ligne ajoutée au journal de `docs/CONTRACTS.md` (commentaire seul, signature inchangée).
- LM6-1 : demandé à M (message distinct pour un écart négatif, avec assertion). LM6-2, LM6-3, LM6-5 et LM5-6 : facultatifs, laissés au choix de M (R-42 : choix réversible).
- La partie 2 (trousse Windows) est publiée à part : `2026-09-30-trousse-windows-M8-TW5.md`.
