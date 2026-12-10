# Consigne de la tranche ti-invitation (mandat D-288, réunion créée depuis une invitation de partenaire, vague 9)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `docs/chantiers/mandat-autonomie/livraisons/ti-invitation.md`.
- Taille : M. Passage au registre : CH-371.
- Cadrage : `cadrage/v8-inventaire-reste.md` (A7) ; notes `livraisons/r3-avant.md` (modalité et lien), `r1-sources.md`. Cette consigne
  prévaut.
- Décisions : D-289 Q4 (poste seul ; rien n'est écrit chez le tiers), D-299, D-308 (lien d'accès hors du dossier exporté), Q5 ouverte
  (aucune plateforme privilégiée, aucun service tiers payant).

**Tranches parallèles (vague 9).** r1-panne (CH-369), rd-4g (CH-370), ti-invitation (CH-371), doc-f (CH-372), deck-doc-g (CH-373),
x-e (CH-374), x-b4 (CH-375), atelier (CH-376) : fichiers deux à deux disjoints. Ne touche à aucun fichier attribué à une autre tranche
(liste dans `docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 9 »).

## 1. Geste et critère

**Geste.** Claire reçoit l'invitation `.ics` d'un partenaire (Teams, Zoom, Meet ou autre) ; depuis « Planifier une réunion », elle
l'importe : titre, date, heure, lien d'accès et plateforme reconnue sont repris dans la réunion du projet. « Avant la séance » dit ce
qu'on peut obtenir de cette plateforme (« à qualifier » tant qu'aucun fichier réel n'a été joué) et propose un message à copier pour
demander à l'hôte son compte rendu ou sa transcription. Un compte rendu d'une séance sans source orale le dit.

**Lignes.** TI-0 (partie `.ics`), TI-Autre, TI-5, S18 (parcours de la situation).

## 2. Fichiers attribués

- `src/core/connectors/ics.ts` : lecture de `URL`, `LOCATION`, `CONFERENCE`, `X-MICROSOFT-SKYPETEAMSMEETINGURL` (ajout seul ; l'écriture
  ICS et CalDAV existantes inchangées).
- Règle pure neuve sous `src/core/meetings/` (plateforme d'après le lien ; capacités).
- `src/core/contracts/api/meetings.ts` (ajout seul ; **seule tranche** qui le modifie pendant la vague) ; au besoin méthode neuve dans
  `src/backend/modules/meetings/{index,service}.ts` (jamais `generateMinutes` ni `publishMinutes`), entrées de `catalog.ts`,
  `domains.ts`, `profiles.ts`, `recovery-fields.ts` décrites en passage.
- `src/renderer/features/meetings/MeetingsTab.tsx` (dialogue « Planifier une réunion »), `BeforeSession.tsx`.
- `src/core/meetings/minutes.ts` : mention « séance sans source orale » seulement.
- `docs/guide/09-reunions-enregistrements.md` (seule tranche responsable du guide 09 pendant la vague ; pose aussi les phrases que
  r1-panne, rd-4g et atelier te transmettront par la coordination).
- Fichiers `.ics` fictifs sous `tests/fixtures/` ; essais neufs `mandat-ti-invitation*`.

## 3. Règles

- CTRL-5 avec CF-FINALISATION (`ics.ts`) : vérifie le registre.
- Fichier `.ics` hostile ou mal formé : refus nommé, rien d'écrit ; taille bornée.
- Le lien d'accès suit D-308 (gardé au fichier, retiré du dossier exporté) : vérifie que la règle existante le couvre.

## 4. Recette

Unitaire (lecture des quatre champs, plateformes, fichier hostile) ; intégration si méthode neuve ; e2e : importer une invitation Teams
fictive, lire la plateforme et le message à copier ; panne : fichier illisible. Voisins : `mandat-r3-avant*`, `ics*`, `caldav*`,
`meetings*`, `mandat-s36a*` (export).

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
