# Consigne de la tranche r1-public (mandat D-288, réunion à distance, vague 6)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-r1-public`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/r1-public.md`.
- Taille : S.
- Passage au registre : CH-347.
- Cadrage : coordination, en lecture seule, sur `3a8b4169a`. Les numéros de ligne ci-dessous ont été lus sur cette révision :
  revérifie-les.

**Décisions du propriétaire à respecter** (texte dans `docs/DECISIONS.md` et dans le mandat) :
- **D-288, point 4** : « Rendre l'état actif, suspendu ou en panne visible aux présents et aux nouveaux arrivants. »
- **D-296** (ligne de décision de la coordination, consignée avant le lancement) : D-42 élargi par D-288 point 4. D-42
  (`docs/DECISIONS.md:50`) fixe l'écran public : le point en cours, le chronomètre, l'écran noir, jamais de notes. D-296 y ajoute
  l'état de la collecte, et rien d'autre.
- **D-42, D6 (a)** : images fixes, pas d'animation.
- **D-289 Q4** : la V1 est un poste Windows pour le chef de projet seul, sans serveur ni comptes. Les invités à distance sont hors
  V1 : rien pour eux.

**Tranches parallèles.** r1-sources (CH-345) et r1-regen (CH-346) avancent en même temps, sur des fichiers disjoints. Ne touche
pas à `src/core/contracts/api/**`, `src/backend/modules/recordings/**`, `src/backend/modules/meetings/**`,
`src/renderer/features/recordings/**`, `MinutesPanel.tsx`. Tu ne modifies **aucun contrat**. Le guide 09 est à r1-sources :
écris tes phrases dans ta note.

**Lectures de la coordination, retenues comme choix prudents et réversibles.** Écris-les dans ta note comme « à confirmer ».
- **Trois états seulement** : « Enregistrement en cours », « Enregistrement suspendu », « Enregistrement interrompu ». Aucun nom,
  aucune heure, aucun titre de réunion en plus.
- **Rien n'est montré** sans capture de la réunion, si le compte ne lit pas les enregistrements, ou si la lecture échoue.
- **L'écran noir masque aussi ce bandeau.**
- **Limite écrite.** Un arrêt du périphérique est enregistré comme une pause : l'écran de la réunion appelle
  `recordings.pauseCapture` (`src/renderer/features/recordings/MeetingRecordingPanel.tsx:150-158`). Il s'affiche donc
  « suspendu ». La cause « panne » arrive avec r1-sources (ses fichiers) ; l'afficher ici sera une suite.

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « État de la collecte visible sur l'écran public de la salle ».

**Geste.**
- Claire projette le comité « Tablettes » en salle, puis démarre l'enregistrement.
- En bas de l'écran public : « Enregistrement en cours ». Marie Martin arrive en retard et le lit.
- Claire met en pause : « Enregistrement suspendu ». Elle reprend : « Enregistrement en cours ».
- Après une fermeture brutale de l'application, Claire rouvre la réunion et reprend la projection : « Enregistrement
  interrompu ». Une fois la capture conservée ou supprimée, le bandeau disparaît.

**Lignes couvertes.** RD-4b, partie V1 (les présents en salle). UC-30.

**Non couvert** : les invités à distance (hors V1, D-289 Q4).

## 2. Fichiers attribués

- `src/main/public-screen.ts` : `PublicState` (l. 38-44) et `parsePublicState` (l. 46-58).
- `src/renderer/public.tsx` : type (l. 13-18) ; bandeau créé comme l'image de la diapositive (l. 37-44), avec des styles en
  ligne ; rendu (l. 47-61).
- `src/renderer/features/meetings/SessionConsole.tsx` : lecture de l'état et état relayé (l. 147-176).
- `src/renderer/features/meetings/SessionPanel.tsx` : l. 234 seulement (passer le projet à la console, si la lecture sans refus
  inscrit en a besoin).
- `src/renderer/features/meetings/collection-state.ts` (neuf : règle pure).
- Essais neufs : `tests/unit/mandat-r1-public.test.ts`, `tests/unit-web/mandat-r1-public-ecrans.test.ts`,
  `tests/e2e/mandat-r1-public.spec.ts`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/r1-public.md`.

Aucune feuille de style : le bandeau public a des styles en ligne, comme l'image de la diapositive. Si la console a besoin d'une
règle, crée une feuille neuve `src/renderer/features/meetings/r1-public.css` (garde UI-SOMBRE) et dis-le dans ta note.

## 3. Fichiers en lecture seule et passages à demander

**Lecture seule.**
- `src/main/main.ts` (`handlePublicScreenCall`, l. 260-287) : il relaie déjà l'état filtré par `parsePublicState`. Inchangé.
- `src/preload/preload-public.ts` et `src/renderer/public.html` (sécurité du contenu, `#public[data-noir]`) : inchangés.
- `src/core/contracts/api/recordings.ts` : lu seulement (`recordings.captures`, l. 223 ; `CaptureSummary.status`, l. 392).
- `src/renderer/features/recordings/**` : r1-sources. Aucun import d'un autre module d'interface
  (`scripts/check-boundaries.mjs:129-130`).
- `tests/unit/public-screen.test.ts`, `tests/e2e/meetings-public-screen.spec.ts`, `tests/e2e/mandat-b1-console.spec.ts` : à
  rejouer, pas à modifier.

**Passages à demander.**
- **Phrases du guide pour la coordination** : `docs/guide/09-reunions-enregistrements.md`, § « Écran public (projection) »
  (l. 83-109 ; la l. 86 dit « seulement le titre du point courant et le chronomètre »). Texte mot pour mot.
- Aucun droit, aucun rejeu, aucune migration, aucun contrat.
- Tout essai existant qui devient faux : n'y touche pas ; écris fichier, ligne, attente et raison.

## 4. Instructions d'implémentation

**État relayé.**
- `PublicState.collecte?: 'active' | 'suspendue' | 'interrompue'`.
- `parsePublicState` garde la valeur si elle est l'une des trois. Toute autre valeur rend l'état invalide, avec la même rigueur
  que `diapo`. Absente : aucun bandeau.

**Règle pure `collectionState(captures)`** (`collection-state.ts`). Elle prend la capture la plus récente de la réunion :
- `active` → `active` ;
- `paused` → `suspendue` ;
- `interrupted` → `interrompue` ;
- tout autre statut, ou aucune capture → rien.

**Lecture dans la console.**
- `recordings.captures` de la réunion, sans refus inscrit au Journal : `callIfAllowed` (`src/renderer/components/permissions.ts:80-84`),
  aide partagée. Ne recopie pas `src/renderer/features/recordings/reads.ts` (règle CH-12 : jamais une seconde mise en œuvre d'une
  aide). Si `callIfAllowed` ne suffit pas, écris le passage dans ta note au lieu d'en faire une copie.
- Relue à chaque changement des enregistrements : `useQuery` avec le filtre `entityKind.startsWith('recording')`, comme
  `src/renderer/features/recordings/TranscriptionPanel.tsx:28`. Seulement pendant la Tenue.
- `collecte` s'ajoute à `publicState` (`SessionConsole.tsx:156`) et à la liste de l'effet qui relaie (l. 174-176).
- La console n'écrit toujours rien (en-tête l. 3-4).

**Page publique.**
- Un bandeau en bas, au-dessus de la diapositive, masqué par l'écran noir, sans animation.
- Texte simple, sans aucune autre donnée.

**Console.** La même phrase, discrète, près de « Projeter » : « La salle voit : Enregistrement en cours ». Claire sait ainsi ce
que la salle lit.

## 5. Recette

**Essais rouges d'abord**, sur la base, avec les seuls fichiers d'essai neufs.

**Unitaire** `tests/unit/mandat-r1-public.test.ts` :
- `parsePublicState` : les trois valeurs gardées ; valeur inconnue → `null` ; absente → état inchangé ; champ inconnu retiré ;
- `collectionState` : chaque statut ; capture la plus récente ; liste vide.

**Écrans (unit-web)** `tests/unit-web/mandat-r1-public-ecrans.test.ts` : l'état relayé porte `collecte` ; rien sans droit de
lecture ; rien sans capture ; phrase de la console.

**Intégration** : aucune (pas de code serveur). Écris-le dans ta note.

**e2e** `tests/e2e/mandat-r1-public.spec.ts` (faux micro comme `recordings-micro.spec.ts` ; fenêtre publique comme
`meetings-public-screen.spec.ts`) :
- (a) Projeter, démarrer : « Enregistrement en cours » ; pause : « Enregistrement suspendu » ; reprise ; arrêt : bandeau disparu.
- (b) Écran noir : bandeau masqué.
- (c) Panne et réouverture : fermeture brutale pendant la capture (comme `audit-audio-interruption.spec.ts`), réouverture, Tenue,
  projeter : « Enregistrement interrompu » ; après « Conserver » ou « Supprimer » : bandeau disparu.
- (d) Aucune capture : aucun bandeau. Le texte de la page publique ne contient aucun nom ni titre de réunion en plus du point.

**Mutations**, une à une : valeur inconnue acceptée ; `paused` donne `active` ; bandeau visible sous l'écran noir ; capture la
plus ancienne prise ; lecture qui inscrit un refus.

**Essais voisins à rejouer.**
- unit : `public-screen`.
- unit-web : `session-console`, `session-console-meeting-id`, `mandat-b1-console`, `tl3-memoire-session`, `ux-repere-session`.
- e2e : les tiens, `meetings-public-screen`, `mandat-b1-console`, `mandat-b4-dossier-seance`, `meetings-slides`,
  `meetings-slide-page`, `recordings-micro`, `audit-audio-interruption`.

## 6. Contrat, migration, droit, taille

- **Contrat** : aucun. **Migration** : aucune. **Droit** : aucun.
- Seul l'état relayé à la fenêtre publique gagne un champ facultatif (`src/main/public-screen.ts`, hors des contrats d'API).
- **Taille : S.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet.
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Écris ta note : ligne couverte, fichiers, commandes et résultats, choix à confirmer, phrases du guide, limites.
4. Pousse ta branche.
5. Termine par un message court : branche, hash complet de la tête, statut.
