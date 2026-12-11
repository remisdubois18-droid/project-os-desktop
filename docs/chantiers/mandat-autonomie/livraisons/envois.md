# Livraison envois — envois de la réunion et relais SMTP d'envoi seul (mandat D-288, vague 10, CH-383)

- Branche `claude/project-thread-uevsfu` (branche désignée par la session, COMMUN § 6), base `d72e199c8efedb4f510ef0b6247fe6b9265a2842`
  (`claude/mandat-autonomie-cp`). Consigne `docs/chantiers/mandat-autonomie/consignes/envois.md`.
- Lignes du registre : **L2bis-E7** (liste unique des envois de la réunion), **L2bis-E5** (variante sans donnée personnelle nouvelle :
  reprendre les destinataires d'un envoi précédent), **L2bis-A7** (relais SMTP d'envoi seul, `AUTH LOGIN`). Décision D-306 (voie SMTP,
  serveurs simulés).
- Données fictives dans tous les essais (Claire, Marie Martin).
- Statut : **livré sur la branche (relance 1 faite), en attente de cinq passages de la coordination** (empreinte de migration,
  essais d'autres chantiers, inventaire de l'anonymisation, ligne de `docs/CONTRACTS.md` ; voir plus bas). « Terminé » attend ces passages, l'intégration et la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

- Dans l'écran d'une réunion, Claire voit en une seule liste (bloc **Envois**) tous ses envois rattachés à la réunion, par la messagerie
  du projet comme par Outlook : date, voie, objet, destinataires, version du compte rendu envoyée, issue. D'un clic (**Reprendre ces
  destinataires**), elle recopie les destinataires d'un envoi dans les formulaires d'envoi ouverts de la réunion.
- Dans la page Connecteurs, elle relie une messagerie **d'envoi seul** (relais SMTP de l'organisation, sans boîte à lire), même si le
  relais n'offre que `AUTH LOGIN`, ou sans identifiant pour un relais ouvert à son poste. Les refus sont nommés : certificat non reconnu,
  identifiant ou mot de passe refusé, relais refusé.

## Lignes couvertes et preuves

| Ligne | Preuve | Essai |
|---|---|---|
| E7 : trace SMTP rattachée à la réunion (réussi, échec, avec ou sans pièce ; `null` sans réunion) | intégration | `tests/integration/mandat-envois-reunion.test.ts` |
| E7 : l'accord couvre la réunion rattachée ; Journal de l'envoi avec la réunion | intégration | idem |
| E7 : liste unique (SMTP et Outlook), filtre, ordre, version lue dans le nom de la pièce, issue lisible | unitaire | `tests/unit/mandat-envois-liste.test.ts` |
| E7 : rendu du bloc, lectures sans trace, panneau Outlook sans liste propre | unit-web | `tests/unit-web/mandat-envois-bloc.test.ts` |
| E7 : envoi Outlook visible dans le bloc | e2e (vérifié par une modification locale non commitée de `conn-m365-ecrans.spec.ts` l. 227, voir passages) | `tests/e2e/conn-m365-ecrans.spec.ts` |
| E5 : reprise des destinataires vers les seuls formulaires de la réunion | unit-web, e2e | `mandat-envois-bloc`, `tests/e2e/mandat-envois.spec.ts` |
| A7 : compte sans IMAP, test du seul relais, lecture et proposition refusées | intégration | `tests/integration/mandat-envois-smtp-seul.test.ts` |
| A7 : `AUTH LOGIN` seul, `AUTH PLAIN` gardé quand annoncé, aucun mécanisme connu refusé, relais ouvert sans mot de passe | intégration | idem |
| A7 : refus nommés (535, relais 5.7.1, certificat, coupure), adresse « relais@ » non mal nommée, forme base64 masquée | intégration | idem |
| Geste complet : création à l'écran, test, envoi du CR, liste, panne « relais refusé », reprise | e2e | `tests/e2e/mandat-envois.spec.ts` |

Non couvert : accès limité (V1 sans comptes, D-291 Q25 ; les lectures passent par `callIfAllowed`, aucun refus inscrit) ; relais réel,
Exchange, Microsoft 365 réel (Q12).

## Changements visibles

- Écran de la réunion : bloc **Envois (n)** sous les panneaux d'envoi, rendu seulement s'il y a un envoi rattaché.
- Panneau **Outlook** de la réunion : sa liste « Envois pour cette réunion » est retirée (remplacée par le bloc commun).
- Page Connecteurs, Messagerie : case **Envoi seul (relais de l'organisation, sans boîte à lire)** ; fiche « envoi seul par … ; aucune
  boîte lue » ; badge **Sans identification** pour un relais ouvert ; **Lire les derniers messages** absent d'un compte d'envoi seul.
- Messages d'erreur SMTP : « … Identifiant ou mot de passe refusé : vérifiez-les … » ajouté au refus 535 ; « relais refusé … demandez au
  service informatique … » sur un refus de relais à `RCPT TO`. Le début des messages d'avant est inchangé.
- Comptes existants (avec IMAP) : comportement inchangé ; mot de passe lié à la même origine et au même identifiant qu'avant.

## Contrat et migration

- `src/core/contracts/api/connectors.ts` :
  - ajout `MailSendTrace.meetingId?: string | null` ;
  - `connectors.mailCreate.imap` devient facultatif (absent = envoi seul) ; élargissement compatible ;
  - **`MailAccount.imap` devient `… | null`** : ce n'est pas un pur ajout (un lecteur de `a.imap.host` doit tester `null`). Tous les
    lecteurs du dépôt sont dans mes fichiers et sont mis à jour (`MailPanel.tsx`, `mail-service.ts`). Choix fait selon la consigne du
    propriétaire (« rien n'est figé, la solution la plus propre ») plutôt qu'un champ `sendOnly` à côté d'une boîte fictive ; à valider.
  - Ligne proposée pour `docs/CONTRACTS.md` § 8 : « Mandat D-288, tranche envois (CH-383) : `MailSendTrace.meetingId` (réunion de l'envoi,
    `null` sans réunion) ; `connectors.mailCreate.imap` facultatif et `MailAccount.imap` nullable (messagerie d'envoi seul). »
- Migration **`connectors.0011_mail_envoi_reunion`** (ajout seul : colonne `meeting_id` et index sur `connector_mail_sends`). Empreintes
  pour `tests/unit/migrations-frozen.test.ts` (liste `INTEGRATED`, et lectures et sources si la coordination les tient) :
  - SQL : `7008cdee79372464d800ff730044f43b559237a0db38c2e3fc1d737a61ddc50c` (lectures comprises : la même) ;
  - texte de la migration : `175732c75e3db71d4608d3ad4f80122c0f5b47533ef531cce830414db00f068d`.
- Envoi seul : aucune migration ; la colonne `imap` (NOT NULL) garde la valeur JSON `null`. L'export anonymisé ignore déjà une colonne
  JSON nulle (`anonymize.ts`, `JSON_IDENTIFIER_COLUMNS`).

## Fichiers modifiés

- Contrat et noyau : `src/core/contracts/api/connectors.ts`, `src/core/connectors/send-choice.ts`.
- Partie locale : `src/backend/modules/connectors/mail-service.ts`, `mail-wire.ts`, `migrations.ts`.
- Écrans : `src/renderer/features/meetings/MeetingView.tsx` (insertion du bloc seulement), `src/renderer/features/mailsend/MinutesMailPanel.tsx`,
  `src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx`, `src/renderer/features/connectors/MailPanel.tsx`,
  nouveaux `src/renderer/components/send-by-mail/MeetingSends.tsx` et `recipients-reuse.ts`.
- Guide : `docs/guide/12-connecteurs-assistants.md`.
- Essais neufs : `tests/helpers/simulated/mandat-envois-relais.ts`, `tests/integration/mandat-envois-reunion.test.ts`,
  `tests/integration/mandat-envois-smtp-seul.test.ts`, `tests/unit/mandat-envois-liste.test.ts`, `tests/unit-web/mandat-envois-bloc.test.ts`,
  `tests/e2e/mandat-envois.spec.ts`.
- `ConnectionForm.tsx` : attribué, non modifié (la messagerie se crée dans `MailPanel.tsx`). Aucune feuille `.css` touchée.

## Commandes exécutées et résultats

Préparation selon COMMUN § 6 : toutes les étapes réussies (historique complet, `990da057` présent ; Electron ; Access ; Rust 1.90.0,
lecteur ONE natif et wasm ; bubblewrap ; `node scripts/build.mjs`).

- Essais rouges sur la base (fichiers d'essai seuls) : 18 rouges sur 19 (le 19e, réunion d'un autre projet refusée, existait déjà).
- `npx vitest run` des quatre fichiers vitest de la tranche : 28 verts (5 + 6 + 12 + 5) ; e2e `mandat-envois` : 1 vert.
- `npx vitest run tests/unit/` : 11 804 verts, 3 rouges, 49 sautés (805 fichiers) :
  - `migrations-frozen` (complétude) : attendu, passage 1 ;
  - `onglets-projet-garde` : **préexistant**, rouge aussi sur la base (vérifié dans un arbre de la base) — `tests/e2e/mandat-atelier-exigence.spec.ts:106` ;
  - `ui-plural-unique` : rouge sur une première version (`reuse(s)` dans mon code), corrigé, rejoué vert.
- `npx vitest run tests/unit-web/` : 5 415 verts, 1 rouge (`restes-d281-panneau-m365`, passage 3).
- Intégration voisine (44 fichiers `connectors*`, `cf-*`, `mail*`, `bao9*`, `minutes*`, `mandat-envois*`) : 547 verts, 2 rouges dans
  `cf-courriel-suites-piece.test.ts` (passage 2).
- `npm run typecheck`, `npm run lint:boundaries` (conformes), `npm run lint:overlaps` (aucun chevauchement) : verts.
- e2e (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichier> --trace off`), l'un après l'autre :
  `mandat-envois` vert ; `connectors-mail`, `bao9-compte-rendu-smtp`, `bao9-envoi-courriel` (2) verts ; `conn-m365-ecrans` : 1 rouge
  (l. 227, liste déplacée, passage 3), vert avec la ligne remplacée localement (modification non commitée).

## Mutations (une à la fois, puis restauration)

| # | Mutation | Essai rougi |
|---|---|---|
| M1 | toujours `AUTH PLAIN` | smtp-seul : 6 rouges |
| M2 | `meeting_id` toujours `NULL` | reunion : 3 rouges |
| M3 | liste sans filtre de réunion | liste : 1 rouge |
| M4 | relais jamais nommé | smtp-seul : 1 rouge |
| M5 | utilisable seulement avec mot de passe | liste : 1 rouge |
| M6 | reprise vers les formulaires de toutes les réunions | bloc : 1 rouge |
| M7 | compte sans IMAP ni SMTP accepté | smtp-seul : 1 rouge |
| M8 | lecture d'un compte d'envoi seul sans garde | smtp-seul : 1 rouge |
| M9 | forme `AUTH LOGIN` non masquée | smtp-seul : 1 rouge (après correction du relais simulé, voir relecture) |
| M10 | « relais » cherché dans tout le message | smtp-seul : 1 rouge |
| M11 | accord sans la réunion (envoi sans pièce) | reunion : 1 rouge |

## Commits

- `7e4369ac469529af08d1d8fa4b70c80d5211e74c` — noyau, partie locale, contrat, migration, essais d'intégration et unitaires.
- `288ae57500f5370a68f88a5bde6f9670ccaab08f` — écrans, essais d'écran et e2e, guide 12.
- `68d0f0b6918759dd361013b729f6dd5a0546faaa` — corrections après relecture.
- Le commit de cette note suit.

Le découpage en deux étapes suit les couches (partie locale puis écrans) plutôt que les deux gestes, qui partagent `mail-service.ts`.

## Relecture indépendante (agent en lecture seule, sans mes conclusions)

Retenu et corrigé : fichier parasite `MailPanel.tsx.orig` commité par erreur (retiré) ; version lue aussi dans le nom avec un modèle ;
`mailNeedsSecret` en seule copie dans le service ; relais cherché dans la seule réponse du serveur ; « identifiant ou mot de passe
refusé » limité au 535 ; Journal avec la réunion même sans pièce ; reprise aussi dans l'invitation Outlook ; essais ajoutés (masquage de
la forme base64 avec un serveur bavard, accord couvrant la réunion, adresse « relais@ »). Le premier essai de masquage restait vert sous
mutation parce que l'identifiant du relais simulé alignait le mot de passe dans la forme `AUTH PLAIN` ; identifiant changé, M9 rougit.

Non retenu, avec raison :
- `MailAccount.imap` nullable : gardé, présenté plus haut à la validation de la coordination.
- Version stockée à part dans la trace : la trace Outlook (module non attribué) n'a que le nom de la pièce ; une lecture unique du nom,
  documentée, sert les deux voies. Limite : une référence qui contient elle-même `-v<n>-` serait mal lue dans un nom avec modèle
  (aujourd'hui seul l'export simple se joint).
- Liste Outlook relue par l'avis `m365_send` : l'e2e `conn-m365-ecrans` (ligne remplacée localement) montre l'envoi Outlook dans le bloc.

## Relance 1 (moment C de la coordination)

- **STARTTLS (port 587).** Le relais simulé sait maintenant n'annoncer `STARTTLS` qu'en clair, puis `AUTH LOGIN` seulement après le
  passage en TLS (`AUTH` en clair refusé en 538). Essai `mandat-envois-smtp-seul` : test et envoi aboutis, `AUTH LOGIN` après
  `STARTTLS` ; le certificat d'essai est déclaré autorité reconnue le temps de ce seul bloc (`setDefaultCACertificates`, rétabli après),
  comme le prévoit le LISEZMOI du dossier `tls`. Mutation témoin « ne pas relire la présentation (EHLO) après TLS » : rouge, séparément
  pour l'envoi (`smtpSend`) et pour le test (`smtpProbe`).
- **Mot de passe masqué pour un relais ouvert.** Page Connecteurs : le champ **Mot de passe (d'application)** et **Enregistrer dans le
  coffre** ne paraissent pas quand le compte n'en a pas besoin (`mailNeedsSecret`). e2e `mandat-envois` : relais ouvert créé, badge
  « Sans identification », aucun champ de mot de passe, test « sans identification » ; mutation (champ toujours montré) : e2e rouge.
- Commandes : `mandat-envois-smtp-seul` 13 sur 13 ; six fichiers voisins (dont `connectors-mail`, `ui-plural-unique`) 71 sur 71 ;
  `npm run typecheck` et `npm run lint:boundaries` verts ; e2e `mandat-envois` vert.

## Choix de la session, à confirmer

1. Un envoi fait avant cette version par la messagerie du projet n'a pas de réunion et n'apparaît pas dans le bloc (aucune déduction
   depuis le Journal).
2. La reprise remplit tous les formulaires d'envoi ouverts de la réunion (messagerie du projet, courriel et invitation Outlook) ; la
   personne choisit ensuite lequel envoyer.
3. Sans mécanisme `AUTH` annoncé, `AUTH PLAIN` est tenté comme avant ; avec une annonce sans PLAIN ni LOGIN, refus nommé.
4. Le panneau Outlook perd sa liste propre (liste unique demandée par E7).

## Passages demandés à la coordination

1. `tests/unit/migrations-frozen.test.ts`, liste `INTEGRATED` : ajouter `'connectors.0011_mail_envoi_reunion': '7008cdee79372464d800ff730044f43b559237a0db38c2e3fc1d737a61ddc50c'`
   (et, si tenues, lectures : même valeur ; sources : `175732c75e3db71d4608d3ad4f80122c0f5b47533ef531cce830414db00f068d`). Raison : migration nouvelle.
2. `tests/integration/cf-courriel-suites-piece.test.ts` : l. 57, `connectorIds.slice(8)` attend 0010 en dernière migration → écrire
   `connectorIds.slice(8, 10)` ; l. 89, ajouter `meeting_id: null` aux lignes attendues après migration. Raison : colonne ajoutée par 0011.
3. Liste Outlook déplacée dans le bloc « Envois » :
   - `tests/e2e/conn-m365-ecrans.spec.ts` l. 227 : remplacer par
     `await expect(page.locator('[data-meeting-sends] [data-send-route="outlook"]').first()).toContainText('Compte rendu envoyé : version 1 (CR-R-1-v1.docx)');`
     (vérifié vert localement) ;
   - `tests/unit-web/restes-d281-panneau-m365.test.ts` l. 113 à 115 (témoin positif) : le panneau ne lit plus `connectors.m365Sends` ;
     retirer `sends` de la déstructuration et l'attente `sends.map(…)`, ou faire porter le témoin sur `loadMeetingSends` du bloc
     (`components/send-by-mail/MeetingSends.tsx`), qui lit les envois par `callIfAllowed`. Deuxième option retenue par la coordination
     (moment C) ; changement exact, joué vert localement (2 sur 2) puis retiré de ma branche :

```diff
diff --git a/tests/unit-web/restes-d281-panneau-m365.test.ts b/tests/unit-web/restes-d281-panneau-m365.test.ts
index c4cc5772f..f3a3ae345 100644
--- a/tests/unit-web/restes-d281-panneau-m365.test.ts
+++ b/tests/unit-web/restes-d281-panneau-m365.test.ts
@@ -43,6 +43,7 @@ vi.mock('../../src/renderer/api/hooks', async (importOriginal) => ({
   },
 }));
 const { MicrosoftMeetingPanel } = await import('../../src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel');
+const { loadMeetingSends } = await import('../../src/renderer/components/send-by-mail/MeetingSends');
 
 let sim: Sim;
 let env: TestEnv;
@@ -105,14 +106,19 @@ describe('panneau Microsoft 365 de la réunion — lectures facultatives', () =>
     const pending = await app.call('connectors.m365Connect', { id: a.id });
     expect((await sim.approve(pending.pending!.authorizationUrl)).status).toBe(200);
     for (let i = 0; i < 200 && (await app.call('connectors.m365Accounts')).find((x) => x.id === a.id)!.state === 'pending'; i++) await new Promise((r) => setTimeout(r, 10));
-    const mail = { id: a.id, projectId, to: ['alice@exemple.test'], subject: 'Point du projet', body: 'Bonjour.' };
+    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-12-15' })).meeting.id;
+    const mail = { id: a.id, projectId, meetingId, to: ['alice@exemple.test'], subject: 'Point du projet', body: 'Bonjour.' };
     const preview = await app.call('connectors.m365MailPreview', mail);
     await app.call('connectors.m365MailSend', { ...mail, fingerprint: preview.fingerprint, consent: true });
     const out = await openPanel();
     expect(out.refusals).toBe(0);
-    const [accounts, sends] = out.reads as [Array<{ mine: boolean; state: string }>, Array<{ kind: string }>];
+    const [accounts] = out.reads as [Array<{ mine: boolean; state: string }>];
     expect(accounts.some((x) => x.mine && x.state === 'connected')).toBe(true);
-    expect(sends.map((s) => s.kind)).toContain('mail');
+    // Mandat D-288, tranche envois : les envois de la réunion sont lus par le bloc « Envois » (lecture sans trace), plus par le panneau.
+    const before = denials();
+    const sends = await loadMeetingSends(projectId, meetingId);
+    expect(denials() - before).toBe(0);
+    expect(sends.map((s) => [s.route, s.kind, s.subject])).toEqual([['outlook', 'mail', 'Point du projet']]);
     expect(out.markup).toContain('data-m365-meeting="reunion-1"');
   });
 });
```

4. `docs/CONTRACTS.md` § 8 : ligne proposée plus haut.
5. `tests/integration/sav-anon-inventaire.test.ts` (relevé par la relecture de la coordination) : classer la colonne nouvelle
   `connector_mail_sends.meeting_id` comme identifiant (`meeting_id: ID`). Raison : colonne ajoutée par `connectors.0011`.

## Phrases du guide pour la coordination

- Guide `docs/guide/15-communications.md`, paragraphe sur la trace d'un envoi (« … La liste des envois de la messagerie du projet (page
  « Connecteurs », « Envois ») nomme la pièce jointe … »), ajouter à la fin : « Un envoi rattaché à une réunion (compte rendu joint)
  paraît aussi dans le bloc **Envois** de l'écran de cette réunion, avec ceux faits par Outlook. »

## Questions pour le propriétaire

Aucune nouvelle. La variante E5 « adresse sur la fiche d'une personne » reste hors de cette tranche (aucune adresse nouvelle stockée).

## Limites

- Q12 : aucun relais SMTP réel, aucun Exchange ni Microsoft 365 réel, aucun poste Windows joué ; relais et serveurs simulés seulement.
- Pas d'OAuth pour SMTP ; pas de `CRAM-MD5` ni `XOAUTH2` (refus nommé).
- La version envoyée est lue dans le nom de la pièce (limite ci-dessus).
- La garde « déjà envoyé » ne connaît toujours pas la pièce (limite d'avant, inchangée).
