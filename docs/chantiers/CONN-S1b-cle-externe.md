# CONN-S1b — Numéro de ticket de l'outil d'origine (clé externe de l'import)

- **Branche** : `claude/conn-s1b-cle-externe` (depuis `claude/scr-integration`)
- **UC** : UC-06
- **État** : **ARRÊTÉE le 2026-10-26 à la première vérification (a) : échec, voir journal et « Demandes au coordinateur »**. Aucun code de production écrit.
- **Source** : décision D-41 du propriétaire (« oui, mémoriser le numéro de ticket ») ; `docs/revue/cadrages/REVUE_CONN-L1.md` (constat 3, session S1b) ; `docs/chantiers/CONN-S1a-profils-export.md` (journal : la clé de ticket n'est volontairement pas rapprochée de la référence ProjectOS)
- **Estimation** [H] : 4 à 8 $.

## Mission

Aujourd'hui le rapprochement d'un import ne connaît que la **référence ProjectOS** (`ref`) et le **titre** (`plan.ts:205-217`, `319`) : un ticket dont le titre change à la réimportation devient un doublon (annulable par lot). **Décision D-41 : ProjectOS mémorise le numéro de ticket de l'outil d'origine** (« PROJ-12 », identifiant de tâche Asana, de ligne Smartsheet…) pour retrouver l'objet. Chemin retenu par la contre-revue (**aucune migration SQL**) : une **clé externe facultative dans la provenance d'import** (`Provenance`, `src/core/contracts/entities.ts:280` ; la colonne `origin` est un texte JSON sans Zod strict côté éléments, `documents.ts:654` n'est que pour les documents) — à **vérifier d'abord** (ci-dessous). Concrètement : (1) une cible de correspondance « Clé externe » (`externalKey`) dans l'assistant (`mapping.ts`, contrat `ImportTargetOption`) et dans les **profils** de `src/core/imports/profiles.ts` (la colonne « Issue key » de Jira, « Task ID » d'Asana, « ID » de monday.com, « ID » / « Unique ID » de Microsoft Project, l'identifiant de ligne de Smartsheet, **[N] : noms non établis à la source, tolérants**) ; (2) à la création d'un objet, la clé est gardée dans la provenance (`externalKey` + identifiant de l'outil/profil) ; (3) au rapprochement, `plan.ts` essaie **d'abord** la clé externe (`match.by: 'external'`, contrat `ImportRowPreview.match.by`), puis `ref`, puis le titre ; **uniquement parmi les objets que le compte lit** (`partialAccount` : les lignes illisibles sont ignorées, jamais rapprochées ni créées) ; un doublon de clé dans le fichier est un avertissement, pas une fusion ; (4) l'étiquette de l'assistant, le rapport de lot (`report.ts`, `BatchReport.tsx`) et le compte rendu disent « retrouvé par le numéro de ticket de l'outil » ; (5) un objet créé avant, ou à la main, n'a pas de clé : son rapprochement par titre reste inchangé, et l'écran le dit.

**Première vérification OBLIGATOIRE (avant tout code)** : (a) un élément importé avec une provenance enrichie, **répliqué sur un second poste**, garde sa clé (`origin` voyage-t-il tel quel dans la réplication ? regarde `src/backend/modules/sync/**`, `recovery-fields.ts` et `tests/integration/sync-*` ; écris un essai à deux postes) ; (b) **un ancien poste** (sans ta modification) ne rejette pas la provenance enrichie (schéma `Provenance` non strict, ou clé ignorée sans erreur) ; (c) aucun `z.strictObject` ne valide `Provenance` ailleurs (`git grep`). **Si (a) ou (b) échoue : ARRÊTE-TOI et remonte** (n'élargis aucun autre contrat, aucune migration). Le coût d'une migration ne fait pas partie de cette tranche.

**Passage COORD sur les contrats partagés accordé par ORCH** (moment B) : `src/core/contracts/entities.ts` (clé optionnelle dans `Provenance` d'origine `import`), `src/core/contracts/api/imports.ts` (`match.by: 'external'`, cible `externalKey`, code d'avertissement du doublon de clé), `docs/CONTRACTS.md` (ligne du journal) : **ajouts facultatifs seulement**, un seul responsable à la fois (toi).

**Hors mission** : API et connecteurs (CONN-S2*), profils des outils sur site (CONN-S1a2, qui suivra et reprendra ta colonne de clé), écriture vers l'outil, `convert.ts` (règle commune CH-06/CH-31), `src/core/finance/**`, toute migration SQL.

**Preuve exigée** : essais unitaires de `plan.ts` (clé trouvée → mise à jour ; clé inconnue → création ; titre changé + clé identique → mise à jour sans doublon ; ligne sans clé → rapprochement par titre inchangé ; doublon de clé dans le fichier → avertissement ; objet que le compte ne lit pas → ignoré) ; essai d'intégration (provenance gardée, annulation du lot) ; essai à deux postes (clé répliquée) ; e2e du second export avec titre modifié sans doublon (étends `tests/e2e/imports-profils.spec.ts` : fixture Jira + second export dont le titre change) et annulation du lot ; `tests/e2e/budget-import.spec.ts` et les essais d'import existants rejoués verts ; `tests/unit/recovery-fields-inventory.test.ts`, `capture-declarations`, `migrations-frozen` verts ; `typecheck`, `lint:boundaries`. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/core/imports/plan.ts`, `src/core/imports/mapping.ts`, `src/core/imports/report.ts`, `src/core/imports/profiles.ts` (uniquement la clé externe : rapprochement, cible, colonnes de clé des cinq profils ; H clos, DATA intégré, CONN-S1a clos ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/modules/imports/service.ts` (uniquement la conservation et la lecture de la clé, sous la garde `partialAccount` ; H clos, DATA intégré ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/renderer/features/imports/ImportWizard.tsx`, `src/renderer/features/imports/BatchReport.tsx` (uniquement l'étiquette et le rapport de la clé externe ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/core/contracts/entities.ts` (uniquement la clé facultative de la provenance d'import ; ajout seulement ; passage COORD accordé le 2026-10-26 par ORCH, P-6)
- `src/core/contracts/api/imports.ts` (uniquement `match.by: 'external'`, la cible `externalKey` et l'avertissement ; ajout seulement ; passage COORD accordé le 2026-10-26 par ORCH, P-6)
- `tests/unit/imports.test.ts`, `tests/integration/imports.test.ts`, `tests/unit/imports-profils.test.ts`, `tests/e2e/imports-profils.spec.ts` (uniquement les cas de la clé externe) ; `tests/integration/imports-cle-externe-deux-postes.test.ts` (uniquement ce fichier nouveau) ; `tests/fixtures/imports/jira/` (uniquement un export supplémentaire dont le titre change)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-26 par ORCH, P-6), `docs/guide/10-import.md` (uniquement un paragraphe sur le numéro de ticket)
- `docs/chantiers/CONN-S1b-cle-externe.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B), décision D-41. CONN-S1a intégrée (profils des cinq leaders, 14 essais, e2e Jira et Asana). CONN-S2c (jeton en en-tête, zone connecteurs) tourne en parallèle ; CONN-S1a2 (profils des outils sur site) suivra cette tranche.

2026-10-26 — CONN-S1b : fetch de `claude/scr-integration` = f27bb10 ; fiche présente ; `npm ci --ignore-scripts` ok. Lecture de la fiche, D-41, REVUE_CONN-L1 (constat 3, S1b).
2026-10-26 — Première vérification (a) : réplication par rejeu d'opérations (`sync_ops`, méthode + paramètres), pas par copie de lignes. Essai à deux postes (point + A + B) : après `imports.execute` sur A, journal = `[imports.execute, local, local-path]`, `sync.syncNow` envoie 0 / reçoit 0 des deux côtés, B a 0 élément, A en a 2 (provenance `import`). **ÉCHEC de (a)** : l'import ne voyage pas.
2026-10-26 — Vérification (b)/(c) (lecture seulement) : `Provenance` est un type TS (`entities.ts:280`), `items.origin` lu par `parseJson<Provenance>` sans Zod (`core/items.ts:46`, `portfolio/service.ts:127`) ; seuls `strictObject` d'origine : `contracts/api/documents.ts:654` (paramètre `documents.importFile`, hors éléments). `citations.ts:68` ne reprend que `manual`/`proposal`. (b) et (c) tiennent, mais la règle de la fiche impose l'arrêt sur (a). ARRÊT : aucun code de production, aucun contrat touché.

## Demandes au coordinateur

1. **Première vérification (a) en échec : décision ORCH/propriétaire requise.** Un lot d'import n'est **pas répliqué** : `imports.execute` est journalisée `state: 'local'`, `reason: 'local-path'` (paramètre `sourcePath`, chemin du poste ; `recovery-fields.ts:167`, module `imports` sans `replication`). Il n'est jamais envoyé au point ; le second poste n'a **aucun** élément importé (essai `tests/integration/imports-cle-externe-deux-postes.test.ts`). Conséquence : (i) la clé externe resterait sur le poste qui a importé, comme tout l'import ; (ii) il n'y a pas de risque de compatibilité avec un ancien poste puisque rien ne voyage, mais (iii) un second poste ne retrouverait pas par clé ce qu'il n'a jamais reçu : l'état de la clé n'est cohérent que si la réplication des imports est décidée ailleurs (hors cette tranche : sourcePath local, `recovery-fields`, journal). Options : A. poursuivre S1b en limitant la clé au poste importeur (limite à écrire dans le guide) ; B. attendre une décision de réplication des imports ; C. abandonner D-41. Je n'ai élargi aucun contrat ni écrit de migration.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle sauf si la mission le dit.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
