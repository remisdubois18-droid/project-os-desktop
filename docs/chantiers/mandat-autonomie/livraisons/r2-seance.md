# Livraison r2-seance — repères de séance posés par la console ; intervenant et propos non recueillis dans le compte rendu (mandat D-288, vague 7, CH-353)

- Branche `claude/mandat-r2-seance`, base `1362d06fbae6774dc3b57edd9c64d217ba79558a` (consigne `consignes/r2-seance.md`, cadrage
  `cadrage/v7-reunions.md` ; une tranche = une conversation, D-292). Historique complet récupéré (`git fetch --unshallow`,
  `990da057` présent) : la garde UI-SOMBRE a été jouée.
- Décisions du propriétaire respectées : **D-288** points 2 et 4 (passage associé à la réunion, à son instant et, quand le fichier le
  dit, à l'intervenant ; auteur inconnu laissé sans nom ; intervalle manquant marqué, aucun propos inventé) ; **D-42** (points et
  diapositives indépendants : deux natures d'entrée du journal) ; **D-289 Q4** (poste seul) ; **D-300** : aucun réglage « transcrire à
  la clôture », rien n'est déclenché seul ; **R-31** inchangée (aucun enregistrement, aucun envoi ; le journal ne garde aucune donnée
  vocale).
- Données fictives dans tous les essais (Claire, Marie Martin, Paul Durand ; « COPIL-v2.pdf » fabriqué).
- **Statut : livré sur la branche, non intégré.** Des essais figés hors de mes fichiers attendent les passages de la coordination
  (section « Passages demandés ») ; « terminé » attend l'intégration et la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Claire tient sa réunion comme d'habitude (Suivant, diapositives) pendant que le micro du poste enregistre : à la transcription, chaque
point a déjà son repère dans le texte parlé, avec l'heure du passage au point ; elle retire ceux qui ne vont pas, et ils ne reviennent
pas. Dans le brouillon « Le texte parlé », les intervenants nommés par le fichier sont repris (« Paul Durand : … ») et les moments non
enregistrés sont dits au bon point (« Propos non recueillis de 10:12 à 10:19 (pause) »).

## Lignes couvertes et preuves

| Ligne | Preuve |
|---|---|
| **RD-2c** (repères de séance proposés, que la personne peut retirer ; manuels gardés) ; UC-30, UC-32 | unit `mandat-r2-seance-journal` (19 à la tête `f7ca0a177`, 21 après la relance 1 : heure → instant sans intervalle, avant la capture, pause fermée et pendant la pause, recalage sur `atMs`, panne ouverte, interruption datée, interruption sans heure, capture sans relevé, heures illisibles ; première entrée, point courant au début à 0:00, retour au point ignoré, manuel prioritaire, retiré exclu, fin du texte, point retiré de l'ordre du jour, interruption sans heure ; heure de chaque repère ; repère de séance au même instant qu'un manuel ; entrée trop ancienne ; pièce projetée ; entrée répétée ; borne ; relance 1 : entrée réécrite après 4 h, entrées utiles à une capture) ; intégration `mandat-r2-seance` (journal écrit, nom et empreinte relus, relu après réouverture, entrée répétée non récrite, aucune trace au Journal ; refus : pièce ou point d'une autre réunion, nature incomplète, champ inconnu ; repères calculés avec pause ; manuel prioritaire ; retrait gardé après réouverture, aussi pour un repère manuel retiré ; manuel reposé sur un point refusé ; transcription importée : capture nulle, aucun repère de séance) ; unit-web `mandat-r2-seance-ecrans` ; e2e (a) |
| **RD-2f** (heure de séance) | journal horodaté par le service ; « posé par la séance (passage au point à 10:14) » (unit-web, e2e (a)) |
| **RD-4f**, partie compte rendu (propos non recueillis au point concerné, aucun propos inventé) | unit `mandat-r2-seance-texte` (phrase de la règle unique placée par `atMs`, panne, interruption sans heure à la fin du point courant, pause ouverte puis interruption dite une fois, au brouillon sous le point, « Mes notes » sans phrase ; empreinte) ; intégration (capture avec pause : phrase sous « 2. Budget » ; « Mes notes » sans phrase ; brouillon non périmé) ; e2e (a) |
| Intervenant au compte rendu | unit (« Nom : » au début et au changement, même intervenant continué, passage sans nom jamais « inconnu », texte identique sans intervenant, lecture des passages par le service) ; intégration (VTT : « Marie Martin : … », « Paul Durand : … ») ; e2e (c) |
| Correction gardée à la régénération (r1-regen) | intégration : correction de « Participants », retrait d'un repère, brouillon périmé, régénération : correction gardée, texte parlé changé |
| Accès limité (espace d'équipe simulé), projet clôturé, fichier du projet | intégration : compte en lecture seule `FORBIDDEN`, rien d'écrit ; projet clôturé `FORBIDDEN` avec le message commun ; `projectfile.build` sans refus (tables déclarées propres au poste) ; e2e (b) : console refusée sans interrompre la séance |

**Non couvert ici** (consigne § 1) : source exacte d'une proposition (RD-3c) et suivi du traitement à la clôture (RD-3a, D-300) →
**r2-source** ; modalité et lien, bloc « Avant la séance », notes privées (RD-1a, RD-1b, RD-2g, D-299) → **r3-avant** ; test du micro →
**r3-micro**.

## Changements visibles (justifiés, testés)

- **La console écrit** (principe de B-1 et de r1-public levé par la consigne) : passage à un point, point courant à l'ouverture de la
  Tenue, diapositive affichée, fermeture des diapositives (bouton, ou sortie de la Tenue). Rien n'est montré ; aucun refus ne
  s'affiche ; la séance et la projection continuent (e2e (b)).
- « Compte rendu → Le texte parlé » : compteur « N points sur M ont un repère (K posés par la séance) » (phrase d'avant sans repère de
  séance) ; chaque repère de séance « — posé par la séance (passage au point à HH:MM) » ou « (point en cours au début de
  l'enregistrement, HH:MM) » ; **Retirer le repère** sur chaque repère ; « Aucun repère de séance pour un enregistrement importé : posez
  les repères à la main. » pour un son ou une transcription importés.
- **Retirer le repère** d'un repère posé à la main garde aussi le refus : la séance ne propose plus de repère pour ce point dans cet
  enregistrement (sans journal, rien ne change).
- Brouillon « Le texte parlé » : « Nom : » quand le passage porte l'intervenant ; phrases « Propos non recueillis … » au point concerné.
  Change le texte du brouillon **à la prochaine génération** des réunions dont la transcription porte des intervenants (VTT importé) ;
  un brouillon corrigé garde ses corrections (r1-regen). « Mes notes » ne change pas.
- Ordre de `MinutesSourceInfo.marks` : trié par instant puis par ordre du jour (avant : ordre de lecture de la table).

## Contrat et migration

- Contrat `src/core/contracts/api/meetings.ts`, **ajout seul** : méthode `meetings.logSession { meetingId, kind: 'point' | 'slide' |
  'slides_closed', agendaId?, attachmentId?, slide? }` → `{ written: boolean }` ; types `SESSION_LOG_KINDS`, `SessionLogKind`,
  `SessionLogEntry { at, kind, agendaId, attachmentId, fileName, sha256, slide }`, `SessionCaptureTiming { startedAt, gaps }` ;
  `MinutesSourceInfo.marks[].origin?: 'manual' | 'session'` (le service ne l'écrit que pour `session` : absent vaut manuel, les
  réponses existantes restent égales) ; `MinutesSourceInfo.session?: { entries, capture, refused }` (absent en espace d'équipe).
  Aucune méthode de lecture nouvelle.
- **Ligne proposée pour `docs/CONTRACTS.md` § 8** : « r2-seance (CH-353, mandat D-288) — `meetings` : ajout de `meetings.logSession`
  (journal de séance écrit par la console : passage à un point, diapositive, fermeture ; heure posée par le service, nom et empreinte de
  la pièce relus ; propre au poste, non captée ; `{ written }`) ; types `SessionLogEntry`, `SessionCaptureTiming`, `SESSION_LOG_KINDS` ;
  champs ajoutés `MinutesSourceInfo.marks[].origin` (repère posé par la séance) et `MinutesSourceInfo.session` (journal, capture de
  l'enregistrement retenu, points au repère retiré). Ajout seul. »
- Noyau : `SpokenSegment.speaker?`, `SpokenSource.gaps?` (types internes au noyau, `src/core/meetings/spoken.ts`).
- Migration **`meetings.0007_session_log`** (ajout seul, deux tables **propres au poste**, déclarées dans `stationTables`) :
  `meeting_session_log (seq, meeting_id, at, kind, agenda_id, attachment_id, file_name, sha256, slide)` et
  `meeting_session_mark_refusals (meeting_id, agenda_id, recording_id, refused_at)`. Aucune colonne « transcrire à la clôture » (D-300).
  - empreinte SQL (`INTEGRATED`) : `7e0c6abcb82299aaeec7696e552a72fe6982d8f63a71b3d58f1a1030390114d6` (lectures comprises : la même) ;
  - empreinte du texte (`INTEGRATED_SOURCES`, si la coordination la veut) : `f2780323d7a21419c1b9f1a6a7688c106d18f45a6b0a43d3b9f1635f3099dea9`.

## Fichiers modifiés

Code : `src/core/contracts/api/meetings.ts` ; `src/core/meetings/session-log.ts` (neuf) ; `src/core/meetings/spoken.ts` ;
`src/core/meetings/minutes.ts` (une ligne : `spokenClassification` passe les intervalles) ; `src/core/meetings/fingerprint.ts` ;
`src/backend/modules/meetings/spoken.ts` (`parseSegments`, `readCaptureTiming`) ; `src/backend/modules/meetings/service.ts`
(`spokenState`, `sessionEntries`, `sessionOf`, `logSession`, `minutesSource`, `setSpokenMark` ; ni `generateMinutes` ni ses aides) ;
`src/backend/modules/meetings/migrations.ts` (0007 seulement) ; `src/backend/modules/meetings/index.ts` (gestionnaire,
`uncapturedMethods`, `stationTables`) ; `src/renderer/features/meetings/SessionConsole.tsx` ; `src/renderer/features/meetings/SpokenText.tsx` ;
une entrée `meetings.logSession` dans `src/core/access/catalog.ts`, `domains.ts` (`reunions:edit`), `profiles.ts` (raison) et
`src/backend/modules/sync/recovery-fields.ts` (`station(...)`). Aucune feuille de style (aucune règle nécessaire).
Attentes reprises (lignes nommées seulement) : `tests/integration/mandat-r1-sources.test.ts` l. 181-182 et
`tests/e2e/mandat-r1-sources.spec.ts` l. 128-129 — avant : « Bonjour à tous, nous ouvrons… » et « Le budget révisé est prêt. Je
l'enverrai avant vendredi. » ; après : « Marie Martin : Bonjour à tous, nous ouvrons… » et « Paul Durand : Le budget révisé est prêt.
Je l'enverrai avant vendredi. » (même texte, intervenant repris).
Guide : `docs/guide/09-reunions-enregistrements.md` (§ « Le point courant et le minuteur » : paragraphe « Journal de séance » ;
§ « Choisir comment préparer le compte rendu » : « Où commence chaque point ? » réécrit, intervenants et propos non recueillis ;
« Propos non recueillis » : dernière phrase).
Essais neufs : `tests/unit/mandat-r2-seance-journal.test.ts`, `tests/unit/mandat-r2-seance-texte.test.ts`,
`tests/unit-web/mandat-r2-seance-ecrans.test.ts`, `tests/integration/mandat-r2-seance.test.ts`, `tests/e2e/mandat-r2-seance.spec.ts`,
et son moteur factice `tests/helpers/mandat-r2-seance-stt-stub.cjs` (déplacé de `tests/e2e/` à la relance 1, extension d'attribution CH-353) (un passage par seconde de son : le moteur factice commun ne rend qu'un
passage d'une seconde, qui écarterait à bon droit tout repère posé plus tard ; il n'est pas modifié).

## Commandes exécutées et résultats (Linux, historique complet)

- **Essais rouges d'abord**, sur la base `1362d06f` avec les seuls fichiers d'essai neufs :
  - unit `mandat-r2-seance-journal` : module absent (fichier rouge) ; unit `mandat-r2-seance-texte` : 8 rouges sur 10 (les 2 verts sont
    des gardes de non-régression : texte sans intervenant inchangé, empreinte sans intervalle inchangée) ;
  - intégration `mandat-r2-seance` : **11 rouges sur 11** (« Opération inconnue : meetings.logSession », intervenant absent) ;
  - unit-web `mandat-r2-seance-ecrans` : 5 rouges (compteur, origine, `slideLogEntry` absente) ;
  - e2e `mandat-r2-seance` : **2 rouges sur 2**, joué sur la base construite à part (worktree jetable, `node scripts/build.mjs`).
- Essais neufs, tête `f7ca0a177` : unit **29 / 29** (journal 19, texte 10), unit-web **6 / 6**, intégration **11 / 11**, e2e **2 / 2** (après la relance 1 : voir la section « Relance 1 »).
- Unit voisins et unit-web (`c1-texte-parle`, `meetings-merge`, `minutes-*`, `migrations-frozen`, `acces-lecture-seule-regle`,
  `equipe-droits-*`, `f1a-*`, unit-web `c1-compte-rendu-choix`, `mandat-b1-console`, `mandat-r1-*`) : 46 fichiers, **703 verts, 2 sautés,
  7 rouges attendus** (passages 1 et 2 : `migrations-frozen` complétude ; `acces-lecture-seule-regle` ; `equipe-droits-g1a-compilation`,
  `-s2b-totaux`, `-s2c-liste` ×2, `-s2c-relecture-2b`).
- Intégration voisine (`c1-*`, `meetings*`, `mandat-r1-*`, `mandat-r2-seance`, `f1a-*`, `sav-anon-*`, `recovery-fields-inventory`,
  `acces-canaux-reunion`, `equipe-droits-g1a-sens-inchange`) : 38 fichiers, **461 verts, 1 sauté, 2 rouges attendus** (passages 3 et 4 :
  `acces-canaux-reunion` G1, `sav-anon-inventaire` table nouvelle). `mandat-r1-sources` vert avec les attentes reprises.
- e2e (`node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off`), `mandat-r2-seance` et les dix
  voisins de la consigne (`mandat-b1-console`, `mandat-r1-public`, `mandat-r1-sources`, `mandat-r1-regen`, `c1-compte-rendu-choix`,
  `meetings-slides`, `mandat-b4-dossier-seance`, `w3-3-reunion-assistee`, `scr-seance-compte-rendu`, `providers-meeting-source`) :
  **22 verts sur 23** au premier passage ; le rouge (`w3-3`, l. 443 : « 2 points sur 4 ont un repère (1 posé par la séance) » au lieu de
  « 1 point sur 4 a un repère. ») était **vert sur la base** construite à part : il révélait un défaut de la tranche (repère de séance au
  même instant qu'un repère manuel, qui lui prenait son texte au classement), **corrigé** (choix 3, essai unitaire, mutation rouge).
  Rejeu après la correction : `w3-3`, `mandat-r2-seance`, `mandat-b1-console`, `scr-seance-compte-rendu` : **8 verts sur 8**.
- Après les reprises de relecture : 12 fichiers voisins directs (intégration `c1-compte-rendu-choix`, `mandat-r1-*`, `mandat-r2-seance`,
  `meetings` ; unit `mandat-r2-seance-*`, `c1-texte-parle`, `minutes-fingerprint` ; unit-web `mandat-r2-seance-ecrans`,
  `c1-compte-rendu-choix`, `mandat-b1-console`) : **170 verts sur 170**.
- `npm run typecheck` : propre. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` (statique) : aucun chevauchement.
- `node docs/guide/verifier-guide.mjs` (joué sans `test-results/screens` partiel) : 3 erreurs du chapitre 04 (liens « … » et
  « adresse »), **identiques sur la base** ; rien pour le 09.
- Environnement : `build/access` absent du poste de la session (seuls `build/one` et `build/sheetjs`) ; les e2e joués avec
  `PROJECT_OS_REQUIRE_ACCESS=1` n'en ont pas eu besoin.

## Mutations (une à la fois, restaurée par `git checkout -- <fichier>`)

| Mutation | Effet (unit journal + texte + intégration) |
|---|---|
| repère manuel remplacé (`manual` ignoré dans `sessionMarks`) | rouge (2) |
| repère retiré reproposé (`refused` ignoré) | rouge (3) |
| pauses non retirées (intervalles ignorés dans `recordingOffsetMs`) | rouge (8) |
| intervenant perdu (`parseSegments` sans `speaker`) | rouge (2) |
| phrase d'intervalle écrite en dur au lieu de `gapSentences` | rouge (2) |
| clé `gaps` de l'empreinte écrite sans intervalle (liste vide) | rouge (1 : « sans intervalle : aucune clé ») |
| repère de séance gardé au même instant qu'un repère manuel | rouge (1) |

## Commits

- `95b2f0f12f7fcf700c12e4e9c478d67fd92404dc` — étape 4.1 (règle pure, types du journal)
- `c5b1953a40be784409feff558b49ad5c55452883` — étapes 4.2 et 4.3 (`logSession`, service, migration 0007, droits)
- `73a6a275544a623e22e2d8ecf4a902cd1bbc5790` — étapes 4.4 et 4.5 (texte parlé, console, écrans, attentes reprises, guide, essais)
- `b0475e160e8bf78358a9dbbd5d2a4e07bea76039` — reprises de relecture et de `w3-3` ; note
- la note complétée de ses hashes (commit suivant, tête de branche)

## Relecture indépendante (agent en lecture seule, code et consigne, sans mes conclusions)

Aucun défaut bloquant. Retenus et corrigés : (2) `slides_closed` écrit à la sortie de la Tenue sans diapositive réellement notée →
drapeau « diapositive notée » ; (3) repère à 0:00 tiré d'une entrée de la veille → l'entrée avant la capture ne compte que si elle a
moins de 4 heures (`SESSION_START_WINDOW_MS`, essai unitaire ajouté) ; (4) écriture inutile en espace d'équipe → rien n'est écrit
(`{ written: false }`, sans refus ; essai d'intégration repris) ; (6) e2e trop lâche → la phrase de pause est ancrée sous « 1. Accueil »
sans titre de point intermédiaire.
Non retenus, écrits ici : (1) brouillon déjà généré en « texte parlé » **sur une capture avec intervalle** (r1-sources) : la clé `gaps`
entre dans l'empreinte, le brouillon est dit « Données modifiées depuis la génération » et doit être régénéré avant publication (son
contenu change vraiment : la phrase s'ajoute ; les corrections sont gardées, r1-regen). Brouillons sans intervalle : inchangés. Limite
écrite, choix 7 ; (5) et (7) : choix 4 et 6 ci-dessous.

## Choix de la session, à confirmer

1. **Journal de séance** (lecture de la coordination) : heure du service, point, pièce de la réunion (nom et empreinte relus), diapositive ;
   ni note, ni titre, ni image, aucune donnée vocale ; table propre au poste, gardée avec la réunion ; **borne : 5 000 entrées par
   réunion**, au-delà rien n'est noté (`{ written: false }`), la séance continue. Une entrée identique à la précédente n'est pas récrite.
2. **Entrées écrites** : point courant à l'ouverture de la Tenue et à chaque changement ; diapositive à chaque changement après
   l'ouverture ; fermeture (bouton « fermer » des diapositives, ou sortie de la Tenue après une diapositive notée). **La console ne
   distingue pas une répétition** (la répétition se fait dans « Préparation », hors console) : rien n'est écrit pendant une répétition.
   Diapositive d'un document du projet : numéro seul, sans pièce ni version (choix B-4 gardé).
3. **Repère de séance** : première entrée dans le point après le début de la capture ; point courant au début (entrée de moins de
   4 heures avant) : 0:00 ; heure → instant pauses retirées et recalé sur `atMs` ; point changé pendant une pause : instant de la reprise ;
   rien après une interruption sans heure, ni après le début d'un intervalle resté ouvert, ni au-delà de la fin du texte ; capture sans
   relevé des intervalles (`gaps` nul) : aucun repère ; son ou transcription importés : aucun ; **un repère de séance au même instant
   qu'un repère manuel n'est pas proposé** (au classement, le dernier point de l'ordre du jour prendrait le texte du point repéré à la
   main). Calculé **à la lecture**, jamais écrit.
4. **Retirer le repère** garde le refus pour le point et l'enregistrement, **que le repère soit de séance ou manuel** : sinon retirer un
   repère manuel ferait apparaître un repère de séance à sa place. Un repère manuel reposé ensuite est gardé.
5. **Écriture par `callIfAllowed`** (droit absent : aucun appel) ; refus et pannes avalés ; aucune annonce.
6. **Phrase d'intervalle** classée par son `atMs` comme un passage, avant un passage au même instant : une pause pendant laquelle on a
   changé de point va au **nouveau** point ; une interruption tombe à la fin du point courant.
7. **Empreinte** : clé `gaps` seulement s'il y a des intervalles (limite de la relecture n° 1 ci-dessus).
8. **Intervenant** : seulement en « texte parlé » ; « Nom : » au début du texte d'un intervenant et à chaque changement (nouveau
   paragraphe), après une phrase d'intervalle aussi ; passage sans nom : aucun nom ; nom de plus de 200 caractères ignoré.
9. **Espace d'équipe** : `logSession` n'écrit rien (sans refus) ; `MinutesSourceInfo.session` absent.
10. `meetings.logSession` : écriture des réunions (`reunions:edit`), `item('meetingId')`, non captée, `station(...)` ; aucune capacité
    nouvelle ; projet clôturé ou réunion annulée : refus du service (`assertContentWritable`).
11. Aucun stockage « transcrire à la clôture » (D-300 : r2-source).

## Passages demandés à la coordination

1. `tests/unit/migrations-frozen.test.ts`, `INTEGRATED` (après `meetings.0006_minutes_generated_base`, l. 376) :
   `'meetings.0007_session_log': '7e0c6abcb82299aaeec7696e552a72fe6982d8f63a71b3d58f1a1030390114d6',` (facultatif, `INTEGRATED_SOURCES` :
   `f2780323d7a21419c1b9f1a6a7688c106d18f45a6b0a43d3b9f1635f3099dea9`).
2. Droits (une écriture nouvelle des réunions, ouverte par la Modification) :
   - `equipe-droits-s2b-totaux.test.ts` : `TOTAL` 683 → **684** ; `'rubrique reunions'` 38 → **39** ;
   - `equipe-droits-s2c-liste.test.ts` : `'rubrique reunions'` 37 → **38** ; 194 → **195** écritures ; partage hors S2c-1 86 → **87** ;
     libellés des `it` à suivre ;
   - `equipe-droits-s2c-relecture-2b.test.ts` : place `rubrique reunions`, 37 → **38** (raison écrite dans `profiles.ts`) ;
   - `equipe-droits-g1a-compilation.test.ts` (`reunions:edit`, l. 121-124) : ajouter `'meetings.logSession'` après
     `'meetings.generateMinutes'` ;
   - `tests/unit/acces-lecture-seule-regle.test.ts` (l. 65-76) et `src/core/access/partial-write.ts` (`MEETING_WRITES`) : ajouter
     `'meetings.logSession'` (comme `setSpokenMark`), 40 → **41** (à confirmer : sinon refusée au compte partiel).
3. `tests/integration/acces-canaux-reunion.test.ts` (G1, l. 877-991) : `'meetings.logSession': 'minutes',`.
4. Export anonymisé (`tests/integration/sav-anon-inventaire.test.ts`, `anonymize.ts`, `backup/export.ts`) : ajouter
   `meeting_session_log` et `meeting_session_mark_refusals` à `TABLES_FIGEES`. Classement proposé :
   - `meeting_session_log` : colonnes techniques sauf `file_name` (nom de fichier libre) ; **proposition prudente** :
     `STATION_ONLY_TABLES` (`backup/export.ts`) et `HORS_EXPORT` (jamais dans un export, gardée par la sauvegarde complète) ; sinon
     `file_name` classée texte libre dans `INVENTAIRE` ;
   - `meeting_session_mark_refusals` : techniques (comme `meeting_spoken_marks`) ;
   - **noms des intervenants** recopiés dans les brouillons et versions publiées (`meeting_minutes_drafts.sections`,
     `meeting_minutes.sections`, « Nom : ») : texte libre déjà traité comme tel ? À vérifier par la coordination ; sinon les traiter comme
     des noms (même constat que r1-sources, passage 7, pour `recording_transcripts.segments[].speaker`).
   - Règle croisée pour S36-a : le dossier du projet ne prend ni `meeting_session_log` ni `meeting_session_mark_refusals`.
5. `tests/unit/f1a-classement-tables.test.ts` : vert (les tables propres au poste n'entrent pas dans le fichier du projet ; vérifié par
   `projectfile.build` en intégration). `recovery-fields-inventory` : vert.
6. `docs/CONTRACTS.md` § 8 : ligne ci-dessus (section « Contrat et migration »).
7. Transferts P-6 (EQUIPE-DROITS, SD) pour les quatre entrées `meetings.logSession` (consigne).

## Phrases du guide pour la coordination

Aucune reçue d'autres tranches à ce jour (r3-micro passe par la coordination). Seul le guide 09 est touché, et il est à cette tranche.

## Questions pour le propriétaire

Aucune nouvelle : les choix ci-dessus sont des lectures de la coordination, prudentes et réversibles (« à confirmer »).

## Ce que r2-source et r3-avant devront lire

- **r2-source** : `src/core/meetings/session-log.ts` (`recordingOffsetMs` pour l'instant d'une proposition, `projectedAt` pour la pièce
  projetée et son empreinte à l'instant) ; `MinutesSourceInfo.session` (journal, capture, refus) et `marks[].origin`, sans méthode de
  lecture nouvelle. Le compteur « (K posés par la séance) » vient de `marksSummary` (`SpokenText.tsx`).
- **r3-avant** : la console (`SessionConsole.tsx`) écrit désormais le journal (bloc « Journal de séance (r2-seance) » : trois effets) ;
  la migration suivante est `meetings.0008_…` ; le guide 09 a un paragraphe « Journal de séance » sous « Le point courant et le minuteur ».

## Relance 1 (moment C, consigne `consignes/r2-seance-relance1.md` sur `116589396`, verdict « prête avec corrections »)

**D1 — repère 0:00 perdu après une Tenue ouverte longtemps avant.** Choix retenu : le service **réécrit** une entrée identique à la
précédente quand celle-ci a plus de 4 heures (`sameAsLast(…, at)` avec `SESSION_START_WINDOW_MS`, la même fenêtre que la règle du 0:00 :
une seule constante). La règle du 0:00 n'est pas changée. Chemin de la relance (Tenue à 8:00 sur « Accueil », retour à 14:00, capture à
14:00:05) : « Accueil » à 0:00. Essais : unitaire (répétition avant et après 4 h ; repères du chemin, avec et sans l'entrée de 14:00) ;
intégration (entrée de 11:00 non écrite, de 14:00 écrite ; repères `Accueil` 0 et `Budget` 3 s). Mutation (fenêtre ignorée) : rouge (2).

**D2 — projet prêté ou donné.** Garde retenue dans `logSession` : `projectWriteRefusal` (projet clôturé, archivé ou supprimé : `FORBIDDEN`,
message commun) et réunion annulée (`IMMUTABLE`), **sans** `projects.assertWritable`, donc sans la garde du projet prêté ou donné (le
journal est propre au poste, jamais répliqué ni transporté). Console : prop `editable` (défaut vrai) ; faux, aucune écriture
(`sessionLogEnabled`). **Passage** : `SessionPanel.tsx` l. 234 doit transmettre `editable={detail.editable.content}` (fichier hors de ma
liste). Essais : intégration (projet donné à Marie, montage `f3-montage` : `meetings.updateNotes` demande la confirmation, `logSession`
écrit sans demande ; réunion annulée refusée ; projet clôturé refusé) ; unit-web (`sessionLogEnabled`). Mutations : garde du prêt remise,
réunion annulée acceptée, console qui écrit sans `editable` : rouges (1 chacune).

**D3 — reprise de la projection notée.** `nextSlideLog` (pur) : toute position remise par le volet est notée, reprise comprise ; la
position gardée en mémoire (même objet qu'à l'ouverture, jamais affichée) ne l'est pas ; la fermeture seulement après une diapositive
notée ; état remis à zéro à la sortie de la Tenue. Essais : unit-web (reprise, répétition, fermeture, fermeture sans diapositive) ; e2e
(a) : après la relance de l'application, « Reprendre la projection » → `point`, `slide:2` (COPIL-v2.pdf) au journal, puis fermeture →
`slides_closed`. Mutation (reprise non notée) : rouge.

**D4 — guide 09.** Phrase corrigée : seuls **Suivant** et **Précédent** changent de point ; Page suivante et la télécommande changent la
diapositive. Ajouts : un passage sans nom qui suit un passage nommé ouvre un paragraphe sans nom ; un brouillon dont seuls les intervenants
changeraient n'est pas dit « modifié depuis la génération » (l'empreinte ne lit que l'empreinte du texte, `textSha256`, pas les noms).

**D5 — note et passages.**
- Nombre d'essais unitaires du journal : **19** à `f7ca0a177` (la note disait 17), **21** après la relance. Recomptés par fichier :
  journal 21, texte 10, unit-web 8, intégration 15, e2e 2.
- **Borne** : les plus **récentes** restent (avant l'insertion, retrait de tout ce qui dépasse 4 999 entrées pour la réunion ; lecture des
  5 000 plus récentes). Essai d'intégration : 5 000 entrées anciennes, une nouvelle → 5 000 lignes, la plus ancienne retirée, la nouvelle
  gardée. Mutation (aucun retrait) : rouge.
- **Renvoi limité** : `MinutesSourceInfo.session.entries` ne porte plus que les entrées utiles à la capture retenue
  (`entriesForCapture` : depuis `started_at` − 4 h, plus la dernière entrée de diapositives d'avant si aucune de la fenêtre ne précède le
  début) ; sans capture retenue (aucun enregistrement, son ou transcription importés) : aucune entrée. Sans risque pour r2-source : les
  repères calculés sur ces entrées sont ceux calculés sur tout le journal (essai unitaire), et la pièce projetée pendant la capture est
  retrouvée. Limite pour r2-source : la pièce projetée **avant** `started_at` − 4 h, ou pour une réunion sans capture, n'est pas rendue
  (r2-source lit alors `presented` de B-4). Poids mesuré d'un journal plein avant la limite : 5 000 entrées de diapositives ≈ 1,16 Mo de
  JSON, 5 000 passages de point ≈ 0,81 Mo, à chaque `minutesSource`, `setSpokenMark` et `setMinutesMode`. Mutation (journal entier rendu) :
  rouge. Changement visible pour l'e2e : le journal n'est relu qu'une fois l'enregistrement transcrit.
- **Correction gardée** renforcée : note d'un point corrigée **dans « Faits »** (hors texte parlé) et « Participants », puis retrait d'un
  repère (le texte de « Budget » et la phrase de la pause passent à « Accueil ») : régénération, les deux corrections gardées, la phrase
  de la pause sous « 1. Accueil ».
- **Export anonymisé — classement précis** (lecture de `anonymize.ts`) : les sections des brouillons et des versions publiées
  (`meeting_minutes_drafts.sections`, `meeting_minutes.sections`) ne sont **pas** des colonnes de personnes : elles ne passent que par le
  remplacement général, qui ne remplace que les noms **relevés** (comptes, `meeting_participants.name`, colonnes `PERSON_NAME_COLUMNS` et
  `PERSON_NAME_TABLE_COLUMNS`, champs `person`). Un intervenant d'un VTT qui n'est ni un compte ni un participant (par exemple « Paul
  Durand » d'un COPIL d'un partenaire) **sort en clair** dans ces sections, comme dans `recording_transcripts.segments` (constat de
  r1-sources, passage 7). Règle proposée, une seule pour les deux : relever comme nom (`orphan(...)`, boucle des colonnes de personnes,
  `anonymize.ts` l. 776-779) chaque `speaker` non vide des passages JSON de `recording_transcripts.segments` ; le remplacement général le
  remplace ensuite dans les transcriptions, les brouillons et les versions publiées. Forme proposée : une constante
  `PERSON_NAME_JSON_COLUMNS = { recording_transcripts: { segments: 'speaker' } }` lue par la même boucle, et un cas d'essai dans
  `sav-anon-inventaire` (VTT importé, brouillon « texte parlé », export anonymisé : « Paul Durand » absent).
  `meeting_session_log.file_name` : nom de fichier saisi par la personne (peut porter un nom) → **proposition** : table dans
  `STATION_ONLY_TABLES` (`backup/export.ts`) et `HORS_EXPORT` (jamais dans un export, gardée par la sauvegarde complète) ; à défaut,
  `file_name` classée texte libre dans `INVENTAIRE`. `meeting_session_mark_refusals` : techniques.
- **Passage manquant — raisons de `meetings.setSpokenMark`** (devenues fausses : le retrait écrit aussi un refus) :
  - `src/backend/modules/sync/recovery-fields.ts` l. 156 :
    `'meetings.setSpokenMark': station('n’écrit que des données de ce poste : les repères de point (`meeting_spoken_marks`) et, au retrait, le refus du repère de séance (`meeting_session_mark_refusals`), propres au poste'),`
  - `src/core/access/profiles.ts` l. 458 :
    `'meetings.setSpokenMark': 'meetings/service.ts, `setSpokenMark` : pose, déplace ou retire (`startMs: null` : `DELETE` du repère et `INSERT OR IGNORE` du refus dans `meeting_session_mark_refusals`, la séance ne le reproposera plus) le repère du début d’un point dans un enregistrement ; données propres au poste, détail d’un point.',`
  (numéros de ligne de `service.ts` à la tête : `setSpokenMark` l. 1628-1657, `DELETE` l. 1638, refus l. 1640 ; vérifié : ni
  `equipe-droits-s2c-relecture-2b` ni `recovery-fields-inventory` ne citent ces deux textes.)
- **Nouveau passage** : `src/renderer/features/meetings/SessionPanel.tsx` l. 234 : `<SessionConsole … editable={detail.editable.content}>` (D2).

**Commandes de la relance (Linux, historique complet).**
- Essais neufs : unit journal **21 / 21**, texte **10 / 10**, unit-web **8 / 8**, intégration **15 / 15**, e2e **2 / 2**.
- Unit, unit-web et intégration voisins de la recette § 5, en une exécution (84 fichiers) : **1 174 verts, 3 sautés, 9 rouges attendus**,
  les mêmes qu'avant la relance (passages 1 à 4 : `migrations-frozen`, `acces-lecture-seule-regle`, `equipe-droits-g1a-compilation`,
  `-s2b-totaux`, `-s2c-liste` ×2, `-s2c-relecture-2b`, `acces-canaux-reunion`, `sav-anon-inventaire`).
- e2e voisins de la recette § 5 et `mandat-r2-seance` (11 fichiers, application reconstruite) : **23 verts sur 23** (dont `w3-3`).
- Mutations de la relance (7, une à la fois, restaurées) : toutes rouges.
- `npm run typecheck` : propre ; `npm run lint:boundaries` : conformes ; `npm run lint:overlaps` (statique) : aucun chevauchement ;
  `node docs/guide/verifier-guide.mjs` : 3 erreurs du chapitre 04, identiques sur la base.
- Commits de la relance (D2 et D3 partagent `SessionConsole.tsx` et les essais : un commit pour les deux) :
  - `e897b68ff0a53dd259ee8dba4752c704001120c6` — D1 et D5 (règle, service : réécriture après 4 h, borne, renvoi limité) ;
  - `0e1920e2c1ea29e8137dce65fc6a83c7fd4da219` — D2 et D3 (garde sans prêt, console, essais d'intégration et unit-web) ;
  - `f410506e3c7f339d4d35ca8eedb4234b516fdcca` — moteur factice déplacé dans `tests/helpers/`, e2e de la reprise ;
  - `08bc9c5445ef62c3bf9c13cd011b17a8d7e92d91` — D4 (guide 09) ;
  - la note de la relance (commit suivant, tête de branche).

## Limites

- **Q12** : aucun poste Windows, aucun fichier Office réel, aucun vrai micro, aucun projecteur, aucun moteur réel ; faux micro Chromium,
  moteur factice, Linux sous Xvfb. Recette réelle : « à qualifier ».
- Base de temps : `started_at` est posé avant que l'enregistreur écrive (écart d'une à deux secondes) ; le recalage sur `atMs` le corrige
  après chaque intervalle, pas avant le premier.
- Un seul repère par point : le texte d'un retour au point reste au point d'avant.
- Heures dites selon le fuseau du poste (`localClock`) ; les essais calculent l'attendu avec la même fonction.
- Brouillons « texte parlé » déjà générés sur une capture avec intervalle : à régénérer (voir relecture n° 1).
