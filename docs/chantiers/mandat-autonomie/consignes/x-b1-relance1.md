# Relance 1 de la tranche x-b1 (moment C)

La coordination a relu ta branche (`abfaf5646`) de façon indépendante, en lecture seule. Verdict : « prête avec corrections ». Aucun
constat n'est bloquant.

Points vérifiés et conformes :
- le diagnostic est calculé avant la publication de l'espace ;
- l'annulation ne laisse rien ;
- une lecture impossible donne « non vérifiée » sans interrompre la restauration ;
- la borne de 50 ;
- aucun chemin interne n'est montré ;
- la copie et le partage injoignable restent refusés ;
- le contrat ne fait que des ajouts ;
- le périmètre est respecté ;
- la garde UI-SOMBRE, les pluriels ;
- les nombres d'essais concordent.

Tu restes sur `claude/mandat-x-b1`, avec les mêmes règles (`consignes/COMMUN.md`). Ne fusionne pas la branche du mandat dans la tienne.

## À faire

**R1. Une seule règle (CH-12).** `shared-documents-diagnostic.ts` recopie trois règles qui existent déjà.
- Le chemin absolu d'une pièce sous le dossier réglé (l. 48-51 et 142) recopie `resolveDocumentPath`
  (`src/backend/workspace/integrity.ts:55-61`, marquée « Fonction unique »). Emploie `attachDocumentsFolder(db, folder)`
  (`integrity.ts:19`), puis `resolveDocumentPath(db, staging, file.path)`.
- L'absence prouvée (`provesAbsence`, l. 42) recopie `lstatOrNull` (`src/backend/util/ancestry.ts:33`) et le classement de
  `src/backend/util/managed-file.ts`. Appuie-toi sur `lstatOrNull` : `null` veut dire « introuvable », une exception veut dire « non
  vérifiée ». Adapte le point d'injection de tes essais.
- `hasTable` et `columnsOf` (l. 63-64) recopient `integrity.ts:48`. Réutilise-les en les important, ou dis dans ta note pourquoi ce
  n'est pas possible.

**R2. Une consigne juste pour « non vérifiée ».** Exemple : même PC, dossier `Z:` déconnecté, restauration. L'écran dit « Demandez au
responsable du dossier partagé de restaurer ces pièces », alors que les pièces sont probablement intactes. Corrige l'écran
(`RestoreDiagnostic.tsx:54-57`) et le guide 02 (l. 180-182) :
- s'il y a des pièces « non vérifiées » : « Rétablissez l'accès au dossier partagé : les pièces non vérifiées n'ont pas pu être
  lues. » ;
- s'il y a des pièces manquantes ou d'un autre contenu : la phrase d'aujourd'hui ;
- s'il y a les deux : les deux phrases.
Ajoute un cas d'écran et un cas d'intégration.

**R3. Ne pas bloquer le processus principal.** Dans la boucle (l. 131-157), une pièce manquante ou non vérifiée ne rend jamais la main :
des milliers d'`lstat` s'enchaînent, et `backup.progress` et `backup.cancel` attendent la fin. Ajoute `pause?: () => Promise<void>` à
`DiagnosticControl`. Fais passer `yieldToLoop` (`src/backend/modules/backup/operation.ts:34`) depuis `archive.ts` (le fichier du calcul
n'importe toujours aucun module), appelé toutes les N pièces. Un essai montre que l'annulation est vue pendant la boucle.

**R4. La taille d'abord.** Avant l'empreinte, compare la taille du fichier à `file.size` : une taille différente donne « autre contenu »
sans lire le fichier. Écris dans les limites de ta note que la progression avance pièce par pièce (une grosse pièce la fige pendant sa
lecture). Ajoute un cas d'intégration.

**R5. Lien ou objet qui n'est pas un fichier.** Une jonction ou un lien symbolique sur le chemin est aujourd'hui classé « introuvable »
(l. 58), alors qu'un fichier existe peut-être derrière. Classe-le « non vérifiée » et écris-le comme choix à confirmer.

**R6. e2e.**
- `mandat-x-b1-pv-vise-restaure.spec.ts:204` : `hasText: 'joignable'` reconnaît aussi « injoignable ». Vise le texte exact.
- Le PV est importé (`documents.importFile`, l. 90-93), alors que la consigne demande un PV **généré** (modèle `documents-natif-pv`).
  Génère-le depuis un modèle, ou écris l'écart et sa raison dans ta note.

**R7. Note.**
- Étude EXT-B4 :
  - « tables immuables » est faux pour les brouillons de modèle (`discardTemplateDraft`, `documents/service.ts` environ l. 2298-2309,
    retire la ligne et le fichier) : corrige, et dis ce que cela change pour « toutes présentes » ;
  - « demande une décision sur le manifeste » est inexact : la date de la version exclue la plus récente se calcule à la restauration,
    depuis l'instantané et `manifest.createdAt`. Corrige.
- Ajoute une section « Passages demandés à la coordination » : ligne de `docs/CONTRACTS.md` § 8 ; registre CH-344 (fichier neuf du
  calcul, `RestoreDiagnostic.tsx`, `restore-diagnostic.css`, `excludedDocuments` exporté, `RestoredWorkspace` extrait dans
  `RestoreBackupDialog.tsx`).
- Écris comme point ouvert, hors tranche, ce que la relecture a vu. Même PC, dossier réglé pour cet espace, sauvegarde sans liste
  exclue : le diagnostic dit « N pièces restaurées depuis la sauvegarde », mais l'ouverture (`workspace/manager.ts` environ l. 286-292)
  attache le dossier réglé et lit les pièces du partage. Ne le corrige pas.
- Pour le choix « dossier déjà réglé mais injoignable : la restauration se fait » (guide 02, l. 167-168) : garde la phrase seulement si
  elle décrit le comportement d'aujourd'hui sans rien promettre de plus (Q9). Sinon, retire-la. Dis ce que tu as fait.

**R8. Détails.**
- `index.ts:403` : l'étalement conditionnel est inutile si `r.documents` est toujours défini. Simplifie, ou garde-le pour un ancien
  producteur et dis pourquoi.
- `RestoreDiagnostic.tsx` : `listId` est inutilisé (l. 36, 49). Retire-le, ou relie-le au nom accessible de la liste.
- Le libellé de repli d'un modèle sans titre (environ l. 155 du calcul) : « Modèle sans titre », plutôt que « Document sans titre ».
- Guide 02, l. 177-178 : supprime la coupure de ligne au milieu de la phrase.

## Fin

1. Rejoue tes essais, les voisins nommés au § 5 de ta consigne, et les suites `tests/unit/`, `tests/unit-web/` et `tests/integration/`.
   Utilise l'historique complet.
2. Lance `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps` et `node docs/guide/verifier-guide.mjs`.
3. Ajoute à ta note une section « Relance 1 », point par point (R1 à R8), avec les commandes et les résultats chiffrés.
4. Pousse ta branche. Termine par un message court : hash complet de la tête et statut.
