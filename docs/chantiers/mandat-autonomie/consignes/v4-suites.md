# Consigne de la tranche v4-suites (mandat D-288, après la vague 4)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md`, en particulier l'historique complet et les feuilles de style.

- Branche : `claude/mandat-v4-suites`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/v4-suites.md`.
- Taille : M.
- Cadrage : coordination, sur `1cb72ea00` (vague 4 intégrée et vérifiée, CH-336).

Cette tranche reprend les **passages de code** demandés par les tranches de la vague 4 et laissés ouverts à l'intégration. Il y
a six parties (A à F), indépendantes. Fais-les dans cet ordre. Si une partie ne peut pas être prouvée, ne la livre pas et dis-le
dans ta note.

Notes à lire pour le détail :
- `docs/chantiers/mandat-autonomie/livraisons/{j2b,j3b,l3-5}.md` : sections « Passages demandés à la coordination » ;
- `docs/chantiers/mandat-autonomie/livraisons/doc-b3.md` : section « Limites et points ouverts ».

## Gestes du chef de projet

- **A et B.** Claire migre son projet vers une version de méthode qui exclut le visa « avec réserves » pour le PV de recette.
  L'aperçu de migration et la comparaison des versions le disent en clair.
- **C.** Dans l'éditeur Word de Project OS, une section « à rédiger » est présentée comme telle, et non comme une
  « valeur reliée ».
- **D.** La demande de décision cite le même document que « Documents à fournir ».
- **E.** L'export du tableau de bord dit qu'une édition diffusée n'est pas comptée.
- **F.** L'export anonymisé ne laisse en clair aucun nom saisi à la main.

## Fichiers attribués (et seulement ceux-ci)

**A — aperçu de migration** (j2b, P1)
- `src/backend/modules/core/project-migration.ts` : comparaison de la preuve exigée, environ l. 162-171.
- `tests/integration/sm26-changement-version.test.ts` : cas ajoutés seulement.

**B — comparaison de versions** (j2b, P2)
- `src/core/domain/method-diff.ts` : environ l. 222-225.
- `tests/unit/mandat-coord-v2.test.ts` : cas ajoutés seulement.

**C — éditeur natif** (j2b, P3 ; doc-b3, point ouvert)
- `src/renderer/features/documents/NativeEditor.tsx` : libellés d'un paragraphe relié, environ l. 615-622.

**D — porteur cité** (j3b)
- `src/renderer/features/projects/ExpectedDocuments.tsx`
- `src/renderer/features/projects/DecisionRequestDialog.tsx`
- `tests/unit-web/mandat-j3b-demande-decision.test.ts`

**E — export du tableau de bord** (l3-5, P1)
- `src/core/documents/dashboard-print.ts`
- `src/backend/modules/documents/bao16-dashboard.ts`

**F — anonymisation** (l3-5, P2)
- `src/backend/modules/backup/anonymize.ts`
- `tests/integration/sav-anon-inventaire.test.ts` : seulement si une description change.

**G — e2e instable**
- `tests/e2e/mandat-b1-console.spec.ts`

**Essais nouveaux et note**
- `tests/unit/mandat-v4-suites.test.ts`
- `tests/unit-web/mandat-v4-suites.test.ts`
- `tests/integration/mandat-v4-suites.test.ts`
- `tests/e2e/mandat-v4-suites.spec.ts`
- `docs/chantiers/mandat-autonomie/livraisons/v4-suites.md`

**Guides**
- Aucun guide n'est attribué à cette tranche. Écris les phrases dans ta note ; la coordination les pose.
- Guides concernés : 05 (aperçu de migration), 08 (éditeur, export), 15 (demande de décision), 04 (export du tableau de bord),
  02 (export anonymisé).

## Lus seulement (ne pas modifier)

- `src/core/domain/obligations.ts` : dont `EVIDENCE_LABELS` et `RESERVES_EXCLUDED_LABEL`.
- `src/core/documents/sources.ts` : `sectionsToWrite`, `isRedactionSource` ou équivalent.
- `src/core/contracts/method-v2.ts`.
- `src/core/communications/decision-request.ts`.
- `src/core/reports/edition-progress.ts` : `editionsExcludedText`.
- `src/renderer/features/projects/CockpitView.tsx`.

Si un changement dans ces fichiers paraît indispensable, décris-le dans ta note. Ne les touche pas.

## Consigne d'implémentation

### A. Aperçu de migration côté noyau (`project-migration.ts`)

Aujourd'hui, la comparaison de la preuve exigée ne lit que le niveau (`EVIDENCE_LABELS[level]`). Compare aussi `reserves`
(absent = `accepted`). Quand seul `reserves` change, écris :
- vers `excluded` : « Le document « PV de recette » : un visa « Favorable avec réserves » ne suffit plus, pour les points à
  venir ; un point déjà décidé n’est pas rouvert. » ;
- dans le sens inverse : « … suffit de nouveau … ».

Réutilise le libellé du noyau ; n'écris pas de seconde phrase si elle existe déjà. Ajoute un essai d'intégration dans
`sm26-changement-version` : méthode V1 vers V2, puis la même migration à l'envers.

### B. Comparaison de versions (`method-diff.ts`)

Quand seul `reserves` change, dis « visa avec réserves : accepté → exclu » (ou l'inverse) au lieu de « preuve exigée modifiée »,
à partir de `RESERVES_EXCLUDED_LABEL`. Ajoute un essai unitaire. Les autres cas restent identiques : l'essai existant reste vert
sans retouche.

### C. Éditeur natif (`NativeEditor.tsx`)

Une section « à rédiger » s'affiche aujourd'hui comme « Paragraphe N (valeur reliée) », avec le badge « reliée à la donnée ».
- Quand le lien du paragraphe porte la source des sections à rédiger (`redaction.texte`, reconnue par la règle de
  `sources.ts`), dis « Paragraphe N (à rédiger) » et ne montre pas le badge.
- Réutilise la règle de `sources.ts` : ni seconde expression, ni seconde liste.
- L'enregistrement est inchangé.
- Le rendu DOCX de `readNative` ne change pas.

Ajoute un essai unit-web avec un rendu réel.

### D. Porteur cité par la demande de décision (CH-12)

1. Dans `ExpectedDocuments.tsx`, extrais et exporte
   `readEvidenceFacts(model, items, phaseKey): Promise<Map<string, DocumentEvidenceFacts>>`. C'est le corps actuel de la lecture
   des faits des pièces et des visas : porteurs des documents de l'étape qui exigent plus qu'une déclaration, `documents.get`,
   `readCircuits`, `evidenceFactsOf`.
   - Le `useQuery` existant l'appelle, et son comportement est inchangé.
   - Les signatures exportées existantes ne changent pas.
2. Dans `DecisionRequestDialog.tsx` (`readDecisionDocuments`) :
   - construis les sources avec cette fonction et les rôles, puis passe-les à `expectedDocumentRows` ;
   - cite `providedIds[0] ?? openCarrierIds[0]`, la règle de l'écran, à tous les niveaux ;
   - retire la branche `several`.
3. Essai : PV-1 « Validé » en V1 sans visa, PV-4 « Validé » en V2 avec visa, preuve exigée « visas ». Le message cite le même
   porteur que « Documents à fournir ».
4. Pas de lecture en plus de celles de « Documents à fournir » :
   - seuls `documents.get`, les lectures de visas déjà faites par l'écran et `communications.copy` sont appelés ;
   - aucune écriture.

### E. Export du tableau de bord (BAO-16)

- `dashboard-print.ts`, partie « Avancement » de `dashboardPrintDocument` : accepte un nombre d'éditions exclues et écris sous le
  tableau la phrase de l'écran, `editionsExcludedText` du noyau, sans la recopier.
- `bao16-dashboard.ts` passe `excluded.size`.
- Si `report.list` échoue, l'export dit ce que dit l'écran (`EDITIONS_UNREAD_TEXT`), au lieu de recompter en silence.
- Essai d'intégration :
  - le PDF et le classeur contiennent la phrase ;
  - un encart « Avancement » non repris ne lit rien de plus ;
  - aucun refus n'est inscrit.

### F. Export anonymisé (`anonymize.ts`)

**Transfert de zone.** `anonymize.ts` passe de la zone close SAV-ANON-COURRIELS (CH-130, titulaire clos) à cette tranche. Aucune
branche non intégrée ne le touche.

**Où.** Dans le relevé des noms orphelins, juste après la boucle sur les colonnes `PERSON_NAME_COLUMNS` (environ l. 773-777 de la
base de la vague 4).

**Ce qu'il faut faire.**
1. Pour la table `progress_reports`, lis la colonne `snapshot` : du JSON `{ scope, items, frozen }`, lu de façon tolérante avec
   `try { JSON.parse } catch {}`.
2. Appelle `orphan(e.assignee)` pour chaque `e` de `frozen.overdue`, chaînes non vides seulement.
3. Pour les valeurs « personne » des `changes` de l'historique, fais le même relevé **si** tu peux le faire sans toucher autre
   chose. Sinon, laisse-le comme limite écrite.

**Essai d'intégration** (scénario de la note l3-5, P2) :
1. Une action en retard est confiée à « Jean Dupont », un nom saisi.
2. Un point est créé.
3. L'action est réaffectée à Claire.
4. Export `backup.exportData` avec `privacy: { anonymizeOthers: true }`.

Attendus : le texte exporté ne contient pas « Jean Dupont », et `assignee` vaut un pseudonyme « Personne N ».

**Essais à rejouer** : tous les essais `sav-anon-*`, sans retouche, sauf la description de `snapshot` si elle devient fausse.

### G. E2e instable `mandat-b1-console.spec.ts`

**Symptôme.** Environ l. 167-169 : un clic sur `[data-console-current]`, puis la touche `b`, puis l'attente de
`data-noir="false"`. L'essai a échoué une fois sur 172 lors de la vérification de la vague 4, puis a réussi au premier rejeu.

**Cause à établir.** Trouve la cause réelle, par exemple le focus après le clic ou l'ordre des événements entre la console et
l'écran public. Rejoue l'essai au moins 20 fois de suite. Un rejeu n'est jamais une cause.

**Correction.**
- Si la cause est dans l'essai : corrige l'essai par une attente d'état (le focus, l'état « noir » avant la touche), jamais par
  un délai fixe.
- Si la cause est dans le produit (la touche B perdue après un clic) : ne touche pas le code des réunions. Décris le passage
  exact dans ta note, et laisse l'essai tel quel.

## Recette

- **Essais rouges d'abord.** Prouve chaque partie rouge sur la base `1cb72ea00`.
- **Unitaire.** B.
- **Unit-web.** C et D. Rendus réels, appels simulés comme dans les essais j3b et j2b.
- **Intégration.** A, E et F.
- **E2e.**
  - `tests/e2e/mandat-v4-suites.spec.ts`, avec au moins :
    - l'éditeur sur une note de cadrage générée, qui montre « (à rédiger) » ;
    - la demande de décision du Go MEP avec deux porteurs.
  - Rejoue aussi `mandat-j2b-reserves-a-rediger`, `mandat-j3b-demande-decision`, `mandat-l3-5-point`, `bao-16-*`,
    `mandat-doc-b3-livrables` et `mandat-b1-console` (20 fois).
- **Mutations.** Une par partie. Exemples :
  - A : `reserves` ignoré ;
  - C : badge gardé ;
  - D : premier porteur « fait » ;
  - E : phrase absente ;
  - F : `assignee` non relevé.
- **Voisins à rejouer.**
  - `sm26-changement-version`, `mandat-coord-v2`, `mandat-j2b-*`, `mandat-j3b-*`, `mandat-doc-b3-*`, `documents-natif`,
    `mandat-l3-5-*`, `mandat-l3-4b-*`, `bao-16-*`, `sav-anon-*`, `mandat-b1-console`.
  - Toute la suite unit-web, avec l'historique complet : garde UI-SOMBRE.

## Contrat et migration

- Aucun contrat d'API, aucune migration, aucun droit nouveau.
- Les exports gardés par `ExpectedDocuments.tsx` restent : ajout de `readEvidenceFacts` seulement.
