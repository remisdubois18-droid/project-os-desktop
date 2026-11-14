# W4-3-FENETRES-FOCUS — Fenêtres, focus, notifications et coffre ; essais de résilience durcis

**Statut** : clos (intégré dans g48, D-224, 2026-11-14 ; constats de la revue de g48 : `docs/chantiers/revue-2026-11-14-g48-vague4.md`). **Branche** : `claude/w4-3-fenetres-focus`, tête de départ `claude/scr-integration` (`4eb3bae1`).

Points pris : les six points du lot (revue adverse de g47 `docs/chantiers/revue-2026-11-13-g47-vague3.md` : `sauvegarde-coffre-1`, `-2`, `-3`, `-5`, `essais-e2e-456-1`, `-2`, `-5`, `-9` ; Demandes D-1 et D-4 de `W3-4-RESILIENCE.md` ; W3-5-D et observations W3-1 et W3-6).

## Fichiers attribués

`src/renderer/components/ui.tsx`, `src/renderer/components/toast.tsx`, `src/renderer/features/vault/**`, `src/renderer/shell/OpeningOverlay.tsx`, `tests/e2e/w3-4-*.spec.ts`, `tests/e2e/helpers/w3-4-controles.ts`, `tests/e2e/vault*.spec.ts`, `tests/*/w4-3-*` ; plus le style des fenêtres et notifications, et la seule ligne `autoFocus` de : `projects/CardComments.tsx`, `projects/views/KanbanColumnsPanel.tsx`, `KanbanAddColumn.tsx`, `KanbanQuickAdd.tsx`, `projects/ChecklistPanel.tsx`, `projects/NewBoardField.tsx`, `projects/NewProjectWizard.tsx`, `recordings/TranscribeStep.tsx`, `backup/BackupPage.tsx`.

Aucune ligne `autoFocus` n’a eu à être modifiée (point 2 ci-dessous) : les fichiers de cette liste sont inchangés.

## Journal

Un point par ligne : preuve, essai rouge, commits, mutation.

- **Point 1 — `sauvegarde-coffre-1` (focus rendu à rien d’utile quand le déclencheur est désactivé) : confirmé, corrigé.**
  Essai rouge : `tests/e2e/w3-4-d-fichier-projet.spec.ts`, branche d’annulation ajoutée (Paul annule par Échap la fenêtre « Déverrouiller le coffre » ouverte depuis « Reconnaître cette personne ») — rouge constaté le 2026-11-13 (`expect(... contains(document.activeElement) ...)` reçu `false` : le focus était sur la page), commit `d1e3eee`.
  Correctif : `src/renderer/components/ui.tsx` — `focusOrigin()` note le dernier élément réellement actif (un bouton désactivé pendant l’attente perd son focus au profit de `BODY`) ; à la fermeture, le déclencheur n’est repris que s’il est **atteignable** (présent, non désactivé, non inerte, et dans la fenêtre restée au-dessus), sinon le repli existant reprend la main. Commits `11b47b9`, `5a59b7e`. Vert ensuite.
  Mutation constatée : `previous.current = document.activeElement` (état d’avant) → `w3-4-d` rouge sur la même attente.

- **Point 2 — Demande D-1 de W3-4 (autres fenêtres où un champ porte `autoFocus`) : écarté, avec preuve. Aucun fichier touché.**
  Lecture de chacune des neuf lignes : sept sont **en ligne**, hors de toute fenêtre (`KanbanAddColumn.tsx:128`, `KanbanQuickAdd.tsx:249`, `NewBoardField.tsx:72`, `TranscribeStep.tsx:203` — groupe `role="alertdialog"` en ligne de la page Enregistrements —, `BackupPage.tsx:455` — formulaire de vérification en ligne de la page) ; les autres sont **dans** une fenêtre mais apparaissent **après** son ouverture, à un clic de la personne (état initial faux : `CardComments.tsx:242` `editing`, `KanbanColumnsPanel.tsx:206` `renaming`, `ChecklistPanel.tsx:193/271/336` `editing`/`asking`). Le focus n’est donc jamais pris avant que la fenêtre note son déclencheur.
  Reste `NewProjectWizard.tsx:460` (`np-name`), seul champ `autoFocus` rendu **à l’ouverture** d’une fenêtre, quand « Nouveau projet » s’ouvre directement à l’étape « informations » (depuis « Méthodes »). Essai écrit (`tests/e2e/w4-3-fenetres.spec.ts`, essai 1 : ouverture au clavier, champ focalisé, Échap, retour au bouton « Utiliser ») : **vert sur le produit**, et vert aussi avec la mutation d’avant W4-3 de `ui.tsx` — l’écran « Méthodes » rend lui-même le focus à son bouton (`StudioPage.tsx`, `pendingFocus`). Le constat ne rougit pas : écarté.
  Essai ajouté pour le cas « champ qui prend le focus dans une fenêtre déjà ouverte » (`w4-3-fenetres.spec.ts`, essai 5, liste à cocher d’une action) : le champ de renommage a bien le focus, Échap le rend au bouton « Renommer », le second Échap referme la fenêtre et rend le focus au bouton qui l’avait ouverte. Vert. Commits `ce688f6`, `c9c9433`.

- **Point 3 — Demande D-4 de W3-4 (fenêtres hors `Modal`) : `OpeningOverlay` confirmé, corrigé.**
  Essai rouge : `w4-3-fenetres.spec.ts` essai 2 — « Mise à jour de l’espace » ouverte au clavier depuis l’espace récent, annulée au clavier ; le focus ne revenait pas au bouton (`Received: inactive`), commit `f3929d2`.
  Correctif : `src/renderer/shell/OpeningOverlay.tsx` — déclencheur noté par `focusOrigin()` avant la prise de focus, rendu par `restoreFocus()` à la fermeture (le bouton de l’espace récent est désactivé pendant l’ouverture : `restoreFocus` attend qu’il redevienne atteignable, au plus 3 s, et abandonne si la personne a déjà posé le focus ailleurs). Commit `bdbc3ba`. Vert ; `opening-progress.spec.ts` reste vert.
  Niveau d’empilement : l’essai vérifie aussi que rien ne couvre « Annuler l’ouverture » (`elementFromPoint`). Vert.

- **Point 4 — Notifications qui couvrent une fenêtre (W3-5-D, observation W3-1) : confirmé, corrigé.**
  Essai rouge : `w4-3-fenetres.spec.ts` essai 3 — à 1366 × 768, trois notifications d’erreur affichées, puis « Nouveau projet » ouverte : le bouton « Continuer » ne recevait pas le clic (`elementFromPoint` → faux), commit `8246760`.
  Correctif : `src/renderer/styles.css` — `.toasts` passe de `z-index: 100` à `49` (sous les fenêtres, qui sont à 50 et plus ; au-dessus du menu étroit, 45) et `max-height: min(40vh, calc(100vh - 32px))` pour que la pile ne masque plus le bas de l’écran. **Rien n’est changé à la durée d’affichage** (une erreur reste jusqu’à sa fermeture, R-51) ni à l’interface de `toast.tsx`. Commit `c375536`.
  Essai unitaire ajouté : `tests/unit-web/w4-3-toast-niveau.test.ts` (notifications sous les fenêtres, au-dessus du menu, pile bornée). `toast-fermeture` et `toast-traversee` restent verts.

- **Point 5 — Bandeau du coffre (observations W3-1 et W3-6) : réécrit.**
  Essai rouge : `w4-3-fenetres.spec.ts` essai 4 (texte attendu absent), commit `622936b`.
  Correctif : `src/renderer/features/vault/VaultGate.tsx`, état « aucun coffre » seulement. Ancien texte : « Aucun coffre chiffré en service. Les secrets du poste ne peuvent pas être gardés : choisissez un coffre chiffré (applicatif à mot de passe, ou fichier « .posvault » existant) ou acceptez explicitement le risque « sans coffre » — choix tracé. » Nouveau texte : « **Aucun coffre n’est prêt sur ce poste.** Le coffre est l’endroit chiffré où ce logiciel range vos mots de passe et vos accès aux services ; sans lui, il ne peut pas les garder. Vous pouvez créer un coffre protégé par un mot de passe, rouvrir un coffre déjà créé (fichier dont le nom se termine par « .posvault »), ou continuer sans coffre : vos mots de passe seront alors gardés sans chiffrement, et ce choix est noté dans le journal. » Les trois possibilités, la conséquence du choix sans coffre et sa traçabilité sont conservées ; le bouton « Coffre des secrets… » est inchangé. Commit `053ba99`.
  Essai existant réaligné sur le **texte exact** : `tests/e2e/vault.spec.ts:28` attend désormais « Aucun coffre n’est prêt sur ce poste. » (attente aussi stricte qu’avant, pas plus lâche).

- **Point 6a — `sauvegarde-coffre-2` (contrôle de mots des essais w3-4) : confirmé, durci.**
  Essai rouge : `tests/unit/w4-3-controles-mots.test.ts` — trois cas rouges sur l’ancien contrôle (apostrophe droite devant « élément », « à », « Écran » ; `depends_on`, `builtin.simple@1.6.0`, identifiant ; anglais courant), commit `938b287`.
  Correctif : `tests/e2e/helpers/w4-3-mots.ts` (motifs, sans dépendance à Playwright, donc éprouvables par vitest) utilisé par `tests/e2e/helpers/w3-4-controles.ts` — mêmes règles que le contrôle de W3-1 : `[\p{L}\d]'\p{L}/u`, clé technique, valeur brute (snake_case, état en anglais), identifiant (UUID), anglais courant, erreur système, « (s) », « dérogation », « Phase ». Attente ajoutée dans `w3-4-a` : le Journal restauré ne contient ni `depends_on`/`produced_by` ni identifiant. Commit `9013cd7`.
  Mutation constatée : correctif W3-4 du Journal retiré (`audit.ts:263`, `LINK_KIND_LABELS[...] ?? 'lien'` → `d.kind`) → `w3-4-a` rouge (« Lien · A-2 → A-1 (depends_on) » à l’écran). Correctif remis : vert.

- **Point 6b — `sauvegarde-coffre-3` et `essais-e2e-456-9` (w3-4-d) : confirmés sur les faits, durcis.**
  `deverrouillerSiDemande` renvoie un booléen et attend activement la fenêtre (`waitFor({ state: 'visible', timeout: 5_000 })`) ; les deux `waitForTimeout(500)` sont retirés ; Paul est lancé avec `noKeyring: true` aux deux lancements, comme l’essai c ; l’étape 4 exige `expect(vu).toBe(true)` : la fenêtre du coffre s’est affichée au moins une fois. Commit `5a59b7e`.
  Mutation constatée : `style={level > 0 ? { zIndex: 50 + level } : undefined}` retiré de `ui.tsx` → `w3-4-d` rouge (« `<form …>` from `<div class="layout">` subtree intercepts pointer events » : le clic sur « Déverrouiller et réessayer » est intercepté). Le niveau d’empilement est donc bien éprouvé.

- **Point 6c — `sauvegarde-coffre-5` et `essais-e2e-456-1` (garde `chattr`, `noKeyring` en empaqueté) : confirmés, corrigés.**
  `w3-4-b` : l’étape 3 (drapeau « immuable ») ne s’exécute que si `process.platform === 'linux' && process.getuid?.() === 0` ; sinon elle est **sautée et dite** (ligne imprimée dans le passage), les étapes 1, 2 et 4 restant jouées partout. Vérifié dans les deux branches : avec la garde forcée à faux, l’essai reste vert et imprime « Étape 3 … sautée : le drapeau « immuable » demande Linux et root. »
  `w3-4-c` : `test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillage PROJECT_OS_NO_KEYRING ignoré en empaqueté (CH-88)')`, comme `vault.spec.ts` et `fin-b2`. Commit `3f9c696`.

- **Point 6d — `essais-e2e-456-2` (refus par le clic satisfait par la bannière de démarrage) : confirmé, corrigé.**
  `w3-4-b` : `toHaveCount(1)` avant le clic sur l’espace récent, `toHaveCount(2)` après, et la seconde bannière est vue. Commit `3f9c696`.
  Mutation constatée : clic sur l’espace récent retiré de l’essai → rouge (`Expected: 2, Received: 1`), là où l’attente d’avant (`.first()`) restait verte.

- **Point 6e — `essais-e2e-456-5` (écriture jamais tentée) : confirmé sur les faits, corrigé.**
  `w3-4-b`, étape 4 : pendant que le dossier des documents est absent, un import de document est **réellement tenté** (méthode documentaire importée par l’API, projet « Archives B », fichier `.docx` du harnais) ; le refus attendu est « … est injoignable : … Rien n’a été écrit : les documents ne sont jamais rangés dans l’espace local à la place. », sans code système ; **puis** seulement le contrôle que `files/documents` est vide. Commit `3f9c696`.
  Mutation constatée : `assertFolderWritable` retiré de `DocumentsService.absWrite` → l’essai rougit (`Received: « écriture acceptée »`). Correctif remis : vert.

## Demandes

- **D-W4-3-1 (au propriétaire, décision métier).** Le bandeau « aucun coffre » est réécrit pour une personne non informaticienne (point 5). Les trois autres états du bandeau (`Coffre applicatif verrouillé`, `Risque « sans coffre chiffré » accepté`, `Fichier du coffre introuvable`) gardent leur texte d’origine : ils emploient encore « applicatif », « secrets du poste », « risque … tracé ». Les réécrire est une décision de libellé qui touche aussi `VaultPanel.tsx` et le journal (`security.vault.risk_accepted` : « Risque « sans coffre chiffré » accepté »). Non fait, faute de décision.
- **D-W4-3-2 (à ORCH).** Le constat `sauvegarde-coffre-3` proposait aussi un essai unitaire de `Modal` sur le niveau d’empilement. Les essais unitaires de ce dépôt tournent sans DOM (`environment: 'node'`, aucun `jsdom`/`happy-dom` installé) : un tel essai n’est pas écrivable sans ajouter une dépendance, hors de mon lot. Le niveau d’empilement est éprouvé à la place par `w3-4-d` sur l’application réelle, avec mutation constatée (point 6b).
- **D-W4-3-3 (à ORCH, pour information).** `restoreFocus()` et `focusOrigin()` sont exportés de `src/renderer/components/ui.tsx` (fichier de mon lot) et utilisés par `OpeningOverlay.tsx` (fichier de mon lot). Aucun autre fichier n’a été touché. Les autres écrans qui ouvrent une fenêtre depuis un bouton désactivé pendant l’attente profitent du correctif sans changement de leur code.
- Hors lot, rappelé : bandeau « dossier des documents absent » à l’ouverture (W3-4-D2, fonction neuve) — au propriétaire.

## Restitution

**UC touchés** : UC-01 (accueil, espaces récents), UC-11/UC-12 (fenêtres de projet et de méthode), UC-31 (liste à cocher), UC-35 (sauvegarde et restauration), UC-38 (coffre des secrets), UC-41 (partage de projets par fichier).

**Fichiers modifiés** (14) :
- Produit : `src/renderer/components/ui.tsx`, `src/renderer/shell/OpeningOverlay.tsx`, `src/renderer/features/vault/VaultGate.tsx`, `src/renderer/styles.css` (règles des notifications seulement).
- Essais : `tests/e2e/helpers/w4-3-mots.ts` (neuf), `tests/e2e/helpers/w3-4-controles.ts`, `tests/e2e/w3-4-a-sauvegarde-restauration.spec.ts`, `tests/e2e/w3-4-b-incidents-espace.spec.ts`, `tests/e2e/w3-4-c-coffre-programmee.spec.ts`, `tests/e2e/w3-4-d-fichier-projet.spec.ts`, `tests/e2e/vault.spec.ts`, `tests/e2e/w4-3-fenetres.spec.ts` (neuf), `tests/unit/w4-3-controles-mots.test.ts` (neuf), `tests/unit-web/w4-3-toast-niveau.test.ts` (neuf).
- `src/renderer/components/toast.tsx` : **inchangé** (le correctif du point 4 est dans la feuille de style ; la règle de disparition des notifications n’est pas touchée).
- Aucun contrat `src/core/contracts/**`, aucune migration, aucun essai affaibli ou supprimé.

**Vérifications exécutées** : voir la section ci-dessous (résultats exacts).

**Limites** : rien n’a été vu par une personne ; rien n’a été exécuté sous Windows (le conteneur est un Linux sans affichage, les essais de bout en bout tournent sous `xvfb`). L’étape « fichier de l’espace en lecture seule » de `w3-4-b` n’est jouée que sous Linux et root ; sous Windows elle sera sautée et dite, sans preuve. `w3-4-c` et l’essai 4 de `w4-3-fenetres` sont sautés en application empaquetée (aiguillage `PROJECT_OS_NO_KEYRING` ignoré, CH-88). Le point 4 pose les notifications d’erreur dans le conteneur réel des notifications avec les classes réelles, le produit n’offrant pas de geste d’écran qui en produise trois à volonté ; le reste de l’essai (ouverture de la fenêtre, mesure du recouvrement) passe par l’écran.

## Résultats des vérifications

Exécutées dans le conteneur (Linux, `xvfb`), le 2026-11-13/14, sur le code final (dernier commit de code : « retour différé au déclencheur seulement si une fenêtre reste ouverte »).

- `npm run typecheck` : 0 erreur.
- `npx vitest run` complet (avant le dernier ajustement de `ui.tsx`, qui ne touche aucun fichier testé par vitest) : 6 fichiers et 19 tests en échec, **tous dans les échecs connus du conteneur** — `documents-one` (4), `formats-pieces` (2 fichiers : intégration et unitaire), `formats-matrix` (1), `one-wasm-component` (10), `one-wasm-parity` (2) ; 15 658 réussis. Les essais neufs (`w4-3-controles-mots`, `w4-3-toast-niveau`) et `toast-*` sont verts.
- `node scripts/build.mjs` : réussi.
- `node scripts/run-e2e.mjs` complet, trois passages :
  1. Premier passage : 618 réussis, 3 en échec — `documents-one` (connu), `t6-inserer-colonne` (instable connu) et **`f3b-pret-confirmation` : régression de mon premier correctif** (le focus allait sur « Fermer » au lieu de « Ajouter » parce que le déclencheur, désactivé, n’était plus repris). Corrigé (repli immédiat dans la fenêtre restée ouverte, puis retour au déclencheur dès qu’il redevient actif).
  2. Deuxième passage : 617 réussis, 4 en échec — `documents-one` (connu), `f1b-signature-fichier` (instable connu) et **deux régressions de mon deuxième correctif** (`cal-charge-pret`, `cal-pret-jours` : le retour différé volait le focus que la page pose elle-même sur son résultat). Corrigé : le retour différé n’a lieu que si une fenêtre reste ouverte.
  3. **Passage final** : **616 réussis, 12 sautés, 1 non joué, 5 en échec** — `documents-one` (connu, faute d’outils), `f1b-signature-fichier` (instable connu), et trois essais **qui n’avaient pas échoué aux passages précédents** : `connectors-lignes-signalees`, `w3-2-methode-personnalisee`, `w3-4-a2-restauration-refus`. Relancés seuls sur le même build : **verts** (5 réussis avec `f1b`). Je les range comme instables sous la charge du passage complet, **sans preuve que mon lot n’y est pour rien** : ils ont échoué sur un seul passage des trois ; `w3-4-a2` (bouton « Vérifier la sauvegarde » resté inactif 30 s) mérite un second regard par le propriétaire de W3-4 si l’échec revient.
  Les essais de mon lot (`w4-3-fenetres` ×5, `w3-4-a`, `a2` hors l’échec ci-dessus, `b`, `c`, `d`, `vault`, `opening-progress`, `f3b-pret-confirmation`, `cal-charge-pret`, `cal-pret-jours`) sont verts sur le code final, relus seuls après le dernier ajustement.
- Dit : `t6-inserer-colonne` n’a échoué qu’au premier passage (instable connu) ; `formats-matrix`, `one-wasm-*`, `documents-one`, `formats-pieces` échouent faute d’outils du conteneur, comme annoncé par ORCH.
- Leçon pour la coordination : une correction de `Modal` (ui.tsx) touche toutes les fenêtres de l’application ; ses effets de bord n’ont été vus que par l’e2e **complet** (trois passages de 45 minutes), pas par les essais du lot. Les deux régressions étaient dans des essais d’autres lots (F3B, CAL) que j’ai relus sans les modifier.
