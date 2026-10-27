# CORR-QA15-JOINWIZARD — Rejoindre une équipe : l'étape « Choisir mon compte et définir mon code » doit toujours s'afficher (QA-15)

- **Branche** : `claude/corr-qa15-joinwizard` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-36, UC-42
- **État** : lancé le 2026-10-27 par ORCH (vague 46), sur la cause établie par INSTAB-TEAM-SETUP (`docs/chantiers/INSTAB-TEAM-SETUP.md`, anomalie QA-15 de `docs/qualite/ANOMALIES.md`). Décisions D-50, D-52.
- **Estimation** [H] : 1 à 3 $.

## Mission

INSTAB-TEAM-SETUP a établi par instrumentation (67 passes, 11 échecs, même signature `team-setup.spec.ts:457`) un **défaut du produit** : `src/renderer/features/team-setup/JoinWizard.tsx:72` pose le marqueur de jonction (`markJoinPending`) ; sans coffre, `sync.join` **ouvre l'espace puis rejette** (jeton non enregistré) ; le `catch` fait `if (mounted.current) clearJoinPending()` (`JoinWizard.tsx:79`). L'accueil n'est démonté que sur l'événement poussé `workspace.changed` (`src/renderer/App.tsx:36-40`, émis par `src/main/main.ts:423`), **sans ordre garanti** avec la réponse de l'`invoke` qui rejette. Si la réponse arrive la première, l'écran est encore monté, le marqueur est effacé, et `finishVisible` (`join-finish.ts`, `isJoinPending()`) ne montre plus jamais l'étape. Effet : la personne reste sans compte (« Aucun compte choisi sur ce poste »), sans l'étape guidée de D-50 (récupérable par « Choisir mon compte »).

Lis `CLAUDE.md`, `docs/chantiers/INSTAB-TEAM-SETUP.md` (journal et demande 1), `docs/chantiers/UC36-C2-ECRANS.md`, `docs/qualite/ANOMALIES.md` (QA-15), puis `JoinWizard.tsx`, `join-finish.ts`, `JoinFinish.tsx`, `src/renderer/App.tsx` (abonnement à `workspace.changed`), `src/main/main.ts` (émission).

À faire (rouge d'abord, puis vert) :
1. **Essai déterministe d'abord** (`tests/unit-web`, pas de `.tsx` : vitest ne les inclut pas) : isole la décision « effacer ou garder le marqueur au rejet » dans une fonction pure (dans `join-finish.ts` ou un module voisin) et écris l'essai qui reproduit l'ordre fautif (rejet reçu **avant** le démontage, espace déjà ouvert) : constaté **rouge**.
2. **Correction** (le moindre changement sûr ; propose mieux si tu en as un et dis pourquoi) : n'effacer le marqueur au rejet que si l'espace **n'a pas été ouvert** (par exemple relire `workspace.current` dans le `catch`, ou distinguer les erreurs survenues après l'ouverture), ou poser le marqueur sur l'événement d'ouverture. Dans tous les cas, **le marqueur ne doit pas dépendre de l'ordre entre la réponse et `workspace.changed`**. Aucune règle de sécurité n'est affaiblie ; ne change ni `sync.join` ni le comportement sans coffre (l'avertissement « Aucun coffre chiffré… » reste affiché).
3. **Preuve en boucle** : `node scripts/build.mjs`, puis `team-setup.spec.ts` rejoué **au moins 30 fois** (une sortie distincte par passe : `--output`) : **0 échec** attendu (avant correction : ≈ 17 %). Cite le nombre exact de passes et d'échecs, avant et après. Rejoue aussi `access-code.spec.ts` et `code-defaut-rattrapage.spec.ts`.
4. Ferme **QA-15** dans `docs/qualite/ANOMALIES.md` (uniquement cette entrée : commit testé, cause, correction, preuve).

**Hors mission** : tout autre écran de C2 ; le fond de C6 (clé de récupération) et de C4 (reverrouillage).

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/team-setup/*` (uniquement `JoinWizard.tsx`, `join-finish.ts`, `JoinFinish.tsx` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/renderer/App.tsx`, `src/main/main.ts` (uniquement si la correction l'exige, le moindre changement ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/unit-web/join-marqueur.test.ts` (nouveau), `tests/e2e/team-setup.spec.ts` (uniquement une attente que la correction rendrait fausse, aucun changement attendu ; passage accordé le 2026-10-27 par ORCH, P-6)
- `docs/qualite/ANOMALIES.md` (uniquement l'entrée QA-15 ; passage accordé le 2026-10-27 par ORCH, P-6)
- `docs/chantiers/CORR-QA15-JOINWIZARD.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après le rapport d'INSTAB-TEAM-SETUP.

2026-10-27 — Base vérifiée `0d9ffaf4165fe71b278ea9c4235d867a9510d14e`. Essai `join-marqueur.test.ts` rouge (2/4) puis vert (4/4). Correction : `shouldClearJoinPending` + relecture de `workspace.current` dans le `catch`. Preuve : avant 30 passes / 3 échecs (p3, p18, p21, ligne 457) ; après 40 passes / 0 échec (build corrigé). `access-code` et `code-defaut-rattrapage` : 1/1 verts. QA-15 fermée.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.

