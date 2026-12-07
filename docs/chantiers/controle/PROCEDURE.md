# Procédure de contrôle des chevauchements — obligatoire à trois moments

Proposée par le chantier CTRL le 2026-09-27 ; applicable dès son adoption par la coordination. Elle s'appuie sur le
registre (`REGISTRE_RESPONSABILITES.md`), le contrôle automatique (`scripts/controle/check-overlaps.mjs`) et une **revue indépendante
en lecture seule**. Elle complète les règles communes de `docs/chantiers/README.md` sans les remplacer.

## Règles

- **P-1 — Un responsable par fonction.** Toute fonction ou sous-fonction confiée figure au registre avec un seul
  responsable. Une fonction qui change de mains change de ligne (déplacée, jamais recopiée).
- **P-2 — Trois moments obligatoires.** (A) avant de lancer ou de relancer un chantier ; (B) avant d'élargir un
  périmètre ; (C) avant d'intégrer une branche. À chaque moment : contrôle automatique **et** revue indépendante.
- **P-3 — Verdict explicite.** La revue conclut par exactement l'un de : « aucun chevauchement trouvé »,
  « chevauchement à résoudre », « vérification incomplète », avec les preuves et l'action proposée.
- **P-4 — Blocage partiel.** Un chevauchement à résoudre empêche d'attribuer ou d'intégrer **la partie concernée**
  (fonctions et chemins cités) ; le reste du chantier avance. Une vérification incomplète ne vaut pas accord : ce qui
  n'a pas été vérifié n'est ni attribué ni intégré.
- **P-5 — Levée.** Un chevauchement n'est « résolu » qu'après (1) une attribution claire reçue par chaque session
  concernée, (2) la correction, (3) l'intégration vérifiée sur l'assemblage (`npm run verify`). Avant : `à résoudre`
  ou `corrigé sur branche`.
- **P-6 — Fichiers d'un autre.** Personne ne modifie les fichiers attribués à un chantier actif sans l'avoir annoncé
  dans le journal de sa fiche ; la coordination aussi, y compris pour une adaptation d'intégration (constats CH-04,
  CH-18 de l'audit du 2026-09-27).
- **P-7 — Relance = lancement.** Relancer un chantier « intégré » ou « clos » avec une nouvelle mission est un
  moment A : fiche complétée (mission de la relance), état « actif » au registre et au README.
- **P-8 — Branches non intégrées comprises.** Tout contrôle commence par `git fetch --all --prune` et regarde le
  travail **poussé mais non intégré** de toutes les branches, pas seulement l'assemblage (cause du doublon CH-01).
- **P-9 — Demandes croisées transmises.** Une demande d'un chantier qui vise les fichiers d'un autre (ex. E-7 vers F,
  H-3 vers D) est recopiée par la coordination dans la fiche du destinataire et livrée à sa session ; sinon elle est
  perdue (constat CH-10).
- **P-10 — Un seul canal.** Les questions passent par le protocole de `docs/coordination/README.md` (`QUESTIONS.md`) ;
  une consigne d'attribution, de transfert ou de levée est une livraison avec preuve (`LIVRAISONS.md`). Le registre
  des responsabilités, `ECARTS.md` (colonne « Responsable ») et `STATUS.md` ne doivent jamais se contredire.

## Moment A — avant de lancer (ou relancer) un chantier

1. `git fetch --all --prune`.
2. Rédiger la fiche (brouillon) : ligne « **UC** », résultats attendus, section « Fichiers attribués » en puces.
3. Pour chaque fonction de la mission, chercher au registre une ligne du même UC et de même objet. Si elle a déjà un
   responsable : soit la retirer de la mission, soit **décider** le transfert (ligne déplacée, ancien responsable
   prévenu). Ajouter les lignes nouvelles à l'état `prévu` ; ajouter le chantier au tableau des chantiers (`prévu`).
4. Contrôle automatique : `node scripts/controle/check-overlaps.mjs --chantier <Id>`.
5. Revue indépendante (consigne ci-dessous, `MOMENT = lancement`).
6. Décider : « aucun chevauchement trouvé » → lancer ; « chevauchement à résoudre » → retirer ou transférer les
   parties concernées, lancer le reste ; « vérification incomplète » → compléter d'abord.
7. Après lancement : état `actif` au registre, ligne du README à jour.

## Moment B — avant d'élargir un périmètre

Déclencheurs : reprise d'une demande d'un autre chantier (comme E-3 ou D-3 confiées à G), nouveau fichier hors des
attributions, nouvelle fonction absente de la fiche, consigne ajoutée à une session en cours, changement de périmètre.

1. Le chantier n'élargit jamais seul : il écrit sa demande dans « Demandes au coordinateur ».
2. La coordination met à jour le registre (lignes déplacées) et la fiche (fichiers attribués, ligne UC).
3. Contrôle automatique ciblé, puis revue indépendante (`MOMENT = élargissement`).
4. Consigne livrée **à chaque session concernée** (nouveau et ancien responsable) avec preuve (`LIVRAISONS.md`),
   et consignée dans leurs fiches.

## Moment C — avant d'intégrer une branche

1. `git fetch --all --prune`, puis contrôle ciblé : `node scripts/controle/check-overlaps.mjs --chantier <Id>`
   (il comprend une fusion à blanc textuelle par `git merge-tree`).
2. Fusion à blanc complète dans un arbre temporaire, sans rien pousser :

   ```bash
   git worktree add --detach /tmp/essai origin/claude/cool-curie-c6snmd
   cd /tmp/essai && git merge --no-edit origin/<branche du chantier>
   npm ci && npm run verify        # e2e compris ; npm run licenses si des dépendances changent
   cd - && git worktree remove --force /tmp/essai
   ```

3. Revue indépendante (`MOMENT = intégration`) avec le rapport du contrôle et les résultats de la fusion à blanc.
4. Intégrer seulement si la branche ne contient aucune partie bloquée ; sinon demander au chantier d'isoler la partie
   concernée (commit séparé ou retrait) ou attendre la levée. Les autres chantiers continuent.
5. Après intégration : registre (état `intégré` + commit), entrées `corrigé sur branche` vérifiées passées à
   `résolu` (commit d'intégration), `STATUS.md` et README à jour **après** un nouveau `git fetch`.

## Un chantier, une conversation (D-292)

Chaque chantier ou tranche qui produit du code est mené dans sa propre conversation (session créée par la coordination,
révision exacte, branche du chantier, consigne versionnée dans le dépôt) ; le lancement est noté dans
`docs/coordination/LIVRAISONS.md`. La coordination n'implémente pas elle-même une tranche par des agents ou des déroulés
internes ; elle garde le cadrage, l'inscription, la relecture ci-dessous, l'intégration et la vérification.

## Consigne réutilisable de l'agent de revue indépendant

À lancer dans une session distincte de celle qui a produit le travail (outil Agent, type « general-purpose » ou
« Explore »), avec les droits de lecture seulement. Copier la consigne et remplacer les champs entre chevrons.

```text
Tu es l'agent de revue indépendant du contrôle des chevauchements de Project OS Desktop (dépôt
remisdubois18-droid/project-os-desktop). Tu travailles en LECTURE SEULE : aucune modification de fichier, aucun
commit, aucun push, aucune pull request, aucun message à une autre session. Tu peux exécuter des commandes de
lecture (git fetch, git log, git diff, git show, git grep, git merge-tree) et le contrôle automatique.

MOMENT : <lancement | élargissement | intégration>
CHANTIER : <Id> — branche <branche ou « pas encore créée »>
PÉRIMÈTRE PRÉVU : <fonctions, UC, fichiers ou interfaces ; pour une intégration : « contenu de la branche »>

Étapes obligatoires :
1. git fetch --all --prune ; relève la tête de chaque branche claude/* et le nombre de commits non intégrés.
2. Lis CLAUDE.md, docs/chantiers/controle/REGISTRE_RESPONSABILITES.md, docs/chantiers/README.md (dont « Suites données aux
   demandes »), docs/STATUS.md et TOUTES les fiches de docs/chantiers/, en version coordination ET en version de la
   branche de chaque chantier (git show origin/<branche>:docs/chantiers/<fiche>).
3. Exécute : node scripts/controle/check-overlaps.mjs --chantier <Id>  (et sans --chantier pour le contexte).
   Chaque constat « bloquant » ou « à examiner » exige une conclusion écrite de ta part.
4. Pour CHAQUE fonction du périmètre : cherche une implémentation existante dans l'assemblage ET dans les commits
   non intégrés de toutes les branches (git grep par mots-clés métier, noms exportés, UC, libellés d'interface,
   tests). Ne conclus jamais qu'une fonction manque sans avoir cherché dans le code. Compare les COMPORTEMENTS
   (règles, cas couverts, tests), pas seulement les noms de fichiers.
5. Distingue : réutilisation légitime (appel d'une API ou d'une fonction existante, exemple : documents.importFile)
   / seconde implémentation concurrente (même comportement réécrit) / partage accepté au registre.
6. Pour une intégration : prends en compte la fusion à blanc (conflits, typage, tests, e2e) fournie ou refais-la
   dans un arbre temporaire que tu supprimes ensuite.
7. Vérifie les statuts : registre, README, STATUS.md et docs/coordination (LIVRAISONS.md, ECARTS.md, QUESTIONS.md)
   contre l'état réel des branches.

Rends exactement ce format :
VERDICT : <aucun chevauchement trouvé | chevauchement à résoudre | vérification incomplète>
Constats (un par ligne de tableau) : Id (CH-nn ou NOUVEAU) | type (fonction en double, responsabilité ambiguë,
fichier attribué deux fois, statut contradictoire, modification concurrente) | UC | chantiers | branches et
commits | fichiers | tests | comportement comparé | réutilisation ou seconde implémentation | action proposée
Parties bloquées : <fonctions et chemins> ; parties libres : <le reste>
Non vérifié : <ce que tu n'as pas pu vérifier et pourquoi>
Règles : ne marque rien « résolu » ; « vérification incomplète » dès qu'une vérification nécessaire n'a pas pu être
faite ; sépare faits vérifiés, hypothèses et propositions.
```

## Tenir le registre à jour sans recopier le suivi

- Le registre dit **qui possède quoi maintenant** ; `STATUS.md` dit **où en est chaque UC** et garde les preuves
  détaillées. Une ligne du registre ne contient qu'un commit et le test principal.
- Mises à jour aux seuls moments A, B, C (et à la levée d'un chevauchement) ; la coordination est seule à l'éditer.
- Le mode `--statique` du contrôle, ajouté à `npm run check` (question CTRL-8), empêche d'intégrer un registre ou
  une fiche qui attribue un même chemin à deux chantiers actifs ou une fonction à deux responsables.
- Un écart de `docs/coordination/ECARTS.md` qui a un responsable a sa ligne au registre (même responsable, écart cité
  dans la preuve) ; un travail déjà livré sur une branche ferme l'écart par son intégration, il n'est pas refait
  (constat CH-21).

## Contrôle automatique

Commande : `node scripts/controle/check-overlaps.mjs [--chantier <Id>] [--base <réf>] [--branche <Id>=<réf>]…
[--registre <chemin>] [--racine <dossier>] [--sans-git | --statique] [--json]`. Codes de sortie : 0 « aucun
chevauchement trouvé », 1 « chevauchement à résoudre », 2 « vérification incomplète ». Aucune écriture, aucun
accès réseau (faire `git fetch` avant) ; la fusion à blanc textuelle utilise `git merge-tree --write-tree`
(git 2.38 ou plus), qui ne touche ni aux branches ni à l'arbre de travail.

Livraisons locales (EC-63) : chaque chantier est contrôlé sur sa branche du registre **et** sur les branches
locales `devin/*` rattachées par convention (`devin/chantier-<id>-…`, `devin/<id>-…`, `devin/ctrl-…` ou
`devin/controle-…` pour CTRL, `devin/docs-…`/`devin/coord-…` pour COORD ; une branche hors convention se déclare
par `--branche <Id>=<réf>`). L'assemblage de référence se donne par `--base` (local : `--base
devin/preparation-locale`) ; `devin/preparation-*` n'est jamais une branche de chantier. Une branche `devin/*`
non rattachée est signalée en note.

| Constat | Gravité | Ce qui est détecté |
|---|---|---|
| `ATTRIBUTION_DOUBLE` | bloquant (information si les deux attributions sont conditionnelles) | Deux chantiers actifs dont les « Fichiers attribués » se recouvrent |
| `RESPONSABILITE_DOUBLE`, `RESPONSABLE_MULTIPLE`, `RESPONSABLE_INCONNU`, `RESPONSABLE_MANQUANT`, `RESPONSABLE_CLOS`, `REGISTRE_*` | bloquant | Registre : identifiant en double, plusieurs responsables, responsable absent ou clos, état hors vocabulaire |
| `UC_HORS_FICHE`, `FICHIER_HORS_ATTRIBUTION`, `FICHIER_ATTRIBUE_AILLEURS`, `FICHIER_PARTAGE`, `UC_PARTAGE` | à examiner | Registre incohérent avec les fiches ; UC revendiqué par deux fiches sans découpage |
| `STATUT_CONTRADICTOIRE`, `CLOS_NON_INTEGRE`, `RESPONSABLE_CLOS_SUIVI` | à examiner / information | `STATUS.md` ou README contredisent fiches, registre ou branches |
| `HORS_ATTRIBUTION` | bloquant | Une branche modifie un fichier hors de ses attributions |
| `CHEMIN_TRANSITOIRE` | information | Une branche a créé puis supprimé, dans la même série, un fichier hors de ses attributions, absent de la base commune (par exemple un nom intermédiaire de renommage) : l'arbre fusionné ne le contient pas ; présent à la base commune, c'est un `HORS_ATTRIBUTION` |
| `MODIF_CONCURRENTE`, `AJOUT_DOUBLE` | bloquant (information pour la documentation) | Même fichier modifié ou créé par deux branches non intégrées, ou par une branche et l'assemblage depuis leur base commune |
| `CONFLIT_FUSION` | bloquant | Conflit textuel de la fusion à blanc |
| `ATTRIBUE_MODIFIE_AILLEURS` | à examiner | Fichier d'un chantier modifié par l'assemblage pendant le chantier |
| `AJOUT_VOISIN`, `SYMBOLE_DOUBLE`, `SYMBOLE_DOUBLE_ASSEMBLAGE` | à examiner | Fichiers de même préfixe créés en parallèle dans un dossier ; nom exporté déclaré dans deux fichiers |
| `CONNU_NON_RESOLU` | bloquant si `à résoudre`, à examiner si `corrigé sur branche` | Rappel des chevauchements connus ouverts |

**Limites.** Le contrôle ne voit que des signes. Il **ne détecte pas** deux implémentations d'une même fonction sous
des noms et des chemins différents (exemples réels : la conversion « texte → valeur » de D et de H, CH-06 ; la
normalisation de texte en sept copies, CH-12), ni un changement de comportement sans conflit textuel (retrait des
méthodes fournies qui casse les tests de G, CH-03 : seule la fusion à blanc avec tests le montre), ni une
contradiction entre spécifications (règle 5 du contrat contre la fiche H, CH-19). Un nom commun à deux fichiers peut
être une simple homonymie (CH-16). Les recouvrements de motifs à jokers croisés sont testés par témoins et sur les
fichiers existants seulement. Les changements de chaque côté sont calculés sur les commits propres à ce côté
(`git log assemblage..branche` et l'inverse, hors commits de fusion, ordre du graphe) : un commit intégré des deux côtés
n'est pas compté deux fois (fusions croisées), mais une adaptation faite **dans** un commit de fusion n'est pas vue — la
fusion à blanc la couvre. Un chemin créé puis supprimé dans la série d'un côté et absent de la base commune n'est
compté par aucun contrôle de fichiers (constat d'information `CHEMIN_TRANSITOIRE` seulement, moment C MC88). La revue du comportement et du code reste donc obligatoire à chaque moment.
