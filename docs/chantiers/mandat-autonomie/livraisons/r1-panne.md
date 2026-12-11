# Livraison r1-panne — panne du micro dite à la salle (mandat D-288, vague 9, CH-369)

- Branche `claude/project-thread-y4w5yv` (branche désignée par la session, COMMUN § 6), base `6a8f3df1860e73a21479901aa3460b4e06a32912`
  (`claude/mandat-autonomie-cp`).
- Ligne : **RD-4b**, suite de r1-public (limite « panne du micro affichée « suspendu » », cadrage `v8-inventaire-reste.md` A1).
- Décisions respectées : D-42, **D-296** (trois phrases seulement à l'écran public, ni nom ni heure), D-289 Q4.
- Données fictives (Claire, comité « Tablettes »). Statut : **livré sur la branche, non intégré** ; « terminé » attend l'intégration et
  la vérification sur le produit assemblé par la coordination.

## Ce que le chef de projet peut faire

Pendant une séance projetée, si le micro tombe en panne (flux coupé, périphérique perdu), l'écran de la salle passe de « Enregistrement en
cours » à **« Enregistrement interrompu »**, et la console dit « La salle voit : Enregistrement interrompu ». Quand Claire relance la
capture, la salle relit « Enregistrement en cours ». Une simple **Pause** reste « Enregistrement suspendu ».

## Règle

`collectionState` (`src/renderer/features/meetings/collection-state.ts`) : sur la capture la plus récente, si son statut donne un état
(en cours, en pause, interrompue) **et** qu'un intervalle `panne` est resté ouvert (`gaps`, `to: null`), l'état est `interrompue`, même
si le statut est `active` ou `paused`. Sinon, le statut décide comme avant. Capture terminée, abandonnée, non conservée ou reprise : rien,
même avec une panne restée ouverte. Capture ancienne sans relevé (`gaps` nul) : statut seul. Les trois phrases, `bannerChange`,
`PublicState.collecte` et `readCollection` ne changent pas (`readCollection` passait déjà les intervalles lus avec les captures).

## Couverture

| Point | Preuve |
|---|---|
| Panne ouverte → « interrompue » (statut `active`, `paused`, après d'autres intervalles fermés, capture interrompue) | unit-web `mandat-r1-panne.test.ts` (4 cas) |
| Panne fermée → « active » ; pause ouverte → « suspendue » ; sans relevé → statut ; statut terminal → rien | unit-web `mandat-r1-panne.test.ts` (5 cas) |
| Plusieurs captures : seule la plus récente compte, quel que soit l'ordre | unit-web `mandat-r1-panne.test.ts` (2 cas) |
| Relais : trois phrases inchangées ; bandeau interrompu → en cours à la reprise | unit-web `mandat-r1-panne.test.ts` (2 cas) |
| Console : lecture par `callIfAllowed`, panne ouverte → interrompue, fermée → active, aucun appel direct | unit-web `mandat-r1-public-ecrans.test.ts` (cas ajouté) |
| Geste réel : capture, micro coupé, salle et console « interrompu », intervalle `panne` ouvert, page publique = point, chronomètre, phrase (ni nom ni heure) ; arrêt et conservation (intervalle fermé, bandeau disparu) ; nouvelle capture → « en cours » | e2e `mandat-r1-panne.spec.ts` (a) |
| Panne quand l'écran public est fermé : rien ne casse, aucune phrase « La salle voit », la console répond ; à la projection, « Enregistrement interrompu » | e2e `mandat-r1-panne.spec.ts` (b) |

Non couvert : accès limité (la console lit les captures par `callIfAllowed`, déjà essayé par r1-public ; rien de neuf exposé).

Rouge d'abord : sur la base, 6 essais unit-web rouges sur 23 ; l'e2e (a) et (b) rouge sur la base reconstruite (« Enregistrement
suspendu » reçu au lieu d'« Enregistrement interrompu »), vert après la règle.

## Changements visibles

- Écran public et phrase de la console : un micro coupé pendant la capture affiche « Enregistrement interrompu » au lieu
  d'« Enregistrement suspendu ». Aucun autre changement ; les projets existants n'ont rien de modifié (lecture seule de `gaps`).

## Contrat et migration

Aucun contrat, aucune migration. `CaptureSummary.gaps` portait déjà l'intervalle ouvert (`to: null`, genre `panne`).

## Fichiers modifiés

- `src/renderer/features/meetings/collection-state.ts` (règle et commentaire) ;
- `tests/unit-web/mandat-r1-panne.test.ts` (neuf), `tests/unit-web/mandat-r1-public-ecrans.test.ts` (un cas ajouté) ;
- `tests/e2e/mandat-r1-panne.spec.ts` (neuf) ;
- cette note.

`SessionConsole.tsx` et `MeetingRecordingPanel.tsx` : aucun changement nécessaire (lecture déjà complète ; cause `device` déjà envoyée).
`tests/e2e/mandat-r1-public.spec.ts` : rien ajouté, le parcours de panne a son propre fichier.

## Commandes exécutées

- Préparation COMMUN § 6 : réussie. `node scripts/ensure-electron.mjs` a échoué trois fois sans proxy (assertion de `install.js`) ; réussi
  avec `NODE_USE_ENV_PROXY=1 node scripts/ensure-electron.mjs` (contrôle de somme non contourné). Étapes wasm et bubblewrap (complément de
  la coordination) non jouées : `tests/unit/` entier non rejoué. Historique complet : `990da057` présent.
- `npx vitest run tests/unit-web/mandat-r1-panne.test.ts tests/unit-web/mandat-r1-public-ecrans.test.ts tests/unit/mandat-r1-public.test.ts` :
  34/34.
- Voisins unit-web (réunions, console, `mandat-r1-*`, `mandat-r3-*`, `mandat-b1-console`, `session-console*`…) plus `tests/unit/mandat-r1-*` :
  532 fichiers, 5 388 essais, tous verts.
- `npm run typecheck` : conforme. `npm run lint:boundaries` : « Frontières d’architecture : conformes ». `npm run lint:overlaps` (statique) :
  « aucun chevauchement trouvé ».
- `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-r1-panne.spec.ts tests/e2e/mandat-r1-public.spec.ts
  tests/e2e/mandat-r1-sources.spec.ts tests/e2e/mandat-r1-regen.spec.ts tests/e2e/mandat-r3-micro.spec.ts tests/e2e/mandat-b1-console.spec.ts --trace off` :
  14/14. Après la relecture, `mandat-r1-panne.spec.ts` rejoué : 2/2.

## Mutations (une à la fois, essai `mandat-r1-panne.test.ts`, restaurées)

| Mutation | Résultat |
|---|---|
| M1 : ne plus exiger `to === null` (une panne fermée compte) | 3 rouges |
| M2 : tout intervalle ouvert sauf `interruption` (une pause compte comme une panne) | 2 rouges |
| M3 : ligne de la panne retirée (comportement de la base) | 5 rouges |
| M4 : garde du statut retirée (capture terminée avec panne ouverte → interrompue) | 1 rouge |

## Commits

- `6bf4c2061d00e679882813441ec532ba373f8858` : règle et essais unit-web.
- `31692ca7b89de701bdf3420c5cc75bd5c6d444e6` : parcours e2e.
- Le commit de cette note est la tête de la branche (hash donné dans le message de fin du fil).

## Relecture indépendante (agent en lecture seule)

Retenus : e2e non commité au moment de la relecture (commité) ; contrôle des heures trop faible (remplacé par le contenu exact de la page
publique : point, chronomètre, phrase) ; événement `ended` simulé inutile (retiré : c'est `track.stop()` qui arrête l'enregistreur) ;
décompte des fenêtres fragile (retiré) ; message explicite si le flux n'est pas intercepté.
Non retenus dans le code, écrits ici : pause puis panne, panne non enregistrée après un envoi en échec, « reprise » sans bouton (voir
Limites et Passages) ; « statut `active` » jamais écrit par le noyau actuel (la règle le couvre quand même, comme le demande la consigne).

## Choix de la session, à confirmer

- Une panne ouverte sur une capture terminée ne montre rien (le statut terminal l'emporte), comme avant.
- La « reprise » essayée en e2e est une nouvelle capture : après l'arrêt du périphérique, le panneau n'offre que « Arrêter et conserver » ou
  « Abandonner » (code existant, non changé). La reprise de la même capture (`resumeCapture` ferme la panne → « en cours ») n'est prouvée
  qu'en unit-web.

## Passages demandés à la coordination

1. **Pause puis panne** — `src/backend/modules/recordings/service.ts`, `pauseCapture` (l. 951 environ) : le refus « Cette capture n’est pas en
   cours » quand la capture est déjà en pause. Changement proposé : avec `cause: 'device'` sur une capture `paused`, fermer la pause ouverte
   (`closeGap`) et ouvrir une `panne` à la même heure, sans changer le statut ni l'armement. Raison : aujourd'hui, si Claire a mis en pause
   puis le micro tombe, le refus est avalé par `MeetingRecordingPanel.tsx` (l. 161, `.catch(() => undefined)`) et la salle lit « suspendu »
   alors que la console dit « Capture interrompue (micro fermé) ». Ce fichier n'est pas attribué à r1-panne.
2. (Facultatif, à juger) `MeetingRecordingPanel.tsx` l. 161 : si un envoi de morceau a échoué avant la panne (`l.chain` rejetée),
   `pauseCapture(device)` n'est pas appelé. Cas antérieur à la tranche ; l'écran de la salle peut alors rester « en cours » jusqu'à la fin de
   la capture côté espace.

## Phrases du guide pour la coordination

Guide `docs/guide/09-reunions-enregistrements.md`, paragraphe « **État de la collecte.** » : remplacer la phrase « Il suit l’état enregistré
par l’application, pas le micro lui-même : un micro coupé ou débranché pendant la capture s’affiche « suspendu », et si cet arrêt n’a pas pu
être enregistré, la salle peut encore lire « Enregistrement en cours » alors que rien n’enregistre. » par :

> Il suit l’état enregistré par l’application, pas le micro lui-même : un micro coupé ou débranché pendant la capture s’affiche
> « Enregistrement interrompu » ; une nouvelle capture remet « Enregistrement en cours ». Si le micro tombe pendant une pause, la salle lit
> encore « Enregistrement suspendu ». Si l’arrêt n’a pas pu être enregistré, la salle peut encore lire « Enregistrement en cours » alors que
> rien n’enregistre.

## Questions pour le propriétaire

Aucune nouvelle. A3 (capture interrompue plus ancienne qu'une capture récente) reste au propriétaire.

## Limites

- **Q12** : aucun poste Windows ni micro réel joué ; panne simulée par l'arrêt des pistes du faux micro de Chromium
  (`--use-fake-device-for-media-stream`). Un micro réel débranché peut se comporter autrement (piste « muette » sans arrêt de l'enregistreur :
  alors rien n'est détecté, comme avant).
- Pause puis panne : « suspendu » (passage 1).
- Aucun vrai projecteur ni deux écrans.
