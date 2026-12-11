# Consigne de la tranche rd-0e (mandat D-288, son du poste capté pendant une visio tierce, vague 10)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/rd-0e.md`. Taille : M (proche de L). Registre : CH-382.
- Cadrage : `cadrage/v8-inventaire-reste.md` (A3) ; notes `livraisons/r3-micro.md`, `r3-avant.md`, `r1-panne.md` (passages 1 et 2),
  `rd-4g.md`. Cette consigne prévaut.
- Décisions : D-289 Q4 (poste seul) ; accord d'enregistrement existant (aucune capture sans lui).

**Tranches parallèles (vague 10).** x-t-essais (CH-379), s06-versions (CH-380), doc-h2 (CH-381), rd-0e (CH-382), envois (CH-383),
b3-notes (CH-384) : fichiers deux à deux disjoints, sauf `documents/service.ts` partagé par fonctions nommées entre s06-versions et
doc-h2. Ne touche à aucun fichier attribué à une autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 10 »). Rappel du
propriétaire (2026-12-10) : Project OS est un logiciel local pour le chef de projet seul, sans serveur ; « backend » désigne la partie
locale de l'application (`src/backend`).

## 1. Gestes et critères

1. **Son du poste (RD-0e ; RD-2b en partie).** Pendant une réunion tenue dans l'outil de visio d'un autre, Claire capte aussi le son du
   poste (voix entendues dans le casque), sous l'accord d'enregistrement ; la source est choisie avant la séance (micro seul, ou micro et
   son du poste). Choix de la session, à écrire : son mêlé au micro ou piste à part, distinguée dans la provenance.
   **Limite connue** : sous Linux, Electron ne capte pas le son du système (Windows et macOS 14.2+ seulement). L'e2e Linux prouve la garde
   (aucune image, son refusé hors capture armée), les refus et le mélange avec un flux simulé ; la preuve réelle reste Q12.
2. **Suites de r1-panne** (te sont attribuées) : passage 1 (pause puis panne du micro : fermer la pause, ouvrir une panne, la salle lit
   « interrompu ») et passage 2 (panne enregistrée même si un envoi de morceau a échoué avant).

## 2. Fichiers attribués

- `src/backend/app/media-gate.ts` (règle `allows` étendue pendant une capture armée seulement), `src/main/main.ts`
  (`setDisplayMediaRequestHandler` : son `loopback`, image refusée).
- `src/renderer/features/recordings/MeetingRecordingPanel.tsx`, `capture-lifecycle.ts`, `MeetingPreparationChecks.tsx`.
- `src/core/contracts/api/recordings.ts` (ajout seul ; seule tranche), `src/backend/modules/recordings/service.ts` (`pauseCapture` et la
  capture ; pas la transcription).
- `docs/guide/09-reunions-enregistrements.md` (seule tranche responsable du guide 09 pendant la vague). Essais neufs `mandat-rd-0e*`,
  `tests/unit/media-gate.test.ts` (ajouts).

## 3. Recette

Unitaire (garde des médias : refus hors capture armée, image toujours refusée), intégration (pause puis panne ; panne après envoi échoué),
e2e (source choisie, flux simulé, écran de la salle). Voisins : `media-gate*`, `mandat-r1-*`, `mandat-r3-*`, `mandat-rd-4g*`, `recordings*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
