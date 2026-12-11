# Livraison ti-invitation — réunion créée depuis l'invitation `.ics` d'un partenaire ; plateforme, capacités, demande de compte rendu à l'hôte (mandat D-288, vague 9, CH-371)

- Branche `claude/project-thread-70wm3z` (branche désignée par la session du fil, COMMUN § 6), base `6a8f3df1860e73a21479901aa3460b4e06a32912`
  (`claude/mandat-autonomie-cp`).
- Lignes : **TI-0** (partie `.ics`), **TI-Autre**, **TI-5**, **S18** (parcours de la situation).
- Décisions respectées : D-289 Q4 (poste seul, rien n'est écrit chez le tiers), D-299, D-308 (lien d'accès hors du dossier exporté),
  Q5 ouverte (aucune plateforme privilégiée, aucun service tiers), Q7 (message à copier, pas d'envoi direct).
- Données fictives dans tous les essais (Claire, Marie Martin ; liens Teams, Zoom, Meet fictifs ; domaines `*.example.invalid`).
- **Statut : livré sur la branche après la relance 1** (TI-0 partie .ics, TI-Autre, TI-5 dont la mention « séance sans source
  orale », S18). Non intégré : « terminé » attend l'intégration et la vérification sur le produit assemblé. La version initiale
  (« partiel ») est gardée ci-dessous ; la section « Relance 1 » dit ce qui a changé.

## Ce que le chef de projet peut faire

Dans **Réunions → Planifier une réunion**, Claire clique **Importer une invitation (.ics)…** et choisit l'invitation Teams reçue d'un
partenaire : l'objet, la date, la modalité « À distance » et le lien sont repris dans le dialogue, avec « Plateforme reconnue d'après le
lien : Microsoft Teams. » ; elle vérifie et planifie. Dans **Préparation → Avant la séance**, elle lit ce qu'elle peut obtenir de la
plateforme (« à qualifier ») et copie un message prêt pour demander à l'hôte son compte rendu ou sa transcription.

## Lignes couvertes et preuves

| Ligne | Ce qui est fait | Preuve |
| --- | --- | --- |
| TI-0 (.ics) | `parseIcs` lit `URL`, `LOCATION`, `CONFERENCE`, `X-MICROSOFT-SKYPETEAMSMEETINGURL` (ajout seul, champs facultatifs présents seulement s'ils sont écrits) ; `readInvitation` : titre, date, heure, fuseau, lien jugé par la règle unique (`meetingAccessLink`), plateforme ; ordre de préférence : lien Teams d'Outlook, `CONFERENCE`, `URL`, adresse écrite dans `LOCATION` (ponctuation de fin retirée) ; refus nommés : trop gros (512 Kio, contrôlé avant lecture), pas un agenda, octet nul, aucune réunion, annulation (`STATUS:CANCELLED` ou `METHOD:CANCEL`), plusieurs réunions ; lien `javascript:` ou `file:` écarté sans être recopié ; titre borné à 500 ; récurrence dite | unit `mandat-ti-invitation` (24) ; unit-web `mandat-ti-invitation-ecrans` (lecture du fichier, refus avant lecture, coupure de lecture, résumé) ; intégration `mandat-ti-invitation` (réunion créée comme le dialogue : titre, date, « À distance », lien, heure dans la description ; Journal sans le code du lien) ; e2e `mandat-ti-invitation` |
| TI-Autre | Table des capacités (enregistrement, transcription, compte rendu de l'hôte) : « à qualifier » pour Teams, Zoom, Meet, Webex ; « sans source » pour une autre plateforme ou sans lien ; « prouvé » réservé à `PROVEN_PLATFORMS`, vide (Q12) | unit ; unit-web ; e2e (trois « à qualifier ») |
| TI-5 | Message à copier (objet, titre, date, plateforme ; jamais le lien), **Copier le message** par le processus principal (`shell.copySecret`, presse-papiers vidé ensuite) ; « Project OS n'écrit rien chez l'hôte » | unit ; unit-web ; e2e (presse-papiers relu = message) |
| TI-5 (mention) | `buildMinutes` : section réservée `_sans_source_orale` « Source du compte rendu » quand `withoutSpokenSource` est vrai et qu'aucun texte parlé n'est repris | unit (mention, position, absente avec texte parlé, absente sans le drapeau). **Non branchée** : passage n° 1 |
| S18 | Parcours : fichier illisible refusé, deux réunions refusées, invitation Teams lue, seconde invitation aux liens hostiles (lien et modalité de la première effacés), retour à Teams, Planifier, « Avant la séance » (plateforme, capacités, message copié), compte rendu publié et exporté sans le lien | e2e `mandat-ti-invitation.spec.ts` |

Non couvert : relevé M365 (`onlineMeeting.joinUrl`, compte réel, (c)) ; lien de Google Meet écrit seulement en `X-GOOGLE-CONFERENCE` ou dans
`DESCRIPTION` (hors des quatre champs de la consigne) ; accès limité (aucune méthode neuve : tout passe par `meetings.schedule` et
`shell.copySecret`, déjà classés).

## Changements visibles

1. Dialogue **Planifier une réunion** : bouton **Importer une invitation (.ics)…** (fenêtre de fichiers du système), phrase d'aide, refus
   en alerte, résumé « Invitation lue : « … », le JJ/MM/AAAA à HH:MM (fuseau …) ; plateforme : … ». Sous le lien d'accès (collé ou importé),
   « Plateforme reconnue d'après le lien : … ». Une réunion libre est planifiée (une réunion prévue choisie avant est quittée).
2. L'heure de l'invitation est reprise dans le champ de **description** de la réunion (« Heure de l'invitation : 14:00 (fuseau Romance
   Standard Time). ») quand le type de réunion a un rôle `description` ; jamais le lien.
3. **Avant la séance** : bloc « Plateforme et compte rendu de l'hôte », seulement pour une réunion « À distance », « Hybride » ou avec un
   lien. Une réunion en salle sans lien, ou « Non précisé » sans lien, est inchangée (essayé).

## Contrat et migration

Aucun changement du contrat (`src/core/contracts/api/meetings.ts` non touché) ; aucune méthode neuve ; aucune migration. Ligne proposée
pour `docs/CONTRACTS.md` § 8 : aucune. La règle neuve est `src/core/meetings/invitation.ts` (pure). `ParsedEvent` (`ics.ts`, noyau)
gagne quatre champs facultatifs.

## Fichiers modifiés

- `src/core/connectors/ics.ts` (lecture, ajout seul) ; `src/core/meetings/invitation.ts` (neuf) ; `src/core/meetings/minutes.ts` (mention) ;
- `src/renderer/features/meetings/MeetingsTab.tsx` (dialogue) ; `src/renderer/features/meetings/BeforeSession.tsx` (bloc de l'hôte, `PlatformLine`) ;
- `docs/guide/09-reunions-enregistrements.md` (« Préparer une réunion », « Avant la séance ») ;
- essais `tests/unit/mandat-ti-invitation.test.ts`, `tests/integration/mandat-ti-invitation.test.ts`,
  `tests/unit-web/mandat-ti-invitation-ecrans.test.ts`, `tests/e2e/mandat-ti-invitation.spec.ts`, fichiers fictifs
  `tests/fixtures/mandat-ti-invitation/*.ics` (8) ; cette note.

## Commandes exécutées et résultats

- Préparation (COMMUN § 6 et complément de la coordination) : jouée ; `prepare-access.mjs` a d'abord reçu un HTTP 429, réussi au second
  essai ; `bubblewrap` installé après `apt-get update`.
- Rouge sur la base (arbre jetable `git worktree`, essais et fichiers fictifs seuls) : les trois fichiers vitest rouges (module
  `invitation` absent) ; avec la seule règle neuve copiée sur la base : **7 rouges / 24** (champs de lien de `ics.ts`, mention de
  `minutes.ts`, intégration) ; e2e sur la base construite : **rouge** (bouton « Importer une invitation (.ics)… » absent).
- Après : `npx vitest run` des trois fichiers : **31 / 31 verts** ; voisins (`mandat-r3-avant*`, `ics*`, `caldav*`, `meetings*`,
  `mandat-s36a*`, `formats-ics-import`, `connectors-ics-read`, `connectors-caldav`, `mandat-croise-s36a2-r3-avant`, `scr-seance*`,
  `cr-modele*`, `mandat-r1*`, `mandat-r2*`) : **53 fichiers, 549 / 549 verts**.
- `npx vitest run tests/unit/` (avant les corrections de relecture) : 11 713 verts, 2 rouges (`formats-matrix`, `formats-pieces` :
  Bubblewrap absent) ; rejoués après installation de Bubblewrap : **44 / 44 verts** (1 ignoré, attendu).
- `npm run typecheck` : vert ; `npm run lint:boundaries` : conformes ; `npm run lint:overlaps` : aucun chevauchement.
- e2e (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`) : `mandat-ti-invitation`,
  `mandat-r3-avant-seance`, `meetings`, `meetings-invite`, `meetings-public-screen`, `mandat-s36a1-dossier-projet`,
  `mandat-s36a2-dossier-relu` : **11 / 11 verts** ; après les corrections : `mandat-ti-invitation` et `mandat-r3-avant-seance` **2 / 2**.

## Mutations (une à la fois, restaurée ensuite)

| Mutation | Résultat |
| --- | --- |
| `ics.ts` : `X-MICROSOFT-SKYPETEAMSMEETINGURL` non lu | 5 rouges |
| hôte reconnu s'il « contient » le domaine | 2 rouges |
| annulation (`STATUS:CANCELLED`) ignorée | 1 rouge |
| « autre plateforme » traitée comme connue | 2 rouges |
| borne de taille retirée (règle) | 1 rouge |
| lien gardé sans jugement | 1 rouge |
| plusieurs réunions acceptées | 1 rouge |
| mention sans le drapeau | 2 rouges |
| drapeau non posé par le service (avant retrait de la ligne) | 1 rouge (intégration) |
| borne de taille retirée avant lecture (écran) | 1 rouge |
| lien dans le message à l'hôte | 1 rouge |
| mention malgré un texte parlé | 1 rouge |
| ponctuation de fin gardée dans `LOCATION` | 1 rouge |
| `METHOD:CANCEL` ignoré | 1 rouge |
| lien de l'invitation précédente gardé (dialogue) | e2e rouge |

## Relecture indépendante (agent en lecture seule)

Retenu et corrigé : lien et modalité d'une invitation précédente gardés quand la nouvelle n'a pas de lien permis (dialogue) ; invitation
précédente gardée après un refus (résumé et heure) ; ponctuation de fin d'une adresse écrite dans `LOCATION` ; `METHOD:CANCEL` ;
domaine `teams.cloud.microsoft` ; essai « texte parlé repris » ; en-tête d'essai qui annonçait un contrôle non fait. Retenu par retrait :
la ligne ajoutée à `minutesInput` (`service.ts`) sortait du périmètre (méthode existante, source de l'empreinte) et changeait
silencieusement les réunions « À distance » existantes ; elle est retirée et devient le passage n° 1, avec l'empreinte (passage n° 2).
Non retenu, écrit en limite : date et heure « telles qu'écrites » (une heure en UTC n'est pas convertie ; un fuseau Windows est montré tel
quel) ; preuve D-308 par les essais voisins seulement (voir plus bas).

## Commits

- `244b394d302bdf9bd43c377952a284914ce4633a` — règle, lecture, écrans, essais ;
- `b2e6405d82b2dd22c1f0e4a018f4469c7b3063bd` — parcours e2e S18, guide 09 ;
- `85e6adb856ddf72c18eb8e3bda60f5aa77d23343` — corrections de la relecture ;
- commit de cette note (tête de branche, donnée dans le message de fin).

## Choix de la session, à confirmer

1. **Lecture du fichier dans l'écran** (`<input type="file">`, fenêtre de fichiers du système, puis règle pure) plutôt qu'une méthode neuve
   du service : aucune entrée de `catalog.ts`, `domains.ts`, `profiles.ts`, `recovery-fields.ts` à poser ; rien n'est écrit avant
   **Planifier** (`meetings.schedule` existant). Réversible.
2. **Heure dans la description** : la fiche d'une réunion n'a pas de champ d'heure ; aucune migration. Réversible (un champ d'heure
   demanderait une décision et une migration).
3. Une invitation à **plusieurs réunions** est refusée (pas de choix de l'une d'elles) ; une **récurrence** n'est reprise qu'à sa première date.
4. La mention « sans source orale » est réservée à la modalité **« À distance »** (pas « Hybride », où le micro du poste peut capter).
5. Capacités : aucune plateforme « prouvée » (Q12) ; « sans source » pour une autre plateforme.

## Passages demandés à la coordination

1. `src/backend/modules/meetings/service.ts`, méthode privée `minutesInput`, dans l'objet rendu, après `spoken: …` : ajouter
   `...(this.details(meetingId)?.modality === 'remote' ? { withoutSpokenSource: true } : {}),`. Raison : brancher la mention TI-5. Effet
   visible : toute réunion « À distance » (modalité posée depuis r3-avant) sans texte parlé reçoit la section « Source du compte rendu » à
   sa prochaine génération. Essai à rétablir : le bloc « compte rendu : séance sans source orale » retiré de
   `tests/integration/mandat-ti-invitation.test.ts` (commit `244b394d3`, « À distance » : mention ; en salle ou sans modalité : aucune) et
   l'assertion `expect(exported).toContain('Séance sans source orale')` de l'e2e.
2. `src/core/meetings/fingerprint.ts`, `minutesSourceSnapshot` : ajouter `...(input.withoutSpokenSource ? { withoutSpokenSource: true } : {})`.
   Raison : un changement de modalité après la génération doit marquer le brouillon « données modifiées » ; écrit seulement s'il est vrai,
   les empreintes existantes ne changent pas.
3. D-308 : aucun changement demandé. Le lien importé est rangé dans la même colonne `meeting_details.access_link` que le lien collé ;
   les essais voisins `mandat-s36a1`, `mandat-s36a2`, `mandat-croise-s36a2-r3-avant` (verts) couvrent son retrait du dossier exporté.
   La description ne reçoit que l'heure.

## Phrases du guide pour la coordination

Aucune (guide 09 posé dans la tranche). Aucune phrase reçue de r1-panne, rd-4g ou atelier pendant la tranche.

## Questions pour le propriétaire

Aucune bloquante. À regrouper si utile : faut-il un vrai champ « heure » sur une réunion (aujourd'hui l'heure de l'invitation va dans la
description) ?

## Limites

- **Q12** : aucun poste Windows, aucune invitation réelle de Teams, Zoom ou Meet, aucun fichier réel d'enregistrement ou de transcription
  d'une plateforme joué ; les invitations sont fabriquées d'après la norme et les formes connues.
- Date et heure gardées telles qu'écrites dans l'invitation (limite déjà écrite du lecteur) : une heure en UTC n'est pas convertie ; un
  fuseau Windows (« Romance Standard Time ») est montré tel quel.
- Le message copié passe par `shell.copySecret` (presse-papiers vidé ensuite) : c'est le seul accès au presse-papiers du moteur de rendu.
- Lien de Google Meet écrit seulement en `X-GOOGLE-CONFERENCE` ou dans `DESCRIPTION` : non lu (hors consigne).

## Relance 1 (moment C : « prête avec corrections »)

Base de la relance : `2060d2438038ca02598a26ab8623fbbef51e0295`. Commit : `49be6921c191efed360582fb34c80df227d2e174` (puis le commit de
cette section).

| Point | Fait | Preuve |
| --- | --- | --- |
| 1. Passages n° 1 et 2 attribués | `service.ts` : la seule ligne de `minutesInput` (`withoutSpokenSource` pour la modalité « À distance ») ; rien d'autre dans ce fichier. `fingerprint.ts` : `withoutSpokenSource` dans `minutesSourceSnapshot`, écrit seulement s'il est vrai. Assertion e2e « Séance sans source orale » rétablie ; guide 09 : la phrase sur la section « Source du compte rendu » est désormais vraie | intégration : « À distance » → mention ; en salle, **hybride**, sans modalité → aucune ; modalité changée après la génération → brouillon « données modifiées » ; e2e `mandat-ti-invitation` (export HTML : mention, sans le code du lien) |
| 2. Heure en UTC | Convertie vers l'heure du poste (`Intl.DateTimeFormat`, fuseau du poste ; un fuseau peut être donné pour les essais) ; la date suit ; `fromUtc` ; phrase « (heure du poste, convertie depuis UTC) ». Heure avec `TZID` : gardée telle qu'écrite | unit : 23:30Z → 15/01 00:30 à Paris, 14/01 18:30 à New York ; `TZID` inchangé ailleurs |
| 3. Série avec exception | `parseIcs` lit `RECURRENCE-ID` (champ facultatif `recurrenceId`) ; à UID égal, l'événement principal remplace une exception gardée en premier (problème dit) ; sinon, première occurrence comme avant | unit : fichier `serie-exception.ics` (exception écrite avant la série) → « Point hebdomadaire », 02/02/2027 10:00, Teams, récurrence dite |
| 4. Liens dans `DESCRIPTION` et `X-GOOGLE-CONFERENCE` | `X-GOOGLE-CONFERENCE` lu (`googleConference`) et placé après `CONFERENCE` ; dans `DESCRIPTION`, seules les adresses d'une plateforme reconnue (domaine exact) sont candidates ; parmi les liens permis, le premier d'une plateforme reconnue l'emporte sur un lien « autre » (page d'agenda en `URL`) | unit : `teams-description.ics` (Teams hors Outlook, lien d'aide et `URL` d'agenda écartés), `google-agenda.ics` (lien d'aide Google écarté ; `X-GOOGLE-CONFERENCE` seul suffit), description à lien « autre » ou piégé → aucun lien |
| 5. Copie simple | Aucune méthode de copie simple n'existe (`shell.ts` n'a que `shell.copySecret`) : gardé, remarque maintenue dans « Limites » | — |

**Changements visibles ajoutés.** Résumé de l'invitation : « à HH:MM (heure du poste) » pour une heure en UTC. Une réunion « À distance »
existante dont le brouillon a été généré avant cette tranche est signalée « données modifiées » (empreinte) et reçoit la mention à la
régénération ; les autres réunions gardent leur empreinte. `parseIcs` : à UID égal, l'événement principal d'une série remplace une
exception écrite avant lui (import `.ics` et CalDAV : mêmes UID, aucun essai voisin rouge).

**Commandes et résultats.**
- Rouge d'abord, sur `2060d2438` avec les seuls essais et fichiers fictifs neufs : **8 rouges / 34** (UTC, exception, DESCRIPTION,
  Google, mention en intégration, empreinte, et l'ancienne attente UTC de `zoom.ics`).
- Après : fichiers de la tranche **39 / 39 verts** (unit 31, intégration 3, unit-web 5) ; voisins
  (`mandat-r3-avant*`, `ics*`, `caldav*`, `meetings*`, `mandat-s36a*`, `imports-*`, `mandat-r1*`, `mandat-r2*`, `mandat-r4*`, `scr-seance*`,
  `cr-modele*`) : **74 fichiers, 817 verts, 25 ignorés** ; tout fichier qui cite `fingerprint`, `generateMinutes` ou `parseIcs` :
  **259 fichiers, 3 167 verts** (1 échec attendu, 40 ignorés, inchangés) ; `typecheck` vert ; `lint:boundaries` conformes ;
  `lint:overlaps` aucun chevauchement ; e2e `mandat-ti-invitation`, `mandat-r3-avant-seance`, `meetings` (3), `mandat-s36a1`,
  `mandat-s36a2` : **7 / 7 verts**.

**Mutations de la relance** (une à la fois, restaurée) : ligne de `minutesInput` neutralisée → 2 rouges ; empreinte sans le drapeau →
1 rouge ; UTC non converti → 3 rouges ; exception gardée → 1 rouge ; tout lien de la description pris → 1 rouge ; `X-GOOGLE-CONFERENCE`
ignoré → d'abord vert (le lien était aussi dans la description), essai ajouté (description retirée), puis 1 rouge ; préférence au lien
reconnu retirée → 1 rouge ; description ignorée → 2 rouges.

**Choix de la session, à confirmer.** Conversion vers le fuseau **du poste** (pas d'un fuseau du projet) ; un `TZID` (même Windows,
« Romance Standard Time ») n'est pas converti, puisque le lecteur ne lit pas les règles `VTIMEZONE` : l'heure écrite est reprise.

**Passages demandés à la coordination.** Aucun (n° 1 et 2 posés par la tranche, sur attribution de la relance).

**Limites.** Inchangées, sauf : l'heure en UTC est convertie ; un fuseau `TZID` reste montré tel qu'écrit.
