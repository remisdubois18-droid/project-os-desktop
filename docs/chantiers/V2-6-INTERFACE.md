# V2-6 — Vague 2 de l’audit avant diffusion : interface commune

**Statut :** terminé sur la branche (Linux seulement). **Décision :** D-216. **Branche :** `claude/v2-6-interface` (depuis la tête `0f0f508`, `claude/orchestration-base`).

## Étape 0 — Liste reçue et fichiers attribués

Liste : (1) refus du schéma d’API en anglais ou sans détail (D-4 d’AUD-5, D5 et D6 d’AUD-1) ; (2) genres `checklist` et `mail_account` du filtre du Journal (D-7 d’AUD-8) ; (3) « (s) » dans le Journal (D-10) ; (4) « Personnaliser » qui perd les encarts inconnus (D-11) ; (5) fermeture de la fenêtre et saisies gardées par `dirtyGuards()` (D-9, décision d’ORCH : un défaut).

Fichiers attribués : `src/renderer/api/**`, `src/renderer/components/**` (hors `permissions.ts`, `pilot-rights.tsx`), `src/renderer/shell/**`, `src/backend/modules/ui/**`, `src/core/ui/**`, `src/core/journal/**`, `src/renderer/features/history/**`, `src/renderer/features/my-work/**`, et leurs essais. Interdits : grille des droits, SD, CF, méthodes fournies figées, fichiers des autres lots V2, contrats, migrations.

## Journal

| N° | Élément | Reproduit ? | Essai | Commits | Mutation |
|----|---------|-------------|-------|---------|----------|
| 1 | Refus du schéma d’API en anglais | **Non** : `ApiError.issues` traduit déjà au point commun (AUD-8-4, `api/issue-text.ts`) ; `ErrorBanner` et les champs l’emploient. Les refus réels du contrat (`methods.createDraft` nom blanc ou de 300 signes, `methods.publish`, `methods.deprecate`) sortent en français (« Ce champ ne peut pas rester vide. », « Au plus 120 caractères sont permis. », « Une information obligatoire est absente. »). Le fichier de méthode mal formé (D6) passe par les mêmes `issues` (tableau de chemins et de messages) | `tests/unit-web/v2-6-refus-schema.test.ts` (garde verte, schémas réels de `API_PARAM_SCHEMAS`) | `15f0c75` | sans objet (rien à corriger) |
| 2 | Genres `checklist`, `mail_account` du filtre « Type d’élément » | Oui (rendus sous leur code) | `tests/unit-web/v2-6-journal-genres.test.ts` (rouge `b33285a`, « checklist » reçu) | `ab9f86e` | entrée retirée : rouge |
| 3 | « (s) » dans le Journal | **Non dans mes fichiers** : `JournalPage.tsx` emploie `plural`. Les restes (« N événement(s) », « accordée(s) », « synchronisée(s) », « alerte(s) ») sont dans `src/backend/modules/backup/audit.ts` (Demande ci-dessous) | `tests/unit-web/v2-6-mots.test.ts` (garde sur `features/history`, `features/my-work`, `core/journal`) | `ef4c0d7` | sans objet |
| 4 | « Personnaliser cette page » (Mon travail) perd les encarts inconnus (et les options d’un encart connu) | Oui | `tests/unit-web/v2-6-personnaliser-encarts.test.ts` (rouge `8037789`) | `eee1a31` (`encartsToSave`) | conservation retirée : rouge |
| 4 bis | **Même défaut, passe de lecture** : « Personnaliser le menu » perd les rubriques inconnues d’un groupe à l’enregistrement | Oui | `tests/unit-web/v2-6-personnaliser-menu-inconnus.test.ts` (rouge `30ab939`) | `00e4fc3` (`layoutFromDraft`) | conservation retirée : rouge |
| 5 | Fermeture de la fenêtre : saisie gardée par `dirtyGuards()` perdue sans question | Oui | `tests/unit-web/v2-6-fermeture-fenetre.test.ts` (rouge `2d32d51`) ; e2e `tests/e2e/v2-6-fermeture-fenetre.spec.ts` (assistant « Nouveau projet » : rouge sans correctif, constaté après reconstruction) | `3599db2` (`leave-guard.ts`, `WorkspaceLayout.tsx` : `registerGeneralClosePresenter`, dialogue `ConfirmClose`) ; `875ca5f` (« Personnaliser le menu » déclare sa saisie par `useDirtyGuard` ; e2e rouge `19d06f2`) | branche `general` retirée : unitaire et e2e rouges |

Aucun changement du canal de fermeture de `src/main/**` (réponse booléenne existante, inchangée). Aucun texte d’écran existant changé (libellés ajoutés seulement) : aucun essai existant à adapter.

Comportement de l’élément 5 : le dialogue général n’entre en jeu que si un formulaire est déclaré (sans formulaire : réponse immédiate, ni focus ni blur, comme avant) ; l’écran propre (brouillon du Studio) garde la priorité ; « Enregistrer et fermer » n’est proposé que si **chaque** saisie modifiée sait s’enregistrer (`DirtyGuard.save`), sinon « Continuer la saisie » et « Abandonner les modifications » seulement.

## Demandes

- **R-1 (V2-4/V2-5, `src/backend/modules/backup/audit.ts`, ligne d’intégrité et `:847`)** : « N événement(s) », « alerte(s) » : `plural`. (D-2 et D-10 d’AUD-8 ; les pages « Membres et rôles » et « Point de synchronisation » : « accordée(s) », « synchronisée(s) », « refusée(s) » dans leurs lots.)
- **R-2 (V2-2, `src/renderer/features/projects/CockpitView.tsx`, `build()` de « Personnaliser le tableau de bord »)** : même défaut que l’élément 4 : `order` et `hidden` ne gardent que les encarts connus. Correctif proposé : à l’enregistrement, rattacher à `order` les clés de l’ancienne surcouche absentes de `cards` (et celles de `hidden`), comme `encartsToSave`.
- **R-3 (V2-2, `features/projects/history-text.ts`)** : table de libellés de genres propre à l’historique d’un projet ; `checklist` et `mail_account` y sont à vérifier de la même façon que l’élément 2.
- **R-4 (précision)** : les messages de validation sont français mais génériques (« Au plus 120 caractères sont permis. ») sans nommer le champ quand l’écran n’affiche que la liste (limite déjà notée par AUD-8). Nommer le champ est une décision de formulation : non faite.
- **R-5 (documents, pour ORCH ; repris le 2026-11-13 : `AUD-8-INTERFACE.md`, `AUD-1-STUDIO.md`, `AUD-5-PLATEFORME.md`, `docs/guide/03-methodes-studio.md` (paragraphe de la fermeture de la fenêtre) et la ligne H10.8 de `docs/VERIFICATION_WINDOWS.md`, non essayée sous Windows)** : `docs/chantiers/AUD-8-INTERFACE.md` (D-7, D-9, D-11 : points ouverts devenus traités ici, sauf R-2), `AUD-1-STUDIO.md` (D5, D6), `AUD-5-PLATEFORME.md` (D-4) : statuts à reprendre ; non touchés.

## Limites

Rien n’a été vu par une personne ; rien n’a été essayé sous Windows (la fermeture de la fenêtre par la croix, Alt+F4 ou la barre des tâches n’est jouée qu’avec `BrowserWindow.close()` sous Electron Linux). « Mon travail » : le panneau de personnalisation lui-même n’a pas de garde de fermeture (ordre non enregistré perdu si la fenêtre se ferme) : non ajouté, fonction neuve. Les encarts inconnus ne se rencontrent aujourd’hui qu’avec une extension retirée ou une disposition plus récente.

## Vérifications exécutées (tête finale)

- `npm run typecheck` : 0 erreur.
- `npx vitest run` : **15 580 réussis, 19 échecs, 147 ignorés, 1 échec attendu** (1 474 fichiers, 6 en échec). Les 19 échecs sont tous des échecs connus du conteneur : `documents-one` (4), `formats-pieces` (unit 1, integration 1), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2). Aucun autre.
- `node scripts/build.mjs` : terminé. `node scripts/run-e2e.mjs` sur les fichiers qui emploient les écrans touchés (`v2-6-fermeture-fenetre`, `aud-8-menu-garde-sortie`, `aud-8-menu-groupe-vide`, `a1-menu-simple`, `ux-personnalisation`, `ux-mon-travail-liste`, `pil-mon-travail`, `ux-garde-sortie`, `sm10-problemes-publication`, `studio-garde-sortie`) : **27 réussis**, aucun échec. L'e2e complet n’a pas été rejoué dans ce lot.
