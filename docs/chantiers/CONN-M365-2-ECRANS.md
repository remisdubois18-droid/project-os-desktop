# CONN-M365-2 — Microsoft 365 : écrans visibles, chefs de projet, compte rendu joint

- **Branche** : `claude/conn-m365-2`
- **UC** : UC-39, UC-29, UC-32
- **État** : actif — session lancée le 2026-11-18 (moment A, D-256) ; tranche poussée sur `claude/conn-m365-2` ; relance 1 du 2026-11-19 poussée (corrections de la relecture adverse, questions 1 et 2 closes par les réponses du propriétaire) ; à intégrer et à vérifier par l’orchestrateur
- **Niveau du modèle** : **niveau 3, Fable 5.2** (jetons de connexion, sécurité), signalé au propriétaire
- **Mission** : Ce chantier **succède** à CONN-M365 (moteur intégré à D-255 ; écrans non inscrits, catalogue « conçu »).
  Il applique les réponses du propriétaire du 2026-11-18 (D-255) : qui relie un compte Microsoft 365 et envoie : « Aussi
  les chefs de projet » ; compte rendu par courriel : « Joindre le document » ; agenda : rendez-vous privés écartés
  (déjà fait) ; résumé partagé : « Adresses complètes » (déjà fait). À construire :
  1. les **deux écrans** de Microsoft 365 visibles : le panneau de la page « Connecteurs » et le panneau de l'écran d'une
     réunion ; e2e de la connexion, du relevé d'agenda, de l'invitation et du courriel, sur serveur simulé ;
  2. l'entrée du catalogue passée à **« testé sur serveur simulé »**, jamais « vérifié » ;
  3. les comptes **Responsable de projet** peuvent relier **leur propre** compte Microsoft et envoyer ; l'Administrateur
     garde tout ce qu'il a ; chaque compte Microsoft ne sert qu'à la personne qui l'a relié ;
  4. le **compte rendu publié** d'une réunion part **en pièce jointe** du courriel, avec aperçu exact et accord avant l'envoi ;
  5. les **libellés du Journal** des genres `m365_account` et `m365_send` (M365-D7) et l'**export anonymisé** des deux
     tables Microsoft 365 (M365-D8).

## Résultats attendus

- Page « Connecteurs » : panneau Microsoft 365 visible ; créer, connecter, tester, déconnecter, retirer un compte ;
  relever l'agenda d'une période. Écran d'une réunion : panneau « Outlook » visible ; invitation et courriel.
- e2e sur l'application assemblée, contre le faux fournisseur d'identité et le faux serveur Graph : connexion, relevé
  d'agenda (choix ligne à ligne, puis réunion créée), invitation, courriel, courriel avec le compte rendu joint.
- Un compte Responsable de projet relie son compte et envoie dans son projet ; il ne se sert jamais du compte d'un autre ;
  il ne déconnecte ni ne retire le compte d'un autre ; il ne voit que ses propres comptes dans la liste (choix prudent
  en attendant la question 2) ; il ne peut pas envoyer le compte rendu d'une réunion d'un projet qui n'est pas le sien.
  L'Administrateur garde ses droits actuels. Prouvé par essais (un essai par refus) et e2e.
- Compte rendu joint : seule une version **publiée** ; aperçu qui nomme la pièce (nom, format, version, taille, empreinte) ;
  l'accord couvre le message entier, pièce comprise ; refus net sans version publiée.
- Catalogue : `microsoft-graph` à « testé sur serveur simulé », preuve citée.
- Journal et export CSV : « Compte Microsoft 365 » et « Envoi par Microsoft 365 » au lieu des clés brutes. Export
  anonymisé : plus aucune adresse, nom ou libellé de personne en clair dans les deux tables Microsoft 365. Si l'aide
  existante (zone SAV) ne sait pas traiter la liste JSON `recipients` ni le résumé `m365_send`, ce point devient une
  **Demande** à l'orchestrateur (zone SAV), écrite comme limite ; tu n'écris pas une seconde façon de pseudonymiser.
- Guide ch. 12 à jour (écrans, droits des chefs de projet, pièce jointe).

## Fichiers attribués (seuls modifiables)

Zone reprise de CONN-M365 (même liste, la fiche de CONN-M365 exceptée) :

- `src/core/connectors/catalog/microsoft-graph.ts`
- `src/core/connectors/microsoft/**`
- `src/backend/modules/connectors/microsoft/**`
- `src/backend/modules/connectors/oauth*.ts`
- `src/renderer/features/connectors/microsoft/**`
- `src/core/contracts/api/connectors.ts` (seulement les entrées `connectors.m365*`, `m365MailInput` et les types `M365*` ;
  voir les précisions). CONN-JT2 (même vague) y a un passage borné : `WEBDAV_AUTHS` (l. 132-133) et
  `'connectors.setSecret'` (l. 294-297) sont à lui ; tu n'y touches pas.
- `tests/unit/conn-m365-*.test.ts`
- `tests/unit-web/conn-m365-*.test.tsx`
- `tests/integration/conn-m365-*.test.ts`
- `tests/e2e/conn-m365-*.spec.ts`
- `tests/fixtures/conn-m365/**`
- `docs/chantiers/CONN-M365-2-ECRANS.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `src/core/access/catalog.ts` : **ton bloc** « CONN-M365 » (l. 559-575) est repris par ce chantier ; tu peux y changer
  la nature et la portée des douze entrées `connectors.m365*` (et y écrire le commentaire du bloc au nom de CONN-M365-2).
  Rien hors de ce bloc ; aucun groupe nouveau dans `ACCESS_GROUPS`.
- `docs/guide/12-connecteurs-assistants.md` : section « Outlook et Microsoft 365 » seulement (l. 240 à 339 ; « ## Fournisseurs »
  commence l. 340) ; le tableau
  d'état du haut reste à l'orchestrateur.
- `src/backend/modules/sync/recovery-fields.ts` : entrées de méthodes nouvelles seulement (aucune n'est prévue).

## Passages bornés

Chaque passage : la seule modification dite ici, annoncée au journal de la fiche.

- `src/renderer/features/connectors/index.tsx` — **zone CF** (actif, en pause ; demande M365-D2) : l'import
  `import { microsoftMeetingPanels } from './microsoft';` et, dans `connectorsFeature`, la ligne
  `meetingPanels: microsoftMeetingPanels,`. Rien d'autre.
- `src/renderer/features/connectors/ConnectorsPage.tsx` — **zone CF** (M365-D2) : l'import
  `import { MicrosoftPanel } from './microsoft';` et `<MicrosoftPanel />` juste après `<MailPanel />` (l. 218). Rien d'autre.
- `src/renderer/features/history/JournalPage.tsx` — **zone COORD** (ligne `UC37.ecran-journal`, dernier responsable A,
  clos). Le chemin `src/renderer/features/journal/JournalPage.tsx` cité au moment A **n'existe pas** : l'écran « Journal »
  est dans `features/history/`. Deux lignes ajoutées après `mail_account` (l. 78) : `m365_account: 'Compte Microsoft 365',`
  et `m365_send: 'Envoi par Microsoft 365',`.
- `src/backend/modules/backup/audit.ts` — **zone SEC** (actif ; `audit.ts` est exclu de la zone SAV) : les deux mêmes
  lignes après `mail_account` (l. 142), même texte que l'écran.
- `src/backend/modules/backup/anonymize.ts` — **zone SAV** (actif) : dans `PERSON_NAME_TABLE_COLUMNS` (l. 84-95), deux
  entrées ajoutées **juste après l'entrée `connector_mail_accounts` (l. 86)**, jamais en fin de table (RES-PERS2 ajoute
  après `people_aliases`), dans un commentaire au nom de CONN-M365-2 : `connector_m365_accounts` (`username`, `display_name`,
  `label`) et ce qu'il faut pour `connector_m365_sends` (`recipients`, voir les précisions). Aucune ligne existante modifiée.
- **Aucun passage sur `src/backend/modules/meetings/minutes-export.ts`** (corrigé à la relecture du moment A, D-256) :
  le module `connectors` ne peut pas importer un autre module du serveur (`scripts/check-boundaries.mjs` l. 135-140).
  Le fichier du compte rendu s'obtient par un **appel imbriqué** à la méthode existante :
  `ctx.app.call('meetings.exportMinutes', { meetingId, version, format, targetPath: <fichier dans un dossier de travail
  privé, créé puis effacé par ton service> })`, puis lecture des octets. Cette méthode refuse une version non publiée et
  passe par le contrôle d'accès du compte qui envoie (jamais autour). Si `targetPath` est refusé pour ce dossier, écris
  une **Demande** à l'orchestrateur et continue le reste.
- `src/backend/modules/connectors/mail-wire.ts` — **zone CF** : **ajout** d'une fonction exportée qui fabrique un message
  `multipart/mixed` (texte + une pièce) à côté de `buildMessage` (l. 591), en réutilisant ses règles (en-têtes encodés
  par `encodeHeader`, l. 577, base64 en lignes de 76 caractères). `buildMessage`, `smtpSend` et `OutgoingMail` ne changent pas.
- `src/backend/modules/connectors/migrations.ts` — **zone CF** : seulement si la trace garde la pièce jointe, une
  migration **ajoutée** (`connectors.0009_…`, `ALTER TABLE connector_m365_sends ADD COLUMN …`) ; `0007` et `0008`
  intactes ; empreinte ajoutée dans `tests/unit/migrations-frozen.test.ts`.
- `src/backend/modules/connectors/index.ts` — **zone CF** : aucune modification prévue. Si le service a besoin du
  contexte du module (lecture d'une réunion), le changement se fait dans `microsoft/handlers.ts` (attribué).

## Règles de la session (communes aux chantiers de D-256)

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

## Précisions du moment A pour CONN-M365-2

**Lis d'abord** `docs/chantiers/CONN-M365-OUTLOOK.md` : demandes M365-D1 à D9, questions, limites, relance 1. Ses
fichiers, ses décisions techniques et ses essais sont ta base. Ne refais rien de ce qui y est fait.

### 1. Écrans visibles (M365-D2) et e2e

- Les composants existent : `microsoft/MicrosoftPanel.tsx`, `microsoft/MicrosoftMeetingPanel.tsx`, et l'export
  `microsoftMeetingPanels` (`microsoft/index.tsx`, l. 16 ; clé `connectors-m365`, ordre 30). Ils n'ont été vérifiés que
  par le contrôle de types : attends-toi à des défauts d'écran.
- Point d'extension : `MeetingPanel` et `MeetingPanelContext` (`src/renderer/features/types.ts`, l. 127-139). Le contexte
  ne donne que le projet, `meetingId`, la catégorie et `editable` : le panneau lit le reste par l'API.
- **Le navigateur n'est pas ouvert par le produit** (M365-D1 toujours ouverte : `setOAuthBrowser` n'est appelé nulle part
  dans `src/`). Parcours prévu : `pending.opened = false`, l'écran montre l'adresse à ouvrir. En e2e, lis cette adresse
  à l'écran et ouvre-la depuis l'essai (requête vers le faux fournisseur d'identité, qui renvoie vers l'adresse de retour
  locale). Ne touche ni `src/main/**` ni `preload`. Garde M365-D1 en demande si elle reste ouverte.
- Le faux serveur est `tests/fixtures/conn-m365/simulated-m365.ts`. Son adresse se **saisit dans le formulaire** du compte
  (adresses de connexion et de Graph réglables ; `http` permis sur la boucle locale) : aucune variable d'environnement.
- Modèle d'e2e avec serveur simulé : `tests/e2e/conn-jt-jira.spec.ts` (CONN-JT, intégré).
- Feuilles de style : classes existantes de `connectors.css` seulement ; aucune couleur codée en dur.

### 2. Catalogue « testé sur serveur simulé » (M365-D4)

- `catalog/microsoft-graph.ts` : `status: 'simulated'`, `evidence: 'tests/integration/conn-m365-outlook.test.ts'` ; mets
  le commentaire d'en-tête à jour. Jamais `verified`, jamais d'attribut `verification` (aucun compte réel).
- `tests/unit/connectors-policy.test.ts:84` accepte déjà le préfixe `tests/integration/conn-` : rien à demander.
- `tests/unit/connectors-verification.test.ts:143` fige `['microsoft-graph', 'conçu']` (zone CF) : il deviendra rouge.
  **Demande** à l'orchestrateur : `['microsoft-graph', TESTED_NETWORK]`. Ton propre essai `conn-m365-core.test.ts:62`
  (attribué) passe à `['simulated', 'tests/integration/conn-m365-outlook.test.ts', 'testé sur serveur simulé']`.
- Le passage rend l'entrée « activable » (`connectorActivatable`) : vérifie ce que cela change à l'écran du catalogue.

### 3. Responsables de projet (« Aussi les chefs de projet »)

- Aujourd'hui, `src/core/access/catalog.ts` l. 563-574 : lister et lire les traces = lecture ; tout le reste =
  administration (`a(...)`). Le préréglage « Responsable de projet » (`src/core/access/presets.ts`, l. 33-39) a toutes les
  lectures et **écritures**, sans l'administration ; attribué sur un projet, il se limite à ce projet.
- Piste : passer en écriture (`w(...)`) les méthodes de compte et d'envoi. Pour les méthodes de **portée espace** (créer,
  connecter, tester un compte, mais aussi **`connectors.m365Accounts`** (lecture de portée espace, l. 563),
  **`m365Disconnect`** et **`m365Archive`**), un Responsable attribué sur un seul projet serait refusé : regarde `anyScope`
  (`catalog.ts` l. 21 ; `src/core/access/decision.ts` l. 266 et 311) — exemple : `providers.catalog`. Les envois et
  l'agenda gardent la portée du projet (`project()`) : un Responsable du projet A n'envoie pas pour le projet B.
- **Piège de sécurité** : `disconnect` (`microsoft/service.ts` l. 335) et `archive` (l. 345) **ne contrôlent pas** le
  propriétaire, contrairement à `assertMine` (l. 368). Passées en écriture telles quelles, un Responsable pourrait
  déconnecter ou retirer le compte d'une autre personne. Règle attendue : on n'agit que sur son propre compte ;
  l'Administrateur garde ce qu'il a aujourd'hui (il peut déconnecter et retirer, il ne se sert jamais du compte d'un autre).
  Le moyen est une décision technique de la session (par exemple une capacité d'administration distincte, ou le contrôle
  au service) : écris-la au journal. **Résultat attendu, pas une piste** : un essai rouge d'abord prouve qu'un Responsable
  ne déconnecte ni ne retire le compte d'un autre, puis vert. Un autre essai prouve qu'un Responsable du projet A ne peut
  pas envoyer le compte rendu d'une réunion du projet B (le contrôle existant, `service.ts` l. 762, est gardé dans le
  nouveau chemin avec pièce jointe).
- Liste des comptes : un Responsable ne voit que **ses propres** comptes (adresses comprises) ; l'Administrateur les voit
  tous (choix prudent en attendant la question 2).
- Le Contributeur, le Valideur et l'Observateur n'ont pas l'écriture du groupe `connectors` : ils restent refusés. Prouve-le.
- Les essais de CONN-M365 donnent aujourd'hui `admin` au compte d'essai (`conn-m365-outlook.test.ts` l. 256-258) : ajoute
  les cas Responsable, sans retirer les cas existants.
- Repère par `git grep` tout essai d'autrui qui fige la nature ou le nombre des méthodes d'administration (par exemple
  `tests/unit/access.test.ts`) ; s'il rougit, **Demande**.
- Libellés des droits : l'e2e `tests/e2e/team-setup.spec.ts` l. 197 refuse le mot « écriture » dans l'écran des rôles
  (échec vu à D-255 avec RES-PERS). Garde des libellés sans ce mot.
- Vérifie que la section « Connecteurs » est visible pour un Responsable (menu, `src/core/ui/templates.ts` l. 41).

### 4. Compte rendu joint (« Joindre le document »)

- **Comment le document est produit aujourd'hui** [constaté dans le code] : `meetings.exportMinutes`
  (`src/backend/modules/meetings/minutes-export.ts`) fabrique, à partir d'une version **publiée**, une **page web (HTML)**
  par `minutesPrintDocument` + `printHtml`, ou un **document Word (DOCX)** par `minutesDocxParts` + `ZipWriter`
  (contrat `src/core/contracts/api/meetings.ts` l. 482-488 : `format: 'html' | 'docx'`). **Il n'y a pas d'export PDF du
  compte rendu.** Nom du fichier : `CR-<référence>-v<n>.<ext>` (`safeFileName`).
- **Réutilise** cette fabrication (CH-12) par l'appel imbriqué à `meetings.exportMinutes` (voir « Passages bornés »).
  N'écris pas une seconde fabrication du Word ni du HTML, et n'importe pas `minutes-export.ts`.
- **Joindre sans changer le contrat d'autres méthodes** :
  - `m365MailInput` (`connectors.ts` l. 230) est fait de `...mailSendInput`, partagé avec `connectors.mailSend` :
    **ne touche pas** `mailSendInput`. Ajoute le paramètre facultatif sur `m365MailInput` seul, par exemple
    `minutes: { version, format }`, valable seulement avec `meetingId`. `connectors.m365MailPreview` et
    `connectors.m365MailSend` le reçoivent tous deux ; le reste du contrat ne change pas.
  - `connectors.m365MailPreview` rend aujourd'hui `MailSendPreview` (l. 713), type partagé avec la messagerie : ne le
    modifie pas. Si l'aperçu doit nommer la pièce, crée un type `M365MailPreview extends MailSendPreview` (nom, format,
    version, taille, empreinte de la pièce) et change le seul résultat de `m365MailPreview`.
  - `M365SendTrace` (l. 889) peut recevoir le nom et l'empreinte de la pièce, jamais son contenu (migration ajoutée si besoin).
- **Message** : aujourd'hui `buildMessage` (texte seul) puis `POST me/sendMail` en MIME base64 (`microsoft/service.ts`
  l. 769-785). Avec la pièce : message `multipart/mixed` (passage borné sur `mail-wire.ts`). L'empreinte de l'accord porte
  sur le message entier, pièce comprise : un compte rendu republié entre l'aperçu et l'envoi change l'empreinte, donc l'envoi
  est refusé. Prouve-le.
- **Lecture de la réunion** : le service est créé avec la session et le coffre seulement (`microsoft/handlers.ts` l. 21).
  Pour lire la réunion et sa version publiée, passe ce qu'il faut depuis `handlers.ts` (attribué) ; passe par le contrôle
  d'accès du compte (lecture de la réunion), jamais autour.
- **Taille** : Microsoft Graph borne la taille d'un envoi MIME. Cherche la limite dans sa documentation, écris-la au guide
  avec sa source et la date, et refuse net au-delà (« Rien n'a été envoyé »). Aucun envoi en plusieurs morceaux.
- **Écran** (`MicrosoftMeetingPanel.tsx` l. 122 et 143) : aujourd'hui l'objet est prérempli et le texte est collé à la
  main. Ajoute le choix de la version publiée et du format ; l'aperçu montre le message et la pièce ; la case d'accord
  vient après l'aperçu. Sans version publiée : message clair (« Publiez le compte rendu avant de l'envoyer »).
- Aucun bouton dans les onglets Réunions ou Communications (zone en pause et BAO-9) : tout passe par le panneau de réunion.

### 5. Journal et export anonymisé (M365-D7, M365-D8)

- Libellés des genres : passages bornés sur `JournalPage.tsx` et `audit.ts` (ci-dessus). Les **actions** reprises par
  CONN-M365 (`secret_set`, `secret_cleared`, `sent`, `send_failed`, M365-D6) ne changent pas : aucun libellé d'action nouveau
  dans `src/core/journal/action-labels.ts`.
- Export anonymisé : l'export emporte **toutes** les tables de l'espace (`src/backend/modules/backup/export.ts` l. 44,
  `otherTables`), donc les deux tables Microsoft 365. `created_by`, `updated_by`, `by_name` sont déjà traités ; `owner_id`
  l'est-il par `PERSON_ID_COLUMN` (`anonymize.ts` l. 98) ? Vérifie-le par un essai.
- `recipients` est une **liste JSON d'adresses** : un ensemble de colonnes « nom » ne suffit peut-être pas. Lis comment
  `anonymize.ts` traite une valeur JSON ou une adresse ; si l'aide existante ne couvre pas ce cas, dis-le en **Demande**
  (zone SAV) au lieu d'écrire une seconde façon de pseudonymiser. Même constat pour `connector_mail_sends`, hors de ce
  chantier : signale-le, ne le corrige pas.
- Résumé partagé d'un envoi (`m365_send`) : il porte les **adresses complètes** (D-255). Prouve que l'export anonymisé
  ne les laisse pas en clair dans les événements.
- Essai attendu : `tests/integration/conn-m365-anonymise.test.ts` (nom libre sous `conn-m365-*`), essai rouge d'abord.

### Inventaires et essais à tenir

- `src/backend/modules/sync/recovery-fields.ts` et `tests/integration/recovery-fields-inventory.test.ts` : les dix
  méthodes d'écriture `connectors.m365*` y sont déjà ; aucune méthode nouvelle n'est prévue. Si tu en ajoutes une,
  classe-la (ajout seul).
- `tests/integration/f3b-garde-inventaire.test.ts` l. 89 : `m365InviteSend` et `m365MailSend` classées ; rien à faire
  sans méthode nouvelle.
- `tests/unit/migrations-frozen.test.ts` : empreinte ajoutée seulement si une migration est ajoutée.
- `tests/integration/connectors-portees.test.ts` : à relancer ; aucune table ni genre nouveau n'est prévu.
- Essais d'autres chantiers qui figent une liste et rougiront : `tests/unit/connectors-verification.test.ts` l. 143
  (catalogue) ; tout essai des droits qui compte les méthodes d'administration. **Demande** : l'orchestrateur les adapte.
- Contrat : tu modifies `connectors.ts` (seules les entrées `m365*`). Écris dans la fiche le texte de ta ligne pour le
  journal des contrats (§ 8 de `docs/CONTRACTS.md`), comme M365-D6 et M365-D9.

### Demandes de CONN-M365 encore ouvertes (à reprendre, pas à refaire)

- M365-D1 (ouverture du navigateur, `src/main/**`) : reste au coordinateur.
- M365-D3 (garde « un accord ne sert qu'une fois » commune avec `mail-service.ts`) : reste au coordinateur ; la pièce
  jointe ne change pas cette garde.
- M365-D2, D4, D7, D8 : faites par ce chantier (passages ci-dessus).

## Demandes au coordinateur

Chaque demande dit ce qui manque, pourquoi ce chantier ne l'a pas fait lui-même, et le changement exact proposé.

### M365-D1 (reprise, toujours ouverte) — ouverture du navigateur

Inchangée (`docs/chantiers/CONN-M365-OUTLOOK.md`) : `setOAuthBrowser` n'est appelé nulle part dans `src/` ; `src/main/**` n'est
pas attribué. L'écran montre l'adresse à ouvrir ou à copier (`pending.opened = false`), et c'est ce parcours que l'e2e joue.

### M365-D3 (reprise, toujours ouverte) — garde « un accord ne sert qu'une fois » commune avec la messagerie

Inchangée. La pièce jointe ne change pas cette garde (essayé : second envoi du même accord refusé, pièce jointe comprise).

### M365-2-D1 — essai du catalogue d'un autre chantier, devenu rouge comme prévu (zone CF)

- `tests/unit/connectors-verification.test.ts:143` fige `['microsoft-graph', 'conçu']`. L'entrée est passée à « testé sur
  serveur simulé » (mission, point 2) : cet essai échoue (1 essai, vu dans la suite complète).
- **Demandé** : remplacer la ligne par `['microsoft-graph', TESTED_NETWORK],`. Rien d'autre dans ce fichier.
- **Relance 1** : appliquée par l'orchestrateur (hors de cette branche) ; ce chantier n'y touche pas.

### M365-2-D2 — export anonymisé : listes JSON d'adresses et résumé partagé d'un envoi (zone SAV)

- **Constat** [Résultat vérifié, `tests/integration/conn-m365-anonymise.test.ts`] : l'aide de l'export
  (`src/backend/modules/backup/anonymize.ts`) relève la **valeur entière** d'une colonne déclarée et la remplace partout où
  elle apparaît telle quelle. Pour `connector_m365_sends.recipients` (liste JSON d'adresses), la colonne ajoutée par le
  passage borné fait donc remplacer **la liste entière** par un pseudonyme dans la table : plus aucune adresse en clair
  dans les deux tables. Mais chaque adresse, prise seule, n'est pas connue de l'aide : **les adresses des destinataires
  citées dans le résumé partagé d'un envoi (événements `m365_send` de l'historique) restent en clair**. L'adresse du
  compte qui envoie, elle, y est bien remplacée (elle vient de `connector_m365_accounts.username`).
- **Non fait ici**, comme convenu : aucune seconde façon de pseudonymiser. L'essai garde la limite sous `it.fails` : il
  deviendra rouge le jour où l'aide traitera ce cas (il faudra alors le rendre ordinaire).
- **Demandé** (un seul responsable, zone SAV) : pour une colonne déclarée dont la valeur est une liste JSON de textes,
  relever **chaque élément** comme nom de personne (au lieu de la liste entière). Cela règle d'un coup la table et le
  résumé. Même constat, hors de ce chantier : `connector_mail_sends.recipients` n'est pas déclarée du tout.
- **À décider avec elle** : `subject` (objet libre, peut nommer une personne) et, dans `connector_m365_accounts`, `tenant`
  et `client_id` (ils identifient l'organisation, pas une personne) restent en clair. `owner_id` est bien remplacé (c'est
  un identifiant de compte connu de l'aide ; essayé), sans avoir à toucher `PERSON_ID_COLUMN`.
- Effet de bord à connaître : chaque liste de destinataires distincte compte pour une « personne » dans le nombre de
  pseudonymes de l'export.
- **Constat ajouté à la relance 1 (relecture adverse ; lu dans le code, non essayé ici ; non corrigé, zone SAV)** : le
  passage borné déclare `connector_m365_accounts.label` comme nom de personne (`anonymize.ts` l. 89), et l'aide remplace
  ensuite **chaque occurrence** d'un nom relevé dans tout le document (en-tête du fichier, l. 19-21 : « remplacement
  ensuite générique »). Un compte Microsoft 365 d'une autre personne dont le libellé est un mot courant (« Outlook »)
  fait donc remplacer ce mot **partout** dans l'export anonymisé (textes libres, résumés, titres). **À décider avec la
  zone SAV** : retirer `label` de la déclaration (le libellé resterait en clair, alors qu'il porte souvent un nom),
  ne le remplacer que dans sa colonne, ou exiger une longueur ou une forme minimale avant le remplacement générique.
  Le guide conseille d'ici là un libellé distinctif.

### M365-2-D3 — texte pour le journal des contrats (§ 8 de `docs/CONTRACTS.md`)

`| 2026-11-18 | src/core/contracts/api/connectors.ts (connectors.m365MailPreview et connectors.m365MailSend : paramètre facultatif minutes { version, format } ; résultat de connectors.m365MailPreview : M365MailPreview ; types M365MailPreview, M365MailAttachment ; M365SendTrace : attachment ; constantes M365_MINUTES_FORMATS, M365_ATTACHMENT_MAX_BYTES) (chantier CONN-M365-2 ; UC-32, UC-39 ; D-255, D-256) | **Compte rendu publié joint au courriel Microsoft 365.** Avec meetingId, minutes joint une version publiée du compte rendu (fichier de meetings.exportMinutes, Word ou page web) ; l'aperçu nomme la pièce (nom, format, version, dernière version publiée, taille, empreinte) ; l'empreinte de l'accord couvre le message entier et la dernière version publiée ; pièce de plus de 2 Mo refusée (M365_ATTACHMENT_MAX_BYTES, abaissée de 3 à 2 Mo à la relance 1 du 2026-11-19) ; la trace garde nom, taille et empreinte de la pièce, jamais son contenu. connectors.m365Accounts ne rend plus à un compte que les comptes Microsoft 365 qu'il a reliés (tous à qui administre les connecteurs sur tout l'espace) ; connectors.m365Disconnect et connectors.m365Archive refusent (FORBIDDEN) le compte d'un autre hors cette administration. | Additif pour les types et le paramètre (mailSendInput, MailSendPreview et MailSendTrace inchangés) ; **changement de comportement** de m365Accounts, m365Disconnect et m365Archive en espace d'équipe |`

### M365-2-D4 — décision technique à valider : ce qui vaut « administre les connecteurs »

- Les douze capacités `connectors.m365*` sont maintenant des lectures ou des modifications : il ne reste aucune capacité
  d'administration propre à Microsoft 365 pour distinguer l'Administrateur. Le service demande donc : « le compte de
  l'appel a-t-il, **sur tout l'espace**, la capacité `connectors.clearSecret` (“Effacer le secret d'une connexion”,
  administration) ? » (`microsoft/handlers.ts`, `M365_ADMIN_CAPABILITY`, lue par `access.myPermissions`, qui n'écrit
  aucune trace de refus). Déconnecter ou retirer le compte d'un autre, c'est effacer ses jetons du coffre : le sens est
  voisin, et aucune méthode ni capacité nouvelle n'est créée (aucun inventaire à étendre).
- **Autre voie possible**, non prise : une méthode d'administration distincte (par exemple `connectors.m365Revoke`), visible
  comme telle dans l'écran des rôles. Plus lisible pour qui règle les droits, mais une méthode de plus au contrat et
  aux inventaires. À trancher par l'orchestrateur ; le changement tiendrait dans `handlers.ts` et le bloc du catalogue.

### M365-2-D5 — passages et suites à valider (annonce, procédure P-6)

- `tests/unit/migrations-frozen.test.ts` : empreinte de `connectors.0009_m365_piece_jointe` ajoutée
  (`4125f0bb1d15f4762aeb3382f5cc93db239c9fcd2b400b315c4b184d6efb28eb`), comme la fiche le prévoit.
- Écran du relevé d'agenda (`MicrosoftPanel.tsx`, attribué) : défaut trouvé par l'e2e et corrigé — la case « Retenir » ne
  changeait qu'après le retour de l'analyse ; elle suit maintenant le geste, et le choix précédent est rétabli si
  l'analyse échoue.
- Captures du guide : l'e2e produit `conn-m365-01-compte-connecte`, `conn-m365-02-compte-rendu-joint` et
  `conn-m365-03-comptes-vus-par-l-administrateur` dans `test-results/screens/` ; aucune n'est insérée dans le guide (les
  images du guide ne sont pas attribuées).

### M365-2-D6 — essai de parité des libellés du Journal : motif qui ignore les genres à chiffre (zone COORD)

- `tests/integration/w4-1-journal-genres-ecran.test.ts:11` lit la table de l'écran avec le motif `([a-z_]+)` : les clés
  `m365_account` et `m365_send` (un chiffre) ne sont pas lues côté écran, alors qu'elles sont bien dans les deux tables,
  au même texte. L'essai échoue (1 essai, suite complète). Les genres existent déjà dans les espaces : ils ne sont pas
  renommés.
- **Demandé** : `([a-z0-9_]+)` dans ce motif. Rien d'autre.
- **Relance 1** : appliquée par l'orchestrateur (hors de cette branche) ; ce chantier n'y touche pas.

## Questions au propriétaire

Aucune question ouverte. Les deux questions de la tranche sont **closes** par les réponses du propriétaire du 2026-11-18
(D-256), recopiées mot pour mot :

1. **Format du compte rendu joint** (Word seulement, ou choix entre Word et page web ?) — réponse : « Word ou page
   web ». **Décision confirmée.** La livraison y est conforme : le choix est proposé, Word d'abord, page web ensuite ;
   il n'y a pas de PDF.
2. **Liste des comptes Microsoft 365 pour un chef de projet** (les comptes des autres, ou seulement le sien ?) —
   réponse : « Seulement le sien ». **Décision confirmée.** La livraison y est conforme : la liste ne rend à un compte
   que les comptes Microsoft 365 qu'il a reliés ; seul qui administre les connecteurs sur tout l'espace les voit tous.
   Relance 1 : le Journal ne porte plus que le libellé du compte (voir « Relance 1 »).

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
- 2026-11-18 (session CONN-M365-2) — tranche construite et poussée sur `claude/conn-m365-2` (partie de
  `claude/scr-integration`, `558fa07`). Contrôle des chevauchements (`node scripts/controle/check-overlaps.mjs --statique
  --chantier CONN-M365-2`) avant le premier changement et à la fin : « aucun chevauchement trouvé », 0 bloquant, deux
  informations (le contrat `connectors.ts` cité par COORD et CONN-S2c).

### Restitution de la tranche

**UC couverts (sur serveur simulé seulement, aucun compte Microsoft réel)** : UC-39 (compte relié, relevé d'agenda, écrans),
UC-29 (invitation Outlook depuis l'écran d'une réunion), UC-32 (courriel, compte rendu publié joint). Aucun n'est clos :
l'intégration et la vérification sur le produit assemblé reviennent à l'orchestrateur.

**Ce qui est fait, point par point de la mission** [Résultat vérifié par les essais cités]
1. *Écrans visibles* : le panneau « Outlook et Microsoft 365 » est dans la page « Connecteurs », le panneau « Outlook »
   dans l'écran d'une réunion. Parcours joué sur l'application construite (`tests/e2e/conn-m365-ecrans.spec.ts`, deux
   parcours) : création du compte (adresses du faux serveur saisies dans le formulaire), connexion (adresse lue à l'écran,
   ouverte par l'essai), test, relevé d'agenda (un événement privé écarté, choix ligne à ligne, réunion créée), invitation,
   courriel, courriel avec le compte rendu joint, réunion sans compte rendu publié, déconnexion, retrait.
2. *Catalogue* : `microsoft-graph` à « testé sur serveur simulé », preuve `tests/integration/conn-m365-outlook.test.ts` ;
   jamais « vérifié », aucun attribut `verification`. **Effet à l'écran du catalogue : aucun** — l'entrée n'a pas de
   descripteur et n'est pas un genre de source distante (`SOURCE_REMOTE_KINDS`) : « Nouvelle connexion » ne propose rien de
   plus, et l'interface n'affiche pas le libellé d'état des entrées du catalogue. `connectors.catalog` rend
   `activatable: true` pour elle (non consommé pour Microsoft 365).
3. *Responsables de projet* : voir « Décisions techniques ». Un essai par refus (`tests/integration/conn-m365-droits.test.ts`).
4. *Compte rendu joint* : `tests/integration/conn-m365-piece.test.ts`, `tests/unit/conn-m365-mime.test.ts`, e2e.
5. *Journal et export anonymisé* : `tests/integration/conn-m365-anonymise.test.ts` ; limite en M365-2-D2.

**Décisions techniques prises ici (réversibles)** [Proposition tant que non intégrée]
- **Droits** : dans le bloc du catalogue des droits, les dix méthodes de compte, d'agenda et d'envoi passent de
  l'administration à la modification (`w`) ; les cinq de portée « espace » (créer, connecter, tester, déconnecter,
  retirer) et la liste reçoivent `anyScope` (un Responsable attribué sur un seul projet les obtient) ; agenda, invitation,
  courriel et traces gardent la portée du projet. Libellés à la première personne (« Créer son compte… »), sans les mots
  « écriture » ni « administration ».
- **Propriété tenue par le service** (et non par une capacité distincte) : `assertMine` (inchangé) pour se servir du
  compte ; `assertMineOrAdmin` pour déconnecter et retirer, contrôlé **avant** tout effet (aucun jeton effacé, aucune
  connexion en attente fermée) ; `list` filtrée par propriétaire. « Administre les connecteurs » : voir M365-2-D4
  (`connectors.clearSecret` accordée sur tout l'espace, lue par `access.myPermissions`). En espace individuel (pas de
  compte d'équipe), aucune distinction.
- **Liste des comptes** : un compte ne voit que les siens ; qui administre les connecteurs les voit tous (question 2,
  choix prudent tenu).
- **Pièce jointe** : fichier obtenu par `ctx.app.call('meetings.exportMinutes', …)` vers un dossier de travail privé
  (`mkdtemp` sous le dossier temporaire du poste, `pos-m365-cr-…`, effacé dans tous les cas) — **`targetPath` y est
  accepté**, aucune demande nécessaire ; `meetings.get` (appel imbriqué aussi) donne les versions publiées. Message
  `multipart/mixed` par `buildMessageWithAttachment` (ajout à `mail-wire.ts`). L'empreinte de l'accord couvre le message
  entier (pièce encodée comprise) **et le numéro de la dernière version publiée** : une version publiée est figée, donc
  republier ne change pas le fichier de la version déjà choisie ; c'est ce numéro qui fait refuser l'envoi après une
  republication, et l'aperçu signale alors qu'une version plus récente existe.
- **Format** (question 1, sans réponse) : le choix est proposé, Word d'abord, page web ensuite.
- **Taille** : 3 Mo pour le fichier joint (`M365_ATTACHMENT_MAX_BYTES`), contrôlée sur le fichier avant de le charger.
  Source et réserve écrites au guide : la documentation de Microsoft Graph donne 3 Mo pour l'ajout direct d'une pièce et
  ne donne **pas** de limite propre à l'envoi MIME ; borne prudente, à confirmer sur un compte réel. Constat : un compte
  rendu réel n'atteint pas cette taille (l'impression HTML refuse une cellule de plus de 32 767 caractères) ; l'essai
  grossit le fichier exporté dans le dossier de travail.
- **Trace** : migration ajoutée `connectors.0009_m365_piece_jointe` (trois colonnes : nom, taille, empreinte) ; le
  résumé partagé de l'envoi nomme la pièce, sa version et son format.
- **Écran** : le message exact rendu par l'API contient la pièce encodée ; l'écran en montre une vue où le contenu
  encodé est remplacé par une ligne qui le dit (`src/core/connectors/microsoft/mime.ts`), la pièce étant décrite à part
  (nom, format, version, taille, empreinte). L'empreinte et l'envoi portent sur le message entier.

**Repris de l'existant (CH-12)** : `meetings.exportMinutes` et `meetings.get` (aucune seconde fabrication du Word ni du
HTML, `minutes-export.ts` non importé) ; `access.myPermissions` (même usage que `baselines.compare`) ; `encodeHeader` et
les règles de `buildMessage` ; `checksumOf`, `sha256` ; l'aide de l'export anonymisé telle quelle ; classes de style
existantes (`connectors-fieldset`, `connectors-actions`, `connectors-check`, `connectors-mail-preview`), aucune feuille
de style ni couleur nouvelle.

**Fichiers attribués créés ou modifiés**
- `src/core/connectors/catalog/microsoft-graph.ts` ; `src/core/connectors/microsoft/mime.ts` (nouveau)
- `src/backend/modules/connectors/microsoft/service.ts`, `handlers.ts`
- `src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx`, `MicrosoftPanel.tsx`
- `src/core/contracts/api/connectors.ts` (seulement `m365MailInput`, le résultat de `m365MailPreview`, les types `M365*`
  et deux constantes `M365_*` ; `mailSendInput`, `MailSendPreview`, `MailSendTrace`, `WEBDAV_AUTHS` et
  `connectors.setSecret` non touchés)
- `tests/unit/conn-m365-core.test.ts` (attendu du catalogue), `tests/unit/conn-m365-mime.test.ts` (nouveau)
- `tests/integration/conn-m365-droits.test.ts`, `conn-m365-piece.test.ts`, `conn-m365-anonymise.test.ts` (nouveaux)
- `tests/e2e/conn-m365-ecrans.spec.ts` (nouveau)
- `docs/chantiers/CONN-M365-2-ECRANS.md`

**Fichiers partagés (annoncés)**
- `src/core/access/catalog.ts` : le bloc « CONN-M365 » repris (commentaire au nom de CONN-M365-2, nature, portée et
  libellés des douze entrées) ; rien hors du bloc, aucun groupe nouveau.
- `docs/guide/12-connecteurs-assistants.md` : section « Outlook et Microsoft 365 » seulement (état, « Qui peut relier un
  compte et envoyer », bloc des adresses, pièce jointe, taille et sa source, journal et export anonymisé) ; tableau
  d'état du haut non touché.
- `src/backend/modules/sync/recovery-fields.ts` : **non touché** (aucune méthode nouvelle).

**Passages bornés (chacun : la seule modification prévue)**
- `src/renderer/features/connectors/index.tsx` : l'import et `meetingPanels: microsoftMeetingPanels,`.
- `src/renderer/features/connectors/ConnectorsPage.tsx` : l'import et `<MicrosoftPanel />` après `<MailPanel />`.
- `src/renderer/features/history/JournalPage.tsx` et `src/backend/modules/backup/audit.ts` : les deux lignes de libellé
  après `mail_account`, même texte.
- `src/backend/modules/backup/anonymize.ts` : deux entrées après `connector_mail_accounts`, dans un commentaire au nom du
  chantier (`connector_m365_accounts` : `username`, `display_name`, `label` ; `connector_m365_sends` : `recipients`).
- `src/backend/modules/connectors/mail-wire.ts` : `OutgoingAttachment` et `buildMessageWithAttachment` ajoutés avant
  `OUTCOME_UNKNOWN` ; `buildMessage`, `smtpSend`, `OutgoingMail` inchangés.
- `src/backend/modules/connectors/migrations.ts` : `connectors.0009_m365_piece_jointe` ajoutée ; `0007`, `0008` intactes.
  `tests/unit/migrations-frozen.test.ts` : son empreinte.
- `src/backend/modules/connectors/index.ts` : **non touché**. `minutes-export.ts` : **non touché**.

**Essais rouges d'abord** (sorties gardées pendant la session, hors dépôt)
- `conn-m365-droits`, avant tout code : « Tests 12 failed (12) » (« n'a pas la permission “Créer un compte Microsoft
  365” »). Puis, **après le seul changement du catalogue des droits et avant le contrôle au service** : « 7 failed | 5
  passed (12) » — le piège annoncé est vu rouge : la déconnexion et le retrait du compte d'un autre par un Responsable
  **aboutissaient** (« promise resolved instead of rejecting »), et la liste rendait le compte de l'Administrateur.
- `conn-m365-piece`, avant le code : « Tests 9 failed (9) » (« Paramètres invalides »).
- `conn-m365-anonymise`, avant les passages : « 4 failed | 1 passed | 1 expected fail (6) » (clé brute `m365_account` ;
  adresse en clair dans les deux tables et dans le résumé).
- **Écart dit** : `tests/unit/conn-m365-mime.test.ts` a été écrit après `buildMessageWithAttachment` et `mimeForDisplay`
  (une assertion fausse de l'essai corrigée : un en-tête `Content-Type` dépasse 78 caractères, borne conseillée et non
  obligatoire) ; l'essai « administration d'un seul projet » a été ajouté après coup, pour tuer une mutation qui survivait.

**Mutations : 15 tuées sur 15** (chacune rétablie après son essai). M1 déconnexion sans
contrôle du propriétaire ; M2 retrait sans contrôle ; M3 liste non filtrée ; M4 tout compte tenu pour administrateur ;
M5 administration d'un seul projet tenue pour celle de l'espace (**survivait** d'abord : essai ajouté, puis tuée) ; M6
envoi sans portée de projet ; M7 empreinte sans la dernière version publiée ; M8 aucune borne de taille ; M9 réunion d'un
autre projet acceptée ; M10 dossier de travail non effacé ; M11 pièce absente de la trace ; M12 pièce non jointe ; M13
compte rendu non publié accepté par le service ; M14 contenu de la pièce non masqué à l'écran ; M15 export anonymisé
sans les colonnes du compte.

**Commandes exécutées et résultats** [Résultat vérifié, 2026-11-18, Linux, conteneur de la session ; décomptes recopiés des sorties]
- `npm ci` : code 0 (l'arbre n'avait pas de `node_modules`).
- `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- `node scripts/controle/check-overlaps.mjs --statique --chantier CONN-M365-2` (avant, et à la fin) : 0 bloquant nouveau,
  0 bloquant connu, 0 point à examiner ; « aucun chevauchement trouvé ».
- Essais du chantier, état final —
  `npx vitest run tests/unit/conn-m365-core.test.ts tests/unit/conn-m365-oauth.test.ts tests/unit/conn-m365-mime.test.ts tests/integration/conn-m365-outlook.test.ts tests/integration/conn-m365-station.test.ts tests/integration/conn-m365-droits.test.ts tests/integration/conn-m365-piece.test.ts tests/integration/conn-m365-anonymise.test.ts` :
  « Test Files 8 passed (8) ; Tests 85 passed | 1 expected fail (86) » — 0 échoué, 0 ignoré ; l'« échec attendu » est la
  limite de M365-2-D2.
- Suite complète `npx vitest run` (1 650 s ; lancée **avant** le dernier durcissement du service — une ligne, contrôle du
  chemin du fichier de travail — et avant les textes de la fiche) : « Test Files 8 failed | 1594 passed | 5 skipped
  (1607) ; Tests 21 failed | 17843 passed | 3 expected fail | 202 skipped (18069) ». Les 8 fichiers en échec :
  - **2 dus à ce chantier, dans des essais d'autres zones (demandes)** : `tests/unit/connectors-verification.test.ts`
    (1 essai : libellé « conçu » figé, M365-2-D1) et `tests/integration/w4-1-journal-genres-ecran.test.ts` (1 essai,
    M365-2-D6) ;
  - **6 sans rapport, déjà en échec dans les suites de CONN-M365** : `documents-one`, `formats-pieces` (unitaire et
    intégration), `formats-matrix`, `one-wasm-component`, `one-wasm-parity` (« Le lecteur OneNote facultatif est
    absent » : composant non préparé dans ce conteneur). 19 essais.
  **La suite complète n'a pas été rejouée après le durcissement** : seuls les 8 fichiers du chantier, le contrôle de
  types et les e2e l'ont été.
- Essais d'inventaire et de portée, relancés à part pendant la session (`migrations-frozen`, `connectors-policy`,
  `connectors-contract`, `connectors-portees`, `recovery-fields-inventory`, `f3b-garde-inventaire`, essais `access*`) :
  réussis ; ils sont aussi dans la suite complète.
- `node scripts/build.mjs` : code 0 (rejoué après le durcissement).
- e2e sur l'application construite —
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/conn-m365-ecrans.spec.ts tests/e2e/team-setup.spec.ts tests/e2e/meetings.spec.ts tests/e2e/conn-jt-jira.spec.ts tests/e2e/connectors.spec.ts --trace off` :
  « 10 passed (59.7s) », 0 échoué, 0 ignoré — les 2 parcours du chantier, l'écran des rôles (aucun libellé avec
  « écriture »), les 3 parcours de réunion (le panneau « Outlook » ne s'y montre pas sans compte connecté), Jira et les
  3 parcours de connecteurs par fichier. Deux passages rouges avant le vert, dits : bloc « Adresses » replié (essai
  corrigé) ; case « Retenir » en retard sur le geste (écran corrigé).
- Mutations : script rejoué sur l'état d'avant le durcissement, 15 tuées sur 15.
- `node docs/guide/verifier-guide.mjs` : code 1 pour des causes étrangères à la section (images d'autres chapitres
  absentes de `test-results/screens`, « référence a7e7ec32 : commit inconnu de git ») ; la section n'ajoute aucune image.
- Non exécutés : `npm run verify` ; les autres e2e du dépôt ; aucune exécution GitHub Actions ; `.github/` non touché.

**Limites** [dit, non couvert]
- **Aucun compte Microsoft réel** : ni la connexion, ni l'acceptation par Microsoft d'un message `multipart/mixed` en
  MIME, ni la limite de taille réelle ne sont observées. Le faux serveur accepte tout message en `text/plain` base64.
- **Navigateur non ouvert par le produit** (M365-D1) : l'e2e lit l'adresse à l'écran et l'ouvre lui-même.
- **Export anonymisé** : adresses des destinataires en clair dans le résumé partagé d'un envoi (M365-2-D2) ; objet,
  annuaire et identifiant d'application non traités.
- **Fichier de travail** : le compte rendu exporté passe quelques instants, en clair, dans un dossier privé du dossier
  temporaire du poste ; il est effacé dans tous les cas prévus, pas après un arrêt brutal du processus à cet instant.
- **Pièce** : une seule, le compte rendu publié de la réunion ; pas de PDF (le produit n'en fait pas) ; texte du message
  en texte brut. La liste des versions de l'écran se relit à l'ouverture du panneau et par « Relire les versions
  publiées » ; une publication faite pendant que le panneau est ouvert n'y apparaît qu'après, mais l'envoi est de
  toute façon refusé si une version plus récente a été publiée depuis l'aperçu.
- **Droits** : le Responsable d'un projet voit le menu « Connecteurs » avec le modèle de menu « Complet » (essayé en
  e2e) ; le modèle « Essentiel » ne montre pas cette rubrique, pour personne (`src/core/ui/templates.ts`, non attribué).
  Un rôle sur mesure qui aurait la modification des connecteurs sans la lecture des réunions ne peut pas joindre le
  compte rendu (refus de l'appel imbriqué : voulu).
- **Écrans** : pas d'essai d'interface isolé (`tests/unit-web/`) ; les écrans sont prouvés par l'e2e et le contrôle de
  types. Le panneau « Connecteurs » n'a pas été relu dans le thème sombre.
- Les trois limites de CONN-M365 sur l'agenda et les jetons restent vraies (voir sa fiche).

**Décisions encore ouvertes** (mis à jour à la relance 1) : aucune question au propriétaire (1 et 2 closes, D-256) ; demandes
M365-D1, M365-D3, M365-2-D2, M365-2-D3 (texte du journal des contrats), M365-2-D4 et M365-2-D5 ; M365-2-D1 et M365-2-D6 sont
appliquées par l'orchestrateur. Voir aussi les points ouverts de la « Relance 1 ».

### Relance 1 (2026-11-19)

**À savoir d'abord — deux sessions ont traité cette relance en même temps.** Le commit `33ac81e` (autre session) était
déjà sur `claude/conn-m365-2` quand cette session a voulu pousser son propre commit, fait séparément sur les mêmes
points : le push a été refusé. Rien n'a été écrasé ni forcé : cette session a mis son commit de côté (jamais poussé), est
repartie de `33ac81e`, l'a **relu et vérifié** (commandes ci-dessous), puis n'y a ajouté que ce qui manquait (deux
essais et cette section). Les deux versions corrigeaient les mêmes points de la même façon ; les numéros de ligne
ci-dessous sont ceux de la branche poussée. [Résultat vérifié pour ce qui est marqué « rejoué ici »]

**Réponses du propriétaire (2026-11-18, D-256)** : questions 1 (« Word ou page web ») et 2 (« Seulement le sien ») closes
dans « État », « Questions au propriétaire » et « Décisions encore ouvertes » ; M365-2-D5 rangée avant M365-2-D6.
M365-2-D1 et M365-2-D6 : non touchées (appliquées par l'orchestrateur, hors de cette branche).

**Point par point**

1. **Journal et « Seulement le sien »** — fait. Les résumés de la vie d'un compte ne portent plus que son libellé : ni
   adresse, ni application, ni annuaire (`src/backend/modules/connectors/microsoft/service.ts:361` création, `:510`
   connexion ; commentaire de `record`, `:306-312`). L'adresse reste dans la table. Les résumés d'**envoi** gardent les
   adresses complètes (D-255), inchangés. Essais : `tests/integration/conn-m365-droits.test.ts:206-249`.
   **Constat à connaître** [Résultat vérifié, rejoué ici] : le contournement **ne se reproduit pas tel que décrit**. Un
   Responsable attribué sur tout l'espace ne reçoit **aucun** événement sans projet par `backup.auditQuery`
   (`src/backend/modules/backup/audit.ts`, lecture d'un compte qui n'est pas administrateur : « aucun événement sans
   projet », SEC-5) ; seul un compte à qui **toutes** les capacités d'administration sont accordées sur l'espace les lit,
   et ce compte voit déjà tous les comptes Microsoft 365 dans la liste. L'essai demandé (Responsable de l'espace) était
   donc vert avant la correction ; l'essai **rouge** est celui qui lit le Journal en Administrateur (sortie gardée :
   « expected … not to contain 'camille.essai@exemple.test' », 1 échoué | 14 réussis). La correction reste utile (moins
   de données personnelles au Journal et dans son export CSV) ; elle ne ferme pas une fuite observée.
   `tests/integration/conn-m365-station.test.ts:83-90` (essai de CONN-M365) attendait l'application, l'annuaire et
   l'adresse dans ces événements : aligné (libellé présent, les trois absents).
2. **Refus de Contributeur, Valideur, Observateur par le contrôle d'accès** — fait
   (`tests/integration/conn-m365-droits.test.ts:301-359`). Chaque compte relie d'abord **son propre** compte Microsoft 365
   sous une attribution de Responsable, retirée ensuite : la règle de propriété du service ne peut plus refuser à sa
   place ; le message `/n’a pas la permission/` est exigé pour `m365Create`, `m365Connect`, `m365Test`,
   `m365Disconnect`, `m365Archive`, `m365Agenda`, `m365MailPreview`, `m365MailSend`, `m365InvitePreview`, `m365InviteSend`.
   **Non fait, et pourquoi** : `m365Accounts` ne peut pas être refusée par le contrôle d'accès à ces trois rôles — c'est
   une **lecture**, et ces trois préréglages ont la lecture des connecteurs ; la liste leur rend seulement le compte
   qu'ils ont eux-mêmes relié (essayé dans le même bloc), et un rôle sans cette lecture est refusé par le contrôle
   d'accès (essai dédié, `:348-358`). Passer la liste en « modification » pour obtenir le refus changerait l'écran des rôles : non fait,
   à trancher par l'orchestrateur s'il le veut.
   Preuve que l'ancien essai était faible [rejoué par cette session sur sa version mise de côté, essai équivalent] :
   chaque méthode passée une à une en lecture dans le catalogue des droits — ancien essai « 3 passed » pour
   `m365MailSend`, `m365InviteSend`, `m365Agenda`, `m365Connect`, `m365Disconnect`, `m365Archive`, `m365MailPreview`,
   `m365InvitePreview` (il ne voyait rien) ; nouvel essai « 3 failed » pour les dix méthodes.
3. **Mineurs**
   - `administers()` — fait : `m365Administers` (`src/backend/modules/connectors/microsoft/handlers.ts:45-57`), repli
     fermé (équipe sans compte choisi : non, `:49` ; lecture en échec : non, `:54`) ; essai `tests/unit/conn-m365-admin.test.ts`.
     La liste ne relit les droits que s'il existe un compte relié par un autre (`service.ts:328`) ; essai ajouté par cette
     session, `tests/integration/conn-m365-droits.test.ts:251-268`, prouvé rouge en retirant la condition
     (« expected [ 'access.status', …(1) ] to deeply equal [] »), puis vert.
   - `M365_ATTACHMENT_MAX_BYTES` — fait : 2 Mo (`src/core/contracts/api/connectors.ts:231-236`), message du refus
     (`service.ts:884`), guide (`docs/guide/12-connecteurs-assistants.md:360-364` : « reste à confirmer sur un compte
     réel »). Texte de M365-2-D3 mis à jour.
   - `MicrosoftMeetingPanel.tsx` — fait : état « lecture en cours » et aperçu désactivé pendant `meetings.get`
     (`MicrosoftMeetingPanel.tsx:132`, `:199-211` ; règle pure `src/core/connectors/microsoft/minutes-read.ts`, essai
     `tests/unit/conn-m365-ecran.test.ts`). Pas d'essai d'écran isolé : la configuration des essais n'a pas de DOM.
   - `mimeText` — retirée (`src/core/connectors/microsoft/mime.ts`, 27 lignes ; aucun appelant).
   - `connectors.ts` — commentaire d'origine remis juste au-dessus de `m365MailInput` (`:237-238`).
   - `conn-m365-piece.test.ts:119-125` — fait : 76 caractères vérifiés pour le contenu encodé (les lignes pleines en font
     76), 998 pour toute ligne, et le commentaire le dit.
   - `conn-m365-anonymise.test.ts:133-150` — fait : le corps de l'`it.fails` sort sans erreur si l'export ne se lit pas ou
     ne porte pas les deux résumés ; seul le motif attendu peut le faire échouer. Vu par cette session sur sa version
     mise de côté : export rendu illisible — ancien essai « 1 expected fail » (il ne voyait rien), nouvel essai « 1 failed ».
   - `label` dans `backup/anonymize.ts` — constat ajouté à M365-2-D2, **non corrigé** (zone SAV), non rejoué.

**Ajouts de cette session par-dessus `33ac81e`**
- `tests/integration/conn-m365-droits.test.ts:251-268` : l'essai de la relecture des droits (ci-dessus).
- `tests/e2e/conn-m365-ecrans.spec.ts:88-96` et trois appels : `awayFromMinuteEnd`. Un accord ne vaut que dans la minute
  de son aperçu (règle du produit, inchangée) ; l'e2e a échoué une fois ici pour cette seule raison (aperçu à 00:55,
  envoi à 00:56 : « revoyez l’aperçu. Rien n’a été envoyé », 1 failed | 5 passed). L'essai n'ouvre plus d'aperçu dans les
  quinze dernières secondes d'une minute. Le produit n'est pas changé.

**Fichiers touchés par la relance** (tous attribués, ou partagé annoncé) : `microsoft/service.ts`, `microsoft/handlers.ts`,
`src/core/connectors/microsoft/mime.ts`, `minutes-read.ts` (nouveau), `src/core/contracts/api/connectors.ts` (borne et
commentaire, entrées `m365*` seulement), `MicrosoftMeetingPanel.tsx`, les essais `conn-m365-*` (dont `conn-m365-admin` et
`conn-m365-ecran`, nouveaux), l'e2e, `docs/guide/12-connecteurs-assistants.md` (section Outlook seulement), cette fiche.
Non touchés : `docs/CONTRACTS.md`, le registre, `docs/STATUS.md`, `.github/`, `src/core/access/catalog.ts`,
`backup/anonymize.ts`, `backup/audit.ts`.

**Commandes exécutées par cette session sur l'état poussé** (2026-11-19, Linux, conteneur de la session ; décomptes recopiés)
- `node scripts/controle/check-overlaps.mjs --statique --chantier CONN-M365-2`, au début et à la fin : 0 bloquant
  nouveau, 0 bloquant connu, 0 point à examiner, 2 informations (`connectors.ts` cité par COORD et CONN-S2c) ;
  « Verdict : aucun chevauchement trouvé ».
- `npm ci` : code 0. `npm run typecheck` : code 0. `npm run lint:boundaries` : « Frontières d’architecture : conformes. »
- `npx vitest run` sur les dix fichiers `tests/unit/conn-m365-*.test.ts` et `tests/integration/conn-m365-*.test.ts` :
  « Test Files 10 passed (10) ; Tests 103 passed | 1 expected fail (104) » — 0 échoué, 0 ignoré ; l'échec attendu est
  la limite de M365-2-D2.
- `node scripts/build.mjs` : code 0.
- `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/conn-m365-ecrans.spec.ts tests/e2e/meetings.spec.ts tests/e2e/team-setup.spec.ts tests/e2e/connectors.spec.ts --trace off` :
  « 9 passed (58.5s) », 0 échoué, 0 ignoré.
- Inventaires, lancés sur la version mise de côté de cette session (mêmes changements de comportement), **non rejoués sur
  l'état poussé** : `connectors-policy`, `connectors-verification`, `connectors-portees`, `recovery-fields-inventory`,
  `f3b-garde-inventaire`, `migrations-frozen`, `w4-1-journal-genres-ecran`, essais `access*` et `connectors-contract*` :
  « Tests 2 failed | 316 passed | 1 skipped (319) » — les 2 échecs sont ceux de M365-2-D1
  (`connectors-verification`) et de M365-2-D6 (`w4-1-journal-genres-ecran`), corrigés par l'orchestrateur hors de
  cette branche.
- **Non exécutés** : la suite complète `npx vitest run` (lancée, puis arrêtée quand le push a été refusé : aucun décompte) ;
  `npm run verify` ; les autres e2e ; aucune exécution GitHub Actions.

**Limites et points ouverts**
- Aucun compte Microsoft réel : la borne de 2 Mo et l'acceptation du message par Microsoft restent à confirmer.
- L'état « lecture en cours » de l'écran est prouvé par sa règle pure, pas par un essai d'écran ni par l'e2e (état trop bref).
- Deux sessions sur la même relance : si l'autre session pousse encore, sa fiche et celle-ci seront à rapprocher par
  l'orchestrateur.
- Ligne 6 de cette fiche (« Niveau du modèle »), écrite au moment A, nomme un modèle : non touchée ici, à l'orchestrateur
  de voir si elle contredit la règle « aucun identifiant de modèle dans le dépôt ».
- L'intégration et la vérification sur le produit assemblé reviennent à l'orchestrateur.

**Complément de la session qui a poussé `33ac81e`** (2026-11-19 ; section ci-dessus relue et gardée telle quelle, rien n'y est réécrit)
- Rapprochement fait : le second journal de cette session, rédigé séparément, **n'a pas été poussé** (il doublait la
  section ci-dessus). Push refusé une fois (la branche avait reçu `f242113`) : reprise par avance rapide, sans forcer.
- **Suite complète `npx vitest run`, jouée sur `33ac81e`** (donc avant les deux ajouts d'essais de `f242113`, qui ne
  changent aucun fichier de `src/`) : « Test Files 8 failed | 1596 passed | 5 skipped (1609) ; Tests 21 failed | 17860
  passed | 3 expected fail | 202 skipped (18086) ; Duration 1751.86s », code 1. Les 8 fichiers en échec sont les mêmes
  qu'à la tranche : `tests/unit/connectors-verification.test.ts` (1 essai, M365-2-D1) et
  `tests/integration/w4-1-journal-genres-ecran.test.ts` (1 essai, M365-2-D6), corrigés par l'orchestrateur hors de
  cette branche ; et 6 sans rapport, lecteur OneNote facultatif absent du conteneur : `documents-one` (4 essais),
  `formats-pieces` unitaire et intégration (1 et 1), `formats-matrix` (1), `one-wasm-component` (10),
  `one-wasm-parity` (2) — 19 essais.
- e2e joués sur `33ac81e` :
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/conn-m365-ecrans.spec.ts tests/e2e/team-setup.spec.ts tests/e2e/meetings.spec.ts tests/e2e/conn-jt-jira.spec.ts tests/e2e/connectors.spec.ts --trace off` :
  « 10 passed (1.1m) », 0 échoué, 0 ignoré. Non rejoués sur `f242113` par cette session.
- Rejoué sur `f242113` par cette session : les dix fichiers d'essais du chantier, « Test Files 10 passed (10) ; Tests 103
  passed | 1 expected fail (104) » ; contrôle des chevauchements, « Verdict : aucun chevauchement trouvé ».
- Preuves rouges vues par cette session avant ses correctifs : Journal lu par l'Administrateur « 1 failed | 1 passed | 13
  skipped (15) » ; catalogue des droits faussé (huit méthodes en lecture, puis rétabli à l'identique) : ancien fichier
  réussi, nouveau « 3 failed » ; repli fermé « 4 failed | 1 passed (5) » ; borne de la pièce « 2 failed | 8 skipped (10) » ;
  état de l'écran « 4 failed | 1 passed (5) » ; `it.fails` avec préparation cassée, avant « 1 expected fail », après « 1 failed ».
- Point ouvert ajouté [Proposition] : l'application et l'annuaire ont été retirés du Journal avec l'adresse (choix le
  plus strict) alors qu'ils désignent l'organisation, pas la personne ; à rétablir d'une ligne si l'orchestrateur les
  veut. Les événements `m365_account` écrits avant la relance gardent leur ancien texte.
- Constat : la fiche attribue `tests/unit-web/conn-m365-*.test.tsx`, mais la configuration ne collecte que
  `tests/unit-web/**/*.test.ts` (`tests/helpers/config-essais.mts` l. 10) : un essai `.tsx` n'y serait jamais joué.
