# AUD-4 — Audit avant diffusion : réunions, imports et connecteurs existants

**Statut** : actif · **Décision** : D-216 (2026-11-13) · **Branche** : `claude/aud-4-reunions-imports` · **Tête auditée** : `1404b236`
**UC** : UC-29 à UC-35 (réunions), UC-06 (imports), UC-39 (connecteurs existants).

## Périmètre (étape 0)

Fichiers que ce lot peut corriger : `src/core/meetings/**`, `src/backend/modules/meetings/**` et `src/renderer/features/meetings/**`
(hors enregistrements et transcription) ; `src/core/imports/**`, `src/backend/modules/imports/**`, `src/renderer/features/imports/**` ;
`src/core/connectors/**`, `src/backend/modules/connectors/**` (hors connecteurs par familles), `src/renderer/features/connectors/**`
(hors `SyncPanel.tsx`) ; essais neufs `tests/**/aud-4-*` et essais existants du domaine (rendus exacts, jamais affaiblis).

**Hors périmètre, jamais corrigé ici** : grille des droits, équipe complète (SD), connecteurs par familles (CF, en pause), méthodes
fournies figées, fichiers d’un autre domaine AUD, de FIN-A (synchronisation, enregistrements) et de FIN-D (documents, formats).
La garde de 3 lignes de `imports/service.ts` (`readSource`, refus du `.mpp` binaire) est intégrée par ORCH : non dupliquée.

## Parcours à éprouver

1. Réunion : préparer (ordre du jour, participants, pièces jointes), tenir (notes, propositions d’actions et de décisions), clore
   (contrôle des présences, dérogation), compte rendu (brouillon, publication, correction versionnée), projet clos ou archivé,
   réunion annulée ou supprimée puis restaurée.
2. Imports : CSV, XLSX, MPX, XML de projet ; refus clairs des formats non pris en charge ; aperçu sans écriture, empreinte, lot annulable.
3. Connecteurs déjà livrés (UC-39) : création, vérification, analyse, application, historique.

## Angles

(1) lecture du code et des cas limites (vide, très long, accents, doublons, suppression puis annulation, projet clos, compte en lecture,
coffre verrouillé, espace rouvert) ; (2) essais existants et mutations ; (3) parcours à l’écran en e2e (Electron réel) ;
(4) mots à l’écran, erreurs muettes, refus faits à l’écran mais pas au serveur, données perdues.

## Journal des défauts

| Réf. | Défaut (preuve) | Essai rouge | Correctif | Mutation |
|---|---|---|---|---|
| AUD-4-1 | Imports : « valeur(s) », « option(s) inconnue(s) », « inconnu(e) », « colonne(s) reconnue(s) » dans les messages et l’écran | `tests/unit/aud-4-mots.test.ts` (imports) rouge sur `d94efee` | `c8bd870` (`plural`, « valeur inconnue ») ; attendus exacts mis à jour (`cell-read`, `imports-formats-extra`, e2e `connectors.spec`) | correctif retiré : 3 essais rouges, constaté |
| AUD-4-2 | Connecteurs : une cinquantaine de « (s) » (raisons de politique, résumés d’historique, avertissements de coupure, badges de la liste, rapport d’application) | idem (connecteurs), 52 occurrences | `fc9244f` ; attendus exacts mis à jour dans 13 fichiers d’essais du domaine | correctif retiré : 17 essais rouges, constaté |

## Demandes

- **AUD-4-D1 (formats, FIN-D)** — `src/core/imports/mspdi.ts:211` rend « (n élément(s)) » ; `tests/unit/formats-pieces.test.ts` (FIN-D) l’attend tel quel. Correctif proposé : `plural(n, 'élément', 'éléments')` et mise à jour de cet essai. Non corrigé (essai d’un autre domaine). Tolérance écrite dans `tests/unit/aud-4-mots.test.ts`.
- **AUD-4-D2 (grille des droits / sauvegarde, AUD-5)** — `meetings/service.ts:1106` rend « malgré n alerte(s) à vérifier » ; `access/service.ts:2644` et `backup/audit.ts:846` relisent ce libellé **tel quel** pour réduire les résumés d’historique (essai `acces-fuites-historique.test.ts`). Changer le mot dans un seul des trois fichiers casse la réduction. Correctif proposé, à faire d’un bloc par leurs responsables : accord par `plural` aux trois endroits et aux deux essais (`meetings-edge`, `acces-fuites-historique`). Non corrigé. Tolérance écrite dans l’essai.

## Limites

Rien n’a été vu par une personne ni exécuté sous Windows ; les vérifications sont des essais automatiques (Linux, conteneur).
