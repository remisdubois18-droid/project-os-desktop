# V7b1 — Vérification V7b1 : essais de bout en bout, fichiers de spec A à L

- **Branche** : `claude/v7b1-e2e-a-l` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : preuve d'intégration (CLAUDE.md « Restitution »)
- **État** : lancé le 2026-10-26 par ORCH (vague 24)
- **Estimation** [H] : 0,3 à 0,8 $, surtout de l'attente de tests.

## Mission

Vérification **sans correctif** de l'assemblage `claude/scr-integration` après les vagues 21 à 23 (descripteurs Redmine, GitLab, OpenProject ; profils d'import ; clé externe ; écran public et diapositives ; dossier partagé ; réplication des imports REP-IMP-2). Une passe de contrôle est refaite sur la tête finale après REP-IMP-3 ; celle-ci sert à trouver tôt toute régression **sans rapport** avec REP-IMP-3.

1. `npm ci --ignore-scripts` ; `node scripts/build.mjs` ; liste les fichiers `tests/e2e/*.spec.ts` dont le nom commence par une lettre de **a à l** (insensible à la casse) ; exécute-les **tous** avec `node scripts/run-e2e.mjs <fichier>` (un fichier à la fois, ou par groupes si le lanceur le permet), sans en omettre un seul.
2. Pour un échec : relance le fichier seul une fois ; si l'échec persiste, c'est un échec réel (cause, capture de la sortie) ; si c'est le lancement d'Electron, note-le comme instabilité.
3. Compte : fichiers, essais passés / échoués / ignorés (et pourquoi : composants facultatifs absents).

Règles : **aucune correction de code** (tu ne modifies que le rapport et ta fiche) ; pour chaque échec, la **cause** (fichier:ligne, message réel) et si l'échec est **connu** ou **nouveau**. Échecs connus avant cette vague : 7 essais vitest du lecteur OneNote (`documents-one` ×4, `formats-pieces` ×2, `formats-matrix` ×1) et 1 e2e `documents-one.spec.ts:18` ; instabilité de lancement d'Electron (« failed to install correctly ») en début de passe : relance le fichier seul et note-le. **Tu ne peux pas conclure « vérifié » sur un essai que tu n'as pas exécuté** : liste ce qui n'a pas tourné et pourquoi. Colle les sorties réelles résumées, aucun chiffre inventé.

## Fichiers attribués (seuls modifiables)

- `docs/revue/VERIFICATION_V7B1_2026-10-26.md`
- `docs/chantiers/V7b1-*.md` (cette fiche)

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B).

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
2026-10-26 — V7b1 exécutée sur le SHA d21f0844 : 62 fichiers, 83 passés / 1 échoué (connu, `documents-one.spec.ts:18`) / 4 ignorés (composants facultatifs, utilisateur non root). Rapport : `docs/revue/VERIFICATION_V7B1_2026-10-26.md`.
