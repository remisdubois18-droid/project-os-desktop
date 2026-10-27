# COLLAB-1-DOCUMENTS — Conception : réplication des documents et des packs entre les postes d'une équipe

- **Branche** : `claude/collab-1-documents` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-42, UC-27, UC-25, UC-23, UC-13
- **État** : conception écrite et relue (2026-10-27) : `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` ; en attente des réponses Q1 à Q3 du propriétaire et de l'ordre avec `sd-FUITE-PC` / COLLAB-0 avant de lancer DOC-0 (lancé le 2026-10-27 par ORCH, vague 36, décisions D-47)
- **Estimation** [H] : 3 à 5 $ (lecture et conception)

## Mission

**Décision du propriétaire (D-47, 2026-10-27)** : « Tout corriger : conflits et documents ». La passe complète a relevé (UC-27, UC-42) : en équipe sur plusieurs postes, **les lignes des documents et de leurs versions (fiches, modèles) et les packs ne sont pas répliqués** : un document créé sur un poste n'est pas dans l'onglet Documents d'un autre ; le « Dossier des documents » ne partage que l'emplacement des fichiers, pas les lignes (`src/backend/modules/documents/index.ts` ≈ l. 247-249, `src/backend/api/dispatcher.ts` ≈ l. 75, `src/backend/modules/packs/`). Note de contexte : le recadrage du 2026-10-25 (`docs/revue/RECADRAGE_2026-10-25.md`) avait mis en pause « l'équipe complète (SD) » ; D-47 la rouvre pour ce besoin précis, ce que le document rappelle.

Livrable : `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` qui, après lecture de `docs/conception/propositions-2026-10-17/sync-documents.md` et de son chiffrage du 2026-10-23, de `docs/conception/COLLABORATION.md`, de la réplication des imports (REP-IMP : `imports.apply` rejoué, `equivalentTo`, `stationColumns`, `stationFileDirs`, `docs/chantiers/REP-IMP*.md` — le patron qui a déjà résolu « répliquer par rejeu d'opérations et fichiers à part »), du module `documents` (fiches, versions, modèles, conservation, `files/documents/**`, dossier partagé et réalignement P4E/P4F), des fichiers par empreinte (C5 : `UC42.fichiers-c5`) et du module `packs` :
1. établit ce qui est **répliqué aujourd'hui** et ce qui ne l'est pas (tableau par table et par méthode, avec fichier:ligne) ;
2. propose le mécanisme : opérations à capturer et rejouer, octets des fichiers (par empreinte, par le dossier partagé, ou les deux), ordre fichier/ligne, doublons, suppression, version concurrente d'un même document (conflit à présenter), droits (lecture seule, projet non lu), taille maximale, poste en retard, réalignement, sauvegarde/restauration ;
3. dit les **contrats partagés** et migrations touchés, qui les modifie et dans quel ordre, compatibilité avec un poste plus ancien ;
4. découpe en **tranches** (documents, versions et fichiers ; modèles ; packs), fichiers attribués, essais (intégration à deux postes simulés, e2e, `tests/qualite/equipe-deux-instances.spec.ts` à deux instances réelles), coût [H], risques ; une revue adversariale à prévoir sur le code, comme pour REP-IMP ;
5. liste les **questions** au propriétaire avec une recommandation (par exemple : un document versionné sur deux postes en même temps).

Une relecture adversariale de ton document avant de pousser est obligatoire.

**Hors mission** : tout code, tout essai, les contrats, les fichiers de `sync/` et de `documents/`.

## Fichiers attribués (seuls modifiables)

- `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` (nouveau, seul fichier de contenu)
- `docs/chantiers/COLLAB-1-DOCUMENTS.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après `docs/revue/PASSE_COMPLETE_2026-10-27.md`.
2026-10-27 — Lecture (code `documents`, `packs`, `sync/contents`, patrons REP-IMP et pièces jointes des réunions, fiche SD en extraits, branche SD non intégrée) ; base `bafdc2d`.
2026-10-27 — Document écrit : mécanisme « journaliser sous » + fichiers par empreinte ; tranches DOC-0 à DOC-4 (46 à 79 $ [H], + 4 à 8 $ côté K) ; questions Q1 à Q3.
2026-10-27 — Relecture adversariale du document faite (§7 : 21 cas, 7 ajouts) ; poussé sur `claude/collab-1-documents`.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, **conception seulement : aucun code, aucun essai modifié**. Tu écris un seul document (voir « Fichiers attribués »). Lis les sources avant d'écrire ; cite fichier et ligne pour chaque constat ; sépare ce que tu as **lu**, ce que tu **déduis**, ce que tu **proposes** et ce qui reste **ouvert** (CLAUDE.md « Vérité et traçabilité »). N'invente aucune règle métier : une décision qui manque est une question au propriétaire, écrite comme telle.
- Une seule relecture adversariale de ton propre document avant de pousser : cherche ce qui casserait (cas limites, droits, sécurité, taille, rejeu, ordre des opérations) et ajoute-le au document.
- Aucune dépendance nouvelle ; aucune règle de sécurité n'est affaiblie ; stabilise les contrats partagés **sur le papier** : un seul responsable modifie un contrat à la fois, dis lequel.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche (`npm ci --ignore-scripts` n'est utile que si tu lances un essai de lecture). Rends : le document, ce que tu as lu, ce que tu proposes (tranches, ordre, coût [H], essais), points ouverts.
- Le journal de cette fiche reçoit une ligne par étape.
