# COLLAB-0-CONFLITS — Conception : conflits à deux postes (A2, A3, A5, A6, RV1)

- **Branche** : `claude/collab-0-conflits` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-42, UC-29, UC-30, UC-19, UC-09
- **État** : lancé le 2026-10-27 par ORCH (vague 36, d'après les réponses du propriétaire à la passe complète : décisions D-47)
- **Estimation** [H] : 2 à 4 $ (lecture et conception)

## Mission

**Décision du propriétaire (D-47, 2026-10-27)** : « Tout corriger : conflits et documents ». Ce chantier prépare la correction des **cinq conflits à deux postes** aujourd'hui figés par cinq `it.fails` de `tests/integration/sync-capacites-equipe.test.ts` (l. 934, 956, 994, 1005, 1016) : **A2** point d'ordre du jour modifié sur deux postes (`meetings.updateAgendaPoint`) ; **A3** notes générales d'une réunion (`meetings.updateNotes`) ; **A5** référence de base capturée sur A pendant qu'un jalon est planifié sur B (`baselines.capture`) ; **A6** rôle de projet, même personne, compte associé différent ; **RV1** A nomme le chef, B le commanditaire du même projet. Effet actuel : aucun conflit n'est présenté, la seconde écriture passe par-dessus la première et le second poste **diverge** sans le dire.

Livrable : un document de conception `docs/conception/COLLAB_CONFLITS_2026-10-27.md` qui, après lecture de `docs/conception/COLLABORATION.md`, de `docs/conception/propositions-2026-10-17/sync-documents.md`, du module `src/backend/modules/sync/` (capture des opérations, rejeu, détection de conflit, réalignement, les conflits déjà gérés : `proposal-decision`, QA-07 à QA-12 dans `docs/qualite/ANOMALIES.md` et `tests/qualite/propositions-deux-postes.spec.ts`), des cinq essais et des modules concernés (`meetings`, `baselines`, `phases`/rôles) :
1. explique, pour **chaque** cas, pourquoi il diverge aujourd'hui (chemin exact capture → point → rejeu, avec fichier:ligne) ;
2. propose le **mécanisme minimal** qui le fait converger **en présentant un conflit à arbitrer** (réutiliser un type de conflit existant ? ajouter un jeton de version de base ? où se vérifie-t-il, à la capture, au point ou au rejeu ?), en disant ce qui est **commun** aux cinq cas et ce qui est propre à chacun ;
3. dit quels **contrats partagés** et quelles **migrations** seraient touchés, **qui** (un seul responsable à la fois) les modifie et dans quel ordre, et la compatibilité avec un poste d'une version antérieure (T6 : tous les postes mis à jour avant d'écrire) ;
4. découpe en **tranches** exécutables (≤ 4), avec fichiers attribués, essais (les cinq `it.fails` deviennent des essais ordinaires), preuve e2e à deux postes simulés et par `tests/qualite/equipe-deux-instances.spec.ts` (deux instances réelles), coût [H] et risques ;
5. liste les **questions** au propriétaire (règle de résolution : dernier écrivain, le point gagne, arbitrage humain ?) avec une recommandation.

Une relecture adversariale de ton document avant de pousser est obligatoire (cas limites : hors ligne long, trois postes, droit retiré entre-temps, rejeu interrompu, ordre des opérations).

**Hors mission** : tout code, tout essai, les contrats, `sync-capacites-equipe.test.ts` (aucune marque `it.fails` n'est retirée ici).

## Fichiers attribués (seuls modifiables)

- `docs/conception/COLLAB_CONFLITS_2026-10-27.md` (nouveau, seul fichier de contenu)
- `docs/chantiers/COLLAB-0-CONFLITS.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après `docs/revue/PASSE_COMPLETE_2026-10-27.md`.
2026-10-27 — Lecture faite (fiche, COLLABORATION.md, sync-documents.md T0/T0n/T0j/T0m/T6r, module `sync`, `authority.ts`, `conflicts.ts`, `meetings`, `baselines`, `phases`, QA-07 à QA-12, `journalUnder`). Chevauchement constaté : `sync-documents` (en pause) a déjà attribué ces cinq défauts à T0m, T0n, T6r.
2026-10-27 — Document `docs/conception/COLLAB_CONFLITS_2026-10-27.md` écrit (quatre tranches S1 à S4, 8,5 à 14 $ [H]), relecture adversariale faite, 9 questions au propriétaire. Aucun essai exécuté (dépendances absentes). Poussé sur `claude/collab-0-conflits`.

## Demandes au coordinateur

1. **Registre** (`REGISTRE_RESPONSABILITES.md`, hors de mes fichiers attribués) : si ORCH accepte la reprise (question Q1 du document), marquer A2/A3 (T0m), A5 « instantané porté » (T0n) et A6/RV1 (T6r) de la fiche `sync-documents` comme « repris par COLLAB-0 » ; A5b, le port au retour (T0p) et les contrôles de projet à la réception restent à `sd`.
2. **Ordre sur `sync-capacites-equipe.test.ts`** : S1 (A6, RV1) → S2 (A3, A2) → S3 (A5) ; un seul exécutant à la fois sur ce fichier et sur `recovery-fields.ts`.
3. **Contrats de S3** (un seul responsable à la fois) : `contracts/api/core.ts`, `contracts/capture.ts`, `access/catalog.ts`.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, **conception seulement : aucun code, aucun essai modifié**. Tu écris un seul document (voir « Fichiers attribués »). Lis les sources avant d'écrire ; cite fichier et ligne pour chaque constat ; sépare ce que tu as **lu**, ce que tu **déduis**, ce que tu **proposes** et ce qui reste **ouvert** (CLAUDE.md « Vérité et traçabilité »). N'invente aucune règle métier : une décision qui manque est une question au propriétaire, écrite comme telle.
- Une seule relecture adversariale de ton propre document avant de pousser : cherche ce qui casserait (cas limites, droits, sécurité, taille, rejeu, ordre des opérations) et ajoute-le au document.
- Aucune dépendance nouvelle ; aucune règle de sécurité n'est affaiblie ; stabilise les contrats partagés **sur le papier** : un seul responsable modifie un contrat à la fois, dis lequel.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche (`npm ci --ignore-scripts` n'est utile que si tu lances un essai de lecture). Rends : le document, ce que tu as lu, ce que tu proposes (tranches, ordre, coût [H], essais), points ouverts.
- Le journal de cette fiche reçoit une ligne par étape.
