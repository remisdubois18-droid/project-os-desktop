# Compte rendu de l'auteur — fiche `uc08-visibilite` v17 (2026-10-20)

Fichier écrit en place : `/home/user/project-os-desktop/docs/conception/propositions-2026-10-17/uc08-visibilite.md` (v17, 168 Ko, 1 555 lignes ;
v16 : 208 Ko). Seul fichier modifié (`git status`) ; aucun commit, aucun code. Statut : « à relire (tour 1 de la v17) ».

**Changements**
- Q-RO-SH (a) et Q-DES-DOC (b) cités mot pour mot [D] et traduits en deux listes fermées : `MEETING_SHARES` (publish, requestGrant, preview,
  stop, purge) et `DESIGNATED_DOCUMENT_WRITES` (items.update, items.transition, documents.importVersion, documents.generate d'un document
  existant). RO-1 étant à la coordination : tranche nouvelle **RO-1b** (même fichier `partial-write.ts`), prête dès l'intégration de RO-1.
  ACC-2 (`read_write`) importe la même liste. Catalogue inchangé : Rémi reste refusé par la décision ordinaire (mineur 2).
- Réunion d'un enregistrement : port nouveau `meetingOfCall` (types.ts + recordings) lu par RO-2 ; `resolveRecordingSharesAccessTarget`
  inchangée (y mettre la réunion typerait la cible de stop/purge/preview et ouvrirait le partage à qui n'écrit que les réunions).
- Les 4 réponses du 2026-10-20 : I-i, I-j (`providers.test` hors prédicat), I-l, I-n passent en [D] ; RJ n'attend plus rien ; MaxE (le Max
  de la question) ajouté aux cas rouges de RJ ; §4.5 : plus d'interprétation en attente.
- 8 mineurs traités (§8) ; notes exactes aux constructeurs pour T8-b (mineur 1) et RO-1 (mineurs 3 et 7), non appliquées.
- Tranches préparées avec fichiers, condition de lancement, essais et mutations, modèle/effort (accès : Opus 5.5 xhigh) : T8-c (nouvelle,
  guides du 20 octobre), RO-1b, RJ (touche aussi une clause des guides), E2-b, FRR, ACC-1b, FIP-a, RO-2 ; ordre imposé au §3.2 ; tableau
  « prête dès l'intégration de » au §3.3 ; section 9 « Livraisons à intégrer » (vide, gabarit) ; annexe remplacée par la note demandée.
- P-8 refait (fetch, 122 branches distantes) : sessions ap, cf, sec, uc08 ne touchent que leurs fiches ; pas de branche sd ; arbres de la
  coordination hors conteneur (vérification incomplète de leur contenu) ; branches anciennes : commits non intégrés tous antérieurs au 2026-10-14.

**Sondes** (arbre détaché `/dev/shm/uc08v17/tree`, retiré) : `sonde-guides` (texte T8-b corrigé 77/77, T8-c 91/91, RJ 93/93, rouges avant ;
le texte v16 non corrigé fait échouer le cas négatif) ; `sonde-catalogue` (88 capacités : 45 partielles / 43 refusées avec RO-1b). Aucun
essai du dépôt lancé : pas de `node_modules` dans ce conteneur.

**Question nouvelle (réelle), §4.4** : **UC08-RELIRE-DOC** — « Enregistrer comme nouvelle version » (document lié modifié dans Word,
`documents.syncExternal({ documentId })`) compte-t-il comme un dépôt de version ? Recommandé (a) oui. Ne retient aucune tranche (sans
réponse : refusé ; avec (a) : une ligne dans RO-1b ou RO-2).

**Points douteux / à signaler à la coordination**
- Registre : l. 556-557 (« Bloquée : uc08-RO ») périmée ; l. 552 chemin faux (`tests/integration/access-precisions-m.test.ts`).
- Zones IDENTITE (`access/**`) et AUDIO (`recordings/{service,index,migrations}.ts`) « actives » au registre sans branche au dépôt : C-3 à
  faire au moment A de RO-2.
- Choix [P] à relire : « sa réunion » pour le partage = réunion dont il tient les enregistrements (startCapture/recordConsent/importAudio) ;
  stop/purge permis quand l'enregistrement est sur un autre poste ('unverifiable') ; condition « droit de modifier l'action » pour les
  documents liés ; T8-c fait passer la cellule UC-08 d'etats.md de 2,5 k à 4,7 k signes (ux-aide-etats non rejoué).
- Refus de MaxE sur le rejet et de Rémi sur le partage : déduits du code, non sondés.

**Complément (après UC08-RELIRE-DOC (a), `3672ea36`)** : [D] cité (§1.1, §4.4) ; `documents.syncExternal` d'un document lié dans
`DESIGNATED_DOCUMENT_WRITES` (RO-1b, RO-2, ACC-2), cas et mutations ajoutés ; plus aucune question ouverte ; sondes rejouées à `3672ea36` :
catalogue 46 partielles / 42 refusées sur 88 ; guides T8-c 93/93, RJ 95/95. Non commité (la v17 initiale a été commitée par la coordination, `780de184`).

## Tour 2 (2026-10-20)
- Fiche réécrite (1199 l.), non commitée, statut « à relire (tour 2) », tête `e56869dc`, P-8 refait.
- UC08-SIMPLIFIER appliquée : 12 tranches v1 (RO-1s, RJ, FIP-a, RO-2, T1a, T1b, T1c, T1g-n, T1g-e, FIP-b, T2a, T2b) + E2-b/FRR en construction ; reports en §3.6.
- B1 (même projet, cas rouge + mutation), M1 (limite M1-h), M2 (tests rougis par RO-2 + responsables ; notes CF, SEC, AP ; UC08-RO-IMPORT cité), m1-m9 : §8.
- Sondes dans /dev/shm/uc08v17t2 (détaché), retiré. check-overlaps : « vérification incomplète » comme pour toutes les fiches (aucune section « Fichiers attribués », voulu).
