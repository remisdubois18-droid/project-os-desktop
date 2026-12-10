# Consigne de la tranche x-e (mandat D-288, dossier d'exploitation remis au support et enseignements réutilisés, vague 9)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `docs/chantiers/mandat-autonomie/livraisons/x-e.md`.
- Taille : M (deux étapes : x-e-run puis x-e-rex, un commit chacune au moins). Passage au registre : CH-374.
- Cadrage : `cadrage/v8-inventaire-reste.md` (A11 et A11b) ; notes `livraisons/doc-b3.md`, `ch-rd-m.md`, `suites-libelles.md`. Cette
  consigne prévaut.
- Décisions : D-294 (type « Réserve »), D-301 (visa reçu daté), D-307 (pas de signature électronique en V1). **Choix de la coordination** :
  EXT-E3 et EXT-E4 ne dépendent pas de Q11 (forme de la demande avant projet), qui reste ouverte. **Expression_Besoin n'est pas
  réintroduit.**

**Tranches parallèles (vague 9).** r1-panne (CH-369), rd-4g (CH-370), ti-invitation (CH-371), doc-f (CH-372), deck-doc-g (CH-373),
x-e (CH-374), x-b4 (CH-375), atelier (CH-376) : fichiers deux à deux disjoints. Ne touche à aucun fichier attribué à une autre tranche
(liste dans `docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 9 »).

## 1. Gestes et critères

1. **x-e-run (EXT-E3).** Depuis l'onglet Documents, « Créer ce livrable » propose un **dossier d'exploitation** (modèle neutre, aucune règle
   d'organisation) rempli par les données du projet : réserves suivies avec le responsable et l'échéance de leur action, contacts, pièces
   à remettre ; sections sans donnée « à rédiger ». Claire le remet au support et inscrit **l'accusé du support** comme un visa reçu daté
   (D-301 : date déclarée, source, jamais dans le futur).
2. **x-e-rex (EXT-E4).** En créant un projet, l'assistant montre les **enseignements des projets clos de la même méthode** que le compte peut
   lire (bilan, REX), à ouvrir d'un clic ; rien n'est recopié d'office. Compte qui ne lit pas un projet clos : il n'apparaît pas.

## 2. Fichiers attribués

- `src/core/documents/library-deliverables.ts` (modèle neutre ajouté à `PROJECT_DELIVERABLES` ; liaisons existantes réutilisées).
- `src/renderer/features/documents/DocumentsTab.tsx`.
- `src/renderer/features/projects/NewProjectWizard.tsx` (insertion seulement ; zone L1-B tenue par le mandat).
- Lecture filtrée par droits des projets clos : réemploi de la recherche existante (voir `t10-recherche-archives`) ; une méthode neuve si
  indispensable, décrite en passage (contrat `projects` : coordination).
- `docs/guide/04-projets-vues.md` (seule tranche responsable du guide 04 pendant la vague) ; phrases pour le guide 08 dans ta note.
- Essais neufs `mandat-x-e*`.

## 3. Règles

- Les méthodes fournies ne changent pas. Aucun nom d'organisation ; le pack Exempleville reste facultatif.
- Pas de nouveau type de visa : l'accusé est un visa reçu (D-301) sur la version remise.

## 4. Recette

Unitaire (liaisons du dossier, sections « à rédiger »), intégration (accusé inscrit, date future refusée ; projets clos filtrés par
droits), e2e : créer le dossier, le compléter, inscrire l'accusé ; créer un projet et ouvrir un enseignement. Voisins : `mandat-doc-b3*`,
`mandat-ch-rd*`, `mandat-suites-libelles*`, `mandat-l1-*`, `library*`, `new-project*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
