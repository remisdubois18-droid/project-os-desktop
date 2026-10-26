# V8a — Vérification V7a (passe finale)-final : typecheck, frontières, chevauchements, suite vitest complète

- **Branche** : `claude/v8a-vitest` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : preuve d'intégration (CLAUDE.md « Restitution »)
- **État** : lancé le 2026-10-26 par ORCH (vague 30)
- **Estimation** [H] : 0,3 à 0,8 $, surtout de l'attente de tests.

## Mission

**Passe V8 (après SEC-D1, E2E-ELEC, SCR-E6)** : vérification sans correctif de l'assemblage `claude/scr-integration` sur la **tête finale** (après les vagues 21 à 29, dont les durcissements REP-IMP-3, 4 et 5 de la réplication des imports, P4F, P4G et les correctifs d'ORCH) (descripteurs Redmine, GitLab, OpenProject ; profils d'import ; clé externe ; écran public et diapositives ; dossier partagé ; réplication des imports REP-IMP-2). La passe anticipée V7 (tête `d21f0844`) avait trouvé seulement les échecs connus et un essai e2e factice corrigé (`sec2b-import-dossier`) : cette passe confirme la tête définitive.

1. `npm ci --ignore-scripts` ; `npm run typecheck` ; `npm run lint:boundaries` ; `node scripts/controle/check-overlaps.mjs --statique` ; `node docs/guide/verifier-guide.mjs` (note le nombre d'écarts).
2. **Suite vitest complète** : `npx vitest run` (la commande de test du dépôt). Compte passés / échoués / ignorés / échecs attendus (`it.fails`).
3. Compare à la liste des échecs connus ci-dessus : tout autre échec est **nouveau** ; pour chacun, la cause et le chantier probable (git log -S sur le fichier).

Règles : **aucune correction de code** (tu ne modifies que le rapport et ta fiche) ; pour chaque échec, la **cause** (fichier:ligne, message réel) et si l'échec est **connu** ou **nouveau**. Échecs connus avant cette vague : 7 essais vitest du lecteur OneNote (`documents-one` ×4, `formats-pieces` ×2, `formats-matrix` ×1) et 1 e2e `documents-one.spec.ts:18` ; instabilité de lancement d'Electron (« failed to install correctly ») en début de passe : relance le fichier seul et note-le. **Tu ne peux pas conclure « vérifié » sur un essai que tu n'as pas exécuté** : liste ce qui n'a pas tourné et pourquoi. Colle les sorties réelles résumées, aucun chiffre inventé.

## Fichiers attribués (seuls modifiables)

- `docs/revue/VERIFICATION_V8A_2026-10-26.md`
- `docs/chantiers/V8a-*.md` (cette fiche)



Exigences ajoutées pour la passe finale : pour les e2e, **ne lance plus `node node_modules/electron/install.js` à la main** : après `npm ci --ignore-scripts`, c'est `scripts/ensure-electron.mjs` (appelé par `scripts/run-e2e.mjs` et par le script `pretest`) qui prépare le binaire ; toute erreur « Electron failed to install correctly » qui subsiste est un **échec de E2E-ELEC** à rapporter avec le message complet ; relance **isolément** tout fichier en échec et note s'il passe (instabilité) ou non (échec réel) ; si `tests/unit/controle-chevauchements-portee.test.ts` échoue sous la charge de la suite complète, relance-le seul et note-le comme instabilité (il passe seul en environ 40 s). Échecs connus : exactement 7 essais vitest (`documents-one` ×4, `formats-pieces` ×2, `formats-matrix` ×1).

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B), passe V8 après la fusion de SEC-D1, E2E-ELEC et SCR-E6.
2026-10-26 — Passe exécutée sur 2147f29 : typecheck, frontières, chevauchements, guide OK ; vitest 7 échoués (tous connus OneNote) + 1 suite Electron instable (passe seule). Rapport écrit.

2026-10-26 — Passe V8a refaite sur 067d757 (nouvelle session) : contrôles statiques OK, vitest 7 échoués (tous connus OneNote, reproduits seuls), rapport mis à jour.

## Demandes au coordinateur

Confirmer que la preuve `formats:odb:import` manquante (ODB non préparé) est bien couverte par l’échec connu `formats-matrix`.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
