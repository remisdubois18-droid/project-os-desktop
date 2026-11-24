# METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS — Vue « Registre des documents » dans toutes les méthodes de la bibliothèque (un lot de dix versions nouvelles)

*(Titre élargi par D-265 ; fiche renommée de `METHODE-HYBRIDE-VUE-DOCUMENTS.md` en `METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS.md`, le
2026-11-20, avant toute inscription au registre.)* *(Orchestrateur, moment A, D-265, renommage de la fiche.)*

- **Branche** : `claude/methodes-bibliotheque-registre-documents` (à créer au lancement)
- **UC** : UC-04 (méthodes fournies, versions figées, version épinglée au projet) ; aucun UC clos. Ergonomie de la barre
  d'onglets (suite de la question 4 d'ONGLETS-PLUS) sans UC métier nouveau.
- **État** : prévu — fiche écrite le 2026-11-20 au moment A de la relance D-264 (procédure CTRL-5), élargie par D-265 ; **inscrit** au
  registre (CH-142, `UC04.bibliotheque-registre-documents`) ; passe à « actif » au lancement de la session. *(Orchestrateur, moment A, D-265, contre-relecture.)*
  **Actif depuis le 2026-11-20** (session lancée) ; lot livré sur la branche, **non intégré** ; onze cas vitest (dix fichiers) et quatre
  e2e ont été corrigés à la relance 1 (Demandes 4 et 5 faites, voir Journal). *(Session METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS, 2026-11-20.)*
  **2026-11-24 (D-271, moment A)** : lot D-271 écrit (dix versions nouvelles, 2.2.0 et 1.2.0, aux mots du budget « Montant commandé »,
  « Montant payé »), niveau 2, Sonnet 5.5, effort moyen ; passages CH-217 et CH-219 ; le chantier reste « actif » (P-7). *(Orchestrateur, moment A, D-271.)*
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
- `src/core/methods/library/etapes-2.2.0.ts` (lot D-271). *(Orchestrateur, moment A, D-271.)*
- `src/core/methods/library/cinq-temps-2.2.0.ts` (lot D-271). *(Orchestrateur, moment A, D-271.)*
- `src/core/methods/library/iterations-courtes-2.2.0.ts` (lot D-271). *(Orchestrateur, moment A, D-271.)*
- `src/core/methods/library/flux-2.2.0.ts` (lot D-271). *(Orchestrateur, moment A, D-271.)*
- `src/core/methods/library/cycle-v-2.2.0.ts` (lot D-271). *(Orchestrateur, moment A, D-271.)*
- `src/core/methods/library/services-2.2.0.ts` (lot D-271). *(Orchestrateur, moment A, D-271.)*
- `src/core/methods/library/agile-1.2.0.ts` (lot D-271). *(Orchestrateur, moment A, D-271.)*
- `src/core/methods/library/agilepm-1.2.0.ts` (lot D-271). *(Orchestrateur, moment A, D-271.)*
- `src/core/methods/library/safe-1.2.0.ts` (lot D-271). *(Orchestrateur, moment A, D-271.)*
- `src/core/methods/library/hybride-1.2.0.ts` (lot D-271). *(Orchestrateur, moment A, D-271.)*
- `tests/unit/bibliotheque-mots-budget.test.ts` (lot D-271). *(Orchestrateur, moment A, D-271.)*
- `tests/integration/bibliotheque-mots-budget.test.ts` (lot D-271). *(Orchestrateur, moment A, D-271.)*
- `tests/e2e/bibliotheque-mots-budget.spec.ts` (lot D-271). *(Orchestrateur, moment A, D-271.)*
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

## Relance D-267 (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : `2b85a2cd`. Rien n'est construit ici. **Niveau 2.**
Mineurs de la relecture de la relance 1, texte d'ORCH recopié. *(Orchestrateur, moment A, D-267.)*

**UC** : UC-04 ; aucun UC clos. *(Orchestrateur, moment A, D-267.)*

**Ce qui est demandé (texte d'ORCH, lignes vérifiées sur `2b85a2cd`)**

- « m3 : `.first()` facultatifs dans `tests/e2e/bibliotheque-registre-documents.spec.ts` (l. 50) et `tests/e2e/stu-bibliotheque.spec.ts`
  (l. 38-55) : viser l'élément unique attendu » *(Orchestrateur, moment A, D-267.)* — vérifié : l. 50 du premier ; l. 38, 39, 40, 41,
  50 et 55 du second, et aussi l. 158 (`[data-library="pret.cycle_v"]`, de même nature : **inclus**). Les `.first()` l. 100, 112 et 124
  (`.check-ko`) sont hors de m3. *(Orchestrateur, moment A, D-267.)*
- « m4 : journal de la fiche à compléter » *(Orchestrateur, moment A, D-267.)* — la relance 1 et ses mineurs, avec les commandes
  exécutées et leurs résultats. *(Orchestrateur, moment A, D-267.)*
- « m5 : `docs/guide/03-methodes-studio.md` l. 171 cite dix méthodes, la liste des l. 165-167 n'en nomme que huit (Agile à
  échéance fixe et Équipes d'équipes agiles manquent) » *(Orchestrateur, moment A, D-267.)* — vérifié. *(Orchestrateur, moment A, D-267.)*

**Fichiers attribués et passages bornés**

- Fichiers du chantier : `tests/e2e/bibliotheque-registre-documents.spec.ts` (l. 50), cette fiche. *(Orchestrateur, moment A, D-267.)*
- Passages bornés (CH-157) : `tests/e2e/stu-bibliotheque.spec.ts` l. 38-55 (CH-142 n'accordait que l. 37) ; `docs/guide/03-methodes-studio.md`
  l. 165-167 (ajout des deux noms dans la liste, rien d'autre). *(Orchestrateur, moment A, D-267.)*

**Essais attendus**

- Rejouer les deux e2e après `node scripts/build.mjs` : verts. *(Orchestrateur, moment A, D-267.)*
- **Mutations (au moins trois)** : pour chaque localisateur changé, un double volontaire de l'élément visé (ou un second bouton du
  même nom) fait **rougir** l'essai (violation du mode strict), alors qu'avec `.first()` il restait vert : (1) l. 50 de
  `bibliotheque-registre-documents` ; (2) l. 41 de `stu-bibliotheque` ; (3) l. 55 de `stu-bibliotheque`. Mutations faites dans une
  copie de l'essai, jamais gardées. *(Orchestrateur, moment A, D-267.)*

**Règles de la session (D-267)** *(Orchestrateur, moment A, D-267.)*

- Aucune dépendance nouvelle.
- Le produit ne lit jamais une variable d'environnement d'essai.
- Ni tolérance ni retentative dans les essais.
- Onglets d'un projet dans les e2e : seulement par `ongletProjet` / `ongletsProjet` (`docs/DEVELOPMENT.md`).
- Un seul titulaire par contrat.
- Pas de seconde implémentation d'une aide partagée (CH-12).
- `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md` et le registre jamais touchés.
- Pas de `git stash`.
- Un seul vitest à la fois.
- e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`.

**Chevauchements** : CH-142 étendu par CH-157 (mêmes fichiers, même titulaire STU clos, COORD). *(Orchestrateur, moment A, D-267.)*

## Lot D-271 (moment A, ORCH)

Préparée par la coordination (procédure CTRL-5, moment A ; P-7). Arbre lu : branche locale `moment-a-d271`, tête `16c6c1fab` ; chaque
numéro de ligne ci-dessous y a été vérifié. Rien n'est construit ici. **Niveau 2, Sonnet 5.5, effort moyen.** Raison : dix versions
nouvelles recopiées mécaniquement de leur source avec une table de mots fixée ici, et des nombres d'essais ; ni sécurité, ni droit, ni
donnée personnelle, aucun calcul. *(Orchestrateur, moment A, D-271.)*
Réécrite le 2026-11-24 après la perte de la machine de travail ; les choix de la rédaction perdue (relue « non conforme », puis
contre-relue « conforme avec réserves ») sont repris, réserves r1 (commentaire et liste de `sm02-reference`) et r2 (essais du lot
précédent, nombres seulement) comprises. *(Orchestrateur, moment A, D-271.)*

**UC** : UC-04 (méthodes fournies, versions figées, version épinglée au projet) ; UC-18 en raccord (mots du budget) ; aucun UC clos. *(Orchestrateur, moment A, D-271.)*

**Décisions citées (mot pour mot)**

- D-271, réponse 5, à la question résumée « les méthodes de la bibliothèque (mots « engagé », « réalisé », « Reste à engager ») » :
  « Tout de suite ». Règle confirmée de D-271 : « les méthodes de la bibliothèque reçoivent tout de suite des versions nouvelles aux mots
  « Montant commandé », « Montant payé », « Reste à commander » ». *(Orchestrateur, moment A, D-271.)*
- D-270, réponse 8, à « la colonne « prévu − commandé » doit s'appeler comment ? » : « « Reste à commander » (Recommandé) » ; réponse 1 :
  « Oui : commandé 6 000, payé 3 000 (Recommandé) » (le commandé comprend le payé). *(Orchestrateur, moment A, D-271.)*

**Règle des versions (rappel, vérifiée sur la tête)** : une version livrée ne change plus (`src/core/methods/library/index.ts` l. 6-7 ;
empreintes de `tests/unit/stu-bibliotheque.test.ts`) ; une évolution est une version nouvelle, à côté ; un projet garde sa version
jusqu'à une migration choisie par une personne (`projects.migrate`) ; un seul lot de versions à la fois par clé (CH-142). *(Orchestrateur, moment A, D-271.)*

**Constat vérifié sur `16c6c1fab`** *(Orchestrateur, moment A, D-271.)*

- La bibliothèque compte 26 entrées (`index.ts` l. 52-81) ; la version la plus récente de chaque clé est la 2.1.0 ou la 1.1.0 du lot
  D-264/D-265 (l. 70-80). *(Orchestrateur, moment A, D-271.)*
- Chacune de ces dix versions contient **exactement cinq** textes du budget à changer, tous dans le type `ligne_budgetaire` et le flux
  `achat` : la description du type (« Dépense prévue, engagée puis réalisée… »), les libellés « Montant engagé » et « Montant réalisé », les
  messages des conditions des transitions « Commander » (« Renseignez le montant engagé. ») et « Payer » (« Renseignez le montant
  réalisé. »). Aucune n'a de champ « Reste à engager » (il n'existe que dans `src/core/finance/recommended.ts`, fichier de BAO-8). *(Orchestrateur, moment A, D-271.)*
- Les clés ne changent pas : champs `montant_engage` et `montant_realise`, `field` des conditions, bloc `modules.finance`
  (`committedField: 'montant_engage'`, `actualField: 'montant_realise'`) ; aucune de ces méthodes ne désigne de champ de cause ou de coût
  du dépassement (rien à retirer). *(Orchestrateur, moment A, D-271.)*
- Mots voisins **non** visés, parce qu'ils ne disent pas un montant du budget : « Réalisé, à revoir » et « Déclarer réalisé »
  (`services-2.1.0.ts` l. 370 et 396), « Bilan après réalisation », « Équipe de réalisation », « Réalisation itérative ». *(Orchestrateur, moment A, D-271.)*

| Méthode | Clé | Source (fichier ; lignes des cinq textes) | Format | Version nouvelle (fichier, export) |
|---|---|---|---|---|
| Étapes contrôlées | `pret.etapes` | 2.1.0 (`etapes-2.1.0.ts` ; l. 224, 241, 242, 408, 410) | 2 | **2.2.0** (`etapes-2.2.0.ts`, `etapes_2_2_0`) |
| Management de projet | `pret.cinq_temps` | 2.1.0 (`cinq-temps-2.1.0.ts` ; l. 250, 267, 268, 455, 457) | 2 | **2.2.0** (`cinq-temps-2.2.0.ts`, `cinqTemps_2_2_0`) |
| Scrum : itérations courtes | `pret.iterations_courtes` | 2.1.0 (`iterations-courtes-2.1.0.ts` ; l. 225, 242, 243, 394, 396) | 2 | **2.2.0** (`iterations-courtes-2.2.0.ts`, `iterationsCourtes_2_2_0`) |
| Kanban : flux continu | `pret.flux` | 2.1.0 (`flux-2.1.0.ts` ; l. 169, 186, 187, 306, 308) | 2 | **2.2.0** (`flux-2.2.0.ts`, `flux_2_2_0`) |
| Cycle en V | `pret.cycle_v` | 2.1.0 (`cycle-v-2.1.0.ts` ; l. 243, 260, 261, 417, 419) | 2 | **2.2.0** (`cycle-v-2.2.0.ts`, `cycleV_2_2_0`) |
| Services et changements | `pret.services` | 2.1.0 (`services-2.1.0.ts` ; l. 275, 292, 293, 511, 513) | 2 | **2.2.0** (`services-2.2.0.ts`, `services_2_2_0`) |
| Agile itératif | `pret.agile` | 1.1.0 (`agile-1.1.0.ts` ; l. 224, 241, 242, 398, 400) | 1 | **1.2.0** (`agile-1.2.0.ts`, `agile_1_2_0`) |
| Agile à échéance fixe | `pret.agilepm` | 1.1.0 (`agilepm-1.1.0.ts` ; l. 248, 265, 266, 425, 427) | 2 | **1.2.0** (`agilepm-1.2.0.ts`, `agilepm_1_2_0`) |
| Équipes d'équipes agiles | `pret.safe` | 1.1.0 (`safe-1.1.0.ts` ; l. 301, 318, 319, 476, 478) | 2 | **1.2.0** (`safe-1.2.0.ts`, `safe_1_2_0`) |
| Hybride : jalons et itérations | `pret.hybride` | 1.1.0 (`hybride-1.1.0.ts` ; l. 269, 286, 287, 458, 460) | 1 | **1.2.0** (`hybride-1.2.0.ts`, `hybride_1_2_0`) |

Tableau vérifié ligne à ligne sur la tête (`grep -n` de chaque fichier source). *(Orchestrateur, moment A, D-271.)*

**Table commune des mots (recopiée mot pour mot de la fiche BAO-8, section « Étape 4a, relance 1 », point 5)**

Le tableau ci-dessous est identique, mot pour mot, à celui du point 5 de la section « Étape 4a, relance 1 » de la fiche BAO-8, qui
l'applique à `src/core/finance/recommended.ts` ; un essai de chaque lot le vérifie mot pour mot. Remplacement exact, sensible à la casse ;
les clés des champs (`montant_engage`, `montant_realise`, `reste_a_engager`) ne changent jamais. *(Orchestrateur, moment A, D-271.)*

| N° | Texte ancien (exact) | Texte nouveau (exact) | Où (bibliothèque : chaque méthode source ; exemple : `recommended.ts`) |
|---|---|---|---|
| 1 | `Montant engagé` | `Montant commandé` | libellé du champ `montant_engage` (bibliothèque ; exemple l. 54) |
| 2 | `Montant réalisé` | `Montant payé` | libellé du champ `montant_realise` (bibliothèque ; exemple l. 59) |
| 3 | `engagée puis réalisée` | `commandée puis payée` | description du type `ligne_budgetaire` (bibliothèque ; exemple l. 24) |
| 4 | `le montant engagé` | `le montant commandé` | message de la condition de la transition « Commander » (bibliothèque ; exemple l. 112) |
| 5 | `le montant réalisé` | `le montant payé` | message de la condition de la transition « Payer » (bibliothèque ; exemple l. 114) |
| 6 | `Reste à engager` | `Reste à commander` | libellé du champ calculé `reste_a_engager` (exemple l. 82 seulement) |
| 7 | `− montant engagé` | `− montant commandé` | description du champ `reste_a_engager` (exemple l. 84 seulement) |
| 8 | `restent à engager` | `restent à commander` | même description (exemple l. 84 seulement) |

Pour ce lot, seules les lignes 1 à 5 trouvent un texte dans les méthodes sources (cinq par méthode) ; l'essai du lot applique pourtant la
table entière et vérifie qu'aucun texte ancien des huit lignes ne reste dans une version nouvelle. *(Orchestrateur, moment A, D-271.)*

**Ce qui change dans le produit (comportement attendu, vérifiable)** *(Orchestrateur, moment A, D-271.)*

1. Dix fichiers nouveaux, chacun **égal à sa source** sauf `version` et les textes de la table (cinq remplacements par fichier) ; l'en-tête
   du fichier (commentaire, hors de la définition) dit la source, la raison (D-271) et cite l'en-tête d'origine ; format gardé (1 ou 2) ;
   **aucune clé changée**. *(Orchestrateur, moment A, D-271.)*
2. Les **vingt-six versions actuelles restent intactes** (empreintes inchangées) ; aucune version existante n'est modifiée ; un projet garde
   sa version jusqu'à une migration ; migré de 2.1.0 vers 2.2.0 (ou de 1.1.0 vers 1.2.0), il garde ses éléments et leurs valeurs (clés
   inchangées) et lit les mots nouveaux. *(Orchestrateur, moment A, D-271.)*
3. La fenêtre « Méthodes prêtes à l'emploi » montre 36 entrées ; une ligne budgétaire d'un projet en version nouvelle montre « Montant
   commandé » et « Montant payé » dans sa fiche et dans l'onglet Budget ; la transition « Commander » sans montant dit « Renseignez le
   montant commandé. ». *(Orchestrateur, moment A, D-271.)*

**Résultats attendus** *(Orchestrateur, moment A, D-271.)*

- Les dix versions livrées ; une empreinte épinglée par version nouvelle dans `tests/unit/stu-bibliotheque.test.ts` (`FROZEN` : 26 → 36
  entrées) ; les vingt-six empreintes actuelles inchangées. *(Orchestrateur, moment A, D-271.)*
- Essai unitaire `tests/unit/bibliotheque-mots-budget.test.ts` : la table recopiée telle quelle ; pour chaque paire (source, nouvelle),
  égalité profonde entre la nouvelle (version remise) et la source à laquelle on applique la table ; exactement cinq remplacements par
  méthode ; aucun texte ancien de la table dans une version nouvelle ; clés des champs, des types, des vues et des conditions identiques ;
  validation sans problème ; idée reprise de l'entrée source ; les dix nouvelles à la fin de `METHOD_LIBRARY`, dans l'ordre du tableau ;
  rouge d'abord (fichiers absents). *(Orchestrateur, moment A, D-271.)*
- Essai d'intégration `tests/integration/bibliotheque-mots-budget.test.ts` : un projet par clé sur la version source, avec une ligne
  budgétaire (commandé et payé saisis) ; la version nouvelle **d'abord importée** (`methods.importDefinition`), **puis** le projet migré
  (`projects.migrate`) : valeurs gardées sous les mêmes clés, libellés nouveaux lus par `projects.get`, message nouveau de la condition de
  « Commander ». *(Orchestrateur, moment A, D-271.)*
- E2E `tests/e2e/bibliotheque-mots-budget.spec.ts` sur le produit construit : 36 entrées dans la fenêtre ; un projet en
  `pret.etapes@2.2.0` et un en `pret.hybride@1.2.0` : champs « Montant commandé » et « Montant payé » dans la fiche d'une ligne
  (`getByLabel`), mêmes mots dans l'onglet Budget (ouvert par `ongletProjet`) ; un projet resté en 2.1.0 garde « Montant engagé ». *(Orchestrateur, moment A, D-271.)*
- Deux postes : sans objet (aucune donnée nouvelle ; la version voyage par le chemin existant ; rejouer
  `tests/integration/sm31-export-import.test.ts`). Guide : demande 6. *(Orchestrateur, moment A, D-271.)*

**Fichiers attribués et passages bornés (lot D-271)** *(Orchestrateur, moment A, D-271.)*

- Fichiers du lot (nouveaux) : `src/core/methods/library/etapes-2.2.0.ts`, `cinq-temps-2.2.0.ts`, `iterations-courtes-2.2.0.ts`,
  `flux-2.2.0.ts`, `cycle-v-2.2.0.ts`, `services-2.2.0.ts`, `agile-1.2.0.ts`, `agilepm-1.2.0.ts`, `safe-1.2.0.ts`, `hybride-1.2.0.ts` ;
  `tests/unit/bibliotheque-mots-budget.test.ts`, `tests/integration/bibliotheque-mots-budget.test.ts`,
  `tests/e2e/bibliotheque-mots-budget.spec.ts` ; cette fiche. *(Orchestrateur, moment A, D-271.)*
- **Essais du lot précédent du chantier, nombres seulement (réserve r2)** : *(Orchestrateur, moment A, D-271.)*
  - `tests/unit/bibliotheque-registre-documents.test.ts` : titre du cas l. 40 (« 26 entrées » → « 36 entrées »), nombre l. 43 (26 → 36),
    l. 45 (`slice(-10)` → `slice(-20, -10)` : les dix du lot D-265 ne sont plus les dernières) ; et, **seule ligne qui n'est pas un
    nombre** (écart trouvé sur la tête, choix de la coordination), le filtre de `plusRecente` l. 31 : garder les versions **plus anciennes**
    que la nouvelle au lieu de « toute autre version » ; sans lui, `plusRecente('pret.etapes', '2.1.0')` rendrait 2.2.0 et l'essai l. 58
    rougirait dans les dix cas. *(Orchestrateur, moment A, D-271.)*
  - `tests/e2e/bibliotheque-registre-documents.spec.ts` : l. 76 (26 → 36), l. 77 (`pret.hybride` 2 → 3), l. 78 (`pret.etapes` 3 → 4) ; et le
    nombre 26 du commentaire de tête (l. 3, « 36 entrées (vingt-six versions d'avant, dix nouvelles) ») et du titre (l. 62). *(Orchestrateur, moment A, D-271.)*
- **CH-217** (zone COORD issue de STU, clos ; extension de CH-142) : *(Orchestrateur, moment A, D-271.)*
  - `src/core/methods/library/index.ts` : dix imports (après l. 36) ; dix entrées `{ definition, idea }` **à la fin** de `METHOD_LIBRARY`
    (après l. 80), précédées du commentaire « METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS, lot D-271 : mots du budget (« Montant commandé »,
    « Montant payé ») ; idée reprise de la source », texte `idea` repris tel quel de l'entrée source (l. 71-80) ; dix noms à la fin de
    l'export (après l. 109). *(Orchestrateur, moment A, D-271.)*
  - `tests/unit/stu-bibliotheque.test.ts` : dix empreintes à la fin de `FROZEN` (après l. 53, avec un commentaire), nombre l. 64
    (26 → 36), et le nombre du titre du cas l. 62 (« vingt-six » → « trente-six », avec les dix versions de D-271 dans son énumération). *(Orchestrateur, moment A, D-271.)*
  - `tests/e2e/stu-bibliotheque.spec.ts` : l. 41, le nombre (26 → 36) et son commentaire. *(Orchestrateur, moment A, D-271.)*
  - Rien d'autre. *(Orchestrateur, moment A, D-271.)*
- **CH-219** (zone COORD, essais des lots SM clos ; nombres et leur commentaire seulement, sauf les deux lignes dites) : *(Orchestrateur, moment A, D-271.)*
  - `tests/integration/sm02-reference.test.ts` : commentaire de tête de la liste l. 23 (« Les 37 méthodes » → « Les 47 méthodes », avec les
    dix versions de D-271 — **réserve r1**) ; **dix `clé@version` ajoutées à la fin de `ATTENDUES`** (après l. 36) avec le commentaire
    « METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS (D-271) : dix versions nouvelles, mots du budget » ; titres l. 39 et 40 (37 → 47) ; l. 42 et 50
    (37 → 47, commentaires « 37 + dix versions de D-271 »). *(Orchestrateur, moment A, D-271.)*
  - Avec lui, **régénération** de `tests/fixtures/studio-reference/` par le script que l'essai désigne en tête (l. 6 :
    `node scripts/fixtures/regenerer-reference-studio.mjs`) : dix fichiers `.json` nouveaux (`pret.*@2.2.0.json`, `pret.*@1.2.0.json`) et les
    dix lignes de `tests/fixtures/studio-reference/ECARTS.md` que le script exige (empreintes données par lui, modèle des lignes du
    2026-11-20) ; **aucun `.json` existant changé** ; dix lignes **ajoutées** à `ECARTS.md`, aucune ligne existante changée — sinon
    arrêt et demande au coordinateur. *(Orchestrateur, moment A, D-271.)*
  - `tests/unit/sm13-contrat-v2.test.ts` : titre l. 356 et nombre l. 359 (21 → 23 : agile et hybride 1.2.0, format 1). *(Orchestrateur, moment A, D-271.)*
  - `tests/unit/sm14-points-domaine.test.ts` : l. 93 (21 → 23, même raison). *(Orchestrateur, moment A, D-271.)*
  - `tests/unit/sm13-lecteur.test.ts` : l. 61 (33 → 41 : huit des dix, `pret.agilepm` et `pret.safe` exclus de `FOURNIES`, l. 14). *(Orchestrateur, moment A, D-271.)*
  - `tests/unit/sm15-criticite.test.ts` : l. 41 (33 → 41, même raison, `FOURNIES` l. 17). *(Orchestrateur, moment A, D-271.)*
  - `tests/integration/sm06-changement-version.test.ts` : l. 175 (33 → 41, même raison) — **absent du brief, trouvé sur la tête** (le lot
    D-265 l'avait aussi changé). *(Orchestrateur, moment A, D-271.)*
  - `tests/unit/sm24-controles.test.ts` : l. 40 (37 → 47). *(Orchestrateur, moment A, D-271.)*
  - `tests/unit/sm36-methodes.test.ts` : l. 64, versions de `pret.agilepm` et `pret.safe` : `['1.0.0', '1.1.0', '1.2.0']`, et la mention
    des versions dans le titre l. 61. *(Orchestrateur, moment A, D-271.)*
  - `tests/unit-web/e-methode-mots.test.ts` (garde SM-27) — **absent du brief, trouvé sur la tête** : l. 193-194, une exclusion
    `'!../../src/core/methods/library/*-*.2.0.ts'` ajoutée avec son commentaire (versions recopiées d'une source figée, même raison que D-265) ;
    l. 259, l'expression du garde-fou élargie de `[01]` à `[012]`. Ce sont les deux lignes qui ne sont pas des nombres ; sans elles, le
    balayage lirait les dix fichiers nouveaux comme les 2.1.0 avant la relance 1 du lot D-265 (« 2 failed »). *(Orchestrateur, moment A, D-271.)*
  - `tests/unit/sm31-methodes-reference.test.ts` : **vérifié sans changement** (l. 69 ne compte que les 1.0.0 : 2). *(Orchestrateur, moment A, D-271.)*
  - Rien d'autre. *(Orchestrateur, moment A, D-271.)*
- **Autres essais qui comptent ou parcourent la bibliothèque, vérifiés sans changement** sur la tête : `tests/unit/sm12-galerie.test.ts`,
  `tests/unit/sm16-diff-reference.test.ts`, `tests/unit/sm13-controles-croises.test.ts`, `tests/integration/stu-bibliotheque.test.ts`,
  `tests/integration/g39-methodes-reference-cloture.test.ts` (versions nommées), `tests/integration/scr-p-pack.test.ts`,
  `tests/unit/onglets-projet-garde.test.ts`, `tests/integration/bibliotheque-registre-documents.test.ts` (versions nommées) ; e2e
  `stu-depart.spec.ts` (`.first()` : la 1.0.0), `sm09-frise-etapes.spec.ts` (« v2.0.0 » précis), `corr-audit-47-kanban.spec.ts` et
  `klibre-kanban-colonnes.spec.ts` (« v1.0.0 » exact), `stu-bibliotheque.spec.ts` l. 56-58 (boutons nommés par version). À rejouer ; un
  essai qui rougirait pour la seule raison des dix entrées nouvelles : demande au coordinateur, sans le modifier. *(Orchestrateur, moment A, D-271.)*

**Essais attendus (rouges d'abord, sortie gardée)** *(Orchestrateur, moment A, D-271.)*

- Unitaire et intégration nouveaux rouges avant les fichiers (et avec l'`index.ts` d'avant) ; e2e rouge sur un produit construit avec
  l'`index.ts` d'avant (« Expected: 36 / Received: 26 »). Puis verts, avec les essais de CH-217 et CH-219 et la référence régénérée. *(Orchestrateur, moment A, D-271.)*
- **Mutations (au moins quatre, chacune dans une copie jetée)** : (1) un mot de la table oublié dans une méthode (`flux-2.2.0` garde
  « Montant engagé ») ; (2) une clé changée (`montant_engage` → `montant_commande` dans `cycle-v-2.2.0`) ; (3) un autre champ modifié
  (`name` de `agile-1.2.0`) ; (4) mauvaise source (`hybride-1.2.0` recopiée de la 1.0.0 : vue « Documents ») ; (5) une ligne de la table de
  l'essai changée (« Montant payé » → « Montant réglé ») : l'essai rougit sur les dix méthodes. *(Orchestrateur, moment A, D-271.)*
- `npm run typecheck`, `npm run lint:boundaries` ; `node scripts/build.mjs` puis
  `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bibliotheque-mots-budget.spec.ts tests/e2e/bibliotheque-registre-documents.spec.ts tests/e2e/stu-bibliotheque.spec.ts`. *(Orchestrateur, moment A, D-271.)*

**Règles de la session (celles de la relance D-267, reprises)** *(Orchestrateur, moment A, D-271.)*

- Aucune dépendance nouvelle. *(Orchestrateur, moment A, D-271.)*
- Le produit ne lit jamais une variable d'environnement d'essai. *(Orchestrateur, moment A, D-271.)*
- Ni tolérance ni retentative dans les essais. *(Orchestrateur, moment A, D-271.)*
- Onglets d'un projet dans les e2e : seulement par `ongletProjet` / `ongletsProjet` (`docs/DEVELOPMENT.md`). *(Orchestrateur, moment A, D-271.)*
- Un seul titulaire par contrat ; aucun contrat ouvert par ce lot (`src/core/contracts/method.ts` non touché). *(Orchestrateur, moment A, D-271.)*
- Pas de seconde implémentation d'une aide partagée (CH-12). *(Orchestrateur, moment A, D-271.)*
- `.github/`, `docs/DECISIONS.md`, `docs/STATUS.md`, `docs/CONTRACTS.md` et le registre jamais touchés. *(Orchestrateur, moment A, D-271.)*
- **Aucun fichier de BAO-8 touché**, `src/core/finance/**` compris (`recommended.ts` est changé par BAO-8 avec la même table). *(Orchestrateur, moment A, D-271.)*
- Aucune version existante modifiée ; aucune clé changée. *(Orchestrateur, moment A, D-271.)*
- Pas de `git stash`. *(Orchestrateur, moment A, D-271.)*
- Un seul vitest à la fois. *(Orchestrateur, moment A, D-271.)*
- e2e seulement par `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs`, après `node scripts/build.mjs`. *(Orchestrateur, moment A, D-271.)*
- Aucune décision métier ; un mot non écrit dans la table va en question au propriétaire, sans être changé. *(Orchestrateur, moment A, D-271.)*

**Chevauchements (moment A, D-271)** *(Orchestrateur, moment A, D-271.)*

- **BAO-8 (relance 1 de la sous-étape 4a)** : mêmes mots, fichiers distincts (`recommended.ts` pour BAO-8, `src/core/methods/library/` ici) ;
  aucun ordre imposé ; annonce P-6 écrite au journal de BAO-8 (2026-11-24). *(Orchestrateur, moment A, D-271.)*
- **Un seul lot de versions à la fois par clé** (CH-142) : BAO-11, BAO-12, BAO-14, BAO-19 et BAO-22 lisent ces méthodes sans y ajouter de
  version pendant le lot. *(Orchestrateur, moment A, D-271.)*
- **BAO-13** : `bao13-modeles-livrables.spec.ts` reste sur `hybride_1_0_0` ; aucun fichier commun. *(Orchestrateur, moment A, D-271.)*
- CH-142 étendu par CH-217 (mêmes fichiers, même zone STU close, COORD) ; essais des lots SM : CH-219. *(Orchestrateur, moment A, D-271.)*

## Demandes au coordinateur

1. **Faite (2026-11-20)** : chantier **inscrit** (CH-142, `UC04.bibliotheque-registre-documents`, état `prévu`), ligne du README des
   chantiers ajoutée, passages accordés (CH-142). *(Orchestrateur, moment A, D-265, contre-relecture.)*
2. **Faite (relance 1, 2026-11-20)** : Guide : une phrase dans `docs/guide/03-methodes-studio.md` (l. 167-179, liste des méthodes prêtes) sur les versions nouvelles et
   la migration (fichier hors attributions).
3. BAO-13 (facultatif) : passer `bao13-modeles-livrables.spec.ts` sur `hybride_1_1_0` et retirer `cle` (l. 94), à sa prochaine
   relance.
4. **Faite (relance 1, 2026-11-20, CH-142 étendu)** : essais qui lisent toute la bibliothèque, rouges pour la seule raison des dix entrées nouvelles** (rejoués comme le prévoient les
   passages bornés ; aucun n'est attribué à ce chantier, aucun n'a été modifié). Correction proposée, à confier à leur titulaire ou à
   la coordination ; **à faire avant l'intégration** de cette branche *(session, 2026-11-20)* :
   - `tests/integration/sm02-reference.test.ts` l. 23-39, 47 : `ATTENDUES` + dix `clé@version`, 27 → 37 ; et **régénérer la référence**
     `tests/fixtures/studio-reference/` (dix fichiers `pret.*@2.1.0.json` / `@1.1.0.json`) par
     `scripts/fixtures/regenerer-reference-studio.mjs`, avec la ligne d'`ECARTS.md` que le script exige (ajout de versions, aucun écart
     sur les 27 existantes). Sortie : « expected … to have a length of 27 but got 37 » (deux cas).
   - `tests/unit/sm13-contrat-v2.test.ts` l. 359 : 19 → 21 (« got 21 ») ; `tests/unit/sm14-points-domaine.test.ts` : 19 → 21 (« got 21 »)
     — ces deux-là comptent les méthodes au format 1 : `agile-1.1.0` et `hybride-1.1.0` y entrent.
   - `tests/unit/sm13-lecteur.test.ts` l. 61 : 25 → 33 ; `tests/unit/sm15-criticite.test.ts` : 25 → 33 (« got 33 »).
   - `tests/unit/sm24-controles.test.ts` l. 40 : 27 → 37 (« got 37 »).
   - `tests/unit/sm31-methodes-reference.test.ts` l. 68 : le filtre `key in INTACTS` voit désormais quatre entrées (1.0.0 et 1.1.0
     d'`agile` et d'`hybride`) ; proposer de filtrer aussi par `version === '1.0.0'`.
   - `tests/unit/sm36-methodes.test.ts` l. 64 : « une seule entrée chacune » ; `pret.agilepm` et `pret.safe` ont maintenant
     `['1.0.0', '1.1.0']` ; proposer d'attendre ces deux versions (la 1.0.0 reste la première, l. 65 inchangée).
   - Titre du premier cas de `tests/unit/stu-bibliotheque.test.ts` (« seize versions … ») : hors du passage borné (seul le nombre
     l. 53 l'est) ; laissé tel quel, à mettre à « vingt-six versions » si la coordination le veut.
5. **Faite (relance 1, 2026-11-20, CH-142 étendu)** : e2e rouges pour la même raison (vérifiés sur le produit construit ; aucun n'est attribué à ce chantier) *(session, 2026-11-20)* :
   - `tests/e2e/stu-bibliotheque.spec.ts` (passage borné : seul le nombre l. 37, fait) : l. 52 `toHaveCount(1)` → `toHaveCount(2)` (la
     2.0.0 et la 2.1.0 de Scrum restent proposées) ; l. 64 `.click()` → `.first().click()` (deux boutons « Ajouter à l'espace « Hybride
     : jalons et itérations » »). Les deux changements essayés dans une copie temporaire (supprimée) : **1 passed**.
   - `tests/e2e/corr-audit-47-kanban.spec.ts` l. 53 et `tests/e2e/klibre-kanban-colonnes.spec.ts` l. 309 : même bouton Hybride, « strict
     mode violation … resolved to 2 elements » ; `.first()` (la 1.0.0, comportement d'avant).
   - `tests/e2e/sm09-frise-etapes.spec.ts`, cas « V2-1 » : `ouvrirBrouillon(…, { pret: /^Ajouter à l'espace « Étapes contrôlées/ })`
     prend `.last()` (l. 24), qui est désormais la 2.1.0 ; le bouton « Copier … v2.0.0 » attendu n'existe donc pas (délai dépassé l. 30).
     Proposer `.nth(1)` ou un nom qui vise la 2.0.0.
6. **Lot D-271, guide (coordination)** : une phrase à ajouter dans `docs/guide/03-methodes-studio.md`, à la suite du paragraphe « Versions
   nouvelles « Registre des documents » » (l. 171), pour dire que les versions 2.2.0 et 1.2.0 nomment les montants « Montant commandé » et
   « Montant payé » et que les versions d'avant restent proposées sans changement ; fichier hors du lot (CH-217 n'accorde rien d'autre),
   à faire par la coordination à l'intégration du lot ou par une extension de CH-217 annoncée. *(Orchestrateur, moment A, D-271.)*

## Questions au propriétaire

1. **Répondue (D-265, mot pour mot)** : « Partout, en un lot (Recommandé) » (texte cité plus haut). Appliqué. *(Orchestrateur, moment A, D-265, réponse du propriétaire.)*
2. Retirée (D-264) : proposer la version nouvelle aux projets existants est déjà couvert par le panneau de migration
   (`MigrationPanel.tsx` l. 529-533).

## Journal

- 2026-11-20 — fiche écrite par la coordination au moment A de la relance D-264 (procédure CTRL-5) ; rien n'est construit.
- 2026-11-20 — fiche élargie à toute la bibliothèque (D-265, « Partout, en un lot ») ; titre changé ; puis fichier renommé en `METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS.md` (même jour).
- 2026-11-20 — chantier inscrit au registre (ligne du tableau des chantiers, fonction `UC04.bibliotheque-registre-documents`, CH-142) et au README des chantiers ; état `prévu`. *(Orchestrateur, moment A, D-265, contre-relecture.)*
- 2026-11-20 — **session METHODES-BIBLIOTHEQUE-REGISTRE-DOCUMENTS** (branche `claude/methodes-bibliotheque-registre-documents`, partie de
  `claude/scr-integration` a992ee74). **UC servi** : UC-04 (méthodes fournies, versions figées, version épinglée au projet) ; aucun UC clos.
  - **Fait** : dix fichiers `src/core/methods/library/{etapes,cinq-temps,iterations-courtes,flux,cycle-v,services}-2.1.0.ts` et
    `{agile,agilepm,safe,hybride}-1.1.0.ts`, produits par recopie mécanique de la source (script à usage unique, hors dépôt) : seuls
    changent l'en-tête (commentaire : source et raison, en-tête d'origine cité), le nom de l'export, `version` et le libellé de la vue
    `documents` (« Registre des documents ») ; format gardé. `index.ts` : dix imports, dix entrées à la fin de `METHOD_LIBRARY` (idée
    reprise mot pour mot de l'entrée source, commentaire du chantier), dix exports. `tests/unit/stu-bibliotheque.test.ts` : dix
    empreintes à la fin de `FROZEN` (commentaire), 16 → 26. `tests/e2e/stu-bibliotheque.spec.ts` l. 37 : 16 → 26 et commentaire.
    Essais nouveaux : `tests/unit/bibliotheque-registre-documents.test.ts` (42 cas), `tests/integration/bibliotheque-registre-documents.test.ts`
    (10 cas, un par clé), `tests/e2e/bibliotheque-registre-documents.spec.ts` (1 parcours). Les seize versions actuelles : intactes
    (empreintes inchangées, vérifié par `stu-bibliotheque.test.ts`).
  - **Rouge d'abord** : unitaire avant les fichiers : `Tests 31 failed | 11 passed (42)` ; intégration avec l'`index.ts` d'avant :
    `10 failed` (« pret.etapes@2.1.0 absente de la bibliothèque ») ; e2e sur un produit construit avec l'`index.ts` d'avant :
    `Expected: 26 / Received: 16`, `1 failed`.
  - **Vert** : `npx vitest run tests/unit/bibliotheque-registre-documents.test.ts tests/unit/stu-bibliotheque.test.ts` → `176 passed` ;
    `npx vitest run tests/integration/bibliotheque-registre-documents.test.ts` → `10 passed` ; `node scripts/build.mjs` puis
    `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/bibliotheque-registre-documents.spec.ts` → `1 passed` ;
    `npm run typecheck` sans erreur ; `npm run lint:boundaries` → « Frontières d'architecture : conformes ». Gardes :
    `t4-sans-effet`, `t5-sans-effet`, `f1a-sans-migration`, `unit-web/f3-ecrans`, `onglets-projet-garde`, `unit-web/ui-sombre-clair-identique`
    verts. Deux postes : `tests/integration/sm31-export-import.test.ts` rejoué, vert.
  - **Mutations tuées** (par l'essai unitaire nouveau seul, `1 failed | 41 passed` chaque fois) : libellé oublié (`hybride-1.1.0`),
    clé de vue changée (`flux-2.1.0`, `documents` → `registre_documents`), autre champ modifié (`agile-1.1.0`, `name`), mauvaise source
    (`cycle-v-2.1.0` recopiée de la 1.0.0). Toutes restaurées, puis `176 passed`.
  - **Rejoués (passages bornés) et verts** : `sm12-galerie`, `sm16-diff-reference`, `sm13-controles-croises`, `sm13-edition-garde-v2`,
    `sm13-fichier-methode`, `sm13-identifiants`, `sm13-un-seul-lecteur`, `integration/stu-bibliotheque`, `g39-methodes-reference-cloture`,
    `scr-p-pack`, `stu-depart` (unitaire et intégration), `sm36-barre-et-reimport`, `aud-1-dupliquer-etape`, `d1b-*`,
    `e-methode-tableau-libre`, `unit-web/t8-planning-ecrans` ; e2e `sm12-galerie` (8 passed), `stu-depart` vert.
  - **Rouges pour la seule raison des entrées nouvelles** : 11 cas vitest dans 10 fichiers et 4 e2e (corrigés à la relance 1, m2), détaillés en Demandes 4 et 5, non modifiés
    (hors attributions). **L'intégration de la branche attend ces corrections.**
  - **Limites** : le parcours e2e importe les versions et crée les projets par l'API (comme BAO-13) et migre par l'API (comme la
    fiche le décrit) ; il ne passe pas par le panneau de migration. Le texte du panneau « Fournies » de la galerie décrit toujours la
    première entrée d'une clé (D-145, hors mission). Guide : Demande 2, non faite (fichier hors attributions).
  - **Questions au propriétaire** : aucune nouvelle.
- 2026-11-20 — **relance 1** (relecture indépendante `680ad656`, CH-142 étendu ; Demandes 2, 4 et 5 traitées ; m2).
  - **Constats traités** : (1) `sm02-reference` : `ATTENDUES` + dix `clé@version`, 27 → 37 (deux cas) ; référence `tests/fixtures/studio-reference/`
    régénérée par `scripts/fixtures/regenerer-reference-studio.mjs` (dix fichiers ajoutés, aucun des 27 existants modifié) ; dix lignes
    d'`ECARTS.md` (empreintes données par le script). (2) `sm13-contrat-v2` et `sm14-points-domaine` 19 → 21 ; `sm13-lecteur` et
    `sm15-criticite` 25 → 33 ; `sm24-controles` 27 → 37 ; `sm06-changement-version` 25 → 33 — nombres exacts avec commentaire D-265 (FOURNIES
    exclut `pret.agilepm` et `pret.safe`, donc 33 et non 35). (3) `sm31-methodes-reference` : filtre aussi `version === '1.0.0'` (l'intention : les 1.0.0 restent
    intactes, gardée). (4) `sm36-methodes` : `['1.0.0', '1.1.0']`. (5) `e-methode-mots` : exclusion `library/*-*.1.0.ts` ajoutée au balayage et regex du
    garde-fou l. 257 élargie à `-N.[01].0.ts` (fichiers de version seulement). (6) e2e : `stu-bibliotheque` (l. 52 : v1.0.0 absente, v2.0.0 et v2.1.0 présentes ;
    l. 64 : bouton « … v1.0.0 » exact), `corr-audit-47-kanban`, `klibre-kanban-colonnes` (bouton « … v1.0.0 » exact), `sm09-frise-etapes` (V2-1 : `… v2.0.0`).
    (7) m2 : nombres de la fiche remis d'accord (11 cas / 10 fichiers / 4 e2e). (8) Demande 2 : paragraphe « Versions nouvelles « Registre des documents » »
    dans `docs/guide/03-methodes-studio.md`.
  - **Fichiers** : les neuf essais vitest ci-dessus + `tests/unit-web/e-methode-mots.test.ts`, `tests/fixtures/studio-reference/` (dix JSON, `ECARTS.md`),
    quatre `tests/e2e/*.spec.ts`, `docs/guide/03-methodes-studio.md`, cette fiche.
  - **Rouge d'abord** : dix fichiers vitest : `Test Files 10 failed`, `Tests 11 failed | 263 passed (274)` ; e2e (copies d'avant, supprimées) : `4 failed | 22 passed`
    (« strict mode violation … resolved to 2 elements » ; délai dépassé sur V2-1 ; `toHaveCount` de `stu-bibliotheque`).
  - **Vert** : les dix fichiers + `onglets-projet-garde` : `Test Files 11 passed`, `Tests 283 passed (283)` ; `npm run typecheck` sans erreur ;
    `npm run lint:boundaries` conforme ; `node scripts/build.mjs` puis les quatre e2e + `bibliotheque-registre-documents` : `27 passed`.
    Suite entière (`tests/unit tests/unit-web tests/integration`) : `Test Files 6 failed | 1898 passed | 5 skipped`, `Tests 19 failed | 21089 passed`.
  - **Mutations tuées** : fichier de référence retiré (`pret.flux@2.1.0.json`) → `sm02-reference` `1 failed` ; exclusion du balayage retirée → `e-methode-mots` `2 failed` ;
    libellé de `hybride-1.1.0` remis à « Documents » → `3 failed` (sm02 et essai unitaire du lot). Toutes restaurées.
  - **Limites** : les 19 rouges restants sont propres au poste (lecteur OneNote absent) et non corrigés : `one-wasm-component` (10), `documents-one` (4),
    `one-wasm-parity` (2), `formats-pieces` (unit 1, intégration 1), `formats-matrix` (1). Le premier essai de la suite entière a dépassé le délai de 590 s ; relancé en arrière-plan.
    `npm ci` a été nécessaire (pas de `node_modules` dans le conteneur). Titre du premier cas de `stu-bibliotheque.test.ts` (« seize versions ») inchangé.
- 2026-11-22 — **relance D-267** (moment A, ORCH ; mineurs m3, m4, m5 ; partie de `claude/scr-integration` `0e4d750c`). **UC** : UC-04 ; aucun UC clos.
  - **m3 fait** : `tests/e2e/stu-bibliotheque.spec.ts` : aide `carte(list, clé, version)` (carte repérée par son titre « vX.Y.Z », un seul élément) ; les `.first()` des l. 38, 39, 40, 50 et 158 visent la carte 1.0.0 ; l. 41 et 55 : bouton exact « … v1.0.0 » sans `.first()`. `tests/e2e/bibliotheque-registre-documents.spec.ts` l. 50 : `.first()` retiré. Les `.first()` `.check-ko` (l. 104, 116, 128 après décalage) sont hors de m3 et gardés.
  - **m4 fait** : la relance 1 était déjà au journal ; cette entrée complète avec la relance D-267. Précision sur la relance 1 : le résultat du second lancement de la suite entière (arrière-plan) n'y est pas consigné et n'est pas connu ici ; seul le chiffre du premier lancement l'est.
  - **m5 fait** : `docs/guide/03-methodes-studio.md` l. 165-167 : « Agile à échéance fixe » et « Équipes d'équipes agiles » ajoutés à la liste (rien d'autre) ; elle nomme maintenant dix méthodes, comme la l. 171.
  - **Commandes et résultats** : `npm ci` (node_modules absent) ; `node scripts/build.mjs` → build terminé ; `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/stu-bibliotheque.spec.ts` → `1 passed` ; idem `tests/e2e/bibliotheque-registre-documents.spec.ts` → `1 passed` ; `npm run typecheck` sans erreur ; `npm run lint:boundaries` → « Frontières d’architecture : conformes ».
  - **Mutations tuées** (copies d'essai `zz-mut*.spec.ts`, double de l'élément visé par clonage du DOM, supprimées) : (1) bouton du projet « Hybride neuf » doublé (l. 50) → `strict mode violation … resolved to 2 elements`, `1 failed` ; (2) bouton « … Scrum : itérations courtes » v1.0.0 doublé (l. 41) → même violation, `1 failed` ; (3) bouton « … Cycle en V » v1.0.0 doublé (l. 55) → même violation, `1 failed`.
  - **Limites** : l'état « rouge d'abord » est montré par les mutations (avec `.first()` l'essai restait vert sur un double) ; pas de rouge sur l'ancien code rejoué ici. Les e2e visés seuls ont été rejoués, pas les autres e2e.
- 2026-11-24 — **coordination, moment A de D-271** : section « Lot D-271 (moment A, ORCH) » écrite d'après la tête `16c6c1fab` (branche
  locale `moment-a-d271`) ; table commune des mots recopiée mot pour mot de la fiche BAO-8 ; passages CH-217 et CH-219 ; écarts trouvés
  sur la tête et ajoutés : `tests/integration/sm06-changement-version.test.ts` l. 175, `tests/unit-web/e-methode-mots.test.ts` l. 193-194
  et 259, filtre de `plusRecente` (`tests/unit/bibliotheque-registre-documents.test.ts` l. 31) ; demande 6 (guide). Réécrite après la
  perte de la machine de travail. Rien n'est construit. *(Orchestrateur, moment A, D-271.)*
- 2026-11-24 — **coordination, moment A de D-271, corrections de la relecture indépendante** (tête `90f5d511e`) : réserve m9 faite
  (CH-219 : « aucun `.json` existant changé ; dix lignes ajoutées à `ECARTS.md` »), au registre aussi ; le reste du lot est relu sans
  autre réserve (tables communes identiques, lignes des dix sources et de CH-219 exactes). *(Orchestrateur, moment A, D-271.)*
- 2026-11-24 — **lot D-271 construit** (moment A, ORCH ; Sonnet 5.5). **UC** : UC-04 ; UC-18 en raccord ; aucun UC clos. Départ : ma branche
  (`e55507e`, D-267) ne contenait pas la section du lot ; `claude/scr-integration` `473e867f3` fusionnée dans la branche (commit de fusion
  `1b0e21b`, seul conflit : le journal de cette fiche, résolu en gardant les deux séries d'entrées), sans réécriture d'historique.
  - **Dix versions livrées** (`etapes-2.2.0`, `cinq-temps-2.2.0`, `iterations-courtes-2.2.0`, `flux-2.2.0`, `cycle-v-2.2.0`, `services-2.2.0`,
    `agile-1.2.0`, `agilepm-1.2.0`, `safe-1.2.0`, `hybride-1.2.0`, tous dans `src/core/methods/library/`) : chacune recopiée de sa source par script
    (hors dépôt), table de la fiche appliquée au corps du fichier, **exactement cinq remplacements par fichier** contrôlés par le script (sinon arrêt) ;
    `version` et nom d'export changés ; en-tête dit la source, la raison (D-271) et reprend l'en-tête d'origine ; aucune clé changée ; aucune version
    existante modifiée.
  - **CH-217** : `index.ts` (dix imports, dix entrées à la fin après le commentaire prévu, idées reprises telles quelles, dix noms exportés) ;
    `tests/unit/stu-bibliotheque.test.ts` (dix empreintes ajoutées à `FROZEN` avec commentaire, 26 → 36, titre « trente-six versions » avec D-271
    dans l'énumération ; les vingt-six empreintes d'avant inchangées) ; `tests/e2e/stu-bibliotheque.spec.ts` (26 → 36 et son commentaire).
  - **CH-219** : `sm02-reference` (commentaire, `ATTENDUES` + dix entrées, titres et nombres 37 → 47) ; `sm13-contrat-v2` et `sm14-points-domaine`
    (21 → 23) ; `sm13-lecteur`, `sm15-criticite`, `sm06-changement-version` (33 → 41) ; `sm24-controles` (37 → 47) ; `sm36-methodes`
    (`['1.0.0', '1.1.0', '1.2.0']`, titre) ; `e-methode-mots` (exclusion `*-*.2.0.ts` + commentaire, garde-fou `[01]` → `[012]`) ; `sm31-methodes-reference`
    sans changement. Référence régénérée par `node scripts/fixtures/regenerer-reference-studio.mjs` : **dix `.json` ajoutés, aucun `.json` existant changé** ;
    dix lignes ajoutées à `ECARTS.md` (date 2026-11-24, aucune ligne existante changée).
  - **Essais du lot précédent (r2)** : `tests/unit/bibliotheque-registre-documents.test.ts` : nombres (26 → 36, `slice(-20, -10)`) et filtre de `plusRecente`
    — **écart à signaler** : pour garder « plus ancienne que la nouvelle » j'ai extrait la comparaison semver en une constante `comparer` (la
    ligne seule ne suffisait pas, le tri et le filtre la partagent) ; `tests/e2e/bibliotheque-registre-documents.spec.ts` : 26 → 36, `pret.hybride` 2 → 3,
    `pret.etapes` 3 → 4, titre et commentaires.
  - **Essais nouveaux** : `tests/unit/bibliotheque-mots-budget.test.ts` (table recopiée mot pour mot et vérifiée ; par méthode : exportée/inscrite/idée,
    source = plus récente d'avant, égalité profonde avec la source + table, cinq remplacements, aucun ancien texte, clés identiques, validation sans
    problème ; dix nouvelles à la fin dans l'ordre) ; `tests/integration/bibliotheque-mots-budget.test.ts` (dix cas : import, migration choisie,
    commandé 6 000 et payé 3 000 gardés, mots et messages nouveaux, projet neuf et projet resté) ; `tests/e2e/bibliotheque-mots-budget.spec.ts`
    (36 entrées ; fiche et création de ligne de l'onglet Budget : mots nouveaux en `pret.etapes@2.2.0` et `pret.hybride@1.2.0`, anciens en 2.1.0).
  - **Rouge d'abord (sorties gardées, scratchpad de la session)** : unitaire neuf : « 41 failed | 11 passed » avant les fichiers ; `stu-bibliotheque` :
    « 1 failed » (empreinte à épingler) ; neuf essais des lots SM/CH-219 : « 10 failed » avant édition ; intégration neuf avec l'`index.ts` d'avant :
    « 10 failed » (`pret.etapes@2.2.0 absente de la bibliothèque`) ; e2e neuf sur un produit construit avec l'`index.ts` d'avant : « Expected: 36 /
    Received: 26 ». Puis verts.
  - **Verts (sorties réelles)** : `npx vitest run` des 12 fichiers de CH-217, CH-219, du lot précédent et du lot : « 12 passed, 499 passed » ; rejeu
    des essais « sans changement » de la fiche et de `sm31-export-import` : « 11 files, 286 tests passed » (dont l'intégration neuve, 10) ; `npm run typecheck` sans
    sortie d'erreur (après correction d'un `!` manquant dans l'intégration neuve) ; `npm run lint:boundaries` : « Frontières d'architecture : conformes » ;
    `node scripts/build.mjs` puis `PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs` : les trois e2e du lot « 3 passed » ; rejeu e2e `stu-depart`,
    `sm09-frise-etapes`, `corr-audit-47-kanban`, `klibre-kanban-colonnes` « 26 passed » ; `sm12-galerie`, `bao13-modeles-livrables`, `documents` « 12 passed ».
  - **Mutations tuées** (fichiers modifiés sur place puis restaurés, `git status` propre après chacune ; la fiche disait « copie jetée », écart de forme) :
    (1) `flux-2.2.0` garde « Montant engagé » → 4 rouges ; (2) clé `montant_engage` → `montant_commande` dans `cycle-v-2.2.0` → 4 rouges (dont l'empreinte) ;
    (3) `name` de `agile-1.2.0` changé → 3 rouges ; (4) `hybride-1.2.0` recopiée de la 1.0.0 → 2 rouges ; (5) ligne de la table de l'essai « Montant payé » →
    « Montant réglé » → 10 rouges (une par méthode).
  - **Limites** : la suite complète n'a pas été rejouée (seulement les essais nommés par la fiche et leurs voisins) ; la phrase du guide
    `docs/guide/03-methodes-studio.md` (demande 6) n'est pas faite, elle est à la coordination ; le « Reste à commander » et la table des lignes 6 à 8 ne
    concernent que `recommended.ts` (BAO-8), non touché ; aucun fichier de `src/core/finance/**`, de la fiche BAO-8, de `.github/`, de `DECISIONS`,
    `STATUS`, `CONTRACTS` ni du registre n'a été modifié ; les traces Playwright écrites par `run-e2e.mjs` sont ignorées par git. Aucune question au propriétaire.
  *(Orchestrateur, moment A, D-271.)*
