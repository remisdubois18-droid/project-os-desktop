# Chantier O — Hébergement du point de synchronisation (UC-42, lot C6)

- **Branche** : `claude/chantier-o-hebergement` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-42 (lot C6 de `docs/conception/COLLABORATION.md` : hébergements) ; décisions R-03, R-22, R-39
- **État** : prévu (moment A de la vague 7 : `docs/chantiers/controle/revue-2026-09-30-moment-A-vague7.md`)
- **Dépend de** (lecture seule) : serveur du point et protocole du chantier K (`src/backend/sync-server/**`,
  `src/core/sync/**`, `src/backend/modules/sync/**`, `src/core/contracts/api/sync.ts`), variables d'environnement du
  `main.ts` du point (contrat de lancement, K), `scripts/build.mjs` (coordination), module `hosting` pré-câblé vide
  (P7-1, coordination).

## Principes (décidés)

- **Aucun hébergement n'est obligatoire** (CLAUDE.md, R-03, R-22) : l'application reste utilisable seule, hors ligne ;
  aucun fournisseur, compte cloud ni abonnement imposé ; aucun déploiement payant sans décision du propriétaire.
- **Le protocole et le serveur restent à K** : ce chantier lance, empaquette, sauvegarde et documente le point ; il ne
  réécrit ni le protocole, ni la réplication, ni les routes. Tout besoin dans les fichiers de K : « Demandes au
  coordinateur ».
- Aucun achat de certificat (R-24) : certificat autosigné et son empreinte pour la recette ; l'épinglage côté poste est
  à K.

## Mission (vague 7)

1. **Point lancé sur ce poste** : méthodes `hosting.*` (état, démarrer, arrêter, sauvegarder le dossier du point, point
   arrêté) et écran « Point de synchronisation sur ce poste » ; jeton d'amorçage rendu **une seule fois** ; chemins
   locaux jamais captés (`uncapturedMethods`).
2. **Point installable ailleurs** : entrée empaquetée du point (`scripts/build-point.mjs`), exemples d'installation
   (`deploy/point/**` : fichier de conteneur, unité systemd, service Windows si une enveloppe de licence compatible
   existe — licence évaluée avant adoption), sauvegarde et restauration du dossier du point (`src/backend/point-admin/**`).
3. **Documentation d'exploitation** `docs/exploitation/POINT_SYNCHRONISATION.md` : installer, sauvegarder, restaurer,
   mettre à jour, certificat autosigné et empreinte ; profils d'hébergement (faits tenus par K ; texte proposé à K).
4. Tests : unitaires, intégration (point en processus séparé, sauvegarde et restauration), e2e de l'écran.

**D'abord** (revue du moment A, NOUVEAU-V7-03, V7-06, V7-07, V7-15) : un commit **« contrat seul »** de `hosting.*`
(signatures ; l'écran de O reçoit et affiche le jeton d'amorçage ; P renvoie vers cet écran), poussé tôt ; le point est
construit par `scripts/build-point.mjs` (aucune modification de `scripts/build.mjs` ni d'`electron-builder.yml` :
demande au coordinateur) ; la sauvegarde du dossier du point réutilise `backup.create` ou `stream-zip.ts` (aucun
troisième moteur ZIP) et restaure le dossier tel quel ; O déclare `uncapturedMethods` et ses tables propres au poste ;
la sauvegarde et la restauration du dossier du point sont à O, réutilisées par K pour le changement de point.

**Critères** : `npm run verify` vert ; tout ce qui n'est vérifiable que sous Windows, dans un conteneur réel ou chez un
exploitant est écrit « non vérifié » ; aucune promesse de compatibilité sans test (R-22).

**Hors mission** : protocole, réplication, conflits, fichiers (K) ; écrans de mise en place de l'équipe (chantier P) ;
choix d'un exploitant (propriétaire).

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/hosting.ts`, `src/core/hosting/**`
- `src/backend/modules/hosting/**` (migrations `hosting.NNNN_nom`), `src/backend/point-admin/**`
- `src/renderer/features/hosting/**`
- `scripts/build-point.mjs`, `deploy/point/**`
- `docs/exploitation/POINT_SYNCHRONISATION.md`
- `tests/unit/hosting*.test.ts`, `tests/integration/hosting*.test.ts`, `tests/integration/point-package*.test.ts`, `tests/e2e/hosting*.spec.ts`
- `docs/chantiers/O-hebergement.md`

## Demandes au coordinateur

(aucune)

## Journal

- 2026-09-30 : fiche créée par la coordination (moment A de la vague 7, décision R-39).
