# V2-7 — Synchronisation et enregistrements (vague 2 de l’audit avant diffusion, D-216)

Branche : `claude/v2-7-sync-enregistrements`, créée depuis `claude/orchestration-base` (intégration g46, non close), tête `cf5921e`.

## Étape 0 — Liste reçue et fichiers attribués

Fichiers corrigeables : `src/backend/modules/sync/**`, `src/backend/sync-server/**`, `src/core/sync/**`, `src/renderer/features/sync/**`, `src/renderer/features/connectors/SyncPanel.tsx`, `src/backend/modules/recordings/**`, `src/core/recordings/**`, `src/renderer/features/recordings/**`, leurs essais, et les essais d’autres domaines cités au point 3 (assertions seulement).

1. Refus d’inscription AUD-7.11 : la phrase doit mener à un écran qui existe ; saisies non envoyées gardées et situées.
2. Garde après `POST /v1/register` : lire l’identité avant ; aucun nœud inscrit sur l’autre point.
3. Essais relâchés (`s?`, `(?:s|\(s\))?`) à resserrer, avec mutation par fichier.
4. Note « Limites » de `SyncPage.tsx` : « copie complète » fausse pour un compte limité ?
5. Demande D-B d’AUD-7 : vérifier seulement sa description.
6. Demande D-A d’AUD-7 : laissée à V2-3 si `ConnectionAccess.tsx` n’est pas déjà corrigé.

## Journal

(un élément par ligne : reproduit ou non, essai, commits, mutation)

- **1 (phrase sans écran)** — reproduit (lecture : la phrase citait `sync.join`, « par l’API et les tests seulement » ; l’écran existant est l’assistant « Rejoindre une équipe », section « Mise en place de l’équipe » ou accueil sans espace ouvert, `TeamSetupPage.tsx`, `JoinWizard.tsx`). Essai rouge `tests/integration/v2-7-point-reinstalle.test.ts` (point réinstallé à la même adresse, nouvelle identité : refus VALIDATION, phrase avec « Rejoindre une équipe » et « Mise en place de l’équipe », sans `sync.join`, « saisies non envoyées restent dans cet espace », saisie toujours lisible). Rouge constaté sur la phrase. Correctif : constante `OTHER_POINT_MESSAGE` (`service.ts`). Le `JoinWizard` ouvre l’espace rejoint dans un dossier nouveau ; l’espace actuel reste intact : la phrase le dit. Vert ; commits « V2-7 : refus d’un point réinstallé, essai rouge » puis correctif.
- **2 (garde après l’inscription)** — reproduit (la garde lisait `r.pointId` après `POST /v1/register`). Même essai : `jetons-des-comptes.json` du nouveau point, `nodes` égal à `[]` après le refus (rouge avant correctif). Correctif : identité lue sans jeton (`identityAt`) avant l’inscription ; la garde d’après reste pour un point qui ne répondrait pas à l’identité, et sa phrase dit le jeton à ressaisir. Mutation constatée : garde d’avant neutralisée, essai rouge (`nodes` non vide).
- **4 (note « Limites »)** — reproduit : l’autorité sert un état réduit et un tirage restreint à la portée du compte (`authority.ts`, `readableProjectsOf`, `reducedArchive`, `served_scope`), donc « copie complète » est faux pour un compte limité. Essai rouge `tests/unit-web/v2-7-limites-portee.test.ts` (commit « note Limites, essai rouge »), correctif de la phrase dans `SyncPage.tsx`, vert ; mutation (correctif retiré) : rouge constaté.
- **3 (essais relâchés)** — reproduit : 15 fichiers d’intégration et 2 e2e acceptaient `s?` / `(?:s|\(s\))?`. Chaque essai attend maintenant la forme exacte du nombre (singulier à 1, pluriel sinon, nombre figé ou lu), terminée par une frontière `(?![\wà-ÿ(])` quand le mot est en fin de motif ; les `not.toMatch` gardent les deux nombres (`s?`), sans l’ancienne forme. Fichiers : `sync-conflicts`, `sync-contenus-point`, `sync-depot-ecrivain-limite` (`NON_DEPOSE` : « 1 fichier joint non déposé », `INTROUVABLES` : `introuvables?` en négatif), `sync-fichiers-introuvables` (« 1 fichier joint introuvable … écriture synchronisée »), `sync-envoi-cadence`, `sync-relance-lk3`, `sync-review-m3`, `sync-source-rejeu`, `sync-move-leave`, `sync-envoi-garde`, `recordings`, `cal-cadence-serveur` (`REALIGN_SAID` au singulier, `REALIGN_SAID_ANY` pour les trois `not.toMatch`), `sync-dossier-recuperation` (nombre de lignes lu, pluriel exigé), `sync-etat-reduit-fichiers-objets` (« 1 dossier ou fichier de projet perdu non reporté », « 5 dossiers ou fichiers … retirés »), `sync-realign-sauvegardes-magasin` (« 2 éléments de votre travail non retenus, gardés dans le dossier de récupération ») ; e2e `sync-move-leave.spec.ts` (nombre lu au journal, forme exacte) et `sync-dossier-recuperation.spec.ts` (`1 entrée` suivi d’une frontière).
  **Trouvé par le resserrement** : l’essai `sync-conflicts` (révision dépassée) restait vert uniquement parce qu’il acceptait « (s) » : le point (`sync-server/authority.ts`) émettait encore « Valeur(s) de ce poste non appliquée(s) », « modifié(s) aussi sur un autre poste », « valeur(s) acceptée(s) », « opération(s) traitée(s) », « projet(s) », « lien(s) », « ligne(s) », « temporaire(s) ». AUD-7.8 l’avait laissé « forme de fil ». Rouge constaté (commit « essais resserrés … rouge sur le point »), puis correctif : accord par `plural()` ou par le nombre de champs. L’écran (`ConflictsSection.conflictMessage`) reconnaît « modifié », « modifiés » et l’ancienne forme « modifié(s) » (conflits déjà gardés dans un espace ; un ancien poste face à un point mis à jour afficherait les clés brutes, sans autre effet). Essais : `conflits-libelles` (singulier, pluriel, ancienne forme), `aud-7-mots-ecran` (détecteur étendu à `src/backend/sync-server`, auto-essai : `push(s)` ignoré), `sync-envoi-cadence` et `sync-point-etat-abandon` (rendus exacts). Mutation : `valeur(s) du point` remis dans le point, `sync-conflicts` (MC12-K-4) et `aud-7-mots-ecran` rouges ; `plural()` rendu en « (s) » : 14 des 15 fichiers rouges, `recordings` resté vert faute de frontière après « supprimé » (corrigé : `(?![\wà-ÿ(])`, rouge constaté), puis 15 sur 15.
- **5 (D-B)** — vérifié, non tranchée : décrite dans `docs/chantiers/AUD-7-SYNC-ENREGISTREMENTS.md` (« Demandes », scénario concret du poste A quittant P1 puis inscrit auprès de P2, options 1 et 2, recommandation option 1). Lien avec le point 1 : après `sync.leave`, `point_id` est effacé, la garde ne couvre toujours pas ce cas.
- **6 (D-A)** — déjà corrigée : `ConnectionAccess.tsx:186` emploie `plural(…, 'ligne reportée', 'lignes reportées')` (AUD-4, commit `fc9244f`). Rien à faire ici.

## Documents à reprendre par ORCH

(aucun pour l’instant)

## Demandes

- Aucune demande de fichier hors domaine. Décision déjà ouverte, non tranchée : D-B d’AUD-7 (voir journal, point 5).

## Restitution

- **Éléments** : 1, 2 (même changement, `registerNode`), 4 corrigés ; 3 corrigé (15 fichiers d’intégration, 2 e2e) avec un défaut réel trouvé et corrigé au passage dans `sync-server/authority.ts` ; 5 vérifié ; 6 déjà corrigé (AUD-4). Passe de lecture : un `not.toMatch` relâché de plus (`sync-depot-ecrivain-limite`, ligne 648) resserré ; `cal-l-integration.test.ts` (`REAPPLIED`, négatifs seulement, hors liste) laissé tel quel.
- **Documents à reprendre par ORCH** : `docs/chantiers/AUD-7-SYNC-ENREGISTREMENTS.md` (ligne AUD-7.8 : `authority.ts` n’est plus « forme de fil », il est accordé ; D-A déjà corrigée) ; aucun texte cité dans `docs/guide` ni `docs/VERIFICATION_WINDOWS.md` (grep fait).
- **Vérifié** : `npm run typecheck` à 0 ; `npx vitest run` complet : 15 572 passés, 19 échecs, tous connus du conteneur (`documents-one`, `formats-pieces` x2, `formats-matrix`, `one-wasm-component`, `one-wasm-parity`) ; `node scripts/build.mjs` : 0 ; e2e `sync-move-leave` et `sync-dossier-recuperation` : 2 passés.
- **Limites** : mutation « (s) » constatée sur les essais d’intégration (15 sur 15) mais non refaite sur les deux e2e (reconstruction nécessaire). Un ancien poste face à un point mis à jour affiche les clés brutes d’un conflit (cosmétique). La phrase du point 1 dit l’assistant « Rejoindre une équipe » d’après le code ; rien n’a été vu par une personne ni sous Windows.
