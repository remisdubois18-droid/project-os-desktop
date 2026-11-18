# CONN-M365-2 — Microsoft 365 : écrans visibles, chefs de projet, compte rendu joint

- **Branche** : `claude/conn-m365-2`
- **UC** : UC-39, UC-29, UC-32
- **État** : prévu — moment A du 2026-11-18 (D-256) ; passe à « actif » au lancement de la session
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

(aucune pour l'instant)

## Questions au propriétaire

1. **Format du compte rendu joint** : aujourd'hui le produit sait faire un **document Word** ou une **page web (HTML)** ;
   il ne fait pas de PDF. Faut-il joindre le Word seulement, ou laisser choisir Word ou page web (Word proposé d'abord) ?
   Sans réponse, la session propose le choix, Word d'abord, et le dit au journal.
2. **Liste des comptes Microsoft 365** : un Responsable de projet voit-il les comptes des autres personnes du poste
   (adresses comprises), ou seulement le sien ? Sans réponse : seulement le sien (l'Administrateur voit tout).

## Journal

- 2026-11-18 — fiche écrite au moment A (D-256).
