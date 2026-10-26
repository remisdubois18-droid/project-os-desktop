# V8b2 — Vérification V8b2 : essais de bout en bout, fichiers de spec M à Z

- **Branche** : `claude/v8b2-e2e-m-z` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : preuve d'intégration (CLAUDE.md « Restitution »)
- **État** : lancé le 2026-10-26 par ORCH (vague 30)
- **Estimation** [H] : 0,3 à 0,8 $, surtout de l'attente de tests.

## Mission

**Passe V8 (après SEC-D1, E2E-ELEC, SCR-E6)** : vérification sans correctif de l'assemblage `claude/scr-integration` sur la **tête finale** (après les vagues 21 à 29, dont les durcissements REP-IMP-3, 4 et 5 de la réplication des imports, P4F, P4G et les correctifs d'ORCH) (descripteurs Redmine, GitLab, OpenProject ; profils d'import ; clé externe ; écran public et diapositives ; dossier partagé ; réplication des imports REP-IMP-2). La passe anticipée V7 (tête `d21f0844`) avait trouvé seulement les échecs connus et un essai e2e factice corrigé (`sec2b-import-dossier`) : cette passe confirme la tête définitive.

1. `npm ci --ignore-scripts` ; `node scripts/build.mjs` ; liste les fichiers `tests/e2e/*.spec.ts` dont le nom commence par une lettre de **m à z** (insensible à la casse) ; exécute-les **tous** avec `node scripts/run-e2e.mjs <fichier>` (un fichier à la fois, ou par groupes si le lanceur le permet), sans en omettre un seul.
2. Pour un échec : relance le fichier seul une fois ; si l'échec persiste, c'est un échec réel (cause, capture de la sortie) ; si c'est le lancement d'Electron, note-le comme instabilité.
3. Compte : fichiers, essais passés / échoués / ignorés (et pourquoi : composants facultatifs absents).

Règles : **aucune correction de code** (tu ne modifies que le rapport et ta fiche) ; pour chaque échec, la **cause** (fichier:ligne, message réel) et si l'échec est **connu** ou **nouveau**. Échecs connus avant cette vague : 7 essais vitest du lecteur OneNote (`documents-one` ×4, `formats-pieces` ×2, `formats-matrix` ×1) et 1 e2e `documents-one.spec.ts:18` ; instabilité de lancement d'Electron (« failed to install correctly ») en début de passe : relance le fichier seul et note-le. **Tu ne peux pas conclure « vérifié » sur un essai que tu n'as pas exécuté** : liste ce qui n'a pas tourné et pourquoi. Colle les sorties réelles résumées, aucun chiffre inventé.

## Fichiers attribués (seuls modifiables)

- `docs/revue/VERIFICATION_V8B2_2026-10-26.md`
- `docs/chantiers/V8b2-*.md` (cette fiche)



Exigences ajoutées pour la passe finale : pour les e2e, **ne lance plus `node node_modules/electron/install.js` à la main** : après `npm ci --ignore-scripts`, c'est `scripts/ensure-electron.mjs` (appelé par `scripts/run-e2e.mjs` et par le script `pretest`) qui prépare le binaire ; toute erreur « Electron failed to install correctly » qui subsiste est un **échec de E2E-ELEC** à rapporter avec le message complet ; relance **isolément** tout fichier en échec et note s'il passe (instabilité) ou non (échec réel) ; rejoue en plus `tests/e2e/sec2b-import-dossier.spec.ts` et `tests/e2e/slides*.spec.ts` / `tests/e2e/seance*.spec.ts` s'ils existent (écran public et diapositives), seuls, une seconde fois.

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B), passe V8 après la fusion de SEC-D1, E2E-ELEC et SCR-E6.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
2026-10-26 — V8b2 : passe exécutée sur 067d757 (SHA vérifié) : 70 fichiers m–z, 102 passés / 0 échoué / 1 ignoré (`vault.spec.ts:89`, exécutable empaqueté absent) ; rejeu isolé de sec2b-import-dossier et des essais meetings-* / scr-seance : 8 passés ; une erreur réseau transitoire du téléchargement d'Electron en début de passe (rapportée) ; rapport `docs/revue/VERIFICATION_V8B2_2026-10-26.md`. (La ligne antérieure, copiée de V7b2-final sur 2147f29, est remplacée.)
