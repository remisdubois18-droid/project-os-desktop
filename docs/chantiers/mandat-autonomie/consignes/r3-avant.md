# Consigne de la tranche r3-avant (mandat D-288, avant la séance et notes privées, vague 7 bis)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-r3-avant`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/r3-avant.md`.
- Taille : L (trois étapes, un commit chacune au moins : RD-1a ; bloc « Avant la séance » ; notes privées).
- Passage au registre : CH-358.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v7-reunions.md`, § 2 « RD-1a », « RD-2g », « RD-1b », § 3.5 (tranche C), § 3.6,
  § 5 ; notes `livraisons/r3-micro.md` (composant `MicrophoneTest`, état partagé `useMicrophoneTestActive`) et `livraisons/r2-seance.md`.
  Cette consigne prévaut ; les numéros de ligne sont à revérifier.

**Décisions du propriétaire à respecter** (texte dans `docs/DECISIONS.md`) :
- **D-299** : une note de réunion peut être marquée **privée** ; elle n'est jamais reprise dans le compte rendu diffusé. Lecture de la
  coordination : la note privée reste **sur le poste** (zone à part) ; jamais dans le brouillon, la régénération, les versions publiées et
  leurs exports, l'empreinte, le Journal, la réplication, le fichier du projet, le dossier du projet (D-303), les exports de données, la
  recherche ni une demande à l'IA ; gardée par la **sauvegarde complète** du poste. Partie « invités » hors V1 (D-289 Q4).
- **D-304** : test du micro sans accord (composant de r3-micro, réutilisé tel quel).
- **D-27**, **R-31** : inchangées. **D-289 Q4** : poste seul.

**Tranches parallèles.** j4b (CH-355), decision-motif (CH-356), r2-source (CH-357), s36a2 (CH-359) et anon-intervenants (CH-360) avancent
en même temps sur des fichiers disjoints. Ne touche pas à `ReviewPanel.tsx`, `MeetingView.tsx`, `SpokenText.tsx`, `MinutesMode.tsx`,
`MinutesPanel.tsx`, `TranscriptExcerpts.tsx` (r2-source), `src/backend/modules/backup/anonymize.ts` (anon-intervenants : ta ligne
pour `access_link` est un passage), `tests/integration/sav-anon-inventaire.test.ts` (passage). Tu es la **seule** tranche qui modifie
`src/core/contracts/api/meetings.ts` et le guide 09.

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « Préparer la séance à un seul endroit ; modalité et lien d'accès ; notes privées de l'animateur ».

**Gestes** (cadrage § 2) :
- **RD-1a.** Planifier une réunion « À distance » (ou « En salle », « Hybride ») avec un lien d'accès fictif ; la console de la Tenue le
  dit ; **Ouvrir le lien** demande confirmation ; une réunion existante dit « Non précisé ».
- **RD-1b.** **Préparation → Avant la séance** : modalité et lien ; rôles (participants ; « Reprendre de la réunion précédente », existant) ;
  **Tester le micro** (composant de r3-micro) ; **Jouer un son d'essai** ; « Moteur de transcription : prêt / à préparer » (même vue que
  le panneau Transcription) ; accord d'enregistrement et notice prêts ou non ; mode du compte rendu ; **Répéter** et écran de projection
  (existants). Le bloc se lit sans écrire.
- **RD-2g (D-299).** Dans la Tenue, sous les notes d'un point et sous les notes générales, une zone **Notes privées (restent sur ce
  poste, jamais dans le compte rendu)** ; la note privée est relue après relance ; elle n'apparaît dans aucun brouillon, version publiée,
  export ni Journal.

**Lignes couvertes.** RD-1a, RD-1b (bloc), RD-2g (partie V1) ; UC-29, UC-30, UC-32.

## 2. Fichiers attribués

- `src/core/contracts/api/meetings.ts` (ajout seul).
- `src/backend/modules/meetings/service.ts` : `schedule`, détail de la réunion, méthodes neuves `setAccess`, `savePrivateNotes`,
  `privateNotes` ; `migrations.ts` (`meetings.0008_access_private_notes` seulement) ; `index.ts` (gestionnaires, `stationTables`,
  `uncapturedMethods`).
- `src/renderer/features/meetings/MeetingsTab.tsx` (dialogue « Planifier une réunion ») ; `PreparationPanel.tsx` (insertion du bloc) ;
  `BeforeSession.tsx` et `before-session.css` (nouveaux) ; `SessionPanel.tsx` (`PointNotes`, `GeneralNotes`) ; `PrivateNotes.tsx`
  (nouveau) ; `SessionConsole.tsx` (en-tête : modalité et lien seulement).
- `src/backend/modules/backup/export.ts` : une ligne, `meeting_private_notes` dans `STATION_ONLY_TABLES` (jamais dans un export).
- Une entrée par méthode neuve dans `src/core/access/catalog.ts`, `domains.ts`, `profiles.ts` et
  `src/backend/modules/sync/recovery-fields.ts`. Transferts P-6 (EQUIPE-DROITS, SD) : faits par la coordination.
- `docs/guide/09-reunions-enregistrements.md` (seul responsable pendant la vague ; r2-source t'envoie ses phrases par la coordination).
- Essais neufs `mandat-r3-avant*`, `mandat-r3-notes-privees*` ; e2e `tests/e2e/mandat-r3-avant-seance.spec.ts`.
- Note `docs/chantiers/mandat-autonomie/livraisons/r3-avant.md`.

## 3. Lecture seule et passages à demander

**Lecture seule** : `src/renderer/features/recordings/**` (dont `MicrophoneTest.tsx` : importé tel quel), `src/backend/app/media-gate.ts`,
`src/core/meetings/**`, `src/backend/modules/projectfile/**`, `src/core/backup/**`, `src/backend/modules/backup/**` (hors la ligne
d'`export.ts`).

**Passages**, avec la valeur exacte : empreinte de `meetings.0008` (`migrations-frozen`) ; totaux et listes fermées des droits
(`equipe-droits-*`, `acces-lecture-seule-regle` et `partial-write.ts`, `acces-canaux-reunion`) ; export anonymisé (`access_link` dans
`WITHHELD_COLUMNS` d'`anonymize.ts` ; `meeting_private_notes` dans `TABLES_FIGEES` et `HORS_EXPORT` de `sav-anon-inventaire`) ;
phrase de l'écran de sauvegarde sur les notes privées ; `docs/CONTRACTS.md` § 8 ; tout essai existant devenu faux.

## 4. Instructions d'implémentation

Suis le cadrage § 3.5, avec ces précisions :
- **Contrat** : `meetings.schedule` + `modality?`, `accessLink?` ; `meetings.setAccess { meetingId, modality: 'room' | 'remote' |
  'hybrid' | null, accessLink: string | null }` ; `MeetingDetail.modality?`, `accessLink?` ; `meetings.savePrivateNotes { meetingId,
  agendaId: id | null, text }` (non captée) ; `meetings.privateNotes { meetingId }` → `{ general, points }` (lecture à part, **jamais**
  dans `meetings.get`).
- **Migration** `meetings.0008_access_private_notes` : `meeting_details.modality`, `meeting_details.access_link` (table répliquée) ;
  table propre au poste `meeting_private_notes`, déclarée dans `stationTables`.
- **Lien d'accès** : jugé par `safeRichLink` (une seule règle) ; `javascript:`, `file:` refusés ; jamais au compte rendu ni à l'écran
  public ; `recovery-fields` : `setAccess` en `none()` (le lien peut porter un code) ; `savePrivateNotes` en `station(...)`.
- **Notes privées** : table à part, méthode non captée, aucun événement du Journal, aucune ligne de réplication, aucune entrée dans
  l'empreinte du brouillon ni dans la recherche ; libellés très clairs (risque : une note confidentielle tapée dans la zone normale).
- **Avant la séance** : `MicrophoneTest` importé, l'état partagé de r3-micro garde « Démarrer l'enregistrement » indisponible pendant un
  test, où qu'il soit lancé ; état du moteur par la règle existante (`engineView`).

## 5. Recette

Essais rouges d'abord.
- **Unitaire** : lien jugé par `safeRichLink`.
- **Intégration** : modalité et lien ; lien refusé ; réunion existante « Non précisé » ; note privée **absente** du brouillon, de la
  régénération, de la version publiée, des exports HTML et DOCX, de l'empreinte, du Journal, de `sync_ops`, du fichier du projet, de
  l'export JSON complet et anonymisé, de la recherche ; **présente** après sauvegarde et restauration ; projet clôturé refusé.
- **Unit-web** : bloc « Avant la séance », zone privée, test du micro dans le bloc avec le bouton de l'autre panneau indisponible.
- **e2e** `mandat-r3-avant-seance.spec.ts` : planifier « À distance » avec un lien fictif ; Avant la séance : Ouvrir le lien
  (confirmation), Tester le micro, son d'essai, moteur ; console « À distance » ; note privée tapée ; brouillon généré, publié, exporté :
  note absente ; relance : note relue.
- **Mutations** : note privée dans `meetings.get` ; note privée captée ; lien non jugé ; lien au compte rendu. Une à une.
- **Voisins** : e2e `meetings`, `mandat-l1-b2`, `mandat-b4-dossier-seance`, `mandat-b1-console`, `mandat-r1-public`,
  `mandat-r2-seance`, `mandat-r3-micro`, `scr-seance-compte-rendu`, `meetings-invite`, `cr-modele-*` ; intégration `sav-anon-*`,
  `f1a-*`, `meetings*`, `migrations-frozen` et `equipe-droits-*` (rouges attendus : passages) ; `node docs/guide/verifier-guide.mjs`.

## 6. Contrat, migration, droit, taille

- **Contrat** `meetings.ts`, ajout seul. **Migration** `meetings.0008`, ajout seul. **Droit** : trois méthodes nouvelles (deux écritures,
  une lecture). **Taille : L.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet, puis `npm run typecheck`, `npm run lint:boundaries`,
   `npm run lint:overlaps`.
2. Écris ta note (lignes couvertes, fichiers, commandes et résultats chiffrés, choix à confirmer, passages, limites).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
