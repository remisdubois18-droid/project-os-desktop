# CF-COURRIEL-SUITES — Messagerie du projet : adresses retirées du Journal, pièce nommée dans la liste des envois, boîte commune

- Chantier inscrit le 2026-12-04 par la coordination (D-280, « lance tout ceux que tu peux ») ; restes BAO-9 D4, D7, D11 portés à la
  zone des connecteurs (CF : session de domaine sans activité depuis le 2026-10-25, passage accordé) ; consigne relue au moment A ;
  passage CH-304. *(Orchestrateur, moment A, D-280.)*
- Relecture indépendante du moment A (niveau 3, Fable 5.2) : « prête avec corrections » ; sept corrections reprises (résumé
  `send_failed` qui peut nommer un destinataire, essais de l'export anonymisé, forme du contrat, affichage, D4 par `ExactPreview` et
  `consent`, voie Outlook incluse au plus prudent, guide). *(Orchestrateur, moment A, D-280.)*

## Lancement (moment A, ORCH)

- **⚠️ Niveau 3 : Fable 5.2, effort moyen.** Raison : données personnelles (adresses au Journal), contrat et migration. Branche
  `claude/cf-courriel-suites`, partie de `claude/orch-sauvegarde` (tête du lancement). **UC** : UC-18 (communications), UC-42.
  Passage **CH-304**. *(Orchestrateur, moment A, D-280.)*
- **Au début et à la fin** : `node scripts/controle/check-overlaps.mjs --statique --chantier CF-COURRIEL-SUITES` ; recherche dans
  les branches non intégrées (`git log --all --oneline -- src/backend/modules/connectors/mail-service.ts src/core/contracts/api/connectors.ts`).
  Ne touche pas `src/renderer/features/connectors/microsoft/**` (tranche FINITIONS-D280 F3, non encore intégrée) : BAO-9-D5 attend.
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
- `tests/integration/sav-anon-courriels.test.ts` (l. 77-78, 155, 163, 189 seulement) et `tests/integration/bao9-piece-smtp.test.ts`
  (l. 157 seulement)
- `src/backend/modules/connectors/microsoft/service.ts` (l. 983-990 seulement : résumé de l'événement `m365_send`)
- `docs/CONTRACTS.md` (une ligne en fin de journal § 8)
- `docs/guide/15-communications.md` (« Adresses dans le Journal », l. 91-95 : la phrase « L'export anonymisé ne masque pas encore ces
  adresses […] pas encore livré » est fausse depuis D-260, à corriger ; dire que les événements d'avant gardent leurs adresses et
  que l'export anonymisé les remplace ; la voie Outlook ; l. 86-87 sur la liste des envois)
- `docs/chantiers/CF-COURRIEL-SUITES.md` (sous « Journal de CF-COURRIEL-SUITES » seulement)

## Attendu

**Attendu**, un commit par point *(Orchestrateur, moment A, D-280.)*

1. **BAO-9-D7 (données personnelles ; décision de la coordination, au plus prudent)** : le résumé de l'événement `sent` de la
   messagerie (`mail-service.ts` l. 432, `mail.to.join(', ')`) ne contient plus les adresses ; texte exact : `Message « <objet> »
   envoyé à <N destinataire(s)> par <hôte> (accord explicite ; texte non conservé)`, avec `plural(mail.to.length, 'destinataire',
   'destinataires')`. Le résumé `send_failed` (l. 426) ne reprend plus la cause, qui peut nommer un destinataire refusé
   (`mail-wire.ts` l. 699, « Destinataire « adresse » : refusé… ») ; texte exact : `Envoi « <objet> » à <N destinataire(s)> : échec
   (cause gardée dans la liste des envois du compte)`. La cause reste dans `connector_mail_sends.error`, inchangée. **Voie Outlook,
   même règle** (décision de la coordination, au plus prudent) : le résumé de l'événement `m365_send` (`microsoft/service.ts`
   l. 983-990, courriel et invitation) ne cite plus les destinataires ni l'adresse du compte (`depuis ${r.username}`) : il dit le
   nombre de destinataires et le **libellé** du compte ; attentes de `sav-anon-courriels.test.ts` l. 77-78 changées. Aucune adresse
   ne reste dans les champs de ces événements inscrits au Journal (`changes`, `data`) : les lire et le dire. Les événements **déjà
   inscrits** ne sont pas réécrits (le Journal est en ajout seul) : limite au guide. L'export anonymisé couvre déjà les anciens
   résumés (`src/backend/modules/backup/anonymize.ts`, `ADDRESS_LIST_COLUMNS` ; essai `tests/integration/sav-anon-courriels.test.ts`,
   bloc « connector_mail_sends : destinataires de la messagerie (R2, R3, R3 ter) »). Ses attentes l. 155, 163 et 189 et celle de
   `tests/integration/bao9-piece-smtp.test.ts` l. 157 changent : passage accordé sur ces lignes seulement. La couverture des
   événements déjà inscrits ne doit pas disparaître : un essai nouveau (`tests/integration/cf-courriel-suites*`) inscrit un
   événement `sent` à l'ancienne forme (adresses dans le résumé) et prouve que l'export anonymisé les remplace. Essai rouge d'abord.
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

