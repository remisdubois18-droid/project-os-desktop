# BAO-9 — Envoi par courriel des communications et des comptes rendus depuis leur onglet

- **Préalables** : aucun pour l'étape 1 (elle n'emploie que des méthodes d'API existantes) : **lancée maintenant**.
  Étape 2 : **plus tard, dans une session à part** ; la demande D1 (contrat `connectors.mailPreviewSend` /
  `connectors.mailSend` élargi par la coordination) doit être acceptée et le contrat publié ; l'entrée CH de la
  coordination (fichiers nouveaux dans la zone CF et passages sur `mail-service.ts`, `mail-wire.ts`,
  `microsoft/service.ts`, `microsoft/handlers.ts`, `index.ts`) doit être inscrite au registre ; l'étape 2 se règle aussi
  avec SAV-ANON-COURRIELS (résumé `sent` de la messagerie, voir « Précisions »).
  *(Orchestrateur, moment A, D-262.)* **Préalables de l'étape 2 remplis** : D1 acceptée (champs facultatifs `meetingId` et
  `minutes` de `connectors.mailPreviewSend` / `connectors.mailSend`, `attachment` dans `MailSendPreview` ; tu en es le
  seul titulaire pendant l'étape et tu écris l'entrée au journal § 8 de `docs/CONTRACTS.md`) ; passages de CH-138 accordés
  tels que cette fiche les nomme ; aucune session de SAV-ANON-COURRIELS n'est active : D3 (nom du fichier joint dans `data`
  de l'événement `sent`) reste une demande, l'orchestrateur l'applique à l'intégration.
- **Branche** : `claude/bao-9-envoi-courriel`
- **UC** : UC-39 (connecteurs messagerie et Microsoft 365 : envoi confirmé, trace), UC-25 (texte prérempli aux valeurs
  réelles du projet, envoyé tel qu'il est montré), UC-32 (compte rendu publié envoyé en pièce jointe)
- **État** : actif — session lancée le 2026-11-19 (D-259) ; étape 1 intégrée par l'orchestrateur dans l'assemblage D-260 (2026-11-20), relue ; étape 2 (pièce jointe par SMTP, niveau 3) **livrée sur la branche le 2026-11-20** (D-262), à intégrer et vérifier par l'orchestrateur sur le produit assemblé ; défaut de l'export Word porté en demande D8 ;
  relance D-264/D-265, étape R-1 (phrase type préremplie, modifiable, dans les deux panneaux) **livrée sur la branche le
  2026-11-20**, à intégrer ; étape R-2 (réglages de l'espace et du projet, niveau 3) **livrée sur la branche le 2026-11-20**,
  à intégrer et vérifier par l'orchestrateur sur le produit assemblé; relance 1 de R-2 (constats m1 à m5 de la relecture de niveau 3) **livrée sur
  la branche le 2026-11-20**, à intégrer
- **Niveau du modèle** : décidé par la coordination (2026-11-19) : **étape 1, niveau 1** (Opus 5.5, effort moyen) :
  écran seulement, sur des chemins d'envoi déjà gardés (aperçu exact, accord, empreinte) ; **étape 2, niveau 3**
  (Fable 5.2), plus tard : elle modifie le chemin d'envoi SMTP lui-même (accord et empreinte qui couvrent une pièce jointe, fichier de
  travail temporaire, adresses des destinataires = données personnelles envoyées hors du poste).
- **Mission** : Réponses du propriétaire (2026-11-19, D-259, mot pour mot) : il a coché « Courriel et marchés » parmi les
  outils primordiaux et « Duplication, agile, alertes » parmi les outils utiles. Ligne BAO-9 du relevé
  (`docs/revue/RELEVE_BOITE_A_OUTILS_2026-11-18.md`, l. 38) : « Envoi par courriel des communications et des comptes rendus
  depuis leur onglet (destinataires, pièce jointe) » ; manque relevé : « SMTP existant mais non relié (`mail-service.ts`) ; à
  relier aussi à Outlook (déjà validé) » ; valeur ★★★.

  Ce qui existe déjà [V, tête `4963815d`] et **ne se réécrit pas** (règle CH-12) :
  - la messagerie SMTP d'un projet (`connectors/mail-service.ts`) : aperçu exact, envoi avec accord et empreinte, accord à
    usage unique, trace sans le texte. Elle n'est appelée que depuis la page « Connecteurs » (`MailPanel.tsx`) et n'envoie
    **aucune pièce jointe** ;
  - Microsoft 365 (CONN-M365, CONN-M365-2, clos) : courriel depuis le compte de la personne, avec, **sur l'écran d'une
    réunion**, une version publiée du compte rendu en pièce jointe (`MicrosoftMeetingPanel.tsx`, panneau « Outlook ») ;
  - l'onglet « Communications » (COM-1a, COM-1b, clos) : textes aux valeurs réelles du projet, bouton **Copier** seulement.

  À construire, en deux étapes **livrables seules**, dans l'ordre :
  1. **Envoyer une communication depuis son onglet.** À côté de « Copier », un bouton « Envoyer par courriel ». La personne
     choisit la voie : la messagerie du projet (SMTP) ou son compte Outlook (Microsoft 365), selon ce qui est relié. Elle saisit
     les destinataires (adresses complètes), voit l'aperçu exact du message rendu par le serveur, coche son accord, puis envoie.
     Avec Outlook, si la communication cite une réunion qui a un compte rendu publié, elle peut le joindre (option existante
     `minutes` de `connectors.m365MailPreview`). Aucune voie d'envoi nouvelle : seulement les méthodes existantes.
  2. **Compte rendu par la messagerie du projet (SMTP), en pièce jointe.** Sur l'écran d'une réunion, un panneau « Envoyer
     le compte rendu (messagerie du projet) » joint une version publiée, Word ou page web, comme le fait déjà Outlook. Le
     chemin SMTP existant reçoit la pièce jointe ; la fabrication du fichier est **la même** que pour Outlook (partagée, pas
     recopiée). Après l'étape 2, la communication peut aussi joindre le compte rendu par SMTP.

  Règles fixes (consignes de la coordination) : **aucun envoi sans accord de la personne** (aperçu exact, case d'accord,
  empreinte, à chaque envoi) ; l'envoi reste **facultatif** : sans compte relié, « Copier » marche comme aujourd'hui et rien
  d'essentiel ne dépend d'un serveur ; aucune seconde voie d'envoi.

## Résultats attendus

- Étape 1 — Sans aucun compte relié : le bouton « Envoyer par courriel » dit pourquoi il ne peut pas envoyer (« Aucune
  messagerie reliée à ce projet ni compte Outlook connecté : voyez la page Connecteurs ») ; « Copier » est inchangé. Essai :
  `tests/unit-web/bao9-*.test.tsx` (rendu sans compte) et l'e2e `communications.spec.ts` existant reste vert.
- Étape 1 — Avec un compte SMTP du projet (serveur simulé `tests/helpers/simulated/mail-server.ts`) : l'aperçu montre le
  message que le serveur reçoit **octet pour octet** ; sans case cochée, aucun appel `connectors.mailSend` ; après accord,
  le serveur simulé reçoit un seul message ; la trace (`connectors.mailSends`) a les destinataires et l'objet, jamais le
  texte. Essai : `tests/e2e/bao9-*.spec.ts` (parcours complet sur le produit construit).
- Étape 1 — Même parcours par Outlook (faux service Graph des essais de CONN-M365-2,
  `tests/fixtures/conn-m365/simulated-m365.ts`, lu sans le modifier), avec et sans compte rendu joint quand
  la communication cite une réunion publiée. Essai : `tests/e2e/bao9-*.spec.ts` ou `tests/integration/bao9-*.test.ts`.
- Étape 1 — Le texte envoyé est celui du format « Mail (objet + corps) » (`renderCommunication(…, 'mail')`) ; un objet vide
  est refusé avant tout appel ; une valeur « à compléter » bloque l'envoi (proposition prudente, Q2). Essais unitaires.
- Étape 1 — Les adresses des destinataires ne sont gardées nulle part par l'écran : rouvrir la boîte d'envoi donne un
  champ vide. Essai `tests/unit-web/bao9-*.test.tsx`.
- Étape 1 — Un compte sans droit d'envoi (en équipe, `connectors.mailSend` est de nature « admin ») ne voit pas la voie
  SMTP proposée (une décision « partielle » vaut « voie non proposée » : `callIfAllowed` exige « oui »), et **aucun refus n'est inscrit au Journal** (lectures par `permissionFor` / `callIfAllowed`). Essai
  d'intégration à deux comptes, avec relecture de `history.list` (genre `access_denial`).
- Étape 2 — SMTP avec pièce jointe : message `multipart/mixed` produit par `buildMessageWithAttachment` (même fonction
  qu'Outlook) ; le message reçu par le serveur simulé est égal, **octet pour octet**, au `message` de l'aperçu, pièce
  comprise ; l'empreinte couvre la pièce et la dernière version publiée : un compte rendu republié entre l'aperçu et
  l'envoi fait refuser l'envoi ; version non publiée refusée ; pièce de plus de `M365_ATTACHMENT_MAX_BYTES` refusée ; le
  dossier de travail temporaire est effacé dans tous les cas (succès, refus, erreur). Essais : `tests/integration/bao9-*`
  (serveur SMTP simulé), rouges d'abord.
- Étape 2 — La fabrication du fichier joint n'existe qu'une fois : Outlook et SMTP appellent la même aide ; les essais
  existants de CONN-M365-2 (`conn-m365-*`) restent verts sans changement.
- Les deux étapes : guide mis à jour (sections ci-dessous) ; `npm run typecheck`, `npm run lint:boundaries` verts.

## Fichiers attribués (seuls modifiables)

- `src/renderer/components/send-by-mail/**` (nouveau : boîte d'envoi commune, choix de la voie, aperçu, accord)
- `src/core/connectors/send-choice.ts` (nouveau, pur : voies d'envoi disponibles, blocages, libellés)
- `src/renderer/features/mailsend/**` (nouveau module d'interface, étape 2 : panneau de réunion « messagerie du projet »)
- `src/backend/modules/connectors/minutes-piece.ts` (nouveau, étape 2 : fabrication de la pièce jointe, sortie de
  `microsoft/service.ts`)
- `tests/unit/bao9-*.test.ts`
- `tests/unit-web/bao9-*.test.ts`
- `tests/unit-web/bao9-*.test.tsx`
- `tests/integration/bao9-*.test.ts`
- `tests/e2e/bao9-*.spec.ts`
- `tests/fixtures/bao9/**`
- `src/backend/modules/mailsend/**` (relance D-264/D-265, étape R-2 : réglages de la phrase type)
- `src/core/contracts/api/mailsend.ts` (relance D-264/D-265, étape R-2)
- `docs/chantiers/BAO-9-ENVOI-COURRIEL.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/renderer/features/registry.ts` (étape 2) : une ligne d'import et `mailsendFeature,` dans la liste, à l'emplacement
  que fixe l'orchestrateur pour les modules de D-258 et D-259 (après `peopleFeature`, à la suite des autres). Rien d'autre.
- `docs/guide/15-communications.md` : une section nouvelle « Envoyer par courriel », placée **avant** « ## Droits »
  (l. 57) ; une puce ajoutée à « ## Droits » sur le droit d'envoi. Seule phrase existante modifiable : voir « Passages
  bornés ». **Ordre fixé avec les voisins** (même point d'insertion, l. 59-62) : la puce de BAO-9 dans le paragraphe
  « Droits », puis la section de BAO-12 (« avant ## Limites connues »), puis celle de BAO-7 en fin de chapitre. La section
  dit aussi les limites : les adresses ne sont pas gardées par l'écran ; la trace d'un envoi par la messagerie du projet
  (destinataires et objet) suit le projet d'un poste à l'autre, comme aujourd'hui.
- `docs/guide/12-connecteurs-assistants.md` (étape 2) : un paragraphe ajouté à la fin de « ## Messagerie — simulé
  seulement » (l. 295-312) : envoi d'un compte rendu en pièce jointe depuis l'écran de la réunion.
- `docs/guide/09-reunions-enregistrements.md` (étape 2) : une ou deux phrases ajoutées à la fin de « ## Rédiger et publier
  le compte rendu » (avant la l. 237) qui renvoient au panneau d'envoi.

## Passages bornés

- `src/renderer/features/communications/CommunicationsTab.tsx` (COM-1a et COM-1b, clos ; la coordination accorde le
  passage) : (a) une ligne d'import du composant de `components/send-by-mail/` ; (b) dans `Editor`, **dans** le
  `<div className="comm-row">` du bouton « Copier » (l. 316-321), le composant d'envoi ajouté **après** le bouton, avec le
  projet, `renderCommunication(draft, context, 'mail')`, `rendered.missing` / `rendered.unknown`, `meetingId` et `published`
  (déjà rendus par `useCommunicationContext`, l. 190) ; (c) l'en-tête l. 1-5, qui dit « Aucun envoi ni planification » :
  phrase corrigée. Rien d'autre ; le format de copie et « Copier » ne changent pas.
- `src/renderer/features/communications/index.tsx` (même zone) : seulement l'en-tête l. 1-5 (« Aucun envoi » corrigé).
- `docs/guide/15-communications.md` (même zone) : seulement la phrase l. 18 (« L'application **n'envoie rien** … ») :
  corrigée pour dire que l'envoi est possible, facultatif, toujours après aperçu et accord.
- Étape 2 — `docs/guide/12-connecteurs-assistants.md` (section « ## Messagerie — simulé seulement ») : seulement les deux
  phrases que l'étape 2 rend fausses : « pas de pièces jointes » (l. 297-299) et « Lire des messages […] et envoyer un
  message après accord, sont prouvés seulement par des tests d'intégration » (l. 310-311). Rien d'autre.
- Étape 2 — `src/backend/modules/connectors/mail-service.ts` (zone CF, actif en pause ; passage par la coordination) :
  `outgoing` (l. 289-297), `stampOf` (l. 299-305), `previewSend` (l. 307-320) et `sendReserved` (l. 358-392) reçoivent
  la pièce jointe facultative ; `send` (l. 322-340) : seulement `await` de l'aperçu (qui devient asynchrone, l. 323) et
  passage de la pièce ; avec `buildMessageWithAttachment` de `mail-wire.ts` (l. 622) et l'aide `minutes-piece.ts` ;
  l'empreinte (l. 318) couvre la pièce et la dernière version publiée. Le constructeur (l. 76-79) reçoit les ports de lecture
  de la réunion. **Le résumé `sent` (l. 389) et `send_failed` (l. 382) ne changent pas** ; la pièce (nom, version, format,
  empreinte) va dans `data` de l'événement. Aucune migration, aucune colonne nouvelle dans `connector_mail_sends`.
- Étape 2 — `src/backend/modules/connectors/mail-wire.ts` (zone CF) : `smtpSendSession` refabrique aujourd'hui le message
  par `buildMessage(m)` (l. 698) : sans ce passage, le serveur recevrait le texte seul alors que l'aperçu montre la pièce.
  `OutgoingMail` (l. 581-588) reçoit `attachment?` et `boundary?` facultatifs ; l. 698, `buildMessageWithAttachment`
  quand ils sont là, sinon `buildMessage` inchangé. Rien d'autre.
- Étape 2 — `src/backend/modules/connectors/microsoft/service.ts` (zone CF ; CONN-M365-2 clos) : `minutesPiece`
  (l. 878-899) remplacé par un appel à `minutes-piece.ts` (même comportement, mêmes messages, même préfixe du dossier de
  travail) et l'import correspondant ; `Piece` (l. 169) et `MINUTES_CONTENT_TYPES` (l. 107-110) déplacés **sans
  changement** dans `minutes-piece.ts` et importés. Rien d'autre.
- Étape 2 — `src/backend/modules/connectors/microsoft/handlers.ts` (zone CF) : seulement `export` devant `ports` (l. 63),
  pour que la messagerie reprenne les mêmes ports sans les recopier. Rien d'autre.
- Étape 2 — `src/backend/modules/connectors/index.ts` (zone CF) : la fabrique `mail` (l. 20) et ses dix appels
  (l. 70-79, troisième argument), qui passent à `MailService` les mêmes ports de lecture que `microsoft/handlers.ts`
  (l. 63-69 : `meetings.get`, `meetings.exportMinutes` par `ctx.app.call`, contrôle d'accès du compte qui envoie compris).
  Rien d'autre.
- `src/renderer/components/icons.tsx` (zone COORD), seulement si une icône manque : des lignes d'export nommées nouvelles.

## Règles de la session (communes aux chantiers de D-259)

- Lis `CLAUDE.md`, puis `docs/ARCHITECTURE_GUARDRAILS.md`, `docs/CONTRACTS.md` (§ 7 et journal § 8), et cette fiche.
- Pars de `claude/scr-integration` ; travaille et pousse **seulement** sur ta branche (ci-dessus). Commits en français,
  terminés par les deux lignes d'attribution de la session. Aucun identifiant de modèle dans le dépôt.
- **Ne modifie que les fichiers attribués.** Un fichier « partagé » ne reçoit que **tes propres ajouts** (lignes
  nouvelles, jamais une ligne existante modifiée), annoncés au journal de cette fiche ; l'orchestrateur les fusionne.
  Tout autre besoin (contrat d'un autre, fichier d'un autre chantier, `src/main/**`, `preload`, `backend-app.ts`,
  `src/backend/modules/types.ts`, `package.json` hors ligne attribuée) : écris une **demande** dans la section
  « Demandes au coordinateur » et continue le reste.
- Essais **rouges d'abord** (garde la sortie), puis verts ; prouve au moins trois mutations tuées. `npm run typecheck`,
  `npm run lint:boundaries` et les essais touchés doivent passer ; e2e seulement par
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs`. Un seul vitest à la fois.
- Aucune dépendance obligatoire à un serveur, un cloud ou une IA pour les fonctions essentielles. Toute dépendance
  nouvelle : licence évaluée et écrite avant adoption (produit sous licence propriétaire, R-09 et R-25 : pas de GPL ni
  d'AGPL dans le produit). Le produit ne lit jamais une variable d'environnement d'essai.
- Ne touche jamais `.github/` ; aucun workflow GitHub ; aucune exécution facturable.
- Tu ne prends aucune décision métier à la place du propriétaire : un choix ouvert va en « Questions au propriétaire ».
- Fin : journal de la fiche tenu (fichiers, preuves, limites, demandes), guide mis à jour s'il est attribué ; ne touche
  ni `docs/DECISIONS.md`, ni `docs/STATUS.md`, ni le registre (l'orchestrateur les tient à l'intégration).

## Précisions du moment A pour BAO-9

**Ce qui existe et se réutilise tel quel (CH-12)**

- Méthodes d'API (contrat `src/core/contracts/api/connectors.ts`) : `connectors.mailAccounts` (l. 337, filtre `projectId`),
  `connectors.mailPreviewSend` (l. 359), `connectors.mailSend` (l. 361, `consent: true`), `connectors.mailSends` (l. 362) ;
  `connectors.m365Accounts` (l. 371), `connectors.m365MailPreview` (l. 422), `connectors.m365MailSend` (l. 424),
  `connectors.m365Sends` (l. 426). Entrées : `mailSendInput` (l. 227-232) et `m365MailInput` (l. 242-251, avec `projectId`,
  `meetingId`, `minutes`). **L'étape 1 n'ajoute aucune méthode** : pas de bloc au catalogue des droits, pas d'entrée dans
  `recovery-fields.ts`, `f3b-garde-inventaire.test.ts`, `migrations-frozen.test.ts` ni `connectors-portees.test.ts`.
- Comptes utilisables : SMTP = compte du projet non retiré, avec `smtp !== null` et `hasSecret` (`MailAccount`,
  `mail-service.ts` l. 125-140) ; Outlook = compte `mine`, `state === 'connected'`, `uses.mail` (même filtre que
  `MicrosoftMeetingPanel.tsx` l. 262).
- Aides pures à reprendre, sans les recopier : `mimeForDisplay` (`core/connectors/microsoft/mime.ts` l. 15, aperçu lisible
  du message, pièce masquée) ; `minutesReadState` et `previewBlocked` (`core/connectors/microsoft/minutes-read.ts` l. 13 et
  23) ; `renderCommunication` (`core/communications/render.ts` l. 168). Côté serveur : `validAddress`, `buildMessage`,
  `buildMessageWithAttachment` (`connectors/mail-wire.ts` l. 581-660).
- **Piège d'isolement** : `splitAddresses` et `useRun` sont dans `features/connectors/microsoft/shared.ts`, qu'un autre
  module d'interface ne peut pas importer (`scripts/check-boundaries.mjs` l. 122-127). Ne les recopie pas : demande D2
  (déplacement vers `src/core/connectors/` par la coordination). En attendant, ta boîte d'envoi n'a pas besoin de `useRun`
  (gère l'état dans le composant) ; pour `splitAddresses`, attends D2 ou écris l'appel derrière une fonction de
  `send-choice.ts` que la coordination remplacera — dis-le au journal.
- La boîte d'envoi vit dans `src/renderer/components/send-by-mail/` (pas dans un module d'interface) : elle est importée
  par l'onglet Communications (passage borné) et, à l'étape 2, par le panneau de réunion de `features/mailsend/`, monté
  par le point d'extension `meetingPanels` (`features/types.ts`, `features/registry.ts`), comme le panneau « Outlook ».
- Limite connue : `features/connectors/MailPanel.tsx` (l. 252, zone CF) garde son propre formulaire d'aperçu et d'accord ;
  ne le modifie pas. Écris au journal une demande à CF pour qu'il reprenne plus tard la boîte commune.
- Registre : `send-choice.ts` et `minutes-piece.ts` sont des fichiers nouveaux dans la zone de CF (actif, en pause) ; la
  coordination inscrit l'entrée CH correspondante (fichiers nouveaux et passages de l'étape 2).

**Droits et lectures sans trace**

- `connectors.mailPreviewSend` et `connectors.mailSend` sont de nature **admin** (`src/core/access/catalog.ts` l. 557-558) ;
  `connectors.m365MailPreview` / `m365MailSend` de nature écriture sur le projet (l. 577-578). En équipe, un responsable de
  projet n'envoie donc pas par la messagerie du projet : c'est la règle actuelle, **ne la change pas** (la grille des
  droits est reportée par le propriétaire : « on verra une fois tout le reste terminé »). Une décision « partielle »
  vaut « voie non proposée ».
- Toute lecture facultative de l'écran (comptes, droits, traces) passe par `permissionFor` / `callIfAllowed`
  (`src/renderer/components/permissions.ts` l. 70 et 80), jamais un appel « pour voir » qui inscrirait un refus au Journal
  en équipe (défaut trouvé à D-257). Note : `MicrosoftMeetingPanel.tsx` l. 258 appelle `connectors.m365Accounts` sans cette
  garde ; ne copie pas ce geste (signale-le en demande si un essai le montre).

**Contenu envoyé**

- Le texte envoyé est celui du format « Mail (objet + corps) » : objet = `rendered.subject`, corps = `rendered.body`.
  L'aperçu affiché avant l'accord est **celui que rend le serveur** (`message`), pas celui de l'écran.
- Objet vide (une communication peut en avoir un) : refus clair avant l'appel (le contrat exige `min(1)`). Corps limité à
  200 000 caractères (`mailSendInput`).
- Valeurs « à compléter » (`rendered.missing`, `rendered.unknown`) : envoi bloqué avec le message de l'onglet (Q2).
- Destinataires : adresses complètes saisies à chaque envoi (réponse « Adresses complètes » du propriétaire pour
  CONN-M365-2). La liste des personnes de l'espace n'a pas d'adresse (`core/people/index.ts`, `PersonEntry`) : n'en invente
  pas. Rien n'est gardé en plus des traces existantes (Q3) : les adresses ne sont gardées ni en `localStorage`, ni en
  préférence, ni proposées depuis `connectors.mailSends` ou `connectors.m365Sends` ; champ vide à chaque ouverture.
- Outlook : `projectId` = projet de l'onglet ; `meetingId` et `minutes` seulement si la communication cite une réunion
  publiée (`meetingId` et `published` de `useCommunicationContext`). Format proposé : Word, puis page web
  (`M365_MINUTES_FORMATS`).

**Étape 2 — pièce jointe par SMTP**

- La fabrication du fichier joint (`minutesPiece`, `microsoft/service.ts` l. 878-899 : version publiée vérifiée,
  `meetings.exportMinutes` imbriqué avec les droits du compte, dossier de travail privé effacé dans `finally`, taille lue
  sur le disque puis en mémoire) **sort** dans `connectors/minutes-piece.ts` et sert aux deux voies. Même limite
  `M365_ATTACHMENT_MAX_BYTES` (contrat l. 235-240) pour les deux, et même liste de types (`MINUTES_CONTENT_TYPES`,
  l. 107-110) : une seule règle.
- Contrat : l'élargissement de `connectors.mailPreviewSend` / `mailSend` (champs facultatifs `meetingId` et `minutes`
  seulement, et `attachment` dans `MailSendPreview`) est une **demande** (D1) : `mailSendInput` est aussi étalé dans
  `m365MailInput` (l. 243) ; ne le modifie pas toi-même. **Pas de `projectId`** : le projet est celui du compte
  (`project_id`, compte de portée projet, `index.ts` l. 45) ; une réunion d'un autre projet est refusée avant toute lecture.
- Limite à écrire et à prouver par un essai : la garde « déjà envoyé » (`mail-service.ts` l. 362-371) ne connaît pas la
  pièce ; le même texte renvoyé dans la minute aux mêmes destinataires avec une autre pièce est refusé.
- Garde `connectors-portees.test.ts` : « aucune méthode de `connectors` captée » ; ne change rien à la réplication. Le
  compte SMTP est de portée projet : vérifie que la réunion appartient au projet du compte avant toute lecture (même
  contrôle que `sender`, `microsoft/service.ts` l. 824-837).
- PIL (actif, comptes rendus) prévoit d'autres fabrications du compte rendu (modèle, PDF : `documents.createMinutesFile`,
  pas encore dans le code). BAO-9 ne joint que ce que rend `meetings.exportMinutes` (Word, page web) ; aucun autre format.
- SAV-ANON-COURRIELS (D-258) pseudonymise les destinataires et le résumé `sent` de la messagerie
  (`mail-service.ts` l. 389, citée par sa fiche) : ne change pas ce résumé. Le nom du fichier joint peut porter le titre de
  la réunion : il va dans `data` ; signale-le en demande pour l'export anonymisé (D3).

**Essais d'autres chantiers qui peuvent devenir rouges (à mettre en Demande, l'orchestrateur les adapte)**

- `tests/e2e/communications.spec.ts` et `tests/e2e/aud-3-communications.spec.ts` (rangée du bouton « Copier ») ;
  `tests/unit/conn-m365-*.test.ts` et `tests/e2e/conn-m365-ecrans.spec.ts` (étape 2, sortie de `minutesPiece`) ;
  `tests/e2e/connectors-mail.spec.ts` (constructeur de `MailService`).

**Voisins de la vague D-259**

- BAO-7 (météo et rapport) ajoute dans `CommunicationsTab.tsx` et `communications/data.ts` (lecture du dernier point,
  ouverture d'un texte précis) : ailleurs que la rangée du bouton « Copier » (l. 316-321) et que l'en-tête ; l'orchestrateur
  fusionne. Guide 15 : ordre fixé plus haut (BAO-9, puis BAO-12, puis BAO-7).
- BAO-16 (exports et impression) ajoute au guide 09 à la fin de « ### Exporter un compte rendu publié » (l. 219) ; BAO-9
  ajoute à la fin de « ## Rédiger et publier le compte rendu » (avant la l. 237). BAO-16 passe sur
  `features/meetings/MinutesPanel.tsx` : BAO-9 ne le touche pas.

## Relance D-264 (moment A du 2026-11-20)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `integ-g54` (produit assemblé de la vague D-262,
non poussé), où les étapes 1 et 2 de BAO-9 sont présentes (`src/renderer/features/mailsend/MinutesMailPanel.tsx`). Rien n'est
construit ici.

**Décision citée (D-264, mot pour mot)** : Courriel (BAO-9) : texte du message avec un compte rendu : « Phrase type modifiable ».
Ligne « À faire » de D-264 : « BAO-9 (phrase type modifiable) ». La question Q4 de cette fiche est **répondue**.

**UC** : UC-25 (texte prérempli aux valeurs réelles du projet, envoyé tel qu'il est montré), UC-32 (compte rendu publié joint),
UC-39 (envoi confirmé) ; aucun UC clos. **Niveau proposé : étape R-1 : N1, Opus 5.5, effort moyen** — texte prérempli à l'écran ; le chemin
d'envoi (aperçu exact, accord, empreinte, pièce jointe), qui avait demandé le niveau 3 à l'étape 2, **n'est pas touché**.
**Étape R-2 (réglages de l'espace et du projet) : N3, Fable 5.2** — droits de qui règle, donnée gardée et répliquée (D-265). *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*

**Ce qui change dans le produit (comportement attendu, vérifiable)**

1. Dans le panneau « Envoyer le compte rendu (messagerie du projet) », le champ « Texte » n'est plus vide : il est **prérempli
   d'une phrase type**, **modifiable** avant l'aperçu, par exemple : « Bonjour, / Vous trouverez ci-joint le compte rendu de la
   réunion « {{reunion}} » ({{version_compte_rendu}}), projet {{projet}}. / Bonne lecture. » (texte exact à écrire par la session ;
   aucune formule propre à une organisation).
2. **Valeurs réelles du projet (UC-25)** : la phrase est rendue par le moteur des communications (`renderCommunication`,
   `src/core/communications/render.ts` l. 168) avec les variables existantes `projet`, `reunion`, `version_compte_rendu`
   (`src/core/communications/model.ts` l. 50-65 ; valeurs de `context.ts` l. 163-164) ; **aucune valeur inventée** : si une valeur
   manque (réunion sans titre), la phrase type employée est celle **sans** cette valeur (variante écrite), jamais « à compléter »
   envoyé.
3. **La phrase suit le choix** : tant que la personne n'a pas touché au texte, changer la version jointe re-rend la phrase (la
   version citée est celle jointe) ; dès qu'elle l'a modifiée, le texte n'est plus jamais remplacé ; un lien « Reprendre la phrase
   type » le rétablit.
4. **Aucune donnée envoyée sans aperçu confirmé** : inchangé — le texte prérempli n'est qu'une valeur du champ ; l'aperçu exact
   rendu par le serveur, la case d'accord et l'empreinte couvrent le texte tel qu'il est (une modification après l'aperçu vide
   l'aperçu et l'accord, règle existante l. 104 du panneau) ; rien ne part au remplissage.
5. **Où elle se règle (Q5 répondue, D-265)** *(Orchestrateur, moment A, D-265, réponse du propriétaire.)* : « avoir le reglage par espace et par projet si on veut affiner ». Effet, en
   deux étapes vérifiables seules :
   - **R-1 (N1)** : phrase du produit préremplie et modifiable à chaque envoi, **dans les deux panneaux** (messagerie du projet et
     Outlook, Q6 répondue : « Oui, la même (Recommandé) ») ; rien n'est gardé ;
   - **R-2 (N3, Fable 5.2 : droits d'accès et donnée gardée qui se synchronise)** : **réglage de l'espace** (phrase par défaut) et, si
     on veut affiner, **réglage du projet** qui l'emporte ; ordre : projet, sinon espace, sinon phrase du produit ; la phrase réglée
     reste **préremplie et modifiable à chaque envoi**. Mêmes réglages pour les deux voies d'envoi.
   **Où ranger les réglages (proposition prudente, appliquée en attendant)** : un petit module serveur `mailsend` (fichiers nouveaux
   de BAO-9), une table `mailsend_phrases` (`project_id` nul = espace ; `body` ; `updated_at`, `updated_by`), **répliquée** (portée
   de l'espace pour la ligne de l'espace, portée du projet pour celle d'un projet) : une phrase d'équipe se partage comme les
   communications ; pas dans les préférences d'affichage (`ui.*`), qui sont personnelles. Écran : la phrase de l'espace dans la page
   « Connecteurs » (section de la messagerie et d'Outlook) ; celle du projet dans l'onglet « Communications » du projet (là où vivent
   les textes aux valeurs du projet), avec « Revenir à la phrase de l'espace ». La phrase emploie une **liste fermée** de variables des
   communications : `{{projet}}`, `{{reunion}}`, `{{version_compte_rendu}}`, `{{date}}` (B5) ; **toute autre variable** (même une
   variable connue des communications, comme `{{retards}}`) est **refusée à l'enregistrement** avec une phrase claire (« Variable non
   permise dans la phrase d'envoi : {{retards}}. Variables permises : projet, réunion, version du compte rendu, date. ») ; 1 000
   caractères au plus (borne proposée). *(Orchestrateur, moment A, D-265, après relecture.)*
   **Variante sans pièce jointe (m13)** : le panneau Outlook permet de ne rien joindre (« 0 : ne rien joindre »,
   `MicrosoftMeetingPanel.tsx` l. 136) ; la phrase a alors une variante **sans** mention de pièce jointe (« … le compte rendu de la
   réunion … est disponible dans le projet … »), choisie par `minutesMailBody` quand aucune version n'est jointe, réglée ou non. *(Orchestrateur, moment A, D-265, après relecture.)*
   **Règle (proposition prudente, m-c)** : quand rien n'est joint, c'est **la variante du produit sans pièce jointe** qui sert, **même si**
   une phrase est réglée par l'espace ou par le projet (une phrase réglée parle d'une pièce jointe qui n'est pas là). *(Orchestrateur, moment A, D-265, contre-relecture.)*
   **Droits (proposition prudente)** : lire la phrase effective : `r(…, 'communications', project())` ; régler celle du projet :
   `w(…, 'communications', project())` (comme `communications.update`, `catalog.ts` l. 1193) — donc, avec les rôles prédéfinis
   (`src/core/access/presets.ts` l. 34-52), un **Responsable de projet** la règle, un **Contributeur** (aucune écriture du groupe
   `communications`) et une **Observatrice** sont **refusés** (B4) *(Orchestrateur, moment A, D-265, après relecture.)* ; régler celle de l'espace : action
   d'administration `a(…)` (comme `workspace.rename`, l. 155) ; aucun groupe ni rôle nouveau ; lectures de l'écran par
   `permissionFor` / `callIfAllowed`, aucun refus inscrit.

**Fichiers attribués et passages bornés** (lignes vérifiées dans `integ-g54`)

- `src/core/connectors/send-choice.ts` (chantier, pur) : une constante de phrase type (modèle `CommunicationTemplate` : `subject`
  non employé, `body`) et une aide `minutesMailBody({ projectName, projectCode, meetingTitle, version, publishedAt, today })` qui choisit la variante et rend le texte par `renderCommunication`
  (importée, jamais recopiée, CH-12). Rien d'autre.
- `src/renderer/features/mailsend/MinutesMailPanel.tsx` (chantier) : `body` l. 83 (`useState('')`) prérempli ; un état « texte
  touché » ; re-rendu au changement de version (l. 85-95) tant que le texte n'est pas touché ; lien « Reprendre la phrase type »
  près du champ l. 181-182. Contexte : `minutesMailBody` appelle `buildCommunicationContext` (`src/core/communications/context.ts`
  l. 125, **lecture seule** de la zone COM-1, close) avec un **cockpit vide** (`progress: []`, `overdue: []`, `blocked: []`,
  `nextAction: null`, `pendingDecisions: []`, `nextMeeting: null`), `minutes: { meetingTitle, version, publishedAt, sections: [] }`
  (`ContextMinutes`, l. 34-40 ; version et date tirées des versions publiées déjà lues l. 61), `projectName` / `projectCode` et le
  jour du poste (`today`), **sans aucune lecture de plus**. `MinutesMailForm` (l. 68-77) reçoit `projectName` et `projectCode`,
  passés par `MinutesMailPanel` (l. 44-50, `ctx.project.project`) et `MinutesMailCard` (l. 53). *(Orchestrateur, moment A, D-264, après relecture.)* Rien d'autre (voies,
  aperçu, accord, envoi inchangés).
- `docs/guide/09-reunions-enregistrements.md` (partagé, phrases de BAO-9 après la l. 239) et `docs/guide/12-connecteurs-assistants.md`
  (paragraphe de BAO-9) : une phrase « texte prérempli d'une phrase type, modifiable ». Rien d'autre.
- `src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx` (CONN-M365-2, clos ; zone CF) : **passage borné accordé**
  (D-265, Q6) — `body` l. 135 (`useState('')`) prérempli par la même aide et, à R-2, par la même phrase réglée ; état « texte
  touché » et « Reprendre la phrase type » comme le panneau de BAO-9 ; et l'import. Rien d'autre (envoi Outlook inchangé). *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
- **Étape R-2** — fichiers du chantier : `src/backend/modules/mailsend/**` (module, migration `mailsend.0001_init`, service, droits
  vérifiés), `src/core/contracts/api/mailsend.ts` (`mailsend.phrase`, `mailsend.setProjectPhrase`, `mailsend.setWorkspacePhrase`),
  écran des réglages dans `src/renderer/features/mailsend/**`. Fichiers partagés (ajouts seulement) : `src/backend/modules/registry.ts`,
  `src/core/contracts/api/index.ts`, `src/core/access/catalog.ts` (un bloc BAO-9), `src/backend/modules/sync/recovery-fields.ts`
  (entrées `update(...)`), `tests/unit/migrations-frozen.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`. Passages
  bornés à accorder : l'onglet « Communications » (`src/renderer/features/communications/CommunicationsTab.tsx`, COM-1 clos : une
  section « Phrase d'envoi du compte rendu » ; **BAO-7 y attend aussi un passage**, Demande BAO-7-D6, fiche BAO-7 l. 205-206 :
  ordre proposé, **BAO-7 d'abord** (déjà inscrit), puis BAO-9 R-2, à des endroits distincts (m14) *(Orchestrateur, moment A, D-265, après relecture.)* ;
  **si R-2 est prête avant que BAO-7-D6 soit livrée, BAO-9 passe d'abord**, à des endroits distincts, et l'annonce au journal de la
  fiche BAO-7 (P-6) (m-d) *(Orchestrateur, moment A, D-265, contre-relecture.)*) et la page « Connecteurs » (zone CF : une section) ;
  `tests/integration/sav-anon-inventaire.test.ts` (CH-130, aucune session active : passage borné comme pour BAO-4) : la table et ses
  colonnes (`body` : `libre`, noms et adresses remplacés ; `updated_by` : déjà reconnu).

**Contrats partagés touchés** : R-1 aucun (`connectors.mailPreviewSend` / `connectors.mailSend` inchangés : le texte est déjà un
paramètre `body`) ; R-2 : `mailsend.ts` nouveau (BAO-9 seul) et son branchement dans `api/index.ts` (ajout).

**Essais rouges d'abord**

- Unitaires (`tests/unit/bao9-*.test.ts`) : `minutesMailBody` — réunion « Comité 3 », version 2 publiée le 18/11/2026, projet
  « P-12 — Refonte » : texte attendu écrit à la main ; réunion sans titre : variante sans le titre, aucun « à compléter » ; sans version jointe (Outlook, « ne rien joindre ») : variante sans pièce jointe (m13), **même avec une phrase réglée par l'espace
  et par le projet** (m-c) *(Orchestrateur, moment A, D-265, contre-relecture.)* *(Orchestrateur, moment A, D-265, après relecture.)* ; mutation :
  variable inconnue, valeur absente écrite « à compléter ».
- Unit-web (`tests/unit-web/bao9-*.test.tsx`) : champ prérempli ; changement de version → phrase re-rendue ; texte modifié puis
  changement de version → texte gardé ; « Reprendre la phrase type » ; aucun appel `connectors.mailPreviewSend` au remplissage.
- Intégration (`tests/integration/bao9-*.test.ts`, serveur SMTP simulé) : le message reçu est égal, octet pour octet, à l'aperçu,
  avec la phrase type (inchangé, mais avec un texte non vide).
- E2E sur le produit construit (`tests/e2e/bao9-*.spec.ts`) : ouvrir le panneau, phrase visible aux vraies valeurs, la modifier,
  aperçu, accord, envoi ; le serveur simulé reçoit le texte modifié. (Rappel : D8, export Word lent, toujours ouvert : employer la
  page web.)
- Deux postes : R-1 **sans objet** ; **R-2** : phrase du projet et phrase de l'espace réglées sur A, reçues sur B
  (`tests/integration/bao9-*-deux-postes.test.ts`) ; réglage concurrent sur A et B : la règle du point (dernier reçu ou conflit
  ordinaire d'une ligne répliquée, à suivre telle qu'elle est) ; panneau de B prérempli de la phrase reçue.
- R-2, droits (intégration) : **Responsable de projet** règle la phrase du projet, pas celle de l'espace ; **Contributeur** et
  **Observatrice** refusés pour la phrase du projet (sans trace par la lecture de l'écran), lisent la phrase effective (B4) *(Orchestrateur, moment A, D-265, après relecture.)* ; compte limité à un autre projet : ni lecture ni réglage, sans trace ; variable hors de la liste fermée (`{{retards}}`, `{{inconnue}}`)
  refusée avec la phrase (B5) ; `{{projet}}`, `{{reunion}}`, `{{version_compte_rendu}}`, `{{date}}` acceptées ; 1 001 caractères
  refusés ; variante sans pièce jointe quand Outlook ne joint rien (m13) ; ordre projet → espace → produit ; Outlook et messagerie préremplis de la même phrase (unit-web). *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*

**Export anonymisé et rejeu** : R-1 : rien (le texte n'est pas gardé). **R-2** : la phrase est une donnée gardée en texte libre :
export anonymisé par le passage général (noms connus et adresses remplacés ; inventaire `sav-anon-inventaire.test.ts`, essai d'un
espace dont la phrase cite un nom) ; rejeu : méthodes d'écriture classées dans `recovery-fields.ts` (`update('body')`), réplication
par `replicatedTables` et `tableScopes` du module (aucune ligne de `sync/service.ts`) ; fichier du projet : la ligne du projet est
reprise (essai `f1a-classement-tables`). *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*

**Chevauchements**

- **BAO-16** : aucun (BAO-16 ne touche pas au compte rendu, étape 3 retirée) ; **BAO-4, BAO-24, BAO-22, méthode hybride** : aucun.
- **Zone COM-1 (close, COORD)** : lecture seule de `src/core/communications/**` ; aucune ligne modifiée.
- **CONN-M365-2 (clos)** : passage borné accordé sur `MicrosoftMeetingPanel.tsx` (D-265).
- SAV-ANON-COURRIELS (CH-130) : R-2 seulement, passage sur l'essai d'inventaire.
- COM-1 (clos) et CF : passages d'écran de R-2 (onglet « Communications », page « Connecteurs »). *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*

**Questions au propriétaire (relance)**

Q5. **Répondue (D-265, 2026-11-20, réponse écrite, mot pour mot)** : « avoir le reglage par espace et par projet si on veut
    affiner ». Appliqué : étapes R-1 et R-2. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
Q6. **Répondue (D-265, par bouton, mot pour mot)** : « Oui, la même (Recommandé) » (texte : « Même phrase et mêmes réglages (espace,
    projet) pour les deux voies d'envoi. »). Appliqué : passage sur `MicrosoftMeetingPanel.tsx`. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*

## Relance D-268 (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `2e4d14ff`. Rien n'est construit ici. **Niveau 2, essai
seul** (aucun changement du produit). Source : reste inscrit au registre, « clic du bouton « Insérer une valeur » non essayé ».
*(Orchestrateur, moment A, D-268.)*

**UC** : UC-25, UC-32 (phrase type de l'envoi du compte rendu) ; aucun UC clos. *(Orchestrateur, moment A, D-268.)*

**Ce qui est demandé (vérifié sur `2e4d14ff`)**

- `src/renderer/components/send-by-mail/PhraseSettings.tsx` l. 159-176 : groupe « Insérer une valeur » (`data-mailsend-phrase-variables`),
  un bouton par variable, libellé `v.label`, clic : `insertToken` (l. 51-56) au curseur du champ « Phrase ». L'aide `insertToken` est
  essayée seule (`tests/unit-web/bao9-phrase-reglee.test.ts` l. 170-171), **pas le clic**. *(Orchestrateur, moment A, D-268.)*
- Essai du **clic réel** : le champ reçoit le jeton exact, et non le libellé. **Écart avec la demande** : il n'existe pas de variable
  `nom` ; les variables sont `projet`, `reunion`, `version_compte_rendu`, `date` (`MINUTES_MAIL_VARIABLES`,
  `src/core/connectors/send-choice.ts` l. 118 ; `{{nom}}` n'est qu'un exemple de l'aide, `PHRASE_SYNTAX_HELP` l. 40). L'essai clique
  donc sur « Version du compte rendu » (libellé le plus éloigné du jeton) et attend `{{version_compte_rendu}}` à l'endroit du curseur,
  et sur « Projet », `{{projet}}` ; le texte du champ ne contient jamais le libellé ajouté. *(Orchestrateur, moment A, D-268.)*
- Où : `tests/e2e/bao9-phrase-type.spec.ts` (clic dans l'application construite), ou un `tests/unit-web/bao9-*.test.tsx` avec le DOM
  déjà employé par d'autres essais `unit-web`, sans dépendance nouvelle. *(Orchestrateur, moment A, D-268.)*
- **Mutations (au moins deux, faites dans le produit, une à la fois, remises)** : (1) le clic insère `v.label` ; (2) le clic insère à la
  fin au lieu du curseur. *(Orchestrateur, moment A, D-268.)*

**Fichiers attribués** : fichiers du chantier seulement (`tests/e2e/bao9-*.spec.ts`, `tests/unit-web/bao9-*.test.ts(x)`, cette fiche) ;
aucun passage borné. **Chevauchements** : aucun. *(Orchestrateur, moment A, D-268.)*

**Règles de la session (D-268)** *(Orchestrateur, moment A, D-268.)*

- Aucune dépendance nouvelle.
- Le produit ne lit jamais une variable d'environnement d'essai.
- Ni tolérance ni retentative dans les essais.
- Onglets d'un projet dans les e2e : seulement par `ongletProjet` / `ongletsProjet` (`docs/DEVELOPMENT.md`).
- Un seul titulaire par contrat.
- Pas de seconde implémentation d'une aide partagée (CH-12).
- `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md` et le registre jamais touchés.
- Pas de `git stash`.
- Un seul vitest à la fois.
- e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`.

**Journal de la relance D-268 (session BAO-9, 2026-11-23)**

- **Fait** : essai du clic réel d'un bouton « Insérer une valeur » dans l'application construite :
  `tests/e2e/bao9-phrase-variables-clic.spec.ts` (nouveau, seul fichier ajouté ; aucun changement du produit). Parcours : page
  « Connecteurs », champ « Phrase » de l'espace ; curseur après « Bonjour », clic « Version du compte rendu » → le champ vaut
  `Bonjour{{version_compte_rendu}}, fin.` ; curseur au début, clic « Projet » → `{{projet}}Bonjour{{version_compte_rendu}}, fin.` ;
  le champ ne contient jamais un libellé de bouton.
- **Écart avec la demande** : pas de variable `nom` ; essai sur `version_compte_rendu` et `projet`, comme la fiche le prévoit.
- **Choix** : e2e plutôt que `unit-web` : le dépôt n'a pas de DOM (ni jsdom ni happy-dom) pour `unit-web` ; aucune dépendance ajoutée.
- **Vert** : `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao9-phrase-variables-clic.spec.ts`
  → `1 passed`. `npm run typecheck` : sans erreur (après correction d'un type DOM absent des e2e) ; `npm run lint:boundaries` : conformes.
- **Mutations (dans `PhraseSettings.tsx`, une à la fois, reconstruites, remises par `git checkout`)** :
  (1) le clic insère `v.label` → rouge : attendu `Bonjour{{version_compte_rendu}}, fin.`, reçu `Bonjour{{Version du compte rendu}}, fin.` ;
  (2) insertion à la fin (positions `null`) → rouge : reçu `Bonjour, fin.{{version_compte_rendu}}`. Deux mutations tuées ;
  fichier du produit identique à `HEAD` ensuite (`git status` : seul le nouvel essai).
- **Limites** : l'essai est vert dès sa première exécution (le produit était déjà correct) ; les mutations tiennent lieu de rouge.
  Seul le groupe de la page « Connecteurs » (espace) est cliqué ; le même composant sert l'onglet « Communications » (non cliqué ici).
  Aucun défaut du produit constaté ; aucune demande au coordinateur nouvelle.

## Demandes au coordinateur

Posées par la session de l'étape 1 (2026-11-19) :
- **D2 (posée)** : déplacer `splitAddresses` de `features/connectors/microsoft/shared.ts` vers une aide commune de
  `src/core/connectors/`. En attendant, `recipientsOf` (`core/connectors/send-choice.ts`) porte la même règle (virgule,
  point-virgule, retour à la ligne) derrière une fonction que la coordination remplacera par l'aide commune ; `useRun`
  n'est pas repris (état géré dans le composant).
- **D4 (à CF, plus tard)** : `features/connectors/MailPanel.tsx` garde son propre formulaire d'aperçu et d'accord ; il pourrait
  reprendre la boîte commune `components/send-by-mail/` (non touché ici).
- **D5 (signalement)** : `MicrosoftMeetingPanel.tsx` (l. 256-258) appelle `connectors.m365Accounts` et `connectors.m365Sends`
  sans `callIfAllowed` ; geste non copié. Aucun essai de BAO-9 ne montre de refus inscrit par ce panneau ; à vérifier par
  son responsable (CF).
- **D6 (intégration)** : fichiers partagés et passages bornés touchés, à fusionner : `CommunicationsTab.tsx` (une ligne
  d'import ; le composant après « Copier » dans la rangée ; en-tête), `communications/index.tsx` (en-tête),
  `docs/guide/15-communications.md` (phrase l. 18 corrigée ; section « Envoyer par courriel » avant « ## Droits » ; un
  paragraphe-puce ajouté à « ## Droits »). Aucun autre fichier hors de la liste attribuée.
- D1 et D3 : restent à poser au lancement de l'étape 2.
- **D7 (posée, relance 1 — adresses en clair au Journal)** : l'événement `sent` de la messagerie du projet
  (`mail-service.ts` l. 389, zone CF, non touché) écrit dans son résumé les adresses des destinataires en clair
  (`mail.to.join(', ')`). Ce résumé est un événement du Journal du projet : il suit l'export et la réplication. Avec
  BAO-9, cette voie sert depuis l'onglet Communications, donc plus souvent. Demande : **pseudonymiser le résumé `sent`**
  (ou n'y laisser que le nombre de destinataires, comme le fait déjà `send_failed`, l. 382), et confirmer que l'export
  anonymisé le couvre (SAV-ANON-COURRIELS, règle R2, état « prévu »). Décision et changement : coordination et CF, pas
  BAO-9. En attendant, la limite est écrite au guide 15 (« Adresses dans le Journal »).

À poser par la session si besoin, préparées au moment A :
- D1 (étape 2) : contrat `connectors.mailPreviewSend` / `connectors.mailSend` élargi (`meetingId` et `minutes`, sans
  `projectId` ; voir « Étape 2 »), avec une entrée
  au journal des contrats (`docs/CONTRACTS.md` § 8).
- D2 : déplacer `splitAddresses` (et, si utile, `useRun`) de `features/connectors/microsoft/shared.ts` vers une aide
  commune importable par `components/`.
- D3 : export anonymisé — nom du fichier joint dans `data` de l'événement `sent` (à remettre à SAV-ANON-COURRIELS).

Posées par la session de l'étape 2 (2026-11-20, D-262) :
- **D1 (appliquée par la session, comme accordé)** : contrat élargi et entrée écrite au journal § 8 de `docs/CONTRACTS.md`
  (dernière ligne du fichier). Rien d'autre dans le contrat.
- **D3 (posée — export anonymisé)** : l'événement `sent` de la messagerie du projet porte maintenant, quand une pièce est
  jointe, `data.attachment { fileName, version, format, sha256 }` et `data.meetingId`. `fileName` est
  `CR-<référence de la réunion>-v<n>.<ext>` (`safeFileName`, `meetings/minutes-export.ts` l. 60) : il porte la référence,
  pas le titre, mais il désigne une réunion ; `meetingId` aussi. À traiter par SAV-ANON-COURRIELS dans
  `backup/anonymize.ts` (non touché), avec le résumé `sent` de D7.
- **D8 (posée — défaut constaté hors de mes fichiers, à corriger par le responsable de l'export, SCR-A6)** : l'export
  Word d'une même version publiée **n'est pas reproductible**. Cause : `src/backend/modules/meetings/minutes-export.ts`,
  `docxBytes` (l. 21-26) appelle `w.add(nom, octets)` sans date, et `ZipWriter.add` (`src/backend/util/zip.ts` l. 89) prend
  alors `new Date()` : chaque entrée du paquet porte l'heure de l'export, par tranche de deux secondes. Mesure (quatre
  exports espacés de 1,3 s, même version) : Word `90c69d48…`, `90c69d48…`, `87401280…`, `d1e6001b…` ; page web
  `d9e977f1…` quatre fois. Effet : l'accord couvre les octets de la pièce ; un envoi **Word** fait plus de deux secondes
  environ après son aperçu est donc refusé (« revoyez l’aperçu »), rien ne part — par SMTP **et par Microsoft 365**
  (CONN-M365-2, comportement d'avant cette étape, non changé). C'est la cause de l'échec intermittent noté à la relance 1.
  Correction proposée (une ligne, pas dans mes fichiers) : dater les entrées de la date de publication de la version
  (`w.add(p.name, …, new Date(version.publishedAt))`). Preuve : `tests/integration/bao9-piece-smtp.test.ts`, bloc « délai
  entre l’aperçu et l’envoi » : page web à 7 s : part ; Word à 7 s : essai `it.fails` (attendu en échec ; il deviendra
  rouge quand D8 sera appliquée : retirer alors `.fails`). En attendant : limite écrite aux guides 12 et 15 ; mes e2e
  envoient en page web.
- **D9 (signalement — essais d'autres chantiers)** : `tests/e2e/conn-m365-ecrans.spec.ts` (envois Word du panneau
  « Outlook ») et `tests/e2e/bao9-envoi-courriel.spec.ts` d'avant cette étape dépendent de D8 : ils échouent quand
  l'aperçu et l'envoi tombent dans deux tranches de deux secondes. Vu une fois ici (parcours Outlook de BAO-9, corrigé
  en passant à la page web) ; `conn-m365-ecrans` est resté vert sur mes deux passages, non touché. Aucun essai
  d'un autre chantier listé plus haut n'est devenu rouge : `conn-m365-*` (unité, intégration, e2e), `connectors-mail`
  (intégration et e2e), `communications.spec.ts`, `aud-3-communications.spec.ts` sont verts sans changement.
- **D10 (intégration — fichiers partagés et passages touchés à l'étape 2)** : `src/renderer/features/registry.ts` (une
  ligne d'import, `mailsendFeature,` en fin de liste) ; guides 09 (sous-titre ajouté avant « ## Examiner les
  propositions »), 12 (deux phrases corrigées, un paragraphe ajouté en fin de « Messagerie »), 15 (ma section : point 3,
  limites) ; `docs/CONTRACTS.md` (une ligne en fin de journal) ; passages CH-138 : `mail-service.ts`, `mail-wire.ts`,
  `microsoft/service.ts`, `microsoft/handlers.ts`, `connectors/index.ts`. Écart à relire : `mail-service.ts` reçoit une
  méthode privée nouvelle, `prepared` (aperçu et pièce ensemble), que la fiche ne nommait pas ; `previewSend` et `send`
  l'appellent, et `sendReserved` reçoit le message déjà vérifié au lieu de rappeler `outgoing` et `stampOf`.
- **D11 (proposition, à CF)** : `MailSendTrace` et la table `connector_mail_sends` ne connaissent pas la pièce (aucune
  migration accordée) : la liste des envois de la page Connecteurs ne la nomme pas, seul le Journal le fait. Pour
  l'afficher : trois colonnes, comme `connector_m365_sends`.

Posées par la session de l'étape R-1 (relance D-264/D-265, 2026-11-20) :
- **D12 (intégration — passage borné et fichiers partagés de R-1)** : `MicrosoftMeetingPanel.tsx` (passage accordé, D-265,
  Q6) : deux imports (`minutesMailBody`, `toIsoDate`) et un (`usePhraseBody`, `PhraseRestore`) ; dans `Mail` seulement,
  `const [body, setBody] = useState('')` remplacé par l'aide de la phrase (`usePhraseBody(minutesMailBody(…))`), le champ
  « Texte » relié à `text.edit`, et la ligne `<PhraseRestore …/>` sous le champ. `Invite`, l'aperçu, l'accord et l'envoi
  Outlook inchangés. Guides (ajouts seulement) : 09, deux lignes après la l. 241 ; 12, un paragraphe à la fin de mon
  paragraphe « Compte rendu en pièce jointe (chantier BAO-9, étape 2) ». `CommunicationsTab.tsx` **non touché** (aucune
  demande d'ordre avec BAO-7 n'est donc nécessaire pour R-1).
- **D13 (écart à relire)** : l'aide d'écran de la phrase est un fichier nouveau, `components/send-by-mail/phrase.tsx`
  (dossier attribué à BAO-9), que la relance ne nommait pas : la règle « texte touché » et « Reprendre la phrase type »
  devaient être les mêmes dans les deux panneaux (Q6) et `features/connectors/` ne peut pas importer `features/mailsend/`
  (isolement) ; une seule aide, importée par les deux, au lieu de deux copies.


Posées par la session de l'étape R-2 (relance D-264/D-265, 2026-11-20) :
- **D14 (genre d'historique `mailsend_phrase`, fichiers non attribués)** : les écritures de la phrase inscrivent au Journal le
  genre `mailsend_phrase` (actions communes `updated` ; aucun libellé d'action à ajouter). À ajouter : `src/core/contracts/api/core.ts`
  `HISTORY_KINDS` (ordre alphabétique, entre `'mail_account',` l. 90 et `'meeting',` l. 91) `'mailsend_phrase',` ;
  `src/backend/modules/backup/audit.ts` `ENTITY_KIND_LABELS` (après `report: 'Point d’avancement',` l. 115)
  `mailsend_phrase: 'Phrase d’envoi du compte rendu',` ; `src/renderer/features/history/JournalPage.tsx` (après `report:`, l. 45)
  la même ligne. **Rouges sans elles sur la branche** : `tests/integration/tl2-historique-api.test.ts` (« l'énumération contient
  chaque genre écrit par le code ») et `tests/integration/w4-1-journal-genres.test.ts` (« chaque genre écrit par le produit a un
  libellé »).
- **D15 (liste figée du fichier du projet)** : `tests/integration/cal-pret-fichier.test.ts` l. 78-87 : une table répliquée de portée
  projet de plus (`mailsend_phrases`, la ligne du projet seulement : essai `bao9-phrase-deux-postes`, « fichier du projet ») :
  titre « 58 au lieu de 57 », `toHaveLength(58)`, et `'mailsend_phrases'` dans la liste `arrayContaining` (commentaire : « BAO-9
  R-2 »). Rouge sans elle : « expected … to have a length of 57 but got 58 ».
- **D16 (recette du dossier de récupération, essai « (20 bis) »)** : `tests/integration/sync-dossier-recuperation.test.ts`
  l. 885 et suivantes, deux recettes (les deux méthodes sont classées `update('body')`) :
  `'mailsend.setProjectPhrase': () => ({ projectId: s.alpha, body: 'Phrase du projet : {{reunion}}', rev: 0 }),` et
  `'mailsend.setWorkspacePhrase': () => ({ body: 'Phrase de l’espace : {{reunion}}', rev: 0 }),`. Aucune préparation (révision 0 :
  rien de réglé). Rouge sans elles : « expected [ 'access.updateAccount', …(17) ] to deeply equal [ … (15) ] ». La même preuve
  (clé `body` dans `sync_ops.changes`, valeur versée par `enteredValues`) est faite dans `bao9-phrase-deux-postes`.
- **D17 (contrat nouveau, journal § 8)** : `src/core/contracts/api/mailsend.ts` (titulaire BAO-9) : `mailsend.phrase`,
  `mailsend.setProjectPhrase`, `mailsend.setWorkspacePhrase` ; additif. **Texte exact** de la ligne à inscrire au journal des
  contrats (`docs/CONTRACTS.md` § 8, quatre colonnes « Date | Contrat | Changement | Compatibilité » ; mis à jour à la relance 1,
  m1) :

  ```
  | 2026-11-20 | `src/core/contracts/api/mailsend.ts` (neuf, chantier BAO-9, relance D-264/D-265, étape R-2 et sa relance 1 ; UC-25, UC-32 ; D-265 ; BAO-9 seul titulaire) ; branchement dans `src/core/contracts/api/index.ts` | **Module nouveau `mailsend` : phrase d’envoi du compte rendu de l’espace et du projet.** `mailsend.phrase` (`projectId` facultatif) rend `MailPhrases` (`project` : niveau du projet ou `null` ; `workspace` : niveau de l’espace ; chaque niveau `MailPhraseLevel` : `body` ou `null`, `rev`, `updatedAt`, `updatedBy`). `mailsend.setProjectPhrase` (`projectId`, `body` ou `null`, `rev`) et `mailsend.setWorkspacePhrase` (`body` ou `null`, `rev`) règlent ou retirent un niveau et ne rendent **que ce qu’ils ont écrit** (`MailPhraseWrite` : `body`, `rev`), jamais l’autre niveau ni un auteur. Liste fermée des variables et 1 000 caractères au plus (`VALIDATION`) ; règle de révision commune (`CONFLICT`) ; droits : lecture comme `communications.list`, réglage du projet comme `communications.update`, réglage de l’espace en administration du groupe `communications`. | Additif : module et méthodes nouveaux ; aucune méthode existante changée. |
  ```

- **D18 (intégration — fichiers partagés et passages bornés de R-2)** : `src/core/contracts/api/index.ts` (import, `&
  MailsendApi`, entrée `mailsend`, deux listes d'export : les lignes `ApiSpec` et `export { … }` sont **modifiées** pour y ajouter
  le module, comme l'ont fait les modules précédents) ; `src/backend/modules/registry.ts` (import, `mailsendModule,` en fin de
  liste) ; `src/core/access/catalog.ts` (bloc BAO-9 après celui de BAO-7) ; `src/backend/modules/sync/recovery-fields.ts` (deux
  entrées après BAO-7) ; `tests/unit/migrations-frozen.test.ts` (`mailsend.0001_init`, empreinte relevée par
  `MIGRATIONS_FINGERPRINTS_OUT`) ; `tests/integration/f3b-garde-inventaire.test.ts` (`BY_SERVICE.mailsend`, une exception) ;
  `tests/integration/sav-anon-inventaire.test.ts` (passage CH-130 : la table, ses colonnes, `updated_by` dans la liste des noms
  de personne) ; passages d'écran : `CommunicationsTab.tsx` (import ; quatre lignes après `</section>` de `comm-main`, avant la
  fermeture de `.comm` : la section occupe toute la largeur), `ConnectorsPage.tsx` (import ; une ligne après `<MicrosoftPanel />`),
  `MicrosoftMeetingPanel.tsx` (import ; une ligne `useMinutesPhrases` ; `, phrases` ajouté à l'appel de `minutesMailBody`) ; guides
  09 (deux lignes), 12 (paragraphe après « Texte prérempli », phrase de fin de ce paragraphe remplacée), 15 (paragraphe avant
  « ## Droits », puce dans « ## Droits »).
- **D19 (écart à relire)** : l'écran des réglages est `src/renderer/components/send-by-mail/PhraseSettings.tsx`, pas
  `features/mailsend/**` (la fiche le nommait là) : l'onglet « Communications » et la page « Connecteurs » ne peuvent pas importer
  `features/mailsend/` (isolement des modules d'interface), comme pour la boîte d'envoi (D13). La lecture des réglages par les
  panneaux (`useMinutesPhrases`) y est aussi, pour que l'aide du remplissage (`phrase.tsx`) n'appelle toujours rien (garde de R-1).

Posées par la session de la relance 1 de R-2 (relecture de niveau 3, 2026-11-20) :
- **D20 (acceptée par la coordination, passage CH-145 ; appliquée à la relance 2 de R-2, voir le journal)** : pour que le champ « Texte » des
  deux panneaux attende la lecture des réglages au lieu de montrer un instant la phrase du produit, il faut distinguer « en
  lecture » de « sans droit de lire » (`useMinutesPhrases` rend `null` dans les deux cas) et, dans **chaque** panneau, passer cet
  état à `usePhraseBody` et rendre le champ inactif pendant la lecture. Le panneau Outlook (`MicrosoftMeetingPanel.tsx`, zone
  CF) n'a qu'un passage borné (« Rien d'autre ») : le changer seul dans le panneau de BAO-9 rendrait les deux panneaux
  différents (Q6 : « la même »). Non fait ; limite écrite aux guides 12 et ci-dessous. Si la coordination accorde un passage de
  deux lignes (argument de `usePhraseBody`, `disabled` du champ), la suite est simple.

## Questions au propriétaire

> **D-264 (2026-11-20)** : Q4 répondue (D-264) ; Q5 et Q6 répondues (D-265) — voir la section « Relance D-264 (moment A du 2026-11-20) ».

- Q1 (qui envoie par la messagerie du projet) : **retirée** par la coordination le 2026-11-19 : la grille des droits est
  reportée par le propriétaire ; la règle actuelle est gardée (la voie SMTP n'est proposée qu'à qui a le droit).
- **Q2 — Envoi quand il reste une valeur « à compléter » ?** *Appliqué en attendant* : envoi bloqué, avec la liste des
  valeurs manquantes (« Copier » reste permis).
- **Q4 (étape 2) — Texte du message proposé d'office avec le compte rendu ?** Le panneau de réunion propose l'objet
  « Compte rendu — <titre de la réunion> » et laisse le texte vide (comme le panneau « Outlook »). *Appliqué en
  attendant* : texte vide, à écrire à chaque envoi. Proposition : garder ainsi, ou fournir une phrase type modifiable.
- **Q3 — Garder une liste de destinataires par communication ?** *Appliqué en attendant* : non ; les adresses sont saisies à
  chaque envoi ; seules les traces existantes (destinataires et objet) sont gardées.
- Q7 (texte exact de la phrase type) : **retirée** par la coordination le 2026-11-20 (relecture de R-1). Le texte écrit
  par la session reste comme **proposition appliquée** : la fiche confiait ce texte à la session ; il reste modifiable à
  chaque envoi, et R-2 apportera les réglages de l'espace et du projet.

## Journal

- 2026-11-19 — fiche écrite au moment A (D-259).
- 2026-11-19 — corrections de la relecture indépendante du moment A (D-259) appliquées.
- 2026-11-19 — **Étape 1 livrée sur la branche** (session BAO-9, niveau 1). À intégrer et vérifier par l'orchestrateur sur
  le produit assemblé ; l'étape 2 n'est pas commencée (attend D1).
  - **UC** : UC-39 (envoi confirmé par une voie existante, trace), UC-25 (texte « Mail (objet + corps) » aux valeurs réelles,
    envoyé tel qu'il est montré), UC-32 (compte rendu publié joint par Outlook quand la communication cite une réunion).
  - **Fichiers attribués créés** : `src/core/connectors/send-choice.ts` (voies, blocages, `recipientsOf` provisoire D2,
    lecture décodée de l'aperçu exact `readableMessage`) ; `src/renderer/components/send-by-mail/SendByMail.tsx`,
    `routes.ts` (voies lues par `permissionFor` / `callIfAllowed`), `send-by-mail.css` ; essais
    `tests/unit/bao9-voies-envoi.test.ts`, `tests/unit-web/bao9-boite-envoi.test.ts` (rendu statique : `.test.ts`, car
    `INCLUDE` ne prend pas les `.test.tsx`), `tests/integration/bao9-voies-droits.test.ts`, `tests/e2e/bao9-envoi-courriel.spec.ts`.
  - **Passages bornés et fichiers partagés** (annoncés, D6) : `CommunicationsTab.tsx` (import, composant après « Copier »,
    en-tête) ; `communications/index.tsx` (en-tête) ; `docs/guide/15-communications.md` (phrase l. 18, section « Envoyer
    par courriel » avant « ## Droits », puce ajoutée à « ## Droits »).
  - **Choix d'écran (proposition, à relire)** : l'aperçu exact du serveur est encodé (objet en mot encodé, texte en base64),
    illisible ; la boîte montre d'abord l'objet et le texte **décodés du message exact du serveur** (jamais de l'écran),
    puis le message exact lui-même. Rien n'est joint d'office avec Outlook (case à cocher, Word proposé d'abord).
  - **Vérifications exécutées** :
    - `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-9` avant le premier changement : aucun chevauchement.
    - `npm run typecheck` : vert ; `npm run lint:boundaries` : « Frontières d’architecture : conformes ».
    - `npx vitest run tests/unit/bao9-voies-envoi.test.ts tests/unit-web/bao9-boite-envoi.test.ts` : 14 + 12 essais réussis
      (un échec intermédiaire d'expression régulière de l'essai, corrigé dans l'essai).
    - `npx vitest run tests/integration/bao9-voies-droits.test.ts` : 3 réussis (premier passage rouge : le contrôle visait
      `connectors.mailAccounts`, en fait permis en lecture au Responsable ; contrôle porté sur `connectors.mailPreviewSend`).
    - Essais voisins (mots, frontières, communications, écrans qui balaient `components/`) : 18 fichiers, 198 essais réussis.
    - `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao9-envoi-courriel.spec.ts`
      : 2 réussis (premier passage : SMTP rouge, l'aperçu exact encodé ne montrait pas le texte → lecture décodée ajoutée).
      SMTP : message reçu égal, octet pour octet, au message exact affiché ; rien au serveur avant l'accord ; trace sans le
      texte ; boîte rouverte = champ vide ; rien dans `localStorage` / `sessionStorage`. Outlook : sans pièce (égal à
      l'aperçu), puis compte rendu publié joint (`CR-R-1-v1.docx`).
    - `tests/e2e/communications.spec.ts` et `tests/e2e/aud-3-communications.spec.ts` : 2 réussis (inchangés).
    - **Mutations tuées (5)** : M1 `hasSecret` retiré du filtre SMTP (1 essai rouge) ; M2 blocage « à compléter » retiré
      (3 rouges) ; M3 droit d'envoi SMTP non lu (2 rouges, intégration) ; M4 objet vide accepté (2 rouges) ; M5 bouton
      « Envoyer » actif sans la case (2 rouges, e2e). Code restauré et reconstruit après chaque mutation.
    - Suite vitest complète : lancée, résultat inscrit à l'entrée suivante.
  - **Limites** : la décision « partielle » (voie non proposée) suit `permissionFor` mais n'a pas d'essai propre (aucun rôle
    à règle monté) ; l'aperçu et l'envoi passent par `call`, pas `callFor` (comme le panneau « Outlook ») ; la lecture
    décodée dépend de la forme des messages de `mail-wire.ts` (forme autre : seul le message exact est montré) ; serveurs
    simulés seulement ; compte rendu par SMTP : étape 2.
  - **Décisions ouvertes** : Q2 et Q3 (appliquées en attendant, inchangées) ; demandes D2, D4, D5, D6 ci-dessus.
- 2026-11-19 — Suite vitest complète (`npx vitest run`, 1 759 s) : 1 645 fichiers réussis, 6 échoués, 5 ignorés ;
  18 531 essais réussis, **19 échoués**, 202 ignorés, 2 échecs attendus. Les 19 échecs sont tous ceux du lecteur OneNote
  facultatif (`one-wasm-component`, `one-wasm-parity`, `formats-pieces`, `formats-matrix`, `documents-one`,
  `formats-pieces` d'intégration) : « Module absent (build/one/win32-x64/project-os-one.wasm) : node scripts/one/build.mjs
  --target wasm --cargo … » et « Le lecteur OneNote facultatif est absent » : composant non préparé dans ce conteneur
  (cargo et rustc requis), sans lien avec BAO-9, qui ne touche aucun de ces fichiers. Aucun essai de communications, de
  connecteurs ou d'écran n'échoue. `check-overlaps --statique --chantier BAO-9` en fin de session : aucun chevauchement.
- 2026-11-19 — **Relance 1** (corrections de la relecture adverse « conforme, sous réserve » ; étape 1 seulement). À
  intégrer et vérifier par l'orchestrateur sur le produit assemblé. UC : UC-39, UC-25, UC-32 (inchangés).
  - **Point 1 — accord d'un compte réutilisé par un autre : corrigé (résultat vérifié).**
    - État et gestes de la boîte sortis dans un fichier nouveau de la zone attribuée,
      `src/renderer/components/send-by-mail/consent.ts` (pas de DOM dans la suite `unit-web` : c'est ce fichier qui est
      essayé, le composant ne fait que l'appeler).
    - Compte dans la clé de l'aperçu et de l'accord : `consent.ts:55` (`inputKeyOf` ; hors équipe, aucun compte et compte
      nommé sont distincts) ; le composant lui passe le compte des voies : `SendByMail.tsx:68` et `:101`.
    - Aperçu et accord vidés sur tout avis `access.*` : `consent.ts:82` (`afterNotices`), écouté dans `SendByMail.tsx:111`.
    - Aperçu et envoi par `callFor` avec le compte de la décision (D-116) : `consent.ts:88`, `:108`, `:109` ; plus aucun
      `call` nu dans la boîte. Le compte vient de `routes.ts:43-52` (`loadSendRoutes` rend `{ account, routes }`) ;
      `routes.ts:33` : une décision lue pour un autre compte que celui de la première lecture vaut « non » (compte changé
      pendant la lecture : aucune voie) ; lecture des comptes épinglée : `routes.ts:39`.
    - Essais : `tests/unit-web/bao9-accord-compte.test.ts:89`, `:99`, `:121`, `:135`, `:144` (pont simulé) ;
      `tests/integration/bao9-voies-droits.test.ts:180` (**vrai noyau**, deux administrateurs : envoi épinglé refusé
      `account_changed`, rien au serveur simulé, aucune trace, aucun refus inscrit ; le second doit revoir et cocher).
  - **Point 2 — guide 15, limites : écrit.** `docs/guide/15-communications.md:89-93` (événement « envoyé » du Journal avec
    les adresses en clair, export et synchronisation, export anonymisé = SAV-ANON-COURRIELS, état « prévu ») ; demande
    **D7** posée plus haut (pseudonymiser le résumé `sent`). `mail-service.ts` n'est pas touché.
  - **Point 3 — mineurs.**
    - Accord vidé à chaque changement de saisie, sans retour : `consent.ts:76` (`afterInput`), `SendByMail.tsx:109` et
      `:131` (saisie changée pendant l'attente de l'aperçu) ; guide `:72-75`. Essais : `bao9-accord-compte.test.ts:158` ;
      e2e `tests/e2e/bao9-envoi-courriel.spec.ts:103-114`.
    - Aperçu et accord vidés après un refus d'envoi : `consent.ts:103-113` (`attemptSend`), `SendByMail.tsx:135-137`.
      Essai : `bao9-accord-compte.test.ts:180`.
    - Pas de `NO_ROUTE_MESSAGE` quand `routesError` est présent : `SendByMail.tsx:159-166` ; guide `:66-67`. Essai :
      `tests/unit-web/bao9-boite-envoi.test.ts:41`.
    - Borne de 50 destinataires avec phrase : `src/core/connectors/send-choice.ts:27` et `:82` ; guide `:68-69`. Essai :
      `tests/unit/bao9-voies-envoi.test.ts:92-95`.
    - Essai « décision partielle = voie non proposée » : `bao9-accord-compte.test.ts:192`, `:200`, `:207` (pont simulé :
      aucun rôle à règle n'est monté contre le vrai noyau ; limite gardée).
    - Limite de l'égalité octet pour octet avec pièce jointe Outlook : guide `:95-98`.
  - **Rouge d'abord (sorties gardées, extraits).**
    - Unitaires, avant correction (état extrait encore fautif) : « Test Files 2 failed | 1 passed (3) ; Tests 9 failed |
      34 passed (43) ». Extraits : « expected '["smtp",{"id":"m1",…' not to be '["smtp",{"id":"m1",…' » (clé sans
      compte) ; « promise resolved … instead of rejecting » (aperçu non épinglé) ; « expected null to be 'Trop de
      destinataires : 50 au plus pa…' ». Après : « Test Files 3 passed (3) ; Tests 43 passed (43) ».
    - Intégration, vrai noyau, défaut remis (envoi non épinglé) : « Tests 1 failed | 3 passed (4) », « AssertionError:
      expected { …(3) } to be null » : le message partait sous le second administrateur avec l'accord du premier.
      Correction : « Test Files 1 passed (1) ; Tests 4 passed (4) ». Ce rouge est obtenu en remettant le défaut, l'essai
      ayant été écrit après la correction.
    - e2e, produit construit avec `afterInput` neutralisé : « Expected: 0 / Received: 1 » à
      `expect(box.getByLabel('Message exact')).toHaveCount(0)` (l'aperçu revenait). Un premier rouge venait de mon
      sélecteur ambigu (« Destinataires » lu deux fois) : corrigé dans l'essai, rouge refait.
    - Essais verts dès leur écriture, prouvés par mutation : `!== 'yes'` → `=== 'no'` dans `routes.ts` : « Tests 5 failed
      | 11 passed (16) » ; contrôle du compte retiré de `routes.ts` : « 1 failed | 15 passed (16) » ; phrase d'erreur de
      lecture retirée : « 1 failed | 12 passed (13) » (la correction de l'écran avait précédé cet essai). Code restauré
      après chaque mutation.
  - **Commandes exécutées et décomptes (recopiés des sorties).**
    - Début : `npm ci` (conteneur neuf, `node_modules` absent) ; `npm run typecheck` : code de sortie 0 ;
      `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-9` : « Verdict : aucun chevauchement trouvé ».
    - `npx vitest run tests/unit/bao9-voies-envoi.test.ts tests/unit-web/bao9-boite-envoi.test.ts
      tests/unit-web/bao9-accord-compte.test.ts tests/integration/bao9-voies-droits.test.ts` : « Test Files 4 passed (4) ;
      Tests 47 passed (47) ».
    - `npx vitest run` (suite complète, 1 914 s) : « Test Files 6 failed | 1646 passed | 5 skipped (1657) ; Tests 19 failed
      | 18549 passed | 2 expected fail | 202 skipped (18772) ». Les 19 échecs sont ceux, connus, du lecteur OneNote
      (`one-wasm-component` 10, `documents-one` 4, `one-wasm-parity` 2, `formats-pieces` unité 1 et intégration 1,
      `formats-matrix` 1) ; aucun autre fichier en échec.
    - `node scripts/build.mjs` : « Build terminé : dist/ (51 paquets regroupés…) » ; puis
      `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao9-envoi-courriel.spec.ts
      tests/e2e/communications.spec.ts tests/e2e/aud-3-communications.spec.ts` : « 4 passed (19.9s) ».
    - Fin : `npm run typecheck` : code de sortie 0 ; `npm run lint:boundaries` : « Frontières d’architecture :
      conformes. » ; `check-overlaps --statique --chantier BAO-9` : « Verdict : aucun chevauchement trouvé ».
  - **Fichiers modifiés** : `consent.ts` (nouveau), `SendByMail.tsx`, `routes.ts`, `send-choice.ts`, les quatre essais
    `bao9-*` existants plus `bao9-accord-compte.test.ts` (nouveau), guide 15 (ma section seulement), cette fiche. Aucun
    fichier hors de la liste attribuée ; `mail-service.ts`, registre, STATUS, DECISIONS, CONTRACTS § 8 non touchés.
  - **Limites et points ouverts.**
    - Le composant React lui-même n'est pas piloté dans un essai à deux comptes (pas de DOM en `unit-web`, pas d'e2e en
      équipe) : la preuve porte sur `consent.ts`, `routes.ts` et le vrai noyau, plus un contrôle de source du câblage
      (`bao9-accord-compte.test.ts:229`). Un e2e en équipe à deux comptes reste à faire (proposition).
    - Fenêtre connue (`permissions.ts`, en-tête) : entre la demande de changement de compte et sa notification, la boîte
      garde les voies du premier compte ; un envoi lancé alors est refusé par le noyau (`account_changed`), sans effet.
    - Observation (hypothèse, non expliquée) : le parcours e2e Outlook avec pièce a échoué une fois sur sept exécutions
      (« envoyé avec la pièce jointe » absent), lors d'une exécution où le premier parcours rougissait exprès ; non
      reproduit. Piste : l'accord ne vaut que dans la minute de l'aperçu et la marge de l'essai est de 15 secondes.
    - `SendRoutes` change la forme rendue par `loadSendRoutes` (seul appelant : la boîte).
    - Décisions ouvertes inchangées : Q2, Q3 ; demandes D2, D4, D5, D6 (orchestrateur) et D7 (nouvelle).
- 2026-11-20 — **Étape 2 livrée sur la branche** (session BAO-9, niveau 3, D-262). À intégrer et vérifier par
  l'orchestrateur sur le produit assemblé : rien n'est « terminé » avant cela.
  - **UC servis** : UC-32 (compte rendu publié envoyé en pièce jointe par la messagerie du projet), UC-39 (envoi confirmé
    par une voie existante, trace), UC-25 (la communication qui cite une réunion joint son compte rendu par SMTP).
  - **Décisions confirmées appliquées** : D1 (contrat), passages CH-138, D3 laissée en demande.
  - **Fichiers attribués** : `src/backend/modules/connectors/minutes-piece.ts` (neuf : `minutesPiece`,
    `MinutesPiecePorts`, `Piece`, `MINUTES_CONTENT_TYPES`) ; `src/renderer/features/mailsend/index.tsx` et
    `MinutesMailPanel.tsx` (neufs) ; `src/renderer/components/send-by-mail/ExactPreview.tsx` (neuf : aperçu et accord,
    un seul rendu pour la boîte et le panneau), `SendByMail.tsx`, `consent.ts`, `routes.ts` ; `src/core/connectors/send-choice.ts`
    (libellés des formats) ; essais `tests/unit/bao9-piece-commune.test.ts`, `tests/integration/bao9-piece-smtp.test.ts`,
    `tests/unit-web/bao9-panneau-reunion.test.ts`, `tests/e2e/bao9-compte-rendu-smtp.spec.ts` (neufs),
    `tests/unit-web/bao9-boite-envoi.test.ts` et `tests/e2e/bao9-envoi-courriel.spec.ts` (adaptés).
  - **Contrat (D1)** : `src/core/contracts/api/connectors.ts:248` (`mailMinutesInput`), `:370`, `:372`, `:810`
    (`MailSendPreview.attachment?`). `mailSendInput` lui-même n'est pas changé (il reste étalé dans `m365MailInput`).
  - **Passages bornés** : `mail-service.ts` (`outgoing` l. 297, `stampOf` l. 309, `prepared` l. 322, `previewSend`
    l. 357, `send` l. 361, `sendReserved` l. 397-439, constructeur) ; `mail-wire.ts` (`OutgoingMail.attachment?`,
    `boundary?` ; l. 703) ; `microsoft/service.ts` (`minutesPiece`, `Piece`, `MINUTES_CONTENT_TYPES` sortis ; appel l. 836 ;
    imports devenus inutiles retirés) ; `microsoft/handlers.ts` (`export` devant `ports`) ; `connectors/index.ts` (fabrique
    `mail`, dix appels, deux imports).
  - **Ce qui est construit (résultats vérifiés par les essais cités).**
    - Une seule fabrication : dossier de travail, limite `M365_ATTACHMENT_MAX_BYTES` et types ne sont écrits que dans
      `minutes-piece.ts` ; les deux voies l'appellent avec les mêmes ports (garde de source, `bao9-piece-commune`).
    - Ordre des contrôles (`prepared`) : compte actif, serveur d'envoi, adresses, objet ; puis réunion **du projet du
      compte** (`mail-service.ts:332`, même phrase pour une réunion inconnue), sans aucun appel `meetings.*` ; puis
      seulement la pièce, par appels imbriqués (droits du compte qui envoie).
    - Message reçu par le serveur simulé égal, octet pour octet, au `message` de l'aperçu, pièce comprise (Word, page
      web, pièce à la limite exacte de 2 Mo).
    - Le message remis est celui que l'empreinte vient de vérifier : `sendReserved` ne recalcule ni le cachet ni la
      pièce (`mail-service.ts:401`) ; un seul export par aperçu et un seul par envoi.
    - Empreinte : sans pièce, identique à avant l'étape (essai) ; avec pièce, elle couvre en plus la réunion, la
      version, la dernière version publiée, le format et l'empreinte de la pièce.
    - Journal : `data.attachment` et `data.meetingId` sur `sent` ; résumés `sent` et `send_failed` inchangés (essai).
    - Écran : panneau de réunion « Envoyer le compte rendu (messagerie du projet) » (rien sans voie SMTP permise ;
      réunion lue par `callIfAllowed` seulement s'il y a une voie ; jamais d'aperçu sans pièce) ; la boîte de l'onglet
      Communications joint aussi par SMTP.
    - Défaut de l'étape 1 corrigé en passant : la boîte ne relisait pas ses voies quand un compte de messagerie était
      créé ou réglé (le filtre attendait `connectors.*`, les avis portent le genre `mail_account`) : `routes.ts`,
      `routesNotice`. Trouvé par le premier passage e2e (rouge).
  - **Rouge d'abord (sorties gardées, extraits).**
    - Avant le code : `npx vitest run tests/unit/bao9-piece-commune.test.ts tests/integration/bao9-piece-smtp.test.ts` :
      « Test Files 2 failed (2) ; Tests 13 failed | 1 passed (14) » ; « PosError: Paramètres invalides. » (contrat non
      élargi) ; « Cannot find module '…/connectors/minutes-piece' ». Le seul essai vert était « sans pièce demandée ».
    - e2e, premier passage sur le produit construit : « 1 failed » ; `expect(locator).toBeVisible()` sur le titre du
      panneau : il ne paraissait pas après la création du compte (défaut `routesNotice` ci-dessus).
    - e2e, troisième passage (six fichiers) : « 2 failed | 6 passed » : mon parcours (message reçu ≠ premier aperçu :
      `Message-ID` et frontière différents) et le parcours Outlook de l'étape 1 (« envoyé avec la pièce jointe
      CR-R-1-v1.docx » absent). Cause commune trouvée : D8.
    - Les essais d'écran (`bao9-panneau-reunion`) ont été écrits après le code : prouvés par mutation (M8).
  - **Vert (décomptes recopiés des sorties).**
    - `npx vitest run tests/unit/bao9-piece-commune.test.ts tests/integration/bao9-piece-smtp.test.ts` : « Test Files 2
      passed (2) ; Tests 23 passed (23) » ; après les essais du délai : `bao9-piece-smtp` seul : « Tests 16 passed | 1
      expected fail (17) ».
    - Voisins (`npx vitest run conn-m365 connectors bao9 f3b-garde recovery-fields sav-anon contract access-precisions
      mail`) : « Test Files 84 passed (84) ; Tests 1085 passed (1085) ».
    - `npx vitest run bao9` : « Test Files 7 passed (7) ; Tests 81 passed (81) » (avant l'ajout des essais du délai et
      de `routesNotice`).
    - `npm run typecheck` : code de sortie 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
      `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-9` (début et fin) : « Verdict : aucun
      chevauchement trouvé ».
    - `node scripts/build.mjs` : « Build terminé : dist/ (78 paquets regroupés…) » ; puis
      `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao9-envoi-courriel.spec.ts
      tests/e2e/bao9-compte-rendu-smtp.spec.ts tests/e2e/communications.spec.ts tests/e2e/aud-3-communications.spec.ts
      tests/e2e/conn-m365-ecrans.spec.ts tests/e2e/connectors-mail.spec.ts` : « 8 passed (1.3m) ».
  - **Mutations (11 lancées, 10 tuées ; code restauré après chacune).** M1 réunion d'un autre projet acceptée : 1
    rouge ; M2 empreinte sans la pièce ni la dernière version : 1 rouge (compte rendu republié) ; M3 SMTP remet le texte
    seul : 7 rouges ; M4 dossier de travail non effacé : 6 rouges ; M5 limite de taille non contrôlée : 1 rouge ; M6
    version non publiée acceptée : 1 rouge ; M7 fichier hors du dossier de travail lu : 1 rouge ; M8 « Envoyer » actif
    sans la case : 1 rouge ; M9 contrôle des adresses retiré avant la pièce : 5 rouges ; M11 pièce retirée de
    l'événement `sent` : 1 rouge. M10 (condition du panneau « sans version publiée ») a survécu : la condition était
    redondante (`minutesReadState` rend « publié » dès qu'il y a une version) ; elle a été retirée du code.
  - **Limites.**
    - **Word : envoi refusé plus de deux secondes environ après l'aperçu** (D8, hors de mes fichiers) ; rien ne part ;
      la page web marche. Word reste proposé d'abord (consigne de la fiche) : à l'usage réel, tant que D8 n'est pas
      appliquée, l'envoi Word échoue presque toujours, par les deux voies.
    - Garde « déjà envoyé » : elle ne connaît pas la pièce (essai « limite écrite ») ; attendre la minute suivante.
    - La liste des envois de la messagerie (`connectors.mailSends`) ne nomme pas la pièce (D11) ; l'événement
      `send_failed` non plus.
    - `meetingId` sans `minutes` : seulement contrôlé (réunion du projet du compte), sans autre effet.
    - Un refus de lecture de la réunion par les droits du compte (appel imbriqué) est un vrai refus : il est inscrit au
      Journal en équipe. Le panneau ne lit la réunion que si le droit est acquis ; l'essai en équipe est fait par l'API
      (rôle d'administration sans lecture), pas à l'écran.
    - Pas d'essai du composant React piloté à deux comptes (comme à l'étape 1) ; pas d'e2e en équipe.
    - Serveur SMTP simulé seulement ; aucune mesure de délai ni de taille acceptée par un vrai serveur pour un message
      de 2,8 Mo (pièce de 2 Mo encodée).
    - Aucune dépendance nouvelle.
  - **Décisions ouvertes** : Q2, Q3 (inchangées), Q4 ; demandes D2, D4, D5, D7 (étape 1), D3, D8, D9, D10, D11.
  - Suite vitest complète : résultat inscrit à l'entrée suivante.
- 2026-11-20 — Suite vitest complète de l'étape 2 (`npx vitest run`, 2 522 s, lancée sur le commit `1f59bd6`, avant le
  journal) : « Test Files 6 failed | 1867 passed | 5 skipped (1878) ; Tests 19 failed | 20710 passed | 3 expected fail |
  202 skipped (20934) ». Les 19 échecs sont ceux, connus, du lecteur OneNote facultatif absent de ce conteneur
  (`one-wasm-component` 10, `documents-one` 4, `one-wasm-parity` 2, `formats-pieces` unité 1 et intégration 1,
  `formats-matrix` 1) ; aucun autre fichier en échec, garde `onglets-projet-garde` comprise. Les « 3 expected fail » sont
  les deux d'avant et l'essai `it.fails` de la demande D8. Push : la branche distante portait encore les commits de
  l'étape 1 d'avant leur intégration (déjà contenus, sous d'autres commits, dans `claude/scr-integration`) ; ils ont été
  fusionnés par la stratégie « ours » (arbre inchangé, rien de perdu : contrôlé par `git diff` contre la base), sans
  forcer le push ; le message de ce commit de fusion est celui de git, sans les lignes d'attribution.
- 2026-11-20 — **Relance D-264 préparée** par la coordination (moment A, procédure CTRL-5) : section « Relance D-264 (moment A du 2026-11-20) » ajoutée ; rien n'est construit ; registre et README à mettre à jour au lancement (P-7).
- 2026-11-20 — **Relance D-264/D-265, étape R-1 livrée sur la branche** (niveau 1). Base : `claude/scr-integration`
  `a992ee74`.
  - **UC servis** : UC-25 (texte prérempli aux valeurs réelles du projet, envoyé tel qu'il est montré), UC-32 (compte rendu
    publié joint ; la phrase cite la version jointe), UC-39 (envoi confirmé : aperçu exact, accord, empreinte inchangés).
    Aucun UC clos.
  - **Fait.** Phrase type du produit, préremplie et modifiable à chaque envoi, dans le panneau « Envoyer le compte rendu
    (messagerie du projet) » et dans le panneau « Outlook » (même aide, même phrase, Q6). Texte exact (proposition de la
    session, aucune formule propre à une organisation) : « Bonjour, / Vous trouverez ci-joint le compte rendu de la réunion
    « {{reunion}} » ({{version_compte_rendu}}), projet {{projet}}. / Bonne lecture. » ; variante sans pièce jointe (m13,
    Outlook « Ne rien joindre ») : « Bonjour, / Le compte rendu de la réunion « {{reunion}} » est disponible dans le projet
    {{projet}}. / Bonne lecture. ». Rendue par `renderCommunication` (importée) sur un contexte de `buildCommunicationContext`
    (lecture seule de COM-1) à cockpit vide, sans aucune lecture de plus. Un morceau dont la valeur manque (titre de
    réunion, date de publication, nom du projet) est retiré de la phrase : jamais « à compléter ». Variables : liste fermée
    `MINUTES_MAIL_VARIABLES` (`projet`, `reunion`, `version_compte_rendu`, `date`) ; `date` n'est pas employée par la
    phrase du produit (prête pour R-2). Tant que le texte n'est pas touché, il suit la version choisie (et la variante sans
    pièce) ; une fois modifié, il n'est plus remplacé ; « Reprendre la phrase type » le rétablit. Rien n'est gardé ni
    appelé au remplissage.
  - **Fichiers** : `src/core/connectors/send-choice.ts` (constantes `MINUTES_MAIL_VARIABLES`, `MINUTES_MAIL_PHRASES`, aide
    `minutesMailBody`) ; `src/renderer/components/send-by-mail/phrase.tsx` (nouveau : `shownBody`, `usePhraseBody`,
    `PhraseRestore`) ; `src/renderer/features/mailsend/MinutesMailPanel.tsx` (champ prérempli ; `projectName` et
    `projectCode` passés par `MinutesMailPanel` et `MinutesMailCard`) ; passage borné
    `src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx` (D12) ; essais `tests/unit/bao9-phrase-type.test.ts`,
    `tests/unit-web/bao9-phrase-type.test.ts`, `tests/e2e/bao9-phrase-type.spec.ts` (nouveaux),
    `tests/unit-web/bao9-panneau-reunion.test.ts` (deux props ajoutées, un commentaire corrigé : le texte n'est plus vide) ;
    guides 09 et 12 (ajouts, D12) ; cette fiche. Aucune dépendance nouvelle, aucune méthode, aucun contrat touché.
  - **Rouge d'abord (sorties gardées).** `npx vitest run tests/unit/bao9-phrase-type.test.ts` : « Tests 8 failed (8) »,
    « TypeError: minutesMailBody is not a function ». `npx vitest run tests/unit-web/bao9-phrase-type.test.ts` (aide de la
    phrase écrite, panneaux pas encore changés) : « Tests 4 failed | 5 passed (9) » (champ vide, garde des deux panneaux).
    L'e2e a été écrit après le code : son premier passage a échoué sur la préparation (deuxième publication sans motif,
    puis brouillon identique), corrigée dans l'essai ; prouvé ensuite par la mutation M4.
  - **Vert (décomptes recopiés des sorties).** `npx vitest run bao9 conn-m365 onglets-projet-garde f3-ecrans
    ui-sombre-clair-identique t4-sans-effet t5-sans-effet f1a-sans-migration communications` : « Test Files 29 passed (29) ;
    Tests 396 passed | 1 expected fail (397) » (l'attendu en échec est celui de D8). Essais qui lisent les guides
    (21 fichiers trouvés par `grep docs/guide`) : « Test Files 21 passed (21) ; Tests 247 passed (247) ». `npm run
    typecheck` : code 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ; `node scripts/build.mjs` :
    « Build terminé » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao9-phrase-type.spec.ts
    tests/e2e/bao9-envoi-courriel.spec.ts tests/e2e/bao9-compte-rendu-smtp.spec.ts tests/e2e/conn-m365-ecrans.spec.ts
    tests/e2e/communications.spec.ts tests/e2e/aud-3-communications.spec.ts tests/e2e/connectors-mail.spec.ts` : « 10 passed
    (1.5m) ». `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-9` : « Verdict : aucun chevauchement
    trouvé ».
  - **Mutations (5 lancées, 5 tuées ; code restauré après chacune).** M1 titre toujours cité : 3 rouges ; M2 variante sans
    pièce jamais choisie : 2 rouges ; M3 texte modifié remplacé par la phrase (`shownBody`) : 1 rouge ; M5 version citée
    sans date connue : 1 rouge ; M4 (produit construit) phrase d'Outlook rendue sur la dernière version au lieu de la
    version choisie : e2e « 1 failed | 1 passed » (`toHaveValue` après « Ne rien joindre »).
  - **Limites.** La date de publication citée est le jour de l'horodatage enregistré (`frenchDate`, règle des
    communications) : une publication faite peu après minuit peut être citée la veille. Outlook : quand les versions
    publiées arrivent après un aperçu demandé pendant leur lecture, l'aperçu n'est pas vidé à l'écran (comportement
    d'avant R-1, CONN-M365-2) ; l'envoi est alors refusé par l'empreinte, rien ne part. Intégration SMTP : aucun essai
    nouveau (le chemin d'envoi n'est pas touché ; le texte prérempli n'est qu'une valeur de `body`) ; l'égalité du texte
    reçu et du texte modifié est prouvée par l'e2e. Pas d'essai du composant React piloté (aucun DOM dans les unit-web) :
    les gestes sont prouvés par l'e2e. Serveurs simulés seulement.
  - **Décisions ouvertes** : texte exact de la phrase type (proposition de la session, ci-dessus : à relire par le
    propriétaire) ; R-2 (réglages de l'espace et du projet) non lancée ; Q2, Q3 inchangées ; demandes D12, D13 (R-1),
    et D2 à D11 d'avant.
- 2026-11-20 — **Relance 1 de R-1** (constats de la relecture indépendante de `8b69dcc6`, « conforme avec réserves, sans
  bloquant »). Base : tête de la branche, `8b69dcc6`. UC servis inchangés (UC-25, UC-32, UC-39) ; aucun UC clos. À intégrer
  et vérifier par l'orchestrateur sur le produit assemblé.
  - **m1 — date locale : corrigé.** Aide pure `publicationDay` (`src/core/connectors/send-choice.ts`) : jour **local**
    AAAA-MM-JJ d'un horodatage (`toIsoDate(new Date(…))`, aide commune de date), `null` s'il manque ou ne se lit pas. Les
    deux panneaux la passent à `minutesMailBody` : `MinutesMailPanel.tsx` l. 115 et `MicrosoftMeetingPanel.tsx` l. 149
    (passage borné CH-145 ; l'import et cette ligne seulement). La phrase cite donc le même jour que la liste des versions
    (`formatDateTime`, heure locale). L'e2e `bao9-phrase-type.spec.ts` calcule aussi le jour attendu en heure locale.
  - **m2 — une seule source : corrigé.** `MINUTES_MAIL_PHRASES` porte les deux gabarits (avec et sans pièce jointe) et
    c'est **eux** que le produit rend : `minutesMailBody` choisit la variante et appelle `renderMinutesPhrase`, seul moteur.
    `PIECE_PARTS` et `NO_PIECE_PARTS` sont retirés. Un morceau facultatif s'écrit entre crochets dans le gabarit
    (`[ « {{reunion}} »]`) : il est retiré quand une de ses variables n'a pas de valeur ; un crochet sans variable reste du
    texte. Le moteur donne à `renderCommunication` (importée, inchangée) un contexte réduit à la **liste fermée** : une
    autre variable (`{{retards}}`, `{{prochaine_action}}`…) n'y a pas de valeur, son morceau facultatif est retiré, et
    hors morceau elle est rendue « à compléter », jamais remplacée par sa valeur. *Proposition (pour R-2)* : garder cette
    écriture à crochets pour les phrases réglées ; R-2 refusera toujours à l'enregistrement une variable hors liste.
  - **m3 — guide 12 : corrigé.** Ligne vide ajoutée avant le paragraphe « Texte prérempli » (l. 329).
  - **m4 — valeur avec `{{…}}` : essai ajouté.** Réunion « {{retards}} », projet « {{reunion}} [x] » : rendus tels quels.
    Les morceaux facultatifs sont choisis sur le gabarit seul, avant le remplacement, fait en un seul passage.
  - **Q7 : retirée** des questions au propriétaire (voir cette section) : texte de la session gardé comme proposition
    appliquée, modifiable à chaque envoi ; les réglages viendront avec R-2 (non lancée dans cette session).
  - **Fichiers** : `src/core/connectors/send-choice.ts` ; `src/renderer/features/mailsend/MinutesMailPanel.tsx` ;
    `src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx` (passage borné, D12) ;
    `tests/unit/bao9-phrase-type.test.ts`, `tests/unit-web/bao9-phrase-type.test.ts`, `tests/e2e/bao9-phrase-type.spec.ts` ;
    `docs/guide/12-connecteurs-assistants.md` (une ligne vide) ; cette fiche. Aucune dépendance nouvelle, aucun contrat,
    aucune méthode touchés.
  - **Rouge d'abord (sorties gardées).** Après `npm ci` (conteneur neuf) :
    - `npx vitest run tests/unit/bao9-phrase-type.test.ts` : « Tests 3 failed | 9 passed (12) » ; « TypeError:
      publicationDay is not a function », « TypeError: renderMinutesPhrase is not a function » (deux fois). L'essai m4 était
      vert dès son écriture (le remplacement de `renderCommunication` se fait déjà en un passage) : prouvé par M3.
    - `npx vitest run tests/unit-web/bao9-phrase-type.test.ts` (panneaux pas encore changés) : « Tests 2 failed | 9 passed
      (11) » ; « expected 'Bonjour,\n\nVous trouverez ci-joint l…' to contain '(version 2 publiée le 19/11/2026)' » et la
      garde de source des deux panneaux.
  - **Vert (décomptes recopiés des sorties).** Les deux fichiers : « 12 passed (12) » et « 11 passed (11) ». `npx vitest
    run bao9 conn-m365 onglets-projet-garde communications f3-ecrans` : « Test Files 25 passed (25) ; Tests 289 passed |
    1 expected fail (290) » (l'attendu en échec est celui de D8). Essais qui lisent les guides (21 fichiers) : « Test Files
    21 passed (21) ; Tests 247 passed (247) ». `npm run typecheck` : premier passage en erreur (« Cannot find name
    'process' » dans l'essai `unit-web`, sans types de Node : accès par `globalThis` typé localement), puis code 0.
    `npm run lint:boundaries` : « Frontières d’architecture : conformes. ». `node scripts/build.mjs` : « Build terminé :
    dist/ (78 paquets regroupés…) » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bao9-phrase-type.spec.ts
    tests/e2e/bao9-envoi-courriel.spec.ts tests/e2e/bao9-compte-rendu-smtp.spec.ts tests/e2e/conn-m365-ecrans.spec.ts` :
    « 7 passed (1.4m) ». `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-9` : « Verdict : aucun
    chevauchement trouvé ».
  - **Mutations (5 lancées, 5 tuées ; code restauré après chacune, contrôlé par `cmp`).** Sur les deux fichiers
    `bao9-phrase-type` : M1 jour pris dans l'horodatage universel (`slice(0, 10)`) : 2 rouges ; M2 contexte complet au lieu
    de la liste fermée : 1 rouge ; M3 second passage du moteur sur le texte rendu : 1 rouge (m4) ; M4 morceaux facultatifs
    toujours gardés : 6 rouges ; M5 panneau de la messagerie repassé à l'horodatage brut : 2 rouges.
  - **Limites.** Le conteneur est en temps universel : l'e2e ne montre pas l'écart de fuseau (il le suit, en heure
    locale) ; l'écart est prouvé par les essais unitaires et d'écran sous `TZ=Europe/Paris`. L'écriture à crochets est une
    proposition de la session, à confirmer avec R-2. Serveurs simulés seulement.
  - **Décisions ouvertes** : R-2 (non lancée) ; Q2, Q3 inchangées ; demandes D2 à D13 inchangées.
- 2026-11-20 — **Relance D-264/D-265, étape R-2 livrée sur la branche** (niveau 3 : droits d'accès et donnée répliquée).
  Session repartie de zéro (une première session arrêtée sans rien pousser). Base : `claude/scr-integration` `5ae2412c` (R-1
  et sa relance 1 comprises). Commits `83d6f66` à `46d9817`, plus celui de ce journal, un par étape vérifiée, poussés au fil de l'eau. À intégrer et
  vérifier par l'orchestrateur sur le produit assemblé : rien n'est « terminé » avant cela.
  - **UC servis** : UC-25 (phrase préremplie aux valeurs réelles du projet, envoyée telle qu'elle est montrée), UC-32 (compte
    rendu publié joint ; rien de joint : variante du produit), UC-39 (envoi confirmé : aperçu exact, accord, empreinte
    inchangés). Aucun UC clos.
  - **Décisions appliquées (D-265, réponses du propriétaire)** : phrase du projet, sinon de l'espace, sinon du produit ;
    préremplie et modifiable à chaque envoi ; mêmes réglages dans les deux panneaux (Q6). Propositions de la fiche appliquées :
    table `mailsend_phrases` répliquée, module `mailsend`, contrat `mailsend.ts` (titulaire BAO-9) ; droits B4 ; liste fermée
    B5 ; m-c (rien de joint : variante du produit sans pièce jointe, même avec une phrase réglée) ; m-d (passage avant BAO-7-D6,
    annoncé au journal de la fiche BAO-7).
  - **Construit (résultats vérifiés par les essais cités).**
    - Noyau pur (`src/core/connectors/send-choice.ts`) : `chosenMinutesPhrase` (ordre, m-c ; une phrase réglée que la règle
      refuserait n'est pas employée, le niveau suivant sert), `minutesPhraseProblem` (texte non vide, 1 000 caractères, liste
      fermée, phrase « Variable(s) non permise(s) dans la phrase d’envoi : {{…}}. Variables permises : projet, réunion,
      version du compte rendu, date. »), `minutesMailBody(input, settings)`.
    - **v1 — règle choisie et écrite** : une variable écrite **hors crochets** et sans valeur est **retirée au rendu** (rien à
      sa place, les mots autour restent), jamais « à compléter » ; mise en œuvre par le moteur des communications lui-même
      (valeur « liste vide » de phrase vide), sans second moteur. Pourquoi pas le refus à l'enregistrement : on ne connaît pas
      la valeur à l'enregistrement, et refuser toute variable hors crochets interdirait `{{projet}}` seul, toujours connu.
      L'essai R-1 qui figeait « à compléter » hors crochets (`bao9-phrase-type`, m2) est adapté à cette règle.
    - **v2** : phrase de la liste fermée et de l'écriture à crochets près du champ (`PHRASE_SYNTAX_HELP`) : « … les crochets qui
      entourent une variable ne sont jamais envoyés … ».
    - **v3** : `VARIABLE_IN` retiré ; les variables sont lues par `usedVariables` (render.ts, CH-12) ; garde de source.
    - Serveur (`src/backend/modules/mailsend/**`) : migration `mailsend.0001_init` (DDL seul) ; une ligne par niveau à
      identifiant stable (identifiant du projet ; identifiant fixe pour l'espace) : deux postes qui règlent le même niveau
      écrivent la même ligne ; `body` nul = rien de réglé (la révision continue) ; règle de révision commune (`rev`, 0 = jamais
      écrite ; `CONFLICT` sinon) ; écriture égale sans effet ; `assertWritable` pour le projet ; événement `updated` du genre
      `mailsend_phrase`, changement de la clé `body`. Réplication : `replicatedTables` et `tableScopes` (portée projet, ligne de
      l'espace à `project_id` nul), aucune ligne de `sync/service.ts`.
    - Droits (bloc BAO-9 du catalogue) : `mailsend.phrase` `r(…, 'communications', optProject())` ; `setProjectPhrase`
      `w(…, 'communications', project())` ; `setWorkspacePhrase` `a(…, 'communications')`. Aucun groupe ni rôle nouveau.
    - Écrans : `components/send-by-mail/PhraseSettings.tsx` (écart D19) : section « Phrase d’envoi du compte rendu (espace) »
      dans la page « Connecteurs », « (projet) » dans l'onglet « Communications » (toute la largeur, sous la communication) ;
      lectures par `callIfAllowed` / `decisionFor` ; écriture épinglée au compte de la décision (`callFor`) ; sans droit de
      régler : phrase employée en lecture seule ; « Revenir à la phrase de l’espace / du produit ». Boutons « Régler pour… »
      (« Enregistrer… » entrait en collision avec `getByRole('button', { name: 'Enregistrer' })` des e2e de COM-1, trouvé au
      premier passage). Les deux panneaux lisent la phrase par `useMinutesPhrases` (même aide, Q6).
  - **Fichiers** : attribués — `src/core/connectors/send-choice.ts`, `src/core/contracts/api/mailsend.ts` (neuf),
    `src/backend/modules/mailsend/{index,migrations,service}.ts` (neufs), `src/renderer/components/send-by-mail/PhraseSettings.tsx`
    (neuf), `phrase.tsx` (en-tête seulement), `send-by-mail.css` (règles ajoutées), `src/renderer/features/mailsend/MinutesMailPanel.tsx`,
    essais `tests/unit/bao9-phrase-reglee.test.ts`, `tests/unit-web/bao9-phrase-reglee.test.ts`,
    `tests/integration/bao9-phrase-droits.test.ts`, `tests/integration/bao9-phrase-deux-postes.test.ts`,
    `tests/e2e/bao9-phrase-reglee.spec.ts` (neufs), `tests/unit/bao9-phrase-type.test.ts` (essai m2 adapté à v1), cette fiche ;
    partagés et passages : voir D18 ; fiche BAO-7 : une entrée de journal (P-6).
  - **Rouge d'abord (sorties gardées).**
    - `npx vitest run tests/unit/bao9-phrase-reglee.test.ts` : « Tests 11 failed (11) » ; « TypeError: chosenMinutesPhrase is
      not a function » ; garde v3 rouge (`\{\{` trouvé dans `send-choice.ts`).
    - `npx vitest run tests/integration/bao9-phrase-droits.test.ts` : « Tests 6 failed (6) » ; « PosError: Opération inconnue :
      mailsend.phrase. ».
    - Écrits après le code, prouvés par mutation : `bao9-phrase-deux-postes` (M5, M6), essais d'écran (M9, M10), e2e (M12).
    - Premier passage de `bao9-phrase-deux-postes` : rouge sur le montage (contrôle « aucune réception en échec » après un refus
      au point) : comportement réel relevé, voir Limites.
  - **Vert (décomptes recopiés des sorties).**
    - `npx vitest run bao9-phrase` : « Test Files 6 passed (6) ; Tests 52 passed (52) » (avant l'essai ajouté après M2) ;
      `bao9-phrase-droits` : « Tests 7 passed (7) » ; `bao9-phrase-deux-postes` : « Tests 3 passed (3) ».
    - `npx vitest run bao9 conn-m365 onglets-projet-garde communications f3-ecrans sans-effet f1a-sans-migration aud-8
      ui-sombre-clair cal-pret-ecrans mots` : « Test Files 73 passed (73) ; Tests 795 passed | 1 expected fail (796) » (l'attendu
      en échec est celui de D8).
    - Gardes partagées : `migrations-frozen`, `recovery-fields-inventory`, `f3b-garde-inventaire`, `sav-anon-inventaire`,
      `f1a-classement-tables`, `access`, `collab-doc-contrats`, `connectors-portees`, `sync-portees` : vertes ; **rouges hors de
      mes fichiers, en demandes** : `tl2-historique-api` et `w4-1-journal-genres` (D14), `cal-pret-fichier` (D15),
      `sync-dossier-recuperation` (20 bis, D16).
    - `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
      `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-9` (début et fin) : « Verdict : aucun chevauchement
      trouvé ».
    - `node scripts/build.mjs` : « Build terminé : dist/ (78 paquets regroupés…) » ; `PROJECT_OS_REQUIRE_ACCESS=1 node
      scripts/run-e2e.mjs tests/e2e/bao9-phrase-reglee.spec.ts tests/e2e/bao9-phrase-type.spec.ts tests/e2e/bao9-envoi-courriel.spec.ts
      tests/e2e/bao9-compte-rendu-smtp.spec.ts tests/e2e/conn-m365-ecrans.spec.ts tests/e2e/communications.spec.ts
      tests/e2e/aud-3-communications.spec.ts tests/e2e/connectors-mail.spec.ts` : premier passage « 2 failed | 9 passed »
      (collision « Enregistrer », corrigée), puis `communications`, `aud-3-communications`, `bao9-phrase-reglee` : « 3 passed ».
      E2e qui ouvrent la page « Connecteurs » ou l'onglet « Communications » (`audit-unsaved-forms`, `bao-7-rapport`,
      `bao12-plan`, `conn-jt-jira`, `conn-jt2-trello`, `connectors-lignes-signalees`, `connectors-rapprochement`,
      `connectors-sources`, `connectors-webdav`, `connectors`, `onglets-plus`, `ux-six-familles`, `w3-1-parcours-sans-ia`) :
      « 23 passed (3.3m) ».
    - Suite complète `npx vitest run` (2 236 s, commit `46d9817`) : « Test Files 10 failed | 1900 passed | 5 skipped (1915) ;
      Tests 23 failed | 21026 passed | 3 expected fail | 202 skipped (21254) ». Échecs : les 19 connus du lecteur OneNote
      facultatif absent de ce conteneur (`one-wasm-component` 10, `documents-one` 4, `one-wasm-parity` 2, `formats-pieces`
      unité 1 et intégration 1, `formats-matrix` 1) et les 4 attendus des demandes : `tl2-historique-api` 1 et
      `w4-1-journal-genres` 1 (D14), `cal-pret-fichier` 1 (D15), `sync-dossier-recuperation` 1 (D16). Aucun autre fichier en
      échec, gardes `onglets-projet-garde`, `t4`/`t5`/`t6-sans-effet`, `f1a-sans-migration`, `f3-ecrans` comprises.
  - **Essais réels exigés.**
    - Deux postes et un point réels (`bao9-phrase-deux-postes`) : phrases du projet et de l'espace réglées sur A, reçues sur N,
      tables identiques au point, sur A et sur N ; panneau de N prérempli de la phrase reçue (même aide) ; réglage concurrent :
      voir Limites ; « Revenir à la phrase de l’espace » réglé sur N reçu sur A et au point.
    - Droits (`bao9-phrase-droits`, rôles prédéfinis) : Responsable de projet (attribué au projet, puis à tout l'espace) règle la
      phrase d'un projet, jamais celle de l'espace ; Contributeur et Observateur lisent la phrase effective, refusés au réglage
      (`FORBIDDEN`), **même message que la phrase soit réglée ou non**, rien du texte dans l'erreur ni dans les refus inscrits ;
      compte limité à un autre projet : ni lecture (du projet comme de l'espace), ni réglage ; liste fermée et 1 001 caractères
      refusés avec la phrase ; projet clos refusé.
    - Export anonymisé (`bao9-phrase-deux-postes`) : phrase citant un nom de la liste des personnes et une adresse : remplacés
      dans les deux lignes ; fichier anonymisé entier sans le nom ni l'adresse (événements compris) ; inventaire CH-130 à jour.
    - Rejeu `update('body')` : clé `body` dans `sync_ops.changes`, valeur versée par `enteredValues`, pour les deux méthodes.
    - Fichier du projet (F1A, `collectProject`) : la ligne du projet est reprise, jamais celle de l'espace ni d'un autre projet.
    - Migration figée et listes figées : `migrations-frozen` mis à jour (fichier partagé) ; `cal-pret-fichier` en demande (D15).
    - E2e des deux panneaux (`bao9-phrase-reglee.spec.ts`) : refus de `{{retards}}` avant tout appel ; phrase de l'espace
      enregistrée dans « Connecteurs », montrée comme employée dans l'onglet du projet ; phrase du projet enregistrée ; panneaux
      « messagerie du projet » et « Outlook » préremplis aux vraies valeurs ; « Ne rien joindre » : variante du produit ; envoi
      SMTP du texte prérempli reçu tel quel ; retour à la phrase de l'espace repris par les deux panneaux.
  - **Mutations (12 lancées, 12 tuées ; code restauré après chacune, contrôlé par `git diff --quiet`).** Refus de droit :
    M1 réglage du projet passé en lecture (1 rouge : Contributeur et Observateur acceptés) ; M2 réglage de l'espace passé en
    écriture (**a d'abord survécu** : aucun Responsable attribué à tout l'espace dans l'essai ; essai ajouté, puis 1 rouge) ;
    M3 lecture « toujours permise » (1 rouge : compte d'un autre projet) ; M11 `assertWritable` retiré (1 rouge : projet clos).
    Autres : M4 règle de la phrase retirée au serveur (1) ; M5 révision ignorée (2, dont deux postes) ; M6 table non répliquée
    (1) ; M7 m-c ignoré (1) ; M8 v1 retirée (3) ; M9 espace avant projet (5) ; M10 écran éditable sans droit (1) ; M12 (produit
    construit) panneau Outlook sans la phrase réglée : e2e « 1 failed ».
  - **Limites.**
    - **Réglage concurrent (règle commune constatée, comme BAO-2)** : A et N règlent le même niveau depuis la même révision ; le
      point retient le premier arrivé et refuse l'autre (`CONFLICT`, « 1 refusée par le point ») ; le poste refusé **garde sa
      propre phrase** et l'opération reçue y reste « non appliquée » tant que la personne n'agit pas ; un nouveau réglage depuis
      ce poste remet les trois ensemble. Aucun conflit à arbitrer n'est ouvert (`sync.conflicts` vide). Écrit au guide 12.
    - Hors crochets, une variable sans valeur laisse les mots qui l'entourent (« Réunion  du projet … ») : écrit au guide.
    - La page « Connecteurs » montre la phrase de l'espace en lecture seule à qui peut lire les communications de l'espace,
      sans pouvoir la régler.
    - Pas d'e2e en équipe à plusieurs comptes (preuve des droits par l'API réelle et par les essais d'écran) ; serveurs simulés.
    - Les rouges D14 à D16 restent sur la branche jusqu'à l'intégration.
  - **Décisions ouvertes** : aucune question nouvelle au propriétaire ; règle v1 (retrait au rendu) = proposition appliquée, à
    relire ; demandes D14 à D19 ; Q2, Q3 inchangées ; D2 à D13 d'avant.
- 2026-11-20 — **Relance 1 de l'étape R-2 (relecture de niveau 3 de `5ae2412c...a7b62fdb` : conforme avec réserves, aucun
  bloquant)**, livrée sur la branche. Base : tête de la branche `a7b62fd` (le poste local avait `5258b8e` : avance rapide
  faite, aucun conflit). Commits `8c6463d` (m1, m2), `0705cb2` (m4, D14 à D16), plus celui de ce journal. À intégrer et
  vérifier par l'orchestrateur sur le produit assemblé.
  - **m1 (fuite par une réponse) — corrigé.** `mailsend.setProjectPhrase` et `mailsend.setWorkspacePhrase` ne rendent plus
    que ce qu'elles ont écrit : `MailPhraseWrite { body, rev }` (contrat `mailsend.ts`, titulaire BAO-9, non encore intégré :
    D17 mise à jour), ni l'autre niveau, ni un auteur. Service : `write` rend `{ body, rev }` ; écriture égale : `{ body,
    rev }` inchangés. L'écran relisait déjà par `mailsend.phrase` (`q.reload()`), il n'emploie pas la réponse. Aucune autre
    réponse d'écriture du module. Essai `tests/integration/bao9-phrase-reponses.test.ts` : rôle sur mesure avec la **seule**
    capacité `mailsend.setProjectPhrase` (lecture refusée, `FORBIDDEN`) : réponse sans « Bonjour à tous » (texte de l'espace)
    ni « Camille » (son auteur) ; de même pour la seule capacité `mailsend.setWorkspacePhrase` et la phrase du projet.
    `bao9-phrase-droits` adapté (réponse `{ body, rev }`, détail relu par `mailsend.phrase`).
  - **m2 (écriture sans effet) — corrigé.** La ligne existante est mise à jour par `WHERE id = ? AND rev = ?` avec
    `before.id` ; l'événement nomme cette ligne ; nombre de lignes changées différent de 1 : `CONFLICT` (« La phrase d’envoi
    n’a pas pu être enregistrée : rechargez-la… »), transaction annulée, **aucun événement**, et l'écran ne dit pas « Phrase
    enregistrée » (il ne le dit qu'après une réponse sans erreur). Essais (même fichier) : ligne du projet d'identifiant
    différent (fichier forgé) : changée, événement sur cet identifiant, changement `body` exact ; même chose pour la ligne de
    l'espace ; mise à jour ignorée par la base (déclencheur SQLite `RAISE(IGNORE)`, aucune ligne changée) : `CONFLICT`, nombre
    d'événements inchangé, phrase inchangée.
  - **m3 (retour en arrière) — écrit.** Voir « Limites » ci-dessous.
  - **m4 (brouillon effacé) — corrigé.** `PhraseSettings.tsx` : la clé du formulaire n'est plus la révision
    (`${level}-${projectId}`) ; le brouillon garde la révision sur laquelle il a été commencé ; quand une autre révision
    arrive et diffère du brouillon (`newerArrived`), le formulaire garde le texte et dit en une phrase : « Une version plus
    récente de cette phrase est arrivée (réglée le … par …) : votre modification est gardée, et « Régler pour… » la
    remplacerait. » avec le bouton **Reprendre la version reçue**. Le brouillon n'est remis à la phrase réglée qu'après un
    enregistrement réussi d'ici (`onSave` rend `true`) ou à la demande. Règle du poste refusé dans un conflit (guide 12)
    inchangée. Essais : rendu (`tests/unit-web/bao9-phrase-reglee.test.ts`, « m4 : … » : brouillon gardé, phrase et bouton
    montrés, « Régler » permis ; aucun avis si le brouillon est sur la révision lue, égal à la version reçue, ou absent ;
    garde de source sur la clé) ; e2e (`bao9-phrase-reglee.spec.ts`, étape 6 : brouillon saisi, phrase du projet réglée
    hors du formulaire par l'API, avis visible, champ gardé, « Reprendre la version reçue » met la phrase reçue). Guides 12 et
    15 : une phrase chacun (mes paragraphes).
  - **m5 (facultatif) — limite écrite, non fait** : voir D20 (le panneau Outlook n'a qu'un passage borné ; le faire dans un
    seul panneau rendrait les deux différents, Q6). Guide 12 : « à l’ouverture d’un panneau d’envoi, le temps de lire les
    réglages, le champ « Texte » montre un instant la phrase du produit, puis la phrase réglée (un texte déjà modifié n’est
    jamais remplacé) ».
  - **D14 à D16 appliquées (passages accordés par la coordination)** : `src/core/contracts/api/core.ts` (`'mailsend_phrase',`
    entre `'mail_account',` et `'meeting',`) ; `src/backend/modules/backup/audit.ts` et
    `src/renderer/features/history/JournalPage.tsx` (`mailsend_phrase: 'Phrase d’envoi du compte rendu',` après `report:`) ;
    `tests/integration/cal-pret-fichier.test.ts` (titre « 58 au lieu de 57 », `toHaveLength(58)`, `'mailsend_phrases'` dans la
    liste, commentaire « BAO-9 R-2 ») ; `tests/integration/sync-dossier-recuperation.test.ts` (deux recettes de « (20 bis) »,
    texte de D16). Les quatre rouges relevés (`tl2-historique-api`, `w4-1-journal-genres`, `cal-pret-fichier`,
    `sync-dossier-recuperation`) : « Test Files 4 passed (4) ; Tests 47 passed (47) ». D17 : texte exact écrit dans la demande
    (la coordination l'inscrit). D18, D19 : acceptées, rien à faire.
  - **Décision de la coordination (remarque `catalog.ts` l. 1222)** : écrite au guide 15, puce « Phrase d’envoi du compte
    rendu » de « ## Droits », en une phrase : la phrase de l'espace reste dans le groupe « Communications », nature
    administration ; un rôle sur mesure qui reçoit cette nature dans ce groupe sur tout l'espace peut la régler ; aucun rôle
    prédéfini ne change. `catalog.ts` non touché.
  - **Fichiers** : `src/core/contracts/api/mailsend.ts`, `src/backend/modules/mailsend/service.ts`,
    `src/renderer/components/send-by-mail/PhraseSettings.tsx`, `send-by-mail.css` (une règle), essais
    `tests/integration/bao9-phrase-reponses.test.ts` (neuf), `bao9-phrase-droits.test.ts`, `tests/unit-web/bao9-phrase-reglee.test.ts`,
    `tests/e2e/bao9-phrase-reglee.spec.ts` ; passages D14 à D16 (ci-dessus) ; guides 12 et 15 (mes paragraphes) ; cette fiche.
  - **Rouge d'abord (sorties gardées).** `npx vitest run tests/integration/bao9-phrase-reponses.test.ts` avant correction :
    « Tests 5 failed (5) » ; m1 projet : « expected '{"project":{"body":"Phrase de Willy :…' not to contain 'Bonjour à tous' » ;
    m1 espace : « expected { project: null, workspace: { …(4) } } to deeply equal { …(2) } » (rouge par la forme seulement :
    l'ancienne réponse de l'espace ne portait pas la phrase du projet) ; m2 lignes d'autre identifiant : « expected [ { …(3) } ]
    to deeply equal [ { …(3) } ] » (deux) ; m2 aucune ligne changée : « Error: Refus attendu ». Rendu m4 contre l'ancien
    `PhraseSettings.tsx` (fichier de `HEAD` remis le temps de l'essai, puis restauré) : « Tests 1 failed | 9 passed (10) » ;
    « expected '<section class="card send-mail-phrase…' to contain '>Mon brouillon : {{reunion}}</textare…' ».
  - **Mutations (6 lancées, 6 tuées ; fichier restauré après chacune, contrôlé par `cmp`).** MA (m1) : la réponse du projet
    rejoint l'espace → 2 rouges (`bao9-phrase-reponses` m1 projet, `bao9-phrase-droits` premier essai). MB (m2) : mise à jour
    par l'identifiant calculé → 2 rouges (lignes d'autre identifiant, projet et espace). MC (m2) : nombre de lignes changées non
    vérifié → 1 rouge (aucune ligne changée). MD (m4) : clé du formulaire remise à la révision → 1 rouge. ME (m4) : avis jamais
    montré → 1 rouge. MF (m4) : brouillon remplacé par la version reçue → 1 rouge.
  - **Vert (décomptes recopiés des sorties).**
    - `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « Frontières d’architecture : conformes. » ;
      `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-9` : « Verdict : aucun chevauchement trouvé ».
    - `npx vitest run bao9 mailsend communications conn-m365 sync-portees sync-dossier-recuperation anonym sav-anon
      migrations-frozen recovery-fields f3b-garde f1a-classement onglets-projet-garde tl2-historique w4-1-journal cal-pret-fichier
      collab-doc-contrats connectors-portees` : « Test Files 73 passed (73) ; Tests 808 passed | 1 expected fail | 1 skipped
      (810) » (l'attendu en échec est celui de D8).
    - `npx vitest run sync access acces droits sans-effet f1a-sans-migration f3-ecrans garde` : « Test Files 221 passed (221) ;
      Tests 1859 passed | 1 expected fail | 55 skipped (1915) ».
    - `npx vitest run mots ui-sombre-clair aud-8 journal historique audit cal-pret-ecrans statique static styles` : « Test
      Files 72 passed (72) ; Tests 639 passed | 1 skipped (640) ».
    - `node scripts/build.mjs` : « Build terminé : dist/ (78 paquets regroupés…) ». `PROJECT_OS_REQUIRE_ACCESS=1 node
      scripts/run-e2e.mjs tests/e2e/bao9-phrase-reglee.spec.ts tests/e2e/bao9-phrase-type.spec.ts tests/e2e/bao9-envoi-courriel.spec.ts
      tests/e2e/bao9-compte-rendu-smtp.spec.ts tests/e2e/conn-m365-ecrans.spec.ts tests/e2e/communications.spec.ts
      tests/e2e/aud-3-communications.spec.ts tests/e2e/connectors-mail.spec.ts` : « 1 failed | 10 passed (1.4m) » ; l'échec :
      `conn-m365-ecrans` « Responsable de projet … envoie le compte rendu » (Word) : « Le contenu ou le compte a changé depuis
      l’aperçu … revoyez l’aperçu. Rien n’a été envoyé. » = D8/D9 (export Word non reproductible d'une tranche de deux secondes
      à l'autre), fichier d'un autre chantier non touché ; rejoué seul : « 2 passed (13.7s) ». `bao9-phrase-reglee` (étape 6
      de m4 comprise) vert. Écrans qui ouvrent « Connecteurs » ou « Communications » : `audit-unsaved-forms`, `bao-7-rapport`,
      `bao12-plan`, `connectors`, `onglets-plus`, `ux-six-familles`, `w3-1-parcours-sans-ia`, `connectors-sources` : « 18 passed
      (3.0m) ». Suite vitest complète non relancée à cette relance.
  - **Limites.**
    - **Retour en arrière (m3).** Un espace où cette version a appliqué la migration `mailsend.0001_init` ne s'ouvre plus avec
      une version plus ancienne qui ne la connaît pas : celle-ci refuse d'ouvrir l'espace (`WORKSPACE_TOO_NEW`, « Cet espace a
      été créé ou modifié par une version plus récente du logiciel… », `db/migrations.ts` l. 38-43), avant toute écriture :
      rien n'est perdu, l'espace se rouvre avec la version récente. Un poste de l'équipe resté à une version plus ancienne
      reçoit les opérations `mailsend.*` en **échec** (« Opération inconnue : mailsend.… », `api/dispatcher.ts` l. 271 ;
      réception `failed`, `sync/service.ts` l. 3117) : il n'a pas la phrase réglée, ses panneaux préremplissent la phrase du
      produit ; rien d'autre n'est touché. Constaté à la lecture du code, sans essai propre à cette relance.
    - m5 : phrase du produit montrée un instant pendant la lecture des réglages (D20).
    - m4 : « Régler » après l'avis enregistre le brouillon par-dessus la version reçue (choix fait en le sachant, l'avis le
      dit) ; à l'écran, la révision d'enregistrement est la dernière lue.
    - m1 : une écriture égale (même texte) rend la révision inchangée : qui peut régler sans lire peut donc vérifier qu'un
      texte deviné est celui réglé ; la règle commune de révision (`CONFLICT` avec `currentRev`) donne déjà la révision.
  - **Décisions ouvertes** : aucune question nouvelle au propriétaire ; D20 (m5) proposée ; D2 à D19 comme avant (D14 à D16
    appliquées par passage accordé, D17 à inscrire par la coordination).
- 2026-11-21 — **Relance 2 de l'étape R-2 (deux points : m5 par D20 acceptée, détail d'affichage de `PhraseSettings.tsx`)**,
  livrée sur la branche. Base : tête `ec81ebc` (le poste local avait `5258b8e` : avance rapide, aucun conflit). À intégrer et
  vérifier par l'orchestrateur sur le produit assemblé.
  - **m5 (D20) — corrigé, dans les deux panneaux.** `useMinutesPhrases` rend `MinutesPhrasesRead` (`project`, `workspace`,
    `reading`) par l'aide pure `minutesPhrasesRead` : `reading` seulement quand la première lecture n'est pas revenue ; sans droit
    (`callIfAllowed` rend `null`) ou lecture en échec : `reading: false`, rien de réglé, phrase du produit comme avant ; relecture
    après un avis : réglages déjà lus gardés, pas d'attente. `usePhraseBody(phrase, waiting)` : pendant l'attente, champ vide
    (`shownBody`), jamais la phrase du produit ni un texte provisoire ; un texte modifié reste tel quel. Champ « Texte » inactif
    pendant la lecture. Le champ vide bloque déjà l'aperçu (`sendBlock`, `previewBlocked` : « texte vide »).
    `MicrosoftMeetingPanel.tsx` (passage CH-145) : second argument `phrases.reading` de `usePhraseBody` et
    `disabled={phrases.reading}` sur le champ ; rien d'autre (l'appel `minutesMailBody(…, phrases)` reste tel quel : le type rendu
    garde `project` et `workspace`). `MinutesMailPanel.tsx` : même chose (`props.phrases?.reading === true`), prop `phrases`
    élargie d'un `reading?` facultatif. Guide 12 : la phrase de limite remplacée par le comportement.
  - **Après enregistrement — corrigé.** `PhraseSettings.tsx` : la réponse `MailPhraseWrite { body, rev }` est gardée
    (`written`, avec son niveau et son projet) ; `phrasesShown` la met à la place du niveau écrit tant que la relecture n'a pas
    rapporté une révision au moins aussi récente ; le champ ne repasse donc plus par l'ancienne phrase pendant `q.reload`.
    Contrat `mailsend.ts`, serveur et droits non touchés.
  - **Fichiers** : `src/renderer/components/send-by-mail/phrase.tsx`, `PhraseSettings.tsx`,
    `src/renderer/features/mailsend/MinutesMailPanel.tsx`, `src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx`
    (CH-145), `tests/unit-web/bao9-phrase-attente.test.ts` (nouveau), `docs/guide/12-connecteurs-assistants.md` (ma phrase), cette fiche.
  - **Rouge d'abord** : `npx vitest run tests/unit-web/bao9-phrase-attente.test.ts` avant le code : « Tests 7 failed | 2 passed
    (9) » (« minutesPhrasesRead is not a function », « expected '<textarea id="_R_0_-body" rows="5" ar…' to match /disabled=""/ »,
    « expected 'Phrase du produit' to be '' », gardes de source des deux panneaux, « phrasesShown is not a function » ×2, garde de
    la réponse gardée). Les deux verts dès le départ : compte sans droit et phrase réglée lue (comportement d'avant, à garder).
  - **Mutations (6 lancées, 6 tuées ; fichier restauré après chacune, contrôlé par `cmp`)**, sur `bao9-phrase-attente`,
    `bao9-phrase-reglee`, `bao9-phrase-type` : M1 attente ignorée dans `shownBody` → 2 rouges ; M2 « sans droit » pris pour « en
    lecture » → 1 ; M3 écriture non gardée (`phrasesShown` rend les réglages lus) → 2 ; M4 Outlook sans `disabled` → 1 ; M5
    messagerie sans `disabled` → 2 ; M6 messagerie sans l'argument d'attente → 2.
  - **Vert (décomptes recopiés des sorties).** `npm run typecheck` : code 0 ; `npm run lint:boundaries` : « Frontières
    d’architecture : conformes. » ; `npx vitest run bao9 mailsend communications conn-m365 onglets-projet-garde` : « Test Files 30
    passed (30) ; Tests 309 passed | 1 expected fail (310) » (l'attendu en échec est celui de D8). `node scripts/build.mjs` :
    « Build terminé : dist/ (78 paquets regroupés…) » ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs
    tests/e2e/bao9-phrase-reglee.spec.ts tests/e2e/bao9-phrase-type.spec.ts tests/e2e/bao9-envoi-courriel.spec.ts
    tests/e2e/conn-m365-ecrans.spec.ts tests/e2e/communications.spec.ts` : « 8 passed (46.8s) ».
  - **Limites.**
    - Preuve de l'attente et de l'écriture gardée par rendu statique, aides pures et gardes de source ; aucun e2e ne saisit
      l'instant de la lecture ou de la relecture (trop court sur le produit construit) : les e2e prouvent que le parcours reste juste.
    - Pendant l'attente, l'aide sous le champ dit toujours « Texte prérempli d’une phrase type… » (le passage CH-145 ne couvre pas
      `PhraseRestore`) ; le champ est vide et inactif.
    - Après un enregistrement, la date et l'auteur de la nouvelle phrase ne s'affichent qu'au retour de la relecture.
  - **Décisions ouvertes** : aucune question nouvelle au propriétaire ; aucune demande nouvelle ; D2 à D19 comme avant.

- **Relance 3 de R-2 (clé technique à l'écran ; essai manquant de la relance 2).**
  - **Constat** : l'aide du champ « Phrase » (`PhraseSettings.tsx`, l. 36) écrivait `{{version_compte_rendu}}` : clé brute vue par la garde des écrans. Elle ne s'affiche qu'à cet endroit (réglage de l'espace sur « Connecteurs », réglage du projet dans « Communications ») ; les deux panneaux d'envoi n'ont pas cette aide.
  - **Correction** : les valeurs se choisissent par boutons, nommées par `COMMUNICATION_VARIABLES` (aucune seconde liste ; `phraseVariables()` les lit pour les quatre noms de `MINUTES_MAIL_VARIABLES`). `insertToken` met le jeton exact `{{nom}}` au curseur. L'aide ne montre que le modèle « {{nom}} ». Contrat `mailsend.ts`, noms et garde des écrans inchangés.
  - **Essai manquant** : `minutesPhrasesRead({ data: null, loading: true })` rend `reading: false` (`bao9-phrase-attente.test.ts`).
  - **Fichiers** : `src/renderer/components/send-by-mail/PhraseSettings.tsx`, `tests/unit-web/bao9-phrase-reglee.test.ts`, `tests/unit-web/bao9-phrase-attente.test.ts`, cette fiche.
  - **Rouge d'abord** : `w3-3-reunion-assistee` : « clé technique visible (« version_compte_rendu »… » ; `1 failed`. `w3-1-parcours-sans-ia` : `5 passed` avant correction (non reproduit rouge ici ; l'aide se montre après une lecture asynchrone, sans doute une course).
  - **Mutations (4 lancées, 4 tuées, fichier restauré)** : libellé brut → 2 rouges ; jeton altéré → 1 ; aide qui remet la clé → 1 ; attente sur `loading` seul → 1.
  - **Vert** : `typecheck` code 0 ; `lint:boundaries` conforme ; vitest `bao9 mailsend communications conn-m365 onglets-projet-garde` : 30 fichiers, 310 passés + 1 attendu en échec. e2e (`node scripts/build.mjs` puis `run-e2e.mjs`) : w3-1 5 passed ; w3-3 2 passed ; w3-6 21 passed ; bao9-phrase-type 2 ; bao9-envoi-courriel 2 ; conn-m365-ecrans 2 ; communications 1 ; bao9-phrase-reglee 1 passed (16.5s) après remise du mot « variable » dans la phrase des crochets (un premier passage avait échoué sur ce texte).
  - **Limites** : pas de relance complète de vitest après la dernière retouche de texte (seulement `tests/unit-web/bao9`, 72 passés, et `typecheck`) ; les guides 12 et 15 gardent la liste des clés (docs, pas écran).

### 2026-11-22 — Annonce de la coordination (P-6, D-267, moment A)

- Demande **D8** traitée par le chantier de la coordination `COORD-CORRECTIFS-D267` (fiche `docs/chantiers/COORD-CORRECTIFS-D267.md`,
  correctif 1) : `src/backend/modules/meetings/minutes-export.ts` l. 21-26, entrées du paquet Word datées d'une constante (le
  1980-01-01 00:00, point de départ des dates ZIP ; jamais `publishedAt`, qui dépend du fuseau). Passage borné sur un fichier de
  BAO-9 : `tests/integration/bao9-piece-smtp.test.ts` l. 387-395, `.fails` retiré (l. 393) et son commentaire, rien d'autre. Les
  guides 12 et 15 perdent le « défaut connu ». CH-154. *(Orchestrateur, moment A, D-267.)*
- Demande **D9** (essais d'autres chantiers qui dépendent de D8) : `tests/e2e/conn-m365-ecrans.spec.ts` (l. 258) est vérifié sous
  charge par le même correctif. *(Orchestrateur, moment A, D-267.)*
