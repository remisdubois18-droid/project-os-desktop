# F3C-MESSAGE-INCONNU — Un message neutre quand un fichier d'une personne non reconnue est dans le dossier partagé

- **Branche** : `claude/f3c-message-inconnu` (depuis la tête de `claude/scr-integration` ; cite le SHA exact à l'étape 0).
- **Identifiant de chantier** : `F3C-MESSAGE-INCONNU`.
- **UC** : UC-42 (partage de projet par le dossier partagé : partiel), UC-36 (reconnaître une personne). Suite de F1B (D-99, point ouvert) et de F3B (messages de fin de prêt).
- **Décision** : **D-129, confirmée par le propriétaire le 2026-11-03** (« Oui, un message neutre ») : quand le dossier partagé contient un fichier du projet signé par une personne **que ce poste ne reconnaît pas encore**, un message **neutre** s'affiche : « Un fichier d'une personne non reconnue est dans le dossier partagé », avec un bouton qui mène à la page Partage pour la reconnaître (« C'est bien cette personne », D-88). **Ni nom de projet, ni nom de personne, ni contenu, ni nombre** tant qu'elle n'est pas reconnue.
- **Estimation** : 4 à 8 $ [H]. Un seul lot.

## Constats (relus le 2026-11-03 ; rouvre-les avant de coder)

1. `src/backend/modules/projectfile/end-notices.ts` (F3B, corrigé à l'intégration de F1B, D-99) calcule les messages de fin de prêt depuis les **en-têtes** du dossier partagé (aucun corps lu) et **ne garde que les entrées signées `mine` ou `recognized`** : un fichier d'une personne inconnue ne produit aucun message (échec sûr voulu par D-99).
2. Écran : `src/renderer/features/sharing/use-end-notices.ts`, `RelayEndNotices.tsx`, `end-notice-messages.ts`, branchés dans `src/renderer/shell/WorkspaceLayout.tsx` ; fermeture d'un clic écrite aux réglages du poste (`projectfile.dismissEndNotice`, `END_NOTICES_CLOSED_MAX`).
3. États de signature (F1B) : `mine`, `recognized`, `unknown`, `retired`, `unsigned`, `invalid`. **Seul `unknown`** donne le message neutre (un fichier `invalid` ou `unsigned` est déjà refusé ailleurs avec sa phrase ; ne pas les mélanger).

## Mission

**Étape 0** (aucun code) : SHA ; relis F1B (`docs/chantiers/F1B-SIGNATURE-FICHIER.md`, Limites), F3B (`F3B-PRET-CONFIRMATION.md`), D-88, D-94, D-99 ; relève comment la page Partage liste les fichiers et propose « C'est bien cette personne ».

**Étape 1 — essais rouges d'abord** : intégration : un dossier partagé avec un fichier signé par une personne inconnue → l'API rend **un seul** indicateur neutre (un booléen ou un compte **non exposé** à l'écran : l'écran ne dit jamais combien), sans nom de projet, sans nom ni empreinte de personne ; après « C'est bien cette personne », l'indicateur disparaît et les messages ordinaires de F3B reprennent ; un fichier `invalid` ou `unsigned` ne déclenche pas ce message ; espace d'équipe : aucun message (comme F3B) ; un dossier qui ne répond pas : rien, aucune erreur au lancement. Écran (unit-web) et e2e : le message s'affiche au lancement, en mots simples, se ferme d'un clic (fermeture gardée aux réglages du poste, comme F3B), le bouton mène à la page Partage, le focus est rendu à un contrôle visible.

**Étape 2 — correction** ; **étape 3 — preuve** : typecheck, lint:boundaries, lint:overlaps, vitest ciblé puis complet, e2e du partage (f1b, f2, f3, f3b) et e2e complet ; guide `docs/guide/16-partage-de-projet.md` : la phrase de D-99 (« tant qu'une personne n'est pas reconnue, aucun message ») devient vraie avec le nouveau comportement ; journal, limites.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/projectfile/end-notices.ts` (uniquement l'indicateur neutre ; fichier de F3B et F1B, clos ; passage accordé le 2026-11-03 par ORCH) et le contrat `src/core/contracts/api/projectfile.ts` (uniquement le champ neutre du résultat ; COORD ; passage accordé le 2026-11-03 par ORCH).
- `src/renderer/features/sharing/use-end-notices.ts`, `src/renderer/features/sharing/RelayEndNotices.tsx`, `src/renderer/features/sharing/end-notice-messages.ts` (uniquement le message neutre et son bouton ; fichiers de F3B, clos ; passage accordé le 2026-11-03 par ORCH).
- `docs/guide/16-partage-de-projet.md` (uniquement la phrase de D-99 et une phrase neuve ; fichier de S ; passage accordé le 2026-11-03 par ORCH).
- Nouveaux : `tests/integration/f3c-message-inconnu.test.ts`, `tests/unit-web/f3c-message-inconnu.test.ts`, `tests/e2e/f3c-message-inconnu.spec.ts`.
- `docs/chantiers/F3C-MESSAGE-INCONNU.md` (cette fiche).

## Journal

(Une ligne par étape.)

2026-11-03 — **Accord d'ORCH avant lancement** (D-129) : annonces P-6 écrites au journal de S (guide 16) et à `docs/coordination/LIVRAISONS.md` (contrat) ; F1B, F3B clos : cette entrée tient lieu d'annonce. Enchaîne SANS demander de validation ; arrête-toi à la fin prouvée et poussée, ou si une décision manque réellement. Leçons : e2e COMPLET avant de livrer ; droit lu puis appel : `decisionFor`/`callFor` (D-121) ; la reprise du focus du partage (`focusId`) attend maintenant en temps réel (D-128) ; pousse souvent, la machine peut redémarrer.

2026-11-03 — Étape 0 : base `bf0d9d5` (= tête de `origin/claude/scr-integration` ; la branche locale du même nom était en retard, ignorée). Étape 1 : essais rouges `tests/integration/f3c-message-inconnu.test.ts` (6 échecs sur 7 constatés). Étape 2 : `unknownFile?: { id }` au résultat de `projectfile.endNotices` (contrat) ; `end-notices.ts` lit le dossier même sans prêt ouvert (UC-02 : sans dossier choisi la liste rend `none` sans lire de fichier) ; état `unknown` seul ; `id` opaque `unknown:<16 hex>` = condensat à sens unique des signataires inconnus, jamais affiché ; `dismissEndNotice` accepte cette forme (réglages du poste, aucun prêt à vérifier) ; écran : bandeau neutre dans `RelayEndNotices`. Preuves : voir Limites.

2026-11-03 — **Étape 3** (preuve, aucune fonction neuve) : fichiers modifiés par la branche tous dans « Fichiers attribués » (`git diff --stat origin/claude/scr-integration...HEAD` : 10 fichiers, voir Limites). Résultats exacts dans Limites.

2026-11-03 — Étape 3, autre passe (preuves, Linux, postes simulés) : typecheck, lint:boundaries, lint:overlaps conformes ; vitest complet 12315 réussis, 19 échecs tous dus à `build/one/win32-x64/project-os-one.wasm` absent du bac à sable (ONE, sans rapport) ; après la dernière correction, vitest ciblé f3*, f1b*, unit-web verts ; e2e du partage (f1b, f2, f3, f3b, f3c) 11 réussis ; e2e COMPLET : 435 réussis, 7 ignorés, 1 échec (`documents-one`, même binaire ONE absent). Trouvaille de l'e2e F3B : coffre verrouillé au lancement, les fichiers du poste paraissaient « inconnus » → corrigé (voir Limites).

2026-11-03 — **Intégration et clôture par ORCH (D-134)** : fusion avec T12c sur `claude/scr-integration` sans conflit ; sur le produit assemblé : typecheck, frontières, chevauchements verts ; vitest complet en dix tranches : seul échec permanent `formats-matrix` (composant ODB absent), et 8 essais arrêtés à leur délai sous charge (`d1a-ordre-api`, `t5-api`, `f2-depot`, `sync-etat-reduit-fichiers-objets`) rejoués seuls : 4 fichiers, 60 réussis ; construction verte ; e2e complet : **455 réussis, 6 ignorés, 0 échec** (dont `f3c-message-inconnu`, `f1b-*`, `f2-*`, `f3-*`, `f3b-*`, et `documents-one` avec les composants préparés). Chantier clos.

## Demandes au coordinateur

## Limites

**Vérifié (conteneur Linux, commandes exécutées le 2026-11-03, tête 8a9beb0 avant ce commit)**

- `npm ci --ignore-scripts` ; `npm run typecheck` : sortie 0 ; `npm run lint:boundaries` : « conformes » ; `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- `git diff --stat origin/claude/scr-integration...HEAD` : 10 fichiers, tous dans « Fichiers attribués » (aucune demande au coordinateur).
- Vitest ciblé (`f3c-message-inconnu` intégration + unit-web, et tous les `f3b-*`, `f1b-*`, `f3-*` de `tests/integration` et `tests/unit-web`) : 59 fichiers, 540 essais passés.
- Vitest complet : 12316 passés, 19 échoués, 147 ignorés, 1 échec attendu (6 fichiers en échec sur 1156). Les 19 échecs sont tous ONE/formats, sans lien avec F3C : `documents-one.test.ts` (4), `formats-pieces.test.ts` (1 intégration + 1 unit), `formats-matrix.test.ts` (1), `one-wasm-component.test.ts` (9), `one-wasm-parity.test.ts` (2) ; connus, dus au lecteur OneNote facultatif absent de ce conteneur ; non corrigés, non comparés à la base ici.
- `npm run build` : réussi. E2E ciblé (`node scripts/run-e2e.mjs` f3c, f1b, f2, f3, f3b-*) : 11 passés sur 11.
- E2E complet (`node scripts/run-e2e.mjs`, 35,7 min) : 435 passés, 7 ignorés, 1 échoué : `documents-one.spec.ts:18` (« Le lecteur OneNote facultatif est absent », attente `documents.oneStatus.available`), même cause d'environnement que les échecs vitest ONE ; aucun e2e de partage rouge.

**Comportement retenu (autre passe, reprise ici)**

- **Coffre verrouillé au lancement : aucun message neutre.** Le poste ne peut pas reconnaître ses propres fichiers sans le coffre ; plutôt qu'une fausse alerte, le message n'est pas calculé (échec sûr). Il apparaît à la prochaine lecture (relance de l'écran) coffre déverrouillé.
- Le dossier partagé est maintenant lu au lancement même sans prêt ouvert (si un dossier est choisi) ; sans dossier choisi, rien n'est lu.
- Le message est lu une fois au lancement de l'écran, pas en temps réel.
- L'identifiant de fermeture est un condensat à sens unique (16 hexadécimaux) des signataires inconnus : jamais affiché ni écrit dans la page.
- Jamais vu par une personne ; rien sous Windows ni sur deux PC réels.

**Non fait / non prouvé**

- L'échec e2e ONE n'a pas été rejoué sur la base `origin/claude/scr-integration` : la cause (composant absent) est lue dans le message, pas comparée.
- Aucune personne n'a vu le message à l'écran ; aucun essai sous Windows (Linux seulement) ; pas de test avec un vrai dossier réseau partagé.
- Pas de lancement de l'e2e en plusieurs passes ni de mesure d'instabilité.

## Règles de travail

Applique `CLAUDE.md`. Ne modifie que les « Fichiers attribués ». Aucun nom, aucun titre, aucun nombre d'un fichier d'une personne non reconnue n'atteint l'écran. Exécute réellement les vérifications. Pousse souvent : la machine peut redémarrer.

