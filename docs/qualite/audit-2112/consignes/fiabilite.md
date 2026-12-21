# Consigne de chantier — Fiabilité des données

Audit complet du 21/12/2026 (version 0.9.1, construction e1751fd). Chantier lancé par la coordination le 21/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `fiabilite` · vague 1
- Branche : `claude/audit2112-fiabilite`, partie de `main` à `e1751fd7b2b279fd21e278c6a09b4081e785f198`
- Modèle et effort : Opus, effort élevé. Niveau 2, effort élevé. Risque direct de perte ou d'écrasement de données (fiche qui écrase, deux postes qui écrivent la même base).
- But : Qu'aucune saisie ne soit perdue ou écrasée sans prévenir, qu'un espace repris par un autre poste ne soit plus écrit par deux processus, et qu'une lecture en échec ne s'affiche plus comme une absence de données.

## Ordre de travail

Tranche 1, à livrer vite dans une première demande en brouillon (Navigation en dépend) : RCI-01 et RCI-03 (fondation et endroits cités). Tranche 2 : FSE-01 et RCD-02 (verrou), RCI-05, RCD-07, FSE-09. Tranche 3 : les mineurs (RCD-01, RCD-04, RCD-12, RCD-16 à RCD-19) et FDP-15 (verrou).

## Fichiers

Attribués à ce chantier :

- src/renderer/features/projects/ItemEditor.tsx : enregistrement, conflit, état chargé (Navigation y retravaillera la disposition APRÈS ta tranche 1)
- src/backend/workspace/lock.ts, session.ts, manager.ts, file-checks.ts
- src/backend/util/files.ts
- src/main/settings.ts
- le crochet de chargement (`useQuery`) et le nouveau composant d'état de chargement ; src/renderer/components/leave-guard.ts
- les formulaires cités par RCI-05 (ReportsTab, TimesheetTab, PreparationPanel, CommunicationsTab, PhasesTab, ClosurePanel), pour la garde seulement
- src/core/finance/format.ts ; services finance, valeur acquise et portefeuille pour `today()` (RCD-12)
- src/backend/modules/extensions/service.ts (RCD-04) ; src/backend/modules/core/items.ts et migrations.ts (RCD-19) ; people/service.ts et activity (RCD-01)

Partagés avec un autre chantier (zone limitée) :

- src/backend/modules/backup/archive.ts : seulement le déplacement de `renameWithRetrySync` et `isTransientFsError` vers util/files.ts.
- src/backend/workspace/keys.ts : seulement les renommages (RCD-07).
- src/core/finance/budget.ts : seulement le calcul et l'arrondi (RCD-16).
- src/renderer/features/cockpit/ (tableau de bord) : seulement le traitement de l'erreur de lecture (RCI-03). Navigation réorganisera le tableau de bord après ta tranche 1.
- src/main/main.ts : changements courts et localisés (Durcissement en est le responsable).

À ne pas modifier (autre chantier) :

- src/renderer/features/studio/ (Studio)
- src/backend/modules/backup/crypto.ts (Chiffrement)

## Règles communes à tous les chantiers de l'audit du 21/12

- Lis `CLAUDE.md` puis les documents qu'il cite avant de toucher au code. Ces consignes ne remplacent pas `CLAUDE.md`.
- Base de travail : `main` à la révision `e1751fd7b2b279fd21e278c6a09b4081e785f198` (fusion de la demande 144). Travaille sur ta branche, intègre `main` régulièrement (`git fetch origin main && git merge origin/main`).
- Avant de corriger un constat, **vérifie qu'il est toujours vrai** dans le code de `main` (il a pu être corrigé depuis le 21/12). S'il ne l'est plus, dis-le dans ton compte rendu avec la preuve.
- La « correction proposée » vient de l'expert de l'audit. C'est une piste, pas un ordre : garde-la si elle tient, adapte-la si le code montre mieux, et explique tout écart.
- **Ne tranche aucune décision du propriétaire.** Quand une correction contredit une décision écrite (`docs/decisions/D-*.md`, `docs/DECISIONS.md`) ou en demande une nouvelle, arrête-toi sur ce point : écris une proposition courte (deux options au plus, avec avantages et risques, en français simple) dans la demande de modification et pose la question au propriétaire dans cette conversation. Continue les autres points en attendant.
- Ne touche pas aux réglages de GitHub (protection de branche, alertes, secrets) : ce sont des gestes du propriétaire.
- **Fichiers** : ne modifie que les fichiers attribués à ton chantier (section « Fichiers »). Un fichier « partagé » se modifie seulement dans la zone indiquée, par des changements courts. Si tu dois sortir de ce périmètre, dis-le dans le compte rendu et garde le changement le plus petit possible.
- Données : aucune perte possible des données existantes. Toute évolution de format reste lisible pour les espaces et fichiers déjà créés (essai de compatibilité à l'appui).
- Aucun secret, mot de passe ou clé dans le code ni dans les essais (valeurs d'essai générées).
- Pas de `npm audit fix`.
- Essais : ajoute ou mets à jour les essais de chaque correction, puis lance au minimum `npm run check`. Pour un changement visible à l'écran, ajoute ou adapte un parcours `tests/e2e/` et lance-le dans l'application assemblée (`npm run build` puis `node scripts/run-e2e.mjs tests/e2e/<fichier>.spec.ts --trace off`, qui passe par un écran virtuel sous Linux). Une capture ou un essai simulé ne suffit pas.
- Changement visible par la personne qui utilise l'application : une ligne en français simple dans `docs/guide/NOUVEAUTES.md`, à la fin de la section « 0.9.1 — en préparation » (les conflits de cette section seront réglés à l'intégration).
- `docs/STATUS.md` : ne le modifie que si l'état d'un cas d'usage change.
- Relecture : avant de conclure, fais relire ton différentiel complet par un sous-agent Opus distinct, qui n'a pas écrit le code (règle de `CLAUDE.md` pour les niveaux 2 et 3 qui touchent aux données, à la sécurité ou à l'architecture). Corrige ce qu'il trouve de fondé.
- Livraison : pousse ta branche et ouvre **une demande de modification en brouillon** vers `main` (titre en français, corps qui suit le modèle du dépôt s'il existe). Ne la fusionne pas : l'intégration est faite par la coordination après relecture.
- Compte rendu final (dans la demande et dans cette conversation), en français simple, sans jargon : constats traités (avec la référence), fichiers modifiés, commandes de vérification lancées et leurs résultats, limites, décisions encore ouvertes, puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to (document « Audit complet de Project OS Desktop (version 0.9.1) »). Les textes utiles sont recopiés ci-dessous.

## Constats à traiter

### RCI-01 — La fiche ouverte renvoie sa copie ancienne avec la version récente et écrase sans avertir une modification faite entre-temps

- Gravité : Majeure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Au premier champ modifié, la fiche copie toutes les valeurs dans son état local. Si l'élément change ailleurs, la fiche relit l'élément et sa nouvelle version. À l'enregistrement, elle compare sa copie ancienne avec l'élément frais, puis renvoie l'ancienne valeur avec la nouvelle version. Le service ne voit donc aucun conflit. Un bouton de carte placé dans la même fiche (CardAutomations), le Gantt ou la replanification des temps écrivent justement ces champs.
- Preuve relevée : Code : ItemEditor.tsx:594 et :602 `setValues({ ...currentValues, [f.key]: v })` copie tout le formulaire ; ItemEditor.tsx:378-386 calcule le correctif par rapport à `item.fields` relu et envoie `rev: item.rev` relu ; écritures concurrentes possibles : views/automation-run.ts:342 et :357 (boutons de carte affichés dans la fiche), gantt/gantt-write.ts:119, timesheets/replan.ts:93. Essai sondes/a-ecrasement.spec.ts dans l'application : échéance posée à 2027-01-10 ; priorité changée dans la fiche ; échéance passée à 2027-02-28 par une autre écriture (rev 2) ; « Enregistrer ». Résultat : CHAMPS FINAUX {"priorite":"haute","echeance":"2027-01-10"} rev 3 ; l'historique montre « echeance 2027-02-28 → 2027-01-10 ». Capture a2 : la liste derrière affiche 28/02/2027, la fiche 10/01/2027, sans aucun avertissement.
- Correction proposée par l'expert : Dans ItemEditor.tsx, garder au premier changement une base figée : `const base = useRef<{ rev: number; fields: Record<string, FieldValue> } | null>(null)`, remplie dans les deux onChange (l. 594, 602) si elle est vide. Retenir aussi les clés modifiées (`touched: Set<string>`). À l'enregistrement, envoyer `rev: base.rev` et seulement les champs de `touched`. Le service renverra alors CONFLICT, déjà traité l. 395. Si `item.rev` change alors que la fiche est modifiée, montrer un bandeau « Cet élément a été modifié ailleurs : vos changements seront comparés à la version à jour ». Ajouter un essai d'écran qui rejoue la sonde.
- Référentiel : ISO/IEC 25010, fiabilité : maturité et intégrité des données ; règle de verrouillage optimiste (une version lue au début de la saisie, jamais rafraîchie en silence).

### RCI-03 — Une lecture en échec s'affiche comme un état vide (« Aucun jalon à venir », boutons de statut disparus)

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Livre d'abord la fondation (état de chargement, composant d'affichage de l'erreur avec « Réessayer ») et les endroits cités (cartes du tableau de bord, ClosurePanel, ItemEditor). Les autres écrans pourront suivre par petites tranches.
- Constat : Sur 420 chargements `const x = useQuery(...)`, 225 ne lisent jamais `x.error` et ne le transmettent pas. Quand la lecture échoue, l'écran montre l'état vide, qui est alors faux. On compte aussi 73 `.catch(() => [] | null | undefined)` et 117 blocs catch vides. Rien n'écoute les rejets de promesse non traités.
- Preuve relevée : Essai sondes/b-pannes.spec.ts (pannes simulées sur phases.overview, proposals.list, history.list, items.availableTransitions). Capture b1 : un projet par phases affiche « Prochain jalon : Aucun jalon à venir. » (CockpitView.tsx:512-537 : sans phases.data, on tombe sur la phrase « Aucun jalon »), aucun bandeau d'erreur ([role=alert] vide). Capture b2 : la fiche n'affiche plus aucun bouton de statut et dit « Toutes les modifications sont enregistrées » (ItemEditor.tsx:293 et :628-635). Code : CockpitView.tsx:592 (« Aucune proposition en attente » si la lecture échoue) ; ClosurePanel.tsx:186-187 `if (!o) return null` (toute la clôture disparaît) ; ProjectsPage.tsx:126 `.catch(() => [] as ProjectSummary[])` ; shell/Welcome.tsx:125 promesse sans catch. Décompte par script (qerr.py).
- Correction proposée par l'expert : 1) Ajouter à useQuery un état `status: 'loading' | 'error' | 'ready'` et un composant <QueryState q={...} empty=... > qui affiche ErrorBanner avec « Réessayer » (q.reload) en cas d'erreur. 2) Dans les cartes du tableau de bord (CockpitView.tsx:400, :396, :397), ClosurePanel.tsx:186 et ItemEditor.tsx:293, traiter `x.error` avant le message vide. 3) Remplacer les `.catch(() => [])` d'affichage par une erreur visible ; garder les silencieux seulement pour les lectures facultatives, avec un commentaire. 4) Ajouter dans main.tsx un écouteur `unhandledrejection` qui journalise. 5) Activer une règle d'analyse « promesse non traitée » (voir RCI-09).
- Référentiel : ISO/IEC 25010, fiabilité (tolérance aux fautes) et utilisabilité (protection contre les erreurs) ; Nielsen, heuristique 1 « état du système visible ».

### FSE-01 — La reprise d'un espace verrouillé par un autre poste échoue, détruit le verrou de l'autre poste, puis ouvre sans trace

- Gravité : Majeure · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Sur un espace verrouillé par un autre poste, le panneau « Reprendre » apparaît. Après confirmation, une alerte demande le mot de passe de l'espace, mais aucun champ de saisie n'est affiché. Le verrou de l'autre poste a pourtant été supprimé. Au second essai, l'espace s'ouvre sans panneau de reprise et sans ligne au journal. Le premier poste continue d'écrire sans jamais vérifier qu'il possède encore le verrou.
- Preuve relevée : Essai S4b (hôte distant simulé dans le fichier de verrou) : captures s4-02b (alerte sans champ) et s4-02c (ouverture directe). Dossier .project-os.lock absent après l'échec. Code : manager.ts:378-470 prend le verrou AVANT de vérifier la clé ; manager.ts:739-763 n'écrit lock_taken_over qu'en cas de succès et appelle lock.release() en cas d'échec, ce qui détruit le verrou repris. lock.ts : aucune vérification périodique du propriétaire. L'instance A a écrit 20 éléments après la reprise, sans erreur.
- Correction proposée par l'expert : 1) Demander et vérifier le mot de passe AVANT de toucher au verrou ; afficher le champ dans le panneau de reprise. 2) En cas d'échec, remettre le verrou d'origine au lieu de le libérer. 3) Journaliser la tentative de reprise, même échouée. 4) Faire relire le jeton du verrou par l'instance ouverte avant chaque écriture (ou toutes les 30 s) ; passer en lecture seule si le jeton a changé. 5) Ajouter un essai automatisé « reprise depuis un autre poste ».
- Référentiel : ISO/IEC 25010 — fiabilité (tolérance aux fautes) et sécurité (traçabilité) ; ITIL — gestion des incidents

### RCD-02 — Après reprise d'un espace ouvert ailleurs, le poste d'origine n'est pas averti et continue d'écrire

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Doublon de FSE-01 (même correction : relire le jeton du verrou, passer en lecture seule).
- Constat : La reprise d'un espace ouvert ailleurs est permise après confirmation. Le poste qui tenait le verrou n'en est jamais averti : aucune relecture du verrou n'existe. Deux processus écrivent alors la même base, parfois sur un partage réseau.
- Preuve relevée : src/backend/workspace/lock.ts:202-221 (reprise confirmée, retrait du jeton de l'autre) ; WorkspaceLock n'expose aucune vérification de propriété ; recherche « lockLost|stillOwn|ownsLock » dans src/backend et src/main : aucun résultat ; src/backend/workspace/session.ts:425-437 (le verrou n'est relu qu'à la fermeture). Sous Windows, procStart est absent : un processus vivant du même poste peut aussi être repris (lock.ts:207).
- Correction proposée par l'expert : Dans WorkspaceSession.tx, vérifier avant chaque transaction d'écriture que le fichier du jeton existe encore (existsSync, coût négligeable), ou toutes les 30 s par une minuterie. Si le jeton a disparu : passer la session en lecture seule, refuser les écritures avec un message clair et proposer de fermer l'espace.
- Référentiel : ISO/IEC 25010 fiabilité (tolérance aux fautes) et intégrité des données

### RCI-05 — Garde de sortie présente dans 15 fichiers seulement : un point d'avancement tapé se perd sans question

- Gravité : Moyenne · effort estimé : M · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Fais le crochet commun et sa pose dans les formulaires cités (points d'avancement, feuille de temps, préparation de réunion, communications, étapes, clôture). La partie Studio (retirer `setLeaveGuard` au profit du registre commun) revient au chantier « Studio : éditeur de méthode ».
- Constat : La garde « modifications non enregistrées » est posée à la main, formulaire par formulaire. Elle existe dans 15 fichiers. Or 87 fichiers contiennent un <form> et 63 une zone de texte. Les points d'avancement, la feuille de temps, la préparation de réunion, les communications, les étapes et la clôture n'ont pas de garde. Le Studio a de plus son propre mécanisme, parallèle (setLeaveGuard, registerClosePresenter).
- Preuve relevée : Essai sondes/d-saisie-et-plantage.spec.ts : Points d'avancement › « Nouveau point », commentaire tapé (capture d1), clic sur « Tableau de bord » : aucune fenêtre de confirmation (compteur de dialogues = 0). Retour : formulaire fermé, texte perdu (capture d2). Code : reports/ReportsTab.tsx:380-400 et :955-965 (ReportForm sans garde) ; timesheets/TimesheetTab.tsx:73 (brouillon de la semaine) et :729 `<Grid key={`${shown.id}:${week.days[0]}`}` : « Semaine suivante » remonte la grille et efface les heures non enregistrées ; studio/DraftEditor.tsx:179-189 (mécanisme distinct). Décompte : grep useDirtyGuard (15 fichiers).
- Correction proposée par l'expert : Créer dans components/leave-guard.ts un crochet `useFormDraft(initial)` qui rend [valeur, setValeur, dirty] et appelle useDirtyGuard tout seul. L'employer dans ReportForm, la grille de TimesheetTab (et demander avant de changer de semaine), PreparationPanel, CommunicationsTab, PhasesTab et ClosurePanel. Faire passer le Studio par le même registre (registerDirtyGuard) et retirer setLeaveGuard. Ajouter un essai qui parcourt chaque formulaire, tape un texte, change de rubrique et attend la fenêtre de confirmation.
- Référentiel : ISO/IEC 25010, utilisabilité (protection contre les erreurs) et fiabilité ; Nielsen, heuristiques 3 et 5.

### RCD-07 — Les écritures atomiques ne réessaient pas le renommage quand un antivirus retient le fichier sous Windows

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : writeFileAtomic renomme le fichier temporaire une seule fois. Le module des sauvegardes, lui, réessaie 8 fois parce qu'un antivirus retient les fichiers neufs sous Windows. Le fichier de clé, le manifeste et les réglages passent par la version sans reprise.
- Preuve relevée : src/backend/util/files.ts:105 (renameSync unique dans writeFileAtomic) ; src/backend/modules/backup/archive.ts:172-183 (renameWithRetrySync, 8 reprises sur erreur passagère) ; src/backend/workspace/keys.ts:255, 288, 291 (fichier de clé et sa copie) ; src/backend/workspace/manager.ts:513 et 527 (renameSync direct du fichier de clé provisoire) ; 20 appels de writeFileAtomic dans src/backend et src/main.
- Correction proposée par l'expert : Déplacer renameWithRetrySync et isTransientFsError dans src/backend/util/files.ts, et les utiliser dans writeFileAtomic, copyFileAtomic et les renameSync de manager.ts. Ajouter un essai qui simule un EPERM passager (comme tests/integration/backup-restore-lecture-seule.test.ts).
- Référentiel : ISO/IEC 25010 fiabilité (tolérance aux fautes), portabilité

### FSE-09 — Des réglages abîmés renvoient sans message au premier lancement ; le profil change et la sauvegarde programmée s'arrête

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Si settings.json est tronqué ou vide, le logiciel repart sur l'écran de premier lancement « Créer mon espace ». La liste des espaces récents est perdue. L'identifiant de profil est régénéré. Une copie settings.illisible-<date>.json est gardée, mais aucun message n'est affiché.
- Preuve relevée : Essai S9 : captures s9-settings-tronque et s9-settings-vide. Code : src/main/settings.ts. Déduit : la planification est rangée par identifiant de profil (schedule.ts:957, accountId), elle peut donc être orpheline.
- Correction proposée par l'expert : Afficher : « Vos réglages étaient abîmés ; ils ont été réinitialisés. Vos espaces ne sont pas touchés. » avec un bouton « Rouvrir un espace ». Conserver l'identifiant de profil dans un fichier séparé. Écrire les réglages avec une copie de secours.
- Référentiel : ISO/IEC 25010 — capacité de récupération et utilisabilité

### RCD-01 — Le panneau Rappels reconnaît « moi » par le nom de session et ignore la fiche « moi », contrairement à Mon travail

- Gravité : Moyenne · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : PAR-03
- Note de la contre-vérification : Garder le nom écrit plutôt qu'un identifiant est un choix écrit (D-319). Seule la partie non couverte par ce choix reste à traiter.
- Constat : Un champ « personne » stocke un texte libre. « Ce qui me concerne » compare ce texte au nom de la session, pas à la fiche marquée « moi ». Un renommage réécrit tous les champs de tous les projets.
- Preuve relevée : src/core/domain/fields.ts:28-34 (type person traité comme un texte) ; src/core/activity/index.ts:155 (sameName(p.name, me.name)) ; src/renderer/features/reminders/activity-data.ts:80 et 121 (me.name = nom du profil de session) ; src/backend/modules/people/service.ts:127-152 (rename appelle replaceEverywhere sur tous les champs) ; la marque people.me existe (storeMe, service.ts:62-65) mais n'est pas utilisée pour reconnaître « moi ».
- Correction proposée par l'expert : Stocker dans les champs « personne » un identifiant de fiche (people.id) avec le nom affiché en copie. Ajouter une migration qui relie les noms existants aux fiches (alias compris). Reconnaître « moi » par people.me dans computeForYou et partout ailleurs. Supprimer replaceEverywhere une fois la migration faite.
- Référentiel : ISO/IEC 25010 fiabilité (exactitude fonctionnelle) ; docs/ARCHITECTURE_GUARDRAILS.md, invariant « identité stable »

### RCD-04 — Une écriture de fond faite pendant un lot ouvert est annulée avec lui ; le planificateur des extensions ne l'évite pas

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Pendant un lot ouvert (copie de projet, décalage du Gantt), toute écriture de fond entre dans ce lot. Si le lot est annulé, l'écriture de fond disparaît. Le planificateur des extensions ne vérifie pas s'un lot est ouvert, contrairement à la sauvegarde programmée.
- Preuve relevée : Essai réel /tmp/claude-0/s/213637089936/scratchpad/audit-app/RCD/vitest/lot-ecriture-fond.probe.ts : événement de fond présent pendant le lot (1), absent après batch.abort (0), essai réussi. Code : src/backend/modules/extensions/service.ts:103-142 (tx sans contrôle inBatch) ; src/backend/modules/backup/schedule.ts:1185 (contrôle présent) ; limite écrite dans src/backend/app/batch-gate.ts:14-15.
- Correction proposée par l'expert : Ajouter `if (this.s.inBatch) return out;` en tête de scheduleTick (extensions/service.ts:105). Plus largement : dans WorkspaceSession.tx, refuser ou différer une écriture hors opération quand un lot est ouvert (file d'attente vidée après commitBatch/abortBatch).
- Référentiel : ISO/IEC 25010 fiabilité ; atomicité et isolation des transactions

### RCD-12 — Budget, valeur acquise et charge prennent la date du jour en temps universel : la veille entre minuit et 2 h

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Le budget, la valeur acquise et la charge du portefeuille prennent la date du jour en coupant l'heure universelle. Les rappels et les étapes de méthode utilisent la date locale. Entre minuit et 1 h (2 h en été), les deux dates diffèrent.
- Preuve relevée : src/backend/modules/finance/service.ts:62, src/backend/modules/finance/earned-value.ts:53 et :79, src/backend/modules/portfolio/service.ts:813, 815, 866, 875 (this.s.now().slice(0, 10)) ; à comparer à src/core/domain/obligations.ts:1304-1309 (dayOfInstant, date locale) et src/main/main.ts:672 (toIsoDate(new Date())). Essai node avec TZ=Europe/Paris, 15/07/2026 à 01:30 : slice(0,10) = 2026-07-14, date locale = 2026-07-15.
- Correction proposée par l'expert : Ajouter à WorkspaceSession une méthode today() qui rend dayOfInstant(this.now()). Remplacer les six appels now().slice(0, 10). Ajouter un essai avec une horloge injectée à 00:30 heure de Paris.
- Référentiel : ISO/IEC 25010 fiabilité (exactitude fonctionnelle)

### RCD-16 — Montants affichés « 12,5 » au lieu de « 12,50 », arrondi au demi-centime faussé par la virgule flottante

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Consigne : Ne touche dans budget.ts qu'au calcul (l. 41-45 et l'arrondi). Navigation y retravaille l'affichage de la page Budget.
- Constat : roundAmount arrondit 1,005 à 1 au lieu de 1,01, à cause de la virgule flottante. formatAmount affiche « 12,5 » au lieu de « 12,50 ». Les totaux sont arrondis à chaque addition.
- Preuve relevée : src/core/finance/format.ts:4-6 et 9-15 ; essai jiti /tmp/claude-0/s/213637089936/scratchpad/audit-app/RCD/scripts/arrondi.ts : roundAmount(1.005) = 1, roundAmount(-1.005) = -1, formatAmount(12.5) = « 12,5 », 3 × 0,105 cumulés = 0,33 (somme exacte 0,315) ; src/core/finance/budget.ts:41-45 (arrondi à chaque ajout).
- Correction proposée par l'expert : Calculer en centimes entiers (Math.round(n * 100) sur une valeur corrigée par Number.EPSILON, ou montants stockés en centimes). Arrondir une seule fois le total. Afficher toujours deux décimales pour une somme d'argent (formatMoney distinct de formatAmount).
- Référentiel : ISO/IEC 25010 fiabilité (exactitude) ; règles de présentation comptable

### RCD-17 — Un contrôle des fichiers interrompu par une erreur est montré comme terminé

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : Le contrôle des empreintes lancé à l'ouverture tourne en arrière-plan. S'il échoue, l'erreur est avalée et l'état rapporte « 0 fichier en attente », comme un contrôle fini.
- Preuve relevée : src/backend/workspace/manager.ts:655 (.catch(() => stopFileChecks(database))) ; src/backend/workspace/file-checks.ts:135 (pending: p.stopped ? 0 : …) et :139-142.
- Correction proposée par l'expert : Ajouter un état « interrompu » à Progress (stopped distinct de failed), le rendre dans fileCheckProgress, et l'afficher dans « Fichiers à vérifier » avec un bouton « Relancer ». Écrire une ligne FILE_CHECK_FAILED au journal technique.
- Référentiel : ISO/IEC 25010 fiabilité (maturité) ; gestion des erreurs

### RCD-18 — La base est mise à jour avant de vérifier qu'elle appartient bien à cet espace

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : Nouveau
- Constat : À l'ouverture, la base est mise à jour avant de vérifier qu'elle appartient bien à cet espace. Une base d'un autre espace posée dans le dossier, avec son fichier de clé, serait modifiée avant le refus.
- Preuve relevée : src/backend/workspace/manager.ts:645 (migrate) puis :646-649 (meta.id !== manifest.id → refus) ; la copie de sécurité d'avant mise à jour est aussi écrite avant (:615-631).
- Correction proposée par l'expert : Lire workspace_meta.id juste après l'ouverture de la base (après manager.ts:519) et refuser avant toute écriture ; garder le contrôle actuel en second filet.
- Référentiel : ISO/IEC 25010 fiabilité (intégrité)

### RCD-19 — La référence d'un élément n'est unique que dans son projet : doublons dans les vues transverses

- Gravité : Mineure · effort estimé : S · traitement : **à corriger**
- Déjà relevé aux audits précédents : PAR-T19
- Consigne : Touche les migrations : essai de mise à niveau d'un espace existant obligatoire.
- Constat : La référence d'un élément (« A-3 ») est numérotée par projet. Les vues qui mélangent plusieurs projets montrent la référence seule. Deux tâches différentes y portent la même référence.
- Preuve relevée : src/backend/modules/core/migrations.ts:100 (UNIQUE (project_id, ref)) ; src/backend/modules/core/items.ts:186-190 (compteur par projet et préfixe).
- Correction proposée par l'expert : Exposer dans le contrat une référence qualifiée (code du projet + référence, par exemple « SIRH·A-3 ») et l'utiliser dans toutes les vues transverses (Mon travail, Rappels, recherche, portefeuille).
- Référentiel : ISO/IEC 25010 utilisabilité (reconnaissabilité) ; identité stable

### FDP-15 — Le nom du compte Windows devient le nom d'auteur, recopié dans les fichiers échangés et dans le verrou

- Gravité : Mineure · effort estimé : S · traitement : **à corriger en partie (voir la note)**
- Déjà relevé aux audits précédents : Nouveau (voisin de DON-06 et PAR-03)
- Consigne : Ici, seulement la partie « verrou » : ne plus écrire le nom du compte ni le nom du poste dans le fichier de verrou, si la détection d'un verrou abandonné (même poste, autre poste) reste juste. Sinon, proposition. La partie « Votre nom » à la création revient à Premiers pas.
- Constat : Par défaut, « Votre nom » reprend le nom du compte du système (champ replié à la création). Ce nom est écrit dans le Journal (actorName), dans les pièces jointes (addedBy), dans le fichier de projet et le dossier exportés, et dans le verrou de l'espace, avec le nom du poste.
- Preuve relevée : Essai fdp01 : exportMinutes rend addedBy « root ». Essai fdp03 : actorName « root » dans le Journal ; verrou .project-os.lock/<id>.json = {"host":"vm","user":"root",…}. Capture 06 : « Vous êtes : root ».
- Correction proposée par l'expert : Demander « Votre nom » en clair à la création (champ visible, prérempli mais modifiable). Ne pas écrire user ni host dans le verrou : un identifiant aléatoire du poste suffit (src/backend/workspace/lock.ts:166).
- Référentiel : RGPD art. 5.1.c (minimisation)
