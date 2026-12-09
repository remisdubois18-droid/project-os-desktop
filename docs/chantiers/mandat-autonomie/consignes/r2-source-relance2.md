# Relance 2 de la tranche r2-source (CH-357)

Consigne de la coordination, après la relecture de conformité de ta relance 1 (tête `f43baf768`) : **conforme avec réserves**. R0, R2,
R3, R4, R6 et R8 sont faits ; R1 et R5 avec réserves ; R7 partiel.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/r2-source.md`. Ne fusionne rien.
Un commit par point au moins. Rejoue le § 5 de ta consigne (e2e (a), (b), (c)) et `tests/unit/onglets-projet-garde.test.ts`.

**Extension d'attribution (CH-357)** : `tests/unit/onglets-projet-garde.test.ts`, une entrée de `EXCEPTIONS` seulement.

## R1. Garde du brouillon ancien avant tout changement

`setMinutesMode` (`MinutesProcessing.tsx:191`) passe avant la garde du brouillon ancien (`:196`) : brouillon ancien, choix « Mes
notes », clic → le choix change, rien n'est régénéré, et la publication est refusée (l'empreinte inclut le mode,
`src/core/meetings/fingerprint.ts:24`). Fais la garde avant le changement de choix : sur un brouillon ancien, rien n'est écrit. Essai
unit-web (aucun `setMinutesMode` ni `generateMinutes`) et mutation.

## R2. État « brouillon ancien » relu

L'état `old_draft` reste affiché jusqu'au redémarrage, même après « Régénérer à partir de la réunion » ; l'étape affiche aussi
« Brouillon : Brouillon ancien : … ». L'état se relit du brouillon (comme les autres états) ; texte de l'étape sans redite. Essai
unit-web.

## R3. Une seule règle « texte avec repères de temps » (CH-12)

`rangeHasTiming` réécrit `hasTimings` (`meetings/service.ts:1586`, déjà lue par `ReviewPanel` et `SpokenText.tsx:238`) ; les deux
divergent sur un segment de durée nulle (instant connu tu). Emploie la règle existante (ou exporte-la d'un module pur que tu tiens),
sans copie. Essai sur un segment de durée nulle.

## R4. Onglet « Propositions » de la réunion dans l'e2e

L'e2e passe la garde par le clavier selon la position (`mandat-r2-source.spec.ts:147-150`), contournement que la garde range à part.
Reviens au clic direct sur l'étape « Propositions » de la barre de la réunion, et ajoute l'entrée d'`EXCEPTIONS` sur le modèle de
`tests/e2e/meetings.spec.ts` (`motif: 'Propositions'`, nombre exact, raison : étape de la barre de la réunion, `MeetingView.tsx`, pas la
barre du projet).

## R5. Note et guide

- Note périmée l. 21, 158 et 198 (lecture par `FEATURES`) ; choix à confirmer : liste finale numérotée, sans compte contradictoire.
- Phrase du guide 09 « Après la clôture… » : ajoute le cas « aucun choix » ; reprend R1 (brouillon ancien : rien n'est changé).

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
