# Consigne de la tranche r1-panne (mandat D-288, panne du micro dite à la salle, vague 9)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris : base, branche, préparation).

- Note : `docs/chantiers/mandat-autonomie/livraisons/r1-panne.md`.
- Taille : S. Passage au registre : CH-369.
- Cadrage : `cadrage/v8-inventaire-reste.md` (A1) ; notes `livraisons/r1-public.md`, `r1-sources.md`. Cette consigne prévaut ;
  numéros de ligne à revérifier.
- Décisions : D-42, D-296 (trois phrases seulement à l'écran public), D-289 Q4.

**Tranches parallèles (vague 9).** r1-panne (CH-369), rd-4g (CH-370), ti-invitation (CH-371), doc-f (CH-372), deck-doc-g (CH-373),
x-e (CH-374), x-b4 (CH-375), atelier (CH-376) : fichiers deux à deux disjoints. Ne touche à aucun fichier attribué à une autre tranche
(liste dans `docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 9 »).

## 1. Geste et critère

**Geste.** Pendant une séance, le micro tombe en panne (périphérique débranché, flux coupé) : l'écran public de la salle passe à
« Enregistrement interrompu », et la console de séance le dit au chef de projet. Quand la capture reprend, l'écran repasse à
« Enregistrement en cours ».

**Critère.** Un intervalle de panne **ouvert** (`CaptureSummary.gaps`, cause `panne` ou `device` selon le contrat existant) sur la
capture la plus récente donne `interrompue`, même si le statut de la capture est encore `active`. Les trois phrases et le relais
public (`PublicState.collecte`) ne changent pas. Aucun nom, aucune heure à l'écran public. RD-4b (suite de r1-public).

## 2. Fichiers attribués

- `src/renderer/features/meetings/collection-state.ts` (règle pure).
- `src/renderer/features/meetings/SessionConsole.tsx` : lecture des captures seulement (l. 150 environ).
- `src/renderer/features/recordings/MeetingRecordingPanel.tsx` : l. 140 à 160 environ (cause `device`), rien d'autre.
- `tests/unit-web/mandat-r1-public-ecrans.test.ts`, `tests/e2e/mandat-r1-public.spec.ts` (ajouts), essais neufs `mandat-r1-panne*`.
- Guide 09 : tenu par ti-invitation ; ta phrase va dans ta note (« Phrases du guide pour la coordination »).

## 3. Règles

- Aucun contrat, aucune migration. Si `gaps` ne porte pas l'information d'un intervalle ouvert, arrête-toi et décris le passage exact.
- Le son du poste (RD-0e) n'est pas de cette tranche.

## 4. Recette

Essais rouges d'abord (unit-web de la règle : intervalle ouvert, fermé, plusieurs captures). E2e : capture simulée, panne, reprise ;
panne quand l'écran public est fermé (rien ne casse). Voisins : `mandat-r1-*`, `mandat-r3-micro*`, `mandat-b1-console*`, unit-web des
réunions.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
