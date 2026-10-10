# Chantiers restants — plan de réalisation (mission du 2026-10-10)

> Document de suivi des chantiers ouverts après la vague MC118–MC122 et les lots CH-53/CH-55.
> Un chantier n'est « terminé » que si le parcours fonctionne de bout en bout sur le produit
> assemblé, pas si seul le contrat, le gestionnaire, l'écran ou la documentation a été modifié.

## Vue d'ensemble et ordre de réalisation

| # | Chantier | Contenu | Dépendances | Taille | Statut |
|---|---|---|---|---|---|
| CH-L | Limites connues | Pagination `remoteHistory` ; quota `.copies` ; vérification MC11-N-3 | — | Petit | **Livré** `b025e4a5` (intégration 5/5 ; MC11-N-3 confirmé résolu, 12/12) |
| CH-P | Partage | `publishProposals` (EC-54) ; `kind: 'audio'` ; `retention.automatic` | CH-L indépendant ; audio débloqué par C5 (livré) | Moyen | **Livré** : CH-P3 `cdcd4608`, CH-P1 `a9032d82`, CH-P2 `9ccd6de9` (audio) — intégration 35/35, e2e 2/2 |
| CH-T | Moteur de transcription local | sherpa-onnx + modèle dans l'installateur hors ligne (UC-31, R-34) | Réseau npm (vérifié OK) ; choix du modèle | Grand | À faire |
| CH-V | Validation humaine multi-postes | Protocole de recette exécutable | Après stabilisation des lots ci-dessus | Transversal | À faire |

Ordre retenu (dépendances constatées) : CH-L → CH-P → CH-T → vérifications d'ensemble → CH-V.
Aucune dépendance de code entre CH-L et CH-P ; CH-T est indépendant des deux mais le plus long et
le plus risqué (dépendance native, taille de distribution) — traité après les lots courts.

---

## CH-L — Limites connues

### CH-L1 — Pagination de `remoteHistory`

**État constaté.** `GET /v1/history` borne les événements servis à 500 par réponse
(`src/core/sync/protocol.ts` : `remoteHistoryResponseSchema.events.max(500)` ;
`src/backend/sync-server/authority.ts` : `limit` borné à 500, commentaire « au-delà, `beforeSeq`
n'est pas offert »). Le plafond s'applique aux événements **autorisés** : le point balaie déjà
l'historique par pages internes de 500 en `beforeSeq` descendant. Le poste appelle une seule fois
(`src/backend/modules/sync/service.ts` `remoteHistory`). Composants : protocole sync (K, clos),
serveur du point, service sync du poste, écran `remote-history.tsx`.

**Reste exact.** Exposer un curseur : paramètre `before` (seq opaque = dernier seq brut balayé)
au point et à `sync.remoteHistory`, champ de réponse `nextBefore` quand d'autres événements
peuvent suivre ; boucle ou « charger la suite » dans l'écran. Additif : un point ancien répond 404
(déjà « indisponible ») ; un poste ancien ignore `nextBefore`.

**Étapes.** (1) contrat `sync.remoteHistory` (+`before`, +`nextBefore`) ; (2) serveur `/v1/history`
parse `before` ; (3) `authority.history` accepte `before` et rend `nextBefore` ; (4) service du
poste : pagination complète côté méthode (boucle interne bornée) ou curseur exposé à l'écran ;
(5) écran : « charger la suite » ou parcours complet ; (6) tests d'intégration (deux pages, ordre,
pas de perte ni de doublon, filtre par permission conservé entre pages).

**Critères d'acceptation.** Un historique > 500 événements autorisés est intégralement lisible,
ordre descendant continu, aucune perte ni doublon entre pages ; le filtrage par permission est
conservé ; point ancien → `unavailable` lisible, jamais d'erreur.

**Vérifications.** `tests/integration` (point réel, > 500 événements) + vitest service ; typecheck.

### CH-L2 — Quota du dossier `.copies`

**État constaté.** `files/.copies/` = cache propre au poste des pièces jointes des copies de
réunion (`src/backend/modules/sync/service.ts` ~l.1446 : `meeting-<copie>/<pièce>-<nom>`) ;
déclaré `stationFileDirs` (`sync/index.ts:728`) ; purgé au retrait/renommage de copie ; aucune
borne de dossier (documenté `docs/chantiers/K-collaboration.md` l.12649 « pas de quota de
dossier »). Le contenu est re-téléchargeable auprès du point : éviction sûre.

**Reste exact.** Règles à définir puis appliquer : borne de taille totale du dossier (constante
documentée), éviction des fichiers les plus anciennement servis **avant** écriture du nouveau,
jamais d'éviction pendant une lecture en cours ; comportement au quota : la récupération réussit
toujours (les plus anciens fichiers partent), compté dans la trace ; hors ligne : le cache sert
ce qui reste.

**Critères d'acceptation.** Le dossier ne dépasse pas la borne hors écriture en cours ; un fichier
évincité se re-télécharge proprement ; aucun fichier hors `.copies` touché ; noms hostiles toujours
assainis ; tests : borne atteinte, éviction LRU, re-fetch après éviction.

**Vérifications.** vitest service sync + intégration cache `.copies` existante.

### CH-L3 — MC11-N-3 (trace des accords propres au poste)

**État constaté.** Décision N-12 répondue (option a) : trace gardée dans l'historique commun,
n'ouvre aucun droit, gardée par le test `tests/integration/extensions-station.test.ts`
(`extensions.permission_granted` au point et sur le poste qui rejoint — assertions présentes
l.113, l.143).

**Reste exact.** Aucun développement si le test est vert : rejouer le test sur l'assemblage,
consigner, clore la ligne dans STATUS.

**Critères.** Test vert sur `devin/preparation-locale` ; aucun accord propre au poste n'ouvre de
droit (déjà garanti par EC-46).

---

## CH-P — Partage

### CH-P1 — `recordingShares.publishProposals` (EC-54) — **LIVRÉ** (2026-10-10)

Implanté : contrat capté `recordingShares.publishProposals { extractionId, projectId,
proposals: [{ proposalId, targetTypeKey, payload: { title, fields } }] }` (20ᵉ méthode du
contrat, catalogue accès `write` portée projet — le « droit de proposer » de chaque type est
décidé dans le gestionnaire par les écritures de service au nom du compte qui publie) ;
`providers.run` gagne `recordingGuard.defer` + issue `drafted` + `drafts` (migration
`providers.0002` : la table propre au poste `provider_runs` est reconstruite pour admettre
l'issue) ; `recording_extractions` gagne `state` (`created`/`to_publish`/`published`) et
`drafts` (migration additive `recordings.0008`, propre au poste) ; `extractActions` passe
`defer` en mode équipe → brouillons présentés (citation rangée dès l'extraction dans
`recording_excerpts`, clé = `proposalId` du brouillon) ; `publishProposals` crée les
propositions **en une transaction** (`s.proposals.create` avec `id` imposé = celui du
brouillon, `sourceKind 'ai'`, `sourceId null`, mention à la place de la citation) — origine :
extraction « à publier » relue + couverture exacte des brouillons (`already_published`,
`drafts_mismatch`) ; rejeu : aucune table propre au poste, proposition déjà créée sautée ;
refus partiel : une proposition refusée refuse tout, l'erreur la nomme ; écran : section
« Propositions à publier dans l'équipe » + bouton « Publier » par extraction, message de
résultat différencié ; mode individuel inchangé (`proposed`, création immédiate).

Tests : intégration `recordings-shares` 33/33 (2 scénarios EC-54 : brouillons/publication/
doublons/refus partiel nommé ; compte sans droit de proposer → FORBIDDEN, extraction intacte) ;
intégration `recordings-excerpts` 11/11 (deux postes réels : proposition répliquée avec le
même identifiant, mention, citation absente des tables répliquées, de `sync_ops`, du point et
du poste B ; extractions absentes de B) ; `recordings` (extraction individuelle inchangée),
`access-recordings`/`access-precisions-m` 8/8 ; unit : contrat-k14 20/20, déclaration+accès
15/15 ; unit-web OK ; typecheck 0 erreur ; e2e partages 2/2.

<details><summary>Diagnostic d'origine</summary>

**État constaté.** Conception complète (`docs/chantiers/M-fournisseurs.md` § « EC-54 ») :
en mode équipe, `recordings.extractActions` crée les propositions par l'appel imbriqué
`providers.run` **non capté** → elles restent sur le poste, leur acceptation est refusée au point.
Pré-câblages déjà livrés : `recording_excerpts` et `recording_extractions` (tables propres au
poste, `recordings/migrations.ts`), citation rangée dans `recording_excerpts` dans tous les modes,
mention `UNSHARED_RECORDING_MENTION` portée par la proposition (`providers/service.ts` ~l.794).
**Absent** : la méthode captée elle-même (0 occurrence de `publishProposals` dans `src/`).

**Reste exact.** (1) Contrat : 17ᵉ méthode captée
`recordingShares.publishProposals { extractionId, projectId, proposals: [{ proposalId, targetTypeKey, payload: { title, fields } }] }`,
identifiants imposés au rejeu, droit de proposer sur le type visé. (2) En mode équipe, l'extraction
ne crée plus les propositions : elle les présente (brouillons propres au poste, état « à publier »
dans `recording_extractions` — migration additive), la publication les crée dans une seule
transaction (source `ai`, `sourceId` null, objet d'accès = projet). (3) Refus partiel : toute la
publication refusée, l'écran dit laquelle (choix réversible consigné). (4) Rejeu : aucune table
propre au poste lue ni écrite. (5) Écran : propositions à publier + geste « Publier ».

**Critères.** Propositions du point et du second poste identiques ; acceptation sur le second
poste rejouée normalement ; octets de la citation absents de `sync_ops`, du journal du point et
de la base du second poste (recherche brute, les deux modes) ; compte sans droit → toute la
publication refusée ; publication rejouée deux fois → pas de doublon ; mode individuel inchangé.

**Vérifications.** intégration deux postes (harnais `recordings-shares.test.ts`), unit-web de
l'écran, recherche brute des citations.

</details>

### CH-P2 — Partage audio (`kind: 'audio'`) — **LIVRÉ `9ccd6de9`** (2026-10-10)

Implanté : `'audio'` ajouté à `RECORDING_SHARE_KINDS` (additif ; `audio_until_c5` gardé pour
l'historique, plus jamais émis) ; **enveloppe v2** (en-tête JSON stricte `{format, version: 2,
kind: 'audio', meetingTitle, meetingDate, mime, fileName, bytes}` sur une ligne, `\n`, puis les
octets bruts — pas de base64 ; `decodeRecordingShareEnvelope` distingue v1/v2 par la première
ligne, lecture stricte dans les deux cas, sorte inconnue → `VALIDATION`) ; borne propre
`RECORDING_SHARE_AUDIO_MAX_BYTES` = 96 Mio utiles (+ en-tête : `…_ENVELOPE_MAX_BYTES`, < borne de
transport `CONTENT_MAX_BYTES` = 128 Mio) ; `sharedContent.maxContentBytes` optionnel dans la
déclaration (défaut 4 Mio) ; `putContent`/`contentRequest` du poste relevés à la borne de
transport (la borne par sorte reste imposée par `publish`) ; `publish` : `version: 1` imposée
(fichier non versionné), lecture du fichier `files/recordings/…` avec confinement dans l'espace,
existence, non-suppression conservation, taille et empreinte SHA-256 revérifiées ; `preview`
exige `kind` (taille, empreinte, autorisation et borne de la sorte) ; `content` rend les
métadonnées audio (jamais de texte) ; `copyFile` (nouvelle lecture, `read` sur la ligne) :
octets écrits en atomique sous `files/recordings/share-copies/` (propre au poste, reliquats
retirés au passage), chemin rendu pour `shell.openPath` (confiné à l'espace) ; écran : boutons
« Partager la transcription… » / « Partager l'audio… » (masqué si audio supprimé), aperçu
différencié, copie reçue « audio » + « Ouvrir », « Lire » inchangé pour la transcription ; mêmes
règles (autorisation, consentement, conservation, arrêt, purge). Aucune migration.

Tests : intégration `recordings-shares` 35/35 (2 scénarios audio : origine — enveloppe v2,
octets hors des opérations et de l'historique, refus fichier manquant/altéré/supprimé/hors
espace/trop grand/consentement retiré ; deux postes réels — copie `held`, métadonnées, fichier
matérialisé octets et empreinte identiques, `copyFile` refusé sur transcription, sorte
inconnue `'video'` tolérée sans casse) ; `sync-contents` 5/5 ; unit : contrat-k14 23/23
(enveloppe v2 : aller-retour, en-tête non conforme, tronqué/rallongé, sorte inconnue, bornes),
déclaration+accès+gel 39/39 ; unit-web 9/9 ; sync-flux + extraits + migrations 92/92 (1 ignoré) ;
typecheck 0 erreur ; e2e partages 2/2 (parcours audio complet dans l'app : bouton, aperçu
autorisé, publication, ligne « audio » active).

<details><summary>Diagnostic d'origine</summary>

**État constaté.** Contrat : `RECORDING_SHARE_KINDS = ['transcript']`, `publish` refuse
`audio_until_c5` (`shares.ts:543`) ; l'ajout de `audio` est prévu **additif** (un poste ancien
présente une sorte inconnue comme un échec reçu — commentaire du contrat). C5 (fichiers par
empreinte, transport en flux, magasin v2) est livré : le prérequis est rempli. Borne actuelle
`SHARED_CONTENT_MAX_BYTES` = 4 Mio — insuffisante pour l'audio : borne par sorte à introduire
(le contenu voyage par le canal des contenus partagés, pas dans les paramètres).

**Reste exact.** (1) `'audio'` dans `RECORDING_SHARE_KINDS` + borne de taille dédiée ;
(2) `publish` : octets de l'audio (fichier `files/recordings/…`, intégrité par empreinte comme la
transcription) ; (3) `preview`/contenu : sorte audio (pas de texte — métadonnées + lecture du
fichier reçu dans `.copies` ou équivalent) ; (4) écran : choix de la sorte au partage, lecture de
l'audio reçu ; (5) règles identiques (autorisation, consentement, conservation, arrêt, purge).

**Critères.** Partage audio bout en bout entre deux postes d'équipe ; droits et portées identiques
à la transcription ; un poste ancien voit une sorte inconnue sans casse ; taille bornée lisible ;
consentement retiré → même comportement que la transcription.

**Vérifications.** intégration deux postes audio, e2e de l'écran, limites de taille.

</details>

### CH-P3 — `retention.automatic` — **LIVRÉ `cdcd4608`** (2026-10-10)

Implanté : réglage du responsable (table répliquée `recording_share_auto_retention`, migration
`recordings.0007`, `setAutoRetention` captée admin/espace — comme prescrit par MC34-MG-6) ;
`publish` admet `automatic: true` à l'origine seulement quand le réglage est actif, la règle portée
fait ensuite foi partout ; `retire` déposé dans la file du poste pour les partages `automatic`
échus (`sweepRetentionDue` : à l'ouverture, sur notices `watchRetentionDue`, et en lecture
opportuniste ; titulaire du jeton inconnu → rien déposé) ; `retireNow` lecture admin pour
l'application explicite (`deadline_not_reached`, `not_active`) ; `autoRetention` lecture ;
`RecordingShareCopy.retentionDueAt` (masquage identique à la date) ; écran : bloc du réglage
responsable, case « automatique » au partage (visible si le réglage est actif), badges « échue »,
bouton « Retirer la copie échue » (responsable). Décision réversible « pas encore disponible »
levée (commentaire `shares.ts` remplacé par le contrôle réel).

Tests : intégration 31/31 dont 4 scénarios nouveaux (réglage lu/idempotent/rejoué + refus tant
qu'inactif ; balayage → file → exécution sous le titulaire ; `retireNow` ; règle portée tenue
après retrait du réglage) ; unit 15/15 déclaration+accès ; unit-web 9/9 ; sync/extraits 151/151 ;
e2e partages 2/2 ; typecheck 0 erreur.

<details><summary>Détail du diagnostic d'origine</summary>

**État constaté.** `retention_auto` est déjà stocké (`recording_shares`, défaut 0) mais `publish`
refuse `automatic: true` (« pas encore disponible », choix réversible `shares.ts:559`). L'échéance
est déjà contrôlée à l'origine et au point (`deadline_not_reached`, `changeState`), `retire` est
« file seulement » (`recordingShares.retire` dans `QUEUE_ONLY_METHODS`, `outboxMethods`),
`enqueueShareCall` existe — **mais n'a aucun producteur** (aucun appel dans `src/`). Trou voisin
confirmé : `flagConsentWithdrawn` n'a pas non plus de producteur — à inscrire comme constat, hors
périmètre ou à corriger selon le même mécanisme.

**Reste exact.** (1) Lever le refus `automatic` ; (2) producteur : écriture locale qui met en file
`recordingShares.retire` pour chaque partage actif `retention_auto = 1` dont l'échéance est atteinte
(compte attendu = auteur ou responsable, selon `enqueueShareCall`) — déclenchée à l'ouverture de
l'espace et/ou après chaque synchronisation, dans une transaction propre au poste ;
(3) comportement : partages existants au réglage, changement de réglage, désactivation (`automatic`
faux → plus aucune mise en file, les éléments déjà en file restent exécutables — règle à écrire) ;
(4) mettre à jour le choix réversible consignant l'indisponibilité (commentaire + STATUS).

**Critères.** Partage `automatic` à échéance : retiré sans geste après le déclencheur, sur le poste
de l'auteur et propagé au point ; jamais retiré avant l'échéance ; `automatic` désactivé → aucun
retrait automatique ; rejeu inchangé ; pas de retrait en double (refus `not_active` absorbé).

**Vérifications.** intégration (horloge contrôlée) + unit sur la mise en file.

</details>

---

## CH-T — Moteur de transcription local (chantier principal)

**État constaté.** R-34 : « moteur et au moins un modèle de transcription hors ligne dans
l'installateur final » ; précision REP-20260929-1200 : modèle utilisable hors ligne sur poste
Windows bureautique courant, sans GPU dédié, 8 Go, évaluation Windows exigée avant choix.
Programme recommandé par l'évaluation de M (`docs/chantiers/M-fournisseurs.md` ~l.527) :
**sherpa-onnx** (Apache-2.0) + ONNX Runtime (MIT), paquets npm `sherpa-onnx-node` +
`sherpa-onnx-win-x64` (extension N-API, 23,5 Mo installés), exécution **hors du processus
principal** ; un seul environnement pour tous les candidats (Whisper, Parakeet, Canary,
Zipformer). Mesures Linux publiées (ex. Whisper small int8 : 400 Mo installés, RTF 0,30/0,52,
TEM 7 % propre / 25 % bruité ; large-v3-turbo : 1 061 Mo, RTF 0,26, TEM 3 %/10,5 %).
La trousse Windows a été remise au propriétaire pour mesure sur poste représentatif ; le choix
formel du modèle après cette mesure **n'est pas consigné dans le dépôt** — la présente mission
délègue le choix (« confirmer ou sélectionner »), consigné comme choix réversible.
État du code : seul un protocole externe `openai-audio` (`transcription.ts`) + moteur simulé de
test ; `transcribe` exige `base_url` + secret du coffre ; aucune sorte « locale ».
`electron-builder.yml` : `asar` sans `extraResources` ni `asarUnpack`.
`docs/DEPENDENCIES.md` annonce déjà whisper.cpp (MIT) comme composant prévu.

**Reste exact.** (1) Sélection : sherpa-onnx (recommandation M) + un modèle compatible 8 Go sans
GPU — défaut retenu sous réserve de la mesure du propriétaire : **Whisper small int8** (400 Mo,
RTF < 1, français correct) ; alternative meilleure qualité : large-v3-turbo (+660 Mo). Choix
réversible consigné. (2) Sorte de moteur « local » : descripteur/protocole nouveau
(`local-sherpa`), connexion sans `base_url` ni secret, accord d'envoi externe **non requis**
(aucun envoi : le libellé « données envoyées acceptées » ne doit pas s'afficher), consentement
d'enregistrement inchangé. (3) Exécution hors processus principal (programme M) : processus de
travail dédié, frontière de messages, arrêt propre, erreurs lisibles (modèle absent/invalide,
audio illisible, mémoire). (4) Installateur : runtime `sherpa-onnx-win-x64` + fichiers du modèle
embarqués (`extraResources`, `asarUnpack` pour le `.node`) ; Windows x64 d'abord ; Linux
documenté si binaire dispo. (5) Absence/invalidité du modèle : état lisible dans « Fournisseurs »,
aucune transcription lancée. (6) Licences : sherpa-onnx Apache-2.0, ONNX Runtime MIT, modèle
Whisper MIT — `npm run licenses` + notice.

**Critère de fin.** Depuis une installation propre (installeur produit par `dist:win`),
l'application transcrit un enregistrement **sans connexion ni service externe**.

**Étapes.** (a) `npm i sherpa-onnx-node sherpa-onnx-win-x64` (versions épinglées, licences
vérifiées) ; (b) module moteur local + protocole `local-sherpa` dans le catalogue/providers ;
(c) processus de travail + dispatch de `transcribe` ; (d) empaquetage (extraResources, unpack,
modèle) ; (e) gestion des erreurs et états ; (f) e2e simulé si possible + test d'intégration du
pipeline local ; (g) `dist:win` réel + essai de transcription hors ligne.

**Risques.** Taille du modèle (400 Mo+ dans l'installeur) ; binaire N-API sous Electron 44 (ABI) ;
licence des fichiers GGML relue par M mais conditions à citer exactement ; mesure Windows du
propriétaire non consignée → le modèle retenu pourra changer (choix réversible).

---

## CH-V — Validation humaine multi-postes

**État constaté.** `docs/VERIFICATION_DEUX_PC.md` existe (13 étapes) ; jamais exécutée entre deux
vraies machines ; les nouveaux lots (partage audio, propositions publiées, conservation
automatique, moteur local) n'y figurent pas.

**Reste exact.** Protocole exécutable : prérequis d'installation ; postes/comptes/rôles ;
scénarios multi-postes couvrant synchronisation, copie invitée, invitation (écran CH-53), partage
de transcription puis **audio**, publication de propositions, conservation automatique ;
scénario de transcription **locale hors ligne après installation propre** ; vérifications de
pagination, quota et traçabilité ; résultats attendus, preuves à recueillir, grille de validation ;
fiche de suivi des anomalies. Vérifications automatisables réellement exécutées ici ; le reste
explicitement « prêt pour validation humaine », jamais « validé ».

**Critère.** Document complet, chaque scénario daté, mesurable, avec preuve attendue ; la recette
humaine n'est déclarée terminée qu'après ses résultats réels.

---

## Journal

- **2026-10-10** — Diagnostic exécuté (code + décisions) ; document créé ; constats :
  `publishProposals` totalement absent ; `audio` prévu additif et débloqué par C5 ;
  `retention.automatic` refusé, `enqueueShareCall` sans producteur (ni `retire` ni
  `flagConsentWithdrawn` — constat annexe) ; `remoteHistory` plafonné par conception ;
  `.copies` sans règle de quota ; MC11-N-3 déjà tranché (N-12), à re-vérifier seulement ;
  moteur local : programme sherpa-onnx recommandé par M, choix de modèle non consigné,
  mission déléguée → choix réversible à consigner ; npm joignable (PONG 330 ms).
- **2026-10-10 (suite)** — CH-L livré `b025e4a5` ; CH-P3 `cdcd4608` ; CH-P1 `a9032d82` ;
  CH-P2 (partage audio) livré `9ccd6de9` : enveloppe v2, borne 96 Mio, `copyFile`, écran et
  tests (intégration 35/35, e2e 2/2, typecheck 0) ; gel `connectors-portees` mis à jour
  (table `recording_share_auto_retention` de CH-P3) ; `npm run verify` complet sous Windows :
  3 191 tests réussis / 72 ignorés / 0 échec, 114 parcours e2e réussis / 1 ignoré.
  Reste : CH-T (moteur local), version installable, CH-V (protocole de validation humaine).
