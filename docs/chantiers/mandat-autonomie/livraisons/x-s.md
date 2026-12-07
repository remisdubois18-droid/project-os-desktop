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
- Pages de versions plus courtes (100) que les autres (1 000) : un texte de version peut être long.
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

## Limites et points ouverts

- Ouverture sur la version : après PI-3 (ci-dessus). Jamais « terminé » avant l'e2e joué sur le produit assemblé.
- Le texte d'une version est celui que le module Documents a gardé (`content_text`) : un fichier dont le texte n'est pas extrait
  (image, PDF scanné) n'est pas trouvé ; une version reçue d'un autre poste sans texte non plus.
- Export du dossier (S36-a et la partie « export » de S32-b) : reporté (zone SAV-FINALISATION et EQUIPE-DROITS).
- Windows (Q12) : non qualifié.
