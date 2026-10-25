# SCR-A1 — Condition de transition « objets liés »

- **Branche** : `claude/scr-a1-condition-objets-lies` (depuis `claude/orchestration-base`)
- **UC** : UC-10 (conditions de transition), UC-30/31 (clôture de réunion, via la méthode)
- **État** : actif — lancé le 2026-10-25 par ORCH (`session_0135WLGnCEnWVgubsVypGtC6`)
- **Source** : `docs/revue/ESSAI_SEANCE_CR_2026-10-25.md` point 2 et A1 ; `docs/chantiers/TABLEAU_DE_BORD.md`.
- **Estimation** [H] : 150-250 lignes, 3-5 h d'agent.

## Mission

Une condition de transition ne voit aujourd'hui que les champs de l'objet lui-même (`src/core/domain/conditions.ts`, `ConditionSubject`). Ajouter une condition générique `linked` : « aucun objet de type T, relié à l'objet source, dans les états E » (ou « au moins n », ou « tous ont le champ F rempli »), pour que des contrôles de clôture de réunion (réserves bloquantes ouvertes, actions sans responsable ou échéance, décisions non finalisées) soient de la **configuration** d'une méthode.

Décisions du propriétaire : le lien réunion ↔ objets se fait par la **table des liens** (`links`, genre `meetings.agenda_item`, voir `AGENDA_LINK_KIND`, `src/backend/modules/meetings/service.ts:53`) ; le genre de lien est un paramètre de la condition (aucune valeur codée en dur dans le noyau). Un champ `reference` de l'objet lié vers la source est une seconde façon de relier : accepte-la si elle coûte peu, sinon note-la comme limite.

À faire :
1. Contrat (`ConditionSchema`, `src/core/contracts/method.ts`) + évaluation pure (`evaluateCondition`) qui reçoit les objets liés fournis par l'appelant (noyau pur, sans accès base).
2. Chargement des objets liés dans les **trois appelants** de `checkTransition` : `items.transition` (`src/backend/modules/core/items.ts`), la synchronisation (`src/backend/modules/sync/service.ts`, appel vers la ligne 4191) et le tableur (`src/core/connectors/spreadsheet.ts`, vers la ligne 271). Même résultat dans les trois ; droits : ne compter que ce que le compte peut lire ou documenter la règle choisie.
3. Message d'échec lisible en français (ex. « 2 réserves bloquantes sont encore ouvertes ») ; dérogation motivée inchangée.
4. Studio : saisie de la condition dans `WorkflowsEditor.tsx`.
5. Essais : unitaires de la condition ; **retourner l'essai 2 de `tests/integration/essai-seance-reserve.test.ts`** : avec une vraie réserve bloquante reliée, la clôture est refusée, puis acceptée une fois la réserve levée. Version de format de méthode et migration si le contrat l'exige (méthodes publiées immuables).

Hors périmètre : contrôle des présences (SCR-A2), toute section de compte rendu (SCR-A3), pack de méthode.

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/method.ts`
- `src/core/domain/conditions.ts`
- `src/core/domain/workflow.ts`
- `src/backend/modules/core/items.ts`
- `src/backend/modules/sync/service.ts`
- `src/core/connectors/spreadsheet.ts`
- `src/renderer/features/studio/WorkflowsEditor.tsx`
- `src/core/studio/workflow-models.ts`
- `tests/integration/essai-seance-reserve.test.ts`
- `tests/unit/conditions-linked.test.ts`
- `tests/integration/scr-a1-linked.test.ts`
- `docs/chantiers/SCR-A1-condition-objets-lies.md`

## Journal

2026-10-25 — SCR-A1 réalisé (session claude/scr-a1) : contrat `linked` (additif, formatVersion 1 inchangé, pas de migration) ; `linkedResolver`/`evaluateCondition` purs ; `itemLinkedResolver` partagé par `items.transition`, `items.availableTransitions` et `passageCheck` (sync) ; tableur : `SheetInput.projectLinks` optionnel ; Studio : carte « Objets liés » ; essais : `tests/unit/conditions-linked.test.ts` (7), `tests/integration/scr-a1-linked.test.ts` (3), essai 2 retourné (3 verts). Règle de droits retenue : les objets liés supprimés sont ignorés, tous les autres comptent même s'ils ne sont pas lisibles par le compte (un contrôle de clôture ne doit pas se contourner en masquant des objets) — à confirmer par le propriétaire.

2026-10-25 — Fiche écrite par ORCH (moment A : aucune implémentation `linked` sur les 127 branches, recherche faite ; fichiers de COORD `UC10.moteur-workflow` cédés en passage à SCR-A1).

## Demandes au coordinateur

1. **Hors liste, modifiés par nécessité de compilation** (ajout d'une branche `case 'linked'` de 1 à 10 lignes, rien d'autre) : `src/core/packs/remap.ts` (la condition est renvoyée telle quelle : ses clés sont celles du type lié) et `src/core/studio/condition-builder.ts` (`describeLinked`, texte lisible). À valider/intégrer par le responsable de ces fichiers (registre : UC10.studio-workflows).
2. `src/backend/modules/connectors/service.ts` (~ligne 1251, appel de `planSheetSync`) : passer `projectLinks: <liens du projet>` (`session.links.list({projectId})`). Sans cela, une condition `linked` par genre de lien échoue dans le tableur avec un message clair (la voie par champ `reference` fonctionne déjà).
3. `src/core/domain/method-validation.ts` : valider qu'une condition `linked` cite un type existant, un champ `reference` de ce type (ou un genre de lien valide), des états du workflow de ce type, et qu'elle n'apparaît que dans les conditions de transition (ailleurs — règles de champ, expressions, prérequis — elle échoue toujours : « non évaluable »).
4. `docs/CONTRACTS.md` : entrée au journal du contrat (condition `linked`, additif).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
