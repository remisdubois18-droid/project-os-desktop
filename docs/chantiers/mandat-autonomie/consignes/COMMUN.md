# Règles communes aux tranches du mandat D-288 (à partir de la vague 4)

Consigne versionnée de la coordination (ORCH), décision **D-292** du propriétaire : « un chantier = une conversation ».
Chaque tranche est menée dans sa propre conversation Claude Code, créée par la coordination depuis la révision exacte
qui contient cette consigne. Lis d'abord ce fichier, puis la consigne de ta tranche
(`docs/chantiers/mandat-autonomie/consignes/<code>.md`).

## 1. Cadre

- Mandat du propriétaire : `docs/chantiers/mandat-autonomie/MANDAT-2026-12-07.md` (D-288). Développement et vérification
  seulement, sur des données fictives ; aucune mise en production (décision distincte du propriétaire).
- Décisions du propriétaire à respecter (texte dans `docs/DECISIONS.md`) :
  - **D-289** : la V1 est un poste Windows pour le chef de projet seul, sans serveur ni comptes ;
  - **D-290** : Q10, Q13, Q16, Q19 ;
  - **D-291** : Q14, Q23, Q25, Q26 ;
  - **D-292** : une tranche = une conversation.

  Les autres questions de `docs/chantiers/mandat-autonomie/SUIVI.md` restent ouvertes. Pour tout cas qu'elles touchent,
  prends le choix le plus prudent et réversible, et écris-le dans ta note sous « choix de la session, à confirmer ».
- **Base.** Ta base est la révision de départ de ta session, celle qui contient cette consigne. Relève-la par
  `git rev-parse HEAD` avant ton premier commit ; la coordination te l'a aussi donnée dans ton premier message.
- **Branche.** Ta branche est `claude/mandat-<code>`, créée depuis cette base. Tu y commits et tu la pousses avec
  `git push -u origin claude/mandat-<code>`. Tu ne pousses sur aucune autre branche. Pas de pull request, aucune action
  GitHub, aucun fichier sous `.github/` (une recette Windows payante en dépend).
- **Environnement.** Le script d'installation de l'environnement prépare `node_modules`, Electron, `build/one` et
  `build/access` ; `node scripts/build.mjs` prépare `build/sheetjs`. Si une préparation manque, dis-le dans ta note
  au lieu de contourner l'essai.
- **Historique complet.** Ton clone est peu profond. Certains essais lisent un commit ancien : par exemple, la garde
  UI-SOMBRE `tests/unit-web/ui-sombre-clair-identique.test.ts` lit `990da057`. Avant tout essai, lance
  `git fetch --unshallow origin`, puis vérifie que `git cat-file -e 990da057^{commit}` réussit. Un échec qui vient d'un
  historique manquant ne se déclare jamais « préexistant » : c'est un essai non joué. Écris-le ainsi s'il le reste.
- **Feuilles de style.** Aucune déclaration ne s'ajoute à une feuille `.css` qui existait au commit `990da057` (garde
  UI-SOMBRE). Une règle nouvelle va dans une feuille nouvelle de ta tranche, qui doit figurer dans tes fichiers attribués
  ou être demandée en passage.

## 2. Fichiers

- Tu ne modifies que :
  - les fichiers attribués à ta tranche (liste de ta consigne, reprise dans `docs/chantiers/MANDAT-AUTONOMIE.md`,
    « Vague 4 ») ;
  - tes essais nouveaux, nommés d'après ta tranche ;
  - ta note `docs/chantiers/mandat-autonomie/livraisons/<code>.md`.
- La coordination seule écrit :
  - `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` ;
  - `docs/CONTRACTS.md` ;
  - `docs/DECISIONS.md` ;
  - `docs/chantiers/mandat-autonomie/SUIVI.md` ;
  - `docs/chantiers/MANDAT-AUTONOMIE.md` ;
  - les fichiers de `docs/coordination/`.
- **Autre fichier existant indispensable.** Ne le touche pas. Décris le passage exact (fichier, fonction, changement,
  raison) dans ta note, section « Passages demandés à la coordination ».
- **Guides.** Un guide (`docs/guide/*.md`) n'a qu'un responsable. Tu ne modifies que celui de ta consigne. Une phrase
  destinée à un autre guide est écrite mot pour mot dans ta note, section « Phrases du guide pour la coordination »
  (guide, paragraphe, texte) ; la coordination la pose à l'intégration.
- **Autres tranches.** Les quatre tranches de la vague 4 avancent en même temps, sur des fichiers disjoints. Ne fusionne
  aucune autre branche dans la tienne.
- **Numéros de ligne.** Ceux de ta consigne ont été lus sur la base. Revérifie-les avant de t'y fier.

## 3. Méthode

1. **Essais rouges d'abord.** Prouve-les rouges sur la base, avant d'écrire le code, avec les seuls fichiers d'essai
   nouveaux. Pour comparer avec la base, extrais-la dans un dossier jetable :
   `git worktree add <dossier du scratchpad> <base>`, ou `git show <base>:<chemin>` pour un seul fichier.
   **Interdit : `git stash`.**
2. **Implémentation.**
   - Réutilise l'existant : éditeurs, modèles, versions, exports, calculs. Une seule implémentation de chaque règle
     (CH-12), aucune seconde copie.
   - Contrat (`src/core/contracts/**`) : ajout seulement. Écris dans ta note la ligne proposée pour
     `docs/CONTRACTS.md` § 8.
   - Pas de migration sauf nécessité absolue, et alors en ajout seul. Dis-le dans ta note avec l'empreinte attendue
     dans `tests/unit/migrations-frozen.test.ts`.
3. **Mutations.** Sur chaque règle essentielle : une mutation à la fois. L'essai doit rougir, puis tu restaures et tu
   le notes.
4. **Non-régression.** Rejoue les essais voisins nommés par ta consigne, plus `npm run typecheck`,
   `npm run lint:boundaries` et `npm run lint:overlaps` (mode statique seulement).
   - Vitest : `npx vitest run <fichiers ou dossier/>`, une exécution à la fois.
   - Pour un dossier entier, garde la barre finale : `tests/unit/`.
5. **Parcours d'écran.** Lance un e2e sur l'application construite :
   `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs <fichiers> --trace off`.
   - Le parcours relie le changement à un geste réel du chef de projet (D-288).
   - Ajoute un scénario de panne : refus, coupure, version concurrente ou donnée manquante.
   - Quand ta tranche l'expose, vérifie l'accès limité : un compte qui ne lit pas tout ne voit ni n'obtient ce qu'il
     ne doit pas. En V1 sans comptes (D-291 Q25), cet accès limité n'est essayé que comme espace d'équipe simulé.
6. **Relecture indépendante.** Avant ton compte rendu, fais relire ton diff par un agent en lecture seule (outil Agent),
   avec le code et la consigne mais sans tes conclusions. Corrige ce qui est fondé ; écris dans ta note ce que tu
   n'as pas retenu, avec la raison. La coordination fera sa propre relecture au moment de l'intégration.

## 4. Règles du produit

- Le produit ne lit jamais une variable d'environnement d'essai.
- Tout texte visible écrit « Project OS » en deux mots.
- Aucun texte visible ne contient « (s) ». Utilise `plural()` de `src/renderer/components/text` ou du noyau.
- Aucun identifiant de modèle d'IA (`claude-…`) dans les fichiers du dépôt.
- Aucune bibliothèque nouvelle sans licence vérifiée (jamais GPL ni AGPL), et de préférence aucune.
- La méthodologie Exempleville n'est qu'un pack facultatif. Ne réintroduis pas `Expression_Besoin`.
- Aucune décision métier ni validation officielle à la place d'un humain.
- Données fictives, avec des prénoms d'exemple (Claire, Marie Martin…).
- Ne change pas en silence le comportement des projets existants : tout changement visible est justifié, testé et
  écrit dans ta note.

## 5. Commits et compte rendu

- Messages de commit en français. Termine chacun par les lignes d'attribution que ta session fournit.
- **Note de livraison** `docs/chantiers/mandat-autonomie/livraisons/<code>.md`, sur le modèle des notes existantes
  (par exemple `x-d2.md`). Elle contient :
  - le statut : livré, partiel ou bloqué ;
  - en une ou deux phrases simples, ce que le chef de projet peut faire ;
  - les lignes couvertes, avec leur preuve (unitaire, intégration, e2e), et ce qui n'est pas couvert, avec le motif ;
  - les changements visibles ;
  - le contrat et la migration ;
  - les fichiers modifiés ;
  - les commandes exécutées et leurs résultats chiffrés ;
  - les mutations ;
  - les commits, avec leur hash complet ;
  - les choix de la session, à confirmer ;
  - les sections « Passages demandés à la coordination », « Phrases du guide pour la coordination » et
    « Questions pour le propriétaire » ;
  - les limites, dont Q12 : aucun poste Windows ni fichier Office réel joué.
- **Questions métier.** Ne les pose pas au propriétaire dans ta conversation. Écris-les dans ta note avec le choix
  prudent retenu ; la coordination les regroupe (le propriétaire demande peu de questions).
- **Fin de travail.**
  - Pousse ta branche.
  - Termine par un message court en français : branche, hash complet de la tête, statut, et ce qui reste ouvert.
  - N'annonce pas « terminé » : la tranche n'est terminée qu'après intégration et vérification sur le produit assemblé,
    par la coordination.

## 6. À partir de la vague 9 (2026-12-10) : conversations du projet

La vague 9 et les suivantes sont menées dans des **fils du projet** (une conversation par tranche, D-292), lancés par la
coordination. Ce qui suit complète ou remplace les §§ 1 et 5 :

- **Base.** `git fetch origin claude/mandat-autonomie-cp`, puis pars de la révision exacte donnée dans ton premier message
  (`git checkout -B <ta branche> <révision>`). Relève-la dans ta note.
- **Branche.** Celle que ta session désigne pour ses commits (sinon `claude/mandat-<code>`). Écris son nom dans ta note et
  dans ton message de fin. Tu ne pousses sur aucune autre branche ; jamais sur `claude/mandat-autonomie-cp` ni sur `main`.
- **Préparation de l'environnement** (aucun script d'installation n'est fourni ; commandes éprouvées par la coordination le
  2026-12-10) :
  ```sh
  git fetch --unshallow origin            # historique complet (garde UI-SOMBRE : 990da057)
  npm ci --no-audit --no-fund
  node scripts/ensure-electron.mjs
  NODE_USE_ENV_PROXY=1 node scripts/prepare-access.mjs
  rustup toolchain install 1.90.0 --profile minimal
  node scripts/one/build.mjs --cargo "$(rustup which --toolchain 1.90.0 cargo)" --rustc "$(rustup which --toolchain 1.90.0 rustc)"
  NODE_USE_ENV_PROXY=1 node scripts/one/prepare-wasm.mjs --rustc "$(rustup which --toolchain 1.90.0 rustc)"
  node scripts/one/build.mjs --target wasm --cargo "$(rustup which --toolchain 1.90.0 cargo)" --rustc "$(rustup which --toolchain 1.90.0 rustc)"
  apt-get install -y bubblewrap          # lecteur OneNote confiné (essais formats-*)
  node scripts/build.mjs
  ```
  Avec ces étapes, `npx vitest run tests/unit/` est entièrement vert sur `6a8f3df18` (11 748 essais, 55 sautés ; coordination,
  2026-12-10).
  Une préparation qui échoue se dit dans la note ; un essai qui en dépend est « non joué », jamais « préexistant ».
- **Fin.** Pousse ta branche, puis écris dans ton fil un message court (branche, hash complet de la tête, statut, questions
  pour le propriétaire s'il y en a). La coordination lit ta note et ton fil, fait sa relecture indépendante (moment C) et
  peut te renvoyer une relance dans ce même fil.
