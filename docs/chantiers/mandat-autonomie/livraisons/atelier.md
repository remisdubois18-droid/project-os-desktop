# Livraison atelier — conclusion d'atelier proposée en action (mandat D-288, vague 9, CH-376)

- Branche `claude/project-thread-iqhw7p` (branche désignée par la session, COMMUN § 6), base `6a8f3df1860e73a21479901aa3460b4e06a32912`
  (`claude/mandat-autonomie-cp`). Consigne `docs/chantiers/mandat-autonomie/consignes/atelier.md`.
- Ligne du registre : **S16** (« Proposer une action » depuis la synthèse d'un sondage de réunion).
- Données fictives dans tous les essais (Marie Martin, Paul Durand, Léa Test).
- Statut : **partiel — livré sur la branche, en attente d'un passage de la coordination**. Le code de la tranche est complet et essayé,
  mais le geste n'apparaît dans le produit qu'une fois posé le passage décrit plus bas (`MeetingPanelContext.propose`, `MeetingView.tsx`) :
  la frontière des modules d'interface interdit à `surveys` d'importer `meetings`, et aucun point d'extension existant ne permettait
  d'ouvrir `ProposalDialog` depuis un panneau. « Terminé » attend ce passage, l'intégration et la vérification sur le produit assemblé.

## Ce que le chef de projet peut faire

Après un atelier, dans l'écran de la réunion, panneau **Sondages de la réunion** : sur un sondage **clos**, Claire clique **Proposer une
action depuis la synthèse**. La synthèse s'ouvre ; chaque option choisie, chaque date, chaque commentaire et la moyenne d'une note portent
un bouton **Proposer une action**. Un clic ouvre la fenêtre **Proposer** des réunions (celle des notes), restreinte aux actions, avec
l'extrait déjà rempli — sondage, question et réponse, par exemple « Sondage « Bilan de l’atelier », question « Un commentaire ? » :
« Former les agents avant la bascule » ». Rien n'est écrit avant **Enregistrer la proposition** ; la proposition attend ensuite son examen
dans l'onglet « Propositions », comme toute autre.

## Lignes couvertes et preuves

| Exigence | Preuve |
|---|---|
| Bouton par réponse ou conclusion, seulement à la demande (onglet « Sondages » inchangé) | unit-web `mandat-atelier-ecrans` (blocs « synthèse ») |
| Extrait : sondage, question, réponse ; pluriel accordé ; ≤ 10 000 caractères (contrat `excerpt`) | unit-web (bloc « choix d'une réponse ») |
| Aucun nom dans l'extrait (anonyme et nominatif) | unit-web ; e2e étape 8 (sondage nominatif calculé par la partie locale de l'application, présents nommés) |
| Sondage ouvert ou brouillon : pas de geste ; synthèse non lisible : pas de geste ; geste non offert par la réunion : rien | unit-web (`proposeGate`) ; e2e étape 1 |
| Fenêtre des réunions réemployée (`ProposalDialog`), actions seulement, libellé de l'extrait | unit-web (rendu de `ProposalDialog` avec et sans `origin`) ; e2e étape 3 |
| Annuler : rien d'écrit | e2e étapes 4 et 8 (`proposals.list` vide / inchangé) |
| Confirmation : proposition en attente, source = réunion, extrait conservé ; acceptée : action créée | e2e étapes 5 et 6 |
| Panne : sondage sous le seuil, synthèse = la phrase seule, aucun bouton | unit-web ; e2e étape 7 |

Non couvert, avec motif :

- **« exigence »** : la partie locale de l'application qui enregistre les propositions (`src/backend/modules/meetings/service.ts`, `createProposal` ; aucun serveur distant, D-289) n'accepte que les types de trait `action` ou `decision` ; aucun
  trait « exigence » n'existe. Hors des fichiers attribués : question au propriétaire ci-dessous.
- **Compte sans droit de créer** : la garde (`permissionFor('meetings.createProposal')`) est dans le passage ; elle n'est donc pas jouée sur
  la branche. En V1 sans comptes (D-291 Q25), elle ne peut être essayée qu'en espace d'équipe simulé : à rejouer par la coordination après
  intégration (essai proposé : réunion annulée ou compte en lecture → aucun bouton `data-survey-propose-from`).

## Changements visibles

- Panneau « Sondages de la réunion » : nouveau bouton **Proposer une action depuis la synthèse** (sondage clos, synthèse lisible, geste offert).
- Nouvelle fenêtre « Proposer une action depuis « <titre> » » (synthèse + phrase « Rien n’est enregistré avant votre confirmation… »,
  bouton « Ne rien proposer »).
- `ProposalDialog` : avec `origin`, libellé « Extrait source (synthèse du sondage) » et natures restreintes ; sans `origin` (notes de
  réunion), **rien ne change**.
- Onglet « Sondages » : **rien ne change** (`SummaryView` sans `onPropose`).

## Contrat et migration

Aucun changement de `src/core/contracts/**`, aucune migration. Le passage ajoute une interface d'interface (`src/renderer/features/types.ts`) ;
ligne proposée pour `docs/CONTRACTS.md` § 8 :

> `MeetingPanelContext.propose?(source: MeetingProposalSource)` (atelier, S16, ajout facultatif) : ouvre `ProposalDialog` depuis un panneau
> de réunion avec un extrait, son libellé et les natures proposées ; absent sans droit `meetings.createProposal`, sur une réunion non
> modifiable ou sans type d'action.

## Fichiers modifiés

- `src/renderer/features/surveys/SummaryView.tsx` : `SummaryPick`, `summaryPicks`, `summaryExcerpt`, prop facultative `onPropose`.
- `src/renderer/features/surveys/MeetingSurveysPanel.tsx` : `proposalSource`, `proposeGate`, bouton de carte, fenêtre de synthèse.
- `src/renderer/features/meetings/ProposalDialog.tsx` : une prop facultative `origin` (rien d'autre).
- `tests/unit-web/mandat-atelier-ecrans.test.ts`, `tests/e2e/mandat-atelier.spec.ts` (neufs).
- Cette note.

## Commandes exécutées et résultats

Environnement préparé selon COMMUN § 6, plus le complément de la coordination (wasm ONE, bubblewrap) : toutes les étapes ont réussi (bubblewrap après un `apt-get update`, à ajouter au complément) ;
`git fetch --unshallow` fait, `990da057` présent.

- Essais rouges sur la base (code non écrit) : `npx vitest run tests/unit-web/mandat-atelier-ecrans.test.ts` → **10 échoués, 5 réussis**
  (les 5 verts sont ceux qui décrivent l'existant inchangé).
- Après le code : même fichier → **16 réussis sur 16** (après les suites de la relecture).
- Voisins unit-web : `sondages-reunion`, `sondages-ecrans`, `mandat-r2-seance-ecrans`, `mandat-r2-source-ecrans` → verts. Voisins
  intégration et unit : `proposals-kinds`, `proposals-point-decision`, `sondages-*` (16 fichiers) → **312 réussis**. Aucun essai `bao25*`
  n'existe dans le dépôt.
- `tests/unit-web/` complet (tête `a0242de1`) → **529 fichiers, 5 351 essais réussis**.
- `tests/unit/` complet (tête `a0242de1`) → **11 691 réussis, 55 ignorés, 2 échoués** (`formats-matrix`, `formats-pieces`) : Bubblewrap
  absent, `apt-get install -y bubblewrap` ayant d'abord échoué faute d'index de paquets. Après `apt-get update` et installation, ces deux
  fichiers rejoués seuls → **44 réussis, 1 ignoré**. Préparation de l'environnement, sans lien avec la tranche.
- `npm run typecheck` → 0 ; `npm run lint:boundaries` → « conformes » ; `npm run lint:overlaps` → « aucun chevauchement trouvé ».
- e2e, `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs … --trace off` :
  - **avec le passage appliqué dans l'arbre de travail, hors commit** : `mandat-atelier`, `sondages-reunion` (2), `sondages-synthese`,
    `proposals`, `mandat-r2-seance` (2), `mandat-r2-source` (3) → **10 réussis sur 10** ;
  - **sans le passage (tête de branche)** : `mandat-atelier` → **échoue à l'étape 2** (bouton absent), comme attendu.

## Mutations (une à la fois, essai `mandat-atelier-ecrans`, puis restauration)

| # | Mutation | Résultat |
|---|---|---|
| M1 | `ProposalDialog` ignore `origin` pour filtrer les natures | 1 rouge |
| M2 | `ProposalDialog` ignore `origin.excerptLabel` | 1 rouge |
| M3 | extrait sans sondage ni question | 2 rouges |
| M4 | extrait non borné | 1 rouge |
| M5 | aucun choix pour un commentaire | 4 rouges |
| M6 | boutons rendus sans `onPropose` | 1 rouge |
| M7 | geste offert pour un sondage ouvert | 1 rouge |
| M8 | natures « action et décision » | 1 rouge |

## Commits

- `7c2ae76733a531b05344e23aab3b8dfd14a40b4a` — essais (rouges sur la base).
- `3a75cd4ae57fb86e810407636c407899e38d760e` — code.
- `a0242de1517a98328d0e5f78dec1f0c3af70bb97` — suites de la relecture indépendante.
- Le commit de cette note suit.

## Relecture indépendante (agent en lecture seule, sans mes conclusions)

Retenu et corrigé : garde du passage sur le trait `action` (sinon fenêtre sans nature possible) ; placement du nouveau type du passage au-dessus
du commentaire de `MeetingPanelContext` ; boutons des options et des dates sortis des en-têtes de ligne (sous le tableau, nommés par la
réponse) ; aucun bouton pour une option ou une date à 0 réponse ; pas de geste si la synthèse n'est pas lisible ; essai e2e d'un sondage
nominatif calculé par la partie locale de l'application (l'essai d'anonymat unitaire ne pouvait pas échouer à lui seul) ; commentaire d'essai qui annonçait plus que
la preuve.

Non retenu, avec la raison :

- *Deux mises en forme de la synthèse (CH-12, `summaryTable` du noyau)* : `summaryPicks` ne calcule rien ; il reprend les chiffres de la
  synthèse calculée par la partie locale de l'application avec les mêmes aides d'affichage que l'écran (`fr`, `pct`, `displayValue`). `summaryTable` produit un tableau
  d'export à quatre colonnes, pas une phrase d'extrait.
- *Type en double et lecture par conversion de type (`offeredPropose`)* : inévitable tant que le passage n'est pas posé (la branche doit
  compiler sans lui). Après le passage, la coordination peut remplacer `SurveyProposalSource` par `MeetingProposalSource` importé de
  `../types` et lire `ctx.propose` directement ; la forme est identique.
- *Retour du focus au bouton de la carte après la fenêtre « Proposer »* : la fenêtre est rendue par `MeetingView` ; le focus revient à
  l'élément actif à l'ouverture (`Modal`), ici la synthèse déjà fermée. À traiter avec le passage si la coordination le juge utile.
- *`maxLength` et erreur affichée sur l'extrait de `ProposalDialog`* : préexistant ; la consigne n'autorise qu'une prop facultative dans ce
  fichier. L'extrait prérempli est borné à 10 000 caractères.

## Choix de la session, à confirmer

1. **Actions seulement** depuis une synthèse (pas de décision) : un vote n'est pas une décision (`VOTE_NOT_DECISION`, D-258) ; l'exigence
   n'est pas proposable (voir plus bas). Réversible : `traits` de `proposalSource`.
2. **Sondage clos seulement** : une conclusion d'atelier suppose la synthèse arrêtée.
3. L'extrait reste **modifiable** dans la fenêtre (comme pour une note), et la personne peut le raccourcir avant d'enregistrer.

## Passages demandés à la coordination

**1. `src/renderer/features/types.ts`** — ajout seul : interface `MeetingProposalSource` et méthode facultative `propose?` dans
`MeetingPanelContext`. **2. `src/renderer/features/meetings/MeetingView.tsx`, `MeetingContent`** — état `proposing`, droit lu par
`permissionFor('meetings.createProposal', …)`, `propose` remis aux panneaux seulement avec ce droit, sur une réunion modifiable et avec un type
d'action ; rendu de `ProposalDialog` avec `origin`. Raison : la frontière `features/<a>` → `features/<b>` interdit à `surveys` d'ouvrir la
fenêtre des réunions. Diff exact, joué en e2e (10 sur 10) :

```diff
diff --git a/src/renderer/features/meetings/MeetingView.tsx b/src/renderer/features/meetings/MeetingView.tsx
index b43676e4a..470f5d8cf 100644
--- a/src/renderer/features/meetings/MeetingView.tsx
+++ b/src/renderer/features/meetings/MeetingView.tsx
@@ -11,12 +11,14 @@ import { formatDateFr } from '../../../core/domain/dates';
 import { findState, findWorkflow } from '../../../core/domain/method-model';
 import { call } from '../../api/client';
 import { useQuery } from '../../api/hooks';
+import { permissionFor } from '../../components/permissions';
 import { plural } from '../../components/text';
 import { Badge, Button, ErrorBanner, FormField, Spinner, TabGroups } from '../../components/ui';
 import { StateBadge } from '../projects/StateBadge';
 import { meetingPanels } from '../registry';
-import type { ProjectContext } from '../types';
-import { concernsProject, useRunner } from './common';
+import type { MeetingProposalSource, ProjectContext } from '../types';
+import { concernsProject, proposableTypes, useRunner } from './common';
+import { ProposalDialog } from './ProposalDialog';
 import type { PassageRange } from '../../../core/meetings/proposal-source';
 import { MinutesPanel } from './MinutesPanel';
 import { ClosurePrompt } from './MinutesProcessing';
@@ -116,6 +118,12 @@ export function MeetingContent({
   const meetingId = m.id;
   const pending = d.proposals.filter((p) => p.proposal.status === 'pending').length;
   const panels = meetingPanels();
+  // Mandat D-288, atelier (S16) : geste « Proposer » offert aux panneaux (synthèse d'un sondage) ; rien sans le droit de proposer,
+  // sur une réunion non modifiable ou sans type d'action (la synthèse ne propose que des actions).
+  const [proposing, setProposing] = useState<MeetingProposalSource | null>(null);
+  const mayPropose = useQuery(() => permissionFor('meetings.createProposal', ctx.project.id), [ctx.project.id]).data === 'yes';
+  const hasAction = proposableTypes(ctx.method.definition).some((t) => t.traits.includes('action'));
+  const propose = mayPropose && d.editable.content && hasAction ? setProposing : undefined;
   const suggestHeld = d.minutesVersions.length > 0 && (d.category === 'todo' || d.category === 'active' || d.category === null) && d.editable.content;
   // Mandat D-288, r2-source (RD-3c) : « Lire le passage » d'une proposition ouvre le texte parlé au passage, onglet « Compte rendu ».
   const readPassage = (recordingId: string, range: PassageRange) => {
@@ -175,10 +183,20 @@ export function MeetingContent({
         // Panneaux des modules (pré-câblage P3-3 : enregistrement, chantier M), sous l'en-tête de la réunion.
         <section className="meetings-panels" aria-label="Panneaux de la réunion">
           {panels.map((p) => (
-            <Fragment key={p.key}>{p.render({ project: ctx, meetingId, category: d.category, editable: d.editable.content })}</Fragment>
+            <Fragment key={p.key}>{p.render({ project: ctx, meetingId, category: d.category, editable: d.editable.content, ...(propose ? { propose } : {}) })}</Fragment>
           ))}
         </section>
       )}
+      {proposing && (
+        <ProposalDialog
+          ctx={ctx}
+          meetingId={meetingId}
+          sourceLabel={proposing.label}
+          excerpt={proposing.excerpt}
+          origin={{ excerptLabel: proposing.excerptLabel, traits: proposing.traits }}
+          onClose={() => setProposing(null)}
+        />
+      )}
       {suggestHeld && step !== 'minutes' && <MarkHeldSuggestion meeting={m} ctx={ctx} />}
       {d.category === 'done' && (
         <div className="banner meetings-banner-info meetings-state" role="status" data-meeting-state="held">
diff --git a/src/renderer/features/types.ts b/src/renderer/features/types.ts
index dec510765..6156a2e44 100644
--- a/src/renderer/features/types.ts
+++ b/src/renderer/features/types.ts
@@ -157,6 +157,18 @@ export interface ViewAction {
   render(ctx: ViewActionContext): ReactNode;
 }
 
+/** Mandat D-288, atelier (S16), ajout : source d'une proposition faite depuis un panneau de réunion (synthèse d'un sondage). */
+export interface MeetingProposalSource {
+  /** Point d'origine montré dans le titre de la fenêtre. */
+  label: string;
+  /** Extrait prérempli, conservé avec la proposition (`meetings.createProposal`, `excerpt`). */
+  excerpt: string;
+  /** Libellé du champ de l'extrait. */
+  excerptLabel: string;
+  /** Natures proposées (traits des types d'objets). */
+  traits: readonly ('action' | 'decision')[];
+}
+
 /**
  * Contexte d'un panneau de module dans l'écran d'une réunion (pré-câblage P3-3, D3-6 b ; enregistrement, chantier M) :
  * la réunion affichée, la catégorie de son état et si son contenu est modifiable (réunion non annulée).
@@ -166,6 +178,11 @@ export interface MeetingPanelContext {
   meetingId: string;
   category: StateCategory | null;
   editable: boolean;
+  /**
+   * Mandat D-288, atelier (S16), ajout facultatif : ouvre la fenêtre « Proposer » des réunions (`ProposalDialog`) avec cette source.
+   * Absent quand le compte ne peut pas proposer ou que la réunion n'est pas modifiable : le module cache alors son geste.
+   */
+  propose?(source: MeetingProposalSource): void;
 }
 
 /** Panneau ajouté par un module sous l'en-tête d'une réunion (ex. enregistrement du micro, propositions d'IA). */
```

Après le passage : rejouer `tests/e2e/mandat-atelier.spec.ts`, `tests/unit-web/mandat-atelier-ecrans.test.ts`, `sondages-reunion*`,
`mandat-r2-*`, `proposals*`.

## Phrases du guide pour la coordination

Guide 09 (`docs/guide/09-reunions-enregistrements.md`), section « Sondage d’une réunion », nouvel élément après le point 4 :

> 5. **Sondage clos** : **Proposer une action depuis la synthèse**. La synthèse s’ouvre ; chaque option choisie, chaque date, chaque
>    commentaire et la moyenne d’une note portent un bouton **Proposer une action**. Il ouvre la fenêtre **Proposer** de la réunion,
>    avec l’extrait déjà rempli : le sondage, la question et la réponse choisie, sans aucun nom. Rien n’est enregistré tant que vous
>    n’avez pas cliqué **Enregistrer la proposition** ; la proposition attend ensuite son examen dans l’onglet « Propositions ». Le
>    bouton n’existe que si vous pouvez proposer depuis cette réunion et lire la synthèse du sondage. Seule une action peut être
>    proposée ainsi : un résultat de sondage n’est pas une décision.

Et, dans « Limites » de la même section :

> - un commentaire repris dans l’extrait d’une proposition est lisible par qui lit les propositions de la réunion, même sans lire les
>   sondages ; raccourcissez l’extrait dans la fenêtre si besoin.

## Questions pour le propriétaire

1. **Proposer une exigence depuis un sondage** : la consigne le demande, mais une proposition de réunion ne vise aujourd'hui qu'une action
   ou une décision (règle de la partie locale `src/backend`, sur le poste ; aucun serveur). Faut-il l'ouvrir aux exigences (tranche à part sur cette partie locale) ? Choix prudent retenu : actions seulement.
2. ~~Commentaire anonyme dans l'extrait~~ — **tranché par le propriétaire le 2026-12-10 (fil de la tranche)** : « on reste comme ça ».
   L'extrait reprend le commentaire tel quel, reste modifiable avant l'enregistrement, et le guide l'avertit. Motif : en V1 (D-289), seul
   le chef de projet lit les propositions ; la question sera reposée quand un mode équipe arrivera.
1 bis. La tranche « exigence » a été demandée par le propriétaire le 2026-12-10 ; elle est transmise à la coordination pour un fil à part.

## Limites

- Q12 : aucun poste Windows ni fichier Office réel joué ; essais sous Linux, application construite.
- Geste invisible sur la branche tant que le passage n'est pas posé.
- Accès limité non joué (V1 sans comptes, garde dans le passage).
