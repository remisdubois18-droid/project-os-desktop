# DOC-1B-REDUIT — Documents entre postes : relecture adversariale et durcissement de DOC-1a/1d (voie « refus avec reprise »)

- **Branche** : `claude/doc-1b-reduit` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-42, UC-27, UC-25
- **État** : **livré sur la branche le 2026-10-27, statut « intégré (Linux), postes simulés »** (preuves : journal ci-dessous et rendu de session ; aucune migration nécessaire, `migrations-frozen` inchangé). Lancé le 2026-10-27 par ORCH (vague 46). **Décision D-56 du propriétaire** : la voie livrée (version concurrente refusée avec reprise) reste la forme de la première livraison ; « version en attente » (D-SD-1 A, DOC-1c) est **reportée, pas lancée**. Décisions D-49, D-51.
- **Estimation** [H] : 6 à 12 $ (arrête et écris l'état en tête de cette fiche à 18 $).

## Mission

DOC-1a (documents, versions, fichiers entre postes) et DOC-1d (le point rouvre son espace avec des versions répliquées) sont fusionnés et prouvés sur **deux postes simulés** seulement. Tu es la **relecture adversariale** : cherche à casser le code livré par des essais, corrige ce qui casse. Lis `CLAUDE.md`, `docs/chantiers/DOC-1A-DOCUMENTS.md` (journal et demandes 1 à 8), `docs/chantiers/DOC-1D-POINT.md`, `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md`, `docs/revue/SONDES_DOC0_2026-10-27.md`, `docs/conception/VERSION_EN_ATTENTE_2026-10-27.md` (§2.9 : ce que la voie actuelle a de fragile, et §5 sa relecture), puis le code : `src/backend/modules/documents/{service,index,migrations}.ts`, `src/backend/modules/sync/{contents,scopes,realign,station,recovery,service}.ts`, `src/backend/workspace/integrity.ts`.

À faire (essais d'abord ; un essai qui trouve un défaut est constaté **rouge**, puis corrigé, puis **vert** ; un essai qui ne trouve rien reste comme garde) :
1. **Droit retiré** entre le geste et l'envoi (le point refuse proprement ; l'auteur ne perd ni le fichier ni la version ; message clair) ; **document archivé ou supprimé au point** pendant que le poste est hors ligne ; **projet clôturé**.
2. **Rejeu interrompu** : arrêt entre la transaction du gestionnaire et la marque d'envoi/effacement ; un seul effet, pas de doublon de ligne ni de fichier orphelin.
3. **Trois postes** (A, B, C) qui ajoutent des versions hors ligne tour à tour sur des documents **déjà répliqués** ; numéros identiques partout après convergence, aucune ligne perdue, aucune écrasée ; ordre du point respecté.
4. **Poste restauré** d'une sauvegarde antérieure à l'envoi puis postérieure ; **poste réinscrit** ; **point ancien** (opération inconnue : `UNSUPPORTED`, poste ancien : message R-ANCIEN).
5. **Version concurrente refusée** (demande 4 de DOC-1a) : aujourd'hui la version cédée est retirée à l'arrivée de celle du point, son fichier gardé sous `files/documents/<document>/recovered/`, et la copie de travail l'enregistre par « Enregistrer comme version N+1 », mais le **dossier de récupération de K** (`sync_recovery_items`, sortes `'working-copy'`/`'document'` déjà prévues sans producteur) ne la montre pas. Ajoute **une entrée de récupération** produite par le module `documents` pour chaque version cédée (source unique : la ligne gardée par `documents`, pas de copie du contenu côté K), listée à l'écran de récupération existant (lecture) avec son action (« Enregistrer comme version N+1 », « Exporter le fichier », « Abandonner » avec confirmation) ; **le moindre changement sûr**, écris ton choix de sorte (`document` ou `working-copy`) et pourquoi. Ne change pas le comportement de la voie livrée.
6. **Message « votre copie part de la version N ; la version M est arrivée »** (demande 6 de DOC-1a) : un champ facultatif de `DocumentDetail` (`src/core/contracts/api/documents.ts`, passage accordé : un seul responsable de contrat à la fois, personne d'autre ne le modifie en ce moment) et l'affichage dans `DocumentView.tsx`.
7. **Message du cycle** pour `ContentCycle.filesAltered` si DOC-1d ne l'a pas fait (vérifie dans le code avant d'écrire).
8. **Limites à écrire** (dans cette fiche, section « Limites » ; le guide `docs/guide/08-documents-modeles.md` est écrit par DOC-4) : coût d'un `HEAD` par ligne gérée à chaque cycle (`ManagedFiles.deposit`), versions de plus de 128 Mio, absence de preuve à deux instances réelles (DOC-4).
9. **Aucune** nouvelle règle métier, **aucun** assouplissement du contrôle d'intégrité ni du contrôle d'accès.

Preuve : essais rouges puis verts, sorties citées ; `npm run typecheck` des deux projets ; lint des frontières ; `documents*`, `sync-*`, `workspace*`, `backup*`, `recovery-*`, `capture-declarations`, `collab-doc-*`, `migrations-frozen` verts ; e2e `documents*.spec.ts`, `sync*.spec.ts` (les `sync-*` e2e sont rouges d'avance pour une cause sans rapport — l'obtention d'un compte en équipe, traitée par UC36-C5C : **n'y touche pas**, cite-les comme tels), rejoués en deux passes après `node scripts/build.mjs` quand ils passent. Une relecture adversariale de ton propre diff avant de pousser. **Statut visé : « intégré (Linux), postes simulés »**, jamais « vérifié ».

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/documents/service.ts`, `src/backend/modules/documents/index.ts`, `src/backend/modules/documents/migrations.ts` (migration **seulement** si un défaut prouvé l'exige : numéro suivant, empreinte `migrations-frozen` mise à jour ; dis-le en tête de fiche)
- `src/core/contracts/api/documents.ts` (uniquement le champ facultatif du point 6 ; passage accordé le 2026-10-27 par ORCH, P-6), `src/renderer/features/documents/*` (uniquement l'affichage du point 6 et l'action de reprise du point 5)
- `src/backend/modules/sync/recovery.ts`, `src/backend/modules/sync/recovery-fields.ts`, `src/renderer/features/sync/*` (uniquement l'entrée de récupération des documents et son affichage ; passage accordé le 2026-10-27 par ORCH, P-6)
- `src/backend/modules/sync/service.ts`, `src/backend/modules/sync/contents.ts`, `src/backend/modules/sync/realign.ts`, `src/backend/workspace/integrity.ts` (uniquement une correction **prouvée par un essai rouge** de cette fiche ; passage accordé le 2026-10-27 par ORCH, P-6)
- `tests/integration/documents-replication-deux-postes.test.ts` (compléments), `tests/integration/doc-versions-*.test.ts` (nouveaux : `doc-versions-droit-retire`, `doc-versions-rejeu`, `doc-versions-trois-postes`, `doc-versions-poste-restaure`, `doc-versions-recuperation`), `tests/unit-web/documents-*.test.ts` (uniquement ce que le point 6 change)
- `docs/chantiers/DOC-1B-REDUIT.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après D-56 et les demandes restantes de DOC-1a.

2026-10-27 — Départ sur `claude/doc-1b-reduit`, tête `91100fb90970df5041a2bdcf7c15cc4048a16c3d` (vérifiée par `git rev-parse`).
2026-10-27 — Essais `doc-versions-{droit-retire,rejeu,trois-postes,poste-restaure,recuperation}` : droit retiré, archivé, supprimé, clôturé, rejeu interrompu (réception et envoi), trois postes, postes restaurés/réinscrit, point ancien, poste ancien : **verts d'emblée** (gardes, aucun défaut trouvé) ; un reliquat d'arrêt trouvé = limite écrite.
2026-10-27 — Point 5 : 7 essais **rouges (7 sur 7)** puis verts : entrée `document` (module `documents`, `keepInRecoveryFolder`), liste/ouverture/export/abandon dans `recovery.ts`, nom distinct si un fichier cédé de même nom a d'autres octets (défaut latent corrigé : l'ancien code aurait retiré l'original sans le garder).
2026-10-27 — Point 6 : essai rouge (`workingCopyBase` absent) puis vert ; `DocumentView` et `RecoveryFolder` ; `tests/unit-web/documents-version-cedee.test.ts` (écrit après le code, pas rouge d'abord). Point 7 : déjà fait par DOC-1d (rien écrit).
2026-10-27 — Preuves : typecheck deux projets, lint frontières et chevauchements propres ; 1157 essais verts sur 104 fichiers ciblés, 4 échecs `documents-one` (lecteur OneNote absent, identiques sur la base) ; e2e deux passes : `documents*` verts, `sync*` rouges d'avance identiques (non touchés).

## Demandes au coordinateur

1. **Historique** : l'action `documents.version_displaced` existe déjà (DOC-1d) ; aucune nouvelle action ajoutée.
2. **`tests/integration/doc-versions-montage.ts`** (nouveau, hors du motif `doc-versions-*.test.ts`) : montage commun (point + postes) des cinq fichiers d'essais ; à valider ou à fusionner dans `tests/helpers/` par ORCH.
3. **Reliquat d'un arrêt entre la validation du rejeu et le retrait du fichier cédé** (voir « Limites ») : une réparation à l'ouverture de l'espace exigerait de toucher `workspace/manager.ts`/`integrity.ts` (contrôle d'intégrité), hors de ce que cette fiche permet d'assouplir.

## Limites

- **Coût d'un `HEAD` par ligne gérée à chaque cycle** (`ManagedFiles.deposit`) : avec N versions, N requêtes par cycle d'envoi ; non corrigé (écrit, non mesuré à grande échelle).
- **Versions de plus de 128 Mio** (`CONTENT_MAX_BYTES`, D-SD-5) : la ligne voyage, jamais le fichier ; il reste sur le poste de son auteur, les autres postes disent « trop volumineux pour être transmis » ; une telle version cédée garde son fichier (entrée au dossier) comme les autres, mais sa reprise ne repasse pas par le point.
- **Pas de preuve à deux instances réelles** (deux PC, Windows) : tout ce qui est écrit ici est prouvé sur deux ou trois postes simulés dans un même processus sous Linux ; la preuve réelle est DOC-4.
- **Reliquat d'un arrêt brutal** entre la transaction de rejeu et le retrait du fichier cédé (`recordVersion`, `cleanup`) : le fichier cédé resterait au chemin de la version du point ; `pathToOpen` le dit « altéré » (essai `doc-versions-rejeu`) et l'ouverture de l'espace le refuserait (contrôle d'intégrité, volontairement non assoupli). Le travail cédé est déjà gardé sous `recovered/` ; reprise : retirer le fichier signalé. Fenêtre de quelques microsecondes dans le processus, plus large en cas de coupure d'électricité.
- **« Enregistrer comme version suivante »** (écran de récupération) : n'efface pas l'entrée (rien n'est retiré sans le choix de la personne) ; avec une copie de travail modifiée, c'est la copie de travail qui est enregistrée (elle porte en général le contenu cédé, mais pas s'il a été retouché depuis).
- **Entrée de récupération sans compte retrouvé** : produite seulement si le compte auteur de la version cédée est retrouvé par son nom (`access_accounts`) ; sinon le fichier reste sous `recovered/` sans entrée visible (espace non en équipe : aucune cession possible).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.

