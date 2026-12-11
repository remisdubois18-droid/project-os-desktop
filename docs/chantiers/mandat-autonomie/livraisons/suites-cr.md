# Livraison suites-cr — suites du compte rendu (mandat D-288, vague 12, CH-392 ; D-310 Q6, Q7, Q8)

- Branche `claude/project-thread-1ts7bw` (branche désignée par la session du fil, COMMUN § 6), base
  `8d48dfaa6` (`claude/mandat-autonomie-cp`). Registre : CH-392. Tranche parallèle : x-c-titre (CH-393), fichiers disjoints.
- Statut : **livré sur la branche, non intégré** ; relance 1 (moment C) traitée, voir « Relance 1 » en fin de note. « Terminé » attend l'intégration et la vérification sur le produit assemblé.
- Données fictives dans tous les essais (Claire, Marie Martin, Directrice générale des services, relais SMTP simulé).
- Niveau retenu : 2 (Opus, effort moyen) : règles métier et données sur plusieurs modules ; relecture par un agent Opus distinct.

## Ce que le chef de projet peut faire

1. **Adresse d'un participant (Q6).** Dans **Participants** (préparation et tenue), Claire peut noter une **Adresse électronique
   (facultative)** à l'ajout, puis l'ajouter, la modifier ou la retirer (champ vidé) sur chaque ligne (bouton **Enregistrer**). Dans
   l'envoi du compte rendu (panneau **Envoyer le compte rendu (messagerie du projet)** de la réunion, et boîte **Envoyer par courriel**
   d'une communication qui cite une réunion), **Ajouter les participants** ajoute les adresses connues aux destinataires déjà saisis,
   sans doublon, et dit en mots : « 1 adresse ajoutée aux destinataires. 1 participant n’a pas d’adresse : Directrice générale des
   services. ». Aucune adresse n'est exigée ; rien ne part sans l'aperçu exact et l'accord.
2. **Réserve levée dite au compte rendu (Q7).** Quand un élément inscrit à l'ordre du jour passe à un état « terminé » pendant la
   réunion (depuis la liste ou depuis sa fiche : même geste `items.transition`), le brouillon propose sous le point, dans « Faits et
   échanges » : « Réserve RS-1 « Test hors ligne non fait » levée le 11/12/2026 » (type, référence, titre, libellé de l'état en
   minuscules, date). C'est du texte du brouillon : Claire le corrige ou le supprime ; une régénération ne ramène pas une ligne
   supprimée (fusion r1-regen) ; rien n'est publié sans elle.
3. **Correction d'un compte rendu passé (Q8).** Dès la version 1 publiée, le compte rendu garde l'état des sections « éléments »
   (ex. « Réserves ouvertes ») relevé à cette publication. Une levée plus tard ne retire plus la réserve ; la version 2 (coquille
   corrigée) se publie **sans régénération imposée** ; une régénération volontaire garde aussi cet état. Un encadré le dit : « Ce compte
   rendu garde l’état des éléments liés au jour de la réunion (relevé à la publication de la version 1, le …) : une correction ne le
   change pas. » puis « Rien n’a changé depuis. » ou la liste des changements, par exemple « RS-1 « Test hors ligne non fait » ne
   figurerait plus aujourd’hui dans « Réserves ouvertes » (état actuel : Levée). ». **Relance 1** : en régénérant, une case décochée
   par défaut, **Reprendre l’état d’aujourd’hui des éléments liés (sinon le compte rendu garde celui du jour de la réunion)**, permet
   de prendre l'état actuel, qui devient alors l'état gardé ; l'encadré dit « … repris à votre demande le … » et le journal
   « Brouillon régénéré … — état des éléments liés repris à aujourd’hui ».

## Règles retenues (propositions de la tranche, à confirmer si besoin)

- **« Pendant la réunion » (Q7)** : changement d'état **le jour de la réunion** (date locale du poste ; toute date si la réunion n'a pas
  de date), **après l'inscription** du point, la réunion **n'étant pas close** (ni tenue ni annulée) à ce moment-là ; dernier changement
  d'état de cette fenêtre, vers un état de catégorie `done`. **Relance 1** : si ce changement tombe aussi dans la fenêtre d'une autre
  réunion où l'élément est inscrit (deux comités le même jour), il n'est rattaché qu'à la réunion dont la séance était la dernière
  tenue sur ce poste à ce moment-là, le même jour (journal de séance, `meeting_session_log`, propre au poste) ; sinon **aucune ligne**
  (« dans le doute »). Ordre lu sur l'heure d'origine des événements (`at`, puis le rang à heure
  égale), jamais le rang local seul (relecture, point 4). Lu de l'historique (`events`), rien de stocké.
- **« Jour de la réunion » (Q8, D-311)** : décision du propriétaire (Q-SCR-1, carte Q11, « Reconstitué au jour de la réunion »),
  appliquée en relance 2 : tant que la version 1 n'est pas publiée, les sections « éléments » lisent l'état de chaque élément à la
  **fin du jour de la réunion** (minuit suivant, fuseau du poste), reconstitué depuis son historique ; la version 1 fixe ce texte.
  Rien n'est deviné : historique absent, trou ou élément créé après ce jour → état actuel, dit en mots dans l'encadré.
- Après la version 1, l'empreinte de la source n'inclut plus l'état des objets des sections « éléments » ni les levées proposées
  (renommer ou supprimer l'élément levé ne force pas à régénérer). Les autres données (notes, participants, propositions, titres des
  points) rendent toujours le brouillon périmé, comme avant.
- Les phrases des changements comparent ligne à ligne (référence `XX-n`) le texte gardé et le texte actuel. Un élément illisible pour le
  compte apparaît « ne figurerait plus » (limite, espace d'équipe seulement).

## Lignes couvertes et preuves

| Critère | Preuve |
| --- | --- |
| Q6 adresse facultative, jamais au journal, refus d'une adresse mal formée, n'entre pas dans le CR ni ne le périme | intégration `tests/integration/mandat-suites-cr.test.ts` (Q6, 2 essais) ; e2e `tests/e2e/mandat-suites-cr.spec.ts` |
| Q6 « Ajouter les participants » | unitaire `tests/unit/mandat-suites-cr.test.ts` (2) ; e2e (destinataires, mots dits, second clic sans doublon, relais reçoit la V2 aux bonnes adresses) |
| Q7 ligne proposée, modifiable, supprimable ; jour, inscription, clôture | intégration (5 essais Q7) ; e2e (levée depuis la liste, ligne à l'écran et dans la V1) ; tablettes B1 |
| Q8 état du jour gardé, V2 et V3 sans régénérer, changement en mots, reprise explicite de l'état d'aujourd'hui | intégration (2 essais Q8, dont V3 et reprise puis V4) ; e2e (case « Reprendre l’état d’aujourd’hui ») ; tablettes B2 |
| Relance 1 : levée et deux comités le même jour | intégration : séance de B tenue → ligne à B seule ; aucune séance → aucune ligne |
| Relance 1 : export anonymisé réel | intégration : `backup.exportData` en clair (adresse présente) puis anonymisé (adresse et nom absents du fichier) |
| B1 et B2 de tablettes-e2e | `tests/e2e/mandat-l2bis-tablettes.spec.ts` : l'annotation « constat » est remplacée par des attentes (ligne de levée dans le brouillon et dans la pièce envoyée de R-2 ; encadré « état du jour », pas de bandeau « Données modifiées », RS-1 dans la V2 envoyée du comité 1). **Constats B1 et B2 : attendu vérifié.** |

Mutations (une à la fois, restaurées) : état du jour ignoré → Q8 rouge ; réunion close comptée « pendant » → 2 rouges ; empreinte non
relevée à la V1 → Q8 rouge ; borne du jour retirée → « autre jour » rouge ; levées gardées dans l'empreinte après la V1 → « renommé »
rouge.

## Contrat et migration

- Contrat `src/core/contracts/api/meetings.ts`, **ajout seul** : `Participant.email` facultatif ; `PARTICIPANT_EMAIL_MAX`,
  `participantEmailSchema` ; paramètre facultatif `email` de `meetings.addParticipant` et `meetings.updateParticipant` (absent :
  inchangée ; `null` : retirée) ; `MinutesDraft.dayState` facultatif et type `MinutesDayState` (`since`, `retaken`, `changes`) ;
  paramètre facultatif `todayState: true` de `meetings.generateMinutes` (relance 1).
- Ligne proposée pour `docs/CONTRACTS.md` § 8 : « 2026-12-11 — mandat D-288, suites-cr (CH-392) : `meetings.ts`, ajout seul : adresse
  facultative d'un participant (`Participant.email`, `participantEmailSchema`, `email` dans `meetings.addParticipant` et
  `meetings.updateParticipant`) ; état du jour gardé par le compte rendu (`MinutesDraft.dayState`, `MinutesDayState`) ; reprise de
  l'état d'aujourd'hui en régénérant (`todayState` de `meetings.generateMinutes`). »
- Migration **`meetings.0011_participant_email_day_items`** (ajout seul) : `meeting_participants.email` (NULL sans adresse, 3 à 254
  caractères) ; **relance 1** : l'état gardé passe de `meeting_minutes` (immuable : impossible à reprendre) au brouillon :
  `meeting_minutes_drafts.day_items` (JSON `[{ key, body }]` des sections « éléments ») et `day_items_at` (moment du relevé), posés à la
  version 1 et à la reprise demandée, NULL avant ; lus du texte de génération transporté, jamais recalculés au rejeu. Empreinte pour
  `tests/unit/migrations-frozen.test.ts` (liste `INTEGRATED`, à poser par la coordination ; **remplace** celle de la première remise) :
  `'meetings.0011_participant_email_day_items': 'ed7bcfcfc0435d30418b9b882a55a5384b638c594140925a7706307ada9b70d0'`.

## Export anonymisé, droits, journal

- `meeting_participants.email` : **retirée de l'export anonymisé** (`WITHHELD_COLUMNS` de `src/backend/modules/backup/anonymize.ts`,
  une ligne) ; table `meeting_participants` entrée à `INVENTAIRE` de `tests/integration/sav-anon-inventaire.test.ts` (id, meeting_id :
  identifiants ; position : nombre ; role : texte libre ; attendance : technique ; name et account_id déjà traités) et attente
  `treated('meeting_participants', 'email')`.
- `meeting_minutes_drafts.day_items` : **texte libre** (lignes d'éléments : titres, champs choisis, qui peuvent porter un nom) ;
  `day_items_at` : date. `meeting_minutes_drafts` n'est pas à l'inventaire colonne par colonne : ces colonnes passent par le
  remplacement général comme `sections`.
- Droits : l'adresse se lit par `meetings.get` et s'écrit par `addParticipant`/`updateParticipant` (droits des participants). Jamais
  remise à un invité (`guest.ts` reprend les participants champ par champ). Journal : seulement « (adresse ajoutée) », « (adresse
  modifiée) », « (adresse retirée) » et les drapeaux `withEmail`/`emailChanged`. Les paramètres d'opération (`sync_ops.params`) portent
  l'adresse comme toute donnée saisie ; ils sont déjà retirés de l'export anonymisé. La trace d'envoi garde ses destinataires (règle de
  la tranche envois, inchangée).

## Fichiers modifiés

Attribués : `src/core/contracts/api/meetings.ts`, `src/backend/modules/meetings/migrations.ts`, `src/backend/modules/meetings/service.ts`,
`src/core/meetings/minutes.ts`, `src/renderer/features/meetings/Participants.tsx`, `MinutesPanel.tsx`, `MinutesRegenerateConflicts.tsx`
(relance 1 : case de reprise),
`src/renderer/components/send-by-mail/SendByMail.tsx`, `tests/e2e/mandat-l2bis-tablettes.spec.ts` (B1, B2), essais neufs `mandat-suites-cr*`.

**Hors attribution, déclarés** (aucun ne touche x-c-titre) :
- `src/core/meetings/fingerprint.ts` (lecteur de la source : levées et état du jour dans l'empreinte) ;
- `src/renderer/features/mailsend/MinutesMailPanel.tsx` (le panneau d'envoi de la réunion, où se tape « Destinataires » : bouton
  ajouté et `projectId` facultatif au formulaire) ;
- `src/backend/modules/backup/anonymize.ts` (une ligne) et `tests/integration/sav-anon-inventaire.test.ts` (classement, consigne § 3) ;
- neufs : `src/core/meetings/participants-mail.ts` (+ export dans `src/core/meetings/index.ts`),
  `src/renderer/components/send-by-mail/AddParticipants.tsx`.
- Dans `mandat-l2bis-tablettes.spec.ts`, en plus de B1/B2 : la date de R-2 passe de « aujourd'hui + 7 » à « aujourd'hui » (la réunion
  est tenue le jour même dans l'essai ; la règle du jour de la réunion l'exige pour B1).
- `MeetingSends.tsx` : non modifié (inutile).

## Commandes exécutées et résultats

Préparation selon COMMUN § 6 : toutes les étapes réussies (historique complet, Electron, Access, Rust 1.90.0 et lecteur ONE natif et
wasm, bubblewrap présent, build).

- `npx vitest run tests/unit/` : 11 980 verts, 49 sautés, **1 rouge attendu** : `migrations-frozen` (complétude : la migration
  `meetings.0011` n'est pas encore dans `INTEGRATED`, empreinte ci-dessus pour la coordination). Joué avant les corrections de relecture,
  qui ne touchent aucune migration.
- Intégration et unitaires voisins (après corrections) : `mandat-envois*`, `mandat-heures*`, `mandat-r1-*`, `meetings*`, `sav-anon*`,
  `mandat-suites-cr`, `essai-seance-reserve`, `scr-a3-minutes-items`, `mandat-r2-*`, `tests/unit/minutes*`, `meetings*`,
  `mandat-suites-cr`, `unit-web/bao9-*`, `mandat-envois-bloc` : **48 fichiers, 417 verts**. Plus tôt, `mandat-r3-*`, `mandat-r4-*`,
  `mandat-ti-invitation`, `sondages-reunion*`, `backup-anonymisation`, `mandat-anon-v2`, `mandat-b4-dossier-seance`, `unit-web`
  (comptes rendus, envois) : verts.
- e2e, l'un après l'autre, après corrections : `mandat-suites-cr` 1, `mandat-l2bis-tablettes` 1, `mandat-envois` 1, `mandat-heures` 1,
  `mandat-r1-panne` 2, `mandat-r1-public` 3, `mandat-r1-regen` 2, `mandat-r1-sources` 3, `meetings-invite` 2, `meetings-public-screen` 2,
  `meetings-slide-page` 1, `meetings-slides` 2, `meetings` 3 : **24 verts**.
- `npm run typecheck` : vert. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : aucun chevauchement.

## Relecture indépendante (agent Opus en lecture seule, sans mes conclusions)

Retenu et corrigé : « pendant la réunion » trop large (borné au jour de la réunion, essai neuf) ; levées dans l'empreinte après la V1
(retirées, essai neuf) ; ordre par rang local au rejeu (heure d'origine) ; lignes d'éléments reconnues par une référence `XX-n` ;
champ adresse en texte (`inputMode="email"`) pour que le refus du produit, en français, s'affiche ; zone d'annonce permanente pour
« Ajouter les participants ». Écrits ici sans changement : état relevé à la V1 (limite ci-dessus) ; `day_items` texte libre ; fichiers
hors attribution ; lecteur aux droits limités ; contrôle de l'export réel de l'adresse fait par la constante seulement.

## Phrases pour les guides

- Guide 09 (réunions) : « Vous pouvez noter l’adresse d’un participant ; elle est facultative. À l’envoi du compte rendu, « Ajouter les
  participants » reprend les adresses connues et vous dit qui n’en a pas. » — « Quand une réserve inscrite à l’ordre du jour est levée le
  jour de la réunion, le brouillon propose une ligne « Réserve … levée le … » sous le point : gardez-la, corrigez-la ou supprimez-la. »
- Guide 12 (compte rendu) : « Une fois la version 1 publiée, le compte rendu garde l’état des éléments liés relevé ce jour-là : corriger
  une coquille ne change pas les réserves qu’il dit ouvertes. Si l’état a changé depuis, un encadré vous le dit. »

## Points ouverts

- Q-SCR-1 : tranchée par le propriétaire (D-311, « Reconstitué au jour de la réunion ») ; faite en relance 2.

## Relance 1 (moment C de la coordination, 2026-12-11)

1. **Faux positif A/B** : corrigé (rattachement par le journal de séance, sinon aucune ligne) ; deux essais d'intégration ; mutation
   « rattachement ignoré » → 2 rouges.
2. **Reprendre l'état d'aujourd'hui** : fait (case à la régénération, `todayState`, état gardé déplacé au brouillon), dit en mots dans
   l'encadré et au journal ; essai d'intégration (V4 publiée sans RS-1) et e2e ; mutation « reprise ignorée » → rouge.
3. **V3** : essai (V3 garde l'état de la V1 ; l'état gardé et son moment ne changent pas).
4. **Export anonymisé réel** : essai `backup.exportData` en clair puis anonymisé.
5. `AddParticipants.tsx` : `setTimeout` retiré ; zone d'annonce permanente gardée.
6. Q-SCR-1 : non reposée ; choix actuel gardé (puis tranchée, voir relance 2).

Recette rejouée après la relance : intégration et unitaires voisins (`mandat-envois*`, `mandat-heures*`, `mandat-r1-*`, `meetings*`,
`sav-anon*`, `mandat-suites-cr`, `essai-seance-reserve`, `scr-a3-minutes-items`, `mandat-r2-*`, `mandat-anon-v2`,
`backup-anonymisation`, `unit/minutes*`, `unit/meetings*`, `unit/mandat-suites-cr`, `unit-web/bao9-*`, `mandat-envois-bloc`,
`mandat-r1-regen-ecrans`, `minutes-motif`) : **52 fichiers verts, 636 essais** ; un seul rouge attendu, `migrations-frozen`
(complétude, empreinte ci-dessus). e2e un par un : `mandat-suites-cr` 1, `mandat-l2bis-tablettes` 1 et les 11 voisins (22 essais) :
**tous verts**. `npm run typecheck` vert, `lint:boundaries` conformes, `lint:overlaps` aucun chevauchement.

## Relance 2 (D-311, 2026-12-11)

Base : `claude/mandat-autonomie-cp` à be3ad3ee1 (fusionnée). **Aucune migration modifiée** (empreinte meetings.0011 inchangée).

1. **État reconstitué au jour de la réunion** (`service.ts` : `meetingDayEnd`, `stateAtDayEnd`, `itemsAtMeetingDay`, appelés par
   `minutesInput`) : une fois le jour de la réunion passé et tant qu'aucun état n'est gardé, chaque élément lié prend l'état où le
   mène son historique (état de création de l'événement `created`, puis chaque changement d'état, ordre `at` puis rang) à la fin de
   ce jour. Réunion sans date, ou jour pas encore fini : état actuel (identique). Le brouillon reste à jour quand le jour passe
   (empreinte calculée sur l'état reconstitué) ; une levée le lendemain ne force pas la régénération.
2. **Rien n'est deviné** : pas d'événement de création, changement qui ne part pas de l'état connu, chaîne qui n'aboutit pas à l'état
   actuel, ou élément créé après ce jour → état actuel gardé, et `MinutesDraft.dayGaps` (phrases) affiché dans un encadré
   (`data-day-gaps`, `MinutesPanel.tsx`). Après la version 1, la phrase dit « le compte rendu garde l'état connu lors de la rédaction
   de la version 1 » ; rien après une reprise demandée.
3. Inchangé : case « Reprendre l'état d'aujourd'hui », V2 publiable sans régénérer, encadré des changements (texte : « reconstitué
   depuis leur historique, fixé à la publication de la version 1 le … »). Guide 09 mis à jour (paragraphe du compte rendu).
4. **Essais** (`tests/integration/mandat-suites-cr.test.ts`, 3 nouveaux, horloge simulée) : V1 publiée le 4 pour une réunion du 1er,
   réserve levée le 2 → « RS-1 … état : Ouverte » dans la V1, brouillon non périmé, changement dit en mots ; levée le soir même →
   comptée ; historique absent, troué (deux formes) → état actuel et phrases exactes. **Mutations**, chacune rouge : borne de fin du
   jour ignorée (2 rouges) ; contrôle « le changement part de l'état connu » retiré (1) ; contrôle « aboutit à l'état actuel » retiré
   (1) ; élément sans création deviné (1). *(Corrigé en relance 3 : l'ordre `at` puis rang, la branche « créé après le jour »
   et le contrôle « jour pas encore fini » n'avaient pas d'essai ; ils en ont un désormais.)*

Recette : intégration `mandat-suites-cr` 14/14 ; groupe voisin vitest (146 fichiers réunions, compte rendu, anonymisation, envois,
heures, migrations) **1 529 essais verts** (migrations-frozen vert désormais) ; e2e `mandat-suites-cr` et `mandat-l2bis-tablettes`
verts, 11 e2e voisins (22 essais) verts ; `typecheck` vert, `lint:boundaries` conformes, `lint:overlaps` aucun chevauchement.

Fichiers : `src/backend/modules/meetings/service.ts`, `src/core/contracts/api/meetings.ts` (champ facultatif `dayGaps`),
`src/renderer/features/meetings/MinutesPanel.tsx`, `tests/integration/mandat-suites-cr.test.ts`, `docs/guide/09-reunions-enregistrements.md`
(hors attribution, phrase écrite par la coordination à l'intégration), cette note. Limite : l'encadré `data-day-gaps` n'a pas d'e2e
(un élément sans historique ne se fabrique pas par l'interface) ; il est couvert par l'essai d'intégration. `docs/DECISIONS.md` (D-311)
laissé à la coordination.

## Relance 3 (relecture indépendante de la relance 2, 2026-12-11)

Base : `claude/mandat-autonomie-cp` à 20ba51b06 (fusionnée). **Aucune migration modifiée** ; le contenu JSON de
`meeting_minutes_drafts.day_items` devient `{ sections: [{ key, body }], gaps }` (rien n'est en usage).

1. **Titre et champs aussi** (`itemAtDayEnd`, remplace `stateAtDayEnd`) : titre, état, chaque champ et suppression sont rejoués depuis
   l'événement de création, dans l'ordre `at` puis rang. Une donnée dont un changement ne part pas de la valeur connue, ou dont la
   chaîne n'aboutit pas à la valeur actuelle, garde sa valeur actuelle ; l'encadré le dit pour ce que la ligne affiche (titre, état,
   champs à rôle et champs choisis par la section : « le champ « Acteur » »).
2. **Supprimés** : les sections lisent aussi les éléments liés supprimés ; supprimé après la fin du jour → gardé dans le compte rendu ;
   supprimé avant → absent ; illisible et supprimé → absent, avec la phrase « … a été supprimé et son historique ne permet pas de
   retrouver son état au jour de la réunion : il n'est pas repris. »
3. **Éléments créés par une proposition** (`resultItems`) : reconstitués de la même façon une fois le jour passé (avant comme après la
   V1) ; une modification le lendemain ne périme plus le brouillon. Un tel élément créé après le jour (validation tardive) n'est pas
   signalé : c'est attendu.
4. **Essais ajoutés** (`tests/integration/mandat-suites-cr.test.ts`, 20 au total) : titre et champ « Acteur » au jour de la réunion,
   champ troué ; supprimé le lendemain / le soir même / illisible ; proposition renommée le lendemain ; ordre des heures d'origine
   (changement reçu plus tard, daté du jour de la réunion) ; créé après le jour ; réunion du jour avec un élément sans historique ;
   élément lié après la V1. **Mutations, toutes rouges** (11) : ordre par rang seul (1), branche « créé après » retirée (1), contrôle
   « jour pas fini » retiré (1), propositions non reconstituées (1), trous recalculés après la V1 (2), champs non suivis (1),
   supprimés non lus (1), borne de fin du jour ignorée (6), « part de la valeur connue » retiré (1), « aboutit à la valeur actuelle »
   retiré (2), élément sans création deviné (2).
5. **Trous après la V1** : relevés à la publication de la V1 avec le texte gardé (`day_items.gaps`), jamais recalculés sur les liens
   d'aujourd'hui ; un élément lié après la V1 n'est plus annoncé « gardé lors de la rédaction de la version 1 ».

Recette : intégration `mandat-suites-cr` 20/20 ; groupe voisin vitest 146 fichiers, **1 535 essais verts** ; e2e `mandat-suites-cr`,
`mandat-l2bis-tablettes` et 11 voisins (24 essais) **verts** ; `typecheck` vert, `lint:boundaries` conformes, `lint:overlaps` aucun
chevauchement. Fichiers : `service.ts`, `tests/integration/mandat-suites-cr.test.ts`, guide 09 (phrase), cette note.

