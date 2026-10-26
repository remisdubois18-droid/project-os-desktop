# P4G — Restauration : l'écran avertit avant coup qu'une sauvegarde ne se restaure pas « comme copie » (point D2 de P4E)

- **Branche** : `claude/p4g-restauration-avertissement-copie` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-03, UC-25
- **État** : lancé le 2026-10-26 par ORCH (vague 23)
- **Source** : point D2 de `docs/chantiers/P4E-dossier-copie-realignement.md` ; décision D-44 (garder le refus de la restauration en copie) ; `src/backend/modules/backup/archive.ts` (refus, ligne « Restaurez sans créer de copie »)
- **Estimation** [H] : 1,5 à 3,5 $.

## Mission

Le refus d'une restauration « comme copie » d'une sauvegarde dont les documents sont dans le « Dossier des documents » partagé **existe et est expliqué** (`archive.ts`), mais l'écran de restauration ne prévient qu'**après** la validation : « Comme copie » est le mode présélectionné et `backup.inspect` ne dit pas que les documents sont dans le dossier partagé (`BackupInspection` n'a aucun champ). **Correction (propositions de P4E, retenues par ORCH)** :

1. Ajouter à `BackupInspection` (contrat `src/core/contracts/api/backup.ts`) un champ **facultatif** `sharedDocuments?: number` (nombre de documents rangés dans le dossier partagé ; absent ou 0 : aucun) — **ajout seulement**, aucun champ existant modifié ; le service le renseigne depuis `verified.sharedDocuments` (déjà calculé par la vérification, `archive.ts`).
2. Dans `RestoreBackupDialog.tsx` : quand `sharedDocuments` est non nul, **présélectionner « À l'identique »** et afficher, à côté de « Comme copie », la phrase du refus (même texte que le service, repris d'une constante partagée plutôt que recopié si le dépôt le permet), et empêcher de lancer la restauration en mode copie avec un message clair ; sans le champ ou à 0, comportement inchangé.

**Hors mission** : permettre la restauration en copie (refusée par le propriétaire), tout changement de la logique de restauration ou du refus du service, le dossier partagé lui-même, `sync/**`.

**Première étape** : lis `RestoreBackupDialog.tsx`, `archive.ts` (`inspect`, `verify`, refus), les essais `backup-dossier-documents.test.ts` et ceux de l'écran de restauration (`tests/unit-web/*backup*`), `P4E-dossier-copie-realignement.md` (D2).

**Preuve exigée** : essai d'intégration écrit d'abord et constaté **rouge** (`backup.inspect` d'une sauvegarde à documents partagés rend `sharedDocuments` > 0, d'une sauvegarde sans rien rend 0 ou absent) ; essai d'écran (mode présélectionné « À l'identique », phrase affichée, bouton de copie refusé avec message, comportement inchangé sans le champ) rouge d'abord ; `backup-*.test.ts` voisins verts ; **e2e** de la restauration si un existe (`tests/e2e/backup*.spec.ts`) rejoué, deux passes ; `typecheck`, `lint:boundaries`. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/core/contracts/api/backup.ts` (uniquement le champ facultatif `sharedDocuments` de `BackupInspection` ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/modules/backup/archive.ts` (uniquement le renvoi du champ par `inspect` et, si utile, la constante du texte du refus ; zone SAV, passage accordé le 2026-10-26 par ORCH, P-6)
- `src/renderer/features/backup/RestoreBackupDialog.tsx` (uniquement le mode présélectionné et l'avertissement ; passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/integration/backup-dossier-documents.test.ts` (uniquement les cas de l'inspection), un essai d'écran nouveau `tests/unit-web/backup-restauration-copie.test.ts`
- `docs/CONTRACTS.md` (une ligne du journal), `docs/chantiers/P4G-restauration-avertissement-copie.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B) après la fusion de P4E (`3c8b0b65`). Parallèle à P4F et REP-IMP-2 (fichiers disjoints).
2026-10-26 — Essais écrits d'abord : `backup-restauration-copie.test.ts` (rouge : exports absents) et 2 cas d'inspection dans `backup-dossier-documents.test.ts` (rouge : `sharedDocuments` absent).
2026-10-26 — Contrat (champ facultatif), `index.ts` (renvoi), `RestoreBackupDialog.tsx` (`RestoreModeSection`, mode présélectionné, avertissement, copie désactivée) ; `CONTRACTS.md` ; essais verts, typecheck, `lint:boundaries`, e2e `resilience` et `documents-dossier-poste-neuf` rejoués deux passes verts.

## Demandes au coordinateur

- **Écart de périmètre (à valider)** : le service renseigne `backup.inspect` dans `src/backend/modules/backup/index.ts` (gestionnaire `'backup.inspect'`, qui choisit les champs renvoyés), pas dans `archive.ts` ; `archive.ts` n'a donc pas été modifié. Une ligne ajoutée dans `index.ts` (non attribué) : `...(v.sharedDocuments > 0 ? { sharedDocuments: v.sharedDocuments } : {})`. Sans elle le champ n'atteint jamais l'écran. Registre des responsabilités à régulariser (passage `index.ts`, zone SAV).
- **Constante partagée non faite** : le texte du refus de `archive.ts` n'est pas importable par l'écran (frontière backend/renderer) et la déposer dans `core/contracts` dépasse « uniquement le champ ». La phrase de l'écran reprend le texte du service (même fin : « Restaurez sans créer de copie »), recopiée dans `RestoreBackupDialog.tsx`. Proposition : constante dans `core/` si ORCH l'accorde.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
