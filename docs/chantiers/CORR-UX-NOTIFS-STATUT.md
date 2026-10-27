# CORR-UX-NOTIFS-STATUT — Notifications qui recouvrent des commandes ; « Statut » proposé d'office

- **Branche** : `claude/corr-ux-notifs-statut` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-30 (réunions) et toute l'application (notifications) ; UC-39 (connexion à un outil)
- **État** : lancé le 2026-10-27 par ORCH (vague 38). Décision **D-50**.
- **Estimation** [H] : 1,5 à 3 $.

## Mission

Deux restes de la revue d'écrans V11c (`docs/revue/VERIFICATION_V11C_2026-10-27.md`, défaut n° 13 ; `docs/revue/PASSE_COMPLETE_2026-10-27.md` §6, décisions 5 et 6), tranchés par le propriétaire (D-50).

**A. Notifications (décision : « Disparition automatique »).** Constat de la revue : les notifications s'empilent en bas à droite « sans disparaître d'elles-mêmes » et recouvrent des commandes (bouton « Retirer », champ « Nouveau point », bouton « Exporter », bandeau « Marquer la réunion comme tenue »). **Mais** `src/renderer/components/toast.tsx` retire déjà succès et informations après 3,5 s (R9, chantier U) et garde les erreurs jusqu'à leur fermeture (R-51) ; la revue note elle-même « à confirmer sur écran réel » et que les captures e2e peuvent masquer `.toasts`. **Commence par reproduire sur l'application réelle** (pilotes de `docs/revue/captures-v11/scripts/`, `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>` ; lis les captures) : quelles notifications restent, de quel ton (succès, information, **erreur** ?), combien de temps, et lesquelles recouvrent une commande. Établis la cause réelle (minuterie qui ne part pas, erreurs de succès rendues comme erreurs, trois erreurs empilées, pilotes plus rapides que 3,5 s, ou simple recouvrement pendant la durée d'affichage). Corrige **la cause réelle**, dans l'esprit de la décision : succès et informations se ferment seuls (durée raisonnable, allongée si le texte est long ; mise en pause au survol et au focus clavier), les erreurs restent jusqu'à fermeture (R-51 ne change pas), et **aucune notification ne rend une commande inaccessible** (si une erreur persistante recouvre une commande, la zone des notifications doit laisser la commande atteignable : par exemple conteneur sans capture de clic hors des cartes, marge et réserve de défilement, décalage ; choisis le moindre changement et dis-le). Essais d'abord (rouges) : `tests/unit-web/toast*.test.ts*` (minuterie, pause, tons) ; e2e ciblé si l'écran change.

**B. « Statut » proposé d'office (décision : « Ne plus le proposer d'office »).** À la création d'une connexion à un outil (écran « Connecteurs », formulaires de source REST/descripteurs), le champ **« Statut »** est proposé d'office et, tant que la correspondance de valeurs n'est pas choisie, provoque **120 lignes en erreur** à la première synchronisation. Trouve où il est coché d'office (`src/renderer/features/connectors/sources/*`, `ConnectionForm.tsx`, `labels.ts`, le descripteur ou le profil qui fournit la liste par défaut ; **ne modifie aucun descripteur de connecteur ni contrat sans le dire**), reproduis les 120 erreurs sur le serveur simulé (essai rouge), puis : « Statut » **décoché au départ** ; si on le coche sans correspondance de valeurs, l'écran **l'explique avant la première synchronisation** (message en français clair : « Pour synchroniser le statut, indiquez d'abord comment les valeurs de l'outil correspondent aux états du projet. ») au lieu de produire des lignes en erreur. Les autres champs proposés d'office restent inchangés. Mets à jour les essais e2e existants qui décochaient les six champs (`connectors-sources.spec.ts` et voisins) seulement si nécessaire, et dis lesquels.

Preuve : essais rouges puis verts ; `npm run typecheck` des deux projets ; lint des frontières ; `tests/unit-web` ciblés ; e2e `connectors*` et un e2e de réunion rejoués (deux passes, après `node scripts/build.mjs`) ; pilote de captures rejoué et captures **lues** (dis ce qui a changé ; ne committe pas de nouvelles captures). Une relecture adversariale de ton diff avant de pousser.

**Hors mission** : réserves d'erreurs de connexion, descripteurs, `src/backend/**`, contrats, l'étape 3 de l'import (largeur), la seconde alerte d'accueil.

## Fichiers attribués (seuls modifiables)

- `src/renderer/components/toast.tsx`, `src/renderer/styles.css` (uniquement les règles `.toasts*` ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/renderer/features/connectors/sources/*.tsx`, `src/renderer/features/connectors/ConnectionForm.tsx`, `src/renderer/features/connectors/labels.ts`, `src/renderer/features/connectors/connectors.css` (uniquement la proposition d'office de « Statut » et son message ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/unit-web/toast-fermeture.test.tsx`, `tests/unit-web/connexion-statut-defaut.test.tsx` (nouveaux)
- `tests/e2e/connectors-sources.spec.ts` et les autres specs `tests/e2e/connectors*.spec.ts` (uniquement l'attente liée à « Statut » décoché d'office, si elle change)
- `docs/chantiers/CORR-UX-NOTIFS-STATUT.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après D-50 et la revue V11c.
2026-10-27 — Départ vérifié : branche `claude/corr-ux-notifs-statut` = `claude/scr-integration` = 3524984eb9e4a81af33bc2be9ceff278ff13f4d5.
2026-10-27 — A, reproduction (application réelle, sonde Playwright, quatre enregistrements de fiche à 400 ms) : la minuterie de 3,5 s part bien (chaque succès disparaît ~3,5 s après son apparition, 0 restant à t+6 s) ; ce qui gêne : trois cartes empilées en bas à droite pendant 3,5 s sur des commandes, pas de pause au survol ni au focus, durée identique quel que soit le texte, conteneur qui capte les clics entre les cartes. Les erreurs restent (R-51, inchangé).
2026-10-27 — A, essais rouges (8/9) puis verts : `tests/unit-web/toast-fermeture.test.ts`. Correctif : minuterie par carte (`createDismissTimer`, pause survol/focus, reprise au temps restant), durée allongée selon le texte (plafond 12 s), `.toasts` sans capture de clic hors des cartes, hauteur bornée à la fenêtre.
2026-10-27 — B, reproduction avant correctif (pilote-10 Redmine, 120 demandes) : création acceptée, « éléments créés : 0 (attendus 120) », historique « 0 vers le projet … 120 en erreur ». Cause : `rowsFrom` (ConnectionForm.tsx) cochait « Statut » dès que l'outil lit la colonne.
2026-10-27 — B, essais rouges (3/6) puis verts : `tests/unit-web/connexion-statut-defaut.test.ts`. Correctif : « Statut » non proposé d'office pour un outil (`rowsFrom`), message `stateMappingNotice` si coché sans correspondance. Même pilote après correctif : 120 créés, relance « Rien à synchroniser ».

## Demandes au coordinateur

- `vitest.config` n'inclut que `tests/unit-web/**/*.test.ts` : les deux essais attribués en `.test.tsx` ne seraient jamais exécutés ; ils sont créés en `.test.ts` (sans JSX). Inclure `.tsx` ou valider ce nom.
- Hors périmètre, constaté : sur « Redmine : demandes », « Description » est aussi décoché (colonne non lue par le profil), inchangé.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
