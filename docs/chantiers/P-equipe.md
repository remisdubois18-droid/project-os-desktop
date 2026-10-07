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
- Posée par : chantier P — session session_01ErJUg2B2oMJ6SkskG2T2zM — branche claude/chantier-p-equipe — commit 3f74cbc — 2026-09-30T15:29Z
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
- Posée par : chantier P — session session_01ErJUg2B2oMJ6SkskG2T2zM — branche claude/chantier-p-equipe — commit 3f74cbc — 2026-09-30T15:29Z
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
- Posée par : chantier P — session session_01ErJUg2B2oMJ6SkskG2T2zM — branche claude/chantier-p-equipe — commit 3f74cbc — 2026-09-30T15:29Z
- Session destinataire : session_01ErJUg2B2oMJ6SkskG2T2zM
- Question exacte : « Confirmez-vous que l'écran de O sera la section de clé `hosting`, et que O affiche lui-même le jeton d'amorçage au démarrage (la personne le saisit ensuite à l'étape 4 de l'assistant) ? »
- Contexte : choix réversible pris (ADR-P1 point 3) : l'assistant affiche « Ouvrir l'hébergement du point » seulement si une section `hosting` est déclarée au registre ; sinon il dit que le lancement sur ce poste n'est pas encore disponible. Le contrat `hosting.*` est vide à `7644a5a`.
- Options : (1) clé `hosting` + jeton affiché par O (retenu en attendant) ; (2) autre clé ; (3) O remet le jeton à P par une méthode (contrat à écrire par O).
- Bloqué : rien (renvoi conditionnel).
- Peut continuer : tout.
- Réponse en vigueur : option (1) confirmée : section `hosting` de O, jeton d'amorçage affiché par O (LIV-20260930-1845-P)
- Historique des réponses : aucune

### P-4 — `sync.revokeAccountToken` rend toujours `revoked: true`
- Statut : traitée
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier P — session session_01ErJUg2B2oMJ6SkskG2T2zM — branche claude/chantier-p-equipe — commit e9f569c — 2026-09-30T18:49Z
- Session destinataire : session_01ErJUg2B2oMJ6SkskG2T2zM
- Question exacte : « K peut-il faire rendre à `sync.revokeAccountToken` la valeur `revoked` du point, au lieu de `true` en dur ? »
- Contexte : `src/backend/modules/sync/service.ts:932` (K) rend `{ accountId, revoked: true }` ; le point rend `revoked: false` quand aucun jeton actif n'existait (`src/backend/sync-server/authority.ts:324-333`). Constaté par l'e2e de P : une seconde révocation affiche « révoqué » alors que rien ne l'était. L'interface de P affiche déjà les deux cas selon la valeur rendue.
- Options : (1) K lit le corps de la réponse du point ; (2) rien (message toujours « révoqué »).
- Bloqué : rien (la révocation elle-même fonctionne : le point refuse le jeton ensuite, vérifié par l'e2e).
- Peut continuer : tout.
- Réponse en vigueur : corrigé par K (`service.ts` lit la réponse du point, MC11-P-3), présent dans `b44cce0` ; e2e de P rétabli (seconde révocation : « Aucun jeton actif pour Bob »)
- Historique des réponses : aucune

### P-8 — Presse-papiers refusé par le shell : méthode `shell.*` pour copier et effacer un secret ?
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier P — session session_01ErJUg2B2oMJ6SkskG2T2zM — branche claude/chantier-p-equipe — commit (commit de la relance MC11, voir journal) — 2026-09-30T21:51Z
- Session destinataire : session_01ErJUg2B2oMJ6SkskG2T2zM
- Question exacte : « La coordination ajoute-t-elle au contrat `shell` une copie d'un texte dans le presse-papiers et son effacement conditionnel (effacer seulement si le presse-papiers contient encore ce texte), par le module `clipboard` d'Electron ? »
- Contexte : dans l'application, `navigator.clipboard.writeText` et `readText` sont refusés (« Write permission denied », vérifié le 2026-09-30 par un e2e jetable : la politique de permissions n'accorde que le micro). Le bouton « Copier le jeton » de P ne copiait donc rien ; il est retiré (choix réversible, à revoir) : sélection du jeton en un clic et copie au clavier, avertissement sur le presse-papiers (MC10-P-6). Même appel chez O (`src/renderer/features/hosting/HostingPage.tsx:45`), probablement sans effet lui aussi.
- Options : (1) `shell.copySecret({ text })` et `shell.clearClipboardIf({ text })` ; (2) autoriser `clipboard-sanitized-write` dans la politique de permissions ; (3) rien (copie au clavier).
- Bloqué : le bouton de copie et l'effacement à la fermeture.
- Peut continuer : tout le reste.
- Réponse en vigueur : `shell.copySecret` et `shell.clearCopiedSecret` (coordination, `ad21cb0` ; réserves levées, LIV-20261001-1330-P) ; **fait** par P : « Copier le jeton » rebranché (`98e6fa2`), tests des fermetures et du message `UNSUPPORTED` (relance MC19)
- Historique des réponses : LIV-20261001-1200-P (méthodes livrées, bouton à ne pas rebrancher) ; LIV-20261001-1330-P (réserves levées, bouton à rebrancher)

### P-9 — `sync.join` : échec de `setToken` après l'ouverture de l'espace rejoint, message incomplet (fichier de K)
- Statut : répondue
- Répondant attendu : coordination
- Pris en charge par : aucune
- Posée par : chantier P — session session_01ErJUg2B2oMJ6SkskG2T2zM — branche claude/chantier-p-equipe — commit (commit de la relance MC11, voir journal) — 2026-09-30T21:51Z
- Session destinataire : session_01ErJUg2B2oMJ6SkskG2T2zM
- Question exacte : « K peut-il placer `s.configure` / `s.setToken` dans le bloc qui complète le message (« l'espace rejoint a été créé et ouvert … mais ce poste n'est pas inscrit ») ? »
- Contexte : `src/backend/modules/sync/index.ts` (K) : seul `register` est dans ce bloc. Constaté par l'e2e de P depuis l'accueil : sans coffre, `sync.join` échoue avec le seul message du chiffrement des secrets, alors que l'espace rejoint est ouvert et qu'aucun compte n'est choisi. P notifie le message (il reste lisible après le changement d'espace) mais ne peut pas le compléter sans recopier une règle.
- Options : (1) K étend le bloc ; (2) rien.
- Bloqué : rien.
- Peut continuer : tout.
- Réponse en vigueur : corrigé par K (`c9c099c`, intégré), gardé par l'e2e de P ; passée « répondue » sur demande de la coordination (LIV-20261001-0910-P, MC16-P-2)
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
8. **Accueil** (MC11-P-2) : `welcomeActions: [{ key: 'team-join', order: 10 }]` rend `JoinWizard where="welcome"` ;
   texte sans la phrase sur l'espace ouvert. Libellé « Dossier où placer l'espace rejoint » : ne contient pas
   « Dossier de l'espace » de l'accueil (sélecteurs e2e par sous-chaîne, 78 usages). Un échec de `sync.join` est aussi
   notifié (il reste lisible quand l'espace rejoint remplace l'écran).
9. **Presse-papiers** (MC10-P-6, P-8) : « Copier le jeton » par `shell.copySecret({ secret })` (processus principal ;
   effacement automatique au délai rendu), effacement par `shell.clearCopiedSecret` à la fermeture de la fenêtre du
   jeton, seulement s'il s'y trouve encore ; `UNSUPPORTED` (hors Electron) : message « copiez au clavier » ;
   avertissement sur l'historique du presse-papiers conservé (MC17-P8-5). Décision d'effacer à la fermeture tenue par un
   réducteur pur (`trackCopy`, `clearsOnClose` dans `copy-messages.ts`, MC20-P-1) et déroulé copie / fermeture dans
   `TokenCopyFlow` (sans React, shell injecté ; l'écran n'appelle que `copy` et `close`, MC21-P-1).
10. **Bornes** (MC10-P-7) : messages construits à partir du refus de zod (`minimum`, `maximum`), aucun nombre recopié.
11. **Épinglage** (O-3, MC36-P-1) : champ facultatif « Empreinte du certificat du point » dans « Rejoindre une équipe »,
   normalisé par `normalizeCertificateSha256` et refusé avec `CERTIFICATE_SHA256_INVALID_MESSAGE` (`src/core/sync/fingerprint.ts`,
   K, importés) ; transmis à `sync.join` (`certificateSha256`). Champ propre à P (le `CertificateField` de K est dans
   `features/sync`, non importable par les frontières) : réemploi possible si K et la coordination le déplacent vers un
   emplacement partagé (choix réversible, à revoir).
12. **Mode compact à l'accueil** (demande U-5, constat 17 de l'audit d'ergonomie) : avec `where="welcome"`, seul un
   bouton « Rejoindre une équipe… » (`aria-expanded`) est affiché au premier lancement ; il déplie le formulaire inchangé
   (mêmes libellés). La section de l'espace reste dépliée.
   Focus sur « Adresse du point à rejoindre » au dépliage (MC72-P-1).

## Journal

- 2026-09-30 : fiche créée par la coordination (moment A de la vague 7, décision R-39).
- 2026-09-30T15:14Z : **LIV-20260930-LANCE-P reçu** (session de P). Base vérifiée : branche `claude/chantier-p-equipe`
  créée depuis `origin/claude/cool-curie-c6snmd` = `7644a5a` (tête vérifiée par `git log`).
- 2026-09-30T15:29Z : **fait** — section « Mise en place de l'équipe » (`src/renderer/features/team-setup/**` :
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
- 2026-09-30T15:38Z : fusion de `origin/claude/cool-curie-c6snmd` (`7aa9666`) dans la branche (commit `4c1eab9`), sans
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
- 2026-09-30T18:49Z : **LIV-20260930-1845-P reçu** (déclencheur de la coordination, reçu à 18:39:20Z). Réponses P-1 à
  P-3 consignées ; fusion de `origin/claude/cool-curie-c6snmd` (`09cba6d`) sans conflit ; `welcomeActions` pas encore
  présent à `09cba6d` : P-2 attend l'assemblage suivant.
- 2026-09-30T18:49Z : **fait** — révocation des jetons de compte (P-1) dans l'étape 4 ; e2e complété (annulation sans
  effet, révocation confirmée, le point refuse ensuite le jeton de Bob sur `/v1/health`, nouveau jeton émis).
  Constat P-4 (fichier de K). **Vérifié** : e2e `team-setup.spec.ts` réussi ; `npm run verify` : voir la ligne suivante.
  **Reste** : P-2 (après l'assemblage avec `welcomeActions`, et vérification de `sync.join` sans espace ouvert), LK6-1.
- 2026-09-30T18:49Z : `npm run verify` sur l'assemblage (`09cba6d` + P) : **vert** (vitest 156 fichiers réussis, 1 ignoré ;
  1 886 tests réussis, 7 ignorés ; e2e 77 réussis, 1 ignoré).
  **Compte rendu de tour** — fait : révocation (P-1), fusion `09cba6d` ; vérifié : `verify` vert, e2e de P réussi ;
  reste : P-2 (après `welcomeActions`), P-4 (K), intégration de « Rejoindre » après LK6-1, Windows non vérifié.
- 2026-09-30T19:03Z : **LIV-20260930-1905-P reçu** (déclencheur reçu à 18:55:09Z). **Fait** : l'e2e `team-setup.spec.ts`
  choisit son cas selon l'entrée de O dans le menu (« Point sur ce poste ») : présente → aucun message d'attente, le
  renvoi « Ouvrir l'hébergement du point » mène à la section de O ; absente → message d'attente, aucun renvoi.
  **Vérifié** : e2e réussi sur ma branche (cas « absente ») et dans un worktree jetable fusionnant
  `origin/claude/chantier-o-hebergement` (`2331c66`, cas « présente », fusion non poussée, worktree retiré) ;
  `npm run verify` sur ma branche : vert (1 886 tests réussis, 7 ignorés ; e2e 77 réussis, 1 ignoré).
- 2026-09-30T21:51Z : **LIV-20260930-2130-P reçu** (déclencheur à 21:38:22Z) ; assemblage `c893e7b` fusionné (avance rapide).
  **Fait** : MC11-P-2 (« Rejoindre une équipe » dans `welcomeActions`, accueil sans espace ouvert), MC10-P-3 (texte
  de « Rejoindre » selon l'emplacement et l'étape qui échoue), MC10-P-5 (types `password` et sous-dossier proposé par
  « Choisir… » vérifiés par l'e2e), MC10-P-6 (bouton de copie retiré : presse-papiers refusé par le shell, P-8), MC10-P-7
  (bornes tirées du refus de zod), MC11-P-1 (heures corrigées : 15:50Z, 15:55Z, 16:25Z, 18:45Z, 19:05Z, 19:10Z, 19:15Z,
  19:40Z remplacées par l'heure réelle des commits qui les contiennent, 15:29Z, 15:38Z, 18:49Z, 19:03Z ; les heures
  d'origine étaient estimées, pas lues par `date -u` : erreur de restitution). Questions P-8, P-9.
  **Vérifié** (heures lues par `date -u`) : e2e `team-setup.spec.ts` réussi, dont « Rejoindre » depuis l'accueil
  d'un second profil : refus du jeton révoqué, puis état téléchargé, restauré et ouvert (espace « Équipe »), échec
  suivant du coffre notifié ; `npm run verify` terminé à 21:51Z : **vert** (vitest 2 120 tests réussis, 29 ignorés ;
  e2e 89 réussis) ; `node scripts/controle/check-overlaps.mjs --chantier P` (après `git fetch --all --prune`) :
  0 bloquant nouveau, 0 connu ; 3 « à examiner » (ligne `TECH.precablage-vague7` sur `team-setup/index.tsx`, cédé à
  P selon NOUVEAU-V7-15 ; UC-36 et UC-42 partagés sans découpage au registre) ; verdict « vérification incomplète »
  (chantiers clos sans base commune).
  **Limites** : coffre indisponible (inscription après « Rejoindre » non exercée) ; Windows non vérifié.
  **Reste** : P-4 (K), P-8, P-9.
- 2026-09-30T23:38Z : **LIV-20260930-2345-P reçu** (déclencheur à 23:28:44Z) ; assemblage `7ecc59a` fusionné (avance rapide, 23:29Z).
  **Fait** : MC12-P-1 — champ « Jeton du compte de ce poste » (étape 5) toujours rendu, désactivé avec sa raison quand
  le coffre est indisponible (choix réversible, à revoir) ; l'e2e contrôle son type `password` sans condition, et son
  état (désactivé sans coffre, actif sinon). MC12-P-3 (facultatif) : message de refus aligné sur le libellé
  (« Dossier où placer l'espace rejoint »). Libellé sur l'enregistrement du jeton (MC12-P-2) : inchangé, en attente de
  la réponse de K à P-9.
  **Vérifié** : mutation « étape 5 en `type="text"` » détectée par l'e2e (« Expected: "password" / Received: "text" »),
  fichier restauré ; e2e `team-setup.spec.ts` réussi ; `npm run verify` terminé à 23:38Z : **vert** (vitest 193
  fichiers réussis, 1 ignoré ; 2 157 tests réussis, 29 ignorés ; e2e 89 réussis, 1 ignoré) ;
  `check-overlaps --chantier P` (après `git fetch --all --prune`) : 0 bloquant ; 3 « à examiner » inchangés.
  **Reste** : P-4 et P-9 (K), P-8 (coordination) ; Windows non vérifié ; inscription non exercée (coffre).
- 2026-10-01T00:28Z : **LIV-20261001-0045-P reçu** (déclencheur à 00:19:58Z) ; assemblage `b44cce0` fusionné (avance rapide, 00:20Z).
  **Fait** : P-4 corrigé par K constaté dans `b44cce0` (`revokeAccountToken` lit la réponse du point) ; e2e rétabli :
  seconde révocation → « Aucun jeton actif pour Bob » ; P-4 passée à « traitée ». P-9 non corrigé à `b44cce0`
  (`s.setToken` hors du bloc qui complète le message, `sync/index.ts:263`) : MC12-P-2 attend toujours.
  **Vérifié** : e2e `team-setup.spec.ts` réussi ; `npm run verify` terminé à 00:28Z : **vert** (2 176 tests réussis,
  29 ignorés ; e2e 89 réussis, 1 ignoré) ; `check-overlaps --chantier P` : 0 bloquant, 3 « à examiner » inchangés.
  **Reste** : P-8 (coordination), P-9 (K) ; à la recette Windows : champ du jeton de l'étape 5 actif, enregistrement du
  jeton et inscription (MC13-P-1).
- 2026-10-01T01:28Z : **LIV-20261001-0125-P reçu** (déclencheur à 01:27:49Z) ; assemblage `cde9ca3` fusionné (avance rapide, 01:28Z).
  MC14-P-1 pris en compte : le statut d'une demande adressée à la coordination est désormais laissé à la coordination
  (P-4 : correctif de K `5dea828`, statut tenu par la coordination). Aucun changement de code ; P-9 livrée à K (LK10),
  MC12-P-2 l'attend. **Reste** : P-8 (coordination), P-9 (K), recette Windows (coffre disponible, MC14-P-2).
  **Vérifié** : `npm run verify` sur `cde9ca3` + fiche, terminé à 01:36Z : **vert** (2 190 tests réussis, 29 ignorés ;
  e2e 90 réussis) ; `check-overlaps --chantier P` : 0 bloquant.
- 2026-10-01T07:29Z : **LIV-20261001-0230-P reçu** (déclencheur à 07:29:27Z) ; assemblage fusionné (tête `96e1642`, plus
  récente que `45e3c65`, avance rapide). P-9 corrigé par K (`c9c099c` : `configure`, `setToken` et `register` dans le
  bloc qui complète le message de `sync.join`) : le texte de « Rejoindre » est exact (MC12-P-2, aucun changement de
  texte). **Fait** : l'e2e exige désormais le message complet après la jonction depuis l'accueil (« … mais ce poste n'est
  pas inscrit : inscrivez-le depuis « Point de synchronisation » »). Statuts de P-8 et P-9 laissés à la coordination.
  **Vérifié** : e2e `team-setup.spec.ts` réussi ; `npm run verify` terminé à 07:39Z : **vert** (2 202 tests réussis,
  29 ignorés ; e2e 91 réussis) ; `check-overlaps --chantier P` : 0 bloquant.
  **Reste** : P-8 (coordination) ; recette Windows (coffre disponible : champ de l'étape 5, enregistrement du jeton,
  inscription).
- 2026-10-01T09:56Z : **LIV-20261001-0910-P reçu** (déclencheur à 09:56:31Z) ; assemblage fusionné (avance rapide). P-9 passée
  « répondue » (MC16-P-2, sur demande de la coordination). Aucun changement de code. MC16-P-3 (coffre disponible) :
  recette Windows. **Reste** : P-8 (coordination).
  **Vérifié** : `npm run verify` sur `79f6d36` + fiche, terminé à 10:06Z : **vert** (2 227 tests réussis, 29 ignorés ;
  e2e 91 réussis) ; `check-overlaps --chantier P` : 0 bloquant.
- 2026-10-01T11:48Z : **LIV-20261001-1200-P reçu** (déclencheur à 11:47:44Z) ; assemblage fusionné (avance rapide). P-8 passée
  « répondue » (sur demande de la coordination). Bouton « Copier le jeton » **non rebranché** (consigne : attendre la
  levée de MC17-P8-1, P8-2, P8-4). Aucun changement de code. **Reste** : rebrancher « Copier le jeton »
  (`shell.copySecret`, effacement par `shell.clearCopiedSecret` à la fermeture du panneau) sur nouvel avis ; recette
  Windows (coffre disponible).
  **Vérifié** : `npm run verify` sur `6221106` + fiche, terminé à 11:57Z : **vert** (2 268 tests réussis, 30 ignorés ;
  e2e 93 réussis) ; `check-overlaps --chantier P` : 0 bloquant.
- 2026-10-01T13:36Z : **LIV-20261001-1330-P reçu** (déclencheur à 13:25:25Z) ; assemblage `dc65187` fusionné (avance
  rapide, 13:25Z). **Fait** : « Copier le jeton » rebranché (ADR-P1 point 9) par `shell.copySecret` ; effacement par
  `shell.clearCopiedSecret` à la fermeture ; message pour `UNSUPPORTED` ; avertissement sur l'historique gardé.
  **Vérifié** (`HOME` et `XDG_*` redirigés vers un dossier temporaire du bac à sable) : e2e `team-setup.spec.ts` réussi
  — copie (presse-papiers du système = jeton, lu par le processus principal), fermeture → presse-papiers vide et message
  « effacé » ; copie puis presse-papiers remplacé → rien n'est effacé, message dit ; `npm run verify` terminé à 13:36Z :
  **vert** (2 311 tests réussis, 30 ignorés ; e2e 94 réussis, 1 ignoré) ; `check-overlaps --chantier P` (vers 13:36Z, heure non relevée : MC19-P-4) : 0 bloquant.
  **Limites** : effacement automatique au délai (60 s) non exercé par l'e2e de P (garanti et testé par la coordination) ;
  message `UNSUPPORTED` non exercé (seulement hors Electron) ; Windows non vérifié. **Reste** : recette Windows.
- 2026-10-01T15:21Z : **LIV-20261001-1500-P reçu** (déclencheur à 15:00:57Z) ; assemblage `20825d9` fusionné (avance
  rapide, 15:01Z). **Fait** : MC19-P-1 — l'e2e ferme la fenêtre du jeton par Échap, croix et fond (jeton du compte de ce
  poste) et vérifie chaque fois presse-papiers et sélection vides et le message « effacé » ; MC19-P-2 — messages extraits
  dans `copy-messages.ts` (fonctions pures), test `tests/integration/team-setup-messages.test.ts` (`UNSUPPORTED`,
  autre échec, résultat de l'effacement) ; MC19-P-3 — l'e2e lit aussi `clipboard.selection` sous Linux (la lecture
  précédente prenait l'argument pour rien : corrigé) ; MC19-P-4 — P-8 complétée (fait, historique). En plus : la
  fermeture efface aussi après une seconde copie en échec si une première copie avait réussi (`copiedOnce`, information
  MC19-P-5 côté écran).
  **Vérifié** (`HOME`, `XDG_*`, `npm_config_cache` redirigés) : mutation « fermeture par Échap/croix/fond sans
  effacement » détectée par l'e2e (presse-papiers non vide), fichier restauré ; `npm run check` vert (vitest 210
  fichiers réussis, 1 ignoré ; 2 334 tests réussis, 30 ignorés), puis `npm run test:e2e` terminé à 15:21Z : 95 réussis,
  1 ignoré (le `verify` d'un seul tenant a été coupé par le délai de ma commande pendant les e2e, à 15:14Z : relancé en
  deux temps) ; `check-overlaps --chantier P` à 15:21Z : 0 bloquant.
  **Reste** : recette Windows (coffre disponible).
- 2026-10-01T17:00Z : **LIV-20261001-1650-P reçu** (déclencheur à 16:48:41Z) ; assemblage `d0d6e65` fusionné (avance
  rapide, 16:49Z). **Fait** : MC20-P-1 — suivi des copies extrait en réducteur pur (`trackCopy`, `clearsOnClose`),
  branché dans l'écran, testé en unitaire (copie réussie puis copie en échec → effacement ; fermeture → remise à zéro) ;
  MC20-P-2 — note précédente retirée à l'émission d'un nouveau jeton, l'e2e vérifie son absence avant chaque fermeture,
  variable renommée ; MC20-P-3 (1) — sélection lue après « autre contenu ».
  **Vérifié** (`HOME`, `XDG_*`, `npm_config_cache` redirigés) : mutation du réducteur (copie en échec remettant à
  zéro) détectée par le test unitaire ; e2e `team-setup.spec.ts` réussi ; `npm run check` terminé à 16:54Z : vert
  (vitest 212 fichiers réussis, 1 ignoré ; 2 352 tests réussis, 30 ignorés) ; `npm run test:e2e` terminé à 17:00Z :
  95 réussis, 1 ignoré ; `check-overlaps --chantier P` à 17:00Z : 0 bloquant.
  **Reste** : recette Windows (coffre disponible).
- 2026-10-01T18:50Z : **LIV-20261001-1835-P reçu** (déclencheur à 18:33:57Z) ; assemblage `5a1d5a5` fusionné (avance
  rapide, 18:34Z). **Fait** : MC21-P-1 — déroulé copie / fermeture déplacé dans `TokenCopyFlow` (`copy-messages.ts`,
  sans React, shell injecté) ; l'écran n'appelle plus que `copyFlow.copy` et `copyFlow.close` ; 4 tests avec un shell
  simulé (copie réussie puis en échec → effacement appelé ; aucune copie réussie → pas d'appel ; remise à zéro ;
  `UNSUPPORTED` et échec de l'effacement).
  **Vérifié** (`HOME`, `XDG_*`, `npm_config_cache` redirigés) : les trois mutations de la revue transposées au déroulé
  (effacement toujours demandé ; suivi remis à zéro sur un échec ; pas de remise à zéro à la fermeture) détectées
  (2, 1 et 1 tests en échec), fichier restauré ; `npm run test:e2e` terminé à 18:45Z : 95 réussis, 1 ignoré (dont
  `team-setup.spec.ts`) ; `npm run check` : un premier passage (18:39Z) a échoué sur
  `tests/unit/formats-conversion.test.ts` (« entrée introuvable : aucun dossier temporaire laissé », attendu 1, reçu 0 ;
  fichier hors de P, cause non établie, peut-être un autre test qui crée un dossier temporaire en même temps), réussi
  seul ensuite ; second passage complet terminé à 18:49Z : vert (vitest 213 fichiers réussis, 1 ignoré ; 2 362 tests
  réussis, 30 ignorés) ; `check-overlaps --chantier P` à 18:50Z : 0 bloquant.
  **Pour la coordination** (information, hors de P) : échec intermittent observé une fois de
  `formats-conversion.test.ts` sous `npm run check`, non reproduit. **Reste** : recette Windows (coffre disponible).
- 2026-10-01T20:26Z : **LIV-20261001-2015-P reçu** (déclencheur à 20:15:20Z) ; assemblage `7d2622cb` fusionné (avance
  rapide, 20:15Z). **Fait** : MC23-P-1 — l'e2e fait échouer une seconde copie dans l'application réelle (écriture du
  presse-papiers du processus principal refusée une fois par `app.evaluate` ; le module de la coordination garde la
  référence à l'objet `clipboard` d'Electron et appelle `writeText` à chaque copie), vérifie « Copie impossible », le
  premier jeton encore dans le presse-papiers, puis, après la fermeture, presse-papiers et sélection vides et la note
  « effacé ». MC23-P-2 : transmis à L par la coordination.
  **Vérifié** (`HOME`, `XDG_*`, `TMPDIR`, `npm_config_cache` redirigés) : mutation exacte de la revue (PC1 :
  `const note = copy?.ok ? await copyFlow.close() : null;`) détectée par l'e2e (ligne 212, note « effacé » absente),
  fichier restauré ; `npm run check` terminé à 20:20Z : vert (vitest 215 fichiers réussis, 1 ignoré ; 2 370 tests
  réussis, 34 ignorés) ; `npm run test:e2e` terminé à 20:26Z : 95 réussis, 1 ignoré ; `check-overlaps --chantier P` à
  20:26Z : 0 bloquant. **Reste** : recette Windows (coffre disponible).
- 2026-10-01T21:39Z : **LIV-20261001-2130-P reçu** (déclencheur à 21:30:11Z) ; assemblage `c194e8b1` fusionné (avance
  rapide, 21:30Z). Aucune relance ; aucun changement de code. **Vérifié** (`HOME`, `XDG_*`, `TMPDIR`, `npm_config_cache`
  redirigés) : `npm run check` terminé à 21:34Z : vert (2 373 tests réussis, 34 ignorés) ; `npm run test:e2e` terminé à
  21:39Z : 95 réussis, 1 ignoré ; `check-overlaps --chantier P` à 21:39Z : 0 bloquant. Disponible.
  **Reste** : recette Windows (coffre disponible : champ de l'étape 5, enregistrement du jeton, inscription).
- 2026-10-01T22:32Z : **LIV-20261001-2225-P reçu** (déclencheur à 22:23:23Z) ; assemblage `2ffbfbfc` fusionné (avance
  rapide, 22:23Z). Aucune relance ; aucun changement de code. **Vérifié** (`HOME`, `XDG_*`, `TMPDIR`, `npm_config_cache`
  redirigés) : `npm run check` terminé à 22:27Z : vert (2 393 tests réussis, 34 ignorés) ; `npm run test:e2e` terminé à
  22:32Z : 95 réussis, 1 ignoré ; `check-overlaps --chantier P` à 22:32Z : 0 bloquant. Disponible.
  **Reste** : recette Windows (coffre disponible).
- 2026-10-01T23:57Z : **LIV-20261001-2355-P reçu** (lu à 23:57Z ; déclencheur à 23:57:04Z) ; assemblage `149bafb7` fusionné
  (avance rapide). Aucune relance ; MC26-P-1 (chronologie) noté : l'heure de réception est désormais celle de la lecture.
  Aucun changement de code. **Vérifié** (`HOME`, `XDG_*`, `TMPDIR`, `npm_config_cache` redirigés) : `npm run check`
  terminé le 2026-10-02 à 00:01Z : vert (2 421 tests réussis, 34 ignorés) ; `npm run test:e2e` terminé à 00:07Z :
  96 réussis, 1 ignoré ; `check-overlaps --chantier P` à 00:07Z : 0 bloquant. Disponible.
  **Reste** : recette Windows (coffre disponible).
- 2026-10-02T01:21Z : **LIV-20261002-0119-P reçu** (lu à 01:21Z ; déclencheur à 01:21:19Z) ; assemblage `b4ddbcc8` fusionné
  (avance rapide). Aucune relance ; MC27-P-1 noté (`verify` passé en deux commandes, `check` puis `test:e2e`, même
  enchaînement que `package.json`). Aucun changement de code. **Vérifié** (`HOME`, `XDG_*`, `TMPDIR`,
  `npm_config_cache` redirigés) : `npm run check` terminé à 01:25Z : vert (2 421 tests réussis, 34 ignorés) ;
  `npm run test:e2e` terminé à 01:31Z : 96 réussis, 1 ignoré ; `check-overlaps --chantier P` à 01:31Z : 0 bloquant.
  Disponible. **Reste** : recette Windows (coffre disponible).
- 2026-10-02T02:19Z : **LIV-20261002-0217-P reçu** (lu à 02:19Z ; déclencheur à 02:19:13Z) ; assemblage `6e3e7a9b` fusionné
  (avance rapide). Aucune relance ; aucun changement de code. **Vérifié** (`HOME`, `XDG_*`, `TMPDIR`,
  `npm_config_cache` redirigés) : `npm run check` terminé à 02:23Z : vert (2 422 tests réussis, 34 ignorés) ;
  `npm run test:e2e` terminé à 02:29Z : 96 réussis, 1 ignoré ; `check-overlaps --chantier P` à 02:29Z : 0 bloquant.
  Disponible. **Reste** : recette Windows (coffre disponible).
- 2026-10-02T03:11Z : **LIV-20261002-0310-P reçu** (lu à 03:11Z ; déclencheur à 03:11:28Z) ; assemblage `c29515d3` fusionné
  (avance rapide). Aucune relance ; aucun changement de code. **Vérifié** (`HOME`, `XDG_*`, `TMPDIR`,
  `npm_config_cache` redirigés) : `npm run check` terminé à 03:15Z : vert (2 422 tests réussis, 34 ignorés) ;
  `npm run test:e2e` terminé à 03:21Z : 96 réussis, 1 ignoré ; `check-overlaps --chantier P` à 03:21Z : 0 bloquant.
  Disponible. **Reste** : recette Windows (coffre disponible).
- 2026-10-02T13:52Z : **LIV-20261002-1400-P reçu** (lu à 13:52Z ; déclencheur à 13:51:38Z) ; assemblage `7bf287d` et plus
  récent fusionné (version 0.8.0). **Fait** (§4.2 de l'audit de recette Windows) : `team-setup.spec.ts` lit l'état du
  coffre rendu par l'application (étape 5, `sync.status`) et en fait dépendre ses attentes, strictes dans les deux cas :
  coffre indisponible → texte exact de l'état (jeton et inscription impossibles), champ « Jeton du compte de ce poste »
  désactivé, après « Rejoindre » depuis l'accueil la notification exacte « … mais ce poste n'est pas inscrit … » ; coffre
  disponible → texte exact « aucun jeton sur ce poste / poste non inscrit au point », champ actif, après « Rejoindre »
  l'écran « Point de synchronisation » affiche « poste inscrit » et aucune notification « Rejoindre une équipe ».
  Aucune autre attente des parcours de P ne suppose un coffre absent. Libellés « Mise en place de l'équipe » et
  « Rejoindre une équipe depuis ce poste » **inchangés** (parcours J et K de la recette).
  **Vérifié** (`HOME`, `XDG_*`, `TMPDIR`, `npm_config_cache` redirigés) : e2e `team-setup.spec.ts` réussi (branche
  « coffre indisponible ») ; `npm run check` terminé à 13:57Z : vert (2 525 tests réussis, 34 ignorés) ;
  `npm run test:e2e` terminé à 14:03Z : 97 réussis, 1 ignoré ; `check-overlaps --chantier P` à 14:03Z : 0 bloquant.
  **Limite** : la branche « coffre disponible » n'est pas exercée dans le conteneur ; elle est à prouver à la recette
  Windows. **Reste** : recette Windows.
- 2026-10-02T15:32Z : **LIV-20261002-1530-P reçu** (lu à 15:32Z ; déclencheur à 15:32:06Z) ; assemblage `1f3c2caf` fusionné.
  **Fait** : MC33-P-1 — branche « coffre disponible » corrigée et **réellement exercée sous Linux** : aucun changement du
  produit ; le parcours attribue d'abord à Bob, par l'écran « Membres et rôles » de K (onglet « Attributions »), le rôle
  « Administrateur » sur tout l'espace avant la sauvegarde qui sert d'état initial au point (sans rôle, le refus par
  défaut lui cache le point de synchronisation : constaté lors de l'essai), puis, sur le poste qui rejoint, choisit le
  compte Bob comme le ferait la personne (« Choisir mon compte », « Utiliser ce compte ») avant de lire « poste inscrit ».
  MC33-P-3 — un observateur des notifications, posé juste avant le clic sur « Rejoindre l'équipe », relève toute
  notification « Rejoindre une équipe » apparue pendant toute l'attente (même retirée ensuite ; celles déjà affichées
  au départ, comme le refus 403 précédent, sont exclues) : liste vide exigée dans la branche « coffre disponible », la
  notification exacte exigée dans l'autre. MC33-P-4 — l'état du coffre est lu dans chaque instance : étape 5 pour la
  première, `sync.node` (toujours permise, sans compte choisi) pour la seconde, qui attend `registered` ou
  `unavailable` (fin de la jonction). Avec `POS_P_COFFRE=1`, la seconde instance est lancée par `launchAvecCoffre` de Q
  (`tests/qualite/aides.ts`, lu seulement) et la branche « coffre disponible » est exigée.
  **Limite (MC33-P-2)** : le chargeur Electron de Playwright impose `--password-store=basic` ; avec `launch`
  (`tests/e2e/app.ts`), aucun parcours ne voit de coffre sous Linux, trousseau ou non. La première instance (qui a besoin
  du processus principal : dialogues, presse-papiers) reste donc « coffre indisponible » sous Linux ; sous Windows, elle
  verra le coffre (DPAPI) et suivra sa branche « coffre disponible » (étape 5 : texte exact, champ actif), non exercée ici.
  **Passage « coffre disponible » sous Linux** (poste de test seulement, jamais une dépendance du produit ; `gnome-keyring`,
  `libsecret-tools` et `dbus` installés sur le conteneur) : dossier temporaire court `/tmp/pos-p-XXXXXX` pour `HOME`,
  `XDG_*` (dont `XDG_RUNTIME_DIR` en 700), `TMPDIR`, `npm_config_cache` ; `dbus-run-session -- sh <script>` où le
  script déverrouille un trousseau jetable (`gnome-keyring-daemon --unlock --components=secrets`), crée la collection
  par `secret-tool store`, puis lance `XDG_CURRENT_DESKTOP=GNOME POS_P_COFFRE=1 node scripts/run-e2e.mjs
  tests/e2e/team-setup.spec.ts` ; dossier retiré ensuite (même méthode que `tests/qualite/avec-trousseau.sh`, que P ne
  modifie pas).
  **Vérifié** : passage avec trousseau : **1 réussi** (branche « coffre disponible » prise : assertion
  `withVaultLauncher` ; capture `team-setup-04` : « jeton enregistré sur ce poste pour cette adresse », compte Bob) ; un
  premier essai avait échoué (Bob sans rôle : « Voir le point de synchronisation » refusé), d'où l'attribution ci-dessus ;
  sans trousseau : 1 réussi (branche « coffre indisponible », inchangée et stricte) ; `npm run check` terminé à 15:42Z :
  vert (2 538 tests réussis, 34 ignorés) ; `npm run test:e2e` terminé à 15:48Z : 97 réussis, 1 ignoré ;
  `check-overlaps --chantier P` à 15:48Z : 0 bloquant. Après ces passages, seul le commentaire d'en-tête du parcours a
  changé : `npm run typecheck` et le parcours rejoués (1 réussi, 15:48Z). Libellés des parcours J et K inchangés.
  **Reste** : recette Windows.
- 2026-10-02T17:23Z : **LIV-20261002-1800-P reçu** (lu à 17:23Z ; déclencheur à 17:23:41Z) ; assemblage `64b33c0a` fusionné.
  **En attente (point 1, épinglage O-3)** : à `64b33c0a`, K n'expose aucune fonction de normalisation de l'empreinte du
  certificat (avec ou sans deux-points) : ni dans `src/core/contracts/api/sync.ts` (schéma `/^[0-9a-f]{64}$/i`
  seulement), ni dans `src/core`, ni sur `origin/claude/chantier-k-collaboration` (`f8b627da`) ; conformément à la
  consigne, le champ « Empreinte du certificat du point » de « Rejoindre une équipe » et son parcours HTTPS autosigné
  attendent cette fonction (rien de recopié).
  **Fait** : MC35-P-1 — coffre exigé dans la seconde instance si le lancement est « avec coffre » **ou** si la première
  instance l'a lu disponible (Windows) ; MC35-P-2 — seconde instance arrêtée dans un `finally` ; MC35-P-3 — rôle de Bob
  réduit à une copie du préréglage « Observateur » (toutes les lectures, aucune écriture), créée et attribuée sur tout
  l'espace par l'écran de K : suffisant pour voir le point (`sync.status` est une lecture).
  **Vérifié** : parcours `team-setup.spec.ts` sans trousseau : 1 réussi (branche « coffre indisponible ») ; avec
  trousseau réel et `POS_P_COFFRE=1` (méthode de l'entrée précédente) : 1 réussi (branche « coffre disponible ») ;
  `npm run check` terminé à 17:29Z : vert (2 585 tests réussis, 34 ignorés) ; `npm run test:e2e` terminé à 17:35Z :
  97 réussis, 1 ignoré ; `check-overlaps --chantier P` à 17:35Z : 0 bloquant (`HOME`, `XDG_*`, `TMPDIR`,
  `npm_config_cache` redirigés). **Reste** : épinglage (après la fonction de K) ; recette Windows.
- 2026-10-03T17:40Z : **LIV-20261003-1739-P reçu** (lu à 17:40Z ; déclencheur à 17:40:33Z) ; assemblage `0cc98c45` fusionné.
  **Fait** : MC36-P-1 — champ « Empreinte du certificat du point (facultatif) » dans « Rejoindre une équipe » (accueil et
  section), fonction et message de K importés (ADR-P1 point 11) ; parcours e2e : point HTTPS à certificat autosigné
  (produit par `deploy/point/generer-certificat.sh`, même état initial), jeton de Bob émis par ce point ; empreinte
  illisible → message exact du contrat, aucun appel ; sans empreinte → refus (certificat autosigné), accueil gardé ;
  bonne empreinte sous la forme d'OpenSSL (« AB:CD:… », majuscules) → espace « Équipe » ouvert, jonction finie
  (`sync.node` : `registered` ou `unavailable` selon le coffre). MC36-P-2 — fenêtre du rôle sans « écriture » ni
  « administration », et, dans la branche « coffre disponible », une écriture (`projects.create`) refusée à Bob
  (`FORBIDDEN`). MC36-P-3 — tête de K lue après `git fetch --all --prune` : `b182f61f` (17:53Z) ; la référence
  `f8b627da` de l'entrée du 2026-10-02 était une référence locale périmée (fetch non fait), la conclusion d'alors
  restait vraie.
  **Vérifié** : mutation « empreinte non transmise à `sync.join` » détectée (jonction HTTPS en échec), fichier restauré ;
  parcours sans trousseau : 1 réussi ; avec trousseau réel et `POS_P_COFFRE=1` : 1 réussi ; `npm run check` terminé à
  17:48Z : vert (2 621 tests réussis, 34 ignorés) ; `npm run test:e2e` terminé à 17:53Z : 97 réussis, 1 ignoré ;
  `check-overlaps --chantier P` à 17:53Z : 0 bloquant. **Reste** : recette Windows.
- 2026-10-03T19:46Z : **LIV-20261003-1935-P reçu** (lu à 19:35Z ; déclencheur à 19:35:12Z) ; assemblage `aacc2244` fusionné.
  **Fait** : MC38-P-1 — parcours HTTPS : empreinte bien formée mais différente (dernier caractère changé) → bandeau du
  refus d'épinglage (« … n'a pas l'empreinte épinglée sur ce poste … Rien n'a été envoyé (ni jeton ni donnée). »), sans
  refus de format, accueil gardé ; MC38-P-3 — étape « sans empreinte » : aucune alerte « Paramètres refusés », bandeau
  « Point injoignable » (refus du transport), accueil gardé ; MC38-P-2 — (a) permissions du rôle « Observateur » lues par
  `access.roles` : exactement `[{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }]` ; (b, c) dans
  les deux branches (avec ou sans coffre), Bob choisit son compte puis `projects.create` est refusé avec `FORBIDDEN` et le
  message « le compte « Bob » n'a pas la permission » (pas « aucun compte choisi »). MC38-P-4 : à K.
  **Vérifié** : mutation de la revue MP4 (`preset:valideur` sous le nom « Observateur ») détectée par la vérification
  d'API, fichier restauré ; parcours sans trousseau : 1 réussi ; avec trousseau réel et `POS_P_COFFRE=1` : 1 réussi ;
  `npm run check` terminé à 19:40Z : vert (2 661 tests réussis, 34 ignorés) ; `npm run test:e2e` terminé à 19:45Z :
  97 réussis, 1 ignoré ; `check-overlaps --chantier P` à 19:45Z : 0 bloquant. **Reste** : recette Windows.
- 2026-10-03T20:19Z : **LIV-20261003-2012-P reçu** (lu à 20:10Z ; déclencheur à 20:10:14Z) ; assemblage `15ed6492` fusionné
  (avance rapide). Aucune relance ; MC39-P-1 et MC39-P-2 notés. Aucun changement de code. **Vérifié** (`HOME`, `XDG_*`,
  `TMPDIR`, `npm_config_cache` redirigés) : `npm run check` terminé à 20:13Z : vert (2 662 tests réussis, 34 ignorés) ;
  `npm run test:e2e` terminé à 20:19Z : 97 réussis, 1 ignoré ; `check-overlaps --chantier P` à 20:19Z : 0 bloquant.
  Disponible. **Reste** : recette Windows.
- 2026-10-03T21:32Z : **LIV-20261003-2120-P reçu** (lu à 21:22Z ; déclencheur à 21:21:57Z) ; assemblage `0789d891` fusionné.
  **Fait** : MC40-S-3 (transition K×P, choix réversible de la coordination) — étape « sans empreinte » du parcours HTTPS :
  `toContainText(/Point injoignable|Certificat du point non reconnu \(/)`, commentée « transition K×P (MC40-S-3),
  resserrée sur le message de K après l'intégration commune » ; aucune autre attente changée.
  **Vérifié** : (1) sur ma branche (assemblage `0789d891` + P) : `team-setup.spec.ts` 1 réussi (21:22Z) ; (2) sur une
  fusion locale non poussée de `origin/claude/chantier-k-collaboration` (`d85ed883`, commit d'essai `69bddadf` dans un
  worktree jetable, retiré ensuite) : construction 0, `team-setup.spec.ts` 1 réussi (code 0, 21:23Z) ; dans la même
  fusion, l'attente resserrée sur le seul « Certificat du point non reconnu ( » : 1 réussi (le message de K est bien
  celui affiché) ; `npm run check` terminé à 21:27Z : vert (2 664 tests réussis, 34 ignorés) ; `npm run test:e2e`
  terminé à 21:32Z : 97 réussis, 1 ignoré ; `check-overlaps --chantier P` à 21:32Z : 0 bloquant. **Reste** : resserrer
  l'attente sur le message de K après l'intégration commune (relance annoncée) ; recette Windows.
- 2026-10-03T22:26Z : **LIV-20261003-2220-P reçu** (lu à 22:16Z ; déclencheur à 22:15:16Z) ; assemblage `19a0a170` (K
  `6835ace` compris) fusionné. **Fait** : MC41-P-1 — fin de la transition MC40-S-3 : l'étape « sans empreinte » attend le
  seul message de K, `toContainText('Certificat du point non reconnu (')` ; branche « Point injoignable » et commentaire
  de transition retirés. MC41-P-2, P-3 : notés.
  **Vérifié** : `team-setup.spec.ts` sur l'assemblage + P : 1 réussi (22:17Z) ; `npm run check` terminé à 22:20Z : vert
  (2 674 tests réussis, 34 ignorés) ; `npm run test:e2e` terminé à 22:26Z : 97 réussis, 1 ignoré ;
  `check-overlaps --chantier P` à 22:26Z : 0 bloquant (`HOME`, `XDG_*`, `TMPDIR`, `npm_config_cache` redirigés).
  **Reste** : recette Windows.
- 2026-10-05T10:41Z : **LIV-20261005-1015-P reçu** (lu à 10:41Z ; déclencheur à 10:40:51Z). Noté : transfert CH-48 au chantier U
  (`Welcome.tsx`, `welcome-actions.tsx`, `navigation.tsx`, `WorkspaceLayout.tsx`, `styles.css`, `components/**`,
  essai `welcome-actions.test.ts`) ; fichiers de P inchangés. Proposition R7 (mode compact de `JoinWizard` à l'accueil,
  e2e de l'accueil) : rien à faire avant la demande de la coordination ; `team-setup.spec.ts` reste à P. Aucun changement
  de code ; accusé non poussé (consigne), commité localement.
  Poussée finalement faite (crochet de fin de tour) après fusion de l'assemblage (`9ace63d7`) : `npm run check` terminé à
  10:47Z : vert (2 762 tests réussis, 36 ignorés) ; `npm run test:e2e` terminé à 10:54Z : 97 réussis, 1 ignoré ;
  `check-overlaps --chantier P` à 10:55Z : 0 bloquant (`HOME`, `XDG_*`, `TMPDIR`, `npm_config_cache` redirigés).
- 2026-10-05T14:32Z : **LIV-20261005-1430-P reçu** (lu à 14:18Z ; déclencheur à 14:18:22Z) ; assemblage `d29d65f8` fusionné.
  **Fait** (demande U-5, ADR-P1 point 12) : mode compact de `JoinWizard` pour `where="welcome"` — titre, une phrase
  (« Vous avez reçu une adresse et un jeton ? Rejoignez l'espace de votre équipe sur ce poste. », guide du ton de U) et
  le bouton « Rejoindre une équipe… », qui déplie le formulaire actuel (mêmes libellés). `team-setup.spec.ts` : à l'accueil,
  champ « Adresse du point à rejoindre » absent et bouton `aria-expanded="false"` avant le dépliage (seconde instance),
  dépliage aussi pour la troisième (point HTTPS). Libellés des parcours J et K de la recette : le formulaire garde ses
  libellés ; à l'accueil, un clic sur « Rejoindre une équipe… » est désormais nécessaire avant de le remplir.
  **Vérifié** : capture de l'accueil replié contrôlée ; parcours sans trousseau : 1 réussi ; avec trousseau réel et
  `POS_P_COFFRE=1` : 1 réussi ; `npm run check` terminé à 14:25Z : vert (2 773 tests réussis, 36 ignorés) ;
  `npm run test:e2e` terminé à 14:32Z : 99 réussis, 1 ignoré ; `check-overlaps --chantier P` à 14:32Z : 0 bloquant
  (`HOME`, `XDG_*`, `TMPDIR`, `npm_config_cache` redirigés). **Reste** : recette Windows.
- 2026-10-05T15:28Z : **LIV-20261005-1530-P reçu** (lu à 15:15Z ; déclencheur à 15:15:02Z) ; assemblage `0a52027c` fusionné.
  **Fait** : MC72-P-1 — au dépliage par la personne (« Rejoindre une équipe… »), le focus passe au champ « Adresse du
  point à rejoindre » (jamais à l'affichage de la section) ; l'e2e l'exige (`toBeFocused()`). MC72-P-3 — points de
  l'ADR-P1 remis dans l'ordre (1 à 12). MC72-P-2 : fait par la coordination.
  **Vérifié** : mutation « focus retiré » détectée (ligne 382, `toBeFocused`), fichier restauré ; `npm run check` terminé
  à 15:21Z : vert (2 781 tests réussis, 36 ignorés) ; `npm run test:e2e` terminé à 15:28Z : 101 réussis, 1 ignoré ;
  `check-overlaps --chantier P` à 15:28Z : 0 bloquant (`HOME`, `XDG_*`, `TMPDIR`, `npm_config_cache` redirigés).
  **Reste** : recette Windows.
- 2026-10-05T16:42Z : **LIV-20261005-1630-P reçu** (lu à 16:27Z ; déclencheur à 16:26:24Z) ; assemblage `1172911e` fusionné. MC73 :
  `b8c7f34` levé, noté. MC73-P-1 : `team-setup.spec.ts` vérifie qu'à l'affichage de l'onglet « Rejoindre une équipe »
  le champ « Adresse du point à rejoindre » n'a pas le focus (il reste sur l'onglet), après deux images et 50 ms.
  MC73-P-2 : noté (fichier de U). **Vérifié** : mutation « focus au montage » détectée (ligne 344,
  `not.toBeFocused`), fichier restauré ; `npm run check` terminé à 16:35Z : vert (2 827 réussis, 36 ignorés) ;
  `npm run test:e2e` terminé à 16:41Z : 102 réussis, 1 ignoré ; `check-overlaps --chantier P` à 16:41Z : 0 bloquant
  (verdict « incomplète » : chantiers A à E sans base commune dans ce clone). Environnement redirigé. **Reste** : recette Windows.
- 2026-10-05T17:37Z : **LIV-20261005-1740-P reçu** (lu à 17:25Z ; déclencheur à 17:25:42Z) ; assemblage `f82e8abf` fusionné. MC74 :
  `6058026` levé, MC74-P-1 sans action, noté. R-52 noté (règles 14 et 15) : estimations en heures ou en cycles ;
  aucune fonction nouvelle dans ce cycle ; les fonctions existantes de P reprennent déjà le code éprouvé du dépôt
  (schémas zod du contrat pour la validation, `normalizeCertificateSha256` de K, `shell.copySecret`) ; aucune adoption
  avant la réponse à Q-23. **Vérifié** : `npm run check` terminé à 17:30Z : vert (2 844 réussis, 36 ignorés) ;
  `npm run test:e2e` terminé à 17:37Z : 102 réussis, 1 ignoré ; `check-overlaps --chantier P` à 17:37Z : 0 bloquant
  (« incomplète » : chantiers A à E sans base commune dans ce clone). Environnement redirigé. **Reste** : recette
  Windows — **faite le 2026-10-07** (entrée suivante) ; restent la validation humaine (deux postes physiques entre
  eux, installateur) et le rejeu des cas qualité « à deux postes » en nominal.
- 2026-10-07 : **recette Windows de l'assemblage `afef7f9e` consignée** (agent de recette sous Windows, worktree
  `project-os-wt\k-retrait` ; rapport `project-os-wt\rapports\q-afef7f9e\rapport.txt`, journaux `qualite.log`,
  `qualite-reprise.log`, `parcours-pn-coffre.log`, `parcours-p-coffre-reprise.log`).
  **Résultats** : suite `tests/qualite` : 36 réussis / 1 ignoré attendu (`demarrage-manque.spec.ts:42`, skip
  volontaire non-Linux) / 0 échec. Parcours de P `tests/e2e/team-setup.spec.ts` avec coffre réel DPAPI
  (`POS_P_COFFRE=1`) : **réussi** — la branche « coffre disponible » a été exercée : étape 5 au texte « aucun jeton
  sur ce poste / poste non inscrit au point », champ du jeton actif ; seconde instance lancée par
  `launchAvecCoffre` : jonction complète depuis l'accueil, `sync.node` = `registered`, « poste inscrit » affiché,
  aucune notification d'échec ; émission et révocation des jetons, effacement du presse-papiers aux quatre
  fermetures et refus `FORBIDDEN` pour le compte observateur vérifiés. La section **épinglage HTTPS** a été exercée
  pour la première fois sous Windows : refus sans empreinte (certificat non reconnu), empreinte différente refusée
  sans rien envoyer, bonne empreinte → jonction et poste inscrit. Parcours N `tests/e2e/extensions-panels-droit.spec.ts`
  avec coffre réel : réussi. Isolation des profils vérifiée (coffre de chaque instance dans son bac à sable, profil
  et espaces réels du propriétaire intacts). Premier essai du parcours P en échec sur
  `deploy/point/generer-certificat.sh` (extraction CRLF sans `eol=lf`, apostrophe droit, conversion MSYS2 des
  arguments : écart E1 du script de test, **pas un défaut du produit** ; corrigé depuis par la coordination,
  `5a8cc062`).
  **Reste** : validation humaine — deux postes physiques entre eux (jamais essayés), installateur ; rejeu des cas
  qualité « à deux postes » en nominal.
