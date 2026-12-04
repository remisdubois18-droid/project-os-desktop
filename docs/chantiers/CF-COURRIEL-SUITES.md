# CF-COURRIEL-SUITES — Messagerie du projet : adresses retirées du Journal, pièce nommée dans la liste des envois, boîte commune

- Chantier inscrit le 2026-12-04 par la coordination (D-280, « lance tout ceux que tu peux ») ; restes BAO-9 D4, D7, D11 portés à la
  zone des connecteurs (CF : session de domaine sans activité depuis le 2026-10-25, passage accordé) ; consigne relue au moment A ;
  passage CH-304. *(Orchestrateur, moment A, D-280.)*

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
- `docs/guide/15-communications.md` (« Adresses dans le Journal » et la liste des envois)
- `docs/chantiers/CF-COURRIEL-SUITES.md` (sous « Journal de CF-COURRIEL-SUITES » seulement)

## Attendu

**Attendu**, un commit par point *(Orchestrateur, moment A, D-280.)*

1. **BAO-9-D7 (données personnelles ; décision de la coordination, au plus prudent)** : le résumé de l'événement `sent` de la
   messagerie (`mail-service.ts` vers l. 389, `mail.to.join(', ')`) ne contient plus les adresses : il dit le nombre de
   destinataires, comme `send_failed` (l. ~426, `plural(mail.to.length, 'destinataire', 'destinataires')`). Aucune adresse ne
   reste dans les champs de l'événement inscrits au Journal (`changes`, `data`) : les lire et le dire. Les événements **déjà
   inscrits** ne sont pas réécrits (le Journal est en ajout seul) : limite au guide. Vérifier que l'export anonymisé couvre les
   anciens résumés (SAV-ANON-COURRIELS, règle R2 : essai existant nommé ; sinon demande à la coordination). Essai rouge d'abord.
2. **BAO-9-D11** : la liste des envois de la page Connecteurs nomme la pièce jointe d'un envoi. Une migration ajoute à
   `connector_mail_sends` les colonnes de la pièce sur le modèle de `connector_m365_sends` (les lire et reprendre les mêmes noms et
   types ; table en ajout seul : `ALTER TABLE … ADD COLUMN` seulement, déclencheurs inchangés) ; `MailSendTrace` reçoit les champs
   facultatifs correspondants (un seul titulaire du contrat : cette tranche, passage accordé ; `M365SendTrace` inchangé) ;
   `mail-service.ts` les remplit à l'envoi ; `MailPanel.tsx` les affiche. Les lignes d'avant restent sans pièce (« — »). Le nom de la
   pièce suit la règle de l'export anonymisé (l'essai de SAV-ANON-COURRIELS sur « CR-<nom>-v2.docx » le couvre-t-il pour cette
   colonne ? le dire ; si non, demande). Essais : installation neuve, espace existant (lignes d'avant intactes), envoi avec et sans
   pièce, empreintes de la migration figées.
3. **BAO-9-D4** : `MailPanel.tsx` reprend la boîte commune d'aperçu et d'accord `src/renderer/components/send-by-mail/` au lieu de
   son propre formulaire, **sans changer ce que voit la personne** au-delà de ce que la boîte commune montre déjà ailleurs ; si un
   écart visible est inévitable (texte, ordre, bouton), proposition au journal et arrêt du point. Essais d'écran existants verts ;
   un e2e de l'envoi depuis la page Connecteurs rejoué.

**Hors de ce chantier** : BAO-9-D5 (`MicrosoftMeetingPanel.tsx` sans `callIfAllowed`) après l'intégration de FINITIONS-D280 F3 ;
D2 (fait par F3). *(Orchestrateur, moment A, D-280.)*

**Rejeu** : essais de la messagerie (`grep -l "mailSend\|connector_mail_sends\|MailPanel" tests -r`), `tests/unit/migrations-frozen.test.ts`,
les essais de l'export anonymisé (`sav-anon*`) ; un vitest à la fois ; `npm run typecheck` ; `npm run lint:boundaries` ; e2e par
`node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>`. Aucune exécution GitHub, rien sous
`.github/`. **Rapport** : UC, fichiers, chaque point (avant, après, essai), commandes et sorties réelles, mutations, limites, demandes.
*(Orchestrateur, moment A, D-280.)*

### Journal de CF-COURRIEL-SUITES

