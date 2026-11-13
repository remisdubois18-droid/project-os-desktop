# AUD-8 — Audit avant diffusion : coque et interface commune

**Statut :** terminé sur la branche (Linux seulement ; rien vu par une personne, rien sous Windows). **Décision :** D-216. **Branche :** `claude/aud-8-interface` (depuis la tête `1404b236`).

## Étape 0 — Périmètre

Fichiers que ce lot peut corriger : `src/renderer/shell/**`, `src/renderer/components/**` (hors `permissions.ts` et
`pilot-rights.tsx`), `src/renderer/App.tsx`, `main.tsx`, `public.tsx`, `index.html`, `public.html`, `styles.css`,
`src/renderer/api/**`, `features/registry.ts`, `features/types.ts`, `src/backend/modules/ui/**`, `src/core/ui/**`,
`src/renderer/features/packs/**`, `src/core/journal/**`, essais `tests/**/aud-8-*`.

Hors périmètre : grille des droits, équipe complète (SD), connecteurs par familles (CF) — en pause (propriétaire, 2026-11-12) ;
méthodes fournies figées ; fichiers des autres lots AUD (un défaut chez eux = Demande).

## Parcours à éprouver

1. Accueil et ouverture d’un espace (écran d’accueil, ouverture, reprise d’un verrou).
2. Navigation et menus (personnaliser, modèle de menu d’équipe).
3. Tableau de bord personnel (ordre, masquage, mise à jour de méthode).
4. Composants communs (champs, choix d’une personne, menus, messages éphémères, garde de sortie sans enregistrer,
   visionneuse, export du projet, restaurer depuis la fiche).
5. Bibliothèque des méthodes.
6. Libellés du Journal.
7. Clavier seul (Tab, Entrée, Échap, focus visible et rendu), petite fenêtre 1366 × 768 sans défilement horizontal,
   textes d’erreur communs.

## Angles (D-216)

(1) lecture du code et cas limites (vide, très long, accents, doublons, suppression puis annulation, projet clos ou
archivé, compte en lecture, coffre verrouillé, espace rouvert, relance) ; (2) essais existants et mutations ;
(3) parcours à l’écran en e2e (Electron réel) ; (4) incohérences de mots, erreurs muettes, refus seulement à l’écran,
données perdues. Arrêt : deux passes de suite sans nouveauté.

## Journal

Un défaut par ligne. Méthode de chaque ligne : essai rouge commité d’abord (constaté pour la bonne raison), correctif minimal,
essai vert, mutation constatée (correctif retiré : rouge), `npm run typecheck` à 0, commit, push.

| N° | Défaut (preuve) | Essai | Correctif | Mutation |
|----|-----------------|-------|-----------|----------|
| AUD-8-1 | La liste des packs écrit « formulaire(s) » et « modèle(s) » (relevé du source, `LibraryPage.tsx`) | `tests/unit-web/aud-8-mots.test.ts` (relève tout « (s) » collé à un mot du domaine) | `plural` pour les deux comptes | `LibraryPage.tsx` rétabli : rouge |
| AUD-8-2 | Le Journal affiche le code « communications.created » / « communications.updated » : le module n’avait pas de libellé (`MODULE_ACTION_LABELS`) | `tests/unit-web/aud-8-journal-actions.test.ts` (toute action « module.verbe » écrite par un module a un libellé) | `communications: 'Communication'` | libellé retiré : rouge |
| AUD-8-3 | « Personnaliser le menu » : un groupe sans nom donne le toast « Impossible de modifier votre menu — Paramètres invalides. » sans dire quoi (constaté à l’écran, Electron) | `tests/e2e/aud-8-menu-groupe-vide.spec.ts` | phrase « Donnez un nom à ce groupe. » à côté du champ, focus dessus, rien d’envoyé (`MenuCustomizer.tsx`) | `MenuCustomizer.tsx` rétabli : rouge |
| AUD-8-4 | Tout refus de validation du serveur arrive à l’écran en anglais (« Too small: expected string to have >=1 characters ») dans `ErrorBanner` et sous les champs ; constaté par appel direct de `ui.setPreferences` et `projects.create` | `tests/unit-web/aud-8-issues-fr.test.ts` (messages réels de la version de zod du dépôt) | `src/renderer/api/issue-text.ts`, appliqué par `ApiError.issues` ; un message déjà français reste tel quel | `client.ts` rétabli : 2 essais rouges |
| AUD-8-5 | « Toutes les rubriques » : la recherche « reunions » ne trouve pas « Réunions » (accents, casse) | `tests/e2e/aud-8-rubriques-accents.spec.ts` | `foldText` (règle commune du noyau) | `AllSectionsPage.tsx` rétabli : rouge |
| AUD-8-6 | Accueil : un dossier saisi sans chemin complet (« Mon espace ») crée l’espace dans le dossier de travail de l’application (constaté : dossier créé à la racine du dépôt) ; à l’ouverture, message trompeur « Ce dossier ne contient pas d’espace » | `tests/e2e/aud-8-accueil-chemin-relatif.spec.ts` | refus à l’écran avec « Indiquez le chemin complet du dossier… » (`Welcome.tsx`) ; le refus au serveur est une Demande (D-1) | `Welcome.tsx` rétabli : rouge |
| AUD-8-7 | « Personnaliser le menu » se ferme sans rien demander (Échap, « Annuler », la croix, le fond) alors que des groupes sont renommés ou déplacés : la saisie est perdue (constaté à l’écran) | `tests/e2e/aud-8-menu-garde-sortie.spec.ts` (clavier compris : Échap, focus sur « Continuer la saisie », rendu du focus) | `ConfirmClose` (composant commun, inchangé) : « Continuer la saisie », « Abandonner les modifications », « Enregistrer et fermer » ; sans modification, fermeture immédiate | `MenuCustomizer.tsx` rétabli : rouge |

### Trous d’essais relevés par mutation (aucun défaut du produit)

Chaque mutation a été faite à la main sur le source puis défaite ; seules celles que les essais existants **n’ont pas vues** ont reçu un essai neuf (les essais existants n’ont été ni modifiés ni affaiblis). 25 mutations tentées (une sans effet, une interrompue) : 23 jouées jusqu’au verdict, dont 16 vues par un essai existant et 7 non vues ou sans essai.

| Mutation qui passait | Essai neuf | Mutation rejouée |
|----------------------|------------|------------------|
| `applyOverlay` : liste des encarts connus vide → tout « nouveau » | `tests/unit/aud-8-trous.test.ts` | rouge |
| `existedBeforeModule` : borne de 60 s comprise | idem | rouge |
| `exportResultView` : genre à zéro non emporté | idem | rouge |
| `boundedCounts` : plafond retiré | idem | rouge |
| `joinPath` (aucun essai) | `tests/unit-web/aud-8-client.test.ts` | rouge (2 mutations) |
| `lentRefusalOf` : genre de prêt inconnu accepté | idem | rouge |
| `accountOfStatus` : `undefined` au lieu de `null` | idem | rouge |

## Demandes

Chaque Demande vise des fichiers d’un autre lot AUD ; rien n’y a été corrigé.

- **D-1 (AUD-5, plateforme — `src/backend/workspace/manager.ts`, `create`)** : le serveur accepte un dossier relatif (`resolve` le lit depuis le
  dossier de travail du processus). Preuve : appel `workspace.create` avec `directory: 'relatif/x'` crée `./relatif/x`. Correctif proposé :
  refuser avec `VALIDATION` et « Indiquez le chemin complet du dossier » quand `isAbsolute` est faux (l’écran le fait déjà, AUD-8-6). **Sort (2026-11-13) : traitée par V2-4 (élément 9, `create`, `open` et `openWorkspace` refusent un dossier relatif).**
- **D-2 (AUD-5, `src/backend/modules/backup/audit.ts:528`)** : la ligne d’intégrité du Journal écrit « N événement(s) ». Correctif : `plural`. **Sort : déjà corrigée (`plural`, depuis AUD-5 ; V2-4, élément 10, a épinglé le rendu exact).**
- **D-3 (AUD-5, `src/renderer/features/extensions/InstallDialog.tsx:80,229`, `CodePanel.tsx:487`, `labels.ts:33`)** : « formulaire(s) », « modèle(s) »,
  « ajout(s) », « appliquée(s) », « méthode(s) », « pack(s) ». Preuve : `tests/e2e/extensions.spec.ts:146` attend d’ailleurs « 1 méthode(s), 1 modèle(s) » (essai à adapter avec le correctif). **Sort : « formulaire(s) », « modèle(s) », « ajout(s) », « méthode(s) », « pack(s) » corrigés par AUD-5 (`plural`) ; V2-5 (élément 2) les a jugés non reproduits. Relevé de nouveau le 2026-11-13 : « accepté(s), refusé(s) » restait à l’écran (`CodePanel.tsx`, la recherche de V2-5 ratait les lettres accentuées) ; corrigé par ORCH à la revue de V2-5 (« N appels acceptés, M refusés »).**
- **D-4 (AUD-4, `src/backend/modules/connectors/service.ts:693,703,704,1738`, `caldav.ts:239`, `SyncPanel.tsx:225`)** : « événement(s) », « ligne(s) », « changement(s) ». **Sort : traitée (connecteurs par AUD-4 ; `SyncPanel.tsx` par AUD-7.7) ; V2-3 (élément 9) : non reproduite.**
- **D-5 (AUD-3, `features/providers/*` : `ProjectAssistantPanel.tsx:85`, `AdminAssistantPanel.tsx:74`, `AssistantsTab.tsx:140,404`) et `features/recordings/RecordingsPage.tsx:98`** : « élément(s) », « alerte(s) », « proposition(s) », « jour(s) ». **Sort : non reproduite par V2-5 (élément 3) : déjà accordée.**
- **D-6 (AUD-5, page « Membres et rôles »)** : le texte « sauf dérogation du poste, tracée » (mot « dérogation » à l’écran, relevé à la sonde de la rubrique). **Sort : traitée par V2-5 (élément 4) : le texte dit « sauf exception justifiée du poste, tracée ».**
- **D-7 (AUD-5, `backup/audit.ts` `ENTITY_KIND_LABELS`)** : les genres `checklist` et `mail_account` n’ont de libellé ni côté serveur ni dans `JournalPage.tsx` : le filtre « Type d’élément » du Journal les montrerait sous leur code (preuve par lecture du source ; non reproduit à l’écran). **Sort : traitée par V2-6 (élément 2) pour le filtre « Type d’élément » du Journal ; reste ouverte pour `ENTITY_KIND_LABELS` de `backup/audit.ts`, qui ne porte ni `checklist` ni `mail_account` et sert à l’export CSV.**

- **D-8 (propriétaire, point ouvert)** : doublons de modèles d’équipe. Deux modèles d’équipe publiés sous le même nom s’affichent sous deux boutons identiques dans « Partir d’un modèle » ; aucun écran ne retire un modèle publié (`ui.retireTeamTemplate` n’est appelé par aucun écran). Décision à prendre : refuser le doublon de nom à la publication ? offrir « Retirer » ? (aucune fonction neuve n’est ajoutée par ce lot). **Sort : décision au propriétaire, `docs/DECISIONS_OUVERTES_PROPRIETAIRE.md` (ajouts de l’audit, ligne 7).**
- **D-9 (propriétaire, point ouvert)** : la fermeture de la fenêtre n’est gardée que pour le brouillon du Studio (`registerClosePresenter`, seul appelant : `DraftEditor.tsx`). Une saisie non enregistrée d’une fiche, de l’assistant de nouveau projet ou de « Personnaliser le menu » est perdue si la fenêtre est fermée (le garde de navigation interne, lui, existe : `useDirtyGuard`). Décision : étendre la garde de fermeture à `dirtyGuards()` (fichiers : `leave-guard.ts`, `WorkspaceLayout.tsx`) — fonction neuve, donc non faite ici. **Sort : traitée par V2-6 (élément 5, décision d’ORCH : un défaut) ; la fermeture de la fenêtre avec une saisie non enregistrée n’a pas été essayée sous Windows.**
- **D-10 (AUD-5, pages « Membres et rôles », « Point de synchronisation », « Journal »)** : « 465 accordée(s) », « 0 synchronisée(s), 0 refusée(s) », « 17 événement(s) » (relevé de la sonde à l’écran en espace d’équipe, 1366 × 768 ; aucun défilement horizontal, aucun focus sans indicateur dans toutes les rubriques). **Sort : « Journal » : traitée (V2-4, élément 10) ; « Point de synchronisation » : traitée (AUD-7.7) ; « Membres et rôles » : reste, `PermissionsTable.tsx:58-59` (Demande D-10 de V2-5, grille des droits).**
- **D-11 (AUD-3 / AUD-2, `features/my-work/MyWorkPage.tsx`, `features/projects/CockpitView.tsx`)** : à l’enregistrement, « Personnaliser cette page » et « Personnaliser le tableau de bord » ne gardent que les encarts que l’application connaît (les encarts inconnus, que `layout.ts` promet de conserver, sont perdus ; les encarts « retirés » d’une version de méthode aussi). Proposé : conserver les clés inconnues à l’enregistrement. Sans conséquence aujourd’hui (aucun encart inconnu n’existe) ; à traiter avec les extensions. **Sort : traitée par V2-6 (élément 4) pour « Personnaliser cette page » (Mon travail) ; reste ouverte pour `CockpitView.tsx` (Demande R-2 de V2-6).**

## Restitution

**Lot** : AUD-8, coque et interface commune. **UC touchés** : UC-02 (ouverture d’un espace), UC-37 (Journal), UC-15 (tableau de bord personnel, lecture), UC-08 (packs, mots) — aucun UC n’est dit « clos » par un audit.

**Décision confirmée** (D-216) : audit avant diffusion, défauts réels seulement. **Résultats vérifiés** ci-dessous, sur la tête de branche, Linux, conteneur du lot. **Hypothèses / propositions** : les Demandes. **Points ouverts** : D-8, D-9, D-11. (2026-11-13 : D-9 traité par V2-6, D-11 traité sauf `CockpitView.tsx` ; reste D-8, décision du propriétaire.)

### Défauts corrigés (7) — un commit chacun, essai rouge commité avant le correctif, mutation constatée

AUD-8-1 packs « formulaire(s) / modèle(s) » · AUD-8-2 Journal « communications.created » · AUD-8-3 groupe de menu sans nom · AUD-8-4 messages de validation en anglais · AUD-8-5 recherche des rubriques sensible aux accents · AUD-8-6 dossier sans chemin complet à l’accueil · AUD-8-7 « Personnaliser le menu » sans garde de sortie.

### Fichiers modifiés

`src/renderer/features/packs/LibraryPage.tsx`, `src/core/journal/action-labels.ts`, `src/renderer/shell/menu/MenuCustomizer.tsx` (défauts 3 et 7), `src/renderer/api/issue-text.ts` (neuf) et `src/renderer/api/client.ts`, `src/renderer/shell/menu/AllSectionsPage.tsx`, `src/renderer/shell/Welcome.tsx` ; essais neufs : `tests/unit-web/aud-8-mots.test.ts`, `aud-8-journal-actions.test.ts`, `aud-8-issues-fr.test.ts`, `aud-8-client.test.ts`, `tests/unit/aud-8-trous.test.ts`, `tests/e2e/aud-8-menu-groupe-vide.spec.ts`, `aud-8-menu-garde-sortie.spec.ts`, `aud-8-rubriques-accents.spec.ts`, `aud-8-accueil-chemin-relatif.spec.ts`. Aucun contrat (`src/core/contracts/**`), aucune migration, aucun fichier d’un autre lot, rien de la grille des droits, de SD ni de CF.

### Vérifications exécutées

- `npm run typecheck` : 0 erreur. `npm run lint:boundaries` : conformes. `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- `npx vitest run` (tête finale) : **15 419 réussis, 19 échecs, 147 ignorés, 1 échec attendu** (1 419 fichiers, 6 en échec). Les 19 échecs sont tous des échecs connus du conteneur : `formats-matrix` (1), `formats-pieces` (unit 1, integration 1), `documents-one` (4), `one-wasm-component` (10), `one-wasm-parity` (2). Aucun autre.
- `node scripts/run-e2e.mjs` (build de la tête finale) : **564 réussis, 7 ignorés, 1 échec** : `documents-one.spec.ts:18` (échec connu du conteneur). Aucun échec instable relevé (`f1b-signature-fichier` et `t6-inserer-colonne` ont réussi dans ce passage). Les e2e qui emploient les composants communs touchés (menu, `Modal`/`ConfirmClose`, `ErrorBanner`) ont été relancés avant chaque push : `a1-menu-simple`, `ux-personnalisation`, `workspace-lock`, `documents-dossier-accueil`.
- Un commit intermédiaire (`a67d44a`, essai des trous) a été poussé avec un essai placé au mauvais endroit (typecheck web en échec) ; le commit suivant (`c1bcd56`) le corrige. La tête est à 0 erreur.

### Passes de recherche

1. Lecture du code des parcours (accueil, reprise de verrou, ouverture, menu, personnalisation, modèles, surcouche du tableau de bord, composants communs, visionneuse, export, restaurer, packs, libellés du Journal). 2. Mutations sur 25 points des fonctions pures et du module `ui` (trous : tableau ci-dessus). 3. Parcours à l’écran en Electron réel : sonde de toutes les rubriques à 1366 × 768 en espace individuel et en espace d’équipe (débordement horizontal, mots interdits, indicateur de focus de 20 contrôles par page), fenêtres de 1366 × 768, 1024 × 640 et 800 × 600 pour l’accueil, « Personnaliser le menu », « Votre nom », « Toutes les rubriques », « Packs d’éléments » et « Créer un pack » : **aucun** défilement horizontal, aucun contrôle hors de la fenêtre, aucun contrôle sans indicateur de focus. 4. Mots : « (s) », « Phase », « dérogation », apostrophe droite, anglais, clés techniques, `undefined`, « Invalid Date » dans tout le domaine. Après le dernier correctif (AUD-8-7), la sonde de fenêtres (3 tailles) et la sonde de toutes les rubriques en espace d’équipe (débordement, mots, focus) n’ont rien trouvé de neuf dans le domaine (les mots à corriger relevés appartiennent aux autres lots : D-3 à D-6, D-10) ; la passe de lecture des packs, du client d’API et du registre des rubriques (clés uniques, ordre) non plus.

### Limites

- Rien n’a été vu par une personne ; rien n’a été essayé sous Windows. Le refus d’un dossier relatif (AUD-8-6) reconnaît « C:\ », « \\ » et « / » ; un chemin Windows écrit avec des barres obliques « C:/ » est accepté.
- La liste de mutations n’est pas exhaustive (25 points). La sonde de focus parcourt 20 contrôles par écran, pas tous.
- Les e2e du domaine ne couvrent toujours pas : la reprise de verrou par un second poste réel, le choix d’un modèle d’équipe publié (aucun écran ne le retire : D-8), et la fermeture de la fenêtre avec une saisie non enregistrée hors Studio (D-9).
- `ErrorBanner` et les champs montrent maintenant des messages de validation français génériques (« Ce champ ne peut pas rester vide. ») sans nommer le champ : le champ désigné par le chemin porte le message quand l’écran appelant le relie (fiche, projet) ; pour un écran qui n’affiche que la liste, la phrase ne dit pas de quel champ il s’agit. Une phrase par champ est une décision de formulation, non prise ici.

### Décisions encore ouvertes

D-8 (doublons et retrait des modèles d’équipe), D-9 (fermeture de la fenêtre), D-11 (clés inconnues conservées à l’enregistrement) (2026-11-13 : seule D-8 reste une décision du propriétaire ; D-9 et D-11 : voir leur sort ci-dessus) ; Demandes D-1 à D-7 et D-10 à transmettre aux lots AUD-3, AUD-4 et AUD-5.
