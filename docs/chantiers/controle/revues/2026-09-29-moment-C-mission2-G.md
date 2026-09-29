# Revue du moment C — mission 2 du chantier G (packs d'éléments, EC-39)

- Date : 2026-09-29
- Relecteur : agent indépendant de la coordination, en lecture seule sur le dépôt principal (fusions à blanc dans des
  arbres jetables, supprimés à la fin ; aucun commit ni poussée).
- Publication : rapport rendu par le relecteur, reproduit par la coordination sans modification de fond.
- Têtes vérifiées : branche G `origin/claude/chantier-g-studio-2` = `919dc3e` (base commune `d8daedc`) ; assemblage
  `d8daedc` puis `c40c59e` (avancé par la coordination pendant la revue). Fusions à blanc sans conflit : `332ceee` =
  `d8daedc` + G ; `a7bc968` = `c40c59e` + G. Branches K, L, N recontrôlées au fetch final (`af7a929`, `01a9ed1`,
  `3817e73`) : aucun recouvrement avec les packs.

## Verdict

**Intégrable sous réserves (listées, relance).** Aucun bloquant ; trois réserves (M2-G-1 champs dupliqués à
l'insertion, M2-G-2 remappage mal couvert par les tests, M2-G-3 écriture atomique recopiée).

## Commandes et résultats

| Commande | Résultat |
|---|---|
| `git diff --name-only …cool-curie...chantier-g-studio-2` | 18 fichiers, tous attribués à la mission 2 (fiche comprise) ; aucun fichier du Studio, du noyau, des registres ni de `types.ts` ; aucune dépendance ajoutée |
| `npm run verify` sur `332ceee` | code 0 (6 min) ; types, frontières, `lint:overlaps` (aucun chevauchement) ; Vitest 129 fichiers + 1 ignoré, **1 512 tests** + 4 ignorés ; e2e **63 réussis**, 1 ignoré ; `packs.spec.ts` réussi |
| `npm run verify` sur `a7bc968` | code 0 (5 min 45) ; Vitest 130 + 1 ignoré, **1 516 tests** + 4 ignorés ; e2e **64 réussis**, 1 ignoré |
| `npm run licenses` | code 0 (288 paquets de développement ; mentions MPL-2.0 et WTFPL déjà connues, non distribuées) |
| `node scripts/controle/check-overlaps.mjs --chantier G` | « aucun chevauchement trouvé » ; à examiner : `STATUT_CONTRADICTOIRE` (ligne 17 de `LIVRAISONS.md`, G « intégré, clos » de la mission 1) et `SYMBOLE_DOUBLE` (`ChecksumFn` dans `src/core/packs/format.ts:93` et `src/core/studio/pack.ts`) |
| Tests packs (unitaires + intégration) | 17/17 ; avec `studio.test.ts` sur la fusion G + L (`41f396a`) : 23/23 (l'empreinte d'un modèle survit à l'aller-retour avec les changements DOCX de L) |

Les nombres annoncés par la fiche de G (129 fichiers, 1 512 tests, 63 e2e, 11 + 6 tests) sont exacts.

## Constats

| Id | Gravité | Constat | Preuve | Correction proposée |
|---|---|---|---|---|
| M2-G-1 | **réserve** | Champs dupliqués à l'insertion : un champ absent de la cible est copié sous une clé tirée de son **libellé**, même si la clé du pack est libre ; formulaire puis workflow du même pack dans le même type → champs en double (`budget`/« Budget prévu » → `budget_prevu` puis `budget_prevu_2`), conditions du workflow sur les secondes copies ; `completeWorkflow` planifie transition par transition (deux copies pour deux transitions sur un même champ) ; une version suivante du pack ne retrouve jamais les champs déjà copiés (16 des 73 champs des méthodes fournies ont une clé différente du libellé). Résultat valide, rien d'existant touché, ajouts affichés. | `remap.ts:142,149` ; `insert.ts:175-201` ; l'e2e ne le voit pas (clés = libellés) | Garder la clé du pack quand elle est libre (`uniqueFieldKey(f.key, …)`) ; planifier une seule fois les champs des transitions choisies ; tests ; ADR et limites à jour |
| M2-G-2 | **réserve** | Remappage mal couvert : 4 mutations sur 11 non détectées (`otherField`, remappage des conditions de transition, options de `sameNature`, accord des clés entre types) ; le test « conditions remappées » compare à une clé égale à l'originale. | `tests/unit/packs.test.ts:220` ; mutations ci-dessous | Tests avec une clé différente du libellé, une cible en conflit, `otherField`, un enum sans certaines options, un workflow partagé par deux types |
| M2-G-3 | **réserve** | Écriture atomique recopiée (temporaire puis renommage, sans synchronisation sur le disque ; remplace un fichier protégé en écriture sans garder ses droits), contraire à CH-11 et à la règle unique `TECH.ecriture-atomique` (COORD) ; copie du motif de `studio/packs.ts:50-53` (dette de la coordination). | `packs/service.ts:192-195` ; `util/files.ts:22` | `writeFileAtomic(path, text, { failure })`, en gardant `CONFLICT` si le fichier existe sans `overwrite` |
| M2-G-4 | mineur | `category` toujours traité comme pseudo-champ, alors que le noyau ne le fait que s'il n'existe pas de vrai champ `category`. | `remap.ts:17` ; `domain/conditions.ts:33` | Reprendre la règle du noyau |
| M2-G-5 | mineur | `sameNature` ignore la formule : un champ saisi de même clé remplace le champ calculé du pack (formule perdue, champs d'entrée ajoutés pour rien). | `remap.ts:106-114` | Compter « calculé ou saisi » dans la nature, sinon copier ou signaler |
| M2-G-6 | mineur | L'empreinte ne couvre que `content` (clé, version, nom, auteur, date modifiables sans détection) ; conforme à l'ADR tel qu'écrit. | `format.ts:116,214` | Avant de figer le format v1 : étendre l'empreinte à l'enveloppe ou écrire la limite (choix de la coordination) |
| M2-G-7 | mineur | Profondeur d'imbrication non bornée : 5 000 `not` imbriqués → `RangeError` au lieu d'une `PosError VALIDATION` (pas de plantage) ; schéma partagé avec les packs de méthode (coordination). | `format.ts:205` | Intercepter et rendre « pack trop imbriqué » |
| M2-G-8 | mineur | L'insertion d'un workflow n'affiche pas les références de modèles (contrairement au formulaire). | `StudioInsert.tsx:144` contre `:82,120-125` | Afficher `TemplateRefs` aussi pour les workflows |
| M2-G-9 | mineur | Catégorie d'état en clé brute (`active`, `done`) au lieu de son libellé. | `StudioInsert.tsx:241` | Libellés du noyau |
| M2-G-10 | mineur | Pack forgé avec `typeKeys` accepté à la lecture (insertion ensuite refusée par la validation). | `format.ts:152` ; `elements.ts` | Refuser `typeKeys` à la lecture, comme l'ADR le dit |
| M2-G-11 | mineur | Fiche : ligne 4 « mission 2 (prévue, non lancée) » ; limites sans M2-G-1, 4, 5, 6 ; `ChecksumFn` déclaré deux fois. | `G-studio-2.md:4` | Corriger la fiche ; importer le type depuis `studio/pack.ts` (lecture seule) |
| M2-G-12 | information | Synchronisation (D3-2, P3-1) : `packs.import`, `read`, `export` prennent des chemins locaux, donc jamais captées (A3L-8), alors que la table `packs_versions` doit être répliquée (D3-8). | contrat `packs.ts` | Point ouvert pour la coordination et K : capter le contenu importé plutôt que le chemin |

## Conforme (vérifié)

- Lecture sans exécution : `JSON.parse` puis schémas zod stricts ; 1 Mio avant lecture ; 50 workflows, 50 formulaires,
  100 références, 200 champs ; aucun `eval` ni réseau ; pack de méthode refusé avec un message clair ; `formatVersion`
  supérieur refusé.
- Empreinte par `checksumOf` (`util/hash.ts`, JSON canonique) ; aucun autre calcul d'empreinte.
- Export : `requireAbsolute`, `refuseInsideDirectory` (chemin réel) ; remplacement seulement après confirmation ; dossier
  refusé. [hypothèse] Noms réservés Windows non traités (comme l'export des packs de méthode) : échec avec message, sans
  perte ; non essayé sous Windows.
- Import par copie seulement ; version identique sans effet ; conflit refusé avec copie proposée sous `targetKey` ;
  second contrôle dans la transaction ; déclencheur interdisant tout `UPDATE` ; aucune suppression.
- Insertion : brouillon complet validé par `validateMethodDefinition` avant d'être rendu ; « Appliquer » seulement si
  valide ; rien d'existant modifié.
- Références de modèles (D3-8 a) : correspondance exacte par empreinte ; homonymes seulement proposés ; aucun modèle
  créé ; `documents.*` lu par appels imbriqués (contrôlés).
- Accès : les 7 méthodes `packs.*` sous la règle par défaut (écriture, portée espace) ; essai en mode équipe : sans
  permission `FORBIDDEN` ; `packs.list` seul : liste lue, `create` refusé ; permission limitée à un projet : refus ;
  `packs.create` avec un modèle sans droit `documents.getTemplate` : refus (appel imbriqué contrôlé) ;
  `resolveTemplates` refusé sans droit `documents.*`, permis avec.
- Migration `packs.0001_versions` additive ; [hypothèse, lecture du code] entre dans la sauvegarde et l'export de
  l'espace ; aucun secret (auteur libre, `added_by`).

## Mutations

| Id | Mutation | Détectée |
|---|---|---|
| M1 | contrôle d'empreinte retiré | oui |
| M2 | validation avant rendu retirée | oui |
| M3 | remappage d'`otherField` retiré | **non** |
| M4 | remappage des conditions de transition retiré | **non** |
| M5 | contrôle des options dans `sameNature` retiré | **non** |
| M6 | refus d'export dans l'espace retiré | oui |
| M7 | association automatique par nom | oui |
| M8 | remappage des formules copiées retiré | oui |
| M9 | accord des clés entre types d'un workflow retiré | **non** |
| M10 | déclencheur d'immutabilité retiré | **non** (défense en profondeur ; aucun chemin d'`UPDATE`) |
| M11 | retrait des `typeKeys` supprimé | oui |

6 sur 11 détectées.

## Demandes 4 à 8 de G

- 4 (coordination) : `element_pack` dans `KIND_LABELS` ; libellé de `exported` dans le journal.
- 5 (à transmettre à K) : lecture `list`, `get`, `read`, `resolveTemplates` ; écriture `create`, `import` ; `export`
  avec une permission d'export (proposition du relecteur : `sources: ['path']` pour `read` et `import`).
- 6, 7 : rien à faire (contrôles croisés non demandés ; clé portable non nécessaire, vérifié).
- 8 : `remap.ts` comme aide réutilisable, après la correction de M2-G-1.

## À faire par la coordination à l'intégration

1. Registre : `UC13.packs-grain-fin` intégré ; ligne du chantier G ; `LIVRAISONS.md` ligne 17 ; proposition :
   `src/core/packs/remap.ts` comme règle unique du remappage des clés (responsable G).
2. Journal des contrats : `packs.*` (7 méthodes), format `project-os/element-pack` v1 (ADR G-2 proposée, à accepter
   après M2-G-6), migration `packs.0001_versions`, événements `element_pack`, `resolveAccessTarget` du module.
3. Gel de la migration `packs.0001_versions` (`tests/unit/migrations-frozen.test.ts`).
4. Libellés du journal (demande 4).
5. Transmission à K (demande 5) ; M2-G-12 pour P3-1.
6. EC-39, `STATUS.md` (UC-13) avec les limites.
7. Relance de G : M2-G-1 à M2-G-3, puis M2-G-4 à M2-G-11.

## Certitude

- Hypothèses : comportement sous Windows ; message vu en cas de `RangeError`.
- Propositions : colonne « Correction proposée » ; inscription de `remap.ts` au registre.
- Aucune décision du propriétaire prise.
