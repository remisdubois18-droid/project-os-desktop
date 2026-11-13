# AUD-8 — Audit avant diffusion : coque et interface commune

**Statut :** actif. **Décision :** D-216. **Branche :** `claude/aud-8-interface` (depuis la tête `1404b236`).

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

## Demandes

Chaque Demande vise des fichiers d’un autre lot AUD ; rien n’y a été corrigé.

- **D-1 (AUD-5, plateforme — `src/backend/workspace/manager.ts`, `create`)** : le serveur accepte un dossier relatif (`resolve` le lit depuis le
  dossier de travail du processus). Preuve : appel `workspace.create` avec `directory: 'relatif/x'` crée `./relatif/x`. Correctif proposé :
  refuser avec `VALIDATION` et « Indiquez le chemin complet du dossier » quand `isAbsolute` est faux (l’écran le fait déjà, AUD-8-6).
- **D-2 (AUD-5, `src/backend/modules/backup/audit.ts:528`)** : la ligne d’intégrité du Journal écrit « N événement(s) ». Correctif : `plural`.
- **D-3 (AUD-5, `src/renderer/features/extensions/InstallDialog.tsx:80,229`, `CodePanel.tsx:487`, `labels.ts:33`)** : « formulaire(s) », « modèle(s) »,
  « ajout(s) », « appliquée(s) », « méthode(s) », « pack(s) ». Preuve : `tests/e2e/extensions.spec.ts:146` attend d’ailleurs « 1 méthode(s), 1 modèle(s) » (essai à adapter avec le correctif).
- **D-4 (AUD-4, `src/backend/modules/connectors/service.ts:693,703,704,1738`, `caldav.ts:239`, `SyncPanel.tsx:225`)** : « événement(s) », « ligne(s) », « changement(s) ».
- **D-5 (AUD-3, `features/providers/*` : `ProjectAssistantPanel.tsx:85`, `AdminAssistantPanel.tsx:74`, `AssistantsTab.tsx:140,404`) et `features/recordings/RecordingsPage.tsx:98`** : « élément(s) », « alerte(s) », « proposition(s) », « jour(s) ».
- **D-6 (AUD-5, page « Membres et rôles »)** : le texte « sauf dérogation du poste, tracée » (mot « dérogation » à l’écran, relevé à la sonde de la rubrique).
- **D-7 (AUD-5, `backup/audit.ts` `ENTITY_KIND_LABELS`)** : les genres `checklist` et `mail_account` n’ont de libellé ni côté serveur ni dans `JournalPage.tsx` : le filtre « Type d’élément » du Journal les montrerait sous leur code (preuve par lecture du source ; non reproduit à l’écran).

- **D-8 (propriétaire, point ouvert)** : doublons de modèles d’équipe. Deux modèles d’équipe publiés sous le même nom s’affichent sous deux boutons identiques dans « Partir d’un modèle » ; aucun écran ne retire un modèle publié (`ui.retireTeamTemplate` n’est appelé par aucun écran). Décision à prendre : refuser le doublon de nom à la publication ? offrir « Retirer » ? (aucune fonction neuve n’est ajoutée par ce lot).
- **D-9 (propriétaire, point ouvert)** : la fermeture de la fenêtre n’est gardée que pour le brouillon du Studio (`registerClosePresenter`, seul appelant : `DraftEditor.tsx`). Une saisie non enregistrée d’une fiche, de l’assistant de nouveau projet ou de « Personnaliser le menu » est perdue si la fenêtre est fermée (le garde de navigation interne, lui, existe : `useDirtyGuard`). Décision : étendre la garde de fermeture à `dirtyGuards()` (fichiers : `leave-guard.ts`, `WorkspaceLayout.tsx`) — fonction neuve, donc non faite ici.
- **D-10 (AUD-5, pages « Membres et rôles », « Point de synchronisation », « Journal »)** : « 465 accordée(s) », « 0 synchronisée(s), 0 refusée(s) », « 17 événement(s) » (relevé de la sonde à l’écran en espace d’équipe, 1366 × 768 ; aucun défilement horizontal, aucun focus sans indicateur dans toutes les rubriques).
- **D-11 (AUD-3 / AUD-2, `features/my-work/MyWorkPage.tsx`, `features/projects/CockpitView.tsx`)** : à l’enregistrement, « Personnaliser cette page » et « Personnaliser le tableau de bord » ne gardent que les encarts que l’application connaît (les encarts inconnus, que `layout.ts` promet de conserver, sont perdus ; les encarts « retirés » d’une version de méthode aussi). Proposé : conserver les clés inconnues à l’enregistrement. Sans conséquence aujourd’hui (aucun encart inconnu n’existe) ; à traiter avec les extensions.

## Restitution

(à compléter en fin de lot)
