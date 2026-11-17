# Correction AUDIO — Arrêt média et conservation

- **Branche** : `codex/corrections-audio`
- **UC** : UC-30, UC-31
- **État** : actif — corrections livrées sur branche, intégration et revue du moment C à faire
- **Mission** : corriger QA-003, SEC-002, SEC-003 du registre d’audit indépendant, demande explicite du propriétaire après audit.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/recordings/service.ts`
- `src/backend/modules/recordings/index.ts`
- `src/backend/modules/recordings/migrations.ts`
- `src/backend/modules/recordings/purge*.ts`
- `tests/unit/audit-audio*.test.ts`
- `tests/integration/audit-audio*.test.ts`
- `tests/unit-web/audit-audio*.test.ts`
- `tests/e2e/audit-audio*.spec.ts`
- `src/core/recordings/retention.ts`
- `src/renderer/features/recordings/MeetingRecordingPanel.tsx`
- `src/renderer/features/recordings/RecordingsPage.tsx`
- `src/renderer/features/recordings/capture*.ts`
- `docs/chantiers/CORR-AUDIO.md`

## Contrats et limites

Réutiliser les services et protections existants. La coordination conserve les contrats publics `src/core/contracts/**`, `src/backend/modules/types.ts`, `src/backend/app/backend-app.ts`, main/preload et dépendances. Proposer toute évolution de port avant de modifier ses appelants. Aucun accès aux profils personnels, aucune publication ; les sources et preuves de l’audit initial restent immuables.

## Validation

Reproductions indépendantes du dossier d’audit, cas nominaux témoins et tests ciblés de non-régression ; typage puis campagne de l’assemblage par la coordination. Pas de suppression d’assertion ou de protection. Les essais Windows matériels restent distincts.

## Journal

2026-10-12 — Attribution proposée avant code. Sources antérieures : révision 6d2fb072 ; aucune autre branche applicative concurrente hors ascendance identifiée par la revue indépendante.

2026-10-12 — Lancement autorisé après revue indépendante : aucun chevauchement trouvé ; attribution statique vérifiée. Les corrections ne sont pas encore intégrées ni validées.

## Livraison locale du 12 octobre 2026

- QA-003 : abonnement aux événements terminaux du `MediaRecorder` dès sa création ; promesse d’arrêt unique, arrêt tardif idempotent, erreur visible, micro libéré. Une fin spontanée annonce « Capture interrompue », fige la durée côté écran et espace, conserve le dernier morceau et laisse conserver/abandonner. Une erreur de création libère aussi le micro et abandonne la capture armée.
- SEC-002 : migration additive `recordings.0009_audio_purge`, file de purge propre au poste ; décision de retrait durable avant suppression physique. Les fichiers encore présents restent inaccessibles, visibles « suppression physique en attente » et sont retentés à la réouverture, même sans règle automatique, ou à l’application d’une règle. Les anciennes suppressions logiques sont reprises. Bilan et historique distinguent demande, échec, suppression effective ; contrôle de chemin avant retrait. Une transcription garde sa suppression et son historique dans la même transaction.
- SEC-003 : notice corrigée : accords, originaux, transcription et conservation restent propres au poste ; publication explicite et règles distinctes pour les copies partagées.
- Contrat commun : deux champs optionnels demandés et livrés par COORD (`6162e1ce`), `RecordingSummary.audioPurgePending` et `RetentionRun.pending`. Le contrat est utilisé localement pour le typage, mais n’appartient pas au commit AUDIO.

### Vérifications exécutées

Preuves hors dépôt : `/workspace/corrections-project-os-2026-10-12/preuves/audio-*` ; aucune preuve d’audit initial modifiée.

| Commande / preuve | Résultat |
|---|---|
| `npm run typecheck` (`audio-typecheck-4`) | PASS |
| `npm run build` (`audio-build-2`) | PASS ; assemblage complet par COORD encore requis |
| `vitest run audit-audio-purge audit-audio-capture recordings-excerpts access-recordings --maxWorkers=2` (`audio-tests-5`) | 24/24 PASS, 4 fichiers ; six nouveaux cas purge/notice, trois cas cycle média |
| Electron `audit-audio-interruption --workers=1` (`audio-e2e-1`) | 4/4 PASS : arrêt réel de toutes les pistes Chromium en capture et en pause, puis conservation ou abandon ; durée figée, boutons actifs, octets WebM vérifiés |
| Passage nominal backend (`audio-tests-1`) | 95/97 PASS ; faute de nom API dans le nouveau test corrigée et revérifiée ; seule adaptation attendue historique : ajouter la nouvelle table au tableau fermé de `tests/integration/recordings.test.ts:1673`, prise par COORD |
| Partages (`audio-tests-3`) | 34/35 tests historiques PASS ; cas `recordings-shares:1440` bloqué par garde environnementale « Dossier / d’un autre compte ». Nouveau mock EPERM initialement incorrect, corrigé et revérifié dans `audio-tests-5` |
| E2e nominal historique (`audio-e2e-nominal-1`) | Capture/pause/reprise/conservation et fichier WebM vérifiés, puis échec `recordings-micro:173` : ancien libellé du coffre attendu, écart QA-004 déjà audité. 2 autres tests non exécutés (`max-failures=1`). |

Les premiers passages et leurs échecs de mise au point sont conservés. `EACCES` est réellement produit par permissions POSIX et `EPERM` est injecté ; aucun verrou NTFS ni débranchement physique de micro Windows n’a été testé. Linux Electron utilise le faux périphérique Chromium et le lancement de test `--no-sandbox` : aucune preuve d’isolation OS n’est déduite. Captures visuelles : `preuves/audio-captures/`.

L’assemblage final, la revue indépendante du moment C et la campagne complète sont à la coordination ; ces preuves ne déclarent pas UC-30 ou UC-31 entièrement vérifiés.

2026-11-17 — **Clos (D-248)** : corrections présentes dans la tête et couvertes par la vérification complète de D-240 (essai `audit-audio-purge`) ; l’en-tête « livré localement ; revue et intégration de l’assemblage en attente » est périmé.
