# Consigne de la tranche ch-rd (mandat D-288, après D-293)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (historique complet, feuilles de style, méthode).

- Branche : `claude/mandat-ch-rd`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/ch-rd.md`.
- Taille : M.

**Décision du propriétaire D-293, Q27, mot pour mot :** « Oui et cela ce remplit automatiquement et créer les tâches dans le kanban
aussi tout doit être lié et bien sûr le chef de projet peux refuser ou il sélectionné celle qui doit être suivie ».

Le texte qui suit reprend le cadrage de la coordination (lecture seule sur `e93649262`, section « Tranche 2 »). Les numéros de ligne
ont pu glisser : revérifie-les.

**Lectures de la coordination, retenues comme choix prudents et réversibles.** Écris-les dans ta note comme « à confirmer ».
- **Lien entre la décision et la réserve.** Il passe par une phrase de provenance stable dans la description. La réserve et sa
  tâche ont, elles, un vrai lien (`relates`). Un lien en base (contrat, migration) reste possible si le propriétaire le demande.
- **Champ de description.** Le type réserve doit en avoir un.
- **Clôture.** Une clôture avec réserves ne crée rien. Les réserves se suivent après une réouverture.
- **« Tout doit être lié ».** Chaque réserve suivie est reliée à sa tâche, et les deux à la décision par la provenance. L'historique
  de la décision dit « Réserves suivies : RS-1, RS-2 ».

**Tranches parallèles.** l3-6 tourne en même temps dans sa propre session, sur des fichiers disjoints : le guide 04 est à elle.
Écris ta phrase pour le guide 04 dans ta note : « une action née d'une réserve apparaît dans la colonne des cartes nouvelles, ou
dans la colonne de son statut si le projet l'a choisi ». Les tranches de la vague 5 tournent aussi : n'en touche aucun fichier.

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « Réserves d'un jalon validé avec réserves : suivies une à une, avec une tâche au Kanban, toutes liées » (D-293 Q27).

**Geste.**
- Claire enregistre « Validé avec réserves » sur la sortie d'une étape ou sur un point de validation.
- Project OS ouvre d'office « Suivre ces réserves ? », avec une ligne par réserve préremplie et modifiable.
- Elle décoche ce qui ne mérite pas de suivi, ou choisit « Ne rien suivre », puis confirme.
- Chaque ligne cochée donne une réserve, à l'état initial, et une action « Lever la réserve : … », visible au tableau. Les deux sont reliées entre elles et rattachées à la décision.
- « Annuler » défait tout en une fois.

**Lignes couvertes.**
- CH-RD (`SUIVI.md:644`) et la ressaisie qui lui correspond (`SUIVI.md:113`).
- `DECISIONS_OUVERTES_PROPRIETAIRE.md` n° 84 (l. 553) : réponse D-293, à noter par la coordination.
- EXT-E3, en partie seulement : des réserves avec une action à suivre.

## 2. Fichiers attribués

**Fichiers existants à modifier**
- `src/renderer/features/projects/PhasesTab.tsx` :
  - envelopper les deux `onSubmit` (l. 605-616 et 626-636) pour garder la vue rendue par `phases.decide` et ouvrir la fenêtre d'office ;
  - `DecisionHistory` (l. 132-148) : props facultatives pour « Réserves suivies : RS-1 (ouverte)… » et le bouton « Suivre ces réserves… » ;
  - rendu de la fenêtre.
- `src/renderer/features/projects/ClosurePanel.tsx` : petit changement seulement. Après une clôture avec réserves, une phrase ; après réouverture, passer les props facultatives à `DecisionHistory` (l. 219).
- `src/renderer/features/quality/RecetteTab.tsx` : `MilestoneReserves` (l. 302-322), dont la phrase de la l. 309, qui devient fausse.
- `docs/guide/05-phases-jalons.md` : § « Décider un jalon » (l. 91-107) et § « La recette » (l. 277-279). **Responsable unique du guide 05.**

**Fichiers nouveaux**
- `src/core/quality/reserve-follow.ts` : noyau pur.
- `src/renderer/components/reserve-follow.tsx` : fenêtre, déroulé et résumé. Il est partagé par `features/projects` et `features/quality` ; un module de `features/` n'en importe pas un autre (précédent `linked-create.tsx`).
- `src/renderer/components/reserve-follow.css` : feuille neuve.
- Essais :
  - `tests/unit/mandat-ch-rd-reserves.test.ts` ;
  - `tests/unit-web/mandat-ch-rd-ecrans.test.ts` ;
  - `tests/integration/mandat-ch-rd-reserves.test.ts` ;
  - `tests/e2e/mandat-ch-rd-reserves.spec.ts` ;
  - `tests/fixtures/mandat-ch-rd/methode.ts` : `methodeRecette()` de `tests/fixtures/bao14/methode.ts`, importée en lecture, plus le rôle `description` sur le type `reserve`.
- Note de livraison `docs/chantiers/mandat-autonomie/livraisons/ch-rd.md`.

**Essais existants à ajuster** : aucun prévu.
- La lecture des droits doit être paresseuse, c'est-à-dire faite à l'ouverture de la fenêtre. Ainsi `tests/unit-web/bao14-lectures.test.ts:45-53`, qui fige les appels `decisionFor` à `items.create` et `items.delete`, reste vert.
- `tests/e2e/phases.spec.ts:59-62` utilise une méthode sans type réserve. On n'y voit qu'un avis non modal et le parcours continue. La capture `12-phases` changera ; c'est à relire, pas une erreur.

## 3. Fichiers en lecture seule et passages à demander

**Lecture seule, réutilisés tels quels**
- `src/renderer/components/linked-create.tsx` : patron du verrou, de la reprise sans recréation, de « Relier à nouveau », de « Annuler » (corbeille avec la révision de création) et de « gardé si modifié ».
- Dans `src/core/raid/treatments.ts` :
  - `CHAIN_LINK_KIND = 'relates'`, l. 22-27 ;
  - `describeInto`, l. 125-130 ;
  - `boundedTitle`.
- `src/core/quality/config.ts` : `resolveQualityConfig`, l. 202-209.
- `src/core/quality/campaigns.ts` : `reserveStatus`, pour l'état affiché.
- `src/core/domain/method-model.ts` : `roleField`, l. 43-46, et `typesWithTrait`, l. 48-50.
- `src/renderer/components/permissions.ts` : `decisionFor` et `permissionFor`.
- `src/backend/modules/core/phases.ts` : inchangé. `recordDecision` est à la l. 677 ; le texte des réserves est gardé tel quel aux l. 904 et 998.
- `src/core/contracts/api/core.ts`, l. 447-459 et 424-430 : inchangé.

**Passages demandés : aucun.** Ni contrat, ni migration, ni droit nouveau. Les appels utilisés existent déjà : `items.create`, `links.create`, `items.delete`, `links.delete`, `links.list`, `phases.overview`.

## 4. Instructions d'implémentation

### 4.1 Éligibilité : `followTypes(def)` dans le noyau

La méthode doit avoir les trois éléments suivants. S'il en manque un, **rien n'est proposé** et l'écran dit pourquoi.

- Un type réserve : `resolveQualityConfig(def).config?.reserves?.typeKey`. Sinon : « La méthode de ce projet n'a pas de type de réserve suivie (Studio, « Recette et qualité ») : les réserves restent en texte. »
- Ce type a un champ de rôle `description`, de type texte ou texte long, non calculé. Sinon : « Le type « Réserve » n'a pas de champ de description : Project OS n'aurait pas où écrire de quelle décision vient la réserve. » C'est un choix à confirmer ; voir 4.4.
- Un type d'action : trait `action`, présent dans une vue `kanban`, autre que le type réserve. Sinon : « La méthode n'a pas de type d'action affiché au tableau. » S'il y en a plusieurs, on prend le premier par défaut et une liste permet de choisir.

Le projet doit aussi être modifiable (`projectWritable`).

### 4.2 Découpage en lignes : `reserveLines(text)`

- Ramener les fins de ligne et découper sur les sauts de ligne.
- S'il n'y a qu'une ligne non vide qui contient « ; », découper sur « ; ».
- Pour chaque ligne :
  - retirer les puces et numéros de tête : `-`, `–`, `—`, `•`, `*`, `·`, `1.`, `1)`, `(1)`, `a)` ;
  - retirer les espaces et un « ; » final ;
  - écarter les lignes vides ;
  - écarter les doublons, en comparant sans tenir compte de la casse ni des espaces.
- Pas de découpage sur la virgule ou le point.
- Au plus 20 lignes ; au-delà, la phrase le dit et les lignes restent modifiables.
- Titre borné à 500 signes (`boundedTitle`). Le texte complet va dans la description.

### 4.3 Brouillons et lien avec la décision, sans contrat

- **Phrase de provenance** `decisionOrigin(decision, milestoneLabel)`. Elle est faite des champs **immuables** de la décision : nature, date et heure de `decidedAt`, `decidedBy`, plus le libellé du jalon pour la lecture. Par exemple : « Réserve de la décision « Validé avec réserves » du 08/12/2026 à 14:32 (Claire Martin), point « Go MEP » de l'étape « Recette ». »
  - La partie qui sert de clé est stable : nature, date, heure, auteur.
  - Le libellé d'étape n'en fait pas partie, car il peut changer avec une version de la méthode.
- **Réserve R** :
  - `{ typeKey: réserve, title: ligne, fields: describeInto(typeR, [provenance, ligne complète si coupée]) }` ;
  - aucun état choisi : elle naît à l'état initial, jamais « Bloquante » d'office, comme pour x-q.
- **Action T** :
  - `{ typeKey: action, title: "Lever la réserve : " + ligne, fields: describeInto(typeT, ["Action pour lever la réserve RS-n « … ».", provenance]) }` ;
  - ni personne ni échéance préremplies, comme pour x-q ;
  - elle naît à l'état initial.
- **Lien** : `links.create { fromId: T, toId: R, kind: CHAIN_LINK_KIND }`. C'est le lien existant, lisible dans les deux sens, dans les fiches et la matrice.
- **Retrouver les réserves suivies** : `followedFrom(decision, items)` rend les réserves non supprimées du type réserve dont la description contient la clé de provenance, avec leur état (`reserveStatus`). C'est **la seule règle**, employée par PhasesTab, ClosurePanel, RecetteTab et la fenêtre.
  - Une ligne déjà suivie, c'est-à-dire dont le titre égale celui d'une réserve retrouvée, apparaît « déjà suivie (RS-1) », décochée et non modifiable.
  - Les actions sont listées par les liens dans RecetteTab, qui lit déjà `links.list` (`RecetteTab.tsx:504`). PhasesTab ne lit rien de plus.
- **Retrouver la décision qu'on vient d'enregistrer** : `latestDecision(overview.decisions, { phaseKey, pointKey, kind: 'approved_with_reserves' })`, en triant par `decidedAt` puis par numéro.

### 4.4 Pourquoi aucun contrat, et l'option écartée

- Le lien entre la décision et la réserve est textuel, mais fait d'une phrase stable et lisible, avec une règle unique.
- Limite écrite : si la personne efface la phrase de provenance de la description, la réserve n'est plus retrouvée pour cette décision, et la ligne peut être reproposée.
- **Option écartée : un contrat solide**, de taille L. Il faudrait :
  - une table `milestone_decision_followups` (décision, élément) dans le module core ;
  - une méthode `phases.followReserves` ;
  - le champ facultatif `MilestoneDecision.followedIds` ;
  - les entrées `catalog`, `domains`, `profiles` et `recovery-fields` ;
  - une migration core ;
  - et EQUIPE-DROITS et SD sont touchés.
- Ce contrat n'est à prendre que si la coordination juge le lien textuel insuffisant.

### 4.5 Déroulé : `ReserveFollowRun` dans `reserve-follow.tsx`

**Création.** Pour chaque ligne cochée, dans l'ordre : `items.create` R, puis `items.create` T, puis `links.create` T→R.
- Un seul déroulé à la fois : un second clic rend la même promesse.
- Panne :
  - on s'arrête et on dit : « 2 réserves suivies ; « … » n'a pas abouti : <motif> » ;
  - « Reprendre » continue sans jamais recréer R ni T ;
  - « Relier à nouveau » pose le lien manquant.

**Annuler tout**, offert seulement si `items.delete` et `links.delete` sont à « oui » :
- `items.delete` de chaque T et de chaque R, avec leur révision de création ;
- puis `links.delete` des liens posés ;
- un élément modifié depuis sa création (`CONFLICT`) est gardé avec son lien, et c'est dit, comme dans `linked-create.tsx:115-133`.

**Droits.** Ils sont lus à l'ouverture de la fenêtre par `decisionFor` : `items.create`, `links.create`, `items.delete`, `links.delete`. Les droits par type sont décidés par le noyau ; un refus arrête le déroulé, avec son motif.

**Rien n'est écrit avant « Suivre les N réserves ».** « Ne rien suivre » ferme la fenêtre sans aucun appel.

### 4.6 Points d'entrée

- **PhasesTab, après un « Validé avec réserves » réussi.**
  - Méthode éligible : la fenêtre s'ouvre d'office.
  - Méthode non éligible : un avis **non modal** donne le motif.
  - Dans `DecisionHistory` : « Réserves suivies : RS-1 (ouverte), RS-2 (levée) » et « Suivre ces réserves… » s'il reste des lignes non suivies et si le projet est modifiable.
- **RecetteTab, `MilestoneReserves`.**
  - Ce sont les décisions d'étape et de point (`phases.overview`).
  - On y voit le même résumé, plus les actions reliées, et le même bouton.
  - La phrase de la l. 309 est remplacée.
- **Clôture.** Le projet passe en lecture seule (`assertWritable`), on ne peut donc rien créer.
  - ClosurePanel dit : « Projet clôturé : ces réserves restent en texte. Rouvrez le projet pour les suivre une à une. »
  - Après réouverture, ClosurePanel offre le bouton dans son `DecisionHistory`.
  - Choix à confirmer ; voir la question facultative.

### 4.7 Interaction avec l3-6

- T n'est jamais rangée par ch-rd : aucun `board.placeCard`.
- Mode « Non » ou sans réponse : T apparaît dans la colonne des cartes nouvelles, à l'état initial.
- Mode « Oui » : la règle de l3-6 (`effectivePlacement`, sans rangement) la montre dans la colonne-statut de l'état initial, ou dans la colonne d'accueil s'il n'y en a pas.
- Rien à coder dans ch-rd pour cela. Un essai croisé est à poser par la coordination à l'intégration (voir l'ordre d'intégration).

### 4.8 Effets visibles à écrire dans la note

- Les actions créées comptent dans les nombres du projet et dans les prérequis, par exemple « aucune action ne reste ouverte » à la clôture : c'est voulu.
- Les projets existants : aucune donnée n'est changée. Les décisions passées avec réserves offrent « Suivre ces réserves… » si la méthode est éligible.

## 5. Recette

**Essais rouges d'abord.**

**Unitaire** `tests/unit/mandat-ch-rd-reserves.test.ts` :
- `reserveLines` : puces, numéros, « ; », lignes vides, doublons, plus de 20 lignes, ligne de plus de 500 signes ;
- `followTypes`, avec les quatre motifs ;
- brouillons : provenance, état non choisi ;
- `followedFrom` : clé stable, réserve supprimée exclue ;
- `latestDecision`.

**Écrans (unit-web)** `tests/unit-web/mandat-ch-rd-ecrans.test.ts` :
- la fenêtre est préremplie et modifiable ;
- « déjà suivie » est décochée ;
- aucun appel avant confirmation ;
- « Ne rien suivre » : zéro appel ;
- déroulé : verrou, reprise sans recréation, « Annuler » qui garde un élément modifié ;
- PhasesTab ouvre d'office seulement si la méthode est éligible ; sinon l'avis non modal ;
- projet en lecture : aucun bouton ;
- `bao14-lectures` reste inchangé.

**Intégration** `tests/integration/mandat-ch-rd-reserves.test.ts`, appels de l'écran rejoués par l'API :
- les deux éléments sont à l'état initial ;
- le lien `relates` T→R est posé ;
- « Annuler » met les éléments à la corbeille et retire les liens ;
- `board.get` montre T sans rangement, donc dans la colonne d'accueil ;
- espace d'équipe simulé :
  - Observatrice : aucun appel d'écriture et aucun refus inscrit, puisque les droits sont lus sans trace ;
  - compte sans `items.create` sur le type réserve : rien n'est créé, motif dit ;
  - compte sans `links.create` : R et T sont gardés et « Relier à nouveau » est offert.

**e2e** `tests/e2e/mandat-ch-rd-reserves.spec.ts`, sur la fixture ch-rd :

(a) Point « validé avec réserves » sur trois lignes.
- La fenêtre s'ouvre d'office ; Claire décoche une ligne et confirme.
- Recette : RS-1 et RS-2 sont ouvertes.
- Tableau : deux actions dans la colonne des cartes nouvelles.
- L'historique des décisions dit « Réserves suivies : RS-1, RS-2 ».
- La fiche de l'action montre le lien vers RS-1.

(b) « Annuler » : tout passe à la corbeille.

(c) Panne : coupure de `links.create` par le pont d'essai de x-q. « Relier à nouveau » donne un seul élément et un seul lien.

(d) « Ne rien suivre » : zéro élément créé.

(e) Méthode de la bibliothèque : avis non modal, aucun élément créé.

(f) Relance : la décision et les réserves suivies sont retrouvées.

(g) Clôture avec réserves : la phrase est dite ; après réouverture, le bouton est offert.

**Mutations**, une à une :
- découpage sans retrait des puces ;
- création sans confirmation ;
- lien T→R omis ;
- « Annuler » qui ne retire que les réserves ;
- ligne déjà suivie reproposée cochée ;
- proposition faite alors que la méthode n'a pas de type réserve ;
- réserve créée « Bloquante » ;
- phrase de provenance absente.

**Essais voisins à rejouer**
- vitest : `bao14-*`, `mandat-x-q-*`, `mandat-j3-*`, `mandat-j1-decideurs`, `w4-6-boutons-grises`, `f2-ecrans`, `phase-roles`, `sm14-*`, `pil-guide-constat`, `cal-mots-depart` (rejeu seulement), `m1-mots-*`, `a1-*`, `aud-*-pluriels`, `onglets-projet-garde`, `pil-boutons-droits` (rejeu seulement).
- e2e : `phases`, `mandat-j3-go-mep`, `phase-roles`, `sm14-points`, `mandat-l2-preuve-jalon`, `bao14-recette`, `mandat-x-q-chaines`, `sm30-recette-principale`, `pil-boutons-droits`.

## 6. Contrat, migration, taille

- Contrat : **aucun**. Migration : **aucune**. Droit nouveau : **aucun**.
- **Taille : M.**

---

