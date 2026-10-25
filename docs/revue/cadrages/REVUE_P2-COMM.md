# Revue sceptique — cadrage P2-COMM

- **Cible** : `docs/revue/cadrages/CADRAGE_P2-COMM.md` (brief : `BRIEF_P2-COMM.md`).
- **Méthode** : lecture seule ; relecture des citations sur le dépôt (HEAD `a93ef17f`) ; `git grep` sur le code et sur toutes les refs `origin/*` (après `git fetch`). Repères : **[L]** lu, **[H]** hypothèse, **[N]** non vérifié. Rien exécuté (ni test ni typecheck).

## Verdict : **a_corriger**

Le cadrage est fidèle aux décisions et son « manque » est exact. Mais la voie de copie prévue (presse-papiers de l'interface) est très probablement bloquée par le code existant, la mission dépasse la limite de 1 500 caractères, et un choix de stockage (portée) qui fige une migration est classé « non bloquant ». Pas de danger au sens « à ne pas lancer ».

## Lentille 1 — fidélité aux décisions

- **RC-6 [L]** conforme : aucune fonction d'envoi, ni mailto, ni planification. Le retrait de ces éléments de la première rédaction est correct.
- **RC-9** : espace dédié, définies par l'utilisateur, standards en exemples, « le maximum » → couverts. **Écart** : le « maximum » est ramené à « ≥ 12 » dans la mission alors que D1 en propose 16 (incohérence interne). Et la portée « par projet seulement » (D2) est une lecture plus étroite que « l'utilisateur définit ceux qu'il veut » : un chef de projet devrait refaire ses communications dans chaque projet. Ce n'est pas écrit dans RC-9.
- **RC-10** : « laisser le choix à l'utilisateur » → 4 rendus choisis à la copie : conforme. « Word » = collage riche HTML (D3) : lecture raisonnable, signalée.
- **RC-12** : conforme (aucune adresse, aucun annuaire, D5).
- **RC-15** : « relances et alertes dans Communications ». La mission ne produit que des listes de retards globales. Une **relance** s'adresse à une personne : or `CockpitEntry.assignee` existe (`cockpit.ts:20`) mais la mission n'a pas de variable « responsable choisi + ses éléments en retard ». Sans cela, la relance n'est pas utilisable telle quelle.
- **Mission testable** : preuves exigées bonnes (e2e sur l'application assemblée avec presse-papiers lu). Mais **longueur : 1 574 caractères mesurés, pas ≈ 1 400** (consigne : 1 500 max).
- Pas de règle Exempleville dans les 16 libellés proposés : correct, et présentés comme brouillon (D1).

## Lentille 2 — vérité du code et des branches

### « Existe déjà » : relu, exact
`library.ts:30` (LIBRARY), `sources.ts:290,373,416` (resolveScalar/buildRenderModel/sampleRenderModel), `minutes.ts:162,170`, `meetings.ts:423` (`exportMinutes`, html/docx), `minutes-print.ts:22`, `minutes-docx.ts:42,56`, `cockpit.ts:101,128` + champs `CockpitEntry`, `overdue.tsx:13`, `print-html.ts:60`, `registry.ts` des deux côtés, `meetings/migrations.ts:1-5` : tous vérifiés [L].

### « Manque » : confirmé
`git grep -i -E "writeText|ClipboardItem|navigator\.clipboard"` sur HEAD et sur chaque `origin/*` : seul `src/main/secret-clipboard.ts` (secrets). `mailto:` : seulement la validation d'un champ url (`fields.ts:36`) et `starter-items.ts:219`. `communications?[._/-]`, `COM-1`, `P2-COMM` dans `src` des refs : aucun résultat. Le faux négatif « gabarit/mailto » que le cadrage laissait ouvert est **levé**. Aucune branche non intégrée ne contient cette fonction.

### Problèmes

| # | Gravité | Constat | Preuve | Correction |
|---|---|---|---|---|
| 1 | **haute** | Le presse-papiers de l'interface est déjà **refusé volontairement** : aucune permission du navigateur, « presse-papiers… » nommé, y compris aux vérifications silencieuses (seul le micro est admis). Le cadrage présente « jamais essayé » comme risque faible avec repli éventuel ; c'est le chemin à retenir par défaut. | `src/main/main.ts:191-203` (`setPermissionRequestHandler` / `setPermissionCheckHandler` → `microphone.allows`) ; seul précédent `secret-clipboard.ts` (main) | Écrire dès le départ par le **processus principal** (`clipboard.write({text, html})`, méthode `shell` ou module dédié), avec essai e2e lisant le presse-papiers côté principal. Ajouter `src/main/main.ts`, `src/preload/preload.ts`, `src/main/shell-handlers.ts` aux fichiers partagés (le cadrage ne cite que `shell-handlers.ts`, en repli). Ne surtout pas assouplir les permissions du navigateur (SEC). |
| 2 | moyenne | Mission de 1 574 caractères (> 1 500). | `wc -m` sur les lignes 48-52 | Mission corrigée plus bas (1 484). |
| 3 | moyenne | D2 (par projet / « mes communications ») est dit non bloquant, mais il fixe la colonne de portée d'une **migration figée** (`migrations-frozen.test.ts`, « ne jamais modifier une migration livrée »). Le changer après coup exige une nouvelle migration. | `meetings/migrations.ts:1` ; cadrage §7 D2 | Soit demander la réponse avant le lancement, soit prévoir dès COM-1 `project_id` **nullable** (null = communication personnelle de l'auteur), sans écran « personnelles » en COM-1. |
| 4 | moyenne | « Le compte rendu reprend `minutesText` » est insuffisant : `minutesText` est du texte brut jamais utilisé ailleurs ; mail/Teams/riche demandent les **sections** (`MinutesSection`). Le texte vient de la version publiée stockée dans le module `meetings`, non du noyau : lecture inter-modules à vérifier avec `lint:boundaries`. | `minutes.ts:162-172` ; `git grep minutesText -- src` : une seule occurrence (définition) | Reprendre sections + titre via un contrat existant de lecture des versions publiées ; ne rien dupliquer ; valider `lint:boundaries` [N]. |
| 5 | moyenne | Relance sans destinataire (voir RC-15). | `cockpit.ts:20` | Variable « responsable » + filtre des retards par responsable, dans le noyau. |
| 6 | moyenne | Estimation basse et mission trop large pour une session : noyau + 4 rendus + 16 textes + module + migration + droits + onglet + copie principale + e2e. La revue de P1 note qu'une session SCR fait 150-250 lignes. | Comparaison avec REVUE_P1 | Découper : **COM-1a** (moteur, 6 standards, espace, copie, preuve e2e) puis **COM-1b** (bibliothèque complète validée par D1, relances par responsable si pas dans 1a, copie vers un autre projet). Estimation COM-1a ≈ 800-1 200 lignes [H] ; total ≈ 1 200-1 800 [H]. |
| 7 | faible | Recouvrement avec `meetings/preparation.ts` (dossier de préparation, UC-29) et l'ordre du jour : les standards « convocation » et « ordre du jour » pourraient dupliquer un contenu déjà calculé. | `preparation.ts:73` (`buildPreparation`), `examples.ts` | Les écarter de COM-1a ; en COM-1b, réutiliser `buildPreparation` plutôt que le recalculer. |
| 8 | faible | Fichiers manquants : `docs/CONTRACTS.md` (journal des contrats, comme pour P1), `src/main/main.ts`, `src/preload/preload.ts`, `docs/STATUS.md`/tableau de bord si le statut change, vérification du guide (`docs/guide/verifier-guide.mjs`). L'onglet s'ajoute via `projectTabs` (`ProjectPage.tsx:181`) ; la ligne `ERGO.ecran-projet` (six onglets, U inactive) est « prévue » : à signaler à la coordination, pas bloquant. | `registre` l. 341 ; `ProjectPage.tsx:181` | Ajouts listés plus bas. |
| 9 | faible | « Sans suite complète » : l'e2e doit passer par l'application assemblée, pas seulement `lint:boundaries`/typecheck ; à écrire explicitement (CLAUDE.md). | CLAUDE.md « Restitution » | Inclus dans la mission corrigée. |

### Recouvrement avec le compte rendu livré et PIL-CR
- Le compte rendu livré produit des **fichiers** (HTML/DOCX) ; COM produit du **texte à coller** : pas de doublon tant que COM n'ajoute pas de second générateur ni d'export fichier. Bon.
- PIL-CR : aucun code livré ; la ligne `UC32.compte-rendu-fichier` (PIL, « prévu ») est en partie déjà couverte par `UC32.export-fichier` (SCR-A5, intégré). D4 (requalifier) est juste mais la coordination doit aussi retirer les tranches PIL-CR-0 à 2 du registre : à dire.

### Plausibilité des estimations
700-1 100 lignes / 6-10 h pour tout le périmètre du cadrage : **optimiste** [H]. Voir #6.

## Non vérifié
- Que `navigator.clipboard` soit effectivement bloqué : lu dans les gestionnaires de permissions, pas essayé (aucune exécution).
- Les règles de `lint:boundaries` pour la lecture des versions de compte rendu depuis un nouveau module.
- Le propriétaire actuel dans le registre de `main.ts`, `preload.ts`, `shell-handlers.ts` (le `grep` du registre ne les nomme pas).
- Le rendu réel dans Outlook/Teams/Word (limite à écrire, comme dit au cadrage).

## Mission COM-1a corrigée (1 484 caractères)

> COM-1a — Espace « Communications » (RC-6, 9, 10, 15) : Texte prêt à copier ; aucun envoi ni planification. 1) Noyau pur src/core/communications/ : modèle = titre + objet + corps avec variables {{…}} (projet, date, auteur, avancement, retards, décisions attendues, prochaine réunion, prochaine action) résolues depuis computeCockpit et les champs du projet ; valeur absente = « à compléter », jamais inventée ; retards et décisions en puces ; relance = un responsable choisi + ses éléments en retard. Rendus choisis à la copie : texte brut, mail (objet + corps), Teams (Markdown simple), riche (HTML pour Word). 2) Bibliothèque standard en code, générique (aucune règle Exempleville), 6 communications en COM-1a (avancement, compte rendu, décision, relance, alerte de retard, alerte de risque), le reste de la liste validée en COM-1b. « Compte rendu » reprend la version publiée par ses sections (pas de second générateur). 3) Module backend communications : table portée projet (créer, copier un standard, modifier, archiver), migration propre, droits Lecture/Modification du projet. 4) Onglet « Communications » : aperçu aux valeurs réelles, choix du format, « Copier » par le processus principal (clipboard.write texte+HTML). Preuves : tests unitaires des rendus ; intégration (cycle de vie, droits) ; e2e sur l'application assemblée, projet en retard, presse-papiers lu côté principal contenant les retards réels. Pas de suite complète.

## Fichiers attribués à COM-1a (liste corrigée)

En propre (nouveaux) : `src/core/communications/**`, `src/core/contracts/api/communications.ts`, `src/backend/modules/communications/**` (dont `migrations.ts`, `project_id` nullable), `src/renderer/features/communications/**`, essais `tests/{unit,integration,e2e}/communications*`, `docs/chantiers/COM-communications.md`, une page `docs/guide/`.

Partagés à risque, à demander à la coordination : `src/core/contracts/api/index.ts`, `docs/CONTRACTS.md` (**ajout**), `src/core/access/catalog.ts` + `tests/unit/access.test.ts` (plafond, **ajout du test**), `src/backend/modules/registry.ts`, `src/renderer/features/registry.ts`, `tests/unit/migrations-frozen.test.ts`, **`src/main/shell-handlers.ts`, `src/main/main.ts`, `src/preload/preload.ts` (ajouts, copie par le processus principal)**, `docs/chantiers/controle/REGISTRE_RESPONSABILITES.md` (lignes `COM.*`, requalifier `UC32.compte-rendu-fichier`). Lecture seule : `src/core/meetings/minutes.ts`, `src/core/domain/cockpit.ts`.

## Décisions

- D1 : inchangée (non bloquante), mais la mission ne dit plus « ≥ 12 » : COM-1a livre 6, COM-1b le reste.
- **D2 : à poser avant le lancement ou rendre `project_id` nullable** (voir #3).
- D3, D4, D5 : justes, non bloquantes.

## `peut_demarrer_sans_decision` : **oui**, à deux conditions

Oui pour COM-1a parce qu'aucune réponse du propriétaire ne change le code de COM-1a si `project_id` est nullable et si la liste D1 est livrée comme brouillon. Conditions : (1) la coordination accorde les passages sur `main.ts`, `preload.ts`, `shell-handlers.ts` et `catalog.ts` ; (2) la mission corrigée remplace l'originale. Sans la condition (1), la copie ne peut pas être prouvée : ne pas lancer.
