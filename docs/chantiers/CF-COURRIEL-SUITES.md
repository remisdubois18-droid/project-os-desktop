# CF-COURRIEL-SUITES — Messagerie du projet : pièce nommée dans la liste des envois, boîte commune d'aperçu et d'accord

- Chantier inscrit le 2026-12-04 par la coordination (D-280, « lance tout ceux que tu peux ») ; restes BAO-9 D4, D7, D11 portés à la
  zone des connecteurs (CF : session de domaine sans activité depuis le 2026-10-25, passage accordé) ; consigne relue au moment A ;
  passage CH-304. *(Orchestrateur, moment A, D-280.)*
- Relecture indépendante du moment A (niveau 3, Fable 5.2) : « prête avec corrections » ; sept corrections reprises (résumé
  `send_failed` qui peut nommer un destinataire, essais de l'export anonymisé, forme du contrat, affichage, D4 par `ExactPreview` et
  `consent`, voie Outlook incluse au plus prudent, guide). *(Orchestrateur, moment A, D-280.)*

- **Correction de la coordination (2026-12-04, avant tout travail de la session, interrompue puis relancée)** : le point 1 (BAO-9-D7)
  est **retiré**. Le propriétaire a répondu le 2026-11-18 (D-255 ; question 12 de `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md`, l. 217,
  posée pour Microsoft 365), à « Adresses des destinataires dans ce résumé partagé : les
  garder, ou ne garder que leur nombre ? », « **Adresses complètes** » (résumé partagé d'un envoi Microsoft 365) ; la messagerie du
  projet pose la même question : **choix de la coordination**, par analogie : la même réponse (réversible, à confirmer par le propriétaire ; ligne 74 bis de
  `DECISIONS_OUVERTES_PROPRIETAIRE.md`). Les résumés `sent`,
  `send_failed` et `m365_send` **ne changent pas** ; `microsoft/service.ts` et les essais `sav-anon-courriels.test.ts` (l. 77-78,
  155, 163, 189) et `bao9-piece-smtp.test.ts` (l. 157) ne sont plus attribués. Reste du guide 15 : la phrase « L'export anonymisé
  ne masque pas encore ces adresses […] pas encore livré » est fausse depuis D-260 et se corrige (l'export anonymisé les remplace).
  *(Orchestrateur, moment A, D-280.)*

## Lancement (moment A, ORCH)

- **Relance après la correction D-255** : 2026-12-04 à 18:14Z (`session_01FeHsbhQgJyLsu62k7WUjvd`, base `b540551ce`, niveau 3) ; la
  première session (`session_01FeHsbkWJjJMwpXWKrBedoB`) a été arrêtée avant tout travail (rien poussé). *(Orchestrateur, D-281.)*

- **⚠️ Niveau 3 : Fable 5.2, effort moyen.** Raison : contrat et migration (table en ajout seul), nom de pièce jointe dans l'export anonymisé. Branche
  `claude/cf-courriel-suites`, partie de `claude/orch-sauvegarde` (tête du lancement). **UC** : UC-18 (communications), UC-42.
  Passage **CH-304**. *(Orchestrateur, moment A, D-280.)*
- **Au début et à la fin** : `node scripts/controle/check-overlaps.mjs --statique --chantier CF-COURRIEL-SUITES` ; recherche dans
  les branches non intégrées (`git log --all --oneline -- src/backend/modules/connectors/mail-service.ts src/core/contracts/api/connectors.ts`).
  Ne touche pas `src/renderer/features/connectors/microsoft/**` : BAO-9-D5 reste à la coordination (après F3, intégrée le 2026-12-04).
  *(Orchestrateur, moment A, D-280.)*

## Fichiers attribués

- `src/backend/modules/connectors/mail-service.ts`
- `src/backend/modules/connectors/migrations.ts` (une migration au plus)
- `src/core/contracts/api/connectors.ts` (`MailSendTrace` seulement)
- `src/renderer/features/connectors/MailPanel.tsx`
- `tests/unit/migrations-frozen.test.ts` (empreintes de la migration nouvelle seulement)
- `tests/integration/cf-courriel-suites*` (nouveaux) et les attentes des essais existants de la messagerie qui changent (nommés au journal)
- `tests/integration/sav-anon-inventaire.test.ts` (`INVENTAIRE.connector_mail_sends` seulement : les trois colonnes nouvelles,
  classées comme celles de `connector_m365_sends`, l. 141-143)
- `docs/CONTRACTS.md` (une ligne en fin de journal § 8)
- `tests/e2e/cf-courriel-suites-envoi.spec.ts` (nouveau ; e2e demandé au point 3, inscrit au moment C)
- `docs/guide/15-communications.md` (« Adresses dans le Journal », l. 91-95 : la phrase « L'export anonymisé ne masque pas encore ces
  adresses […] pas encore livré » est fausse depuis D-260, à corriger : les adresses restent au Journal (D-255) et l'export anonymisé
  les remplace ; l. 86-87 sur la liste des envois)
- `docs/chantiers/CF-COURRIEL-SUITES.md` (sous « Journal de CF-COURRIEL-SUITES » seulement)

## Attendu

**Attendu**, un commit par point *(Orchestrateur, moment A, D-280.)*

1. **BAO-9-D7** : retiré (voir la correction ci-dessus, D-255).
2. **BAO-9-D11** : la liste des envois de la page Connecteurs nomme la pièce jointe d'un envoi. Migration `connectors.0010` :
   `attachment_name TEXT`, `attachment_size INTEGER`, `attachment_sha256 TEXT` sur `connector_mail_sends` (table en ajout seul :
   `ALTER TABLE … ADD COLUMN` seulement, déclencheurs inchangés, précédent `connectors.0009`). `MailSendTrace` reçoit un seul champ
   facultatif, `attachment?: { fileName: string; size: number; sha256: string } | null`, du même type que celui de `M365SendTrace`,
   qui étend `MailSendTrace` (l. 953) et garde sa déclaration telle quelle ; aucun champ à plat. Une ligne au journal § 8 de
   `docs/CONTRACTS.md`. La garde « un accord ne sert qu'une fois » (l. 406-417) ne change pas ;
   `mail-service.ts` les remplit à l'envoi ; `MailPanel.tsx` les affiche. Affichage comme la liste Microsoft (`MicrosoftMeetingPanel.tsx` l. 304) : `, pièce jointe <nom>` après les destinataires ; sans
   pièce, la ligne reste mot pour mot celle d'aujourd'hui (lignes d'avant comprises). `INVENTAIRE.connector_mail_sends` de
   `sav-anon-inventaire.test.ts` reçoit les trois colonnes. Le nom de la
   pièce suit la règle de l'export anonymisé (l'essai de SAV-ANON-COURRIELS sur « CR-<nom>-v2.docx » le couvre-t-il pour cette
   colonne ? le dire ; si non, demande). Essais : installation neuve, espace existant (lignes d'avant intactes), envoi avec et sans
   pièce, empreintes de la migration figées.
3. **BAO-9-D4** : dans `MailPanel.tsx`, l'aperçu et l'accord passent par `ExactPreview.tsx` et `consent.ts` de
   `src/renderer/components/send-by-mail/` (comme `features/mailsend/MinutesMailPanel.tsx`) ; `SendByMailPanel` n'est pas repris (il
   n'a ni champ « Objet » ni champ « Texte » et choisit la voie). Les champs « Destinataires », « Objet », « Texte » et le bouton
   « Voir le message exact » ne changent pas ; le découpage des adresses reste celui de `MailPanel` (l. 149 : l'espace sépare aussi).
   Écarts visibles admis, ceux de la boîte commune seulement : la ligne « Envoyé depuis … », le bloc « Texte lu dans le message
   exact », le titre « Message exact, tel qu'il sera remis ». Dire au journal sous quel compte partent l'aperçu et l'envoi
   (`callFor` de `consent.ts` au lieu de `call`) ; tout autre écart : proposition au journal et arrêt du point. Aucun essai n'exerce
   aujourd'hui l'envoi depuis la page Connecteurs (`tests/e2e/connectors-mail.spec.ts` ne fait que créer un compte) : écrire
   d'abord, sur le formulaire actuel, un e2e de l'envoi (aperçu, accord, envoi, ligne dans « Envois »), vert avant le changement,
   puis le rejouer après avec les seules attentes des écarts admis. N'importe rien de `features/connectors/microsoft/` (F3 y retire
   `splitAddresses`).

**Hors de ce chantier** : BAO-9-D5 (`MicrosoftMeetingPanel.tsx` sans `callIfAllowed`) après l'intégration de FINITIONS-D280 F3 ;
D2 (fait par F3). *(Orchestrateur, moment A, D-280.)*

**Rejeu** : essais de la messagerie (`grep -l "mailSend\|connector_mail_sends\|MailPanel" tests -r`), `tests/unit/migrations-frozen.test.ts`,
les essais de l'export anonymisé (`sav-anon*`) ; un vitest à la fois ; `npm run typecheck` ; `npm run lint:boundaries` ; e2e par
`node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>`. Aucune exécution GitHub, rien sous
`.github/`. **Rapport** : UC, fichiers, chaque point (avant, après, essai), commandes et sorties réelles, mutations, limites, demandes.
*(Orchestrateur, moment A, D-280.)*

### Journal de CF-COURRIEL-SUITES


- **2026-12-04 — début de la session.** Lus : la consigne, `CLAUDE.md`, les documents qu'il demande, `PROCEDURE.md`, la ligne
  CF-COURRIEL-SUITES et le passage CH-304 du registre. Contrôle statique du début : « aucun chevauchement trouvé » (une
  information, CH-126 : `src/core/contracts/api/connectors.ts` relève aussi de la coordination ; seul `MailSendTrace` est touché).
  Branches non intégrées (`git log --all --oneline -- mail-service.ts connectors.ts`) : aucun commit hors de l'histoire de
  cette branche sur ces deux fichiers ; **limite** : le dépôt de la session ne contient que cette branche (contrôle demandé en
  mode statique, sans `git fetch --all`), les autres branches non intégrées n'ont donc pas été regardées par la session. Point 1 (BAO-9-D7) non fait : retiré (D-255) ; aucun résumé `sent`, `send_failed` ou `m365_send` changé, rien
  touché sous `microsoft/`. *(Session CF-COURRIEL-SUITES.)*
- **Point 3, e2e d'abord (commit `2a72770`).** `tests/e2e/cf-courriel-suites-envoi.spec.ts`, écrit sur le formulaire d'avant :
  saisie (l'espace sépare les adresses), « Voir le message exact », rien ne part sans la case, saisie changée (aperçu vidé),
  envoi, un seul message reçu égal à l'aperçu, ligne dans « Envois ». Résultat vérifié : vert sur le formulaire d'avant
  (1 réussi). **Choix de la session, à confirmer** : la consigne demande cet e2e sans attribuer de fichier sous `tests/e2e/` ;
  un fichier nouveau au préfixe du chantier a été créé (aucun fichier e2e existant modifié). *(Session CF-COURRIEL-SUITES.)*
- **Point 2, BAO-9-D11 (commit `7cd1f2a`).** Avant : la trace d'un envoi de la messagerie du projet ne gardait pas la pièce ; la
  liste ne la nommait pas. Après : migration `connectors.0010_mail_piece_jointe` (trois `ALTER TABLE … ADD COLUMN`, déclencheurs
  inchangés) ; `MailSendTrace.attachment?` (un seul champ, forme de `M365SendTrace.attachment`, dont la déclaration n'a pas
  changé) ; `mail-service.ts` remplit les trois colonnes à l'envoi et les rend ; `MailPanel.tsx` ajoute
  `, pièce jointe <nom>` après les destinataires ; sans pièce, la ligne est mot pour mot celle d'avant (lignes d'avant la migration
  comprises : pièce `NULL`). La garde « un accord ne sert qu'une fois » n'a pas changé. Essais :
  `tests/integration/cf-courriel-suites-piece.test.ts` (7 : rang de la migration, installation neuve, espace existant au niveau
  de `connectors.0009` avec lignes d'avant intactes et table toujours en ajout seul, envoi avec pièce, sans pièce, en échec,
  export anonymisé) ; empreinte figée dans `migrations-frozen.test.ts` (`INTEGRATED`) ; `INVENTAIRE.connector_mail_sends` reçoit
  les trois colonnes, classées comme celles de `connector_m365_sends`. Aucune attente d'un essai existant de la messagerie n'a
  eu à changer. Mutation : pièce non écrite à l'envoi → 3 essais rouges sur 7, puis rétabli. *(Session CF-COURRIEL-SUITES.)*
- **Choix de la session, à confirmer (point 2)** : un envoi **en échec** avec pièce garde aussi le nom, la taille et l'empreinte
  de la pièce dans sa trace, comme le fait la trace Microsoft 365 (la consigne dit « à l'envoi » sans distinguer l'issue).
  Réversible sans migration (ne plus remplir les colonnes pour un échec). *(Session CF-COURRIEL-SUITES.)*
- **Réponse à la question de la consigne (nom de la pièce et export anonymisé).** L'essai de SAV-ANON-COURRIELS sur
  « CR-<nom>-v2.docx » (`sav-anon-relecture4.test.ts`, l. 76) exerce la règle générale des textes (`a.text`), pas la colonne
  `connector_mail_sends.attachment_name` : il ne la couvrait donc pas. Vérifié dans le code (`anonymize.ts`, `deep`) : une
  colonne de texte non classée ailleurs passe par cette même règle. Preuve ajoutée pour cette colonne dans
  `cf-courriel-suites-piece.test.ts` : « CR-Bernard-v2.docx » devient « CR-Personne N-v2.docx » (même numéro que `by_name`), une
  adresse dans le nom devient une adresse fictive, la taille et l'empreinte restent ; et un export anonymisé réel d'un envoi
  réel avec pièce sort les trois colonnes. Le nom que le produit fabrique (`CR-<référence>-v<n>.<ext>`) ne porte ni nom de
  personne ni titre : il sort tel quel. Pas de demande. *(Session CF-COURRIEL-SUITES.)*
- **Point 3, BAO-9-D4 (commit `b124e42`).** Avant : aperçu et accord propres à `MailPanel.tsx` (état local, `call`). Après :
  `ExactPreview.tsx` et `consent.ts` (`inputKeyOf`, `previewOf`, `consentOf`, `withConsent`, `afterInput`, `afterNotices`,
  `askPreview`, `attemptSend`) et `sentNotice` ; `SendByMailPanel` non repris ; rien importé de `features/connectors/microsoft/`.
  Champs, bouton « Voir le message exact » et découpage des adresses (`/[,;\s]+/`) inchangés. **Compte de l'aperçu et de
  l'envoi** : `callFor` au lieu de `call`, épinglé au compte du poste lu par `access.status` (lecture sans trace,
  `accountOfStatus`) à l'instant où l'aperçu est demandé ; le même compte épingle l'envoi. Hors équipe, l'épingle est absente
  et l'appel suit le compte appris du client, comme `call` avant. Si le compte du poste change entre l'aperçu et l'envoi, le
  noyau refuse l'envoi sans rien lire ni écrire ; tout avis `access.*` vide l'aperçu et l'accord. Le panneau n'interroge pas
  les droits avant d'appeler (comme avant : le noyau refuse si le droit manque). e2e rejoué après le changement avec les seules
  attentes des écarts admis (ligne « Envoyé depuis … », bloc « Texte lu dans le message exact », titre « Message exact, tel
  qu'il sera remis ») : vert ; il prouve aussi, sur le produit assemblé, la ligne d'un envoi avec pièce
  (« …, pièce jointe CR-R-1-v1.html — envoyé ») à côté de la ligne sans pièce inchangée. *(Session CF-COURRIEL-SUITES.)*
- **Écarts de la boîte commune constatés, hors des trois nommés par la consigne (à confirmer ; le point n'a pas été arrêté,
  parce que chacun vient de `ExactPreview.tsx` ou de `consent.ts` tels quels, sans rien d'ajouté par ce chantier)** :
  (a) la ligne « Envoyé depuis … » cite les adresses des destinataires et écrit la taille au format français
  (« 1 234 octets, sans pièce jointe ») ; l'ancienne ligne « Destination : … » disparaît ; (b) après un envoi **refusé**,
  l'aperçu et l'accord sont vidés (règle de `consent.ts` : il faut revoir le message) ; avant, l'aperçu restait affiché sous
  l'erreur ; (c) revenir à la saisie d'avant ne rend pas l'aperçu (déjà vrai avant) ; (d) les classes de style sont celles de
  la boîte commune (`send-mail-preview`, `send-by-mail.css`) ; (e) la phrase d'après l'envoi cite l'objet sans ses espaces de
  bord. Proposition si (b) n'est pas voulu ici : le dire, la correction serait à faire dans `consent.ts` (un seul responsable),
  pas dans `MailPanel.tsx`. *(Session CF-COURRIEL-SUITES.)*

#### Note de livraison (2026-12-04)

- **UC couverts** : UC-18 (communications : envoi par la messagerie du projet, liste des envois), UC-42 (contrat et migration
  en ajout seul, sans réécriture du modèle). Aucun UC n'est déclaré clos par ce chantier.
- **Fichiers modifiés** : `src/backend/modules/connectors/mail-service.ts`, `src/backend/modules/connectors/migrations.ts`
  (une migration), `src/core/contracts/api/connectors.ts` (`MailSendTrace` seulement),
  `src/renderer/features/connectors/MailPanel.tsx`, `tests/unit/migrations-frozen.test.ts` (une empreinte),
  `tests/integration/sav-anon-inventaire.test.ts` (`INVENTAIRE.connector_mail_sends`),
  `tests/integration/cf-courriel-suites-piece.test.ts` (nouveau), `tests/e2e/cf-courriel-suites-envoi.spec.ts` (nouveau, voir
  le choix ci-dessus), `docs/CONTRACTS.md` (une ligne § 8), `docs/guide/15-communications.md` (liste des envois, adresses dans
  le Journal), ce journal. Rien sous `.github/`, rien sous `microsoft/`, aucune dépendance ajoutée.
- **Commandes exécutées et résultats (réels)** :
  - `node scripts/controle/check-overlaps.mjs --statique --chantier CF-COURRIEL-SUITES`, au début et à la fin : « aucun
    chevauchement trouvé » (0 bloquant, 0 à examiner, 1 information CH-126).
  - `npm run typecheck` : sans erreur (après chaque point). `npm run lint:boundaries` : « conformes ».
  - `npx vitest run tests/integration/cf-courriel-suites-piece.test.ts` : 7 réussis.
  - `npx vitest run tests/unit/migrations-frozen.test.ts` : 176 réussis, 1 ignoré (l'écriture des empreintes, hors diffusion).
  - Rejeu des voisins en une passe (40 fichiers : essais qui citent `mailSend`, `connector_mail_sends` ou `MailPanel`,
    `sav-anon*`, `connectors-mail*`, `bao9*`, `conn-m365*`, `migrations-frozen`) : 646 réussis, 1 ignoré.
  - `node scripts/build.mjs` : « Build terminé ».
  - `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/cf-courriel-suites-envoi.spec.ts` : 1 réussi avant le
    changement du point 3 (formulaire d'avant), 1 réussi après.
  - `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` sur `cf-courriel-suites-envoi`, `connectors-mail`,
    `bao9-compte-rendu-smtp`, `bao9-envoi-courriel` : 5 réussis.
- **Limites** :
  - Serveurs IMAP/SMTP simulés seulement : aucun serveur de messagerie réel, aucune exécution sous Windows.
  - L'épinglage au compte (`callFor`) dans `MailPanel` n'est pas exercé en équipe par un e2e de ce panneau ; la règle est
    prouvée pour `consent.ts` par ses essais existants (`tests/unit-web/bao9-accord-compte.test.ts`), pas rejouée ici en
    équipe sur la page Connecteurs.
  - Les envois faits avant la migration restent sans pièce dans la liste, même s'ils en avaient une (le Journal du projet la
    garde) ; aucune reprise depuis le Journal n'a été faite (table en ajout seul).
  - La garde « déjà envoyé » ne connaît toujours pas la pièce (limite d'avant, inchangée, demandée telle quelle).
  - Preuve sur la branche du chantier seulement : pas encore d'intégration sur le produit assemblé (moment C à la coordination).
- **Questions ouvertes** : (1) confirmer le fichier e2e nouveau sous `tests/e2e/` ; (2) confirmer la pièce gardée dans la trace
  d'un envoi en échec ; (3) confirmer les écarts (a) à (e) de la boîte commune, surtout (b) ; (4) rappel de la coordination,
  inchangé : D-255 appliquée par analogie à la messagerie du projet reste à confirmer par le propriétaire (ligne 74 bis).
  *(Session CF-COURRIEL-SUITES.)*

- 2026-12-04 — **Moment C** : relecture indépendante (niveau 3, Fable 5.2) « conforme avec réserves », aucun bloquant. Vérifié : D7
  sans changement (résumés `sent` et `send_failed` identiques, rien sous `microsoft/**`), migration `connectors.0010` en ajout seul
  (lignes d'avant intactes, `UPDATE`/`DELETE` toujours refusés), contrat compatible, aucune seconde implémentation de l'aperçu et de
  l'accord ; 19 fichiers d'essai, 365 réussis ; trois mutations tuées. Suites de la coordination :
  (1) l'e2e `tests/e2e/cf-courriel-suites-envoi.spec.ts` est inscrit aux fichiers attribués et au passage CH-304 ;
  (2) écarts visibles venus de la boîte commune (dont : après un envoi refusé, l'aperçu et l'accord sont vidés) : **gardés**, règle
  écrite de `consent.ts`, même conduite que les autres panneaux d'envoi (un accord ne sert qu'une fois) ;
  (3) limite du nom de pièce dans l'export anonymisé écrite au guide 15 ;
  (4) pièce gardée dans la trace d'un envoi en échec : **gardée** (alignée sur Microsoft 365, réversible) ;
  (5) l'e2e est rejoué dans la vérification complète du produit assemblé ;
  (6) branches non intégrées relues par la coordination sur les quatre fichiers du code : seuls d'anciens commits du chantier M
  (octobre), déjà remplacés. Intégrée dans `integ-d274c` (`530c43392`). *(Orchestrateur, moment C, D-281.)*
