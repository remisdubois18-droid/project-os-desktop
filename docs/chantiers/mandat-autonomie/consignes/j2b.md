# Consigne de la tranche j2b (mandat D-288, vague 4)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md`.

- Branche : `claude/mandat-j2b`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/j2b.md`.
- Taille : M.
- Cadrage : fait par la coordination en lecture seule, sur `ae768fef0`.

## Gestes du chef de projet et décisions du propriétaire

**(a) Visa « Favorable avec réserves » (D-291, Q14 : « Oui, l'auteur peut l'exclure »)**
- L'auteur d'une méthode peut indiquer, pour un document attendu, qu'un visa « Favorable avec réserves » ne suffit pas.
- Par défaut, ce visa suffit toujours, comme aujourd'hui.
- Exemple : Claire prépare le Go MEP. Le PV de recette porte un visa de Marie Martin « avec réserves ». Si la méthode
  l'exclut, le jalon dit ce qui manque et où agir. Le visa est ensuite changé en « Favorable », et le jalon passe.

**(b) Sections « à rédiger » (D-291, Q23 : « Oui, en le montrant »)**
- Le nombre de sections encore « à rédiger » est montré au visa et à la preuve du jalon.
- Il ne bloque rien.

## Lignes couvertes

- L2.4-a, L2.4-e (question de `L2-jalons.md:115`), L2.4-h et L2.4-i.
- Suites de V2-j2 (Q14) et de V3-doc-b3 (Q23).

## Fichiers attribués (et seulement ceux-ci)

Code :
- `src/core/contracts/method-v2.ts`
- `src/core/domain/method-validation.ts`
- `src/core/domain/obligations.ts`
- `src/core/documents/sources.ts`
- `src/renderer/features/studio/StepDeliverables.tsx`
- `src/renderer/features/projects/ExpectedDocuments.tsx`
- `src/renderer/features/docreviews/VisaPanel.tsx`
- `src/renderer/features/docreviews/VisaPanelView.tsx`

Guides :
- `docs/guide/03-methodes-studio.md`
- `docs/guide/05-phases-jalons.md`

Essais nouveaux :
- `tests/unit/mandat-j2b-preuve.test.ts`
- `tests/integration/mandat-j2b-preuve.test.ts`
- `tests/unit-web/mandat-j2b-ecrans.test.ts`
- `tests/e2e/mandat-j2b-reserves-a-rediger.spec.ts`

Note : `docs/chantiers/mandat-autonomie/livraisons/j2b.md` (nouveau).

## Lus seulement (ne pas modifier)

Fichiers inchangés :
- `src/backend/modules/core/phases.ts` : lit `carrierEvidence`. Aucun changement attendu.
- `src/backend/modules/docreviews/service.ts`.

Passages ou phrases pour la coordination (à écrire dans la note) :
- `src/core/domain/method-diff.ts`, l. 222-225 : dit déjà « preuve exigée modifiée ». Un libellé plus précis serait un
  passage facultatif, à écrire dans la note.
- Guide 08, encart « Visas » : tenu par doc-g. La phrase va dans ta note.
- `NativeEditor.tsx` : tenu par doc-g. Le point ouvert de doc-b3 (l. 188-191, « Paragraphe N (à rédiger) ») est un
  passage pour la coordination, après doc-g et j2b.
- `tests/unit-web/equipe-droits-5-visa-ecran.test.ts` (EQUIPE-DROITS, en pause) : à rejouer seulement. S'il rougit,
  écris le passage dans ta note.

## Contraintes entre tranches

- **`ExpectedDocuments.tsx`** : la tranche j3b importe `expectedDocumentRows`, `whereToProvide` et `evidenceWords`.
  Ne change pas leur signature exportée.
- **`documents.readNative`** : le contrat est tenu par doc-g, qui garde à l'identique le rendu DOCX. Tu n'importes que
  le type `NativeBlock`.

## Consigne d'implémentation

### (a) Visa avec réserves

**Schéma (`method-v2.ts`, l. 127-132)**
- Dans `DeliverableEvidenceSchema`, ajouter `reserves?: 'accepted' | 'excluded'`. Absent vaut `accepted`.
- Ce membre n'est valide qu'au niveau « visas ». Hors de ce niveau, il est refusé comme `visaRoles` et `visaOf`
  (`method-validation.ts`, l. 692-694).

**Règles (`obligations.ts`)**
- `evidenceOf` (l. 194-197) rend l'option.
- L'ensemble `FAVORABLE` (l. 199-200) dépend de l'option, dans la boucle des rôles (l. 241-258).
- « Défavorable » ne fait jamais preuve.
- Nouveau manque `kind: 'reserves'` (l. 175), avec ce texte : « visa de Marie Martin (« Sponsor ») avec réserves sur la
  version 2 : la méthode demande un visa favorable sans réserve ».
- Un visa ensuite changé en « Favorable » fait preuve. C'est le changement de visa de BAO-21 ; l'ancien visa reste
  dans l'historique.
- `withDeliverableEvidence` (l. 297-313) garde le membre au niveau « visas » seulement.
- Un libellé unique, à côté d'`EVIDENCE_LABELS` (l. 285-291).

**Studio (`StepDeliverables.tsx`)**
- Ajouter la case « Un visa « Favorable avec réserves » ne suffit pas » sous les rôles (l. 195-227).
- Compléter `evidenceText` (l. 36-41).

**Documents à fournir (`ExpectedDocuments.tsx`)**
- Indiquer où fournir pour ce nouveau manque (l. 51-59).
- Compléter `evidenceWords` (l. 65-69).

**Compatibilité** : aucune méthode fournie ne change. L'essai « bibliothèque inchangée » le prouve.

### (b) Sections « à rédiger »

**Règle unique `sectionsToWrite(blocks)`**
- Elle va dans `sources.ts`, à côté de `redactionLabel` (l. 97-110).
- Elle compte les valeurs reliées absentes dont le texte est le marqueur « [Valeur absente : À rédiger… »
  (`wordml.ts`, l. 68-71).
- Elle reconnaît aussi l'ancien libellé « À rédiger dans le document ».
- Cette phrase va dans le noyau : `mots-modeles.ts` appartient à un autre module d'interface et ne peut pas être
  importé.

**Lecture**
- Par `documents.readNative`, avec `callIfAllowed`, pour une version `.docx` seulement.
- Si la lecture est refusée, échoue, ou si le fichier n'est pas un DOCX : rien n'est dit. Ne jamais supposer « 0 ».

**Au visa**
- `VisaPanel.load` (l. 25-32) lit le nombre pour la version courante et pour les versions qui ont un circuit.
- `VisaPanelView` le montre près de « Version à viser » (l. 177-181) et sur chaque circuit (l. 76-90) : « 3 sections à
  rédiger dans la version 2 — le visa reste possible ».

**À la preuve du jalon (`ExpectedDocuments.tsx` ; lectures l. 99-120, ligne l. 179-205)**
- Quand le document exige une pièce, une version ou des visas : montrer le nombre pour la version qui fait preuve,
  sinon pour la version courante.

**Choix prudents**, à écrire dans la note comme « choix de la session, à confirmer » :
- rien dans la ligne de décision ni dans les prérequis du noyau ;
- aucune lecture nouvelle au niveau « déclaration simple ».

## Recette

**Rouges d'abord**
- Le schéma refuse `reserves`.
- Un visa avec réserves est toujours accepté.

**Intégration**
1. Méthode V2 avec `reserves: 'excluded'` sur le PV de recette (visas du Sponsor sur la version courante).
2. Visa « Favorable avec réserves » : la validation du jalon est refusée et le manque est dit. Seule l'exception
   justifiée reste possible.
3. Visa changé en « Favorable » : le jalon passe, et la version est gardée avec la décision.
4. Même scénario sur la méthode V1, sans le membre : le jalon passe, comme aujourd'hui.
5. `reserves` au niveau « version » : la méthode est refusée à la validation.
6. L'aperçu de migration dit « preuve exigée modifiée ».
7. Note de cadrage de doc-b3 : 13 sections ; une V2 avec deux sections rédigées en a 11 ; le jalon passe.

**Unit-web** : la case du Studio, « Documents à fournir » et l'encart « Visas ».

**E2e (le geste)**
1. L'auteur coche la case, publie la V2 et migre le projet.
2. Le chef de projet obtient un visa avec réserves. Il lit le manque et l'endroit où agir.
3. Il fait changer le visa, et le jalon passe.
4. L'encart « Visas » montre « 13 sections à rédiger dans la version 1 ».
5. Une fois la preuve fournie, il montre « 11 sections à rédiger ».
6. Le jalon est validé.

**Panne** : version altérée sur le disque. Le nombre n'est pas dit, et le reste est inchangé.

**Accès limité** : un compte qui ne lit pas le module Documents ne voit ni nombre ni version.

**Mutations**
- M1 : option ignorée.
- M2 : défaut inversé.
- M3 : « Défavorable » accepté.
- M4 : toutes les valeurs absentes comptées comme sections.
- M5 : échec de lecture rendu comme 0.
- M6 : `reserves` accepté hors du niveau « visas ».
- M7 : passage du jalon bloqué par les sections.

**Voisins à rejouer**
- `sm17-obligations`
- `mandat-l2-preuve-jalon` (intégration et e2e)
- `mandat-j3-*`
- `bao21-visa*`
- `mandat-doc-b3-*`
- `sm26-changement-version`
- `mandat-coord-v2`
- `sm02-reference`
- `equipe-droits-5-visa-ecran` (rejoué seulement)

## Contrat et migration

- `method-v2.ts` : par ajout seul.
- Aucune méthode d'API, aucun droit nouveau, aucune migration.
- Un poste plus ancien refuse une version de méthode qui porte `reserves` (schéma strict). C'est sans effet en V1 :
  écris-le dans les limites.
