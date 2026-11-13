# W3-4 — Audit avant diffusion, vague 3 : résilience (sauvegarde, restauration, relance, incidents)

**Statut** : actif (lancé le 2026-11-13, décision D-220, tête extraite `96d9dddb` = `claude/scr-integration`). **Branche** : `claude/w3-4-resilience`.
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

_Aucune pour le moment._

## Restitution

_À écrire en fin de lot._
