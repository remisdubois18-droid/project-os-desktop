# METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS — Vue « Registre des documents » dans toutes les méthodes de la bibliothèque (un lot de dix versions nouvelles)

*(Titre élargi par D-265 ; fiche renommée de `METHODE-HYBRIDE-VUE-DOCUMENTS.md` en `METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS.md`, le
2026-11-20, avant toute inscription au registre.)* *(Orchestrateur, moment A, D-265, renommage de la fiche.)*

- **Branche** : `claude/methodes-bibliotheque-registre-documents` (à créer au lancement)
- **UC** : UC-04 (méthodes fournies, versions figées, version épinglée au projet) ; aucun UC clos. Ergonomie de la barre
  d'onglets (suite de la question 4 d'ONGLETS-PLUS) sans UC métier nouveau.
- **État** : prévu — fiche écrite le 2026-11-20 au moment A de la relance D-264 (procédure CTRL-5), élargie par D-265 ; **inscrit** au
  registre (CH-142, `UC04.bibliotheque-registre-documents`) ; passe à « actif » au lancement de la session. *(Orchestrateur, moment A, D-265, contre-relecture.)*
- **Niveau du modèle** (proposé) : **N1, Opus 5.5, effort moyen**. Raison : dix versions nouvelles de méthodes fournies, chacune
  recopiée de la plus récente avec un seul libellé changé, et leurs essais ; ni sécurité, ni droit, ni donnée personnelle.
- **Pourquoi une fiche nouvelle** : les méthodes de la bibliothèque (`src/core/methods/library/**`) relèvent de la fonction
  `UC04.methodes-pretes` du registre, tenue par **STU, clos** ; les lots qui ont ajouté des versions ensuite (SM-31-32, SM-36) sont
  **clos** aussi ; aucune fiche active n'attribue `src/core/methods/library/**` (vérifié dans `docs/chantiers/*.md` : BAO-8, BAO-11,
  BAO-12, BAO-13, BAO-14 et BAO-19 ne font qu'y lire des exemples). La zone revient à la coordination ; aucun titulaire actif ne
  convient : fiche à part, comme TL1 pour `builtin.board` 1.2.0.

## Mission

**Décisions citées (mot pour mot)**

- D-264 : Barre d'onglets (ONGLETS-PLUS) : deux onglets « Documents » sur la méthode hybride : « Renommer la vue (Recommandé) »
  (option : « Par exemple « Registre des documents », comme « Registre des réunions ». »).
- **D-265 (2026-11-20, par bouton)** : méthode hybride → toutes les méthodes de la bibliothèque : « Partout, en un lot (Recommandé) »
  (texte : « Une nouvelle version de chaque méthode, vue « Registre des documents » ; les projets existants gardent leur version
  jusqu'à ce qu'on la change. »). *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*

**Règle des versions des méthodes fournies (vérifiée dans le code)**

- `src/core/methods/library/index.ts` l. 6-7 : « Chaque version est un fichier figé `<nom>-<version>.ts` … : une fois livrée, elle
  ne change plus (empreinte épinglée, `tests/unit/stu-bibliotheque.test.ts`) ; une évolution est une nouvelle version, ajoutée
  ici. » ; en-tête de `hybride-1.0.0.ts` l. 2 : « FIGÉE une fois livrée (empreinte épinglée) » ; empreinte
  `'pret.hybride@1.0.0'` l. 32 de l'essai.
- Un projet garde la version de méthode qu'il a (« version épinglée au projet », registre `UC04.choix-methode`) : **une méthode
  fournie ne change pas sous un projet existant**. Passer un projet à la version nouvelle est une **migration** choisie par une
  personne (`projects.migrate`, `src/core/contracts/api/core.ts` l. 392 ; lot SM-06 « changer de version de méthode sans perte ni
  impasse »).
- Précédents : `builtin.board` 1.2.0 à côté de la 1.0.0 (TL1) ; `pret.*` 2.0.0 à côté des 1.0.0 (SM-31, SM-32).
- Les méthodes de la bibliothèque ne sont jamais installées d'office (`index.ts` l. 3) : chaque version nouvelle apparaît comme une entrée
  de plus de la fenêtre « Méthodes prêtes à l'emploi » ; la carte « Fournies » de la galerie décrit encore la première entrée d'une clé
  (`index.ts` l. 37-41, mécanisme D-145 hors mission).

**Méthodes concernées (vérifié dans `src/core/methods/library/`)** : les **dix** clés de la bibliothèque ont une vue `documents`
au libellé « Documents » dans **toutes** leurs versions (seize fichiers). Proposition appliquée : **une** version nouvelle par clé,
recopiée de la **version la plus récente** (une 2.0.0 quand elle existe, sinon la 1.0.0), numéro mineur suivant ; les 1.0.0 des clés
qui ont une 2.0.0 ne reçoivent pas de version de plus (un projet en 1.0.0 qui veut le libellé migre vers la 2.1.0). *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*

| Méthode | Clé | Version actuelle la plus récente (fichier, ligne de la vue `documents`) | Format | Version nouvelle (fichier, export) |
|---|---|---|---|---|
| Étapes contrôlées | `pret.etapes` | 2.0.0 (`etapes-2.0.0.ts` l. 573) | 2 | **2.1.0** (`etapes-2.1.0.ts`, `etapes_2_1_0`) |
| Management de projet | `pret.cinq_temps` | 2.0.0 (`cinq-temps-2.0.0.ts` l. 596) | 2 | **2.1.0** (`cinq-temps-2.1.0.ts`, `cinqTemps_2_1_0`) |
| Scrum : itérations courtes | `pret.iterations_courtes` | 2.0.0 (`iterations-courtes-2.0.0.ts` l. 515) | 2 | **2.1.0** (`iterations-courtes-2.1.0.ts`, `iterationsCourtes_2_1_0`) |
| Kanban : flux continu | `pret.flux` | 2.0.0 (`flux-2.0.0.ts` l. 403) | 2 | **2.1.0** (`flux-2.1.0.ts`, `flux_2_1_0`) |
| Cycle en V | `pret.cycle_v` | 2.0.0 (`cycle-v-2.0.0.ts` l. 607) | 2 | **2.1.0** (`cycle-v-2.1.0.ts`, `cycleV_2_1_0`) |
| Services et changements | `pret.services` | 2.0.0 (`services-2.0.0.ts` l. 641) | 2 | **2.1.0** (`services-2.1.0.ts`, `services_2_1_0`) |
| Agile itératif | `pret.agile` | 1.0.0 (`agile-1.0.0.ts` l. 497) | 1 | **1.1.0** (`agile-1.1.0.ts`, `agile_1_1_0`) |
| Agile à échéance fixe | `pret.agilepm` | 1.0.0 (`agilepm-1.0.0.ts` l. 648) | 2 | **1.1.0** (`agilepm-1.1.0.ts`, `agilepm_1_1_0`) |
| Équipes d'équipes agiles | `pret.safe` | 1.0.0 (`safe-1.0.0.ts` l. 643) | 2 | **1.1.0** (`safe-1.1.0.ts`, `safe_1_1_0`) |
| Hybride : jalons et itérations | `pret.hybride` | 1.0.0 (`hybride-1.0.0.ts` l. 590) | 1 | **1.1.0** (`hybride-1.1.0.ts`, `hybride_1_1_0`) |

**Ce qui change dans le produit (comportement attendu, vérifiable)**

1. Dix fichiers nouveaux, chacun identique à sa source **à deux champs près** : `version` et le libellé de la vue `documents`
   (**« Registre des documents »**) ; l'en-tête du fichier (commentaire, hors de la définition) dit la source et la raison. Format
   gardé (1 ou 2 selon la source). La **clé** de la vue (`documents`) ne change pas : `data-tab="view:documents"`, préférences
   d'affichage et encarts qui la citent restent valables.
2. Les **seize versions actuelles restent intactes** (empreintes inchangées) ; les projets existants gardent leur version (et leurs
   deux onglets « Documents ») jusqu'à ce qu'une personne les migre par `projects.migrate` ; le panneau de migration le dit déjà
   (`src/renderer/features/projects/MigrationPanel.tsx` l. 529-533). Après migration vers la version nouvelle de la même majeure :
   onglet « Registre des documents », éléments, vues et réglages conservés (aucune clé changée).
3. Sur un projet en version nouvelle, la barre et le menu « Plus » n'ont plus deux entrées « Documents » identiques ; l'ordre de
   priorité d'ONGLETS-PLUS (« Documents », rang 5, appliqué au **module** par sa clé, `tab-bar/regle.ts` l. 69-73) ne change pas.

**Effet sur l'aide d'essai et sur `bao13-modeles-livrables.spec.ts`**

- `ongletProjet(page, nom, { cle })` (`tests/e2e/helpers/onglets-projet.ts` l. 75-106, fichier d'ONGLETS-PLUS) : **inchangée** ;
  l'option `cle` reste utile pour les projets restés sur une version actuelle. Sur un projet en version nouvelle,
  `ongletProjet(page, 'Registre des documents', { exact: true })` suffit.
- `tests/e2e/bao13-modeles-livrables.spec.ts` (BAO-13, actif) importe `hybride_1_0_0` (l. 10, 32-33) et emploie `cle` (l. 94) : **reste
  vert sans changement** ; ce chantier n'y touche pas (P-6) ; passage sur `hybride_1_1_0` : Demande 3, facultative.

## Résultats attendus

- Les dix versions livrées ; **une empreinte épinglée par version nouvelle** dans `tests/unit/stu-bibliotheque.test.ts` (`FROZEN` :
  16 → 26 entrées) ; les seize empreintes actuelles inchangées.
- Essai unitaire `tests/unit/bibliotheque-registre-documents.test.ts` : pour chaque paire (source, nouvelle), égalité profonde
  après remise des deux champs ; validation de chaque méthode sans erreur ; aucune vue d'une version nouvelle ne s'appelle
  « Documents » ; rouge d'abord (fichiers absents) ; mutations : libellé oublié sur une méthode, clé de vue changée, autre champ
  modifié, mauvaise source (1.0.0 au lieu de 2.0.0).
- Essai d'intégration `tests/integration/bibliotheque-registre-documents.test.ts` : un projet par clé, créé sur la version la plus
  récente actuelle ; la version nouvelle est **d'abord importée** dans l'espace (`methods.importDefinition`), **puis** le projet est
  migré par `projects.migrate` (m17) *(Orchestrateur, moment A, D-265, après relecture.)* : éléments et vue gardés, libellé nouveau lu par `projects.get`.
- E2E `tests/e2e/bibliotheque-registre-documents.spec.ts` sur le produit construit : la fenêtre « Méthodes prêtes à l'emploi »
  montre 26 entrées ; projet en `pret.hybride@1.1.0` et en `pret.etapes@2.1.0` : `ongletProjet(page, 'Registre des documents',
  { exact: true })` ouvre la vue ; le menu « Plus » n'a qu'une entrée « Documents » (le module) ; projet migré (version nouvelle importée par
  `methods.importDefinition`, puis `projects.migrate`) : même résultat. *(Orchestrateur, moment A, D-265, après relecture.)*
- Deux postes : **sans objet** (aucune donnée nouvelle ; la version voyage par le chemin existant ; rejouer
  `tests/integration/sm31-export-import.test.ts`). Export anonymisé et rejeu : **rien**.
- Guide : Demande 2.

## Fichiers attribués (seuls modifiables)

- `src/core/methods/library/etapes-2.1.0.ts`
- `src/core/methods/library/cinq-temps-2.1.0.ts`
- `src/core/methods/library/iterations-courtes-2.1.0.ts`
- `src/core/methods/library/flux-2.1.0.ts`
- `src/core/methods/library/cycle-v-2.1.0.ts`
- `src/core/methods/library/services-2.1.0.ts`
- `src/core/methods/library/agile-1.1.0.ts`
- `src/core/methods/library/agilepm-1.1.0.ts`
- `src/core/methods/library/safe-1.1.0.ts`
- `src/core/methods/library/hybride-1.1.0.ts`
- `tests/unit/bibliotheque-registre-documents.test.ts`
- `tests/integration/bibliotheque-registre-documents.test.ts`
- `tests/e2e/bibliotheque-registre-documents.spec.ts`
- `docs/chantiers/METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS.md`

## Passages bornés (accordés par la coordination, zone COORD issue de STU, clos)

- `src/core/methods/library/index.ts` : dix lignes d'import (après l. 26) ; dix entrées `{ definition, idea }` (texte `idea`
  **repris tel quel de l'entrée source**, m18 *(Orchestrateur, moment A, D-265, après relecture.)*) **à la fin** de
  `METHOD_LIBRARY` (après le bloc des 2.0.0, l. 53-59, avec une ligne de commentaire « METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-264,
  D-265) ») ; dix noms dans la liste d'export (l. 62-79). Rien d'autre.
- `tests/unit/stu-bibliotheque.test.ts` : dix lignes d'empreinte à la fin de `FROZEN` (après l. 42, avec un commentaire) et le
  nombre l. 53 (16 → 26). Rien d'autre.
- `tests/e2e/stu-bibliotheque.spec.ts` : le nombre l. 37 (16 → 26) et son commentaire. Rien d'autre.
- Essais qui lisent toute la bibliothèque, à **rejouer** et, s'ils rougissent pour cette seule raison, à mettre en demande :
  `tests/unit/sm12-galerie.test.ts`, `tests/unit/sm36-methodes.test.ts`, `tests/unit/sm31-methodes-reference.test.ts`,
  `tests/unit/sm13-*.test.ts`, `tests/unit/sm16-diff-reference.test.ts`, `tests/unit/sm24-controles.test.ts`,
  `tests/integration/stu-bibliotheque.test.ts`, `tests/integration/g39-methodes-reference-cloture.test.ts`,
  `tests/integration/scr-p-pack.test.ts`, `tests/unit/onglets-projet-garde.test.ts`, `tests/integration/sm02-reference.test.ts`
  (liste de références l. 30).

## Contrats partagés

Aucun : `src/core/contracts/method.ts` n'est pas ouvert (une vue a déjà un libellé libre).

## Règles de la session

Celles des chantiers de D-259 (voir par exemple `docs/chantiers/BAO-22-ANALYSE.md`, « Règles de la session ») : pars de la base
d'intégration désignée par la coordination ; ne modifie que les fichiers attribués et les passages ci-dessus ; essais rouges
d'abord, trois mutations tuées ; `npm run typecheck`, `npm run lint:boundaries`, essais touchés, e2e par
`PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers>` après `node scripts/build.mjs` ; aucune décision métier.

## Chevauchements (moment A, relances D-264 et D-265)

- **BAO-22** : option A tranchée par la coordination (méthodes de la bibliothèque reconnues par leur préfixe `pret.`, **sans
  version nouvelle**) : aucune version nouvelle ne porte `modules.analyses` ; aucun ordre entre les deux.
- **BAO-13** : `bao13-modeles-livrables.spec.ts` reste sur la 1.0.0 ; aucun fichier commun.
- **BAO-11, BAO-12, BAO-14, BAO-19** lisent des exemples dans `etapes`, `cinq_temps`, `cycle_v` et les méthodes agiles : les sources
  ne changent pas ; si l'un d'eux doit produire sa propre version nouvelle d'une de ces clés pendant ce lot, la coordination fixe
  l'ordre des numéros (un seul à la fois par clé).
- **ONGLETS-PLUS** : aide `ongletProjet` et `tab-bar/regle.ts` lus, non modifiés.
- **BAO-16, BAO-24, BAO-4, BAO-9** : aucun fichier commun.

## Demandes au coordinateur

1. **Faite (2026-11-20)** : chantier **inscrit** (CH-142, `UC04.bibliotheque-registre-documents`, état `prévu`), ligne du README des
   chantiers ajoutée, passages accordés (CH-142). *(Orchestrateur, moment A, D-265, contre-relecture.)*
2. Guide : une phrase dans `docs/guide/03-methodes-studio.md` (l. 167-179, liste des méthodes prêtes) sur les versions nouvelles et
   la migration (fichier hors attributions).
3. BAO-13 (facultatif) : passer `bao13-modeles-livrables.spec.ts` sur `hybride_1_1_0` et retirer `cle` (l. 94), à sa prochaine
   relance.

## Questions au propriétaire

1. **Répondue (D-265, mot pour mot)** : « Partout, en un lot (Recommandé) » (texte cité plus haut). Appliqué. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
2. Retirée (D-264) : proposer la version nouvelle aux projets existants est déjà couvert par le panneau de migration
   (`MigrationPanel.tsx` l. 529-533).

## Journal

- 2026-11-20 — fiche écrite par la coordination au moment A de la relance D-264 (procédure CTRL-5) ; rien n'est construit.
- 2026-11-20 — fiche élargie à toute la bibliothèque (D-265, « Partout, en un lot ») ; titre changé ; puis fichier renommé en `METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS.md` (même jour).
- 2026-11-20 — chantier inscrit au registre (ligne du tableau des chantiers, fonction `UC04.bibliotheque-registre-documents`, CH-142) et au README des chantiers ; état `prévu`. *(Orchestrateur, moment A, D-265, contre-relecture.)*
