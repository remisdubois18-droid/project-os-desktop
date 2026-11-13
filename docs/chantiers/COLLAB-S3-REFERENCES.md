# COLLAB-S3-REFERENCES — Conflits à deux postes, tranche S3 : référence de base portée (A5)

- **Branche** : `claude/collab-s3-references` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-42, UC-19 (références de base et jalons)
- **État** : **livré sur la branche le 2026-10-27, deux essais de `tests/unit/collab-doc-contrats.test.ts` rouges en attente de la demande ci-dessous (fichier non attribué)**. Lancé le 2026-10-27 par ORCH (vague 39, après S1, S2 et DOC-0 : les contrats partagés `capture.ts` et `catalog.ts` sont fusionnés). Décisions D-47, D-48 (« l'état vu par l'auteur fait foi pour une référence de base »), D-51.
- **Estimation** [H] : 3 à 5 $ (observé : S1 0,77 $, S2 1,53 $).

## Mission

Exécute la **tranche S3** de `docs/conception/COLLAB_CONFLITS_2026-10-27.md` (§4.2 ligne A5, §5, §6 « S3 », relecture §7 F4, F5, F7, F9, F10, limites §8), après l'avoir **lue en entier**. Prends S1 et S2 comme modèles (`docs/chantiers/COLLAB-S1-ROLES.md`, `COLLAB-S2-REUNIONS.md`).

Mécanisme (à relire §4.2 avant d'écrire) : au lieu de laisser le point **recalculer** l'instantané d'une référence de base sur son propre état, `baselines.capture` se **journalise sous** une méthode `baselines.apply` (rejeu seul, comme `imports.apply` et, depuis DOC-0, les méthodes « enregistrer » des documents) qui porte l'**instantané tel que l'auteur l'a vu** ; le rejeu insère cette ligne et ne refait aucun calcul. Le patron est `journalUnder` (`src/backend/workspace/call-context.ts`, déjà utilisé par les imports) ; **l'appel doit précéder la première transaction validée** (§6 S3 risque).

À faire (rouge d'abord, puis vert) :
1. **Garde-fous** : schéma strict de `snapshot` (formes de `BaselineItem`, `BaselineMilestone`, budget, sans clé supplémentaire) ; **borne de taille** comme `ImportService.MAX_REPLICATED_BYTES` avec refus clair en français **avant** toute écriture ; `baselines.apply` refusée à l'appel direct (`FORBIDDEN` — le répartiteur répond `UNSUPPORTED` « Opération inconnue » **tant qu'aucun gestionnaire n'existe** : sonde DOC-0 ; écris donc le gestionnaire puis l'essai d'appel direct) ; droit = `baselines.capture` (`equivalentTo` : DOC-0 a rendu ce champ capable d'une **liste** ; le type `string` reste accepté) ; idempotence par identifiant d'opération (rejouée deux fois : une seule ligne).
2. **F5 (copie réduite)** : `baselines.capture` sur un poste qui ne détient pas tout le projet : **refusée** avec le message « Ce poste ne détient pas tout le projet : la référence de base doit être enregistrée depuis un poste qui l'a en entier. (2026-11-13 : le texte affiché dit maintenant « qui l’a en entier », apostrophe typographique, V2-2.) » (essai dédié ; à relire §7 F5).
3. Contrats : `src/core/contracts/api/core.ts` (méthode `baselines.apply` + schéma), `src/core/contracts/capture.ts` (`REPLAY_ONLY_METHODS`), `src/core/access/catalog.ts` (une ligne) et leurs essais de structure (`tests/unit/access.test.ts`, `tests/unit/capture-declarations.test.ts`) — **ajouts seulement** ; `src/backend/modules/core/{baselines,handlers,index}.ts` ; `sync/recovery-fields.ts` (`baselines.capture` / `baselines.apply`) et `tests/integration/recovery-fields-inventory.test.ts` si l'attente change.
4. L'essai `it.fails` **A5 (l. ≈ 994)** de `tests/integration/sync-capacites-equipe.test.ts` devient un `it` **dans cette tranche** ; A4 (l. ≈ 978-988) reste inchangé et vert. Ajoute `tests/integration/sync-references-portees.test.ts` (cas du §6 S3 : capture sur A **et** objet créé/modifié sur B avant réception → même instantané partout ; appel direct → `FORBIDDEN` ; instantané forgé (hors schéma / trop gros) → refus ; double rejeu ; projet à 5 000 objets (taille) ; compte sans le droit de capture refusé comme avant ; mode individuel : comportement actuel ; changement de demande de changement (`changeId`) ; copie réduite).
5. Hors mission : S4 (preuve à deux instances réelles), `src/core/sync/*`, `sync-server/*`, toute migration de schéma. Si tu en trouves le besoin, écris-le en « Demandes au coordinateur » et arrête-toi.

Preuve : essais rouges d'abord ; `sync-capacites-equipe`, `sync-roles-conflits`, `sync-reunions-conflits`, `baselines*`, `recovery-*`, `capture-declarations`, `access.test.ts`, `collab-doc-contrats` verts ; `npm run typecheck` des deux projets ; lint des frontières ; e2e `baselines.spec.ts` et `baselines-cost.spec.ts` (deux passes après `node scripts/build.mjs`). Une relecture adversariale de ton diff avant de pousser.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/core/baselines.ts`, `src/backend/modules/core/handlers.ts`, `src/backend/modules/core/index.ts` (uniquement la capture portée et le gestionnaire `baselines.apply` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/core/contracts/api/core.ts`, `src/core/contracts/capture.ts`, `src/core/access/catalog.ts` (uniquement l'ajout de `baselines.apply` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/backend/modules/sync/recovery-fields.ts` (uniquement les lignes `baselines.*` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/integration/sync-capacites-equipe.test.ts` (uniquement A5 : `it.fails` → `it`), `tests/integration/recovery-fields-inventory.test.ts` (uniquement si l'attente change)
- `tests/unit/access.test.ts`, `tests/unit/capture-declarations.test.ts` (uniquement la ligne et la liste de `baselines.apply`)
- `tests/integration/sync-references-portees.test.ts` (nouveau)
- `docs/chantiers/COLLAB-S3-REFERENCES.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après la conception de la vague 36 et les retours de S1, S2 et DOC-0.
2026-10-27 — Départ de `20ffa89` (tête de `claude/scr-integration` vérifiée). Conception et fiche lues en entier ; `npm ci --ignore-scripts`.
2026-10-27 — Essais écrits d'abord : `sync-references-portees.test.ts` (12 essais), constaté **9 rouges / 3 verts** sur le code sans `baselines.apply` (méthode inconnue, `FORBIDDEN` absent, instantané recalculé, refus F5 au mauvais message).
2026-10-27 — Code : `baselines.apply` (schéma strict, `REPLAY_ONLY_METHODS`, catalogue `equivalentTo: 'baselines.capture'`), `capture` journalisée sous `apply` avant l'écriture, borne 4 Mio, rejeu idempotent, refus F5 dans le gestionnaire, ligne `recovery-fields`. Essai A5 : `it.fails` → `it`. Essais de structure complétés.
2026-10-27 — Vérifié : 12/12 essais neufs, suites ciblées vertes, typecheck des deux projets, frontières, chevauchements, e2e `baselines` et `baselines-cost` (deux passes).

## Demandes au coordinateur

1. **`tests/unit/collab-doc-contrats.test.ts` (fichier non attribué ; deux essais de structure DOC-0 deviennent rouges par l'ajout de `baselines.apply`, ajouts seulement)** :
   - l. ≈ 107, essai « chaque méthode est « rejeu seul » » : `expect(REPLAY_ONLY_METHODS).toHaveLength(1 + RECORD_METHODS.length)` doit devenir `2 + RECORD_METHODS.length`, avec `expect(REPLAY_ONLY_METHODS).toContain('baselines.apply')` à côté de celui d'`imports.apply` ;
   - essai « les équivalences du catalogue ne désignent que des méthodes existantes ; seules les méthodes de rejeu en ont » : la liste attendue des méthodes à `equivalentTo` doit recevoir `'baselines.apply'` (équivalente de `'baselines.capture'`, forme `string`).
   Constat exécuté : `npx vitest run tests/unit/collab-doc-contrats.test.ts` → 2 échecs, 10 verts. Aucune autre demande.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
