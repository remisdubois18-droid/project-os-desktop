# Consigne de la tranche r2-seance (mandat D-288, repères de séance et texte parlé complet, vague 7)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-r2-seance`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/r2-seance.md`.
- Taille : L (trois étapes, un commit chacune au moins : 4.1, puis 4.2 et 4.3, puis 4.4 et 4.5).
- Passage au registre : CH-353.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v7-reunions.md` (coordination, lecture seule, sur `0ff51043f`), surtout
  § 1, § 2 (« RD-2c » et « Intervenant et « Propos non recueillis » »), § 3.2 (tranche A), § 3.6, § 4 et § 5. Lis aussi les notes
  `docs/chantiers/mandat-autonomie/livraisons/{r1-sources,r1-regen,r1-public}.md`. Cette consigne prévaut sur le cadrage ; les
  numéros de ligne sont à revérifier.

**Décisions du propriétaire à respecter** (texte dans `docs/DECISIONS.md` et dans le mandat) :
- **D-288, point 2** : associer chaque passage à la réunion, à son instant et, lorsque l'identité est fiable, à l'intervenant ;
  conserver l'auteur inconnu comme tel.
- **D-288, point 4** : marquer l'intervalle manquant et ses conséquences ; aucun propos inventé.
- **D-42** (points et diapositives indépendants) ; **D-289 Q4** (poste seul).
- **D-300** : à la clôture, transcription et brouillon sont **proposés en un clic** (tranche r2-source, plus tard). **Ta tranche
  ne garde aucun réglage « transcrire à la clôture »** et ne déclenche rien seule.
- **R-31** : inchangée.

**Tranches parallèles.** s36a1 (CH-350), j4a (CH-351), studio-suites (CH-352) et r3-micro (CH-354) avancent en même temps, sur
des fichiers disjoints. Ne touche pas à leurs fichiers, en particulier : `src/backend/modules/backup/**` (dont `anonymize.ts`
et `export.ts` : passages), `src/renderer/features/backup/**`, `src/backend/modules/core/phases.ts`,
`src/renderer/features/projects/**`, `src/core/studio/**`, `src/renderer/features/studio/**`,
`src/backend/modules/recordings/**`, `src/core/recordings/**`, `src/renderer/features/recordings/**`, les contrats `backup.ts`,
`core.ts`, `entities.ts`, `recordings.ts`. Tu es la **seule** tranche qui modifie `src/core/contracts/api/meetings.ts` et le
guide 09 ; les phrases de r3-micro pour le guide 09 passent par la coordination.

**Lectures de la coordination, retenues comme choix prudents et réversibles.** Écris-les dans ta note comme « à confirmer ».
- **Journal de séance** : heure, point courant, pièce de la réunion projetée (nom et empreinte relus par le service, jamais
  envoyés par l'écran), diapositive. Ni note, ni titre, ni image. Table **propre au poste**, gardée avec la réunion ; aucune
  donnée vocale. Borne par réunion (nombre de lignes), dite dans la note.
- **Repère de séance** : première entrée dans un point après le début de la capture (un seul repère par point ; le texte d'un
  retour au point va au point d'avant : limite écrite). Point courant au début de la capture : repère à 0:00. Heure convertie
  en instant de l'enregistrement, pauses retirées (`started_at`, `gaps[].atMs`). Repère **manuel** jamais remplacé. Repère
  **retiré** jamais reproposé, même après relance. Aucun repère après une interruption sans heure, ni au-delà de la fin du texte,
  ni pour un son ou une transcription **importés** (l'écran le dit). Jamais une heure inventée.
- **La console écrit** sans bloquer la séance ni la projection : appel par `callIfAllowed` ; un échec n'interrompt rien.
- **Intervenant et « Propos non recueillis »** : seulement en mode « texte parlé » ; « Mes notes » inchangé. Intervenant repris
  seulement quand le passage le porte (r1-sources : balise `<v>`) ; changement d'intervenant : nouveau paragraphe « Nom : » ;
  jamais « inconnu ». Phrase d'intervalle = la règle unique de r1-sources (`collection-gaps.ts`, CH-12), placée par `atMs` ;
  interruption : à la fin du point courant.
- **Corrections gardées** à la régénération (r1-regen) : le changement de forme du texte parlé ne doit jamais effacer une
  correction.
- **Document du projet projeté** : sans version (choix B-4 gardé).

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « Repères de séance posés par la console ; intervenant et propos non recueillis dans le compte rendu ».

**Geste.**
- Claire ouvre la **Tenue**, démarre l'enregistrement, projette « COPIL-v2.pdf ». Elle passe au point suivant (**Suivant**,
  Page suivante ou télécommande) et change de diapositive. Elle arrête et conserve, puis transcrit.
- **Compte rendu → Le texte parlé** : « 4 points sur 4 ont un repère (3 posés par la séance) ». Chaque repère dit « commence à
  12:30 — posé par la séance (passage au point à 10:14) », avec **Retirer le repère**. Elle en retire un : il ne revient pas,
  même après relance.
- Elle importe le VTT d'un COPIL Teams (r1-sources), choisit **Le texte parlé**, génère. Sous « 2. Budget » : « Paul Durand : Le
  budget révisé est prêt… ». Au point où la capture était en pause : « Propos non recueillis de 10:12 à 10:19 (pause) ».

**Lignes couvertes.** RD-2c ; RD-4f (partie compte rendu) ; intervenant au compte rendu ; RD-2f (heure de séance) selon le
cadrage. UC-30, UC-32.

**Non couvert ici** (écris-le dans ta note) : source exacte d'une proposition (RD-3c) et suivi du traitement à la clôture
(RD-3a, D-300) → **r2-source** ; modalité et lien, bloc « Avant la séance », notes privées (RD-1a, RD-1b, RD-2g, D-299) →
**r3-avant** ; test du micro → **r3-micro**.

## 2. Fichiers attribués

**Code.**
- `src/core/contracts/api/meetings.ts` (ajout seul).
- `src/core/meetings/session-log.ts` (nouveau, pur : entrées ; heure → instant avec pauses ; repères de séance ; pièce projetée
  à un instant).
- `src/core/meetings/spoken.ts` (intervenant facultatif, intervalles classés) ; `src/core/meetings/minutes.ts` (bloc du texte
  parlé) ; `src/core/meetings/fingerprint.ts` (clé des intervalles écrite **seulement** s'il y en a : aucun brouillon existant
  déclaré périmé).
- `src/backend/modules/meetings/spoken.ts` (garder l'intervenant ; lire `started_at` et `gaps` de la capture qui a produit
  l'enregistrement).
- `src/backend/modules/meetings/service.ts` : `spokenState`, `minutesSource`, `minutesInput`, `setSpokenMark`, méthode nouvelle
  `logSession`. **Pas** `generateMinutes` ni ses aides (fusion de r1-regen : lecture seule).
- `src/backend/modules/meetings/migrations.ts` (`meetings.0007_session_log` seulement).
- `src/backend/modules/meetings/index.ts` (gestionnaire, `stationTables`, `uncapturedMethods`).
- `src/renderer/features/meetings/SessionConsole.tsx` (écrire le journal) ; `src/renderer/features/meetings/SpokenText.tsx`
  (origine du repère, retrait).
- Une entrée pour `meetings.logSession` dans `src/core/access/catalog.ts`, `domains.ts`, `profiles.ts` et
  `src/backend/modules/sync/recovery-fields.ts` (`station(...)`). La coordination fait les transferts P-6 (EQUIPE-DROITS, SD).
- Une feuille nouvelle `src/renderer/features/meetings/r2-seance.css`, seulement si une règle est nécessaire (UI-SOMBRE).

**Attentes reprises** (attribuées, lignes nommées seulement) : `tests/integration/mandat-r1-sources.test.ts` (l. 181-182) et
`tests/e2e/mandat-r1-sources.spec.ts` (l. 128-129), que l'intervenant au brouillon rend fausses. Dis dans ta note l'attente avant
et après.

**Guide.** `docs/guide/09-reunions-enregistrements.md` : § « Le point courant et le minuteur », § « Choisir comment préparer »
et « Propos non recueillis ». Seul responsable du guide 09 pendant cette vague.

**Essais neufs.** `tests/unit/mandat-r2-seance*.test.ts`, `tests/unit-web/mandat-r2-seance-ecrans.test.ts`,
`tests/integration/mandat-r2-seance.test.ts`, `tests/e2e/mandat-r2-seance.spec.ts`.

**Note.** `docs/chantiers/mandat-autonomie/livraisons/r2-seance.md`.

## 3. Fichiers en lecture seule et passages à demander

**Lecture seule** : `src/core/meetings/merge.ts` et `generateMinutes` (r1-regen) ; `src/core/recordings/collection-gaps.ts`
(r1-sources, règle unique des intervalles) ; `src/backend/app/media-gate.ts` ; `src/backend/modules/providers/**` et
`stt-worker.ts` (AP-FINALISATION) ; `src/backend/modules/projectfile/select.ts` (garde de complétude : ta table nouvelle doit
déclarer sa portée de poste, sinon le fichier du projet et le dossier du projet refusent) ; `src/core/access/partial-write.ts`.

**Passages à demander**, avec la valeur exacte dans ta note :
- `tests/unit/migrations-frozen.test.ts` : empreintes de `meetings.0007_session_log`.
- Totaux et listes fermées des droits : `equipe-droits-*` (total, rubrique réunions, écritures des réunions,
  `reunions:edit`), `tests/unit/acces-lecture-seule-regle.test.ts` et `src/core/access/partial-write.ts`
  (`meetings.logSession` dans `MEETING_WRITES`, comme `setSpokenMark` : à confirmer), `tests/integration/acces-canaux-reunion.test.ts`
  (canal proposé). Donne chaque nombre avant et après ; n'y touche pas.
- Export anonymisé : table nouvelle dans `TABLES_FIGEES` et classement de chaque colonne (`sav-anon-inventaire`,
  `anonymize.ts`) ; noms des intervenants recopiés dans les brouillons et versions publiées : classement proposé.
- `tests/unit/f1a-classement-tables.test.ts` (table nouvelle), `recovery-fields-inventory`.
- `docs/CONTRACTS.md` § 8 : la ligne proposée.
- Tout autre essai existant qui devient faux : n'y touche pas ; écris fichier, ligne, attente et raison.

## 4. Instructions d'implémentation

Suis le cadrage § 3.2, avec les précisions suivantes.

### 4.1 Règle pure (`session-log.ts`)
- Heure → instant de l'enregistrement : `started_at` de la capture, pauses retirées par `gaps[].atMs` ; un intervalle sans heure
  de début bloque tout repère après lui (limite écrite, jamais d'heure inventée).
- Repères : première entrée par point ; manuel prioritaire ; refusés (retirés) exclus ; bornés à la fin du texte.

### 4.2 Contrat et service
- `meetings.logSession { meetingId, kind: 'point' | 'slide' | 'slides_closed', agendaId?, attachmentId?, slide? }`, heure posée
  par le service ; non captée (pas d'opération de réplication) ; projet clôturé : refus ; compte sans droit : refus.
- `SessionLogEntry { at, kind, agendaId, attachmentId, fileName, sha256, slide }`.
- `MinutesSourceInfo.marks[].origin?: 'manual' | 'session'` ; `MinutesSourceInfo.session?: { entries, capture: { startedAt, gaps }
  | null, refused: string[] }`. Aucune méthode de lecture nouvelle.
- Retrait d'un repère de séance : gardé (table des refus), jamais reproposé.

### 4.3 Migration
- `meetings.0007_session_log` (ajout seul, tables propres au poste) : `meeting_session_log`, `meeting_session_mark_refusals`.
  Déclarées dans `stationTables`. Aucune colonne « transcrire à la clôture » (D-300).

### 4.4 Texte parlé
- `parseSegments` (backend) garde l'intervenant ; `SpokenSegment.speaker?` ; bloc du texte parlé avec « Nom : » au changement
  d'intervenant ; phrases d'intervalle placées par `atMs` ; empreinte : clé des intervalles seulement s'il y en a.

### 4.5 Écrans
- `SessionConsole.tsx` : écrire le journal à chaque changement de point et de diapositive (et fin de projection), sans attendre,
  sans bloquer ; rien pendant une répétition si la console la distingue (dis ton choix).
- `SpokenText.tsx` : « posé par la séance (passage au point à 10:14) », **Retirer le repère** ; compteur « N points sur M ont un
  repère (K posés par la séance) » ; « Aucun repère de séance pour un enregistrement importé ».
- Clavier complet, focus visible, aucune annonce répétée.

## 5. Recette

**Essais rouges d'abord**, sur la base, avec les seuls fichiers d'essai neufs.

- **Unitaire** : conversion avec pause, panne, interruption sans heure ; première entrée ; refus gardé ; manuel prioritaire ;
  intervenant ; phrase au bon point.
- **Intégration** : journal écrit et relu après réouverture ; repères calculés ; manuel prioritaire ; refus gardé ; brouillon avec
  intervenants et intervalles ; empreinte inchangée pour un brouillon sans intervalle ; correction gardée à la régénération ;
  compte en lecture seule refusé ; projet clôturé ; fichier du projet construit sans refus (table déclarée).
- **Unit-web** : `SpokenText` dit « posé par la séance », retrait, compteur.
- **e2e** `mandat-r2-seance.spec.ts` : faux micro, moteur factice ; Démarrer l'enregistrement, Projeter, Suivant, diapositive,
  Arrêter et conserver, Transcrire ; repères « posés par la séance » ; Retirer ; relance : non reproposé ; VTT de r1-sources :
  « Paul Durand : … » au brouillon ; « Propos non recueillis de … à … (pause) » au point.
- **Mutations** : repère manuel remplacé ; repère retiré reproposé ; pauses non retirées ; intervenant perdu ; phrase d'intervalle
  écrite en dur au lieu de la règle unique ; clé d'empreinte écrite sans intervalle. Une à une, rouges, puis restaurées.
- **Voisins à rejouer** : e2e `mandat-b1-console`, `mandat-r1-public`, `mandat-r1-sources`, `mandat-r1-regen`,
  `c1-compte-rendu-choix`, `meetings-slides`, `mandat-b4-dossier-seance`, `w3-3-reunion-assistee`, `scr-seance-compte-rendu`,
  `providers-meeting-source` ; unitaires `c1-texte-parle`, `meetings-merge`, `minutes-*`, `migrations-frozen` (rouge attendu :
  passage) ; intégration `c1-*`, `meetings*`, `mandat-r1-*`, `f1a-*`, `sav-anon-*` (rouges attendus : passages),
  `recovery-fields-inventory` ; `node docs/guide/verifier-guide.mjs`.

**Recette réelle** : moteur réel, micro, projecteur, poste Windows : « à qualifier » (Q12).

## 6. Contrat, migration, droit, taille

- **Contrat** `meetings.ts`, ajout seul : `meetings.logSession`, `SessionLogEntry`, `MinutesSourceInfo.marks[].origin?`,
  `MinutesSourceInfo.session?`.
- **Migration** : une, `meetings.0007_session_log`, ajout seul, tables propres au poste. Empreintes dans ta note.
- **Droit** : une méthode d'écriture nouvelle des réunions, non captée. Aucune capacité nouvelle.
- **Taille : L.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet.
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Écris ta note : lignes couvertes, fichiers, commandes et résultats chiffrés, choix à confirmer, passages, phrases du guide
   reçues, limites, et ce que r2-source et r3-avant devront lire.
4. Pousse ta branche.
5. Termine par un message court : branche, hash complet de la tête, statut.
