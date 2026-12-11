# Consigne de la tranche heures (mandat D-288, heures de réunion dans l'agenda exporté, vague 11)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/heures.md`. Taille : M. Registre : CH-385.
- Cadrage : `cadrage/v8-inventaire-lots2.md` (V8-heures ; écart L2bis-A4, partie sans messagerie). Cette consigne prévaut.
- Décision : **D-306** (messagerie : relais SMTP avec invitation .ics d'abord). Cette tranche fait l'agenda exporté (ICS et CalDAV) ;
  l'invitation envoyée par courriel (iMIP) n'en fait pas partie.

**Tranches parallèles (vague 11).** heures (CH-385), r4-propositions (CH-386), b3-editeur (CH-387), x-c-connecteurs (CH-388),
natif-vues (CH-389), jalon-ferme (CH-390) : fichiers deux à deux disjoints. tablettes-e2e (CH-391) viendra après leur intégration. Ne
touche à aucun fichier attribué à une autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 11 »). Rappel du propriétaire
(2026-12-10) : Project OS est un logiciel local pour le chef de projet seul, sans serveur ; « backend » désigne la partie locale de
l'application (`src/backend`). Rien n'est encore en usage : prends la solution la plus propre, sans compatibilité à préserver.

## 1. Gestes et critères

1. **Heures de la réunion (L2bis-A4).** Claire donne une heure de début et de fin à une réunion (facultatives : une réunion sans heure
   reste « journée entière », comme aujourd'hui). L'écran refuse une fin avant le début, en le disant.
2. **Agenda exporté.** Le fichier ICS et la publication CalDAV reprennent ces heures (`DTSTART`/`DTEND` avec fuseau ; poste en
   Europe/Paris par défaut, fuseau du poste lu, jamais supposé), avec **le même identifiant** (`UID`) et une `SEQUENCE` qui monte à chaque
   déplacement. Une réunion déplacée remplace l'ancienne entrée, sans doublon, dans un agenda qui relit le fichier.
3. **Avant la séance.** L'heure apparaît dans la liste des réunions et dans « Avant la séance ».

## 2. Fichiers attribués

- `src/core/contracts/api/meetings.ts` (ajout seul ; seule tranche), `src/backend/modules/meetings/service.ts`, `migrations.ts` du module
  réunions (ajout seul).
- `src/core/connectors/ics.ts`, `src/core/connectors/calendar.ts`, `src/backend/modules/connectors/caldav.ts`.
- `src/renderer/features/meetings/MeetingsTab.tsx`, `BeforeSession.tsx`.
- `docs/guide/12-connecteurs-assistants.md` (partie agenda) ; phrases du guide 09 dans ta note. Essais neufs `mandat-heures*`.

## 3. Règles

- CTRL-5 avec CF-FINALISATION pour `caldav.ts` : vérifie le registre.
- Une nouvelle migration a son empreinte posée par la coordination (`tests/unit/migrations-frozen.test.ts`) : donne-la dans ta note.
- Pas de conversion d'heure « à la main » : une seule fonction pure de mise en forme, essayée à l'heure d'été et d'hiver.

## 4. Recette

Unitaire de l'ICS (heure, fuseau, journée entière, `SEQUENCE`, échappement), intégration (réunion déplacée deux fois : même `UID`,
`SEQUENCE` 0, 1, 2 ; CalDAV simulé), e2e : poser l'heure, exporter, relire le fichier. Voisins : `ics*`, `calendar*`, `caldav*`,
`meetings*`, `mandat-r3-avant*`, `mandat-ti-invitation*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
