# AUD-1-STUDIO — Audit avant diffusion du domaine « Studio de méthodes » (D-216)

- **Branche** : `claude/aud-1-studio`, depuis la tête `1404b236`. Poussée sur cette branche seule.
- **UC** : aucun UC nouveau ; audit des parcours du Studio (UC-31 à UC-42 et SM-*).
- **Méthode (D-216)** : défauts réels seulement ; pour chacun : essai rouge commité d’abord, correctif minimal, essai vert, mutation constatée, `npm run typecheck` à 0, un commit « AUD-n : <défaut> », push aussitôt.

## Périmètre (fichiers corrigeables)

- Écrans : `src/renderer/features/studio/**`.
- Noyau : `src/core/studio/**`, `src/core/domain/method-validation.ts`, `src/core/domain/method-reader.ts`, `src/core/packs/**`, `src/core/methods/**` hors méthodes fournies figées.
- Serveur : `src/backend/modules/core/methods.ts`, `src/backend/modules/studio/**`, `src/backend/modules/packs/**`.
- Essais : `tests/**/aud-1-*` (neufs) et essais existants du domaine (jamais affaiblis).

## Hors périmètre (Demande seulement, jamais corrigé)

Grille des droits, SD, CF, contrats (`src/core/contracts/**`), méthodes fournies figées, fichiers des autres domaines AUD, FIN-A, FIN-D.

## Parcours à éprouver

Galerie ; assistant 7 pages ; éditeur (étapes, points, documents et réunions attendus, règles de la méthode, criticité) ; essai par scénarios ; problèmes et publication ; versions ; copie ; fichier de méthode (export, import, signature) ; changement de version d’un projet (écrans du Studio).

## Angles

1. Lecture du code et des cas limites (vide, très long, accents, doublons, suppression puis annulation, projet clos ou archivé, compte en lecture, coffre verrouillé, espace rouvert, relance).
2. Essais existants du domaine : trous prouvés par mutation.
3. Parcours e2e (Electron réel) lorsque l’environnement le permet.
4. Mots à l’écran (anglais, clé technique, « Phase », pluriel entre parenthèses, « dérogation », apostrophe droite), erreurs muettes, refus fait à l’écran mais pas au serveur, données perdues.

Arrêt : deux passes de recherche de suite sans trouvaille nouvelle.

## Journal (un défaut par ligne : preuve, essai, commit, mutation)

Tout a été fait sur le produit assemblé de la tête `1404b236` (Linux, conteneur sans écran réel). Chaque défaut : essai rouge commité d’abord (constaté pour la bonne raison), correctif minimal, essai vert, mutation constatée (correctif retiré : rouge), `npm run typecheck` à 0, push.

| N° | Défaut (preuve) | Essai | Commits (rouge, puis correctif) | Mutation |
|---|---|---|---|---|
| AUD-1 | **Pluriel entre parenthèses à l’écran du Studio** : le texte « problème » suivi de « (s) » dans `ModulesEditor.tsx` et « alerte » suivi de « (s) » dans `MethodViewer.tsx`. La garde de SM-27 ne lit pas un tel pluriel collé à une expression et tolère « alerte »+« (s) ». | `tests/unit-web/aud-1-mots.test.ts` (balayage du source brut des écrans) | `fcc81de`, `27a196c` | correctif retiré : rouge, deux lignes citées |
| AUD-2 | **L’import conseille de « supprimer » un brouillon** de même clé et version (`pack-import.ts`) : le Studio n’a aucun geste « Supprimer », un brouillon s’archive. | `tests/unit/aud-1-mots-import.test.ts` | `6ee7f7a`, `7459ff0` | rouge sans le correctif |
| AUD-3 | **« Dupliquer l’étape » copie les identifiants des points et du jalon de sortie** (format 2) : identifiants en double dans toute la méthode, 4 à 6 problèmes bloquants à la publication (« Deux éléments de la méthode portent le même identifiant »), que la personne ne peut pas corriger (l’identifiant n’est jamais montré). Constaté sur 9 méthodes de la bibliothèque. | `tests/unit/aud-1-dupliquer-etape.test.ts` ; l’essai `sm13-edition-garde-v2` figeait le doublon (« fiche Limites ») : sa seule ligne `copie.points` compare maintenant les points sans leur identifiant et vérifie que les identifiants diffèrent (**changement annoncé**, tout le reste est comparé comme avant) | `7745798`, `9ada15b`, `789fba3` | rouge sans le correctif |
| AUD-4 | **Noms de document attendu, de réunion attendue, de catégorie et de règle de la méthode rognés à 200 signes, alors que le contrat en accepte 120** (`LABEL_MAX = 200` dans trois fichiers) : l’enregistrement du brouillon est refusé (« Too big: expected string to have <=120 characters », en anglais ensuite traduit en phrase vague), et l’assistant « Créer ma méthode » échoue au dernier geste quand le nom d’un point de validation de 120 signes sert au modèle de règle « Décision d’un point » (le nom de la règle dépasse 120). | `tests/unit/aud-1-libelles-longs.test.ts` (5 essais) | `06440a1`, `489a08b` | constantes remises à 200 : 5 rouges |
| AUD-5 | **Motif d’archivage (version et brouillon) sans borne à l’écran** : un texte de plus de 1 000 signes est refusé par le serveur avec « Too big: expected string to have <=1000 characters » affiché tel quel dans la fenêtre. | `tests/unit-web/aud-1-archivage-motif.test.ts` | `42004d5`, `2a22808` | rouge sans le correctif |
| AUD-6 | **Copier une méthode dont le nom compte 120 signes** donne un nom de 128 signes (« (copie) » ajouté sans rogner) : le brouillon ne s’enregistre plus (`library.ts` `copyName`). | `tests/integration/aud-1-copie-nom-long.test.ts` | `aa381fa`, `6d06b69` | rouge sans le correctif |
| AUD-7 | **Notes de l’insertion d’éléments de pack** (`core/packs/insert.ts`, montrées à l’écran) : « champ » suivi de « (s) », « reste » suivi de « (nt) » dans « dans sa section », « États ajoutés » (ce sont des statuts). | `tests/unit/aud-1-mots-packs.test.ts` ; deux essais existants lisaient l’ancien texte et sont mis au texte neuf, rien d’autre n’y change : `tests/unit/packs.test.ts:204` (« reste ») et `tests/e2e/packs.spec.ts:178` (« 3 champs ») (**changement annoncé**) | `8355b05`, `0a7f6e8` | rouge sans le correctif |
| AUD-8 | **La fenêtre « Retirer l’étape » ne cite ni les documents ni les réunions attendus de l’étape** : elle disait « citée par 1 point de validation, 2 types… » sans eux, et le retrait laissait 4 à 6 problèmes bloquants (« rattaché à une étape absente de la méthode »). Constaté sur les 8 méthodes à documents. Corrigé : la phrase et la liste de la fenêtre les citent. Le retrait lui-même ne les détache pas : voir la Demande D4. | `tests/unit-web/aud-1-retrait-etape.test.ts` | `932dae5`, `5115358` | rouge sans le correctif |
| (essais seuls) | Trous constatés par mutation du service des méthodes : retirer la garde « import d’une version déjà là, contenu différent » et la garde « restauration à une autre version que celle annoncée » laissait tout vert dans les essais de ce domaine. | `tests/integration/aud-1-garde-methodes.test.ts` (4 essais) | `7ca2f00` | 2 mutations tuées (import, restauration) ; 2 survivantes **équivalentes** (archiver une version publiée, créer un brouillon à un numéro pris : un autre garde — déclencheur de la base, clé primaire — donne le même refus ; l’essai reste, il fixe le comportement) |

## Passes de recherche (angles)

- **Lecture du code** : service des méthodes (`methods.ts`, 991 lignes), export, aperçu et import d’un fichier de méthode, signature, noyau d’édition (`editing.ts`, `wizard-model.ts`, `pack-import.ts`, `versions.ts`, `diff.ts`, `library.ts`), dialogues d’archivage, d’export et d’import. Trouvé : AUD-2, 3, 4, 6, 8.
- **Mots à l’écran par balayage** (apostrophe droite, anglais, clé technique, « Phase », « dérogation », pluriel entre parenthèses) : phrases des problèmes et de la simulation sur 5 000 méthodes mutées (aucun mot interdit, hors « Phase » que la mutation avait écrit elle-même) ; sources du Studio, de `core/packs`, de `backend/modules/studio|packs`. Trouvé : AUD-1, 7. Apostrophes droites et « dérogation » : rien.
- **Mutations** du service des méthodes (16 gardes) : trous d’essais, voir ligne « essais seuls » (les 12 autres sont tuées par les essais existants).
- **Balayages aléatoires** (aucun défaut de code, dits ici pour ne pas être refaits) : (a) 12 000 méthodes mutées (valeur vide, très longue, nulle, tableau vidé, élément copié) passées dans validation, simulation, comparaison, essai par scénarios, éléments de départ : 5 128 valides, 0 plantage ; (b) 3 000 réponses de l’assistant 7 pages : seul AUD-4 ; (c) 60 enchaînements d’éditions par méthode (étape, type, champ, statut, document, réunion, point, règle, catégorie) lus par le contrat : seuls les noms de plus de 120 signes de nouveaux types, champs et statuts, **déjà bornés à 120 par les champs de l’écran** (pas un défaut) ; (d) export puis relecture d’un fichier de méthode avec accents, émojis, « \u0000 », guillemets : 93 méthodes, empreinte identique.
- **e2e** : voir « Résultats ».
- **Arrêt** : les deux dernières passes (balayage d’éditions (c) et aller-retour d’un fichier (d), après AUD-8) n’ont rien trouvé de nouveau. **Limite dite** : ce sont des balayages sur des fonctions pures et sur le service ; l’écran n’a pas été joué par une personne, seulement par les parcours e2e existants.

## Demandes (jamais corrigées ici)

- **D1 — « Clé » ou « nom court » ?** Le glossaire (`GLOSSAIRE_METHODES.md`) dit « nom court » pour la clé technique, et la galerie, la création et les refus d’archivage le disent. Mais la fenêtre d’import (`PackDialogs.tsx` : « Clé », « Importer sous la nouvelle clé », « Importer sous la clé », « Clé invalide… »), l’éditeur (`DraftEditor.tsx:753`), la visionneuse des statuts (`WorkflowsEditor.tsx:368`, colonne « Clé »), la bibliothèque (`LibraryDialog.tsx` « Clé déjà utilisée… ») écrivent « clé ». Décision de mot du propriétaire ou d’ORCH ; non corrigé (plusieurs fichiers, plusieurs essais, choix de mot).
- **D2 — « état » ou « statut » ?** SM-27 fixe « Statut » pour les états d’une carte, mais le Studio dit encore « état » en minuscules dans l’éditeur de statuts et la visionneuse (`WorkflowsEditor.tsx:390, 399, 430, 438–458, 500`, `MethodViewer.tsx:137–147`, `SimulationPanel.tsx:21, 39`, « Tout état », « état initial », « Aucun état final », « Ajouter un état »). La garde de SM-27 ne lit que « État » avec majuscule. Choix de mot à trancher.
- **D3 — Pluriel entre parenthèses (« formulaire » suivi de « (s) ») dans `src/renderer/features/packs/LibraryPage.tsx:484`** (hors de mes fichiers : écran de la bibliothèque d’éléments ; d’autres écrans du produit écrivent aussi « projet », « modèle », « élément » suivis de « (s) » : `ExtensionsPage.tsx`, `InstallDialog.tsx`, `CodePanel.tsx`, `BaselinesTab.tsx`, `RecordingsPage.tsx`, `AssistantsTab.tsx`, services de réunions et de documents). Correctif proposé : `plural(n, 'formulaire', 'formulaires')`. Aux responsables de ces écrans.
- **D4 — Retirer une étape laisse ses documents et réunions attendus sans étape.** AUD-8 dit désormais la conséquence avant le retrait, mais ne choisit pas ce qu’ils deviennent (les retirer, les rattacher à la clôture, ou les laisser en problème bloquant comme aujourd’hui). Décision métier.
- **D5 — Un nom vide ou trop long refusé par le schéma de l’API dit « Paramètres invalides. »** (`methods.createDraft` avec `name` blanc ou de plus de 120 signes ; `methods.publish` avec une note blanche ; `methods.deprecate` avec un motif blanc), détail en anglais. Les écrans du Studio bornent ou désactivent ces gestes (aucun défaut visible sauf AUD-5, corrigé), mais le refus du serveur reste vague. Le schéma est dans `src/core/contracts/**` (non touché) ; déjà noté au point (a) de D-60 (13).
- **D6 — Colonne « Clé » et message de la fenêtre d’import pour un fichier mal formé** : « Le pack de méthode est mal formé. » est suivi de messages de la bibliothèque de schémas en anglais (`parsePack`, `MethodPackSchema` : `Invalid input: expected string, received undefined`). Seul un fichier retouché à la main ou d’un autre programme y mène (un fichier abîmé passe par la phrase du code de contrôle). `translateDetails` de `core/studio/issue-text.ts` existe pour l’éditeur ; l’appliquer dans `PackDialogs.tsx` (`toApiError`) serait un correctif d’une ligne, **non fait faute d’essai e2e de cet écran avec un fichier mal formé** (à faire par la même session au prochain tour).

## Résultats (exécutés)

- `npm run typecheck` : 0 erreur (au dernier commit). `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- **vitest complet** (`npx vitest run`, tête `0a7f6e8`, avant AUD-8 et la fiche) : 1 413 fichiers réussis, 6 en échec, 3 ignorés ; **15 423 essais réussis, 19 en échec, 147 ignorés, 1 échec attendu**. Les 19 échecs sont **tous les échecs connus du conteneur** : `documents-one` (4), `formats-pieces` (1 d’intégration et 1 unitaire), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2) — fichier `project-os-one.wasm` absent du conteneur. Aucun autre échec. Après AUD-8 : les 9 fichiers `aud-1-*`, `sm09-etapes`, `sm09-frise`, `sm13-edition-garde-v2`, `packs`, `e-methode-mots` relancés ensemble : 14 fichiers, 224 essais, 0 échec.
- **e2e complet** (`node scripts/run-e2e.mjs`, build de `0a7f6e8`, 40,8 minutes) : **558 réussis, 7 ignorés, 2 échecs, 1 « n’a pas tourné »** (l’outil ne dit pas lequel). Les deux échecs sont des **connus** : `documents-one` (conteneur) et `f1b-signature-fichier` (focus, instable connu). Les 107 parcours du Studio (`sm*`, `stu-*`, `studio*`, `e-methode-*`, `packs`) avaient été joués avant, sur la tête de départ plus AUD-1 à AUD-3 : 107 réussis, 0 échec. Après AUD-8 (build refait) : `sm09-frise-etapes`, `sm13-methode-v2`, `packs`, `sm11-versions` relancés : 15 réussis.
- Ce que cela ne prouve pas : **rien n’a été vu par une personne, rien n’a été essayé sous Windows** ; l’écran n’est joué que par les parcours e2e existants (Electron réel sous serveur X virtuel). Les correctifs d’écran (AUD-1, AUD-5, AUD-8) ont des essais de rendu statique et de source, pas un parcours e2e neuf : le retrait d’une étape qui porte des documents n’est pas rejoué à l’écran par un essai e2e.

## Restitution

- **Statut** : lot AUD-1 rendu, pas « terminé » au sens de CLAUDE.md (pas d’essai humain ni sous Windows).
- **UC couverts** : UC-07 à UC-13 (éditeur, essai, publication, versions, fichier de méthode), UC-42 (insertion d’éléments d’un pack), assistant « Créer ma méthode ». Aucun UC nouveau.
- **Fichiers modifiés (source)** : `src/renderer/features/studio/{ModulesEditor,MethodViewer,ArchiveDialogs,DraftEditor,step-messages}.ts(x)`, `src/core/studio/{pack-import,editing,deliverable-editing,meeting-editing,rule-editing,library}.ts`, `src/core/packs/insert.ts`. **Essais existants changés (trois lignes, annoncés)** : `tests/unit/sm13-edition-garde-v2.test.ts` (identifiants d’étape copiée), `tests/unit/packs.test.ts:204`, `tests/e2e/packs.spec.ts:178`. Aucun essai supprimé ni affaibli ; aucun contrat, aucune migration, aucune méthode fournie touchés.
- **Défauts corrigés** : AUD-1 à AUD-8 (tableau ci-dessus), huit commits de correctif, huit d’essai rouge, un d’essais de gardes, un de fiche.
- **Demandes ouvertes** : D1 à D6 (ci-dessus).
- **Hypothèses et limites** : AUD-3 change le texte d’une limite connue de SM-13 (le doublon d’identifiants était écrit « à vérifier » dans la fiche) : correctif dit et essai mis à jour ; si le propriétaire tenait ce comportement pour voulu, le retour est un commit à annuler. AUD-8 ne règle que le dire, pas le devenir des documents (D4).
