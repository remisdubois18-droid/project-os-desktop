# DOC-1C-CONCEPTION — Documents entre postes : conception de la « version en attente » (D-SD-1 A, DOC-1c)

- **Branche** : `claude/doc-1c-conception` (depuis `claude/scr-integration`, tête réelle au démarrage ; **cite le SHA exact vérifié**)
- **UC** : UC-42, UC-27
- **État** : lancé le 2026-10-27 par ORCH (vague 45, après DOC-1a et DOC-1d fusionnées). Décisions **D-49** (« Version en attente (D-SD-1 A) », surcoût 25 à 40 $ [H]) et D-SD-1 A : *« une version créée sur un poste en équipe reste « en attente » sans numéro jusqu'au point, puis prend son numéro dans l'ordre du point »*.
- **Nature** : conception seule, **aucun code**. **Estimation** [H] : 3 à 5 $.
- **Avancement (2026-10-27)** : **document rendu** `docs/conception/VERSION_EN_ATTENTE_2026-10-27.md` (base `a65815795265be7c1278154cfeeafcc6217b0917`, vérifiée). Conclusion : voie « ligne propre au poste, numéro donné à la naissance de la ligne répliquée » (aucune renumérotation, `protocol.ts` inchangé, port au retour réduit à `appliedOnReturn`) ; coût [H] 31 à 52 $ hors DOC-4 ; **recommandation : ne pas lancer DOC-1c maintenant**, décision au propriétaire (§4 du document). Aucun code, aucun essai, aucune commande de test lancée.

## Mission

DOC-1a livre la version concurrente **refusée avec reprise** (la seconde version déposée en même temps est refusée par le point, son fichier est gardé dans le module, « Enregistrer comme version N+1 »). Le propriétaire a choisi plus ambitieux : D-SD-1 A, où **le point attribue le numéro** et la version créée hors ligne ou en même temps reste **« en attente »** sur le poste jusqu'à ce que le point l'accepte, sans rien refuser. Cela exige un mécanisme que le dépôt n'a pas : le **« port au retour »** de la fiche `sync-documents` (forme P, `onOwnReturn` / `appliedOnReturn`, tranche T0p, jamais construit). **Conçois-le à partir du code réel et des documents**, sans le construire :

Lis `docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` (§3.5, §6 Q1, §7), `docs/chantiers/DOC-1A-DOCUMENTS.md` en entier (journal, relecture, demandes 4, 6, 8), `docs/chantiers/DOC-1D-POINT.md`, `docs/revue/SONDES_DOC0_2026-10-27.md` (sondes 5 et 6), la fiche `docs/conception/propositions-2026-10-17/sync-documents.md` aux passages sur D-SD-1, la forme P et le port au retour (recherche : `T0p`, `forme P`, `onOwnReturn`, `appliedOnReturn`, `supersededEqualWrite`, lignes ≈ 870-930, 1700-1900), et le code : `documents/service.ts` (`applyRecord`, `recordVersion`, `syncOne`), `sync/service.ts` (envoi, retours, refus), `sync-server/authority.ts` (rejeu, `ConcurrencyIndex`, refus), `sync/recovery*.ts`, `core/sync/protocol.ts`. Sépare **[lu]**, **[déduit]**, **[proposé]**, **[V]**, **[ouvert]**. Document `docs/conception/VERSION_EN_ATTENTE_2026-10-27.md` :
1. **Ce que veut dire « en attente »** pour l'utilisateur, écran par écran (liste des versions, ouverture, comparaison, export) : états (« en attente », « acceptée n° N », « renumérotée de n à N »), ce qui se passe hors ligne long, à trois postes, au retour ; ce qui se **voit** et se **dit** (jamais un numéro qui change en silence).
2. **Mécanisme** : où le point attribue le numéro ; comment l'opération rejouée au point est **renumérotée sans casser** `UNIQUE (document_id, version)`, les lignes **identiques à l'octet** entre postes (concordance), les fichiers par empreinte (le chemin dérivé de `number` change-t-il ? alors le fichier est renommé : par qui, quand), l'historique, les liens vers « version n » déjà cités ; le **port au retour** (contrat, appel par `sync/service.ts`, idempotence, rejeu interrompu) ; ce qui change dans `protocol.ts` et la **compatibilité d'un poste ancien** (sonde 6 : une opération inconnue est sautée) ; **comparaison honnête avec la voie actuelle** (refus + reprise) : ce que D-SD-1 A apporte, ce qu'elle coûte, ses risques sur le cœur de synchronisation.
3. **Tranches** (≤ 4) : fichiers (dont ceux de `sync/**`, `core/sync/**`, `sync-server/**` : **responsables et passages à accorder**, un seul responsable de contrat à la fois), essais écrits d'abord (deux postes simulés, trois postes, hors ligne, rejeu double, poste restauré, droit retiré), migrations (numéro), preuve exigée (deux instances réelles : DOC-4), **coût [H] en dollars chiffré honnêtement** (D-49 disait 25 à 40 $ ; dis si c'est juste), ordre avec DOC-1b, DOC-2 et DOC-4.
4. **Décision à rendre au propriétaire** (liste courte, recommandation) : garder D-SD-1 A, ou garder la voie « refus avec reprise » déjà livrée si le surcoût ou le risque pour le cœur de synchronisation paraît trop grand ; ce qu'il perd ou gagne dans chaque cas, en mots simples.
5. **Relecture adversariale** de ta conception (renumérotation qui casse une citation ou une empreinte, deux postes qui se renumérotent mutuellement, boucle de retour, version « en attente » jamais acceptée, effacement par le dossier de récupération, poste restauré).

**Hors mission** : tout code, tout essai modifié, toute commande de test lancée.

## Fichiers attribués (seuls modifiables)

- `docs/conception/VERSION_EN_ATTENTE_2026-10-27.md` (nouveau)
- `docs/chantiers/DOC-1C-CONCEPTION.md` (cette fiche)

## Journal

2026-10-27 — Fiche écrite par ORCH (moment A/B) d'après D-49 et le retour de DOC-1a.
2026-10-27 — Départ de la session sur `claude/doc-1c-conception`, tête `a65815795265be7c1278154cfeeafcc6217b0917` (= `origin/claude/scr-integration`, vérifiée par `git rev-parse`).
2026-10-27 — Lectures : fiche, COLLAB, DOC-1A, DOC-1D, sondes DOC-0, passages cités de `sync-documents.md` (l. 866-932, 1840-1995, 2407-2425, 2500-2610, 3795-3830, 5040-5075), `documents/service.ts`, `sync/service.ts`, `sync/contents.ts`, `authority.ts`, `protocol.ts`, `journal.ts`. Constat : `onOwnReturn`/`appliedOnReturn`/`onApplied` absents du code (`git grep`), absents aussi de `chantier-sd-documents` et `chantier-k-collaboration` (288 autres branches non balayées).
2026-10-27 — Document `VERSION_EN_ATTENTE_2026-10-27.md` écrit (écrans, mécanisme, tranches, décision, relecture adversariale : 24 cas, 6 défauts corrigés dans le texte). Fiche mise à jour. Poussé sur la branche.

## Demandes au coordinateur

1. **Passage `sync/service.ts` et `types.ts`** (si l'option 2 du §4 du document est retenue) : DOC-1c-1 touche `ReplicationDeclaration.appliedOnReturn` (COORD), `journalUnder` (`workspace/session.ts`, `call-context.ts`, `api/dispatcher.ts`) et `reapplyAfterRealign` (K) ; un seul responsable de contrat à la fois. **Registre non relu par cette session** : lignes à proposer `UC42.effet-au-retour`, `UC42.versions-en-attente`.
2. **Migration `documents.0005`** : même numéro visé par la branche en pause `claude/chantier-sd-documents` (D-51) ; arbitrage d'ORCH avant tout lancement de DOC-1c-2.
3. **Question de fait à ORCH** : un poste porteur de DOC-1a (méthodes `documents.recordVersion` avec `number`) a-t-il été donné à une vraie équipe ? Décide si les nouvelles méthodes changent de nom (contrainte : préfixe `documents.record`, `sync/service.ts:3051`).
4. **DOC-1b** : son chapitre « concurrence de versions » devient sans objet si DOC-1c est lancé ; le reste est indépendant.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (sauf mission de vérification) : typecheck des deux projets, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes). Préparation d'un conteneur neuf : `npm ci --ignore-scripts`, puis `node scripts/ensure-electron.mjs` avant tout e2e (trois tentatives automatiques).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Essais écrits d'abord et constatés **rouges**, puis verts. Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module. Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair, sans jargon interne ni identifiant technique. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »). Ne dis jamais « terminé » sans preuve exécutée sur l'application assemblée.
- Le journal de cette fiche reçoit une ligne par étape.
