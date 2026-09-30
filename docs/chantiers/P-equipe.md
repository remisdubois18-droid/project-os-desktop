# Chantier P — Mise en place de l'équipe (UC-42, lot C7, points (a) à (c))

- **Branche** : `claude/chantier-p-equipe` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-42 (lot C7 de `docs/conception/COLLABORATION.md` : promotion d'un espace individuel en espace d'équipe,
  rejoindre, jetons des comptes) ; UC-36 (appels aux méthodes publiques des comptes) ; décisions R-03, R-21, R-22, R-39
- **État** : en cours (session `session_01ErJUg2B2oMJ6SkskG2T2zM`) ; « Passer en équipe » livré et vérifié sous Linux ;
  « Rejoindre une équipe » écrit, à intégrer après LK6-1 (K)
- **Dépend de** (lecture seule) : méthodes publiques `access.*` (K), `sync.*` (K), `backup.*` (coordination),
  `hosting.*` (chantier O) ; écran du point de K (`src/renderer/features/sync/**`, K) ; module d'interface
  `team-setup` pré-câblé vide (P7-1, coordination).

## Principes (décidés)

- **Interface seulement** : un assistant guidé qui enchaîne des méthodes publiques existantes ; **aucune logique métier
  ni de protocole**, aucune écriture directe en base, aucun second écran qui double celui de K : l'assistant renvoie à
  l'écran du point de K pour le détail.
- Rien d'irréversible sans le dire : sauvegarde proposée avant la promotion, conséquences affichées (celles que
  `access` calcule déjà), confirmation explicite.
- Aucun hébergement imposé (R-22) ; aucune dépendance obligatoire à un serveur.

## Mission (vague 7)

1. **Assistant « Passer en équipe »** : sauvegarde proposée ; pour la promotion et la création des comptes,
   **renvoi à l'écran « Membres et rôles » de K** (aucun second dialogue de passage en équipe ni de conséquences
   recopiées, NOUVEAU-V7-01) ; puis inscription du poste au point (`sync.*`, paramètres validés par les schémas du
   contrat) et jetons de compte (rendus une seule fois). L'étape qui démarre un point sur ce poste attend le contrat
   `hosting.*` de O et renvoie à son écran (NOUVEAU-V7-03).
2. **Assistant « Rejoindre une équipe »** sur un second poste : adresse du point, jeton, dossier nouveau ou vide.
3. Tests : e2e de l'assistant (limite écrite : coffre indisponible dans l'Electron du conteneur) ; pas de second test
   du parcours d'API déjà couvert par K (NOUVEAU-V7-02). Entrée « Rejoindre » dans la section du module ; une entrée
   sur l'accueil sans espace ouvert attend un emplacement pré-câblé par la coordination (NOUVEAU-V7-04).

**Critères** : `npm run verify` vert ; parcours prouvé de bout en bout sous Linux ; Windows non vérifié.

**Condition d'intégration de l'assistant « Rejoindre une équipe »** : correction par K de LK6-1 (jeton et nœud partagés
entre deux copies d'un même espace sur un poste ; `revues/2026-09-30-levee-relance-LK5-K.md`). Commencer par
« Passer en équipe ».

**Hors mission** : changement de point et sortie d'équipe (C7 (d), (e) : K) ; écran d'arbitrage des conflits (C4 : K,
ou confié plus tard par moment B si le contrat de K est poussé) ; hébergement (O).

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/team-setup/**`
- `tests/e2e/team-setup*.spec.ts`, `tests/integration/team-setup*.test.ts`
- `docs/chantiers/P-equipe.md`

## Demandes au coordinateur

### P-1 — Révocation des jetons de compte (C7 (c)) : quel écran ?
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier P — session session_01ErJUg2B2oMJ6SkskG2T2zM — branche claude/chantier-p-equipe — commit 3f74cbc — 2026-09-30T15:50Z
- Session destinataire : session_01ErJUg2B2oMJ6SkskG2T2zM
- Question exacte : « L'étape « Jetons des comptes » de l'assistant doit-elle aussi proposer la révocation (`sync.revokeAccountToken`), ou cet écran revient-il à K ? »
- Contexte : le titre de la fiche cite C7 (a) à (c), la mission ne cite que l'émission ; NOUVEAU-V7-05 demande de préciser qui a l'écran « révoquer un jeton ».
- Options : (1) P ajoute « Révoquer… » (confirmation, jeton d'amorçage) dans la même table ; (2) K le place dans l'écran du point.
- Bloqué : la révocation seulement (non faite, périmètre non élargi seul).
- Peut continuer : tout le reste.
- Réponse en vigueur : option (1) : « Révoquer… » dans la même table (LIV-20260930-1845-P, choix réversible de la coordination) ; **fait**
- Historique des réponses : aucune

### P-2 — Entrée « Rejoindre une équipe » sur l'accueil sans espace ouvert (NOUVEAU-V7-04)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier P — session session_01ErJUg2B2oMJ6SkskG2T2zM — branche claude/chantier-p-equipe — commit 3f74cbc — 2026-09-30T15:50Z
- Session destinataire : session_01ErJUg2B2oMJ6SkskG2T2zM
- Question exacte : « La coordination pré-câble-t-elle un emplacement d'accueil (par exemple `welcomeActions` dans `FeatureModule`, rendu par `Welcome.tsx`) pour y placer `JoinWizard` ? »
- Contexte : un second poste n'a souvent aucun espace ouvert ; aujourd'hui l'assistant n'est que dans la section « Mise en place de l'équipe » (espace ouvert requis). `JoinWizard` ne dépend d'aucun espace ouvert (il appelle seulement `sync.profiles`, `shell.chooseDirectory` et `sync.join`) : il peut être rendu tel quel dans un tel emplacement. À vérifier : `sync.join` sans espace ouvert (le code du module le prévoit, `previous = null`).
- Options : (1) emplacement `welcomeActions` pré-câblé, P y déclare l'entrée ; (2) la coordination importe elle-même le composant (hors frontières actuelles) ; (3) rien : on crée d'abord un espace vide.
- Bloqué : l'entrée sur l'accueil.
- Peut continuer : l'entrée dans la section du module (faite).
- Réponse en vigueur : option (1) : emplacement `welcomeActions` pré-câblé par la coordination au prochain assemblage (LIV-20260930-1845-P) ; déclaration de `JoinWizard` après sa fusion
- Historique des réponses : aucune

### P-3 — Renvoi à l'écran de O et remise du jeton d'amorçage (NOUVEAU-V7-03)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier P — session session_01ErJUg2B2oMJ6SkskG2T2zM — branche claude/chantier-p-equipe — commit 3f74cbc — 2026-09-30T15:50Z
- Session destinataire : session_01ErJUg2B2oMJ6SkskG2T2zM
- Question exacte : « Confirmez-vous que l'écran de O sera la section de clé `hosting`, et que O affiche lui-même le jeton d'amorçage au démarrage (la personne le saisit ensuite à l'étape 4 de l'assistant) ? »
- Contexte : choix réversible pris (ADR-P1 point 3) : l'assistant affiche « Ouvrir l'hébergement du point » seulement si une section `hosting` est déclarée au registre ; sinon il dit que le lancement sur ce poste n'est pas encore disponible. Le contrat `hosting.*` est vide à `7644a5a`.
- Options : (1) clé `hosting` + jeton affiché par O (retenu en attendant) ; (2) autre clé ; (3) O remet le jeton à P par une méthode (contrat à écrire par O).
- Bloqué : rien (renvoi conditionnel).
- Peut continuer : tout.
- Réponse en vigueur : option (1) confirmée : section `hosting` de O, jeton d'amorçage affiché par O (LIV-20260930-1845-P)
- Historique des réponses : aucune

### P-4 — `sync.revokeAccountToken` rend toujours `revoked: true`
- Statut : en attente d'une réponse
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier P — session session_01ErJUg2B2oMJ6SkskG2T2zM — branche claude/chantier-p-equipe — commit e9f569c — 2026-09-30T19:05Z
- Session destinataire : session_01ErJUg2B2oMJ6SkskG2T2zM
- Question exacte : « K peut-il faire rendre à `sync.revokeAccountToken` la valeur `revoked` du point, au lieu de `true` en dur ? »
- Contexte : `src/backend/modules/sync/service.ts:932` (K) rend `{ accountId, revoked: true }` ; le point rend `revoked: false` quand aucun jeton actif n'existait (`src/backend/sync-server/authority.ts:324-333`). Constaté par l'e2e de P : une seconde révocation affiche « révoqué » alors que rien ne l'était. L'interface de P affiche déjà les deux cas selon la valeur rendue.
- Options : (1) K lit le corps de la réponse du point ; (2) rien (message toujours « révoqué »).
- Bloqué : rien (la révocation elle-même fonctionne : le point refuse le jeton ensuite, vérifié par l'e2e).
- Peut continuer : tout.
- Réponse en vigueur : aucune
- Historique des réponses : aucune

## ADR proposée

### ADR-P1 — Assistants de mise en place de l'équipe (choix réversibles, à revoir ; règle R-42)

1. **Emplacement** : section d'espace « Mise en place de l'équipe » (clé `team-setup`, ordre 69, juste avant
   « Membres et rôles »), deux onglets : « Faire de cet espace un espace d'équipe » et « Rejoindre une équipe ».
   Libellés choisis pour ne contenir ni « Passer en espace d'équipe… » ni « Passer en équipe » (sélecteurs e2e de K
   par sous-chaîne, NOUVEAU-V7-01).
2. **Étapes de « Faire de cet espace un espace d'équipe »** : (1) sauvegarde proposée (`shell.chooseSaveFile` +
   `backup.create`) ou refus explicite « Continuer sans sauvegarde » : le renvoi à l'étape 2 attend l'un des deux ;
   (2) renvoi à « Membres et rôles » (K) pour le passage en équipe, ses conséquences et les comptes, état lu par
   `access.status` / `access.accounts` ; (3) adresse et profil du point (`sync.configure`) ; (4) jetons des comptes
   (`sync.issueAccountToken`) avec le jeton d'amorçage saisi, jamais conservé, jeton de compte affiché une seule fois
   dans une fenêtre, retiré de l'écran à la fermeture ; (5) jeton et inscription de ce poste (`sync.setToken`,
   `sync.register`), état du coffre et du nœud lu par `sync.status` ; (6) renvoi à « Point de synchronisation » (K)
   pour la synchronisation et le journal, et limite affichée : fichiers non synchronisés (NOUVEAU-V7-05).
   L'émission (4) précède l'inscription (5) : le jeton du compte de ce poste s'obtient à l'étape 4.
3. **Hébergement** : renvoi « Ouvrir l'hébergement du point » affiché seulement si une section `hosting` est déclarée
   au registre des modules (lecture de `workspaceSections()`) ; aucun bouton « Démarrer » chez P (NOUVEAU-V7-03, P-3).
4. **Validation** : `syncParams[...]` du contrat (`safeParse`) avant tout appel ; `validation.ts` ne fait que traduire
   les champs refusés en libellés ; aucune règle recopiée (NOUVEAU-V7-02). Les contrôles du module (HTTPS hors du
   poste, dossier non vide) restent ceux du module et s'affichent tels quels.
5. **Rejoindre** : un seul appel `sync.join` ; le composant ne dépend d'aucun espace ouvert (réutilisable sur
   l'accueil, P-2). Nom par défaut du dossier : « Espace d'équipe » dans le dossier choisi.
6. **Sauvegarde** : nom proposé `<espace>-avant-equipe-<date>.posbackup` ; filtre de fichier recopié (une ligne) faute
   de pouvoir importer `features/backup` (frontières).
7. **Révocation** (P-1) : bouton « Révoquer… » par compte, fenêtre de confirmation, même jeton d'amorçage que
   l'émission ; message selon la valeur `revoked` rendue.

## Journal

- 2026-09-30 : fiche créée par la coordination (moment A de la vague 7, décision R-39).
- 2026-09-30T15:14Z : **LIV-20260930-LANCE-P reçu** (session de P). Base vérifiée : branche `claude/chantier-p-equipe`
  créée depuis `origin/claude/cool-curie-c6snmd` = `7644a5a` (tête vérifiée par `git log`).
- 2026-09-30T15:55Z : **fait** — section « Mise en place de l'équipe » (`src/renderer/features/team-setup/**` :
  `TeamSetupPage.tsx`, `PromoteWizard.tsx`, `JoinWizard.tsx`, `validation.ts`, `team-setup.css`, `index.tsx`) ;
  e2e `tests/e2e/team-setup.spec.ts` (point réel lancé par le test en mode autorité, état initial = sauvegarde faite
  par l'assistant). ADR-P1 proposée ; questions P-1 (révocation), P-2 (accueil), P-3 (écran de O).
  **Vérifié** : `npx playwright` via `node scripts/run-e2e.mjs tests/e2e/team-setup.spec.ts` : 1 réussi ;
  `npm run verify` sur `7644a5a` + ce travail : vert (vitest 156 fichiers réussis, 1 ignoré ; 1 886 tests réussis,
  7 ignorés ; e2e 77 réussis, 1 ignoré). Aucune dépendance nouvelle (`npm run licenses` non requis).
  **Prouvé sous Linux** : sauvegarde proposée, renvoi à « Membres et rôles » (passage en équipe et compte « Bob »
  par l'écran de K), adresse refusée par le schéma puis par le module (HTTPS), adresse du point enregistrée, jeton
  d'amorçage refusé par le schéma, jeton de Bob émis par le point et affiché une seule fois (absent de l'écran après
  fermeture), renvoi à « Point de synchronisation », « Rejoindre » : refus du schéma et refus du module (dossier non
  vide) sans quitter l'espace ouvert.
  **Limites (non vérifiées)** : coffre indisponible dans l'Electron du conteneur : enregistrement du jeton de ce
  poste, inscription (`sync.register`) et « Rejoindre » complet non exercés en e2e ; Windows non vérifié ;
  « Rejoindre » à n'intégrer qu'après LK6-1 (K) ; révocation non faite (P-1) ; entrée sur l'accueil non faite (P-2) ;
  lancement d'un point sur ce poste : renvoi conditionnel à l'écran de O, absent à `7644a5a` (P-3).
  **Pour la coordination** : `STATUS.md` (UC-42, C7 (a) à (c)) à corriger à l'intégration ; texte de l'écran du point
  de K (« émettre un jeton ne se fait que par l'API ») devenu inexact (moment B de K, NOUVEAU-V7-05).
  **Reste à faire** : suites de P-1 à P-3 ; fusion de la dernière coordination et compte rendu final.
- 2026-09-30T16:25Z : fusion de `origin/claude/cool-curie-c6snmd` (`7aa9666`) dans la branche (commit `4c1eab9`), sans
  conflit ; `npm run verify` relancé sur l'assemblage : **vert** (vitest 156 fichiers réussis, 1 ignoré ; 1 886 tests
  réussis, 7 ignorés ; e2e 77 réussis, 1 ignoré, dont `team-setup.spec.ts`).

## Compte rendu (2026-09-30, étape livrée ; mission non close : P-1 à P-3 et LK6-1 en attente)

- **UC** : UC-42 (C7 (a) promotion par renvoi à K, (b) rejoindre, (c) jetons : émission seulement) ; UC-36 (lecture de
  `access.status`, `access.accounts` ; création des comptes chez K).
- **Fichiers** : `src/renderer/features/team-setup/{index.tsx,TeamSetupPage.tsx,PromoteWizard.tsx,JoinWizard.tsx,validation.ts,team-setup.css}`,
  `tests/e2e/team-setup.spec.ts`, cette fiche. Aucun fichier hors attribution ; aucune dépendance nouvelle.
- **Commandes et résultats** : `node scripts/run-e2e.mjs tests/e2e/team-setup.spec.ts` : 1 réussi ; `npm run verify`
  (base `7644a5a`, puis assemblage avec `7aa9666`) : vert les deux fois.
- **Décision confirmée** : aucune nouvelle. **Choix réversibles** : ADR-P1. **Hypothèse** : section de O de clé
  `hosting` (P-3).
- **Limites** : coffre indisponible dans l'Electron du conteneur (jeton de ce poste, inscription, « Rejoindre » complet
  non exercés) ; Windows non vérifié ; « Rejoindre » à n'intégrer qu'après LK6-1 ; révocation non faite (P-1) ; accueil
  sans espace ouvert non fait (P-2) ; lancement d'un point sur ce poste : renvoi à O, écran absent (P-3) ; fichiers non
  synchronisés (limite affichée par l'assistant).
- **Questions ouvertes** : P-1, P-2, P-3.
- 2026-09-30T18:45Z : **LIV-20260930-1845-P reçu** (déclencheur de la coordination, reçu à 18:39:20Z). Réponses P-1 à
  P-3 consignées ; fusion de `origin/claude/cool-curie-c6snmd` (`09cba6d`) sans conflit ; `welcomeActions` pas encore
  présent à `09cba6d` : P-2 attend l'assemblage suivant.
- 2026-09-30T19:10Z : **fait** — révocation des jetons de compte (P-1) dans l'étape 4 ; e2e complété (annulation sans
  effet, révocation confirmée, le point refuse ensuite le jeton de Bob sur `/v1/health`, nouveau jeton émis).
  Constat P-4 (fichier de K). **Vérifié** : e2e `team-setup.spec.ts` réussi ; `npm run verify` : voir la ligne suivante.
  **Reste** : P-2 (après l'assemblage avec `welcomeActions`, et vérification de `sync.join` sans espace ouvert), LK6-1.
- 2026-09-30T19:15Z : `npm run verify` sur l'assemblage (`09cba6d` + P) : **vert** (vitest 156 fichiers réussis, 1 ignoré ;
  1 886 tests réussis, 7 ignorés ; e2e 77 réussis, 1 ignoré).
  **Compte rendu de tour** — fait : révocation (P-1), fusion `09cba6d` ; vérifié : `verify` vert, e2e de P réussi ;
  reste : P-2 (après `welcomeActions`), P-4 (K), intégration de « Rejoindre » après LK6-1, Windows non vérifié.
- 2026-09-30T19:40Z : **LIV-20260930-1905-P reçu** (déclencheur reçu à 18:55:09Z). **Fait** : l'e2e `team-setup.spec.ts`
  choisit son cas selon l'entrée de O dans le menu (« Point sur ce poste ») : présente → aucun message d'attente, le
  renvoi « Ouvrir l'hébergement du point » mène à la section de O ; absente → message d'attente, aucun renvoi.
  **Vérifié** : e2e réussi sur ma branche (cas « absente ») et dans un worktree jetable fusionnant
  `origin/claude/chantier-o-hebergement` (`2331c66`, cas « présente », fusion non poussée, worktree retiré) ;
  `npm run verify` sur ma branche : vert (1 886 tests réussis, 7 ignorés ; e2e 77 réussis, 1 ignoré).
