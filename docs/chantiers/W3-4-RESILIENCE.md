# W3-4 — Audit avant diffusion, vague 3 : résilience (sauvegarde, restauration, relance, incidents)

**Statut** : restitué (résultats exacts : voir Restitution) (lancé le 2026-11-13, décision D-220, tête extraite `96d9dddb` = `claude/scr-integration`). **Branche** : `claude/w3-4-resilience`.
**Responsable** : une seule session (cette fiche). Aucun UC neuf : parcours transversal, essais rouges puis correctifs minimaux.
Repère : parcours 4 de `docs/STATUS.md` ; guide `docs/guide/02-espace-sauvegarde.md` et `16-partage-de-projet.md`.

## Étape 0 — parcours et écrans traversés

Vu par une personne non informaticienne (chef de projet), joué **par l’écran** sur l’application assemblée (Electron réel, `node scripts/build.mjs` puis
`node scripts/run-e2e.mjs`). L’API ne sert qu’à préparer un décor impossible à l’écran ; chaque emploi est dit dans l’essai et ici.

Essais durables (un fichier par moment du parcours, tous à moi) :

| Fichier | Parcours | Écrans |
|---|---|---|
| `tests/e2e/w3-4-a-sauvegarde-restauration.spec.ts` | Données, versions d’élément, relations, historique, document → sauvegarde chiffrée → vérification (bon, faux mot de passe, fichier étranger) → fermeture → installation propre (autre dossier, autres réglages) → restauration → tout retrouvé → relance | Accueil, Sauvegarde et restauration, Restaurer une sauvegarde, Projets, Journal, Documents |
| `tests/e2e/w3-4-b-incidents-espace.spec.ts` | Espace ouvert ailleurs (verrou), espace d’une version plus récente, fichier de l’espace en lecture seule, dossier des documents absent : message vrai, utile, rien de perdu | Accueil, Espaces récents, reprise du verrou |
| `tests/e2e/w3-4-c-coffre-programmee.spec.ts` | Coffre verrouillé puis déverrouillé (bannière, copie programmée), sauvegarde programmée, relance au milieu | Coffre des secrets, Sauvegarde et restauration (programmation) |
| `tests/e2e/w3-4-d-fichier-projet.spec.ts` | Export du projet, fichier du projet donné puis rendu, copie en lecture | Partage de projets, menu du tableau |

À chaque écran : mots (pas d’anglais, de clé technique, de « Phase » pour une étape, de « (s) », de « dérogation » ; apostrophe ’), messages d’erreur vrais et utiles,
clavier (Tab, Entrée, Échap, focus visible et rendu), fenêtre de 1366 × 768 sans défilement horizontal, relance au milieu du parcours.

Fichiers corrigeables (deux fichiers de `src` au plus par défaut) : `src/backend/modules/backup/**`, `src/backend/workspace/**`, `src/backend/app/**`,
`src/backend/modules/projectfile/**`, `src/renderer/features/{backup,sharing,vault}/**`. Hors périmètre : grille des droits, équipe complète (SD),
connecteurs par familles (CF), méthodes fournies figées, contrats `src/core/contracts/**` (sauf ajout indispensable annoncé), migrations.

Vérifications existantes déjà connues et rejouées à la base : `resilience.spec.ts` et `workspace-lock.spec.ts` réussis dans ce conteneur (Electron réel sous xvfb).

## Journal des défauts

Chaque ligne : preuve, essai rouge constaté pour la bonne raison (commité avant le correctif), correctif minimal, mutation (correctif retiré : rouge). `typecheck` à 0 à chaque commit.

| N° | Défaut (preuve) | Essai | Commit correctif | Mutation |
|----|-----------------|-------|------------------|----------|
| W3-1 | Journal : colonne « Élément » montrait `(depends_on)` pour un lien, l’identifiant (UUID) d’un document, `test.documents@1.0.0` pour une méthode (constaté à l’écran dans le Journal de l’espace restauré) | `tests/integration/w3-4-journal-sans-cle-technique.test.ts`, rouge `e8bce86` (3 essais) | voir commit « W3-1 » (`backup/audit.ts` seul ; 3 attentes de `audit.test.ts` mises au rendu exact : `(lien)`, `(dépendance)`) | correctif retiré : 3 rouges ; remis : 3 verts |
| W3-2 | Sauvegarde programmée, coffre verrouillé (et réglage sans coffre, sauvegarde de sécurité) : « déverrouillez-le (« Coffre et secrets ») » — cette rubrique n’existe pas, le menu dit « Coffre des secrets » (constaté à l’écran) | `tests/integration/w3-4-coffre-nom-de-la-rubrique.test.ts`, rouge `a842453` (3 essais) | `907fece` (`backup/schedule.ts`, `backup/index.ts` ; attente de `backup-schedule-run.test.ts` mise au rendu exact) | correctif retiré : 3 rouges ; remis : verts |
| W3-3 | Fenêtre « Déverrouiller le coffre » ouverte depuis la bannière : Échap la ferme mais le focus tombe sur la page (`BODY`), au lieu de revenir au bouton « Déverrouiller… » — l’attribut `autoFocus` du champ donne le focus avant que la fenêtre note son déclencheur | `tests/e2e/w3-4-c-coffre-programmee.spec.ts`, rouge `cef6073` (focus `BODY` constaté) | `96365e1` (`vault/VaultGate.tsx` seul : `data-autofocus`, que la fenêtre honore après avoir noté son déclencheur) | correctif retiré (construction sans lui) : rouge ; remis : vert (essai e2e du moment C complet) |
| W3-4 | Coffre verrouillé après relance, reprise d’un fichier du projet : « Déverrouiller le coffre » s’ouvre **derrière** « Reconnaître cette personne » (même niveau d’empilement, montée plus haut dans le document) : le champ du mot de passe est invisible, son bouton ne reçoit pas le clic, la fenêtre visible paraît figée (capture `w3-4-d-deverrouillage-par-dessus`) | `tests/e2e/w3-4-d-fichier-projet.spec.ts`, rouge `273ce19` (clic intercepté) | `a19b58d` (`components/ui.tsx` seul : niveau d’empilement de `Modal`) | correctif retiré : rouge constaté ; remis : vert (parcours D complet) |

## Demandes (non corrigées : plus de deux fichiers de `src`, décision métier, ou contrat)

- **D-1 Autres fenêtres avec `autoFocus` (à vérifier)** : le défaut W3-3 vient d’un `autoFocus` sur un champ d’une `Modal` (le focus est pris avant que la fenêtre note son déclencheur, donc Échap ne le rend pas). Le même motif existe dans d’autres écrans hors du parcours (`projects/NewProjectWizard.tsx:460`, `ChecklistPanel.tsx`, `NewBoardField.tsx`, `CardComments.tsx`, `KanbanColumnsPanel.tsx`) : certains sont dans une fenêtre, d’autres en ligne. **Non vérifié ici** (hors parcours, fichiers d’un autre domaine). Correctif proposé : un essai e2e par fenêtre (ouvrir, Échap, le focus revient au bouton), puis `data-autofocus` comme en W3-3.
- **D-2 Dossier des documents absent : aucun signe hors de la page « Dossier des documents »** : à l’ouverture de l’espace, rien ne prévient la personne (ni bandeau, ni message au tableau de bord) ; elle l’apprend à la première écriture de document ou en ouvrant la page du dossier. Le message de la page est vrai et utile, l’espace reste ouvert, rien n’est écrit dans l’espace. Un bandeau serait une fonction neuve : décision au propriétaire.
- **D-3 Détail de l’événement du Journal** : « Identifiant de l’élément : <UUID> · Événement <UUID> » reste affiché en bas du détail (`history/JournalPage.tsx:383`). C’est un détail technique volontaire (corrélation) ; à confirmer par le propriétaire pour une diffusion à des non informaticiens.
- **D-4 Même défaut de niveau d’empilement ailleurs ?** W3-4 corrige le niveau de toutes les fenêtres (`Modal`), mais les fenêtres qui ne passent pas par `Modal` (s’il en existe) ne sont pas couvertes. Non cherché.

## Restitution

**Ce qui a été joué** (essais e2e durables, application assemblée Electron réelle sous xvfb, par l’écran ; l’API sert seulement de décor ou de relecture, dit dans chaque essai) :

- `w3-4-a-sauvegarde-restauration.spec.ts` : projet et action modifiée à l’écran, relation, document à deux versions ; sauvegarde chiffrée (mot de passe court ou non confirmé refusé), vérification (mauvais mot de passe, fichier étranger, bon mot de passe) ; installation propre (autre profil, autre dossier) ; restauration ; données, relation, versions du document (intactes), historique retrouvés ; relance ; fenêtre 1366 × 768 sans défilement horizontal et mots contrôlés à chaque écran.
- `w3-4-a2-restauration-refus.spec.ts` : Échap rend le focus au bouton ; sauvegarde tronquée refusée en français ; dossier de destination non vide refusé, fichier présent intact ; rien créé.
- `w3-4-b-incidents-espace.spec.ts` : verrou d’un autre poste (reprise au clavier), espace d’une version plus récente (manifeste inchangé, espace listé, relance puis ouverture après remise), fichier de l’espace en lecture seule (`chattr +i`, valable en root), dossier des documents absent (message, rien écrit dans l’espace, retrouvé après remise) ; la donnée du projet est retrouvée après chaque incident.
- `w3-4-c-coffre-programmee.spec.ts` : coffre créé à l’écran, sauvegarde programmée réglée et jouée, coffre verrouillé (message vrai, bouton inactif, copies non déclarées illisibles, sauvegarde manuelle possible), relance coffre verrouillé, Échap, faux puis bon mot de passe, reprise de la programmation (second fichier).
- `w3-4-d-fichier-projet.spec.ts` : deux applications (Paul, Marie) : export du projet au clavier (avertissement lu avant, fichier existant jamais remplacé), projet donné jusqu’à une date (aperçu, confirmation du nom), relance de Paul, reprise par Marie, modification à l’écran, retour, copie en lecture seule, reprise du retour par Paul (modification retrouvée).
- Essais vitest neufs : `tests/integration/w3-4-journal-sans-cle-technique.test.ts`, `tests/integration/w3-4-coffre-nom-de-la-rubrique.test.ts`.

**Ce qui n’a pas été joué, et pourquoi** : Windows (clé USB, trousseau DPAPI, antivirus, chemins réseau) ; deux vrais ordinateurs ; une personne devant l’écran (aucun avis humain) ; un compte en lecture dans un espace d’équipe (grille des droits hors périmètre) ; sauvegarde d’une version plus récente du logiciel (non fabriquée) ; minuteur réel de la sauvegarde programmée (5 minutes, éprouvé en intégration à horloge injectée, passage forcé ici) ; coffre du trousseau du système (poste sans trousseau simulé par `PROJECT_OS_NO_KEYRING`, aiguillage de développement). Défauts d’autres domaines notés, non traités : voir Demandes.

**Défauts corrigés** : W3-1 à W3-4 (journal ci-dessus). Chaque essai rouge a été commité avant son correctif, chaque correctif tient dans un seul fichier de `src` (W3-2 : deux), `npm run typecheck` est à 0.

**Résultats exacts de fin de lot** (tête de la branche avant ce commit de fiche, conteneur Linux, sans Windows) :

- `npm run typecheck` : 0 erreur.
- `npx vitest run` (complet) : 1499 fichiers, **6 en échec**, 1490 réussis, 3 ignorés ; 15811 essais : **19 en échec**, 15644 réussis, 147 ignorés, 1 échec attendu. Les 6 fichiers en échec sont tous des échecs connus du conteneur (outils absents) : `tests/unit/formats-matrix.test.ts`, `tests/integration/documents-one.test.ts`, `tests/integration/formats-pieces.test.ts`, `tests/unit/formats-pieces.test.ts`, `tests/unit/one-wasm-component.test.ts`, `tests/unit/one-wasm-parity.test.ts`. Aucun essai de ce lot n’y figure.
- `node scripts/run-e2e.mjs` (complet, après `node scripts/build.mjs`) : **592 réussis, 1 en échec, 9 ignorés** (48,4 min). L’échec est `tests/e2e/documents-one.spec.ts` (ONE réel : le lecteur n’est pas disponible dans ce conteneur, échec connu). Les 5 essais e2e de ce lot (`w3-4-a`, `w3-4-a2`, `w3-4-b`, `w3-4-c`, `w3-4-d`) sont verts ; aucun des instables connus (`f1b-signature-fichier`, `t6-inserer-colonne`) n’a échoué dans ce passage.
- Essais vitest neufs du lot : 6 essais (journal : 3, rubrique du coffre : 3), verts ; mutation constatée pour chaque défaut (correctif retiré : rouge).

**Dit** : rien de ce lot n’a été vu par une personne ni sous Windows. Les messages jugés « vrais et utiles » l’ont été par lecture de l’écran dans l’essai, pas par un avis humain.
