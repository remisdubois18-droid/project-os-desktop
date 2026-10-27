# AP-P0-T3 — Assistants : reprise de la tranche T3 (accord par assistant et par genre) déjà construite sur la branche d'AP

- **Branche** : `claude/ap-p0-t3` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-41
- **État** : lancé le 2026-10-27 par ORCH (vague 37, d'après les conceptions COLLAB-0-CONFLITS et AP-0-PLAN et les décisions D-47)
- **Estimation** [H] : 6 à 12 $ (relecture hostile comprise)

## Mission

Exécute le **lot 0, tranche P0** de `docs/conception/AP_PLAN_TRANCHES_2026-10-27.md` (§0 écart 2, §3.2). La tranche T3 (accord par assistant et par genre, membres privés `#`, contrôle d'origine de `send`) est **déjà construite mais jamais relue ni intégrée** : branche `origin/claude/chantier-ap-assistants`, commits `e82d974f` (« EN RELECTURE ») et `c25d2496` (« PAUSE »), 8 fichiers, +834 −51 (`git diff --stat origin/claude/scr-integration...origin/claude/chantier-ap-assistants`) : `src/backend/modules/providers/service.ts`, `src/core/contracts/api/providers.ts`, `src/core/providers/consent.ts`, `tests/integration/providers-consent-assistants.test.ts`, `providers-private-members.test.ts`, `providers-run-ledger.test.ts`, `tests/unit/providers-consent.test.ts` et la fiche de conception. **Ne la refais pas : reprends-la** (CTRL-5, P-8).

À faire :
1. **Moment A refait** : `git fetch --all --prune`, relis la note de reprise de la branche (`docs/conception/propositions-2026-10-17/assistants-projet-admin.md`, § « Reprise après l'arrêt général »), vérifie qu'aucune autre branche ne touche `providers`.
2. Crée ta branche depuis la tête de `claude/scr-integration` et **fusionne** la branche d'AP (résous les conflits en gardant les deux côtés ; la tête a avancé, y compris `AssistantsTab.tsx` et `MeetingProposalsPanel.tsx` modifiés par CORR-UC34-ALERTES : ne les touche pas).
3. **Relecture hostile** des 8 fichiers (comme REP-IMP-3) : en plus des « points à juger » de la note de reprise (aperçu admis pour un accord sans source ; second contrôle d'accord après `guard()` ; `spec` porteur de la clé ; annonce P-6 à M pour `providers.transcribe` et les noms `#`), cherche : accord contourné par un appel direct, assistant non accordé qui s'exécute, fuite de clé ou de contenu dans une trace, accord d'un autre compte, double envoi, régression des 24 fichiers d'essai qui appellent `providers.enable` (ils doivent donner un accord par assistant : adaptation limitée à cet ajout, à lister dans le journal). Chaque défaut confirmé : essai rouge, correction, vert.
4. Terminé quand `npm run typecheck` (deux projets), le lint des frontières, **tous** les essais `providers*`, `access*`, `capture-declarations`, `connectors-*` voisins et les e2e `providers*` sont verts, et que tu as lancé `npx vitest run` complet en fond (≈ 15 minutes) et rapporté les comptes (échec connu attendu : `formats-matrix` pour `formats:odb:import` si le composant ODB n'est pas préparé).

Aucun UC passe « vérifié » : au mieux « intégré (Linux), serveur simulé ». Si tu dépasses 1,5 × l'estimation, arrête, commit, pousse, écris l'état.

**Hors mission** : T1, T4, T5, T6 et suivantes (autres tranches du plan), `AssistantsTab.tsx`, `MeetingProposalsPanel.tsx`, `ProvidersPage.tsx`, le catalogue d'accès, `providers.transcribe` (à M : annonce seulement).

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/providers/service.ts`, `src/core/contracts/api/providers.ts`, `src/core/providers/consent.ts` (reprise de T3 et corrections de relecture ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/integration/providers-consent-assistants.test.ts`, `tests/integration/providers-private-members.test.ts`, `tests/integration/providers-run-ledger.test.ts`, `tests/unit/providers-consent.test.ts`
- `docs/conception/propositions-2026-10-17/assistants-projet-admin.md` (uniquement la note d'état de la tranche T3)
- `docs/chantiers/AP-P0-T3.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après les conceptions de la vague 36.
2026-10-27 — Moment A refait : dépôt complété (`fetch --all --prune --unshallow`), `npm ci --ignore-scripts`. Seule `origin/claude/chantier-ap-assistants` touche `providers` (3 commits d'écart, 8 fichiers). Fusion sans conflit sur `9bc7e7e` (aucun fichier de l'écran touché).
2026-10-27 — Relecture hostile : voir « Défauts de la relecture » ci-dessous. D1 confirmé (essai rouge, correction, vert). Aucune adaptation des 26 fichiers d'essai qui appellent `providers.enable` : l'accord par défaut (sans liste) donne « Réunion — actions » et reste valable.
2026-10-27 — Vérifications : `npm run typecheck` (deux projets), `lint:boundaries`, `lint:overlaps` verts ; 88 fichiers d'essai `providers*`/`access*`/`capture-declarations`/`connectors*` : 961 essais verts ; e2e `providers` et `providers-meeting-source` verts (deux passes). Suite complète lancée en fond : comptes dans le rapport de session.

## Défauts de la relecture hostile

- **D1 (confirmé, corrigé)** — `RunLedger.send` comparait l'origine de la requête à `conn.baseUrl`, valeur fournie par l'appelant (`service.ts`, `send`). Une `conn` copiée avec l'adresse d'un second serveur rendait acceptable une requête réécrite, clé en en-tête comprise. Essai rouge : `providers-run-ledger.test.ts`, « relecture hostile D1 » (le second serveur recevait la requête). Correction : comparaison avec `base_url` de la connexion **enregistrée** (`this.row(conn.configId)`). Vert.
- **Points à juger de la note de reprise** : aperçu admis pour un accord sans source (conservé : l'envoi est refusé avant réseau, essais `consentGaps`) ; second contrôle après `guard()` (conservé, deux relectures, essais) ; `spec` porteur de la clé (consigne seule, conservé : à faire respecter par T1/T2, qui consomment le registre, non construits ici) ; annonce P-6 à M : `providers.transcribe` garde son accord d'avant T3 et ses membres `#` (`#secretFor`, `#scrub`) ; à signaler à M.
- **Contrôlés sans défaut** : accord contourné par un appel direct (`checkConsent` placé avant le coffre dans `#prepare`) ; assistant non nommé (refus avant réseau) ; accord d'un autre compte (`provider_configs` est propre au poste, non répliqué) ; double envoi (non modifié par T3) ; clé ou contenu dans une trace (messages d'accord constants, détails sans contenu).

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- **Preuve visuelle** : les défauts viennent de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, captures citées dans `docs/revue/captures-v11/`, scripts de pilotage dans `docs/revue/captures-v11/scripts/`, lancés par `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`). Après correction, relance le pilote concerné, **lis** les nouvelles captures (outil de lecture d'images) et dis ce qui a changé. Ne committe pas de nouvelles captures (dossier hors attribution) : décris-les dans la fiche. Ce n'est pas une recette humaine.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
