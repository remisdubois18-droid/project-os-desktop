# SAV-ANON-COURRIELS — Export anonymisé — destinataires des courriels envoyés et libellés

- **Branche** : `claude/sav-anon-courriels`
- **UC** : UC-03 (export anonymisé de l'espace, EC-61 bis), UC-39 (connecteurs Microsoft 365, messagerie, Jira et Trello :
  comptes, connexions et traces d'envoi)
- **État** : actif — session lancée le 2026-11-19 (D-258) ; tranche et relance 1 intégrées par l'orchestrateur dans l'assemblage D-260 (2026-11-20), suivies de six passages de l'export anonymisé par l'orchestrateur, le dernier relu « conforme » ; points ouverts au propriétaire (voir le journal)
- **Niveau du modèle** : niveau 3, Fable 5.2 (données personnelles, cas d), signalé au propriétaire
- **Mission** : Réponse du propriétaire (2026-11-19, D-257, mot pour mot) : « Oui, corriger ».

  Constat d'origine (demande M365-2-D2 de `docs/chantiers/CONN-M365-2-ECRANS.md`, résultat vérifié par
  `tests/integration/conn-m365-anonymise.test.ts`) : dans l'export anonymisé, les adresses des destinataires des courriels
  envoyés restent en clair. La colonne des destinataires est rangée en JSON (une liste d'adresses). L'aide de l'export relève
  la **valeur entière** d'une colonne déclarée : la liste entière reçoit un pseudonyme dans la table, mais chaque adresse,
  prise seule, reste en clair dans le résumé partagé de l'envoi (historique). Le libellé (`label`) d'un compte peut porter
  un nom ou une adresse. Même constat pour la messagerie des communications (connecteur IMAP/SMTP) : elle garde des
  destinataires (`connector_mail_sends.recipients`, liste JSON) et les cite dans le résumé d'un envoi.

  Le chantier :
  1. **pseudonymise ces adresses et ces libellés** (réponse « Oui, corriger ») avec la même table de correspondance que le
     reste de l'export : même personne → même pseudonyme ; une adresse → une adresse fictive cohérente (même adresse → même
     adresse fictive, partout dans le document) ; sans casser la relecture de l'export (document JSON lisible, colonne des
     destinataires toujours une liste JSON d'autant d'adresses, dans le même ordre) ;
  2. **ajout de la coordination** (pas une réponse du propriétaire) : fait l'**inventaire** de toutes les tables et colonnes
     ajoutées par les vagues D-253 et D-256 (personnes, assistant : `provider_fills`, `provider_formula_runs`,
     `people_distinct`, connecteurs Microsoft 365 et Trello, Gantt…) qui gardent un nom, une adresse ou un texte libre, et
     les traite ou les écrit dans l'essai d'inventaire.

  Preuve attendue : un essai qui fabrique un espace avec ces données nominatives, produit l'export anonymisé et vérifie
  qu'aucun nom, aucune adresse ni aucun texte d'origine n'y reste (balayage du fichier entier), plus un essai par table
  traitée. Les tables et colonnes exactes se trouvent dans le code (relevé du moment A ci-dessous, à revérifier ; ne rien
  supposer).

## Résultats attendus

- **R1 — Destinataires Microsoft 365.** Dans l'export anonymisé, `connector_m365_sends.recipients` reste une liste JSON de
  même longueur et même ordre, chaque adresse remplacée par une adresse fictive. Les mêmes adresses fictives remplacent les
  adresses citées dans le résumé et le titre des événements `m365_send` (courriel et invitation). Essai :
  `tests/integration/sav-anon-courriels.test.ts` (rouge d'abord). L'`it.fails` de `conn-m365-anonymise.test.ts`
  (l. 136-151) devient rouge : c'est attendu (demande à écrire, voir les précisions).
- **R2 — Messagerie (IMAP/SMTP).** Même règle pour `connector_mail_sends.recipients` et le résumé `sent` de
  `mail-service.ts` (l. 389). Le libellé du compte (`connector_mail_accounts.label`) est traité comme un libellé (R4).
  Essai : `sav-anon-courriels.test.ts` (serveur simulé `tests/helpers/simulated/mail-server.ts`).
- **R2 bis — Identifiants rangés en JSON.** `connector_connections.remote.username`, `connector_mail_accounts.imap.username`,
  `smtp.username` et `smtp.from` sont lus dans le JSON et relevés comme valeurs (adresse → adresse fictive ; sinon
  pseudonyme « Personne N »), puis remplacés partout, y compris dans le chemin de `remote.url` (et donc `file_path`, qui
  reçoit `remote.url` pour une connexion réseau, `connectors/service.ts` l. 1073). Classés avec raison écrite :
  `remote.url` (hôte), `imap.host`, `smtp.host`, `file_path`, `file_name`. Le nom de session Windows dans un `file_path`
  local (`C:\Users\<nom>\…`) est une **limite écrite**. Essai : `sav-anon-courriels.test.ts`.
- **R3 — Adresses enregistrées relevées telles quelles.** Les adresses **enregistrées** (éléments de `recipients`,
  `username` des comptes et des connexions, `smtp.from`) sont relevées **telles quelles, quelle que soit leur forme**, et
  entrent dans la table de correspondance. `validAddress` (`src/backend/modules/connectors/mail-wire.ts` l. 571-573) admet
  plus que le motif d'IA-ANON (par exemple `x@localhost`). La règle d'IA-ANON ne sert qu'à **découvrir** les adresses des
  textes libres. Cas d'essai : `x@localhost`, adresse avec apostrophe, avec `&`, même adresse sous une autre casse.
  Essai : `sav-anon-courriels.test.ts`.
- **R3 bis — Même personne, même pseudonyme.** Une adresse liée à une personne connue reçoit le numéro de cette personne :
  `personne-N@anonyme.invalid` pour « Personne N » (proposition du moment A, voir les précisions). La seule liaison réelle
  est `username` ↔ `display_name` d'une même ligne de `connector_m365_accounts`. La forme « Nom <adresse> » est refusée à
  l'entrée (`validAddress` ; invitations : `invitationProblems`, appelé par `microsoft/service.ts` l. 909) : un seul cas
  d'essai le constate, aucune liaison n'est bâtie pour elle. Si `display_name` est le nom de l'exportateur, l'adresse
  reçoit un numéro propre et reste remplacée. Une adresse sans personne connue reçoit son propre numéro. Essai :
  `sav-anon-courriels.test.ts`.
- **R3 ter — L'adresse l'emporte sur le nom qu'elle contient.** Une seule passe : adresses relevées et découvertes avant
  les noms. Cas : `Bernard.Martin@ville.fr` avec un compte « Bernard » → toute l'adresse devient une adresse fictive,
  jamais `Personne N.Martin@ville.fr`. Une mutation dédiée (noms remplacés avant les adresses) doit être tuée.
- **R3 quater — `owner_id`.** `connector_m365_accounts.owner_id` est relevé comme identifiant par une entrée propre à la
  table (il ne répond pas à `PERSON_ID_COLUMN`). Cas d'essai : compte Project OS retiré de l'annuaire, son `owner_id`
  reste remplacé.
- **R4 — Libellés.** `connector_m365_accounts.label`, `connector_mail_accounts.label` et `connector_connections.label` sont
  remplacés dans leur colonne, dans le titre (`data.title`) et dans les résumés des événements des genres `m365_account`,
  `mail_account` (`mail-service.ts` l. 28) et `connector` (`connectors/service.ts`, `CONNECTOR_ENTITY` l. 193 ; titres et
  résumés l. 998-1130). Un libellé qui a la forme d'une adresse devient une adresse fictive. Portée du remplacement :
  voir Q1 (choix prudent appliqué en attendant). Essai : `sav-anon-courriels.test.ts`.
- **R5 — Inventaire fermé.** `tests/integration/sav-anon-inventaire.test.ts` ouvre un espace neuf (toutes les migrations),
  liste les tables et les colonnes réelles (`sqlite_master`, `PRAGMA table_info`) et exige que **chaque colonne** des tables
  ci-dessous soit classée : identifiant de compte, nom de personne, adresse, liste JSON d'adresses, JSON à identifiants
  (R2 bis), libellé, texte libre (noms connus et adresses masqués), technique (raison écrite) ou limite écrite. Tables
  classées colonne par colonne, nommément :
  - `connector_m365_accounts`, `connector_m365_sends` ;
  - les six tables `connector_*` plus anciennes : `connector_connections` (`label`, `remote`, `config`, `file_path`…),
    `connector_links` (`base`), `connector_syncs` (`details`, `file_name`, `error`…), `connector_mail_accounts` (`label`,
    `imap`, `smtp`), `connector_mail_proposals`, `connector_mail_sends` (`recipients`, `subject`, `error`) ;
  - `people`, `people_aliases`, `people_distinct` ;
  - `provider_data_settings`, `provider_data_consents`, `provider_fills`, `provider_formula_runs`.

  Les classes « traitées » sont lues dans les constantes d'`anonymize.ts` (jamais recopiées). Une colonne nouvelle non
  classée, ou une table de l'espace absente de la liste figée des tables, fait échouer l'essai ; **le message d'échec dit
  quoi classer et où** (table, colonne, fichier à compléter).
- **R6 — Balayage du fichier entier.** `tests/integration/sav-anon-balayage.test.ts` fabrique **par l'API réelle** (serveurs
  simulés existants) un espace d'équipe avec toutes les données nominatives des tables de l'inventaire : comptes et envois
  Microsoft 365 (courriel, invitation, envoi en échec, pièce jointe), compte et envoi de messagerie, liste des personnes
  (alias, refus mémorisé), réglage et accord des données de l'IA, remplissage et demande de formule par l'assistant,
  connexion Jira ou Trello, et un texte libre qui contient un lien `mailto:` vers une adresse. Le jeu d'essai **sépare** deux
  listes :
  - les valeurs qui doivent **disparaître** (noms, adresses, libellés, identifiants rangés en JSON, textes libres déclarés
    personnels, adresse du `mailto:`) ;
  - les valeurs **déclarées limite** (auteur et responsable venus de Jira ou Trello rangés en texte, voir Q3 ; nom de
    session Windows dans un `file_path` local), dont l'essai **constate la présence**.

  Témoin : l'export en clair contient chaque valeur des deux listes. Puis l'export anonymisé est déchiffré et balayé **en
  entier** (texte brut, pas seulement les tables) : aucune valeur de la première liste, y compris sous une autre casse pour
  les adresses. Le document reste lisible (`JSON.parse`), `anonymized: true`, et chaque `recipients` se relit en liste.
- **R7 — Un essai par table traitée.** Dans `sav-anon-courriels.test.ts` ou `tests/integration/sav-anon-tables.test.ts` : un
  cas par table, sans exception : `connector_m365_accounts`, `connector_m365_sends`, `connector_mail_accounts`,
  `connector_mail_sends`, `connector_connections` ; et un cas par table déjà couverte (`people`, `people_aliases`,
  `people_distinct`, `provider_data_settings`, `provider_data_consents`, `provider_fills`, `provider_formula_runs`) qui
  prouve qu'elle le reste.
- **R8 — Aucune régression.** Les essais existants de l'export anonymisé restent verts, sauf ceux mis en demande.
  **Numéros « Personne N » inchangés pour un espace sans compte ni envoi de courriel ; décalage attendu sinon, écrit au
  journal.** Texte de la documentation embarquée (`ANONYMIZATION_DOC`) et guide à jour. Au moins trois mutations tuées en
  plus de celle de R3 ter (par exemple : liste relevée entière, casse des adresses ignorée, adresse d'un compte numérotée à
  part de son nom, `owner_id` non relevé).

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/backup/anonymize.ts` (sous-chantier de SAV, seul titulaire pendant la vague, décision CH-130 ;
  rendu à SAV à la clôture)
- `src/backend/modules/backup/anonymize-*.ts` (nouveaux)
- `tests/unit/sav-anon-*.test.ts`
- `tests/integration/sav-anon-*.test.ts`
- `docs/chantiers/SAV-ANON-COURRIELS.md`

## Fichiers partagés (tes ajouts seulement, annoncés au journal)

- `docs/guide/02-espace-sauvegarde.md` : une ou deux phrases ajoutées **à la fin** du point « Anonymiser les données des
  autres comptes » (après la l. 176) : adresses remplacées par des adresses fictives cohérentes, libellés des comptes et des
  connexions remplacés, limites restantes. Aucune phrase existante modifiée.

## Passages bornés

- `src/backend/modules/backup/export.ts` (zone SAV) : seulement le texte de la constante `ANONYMIZATION_DOC` (l. 475-476),
  pour dire que les adresses sont remplacées par des adresses fictives. Rien d'autre : l'appel de `buildExportAnonymizer`
  (l. 526-562) et `transform` restent tels quels. Si un changement de l'appel paraît nécessaire : demande.
- `docs/guide/12-connecteurs-assistants.md` (section Outlook et Microsoft 365, CONN-M365-2 clos ; passage accordé par la
  coordination) : seulement les phrases qui décrivent l'export anonymisé dans cette section, **repérées par leur texte**
  (de « L'**export anonymisé** remplace l'adresse, le nom et » jusqu'à « préférez un libellé distinctif. »), remplacées par
  la règle livrée et par la réponse à Q1. Les numéros de ligne bougeront : IA-REF réécrit les l. 653-694 du même fichier
  dans cette vague. Les sections Jira, Trello et assistants ne sont pas touchées.

## Règles de la session (communes aux chantiers de D-258)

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

## Précisions du moment A pour SAV-ANON-COURRIELS

Relevé fait sur `integ-g53` (tête `4963815d`). Numéros de ligne à revérifier au lancement.

### Zone SAV : sous-chantier (décision de la coordination, CH-130)

- Registre, ligne du chantier SAV (l. 93) : SAV est « actif » ; sa zone est `src/backend/modules/backup/**` sauf `audit.ts`
  (SEC) et `integrity.ts` (DATA). `anonymize.ts` et `export.ts` sont donc dans sa zone. La session SAV est à l'arrêt depuis
  le 2026-10-25 (ligne `UC03.sauvegarde-programmee`, l. 671 du registre de l'arbre de travail du moment A) ; ses tranches
  suivantes (SAV-4, SAV-4b, D-250 à D-254) ont été faites comme tranches de SAV, sans session SAV ouverte.
- `anonymize.ts` a déjà reçu trois passages bornés (RES-PERS, RES-PERS2, CONN-M365-2 ; `git log` du fichier). Ce chantier
  change la logique même de l'aide (relevé des valeurs, motif, remplacement).
- **Décision** : ce chantier est un **sous-chantier de SAV** (comme SAV-4 et SAV-4b), **seul titulaire d'`anonymize.ts`
  pendant la vague** (CH-130) ; `export.ts` reste à SAV (passage borné d'une constante). **Ordre d'intégration :
  SAV-ANON-COURRIELS d'abord.** Contrôle fait : `node scripts/controle/check-overlaps.mjs --statique` → « aucun
  chevauchement trouvé » ; aucune branche récente non intégrée ne touche `anonymize.ts` (seules des branches d'octobre,
  antérieures à la reprise).

### Points d'appui exacts (`src/backend/modules/backup/anonymize.ts`, 340 lignes)

- `PERSON_NAME_COLUMNS` (l. 52-77) : colonnes « nom » de toute table (`by_name`, `set_by`, `created_by`…).
- `PERSON_NAME_TABLE_COLUMNS` (l. 84-101) : colonnes « nom » par table. Microsoft 365 : l. 87-90
  (`connector_m365_accounts` : `username`, `display_name`, `label` ; `connector_m365_sends` : `recipients`).
- `PERSON_ID_COLUMN` (l. 104) : identifiants de compte. `owner_id` n'y répond **pas** : il n'est remplacé aujourd'hui que
  parce que l'identifiant est déjà connu par l'annuaire (d'où R3 quater). `set_by_account_id` y répond par `_account_id`.
  **Attention** : `connector_m365_sends.account_id` et `connector_mail_sends.account_id` y répondent aussi, alors qu'ils
  désignent la ligne du compte Microsoft 365 ou de messagerie, pas un compte Project OS : cet identifiant reçoit
  aujourd'hui un numéro « Personne N » à lui seul.
- `ID_NAME_BINDINGS` (l. 110-116) : liaisons identifiant ↔ nom d'une même ligne.
- Relevé des orphelins (l. 197-208), formes exactes de `workcal_*` et `people*` (l. 246-287), pseudonymes (l. 289-294 :
  comptes d'abord, puis orphelins triés), paires de remplacement (l. 296-318), motif (l. 320-330 : plus longue valeur
  d'abord, bornes de mot), `deep` (l. 331-338 : tout texte du document, sauf la clé `base64`).
- `export.ts` : toutes les tables de l'espace sortent (l. 43-44, 88-99), sauf `project_signers` (l. 54) ; l'aide est bâtie
  l. 542 et appliquée à tout le document par `transform` (l. 562).

### Constats lus dans le code (résultats de lecture, à prouver par essai)

1. **Liste relevée entière** : `connector_m365_sends.recipients` est déclarée comme un nom (l. 90). Le motif prend la plus
   longue valeur d'abord : la liste entière `["a@x","b@y"]` gagne sur ses éléments. Il faut **retirer** ce relevé entier et
   relever chaque élément (lecture JSON tolérante, comme `parseJson<string[]>` de `mail-service.ts` l. 398) ; sinon la
   colonne devient « Personne N » et n'est plus une liste.
2. **Déclaration morte** : `connector_mail_accounts: new Set(['name'])` (l. 86). La table n'a **pas** de colonne `name`
   (`connectors/migrations.ts` l. 92-104 : `label`, `imap`, `smtp`…). Le libellé d'un compte de messagerie n'est donc pas
   traité aujourd'hui.
3. **Messagerie non déclarée** : `connector_mail_sends.recipients` (migrations l. 116-127) n'est pas déclarée. Le résumé
   `sent` cite `mail.to.join(', ')` (`mail-service.ts` l. 389) ; le titre des événements (genre `mail_account`, l. 28) est
   le libellé (l. 139) ; le résumé de création cite libellé et serveur (l. 173). `imap` et `smtp` sont du JSON avec
   `username`, et `smtp` a aussi `from` (`src/core/contracts/api/connectors.ts` l. 342 ; `mail-service.ts` l. 129, 151).
4. **Résumés Microsoft 365** : `microsoft/service.ts` l. 1023-1030 cite `out.recipients.join(', ')` et `r.username` ;
   l. 1014 (échec) ne cite que le nombre ; titres : l. 312 (`r.label`), l. 317 (objet). Insertion de la trace : l. 966-974.
5. **Connexions** : `connector_connections.label` sert de titre et de résumé aux événements du genre `connector`
   (`connectors/service.ts` l. 998-1130, par exemple l. 1005-1006 et l. 1102) ; `remote` est du JSON avec `url` et
   `username` (`connectors.ts` l. 162-165) ; `file_path` reçoit `remote.url` pour une connexion réseau (l. 1073).
6. **Libellé remplacé partout** (relecture de CONN-M365-2, constat ajouté à M365-2-D2) : un libellé déclaré est remplacé à
   chaque occurrence dans tout le document ; un mot courant (« Outlook ») serait remplacé partout. Voir Q1.

### Adresses : règle proposée (à prouver)

- **Adresses enregistrées** (R3) : relevées telles quelles depuis leurs colonnes et leur JSON, sans passer par un motif.
  Elles entrent dans la table de correspondance comme toute valeur relevée.
- **Adresses découvertes dans les textes libres** : **réutilise** la règle d'IA-ANON (CH-12), jamais un motif recopié. Le
  motif `EMAIL` (`src/core/providers/anonymize.ts` l. 109) n'est pas exporté, et ce fichier est attribué à IA-REF dans
  cette vague. En attendant : `maskText(texte, NO_KNOWN_DATA)` (exportés, l. 480 et l. 55) ; garder seulement les
  découvertes de genre `kind: 'email'` (pas un filtre sur le texte de l'étiquette). **Mesurer le coût** sur une longue
  transcription (`maskText` cherche aussi téléphones, montants, IBAN) et l'écrire au journal. Piège : `maskText` compose le
  texte (NFC) ; une écriture décomposée ne se retrouverait pas telle quelle (essai). Si c'est insuffisant : demande
  (« exporter `EMAIL`, une ligne »), adressée à IA-REF par le coordinateur. Piège : `EMAIL` porte le drapeau `g` ; ne jamais
  s'en servir avec `.test` (état `lastIndex`).
- **Ordre** (R3 ter) : une seule passe de remplacement, où une adresse l'emporte toujours sur un nom qu'elle contient.
- Portée : toute adresse du document anonymisé (colonnes, JSON rangé en texte, résumés, textes libres, liens `mailto:`)
  est remplacée. Les adresses se comparent sans la casse (clé en minuscules, comme `patternHits` l. 388) ; la remplaçante
  garde la même forme partout.
- Forme proposée : `personne-N@anonyme.invalid` (domaine `.invalid` réservé, jamais joignable), avec le N de « Personne N »
  quand l'adresse est liée à une personne connue, sinon un N propre. Proposition technique ; à écrire au journal.
- **Compte Microsoft 365 : un seul numéro.** Proposition : l'identifiant de la ligne (`connector_m365_accounts.id`, repris
  par `connector_m365_sends.account_id`), son `username` et son `display_name` prennent **le même numéro** (une personne
  Microsoft). La session dit au journal si elle le fait par `ID_NAME_BINDINGS` ou autrement. Piège : une liaison par
  `ID_NAME_BINDINGS` rendrait cette identité « protégée » si `display_name` est le nom de l'exportateur (`isProtected`,
  l. 186) et laisserait l'adresse en clair : dans ce cas, l'adresse et l'identifiant reçoivent un numéro propre et restent
  remplacés (R3 bis). Même question pour `connector_mail_sends.account_id` (ligne du compte de messagerie, sans nom de
  personne) : dire au journal le numéro qu'il reçoit.
- Numérotation : pour un espace sans compte ni envoi de courriel, les numéros ne bougent pas (des essais les figent, par
  exemple `backup-anonymisation.test.ts` l. 80-108). Les adresses sans personne viennent **après**. Ailleurs, un décalage
  est attendu et écrit au journal (R8).
- Le texte remplaçant ne contient ni `"` ni `\` : une liste JSON rangée en texte reste une liste valide après remplacement.
- Adresse du compte qui exporte : aujourd'hui remplacée (seul son nom est protégé, l. 185-186). Comportement gardé ;
  à écrire dans l'inventaire.

### Inventaire des vagues D-253 et D-256 (relevé de lecture ; l'essai fait foi)

Tables nouvelles depuis D-252 (`git diff a94222fe..4963815d` des migrations) :

- `connector_m365_accounts` (`connectors.0007`) : `label`, `username`, `display_name` (libellé, adresse, nom) ; `owner_id`
  (identifiant, R3 quater) ; `created_by`, `updated_by` (déjà traités) ; `tenant`, `client_id`, `authority`, `graph`
  (identifiants de l'organisation et adresses de service : « à décider » dans M365-2-D2 → classés « technique » avec la
  raison).
- `connector_m365_sends` (`connectors.0007` à `0009`) : `recipients` (liste JSON), `account_id` (ligne du compte, voir
  plus haut), `by_name` (traité), `subject` (texte libre, voir Q2), `error` (texte libre : peut citer une adresse),
  `attachment_name` (nom du fichier joint : texte libre), `event_id`, `event_ical_uid` (identifiants Outlook : technique).
- `people`, `people_aliases`, `people_distinct` (`people.0001`, `0002`) : déjà traités (l. 97-100, 264-287) ; à classer et
  à garder par un cas d'essai.
- `provider_data_settings`, `provider_data_consents` (`providers.0005`) : `set_by`, `by_name`, `set_by_account_id`,
  `account_id` (traités par les règles générales) ; `classes`, `destination` (technique).
- `provider_fills` (`providers.0006`) : `by_name`, `account_id` (traités) ; `field_label`, `config_label` (libellés : noms
  connus masqués par le passage général) ; `destination`, `model`, `error_kind` (technique). Aucune valeur de champ n'y est
  rangée (en-tête de la migration).
- `provider_formula_runs` (`providers.0007`) : `by_name`, `account_id` (traités) ; `config_label` (libellé) ; le reste
  technique ; aucun contenu.

Tables plus anciennes, classées aussi (R5) :

- Messagerie (`connectors.0003`) : `connector_mail_accounts` (`label`, `imap`, `smtp`), `connector_mail_proposals`
  (`by_name`, `message_key`), `connector_mail_sends` (`recipients`, `subject`, `error`).
- Jira et Trello (CONN-JT, CONN-JT2) : aucune table nouvelle. La connexion est dans `connector_connections` (`label`,
  `remote` en JSON avec `url` et `username` — l'adresse du compte Jira —, `config`, `file_path`) ; les valeurs des colonnes
  reliées vont dans `connector_links.base` et `connector_syncs.details` (JSON), par exemple « Auteur » et « Responsable » de
  Jira (`src/core/connectors/descriptors/jira.ts` l. 79-80). Une valeur reliée à un champ `person` est déjà relevée ;
  reliée à un champ texte, elle reste en clair → **limite écrite** (Q3), sauf les adresses (règle générale).
- Import `.mpp` (D-253) : aucune table nouvelle ; les ressources deviennent des éléments (`import_rows.title`, titres des
  éléments) : contenu du projet, classé « limite écrite » (noms hors champ `person`).
- Gantt (BAO-3, D-256) : aucune table ni colonne nouvelle (fusion `fb8743d6` : écran et noyau seulement). GANTT-LIENS
  (cette vague) écrit lui-même qu'il n'ajoute rien à `anonymize.ts`.

### Essais d'autres chantiers qui changeront (à mettre en **demande**, l'orchestrateur les adapte)

- `tests/integration/conn-m365-anonymise.test.ts` (CONN-M365-2, clos) : l. 136-151 (`it.fails` qui deviendra rouge, à rendre
  ordinaire) ; l. 108 (exige `^Personne \d+$` pour `username` et `label` : une adresse fictive y répondra autrement) ;
  en-tête l. 9-11 (la limite disparaît).
- `editeur-anonymisation.test.ts` (EDITEUR, cette vague) : il constatera l'adresse d'un lien `mailto:` dans l'export
  anonymisé ; elle sera désormais remplacée (cas `mailto:` de R6).
- Essais voisins à rejouer (ils figent des pseudonymes ou des fuites) : `backup-anonymisation`, `backup-export-clair`,
  `backup-export-clair-contrat`, `backup-export-stream`, `cal-c-integration`, `cal-personnes-fuites`,
  `cal-personnes-relance1`, `cal-pret-fuites`, `res-pers-relance1`, `res-pers2-suite`, `d1b-colonnes-api`, `sm11-versions`,
  `klibre-api`, `a5-projet-corbeille-consommateurs`, `f1a-resume-evenement`, `f1b-*` (tous dans `tests/integration/`).

### Inventaires et listes du dépôt

- Aucune méthode d'API nouvelle, aucun contrat changé (`backup.exportData` inchangé), aucune migration, aucun écran : rien
  à ajouter à `src/core/access/catalog.ts`, `src/backend/modules/sync/recovery-fields.ts`,
  `tests/integration/recovery-fields-inventory.test.ts`, `tests/integration/f3b-garde-inventaire.test.ts`,
  `tests/unit/migrations-frozen.test.ts`, `tests/integration/connectors-portees.test.ts`,
  `tests/unit/presets-sans-assistant.test.ts`. Si l'un d'eux devient nécessaire : demande.
- Aucun écran touché : la règle `callIfAllowed`/`permissionFor` (`src/renderer/components/permissions.ts`) ne s'applique pas
  ici ; si un écran venait à lire quelque chose, elle s'applique.
- **Liste figée nouvelle** : l'essai d'inventaire (R5) fige les tables d'un espace neuf. Toute table nouvelle d'un autre
  chantier le rendra rouge ; c'est voulu (règle « export anonymisé pour toute table nouvelle qui garde un nom ou un texte
  libre »). Le classement des colonnes « traitées » vient des constantes exportées d'`anonymize.ts` ; seules les classes
  « technique » et « limite écrite » sont écrites dans l'essai. L'orchestrateur ajoute `sav-anon-inventaire` à la liste des
  inventaires du moment A (voir les demandes).

### Pièges

- Ne pas créer une seconde façon de pseudonymiser (CH-12) : une seule table de correspondance, celle de
  `buildExportAnonymizer`. Les adresses y entrent comme valeurs relevées.
- Serveurs simulés à réutiliser tels quels : `tests/fixtures/conn-m365/simulated-m365.ts`,
  `tests/helpers/simulated/mail-server.ts`, `assistant-server.ts`, `tests/fixtures/conn-jt/jira-server.ts`,
  `tests/fixtures/conn-jt2/trello-server.ts`. Aucun d'eux n'est attribué : s'il en faut une variante, dans un fichier nouveau
  `tests/integration/sav-anon-*`.
- Les tables de traces (`connector_m365_sends`, `connector_mail_sends`) refusent toute modification (déclencheurs) : passer
  par l'API, jamais par une écriture directe.
- L'export est chiffré par défaut : déchiffrer avec `decryptPayload` comme `conn-m365-anonymise.test.ts` l. 23.

## Demandes au coordinateur

- Demandes reçues des voisins (SONDAGES-D1 : `survey_responses` et classement de ses tables ; EDITEUR : `mailto:` et nom
  coupé par une marque) : versées par l'orchestrateur, pas par cette session.
- L'orchestrateur ajoute `sav-anon-inventaire` à la liste des inventaires du moment A ; le message d'échec de l'essai dit
  quoi classer et où.
- **D1 — servie à l'intégration D-260 (voir le journal)** — `tests/integration/conn-m365-anonymise.test.ts` (CONN-M365-2, clos) à adapter [résultat vérifié sur cette
  branche : « 2 failed | 4 passed (6) »] : (a) l'`it.fails` « historique : les adresses des destinataires ne sont plus dans
  le résumé partagé de l'envoi » est rouge parce que son corps réussit désormais : le rendre ordinaire (`it`) ; (b) le cas
  « table des comptes » exige `^Personne \d+$` pour `username` : c'est maintenant l'adresse fictive
  `personne-N@anonyme.invalid` (N = numéro de `display_name`) ; les autres colonnes de ce cas restent « Personne N » ;
  (c) l'en-tête (l. 9-11) décrit une limite qui n'existe plus. Fichier non attribué : non touché.
- **D2 — servie à l'intégration D-260 (voir le journal)** — `editeur-anonymisation.test.ts` (EDITEUR, cette vague ; absent de cette branche) : l'adresse d'un lien `mailto:`
  est désormais remplacée par une adresse fictive dans l'export anonymisé (cas prouvé ici, `sav-anon-courriels` et
  `sav-anon-balayage`) ; un constat « l'adresse reste » y deviendra rouge.
- **D3 — à IA-REF (`src/core/providers/anonymize.ts`)** : `maskText` ne rend ni le genre ni la position d'une découverte
  (`MaskSpan` = `label`, `original`). L'aide de l'export garde donc les découvertes dont l'écriture porte « @ » (jamais un
  filtre sur le texte de l'étiquette) et les recherche telles quelles dans le texte. Demande : exporter le motif `EMAIL`
  (une ligne), ou ajouter `kind` à `MaskSpan` ; l'aide s'en servira alors directement (un point de `discover` à changer).
- **D4 — `sav-anon-inventaire` et les tables nouvelles de la vague** : l'essai fige les 142 tables d'un espace neuf de
  `claude/scr-integration` (tête `fe77771`). Toute table ajoutée par un autre chantier de D-258 (par exemple celles de
  SONDAGES) le rendra rouge à l'intégration, avec un message qui dit quoi classer et où. C'est voulu.
- **D5 — fichier d'aide des essais** : `tests/integration/sav-anon-commun.ts` (nouveau, hors du motif `*.test.ts` de la
  liste attribuée, mais sous `tests/integration/sav-anon-*` comme l'admet le paragraphe « Pièges »).
- **D6 — `docs/chantiers/CONN-M365-2-ECRANS.md`, demande M365-2-D2** : traitée par ce chantier ; à clore par l'orchestrateur.

## Questions au propriétaire

- **Q1 — Libellé d'un compte ou d'une connexion (Microsoft 365, messagerie, Jira, Trello) : où le remplacer ?** Aujourd'hui
  il est remplacé partout dans l'export ; un libellé fait d'un mot courant (« Outlook ») fait remplacer ce mot dans tout le
  document. Choix : (a) partout, comme aujourd'hui (rien ne fuit, le document peut perdre des mots ordinaires) ;
  (b) seulement dans sa colonne, dans le titre et les résumés des événements de ce compte ou de cette connexion (le document
  reste lisible, mais le libellé cité ailleurs resterait en clair). **Appliqué en attendant : (a)**, le plus prudent pour
  les données personnelles ; le guide le dit et conseille un libellé distinctif.
- **Q2 — Objet d'un courriel envoyé (`subject`) : le garder ?** Choix : (a) le garder, en remplaçant les noms connus et les
  adresses qu'il contient (comme les autres textes libres du projet) ; (b) le remplacer en entier (« Objet 1 »…). **Appliqué
  en attendant : (a)**, même règle que les titres et descriptions des éléments ; l'inventaire l'écrit comme limite (un nom
  inconnu de l'espace, écrit dans l'objet, reste).
- **Q3 — Noms venus de Jira ou Trello (auteur, responsable rangés en texte) : limite écrite ou remplacés ?** Choix : (a) les
  laisser, limite écrite au guide et dans l'inventaire ; (b) les relever comme noms de personne. **Appliqué en attendant :
  (a)**, limite écrite dans ce chantier ; l'essai R6 constate leur présence.
- **Q4 (session, 2026-11-19) — Identifiant de connexion qui n'est pas une adresse (`h.lemoine`, `admin`).** Il reçoit un
  pseudonyme « Personne N », remplacé partout dans l'export (règle R2 bis de la fiche). Même effet que Q1 : un identifiant
  fait d'un mot courant (« admin ») fait remplacer ce mot dans tout le document. Choix : (a) partout ; (b) seulement dans
  son JSON et dans l'adresse du fichier distant. **Appliqué en attendant : (a)**, le plus prudent.
- **Q5 (session, 2026-11-19) — Forme des adresses fictives.** Proposition technique du moment A appliquée :
  `personne-N@anonyme.invalid`. À confirmer ou à changer (une constante : `FICTITIOUS_DOMAIN`, et la forme du préfixe).

## Journal

2026-11-19 — fiche écrite au moment A (D-258).

### 2026-11-19 — session du chantier (tranche unique)

Contrôle des chevauchements avant le premier changement et à la fin :
`node scripts/controle/check-overlaps.mjs --statique --chantier SAV-ANON-COURRIELS` → « Verdict : aucun chevauchement
trouvé » (la note `ATTRIBUTION_DOUBLE · CH-130` sur `anonymize.ts` est celle de la décision CH-130).

**UC couverts** : UC-03 (export anonymisé, EC-61 bis) ; UC-39 (traces et comptes des connecteurs, pour leur part dans
l'export). Aucune méthode d'API, aucun contrat, aucune migration, aucun écran.

**Fichiers modifiés**

- Attribués : `src/backend/modules/backup/anonymize.ts` ; `tests/integration/sav-anon-courriels.test.ts`,
  `sav-anon-tables.test.ts`, `sav-anon-inventaire.test.ts`, `sav-anon-balayage.test.ts`, `sav-anon-commun.ts` (aide,
  demande D5) ; cette fiche.
- Partagé (ajout seul, annoncé ici) : `docs/guide/02-espace-sauvegarde.md` — sept lignes ajoutées à la fin du point
  « Anonymiser les données des autres comptes » ; aucune ligne existante modifiée.
- Passages bornés : `src/backend/modules/backup/export.ts` — texte de `ANONYMIZATION_DOC` seulement ;
  `docs/guide/12-connecteurs-assistants.md` — les phrases de l'export anonymisé de la section Microsoft 365, repérées
  par leur texte.

**Ce qui est livré** (résultats vérifiés par les essais cités)

- R1, R2 : `recipients` (Microsoft 365 et messagerie) reste une liste JSON de même longueur et de même ordre ; chaque
  adresse devient `personne-N@anonyme.invalid`, la même partout ; les résumés `m365_send` (courriel, invitation) et
  `sent` de la messagerie portent les mêmes adresses fictives. Le relevé de la liste entière est retiré.
- R2 bis : `remote.username`, `imap.username`, `smtp.username`, `smtp.from` lus dans le JSON ; adresse → adresse fictive,
  sinon « Personne N » ; remplacés aussi dans le chemin de `remote.url` et dans `file_path`, y compris sous la forme
  d'URL (`%40`). Hôtes laissés (classés « technique »).
- R3 : adresses enregistrées relevées telles quelles (`x@localhost`, apostrophe, `&`), cherchées sans la casse et sans
  borne de mot. Adresses des textes libres découvertes par `maskText` (IA-ANON), seulement dans les textes qui portent
  « @ » ; un texte qui porte « @ » est lu en forme composée (NFC), si bien qu'une adresse en accents décomposés est
  remplacée.
- R3 bis : compte Microsoft 365 = un seul numéro pour la ligne du compte (`id`, repris par `connector_m365_sends.account_id`),
  `display_name` et `username`. **Fait autrement que par `ID_NAME_BINDINGS`** : une boucle propre à la table, qui ne lie
  pas le nom quand il est celui de l'exportateur (sinon l'identité serait protégée) ; dans ce cas l'adresse prend le
  numéro de la ligne du compte, et les deux restent remplacées. Cas à part : si le nom Microsoft est aussi le nom d'un
  compte Project OS d'identifiant plus petit, le nom et l'adresse prennent le numéro de ce compte et la ligne garde le
  sien. Une adresse **enregistrée** qui est le nom d'un compte prend le numéro de ce compte (phrase corrigée à la
  relance 1 : une adresse non enregistrée, seulement découverte dans un texte, recevait un second numéro ; corrigé,
  voir « Relance 1 », point 5). « Nom <adresse> » : refus constaté à l'entrée (courriel et invitation), aucune liaison
  pour un destinataire (le nom d'un expéditeur rangé sous cette forme est traité à la relance 1, point 2).
- `connector_mail_sends.account_id` et `connector_mail_proposals.account_id` (ligne du compte de messagerie) : reconnus
  par le motif général, ils gardent comme avant un numéro « Personne N » à eux ; aucune adresse n'y est liée.
- R3 ter : une seule passe sur le texte d'origine ; portées d'adresses et de noms relevées ensemble, la plus à gauche
  puis la plus longue gagne, une portée contenue est écartée.
- R3 quater : `PERSON_ID_TABLE_COLUMNS` (`connector_m365_accounts.owner_id`).
- R4 : `LABEL_COLUMNS` (trois tables) ; libellé remplacé dans la colonne, le titre et les résumés (choix (a) de Q1) ; un
  libellé en forme d'adresse devient une adresse fictive. La déclaration morte `connector_mail_accounts.name` est
  retirée (un essai d'inventaire refuse désormais toute déclaration qui désigne une colonne absente).
- R5 : inventaire fermé (142 tables figées ; 15 tables classées colonne par colonne ; classes « traitées » lues dans les
  constantes exportées de l'aide).
- R6 : balayage du fichier entier, données saisies par l'API réelle (Microsoft 365 : courriel, invitation, pièce jointe,
  échec dont la cause cite une adresse ; messagerie : compte, proposition, envoi ; personnes ; assistant : remplissage,
  formule, réglage, accord ; Jira ; WebDAV ; fichier local ; `mailto:`). Contrôle ajouté : tout ce qui a la forme d'une
  adresse dans le fichier anonymisé est une adresse fictive.
- R7 : cinq cas dans `sav-anon-courriels`, sept dans `sav-anon-tables`.
- Numérotation (R8) : comptes, puis noms, puis identifiants de connexion et libellés, puis adresses sans personne
  (enregistrées, puis découvertes, par ordre de clé). **Inchangée pour un espace sans compte de courriel ni connexion**
  (essais voisins verts). **Décalages attendus** : espace avec un compte Microsoft 365 (ligne du compte et nom ne font
  plus qu'un numéro ; adresse et libellé ne sont plus numérotés parmi les noms) ; espace avec une connexion ou un compte
  de messagerie (leur libellé reçoit un numéro, après les autres) ; toute adresse reçoit un numéro, après les autres.

**Commandes de vérification exécutées et résultats**

- Rouge d'abord (ancien `anonymize.ts`, avec une cale non commise qui exporte les noms importés) :
  `npx vitest run tests/integration/sav-anon-courriels.test.ts tests/integration/sav-anon-tables.test.ts tests/integration/sav-anon-inventaire.test.ts tests/integration/sav-anon-balayage.test.ts`
  → « Test Files 3 failed | 1 passed (4) ; Tests 26 failed | 14 passed (40) » (courriels 19 rouges sur 21, balayage 4
  sur 6, inventaire 3 sur 5 ; `sav-anon-tables` vert : ces tables étaient déjà couvertes).
- Vert, même commande, code livré : « Tests 40 passed (40) » (courriels 21, tables 8, inventaire 5, balayage 6).
- Dernier passage (code livré, en une commande) : les quatre fichiers `sav-anon-*` et tous les fichiers d'essai qui
  appellent `anonymizeOthers` ou `buildExportAnonymizer` (27 fichiers) → « Test Files 1 failed | 26 passed (27) ; Tests
  2 failed | 373 passed (375) », aucun ignoré ; les 2 rouges sont ceux de `conn-m365-anonymise` (demande D1).
- Voisins : les 24 fichiers d'essai qui appellent `anonymizeOthers` ou `buildExportAnonymizer`, plus ceux de la liste du
  moment A présents sur la branche (36 fichiers en un passage) → « Test Files 1 failed | 35 passed (36) ; Tests 2 failed |
  441 passed (443) » ; les 2 rouges sont ceux de `conn-m365-anonymise` (demande D1), rien d'autre.
  `editeur-anonymisation.test.ts` n'existe pas sur cette branche (demande D2).
- `npm run typecheck` → sans erreur. `npm run lint:boundaries` → « Frontières d'architecture : conformes ».
- Aucun essai e2e : aucun écran touché.
- Mutations (une à la fois sur `anonymize.ts`, puis `sav-anon-courriels`, `sav-anon-balayage`, `sav-anon-inventaire`),
  **neuf tuées sur neuf** :
  1. noms remplacés avant les adresses (R3 ter) → 1 rouge (« l'adresse l'emporte sur le nom qu'elle contient ») ;
  2. liste de destinataires relevée entière → 11 rouges ;
  3. casse des adresses enregistrées ignorée → 1 rouge ;
  4. adresse d'un compte Microsoft 365 numérotée à part de son nom → 2 rouges ;
  5. `owner_id` non relevé → 3 rouges ;
  6. adresses des textes libres non découvertes → 7 rouges ;
  7. nom de l'exportateur lié à la ligne du compte Microsoft 365 → 1 rouge ;
  8. `smtp.from` non déclaré → 1 rouge (l'essai d'inventaire seulement : une adresse d'expéditeur de forme ordinaire
     reste remplacée par la découverte dans les textes) ;
  9. libellé d'une connexion non déclaré → 5 rouges.
- Coût de `maskText` mesuré (essai « coût mesuré ») : une transcription de 660 000 caractères qui cite 4 000 fois une
  adresse est lue en 92 ms environ sur cette machine. Les textes sans « @ » ne passent pas par `maskText`.

**Limites** (écrites aussi au guide et dans l'inventaire)

- Nom de session dans le chemin d'un fichier local (`connector_connections.file_path`) : reste (constat par essai).
- Nom venu de Jira ou Trello rangé dans un champ de texte (`items`, `connector_links.base`, `connector_syncs.details`) :
  reste (Q3 ; constat par essai) ; relié à un champ « personne », il est remplacé.
- Adresse de forme inhabituelle (sans point après « @ ») citée seulement dans un texte libre : non découverte. Adresse
  encodée (`%40`, `&amp;`) dans un texte libre : reconnue seulement si elle est enregistrée (formes d'URL et JSON).
- `connector_m365_accounts.tenant`, `client_id`, `authority`, `graph` : laissés (classés « technique » ; « à décider »
  de M365-2-D2 non tranché par le propriétaire).
- Objet d'un courriel, cause d'un échec, nom d'une pièce jointe : textes libres ; un nom inconnu de l'espace y reste (Q2).
- Un texte qui porte « @ » sort en forme composée (NFC) dans l'export anonymisé.
- Une adresse fictive déjà écrite dans les données d'origine est renumérotée comme une autre adresse.
- L'adresse du compte qui exporte est remplacée (seul son nom est gardé), comme avant.
- La mutation 8 n'est tuée que par l'inventaire (voir plus haut).

**Décisions ouvertes** : Q1, Q2, Q3 (choix d'attente appliqués, inchangés) ; Q4 et Q5 (posées par la session) ;
demandes D1 à D6.

### 2026-11-19 — Relance 1 (corrections de la relecture adverse)

Contrôles au début et à la fin : `npm run typecheck` → sans erreur (au début, après `npm ci` : le conteneur n'avait pas
les dépendances) ; `node scripts/controle/check-overlaps.mjs --statique --chantier SAV-ANON-COURRIELS` → « Verdict :
aucun chevauchement trouvé » les deux fois (note `ATTRIBUTION_DOUBLE · CH-130` inchangée).

**Fichiers modifiés** : `src/backend/modules/backup/anonymize.ts` ; `tests/integration/sav-anon-relance1.test.ts`
(nouveau, 18 cas) ; `tests/integration/sav-anon-balayage.test.ts` (« Zoé Lambert » ajouté à `DISPARAIT`) ; cette fiche ;
partagé, ajout seul : `docs/guide/02-espace-sauvegarde.md` (sept lignes ajoutées à la fin du même point, aucune ligne
existante modifiée). `export.ts`, `mail-service.ts` et le guide 12 ne sont pas touchés.

**Point par point** (résultats vérifiés par `sav-anon-relance1.test.ts`, sauf mention)

1. **Bloquant, « \ » ou « " » dans une colonne JSON — fait.** Chaque valeur de la table de correspondance (noms tardifs,
   mais aussi comptes et noms orphelins : dans le doute, le plus strict) reçoit sa forme `JSON.stringify(v).slice(1, -1)`,
   même pseudonyme (`anonymize.ts:581-588`). Essais : `STRUCTURE\jdupont` dans `connector_connections.remote`, dans
   `connector_mail_accounts.imap` et `smtp`, libellé à guillemets cité dans un JSON rangé en texte, et une connexion WebDAV
   créée par l'API réelle puis exportée.
2. **Nom de l'expéditeur — fait**, sans toucher `mail-service.ts`. (a) Extrait d'une proposition venue d'un message
   (`sourceKind: 'mail'`, « Message de … , objet « ») : l'expéditeur est lu en entier, quelle que soit la forme de son nom
   (`anonymize.ts:398-407`) ; sans adresse, son nom reçoit un pseudonyme. (b) Dans tout texte : un nom entre guillemets, ou
   deux à quatre mots à majuscule initiale, juste devant « <adresse> » (`anonymize.ts:409-412`, motif l. 202-203). Le nom
   prend le numéro de la personne de l'adresse (`registerSender`, `anonymize.ts:386-395` ; numérotation l. 559-573) :
   adresse déjà liée (compte Microsoft 365) → numéro de ce compte ; sinon nom et adresse partagent un numéro neuf.
   « Zoé Lambert » est dans `DISPARAIT` de `sav-anon-balayage` (rouge avant, vert après).
   **Limites écrites** : hors de l'extrait d'un message, un nom d'un seul mot devant une adresse n'est pas relevé (un mot
   ordinaire à majuscule, « Voir <a@b> », serait remplacé dans tout le document), et un nom à particule (« de », « van »)
   ou précédé d'un mot à majuscule (« Voir Zoé Lambert <…> ») n'est relevé qu'en partie ou avec ce mot.
3. **Casse Microsoft 365 — fait.** `orphan()` n'écarte plus une écriture au seul motif qu'elle ressemble, sans la casse,
   au nom d'un compte Microsoft 365 : il faut le nom d'un compte connu avant eux (`foldedAccountNames`,
   `anonymize.ts:345`) ou la forme exacte (`exactKnown`, `anonymize.ts:432`). Essai : « Jean Dupont » à côté du compte
   « Jean DUPONT » reçoit un pseudonyme à lui. La règle sans la casse des comptes Project OS est inchangée.
4. **Accents décomposés — fait.** Chaque valeur est aussi cherchée sous sa forme NFC, même pseudonyme
   (`anonymize.ts:582-584`). Essai : « Hélène Roux » enregistré en NFD, cité dans un texte qui porte « @ ».
   Limite inchangée : un nom enregistré en forme composée et cité en forme décomposée dans un texte **sans** « @ » n'est
   pas retrouvé (le texte n'est pas recomposé).
5. **Compte dont le nom est une adresse non enregistrée — fait.** `addressOf` prend d'abord le pseudonyme de la valeur
   connue (`pseudoByFoldedName`, tenu à jour par `put`) : `anonymize.ts:593-602` ; le balayage préalable passe par
   `addressOf` (l. 694-699). Essais : même numéro pour l'identifiant du compte, son nom dans une colonne, son adresse
   dans un texte (autre casse comprise) et une adresse lue hors du balayage préalable. Phrase du journal corrigée (R3 bis).
6. **Mineurs.**
   - Mot vide, nombre, mot réservé JSON, signe seul — **fait** : `columnOnlyWord` (`anonymize.ts:189`). Une telle valeur
     reçoit un numéro (`anonymize.ts:565`) mais n'entre pas dans la table générale ; elle est remplacée dans sa colonne
     seulement (libellé, `username`, clé lue dans le JSON : `column`, `anonymize.ts:735-752`), la ligne étant reconnue par
     son identifiant (`deep` reçoit les lignes une à une, sans le nom de la table). Dit au guide 02. **Limite** : ce
     libellé reste dans le titre et le résumé des événements, et l'identifiant dans le chemin de `remote.url`.
   - `a@localhost` dans `anna@localhost` — **fait**, plus strict que la borne de mot : la portée est étendue à l'adresse
     entière qui la contient (`whole`, `anonymize.ts:657-665`), qui reçoit sa propre adresse fictive (rien ne reste,
     aucune confusion de personne). L'apostrophe n'étend pas (« d'alice@… » est une élision).
   - Trouvé en chemin, **corrigé** : une adresse placée après « \n » dans un JSON rangé en texte était découverte avec
     la lettre de l'échappement (« nalice@… ») et le JSON devenait illisible (essai rouge : « Bad escaped character in
     JSON ») ; `escapeLetterAt` (`anonymize.ts:647-652`).
   - `o'brien@…` — enregistrée : remplacée entière (essai). **Limite écrite** (guide, en-tête du fichier, essai de
     constat) : citée seulement dans un texte libre, « O' » reste devant l'adresse fictive (la règle de découverte
     d'IA-ANON n'admet pas l'apostrophe, et rien ne distingue « o'brien@ » de « d'alice@ »).
   - « ſ » — **constat, rien à corriger** : l'écriture en s long reçoit une adresse fictive à elle (ce n'est pas la même
     adresse), fixée d'avance par le balayage préalable (essai vert dès le passage rouge).

Q1 à Q5 : propositions prudentes gardées telles quelles. La garde du point 6 est une exception étroite à Q1 (a) et Q4 (a),
demandée par la relecture. **Numérotation** : inchangée pour un espace sans forme « Nom <adresse> » ni mot gardé (essais
voisins verts) ; sinon le nom relevé devant une adresse se range parmi les identifiants et libellés, par ordre de nom.

**Non fait, à l'orchestrateur** : D1, D2, classement des tables nouvelles de la vague, `STATION_ONLY_TABLES`, registre,
STATUS, DECISIONS, § 8 des contrats. Aucun e2e (aucun écran touché).

**Commandes exécutées et décomptes recopiés**

- Rouge d'abord (code d'avant) :
  `npx vitest run tests/integration/sav-anon-relance1.test.ts tests/integration/sav-anon-balayage.test.ts`
  → « Test Files 2 failed (2) ; Tests 17 failed | 7 passed (24) » (relance1 : 16 rouges sur 18 ; balayage : 1 sur 6,
  « valeurs encore en clair […] [ 'Zoé Lambert' ] »). Les 2 cas verts de relance1 sont des constats (« ſ », apostrophe).
- Vert, les cinq fichiers `sav-anon-*` : « Test Files 5 passed (5) ; Tests 58 passed (58) » ; à la fin, avec
  `backup-anonymisation` : « Test Files 6 passed (6) ; Tests 61 passed (61) ».
- Voisins (36 fichiers en un passage : ceux qui appellent `anonymizeOthers` ou `buildExportAnonymizer`, plus la liste du
  moment A) → « Test Files 1 failed | 35 passed (36) ; Tests 2 failed | 441 passed (443) » ; les 2 rouges sont ceux de
  `conn-m365-anonymise` (demande D1), comme avant la relance.
- Mutations (une à la fois, puis `sav-anon-relance1` et `sav-anon-balayage`, 24 cas), **huit tuées sur huit** : forme
  JSON non ajoutée → 4 rouges ; nom d'expéditeur non relevé → 5 ; casse Microsoft 365 comme avant → 1 ; forme NFC non
  ajoutée → 1 ; adresse d'un compte numérotée à part → 2 ; mot gardé remplacé partout → 1 ; adresse non étendue → 1 ;
  échappement JSON non reconnu → 1.
- `npm run typecheck` → sans erreur ; `npm run lint:boundaries` → « Frontières d'architecture : conformes ».

**Décisions ouvertes** : Q1 à Q5 inchangées ; D1 à D6 inchangées. À intégrer et à vérifier par l'orchestrateur sur le
produit assemblé.

### 2026-11-19 — Intégration D-260 : relecture de suivi et demandes des vagues D-258 et D-259

Travail fait dans l'arbre d'intégration (`integ-g54`), **sans commit** ; à relire et à verser par l'orchestrateur.

**UC couverts** : UC-03 (export et export anonymisé, écran de sauvegarde) ; pour leur part dans l'export : UC-18 (temps
passés, ressources), UC-39 (connexions), sondages, parties prenantes, rapports.

**Fichiers modifiés** : `src/backend/modules/backup/anonymize.ts` ; `src/backend/modules/backup/export.ts`
(`STATION_ONLY_TABLES`, exportée ; appel de `row` avant le passage général ; deux phrases de documentation embarquée) ;
`src/renderer/features/backup/BackupPage.tsx` (une phrase) ; `docs/guide/02-espace-sauvegarde.md` ;
`tests/integration/sav-anon-inventaire.test.ts` ; essais nouveaux `tests/integration/sav-anon-suivi.test.ts` (11 cas),
`tests/integration/sav-anon-vague.test.ts` (9 cas), `tests/unit/sav-anon-ecran-sauvegarde.test.ts` (2 cas) ; essais
d'autres chantiers adaptés à leur demande : `conn-m365-anonymise.test.ts` (D1), `editeur-anonymisation.test.ts` (D2),
`bao12-anonymise.test.ts` (BAO-12 D2).

**Relecture de suivi (résultats vérifiés, `sav-anon-suivi.test.ts`)**

1. Nom entre guillemets devant une adresse dans un JSON rangé en texte : la barre oblique n'entre plus dans le nom, `\"` est
   admis comme guillemet ; le JSON se relit. Un JSON rangé en texte est aussi lu de l'intérieur pour relever ces noms.
2. `columnOnlyWord` : un nombre n'est gardé que s'il a un à trois chiffres ; un matricule ou un téléphone est remplacé
   partout (URL comprise). Un identifiant gardé est remplacé dans les autres clés de sa colonne JSON et dans la colonne
   qui recopie la valeur changée (`file_path`). **Limite gardée** : un identifiant d'un à trois chiffres ou un mot vide
   reste dans le titre et le résumé des événements.
3. Forme décomposée (NFD) de chaque valeur ajoutée au motif ; un nom sans accent ne remplace plus le début d'un nom
   voisin écrit en forme décomposée ; nom placé juste après un échappement (`\n`) d'un JSON rangé en texte : remplacé.
   Formes « Nom <adresse> » non reconnues : constatées par essai et écrites au guide 02.

**Demandes versées (résultats vérifiés, `sav-anon-vague.test.ts`, `sav-anon-inventaire.test.ts`, essais des chantiers)**

- SONDAGES D2, BAO-27 D1 : `survey_ballot_answers`, `survey_ballot_counts`, `workcal_leave_requests` dans
  `STATION_ONLY_TABLES` : dans aucun export, complet ou anonymisé ; la sauvegarde complète les garde (essai de
  restauration). Réponses du propriétaire (D-260) : « Garder et prévenir », « Garder et le dire » — phrase à l'écran,
  carte « Sauvegarder cet espace », et au guide 02.
- SONDAGES D1, D11 : `survey_responses.respondent_name` nom de personne ; lié au compte du répondant **sauf** si ce compte
  est celui de l'exportateur (écart voulu à la demande, qui proposait `ID_NAME_BINDINGS` : une liaison simple aurait
  laissé en clair un nom saisi par l'exportateur pour une autre personne).
- BAO-5 D1 : `resources_rates.amount` et `resources_known_people.name_key` rendus `null` (`WITHHELD_COLUMNS`, appliquée
  par `row`) ; `person_id` classé comme `people_aliases.person_id` (identifiant tiré au hasard, qui ne désigne dans
  l'export qu'une ligne au nom remplacé).
- BAO-4 D1 : lignes de temps gardées ; la personne ne se relie qu'à un pseudonyme ; `entityId` « projet:personne » ne
  porte que l'identifiant de la liste.
- BAO-4 D12, BAO-5 D8 : **constat** — l'export, complet ou anonymisé, contenait `sync_ops` et ses paramètres. Export
  anonymisé : `params` rendu `null` pour une opération jamais envoyée (états `local`, `interrupted`, `open`) ; une
  opération envoyée garde les siens. **Non corrigé** : la base du poste, la sauvegarde complète et l'export complet
  gardent ces paramètres (zone SD) ; l'`it.fails` de `bao5-relance1.test.ts` reste donc tel quel.
- BAO-12 D2 : titre d'un élément d'un type du bloc `modules.stakeholders` relevé comme un nom (titres d'avant un
  renommage compris), sauf si la personne choisie y est citée ; `it.fails` devenu `it`.
- BAO-7 D2, BAO-21 D1 : classement ; note de météo et « @Nom » sont du texte libre (nom connu remplacé, nom inconnu
  de l'espace gardé : limite écrite).
- Inventaire : 157 tables figées ; 13 tables de plus classées colonne par colonne (dont `sync_ops`) ; 4 tables jamais
  exportées, comparées à `STATION_ONLY_TABLES`.

**Vérifications exécutées**

- Rouge d'abord (ancien `anonymize.ts` et ancien `export.ts`) : `npx vitest run tests/integration/sav-anon-vague.test.ts
  tests/integration/sav-anon-suivi.test.ts` → « Test Files 2 failed (2) ; Tests 14 failed | 5 passed (19) » ; écran et
  guide : « Tests 2 failed (2) » ; `bao12-anonymise` : « 1 failed | 3 passed » (« Expect test to fail ») avant le passage en `it`.
- Vert : les mêmes fichiers → « 11 passed » et « 9 passed » ; 52 fichiers qui touchent l'export ou l'écran de sauvegarde →
  « Test Files 1 failed | 51 passed (52) ; Tests 1 failed | 784 passed | 1 expected fail (786) ».
- Mutations, une à la fois (`sav-anon-suivi`, `sav-anon-vague`, `bao12-anonymise`), **neuf tuées** : barre oblique dans
  le nom ; garde des nombres non bornée ; colonnes non retirées ; paramètres jamais retirés ; titre non relevé ; forme
  décomposée absente ; nom après un échappement ; autres clés du JSON ; répondant lié au compte de l'exportateur (les
  deux gardes retirées ensemble : une seule ne suffit pas, elles se recouvrent).
- `npm run typecheck` → sans erreur ; `npm run lint:boundaries` → « Frontières d'architecture : conformes ». Aucun e2e.

**Reste rouge, attendu** : `tests/integration/sondages-anonymat.test.ts`, « avant la clôture… », l. 134 — le constat
« l'export contient les bulletins » (`toBe(true)`) est devenu faux ; fichier de SONDAGES, non touché : à retourner
(`toBe(false)`) avec la phrase du guide 09 (« Sauvegarde et export de l'espace », qui dit encore que l'export les contient).

**Décisions prises en attendant, à confirmer par le propriétaire**

- `sync_ops.params` retiré de l'export anonymisé pour toute opération jamais envoyée (pas seulement les taux et les temps).
- Montant d'un taux et empreinte d'un nom : rendus vides (`null`), la ligne est gardée.
- Titre d'une partie prenante remplacé partout où il est écrit (même effet que Q1 : un titre fait d'un mot courant fait
  remplacer ce mot dans tout le document).
- Matricule ou téléphone servant d'identifiant : remplacé partout (même effet que Q4).
Q1 à Q5 : inchangées.

### 2026-11-20 — Relecture indépendante de l'intégration D-260 (« à corriger ») : corrections

Travail fait dans l'arbre d'intégration (`integ-g54`), **sans commit** ; à relire et à verser par l'orchestrateur.

**UC couverts** : UC-03 (export anonymisé, écran de sauvegarde) ; pour leur part dans l'export : UC-39, parties prenantes.

**Fichiers modifiés** : `src/backend/modules/backup/anonymize.ts` ; `src/backend/modules/backup/export.ts` (une phrase de
la documentation embarquée) ; `src/renderer/features/backup/BackupPage.tsx` (une phrase, carte « Sauvegarde programmée ») ;
`docs/guide/02-espace-sauvegarde.md` ; essai nouveau `tests/integration/sav-anon-relecture.test.ts` (14 cas) ;
`tests/unit/sav-anon-ecran-sauvegarde.test.ts` (un cas de plus) ; formulations de `sav-anon-vague` et `sav-anon-inventaire`.

**Résultats vérifiés**

1. Nombre relevé (matricule, libellé « 2026 », nom entre guillemets « 2024 ») : dans un JSON rangé en texte, remplacé
   seulement à l'intérieur d'une chaîne (chaîne lue de l'intérieur, JSON imbriqué compris) — `{"size":104233}` se relit ;
   dans un texte libre, jamais dans une date, un montant ni le port d'une adresse (`numberAt`, `partOfDateOrAmount`).
   Le matricule seul ou cité dans une phrase reste remplacé.
2. Titre d'une partie prenante dans une proposition (toute source, tout état ; titre nouveau et titre attendu) et dans les
   événements de la proposition : relevé.
3. Titre remplacé **partout** seulement s'il a la forme d'un nom (deux à quatre mots à majuscule initiale) ou s'il est déjà
   un nom connu ; sinon dans les seules positions de titre (élément, historique, proposition). Règle écrite au guide 02.
4. Personne citée dans le titre : borne de mot du motif général ; un titre plus long que la personne est relevé entier, sous
   le numéro de cette personne (« Inès Rochebrune (riveraine) » devient « Personne N » dans la position de titre).
   `sync_ops.params` : retiré aussi pour `pending` ; formulation « restées sur ce poste ». Port d'une adresse jamais
   remplacé (`inOtherKeys` et règle générale). Phrase de l'écran aussi sur la carte « Sauvegarde programmée ».
   Nom entre guillemets doublement échappés : remplacé (constat) ; limite à trois niveaux, écrite au guide.
5. GANTT-LIENS : `createdBy` de l'événement d'un lien remplacé — remplacé pour un compte connu (constat, API réelle, déjà
   vert) ; relevé aussi quand l'espace ne connaît plus ce nom (correction).

**Vérifications exécutées**

- Rouge d'abord (ancien `anonymize.ts`, essais finaux) : `npx vitest run tests/integration/sav-anon-relecture.test.ts` →
  « Test Files 1 failed (1) ; Tests 10 failed | 4 passed (14) » ; écran : « 1 failed » (carte programmée).
- Vert : 22 fichiers (`sav-anon-*`, écran, `bao27-export`, `conn-m365-anonymise`, `editeur-anonymisation`,
  `bao12-anonymise`, `bao4-droits`, `bao5-relance1`, `sondages-anonymat`, six `backup*` qui touchent l'export) →
  « Test Files 22 passed (22) ; Tests 206 passed | 1 expected fail (207) ». `npm run typecheck` → sans erreur.

**Limites** : un matricule enregistré comme nombre nu dans un JSON rangé en texte y reste ; une année écrite seule est
remplacée si elle est le libellé d'un compte ; un titre de partie prenante d'un seul mot (« Durand ») reste hors des
positions de titre ; les copies d'un titre hors de ces positions (autre table) suivent la règle générale.

**Décisions prises en attendant, à confirmer par le propriétaire** : forme « nom de personne » = deux à quatre mots à
majuscule initiale (« Conseil National » est donc remplacé partout) ; date reconnue = jj/mm/aaaa, aaaa/mm/jj (aussi avec
des points) et mois en toutes lettres devant l'année — pas « 11/2026 » (prudence : chemin d'adresse) ; `pending` retiré.

### 2026-11-20 — Seconde relecture indépendante de `cca16749` (« à corriger ») : corrections

Travail fait dans l'arbre d'intégration (`integ-g54`), **sans commit** ; à relire et à verser par l'orchestrateur.

**UC couverts** : UC-03 (export anonymisé) ; pour leur part dans l'export : parties prenantes, étiquettes, tableau, ressources.

**Fichiers modifiés** : `src/backend/modules/backup/anonymize.ts` ; `src/backend/modules/backup/export.ts` (phrase de la
documentation embarquée) ; `docs/guide/02-espace-sauvegarde.md` ; essai nouveau
`tests/integration/sav-anon-relecture2.test.ts` (10 cas) ; `tests/integration/sav-anon-relecture.test.ts` (cas « titre de
groupe » retourné : remplacé partout).

**Décision confirmée par l'orchestrateur (le plus strict, en attendant le propriétaire)** : le titre d'une partie prenante
est de nouveau remplacé **partout**, quelle que soit sa forme ; la restriction « deux à quatre mots à majuscule » de la
première relecture est retirée (`NAME_SHAPED` supprimé).

**Résultats vérifiés**

1. Bloquant — titre sans forme de nom (« Durand », « Durand (riverain) », « Jean de La Fontaine », « Dupont, Jean »,
   « jean dupont ») : relevé comme un nom, donc remplacé par le remplacement général, sous le même pseudonyme, dans
   l'élément, son historique, l'événement d'une étiquette (`label.attached`), d'une carte du tableau
   (`board.cardPlaced`), d'une affectation (`resources.assignment_set`) — API réelle, témoin sur l'export complet —, dans
   les paramètres d'une opération `applied` ou `refused` (`title`, `overrides.title`) et dans un texte libre. Un titre
   écrit dans une autre casse que le nom d'un compte est relevé sous sa forme exacte (il sortait en clair hors des
   positions de titre). Un titre fait d'un mot gardé (« 12 », « de ») : positions de titre, et désormais le titre recopié
   par un événement d'un autre genre dont l'entité est l'élément.
2. Important — dates : mois abrégés avec ou sans point, mm/aaaa, aaaa/aaaa, trimestre « T1 » à « T4 », une à trois
   espaces (insécables comprises). Formes exactes écrites dans `export.ts` et au guide 02.
3. Mineurs — corrigés : objet JSON écrit dans un texte (préfixe, une ligne par objet) lu comme un JSON ; montants
   « HT », « TTC », « CHF », « USD », « GBP », « % », monnaie écrite devant ; port sans « :// » (nom à point,
   « localhost », IPv4 ; nombre d'au plus 65535, jamais devant « @ ») ; cache des chaînes gardé par texte (64 textes).
   Écrits en limite (essai de constat) : chaîne JSON entière égale à l'identifiant relevé (valeur ou clé) — remplacée,
   même si elle dit une année ; trois décimales (« 104233,125 ») — pas un montant reconnu, remplacé (ce peut être une
   liste) ; liste de nombres entre crochets dans une phrase — pas un JSON reconnu, remplacé.

**Vérifications exécutées**

- Rouge d'abord (ancien `anonymize.ts`) : `npx vitest run tests/integration/sav-anon-relecture2.test.ts` → « Test Files
  1 failed (1) ; Tests 8 failed | 1 passed (9) » (le cas vert est le cache, coût seulement) ; cas « mot gardé » ajouté
  ensuite, rouge par retrait de la correction : « 1 failed | 9 passed (10) ».
- Vert : 23 fichiers (`sav-anon-*`, écran, `bao27-export`, `conn-m365-anonymise`, `editeur-anonymisation`,
  `bao12-anonymise`, `bao4-droits`, `bao5-relance1`, `sondages-anonymat`, six `backup*` qui touchent l'export) →
  « Test Files 23 passed (23) ; Tests 216 passed | 1 expected fail (217) ». `npm run typecheck` → sans erreur.

**Limites** : le remplacement suit l'écriture exacte du titre (autre casse ou parenthèse absente ailleurs : gardé si cette
écriture n'est pas connue) ; un mot courant servant de titre (« Presse ») est remplacé dans tout le document, textes de
la méthode compris ; un titre fait d'un mot gardé reste dans `sync_ops.params` et dans les textes libres ; mm/aaaa et
aaaa/aaaa dans un chemin ne sont pas protégés ; un nom après un échappement n'est pas cherché dans un JSON à préfixe.

**Décisions prises en attendant, à soumettre au propriétaire**

- **Titre remplacé partout** : tout titre de partie prenante, quelle que soit sa forme ; conséquence acceptée : un titre
  de groupe (« Presse », « Usagers ») fait remplacer ce mot dans tout le document. Autre choix possible : positions de
  titre seulement pour les groupes (règle de `cca16749`, retirée).
- **Titre lié à une personne citée** : un titre qui cite une seule personne choisie, entre bornes de mot, prend le numéro
  de cette personne (« Inès Rochebrune (riveraine) ») ; une autre casse que le nom d'un compte reçoit son propre numéro.
- **Dates protégées** : jj/mm/aaaa, aaaa/mm/jj (aussi avec des points), mois en lettres ou abrégé devant l'année,
  mm/aaaa (mois 1 à 12), aaaa/aaaa (19xx, 20xx), « T1 » à « T4 » devant l'année ; hors d'un chemin pour les deux formes à
  barre oblique. Une année écrite seule reste remplacée si elle est un libellé.
- **Montants reconnus** : une ou deux décimales ; €, k€, M€, EUR, euro(s), $, £, CHF, USD, GBP, HT, TTC, % derrière ;
  €, $, £, CHF, USD, GBP, EUR devant. Trois décimales : non (remplacé).
- **Port sans « :// »** : reconnu après un nom à point, « localhost » ou une IPv4, jusqu'à 65535.
- **`pending` retiré** (inchangé depuis `cca16749`) : paramètres d'une opération en attente d'envoi retirés de l'export
  anonymisé, comme `local`, `interrupted`, `open`.
- Chaîne JSON exactement égale à un identifiant numérique relevé : remplacée (valeur ou clé).

### 2026-11-20 — Quatrième passage (D-260) : corrections d'une relecture indépendante de `fafb200b` (« à corriger »)

Travail fait dans l'arbre `integ-g54-export` (branche locale du même nom), un seul commit, rien de poussé.

**UC couverts** : UC-03 (export anonymisé), UC-37 pour la part des autres comptes ; parties prenantes pour leur titre.

**Fichiers modifiés** : `src/backend/modules/backup/anonymize.ts` ; `src/backend/modules/backup/export.ts`
(`ANONYMIZATION_DOC`, l. 481) ; `docs/guide/02-espace-sauvegarde.md` ; cette fiche ; essai nouveau
`tests/integration/sav-anon-relecture3.test.ts` (8 cas).

**Décision confirmée (orchestrateur, en vigueur)** : le titre d'une partie prenante est remplacé partout où il est écrit,
quelle que soit sa forme.

**Point par point**

1. Important — nom ou titre en clair après une élision ou collé à « _ » ou « - » : **fait**. Bornes du motif général
   (`anonymize.ts:276-294`, motif `:1003-1012`) : devant le nom, une élision entière (`ELISIONS`, `:285` : l, d, j, m, n,
   s, t, c, qu, et jusqu, lorsqu, puisqu, quoiqu, presqu, quelqu ; toutes casses ; « ' » ou « ’ »), « _ » ou « - ».
   L'élision reste écrite (« d’Personne 2 »). Un **nombre** relevé est remplacé derrière « _ », jamais derrière « - »
   (`:1086` : « 19-11-2026 », « 2025-2026 », « REF-104233 » restent — limite écrite). Essai : les cinq exemples de la
   relecture (`sav-anon-relecture3.test.ts:40`), nombres (`:66`).
   **Proposition appliquée en plus, à confirmer** : un nom **suivi** de « _ » est remplacé lui aussi
   (« Octave Lemarchand_CR.docx », `NAME_AFTER`, `:280`) — même fuite, de l'autre côté du nom. Suivi de « - » ou d'une
   apostrophe, le nom reste (« Élus-locaux ») : **limite écrite**, non corrigée (un nom composé serait coupé).
2. Important — titre qui est aussi la personne choisie, dans une autre casse que le nom d'un compte : **fait**. `orphan`
   ne sort plus que pour la forme exacte du nom d'un compte (`:647`) ; `title` relève le titre quand il n'est pas le nom
   exact d'un compte (`:722-725`). L'écriture « Jean Dupont » reçoit son propre numéro, distinct de celui du compte
   « Jean DUPONT ». Les tables `foldedAccountNames` et `canonicalByName`, devenues sans usage, sont retirées. Essai avec
   le champ « personne » rempli : titre, champ, événement et texte libre (`:75`).
3. Mineurs :
   - nom de l'exportateur : **fait** — ses portées exactes sont protégées dans un texte (`protectedPattern`, `:1016-1021`,
     appliqué `:1092`) ; essai `:145`. Limites écrites : ce mot écrit seul, le nom dans une autre casse ou collé derrière
     « - » ne sont pas protégés ; un titre plus long qui contient le nom est remplacé entier ;
   - `deep` remplace toute chaîne quelle que soit sa clé : **comportement gardé**, écrit dans le code (`:114-118`), dans
     `ANONYMIZATION_DOC` et au guide 02 (l. 260-264) ; essai de constat `:125` ;
   - guide, « Seule exception » : **complété** (guide 02, l. 248-252 : mot réservé « true », « false », « null » ;
     « Project OS », UUID, nom de l'exportateur) ; même phrase dans `ANONYMIZATION_DOC` ;
   - « 2026/11 » et « 2026–2027 » : **fait** (`partOfDateOrAmount`, `:346-350` : aaaa/mm avec année 19xx ou 20xx et mois
     de 1 à 12 ; aaaa–aaaa au tiret demi-cadratin sans espace ; hors d'un chemin) ; essai `:95` ;
   - « 104233,12 » dans une liste de matricules : **limite écrite** (code `:333-335`, `ANONYMIZATION_DOC`, guide 02
     l. 221-222) ; essai de constat `:106` ;
   - `jsonSegments` : **fait** — une lecture qui n'aboutit pas compte dans la borne des 200 essais (`:389`) ; essai `:112`
     (150 accolades ouvertes : objet lu ; 300 : texte libre ; 60 000 accolades : lecture bornée).

**Vérifications exécutées** (vitest par `scratchpad/d260/vitest-seul.sh`, un seul à la fois)

- `npm run typecheck` au début et à la fin : sans erreur (code de sortie 0).
- Rouge d'abord (ancien `anonymize.ts`), `tests/integration/sav-anon-relecture3.test.ts` : « Test Files  1 failed (1) ;
  Tests  6 failed | 2 passed (8) » — les deux cas verts sont les constats (liste de matricules, valeur de structure).
- Vert, `tests/integration/sav-anon-*.test.ts` et `tests/unit/aud-5-pluriels-serveur.test.ts` : « Test Files  11 passed
  (11) ; Tests  117 passed (117) ».
- Vert, liste finale de 97 fichiers (`grep -l anonymiz tests -r`, fichiers `.test.ts` ; `sav-anon-*` ; `backup*` ;
  `bao5-relance1` ; garde AUD-5) : « Test Files  97 passed (97) ; Tests  1765 passed | 1 expected fail | 3 skipped
  (1769) ». Les quatre fichiers `tests/e2e/ia-anon-*.spec.ts` de la même recherche ne sont pas des essais vitest : non joués.
- `node scripts/controle/check-overlaps.mjs --statique` : « Verdict : aucun chevauchement trouvé ».

**Limites** (écrites au guide 02 et dans `ANONYMIZATION_DOC`) : nom suivi de « - » ou d'une apostrophe ; nombre derrière
« - » ; élision hors de la liste (« prud’… ») ; « 104233,12 » dans une liste ; valeur de structure égale à un titre
(« people ») remplacée ; au-delà de 200 lectures d'objet JSON dans un même texte, la suite est un texte libre.

**Points ouverts pour le propriétaire** : nom suivi de « _ » remplacé (proposition appliquée) ; autre casse d'un nom de
compte sous un numéro distinct du compte (et non le même) ; « - » devant un nom relevé (un nom composé inconnu, comme
« Saint-Martin » à côté du titre « Martin », devient « Saint-Personne N »).

### 2026-11-20 — Cinquième passage (D-260) : relecture indépendante de `c15f74a3` (« à corriger ») et décisions de l'orchestrateur

Travail fait dans l'arbre `integ-g54-export` (branche locale du même nom), commité par l'orchestrateur (`b15ca8da`).

**UC couverts** : UC-03 (export anonymisé), UC-37 pour la part des autres comptes ; parties prenantes pour leur titre.

**Fichiers modifiés** : `src/backend/modules/backup/anonymize.ts` ; `src/backend/modules/backup/export.ts`
(`ANONYMIZATION_DOC`, l. 481) ; `docs/guide/02-espace-sauvegarde.md` ; cette fiche ;
`tests/integration/sav-anon-relecture3.test.ts` (témoins du quatrième passage renversés par les décisions 3, 4, 5 et 8) ; essai nouveau `tests/integration/sav-anon-relecture4.test.ts` (12 cas).

**Décisions confirmées (orchestrateur, le plus strict, en attendant le propriétaire)** : points 3 à 6 ci-dessous.

**Point par point** (lignes de `anonymize.ts` sauf mention)

1. Important — élision après un échappement dans un JSON rangé en texte : **fait**. `AFTER_ESCAPE` (`:345`) admet, entre
   l'échappement et le nom, une élision (`ELISION`, `:328`) ou une apostrophe ouvrante ; le motif est lu seulement dans un
   texte qui est un JSON (`text`, `:1189`). L'exemple de la relecture donne
   `{"t":"Bonjour,\nl’Personne 1\nd’Personne 4\tqu'Personne 4"}`, qui se relit. Essai `sav-anon-relecture4.test.ts:51`.
2. Important — nom entre apostrophes ou suivi de « ’s » : **fait**. Devant : `AFTER_OPENING_QUOTE` (`:335`), une apostrophe
   (« ' », « ’ », « ‘ », « ʼ ») elle-même précédée d'un non-mot. Derrière : `APOSTROPHE_AFTER` (`:311`), l'apostrophe ne
   bloque que suivie d'un mot autre que « s » en fin de mot. Les quatre exemples de la relecture sont remplacés ; témoins
   gardés : « prud’Élus », « aujourd’Élus », « x'Élus », « Élus’il », « Élus'sa ». Essai `:62`.
3. Nom suivi de « - » : **fait** (`NAME_AFTER`, `:317`, n'exclut plus le trait d'union). « CR-Octave Lemarchand-v2.docx »
   devient « CR-Personne N-v2.docx », « Lemarchand-Dupuis » devient « Personne N-Dupuis ». Un **nombre** relevé collé à un
   trait d'union, devant ou derrière, reste (`:1199` : « 2026-11-19 », « 19-11-2026 », « REF-104233 »,
   « 104233-fiche.pdf ») ; un identifiant de compte fait seulement de chiffres n'est pas pris pour un nombre. Essai `:74` ;
   le témoin « CR_Élus-locaux » de `sav-anon-relecture3.test.ts` est renversé.
4. Clé d'objet : **fait** (`rekeyed`, `:1313`, appelé par `deep`, `:1328`). La clé suit la règle de tout texte (`text`),
   comme dans un JSON rangé en texte : une clé **qui porte** un nom relevé est remplacée, pas seulement une clé égale à ce
   nom — **proposition appliquée, à confirmer** (elle rend aussi les clés des lignes cohérentes avec la liste `columns`,
   déjà remplacée). Deux clés qui tombent sur le même texte : une clé inchangée garde son nom, chaque clé remplacée déjà
   prise reçoit « (2) », « (3) »… dans l'ordre des clés. Lectures des clés gardées en mémoire (5 000 au plus). Essai `:85`.
   Limite écrite : dans un JSON rangé en texte, deux telles clés portent le même texte (pas de suffixe).
5. Écriture d'un nom de plusieurs mots : **fait**. Second motif, sans la casse, pour toute valeur relevée de plusieurs mots
   — nom, titre ou libellé (`multiWord`, `:354` ; `NAME_GAP`, `:352` ; `foldedPatterns`, `:1111`) : entre les mots, espace,
   U+00A0, U+202F, tabulation, retour à la ligne réel, ou `\n`, `\r`, `\t` échappés, un à quarante de suite (borne de coût).
   Apostrophe U+02BC admise dans une élision et derrière un nom. **Même numéro que le compte** : une autre casse du nom
   d'un compte écrite dans une position de personne ou un titre est relevée sous le numéro de ce compte (`named`, `:726` ;
   `caseAliases`, `:724`, appliqué `:917`) ; dans un texte libre, la lecture sans la casse rend les comptes d'abord
   (`folded`, `:1104`). Essais `:97` et `:111`.
   - **Noms d'un seul mot : règle gardée (casse exacte)** dans un texte libre — « presse » pour le titre « Presse » serait
     un faux positif évident. Fait en plus, car simple et sans faux positif : l'autre casse d'un nom de compte d'un seul mot
     **écrite dans une position de personne ou un titre** (« DUPUIS » pour le compte « Dupuis ») reçoit le numéro du compte,
     sous cette écriture exacte.
   - **Non changé, à trancher** : une écriture rangée à part dans la liste des personnes ou les jours de travail (tables
     `people`, `people_aliases`, `people_distinct`, `workcal_people`, `workcal_project_copies`) garde son propre numéro —
     décisions D-157 et RES-PERS, tenues par des essais d'autres chantiers (`cal-c-integration`, `backup-anonymisation`,
     `res-pers-relance1`, `res-pers2-suite`, qui exigent deux pseudonymes).
6. Segments d'identifiants techniques : **comportement gardé, écrit** — commentaire de `deep` (`:139-146`), en-tête
   (`:108-109`), `ANONYMIZATION_DOC` (« people_aliases » devient « Personne N_aliases »), guide 02 (l. 285-291). Essai de
   constat `:135`.
7. Date à « _ » : **fait** (`partOfDateOrAmount`, `:418-419`) : aaaa_mm_jj et jj_mm_aaaa, année 19xx ou 20xx, mois de 1 à
   12, jour de 1 à 31. Limite écrite : aaaa_mm seul (« export_2026_11.json ») n'est pas reconnu. Essai `:144`.
8. Protection de l'exportateur : **fait** (`protectedPatterns`, `:1124` ; bornes `PROTECTED_BEFORE` `:339`,
   `PROTECTED_AFTER` `:319`). Nom de plusieurs mots : toutes casses, tous blancs ; aussi entre apostrophes, devant « ’s »
   (« Mme Noémie Durand’s » reste entier), après un échappement d'un JSON. Ce qui reste non protégé, écrit : un mot du nom
   écrit seul ; le nom collé à un trait d'union, devant ou derrière ; ses mots dans un autre ordre ; un nom d'un seul mot
   dans une autre casse ; le nom à cheval sur un nom relevé qui commence plus à gauche. Essai `:212`.
9. Espace perdue entre deux portées : **fait** (`text`, `:1209-1223`). Une portée à cheval sur la précédente garde le
   blanc qui les sépare. **Choix à confirmer** : le nom de l'exportateur à cheval sur un nom relevé est écarté (il n'est
   protégé qu'écrit à part), ses mots restants suivent la règle générale — « Marie Noémie Durand » avec le titre « Marie
   Noémie » donne « Personne 4 Durand », ou « Personne 4 Personne 2 » si « Durand » est relevé. Fait en plus : un nom
   relevé qui commence à l'intérieur d'un autre est trouvé (`overlapping`, `:1178`) — « Octave Lemarchand Vasseur » ne
   laisse plus « Vasseur ». Essais `:154` et `:229`.
10. Guide 02, l. 226 : « euro ou euros » ; même correction dans le commentaire de `AMOUNT_AFTER`.
11. Section « Limites » : ci-dessous.

**Coût** : aucune répétition imbriquée nouvelle ; les regards en arrière ajoutés sont bornés (une élision, une apostrophe),
`NAME_GAP` est borné à quarante blancs, `overlapping` reprend une fois par place trouvée. Essai `:166` : 200 000 caractères
de formes nouvelles, sept textes hostiles (blancs sans fin, élisions, apostrophes, échappements en série) et un objet de
20 000 clés, chacun sous 5 s. Mesure hors essai (300 comptes, textes d'un million de caractères) : 0,25 s à 1,5 s.

**Vérifications exécutées** (vitest par `scratchpad/d260/vitest-seul.sh`, un seul à la fois ; sorties gardées dans
`scratchpad/d260/p5/`)

- `npm run typecheck` au début et à la fin : sans erreur (code de sortie 0).
- Rouge d'abord (ancien `anonymize.ts`), `tests/integration/sav-anon-relecture4.test.ts` : « Test Files  1 failed (1) ;
  Tests  12 failed (12) » (`p5/rouge.txt`). Après ce rouge, trois attentes de l'essai ont été réécrites : le témoin du
  cas 1, et le cas 9 deux fois (il attendait d'abord une limite, levée ensuite par `overlapping`).
- Vert, `tests/integration/sav-anon-*.test.ts` et `tests/unit/aud-5-pluriels-serveur.test.ts` : « Test Files  12 passed
  (12) ; Tests  129 passed (129) » (`p5/vert-sav-anon.txt`). Un passage intermédiaire a échoué une fois (1 sur 129) : le
  texte embarqué citait « Noémie » en exemple, qu'un essai cherche dans l'export ; l'exemple est retiré du texte embarqué.
- Vert, liste finale de 98 fichiers (`grep -rl anonymiz tests --include=*.test.ts` : 86 fichiers ; `backup*` ;
  `bao5-relance1` ; garde AUD-5) : « Test Files  98 passed (98) ; Tests  1777 passed | 1 expected fail | 3 skipped
  (1781) » (`p5/vert-final.txt`). Les fichiers `tests/e2e/ia-anon-*.spec.ts` ne sont pas des essais vitest : non joués.
- Motifs de la relecture rejoués par script sur le nouveau code (`p5/rejeu/`) : les formes signalées sont remplacées.
- `node scripts/controle/check-overlaps.mjs --statique` (joué après l'écriture de cette section) : « Verdict : aucun
  chevauchement trouvé ».

**Limites** (tout ce qui reste ; écrites au guide 02 et, pour les règles, dans `ANONYMIZATION_DOC`)

- Écriture d'un nom : un nom d'un seul mot dans une autre casse reste, sauf là où cette écriture est elle-même relevée ;
  des mots dans un autre ordre, abrégés (« O. Lemarchand ») ou séparés par autre chose qu'un blanc (« Octave-Lemarchand »,
  plus de quarante blancs) restent ; un nom collé à une lettre ou à un chiffre (« Octave Lemarchand2 ») reste ; un nom
  écrit avec des échappements `\uXXXX`, ou placé après un échappement dans un JSON rangé dans une chaîne d'un JSON
  (« \\n »), reste.
- Apostrophes : un nom suivi d'une apostrophe puis d'un autre mot que « s » reste (« Élus’il ») ; une apostrophe précédée
  d'une lettre hors de la liste des élisions n'ouvre pas le nom (« prud’… », « aujourd’… », « entr’… »).
- Sur-remplacement assumé (le plus strict) : un nom composé inconnu est coupé (« Saint-Personne N », « Personne N-Dupuis ») ;
  un titre de groupe est remplacé partout où le mot apparaît, et un titre ou un libellé de plusieurs mots l'est désormais
  dans toutes les casses (« association des riverains ») ; un segment d'identifiant technique et une clé d'objet égaux à un
  nom relevé sont remplacés (titre « people » : l'export se relit, mais ses noms de tables, de colonnes et de clés sont
  abîmés) ; dans un JSON rangé en texte, deux clés peuvent tomber sur le même texte.
- Nombres : un nombre relevé collé à un trait d'union reste (« REF-104233 ») ; « 104233,12 » dans une liste de matricules
  est lu comme un montant ; un nombre nu d'un JSON reste ; au-delà de 200 lectures d'objet JSON dans un texte, la suite est
  un texte libre ; dates non reconnues, donc abîmées par un libellé de quatre chiffres : aaaa_mm seul, tiret cadratin
  (« 2026—2027 »), tiret demi-cadratin entouré d'espaces, formes à barre oblique dans un chemin.
- Exportateur : non protégé pour un mot de son nom écrit seul, collé à un trait d'union, dans un autre ordre, à cheval sur
  un nom relevé plus à gauche, et — nom d'un seul mot — dans une autre casse.
- Numéros : une autre casse d'un nom de compte rangée à part dans la liste des personnes ou les jours de travail garde son
  propre numéro, alors qu'une troisième casse du même nom, dans un texte libre, reçoit le numéro du compte.
- Limites antérieures inchangées : formes « Nom <adresse> » non reconnues (un mot, minuscules, particule, virgule sans
  guillemets, nom après l'adresse, plus de quatre mots) ; nom entre guillemets au-delà de deux niveaux de JSON ; adresse
  d'une forme inhabituelle ou à apostrophe citée seulement dans un texte libre ; nom de session d'un chemin local ; nom
  venu d'un outil relié rangé dans un champ de texte ; nom inconnu de l'espace cité seulement dans un texte libre ; mot
  gardé (`columnOnlyWord`) remplacé dans sa case seulement ; deux comptes de même nom partagent un pseudonyme.

**Points ouverts pour le propriétaire** : les décisions 3 à 6 (prises au plus strict par l'orchestrateur) ; clé remplacée
quand elle **porte** un nom, pas seulement quand elle l'égale (point 4) ; numéro propre gardé dans la liste des personnes
et les jours de travail (point 5) ; casse exacte gardée pour les noms d'un seul mot (point 5) ; nom de l'exportateur
écarté quand il est à cheval sur un nom relevé (point 9).

### 2026-11-20 — Sixième passage (D-260) : relecture indépendante de `b15ca8da` (« à corriger » : coût)

Travail fait dans l'arbre `integ-g54-export`, commité par l'orchestrateur (`1b0fcef5`), fusionné dans `integ-g54`. La
relecture du cinquième passage ne trouvait ni fuite ni régression ; un point important (coût), quatre mineurs.

**UC couverts** : UC-03 (export anonymisé), UC-37 pour la part des autres comptes.

**Fichiers modifiés** : `src/backend/modules/backup/anonymize.ts` ; `src/backend/modules/backup/export.ts`
(`ANONYMIZATION_DOC`) ; `docs/guide/02-espace-sauvegarde.md` ; cette fiche ; essai nouveau
`tests/integration/sav-anon-relecture5.test.ts` (4 cas).

**Décisions confirmées (orchestrateur, en attendant le propriétaire)** : mot seul en casse exacte dans un texte libre ;
numéro propre dans `people` et `workcal_*` ; clé remplacée quand elle porte un nom ; exportateur à cheval écarté.

**Point par point** (lignes de `anonymize.ts` sauf mention)

1. Important — coût de la lecture sans la casse : **fait**. L'alternance sans la casse de tous les noms n'est plus lue
   (elle reste en secours, `slowFolded`, `:1150`). Lecture nouvelle (`foldedPlaces`, `:1180`) : sur une copie du texte en
   minuscules (`loweredForNames`, `:384`), un motif sensible à la casse cherche les seuls premiers mots des noms
   (`firstWords`, `:1165`) ; à chaque place, un motif collé à cette place essaie les seuls noms de ce premier mot, et de
   tout premier mot qui en est le début, dans l'ordre de l'ancienne alternance (`startingWith`, `:1169`).
   - **Même comportement** : la copie garde la longueur et la nature de chaque signe ; un signe hors des signes sûrs
     (`CASE_UNSAFE`, `:376`) n'y vaut un signe sûr que dans quatre cas, ramenés à ce signe (s long, kelvin, ångström,
     eszett majuscule). L'essai `sav-anon-relecture5.test.ts:85` le vérifie pour chaque signe d'Unicode attribué ; l'essai
     `:51` compare la lecture nouvelle à l'ancienne sur douze textes (toutes les bornes du cinquième passage, signes hors
     des signes sûrs compris).
   - **Limite écrite** : si un nom relevé de plusieurs mots porte un signe hors des signes sûrs (grec, cyrillique, latin
     étendu B comme « Ș »), tous les noms gardent l'ancienne lecture, donc l'ancien coût.
   - Essai de coût `:31` : 2 000 noms de plusieurs mots, 200 000 caractères, prose seule puis prose avec noms dans
     d'autres casses et d'autres blancs, chacun sous 1 s.
2. Fiche, section du cinquième passage : **corrigé** (« commité par l'orchestrateur (`b15ca8da`) »).
3. Identifiant de compte en majuscules : **fait** pour l'écriture tout en majuscules (`:943`, même pseudonyme) ; essai
   `:137`. Limite écrite : en casse mêlée, il reste.
4. Téléphone ou identifiant à blancs différents : **limite écrite** avec l'exemple « 04 65 71 55 55 » (en-tête du code,
   `ANONYMIZATION_DOC`, guide 02 l. 263-266). Non normalisé : un motif à blancs libres dans l'alternance exacte lui ferait
   perdre sa lecture rapide, et « 0465715555 » resterait de toute façon.
5. Guide 02, titre fait de mots courants : **écrit** (l. 266-268, « Le Maire ») ; même avertissement dans
   `ANONYMIZATION_DOC`.

**Banc de la relecture** (`scratchpad/d260/relecture-p4/bench.ts`, rejoué par `scratchpad/d260/p6/banc/run.sh` ; un appel à
`text` sur une prose sans nom à remplacer ; « avant » : `b15ca8da` ; sorties `p6/banc-avant.txt`, `p6/banc-apres.txt`)

| Noms de plusieurs mots | Longueur | Quatrième passage | Avant | Après |
|---|---|---|---|---|
| 100 | 200 000 | 2 ms | 25 ms | 10 ms |
| 1 000 | 50 000 | 3 ms | 278 ms | 15 ms |
| 1 000 | 200 000 | 4 ms | 834 ms | 12 ms |
| 3 000 | 50 000 | 11 ms | 3 217 ms | 77 ms |
| 3 000 | 100 000 | 3 ms | 4 736 ms | 117 ms |
| 3 000 | 200 000 | 4 ms | 9 607 ms | 225 ms |
| 3 000 noms d'un seul mot | 200 000 | 7 ms | 8 ms | 8 ms |
| `deep`, 20 000 lignes, 1 000 noms | — | 3 412 ms | 10 130 ms | 242 ms |

Hors banc, même montage : 3 000 noms, 500 000 caractères : 543 ms (la relecture mesurait 24 s) ; 3 000 noms, 50 000
caractères avec un signe grec dans le texte : 91 ms. Le reste du coût à 3 000 noms vient du banc lui-même : dix premiers
mots pour 3 000 noms, dont deux écrits dans la prose (300 noms essayés à chaque « Octave » et « Jean »). `deep` passe sous le
quatrième passage parce que le motif n'est plus recopié à chaque appel (`overlapping`, cinquième passage).

**Vérifications exécutées** (vitest par `scratchpad/d260/vitest-seul.sh` ; sorties dans `scratchpad/d260/p6/`)

- `npm run typecheck` au début et à la fin : sans erreur (code de sortie 0).
- Rouge d'abord (code de `b15ca8da`), `tests/integration/sav-anon-relecture5.test.ts` : « Test Files  1 failed (1) ;
  Tests  4 failed (4) » — coût : 3 209 ms pour une borne de 1 000 ms (`p6/rouge.txt`). Après ce rouge, l'essai de
  comparaison a été réécrit (il échouait par sa propre construction) et l'essai des signes étendu ; ce dernier a fait
  retirer le cyrillique et le latin étendu B des signes sûrs.
- Vert, `tests/integration/sav-anon-*.test.ts` et `tests/unit/aud-5-pluriels-serveur.test.ts` : « Test Files  13 passed
  (13) ; Tests  133 passed (133) » (`p6/vert-sav-anon.txt`).
- Vert, liste finale de 99 fichiers (`grep -rl anonymiz tests --include=*.test.ts` : 87 fichiers ; `backup*` ;
  `bao5-relance1` ; garde AUD-5) : « Test Files  99 passed (99) ; Tests  1781 passed | 1 expected fail | 3 skipped
  (1785) » (`p6/vert-final.txt`).
- `node scripts/controle/check-overlaps.mjs --statique` (joué après l'écriture de cette section) : « Verdict : aucun
  chevauchement trouvé ».

**Limites ajoutées à celles du cinquième passage** : coût ancien quand un nom relevé porte un signe hors des signes sûrs ;
identifiant de compte en casse mêlée ; nombre ou identifiant relevé avec des blancs, remplacé sous ces seuls blancs
(« 04  65 71 55 55 » et « 0465715555 » restent pour « 04 65 71 55 55 ») ; titre fait de mots courants (« Le Maire »)
remplacé partout où ces mots se suivent, dans toutes les casses.

**Points ouverts pour le propriétaire** : inchangés (cinquième passage).

**Relecture indépendante du sixième passage (orchestrateur, 2026-11-20) : conforme.** Mêmes remplacements que `b15ca8da`
(274 288 textes comparés octet à octet, aucun écart ; seul écart voulu : l'UUID tout en majuscules) ; positions de la copie
en minuscules gardées sur tous les points de code ; repli vérifié ; banc rejoué : 3 000 noms sur 200 000 caractères, 9 794 ms
avant, 226 ms après ; `deep` 20 000 lignes et 1 000 noms, 9 672 ms avant, 255 ms après. Limite ajoutée par l'orchestrateur :
le coût reste élevé quand de très nombreux noms relevés partagent le même premier mot (3 000 noms « Jean … » : 13 s sur un
texte de 200 000 caractères qui répète « jean ») ; un espace réel en est loin. Le « rouge d'abord » de cet essai a été lu, non
rejoué par la relecture.

- 2026-12-01 — Annonce P-6 (étape 5 d'EQUIPE-DROITS, intégrée, passage CH-291 (c)) : `sav-anon-inventaire.test.ts` reçoit la table `people_account_links` (une entrée dans `TABLES_FIGEES`, un bloc dans `INVENTAIRE`) ; à l'export anonymisé, compte relié et compte auteur sont remplacés, la date reste. *(Orchestrateur, D-274.)*
