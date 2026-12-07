# Livraison X-S — rechercher une phrase dans toutes les versions des documents (mandat D-288, conditions transverses, vague 3)

Branche `claude/mandat-x-s`, base `0b5c9fbb8`. Lignes du registre : **S32-a**, **S32-b** (partie « recherche » ; la partie « export »
est reportée avec S36-a). Taille M. Faisable sous Linux, sans service réel ; Windows à qualifier (Q12).

État : **livré sur branche, à intégrer, pas terminé**. L'ouverture de la version visée (sélection et visionneuse) attend le passage
PI-3 de la coordination après doc-b3 (voir « Consommateur à poser »).

## Ce qui est livré (résultat vérifié)

- **Famille « Documents » de la recherche globale** (Ctrl + K) : une ligne par **version** d'un document dont le texte porte au moins
  un mot de la requête — toutes les versions, pas seulement la dernière. Lecture directe de `document_versions.content_text` (le texte
  que le module Documents garde à l'écriture de chaque version, `documents/service.ts` et `documents/migrations.ts`), depuis les
  sources du module `search` ; `documents/service.ts` n'est pas touché (`documents.search` reste sur la dernière version).
- La ligne dit : titre du document, référence, **« Version n · état des visas de cette version »**, projet, extrait du texte. L'état
  des visas est le décompte du noyau (`circuitSummary`, `core/doc-reviews/index.ts`) sur le circuit le plus récent ouvert sur **cette**
  version (« Version 1 · 1 visa sur 1 », « Version 3 · Circuit clos : 1 visa sur 2, 1 réserve ») ; sans circuit : « aucun circuit
  de visa ». Jamais « validé ».
- **Règle du titre** (modèle `caseRows`) : le titre du document aide à couvrir les mots mais ne fait jamais trouver une version seul ;
  l'extrait reste celui du texte. Le document reste trouvable comme **carte** par son titre, comme avant.
- **Archivé** (`document_details.archived_at`) : état `archived`, montré seulement avec la case existante « Chercher aussi dans les
  cartes archivées » ; **supprimé** (document ou projet) : seulement avec la case « corbeille ». L'ouverture ne restaure ni ne désarchive
  rien.
- **Texte long** : la règle de mots ne lit que 20 000 signes par champ ; le texte d'une version est lu en morceaux de 20 000 signes
  qui se chevauchent de 200 (`contentChunks`), un mot n'est jamais perdu à une frontière.
- **Espace d'équipe** : la famille n'est **jamais lue** (garde du module, `access_settings.team = '1'`, même règle que `isTeamDb`
  de `workcal/read.ts` et `isTeamSpace` de `meetings/spoken.ts`) : aucune ligne pour aucun compte, rien à filtrer ni à deviner. Une
  lecture ratée du réglage fait échouer la recherche (jamais une famille montrée par défaut).
- **Document géré** : même règle que le module Documents (`docContext`, `documents/service.ts`) — type présent dans la méthode **et**
  (trait « document » **ou** fiche `document_details`, conservation d'un document dont le type a perdu le trait). Une version portée
  par une carte ou une réunion sans fiche n'est jamais lue (reprise, réserve 3 de la relecture).
- Pages de versions plus courtes (100) que les autres (1 000) : un texte de version peut être long. Lecture par document puis par
  numéro de version (clé unique `document_id, version`) : une version dont le texte est **identique** à celui de la version précédente
  du même document n'est pas relue (son résultat est repris) ; elle **garde sa ligne** et son propre état de visas.
- Écran : groupe « Documents » ajouté en fin ; `routeOfHit` mène à l'onglet « Documents » du projet et porte en plus `document`
  (document et version) ; les autres familles gardent exactement leur forme (`{ route, meetingId }`). `SearchDialog` dépose la demande
  par `requestDocument` (nouveau `shell/menu/document-request.ts`, sur le modèle exact de `meeting-request.ts`).
- Guide 01 § « Chercher partout » mis à jour (famille **Documents**, ce qui est cherché, archivés et corbeille, ouverture, équipe).
  `SEARCH_TITLE` inchangé.

## Changements visibles (justifiés par S32-a, testés)

1. Une recherche globale en mode individuel peut rendre un groupe « Documents » de plus (en dernier). Les autres groupes, leur
   ordre, leurs routes et leurs textes ne changent pas.
2. Le total annoncé (« n résultats ») compte ces lignes ; le plafond de 5 000 lignes aussi.
3. En espace d'équipe : rien ne change.

## Contrat (ajout seulement) — ligne proposée pour `docs/CONTRACTS.md` § 8

> 2026-12-07 — `search.run` (module `search`, mandat D-288 X-S) : `SEARCH_KINDS` gagne `'document'` **en fin** (ajout) ; `kinds`
> l'accepte. Pour cette famille, `id` = version, `itemId` = document, `title` = titre du document, `typeLabel` = « Version n · état
> des visas » ; aucun champ nouveau de `SearchHit` / `SearchRawRow`. `SearchField` gagne `'content'` (poids 10, `search-rank.ts`).
> Famille jamais rendue dans un espace d'équipe. Aucune migration.

Pourquoi aucun champ nouveau : en mode individuel, `filterSearch` (`access/service.ts`, non touché, P6 décrit pour EQUIPE-DROITS)
garde tous les champs de la ligne brute et construit la ligne rendue sans champ nouveau ; la version et l'état des visas passent donc
dans les champs existants. En équipe, la même fonction ne garderait que `title`, `ref`, `description`, `assignee` d'une ligne de
famille inconnue : le texte (`content`, et le titre rangé sous `content`) serait retiré, aucune ligne ne serait couverte. Seconde
garde, prouvée par la mutation M1 (ci-dessous) : sans la garde du module, la réponse filtrée reste vide.

## Consommateur à poser par la coordination (passage PI-3, après doc-b3)

`DocumentsTab.tsx` et `DocumentView.tsx` sont tenus par doc-b3 pendant la vague ; x-s ne les touche pas. Cinq lignes :

- `DocumentsTab.tsx`, import : `import { takeRequestedDocument } from '../../shell/menu/document-request';`
- `DocumentsTab.tsx`, près de la l.81, à la place de `const [selected, setSelected] = useState<string | null>(null);` :
  `const [requested] = useState(() => takeRequestedDocument(ctx.project.id));`
  `const [selected, setSelected] = useState<string | null>(() => requested?.documentId ?? null);`
- `DocumentsTab.tsx`, au rendu de `DocumentView` du document `current` : `initialVersionId={current === requested?.documentId ? requested.versionId : undefined}`.
- `DocumentView.tsx` : prop facultative `initialVersionId?: string`, qui initialise `selectedVersion` et `viewing` (l.201-205 de la
  base) : `useState<string | null>(initialVersionId ?? null)` pour la version choisie, et la visionneuse ouverte sur elle quand elle
  est donnée. Un document archivé ou supprimé : la demande n'ouvre rien de plus que ce que l'onglet montre (aucune restauration).

Assertion e2e à ajouter alors à `tests/e2e/mandat-x-s-recherche-pieces.spec.ts`, après « le PV listé » :

```ts
await expect(page.locator('tr[data-version="1"]')).toHaveAttribute('aria-current', 'true');
await expect(page.locator('tr[data-version="2"]')).not.toHaveAttribute('aria-current', 'true');
// visionneuse ouverte sur la version 1 (libellé exact selon DocumentView après doc-b3)
```

Jusque-là : **limite** — un résultat « Documents » ouvre l'onglet « Documents » du bon projet, le document est listé, **sans
sélection** ; la demande déposée reste en attente sans effet (elle est remplacée par la suivante, jamais gardée au-delà de la
session de l'écran).

## Phrases du guide pour la coordination

- Guide 01, § « Chercher partout », puce « Ouvrir un résultat », après le passage PI-3 seulement : remplacer « ou pour un document
  l’onglet **Documents** de son projet » par « ou pour un document l’onglet **Documents** de son projet, sur la version trouvée ».

## Choix de la session, à confirmer

1. **Q4 (D-289, V1 = un poste)** : famille « Documents » non proposée dans un espace d'équipe, à aucun compte, sans fuite. Une
   ouverture en équipe demanderait la règle de `documents.search` (module Documents + lecture de l'élément) dans `filterSearch`
   (P6, EQUIPE-DROITS).
2. Seules les **versions des documents** sont cherchées (ni pièces jointes des cartes, ni comptes rendus, ni enregistrements :
   question de S32-a non tranchée).
3. **Une ligne par version trouvée** (pas une par document).
4. Le **titre ne fait jamais trouver seul**.
5. Archivé **seulement avec la case existante** « Chercher aussi dans les cartes archivées » (libellé inchangé ; le guide dit qu'elle
   couvre aussi les documents archivés).
6. Visas = **décompte de `circuitSummary`** du circuit le plus récent de la version, jamais « validé » ; un circuit retiré ou clos le
   dit (« Circuit retiré : … »).
7. L'onglet Documents reste sur **la dernière version** (`documents.search` inchangé).
8. L'ouverture **ne restaure ni ne désarchive** rien.

## Preuves

Essais rouges d'abord, prouvés sur la base `0b5c9fbb8` extraite dans un dossier jetable (aucun `git stash`) :
- R1 `tests/integration/mandat-x-s-recherche-pieces.test.ts` : 7/7 rouges (la phrase de V1 n'est trouvée nulle part ;
  `kinds:['document']` refusé, `VALIDATION`).
- R3 `tests/unit-web/mandat-x-s-recherche-ecran.test.ts` : sur la base, échec de chargement (module de demande absent) ; avec ce seul
  module ajouté à la base, 4/5 rouges (`KIND_LABEL.document` absent, groupe absent, `routeOfHit` sans demande, écran sans dépôt).
- `tests/unit/mandat-x-s-sources.test.ts` : 5/5 rouges ; `tests/integration/mandat-x-s-invite.test.ts` : rouge (`kinds` refusé).
- e2e `tests/e2e/mandat-x-s-recherche-pieces.spec.ts` : rouge sur la base construite (« Aucun résultat pour « bordereau trimestriel » »).

Après : vitest 4 fichiers nouveaux verts (7 + 1 + 5 + 5) ; non-régression vitest t10-* (unit, unit-web, intégration),
documents-natif, mandat-doc-c : 20 fichiers, 146 réussis, 2 sautés (existants) ; access, editeur-voyage, equipe-droits-g1a,
acces-fuites-balayage-complet, sd-realign-refuse, partage-projet, g46, migrations-frozen, bao21-visa-circuit, documents : 11 fichiers,
321 réussis, 1 sauté. e2e : nouveau + t10-recherche-globale, t10-comptes-limites, t10-cases : 8/8. `npm run typecheck` vert ;
`check-boundaries` conforme ; `check-overlaps --statique` : aucun chevauchement.

Mutations (chacune restaurée) :
- M1 garde équipe retirée : rouge (`mandat-x-s-recherche-pieces`, épreuve « espace d'équipe » : la lecture brute rend la ligne).
  L'essai invité reste vert : le filtre de droits retire déjà le texte (seconde garde, voir « Contrat »).
- M2 dernière version seulement : 5 rouges (la phrase de V1, titre, archivé et corbeille, plafond, équipe).
- M3 titre seul qui fait trouver : 2 rouges (règle du titre, unitaire et intégration).

Épreuve d'accès limité (S32-b) : espace d'équipe simulé, trois comptes (administratrice, membre qui ne lit que les actions, invitée
de la réunion « Comité »), jumeaux avec et sans le PV : recherche globale (7 requêtes × 3 jeux d'options), `documents.search`
(refusé `FORBIDDEN` à l'invitée et au membre dans les deux mondes) et rappels (calculés sur ce que leurs appels rendent) identiques ;
aucun titre, extrait, numéro de version ni état de visa du PV ; l'invitée retrouve la réunion par son titre, le membre l'action ;
contrôle positif : l'administratrice a le PV dans `documents.search` et dans ses rappels. L'écran ne fait aucun appel pour savoir.

Scénario de panne : `kinds` inconnu refusé (`VALIDATION`) ; plafond de 5 000 lignes atteint (5 005 versions fabriquées) : `capped`,
50 lignes, « Voir la suite » ; aucune écriture (toutes les tables, Journal du projet, détail du document identiques avant et après).

## Reprise après relecture indépendante (2026-12-07)

Relecture : aucun bloquant, trois réserves. Chacune vérifiée ; essais rouges d'abord.

### Réserve 1 — lenteur non mesurée : **juste**, mesurée, allègement appliqué, Demande posée

Mesure à la manière de T10 (étape 12) : `tests/integration/mandat-x-s-mesure.test.ts` (nouveau, sauté hors `T10_MESURE`, n'asserte
aucune durée). Lancer : `T10_MESURE=<fichier> npx vitest run tests/integration/mandat-x-s-mesure.test.ts`. Conteneur Linux du
service, Node 22.23.5 ; médiane de trois passes, `search.run` complet filtre compris, mode individuel. Monde : 20 projets × 20
documents × 5 versions d'environ 30 000 signes (2 000 versions, environ 60 millions de signes), sans carte en plus. « sans » =
toutes les familles sauf Documents ; « avec » = toutes.

| Monde | Mot | sans Documents | avec Documents, **avant** reprise | avec Documents, **après** reprise |
|---|---|---|---|---|
| versions toutes différentes | courant (2 000 lignes) | 13-14 ms | 2 325 ms | 2 232 ms |
| versions toutes différentes | rare (25 lignes) | 8-12 ms | 2 188 ms | 1 864 ms |
| versions toutes différentes | absent | 7 ms | 1 730 ms | 2 063 ms |
| versions identiques à la précédente | courant | 7 ms | 2 474 ms | 538 ms |
| versions identiques à la précédente | rare | 7-13 ms | 1 782 ms | 549 ms |
| versions identiques à la précédente | absent | 10-13 ms | 1 779 ms | 467 ms |
| espace d'équipe (administratrice) | courant | — | 7 ms | 8 ms (famille jamais lue) |

Mémoire tas : 390 à 934 Mo (espace d'essai entier compris). Les écarts avant/après sur les versions différentes sont du bruit de la
machine partagée (même travail). Coût : **environ 1 ms par version de 30 000 signes** (le pliage du texte, `searchFold`, sur tout
le texte, à chaque recherche), linéaire.

**Verdict** : le seuil [H] de 500 ms (T10-RECHERCHE-GLOBALE.md, étape 12, médiane d'un mot courant) est **dépassé d'environ quatre
fois** dès 2 000 versions différentes ; il est atteint vers **500 versions de 30 000 signes** (environ 15 millions de signes de texte
de versions dans l'espace). Le verdict « pas d'index » de T10 (D-111, D-113, D-122) **ne tient plus** pour un espace qui garde
beaucoup de versions longues ; il tient pour un petit espace (50 documents × 3 versions de 20 000 signes : de l'ordre de 100 ms,
estimé par la pente, non mesuré). La recherche est relancée à chaque pause de frappe (`SEARCH_PAUSE_MS` = 300 ms) et le serveur ne
s'arrête pas quand une recherche est remplacée par la suivante (comportement T10 de toutes les familles, non changé ici) : sur un
gros espace, les recherches se succèdent.

**Allègement appliqué** (proposé par la relecture) : une version au texte identique à celui de la version précédente du même document
n'est pas relue — environ quatre fois plus rapide dans ce cas (538 ms au lieu de 2 474). Il ne change rien quand chaque version change
le texte (cas courant). **Refusé : supprimer la ligne de cette version** (« lignes en double ») : chaque version a son propre état de
visas ; une version 2 identique à une version 1 visée doit rester trouvable comme version 2, et la version 1 comme version 1 (choix 3,
« une ligne par version » ; essai « allègement » ci-dessous).

**Demande à la coordination (DEM-X-S-1)** : décider pour la famille « Documents » entre (a) le lot **T10d** (index propre au poste,
jamais partagé ni envoyé, décrit à l'étape 12 de T10 ; FTS5 non sondé sous Electron et Windows), (b) une **borne** écrite (par exemple
les seules N dernières versions de chaque document, ou un budget de temps avec la phrase « recherche partielle » : décision
d'affichage), (c) l'arrêt côté serveur d'une recherche remplacée (contrat `search.run`, T10, toutes familles), ou (d) garder l'état
actuel avec la limite écrite. **Choix de la session, à confirmer** : (d) en attendant, le plus réversible — aucun résultat perdu, rien
de construit ; la limite est écrite ici et dans « Limites et points ouverts ».

### Réserve 2 — quatre règles non tenues : **juste**, quatre essais ajoutés

- **MC** (circuit le plus récent) : essai « deux circuits sur la version 1 (le premier retiré, le second rouvert) » : la ligne dit
  « Version 1 · 1 visa sur 1 » (second circuit). Vert sur le code d'avant (la règle était juste, non tenue) ; rouge sous MC.
- **ME** (projet à la corbeille) : essai « projet mis à la corbeille, case cochée : état `trash` ». Vert avant ; rouge sous ME.
- **MF** (types exclus) : remplacée par la règle alignée (réserve 3) ; essai « même règle que le module Documents » : rouge sur le code
  d'avant (une carte « action » portant une version forgée était trouvée), rouge sous trois mutations de la règle.
- **MG** (demande de version) : le geste d'ouverture est sorti de `SearchDialog` en une fonction unique `requestOpening`
  (`use-search.ts`) qui dépose la demande (réunion ou version) et rend la route ; `SearchDialog` l'appelle (aucune seconde copie).
  Essai de comportement (unit-web) : un résultat « Documents » dépose sa version, une réunion la sienne, une carte aucune. Rouge sur
  le code d'avant (fonction absente) et sous MG. Le comportement visible ne change pas (mêmes demandes, même ordre : demande, fermeture,
  navigation).

### Réserve 3 — deux règles « document géré » : **juste sur le fond, inexacte sur une conséquence**, règle alignée

Vérifié : la recherche lisait « type de la méthode et pas réunion » ; le module Documents lit « type de la méthode et (trait
« document » ou fiche) » (`docContext`, `documents/service.ts:2826`). Écart réel : une version portée par une carte (type sans trait,
sans fiche) était trouvée. **Inexact** : « un document géré dont le type a disparu de la méthode reste listé dans l'onglet Documents » —
l'onglet (`documents.list`) passe par `items.list`, qui **refuse tout le projet** (`WORKSPACE_INVALID`, `core/items.ts:156`) quand un
élément a un type absent de la méthode, et `documents.get` refuse l'élément (`VALIDATION`) ; la formule proposée
(`type?.traits.includes('document') || fiche`) aurait donc fait trouver par la recherche un élément que le module Documents refuse. Règle
appliquée, celle de `docContext` : `type && (type.traits.includes('document') || fiche présente)`, la fiche lue par la jointure
`LEFT JOIN document_details` déjà présente (`d.document_id AS details_id`). `documents/service.ts` n'est pas touché ; la règle reste
écrite deux fois (module Documents, recherche) : voir « Limites et points ouverts ».

### Fichiers de la reprise

`src/backend/modules/search/service.ts`, `src/backend/modules/search/sources.ts`, `src/renderer/features/search/use-search.ts`,
`src/renderer/features/search/SearchDialog.tsx`, `tests/integration/mandat-x-s-recherche-pieces.test.ts` (+4 essais),
`tests/unit-web/mandat-x-s-recherche-ecran.test.ts` (+1 essai, contrôle du source adapté), `tests/unit/mandat-x-s-sources.test.ts`
(paramètres de la requête), `tests/integration/mandat-x-s-mesure.test.ts` (nouveau), cette note.

### Preuves de la reprise

- Rouges d'abord, sur le code d'avant la reprise (`b9ab921d9`, fichiers source remis par `git show` puis restaurés, identité
  vérifiée par `cmp`) : 3 rouges (règle « document géré » ; `requestOpening` ×2). Sur la base `0b5c9fbb8`, tous ces essais sont
  rouges (famille et module de demande absents, voir « Preuves »).
- Mutations, chacune restaurée (script hors dépôt) : MC 1 rouge ; ME 1 rouge ; MF (tout type de la méthode) 1 rouge ; MF2 (fiche
  ignorée) 1 rouge ; MF3 (ancienne règle « pas réunion ») 1 rouge ; MG 1 rouge ; MH (reprise sans comparer le texte) 7 rouges ; MI
  (version identique sans ligne) 1 rouge.
- Après : `mandat-x-s-recherche-pieces` 11/11, `mandat-x-s-recherche-ecran` 6/6, `mandat-x-s-sources` 5/5, `mandat-x-s-invite` 1/1.
  Non-régression : t10-* (unit, unit-web, intégration), mandat-x-s-*, documents-natif, documents, mandat-doc-c (unit-web et
  intégration), bao21-visa-circuit, access : 24 fichiers, 211 réussis, 3 sautés (les deux mesures T10 et la mesure X-S, hors
  `T10_MESURE`), 0 échec.
- `npm run typecheck` vert ; `npm run lint:boundaries` conforme.
- e2e (écran changé : ouverture d'un résultat) : `node scripts/build.mjs` puis `run-e2e.mjs` de `mandat-x-s-recherche-pieces`,
  `t10-recherche-globale` (ouverture de la bonne fiche, dont une réunion), `t10-comptes-limites`, `t10-cases` : 8/8.

## Limites et points ouverts

- Ouverture sur la version : après PI-3 (ci-dessus). Jamais « terminé » avant l'e2e joué sur le produit assemblé.
- Le texte d'une version est celui que le module Documents a gardé (`content_text`) : un fichier dont le texte n'est pas extrait
  (image, PDF scanné) n'est pas trouvé ; une version reçue d'un autre poste sans texte non plus.
- Export du dossier (S36-a et la partie « export » de S32-b) : reporté (zone SAV-FINALISATION et EQUIPE-DROITS).
- Windows (Q12) : non qualifié.
- **Lenteur sur un gros espace** (reprise, réserve 1) : environ 1 ms par version de 30 000 signes, à chaque recherche ; seuil de
  500 ms dépassé vers 500 versions longues et différentes. Demande DEM-X-S-1 à la coordination (index T10d, borne, arrêt d'une
  recherche remplacée, ou limite écrite).
- **Règle « document géré » écrite deux fois** (module Documents, `docContext` et `list` ; recherche, `documentRows`) : une seule
  implémentation demanderait d'exporter un prédicat depuis le module Documents ou le noyau (`core/domain`), fichiers non attribués à
  X-S ; l'essai « même règle que le module Documents » tient l'égalité des deux.
