# Chantier C — Réunions et décisions (sans IA)

- **Branche** : `claude/chantier-c-reunions` (créée depuis `origin/claude/cool-curie-c6snmd`)
- **UC** : UC-29, UC-30 (sans enregistrement audio), UC-32 (compte rendu manuel), UC-33, UC-34, UC-35 ;
  parcours 1 (réunion manuelle) et 3 (sans transcription)
- **Dépend de** (lecture seule) : objets (`items.*`), propositions (`proposals.*` : validation humaine, provenance),
  liens (`links.*`, genre `produced_by`), traits `meeting`/`action`/`decision`, catégories d'état, `shell.*`

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/meetings.ts` (méthodes `meetings.*`)
- `src/core/meetings/**` (logique pure : suggestions d'ordre du jour, détection de doublons, structure du compte
  rendu, schéma du bloc de configuration `modules.meetings`)
- `src/backend/modules/meetings/**` (tables `meeting_*`, fichiers sous `files/meetings/`)
- `src/renderer/features/meetings/**`
- `tests/unit/meetings*.test.ts`, `tests/integration/meetings*.test.ts`, `tests/e2e/meetings.spec.ts`
- `docs/chantiers/C-reunions.md`

Ne pas modifier les méthodes fournies : sans bloc `modules.meetings`, le module applique une configuration par
défaut documentée (un type de réunion générique). Les types de réunion configurables (UC-32) se testent avec une
méthode de test créée par l'API (`methods.createDraft` / `updateDraft` / `publish`). La coordination ajoutera ensuite la
configuration à `builtin.simple` (nouvelle version) et retirera la vue liste « Réunions » en doublon de l'onglet.

## Principes

- Une réunion **est un objet** du type de trait `meeting` (même identifiant dans la liste, le calendrier,
  l'historique). Le module stocke seulement les compléments : ordre du jour, participants, notes, pièces jointes,
  versions du compte rendu.
- Rien n'entre dans les registres officiels sans validation humaine : les actions et décisions issues de la réunion
  sont des **propositions** (`proposals.create`, source = la réunion, extrait = la note) acceptées, modifiées ou
  rejetées explicitement.
- Aucun enregistrement audio ni transcription (question A6 non arbitrée) : l'interface l'indique.

## Résultats attendus

1. **Onglet « Réunions »** d'un projet (si la méthode a un type de trait `meeting`) : réunions à venir et passées ;
   planifier une réunion (création de l'objet réunion).
2. **Préparation** (UC-29) : ordre du jour ordonné (points libres ou liés à des objets) ; **dossier de préparation**
   proposé à partir des données réelles (actions ouvertes, en retard ou proches de l'échéance, décisions à instruire,
   propositions en attente, éléments créés depuis la réunion précédente) ; modifiable jusqu'à la tenue.
3. **Tenue** (UC-30) : participants (présent, excusé, absent), notes par point et générales, marquage « point
   incertain », pièces jointes copiées dans l'espace (ouverture par `shell.openPath`).
4. **Propositions en séance** : depuis une note, proposer une action ou une décision (extrait conservé).
5. **Compte rendu** (UC-32) : brouillon généré par sections selon le type de réunion (par défaut : participants,
   faits et échanges, décisions et actions validées, propositions en attente, points incertains), corrigeable avant
   publication ; publication = version figée ; correction = nouvelle version.
6. **Examen** (UC-33) : accepter, modifier puis accepter, rejeter avec motif, chaque proposition.
7. **Source, doublons, contradictions** (UC-34) : lien vers l'extrait source ; alerte (non bloquante) si une proposition
   ressemble à un objet ouvert ou à une autre proposition ; alerte si une proposition de décision porte sur un sujet
   déjà décidé.
8. **Intégration** (UC-35) : l'objet accepté apparaît sous la même référence dans les vues du projet et dans les
   suggestions de la réunion suivante ; la réunion liste les objets qu'elle a produits.

## Critères de validation

- Unitaires : suggestions d'ordre du jour, similarité/doublons, génération du compte rendu, schéma de configuration.
- Intégration : cycle complet via l'API (préparation, tenue, propositions, compte rendu, publication immuable,
  acceptation/rejet) et persistance après réouverture de l'espace.
- e2e `meetings.spec.ts` : planifier R-1 → l'ordre du jour propose l'action ouverte A-1 → tenue (participants, notes,
  point incertain) → deux propositions (action avec responsable et échéance, décision) → le compte rendu affiche les
  sections attendues → accepter l'action en modifiant l'échéance, rejeter la décision avec motif → A-2 visible dans
  Actions, Kanban, Planning, Calendrier, avec provenance (réunion, validateur) → publier le compte rendu → planifier la
  réunion suivante : A-2 est suggérée → fermer et relancer l'application : tout est conservé.
- `npm run verify` vert.

## Demandes au coordinateur

### Traitées par la coordination (constaté à la fusion du 2026-09-26)

- Vue liste en doublon : `builtin.simple` 1.3.0 la renomme « Registre des réunions » ; l'onglet « Réunions » est celui du module.
- Historique : `data.summary` des événements de module affiché (`history-text.ts`, `ItemEditor`).
- Provenance cliquable vers la réunion d'origine dans la fiche d'un objet.
- `proposals.reject` refuse un projet clôturé ou archivé (vérifié par `meetings-edge.test.ts`).

### Ouvertes (aucune ne bloque le chantier)

1. **Future permission `minutes.publish` (à réaliser avec UC-36, après arbitrage A5)**
   - Objet : réserver la publication d'un compte rendu (création d'une version figée, y compris une correction) aux
     personnes habilitées. La rédaction et la correction du brouillon restent ouvertes aux participants autorisés à
     modifier la réunion.
   - Point de contrôle unique déjà prévu : `MeetingService.assertCanPublish` (`src/backend/modules/meetings/service.ts`),
     appelé par `meetings.publishMinutes` et par lui seul. Il suffira d'y ajouter la vérification du noyau
     (`FORBIDDEN` avec message français) quand le contrat de droits existera.
   - Interface : masquer ou désactiver « Publier la version N » avec l'explication, sans masquer les versions publiées.
   - Historique : l'événement `meetings.minutes_published` porte déjà l'auteur ; ajouter le rôle utilisé si le contrat
     de droits le fournit.
   - Aucune règle d'attribution par défaut n'est proposée (qui publie relève de l'organisation, pas du produit).
2. **Exemples de types de réunion** : `src/core/meetings/examples.ts` (`EXAMPLE_MEETINGS_CONFIG`, API
   `meetings.examples`) fournit trois types génériques — « Réunion de pilotage », « Point d'équipe », « Atelier » —
   valides et modifiables. Ils ne sont appliqués à **aucune** méthode fournie. Options pour la coordination et le
   chantier B : (a) bouton « Insérer les exemples de réunions » dans l'éditeur du Studio, qui copie le bloc dans le
   brouillon de l'utilisateur ; (b) nouvelle version de `builtin.simple` avec ce bloc, si l'utilisateur le décide.
   Je recommande (a) : la méthode fournie reste neutre.
3. **Journal des contrats** (`CONTRACTS.md` §8) : à consigner, changements additifs du module : méthode
   `meetings.examples` (sans paramètre, sans écriture) ; événements `meetings.proposal_accepted` (données
   `alertsAtDecision`, `modified`, `itemRef`) et `meetings.proposal_rejected` (`reason`).
4. **Cycle de vie d'une réunion** (inchangé) : le module s'appuie sur les catégories d'état (`done` = tenue →
   ordre du jour figé ; `cancelled` = annulée → contenu figé, examen des propositions encore possible). Un bouton
   « Marquer comme tenue » dans l'onglet demanderait un indicateur d'état dans le contrat de méthode ; non demandé.

## Journal

- 2026-09-26 — fiche créée par la coordination.
- 2026-09-26 — Base vérifiée : `npm ci` puis `npm run verify` vert (39 tests, 3 e2e). Note d'environnement : le binaire
  Electron n'avait pas été téléchargé par `npm ci` derrière le proxy Cloud ; résolu par
  `NODE_USE_ENV_PROXY=1 node node_modules/electron/install.js` (aucun fichier du dépôt modifié).
- 2026-09-26 — Contrat `meetings.*`, logique pure (`src/core/meetings/`), module backend (migration
  `meetings.0001_init`, service). Vérifié : `npx vitest run` (14 unitaires + 13 intégration du module, 66 au total). Poussé.
- 2026-09-26 — Interface (onglet « Réunions ») et parcours e2e `meetings.spec.ts`. Libellés neutres vis-à-vis des types
  configurés (« [Action] », « Proposition · Décision », « validation : … »). Vérifié : `npm run verify` vert (66 tests,
  4 e2e). Poussé.
- 2026-09-26 — Fusion de `origin/claude/cool-curie-c6snmd` (f55f5c4 : cockpit UC-15, règles UC-11, `builtin.simple`
  1.2.0) sans conflit. Vérifié sur l'assemblage de la branche : `npm run verify` vert (87 tests, 6 e2e dont
  `meetings.spec.ts`), `npm run licenses` vert (aucune dépendance ajoutée). Poussé. Reste : intégration par la
  coordination.

- 2026-09-26 (reprise) — Fusion de `origin/claude/cool-curie-c6snmd` (bb42ffb : intégration A, B, C, UC-14, vague 4
  pré-câblée). Demandes 1 à 4 traitées par la coordination. `npm run verify` vert (167 tests, 10 e2e).
- 2026-09-26 — Parcours difficiles : formulations « Doublon possible » / « Contradiction possible » ; confirmation avant
  d'accepter une proposition signalée ; alertes enregistrées avec la décision ; version figée et sections modifiées
  affichées avant une correction ; échec de copie de pièce jointe sans résidu ; copie de secours locale des saisies
  non enregistrées ; bandeaux « tenue » / « annulée » ; exemples de types de réunion ; point de contrôle
  `assertCanPublish`. Tests : `tests/integration/meetings-edge.test.ts` (10), 5 unitaires ajoutés, second parcours
  e2e. Poussé.
- 2026-09-26 — Fusion de beae771 (UC-09, UC-20, UC-22) sans conflit. `npm run verify` vert (189 tests, 12 e2e),
  `npm run licenses` vert. Poussé.

## Compte rendu final

### Statut honnête

| UC | Couverture | Statut |
|---|---|---|
| UC-29 Préparer | Planification (création de l'objet réunion), ordre du jour ordonné (points libres ou liés à un objet, monter/descendre, renommer, retirer), dossier calculé sur les données réelles (actions en retard, à échéance sous 14 jours, autres actions ouvertes, décisions à instruire, propositions en attente, suites de la réunion précédente, éléments créés depuis), modifiable jusqu'à la tenue | intégré sur la branche du chantier, parcours e2e passé ; **non vérifié sur l'assemblage de coordination** |
| UC-30 Tenir (sans audio) | Participants (présent, excusé, absent, non renseigné), notes par point et générales, point incertain, pièces jointes copiées sous `files/meetings/<réunion>/` (empreinte SHA-256, ouverture par `shell.openPath`) ; mention visible « aucun enregistrement audio ni transcription » | idem ; enregistrement audio **hors périmètre** (A6) |
| UC-32 Compte rendu (manuel) | Brouillon généré par sections selon le type de réunion (défaut : participants, faits et échanges, décisions et actions validées, propositions en attente, points incertains), corrigeable, publication = version figée (déclencheurs SQL), correction = nouvelle version avec motif obligatoire ; types configurables par `modules.meetings` | idem |
| UC-33 Examiner | Accepter, modifier puis accepter, rejeter avec motif obligatoire, pour chaque proposition ; rien n'entre au registre avant | idem |
| UC-34 Source, doublons, contradictions | Extrait source et point d'origine conservés et affichés ; alertes non bloquantes : doublon d'objet ouvert, proposition semblable en attente, décision proche d'une décision déjà prise ; affichées pendant la saisie et à l'examen | idem ; heuristique lexicale (voir limites) |
| UC-35 Intégrer | Objet accepté créé par le noyau (provenance, validateur), lien `produced_by` (et `decided_in` pour une décision) ; même référence dans Actions, Kanban, Planning, Calendrier ; liste des éléments produits par la réunion ; suggestion dans le dossier de la réunion suivante | idem |

« Intégré » au sens de `CONTRACTS.md` §6 (fusionné dans la branche de coordination) reste à faire par la coordination.

### Fichiers créés ou modifiés (tous attribués au chantier)

- `src/core/contracts/api/meetings.ts` — contrat : 24 méthodes `meetings.*`, types de résultat.
- `src/core/meetings/` — `config.ts` (schéma du bloc `modules.meetings`, configuration par défaut), `similarity.ts`
  (similarité, alertes), `preparation.ts` (dossier, réunion précédente), `minutes.ts` (génération du compte rendu),
  `index.ts`.
- `src/backend/modules/meetings/` — `index.ts` (gestionnaires), `migrations.ts` (`meetings.0001_init` : tables
  `meeting_details`, `meeting_agenda`, `meeting_participants`, `meeting_attachments`, `meeting_proposals`,
  `meeting_minutes_drafts`, `meeting_minutes` figée), `service.ts`.
- `src/renderer/features/meetings/` — `index.tsx` (onglet), `MeetingsTab.tsx`, `MeetingView.tsx`,
  `PreparationPanel.tsx`, `SessionPanel.tsx`, `ProposalDialog.tsx`, `ReviewPanel.tsx`, `MinutesPanel.tsx`,
  `AlertList.tsx`, `common.ts`, `meetings.css` (classes `meetings-*`).
- `tests/unit/meetings.test.ts` (14), `tests/integration/meetings.test.ts` (13), `tests/e2e/meetings.spec.ts` (1 parcours).
- `docs/chantiers/C-reunions.md`.

### Commandes exécutées et résultats (branche `claude/chantier-c-reunions`, après fusion de f55f5c4)

- `npm run verify` → types OK, frontières conformes, **87 tests** unitaires/intégration OK, **6 parcours e2e** OK
  (dont `meetings.spec.ts` ≈ 11 s, avec fermeture et relance réelles d'Electron sous xvfb).
- `npm run licenses` → OK ; aucune dépendance nouvelle.
- Captures du parcours : `test-results/screens/c01-preparation.png` … `c06-reunion-suivante.png` (non versionnées).

### Décisions de conception prises dans le module (réversibles)

- Réunion précédente = dernière réunion non annulée de date antérieure (ou même date, créée avant).
- « Proche de l'échéance » = dans les 14 jours après la date de la réunion (`DUE_SOON_DAYS`).
- Ordre du jour figé quand la réunion est dans un état de catégorie `done` ; tout le contenu figé si `cancelled`.
- Seuls les types de trait `action` ou `decision` peuvent être proposés depuis une réunion.
- Une réunion créée hors du module (bouton « + Réunion ») fonctionne : ses compléments sont créés à la première écriture.
- Pièce jointe : 100 Mo au plus ; copie atomique (fichier temporaire puis renommage), rien n'est enregistré si la copie
  échoue ; le retrait supprime le fichier de l'espace (la trace reste dans l'historique avec l'empreinte).

### Limites

- Similarité lexicale (mots normalisés, coefficient de Dice) : ne détecte pas les synonymes (« Choisir » / « Choix »),
  seuil fixe 0,6. Les alertes n'étant jamais bloquantes, l'humain arbitre ; pas d'IA par principe.
- Contradiction = décision proposée proche d'une décision de catégorie `done` ; pas d'analyse du sens.
- Pas de contrôle de révision sur les points, participants et notes (poste unique, verrou d'espace) ; le brouillon de
  compte rendu en a un (`rev`).
- Pas d'export du compte rendu (document Word/PDF) : relève des modèles documentaires (vague 4, UC-23 à 25).
- Historique : les événements du module s'affichent avec leur code technique tant que la demande n° 2 n'est pas traitée.
- Vérifié sous Linux uniquement (sources construites) ; non exécuté sur l'application empaquetée ni sur Windows.

### Questions ouvertes

- A6 (confidentialité, conservation) : conditionne tout enregistrement audio ou transcription (UC-31). Rien n'est
  enregistré aujourd'hui.
- Faut-il des types de réunion par défaut plus riches dans la méthode fournie (copil, point d'équipe…) ? Choix
  laissé à la coordination et à l'utilisateur, sans règle Exempleville.
- Publication du compte rendu : faut-il la réserver à un rôle (UC-36, A5) ? Aujourd'hui, tout utilisateur de l'espace.

## Compte rendu de reprise — 2026-09-26 (fiabilité et clarté)

### Parcours vérifiés sous Linux (sources construites, Electron sous xvfb)

Commande : `npm run verify` sur `claude/chantier-c-reunions` après fusion de beae771 → types OK, frontières
conformes, **189 tests** unitaires et d'intégration, **12 parcours e2e**, tous verts. `npm run licenses` vert, aucune
dépendance ajoutée.

| Parcours difficile | Preuve automatisée | Comportement vérifié |
|---|---|---|
| Réunion déjà tenue | `meetings-edge.test.ts` « réunion déjà tenue » ; e2e n° 2 | Ordre du jour figé (message explicite) ; notes, propositions, compte rendu toujours possibles ; bandeau « Réunion tenue » ; générer ou publier le compte rendu n'accepte aucune proposition |
| Réunion annulée | `meetings-edge.test.ts` (2 cas) ; e2e n° 2 | Participants, ordre du jour, pièces jointes, type, compte rendu refusés (`IMMUTABLE`) ; propositions en attente encore acceptables ou rejetables par un humain ; versions publiées consultables ; reprise possible par changement de statut ; projet clôturé : examen refusé (`FORBIDDEN`) |
| Correction d'un compte rendu publié | `meetings-edge.test.ts` ; `meetings.test.ts` ; e2e n° 2 | Version 1 inchangée (contenu et empreinte) ; motif obligatoire ; version 2 créée et tracée ; interface : « version N publiée et figée », sections qui changeront, publication désactivée si rien ne change |
| Copie de pièce jointe en échec | `meetings-edge.test.ts` (2 cas) ; e2e n° 2 (fichier absent) | Message avec cause lisible ; aucune ligne en base, aucun fichier partiel, aucun événement ; fichier trop gros refusé avant copie ; source illisible distinguée (`FORBIDDEN`) |
| Fermeture et réouverture au milieu d'un brouillon | `meetings-edge.test.ts` ; e2e n° 2 | Brouillon enregistré conservé avec sa révision ; révision antérieure refusée (`CONFLICT`) ; corrections et notes **non enregistrées** proposées à la reprise (« Reprendre la saisie » / « Abandonner la saisie »), jamais écrites dans l'espace sans « Enregistrer » |
| Propositions proches ou contradictoires | `meetings.test.ts` (unitaires) ; `meetings-edge.test.ts` ; e2e n° 2 | Signalement mutuel ; toujours « Doublon possible » / « Contradiction possible » avec la similarité et « aucun conflit n'est établi » ; confirmation « J'ai vérifié : accepter » (ou case à cocher dans « Modifier puis accepter ») ; alertes enregistrées avec la décision ; après acceptation, l'autre proposition signale l'objet créé |
| Provenance d'une action validée | `meetings-edge.test.ts` ; e2e n° 1 | Après réouverture : proposition, réunion source, validateur, date, « modifiée avant validation », extrait, point d'origine, lien `produced_by`, corrélation dans l'historique ; valeurs proposées d'origine conservées dans la proposition |
| Validation humaine explicite | tous les tests ci-dessus | Aucune proposition n'est acceptée par la génération ou la publication du compte rendu ; chaque acceptation ou rejet est un appel explicite de l'utilisateur, rejet motivé |

Captures : `test-results/screens/c07-reprise-apres-fermeture.png`, `c08-reunion-annulee.png` (non versionnées).

### Fichiers modifiés (tous attribués au chantier C)

`src/core/contracts/api/meetings.ts` (ajout `meetings.examples`), `src/core/meetings/similarity.ts`, `minutes.ts`,
`examples.ts` (nouveau), `index.ts` ; `src/backend/modules/meetings/index.ts`, `service.ts` ;
`src/renderer/features/meetings/AlertList.tsx`, `common.ts`, `MeetingView.tsx`, `MinutesPanel.tsx`,
`PreparationPanel.tsx`, `ReviewPanel.tsx`, `SessionPanel.tsx`, `RecoveredBanner.tsx` (nouveau), `meetings.css` ;
`tests/unit/meetings.test.ts`, `tests/integration/meetings-edge.test.ts` (nouveau), `tests/e2e/meetings.spec.ts` ;
cette fiche.

### Limites

- Comparaison lexicale seulement : synonymes et reformulations éloignées non détectés ; une contradiction de fond sans
  mots communs passe inaperçue. C'est une aide à l'examen, pas un contrôle.
- La copie de secours des saisies non enregistrées est propre au poste (stockage local de l'application), pas à
  l'espace : elle ne suit pas une sauvegarde ni un autre poste, et n'existe que pour les notes et le compte rendu.
- L'échec d'écriture en cours de copie est testé par un obstacle sur le disque ; disque plein et droits refusés ne sont
  pas simulés (les tests tournent en `root`), seul leur message est prévu.
- Aucun contrôle de révision sur points, participants et notes (un seul poste écrit grâce au verrou d'espace).
- Hors périmètre, non développés : enregistrement audio et transcription (A6), export Word/PDF du compte rendu
  (chantier Documents).
- Non vérifié sur l'application empaquetée ni sous Windows ; intégration dans la branche de coordination à faire par
  la coordination.

### Décisions encore attendues

- A6 : politique de confidentialité et de conservation des enregistrements (préalable à UC-31).
- A5 / UC-36 : qui peut publier un compte rendu (permission `minutes.publish` proposée ci-dessus).
- Exemples de types de réunion : insertion depuis le Studio (recommandé) ou nouvelle version de la méthode fournie —
  choix de la coordination et de l'utilisateur.
- Seuil de similarité (0,6) et horizon « proche de l'échéance » (14 jours) : valeurs de travail, à confirmer à l'usage.

## Compte rendu de reprise � 2026-10-09 (pi�ces jointes indisponibles, REP-20261009-2130)

### Objet

Une ligne `meeting_attachments` r�pliqu�e ne dit pas que le fichier est sur ce poste (rejeu avant l'arriv�e du
contenu, retrait manuel, chemin occup�). Chaque `Attachment` rend maintenant `file` � �tat relev� sur le
disque � chaque lecture, jamais stock� ni synchronis� : `available` / `modified` (taille diff�rente) /
`missing` / `inaccessible` (lien, non-fichier, illisible � `lstatSync`, jamais suivi), plus `restorable`
(contenu au magasin `files/.contents`) et `detail` (motif lisible). `meetings.restoreAttachmentFile` repose
le contenu au chemin d�clar� : r�paration propre au poste � aucune ligne modifi�e, aucun �v�nement, m�thode
d�clar�e non capt�e ; jamais d'�crasement (refus exacts arr�t�s). Si le contenu manque au magasin,
`sync.fetchContent` (m�thode de K, REP-20261009-2230 point 3) est tent�e une fois par `invoke` � `UNSUPPORTED`
ou refus laissent le refus � contenu absent �. Interface � Tenue � : �tat par ligne, badge et message,
� Ouvrir � jamais actif sans fichier, � R�tablir le fichier � quand le contenu est l�, � R�essayer � sinon,
� Retirer � inchang� ; titre de section pluralis�. Copies invit�es (R-48, point 4) : section � R�unions o�
je suis invit� � sur l'�cran � Toutes les r�unions �, document en lecture seule (`meetings.getGuestCopy`),
pi�ces en m�tadonn�es seules � � R�cup�rer � appelle `sync.fetchCopyAttachment` par le pont brut (m�thode
de K, consomm�e d�fensivement), puis � Ouvrir � depuis le chemin rendu ; aucun chemin local affich�.

### Fichiers

`src/core/contracts/api/meetings.ts` (`AttachmentFile`, `file`, `meetings.restoreAttachmentFile`) ;
`src/core/access/catalog.ts` (droit � R�tablir le fichier d�une pi�ce jointe �, cible r�solue par la ligne) ;
`src/backend/modules/meetings/service.ts`, `index.ts` (gestionnaire, `uncapturedMethods`) ;
`src/renderer/features/meetings/SessionPanel.tsx`, `MeetingView.tsx`, `GuestCopyPanel.tsx` (nouveau),
`AllMeetingsPage.tsx`, `meetings.css` ; `tests/unit/meetings.test.ts` (fixture), `tests/unit-web/meetings-pieces-indisponibles.test.ts` (nouveau), `tests/integration/meetings-attachments-indisponibles.test.ts` (nouveau), `tests/e2e/meetings.spec.ts` (parcours pi�ce supprim�e), `tests/integration/copies-lecture.test.ts` (fixture `copy` ant�rieure), cette fiche.

### V�rifications

- `npm run typecheck` : OK. `lint:boundaries`, `lint:overlaps` : conformes, aucun chevauchement.
- Vitest cibl� : `meetings-attachments-indisponibles` 12/12 ; `meetings*` + `sync-fichiers*` + `meetings-copies`
  + `meetings-guests` 73/73 ; `copies-lecture` 20/20 ; `sync-contents` 5/5 ; `access`/`sync-portees-declarees`/`copies-partielles`/`acces-copies` verts ; `meetings-pieces-indisponibles` 9/9 (SSR).
- �chec pr�existant corrig� : `copies-lecture` attendait un `Item` sans le marqueur `copy` ajout� par 34eedc40.

### Hypoth�ses de synchronisation

- `sync.fetchContent { sha256, size }` d�pose le contenu au magasin de l'espace ; `sync.fetchCopyAttachment
  { copyKind:'meeting', copyId, attachmentId }` rend `{ absolutePath }` (cache propre au poste). Les deux sont
  des m�thodes de K non branch�es dans cette arborescence : consommation d�fensive, refus lisible sinon.
- Le cache des copies est purg� par la synchronisation (retrait de copie) � hors chantier.

### Limites et points ouverts

- Le lien symbolique n'est �valu� que si la plateforme le permet (le test l'ignore sinon, motif consign�).
- � R�essayer � sur `inaccessible` recharge le d�tail de la r�union ; pas de surveillance du disque.
- `file` n'est pas dans le document invit� (contrat fig�, v�rifi� par test) ; les pi�ces d'une copie ne sont
  pas mat�rialis�es sans `sync.fetchCopyAttachment` branch�e � l'�cran montre le message lisible � la place.
- Sc�nario e2e de la copie invit�e non jou� (injection d'une copie sans point de synchronisation impossible
  dans le harnais actuel) ; couvert par les tests SSR et d'int�gration existants.
