# Livraison — tranche doc-h2 (D-288, vague 10, CH-381) : comparer deux versions quelconques, fusionner deux versions enregistrées (S15-b, reste)

Branche `claude/project-thread-osrnjt` (désignée par la session), base `d72e199c8efedb4f510ef0b6247fe6b9265a2842` (tête de
`claude/mandat-autonomie-cp`). Ligne visée : S15-b (reste de Doc-H).
Statut : **livré** sous Linux, sur l'application construite, pour les deux gestes de la consigne. Word réel, Windows et deux postes
réels non essayés (Q12). Non vérifié sur le produit assemblé (intégration par la coordination).

## Ce que le chef de projet peut faire

Sur la page d'un livrable Word, Claire choisit **deux versions quelconques** (V1 et V3, par exemple) et voit leurs différences ; elle
peut aussi **fusionner deux versions déjà enregistrées** (sans brouillon) à partir d'une version commune : ce qu'une seule a changé est
repris, ce que les deux ont changé est tranché par elle, et le résultat devient une nouvelle version qui garde sa provenance.

### Parcours (résultat vérifié, e2e `mandat-doc-h2-fusion.spec.ts`)

1. Page du document → nouvelle section **Comparer ou fusionner deux versions** (dès deux versions Word lisibles en blocs) : listes
   **Première version** et **Seconde version** (toutes les versions, pas seulement N et N-1), bouton **Comparer** : comparaison en
   lecture seule (règle `compareNativeVersions` de Doc-H), la plus ancienne étant l'« avant » ; résumé « k modifiés · k ajoutés · k
   retirés · k identiques », tableau ligne par ligne.
2. **Version commune** (versions plus anciennes que les deux ; défaut : celle qui précède la plus ancienne) et **Fusionner ces deux
   versions…** : écran de fusion de Doc-H (même composant), avec les mots « la version A » au lieu de « mon brouillon ». Changé d'un
   seul côté : repris ; changé des deux côtés : conflit, aucun bouton coché, **Enregistrer la fusion comme version N** grisé
   (« Reste k choix à faire : rien n'est choisi à votre place ») ; passages verrouillés gardés tels quels. Note de version facultative.
3. Une version plus récente que les deux versions fusionnées est dite (« elle n'est pas reprise dans cette fusion et reste une version
   à part »). Panne : une version arrive **pendant** la fusion → refus, rien d'écrit, message sans mot « brouillon » ; **Relire les
   versions (vos choix sont gardés)** ; l'enregistrement part alors de la version arrivée.
4. Nouvelle version : note « Fusion dans Project OS des versions A et B (version commune C)[ — note] », badge **Fusion des versions A
   et B** sur sa ligne ; les autres versions restent à l'octet.

## Règle (une seule implémentation : `src/core/documents/native-merge.ts`)

- `alignSavedVersion(common, version)` : une version enregistrée prend la place du brouillon ; ses blocs sont repérés dans la version
  commune par le **même** repérage que la version arrivée de Doc-H (`alignToBase`), les lignes d'un tableau par `alignRows`
  (extraite, sans changement de sortie, de `mergeTable` et `compareRows`).
- `mergeSavedVersions(common, first, second)` : appelle `mergeNativeVersions` (Doc-H, inchangée). La version **gardée à l'octet**
  (version de départ de l'enregistrement) est la plus récente, sauf si seule la plus ancienne **ajoute, remplace ou retire un passage
  verrouillé** : Project OS ne recopie jamais un passage verrouillé d'un fichier à l'autre, c'est donc elle qui est gardée. Si les
  deux en touchent un : **refus dit** (« Fusionnez ces deux versions dans l'éditeur du poste »), rien n'est perdu en silence.
- Demande d'un bloc de la version reprise : `savedMergeEdit` (`DocumentView.tsx`), passage réel de l'éditeur (`initialDraft` puis
  `draftEdit` de `NativeEditor.tsx`, non modifié) ; marques d'un paragraphe mis en forme gardées ; lignes de tableau avec leur rang
  dans le tableau commun ; un passage verrouillé n'est jamais réécrit (erreur, cas rendu impossible par la règle ci-dessus).
- Version illisible en blocs (l'une des trois) : motif dit, aucune fusion calculée.

## Contrat et migration

- `src/core/contracts/api/documents.ts`, **ajout seul** :
  - `documents.saveNativeVersion` : paramètre facultatif `merge: { other, common }` (version fusionnée avec `sourceVersion`, version
    commune). Contrôles du service (`mergeProvenance`) : document Word, `other` ≠ version de départ et existante, `common` plus
    ancienne que les deux ; sinon `VALIDATION`, rien d'écrit. Même droit que l'enregistrement d'une version (aucune méthode neuve,
    donc aucun changement de `catalog.ts`, `domains.ts`, listes g0/g1a ni totaux s2b).
  - `DocumentVersion.merged?: VersionMerge` (`{ versions: [a, b]; common }`), type `VersionMerge`.
- **Aucune migration** (choix de la coordination) : la provenance est portée par l'événement existant `documents.version_imported` de
  la version (`data.merge = { versionId, versions, common }`, colonne JSON `events.data`), relue par `mergeField` (même procédé que
  l'ancre de l'original de Doc-F). Relue après fermeture et réouverture de l'espace (intégration).
- Ligne proposée pour `docs/CONTRACTS.md` § 8 : « doc-h2 (vague 10, CH-381) : `documents.saveNativeVersion` + `merge?: { other, common }`
  (fusion de deux versions enregistrées, provenance contrôlée) ; `DocumentVersion.merged?: VersionMerge` ; ajout seul, aucune
  migration (provenance dans `events.data` de `documents.version_imported`). »

## Fichiers modifiés

- `src/core/documents/native-merge.ts` : `alignRows`, `alignSavedVersion`, `mergeSavedVersions`, `NativeSavedSide`, `NativeSavedMerge`.
- `src/core/contracts/api/documents.ts` : `merge`, `merged`, `VersionMerge` (ajout seul).
- `src/backend/modules/documents/service.ts` : `saveNativeVersion` (contrôle et note de provenance, donnée de l'événement),
  `mergeProvenance`, `mergeField`, `toVersion` (champ `merged`). `importVersion` non touché.
- `src/renderer/features/documents/NativeMergePanel.tsx` : mode `saved` (mots, enregistrement avec provenance, version épinglée,
  message de concurrence), `NativeVersionsCompare`, `NativeBlockView`.
- `src/renderer/features/documents/DocumentView.tsx` : section `VersionsCompareMerge`, `savedMergeEdit`, badge de fusion.
- `docs/guide/08-documents-modeles.md` : un paragraphe « Comparer ou fusionner deux versions ».
- Essais : `tests/unit/mandat-doc-h2-fusion.test.ts` (13), `tests/unit-web/mandat-doc-h2-ecran.test.ts` (2),
  `tests/integration/mandat-doc-h2-fusion.test.ts` (5), `tests/e2e/mandat-doc-h2-fusion.spec.ts` (1).

## Commandes exécutées (Linux, 2026-12-11)

- Préparation (COMMUN § 6) : toutes les étapes ont abouti (historique complet, `npm ci`, Electron, Access, Rust 1.90.0 et lecteur
  ONE natif et wasm, bubblewrap après `apt-get update`, build).
- **Rouge d'abord** : unitaire sur la base (fonctions absentes) → 9 rouges sur 10 (le 10e, `compareNativeVersions` de deux versions
  non consécutives, existait déjà) ; intégration avant le contrat → 4 rouges sur 5 (le 5e, provenance incohérente refusée, passait
  déjà par le refus du paramètre inconnu : il ne prouve donc que les contrôles après coup, voir mutation M5) ; après relecture,
  3 essais unitaires sur les passages verrouillés remplacés ou retirés → rouges avant correction. E2e : section absente de la base
  (`documents-two-versions` absent de `DocumentView.tsx` à `d72e199c8`) ; premier lancement rouge sur un défaut réel (version arrivée
  pendant la fusion enregistrée sans refus, parce que la liste rafraîchie déplaçait la version de départ) → corrigé (version épinglée).
- **Vert** : vitest `mandat-doc-h2*` 20/20 ; voisins `tests/unit/mandat-doc-h`, `mandat-word-langue`, `documents*`, `unit-web/documents*`,
  `unit-web/mandat-doc*` : 15 fichiers, 209 essais ; intégration `mandat-doc-h*`, `mandat-word-langue`, `mandat-doc-a`,
  `documents-natif`, `mandat-doc-f`, `mandat-doc-i`, `mandat-doc-g*` : 8 fichiers, 64 ; `tests/integration/documents*` : 22 fichiers,
  265 ; `tests/unit/equipe-droits*`, `sync*`, `recovery*` : 44 fichiers, 473 ; contrats et `migrations-frozen`, `tests/integration/sync*` :
  62 fichiers, 877 (+1 échec attendu, 2 sautés) ; guides et libellés : 17 fichiers, 239. `npm run typecheck` sans erreur ;
  `npm run lint:boundaries` conforme ; `npm run lint:overlaps` aucun chevauchement.
- **E2e** (build, `PROJECT_OS_REQUIRE_ACCESS=1`, l'un après l'autre, même build final) : `mandat-doc-h2-fusion` 1/1,
  `mandat-doc-h-fusion` 3/3, `documents-natif-pv` 2/2, `documents` 3/3, `mandat-word-langue` 1/1. Captures `doch2-comparer-v1-v3`,
  `doch2-fusion-conflit` (relue), `doch2-fusion-v6`.

## Mutations (une à la fois, restauration par `git checkout --` vérifiée)

- M1 passage verrouillé remplacé non compté (`m.from === null` seul) → 2 rouges (unitaire) ; M1b passage verrouillé retiré non compté
  → 1 ; M2 la plus récente toujours gardée → 3 ; M3 lignes de tableau sans repérage (rang pris dans l'ordre) → 1 (unitaire +
  intégration) ; M4 rang de ligne de l'écran = rang dans la version reprise → 1 (unit-web) ; M5 version commune égale à l'une des deux
  admise → 1 (intégration) ; M6 provenance non relue → 3 ; M7 provenance ignorée à l'enregistrement → 4. Hors vitest : la version de
  départ non épinglée fait rougir l'e2e (constaté au premier lancement).

## Accès limité

Intégration, espace d'équipe simulé (D-291 Q25) : un lecteur des documents lit les trois versions et calcule la fusion, mais
l'enregistrement est refusé (`FORBIDDEN`) ; un compte sans le projet ne lit aucune version ni n'enregistre ; rien d'écrit. À l'écran,
la ligne « Version commune / Fusionner » n'apparaît que si `permissionFor('documents.saveNativeVersion')` l'autorise (comme
l'éditeur, CH-328) ; la comparaison reste offerte au lecteur. Non joué en e2e.

## Relecture indépendante (agent en lecture seule)

Retenu et corrigé : passage verrouillé remplacé ou retiré par la version non gardée perdu sans le dire (bloquant) ; message de
concurrence parlant d'un brouillon ; version commune ou reprise illisible non signalée ; essais qui ne passaient pas par le code de
l'écran (`savedMergeEdit` exporté et essayé en unit-web) ; guide 08 et note ; provenance affichée (badge) ; titres du rendu sans
balise de titre. Non retenu : `draftEdit` (cas `locked`, `NativeEditor.tsx`) qui renverrait `keep` du bloc 0 sans rang — fichier non
attribué ; le cas est rendu impossible par la règle et gardé par une erreur dans `savedMergeEdit` (passage proposé ci-dessous).

## Choix de la session, à confirmer

1. Version gardée à l'octet : la plus récente, sauf passage verrouillé touché par la seule plus ancienne ; refus si les deux en
   touchent un.
2. Version commune choisie par la personne (défaut : version qui précède la plus ancienne). Project OS ne devine pas l'ascendance
   réelle (une version importée ne dit pas de quelle version part le fichier reçu).
3. Version arrivée pendant la fusion : après refus et relecture, la fusion s'enregistre après elle **sans la reprendre** (dit à
   l'écran) ; la personne peut la fusionner ensuite.
4. La fusion depuis un brouillon refusé (Doc-H) ne porte pas de provenance structurée (sa note la dit ; le brouillon n'est pas une
   version).

## Passages demandés à la coordination

- `src/renderer/features/documents/NativeEditor.tsx` : remplacer `NativeCompareView`, `CompareRows` et le rendu de `NativeReadView`
  utilisé par la comparaison par `NativeVersionsCompare` et `NativeBlockView` de `NativeMergePanel.tsx` (copie d'affichage temporaire,
  même règle du noyau) ; dans `draftEdit`, cas `locked` : lever une erreur si `start === null` au lieu de `keep` du rang 0.
- `src/core/access/profiles.ts`, description de `documents.saveNativeVersion` : ajouter « ou la fusion de deux versions enregistrées
  (`merge`, provenance) ». Facultatif.

## Phrases du guide pour la coordination

Aucune (seul le guide 08, attribué, est modifié).

## Questions pour le propriétaire

Aucune bloquante. À regrouper si utile : « Quand deux versions d'un document ajoutent chacune une image, Project OS ne propose pas de
les fusionner (il renvoie vers Word). Cela vous convient-il ? » (choix prudent retenu : oui).

## Limites

- Q12 : aucun poste Windows ni fichier Word réel joué ; fichiers fabriqués sous Linux.
- Document Word seulement (`.pptx`, `.xlsx` : pas de fusion, refus `VALIDATION`).
- La provenance vit dans le journal des événements : un export ou une copie d'espace qui ne reprendrait pas les événements la perdrait
  (la note de version la garde en texte).
- Le cas `NOT_FOUND` de `mergeProvenance` n'est pas joué (une version ne se supprime pas) ; « version 7 » sort en `VALIDATION`.
- Mise en forme dans un paragraphe changé des deux côtés : conflit du paragraphe entier (règle de Doc-H).
- **Provenance déclarée par l'écran** : `merge` est envoyé par l'écran ; le service vérifie les numéros (versions existantes, distinctes,
  version commune plus ancienne), pas que les blocs envoyés sont bien la fusion de ces versions (il ne recalcule pas la fusion). Un
  appel direct pourrait donc enregistrer une version marquée « fusion » qui n'en est pas une ; le contenu, lui, est toujours écrit
  depuis le paquet de la version de départ, comme tout enregistrement de `saveNativeVersion`.

## Relance 1 (relecture de la coordination, moment C, 2026-12-11)

- **Champ à compléter** : `NativeBlockView` montrait le marqueur brut d'une valeur reliée absente ; il dit désormais « (à compléter) »,
  même règle que la lecture de l'éditeur (`isMarker`, prédicat recopié en attendant le dédoublonnage avec `NativeEditor.tsx`, inscrit
  par la coordination comme suite). Essai unit-web `mandat-doc-h2-ecran` (rendu réel) ; mutation R1 (marqueur affiché) → 1 rouge.
- **Refus sans brouillon** : en fusion de deux versions enregistrées, tout refus `CONFLICT` est dit par `savedMergeRefusal`
  (`NativeMergePanel.tsx`) : version arrivée ; copie de travail relevée comme version (`external`) ; copie de travail changée hors de
  Project OS pendant l'enregistrement, sans numéro (service, refus de `saveNativeVersion`) : « Vos choix de fusion sont gardés à
  l'écran : enregistrez de nouveau… », bandeau `data-native-merge-copy`. Essai unit-web des trois cas (jamais « brouillon ») ;
  mutations R2 (texte « Votre brouillon ») et R3 (cas `external` confondu) → 1 rouge chacune. Le branchement du bandeau dans `save()`
  n'est pas joué en e2e (ce refus naît d'une course entre deux relevés de la copie, non reproductible de façon sûre dans le parcours).
- **Vert après relance** : vitest `mandat-doc-h*` (unitaire, unit-web, intégration) 5 fichiers, 56 essais ; typecheck sans erreur ;
  `lint:boundaries` conforme ; `lint:overlaps` aucun chevauchement ; e2e `mandat-doc-h2-fusion` 1/1 et `mandat-doc-h-fusion` 3/3 sur le
  même build.

## Commits

- `3fd044332547e208c7b4be9b17a57f4ecc5c0511` — noyau, contrat, partie locale, écran, essais.
- `16a38ef1c5f6f0b3213e42b2d899947574cba8e4` — reprise après relecture.
- `d188a5df8bcfaf57dd832abf998dc9e1af85480b` — guide 08, e2e complété.
- `a4f638312d5661a7d7b5ccf777c358ae0888f87e` — note de livraison.
- `d4cd47f46fa670ad399b8d60408c40a3760216e3` — relance 1 (code et essais) ; commit de cette note mise à jour : hash dans le message de fin.
