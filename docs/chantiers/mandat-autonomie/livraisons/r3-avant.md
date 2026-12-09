# Livraison r3-avant — préparer la séance à un seul endroit ; modalité et lien d'accès ; notes privées de l'animateur (mandat D-288, vague 7 bis, CH-358)

- Branche `claude/mandat-r3-avant`, base `559b783e3b3aa834a51d6d6fb51511cebd5e0da3` (consigne `consignes/r3-avant.md`, cadrage
  `cadrage/v7-reunions.md` § 2, § 3.5, § 3.6, § 5 ; une tranche = une conversation, D-292). Historique complet récupéré
  (`git fetch --unshallow`, `990da057` présent) : la garde UI-SOMBRE a été jouée (aucune feuille existante touchée ; règles
  nouvelles dans `before-session.css`, feuille nouvelle de la tranche).
- Décisions du propriétaire respectées : **D-299** (note privée : zone à part sur le poste ; jamais dans le brouillon, la régénération,
  les versions publiées et leurs exports, l'empreinte, le Journal, la réplication, le fichier ou le dossier du projet, les exports de
  données, la recherche ni une demande à l'IA ; gardée par la sauvegarde complète) ; **D-304** (test du micro sans accord, composant
  de r3-micro réutilisé tel quel) ; **D-27 / R-31** inchangées ; **D-289 Q4** (poste seul : partie « invités » hors V1).
- Données fictives dans tous les essais (Claire, Marie Martin, Paul Durand ; liens `*.example.invalid`).
- **Statut : livré sur la branche, non intégré ; relance 1 (moment C, verdict « prête avec corrections ») appliquée.** Des essais figés
  hors de mes fichiers attendent les passages de la coordination (section « Passages demandés ») ; `npm run lint:boundaries` est
  conforme depuis la relance (point d'extension). « Terminé » attend l'intégration et la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Claire planifie son COPIL « À distance » en collant le lien Teams ; dans **Préparation → Avant la séance**, elle vérifie tout à un seul
endroit (lien qu'elle ouvre après confirmation, rôles, test du micro, son d'essai, moteur de transcription, notice, accord, mode du
compte rendu), et la console de la Tenue lui rappelle la modalité et le lien. Pendant la séance, elle tape sous chaque point des
**notes privées** qui restent sur son poste et n'apparaissent jamais dans le compte rendu.

## Lignes couvertes et preuves

| Ligne | Preuve |
|---|---|
| **RD-1a** : modalité et lien à la planification ; lien jugé par `safeRichLink` (une règle) ; `javascript:`, `file:`, courriel refusés sans rien écrire ; « Non précisé » pour une réunion existante ; Ouvrir le lien avec confirmation ; console « À distance » ; lien jamais au compte rendu ni au Journal | unit `mandat-r3-avant` (4) ; intégration `mandat-r3-avant` (7 : planification, refus sans création, existante et réunion créée hors module, `setAccess` pose / change / retire / refuse / rien si égal, brouillon + version + export HTML sans le lien, projet clôturé, lecture seule en équipe simulée) ; unit-web (console, refus dit avant l'envoi) ; e2e (dialogue : refus `javascript:` dit et **Planifier** grisé ; confirmation refusée puis acceptée, adresse ouverte = lien normalisé ; console ; réunion existante « Non précisé » ; Journal et export sans le code du lien) |
| **RD-1b** (bloc « Avant la séance ») : modalité et lien, rôles, Tester le micro (composant de r3-micro), Jouer un son d'essai, moteur (`engineView`), notice, accord, mode du compte rendu, Répéter (renvoi au dossier existant) ; le bloc se lit sans écrire | unit-web (13 au total dans le fichier : rendu du bloc prêt / à faire / inconnu ; raisons d'indisponibilité du test ; rendu sans aucun appel d'écriture) ; e2e (micro lancé dans le bloc : « Démarrer l'enregistrement » du panneau Transcription indisponible puis rendu disponible ; son d'essai joué ; moteur dit ; aucun accord ni capture écrits) |
| Test du micro lancé dans le bloc, bouton de l'autre panneau indisponible | unit-web (contrôleur du composant sur l'état partagé de la fenêtre, rendu du panneau Transcription) ; e2e |
| **RD-2g** (partie V1, D-299) : zone « Notes privées (restent sur ce poste, jamais dans le compte rendu) » sous les notes d'un point et sous les notes générales ; sans « Proposer… » ; relue après relance | intégration `mandat-r3-notes-privees` (7) : absente de `meetings.get`, `list`, `minutesSource`, `preparation`, du brouillon, de la régénération, de l'empreinte (brouillon non périmé), de la version publiée, des exports HTML et DOCX, du Journal, de la règle de capture (`uncapturedReason` = `declared`, table propre au poste, jamais répliquée), du fichier du projet, du dossier du projet, de l'export JSON complet et anonymisé, de la recherche, de la copie invité ; **présente** dans la sauvegarde complète et relue après restauration ; relue après réouverture ; refus : point d'une autre réunion, projet clôturé (lecture gardée), lecture seule (équipe simulée) ; en espace d'équipe, rien montré ni écrit ; unit-web (libellés, pas de « Proposer… », indisponible en équipe) ; e2e (tapée en Tenue, absente de l'écran Compte rendu, du fichier HTML exporté et du Journal ; relue après relance de l'application) |
| Accès limité (espace d'équipe simulé, D-291 Q25) | intégration : compte en lecture seule `FORBIDDEN` sur `setAccess` et `savePrivateNotes`, rien d'écrit ; notes privées non montrées en espace d'équipe |
| UC-29, UC-30, UC-32 | par les lignes ci-dessus |

**Non couvert ici, avec le motif** :
- « Vos notes privées (non reprises) » en lecture dans l'onglet Compte rendu (cadrage § 2, RD-2g) : `MinutesPanel.tsx` est à r2-source
  (consigne : ne pas y toucher). Proposé plus tard, sans urgence.
- Modalité dans l'en-tête de la fiche (`MeetingView.tsx`, r2-source) : non fait ; la modalité est dite dans « Avant la séance » et dans
  la console.
- Lien dans l'invitation iCalendar (cadrage, point ouvert) : hors tranche.
- Partie « invités » des notes privées : hors V1 (D-289 Q4).
- Retrait du lien de l'export anonymisé et du dossier du projet : passages n° 4 et n° 5 (vérifié aujourd'hui : le code du lien sort en
  clair dans l'export anonymisé, le fichier du projet et le dossier du projet).

## Changements visibles (justifiés, testés)

1. Dialogue **Planifier une réunion** : champs **Modalité** (Non précisé, En salle, À distance, Hybride) et **Lien d'accès**, avec la
   phrase « Le lien n'est jamais repris au compte rendu ni montré à l'écran public. » ; un lien refusé est dit en alerte et
   **Planifier** reste grisé. Pour une réunion prévue par la méthode, la modalité et le lien partent **dans la même planification**
   (`meetings.schedule`, une transaction) ; une réunion prévue qui existait déjà n'est pas touchée, et l'écran le dit (« modalité et
   lien non posés : changez-les dans « Avant la séance » »).
2. **Préparation** : bloc **Avant la séance** inséré avant le **Dossier de séance** (aucune section existante retirée ni déplacée). Le
   micro, le moteur, la notice et l'accord y sont rendus par l'encart du module « recordings » (point d'extension
   `meetingPreparationPanels`, relance 1, R0).
3. **Tenue**, en tête de la console : « Modalité : … » (« Non précisé » pour toute réunion existante) avec **Ouvrir le lien** et
   **Copier le lien** si un lien est donné (copie par le processus principal, presse-papiers vidé ensuite, et dit : « Lien copié. Le
   presse-papiers sera vidé dans N secondes : le lien peut porter le code de la réunion. ») ; phrase « La séance se tient dans l'outil du lien ; Project OS capte le micro de ce poste. »
   à distance ou en hybride. Rien n'est ajouté à l'état relayé à l'écran public.
4. **Tenue** : sous chaque point (élément de liste voisin, classe `meetings-point-private`) et sous les notes générales, la zone
   pointillée **Notes privées …** et **Enregistrer la note privée**. Les notes ordinaires, leur bouton et « Proposer… » sont inchangés.
5. Journal : nouvel événement `meetings.access_changed` (« Modalité : À distance ; lien d'accès posé »), sans le texte du lien ;
   `meetings.scheduled` porte la modalité quand elle est donnée.

## Contrat et migration

- **Contrat** `src/core/contracts/api/meetings.ts`, ajout seul : `MEETING_MODALITIES`, `MeetingModality`, `MEETING_MODALITY_LABELS`,
  `MEETING_MODALITY_UNSET`, `meetingModalityLabel`, `MEETING_ACCESS_LINK_REFUSAL`, `meetingAccessLink(raw)` (règle unique
  `safeRichLink`, adresses web seulement), `PRIVATE_NOTE_MAX`, `MeetingPrivateNotes { available, general, points }` ;
  `MeetingAccess { modality, accessLink }` ; `meetings.schedule` + `modality?`, `accessLink?` (borne `RICH_LINK_MAX`) ;
  `meetings.setAccess { meetingId, modality | null, accessLink | null }` → `MeetingAccess` (relance 1, R1 : jamais le détail complet,
  que l'espace d'équipe réduit par le contrôle d'accès) ; `meetings.savePrivateNotes { meetingId, agendaId | null, text }` et `meetings.privateNotes { meetingId }` →
  `MeetingPrivateNotes` ; `MeetingDetail.modality?`, `accessLink?`.
- Ligne proposée pour `docs/CONTRACTS.md` § 8 : « | 2026-12-09 | `src/core/contracts/api/meetings.ts` (chantier MANDAT-AUTONOMIE,
  vague 7 bis, tranche r3-avant, CH-358 ; RD-1a, RD-1b, RD-2g ; D-299) | **Modalité, lien d'accès et notes privées.**
  `meetings.schedule` + `modality?`, `accessLink?` ; `meetings.setAccess` → `MeetingAccess` (lien jugé par `meetingAccessLink` →
  `safeRichLink`, web seul ; Journal sans le lien) ; `MeetingDetail.modality?`, `accessLink?` ; `meetings.savePrivateNotes` (propre au poste, non captée, sans
  Journal ; refusée en espace d'équipe) et `meetings.privateNotes` (lecture à part, jamais dans `meetings.get`) ; types
  `MeetingModality`, `MeetingAccess`, `MeetingPrivateNotes`. Migration `meetings.0008_access_private_notes` (deux colonnes de `meeting_details`, table
  propre au poste `meeting_private_notes`). | Additif |
- **Migration** `meetings.0008_access_private_notes`, ajout seul : `meeting_details.modality` (CHECK des trois valeurs ou NULL),
  `meeting_details.access_link` (table répliquée) ; table propre au poste `meeting_private_notes (meeting_id, agenda_id ('' : note
  générale), text, updated_at)`, déclarée dans `stationTables`. Empreinte attendue dans `tests/unit/migrations-frozen.test.ts` :
  `'meetings.0008_access_private_notes': '47d31d16b1b5ec79c12db8983f98d635ff3a018389fff3ff7f59c4773b57f869'`.
- **Droits** : trois méthodes nouvelles des réunions : `meetings.setAccess` (écriture, `reunions:edit`, `item('meetingId')`),
  `meetings.savePrivateNotes` (écriture, `reunions:edit`, `item('meetingId')`), `meetings.privateNotes` (lecture, `reunions:view`,
  `item('meetingId')`). `recovery-fields` : `setAccess` en `none()` (le lien peut porter un code), `savePrivateNotes` en `station(...)`.
  Aucune capacité nouvelle.
- **Export** : `meeting_private_notes` dans `STATION_ONLY_TABLES` (une ligne de `backup/export.ts`).

## Fichiers modifiés

- `src/core/contracts/api/meetings.ts` (ajout seul).
- `src/backend/modules/meetings/service.ts` (`schedule`, `get`, méthodes neuves `setAccess`, `savePrivateNotes`, `privateNotes`,
  fonction `judgedAccessLink`) ; `migrations.ts` (`meetings.0008` seulement) ; `index.ts` (trois gestionnaires, `stationTables`,
  `uncapturedMethods`).
- `src/backend/modules/backup/export.ts` : une ligne (`STATION_ONLY_TABLES`).
- `src/core/access/catalog.ts`, `domains.ts`, `profiles.ts`, `src/backend/modules/sync/recovery-fields.ts` : une entrée par méthode neuve.
- Relance 2 (extension d'attribution CH-358) : `src/renderer/components/ready-line.tsx` et `ready-line.css` (nouveaux).
- Relance 1 (extension d'attribution CH-358) : `src/renderer/features/recordings/MeetingPreparationChecks.tsx` (nouveau : encart du
  bloc) ; `src/renderer/features/recordings/index.tsx` (la seule entrée `meetingPreparationPanels`) ;
  `src/renderer/features/recordings/TranscriptionPanel.tsx` (export de `micTestUnavailableReason` et `transcriptionRights`, comportement
  inchangé).
- `src/renderer/features/meetings/MeetingsTab.tsx` (dialogue) ; `PreparationPanel.tsx` (insertion du bloc) ; `BeforeSession.tsx` et
  `before-session.css` (nouveaux) ; `SessionPanel.tsx` (`PointNotes`, `GeneralNotes`, transmission de la modalité à la console) ;
  `PrivateNotes.tsx` (nouveau) ; `SessionConsole.tsx` (en-tête : modalité et lien seulement).
- `docs/guide/09-reunions-enregistrements.md`.
- Essais : `tests/unit/mandat-r3-avant.test.ts`, `tests/integration/mandat-r3-avant.test.ts`,
  `tests/integration/mandat-r3-notes-privees.test.ts`, `tests/unit-web/mandat-r3-avant-ecrans.test.ts`,
  `tests/e2e/mandat-r3-avant-seance.spec.ts`.
- Cette note.

## Commandes exécutées et résultats (Linux, historique complet)

- **Rouges d'abord**, sur la base `559b783e` (seuls les fichiers d'essai neufs) : unit **4 rouges / 4** (`meetingAccessLink` absente) ;
  intégration **17 rouges / 18** (« Opération inconnue », « Paramètres invalides ») — le refus du lien à la planification passait déjà
  sur la base par le schéma strict ; cet essai a été renforcé ensuite (date valide, message de la règle) et rougit à la mutation
  « lien non jugé » ; unit-web : module absent (fichier rouge) ; e2e (base construite dans un arbre jetable) : **rouge** (champ
  « Modalité » absent).
- Essais neufs, tête de branche : unit **4 / 4**, intégration **14 / 14** (7 + 7), unit-web **13 / 13**, e2e **1 / 1** ; après la
  reprise : les quatre fichiers Vitest rejoués avec les voisins de l'écran (59 / 59), e2e `mandat-r3-avant-seance` et `mandat-l1-b2`
  rejoués après reconstruction (**4 / 4**).
- Voisins Vitest (109 fichiers : `sav-anon-*`, `f1a-*`, `meetings*`, `mandat-r1-*`, `mandat-r2-seance*`, `mandat-r3-*`,
  `recovery-fields*`, `acces-canaux-reunion`, `mandat-s36a1*`, `mandat-b4*`, `c1-*`, `scr-a6*`, `equipe-droits-*`, `migrations-frozen`,
  `acces-lecture-seule-regle`) : **1 271 verts, 10 rouges attendus** (passages n° 2, 3, 4), 3 sautés.
- `npx vitest run tests/unit/` : **11 564 verts, 49 sautés, 7 rouges attendus** (passages n° 2 et 3 ; 786 fichiers).
- `npx vitest run tests/unit-web/` : **5 208 / 5 208 verts** (516 fichiers).
- `npx vitest run tests/integration/` (lancée sur `a0a147e66`, 1 083 fichiers) : **10 390 verts, 2 attendus en échec, 81 sautés,
  4 rouges attendus** : `acces-canaux-reunion` G1 (passage n° 3), `sav-anon-inventaire` ×2 (passage n° 4), `f3b-garde-inventaire`
  (`meetings.setAccess` non classée : passage n° 9). La reprise d'après la relecture (`d1dbfdc82`) ne touche que le dialogue, un
  commentaire du contrat et les essais neufs, rejoués à part.
- e2e (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`) : `mandat-r3-avant-seance`,
  `meetings`, `mandat-l1-b2`, `mandat-b4-dossier-seance`, `mandat-b1-console`, `mandat-r1-public`, `mandat-r2-seance`, `mandat-r3-micro`,
  `scr-seance-compte-rendu`, `meetings-invite`, `meetings-public-screen`, `cr-modele`, `editeur-liens`, `permissions` : **28 / 28 verts**.
  Au premier passage, **6 rouges** (`meetings` ×2, `mandat-b1-console`, `mandat-b4-dossier-seance`, `meetings-public-screen`,
  `scr-seance-compte-rendu`) : leurs sélecteurs `li.meetings-point … getByRole('textbox')` trouvaient aussi la zone privée placée dans
  le même `<li>` ; corrigé dans mes fichiers (zone privée dans un `<li>` voisin, classe à part), essais voisins non touchés.
- `node docs/guide/verifier-guide.mjs` (dossier `test-results/screens` partiel mis de côté) : 3 erreurs, **identiques à la base**
  (`04-projets-vues.md`, liens « … » et « adresse ») ; aucune dans le chapitre 09.
- `npm run typecheck` : propre. `npm run lint:overlaps` (statique) : aucun chevauchement. `npm run lint:boundaries` : 4 écarts avant la
  relance (`BeforeSession.tsx` importait `recordings`) ; **conforme** après la relance 1 (R0).

### Relance 1 (fusion de `origin/claude/mandat-autonomie-cp` à `fb7fb17d8`, sans conflit ; tête rejouée)

- e2e (après reconstruction) : les 14 fichiers ci-dessus, dont `mandat-r3-avant-seance` avec la copie du lien lue dans le presse-papiers
  par le processus principal : **28 / 28 verts**.
- Essais neufs : intégration **14 / 14**, unitaire **4 / 4**, unit-web **15 / 15** (avec le son d'essai borné et contexte fermé, la
  phrase de copie, l'encart du registre, la règle unique de la raison du micro) ; `mandat-r3-micro-ecran` rejoué : vert.
- `npx vitest run tests/unit-web/` : **5 206 verts, 4 rouges** dans `ux-reunion-avant-pendant-apres` (son simulacre du registre n'a pas
  `meetingPreparationPanels` ; passage n° 10, vérifié : la ligne ajoutée rend le fichier vert 10 / 10, fichier remis en l'état).
- Voisins Vitest du § 5 (116 fichiers, dont `mandat-s36a*`, `f3b-garde-inventaire`, `cr-modele*`) : **1 348 verts, 11 rouges attendus**
  (passages n° 2, 3, 4, 9), 3 sautés.
- Mutations du § 5 rejouées à la tête : les quatre rougissent (1, 1, 3, 1 essais).
- `node docs/guide/verifier-guide.mjs` : les 3 mêmes erreurs du chapitre 04 qu'à la base ; aucune dans le 09.

### Relance 2 (consigne `consignes/r3-avant-relance2.md` sur `01cc7b384`, verdict « conforme avec réserves » ; rien fusionné)

- **R1** : `ReadyLine` (copié dans `BeforeSession.tsx` et `MeetingPreparationChecks.tsx`) devient le composant partagé
  `src/renderer/components/ready-line.tsx` (`ReadyLine`, `ReadyList`), avec la feuille nouvelle `ready-line.css` (variables seulement) ;
  les deux copies sont retirées ; l'encart du module « recordings » n'emploie plus la classe de la feuille du module « meetings ».
  `before-session-list` reste dans `before-session.css` : elle sert encore à la liste des rôles. Rendu inchangé (mêmes attributs
  `data-before-ready` / `data-ready`, mêmes textes).
- **R2** : guide 09 — le presse-papiers est vidé « au bout d'une minute » (`SECRET_CLEAR_AFTER_SECONDS = 60`).
- Rejoué : unit-web `mandat-r3-avant-ecrans` et `mandat-r3-micro-ecran` **37 / 37** (attentes inchangées) ; garde UI-SOMBRE
  `ui-sombre-clair-identique` **101 / 101** ; e2e `mandat-r3-avant-seance` après reconstruction **1 / 1** ; `npm run typecheck` propre ;
  `npm run lint:boundaries` conforme.

## Mutations (une à la fois, restaurée par `git checkout -- src`)

| Mutation | Effet |
|---|---|
| note privée dans `meetings.get` | rouge (intégration « jamais dans meetings.get ») |
| note privée captée (`meetings.savePrivateNotes` retirée de `uncapturedMethods`) | rouge (intégration, règle de capture) |
| lien non jugé (`judgedAccessLink` garde la chaîne brute) | rouge (intégration : 3 essais — normalisation, refus à la planification, `setAccess`) |
| lien au compte rendu (lien ajouté aux notes générales de l'entrée du brouillon) | rouge (intégration « le lien n'entre jamais au compte rendu ») |
| garde de l'espace d'équipe retirée de `savePrivateNotes` | rouge (intégration, équipe simulée) |
| `meeting_private_notes` retirée de `STATION_ONLY_TABLES` | rouge (intégration, export complet) |

## Commits

- `c44aa91629a33e4730f5cc4013aa82dfb150c8d5` — étape 1 (RD-1a) : contrat, migration, service (dont le service des notes privées),
  droits, dialogue, console ; il contient **déjà `BeforeSession.tsx` et `before-session.css`** (le dialogue et la console en importent
  `AccessFields` et `AccessLine`).
- `7c34f68366bca495c44b092c86e9a65376f70e06` — étape 2 (RD-1b) : insertion du bloc dans la Préparation, essais unit-web.
- `fd76e88be407174945b3a86ac20d1974eb983566` — étape 3 (RD-2g) : écran des notes privées, ligne d'`export.ts`, essais d'intégration.
- `a0a147e668610236e6447598ea931c7bb18249ad` — e2e, guide 09, zone privée voisine du point, essai du refus renforcé.
- `b64e820595d78a7142c82d84d8a849b3c0ac69be` — note de livraison.
- `d1dbfdc822959409f7ab0a0fd8ce5b78b1ca4168` — reprise après relecture indépendante.
- `12f8085ef0b0226c2c1312f8e7e6938e3ffef900`, `612b10b6ae7bfdfb54602825159559268f875a6c` — note.
- `d3cbf84197670e7ef22028896ebd55f7eb30c683` — fusion de `origin/claude/mandat-autonomie-cp` (`fb7fb17d8b7b355986af1b4b10d71a68abe39797`), relance 1.
- `8fe4a8245bd49d93b8b3dc294cc1c1bf83cc329a` — relance 1, R0 (encart par le point d'extension) ; porte aussi R2 (copie par le
  processus principal) et les points d'écran de R3 (mêmes fichiers).
- `463cd7e599d54c81eb2d99689165a3bcfccdbf3e` — relance 1, R1 (`MeetingAccess`) et R3 (lecture fermée de l'espace d'équipe, bornes
  nommées).
- `05f43c2d9b6ed4e7cc3833d4f1f19749e3950122` — relance 1, R2 (e2e de la copie) et R3 (guide 09).
- `96d0287a78eae6f1dfe39e6a610f0547420747dd` — relance 1, R4 : note.
- `21bc7ed5e3cafc5d611df87f4643783f28466703` — relance 2 : `ReadyLine` partagé (`components/ready-line.tsx`, `ready-line.css`) ; guide 09.
- La tête porte en plus le commit de cette note (son hash est dans le message de fin de session).

## Relecture indépendante (agent en lecture seule, code et consigne, sans mes conclusions)

Verdict du relecteur : aucune fuite d'une note privée trouvée dans le code ; essais neufs rejoués par lui (31 / 31). Points retenus et
corrigés (commit de reprise) :
1. **Réunion prévue par la méthode** (dialogue) : la modalité et le lien partaient dans un second appel `setAccess`, non atomique (échec
   entre les deux, puis « existe déjà » au second clic : lien perdu sans le dire). → Passés à la même planification
   (`scheduleStarterMeeting`, paramètre `access`) ; réunion déjà là : « modalité et lien non posés : changez-les dans « Avant la
   séance » » est dit. e2e `mandat-l1-b2` rejoué.
2. **Faux vert** « le bloc se lit sans écrire » (la simulation de `useQuery` ne lançait pas les lectures). → Les lectures sont réellement
   lancées et chaque méthode appelée doit être de nature « lecture » au catalogue ; mutation (écriture glissée dans le bloc) : rouge.
3. **Contrôles positifs** ajoutés (fichier du projet, dossier du projet, export anonymisé portent la note publique du point).
4. Commentaire de `MINUTES_MODES` détaché de sa déclaration par l'insertion : remis en place.

Non retenus ici, avec la raison :
- Lien d'accès en clair dans l'export anonymisé : fichier hors attribution → passage n° 4 (déjà demandé) ; l'essai suivra le passage.
- Seconde copie de la raison « test du micro indisponible » : `recordings/**` en lecture seule → passage n° 8 (déjà demandé).
- Vérification de `sync_ops` creuse dans un espace seul : gardée comme témoin ; la preuve est la règle du répartiteur
  (`uncapturedReason` = `declared`), qui rougit à la mutation « note captée ».
- Notes privées orphelines (point, réunion ou projet supprimés) : même comportement que `meeting_spoken_marks` ; écrit dans les limites.
- « Réunion annulée » dit aussi pour un projet rendu (`editable.content` faux) : même défaut que le panneau Transcription, non régressé.
- **Ouvrir le lien** sans retour si le droit `shell.openExternal` manque : ce droit est « toujours » au catalogue (`catalog.ts`, D-258) ;
  cas théorique, non traité.

## Choix de la session, à confirmer

1. **Notes privées attachées au poste, pas au compte.** En espace d'équipe (hors V1, D-289 Q4), elles sont **indisponibles** :
   `savePrivateNotes` refusée (`VALIDATION`), `privateNotes` rend `available: false` et rien : d'autres comptes pourraient lire, sur le
   même poste, une note gardée hors de tout droit. Choix le plus prudent ; réversible (une colonne de compte s'ajoutera si l'équipe
   revient).
2. **Note privée d'un point retiré de l'ordre du jour** : la ligne reste sur le poste mais n'est plus rendue. Aucune purge.
3. **Refus d'une note privée** : projet clôturé, archivé ou supprimé (`FORBIDDEN`, sans la confirmation d'un projet prêté : rien n'est
   transporté, comme `logSession`), réunion annulée (`IMMUTABLE`). La **lecture** reste ouverte dans un projet clôturé.
4. **Texte vide** : la note est retirée (ligne effacée).
5. **Lien d'accès** : adresses web seulement (`https://`, `http://` signalé « non chiffré ») ; un `mailto:` est refusé (pas un lien de
   réunion). Forme gardée : la forme normalisée de la règle unique. L'écran montre l'**hôte** seul, jamais le chemin (il peut porter le
   code) ; la confirmation du processus principal montre l'adresse entière.
6. **Journal** : `meetings.access_changed` dit la modalité et « lien d'accès posé / changé / retiré », jamais le texte ; `setAccess` en
   `none()` au dossier de récupération ; `meetings.schedule` garde sa liste de champs récupérables (le lien n'y est pas ajouté).
7. **Réunion terminée** : la modalité et le lien restent modifiables (même règle que les notes : contenu modifiable sauf réunion
   annulée ou projet clôturé).
8. **Console** : la ligne de modalité est montrée pour toute réunion, « Non précisé » compris (consigne : « une réunion existante dit
   « Non précisé » »).
9. **Mode du compte rendu** dans le bloc : « Prêt » quand un mode a été choisi pour la réunion, sinon « À faire » avec le mode par défaut
   dit ; le choix lui-même reste dans l'étape « Compte rendu » (non dupliqué).
10. **Son d'essai** : une seconde à 440 Hz, volume bas, produit par le poste (`AudioContext`), aucun fichier ; tenu pour non joué au bout
    de 4 secondes sans fin (poste sans sortie son), contexte audio toujours fermé (relance 1, R3).
11. **Copie du lien** (relance 1, R2) : par `shell.copySecret`, qui vide le presse-papiers après son délai ; la phrase le dit.
12. **Classe G1** proposée pour les trois méthodes : `'other'` (aucune n'est un canal de détail réduit comme `meetings.get`).

## Passages demandés à la coordination

1. **Frontière des modules d'interface** : **fait par la relance 1 (R0)** — point d'extension `meetingPreparationPanels` posé par la
   coordination (`fb7fb17d8`), rempli par `recordings/index.tsx` ; `npm run lint:boundaries` conforme.
2. **Empreinte de migration** (`tests/unit/migrations-frozen.test.ts`, liste `INTEGRATED`) :
   `'meetings.0008_access_private_notes': '47d31d16b1b5ec79c12db8983f98d635ff3a018389fff3ff7f59c4773b57f869'`.
3. **Droits, totaux et listes fermées**, recalculés **après la fusion** de `fb7fb17d8` (trois méthodes : deux écritures `setAccess`,
   `savePrivateNotes` ; une lecture `privateNotes`) :
   - `tests/unit/equipe-droits-s2b-totaux.test.ts` : `TOTAL` 686 → **689** ; `read` 203 → **204** ; `rubrique reunions` 40 → **42** ;
   - `tests/unit/equipe-droits-s2c-liste.test.ts` : 196 → **198** écritures ouvertes par la Modification, `rubrique reunions` 39 → **41** ;
     partage S2c-2 : 88 → **90** (plus `meetings.setAccess` et `meetings.savePrivateNotes`) ;
   - `tests/unit/equipe-droits-s2c-relecture-2b.test.ts` : rubrique réunions 39 → **41** écritures, avec les raisons de `profiles.ts` ;
   - `tests/unit/equipe-droits-g1a-compilation.test.ts` : instantané de `domains.ts` — `reunions:view` + `meetings.privateNotes` ;
     `reunions:edit` + `meetings.savePrivateNotes`, `meetings.setAccess` ;
   - `src/core/access/partial-write.ts` (`MEETING_WRITES`) + `meetings.setAccess`, `meetings.savePrivateNotes` ;
     `tests/unit/acces-lecture-seule-regle.test.ts` : liste fermée + ces deux méthodes, `MEETING_WRITES.size` 42 → **44** ;
   - `tests/integration/acces-canaux-reunion.test.ts` (G1, `CHANNELS`) : `'meetings.setAccess': 'other'`, `'meetings.savePrivateNotes':
     'other'`, `'meetings.privateNotes': 'other'` (lecture à part, jamais dans `meetings.get`).
4. **Export anonymisé** :
   - `src/backend/modules/backup/anonymize.ts`, `WITHHELD_COLUMNS` : `meeting_details: new Set(['access_link'])` (le lien peut porter un
     code de réunion ; vérifié : il sort aujourd'hui en clair dans l'export anonymisé) ; `modality` est technique ;
   - limite (relance 1, R4) : dans un espace synchronisé (hors V1), le lien voyage aussi dans `sync_ops.params` des opérations captées
     (`meetings.schedule`, `meetings.setAccess`) ; `sync_ops.params` est déjà retiré de l'export anonymisé (`WITHHELD_COLUMNS`), mais une
     opération **déjà envoyée** au point garde le lien chez lui et chez les autres postes (colonne répliquée, comme le fichier du projet) ;
   - `tests/integration/sav-anon-inventaire.test.ts` : `meeting_private_notes` dans `TABLES_FIGEES` et dans `HORS_EXPORT` (« notes
     privées de l'animateur, propres au poste (D-299) ; la sauvegarde complète les garde ») ; colonne `meeting_details.access_link`
     classée retirée.
5. **Dossier du projet (S36-a, D-303)** : **lecture de la coordination** (relance 1) : le lien d'accès est retiré du dossier exporté
   (s36a2, lu par des tiers) et de l'export anonymisé, et gardé dans le fichier du projet (travail partagé). Rien à faire chez moi. La
   note privée n'est pas dans le dossier (vérifié).
6. **Écran de sauvegarde** (`src/renderer/features/backup/BackupPage.tsx`, phrases `backup-save-station-data` et
   `backup-schedule-station-data`) et texte `tables` de `DOCUMENTATION` (`backup/export.ts`, l. 33-45, « Trois sortes de données propres au
   poste… ») : ajouter les notes privées des réunions. Phrase proposée : « Elle contient aussi les réponses brutes d’un sondage anonyme
   encore ouvert, les demandes de congé (dates, sans motif) et les notes privées des réunions ; un export n’en contient pas. » (même
   ajout pour la sauvegarde programmée ; essai `tests/unit/sav-anon-ecran-sauvegarde.test.ts` à suivre). Dans `backup/export.ts` :
   « Trois sortes de données propres au poste » → **« Quatre sortes »** (l. 44, texte `tables`, avec « et les notes privées des
   réunions ») et, dans le commentaire de `STATION_ONLY_TABLES`, la ligne : « - `meeting_private_notes` (r3-avant, D-299) : notes privées
   de l'animateur, propres au poste. »
7. **`docs/CONTRACTS.md` § 8** : ligne ci-dessus (« Contrat et migration »).
8. **Règle unique de la raison « test du micro indisponible »** : **fait par la relance 1 (R0)** — `micTestUnavailableReason` et
   `transcriptionRights` exportés de `TranscriptionPanel.tsx` et lus par le panneau et par l'encart.

9. **Garde du projet prêté (F3B)** : `tests/integration/f3b-garde-inventaire.test.ts`, liste `meetings` (l. 71) : ajouter
   `meetings.setAccess` (écriture répliquée, gardée par `assertContentWritable` comme `meetings.updateNotes`). `savePrivateNotes`,
   propre au poste, n'y entre pas (comme `logSession`).
10. **Simulacre du registre** (relance 1) : `tests/unit-web/ux-reunion-avant-pendant-apres.test.ts`, l. 21-23 : ajouter
    `meetingPreparationPanels: () => [],` au `vi.mock('../../src/renderer/features/registry', …)` (vérifié : 10 / 10 avec la ligne).

## Phrases du guide pour la coordination

Aucune : seul le guide 09 est touché, et j'en suis le responsable pendant la vague (paragraphes « Préparer une réunion » étape 2,
« Avant la séance » (nouveau), « Tenir la réunion » (notes privées), « Le point courant et le minuteur » (modalité de la console)).

## Questions pour le propriétaire

Aucune nouvelle. Les choix 1 (notes privées indisponibles en espace d'équipe) et 5 (hôte seul à l'écran) sont prudents et réversibles.

## Limites

- **Q12** : aucun poste Windows ni fichier Office réel joué ; Linux seulement, fenêtres sous Xvfb, faux micro de Chromium, son d'essai
  joué sur la sortie du conteneur (sans écoute humaine) ; aucun vrai lien Teams, Zoom ou Meet ouvert (ouverture remplacée dans
  l'essai, comme `editeur-liens`).
- Accès limité essayé seulement comme espace d'équipe simulé (D-291 Q25).
- Notes privées orphelines : un point retiré, une réunion ou un projet supprimés laissent leurs notes privées sur le poste (et dans la
  sauvegarde complète), sans les montrer ; comme les repères de point (`meeting_spoken_marks`). Une note écrite avant le passage en
  espace d'équipe reste dans la base du poste.
- La note privée n'est pas copiée dans le stockage local de secours (contrairement aux notes ordinaires) : une saisie non enregistrée est
  perdue si l'application se ferme.
- « Terminé » seulement après intégration et vérification sur le produit assemblé, par la coordination.
