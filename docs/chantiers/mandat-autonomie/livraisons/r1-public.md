# Livraison r1-public — état de la collecte visible sur l'écran public de la salle (mandat D-288, vague 6)

- Branche `claude/mandat-r1-public`, base `71988ef78e8e39a89adaaefe4d6ea26b84f84088` (inscription CH-347).
- Lignes : **RD-4b, partie V1** (les présents en salle), **UC-30**. Décisions respectées : D-288 point 4, D-296 (D-42 élargi à l'état
  de la collecte, rien d'autre), D-42 D6 (a) (image fixe), D-289 Q4 (rien pour les invités à distance).
- Données fictives (Claire, Marie Martin, comité « Tablettes »).
- Statut : **livré sur la branche, non intégré**. La tranche n'est « terminée » qu'après intégration et vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Claire projette la réunion depuis l'étape « Tenue ». Tant qu'une capture du micro de la réunion est en cours, en pause ou interrompue, un
bandeau fixe en bas de l'écran public dit « Enregistrement en cours », « Enregistrement suspendu » ou « Enregistrement interrompu ».
La console dit la même chose près de « Projeter » : « La salle voit : Enregistrement en cours ».

## Lignes couvertes et preuves

| Ligne | Preuve |
|---|---|
| `PublicState.collecte` : trois valeurs gardées ; une valeur inconnue rend l'état invalide ; un champ absent laisse l'état inchangé ; un champ inconnu est retiré | unitaire `tests/unit/mandat-r1-public.test.ts` |
| `collectionState` : chaque statut ; capture la plus récente, quel que soit l'ordre de la liste ; liste vide | unitaire, même fichier |
| L'état relayé porte `collecte` ; lecture par `callIfAllowed`, sans appel direct ; rien sans droit, sans capture ou si la lecture échoue ; phrase de la console | unit-web `tests/unit-web/mandat-r1-public-ecrans.test.ts` |
| (a) Démarrer : « en cours » ; Pause : « suspendu » ; Reprendre : « en cours » ; Arrêter : bandeau disparu | e2e `tests/e2e/mandat-r1-public.spec.ts` |
| (b) Écran noir : bandeau masqué, et la phrase de la console disparaît | e2e, même fichier |
| (c) Panne : SIGKILL pendant la capture, réouverture, Tenue, projection : « interrompu » ; après « Supprimer », puis sur une seconde coupure après « Conserver la partie enregistrée » : bandeau disparu | e2e, même fichier |
| (d) Aucune capture : aucun bandeau ; la page publique ne contient que « Budget » et « 0:00 » (ni titre de réunion, ni nom, ni point suivant) | e2e, même fichier |

**Intégration** : aucune. La tranche n'ajoute aucun code serveur, donc aucun essai d'intégration.

**Non couvert** :
- les invités à distance (hors V1, D-289 Q4) ;
- l'accès limité en espace d'équipe simulé : il est prouvé en unit-web avec `callIfAllowed` simulé, et par aucun e2e (remarque B1 de la relecture).

## Changements visibles

| Avant | Après |
|---|---|
| L'écran public montre le titre du point et le chronomètre (ou la diapositive). | Il montre en plus, en bas, un bandeau de trois phrases possibles, et seulement s'il y a une capture en cours, en pause ou interrompue. |
| La console n'affiche rien sur l'enregistrement près de « Projeter ». | Pendant la projection, hors écran noir : « La salle voit : … ». |

Sans capture, rien ne change. Les projets existants gardent le même écran public (e2e (d) vert sur la base comme sur la branche).

## Contrat, migration, droit

Aucun contrat d'API, aucune migration, aucun droit. Seul l'état relayé à la fenêtre publique (`src/main/public-screen.ts`, hors des
contrats) gagne le champ facultatif `collecte`. Proposition pour `docs/CONTRACTS.md` § 8 : aucune ligne.

## Fichiers modifiés

- `src/main/public-screen.ts` : `PublicState.collecte`, `PUBLIC_COLLECTIONS`, `parsePublicState`.
- `src/renderer/public.tsx` : bandeau `#collecte`, enfant de `#public` (donc masqué par l'écran noir), avec des styles en ligne et `transition: none`.
- `src/renderer/features/meetings/collection-state.ts` (nouveau) : `collectionState` et `COLLECTION_LABELS`.
- `src/renderer/features/meetings/SessionConsole.tsx` :
  - `readCollection` lit les captures par `callIfAllowed` et rend `null` en cas d'échec ;
  - `buildPublicState` construit l'état relayé ;
  - `CollectionNotice` affiche la phrase de la console ;
  - un `useQuery` relit l'état quand une notice a un `entityKind` qui commence par « recording » ;
  - `collecte` est ajoutée à l'effet qui relaie.

  La console n'écrit toujours rien.
- `src/renderer/features/meetings/SessionPanel.tsx` (l. 234 seulement) : la ligne de `<SessionConsole>` passe
  `projectId={detail.meeting.projectId}`, pour la lecture sans refus inscrit. La première version utilisait `ctx.project.id` ; elle est
  corrigée en relance 1 (voir plus bas).
- Essais neufs : `tests/unit/mandat-r1-public.test.ts`, `tests/unit-web/mandat-r1-public-ecrans.test.ts`, `tests/e2e/mandat-r1-public.spec.ts`.
- Aucune feuille de style.

## Commandes exécutées (Linux, historique complet : `git fetch --unshallow`, `990da057` présent)

| Commande | Résultat |
|---|---|
| Essais rouges sur la base (worktree jetable, essais neufs seuls), unit et unit-web | 2 fichiers en échec, 9 essais rouges (module ou exports absents) |
| Essais rouges sur la base, e2e (build de la base) | (a, b) et (c) rouges (bandeau introuvable) ; (d) vert, normal pour un cas de non-régression |
| `npx vitest run tests/unit/public-screen.test.ts tests/unit/mandat-r1-public.test.ts` | 33/33 |
| `npx vitest run` sur les 5 fichiers unit-web voisins + le mien + `ui-sombre-clair-identique` | 7 fichiers, 150/150 |
| `npm run typecheck` | sans erreur |
| `npm run lint:boundaries` | conforme |
| `npm run lint:overlaps` (statique) | aucun chevauchement trouvé |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur les 8 fichiers e2e (le mien, `meetings-public-screen`, `mandat-b1-console`, `mandat-b4-dossier-seance`, `meetings-slides`, `meetings-slide-page`, `recordings-micro`, `audit-audio-interruption`) | 18 réussis, 0 échec (1,8 min) |

## Mutations (une à la fois, restaurée après chaque essai)

| Mutation | Essai rouge |
|---|---|
| Valeur inconnue acceptée (toute chaîne) | unit : 1 échec |
| `paused` donne `active` | unit : 1 échec |
| Bandeau visible sous l'écran noir (ajouté à `body` au lieu de `#public`) | e2e (a, b), l. 97 : `toBeHidden` en échec |
| Capture la plus ancienne prise | unit et unit-web : 2 échecs |
| Lecture par `call` au lieu de `callIfAllowed` (refus inscrit possible) | unit-web : 3 échecs |

## Commits

- `6820721caa6fc0604dc54a730d21e5612c2a6afb` : implémentation et essais.
- `f29ef90940d7a7a332e350ee1fff874dec983135` : l'e2e n'utilise plus la bibliothèque DOM (corrige le typecheck).
- Ce document est dans le commit suivant.

## Choix de la session, à confirmer

- **Trois états seulement** (lecture de la coordination) : aucun nom, aucune heure, aucun titre de réunion en plus.
- **Rien n'est montré** sans capture, si le compte ne lit pas les enregistrements (y compris un droit « partiel » : `callIfAllowed`
  s'abstient), ou si la lecture échoue.
- **L'écran noir masque aussi le bandeau.** La phrase de la console disparaît aussi sous l'écran noir, puisque la salle ne lit plus rien.
- **Capture la plus récente seulement** (lettre de la consigne). Limite relevée par la relecture : après une capture interrompue, si Claire
  démarre puis arrête une nouvelle capture, la plus récente est terminée et le bandeau disparaît, alors que la capture interrompue attend
  encore « Conserver » ou « Supprimer ». Question ci-dessous.

## Reprise après la relecture indépendante

| Remarque | Suite donnée |
|---|---|
| A1 : la tête commitée ne passait pas le typecheck | Corrigé (commit `f29ef90940d7a7a332e350ee1fff874dec983135`). |
| A2 : note absente | La voici. |
| A3 : capture interrompue masquée par une capture plus récente | Non corrigé : la consigne dit « la plus récente ». Question au propriétaire. |
| A4 : « La salle voit » reste affiché quand l'écran public est replié (écran débranché) | Non corrigé : la fenêtre repliée montre toujours le bandeau sur l'écran de la console, et l'avis de repli est déjà affiché à côté. Limite écrite. |
| B1 : le cas « sans droit » en unit-web est vrai par construction | Accepté comme limite. La mutation « appel direct » est bien détectée, par le premier cas. |
| B2 : le lien entre la lecture et l'état relayé n'est prouvé que par l'e2e | Accepté : l'e2e (a) le prouve (la pause ne change que `collecte`) et il a été rejoué. |
| B3 : la vérification « sans animation » est faible | Accepté : elle vérifie seulement que le bandeau n'a ni animation ni transition. |

## Passages demandés à la coordination

Aucun.

## Phrases du guide pour la coordination

Guide `docs/guide/09-reunions-enregistrements.md`, § « Écran public (projection) ». Version de la relance 1, qui remplace la première.

1. Dans le 1er paragraphe, remplacer
   « Elle montre **seulement le titre du point courant et le chronomètre**, sur fond noir : »
   par
   « Elle montre **seulement le titre du point courant et le chronomètre**, sur fond noir, et l’état de la collecte pendant un enregistrement de la réunion : »

2. Ajouter, après ce 1er paragraphe et avant « **Diapositives.** », le paragraphe suivant (une ligne par phrase ici ; le gras n’est jamais coupé) :

```
**État de la collecte.** Quand le micro de la réunion enregistre, un bandeau fixe en bas de l’écran public le dit à la salle : « Enregistrement en cours », « Enregistrement suspendu » (pause) ou « Enregistrement interrompu » (capture coupée par une fermeture ou un arrêt brutal, en attente de **Conserver la partie enregistrée** ou **Supprimer**).
Rien d’autre n’y figure : ni nom, ni heure, ni titre de réunion.
La console indique ce que la salle lit (« La salle voit : Enregistrement en cours »).
**Écran noir** masque aussi ce bandeau.
Le bandeau couvre le bas de la diapositive projetée.
Il suit l’état enregistré par l’application, pas le micro lui-même : un micro coupé ou débranché pendant la capture s’affiche « suspendu », et si cet arrêt n’a pas pu être enregistré, la salle peut encore lire « Enregistrement en cours » alors que rien n’enregistre.
Les invités à distance ne voient rien.
```

## Questions pour le propriétaire

1. Faut-il afficher « Enregistrement interrompu » dès qu'une capture interrompue de la réunion attend une décision, même si une capture
   plus récente existe (remarque A3) ? Choix prudent retenu : la plus récente seulement, comme le dit la consigne.

## Limites

- **Q12** : aucun poste Windows ni fichier Office réel joué. Aucun vrai projecteur ni second écran : la fenêtre publique est une fenêtre ordinaire sous Xvfb.
- **Panne du périphérique** : un arrêt du micro est enregistré comme une pause (`recordings.pauseCapture`). Il s'affiche donc
  « suspendu ». La cause « panne » arrive avec r1-sources ; l'afficher ici sera une suite.
- Faux micro de Chromium (`--use-fake-device-for-media-stream`) : aucun micro réel.
- **Le bandeau suit l'état enregistré, pas l'enregistreur réel** (relance 1, R4). Deux cas :
  - `pauseCapture` échoue après un arrêt du micro (`MeetingRecordingPanel.tsx`, vers la l. 157) ;
  - `markInterruptedCaptures` échoue à l'ouverture.

  Dans les deux cas, la salle peut lire « Enregistrement en cours » alors que rien n'enregistre. Le remède est dans les fichiers de
  r1-sources : c'est une suite.
- **Le bandeau couvre le bas de la diapositive projetée** (une demi-phrase environ, avec la police à 2,2 vw).
- **Changement de compte** : l'écran ne relit pas l'état de la collecte après un changement de compte. Le cas ne se présente qu'en espace
  d'équipe simulé ; il est hors V1 (D-289).
- Remarques A4, B1, B2 et B3 de la relecture : voir la section « Reprise après la relecture indépendante ».

## Relance 1 (moment C)

Consigne : `docs/chantiers/mandat-autonomie/consignes/r1-public-relance1.md` (révision `6655f2ac2`). Base inchangée ; la branche du mandat
n'est pas fusionnée.

| Point | Suite |
|---|---|
| R1. Une seule écriture des trois phrases | `public.tsx` importe `bannerChange` et le type `CollectionState` de `collection-state.ts`, qui seul écrit `COLLECTION_LABELS`. Ce module n'importe qu'un type : rien du client d'API n'entre dans la page publique. La garde de `public-screen.test.ts` (ni `App`, ni `api/client`, ni `projectOs`) reste verte, et `lint:boundaries` est conforme. Essai neuf : ni `public.tsx` ni `SessionConsole.tsx` ne contiennent une des trois phrases. |
| R2. Pas d'annonce répétée | `bannerChange(montré, reçu)` rend `null` quand l'état ne change pas ; `render()` n'écrit le texte, `hidden` et `data-etat` du bandeau que sur un changement. Unitaire : 2 cas. e2e (a) : un `MutationObserver` sur le bandeau, pendant une seconde d'état stable (rendu toutes les 250 ms), compte 0 réécriture. |
| R3. e2e (c) | Corps enveloppé dans `try/finally` (`app.close()` toujours appelé). |
| R4. Limites | Écrites dans « Limites » et dans les phrases du guide 09. |
| R5. Note | « 6 » corrigé en « 5 fichiers unit-web voisins ». Phrases du guide 09 réécrites avec les apostrophes typographiques, sans gras coupé, et « **État de la collecte.** » en paragraphe propre. |

**Régression trouvée et corrigée pendant la relance.** La suite `tests/unit-web/` entière, jouée pour la première fois dans cette tranche, a
fait échouer `meetings-pieces-indisponibles.test.ts` : 7 essais rouges, verts sur la base. La cause est `SessionPanel.tsx:234`, qui
lisait `ctx.project.id` alors que ce rendu passe un contexte sans `project` (« Cannot read properties of undefined (reading 'id') »). La
ligne lit maintenant `detail.meeting.projectId` : même valeur, portée par la réunion elle-même, et toujours la seule ligne touchée de ce
fichier. Le premier tour n'avait rejoué que les cinq fichiers unit-web voisins nommés par la consigne : c'est ainsi que la régression a
échappé.

**Mutation ajoutée (R2).** Texte du bandeau réécrit à chaque rendu (`bannerChange(null, …)`) : e2e (a, b) rouge à la l. 96 (0 attendu,
8 reçus). Restaurée.

**Commandes de la relance** (historique complet, `990da057` présent) :

| Commande | Résultat |
|---|---|
| `npx vitest run tests/unit/public-screen.test.ts tests/unit/mandat-r1-public.test.ts` | 36/36 |
| `npx vitest run tests/unit-web/` | avant correction de `SessionPanel` : 1 fichier en échec (7 essais) ; après : 506/506 fichiers, 5091/5091 essais |
| `npm run typecheck` | sans erreur |
| `npm run lint:boundaries` | conforme |
| `npm run lint:overlaps` (statique) | aucun chevauchement trouvé |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-r1-public.spec.ts tests/e2e/meetings-public-screen.spec.ts tests/e2e/mandat-b1-console.spec.ts --trace off` | 8 réussis, 0 échec (45 s) |

**Commit de la relance** : celui qui porte ce paragraphe, sur `claude/mandat-r1-public` (le hash est donné dans le message de fin à la
coordination).
