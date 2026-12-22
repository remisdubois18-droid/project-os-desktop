# Consigne de chantier — Qualité du code, suite

Suite de l'audit complet du 21/12/2026. Consigne préparée par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `qualite-code-2` · vague 3, « Consolider »
- Branche : `claude/audit2112-qualite-code-2`, partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé. Niveau 2 : retrait de code et lectures partagées par tous les écrans ; un oubli peut montrer une donnée périmée.
- But : Un code sans restes du mode équipe, relu par un analyseur exigeant, et des écrans qui ne relisent que ce qui a changé.

## Ordre conseillé

Trois tranches, chacune avec sa propre demande :

1. **Restes du mode équipe** (RCI-07 et RCD-11, un seul sujet), puis **aides communes** (RCD-20, RCI-09). D-428 et D-460 ont déjà fait une partie : pars de ce qui reste vraiment.
2. **Analyseur** (RCI-08 et RCD-06, un seul sujet) : active la famille de justesse, corrige ce qui est fondé, nomme et justifie chaque exception. Le plafond ne peut que baisser. Puis RCD-15.
3. **Lectures et volume** : RCI-06, FSE-05, RCI-04, RCI-11, RCI-10. Mesure avant et après, sur un projet de 3 000 éléments. À commencer après la fusion d'Accessibilité, qui touche les cartes du Kanban.

RCD-14 (commentaires) se fait au fil des fichiers déjà modifiés, jamais par une passe générale.

## Fichiers

Attribués à ce chantier :

- src/backend/ et src/core/ pour les restes du mode équipe et les aides communes
- src/renderer/components/permissions.ts, src/renderer/api/, les crochets d'écriture recopiés
- .oxlintrc.json, scripts/check-file-size.mjs et l'analyse du code
- tranche 3 : src/renderer/features/projects/views/KanbanView.tsx et les longues listes

Partagés avec un autre chantier (zone limitée) :

- les écrans de tous les autres chantiers : seulement le retrait d'un droit toujours vrai et de son texte.
- `ItemEditor.tsx` : après la fusion de `fiche-enregistrement`.

À ne pas modifier : les feuilles de style (Apparence, Accessibilité), les migrations déjà livrées (figées par empreinte).

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à jour au lancement (avec la fusion de la demande 177). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`) et au moins une fois juste avant de rendre.
- Le contrôle des corrections déjà faites (`verification-corrections`) note l'état réel de tes constats : lis `VERIFICATION.md`, à côté du suivi, s'il est dans `main`.
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (les demandes 149 à 177 en ont déjà corrigé une partie, même sans le dire). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
- La « correction proposée » vient de l'expert de l'audit. C'est une piste, pas un ordre : garde-la si elle tient, adapte-la si le code montre mieux, et explique tout écart.
- **Ne tranche aucune décision du propriétaire.** Quand une correction contredit une décision écrite (`docs/decisions/D-*.md`, `docs/DECISIONS.md`) ou en demande une nouvelle, arrête-toi sur ce point : écris une proposition courte (deux options au plus, avec avantages et risques, en français simple) dans la demande de modification et pose la question au propriétaire dans cette conversation. Continue les autres points en attendant.
- Ne touche pas aux réglages de GitHub (protection de branche, alertes, secrets) : ce sont des gestes du propriétaire.
- **Fichiers** : ne modifie que les fichiers attribués à ton chantier (section « Fichiers »). Un fichier « partagé » se modifie seulement dans la zone indiquée, par des changements courts. Si tu dois sortir de ce périmètre, dis-le dans le compte rendu et garde le changement le plus petit possible.
- Données : aucune perte possible des données existantes. Toute évolution de format reste lisible pour les espaces et fichiers déjà créés (essai de compatibilité à l'appui).
- Aucun secret, mot de passe ou clé dans le code ni dans les essais (valeurs d'essai générées).
- Pas de `npm audit fix`.
- Essais : ajoute ou mets à jour les essais de chaque correction, puis lance les contrôles (`npm run typecheck`, `lint`, `lint:boundaries`, `lint:taille`, `lint:docs`) et les essais des modules touchés. La suite Vitest complète tourne sur GitHub à chaque demande : inutile de la refaire en local. Pour un changement visible à l'écran, ajoute ou adapte un parcours `tests/e2e/` et lance-le dans l'application assemblée (`npm run build` puis `node scripts/run-e2e.mjs tests/e2e/<fichier>.spec.ts --trace off`, qui passe par un écran virtuel sous Linux). Une capture ou un essai simulé ne suffit pas.
- Changement visible par la personne qui utilise l'application : une ligne en français simple dans `docs/guide/NOUVEAUTES.md`, à la fin de la section « 0.9.1 — en préparation » (les conflits de cette section seront réglés à l'intégration).
- `docs/STATUS.md` : ne le modifie que si l'état d'un cas d'usage change.
- Relecture : avant de conclure, fais relire ton différentiel complet par un sous-agent Opus 5.6 distinct, qui n'a pas écrit le code (règle de `CLAUDE.md` pour les niveaux 2 et 3 qui touchent aux données, à la sécurité ou à l'architecture). Corrige ce qu'il trouve de fondé.
- Livraison : pousse ta branche et ouvre **une demande de modification en brouillon** vers `main` (titre en français, corps qui suit le modèle du dépôt s'il existe). Ne la fusionne pas : l'intégration est faite par la coordination après relecture.
- Quota : pas d'essai programmé ni récurrent, pas de passage complet répété sans raison, une seule relance d'un contrôle GitHub.
- Numéro de décision : n'en prends pas toi-même ; la coordination les attribue à l'intégration (écris le texte proposé dans la demande).
- Compte rendu final (dans la demande et dans cette conversation), en français simple, sans jargon : constats traités (avec la référence), fichiers modifiés, commandes de vérification lancées et leurs résultats, limites, décisions encore ouvertes, puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »). Les textes utiles sont recopiés ci-dessous.

## Constats à traiter

### RCI-07 — Moyenne, effort estimé M

- Constat : Code mort du mode équipe : 73 textes « Votre compte… », droits figés à « oui » et commentaires contraires au code.
- Preuve relevée (21/12) : grep « Votre compte » : 73 ; components/permissions.ts:1-60 ; use-search.ts:40 ; lot 2 prévu par D-428.
- Correction proposée par l'expert : Mener le lot 2 de D-428 : retirer droits, branches et textes ; essai qui interdit « Votre compte » dans src/renderer.
- **Note de la coordination** : « Votre compte… » apparaît encore 72 fois dans src/renderer le 22/12 (demande 177).

### RCD-11 — Mineure, effort estimé M

- Constat : Des restes du mode équipe vivent encore dans le moteur : options jamais lues, constantes toujours vraies.
- Preuve relevée (21/12) : app/backend-app.ts:85 ; documents/bao16-dashboard.ts:50 ; 270 mentions de accountId, serviceActor ou accountName.
- Correction proposée par l'expert : Finir le lot 3 de D-428 : retirer ces options, capture.ts et les colonnes de compte inutilisées.
- **Note de la coordination** : retirer une colonne demande une migration neuve et la preuve qu'un espace déjà créé s'ouvre toujours. L'historique enregistré (D-397, chaîné) ne change pas.

### RCI-08 — Moyenne, effort estimé M

- Constat : L’analyseur de code a sa famille de justesse éteinte et aucun outil ne fixe la mise en forme.
- Preuve relevée (21/12) : .oxlintrc.json:4 « correctness: off » ; 57 avertissements figés ; environ 400 alertes une fois activée.
- Correction proposée par l'expert : Activer la justesse avec une liste de référence, interdire toute nouvelle alerte ; adopter un outil de mise en forme.
- **Note de la coordination** : le propriétaire a choisi oxlint seul le 18/12. Un outil de mise en forme toucherait presque tous les fichiers : ne l'applique pas, propose-le (raison, moment, coût).

### RCD-06 — Mineure, effort estimé M

- Constat : L’analyse statique ne garde que deux règles hors interface ; 6 blocs d’erreur vraiment vides dans src/backend.
- Preuve relevée (21/12) : .oxlintrc.json (correctness: off) ; oxlint relancé avec correctness : surtout des alertes de forme.
- Correction proposée par l'expert : Activer « correctness » avec exceptions nommées et justifiées, plafond qui ne peut que baisser.

### RCI-06 — Mineure, effort estimé M

- Constat : Chaque écriture relance presque toutes les lectures affichées, souvent en double.
- Preuve relevée (21/12) : api/hooks.ts:20 (refreshOn par défaut vrai) ; mesure : 30 lectures pour une création.
- Correction proposée par l'expert : Cache commun par méthode et paramètres ; refreshOn ciblé ; lectures fixes jamais relues.
- **Note de la coordination** : une donnée périmée à l'écran est pire qu'une lecture de trop. Chaque lecture restreinte a son essai : la modification faite ailleurs apparaît.

### FSE-05 — Mineure, effort estimé M

- Constat : La page « Mon travail » se recalcule à chaque écriture : 9 ms puis 78 ms par création à 3 200 éléments.
- Preuve relevée (21/12) : Essais S7 et S7b ; 3 à 5 ms sur une autre page.
- Correction proposée par l'expert : Regrouper les rafraîchissements (500 ms) et ajouter un essai de performance à 5 000 éléments.

### RCI-04 — Mineure, effort estimé S

- Constat : Un appel sans réponse laisse « Chargement… » sans fin, sans délai ni bouton pour réessayer.
- Preuve relevée (21/12) : preload.ts:16-17 ; api/client.ts:162 ; capture b3 après 20 s ; blocage simulé, fréquence réelle inconnue.
- Correction proposée par l'expert : Délai par méthode dans api/client.ts et message « Réessayer » dans Spinner au-delà de 10 s.
- **Note de la coordination** : un travail long (sauvegarde, import, transcription) n'est pas un blocage : le délai ne coupe jamais une écriture en cours, il propose seulement de réessayer une lecture.

### RCI-11 — Mineure, effort estimé M

- Constat : Les longues listes sont affichées en entier : 15 000 à 21 000 éléments de page pour 1 500 actions.
- Preuve relevée (21/12) : Mesure c-volume : Kanban 1 237 ms, tâche de 293 ms ; aucune virtualisation dans src/renderer.
- Correction proposée par l'expert : Affichage par tranches de 200 ou virtualisation ; React.memo sur lignes et cartes.

### RCI-10 — Mineure, effort estimé L

- Constat : Des composants trop gros concentrent 25 à 32 états.
- Preuve relevée (21/12) : KanbanView.tsx 1 537 lignes (exception check-file-size.mjs:22) ; DraftEditor.tsx 32 useState.
- Correction proposée par l'expert : Découper KanbanView par responsabilité ; regrouper les états liés dans un réducteur.

### RCD-15 — Mineure, effort estimé M

- Constat : Quatre fichiers dépassent la limite de 1 500 lignes, dont un contrat partagé de 1 705 lignes.
- Preuve relevée (21/12) : scripts/check-file-size.mjs:19-24 ; contracts/api/documents.ts 1 705 lignes ; documents/wordml.ts 1 886.
- Correction proposée par l'expert : Découper d’abord le contrat des documents par sous-domaine, puis wordml.ts.

### RCD-20 — Mineure, effort estimé S

- Constat : Petites aides recopiées : 10 plural, 7 sha256, dont une règle de pluriel différente pour zéro.
- Preuve relevée (21/12) : main/desktop-reminders.ts:25 contre core/domain/text.ts:42-44 ; db/migrations.ts:35-62.
- Correction proposée par l'expert : Importer partout les aides communes et faire appeler pendingMigrations par migrate.

### RCI-09 — Mineure, effort estimé S

- Constat : La même logique est réécrite plusieurs fois : 9 crochets d’écriture, 3 formatSize, attentes de focus par répétition.
- Preuve relevée (21/12) : meetings/common.ts:31 ; MailPanel.tsx:31 identique à microsoft/shared.ts:6 ; timesheets/index.tsx:13-21.
- Correction proposée par l'expert : Un crochet use-runner commun, formatSize dans core, crochet useFocusWhenReady.

### RCD-14 — Mineure, effort estimé M

- Constat : Les commentaires racontent l’historique (2 776 renvois D-NNN dans le cœur) et citent des modules retirés.
- Preuve relevée (21/12) : core/migrations.ts:294-299 ; backup/archive.ts:1057-1063.
- Correction proposée par l'expert : Règle : un commentaire dit pourquoi en trois lignes ; l’historique va dans docs/decisions ; nettoyage par lots hors migrations figées.
