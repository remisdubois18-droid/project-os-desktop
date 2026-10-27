# CORR-UC22-CLOTURE-ENR — Clôture : un projet clôturé est en lecture seule aussi pour les enregistrements

- **Branche** : `claude/corr-uc22-cloture-enr` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-22, UC-30
- **État** : lancé le 2026-10-27 par ORCH (vague 36, d'après les réponses du propriétaire à la passe complète : décisions D-47)
- **Estimation** [H] : 1,5 à 3 $

## Mission

La passe complète (UC-22, contre-vérifiée) a relevé : après `projects.close` (statut « clôturé »), le module **Enregistrements** accepte encore, sur une réunion de ce projet, `recordings.recordConsent` (accord d'enregistrement, retrait compris) et `recordings.importAudio`, et les persiste. L'interface ne le propose pas, mais un appel direct de l'API (script, extension, assistant) le permet. Les autres modules (réunions : `meetings/service.ts` l. 259, 517, 1123) appellent `this.s.projects.assertWritable(project)`.

À faire : dans `src/backend/modules/recordings/service.ts`, refuser avec le **même message et le même code** que les autres modules les écritures sur une réunion d'un projet clôturé ou archivé : accord d'enregistrement et retrait, import d'audio, démarrage d'une capture, transcription, partage, rétention appliquée à cette réunion si elle écrit ; **la lecture et l'export restent permis** (bilan et historique consultables, UC-22). Repère toutes les méthodes d'écriture du module (`recordings.*` dans `index.ts`) et traite-les ; dans l'interface, le panneau de capture d'une réunion d'un projet clôturé est désactivé avec une phrase (« Projet clôturé : lecture seule »), en cherchant d'abord comment les autres écrans l'indiquent.

Preuve : essai d'intégration écrit d'abord et constaté rouge (`tests/integration/cloture-enregistrements.test.ts`, nouveau : projet clôturé → refus de chaque écriture, lecture permise ; projet ouvert → comportement inchangé) ; essais existants des enregistrements rejoués verts (`tests/integration/recordings*.test.ts`) ; e2e `recordings.spec.ts` rejoué ; `npm run typecheck` des deux projets.

**Hors mission** : le contrat `recordings`, le catalogue d'accès, la rétention automatique, les autres modules.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/recordings/service.ts`, `src/backend/modules/recordings/index.ts` (uniquement le refus d'écriture sur un projet clôturé ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/renderer/features/recordings/MeetingRecordingPanel.tsx` (uniquement l'état « lecture seule » d'un projet clôturé)
- `tests/integration/cloture-enregistrements.test.ts` (nouveau)
- `docs/chantiers/CORR-UC22-CLOTURE-ENR.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après `docs/revue/PASSE_COMPLETE_2026-10-27.md`.

2026-10-27 — Essai `tests/integration/cloture-enregistrements.test.ts` écrit d'abord : rouge sans correctif (l'accord est accepté sur projet clôturé), vert avec. `service.ts` : garde `assertProjectWritable` (même `projects.assertWritable`, donc même code FORBIDDEN et même message que les autres modules) sur `recordConsent` (retrait compris), `importAudio`, `startCapture` (avant l'accès au micro), `appendCapture`, `pauseCapture`, `resumeCapture`, `stopCapture`, `recoverCapture` (si `keep`), `transcribe`, `extractActions`. Lecture, liste, aperçus, export, `abortCapture` et suppression d'une capture interrompue restent permis. `index.ts` : inchangé (la garde est dans le service, commune à tous les chemins). `MeetingRecordingPanel.tsx` : phrase « Projet clôturé : lecture seule. », démarrage et « conserver » désactivés. Vérifié : typecheck Node + interface, lint frontières, essais `recordings*.test.ts` (118 verts), e2e `recordings` ×2 (5 verts). Pas de pilote visuel V11c pour cet écran : phrase non capturée.

## Demandes au coordinateur

- `src/backend/modules/recordings/shares.ts` (partages R-35) et `RecordingsPage.tsx` (`RecordingCard`) ne sont pas attribués : les écritures de partage sur une réunion d'un projet clôturé et les boutons de transcription/extraction (refusés par le service avec le message commun, mais non grisés) restent à traiter.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
