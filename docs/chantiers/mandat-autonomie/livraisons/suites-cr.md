# Livraison suites-cr — suites du compte rendu (mandat D-288, vague 12, CH-392 ; D-310 Q6, Q7, Q8)

- Branche `claude/project-thread-1ts7bw` (branche désignée par la session du fil, COMMUN § 6), base
  `8d48dfaa6` (`claude/mandat-autonomie-cp`). Registre : CH-392. Tranche parallèle : x-c-titre (CH-393), fichiers disjoints.
- Statut : **livré sur la branche, non intégré**. « Terminé » attend l'intégration et la vérification sur le produit assemblé.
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
   figurerait plus aujourd’hui dans « Réserves ouvertes » (état actuel : Levée). ».

## Règles retenues (propositions de la tranche, à confirmer si besoin)

- **« Pendant la réunion » (Q7)** : changement d'état **le jour de la réunion** (date locale du poste ; toute date si la réunion n'a pas
  de date), **après l'inscription** du point, la réunion **n'étant pas close** (ni tenue ni annulée) à ce moment-là ; dernier changement
  d'état de cette fenêtre, vers un état de catégorie `done`. Ordre lu sur l'heure d'origine des événements (`at`, puis le rang à heure
  égale), jamais le rang local seul (relecture, point 4). Lu de l'historique (`events`), rien de stocké.
- **« Jour de la réunion » (Q8)** : l'état relevé est celui de la **publication de la version 1** (texte de la dernière génération,
  à jour par construction puisque la publication refuse un brouillon périmé). **Limite** : un compte rendu publié pour la première fois
  après une levée faite à une réunion suivante reprend l'état de ce jour-là, pas celui de la réunion (relecture, point 3). Reconstituer
  l'état à la date de la réunion depuis l'historique serait possible (titres, champs et états), plus lourd ; non fait.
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
| Q8 état du jour gardé, V2 sans régénérer, changement en mots | intégration (2 essais Q8) ; e2e ; tablettes B2 |
| B1 et B2 de tablettes-e2e | `tests/e2e/mandat-l2bis-tablettes.spec.ts` : l'annotation « constat » est remplacée par des attentes (ligne de levée dans le brouillon et dans la pièce envoyée de R-2 ; encadré « état du jour », pas de bandeau « Données modifiées », RS-1 dans la V2 envoyée du comité 1). **Constats B1 et B2 : attendu vérifié.** |

Mutations (une à la fois, restaurées) : état du jour ignoré → Q8 rouge ; réunion close comptée « pendant » → 2 rouges ; empreinte non
relevée à la V1 → Q8 rouge ; borne du jour retirée → « autre jour » rouge ; levées gardées dans l'empreinte après la V1 → « renommé »
rouge.

## Contrat et migration

- Contrat `src/core/contracts/api/meetings.ts`, **ajout seul** : `Participant.email` facultatif ; `PARTICIPANT_EMAIL_MAX`,
  `participantEmailSchema` ; paramètre facultatif `email` de `meetings.addParticipant` et `meetings.updateParticipant` (absent :
  inchangée ; `null` : retirée) ; `MinutesDraft.dayState` facultatif et type `MinutesDayState` (`since`, `changes`).
- Ligne proposée pour `docs/CONTRACTS.md` § 8 : « 2026-12-11 — mandat D-288, suites-cr (CH-392) : `meetings.ts`, ajout seul : adresse
  facultative d'un participant (`Participant.email`, `participantEmailSchema`, `email` dans `meetings.addParticipant` et
  `meetings.updateParticipant`) ; état du jour gardé par le compte rendu (`MinutesDraft.dayState`, `MinutesDayState`). »
- Migration **`meetings.0011_participant_email_day_items`** (ajout seul) : `meeting_participants.email` (NULL sans adresse, 3 à 254
  caractères) ; `meeting_minutes.day_items` (JSON `[{ key, body }]` des sections « éléments » relevé à la version 1, NULL ailleurs ;
  lu du brouillon répliqué, jamais recalculé au rejeu). Empreinte pour `tests/unit/migrations-frozen.test.ts` (liste `INTEGRATED`, à
  poser par la coordination) :
  `'meetings.0011_participant_email_day_items': '2ff75faad3f28a69811a71861b00d67164da89e0e7b9d525fc49c11d33aa9af6'`.

## Export anonymisé, droits, journal

- `meeting_participants.email` : **retirée de l'export anonymisé** (`WITHHELD_COLUMNS` de `src/backend/modules/backup/anonymize.ts`,
  une ligne) ; table `meeting_participants` entrée à `INVENTAIRE` de `tests/integration/sav-anon-inventaire.test.ts` (id, meeting_id :
  identifiants ; position : nombre ; role : texte libre ; attendance : technique ; name et account_id déjà traités) et attente
  `treated('meeting_participants', 'email')`.
- `meeting_minutes.day_items` : **texte libre** (lignes d'éléments : titres, champs choisis, qui peuvent porter un nom) ;
  `meeting_minutes` n'est pas à l'inventaire colonne par colonne : la colonne passe par le remplacement général comme `sections`.
- Droits : l'adresse se lit par `meetings.get` et s'écrit par `addParticipant`/`updateParticipant` (droits des participants). Jamais
  remise à un invité (`guest.ts` reprend les participants champ par champ). Journal : seulement « (adresse ajoutée) », « (adresse
  modifiée) », « (adresse retirée) » et les drapeaux `withEmail`/`emailChanged`. Les paramètres d'opération (`sync_ops.params`) portent
  l'adresse comme toute donnée saisie ; ils sont déjà retirés de l'export anonymisé. La trace d'envoi garde ses destinataires (règle de
  la tranche envois, inchangée).

## Fichiers modifiés

Attribués : `src/core/contracts/api/meetings.ts`, `src/backend/modules/meetings/migrations.ts`, `src/backend/modules/meetings/service.ts`,
`src/core/meetings/minutes.ts`, `src/renderer/features/meetings/Participants.tsx`, `MinutesPanel.tsx`,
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
- `MinutesRegenerateConflicts.tsx` et `MeetingSends.tsx` : non modifiés (inutile).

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

- Q-SCR-1 (limite) : faut-il reconstituer l'état « du jour de la réunion » depuis l'historique quand le compte rendu est publié pour la
  première fois après des changements ? Recommandation : non pour la V1 (publication rapide après la réunion, cas courant).
