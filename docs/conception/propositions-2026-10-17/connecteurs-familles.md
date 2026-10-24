> **Proposition de conception, révisée le 2026-10-23 — v13, finition 3 (reprise du 2026-10-23), reprise 2 de la fiche (même jour) — par la session de domaine CF, sur la branche locale `cf1a-build`** (partie de `1e6f63f7` = `claude/chantier-cf-connecteurs` ; commits `b25248e4`, `913bed62` et celui de cette reprise, non poussés ; `src/` identique à `1e6f63f7`, `git diff --stat 1e6f63f7 913bed62 -- src` vide). Statut : **v13 approuvée au tour 1 ; finition 1 refusée au tour 2 ; finition 2 refusée au tour 3 (un défaut majeur, trois essais de CF1a incapables d'échouer, deux mineurs ; texte reçu en annexe) ; CF1a construite ensuite selon Q-CF-F, relectures adverses de la construction : 1 refusée, 2 approuvée, 3 refusée, 4 approuvée le 2026-10-23 (trois mineurs ; textes reçus en annexe, réponses au §8.12) ; finition 3 refusée par la relecture d'architecte du 2026-10-23 (motif : CF-V partie code, V-1 sans défaut nommé et D3 → V-5 mal prédit ; six autres mineurs ; texte reçu en annexe finale, réponses au §8.13) ; reprise 2 de la fiche non relue**. Relecture d'architecte du tour 1 (2026-10-20) : v13 approuvée, six défauts mineurs, traités au §8.10. Relecture du tour 2 (même jour, sur la finition 1) : « Verdict : refusée », pour un seul motif, un essai de CF1a (R-5) incapable d'échouer avec son défaut nommé ; aucun défaut bloquant ni majeur, cinq mineurs, traités au §8.11. Textes reçus dans les deux dernières annexes. La v12 avait été approuvée le 2026-10-19, six défauts mineurs traités au §8.9.
> **CF1a construite et relue** (relecture 4 approuvée ; **M1 et M2 corrigés par les finitions de la session**, `913bed62` : défaut N3 et les deux défauts du pic rouges ; **M3 fait pour la fiche** (finition 3, `b25248e4`, puis `913bed62`) ; `defauts-injectes.md` et le compte rendu de la reprise 3 manquaient à la relecture de la finition 3 (l'agent de la reprise 3 avait été interrompu) : `913bed62` met le premier à jour et reconstitue le second (`pause-2026-10-20/rapports-agents/reprise-3.md`) ; entrée « Livraisons à intégrer » à jour des commits de finition). **Tranche déclarée prête : CF-V (partie code)** (§3.3, §3.5), **plan d'essais refait par la reprise 2** : chaque cas V-1 à V-5 et chaque contrôle de `verificationComplete` a son défaut nommé (D1 à D23), chacun joué rouge par une sonde sur un prototype minimal hors du dépôt (copie `…/scratchpad/cf1a/sonde-cfv`, retirée ensuite) ; le libellé « vérifié » des connecteurs est à CF (`UC39.libelle-verifie`, `src/core/connectors/catalog.ts` ; §5, point 19, issue (a) « libellé seul », inscrite par la coordination : ligne ajoutée au registre par `c08a1ac9`, retenue de CF-V levée par `e6403753`) ; `TECH.etats-integration` (`src/core/providers/status.ts`, `PROVIDER_STATUSES`) est à AP, inchangée (la finition 2 la disait à M : c'était l'état d'avant `c08a1ac9`). Revue du propriétaire du 2026-10-20 reportée (§1.1, §4 : REV-DR-11, REV-DR-12 (f), REV-IA-1, REV-IA-5 (b), REV-EQ-1) ; deux tranches nouvelles, CF-G (droits de la grille, précondition de CF1b) et CF-RC (réglages communs à l'équipe ou PC par PC) (§3.1). Questions de la session au propriétaire : 0 ; CF-RC dépend en plus de la confirmation, par le propriétaire, de la lecture de REV-IA-1 par la coordination (`docs/revue/PLAN_REPRISE_2026-10-20.md`, §(e), point 2), que la coordination tient. Les sondes citées sous `/tmp` et `/dev/shm` ne sont pas conservées.

> **Fiche de conception v13, révisée le 2026-10-20** à la tête **`bedbb95e`** (`git rev-parse HEAD` =
> `bedbb95e88265eac3996226b7ba9ceeadae96bef`), selon les arbitrages du propriétaire des 18 et 19 octobre 2026 (`docs/DECISIONS.md`,
> citées mot pour mot au §1.1 et au §4) ; la section « Connecteurs (session `CF`…) » de `docs/DECISIONS.md` (l. 192-195) est vide.
> - **Intégré depuis la v12** [V, `git log 4a291a08..bedbb95e`, §1.12] : **CF0** (`5b6cd1a6`) et **CF-E1b** (`43d0b2ad`), relectures
>   adverses approuvées, finitions comprises ; journal des contrats, ligne UC-39 de `STATUS.md` et registre écrits par la coordination
>   (`c48c2955`) ; **CF-C intégrée** (`da565878`, `docs/conception/CONNECTEURS_PRIORITES.md`, approuvée au tour 4 ; ligne [C] au registre
>   des décisions de la coordination, `fcb702ee`). **La v12 disait CF-C « refusée au second tour » : c'était l'état du tour 2 ; elle a
>   été reprise, approuvée et intégrée le même jour** (`REGISTRE_RESPONSABILITES.md:475-478`). Son choix reste **provisoire** jusqu'à la
>   relecture des pages primaires (point O-1 de la note) : CF1b, CF2 et CF4 attendent O-1 (§1.12, §3.5).
> - **Tranche prête v13, finition 2** (§3.5) : **CF1a**. **CF-V (partie code)** n'est plus déclarée prête (§5, point 19 : la fonction
>   `TECH.etats-integration` est tenue par M au registre et son transfert n'est pas inscrit). *État de la finition 2. Finition 3 : CF1a
>   construite et relue, à intégrer ; CF-V (partie code) prête ; le libellé est à CF (`UC39.libelle-verifie`) et `TECH.etats-integration`
>   à AP (registre à `1e6f63f7`, l. 203 et 227).* Critère : aucune question ouverte du propriétaire ; fichiers
>   disjoints des tranches prises au registre par les autres domaines (`sd-T2c`, `sd-T3a`, `uc08-E2`, `uc08-ACC-1a`, `ap-T0`,
>   `uc08-T8b`, `uc08-RO-1`, lancées et non intégrées à `bedbb95e`) ; intégrables seules ; essais rouges avec, pour chacun, le
>   défaut injecté nommé qui le fait échouer (finition 2 : un rouge « à la tête » ne compte que pour un comportement qui existe à la tête).
> - Les numéros de ligne des sections à construire (§2.3 à §2.6, §2.14, §2.18, §2.20, §3.2 « CF1a », §3.3 « CF-V ») sont **relus à
>   `bedbb95e`** et marqués comme tels (finition 1 : reprise complétée, §8.10 point 5 ; finition 2 : `caldav.ts:162-168`, groupe des emplacements de
>   `ConnectionForm.tsx`, outils communs `connectors-usage-guard-commun.ts`, §8.11) ; les autres gardent la tête qu'ils citent (sections historiques, annexes, tranches lointaines : relus au moment A de leur
>   tranche, §1.12). Les chemins `/tmp/…` et `/dev/shm/…` désignent des sondes de sessions de conception, non conservées.
> - **Pendant la révision**, la branche locale a été avancée en avance rapide jusqu'à **`5500afbd`** (« merge
>   origin/claude/cool-curie-c6snmd: Fast-forward », 09:41 d'après `git reflog`, opération extérieure à cette session) : cinq commits
>   documentaires (`26346832`, `9a9967a6`, `901837b6`, `84004abf`, `5500afbd` : README des chantiers ; registre : sessions UC08 et AP
>   « actives, fiche d'abord », chantier SEC des fuites restantes des modules ; section SEC de `DECISIONS.md`) ; aucun fichier de code ni de
>   la zone CF [V, `git show --stat`]. Les numéros de ligne du **registre** cités ici sont ceux de `bedbb95e` : à `5500afbd`, ajouter 1
>   à ceux qui dépassent 91 (ligne SEC insérée). Effets sur les tranches futures : §5, point 53.
> - **Finition 1 (2026-10-20)** : réponse aux six défauts mineurs de la relecture de la v13, tour 1 (§8.10 ; texte reçu en annexe
>   « Relecture d'architecte de la v13, tour 1 »). Les essais de CF1a sont rendus capables d'échouer et réalisables avec l'outillage du dépôt (R-7 précédé d'un échange abouti
>   vers la même origine ; R-11 en fonctions pures et vue rendue en statique ; motifs exacts de R-9) et nommés un par un au §3.2 : fichier,
>   cas, défaut injecté, sonde. Un seul mécanisme fournit les descripteurs (`usageContextFor(session)`, `descriptorOf`) ; `resourceUrl`
>   (noyau) construit l'adresse, l'échange du service la contrôle ; numéros de ligne relevés corrigés ; CF-V (partie code) retirée des
>   tranches prêtes. Sonde dans une copie `git archive bedbb95e` (`…/scratchpad/v13/sonde-f1`, retirée ensuite ; §1.8, point 13). La
>   branche locale est à `1521ac6d` (fiche v13 sur `5500afbd`) ; aucun code n'a changé depuis `bedbb95e` [V, `git diff --stat bedbb95e
>   HEAD -- src tests scripts package.json` : vide].
> - **Finition 2 (2026-10-20)** : réponse aux cinq défauts mineurs de la relecture du tour 2, qui a refusé la finition 1 pour R-5 (§8.11 ;
>   texte reçu en annexe finale). R-5 observe la borne passée à chaque échange (`vi.mock` de `remote.ts`, enveloppe qui appelle
>   l'échange réel) : le défaut « `maxBytes` par échange » la rend rouge. Critère « Terminé » de CF1a resserré : chaque essai rouge avec son
>   défaut nommé. Essai e2e nouveau R-12 (aucun choix « Depuis un outil » dans l'application assemblée) ; `vi.mock` des descripteurs
>   fournis dans R-11 d ; limite écrite pour l'envoi d'une source, gardé à partir de CF1b. Changement de `connectors-usage-guard-commun.ts`
>   écrit (serveur REST sur demande). Valeurs « . » et « .. » refusées ; racine d'une base REST terminée par « / ». Sonde f2 dans une
>   copie `git archive bedbb95e` (`…/scratchpad/v13/sonde-f2`, retirée ensuite ; §1.8, point 14), e2e compris. Code inchangé depuis
>   `bedbb95e` [V, `git diff --quiet bedbb95e HEAD -- src tests scripts package.json`].
> - **Finition 3 (reprise du 2026-10-23, après la pause générale du 2026-10-20)** : CF1a construite (`4cd5738a..ec0ea5d3`, huit
>   commits) et relue (relecture adverse 4 approuvée le 2026-10-23) : tableau des essais avec chaque défaut nommé et son rouge constaté,
>   limites, §2.3, §2.18 et §3.2 passés en [V] là où le code le montre, entrée « Livraisons à intégrer » complète ; section
>   « Fichiers attribués » (renommée, fichiers ajoutés ; `npm run lint:overlaps` code 0) ; libellé « vérifié » à CF et
>   `TECH.etats-integration` à AP (§5, point 19) ; CF-V (partie code) de nouveau prête, avec son détail de construction ; revue
>   complète du propriétaire du 2026-10-20 citée mot pour mot (§1.1, §4) et ses conséquences tirées (§2.11, §2.16, §2.18, §2.21,
>   §2.24, §3) ; réponses aux relectures de CF1a (§8.12) et leurs textes reçus en annexe. Aucun code changé par cette finition.
> - **Finitions de CF1a (`913bed62`, session)** : M1 (cas « coupure signalée aussi à une seconde synchronisation », défaut N3 rouge),
>   M2 (R-5 b arrêté à la première mesure sous le seuil, les deux défauts du pic rouges), comptes rendus ; seul fichier de code changé :
>   `tests/integration/connectors-rest.test.ts` (§2.3, §3.2, « Livraisons à intégrer »).
> - **Reprise 2 de la finition 3 (2026-10-23)** : réponse à la relecture d'architecte de la finition 3, refusée pour CF-V (§8.13 ;
>   texte reçu en annexe finale). Plan d'essais de CF-V refait (cas V-1 à V-5 et sous-cas, défauts D1 à D23, assertion
>   `connectorActivatable` de V-5 portée par une entrée réelle du catalogue chargée sous `vi.doMock`), vérifié par la sonde
>   `…/scratchpad/cf1a/sonde-cfv` (copie `git archive` de `913bed62`, `node_modules` en dossier de liens sans `.vite` ni `.vite-temp`,
>   prototype minimal hors du dépôt, retirée ensuite ; §3.3). Conséquences de la revue réécrites au plus près des textes : « met à
>   jour ce que sa grille lui permet de modifier, et qu'il voit » (REV-DR-8 à REV-DR-10), citation exacte de la préparation du
>   domaine F (§6, point 4), secret saisi par l'administrateur selon l'exemple acté (REV-IA-5 (b)), lecture de REV-IA-1 encore à
>   confirmer par le propriétaire (CF-RC en dépend), divergence avec la fiche SD non intégrée sur le secret de coédition (§5,
>   point 55), messagerie : réglage des comptes et usage distingués ; restes corrigés (§0, §2.14, §2.18, §3.4, §3.5, §6) ;
>   responsable proposé pour la fonction « domaine vu en entier » et lignes de registre proposées pour CF-G et CF-RC, comme demandes
>   à la coordination (§5, point 54 ; §6) ; précondition REV-DR-11 de CF1b écrite dans son détail (§3.3). Aucun code du dépôt changé.

# Fiche de conception `connecteurs-familles` v13 : un connecteur testé par famille d'outils (UC-39, R-18, R-26, R-30)

Révisée (v13) le 2026-10-20 par la session de domaine CF, sur `claude/chantier-cf-connecteurs` (= `bedbb95e`) ; **tête relue :
`bedbb95e`** (« Vérifié en v13 », ci-dessous ; dernière relecture de la v12 traitée au §8.9). **Finition 1** le même jour, sur la
branche à `1521ac6d` (code identique à `bedbb95e`) : relecture de la v13, tour 1, traitée au §8.10 (« Vérifié en finition 1 de la
v13 », ci-dessous). **Finition 2** le même jour, même branche : relecture du tour 2 traitée au §8.11 (« Vérifié en finition 2 de la
v13 », ci-dessous). `origin/claude/cool-curie-c6snmd` a
avancé pendant la révision d'un commit documentaire, `26346832` (une ligne de `docs/chantiers/README.md` : identifiant de la session CF),
sans effet sur cette fiche [V, `git show --stat 26346832`]. Révisée (v12) le 2026-10-19 à `4a291a08`. Historique : v11 relue à `e7c7ed4d` (la consigne
de révision nommait `dfacd919` ; la branche a avancé d'un commit, `e7c7ed4d`, qui intègre le chantier `fuites-historique-listes` :
`access/service.ts`, ses essais, `STATUS.md` et le registre ; `git diff --stat dfacd919 e7c7ed4d` ne touche aucun fichier des
connecteurs) [V]. v7 relue à `a0d77cd4` ; relecture de la v8 traitée en v9 (§8.5) ; de la v9 en v10 (§8.6) ; de la v10 en v11 (§8.7).
Entre `a0d77cd4` et `dfacd919`, sept commits [V, `git log`] : `8211ea44` (les quatre fiches proposées), `41a6bc9a` (intégration du
chantier `realign-copie-chaque-cycle`, constat CS-1, `sync/service.ts` seul), puis cinq commits d'arbitrages du propriétaire
(`b0d42d78`, `4cf708a5`, `02b621af`, `218036f7`, `dfacd919`). **Finition 3 (reprise du 2026-10-23)** sur la branche locale
`cf1a-build`, à `1e6f63f7` (= `claude/chantier-cf-connecteurs`, qui porte la construction de CF1a par la fusion `3742db53` et les
fusions de la coordination jusqu'à `976bcdce`) : « Vérifié en finition 3 », ci-dessous ; réponses au §8.12.

- **Code des connecteurs inchangé** [V] : `git diff --stat a0d77cd4..HEAD -- src/backend/modules/connectors src/core/connectors
  src/core/contracts/api/connectors.ts src/renderer/features/connectors src/core/access src/core/sync/protocol.ts
  src/backend/modules/sync/service.ts` ne montre que `sync/service.ts` (+58/−39) ; aucun fichier de `tests/` touchant aux
  connecteurs, aux droits ou aux fournisseurs n'a changé. Les numéros de ligne de la v7 valent donc encore.
- **Aucun essai rejoué en v8 ni en v9** : ces révisions sont documentaires. Les sorties citées sont celles de la v7 et des sondes de sa
  relecture, **lues** cette fois (`…/scratchpad/relecture-cf-v7/sorties-x7m-tete.txt`, `sorties-x7m-e1a7.txt`,
  `sorties-u7b-e1a7.txt`, sources `x7m.test.ts` et `u7b.test.ts`). Les essais de CF-E1a, CF-E0 et CF-E1b seront à rejouer au
  moment A, sur la tête alors courante (le chantier `realign-copie-chaque-cycle` a modifié `sync/service.ts`).
- **Vérifié en v8 par commande** [V] : `git status` vide avant et après ; recherche P-8 refaite (§1.9) : 24 branches non
  intégrées, aucune correspondance sur `ldap|openapi|swagger|rss|atom feed|detectConnector|two-way|oauth|carddav|nextPageToken|
  dossier de récupération|recovery` dans les lignes ajoutées de `src/**` ; `node scripts/controle/check-overlaps.mjs --chantier M
  --base HEAD` : verdict « vérification incomplète » (branches de sept chantiers inaccessibles, comme en v7).
- **Vérifié en v9 par lecture du code** [V, tête `dfacd919`] : `spreadsheet.ts:371` (seconde ligne « en double » : erreur de ligne
  présente à la tête) ; `service.ts:1089-1095` (`nothingToDo` faux dès qu'une ligne n'est ni `unchanged`, ni `signal`, ni `skip`) ;
  `SyncPanel.tsx:159` (message affiché seulement si `nothingToDo`) ; `policy.ts:22-23` (`VerdictAnalysis`, `VerdictContext`) et
  `service.ts:532`, `:1268` (seuls appels de `policyVerdict`, analyse publique) ; `contracts/api/connectors.ts:395-415`
  (`ConnectorSyncRow` sans `fileOp`) ; `spreadsheet.ts:462` (`incoming ? [] : typeItems`) et `:464-465` (décision `add` par défaut
  en mode fichier) ; `spreadsheet.ts:612-633` (comparaison de valeurs `sameValue(posV, baseV)`) ; `src/core/providers/status.ts:8-9` ;
  registre : CH-39 l. 530, CH-78 l. 538, CH-86 l. 546 ; `catalog.ts:102-103`. Les sorties X7m de la relecture v7 ont été relues à
  nouveau (`sorties-x7m-tete.txt`, `sorties-x7m-e1a7.txt`) : le cas 2 est **vert** avec CF-E1a v7 (§1.4).
- **Vérifié en v10 par lecture du code** [V, tête `dfacd919`, `git rev-parse HEAD` = `dfacd9194b40fc1a726146861cab5a9a4f892a70`] :
  `service.ts:1207-1253` (`applyRemote` : passage à blanc, un seul `PUT` conditionnel, application refaite, `remoteRestore` après
  un échec ; message « Rien n'a été modifié », l. 1246) ; `service.ts:369-374` (`scopeOf` : `remote` **et** `config`, l. 373) ;
  `index.ts:33-37` (`stationTables`) et `:43` (`Handlers<keyof ConnectorsApi & string>`, type complet, `types.ts:26-28`) ;
  `connectors-portees.test.ts:46-50` (toute table `connector_%` placée) et `:56` (`replication` comparé exactement) ;
  `spreadsheet.ts:369-374` (seconde ligne « en double » en erreur, la première l'emporte), `:611-612` et `:640-641` (valeurs
  égales des deux côtés : aucune écriture, base refaite) ; `policy.ts:22-23` et `:57-69` (v11 : la v10 écrivait `:63-73` ; `policyVerdict` ne voit que l'analyse
  publique ; « Rien à synchroniser. » seulement si `nothingToDo`) ; `contracts/api/connectors.ts:393` (`ConnectorRowStatus`
  contient `error`) et `:395-415` (ni `op` ni `fileOp`) ; `migrations.ts:45` (`outcome IN ('applied', 'failed')`) et la trace
  immuable (déclencheur `connector_syncs_no_update`) ; `SyncPanel.tsx:259` (« dernier état « … » ; … fichier « … » ») ;
  `sync/service.ts:2984` (compte des opérations reçues non appliquées), `:2988` (`last_seq`), `:3028` (message) ; `catalog.ts:100-107` (v11 : la v10 écrivait `:95-106`)
  (aucune entrée `feed` ni `git`) ; `DELIVERY_PLAN.md:90-92` ; `USE_CASES.md:72` ; `DECISIONS_A_PRENDRE.md:475-498` (questions
  D-CF-10, « par quelle voie pour la sortie ? », et D-CF-11). Le texte de la relecture v8 a été retrouvé dans la transcription de
  son agent et joint (annexe M). Aucune sonde n'a été exécutée en v10 : aucun arbre `/dev/shm` créé.
- **Vérifié en v11** [V, tête `e7c7ed4d`] :
  - `git log` : `e7c7ed4d` (2026-10-19) intègre `fuites-historique-listes` ; le registre le dit « intégré le 2026-10-19 »
    (`REGISTRE…:439-448`). `access/service.ts` filtre désormais `connectors.analyse`, `apply`, `getSync` et `run`
    (`:198-201`, `:1219-1229`, `filterConnectorRows` `:1247-1260`, `neutralMessages` `:1346-1358`) et la cause d'échec des listes
    (`neutralSyncCause`, `:1261-1277`).
  - Chantiers de sécurité **intégrés** mais encore « actif » dans la table du registre : `f77c9ecb` (2026-10-11, « CH-78/79/81/82/83
    integres »), `1ee53e0c` (2026-10-11, « CH-86 integre »), `22134678` (CH-80 clos), `9cf7c8ff` et `b538bc53` (CH-87) ; tous
    ancêtres de la tête. Registre : CH-78 l. 542, CH-80 l. 544, CH-81 l. 545, CH-83 l. 547, CH-86 l. 550, CH-87 l. 551, « actif ».
  - `docs/conception/propositions-2026-10-17/DECISIONS_A_PRENDRE.md:405-415` (D-CF-4 : « OAuth : qui enregistre les applications
    (client_id) chez Microsoft, Google, Atlassian ? » ; « C. Pas d'OAuth pour la sortie » ; « Bloque : CF5, CF5b, CF6 ») et
    `:475-486` (D-CF-10 : « D. B pour la sortie, C après X4 », recommandée).
  - `src/core/imports/vcard.ts` : aucun sérialiseur exporté (exports l. 16-334) ; `vcardTable` ne rend que 14 colonnes
    (`:316-331`) ; `PHOTO`, `LOGO`, `SOUND`, `KEY` gardées mais jamais rendues (`:42`, `:9`).
  - `spreadsheet.ts:634-637` (seul le fichier a changé, maître « Project OS » : écrasement sans conflit) ; `:709` (`linkOp`
    `set`) ; `migrations.ts:44` (`by_name TEXT NOT NULL`) ; `policy.ts:57-69` (`policyVerdict`) ;
    `contracts/api/connectors.ts:102` (`direction: z.literal('incoming')`) ; `catalog.ts:100-107` (huit entrées « conçues »).
  - `connectors/service.ts:729, 786` et `mail-service.ts:158, 262` : les quatre `assertWritable(` du module (grep).
  - Recherche P-8 refaite (§1.9) : 24 branches non intégrées, aucune correspondance.
  - Deux sondes exécutées dans un arbre détaché `/dev/shm/cf-v11-sonde` à `e7c7ed4d`, retiré ensuite (§1.8, point 10).
- **Vérifié en v12** [V, tête `4a291a08`] :
  - `git log` : depuis `e7c7ed4d`, `47bfdf1b` (fiches révisées), `d7f357db` (décisions du 19 octobre), puis six intégrations
    (`27160be4` T2b, `d7bd07e2` T6b, `0489843f` T0, `53108180` T1e, `dfbe8fc1` CF-E1a, `ef745ae6` CF-E0) et `4a291a08` (journal des
    contrats : `writeForms`, décision `link` ; registre). `git diff --stat e7c7ed4d HEAD` sur les dossiers des connecteurs, de l'accès,
    de `sync`, de `src/main`, de `src/backend/app` et sur `types.ts` : `connectors/service.ts` (+58/−), `policy.ts`, `spreadsheet.ts`
    (+394), `labels.ts`, `ConnectionAccess.tsx`, `SyncPanel.tsx`, `MailPanel.tsx`, trois fichiers nouveaux d'écran
    (`TeamNotice.tsx`, `team-notice.ts`, `pending-rows.ts`), `sync/copies.ts` (T1e) et `types.ts` (+26, T6b). **`sync/service.ts`,
    `remote.ts`, `index.ts` des connecteurs, `access/catalog.ts`, `contracts/api/connectors.ts` (une ligne, l. 113) inchangés
    ailleurs** ; leurs numéros de ligne cités valent donc encore, sauf ceux de §1.11 ;
  - `docs/DECISIONS.md:148-169` (décisions du 19 octobre) ; `docs/conception/propositions-2026-10-17/DECISIONS_A_PRENDRE.md:825-871`
    (texte des questions Q-CF-A à Q-CF-E telles que présentées) ;
  - défauts de l'annexe P relus au code : `remote.ts:125-151` (`send`), `:142`, `:148`, `:154-163` (`httpProblem`) ;
    `src/core/imports/vcard.ts:273-276` (`byPreference`, non exportée), `:294` (`emails`) ; `sync/index.ts:56` (états de
    `sync_ops`) ; `sync/service.ts:569`, `:2710`, `:2727`, `:3518` (passage à `local`) et `:2829-2839` (refus, conflit, effet
    gardé) ; `src/core/sync/journal.ts:16`, `:36` ; `src/backend/api/dispatcher.ts:71` (`declared`) ;
  - essais des tranches intégrées listés par `grep` (§1.11) ; U7b est dans `tests/integration/connectors-lien-orphelin.test.ts:313` ;
  - recherche P-8 refaite (§1.9) : 24 branches non intégrées, aucune correspondance ; `node scripts/controle/check-overlaps.mjs
    --chantier M --base HEAD` : code 2, « vérification incomplète » (sept branches introuvables, comme en v11) ;
  - `git worktree list` : trois arbres de la coordination à `4a291a08`, tous documentaires (§1.9) ; pendant la révision, un quatrième
    est apparu, créé par une autre session (`/dev/shm/rev-uc08-T8-t3`, détaché à `4a291a08`, relecture de la tranche documentaire T8
    de `uc08-visibilite` : deux pages du guide et `tests/unit/guide-limites-uc08.test.ts`), sans fichier des connecteurs.
- (v12) Aucun fichier du dépôt n'était modifié par cette révision ; `git status` vide avant et après ; aucun arbre créé par elle. Le rappel de la révision v7 (arbres d'essai, sondes, dossiers) est gardé en annexe L.
- **Vérifié en v13** [V, tête `bedbb95e`] :
  - `git log --oneline 4a291a08..bedbb95e` (16 commits) et `git show --stat` de chacun : code touché par `5b6cd1a6` (CF0, 45 fichiers),
    `43d0b2ad` (CF-E1b, 5 fichiers) et `989041f2` (uc08-T8 : `tests/unit/guide-limites-uc08.test.ts`, hors connecteurs) seulement ;
    `git diff --stat 4a291a08 bedbb95e -- src tests` : aucun autre fichier. **`spreadsheet.ts`, `remote.ts`, `policy.ts`, `caldav.ts`,
    `types.ts`, `access/**`, `sync/**` inchangés** : leurs numéros relus en v12 à `4a291a08` valent à `bedbb95e` ; ceux de
    `connectors/service.ts`, `index.ts`, `contracts/api/connectors.ts` et `catalog.ts` sont relus au §1.12 ;
  - code intégré lu : `usable.ts` (99 lignes), `access.ts` (63 lignes), différences de `service.ts`, `migrations.ts`, du contrat, de
    `index.ts`, de `catalog.ts` et de `sources/registry.ts` (§1.12) ; `docs/conception/CONNECTEURS_PRIORITES.md` lu en entier (224 lignes) ;
    `docs/coordination/REGISTRE_DECISIONS.md` (ligne CF-C de `fcb702ee`) ; `REGISTRE_RESPONSABILITES.md` (l. 87-90 domaines, l. 460-556
    vagues) ; `docs/CONTRACTS.md:425` (ligne de CF0) ; fiche `assistants-projet-admin.md` (AC-14 l. 247-249, O-10 l. 1247-1248, T0
    l. 714-737, T6 l. 818-850, l. 1054, l. 1143) ;
  - état d'`ap-T0` : **lancée** (registre, quatrième vague, l. 538-556), **non intégrée** : `src/core/providers/ask.ts`, `consent.ts` et
    `src/backend/modules/providers/ask-service.ts` absents de `bedbb95e` et d'aucune des 118 branches distantes (`git cat-file -e`) ;
  - recherche P-8 refaite (§1.9) après `git fetch --all --prune` puis `git fetch --unshallow` (le clone était superficiel : 50 commits) :
    14 branches distantes ont des commits absents de `bedbb95e` ; aucune n'ajoute de ligne de `src/**` sur les fonctions des tranches
    à construire ; `node scripts/controle/check-overlaps.mjs --chantier CF --base HEAD` : code 2, « vérification incomplète » (sept
    branches `codex/corrections-*` introuvables) ;
  - **sondes v13** (§1.8, point 12), dans des copies exportées par `git archive bedbb95e` sous
    `…/scratchpad/v13/sonde-{tete,cf1a,e1b}` (`npm ci --ignore-scripts`), jamais dans le dépôt : 10 fichiers d'essai de CF0 et CF-E1b,
    54 essais verts à la tête ; essai négatif « autre projet » de CF-E1b rouge contre deux crochets fautifs ; règle d'usage ouverte sans
    moteur (défaut injecté) : une source `rest` serait lue comme un fichier WebDAV ;
  - `git status` du dépôt : seule cette fiche modifiée par la révision ; aucun commit, aucun arbre de travail créé (`git worktree list` :
    l'arbre principal seul).
- **Vérifié en finition 1 de la v13** [V, code de `bedbb95e`, identique à `HEAD` = `1521ac6d` pour `src/`, `tests/`, `scripts/` et
  `package.json`] :
  - registre à `bedbb95e` (`git show`) : `TECH.etats-integration` l. 221 (M, `src/core/providers/status.ts`), `UC39.connecteurs` l. 198,
    `TECH.transport-http` l. 220, `UC38.extensions` l. 193, IDENTITE l. 190 et 253, `TECH.operations-sensibles` l. 255, CH-78 l. 650 et
    CH-86 l. 658 (« statut corrigé le 2026-10-19 ») ; à `5500afbd`, `TECH.etats-integration` l. 222 ;
  - code relu par `sed -n` : `remote.ts` (l. 106, 110, 120-123, 126-129, 138, 147), `usable.ts` (l. 29-44, 56-99), `service.ts`
    (constructeur l. 351-356, `usage` l. 355 ; appels de `usageProblem` l. 365, 762, 855, tous avec `this.usage`), `ConnectionForm.tsx`
    (envoi l. 155-197), `sources/registry.ts`, `RestSourceForm.tsx`, `src/renderer/api/hooks.ts:17-35`,
    `tests/helpers/config-essais.mts:54`, `scripts/check-boundaries.mjs` (`INTERNAL`, l. 9-15 ; globales interdites au noyau, l. 19),
    `connectors-usage-guard.test.ts` (l. 23-35, 70-88, 149-158), contrat (`ConnectorFieldChange` l. 401-409, `ConnectorPolicyRun`
    l. 577-584), `catalog.ts` (l. 34-54), `connectors/index.ts:35-39`, `types.ts` (`stationCopies?` l. 772) ;
  - `git log --oneline 4a291a08..bedbb95e` : 16 commits (§1.12) ;
  - **sonde f1** (§1.8, point 13), dans une copie, retirée ensuite ;
  - `node scripts/controle/check-overlaps.mjs --statique` sur la fiche finie : code 0, « aucun chevauchement trouvé » ; `git status` :
    seule cette fiche modifiée ; aucun commit.
- **Vérifié en finition 2 de la v13** [V, code de `bedbb95e`, identique à `HEAD` = `1521ac6d` pour `src/`, `tests/`, `scripts/` et
  `package.json`, `git diff --quiet`] :
  - code relu par `sed -n` : `caldav.ts` (`caldavProblems` l. 83-91 ; budget : `let total` l. 162, somme l. 167, refus l. 168),
    `remote.ts` (`allowedUrl` l. 71-85, racine l. 82 ; `lastExchange` l. 110, posé l. 138), `src/core/providers/transport.ts`
    (`boundedFetch` l. 70-135, lecture annulée dès que `maxBytes` est dépassé, l. 109-111), `connectors-usage-guard-commun.ts`
    (`useGuardEnvironment` l. 71, serveur WebDAV l. 75, `expectRefusedEverywhere` l. 136, journal vérifié vide l. 148, 160 et 163),
    `ConnectionForm.tsx` (groupe « Emplacement du fichier » l. 252-272 ; envoi l. 155-197), `tests/e2e/connectors.spec.ts`
    (« Nouvelle connexion » l. 81, 158, 263, 332), précédents de `vi.mock` avec l'original (`sync-station-verrou.test.ts:17`,
    `imports-access-leftover-interne.test.ts:24-25`, `vi.hoisted`) ;
  - parseur d'adresse, par `node` (v22) : `encodeURIComponent` laisse `..` et `.` tels quels ; `%2E%2E` est résolu comme `..` ;
  - **sonde f2** (§1.8, point 14), dans une copie, retirée ensuite, e2e compris ;
  - `node scripts/controle/check-overlaps.mjs --statique` sur la fiche finie : code 0, « aucun chevauchement trouvé » ; `git status` :
    seule cette fiche modifiée ; aucun commit.
- **Vérifié en finition 3 (reprise du 2026-10-23)** [V, tête `1e6f63f7`, arbre `…/scratchpad/wt-cf1a`, `git status` vide au départ] :
  - `git log --oneline 4cd5738a..ec0ea5d3` : huit commits de CF1a (construction, reprises 1 à 3 et leurs fiches) ;
    `git log claude/chantier-cf-connecteurs..HEAD` : vide au départ (la construction est entrée dans la branche par `3742db53`) ;
    `git diff --stat 4cd5738a ec0ea5d3 -- . ':!docs'` : 31 fichiers, +3 043 / −94 ; `git diff --stat 4cd5738a ec0ea5d3 --
    src/core/contracts src/backend/modules/connectors/migrations.ts src/core/access package.json docs/CONTRACTS.md docs/STATUS.md
    docs/DECISIONS.md docs/chantiers` : vide ;
  - code relu par `sed -n` et `grep -n` : `usable.ts` (l. 34-42, 57-60, 72-124), `descriptor-source.ts` (l. 30-50),
    `descriptors/index.ts:10` (`PROVIDED_DESCRIPTORS = []`), `sources/index.ts` (l. 22-84), `sources/rest.ts` (l. 58-134),
    `remote.ts` (racine REST l. 86-87, `RETRYABLE_METHODS` l. 111, `lastExchange` l. 115), `service.ts` (constructeur l. 381,
    `sourceContext` l. 399, `assertUsable` l. 418-422, `testRemote` l. 501-512, `setPolicy` l. 521-528, `snapshot` l. 605-617,
    `run` l. 627-632, `validate` l. 740 et 757-779, `create` l. 832-847, `update` l. 892-940, `analyseFull` l. 1079-1082,
    avertissement de coupure l. 1159-1160, empreinte l. 1361-1374, `applyAny` l. 1386-1389, `applyRemote` l. 1403 et 1420-1423, garde
    l. 1461), `src/core/connectors/catalog.ts` (l. 34-84), `src/core/providers/status.ts` (l. 1-41), `src/core/access/catalog.ts`
    (l. 379-408), `imports/service.ts` (`partialAccount`, l. 505-518), `connectors/index.ts` (`stationTables`, l. 35-39) ;
  - registre à `1e6f63f7` : ligne CF (l. 87), `UC39.agenda-entrant` (l. 111), `UC39.connecteurs` (l. 202), `UC39.libelle-verifie`
    (l. 203), `TECH.etats-integration` (l. 227, AP), `TECH.xlsx-ecriture` (l. 233), sessions STU, SAV, PIL (l. 92-94, « fiche
    seulement »), table d'ordre de passage (l. 560-582 : `catalog.ts` l. 574, `ProvidersPage.tsx` l. 577), points levés (l. 626-635),
    CH-105 (l. 724) ;
  - décisions : `docs/DECISIONS.md` (sections « Connecteurs », « Visibilité selon les droits », « Fuites restantes des modules »,
    « Revue complète du propriétaire (2026-10-20) ») ; `docs/revue/REVUE_2026-10-20.md`, `docs/revue/domaine-F-2026-10-20.md`,
    `docs/revue/PLAN_REPRISE_2026-10-20.md` ; textes recopiés par script (§1.1) ;
  - procédure P-8 : les sept branches de domaine actives (`ap` `9969e0f5`, `uc08` `1dd06a78`, `sd` `b258c5e7`, `sec` `1bb0a3e9`,
    `stu` `0835508d`, `sav` `8c6d0fa9`, `pil` `0c3bee36`, lues par `git ls-remote` puis copiées dans un dépôt nu du bloc-notes,
    `…/scratchpad/cf1a/p8-reprise`, sans écrire dans le dépôt principal) : `git diff --stat` depuis leur base commune avec
    `1e6f63f7` sur les fichiers des connecteurs, `status.ts`, `ProvidersPage.tsx`, `contracts/api/connectors.ts`, `xlsx-sheet.test.ts`
    et `tests/fixtures/connectors/**` : seule `sd` touche un de ces chemins, `src/core/access/catalog.ts` (+13 lignes), hors des
    fichiers de CF1a et de CF-V (sortie `…/scratchpad/cf1a/p8-reprise.txt`) ;
  - `npm run lint:overlaps` avec la section « Fichiers attribués » : code 0, « aucun chevauchement trouvé » ; bloquants nouveaux 0,
    connus 0 ; « à examiner » 131, comme sans elle ; informations 9 au lieu de 7 (les deux attributions doubles M et CF des aides REST,
    CH-105, « accepté ») ; la note « CF : aucune section « Fichiers attribués » » disparaît (`…/scratchpad/cf1a/fiche-reprise-overlaps.txt`
    et `fiche-reprise-overlaps-avant.txt`) ;
  - aucun essai rejoué par cette finition : les résultats cités sont ceux de la construction, des reprises et des relectures
    (« Livraisons à intégrer ») ; le patch du défaut injecté (`pause-2026-10-20/cf1a-defaut-injecte-non-a-appliquer.patch`) n'est pas
    appliqué (`grep -c "cfg.spreadsheet.idColumn === ''"` dans `service.ts` : 0).

Marques : **[V]** vérifié (code lu ou essai exécuté, avec sa référence) ; **[D]** décision du propriétaire (citée mot
pour mot) ; **[C]** choix écrit de la coordination ou d'un chantier (réversible) ; **[H]** hypothèse ; **[P]**
proposition de cette fiche ; **[O]** point ouvert.

---

## 0. En bref

- **Arbitrages du propriétaire** [D] : les douze décisions du 18 octobre (D-CF-1 à D-CF-12), les cinq réponses du 19 octobre
  (Q-CF-A à Q-CF-E), la réponse Q-CF-F du 20 octobre et, de la revue complète du propriétaire du 20 octobre, REV-DR-11, REV-DR-12 (f),
  REV-IA-1, REV-IA-5 (b) et REV-EQ-1 (finition 3), avec REV-DR-8, REV-DR-9 et REV-DR-10 qui règlent les écritures (reprise 2 pour
  REV-DR-10), sont citées mot pour mot au §1.1 et au §4. **Aucune question de la session CF au propriétaire ne reste ouverte pour
  cette fiche.** Une confirmation du propriétaire est encore attendue par la coordination et touche CF-RC : celle de la lecture de
  REV-IA-1 (`docs/revue/PLAN_REPRISE_2026-10-20.md`, §(e), point 2 ; reprise 2).
  - **Q-CF-A** : « L'annuaire d'entreprise (LDAP, Active Directory) est en lecture seule en v1. » → CF3b en lecture seule ; aucune
    tranche d'écriture LDAP en v1 ; `ldap` refuse `both` (§2.10, §2.21).
  - **Q-CF-B** : « La recette Windows de D-CF-1 est la recette hébergée (GitHub Actions) ; la recette humaine sur Windows 11 seulement
    pour un connecteur qui ouvre des fichiers Office. » → CF-V n'attend plus de réponse ; elle suit CF0 sur ses fichiers (§2.23).
  - **Q-CF-C** : « (a) : à la sortie, détection et catalogue, fichiers de réglages, extensions et assistant IA facultatif pour créer un
    connecteur. » → CF-S, CF-D, CF-F, CF-X et CF-IA entrent au minimum de sortie (§7).
  - **Q-CF-D** : « (a) : « deux sens » comprend la création chez l'outil et la mise à jour, avec protection contre les doublons. » →
    CF-W2 entre au minimum de sortie ; elle n'attend plus que CF-W (CF-C est intégrée ; l'outil de son premier sous-lot est celui
    de CF1b) (§2.21, §3.3).
  - **Q-CF-E** : « (a) : OAuth des outils web, messagerie par OAuth, Microsoft 365 et Google (première ressource par fournisseur) à la
    sortie. » → CF5, CF5b et la première ressource de CF6 par fournisseur au minimum de sortie (lecture déjà retenue en v11).
- **Intégré** [V, §1.11 et §1.12] :
  - **CF-E1a** (`dfbe8fc1`) et **CF-E0** (`ef745ae6`) depuis la v11 : rapprochement sûr, références uniques, règle R9, décision `link` ;
    bandeau d'équipe et lignes signalées citées à partir des lignes rendues ;
  - **CF0** (`5b6cd1a6`) depuis la v12 : genres `rest`, `carddav`, `git`, `ldap` et `feed` admis par le contrat et **refusés partout à
    l'usage, avant toute requête**, par `src/backend/modules/connectors/usable.ts` ; barrière de version `connectors.0006_barriere_familles` ;
    catalogue rangé par outil (`src/core/connectors/catalog/`) ; page « Fournisseurs » regroupée par famille ; emplacements d'écran vides ;
  - **CF-E1b** (`43d0b2ad`) depuis la v12 : crochet `resolveAccessTarget` (`connectors/access.ts`) ; un compte limité au projet garde
    l'accès à sa propre connexion après un réalignement ; une connexion d'un autre projet que le poste garde reste refusée ;
  - écrits par la coordination (`c48c2955`) : journal des contrats (`docs/CONTRACTS.md:425`), ligne UC-39 de `STATUS.md`, registre
    (`REGISTRE…:498`). Restent à écrire par elle : l'écart du mode équipe à `ECARTS.md`, la réserve « hors mode équipe » de la ligne
    UC-39 et les phrases du guide (§5, points 12 et 14).
- **CF-C intégrée** [V, `da565878` ; choix [C] de la coordination, réversible] : GitHub (CF1b), puis Jira Cloud, GitLab, Trello (CF2) ;
  Confluence Cloud puis Notion (CF4) ; CF6 : Microsoft Planner par Graph REST et Google Agenda par CalDAV. **Provisoire** : la note
  interdit toute construction de CF1b, CF2 et CF4 avant la relecture des pages primaires (O-1). Conséquences tirées au §1.12 et au
  §3.5 : CF1b, CF2, CF4 attendent O-1 (coordination, pas le propriétaire) ; CF7 n'attend plus CF-C ; CF6 a ses premières ressources,
  mais Google Agenda par CalDAV exige OAuth sur CalDAV, que le §2.7 refuse (§5, point 50) ; CF-W2 et les sous-lots d'écriture REST
  restent après CF-W et suivent l'outil de CF1b ; Trello demande une forme d'en-tête que le descripteur refuse (§5, point 51).
- **CF1a construite et relue** (finition 3 ; §3.2, « Livraisons à intégrer ») : moteur des sources entrantes réseau, REST en lecture
  seule, **aucune entrée activable** (`PROVIDED_DESCRIPTORS = []`). Construite selon Q-CF-F (`4cd5738a..ec0ea5d3`) ; relectures
  adverses de la construction : 1 refusée, 2 approuvée, 3 refusée, **4 approuvée le 2026-10-23** (trois mineurs : M1, avertissement de
  coupure essayé à une première synchronisation seulement ; M2, marge de durée de R-5 b sous saturation ; M3, documentation).
  **M1 et M2 corrigés par les finitions** (`913bed62` : cas « coupure signalée aussi à une seconde synchronisation », défaut N3 rouge ;
  R-5 b arrêté à la première mesure sous le seuil, les deux défauts du pic rouges ; trois passages des 43 fichiers des connecteurs et
  des fuites d'accès, 589 sur 589) ; M3 fait (fiche ; `defauts-injectes.md` et `reprise-3.md` par `913bed62`). Chaque essai a été rouge
  avec son défaut nommé (tableau du §3.2). Restent à la livraison : les e2e, non rejoués depuis la reprise 2, et la suite complète.
- **Tranche prête (finition 3 ; plan d'essais refait par la reprise 2)** (§3.5) : **CF-V, partie code** (attribut de vérification et
  libellé qualifié, `src/core/connectors/catalog.ts` et un essai nouveau) ; chaque cas V-1 à V-5 et chaque contrôle de
  `verificationComplete` a son défaut nommé (D1 à D23), joué rouge par la sonde `sonde-cfv` sur un prototype minimal hors du dépôt
  (§3.3) ; le libellé « vérifié » des connecteurs est à CF (`UC39.libelle-verifie`, issue (a) « libellé seul » du point 19 ; ligne
  ajoutée au registre par `c08a1ac9`, retenue de CF-V levée par `e6403753`) ; `TECH.etats-integration` (`status.ts`, `PROVIDER_STATUSES`) reste à AP, non touchée ; `ProvidersPage.tsx`
  n'en est plus. L'exécution hébergée de chaque connecteur attend l'accord du propriétaire, règle déjà décidée. Pas prêtes : CF-G
  (contrat de la grille) ; CF-T et CF-R (après CF1a) ; CF-S, CF3, CF3b, CF-F, CF7 (après CF-T) ; CF-WK (mécanisme à choisir par K) ;
  CF-W ; CF8 (T0n, T0r de `sync-documents`) ; CF-RC (après CF8 et CF-G, et la confirmation de la lecture de REV-IA-1) ; CF1b, CF2,
  CF4 (O-1, CF-T ; CF1b aussi après CF-G) ; CF5,
  CF5b, CF6 ; CF-IA (T0, T3, T4, T6 des assistants) ; CF-XC (X4).
- **Revue du propriétaire du 2026-10-20** [D, §1.1 et §4 ; conséquences [P] aux §2.11, §2.16, §2.18, §2.21, §2.24 et §3] :
  - **REV-DR-11** (ligne « Importer et connecteurs », règle par domaine) remplace, pour les connecteurs, **UC08-RO-IMPORT** et
    **SEC-3** ; avec REV-DR-9 (« la grille fait foi partout ») il n'y a plus de lecture seule à part : un compte qui a « Modifier » sur la
    ligne met à jour, par un connecteur, ce que sa grille lui permet de modifier, et qu'il voit (REV-DR-8 : voir est une condition, pas
    un droit ; REV-DR-9 : « chacun modifie ce que sa grille marque « Modifier » » ; REV-DR-10 : avec « seulement ce qui le concerne »,
    ses éléments, sans créer ni supprimer), et **ne crée rien dans un domaine qu'il ne voit pas en entier**. Aujourd'hui un connecteur crée ces
    objets (constat de la relecture 4, témoins T2 et T3 ; chemin d'avant CF1a) : tranche nouvelle **CF-G**, précondition de CF1b ;
  - **REV-DR-12 (f)** et **REV-IA-5 (b)** : relier un projet à un fichier du PC relève de « Importer et connecteurs » (Administrateur
    et Responsable de projet par défaut) ; toute connexion à un serveur ou à un outil en ligne (adresse, mot de passe, sens,
    application automatique, messagerie) relève de « Régler les connexions », réservée à l'administrateur (CF-G) ; pour la messagerie,
    la fiche y range le réglage des comptes (`mailCreate`, `mailArchive`, `mailSetSecret`, `mailTest`) ; l'usage (lire une boîte, en
    tirer une proposition, envoyer, lire les comptes et les traces d'envoi) n'est rangé par aucun texte (§5, point 54, [O]) ;
  - **REV-IA-1** (« laissé le choix ») : selon la lecture de la coordination, **encore à confirmer par le propriétaire**
    (`PLAN_REPRISE_2026-10-20.md`, §(e), point 2 ; la coordination tient cette confirmation), réglages des connexions une fois pour
    l'équipe ou PC par PC, au choix de l'administrateur, secrets dans le coffre de chaque PC ; secret saisi par l'administrateur selon
    l'exemple acté de REV-IA-5 (b) (« seul Marc saisit le mot de passe du serveur Nextcloud ») : tranche nouvelle **CF-RC**, après CF8,
    CF-G et cette confirmation ; la fiche SD non intégrée range autrement le secret du connecteur de coédition (au point), point de
    coordination (§5, point 55) ;
  - **REV-EQ-1** : coédition par connecteur seulement, aucun serveur fourni ; la fonction reste à SD (§2.24).
  - Dépend d'autres domaines : contrat de la grille (COORD) et sa construction (UC08) ; règle par domaine commune avec l'import (SEC) ;
    serveur commun qui vérifie (SD, REV-DR-7) ; mécanisme commun des réglages d'équipe pour l'IA, les connexions et les extensions
    (COORD, avec AP et SEC).
- **Défauts de la dernière relecture v12** (six mineurs, §8.9) : barrière marquée d'une seule façon et préalables de CF0 repris dans
  sa ligne (fait par les finitions de CF0, relu) ; numéros de ligne relus à `bedbb95e` ; « un seul `GET` » corrigé partout ; essai
  négatif « autre projet » de CF-E1b **livré** (`connectors-acces-realignement.test.ts:362`) et prouvé rouge contre deux crochets fautifs
  (sonde v13) ; couplage d'essais avec T1c de `sync-documents` écrit ; limite de la règle d'origine de l'écriture REST écrite (§2.17, §6).
- **Relectures de la v13** : tour 1, v13 approuvée, six mineurs traités par la finition 1 (§8.10 : CF-V rendue à M, essais de CF1a
  rendus capables d'échouer, un seul mécanisme des descripteurs) ; tour 2, finition 1 refusée pour un essai incapable d'échouer (R-5),
  cinq mineurs traités par la finition 2 (§8.11 : borne de chaque échange observée ; critère « Terminé » resserré ; e2e R-12 et
  `vi.mock` de R-11 d ; changement des outils communs écrit ; valeurs « . » et « .. » ; racine REST terminée par « / »).
- **Demande O-10 des assistants appliquée** (§2.22, §2.24, §3.1, §3.3, §5 point 24) : CF-IA ajoute une tâche et un genre à `ask.ts` et
  `consent.ts`, emploie le stockage des réponses de T6, sans second stockage, et s'intègre après T0, T3, T4 et T6.
- **État réel** [V] : messagerie, agendas et fichiers ont un connecteur réseau, testé sur serveur simulé seulement. Gestion de
  projet : fichier seulement. Connaissance et Développement : rien. Contacts (CardDAV, LDAP) : rien. Pas d'OAuth. Pas de
  pagination. Aucune écriture vers un outil par API. Aucune extension ne peut apporter un connecteur. Depuis CF0, le contrat admet
  les cinq genres de source ; aucun n'est utilisable.
- **Fichier d'échange partagé : quatre chemins d'écrasement constatés à `e7c7ed4d`** [V, annexes H à K] (deux postes d'une équipe ou
  deux espaces peuvent relier le même fichier ; un même espace, non, `service.ts:689-696` à `bedbb95e`) :
  1. après un réalignement, une ligne au lien orphelin rapprochée de l'objet d'un autre compte (H1, C) ;
  2. sans réalignement, une ligne écrite ailleurs dont la référence désigne ici un autre objet le réécrivait (P, Q, E6) ;
  3. une ligne écrite ailleurs dont la référence est inconnue ici était créée et sa référence réécrite (U6, EU6, X7) ;
  4. première synchronisation d'un poste sur un fichier déjà écrit ailleurs : règle de l'import, à la confirmation (PP6, I7).
  **Avec CF-E1a et CF-E1b intégrées** : 1 à 3 fermés dans les essais (`connectors-lien-orphelin`, `connectors-references-uniques`,
  `connectors-acces-realignement` au rôle « collab »), sauf, sous confirmation, entre méthodes sans préfixe commun (X7m cas 1, témoin de
  limite) ; 4 reste une limite écrite (§5, point 11).
- **Mode équipe** [V] : écritures locales, perdues au réalignement ; même objet sous deux références selon le poste (X) ; comptes
  de messagerie et propositions jamais envoyés au point (H3). **D-CF-6 = B [D]** : CF8 les réplique avant la sortie ; d'ici là,
  « limite affichée et rapprochement sûr (CF-E0, CF-E1a, CF-E1b) » : **les trois sont intégrées**.
- **Règle d'usage** (intégrée avec CF0, §2.18) : équivalence écrite sur `spreadsheet.direction` seul, par comparaison exacte des
  valeurs traitées (aucune en CF0 ; `incoming` avec CF1a ; `both` avec CF-W) ; `calendar.direction` (agenda) hors de la règle 2.
- **Règle des messages face au filtre d'accès** (R9, intégrée avec CF-E1a et CF-E0) : un message de synchronisation ne cite ni numéro
  de ligne, ni auteur, ni état d'objet, ni identifiant distant ; un message de ligne ne nomme que l'objet de son `itemId` ; toute
  liste de lignes est calculée par l'écran à partir des lignes rendues. Elle vaut pour CF1a et CF-W (§2.11, §2.21).
- **Minimum qui couvre les six familles de R-26** (niveau « vérifié » de D-CF-1 A et Q-CF-B) : CF-E0, CF-E1a, CF0 et CF-C (faites),
  CF1a, CF-T, **CF-G** (précondition de CF1b, finition 3), CF1b, CF4, CF-V, soit **10,9 à 16,4 unités** [H] (10,3 à 15,4 sans CF-G,
  total de la v13), dont 3,2 à 4,7 déjà faites. **Ce n'est pas le minimum de sortie.**
- **Minimum de sortie (finition 3) : 33,2 à 51,9 unités [H]** (§7), dont 3,4 à 5,1 faites (CF-E1a, CF-E0, CF0, CF-E1b, CF-C) : **reste
  29,8 à 46,8**. Il ajoute au minimum de la v13 (31,6 à 49,1) CF-G (0,6 à 1,0) et CF-RC (1,0 à 1,8) ; CF-RC n'y entre que si le
  propriétaire confirme la lecture de REV-IA-1 et que la coordination la retient au plan des chantiers : sans elle, 32,2 à 50,1. Il
  comprend, en plus des six familles, ce que les textes confirmés rendent obligatoire à la sortie : CF-E1b et CF8 (D-CF-6) ;
  CF3 et CF3b en lecture (D-CF-7, Q-CF-A) ; CF-S, CF-D, CF-F, CF-X et CF-IA (D-CF-10, D-CF-11, Q-CF-C) ; CF-W, CF-WK, CF-W2 et deux
  sous-lots d'écriture, tickets et CardDAV (D-CF-5, Q-CF-D) ; CF5, CF5b et la première ressource de CF6 pour Microsoft et pour Google
  (D-CF-4, Q-CF-E). Écart avec la v12 : CF1a passe de 2,8–3,9 à 2,9–4,1 (choix générique des sources dans `ConnectionForm.tsx`, §3.2).
- **Points ouverts** (§5) : coordination et technique seulement, dont O-1 de CF-C (pages primaires), le mécanisme de CF-WK (K), OAuth
  sur CalDAV pour Google (point 50), la forme d'en-tête de Trello (point 51), les zones des sessions AP et SEC pour des tranches futures
  (point 53), les textes qui disent encore « un test simulé ne suffit pas » (point 17), les documents de la coordination laissés par
  CF-E1a et CF-E0 (points 12 et 14) et, nés de la revue du 2026-10-20, les points 54 à 57 (grille, réglages d'équipe, essai du lecteur
  partiel, méthode des essais). **Fermés en finition 3** : le transfert au registre de la zone de M à CF (point 52, fait par la
  coordination le 2026-10-20, CH-105 ; section « Fichiers attribués » renommée) et le libellé « vérifié » (point 19, issue (a)
  inscrite : `UC39.libelle-verifie` à CF, `TECH.etats-integration` à AP).

---

## 1. État réel vérifié

### 1.1 Textes en vigueur, mot pour mot, et ce qui n'en est pas

**Arbitrages du propriétaire du 18 octobre 2026** [D] (`docs/DECISIONS.md`, section « Arbitrages du propriétaire — 18 octobre
2026 (fiches de conception du 2026-10-17) », « Réponses données dans la conversation, question par question »). Réponses
définitives, citées mot pour mot ; les décisions D-CF-9 (« sans objet ») et celles des autres fiches ne sont reprises que pour leur
effet sur les connecteurs :

| Code | Décision du propriétaire, mot pour mot (`docs/DECISIONS.md`) | Effet sur la fiche |
|---|---|---|
| D-CF-1 | A : pour la sortie, un connecteur est « vérifié » après un essai contre un serveur simulé, dans l'application assemblée, avec la recette Windows (le propriétaire assouplit ici, pour les connecteurs, la règle « un test simulé ne suffit pas » de `DELIVERY_PLAN.md`). D-CF-9 est sans objet. | Critère de « vérifié » pour un connecteur ; CF9 supprimée ; CF-V (§2.23) ; quelle recette Windows : Q-CF-B, tranchée le 19 octobre (ci-dessous). |
| D-CF-2, D-CF-3 | Livrer d'abord les connecteurs des outils les plus utilisés (choix laissé à la coordination, sur des données d'usage publiques), et permettre d'en ajouter facilement de spécifiques (D-CF-10). | CF-C (choix de coordination sur données publiques), **intégrée** (`da565878`, provisoire jusqu'à O-1) ; CF1b, CF2, CF4 après O-1 ; ajout facile : CF-S, CF-D, CF-X. |
| D-CF-4 | B : chaque organisation enregistre sa propre application OAuth et saisit son identifiant ; aucun coût pour le propriétaire ; conception compatible avec un identifiant fourni plus tard. | CF5, CF5b, CF6 ne sont plus bloquées ; saisie de l'identifiant par l'organisation (§2.7) ; l'option « C. Pas d'OAuth pour la sortie » n'est pas retenue : CF5 au minimum de sortie ; CF5b et CF6 : Q-CF-E, tranchée le 19 octobre (a). |
| D-CF-5 | Sens choisi par connexion par l'administrateur : lecture seule par défaut pour les tickets et les contacts, deux sens activables ; publication seule vers le wiki. | CF-W : sens par connexion (§2.21) ; CF4 en publication seule ; LDAP : Q-CF-A, tranchée le 19 octobre (lecture seule en v1) ; création chez l'outil : Q-CF-D, tranchée le 19 octobre (a). |
| D-CF-6 | B : avant la sortie, les écritures des connecteurs sont répliquées par le point comme les autres données ; d'ici là, limite affichée et rapprochement sûr (CF-E0, CF-E1a, CF-E1b). | CF8 confirmée avant la sortie ; CF-E0, CF-E1a et CF-E1b **intégrées** (`ef745ae6`, `dfbe8fc1`, `43d0b2ad`). |
| D-CF-7 | CardDAV et LDAP (annuaire d'entreprise, Active Directory) dès la sortie. | CF3 (CardDAV) et CF3b (LDAP), dès la sortie. |
| D-CF-8 | B : publication vers le wiki page par page, trace exacte, reprise sans doublon. | CF4 : page par page, trace exacte, reprise sans doublon (§2.9). |
| D-CF-10 | Project OS crée un connecteur à partir du nom de l'outil ou d'un lien : détection automatique sans IA (standards OpenAPI, CardDAV, WebDAV, RSS et catalogue d'outils connus), puis assistant IA facultatif pour un outil inconnu ; l'administrateur valide toujours avant usage. Les connecteurs à code passent par les extensions quand leur isolement Windows (X4) est validé. | CF-S, CF-D, CF-F, CF-IA ; CF-XC non prête (X4) (§2.22) ; présence à la sortie : Q-CF-C, tranchée le 19 octobre (a). |
| D-CF-11 | A et B : un connecteur apporté par une extension est rejoué contre son profil simulé à l'installation, affiché avec son origine, puis « conçu » jusqu'à un test de connexion réussi et tracé. | CF-X : profil rejoué, origine affichée, « conçu » jusqu'à l'essai de connexion (§2.12). |
| D-CF-12 | B2, portée S1 : pour les nouvelles sources entrantes, la trace ne garde pas les valeurs reçues et la base des liens les garde en empreinte ; aucune source entrante activable avant cette règle. | CF-T obligatoire avant toute source entrante activable (§2.20). |
| D-SD-7 | Le choix est laissé à l'administrateur de l'équipe entre la présence en direct (« Marie modifie ce document », versions parallèles signalées) et la coédition en direct par un connecteur facultatif (Microsoft 365, ONLYOFFICE ou Collabora), après évaluation des licences et du coût ; sans ce service, la présence en direct s'applique. | Un connecteur de coédition est une entrée de catalogue ; la fonction appartient à `sync-documents` (§2.24). Finition 3 : REV-EQ-1 (ci-dessous) confirme qu'aucun serveur de coédition n'est fourni, seulement le connecteur. |
| D-SD-9 | A : le travail jamais accepté par le point (accès au projet perdu, écriture refusée) est gardé dans un dossier de récupération propre au poste, présenté à la personne, exportable et effaçable par elle ; rien n'est retiré sans son choix. | CF8 : les opérations refusées vont au dossier de récupération (§2.11, point 12). |
| D-SD-11 | A : le fichier d'origine d'un import reste sur le poste qui importe ; seules les lignes importées et validées voyagent. | Par analogie, le fichier d'échange reste sur le poste (§2.11, CF8 point 13). |
| D3 (assistants) | Les données envoyées à l'IA sont choisies par l'administrateur ; par défaut, le minimum (références, titres, états, phase, dates), textes longs, personnes et montants seulement s'ils sont cochés. | CF-IA : données choisies par l'administrateur, minimum par défaut (§2.22). |
| D4 (assistants) | A : les réponses sont gardées sur le poste, visibles et effaçables par leur seul auteur, et figurent dans les sauvegardes. | CF-IA : réponses gardées sur le poste, visibles et effaçables par leur seul auteur. |
| D6 (assistants) | A : une case d'accord par assistant, aucune cochée d'avance ; un assistant ou une donnée ajoutés demandent un nouvel accord. | CF-IA : une case d'accord propre à l'assistant de création. |
| D7 (assistants) | Le droit d'interroger un assistant reste un droit attribuable dans les rôles ; le groupe « fournisseurs » est renommé à l'écran en un nom plus parlant, par exemple « Utilisation de l'IA ». | CF-IA : droit dans le groupe affiché « Utilisation de l'IA ». |
| D8 (assistants) | A : la justification d'une proposition est gardée avec la réponse, visible de son seul auteur ; la proposition porte une mention fixe. | CF-IA : justification gardée avec la réponse, mention fixe. |
| D-UC08-2 | Un compte qui ne lit qu'une partie d'un projet est en lecture seule partout, imposée par le noyau, sauf sur les actions où il est désigné (accès selon D-UC08-ACC). *Remplacée par REV-DR-9 (2026-10-20) : la grille fait foi partout, plus de lecture seule imposée à part.* | Les écritures d'un connecteur restent soumises au noyau objet par objet (§2.24) ; **remplacée par REV-DR-9** (finition 3 ; ci-dessous, 20 octobre). |

Ces arbitrages remplacent les « questions ouvertes » et les « [O] » de la v7 qui les concernaient. Ce qu'ils ne disent pas reste
ouvert (§5).

**Arbitrages du propriétaire du 19 octobre 2026** [D] (`docs/DECISIONS.md:148-169`, section « Arbitrages du propriétaire — 19
octobre 2026 (questions nées de la révision des fiches) », « Réponses données dans la conversation
(`docs/conception/propositions-2026-10-17/DECISIONS_A_PRENDRE.md` §7) »). Réponses définitives, citées mot pour mot ; elles
remplacent les cinq questions de précision de la v11 (texte des questions : `DECISIONS_A_PRENDRE.md:825-871`). Les décisions
des autres fiches ne sont reprises que pour leur effet sur les connecteurs :

| Code | Décision du propriétaire, mot pour mot (`docs/DECISIONS.md`) | Effet sur la fiche |
|---|---|---|
| Q-CF-A | L'annuaire d'entreprise (LDAP, Active Directory) est en lecture seule en v1. | CF3b en lecture seule ; `ldap` refuse `both` (`capabilities.writes` faux) ; aucune tranche d'écriture LDAP en v1 (§2.10, §2.21). |
| Q-CF-B | La recette Windows de D-CF-1 est la recette hébergée (GitHub Actions) ; la recette humaine sur Windows 11 seulement pour un connecteur qui ouvre des fichiers Office. | CF-V : critère d'une exécution fixé (recette hébergée, application installée) ; recette humaine en plus pour les connecteurs dont le format d'échange est un fichier Office (§2.23). |
| Q-CF-C | (a) : à la sortie, détection et catalogue, fichiers de réglages, extensions et assistant IA facultatif pour créer un connecteur. | Option (a) de la question : CF-S, CF-D, CF-F, CF-X et CF-IA au minimum de sortie (§2.12, §2.22, §7). |
| Q-CF-D | (a) : « deux sens » comprend la création chez l'outil et la mise à jour, avec protection contre les doublons. | CF-W2 au minimum de sortie, après CF-W (CF-C intégrée, v13) ; protection contre les doublons : intention au journal, identifiant lu, lien rangé dans la même transaction, recherche `findBy`, jamais de second envoi silencieux (§2.21). |
| Q-CF-E | (a) : OAuth des outils web, messagerie par OAuth, Microsoft 365 et Google (première ressource par fournisseur) à la sortie. | CF5, CF5b et la première ressource de CF6 par fournisseur au minimum de sortie (§2.7, §3.3, §7). |
| Q-PART | (a) : seuls les comptes de portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire un projet ») sont en lecture seule selon D-UC08-2 ; les autres gardent ce que leur rôle permet. *Remplacée par REV-DR-9 (2026-10-20).* | Précisait D-UC08-2 (§2.24) : les écritures d'un connecteur restent décidées objet par objet par le noyau ; **remplacée par REV-DR-9** (finition 3 ; ci-dessous, 20 octobre). |

La phrase « fichiers de réglages » de Q-CF-C est lue [P] comme les descripteurs saisis ou rangés par l'administrateur (CF-S), qui sont
des fichiers de réglages sans code ; elle répond à l'option (a), qui listait CF-S, CF-D, CF-F, CF-X et CF-IA (`DECISIONS_A_PRENDRE.md:853-861`).

**Arbitrages du propriétaire du 20 octobre 2026** [D] (finition 3). Deux sources : la section « Connecteurs (session `CF`…) » de
`docs/DECISIONS.md` (réponse donnée à la session CF), et la section « Revue complète du propriétaire (2026-10-20) » de
`docs/DECISIONS.md`, qui renvoie au journal de la revue (`docs/revue/REVUE_2026-10-20.md`, « Chaque réponse est recopiée mot pour
mot »), aux préparations (`docs/revue/domaine-F-2026-10-20.md` pour ce domaine) et au plan de reprise
(`docs/revue/PLAN_REPRISE_2026-10-20.md`, validé par le propriétaire le 2026-10-23 selon `eb3b7ab0`). En-tête de cette section : « Ces
décisions priment sur les fiches de domaine en pause ». Textes recopiés par script (`…/scratchpad/cf1a/fiche-scripts/extraire.py`) :
les colonnes « Question » et « Réponse » viennent de `REVUE_2026-10-20.md`, la colonne « Réponse courte et lecture » de
`docs/DECISIONS.md` (la lecture est celle de la coordination, pas un texte du propriétaire). Dans cette colonne, le point qui suit la
réponse courte (« Réponse courte : X. Lecture : Y. ») est de mise en page : `DECISIONS.md` range X et Y dans deux colonnes, sans ce
point (relecture de la finition 3, information I1). REV-DR-10 est ajoutée par la reprise 2.

| Code | Date | Décision du propriétaire, mot pour mot (`docs/DECISIONS.md`, section « Connecteurs ») | Effet sur la fiche |
|---|---|---|---|
| Q-CF-F | 2026-10-20 | Question : suite de CF1a après trois tours de relecture de la fiche (plan d'essais refusé deux fois). Réponse du propriétaire, mot pour mot : « Construire, corriger en route (Recommandé) » — option décrite : « Je construis CF1a et je corrige ces quatre essais et le défaut du quota pendant la construction. La relecture hostile du code vérifie que chaque essai échoue bien quand on injecte son défaut. Rien n'est livré à la coordination sans cette preuve. » | CF1a construite en corrigeant ses essais en route ; livraison seulement avec la preuve que chaque essai échoue avec son défaut nommé (§3.2, tableau des essais ; « Livraisons à intégrer ») ; relecture 4 approuvée le 2026-10-23. |

| Code | Question (`REVUE_2026-10-20.md`) | Réponse du propriétaire, mot pour mot (`REVUE_2026-10-20.md`) | Réponse courte et lecture de la coordination (`docs/DECISIONS.md`) | Effet sur la fiche |
|---|---|---|---|---|
| REV-DR-8 | « Pour modifier, il faut voir » vaut-il partout : grille, mode personnalisation, serveur commun, génération de documents, envoi à l'IA ? | « Oui, partout (Recommandé) » | Réponse courte : « Pour modifier, il faut voir », partout. Lecture : Grille, personnalisation, serveur, génération de documents, envoi à l'IA. | Voir est une **condition** pour modifier, pas un droit (reprise 2) : un connecteur ne modifie un objet que si le compte le voit **et** que sa grille lui permet de le modifier (REV-DR-9, REV-DR-10). Les écritures dans Project OS passent déjà par les services du noyau objet par objet (`authorizeServiceWrite`) : un compte n'écrit pas par un connecteur ce qu'il ne pourrait pas écrire à la main ; les lectures suivent le filtre d'accès (règle R9) ; vaut aussi pour l'écriture vers l'outil (CF-W, CF-W2 : un objet que le compte ne voit pas n'est ni lu ni envoyé) (§2.16, §2.21). |
| REV-DR-9 | Avec la grille, garde-t-on une règle « lecture seule » à part pour celui qui ne voit qu'une partie du projet ? | « La grille fait foi partout (Recommandé) » : chacun modifie ce que sa grille marque « Modifier », depuis son propre PC, et le serveur vérifie ; en v1, l'IA ne travaille pas sur une copie partielle ; coût à chiffrer | Réponse courte : La grille fait foi partout. Lecture : Plus de lecture seule à part ; v1 : pas d'IA sur une copie partielle ; coût à chiffrer. | Plus de règle « lecture seule » à part pour qui ne voit qu'une partie d'un projet : D-UC08-2, Q-PART et UC08-RO-IMPORT sont remplacées ; ce que permet un connecteur suit la ligne « Importer et connecteurs » de la grille (REV-DR-11) et, objet par objet, ce que la grille du compte marque « Modifier » ; le serveur commun vérifie (REV-DR-7, SD) (§2.16, §2.24). |
| REV-DR-10 | La case « seulement ce qui le concerne » : que couvre-t-elle, et que permet « Modifier » avec elle ? | « Ses éléments, réunions, documents liés (Recommandé) » : faire avancer (champs, état, nouvelle version d'un document lié) sans créer ni supprimer | Réponse courte : « Seulement ce qui le concerne » = ses éléments, réunions, documents liés. Lecture : Faire avancer sans créer ni supprimer. | Citée pour sa limite (reprise 2 ; relecture de la finition 3, défaut 2) : avec « Modifier » et la case « seulement ce qui le concerne », un compte fait avancer ses éléments, réunions et documents liés **sans créer ni supprimer**. Pour les connecteurs [P] : un tel compte ne met à jour par un connecteur que ses éléments et n'y crée rien ; il voit plus qu'il ne peut modifier, si bien que « voir » ne suffit jamais à écrire (REV-DR-8). Les écritures d'un connecteur restent jugées objet par objet par le noyau (`authorizeServiceWrite`), qui appliquera la grille (contrat de la coordination, construction par UC08) (§2.16, CF-G). |
| REV-DR-11 | Importer un fichier et lancer un connecteur : comment la grille le règle-t-elle ? | « Ligne à part, règle par domaine (Recommandé) » : ligne « Importer et connecteurs », fermée par défaut sauf Administrateur et Responsable de projet ; ne crée rien dans un domaine qu'on ne voit pas en entier | Réponse courte : Ligne « Importer et connecteurs », règle par domaine. Lecture : Fermée par défaut sauf Administrateur et Responsable ; rien créé dans un domaine qu'on ne voit pas en entier. | **Remplace, pour les connecteurs, UC08-RO-IMPORT et SEC-3.** Ligne « Importer et connecteurs » de la grille (contrat de la coordination) : relier un projet à un fichier du PC, analyser, appliquer et lancer une synchronisation ; « Modifier » par défaut pour l'Administrateur et le Responsable de projet, fermée pour les autres modèles. **Aucune création par un connecteur dans un domaine que le compte ne voit pas en entier** : règle absente des connecteurs aujourd'hui (relecture 4, témoins T2 et T3) ; tranche nouvelle CF-G, **précondition de CF1b** (§2.16, §2.18, §3.1, §3.5). |
| REV-DR-12 (f) | Abandon des trois modes et de la demande d'accès (a) ; message clair sur le PC d'un collègue (b) ; CDC partiel reporté (c) ; brouillon du compte rendu lisible de qui voit les réunions (d) ; invité réunion par réunion (e) ; connexions = ligne réservée à l'administrateur (f) ; assistant Administration hors grille et rôles en v1 (g) ; pas de droits par champ (h) | « Tout acter tel quel (Recommandé) » | Réponse courte : Bloc a à h acté. Lecture : (a) trois modes et demande d'accès abandonnés ; (b) message clair sur le PC d'un collègue ; (c) CDC partiel reporté ; (d) brouillon du compte rendu lisible de qui voit les réunions ; (e) invité réunion par réunion ; (f) connexions réservées à l'administrateur ; (g) assistant Administration hors grille en v1 ; (h) pas de droits par champ. | Point (f) : régler une connexion à un serveur ou à un outil en ligne relève de la ligne « Régler les connexions », réservée à l'administrateur. Liste du texte acté (REV-IA-5 (b), point b de la préparation) : « adresse, mot de passe, sens, application automatique, messagerie ». La fiche y range aussi [P] l'identifiant, le descripteur et ses valeurs, OAuth, la validation d'un connecteur créé ou apporté et le choix du réglage d'équipe ; elle lit [P] « messagerie » comme le **réglage** des comptes de messagerie (`mailCreate`, `mailArchive`, `mailSetSecret`, `mailTest`), pas leur usage (lire une boîte, proposer, envoyer, lire les comptes et les traces), que nul texte ne range (§2.16 ; §5, point 54, [O]). Aujourd'hui, `connectors.create` et `connectors.update` d'une connexion réseau sont des écritures ouvertes au Responsable de projet (`src/core/access/catalog.ts:382-383`) : CF-G les range sous cette ligne (§2.16, §2.21). Les autres points du bloc ne touchent pas cette fiche. |
| REV-IA-1 | En équipe, Marc règle-t-il l'IA, les connexions et les extensions une fois pour toute l'équipe ou PC par PC ? | « laissé le choix » | Réponse courte : Laisser le choix. Lecture : Réglage commun à l'équipe ou PC par PC, au choix de l'administrateur ; secrets dans le coffre de chaque PC. | Lecture de la coordination dans `REVUE_2026-10-20.md` : « REV-IA-1 : les deux modes, au choix de l'administrateur (réglage commun à l'équipe, ou PC par PC) ; les clés et mots de passe restent dans le coffre de chaque PC. » Cette lecture est **encore à confirmer par le propriétaire** : `PLAN_REPRISE_2026-10-20.md`, §(e), point 2, lui demande de « Confirmer les lectures de la coordination « à confirmer en fin de revue » (REV-DR-1 à 4, REV-EQ, REV-IA-1, REV-PI-4) » ; `eb3b7ab0` (« plan de reprise validé ») ne mentionne pas cette confirmation et aucune trace n'en est trouvée (`git grep`, reprise 2). La coordination la tient ; ce n'est pas une question de la session CF. Pour les connecteurs, **si la lecture est confirmée** [P] : les réglages d'une connexion à un serveur valent une fois pour l'équipe ou PC par PC, au choix de l'administrateur ; secret dans le coffre de chaque PC, saisi par l'administrateur (exemple acté de REV-IA-5 (b) : « seul Marc saisit le mot de passe du serveur Nextcloud ») ; une connexion à un fichier du PC reste propre au PC (§2.11, point 13). Divergence avec la fiche SD non intégrée pour le connecteur de coédition (secret rangé au point) : §5, point 55. Aujourd'hui : PC par PC (`stationTables`, `connectors/index.ts:35-39`), comptes de messagerie du projet avec mot de passe par PC. Tranche nouvelle CF-RC, après CF8, CF-G et la confirmation de la lecture (§2.11, point 16 ; §3.1). |
| REV-IA-5 (b) | Extensions à code désactivées sous Windows et macOS (a) ; fichier du PC = ligne Import, connexion serveur ou assistant = ligne administrateur (b) ; « Utilisation de l'IA » ouverte par défaut à Admin et Responsable (c) ; aucun prix estimé (d) | « Tout acter (Recommandé) » | Réponse courte : Bloc a à d acté. Lecture : Extensions à code désactivées sous Windows et macOS ; fichier = ligne Import, connexion = ligne administrateur ; « Utilisation de l'IA » ouverte à Admin et Responsable ; aucun prix estimé. | Point (b). Texte du point b dans la préparation de la coordination (`docs/revue/domaine-F-2026-10-20.md`, §5, « Points à acter », proposé « tout acter tel quel ») [C] : « Relier un projet à un fichier de son PC (tableur, agenda) relève de la ligne « Importer et connecteurs » (Administrateur et Responsable de projet par défaut, REV-DR-11). Régler une connexion à un serveur, à un outil en ligne ou à un assistant (adresse, mot de passe, sens, application automatique, messagerie) relève de « Régler les connexions », réservée à l'Administrateur (REV-DR-12 f). Exemple : Léa relie Travaux à son tableau de suivi et choisit qui fait foi pour chaque colonne ; seul Marc saisit le mot de passe du serveur Nextcloud. » Pour les connecteurs : même partage que REV-DR-12 (f) ; la contradiction 4 de la préparation (Léa crée une connexion à un tableur et choisit qui fait foi) est levée : c'est un fichier du PC (§2.16, §2.21). Les points (a), (c) et (d) ne touchent cette fiche que par CF-X (extensions à code désactivées sous Windows et macOS : CF-XC reste non prête) et CF-IA (ligne « Utilisation de l'IA »). |
| REV-EQ-1 | Contradiction : coédition « Les deux, au choix de l'admin » (19 octobre) contre Q-SD-22 « aucun serveur fourni, seulement un connecteur » (session SD, 20 octobre) | « on fourni uniquement le connecteur pas de serveur c'est sa la nouvelle direction » | Réponse courte : Connecteur seulement, aucun serveur de coédition fourni. Lecture : Q-SD-22 et Q-SD-23 confirmées ; Q-SD-17 (serveur fourni) et Q-SD-18 à 21 sans objet. | Effet écrit dans `REVUE_2026-10-20.md` : « Q-SD-22 (et Q-SD-23 : solutions présentées, connecteur prêt par solution, procédure pour trouver les données) remplacent la réponse « Les deux, au choix de l'admin » et le serveur de coédition fourni dans l'installateur. Aucun serveur de coédition n'est livré ; seul un connecteur vers le serveur de l'organisation est fourni. » Pour cette fiche : un connecteur de coédition reste une entrée de catalogue (cadre, état, règle d'usage) ; la fonction est celle de SD (`sd-T13`, `sd-T13m`) ; ses réglages sont saisis par l'administrateur (REV-DR-12 (f) ; « l'utilisateur » de Q-SD-23 est l'administrateur, lecture de `domaine-F-2026-10-20.md`, thème E) ; l'endroit où est rangé son secret (coffre de chaque PC ou point) diverge entre cette fiche et la fiche SD non intégrée (§5, point 55) (§2.24). |

REV-DR-8, REV-DR-9 et REV-DR-10 sont citées parce qu'elles règlent les écritures d'un connecteur ; les cinq décisions que la
coordination a transmises à la session CF (`PLAN_REPRISE_2026-10-20.md`, §c : « REV-DR-11 et UC08-RO-IMPORT côté connecteurs, REV-IA-5
(b), REV-DR-12 (f) » ; REV-IA-1 et REV-EQ-1 par la préparation du domaine F) sont REV-DR-11, REV-DR-12 (f), REV-IA-1, REV-IA-5 (b) et
REV-EQ-1. La fiche emploie aussi, pour leur seul effet et sans les recopier ici (reprise 2 ; relecture de la finition 3, défaut 2) :
REV-DR-7 (serveur commun qui vérifie, SD) ; REV-RE-1 (acceptation d'une proposition née d'un message, §2.16) ; REV-IA-5 (a) et (c)
(ligne REV-IA-5 ci-dessus : CF-XC, CF-IA) ; REV-PI-5 (b), REV-ST-3 (b) et REV-DO-3 (e) (boutons absents pour qui ne peut pas écrire,
§2.24). Les autres décisions de la revue ne touchent cette fiche que par la grille elle-même (REV-DR-1 à REV-DR-4).

**Décisions antérieures remplacées pour les connecteurs** [D, `docs/DECISIONS.md`, texte et mention en italique mot pour mot] :

| Code | Décision, mot pour mot (`docs/DECISIONS.md`) | Ce qui la remplace pour les connecteurs |
|---|---|---|
| UC08-RO-IMPORT | Question : « Carla ne lit qu'une partie du projet « Travaux » : elle y est donc en lecture seule (décisions D-UC08-2 et Q-PART). Mais une autre session a fait décider (SEC-3) qu'un tel compte peut importer un fichier pour mettre à jour les éléments qu'il voit, et les connecteurs (par exemple une synchronisation avec un tableur) supposent qu'il peut les lancer. Pour Carla, qu'est-ce qui l'emporte ? » Réponse : « La lecture seule (Recommandé) » : sur ce projet, Carla ne peut ni importer un fichier ni lancer un connecteur ; la règle de SEC-3 reste vraie pour les autres comptes (à transmettre aux sessions SEC et CF par la coordination). *Remplacée par REV-DR-9 et REV-DR-11 (2026-10-20) : ligne « Importer et connecteurs ».* | REV-DR-11 avec REV-DR-9 : un compte qui ne voit qu'une partie du projet lance un connecteur si sa grille lui ouvre « Importer et connecteurs » (fermée par défaut sauf Administrateur et Responsable) ; il ne met à jour que ce que sa grille lui permet de modifier, et qu'il voit (REV-DR-8 à REV-DR-10), et ne crée rien dans un domaine qu'il ne voit pas en entier (CF-G). La consigne de la coordination « aucune tranche CF ne doit la contredire » (`pause-2026-10-20/REPRISE.md`, §6) se lit désormais : aucune tranche CF ne contredit REV-DR-11. |
| SEC-3 | Question (suite de SEC-1, après relecture) : une ligne sans référence porte le titre d'un objet caché au compte ; la refuser révèle l'objet, la créer fait un doublon. Option recommandée : « Pas de création par import » — pour un compte partiel, l'import ne fait que mettre à jour les objets qu'il voit ; toute ligne qui créerait un objet est refusée avec le même message ; il crée ses objets à l'écran, ou un compte qui voit tout fait l'import complet. Réponse du propriétaire, mot pour mot : « Pas de création par import (Recommandé) ». Confirme du même coup l'interprétation de SEC-1 (aucune création ni doublon pour un compte partiel). *Remplacée par REV-DR-11 (2026-10-20) : règle par domaine.* | REV-DR-11 : la règle « ne rien créer » vaut par domaine, pour l'import (SEC, « SEC-3/SEC-4 par domaine, après le contrat de la grille », `PLAN_REPRISE_2026-10-20.md` §d) comme pour les connecteurs (CF-G) ; une seule fonction de décision pour les deux [P] (§2.16). |
| D-UC08-2 | Un compte qui ne lit qu'une partie d'un projet est en lecture seule partout, imposée par le noyau, sauf sur les actions où il est désigné (accès selon D-UC08-ACC). *Remplacée par REV-DR-9 (2026-10-20) : la grille fait foi partout, plus de lecture seule imposée à part.* | REV-DR-9 (grille) ; les écritures d'un connecteur restent décidées objet par objet par le noyau, et CF-G ajoute la règle de création de REV-DR-11 (§2.24). |
| Q-PART | (a) : seuls les comptes de portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire un projet ») sont en lecture seule selon D-UC08-2 ; les autres gardent ce que leur rôle permet. *Remplacée par REV-DR-9 (2026-10-20).* | REV-DR-9 (grille) (§2.24). |

**Textes antérieurs du propriétaire** [D] :

| Réf. | Texte relayé du propriétaire | Source |
|---|---|---|
| R-18 | « R-18 : connecteurs par fichiers ET connexions à des outils ; demander priorités, comptes et données échangées, bâtir une architecture extensible. » | `docs/coordination/reponses/REP-20260927-2150-R-18.md:10` |
| R-26 | « R-26 CONFIRMÉ ET PRÉCISÉ : à « tous », le propriétaire précise « plateforme extensible et catalogue de connecteurs » couvrant toutes les familles d'outils, avec standards et modules ajoutables sans modifier le cœur. Dresser un catalogue initial concret (messagerie, agendas, fichiers, connaissance, gestion de projet, développement), à capacités explicites, avec import/export, synchronisation, conflits, authentification selon les APIs. Ajouter un nouvel outil doit rester possible. Comptes choisis dans l'application ; pas de credential nécessaire pour commencer la conception et les tests sur serveurs simulés. Un connecteur non testé n'est jamais affiché fonctionnel. » | `REP-20260928-0615-R-26.md:10` |
| R-30 | « R-30 CONFIRMÉ : « oui », cohérent avec la demande d'application finie : 42 cas d'usage vérifiés avant diffusion. Versions de travail pour recette permises. R-26 implique plateforme extensible + catalogue concret vérifié ; l'infinité des outils existants ne doit pas devenir un critère de sortie imprécis. » | `REP-20260928-0615-R-30.md:10` |
| Version diffusable | Le « oui » de R-30 répond à « Validez-vous la définition révisée de la version diffusable proposée dans `docs/DELIVERY_PLAN.md` ? » (`REP-…-R-30.md:4`). Cette définition : « les cas UC-01 à UC-42 vérifiés dans l'application assemblée selon la définition de « terminé » ci-dessus », dont « connecteurs vers des outils (R-18) » et « recette Windows réussie » | `docs/DELIVERY_PLAN.md:48-59` |
| Définition de « terminé » (renvoyée par la définition validée) | « Un cas d'usage est terminé seulement si un parcours utilisateur réel fonctionne dans l'application assemblée, persiste ses données, traite les erreurs principales et a été vérifié par un test ou une démonstration reproductible. Un écran, une maquette, une API isolée ou un test simulé ne suffisent pas. » | `docs/DELIVERY_PLAN.md:5` |
| D-12, D-13 | La version diffusée comprend les droits d'équipe et « un même espace depuis plusieurs ordinateurs » | `docs/DECISIONS.md:20-21` |
| R-14 | « Restaurer comme copie ; aucune purge automatique sans choix explicite » | `docs/coordination/REGISTRE_DECISIONS.md:180` |

**Registre des décisions** (résumé, pas un texte du propriétaire) : D-22 « Plateforme extensible et catalogue de
connecteurs couvrant toutes les familles d'outils ; aucun connecteur non testé affiché fonctionnel ; tests sur
serveurs simulés (R-26, 2026-09-28) » (`docs/DECISIONS.md:30`). Ce résumé ne dit pas non plus si ces tests suffisent
pour « vérifié ».

**Consignes du dépôt** (`CLAUDE.md`, sans auteur indiqué ; citées, pas rangées en [D]) :

- « Aucune dépendance obligatoire à un serveur, un cloud, un abonnement ou un modèle IA pour les fonctions
  essentielles. »
- « Exécute réellement les vérifications. Une maquette, un écran seul ou un test simulé ne clôt pas un cas d'usage. »
  (`CLAUDE.md:22`)
- **D-CF-1 [D] assouplit cette règle pour les connecteurs seulement** (essai contre un serveur simulé dans l'application assemblée, avec la recette Windows). `CLAUDE.md:22` et `DELIVERY_PLAN.md:5` disent encore la règle générale : à mettre à jour par la coordination (§5, point 17). Pour tout autre cas d'usage, la règle générale vaut.

**Choix ou textes de la coordination, pas du propriétaire** [C] :

- États `conçu` → `testé sur serveur simulé` → `vérifié sur un compte réel` : `docs/conception/FOURNISSEURS.md:104-105`,
  `REP-…-R-26.md:21`, sous « Recommandation ou choix technique réversible de la coordination (pas une décision du
  propriétaire) » ; code : `src/core/providers/status.ts:1-13` (`verified` : « seulement après une recette consignée
  avec le propriétaire »).
- « Un connecteur est un **module ajoutable** (fourni avec l'application ou par une extension exécutable […]) ; le cœur
  ne change pas pour en ajouter un » : `FOURNISSEURS.md:96-98`.
- « « vérifié » au sens de `docs/DELIVERY_PLAN.md` : parcours réel dans l'application assemblée, tests exécutés,
  recette Windows réussie » : `REP-…-R-30.md:17`, sous « Recommandation […] de la coordination ».
  `DELIVERY_PLAN.md:90-94` la répète. Cette paraphrase omet la phrase « un test simulé ne suffi[t] pas » de la l. 5.
- « les comptes réels, les déploiements payants et l'accès à des données réelles restent à traiter avec le
  propriétaire » : `REP-…-R-26.md:23`, même rubrique.
- Suivi : « WebDAV, CalDAV, IMAP/SMTP : intégrés, serveurs simulés seulement » ; « Reste : comptes réels »
  (`docs/STATUS.md:86`, ligne UC-39).
- `UC-39` : « ajout d'outil sans modifier le cœur » (`docs/USE_CASES.md:72`), reformulation de R-26.

**Règles à portée limitée** [V] : « Aucun coût supplémentaire autorisé sans arbitrage nouveau » appartient à
R-FONC004-WINDOWS (`docs/DECISIONS.md:81`), limité à la campagne Actions Windows de X4.

**Question du propriétaire déjà ouverte** [O] : la reprise unique d'une lecture coupée (WebDAV, CalDAV) attend un choix
A, B ou C (`docs/OPEN_QUESTIONS.md:111`). La source REST reprendra la même règle, quelle qu'elle soit (§2.6).

**Aucun texte sur les références en double** [V] : ni le propriétaire, ni le registre, ni les fiches J et M ne fixent
le traitement d'une référence portée par deux lignes (recherche `en double`, `doublon`, `par sa référence` dans
`docs/`). Le comportement actuel (« la première ligne l'emporte », `spreadsheet.ts:369-381`) n'est écrit nulle part. Le
changer est un choix technique de M, pas une décision métier.

**Textes sur le rapprochement par référence** (nouveau en v6) [V] :

- Commentaire du moteur, écrit par J (responsable reporté sur M) : « Première synchronisation : export des objets du
  type, ou rapprochement avec un fichier existant par `buildPlan` de l'import (référence puis titre) ; ensuite, une
  ligne n'est reconnue que par sa référence Project OS (colonne des identifiants), jamais par son titre. »
  (`spreadsheet.ts:16-18`).
- Fiche J : « rapprochement initial (première synchronisation, par référence puis titre) : `buildPlan` »
  (`J-connecteurs.md:43-44`) ; C-J-8 : « recherche des références non reliées par table | revue du code (`refIndex`,
  `unlinkedByRef`) » (`J-connecteurs.md:251`).
- Principe de J, sous « Principes (décidés par la coordination) » : « Aucune correction silencieuse ; aucune valeur
  devinée. » (`J-connecteurs.md:27`).
- Opérations sensibles : RC-04, « valeurs prudentes par défaut, réversibles » (`REGISTRE_DECISIONS.md:545-556`) ;
  contrat COORD : « Chaque consommateur garde sa correspondance entre ses opérations et ces catégories »
  (`sensitive-operations.ts:8-9`) ; libellé de `first_synchronisation` : « Première synchronisation (premier envoi hors
  du poste ou premier rapprochement) » (`sensitive-operations.ts:37-42`).
- Ligne à référence inconnue (nouveau en v7) : « Référence « A-3 » inconnue pour ce type : la ligne est traitée
  comme une nouvelle ligne. » (`spreadsheet.ts:389`) ; à la création : « Référence d'origine d'un autre outil :
  conservée dans la provenance (comme l'import). » (commentaire, l. 792). Le code ne vise que l'identifiant d'un autre
  outil. Aucun texte ne parle d'une référence Project OS écrite par un autre poste, un autre espace ou une connexion
  d'un autre type. La traiter autrement est un choix technique de M (même fondement que R3 b : `J-connecteurs.md:27`,
  RC-04).
- Aucun texte ne dit **pourquoi** une ligne sans lien est rapprochée hors première synchronisation, ni si ce
  rapprochement doit s'appliquer sans choix. La v5 écrivait « voulue pour relier une ligne à la main » : c'était une
  interprétation, retirée. Le changer est un choix technique de M (aucun texte du propriétaire).

**Organisation** [V] : depuis le 2026-10-14, « seule la coordination fait évoluer le code » ; les chantiers ouverts
sont suspendus (`REGISTRE_RESPONSABILITES.md:311-317`). Les responsables cités ici sont ceux du registre (M, K, N,
IDENTITE) ; pendant la reprise, la coordination (COORD) fait leur travail (`REGISTRE…:362,373`, « K repris par
COORD »).

### 1.2 Ce qui existe, par famille [V]

(v13) Les §1.2 à §1.5 décrivent l'état relu aux têtes qu'ils citent. Depuis, CF0 a remplacé le contrôle d'activation à la seule
création par la règle d'usage contrôlée à chaque usage (§2.18), rangé le catalogue par outil (`catalog.ts:100-107` désigne désormais les
fichiers `catalog/<outil>.ts`) et admis les genres de source au contrat ; CF-E1b a ajouté le crochet `resolveAccessTarget` du module
(la puce « Droits » ci-dessous disait qu'il n'existait pas) : état à `bedbb95e` au §1.12.

| Famille | Connecteur | Code | État affiché | Preuve |
|---|---|---|---|---|
| Messagerie | `imap-smtp` | `mail-service.ts`, `mail-wire.ts` (lecture `EXAMINE`/`BODY.PEEK` ; SMTP `AUTH PLAIN` seulement) | testé sur serveur simulé | `tests/integration/connectors-mail.test.ts`, e2e `connectors-mail.spec.ts` |
| Agendas | `caldav`, `file-calendar` | `caldav.ts` (PROPFIND, GET, PUT et DELETE conditionnels) ; ICS sortant et entrant | testé sur serveur simulé ; fichier : « testé (tests automatisés du dépôt) » | `connectors-caldav.test.ts`, `connectors-calendar-import.test.ts` |
| Fichiers | `webdav` | `remote.ts` (GET, PUT conditionnel, PROPFIND, reprise unique `remote.ts:87-151`) | testé sur serveur simulé | `connectors-webdav.test.ts`, e2e `connectors-webdav.spec.ts` |
| Gestion de projet | `file-spreadsheet` | `src/core/connectors/spreadsheet.ts` (`planSheetSync`, l. 277) | testé (tests du dépôt) ; UC-39 « vérifié (Linux) » pour les fichiers (`STATUS.md:86`) | `connectors.test.ts`, e2e `connectors.spec.ts` |
| Connaissance | `confluence-notion` | aucun | conçu | `src/core/connectors/catalog.ts:107` |
| Développement | `github-gitlab` | aucun | conçu | `catalog.ts:106` |
| Gestion de projet (API) | `jira`, `trello` | aucun | conçu | `catalog.ts:104-105` |
| Contacts (famille ajoutée par [C]) | `carddav`, `ldap` | lecture vCard commune `src/core/imports/vcard.ts` ; `vcardTable` rend la colonne `Identifiant` (l. 316-331) | conçu | `catalog.ts:100-101` |
| Microsoft 365, Google | `microsoft-graph`, `google` | aucun | conçu | `catalog.ts:102-103` |

Socle commun [V] :

- **Activation et genre** :
  - `connectorActivatable` (`catalog.ts:114-117`) n'est contrôlé qu'à la création (`service.ts:722`), et pour CalDAV à
    la validation (`service.ts:637-638`). La modification (`service.ts:768`), le test (`:411`), la politique (`:426`),
    l'analyse (`:517`, `:948`), l'application (`:1192`) et l'exécution (`:523`) ne le contrôlent pas.
  - `service.ts:722` classe tout genre réseau autre que `caldav` comme `webdav`. `validate` ne regarde que `caldav`.
  - `remoteOf` et `config` lisent le JSON de la base sans le contrôler (`service.ts:336-338`, `:556-558`).
- **Transport borné unique** : `boundedFetch` (`src/core/providers/transport.ts:70`) ; la fonction d'échange `send`
  (`remote.ts:125-151`) fixe `maxBytes: CONNECTOR_MAX_BYTES` (`remote.ts:137` ; 10 Mio,
  `contracts/api/connectors.ts:40`), **par échange**.
- **Précédent de budget total** : la lecture CalDAV additionne les octets et s'arrête au-delà de `CONNECTOR_MAX_BYTES`
  (`caldav.ts:162-168` : somme l. 167, refus l. 168 ; la v13 écrivait `160-168`, finition 2).
- **Empreinte réduite** : pour CalDAV, l'empreinte porte sur l'état des événements, pas sur les octets
  (`stateSha`, `service.ts:463-470` ; `calendarStateKey`, `src/core/connectors/ics.ts:367`).
- **Processus** : le backend tourne dans le processus principal d'Electron (`src/main/main.ts:8,223`).
- **Mode entrant** : `SheetInput.mode = 'calendar-incoming'` (`spreadsheet.ts:107`) impose `idColumn = 'UID'`
  (`spreadsheet.ts:283`). Réseau et politique refusés (`INCOMING_MANUAL` : constante `service.ts:293` à la tête `583f3d9c`,
  gardes l. 452 politique, 546 exécution, 689 validation, 985 analyse, 1292 application par politique ; corrigé aux finitions
  de CF0, la v12 citait `:288,431,525,964`, numéros d'une tête antérieure, comme au §2.3 et au §2.18). Garantie :
  « empreinte recontrôlée après les écritures du noyau, avant validation de la transaction. Source changée ou refus
  tardif → objets et liens annulés » (`docs/chantiers/M-fournisseurs.md:4044-4045`, `service.ts:1304-1305`). Un UID en
  double est déjà refusé à la lecture de l'agenda (`ics.ts:353`).
- **Rapprochement** (`spreadsheet.ts:362-391`), hors première synchronisation :
  - une clé déjà vue est une erreur pour la **seconde** ligne seulement ; la **première l'emporte** (l. 369-374) ;
  - une ligne est reliée par son lien (`linkByKey`, l. 318, 375-381). Le lien est rangé par sa clé, la référence
    écrite (`row_key`, `service.ts:1432-1433`). Si un autre poste ou un autre espace réécrit la référence d'une ligne,
    ce poste relie la ligne réécrite à l'objet de son lien et applique la comparaison, sans avertissement (U6) ;
  - sans lien vivant, elle est **rapprochée par sa référence** de tout objet non relié de cette référence
    (`unlinkedByRef`, l. 364 ; l. 382-388). Aucun choix n'est offert (`allowed` vide) ; la comparaison s'applique par
    défaut (`compareRow`, l. 567-712) ;
  - sinon, c'est une **ligne nouvelle** (l. 389) : création par défaut (`newFileRow`, l. 715 ; `allowed: ['create',
    'skip']`, l. 778-779), et la cellule reçoit la référence de l'objet créé (`fileOp: fill`, l. 798 ; « Réécriture :
    l'identifiant « A-3 » sera remplacé… », l. 796). Rien ne distingue une référence Project OS écrite par un autre
    poste, un autre espace ou une connexion d'un autre type d'un identifiant d'un autre outil ;
  - messages de ce rapprochement : « Ligne reliée à A-2 par sa référence. » (l. 386) **et** « Première
    synchronisation : ligne rapprochée de A-2 par sa référence. » (l. 678 ; condition `!link && by !== 'link'`, sans
    `first`) ; note de champ « Première synchronisation : le fichier est maître de ce champ. » (l. 616-618 ; condition
    sur le lien seul). Hors première synchronisation, ces deux textes sont faux (sondes P, Q, E6) ;
  - aucun contrôle ne garantit qu'après l'application une référence n'est portée que par une ligne : la réécriture de
    la cellule (`needsId`, l. 652-657, 708), l'objet créé (`fill`, l. 798), l'objet ajouté (l. 480) et la ligne remise
    (`restore_row`, l. 440, 456) écrivent la référence sans regarder les autres lignes ; le lien prend cette référence
    comme clé (`row_key`, `service.ts:1432-1433`).
- **Un fichier, une connexion par espace** : la création et la modification refusent un fichier déjà relié par une
  connexion non retirée du même espace (`service.ts:650-657` ; sonde X7-un-espace). Deux postes d'une équipe (tables
  propres au poste) ou deux espaces peuvent relier le même fichier.
- **Politique** : la catégorie `first_synchronisation` ne regarde que `a.first` (`policy.ts:33-34`) ; `policyVerdict`
  (l. 57-69) ne compte pas une ligne `matched` hors première synchronisation. `run` analyse sans aucun choix
  (`service.ts:523-546`, `analyseFull(id, {}, …)`).
- **Décisions de ligne** : `CONNECTOR_ROW_DECISIONS` (`contracts/api/connectors.ts:113`), lues par le schéma des choix
  (l. 171) et par `SYNC_DECISION_LABELS` (`src/renderer/features/connectors/labels.ts:49-58`, `Record` complet : une
  valeur ajoutée sans libellé casse le contrôle de types). L'écran affiche toute décision de `allowed` sans code propre
  (`SyncPanel.tsx:288-296`).
- **Références** : aucun service ne modifie `items.ref` (pas de `SET ref` dans `src/backend`) ; une référence vient du
  compteur du projet (`nextRef`, `core/items.ts:176-180`). Aucun service ne retire un objet de la base (`DELETE FROM
  items` absent de `src/backend`). Seul un réalignement rend un objet absent ou change sa référence sur un poste. Le
  fichier ne porte que la référence : rien n'y dit quel poste ou quel espace l'a écrite.
- **Simulation des écritures à l'analyse** : `refusals` (`service.ts:1489-1516`) rejoue les écritures du noyau dans une
  transaction annulée, ligne par ligne sous un point de reprise ; elle crée donc les objets et connaît leur référence.
  Elle est sautée si une transaction est déjà ouverte (l. 1491). Ses refus sont appliqués **après** le plan
  (l. 1017-1026) : une ligne annulée garde la référence actuelle de sa cellule. `items.create` contrôle l'accès
  (`authorizeServiceWrite`, `src/backend/modules/core/items.ts:210`) avant de prendre la référence (`nextRef`, l. 211 ;
  compteur par projet et préfixe, l. 176-181) : une création refusée ne consomme aucune référence ; la t-ième création
  réussie reçoit la t-ième valeur du compteur.
- **« Rien à synchroniser »** : vrai quand aucune ligne n'a d'écriture d'objet ou de fichier et que les liens à écrire
  sont des mises à jour (`service.ts:1089-1095`). Une ligne signalée (`signal` : ligne disparue, objet supprimé) compte
  comme « rien à faire ». La politique rend alors « Rien à synchroniser. » (`policy.ts:67`) et l'écran de confirmation
  « Rien à synchroniser : Project OS et le fichier sont à jour. » (`SyncPanel.tsx:159`), même si une ligne attend un
  choix. Après une application par politique, l'écran ne donne que deux nombres (`ConnectionAccess.tsx:160-163`) ; les
  lignes signalées n'y sont pas citées.
- **Schéma** : `spreadsheetConfigSchema` et `remoteConfigSchema` sont stricts (`contracts/api/connectors.ts:52,131`) ;
  `REMOTE_KINDS = ['webdav', 'caldav']` (l. 129). CHECK figés `kind IN ('spreadsheet','calendar')` (`migrations.ts:13`)
  et `transport IN ('file','webdav')` (`migrations.ts:74`). L'agenda porte déjà son propre `direction` :
  `'outgoing'` facultatif pour l'agenda sortant, `'incoming'` pour l'agenda entrant (`contracts/api/connectors.ts:86`,
  `:102`).
- **Gestionnaires** : `createHandlers` rend `Handlers<keyof ConnectorsApi & string>` (`connectors/index.ts:43`), type
  complet (`src/backend/modules/types.ts:26-28`). Toute méthode ajoutée au contrat exige son gestionnaire dans
  `index.ts`, dans la même tranche. Le catalogue « ne dépend d'aucun espace ouvert » (`index.ts:56`).
- **Réplication** (`connectors/index.ts:33-37`) : tables de connexion, liens et traces propres au poste ;
  `stationFileDirs: ['connectors']` ; `uncapturedMethods: ['connectors.*']` ; aucun `stationEventKinds`. Toute méthode
  `connectors.*` est rangée « locale, déclarée » (`api/dispatcher.ts:71`, `core/sync/journal.ts:36`), **messagerie
  comprise**, bien que ses tables aient une portée de projet (`index.ts:39-41` ; choix de M,
  `M-fournisseurs.md:3859-3863`). L'historique reste commun, avec le nom de fichier seul (choix de M, `service.ts:760`,
  MC88-M-3).
- **Droits** : précisions `connectors.*` dans `src/core/access/catalog.ts:379-408` (IDENTITE, `REGISTRE…:186,243` à `4a291a08` ; l. 190 et 253 à `bedbb95e`).
  Une règle `entity()` cherche le projet par l'historique (`projectOfEntity`, `access/service.ts:293` à `a0d77cd4`), puis, si
  l'élément reste introuvable, demande au module (`resolveCallTarget`, `src/core/access/targets.ts:222-233` ;
  `fromModule`, l. 240-246 ; crochet `resolveAccessTarget`, `types.ts:728`). Le module des connecteurs ne déclare pas ce
  crochet ; les réunions, documents, packs et enregistrements le font (`meetings/index.ts:70`,
  `documents/index.ts:198`, `packs/index.ts:28`, `recordings/index.ts:119`).
- **Lecture du point** : `sync.status` est une lecture du groupe `sync` (`access/catalog.ts:501`). `sync.node` est
  toujours permis (`access/catalog.ts:513-517`). Ses états : `individual`, `unavailable` (coffre indisponible),
  `not-registered` (aucun point, ou poste non inscrit), `unreadable` (coffre illisible après l'inscription),
  `registered` (`contracts/api/sync.ts:119-125` ; `sync/service.ts:1016-1060`). `registered` suppose l'équipe, un
  point et ce poste inscrit. `SyncStatus.point` dit si un point est configuré (`contracts/api/sync.ts:42-50`).
- **Secrets** : `SECRET_PARAM` (`src/core/contracts/capture.ts:77`) ; `vaultLockedError` (`src/backend/app/secrets.ts:139`).
- **États** : `PROVIDER_STATUSES` (`src/core/providers/status.ts:13`, M, `TECH.etats-integration`, `REGISTRE…:211` à `4a291a08`, l. 221 à `bedbb95e`) est
  lu par les contrats `providers.ts:191`, `sync.ts:35,78`, `hosting.ts:114`. `isActivatable` n'active que
  `simulated` et `verified` (`status.ts:26-27`). **`verified` se lit « vérifié sur un compte réel »** (`PROVIDER_STATUS_LABELS`) et le commentaire dit « seulement après une recette consignée avec le propriétaire » : D-CF-1 = A ne peut pas s'y inscrire tel quel (§2.23).

Petit écart [V] : `file-calendar` déclare seulement « export » (`catalog.ts:47`) alors que l'agenda ICS entrant existe.

### 1.3 Ce que le moteur ne sait pas faire [V]

- Lire une liste d'enregistrements d'une API : il ne lit qu'un fichier, local, WebDAV ou collection CalDAV assemblée.
- Paginer, gérer un quota : rien sur `Link`, `Retry-After`, `RateLimit` dans les connecteurs.
- Authentifier autrement qu'aucune, Basic ou Bearer (`WEBDAV_AUTHS`, `contracts/api/connectors.ts:125`) : pas d'OAuth.
- Ouvrir le navigateur du système : `openExternal` absent ; fenêtres refusées (`main.ts:148`).
- Suivre le proxy et les certificats du système : `fetch` de Node (`remote.ts:137`, `providers/http.ts:18`).
- Tester une connexion par `GET` : le test actuel envoie un `PROPFIND` (annexe E, V1 ; H4, S1).
- Garantir qu'une référence n'est portée que par une ligne du fichier (§1.2, Rapprochement ; annexe I).
- Savoir si une référence du fichier a été écrite par ce poste, un autre poste ou un autre espace (§1.2, Références).
- Distinguer, dans la colonne des références, une référence Project OS écrite ailleurs d'un identifiant d'un autre
  outil : seule la forme (préfixe d'un type de la méthode **locale**, tiret, nombre) les sépare (§2.11, R3 d). **Une référence écrite par un espace qui a une autre méthode n'a pas cette forme** et n'est donc pas distinguée (X7m, §1.4).

### 1.4 Références en double et fichier partagé, en mode individuel [V, annexes I, J et K]

Sondes à un seul poste, ou à deux espaces, sans point :

- **S** (création sous une référence déjà portée ; v5) : le fichier a la ligne reliée « A-1 », une ligne « A-2 ; Ligne
  ignorée » (référence inconnue, ignorée par choix) et une ligne nouvelle « ; Nouvelle ». L'application crée « Nouvelle »
  sous **A-2** et écrit A-2 dans sa ligne : le fichier a **deux lignes A-2**. À l'analyse suivante, la première ligne A-2
  est reliée à l'objet créé : changement proposé, sans choix, Titre « Nouvelle » → « Ligne ignorée ». Appliqué : l'objet
  A-2 s'appelle « Ligne ignorée » ; la ligne « Nouvelle » reste en erreur « en double ».
- **D** (doublon fait à la main ; v5) : une copie modifiée de la ligne reliée A-1 est collée au-dessus d'elle. La copie
  l'emporte : Titre « Premier » → « Copie modifiée à la main », appliqué par défaut ; la ligne d'origine est en erreur.
- **R** (essai de `planSheetSync` ; v5) : un objet relié dont la ligne a disparu, et une ligne ignorée qui porte sa
  référence. « Remettre la ligne » est proposé ; choisi, il écrit une seconde ligne de même référence (clés finales
  A-1, A-2, A-2).
- **E6** (v6) : deux espaces individuels distincts (aucune équipe, aucun point), un projet de même code « ALP » dans
  chacun, un même fichier relié depuis les deux. Le connecteur de l'espace 1 crée « Ligne de Camille » sous A-2 et écrit
  A-2 dans le fichier. L'espace 2 a son propre objet A-2 « Objet de Bob », non relié. Analyse de l'espace 2 : ligne 3
  `matched/update`, sans choix, avec « Première synchronisation : ligne rapprochée de A-2 par sa référence. » et la note
  « Première synchronisation : le fichier est maître de ce champ. ». Appliqué : l'objet de Bob s'appelle « Ligne de
  Camille ».
- **EU6** (sonde de la relecture), rejouée avec attentes sous le nom **EU7** (nouveau en v7) : deux espaces
  individuels, un même fichier. L'espace 1 a « Objet de Camille » (A-2) et crée « Ligne de Camille » (A-3) ; son
  connecteur écrit A-3 et A-2 dans le fichier. L'espace 2 n'a que A-1.
  - Code actuel (`c502f493` et `5b755ca9`) et CF-E1a v6 : analyse de l'espace 2, lignes 3 et 4 `new_in_file/create`
    par défaut (« Référence « A-3 » inconnue pour ce type : la ligne est traitée comme une nouvelle ligne. » ;
    « Réécriture : l'identifiant « A-3 » sera remplacé… »). Appliqué : l'espace 2 crée deux objets et réécrit les
    références en croix (A-3 devient A-2, A-2 devient A-3). Analyse suivante de l'espace 1 : lignes 3 et 4
    `linked/update`, sans choix ni avertissement. Appliqué : `{"ref":"A-2","title":"Ligne de Camille"}` pour « Objet
    de Camille ».
  - CF-E1a v7 : lignes 3 et 4 `signal`, `keep`, `allowed: ['keep', 'create']` ; rien d'écrit ; l'espace 1 reste
    `linked/unchanged` ; « Objet de Camille » intact.
- **X7** (nouveau en v7) : deux espaces individuels relient le même fichier, l'un pour les actions (préfixe A), l'autre
  pour les décisions (préfixe D). Chacun analyse et applique par défaut, tour à tour.
  - Code actuel (`5b755ca9`) et CF-E1a v6 : à chaque tour, chaque espace crée un objet pour la ligne que l'autre vient
    de réécrire, puis réécrit sa référence. Six objets en trois tours ; leurs lignes « disparues » restent signalées.
  - Premier prototype v7 (R3 d limité au préfixe du type) : même résultat (`premier-passage-c502f493/`).
  - CF-E1a v7 finale (R3 d sur les préfixes de tous les types de la méthode) : la première synchronisation de l'espace
    2 crée « D-1 » à la confirmation (chemin 4) ; ensuite, la ligne D-1 est « à revoir » dans l'espace 1. Deux objets. **Vrai tant que la méthode qui lit a un type du préfixe écrit** (X7m).
- **X7m** (nouveau en v8 ; défaut majeur de la relecture v7 ; sorties lues : `…/scratchpad/relecture-cf-v7/sorties-x7m-tete.txt` et `sorties-x7m-e1a7.txt`) : deux espaces individuels relient le même fichier avec des **méthodes différentes** (préfixes différents). R3 d ne regarde que les préfixes de la méthode locale (`refShape`) : la référence écrite par l'autre espace n'a pas la forme locale, elle est traitée comme l'identifiant d'un autre outil (R3 e) ; la ligne est créée et sa cellule réécrite.
  - Cas 1 (type Action des deux côtés ; méthode fournie « simple » : A, D, R ; méthode importée : T, J, K), par défaut, trois tours : **six objets créés** (3 par espace), les objets de l'autre espace devenant « disparus du fichier ». Même résultat avec la tête `a0d77cd4` et avec CF-E1a v7. C'est la boucle de X7 que la v7 disait fermée.
    - Cas 2 (méthode « phases », type Livrable L ; méthode « simple », type Action A) [V, relu en v9 : `sorties-x7m-tete.txt` l. 92 et
    `sorties-x7m-e1a7.txt` l. 92 et 115] : **à la tête, six objets** (« X7m-2 objets créés au total : 6 ») ; **avec CF-E1a v7, deux
    objets, essai vert**. Raison : la méthode « phases » a un type Action de préfixe A ; R3 d, qui regarde les préfixes de **tous** les
    types de la méthode locale, reconnaît « A-1 » écrit par l'espace « simple » et le laisse « à revoir ». Ce cas n'est **pas** un
    témoin de limite : la v7 le ferme. (La v8 le disait « même effet » : erreur de rapport, corrigée en v9.)
  - Cas 3 et 4 (mêmes fichiers, **politique** `toProject`, `toFile`, `createItems` sur l'espace 2) : `connectors.run` rend `{"applied":true,"reasons":[]}`, avec la tête comme avec CF-E1a v7 ; l'espace 2 crée « Premier de Bob » et « Objet de Camille » et réécrit leurs références (cas 3 : fichier `T-2 ; T-3 Premier de Bob ; T-4 Objet de Camille`). Le filet de `policyVerdict` (R3 c) exige `allowed.includes('keep')` : une création par défaut (`allowed: ['create','skip']`) n'y entre pas.
    - Essais de la relecture : tête, 4 rouges sur 4 ; CF-E1a v7 : 3 rouges (cas 1, 3 et 4), le cas 2 est vert. **Condition réelle de la
    limite** : la méthode de l'espace qui **lit** n'a **aucun type** du préfixe écrit par l'autre (cas 1 : « simple » A, D, R face à
    T, J, K). La limite ne tient pas à « des méthodes de préfixes différents » en général.
- **Aucun bandeau** ne s'affiche en mode individuel (CF-E0 : `individual` → `null`). L'information passe par le
  message de la ligne (CF-E1a) et par le guide.

S, D et R rejoués sur `base` : mêmes sorties qu'à `be8de3b2`. Avec CF-E1a v7, S change : la ligne « A-2 ; Ligne
ignorée » est une référence de forme Project OS inconnue ici ; elle reste « à revoir » au lieu d'être créée par
défaut au tour S2 ; la ligne « ; Nouvelle » reste en erreur (« … figure déjà à la ligne 3 du fichier, qui attend votre
choix … ») ; aucun objet ni doublon n'est écrit.

### 1.5 Mode équipe [V]

**Déjà écrit** : `COLLABORATION.md:251-253` : « une connexion à fichier, une extension installée, un import n'existent
que sur leur poste ; […] K présente « écrit localement, non synchronisé » ».

**Essai de l'annexe A** (v1, rejoué à `fc0f3a65`) :

- E1 : `connectors.apply` et `connectors.create` sont « locaux, déclarés » ; l'objet créé n'est ni au point ni sur un
  autre poste.
- E2 : une modification captée de l'objet créé par le connecteur est refusée par le point (`NOT_FOUND`).
- E3 : un objet partagé modifié par le connecteur diverge (A garde la valeur du fichier ; point et B l'ancienne).

**Essai de l'annexe C** (rejoué à `c502f493` et à `5b755ca9`, sonde `realign`) : connexion créée et appliquée sur le
poste B par Bob, compte limité aux projets Alpha et Beta ; retrait de son attribution sur Beta ; B se réaligne.

- R3 : l'objet créé par le connecteur disparaît de B. Le lien reste et désigne un objet absent (« lien orphelin »). Le
  titre de l'objet partagé revient à la valeur du point. L'historique de la connexion passe de 2 lignes à 0. La trace
  `connector_syncs` reste (1 ligne) et la copie précédente reste sous `files/connectors/<connexion>/` (1).
- R4 : Bob ne peut plus analyser sa propre connexion : « élément introuvable : seule une permission sur tout l'espace
  s'applique ». Cause : le projet d'une connexion n'est cherché que dans l'historique (§1.2, Droits).
- R5 : l'analyse par le service, hors contrôle d'accès, propose de recréer l'objet : « Référence « A-2 » inconnue pour
  ce type ».
- **Projet perdu** (connexion sur Beta, H2 de la v4) : connexion, liens, trace, historique et copies précédentes
  disparaissent de B. Rien de Beta ne reste.

**Fichier relié depuis deux postes, sans réalignement** (sondes P et Q de la relecture v5 ; P6 et Q6 avec attentes ;
U6 de la relecture v6, rejouée avec attentes sous le nom U7). Une connexion par poste, sur le même fichier ; aucune
édition de la colonne des références ; aucun réalignement.

- **P** : Bob crée sur B un objet ordinaire, répliqué (A-2 sur B et au point). Avant de le recevoir, Camille ajoute une
  ligne au fichier ; son connecteur crée l'objet sur A, localement, sous A-2, et écrit A-2 dans le fichier. Analyse de
  B : ligne 3 `matched/update`, Titre « Objet ordinaire de Bob » → « Ligne ajoutée par Camille sur A ». Appliqué par
  défaut : l'objet de Bob est réécrit sur B ; le point garde l'ancien titre ; l'historique de B porte « updated » par
  Bob. La divergence dure jusqu'au réalignement de B (écriture locale, E1).
- **Q** : rôles inversés ; politique de la connexion de A : `toProject`, `toFile`, `createItems`. `connectors.run`
  rend `applied: true`, `reasons: []` ; l'objet de Camille prend le titre de la ligne de Bob, sans confirmation.
- **U6/U7** (référence inconnue, nouveau en v7) : Bob crée sur B un objet ordinaire (A-2 sur B et au point). Son
  connecteur ajoute cet objet au fichier et crée « Ligne de Bob » sous A-3, objet local. Fichier : `A-1 ; A-3 Ligne de
  Bob ; A-2 Objet ordinaire de Bob`. Sur A, qui n'a pas encore reçu A-2, Camille lance `connectors.run` (politique
  `toProject`, `toFile`, `createItems`).
  - Code actuel (`c502f493` et `5b755ca9`) et CF-E1a v6 : `applied: true`, `reasons: []`. Les deux références sont
    inconnues sur A : deux créations par défaut, références réécrites en croix (A-3 devient A-2 et A-2 devient A-3).
    Sur B, les liens sont rangés par référence : lignes 3 et 4 `linked/update`, `allowed: []`, aucun avertissement.
    Appliqué : l'objet de Bob, répliqué, s'appelle « Ligne de Bob » sur B seulement ; historique de B : `created`,
    puis `updated` par Bob ; le point garde l'ancien titre. A garde un doublon de l'objet de Bob (A-3 local, A-4 reçu),
    puis sa politique ajoute A-4 au fichier.
  - CF-E1a v7 : `applied: false`, « Rien n'est écrit : 2 ligne(s) signalée(s) attendent votre choix ou une correction
    du fichier (ligne 3, ligne 4). Ouvrez « Analyser la synchronisation » pour choisir. » ; lignes 3 et 4 `new_in_file/
    signal`, `allowed: ['keep', 'create']` ; fichier inchangé ; B `linked/unchanged` (trois lignes) ; objet de Bob
    intact, historique `created` seul ; aucun doublon sur A. Après réception de A-2, la ligne 4 est proposée au
    rattachement (`matched/signal`, `keep|link`, R3 b) ; la ligne 3 reste « à revoir ».
- **U7b** (nouveau en v8 ; défaut mineur de la relecture v7 ; sortie lue : `sorties-u7b-e1a7.txt`) : suite de U7 avec CF-E1a v7. La ligne 3 (« Ligne de Bob », A-3) désigne un objet que le connecteur de B a créé : il est **local à B** (E1) et n'arrive jamais sur A, ni par le point ni autrement. Les compteurs de A suivent le point : la création suivante sur A recevrait A-3, référence portée par la ligne 3. Camille ajoute une ligne sans référence : sa création est annulée par R5 (« La référence A-3 … figure déjà à la ligne 3 du fichier, qui attend votre choix … »), pourtant `connectors.run` rend `{"applied":true,"reasons":[]}`, rien n'est écrit, et l'écran dirait « Synchronisation appliquée selon la politique : 0 ligne(s) » (`ConnectionAccess.tsx:160-163`) ; `pendingRows` ne compte que les lignes `signal`, pas les lignes `error`. Le blocage dure tant que la ligne 3 n'est pas retirée ou corrigée ; « relier son objet », proposé par le motif de R5, est impossible puisqu'aucun objet de A ne porte A-3.
- **PP6** (première synchronisation) : comme P, mais B crée sa connexion après l'écriture de A. Première analyse de
  B : `first: true`, ligne 3 `matched/update` par la règle de l'import ; appliquée à la confirmation, avec le même
  écrasement ; jamais par politique (catégorie `first_synchronisation`, `policy.ts:33-34`). Une ligne rapprochée y a
  `allowed: []` (`compareRow`, `spreadsheet.ts:669`) : la personne ne peut pas l'écarter seule.
- **F** (sonde de la relecture v5 ; F6 et F7 avec attentes) : mode équipe, un poste, sans point. Rôle « Partiel » :
  lecture, `items.create`, `items.update`, groupe `connectors`, sans `items.transition`. Lignes : A-1 (reliée) ; « A-2 ;
  Ligne en cours ; En cours » (référence inconnue ; la création exige une transition : refusée à la simulation) ; « ;
  Ligne à faire ; À faire ». Code actuel : la création de la ligne 4 reçoit A-2 ; deux lignes A-2 écrites, sans rien
  signaler. CF-E1a v5 : chaque application refusée par R6, sans ligne nommée. CF-E1a v6 : ligne 4 en erreur, ligne 3
  nommée. CF-E1a v7 : sans choix, la ligne 3 est « à revoir » (R3 d) et la ligne 4 est en erreur (« … figure déjà à la
  ligne 3 du fichier, qui attend votre choix … ») ; avec le choix « Créer l'objet » pour la ligne 3, comme la v6.

**Collisions de référence après réalignement** (sondes H1, Z, C de la v5 ; rôles de Bob : « collab », « espace »,
« groupes », annexe H1) :

- **X, référence différente selon le poste** (tous les arbres) : Bob crée sur B, par le connecteur, l'objet « A-2 ».
  Camille crée sur A un objet ordinaire ; le point lui donne aussi « A-2 ». B le reçoit sous « A-3 », car « A-2 » est
  déjà pris sur B (`UNIQUE (project_id, ref)`, `core/migrations.ts:97`). Le même objet porte « A-2 » sur A et au point,
  « A-3 » sur B, jusqu'au réalignement de B.
- **H1 (ligne orpheline et objet non relié de même référence)** : après le réalignement, la ligne « A-2 » de Bob a un
  lien orphelin ; l'objet de Camille porte « A-2 » sur B et n'est relié à rien. Le moteur rapproche la ligne de cet
  objet par sa référence. L'application réécrit le titre de l'objet de Camille **sur B seulement** ; le point garde
  l'ancien titre ; l'historique de B porte « updated » par Bob.
- **Z (référence réécrite vers celle d'une ligne orpheline)** : comme H1, mais avant le réalignement l'objet de Camille
  est ajouté au fichier sous « A-3 ». Après le réalignement, il porte « A-2 » sur B ; sa ligne garde « A-3 ». La ligne
  de Camille est réécrite en « A-2 » : deux lignes A-2. Au tour suivant, la première (celle de Bob) l'emporte et
  réécrit l'objet de Camille.
- **C (création sous la clé d'une ligne orpheline)** : Bob crée deux objets sur B (A-2, A-3) ; Camille un objet sur A
  (A-2 au point) ; B se réaligne (compteur du point : 3). Bob ajoute une ligne au fichier. L'objet créé reçoit A-3, que
  porte déjà la ligne orpheline « A-3 ».

Résultats (`base` : code de `c502f493` ; `tete` : code de `5b755ca9`, mêmes fichiers des connecteurs ; `e1a6` : CF-E1a
v6 ; `e1a7` : CF-E1a v7 finale, arbre `e1a7g` ; annexes J et K) :

| Sonde | `base` et `tete` | `e1a6` (v6) | `e1a7` (v7) |
|---|---|---|---|
| P6 (deux postes, confirmation) | **écrasement** de l'objet de Bob sur B | ligne « à revoir », objet intact | idem v6 |
| Q6, Q7 (deux postes, politique) | `applied: true`, objet de Camille **réécrit** | objet intact ; raison « Rien à synchroniser. » | objet intact ; raison « Rien n'est écrit : 1 ligne(s) signalée(s) … (ligne 3) » |
| U7 (deux postes, référence inconnue) | `applied: true` ; références réécrites en croix ; objet de Bob **réécrit** sur B par lien ; doublon sur A | idem `base` | `applied: false`, deux lignes nommées ; fichier inchangé ; objet de Bob intact ; aucun doublon |
| E6 (deux espaces, référence d'un autre objet) | **écrasement** | « à revoir », objet intact | idem v6 |
| EU7 (deux espaces, référence inconnue) | **écrasement** (« Objet de Camille » → « Ligne de Camille ») | idem `base` | « à revoir », objet intact |
| X7 (deux espaces, deux types) | six objets en trois tours | idem `base` | deux objets ; ligne « à revoir » |
| M6 (cas légitime : objet répliqué, même référence partout) | relié par défaut ; `link` refusé par le schéma | « à revoir », puis relié sur choix `link` | idem v6 |
| F6, F7 (équipe, refus partiel) | **deux lignes A-2 écrites** | ligne 4 en erreur, ligne 3 nommée | sans choix : ligne 3 « à revoir », ligne 4 nomme la ligne 3 ; avec le choix : comme v6 ; fichier sans doublon |
| PP6 (première synchronisation, témoin) | écrasement à la confirmation | idem (le message nomme l'objet et son auteur) | idem v6 |
| R5n7, 400 lignes (dernière refusée) | 0,28 s ; 400 créations ; doublon écrit à la dernière ligne | 17,5 s ; 401 lignes en erreur | 0,06 s ; ligne 3 en erreur, 400 lignes « à revoir » |
| R5n7, 5 000 lignes | 2,9 s ; doublon écrit | non mesuré (environ une heure par extrapolation de la relecture) | 0,33 à 0,49 s ; avec 4 999 créations choisies : 1,18 à 1,67 s, deux erreurs (ligne 3, ligne 5001) |

Sondes de la relecture v7 (nouveau en v8 ; sorties lues, non rejouées) :

| Sonde | `tete` (`a0d77cd4`) | CF-E1a v7 (`e1a7`) | v8 [P, non prototypée] |
|---|---|---|---|
| X7m cas 1 (méthode qui lit sans type du préfixe écrit, confirmation par défaut) | six objets en trois tours | idem | limite écrite (§2.17) ; témoin de limite ; forme élargie ou réglage au moment A (§5, point 16) |
| X7m cas 2 (« phases » face à « simple » : préfixe A commun) | six objets (tête, l. 92) | **deux objets, vert** (`e1a7`, l. 92 et 115) | garde de non-régression |
| X7m cas 3, 4 (méthodes différentes, politique) | `applied: true`, objets créés, références réécrites | idem (`applied: true, reasons: []`) | `applied: false`, raison « à confirmer » (R3 h) ; fichier et objets intacts |
| U7b (ligne sans référence bloquée par la ligne 3, politique) | sans objet : le scénario n'existe pas (U7 crée d'abord deux objets) ; l'essai U7b de CF-E1a y échoue donc sur sa **précondition** (ligne 3 « à revoir »), §3.2 | `applied: true, reasons: []`, rien d'écrit | raison ou compte rendu qui nomme la ligne en erreur ; motif sans « relier » |

Résultats v5, rejoués en v7 (`e1a7` donne les sorties de `e1a6`, hors la sonde S ;
annexe K5) :

| Sonde, rôle | `base` | `e1c` (v4) | `e1da` (v5) | `e1a6`, `e1a7` |
|---|---|---|---|---|
| H1, « collab » et « groupes » | refus R4 | ligne « à revoir », objet de Camille intact | refus R4 | refus R4 (objet intact avec CF-E1b) |
| H1, « espace » | **écrasement** sur B | objet intact | objet intact | objet intact |
| Z, « collab » | refus R4 | **écrasement** (Z2), historique « updated » × 2 par Bob | refus R4 | refus R4 (objet intact avec CF-E1b) |
| Z, « espace » | objet intact ; ligne orpheline recréée en A-3 (référence locale) | **écrasement** | objet intact ; sortie Z5 | objet intact ; sortie Z5 |
| C, « espace » | **écrasement** (ligne « A-2 ; Bob 1 » rapprochée de l'objet de Camille, H1) | **écrasement** de l'objet créé (doublon A-3, puis la première ligne l'emporte) | création refusée avec motif, rien d'écrit | idem v5 |
| R6 (sans collision) | refus R4 | aucune recréation | refus R4 | refus R4 ; aucune recréation avec CF-E1b |

**Messagerie** (annexe H3, v4 ; code inchangé depuis) : sur B, Bob crée un compte de messagerie et une proposition
depuis un message. Le journal les range « locaux, déclarés ». Le point n'a ni le compte ni la proposition. Au
réalignement, B perd les deux. Rien ne le dit à l'écran.

Conséquences [V] : aucune garde n'existe en équipe ; aucun écart n'est ouvert (`docs/coordination/ECARTS.md`, aucune
ligne sur les connecteurs en équipe, sur les références en double, sur le rapprochement par référence ni sur les
références inconnues) ; la ligne UC-39 de `STATUS.md:86` ne dit rien du mode équipe.

### 1.6 Données reçues conservées [V]

Essai de l'annexe D (fichier de deux lignes, l'une créée, l'autre **ignorée**) :

- T1 : la trace `connector_syncs.details` contient la ligne ignorée, courriel et téléphone compris. Chaque ligne garde
  `base`, `project`, `file`, `result` (`ConnectorFieldChange`, `contracts/api/connectors.ts:363-382` ; `project`,
  `file`, `result` sont des chaînes obligatoires, l. 369-371).
- T2 : `connector_links.base` garde la dernière valeur lue de chaque champ relié. Le lien, donc sa base, reste :
  - après la suppression de l'objet dans Project OS (décision par défaut « garder », `deletedRow`,
    `spreadsheet.ts:540-563`) ;
  - après le retrait de la connexion (`archive` ne touche pas aux liens, `service.ts:853-860`) ;
  - comme lien orphelin après un réalignement (R3 : lien « A-2 » vers un objet absent).
- T3 : la trace refuse modification et suppression (`IMMUTABLE`). Elle ne disparaît qu'avec les données propres au
  poste : projet perdu au réalignement (Beta : trace 0) ; copie servie par le point à la jonction, qui n'en contient pas.
- T4 : chaque application qui réécrit le fichier garde la **version précédente entière** sous
  `files/connectors/<connexion>/` (`service.ts:1277`, écriture `:1315-1322`), en local comme sur WebDAV.
- `files/connectors/` est propre au poste (`connectors/index.ts:35` ; `docs/CONTRACTS.md:907-908`) : hors de l'état
  initial et de tout état servi ; gardé au réalignement pour un projet gardé, retiré pour un projet perdu.
- Les sauvegardes copient la base entière (`VACUUM INTO`, `backup/archive.ts:291`) et les fichiers gérés `files/…`
  (`archive.ts:203-225` ; seule exclusion : les sauvegardes automatiques, `src/core/backup/format.ts:130-132`).
- L'export anonymisé ne remplace que les noms connus (`backup/anonymize.ts:1-25`).

Une source entrante (CF1a) n'écrit jamais vers la source : elle ne produit pas de copie T4. T1, T2 et T3 la concernent.

### 1.7 Extensibilité : ce qui existe [V]

- Extensions déclaratives : contributions `method`, `template`, `pack` seulement
  (`src/core/contracts/api/extensions.ts:59`). La nature `connector` est refusée comme du code
  (`src/core/extensions/manifest.ts:69-72`). La table `extension_contributions` a un CHECK sur ces trois natures
  (`extensions/migrations.ts:186`).
- Une contribution est installée par appel au module qui la porte (`extensions/service.ts:740-770`).
- Extensions à code : X1, X2, X3 intégrés ; X4 non fait ; code « non activé sous Windows et macOS (échec explicite) »
  (`docs/conception/EXTENSIONS_CODE.md:6-16`). Leurs écritures appliquées sous `network.hosts` exigent une validation
  humaine (SEC-G-1, CH-86, intégré le 2026-10-11 par `1ee53e0c` ; la table du registre le disait encore « actif », l. 550 ; statut corrigé par `583f3d9c`, l. 658 à `bedbb95e`, §5 point 9).
- Fiche M : « Hors mission : […] connecteurs apportés par une extension (après le lot X3 du chantier N) »
  (`M-fournisseurs.md:82-83`).

Conséquence : sous Windows, la seule voie possible pour la sortie, sans X4, est une extension **déclarative**.

### 1.8 Essais exécutés pour cette révision (v7, puis v8)

1. **Sondes de la relecture v6** (U6, EU6, R5n), reprises avec attentes : U7, EU7, R5n7 (deux variantes : sans choix,
   et avec le choix « Créer l'objet » pour chaque ligne nouvelle ; 25, 400 et 5 000 lignes). Plus Q7 (Q6 et la raison de
   la politique), F7 (F6 sans choix et avec choix), X7 (deux espaces, deux types) et l'essai unitaire
   `cf-e1a7.unit.test.ts` (I4 à I8, Pol7, R4n, R5n). Arbres `base`, `e1a6`, `tete`, `e1a7g`.
2. **Sondes v5 et v6** (Z « collab » et « espace », H1 trois rôles, C, S, D, réalignement Alpha, P6, Q6, E6, M6, F6,
   PP6, unitaires U-* et `cf-e1a6`) sur `base`, `e1a6` et `e1a7g`. Comparaison des sorties `e1a6` et `e1a7g`, lignes
   triées, identifiants et chemins masqués : seule différence, S (R3 d) ; l'ordre d'affichage des liens de C varie d'un
   passage à l'autre (identifiants tirés au hasard) (`comparaison-sondes-v5-v6-*.txt`).
3. **Non-régression** sur `e1a7g` (`5b755ca9`) : 98 fichiers, 745 essais (connecteurs, fournisseurs et droits,
   `documents-access`, `sync-retrait-declencheurs`, `sync-etat-reduit-fichiers-objets`, `tests/unit-web/`) : tous verts
   (charge moyenne 3 à 9). Au premier passage (`c502f493`, charge 15 à 18) : 744 verts, EC-58 en délai dépassé ; seul :
   vert, 10,5 s (`base` : 10,2 s). Contrôle de types `tsconfig.node.json` et `tsconfig.web.json` sur `e1a7g` : 0 erreur
   hors sondes (les 5 erreurs restantes viennent des gabarits de sonde, comparaisons de rôles constants).
4. **CF-E1a v7 avec CF-E1b** (`e1d7g`) : 22 fichiers, 40 essais de sonde verts ; R4 levé ; Z et H1 aux rôles « collab »
   et « groupes » : objet de Camille intact ; aucune recréation.
5. `node scripts/controle/check-overlaps.mjs --chantier M --base HEAD` à `5b755ca9` : code 2, même verdict
   (`chevauchements-M.txt`). Annexe A (écritures en équipe) rejouée à `5b755ca9` : mêmes sorties.
6. Recherche P-8 refaite (§1.9).
7. Parcours e2e non relancés (la construction écrit dans `dist/`).
8. **Dernier passage à `a0d77cd4`** (annexe K8) : `fuites-preparation-divergences` et `realign-magasin-sauvegardes`,
   que CF-E1b attendait, sont intégrés. Toutes les sondes sur `e1a7` et sur `e1d7` : 25 fichiers, 46 essais verts
   chacun ; R4 levé avec CF-E1b ; objet de Camille intact. Sur `tete` : U7, EU7, Q7, F7, X7, P6, E6, R5n7 et 7 unitaires
   sur 8 rouges ; témoins (I6, annexe A, X7-un-espace) verts. Non-régression sur `e1a7` : 100 fichiers, 762 essais verts
   (la liste compte deux fichiers d'essais nouveaux, venus des intégrations). Types : 0 erreur hors sondes.
9. **Révision v8** : aucun essai rejoué ; sorties de la relecture v7 lues (X7m, U7b) ; `git log`, `git diff --stat`, P-8, `check-overlaps.mjs`, `git status` exécutés (en-tête). Les ajouts de la v8 (R3 h, lignes en erreur, motif de R5) sont des **propositions non prototypées**.
10. **Révision v11 : deux sondes** [V], arbre détaché `/dev/shm/cf-v11-sonde` à `e7c7ed4d`, `node_modules` lié, retiré après usage
    (`git worktree list` et `git status` identiques avant et après) :
    - **S-B (base des liens, CF-W)** : `planSheetSync` seul, un champ « Titre » de maître « Project OS ». Base « B », projet « P »,
      outil « T » : `status: "conflict"`. Base refaite à « P » (ce que ferait une T0 qui refait la base d'un champ destiné à l'outil),
      outil « T » : `status: "update"`, `direction: "to_file"`, **sans conflit** : la valeur de l'outil serait écrasée. Base « B »,
      projet et outil « P » : `status: "unchanged"`, `linkOp: {"kind":"set","base":{"title":"Valeur P"}}` : l'analyse propose la
      base, seule une application l'écrit.
    - **S-F (filtre d'accès, messages)** : espace d'équipe, compte « Coline » qui ne lit que l'objet « Action lue » ; connexion
      synchronisée ; `filterResult('connectors.run', …)` réel sur une analyse réelle à laquelle on ajoute une ligne sans objet dont
      l'erreur cite l'objet caché (forme du message de R2 a v10), et une raison qui cite les lignes (forme de R2 g v10). Sortie : la
      ligne de l'objet caché est retirée ; l'erreur de la ligne gardée reste intacte (« … Objet relié : « Action SECRET-LIEE » ») ;
      la raison reste intacte (« … (ligne 4, ligne 99) »), la ligne 4 étant celle de l'objet caché.
11. **Révision v12** : **aucune sonde**, aucun essai rejoué. Vérifications par commande et par lecture : `git log`, `git diff --stat` et
    `git diff -U0 e7c7ed4d HEAD` (numéros de ligne, §1.11), `grep` du code et des essais intégrés, `git worktree list` et `git status`
    des trois arbres ouverts, recherche P-8 sur 24 branches, `check-overlaps.mjs` (code 2, « vérification incomplète »). Les essais de
    CF-E1a et de CF-E0 ont été exécutés par leurs tranches avant intégration (message de `dfbe8fc1` : « essais rouges à la tête puis
    verts, e2e, relecture adversariale approuvée » ; de `ef745ae6` : « unit-web, e2e, relecture adversariale approuvée ») ; cette
    révision ne les a pas rejoués.
12. **Révision v13 : trois sondes** [V], chacune dans une copie exportée par `git archive bedbb95e` sous
    `…/scratchpad/v13/sonde-tete`, `sonde-cf1a` et `sonde-e1b` (dépendances par `npm ci --ignore-scripts` dans `sonde-tete`, liées dans
    les deux autres) ; le dépôt n'est pas modifié :
    - **tête** : `npx vitest run` sur `connectors-usage-guard{,-catalogue,-carddav,-ldap,-feed,-git}.test.ts`,
      `connectors-acces-realignement.test.ts`, `connectors-equipe-constat.test.ts`, `tests/unit/connectors-contract.test.ts` et
      `providers-familles.test.ts` : **10 fichiers, 54 essais verts** ;
    - **CF1a** (essai jetable `zz-sonde-cf1a.test.ts`, contexte d'usage d'essai qui rend activable l'entrée d'un descripteur
      `essai-tickets`) : à la tête, une connexion `rest` « entrante » rangée est refusée par la règle 1 pour l'analyse, le test et la
      création (« Le connecteur « rest » n'est pas encore testé… »), **0 requête**. **Défaut injecté** « règle d'usage ouverte sans
      moteur » (`TREATED_REMOTE_KINDS` += `rest`, `TREATED_SOURCE_DIRECTIONS` = `['incoming']`) : l'analyse rend un résultat sans
      problème, `source` absent, après **un `GET` de l'adresse lue comme un fichier CSV** ; le test de connexion envoie un `PROPFIND` ; la
      création est refusée par la validation du fichier d'échange (« Le tableur d'échange est un fichier CSV ou un classeur Excel… »,
      `service.ts:683` à `bedbb95e`). D'où trois essais rouges de CF1a (§3.2) ;
    - **CF-E1b** : l'essai « cas négatif » (`connectors-acces-realignement.test.ts:362`) est vert à la tête ; **rouge** avec un crochet
      qui rend le projet de la première connexion du poste (Alpha : « promise resolved … instead of rejecting ») et **rouge** avec un
      crochet qui lit l'`id` de `connectors.getSync` comme un identifiant de connexion ; vert de nouveau, crochet rétabli.
13. **Finition 1 de la v13 : une sonde** [V], dans une copie exportée par `git archive bedbb95e` sous `…/scratchpad/v13/sonde-f1`
    (dépendances liées depuis `sonde-tete`), **retirée ensuite** ; le dépôt n'est pas modifié. Sources des essais et des prototypes gardées
    sous `…/scratchpad/v13/sources-f1/` : `sonde-f1-r7.test.ts`, `connectors-source-form.test.ts`, `sonde-f1-resource-url.test.ts`,
    `sonde-f1-r1-requete.test.ts`,
    `remote.proto.ts`, `descriptor.ts`, `descriptor-source.ts`, `source-choice.ts`, `RestSourceForm.tsx`, et les différences de
    `usable.ts`, `registry.ts`, `ConnectionForm.tsx` et `connectors-usage-guard.test.ts` (`*.diff`). Chaque défaut injecté a été rétabli :
    - **R-9** : règle 1 ouverte à `rest` et `TREATED_SOURCE_DIRECTIONS = ['incoming']`, les cinq attentes réécrites avec les motifs exacts
      du §2.18 : 17 essais verts sur 17 ; à la tête, ces cinq attentes rouges (motif de la règle 1), les 12 autres vertes ;
    - **R-7** : prototype minimal d'`exchangeTyped` (même boucle que `send`), serveur `node:http` qui lit le corps puis détruit la
      connexion : 9 essais verts. `PATCH`, `PUT`, `POST` ou `DELETE` ajouté à `RETRYABLE_METHODS` : le cas de cette méthode est rouge (deux
      envois reçus). Le cas sans échange préalable (forme de la v13) reste **vert malgré** « `PATCH` repris » (un seul `PATCH` reçu).
      « Reprise sans échange préalable » : le cas du premier échange est rouge. « Reprise retirée » : les cinq cas à précondition sont
      rouges. « Contrôle d'adresse retiré » : le cas d'une autre origine est rouge, et l'autre serveur reçoit `Authorization: Bearer jeton` ;
    - **R-10** (`resourceUrl`) : la valeur `../../../x` est encodée, l'adresse reste sous `/api/v4/` ; sans `encodeURIComponent`, rouge ;
    - **R-11** : fonctions pures et vue minimales ; à la tête, le fichier d'essai est rouge (module absent) ; avec les prototypes, 4 verts ;
      chacun des cinq défauts du §3.2 rend son cas rouge, les autres restent verts ;
    - **couches** : un `descriptor.ts` (noyau) qui importe `allowedUrl` de `remote.ts` fait échouer `node scripts/check-boundaries.mjs`
      (« la couche « core » ne peut pas importer « backend » », code 1) ; sans cet import, « conformes », code 0 ;
    - **R-1 et l'écran** : un essai d'intégration (`sonde-f1-r1-requete.test.ts`) importe `sourceCreateRequest` ; si `source-choice.ts`
      importe `registry.ts` (qui charge les sous-formulaires `.tsx`), `tsc -p tsconfig.node.json` échoue (types du navigateur absents) ;
      s'il n'importe que `src/core/**`, le contrôle de types passe et, à la tête, la requête est refusée par la règle 1, 0 requête ;
    - **mécanisme unique** : `availableDescriptors(session)`, `usageContextFor(session)`, `UsageContext.descriptorOf?` facultatif et
      `usage = usageContextFor(s)` au constructeur. `tsc -p tsconfig.node.json` et `tsc -p tsconfig.web.json` passent sans erreur ; les
      frontières sont conformes ; 12 fichiers et 152 essais sont verts (`connectors-usage-guard*`, `connectors-webdav`,
      `connectors-caldav`, `connectors.test.ts`, `tests/unit-web/connectors-*`).
14. **Finition 2 de la v13 : une sonde** [V], dans une copie exportée par `git archive bedbb95e` sous `…/scratchpad/v13/sonde-f2`, avec
    ses propres dépendances (copie de celles de `sonde-tete`, plus le binaire d'Electron 44.7.0, dont l'empreinte SHA-256 est celle de
    `node_modules/electron/checksums.json`), **retirée ensuite** avec ce binaire ; le dépôt n'est pas modifié. Point de départ : les
    prototypes de la sonde rf1 du relecteur (`…/scratchpad/v13/sources-rf1/sonde-rf1.diff`, sans la fiche). Sources et sorties gardées
    sous `…/scratchpad/v13/sources-f2/` (`sonde-f2.diff`, essais, sorties de chaque passage). Chaque défaut injecté a été rétabli :
    - **R-5** : `exchange` (enveloppe d'`exchangeTyped`) et boucle de pages minimale (`sources/rest.ts`, `maxBytes` = budget restant) ;
      l'essai remplace `exchange` par `vi.mock` (enveloppe qui note la borne et la taille rendue, puis appelle l'échange réel) ; serveur
      `node:http` de 50 pages de 1 Mio. Vert : 11 requêtes, bornes de 10 485 760, 9 437 195, … , 109 octets, refus « dépasse la taille
      maximale de 10 Mo ». Défaut « `maxBytes` par échange au lieu du budget restant », somme de `caldav.ts` gardée : le refus et le
      compte de requêtes restent verts, la borne est **rouge** (« échange 2: expected 10485760 to be 9437195 »). Défaut « aucun budget
      total » : **rouge** (« promise resolved { pages: 50, bytes: 52428291 } instead of rejecting ») ;
    - **R-12** (e2e : `node scripts/build.mjs`, puis `node scripts/run-e2e.mjs tests/e2e/connectors-sources.spec.ts`, sous `xvfb-run`) :
      vert à la tête ; vert avec le prototype du choix conditionnel de `ConnectionForm.tsx` ; **rouge** avec « choix rendu sans
      condition » (trois libellés au lieu de deux) ; **rouge** trois fois sur trois avec « genre proposé d'après le catalogue sans lire
      `activatable` ». Avec le prototype, `connectors.spec.ts`, `connectors-webdav.spec.ts` et `providers.spec.ts` restent verts (6 essais
      e2e sur 6, R-12 compris) ;
    - **R-11 d** : avec `vi.mock` de `descriptors/index.ts` (`PROVIDED_DESCRIPTORS = [ESSAI]`, `vi.hoisted`), 5 verts ; défaut
      « descripteurs fournis rendus sans lire le catalogue » : **rouge** (cas 4 et cas ajouté) ; sans `vi.mock`, le cas 4 de la
      finition 1 reste vert avec ce défaut, comme la relecture du tour 2 l'avait dit ;
    - **R-10** : `resourceUrl` refuse un segment « . » ou « .. » (valeur `..`, valeur `.`, deux valeurs `.` accolées) ; `...`, `a..b` et
      `%2e%2e` restent des valeurs ordinaires ; une base sans « / » final est construite sous `/api/v4/` ; la règle 6 rend un motif pour
      `..`. Défauts « seconde défense retirée de `resourceUrl` » et « `..` admis par la règle 6 » : chacun **rouge** sur son cas ;
    - **R-4 b** : base `…/api/v4` sans « / » final ; `exchangeTyped` vers `/api/v4evil/x`, `/api/v4/../v4evil/x` et
      `/api/v4/%2e%2e/v4evil/x` : `refused-url`, aucune requête ni jeton reçus ; `/api/v4/projects/x/issues` permise. Défaut « racine sans
      « / » final » (racine = chemin de base, comme pour CalDAV) : **rouge**, le serveur reçoit `Bearer jeton` ; racine de la tête (dossier
      du fichier) : **rouge** aussi ;
    - **contrôles** : `tsc -p tsconfig.node.json` et `tsc -p tsconfig.web.json` : code 0 ; `node scripts/check-boundaries.mjs` :
      « conformes », code 0 (le noyau n'importe que `src/core/**`, dont `contracts/errors`) ; 15 fichiers d'essai et 159 essais verts
      (`connectors-usage-guard*`, `connectors-webdav`, `connectors-caldav`, `connectors.test.ts`, `tests/unit-web/connectors-*` et les
      essais de la sonde).

### 1.9 Branches et arbres non intégrés (procédure P-8)

- 24 branches ont des commits absents de `HEAD`. Recherche
  `oauth|carddav|nextPageToken|rel="?next|confluence|gitlab|jira|trello|mediawiki|pagination|Retry-After|orphelin|orphan|resolveConnectorsAccessTarget|teamNotice|TeamNotice|writtenDuplicate|fixedKeys|settleReferences|settleCreations|foreignRef|refShape|refMatch|unlinkedByRef|'link'|premier rapprochement|first_synchronisation|inconnue pour ce type`
  sur les lignes ajoutées de `src/**` (`git diff HEAD...<branche>`) : **aucune correspondance** (rejoué en v8 à `dfacd919`, 24 branches, avec en plus `ldap|openapi|swagger|rss|atom feed|detectConnector|two-way|oauth|carddav|nextPageToken|dossier de récupération|recovery` : aucune correspondance) ; rejoué en v11 à `e7c7ed4d`, 24 branches, avec en plus `connector_remote_writes|applySource|setDirection|vcard-patch|If-Match|pendingLocal|commitWrites` : aucune correspondance).
- Arbres de travail (v7, à `a0d77cd4`) (lus par `git worktree list` et `GIT_OPTIONAL_LOCKS=0 git status`, sans
  modification) :
  - en cours : `.claude/worktrees/wf_63d42a67-728-1` (`e034ecd4`) : `realign-copie-chaque-cycle` (CS-1) —
    `sync/service.ts`, essai `sync-portee-copie-stable` ; `wf_63d42a67-728-2` (`e034ecd4`) : `fuites-historique-listes`
    — `access/service.ts`, essais ;
  - chantiers intégrés dont l'arbre reste listé : `wf_11fd408f-62e-1` et `-6` (`realign-magasin-sauvegardes`), `-2` et
    `-5` (`fuites-message-fournisseur`), tous deux intégrés par `90850a5c` ; `wf_3b489709-056-3`
    (`fuites-preparation-divergences`, quatrième tour, intégré par `f12c67eb`) ; `wf_58980922-ff9-3`
    (`sync-finance-portefeuille`, intégré par `5b755ca9`) ;
  - `scratchpad/audit/wt-q` (`d848508a`, 2026-10-14) : composant XLSB, aucun fichier des connecteurs ;
  - aucun ne touche les connecteurs (fichiers modifiés lus, et listes des patches `patches14`, `patches15`).
  - v8 : `realign-copie-chaque-cycle` est **intégré** (`41a6bc9a`, 2026-10-18) ; `fuites-historique-listes` reste en cours (`wf_63d42a67-728-2`) ; `git worktree list` montre aussi `wf_63d42a67-728-5` (`e034ecd4`) et `wf_bdcb406a-169-1` (`dfacd919`, verrouillé), dont l'objet n'est pas lu ici [O].
  - **v11, à `e7c7ed4d`** (`git worktree list`, `GIT_OPTIONAL_LOCKS=0 git status` et `git diff --cached`, sans modification) : trois
    arbres seulement. `wf_a5baaab1-a48-1` et `wf_a5baaab1-a48-3` (`dfacd919`) portent, indexées, les modifications de
    `fuites-historique-listes` (`access/service.ts` et sept essais `acces-fuites-*`) ; `-3` ne diffère de `e7c7ed4d` que d'une ligne
    de `access/service.ts` ; `-1` est un tour antérieur. Ce chantier est **intégré** par `e7c7ed4d`. `scratchpad/audit/wt-q`
    (`d848508a`) : XLSB, hors connecteurs. Les arbres `wf_63d42a67-*`, `wf_11fd408f-*`, `wf_3b489709-*`, `wf_58980922-*` et
    `wf_bdcb406a-169-1` ne sont plus listés. **Aucun chantier en cours connu** : les chantiers « lancés le 2026-10-17 » sont tous dits
    intégrés au registre (`REGISTRE…:408-448`) ; ceux du 2026-10-16 (`:332-406`) n'ont plus d'arbre, et leurs périmètres ne
    touchent aucun fichier des trois tranches prêtes ; les « actif » de la table pour CH-78 à CH-83, CH-86 et CH-87 sont périmés (commits
    d'intégration : en-tête, « Vérifié en v11 » ; §5, point 9).
  - **Ce que `fuites-historique-listes` change pour cette fiche** [V, code lu] : `connectors.analyse`, `apply`, `getSync` et `run`
    retirent pour un compte partiel les lignes liées à un objet qu'il ne lit pas ; les `warnings`, `problems`, `error` et `reasons`
    qui citent la référence (mot entier) ou le titre d'une ligne retirée sont remplacés par un seul message neutre
    (`access/service.ts:1219-1229`, `:1247-1260`, `:1346-1358`). Les **messages des lignes gardées** (`row.errors`,
    `row.warnings`) ne sont pas filtrés ; un **numéro de ligne** n'est jamais reconnu (sonde S-F, §1.8 point 10). Ses essais
    `acces-fuites-balayage-complet.test.ts` et `acces-fuites-charge-colonnes.test.ts` appellent ces méthodes : ils sont dans la
    suite de la tête et sont rejoués par CF-E1a, CF-E0 et CF-W (§3.2, §3.3).
  - **v12, à `4a291a08`** (`git worktree list`, `GIT_OPTIONAL_LOCKS=0 git status --short` dans chaque arbre, sans modification) :
    trois arbres de la coordination à `4a291a08`, **documentaires**, aucun fichier de code : `wf_b964e04b-303-1`
    (`docs/conception/COEDITION_LICENCES.md`, tranche T12 de `sync-documents`) ; `wf_b964e04b-303-2` (`docs/guide/03-methodes-studio.md`,
    `docs/guide/etats.md`, `tests/unit/guide-limites-uc08.test.ts`, tranche T8 de `uc08-visibilite`) ; `wf_b964e04b-303-3`
    (`docs/conception/CONNECTEURS_PRIORITES.md`, 210 lignes indexées, **tranche CF-C de cette fiche**). Les trois ont été refusées au
    second tour et sont « à reprendre » (`REGISTRE…:465-468`). Le document de CF-C dit lui-même qu'« aucune page primaire n'a donc
    été ouverte » (outil de lecture de pages sans résolution de noms) et que son choix est « provisoire jusqu'à la relecture des pages
    primaires » ; il n'est pas intégré et n'engage aucune tranche. `scratchpad/audit/wt-q` (`d848508a`) : XLSB, hors connecteurs.
    Recherche P-8 refaite sur les 24 branches non intégrées, lignes ajoutées de `src/**`, avec en plus `ldap|openapi|detectConnector|
    usageProblem|descriptor-source|exchangeRaw` : **aucune correspondance**.
  - **v13, à `bedbb95e`** (procédure P-8 de `docs/chantiers/controle/PROCEDURE.md`) : `git fetch --all --prune`, puis
    `git fetch --unshallow origin` (le clone de la session n'avait que 50 commits : sans base commune, toutes les branches semblaient non
    intégrées ; le décompte des 24 branches de la v12 venait d'un autre clone). Après cela, **14 branches distantes** ont des commits
    absents de `bedbb95e` (`git rev-list --count bedbb95e..<branche>`) : `origin/claude/cool-curie-c6snmd` (`26346832`, README),
    `claude/recette-windows` (sans base commune : rapports et captures de recette, aucun `src/`), `codex/register-one-windows-ci`,
    `codex/register-windows-qualification-2026-10-13`, `main`, `devin/1791574159-campagne-complementaire-linux`, les cinq
    `reprise/2026-10-14-*`, `codex/resolution-windows-x4` et `enamel-kepler`. `git diff <base> <branche> -- src tests` : aucune ne
    touche `src/` ; les essais touchés sont ceux de la qualification Windows (`tests/fixtures/*windows*`, `tests/formats-excel/`,
    `tests/install-audio/`, `tests/odb-fonts/`, `tests/one-preparation/`, `tests/windows-startup/`), sauf **`enamel-kepler`**
    (`c2a82608`, 2026-10-07) qui modifie `tests/e2e/connectors-mail.spec.ts` (motif `EXAMINE` accepté avec ou sans guillemets) : la
    même ligne est déjà à la tête (`connectors-mail.spec.ts:59`). Recherche des fonctions des tranches à construire (`exchangeTyped`,
    `descriptor-source`, `availableDescriptors`, `paging`, `rate-limit`, `Retry-After`, `RateLimit`, `nextPageToken`, `rel="next"`,
    `RestSourceDescriptor`, `usageProblem`, `capabilities`, `oauth`, `carddav`, `ldap`, `openapi`, `feed`, `rekeyLinks`, `setDirection`,
    `connector_remote_writes`, `vcard-patch`, `commitWrites`, `connector-draft`, `ask.ts`, `consent.ts`) sur les lignes ajoutées de
    `src/**` : **aucune correspondance**. Branches des domaines voisins : `claude/chantier-sd-documents`, `-uc08-visibilite` et
    `-ap-assistants` n'existent pas au dépôt (prévues) ; les tranches lancées de ces domaines (`sd-T2c`, `sd-T3a`, `uc08-E2`,
    `uc08-ACC-1a`, `ap-T0`, `uc08-T8b`, `uc08-RO-1`) ne sont visibles qu'au registre : aucune branche ni arbre poussé ; leurs fichiers
    sont ceux que le registre leur attribue (§3.5). `git worktree list` : l'arbre principal seul. `check-overlaps.mjs --chantier CF` :
    code 2, « vérification incomplète » (sept branches `codex/corrections-*` introuvables ; la fiche n'a pas de section « Fichiers
    attribués » ; la liste des fichiers des tranches prêtes est après le §3.5, sous un autre titre, point 52 du §5).
- **Conclusion** [V, limitée] : aucune implémentation des familles manquantes, d'OAuth, d'une règle de lien orphelin,
  d'unicité des références, d'un rapprochement explicite ni d'un traitement des références inconnues dans les branches
  et arbres accessibles. Les branches de sept chantiers (dont IDENTITE et DATA) sont inaccessibles [O] (contrôle des
  chevauchements : code 2, « vérification incomplète », annexe I8).

### 1.10 Ce qui manque face aux textes

1. Connaissance et Développement (R-26) : aucun connecteur.
2. Gestion de projet « vers des outils » (R-18) : fichier seulement.
3. Moteur : pas d'enregistrements par API, ni pagination, ni quotas, ni budget mémoire total.
4. « authentification selon les APIs » (R-26) : pas d'OAuth.
5. « modules ajoutables sans modifier le cœur » (R-26) : aucun outil ne s'ajoute sans nouvelle version du produit, et
   aucune extension ne peut apporter un connecteur (§1.7). Le sens de « cœur » est fixé par **D-CF-10 [D]** : création assistée d'un connecteur, validée par l'administrateur, et code par les extensions après X4 (§2.22).
6. « catalogue concret vérifié » (R-30) : la définition validée exige l'application assemblée, un parcours réel et la
   recette Windows ; elle exclut « un test simulé » (`DELIVERY_PLAN.md:5`). Aucun connecteur n'a passé la recette
   Windows sur l'application installée (`STATUS.md:86`). **D-CF-1 = A [D]** tranche pour les connecteurs : un essai contre un serveur simulé, dans l'application assemblée, avec la recette Windows, suffit (§2.23).
7. Mode équipe (D-12, D-13) : écritures non répliquées, perdues au réalignement, référence différente selon le poste,
   rattachement par référence et écrasement local, avec ou sans réalignement, références réécrites en croix (§1.5,
   U6).
8. Garde d'usage (§1.2) : l'activation n'est contrôlée qu'à la création. **Fermé par CF0** (`5b6cd1a6` : règle d'usage à chaque usage, §2.18).
9. « conflits » (R-26) : une référence en double, écrite par le connecteur lui-même, réécrit un objet par défaut
   (§1.4) ; une ligne sans lien réécrit l'objet que sa référence désigne sur ce poste, par défaut et par politique,
   même s'il s'agit d'un autre objet (§1.4, E6 ; §1.5, P, Q) ; une ligne écrite ailleurs dont la référence est
   inconnue ici est créée par défaut et par politique, et sa référence réécrite : l'autre poste ou l'autre espace
   réécrit alors ses objets par lien (§1.4, EU6 ; §1.5, U6) ; deux espaces qui relient un même fichier pour des types
   différents créent un objet de plus à chaque tour (§1.4, X7). Défauts du parcours « fichiers » déjà livré. **Étendu en v8** : entre deux espaces de méthodes différentes, la création est même appliquée par politique (X7m).
10. Sens des échanges (D-CF-5) : aucun connecteur d'outil n'écrit vers un outil par API ; le contrat des sources est « entrant » seulement (§2.3).
11. LDAP (D-CF-7) : aucun code ; entrée `ldap` « conçu » (`catalog.ts:101`) ; aucun composant LDAP déclaré dans `package.json` [V]. Lecture seule en v1 (Q-CF-A [D]).
12. Création d'un connecteur à partir d'un nom ou d'un lien (D-CF-10) : aucun mécanisme de détection, d'assistant ni de validation par l'administrateur ; à la sortie, avec les extensions et l'assistant (Q-CF-C [D]).
13. Dossier de récupération (D-SD-9) : en conception dans `sync-documents` (T3c) ; les refus de `connectors.commitWrites` (CF8) devront y entrer.
14. « vérifié » (D-CF-1, Q-CF-B) : aucun connecteur n'a d'attribut de vérification ni de libellé qualifié ; le seul libellé `verified` dit « vérifié sur un compte réel » (§2.23).

### 1.11 Tranches intégrées depuis la v11 (v12) [V, tête `4a291a08`]

**CF-E1a** (`dfbe8fc1`, « Connecteurs : rapprochement sûr et références uniques (UC-39, tranche CF-E1a) ») : `connectors/service.ts`,
`src/core/connectors/policy.ts`, `src/core/connectors/spreadsheet.ts`, `contracts/api/connectors.ts` (une ligne),
`renderer/features/connectors/labels.ts` ; essais nouveaux `tests/unit/connectors-lien-orphelin.test.ts`,
`tests/integration/connectors-lien-orphelin.test.ts`, `connectors-references-uniques.test.ts`, `connectors-lecteur-partiel.test.ts`,
`tests/e2e/connectors-rapprochement.spec.ts` ; `tests/unit/connectors-policy.test.ts` étendu. Relu au code :
- `spreadsheet.ts` : `replacesId` (l. 161, posé l. 1134), `fixedKeys` (l. 176), forme des références de la méthode locale
  (`refShape`, l. 350), `refMatchRow` (l. 502, définie l. 809), `foreignRefRow` (l. 575, définie l. 793), `settleReferences`
  (l. 631), `settleCreations` (l. 722), `explainCreationClashes` (l. 770), `writtenDuplicateKeys` (l. 839) ;
- `policy.ts` : `VerdictContext` avec `replacingCreations?` et `writes?` (l. 35), `policyVerdict` (l. 73), raison R3 h (l. 89),
  « Rien n'est écrit : … signalée(s) ou en erreur … » sans liste (l. 97), règle d'avant si `writes` est absent (l. 91) ;
- contrat : `CONNECTOR_ROW_DECISIONS` contient `link` (`contracts/api/connectors.ts:113`) ; journal des contrats écrit
  (`docs/CONTRACTS.md`, entrée du 2026-10-19, commit `4a291a08`) ;
- essais : X7m cas 1 à 4 (`connectors-references-uniques.test.ts:198-247`), U7b (`connectors-lien-orphelin.test.ts:313`), lecteur
  partiel (`connectors-lecteur-partiel.test.ts:32`), Pol8 et Pol9 (`connectors-policy.test.ts:194`, `:203`).

**CF-E0** (`ef745ae6`, « Connecteurs : affichage factuel en équipe et lignes signalées (UC-39, tranche CF-E0) ») : `team-notice.ts`
(`teamNotice`, l. 30-35), `TeamNotice.tsx`, `pending-rows.ts` (`pendingRows` l. 35, `nothingToDoMessage` l. 62, `policyPendingMessage`
l. 72), `SyncPanel.tsx` (bandeau l. 122, message l. 226), `ConnectionAccess.tsx` (bandeau l. 158, compte rendu l. 178), `MailPanel.tsx`
(bandeau l. 310) ; essais `tests/unit-web/connectors-equipe-bandeau.test.ts`, `connectors-lignes-signalees.test.ts` (cas du lecteur
partiel l. 125), `tests/e2e/connectors-equipe-bandeau.spec.ts`, `connectors-lignes-signalees.spec.ts`,
`tests/integration/connectors-equipe-constat.test.ts` (témoin : E1 à E3 l. 126, X l. 152, R1 à R4 l. 180, M1 à M3 l. 217).

**Ce qui n'a pas suivi** [V, `grep`] : aucune ligne de `docs/coordination/ECARTS.md` sur le rapprochement par référence, les références
en double ou le mode équipe des connecteurs (EC-41 ne parle que des connexions à des outils) ; la ligne UC-39 de `docs/STATUS.md:86` ne
porte pas la réserve « hors mode équipe » ; `docs/guide/12-connecteurs-assistants.md` ne contient ni « Relier la ligne » ni
« rapproch ». Ce sont des documents de la coordination (§3.5, règle des documents ; §5, points 12 et 14).

**Numéros de ligne à `4a291a08`** des références qui servent aux tranches à construire (les sections historiques gardent ceux de leur
tête) [V, `grep` et `git diff -U0 e7c7ed4d HEAD`] :
- `connectors/service.ts` : `INCOMING_MANUAL` l. 293 (gardes l. 452, 546, 985) ; `inFlight` l. 348 ; `scopeOf` l. 390-395 (`remote` et
  `config`, l. 394) ; `stateSha` l. 489 ; appels de `policyVerdict` l. 553 et 1302 ; contrôle CalDAV l. 659 ; fichier déjà relié
  l. 671-678 ; contrôle d'activation à la création l. 743 ; `assertWritable` l. 750 et 807 ; `nothingToDo` l. 1122 ; empreinte
  publiée l. 1207-1213 ; `applyRemote` l. 1241-1287 (« Rien n'a été modifié », l. 1280) ; liens l. 1471-1472 ; `refusals` l. 1528 ;
- `spreadsheet.ts` : `mode` l. 112 ; `unreadable` l. 123 ; `planSheetSync` l. 292 ; objets ajoutés au fichier en mode fichier
  (`incoming ? [] : typeItems`, l. 531 ; défaut `add`, l. 539-540) ; comparaison d'un champ l. 945-973 (valeurs égales l. 945-946 ;
  « encore jamais synchronisé », le maître l'emporte, l. 947-954 ; conflit l. 958 ; maître « la source » l. 966-969, la v12 et la v13 écrivaient 965-968 ; maître
  « Project OS » qui écrase un changement du seul fichier, l. 969-973) ; `linkOp` `set` l. 1045 ;
- `src/backend/modules/types.ts` : `ModuleContext` l. 100 ; `writeForms` l. 349 ; `StationCopiesPorts` l. 479 ; `BackendModule`
  l. 702 ; `resolveAccessTarget` l. 754 (l. 728 à `e7c7ed4d`) ; `stationCopies?` l. 772 (la v12 et la v13 écrivaient 771) ;
- `access/service.ts` : `projectOfEntity` l. 442 (l. 293 à `a0d77cd4`) ;
- `SyncPanel.tsx` : « dernier état » l. 277 (l. 259 à `e7c7ed4d`) ;
- inchangés depuis `e7c7ed4d` : `contracts/api/connectors.ts` (hors l. 113), `connectors/index.ts` (`replication` l. 33-37,
  `createHandlers` l. 43, catalogue l. 56), `remote.ts`, `access/catalog.ts`, `sync/service.ts`, `catalog.ts`.
- (v13) Ces numéros valent encore à `bedbb95e` pour `spreadsheet.ts`, `types.ts`, `access/service.ts`, `remote.ts`, `access/catalog.ts`,
  `sync/service.ts` et `SyncPanel.tsx` (fichiers inchangés depuis `4a291a08`) ; ceux de `connectors/service.ts`, `index.ts`, du contrat
  et de `catalog.ts` ont changé avec CF0 et CF-E1b : voir le §1.12. Finition 1 (relecture v13, défaut 5) : « maître « la source » » et
  `stationCopies?` corrigés ci-dessus, déjà faux à `4a291a08`.

### 1.12 Tranches intégrées depuis la v12 (v13) [V, tête `bedbb95e`]

**Commits** [V, `git log --oneline 4a291a08..bedbb95e`, `git show --stat`] : `da565878` (CF-C, note seule), `fcb702ee` (ligne CF-C de
`docs/coordination/REGISTRE_DECISIONS.md` ; la consigne de révision la situait dans `DECISIONS.md` : c'est le registre des décisions de
la coordination), `337d1507` (fiches assistants v8 et connecteurs v12), `583f3d9c` (moment A de CF0 et CF-E1b : statuts de CH-78 à
CH-87 et CH-102 corrigés au registre, ce qui ferme le §5 point 9 pour ces chantiers), `5b6cd1a6` (CF0), `43d0b2ad` (CF-E1b), `c48c2955`
(journal, statut, registre), `12395101` (moment A d'`ap-T0` ; demandes O-4 et O-10 « transmises »), `cdd64cdc`, `b1806751`, `52339cf8`,
`59802924`, `01edd399` (fiches et décisions des autres domaines, sans fichier des connecteurs), `bedbb95e` (sessions de domaine ;
section CF de `DECISIONS.md` créée, vide) ; et, avant `da565878`, `f0a70fff` (tranche sd-T12 : `docs/conception/COEDITION_LICENCES.md`,
documentaire) et `989041f2` (tranche uc08-T8 : `docs/guide/03-methodes-studio.md`, `docs/guide/etats.md`,
`tests/unit/guide-limites-uc08.test.ts`, hors connecteurs). **16 commits** (finition 1 : la v13 en listait 14, relecture v13, défaut 5).

**CF0** (`5b6cd1a6`, « Connecteurs : contrat commun des familles, règle d'usage et catalogue par outil (UC-39, tranche CF0) »),
45 fichiers. Message : « Essais : 28 rouges sur 32 à la tête ; règle 5 et gestes permis prouvés par défauts injectés. Relectures adverses
approuvées (construction, finitions). » Relu au code à `bedbb95e` :
- `src/backend/modules/connectors/usable.ts` (nouveau, 99 lignes) : `TREATED_REMOTE_KINDS` (l. 29, `webdav` et `caldav`),
  `TREATED_SOURCE_DIRECTIONS` (l. 31, vide), `UsageContext` (l. 34-39 : `activatable`, `entryOfDescriptor`), `DEFAULT_USAGE_CONTEXT`
  (l. 41-44 : `entryOfDescriptor` rend toujours `null`), motif commun « Rien n'est lu ni écrit. » (l. 46), `usageProblem` (l. 56-99 ;
  règle 1 l. 61-64, règle 2 l. 66-77, règle 3 l. 79-83, règle 4 l. 85-88, règle 5 l. 90-97). La règle 6 n'existe pas (CF1a) ;
- `src/backend/modules/connectors/service.ts` (1 751 lignes) : import l. 78 ; paramètre `usage` du constructeur l. 355 ;
  `assertUsable` l. 363-367, appelé dans `testRemote` (l. 448), `setPolicy` (l. 467), `analyseAny` (l. 556), `run` (l. 563),
  `analyseFull` (l. 997, seconde défense), `applyAny` (l. 1256) ; `create` juge les valeurs demandées (l. 760-763) ; `update` après
  fusion (l. 850-856) ;
- `migrations.ts` : `connectors.0006_barriere_familles` (l. 166-178, index seul) ; empreinte figée `tests/unit/migrations-frozen.test.ts:237` ;
- contrat (`contracts/api/connectors.ts`, 683 lignes) : `spreadsheetConfigSchema.direction` (l. 88, `z.literal('incoming')`),
  `REMOTE_KINDS` (l. 144), `RemoteKind` (l. 145), `SOURCE_REMOTE_KINDS` (l. 147), `remoteConfigSchema` (l. 155) et `source` (l. 172-179),
  `ConnectorSourceReading` (l. 477-486), `ConnectorAnalysis.source?` (l. 491) ; journal écrit (`docs/CONTRACTS.md:425`) ;
- catalogue : `src/core/connectors/catalog.ts` (84 lignes : `ConnectorCatalogDescriptor` l. 34-54 dont `alsoFamilies?` l. 39 et
  `descriptor?` l. 53, la v13 écrivait l. 33-54 et l. 38 ; `BY_TOOL` l. 57-73 ; `connectorStatusLabel` l. 77-79 ; `connectorActivatable` l. 81-84) et un fichier par outil
  sous `src/core/connectors/catalog/` (15 fichiers ; `gitlab.ts` et `notion.ts` sans entrée ; les rangs combinés `github-gitlab` et
  `confluence-notion` sont dans `github.ts` et `confluence.ts`). **Les références « `catalog.ts:100-107` » des sections antérieures
  désignent désormais ces fichiers** ;
- écrans : `sources/registry.ts` (`REMOTE_KIND_SLOTS`, `remoteKindSlot`) et cinq sous-formulaires vides (`RestSourceForm.tsx` rend `null`) ;
  `ConnectionForm.tsx` (état `remoteKind` typé l. 61, emplacement du sous-formulaire l. 64, envoi de `source` l. 184 ; choix du
  protocole **codé pour WebDAV et CalDAV seulement**, l. 259 et l. 263) ; `ConnectorsPage.tsx` (libellé l. 163, `PagesPanel` l. 218) ;
  `providers/connector-families.ts` (`groupConnectorsByFamily`, l. 30) et `ProvidersPage.tsx` (un `tbody` par famille, l. 315) ;
- essais : `connectors-usage-guard.test.ts` (211 lignes), quatre fichiers par genre, `connectors-usage-guard-catalogue.test.ts` (règle 5)
  et les outils communs `connectors-usage-guard-commun.ts` (`useGuardEnvironment` l. 71 avec `usage` injectable, `storeSource` l. 123,
  `expectRefusedEverywhere` l. 136) ; `tests/unit/connectors-contract.test.ts`, `providers-familles.test.ts` ; témoins « conçu » réécrits.
- **finitions livrées** (relecture de la tranche ; registre l. 498 : « essais de la règle 5, des gestes permis ») : la règle 5 a son
  essai capable d'échouer (`connectors-usage-guard-catalogue.test.ts`, entrée `webdav` rendue « conçue » par le contexte d'usage) ;
  les gestes permis (`setSecret`, `clearSecret`, `getSync`, lecture, retrait) sont vérifiés sans requête (`expectRefusedEverywhere`) ;
  l'appel de `analyseFull` est écrit « seconde défense » ; numéros d'`INCOMING_MANUAL` corrigés à `583f3d9c` ; description « un seul
  `GET` » corrigée au §3.2 et au §3.5 ; préalables de coordination repris dans la ligne de CF0.

**CF-E1b** (`43d0b2ad`, « Connecteurs : accès après réalignement par le crochet resolveAccessTarget (UC-39, tranche CF-E1b) »),
5 fichiers. Message : « Vérification de l'assemblage (CF0 + CF-E1b) : suite complète 5 280 réussis, 4 échecs d'environnement
(extensions-x3 : 30/30 avec TMPDIR par défaut ; formats-matrix : composant ODB absent) ; e2e providers, connectors* : 10/10. » Relu :
- `src/backend/modules/connectors/access.ts` (nouveau, 63 lignes) : `CONNECTION_BY_ID` (l. 30-41, dix méthodes), `connectors.syncs`
  (`connectionId`, l. 43), `connectors.getSync` (connexion de la trace, l. 45, l. 56-58), `resolveConnectorsAccessTarget` (l. 47-63) ;
  toute autre méthode rend `undefined` ;
- `connectors/index.ts` : import l. 13, `resolveAccessTarget` l. 26 ; d'où `replication` l. 35-39 (`uncapturedMethods` l. 38),
  `createHandlers` l. 45, catalogue l. 58-59 (v12 : l. 33-37, 43, 56) ;
- essais : `tests/integration/connectors-acces-realignement.test.ts` (457 lignes : C étendue l. 155, H1 l. 208, Z l. 229, C l. 253,
  P6 l. 277, U7 l. 300, Q7 l. 325, **cas négatif « autre projet » l. 362**, défense en profondeur l. 396-404) ;
  `connectors-equipe-constat.test.ts` (R1 à R4 l. 180, R4 inversé : analyse permise).
- **finitions livrées** (registre l. 498 : « cas Q7, crochet restreint aux méthodes à identifiant de connexion ») : Q7 au rôle
  « collab » ; le crochet ne lit `id` ou `connectionId` que pour les méthodes dont la règle porte sur lui ; essai qui confronte ces
  listes aux règles du catalogue d'accès.

**CF-C** (`da565878`, note `docs/conception/CONNECTEURS_PRIORITES.md`, 224 lignes ; approuvée au tour 4, réserves mineures au §11 de
la note) [V, lu] :
- **ce qu'elle décide** [C, choix réversible de la coordination] : CF1b = GitHub (tickets d'un dépôt) ; CF2 = Jira Cloud (CF2-1), GitLab
  (CF2-2), Trello (CF2-3), dans cet ordre ; CF4 = Confluence Cloud, puis Notion (rang par adéquation) ; CF6 = Microsoft Planner (tâches,
  Graph REST, descripteur) et Google Agenda (événements, **CalDAV**, `caldav.ts`) ; messages et fichiers hors CF6 v1 ; **aucune
  écriture n'est décidée** (« c'est l'affaire des sous-lots d'écriture de CF-W ») ;
- **ce qui reste ouvert** (§9 de la note) : **O-1** « à faire avant CF1b, CF2, CF4 ; aucune construction ne part avant » : relire les
  pages primaires (la session de la note n'a résolu aucun nom de domaine) ; O-2 conditions et licences des API ; O-3 Jira et Confluence
  Data Center ; O-5 usage de Planner et de Google Agenda ; O-6 Google Workspace et SharePoint comme cibles de publication ; réserves du
  §11 (forme d'en-tête de Trello que le descripteur refuse ; `Authorization: Bearer` admis par GitLab) ;
- **conséquences pour les tranches qui « attendaient CF-C »** :
  - CF1b, CF2, CF4 : la condition « CF-C intégrée » est remplie ; reste **O-1** (coordination ou session CF depuis un poste qui résout
    les noms, pas une question du propriétaire), puis leurs dépendances propres (CF1a, CF-T ; CF0 pour CF4) ;
  - CF7 : la note ne choisit rien pour Git (protocole commun) ; **CF7 n'attend plus CF-C**, seulement CF1a et CF-T ;
  - CF6 : premières ressources fixées ; Planner par descripteur REST suit CF5 ; **Google Agenda par CalDAV exige OAuth sur CalDAV**,
    que le §2.7 refuse (« `oauth2` … jamais pour WebDAV ni CalDAV ») : point technique 50 du §5 ;
  - sous-lots d'écriture REST de CF-W et CF-W2 : l'outil du premier sous-lot est celui de CF1b (GitHub), puis Jira ; ils suivent CF-W et
    héritent d'O-1 par CF1b ;
  - CF2-3 (Trello) : en-tête `Authorization: OAuth oauth_consumer_key=…, oauth_token=…` refusé par le descripteur v1 (`headers` « jamais
    Authorization », `auth` limité à `bearer`, `basic`, `oauth2`) : point 51 du §5 ;
  - les numéros de ligne de la fiche cités par la note (« §3.3, l. 2417-2442 », etc.) sont ceux de la v12.

**Numéros de ligne à `bedbb95e`** des références qui servent aux tranches à construire (relus par `grep -n` et lecture) :
- `connectors/service.ts` : `INCOMING_MANUAL` l. 294 (gardes l. 468 `setPolicy`, 564 `run`, 707 validation, 1012 `analyseFull`, 1321
  application par politique) ; `inFlight` l. 349 ; `assertUsable` l. 363-367 ; `remoteOf` l. 371-373 ; `secretOf` l. 390-396 ; `scopeOf`
  l. 404-409 ; `testRemote` l. 446-460 (`remoteProbe` l. 453) ; `writeAccount` l. 485 ; `stateSha` l. 505-507 ; `snapshot` l. 542-552
  (`remoteProblems` l. 546, `remoteGet` l. 548) ; `analyseAny` l. 554-558 ; `run` l. 561 ; `config` l. 595 ; `validate` l. 672-716
  (format du fichier d'échange l. 683, fichier déjà relié l. 689-696, sens entrant de l'agenda l. 706-713) ; `create` l. 747-806
  (règle d'usage l. 760-763, `assertWritable` l. 768) ; `update` l. 807 (règle d'usage l. 850-856, `assertWritable` l. 825) ;
  `analyseFull` l. 994-1243 (lecture du tableau l. 1029-1043, `planSheetSync` l. 1044-1058, mode `calendar-incoming` l. 1048,
  `refusals` l. 1068, `nothingToDo` l. 1149-1156, empreinte publiée l. 1234-1241) ; `applyAny` l. 1253-1259 ; `applyRemote`
  l. 1270-1318 (« Rien n'a été modifié » l. 1309) ; `applyCore` l. 1320 (empreinte comparée l. 1325-1327) ; liens l. 1500-1501 ;
  `refusals` l. 1557 ;
- `connectors/remote.ts` (inchangé, 249 lignes) : `remoteProblems` l. 35-48 ; `headers` l. 50-58 ; `allowedUrl` l. 71-85 ;
  `RETRYABLE_METHODS` l. 106 ; `send` l. 125-151 (textes l. 128, 142, 148) ; `httpProblem` l. 154-163 ; `remoteGet` l. 169 ;
  `remotePut` l. 181 ; `remoteProbe` l. 224 ;
- `connectors/usable.ts` : ci-dessus ; `connectors/index.ts` : ci-dessus ;
- `src/core/connectors/spreadsheet.ts` (inchangé, 1 385 lignes) : `SheetInput.mode` l. 112 ; `unreadable` l. 123 ; `planSheetSync`
  l. 292 (`incoming` l. 294, contrôle `UID` l. 298, table illisible l. 308) ; objets ajoutés au fichier l. 531 ; `needsId` l. 989 ;
  statut d'une ligne entrante l. 1046 ; création en mode entrant l. 1107-1139 ; comparaison d'un champ l. 945-973 ;
- contrat : ci-dessus ; `CONNECTOR_MAX_BYTES` l. 40 ; `calendar.direction` l. 94 (sortant) et l. 110 (entrant) ;
  `CONNECTOR_ROW_DECISIONS` l. 121 ; `WEBDAV_AUTHS` l. 133 ; `ConnectorFieldChange` l. 401 (`project`, `file`, `result` l. 407-409) ;
  `ConnectorRowStatus` l. 431 ; `ConnectorSyncRow` l. 433 ; `ConnectorAnalysis` l. 488 (`file.format` : `'csv' | 'xlsx' | 'ics'`) ;
  `ConnectorPolicyRun` l. 577 ;
- inchangés depuis `4a291a08` : `types.ts` (`resolveAccessTarget` l. 754, `stationCopies?` l. 772, la v13 écrivait 771), `access/targets.ts` (l. 222,
  231-232, 240-246), `access/service.ts` (`projectOfEntity` l. 442), `caldav.ts` (budget l. 160-168), `ics.ts`, `policy.ts`.

---

## 2. Conception

### 2.1 Principes [P]

- Réutiliser le moteur existant : correspondances, maître par champ, analyse sans écriture, empreinte, application
  confirmée, trace, politique RC-04. On ajoute des **sources** et une **publication**.
- Standards d'abord, puis **descriptions** (données, sans code) pour les API REST.
- Lecture d'abord, sens choisi par l'administrateur (D-CF-5 [D]) : tickets et contacts en **lecture seule par défaut**, **deux sens activables par connexion** (CF-W, §2.21), publication seule vers un wiki. Une source en lecture seule est maîtresse de ses champs et rien n'est écrit vers elle.
- Un connecteur créé par la personne (détection, assistant IA) ou apporté par une extension est **validé par l'administrateur avant usage** et « conçu » jusqu'à un test de connexion réussi et tracé (D-CF-10, D-CF-11 ; §2.12, §2.22).
- Rien d'activable sans essai, et **rien d'utilisable qui ne soit contrôlé à chaque usage** : un genre ou un sens que
  la version ne traite pas est refusé partout, avant toute requête (§2.18, dès CF0).
- **Références uniques et rapprochement sûr** (§2.11, CF-E1a) :
  - une ligne reliée est rapprochée de l'objet de son lien, par sa clé : la protection est donc de ne jamais
    réécrire, sans choix, une référence qu'un autre poste ou un autre espace a pu écrire ;
  - une clé ambiguë (portée par plusieurs lignes, ou dont le seul lien est orphelin) n'est rapprochée de rien ;
  - hors première synchronisation, un rapprochement par référence et la création d'une référence de forme Project OS
    **de la méthode locale** inconnue ici n'écrivent rien sans le choix explicite de la personne, et jamais par politique ; **aucune création qui réécrirait un identifiant non vide n'est appliquée par politique** (R3 h, v8) ;
  - le connecteur n'écrit jamais dans le fichier une référence que porte une autre ligne après l'application, même
    quand une ligne est annulée après le plan ;
  - les contrôles restent bornés : une seule simulation des écritures du noyau par analyse ; le reste en temps
    linéaire.
- Une version ancienne ne doit pas pouvoir lire une forme nouvelle comme une ancienne (§2.19).
- Rien n'est perdu en silence en équipe : tant que les écritures ne sont pas répliquées, l'écran le dit (CF-E0).
- Aucune dépendance nouvelle pour CF0 à CF5, CF-T, CF-S, CF-D, CF-W, CF3, CF4 : `fetch`, `node:crypto`, `node:http` suffisent. CF3b (LDAP) et CF-F (analyse XML) **évaluent d'abord leur composant** (licence, maintenance, redistribution) avant adoption.

### 2.2 Trois schémas d'échange

| Schéma | Sens | Moteur | Familles | Persistance |
|---|---|---|---|---|
| A. Fichier d'échange (existant) | deux sens, maître par champ | `planSheetSync` | Gestion de projet (fichier), Fichiers, Agendas | `connector_connections` (propre au poste) |
| B. Source d'enregistrements entrante [P] | outil → Project OS | `planSheetSync`, mode entrant généralisé | Développement, Gestion de projet (API), Contacts (CardDAV, LDAP), flux RSS et Atom ; Microsoft 365 et Google (CF6) | `connector_connections` : `kind = 'spreadsheet'`, `transport = 'webdav'` (« réseau »), `remote.kind = 'rest' \| 'carddav' \| 'git' \| 'ldap' \| 'feed'`, `spreadsheet.direction: 'incoming'` (lecture seule, défaut) ou `'both'` (deux sens, choix de l'administrateur, CF-W, `rest` et `carddav`) ; pas de colonne nouvelle |
| C. Publication [P] | Project OS → outil | plan pur `planPages` | Connaissance | tables `connector_page_*`, migration nouvelle |

Pourquoi B sans colonne nouvelle [V et P] : les CHECK figés interdisent un nouveau genre ou transport ; reconstruire
`connector_connections`, référencée par `connector_links` et `connector_syncs`, est impraticable ; CalDAV a ouvert la
voie (`transport = 'webdav'`, protocole dans `remote.kind`). Conséquence : le seul moyen de distinguer une source d'un
fichier WebDAV est `remote.kind`, d'où l'équivalence du §2.18.

**Ce que faisait une version antérieure à CF0 d'une connexion `rest`** [V, annexes E et G3 ; sonde de la relecture v12] : elle la
lisait comme du WebDAV (`service.ts:336-338`, `:722` à `a0d77cd4`). Le test envoyait `PROPFIND`. L'analyse faisait **un seul `GET`** et
lisait le corps comme un tableur. Avec un corps lisible comme tableur, l'application en deux sens envoyait `PUT` (G3 : `GET, GET, PUT`
pour l'analyse suivie de l'application ; U3). D'où la règle d'usage (§2.18) et la barrière de version (§2.19), **intégrées avec CF0**
(`5b6cd1a6`) : à `bedbb95e`, une telle connexion est refusée partout, 0 requête (`connectors-usage-guard.test.ts:70`, vert ; §1.8
point 12). Une version antérieure à CF0 refuse d'ouvrir un espace qui porte la barrière (`WORKSPACE_TOO_NEW`).

### 2.3 Source d'enregistrements entrante (schéma B) [P ; V pour ce que CF1a a construit, finition 3]

(Finition 3) Les paragraphes marqués [V] ci-dessous décrivent le code de CF1a (`4cd5738a..ec0ea5d3`, relu à `1e6f63f7` par la
relecture adverse 4, approuvée, et par cette finition) ; les autres restent des propositions pour les tranches suivantes.

**Configuration** : `spreadsheetConfigSchema.direction?: 'incoming'` (champ nouveau du **tableur** ; CF-W y ajoute `'both'`, §2.21). La règle d'usage (§2.18) impose l'équivalence : une connexion `rest`, `carddav`, `git`, `ldap` ou `feed` a toujours `spreadsheet.direction` égal à une valeur **traitée par la version** (`incoming`, puis `both` pour `rest` et `carddav` seulement) ; en `incoming`, tous ses maîtres valent « la source » (`master: 'file'`) ; `spreadsheet.direction` n'existe sur aucune autre connexion de tableur. Refus à la création, à la modification et à chaque usage. La colonne des identifiants est celle de l'identifiant distant.

`calendar.direction` est un autre champ, déjà au contrat (`'outgoing'` facultatif pour l'agenda sortant, `'incoming'`
pour l'agenda ICS entrant, `contracts/api/connectors.ts:94,110` à `bedbb95e`). Il n'est pas touché et reste hors de la règle 2 du
§2.18 : l'agenda entrant local reste permis, avec ses gardes actuelles (`INCOMING_MANUAL`, constante `service.ts:294` à `bedbb95e` ;
gardes l. 468 politique, 564 exécution, 707 validation, 1012 analyse, 1321 application par politique ; relus en v13 : CF0 a décalé les
numéros de `583f3d9c`, eux-mêmes corrigeant ceux de la v12, mineur 2 de la dernière relecture).

**Moteur** : `SheetInput.mode` (`spreadsheet.ts:112` à `bedbb95e`, aujourd'hui `'calendar-incoming'` seul) reçoit la valeur
`'incoming'` (type interne), avec la clé donnée par la configuration ; `'calendar-incoming'` reste `'incoming'` plus le contrôle de
`UID` (l. 298). L'agenda entrant garde `UID`. Ses essais sont rejoués (`connectors-calendar-import.test.ts`). Détail de construction :
§3.2, CF1a.

**Identité** : identifiant distant exact, jamais rapproché par titre ni par référence. Un enregistrement absent est
signalé, jamais supprimé. La liste est lue sans filtre d'état (par exemple `state=all`). Les règles R1, R2 et R3 a de
CF-E1a (§2.11) valent aussi ; R3 b, R3 c, R3 d et R3 h sont sans objet (aucun rapprochement par référence ni référence
Project OS dans une source).

**Écritures dans Project OS** : services du noyau ; workflow appliqué (transition interdite = erreur de ligne) ; décision
d'accès des écritures de service au nom du compte qui confirme (`writeAccount`, `service.ts:485` ; simulation `refusals` appelée
l. 1068, définie l. 1557, à `bedbb95e`) ; première synchronisation confirmée ; aucune politique au premier lot (CF1a refuse
`setPolicy` en mode politique pour une source, comme `INCOMING_MANUAL` pour l'agenda entrant).

**Lecture à l'application** [V, `applyRemote`, `service.ts:1403`, branche source l. 1420-1423 ; essai R-3 « lecture de l'analyse
réutilisée » rouge] : relecture de la source juste avant l'application et comparaison d'empreinte. Source
changée depuis l'analyse : `CONFLICT`, « relancez l'analyse » (même règle que WebDAV : relecture dans `applyRemote`,
`service.ts:1270-1318`, puis empreinte comparée dans `applyCore`, l. 1325-1327, à `bedbb95e`).
L'instantané gardé de la v1 est écarté (il retirait la garantie de `M-fournisseurs.md:4044-4045`).

**Empreinte d'une source** [V, `canonicalSource` et `sourceTable`, `descriptor.ts:339-352` ; empreinte d'application, `service.ts:1361-1374`] :

- Sur le modèle de CalDAV (`stateSha`, `service.ts:505-507` à `bedbb95e` ; `calendarStateKey`, `ics.ts:367`) : l'empreinte porte sur
  l'état utile, pas sur les octets reçus.
- Forme canonique : les lignes normalisées, **triées par identifiant distant** (comparaison par code de caractère),
  **réduites à l'identifiant et aux colonnes reliées**, en JSON à clés triées. Empreinte : SHA-256 de cette forme.
- Le rang (`line`) d'une ligne est son rang dans cet ordre. L'analyse publiée entre dans l'empreinte d'application
  (`checksumOf`, `service.ts:1234-1241` à `bedbb95e`, où `file` vaut l'empreinte), **sauf les champs d'une lecture qui changent d'une
  requête à l'autre sans que les données changent** : `source.quotaRemaining` et `source.pages` en sont exclus ; les enregistrements
  lus (forme canonique, lignes, nombre d'enregistrements) y entrent. L'empreinte d'application est donc stable quand l'ordre des
  pages change ou quand l'outil décompte ses requêtes (relecture v13, tour 3, défaut 1, corrigé en construction ; relectures 2 et 4).
  **L'avertissement de coupure n'y entre pas non plus** (reprise 3 ; relecture 3, défaut 2) : il décrit la lecture, pas les données
  appliquées ; pour une source, il est retiré, à la chaîne près, des avertissements qui entrent dans l'empreinte (`service.ts:1366-1368`).
  L'empreinte garde `fileSha`, la forme canonique des colonnes reliées : une donnée reliée qui change avant la coupure reste un conflit.
- La taille affichée est celle de la forme canonique.
- Essais (CF1a, R-3) : pages rendues dans un autre ordre, et champ non relié changé (`updated_at`), entre analyse et
  application → application acceptée ; colonne reliée changée → `CONFLICT` ; quota restant qui baisse à chaque requête → application
  acceptée ; **empreinte publiée de la source** (`analysis.file.sha256`) égale quand l'ordre des pages ou une colonne non reliée
  change, différente quand une colonne reliée change. Le premier essai échoue avec une empreinte des octets ; le cas du quota avec le
  quota dans l'empreinte ; le cas de l'empreinte publiée avec la forme canonique réduite à l'identifiant, qu'elle le soit dans
  `canonicalSource` ou par le service (colonnes reliées non transmises à la lecture). Le cas `CONFLICT`, lui, ne voit pas la forme
  canonique : les lignes publiées entrent aussi dans l'empreinte d'application. Ajouts de la reprise 3 : colonne **non reliée** qui
  franchit la coupure de 10 000 caractères (W7) → application acceptée ; cellule reliée de 10 000 caractères finissant par « … », puis
  plus longue et coupée à la même forme (avertissement apparu, données retenues inchangées) → application acceptée. Chaque cas est
  rouge avec son défaut nommé (§3.2, tableau des essais) [V, construction, reprises 1 à 3, relecture 4].

Limite écrite [V par lecture] : la transaction du noyau est synchrone. Une lecture réseau ne peut pas s'y faire. Un
changement de la source pendant les écritures se verra à l'analyse suivante. Rien n'est perdu : la source est maîtresse
et rien ne lui est écrit.

**Lecture seule par défaut** (D-CF-5) : tant que la connexion est `incoming`, l'application n'appelle jamais `PUT`, `POST`, `PATCH`, `DELETE` ni `PROPFIND` (le `PROPFIND` de lecture de CardDAV excepté). Le test de connexion d'une source utilise un `GET` de la première page. Les deux sens sont traités au §2.21 : seul l'administrateur les active, par connexion.

**Bornes mémoire** [V, `sources/rest.ts:58-100`, `recordsOfPage` (`descriptor.ts:300`) ; essais R-5 a à R-5 c] :

- **Budget total** de `CONNECTOR_MAX_BYTES` (10 Mio) pour toute la lecture, pages comprises. **Une seule borne** (finition 2,
  relecture v13 tour 2, défaut 1) : chaque échange reçoit `maxBytes` = budget restant ; l'échange s'arrête donc dès que la page dépasse
  ce reste, sans la lire au-delà (`boundedFetch` annule la lecture au premier morceau qui dépasse, `transport.ts:109-111`). La somme
  des corps lus sert seulement à calculer ce reste ; ce n'est pas une seconde borne. CalDAV, lui, additionne après chaque lecture et
  refuse au-delà (`caldav.ts:162-168` : somme l. 167, refus l. 168) : il peut lire une ressource entière de trop. La source REST ne
  reprend pas cette forme. Signature de l'échange :
  `exchange(remote, secret, method, extra?, body?, url?, opts?: { maxBytes?: number })` (paramètre facultatif ajouté ;
  défaut `CONNECTOR_MAX_BYTES`, comportement actuel inchangé) — écrit dans CF1a (§3.2).
- Chaque page est convertie aussitôt en lignes normalisées ; le corps brut est libéré.
- Tableau borné : 5 000 lignes (`CONNECTOR_MAX_ROWS`), contrôlé par la lecture avant la page suivante (R-5 a), cellules bornées
  (titre : `TITLE_MAX_LENGTH`). Une cellule lue d'une source est coupée à 10 000 caractères (`SOURCE_CELL_MAX`, dernier caractère
  « … ») ; **seules les coupures des colonnes reliées** sont comptées par la lecture (`recordsOfPage(d, body, linked)`,
  `SourceReading.cut` ; reprise 3, relecture 3, défaut 2) et **signalées** par l'analyse, avec leur nombre (« Source : n valeur(s) de
  plus de 10 000 caractères coupée(s) à la lecture ; une modification au-delà de cette longueur n'est pas vue. », `service.ts:1159-1160`) ;
  cet avertissement n'entre pas dans l'empreinte d'application (ci-dessus). Il est essayé à une première synchronisation (R-5 c, R-3)
  **et à une seconde** (finitions, relecture 4, M1 : cas « coupure signalée aussi à une seconde synchronisation », tiré du témoin T1 ;
  le défaut N3, « avertissement à la première synchronisation seulement », y est rouge). **Limites écrites** : une différence au-delà
  de la coupure n'entre ni dans les lignes ni dans la forme canonique ; une coupure qui seule change n'est pas un conflit
  [V, R-5 c et R-3 ; relecture 4 ; finitions].
- Essai (R-5 b, §3.2) : 50 pages de 1 Mio → refus à 10 Mio avec message, 11 requêtes au plus ; **la borne passée à chaque échange
  est observée** (`vi.mock` de `remote.ts`, enveloppe qui appelle l'échange réel) : l'échange k reçoit 10 Mio moins la somme des pages
  déjà lues ; hausse du tas mesurée et bornée (meilleure de trois mesures, règle MC58-COORD-4) ; rien d'écrit. Sans cette observation,
  le défaut « `maxBytes` par échange au lieu du budget restant » laissait le cas vert [V, sondes rf1 et f2].
- **Pic de mémoire pendant la lecture** (R-5 b, pic ; relecture 1, défaut 6 ; rendu stable par la reprise 3, relecture 3, défaut 1) :
  40 pages de 1 Mio, pic du tas et des tampons (`heapUsed + arrayBuffers`) sondé avec `gc`, meilleure de trois mesures, seuil 20 Mio,
  **arrêt à la première mesure sous le seuil** (finitions, relecture 4, M2 : même assertion, puisque la meilleure de trois est sous le
  seuil si et seulement si l'une des trois l'est). Code livré : au mieux 8,02 Mio au plus, sur cinq passages sous charge réelle
  (relecture 4) ; défauts « corps des pages gardés » et « octets reçus gardés » : 39 à 42 Mio, toujours mesurés trois fois (relecture
  4 ; finitions : 40,03 / 40,10 / 40,08 et 40,03 / 39,11 / 40,09 Mio, rouges) [V]. **Durée** (relecture 4, M2) : avec trois mesures
  sur le code sain, le cas durait de 5,4 à 7,3 s sous charge réelle et dépassait le délai d'essai de 20 s sous saturation artificielle
  (12 boucles actives sur 4 cœurs), le seuil de mémoire n'étant jamais en cause ; avec l'arrêt, une seule lecture : 1,7 s seul, 1,6 à
  2,2 s dans trois passages des 43 fichiers (`--maxWorkers=3`), 11,2 s sous 12 boucles `node` sur 4 cœurs (pic 6,45 Mio), vert
  [V, finitions, `…/scratchpad/cf1a/finitions/r5b-sature-node12.txt`, `passages-journal.txt`]. Sous une saturation plus forte, le
  délai de 20 s peut encore être atteint [P].

**Données reçues** [V, §1.6 ; D-CF-12 = B2, portée S1 [D]] : la trace ne garde pas les valeurs reçues et la base des liens les garde en empreinte (§2.20). **Aucune source entrante n'est activable avant CF-T** (CF1b, CF2, CF3, CF3b, CF-F, CF-S, CF6, CF7 l'attendent).

### 2.4 Source REST décrite (descripteur) [P]

Le descripteur est une donnée validée par un schéma zod (`src/core/connectors/descriptor.ts`) :

```ts
interface RestSourceDescriptor {
  format: 'project-os/connector-descriptor'; formatVersion: 1;
  id: string;                    // 'gitlab-issues'
  version: number;               // entier ; augmente à tout changement de colonnes ou de pointeurs
  label: string;
  family: ConnectorFamily; alsoFamilies?: ConnectorFamily[];
  baseUrl: { suggested: string | null; hint: string };
  auth: ('bearer' | 'basic' | 'oauth2')[]; tokenHint: string;  // 'oauth2' refusé avant CF5
  headers?: Record<string, string>;            // fixes ; jamais Authorization, Cookie, Proxy-*, Host
  resource: { path: string; params: { key: string; label: string; pattern: string }[];
              query: Record<string, string>; filters?: { key: string; label: string; pattern: string }[] };
  pagination: { kind: 'link-header' | 'next-page-header' | 'offset-total' | 'body-cursor' | 'odata-next-link';
                pageSize: number; cursorPointer?: string; nextLinkPointer?: string };
  records: { at: string; id: string; skipIf?: string[];
             columns: { label: string; pointer: string; as: 'text' | 'date' | 'datetime' | 'list' | 'url'; listItem?: string }[] };
  docsUrl: string; checkedAgainst: string;
  write?: RestWriteDescriptor;   // CF-W seulement (§2.21) ; absent = lecture seule
}
```

- **Aucun code** : pointeurs JSON (RFC 6901) bornés, aucune expression.
- **Gabarit d'adresse** : valeurs encodées ; adresse finale de même origine et sous le chemin de base (règle
  d'`allowedUrl`, `remote.ts:71-85`, étendue au genre `rest`). Pour `rest`, `remote.url` est l'adresse de base saisie.
  **Racine** (finition 2, relecture v13 tour 2, défaut 5) : le chemin de l'adresse de base **terminé par « / »**, ajouté s'il manque ;
  `resourceUrl` construit sous cette racine, `allowedUrl` compare sur elle, donc sur une limite de segment (`/api/v4evil/x` n'est pas
  sous une base `…/api/v4`). **Segments « . » et « .. »** : `encodeURIComponent` ne les change pas, et le parseur d'adresse les résout,
  même encodés (`%2E%2E` vaut `..`) [V, `node`] ; une valeur `..` lirait une autre ressource, sous le chemin de base. La règle 6 refuse
  donc une valeur de `params` égale à « . » ou « .. » ; `resourceUrl` refuse en seconde défense une adresse dont un segment du chemin,
  valeurs substituées, vaut « . » ou « .. » (deux valeurs « . » accolées comprises).
  **Deux couches** (finition 1, relecture v13 défaut 6) : `resourceUrl` (noyau, `descriptor.ts`) **construit et encode** l'adresse,
  sans la contrôler ; le **contrôle** est fait par l'échange du service (`exchange`, `exchangeTyped` de `remote.ts`), avant l'envoi,
  pour toute adresse autre que `remote.url`, comme le fait déjà `send` (`remote.ts:126-129`). Toutes les adresses d'une source
  (première page et pages suivantes) diffèrent de l'adresse de base : toutes passent par ce contrôle. Le noyau ne peut pas importer le
  service (`scripts/check-boundaries.mjs`, `INTERNAL.core = ['core']`, contrôle de `npm run lint:boundaries`, dans `npm run check`)
  [V, sonde f1 : un `descriptor.ts` qui importe `allowedUrl` fait échouer le contrôle, code 1 ; sans cet import, code 0].
- **Ce que la connexion range** (`remote.source`, forme complète écrite dans CF0) :

  ```ts
  const sourceKey = z.string().regex(/^[a-z][a-z0-9_-]{0,63}$/);
  const sourceValues = z.record(sourceKey, z.string().max(500))
    .refine((r) => Object.keys(r).length <= 20, '20 valeurs au plus.');
  // dans remoteConfigSchema (strict) :
  source: z.strictObject({
    descriptor: sourceKey,                 // identifiant du descripteur
    version: z.number().int().min(1),      // version du descripteur au moment du réglage
    params: sourceValues,                  // valeurs de resource.params, par clé
    filters: sourceValues.optional(),      // valeurs de resource.filters, par clé
  }).optional(),
  ```

  - Jamais un secret dans `params` ni `filters` (le jeton reste au coffre ; `SECRET_PARAM`).
  - `source` présent ⇔ `remote.kind = 'rest'` (règle d'usage, §2.18).
  - Les valeurs sont contrôlées à chaque usage contre le descripteur (CF1a) : clé inconnue, valeur manquante ou hors
    motif, valeur de `params` égale à « . » ou « .. » (finition 2) → refus avec motif.
  - Changer une valeur change le périmètre d'une politique (`scopeOf` lit `remote`, `service.ts:404-409` à `bedbb95e`) : la
    politique doit être reconfirmée.
  - CF1a, CF2, CF3 et CF7 ne changent pas cette forme.
- **Versions** : colonnes et pointeurs forment un contrat persistant ; tout changement augmente `version`. À chaque
  usage : descripteur absent, entrée non activable ou version différente → refus avec motif (« Le connecteur a
  changé : vérifiez les correspondances »), rien n'est lu ni écrit. Issue : `connectors.update` avec la version à jour ;
  la règle juge les valeurs nouvelles (§2.18), les liens restent. La base des liens est rangée par cible
  (`{"title": …}`, annexe D, T2).
- **Rangement** : un fichier d'entrées de catalogue par outil (`src/core/connectors/catalog/<outil>.ts`), un fichier par
  descripteur (`src/core/connectors/descriptors/<id>.ts`). L'entrée désigne son descripteur ; aucune liste à part.
- **Source des descripteurs : un seul mécanisme** (finition 1, relecture v13 défaut 6) :
  - `src/backend/modules/connectors/descriptor-source.ts` (CF1a) rend `availableDescriptors(session: WorkspaceSession | null):
    AvailableDescriptor[]`, avec `AvailableDescriptor = { descriptor, entryId, activatable, origin }`. C'est la **seule signature**. En
    CF1a, la session n'est pas lue : descripteurs des entrées du catalogue fourni (aucun). En CF-S, puis CF-X : plus les descripteurs
    rangés dans l'espace (§2.12), lus par la session, sans changer la signature.
  - Le même fichier rend `usageContextFor(session): UsageContext` : `activatable`, `entryOfDescriptor` et `descriptorOf(id)`
    (facultatif dans le type), tous lus dans `availableDescriptors(session)`. C'est le contexte par défaut de `ConnectorService`
    (paramètre `usage` du constructeur, `service.ts:355`, qui vaut aujourd'hui `DEFAULT_USAGE_CONTEXT`).
  - La règle d'usage (règles 5 et 6) **et** la lecture de la source (`snapshot`, test de connexion) lisent le même `this.usage` : le
    descripteur lu est celui que la règle a jugé. Les essais du moteur injectent un descripteur d'essai par ce seul paramètre
    (`useGuardEnvironment({ usage })`, `connectors-usage-guard-commun.ts:71`), sans entrée de catalogue ni `index.ts`.
  - Le contenu du contexte de lecture est écrit au §3.2 (CF1a, point 6, `SourceReadContext`) : configuration réseau, secret,
    descripteur, valeurs, colonnes reliées, budget restant.

Exemples réalistes [H, à relire sur la documentation au moment du lot] : GitHub mêle demandes de fusion et tickets
(`skipIf: ['/pull_request']`) ; Jira Cloud pagine par `nextPageToken` sur `/rest/api/3/search/jql` ; Trello accepte un
en-tête `Authorization`.

### 2.5 Pagination et quotas [P]

Aides pures `src/core/connectors/paging.ts` et `rate-limit.ts`, testées seules :

- Suivant : `Link: <…>; rel="next"` (RFC 8288), `X-Next-Page`, `offset`/`total`, curseur du corps, `@odata.nextLink`.
  Total de `offset`/`total` : un nombre fini positif ou une chaîne de chiffres ; toute autre valeur (`null`, `""`, `false`, `[]`,
  texte) est illisible et rend le motif, jamais 0 ni la fin (reprise 2 de CF1a, relecture 2, défaut 1).
  Adresse suivante d'une autre origine ou hors du chemin de base : refusée par l'échange du service (§2.4, « Deux couches » ;
  `paging.ts` rend l'adresse sans la contrôler), le secret ne part pas. Jeton déjà vu ou page
  vide : arrêt.
- Bornes : 50 pages, 5 000 enregistrements, budget total de 10 Mio (§2.3), délai par échange (`timeoutSeconds`,
  30 s), budget de l'analyse 5 minutes.
- Liste incomplète (borne, échec en route) : rien n'est conclu, aucune disparition déduite (règle `unreadable`,
  `spreadsheet.ts:123` et `:308` à `bedbb95e`). L'analyse est refusée avec le motif.
- Quotas : 429, ou 403 avec `X-RateLimit-Remaining: 0`. `Retry-After` et `RateLimit-*` lus. Une seule attente si elle
  tient en 10 s et dans le budget ; sinon arrêt lisible. Quota restant affiché ou « inconnu », jamais inventé.

### 2.6 Transport, hors ligne, erreurs, Windows [P]

- **Un seul échange borné** : `rest.ts` n'appelle pas `fetch` lui-même. CF1a exporte de `remote.ts` la fonction
  d'échange actuelle (`send`, `remote.ts:125-151`) sous le nom `exchange`, avec le paramètre `maxBytes` facultatif
  (§2.3). La source REST hérite de la reprise unique d'une lecture coupée (`remote.ts:87-123`, inchangé à `bedbb95e`), telle que la décidera
  `OPEN_QUESTIONS.md:111`, du délai sur l'échange entier et des messages d'erreur.
- **Essais imposés** : serveur injoignable (`ECONNREFUSED`) ; délai dépassé ; coupure avant réponse **au premier échange avec
  l'origine** (aucune reprise ; serveur neuf, car `lastExchange` est commun à tout le fichier d'essai) et **après un échange abouti vers la même origine** (une reprise : la condition `mayReuseConnection`,
  `remote.ts:120-123`, appliquée l. 147, exige un échange abouti depuis moins de dix minutes, `lastExchange`, l. 110, posé l. 138) ;
  coupure au milieu de la page 2 (analyse refusée, aucune disparition conclue) ; le serveur simulé enregistre chaque méthode et
  l'essai exige `GET` seulement, test de connexion compris. Cas, défauts et sondes : §3.2, R-7.
- **Échecs de transport typés pour une écriture** (v12 ; mineur 2 de la relecture v11) [P]. Constat [V] : `send` (`remote.ts:125-151`)
  convertit chaque échec de transport en `PosError` dont le texte dit « rien n'a été modifié » : adresse refusée (l. 128), délai
  (l. 142), serveur injoignable ou coupure (l. 148) ; `httpProblem` (l. 154-163) dit de même pour les 3xx, 4xx et 5xx. Le genre de
  l'échec est perdu. Pour une lecture c'est vrai ; pour une écriture (`PATCH`, `PUT`, `POST` de CF-W et CF-W2), un délai ou une coupure
  après l'envoi laisse l'issue **inconnue**. La reprise unique ne vise déjà que les lectures (`RETRYABLE_METHODS`, l. 106 ; l. 147).
  **CF1a** (responsable de `remote.ts`) exporte donc, à côté d'`exchange`, une fonction d'échange **sans texte** :
  `exchangeTyped(remote, secret, method, extra?, body?, url?, opts?)` qui rend `{ ok: true, response }` ou `{ ok: false, failure }`,
  avec `failure = { kind: 'refused-url' | 'unreachable' | 'timeout' | 'reset' | 'too-large', sent: 'no' | 'maybe', code: string | null }` :
  `sent: 'no'` seulement si la requête n'a certainement pas quitté le poste (adresse refusée avant l'envoi ; échec de connexion,
  `ECONNREFUSED`, `ENOTFOUND`, `EHOSTUNREACH`) ; `'maybe'` pour un délai, une coupure (`ECONNRESET`, `EPIPE`, `UND_ERR_SOCKET`) ou une
  réponse trop grosse. Le statut HTTP reste dans `response` : l'appelant le classe lui-même. `send` et `httpProblem` gardent leurs
  textes pour WebDAV et CalDAV (comportement inchangé, essais existants rejoués) ; `send` devient une enveloppe d'`exchangeTyped`.
  Essai de CF1a (`tests/integration/connectors-rest.test.ts`, R-7 du §3.2) : **précondition**, dans le même essai, un `GET` abouti
  vers la même origine puis un `GET` coupé repris une fois (deux `GET` reçus : la connexion pouvait être reprise) ; ensuite `PATCH`,
  `PUT`, `POST` et `DELETE` vers un serveur qui lit le corps puis ferme la connexion → `{ kind: 'reset', sent: 'maybe' }`, **un seul**
  envoi reçu chacun ; port fermé → `{ kind: 'unreachable', sent: 'no' }`. Sans la précondition, l'essai ne peut pas échouer : au premier
  échange avec une origine, rien n'est repris, défaut compris [V, sonde f1 ; relecture v13, défaut 2].
- **Proxy et autorité de certification d'entreprise** : tranche CF-R (§2.13).
- **OAuth sous Windows** : essai hébergé de la boucle locale et du navigateur (CF5).

### 2.7 Authentification [P]

**Sans OAuth** (minimum) : jeton en `Bearer` ; `Basic` courriel + jeton (Atlassian Cloud) ; secret au coffre sous
`connectors/<id>`, lié à l'origine et au compte. Portées minimales affichées [H : noms exacts au lot].

**OAuth 2.0 pour applications natives** (CF5 ; D-CF-4 = B [D]) :

- Code d'autorisation avec PKCE S256 (RFC 8252, RFC 7636). Retour sur `http://127.0.0.1:<port>/oauth/<aléa>`, un seul
  passage, `state` et `Host` contrôlés, 5 minutes. Variante par appareil (RFC 8628) si offerte.
- Navigateur ouvert par un port nouveau du processus principal (COORD), adresse `https` du point d'autorisation
  seulement, **montrée avant** dans l'écran `OAuthConnect.tsx` (CF5) ; sinon affichée pour copie.
- Coffre v2 `{ v: 2, kind: 'oauth2', apiOrigin, tokenOrigin, clientId, account, refreshToken, accessToken, expiresAt,
  scopes }`. Origine ou `clientId` différents : « reconnexion nécessaire ».
- **Coffre verrouillé ou en échec** :
  - le secret est lu avant tout rafraîchissement ; un coffre verrouillé rend `vaultLockedError` : invite de
    déverrouillage, aucun rafraîchissement ;
  - après une rotation, le nouveau jeton de rafraîchissement est écrit avant l'usage du jeton d'accès ;
  - si cette écriture échoue : jetons gardés en mémoire pour la session seulement ; l'ancien jeton n'est jamais
    réutilisé ; la connexion passe « reconnexion nécessaire ». Cet état est rangé dans une **colonne nouvelle**
    `connector_connections.auth_state` (`NULL` ou `'reconnect'`), par une **migration de CF5** (`ALTER TABLE … ADD
    COLUMN`, numéro donné à l'intégration). Pas dans `remote` : `scopeOf` y lit la portée d'une politique
    (`service.ts:404-409` à `bedbb95e`) ; pas dans le coffre, qui vient d'échouer. Essai avec un coffre qui échoue après la
    rotation, puis redémarrage : ancien jeton jamais envoyé.
- `invalid_grant` : reconnexion, rien n'est écrit. `clearSecret` révoque (RFC 7009) si déclaré, puis efface.
- `oauth2` n'est accepté que pour `remote.kind = 'rest'` et la messagerie, jamais pour WebDAV ni CalDAV. **v13** : CF-C retient
  pour CF6 Google Agenda **par CalDAV**, et le service CalDAV de Google exige OAuth 2.0 (note CF-C, §6, extrait du 2026-10-19) ; la
  règle ci-dessus l'interdit. Proposition [P] : CF6 admet `oauth2` pour `caldav` sur la seule entrée `google` (origine
  `apidata.googleusercontent.com`), avec un essai qui refuse `oauth2` pour toute autre connexion CalDAV ou WebDAV ; à défaut, Google
  Agenda passe par son API REST et un descripteur. Choix technique de la session CF au moment A de CF6 (§5, point 50), pas une
  question du propriétaire.
- **Identifiant d'application : chaque organisation enregistre la sienne** (D-CF-4 = B [D] : « chaque organisation enregistre sa propre application OAuth et saisit son identifiant ; aucun coût pour le propriétaire ; conception compatible avec un identifiant fourni plus tard ») [P pour la mise en œuvre] :
  - un administrateur saisit le `clientId` (et, si le fournisseur l'exige pour une application native, le secret d'application, qui reste au coffre) par fournisseur, dans `OAuthConnect.tsx`, avec un guide pas à pas par fournisseur (où enregistrer l'application, adresse de retour `http://127.0.0.1`, portées minimales) [H : contenu à relire sur la documentation de chaque fournisseur au lot] ;
  - Project OS n'embarque aucun identifiant et n'engage aucun coût : sans identifiant saisi, le bouton « Se connecter » est absent et la connexion reste « conçue » ;
  - compatible avec un identifiant fourni plus tard : la configuration porte `oauth.clientIdSource: 'organisation'` (seule valeur à la livraison) ; `'editeur'` pourra s'ajouter sans changer le coffre v2 (le `clientId` y est déjà lié) ; changer d'identifiant ou de source exige « reconnexion nécessaire » (règle ci-dessus) ;
  - [H] Google et Microsoft peuvent exiger une vérification de l'application pour certaines portées ou un usage hors organisation ; une application interne à l'organisation y échappe en général : à vérifier au lot, par fournisseur, sans coût pour le propriétaire.
- Messagerie (CF5b) : XOAUTH2 pour IMAP et SMTP ; choix du mode dans `MailPanel.tsx`, champ `auth` facultatif du JSON
  `imap`/`smtp` (colonnes texte, `migrations.ts:92-104` : pas de migration) et du schéma `connectors.mailCreate`.

### 2.8 Minimum par famille [P]

| Famille | Existant | Ajout minimal | Tranche | État visé | « Vérifié » pour la sortie |
|---|---|---|---|---|---|
| Messagerie | IMAP/SMTP | rien ; XOAUTH2 (D-CF-4 = B) | (CF5b) | simulé | D-CF-1 = A : serveur simulé + application assemblée + recette Windows (CF-V) |
| Agendas | CalDAV, ICS | rien | — | simulé | idem |
| Fichiers | WebDAV | rien | — | simulé | idem |
| Connaissance | — | publication vers **un** wiki, page par page (outil choisi par CF-C, D-CF-8 = B) | CF4 | simulé | idem |
| Gestion de projet | CSV, XLSX | références uniques et rapprochement explicite (CF-E1a) ; tickets par API, même source que Développement ; deux sens au choix de l'administrateur (CF-W) | CF-E1a, CF1b (+ CF2, CF-W) | simulé | idem |
| Développement | — | tickets d'**une** forge, lecture seule par défaut (CF-C, D-CF-5) | CF1b, CF2 | simulé | idem |
| Contacts (ajout [C]) | — | CardDAV (D-CF-7), LDAP (D-CF-7), lecture seule par défaut, deux sens activables pour CardDAV (D-CF-5) | CF3, CF3b, CF-W | simulé | idem |
| Flux (D-CF-10) | — | RSS et Atom en lecture | CF-F | simulé | idem |
| Coédition (D-SD-7) | — | entrée de catalogue ; fonction de `sync-documents` | (`sync-documents`) | conçu | idem, selon la fiche `sync-documents` |

### 2.9 Connaissance : publication des comptes rendus [P]

- Objet : la dernière version **publiée** d'un compte rendu (`MinutesVersion`, `contracts/api/meetings.ts:175-186`), lue
  par `ctx.app.call('meetings.get')` sous les droits du compte. Jamais un brouillon.
- Cible : un espace et une page parente réservés. Une page par réunion, titre déterministe, **marquée** comme page de
  Project OS (propriété de contenu `project-os-meeting = <id>` sur Confluence [H : à vérifier sur la v2 de l'API]).
- Plan pur `pages.ts` : à créer ; à mettre à jour ; inchangée ; **modifiée dans le wiki** depuis la dernière publication
  (signalée, jamais écrasée sans choix) ; **supprimée** (signalée, recréée sur choix).
- Rendu échappé pour le format du wiki, sans lien actif ni macro ; aperçu exact des octets envoyés avant l'accord.
- Concurrence : version attendue (Confluence : `version.number` = actuelle + 1 ; 409 → relire et présenter).
- **Deux postes, copie restaurée** : avant toute création, la page marquée est cherchée ; une page trouvée, publiée d'un
  autre poste, est **adoptée** et montrée comme telle, jamais doublée. Chaque lien garde la dernière version distante
  connue ; une copie restaurée voit la page « modifiée dans le wiki » et ne l'écrase jamais sans choix. Essais : deux
  espaces sur un même wiki simulé ; copie restaurée qui publie une version plus ancienne.
- **Publication page par page, trace exacte, reprise sans doublon** (D-CF-8 = B [D]) [P pour la mise en œuvre] :
  - une table propre au poste `connector_page_runs` garde l'**intention** de chaque page (à publier, envoyée, confirmée), écrite avant l'envoi et mise à jour après la réponse du wiki ;
  - la trace immuable (`connector_syncs`) garde, à la fin ou à l'interruption, les pages réellement confirmées : qui, quand, quelle page, empreinte et taille, version écrite ; jamais le texte ;
  - interruption (coupure, fermeture de l'application, refus du wiki à la page k) : les pages 1 à k−1 restent publiées et tracées ; la page k est « incertaine » tant que le wiki n'a pas été relu ; la reprise cherche d'abord la page marquée (adoption, ci-dessus), ne recrée jamais une page trouvée et ne renvoie que les pages non confirmées ; un refus ou une erreur arrête la publication à cette page, aucune page suivante n'est tentée [P] ;
  - **publication seule** (D-CF-5) : le texte du wiki n'est jamais relu dans Project OS ; seule sa version distante est lue, pour détecter une modification ;
  - aucune suppression distante.

### 2.10 Contacts (CardDAV) et Git [P]

- **CardDAV** (CF3) : `PROPFIND` profondeur 1 sur un carnet, puis `GET` des `.vcf` ; nombre et octets bornés en total.
  Lecture par `parseVCards` et `vcardTable`. Clé : colonne `Identifiant` (`vcard.ts:330`), valeur de `UID`. Une carte
  sans `UID` est une erreur de ligne [H : RFC 6352 §5.1, à relire au lot]. `parseMultistatus` (`caldav.ts:58`) reçoit un
  indicateur `addressbook` additif ; essais CalDAV rejoués. La référence R-21 reste dans les capacités de l'entrée
  (`providers-textes.test.ts:40`, `providers.spec.ts:61-66`). Le `PROPFIND` de lecture est permis pour CardDAV ; en `incoming` (défaut, D-CF-5), aucun `PUT`, `POST`, `PATCH`, `DELETE`. En `both` (CF-W), `PUT` d'une carte existante avec `If-Match` (mise à jour), **par lecture-modification-écriture de la carte relue à l'étape 1 de CF-W** : un `PUT` CardDAV remplace la ressource entière, et `vcardTable` ne rend que 14 colonnes (`vcard.ts:316-331`) ; seules les propriétés des colonnes écrivables reliées sont remplacées, toutes les autres lignes de la carte restent octet pour octet (v11, §2.21, « Écriture sans perte ») ; la création d'une carte (`If-None-Match: *`) est CF-W2 ; jamais de `DELETE`.
- **Git** (CF7, facultatif) : `GET <dépôt>/info/refs?service=git-upload-pack`, lecture `pkt-line` ; étiquettes et
  branches sans dates. Le genre `git` est au contrat dès CF0 (refusé par la règle d'usage) : CF7 ne touche ni le
  contrat ni `ConnectionForm.tsx`.
- **LDAP, annuaire d'entreprise, Active Directory** (CF3b ; D-CF-7 [D] : « CardDAV et LDAP (annuaire d'entreprise, Active Directory) dès la sortie ») [P pour la mise en œuvre] : source entrante en **lecture seule**, genre `ldap` (au contrat dès CF0, refusé par la règle d'usage jusqu'à CF3b).
  - Protocole : LDAP v3 sur TCP, `ldaps://` ou StartTLS ; liaison simple avec un compte de service, mot de passe au coffre, **refusée sur une liaison non chiffrée** ; [H] la liaison intégrée à Windows (Kerberos, GSSAPI) demande un module natif : hors de la première tranche, à examiner.
  - Lecture : recherche paginée (contrôle de pages simple, RFC 2696, nécessaire face aux limites de réponse d'un annuaire d'entreprise [H]) sur une base et un filtre saisis par l'administrateur ; table fixe de correspondance des attributs vers les colonnes (nom, courriel, téléphone, fonction, service) [P] ; identifiant distant stable : `entryUUID` (OpenLDAP) ou `objectGUID` (Active Directory), **jamais le DN**, qui change au déplacement [H : à relire au lot].
  - Mêmes garanties que CardDAV : budget total, bornes de lignes, entrée absente signalée et jamais supprimée, empreinte de l'état utile, CF-T avant activation.
  - Composant : Node n'a pas de client LDAP ; adoption d'un composant open source seulement après évaluation de sa licence, de sa maintenance et de sa redistribution (consigne du dépôt) ; sinon client minimal borné (BER, liaison, recherche) écrit par le lot [H]. Serveur simulé pour les essais : même évaluation.
  - Réseau : TCP direct, que le proxy HTTP de CF-R ne couvre pas ; certificat d'une autorité d'entreprise par l'option système de CF-R (b) [H].
  - **Lecture seule en v1** [D] (Q-CF-A, 19 octobre 2026 : « L'annuaire d'entreprise (LDAP, Active Directory) est en lecture seule en
    v1. ») : `sources/ldap.ts` exporte `capabilities.writes = false` ; `both` est refusé pour `ldap` par la règle d'usage (§2.18,
    règle 2), essai dans `connectors-usage-guard-ldap.test.ts` ; aucune tranche d'écriture LDAP n'est conçue ni estimée.
  - **Hors de la décision, donc ouvert** [O] : créer des comptes ou des rôles de Project OS depuis l'annuaire (non demandé, non conçu ; §5, point 21).

### 2.11 Références uniques, rapprochement par référence et mode équipe [P]

**CF-E1a, sans décision du propriétaire : rapprochement sûr et références uniques — INTÉGRÉE le 2026-10-19 (`dfbe8fc1`, §1.11).** Le texte
ci-dessous est la conception de référence de la tranche intégrée, gardé pour les tranches qui en dépendent (CF-E1b, CF1a, CF-T, CF-W,
CF8) ; ses numéros de ligne sont ceux des têtes qu'il cite (avant l'intégration). La v7 (prototype ci-dessous) était la base vérifiée ; les ajouts de la v8 (R3 h, motif de R5, lignes en erreur de la politique) sont **[P], non prototypés**. Prototype : `patch-e1d-v5.py` (v5),
`patch-e1a6.py` (v6), puis `patch-e1a7.py` (v7). Écarts : `v7-sur-tete.diff` (615 lignes : `spreadsheet.ts` +347/−25,
`service.ts` +31/−5, `policy.ts` +16/−3, contrat +1/−1, libellé +1) et `v7-sur-v6.diff` (406 lignes), dans
`…/sondes-connecteurs-familles-v7/`.

Règles (`src/core/connectors/spreadsheet.ts`, `planSheetSync` ; `src/backend/modules/connectors/service.ts`, analyse et
application ; `src/core/connectors/policy.ts`) :

- **R1. Lien orphelin** : lien dont l'objet n'est pas dans les objets du projet sur ce poste (supprimés compris). Seul
  un réalignement en produit aujourd'hui (§1.2, Références).
- **R2. Clé ambiguë** (hors première synchronisation) : aucune ligne de cette clé n'est rapprochée, ni par lien, ni
  par référence, ni recréée ; rien n'est écrit pour elle. Les objets reliés sous cette clé ne sont ni « disparus du
  fichier » ni ajoutés. Un objet non relié de cette référence n'est pas ajouté au fichier (signal). Une clé est
  ambiguë quand :
  - a. **plusieurs lignes la portent** (remplace « la première l'emporte », `spreadsheet.ts:369-381`). Toutes ces
    lignes sont en erreur : « Référence « A-2 » en double : lignes 3, 4. Aucune de ces lignes n'est rapprochée d'un
    objet ; rien n'est écrit pour elles. Retirez ou corrigez les lignes en trop. » **v11 : le message ne nomme pas l'objet
    relié sous cette clé** (la v10 le proposait) : ces lignes n'ont pas d'`itemId`, le filtre d'accès les garde, et le titre d'un
    objet que le compte ne lit pas y passerait (sonde S-F, §1.8 point 10 ; règle des messages, §0 et ci-dessous) ;
  - b. **son seul lien est orphelin** : ligne « à revoir » (`new_in_file`, `signal`, `keep` seul) ; pour l'agenda
    entrant : « Événement relié à un objet qui n'est plus sur ce poste (retiré par un réalignement) : il n'est ni
    rapproché d'un autre objet ni recréé. Rien n'est écrit pour lui. » ;
  - c. **plusieurs liens vivants la portent** (données anciennes) : erreur.
- **R3. Clé non ambiguë** :
  - a. **lien vivant** : la ligne est reliée par son lien (un lien vivant l'emporte sur un lien orphelin de même clé).
    Inchangé.
  - b. **rapprochement par référence, hors première synchronisation** (v6) : sans lien vivant, et égale à la référence
    d'un objet non relié, la ligne est **proposée** (`kind: 'matched'`), mais **rien n'est écrit par défaut** :
    `status: 'signal'`, `decision: 'keep'`, `allowed: ['keep', 'link']`. Messages [V, annexe J] :
    - par défaut : « La ligne 3 n'est reliée à aucun objet par cette connexion. Sa référence A-2 est celle de l'objet
      « Objet ordinaire de Bob » (créé par Bob). Rien n'est écrit par défaut : choisissez « Relier la ligne à cet
      objet » seulement si la ligne le désigne. Une référence écrite depuis un autre poste ou un autre espace peut
      désigner un autre objet. », suivi de l'aperçu « Si vous la reliez : Titre de l'objet … → … » ;
    - choix `link` (« Relier la ligne à cet objet ») : la comparaison actuelle s'applique (changements, lien) ; message
      « La ligne 3 est reliée par votre choix à l'objet « Objet partagé » (A-2) (créé par Camille). Vérifiez qu'elle
      le désigne … » ;
    - ligne en erreur ou en conflit : inchangée, message ajouté.
  - c. **jamais par politique** (v6, filet étendu en v7) : une ligne `matched` de décision `link`, hors première
    synchronisation, compte dans la catégorie `first_synchronisation` (« premier rapprochement ») de `policyVerdict`.
    Une ligne `new_in_file` de décision `create` créée sur le choix de R3 d donne une raison hors catégorie : « 1
    création(s) pour une référence inconnue ici, de la forme des références Project OS : à confirmer. » Aucune
    catégorie ni liste nouvelle (CH-39 reste résolu). C'est un filet : `run` analyse sans choix.
  - d. **référence de forme Project OS sans objet ici, hors première synchronisation** (nouveau en v7 ; défaut majeur
    de la relecture v6) :
    - Condition : la clé, sans espaces de bord, a la forme `<préfixe>-<n>` (casse ignorée ; `n` sans zéro de tête),
      où `<préfixe>` est celui d'un type d'objet de la méthode **du projet de cette connexion (méthode locale)** (`def.objectTypes[].refPrefix`), et aucun
      objet disponible de ce type ne la porte ici (inconnue, objet supprimé, ou objet déjà relié à une autre ligne).
    - Effet : la ligne n'est pas créée par défaut. `kind: 'new_in_file'`, `status: 'signal'`, `decision: 'keep'`,
      `allowed: ['keep', 'create']` ; ni objet, ni fichier, ni lien. Elle est signalée à chaque analyse. Jamais par
      politique (`run` analyse sans choix ; filet de R3 c).
    - Messages [V, annexe K] : « La ligne 3 porte la référence A-3, de la forme des références Project OS de ce
      type, mais aucun objet de ce type ne la porte sur ce poste. Elle a pu être écrite depuis un autre poste ou un
      autre espace. Rien n'est écrit par défaut. » ; puis « « Créer l'objet dans Project OS » crée un objet ici et
      remplace A-3 dans le fichier par sa référence, si elle diffère. Le poste ou l'espace qui a écrit A-3 reliera
      ensuite cette ligne à un autre de ses objets. » **v11 : les variantes « l'objet A-3 est supprimé sur ce poste » et
      « l'objet A-3 est déjà relié à une autre ligne » sont retirées** : la ligne n'a pas d'`itemId`, et elles disent l'état d'un
      objet que le compte peut ne pas lire. Un seul texte pour les trois cas : « … aucun objet disponible de ce type ne la porte
      sur ce poste … » ; préfixe d'un autre type : « La ligne 3 porte la référence D-4 : elle a
      la forme des références du type « Décision », pas de ce type (« Action »). Elle a pu être écrite par une
      connexion d'un autre type, depuis un autre poste ou un autre espace. »
    - Choix `create` : la création actuelle s'applique (provenance, réécriture de la cellule), précédée de « Ligne 3
      créée par votre choix. » et du même avertissement.
    - Ne change pas : une clé vide, ou de toute autre forme (identifiant d'un autre outil : « T-9 », « PROJ-12 »,
      « A-03 »), garde le comportement actuel (R3 e). L'agenda entrant n'est pas concerné (R8).
  - e. sinon : ligne nouvelle, créée par défaut ; la référence d'origine reste dans la provenance (inchangé).
  - f. **messages vrais** : « Première synchronisation : ligne rapprochée … » seulement si `first` (l. 678) ; il nomme
    l'objet et son auteur. Hors première synchronisation, la note de champ dit « Ligne encore jamais synchronisée par
    cette connexion : le fichier est maître de ce champ. » (l. 616-618). « Ligne reliée à A-2 par sa référence. »
    (l. 386) est retiré. À la première synchronisation, une ligne créée dont la référence a la forme de R3 d porte en
    tête : « Première synchronisation : la référence A-3 a la forme des références Project OS de ce type, mais aucun
    objet de ce type ne la porte sur ce poste. Si elle a été écrite depuis un autre poste ou un autre espace, celui-ci
    reliera ensuite cette ligne à un autre de ses objets. » (témoin I7).
  - g. **« Rien à synchroniser »** : faux si une ligne `matched` porte un lien à écrire (condition ajoutée à
    `service.ts:1089-1095`, v6). Sous politique, quand rien n'est à écrire mais que des lignes sont signalées, la
    raison les compte (v11, R9 b : elle ne les nomme plus) : « Rien n'est écrit : 2 ligne(s) signalée(s) attendent votre choix ou
    une correction du fichier. Ouvrez « Analyser la synchronisation » pour choisir. » ; les lignes sont citées par l'écran à partir
    de `run.analysis` (CF-E0). « Rien à
    synchroniser. » reste pour une analyse sans ligne signalée. Toute ligne `signal` compte (R2 b, R3 b, R3 d, R4,
    ligne disparue, objet supprimé), **et toute ligne `error`** (v8 ; doublon de R2 a, création annulée par R5, refus d'accès ; défaut mineur de la relecture v7, U7b) : la raison dit « signalée(s) ou en erreur » et les compte (« Rien n'est écrit : 2 ligne(s) signalée(s) ou en erreur attendent votre choix ou une correction du fichier. … » ; v11 : sans liste, R9 b). Quand d'autres lignes s'appliquent, le compte rendu de la politique (CF-E0) cite les lignes en erreur comme les lignes signalées, à partir des lignes rendues. La règle vaut aussi pour les lignes du code actuel.
    - **Comment la politique sait que rien n'est écrit** [P, v10 ; mineur de la relecture v9] : `nothingToDo` ne suffit pas, car
      une ligne `error` le rend faux (`service.ts:1095`), et les lignes publiques n'ont ni `op`, ni `fileOp`, ni `linkOp`
      (`contracts/api/connectors.ts:395-415`). **Choix : un second compte interne**, comme `replacingCreations` (h). `service.ts`
      calcule, aux deux appels de `policyVerdict` (l. 532 et 1268), `writes` = nombre de lignes internes du plan qui portent `op`,
      `fileOp` ou un `linkOp` autre que `set` (le prédicat de `service.ts:1094`, sans autre condition). `policyVerdict` lit
      `VerdictContext.writes?: number` : si `writes === 0`, sans autre raison, et qu'au moins une ligne publique est `signal` ou
      `error`, il rend `allowed: false` et la raison « Rien n'est écrit : N ligne(s) signalée(s) ou en erreur … » (v11 : sans liste).
      Si `writes === 0` sans ligne `signal` ni `error` : « Rien à synchroniser. ». Si `writes > 0` : verdict actuel ; le compte
      rendu cite les lignes `signal` et `error`. **Champ absent** (tout autre appelant, essais existants de
      `connectors-policy.test.ts`) : règle actuelle, `nothingToDo` seul ; l'essai d'équivalence avec l'implémentation figée
      (`connectors-policy.test.ts:94`) reste vert sans changement. Essais : unitaire Pol9 (`writes: 0` et une ligne `error` →
      refus nommé ; `writes: 1` et une ligne `error` → permis ; champ absent → identique à l'ancienne implémentation) ; U7b
      (§3.2).
  - h. **Création avec réécriture d'un identifiant, jamais par politique** (nouveau en v8 ; défaut majeur de la relecture v7, X7m ; **[P], non prototypé**) : hors première synchronisation, toute ligne `new_in_file` de décision `create` dont la cellule d'identifiant est **non vide** et serait remplacée (`fileOp: fill` sur une valeur non vide ; indicateur interne `replacesId`), que la décision soit le défaut (`allowed: ['create','skip']`) ou le choix de R3 d, donne dans `policyVerdict` une raison hors catégorie : « N création(s) avec un identifiant d'un autre outil ou d'une autre méthode, qui serait remplacé dans le fichier : à confirmer. » `run` n'applique alors rien ; sa raison compte les lignes et `run.analysis` les porte (g ; v11 : R9 b). Le défaut **sous confirmation** ne change pas : la ligne reste créée par défaut, avec l'avertissement « Réécriture : l'identifiant « T-1 » sera remplacé … » ; le témoin I6 (« T-9 », « A-03 », « PROJ-12 ») reste vert à l'analyse et à la confirmation.
    - Pourquoi : R3 d ne reconnaît que les préfixes de la méthode locale. La référence d'un espace qui a une autre méthode (X7m : « L-1 » face à « simple », « T-1 » face à « A ») est traitée comme l'identifiant d'un autre outil (R3 e). Le filet de R3 c exige `allowed.includes('keep')` et ne voyait pas ces lignes.
    - **Chemin de l'indicateur jusqu'à la politique** [P, v9 ; mineur de la relecture v8] : `policyVerdict` ne reçoit que l'analyse
      **publique** (`policy.ts:22`, `Pick<ConnectorAnalysis, …>` ; `service.ts:532` passe `full.public`, `:1268` passe `pub`), et
      `ConnectorSyncRow` (`contracts/api/connectors.ts:395-415`) ne porte ni `fileOp` ni l'identifiant d'origine. **Choix : aucun champ
      ajouté au contrat partagé.** `planSheetSync` marque la ligne interne du plan (`replacesId: true`, la ligne portant déjà
      `fileOp`) ; `service.ts`, aux **deux** appels de `policyVerdict` (`run`, l. 532, et `applyCore`, l. 1268, qui disposent de
      l'analyse complète), compte ces lignes et passe le compte dans le contexte : `VerdictContext = { network, scopeCurrent,
      replacingCreations?: number; writes?: number }` (`policy.ts:23` ; **champs facultatifs**, v10 : `replacingCreations` absent vaut 0 ; `writes` absent garde la règle actuelle, g). `policyVerdict`
      ajoute la raison quand `replacingCreations > 0`. Fichiers : `spreadsheet.ts`, `service.ts`, `policy.ts`. L'essai
      d'équivalence de `CONNECTOR_SENSITIVE_ORDER` est rejoué sans changement (aucune catégorie nouvelle). Le filet v7 de R3 c
      (`allowed.includes('keep')`, champ public) reste en place.
    - Coût : sous politique, un fichier dont la colonne des références vient d'un autre outil (« PROJ-12 ») n'est plus créé sans confirmation. Contournements : confirmer à l'écran, vider la colonne, ou le réglage du §5, point 16 (CF-E1c).
    - Essais (X7m, dans CF-E1a, rouge puis vert) : cas 3 et 4 rouges à la tête et avec la v7 (`applied: true, reasons: []`), verts avec R3 h (`applied: false`, lignes en `signal` ou `error` dans `run.analysis`, fichier et objets intacts) ; cas 1 (confirmation par défaut) : **témoin de limite** ; cas 2 : vert dès la v7, **garde de non-régression** (création proposée avec « Réécriture … », jamais appliquée par politique). Unitaire Pol8 : une création à identifiant non vide est « à confirmer », une création à cellule vide est permise.
  - **Pourquoi tous les modes, pas l'équipe seule** [V, E6, EU7, X7] : deux espaces individuels qui partagent un
    fichier donnent le même écrasement (E6, EU7) et la même suite de créations (X7). Une règle limitée à l'équipe le
    laisserait ouvert, et ferait lire au moteur le mode de l'espace (`access.status`, contrat d'IDENTITE).
  - **Pourquoi la forme des références, et pas toute référence inconnue** [V, I6] : une colonne des références remplie
    par un autre outil (« T-9 », « PROJ-12 ») est le cas visé par le code (`spreadsheet.ts:792`, « Référence d'origine
    d'un autre outil »). Ces lignes gardent la création par défaut et la provenance. Une référence de forme Project OS,
    elle, a pu être écrite par un connecteur de Project OS ; la réécrire réécrit aussi, chez l'autre, l'objet relié à
    cette clé (U6).
  - **Pourquoi les préfixes de tous les types** [V, X7] : avec le seul préfixe du type, deux espaces qui relient un même
    fichier pour des types différents (actions, décisions) recréent un objet à chaque tour (premier prototype v7, K7). **Vrai quand les deux espaces ont la même méthode** ; avec des méthodes de préfixes différents, la boucle persiste (X7m) : R3 h la ferme sous politique, la limite reste sous confirmation (v8).
  - **Pourquoi un choix et pas un refus** [V, M6, U7, U7b] : les cas légitimes existent, plus étroits que la v7 ne le disait. En équipe, une ligne écrite par un autre poste désigne un objet qui **peut** arriver par la synchronisation, s'il a été créé par une écriture répliquée (un objet ordinaire, ou, après CF8, un objet de connecteur) ; après réception, la ligne devient un rapprochement par référence (R3 b, M6). **Avant CF8, un objet créé par le connecteur de l'autre poste reste local à ce poste (E1) et n'arrive jamais** : la ligne reste « à revoir » (U7) et, les compteurs des postes suivant le point, elle bloque sur ce poste la création suivante dont la référence prévue est la sienne (U7b : création annulée par R5, `run` rend `applied: true` sans rien écrire). Pour cette ligne, les seules sorties sont de retirer la ligne, de corriger sa référence, ou de créer l'objet ici (`create`, cellule réécrite). Entre deux espaces, la personne peut vouloir créer l'objet ici, en sachant que la cellule sera réécrite. `create` redonne le comportement actuel, sur choix.
  - **Choix technique de M [C], pas une décision du propriétaire** : aucun texte du propriétaire ne fixe ce cas (§1.1).
    Même fondement que R3 b : « Aucune correction silencieuse ; aucune valeur devinée. » (`J-connecteurs.md:27`) et
    « valeurs prudentes par défaut, réversibles » (RC-04). Aucune capacité retirée. Réversible.
  - **Coût** :
    - R3 b : un choix de plus quand ce rapprochement sert (ligne recollée après « Ne plus synchroniser cet objet »,
      référence tapée à la main, fichier partagé entre postes). Une nouvelle connexion sur un fichier dont la connexion
      a été retirée n'est pas concernée : c'est une première synchronisation (règle de l'import). Deux connexions
      actives d'un même espace ne peuvent pas relier le même fichier (`service.ts:650-657` ; sonde X7-un-espace : la
      seconde création est refusée, « un fichier n'appartient qu'à une connexion »).
    - R3 d : un choix par ligne nouvelle dont la référence a la forme d'un type de la méthode, hors première
      synchronisation. Cas d'un outil tiers dont les identifiants ont cette forme (préfixe A et tickets « A-12 ») :
      chaque ligne nouvelle demande un choix. Contournement : vider la colonne des références de ces lignes, ou passer
      par l'import. Limite écrite (§2.17).
    - Aucun essai existant ne couvre ces cas hors première synchronisation (recherche dans `tests/`) ; aucun ne change
      (745 essais verts).
- **R4. Références uniques après l'application** :
  - « Clé finale » d'une ligne : sa clé actuelle si l'application ne réécrit pas sa référence ; sinon la référence
    écrite. Une ligne retirée n'a pas de clé finale. Une ligne annulée (par R4, R5, un refus d'accès, ou laissée « à
    revoir » par R2 b, R3 b, R3 d) garde sa clé actuelle.
  - Une écriture de référence vers la clé finale d'une **autre** ligne n'est pas faite. Sont visées : la cellule d'une
    ligne reliée réécrite (`needsId`), la ligne ajoutée pour un objet du projet, la ligne remise (`restore_row`). La
    ligne visée peut être orpheline, en erreur, ignorée, retenue, annulée ou « à revoir ».
  - La ligne ou l'objet sort alors « à revoir » (`signal`, `keep`), **sans aucune écriture**. « Remettre la ligne » est
    retiré des choix. Message : « La référence de cet objet est A-2, différente de celle de la ligne, et A-2 figure
    déjà à la ligne 3 du fichier : rien n'est écrit pour cette ligne (ni l'objet, ni le fichier, ni le lien).
    Retirez ou corrigez la ligne 3. »
  - **Ligne d'origine nommée** (nouveau en v7) : quand la ligne 3 est elle-même retenue par une autre, le message dit
    « La ligne 3 ne peut pas non plus être réécrite : la ligne à corriger est la ligne 5000. » (essai R4n : chaîne de
    4 997 réécritures, la ligne à corriger est la première des deux lignes en double au bout).
  - **Calcul linéaire** (nouveau en v7) : `settleReferences(table, idIdx, rows)` (fonction pure exportée, interne à M)
    tient une liste de travail. Une clé devient fixe une fois ; chaque réécriture est retenue au plus une fois ; les
    réécritures sont indexées par leur clé cible. La v6 refaisait une passe complète par ligne retenue : 4,5 à 6,1 s pour la
    chaîne R4n de 5 000 lignes ; la v7 : 0,14 à 0,21 s (annexe K3).
  - Pourquoi la clé **finale** et pas la valeur actuelle : si deux objets reliés échangent leurs références au
    réalignement (W), la règle à la lettre bloquerait les deux réécritures, qui ne créent aucun doublon. Essai U-W :
    les deux réécritures restent permises. Essai U-Z1 : Z reste bloqué. Essai W-annulé : une réécriture annulée après
    le plan garde sa clé ; l'autre est retenue.
- **R5. Création, bornée** (service, à l'analyse ; nouveau en v7, remplace « jusqu'à stabilité » de la v6) :
  - **Une seule simulation** des écritures du noyau par analyse (`refusals`, `service.ts:1489-1516`). Elle rend les
    refus d'accès, comme aujourd'hui, et la référence obtenue par chaque création réussie, dans l'ordre d'application.
    Une création refusée n'en consomme aucune : l'accès est contrôlé avant le compteur (`core/items.ts:210-211`).
  - Puis `settleCreations(table, idIdx, rows, made)` (fonction pure exportée, interne à M), **sans réécrire en base** :
    la t-ième création retenue recevra la t-ième référence obtenue. Une création dont la référence prévue est portée
    **aujourd'hui** par une autre ligne du fichier (toute ligne non retirée, quelle que soit sa décision), ou par la clé
    finale d'une réécriture, est annulée. Sa ligne garde sa clé actuelle, déjà comptée : aucune cascade, un seul
    passage. Une création dont la référence prévue est sa propre clé actuelle est permise (la cellule ne change pas).
  - Puis R4 est recalculé une fois (les lignes annulées gardent leur clé).
  - Motif : écrit par `explainCreationClashes` (pure, interne à M), **après** le recalcul de R4, selon l'état final de
    la ligne qui porte la référence ; la ligne nommée est toujours celle qui la porte :
    - ligne « à revoir » (R3 b ou R3 d) : « La référence A-2 que recevrait l'objet créé figure déjà à la ligne 4 du
      fichier, qui attend votre choix : rien n'est créé pour cette ligne. Décidez d'abord de la ligne 4 (voir son message),
      ou retirez-la, ou corrigez sa référence, puis relancez l'analyse. » (R5n7 sans choix, F7). **v11** : le texte ne dit plus
      « relier son objet » ni « créer son objet » (v8) : ce choix dépend de l'objet de la ligne 4, que le compte peut ne pas lire ;
      les choix possibles sont dans le message de la ligne 4 elle-même, qui porte son `itemId` (R3 b) ou aucun (R3 d) ;
    - ligne créée ou réécrite par la même application : « … figure aujourd'hui à la ligne 4 du fichier, que cette
      application crée ou réécrit : rien n'est créé pour cette ligne cette fois. Relancez l'analyse après
      l'application. » (R5n, R5n7 avec choix) ;
    - sinon (ligne en erreur, orpheline, inchangée, ignorée) : « … figure déjà à la ligne 4 du fichier : rien n'est créé
      pour cette ligne. Retirez ou corrigez la ligne 4, puis relancez l'analyse. » (C, F7 avec choix ; texte de la v6).
  - Prudence voulue : la règle compare aux clés actuelles, pas aux clés finales. Une création dont la référence prévue
    est la clé d'une ligne que cette application réécrit attend l'analyse suivante. Elle ne produit jamais de doublon.
  - Coût [V, annexe K4] : à 5 000 lignes, analyse de 0,33 à 0,49 s sans choix (une création, 4 998 lignes « à revoir »)
    et de 1,18 à 1,67 s avec 4 999 créations choisies (une simulation de 4 998 créations), contre 17,5 s pour 400 lignes avec la v6.
    Simulation sautée (transaction déjà ouverte, `service.ts:1491`) : aucune référence prévue, R6 reste le filet.
  - F7 : sans choix, ligne 3 « à revoir » (R3 d), ligne 4 en erreur, qui nomme la ligne 3 ; avec le choix « Créer
    l'objet » pour la ligne 3 : ligne 3 refusée (« items.transition »), ligne 4 en erreur qui nomme la ligne 3 ; A-1
    appliqué ; trois applications acceptées ; fichier sans doublon.
- **R6. Contrôle final** (service, dans la transaction, après les écritures du noyau) : fonction pure
  `writtenDuplicateKeys` (`spreadsheet.ts`). Une clé portée après l'application par au moins deux lignes, et par plus de
  lignes qu'avant → `CONFLICT`, rien n'est modifié, « relancez l'analyse ». Filet pour une simulation sautée ou un
  décalage des références. Un doublon déjà présent dans le fichier lu, que l'application ne touche pas (R2 a), n'est pas
  compté. Il ne se déclenche dans aucune sonde avec R5 borné.
- **R7. Sortie** : la personne retire la ligne orpheline ou vide sa référence ; l'analyse suivante applique les règles
  ordinaires (Z5 : la ligne de Camille est réécrite en A-2, puis stable ; Y4 : l'objet de Camille est proposé à
  l'ajout).
- **R8. Agenda entrant et sources entrantes de CF1a** : R1, R2, R3 a ; R3 b à R3 d, R3 h et R4 à R6 sans objet (aucun
  rapprochement par référence, aucune référence Project OS, aucune écriture du fichier). Un UID en double est déjà
  refusé à la lecture (`ics.ts:353`).
- **R9. Messages et filtre d'accès** (v11 ; mineur 4 de la relecture v10 ; [V] sonde S-F) : depuis `e7c7ed4d`, le filtre
  `filterConnectorRows` (`access/service.ts:1247-1260`) retire les lignes liées à un objet que le compte ne lit pas et neutralise
  les `warnings`, `problems`, `error` et `reasons` qui citent la référence ou le titre de ces lignes (`neutralMessages`,
  `:1346-1358`). Il ne touche pas les messages des lignes gardées et ne reconnaît pas un numéro de ligne. Règle de CF-E1a [P] :
  - a. un message de ligne (`errors`, `warnings`) ne nomme que l'objet de l'`itemId` de sa ligne (titre, auteur, état). Il peut
    citer une autre ligne par son numéro et la valeur de sa cellule de référence (contenu du fichier), sans rien dire de l'objet
    de cette autre ligne (R2 a, R3 d, R4, R5 ci-dessus) ;
  - b. un message de niveau synchronisation (`warnings`, `problems`, `error` de la trace, `reasons` de la politique) ne cite ni
    numéro de ligne, ni auteur, ni état d'objet ; il ne cite une référence ou un titre que s'ils sont la `ref` ou le `title` d'une
    ligne de la même vue (le filtre sait alors le neutraliser). Les raisons de R2 g, R3 c et R3 h donnent donc un nombre, jamais
    la liste des lignes (ci-dessous, g) ; R6 (`CONFLICT`) cite la référence, qui est la `ref` des lignes en cause ;
  - c. la liste des lignes en attente est calculée par l'écran à partir des lignes rendues, donc filtrées (CF-E0, `pendingRows`).
  - Limite écrite : les nombres (lignes signalées, créations à confirmer) restent ceux du module, lignes retirées comprises ; c'est
    la limite déjà écrite par `fuites-historique-listes` pour les comptes de la synchronisation (`access/service.ts:1243-1245`,
    « Gardés (limite écrite, D9) »).
  - Essai nouveau (CF-E1a, `tests/integration/connectors-lecteur-partiel.test.ts`, appels réels par `app.call`) : espace d'équipe,
    compte qui lit le projet sauf l'objet A-2 ; fichier qui produit R2 a sur la clé A-2 reliée, une ligne R3 d sur la référence d'un
    objet supprimé illisible, un motif R5 qui cite une ligne liée à A-2, et `connectors.run` sous politique sans écriture. Attentes :
    le texte JSON de `analyse`, `run` et `getSync` ne contient ni le titre ni l'identifiant de A-2 ni de l'objet supprimé, et aucune
    raison ne contient « ligne <n> » pour une ligne retirée. Rouge avec les messages de la v10 (R2 a qui nomme l'objet, variantes de
    R3 d, raison qui liste les lignes) ; rouge avec les variantes de R3 d du prototype v7 (`e1a7g`).

**Contrat** : une seule valeur additive, la décision `link` dans `CONNECTOR_ROW_DECISIONS`
(`contracts/api/connectors.ts:113` ; M, `REGISTRE…:194` à `4a291a08`, l. 198 à `bedbb95e` ; journal tenu par COORD, `CONTRACTS.md` §8), et son libellé
`link: 'Relier la ligne à cet objet'` (`labels.ts`, obligatoire : le `Record` est complet). R3 d n'emploie que des
décisions existantes (`keep`, `create`). Aucune autre forme partagée ne change. L'écran affiche déjà `allowed`, les
erreurs et les avertissements (`SyncPanel.tsx:288-296`) : aucun code d'écran nouveau dans CF-E1a. Ajouts internes à M :
`SheetPlan.fixedKeys`, `settleReferences`, `settleCreations`, `explainCreationClashes`, `writtenDuplicateKeys`,
`refMatchRow`, `foreignRefRow`, `replacesId` (v8, R3 h).

**Compatibilité de `link`** [V par lecture] : une version ancienne ne propose ni n'accepte `link` (schéma des choix,
l. 171) ; un choix ne vient que de l'écran de la même version. Une trace écrite avec `decision: 'link'` reste lisible :
l'historique n'affiche pas les décisions (`SyncHistory.tsx` n'importe que `SYNC_FAILURE_LABELS` et
`SYNC_STATUS_LABELS`).

**Effet vérifié** [V, annexes I, J et K] :

- `e1a7g` (CF-E1a v7, `5b755ca9`) : P6, Q7, E6, U7, EU7 : objet d'autrui intact, aucun « updated » ; X7 : deux objets ;
  M6 : ligne reliée sur choix, puis `linked/unchanged` ; F6, F7 : lignes nommées, applications acceptées, aucun
  doublon ; R5n7 : bornes tenues à 5 000 lignes ; unitaires I1 à I8, Pol, Pol7, W-annulé, R4n, R5n verts ; sondes v5
  (H1, Z, C, D, réalignement, U-*) : sorties de `e1a6` ; S : « à revoir » au lieu d'une
  création par défaut.
- `e1a6` (CF-E1a v6) : U7, EU7, X7 : écrasement ou créations répétées ; Q7 : « Rien à synchroniser. » ; R5n7 : 17,5 s
  pour 400 lignes, toutes en erreur ; R4n : 6,1 s et message sans ligne d'origine.
- `base` et `tete` : P6, Q7, E6, U7, EU7, X7 : écrasement ou créations répétées ; F6, F7 : deux lignes A-2 écrites ;
  R5n7 : doublon écrit.
- Non-régression sur `e1a7g` : 98 fichiers, 745 essais verts ; contrôle de types vert.
- v8 : R3 h, motif de R5 corrigé et lignes en erreur de la politique : **non prototypés** ; aucun essai rejoué.

**Ce que la règle ne change pas** (limites écrites) :

- Une ligne reliée à un objet présent garde son comportement, y compris la réécriture locale d'un objet partagé dont le
  fichier est maître (E3). CF-E0 le dit.
- **Première synchronisation** : rapprochement par référence puis titre, par la règle de l'import
  (`J-connecteurs.md:43-44` ; `imports/plan.ts:207-212`), et création d'une ligne à référence inconnue, comme
  aujourd'hui. En équipe ou entre espaces, si un autre poste a déjà écrit dans le fichier une référence qui désigne ici
  un autre objet, ou aucun, la ligne est rapprochée de cet objet, ou créée et sa cellule réécrite. Le changement est
  montré (objet et auteur, ou avertissement de R3 f) ; il est appliqué à la confirmation, jamais par politique (PP6,
  I7). Une ligne rapprochée a `allowed: []` : la personne ne peut pas l'écarter seule ; elle renonce à toute la
  synchronisation, ou corrige le fichier. Point ouvert technique (§5, point 11).
- Choix explicite « Créer l'objet » d'une ligne R3 d : la cellule est réécrite ; l'autre poste ou l'autre espace relie
  ensuite la ligne à un autre de ses objets. Le message le dit avant le choix.
- **Poste ou espace à une version sans CF-E1a** : il crée et réécrit encore en croix (U6) ; un poste à jour relie alors
  la ligne réécrite, par son lien, à un autre objet. Aucune parade dans CF-E1a (§2.15).
- Données écrites par une version sans CF-E1a (lien orphelin et lien vivant de même clé, H1 arbre `base`) : le lien
  vivant l'emporte (U-L). L'objet déjà réécrit le reste jusqu'au réalignement suivant ; l'échange suit ensuite la règle
  ordinaire (E3).
- Les liens orphelins restent en base, sans effet (§5, point 6).
- Un événement d'agenda entrant relié à un objet retiré par un réalignement n'est pas recréé. Pour le reprendre : retirer
  la connexion et en créer une autre.
- **Méthodes différentes sur un même fichier** (nouveau en v8, X7m) : deux espaces qui relient le même fichier avec des méthodes de préfixes différents ne se reconnaissent pas. Sous **confirmation**, chaque espace propose de créer les lignes de l'autre (« Réécriture … ») et, si la personne confirme par défaut, la boucle de X7 recommence ; sous **politique**, R3 h l'empêche (confirmation exigée). Aucune règle ne sait, hors méthode locale, ce qu'est une référence Project OS (§5, point 16).
- **Ligne d'un autre poste dont l'objet n'arrivera jamais, avant CF8** (nouveau en v8, U7b) : voir « Pourquoi un choix et pas un refus ». CF8 la résout pour les lignes écrites après elle.

**CF-E0, sans décision : affichage factuel**, qui ne tranche pas D-CF-6 — **INTÉGRÉE le 2026-10-19 (`ef745ae6`, §1.11)** ; texte gardé
comme conception de référence (CF8 retire les bandeaux qu'elle rend faux).

- **Condition du bandeau** : fonction pure `teamNotice(node, status)` dans
  `src/renderer/features/connectors/team-notice.ts`, qui rend `'point'`, `'equipe'` ou `null` :
  - `node.state === 'individual'` → `null` ;
  - `status` lisible et `status.point === null` (on sait qu'aucun point n'est configuré) → `null` ;
  - `node.state === 'registered'` → `'point'` ;
  - tout autre cas (`not-registered`, `unavailable`, `unreadable`, avec un point configuré ou quand `status` n'est pas
    lisible) → `'equipe'`.
  - Pourquoi afficher quand `status` n'est pas lisible : dans les états `unavailable` et `unreadable`, les écritures des
    connecteurs restent locales et seront perdues de même au prochain réalignement ; un rôle sans le groupe `sync` ne
    peut pas savoir s'il y a un point. Le texte `'equipe'` est conditionnel, donc vrai sans point.
  - `node` vient de `call('sync.node')`, toujours permis (`access/catalog.ts:513-517`).
  - `status` vient de `callIfAllowed('sync.status', {})` (`src/renderer/components/permissions.ts:41`), qui rend `null`
    pour un rôle sans le groupe `sync` ni la nature « lecture » (H1, rôle « groupes »).
  - Pas `access.status.team` : il ne dit rien du point.
- **Emplacements du bandeau** : `SyncPanel.tsx` (avant l'analyse et la confirmation), `ConnectionAccess.tsx` (près du
  bouton « Appliquer selon la politique », l. 154-155) et `MailPanel.tsx` (en tête du panneau).
- **Textes du bandeau** [V par les annexes A, C, H1, H3, I, J et K] :
  - Tableur et agenda, `'point'` : « Ce poste se synchronise avec un point. Ce que cette synchronisation crée ou modifie
    reste sur ce poste : rien n'est envoyé au point. Un objet créé ici peut recevoir une référence que le point donne
    aussi à un autre objet. Un réalignement de ce poste peut retirer ces objets et rétablir les valeurs du point. »
  - Tableur et agenda, `'equipe'` : « Espace d'équipe. Ce que cette synchronisation crée ou modifie reste sur ce poste :
    rien n'est envoyé au point de l'équipe. Si ce poste se synchronise avec un point, un objet créé ici peut recevoir
    une référence que le point donne aussi à un autre objet, et un réalignement peut retirer ces objets et rétablir les
    valeurs du point. »
  - **Tableur seulement, en plus** (`'point'` et `'equipe'` ; corrigé en v7) : « Un fichier relié depuis plusieurs
    postes peut porter des références écrites ailleurs. Une telle référence peut désigner ici un autre objet, ou aucun.
    Vérifiez chaque ligne rapprochée par sa référence ou dont la référence est inconnue ici : créer son objet remplace
    sa référence dans le fichier, et l'autre poste reliera ensuite la ligne à un autre de ses objets. »
  - Messagerie, `'point'` : « Ce poste se synchronise avec un point. Les comptes de messagerie et les propositions créés
    ici restent sur ce poste : rien n'est envoyé au point. Un réalignement de ce poste peut les retirer. »
  - Messagerie, `'equipe'` : « Espace d'équipe. Les comptes de messagerie et les propositions créés ici restent sur ce
    poste : rien n'est envoyé au point de l'équipe. Si ce poste se synchronise avec un point, un réalignement peut les
    retirer. »
  - Ces textes disent seulement : écritures locales, références différentes selon le poste, référence du fichier qui
    peut désigner un autre objet ou aucun, réécriture à la création, retrait au réalignement. Ils sont vrais avant et
    après CF-E1a v7 et CF-E1b (sorties X, R3, H3, P, U7, PP6) : avant CF-E1a, l'analyse montre la création ou
    l'écrasement ; après, la ligne « à revoir » et la première synchronisation. En mode individuel, aucun bandeau : le
    message de ligne de CF-E1a porte l'information (E6, EU7, X7).
- **Lignes signalées et lignes en erreur** (v7 ; portée corrigée en v9 : défaut majeur de la relecture v8) : fonction pure
  `pendingRows(rows)` dans `src/renderer/features/connectors/pending-rows.ts` : lignes `signal` **et** lignes `error`, avec leur
  numéro (ou référence) ; au plus dix citées.
  - **Deux messages, deux portées** [V par lecture de `service.ts:1089-1095` et de `SyncPanel.tsx:159`] :
    - `SyncPanel.tsx:159` n'affiche son message que si `analysis.nothingToDo` est vrai. Or `nothingToDo` exige que toutes les
      lignes soient `unchanged`, `signal` ou `skip` (`service.ts:1095`) : **une ligne `error` le rend faux**. Ce message ne peut
      donc citer que des lignes `signal`. Si `nothingToDo` et au moins une ligne signalée : « Rien à écrire. 2 ligne(s)
      signalée(s) ci-dessous attendent votre choix ou une correction du fichier. » au lieu de « Rien à synchroniser : Project OS
      et le fichier sont à jour. ». **CF-E0 ne change pas la condition `nothingToDo`** (elle ne touche pas `service.ts`) ; CF-E1a ne
      la rend que plus stricte (ligne `matched` dont le lien est à écrire, §2.11 g), jamais plus large. Les lignes en erreur sont
      déjà montrées sur leur propre ligne (`SyncPanel.tsx:288-296`).
    - `ConnectionAccess.tsx:160-171`, compte rendu après une application par politique : cite les lignes `signal` **et** `error` de
      `runResult.analysis` (déjà rendu par `connectors.run`, `contracts/api/connectors.ts:522-529`) : « 2 ligne(s) signalée(s) ou
      en erreur n'ont pas été traitées (ligne 3, ligne 4) : utilisez « Analyser la synchronisation » pour choisir ou corriger le
      fichier. »
    - **Source des lignes citées** (v11 ; mineur 4 de la relecture v10) : `pendingRows` ne lit que `analysis.rows` tel que rendu
      par `connectors.analyse` ou `connectors.run`, donc **après** le filtre d'accès (`access/service.ts:1219-1229`) ; il ne lit
      jamais le texte de `reasons`, `warnings` ou `error`. Le nombre affiché est celui des lignes citées. Pour un compte partiel,
      une ligne retirée par le filtre n'est ni citée ni comptée par l'écran (règle R9 c, §2.11).
  - **Vrai à la tête, sans CF-E1a** [V par lecture] : le code actuel produit déjà des lignes `signal` (ligne disparue du fichier,
    objet supprimé) et des lignes `error` (seconde ligne portant une référence « en double », `spreadsheet.ts:371` ; ligne
    invalide ; refus d'accès ou de droit). CF-E1a en ajoute (R2 b, R3 b, R3 d, R4, R5). **Les essais de CF-E0 n'emploient que les
    lignes de la tête** ; aucun ne requiert R5.
  - **Frontière avec CF-E1a** [P] : la raison de la politique « Rien n'est écrit : … signalée(s) ou en erreur … » quand rien n'est à
    écrire (cas U7b : création annulée par R5, `run` rend `applied: true, reasons: []`) est dans `policyVerdict` (`policy.ts`), donc
    dans **CF-E1a** (§2.11 g), avec son essai U7b (§3.2). CF-E0 ne dépend pas de R5 ; CF-E1a ne dépend pas de l'écran de CF-E0.
- **Essais** :
  - `tests/unit-web/connectors-equipe-bandeau.test.ts` : la fonction pure sur treize cas : `individual` (sans `status`,
    avec point) ; `registered` (sans `status`, avec point) ; `not-registered`, `unavailable` et `unreadable`, chacun
    sans `status`, avec point et sans point. Rendu statique des cinq textes ; la phrase du tableur absente pour un
    agenda et pour la messagerie ;
  - `tests/unit-web/connectors-lignes-signalees.test.ts` (nouveau) : `pendingRows` (aucune, une, douze lignes ; lignes `error` comprises) ; rendu
    des deux messages ; rouge avec les textes actuels ;
  - `tests/e2e/connectors-equipe-bandeau.spec.ts` (nouveau ; même harnais que `copie-partielle.spec.ts` : point réel,
    second poste qui rejoint) : compte au rôle « groupes » (groupes `projects`, `items`, `connectors`, sans nature
    « lecture ») → texte `'point'` dans les trois emplacements, phrase du tableur dans `SyncPanel.tsx` et
    `ConnectionAccess.tsx` d'une connexion de tableur. Cet essai **échoue** avec un branchement sur `sync.status` seul
    (sonde H1, W0) ;
  - `tests/e2e/connectors-lignes-signalees.spec.ts` (nouveau, mode individuel) : ligne retirée du fichier → « Rien à
    écrire. 1 ligne(s) signalée(s) … » ; politique appliquée avec une autre ligne modifiée → le compte rendu cite la
    ligne signalée ; **v9 : seconde ligne portant la même référence (« en double », `spreadsheet.ts:371`, présente à la tête) pendant l'application par politique d'une autre ligne modifiée → le compte rendu cite la ligne en erreur ; rouge à la tête (le compte rendu ne la cite pas), vert avec CF-E0 seule, sans CF-E1a**.
    **Attente écrite pour rester vraie avec R2 a de CF-E1a** [P, v10 ; mineur de la relecture v9] : à la tête, la seule ligne en
    erreur est la seconde (`spreadsheet.ts:369-374`, la première l'emporte) ; avec R2 a, les **deux** lignes sont en erreur. L'essai
    n'affirme donc pas un nombre fixe : il affirme que (1) la seconde ligne en double est citée ; (2) **chaque** ligne `signal` ou
    `error` de `runResult.analysis` est citée, et aucune autre ; (3) le nombre affiché égale ce compte. Vrai avant et après CF-E1a ;
    rouge à la tête avec les textes actuels ;
  - **lecteur partiel** (v11) : `tests/unit-web/connectors-lignes-signalees.test.ts` reçoit aussi une `ConnectorPolicyRun` dont
    `reasons` cite « ligne 9 » et dont `analysis.rows` ne contient pas de ligne 9 : le message rendu ne contient pas « ligne 9 » ;
    rouge contre une mise en œuvre qui reprend les numéros du texte des raisons ;
  - **rejeu croisé** (v11) : `tests/integration/acces-fuites-balayage-complet.test.ts` et `acces-fuites-charge-colonnes.test.ts`
    (intégrés par `e7c7ed4d`) rejoués sur l'assemblage ;
  - e2e `connectors.spec.ts` (individuel) : bandeau absent, rejoué ; ses attentes « Rien à synchroniser : … à jour »
    (l. 106, 131, 298) supposent aucune ligne signalée [H : à vérifier au moment A].
- Écart nouveau proposé à `ECARTS.md` (COORD, numéro attribué par elle). Réserve proposée sur la ligne UC-39 de
  `STATUS.md:86` : « vérifié (Linux), hors mode équipe ».

**CF-E1b, sans décision : accès du compte à sa connexion après réalignement — INTÉGRÉE le 2026-10-19 (`43d0b2ad`, §1.12)** [V, code
lu et essais rejoués à `bedbb95e`]. Ce paragraphe décrit ce qui est construit. Elle s'appuie sur CF-E1a, intégrée avant elle : seule,
elle ouvrirait H1, Z et C aux comptes limités (arbre `e1b` de la v4 ; arbre `e1c`, Z « collab »).

- Le module déclare `resolveAccessTarget` (`connectors/index.ts:26` ; crochet de `types.ts:754`) dans
  `src/backend/modules/connectors/access.ts` (63 lignes), comme les réunions, documents et packs :
  `resolveConnectorsAccessTarget` (l. 47-63) rend `{ projectId: connector_connections.project_id, objectId }` pour les dix méthodes
  de `CONNECTION_BY_ID` (l. 30-41, paramètre `id`), pour `connectors.syncs` (`connectionId`, l. 43) et pour `connectors.getSync`
  (connexion de la trace `connector_syncs`, l. 45, l. 56-58) ; `undefined` pour toute autre méthode (messagerie, `list`, `inspect`,
  `create`, `catalog`, méthode nouvelle non listée) et pour un identifiant absent ou inconnu. Le crochet n'est consulté que si
  l'historique ne donne pas le projet (`targets.ts:231-232`) ; un projet absent du poste reste refusé (`fromModule` contrôle
  `isProject`, `targets.ts:244`).
- Essais intégrés [V] : `tests/integration/connectors-acces-realignement.test.ts` (C étendue, H1, Z, C, P6, U7, Q7 au rôle « collab » ;
  **cas négatif « autre projet », l. 362** : un compte « collab » d'Alpha appelle `analyse`, `getSync` et `syncs` sur une connexion et
  une trace de Beta, projet que le poste garde ; refus qui nomme Beta ; rouge contre un crochet qui rend un autre projet et contre un
  crochet qui lit l'`id` de `getSync` comme un identifiant de connexion, sonde v13, §1.8 point 12 ; défense en profondeur l. 396-404) ;
  R4 inversé dans `connectors-equipe-constat.test.ts` (l. 180).
- Effets [V] : R4 levé ; ligne orpheline « à revoir » ; Z et H1 au rôle « collab » sans écrasement ; l'historique reste commun (choix
  de M pour MC88-M-3) ; aucune ligne ni copie du projet perdu ne reste. Avec CF-E1a, R3 b, R3 c et R3 d valent aussi pour un compte
  limité : CF-E1b n'ouvre aucun rapprochement ni création sans choix.
- **Couplage d'essais avec T1c de `sync-documents`** (mineur 5 de la dernière relecture v12) : T1c modifie le réalignement (versement au
  dossier de récupération des opérations `local` de raison `declared`, dont `connectors.apply`, avant l'échange des copies). Aucun
  fichier commun ; CF-E1b est intégrée **la première** : **T1c, à son intégration, rejoue** `connectors-acces-realignement.test.ts` et
  `connectors-equipe-constat.test.ts` (R1 à R4). C'est écrit au registre (`REGISTRE…:493-496`, « la seconde intégrée rejoue les essais
  de réalignement de l'autre ») et dans le critère « Terminé » de T1c (`sync-documents.md:2321-2322`, « essais de réalignement de
  `cf-E1b` rejoués si elle est intégrée avant ») [V].
- **Limite écrite** : les lignes d'historique (Journal) des connexions écrites sur ce poste se perdent au réalignement
  (2 → 0) ; la trace `connector_syncs` reste et l'écran de la connexion la montre. Cas général des méthodes non
  captées : point ouvert de K (§5).
- **Variante écartée, avec preuve** (v3, G4) : `stationEventKinds: ['connector', 'connector_sync']`. Elle revient sur le
  choix de M pour MC88-M-3 (`service.ts:760`, `M-fournisseurs.md:3894-3897`, constat fermé
  `revues/2026-10-14-reprise-zone-3-mc90.md:26`) ; elle casse `connectors-station.test.ts:81` et
  `connectors-portees.test.ts:57` ; `realign.ts:431-435` reporte **tout** l'historique propre au poste, sans filtre de
  projet (2 lignes de Beta gardées sur B).

**CF8 (D-CF-6 = B [D] : « avant la sortie, les écritures des connecteurs sont répliquées par le point comme les autres données ; d'ici là, limite affichée et rapprochement sûr (CF-E0, CF-E1a, CF-E1b) »)** : écritures répliquées.

1. Méthode captée `connectors.commitWrites { projectId, typeKey, writes[] }` : créations avec identifiants imposés,
   mises à jour et transitions avec révision attendue. Elle ne lit aucune table propre au poste au rejeu, sur le modèle
   de `recordingShares.publishProposals` (`recordings/shares.ts:860-930`). **Appelants** (v11 ; mineur 6 de la relecture v10) :
   tableur, agenda, messagerie **et la voie `applySource` de CF-W** (écritures vers Project OS de T0, §2.21) ; si CF-W est intégrée
   avant CF8, CF8 fait passer T0 par `commitWrites` ; sinon CF-W l'écrit ainsi dès son lot.
2. Précision d'accès `project(projectId)`, nature écriture.
3. Contrôles au point : services du noyau, sous le compte auteur, dans une opération de service `connector` : décision
   d'accès objet par objet (D3-3), workflow et transitions, révision attendue. Un refus refuse toute l'opération et
   nomme la ligne.
4. Provenance fixée par la méthode (`connector`), jamais lue des paramètres. Limite écrite : un client modifié peut se
   dire connecteur ; le compte auteur, lui, vient du jeton.
5. Références : une création répliquée reçoit sa référence du point. La référence locale provisoire n'est jamais
   écrite dans le fichier avant l'accord du point [O, moment A de CF8] — sinon X (§1.5) se reproduit dans le fichier.
   **Même avec des références données par le point, un poste qui n'a pas encore reçu l'objet voit une référence
   inconnue** (U7) : R3 d la laisse « à revoir » ; après réception, R3 b la propose au rattachement. R3 b à R3 d et R4 à
   R6 restent en vigueur. Un `link` proposé par défaut pour une référence donnée par le point est un point ouvert de
   CF8 [O] (§5, point 13).
6. Messagerie (H3) : comptes (`mailCreate`, `mailArchive`) et propositions (`mailPropose`) passent par des méthodes
   captées, ou restent locaux avec le bandeau de `MailPanel.tsx`. Choix technique au moment A de CF8 [O].
7. Atomicité à l'origine [O] : écritures captées puis liens et trace propres au poste ; état intermédiaire tracé, table
   et migration à concevoir au moment A de CF8.
8. **Poste ancien** [V par lecture] : un poste resté à une version qui ne connaît pas la méthode reçoit l'opération, le
   rejeu échoue, elle est comptée « reçue(s) non appliquée(s) ici » (`sync/service.ts:2984` pour le compte, `:2988` pour `last_seq`, `:3028` pour le message, relus à `dfacd919` en v10 ; `:2965` et `:3009` à `5b755ca9`, avant `41a6bc9a`) et `last_seq` avance : l'objet manque sur ce poste jusqu'à un réalignement. Choix technique au moment A de CF8 (K, COORD) [O] :
   - (i) méthode nouvelle et **capacité annoncée** par le poste (précédents `SYNC_CAP_LINK_END`, `SYNC_CAP_COPIES_ACK`,
     `SYNC_CAP_REALIGN_SIGNAL`, `src/core/sync/protocol.ts:347,364,376`) ;
   - (ii) écritures captées sous les méthodes du noyau déjà connues (`items.create`, `items.update`, transitions).
   Recommandation : (ii) si la capture imbriquée le permet sans perte de provenance ; sinon (i).
9. Essais : annexes A, C, H1, I (Z, C) et J (P, Q, PP6) inversées (objet au point et sur B, même référence partout,
   modification acceptée, objet présent après réalignement) ; **U7 inversée** : B crée « Ligne de Bob » par
   `commitWrites`, référence donnée par le point, écrite dans le fichier après l'accord ; A, avant réception, n'écrit
   rien (ligne « à revoir ») ; après réception, la ligne est proposée au rattachement (ou reliée par défaut selon le
   point 13) ; B et le point inchangés, aucun doublon ; H3 inversée ; « point ancien » ; **« poste ancien »** ; e2e à
   deux postes.
10. CF8 retire les bandeaux de CF-E0 qu'elle rend faux (fichiers au §3.3). La synthèse des lignes signalées reste.
11. **Ordre** : CF8 touche `sync/**` dans l'option (i). Les chantiers `sync-finance-portefeuille` (`5b755ca9`), `realign-magasin-sauvegardes` (`90850a5c`) et `realign-copie-chaque-cycle` (`41a6bc9a`, 2026-10-18, constat CS-1) sont **intégrés** : plus aucun chantier en cours sur `sync/service.ts` à `dfacd919` [V ; registre à relire au moment A].
12. **Refus du point et dossier de récupération** (D-SD-9 = A [D] : « le travail jamais accepté par le point (accès au projet perdu, écriture refusée) est gardé dans un dossier de récupération propre au poste, présenté à la personne, exportable et effaçable par elle ; rien n'est retiré sans son choix ») : une opération `commitWrites` refusée par le point (accès perdu, écriture refusée) est gardée entière, avec ses lignes, dans ce dossier. La fonction appartient à `sync-documents` (tranche T3c) ; CF8 l'appelle, elle n'en crée pas une seconde. Tant que T3c n'est pas intégrée [P] : l'opération refusée reste au journal local et s'affiche avec ses lignes (aucune perte silencieuse). Essai : accès retiré entre la création locale et l'envoi.
13. **Le fichier d'échange reste sur le poste** [P, par analogie avec D-SD-11 = A pour les imports : « le fichier d'origine d'un import reste sur le poste qui importe ; seules les lignes importées et validées voyagent »] : la connexion, les liens, la trace et le fichier restent propres au poste ; seules les écritures validées voyagent, par `commitWrites`.
14. **Règles R-ECR-7a et R-ECR-7b de `sync-documents`** (v11 ; mineur 6 de la relecture v10) [V, fiche `sync-documents` de
    `patches18`, table de R-ECR-7a : « `connectors/service.ts` (`:729, 786`), `connectors/mail-service.ts` (`:158, 262`) | projet
    écrivable | **sans objet aujourd'hui** (`connectors.*` déclaré non capté) ; la tranche qui capte ces écritures (CF8, D-CF-6 B, M)
    applique R-ECR-7a/7b avant de retirer `connectors.*` de `uncapturedMethods` »] : CF8 est cette tranche. Elle doit :
    - jouer les contrôles de l'état local de `commitWrites` (projet écrivable, révision attendue) à l'appel et au rejeu du point
      seulement, jamais au rejeu reçu (R-ECR-7a) ;
    - donner la classe de chaque cause de refus de `commitWrites` au point (`classOf`, R-ECR-7b : α, β ou γ ; toute cause non listée
      est γ) ; la classe attendue [P] : refus d'accès ou projet devenu non écrivable : γ, vers le dossier de récupération (point 12) ;
      révision dépassée : β si une opération acceptée avant elle récrit les mêmes champs, sinon γ ;
    - passer à `handled` (ou `exception` pour les méthodes qui ne touchent que des tables propres au poste, `create` et `update` d'une
      connexion) les relevés `pending-capture` de l'inventaire de T0n (`tests/integration/assert-writable-inventory.ts`), dans le
      même lot que le retrait de `connectors.*` de `uncapturedMethods` (sinon l'essai d'inventaire est rouge, ce qui est voulu) ;
    - lister les champs saisis de `commitWrites` pour le dossier de récupération (point 21 de `sync-documents`).
    Fichiers ajoutés à CF8 : `tests/integration/assert-writable-inventory.ts` (après T0n, T3 et T8 de `sync-documents`, une tranche à
    la fois) ; essais de comportement par relevé de cette fiche-là. CF8 attend donc l'intégration de T0n (inventaire) et du mécanisme
    commun de R-ECR-7b (T0r de `sync-documents`, K).
15. **Interface avec CF-W en équipe** (v11) : voir §2.21, « Équipe ». Une écriture vers Project OS de T0, refusée plus tard par le
    point, ne rend fausse aucune écriture faite chez l'outil : les valeurs envoyées à l'outil sont des valeurs déjà acceptées par le
    point (port CF-WK, qui exclut tout champ écrit par une opération de ce poste non `applied`, v12) et portent sur d'autres champs
   que T0 (maîtres « Project OS » contre « la source »). Le refus suit R-ECR-7b et
    le dossier de récupération. Si la valeur écrite par T0 est ensuite retirée du poste, la nouvelle analyse repropose le champ venu
    de l'outil : la base (refaite par T0) et l'outil sont égaux, seul le côté Project OS diffère, et le maître est « la source »
    (`spreadsheet.ts:966-969` à `bedbb95e`, la v11 citait `:630-633`).
16. **Réglages des connexions en équipe : une fois pour l'équipe ou PC par PC** (finition 3, reprise 2 ; REV-IA-1 [D] : « laissé le
    choix » ; lecture de la coordination [C] : « Réglage commun à l'équipe ou PC par PC, au choix de l'administrateur ; secrets dans le
    coffre de chaque PC », **encore à confirmer par le propriétaire** (`PLAN_REPRISE_2026-10-20.md`, §(e), point 2 : « Confirmer les
    lectures de la coordination « à confirmer en fin de revue » (REV-DR-1 à 4, REV-EQ, REV-IA-1, REV-PI-4) » ; aucune trace de cette
    confirmation, `git grep`, reprise 2 ; la coordination la tient) ; REV-DR-12 (f) et REV-IA-5 (b) [D], §1.1) [P pour la mise en
    œuvre, tranche **CF-RC**, qui dépend de cette confirmation] :
    - **Fait** [V, `connectors/index.ts:35-39`] : connexions de tableur ou d'agenda (réseau comprises), liens et synchronisations sont
      **propres au poste** (`stationTables`) ; les comptes de messagerie sont du projet (serveurs sans secret ; mot de passe dans le
      coffre de chaque poste). Aujourd'hui, une connexion à un serveur se règle donc PC par PC ; la messagerie, une fois pour le projet.
    - **Ce que dit la décision** [D] : « laissé le choix » ; rien de plus.
    - **Ce que dit la lecture de la coordination** [C, à confirmer par le propriétaire] : réglage commun à l'équipe ou PC par PC, au
      choix de l'administrateur ; secrets dans le coffre de chaque PC.
    - **Ce que la fiche en tire, si la lecture est confirmée** [P] : l'administrateur choisit, pour l'espace d'équipe, entre « une fois
      pour l'équipe » et « PC par PC ». En mode commun, ce qu'il règle pour une connexion à un serveur ou à un outil (adresse,
      identifiant, descripteur et valeurs, sens, application automatique, et la connexion elle-même) arrive sur les PC de l'équipe ; le
      secret (mot de passe, jeton) reste dans le coffre de chaque PC, **saisi par l'administrateur**, conformément à l'exemple acté de
      REV-IA-5 (b) (« seul Marc saisit le mot de passe du serveur Nextcloud ») et au rangement de `setSecret` et `clearSecret` sous
      « Régler les connexions » (§2.16). En mode PC par PC : comportement d'aujourd'hui. Le choix du mode est un geste de « Régler les
      connexions » (administrateur).
    - **Non retenu, ouvert** [O] : la saisie du secret « par la personne si Marc la lui confie » vient du texte de l'option 1 de la
      question 1 de la préparation (`domaine-F-2026-10-20.md`, §5) ; ni la réponse (« laissé le choix ») ni la lecture de la
      coordination ne la reprennent, et elle contredit l'exemple acté ci-dessus. La fiche ne la retient pas ; si la coordination veut
      l'ouvrir, c'est une question au propriétaire, non posée par la session CF (§5, point 55).
    - **Divergence avec une branche non intégrée** [V, relevée par la relecture de la finition 3, relue par la P-8 de la reprise 2 :
      branche `sd` à `b258c5e7`, toujours sa tête distante, lue dans le dépôt nu `…/scratchpad/cf1a/p8-reprise`] : la fiche `sync-documents` v18.1 écrit, pour le connecteur de coédition, « le secret est au point
      (l'intégrateur signe), et l'adresse est remise aux postes par le point ; le choix « PC par PC » de REV-IA-1 ne s'applique pas au
      secret » (l. 4696-4697 sur `sd`). Cela contredit « secret dans le coffre de chaque PC » pour ce connecteur. Point de coordination
      (§5, point 55) : la fiche CF ne tranche pas pour SD.
    - **Ce qui ne change pas** : une connexion à un **fichier du PC** (tableur, agenda ICS local) reste propre au PC dans les deux modes
      (point 13 ; D-SD-11 par analogie ; REV-IA-5 (b) la range dans « Importer et connecteurs », pas dans les réglages de
      l'administrateur) ; écritures vers Project OS par les services du noyau, sous les droits du compte qui confirme (CF-G).
    - **Pourquoi après CF8** : en mode commun, deux PC peuvent appliquer la même source ou le même fichier distant ; sans écritures
      répliquées et références données par le point (CF8, D-CF-6), chacun créerait ses objets (liens propres au poste, U6, X). CF-RC
      doit dire, au moment A, si les liens d'une connexion commune deviennent communs (rapprochement par l'identifiant distant d'une
      source) ou restent par PC, et qui applique (n'importe quel PC qui a « Modifier » sur « Importer et connecteurs », le point
      dédoublonnant) [O, §5 point 55].
    - **Dépend d'autres domaines** : mécanisme commun de « réglage d'équipe » pour l'IA, les connexions et les extensions (REV-IA-1 vise
      les trois ; proposition [P] : un seul mécanisme, contrat de la coordination, employé par AP pour les fournisseurs —
      `provider_data_settings`, fiche `assistants-projet-admin` — par SEC pour le plafond des extensions et par CF-RC) ; réplication et
      serveur commun (SD, REV-DR-7) ; coffre de chaque PC (inchangé).

### 2.12 Descripteur apporté par une extension déclarative [D pour le principe, P pour la mise en œuvre] (D-CF-10, D-CF-11)

- Nature de contribution nouvelle `connector-source`, dossier `connectors/`, fichier JSON au format
  `project-os/connector-descriptor` v1 (`KNOWN_FORMATS`, `manifest.ts:53-57`). Le nom `connector` reste refusé comme du
  code (`manifest.ts:69-72`).
- Installation par appel au module des connecteurs (`connectors.readDescriptor`, `connectors.importDescriptor`,
  `connectors.setDescriptorEnabled` ; `connectors.installedDescriptors`, `connectors.validateDescriptor` et `connectors.testDescriptor` viennent de CF-S), comme les autres contributions (`extensions/service.ts:740-770`).
- Rangement : table propre au poste `connector_descriptors`, créée par **CF-S** (id, version, JSON, empreinte, origine, validation, essai de connexion, issue du profil rejoué, activé), migration nouvelle ; `extension_contributions` reconstruite pour la nature nouvelle (précédent
  `extensions.0005`).
- **Catalogue et activation** :
  - `connectors.catalog` reste indépendant de tout espace ouvert (`index.ts:56`). Méthode nouvelle
    `connectors.installedDescriptors` (espace requis, CF-S) pour les descripteurs installés, avec origine et signature.
    `ProvidersPage.tsx` affiche les deux listes quand un espace est ouvert.
  - L'activation d'un descripteur installé passe par `availableDescriptors(session)` et `usageContextFor(session)`
    (`descriptor-source.ts`, §2.4), que CF-X étend par `descriptors-store.ts`. La règle d'usage (`usable.ts`) et `service.ts` ne
    changent pas (depuis CF1a, le service prend `usageContextFor(s)` pour contexte par défaut).
    `connectorActivatable` reste réservé au catalogue fourni.
- Sécurité : aucun code ; en-têtes interdits (§2.4) ; adresse saisie par la personne ; secret lié à l'origine ;
  écritures dans Project OS par le moteur, confirmées.
- **État affiché (D-CF-11 = A et B [D] : « un connecteur apporté par une extension est rejoué contre son profil simulé à l'installation, affiché avec son origine, puis « conçu » jusqu'à un test de connexion réussi et tracé »)**, mise en œuvre [P] :
  - l'extension joint un **profil simulé** (format `project-os/connector-profile` v1 : échanges attendus, réponses et résultat attendu, sans code) ; **sans profil, la contribution est refusée à l'installation**, faute de pouvoir la rejouer [O : lecture de « rejoué contre son profil simulé » à confirmer au moment A, §5, point 22] ;
  - le rejeu tourne **dans le produit**, pas seulement dans les essais : un transport simulé en mémoire, injecté dans l'échange borné (`exchange`), sans port ni réseau ; il exécute la lecture, la pagination, la correspondance et l'empreinte du descripteur contre les réponses du profil et compare au résultat attendu ; l'issue est gardée (date, empreinte du descripteur) et affichée (« profil joint rejoué avec succès le … » ou l'échec) ;
  - **rejeu de l'écriture** (v12 ; défaut majeur de la relecture v11, point 3) [P] : un descripteur qui porte `write` (§2.21) ne peut
    passer en `both` que si son profil contient des **échanges d'écriture** (enregistrement avant, requête attendue : méthode, chemin,
    corps JSON exact ; réponse ; enregistrement après d'après la documentation) et que leur rejeu réussit. Le rejeu construit le corps
    par `buildUpdateBody` (§2.21) pour le changement du profil, le compare octet pour octet au corps attendu, et contrôle dans le profil
    lui-même que tout membre de l'enregistrement que le corps ne vise pas est **identique avant et après** (le profil affirme la
    sémantique partielle qu'il prétend). L'issue est rangée **par empreinte du descripteur** (`connector_descriptors`, CF-S) ; un
    descripteur modifié perd son rejeu d'écriture. Sans échanges d'écriture, le descripteur reste en lecture seule. Le même rejeu vaut
    pour un descripteur rangé par CF-S, CF-D ou CF-IA auquel l'administrateur joint un profil (même format) ;
  - l'**origine** (extension, version, signature) est affichée dans `ProvidersPage.tsx` et sur la connexion ;
  - tant qu'aucun **essai de connexion** n'a réussi sur ce poste pour ce descripteur (par un administrateur, tracé : qui, quand, empreinte du descripteur, issue, jamais de valeur reçue), l'état affiché est « conçu » et l'usage est refusé (règle d'usage, §2.18, règle 5). L'essai est la méthode `connectors.testDescriptor` de CF-S : adresse et jeton saisis, jeton en mémoire seulement, un `GET` de la première page ; il ne range ni connexion ni lien (sans cela, la création, refusée tant que l'entrée n'est pas activable, ne permettrait jamais l'essai) ;
  - après un essai réussi, la connexion peut être créée et l'état affiché devient « testé sur ce poste le … par … » (libellé calculé par `descriptors-store.ts`, M), **sans nouvel état** dans `PROVIDER_STATUSES` (§2.14) ; un changement de version du descripteur ou d'adresse de base refait « conçu » [P].
- Désinstallation ou désactivation : la connexion est refusée à l'usage (§2.18), jamais supprimée.

### 2.13 Réseau d'entreprise (CF-R) [P], sans décision du propriétaire

- Constat [V] : `fetch` de Node, sans proxy ni magasin de certificats du système (`remote.ts:137`, `http.ts:18`).
- Proposition, choix technique de la coordination au moment A :
  - (a) port facultatif `httpFetch` dans `ModuleContext`, fourni par le processus principal avec `net.fetch`
    d'Electron ; repli sur `fetch` de Node hors Electron (point, essais) ;
  - (b) option `--use-system-ca` de Node pour TLS (IMAP, SMTP) [H : disponibilité dans le Node d'Electron 44].
- [H] `net.fetch` doit respecter `redirect: 'manual'` et l'interruption par signal : essai avant adoption.
- Essais : proxy local `CONNECT` et autorité privée sous Linux ; même essai sur le Windows hébergé.

### 2.14 Contrats partagés touchés

Additifs, sauf deux changements de sens écrits ci-dessous (valeurs retenues de CF-T ; barrière de version de CF0).
Aucune migration publiée n'est modifiée. Un seul responsable modifie un contrat à la fois ; les tranches qui touchent le
même contrat sont intégrées l'une après l'autre (§3.4). Numéros du code et du registre de cette table relus à `bedbb95e` (finition 1 ;
relecture v13, défaut 5) ; à `5500afbd`, ajouter 1 aux numéros du registre qui dépassent 91. **Colonne « Responsable » relue au registre à
`1e6f63f7`** (reprise 2 ; relecture de la finition 3, défaut 5) : la zone des connecteurs est à CF depuis le 2026-10-20 (ligne CF,
l. 87 ; `UC39.connecteurs`, l. 202 ; `UC39.libelle-verifie`, l. 203 ; « M » des versions précédentes) ; `TECH.etats-integration`
(l. 227) et `TECH.transport-http` (l. 226) sont à AP ; `sync/**`, `src/core/sync/**` et `contracts/api/sync.ts` sont dans la zone de SD
(l. 88), où la v13 écrivait K.

| Contrat | Responsable (registre) | Changement | Tranche |
|---|---|---|---|
| `src/core/contracts/api/connectors.ts` | CF (`UC39.connecteurs`, registre l. 202 à `1e6f63f7` ; fichier partagé de la ligne CF, l. 87 ; M jusqu'au 2026-10-20) ; journal COORD (`CONTRACTS.md` §8) | **CF-E1a (intégrée, `dfbe8fc1` ; journal écrit par `4a291a08`)** : `CONNECTOR_ROW_DECISIONS += 'link'` (additif, l. 113) ; R3 d n'emploie que `keep` et `create`. **CF0 (intégrée, `5b6cd1a6` ; journal `docs/CONTRACTS.md:425`)** : `REMOTE_KINDS += 'rest','carddav','git','ldap','feed'` (l. 144) et types exportés `RemoteKind`, `SOURCE_REMOTE_KINDS`, `SourceRemoteKind` ; `remoteConfigSchema.source?` sous sa forme complète (§2.4, l. 172-179) ; `spreadsheetConfigSchema.direction?: 'incoming'` (l. 88 ; tableur seulement ; `calendar.direction` inchangé) ; `ConnectorAnalysis.source?` de type `ConnectorSourceReading` (l. 477-491). Aucune méthode, aucun `oauth2`. Tous refusés à l'usage tant qu'une tranche ne les traite pas (§2.18). **CF1a** : aucun changement du contrat [P] (`file.format` vaut `'csv'` pour une source, la présence de `source` la distingue, §3.2). **CF-T** (D-CF-12 = B2, S1 [D]) : `ConnectorSyncDetail.valuesWithheld?: true` ; `connectors.rekeyLinks` ; avec lui, `project`, `file`, `result` de `ConnectorFieldChange` (l. 407-409 ; la v13 écrivait 369-371) valent `''` et signifient « non conservé » ; la base des liens garde une empreinte (`hmac1:`, §2.20) ; pas de méthode de purge. **CF4** : `connectors.pages*`. **CF-S** : `connectors.installedDescriptors`, `validateDescriptor`, `testDescriptor`. **CF-X** : `readDescriptor`, `importDescriptor`, `setDescriptorEnabled`. **CF-D** : `connectors.detect`. **CF-IA** : tâche de création dans le cadre des assistants. **CF-W** : `spreadsheet.direction += 'both'`, `RestSourceDescriptor.write` (sans `create` ; `update` avec `semantics: 'partial'`, `merge`, `semanticsDoc` et `fields` de la forme `{ pointer, wholeList? }`, v12), méthode `connectors.setDirection`, détail additif `ConnectorSyncDetail.remote` (nombres seulement ; l'état de chaque enregistrement est sur sa ligne). **CF-W2** (à la sortie, Q-CF-D [D]) : `write.create`, `write.idFrom`, `write.create.findBy`, décision `create_at_tool`. **CF5** : `oauth2` pour `rest`, `connectors.oauth*`. **CF5b** : `auth?` de `connectors.mailCreate`. **CF8** : `connectors.commitWrites` | CF-E1a, CF0, CF-T, CF-S, CF-X, CF-W, CF-W2, CF-D, CF-IA, CF4, CF5, CF5b, CF8 |
| `src/renderer/features/connectors/labels.ts` (`SYNC_DECISION_LABELS`) | CF (zone) | **CF-E1a (intégrée)** : libellé de `link` ; **CF-W2** : libellé de `create_at_tool` | CF-E1a, CF-W2 |
| `src/core/connectors/policy.ts` (correspondance avec la liste commune ; CH-39 résolu) | CF (zone) | **CF-E1a (intégrée ; `VerdictContext` l. 35, `policyVerdict` l. 73 à `4a291a08`)** : une ligne `matched` de décision `link`, hors première synchronisation, compte dans `first_synchronisation` ; filet de R3 d (raison hors catégorie) ; raison « lignes signalées ou en erreur » au lieu de « Rien à synchroniser. » quand rien n'est écrit (compte interne `writes`, v10) ; `VerdictContext` : `replacingCreations?` et `writes?`, facultatifs ; aucune catégorie ni liste nouvelle. Essai d'équivalence de `CONNECTOR_SENSITIVE_ORDER` et de l'ancienne implémentation rejoué sans changement (vert) | CF-E1a |
| `ConnectorCatalogDescriptor` (`src/core/connectors/catalog.ts`) | CF (`UC39.connecteurs`, `UC39.libelle-verifie`, registre l. 202-203 ; M jusqu'au 2026-10-20) | **CF0 (intégrée)** : `alsoFamilies?` (l. 39), `descriptor?: { id, version }` (l. 53) ; entrées rangées par outil (`catalog/<outil>.ts`). **CF-V** (D-CF-1 = A [D]) : `verification?: ConnectorVerification` (date, exécution, tête, e2e, plateforme, base, recette humaine facultative), `verificationComplete`, `OFFICE_FILE_ENTRIES`, type `ConnectorLabelInput` et libellé qualifié (§2.23, forme au §3.3, reprise 2) ; libellé à CF (`UC39.libelle-verifie`, issue (a) du point 19) ; `ConnectorCatalogEntry` étend ce type : ligne du journal des contrats par COORD | CF0, CF-V |
| Format `project-os/connector-descriptor` v1 (`descriptor.ts`) | CF (zone) | interne jusqu'à CF-X ; figé à l'intégration de CF-X | CF1a, CF-X |
| Rapprochement et références (`planSheetSync`, `SheetPlan`, `settleReferences`, `settleCreations`, `writtenDuplicateKeys` ; internes au module) | CF (zone) | **CF-E1a** : R1 à R6, dont R3 b et R3 d ; `SheetPlan.fixedKeys` ; R4 et R5 linéaires. **CF1a** : mode `'incoming'` généralisé sur R1, R2, R3 a | CF-E1a, CF1a |
| Migrations de `connectors` | CF (zone) ; gel à l'intégration (règle 11, `docs/chantiers/README.md:65-67` à `bedbb95e`, l. 81-83 à `5500afbd`, par l'intégrateur, COORD pendant la reprise) | **CF0 (intégrée)** : barrière de version `connectors.0006_barriere_familles` (§2.19, index sans effet sur les données) ; CF4 : `connector_page_*` (dont `connector_page_runs`) ; CF5 : `auth_state` ; CF8 : état intermédiaire ; CF-S : `connector_descriptors` ; CF-W : `connector_remote_writes` (journal propre au poste, v10 ; compte qui confirme `by_id`, `by_name`, et mode, v11) et barrière ; CF-W2 : barrière seule. Numéros à l'intégration. CF-E1a : aucune | CF0, CF-S, CF4, CF5, CF8, CF-W |
| `src/core/providers/status.ts` (`PROVIDER_STATUSES`) | AP (`TECH.etats-integration`, registre l. 227 à `1e6f63f7` ; M jusqu'au 2026-10-20 : la v13 écrivait M, `:221`) ; lu par providers, hosting, sync | **non modifié** [P]. Ajouter un état casse le contrôle de types (`HostingPage.tsx:47`, G5), change `providers.ts:191`, `sync.ts:35,78`, `hosting.ts:114`, et `isActivatable` ne l'activerait pas (`status.ts:26-27`) | — |
| `resolveAccessTarget` (`src/backend/modules/types.ts:754`, inchangé à `bedbb95e`) | COORD (`TECH.capture-operations`), crochet de K-3 | employé, non modifié ; déclaré par le module des connecteurs (`connectors/index.ts:26`, **CF-E1b intégrée**) | CF-E1b |
| `sync.node`, `sync.status` (`contracts/api/sync.ts:38-66,118-145`) | SD (zone, registre l. 88 ; K à `bedbb95e`) | lus, non modifiés ; CF-E0 lit les cinq états de `SyncNode.state` | CF-E0 |
| Port de lecture des écritures non acceptées par le point (v11, élargi en v12) | K à `bedbb95e` ; `sync/**` dans la zone de SD depuis le 2026-10-20 : responsable à fixer par la coordination au moment A de CF-WK | **nouveau, CF-WK** : pour un projet et des identifiants d'objets, rend, par objet, les champs écrits sur ce poste par une opération dont l'état n'est pas `applied` (`open`, `pending`, `interrupted`, `local` de toute raison dont `declared`, `refused` tant que le point n'a pas renvoyé le champ ni qu'un réalignement n'a eu lieu) ; lecture seule ; forme recommandée [P] : port déclaré sur `BackendModule` et fourni par le seul module `sync`, comme `stationCopies?: StationCopiesPorts` (`types.ts:479`, `:772`) ; mécanisme pour les opérations non captées choisi par K au moment A [O] | CF-WK, CF-W, CF-W2 |
| `src/core/connectors/vcard-patch.ts` (v11) | CF (zone) | **nouveau, interne** : `patchVCard`, lecture-modification-écriture d'une carte ; sélection de « Courriel » recopiée de `vcardContact` (v12) ; `src/core/imports/vcard.ts` (lecture commune, R) n'est pas modifié | sous-lot CardDAV de CF-W |
| `src/core/connectors/rest-body.ts` (v12) | CF (zone) | **nouveau, interne** : `buildUpdateBody` (corps d'une mise à jour ou d'une création REST, §2.21) | CF-W, CF-W2 |
| `src/backend/modules/connectors/remote.ts` (`exchange`, `exchangeTyped`, v12) | CF (zone) ; emploie `TECH.transport-http` (AP, registre l. 226) sans le modifier | **interne** : échange borné exporté par CF1a, avec une variante qui rend le genre d'un échec de transport sans texte (§2.6) | CF1a |
| `ConnectorPolicyRun.analysis` (`contracts/api/connectors.ts:577-584`, `analysis` l. 582 ; la v13 écrivait `:522-529`) | CF (`UC39.connecteurs`) | lu, non modifié : CF-E0 (intégrée) y lit les lignes signalées | CF-E0 |
| `src/core/contracts/api/extensions.ts`, `src/core/extensions/manifest.ts`, migrations des extensions | N (`UC38.extensions`, registre l. 197 à `1e6f63f7`) ; `src/core/extensions/**` dans la zone de SEC (l. 91 ; §5, point 53) | nature `connector-source` ; `extension_contributions` reconstruite | CF-X |
| `src/core/providers/secret-binding.ts` | AP (`TECH.transport-http`, registre l. 226 à `1e6f63f7` ; M jusqu'au 2026-10-20) | format v2 OAuth ; v1 lu comme avant | CF5 |
| `src/backend/modules/types.ts` (`ModuleContext`, `BackendModule`) | COORD ; la tenue par `sync-fichiers-hors-portee` n'a plus d'objet (chantier intégré par `778db792`) ; dernier changement : `writeForms` (T6b, `d7bd07e2`) | port `httpFetch` (CF-R) ; port d'ouverture du navigateur (CF5) ; port de lecture de CF-WK sur `BackendModule` si K retient la forme recommandée (v12) | CF-R, CF5, CF-WK |
| `src/core/access/catalog.ts` | fichier partagé, file de la table d'ordre de passage (registre l. 574) ; `UC36.comptes-droits` à IDENTITE (l. 194) ; contrat de la grille par COORD | précisions des méthodes nouvelles ; `commitWrites` en `project()` | CF-S, CF-D, CF-X, CF-W, CF4, CF5, CF8 |
| Déclaration de réplication (`connectors/index.ts:35-39` ; la v13 écrivait `:33-37`) | CF (zone) | tables nouvelles (CF4, CF-S, CF-W : `connector_remote_writes`) ; exclusion de `commitWrites` et des méthodes de messagerie captées (CF8). CF-E1b n'y touche pas | CF4, CF-S, CF-W, CF8 |
| Capacités du protocole (`src/core/sync/protocol.ts`) | SD (zone, l. 88 ; K à `bedbb95e`) | option (i) de CF8 : capacité nouvelle [O] | CF8 |
| `src/core/contracts/sensitive-operations.ts` (`TECH.operations-sensibles`, registre l. 261 à `1e6f63f7`) | COORD | **aucun** : la catégorie `first_synchronisation` et son libellé « premier rapprochement » existent. CF-W écrit vers un outil seulement à la confirmation (§2.21) : une catégorie pour la politique serait un ajout de COORD, hors CF-W [O] | — |
| Cadre des assistants (`assistants-projet-admin` : T0 contrat commun et `src/core/providers/{ask,consent}.ts`, T3 accord, T4 case par assistant, **T6 stockage des réponses** `provider_answers`) | AP (session de domaine) ; journal COORD | **demande O-10 (AC-14) appliquée** : CF-IA ajoute **une tâche et un genre** à `ask.ts` et `consent.ts` (clé de genre jamais réutilisée), emploie le stockage des réponses de T6 (`answers`, `deleteAnswer`), **sans second stockage**, et s'intègre après T0, T3, T4 et T6, en série sur `ask.ts` et `consent.ts` (§2.22). À `bedbb95e`, `ap-T0` est lancée, non intégrée : `ask.ts` et `consent.ts` n'existent pas [V] | CF-IA |

### 2.15 Compatibilité avec les versions et points anciens

- **Version ancienne, même poste ou copie restaurée** [V, G3] : la version actuelle lit une connexion `rest`, `carddav`
  ou `git` comme du WebDAV et peut envoyer `PUT` si le corps se lit comme un tableur ; elle applique en deux sens une
  connexion de tableur « entrante ». Parade : barrière de version de CF0 (§2.19) ; toute version qui la connaît a la
  règle d'usage (§2.18). Essai « version ancienne » : un espace ouvert par la version de CF0 est refusé par la version
  précédente (`WORKSPACE_TOO_NEW`). Sans la barrière, la protection ne tient qu'au format du corps : limite à écrire.
- **Version ancienne face à un lien orphelin, un doublon, une ligne sans lien ou une référence inconnue** : une version
  sans CF-E1a v7 garde le rattachement par référence (H1, C, P, Q, E6), « la première ligne l'emporte » (S, D, Z) et
  la création avec réécriture d'une référence inconnue (U7, EU7, X7). CF-E1a n'a pas de migration. Avec l'ordre CF-E1a
  → CF0 (§3.4) et si la barrière est retenue, toute version qui connaît la barrière a CF-E1a : un espace ouvert par une
  version ≥ CF0 ne s'ouvre plus dans une version sans CF-E1a. Reste la fenêtre entre les deux versions, et le cas sans
  barrière : limite écrite. Une ligne laissée « à revoir » n'écrit rien : une version ancienne qui la relit la
  rapproche ou la crée, comme aujourd'hui.
- **Postes d'une équipe, ou espaces, à des versions différentes, sur un même fichier** (nouveau en v7) : la barrière ne
  joue pas entre deux postes (chacun ouvre sa propre copie). Un poste sans CF-E1a crée et réécrit en croix (U6) ; un
  poste à jour relie alors la ligne réécrite, par son lien, à un autre objet. Aucune parade dans CF-E1a. Limite écrite
  et note de version : « tous les postes et espaces qui relient un même fichier d'échange doivent avoir la version de
  CF-E1a ». Précédent : la limite de T6, « tous les postes d'une équipe à jour avant d'écrire des capacités »
  (commit `5b755ca9`).
- Décision `link` : voir §2.11, Compatibilité de `link`.
- CF4, CF-X, CF5, CF8 (migrations) : l'espace devient illisible par une version qui ne les connaît pas. À écrire dans les
  notes de version.
- **CF8, point ancien** : un point qui ne connaît pas `connectors.commitWrites` la refuse [H] ; essai.
- **CF8, poste ancien** : voir §2.11, CF8 point 8 ; essai obligatoire.
- **CF-W** : une version qui ne connaît que `incoming` refuse `both` par comparaison exacte (§2.18) ; la barrière de CF-W (migration) interdit en plus l'ouverture de l'espace par une version sans CF-W.

### 2.16 Sécurité [P]

- **Droits** (v13 ; remplacé en finition 3 par la puce suivante pour ce qui touche la grille) : chaque méthode nouvelle a sa précision (IDENTITE). Publication, OAuth, **choix du sens d'un échange (CF-W)** et **validation d'un connecteur créé ou apporté (CF-S, CF-D, CF-IA, CF-X)** en administration ; le droit d'utiliser l'assistant de création relève du groupe affiché « Utilisation de l'IA » (D7).
- **Droits selon la grille** (finition 3, reprise 2 ; REV-DR-8, REV-DR-9, REV-DR-10, REV-DR-11, REV-DR-12 (f), REV-IA-5 (b) [D], §1.1 ;
  mise en œuvre [P], tranche **CF-G**) :
  - **Ligne « Importer et connecteurs »** (REV-DR-11) : relier un projet à un fichier du PC (tableur, agenda ICS local) et régler ce
    que fait cette connexion de fichier (type d'objet, colonnes, qui fait foi champ par champ, correspondances de valeurs) ; analyser,
    appliquer et lancer une synchronisation, quel que soit le genre de la connexion. Par défaut « Modifier » pour l'Administrateur et le
    Responsable de projet, « Aucun » pour les sept autres modèles (contenu de départ proposé par `domaine-F-2026-10-20.md`, §6,
    tableau). Proposition : l'analyse, qui n'écrit rien, relève de « Voir » sur cette ligne ; créer ou modifier une connexion de
    fichier, appliquer, lancer, de « Modifier ».
  - **Ligne « Régler les connexions »**, réservée à l'administrateur (REV-DR-12 (f), REV-IA-5 (b)) : tout réglage d'une connexion à un
    serveur ou à un outil en ligne — création et modification d'une connexion réseau (adresse, identifiant, descripteur et valeurs),
    secret (`setSecret`, `clearSecret`), test de la connexion [P], sens (CF-W), application automatique (`setPolicy`), **réglage des
    comptes de messagerie** (`mailCreate`, `mailArchive`, `mailSetSecret`, `mailTest` ; reprise 2), OAuth et identifiant d'application
    (CF5), validation d'un connecteur créé, détecté, proposé par l'IA ou apporté par une extension (CF-S, CF-D, CF-IA, CF-X), choix « une
    fois pour l'équipe ou PC par PC » (REV-IA-1, CF-RC, si sa lecture est confirmée). Exemple acté (REV-IA-5 (b)) : « Léa relie Travaux à
    son tableau de suivi et choisit qui fait foi pour chaque colonne ; seul Marc saisit le mot de passe du serveur Nextcloud. »
  - **Messagerie : réglage et usage distingués** (reprise 2 ; relecture de la finition 3, défaut 4) [V pour le code, O pour le
    rattachement] : le texte acté range la « messagerie » parmi les réglages d'une connexion (« adresse, mot de passe, sens, application
    automatique, messagerie », point b de REV-IA-5) ; la fiche n'y range que le réglage des comptes, ci-dessus. Les autres méthodes
    `mail*` sont des lectures ou des gestes d'usage, qu'aucun texte ne range sous la ligne réservée à l'administrateur : lister les
    comptes (`mailAccounts`) et lire les traces d'envoi (`mailSends`), ouvertes aujourd'hui en lecture ; lire une boîte
    (`mailMessages`), en tirer une proposition (`mailPropose`), préparer et envoyer un message (`mailPreviewSend`, `mailSend`), en
    administration aujourd'hui (choix M-10 de la coordination, réversible, `src/core/access/catalog.ts:396-408`). Leur rattachement à
    une ligne de la grille est ouvert (§5, point 54) ; leur nature d'aujourd'hui reste inchangée d'ici le contrat de la grille.
    L'acceptation d'une proposition née d'un message suit REV-RE-1 (ci-dessous), et non la ligne des connexions.
  - **Constat** [V, `src/core/access/catalog.ts:379-408`] : `connectors.create` et `connectors.update` sont des écritures du groupe
    « connectors », quel que soit le genre ; un Responsable de projet crée donc une connexion WebDAV, CalDAV ou une source avec son
    adresse. Sont en administration : `setSecret`, `clearSecret`, `setPolicy` et la messagerie de `mailCreate` à `mailSend` ; en
    écriture : `archive`, `apply`, `testRemote`, `run` ; en lecture : `list`, `get`, `inspect`, `analyse`, `syncs`, `getSync`, `catalog`,
    `mailAccounts`, `mailSends`. Les lectures sont ouvertes aujourd'hui à l'Observateur, au Contributeur et au Valideur
    (`src/core/access/presets.ts:10`, droit `reads` de ces modèles, l. 31, 44 et 59) ; sous la grille (ligne « Importer et
    connecteurs » fermée par défaut sauf Administrateur et Responsable), elles suivront la ligne où le contrat les range (§5, point 54 ;
    relecture de la finition 3, information I3). CF-G range `create` et
    `update` d'une connexion réseau (`remote` présent) sous « Régler les connexions », d'une connexion de fichier sous « Importer et
    connecteurs », par une décision qui lit les paramètres, avant tout effet.
  - **« Pour modifier, il faut voir » et « la grille fait foi »** (REV-DR-8, REV-DR-9, REV-DR-10 ; reprise 2) : un connecteur ne met à
    jour un objet que si le compte le **voit** (REV-DR-8, condition nécessaire, pas un droit) **et** que sa grille lui permet de le
    **modifier** (REV-DR-9 : « chacun modifie ce que sa grille marque « Modifier » » ; REV-DR-10 : avec « seulement ce qui le concerne »,
    ses éléments, réunions et documents liés, « sans créer ni supprimer ») ; un compte n'écrit pas par un connecteur ce qu'il ne
    pourrait pas écrire à la main (déjà : services du noyau objet par objet, `authorizeServiceWrite` ; filtre des lectures, règle R9).
    Il **ne crée rien dans un domaine qu'il ne voit pas en entier** (REV-DR-11). **Constat** [V, relecture 4, §6, témoins T2 et T3] :
    aujourd'hui, un compte qui ne voit pas tout le projet mais a `items.create` et le groupe « Connecteurs » crée des objets par un
    connecteur (3 par une source d'essai, 2 par un tableur local ; chemin d'avant CF1a) ; l'import a sa garde (`partialAccount`,
    `src/backend/modules/imports/service.ts:515-518`, règle « par projet entier »), les connecteurs non. CF-G l'ajoute pour toute
    création par un connecteur (tableur local ou WebDAV, agenda ICS entrant, sources), avec le même motif que l'import, refus de la
    ligne sans rien créer ; les mises à jour restent permises sur les objets que la grille permet au compte de modifier et qu'il voit ;
    un objet vu mais non modifiable est refusé objet par objet par le noyau, comme à la main. **Précondition de CF1b** : aucune entrée de
    source ne devient activable avant CF-G (relecture 4, §6, point 1).
  - **Ce qui remplace UC08-RO-IMPORT et SEC-3 pour les connecteurs** : REV-DR-11 avec REV-DR-9 et REV-DR-10. Il n'y a plus de « lecture
    seule » à part du compte partiel. Préparation de la coordination [C] (`domaine-F-2026-10-20.md`, §6, point 4) : « Pour Carla, si
    Marc l'ouvre, elle ne met à jour que ses actions, sans rien créer. »
  - **Dépend d'autres domaines** [O] : la grille elle-même (contrat de la coordination : `src/core/access/catalog.ts`, `presets.ts`,
    ce qu'est un « domaine » ; construction par UC08, chantier (b) 1 du plan de reprise ; neuf modèles, REV-DR-4) ; la règle « domaine
    vu en entier », à écrire **une fois** pour l'import et pour les connecteurs (SEC refait SEC-3 et SEC-4 par domaine « après le
    contrat de la grille », `PLAN_REPRISE_2026-10-20.md` §d ; proposition [P] : une fonction commune du noyau des droits, appelée par
    `imports/service.ts` et `connectors/service.ts` ; **responsable unique proposé (CTRL-5) : UC08**, qui construit la grille et tient
    déjà la règle pure du compte partiel `src/core/access/partial-write.ts` (`uc08-RO-1`), dont REV-DR-9 remplace la lecture seule à part
    [P] ; SEC et CF
    l'appellent sans l'écrire ; demande à la coordination, qui choisit et inscrit, §5 point 54 et §6, reprise 2) ; le serveur commun qui vérifie (REV-DR-7, SD) ; l'acceptation d'une proposition
    née d'un message (`mailPropose`), qui suit la grille (« Valider » ou « Modifier » sur le domaine créé, REV-RE-1) ; la ligne
    « Utilisation de l'IA » pour CF-IA (D7 ; REV-IA-5 (c) : ouverte par défaut à l'Administrateur et au Responsable de projet).
- **Lecture qui consomme** [O] : `connectors.analyse` est une lecture (`access/catalog.ts:385`). Pour une source
  réseau, elle consomme le quota du jeton enregistré. Question à IDENTITE : garder « lecture » avec un libellé qui le
  dit, ou passer « écriture » comme `testRemote` (l. 394). Recommandation : garder et le dire.
- **Cible d'accès** [V, CF-E1b intégrée] : le crochet ne rend que le projet de la ligne de connexion du poste, et seulement pour les
  méthodes dont la règle porte sur l'identifiant de la connexion ou de la trace ; un projet absent reste refusé ; une connexion d'un
  autre projet que le poste garde reste refusée (`connectors-acces-realignement.test.ts:362`).
- **Lecteur partiel** (v11) : depuis `e7c7ed4d`, le filtre d'accès retire les lignes d'une synchronisation liées à un objet que le
  compte ne lit pas. Les messages nouveaux de CF-E1a, CF-E0 et CF-W suivent la règle R9 (§2.11) pour que ce filtre suffise : un
  message de ligne ne nomme que l'objet de sa ligne ; un message de synchronisation ne cite ni numéro de ligne, ni identifiant
  distant, ni auteur, ni état d'objet ; les listes de lignes sont faites par l'écran à partir des lignes rendues. Limite : les
  nombres comptent aussi les lignes retirées (limite D9 déjà écrite par `fuites-historique-listes`).
- **Intégrité des objets d'autrui** (corrigé en v8) :
  - une ligne reliée est rapprochée de l'objet de son lien, par sa clé. Si un autre poste ou un autre espace a réécrit
    la référence de cette ligne, le lien désigne une ligne qui n'est plus la sienne, et ce poste ne peut pas le voir
    (U6). La protection est donc chez celui qui écrit : avec CF-E1a, hors première synchronisation, un poste ne
    réécrit pas par défaut une référence de forme Project OS **de sa propre méthode** qu'il ne connaît pas (R3 d), et ne crée **jamais par politique** (R3 h, v8) une ligne dont l'identifiant non vide serait remplacé ; entre méthodes de préfixes différents, la création par défaut sous confirmation reste proposée, avec son avertissement (X7m, limite écrite) ;
  - une clé ambiguë (doublon, lien orphelin seul) n'est rapprochée de rien ;
  - hors première synchronisation, une ligne sans lien n'écrit dans aucun objet sans le choix explicite « Relier la
    ligne à cet objet », et jamais par politique (R3 b, R3 c) ;
  - le connecteur n'écrit jamais une référence déjà portée par une autre ligne, même après une annulation (R4 à R6).
  - Vérifié sur H1, Z, C (annexe I), P6, Q6, E6, F6 (annexe J), U7, EU7, X7, Q7, F7 (annexe K).
  - Restent, écrits comme limites : la première synchronisation d'un fichier déjà écrit ailleurs (règle de l'import),
    montrée, confirmée, jamais par politique (PP6, I7 ; §5, point 11) ; le choix explicite « Créer l'objet » d'une
    ligne R3 d, annoncé ; la création par défaut sous confirmation entre méthodes différentes (X7m) ; un poste ou un espace à une version sans CF-E1a (§2.15).
- **Données envoyées** : source entrante : la requête seulement. Publication : le texte, montré avant l'accord.
- **Données reçues** : non fiables ; JSON et textes bornés ; aucun HTML rendu ; adresses affichées comme texte.
  Conservées dans les objets, la base des liens (y compris liens orphelins et connexions retirées), la trace immuable
  (lignes ignorées comprises), les copies précédentes (connexions en deux sens) et les sauvegardes [V, §1.6]. Règle des sources nouvelles : D-CF-12 = B2, portée S1 [D] (§2.20).
- **Secrets** : coffre, liés à l'origine ; jamais dans une adresse ni un paramètre capté (`SECRET_PARAM`,
  `capture.ts:77`) ; masqués dans les messages ; jamais dans `remote.source`.
- **Réseau** (corrigé en v12 ; mineur 6 de la relecture v11) : une source en `incoming` n'émet que `GET` (`PROPFIND` de lecture
  permis pour CardDAV). En `both` (CF-W), et seulement à la confirmation d'une personne : `PATCH`, ou `PUT` partiel documenté, pour
  une mise à jour REST ; `PUT` avec `If-Match` d'une carte relue pour CardDAV ; `POST` (REST) ou `PUT` avec `If-None-Match: *`
  (CardDAV) pour une création de CF-W2. Jamais `DELETE`. Redirections jamais suivies ; suivant de même origine ; écoute OAuth sur
  `127.0.0.1`, usage unique, `Host` contrôlé. Genre ou sens non traité : aucune requête (§2.18).
- **Disponibilité** : l'analyse tourne dans le processus principal d'Electron (§1.2). CF-E1a v7 la borne : une seule
  simulation des écritures par analyse, calculs linéaires ; 5 000 lignes en moins de 2 s dans les sondes (annexe K4).
- **Licences** : aucune dépendance nouvelle avant LDAP (CF3b) et l'analyse XML des flux (CF-F), évaluées avant adoption (consigne du dépôt).

### 2.17 Limites [P]

- « Testé sur serveur simulé » prouve la conformité au profil écrit d'après la documentation (`checkedAgainst`), pas au
  service réel. D-CF-1 = A fait pourtant de cet essai, dans l'application assemblée avec la recette Windows, le critère de « vérifié » pour les connecteurs : la limite reste affichée, le libellé est qualifié (§2.23).
- Aucune synchronisation planifiée.
- Pièces jointes, commentaires et historique des tickets non repris.
- Récurrences d'agenda lues à la première occurrence.
- Une source réseau ne peut pas être relue dans la transaction (§2.3).
- L'historique (Journal) des connexions d'un poste se perd au réalignement (§2.11).
- Avant CF8 : en équipe, référence différente selon le poste et lignes orphelines « à revoir » après réalignement. **Une ligne dont l'objet est local à un autre poste (créé par son connecteur) reste « à revoir » et bloque sur ce poste la création suivante de même référence prévue (U7b)** ; sortie : retirer la ligne, corriger sa référence, ou créer l'objet ici ; CF8 la résout.
- Avec CF-E1a v7 : une ligne en double, une ligne orpheline, une création refusée (R5), une ligne rapprochée par sa
  référence (R3 b) ou une ligne à référence de forme Project OS inconnue ici (R3 d) restent en erreur ou « à revoir »
  jusqu'à un choix de la personne ou une correction du fichier. Le motif nomme la ligne à corriger ou à décider : pour
  R5, la ligne qui porte la référence ; pour R4, la ligne d'origine d'une cascade. Le contrôle final R6 ne nomme que la
  référence ; il ne sert que de filet (simulation sautée).
- R5 compare aux clés actuelles du fichier : une création dont la référence prévue est celle d'une ligne que la même
  application réécrit attend l'analyse suivante.
- R3 d : un outil tiers dont les identifiants ont la forme préfixe-n d'un type de la méthode (par exemple « A-12 »)
  demande un choix par ligne nouvelle, hors première synchronisation. Contournement : vider ces références ou passer
  par l'import.
- « Créer l'objet » sur une ligne R3 d réécrit la cellule ; le poste ou l'espace qui l'avait écrite relie ensuite la
  ligne à un autre de ses objets. Le message le dit.
- Première synchronisation d'un fichier déjà écrit depuis un autre poste ou un autre espace : rapprochement par
  référence, puis par titre, et création d'une référence inconnue, appliqués à la confirmation (PP6, I7). Une ligne
  rapprochée a `allowed: []` (`spreadsheet.ts:669`) : la personne ne peut pas écarter un seul rapprochement faux ; elle
  renonce à toute la synchronisation, ou corrige le fichier (§5, point 11).
- Postes ou espaces à des versions différentes sur un même fichier (§2.15).
- **Méthode qui lit sans aucun type du préfixe écrit par l'autre, sur un même fichier** (X7m cas 1 ; pas le cas 2, fermé par la v7) : la boucle de X7 reste possible sous confirmation par défaut ; sous politique, R3 h exige une confirmation pour toute création qui réécrirait un identifiant non vide (§2.11). Sous politique, un fichier dont la colonne des références vient d'un autre outil demande donc une confirmation (contournement : CF-E1c, §5 point 16).
- Deux sens (CF-W, CF-W2) : mises à jour de lignes reliées (CF-W) et création chez l'outil, à la confirmation, objet par objet (CF-W2, Q-CF-D [D]) ; jamais de suppression distante ; fenêtre de course résiduelle pour un outil sans écriture conditionnelle ; seuls les champs reliés de maître « Project OS » qui changent sont modifiés chez l'outil, le reste de l'enregistrement est gardé **dans les limites prouvées par un essai ou un rejeu** (§2.21, « Écriture sans perte » : pointeurs d'écriture bornés aux membres d'objet, profondeur fixée par la sémantique déclarée, tableaux jamais visés par un indice) ; **un descripteur qui n'est ni fourni avec l'application ni rejoué en écriture reste en lecture seule** (v12) ; une colonne lue par un pointeur indexé (par exemple le premier responsable) n'est pas écrivable ; outil à écriture par remplacement entier : pas d'écriture ; CardDAV : sept colonnes écrivables ; en équipe, champ écrit sur ce poste par une opération que le point n'a pas acceptée : rien n'est envoyé pour son enregistrement jusqu'à la synchronisation (§2.21, « Équipe »). LDAP : lecture seule en v1 (Q-CF-A [D]).
- **Règle d'origine de l'écriture REST : une attestation, pas une preuve** (v13 ; mineur 6 de la dernière relecture v12). Pour un
  descripteur saisi (CF-S), détecté (CF-D), proposé par l'IA (CF-IA) ou apporté par une extension (CF-X), `both` exige un profil
  d'écriture joint et rejoué avec succès pour l'empreinte du descripteur (§2.12, §2.21). Ce rejeu compare le profil au descripteur
  que le même auteur a écrit : il prouve la cohérence entre le profil, le corps construit par `buildUpdateBody` et la sémantique
  partielle que le profil affirme ; il **ne prouve pas la sémantique partielle de l'outil réel**. Conséquences écrites :
  - un outil ajouté par l'administrateur **reste en lecture seule** tant que celui-ci n'a pas rédigé de profil d'écriture ;
  - un profil faux (qui affirme qu'un champ non visé est conservé alors que l'outil l'efface) peut laisser écrire un enregistrement
    qui perd ce champ chez l'outil ; les parades restent : écriture seulement à la confirmation, champ par champ, jamais par
    politique ; validation du descripteur par l'administrateur ; avertissement fixe à l'écran du réglage du sens pour un
    descripteur qui n'est pas fourni avec l'application (« écriture attestée par l'auteur du profil, non vérifiée par Project OS »)
    [P, CF-W] ;
  - les descripteurs fournis avec l'application (sous-lots d'écriture de CF-W) gardent leur preuve par un essai du dépôt contre un
    profil simulé écrit d'après la documentation, avec la limite générale du serveur simulé (première puce de ce paragraphe).
- Détection (CF-D) : un brouillon issu d'OpenAPI peut être incomplet ; rien n'est deviné (§2.22). Un descripteur créé est propre au poste.
- Connexions existantes (tableur, agenda, WebDAV, CalDAV) : la trace et la base des liens gardent les valeurs (D-CF-12 portée S1, §2.20).

### 2.18 Règle d'usage des connexions (CF0 intégrée, complétée en CF1a et CF-W) [V pour les règles 1 à 6 de CF0 et CF1a (finition 3), P pour CF-W]

**Intégrée avec CF0** (`5b6cd1a6`) [V, code lu et essais rejoués à `bedbb95e`, §1.8 point 12, §1.12] : ce paragraphe décrit ce qui est
construit ; les ajouts de CF1a et de CF-W restent des propositions, marquées comme telles. **Finition 3** : les ajouts de CF1a sont
construits et relus (relecture adverse 4 approuvée, code de `cf1a-build` à `1e6f63f7`) et passent en [V], avec les numéros de ligne
de `1e6f63f7` ; ceux de CF-W restent [P]. **Reprise 2** (relecture de la finition 3, défaut 5) : chaque numéro de ligne de cette
section indique sa tête ; ceux de `bedbb95e` (CF0) sont gardés et suivis de leur équivalent à `1e6f63f7` (code identique à `913bed62`).

- Fonction unique `usageProblem(kind, remote, config, ctx)` dans `src/backend/modules/connectors/usable.ts` (`usable.ts:56-99` à
  `bedbb95e`), qui lit le JSON rangé sans le valider et refuse tout ce qu'elle ne reconnaît pas ; contexte `UsageContext`
  (`activatable`, `entryOfDescriptor`, l. 34-39), remplaçable dans les essais par le constructeur de `ConnectorService` (l. 355). À
  `1e6f63f7` [V] : `usageProblem` l. 72-124 ; `UsageContext` l. 45-55, avec `descriptorOf?` (CF1a) ; `DEFAULT_USAGE_CONTEXT` l. 57-60,
  inchangé (aucun descripteur : toute source refusée) ; constructeur `service.ts:381`, `usage = usageContextFor(s)`.
- **Entrée de catalogue d'une connexion** [V] (l. 90-97 à `bedbb95e` ; l. 106-113 à `1e6f63f7`) : fichier local → `file-spreadsheet` ou `file-calendar` ; réseau → `remote.kind` (`webdav`, `caldav`, `carddav`, `git`, `ldap`, `feed`) ; `rest` → l'entrée qui porte le descripteur
  `remote.source.descriptor` (`ctx.entryOfDescriptor` ; en CF0 : toujours `null`, donc refus ; dès CF1a [V, `usable.ts:106-113`,
  `descriptor-source.ts:43-50`, à `1e6f63f7`] : par le contexte
  `usageContextFor(session)`, qui lit `availableDescriptors(session)` ; la règle 6 et la lecture de la source lisent le même
  `ctx.descriptorOf`, §2.4).
- **Refus, dans l'ordre** :
  1. genre réseau non traité par la version [V] : `TREATED_REMOTE_KINDS` (l. 29 à `bedbb95e` ; l. 35 à `1e6f63f7`) = `webdav`,
     `caldav` ; tout autre genre, inconnu compris, est refusé (l. 61-64 à `bedbb95e` ; l. 77-80 à `1e6f63f7`). **Dès CF1a (v10)** [V, `usable.ts:35-42` et 77-80, `sources/index.ts:73-84`, à `1e6f63f7`], la règle lit
     `sourceOf(remote.kind).capabilities.implemented`, exporté par chaque module `sources/<genre>.ts` et réuni par
     `sources/index.ts` (écrit une fois par CF1a, qui crée les cinq modules : `rest` traité ; `carddav`, `git`, `ldap`, `feed`
     non traités). CF3, CF3b, CF-F et CF7 passent `implemented` à vrai **dans leur propre fichier** de source : ni `usable.ts` ni
     `sources/index.ts` ne sont touchés par elles (mineur de la relecture v9) ;
  2. **équivalence du sens du tableur** : `remote.kind` ∈ {`rest`, `carddav`, `git`, `ldap`, `feed`} ⇔ (`kind = 'spreadsheet'` et
     `spreadsheet.direction` égal à une valeur **traitée par la version**) [V en CF0, l. 66-77 à `bedbb95e` : `TREATED_SOURCE_DIRECTIONS`
     vide, l. 31 ; à `1e6f63f7` : l. 82-93, `TREATED_SOURCE_DIRECTIONS` l. 37]. Valeurs : `incoming` (CF1a) [V, `usable.ts:37` et 82-93 à `1e6f63f7` ; essais R-9 b] ; `both` (CF-W seulement) [P], permis pour `rest` si le descripteur déclare `write.update` **et** (v12, défaut majeur de la relecture v11) si son origine, rendue par `availableDescriptors`, est `fourni` (descripteur livré avec l'application, dont le profil simulé d'écriture est un essai du dépôt) **ou** si le rejeu d'écriture de son profil a réussi pour son empreinte exacte (CF-X, §2.12) ; sinon refus « Ce connecteur n'a pas d'écriture vérifiée par un profil rejoué : lecture seule. » ; permis pour un genre standard si `sourceOf(kind).capabilities.writes` est vrai. **CardDAV** (v10, mineur de la relecture v9) : `writes` vaut faux dans `sources/carddav.ts` jusqu'au sous-lot d'écriture CardDAV, qui le passe à vrai ; entre l'intégration du moteur CF-W et celle de ce sous-lot, `both` est refusé pour `carddav` (essai). `git`, `feed` et `ldap` : `writes` faux. **Comparaison exacte** : toute autre valeur, y compris une valeur future, est refusée partout, 0 requête (essai). Refus : une source sans sens ; un sens sur une connexion de tableur locale, WebDAV ou CalDAV. En CF0, `spreadsheet.direction` est toujours refusé.
     `calendar.direction` (agenda) est hors de cette règle : l'agenda ICS entrant local reste permis
     (`contracts/api/connectors.ts:110` ; `INCOMING_MANUAL` : constante `service.ts:294`, gardes l. 468 politique, 564 exécution,
     707 validation, 1012 analyse, 1321 application par politique, relus à `bedbb95e` ; la v12 citait `:288,431,525`, les finitions de
     CF0 `:293` et l. 452 à 1292 à `583f3d9c`, mineur 2 de la dernière relecture) ;
  3. source `incoming` : tout `master` vaut `file` (« la source ») ; sinon refus [V, l. 79-83 à `bedbb95e` ; en CF0 la règle 2 refuse
     avant ; CF1a : `usable.ts:95-99` à `1e6f63f7`, essai R-9 b « maître Project OS »].
     Source `both` (CF-W) [P] : maîtres par champ permis, tous « la source » à l'activation ; **v11** : un maître « Project OS » n'est permis que sur une colonne écrivable (REST : colonne qui a une entrée dans `write.update.fields`, dont le pointeur a passé les bornes du schéma, v12, §2.21 ; CardDAV : liste exportée par `sources/carddav.ts`, §2.21 « Écriture sans perte ») ; sinon refus avec motif ;
  4. `remote.source` présent ⇔ `remote.kind = 'rest'` [V, l. 85-88 à `bedbb95e` ; l. 101-104 à `1e6f63f7`] ;
  5. entrée absente ou non activable (`designed`) [V, l. 90-97 à `bedbb95e` ; l. 106-113 à `1e6f63f7` ; essai
     `connectors-usage-guard-catalogue.test.ts`] ;
  6. (CF1a) [V, `usable.ts:115-122` à `1e6f63f7`, `sourceValuesProblem` (`descriptor.ts:229`) ; essais R-9 b et R-10] descripteur absent, version différente, valeur de `params` ou `filters` manquante, inconnue ou hors motif ; valeur de
     `params` égale à « . » ou « .. » (finition 2, §2.4).
- **Contrôlée à** [V, `service.ts` à `bedbb95e`] : `create` (l. 760-763, valeurs demandées ; remplace l'ancien contrôle de la seule
  entrée du catalogue), `update` (l. 850-856, après fusion, même pour un simple libellé), et, par `assertUsable` (l. 363-367) sur la
  connexion rangée : `testRemote` (l. 448), `setPolicy` (l. 467), `analyseAny` (l. 556), `run` (l. 563), `analyseFull` (l. 997),
  `applyAny` (l. 1256). À `1e6f63f7` (après CF1a) [V] : `create` l. 845-847, `update` l. 935-940, `assertUsable` l. 418-422,
  `testRemote` l. 503, `setPolicy` l. 526, `analyseAny` l. 622, `run` l. 629, `analyseFull` l. 1082, `applyAny` l. 1389. Toujours
  avant toute lecture réseau et toute écriture. L'appel dans `analyseFull` est une **seconde
  défense** pour les méthodes de l'API (`connectors.analyse`, `apply` et `run` passent par `analyseAny`, `applyAny` et `run`,
  qui refusent déjà avant lui) ; il reste le seul contrôle des méthodes synchrones `analyse` et `apply` du service (fichier
  local), qu'aucune méthode de l'API n'appelle.
- **`create` et `update` jugent les valeurs nouvelles**, après fusion avec la connexion rangée. Une modification qui
  corrige une forme rangée invalide est acceptée ; une modification qui la laisse invalide, même pour un libellé, est
  refusée (H4, S4 et S5). Une modification qui remet la version du descripteur à jour est donc possible, sans retirer la
  connexion ni perdre ses liens.
- **Messages** [V, `usable.ts:63-97` à `bedbb95e` ; l. 79-119 à `1e6f63f7`, règle 6 comprise] : `create` rend le motif précis. Textes intégrés : règle 1 « Le connecteur « rest » n'est pas
  encore testé : il ne peut pas être utilisé. Rien n'est lu ni écrit. » ; règle 2 « Une source « rest » est toujours entrante :
  connexion inutilisable. Rien n'est lu ni écrit. », « Le sens « … » n'est pas traité par cette version : connexion inutilisable. … »,
  « Un sens d'échange (« … ») ne vaut que pour une source d'enregistrements (REST, CardDAV, Git, LDAP, flux), pas pour un fichier
  d'échange ni un agenda : connexion inutilisable. … » ; règle 3 « Source entrante : la source est maître de tous les champs. … » ;
  règle 4 « Une source REST désigne son descripteur : … », « Seule une source REST désigne un descripteur : … » ; règle 5 « Ce connecteur
  n'est pas encore testé : il ne peut pas être utilisé. Rien n'est lu ni écrit. »
- **Reste permis** [V, `expectRefusedEverywhere`, `connectors-usage-guard-commun.ts:136` à `bedbb95e`, l. 148 à `1e6f63f7`] : `list`, `get`, `syncs`, `getSync`,
  `archive`, `setSecret`, `clearSecret`, `catalog` (lire et retirer une connexion inutilisable), sans aucune requête.
- **Essais intégrés** [V, 54 essais verts à `bedbb95e`] : `tests/integration/connectors-usage-guard.test.ts` (création refusée ;
  forme rangée refusée partout, 0 requête, l. 69-159 ; formes traitées inchangées, l. 161-185 ; barrière, l. 187-211), quatre fichiers
  par genre (`-carddav`, `-ldap`, `-feed`, `-git`), `connectors-usage-guard-catalogue.test.ts` (règle 5), `tests/unit/connectors-contract.test.ts`.
- **Ce que CF1a a changé** [V, construit et relu (relecture 4) ; détail au §3.2] : la règle 1 lit les capacités des modules de source au lieu de
  `TREATED_REMOTE_KINDS` ; `TREATED_SOURCE_DIRECTIONS` devient `['incoming']` ; la règle 5 trouve l'entrée d'un descripteur par
  `ctx.entryOfDescriptor` du contexte `usageContextFor(session)` ; la règle 6 est ajoutée (`ctx.descriptorOf`). Les attentes « Le
  connecteur « rest » n'est pas encore testé » de `connectors-usage-guard.test.ts` prennent ces **motifs exacts** [V, sonde f1, avec
  la règle 1 ouverte à `rest` et `incoming` traité ; finition 1, relecture v13 défaut 4] :
  - l. 23-35 (création, attente exacte l. 32), 70-74 (l. 73) et 76-82 (l. 81) : règle 5, « Ce connecteur n’est pas encore testé : il
    ne peut pas être utilisé. Rien n’est lu ni écrit. » (aucune entrée ne porte le descripteur `gitlab-issues` ; la règle 6 n'est pas
    atteinte) ;
  - l. 84-88 (l. 87) **et 149-158** (l. 155) : règle 2, « Une source « rest » est toujours entrante : connexion inutilisable. Rien n’est
    lu ni écrit. » (forme rangée sans sens ; à la l. 149, `update` fournit `spreadsheet: PROJECT_MASTERED`, sans `direction`, et la
    règle juge les valeurs après fusion, `service.ts:850-856`).
  Les cinq attentes réécrites sont rouges à la tête (motif de la règle 1) et vertes avec la règle de CF1a ; les douze autres essais du
  fichier restent verts [V : construction, 5 rouges sur 17 à la tête du service (`…/scratchpad/cf1a/rouge-tete.txt`) ; 17 verts dans
  chaque passage des reprises et des relectures 2 à 4].
- **Prototype** [V, H4, v4, historique] (`garde4-service.diff`, `garde4-contract.diff`) : il ne lit que `spreadsheet.direction` :
  - règle de CF0 : création, test, analyse, application, exécution, modification refusées ; 0 requête ;
  - CF1a simulée (`rest` traité, entrée d'essai activable) avec la règle de la v3 (« sens permis, non exigé ») :
    connexion `rest` rangée sans `direction`, maîtres « fichier » → `PROPFIND`, `GET`, `GET`, `PUT`, corps distant
    réécrit (« A-1;Objet local ») ;
  - même cas avec la règle v4 : refus partout, 0 requête, corps intact ; maître « Project OS » sur une source
    entrante : refusé ; création sans sens : refusée ; création entrante : acceptée ;
  - 18 fichiers, 299 essais existants verts ; contrôle de types vert.
- Effet de bord bienvenu : une entrée ramenée à `designed` arrête aussi les connexions existantes (§1.10, point 8).
- **Aucune entrée activable hors essais** [V, finition 3 ; relecture 4, §6 et §7] : `PROVIDED_DESCRIPTORS = []`
  (`src/core/connectors/descriptors/index.ts:10`) ; aucune entrée de `src/core/connectors/catalog/*.ts` ne porte de `descriptor` ;
  `usageContextFor` ne rend donc aucun descripteur et toute source est refusée partout (essais `connectors-usage-guard.test.ts`,
  « source REST refusée », et « connexion `rest` rangée : refusée partout, 0 requête ») ; le contexte d'essai est injecté par
  `useGuardEnvironment({ usage })`, les `vi.mock` restent dans leurs fichiers (`pool: 'forks'`).
- **Droits de la grille : hors de la règle d'usage** (finition 3 ; REV-DR-11 [D]) [P, tranche CF-G] : la règle d'usage juge la
  **forme** d'une connexion (genre, sens, maîtres, descripteur, entrée), jamais le compte ; elle ne recopie aucun droit. La règle « ne
  rien créer dans un domaine qu'on ne voit pas en entier » et le partage entre « Importer et connecteurs » et « Régler les connexions »
  sont des règles de droits (§2.16), appliqués par CF-G avant les écritures, pour tous les genres. Constat [V, relecture 4, §6] : avec
  l'entrée d'essai injectée, un compte qui lit un seul objet du projet (droits `items.create`, `items.update`, groupe « Connecteurs »)
  crée 3 objets par une source ; même chemin par un tableur local (2 objets) : il précède CF1a. Dans le produit, CF1a n'ouvre aucun
  chemin (puce précédente). CF-G précède donc CF1b, première entrée activable.

### 2.19 Barrière de version (CF0) [V, intégrée avec CF0 ; choix technique réversible]

- Constat [V] : §2.15. Chemins réels : retour à une version ancienne sur le même poste ; restauration d'une sauvegarde
  (base copiée entière, `archive.ts:291`) sur un poste resté ancien.
- Proposition : CF0 ajoute une migration des connecteurs (index sans effet sur les données, par exemple sur
  `connector_connections(transport)`). Une version qui ne la connaît pas refuse l'espace (`WORKSPACE_TOO_NEW`,
  `src/backend/db/migrations.ts:1-5,35-44`) et la restauration (`archive.ts:674-679`, « migrations inconnues »). Ce
  second contrôle s'applique toujours : `known` est obligatoire (`VerifyOptions.known`, `archive.ts:432`) et le module
  des sauvegardes le fournit à chaque inspection et restauration (`backup/index.ts:31,343,352`).
- Effet de l'ordre CF-E1a → CF0 : la barrière couvre aussi CF-E1a (§2.15).
- Coût : un espace ouvert par une version ≥ CF0 ne s'ouvre plus dans une version < CF0. C'est l'effet de toute
  migration nouvelle.
- Alternative : pas de barrière ; limite écrite (« protection par le format du corps seulement »). Non recommandée.
- **Retenue** dans la tranche CF0 (mineur 1 de la dernière relecture v12 : une seule marque ; §5 point 4 fermé), puis **intégrée**
  par la coordination avec la tranche (`5b6cd1a6` ; journal des contrats `docs/CONTRACTS.md:425` : « un espace ou une sauvegarde qui
  porte la barrière est refusé par une version antérieure (`WORKSPACE_TOO_NEW`) »). Choix technique réversible, pas une décision métier.
- **Intégrée** [V, `bedbb95e`] : migration `connectors.0006_barriere_familles` (`migrations.ts:166-178`, `CREATE INDEX IF NOT EXISTS
  connector_connections_transport ON connector_connections (transport)`, aucune donnée touchée) ; empreinte figée
  (`tests/unit/migrations-frozen.test.ts:237`) ; essais « barrière » de `tests/integration/connectors-usage-guard.test.ts:187-211`
  (index seul ; espace et sauvegarde refusés par la version sans la migration, `WORKSPACE_TOO_NEW`), verts à `bedbb95e`.
- Les barrières suivantes (CF-W, CF-W2 ; tables de CF4, CF5, CF8, CF-S) suivent la même règle ; l'entrée de
  `migrations-frozen.test.ts` reste celle de l'intégrateur, une tranche à la fois (fichier partagé, registre l. 87).

### 2.20 Valeurs reçues d'une source : empreinte à la place des valeurs (CF-T) [D pour la règle, P pour la mise en œuvre]

**Décision** [D] D-CF-12 : « B2, portée S1 : pour les nouvelles sources entrantes, la trace ne garde pas les valeurs reçues et la
base des liens les garde en empreinte ; aucune source entrante activable avant cette règle. »

Mise en œuvre [P] (faits du code : §1.6, T1 à T4) :

- **Portée S1** : les sources entrantes nouvelles (`rest`, `carddav`, `ldap`, `feed`, `git`, et toute source dont le descripteur
  vient de CF-S, CF-X, CF-D ou CF-IA). Les connexions existantes (tableur, agenda ICS, WebDAV, CalDAV) gardent leur comportement
  actuel (§1.6) : **limite écrite**, non traitée par S1. Pas de purge (l'option C de la v7 n'est pas retenue : aucune migration de
  purge, aucune méthode `connectors.purge`).
- **Trace** (`connector_syncs.details`, immuable) : par ligne, le champ, le sens, l'issue et une empreinte ; jamais la valeur.
  `ConnectorSyncDetail.valuesWithheld: true`. Les chaînes `project`, `file`, `result` de `ConnectorFieldChange`
  (`contracts/api/connectors.ts:407-409` à `bedbb95e`, obligatoires ; la v13 écrivait 369-371) valent `''` et signifient « non conservé ». Une ligne ignorée est citée
  par son identifiant distant seulement. L'historique affiche « valeur non conservée » (`SyncHistory.tsx`).
- **Base des liens** (`connector_links.base`) : pour chaque champ relié, une empreinte HMAC-SHA-256 préfixée `hmac1:`, calculée
  avec une clé propre à la connexion, tirée à la création et rangée au coffre du poste (`connectors/<id>/link-key`, jamais en
  base). La comparaison à trois points (base, objet, source) compare des empreintes : « changement distant » et « changement
  local » restent distinguables. L'écran affiche « dernier état : non conservé » à la place de la valeur de base. `base` reste une
  colonne texte : aucune migration (la barrière de CF0 interdit à une version ancienne de lire ces liens).
- **Où se fait la comparaison** [P, v9 ; mineur de la relecture v8] : aujourd'hui `planSheetSync` compare des **valeurs**
  (`sameValue(posV, baseV)` et `sameValue(fileV, baseV)` ; comparaison d'un champ `spreadsheet.ts:945-973` à `bedbb95e`, inchangée
  depuis `4a291a08` ; la v12 citait `:612-633`, numéros d'avant CF-E1a, mineur 2 de la dernière relecture). Avec une base en `hmac1:`, comparer une valeur à
  une empreinte donnerait toujours « différent » : tout champ relié serait vu changé des deux côtés, donc en conflit. CF-T ajoute
  à l'entrée du planificateur une fonction pure `fingerprint(champ, valeur)` (fournie par `service.ts` avec la clé du coffre ; absente
  pour le tableur, l'agenda ICS, WebDAV et CalDAV, qui gardent la comparaison par valeurs) ; pour les sources entrantes nouvelles, le
  planificateur compare `fingerprint(posV)` et `fingerprint(fileV)` à `baseV` ; l'égalité `posV`/`fileV` reste une comparaison de
  valeurs. **`spreadsheet.ts` est donc un fichier de CF-T** (ordre CF-E1a → CF1a → CF-T → CF-W).
- **Coffre verrouillé ou clé absente** :
  - *Coffre verrouillé* : analyse refusée (`vaultLockedError`) avec un motif lisible ; rien n'est écrit ; elle redevient possible au
    déverrouillage.
  - *Clé absente* (poste restauré depuis une sauvegarde [H : le coffre est hors des sauvegardes de l'espace, à vérifier au lot],
    coffre réinitialisé) : analyse refusée avec « clé de comparaison absente ». Sortie [P] : une action d'administration
    **« Réinitialiser la comparaison de cette connexion »** (`connectors.rekeyLinks`, précision d'accès : administration ;
    confirmation explicite) fait, dans une transaction : (1) tirer une clé nouvelle et la ranger au coffre ; (2) remplacer chaque
    `base` de la connexion par le marqueur `rekeyed` (aucune empreinte de l'ancienne clé n'est plus comparable) ; (3) tracer qui et
    quand. Aucun lien n'est supprimé, aucun objet n'est touché.
  - *Après la réinitialisation* : pour un champ relié dont la base est `rekeyed`, si la valeur de l'objet et celle de la source
    diffèrent, le planificateur produit un **conflit** à arbitrer (jamais le « maître l'emporte » du cas « champ encore jamais
    synchronisé », `spreadsheet.ts:947-954` à `bedbb95e`, la v12 citait `:614-619`, qui écraserait sans le dire) ; si elles sont égales, la base est refaite avec la clé
    nouvelle. Sans cette sortie, la connexion resterait inutilisable.
  - **Jamais** une comparaison silencieuse qui verrait « tout a changé ». Essais : clé supprimée → refus ; réinitialisation →
    conflits sur les seuls champs qui diffèrent, aucune écriture avant arbitrage ; champs égaux → `inchangé` à l'analyse suivante.
- **Écritures vers l'outil** (CF-W) : leur trace garde de même des empreintes, jamais les valeurs envoyées.
- **Hors de la question** : les valeurs écrites dans les objets (leur historique) ; les valeurs montrées à l'écran de l'analyse (non
  conservées) ; les sauvegardes qui contiennent des objets.
- **Aucune source entrante activable avant CF-T** : CF-T précède l'intégration de toute entrée activable (CF1b, CF2, CF3, CF3b,
  CF-F, CF6, CF7) et de CF-S (qui rend un descripteur installé activable). CF1a n'a aucune entrée activable (§3.2), CF-T peut donc
  suivre CF1a immédiatement.
- **Essais** : annexe D inversée sur une source entrante (T1 : la trace ne contient pas la ligne ignorée ; T2 : la base ne
  contient aucune valeur en clair) ; changement distant, changement local signalé, retour à l'égalité ; coffre verrouillé, clé
  absente ; `connectors.test.ts` et `connectors-calendar-import.test.ts` inchangés (hors portée).

### 2.21 Sens d'un échange choisi par connexion (D-CF-5) : lecture seule par défaut, deux sens activables (CF-W) [D pour la règle, P pour la mise en œuvre]

**Décision** [D] D-CF-5 : « Sens choisi par connexion par l'administrateur : lecture seule par défaut pour les tickets et les
contacts, deux sens activables ; publication seule vers le wiki. » Précisions du 19 octobre 2026 [D] : Q-CF-A « L'annuaire
d'entreprise (LDAP, Active Directory) est en lecture seule en v1. » ; Q-CF-D « (a) : « deux sens » comprend la création chez l'outil
et la mise à jour, avec protection contre les doublons. »

Conséquence : l'invariant de la v7 (« une source REST est toujours entrante, rien n'est écrit vers elle ») devient la valeur par
défaut, non plus une règle absolue.

**Revue du 2026-10-20** [D, §1.1 ; conséquences P] : REV-DR-12 (f) (« connexions = ligne réservée à l'administrateur ») et REV-IA-5 (b)
(« fichier du PC = ligne Import, connexion serveur ou assistant = ligne administrateur ») rangent le choix du sens dans la ligne
« Régler les connexions », réservée à l'administrateur : D-CF-5 (« par l'administrateur ») est confirmée et prend la forme d'une ligne
de la grille au lieu d'une simple nature « administration » (CF-G, §2.16). Pour une connexion à un **fichier du PC**, choisir qui fait
foi par colonne n'est pas un « sens » au sens de D-CF-5 (`spreadsheet.direction` n'existe sur aucune connexion de fichier, §2.18,
règle 2) : il reste à « Importer et connecteurs » (exemple acté : « Léa relie Travaux à son tableau de suivi et choisit qui fait foi
pour chaque colonne »). En équipe (REV-IA-1), le sens fait partie des réglages d'une connexion à un serveur : il vaut une fois pour
l'équipe ou PC par PC, selon le choix de l'administrateur (CF-RC, §2.11 point 16). L'écriture vers l'outil reste confirmée par une
personne, jamais par politique ; cette personne doit avoir « Modifier » sur « Importer et connecteurs » et voir chaque objet envoyé
(REV-DR-8). Une création dans Project OS à partir de l'outil suit la règle de REV-DR-11 (CF-G) ; une création chez l'outil (CF-W2) ne
part que d'objets que le compte voit.

- **Valeurs** [P] : `spreadsheet.direction` ∈ {`incoming`, `both`}. `incoming` : lecture seule, valeur écrite par CF0 et CF1a (seule
  valeur de l'énumération avant CF-W). `both` : valeur ajoutée par CF-W, permise pour `rest` dont le descripteur déclare `write.update`
  **et** qui est fourni avec l'application ou dont l'écriture a été rejouée (v12, ci-dessous « Origine du descripteur »), et pour
  `carddav` après le sous-lot d'écriture CardDAV (`capabilities.writes`, §2.18 règle 2) ; refusée pour `git` et `feed` (aucun chemin
  d'écriture) et pour `ldap` (**Q-CF-A [D] : lecture seule en v1**). Wiki : publication seule (CF4), sans choix de sens.
- **Qui choisit** : l'administrateur, par connexion (précision d'accès en administration, `access/catalog.ts`, IDENTITE ; finition 3 :
  ligne « Régler les connexions » de la grille, REV-DR-12 (f), ci-dessus). Une
  connexion est créée en `incoming` ; passer à `both` est une modification de la connexion, avec un écran qui dit ce qui pourra
  être écrit chez l'outil. Changer le sens change le périmètre d'une politique : `scopeOf` lit `remote` **et** `config`
  (`service.ts:390-395`, l. 394, à `4a291a08`), et `spreadsheet.direction` est dans `config`. La politique doit être reconfirmée.
- **Les maîtres par champ restent le mécanisme** : en `both`, chaque champ relié a un maître, « la source » (défaut) ou « Project
  OS ». **Tous les maîtres valent « la source » à l'activation** : passer à `both` sans choisir de maître n'écrit rien chez
  l'outil. Les règles 2 et 3 du §2.18 s'ajustent (§2.18).
- **Section `write` du descripteur** [P] (données, sans code) : `update?`, `create?` (CF-W2) et `concurrency` (`etag`, `updated-at`
  ou `none`). Absent = lecture seule. **`create?` est réservé à CF-W2** : un descripteur qui le porte est refusé par le schéma tant que
  CF-W2 n'est pas intégrée. Forme de `update` (v12) :

  ```ts
  interface RestWriteUpdate {
    method: 'PATCH' | 'PUT';               // PUT seulement avec semantics 'partial' (ci-dessous)
    path: string;                          // gabarit, mêmes règles que resource.path (§2.4)
    semantics: 'partial';                  // seule valeur en v1 : les membres absents du corps ne changent pas
    merge: 'top-level' | 'deep';           // v12 : profondeur à laquelle la documentation garantit la mise à jour partielle
    semanticsDoc: string;                  // adresse https de la documentation de l'outil qui le dit
    contentType: 'application/json' | 'application/merge-patch+json';
    fields: Record<string /* libellé de colonne */, { pointer: string; wholeList?: true }>;
  }
  ```

  Concurrence : écriture conditionnelle quand l'outil l'offre ; sinon relecture de l'enregistrement juste avant l'écriture et
  comparaison de l'empreinte (fenêtre résiduelle écrite). Pour CardDAV (genre standard, sans descripteur) : `PUT` d'une carte
  **existante** avec `If-Match`, par lecture-modification-écriture ; `UID` et `ETag` viennent de la lecture de CF3 (le sous-lot
  d'écriture CardDAV suit donc CF3). 412 ou 409 : rien n'est écrit **pour cet enregistrement**, et les suivants ne sont pas envoyés
  (séquence ci-dessous) ; l'écriture des enregistrements précédents est faite et tracée.
- **Écriture sans perte chez l'outil** [P, v11, bornée en v12 ; défaut majeur 2 de la relecture v10 et défaut majeur de la relecture
  v11 ; non prototypée]. Constat [V] : un `PUT` CardDAV remplace la ressource vCard entière ; la lecture de CF3 passe par `vcardTable`,
  qui ne rend que 14 colonnes (`VCARD_TABLE_HEADERS`, `vcard.ts:316-331`), et `vcard.ts` n'exporte aucun sérialiseur. Une carte
  reconstruite à partir des colonnes effacerait chez le serveur la photo, les adresses, les notes, les autres numéros et les propriétés
  `X-`. Côté REST, un `PUT` qui remplace l'enregistrement effacerait les autres champs ; et même un `PATCH` documenté comme partiel
  **au premier niveau** remplace un tableau ou un objet imbriqué entiers, comme une fusion JSON Merge Patch (RFC 7396) remplace un
  tableau. Rien de cela ne se rattrape depuis Project OS (aucune compensation, CF-T ne garde que des empreintes). Règle : **seuls les
  champs reliés dont le maître est « Project OS » et dont la valeur change sont modifiés chez l'outil ; tout le reste de
  l'enregistrement est conservé, dans les limites que le schéma borne et qu'un essai ou un rejeu prouve.** Mise en œuvre :
  - **CardDAV : lecture-modification-écriture.** À l'étape 1 de la séquence, la relecture garde en mémoire, pour chaque carte à
    écrire, son texte brut et son `ETag` (budget total de §2.3). Une fonction pure `patchVCard(texte, modifications)`
    (`src/core/connectors/vcard-patch.ts`, nouveau, M ; `vcard.ts`, de R, n'est pas modifié) :
    - n'accepte qu'une carte par ressource (RFC 6352 §5.1 [H : à relire au lot]) et les versions 3.0 et 4.0 ; sinon refus de
      l'enregistrement, rien n'est envoyé pour lui (erreur de ligne) ;
    - **colonnes écrivables** (v1) : « Nom complet » (`FN`, une seule), « Nom » et « Prénom » (composantes 0 et 1 de `N` ; les autres
      composantes gardées telles qu'écrites), « Fonction » (`TITLE`), « Rôle » (`ROLE`), « Note » (`NOTE`, une seule), « Courriel ».
      Une propriété absente est ajoutée avant `END:VCARD`. Deux propriétés candidates (deux `FN`, deux `TITLE`…) : refus de
      l'enregistrement ;
    - **« Courriel »** (v12 ; mineur 4 de la relecture v11) : la propriété visée est **celle que `vcardContact` montre** dans la
      colonne. Constat [V] : `vcardContact` trie les `EMAIL` par `byPreference` (`PREF` présent, ou `TYPE` qui contient `pref`, d'abord ;
      sinon l'ordre du fichier, tri stable), puis écarte les valeurs vides (`vcard.ts:273-276`, `:294`) ; `byPreference` n'est pas
      exportée et `VCardContact` ne rend que des textes. `patchVCard` lit la carte par `parseVCards` (exportée ; chaque
      `VCardProperty` porte sa ligne de début, l. 16-26) et **recopie la règle** : même test de préférence, même tri stable, première
      valeur non vide après `vcardText(…).trim()`. Carte dont aucune adresse n'est non vide mais qui a des `EMAIL` vides : refus de
      l'enregistrement (« adresse à écrire ambiguë ») ; carte sans `EMAIL` : propriété ajoutée. Garde contre une divergence de la copie :
      essai différentiel (ci-dessous). Alternative écartée en v12 : faire exporter la sélection par R (`vcard.ts`), qui ajouterait un
      fichier et un responsable à la tranche ; elle reste possible si R la propose ;
    - **colonnes non écrivables** (v1) : « Organisation » (composantes réunies), « Téléphone » (la cellule porte les types),
      « Autres courriels », « Autres téléphones », « Adresse », « Catégories », « Identifiant ». Un maître « Project OS » sur l'une
      d'elles est refusé par la règle d'usage (§2.18, règle 3), avec le motif. `sources/carddav.ts` exporte cette liste dans ses
      `capabilities` ;
    - remplace la seule ligne logique visée (toutes ses lignes physiques repliées), groupe et paramètres gardés tels qu'écrits,
      valeur échappée et repliée à 75 octets avec la fin de ligne de la carte ; **toutes les autres lignes physiques restent octet
      pour octet** ; texte inchangé : aucun `PUT`.
    Le `PUT` porte `If-Match` avec l'`ETag` relu à l'étape 1 ; l'empreinte des colonnes reliées de la carte relue doit égaler celle
    de l'analyse confirmée (sinon `CONFLICT`, rien n'est envoyé).
  - **REST : mise à jour partielle seulement.** `update.method` vaut `PATCH`, ou `PUT` **seulement** avec `semantics: 'partial'` et
    `semanticsDoc` : la documentation de l'outil dit que les champs absents du corps ne changent pas (cas, par exemple, de l'édition
    d'un ticket GitLab ou Jira [H : à relire sur la documentation au lot, `checkedAgainst`]). `semantics` n'a qu'une valeur en v1 :
    un outil dont la seule écriture remplace tout l'enregistrement n'est pas inscrit en écriture (limite écrite) ; un corps complet
    relu (lecture-modification-écriture JSON) pourra s'ajouter par une tranche à part, s'il le faut.
  - **Pointeurs d'écriture bornés** (v12 ; défaut majeur de la relecture v11, (a)) [P]. Le schéma de `descriptor.ts` refuse, à la
    validation du descripteur (donc avant tout usage et sans requête) :
    - un pointeur qui n'est pas un pointeur JSON (RFC 6901) de **1 à 4 jetons** ;
    - un jeton, une fois `~0` et `~1` décodés, qui ne vérifie pas `^[A-Za-z_][A-Za-z0-9_.:-]{0,63}$` : donc **jamais un indice de tableau**
      (`0`, `12`), **jamais « - »**, jamais un jeton vide ;
    - avec `merge: 'top-level'`, un pointeur de plus d'un jeton (la documentation ne garantit que le premier niveau ; un objet
      imbriqué serait remplacé entier) ; `merge: 'deep'` (fusion récursive des objets, documentée : par exemple RFC 7396, ou le
      `fields` d'une édition Jira [H]) permet jusqu'à 4 jetons ;
    - deux pointeurs égaux, ou dont l'un est un préfixe de l'autre (`/fields` et `/fields/summary`) ;
    - une colonne `as: 'list'` sans `wholeList: true`, ou avec un `listItem` (liste d'objets) ; `wholeList: true` sur une colonne d'un
      autre genre. `wholeList: true` dit que la colonne remplace **tout** le tableau de l'outil : la colonne ne doit être reliée en
      maître « Project OS » que si la liste de Project OS est la liste entière (aperçu de l'écran du sens : « remplace toute la liste
      chez l'outil ») ;
    - une colonne dont le pointeur de **lecture** contient un indice (`/assignees/0/username`) ne peut pas recevoir de pointeur
      d'écriture : elle n'est pas écrivable, et la règle 3 du §2.18 refuse un maître « Project OS » sur elle.
  - **Construction du corps** (v12 ; défaut majeur, (a), point 2) [P] : fonction pure `buildUpdateBody(update, toWrite)`
    (`src/core/connectors/rest-body.ts`, nouveau, M). `toWrite` ne contient que les colonnes de maître « Project OS » dont la valeur
    change ; jamais un champ de maître « la source », jamais un champ non relié. Elle part de `{}` ; pour chaque colonne, dans l'ordre
    des pointeurs, elle crée les objets intermédiaires des jetons (jamais un tableau) et pose au dernier jeton la valeur convertie selon
    `as` : `text` et `url` → chaîne ; `date` → `AAAA-MM-JJ` ; `datetime` → ISO 8601 en UTC ; `list` (`wholeList`) → tableau de chaînes.
    **Jamais `null`** : une valeur vidée dans Project OS pour une colonne écrite met la ligne en erreur (« valeur vide : l'outil ne la
    reçoit pas ; rien n'est écrit pour cet enregistrement ») et sa base est gardée. Le corps est sérialisé en JSON à clés dans l'ordre
    de construction, envoyé avec `contentType`. Le profil simulé de l'outil reproduit la sémantique documentée (`merge`).
  - **Origine du descripteur** (v12 ; défaut majeur, (b), point 3) [P]. Les descripteurs saisis à la main (CF-S), détectés puis modifiés
    (CF-D), proposés par l'IA (CF-IA) ou apportés par une extension (CF-X) peuvent porter `write.update` sans que personne ne vérifie
    leur écriture : `semanticsDoc` n'est qu'une adresse ; l'essai de connexion est un `GET` ; le rejeu du profil n'exécutait que la
    lecture. Règle (§2.18, règle 2) : **`both` n'est permis pour une source REST que si son descripteur est d'origine `fourni`** (livré
    avec l'application ; son profil simulé d'écriture est un essai du dépôt, sous-lot d'écriture par outil) **ou si le rejeu de
    l'écriture de son profil joint a réussi pour son empreinte exacte** (CF-X, §2.12). Avant CF-X, seuls les descripteurs fournis
    peuvent écrire. Un descripteur modifié perd son rejeu. La création chez l'outil (CF-W2) suit la même règle.
  - **Essais imposés** (sous-lot CardDAV et moteur CF-W) :
    - unitaire `tests/unit/connectors-vcard-patch.test.ts` : carte 3.0 avec `PHOTO` en base64 repliée, deux `ADR`, `NOTE`, deux
      `TEL`, `item1.EMAIL` et `item1.X-ABLabel`, `X-CUSTOM`, `CATEGORIES` ; écriture de « Fonction » et de « Prénom » : le texte
      rendu ne diffère de l'entrée que par les lignes `TITLE` et `N` ; toutes les autres lignes physiques identiques ; carte 2.1 :
      refus ; deux `TITLE` : refus ; colonne « Adresse » : refus ; **v12** : `EMAIL;TYPE=pref` en seconde position → c'est elle qui est
      réécrite, la première reste octet pour octet ; `EMAIL` vide en première position puis une adresse → la seconde est réécrite ;
      seulement des `EMAIL` vides → refus ; **essai différentiel** : pour chaque carte d'un jeu d'au moins 40 cartes (ordres et
      combinaisons de `PREF=1`, `TYPE=pref`, `TYPE=INTERNET,pref`, `TYPE=PREF` en capitales, valeurs vides, groupes), la propriété que
      `patchVCard` réécrit porte la valeur `vcardContact(carte).emails[0]` ; rouge contre une sélection « première `EMAIL` du fichier » ;
    - unitaire `tests/unit/connectors-descriptor.test.ts` (fichier de CF1a, étendu par CF-W) : **pointeur d'écriture indexé
      (`/assignees/0/username`) refusé par le schéma** ; « - » refusé ; jeton vide refusé ; deux jetons avec `merge: 'top-level'`
      refusés ; pointeurs en préfixe refusés ; colonne `list` sans `wholeList` refusée ; `PUT` sans `semantics` refusé ;
    - unitaire `tests/unit/connectors-rest-body.test.ts` (nouveau) : corps exact pour un, deux et trois pointeurs, objets intermédiaires
      créés, aucune clé d'un champ non visé, aucune valeur `null`, conversion des dates ;
    - intégration `connectors-sens.test.ts`, CardDAV : **« propriétés non reliées de la carte conservées après écriture »** : le
      serveur simulé garde la carte reçue ; après l'application, elle est relue et comparée à l'originale, ligne par ligne, hors
      la propriété écrite ; rouge contre une écriture reconstruite à partir des colonnes de `vcardTable` ;
    - intégration `connectors-sens.test.ts`, REST : **« `PUT` partiel : champs non reliés et champs de maître « la source »
      conservés chez l'outil »** : enregistrement simulé à six champs, deux reliés, un seul de maître « Project OS » ; le corps reçu
      ne contient que ce pointeur ; après l'écriture, les cinq autres champs sont inchangés sur le serveur ; rouge contre un corps
      qui porte toutes les colonnes reliées ou des `null` ; descripteur `PUT` sans `semantics` ou avec une autre valeur : refusé par
      le schéma, 0 requête ;
    - intégration `connectors-sens.test.ts`, REST (v12) : **« champ tableau non relié conservé chez l'outil après écriture »** :
      enregistrement simulé `{ title, state, assignees: [{username:'a'},{username:'b'}], labels: ['x','y'] }`, serveur qui applique une
      fusion documentée au premier niveau (un tableau présent dans le corps remplace le tableau) ; colonnes « Titre » (maître « Project
      OS », `/title`) et « Responsable » lue par `/assignees/0/username` (maître « la source ») ; après l'écriture du titre,
      `assignees` et `labels` sont identiques ; rouge contre une construction du corps qui reprend les pointeurs de lecture ou toutes les
      colonnes reliées ;
    - intégration `connectors-sens.test.ts`, REST (v12) : **« `both` refusé pour un descripteur dont l'écriture n'a pas été
      rejouée »** : descripteur d'essai injecté par la source de descripteurs, avec `write.update`, origine `detection` (puis
      `saisi`, puis `extension` sans échanges d'écriture) : `connectors.setDirection` vers `both` refusé avec le motif, et une connexion
      rangée dans la base en `both` est refusée partout, **0 requête** ; même descripteur d'origine `fourni` : accepté.
- **CF-W v1 n'écrit que des mises à jour de lignes déjà reliées** [P ; défaut majeur de la relecture v8 ; la création est CF-W2,
  ci-dessous]. L'identité d'une ligne d'une source entrante est « identifiant distant exact, jamais par titre ni par référence »
  (§2.3). Créer un enregistrement chez l'outil sans lire l'identifiant qu'il attribue ni le ranger dans le lien le ferait voir, à
  l'analyse suivante, comme une ligne nouvelle de la source : création de l'objet, puis de l'enregistrement de nouveau, boucle de
  doublons que rien ne défait puisqu'il n'y a jamais de suppression distante.
  - **Objets Project OS absents de la source** : `skip`, sans autre choix, dans CF-W. Le planificateur n'en produit aucun en mode
    entrant (`spreadsheet.ts:531` à `4a291a08`, `incoming ? [] : typeItems`) ; le mode fichier les ajoute par défaut (`add`,
    `spreadsheet.ts:539-540`), ce qui contredirait « passer à `both` sans choisir de maître n'écrit rien chez l'outil ». Une source
    `both` **reste planifiée en mode entrant** : CF-W ajoute seulement des opérations d'écriture pour les lignes **reliées** dont le
    maître d'un champ est « Project OS » ; elle n'emploie jamais le défaut `add` du mode fichier. Fichier touché : `spreadsheet.ts`.
    CF-W2 ajoute la création sur choix, défaut `skip` (ci-dessous).
- **Séquence d'application de N écritures** [P, v10, complétée en v11 et v12 ; non prototypée]. Constat [V] : le seul chemin
  d'écriture distante, `applyRemote` (`service.ts:1241-1287` à `4a291a08`), envoie **un seul** `PUT` conditionnel (fichier entier) :
  passage à blanc, `PUT`, application refaite, `remoteRestore` après un échec. Il ne s'étend pas à N enregistrements : un échec au
  `PATCH` k laisserait k − 1 enregistrements écrits chez l'outil, et le message « Rien n'a été modifié » (l. 1280) serait faux. CF-W
  suit donc une voie à part, `applySource`, dans cet ordre :
  1. **Contrôles** : `inFlight` (une application à la fois par connexion, `service.ts:348`) ; relecture de la source et nouvelle
     analyse ; empreinte identique à celle de l'analyse confirmée, sinon `CONFLICT` et rien n'est envoyé (comme aujourd'hui). La
     relecture garde, pour chaque enregistrement à écrire, son `ETag` et, pour CardDAV, le texte brut de la carte (« Écriture sans
     perte »). **En équipe**, tout enregistrement dont un champ à envoyer a été écrit sur ce poste par une opération que le point n'a
     pas acceptée est retiré des envois (« Équipe », ci-dessous).
  2. **Passage à blanc** des écritures locales (vers Project OS), par les services du noyau, sous le compte qui confirme. Un refus
     du noyau arrête tout ici : aucune requête d'écriture n'est partie ; « Rien n'a été modifié » est alors exact.
  3. **Transaction locale T0, validée avant tout envoi** : changements vers Project OS (champs dont le maître est « la source ») ;
     liens correspondants ; une ligne de journal par écriture prévue, état `prévu`, dans l'ordre d'envoi (identifiant distant
     croissant, ordre fixe et écrit dans la trace).
     - **Base des liens dans T0** (v11 ; [V] sonde S-B, §1.8 point 10) : T0 refait la base des seuls champs qui ne partent pas vers
       l'outil (maître « la source », ou valeur égale des deux côtés). Pour un champ destiné à l'outil, **T0 garde l'ancienne base** ;
       seule Tk la refait, après un 2xx. Raison : si T0 refaisait la base à la valeur de Project OS et que l'outil répondait 412, la
       modification faite chez l'outil serait vue, à l'analyse suivante, comme un changement de ce seul côté, et le maître
       « Project OS » l'écraserait sans conflit (`spreadsheet.ts:969-973` à `4a291a08` ; sonde S-B : `to_file`, sans conflit). Avec
       l'ancienne base, les deux côtés ont changé : conflit à arbitrer (l. 958).
     - **Journal** `connector_remote_writes`, table nouvelle **propre au poste** : connexion, synchronisation, rang, identifiant
       distant, objet, genre `update` (ou `create`, CF-W2), champs et empreintes (jamais de valeur), état, date, **compte qui confirme
       (`by_id`, `by_name`) et mode** (la trace exige `by_name NOT NULL`, `migrations.ts:44`). La trace `connector_syncs` est immuable
       (déclencheur `connector_syncs_no_update`) et ne peut pas suivre l'avancement.
     - Comme les écritures vers Project OS sont faites **avant** les envois, **aucun refus du noyau sur ce poste ne peut survenir
       après un `PATCH`**. En équipe, le point peut refuser T0 plus tard : voir « Équipe ».
  4. **Pour k = 1 à N** : écriture conditionnelle (`If-Match` avec l'`ETag` relu ; sinon `updated-at` ; sinon relecture de
     l'enregistrement et comparaison d'empreinte juste avant), **par `exchangeTyped`** (CF1a, §2.6 ; v12), jamais par `send`, dont les
     textes disent « rien n'a été modifié ». Chaque issue est **classée** :

     | Issue | État du journal | Raison |
     |---|---|---|
     | 2xx | `fait` | transaction Tk, propre au poste seulement : journal k `fait`, base du lien refaite en empreinte pour les champs envoyés, `ETag` nouveau ; aucune écriture du noyau dans Tk |
     | 412, 409 | `refusé` (« modifié chez l'outil ») | écriture conditionnelle refusée : rien n'est écrit |
     | 400, 401, 403, 404, 405, 410, 422, autre 4xx | `refusé` (motif de l'outil, secret masqué) | requête refusée par l'outil, qui ne l'a pas appliquée (sens de HTTP, RFC 9110 §15.5 [H : un outil qui écrit puis répond 4xx serait hors norme ; le profil simulé de chaque outil le vérifie d'après sa documentation]) |
     | 429 | `refusé` (« quota ») | non traitée par l'outil ; pas de nouvel essai dans la séquence (une reprise est une nouvelle analyse confirmée) |
     | 3xx | `inconnu` | redirections jamais suivies ; un 303 après une écriture peut dire qu'elle a eu lieu |
     | 5xx | `inconnu` | l'outil, ou un relais, a pu écrire avant de répondre |
     | échec de transport `sent: 'maybe'` (délai, coupure, réponse trop grosse), réponse illisible | `inconnu` | l'envoi a pu arriver |
     | échec de transport `sent: 'no'` (adresse refusée avant l'envoi, connexion impossible) | `non envoyé` | la requête n'a pas quitté le poste (v12) |

     Après la première issue autre que `fait` : journal k + 1 à N `non envoyé`, arrêt. **Aucun envoi après le premier échec.**
     **Message d'un enregistrement `inconnu`** (v12 ; mineur 2 de la relecture v11), porté par **sa ligne** (`row.warnings`) : « Écriture
     chez l'outil incertaine : <aucune réponse dans le délai de N s | connexion coupée après l'envoi | réponse trop grosse | réponse
     <code> de l'outil>. L'enregistrement a pu être modifié chez l'outil. Rien n'est renvoyé d'office : relancez l'analyse, qui montrera
     son état. » Message d'un enregistrement `non envoyé` faute de connexion : « Outil injoignable avant l'envoi : rien n'a été envoyé
     pour cet enregistrement. »
  5. **Trace finale**, une seule ligne immuable, écrite après la dernière étape : `outcome` `applied` si T0 a changé quelque chose
     ou si au moins un enregistrement est `fait`, sinon `failed` (la contrainte `outcome IN ('applied', 'failed')`,
     `migrations.ts:45`, ne change pas : aucune reconstruction de table). Détail additif `ConnectorSyncDetail.remote` : **nombres
     seulement** (prévus, écrits, refusés, inconnus, non envoyés) ; l'état de chaque enregistrement est porté par **sa ligne**
     (`row.warnings`, ligne de son `itemId`), jamais par une liste à part : le filtre d'accès retire ainsi l'état d'un
     enregistrement relié à un objet que le compte ne lit pas (règle R9, §2.11). Message d'un succès partiel, sans identifiant ni
     numéro de ligne : « Écriture chez l'outil arrêtée : 1 enregistrement écrit sur 3 ; 1 a été modifié chez l'outil depuis
     l'analyse, rien ne lui a été écrit (voir sa ligne) ; 1 non envoyé. Les changements vers Project OS sont appliqués. Relancez
     l'analyse. » « Rien n'a été modifié » n'apparaît **que** si T0 n'a rien changé et qu'aucun enregistrement n'est `fait` ni
     `inconnu`.
  6. **Reprise** : une application interrompue avant l'étape 5 (arrêt de l'application) laisse des lignes de journal `prévu` sans
     trace. À l'ouverture suivante de la connexion, avant toute analyse, ces lignes passent à `inconnu` et la trace manquante est
     écrite (« interrompue »), **au nom du compte qui avait confirmé** (`by_name` lu au journal ; date de l'application, et date du
     constat dans le détail), avec ce que le journal sait. La nouvelle analyse tranche sans rien renvoyer d'office : un champ dont
     la valeur est égale des deux côtés est vu inchangé (`spreadsheet.ts:945-946`) ; **sa base n'est refaite qu'à la prochaine
     application** (`linkOp` `set`, `spreadsheet.ts:1045` ; sonde S-B), pas par l'analyse ; un champ encore différent est
     reproposé, à confirmer, ou vu en conflit si l'outil a changé entre-temps (ancienne base gardée, étape 3).
  - **Équipe** (v11, corrigée en v12 ; mineur 1 de la relecture v11) [P] : une valeur envoyée à l'outil doit être une valeur que le
    point a acceptée. Constat [V] : `sync_ops.state` vaut `open`, `pending`, `applied`, `refused`, `local` ou `interrupted`
    (`sync/index.ts:56`). Hors `applied`, la valeur écrite ici n'est pas (ou pas encore) celle du point :
    - `open`, `pending`, `interrupted` : en cours ou à envoyer ;
    - `local` : jamais synchronisée ; raisons `not-registered` et `old-node` (renvoyables plus tard, `sync/service.ts:3518`, `:569`),
      `out-of-scope` et `too-large` (jamais envoyées, `:2710`, `:2727`), `multi-transaction` et les raisons du contrat de capture, dont
      `declared` (`src/core/sync/journal.ts:36-38` ; `dispatcher.ts:71`) : **toute méthode `connectors.*` est `declared`**
      (`connectors/index.ts:36`), donc toute écriture faite par un connecteur sur ce poste avant CF8 (une autre connexion de tableur
      qui a modifié l'objet, E3, ou la T0 de CF-W elle-même) ;
    - `refused` : l'effet peut rester sur le poste (« l'effet resté ici est présenté par le conflit du point »,
      `sync/service.ts:2829-2839`).
    Règle : quand le poste est d'une équipe (`sync.node` autre que `individual`), **un enregistrement n'est pas envoyé si l'un des
    champs à lui envoyer a été écrit sur ce poste par une opération dont l'état n'est pas `applied`**, quelle que soit sa raison, et,
    pour `refused`, tant que le point n'a pas renvoyé depuis une valeur de ce champ ou qu'un réalignement n'a pas eu lieu. La règle est
    **par champ** : une écriture locale déclarée de la T0 de CF-W, qui ne touche que des champs de maître « la source », ne bloque pas
    l'envoi d'un champ de maître « Project OS » du même objet ; sinon, avant CF8, aucun objet déjà synchronisé par CF-W ne pourrait plus
    être écrit chez l'outil. Sa ligne passe « à revoir » (« Une modification de cet objet faite sur ce poste n'a pas été acceptée par le
    point : rien n'est écrit chez l'outil pour lui. Relancez l'analyse après la synchronisation. »). CF-W ne lit pas `sync_ops` : elle
    appelle le port de K (tranche **CF-WK**, §3.3). Difficulté écrite pour K [V] : une opération `declared` ne nomme pas ses objets dans
    `sync_ops` (les paramètres d'un `connectors.apply` désignent la connexion ; `base_revs` n'est rempli que pour `{ id, rev }` ou
    `{ itemId, baseRev }`, `journal.ts:46-53`) ; CF-WK doit donc ranger les objets et champs écrits par une opération non captée, ou les
    retrouver autrement, au choix de K [O, §5 point 40]. Les écritures T0 (vers Project OS) sont locales avant CF8 (comme aujourd'hui) ;
    après CF8, elles passent par `commitWrites` et le point peut les refuser après les envois : ce refus ne touche que des champs venus
    de l'outil, jamais une valeur envoyée à l'outil ; il suit R-ECR-7b et le dossier de récupération (§2.11, CF8 points 14 et 15).
  - **Pas de compensation** [P] : la fiche n'annule pas chez l'outil les enregistrements déjà écrits. Raisons : CF-T ne garde pas les
    valeurs d'avant (empreintes seulement) ; une écriture de compensation serait une écriture non confirmée, qui pourrait écraser
    une modification faite entre-temps chez l'outil. Chaque enregistrement écrit est juste en lui-même (un champ, un maître).
    C'est le même parti que la publication page par page de D-CF-8 (« page par page, trace exacte, reprise sans doublon ») ; ce
    rapprochement est une analogie de la fiche [P], pas une extension de D-CF-8.
  - **Essais imposés** (`tests/integration/connectors-sens.test.ts`, serveur simulé qui enregistre chaque requête) :
    - **« 412 sur l'enregistrement 2 de 3 »** : requêtes reçues = `PATCH` r1 (200), `PATCH` r2 (412), aucun `PATCH` r3 ; changements
      vers Project OS présents ; journal `fait`, `refusé`, `non envoyé` ; trace `applied`, message qui cite 1 sur 3, 1 modifié chez
      l'outil et 1 non envoyé, sans « Rien n'a été modifié » ; analyse suivante : r1 inchangé ; **r2 en conflit** (l'outil a changé,
      base d'avant gardée) ; r3 reproposé. Rouge contre une T0 qui refait la base des champs destinés à l'outil (r2 serait
      `to_file` sans conflit, sonde S-B) ;
    - **412 sur l'enregistrement 1, T0 vide** : trace `failed`, « Rien n'a été modifié » ;
    - **classement des réponses** : pour chacune de 400, 403, 404, 422, 429 sur r2 : r2 `refusé`, r3 non envoyé ; pour 500,
      502, 503 et 307 sur r2 : r2 `inconnu`, r3 non envoyé, aucun « Rien n'a été modifié » même si T0 est vide ;
    - **délai sur r2, et coupure de r2 après réception du corps** (v12) : r2 `inconnu`, r3 non envoyé ; **ni la trace, ni les
      raisons, ni `warnings` ou `problems`, ni aucun message de ligne ne contient « rien n'a été modifié » (casse ignorée)** ; la ligne
      de r2 porte le message d'un enregistrement `inconnu` ; rouge contre une écriture par `send` (textes des l. 142 et 148 de
      `remote.ts`) ;
    - **outil injoignable avant r1** (v12) : r1 `non envoyé`, aucun envoi ; message « rien n'a été envoyé » ;
    - **arrêt simulé après le `PATCH` r2 réussi, avant T2** : à la réouverture, trace « interrompue » au nom du compte qui avait
      confirmé (et non du compte qui ouvre), r2 `inconnu` ; analyse suivante : r2 `unchanged` avec `linkOp` `set` ; application
      confirmée suivante : **aucun `PATCH` envoyé**, base de r2 refaite ;
    - **refus du noyau au passage à blanc** : zéro requête d'écriture ;
    - **équipe** (v12, une attente par état) : poste d'équipe ; le champ « Titre » de l'objet de r2, de maître « Project OS », écrit
      localement par une opération : `pending` ; `local` `not-registered` ; `local` `old-node` ; `local` `out-of-scope` ; `local`
      `too-large` ; `local` `declared` (une connexion de tableur du même poste a modifié ce titre, E3) ; `refused` avec conflit ouvert ;
      `refused` sans conflit ; `interrupted` → **r2 « à revoir », aucun `PATCH` r2**, r1 et r3 envoyés ; même objet dont seul un champ
      de maître « la source » a été écrit par la T0 précédente de CF-W (`local` `declared`) → r2 **envoyé** ; opération `applied` → r2
      envoyé ; après la synchronisation qui rend `applied` la seule opération en attente, nouvelle analyse : r2 proposé. Rouge contre
      une mise en œuvre qui envoie toute valeur de Project OS, ou qui ne regarde que `open`, `pending` et `interrupted` ;
    - **lecteur partiel** : compte qui ne lit pas l'objet de r2 : la trace et `getSync` filtrés ne contiennent ni
      l'identifiant distant de r2 ni son état.
    Ces essais échouent contre une mise en œuvre qui continue après un 412, qui renvoie un enregistrement, qui écrit « Rien n'a été
    modifié » après une écriture possible, ou qui range l'état des enregistrements hors des lignes.
- **Création chez l'outil (CF-W2)** [**D pour sa présence à la sortie** (Q-CF-D (a), 19 octobre 2026 : « « deux sens » comprend la
  création chez l'outil et la mise à jour, avec protection contre les doublons ») ; **P** pour la mise en œuvre ; tranche à part, après
  CF-W et le choix CF-C ; non prototypée] : `write.create` (méthode, chemin, correspondance du corps, mêmes bornes de pointeurs et même
  `buildUpdateBody` que `update`) et `write.idFrom` (où lire l'identifiant attribué : pointeur JSON de la réponse, ou en-tête
  `Location` ; pour CardDAV, l'`UID` est choisi par Project OS, donc connu d'avance). Même règle d'origine que la mise à jour (rejeu
  d'écriture du profil, ou descripteur fourni). Séquence (la **protection contre les doublons** demandée par la décision) :
  1. **intention** écrite localement avant l'envoi, dans le journal de CF-W (`connector_remote_writes`, genre `create` : connexion,
     objet, empreinte du corps, état `prévu`) ;
  2. envoi (`POST` ; pour CardDAV `PUT` avec `If-None-Match: *`), par `exchangeTyped` ;
  3. lecture de l'identifiant attribué dans la réponse ; **sans identifiant lisible, l'intention passe à « à vérifier » et rien
     d'autre n'est envoyé** ;
  4. **dans une même transaction locale** : lien (identifiant distant exact vers l'objet), trace en empreintes, intention `faite` ;
  5. coupure entre 2 et 4, ou issue `inconnu` : l'intention reste `prévu`. À la reprise, recherche de l'enregistrement par la marque
     déclarée `write.create.findBy` (champ ou étiquette propre à Project OS, écrit à la création) ; trouvé : lien rangé, rien de
     nouveau envoyé ; introuvable, ou outil sans recherche : « à vérifier » à l'écran, **jamais** un second envoi silencieux.
  Décision par objet à la confirmation, jamais par politique ; défaut `skip`. En `both`, le planificateur produit pour chaque objet
  Project OS absent de la source une ligne `new_in_project`, `allowed: ['skip', 'create_at_tool']` (décision nouvelle du contrat,
  libellé dans `labels.ts`), défaut `skip` : **`spreadsheet.ts` est un fichier de CF-W2**. Plusieurs créations suivent la séquence de
  CF-W (une à la fois, arrêt au premier échec, trace d'un succès partiel). En équipe, un objet dont un champ envoyé a une opération non
  `applied` n'est pas créé chez l'outil (règle « Équipe »). Essais : **création puis nouvelle analyse = ligne reliée, inchangée, aucun
  doublon proposé** ; coupure après l'envoi : reprise sans second enregistrement ; réponse sans identifiant : refus avec motif ;
  `findBy` absent et coupure : « à vérifier » ; délai à l'envoi : intention `prévu`, aucun second `POST` à l'application suivante
  tant que `findBy` n'a pas tranché ; jamais de `DELETE`.
- **Jamais de suppression distante** [P] (comme la publication, §2.9) : un objet supprimé dans Project OS est signalé, pas retiré
  chez l'outil. Pas de `DELETE`.
- **Toujours confirmé, jamais par politique** [P, comme « aucune politique au premier lot » des sources] : l'écriture vers un
  outil est une opération sensible nouvelle ; elle ne s'applique qu'à la confirmation d'une personne. Une catégorie de la liste
  commune (`sensitive-operations.ts`, COORD) serait à ajouter pour la politique : hors CF-W [O].
- **Droits et lecture des objets** : l'écriture vers l'outil lit les objets sous les droits du compte qui confirme : un objet que le
  compte ne lit pas n'est ni lu ni envoyé (même principe que D9 des assistants et que la publication, §2.9). Les modifications de
  l'outil vers Project OS passent par les services du noyau (`authorizeServiceWrite`) comme aujourd'hui.
- **Trace** : empreintes seulement (§2.20) ; qui, quand, quel enregistrement distant, quel champ, issue.
- **Compatibilité** : la migration de CF-W crée `connector_remote_writes` (propre au poste : `stationTables` de `index.ts:33-37`,
  `connectors-portees.test.ts:56`) et sert de barrière (§2.19) : une version sans CF-W n'ouvre pas l'espace. La règle d'usage compare
  la valeur **exactement** (CF1a) : une version qui ne connaît que `incoming` refuse `both`.
- **Par outil** : le moteur de CF-W (contrat, règle d'usage, écran du sens, écriture, concurrence, trace) est une tranche ; la
  section `write` d'un outil est un sous-lot par outil (0,3 à 0,5), après le choix de CF-C. Le tableur local, WebDAV et CalDAV ne
  changent pas (leurs maîtres par champ existent déjà).
- **Essais** : serveur simulé qui enregistre chaque méthode : en `incoming`, `GET` seulement ; **objet Project OS absent de la source :
  `skip`, aucune requête d'écriture** ; `both` sans maître choisi : analyse identique à celle de `incoming` ; en `both` avec tous les
  maîtres à la source, aucun `PUT`, `POST` ni `PATCH` ; un maître « Project OS » : `PATCH` conditionnel exact ; 412 sur un seul
  enregistrement : rien d'écrit pour lui ; version du descripteur changée : refus ; valeur `both` lue par la règle de CF1a : refus
  partout, 0 requête ; objet non lisible par le compte : non envoyé ; jamais de `DELETE` ; secret masqué ; **`both` refusé pour
  `carddav` tant que le sous-lot d'écriture CardDAV n'est pas intégré : cas dans `connectors-sens.test.ts`** (v12 ; mineur 3 de la
  relecture v11 : il n'est plus dans `connectors-usage-guard.test.ts` ; le sous-lot CardDAV, qui possède `connectors-sens.test.ts`
  après CF-W, l'inverse dans le même fichier) ; **`both` refusé pour `ldap`** (Q-CF-A ; cas dans `connectors-usage-guard-ldap.test.ts`,
  CF3b) ; **N écritures : les essais de la séquence ci-dessus**.
- **Limites** [P] : un outil sans écriture conditionnelle garde une fenêtre de course entre la relecture et l'écriture ; une
  application de N écritures peut s'arrêter après k − 1 écritures (succès partiel tracé, sans compensation, repris par une nouvelle
  analyse confirmée) ; **seuls les champs reliés de maître « Project OS » dont la valeur change sont modifiés chez l'outil ; le reste
  de l'enregistrement est conservé dans la mesure où l'outil respecte la sémantique que son descripteur déclare** (v12 : en REST, par
  `PATCH` ou `PUT` partiel documenté, pointeurs bornés aux membres d'objet à la profondeur documentée, jamais un indice de tableau,
  tableau entier seulement s'il est déclaré tel ; garanti par un essai pour un descripteur fourni, par le rejeu du profil pour un
  autre ; la conformité du service réel à sa documentation n'est pas prouvée, comme pour toute lecture, D-CF-1 ; en CardDAV, par
  lecture-modification-écriture) ; un descripteur sans écriture prouvée reste en lecture seule ; une colonne lue par un pointeur
  indexé n'est pas écrivable ; un outil dont l'écriture remplace tout l'enregistrement n'est pas inscrit en écriture ; en CardDAV,
  sept colonnes seulement sont écrivables ; une valeur vidée n'est pas envoyée (ligne en erreur) ; en équipe, un champ écrit sur ce
  poste par une opération non acceptée par le point attend la synchronisation ; LDAP en lecture seule (Q-CF-A).

### 2.22 Création d'un connecteur à partir d'un nom ou d'un lien (D-CF-10) [D pour le principe, P pour la mise en œuvre]

**Décision** [D] D-CF-10 : « Project OS crée un connecteur à partir du nom de l'outil ou d'un lien : détection automatique sans
IA (standards OpenAPI, CardDAV, WebDAV, RSS et catalogue d'outils connus), puis assistant IA facultatif pour un outil inconnu ;
l'administrateur valide toujours avant usage. Les connecteurs à code passent par les extensions quand leur isolement Windows (X4)
est validé. » Précision du 19 octobre 2026 [D] (Q-CF-C) : « (a) : à la sortie, détection et catalogue, fichiers de réglages,
extensions et assistant IA facultatif pour créer un connecteur. » : CF-S, CF-D, CF-F, CF-X et CF-IA sont à la sortie. « Facultatif »
reste lu comme « jamais obligatoire pour la personne » : sans assistant, la saisie manuelle et la détection fonctionnent (étape 7).

Parcours [P] (écran « Ajouter un outil » de `ProvidersPage.tsx`, en administration) :

1. **Entrée** : le nom d'un outil ou un lien.
2. **Détection sans IA** (CF-D), dans cet ordre :
   - *catalogue d'outils connus* : table de données (`known-tools.ts`, nom ou domaine vers entrée de catalogue et descripteur
     fourni), sans réseau ;
   - *sondes bornées* sur l'adresse saisie : HTTPS ; `GET` sans identifiant ; 8 requêtes au plus ; 1 Mio au total ; délai de 10 s ;
     redirections jamais suivies ; adresse résolue contrôlée (loopback et réseaux privés refusés sauf confirmation explicite de
     l'administrateur, précédent X3 des extensions). Standards cherchés : **OpenAPI** (`/openapi.json`, `/swagger.json`,
     `/v3/api-docs`) ; **CardDAV, CalDAV, WebDAV** (`/.well-known/carddav` et `caldav`, RFC 6764 ; en-tête `DAV` d'un `OPTIONS` ;
     un `PROPFIND` de profondeur 0 non authentifié est le seul échange non `GET`, réservé à ces trois protocoles) ; **RSS et
     Atom** (balise `link rel="alternate"`, `/feed`, `/rss`, `/atom.xml`, lecture du début du document).
3. **Résultat : une proposition, jamais une connexion** : le connecteur fourni qui convient (catalogue), ou un brouillon de
   descripteur. Pour DAV, la proposition est un genre standard (`webdav`, `caldav`, `carddav`) ; pour RSS et Atom, le genre `feed`
   (CF-F) ; pour OpenAPI, un **brouillon** de descripteur REST (ressources en `GET` qui rendent une liste, pagination reconnue,
   colonnes proposées d'après le schéma) [H : la précision de la génération dépend de la qualité de la description ; ce qu'elle ne
   sait pas déduire reste à saisir par l'administrateur, rien n'est deviné].
4. **Brouillon éditable**, contrôlé par le schéma du descripteur (aucun code, en-têtes interdits, adresse de même origine, §2.4).
5. **L'administrateur valide toujours avant usage** [D] : action « Valider ce connecteur », droit d'administration ; la validation
   garde qui, quand et l'empreinte du descripteur ; modifier le descripteur retire la validation.
6. **« Conçu » jusqu'au test de connexion réussi et tracé** [P, même règle que D-CF-11 B, §2.12 ; R-26 « Un connecteur non testé
   n'est jamais affiché fonctionnel »].
7. **Assistant IA facultatif (CF-IA)**, seulement quand la détection ne conclut pas ou que la personne le demande :
   - *Facultatif* : aucune fonction essentielle n'en dépend (`CLAUDE.md`) ; sans assistant, la saisie manuelle du descripteur
     reste possible (écran de CF-S).
   - *Données* [D, D3 des assistants] : « Les données envoyées à l'IA sont choisies par l'administrateur ; par défaut, le minimum ».
     Le minimum cité par D3 (« références, titres, états, phase, dates ») vise les objets de projet ; l'assistant de création n'en
     envoie aucun. Son minimum [P] est le nom de l'outil, le lien saisi et les pages de documentation publique que l'administrateur
     désigne ; jamais une donnée de projet, une valeur reçue, un identifiant ou un secret.
   - *Accord* [D, D6] : « une case d'accord par assistant, aucune cochée d'avance ; un assistant ou une donnée ajoutés demandent un
     nouvel accord ». **v13 (demande O-10, AC-14 de la fiche des assistants)** [P] : CF-IA est **une tâche et un genre de données**
     ajoutés au cadre des assistants (`src/core/providers/ask.ts` : la tâche nomme ses genres ; `consent.ts` : genre à clé stable,
     par exemple `connector.public-docs`, jamais réutilisée). L'accord est contrôlé par `consentCovers` (T0, T3) : l'assistant qui porte
     la tâche doit être nommé dans l'accord et le genre couvert ; le genre étant nouveau, **un nouvel accord est demandé** (D6), la case
     n'est jamais cochée d'avance (T4). Quel assistant porte la tâche (celui d'administration, ou un assistant propre avec sa case) est
     fixé par la fiche des assistants ; cette fiche suit sa règle [O, AP].
   - *Droit* [D, D7] : « Le droit d'interroger un assistant reste un droit attribuable dans les rôles ; le groupe « fournisseurs »
     est renommé à l'écran en un nom plus parlant, par exemple « Utilisation de l'IA » » : le droit d'utiliser l'assistant de
     création est dans ce groupe (affiché « Utilisation de l'IA »), la validation du connecteur dans le groupe `connectors`.
   - *Réponses* [D, D4 et D8] : gardées sur le poste, visibles et effaçables par leur seul auteur, présentes dans les
     sauvegardes ; la justification est gardée avec la réponse, visible de son seul auteur ; la proposition porte une mention fixe
     (« proposition de l'IA, non vérifiée »). **v13 (O-10)** : CF-IA emploie **le stockage des réponses de T6** de la fiche des
     assistants (table `provider_answers`, `answers.ts`, méthodes `providers.answers` et `providers.deleteAnswer`, cloison par compte et
     masquage après perte d'accès) ; elle **ne crée aucun second stockage** de réponses ni de justifications.
   - *Sortie* : un brouillon **au même format de descripteur**, validé par le schéma ; jamais exécuté ; rejeté s'il est invalide ;
     montré avec ses sources ; il suit les étapes 4 à 6.
   - D9 (« un objet n'est envoyé à l'IA que si le compte lit cet objet ») est sans objet : aucun objet n'est envoyé.
   - Dépend du cadre des assistants de la fiche `assistants-projet-admin` : **T0** (contrat commun, `ask.ts`, `consent.ts`), **T3**
     (accord rattaché aux assistants et aux genres), **T4** (une case par assistant) et **T6** (réponses gardées) ; CF-IA s'intègre
     **après** ces quatre tranches, en série avec les autres tranches de la fiche des assistants sur `ask.ts` et `consent.ts` (ordre
     T0 → T11 → T12 → T15 → T18 de cette fiche, `assistants-projet-admin.md:1054`) ; CF-IA ne recrée aucune de ces fonctions (un
     responsable par fonction). État à `bedbb95e` [V] : `ap-T0` lancée (registre, quatrième vague), non intégrée ; T3, T4 et T6 non
     lancées.
8. **Connecteurs à code** (CF-XC) : par les extensions exécutables, « quand leur isolement Windows (X4) est validé » [D]. État
   lu : X4 « non fait », code d'extension inactivé sous Windows (`PLATFORM_ACTIVATION.win32.active = false`), 27 parcours
   fonctionnels réussis, 10 cas natifs non testés (`docs/STATUS.md:85,93`, `OPEN_QUESTIONS.md:99`). **CF-XC n'est pas prête.**

Rangement [P] : table propre au poste `connector_descriptors` (CF-S), colonne d'origine (`fourni`, `extension`, `detection`,
`assistant`). Un descripteur créé ici est propre au poste (comme les extensions installées, `COLLABORATION.md:251-253`) ; le
partager dans l'équipe n'est pas conçu [O, §5].

Sécurité [P] : les sondes de CF-D sont des requêtes sortantes vers une adresse saisie : mêmes protections que les hôtes réseau des
extensions (adresse résolue contrôlée, bornes de temps, d'octets et de nombre), aucun identifiant envoyé, trace de ce qui a été
sondé (qui, quand, quelle adresse, quelle réponse reconnue). Essais : serveur simulé qui redirige vers une adresse privée
(refusé) ; réponse trop grosse (refusée) ; OpenAPI avec pagination reconnue ; DAV reconnu ; flux Atom reconnu ; aucune requête
non prévue ; assistant : aucune donnée hors minimum, case décochée = aucun envoi.

### 2.23 Passage à « vérifié » pour un connecteur (D-CF-1) (CF-V) [D pour le critère, P pour la mise en œuvre]

**Décision** [D] D-CF-1 : « A : pour la sortie, un connecteur est « vérifié » après un essai contre un serveur simulé, dans
l'application assemblée, avec la recette Windows (le propriétaire assouplit ici, pour les connecteurs, la règle « un test simulé ne
suffit pas » de `DELIVERY_PLAN.md`). D-CF-9 est sans objet. »

- **Effets** : aucun essai sur un service réel n'est exigé (ni logiciel installé par l'équipe, ni compte d'essai chez l'éditeur) ;
  D-CF-9 (conditions de ces essais) tombe ; CF9 de la v7 (`RECETTE_CONNECTEURS.md` pour services réels,
  `scripts/qualification/connecteurs/**`) est supprimée ; CF-V la remplace.
- **Piège de libellé** [V] : `PROVIDER_STATUS_LABELS.verified` vaut « vérifié sur un compte réel » et le commentaire de
  `src/core/providers/status.ts:8-9` dit « seulement après une recette consignée avec le propriétaire (jamais par un chantier) ».
  Afficher « vérifié » pour un connecteur sur le seul critère D-CF-1 A avec ce libellé serait faux. **Proposition** [P] : ne pas
  toucher `PROVIDER_STATUSES` (§2.14, G5) ; garder `simulated` et ajouter à l'entrée de catalogue un attribut
  `verification?: { date, run, platform: 'windows', basis: 'serveur simulé' }` (forme complète au §3.3 : tête, e2e, base selon le
  transport, recette humaine ; reprise 2) ; la page « Fournisseurs » affiche alors « vérifié
  (serveur simulé, application assemblée, recette Windows du … , exécution … ) », le mot « vérifié » n'apparaissant jamais sans
  cette qualification. `verified` (« compte réel ») reste réservé aux fournisseurs. Le test `connectors-policy.test.ts:84`
  (`not.toBe('verified')`) reste vrai. **Responsable du choix : CF** (finition 3) [V, registre à `1e6f63f7`] : ligne
  `UC39.libelle-verifie` (l. 203 : « Libellé qualifié « vérifié » d'un connecteur (D-CF-1 = A) : calculé dans le catalogue des
  connecteurs à partir d'un attribut de vérification complet (serveur simulé, application assemblée, recette Windows datée, exécution) ;
  jamais « vérifié sur un compte réel » ; `PROVIDER_STATUSES` inchangé », responsable CF, « prévu », fichiers
  `src/core/connectors/catalog.ts` et l'essai nouveau de CF-V) ; `TECH.etats-integration` (`src/core/providers/status.ts`) est à AP
  (l. 227) et n'est pas touchée : son commentaire est « mis à jour par la coordination à l'exécution de CF-V (C-3, annonce P-6 à AP) ».
  C'est l'issue (a), « libellé seul », du point 19, recommandée par la fiche et choisie par la coordination le 2026-10-20 (`c08a1ac9`,
  `e6403753`). **La partie code de CF-V est prête** (§3.3, §3.5). (Finitions 1 et 2 : la fonction était tenue par M au registre, et la
  partie code n'était pas déclarée prête ; la finition 2 disait encore `TECH.etats-integration` à M.)
- **La limite de « testé sur serveur simulé »** (§2.17) subsiste et reste affichée : le profil est écrit d'après la documentation
  (`checkedAgainst`), pas contre le service réel.
- **Quelle recette Windows** [D] (Q-CF-B, 19 octobre 2026) : « La recette Windows de D-CF-1 est la recette hébergée (GitHub
  Actions) ; la recette humaine sur Windows 11 seulement pour un connecteur qui ouvre des fichiers Office. » Mise en œuvre [P] :
  - **une exécution qualifiante** est une recette hébergée Windows (`windows-2022`) qui installe l'application (installateur NSIS,
    installation silencieuse) et joue, **sur l'application installée**, l'e2e du connecteur contre son serveur simulé, avec 0 échec
    pour cet e2e ; sont consignés la date, le numéro d'exécution, la tête et la liste des e2e joués [V : la recette hébergée joue déjà
    les e2e sur l'application installée, run 38980506888, « 0 échec », `docs/STATUS.md:17` ; que les e2e des connecteurs existants
    (`connectors-webdav.spec.ts`, `connectors-mail.spec.ts`, `connectors.spec.ts`) en fassent partie est **à relire dans le journal de
    l'exécution** au moment A de CF-V, la fiche ne l'affirme pas] ;
  - **recette humaine en plus** (Windows 11, machine virtuelle locale, `docs/DECISIONS.md:88` ; « attend la qualification »,
    décision 12B) pour un connecteur « qui ouvre des fichiers Office ». Lecture [P] : un connecteur dont le format d'échange est un
    fichier Office, c'est-à-dire `file-spreadsheet` et `webdav` quand le fichier relié est un classeur XLSX, et un connecteur de
    coédition (D-SD-7). Les sources réseau (REST, CardDAV, LDAP, flux, Git), CalDAV, IMAP et SMTP n'en ouvrent pas : la recette
    hébergée suffit ;
  - **CF-V n'attend plus de réponse du propriétaire** : CF0 est intégrée ; la **partie code** de CF-V (attribut, libellé, essai) ne
    touche que `catalog.ts` et un essai nouveau ; le libellé est à CF depuis le 2026-10-20 (point 19, issue (a) ; finition 3) (v13 : `ProvidersPage.tsx` affiche déjà `statusLabel`, il n'est pas modifié) ; chaque exécution hébergée est
    facturable et attend l'accord du propriétaire (`OPEN_QUESTIONS.md:85`) : CF-V regroupe plusieurs connecteurs par exécution [P] (§3.3).
    Le mot « vérifié » ne s'affiche pour aucun connecteur avant une exécution consignée.
- **Textes à mettre à jour** (COORD) : `DELIVERY_PLAN.md:5` (exception pour les connecteurs, citant D-CF-1), `STATUS.md:86` (ligne
  UC-39), `FOURNISSEURS.md:104-105`, le commentaire de `status.ts`. `CLAUDE.md:22` (« un test simulé ne clôt pas un cas d'usage »)
  est une consigne commune du dépôt : l'exception de D-CF-1 vaut pour les connecteurs ; sa mention dans `CLAUDE.md` est au
  propriétaire ou à la coordination [O].

### 2.24 Interfaces avec les autres fiches (décisions du même arbitrage) [P]

Un responsable par fonction (registre) : cette fiche n'en recrée aucune.

- **Coédition en direct** (`sync-documents`, D-SD-7 : « connecteur facultatif (Microsoft 365, ONLYOFFICE ou Collabora), après
  évaluation des licences et du coût ») : un connecteur de coédition est une **entrée de catalogue** (famille « Coédition »,
  « conçu » jusqu'à son test, règle d'usage, §2.18). La fonction (présence, coédition, choix de l'administrateur de l'équipe) est
  celle de `sync-documents` ; cette fiche ne fournit que le cadre (catalogue, état, règle d'usage). Le choix de l'administrateur
  de l'équipe est un réglage d'équipe, pas un réglage de poste. **Finition 3** (REV-EQ-1 [D] : « on fourni uniquement le connecteur
  pas de serveur c'est sa la nouvelle direction » ; Q-SD-22 et Q-SD-23 confirmées) : **aucun serveur de coédition n'est fourni** ;
  SD livre un connecteur par solution (`sd-T13` : ONLYOFFICE Docs, Collabora ; `sd-T13m` : Microsoft 365 s'il est vérifié) que
  l'administrateur renseigne avec la procédure affichée à côté de chaque champ (Q-SD-23 ; « l'utilisateur » = l'administrateur,
  REV-DR-12 (f)) ; ses réglages relèvent de « Régler les connexions » ; s'il est rangé au catalogue des connecteurs, son entrée suit la
  règle d'usage (§2.18) et reste « conçue » jusqu'à son essai ; sa recette humaine sur Windows 11 suit Q-CF-B (connecteur qui ouvre des
  fichiers Office, §2.23). Aucun fichier de cette fiche n'est touché par `sd-T13` sans demande à la session CF (procédure P-9).
  **Secret de ce connecteur** (reprise 2 ; relecture de la finition 3, défaut 3) : la fiche SD non intégrée (`sd` à `b258c5e7`,
  `sync-documents` v18.1, l. 4696-4697) le range « au point (l'intégrateur signe) » et écrit que « le choix « PC par PC » de REV-IA-1 ne
  s'applique pas au secret » ; cette fiche lit REV-IA-1 (lecture de la coordination, à confirmer) comme « secret dans le coffre de
  chaque PC ». Point de coordination, §5 point 55 : la fiche CF ne tranche pas pour SD, et SD ne tranche pas pour les connexions de
  CF.
- **Dossier de récupération** (D-SD-9) : voir CF8 (§2.11, point 12).
- **Règles R-ECR-7a et R-ECR-7b et inventaire de T0n** (`sync-documents`) : CF8 est la tranche qui capte les écritures de
  `connectors.*` ; elle applique R-ECR-7a et R-ECR-7b et passe les relevés `pending-capture` à `handled` (§2.11, CF8 point 14).
  CF-W n'envoie à l'outil que des valeurs acceptées par le point (§2.21, « Équipe »).
- **Filtre d'accès** (`fuites-historique-listes`, intégré par `e7c7ed4d`, COORD) : employé, non modifié ; règle R9 (§2.11).
- **Fichier d'origine d'un import** (D-SD-11) : par analogie, le fichier d'échange d'un connecteur reste sur le poste (§2.11, CF8
  point 13).
- **Assistants** (D3, D4, D6, D7, D8) : CF-IA (§2.22). **Demande O-10 de `assistants-projet-admin`** (AC-14, l. 247-249 ; O-10,
  l. 1247-1248), appliquée en v13 : CF-IA ajoute une tâche et un genre à `src/core/providers/ask.ts` et `consent.ts` (fichiers de la
  fiche des assistants, créés par T0, partagés, une tranche à la fois), emploie le stockage des réponses et des justifications de T6
  (`provider_answers`), sans second stockage, et s'intègre après T0, T3, T4 et T6. Fichiers propres de CF-IA, dans la zone CF :
  construction du minimum envoyé et lecture de la sortie comme un descripteur (`src/backend/modules/connectors/assistant-draft.ts`,
  nouveau) et bouton de l'écran « Ajouter un outil » (CF-D) ; le branchement de la tâche dans le registre des contextes des assistants
  (`providers/contexts/index.ts`, fichier d'AP) est une ligne, à concilier avec la session AP au moment A de CF-IA [O].
- **UC-08 et la grille** (finition 3 ; revue du 2026-10-20 : REV-DR-8, REV-DR-9, REV-DR-11 [D], §1.1 ; **D-UC08-2 et Q-PART remplacées
  par REV-DR-9**, **UC08-RO-IMPORT par REV-DR-9 et REV-DR-11**, **SEC-3 par REV-DR-11** ; relecture 4, §6, point 3) :
  - les écritures d'un connecteur dans Project OS passent par les services du noyau objet par objet (`authorizeServiceWrite`) : un
    compte n'écrit pas par un connecteur ce qu'il ne pourrait pas écrire à la main ; les lectures suivent le filtre d'accès (règle R9) ;
  - il n'y a plus de « lecture seule » à part du compte partiel : ce qu'un connecteur permet suit la ligne « Importer et connecteurs »
    de la grille ; un compte qui a « Modifier » sur cette ligne met à jour ce que sa grille lui permet de modifier, et qu'il voit
    (REV-DR-8, REV-DR-9, REV-DR-10 ; reprise 2), et **ne crée rien dans un domaine qu'il ne voit pas en entier** (REV-DR-11) : règle absente des connecteurs aujourd'hui (§2.16, constat T2 et T3), apportée par
    **CF-G**, précondition de CF1b ; toute connexion à un serveur relève de « Régler les connexions » (administrateur, REV-DR-12 (f)) ;
  - fonctions d'autres domaines : la grille et ses lignes (contrat de la coordination, construction par UC08) ; la règle « domaine vu en
    entier », commune à l'import (SEC) et aux connecteurs ; les boutons « Appliquer » des écrans de connexion absents pour un compte
    qui ne peut pas écrire (même principe que REV-PI-5 (b), REV-ST-3 (b) et REV-DO-3 (e) pour d'autres écrans) : fonction de
    `uc08-visibilite`, CF-E0 n'y touche pas [O] ;
  - essai de la zone CF que la grille fera changer : `tests/integration/connectors-lecteur-partiel.test.ts` (R9), que `uc08-RO-2` devait
    faire passer au rouge (registre, « Demandes C-3 et C-21 », point ouvert de la coordination) ; avec REV-DR-9, la tranche
    `uc08-RO-2` (lecture seule à part) est à revoir par UC08 : l'essai reste à CF, adapté par CF-G ou par la tranche de la grille, avec
    annonce P-6 (§5, point 56).

---

## 3. Tranches

**Deux niveaux de fin.** Une tranche est **terminée** quand : son critère ci-dessous est atteint ; ses essais
nouveaux et existants passent sur l'application assemblée ; `npm run verify` est vert ; le parcours visible, s'il y en
a un, est essayé dans l'application assemblée. Le statut d'**UC-39** ne change pas pour autant : « vérifié » suit
la recette Windows et **D-CF-1 = A [D]** (serveur simulé, application assemblée, recette Windows ; §2.23), et seulement pour les connecteurs. Une tranche de moteur sans entrée activable est
« intégrée », jamais présentée comme une fonction livrée.

**Règle d'intégration** : aucune tranche ne s'intègre si elle rouvre un défaut. Les gardes sont écrites par tranche
(colonne « Ne s'intègre pas sans »). Une tranche qui corrige un défaut porte un essai rouge à la tête et rouge avec le
prototype précédent quand celui-ci a été réfuté (**X7m cas 3 et 4, U7b avec CF-E1a v7** ; U7, EU7, X7, Q7, F7, R5n7, R4n avec CF-E1a v6 ; P6, Q6, E6, F6 avec la
v5 ; Z, C avec la v4 ; Z « collab » pour CF-E1b).

### 3.1 Vue d'ensemble

Colonne « État » (critère de la consigne de révision) : **intégrée** = commit d'intégration sur la branche, relecture approuvée
(§1.11) ; **construite, à intégrer** (finition 3) = construite et relue (relecture adverse approuvée), livraison inscrite à « Livraisons à
intégrer », pas encore intégrée par la coordination ; **en cours** = lancée, dans un arbre de la coordination ; **prête** = aucune question ouverte ne la touche, ses fichiers sont
disjoints de toute autre tranche prête et de tout code en cours, elle est intégrable seule sans rouvrir un défaut, et ses essais
peuvent échouer ; **après X** = aucune question ouverte, mais elle attend X (une tranche, un choix technique, un examen de
chevauchement) ; elle ne devient prête qu'à ce moment, dans une vague aux fichiers disjoints (§3.5). Depuis le 19 octobre, aucune
tranche n'attend une réponse du propriétaire à une question de la session CF ; CF-RC attend en plus la confirmation, par le propriétaire,
de la lecture de REV-IA-1 par la coordination (`PLAN_REPRISE_2026-10-20.md`, §(e), point 2), que la coordination tient (reprise 2).

| Tranche | Contenu | Dépend de (tranches) | Ne s'intègre pas sans | Décisions | Taille | État |
|---|---|---|---|---|---|---|
| CF-E1a | Rapprochement sûr et références uniques : R1 à R6 dont R3 b, R3 c, R3 d, R3 h ; raisons de la politique, lignes en erreur comprises, compte interne `writes` ; règle R9 ; décision `link` ; libellé | — | — | aucune ; D-CF-6 = B (d'ici CF8) | 1,3–1,8 | **intégrée** (`dfbe8fc1`) |
| CF-E0 | Affichage factuel : bandeau (`sync.node`, `sync.status`, cinq états, phrase du tableur), lignes signalées et en erreur citées à partir des lignes rendues, trois emplacements, témoin | — | — | aucune ; D-CF-6 = B (bandeaux retirés par CF8) | 0,7–1,1 | **intégrée** (`ef745ae6`) ; écart et réserve UC-39 à écrire par COORD (§5, point 12) |
| CF-C | Choix des outils prioritaires par la coordination, sur données d'usage publiques ; pour CF6, première ressource, type d'objet et voie par fournisseur (documentaire, §3.3) | — | — | D-CF-2, D-CF-3 (choix délégué) | 0,3–0,5 | **intégrée** (`da565878`, approuvée au tour 4 ; choix [C] provisoire jusqu'à O-1, §1.12) |
| CF-E1b | Cible d'accès des connexions (`resolveAccessTarget`) | CF-E1a (intégrée), CF-E0 (intégrée, témoin) | CF-E1a | aucune | 0,2–0,4 | **intégrée** (`43d0b2ad`) |
| CF0 | Contrats additifs (forme complète de `source`, genres `rest`, `carddav`, `git`, `ldap`, `feed`), règle d'usage, barrière de version, catalogue rangé par outil, emplacements d'écran, témoins « conçu » sans entrée nommée | CF-E1a (intégrée) | règle d'usage dans la même tranche | aucune (barrière retenue, §2.19) | 0,9–1,3 | **intégrée** (`5b6cd1a6`) |
| CF1a | Moteur des sources entrantes, équivalence du sens (comparaison exacte), empreinte, pagination, quotas, budget, versions ; modules `sources/<genre>.ts` et leurs `capabilities` ; **`exchangeTyped` (v12)** ; choix générique des sources dans `ConnectionForm.tsx` et `RestSourceForm.tsx` rempli, cachés tant qu'aucune entrée de source n'est activable (v13 ; fonctions pures dans `sources/source-choice.ts`, finition 1) | CF0 (intégrée) | équivalence dans la même tranche | aucune ; Q-CF-F (construire, corriger en route) | 2,9–4,1 | **construite, à intégrer** (finition 3 : `4cd5738a..ec0ea5d3`, relecture adverse 4 approuvée le 2026-10-23 ; M1 et M2 corrigés par les finitions, `913bed62` ; e2e et suite complète avant la livraison ; §3.2, « Livraisons à intégrer ») |
| CF-G | Droits de la grille côté connecteurs (finition 3, §2.16) : ligne « Importer et connecteurs » (relier un fichier du PC, analyser, appliquer, lancer) et ligne « Régler les connexions », réservée à l'administrateur (toute connexion à un serveur ou à un outil : `create` et `update` réseau, secret, test, sens, politique, réglage des comptes de messagerie) ; **aucune création par un connecteur dans un domaine que le compte ne voit pas en entier**, pour tous les genres (tableur local et WebDAV, agenda ICS entrant, sources), même motif que l'import ; mises à jour permises seulement sur les objets que la grille permet au compte de modifier, et qu'il voit (reprise 2) ; essai tiré du témoin T2 de la relecture 4 (création refusée), et T3 (tableur) | contrat de la grille (COORD : `access/catalog.ts`, `presets.ts`, définition du domaine) ; fonction « domaine vu en entier » commune avec l'import (responsable unique proposé : UC08 ; appelée par SEC et CF, §6) | — | REV-DR-8, REV-DR-9, REV-DR-11, REV-DR-12 (f), REV-IA-5 (b) | 0,6–1,0 [H] | après le contrat de la grille ; **précondition de CF1b** (aucune entrée de source activable avant elle) |
| CF-R | Proxy et certificats du système | CF1a | — | aucune | 0,8–1,5 | après CF1a |
| CF-T | Conservation des valeurs reçues : trace sans valeurs, base des liens en empreinte, comparaison par empreintes, réinitialisation de la clé (§2.20) ; écran de l'analyse | CF1a | — | D-CF-12 = B2, S1 | 0,8–1,5 | après CF1a |
| CF-S | Magasin des descripteurs du poste, validation par l'administrateur, essai de connexion, état et origine affichés (§2.12, §2.22) | CF1a, CF-T | CF-T | D-CF-10, D-CF-11, Q-CF-C | 1,0–1,6 | après CF-T |
| CF-X | Descripteur apporté par une extension déclarative + profil simulé rejoué à l'installation, **écriture comprise (v12)** | CF-S ; CF-W pour le rejeu d'écriture | — | D-CF-10, D-CF-11 ; à la sortie (Q-CF-C) | 1,8–2,9 | après CF-S et CF-W (file commune) |
| CF-D | Détection sans IA : catalogue d'outils connus, OpenAPI, CardDAV, WebDAV, RSS (§2.22) | CF-S | — | D-CF-10, Q-CF-C | 1,0–1,6 | après CF-S |
| CF-F | Source « flux » RSS et Atom, entrante ; ligne d'import dans `catalog.ts` | CF1a, CF-T | CF-T | D-CF-10, Q-CF-C | 0,6–1,0 | après CF-T (composant XML à évaluer) |
| CF-IA | Assistant IA facultatif de création d'un connecteur (§2.22) : une tâche et un genre ajoutés à `ask.ts` et `consent.ts`, réponses dans le stockage de T6 (O-10) | CF-D, CF-S ; **T0, T3, T4 et T6** de `assistants-projet-admin` (AC-14) | T6 (stockage des réponses) ; aucun second stockage | D-CF-10 ; D3, D4, D6, D7, D8 ; à la sortie (Q-CF-C) | 1,0–1,6 | après CF-D, CF-S et T0, T3, T4, T6 des assistants (`ap-T0` lancée, non intégrée) |
| CF1b | Premier descripteur de forge (**GitHub**, tickets d'un dépôt, choix CF-C), e2e paramétré | CF1a, CF-T, **CF-G** (finition 3), CF-C (intégrée) | CF-T ; **CF-G** (REV-DR-11 : aucune entrée de source activable avant elle) | D-CF-3 (par CF-C), D-CF-12, REV-DR-11 | 0,6–0,9 | après CF-T, CF-G et O-1 de la note CF-C (pages primaires relues) |
| CF2 | Descripteurs suivants, dans l'ordre CF-C : Jira Cloud (CF2-1), GitLab (CF2-2), Trello (CF2-3) | CF1b | — | D-CF-3 (par CF-C) | 0,3–0,6 chacun | après CF1b ; CF2-3 après le point 51 (en-tête de Trello) |
| CF3 | CardDAV entrant | CF1a, CF-T | CF-T | D-CF-7, D-CF-12 | 0,8–1,2 | après CF-T |
| CF3b | LDAP entrant, **lecture seule en v1** (annuaire d'entreprise, Active Directory) | CF1a, CF-T | CF-T ; évaluation du composant | D-CF-7, D-CF-12, **Q-CF-A** | 1,2–1,9 | après CF-T (composant à évaluer) |
| CF4 | Publication vers un wiki, page par page (**Confluence Cloud**, puis Notion, choix CF-C) | CF0 (intégrée), CF-C (intégrée) | — | D-CF-2 (par CF-C), D-CF-5, D-CF-8 = B | 2,2–3,2 | après O-1 de la note CF-C ; file commune |
| CF-W | Sens par connexion : moteur des deux sens, mises à jour de lignes reliées, séquence de N écritures et journal, écriture sans perte, réponses classées, base gardée dans T0, règle d'équipe ; **pointeurs bornés, `buildUpdateBody`, règle d'origine, issues de transport typées (v12)** (§2.21) ; sous-lots d'écriture par outil (REST : après le descripteur de lecture de l'outil, GitHub puis Jira ; CardDAV, avec `vcard-patch.ts` : après CF3) | CF1a, CF-T, CF-WK ; sous-lots : CF1b ou CF2 (REST), CF3 (CardDAV) | CF-T ; CF-WK | D-CF-5 | 2,3–3,3 ; REST +0,3–0,5 par outil ; CardDAV +0,7–1,0 | moteur après CF-T, CF-WK et CF-S (fichiers communs) ; outils après CF1b, CF2 ou CF3 |
| CF-WK | Port de lecture des champs écrits par une opération non acceptée par le point (K ; §2.21, « Équipe »), **élargi en v12** | — | — | aucune | 0,4–0,7 | après le choix du mécanisme par K (§5, point 40) ; `sync/index.ts` après T1c de `sync-documents` si elle est lancée |
| CF-W2 | Création chez l'outil : identifiant lu, lien rangé dans la même transaction, intention au journal de CF-W, reprise sans doublon (§2.21) | CF-W ; sous-lots : l'outil de CF1b, puis ceux de CF2 | CF-W | D-CF-5, **Q-CF-D (a)** | 0,8–1,2 | après CF-W (CF-C intégrée) |
| CF5 | OAuth natif, écran de saisie de l'identifiant, port navigateur (COORD), migration `auth_state` | CF1a, CF-R (`types.ts`, `main.ts`) | — | D-CF-4 = B, Q-CF-E | 2,7–3,8 + 0,5 | après CF1a ; après CF-R sur `types.ts` et `main.ts` si CF-R est construite |
| CF5b | XOAUTH2 messagerie | CF5, CF-E0 (`MailPanel.tsx`, intégrée) | — | D-CF-4 = B, **Q-CF-E (a)** | 0,6–1,1 | après CF5 |
| CF6 | Microsoft 365 et Google : première ressource par fournisseur, fixée par CF-C (**Planner** par Graph REST ; **Google Agenda** par CalDAV) ; ressources suivantes en sous-lots | CF5, CF-T, CF-C (intégrée) | CF-T | D-CF-4 = B, D-CF-12, **Q-CF-E (a)** | 1–2 par fournisseur + 0,3–0,6 par ressource | après CF5 ; Google : après le point 50 (OAuth sur CalDAV) |
| CF7 | Git en lecture des références | CF1a, CF-T | CF-T | D-CF-3, D-CF-12 | 0,7–1 | après CF-T (facultative) ; n'attend plus CF-C (la note ne choisit rien pour Git) |
| CF8 | Écritures répliquées (tableur, agenda, messagerie et T0 de CF-W), références du point, poste ancien, dossier de récupération, R-ECR-7a, R-ECR-7b et inventaire de T0n | CF1a, CF-E1b ; T0n et T0r de `sync-documents` | — | D-CF-6 = B | 3,4–5,4 | après CF1a, CF-E1b, T0n et T0r (choix techniques au moment A) |
| CF-RC | Réglages des connexions une fois pour l'équipe ou PC par PC, au choix de l'administrateur (finition 3, §2.11 point 16) : connexion à un serveur ou à un outil répliquée comme réglage commun (adresse, descripteur et valeurs, sens, politique), secret dans le coffre de chaque PC, connexion à un fichier du PC propre au PC ; liens et application d'une connexion commune sans doublon | CF8, CF-G ; mécanisme commun de réglage d'équipe (COORD, avec AP et SEC) ; réplication (SD) ; **confirmation de la lecture de REV-IA-1 par le propriétaire** (tenue par la coordination, reprise 2) | CF8 | REV-IA-1, REV-DR-12 (f), REV-IA-5 (b), D-CF-6 | 1,0–1,8 [H] | après CF8, CF-G, le mécanisme commun et cette confirmation |
| CF-V | Passage à « vérifié » : exécution hébergée qualifiante par connecteur, recette humaine pour les connecteurs à fichier Office, attribut de vérification, libellé, textes (§2.23) | CF0 (intégrée) ; une exécution hébergée accordée | — | D-CF-1 = A, **Q-CF-B** | 0,6–1,0 + recette | **partie code prête** (finition 3 : libellé à CF, `UC39.libelle-verifie` ; plan d'essais refait par la reprise 2, défauts D1 à D23 joués rouges sur prototype ; §3.3, §3.5) ; chaque exécution attend l'accord du propriétaire pour une exécution facturable |
| CF-XC | Connecteurs à code par les extensions exécutables | X4 validé (isolement Windows) | — | D-CF-10 | non estimée | **non prête** |
| CF-E1c | Réglage facultatif « la colonne des références vient d'un autre outil » (§5, point 16) | CF-E1a (intégrée) | — | aucune | 0,3–0,5 | optionnelle [P], après la mesure du §5 point 16 |

Unité : le lot CalDAV de la mission 4 (b) de M (`caldav.ts` 272 lignes, serveur simulé 172, essais 293, e2e partiel). Les tailles des
tranches nouvelles (CF-T, CF-S, CF-D, CF-F, CF-IA, CF-W, CF-W2, CF3b, CF-V, CF-E1c) sont des estimations **[H]** ; aucune ne vient
d'un prototype. En v12 : CF1a 2,8–3,9 (`exchangeTyped`) ; CF-W 2,3–3,3 (pointeurs bornés, `buildUpdateBody`, règle d'origine, issues
typées, essais d'équipe par état) ; sous-lot CardDAV 0,7–1,0 (essai différentiel du courriel) ; CF-WK 0,4–0,7 (tous les états non
`applied`, par champ, opérations non captées) ; CF-X 1,8–2,9 (rejeu d'écriture). En v13 : CF1a 2,9–4,1 (choix générique des sources dans `ConnectionForm.tsx`, +0,1 à +0,2 ; aucune autre taille ne change).

**CF-E1b et CF4** : aucune dépendance de fonction. Les deux touchent `connectors/index.ts` ; CF-E1b est **intégrée** (l. 13 et 26) :
CF4 part de cette tête.

### 3.2 Détail des premières tranches (sans décision du propriétaire)

**CF-E1a — Rapprochement sûr et références uniques** (M ; K relit ; COORD pour le journal et le guide) — **INTÉGRÉE le 2026-10-19
(`dfbe8fc1`)** : fichiers et essais relus au §1.11 ; le journal des contrats est écrit (`4a291a08`) ; **le guide n'est pas écrit**
(§5, point 14). Le détail ci-dessous est la conception de la tranche, gardé comme référence.

- Fichiers :
  - `src/core/connectors/spreadsheet.ts` : R1 à R4 dans `planSheetSync` ; R3 b (`refMatchRow`) ; **R3 d
    (`foreignRefRow`, préfixes des types de la méthode)** ; messages vrais (l. 386, 616-618, 678) et avertissement de
    première synchronisation (R3 f) ; `settleReferences` (R4, linéaire, ligne d'origine) ; **`settleCreations` et
    `explainCreationClashes` (R5)** ;
    `SheetPlan.fixedKeys` ; `writtenDuplicateKeys` (R6) ; commentaire d'en-tête (l. 16-18) mis à jour ;
  - `src/backend/modules/connectors/service.ts` : **R5 borné dans l'analyse** (l. 1017-1026 : une simulation, puis
    `settleCreations`, `settleReferences`, puis `explainCreationClashes`) ; `refusals` (l. 1489-1516) rend aussi la référence de chaque création
    réussie ; R6 dans `applyCore` après `applySheet` (l. 1285) ; « rien à synchroniser » (l. 1089-1095) ;
  - `src/core/connectors/policy.ts` : R3 c (l. 33-34), filet de R3 d et raison des lignes signalées (l. 63-67) ;
  - `src/core/contracts/api/connectors.ts` : `link` (l. 113) ;
  - `src/renderer/features/connectors/labels.ts` : libellé de `link` ;
  - `tests/unit/connectors-lien-orphelin.test.ts` (nouveau, `planSheetSync` seul) : U-Z1, U-Z2, U-D, U-R, U-W, U-H1,
    U-L (constat), I1, I2, I3, W-annulé, **I4 à I8, R4n** (chaîne de 5 000 lignes, plan en moins de 3 s, ligne
    d'origine nommée), **R5n** (`settleCreations` sur 5 000 lignes, moins de 1 s, ligne qui bloque nommée) ; agenda
    entrant (lien orphelin, message propre) ; `writtenDuplicateKeys` : doublon ajouté par une création compté, doublon
    déjà présent et non touché non compté, ligne retirée non comptée ;
  - `tests/unit/connectors-policy.test.ts` (existant, étendu) : Pol (rapprochement choisi sensible ; « à revoir » non
    sensible) et **Pol7** (filet de R3 d ; lignes signalées nommées ; « Rien à synchroniser. » sans ligne signalée) ;
    l'essai d'équivalence de `CONNECTOR_SENSITIVE_ORDER` (l. 118-119) et de l'ancienne implémentation est rejoué sans
    changement ;
  - `tests/integration/connectors-lien-orphelin.test.ts` (nouveau ; point réel, deux postes) : H1 ; Z avec sortie Z5 ;
    C ; R6 sans collision ; sortie Y4 (rôle « espace ») ; P6, **Q7**, M6, **U7** ; PP6 (témoin) ;
  - `tests/integration/connectors-references-uniques.test.ts` (nouveau ; un poste ou deux espaces) : S, D
    (individuel) ; E6, **EU7, X7, X7-un-espace** ; **F7** (équipe, un poste, refus partiel, sans et avec choix) ;
    **R5n7** (5 000 lignes, chaîne décalée, dernière refusée ; sans choix et avec 4 999 créations choisies ; analyse
    en moins de 30 s, deux motifs attendus) ;
  - `tests/e2e/connectors-rapprochement.spec.ts` (nouveau) : application assemblée ; ligne sans lien rapprochée par sa
    référence : « Ne rien faire (signalé à nouveau) » par défaut, rien d'écrit ; « Relier la ligne à cet objet »
    choisi : application, puis ligne reliée ; **ligne à référence de forme Project OS inconnue : « Ne rien faire » par
    défaut, rien d'écrit ; « Créer l'objet dans Project OS » choisi : création, avertissement visible** ;
  - **v8 [P, non prototypé]** : R3 h (`replacesId` dans `spreadsheet.ts` ; compte `replacingCreations` calculé par `service.ts` aux deux appels de `policyVerdict` et lu par `policy.ts` : §2.11 h) ; lignes en erreur comptées par la raison de la politique (`policy.ts`, `service.ts:1089-1095`), **avec le compte interne `writes` (v10, §2.11 g ; Pol9)** ; motif de R5 sans « relier » pour une ligne R3 d (`explainCreationClashes`) ; essais `X7m` cas 1 à 4 (`connectors-references-uniques.test.ts` : deux espaces, méthodes « simple » face à une méthode importée T, J, K, et « phases » face à « simple » ; cas 3 et 4 en politique) et `U7b` (`connectors-lien-orphelin.test.ts` : deux postes) ; unitaire Pol8 (R3 h) ; e2e `connectors-rapprochement.spec.ts` : ligne à identifiant d'un autre outil sous politique → rien d'écrit, raison « à confirmer » et lignes en `signal` ou `error` dans `run.analysis` ; **U7b (v9, ici et non dans CF-E0)** : création annulée par R5 sous politique → `run` rend `applied: false`, la raison compte la ligne en erreur, et `run.analysis` porte la ligne 4 en `error` (v11 : aucune raison ne cite un numéro de ligne, R9 b). **Précondition écrite dans l'essai (v10)** : après U7, la ligne 3 est `signal` sur A ;
  - **v11 [P, non prototypé]** : règle R9 (§2.11 : messages de R2 a sans l'objet relié, R3 d sans variantes, motif de R5 sans
    « relier son objet » ni « créer son objet », raisons de la politique sans liste de lignes) ; essai nouveau
    `tests/integration/connectors-lecteur-partiel.test.ts` (§2.11, R9) ;
  - COORD : `docs/CONTRACTS.md` §8 (journal : `link`, additif) ; `docs/guide/12-connecteurs-assistants.md` (deux
    phrases : « Relier la ligne à cet objet » ; référence inconnue écrite ailleurs).
- Essais capables d'échouer [V, annexes I, J et K] :
  - à la tête (`5b755ca9` et `a0d77cd4`, arbres `tete`) : U7 (`applied: true`, objet de Bob réécrit sur B), EU7 (« Objet de Camille »
    retitré), X7 (six objets), Q7, P6, E6, F7, R5n7 (doublon écrit) ; unitaires I4, I5, I7, I8, Pol7, R4n, R5n : rouges ;
    les essais des v5 et v6 (H1 « espace », C, S, D, U-Z1, U-Z2, U-D, U-R, U-H1, I1, I2, Pol, W-annulé, M6, F6) : rouges
    à `c502f493`, même code des connecteurs ;
  - avec CF-E1a v6 (`e1a6`) : U7, EU7, X7, Q7 (« Rien à synchroniser. »), F7 (sans choix, ligne 3 à créer par défaut,
    puis refusée par la simulation), I4, I5, I7,
    I8, Pol7, R4n (6,1 s, aucune ligne d'origine), R5n (fonction absente), R5n7 (17,5 s pour 400 lignes, toutes en
    erreur) : rouges ;
  - avec la v5 (`e1da`) : P6, Q6, E6, F6, I1, I2, Pol, W-annulé, M6 : rouges ; avec la v4 (`e1c`) : Z « espace », C, S,
    D, U-Z1, U-Z2, U-D, U-R : rouges ;
  - avec CF-E1a v7 (`e1a7g`) : tous les essais de la v7 verts. Témoins verts partout : I3, I6, PP6.
  - **v11 [P]** : `connectors-lecteur-partiel.test.ts` est rouge avec les messages écrits en v10 (R2 a qui nomme l'objet relié,
    raison qui liste « ligne 4 » d'une ligne retirée : forme reproduite par la sonde S-F, §1.8 point 10) et avec les variantes de
    R3 d du prototype v7 ; vert avec R9. À la tête, R2 a, R3 d et la raison de R2 g n'existent pas : l'essai y échoue sur ses
    préconditions (lignes attendues absentes), ce qui ne prouve pas le défaut ; la preuve est le rouge contre ces messages.
  - **v8 [P], précisé en v10** : X7m cas 3 et 4 sont rouges à la tête et avec la v7 (sorties de la relecture lues). **U7b** : à la tête, le scénario n'existe pas (§1.5, « sans objet ») et l'essai échoue sur sa **précondition** (U7 crée les objets, la ligne 3 n'est pas `signal`) ; ce rouge ne prouve pas le défaut. La preuve du défaut est le rouge avec CF-E1a v7, sur l'attente (`applied: true, reasons: []`) ; verts attendus avec R3 h et la raison des lignes en erreur ; X7m cas 1 : témoin de limite (il affirme le comportement écrit : six objets en trois tours par défaut, avertissement « Réécriture … » à chaque ligne ; vert avant et après) ; cas 2 : rouge à la tête (six objets), vert avec la v7 (deux objets), garde de non-régression.
  - Attentes écrites : objet d'autrui inchangé (titre et historique) dans P6, Q7, E6, U7, EU7, H1, Z, C ; X7 : au plus
    deux objets ; lignes P6, Q7, E6 en `signal`, `allowed: ['keep', 'link']`, sans « Première synchronisation » ;
    lignes U7, EU7, X7 en `signal`, `allowed: ['keep', 'create']` ; Q7 et U7 : `run` n'écrit rien ; sa raison compte les
    lignes, que `run.analysis` porte en `signal` (v11, R9 b) ; M6 : ligne reliée après `link`, puis `linked/unchanged` ; F7 : trois applications acceptées, motif qui
    nomme la ligne 3, fichier sans doublon ; après **chaque** application, aucune clé portée par deux lignes du fichier
    si elle ne l'était pas avant ; Z5 et Y4 ; U-W : deux réécritures permises ; R4n, R5n, R5n7 : durées bornées et
    ligne nommée.
- Essais existants rejoués : `tests/unit/connectors*.test.ts`, `tests/integration/connectors*.test.ts` (dont
  `connectors-calendar-import.test.ts` et `connectors.test.ts`, qui couvre les identifiants d'un autre outil « T-1 »,
  « T-2 », « T-7 », « T-9 »), `tests/unit/providers*.test.ts`, `tests/integration/providers*.test.ts`,
  `tests/unit/access*.test.ts`, `tests/integration/access*.test.ts`, `documents-access.test.ts`,
  `sync-retrait-declencheurs.test.ts`, `sync-etat-reduit-fichiers-objets.test.ts`, `tests/unit-web/` (prototype à
  `5b755ca9` : 98 fichiers, 745 essais verts) ; **v11 : `tests/integration/acces-fuites-balayage-complet.test.ts` et
  `acces-fuites-charge-colonnes.test.ts`** (intégrés par `e7c7ed4d` ; ils appellent `connectors.analyse`, `apply`, `getSync`,
  `run` et le filtre de ces méthodes), et les autres `acces-fuites-*.test.ts` ; e2e `connectors.spec.ts`. **Si CF-E0 est intégrée avant (v10)** : CF-E1a rejoue
  aussi `tests/e2e/connectors-lignes-signalees.spec.ts`, `connectors-equipe-bandeau.spec.ts` et
  `tests/unit-web/connectors-lignes-signalees.test.ts` sur l'assemblage (règle : la seconde des deux tranches intégrée rejoue les
  essais de l'autre).
- Terminé : essais rouges puis verts ; aucune écriture pour une clé ambiguë ; aucun objet réécrit par un rapprochement
  par référence sans le choix `link` ; **aucune création par défaut d'une référence de forme Project OS de la méthode locale inconnue ici, hors première synchronisation ; aucune création par politique qui réécrirait un identifiant non vide (R3 h, v8)** ; aucun rapprochement ni création de ce genre appliqué par
  politique ; aucune application bloquée sans ligne nommée (F7) ; aucun doublon écrit ; **analyse de 5 000 lignes
  bornée (R5n7) ; une seule simulation des écritures par analyse** ; Z5 et Y4 vérifiés ; e2e
  `connectors-rapprochement.spec.ts` vert dans l'application assemblée ; journal des contrats et guide écrits par
  COORD ; verify vert.
- Dépendances : aucune. **Peut s'intégrer seule** [V pour la v7, arbre `e1a7g` = tête plus CF-E1a seule ; non vérifié pour les ajouts de la v8] : elle retient des
  écritures et contrôle l'état final du fichier ; les seules capacités nouvelles, `link` et le choix `create` d'une
  ligne R3 d, redonnent le comportement actuel, sur choix, jamais par politique. Elle corrige aussi des défauts du mode
  individuel (S, D, R, E6, EU7, X7) : elle vient en premier.

**CF-E0 — Affichage factuel : bandeau d'équipe et lignes signalées** (M ; COORD pour les documents) — **INTÉGRÉE le 2026-10-19
(`ef745ae6`)** : fichiers et essais relus au §1.11 ; **l'écart à `ECARTS.md` et la réserve de la ligne UC-39 ne sont pas écrits**
(§5, point 12). Le détail ci-dessous est la conception de la tranche, gardé comme référence.

- Fichiers : `src/renderer/features/connectors/team-notice.ts` (nouveau, fonction pure) ; `TeamNotice.tsx` (nouveau ;
  lit `sync.node` et `callIfAllowed('sync.status')` ; reçoit le genre de la connexion pour la phrase du tableur) ;
  **`src/renderer/features/connectors/pending-rows.ts` (nouveau, fonction pure)** ; `SyncPanel.tsx` (bandeau ; message
  de la l. 159) ; `ConnectionAccess.tsx` (bandeau ; compte rendu de la politique, l. 160-171) ; `MailPanel.tsx` ;
  `tests/unit-web/connectors-equipe-bandeau.test.ts` (nouveau) ; **`tests/unit-web/connectors-lignes-signalees.test.ts`
  (nouveau)** ; `tests/e2e/connectors-equipe-bandeau.spec.ts` (nouveau) ; **`tests/e2e/connectors-lignes-signalees.spec.ts`
  (nouveau)** ; `tests/integration/connectors-equipe-constat.test.ts` (nouveau, témoin de l'état actuel : E1 à E3, X,
  R1 à R4, messagerie M1 à M3 ; R4 inversé plus tard par CF-E1b, le reste par CF8). COORD :
  `docs/coordination/ECARTS.md`, ligne UC-39 de `docs/STATUS.md`.
- Imports vérifiés : `callIfAllowed` (`permissions.ts:41`) ; `sync.status` côté interface (`SyncPage.tsx:38`) ;
  `sync.node` sans paramètre (`contracts/api/sync.ts:313`) ; états de `SyncNode` (`contracts/api/sync.ts:119-125`) ;
  `ConnectorPolicyRun.analysis` (`contracts/api/connectors.ts:527`).
- Essais existants : e2e `connectors.spec.ts` (individuel, bandeau absent) et `connectors-mail.spec.ts` rejoués. **Si CF-E1a est
  intégrée avant (v10)** : CF-E0 rejoue aussi `tests/e2e/connectors-rapprochement.spec.ts` et les essais de CF-E1a qui lisent les
  textes de `SyncPanel.tsx` ou de `ConnectionAccess.tsx`. L'attente « ligne en double » de `connectors-lignes-signalees.spec.ts` est
  écrite pour rester vraie avec R2 a (§2.11, CF-E0 : chaque ligne `signal` ou `error` citée, pas un nombre fixe).
- Essais capables d'échouer : `connectors-lignes-signalees.test.ts` et `connectors-lignes-signalees.spec.ts` sont
  rouges avec les textes actuels (« Rien à synchroniser : Project OS et le fichier sont à jour. » affiché avec une
  ligne disparue ; compte rendu de la politique sans la ligne signalée ni la ligne en double) ; l'e2e du bandeau est rouge avec un branchement sur
  `sync.status` seul.
- Terminé : fonction du bandeau verte sur ses treize cas ; phrase du tableur présente pour un tableur, absente pour un
  agenda et la messagerie ; e2e vert avec le rôle « groupes » dans les trois emplacements ; bandeau absent en
  individuel ; lignes signalées citées dans le message de `SyncPanel.tsx`, lignes signalées et en erreur citées dans le compte rendu de la politique ; témoin vert ; écart ouvert ; réserve écrite ; verify
  vert.
- Dépendances : aucune [V v9 : aucun essai de CF-E0 n'exige R5 ni une autre règle de CF-E1a]. Fichiers disjoints de CF-E1a (CF-E1a ne touche ni `SyncPanel.tsx` ni `ConnectionAccess.tsx` :
  le libellé de `link` est dans `labels.ts`, les raisons de la politique dans `policy.ts`). Ses textes sont vrais avant
  et après CF-E1a et CF-E1b.

**CF-E1b — Accès du compte à sa connexion après réalignement** — **INTÉGRÉE le 2026-10-19 (`43d0b2ad`)** [V, code lu et essais
rejoués à `bedbb95e`, §1.8 point 12, §1.12]. Ce qui est construit :

- Fichiers : `src/backend/modules/connectors/access.ts` (nouveau, 63 lignes : `CONNECTION_BY_ID`, `CONNECTION_BY_CONNECTION_ID`,
  `SYNC_BY_ID`, `resolveConnectorsAccessTarget`) ; `src/backend/modules/connectors/index.ts` (import l. 13, `resolveAccessTarget`
  l. 26) ; `tests/integration/connectors-acces-realignement.test.ts` (nouveau, 457 lignes) ;
  `tests/integration/connectors-equipe-constat.test.ts` (R4 inversé, l. 180).
- Essais : annexe C étendue (Alpha et Beta), H1, Z, C, P6, U7 et Q7 au rôle « collab » ; **cas négatif « autre projet »** (l. 362,
  demandé par la dernière relecture v12) ; défense en profondeur (l. 396-404 : appel direct du crochet et de `resolveCallTarget`,
  listes confrontées aux règles du catalogue d'accès). Rouges, selon le message du commit et la relecture : R4 à `4a291a08` ; Q7 sans
  la ligne d'`index.ts` ; la défense en profondeur contre l'ancien crochet, un crochet qui lit `id` pour `connectors.list` et une liste
  sans `connectors.run` ; le cas négatif contre un crochet qui rend un autre projet et contre un crochet qui lit l'`id` de `getSync`
  comme un identifiant de connexion (sonde v13).
- Vérification de l'assemblage (message de `43d0b2ad`) : suite complète 5 280 réussis, 4 échecs d'environnement (extensions-x3,
  formats-matrix) ; e2e `providers`, `connectors*` : 10 sur 10. Rejoué en v13 : les essais de CF0 et de CF-E1b, 54 verts.
- Terminé, atteint : compte limité au projet : analyse permise après réalignement ; ligne orpheline « à revoir » ; objet de Camille
  intact dans H1, Z, P6, Q7 et U7 ; projet perdu : connexion, liens, trace, copies et historique absents ; connexion d'un autre projet
  gardé : refusée en nommant ce projet.
- Couplage : T1c de `sync-documents`, intégrée après elle, rejoue ses essais de réalignement (§2.11, CF-E1b).
- Restent hors tranche : la limite de l'historique (Journal) perdu au réalignement (§2.17) ; CF8 (écritures répliquées).

**CF0 — Contrats additifs, règle d'usage et pré-câblage** — **INTÉGRÉE le 2026-10-19 (`5b6cd1a6`)** [V, code lu et essais rejoués à
`bedbb95e`, §1.8 point 12, §1.12 ; journal `docs/CONTRACTS.md:425`]. Ce qui est construit :

- Contrat (`src/core/contracts/api/connectors.ts`) : `REMOTE_KINDS` à sept genres, `RemoteKind`, `SOURCE_REMOTE_KINDS`,
  `SourceRemoteKind`, `remoteConfigSchema.source?` (forme complète du §2.4), `spreadsheetConfigSchema.direction?: 'incoming'`,
  `ConnectorAnalysis.source?` (`ConnectorSourceReading`, jamais rendu avant CF1a) ; aucune méthode, aucun `oauth2`.
- Règle d'usage : `src/backend/modules/connectors/usable.ts` (règles 1 à 5, §2.18) ; `service.ts` : `assertUsable` aux six points
  d'usage, `create` et `update` qui jugent les valeurs, contexte `UsageContext` injectable par le constructeur.
- Barrière : `connectors.0006_barriere_familles` (§2.19), empreinte figée par l'intégrateur.
- Catalogue rangé par outil (`src/core/connectors/catalog.ts` et 15 fichiers `catalog/<outil>.ts`, ordre des données gardé ;
  `alsoFamilies?`, `descriptor?`) ; capacité « import (entrant) » de `file-calendar`.
- Écrans : `sources/registry.ts` et cinq sous-formulaires vides ; `ConnectionForm.tsx` (`remoteKind` typé, emplacement du
  sous-formulaire) ; `ConnectorsPage.tsx` (libellé de l'adresse selon le protocole ; emplacement de `PagesPanel`) ;
  `providers/connector-families.ts` et `ProvidersPage.tsx` (un groupe par famille principale, colonne « Famille » ; nom du groupe
  « Connecteurs d'outils » inchangé, D7 à sa tranche).
- Essais : `tests/unit/connectors-contract.test.ts`, `providers-familles.test.ts`, `tests/integration/connectors-usage-guard.test.ts`
  et ses quatre fichiers par genre, `connectors-usage-guard-catalogue.test.ts` (règle 5), outils communs
  `connectors-usage-guard-commun.ts` ; témoins « conçu » réécrits sans entrée nommée (`connectors-webdav`, `connectors-caldav`,
  `providers.spec.ts`). Message du commit : « 28 rouges sur 32 à la tête ; règle 5 et gestes permis prouvés par défauts injectés ».
  L'essai « connexion `rest` rangée : 0 requête » était rouge à la tête parce que l'analyse y envoyait **un seul `GET`** (le test de
  connexion, un `PROPFIND`).
- Finitions livrées (relecture de la tranche ; registre l. 498) : essai de la règle 5 par le contexte d'usage ; gestes permis
  (`setSecret`, `clearSecret`, `getSync`, lecture, retrait) vérifiés sans requête ; appel de `analyseFull` écrit « seconde défense » ;
  numéros d'`INCOMING_MANUAL` corrigés ; « un seul `GET` » ; préalables de coordination repris dans la ligne de la tranche.
- Préalables de coordination, tous traités [V] : registre à jour avant la procédure de chevauchement (`583f3d9c`) ; examen de
  `ProvidersPage.tsx` avec les assistants consigné (`REGISTRE…:498` : « le fichier est à `cf-CF0`, puis T4, T7 et T15 des assistants,
  une tranche à la fois ») ; témoins « conçu » sans entrée nommée construits ; barrière retenue et intégrée ; entrée de
  `migrations-frozen.test.ts` libérée pour `ap-T0` (`REGISTRE…:546-547`).
- Restent hors tranche : la règle 6 et les modules de source (CF1a) ; le renommage du groupe (D7, fiche des assistants).

**CF1a — Moteur des sources entrantes réseau** (session CF, zone CF du registre l. 87) — **CONSTRUITE ET RELUE, À INTÉGRER** (finition
3 ; relecture adverse 4 approuvée le 2026-10-23) [V pour ce que le code montre : points 1 à 12 relus au code de `cf1a-build` à
`1e6f63f7` par la relecture 4 et par cette finition ; P pour ce qui reste à CF1b ; la table des essais dit, pour chaque essai, le
défaut nommé joué et le rouge constaté]

But : la version **traite** le genre `rest` en lecture seule (`incoming`), de bout en bout dans le service, sans aucune entrée de
catalogue activable (aucun changement visible). Une source ne devient utilisable qu'avec CF-T (D-CF-12) puis une entrée activable
(CF1b). Aucun contrat, aucune méthode, aucune migration, aucun fichier partagé de la ligne CF du registre (l. 87) : ni
`contracts/api/connectors.ts`, ni `ProvidersPage.tsx`, ni `migrations-frozen.test.ts`, ni `access/catalog.ts`, ni `sync/**`. Une
version CF0 qui ouvre un espace où CF1a a rangé une source `rest` la refuse partout (règle 1 de CF0) : pas de barrière nécessaire.
Aucune dépendance nouvelle (`package.json` non touché).

**Construite** (finition 3) [V] : huit commits sur `cf1a-build`, base `4cd5738a` (zone des connecteurs identique à `bedbb95e`) :
`f1546f38` (essais d'abord et modules nouveaux, rouges à la tête du service), `0ab7bf6e` (moteur, essais verts), `fe28be54` (livraison
inscrite), `f859ffa3` et `ec55d083` (reprise 1), `3778c2ea` et `a46a5b12` (reprise 2), `ec0ea5d3` (reprise 3) ; entrés dans
`claude/chantier-cf-connecteurs` par la fusion `3742db53` (PAUSE, non livré). 31 fichiers de code et d'essais, +3 043 / −94 ; aucun
contrat, aucune migration, aucun fichier partagé de la ligne CF ; `package.json` inchangé (`git diff --stat 4cd5738a ec0ea5d3`).
Relectures adverses de la construction : 1 refusée (un essai incapable d'échouer, sept mineurs), 2 approuvée (sept mineurs, une
information), 3 refusée (un majeur, R-5 b instable ; trois mineurs), **4 approuvée** (trois mineurs, M1 à M3, et un point ouvert,
REV-DR-11) ; textes reçus en annexe, réponses au §8.12. Le code suit la conception ci-dessous ; ses écarts sont listés à la livraison
(« Écarts à la conception »). Les numéros de ligne des points 1 à 12 sont ceux de `bedbb95e` ; ceux de `1e6f63f7` sont au §2.18 et
dans « Vérifié en finition 3 ». Reprise 3 : coupures comptées sur les seules colonnes reliées, avertissement de coupure hors de
l'empreinte (points 1, 6 et 9), R-5 b sur 40 pages sous 20 Mio, R-6 par horloge d'essai, compte des coupures essayé à deux.
**Finitions** (`913bed62`, session) [V] : M1 et M2 de la relecture 4 corrigés dans `tests/integration/connectors-rest.test.ts`, seul
fichier de code changé (cas « coupure signalée aussi à une seconde synchronisation », défaut N3 rouge ; R-5 b arrêté à la première
mesure sous le seuil, les deux défauts du pic rouges ; §2.3).

- **Fichiers et fonctions** (tous nouveaux sauf mention) :
  1. `src/core/connectors/descriptor.ts` (noyau : n'importe que `src/core/**` et `zod`, sans `Buffer` ni `process`, règles de
     `scripts/check-boundaries.mjs`) : `restSourceDescriptorSchema` (zod strict, interface du §2.4 **sans `write`** : une clé `write`
     est refusée jusqu'à CF-W ; `auth` limité à `bearer` et `basic`, `oauth2` refusé avec motif jusqu'à CF5 ; `headers` sans
     `authorization`, `cookie`, `proxy-*`, `host`, en toute casse ; motifs des valeurs compilés **comme le navigateur compile l'attribut
     `pattern`** (`^(?:motif)$`, drapeau `v`), par le schéma comme par la règle 6 : un motif permis en `u` mais refusé en `v`, comme
     `[a-z0-9-]`, serait ignoré par le formulaire ; il est refusé avec son motif (reprise 1, relecture 1, défaut 7 [P]) ; pointeurs RFC 6901 bornés ; `pagination.totalPointer?` ajouté pour
     `offset-total`, format interne jusqu'à CF-X) ; `parseDescriptor(json)` (refus `VALIDATION` avec motif) ; `pointerGet(doc, pointer)`
     (`~0`, `~1`, absent = `undefined`) ; `resourceUrl(base, d, values)` : **construit et encode seulement** l'adresse de la première
     page (chemin du descripteur résolu sous la racine de l'adresse de base, terminée par « / », ajoutée s'il manque ; valeurs par
     `encodeURIComponent`, `resource.query` ajouté) ; elle ne contrôle ni l'origine ni le chemin de base : c'est l'échange du service
     qui le fait (point 5 ; §2.4, « Deux couches ») ; elle refuse seulement, en seconde défense (`INTERNAL`), un segment du chemin qui
     vaut « . » ou « .. » après substitution (finition 2, §2.4 ; erreur tirée de `src/core/contracts/errors.ts`, dans le noyau) ;
     `sourceValuesProblem(d, source)` (règle 6 : version différente, clé inconnue, valeur manquante ou hors motif, valeur de `params`
     égale à « . » ou « .. ») ; `SOURCE_ID_COLUMN`
     (« Identifiant ») et `descriptorHeaders(d)` ; `recordsOfPage(d, body, linked)` (`records.at`, `skipIf`, identifiant en texte,
     conversion par `as`, cellules bornées à `SOURCE_CELL_MAX`, coupures des **seules colonnes reliées** comptées : `cut` ; reprise 3)
     [V, `descriptor.ts:300-330`] ;
  2. `src/core/connectors/descriptors/index.ts` : `PROVIDED_DESCRIPTORS` (liste **vide** en CF1a ; CF1b puis chaque sous-lot de CF2 y
     ajoutent une ligne, une tranche à la fois) ;
  3. `src/core/connectors/paging.ts` : `nextPage(kind, page, state)` pour `link-header` (RFC 8288, plusieurs `rel`), `next-page-header`
     (`X-Next-Page`), `offset-total`, `body-cursor`, `odata-next-link` ; rend l'adresse suivante telle que le serveur la donne, sans la
     contrôler (elle passe par l'échange, point 5), la fin ou un motif ; jeton ou adresse déjà vus et page vide : fin ; 50 pages au
     plus ; total d'`offset-total` lu seulement s'il est un nombre fini positif ou une chaîne de chiffres, sinon motif (reprise 2) ;
  4. `src/core/connectors/rate-limit.ts` : `quotaOf(status, headers, now)` (`Retry-After` en secondes ou en date HTTP, `RateLimit-*`,
     `X-RateLimit-Remaining`/`-Reset`) ; `rateDecision(quota, budgetLeftMs)` : une seule attente si elle tient en 10 s et dans le
     budget, sinon arrêt ; quota restant `null` s'il n'est pas annoncé (jamais déduit) ;
  5. `src/backend/modules/connectors/remote.ts` (existant, 249 lignes, inchangé depuis `4a291a08`) : `exchangeTyped(remote, secret,
     method, extra?, body?, url?, opts?: { maxBytes?: number })` (échec typé sans texte, §2.6). Il garde, pour toute adresse autre que
     `remote.url`, le **contrôle d'`allowedUrl` avant l'envoi** (comme `send`, l. 126-129 : `{ kind: 'refused-url', sent: 'no' }`, aucune
     requête, secret jamais envoyé), et la **reprise unique** de `send` (l. 147 : lecture seulement, coupure avant réponse, origine jointe
     avec succès depuis moins de dix minutes, `mayReuseConnection`, l. 120-123). `exchange(…, opts?)` est exporté : enveloppe
     d'`exchangeTyped` qui garde les textes de `send` (l. 125-151) ; `send` devient un alias interne (WebDAV, CalDAV inchangés) ;
     `allowedUrl` (l. 71-85) prend pour racine d'une source `rest` le chemin de base **terminé par « / »**, ajouté s'il manque (finition
     2 : « le chemin de base entier, comme pour CalDAV », l. 82, laissait passer `/api/v4evil/x` sous une base `…/api/v4` ; CalDAV, lui,
     exige une adresse terminée par « / », `caldavProblems`, `caldav.ts:83-91`). Les adresses d'une
     source (première page, pages suivantes) diffèrent toutes de `remote.url`, l'adresse de base : toutes passent par ce contrôle ;
  6. `src/backend/modules/connectors/sources/index.ts` : `interface SourceModule { capabilities: { implemented: boolean; writes: boolean };
     read(ctx: SourceReadContext): Promise<SourceReading>; probe(ctx: SourceReadContext): Promise<ProbeStep[]> }`, `sourceOf(kind)`.
     **Contexte de lecture** `SourceReadContext` (finition 1, relecture v13 défaut 6), construit par `service.ts` (point 9) :
     - `remote: RemoteConfig` : configuration réseau rangée (adresse de base, authentification, identifiant, délai, `source`) ;
     - `secret: string | null` : valeur du coffre (`secretOf`, `service.ts:390-396`) ;
     - `descriptor: RestSourceDescriptor` : `this.usage.descriptorOf(remote.source.descriptor).descriptor`, celui que la règle d'usage a
       jugé (point 8) ;
     - `values: { params: Record<string, string>; filters?: Record<string, string> }` : `remote.source` ;
     - `linked: string[]` : colonnes reliées (`config.spreadsheet.fields[].column`), pour la forme canonique ;
     - `budget: { maxBytes: number; deadline: number }` : reste de `CONNECTOR_MAX_BYTES` et fin du budget de l'analyse (5 min, §2.5),
       décomptés page à page par le module ; le reste est passé tel quel en `maxBytes` à chaque échange, seule borne d'octets (§2.3).
     Le contexte ne contient pas l'échange : `readRest` importe `exchange` de `remote.ts`, et l'essai R-5 b l'observe par `vi.mock`
     (finition 2).
     `sources/rest.ts` : `capabilities = { implemented: true, writes: false }` ; `readRest(ctx)` (boucle de pages par `exchange` avec
     `maxBytes` = budget restant, `accept: application/json` et en-têtes fixes du descripteur, statut 200 exigé, JSON lu, `recordsOfPage`,
     plus de 5 000 enregistrements refusé avant la page suivante, `nextPage` avec le compte des enregistrements **lus et écartés** de
     la page (une page faite seulement d'enregistrements écartés par `skipIf` n'est pas la fin), motif de `nextPage` (51e page, total
     illisible) = refus, jamais la fin de la liste, `rateDecision` avec **une seule** attente par lecture) rend `SourceReading = { table, canonical, sha256, size, pages,
     records, quotaRemaining, cut }` (`cut` : cellules coupées des colonnes reliées seules, signalées par l'analyse ; reprises 2 et 3) ; budget de temps contrôlé avant
     chaque page, et temps restant passé à `rateDecision` (essais R-6, reprise 2) ; forme canonique du §2.3 (lignes triées par identifiant, réduites à l'identifiant et aux colonnes de
     `ctx.linked`, JSON à clés triées, SHA-256) ; `probeRest(ctx)` (un `GET` de la première page). `sources/carddav.ts`, `git.ts`,
     `ldap.ts`, `feed.ts` : `capabilities` tout faux, `read` et `probe` refusent « non testé » ;
  7. `src/backend/modules/connectors/descriptor-source.ts` (**un seul mécanisme**, §2.4) : `AvailableDescriptor { descriptor, entryId,
     activatable, origin: 'fourni' }` ; `availableDescriptors(session: WorkspaceSession | null): AvailableDescriptor[]`, **seule
     signature** (en CF1a, la session n'est pas lue : entrées de `CONNECTOR_CATALOG` qui portent `descriptor` et `PROVIDED_DESCRIPTORS`
     de même identifiant et même version ; aucune en CF1a ; CF-S y ajoute les descripteurs rangés de l'espace) ;
     `usageContextFor(session): UsageContext` (`activatable` = `connectorActivatable` ; `entryOfDescriptor` et `descriptorOf` lus dans
     `availableDescriptors(session)`) ; essai : `tests/unit/connectors-descriptor-source.test.ts` (reprise 2, relecture 2, défaut 5 ;
     catalogue et descripteurs fournis remplacés par `vi.mock`, comme R-11 d) ;
  8. `src/backend/modules/connectors/usable.ts` (existant) : `UsageContext.descriptorOf?(id): AvailableDescriptor | null`, facultatif (le
     contexte injecté par `connectors-usage-guard-catalogue.test.ts:17` reste valable) ; `DEFAULT_USAGE_CONTEXT` inchangé (il ne sert
     plus que de défaut à `usageProblem` : sans `descriptorOf`, toute source `rest` est refusée) ; règle 1 : `webdav`, `caldav` ou
     `sourceOf(kind)?.capabilities.implemented` (`TREATED_REMOTE_KINDS`, l. 29, ne garde que les deux genres de fichier) ; règle 2 :
     `TREATED_SOURCE_DIRECTIONS = ['incoming']` (l. 31) ; règle 6 après la règle 5 : `sourceValuesProblem` sur le descripteur rendu par
     `ctx.descriptorOf` ;
  9. `src/backend/modules/connectors/service.ts` (existant) :
     - constructeur (l. 351-356) : `usage: UsageContext = usageContextFor(s)` au lieu de `DEFAULT_USAGE_CONTEXT` (l. 355). Le même
       `this.usage` sert à `assertUsable` (l. 363-367 : règles 5 et 6) et à la lecture (`snapshot`, `testRemote`) ; un essai injecte un
       descripteur d'essai pour les deux par ce seul paramètre (`useGuardEnvironment({ usage })`, `connectors-usage-guard-commun.ts:71`) ;
     - `validate` (l. 672-716) : pour une source, ni format de fichier d'échange (l. 683) ni feuille de classeur (l. 678-680,
       684-686) ; `idColumn` égal à `SOURCE_ID_COLUMN` et chaque colonne reliée parmi `descriptorHeaders`, en création comme en
       modification (essai R-1, « clé et colonnes d'une source », reprise 2, relecture 2, défaut 2) ; doublon refusé seulement
       pour la **même** source (même adresse de base, même descripteur, mêmes valeurs ; l. 689-696 compare aujourd'hui l'adresse seule ;
       essai R-1, « doublon », reprise 1 [P]) ;
     - `snapshot` (l. 542-552) : une source construit son `SourceReadContext` (point 6) et rend `{ source: SourceReading }` par
       `sourceOf(kind).read(ctx)`, ou `{ error }` ; descripteur introuvable (impossible après `assertUsable`) : `INTERNAL` ;
     - `analyseFull` (l. 994-1243) : branche source avant la lecture du tableau (l. 1029-1043) : table de la lecture, `mode: 'incoming'`,
       `fileSha` = empreinte canonique ; `public.source` rempli ; `public.file` : `path` = adresse de base, `fileName` = libellé du
       descripteur, `format: 'csv'` (forme tabulaire normalisée, aucune valeur nouvelle au contrat), `sheet: null`, `size` = taille de la
       forme canonique, `changedOutside: false` ; avertissement de coupure (« Source : n valeur(s) … ») ajouté aux avertissements et
       retiré, à la chaîne près, de ceux qui entrent dans l'empreinte d'application (reprise 3 ; §2.3) [V, `service.ts:1159-1160`,
       1361-1374 à `1e6f63f7`] ;
     - `testRemote` (l. 446-460) : une source appelle `sourceOf(kind).probe(ctx)` (un `GET`) au lieu de `remoteProbe` (l. 453, `PROPFIND`) ;
     - `applyRemote` (l. 1270-1318) : relecture de la source (déjà là, `snapshot`), passage à blanc qui doit rendre `content === null`
       (sinon `INTERNAL`, « écriture vers une source refusée ») ; jamais `remotePut` ; l'empreinte comparée par `applyCore`
       (l. 1325-1327) couvre la forme canonique, mais ni `source.quotaRemaining` ni `source.pages` (§2.3 ; tour 3, défaut 1) ;
     - `setPolicy` (l. 462) et `run` (l. 561) : une source refuse le mode politique (`SOURCE_MANUAL`, « Une source d'enregistrements se
       synchronise sur confirmation dans cette version. »), comme `INCOMING_MANUAL` pour l'agenda (l. 468, l. 564) ;
     - la trace garde les valeurs (D-CF-12 s'applique avec CF-T, avant toute entrée activable) ;
  10. `src/core/connectors/spreadsheet.ts` (existant, inchangé depuis `4a291a08`) : `SheetInput.mode?: 'calendar-incoming' | 'incoming'`
      (l. 112) ; `incoming` vrai pour les deux (l. 294) ; contrôle `UID` pour l'agenda seul (l. 298), « tous les maîtres valent la
      source » pour les deux ; aucun objet ajouté au fichier (l. 531), aucune réécriture d'identifiant (l. 989), conflit signalé
      (l. 1046), création sans `fill` (l. 1107-1139) ; R1, R2, R3 a de CF-E1a gardées ; R3 b, R3 c, R3 d, R3 h sans objet ;
  11. écrans (finition 1, relecture v13 défaut 3 : le choix des genres et la requête de création sortent du composant, pour être
      essayés sans document simulé) :
      - `src/renderer/features/connectors/sources/source-choice.ts` (**nouveau**, fonctions pures, sans React ni appel ; n'importe que
        `src/core/**`, jamais `registry.ts`, qui charge les composants `.tsx` : R-1, essai d'intégration contrôlé par
        `tsconfig.node.json` sans types du navigateur, l'importe [V, sonde f1 : par `registry.ts`, `tsc -p tsconfig.node.json` échoue]) :
        `restDescriptorsOffered(catalog, provided = PROVIDED_DESCRIPTORS)` (descripteurs fournis dont une entrée **activable** du
        catalogue porte l'identifiant **et** la version) ; `offeredSourceKinds(catalog, provided)` (genres de `SOURCE_REMOTE_KINDS`
        proposés : `rest` s'il y a un descripteur offert, un genre standard si son entrée est activable ; vide en CF1a) ;
        `sourceCreateRequest(input)` (paramètres de `connectors.create` pour une source : `kind: 'spreadsheet'`, `remote` du genre choisi
        avec `source`, `spreadsheet` avec `idColumn = SOURCE_ID_COLUMN`, `direction: 'incoming'` et tous les maîtres `file`) ;
      - `ConnectionForm.tsx` (existant) : charge `connectors.catalog` par `useQuery`, comme `ProvidersPage.tsx:130` ; choix « Depuis un
        outil » : un bouton radio de plus dans le groupe « Emplacement du fichier » (l. 252-272), pour un tableur, rendu seulement si
        `offeredSourceKinds(catalogue)` n'est pas vide (caché en CF1a ; essai e2e R-12) ; pour une source, le gestionnaire d'envoi
        (l. 155-197) envoie `sourceCreateRequest(…)` et rien d'autre. **Limite [O]** (finition 2, relecture v13 tour 2, défaut 3) : en
        CF1a, aucun essai n'atteint ce chemin, faute d'entrée activable dans l'application assemblée. Un gestionnaire qui bâtirait la
        requête à la main sans `direction` serait refusé par le service (règle 2 ; R-9 b, « création sans sens → refus »), jamais
        accepté en silence. L'e2e de CF1b (`connectors-rest.spec.ts`) crée une source par ce formulaire et garde ce chemin. Une
        fonction de plus n'y changerait rien : un gestionnaire qui ne l'appellerait pas échapperait aux essais unitaires. Aucun bouton
        propre à un genre (CF3, CF3b, CF-F et CF7 ne toucheront que leur sous-formulaire) ;
      - `sources/registry.ts` (existant) : `SourceFormProps.catalog`, le catalogue chargé par `ConnectionForm`, transmis à chaque
        sous-formulaire ;
      - `sources/RestSourceForm.tsx` (existant, vide) : `RestSourceFormView({ descriptors, value, onChange, idBase })`, vue sans effet
        (libellé du descripteur, paramètres et filtres avec leur motif et l'attribut `pattern`), et `RestSourceForm(props)` qui la rend
        avec `restDescriptorsOffered(props.catalog)`. C'est le découpage de `TeamNoticeView` et de `team-notice.ts` (CF-E0).
      Pourquoi [V] : les essais tournent en `environment: 'node'` (`tests/helpers/config-essais.mts:54`), sans document simulé (ni
      `jsdom`, ni `happy-dom`, ni `@testing-library` au dépôt) ; un rendu statique ne lit aucune donnée chargée par `useQuery`
      (`src/renderer/api/hooks.ts:17-35`) ; un e2e (`node scripts/build.mjs`, puis `node scripts/run-e2e.mjs`) ne peut pas montrer le
      choix, faute d'entrée activable dans l'application assemblée de CF1a et de crochet d'essai dans le produit pour en injecter une ;
      il vérifie en revanche son **absence**, promesse visible de CF1a : essai R-12 (finition 2) ;
  12. aides d'essai (dans la zone CF depuis le 2026-10-20, CH-105 ; §5, point 52, fermé ; « hors de la zone écrite » jusqu'à la finition 2) : `tests/helpers/simulated/rest-server.ts` (serveur REST simulé
      qui enregistre chaque requête, avec son en-tête `authorization` ; pages, 429 ; fermeture de la connexion après lecture du corps,
      sur demande, par méthode, chemin et rang de la requête) et `tests/helpers/simulated/rest-profiles/generique.ts` ; et, dans la
      zone, `tests/integration/connectors-usage-guard-commun.ts` (existant, outils communs ; finition 2, relecture v13 tour 2, défaut 4) :
      `useGuardEnvironment({ usage?, rest? })` ; avec `rest: true`, il démarre aussi `rest-server.ts` (profil générique) dans
      `beforeAll`, à côté du serveur WebDAV (l. 75), le rend en `g.rest` (adresse, journal des requêtes, réglages) et vide son journal
      avant chaque essai ; `expectRefusedEverywhere` (l. 136) exige aussi `g.rest.log` vide quand ce serveur est démarré. Sans `rest`,
      rien ne change pour les fichiers qui l'emploient. `connectors-rest.test.ts` l'emploie avec `{ usage, rest: true }` (R-1 à R-3,
      R-4 b, R-5, R-6, R-8, R-9 b ; R-4 b démarre en plus un second serveur pour l'autre origine) ; chaque cas R-7 démarre son propre
      serveur, neuf.
- **Essais nouveaux** (finition 3 : tableau à l'état construit, reprise 3 comprise). Pour chaque essai : son fichier, ses cas, chaque
  **défaut nommé** joué et le **rouge constaté** [V], et les sorties. Méthode des injections (construction, reprises, relectures) :
  remplacement exact d'un texte, une seule occurrence exigée ; contrôle de types du défaut (`tsc -p tsconfig.node.json`, depuis la
  reprise 2) ; fichiers d'essai entiers ; un défaut ne compte rouge que si la commande échoue **et** si chaque essai attendu est rouge ;
  rétablissement, puis `git status` propre (`…/scratchpad/cf1a/scripts/jouer.py`, `jouer2.py` ; relecture 4 :
  `relecture-4/scripts/sonder4.py`, `git diff --quiet HEAD` après chaque passage). Sorties sous `…/scratchpad/cf1a/` (bloc-notes de la
  session, non conservé ; `defauts-reprise-3/` et le tableau `defauts-injectes.md` sont recopiés dans
  `docs/conception/propositions-2026-10-17/pause-2026-10-20/rapports-agents/`). Les sondes des finitions 1 et 2 (v13, f1, rf1, f2),
  qui prouvaient la conception avant la construction, sont décrites au §1.8 et sous la table.

  | Essai | Fichier | Cas (état construit) | Défauts nommés joués → rouge constaté [V] | Sorties (`…/scratchpad/cf1a/`) |
  |---|---|---|---|---|
  | R-1 | `tests/integration/connectors-rest.test.ts` (environnement `useGuardEnvironment({ usage, rest: true })`, point 12) | source REST entrante, entrée d'essai activable et descripteur d'essai injectés par `usage` : création par la requête de `sourceCreateRequest`, analyse, application confirmée, `analysis.source` rendu, `GET` seulement ; **doublon** : la même source refusée, même adresse de base avec un autre projet ou un filtre acceptée ; **clé et colonnes d'une source** : colonne des identifiants autre que « Identifiant », ou colonne reliée que le descripteur ne lit pas → `VALIDATION` avec le motif exact, en création comme en modification, rien de créé ni de changé | « règle d'usage ouverte sans moteur » → rouge (« La connexion est incomplète ou invalide. » à la création ; 30 rouges du fichier) ; « doublon refusé pour la même adresse de base, quelles que soient les valeurs » → rouge (création pour l'autre projet refusée) ; « clé d'une source non contrôlée » → rouge (« création, clé « Adresse » : expected undefined to be 'VALIDATION' ») ; « colonne hors du descripteur acceptée » → rouge ; variantes « contrôlées à la création seulement » (clé, colonnes) → rouges sur « modification, … ». À la tête du service, modules nouveaux présents : refus par la règle 1, aucune requête (comportement qui existe à la tête) | `defauts/R1-ouverte-sans-moteur.txt`, `rouge-tete.txt` ; `defauts-reprise-1/R1-doublon-par-adresse.txt` ; `defauts-reprise-2/R1-*.txt` |
  | R-2 | même fichier | test de connexion d'une source : un `GET` de la première page, jamais `PROPFIND` | « test par `remoteProbe` (`PROPFIND`) » → rouge, seul cas rouge ; « règle d'usage ouverte sans moteur » → rouge ; à la tête : refus par la règle 1, aucune requête | `defauts/R2-test-par-propfind.txt` |
  | R-3 | même fichier ; R-3 b : `tests/unit/connectors-descriptor.test.ts` | pages dans un autre ordre et champ non relié (`updated_at`) changé entre analyse et application → acceptée ; colonne reliée changée → `CONFLICT`, rien d'écrit ; empreinte publiée (`analysis.file.sha256`) égale si l'ordre des pages ou des colonnes non reliées changent, différente si une colonne reliée change ; quota restant qui baisse à chaque requête → acceptée ; nombre de pages changé sans changement des enregistrements retenus → acceptée ; **colonne non reliée qui franchit la coupure de 10 000 caractères (W7) → acceptée** ; **avertissement de coupure hors de l'empreinte** : cellule reliée de 10 000 caractères finissant par « … », puis plus longue et coupée à la même forme → acceptée, avertissement présent (reprise 3) ; R-3 b : forme canonique de `canonicalSource` | « empreinte des octets reçus » → rouge (`CONFLICT` au premier cas) ; « forme canonique réduite à l'identifiant » (`canonicalSource`) → rouge (R-3 b et empreinte publiée : « expected 'f778b45a…' not to be 'f778b45a…' ») ; « colonnes reliées non transmises à la lecture » (`linked: []`) → rouge (empreinte publiée) ; « lecture de l'analyse réutilisée à l'application » → rouge (« expected undefined to be 'Ticket 1' ») ; « quota dans l'empreinte » → rouge (`CONFLICT` ; rejoué à la reprise 3 et à la relecture 4) ; « nombre de pages dans l'empreinte » → rouge ; K2 « avertissement de coupure dans l'empreinte » → rouge (`CONFLICT` sur « hors de l'empreinte ») ; K3 « forme de la reprise 2 » (toutes les colonnes comptées et avertissement dans l'empreinte) → rouge (W7, « hors de l'empreinte », R-5 c) ; « coupure non signalée pour une seule cellule » → rouge (« une coupure signalée : expected [] … ») | `defauts/R3-*.txt` ; `defauts-reprise-1/R3-*.txt` ; `defauts-reprise-2/R3-pages-empreinte.txt` ; `defauts-reprise-3/K2-*.txt`, `K3-*.txt`, `R3-quota-empreinte.txt`, `R5-coupure-non-signalee.txt` ; `relecture-4/defauts/K3-forme-reprise-2.txt`, `W7-avertissement-dans-empreinte.txt`, `Q-quota-dans-empreinte.txt` |
  | R-4 a | `tests/unit/connectors-paging.test.ts` ; boucle du moteur : `connectors-rest.test.ts` | trois pages assemblées pour chacun des cinq genres de pagination ; jeton ou adresse déjà vus, page vide : fin ; 51e page : motif ; total d'`offset-total` illisible (`null`, `""`, `false`, `[]`, `-1`, `"1e3"`…) → motif, jamais la fin ; `"30"` lu comme 30 ; dans le moteur : plus de 50 pages → analyse refusée avec le motif de la pagination, 50 requêtes, aucune disparition conclue ; page faite seulement d'enregistrements écartés par `skipIf` → la lecture continue à la page 2 | « arrêt après la première page » → rouge (sept cas) ; « jeton déjà vu non retenu » → rouge ; « total non numérique lu comme 0 » → rouge (six totaux : « expected { kind: 'end' } to deeply equal { kind: 'problem', … } ») ; « motif de pagination lu comme la fin » → rouge (analyse acceptée) ; « page écartée lue comme vide » → rouge (lecture arrêtée à la page 1) | `defauts/R4a-*.txt` ; `defauts-reprise-1/R4m-*.txt` ; `defauts-reprise-2/R4a-total-lu-comme-0.txt` |
  | R-4 b | `connectors-rest.test.ts` | adresse suivante d'une autre origine (second serveur) → `refused-url`, analyse refusée, aucune requête ni jeton reçus ; hors du chemin de base (`/api/v4evil/x`, `/api/v4/../v4evil/x`, `/api/v4/%2e%2e/v4evil/x`) → refusées, aucune requête de plus ; base sans « / » final : mêmes refus avant l'envoi, `/api/v4/…` permise | « contrôle d'adresse retiré de l'échange » → rouge (l'autre serveur reçoit la requête et `Bearer` ; six rouges : R-4 b cinq fois, R-7 d) ; « racine sans « / » final » → rouge (« /api/v4evil/x : expected { ok: true … } ») ; relecture 4, N6 « adresse suivante non contrôlée si elle commence par l'adresse configurée (préfixe de texte) » → rouge (quatre cas) | `defauts/R4b-*.txt` ; `relecture-4/defauts/N6-adresse-prefixe.txt` |
  | R-5 a | `connectors-rest.test.ts` | plus de 5 000 enregistrements (10 pages de 1 000) → refus avec le motif propre de la lecture après la page 6, 6 requêtes, rien d'écrit | « borne de 5 000 non appliquée dans la lecture » → rouge (motif de `planSheetSync` à la place) ; variante « borne contrôlée seulement après la dernière page » → rouge (10 requêtes au lieu de 6) | `defauts/R5a-borne-5000.txt` ; `defauts-reprise-2/R5a-borne-en-fin.txt` |
  | R-5 b | même fichier ; `vi.mock` de `src/backend/modules/connectors/remote.ts` avec l'original (enveloppe qui note `opts.maxBytes` et la taille rendue, puis appelle l'échange réel) | 50 pages de 1 Mio → refus « … dépasse la taille maximale de 10 Mo … », 11 requêtes au plus ; l'échange k reçoit le budget moins les corps déjà lus ; appels observés = requêtes reçues ; tas retenu borné ; **pic** du tas et des tampons pendant la lecture de **40 pages** de 1 Mio sous **20 Mio**, meilleure de trois mesures (reprise 3 ; 16 pages sous 6 Mio avant), **arrêt à la première mesure sous le seuil** (finitions, relecture 4, M2) | « `maxBytes` par échange au lieu du budget restant » → rouge (« échange 2: expected 10485760 to be 9437317 ») ; « aucun budget total » → rouge (50 pages lues, aucun refus) ; « lecture par `exchangeTyped` » → rouge (« appels observés = requêtes reçues: expected +0 to be 11 ») ; relecture 4, N9 « budget d'octets jamais décompté » → rouge ; pic : « corps des pages gardés » → rouge (39,01 / 39,10 / 40,07 Mio à la reprise 3 ; 40,03 / 39,09 / 40,09 Mio à la relecture 4) ; « octets reçus gardés » → rouge (39,03 / 39,11 / 39,09 Mio ; 40,03 / 39,11 / 42,05 Mio) ; avec l'arrêt à la première mesure (finitions), les deux restent rouges, mesurés trois fois (« corps gardés » 40,03 / 40,10 / 40,08 Mio ; « octets gardés » 40,03 / 39,11 / 40,09 Mio). Code livré : au mieux 8,02 Mio au plus sous charge (relecture 4, cinq passages). Durée (M2, §2.3) : une seule lecture sur le code sain, 1,7 s seul, 11,2 s sous 12 boucles `node` sur 4 cœurs (5,4 à 7,3 s sous charge réelle et délai de 20 s dépassé sous saturation, avant l'arrêt) | `defauts/R5b-*.txt` ; `defauts-reprise-3/R5b-*.txt` ; `relecture-4/defauts/R5b-*.txt`, `N9-budget-octets-fixe.txt` ; `relecture-4/stabilite/` ; `finitions/defauts/R5b-*.txt`, `finitions/r5b-sature-node12.txt` |
  | R-5 c | `connectors-rest.test.ts` (bloc R-5) ; unitaire de `recordsOfPage` dans `tests/unit/connectors-descriptor.test.ts` | cellule de 10 000 caractères tout juste : ni coupée ni signalée ; deux cellules reliées coupées, une par page (tickets 1 et 3, `pages` = 2) → coupées à 10 000 (dernier caractère « … »), `cut` = 2, avertissement exact « 2 valeur(s) » ; colonne non reliée coupée : non comptée ; **seconde synchronisation** (finitions, relecture 4, M1, tiré du témoin T1) : synchronisation appliquée sans coupure, puis cellule reliée de 12 000 caractères → « 1 valeur(s) » exigé à l'analyse suivante (`first` faux) ; unitaire : seules les coupures des colonnes reliées comptées (trois) | « coupure non comptée par la lecture » → rouge (« expected +0 to be 1 ») ; « coupure comptée mais non signalée » → rouge (« expected [] … ») ; K1 « coupures de toutes les colonnes comptées » → rouge (« colonne non reliée coupée : expected 1 to be +0 » ; unitaire « expected 4 to be 3 ») ; J1 « avertissement figé à « 1 valeur(s) » » → rouge ; J4 « coupures de la dernière page seulement » → rouge (« expected 1 to be 2 ») ; relecture 4 : N1 « coupures comptées par ligne » → rouge (« expected 2 to be 3 »), N2 « `readRest` passe toutes les colonnes comme reliées » → rouge, N5 « colonnes décalées d'un rang » → rouge, N8 « `<` au lieu de `<=` » → rouge (trois cas, dont « 10 000 caractères tout juste »), N10 « coupures de la dernière page non ajoutées » → rouge. **N3 « avertissement à la première synchronisation seulement »** → vert sur les 43 fichiers à la relecture 4 (M1) ; **rouge** avec le cas « seconde synchronisation » (finitions : « expected [] to deeply equal [ Array(1) ] », seul cas rouge) | `defauts-reprise-2/R5-*.txt` ; `defauts-reprise-3/K1-*.txt`, `J1-*.txt`, `J4-*.txt` ; `relecture-4/defauts/N1-*.txt` à `N10-*.txt`, `N3-temoin-T1.txt` ; `finitions/defauts/N3-coupure-premiere-seulement.txt` |
  | R-6 | `tests/unit/connectors-rate-limit.test.ts`, `connectors-rest.test.ts` | 429 avec `Retry-After: 1` → une attente puis réussite ; deux 429 de suite → arrêt « de nouveau après une attente », deux requêtes ; `Retry-After: 30` → arrêt lisible sans attendre ; 403 avec `X-RateLimit-Remaining: 0` → arrêt pour quota ; quota rendu, `null` s'il n'est pas annoncé ; budget de temps déjà épuisé → refus avec motif, aucune requête ; épuisé entre deux pages par une **horloge d'essai** (`vi.spyOn(Date, 'now')` avancé de 300 ms par échange, budget de 450 ms, aucun délai réel, `mockRestore` dans un `finally` ; reprise 3) → refus, pages 1 et 2 seulement ; `Retry-After: 5` avec 2 s restantes → arrêt sans attendre, motif du quota, une requête | « quota absent lu comme 0 » → rouge ; « attente sans plafond » → rouge (`{ kind: 'wait', ms: 30000 }` ; délai d'essai dépassé) ; « 403 lu comme refus d'accès » → rouge ; « attentes répétées » → rouge ; I2 « budget de temps ignoré » → rouge (« promise resolved … instead of rejecting ») ; J2 « budget contrôlé après l'échange » → rouge (« aucune requête : expected [ { method: 'GET', … } ] to deeply equal [] ») ; « budget contrôlé seulement avant la première page » → rouge sur la moitié « horloge d'essai » ; « `rateDecision` sans le temps restant » → rouge (motif du temps épuisé au lieu du quota) | `defauts/R6-*.txt` ; `defauts-reprise-1/R6-attentes-repetees.txt` ; `defauts-reprise-2/R6-*.txt` ; `defauts-reprise-3/R6-*.txt` ; `relecture-4/defauts/I2-*.txt`, `J2-*.txt` |
  | R-7 a | `connectors-rest.test.ts` (serveur neuf par cas) | `GET` coupé au premier échange avec l'origine → `{ kind: 'reset', sent: 'maybe' }`, un seul `GET` reçu | « reprise sans échange préalable » (`mayReuseConnection` ignorée) → rouge (deux `GET`) | `defauts/R7a-sans-echange-prealable.txt` |
  | R-7 b | même fichier | précondition : `GET` abouti vers la même origine, puis `GET` coupé repris une fois ; ensuite `PATCH`, `PUT`, `POST` et `DELETE` coupés → `reset`, `maybe`, un seul envoi chacun | « écriture reprise » (`PATCH`, `PUT`, `POST` ou `DELETE` ajouté à `RETRYABLE_METHODS`) → rouges (deux envois) ; « reprise retirée » → rouge sur les quatre préconditions | `defauts/R7b-*.txt` |
  | R-7 c | même fichier | port fermé → `{ kind: 'unreachable', sent: 'no', code: 'ECONNREFUSED' }` | « échec de connexion classé `sent: 'maybe'` » → rouge | `defauts/R7c-connexion-maybe.txt` |
  | R-7 d | même fichier | adresse refusée → `{ kind: 'refused-url', sent: 'no', code: null }`, 0 requête | « contrôle d'adresse retiré » → rouge (avec R-4 b) | `defauts/R4b-controle-retire.txt` |
  | R-7 e | même fichier | délai dépassé → `{ kind: 'timeout', sent: 'maybe' }` | « délai classé `sent: 'no'` » → rouge | `defauts/R7e-delai-no.txt` |
  | R-7 f | même fichier | précondition : première synchronisation appliquée, lignes des pages 1 et 2 reliées ; coupure au milieu de la page 2 → analyse refusée avec motif, aucune ligne « disparue » | « page coupée lue comme la fin de la liste » → rouge (analyse acceptée, lignes de la page 2 « disparues ») | `defauts/R7f-coupure-fin.txt` |
  | R-8 | `connectors-rest.test.ts` | identifiant distant exact (« AB-1 » et « ab-1 » sont deux enregistrements), clé « Identifiant », aucun contrôle `UID` ; jamais rapproché par titre ; identifiant en double : les deux lignes en erreur ; enregistrement disparu : signalé, jamais supprimé ; ticket fermé : statut repris ; transition interdite : erreur de ligne ; lien orphelin : ni rapproché ni recréé ; première synchronisation sensible ; `setPolicy` en mode politique refusé, et `run` refusé avec une politique rangée en base (`reasons` = [`SOURCE_MANUAL`], rien d'écrit) ; secret masqué : `readRest` et `probeRest` appelés directement sur un 401, puis l'analyse et le test : ni jeton, ni `Bearer`, ni `authorization` | « mode `calendar-incoming` pour une source » → rouge ; « rapprochement par titre » → rouge ; « première des deux lignes gardée » → rouge ; « disparition proposée en suppression » → rouge ; « colonne de statut lue à la création seulement » → rouge ; « écriture de service sans contrôle du workflow » → rouge (« expected 'update' to be 'error' ») ; « lien orphelin recréé » → rouge ; « première synchronisation non signalée » → rouge ; « garde `SOURCE_MANUAL` absente de `run` » → rouge (raisons de la politique au lieu de [`SOURCE_MANUAL`]) ; « garde absente de `setPolicy` » → rouge (politique acceptée) ; « en-tête `authorization` repris dans le motif d'un 401 » → rouge (jeton lisible dans le motif de la lecture directe) ; relecture 4, N7 « motif d'un refus qui reprend `www-authenticate` » → rouge | `defauts/R8-*.txt` ; `relecture-4/defauts/N7-en-tete-dans-motif.txt` |
  | R-9 a | `tests/integration/connectors-usage-guard.test.ts` (existant) | attentes réécrites, motifs exacts (§2.18) : règle 5 (création « gitlab-issues », forme rangée, rangée après synchronisation) et règle 2 (rangée sans sens, modification qui laisse la forme invalide) | rouges à la tête du service (comportement qui existe à la tête) : 5 sur 17, motif de la règle 1 au lieu des motifs exacts ; 17 sur 17 verts ensuite | `rouge-tete.txt` |
  | R-9 b | `connectors-rest.test.ts` (refus vérifiés par `expectRefusedEverywhere`, journaux WebDAV et REST vides) | `rest` rangé sans `spreadsheet.direction`, `both` rangé, maître « Project OS » rangé → refus partout, 0 requête ; création sans sens → refus, création entrante → acceptée ; modification qui retire le sens → refus, qui l'ajoute → acceptée ; version du descripteur changée → refus partout ; `update` à la version à jour → accepté, liens gardés, analyse permise ; entrée « conçue » → refus à chaque usage | « sens permis, non exigé » (règle de la v3) → rouge (connexion rangée sans sens lue ; création sans sens acceptée) ; « règle 6 absente » → rouge (version changée lue) ; « `both` traité » → rouge | `defauts/R9b-*.txt` |
  | R-10 | `tests/unit/connectors-descriptor.test.ts` | schéma : `write`, `oauth2` et en-têtes interdits refusés sous les deux casses ; `pointerGet` (`~0`, `~1`) ; `resourceUrl` : encodage, valeurs « . » et « .. » refusées, `...`, `a..b`, `%2e%2e` gardées, base sans « / » final ; règle 6 et son motif pour `..` ; motifs compilés comme le navigateur (`^(?:motif)$`, drapeau `v`) par le schéma et par la règle 6 ; descripteur générique des essais valide | « sans `encodeURIComponent` », « contrôle d'en-tête sensible à la casse », « `~1` non décodé », « seconde défense retirée de `resourceUrl` », « `..` admis par la règle 6 », « schéma qui compile le motif avec `u` seulement », « règle 6 compilée avec `u` » (`SyntaxError`), « motifs du profil générique invalides en `v` » → tous rouges sur leur cas | `defauts/R10-*.txt` ; `defauts-reprise-1/R10-*.txt` |
  | R-11 a à d | `tests/unit-web/connectors-source-form.test.ts` ; côté service : `tests/unit/connectors-descriptor-source.test.ts` | a : catalogue de la version, puis entrée REST « conçue » qui porte un descripteur → aucun choix « Depuis un outil » ; b : entrée activable dont le descripteur fourni a même identifiant et même version → `['rest']` et le descripteur, autre version → rien ; service : `availableDescriptors` et `usageContextFor` de même, `activatable` lu de l'entrée ; c : `sourceCreateRequest` → objet exact ; d : `RestSourceFormView` rendu en statique (libellé, paramètre, motif et attribut `pattern` compilable comme le navigateur), `RestSourceForm` avec `vi.mock` des descripteurs fournis | a : « descripteur offert sans lire `activatable` », « genre standard proposé sans lire `activatable` » → rouges ; b : « version non comparée » (écran et service), « `activatable` non lu » → rouges ; c : « envoi sans `direction` », « maîtres laissés à `project` » → rouges ; d : « motif du paramètre non rendu », « descripteurs rendus sans lire le catalogue » (avec `vi.mock`), « motif du descripteur d'essai invalide en `v` » → rouges | `defauts/R11*.txt` ; `defauts-reprise-1/R11d-motif-essai-u.txt` ; `defauts-reprise-2/DS-*.txt` |
  | R-12 | `tests/e2e/connectors-sources.spec.ts` (application assemblée : `node scripts/build.mjs`, puis `node scripts/run-e2e.mjs`) | « Nouvelle connexion » : tableur → libellés du groupe « Emplacement du fichier » exactement « Sur ce poste », « Sur un serveur WebDAV (dont Nextcloud) » ; agenda → les mêmes, plus « Dans un agenda CalDAV » ; aucun texte « Depuis un outil » | « choix rendu sans condition » → rouge (trois libellés au lieu de deux) ; variante « genre standard proposé sans lire `activatable` » → rouge ; vert à la tête : comportement qui existe à la tête, la preuve est le défaut | `defauts/R12-*.txt` ; rejoués aux reprises 1 et 2 |

  **Bilan des défauts joués** [V] : construction, 54 défauts (52 unitaires et d'intégration, 2 e2e), tous rouges ; reprise 1, 64 défauts
  distincts en 76 passages, tous rouges (12 nouveaux et les précédents rejoués) ; reprise 2, 79 défauts distincts en 80 passages, tous
  rouges (13 nouveaux dont trois variantes, les précédents, la variante N2b, les deux e2e) ; reprise 3, 12 défauts nouveaux, tous
  rouges, et un rejeu ciblé ; relecture 4, 19 défauts (9 nommés rejoués, 10 inventés) : 17 rouges, **N3 vert** (M1, essai partiel ;
  **rouge depuis les finitions**, `913bed62`, sur le cas « coupure signalée aussi à une seconde synchronisation », « expected [] to deeply
  equal [ Array(1) ] », seul rouge sur 56) et **N4 vert** (empreinte d'une source sans aucun avertissement : sans conséquence aujourd'hui, les
  avertissements d'une source sont fixes ou tirés de données de l'empreinte, information I1). Témoins de la relecture 3 sur le code de la
  reprise 3 : W7 vert (repris dans R-3) ; W8 rouge, voulu (il comptait une colonne non reliée, que la reprise 3 ne compte plus ; même
  forme essayée sur une colonne reliée dans R-5 c). Témoins de la relecture 4 : T1 vert sur le code livré et rouge avec N3 (devenu le
  cas M1 des finitions) ; T2 et T3, constats sur REV-DR-11 (§2.16, §2.18). Finitions : N3, « corps des pages gardés » et « octets reçus
  gardés » rejoués, tous rouges, contrôle de types à 0 (`…/scratchpad/cf1a/finitions/defauts/`).

  **Stabilité** [V] : reprise 3, cinq passages des 41 fichiers des connecteurs et des fuites d'accès (511 sur 511) avec
  `connectors-rest.test.ts` en même temps (55 sur 55) ; relecture 4, cinq passages des 43 fichiers (588 sur 588, `--maxWorkers=3`) avec
  `connectors-rest.test.ts` en même temps (55 sur 55), puis la suite Vitest complète (5 618 réussis ; les 8 échecs sont ceux de
  l'environnement à la base `4cd5738a` : lecteur OneNote facultatif absent, Chromium, `formats-matrix`). Finitions (`913bed62`) : trois
  passages des 43 fichiers, 589 sur 589 (`--maxWorkers=3`, `…/scratchpad/cf1a/finitions/passages-journal.txt`) ; R-5 b (pic), arrêté
  à la première mesure sous le seuil, vert en 11,2 s sous 12 boucles actives sur 4 cœurs (la relecture 4 le voyait dépasser le délai
  de 20 s sous la même charge) ; sous une saturation plus forte, le délai peut encore être atteint [P] (M2, §2.3).

  Sonde f1, en plus [V] : avec ces prototypes, `node scripts/check-boundaries.mjs` rend « conformes » (code 0) ; `tsc -p
  tsconfig.node.json` et `tsc -p tsconfig.web.json` passent sans erreur ; les essais rejoués dans la copie sont verts
  (`connectors-usage-guard*`, `connectors-webdav`, `connectors-caldav`, `connectors.test.ts` et `tests/unit-web/connectors-*`, l'essai
  R-11 compris : 12 fichiers, 152 essais). Elle ne prototype ni la boucle de pages, ni l'empreinte
  canonique, ni le moteur entrant : ces cas restent marqués « non ».

  Sonde f2, en plus [V] (§1.8, point 14) : avec les prototypes de la sonde rf1 et ceux de la finition 2 (`exchange`, boucle de pages
  minimale, refus des segments « . » et « .. », racine REST, choix conditionnel de `ConnectionForm.tsx`), contrôle de types (node et
  web) et frontières conformes ; 15 fichiers d'essai et 159 essais verts ; e2e `connectors-sources`, `connectors`, `connectors-webdav`
  et `providers` : 6 sur 6 verts. L'empreinte canonique, le moteur entrant et la pagination complète ne sont toujours pas prototypés.
- **Essais existants rejoués** : `connectors-usage-guard-{carddav,ldap,feed,git,catalogue}.test.ts` (inchangés : ces genres restent
  non traités), `connectors-calendar-import.test.ts` (mode généralisé), `connectors.test.ts`, `connectors-webdav.test.ts` et
  `connectors-caldav.test.ts` (`remote.ts` remanié, textes inchangés), `tests/unit/connectors.test.ts`, `connectors-guards.test.ts`,
  `connectors-lien-orphelin` (unitaire et intégration), `connectors-references-uniques`, `connectors-lecteur-partiel`,
  `connectors-equipe-constat`, `connectors-acces-realignement`, `acces-fuites-balayage-complet`, `acces-fuites-charge-colonnes`,
  `tests/unit/connectors-contract.test.ts` (catalogue inchangé), `tests/unit-web/connectors-*` ; e2e `connectors.spec.ts`,
  `connectors-webdav.spec.ts`, `providers.spec.ts` (rejoués verts avec le prototype de la sonde f2) ; `npm run check` (dont `npm run
  lint:boundaries`) puis `npm run test:e2e`.
- **Terminé** quand : **chaque défaut nommé de chaque ligne** de la table ci-dessus joué et rouge sur son cas (défaut injecté et
  sortie consignés dans la livraison ; relecture v13 tour 3, défaut 6), puis la ligne verte (finition 2, relecture v13 tour 2,
  défaut 2). Un rouge « à la tête » ne compte que pour un comportement qui
  existe à la tête : R-9 a ; R-1 et R-2, avec les modules nouveaux présents et le service de la tête (refus par la règle 1, aucune
  requête). Un fichier d'essai qui échoue au chargement, parce que son module n'existe pas encore, ne prouve rien. Essais existants
  verts ; `npm run verify` vert sur l'assemblage ; **aucune entrée activable** (catalogue et page « Fournisseurs »
  inchangés, essai `connectors-contract`) ; WebDAV et CalDAV inchangés ; aucun fichier partagé de la ligne CF touché ; livraison inscrite
  à « Livraisons à intégrer » (après le §7) avec ses commandes et résultats ; §2.18 et ce paragraphe passés en [V]. Le statut d'UC-39 ne
  change pas.
  **État au 2026-10-23 (finition 3)** [V] : chaque défaut nommé joué et rouge sur son cas (table ci-dessus) ; essais existants verts
  (43 fichiers des connecteurs et des fuites d'accès, 588 sur 588, cinq passages ; suite complète : seuls les 8 échecs de
  l'environnement de la base) ; aucune entrée activable ; WebDAV et CalDAV inchangés ; aucun fichier partagé de la ligne CF ; livraison
  inscrite ; §2.18 et ce paragraphe en [V]. M1 et M2 faits par les finitions (`913bed62`, ci-dessus). **Restent avant la livraison**
  (session) : les e2e (`connectors-sources`, `connectors`, `connectors-webdav`, `providers` ; non rejoués depuis la reprise 2) et la
  suite complète.
  `npm run verify` sur l'assemblage reste à la coordination, à l'intégration.
- **Ordre de fichier** : `service.ts`, `usable.ts`, `connectors-usage-guard.test.ts` (R-9 a) et `connectors-usage-guard-commun.ts`
  (option `rest`, point 12) après CF0 (intégrée) ; `tests/e2e/connectors-sources.spec.ts` (nouveau) : CF1a, puis CF1b qui l'inverse
  pour le tableur ; `spreadsheet.ts` après CF-E1a (intégrée) ; ensuite CF-T sur `spreadsheet.ts`, `service.ts` ; CF-R sur `remote.ts` ;
  `sources/registry.ts` et `sources/source-choice.ts` : CF1a seule.
- **Taille** [H] : 2,9 à 4,1 unités (2,8 à 3,9 en v12, plus le choix générique de `ConnectionForm.tsx` ; inchangée par les finitions 1
  et 2 : sortir la requête et le choix du composant, un e2e court et l'option `rest` des outils communs restent dans la fourchette).

**CF-R — Proxy et certificats du système** (COORD pour le port ; M pour les transports)

- Fichiers : `src/backend/modules/types.ts` (port facultatif) ; `src/backend/app/backend-app.ts` ; `src/main/main.ts` ;
  `src/backend/modules/connectors/remote.ts` ; `src/backend/modules/providers/http.ts` ;
  `tests/integration/transport-proxy.test.ts` (nouveau).
- Terminé : essai proxy et autorité privée vert sous Linux et sur le Windows hébergé ; repli Node vérifié pour le point
  et les essais.
- Dépendances : CF1a (`remote.ts`). Zone `src/main/**` de CH-78 : chantier **intégré** (`f77c9ecb`, 2026-10-11) ; statut corrigé
  au registre par `583f3d9c` (`REGISTRE…:650` à `bedbb95e`, §5 point 9 fermé ; la v13 le disait encore « actif ») ; la procédure de chevauchement est jouée au
  moment A comme pour toute tranche. `providers/http.ts` n'est pas dans le périmètre de `fuites-message-fournisseur`
  (`protocols.ts`, `transcription.ts`, `providers/service.ts`) [V, arbre `wf_11fd408f-62e-2`].

### 3.3 Détail des autres tranches (décisions prises)

**CF-T — Conservation des valeurs reçues** (D-CF-12 = B2, S1 [D] ; §2.20) : `contracts/api/connectors.ts`
(`valuesWithheld?`, `connectors.rekeyLinks`) ; **`src/core/connectors/spreadsheet.ts`** (entrée `fingerprint`, comparaison par
empreintes des sources entrantes nouvelles, marqueur `rekeyed` : conflit si les valeurs diffèrent) ; `service.ts` (écriture de la
trace des sources entrantes nouvelles : champ, sens, issue, empreinte ; lignes ignorées par identifiant distant ; base des liens en
empreinte HMAC-SHA-256, clé au coffre, `link-key` ; réinitialisation) ; `index.ts` (gestionnaire de `rekeyLinks`) ;
`access/catalog.ts` (précision : administration) ; `SyncHistory.tsx` (« valeur non conservée ») ; **`SyncPanel.tsx`** (écran de l'analyse,
l. 277 à `4a291a08` : « dernier état : non conservé », et « source » au lieu de « fichier » pour une source entrante nouvelle ; action de
réinitialisation avec son texte ; v10 : fichier ajouté, mineur de la relecture v9). Aucune migration, aucune méthode de purge. Essais : annexe D inversée
sur une source entrante ; base sans valeur en clair, comparaison à trois points inchangée (changement distant, changement local,
retour à l'égalité, par empreintes) ; coffre verrouillé : refus ; clé absente : refus, puis réinitialisation → conflits sur les seuls
champs qui diffèrent ; `connectors.test.ts` et `connectors-calendar-import.test.ts` inchangés. Terminé : aucune valeur reçue en
clair dans `connector_syncs.details` ni dans `connector_links.base` d'une source entrante nouvelle ; écran lisible ; connexion
récupérable après perte de la clé. Ne tourne pas en même temps qu'une autre tranche sur `service.ts`.

**CF-C — Choix des outils prioritaires** (D-CF-2, D-CF-3 [D] : « Livrer d'abord les connecteurs des outils les plus utilisés
(choix laissé à la coordination, sur des données d'usage publiques) ») : tranche **documentaire** de la coordination, sans code.
**INTÉGRÉE le 2026-10-19** (`da565878`, approuvée au tour 4 ; `docs/conception/CONNECTEURS_PRIORITES.md` ; ligne [C] au registre des
décisions de la coordination, `fcb702ee`) [V, lue au §1.12]. Choix [C], réversible, **provisoire jusqu'à O-1** (relecture des pages
primaires, « aucune construction ne part avant » CF1b, CF2 et CF4). La note est dans la zone CF du registre (l. 87) : sa reprise
après O-1 est un travail de la session CF ou de la coordination, depuis un poste qui résout les noms de domaine ; ce n'est pas une
question du propriétaire. Si le classement change, la note change seule ; aucun code n'est à défaire (aucune tranche qui en dépend
n'est construite).

**CF-S — Magasin des descripteurs du poste** (M ; D-CF-10, D-CF-11 [D]) : table propre au poste `connector_descriptors`
(identifiant, version, JSON, empreinte, **origine** `fourni|extension|detection|assistant`, validé par et le, empreinte validée,
essai de connexion réussi par, le et pour quelle empreinte, issue du profil rejoué), migration nouvelle ; `descriptors-store.ts`
(nouveau : état affiché, activable) ; `descriptor-source.ts` (étendu : descripteurs rangés) ; méthodes `connectors.installedDescriptors`,
`connectors.validateDescriptor`, `connectors.testDescriptor` (essai de connexion **sans connexion ni lien rangés** : adresse et jeton
saisis, jeton en mémoire seulement, un `GET` de la première page lu selon le descripteur ; tracé : qui, quand, empreinte du
descripteur, issue, jamais de valeur) ; `ProvidersPage.tsx` (liste des descripteurs rangés, origine, validation, essai ; infobulle
propre, l'infobulle actuelle de `simulated` ne vaut pas pour un descripteur de l'éditeur) ; précisions d'accès (IDENTITE) ;
`index.ts` (gestionnaires, table dans `stationTables`, `hasProjectData`) ; `tests/integration/connectors-portees.test.ts:56` (table
propre au poste ajoutée à `replication`) ; saisie manuelle d'un descripteur (JSON validé par le schéma) pour l'administrateur,
sans IA. `service.ts`, `usable.ts` et `catalog.ts` ne sont pas touchés (la règle d'usage et la lecture passent par
`usageContextFor(session)` et `availableDescriptors(session)`, §2.4 ; `activatable` y couvre aussi l'entrée d'un descripteur rangé).
Essais : un descripteur rangé non validé ou non testé : création refusée, état « conçu » ; validé et testé : activable ; descripteur
modifié : validation et essai retirés ; `connectors.catalog` sans espace ouvert inchangé ; `migrations-frozen.test.ts`.
Dépend de CF-T (rend des sources activables). Terminé : un descripteur saisi par l'administrateur passe validation, essai,
création de connexion et analyse sur serveur simulé, avec CF-T actif.

**CF-X — Descripteur apporté par une extension déclarative** (D-CF-10, D-CF-11 [D] ; §2.12) :

- N : `contracts/api/extensions.ts`, `manifest.ts`, `extensions/service.ts`, `extensions/migrations.ts`,
  `src/renderer/features/extensions/labels.ts` (nature `connector-source`, dossier `connectors/`, **profil joint
  `project-os/connector-profile` v1**).
- M : `contracts/api/connectors.ts` (`importDescriptor`, `readDescriptor`, `setDescriptorEnabled` ; `installedDescriptors`,
  `testDescriptor` viennent de CF-S) ; `profile-replay.ts` (nouveau : transport simulé en mémoire injecté dans `exchange`, rejeu
  de la lecture, de la pagination, de la correspondance et de l'empreinte contre le résultat attendu du profil ; **v12 : rejeu des
  échanges d'écriture du profil par `buildUpdateBody`**, issue rangée par empreinte dans `connector_descriptors`, lue par la règle
  d'origine de `usable.ts`, §2.12, §2.21) ; affichage de l'origine et du résultat du rejeu (`ProvidersPage.tsx`) ; à la sortie
  (Q-CF-C [D]).
- IDENTITE : `access/catalog.ts`.
- Essais : `tests/unit/extensions-connector-source.test.ts`, `tests/integration/extensions-connector-source.test.ts` (installer,
  rejouer le profil, lister avec l'origine, essai de connexion, créer, analyser, désinstaller → refus à l'usage ; profil absent :
  contribution refusée ; profil dont le rejeu échoue : contribution installée « conçue », échec affiché), e2e. Existants :
  `tests/integration/extensions.test.ts`, `extensions-station.test.ts`, `connectors-portees.test.ts`, `migrations-frozen.test.ts`.
  CH-86 (zone `src/core/extensions/**`) est **intégré** (`1ee53e0c`, 2026-10-11) ; statut corrigé au registre par `583f3d9c`
  (`REGISTRE…:658` à `bedbb95e`, §5 point 9 fermé ; la v13 le disait encore « actif »). La procédure de chevauchement est jouée au moment A.
- Terminé : un descripteur apporté par une extension, sans nouvelle version de l'application, est rejoué contre son profil à
  l'installation, affiché avec son origine, reste « conçu » jusqu'à l'essai de connexion réussi et tracé, puis passe l'e2e ; format
  figé.

**CF-D — Détection sans IA** (M ; D-CF-10 [D] ; §2.22) : `src/core/connectors/known-tools.ts` (données) ;
`src/backend/modules/connectors/detect.ts` (sondes bornées, reconnaissance OpenAPI, DAV, RSS et Atom, brouillon de descripteur
d'après OpenAPI) ; méthode `connectors.detect` (lecture qui consomme le réseau : même question de précision que
`connectors.analyse`, §2.16) ; écran « Ajouter un outil » (`ProvidersPage.tsx` ou `sources/AddToolWizard.tsx`) ; précisions d'accès
(IDENTITE). Essais : §2.22 (sécurité) ; catalogue d'outils connus reconnu par nom et par domaine sans réseau. Terminé : à partir
d'un nom ou d'un lien, une proposition validée par l'administrateur donne un descripteur rangé (CF-S), « conçu » jusqu'à son essai.

**CF-F — Source « flux » RSS et Atom** (M ; D-CF-10 [D]) : `sources/feed.ts` (rempli ; `capabilities.implemented` vrai, sans toucher
`usable.ts`), `sources/FeedForm.tsx` (rempli), `catalog/feed.ts` (nouveau) **et une ligne d'import dans `catalog.ts`** (CF0 ne crée pas
`catalog/feed.ts` : les entrées « conçues » de `catalog.ts:100-107` n'ont pas de genre `feed` ; v10, référence corrigée en v11),
`tests/integration/connectors-usage-guard-feed.test.ts` (inversé, v11), serveur simulé de flux, essais ; `package.json` et
`package-lock.json` seulement si un composant XML est retenu (une tranche à la fois sur ces fichiers, §3.4). Lecture seule, `GET`. Identifiant distant : `guid` (RSS) ou `id` (Atom). Colonnes : titre, lien,
date, résumé ; la correspondance vers les champs d'un objet est faite par l'administrateur avec l'écran de correspondance
existant. Composant d'analyse XML : à évaluer (licence, maintenance, redistribution) avant adoption, sinon lecteur borné écrit par
le lot [H] ; `@xmldom/xmldom` est présent dans l'arbre `node_modules` mais n'est pas une dépendance déclarée du dépôt [V] : ne pas
s'y appuyer sans la déclarer. Bornes : taille, nombre d'entrées, XML externe et entités refusés. CF-T s'applique.

**CF-IA — Assistant IA de création d'un connecteur** (session CF ; D-CF-10, D3, D4, D6, D7, D8 [D] ; §2.22 ; **demande O-10 de la
fiche des assistants appliquée en v13**) : **une tâche et un genre** ajoutés au cadre des assistants, dans `src/core/providers/ask.ts`
(la tâche, qui nomme son genre) et `src/core/providers/consent.ts` (le genre, clé stable jamais réutilisée) — fichiers de la fiche des
assistants, créés par T0, une tranche à la fois (`assistants-projet-admin.md:1054`) ; réponses et justifications rangées par **le
stockage de T6** (`provider_answers`, `providers.answers`, `providers.deleteAnswer`), **sans second stockage** ; fichier nouveau dans la
zone CF : `src/backend/modules/connectors/assistant-draft.ts` (construction du minimum envoyé, lecture de la sortie comme un
descripteur par `parseDescriptor`) ; bouton dans l'écran « Ajouter un outil » (CF-D) ; branchement de la tâche dans
`providers/contexts/index.ts` (une ligne, fichier d'AP, à concilier au moment A) [O]. **S'intègre après T0, T3, T4 et T6** de
`assistants-projet-admin` (AC-14), et après CF-D et CF-S. État à `bedbb95e` [V] : `ap-T0` lancée, non intégrée ; T3, T4, T6 non
lancées. Essais : case décochée = aucun envoi ; genre non couvert par l'accord = aucun envoi (`consentCovers`) ; données hors minimum
jamais envoyées ; sortie invalide rejetée ; réponse et justification rangées dans `provider_answers` (aucune table nouvelle :
`connectors-portees.test.ts` inchangé pour CF-IA), visibles de leur seul auteur, effaçables, présentes dans la sauvegarde ; mention fixe ;
droit absent = tâche absente. Terminé : sans assistant, la création manuelle et la détection fonctionnent identiquement. À la sortie
(Q-CF-C [D]).

**CF1b — Premier descripteur** (D-CF-3 par CF-C : **GitHub, tickets d'un dépôt** ; D-CF-12 par CF-T ; après O-1 de la note CF-C ;
**après CF-G**, finition 3 : REV-DR-11, première entrée activable) :
`src/core/connectors/descriptors/github-issues.ts` (filtre des demandes de fusion par `skipIf: ['/pull_request']`, note CF-C §3) et une
ligne dans `descriptors/index.ts` ; `catalog/github.ts` (entrée GitHub propre, `descriptor: { id, version }`, `alsoFamilies: ['Gestion
de projet']`) et `catalog/gitlab.ts` (l'autre moitié du rang combiné `github-gitlab`, « conçue ») ; aucune ligne dans `catalog.ts`
(les deux fichiers y sont importés depuis CF0) ; `tests/helpers/simulated/rest-profiles/<forge>-issues.ts` ;
`tests/integration/connectors-rest-<forge>.test.ts` ; `tests/e2e/connectors-rest.spec.ts` (nouveau, paramétré par les entrées REST
`simulated`) ; `tests/e2e/connectors-sources.spec.ts` (R-12 de CF1a, inversé pour le tableur : le choix « Depuis un outil » apparaît,
il reste absent pour un agenda ; finition 2). L'écran (`ConnectionForm.tsx`, `RestSourceForm.tsx`) vient de CF1a : CF1b ne le touche
pas. Son e2e `connectors-rest.spec.ts` crée la source **par le formulaire** : il garde l'envoi de `sourceCreateRequest`, que CF1a ne
peut pas atteindre (§3.2, CF1a, point 11, limite [O]). **Lecture seule** (valeur
`incoming`) ; l'écriture de l'outil est le sous-lot de CF-W. Terminé : entrée `simulated`
avec sa preuve ; e2e vert (création, secret, test, analyse, application, redémarrage, nouvelle analyse sans changement) ; trace
conforme à CF-T ; FOURNISSEURS §4.1 et STATUS mis à jour par COORD.
**Précondition REV-DR-11** (relecture 4, §6, point 1 ; écrite dans ce détail par la reprise 2) : CF1b ne s'intègre pas avant CF-G.
Constat [V, relecture 4, §6, témoins T2 et T3] : avec une entrée de source injectée comme dans `connectors-rest.test.ts`, un compte qui
ne voit pas tout le projet (il lit un seul objet ; droits `items.create`, `items.update` et groupe « Connecteurs ») lance l'analyse puis
l'application d'une source créée par l'administratrice et **crée trois objets** dans un projet dont il ne voit pas un objet ; par le
même chemin, qui précède CF1a, un **tableur local** en crée deux. La source reprend les écritures du noyau (`authorizeServiceWrite`)
sans y ajouter de règle, et l'import a sa garde (`partialAccount`, `imports/service.ts:515-518`), absente des connecteurs. CF1b rend la
première entrée de source activable : sans CF-G, ce chemin s'ouvrirait dans le produit. Condition d'intégration : CF-G intégrée, ses
essais G-1 (source) et G-2 (tableur local) verts sur l'assemblage avec la création refusée et le motif de l'import ; l'e2e de CF1b
ajoute un compte qui ne voit pas tout le domaine relié et vérifie qu'aucune création n'a lieu [P]. Pour le tableur existant (T3), la
relecture 4 laisse le choix à la coordination (« même règle, autre tranche de CF ») : la fiche le range dans CF-G (G-2) [P].

**CF2 — Descripteurs suivants** (D-CF-3 par CF-C : **CF2-1 Jira Cloud, CF2-2 GitLab, CF2-3 Trello**, dans cet ordre) : par outil,
ses quatre fichiers et une ligne dans `descriptors/index.ts` ; aucun ne touche `catalog.ts` (les fichiers `catalog/jira.ts`,
`gitlab.ts`, `trello.ts` existent depuis CF0). Deux sous-lots sur le même fichier sont intégrés l'un après l'autre. CF2-3 attend le
point 51 du §5 (forme d'en-tête de Trello).

**CF3 — CardDAV** (D-CF-7, D-CF-12 [D]) : `sources/carddav.ts` (rempli ; `capabilities.implemented` vrai, `writes` faux ; ni `usable.ts`
ni `sources/index.ts`, v10) ; `caldav.ts` (indicateur additif) ; `catalog/carddav.ts` ;
`tests/integration/connectors-usage-guard-carddav.test.ts` (inversé : création permise, v11) ;
`sources/CarddavForm.tsx` (rempli) ; `tests/helpers/simulated/carddav-server.ts` ; `tests/integration/connectors-carddav.test.ts` ;
`tests/e2e/connectors-carddav.spec.ts`. Essais existants : `connectors-caldav.test.ts` rejoué ; `providers-textes.test.ts:40` et
`providers.spec.ts:61-66` gardés. Dépend de CF1a et CF-T ; en parallèle de CF-S, CF3b, CF1b et CF2 (fichiers disjoints, vérifiés au §3.5). Terminé :
`carddav` `simulated`, e2e vert. L'écriture (deux sens) est un sous-lot de CF-W.

**CF3b — LDAP** (D-CF-7 [D] ; **Q-CF-A [D] : lecture seule en v1** ; §2.10) : `sources/ldap.ts` (`capabilities.implemented` vrai, `writes` faux, sans toucher `usable.ts`),
`sources/LdapForm.tsx` (remplis) ; `catalog/ldap.ts` ; `tests/integration/connectors-usage-guard-ldap.test.ts` (inversé, v11) ; `package.json` et `package-lock.json` si un client LDAP est adopté (§3.4) ; **évaluation du composant**
(client LDAP : licence, maintenance, redistribution ; sinon client minimal borné) consignée avant adoption, comme la consigne du
dépôt l'exige ; serveur LDAP simulé pour les essais (même évaluation) ; `tests/integration/connectors-ldap.test.ts` ;
`tests/e2e/connectors-ldap.spec.ts`. Essais : liaison simple sur connexion non chiffrée refusée ; `ldaps` et StartTLS ; recherche
paginée sur plus de 1 000 entrées ; identifiant stable (`entryUUID` ou `objectGUID`) ; entrée absente signalée, jamais supprimée ;
budget et bornes ; mot de passe au coffre, masqué ; CF-T ; `GET`/`PUT` HTTP jamais émis. Terminé : `ldap` `simulated`, e2e vert.
Essai ajouté (v12) : `both` refusé pour `ldap`, 0 requête (`connectors-usage-guard-ldap.test.ts`). Hors tranche [O] : comptes et
rôles créés depuis l'annuaire (§5). Écriture dans l'annuaire : exclue en v1 (Q-CF-A).

**CF4 — Publication** (D-CF-2 par CF-C : **Confluence Cloud**, puis Notion en sous-lot ; après O-1 de la note CF-C ; D-CF-5, D-CF-8 = B [D]) : `contracts/api/connectors.ts` (`pages*`) ; `src/core/access/catalog.ts` ;
`src/core/connectors/pages.ts` ; `src/backend/modules/connectors/pages-service.ts`, `<wiki>.ts` ; `migrations.ts` (ajout seul :
`connector_page_*`, dont `connector_page_runs` pour l'intention page par page) ; `index.ts` (gestionnaires, tables,
`hasProjectData`) ; `catalog/confluence.ts` (entrée Confluence propre ; `notion.ts` pour le sous-lot suivant ; aucune ligne dans
`catalog.ts`) ;
`panels/PagesPanel.tsx` (rempli) ; `tests/helpers/simulated/wiki-server.ts` ; `tests/integration/connectors-pages.test.ts` ;
`tests/e2e/connectors-pages.spec.ts`. Essais existants touchés : `connectors-portees.test.ts:46-58` ; `connectors-station.test.ts` (si
tables propres au poste) ; `migrations-frozen.test.ts`. Essais nouveaux : deux postes et copie restaurée (§2.9) ; **D-CF-8 = B** :
coupure du serveur après la page 2 sur 5, fermeture de l'application entre la réponse du wiki et l'écriture de la trace, reprise =
cinq pages, aucun doublon, trace exacte (2 + 3 pages par deux exécutions), page refusée au milieu = arrêt à cette page. Terminé :
wiki `simulated`, migration figée, e2e vert. `index.ts` : CF-E1b y est intégrée (l. 26) ; CF4 part de cette tête (§3.1).

**CF-W — Sens par connexion, mises à jour de lignes reliées** (M ; IDENTITE pour les précisions ; D-CF-5 [D] ; §2.21) :

- Fichiers (liste complète, v12) :
  - `contracts/api/connectors.ts` : `spreadsheet.direction += 'both'` ; `RestSourceDescriptor.write` sans `create` (forme de `update`
    du §2.21, dont `merge` et `fields: { pointer, wholeList? }`) ; méthode `connectors.setDirection` ; détail additif
    `ConnectorSyncDetail.remote` (écritures prévues, faites, refusées, inconnues, non envoyées) ;
  - **`src/backend/modules/connectors/index.ts`** : gestionnaire de `connectors.setDirection` (obligatoire : le type
    `Handlers<keyof ConnectorsApi & string>` est complet, `index.ts:43`, `types.ts:26-28`) ; `connector_remote_writes` ajoutée à
    `stationTables` (`index.ts:33-37`) ;
  - `src/core/connectors/spreadsheet.ts` : opérations d'écriture vers la source pour les lignes reliées dont le maître est
    « Project OS » ; aucune ligne `new_in_project` en `both` ;
  - `usable.ts` : règles 2 et 3 du §2.18 (dont `capabilities.writes` et, v12, la **règle d'origine** : `fourni` ou rejeu d'écriture
    réussi pour l'empreinte) ;
  - `service.ts` : `applySource` (séquence en six temps du §2.21, écrits par `exchangeTyped`), concurrence, journal (compte qui
    confirme), classement des issues (dont `non envoyé` et `inconnu` de transport, v12), base des champs destinés à l'outil gardée dans
    T0, état de chaque enregistrement sur sa ligne (R9), règle d'équipe par champ par le port de CF-WK, trace en empreintes, reprise
    d'une application interrompue ;
  - `src/core/connectors/descriptor.ts` : schéma de `write.update` (`PATCH`, ou `PUT` avec `semantics: 'partial'`, `merge`,
    `semanticsDoc` ; **bornes des pointeurs d'écriture**, v12) ;
  - **`src/core/connectors/rest-body.ts`** (nouveau, v12) : `buildUpdateBody` ;
  - `sources/rest.ts` : écriture de mise à jour (corps par `buildUpdateBody`) ;
  - `migrations.ts` : table `connector_remote_writes` et barrière ;
  - écrans : `ConnectionAccess.tsx` (réglage du sens ; aperçu « remplace toute la liste chez l'outil » d'une colonne `wholeList`) ;
    **`SyncPanel.tsx`** (libellé « chez l'outil » des écritures prévues ; compte rendu d'un succès partiel) ;
  - `access/catalog.ts` (précision de `connectors.setDirection` : administration) ;
  - essais : `tests/integration/connectors-sens.test.ts` (serveur simulé qui enregistre chaque requête ; essais du §2.21, dont « 412
    sur l'enregistrement 2 de 3 », délai et coupure sans « rien n'a été modifié », équipe par état, champ tableau non relié conservé,
    `both` refusé pour un descripteur sans écriture rejouée, **`both` refusé pour `carddav`**) ; `tests/unit/connectors-descriptor.test.ts`
    (bornes des pointeurs ; fichier de CF1a, étendu) ; `tests/unit/connectors-rest-body.test.ts` (nouveau) ;
    `tests/integration/connectors-usage-guard.test.ts` (`both` pour `rest`, comparaison exacte ; **plus aucun cas `carddav`**, v12) ;
    **`tests/integration/connectors-portees.test.ts:56`** (`replication` exact, table ajoutée) ; `tests/unit/migrations-frozen.test.ts`
    (empreinte de la migration, par l'intégrateur).
- **Sous-lot CardDAV** : `src/core/connectors/vcard-patch.ts` (nouveau, `patchVCard`, §2.21 « Écriture sans perte », sélection du
  courriel recopiée de `vcardContact`) ; `sources/carddav.ts` (texte brut et `ETag` gardés à la relecture, écriture par `patchVCard`,
  `If-Match` avec l'`ETag` relu ; `capabilities.writes` vrai ; liste des colonnes écrivables) ;
  `tests/unit/connectors-vcard-patch.test.ts` (nouveau ; cas du courriel préféré en seconde position, du courriel vide en première
  position, des courriels tous vides, et essai différentiel contre `vcardContact`, v12) ; `tests/integration/connectors-sens.test.ts`
  (**inverse le refus de `both` pour `carddav`** ; « propriétés non reliées de la carte conservées après écriture » ; maître « Project
  OS » sur « Adresse » refusé). **Après CF3**, dans l'ordre `carddav.ts` du §3.4. Il ne touche ni `connectors-usage-guard.test.ts` ni
  `connectors-usage-guard-carddav.test.ts` (v12 ; mineur 3 de la relecture v11).
- Sous-lots par outil REST (CF-C intégrée : le premier est l'outil de CF1b, GitHub, puis Jira Cloud ; chacun après le descripteur de
  lecture de son outil) : section `write.update` du descripteur (origine `fourni`) et profil simulé d'écriture, dont l'essai « champ
  tableau non relié conservé » pour chaque tableau de l'enregistrement de l'outil ; la note CF-C ne dit rien de l'écriture de ces outils
  (« aucune écriture n'est décidée ici ») : la documentation de la sémantique partielle est lue au sous-lot (§5, point 42).
- Terminé : essais du §2.21 verts ; une connexion `incoming` n'émet jamais autre chose que `GET` ; une connexion `both` à maîtres
  « la source » n'émet aucune écriture ; un objet Project OS absent de la source n'en produit aucune ; un 412 au milieu de N
  écritures arrête l'envoi, la trace dit exactement ce qui est écrit, et l'analyse suivante ne renvoie rien d'office ; aucun message
  ne dit « rien n'a été modifié » après un envoi possible ; un descripteur sans écriture prouvée reste en lecture seule.
- Essais existants rejoués : `tests/integration/acces-fuites-balayage-complet.test.ts`, `acces-fuites-charge-colonnes.test.ts`
  (filtre de `connectors.apply` et `getSync` sur la trace nouvelle) ; essais de CF-E1a et de CF-E0 (intégrées) ; `connectors-webdav`
  et `connectors-caldav` (`send` réécrit par CF1a, déjà rejoués alors).
- Dépendances du moteur : CF1a (dont `exchangeTyped`), CF-T, **CF-WK** (le moteur n'attend pas CF3). Fichiers communs avec CF-S
  (contrat, `index.ts`, `migrations.ts`, `access/catalog.ts`, `connectors-portees.test.ts`, `migrations-frozen.test.ts`) : jamais en
  même temps qu'elle.

**CF-WK — Port de lecture des champs écrits par une opération non acceptée par le point** (K, COORD pendant la reprise ; v11, élargie
en v12 ; §2.21, « Équipe ») : une lecture seule qui rend, pour un projet et des identifiants d'objets, **par objet, les champs écrits
sur ce poste par une opération dont l'état n'est pas `applied`** (`sync_ops.state`, `sync/index.ts:56`) : `open`, `pending`,
`interrupted`, `local` de toute raison (`not-registered`, `old-node`, `out-of-scope`, `too-large`, `multi-transaction`, `declared` et les
autres raisons de capture), `refused` tant que le point n'a pas renvoyé depuis une valeur de ce champ ou qu'un réalignement n'a pas eu
lieu. **Écritures non captées** [V] : une opération `declared` (toute méthode `connectors.*`, `connectors/index.ts:36`) est gardée au
journal en `local` (`journal.ts:36`), mais ses paramètres désignent la connexion et `base_revs` reste vide (`journal.ts:46-53`) : le
journal ne nomme pas les objets qu'elle a écrits. Le mécanisme qui les retrouve est **à choisir par K** [O, §5 point 40] (par exemple :
ranger, pour une opération non captée, les objets et champs notifiés par la session pendant l'appel ; ou comparer les champs de
l'objet à la dernière valeur reçue du point). Forme recommandée [P] : port déclaré sur `BackendModule` et fourni par le seul module
`sync`, sur le précédent `stationCopies?: StationCopiesPorts` (`types.ts:479`, `:772`) ; fichiers : `src/backend/modules/types.ts`
(COORD), `src/backend/modules/sync/index.ts` (déclaration), `src/backend/modules/sync/pending-local.ts` (nouveau), et, selon le
mécanisme, une migration de `sync` ; `tests/integration/sync-ecritures-non-acceptees.test.ts` (nouveau). Essais (un par état et par
raison, chacun rouge contre un port qui ne lit que `open`, `pending` et `interrupted`) : champ écrit par une méthode captée, avant et
après l'accord du point ; objet créé ; `local` `not-registered`, `old-node`, `out-of-scope`, `too-large` ; `local` `declared` par une
connexion de tableur du même poste (E3) ; `refused` avec conflit ouvert et sans conflit ; `interrupted` ; champ d'un autre objet ou
autre champ du même objet : non rendu ; poste individuel : rien. Ne modifie ni `sync/service.ts` ni le protocole. Préalable de CF-W
pour la règle d'équipe. **Pas prête** : mécanisme des écritures non captées à choisir par K ; `sync/index.ts` est aussi un fichier de
T1c de `sync-documents` (une tranche à la fois, §3.4).

**CF-W2 — Création chez l'outil** (M ; D-CF-5 [D] ; **Q-CF-D (a) [D] : à la sortie** ; §2.21 ; après CF-W, CF-C étant intégrée ; non
prototypée) : `write.create`, `write.idFrom`, `write.create.findBy` au schéma du descripteur (mêmes bornes de pointeurs que `update`) ;
décision `create_at_tool` au contrat et son libellé (`labels.ts`) ; **`spreadsheet.ts`** (en `both`, une ligne `new_in_project` par
objet absent de la source, `allowed: ['skip', 'create_at_tool']`, défaut `skip`) ; journal de CF-W (`connector_remote_writes`, genre
`create`, états `prévu`, `fait`, `à vérifier`) ; `rest-body.ts` (corps de création) ; `migrations.ts` (barrière seule, aucune table
nouvelle : ni `index.ts` ni `connectors-portees.test.ts` ne changent) ; `migrations-frozen.test.ts` (intégrateur) ; `service.ts`
(séquence en cinq temps, lien et trace dans une même transaction, plusieurs créations selon la séquence de CF-W, écrits par
`exchangeTyped`) ; `sources/rest.ts` ; `sources/carddav.ts` pour CardDAV (après le sous-lot d'écriture) ; `SyncPanel.tsx` (choix par
objet) ; essais du §2.21 (dont « création puis nouvelle analyse = relié, inchangé, aucun doublon », « deuxième création sur trois
refusée : la première reliée, la troisième non envoyée », « délai à l'envoi : aucun second `POST` tant que `findBy` n'a pas tranché »)
dans `connectors-sens.test.ts`. Ne s'intègre pas sans CF-W ; jamais par politique.

**CF5 — OAuth** (D-CF-4 = B [D]) : `src/core/providers/secret-binding.ts` (v2) ; `sources/rest.ts` et `oauth.ts` (nouveau, boucle
locale, PKCE) ; `service.ts` (lecture du secret et rafraîchissement, état `auth_state`) ; `migrations.ts` (`auth_state`) ;
`contracts/api/connectors.ts` (`oauth2`, `connectors.oauth*`, saisie de l'identifiant d'application) ; `index.ts` ; `access/catalog.ts` ;
`types.ts`, `backend-app.ts`, `src/main/main.ts` (port d'ouverture du navigateur, COORD, après CF-R) ;
`src/renderer/features/connectors/sources/OAuthConnect.tsx` (nouveau : adresse montrée avant, ou à copier, **saisie de
l'identifiant d'application de l'organisation** et guide par fournisseur) et `RestSourceForm.tsx` (bouton). Essais : boucle locale,
`state`, `Host`, expiration ; coffre verrouillé ; coffre en échec après rotation puis redémarrage ; `invalid_grant` ; révocation ;
sans identifiant saisi : bouton absent, connexion « conçue » ; Windows hébergé ; `migrations-frozen.test.ts`. Terminé : connexion OAuth
simulée de bout en bout, e2e vert.

**CF5b — XOAUTH2** (D-CF-4 = B ; **Q-CF-E (a) [D] : à la sortie**) : `mail-service.ts`, `mail-wire.ts` ; `contracts/api/connectors.ts` (`auth?` de `mailCreate`) ;
`MailPanel.tsx` (choix du mode, après le bandeau de CF-E0) ; `connectors-mail.test.ts` étendu ; e2e `connectors-mail.spec.ts` rejoué.

**CF6 — Microsoft 365, Google** (D-CF-4 = B, D-CF-12 [D] ; **Q-CF-E (a) [D] : première ressource par fournisseur à la sortie**) :
**CF-C intégrée** (v13). Les entrées du catalogue couvrent des ressources hétérogènes (`catalog/microsoft-graph.ts`,
`catalog/google.ts` à `bedbb95e` : agendas, messages, OneDrive, SharePoint et Planner pour Microsoft ; agendas et fichiers pour
Google). Une entrée n'est donc pas une tranche : **CF-C a fixé** [C] la première ressource : **Microsoft Planner** (tâches, API Graph par
descripteur REST, autorisation déléguée `Tasks.Read`, comptes professionnels ou scolaires seulement) et **Google Agenda** (événements,
**CalDAV** par `caldav.ts`, OAuth 2.0 exigé par Google). Google par CalDAV demande `oauth2` sur une connexion CalDAV, que le §2.7 refuse
aujourd'hui : point 50 du §5, à trancher par la session CF au moment A de CF6 (proposition au §2.7).
Chaque ressource retenue est un sous-lot : descripteur (ou entrée CalDAV), entrée de catalogue, profil simulé, essais, OAuth de CF5 ;
1–2 pour la première ressource d'un fournisseur, 0,3–0,6 par ressource suivante [H]. Hors CF6 v1 sauf choix contraire de CF-C : les
messages (IMAP avec XOAUTH2 = CF5b) et les fichiers (WebDAV). Lecture seule (écriture : sous-lot de CF-W, mises à jour de lignes
reliées).

**CF7 — Git** (D-CF-3, D-CF-12 ; la note CF-C ne choisit aucun outil pour Git : CF7 n'attend plus CF-C, v13) : `sources/git.ts` (rempli ; `capabilities.implemented` vrai, sans toucher `usable.ts`), `sources/GitForm.tsx` (rempli), `catalog/git.ts` (nouveau ; une ligne
d'import dans `catalog.ts`), `tests/integration/connectors-usage-guard-git.test.ts` (inversé, v11), serveur simulé, essais. Ni contrat ni `ConnectionForm.tsx`. Lecture seule : `git` n'accepte pas `both`.

**CF8 — Écritures répliquées** (D-CF-6 = B [D] : « avant la sortie, les écritures des connecteurs sont répliquées par le point
comme les autres données ») : `contracts/api/connectors.ts` (`commitWrites`) ; `access/catalog.ts` ; `service.ts` ; `mail-service.ts`
(méthodes captées ou bandeau gardé, §2.11, CF8 point 6) ; `index.ts` ; `migrations.ts` (état intermédiaire) ; selon l'option du §2.11,
CF8 point 8 : `src/core/sync/protocol.ts` et `sync/**` (K/COORD ; `realign-copie-chaque-cycle` est intégré) ; appel du dossier de
récupération (§2.11, point 12) ; retrait des bandeaux rendus faux : `TeamNotice.tsx`, `team-notice.ts`, `SyncPanel.tsx`,
`ConnectionAccess.tsx`, `MailPanel.tsx`, `tests/unit-web/connectors-equipe-bandeau.test.ts`, `tests/e2e/connectors-equipe-bandeau.spec.ts`
(supprimés ou inversés ; la synthèse des lignes signalées et en erreur reste) ; `tests/integration/connectors-equipe-constat.test.ts`
(inversé) ; `connectors-portees.test.ts:57` ; e2e deux postes ; **v11 : `tests/integration/assert-writable-inventory.ts` (relevés de
`connectors/` passés de `pending-capture` à `handled` ou `exception`, après T0n, T3 et T8 de `sync-documents`), classes R-ECR-7b de
`commitWrites`, essais de comportement par relevé ; T0 de `applySource` par `commitWrites` si CF-W est déjà intégrée (§2.11, CF8
points 1, 14, 15)** ; COORD : ligne de l'écart, réserve UC-39. Terminé : annexes A, C, H1,
I (Z, C), J (P, Q, PP6), K (U7) et H3 inversées sur l'assemblage ; **U7b inversée** (l'objet créé par le connecteur de l'autre poste
arrive, la ligne devient un rapprochement ou est reliée) ; essais « point ancien » et « poste ancien » verts ; refus du point
conservé au dossier de récupération ; bandeaux retirés ; essai d'inventaire de T0n vert avec `connectors.*` retiré de
`uncapturedMethods` ; refus au point d'un T0 de CF-W après ses envois : aucune valeur de l'outil touchée, refus présenté (R-ECR-7b).

**CF-V — Passage à « vérifié »** (session CF pour le code ; COORD pour les textes ; D-CF-1 = A [D] ; **Q-CF-B [D]** ; §2.23) :
deux parties [P, v13].

- **CF-V, partie code — PRÊTE (finition 3 ; plan d'essais refait et sondé par la reprise 2)** [P pour la forme, vérifiée sur un
  prototype minimal hors du dépôt ; faits du code relus à `1e6f63f7`, identiques à `913bed62`]. Responsable : session CF
  (`UC39.libelle-verifie`, registre l. 203 ; §2.23). `TECH.etats-integration` (AP) n'est pas touchée. Critère de « prête » (§3.5) : aucune
  question ouverte ; fichiers disjoints ; intégrable seule ; chaque essai capable d'échouer avec un défaut nommé (vérification au §3.5).
  - **Faits** [V] : `ConnectorCatalogDescriptor` (`src/core/connectors/catalog.ts:34-54`) ; `connectorStatusLabel(d: Pick<…, 'status' |
    'transport'>)` (l. 77-79) rend `LOCAL_TESTED_LABEL` pour un fichier local testé, sinon `PROVIDER_STATUS_LABELS[d.status]` ;
    `connectorActivatable` (l. 81-84) lit `isActivatable(status)` ; le service rend `{ ...d, statusLabel, activatable }`
    (`connectorCatalog`, `src/backend/modules/connectors/service.ts:176-178`) ; `ConnectorCatalogEntry extends ConnectorCatalogDescriptor`
    (`src/core/contracts/api/connectors.ts:564-565`) ; l'écran affiche `statusLabel` (`ProvidersPage.tsx:330`) sans le calculer ; aucune
    entrée n'a l'état `verified` (`tests/unit/connectors-policy.test.ts:84`).
  - **Fichier 1 — `src/core/connectors/catalog.ts`** (noyau ; n'importe que `src/core/**`, règle de `scripts/check-boundaries.mjs`) ;
    forme vérifiée par le prototype de la sonde (reprise 2, `…/scratchpad/cf1a/fiche-reprise-2/prototype/catalog.diff`, hors du dépôt :
    55 lignes ajoutées, une remplacée) :
    1. type exporté `ConnectorVerification = { date: string; run: string; head: string; e2e: readonly string[]; platform: 'windows';
       basis: 'serveur simulé' | 'tests du dépôt'; humanRecipe?: { date: string; by: string } }` (`basis` : « serveur simulé » pour un
       connecteur réseau, « tests du dépôt » pour un fichier local, qui n'a pas de serveur) : date de l'exécution hébergée (`AAAA-MM-JJ`,
       date calendaire valide), numéro d'exécution (chiffres), empreinte de la tête (7 à 40 caractères hexadécimaux minuscules), e2e joués
       sur l'application installée (au moins un, chacun de la forme `tests/e2e/<nom>.spec.ts`), recette humaine sur Windows 11 (date et
       auteur) pour un connecteur qui ouvre des fichiers Office ;
    2. champ facultatif `verification?: ConnectorVerification` dans `ConnectorCatalogDescriptor` (additif ; aucune entrée ne le reçoit
       dans cette partie) ;
    3. constante exportée `OFFICE_FILE_ENTRIES: readonly string[] = ['file-spreadsheet', 'webdav']` (lecture [P] de Q-CF-B, §2.23 :
       `webdav` relie aussi des classeurs XLSX ; une entrée de coédition s'y ajoutera par sa tranche) ;
    4. type exporté `ConnectorLabelInput = Pick<ConnectorCatalogDescriptor, 'status' | 'transport'> & Partial<Pick<ConnectorCatalogDescriptor,
       'id' | 'verification'>>` (reprise 2) : ce que lisent le contrôle et le libellé ; les appels d'aujourd'hui passent `{ status, transport }` ;
    5. fonction exportée `verificationComplete(d: ConnectorLabelInput)` : vrai seulement si, à la fois (chaque contrôle a son défaut
       nommé, ci-dessous) : `d.status === 'simulated'` ; `d.verification` présent ; `d.id` chaîne non vide (reprise 2 : sans identifiant,
       la règle des fichiers Office ne pourrait pas être lue) ; `date` au format `AAAA-MM-JJ` et date calendaire valide ; `run` fait de
       chiffres seulement ; `head` de 7 à 40 caractères hexadécimaux minuscules ; `e2e` liste non vide dont chaque élément est de la forme
       `tests/e2e/<nom>.spec.ts` ; `platform === 'windows'` ; `basis` égal à « tests du dépôt » pour `transport: 'file'` et à « serveur
       simulé » sinon ; `humanRecipe`, **s'il est présent**, complet (date calendaire valide, auteur non vide une fois les blancs
       retirés), quel que soit l'identifiant (reprise 2) ; et, si `OFFICE_FILE_ENTRIES` contient `d.id`, `humanRecipe` présent ;
    6. `connectorStatusLabel(d: ConnectorLabelInput)` : si `verificationComplete(d)`, rend exactement « vérifié (<basis>, application
       assemblée, recette Windows du <date>, exécution <run>) », complété de « , recette humaine du <date> » quand `humanRecipe` est
       présent (il est alors complet) ; sinon le libellé d'aujourd'hui, inchangé. La signature reste compatible avec les appels existants
       (`{ status, transport }` de `connectors-policy.test.ts:86-87` ; `connectorCatalog`, `service.ts:177` ;
       `tests/unit-web/connectors-source-form.test.ts:52`) [V, contrôle de types de la sonde à 0]. Le libellé qualifié ne contient
       jamais « compte réel » (V-5 (c)) ; l'état `verified` reste réservé aux fournisseurs (`connectors-policy.test.ts:84`) ;
       `connectorActivatable` n'est pas touché : l'attribut ne rend rien activable (V-5 (b)).
  - **Fichier 2 — `tests/unit/connectors-verification.test.ts`** (nouveau ; cas refaits par la reprise 2, 21 essais ; relecture de la
    finition 3, défaut 1 ; texte du prototype : `…/scratchpad/cf1a/fiche-reprise-2/prototype/connectors-verification.test.ts`) :
    - V-1 : catalogue de la version : aucune entrée ne porte `verification` (liste des identifiants qui le portent : vide) ; la liste des
      paires `[id, connectorStatusLabel(d)]` du catalogue est égale à la liste écrite dans l'essai, entrée par entrée (13 entrées, relevées
      à `913bed62` : deux « testé (tests automatisés du dépôt) », trois « testé sur serveur simulé », huit « conçu ») ;
      `OFFICE_FILE_ENTRIES` vaut `['file-spreadsheet', 'webdav']` ;
    - V-2 : entrée d'essai réseau (`transport: 'network'`, `status: 'simulated'`) avec `verification` complète → `verificationComplete`
      vrai et libellé exact « vérifié (serveur simulé, application assemblée, recette Windows du 2026-11-02, exécution 39000000000) » ;
    - V-3 : la même entrée, **un sous-cas par contrôle**, le reste complet ; chaque sous-cas exige `verificationComplete` faux et le
      libellé « testé sur serveur simulé » : (a) sans `run` ; (b) `run` non numérique (`39000000000a`) ; (c) date mal formée
      (`02/11/2026`) ; (d) date invalide (`2026-02-30`) ; (e) tête non hexadécimale (`zzzzzzz`) ; (f) tête trop courte (`abc12`) ;
      (g) aucun e2e ; (h) e2e de mauvaise forme (`providers`) ; (i) `platform` autre (`linux`, hors du type) ; (j) recette humaine
      incomplète (auteur fait de blancs) sur une entrée qui n'est pas un fichier Office ; (k) entrée sans identifiant
      (`{ status, transport, verification }`) ;
    - V-4 : `file-spreadsheet` (fichier local) et `webdav` (réseau), entrées réelles du catalogue complétées d'un attribut : (a) attribut
      complet sans `humanRecipe` → leurs libellés d'aujourd'hui ; (b) avec `humanRecipe` → exactement « vérifié (tests du dépôt,
      application assemblée, recette Windows du 2026-11-02, exécution 39000000000, recette humaine du 2026-11-05) » et « vérifié (serveur
      simulé, application assemblée, recette Windows du 2026-11-02, exécution 39000000000, recette humaine du 2026-11-05) » ; (c) `basis`
      croisée (« serveur simulé » pour le fichier, « tests du dépôt » pour `webdav`) → libellés d'aujourd'hui ; (d) auteur de la recette
      vide → libellés d'aujourd'hui ; (e) date de la recette invalide → libellés d'aujourd'hui ;
    - V-5 : (a) entrée d'essai « conçue » qui porte `verification` complète, recette comprise → `verificationComplete` faux, « conçu » ;
      (b) **assertion `connectorActivatable` corrigée** (relecture de la finition 3, défaut 1, point 3) : pour une entrée d'essai
      injectée, `connectorActivatable(id)` cherche l'identifiant dans `CONNECTOR_CATALOG` (l. 81-84) et rend faux quel que soit le code ;
      l'assertion porte donc sur une entrée **réelle** du catalogue, `carddav` (« conçue »), chargée avec un attribut complet par
      `vi.resetModules()` et `vi.doMock('../../src/core/connectors/catalog/carddav')`, puis import dynamique du catalogue : témoin
      « l'attribut est bien posé » (`toEqual`), état `designed`, `connectorActivatable('carddav')` faux, libellé « conçu » ;
      `vi.doUnmock` et `vi.resetModules()` ensuite (bloc `finally`), si bien que V-1 et les autres cas lisent le catalogue de la
      version ; (c) aucun libellé ne contient « compte réel », sur le catalogue de la version **et** sur toutes les entrées d'essai de V-2
      à V-5 (reprise 2 : c'est ce qui rend V-5 rouge avec D3 ; la forme précédente ne portait que sur le catalogue, où aucune entrée ne
      porte l'attribut).
  - **Défauts nommés, chacun joué rouge sur son cas** [V, sonde de la reprise 2] : copie `git archive` de `913bed62` sous
    `…/scratchpad/cf1a/sonde-cfv` (retirée ensuite), `node_modules` en dossier de liens vers le dépôt principal sans `.vite` ni
    `.vite-temp`, `TMPDIR` du bloc-notes ; prototype des deux fichiers ci-dessus recopié dans la copie (hors du dépôt) ; pour chaque
    défaut : `npm run typecheck`, puis `connectors-verification.test.ts` et `connectors-policy.test.ts` (rapport JSON), puis
    rétablissement contrôlé octet pour octet (script `…/scratchpad/cf1a/fiche-reprise-2/scripts/defauts_cfv.py` ; sorties
    `…/fiche-reprise-2/defauts/` et `defauts-journal.txt`). Contrôle de types à 0 pour chaque défaut sauf D23.

    | Défaut | Ce qu'il change | Cas rouges constatés (message) |
    |---|---|---|
    | D1 « `run` non contrôlé » | contrôle de `run` retiré | V-3 (a), (b) (« expected true to be false ») |
    | D2 « date non contrôlée » | contrôle de la date retiré | V-3 (c), (d) |
    | D3 « libellé du fournisseur rendu pour un connecteur vérifié » | `PROVIDER_STATUS_LABELS.verified` rendu quand l'attribut est complet | V-2 (« expected 'vérifié sur un compte réel' to be 'vérifié (serveur simulé, application …' »), V-4 (b), V-5 (c) |
    | D4 « fichier Office qualifié sans recette humaine » (`OFFICE_FILE_ENTRIES` ignorée) | exigence de la recette retirée | V-4 (a) |
    | D5 « attribut lu sur une entrée conçue » (état non contrôlé) | contrôle de `status` retiré | V-5 (a) ; V-5 (b) (« expected 'vérifié (serveur simulé, application …' to be 'conçu' ») |
    | D6 « attribut ignoré » (libellé de la tête, comportement qui existe à la tête) | `connectorStatusLabel` d'aujourd'hui | V-2 (« expected 'testé sur serveur simulé' to be 'vérifié (…' »), V-4 (b) |
    | D7 « attribut posé sur une entrée de la version » | `verification` complète, recette comprise, ajoutée à `catalog/webdav.ts` | V-1 (« expected [ 'webdav' ] to deeply equal [] ») |
    | D8 « `LOCAL_TESTED_LABEL` ignoré » | libellé du fournisseur pour un fichier local testé | V-1, V-4 (a), (c), (d), (e) ; aussi `connectors-policy.test.ts` (l. 86) |
    | D9 « `run` contrôlé par sa présence seulement » | tout `run` non vide accepté | V-3 (b) |
    | D10 « date contrôlée par sa forme seulement » | `2026-02-30` accepté | V-3 (d), V-4 (e) |
    | D11 « tête non contrôlée » | contrôle de `head` retiré | V-3 (e), (f) |
    | D12 « longueur de la tête non contrôlée » | `/^[0-9a-f]+$/` | V-3 (f) |
    | D13 « liste d'e2e vide acceptée » | longueur non contrôlée | V-3 (g) |
    | D14 « forme des e2e non contrôlée » | forme `tests/e2e/<nom>.spec.ts` non contrôlée | V-3 (h) |
    | D15 « plateforme non contrôlée » | contrôle de `platform` retiré | V-3 (i) |
    | D16 « base non contrôlée » | `basis` non comparée au transport | V-4 (c) |
    | D17 « auteur de la recette non contrôlé » | auteur vide accepté | V-3 (j), V-4 (d) |
    | D18 « date de la recette non contrôlée » | date de la recette non contrôlée | V-4 (e) |
    | D19 « recette contrôlée pour les seuls fichiers Office » | recette incomplète acceptée hors fichier Office | V-3 (j) |
    | D20 « recette humaine omise du libellé » | complément « , recette humaine du … » retiré | V-4 (b) |
    | D21 « attribut rend activable » | `connectorActivatable` vrai pour une entrée qui porte l'attribut | V-5 (b) (« expected true to be false ») |
    | D22 « identifiant non contrôlé » | entrée sans identifiant qualifiée | V-3 (k) |
    | D23 « présence de l'attribut non contrôlée » | contrôle de présence retiré | contrôle de types rouge (11 erreurs « 'v' is possibly 'undefined' ») ; V-1 et V-5 (c) (« Cannot read properties of undefined (reading 'date') ») |

    **Chaque contrôle a son défaut** : état (D5), présence (D23), identifiant (D22), date (D2, D10), `run` (D1, D9), `head` (D11, D12),
    `e2e` (D13, D14), `platform` (D15), `basis` (D16), recette humaine (D17, D18, D19), fichier Office (D4) ; libellé (D3, D6, D8,
    D20) ; activation (D21) ; catalogue de la version (D7). **Chaque cas a au moins un défaut** : V-1 (D7, D8, D23) ; V-2 (D3, D6) ;
    V-3 (a : D1 ; b : D1, D9 ; c : D2 ; d : D2, D10 ; e : D11 ; f : D11, D12 ; g : D13 ; h : D14 ; i : D15 ; j : D17, D19 ; k : D22) ;
    V-4 (a : D4, D8 ; b : D3, D6, D20 ; c : D8, D16 ; d : D8, D17 ; e : D8, D10, D18) ; V-5 (a : D5 ; b : D5, D21 ; c : D3, D23).
    **Prototype sain** [V] : 21 sur 21, et 34 sur 34 avec `connectors-policy.test.ts`, avant et après les défauts ; `npm run typecheck`
    et `npm run lint:boundaries` à 0 ; neuf fichiers (l'essai nouveau et les rejoués ci-dessous, sauf l'e2e, plus
    `connectors-descriptor-source.test.ts`, qui simule le catalogue) : 142 sur 142. **Essai nouveau sur le catalogue de la tête** (sans
    le prototype) : 15 rouges, 6 verts, faute de `verificationComplete` (« is not a function ») : ce rouge ne compte pas (critère (4),
    §3.5) ; la preuve est le défaut nommé. Prédiction de la finition 3 corrigée : D3 ne rendait pas V-5 rouge (relecture de la finition
    3, défaut 1) ; il le rend maintenant par V-5 (c), constaté.
  - **Rejoués** : `tests/unit/connectors-policy.test.ts` (l. 84 `not.toBe('verified')`, l. 86-87 libellés), `tests/unit/connectors-contract.test.ts`
    (catalogue rangé par outil), `tests/unit/providers-textes.test.ts`, `tests/integration/connectors-webdav.test.ts:94-102`,
    `connectors-caldav.test.ts:70-76`, `connectors-mail.test.ts:94` (libellés du catalogue servi), `tests/unit-web/connectors-source-form.test.ts`
    (entrées typées `ConnectorCatalogEntry`), e2e `providers.spec.ts` ; `npm run typecheck`, `lint:boundaries`, `lint:overlaps`. Dans la
    sonde de la reprise 2, avec le prototype [V] : ces fichiers unitaires et d'intégration verts (142 sur 142 avec l'essai nouveau et
    `connectors-descriptor-source.test.ts`), `typecheck` et `lint:boundaries` à 0 ; e2e `providers.spec.ts` non joué [O].
  - **Pour la coordination** : ligne du journal des contrats (`ConnectorCatalogEntry`, par `ConnectorCatalogDescriptor.verification?`,
    additif ; une version antérieure ignore le champ) ; texte proposé de `docs/exploitation/RECETTE_CONNECTEURS.md` (exécution
    qualifiante, consignation, recette humaine des connecteurs à fichier Office), livré dans l'entrée « Livraisons à intégrer », fichier
    hors de la zone CF ; commentaire de `status.ts` à l'exécution (C-3, annonce P-6 à AP), pas dans cette partie.
  - **Terminé** : chaque défaut nommé, D1 à D23, rejoué par la tranche sur le code construit et rouge sur son cas (D23 : contrôle de
    types et V-1), puis vert ; sorties consignées dans la livraison ; aucun connecteur affiché « vérifié » ; aucun libellé changé à
    l'écran ; contrôles verts, e2e `providers.spec.ts` compris. **Taille** [H] : 0,2 à 0,3 (inchangée : le prototype de la sonde couvre
    l'essentiel du code, 55 lignes ajoutées, et l'essai, 176 lignes et 21 cas).
- **CF-V, exécution (par connecteur)** : recette hébergée Windows (`windows-2022`) qui installe l'application et joue, sur
  l'application installée, l'e2e du connecteur contre son serveur simulé ; consignation (date, exécution, tête, e2e joués) ; attribut
  `verification` écrit dans `catalog/<id>.ts` du connecteur ; recette humaine sur Windows 11 pour `file-spreadsheet` et `webdav` avec un
  classeur XLSX, et pour un connecteur de coédition ; `DELIVERY_PLAN.md:5`, `STATUS.md:86`, `FOURNISSEURS.md:104-105`, commentaire de
  `status.ts` mis à jour par la coordination. **Chaque exécution facturable attend l'accord du propriétaire** (`OPEN_QUESTIONS.md:85`,
  règle déjà décidée) ; regrouper plusieurs connecteurs par exécution. Taille [H] : 0,4 à 0,7 plus la recette. Terminé, par connecteur :
  exécution consignée, recette humaine consignée pour un connecteur à fichier Office, libellé qualifié affiché ; **jamais** « vérifié
  sur un compte réel ».

**CF-G — Droits de la grille côté connecteurs** (finition 3 ; REV-DR-8, REV-DR-9, REV-DR-11, REV-DR-12 (f), REV-IA-5 (b) [D], §1.1 ;
§2.16, §2.18) [P] : **non prête** (contrat de la grille) ; **précondition de CF1b**.
- **But** : appliquer aux connecteurs la ligne « Importer et connecteurs » et la ligne « Régler les connexions », et la règle « rien
  créé dans un domaine qu'on ne voit pas en entier », pour tous les genres (tableur local et WebDAV, agenda ICS entrant, sources). Elle
  ferme le chemin constaté par la relecture 4 (témoins T2 et T3), qui précède CF1a.
- **Fichiers** [P] : `src/backend/modules/connectors/service.ts` (décision de création par domaine : dans `analyseFull`, pour annoncer
  chaque création refusée en erreur de ligne avec le motif de l'import, et dans l'application comme garde ; ligne exigée selon le genre
  pour `create` et `update`, réseau ou fichier) ; `src/core/access/catalog.ts` (fichier partagé, file de la table d'ordre de passage du
  registre, l. 574 : CF-G s'y inscrit à son moment A pour rattacher les méthodes `connectors.*` aux deux lignes, si le contrat de la
  grille ne le fait pas déjà) ; la fonction « domaine vu en entier », écrite une fois pour l'import et les connecteurs **par un seul
  responsable** (proposé, CTRL-5 : UC08, qui construit la grille ; fichier choisi par le contrat de la grille ; §6) : CF-G l'appelle et
  ne l'écrit pas ; essai nouveau `tests/integration/connectors-grille.test.ts` ; `tests/integration/connectors-lecteur-partiel.test.ts`
  adapté (annonce P-6 à UC08, §5 point 56).
- **Essais** [P], chacun avec son défaut nommé :
  - G-1 (tiré du témoin T2 de la relecture 4) : compte qui ne voit qu'un objet du projet, « Modifier » sur la ligne, source d'essai
    injectée par `usage` → l'analyse annonce les créations refusées, l'application ne crée rien, les mises à jour des objets que la
    grille permet au compte de **modifier**, et qu'il voit, sont appliquées ; **sous-cas « vu mais non modifiable »** (reprise 2 ;
    relecture de la finition 3, défaut 2 : « Voir » sur le domaine, ou « Modifier, seulement ce qui le concerne » sur un objet qui ne le
    concerne pas, REV-DR-10, selon la forme du contrat) → mise à jour refusée, motif de l'écriture à la main, rien d'écrit ; défaut
    « règle de création absente » (code d'aujourd'hui) → rouge (trois objets créés) ; défaut « règle par projet entier au lieu de par
    domaine » → rouge sur le cas où le compte voit tout le domaine du type relié sans voir tout le projet (création permise attendue) ;
    défaut « mise à jour jugée sur la seule visibilité » (décision d'écriture du noyau contournée) → rouge sur le sous-cas « vu mais non
    modifiable » ;
  - G-2 (témoin T3) : même chose par un tableur local ; défaut « garde de la seule source » → rouge (deux objets créés) ;
  - G-3 : agenda ICS entrant, même règle ; défaut « garde du seul tableur » → rouge ;
  - G-4 : un Responsable de projet sans « Régler les connexions » crée une connexion WebDAV ou une source → refus ; crée une connexion
    de fichier local → acceptée ; défaut « `create` jugé sans le genre » → rouge ;
  - G-5 : `setSecret`, `setPolicy`, `testRemote`, le réglage des comptes de messagerie (`mailCreate`, `mailArchive`, `mailSetSecret`,
    `mailTest`) et la modification de l'adresse d'une connexion réseau refusés sans la ligne ; analyse, application et exécution permises
    avec « Modifier » sur « Importer et connecteurs » ; un défaut par geste → rouge. Les lectures et gestes d'usage de la messagerie
    (`mailAccounts`, `mailSends`, `mailMessages`, `mailPropose`, `mailPreviewSend`, `mailSend`) suivent le rattachement que le contrat
    retiendra (§5, point 54, [O]) ; G-5 n'en suppose aucun.
- **Registre** (reprise 2 ; CTRL-5) : ligne de fonction proposée `UC39.droits-grille`, responsable CF, et ligne de la fonction commune
  `UC08.domaine-vu-en-entier`, responsable proposé UC08 (§6) : demandes à la coordination, qui inscrit.
- **Dépend de** : contrat de la grille (COORD : `access/catalog.ts`, `presets.ts`, ce qu'est un domaine ; neuf modèles, REV-DR-4) ;
  fonction commune avec l'import par domaine (SEC, SEC-3 et SEC-4 refaites) ; `service.ts` une tranche à la fois (file commune, §3.4).
- **Terminé** : chaque défaut nommé joué et rouge, puis vert ; aucune création par un connecteur dans un domaine non vu en entier ;
  aucune entrée activable ajoutée ; rejeu des essais `connectors-*` et `acces-fuites-*`. **Taille** [H] : 0,6 à 1,0.

**CF-RC — Réglages des connexions une fois pour l'équipe ou PC par PC** (finition 3, reprise 2 ; REV-IA-1 [D] ; §2.11 point 16) [P] :
**non prête** (après CF8, CF-G, le mécanisme commun de réglage d'équipe et la confirmation, par le propriétaire, de la lecture de
REV-IA-1 par la coordination : `PLAN_REPRISE_2026-10-20.md`, §(e), point 2 ; la coordination la tient, ce n'est pas une question de la
session CF).
- **Contenu** : réglage de l'espace d'équipe « réglages des connexions : pour l'équipe ou PC par PC » (geste de « Régler les
  connexions ») ; en mode commun, réglages communs répliqués pour chaque connexion à un serveur ou à un outil (genre, adresse,
  identifiant, descripteur et valeurs, sens, politique), connexion du poste tirée de ce réglage, secret saisi **par l'administrateur**
  dans le coffre de chaque PC (exemple acté de REV-IA-5 (b) : « seul Marc saisit le mot de passe du serveur Nextcloud » ; reprise 2) ; en mode PC par PC, comportement d'aujourd'hui ; une connexion à un fichier du PC reste propre au PC dans les deux modes ; à
  l'écran, « réglé pour l'équipe par … » et la saisie du secret sur chaque PC.
- **Fichiers** [P] : `connectors/{service,index,migrations}.ts` (barrière de version), `contracts/api/connectors.ts` (fichier partagé,
  journal par COORD), écrans de connexion ; `sync/**` selon le mécanisme commun (fichiers partagés avec SD) ; essais à deux postes
  contre un point réel, comme `connectors-equipe-constat.test.ts`.
- **Points ouverts** [O, §5 point 55] : liens d'une connexion commune (communs, rapprochés par l'identifiant distant, ou par poste) ;
  qui applique (tout PC qui a « Modifier » sur « Importer et connecteurs », le point dédoublonnant par CF8) ; passage d'un mode à l'autre
  sans perte des connexions créées PC par PC ; poste resté à une version ancienne ; secret du connecteur de coédition rangé au point par
  la fiche SD non intégrée, contre « coffre de chaque PC » ici (point de coordination, §5 point 55).
- **Registre** (reprise 2 ; CTRL-5) : ligne de fonction proposée `UC39.reglages-equipe`, responsable CF ; le mécanisme commun de réglage
  d'équipe garde son propre responsable, à désigner par la coordination (§6) : demande à la coordination, qui inscrit.
- **Taille** [H] : 1,0 à 1,8.

**CF-XC — Connecteurs à code** (D-CF-10 [D]) : non prête. Conditions : isolement Windows X4 validé (`STATUS.md:85`) ; procédure de
chevauchement au moment A (CH-86 est intégré) ;
la tranche reprendra le profil simulé de CF-X et la règle D-CF-11.

**CF-E1c — Réglage « la colonne des références vient d'un autre outil »** (optionnelle [P]) : champ additif de la connexion de tableur
(contrat de M) ; sous ce réglage, R3 d et R3 h n'exigent pas de choix pour les identifiants de cette colonne. Par défaut (réglage
absent), le comportement de CF-E1a vaut. Ne s'intègre pas avant la mesure du §5, point 16.

### 3.4 Fichiers chauds et ordre exact

Table complétée en v10, mise à jour en v12 : CF-E1a et CF-E0 sont **intégrées** (premières de leurs lignes) ; ajouts de la v12 :
`rest-body.ts`, `connectors-rest-body.test.ts`, `connectors-descriptor.test.ts`, `sync/index.ts` et `types.ts` pour CF-WK
(mineur 6 de la relecture v11), `connectors-verification.test.ts`, témoins « conçu » de CF0 ; `connectors-usage-guard.test.ts` ne porte
plus de cas `carddav` (mineur 3). **v13** : CF0 et CF-E1b **intégrées** ; fichiers nouveaux de CF1a (`descriptors/index.ts`, aides
REST simulées, essai d'écran) ; `catalog.ts` n'est plus touché par CF1b, CF2, CF4 ; `ProvidersPage.tsx` plus par CF-V ; fichiers des
assistants pour CF-IA (O-10) ; fichiers partagés de la ligne CF du registre (l. 87) signalés **« fichier partagé »** : une tranche à la
fois, après vérification du registre de la branche de coordination.

| Fichier | Tranches, dans l'ordre d'intégration |
|---|---|
| `src/core/connectors/spreadsheet.ts` | CF-E1a (**intégrée**) → CF1a → CF-T → CF-W → CF-W2 |
| `src/core/connectors/policy.ts` | CF-E1a (**intégrée**) ; aucune autre tranche |
| `contracts/api/connectors.ts` (**fichier partagé**, registre l. 87 ; journal par COORD) | CF-E1a, CF0 (**intégrées**) → puis une à la fois, dans l'ordre de la file commune (§3.5) : CF-T, CF-S, CF-W, CF-D, CF8, CF-RC (reprise 2), CF-X, CF5, CF5b ; après O-1 : CF4 ; après CF-W : CF-W2 ; CF-IA ne le touche pas (sa tâche est au contrat des assistants). **CF1a n'y touche pas** (v13) ; CF-V non plus (l'attribut passe par `ConnectorCatalogEntry`, ligne de journal seulement) |
| `src/renderer/features/connectors/labels.ts` | CF-E1a (**intégrée**) → CF-W2 (décision `create_at_tool`) ; ensuite seulement une tranche qui ajoute une décision |
| `connectors/service.ts` | CF-E1a, CF0 (**intégrées**) → **CF1a** (construite, à intégrer ; finition 3) → puis une à la fois : CF-T, CF-G, CF-W, CF8, CF-RC, CF5, CF-W2 (finition 3 : CF-G et CF-RC ajoutées ; CF-G avant CF1b) |
| `connectors/usable.ts` | CF0 (**intégrée**) → **CF1a** → CF-W (règle d'origine, v12). CF3, CF3b, CF-F et CF7 **n'y touchent pas** : la règle 1 lit `sources/index.ts` (§2.18) |
| `connectors/sources/index.ts` | CF1a seulement (réunit les cinq modules de source et leurs `capabilities`) |
| `connectors/descriptor-source.ts` | CF1a → CF-S |
| `connectors/descriptors-store.ts` | CF-S → CF-X (issue du rejeu d'écriture par empreinte, v12) ; CF-D, CF-IA l'emploient |
| `connectors/index.ts` | **CF-E1b** (**intégrée**, l. 13 et 26) → puis une à la fois : CF-T, CF-S, **CF-W** (gestionnaire `setDirection`, `stationTables`), CF-D, CF8, **CF-RC** (`stationTables` et réplication des réglages communs ; reprise 2), CF-X, CF5, CF4. CF-W2, CF0, CF1a et CF-G n'y touchent pas |
| `connectors/access.ts` | CF-E1b seulement (**intégrée**) ; une méthode nouvelle dont la règle d'accès porte sur l'identifiant d'une connexion est ajoutée à `CONNECTION_BY_ID` par sa tranche (CF-W : `setDirection` ; CF-T : `rekeyLinks`), l'essai de défense en profondeur le contrôle |
| `connectors/remote.ts` | CF1a (`exchange`, `exchangeTyped`, v12) → CF-R → CF-X (paramètre facultatif de transport simulé injecté dans `exchange`, sans dépendre du port `httpFetch` de CF-R) |
| `connectors/sources/rest.ts` | CF1a → puis une à la fois, dans l'ordre d'arrivée : CF-W, CF5, CF-W2. CF5 n'attend ni CF-C ni CF-W2 |
| `connectors/sources/carddav.ts` | CF1a (refus « non testé ») → **CF3** (lecture, `ETag`, `implemented`) → sous-lot d'écriture CardDAV de CF-W (`writes`) → CF-W2 |
| `connectors/sources/ldap.ts`, `sources/feed.ts`, `sources/git.ts` | CF1a → CF3b ; CF1a → CF-F ; CF1a → CF7 (un fichier par tranche ; `ldap` garde `writes` faux, Q-CF-A) |
| `connectors/mail-service.ts` | une à la fois : CF8, CF5b |
| `connectors/migrations.ts` | CF0 (barrière, **intégrée** : `connectors.0006`) → puis une à la fois : CF-S, CF-W (`connector_remote_writes`, barrière), CF8, **CF-RC** (barrière ; reprise 2), CF5, CF4, CF-W2 (barrière) ; numéros à l'intégration. CF1a et CF-G : aucune migration |
| `tests/unit/migrations-frozen.test.ts` (**fichier partagé**, registre l. 87) | l'intégrateur, une entrée par migration, dans l'ordre de `migrations.ts` ; CF0 a la sienne (l. 237) ; `ap-T0` ensuite ; jamais deux tranches en même temps |
| `access/catalog.ts` (**fichier partagé**, registre l. 87 ; `ap-T0` y ajoute trois lignes, intégrée ; finition 3 : file de la table d'ordre de passage du registre, l. 574 — `ap-T17` (intégrée `bdf95890`) → `sd-T1c` → `uc08-RJ`, puis « à leur tour » `uc08-T1a`, `uc08-T1g-n`, `uc08-T2a`, `ap-T6`, `ap-T9`, `ap-T15`, `ap-T14` —, où chaque tranche CF qui le touche s'inscrit avant de commencer ; contrat de la grille par la coordination) | CF1a et CF-V n'y touchent pas ; CF-G seulement si le contrat de la grille ne rattache pas déjà les méthodes `connectors.*` à leurs lignes ; une à la fois : CF-T, CF-S, CF-W, CF-D, CF8, CF-X, CF5, CF4 ; **T1c de `sync-documents`** y ajoute, selon cette fiche (révision du 2026-10-19), les méthodes `sync.recovery*` : une tranche à la fois entre les deux fiches |
| `src/backend/modules/types.ts` | T6b (`writeForms`, **intégrée**, `d7bd07e2`) → une à la fois : CF-R, CF5, **CF-WK** si K retient le port sur `BackendModule` (v12) |
| `src/main/main.ts`, `src/backend/app/backend-app.ts` | CF-R → CF5 |
| `src/core/connectors/catalog.ts` | CF0 (rangement par outil, **intégrée**) → **CF-V** (partie code, **prête** en finition 3 : attribut `verification`, `verificationComplete`, libellé ; `UC39.libelle-verifie`) ; puis une à la fois, seulement pour un outil sans fichier créé en CF0 : CF-F (`feed`), CF7 (`git`). CF1b, CF2 et CF4 n'y touchent pas : leurs fichiers d'outil existent (v13) |
| `src/core/connectors/catalog/<outil>.ts` | un fichier par outil, chacun par sa tranche : `github.ts` et `gitlab.ts` (CF1b, puis CF2-2) ; `jira.ts`, `trello.ts` (CF2) ; `confluence.ts`, `notion.ts` (CF4) ; `carddav.ts` (CF3) ; `ldap.ts` (CF3b) ; `microsoft-graph.ts`, `google.ts` (CF6) ; attribut `verification` d'un connecteur (CF-V, exécution) |
| `src/core/connectors/descriptors/index.ts` (nouveau, v13) | **CF1a** (liste vide) → CF1b → CF2 (un sous-lot à la fois) → CF6 (Planner) |
| `package.json`, `package-lock.json` | une à la fois : CF3b (client LDAP, serveur LDAP simulé), CF-F (seulement si un composant XML est retenu) ; fichiers communs à tout le dépôt : examen de chevauchement au lancement |
| `tests/unit/connectors-policy.test.ts` | CF-E1a (**intégrée**) ; inchangé ensuite (CF-V le rejoue) |
| `tests/unit/connectors-verification.test.ts` (nouveau, v12) | CF-V seulement |
| `tests/integration/connectors-webdav.test.ts:94-102`, `connectors-caldav.test.ts:70-76`, `tests/e2e/providers.spec.ts:55-57` (témoins « conçu », lignes à `bedbb95e`) | CF0 (réécrits sans entrée nommée, **intégrée**) ; aucune autre tranche (CF1a et CF-R rejouent `connectors-webdav` et `connectors-caldav` sans les modifier) |
| `tests/integration/connectors-portees.test.ts`, `tests/integration/connectors-station.test.ts` (zone CF) | une à la fois : CF-S, **CF-W** (`connector_remote_writes`), CF8, CF-RC (si elle ajoute une table propre au poste ; reprise 2), CF-X, CF4 ; **file du registre** (table d'ordre de passage, l. 580 ; reprise 2 : la finition 3 ne la reprenait pas) : « tranches de CF dans leur ordre ; `ap-T6`, `ap-T15`, `ap-T14` à leur tour, inscrites ici par la coordination à la demande d'AP (O-15) » |
| `tests/integration/connectors-equipe-constat.test.ts` | CF-E0, CF-E1b (**intégrées** ; R4 inversé) → CF8 ; rejoué par T1c de `sync-documents` |
| `tests/integration/connectors-acces-realignement.test.ts` | CF-E1b seulement (**intégrée**) ; rejoué par T1c de `sync-documents` et par CF8 |
| `tests/unit/connectors-lien-orphelin.test.ts`, `tests/integration/connectors-lien-orphelin.test.ts` (dont U7b, l. 313) | CF-E1a (**intégrée**) → (CF1a pour les cas de source ; CF8 si ses attentes changent) |
| `tests/integration/connectors-references-uniques.test.ts` (X7m), `tests/e2e/connectors-rapprochement.spec.ts` | CF-E1a (**intégrée**) ; aucune autre tranche (U7b n'y est pas : mineur 6 de la relecture v11) |
| `tests/e2e/connectors-lignes-signalees.spec.ts`, `tests/unit-web/connectors-lignes-signalees.test.ts` | CF-E0 (**intégrée**) ; CF8 garde la synthèse |
| `tests/integration/connectors-usage-guard.test.ts` | CF0 (**intégrée**) → **CF1a** (motifs exacts des règles 5 et 2, cas R-9 a ; la v13 écrivait « règles 5 et 6 » ; R-9 b est dans `connectors-rest.test.ts`, finition 2) → CF-W (genres `rest`, entrant, `both` pour `rest` ; aucun cas `carddav`, `ldap`, `feed`, `git`) |
| `tests/integration/connectors-usage-guard-{carddav,ldap,feed,git}.test.ts` | CF0 (création, refus) → respectivement CF3, CF3b (inversion de la création ; `both` reste refusé, Q-CF-A), CF-F, CF7 (inversion), un fichier par tranche |
| `tests/integration/connectors-usage-guard-commun.ts` (outils communs) | CF0 (**intégrée**) → CF1a (option `rest` : serveur REST simulé sur demande, `g.rest`, journal vérifié par `expectRefusedEverywhere` ; §3.2, point 12) → CF-W (comme le fichier commun) ; CF3, CF3b, CF-F et CF7 l'emploient sans le modifier |
| `tests/helpers/simulated/rest-server.ts`, `tests/helpers/simulated/rest-profiles/*` (nouveaux, v13 ; dans la zone CF depuis le 2026-10-20, CH-105 ; §5 point 52, fermé) | **CF1a** (serveur et profil générique) → CF1b, CF2, CF6 (un profil par outil, fichier propre) → CF-W (échanges d'écriture), CF5 (OAuth) ; serveur : une tranche à la fois |
| `tests/unit-web/connectors-source-form.test.ts` (nouveau, v13) | **CF1a** seulement ; une tranche de genre (CF3, CF3b, CF-F, CF7) écrit son propre essai d'écran |
| `tests/e2e/connectors-sources.spec.ts` (nouveau, finition 2 : R-12) | **CF1a** (aucun choix de source) → CF1b (choix présent pour le tableur) ; ensuite, seulement une tranche qui change les emplacements du formulaire |
| `tests/integration/connectors-lecteur-partiel.test.ts` | CF-E1a (**intégrée**) → **CF-G** (adapté à la grille, annonce P-6 à UC08 ; §3.3, §5 point 56 ; reprise 2 : la finition 3 écrivait seulement « rejoué par CF-W ») ; rejoué par CF-W |
| `src/core/connectors/descriptor.ts`, `tests/unit/connectors-descriptor.test.ts` | CF1a → CF-W (`write.update`, `semantics`, `merge`, bornes des pointeurs, v12) → CF-X (gel du format v1 ; profil d'écriture) → CF5 (`oauth2` accepté) → CF-W2 (`write.create` accepté ; additif : une version sans CF-W2 refuse ce champ), une à la fois |
| `src/core/connectors/rest-body.ts`, `tests/unit/connectors-rest-body.test.ts` (v12) | CF-W → CF-W2 (corps de création) |
| `src/core/connectors/vcard-patch.ts`, `tests/unit/connectors-vcard-patch.test.ts` | sous-lot d'écriture CardDAV de CF-W seulement |
| `tests/integration/assert-writable-inventory.ts` (fiche `sync-documents`) | T0n → T3 → T8 (`sync-documents`) → CF8 (relevés de `connectors/`), une à la fois ; **file du registre** (l. 579) : `sd-T0n` → `sd-T3` → `sd-T8` → `cf-CF8` → `ap-T9` → `ap-T14` (R-INV) |
| `src/backend/modules/sync/recovery-fields.ts` (zone SD ; reprise 2) | **file du registre** (l. 578) : `sd-T1c` → `ap-T15` → `ap-T14` (R-INV) ; `cf-CF8` s'y inscrit à son moment A, à son rang (champs saisis de `commitWrites` pour le dossier de récupération, §2.11, CF8 point 14) |
| `tests/integration/connectors-sens.test.ts` | CF-W (dont le refus de `both` pour `carddav`) → sous-lot d'écriture CardDAV (inverse ce refus) → sous-lots REST → CF-W2 |
| `SyncPanel.tsx` | CF-E0 (**intégrée**) → puis une à la fois : **CF-T** (l. 277), CF-W, CF8, CF-W2 |
| `ConnectionAccess.tsx` | CF-E0 (**intégrée**) → CF-W (écran du sens) → CF8 |
| `MailPanel.tsx` | CF-E0 (**intégrée**) → puis une à la fois : CF8, CF5b |
| `TeamNotice.tsx`, `team-notice.ts`, `pending-rows.ts` | CF-E0 (**intégrée**) → CF8 (bandeaux rendus faux retirés) |
| `SyncHistory.tsx` | CF-T seulement |
| `ConnectorsPage.tsx`, `ConnectionForm.tsx`, `sources/*Form.tsx` (vides), `panels/PagesPanel.tsx` (vide), `connector-families.ts` | CF0 (création, **intégrée**) ; `ConnectionForm.tsx` : **CF1a** (choix générique des sources, v13), puis aucune tranche de genre ; chaque sous-formulaire par sa tranche (`RestSourceForm.tsx` CF1a, `CarddavForm.tsx` CF3, `LdapForm.tsx` CF3b, `FeedForm.tsx` CF-F, `GitForm.tsx` CF7) ; `PagesPanel.tsx` CF4 ; `sources/registry.ts` (`SourceFormProps.catalog`) et `sources/source-choice.ts` (nouveau, fonctions pures) : **CF1a** seulement (finition 1) |
| `ProvidersPage.tsx` (**fichier partagé**, registre l. 87 et l. 498) | CF0 (**intégrée**) → CF-S → CF-D → CF-X ; CF-V n'y touche plus (v13) ; **file du registre** (table d'ordre de passage, l. 577, 2026-10-20 ; finition 3) : `ap-T4` → `ap-T7` → `cf-CF-S` → `cf-CF-D` → `cf-CF-X` → `ap-T15`, une tranche ne commençant qu'après l'intégration de la précédente ; **partagé avec la fiche `assistants-projet-admin` (T4, T7, T15 ; son point AC-13)** : une tranche à la fois entre les deux fiches, après vérification du registre de la branche de coordination |
| `caldav.ts` | CF3 seulement |
| `sources/RestSourceForm.tsx` | CF0 (vide, **intégrée**) → **CF1a** (rempli : `RestSourceFormView` et `RestSourceForm`) → CF5 (bouton OAuth) |
| `docs/CONTRACTS.md` (journal, COORD) | une écriture par tranche de contrat, dans l'ordre de la ligne `contracts/api/connectors.ts` (CF-E1a : écrit par `4a291a08`) |
| `docs/guide/12-connecteurs-assistants.md` (COORD) | phrases de CF-E1a (**non écrites**, §5 point 14) → tranches suivantes |
| `docs/STATUS.md`, `docs/coordination/ECARTS.md`, registre (COORD) | écrits par la coordination à l'intégration de chaque tranche, une ligne à la fois (§3.5, règle des documents) ; l'écart et la réserve de CF-E0 restent à écrire (§5, point 12) |
| `src/backend/modules/sync/index.ts` | **T1c de `sync-documents`** (prête selon cette fiche, révision du 2026-10-19 ; si elle est lancée) → CF-WK (déclaration du port, v12) → CF8 (option (i)) ; une tranche à la fois |
| autres fichiers de `sync/**`, `src/core/sync/protocol.ts` | `sync-finance-portefeuille` (`5b755ca9`), `realign-magasin-sauvegardes` (`90850a5c`), `realign-copie-chaque-cycle` (`41a6bc9a`) et T1e (`sync/copies.ts`, `53108180`) **intégrés** → CF-WK (`sync/pending-local.ts`, nouveau ; migration de `sync` selon le mécanisme) → CF8 ; tranches de `sync-documents` sur `sync/**` : une à la fois, ordre fixé par la coordination |
| `src/core/providers/ask.ts`, `consent.ts` (fiche `assistants-projet-admin`, créés par T0) | T0 → T11 → T12 → T15 → T18 (AP) ; **CF-IA** après T0, T3, T4 et T6, en série avec elles (AC-14, O-10) |
| `DELIVERY_PLAN.md`, `STATUS.md`, `FOURNISSEURS.md`, `status.ts` (commentaire) | CF-V (COORD) |

Aucune tranche intégrable seule ne rouvre un défaut : CF-E1a, CF-E0, CF0 et CF-E1b sont intégrées (relectures approuvées, §1.11,
§1.12) ; CF1a porte son équivalence du sens et sa règle 6 dans la même tranche, sans entrée activable ; CF-T précède toute source entrante activable (D-CF-12) ;
CF-W ne s'intègre pas sans la comparaison exacte du sens de CF1a ni sans `exchangeTyped`, refuse `both` pour `carddav` jusqu'au sous-lot
CardDAV, n'écrit chez l'outil que par `PATCH`, `PUT` partiel documenté ou lecture-modification-écriture, avec des pointeurs bornés et
seulement pour un descripteur fourni ou rejoué en écriture (v12), et attend CF-WK. `fuites-historique-listes` (`access/service.ts`),
intégré par `e7c7ed4d`, ne touche aucun fichier de cette fiche ; ses essais `acces-fuites-*` sont rejoués par CF-E1b et CF-W.

### 3.5 Tranches prêtes, puis vagues dans l'ordre (refait en v13 ; mis à jour en finition 3)

**Critère** (consigne de la révision v13) : une tranche est **prête** si (1) aucune question ouverte du propriétaire ne la touche ;
(2) ses fichiers sont disjoints des tranches prises au registre par les autres domaines (registre relu sur
`origin/claude/cool-curie-c6snmd` à `bedbb95e` : lignes SD, UC08 et AP, l. 88-90 ; vagues, l. 460-556) et du travail poussé non
intégré (procédure P-8, §1.9) ; (3) elle est intégrable seule sans rouvrir un défaut ; (4) chacun de ses essais nouveaux est rouge à la
tête ou avec un défaut injecté nommé. Tailles en unités, **[H]**. **Application à CF1a** (finition 2, relecture v13 tour 2, défaut 2) :
« rouge à la tête » s'entend d'un comportement qui existe à la tête ; un essai qui échoue au chargement, faute de module, ne compte pas ;
chaque essai de CF1a doit être rouge avec son défaut nommé (§3.2, « Terminé »).

**Règle des documents de la coordination** [P] : `docs/STATUS.md`, `docs/coordination/ECARTS.md`, `docs/CONTRACTS.md`, le guide, les
registres et l'entrée de `tests/unit/migrations-frozen.test.ts` sont écrits par la coordination à l'intégration, une tranche à la fois.
Les tranches livrent le texte proposé (section « Livraisons à intégrer », après le §7).

**Règle « une tranche à la fois »** (registre l. 87) : les fichiers partagés de la ligne CF — `src/core/contracts/api/connectors.ts`
(journal par COORD), `ProvidersPage.tsx` (puis T4, T7, T15 des assistants), `tests/unit/migrations-frozen.test.ts`,
`src/core/access/catalog.ts`, `src/backend/modules/sync/**` (CF8, avec SD) — ne reçoivent qu'une tranche à la fois, après vérification
du registre de la branche de coordination. Dans la zone CF, la file commune (§3.4 : `service.ts`, `index.ts`, `migrations.ts`,
`connectors-portees.test.ts`) suit la même règle.

**Tranches des autres domaines prises au registre à `bedbb95e`** [V, registre l. 507-556 ; aucune branche ni arbre poussé, §1.9] :

| Tranche (domaine) | État | Fichiers (registre) | Recouvrement avec CF1a ou CF-V |
|---|---|---|---|
| `sd-T2c` (SD) | lancée | `documents/{index,one,service}.ts`, `src/renderer/features/documents/**`, essais `documents-sans-borne`, `documents-one-gros` ; finitions `docs/guide/08-documents-modeles.md`, `src/core/formats/pieces.ts`, `docs/formats/MATRICE.md` | aucun |
| `sd-T3a` (SD) | lancée | `access/service.ts`, `sync-server/authority.ts`, `sync/{contents,service}.ts`, essais `sync-depot-ecrivain-limite`, `meetings-attachments`, `sync-fichiers-geres` | aucun |
| `uc08-E2` (UC08) | lancée | `core/{handlers,proposals}.ts`, essais `acces-rattachement-*` | aucun |
| `uc08-ACC-1a` (UC08) | lancée | `src/core/access/designation.ts`, essai `acces-designation` | aucun |
| `ap-T0` (AP) | lancée, non intégrée | `contracts/api/providers.ts`, `src/core/providers/{ask,consent,index}.ts`, `backend/modules/providers/{migrations,index,service,ask-service}.ts`, `contexts/*`, `src/core/access/catalog.ts` (trois lignes), `migrations-frozen.test.ts`, `access-precisions-m.test.ts`, essais `providers-*` | aucun (CF-V ne touche pas `src/core/providers/**` ; CF1a ni `access/catalog.ts` ni `migrations-frozen.test.ts`) |
| `uc08-T8b` (UC08) | lancée | `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts` | aucun |
| `uc08-RO-1` (UC08) | lancée | `src/core/access/partial-write.ts`, essai `acces-lecture-seule-regle` | aucun |
| `sd-T1c`, `uc08-FRR`, `uc08-ACC-1b`, `uc08-E2-b`, `uc08-RJ`, `uc08-RO-2` | en file | `sync/**`, `access/service.ts`, `access/catalog.ts`, `recovery-fields.ts`… | aucun ; `sd-T1c` rejoue les essais de réalignement de CF-E1b (§2.11) |

**Finition 3 : CF1a construite et relue, à intégrer ; prête : CF-V (partie code).** CF1a n'est plus « prête » : elle est construite
(`4cd5738a..ec0ea5d3`), relue (relecture adverse 4 approuvée le 2026-10-23) et inscrite à « Livraisons à intégrer » ; M1 et M2 corrigés
par les finitions (`913bed62`) ; e2e et suite complète avant la livraison. Registre relu à `1e6f63f7` (coordination fusionnée jusqu'à `976bcdce` ; table d'ordre de passage,
l. 560-582). **CF-V (partie code) remplit le critère** :
1. **aucune question ouverte** : Q-CF-B tranchée ; le libellé « vérifié » est à CF (`UC39.libelle-verifie`, registre l. 203 ; issue (a)
   « libellé seul » du point 19 : ligne ajoutée par `c08a1ac9`, retenue de CF-V levée par `e6403753`) ; `TECH.etats-integration` reste
   à AP (l. 227), non touchée ; l'exécution hébergée, hors de
   cette partie, suit la règle déjà décidée (accord du propriétaire pour chaque exécution facturable) [V, registre] ;
2. **fichiers disjoints** : `src/core/connectors/catalog.ts` (zone CF, ligne `UC39.libelle-verifie`) et `tests/unit/connectors-verification.test.ts`
   (nouveau) ; aucun n'est dans une file de la table d'ordre de passage (l. 560-582) ; `ProvidersPage.tsx` n'en est plus (l. 577 :
   « `cf-CF-V` n'y touche plus ») ; ni `src/core/providers/status.ts` (AP), ni `src/core/contracts/api/connectors.ts`, ni un fichier de
   CF1a ; aucune des sept branches de domaine actives (`ap`, `uc08`, `sd`, `sec`, `stu`, `sav`, `pil`) ne touche ces fichiers (P-8,
   « Vérifié en finition 3 ») ; STU, SAV et PIL n'ont pas encore de zone (registre l. 92-94, « fiche seulement ») [V, à `1e6f63f7` ; à `70102898`, non
   fusionnée, leurs zones sont inscrites, « avec CF : aucun » chevauchement, et P-8 de la reprise 2 : aucune de leurs branches ne
   touche ces fichiers] ;
3. **intégrable seule** : aucune entrée ne reçoit l'attribut, aucun libellé ne change à l'écran, `connectorActivatable` est intact et la
   signature de `connectorStatusLabel` reste compatible avec ses appels (§3.3) [V pour les faits du code, P pour la forme] ;
4. **essais capables d'échouer** (reprise 2 ; la finition 3 l'affirmait à tort : V-1 n'avait aucun défaut nommé, D3 ne rendait pas
   V-5 rouge et l'assertion `connectorActivatable` de V-5 ne pouvait pas échouer, relecture de la finition 3, défaut 1) : **chaque cas
   et chaque sous-cas de V-1 à V-5 a au moins un défaut nommé qui le rend rouge**, et chaque contrôle de `verificationComplete` le sien
   (D1 à D23, §3.3, dont D6, comportement qui existe à la tête) ; **vérifié** [V] par la sonde `…/scratchpad/cf1a/sonde-cfv` (copie
   `git archive` de `913bed62`, prototype minimal des deux fichiers hors du dépôt, retirée ensuite) : 23 défauts joués, 23 rouges sur
   les cas prévus, contrôle de types à 0 sauf pour D23 (rouge au contrôle de types, comme voulu), prototype sain vert avant et après ;
   reste à rejouer par la tranche sur son code (critère « Terminé », §3.3).
Détail de construction : §3.3. CF-V peut partir en parallèle de la livraison de CF1a (aucun fichier commun) ; la seconde intégrée
rejoue les essais de l'autre. Les tranches des autres domaines du tableau ci-dessus sont celles de `bedbb95e`. À `1e6f63f7`, les files
de la table d'ordre de passage qui touchent un fichier de cette fiche sont (reprise 2 ; la finition 3 n'en citait qu'une) :
`src/core/access/catalog.ts` (l. 574 ; CF-G si besoin, et les tranches CF du §3.4 qui le touchent, chacune inscrite avant de
commencer ; la branche `sd` le touche pour `sd-T1c`) ; `ProvidersPage.tsx` (l. 577 ; CF-S, CF-D, CF-X) ; `recovery-fields.ts` (l. 578 ;
`cf-CF8`) ; `assert-writable-inventory.ts` (l. 579 ; `cf-CF8`) ; `connectors-portees.test.ts` et `connectors-station.test.ts` (l. 580 ;
tranches de CF dans leur ordre, puis `ap-T6`, `ap-T15`, `ap-T14` à leur tour). **Aucune ne touche un fichier de CF1a ni de CF-V.**
**Vérifié en reprise 2** [V] : P-8 rafraîchie (`git ls-remote origin`, puis têtes avancées copiées dans le dépôt nu
`…/scratchpad/cf1a/p8-reprise`, sans écriture dans le dépôt principal) : depuis la finition 3, `sec` (`fdfc5d35`), `stu` (`81108c67`),
`sav` (`5437881c`) et `pil` (`f2e33d3c`) ont avancé, `ap` (`9969e0f5`), `uc08` (`1dd06a78`) et `sd` (`b258c5e7`) non ; aucune ne touche un
fichier de la zone CF, de CF1a ou de CF-V (`git diff --name-only` depuis la base commune `976bcdce`) ; seule `sd` touche un chemin
cité, `src/core/access/catalog.ts`. Contenu comparé sur les points de la reprise 2 : fiches `sd` (secret de coédition, §5 point 55) et
`uc08` (lignes de la grille, §5 point 54). La coordination est à `70102898`, non fusionnée dans `cf1a-build` : documents seulement (zones
STU, SAV, PIL ; SEC-5 à SEC-7 ; Q-STU-1 à Q-STU-7) ; son registre écrit, pour ces zones, « avec CF : aucun » chevauchement ; les
numéros du registre cités dans cette fiche sont ceux de `1e6f63f7` (à `70102898` : +1 après la l. 114 ; table d'ordre de passage
+20).

| Ordre | Tranche | Fichiers attribués (code et essais) | Question ouverte ? | Intégrable seule | Essai rouge à la tête, et défaut injecté qui doit le faire échouer | Fichier partagé (registre l. 87) | Taille |
|---|---|---|---|---|---|---|---|
| — (construite, à intégrer) | **CF1a** (§3.2) | section « Fichiers attribués » (CF1a) ; liste exacte à la livraison | **aucune** ; Q-CF-F appliquée | oui : aucune entrée activable ; équivalence du sens et règle 6 dans la tranche ; une version CF0 refuse une source rangée par CF1a (règle 1) ; aucun contrat ni migration [V] | chaque essai rouge avec son défaut nommé, **constaté** (tableau du §3.2) ; N3 rouge depuis les finitions (`913bed62`) | **aucun** [V, `git diff --stat 4cd5738a ec0ea5d3`] | 2,9–4,1 |
| 1 | **CF-V, partie code** (§3.3) | `src/core/connectors/catalog.ts` (`ConnectorVerification`, `OFFICE_FILE_ENTRIES`, `verificationComplete`, `connectorStatusLabel`) ; essai `tests/unit/connectors-verification.test.ts` (nouveau) ; texte proposé de `docs/exploitation/RECETTE_CONNECTEURS.md` (hors zone, livré à la coordination) | **aucune** (Q-CF-B tranchée ; point 19 inscrit : `UC39.libelle-verifie` à CF) ; l'exécution hébergée suit la règle décidée | oui : aucune entrée ne reçoit l'attribut, aucun libellé ne change | défauts nommés D1 à D23 (§3.3), au moins un par cas et par sous-cas, et un par contrôle de `verificationComplete` ; **chacun joué rouge** par la sonde de la reprise 2 sur un prototype hors du dépôt ; à rejouer par la tranche | aucun fichier partagé de la ligne CF ; ligne du journal des contrats (`ConnectorCatalogEntry` étend le descripteur) par COORD | 0,2–0,3 |

Disjonction vérifiée [V, registre relu, `git worktree list`, P-8 du §1.9] :
- **entre elles** : aucun fichier commun (relu en finition 3 : CF1a ne touche pas `src/core/connectors/catalog.ts`) ;
- **avec les tranches des autres domaines** (table ci-dessus) : aucun fichier commun ;
- **avec le travail non intégré** : aucune des 14 branches distantes n'ajoute de ligne de `src/**` ; un seul fichier d'essai des
  connecteurs touché hors tête (`tests/e2e/connectors-mail.spec.ts` par `enamel-kepler`), déjà à la tête et absent des deux listes ;
- **couplage d'essais** : CF1a rejoue `connectors-*`, `acces-fuites-*` et `tests/unit-web/connectors-*` ; CF-V rejoue
  `connectors-policy`, `connectors-contract`, `providers-*` et l'e2e `providers.spec.ts` ; la seconde intégrée rejoue les essais de
  l'autre.

**Ensuite : une file commune et des voies parallèles.** Ordre proposé de la file [P, révisable] :

CF1a → CF-T → CF-G → CF-S → CF-W → CF-D → CF8 → CF-RC → CF-X → CF5 → CF5b (finition 3 : CF-G, dès le contrat de la grille, et CF-RC
ajoutées) ; puis, quand leur condition est levée : CF4 (O-1 de la note CF-C), CF6 (CF5 ;
Google après le point 50), CF-W2 (CF-W), CF-IA (CF-D, CF-S, T0, T3, T4 et T6 des assistants).

| Vague | Peuvent partir ensemble | Condition | Fichiers (disjonction) |
|---|---|---|---|
| 1 (prêtes) | CF1a (construite, à intégrer ; file) ; CF-V (partie code, prête) en parallèle | CF1a : M1 et M2 faits (`913bed62`) ; e2e et suite complète par la session, puis intégration par la coordination ; CF-V : aucune | ci-dessus |
| 2 | CF-T (file) ∥ CF-R | après CF1a | CF-R : `types.ts`, `backend-app.ts`, `main.ts`, `remote.ts`, `providers/http.ts` (`providers/**` hors des fichiers d'`ap-T0`) |
| 3 | CF-S (file) ∥ CF3 ∥ CF3b ∥ CF-F ∥ CF7 | après CF-T ; CF-F en parallèle de CF3b seulement sans composant XML (`package.json`) ; CF-F et CF7 l'une après l'autre sur `catalog.ts` ; CF-S seule sur `ProvidersPage.tsx` (fichier partagé) | CF3 : `sources/carddav.ts`, `caldav.ts`, `catalog/carddav.ts`, `CarddavForm.tsx`, `connectors-usage-guard-carddav.test.ts`, essais ; CF3b : `sources/ldap.ts`, `LdapForm.tsx`, `catalog/ldap.ts`, `connectors-usage-guard-ldap.test.ts`, `package.json` ; CF-F : `sources/feed.ts`, `FeedForm.tsx`, `catalog/feed.ts`, `catalog.ts`, `connectors-usage-guard-feed.test.ts` ; CF7 : `sources/git.ts`, `GitForm.tsx`, `catalog/git.ts`, `catalog.ts`, `connectors-usage-guard-git.test.ts` |
| 2 bis | CF-G (file) | après le contrat de la grille (COORD) ; sur `service.ts`, après la tranche précédente de la file ; **avant CF1b** | `service.ts`, `connectors-grille.test.ts`, `connectors-lecteur-partiel.test.ts` ; `access/catalog.ts` si besoin (file du registre, l. 574) |
| 4 | CF1b → CF2 (sous-lots) ; CF4 (file) | après CF-T (CF1b, CF2), après **CF-G** (CF1b, finition 3) et après **O-1** de la note CF-C (CF1b, CF2, CF4) ; CF2-3 après le point 51 | CF1b, CF2 : `descriptors/index.ts` une à la fois, `catalog/<outil>.ts`, profils simulés ; CF4 : file commune et `index.ts` |
| 5 | CF-WK | mécanisme choisi par K (§5, point 40) ; `sync/index.ts` après T1c de `sync-documents` ; `types.ts` jamais en même temps que CF-R ou CF5 | `types.ts`, `sync/index.ts`, `sync/pending-local.ts`, son essai (fichiers partagés `sync/**`, avec SD) |
| 6 | CF-W (file) | après CF-S et CF-WK | — |
| 7 | sous-lots d'écriture : CardDAV ; REST (GitHub, puis Jira) | CardDAV après CF-W et CF3 ; REST après CF-W et le descripteur de lecture de l'outil | `vcard-patch.ts`, `connectors-vcard-patch.test.ts`, `sources/carddav.ts`, `connectors-sens.test.ts` ; descripteur et profil de l'outil |
| 8 | CF-D, CF8, CF-X, CF5, CF5b (file, l'une après l'autre) | CF8 : après T0n et T0r de `sync-documents` ; CF-X : après CF-W (rejeu d'écriture) ; CF5 : après CF-R sur `types.ts` et `main.ts` si CF-R est construite | — |
| 8 bis | CF-RC (file) | après CF8, CF-G, le mécanisme commun de réglage d'équipe (COORD, avec AP et SEC) et la confirmation de la lecture de REV-IA-1 par le propriétaire (tenue par la coordination) | `connectors/{service,index,migrations}.ts`, contrat (journal par COORD), `sync/**` selon le mécanisme (avec SD) |
| 9 | CF6 ; CF-W2 | CF6 après CF5 (Google après le point 50) ; CF-W2 après CF-W | CF6 : `catalog/microsoft-graph.ts`, `catalog/google.ts`, descripteur Planner |
| 10 | CF-IA | après CF-D, CF-S et T0, T3, T4, T6 des assistants (`ap-T0` lancée, non intégrée) | `connectors/assistant-draft.ts`, écran « Ajouter un outil » ; une ligne dans `ask.ts`, `consent.ts` et `providers/contexts/index.ts` (fichiers d'AP, une tranche à la fois) |
| hors file | CF-V, exécution par connecteur | accord du propriétaire pour chaque exécution facturable | `catalog/<id>.ts` (attribut) |

**Pas prêtes** : CF-G (contrat de la grille) ; CF-RC (CF8, CF-G, mécanisme commun ; confirmation, par le propriétaire, de la lecture de
REV-IA-1 par la coordination, `PLAN_REPRISE_2026-10-20.md` §(e) point 2) ; CF-T, CF-R (après CF1a) ; CF-S, CF3, CF3b, CF-F, CF7 (après CF-T) ; CF1b, CF2, CF4 (O-1, plus CF-T pour CF1b et
CF2, et CF-G pour CF1b) ; CF-WK (mécanisme des écritures non captées à choisir par K) ; CF-W et ses sous-lots ; CF8 (T0n, T0r de `sync-documents`) ; CF-D,
CF-X, CF5, CF5b, CF6, CF-W2 (file) ; CF-IA (cadre des assistants) ; CF-XC (X4). Optionnelle : CF-E1c. **Aucune n'attend une réponse du
propriétaire à une question de la session CF** ; CF-RC attend la confirmation ci-dessus, que la coordination tient (reprise 2 ;
relecture de la finition 3, défaut 3).

Conditions hors décision : procédure de chevauchement au lancement de chaque tranche (P-8 refaite à `bedbb95e`, §1.9, puis en
finition 3 sur les branches de domaine ; la section « Fichiers attribués » existe depuis la finition 3, `npm run lint:overlaps` code 0) ;
titres des commits de livraison portant l'identifiant de la tranche (`cf-CF1a`, `cf-CF-V`…, O-20 du registre) ; registre de la branche de coordination
relu avant tout fichier partagé ; ordre avec `sync-documents` sur `sync/index.ts` (CF-WK, CF8), `access/catalog.ts` et
`assert-writable-inventory.ts` (CF8) ; ordre avec `assistants-projet-admin` sur `ProvidersPage.tsx` (CF-S, CF-D, CF-X) et sur `ask.ts`,
`consent.ts` (CF-IA) ; rejeu des essais des tranches intégrées par chaque tranche qui touche leurs fichiers.

## Fichiers attribués

Section lue par `node scripts/controle/check-overlaps.mjs` (procédure de contrôle des chevauchements, moment A, étape 2 ;
`npm run lint:overlaps`, dans `npm run check`). **Renommée en finition 3 (reprise du 2026-10-23)**, à la demande de la coordination
(`c08a1ac9`, `e6403753` ; registre, ligne CF, l. 87, et « Points ouverts de la coordination levés le 2026-10-20 (suite) », l. 626 :
transfert de la zone de M à CF, CH-105). Elle s'appelait « Fichiers des tranches prêtes (v13, finition 2 : CF1a) ». Elle couvre les
fichiers de CF1a (construite, relue, à intégrer), ceux de CF-V partie code (prête, §3.5) et les fichiers que le registre a rattachés à
CF le 2026-10-20 (`UC39.connecteurs`, `TECH.xlsx-ecriture`, `UC39.libelle-verifie`, O-19 (a)). La zone entière de la session CF est
celle du registre (ligne CF) ; les fichiers des autres tranches sont au §3.2, au §3.3 et au §3.4, et entrent ici au moment A de
chacune. `npm run lint:overlaps` avec cette section : code 0, « aucun chevauchement trouvé » (finition 3, `…/scratchpad/cf1a/fiche-reprise-overlaps.txt`).

- **UC** : UC-39
- CF1a, noyau : `src/core/connectors/descriptor.ts`, `src/core/connectors/paging.ts`, `src/core/connectors/rate-limit.ts`,
  `src/core/connectors/descriptors/index.ts`, `src/core/connectors/spreadsheet.ts`
- CF1a, service : `src/backend/modules/connectors/remote.ts`, `src/backend/modules/connectors/usable.ts`,
  `src/backend/modules/connectors/service.ts`, `src/backend/modules/connectors/descriptor-source.ts`,
  `src/backend/modules/connectors/sources/`
- CF1a, écrans : `src/renderer/features/connectors/ConnectionForm.tsx`, `src/renderer/features/connectors/sources/RestSourceForm.tsx`,
  `src/renderer/features/connectors/sources/registry.ts`, `src/renderer/features/connectors/sources/source-choice.ts`
- CF1a, essais : `tests/unit/connectors-descriptor.test.ts`, `tests/unit/connectors-descriptor-source.test.ts`,
  `tests/unit/connectors-paging.test.ts`, `tests/unit/connectors-rate-limit.test.ts`, `tests/integration/connectors-rest.test.ts`,
  `tests/unit-web/connectors-source-form.test.ts`, `tests/e2e/connectors-sources.spec.ts`,
  `tests/integration/connectors-usage-guard.test.ts`, `tests/integration/connectors-usage-guard-commun.ts`
- CF1a, aides d'essai (zone CF, CH-105) : `tests/helpers/simulated/rest-server.ts`, `tests/helpers/simulated/rest-profiles/**`
- Rattachés à CF par le registre (O-19 (a), 2026-10-20) : `tests/unit/xlsx-sheet.test.ts`, `tests/fixtures/connectors/**`
- CF-V, partie code (`UC39.libelle-verifie`) : `src/core/connectors/catalog.ts`, `tests/unit/connectors-verification.test.ts`
- `TECH.xlsx-ecriture` (écriture des cellules d'une feuille XLSX) : `src/core/connectors/xlsx-sheet.ts`

---

## 4. Décisions du propriétaire

**Toutes prises, les 18, 19 et 20 octobre 2026** [D] (`docs/DECISIONS.md`, sections « Arbitrages du propriétaire — 18 octobre 2026
(fiches de conception du 2026-10-17) », « Arbitrages du propriétaire — 19 octobre 2026 (questions nées de la révision des
fiches) », « Arbitrages du propriétaire — sessions de domaine (à partir du 2026-10-20) » (Q-CF-F) et « Revue complète du
propriétaire (2026-10-20) » ; réponses de la revue mot pour mot dans `docs/revue/REVUE_2026-10-20.md`). Les réponses sont citées mot pour mot ci-dessous, avec leur effet sur cette fiche. Les options présentées dans les
versions précédentes ne sont plus reprises : seule la réponse vaut. Les textes antérieurs du propriétaire sont au §1.1.

**18 octobre 2026** :

| Code | Décision du propriétaire, mot pour mot (`docs/DECISIONS.md`) | Effet sur la fiche |
|---|---|---|
| D-CF-1 | A : pour la sortie, un connecteur est « vérifié » après un essai contre un serveur simulé, dans l'application assemblée, avec la recette Windows (le propriétaire assouplit ici, pour les connecteurs, la règle « un test simulé ne suffit pas » de `DELIVERY_PLAN.md`). D-CF-9 est sans objet. | Critère de « vérifié » pour un connecteur ; CF9 supprimée ; CF-V (§2.23) ; recette : Q-CF-B. |
| D-CF-2, D-CF-3 | Livrer d'abord les connecteurs des outils les plus utilisés (choix laissé à la coordination, sur des données d'usage publiques), et permettre d'en ajouter facilement de spécifiques (D-CF-10). | CF-C **intégrée** (`da565878`, choix [C] provisoire jusqu'à O-1) ; CF1b, CF2, CF4 après O-1 ; CF6, CF-W2 et sous-lots REST de CF-W suivent ses choix ; CF7 ne dépend plus d'elle ; ajout facile : CF-S, CF-D, CF-X. |
| D-CF-4 | B : chaque organisation enregistre sa propre application OAuth et saisit son identifiant ; aucun coût pour le propriétaire ; conception compatible avec un identifiant fourni plus tard. | Saisie de l'identifiant par l'organisation (§2.7) ; CF5 au minimum de sortie ; CF5b et CF6 : Q-CF-E. |
| D-CF-5 | Sens choisi par connexion par l'administrateur : lecture seule par défaut pour les tickets et les contacts, deux sens activables ; publication seule vers le wiki. | CF-W, CF-W2 (§2.21) ; CF4 en publication seule ; LDAP : Q-CF-A ; création : Q-CF-D. |
| D-CF-6 | B : avant la sortie, les écritures des connecteurs sont répliquées par le point comme les autres données ; d'ici là, limite affichée et rapprochement sûr (CF-E0, CF-E1a, CF-E1b). | CF8 avant la sortie ; CF-E0, CF-E1a et CF-E1b intégrées. |
| D-CF-7 | CardDAV et LDAP (annuaire d'entreprise, Active Directory) dès la sortie. | CF3 (CardDAV) et CF3b (LDAP, lecture seule par Q-CF-A), dès la sortie. |
| D-CF-8 | B : publication vers le wiki page par page, trace exacte, reprise sans doublon. | CF4 : page par page, trace exacte, reprise sans doublon (§2.9). |
| D-CF-10 | Project OS crée un connecteur à partir du nom de l'outil ou d'un lien : détection automatique sans IA (standards OpenAPI, CardDAV, WebDAV, RSS et catalogue d'outils connus), puis assistant IA facultatif pour un outil inconnu ; l'administrateur valide toujours avant usage. Les connecteurs à code passent par les extensions quand leur isolement Windows (X4) est validé. | CF-S, CF-D, CF-F, CF-IA ; CF-XC non prête (X4) (§2.22) ; présence à la sortie : Q-CF-C. |
| D-CF-11 | A et B : un connecteur apporté par une extension est rejoué contre son profil simulé à l'installation, affiché avec son origine, puis « conçu » jusqu'à un test de connexion réussi et tracé. | CF-X : profil rejoué (écriture comprise, v12), origine affichée, « conçu » jusqu'à l'essai de connexion (§2.12). |
| D-CF-12 | B2, portée S1 : pour les nouvelles sources entrantes, la trace ne garde pas les valeurs reçues et la base des liens les garde en empreinte ; aucune source entrante activable avant cette règle. | CF-T obligatoire avant toute source entrante activable (§2.20). |

**19 octobre 2026** (réponses aux cinq questions de précision de la v11) :

| Code | Décision du propriétaire, mot pour mot (`docs/DECISIONS.md`) | Effet sur la fiche |
|---|---|---|
| Q-CF-A | L'annuaire d'entreprise (LDAP, Active Directory) est en lecture seule en v1. | CF3b en lecture seule ; `ldap` refuse `both` ; aucune tranche d'écriture LDAP ; essai de refus dans `connectors-usage-guard-ldap.test.ts` (§2.10, §2.21, §3.3). |
| Q-CF-B | La recette Windows de D-CF-1 est la recette hébergée (GitHub Actions) ; la recette humaine sur Windows 11 seulement pour un connecteur qui ouvre des fichiers Office. | CF-V n'attend plus de réponse ; exécution qualifiante définie ; recette humaine pour les connecteurs à fichier Office, lus [P] comme `file-spreadsheet` et `webdav` avec un classeur XLSX, et un connecteur de coédition (§2.23). |
| Q-CF-C | (a) : à la sortie, détection et catalogue, fichiers de réglages, extensions et assistant IA facultatif pour créer un connecteur. | CF-S, CF-D, CF-F, CF-X et CF-IA au minimum de sortie (option (a), `DECISIONS_A_PRENDRE.md:853-861`) ; CF-IA lie la sortie au cadre des assistants (§2.22, §7). |
| Q-CF-D | (a) : « deux sens » comprend la création chez l'outil et la mise à jour, avec protection contre les doublons. | CF-W2 au minimum de sortie ; elle n'attend plus que CF-W (CF-C intégrée) ; protection contre les doublons par la séquence de CF-W2 (§2.21). |
| Q-CF-E | (a) : OAuth des outils web, messagerie par OAuth, Microsoft 365 et Google (première ressource par fournisseur) à la sortie. | CF5, CF5b et la première ressource de CF6 par fournisseur au minimum de sortie ; ressources fixées par CF-C (Planner, Google Agenda) (§3.3, §7). |
| Q-PART | (a) : seuls les comptes de portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire un projet ») sont en lecture seule selon D-UC08-2 ; les autres gardent ce que leur rôle permet. *Remplacée par REV-DR-9 (2026-10-20).* | Remplacée par REV-DR-9 (ci-dessous) ; les écritures d'un connecteur restent décidées par le noyau, objet par objet (§2.24). |

**20 octobre 2026** — réponse à la session CF (section « Connecteurs ») :

| Code | Décision du propriétaire, mot pour mot (`docs/DECISIONS.md`) | Effet sur la fiche |
|---|---|---|
| Q-CF-F | Question : suite de CF1a après trois tours de relecture de la fiche (plan d'essais refusé deux fois). Réponse du propriétaire, mot pour mot : « Construire, corriger en route (Recommandé) » — option décrite : « Je construis CF1a et je corrige ces quatre essais et le défaut du quota pendant la construction. La relecture hostile du code vérifie que chaque essai échoue bien quand on injecte son défaut. Rien n'est livré à la coordination sans cette preuve. » | CF1a construite puis relue quatre fois ; chaque essai rouge avec son défaut nommé (§3.2) ; relecture 4 approuvée ; livraison inscrite (« Livraisons à intégrer »). |

**20 octobre 2026** — revue complète du propriétaire, décisions transmises à la session CF (texte complet, lecture de la coordination
et source de chaque colonne : §1.1) :

| Code | Question et réponse du propriétaire, mot pour mot (`docs/revue/REVUE_2026-10-20.md`) | Effet sur la fiche [P pour la mise en œuvre] |
|---|---|---|
| REV-DR-11 | Question : « Importer un fichier et lancer un connecteur : comment la grille le règle-t-elle ? » Réponse : « Ligne à part, règle par domaine (Recommandé) » : ligne « Importer et connecteurs », fermée par défaut sauf Administrateur et Responsable de projet ; ne crée rien dans un domaine qu'on ne voit pas en entier | Remplace UC08-RO-IMPORT et SEC-3 pour les connecteurs. Ligne « Importer et connecteurs » : relier un fichier du PC, analyser, appliquer, lancer (§2.16). Aucune création par un connecteur dans un domaine que le compte ne voit pas en entier, quel que soit le genre de la connexion (tableur, agenda entrant, sources) : **CF-G**, après le contrat de la grille, **précondition de CF1b** (§2.18, §3.1, §3.5). |
| REV-DR-12 (f) | Question : « Abandon des trois modes et de la demande d'accès (a) ; message clair sur le PC d'un collègue (b) ; CDC partiel reporté (c) ; brouillon du compte rendu lisible de qui voit les réunions (d) ; invité réunion par réunion (e) ; connexions = ligne réservée à l'administrateur (f) ; assistant Administration hors grille et rôles en v1 (g) ; pas de droits par champ (h) » Réponse : « Tout acter tel quel (Recommandé) » | Point (f), « connexions = ligne réservée à l'administrateur » : ligne « Régler les connexions » pour toute connexion à un serveur ou à un outil en ligne ; liste du texte acté (point b de REV-IA-5) : adresse, mot de passe, sens, application automatique, messagerie ; la fiche y ajoute [P] le descripteur, OAuth, la validation d'un connecteur et le réglage d'équipe, et lit « messagerie » comme le réglage des comptes de messagerie, pas leur usage (reprise 2 ; §2.16, §2.21, §5 point 54) ; D-CF-5 (« par l'administrateur ») confirmée. |
| REV-IA-1 | Question : « En équipe, Marc règle-t-il l'IA, les connexions et les extensions une fois pour toute l'équipe ou PC par PC ? » Réponse : « laissé le choix » | Selon la lecture de la coordination, **encore à confirmer par le propriétaire** (`PLAN_REPRISE_2026-10-20.md`, §(e), point 2 ; tenue par la coordination) : réglage d'une connexion à un serveur commun à l'équipe ou PC par PC, au choix de l'administrateur ; secrets dans le coffre de chaque PC, saisis par l'administrateur (exemple acté de REV-IA-5 (b)) ; connexion à un fichier du PC propre au PC : **CF-RC**, après CF8, CF-G et cette confirmation (§2.11, point 16 ; §3.1). Divergence avec la fiche SD non intégrée sur le secret du connecteur de coédition : §5, point 55. |
| REV-IA-5 (b) | Question : « Extensions à code désactivées sous Windows et macOS (a) ; fichier du PC = ligne Import, connexion serveur ou assistant = ligne administrateur (b) ; « Utilisation de l'IA » ouverte par défaut à Admin et Responsable (c) ; aucun prix estimé (d) » Réponse : « Tout acter (Recommandé) » | Point (b), « fichier du PC = ligne Import, connexion serveur ou assistant = ligne administrateur » : même partage que REV-DR-12 (f) ; choisir qui fait foi par colonne d'un fichier du PC reste à « Importer et connecteurs » (§2.16, §2.21). |
| REV-EQ-1 | Question : « Contradiction : coédition « Les deux, au choix de l'admin » (19 octobre) contre Q-SD-22 « aucun serveur fourni, seulement un connecteur » (session SD, 20 octobre) » Réponse : « on fourni uniquement le connecteur pas de serveur c'est sa la nouvelle direction » | Aucun serveur de coédition fourni ; connecteur vers le serveur de l'organisation, fonction de SD ; cette fiche ne fournit que le cadre du catalogue (§2.24). |

Le cœur de UC08-RO-IMPORT, SEC-3 (pour les connecteurs), D-UC08-2 et Q-PART est remplacé (§1.1, « Décisions antérieures remplacées
pour les connecteurs »). REV-DR-8 (« Oui, partout »), REV-DR-9 (« La grille fait foi partout ») et REV-DR-10 (« seulement ce qui le
concerne » : faire avancer sans créer ni supprimer) s'appliquent aux connecteurs comme au reste (§1.1, §2.16) : voir est une condition
pour modifier, pas un droit (reprise 2).

Précisions de lecture [P], sans ajouter de règle :

- **D-CF-2 et D-CF-3** ne choisissent pas d'outil : elles délèguent le choix à la coordination, sur des données publiques. Ce choix
  est une tranche (CF-C), marqué [C], réversible ; **intégrée** (`da565878`). Son point O-1 (pages primaires) retient CF1b, CF2 et CF4 ;
  ce n'est pas une décision du propriétaire en attente.
- **D-CF-9** est « sans objet » (D-CF-1 = A) : plus d'essai sur un service réel, plus de conditions à fixer.
- **Q-CF-C, « fichiers de réglages »** : lus comme les descripteurs sans code saisis ou rangés par l'administrateur (CF-S) ; la réponse
  porte la lettre (a) de la question, qui listait CF-S, CF-D, CF-F, CF-X et CF-IA.
- **Q-CF-B, « un connecteur qui ouvre des fichiers Office »** : lu comme un connecteur dont le format d'échange est un fichier Office
  (§2.23) ; si la coordination veut une autre liste, c'est une précision de lecture, pas une nouvelle règle.
- **Règle d'origine de l'écriture REST** (v12, §2.21) : choix de sécurité de la fiche [P], pas une restriction de D-CF-5 : tout
  descripteur peut écrire dès que son écriture est prouvée (fourni avec l'application : essai du dépôt) ou attestée (profil
  d'écriture joint et rejoué, D-CF-11). **Limite écrite en v13** (§2.17, §6) : l'attestation vient de l'auteur du profil ; elle ne
  prouve pas la sémantique de l'outil réel, et un outil ajouté par l'administrateur reste en lecture seule tant qu'il n'a pas rédigé
  de profil.

**Aucune question de la session CF au propriétaire ne reste ouverte pour cette fiche.** Les points qui restent sont de la coordination,
de la technique ou d'autres fiches (§5) ; aucun ne demande un choix du propriétaire à la session CF. Une confirmation du propriétaire,
que la coordination tient, touche CF-RC : celle de la lecture de REV-IA-1 (`PLAN_REPRISE_2026-10-20.md`, §(e), point 2 ; reprise 2). Une exécution hébergée facturable attend son accord
(`OPEN_QUESTIONS.md:85`) : c'est une règle déjà décidée (« chaque exécution facturable attend l'accord du propriétaire »), pas une
question de cette fiche.

---

## 5. Points ouverts de coordination et de technique (pas du propriétaire) [O]

1. Précision de `connectors.analyse` pour une source réseau (IDENTITE ; §2.16).
2. Branches inaccessibles de sept chantiers : P-8 incomplet pour elles (§1.9).
3. `UC_PARTAGE` : UC-39 dans les fiches de M, Q, S **et CF**, sans découpage au registre (`check-overlaps.mjs --chantier CF`,
   v13, « à examiner par la revue ») ; voir le point 52.
4. **Fermé** (mineur 1 de la dernière relecture) : barrière de version de CF0 retenue [P] dans la tranche (§2.19) et construite
   (`connectors.0006_barriere_familles`) ; la coordination peut encore l'écarter à l'intégration (la limite est alors écrite).
5. Méthodes « locales, déclarées » d'autres modules (par exemple un import) : historique perdu de même au
   réalignement [H, non essayé] ; à vérifier par K.
6. Liens orphelins : jamais retirés aujourd'hui (deux liens « A-2 » après Z5) ; sans effet avec CF-E1a. Retrait (au
   réalignement, ou à l'application quand la clé n'est plus dans le fichier) à décider par K et M au moment A de CF8.
7. Atomicité de CF8 à l'origine ; option (i) ou (ii) pour le poste ancien ; références provisoires (§2.11).
8. `UID` obligatoire en CardDAV (RFC 6352) ; `net.fetch` et `redirect: 'manual'` ; `--use-system-ca` (§2.10, §2.13).
9. Registre : `sync-fichiers-hors-portee` (`REGISTRE…:362-369`) et `acces-resume-projet` (`:387-393`) sont intégrés
   (`778db792`, `3c425fce`) mais encore rangés sous « Chantiers de construction lancés », sans la mention ;
   `sync-finance-portefeuille`, `fuites-preparation-divergences`, `fuites-message-fournisseur` et
   `realign-magasin-sauvegardes` la portent (l. 382, 403, 422). La tenue de `types.ts` par le premier
   (`REGISTRE…:366`) n'a plus d'objet. **v11, relu en v12 à `4a291a08`** : la table des chantiers dit encore « actif » pour CH-78
   (l. 562), CH-79 (l. 563), CH-80 (l. 564), CH-81 (l. 565), CH-82 (l. 566), CH-83 (l. 567), CH-86 (l. 570) et CH-87 (l. 571), alors qu'ils sont consignés
   intégrés : `f77c9ecb` (2026-10-11, « CH-78/79/81/82/83 integres »), `22134678` (CH-80 « cloture »), `1ee53e0c` (2026-10-11,
   « CH-86 integre »), `9cf7c8ff` et `b538bc53` (2026-10-12, CH-87), tous ancêtres de `e7c7ed4d`. Zones concernées par cette fiche :
   `src/main/**` (CH-78 ; CF-R, CF5), `src/core/contracts/api/**` (CH-81) et `contracts/api/connectors.ts` (CH-83 ; CF-E1a, CF0 et
   suivantes), `src/backend/modules/sync/**` (CH-80 ; CF-WK, CF8), `src/core/extensions/**` (CH-86 ; CF-X, CF-XC), `types.ts` et
   `backend-app.ts` (CH-87 ; CF-R, CF5). À mettre à jour par COORD avant la procédure de chevauchement des tranches qui touchent ces
   zones (le registre fait foi pour la procédure). **v13 : fait** pour CH-78 à CH-87 et CH-102 au moment A de la seconde vague
   (`583f3d9c`, « statuts … corrigés : intégrés de longue date ») [V] ; `sync-fichiers-hors-portee` et `acces-resume-projet` sont clos
   par `12395101` (« clôtures acces-resume-projet et sync-fichiers-hors-portee ») [V]. **Point fermé.**
10. **Remplacé en v11** : la v10 disait CH-78 et CH-86 « actifs » et en faisait attendre l'examen à CF-R, CF5, CF-X et CF-XC. Ils sont
    intégrés (point 9). Ces tranches n'attendent plus que leurs préalables de fiche et la procédure ordinaire au lancement.
11. **Première synchronisation d'un fichier déjà écrit depuis un autre poste ou un autre espace** (PP6, I7 ; choix de
    M) : la règle de l'import rapproche par référence, puis par titre (`J-connecteurs.md:43-44` ;
    `imports/plan.ts:207-212`), et une ligne à référence inconnue est créée, sa cellule réécrite. C'est montré (objet
    et auteur ; avertissement de R3 f) et appliqué à la confirmation, jamais par politique. Une ligne rapprochée a
    `allowed: []` (`spreadsheet.ts:669`) : la personne ne peut pas écarter un seul rapprochement faux ; elle renonce à
    toute la synchronisation, ou corrige le fichier. Options :
    - (a) proposer « Ne rien faire (signalé à nouveau) » sur une ligne rapprochée ou créée à la première
      synchronisation, défaut inchangé. Après la première application, la ligne suit R3 b ou R3 d. Coût : faible
      (décisions existantes) ;
    - (b) laisser « à revoir » par défaut, à la première synchronisation, un rapprochement par référence dont le titre
      diffère et une référence de forme Project OS inconnue. Pour : ferme PP6. Contre : un fichier exporté puis
      modifié, relié par une connexion nouvelle, demanderait un choix par ligne modifiée ;
    - (c) statu quo, limite écrite.
    Recommandation : (a) au moment A de CF8, avec les références données par le point (v12 : CF-E1a a été intégrée sans (a) ;
    `compareRow`, `spreadsheet.ts:901`, rend encore `allowed: []`, l. 1005) ; (b) seulement si un essai avec les fichiers des premiers utilisateurs le
    justifie. D'ici là : limite écrite, messages (CF-E1a), phrase du bandeau (CF-E0), témoins PP6 et I7, à inverser si
    la règle change.
12. **Documents laissés par CF-E1a et CF-E0** (v12, [V] §1.11 ; **toujours vrai à `bedbb95e`** : « hors mode équipe » absent de
    `docs/STATUS.md` ; aucune ligne d'`ECARTS.md` sur le mode équipe des connecteurs ; la ligne UC-39 cite désormais CF0 et CF-E1b,
    `c48c2955`) : l'écart du mode équipe des connecteurs (CF-E0) et la réserve
    « vérifié (Linux), hors mode équipe » de la ligne UC-39 (`STATUS.md:86`) ne sont pas écrits ; aucun écart n'a été ouvert pour les
    références en double, le rapprochement par référence et les références inconnues écrites ailleurs, **corrigés** par CF-E1a : un
    écart « constaté puis corrigé » suffit à la traçabilité (recommandation [P]). À écrire par COORD avant la tranche suivante qui
    touche UC-39.
13. CF8 : proposer `link` par défaut pour une ligne dont la référence a été donnée par le point et écrite après son
    accord ? Seulement si l'information est rangée (le fichier ne la porte pas, §1.2) ; moment A de CF8.
14. Guide : deux phrases dans `docs/guide/12-connecteurs-assistants.md` (COORD) : « Relier la ligne à cet objet » ; référence écrite
    ailleurs et inconnue ici ; plus la limite des méthodes différentes (X7m cas 1). **v12 : CF-E1a est intégrée et le guide n'en dit
    toujours rien** (`grep` de « Relier la ligne » et de « rapproch » : aucune ligne ; même constat à `bedbb95e`).
15. **Versions différentes sur un même fichier** (§2.15) : note de version à écrire par COORD. Faut-il refuser, en
    équipe, d'appliquer une connexion de tableur quand un poste annonce une version sans CF-E1a ? Il faudrait une
    capacité annoncée (précédents `src/core/sync/protocol.ts:347,364,376`) : à examiner par K et M au moment A de CF8,
    avec l'option (i).
16. **Identifiants d'un outil tiers et méthodes différentes** (R3 d, R3 h, X7m ; §2.11, §2.17) : fréquence à mesurer sur des fichiers réels des premiers utilisateurs (CF-E1a est intégrée sans cette mesure ; elle conditionne CF-E1c). Trois pistes pour la **confirmation** (R3 h ferme déjà la politique), à trancher par M : (a) statu quo, limite écrite ; (b) forme élargie, tout identifiant de la forme lettres-tiret-nombre est « à revoir » (coût : un choix par ligne pour tout fichier d'un outil tiers comme « PROJ-12 ») ; (c) réglage additif de la connexion « la colonne des références vient d'un autre outil » (CF-E1c, contrat de M, tranche à part), sans lequel (b) serait trop coûteux. Recommandation [P] : (a) puis (c) si la mesure le justifie ; (b) seulement avec (c).
17. **Textes à mettre à jour pour D-CF-1** (COORD) : `DELIVERY_PLAN.md:5`, `STATUS.md:86`, `FOURNISSEURS.md:104-105`, commentaire de `status.ts` ; et la mention dans `CLAUDE.md:22`, consigne commune dont la modification revient au propriétaire ou à la coordination (§2.23).
18. **Quelle « recette Windows » pour un connecteur** : **tranchée** (Q-CF-B [D], §4, §2.23). Reste à la coordination : lire dans le journal d'une exécution hébergée si les e2e des connecteurs existants y sont joués sur l'application installée ; regrouper les connecteurs par exécution (chaque exécution facturable attend l'accord du propriétaire, `OPEN_QUESTIONS.md:85`).
19. **Libellé de « vérifié »** — **fermé en finition 3** [V, registre à `1e6f63f7`] : la coordination a inscrit l'issue (a), « libellé
    seul », le 2026-10-20 (`c08a1ac9`, `e6403753`) : ligne `UC39.libelle-verifie` à CF (l. 203 ; fichier `src/core/connectors/catalog.ts`,
    `connectorStatusLabel` et attribut de vérification ; essai nouveau de CF-V) ; `TECH.etats-integration` (`src/core/providers/status.ts`,
    `PROVIDER_STATUSES`) est à **AP** (l. 227 ; réalisée par M, rattachée à AP par O-19 (b), CH-104), et non à M comme l'écrivaient
    l'en-tête et ce point jusqu'à la finition 2 ; le commentaire de `status.ts` est mis à jour par la coordination à l'exécution de CF-V
    (C-3, annonce P-6 à AP). CF-V (partie code) est prête (§3.3, §3.5). Texte de la finition 1, gardé pour la trace : (§2.23 ; finition 1,
    relecture v13 défaut 1) : **responsable : M**, qui tient `TECH.etats-integration`
    (`REGISTRE…:221` à `bedbb95e`, l. 222 à `5500afbd` ; fichier `src/core/providers/status.ts`) [V, registre]. Proposition [P] de cette
    fiche : attribut `verification` sans nouvel état, `PROVIDER_STATUSES` inchangé, libellé calculé dans `catalog.ts`
    (`connectorStatusLabel`, zone CF). **CF-V (partie code) n'est pas prête tant que la coordination n'a pas inscrit au registre l'une
    de ces deux issues** : (a) transfert à la session CF de `TECH.etats-integration`, ou du seul libellé qualifié des connecteurs
    (D-CF-1), la ligne de la fonction mentionnant ce libellé (recommandé [P] : le libellé ne vit que dans `catalog.ts`, et aucun
    lecteur de `PROVIDER_STATUSES` n'est touché) ; (b) choix de la forme par M, consigné. Ce n'est pas une question du propriétaire.
    La v13 écrivait au §3.5 « choix de la session CF » : c'était contraire au registre.
20. **LDAP en écriture** : **tranchée**, lecture seule en v1 (Q-CF-A [D]) ; aucun point ouvert.
21. **Comptes et rôles depuis l'annuaire** : non demandé par D-CF-7, non conçu.
22. **Profil joint obligatoire** (D-CF-11 A, §2.12) : la fiche lit « rejoué contre son profil simulé à l'installation » comme exigeant un profil ; à confirmer au moment A.
23. **Détection** (§2.22) : adresses locales ou privées refusées sauf confirmation explicite ; `PROPFIND` non authentifié réservé aux protocoles DAV ; précision d'accès de `connectors.detect` (lecture qui consomme le réseau, comme point 1).
24. **CF-IA et le cadre des assistants** (demande **O-10** de `assistants-projet-admin`, appliquée en v13 : §2.22, §2.24, §3.1, §3.3) :
    CF-IA ajoute une tâche et un genre à `ask.ts` et `consent.ts`, emploie le stockage des réponses de **T6**, sans second stockage, et
    s'intègre après **T0, T3, T4 et T6** ; la fonction des assistants a un seul responsable (la session AP, registre l. 90). Restent à
    concilier avec AP au moment A de CF-IA [O] : l'assistant qui porte la tâche (administration ou assistant propre, D6) et la ligne de
    `providers/contexts/index.ts`. État à `bedbb95e` : `ap-T0` lancée, non intégrée [V].
25. **Partage d'un descripteur créé dans l'équipe** : non conçu ; un descripteur créé ou rangé est propre au poste (§2.22).
26. **CF-XC** : conditions de la validation de X4 (`STATUS.md:85`, `OPEN_QUESTIONS.md:99`) ; CH-86 est intégré (point 9).
27. **Reprise unique d'une lecture coupée** (`OPEN_QUESTIONS.md:111`) : question du propriétaire toujours ouverte (A, B ou C) ; les sources REST reprendront la règle choisie (§2.6). Elle ne bloque aucune tranche du §3.5.
28. **CF-C** (v12, **remplacé en v13**) : la v12 la disait « refusée au second tour » ; elle a été reprise, approuvée au tour 4 et
    intégrée (`da565878`, §1.12). Reste son point **O-1** : relire les pages primaires (la note n'a pu en ouvrir aucune) avant CF1b, CF2
    et CF4. La note est dans la zone CF (registre l. 87) : la reprise revient à la session CF ou à la coordination, depuis un poste qui
    résout les noms de domaine ; recommandation [P] inchangée : lire les pages primaires plutôt que fonder le choix sur des extraits ;
    ce n'est pas une question au propriétaire. O-2, O-3, O-5 et O-6 de la note ne bloquent aucune tranche avant leur lot.
29. **Dossier de récupération** : T3c de `sync-documents` pas encore intégrée ; repli de CF8 (§2.11, point 12).
30. **Précision d'accès de `connectors.testDescriptor`, de `connectors.rekeyLinks` et du réglage du sens** (IDENTITE) : administration.
31. **CF-W2** (création chez l'outil) : séquence, `findBy`, états d'intention à confirmer par M au moment A ; l'écran de choix par objet ; aucune création par politique. Présence à la sortie : **tranchée** (Q-CF-D (a) [D]).
32. **CF6** : première ressource, type d'objet et voie **fixés par CF-C** [V, §1.12] : Planner (Graph REST) et Google Agenda (CalDAV) ;
    voir le point 50 pour OAuth sur CalDAV. **Point fermé** pour le choix ; O-5 de la note (usage non mesuré) reste écrit.
33. **Réinitialisation de la clé de comparaison** (CF-T) : texte de l'écran, droit (administration) et marqueur `rekeyed` à confirmer au moment A ; le coffre est-il hors des sauvegardes ? [H]
34. **`policyVerdict` et le compte `replacingCreations`** : **fermé** par l'intégration de CF-E1a (`VerdictContext`, `policy.ts:35`, champ interne, aucun champ public).
35. **Note de correction du document de décision** (COORD) : `DECISIONS_A_PRENDRE.md:430` (et `connecteurs-familles.md:1857` du dépôt) disent « CF-E1a v7 ferme les chemins 1 à 3 dans les sondes ». Exact : à méthodes identiques ou à préfixe commun ; ouvert quand la méthode qui lit n'a aucun type du préfixe écrit (X7m cas 1). La décision D-CF-6 = B ne dépend pas de ce fait ; la note sert la traçabilité (§8.5).
36. **Journal `connector_remote_writes` et séquence de N écritures** (CF-W, §2.21) : forme de la table, états, reprise à
    l'ouverture et message d'un succès partiel à confirmer par M au moment A. L'absence de compensation est un choix [P] de la
    fiche, écrit avec ses raisons ; aucune décision du propriétaire n'est requise, car aucune écriture vers un outil n'a lieu sans
    confirmation et la trace dit exactement ce qui est écrit.
37. **Compte interne `writes` de `policyVerdict`** (CF-E1a, §2.11 g) : **fermé** par l'intégration (`policy.ts:91-97`).
38. **Modules de source et `capabilities`** (CF1a, §2.18 règle 1) : la règle 1 lit les modules ; alternative : liste écrite dans
    `usable.ts`, qui rend CF3, CF3b, CF-F et CF7 non disjointes. **v13** : la session CF est responsable de la zone (registre l. 87) ;
    le choix est retenu [P] dans CF1a et confirmé par la relecture de la tranche (pas de préalable).
39. **`ProvidersPage.tsx`** partagé avec la fiche `assistants-projet-admin` : **examen consigné** au registre (`REGISTRE…:498` : « le
    fichier est à `cf-CF0`, puis T4, T7 et T15 des assistants, une tranche à la fois ») [V] ; fichier partagé de la ligne CF (l. 87).
    Pour CF-S, CF-D et CF-X : une tranche à la fois, registre relu au lancement. CF-V ne le touche plus (v13). **Point fermé pour CF0.**
40. **Port CF-WK** (v11, élargi en v12 ; §2.21 « Équipe », §3.3) : faits [V] : six états de `sync_ops` (`sync/index.ts:56`) ; une
    opération non captée (`declared`) est gardée en `local` sans nommer ses objets (`journal.ts:36`, `:46-53`) ; précédent de port
    fourni par `sync` : `stationCopies?` (`types.ts:479`, `:772`). À choisir par K : (a) ranger, pour chaque opération non captée,
    les objets et champs que la session notifie pendant l'appel (une table propre au poste, migration de `sync`) ; (b) comparer, par
    champ, la valeur de l'objet à la dernière valeur reçue du point (aucune table, mais une lecture des opérations reçues par objet) ;
    (c) exclure tout objet d'un projet où une opération non captée a écrit depuis la dernière synchronisation (simple, plus large :
    bloque des objets non touchés). Recommandation [P] : (a), précis par champ et lisible par le dossier de récupération ; (c)
    seulement comme repli provisoire, limite écrite. Forme recommandée : le port sur `BackendModule`, comme `stationCopies`. Aucun
    changement du protocole. Tant que ce choix manque, CF-WK et CF-W ne sont pas prêtes.
41. **Colonnes écrivables de CardDAV** (v11, §2.21) : liste v1 (sept colonnes) à confirmer par M au moment A du sous-lot ; le
    « Téléphone » (cellule avec types) et « Organisation » (composantes réunies) pourront s'ajouter par une lecture de cellule dédiée.
42. **Sémantique partielle des outils REST** (v11, §2.21) : pour chaque outil retenu par CF-C, la documentation qui dit que les champs
    absents du corps ne changent pas est citée dans `semanticsDoc` et relue au lot ; un outil sans telle garantie reste en lecture
    seule. Un corps complet relu (lecture-modification-écriture JSON) n'est pas conçu.
43. **Règle R9 des messages** (v11, §2.11) : **intégrée** avec CF-E1a (essai `connectors-lecteur-partiel.test.ts`) ; la même règle vaut pour
    toute tranche qui ajoute un message à une vue filtrée par `filterConnectorRows` (CF-W). Alternative écartée : élargir `neutralMessages` aux numéros de ligne
    (`access/service.ts`, COORD) ; elle ne règle pas les messages des lignes gardées, et elle ferait de CF-E1a une tranche sur
    `access/service.ts`.
44. **Classes R-ECR-7b de `commitWrites`** (v11, CF8 point 14) : proposées [P] (γ pour accès perdu ou projet non écrivable ; β ou γ
    pour une révision dépassée) ; à confirmer par K et M au moment A de CF8, avec le mécanisme commun de T0r.
45. **Bornes des pointeurs d'écriture** (v12, §2.21) : grammaire des jetons (`^[A-Za-z_][A-Za-z0-9_.:-]{0,63}$`), profondeur 4 et valeurs
    de `merge` à confirmer par M au moment A de CF-W ; un outil dont les champs ont des noms numériques resterait non écrivable (limite).
46. **`exchangeTyped`** (v12, §2.6) : nom, forme et classement `sent` des codes d'erreur ; `send` et ses textes ne changent pas pour
    WebDAV et CalDAV. **v13** : retenus [P] dans CF1a (§3.2, essai R-7), confirmés par la relecture de la tranche.
47. **Profil d'écriture** (v12, §2.12) : format des échanges d'écriture du profil `project-os/connector-profile` v1, à figer avec le
    format du descripteur dans CF-X.
48. **Sélection du courriel CardDAV** (v12, §2.21) : copie de la règle de `vcardContact` dans `vcard-patch.ts`, gardée par l'essai
    différentiel ; si R (responsable de `vcard.ts`) propose d'exporter la sélection, la copie est remplacée par l'import.
49. **Témoins « conçu » sans entrée nommée** (v12, CF0) : **fermé** ; construits, relus et intégrés avec CF0 (`5b6cd1a6` ; témoins de
    `connectors-webdav.test.ts:94-102`, `connectors-caldav.test.ts:70-76`, `providers.spec.ts:55-57` ; rouges contre une entrée non
    activable libellée « testé ») [V].
50. **OAuth sur CalDAV pour Google Agenda** (v13 ; CF-C, §6 de la note) : CF-C retient Google Agenda par CalDAV ; le service CalDAV de
    Google exige OAuth 2.0 ; le §2.7 refuse `oauth2` pour CalDAV. Options [P] : (a) CF6 admet `oauth2` pour `caldav` sur la seule entrée
    `google`, avec un essai qui le refuse partout ailleurs (recommandé : réutilise `caldav.ts`, comme la note le voulait) ; (b) Google
    Agenda par son API REST et un descripteur (plus de code, moteur commun) ; (c) changer la première ressource de Google (retour à la
    note CF-C). Choix technique de la session CF au moment A de CF6 ; la compatibilité de `caldav.ts` avec le service de Google reste
    [H] (note CF-C, §6). Pas une question du propriétaire.
51. **Forme d'en-tête de Trello** (v13 ; réserve 1 du §11 de la note CF-C) : Trello accepte la clé et le jeton en paramètres ou en
    en-tête `Authorization: OAuth oauth_consumer_key="…", oauth_token="…"` ; le descripteur v1 n'admet que `bearer`, `basic` et `oauth2`,
    et ses en-têtes fixes ne sont « jamais Authorization » ; un secret en paramètre d'adresse est écarté (§2.16). À trancher par la
    session CF avant CF2-3 : un genre d'authentification `trello-key-token` du descripteur (deux secrets au coffre), ou Trello par OAuth
    (CF5). Trello est dernier (CF2-3) : rien ne l'attend.
52. **Registre : la zone CF face aux lignes de M** — **fermé** (coordination, 2026-10-20, `c08a1ac9` et `e6403753` ; registre l. 87,
    l. 626-635, CH-105) : `UC39.connecteurs`, `UC39.agenda-entrant` et `TECH.xlsx-ecriture` rattachées à CF ; `tests/unit/xlsx-sheet.test.ts`
    et `tests/fixtures/connectors/**` à CF (O-19 (a)) ; aides REST de CF1a dans la zone CF, exclues de la puce `tests/helpers/simulated/**`
    de M (CH-105, « accepté ») ; section renommée « Fichiers attribués » en finition 3, fichiers ajoutés, `npm run lint:overlaps` code 0
    [V]. Texte de la v13, gardé pour la trace : (v13, [V] `check-overlaps.mjs --chantier CF --base HEAD`, code 2, sortie sous
    `…/scratchpad/v13/check-overlaps-CF-v13.txt`, et `check-overlaps.mjs --statique`, code 1, sortie `lint-overlaps-avec.txt`) : avec
    la liste des fichiers des tranches prêtes placée sous le titre « Fichiers attribués », l'outil relève **13
    attributions doubles nouvelles** (chemins de `src/core/connectors/**`, `src/backend/modules/connectors/**`,
    `src/renderer/features/connectors/**` attribués à M et à CF) et **8 connues** (CH-58 : `tests/unit/connectors*.test.ts`,
    `tests/integration/connectors*.test.ts`, `tests/helpers/simulated/**` à M), plus `UC_PARTAGE` (point 3). La ligne CF (l. 87) donne la
    zone à la session CF, mais les lignes de responsabilité `UC39.connecteurs` (l. 198) et `UC39.agenda-entrant` (l. 107) et la fiche de
    M la gardent à M ; `tests/helpers/simulated/**` n'est pas dans la zone CF écrite. À faire par la coordination avant de lancer CF1a
    (moment A, CTRL-5 « chaque fonction a un seul responsable ») : transférer à CF les lignes `UC39.*` et la zone de M sur les
    connecteurs (comme « K repris par COORD »), et ajouter à la zone CF `tests/helpers/simulated/rest-server.ts` et
    `tests/helpers/simulated/rest-profiles/**` (fichiers nouveaux de CF1a). Ce n'est pas un chevauchement de travail : M n'a aucun
    commit non intégré (note de l'outil : « 0 commit(s) non intégré(s) »). Tant que ce transfert n'est pas fait, la liste garde un autre
    titre, pour que `npm run lint:overlaps` (dans `npm run check`) reste vert. **Finition 1** : ce transfert ne nomme pas
    `TECH.etats-integration` ; pour que CF-V (partie code) devienne prête, il doit la nommer aussi, ou au moins le libellé qualifié des
    connecteurs (point 19).
53. **Zones des sessions AP et SEC** (v13, registre à `5500afbd`, l. 90-91) : la zone d'AP comprend `src/core/providers/**`,
    `src/backend/modules/providers/**` et `src/renderer/features/providers/**` (sauf `connector-families.ts`) ; celle de SEC
    `src/core/extensions/**` et `src/backend/modules/extensions/**`. Fichiers de tranches futures de cette fiche qui y tombent :
    `src/backend/modules/providers/http.ts` (CF-R), `src/core/providers/secret-binding.ts` (CF5), le commentaire de
    `src/core/providers/status.ts` (CF-V, exécution, COORD), `ProvidersPage.tsx` (CF-S, CF-D, CF-X, déjà partagé), `manifest.ts`,
    `contracts/api/extensions.ts` et les fichiers d'extensions de CF-X (N, puis SEC). Aucune tranche prête n'en touche. À régler au
    moment A de chacune : demande à la session propriétaire du fichier (procédure P-9), ou fichier partagé une tranche à la fois.
    Finition 3 : la session SEC a aussi `src/core/extensions/**` (registre l. 91) : à concilier au moment A de CF-X (message de la
    coordination, `REPRISE.md` §6).
54. **Grille et connecteurs** (finition 3 ; REV-DR-11, REV-DR-12 (f), REV-IA-5 (b) ; tranche CF-G, §3.3) : CF-G attend le contrat de la
    grille (coordination : format des lignes et des cases, ce qu'est un « domaine » — un type d'objet ou un regroupement de types —,
    rattachement des méthodes `connectors.*` aux lignes). Choix réversibles proposés [P] au contrat : `connectors.analyse` = « Voir »
    sur « Importer et connecteurs » (point 1 : elle consomme le quota d'une source) ; `testRemote` = « Régler les connexions » ;
    `create` et `update` jugés selon le genre (réseau ou fichier). La règle « domaine vu en entier » est écrite une fois pour l'import
    (SEC) et les connecteurs (CF-G). Précondition de CF1b. Pas une question du propriétaire : REV-DR-11 et REV-IA-5 (b) ont tranché.
    **Reprise 2** (relecture de la finition 3, défauts 4 et 7, information I3 ; P-8 du contenu des fiches `uc08` et `sd`) :
    - **Messagerie** [O] : la fiche range sous « Régler les connexions » le seul réglage des comptes (`mailCreate`, `mailArchive`,
      `mailSetSecret`, `mailTest`). Le rattachement des lectures (`mailAccounts`, `mailSends`, en lecture aujourd'hui) et des gestes
      d'usage (`mailMessages`, `mailPropose`, `mailPreviewSend`, `mailSend`, en administration aujourd'hui, choix M-10 de la coordination)
      est à fixer par le contrat de la grille ; leur nature d'aujourd'hui reste inchangée d'ici là. L'acceptation d'une proposition née
      d'un message suit REV-RE-1.
    - **Lectures** : `connectors.list`, `get`, `inspect`, `analyse`, `syncs`, `getSync`, `catalog` sont ouvertes aujourd'hui à
      l'Observateur, au Contributeur et au Valideur (`presets.ts`) ; sous la grille, elles suivront la ligne où le contrat les range.
    - **Divergences avec la fiche UC08 v18** (branche non intégrée `uc08` à `1dd06a78`, « à relire », §2.2.1, proposition au contrat
      de la grille) [V, lecture] : elle range `connectors.create`, `update`, `archive`, `setSecret`, `clearSecret`, `setPolicy` et
      **tout `mail*`** sous la ligne d'espace « Connexions et réglages », quel que soit le genre de la connexion ; elle range `testRemote`
      sous « Modifier » d'« Importer et connecteurs ». Cette fiche, elle, range `create` et `update` d'une connexion **de fichier** sous
      « Importer et connecteurs » (point b de REV-IA-5 : « Relier un projet à un fichier de son PC (tableur, agenda) relève de la ligne
      « Importer et connecteurs » » ; exemple acté : « Léa relie Travaux à son tableau de suivi »), `testRemote` sous « Régler les
      connexions » [P], et seulement le réglage des comptes de messagerie sous la ligne réservée [P]. Elles concordent pour l'analyse
      (« Voir » sur « Importer et connecteurs ») et pour l'application et l'exécution (« Modifier »). Au contrat de la grille de
      trancher ; la session CF ne modifie pas la fiche UC08.
    - **Fonction commune « domaine vu en entier »** (CTRL-5 : un seul responsable par fonction) : responsable unique proposé **UC08**. Raisons
      [P] : elle se calcule sur les lignes de la grille (`src/core/access/domains.ts`, proposé par la fiche UC08 v18 au contrat) ; la
      fiche UC08 v18 prévoit déjà un prédicat partagé voisin, « lit chaque élément » (son §3.2 et son point C-32) ; `partial-write.ts`
      (`uc08-RO-1`), règle pure du compte partiel, est déjà à UC08. La fiche UC08 v18 range l'**application** de la règle chez « SEC,
      CF » (§2.2.2 et ligne `import`) : c'est compatible, chacun l'appelant dans son service (`imports/service.ts` pour SEC-3r,
      `connectors/service.ts` pour CF-G), sans la récrire. Si la coordination préfère SEC (premier appelant, SEC-3r), CF l'appelle de
      même. **Choix et inscription par la coordination** ; la session CF n'écrit pas le registre (lignes proposées au §6).
55. **Réglages d'équipe des connexions** (finition 3 ; REV-IA-1 ; tranche CF-RC, §2.11 point 16, §3.3) : mécanisme commun de « réglage
    d'équipe » pour l'IA (AP), les connexions (CF) et les extensions (SEC), à proposer par la coordination ; réplication (SD) ; après CF8.
    Questions techniques du moment A : liens d'une connexion commune (communs ou par poste), qui applique, passage d'un mode à l'autre
    sans perte, poste ancien ; comptes de messagerie (déjà du projet, mot de passe par poste) alignés sur le choix de l'administrateur.
    **Reprise 2** (relecture de la finition 3, défaut 3) :
    - **Lecture de REV-IA-1 encore à confirmer par le propriétaire** : `PLAN_REPRISE_2026-10-20.md`, §(e), point 2 ; `eb3b7ab0` (« plan
      de reprise validé ») ne mentionne pas cette confirmation, et aucune trace n'en est trouvée (`git grep` à `913bed62`, puis sur la
      coordination à `70102898`, non fusionnée dans `cf1a-build`). CF-RC en dépend ; la coordination tient la confirmation ; ce n'est pas
      une question de la session CF.
    - **Qui saisit le secret** : l'administrateur, selon l'exemple acté de REV-IA-5 (b) (« seul Marc saisit le mot de passe du serveur
      Nextcloud ») et le rangement de `setSecret` sous « Régler les connexions ». La saisie « par la personne si Marc la lui confie » vient
      du texte de l'option 1 de la question 1 de la préparation du domaine F ; ni la réponse ni la lecture ne la reprennent : non
      retenue [O]. L'ouvrir serait une question au propriétaire, que la session CF ne pose pas.
    - **Divergence avec la fiche SD non intégrée** (branche `sd` à `b258c5e7`, `sync-documents` v18.1, l. 4696-4697, connecteur de
      coédition) : « le secret est au point (l'intégrateur signe), et l'adresse est remise aux postes par le point ; le choix « PC par
      PC » de REV-IA-1 ne s'applique pas au secret ». Cette fiche lit REV-IA-1 comme « secret dans le coffre de chaque PC ». **Point de
      coordination** : où est rangé le secret d'un connecteur de coédition (point ou coffre de chaque PC), et si la règle de CF-RC vaut
      pour lui ; à trancher par la coordination avec SD avant `sd-T13` et CF-RC (ou à poser au propriétaire par la coordination, si
      elle y voit un choix métier). La P-8 de la finition 3 n'avait comparé que des chemins ; celle de la reprise 2 compare aussi le
      contenu des fiches `sd` et `uc08` sur ces points (pas celui des autres branches) [O].
56. **Essai du lecteur partiel et `uc08-RO-2`** (finition 3) : `tests/integration/connectors-lecteur-partiel.test.ts` (zone CF), que
    `uc08-RO-2` devait faire passer au rouge (registre, « Demandes C-3 et C-21 », point ouvert de la coordination) ; REV-DR-9 remplace
    la lecture seule à part : à la coordination et à UC08 de dire si `uc08-RO-2` est retirée ou réécrite pour la grille ; l'essai est
    adapté ensuite par CF-G ou par la tranche de la grille, avec annonce P-6.
57. **Méthode des essais des sessions** (finition 3 ; relecture 4, information I2) : un Vitest lancé dans l'arbre `wt-cf1a`, dont
    `node_modules` est un lien vers le dépôt principal, a écrit dans `node_modules/.vite/` du dépôt principal (fichier non suivi,
    `git status` vide), et le dossier de liens de la relecture 4 laissait passer `.vite-temp/`. Règle pour la suite : jouer les essais
    dans une copie dont `node_modules` est un dossier de liens qui exclut `.vite` et `.vite-temp`, jamais dans un arbre qui lie
    `node_modules` entier.

---

## 6. Risques et registre

**Registre (moment A)**, lignes de responsabilité proposées (v13 : responsable **CF**, la session de domaine, à la place de M, point 52
du §5 ; sont à inscrire **intégrées** `UC39.references-uniques` et `UC39.equipe-affichage` (CF-E1a, CF-E0), `UC39.regle-usage` (CF0),
`UC39.acces-connexion-realignement` (CF-E1b) et `UC39.choix-outils` (CF-C) — le registre n'a pour elles que la liste des vagues,
`REGISTRE…:460-506` ; les autres `prévu`) ; la v12 les écrivait au nom de M :
`UC39.references-uniques` (M ; remplace `UC39.lien-orphelin` ; couvre aussi le rapprochement par référence, les références inconnues
écrites ailleurs et la décision `link`), `UC39.equipe-affichage` (M), `UC39.acces-connexion-realignement` (M), `UC39.regle-usage` (M), `UC39.source-rest` (M), `UC39.magasin-descripteurs` (M), `UC39.deux-sens` (M, CF-W et CF-W2), `UC39.creation-connecteur` (M, détection et assistant), `UC39.ldap` (M), `UC39.flux` (M), `UC39.choix-outils` (COORD),
`UC39.descripteur-<id>` (M), `UC39.carddav` (M), `UC39.publication-pages` (M), `UC39.descripteur-extension` (M et N),
`UC39.oauth` (M), `UC39.ecritures-equipe` (M, K), `UC39.valeurs-recues` (M), `TECH.reseau-entreprise` (COORD, M),
`TECH.port-navigateur` (COORD), `IF.precisions-acces-connecteurs` (IDENTITE), `UC39.verifie-windows` (COORD ; remplace `UC39.essais-services-reels`), `TECH.operations-locales-en-attente` (K, CF-WK, v11).

**Lignes de fonction proposées par la reprise 2** (relecture de la finition 3, défaut 7 ; CTRL-5 : un seul responsable par fonction) :
**demandes à la coordination**, qui choisit, relit et inscrit ; la session CF n'écrit pas le registre. Colonnes du registre : ID, UC,
fonction, responsable, branche, état, fichiers, notes.

| ID proposé | UC | Fonction | Responsable proposé | Branche | État | Fichiers | Notes |
|---|---|---|---|---|---|---|---|
| `UC08.domaine-vu-en-entier` | UC-08, UC-06, UC-39 | Prédicat « le compte voit en entier ce domaine (ligne d'éléments) de ce projet », écrit une fois, appelé par l'import (SEC-3r) et par les connecteurs (CF-G) pour refuser toute création dans un domaine non vu en entier (REV-DR-11) | UC08 (proposé ; variante : SEC) | `claude/chantier-uc08-visibilite` | prévu | `src/core/access/<fichier fixé par le contrat de la grille>` et son essai unitaire | après le contrat de la grille (COORD) ; voisin du prédicat « lit chaque élément » de la fiche UC08 v18 (C-32) ; SEC et CF l'appellent sans le récrire |
| `UC39.droits-grille` | UC-39 | Droits de la grille côté connecteurs : « Importer et connecteurs » et « Régler les connexions » appliquées aux méthodes `connectors.*` selon le genre de la connexion ; aucune création par un connecteur dans un domaine non vu en entier (appel de `UC08.domaine-vu-en-entier`) ; mises à jour seulement sur ce que la grille permet de modifier | CF | `claude/chantier-cf-connecteurs` | prévu | `src/backend/modules/connectors/service.ts`, `tests/integration/connectors-grille.test.ts` (nouveau), `tests/integration/connectors-lecteur-partiel.test.ts` ; `src/core/access/catalog.ts` seulement si le contrat ne rattache pas déjà les méthodes (file l. 574) | tranche CF-G (§3.3) ; précondition de CF1b ; annonce P-6 à UC08 pour l'essai du lecteur partiel |
| `UC39.reglages-equipe` | UC-39, UC-42 | Réglages des connexions à un serveur une fois pour l'équipe ou PC par PC, au choix de l'administrateur ; secret dans le coffre de chaque PC, saisi par l'administrateur ; connexion à un fichier du PC propre au PC | CF | `claude/chantier-cf-connecteurs` | prévu | `src/backend/modules/connectors/{service,index,migrations}.ts`, `src/core/contracts/api/connectors.ts` (fichier partagé, journal COORD), écrans des connexions ; `sync/**` selon le mécanisme commun (zone SD) | tranche CF-RC (§3.3) ; après CF8, CF-G, le mécanisme commun et la confirmation de la lecture de REV-IA-1 par le propriétaire ; divergence avec SD sur le secret de coédition (§5, point 55) |

Le **mécanisme commun de réglage d'équipe** (IA, connexions, extensions ; REV-IA-1) est une fonction distincte, sans responsable inscrit :
à désigner par la coordination (proposition [P] : COORD pour le contrat, comme `TECH.capture-operations`), avant CF-RC et les tranches
d'AP et de SEC qui l'emploient.

| Risque | Effet | Parade |
|---|---|---|
| Rapprochement par référence d'un autre objet (fichier partagé entre postes ou entre espaces) | objet d'autrui réécrit par défaut, même par politique | CF-E1a R3 b et R3 c ; essais P6, Q7, E6 |
| Référence inconnue écrite ailleurs (nouveau en v7) | création par défaut et par politique, cellule réécrite ; l'autre côté réécrit son objet par lien ; doublons ; créations répétées entre deux types | CF-E1a R3 d (préfixes de tous les types) et filet de R3 c ; essais U7, EU7, X7 rouges à la tête et avec `e1a6` |
| Rapprochement ou création à la première synchronisation d'un fichier écrit ailleurs | objet d'autrui réécrit, ou cellule réécrite, à la confirmation ; aucun refus ligne par ligne | messages (objet et auteur ; R3 f) ; bandeau ; témoins PP6 et I7 ; §5, point 11 |
| Poste ou espace à une version sans CF-E1a sur le même fichier | réécriture en croix, objet réécrit par lien chez l'autre | note de version ; §2.15 ; §5, point 15 |
| Référence en double écrite par le connecteur | objet réécrit par la mauvaise ligne, par défaut, même en individuel | CF-E1a (R2 à R6), essais S, D, U-R |
| Coût de l'analyse (processus principal) | analyse quadratique : 17,5 s pour 400 lignes avec la v6 ; 4,5 à 6,1 s pour la chaîne R4n de la v6 | R5 borné (une simulation par analyse), R4 et R5 linéaires ; essais R4n, R5n, R5n7 à 5 000 lignes, avec durée bornée |
| Motif qui renvoie à la ligne voisine | la personne corrige la mauvaise ligne | R5 compare aux clés actuelles (la ligne nommée porte la référence) ; R4 nomme la ligne d'origine ; essais R4n, R5n |
| Correction qui retient une écriture et en libère une autre | nouvel écrasement (cas Z de la relecture v4) | R4 calculé sur l'état final ; R5 ; contrôle final R6 ; essais Z et C rouges avec `e1c` |
| Outil tiers aux identifiants de forme préfixe-n | un choix par ligne nouvelle | limite écrite ; mesure au moment A (§5, point 16) |
| Contrat élargi avant le moteur | `PUT` vers une source, fichier source réécrit | règle d'usage dans CF0 (§2.18), **intégrée**, 0 requête prouvé (`connectors-usage-guard.test.ts`) |
| Source sans sens entrant après CF1a | chemin en deux sens, `PUT` vers la source | équivalence du sens dans CF1a, essai rouge/vert (H4 ; R-9 du §3.2) |
| Règle d'usage ouverte sans moteur (v13) | une source `rest` lue comme un fichier CSV par un `GET` (sonde v13) | règle 1 ouverte seulement par `sources/rest.ts` dans la même tranche que le moteur ; essais R-1 et R-2 rouges contre ce défaut |
| Version ancienne face à une forme nouvelle | même effet | barrière de version (§2.19), **intégrée** (`connectors.0006`) |
| Rattachement par référence après réalignement | objet d'un autre compte réécrit sur un poste | CF-E1a puis CF-E1b, **intégrées** (H1, Z, C ; cas négatif « autre projet ») |
| Profils simulés mal compris | « testé » mais incompatible | `checkedAgainst` ; relecture hostile ; D-CF-1 = A : libellé qualifié |
| API qui changent | lecture interrompue | protection des boucles, arrêt lisible, profil daté, version du descripteur |
| Ordre de pages instable | `CONFLICT` à chaque application | empreinte canonique triée, réduite aux colonnes reliées (§2.3) |
| Proxy ou autorité d'entreprise | aucun connecteur réseau ne joint son serveur | CF-R |
| Écritures perdues en équipe | objets, comptes de messagerie, propositions disparus ; références différentes | CF-E0 (dit), CF-E1a, CF-E1b (intégrées), CF8 (D-CF-6 = B [D]) |
| Données personnelles dans la trace et la base | conservation sans purge | CF-T (B2, S1) avant toute source entrante activable ; connexions existantes : limite écrite (§2.17) |
| Méthode qui lit sans type du préfixe écrit (X7m cas 1) | boucle de X7 sous confirmation ; création et réécriture sous politique | R3 h (politique) ; limite écrite sous confirmation ; pistes du §5 point 16 ; essais X7m |
| Ligne d'un autre poste dont l'objet n'arrivera jamais (U7b) | création suivante bloquée, `run` muet | lignes en erreur citées ; motif sans « relier » ; CF8 |
| Écriture vers un outil (CF-W) | ticket ou contact modifié à tort chez l'outil | défaut lecture seule, maîtres « la source » à l'activation, mises à jour de lignes reliées seulement (création : CF-W2), confirmation jamais par politique, écriture conditionnelle, aucune suppression distante, essais |
| Détection réseau (CF-D) et assistant IA (CF-IA) | requêtes vers une adresse saisie ; données envoyées à l'IA ; brouillon trompeur | bornes et contrôle d'adresse, minimum de données, case d'accord, validation de l'administrateur, « conçu » jusqu'à l'essai (§2.22) |
| Empreinte des liens (CF-T) perdue ou clé absente | analyse impossible ou « tout a changé » | analyse refusée avec motif ; action `rekeyLinks` qui marque les bases `rekeyed` ; conflit, jamais « le maître l'emporte » (§2.20) |
| Création chez l'outil (CF-W2) | enregistrement créé sans lien : doublons irréversibles ; coupure entre l'envoi et le lien | intention écrite avant l'envoi, identifiant lu et lien rangés dans une même transaction, jamais de second envoi silencieux, essai « création puis nouvelle analyse » (§2.21) |
| Échec au milieu de N écritures vers un outil (CF-W) | enregistrements 1 à k − 1 écrits, la suite non ; message faux « Rien n'a été modifié » ; doublon d'envoi à la reprise | écritures vers Project OS avant tout envoi ; un envoi à la fois, arrêt au premier refus ; journal propre au poste ; trace finale exacte ; reprise sans renvoi d'office (§2.21) ; essai « 412 sur l'enregistrement 2 de 3 » |
| Écriture par remplacement entier chez l'outil (CF-W, v11) | photo, adresses, notes, autres numéros, propriétés `X-` d'une carte, ou champs non décrits d'un ticket effacés chez l'outil, sans retour possible | CardDAV : lecture-modification-écriture de la carte relue, autres lignes octet pour octet, colonnes écrivables limitées ; REST : `PATCH` ou `PUT` partiel documenté seulement ; essais « propriétés non reliées conservées » (§2.21) |
| Base refaite trop tôt (CF-W, v11) | après un 412, la modification faite chez l'outil est écrasée sans conflit | T0 garde la base des champs destinés à l'outil ; seule Tk la refait ; essai « 412 sur 2 de 3 » avec conflit attendu (sonde S-B) |
| Valeur locale non acceptée publiée chez l'outil (CF-W en équipe, v11, élargi en v12) | l'outil garde une valeur que le point refuse ensuite, ou qu'il n'a jamais reçue (`local`, `refused`) | port CF-WK : champ écrit par une opération non `applied`, de tout état et de toute raison, non envoyé ; essais « équipe » par état |
| Pointeur d'écriture indexé ou trop profond (CF-W, v12) | tableau ou objet imbriqué remplacé chez l'outil (autres responsables effacés), sans retour | bornes du schéma (membres d'objet, profondeur selon `merge`, tableau entier seulement s'il est déclaré) ; `buildUpdateBody` ; essai « champ tableau non relié conservé » |
| Écriture d'un descripteur non vérifié (CF-S, CF-D, CF-IA, CF-X ; v12, limite écrite en v13) | écriture chez l'outil selon une sémantique que personne n'a éprouvée ; pour un descripteur non fourni, le profil rejoué n'est qu'une **attestation par son auteur** (§2.17) : un profil faux laisse écrire un enregistrement qui perd chez l'outil un champ non visé | `both` seulement pour un descripteur fourni ou dont le profil d'écriture est rejoué pour son empreinte ; essai « `both` refusé » ; sinon lecture seule ; à la confirmation seulement, jamais par politique ; avertissement fixe « écriture attestée par l'auteur du profil » [P, CF-W] |
| Message « rien n'a été modifié » après un envoi (CF-W, v12) | la personne croit qu'aucun enregistrement n'a changé alors qu'il a pu l'être | `exchangeTyped` sans texte ; issue `inconnu` avec son message ; essais délai et coupure |
| Mauvaise adresse réécrite en CardDAV (v12) | une adresse non modifiée écrasée chez le serveur, puis reproposée à chaque analyse | sélection recopiée de `vcardContact` ; essai différentiel et deux cas |
| Message qui nomme un objet illisible (CF-E1a, CF-E0, CF-W ; v11) | titre ou état d'un objet que le compte ne lit pas, ou numéro d'une ligne retirée, dans une vue filtrée | règle R9 ; essai du lecteur partiel ; rejeu des essais `acces-fuites-*` (sonde S-F) |
| Registre périmé (v11) | procédure de chevauchement jouée contre des chantiers déjà intégrés, ou tranche retenue à tort | mise à jour du registre par COORD (§5, point 9) |
| Minimum de sortie qui déclasse une capacité décidée (relectures v9 et v10) | sortie sans extensibilité, sans deux sens ou sans OAuth | minimum v12 fixé par les décisions du 19 octobre : CF-S, CF-D, CF-F, CF-X, CF-IA, CF-W, CF-W2, deux sous-lots d'écriture, CF5, CF5b, CF6 (§7) |
| Choix des outils non sourcé (CF-C, v12 ; v13 : intégrée, provisoire) | tranches bâties sur un classement d'extraits non vérifiés | O-1 de la note : aucune construction de CF1b, CF2, CF4 avant la lecture des pages primaires (§5, point 28) ; changement d'outil sans code à défaire tant que ces tranches ne sont pas construites |
| Double attribution au registre (v13) — **fermé** (reprise 2 ; relecture de la finition 3, défaut 5) | deux responsables pour les fichiers des connecteurs (M et CF) ; procédure de chevauchement bloquée (13 attributions doubles) | fait : lignes `UC39.*` transférées de M à CF par la coordination le 2026-10-20 (`c08a1ac9`, `e6403753`, CH-105 ; §5, point 52, fermé) ; `npm run lint:overlaps` code 0 avec la section « Fichiers attribués » |
| Création par un connecteur dans un domaine que le compte ne voit pas en entier (REV-DR-11 ; reprise 2) | objets créés par un compte qui ne voit pas tout le domaine (relecture 4, témoins T2 et T3 : 3 objets par une source injectée, 2 par un tableur local) | CF-G avant CF1b (première entrée activable) ; aucune entrée de source activable d'ici là (`PROVIDED_DESCRIPTORS = []`) ; fonction « domaine vu en entier » à un seul responsable (§5, point 54) |
| OAuth sur CalDAV pour Google (v13) | CF6 Google impossible avec la règle du §2.7 | choix de la session CF au moment A de CF6 (§5, point 50) |
| LDAP (CF3b) | dépendance non évaluée, limites de pagination, DN instable | évaluation avant adoption, recherche paginée, `entryUUID` ou `objectGUID` |
| Libellé « vérifié » faux (D-CF-1) | « vérifié sur un compte réel » affiché sans compte réel | attribut `verification` qualifié, `verified` réservé (§2.23) |
| Mémoire du processus principal | arrêt de l'application (précédent EC-58) | budget total, aucun instantané, essai mesuré |
| Fichiers chauds | conflits de fusion | ordre du §3.4 ; pré-câblage CF0 |
| Descripteur d'extension trompeur | faux « testé » | D-CF-11 = A et B : profil rejoué, origine affichée, « conçu » jusqu'à l'essai de connexion tracé |
| Poste ancien en équipe (CF8) | objet manquant sur ce poste | option (i) ou (ii), essai « poste ancien » |

---

## 7. Estimations recalculées [H]

| Ensemble | Tranches | Unités |
|---|---|---|
| Six premières, sans aucune dépendance de choix | CF-E1a (1,3 à 1,8), CF-E0 (0,7 à 1,1), CF0 (0,9 à 1,3) et CF-E1b (0,2 à 0,4), **intégrées** ; CF1a (2,9 à 4,1), CF-R | 6,8 à 10,2, dont 3,1 à 4,6 faites |
| Socle des décisions | CF-T, CF-C (**intégrée**, 0,3 à 0,5), CF-S, CF-X (1,8 à 2,9), CF-D, CF-F, CF3, CF3b, CF-W (moteur, 2,3 à 3,3), CF-WK (0,4 à 0,7), sous-lot d'écriture CardDAV de CF-W (0,7 à 1,0) | 10,9 à 17,2 |
| Écritures répliquées | CF8 | 3,4 à 5,4 |
| Après le choix CF-C | CF1b, CF2 (×2), CF4, sous-lots d'écriture REST de CF-W (×2), CF-W2, CF6 (×2) | 6,8 à 11,5 |
| OAuth, XOAUTH2 | CF5 (avec le port COORD), CF5b | 3,8 à 5,4 |
| Assistant IA de création, passage à « vérifié » | CF-IA, CF-V | 1,6 à 2,6 |
| **Ensemble recommandé** | tous les ensembles ci-dessus | **33,3 à 52,3**, dont 3,4 à 5,1 faites |
| Optionnelles | CF7 (0,7 à 1,0), CF-E1c (0,3 à 0,5) | 1,0 à 1,5 |
| **Minimum qui couvre les six familles de R-26** (niveau « vérifié » de D-CF-1 A et Q-CF-B) | CF-E0, CF-E1a, CF0, CF-C (intégrées), CF1a, CF-T, CF1b, CF4, CF-V | 10,3 à 15,4, dont 3,2 à 4,7 faites |
| **Minimum de sortie v13** : ce que les textes et les décisions rendent obligatoire à la sortie, sans lecture provisoire | minimum des six familles (10,3 à 15,4) + CF-E1b (0,2 à 0,4) et CF8 (3,4 à 5,4) pour D-CF-6 = B + CF3 (0,8 à 1,2) et CF3b en lecture (1,2 à 1,9) pour D-CF-7 et Q-CF-A + CF-S (1,0 à 1,6), CF-D (1,0 à 1,6), CF-F (0,6 à 1,0), **CF-X (1,8 à 2,9) et CF-IA (1,0 à 1,6)** pour D-CF-10, D-CF-11 et **Q-CF-C (a)** + CF-W (2,3 à 3,3), CF-WK (0,4 à 0,7), sous-lot d'écriture REST de l'outil de CF1b (0,3 à 0,5), sous-lot CardDAV (0,7 à 1,0) et **CF-W2 (0,8 à 1,2)** pour D-CF-5 et **Q-CF-D (a)** + CF5 (3,2 à 4,3), CF5b (0,6 à 1,1) et CF6, première ressource pour Microsoft et pour Google (2,0 à 4,0), pour D-CF-4 = B et **Q-CF-E (a)** | **31,6 à 49,1**, dont 3,4 à 5,1 faites (CF-E1a, CF-E0, CF0, CF-E1b, CF-C) : **reste 28,2 à 44,0** |
| Variations selon les réponses | **aucune** : les cinq questions sont tranchées (§4) | — |
| Hors estimation | CF-XC (X4), exécutions hébergées et accord du propriétaire pour chacune (`OPEN_QUESTIONS.md:85`), recette humaine Windows 11 des connecteurs à fichier Office (décision 12B, « attend la qualification »), essais à deux postes réels, évaluations de composants (LDAP, XML), O-1 de la note CF-C (pages primaires), corps complet relu pour un outil REST à écriture par remplacement (§5, point 42) | — |

**Finition 3 (reprise du 2026-10-23)** [H] : la table ci-dessus est celle de la v13, gardée telle quelle. Changent : CF1a est construite
et relue (sa taille réelle n'a pas été mesurée en unités ; elle n'est pas « faite » au sens de la table tant qu'elle n'est pas
intégrée) ; deux tranches nouvelles, nées de la revue du 2026-10-20, **hors des totaux ci-dessus** : CF-G (0,6 à 1,0 ; REV-DR-11,
précondition de CF1b, donc du minimum des six familles et du minimum de sortie) et CF-RC (1,0 à 1,8 ; REV-IA-1, à la sortie si
l'administrateur doit pouvoir choisir le réglage commun dès la v1). **Reprise 2** : CF-RC dépend de la confirmation, par le propriétaire,
de la lecture de REV-IA-1 par la coordination (`PLAN_REPRISE_2026-10-20.md`, §(e), point 2 ; la coordination la tient) ; son entrée au
minimum de sortie suit cette confirmation, puis le plan des chantiers (coordination). Avec elles : minimum des six familles 10,9 à
16,4 ; minimum de sortie 33,2 à 51,9, reste 29,8 à 46,8 (sans CF-RC : 32,2 à 50,1) ; ensemble recommandé 34,9 à 55,1.

Écarts avec la v12 (v13) : CF0 (0,9 à 1,3), CF-E1b (0,2 à 0,4) et CF-C (0,3 à 0,5) sont faites : faites en tout 3,4 à 5,1 ; CF1a passe
de 2,8–3,9 à 2,9–4,1 (choix générique des sources dans `ConnectionForm.tsx`) ; CF-V est découpée (partie code 0,2–0,3, exécution
0,4–0,7, total inchangé) ; ensemble recommandé 33,3–52,3 ; minimum des six familles 10,3–15,4 ; minimum de sortie 31,6–49,1, reste
28,2–44,0.

Écarts avec la v11 (v12) : CF-E1a et CF-E0 sont faites (2,0 à 2,9 unités) ; CF1a passe de 2,7–3,7 à 2,8–3,9 (`exchangeTyped`) ; CF-W de
2,0–2,9 à 2,3–3,3 (pointeurs bornés, `buildUpdateBody`, règle d'origine, issues de transport typées, essais d'équipe par état) ;
sous-lot CardDAV de 0,6–0,9 à 0,7–1,0 (essai différentiel du courriel) ; CF-WK de 0,2–0,4 à 0,4–0,7 (tous les états non `applied`,
par champ, opérations non captées) ; CF-X de 1,6–2,6 à 1,8–2,9 (rejeu d'écriture). Ensemble recommandé : 32,3–50,8 devient 33,2–52,1.
Minimum des six familles : 10,1–15,0 devient 10,2–15,2. Minimum de sortie : 27,2–42,2 (avec les lectures provisoires de la v11)
devient 31,5–48,9, dont + 3,6 à + 5,7 pour Q-CF-C (a) et Q-CF-D (a) (CF-X 1,8 à 2,9, CF-IA 1,0 à 1,6, CF-W2 0,8 à 1,2) et + 0,7 à
+ 1,0 pour les corrections de la relecture v11 ; Q-CF-E (a) confirme la lecture de la v11 (+ 0) ; Q-CF-A ne demande aucune tranche.
Les bornes de la v11 (24,6 à 47,6 selon les réponses) n'ont plus d'objet.

Écarts avec la v10 (v11) : CF-E1a passe de 1,2–1,7 à 1,3–1,8 (règle R9, essai du lecteur partiel) ; CF-E0 de 0,7–1,0 à 0,7–1,1 (lignes
citées à partir des lignes rendues, cas du lecteur partiel) ; CF-W de 1,8–2,6 à 2,0–2,9 (écriture sans perte côté REST, réponses
classées, base gardée dans T0, compte au journal, règle d'équipe) ; sous-lot CardDAV de 0,3–0,5 à 0,6–0,9 (`vcard-patch.ts` et ses
essais) ; CF-WK nouvelle (0,2–0,4) ; CF8 de 3,2–5,1 à 3,4–5,4 (R-ECR-7a, R-ECR-7b, inventaire de T0n, T0 de CF-W). Ensemble
recommandé : 31,3–49,2 devient 32,3–50,8. Minimum de sortie : 20,4–31,2 devient 27,2–42,2, dont 5,8 à 9,4 pour OAuth (CF5, CF5b et
CF6, D-CF-4 = B et Q-CF-E) et 1,0 à 1,6 pour les corrections ci-dessus. La v10 sortait CF5 du minimum sous une condition [H] tirée
d'un critère de CF-C ; ce n'est plus le cas. Bornes : 24,6–37,1 à 30,6–47,6 selon les réponses.

Écarts avec la v9 (v10) : CF-W passe de 1,6–2,4 à 1,8–2,6 (séquence de N écritures, journal, reprise, essais d'échec partiel) ; le
sous-lot d'écriture CardDAV passe des optionnelles au socle (D-CF-5) ; ensemble recommandé : 30,8–48,5 devient 31,3–49,2. Minimum de
sortie : 15,4–23,4 devient 20,4–31,2 (CF-S, CF-D, CF-F, CF-W et deux sous-lots d'écriture ajoutés), plafond 23,8–36,6 selon Q-CF-C et
Q-CF-D. Le minimum de la v9 ne permettait pas de vérifier UC-39 (« ajout d'outil sans modifier le cœur ») ni D-CF-5 à la sortie.

Écarts avec la v8 (v9) : CF-T passe de 0,6–1,3 à 0,8–1,5 (comparaison par empreintes dans `spreadsheet.ts`, réinitialisation de la
clé) ; CF-C passe de 0,2–0,4 à 0,3–0,5 (ressources de CF6) ; CF-W garde 1,6–2,4 (mises à jour seulement, mais `spreadsheet.ts` s'y
ajoute) ; CF-W2 nouvelle (0,8–1,2) ; CF6 passe du groupe « prêtes » à « après CF-C » ; sous-lot CardDAV de CF-W isolé (0,3–0,5). Ensemble
recommandé : 29,7–47,0 (v8) devient 30,8–48,5. Le minimum de sortie est nouveau : l'ancien « minimum » ne contenait ni CF8, ni CF3, ni
CF3b.

Écarts avec la v7 (6,1 à 9,1 sans décision ; 7,9 à 11,3 et 8,5 à 12,6 pour les six familles ; 16,5 à 26,2 recommandé ; 5,6 à 9,1
OAuth) :

- CF-E1a passe de 1,0–1,4 à 1,2–1,7 (+0,2 à +0,3) : R3 h et son indicateur `replacesId`, lignes en erreur de la politique, motif de
  R5 corrigé, essais X7m (4 cas), U7b, Pol8, un scénario e2e.
- CF-E0 passe de 0,6–0,9 à 0,7–1,0 : `pendingRows` compte les lignes en erreur, un cas e2e.
- CF0 passe de 0,8–1,2 à 0,9–1,3 : genres `ldap` et `feed`, énumération du sens.
- CF-T garde 0,6–1,3 : B2 sans C (la v7 la bornait par B2 et C ; pas de purge).
- Tranches nouvelles : CF-C (0,2–0,4), CF-S (1,0–1,6), CF-D (1,0–1,6), CF-F (0,6–1,0), CF-IA (1,0–1,6), CF3b (1,2–1,9), CF-W (1,6–2,4 plus
  0,3–0,5 par outil), CF-V (0,6–1,0 ; remplace CF9 de 1–2), CF-E1c (0,3–0,5). CF-X reste à 1,6–2,6 (le magasin passe dans CF-S,
  le rejeu de profil s'y ajoute).
- CF5 passe de 2,5–3,5 à 2,7–3,8 (+0,5 de port inchangé) : saisie de l'identifiant d'application et guide par fournisseur.
- CF8 passe de 3,0–4,7 à 3,2–5,1 : appel du dossier de récupération, U7b inversée ; `realign-copie-chaque-cycle` n'attend plus.

---

## Livraisons à intégrer (pour la coordination)

Section tenue par la session CF : une entrée par tranche construite et relue, **dans l'ordre où elle est prête à intégrer**. La session ne
fait ni commit sur la branche de coordination ni écriture dans `docs/CONTRACTS.md`, `docs/STATUS.md` ou le registre : elle donne ici le
texte proposé ; la coordination intègre, écrit ses documents et vérifie sur le produit assemblé (règle des documents, §3.5). Une entrée
est retirée (ou marquée « intégrée, `<commit>` ») quand la coordination l'a intégrée.

**État au 2026-10-23 (v13, finition 3 et reprise 2 de la fiche)** : **CF1a construite et relue** — relectures adverses de la
construction : 1 refusée, 2 approuvée, 3 refusée, **4 approuvée le 2026-10-23** ; reprises 1 à 3 faites ; **M1 et M2 corrigés par les
finitions** (`913bed62`) ; M3 fait (fiche : `b25248e4`, `913bed62`, puis cette reprise ; `defauts-injectes.md` et `reprise-3.md` :
`913bed62`) ; restent à la session, avant la poussée, les e2e et la suite complète. CF0 et CF-E1b sont intégrées (`5b6cd1a6`,
`43d0b2ad`, journal et statut par `c48c2955`). CF-V (partie code) est prête (§3.5 ; plan d'essais refait et sondé par la reprise 2),
non construite. Les titres des
commits de livraison portent l'identifiant de la tranche (O-20) : `cf-CF1a …`.

**Tranche `cf-CF1a`** — Moteur des sources entrantes réseau, REST en lecture seule, aucune entrée activable (UC-39) — construite le
2026-10-20 (décision Q-CF-F : « Construire, corriger en route ») ; relecture adverse 4 approuvée le 2026-10-23 ; finitions `913bed62` (M1, M2) ; **à intégrer après le
commit de livraison de la session** (e2e et suite complète) :
- **Commits** [V, `git log --oneline 4cd5738a..ec0ea5d3`] : `f1546f38` (essais d'abord, modules nouveaux, rouges à la tête du
  service), `0ab7bf6e` (moteur, essais verts), `fe28be54` (livraison inscrite), `f859ffa3` (reprise 1, code et essais), `ec55d083`
  (reprise 1, fiche), `3778c2ea` (reprise 2, code et essais), `a46a5b12` (reprise 2, fiche), `ec0ea5d3` (reprise 3, code et essais).
  Base `4cd5738a`, zone des connecteurs identique à `bedbb95e`. Ces commits sont entrés dans `claude/chantier-cf-connecteurs` par la
  fusion `3742db53` (« PAUSE (non livré) »), suivie de la note de pause `31998413` et de la fusion de la coordination `1e6f63f7` : au
  début de la finition 3, `git log --oneline claude/chantier-cf-connecteurs..HEAD` était **vide** (`cf1a-build` = `1e6f63f7`).
  **Commits de finition** [V, `git log --oneline 1e6f63f7..HEAD` sur `cf1a-build`, non poussés] : `b25248e4` « cf-CF1a : fiche à
  jour, livraison, Fichiers attribués, REV-DR-11 » (fiche seule) ; `913bed62` « cf-CF1a, finitions : témoin de seconde
  synchronisation, R-5 b borné sous charge, comptes rendus » (M1, M2 ; `tests/integration/connectors-rest.test.ts`, +20 / −1, seul
  fichier de code ; fiche ; quatre comptes rendus sous `pause-2026-10-20/rapports-agents/`) ; et le commit de la reprise 2 de la fiche,
  « cf-CF1a : fiche corrigée (CF-V, REV-*, restes) » (fiche seule). S'y ajoutera le commit de livraison de la session après les e2e et
  la suite complète, titré `cf-CF1a …`. Rien n'est poussé.
- **Manière d'intégrer** (reprise 2 ; relecture de la finition 3, information I4) [P, à la coordination] : prendre les **31 fichiers de
  code et d'essais** de la liste ci-dessous **à l'état de `cf1a-build`** (= `ec0ea5d3`, plus `connectors-rest.test.ts` de `913bed62` ;
  `git diff --stat ec0ea5d3 1e6f63f7 -- <les 31>` est vide, `git diff --stat 4cd5738a 913bed62 -- <les 31>` : 31 fichiers, +3 062 / −94)
  et **la fiche** ; **ne pas prendre** `docs/conception/propositions-2026-10-17/pause-2026-10-20/` (note de pause `31998413`, rapports
  d'agents, dont ceux que `913bed62` y ajoute, et `cf1a-defaut-injecte-non-a-appliquer.patch`) : c'est la trace de la pause, hors
  livraison, comme les commits PAUSE des autres branches (« partie livrée seulement ») ; la fusion `3742db53` est celle qui les a
  apportés et ne s'intègre pas telle quelle.
- **Relectures adverses** (textes reçus dans les quatre dernières annexes ; réponses au §8.12) : 1 refusée (R-3, second cas, incapable
  d'échouer ; sept mineurs) → reprise 1 ; 2 approuvée (sept mineurs, une information renvoyée à CF1b) → reprise 2 ; 3 refusée (un majeur,
  R-5 b instable sous charge ; trois mineurs ; une information) → reprise 3 ; **4 approuvée** : aucun bloquant ni majeur, aucun essai
  incapable d'échouer ni instable sous charge réelle ; M1 (avertissement de coupure essayé à une première synchronisation seulement ;
  N3 vert), M2 (marge de durée de R-5 b sous saturation artificielle), M3 (documentation) ; point ouvert REV-DR-11 (§2.16, CF-G,
  précondition de CF1b). **Corrigés ensuite** : M1 et M2 par `913bed62` (N3 et les deux défauts du pic rouges) ; M3 par la finition 3
  (`b25248e4`, fiche), `913bed62` (`defauts-injectes.md`, `reprise-3.md` reconstitué, fiche) et cette reprise (fiche).
- **Fichiers** [V, `git diff --stat 4cd5738a ec0ea5d3 -- . ':!docs'` : 31 fichiers, +3 043 / −94] :
  - noyau : `src/core/connectors/descriptor.ts`, `paging.ts`, `rate-limit.ts`, `descriptors/index.ts` (nouveaux), `spreadsheet.ts` ;
  - service : `src/backend/modules/connectors/remote.ts`, `usable.ts`, `service.ts`, `descriptor-source.ts` (nouveau),
    `sources/{index,rest,carddav,git,ldap,feed,not-tested}.ts` (nouveaux) ;
  - écrans : `src/renderer/features/connectors/ConnectionForm.tsx`, `sources/RestSourceForm.tsx`, `sources/registry.ts`,
    `sources/source-choice.ts` (nouveau) ;
  - essais : `tests/unit/connectors-{descriptor,descriptor-source,paging,rate-limit}.test.ts`, `tests/integration/connectors-rest.test.ts`,
    `tests/unit-web/connectors-source-form.test.ts`, `tests/e2e/connectors-sources.spec.ts` (nouveaux),
    `tests/integration/connectors-usage-guard.test.ts`, `tests/integration/connectors-usage-guard-commun.ts` ;
  - aides d'essai : `tests/helpers/simulated/rest-server.ts`, `tests/helpers/simulated/rest-profiles/generique.ts` (nouveaux ; zone CF
    depuis le 2026-10-20, CH-105).
  Fichiers partagés de la ligne CF touchés : **aucun** ; hors de la zone CF : **aucun** ; `package.json` inchangé ; `src/core/contracts/**`,
  migrations, `src/core/access/catalog.ts`, `docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/DECISIONS.md` et `docs/chantiers/**` non touchés
  (`git diff --stat 4cd5738a ec0ea5d3 -- …` vide). Documents de la branche : cette fiche ;
  `docs/conception/propositions-2026-10-17/pause-2026-10-20/` (note de reprise, rapports des agents : trace de la pause, hors
  livraison ; **`cf1a-defaut-injecte-non-a-appliquer.patch` est un défaut injecté, à ne jamais appliquer**).
- **Ligne proposée pour le journal des contrats** (`docs/CONTRACTS.md` §8) : **aucune — aucun contrat modifié.** Ni
  `src/core/contracts/**`, ni migration, ni méthode, ni précision d'accès ne changent [V, commande ci-dessus] ;
  `ConnectorAnalysis.source` existe depuis CF0. Les types nouveaux (`SourceReadContext`, `SourceReading` et son champ `cut`,
  `UsageContext.descriptorOf?`, format interne du descripteur, `exchangeTyped`) sont internes au module et au noyau des connecteurs.
- **Ligne proposée pour `docs/STATUS.md`, UC-39** (à ajouter ; **statut d'UC-39 inchangé**) : « **Tranche CF1a intégrée le <date>
  (`<commit>`)** (fiche `connecteurs-familles` v13, finition 3) : moteur des sources d'enregistrements entrantes réseau, REST décrit par
  un descripteur, en lecture seule (`GET` seulement ; pagination de cinq formes, quotas, budget de 10 Mio et de temps, empreinte
  canonique, adresses contrôlées avant l'envoi, secret jamais repris), essayé contre un serveur REST simulé ; **sans entrée activable** :
  aucun descripteur fourni, aucune source utilisable dans l'application, aucun changement visible (e2e `connectors-sources` : aucun
  choix « Depuis un outil »). Une source devient utilisable avec CF-T, CF-G (REV-DR-11) et CF1b. Statut d'UC-39 inchangé. »
- **Autres documents de la coordination** : registre : `cf-CF1a` « intégré » avec l'empreinte du commit d'intégration (aucune file de
  la table d'ordre de passage n'est touchée) ; `docs/coordination/ECARTS.md` : aucun ; guide : aucun (rien de visible).
- **Commandes de vérification et résultats** (ceux des reprises, des relectures et des finitions ; **la suite complète et les e2e du
  commit de livraison seront ajoutés par la session**) :
  - reprise 3 (`ec0ea5d3`, sorties `…/scratchpad/cf1a/`) : `npm run typecheck` code 0 (`reprise-3-typecheck.txt`) ;
    `npm run lint:boundaries` « Frontières d'architecture : conformes. », code 0 (`reprise-3-boundaries.txt`) ; sept fichiers de CF1a :
    135 sur 135, deux passages (`reprise-3-cf1a-passage-{1,2}.txt`) ; stabilité : cinq passages des 41 fichiers des connecteurs et des
    fuites d'accès, 511 sur 511, avec `connectors-rest.test.ts` en même temps, 55 sur 55 (`stabilite-reprise-3/journal.txt`) ; 12 défauts
    nommés nouveaux, tous rouges, contrôle de types à 0 (`defauts-reprise-3/`) ;
  - relecture 4 (à `1e6f63f7`, dans une copie détachée, `…/cf1a/relecture-4/`) : `npm run typecheck` code 0 ; `npm run lint:boundaries`
    conformes, code 0 ; `npm run lint:overlaps` « aucun chevauchement trouvé », code 0 ; 43 fichiers des connecteurs et des fuites
    d'accès, cinq passages sous charge (`--maxWorkers=3`) : 5 fois 588 sur 588, et `connectors-rest.test.ts` en même temps : 5 fois 55
    sur 55 ; suite Vitest complète : 525 fichiers, **5 618 réussis**, 8 échecs, 5 échecs attendus, 141 ignorés, les 8 échecs étant ceux
    de l'environnement à la base `4cd5738a` (lecteur OneNote facultatif absent : `documents-one` ×4, `formats-pieces` ×2 ; Chromium ×1 ;
    `formats-matrix` ×1 ; `echecs-env-a-la-base.txt`) ; 19 défauts (9 nommés, 10 inventés) : 17 rouges, N3 vert (M1), N4 vert (I1) ;
    témoins T1 à T3 : 3 sur 3 sur le code livré, T1 rouge avec N3 ;
  - reprise 2 (dernier rejeu e2e) : `connectors-sources`, `connectors`, `connectors-webdav`, `providers` : 6 sur 6 verts (Electron
    44.7.0, somme vérifiée) ; `npm run check` de la construction : 8 essais rouges dans 5 fichiers, identiques à la base ;
  - finition 3 (fiche seule) : `npm run lint:overlaps` avec la section « Fichiers attribués » : code 0, « aucun chevauchement trouvé »
    (`…/scratchpad/cf1a/fiche-reprise-overlaps.txt`).
  - **finitions** (`913bed62`, dans la copie `…/scratchpad/cf1a/sonde-fin`, `node_modules` sans `.vite` ni `.vite-temp`, retirée ;
    sorties `…/scratchpad/cf1a/finitions/`) : `npm run typecheck` code 0 ; `npm run lint:boundaries` « conformes », code 0 ;
    `npm run lint:overlaps` « aucun chevauchement trouvé », code 0 ; 43 fichiers `tests/**/connectors*.test.ts` et
    `tests/**/acces-fuites*.test.ts`, `--maxWorkers=3`, trois passages : **3 fois 589 sur 589** (588 de la relecture 4, plus le cas M1) ;
    `connectors-rest.test.ts` seul : 56 sur 56 ; défauts N3, « corps gardés » et « octets gardés » : 3 rouges, contrôle de types à 0,
    rétablis ; R-5 b (pic) vert en 11,2 s sous 12 boucles actives sur 4 cœurs ;
  - reprise 2 de la fiche (fiche seule) : `npm run lint:overlaps` code 0 (sortie dans le compte rendu de la reprise 2) ; sonde de CF-V
    (§3.3), sans effet sur CF1a.
  - **commit de livraison, rejoué par la session le 2026-10-24 à `abae1a3a`** (arbre `wt-cf1a`, `.patch` du défaut injecté non
    appliqué) : `node scripts/build.mjs` code 0 ; e2e `connectors-sources`, `connectors`, `connectors-webdav`, `providers` : **6 sur 6
    verts** (Electron 44.7.0 ; avec `TMPDIR` sous le bloc-notes, Electron ne démarre pas, chemin trop long : rejoués avec le `TMPDIR`
    par défaut) ; suite Vitest complète (`TMPDIR=/dev/shm/…`, `--maxWorkers=3`) : 525 fichiers, **5 618 réussis**, 10 échecs dans six
    fichiers, tous des échecs d'environnement connus : `documents-one` ×4, `formats-pieces` ×2, `formats-matrix` ×1 (composants
    absents), `extensions-x3` ×1 et `extensions-x3-securite` ×2 (`TMPDIR` sous `/dev` ; 30 sur 30 avec le `TMPDIR` assigné, relecture 5).
    Limite : cette suite a tourné dans `wt-cf1a`, dont `node_modules` est un lien vers le dépôt principal ; elle a donc écrit les caches
    `.vite` et `.vite-temp` du dépôt principal (§5, point 57, non respecté pour ce passage ; aucun fichier suivi touché). Relecture 5
    (finitions et fiche) : approuvée, un mineur (M1 : six mutations de CF-V à couvrir quand CF-V sera construite).
- **Écarts à la conception** (inchangés depuis la reprise 2, plus la reprise 3) : `nextPage(pagination, page, state)` reçoit l'objet
  `pagination` du descripteur ; `pagination.offsetParam` et `cursorParam` ajoutés au format interne (comme `totalPointer`) ;
  `resourceUrl` prend `{ params, filters }` et ajoute les filtres renseignés ; `sourceCreateRequest` accepte `valueMappings`,
  `timeoutSeconds`, `allowInsecure` ; `pages` sort aussi de l'empreinte d'application ; cellules coupées à 10 000 caractères, comptées
  sur les **seules colonnes reliées** et signalées par l'analyse, **avertissement hors de l'empreinte** (reprise 3) ; `SourceReading.cut`
  (type du module, pas un contrat) ; R-5 b sur 40 pages sous 20 Mio ; R-6 par horloge d'essai.
- **Limites** : R-5 b sous une saturation plus forte que 12 boucles actives sur 4 cœurs : le délai de 20 s peut encore être atteint
  [P] ; M3 : `defauts-injectes.md` et `reprise-3.md` n'existaient pas à jour à la relecture de la finition 3 (l'agent de la reprise 3
  avait été interrompu) ; `913bed62` les écrit, `reprise-3.md` reconstitué d'après le commit `ec0ea5d3`, les sorties de la reprise 3 et
  la relecture 4 ; `npm run verify` complet non joué (à la coordination, sur l'assemblage) ; e2e non rejoués depuis la reprise 2 (la
  reprise 3 et les finitions ne touchent ni l'interface ni les specs) ; envoi du formulaire pour une
  source non atteint par un essai (limite [O] du §3.2, point 11 ; gardé par CF1b) ; doublon comparé sur l'objet `source` rangé (relecture
  2, information 8 ; CF1b) ; une différence au-delà de 10 000 caractères n'est pas vue, et une coupure qui seule change n'est pas un
  conflit ; REV-DR-11 absente des connecteurs (constat préexistant, témoins T2 et T3 ; CF-G, précondition de CF1b) ; aucun essai sous
  Windows ; essais de la reprise 3 lancés dans un arbre qui liait `node_modules` (écriture dans `node_modules/.vite/` du dépôt principal,
  §5 point 57) ; **statut d'UC-39 inchangé**.

Gabarit d'une entrée :

> **Tranche `<id>`** — `<titre>` (UC-39) — prête à intégrer le `<date>`
> - **Commit** : `<sha>` sur `claude/chantier-cf-connecteurs` (base `<sha de la tête de coordination>`) ; relecture adverse : `<verdict,
>   tours, défauts traités>`.
> - **Fichiers** : `<liste exacte, git show --stat>` ; fichiers partagés de la ligne CF du registre touchés : `<aucun | liste>` ; fichiers
>   hors de la zone CF : `<aucun | liste, avec l'élargissement demandé>`.
> - **Ligne proposée pour le journal des contrats** (`docs/CONTRACTS.md` §8, colonnes « Date | Contrat | Changement | Compatibilité ») :
>   `| <date> | <fichier et formes> (<responsable> ; tranche <id> de la fiche connecteurs-familles) | <changement> | <additif ou non ;
>   effet sur une version antérieure> |`, ou « aucune : la tranche ne touche aucun contrat ».
> - **Ligne proposée pour `docs/STATUS.md`, UC-39** : `<phrase à ajouter, avec ce qui est vérifié, sous quel système, et ce qui reste>`.
> - **Autres documents de la coordination** : `<ECARTS.md, guide, registre : texte proposé, ou « aucun »>`.
> - **Commandes de vérification et résultats** : `npm run check` (`<nombre de fichiers et d'essais, échecs d'environnement nommés>`) ;
>   `npm run test:e2e` ou e2e ciblés (`<résultat>`) ; essais nouveaux : `<fichier : essai>` rouge à `<tête>` ou avec `<défaut injecté>`,
>   puis vert ; essais existants rejoués : `<liste et résultat>`.
> - **Limites et points ouverts laissés** : `<§5, points>`.

---

## Annexe A — Écritures en équipe (essai de la v1, rejoué en v2)

- Source : `…/scratchpad/conception/v2/sondes-connecteurs-familles/annexe-a-equipe.test.ts`. Rejouée en v7 à `5b755ca9`
  (copie aux imports relatifs, `…/sondes-connecteurs-familles-v7/annexe-a-equipe.test.ts` ; sortie
  `sorties-annexe-a-tete-5b755ca9.txt`) : mêmes sorties qu'à `fc0f3a65`, ci-dessous. Le témoin de CF-E0 la rejoue.
- Sorties à `fc0f3a65` :

```
E0 application : applied {"toProject":2,"toFile":1,"unchanged":0,"conflicts":0,"unresolved":0,"errors":0,"signals":0}
E1 journal A (connectors.*) : [["connectors.apply","local","declared"],["connectors.create","local","local-path"]]
E1 objet créé : sur A true ; au point false ; sur B false
E3 titre de « Avant équipe » : A = Avant équipe (modifié dans le fichier) ; point = Avant équipe ; B = Avant équipe
E2 bilan A : 0 opération(s) envoyée(s), 1 refusée(s) par le point, 0 reçue(s) et appliquée(s).
E2 journal A (items.update) : [["items.update","refused",null,{"code":"NOT_FOUND","message":"Élément introuvable."}]]
```

## Annexe C — Réalignement après écritures de connecteur

Rejouée en v5 (annexe I6) et en v6 à `c502f493` (`sorties-sondes-v5-base.txt` : R3 objet ABSENT, liens A-1 présent et
A-2 absent, historique 0, trace 1 ; R4 analyse refusée ; R5 recréation proposée). Beta (projet perdu) : annexe H2 de
la v4.

## Annexe D — Valeurs reçues dans la trace (v2)

- Source : `…/scratchpad/conception/v2/sondes-connecteurs-familles/trace-valeurs.test.ts`. Fichier de deux lignes ;
  l'une créée, l'autre ignorée (« Ignorée — bob.martin@exemple.test, 06 12 34 56 78 »).

```
T1 trace contient la ligne ignorée : true ; objet créé pour elle : false
T2 base des liens : ["{\"title\":\"Importée — alice@exemple.test\"}"]
T3 modification de la trace : IMMUTABLE: la trace d'une synchronisation ne se modifie pas
T3 suppression de la trace : IMMUTABLE: la trace d'une synchronisation ne se supprime pas
```

## Annexe E — Connexion « rest » lue par la version actuelle (v2)

- Source : `…/scratchpad/conception/v2/sondes-connecteurs-familles/version-ancienne-rest.test.ts`. Corps **JSON** :
  refus dû au format, pas au genre.

```
V1 test de connexion : … ; requêtes : ["PROPFIND /api/v4/projects/1/issues"]
V2 analyse : problèmes ["La colonne « Titre » est absente du fichier, alors que le fichier est maître de « Titre »."] ; … ; requêtes : ["GET /api/v4/projects/1/issues"]
V3 application : refusée : La synchronisation ne peut pas être appliquée. ; requêtes : ["GET /api/v4/projects/1/issues"]
```

## Annexe F — Sources externes (consultées le 2026-10-16 pour la v1, à revérifier au moment des lots)

- Google : OAuth exigé pour IMAP, SMTP, POP, CalDAV et CardDAV des comptes Workspace depuis le 14 mars 2025
  (<https://knowledge.workspace.google.com/admin/sync/transition-from-less-secure-apps-to-oauth>).
- Microsoft : MC786329, SMTP AUTH de base désactivé par défaut fin décembre 2026, retrait annoncé au second semestre 2027
  (<https://www.itelio.com/en/microsoft-message-center/MC786329>).
- Atlassian Jira : `/rest/api/3/search/jql`, `nextPageToken`
  (<https://confluence.atlassian.com/display/JIRAKB/Run+JQL+search+query+using+Jira+Cloud+REST+API>).
- Confluence v2 : version « actuelle + 1 », conflit 409 (<https://jira.atlassian.com/browse/CONFCLOUD-76640>).
- GitLab : autorisation par appareil depuis la version 17.1 (<https://docs.gitlab.com/api/oauth2>).

## Annexe G — Sondes de la v3 (2026-10-17, `39332af5`), résumé

Sources et écarts : `…/scratchpad/conception/v2/sondes-connecteurs-familles-v3/`. Les fichiers exercés
(`connectors/service.ts`, contrats, `ConnectionForm.tsx`, `status.ts`, `HostingPage.tsx`) n'ont pas changé depuis
(`git diff --stat 39332af5..HEAD -- src/backend/modules/connectors/ src/core/connectors/ src/core/contracts/api/connectors.ts` :
4 lignes de `connectors/index.ts`, `stationFileDirs`).

- **G1** (contrat élargi sans garde) : création `carddav` et `rest` acceptées ; `PROPFIND`, puis `GET` et `PUT` ;
  connexion « entrante » sur fichier local : fichier réécrit (« GL-17 » → « A-1 »).
- **G2** (règle d'usage de CF0) : mêmes créations refusées ; 18 fichiers, 299 essais verts ; contrôle de types :
  `ConnectionForm.tsx(55,69): error TS2345` sans `RemoteKind`, 0 erreur avec.
- **G3** (forme rangée non traitée) : arbre `cf0` : testRemote, analyse, run, setPolicy acceptés, fichier réécrit ;
  arbre `garde` : tout refusé, 0 requête ; arbre `base` (U3) : connexion `rest` rangée, corps lisible comme tableur →
  `GET`, `GET`, `PUT`.
- **G4** (CF-E1, deux variantes) : `e1a` (`stationEventKinds`) casse `connectors-portees.test.ts` et
  `connectors-station.test.ts:81`, garde 2 lignes de Beta ; `e1b` (`resolveAccessTarget`) lève R4, recrée « A-2 ».
- **G5** (`PROVIDER_STATUSES` + `'trial'`) : `HostingPage.tsx(47,7): error TS2741`.

## Annexe H — Sondes de la v4 (2026-10-17, `3c425fce`), résumé

Sources et sorties : `…/scratchpad/conception/v3/sondes-connecteurs-familles-v4/`. Rôles de Bob (H1) : « collab »
(lecture et écriture, attribué sur Alpha et Beta) ; « espace » (collab, plus un rôle « Connecteurs », groupe
`connectors`, attribué sur l'espace) ; « groupes » (groupes `projects`, `items`, `connectors`, sans nature
« lecture », attribué sur Alpha et Beta).

- **H1** : W0 : `sync.status` refusé au rôle « groupes », `sync.node` lu `registered`. X : B a « A-2 » (créé par le
  connecteur) et « A-3 » (objet de Camille), le point « A-2 » (objet de Camille). Y1 : arbre `base`, rôle « espace » :
  écrasement ; arbre `e1b` : écrasement pour les trois rôles ; arbre `e1c` : ligne « à revoir », objet de Camille
  intact. Y4 (ligne retirée) : objet de Camille proposé à l'ajout.
- **H2** (annexe C, Alpha et Beta) : R3, R4, R5 comme au §1.5 ; Beta : connexion, liens, trace, copies et historique
  absents ; « 1 dossier(s)/fichier(s) de projet perdu non reporté(s) ». R6 : `e1b` recrée « A-2 », `e1c` ne recrée rien.
- **H3** (messagerie) :

```
M1 journal B : [["connectors.mailPropose","local","declared"],["connectors.mailSetSecret","local","secret"],["connectors.mailCreate","local","declared"]]
M2 proposition au point : false ; compte de messagerie au point : false ; proposition sur B : true
M3 réalignement : true ; proposition sur B après : false ; compte sur B après : false
```

- **H4** (équivalence du sens, arbre `garde4`) : règle de la v3 : `PROPFIND`, `GET`, `GET`, `PUT`, corps distant
  réécrit ; règle v4 : 0 requête, corps intact ; création sans sens refusée, création entrante acceptée.
- **H5** : `base` et `e1c` : 45 fichiers, 437 essais verts ; `garde4` : 18 fichiers, 299 essais verts.

## Annexe I — Sondes de la v5 (2026-10-17, `be8de3b2`)

Arbres : `git archive be8de3b2` sous `/dev/shm/cf-v5-sondes/{base,e1c,e1da,e1d}`. Écarts : `e1c` = prototype de la v4 ;
`e1da` = `patch-e1d.py` seul (CF-E1a v5) ; `e1d` = `e1da` + `e1-connectors-access.ts` + une ligne d'`index.ts`
(CF-E1a v5 et CF-E1b). Sources et sorties : `…/scratchpad/conception/v3/sondes-connecteurs-familles-v5/`. Rejouées en
v6 sur `base`, `e1da` et `e1a6` à `c502f493`. Contrôle par extraits sur `base` (Y1 « espace », C3, R3 à R5, U-*) :
mêmes sorties qu'à `be8de3b2`. Comparaison complète, lignes triées, de `e1a6` et `e1da` : identiques, hors une taille
d'état reçu.

**I1 — Essais unitaires de `planSheetSync`** (`[ligne, genre, état, référence, écriture d'objet, écriture du fichier,
choix]`) :

```
base U-Z1 [[2,"linked","unchanged","A-1",null,null,""],[3,"new_in_file","create",null,"create","fill","create|skip"],[4,"linked","update","A-2",null,"set+id",""]]
base U-Z2 [[2,"linked","unchanged","A-1",null,null,""],[3,"linked","update","A-2","update",null,""],[4,"new_in_file","error",null,null,null,""]]
base U-D  [[2,"linked","update","A-1","update",null,""],[3,"new_in_file","error",null,null,null,""]]
base U-R  [...,[3,"new_in_file","skip",...],[null,"missing_in_file","create","A-2",null,"fill","keep|restore_row|delete_item|unlink"]] ; clés finales ["A-1","A-2","A-2"]
base U-H1 [[2,"linked","unchanged","A-1",null,null,""],[3,"matched","update","A-2","update",null,""]]
e1c  U-Z1 [...,[3,"new_in_file","signal",null,null,null,"keep"],[4,"linked","update","A-2",null,"set+id",""]] ; clés finales ["A-1","A-2","A-2"]
e1c  U-Z2, U-D, U-R : comme base ; U-H1 : vert
e1d  U-Z1 [...,[3,"new_in_file","signal",null,null,null,"keep"],[4,"linked","signal","A-2",null,null,"keep"]] ; clés finales ["A-1","A-2","A-3"]
e1d  U-Z2 [[2,"linked","unchanged","A-1",null,null,""],[3,"new_in_file","error",null,null,null,""],[4,"new_in_file","error",null,null,null,""]]
e1d  U-D  [[2,"new_in_file","error",null,null,null,""],[3,"new_in_file","error",null,null,null,""]]
e1d  U-R  [...,[null,"missing_in_file","signal","A-2",null,null,"keep|delete_item|unlink"]] ; clés finales ["A-1","A-2"]
tous U-W  [[2,"linked","update","A-3",null,"set+id",""],[3,"linked","update","A-2",null,"set+id",""]] ; clés finales ["A-3","A-2"]
tous U-L  [[2,"linked","unchanged","A-1",null,null,""],[3,"linked","update","A-2","update",null,""]]
Bilan : base 5 rouges, 2 verts ; e1c 4 rouges, 3 verts ; e1da et e1d 7 verts.
```

**I2 — Z, rôle « espace »** (après réalignement : fichier `A-1 ; A-2 « Créé par le connecteur sur B » ; A-3 « Créé sur
A (X) »`, liens `A-1`, `A-2 (absent)`, `A-3 → Camille`) :

```
base Z1 application {"toProject":1,"toFile":2,...} ; fichier A-1 / A-3 « Créé par le connecteur sur B » / A-2 « Créé sur A (X) » ; objet de Camille intact
e1c  Z1 fichier : "…A-2;Créé par le connecteur sur B\r\nA-2;Créé sur A (X)\r\n"
e1c  Z2 analyse : ligne 3 linked/update Titre « Créé sur A (X) » → « Créé par le connecteur sur B » ; ligne 4 error « en double »
e1c  Z4 objet de Camille sur B (avant sortie) : {"ref":"A-2","title":"Créé par le connecteur sur B"} ; historique : created Camille, updated Bob, updated Bob
e1da, e1d Z1 : ligne 3 signal (lien orphelin) ; ligne 4 linked/signal « La référence de cet objet est A-2, différente de celle de la ligne, et A-2 figure déjà à la ligne 3 du fichier : rien n’est écrit pour cette ligne (ni l’objet, ni le fichier, ni le lien). Retirez ou corrigez la ligne 3. »
e1da, e1d Z1, Z2, Z3 application : {"toProject":0,"toFile":0,"unchanged":1,"conflicts":0,"unresolved":0,"errors":0,"signals":2} ; fichier inchangé
e1da, e1d Z5 (ligne orpheline retirée) : linked/update « Réécriture : l’identifiant « A-3 » … remplacé par la référence A-2 » ; application {"toFile":1} ; Z6 : unchanged ; fichier "A-1;Avant équipe / A-2;Créé sur A (X)"
e1da, e1d Z4 objet de Camille sur B : {"ref":"A-2","title":"Créé sur A (X)"} ; historique : [["created","Camille"]]
```

Rôle « collab » : `base` et `e1da` : refus R4 ; `e1c` : écrasement, historique « updated » × 2 par Bob ; `e1d` : comme
`e1d` au rôle « espace ».

**I3 — H1** (Y1) :

```
base, espace : matched/update Titre « Créé sur A (X) » → « Créé par le connecteur sur B » ; objet sur B « Créé par le connecteur sur B », au point « Créé sur A (X) » ; historique B : created Camille, updated Bob
base, collab et groupes ; e1da, collab et groupes : analyse refusée (R4)
e1c (trois rôles), e1da (espace), e1d (trois rôles) : ligne « à revoir », objet de Camille non ajouté ; application {"toProject":0,"toFile":0,"unchanged":1,...,"signals":2} ; objet intact ; historique : created Camille
Y4 (e1c, e1da espace, e1d) : [["linked","unchanged",null,"A-1"],["new_in_project","create","add","A-2","Créé sur A (X)"],["new_in_project","create","add","A-3","Créé sur A (Y)"]]
```

**I4 — C, rôle « espace »** (après réalignement : B a A-1 et A-2 « Créé sur A (X) » ; liens A-2 et A-3 orphelins ; Bob
ajoute « ; Ligne ajoutée par Bob ») :

```
base C3 : ligne « A-2;Bob 1 » matched/update Titre « Créé sur A (X) » → « Bob 1 » ; application {"toProject":3,"toFile":2,...} ; B : A-2 « Bob 1 »
e1c  C3 : création sous A-3 ; fichier "…A-3;Bob 2\r\nA-3;Ligne ajoutée par Bob\r\n"
e1c  C4 : ligne 4 linked/update Titre « Ligne ajoutée par Bob » → « Bob 2 » ; ligne 5 error « en double » ; B : A-3 « Bob 2 »
e1da, e1d C3 : ligne 5 error « La référence A-3 que recevrait l’objet créé figure déjà à la ligne 4 du fichier : rien n’est créé pour cette ligne. Retirez ou corrigez la ligne 4, puis relancez l’analyse. » ; application {"toProject":0,"toFile":0,"unchanged":1,...,"errors":1,"signals":3} ; fichier inchangé ; C4, C5 : idem
```

**I5 — S et D, mode individuel** :

```
base, e1c S1 : fichier "A-1;Premier / A-2;Ligne ignorée / A-2;Nouvelle" ; S2 analyse : ligne 3 linked/update Titre « Nouvelle » → « Ligne ignorée » ; ligne 4 error « en double » ; S2 objets [["A-1","Premier"],["A-2","Ligne ignorée"]]
e1d S1 : ligne 4 error « La référence A-2 que recevrait l’objet créé figure déjà à la ligne 3 du fichier : rien n’est créé pour cette ligne. … » ; rien de créé ; S2 (ligne 3 non ignorée) : A-2 « Ligne ignorée », A-3 « Nouvelle », fichier sans doublon ; S3 : unchanged
base, e1c D1 : ligne 2 linked/update Titre « Premier » → « Copie modifiée à la main » ; application {"toProject":1,...,"errors":1} ; objet A-1 « Copie modifiée à la main »
e1d D1, D2 : lignes 2 et 3 error « Référence « A-1 » en double : lignes 2, 3. Aucune de ces lignes n’est rapprochée d’un objet ; rien n’est écrit pour elles. … » ; objet A-1 « Premier »
```

**I6 — Annexe C, Alpha** :

```
tous les arbres : R2 réalignement effectué ; R3 objet créé ABSENT ; liens A-1 (présent), A-2 (absent) ; historique 2 → 0 ; trace 1 ; copies précédentes 1
base, e1da : R4 analyse refusée (« élément introuvable : seule une permission sur tout l’espace s’applique ») ; R5 (service) : base : new_in_file create « Référence « A-2 » inconnue » ; e1da : new_in_file signal (lien orphelin)
e1c, e1d : R4 analyse permise ; R6 application {"toProject":1,"toFile":0,...,"signals":1} ; objets recréés : []
```

**I7 — Non-régression et types (v5)** : 46 fichiers, 441 essais verts sur `e1da` et `e1d` seuls ; 47 fichiers, 264
essais de plus sur `e1d` ; contrôle de types vert.

**I8 — Chevauchements** : `node scripts/controle/check-overlaps.mjs --chantier M --base HEAD` → code 2, « Verdict :
vérification incomplète », sept branches introuvables (QA, FORMATS, ODB-PACK, ODB, DATA, IDENTITE, AUDIO), cinq
`UC_PARTAGE` (UC-30, UC-31, UC-39, UC-40, UC-41). Même résultat à `c502f493` (`chevauchements-M.txt`). Le script
n'écrit aucun fichier ; `git status` vide après.

## Annexe J — Sondes de la v6 (2026-10-17, `c502f493`)

Arbres : `git archive c502f493` sous `/dev/shm/cf-v6-revision/{base,e1da,e1a6}` ; `node_modules` : dossier de liens
vers les paquets du dépôt ; configuration `vitest.sonde.config.mts` (cache et `TMPDIR` sous `/dev/shm/cf-v6-revision/`).
Commande type : `npx vitest run --config vitest.sonde.config.mts tests/integration/sondes/ tests/unit/sondes/
--reporter=verbose --silent=false`. `e1da` = `patch-e1d.py` ; `e1a6` = `patch-e1d.py` puis `patch-e1a6.py` (le script
rejoué sur une copie neuve de `e1da` redonne `e1a6` octet pour octet). Sources : `p6.test.ts`, `q6.test.ts`,
`f6.test.ts`, `m6.test.ts`, `e6.test.ts`, `pp6.test.ts`, `cf-e1a6.unit.test.ts`. Sorties : `sorties-tete-pqfs.txt`,
`sorties-v6-{base,e1da,e1a6}.txt`, `out-e6-*.txt`, `out-pp6-*.txt`, `sorties-finales-sondes-e1a6.txt`,
`sorties-sondes-v5-*.txt`, `sorties-e1d6.txt`, `non-regression-e1a6-finale.txt`. Écarts : `v6-sur-tete.diff`, `v6-sur-v5.diff`. Tout dans
`…/scratchpad/conception/v4/sondes-connecteurs-familles-v6/`.

**J1 — P6** (deux postes ; analyse et application confirmées sur B) :

```
base, e1da P3-B : ligne 3 matched/update « Première synchronisation : ligne rapprochée de A-2 par sa référence. », « Ligne reliée à A-2 par sa référence. » ; Titre « Objet ordinaire de Bob » → « Ligne ajoutée par Camille sur A »
base, e1da P4 : B : A-2 « Ligne ajoutée par Camille sur A » ; point : A-2 « Objet ordinaire de Bob » ; historique B : [["created","Bob"],["updated","Bob"]]
e1a6 P3-B : ligne 3 matched/signal, decision keep, allowed ["keep","link"] ; « La ligne 3 n’est reliée à aucun objet par cette connexion. Sa référence A-2 est celle de l’objet « Objet ordinaire de Bob » (créé par Bob). Rien n’est écrit par défaut : … » ; « Si vous la reliez : Titre de l’objet « Objet ordinaire de Bob » → « Ligne ajoutée par Camille sur A ». »
e1a6 P3-B application : {"toProject":0,"toFile":0,"unchanged":1,...,"signals":1} ; P4 : B et point : A-2 « Objet ordinaire de Bob » ; historique B : [["created","Bob"]]
```

**J2 — Q6** (deux postes ; politique sur A) :

```
base, e1da Q2 run : {"applied":true,"reasons":[],"rows":[[2,"linked","unchanged","A-1",[]],[3,"matched","update","A-2",["Première synchronisation : …","Ligne reliée à A-2 par sa référence."]]]} ; A : A-2 « Ligne ajoutée par Bob sur B » ; point : A-2 « Objet ordinaire de Camille »
e1a6 Q2 run : {"applied":false,"reasons":["Rien à synchroniser."],"rows":[...,[3,"matched","signal","A-2",["La ligne 3 n’est reliée à aucun objet …","Si vous la reliez : …"]]]} ; A et point : A-2 « Objet ordinaire de Camille »
```

**J3 — E6** (deux espaces individuels, un fichier) :

```
tous E6 fichier : "Référence;Titre\r\nA-1;Premier\r\nA-2;Ligne de Camille\r\n"
base E6 analyse de Bob, ligne 3 : matched/update, allowed [] ; « Première synchronisation : ligne rapprochée de A-2 par sa référence. » ; note « Première synchronisation : le fichier est maître de ce champ. » ; objet de Bob après : {"ref":"A-2","title":"Ligne de Camille"}
e1da : objet de Bob après : {"ref":"A-2","title":"Ligne de Camille"}
e1a6 : matched/signal, keep, allowed ["keep","link"] ; objet de Bob après : {"ref":"A-2","title":"Objet de Bob"}
```

**J4 — M6** (cas légitime : objet répliqué « Objet partagé », ajouté au fichier par A, reconnu par B) :

```
base M2-B : ligne 3 matched/unchanged, allowed [] (relié par défaut) ; M3 : choix link refusé : VALIDATION « Invalid option: expected one of "create"|"skip"|"add"|"keep"|"restore_row"|"delete_item"|"unlink"|"remove_row" »
e1a6 M2-B : ligne 3 matched/signal, keep, allowed ["keep","link"] ; application {"signals":1}
e1a6 M3-B (choix link) : matched/unchanged « La ligne 3 est reliée par votre choix à l’objet « Objet partagé » (A-2) (créé par Camille). Vérifiez qu’elle le désigne : … » ; application {"unchanged":2}
e1a6 M4-B : ligne 3 linked/unchanged ; objet intact
```

**J5 — F6** (équipe, un poste, rôle sans `items.transition`) :

```
base F1 : application {"toProject":1,"toFile":1,"unchanged":1,"errors":1} ; objets A-1, A-2 « Ligne à faire » ; fichier "…A-2;Ligne en cours;En cours\r\nA-2;Ligne à faire;À faire\r\n" ; F6 clés ["A-1","A-2","A-2"]
e1da F1, F2, F3 : application refusée « La référence A-2 figurerait sur plusieurs lignes du fichier après l’application : rien n’a été modifié. Relancez l’analyse. » ; F6 issues ["refused","refused","refused"]
e1a6 F1 : ligne 3 error « Écriture refusée pour le compte « Bob » : … (items.transition) … » ; ligne 4 error « La référence A-2 que recevrait l’objet créé figure déjà à la ligne 3 du fichier : rien n’est créé pour cette ligne. Retirez ou corrigez la ligne 3, puis relancez l’analyse. » ; application {"toProject":0,"toFile":0,"unchanged":1,"errors":2} ; F6 clés ["A-1","A-2"] ; issues ["applied","applied","applied"]
```

**J6 — PP6** (première synchronisation de B après l'écriture de A ; témoin) :

```
base PP4-B : first ; ligne 3 matched/update « Première synchronisation : ligne rapprochée de A-2 par sa référence. » ; application {"toProject":1} ; PP5 : B : A-2 « Ligne ajoutée par Camille sur A » ; point : « Objet ordinaire de Bob » ; historique B : created Bob, updated Bob
e1a6 PP4-B : même chose ; message « Première synchronisation : ligne rapprochée de A-2 (« Objet ordinaire de Bob », créé par Bob) par sa référence. »
```

**J7 — Unitaires `cf-e1a6.unit.test.ts`** (`[ligne, genre, état, référence, objet, fichier, lien, décision, choix]`) :

```
e1a6 U-I1 [[2,"linked","unchanged","A-1",null,null,"set",null,""],[3,"matched","signal","A-2",null,null,null,"keep","keep|link"]]
e1a6 U-I2 [[2,"linked","unchanged","A-1",null,null,"set",null,""],[3,"matched","update","A-2","update",null,"set","link","keep|link"]]
e1a6 U-I3 [[2,"matched","update","A-2","update",null,"set",null,""]]   (première synchronisation : inchangé)
e1a6 U-Pol {"allowed":false,"reasons":["1 ligne(s) sans lien reliée(s) à un objet par leur référence : premier rapprochement, à confirmer."]} {"allowed":true,"reasons":[]}
e1a6 U-Wa [[2,"linked","error","A-3",null,null,null,null,""],[3,"linked","signal","A-2",null,null,null,"keep","keep"]] ; clés fixes [["A-2",2],["A-3",3]]
Bilan : base et e1da : I1, I2, Pol, W-annulé rouges, I3 vert ; e1a6 : 5 verts.
```

**J8 — CF-E1a v6 avec CF-E1b** (arbre `e1d6`) :

```
toutes les sondes : Test Files 19 passed (19) ; Tests 30 passed (30)
Z collab Z1 application {"toProject":0,"toFile":0,"unchanged":1,...,"signals":2} ; Z4 objet de Camille sur B {"ref":"A-2","title":"Créé sur A (X)"} ; historique [["created","Camille"]] ; Z5 fichier "A-1;Avant équipe / A-2;Créé sur A (X)"
H1 collab et groupes Y1 : objet de Camille sur B et au point « Créé sur A (X) » ; historique B : created Camille
réalignement Alpha R4 : analyse permise ; ligne orpheline new_in_file/signal ; R6 : objets « Créé par le connecteur sur B » recréés : []
```

**J9 — Non-régression et types (v6)** :

```
e1a6 : Test Files 1 failed | 97 passed (98) ; Tests 1 failed | 744 passed (745) ; échec : connectors-guards EC-58 « Test timed out in 20000ms » (charge moyenne 12,8 à 20,8)
connectors-guards seul : e1a6 6 898 ms, vert ; base 9 725 ms, vert (deux autres mesures : e1a6 11 290 ms, base 10 201 ms)
toutes les sondes sur e1a6 : Test Files 19 passed (19) ; Tests 30 passed (30)
tsc -p tsconfig.node.json et tsc -p tsconfig.web.json sur e1a6 : 0 erreur hors tests/integration/sondes/ (les 5 erreurs restantes viennent des gabarits de sonde, comparaisons de rôles constants)
```

## Annexe K — Sondes de la v7 (2026-10-17, `c502f493` puis `5b755ca9`)

Arbres : `git archive` sous `/dev/shm/cf-v7-revision/` (en-tête). Configuration `vitest.sonde.config.mts` (cache et
`TMPDIR` sous ce dossier). Commande type : `npx vitest run --config vitest.sonde.config.mts tests/integration/sondes/
tests/unit/sondes/ --reporter=verbose --silent=false`. `e1a7g` = `tete` + `patch-e1d-v5.py` + `patch-e1a6.py` +
`patch-e1a7.py` ; `e1d7g` = `e1a7g` + `e1-connectors-access.ts` (copié en `access.ts`) + deux lignes d'`index.ts`.
Sources : `u7.test.ts`, `eu7.test.ts`, `q7.test.ts`, `f7.test.ts`, `x7.test.ts`, `x7-un-espace.test.ts`,
`r5n7.test.ts`, `cf-e1a7.unit.test.ts`, `patch-e1a7.py`. Sorties : `sorties-v7-tete-5b755ca9.txt`,
`sorties-x7-unit7-tete-5b755ca9.txt`, `sorties-unit7-tete-5b755ca9.txt`, `sorties-x7-unit7-e1a6.txt`,
`sorties-integ-{base,e1a6}.txt`, `sorties-unit-{base,e1a6}.txt`, `sorties-r5n7-{base,e1a6}.txt`,
`sorties-sondes-e1a7-final.txt`, `sorties-r5n7-5000-e1a7-final.txt`, `non-regression-e1a7-final.txt`,
`types-e1a7-final.txt`, `sorties-sondes-e1d7-final.txt`, `sorties-x7-un-espace-tete.txt`,
`comparaison-sondes-v5-v6-*.txt`, `chevauchements-M.txt`, le premier passage dans `premier-passage-c502f493/` et le
dernier dans `tete-a0d77cd4/`.
Écarts : `v7-sur-tete.diff`, `v7-sur-v6.diff`. Tout dans `…/scratchpad/conception/v4/sondes-connecteurs-familles-v7/`.

**K1 — U7** (deux postes, point réel ; référence inconnue écrite par B ; politique sur A) :

```
tete U2 run A : {"applied":true,"reasons":[]} ; lignes 3 et 4 new_in_file/create (« Référence « A-3 » inconnue pour ce type … », « Réécriture … »)
tete U2 A : [["A-1","Avant équipe"],["A-2","Ligne de Bob"],["A-3","Objet ordinaire de Bob"]] ; fichier A-1 / A-2 Ligne de Bob / A-3 Objet ordinaire de Bob
tete U4 analyse de B : lignes 3 et 4 linked/update, allowed [] ; U4 objet ordinaire de Bob sur B : {"ref":"A-2","title":"Ligne de Bob"} ; historique : [["created","Bob"],["updated","Bob"]]
tete U3 et U5 A : … ["A-3","Objet ordinaire de Bob"],["A-4","Objet ordinaire de Bob"] (doublon)
e1a7g U2 run A : {"applied":false,"reasons":["Rien n’est écrit : 2 ligne(s) signalée(s) attendent votre choix ou une correction du fichier (ligne 3, ligne 4). Ouvrez « Analyser la synchronisation » pour choisir."]}
e1a7g U2 A : [["A-1","Avant équipe"]] ; fichier inchangé ; U3 A : [["A-1","Avant équipe"],["A-2","Objet ordinaire de Bob"]]
e1a7g U4 objet ordinaire de Bob sur B : {"ref":"A-2","title":"Objet ordinaire de Bob"} ; historique : [["created","Bob"]]
e1a7g U5 : ligne 3 new_in_file/signal keep|create ; ligne 4 matched/signal keep|link ; A sans doublon
```

`e1a6` : comme `tete` (U7 rouge : `applied: true`).

**K2 — EU7, X7, X7-un-espace** :

```
tete EU2 espace 2 : [["A-1","Premier"],["A-2","Ligne de Camille"],["A-3","Objet de Camille"]] ; EU3 objet de Camille : {"ref":"A-2","title":"Ligne de Camille"}
e1a7g EU2 espace 2 : [["A-1","Premier"]] ; fichier inchangé ; EU3 objet de Camille : {"ref":"A-2","title":"Objet de Camille"}
tete X1-D : D-1 créé (première synchronisation de l'espace 2) ; X2-A : A-2 créé ; X2-D : D-2 ; X3-A : A-3 ; X3-D : D-3 ; « X7 objets créés au total : 6 »
e1a6 : « X7 objets créés au total : 6 » ; premier prototype v7 (préfixe du type seul) : 6
e1a7g X1-D : D-1 créé à la confirmation (chemin 4) ; X2-A analyse : [[2,"new_in_file","signal","keep|create"],[null,"missing_in_file","signal",…]] ; « X7 objets créés au total : 2 »
tete X7-un-espace seconde connexion : [{"message":"Ce fichier est déjà utilisé par la connexion « Actions » : un fichier n’appartient qu’à une connexion."}]
```

**K3 — Unitaires `cf-e1a7.unit.test.ts`** (`[ligne, genre, état, référence, objet, fichier, lien, décision, choix]`) :

```
e1a7g U-I4 [[2,"linked","unchanged","A-1",…],[3,"new_in_file","signal",null,null,null,null,"keep","keep|create"],[4,"new_in_file","signal",…,"keep","keep|create"]]
e1a7g U-I5 [3,"new_in_file","create",null,"create","fill","fromItem","create","keep|create"] « Ligne 3 créée par votre choix. … »
e1a7g U-I6 lignes « T-9 », « A-03 », « PROJ-12 » : create|skip, création par défaut (témoin, vert partout)
e1a7g U-I7 (première synchronisation) [2,"new_in_file","create",…,"create|skip"] « Première synchronisation : la référence A-3 a la forme … »
e1a7g U-I8 [3,"new_in_file","signal",…,"keep","keep|create"] « … D-4 : elle a la forme des références du type « Décision », pas de ce type (« Action ») … »
e1a7g U-Pol7 filet : {"allowed":false,"reasons":["1 création(s) pour une référence inconnue ici, …"]} ; signalées : « Rien n’est écrit : 2 ligne(s) signalée(s) … (ligne 3, ligne 4) … » ; sans ligne signalée : « Rien à synchroniser. » ; création ordinaire : allowed
e1a7g U-R4n n=4997 : plan 137 à 203 ms ; réécritures retenues 4997 ; ligne 3 : « … La ligne 4 ne peut pas non plus être réécrite : la ligne à corriger est la ligne 5000. »
e1a7g U-R5n n=4998 : contrôle 15 à 27 ms ; erreurs 2 (lignes 3 et 5001) ; créations 4997 ; ligne 3 : « … figure aujourd’hui à la ligne 4 du fichier, que cette application crée ou réécrit : rien n’est créé pour cette ligne cette fois. Relancez l’analyse après l’application. »
e1a6 U-R4n : plan 4 546 à 6 095 ms ; message sans ligne d'origine ; U-R5n : settleCreations absente
tete et e1a6 : unitaires 7 rouges sur 8 (I6 vert, témoin), X7 rouge ; base (version à 7 essais, sans I8) : 6 rouges sur 7
```

**K4 — R5n7** (service, un poste, rôle « Partiel », dernière ligne refusée à la simulation) :

```
base  n=400 : 280 ms ; 400 créations ; 1 erreur (ligne 403) → doublon A-401 écrit ; n=4998 : 2 913 ms, doublon écrit
tete  n=400 : 319 ms ; même comportement
e1a6  n=25 : 190 ms, 26 erreurs ; n=400 : 17 541 ms, 401 erreurs, chaque motif renvoie à la ligne suivante
e1a7g n=25  sans choix : 13 ms ; 1 erreur (ligne 3, « … qui attend votre choix … ») ; 25 lignes signalées ; avec choix : 25 ms
e1a7g n=400 sans choix : 53 ms ; avec choix : 181 ms ; 2 erreurs (lignes 3, 403 ; ligne 3 : « … que cette application crée ou réécrit … ») ; 399 créations
e1a7g n=4998 sans choix : 328 ms ; 1 erreur ; 4 998 signalées ; avec 4 999 créations choisies : 1 184 ms ; 2 erreurs (lignes 3, 5001) ; 4 997 créations
arbre intermédiaire e1a7f (charge 8 à 9) : n=400 : 59 et 208 ms ; n=4998 : 487 et 1 670 ms
```

**K5 — Sondes v5 et v6 rejouées** : `e1a7g` donne les sorties de `e1a6` (lignes triées, identifiants et chemins
masqués), sauf le texte du motif de R5 (C3, C4, C5, F1, F2, F3) et la sonde S (ligne 3 « à revoir » par R3 d ; S2 et
S3 : objets `[["A-1","Premier"]]`, fichier inchangé, ligne 4 en erreur). Toutes vertes sur `e1a7g` et `e1d7g`.

**K6 — Non-régression, types, CF-E1b** :

```
e1a7g (5b755ca9) : Test Files 98 passed (98) ; Tests 745 passed (745) ; toutes les sondes : 25 fichiers, 46 essais verts
premier passage e1a7 (c502f493) : 744 passed, EC-58 « Test timed out in 20000ms » (charge 15 à 18) ; seul : vert 10 487 ms (base 10 196 ms)
tsc -p tsconfig.node.json et tsconfig.web.json sur e1a7g : 0 erreur hors tests/integration/sondes/ (5 erreurs des gabarits de sonde)
e1d7g : Test Files 22 passed (22) ; Tests 40 passed (40) ; R4 analyse permise ; Z4 objet de Camille {"ref":"A-2","title":"Créé sur A (X)"}
```

**K7 — Premier passage, à `c502f493`** : un premier prototype limitait R3 d au préfixe du type. U7, EU7, Q7, F7, R5n7,
R4n, R5n y étaient verts ; X7 a montré qu'il ne suffisait pas (six objets en trois tours). R3 d a été étendue aux
préfixes de tous les types de la méthode, puis tout a été rejoué à `5b755ca9` (K1 à K6).

**K8 — Dernier passage, à `a0d77cd4`** (`/dev/shm/cf-v7-revision2/` ; sorties dans `tete-a0d77cd4/`) :

```
e1a7 (v7) : toutes les sondes : Test Files 25 passed (25) ; Tests 46 passed (46)
e1d7 (v7 et CF-E1b) : Test Files 25 passed (25) ; Tests 46 passed (46) ; R4 analyse après réalignement : problèmes [] ; Z4 objet de Camille sur B {"ref":"A-2","title":"Créé sur A (X)"}
tete : Tests 15 failed | 3 passed (18) : U7, EU7, Q7, F7, X7, P6, E6, R5n7 (n=400) et I4, I5, I7, I8, Pol7, R4n, R5n rouges ; I6, annexe A (constat), X7-un-espace verts
e1a7, non-régression : Test Files 100 passed (100) ; Tests 762 passed (762)
tsc -p tsconfig.node.json et tsconfig.web.json sur e1a7 : 0 erreur hors tests/integration/sondes/ (5 au total, gabarits de sonde)
```

---

## Annexe L — Rappel de la révision v7 (2026-10-17)

Texte de l'en-tête de la v7, gardé pour mémoire (arbres d'essai, sondes, dossiers). Les chemins `/dev/shm/` sont retirés ; les sources et sorties sont sous `…/scratchpad/conception/v4/sondes-connecteurs-familles-v7/`.

Révisée le 2026-10-17, en lecture seule, sur `claude/cool-curie-c6snmd`, tête `a0d77cd4` (v6 relue à `c502f493`).
Entre `c502f493` et `a0d77cd4`, cinq commits, arrivés pendant la révision :

- `5b755ca9` (21:21) : intégration de `sync-finance-portefeuille` (T6 de `sync-documents`) — `finance/**`,
  `portfolio/**`, `sync/{service,index}.ts`, `sync-server/authority.ts`, `core/sync/conflicts.ts`, contrat `finance.ts`,
  trois écrans, essais, documents, registre ;
- `f12c67eb` (21:54) : intégration de `fuites-preparation-divergences` — `access/service.ts`, `documents/service.ts`,
  `meetings/service.ts`, essais ;
- `e034ecd4` (22:08) : registre ; chantiers `realign-copie-chaque-cycle` (constat CS-1, `sync/service.ts`) et
  `fuites-historique-listes` (`access/service.ts`) lancés ;
- `90850a5c` (22:25) : intégration de `fuites-message-fournisseur` et de `realign-magasin-sauvegardes`
  (`providers/**`, `core/providers/**`, `sync/realign.ts`, `sync/station.ts`, essais) ; `a0d77cd4` (22:25) : registre.

Aucun ne touche les connecteurs : `git diff --stat c502f493..a0d77cd4 -- src/backend/modules/connectors
src/core/connectors src/core/contracts/api/connectors.ts src/renderer/features/connectors src/core/access
src/backend/modules/core src/core/sync/protocol.ts` est vide. Les numéros de ligne du code des connecteurs valent pour
toutes ces têtes ; `projectOfEntity` est passé à `access/service.ts:293`. Dans le registre, à `a0d77cd4` : CH-39 : 528 ;
CH-78 : 536 ; CH-86 : 544 ; `acces-resume-projet` : 387-393.

Aucun fichier du dépôt n'a été modifié (`git status` vide avant et après). Aucun `git fetch`. Les essais ont tourné
dans des arbres `git archive` sous `/dev/shm/cf-v7-revision/` :

- à `c502f493` : `base` (code de la tête relue) ; `e1a6` (CF-E1a v6 : `patch-e1d-v5.py` puis `patch-e1a6.py` ; écart
  identique, lignes triées, à `v6-sur-tete.diff`) ; un premier `e1a7` et `e1d7`, où R3 d ne visait que le préfixe du
  type (annexe K, K7) ;
- à `5b755ca9` : `tete` ; `e1a7g` (CF-E1a v7 finale : les trois scripts, dont `patch-e1a7.py`) ; `e1d7g` (`e1a7g`
  plus le prototype de CF-E1b). Deux arbres intermédiaires (`e1a7f`, `e1d7f`) ont précédé un dernier ajustement des
  motifs de R5 (motif écrit après le recalcul de R4) ; mêmes résultats, hors ces motifs (`intermediaire-e1a7f/`) ;
- à `a0d77cd4`, sous `/dev/shm/cf-v7-revision2/` : `tete`, `e1a7` et `e1d7` (mêmes scripts ; écart identique, lignes
  triées, à `v7-sur-tete.diff`) : dernier passage complet (annexe K8).

`TMPDIR`, les caches de Vitest et `node_modules` (dossier propre de liens vers chaque paquet du dépôt) étaient sous ce
dossier ; le fichier temporaire de Vite s'y est écrit. Le dossier `node_modules/.vite-temp` du dépôt a changé d'heure
(21:54) : d'autres sessions ont un `node_modules` qui est un lien vers celui du dépôt ; rien n'y est suivi par git. Les deux
dossiers `/dev/shm/cf-v7-revision/` et `/dev/shm/cf-v7-revision2/` sont retirés à la fin. Sources, écarts et sorties :
`/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/sondes-connecteurs-familles-v7/`.
Sondes des versions précédentes : `…/scratchpad/conception/v4/sondes-connecteurs-familles-v6/`,
`…/scratchpad/conception/v3/sondes-connecteurs-familles-v5/` et `-v4/`, `…/scratchpad/conception/v2/sondes-connecteurs-familles*/`,
`…/scratchpad/relecture-cf-v6/` (sondes U6, EU6 et R5n de la relecture), `…/scratchpad/relecture-cf-v5/`,
`…/scratchpad/rv-cf3-sondes/` et `…/scratchpad/rv-cf5-sondes/`.

## Annexe — dernière relecture d'architecte de la v7 (2026-10-17), texte reçu

*Traitée au §8.4 (défaut majeur : R3 h, limite écrite, essais X7m ; deux défauts mineurs). Le verdict ci-dessous vaut pour la v7. La v8 a été relue ensuite (texte en annexe M, réponses au §8.5), puis la v9 (texte en annexe N, réponses au §8.6).*

Verdict : non approuvée.

- **major** — Le chemin 3 (référence écrite ailleurs, inconnue ici, créée par défaut et par politique, cellule réécrite) n'est fermé que si les deux espaces ont la même méthode. Il reste ouvert entre deux espaces dont les méthodes ont des préfixes différents, ce que la fiche ne dit nulle part. Cause : R3 d construit sa forme « Project OS » à partir des seuls préfixes de la méthode locale (`refShape`, `def.objectTypes[].refPrefix`, patch-e1a7.py). Une référence écrite par un espace qui utilise une autre méthode est donc traitée comme l'identifiant d'un autre outil (R3 e) : création par défaut, cellule réécrite, et cela aussi par politique, puisque le filet de `policyVerdict` exige `allowed.includes('keep')`. Sondes de relecture rejouées sur la tête `a0d77cd4` et sur CF-E1a v7 (patch identique à `v7-sur-tete.diff`), rouges dans les deux arbres. (a) X7m cas 4, deux méthodes fournies : l'espace 1 utilise « phases », type Livrable (L) ; l'espace 2 utilise « simple », type Action (A). La politique de l'espace 2 (toProject, toFile, createItems) rend `connectors.run` → `applied: true, reasons: []`. Elle crée « Premier » et « Objet de Camille » à partir des lignes L-1 et L-2 de l'espace 1 et réécrit leurs références (fichier : A-2, A-1, A-3). Dans l'espace 1, les objets L-1 et L-2 deviennent « disparus du fichier », avec « Supprimer l'objet » parmi les choix, et les trois lignes sont « à revoir ». (b) X7m cas 3 : même résultat sous politique avec une méthode importée par `methods.importDefinition` (T, J, K) face à « simple ». (c) X7m cas 1, même type Action des deux côtés, méthode importée face à « simple » : 6 objets en 3 tours par défaut, exactement la boucle X7 que la fiche dit fermée. Affirmations fausses ou trop larges qui en découlent : §0 (« chemins 1 à 3 fermés … X7 ») ; §1.3 (« seule la forme (préfixe d'un type de la méthode, tiret, nombre) les sépare ») ; §2.11 « Pourquoi les préfixes de tous les types » et « Pourquoi tous les modes » ; §2.16 (« un poste ne réécrit jamais par défaut ni par politique une référence de forme Project OS qu'il ne connaît pas ») ; faits de D-CF-6 (« ferme les chemins 1 à 3 »), donc présentés faux au propriétaire ; critère « Terminé » de CF-E1a ; §6. Le §2.17 ne contient pas cette limite et aucun essai prévu ne la couvre. Correction attendue, choix technique de M sans décision du propriétaire : au minimum, fermer la voie de la politique. Hors première synchronisation, toute création `new_in_file` dont la cellule porte un identifiant non vide qui serait réécrit doit donner une raison « à confirmer » dans `policyVerdict`. Le défaut sous confirmation ne change pas, et le témoin I6 reste valable. Il faut aussi écrire la limite qui reste sous confirmation (création montrée avec « Réécriture … »), ajouter les essais X7m (cas 3 et 4 rouges à la tête et avec la v7) et corriger les phrases citées et les faits de D-CF-6. Il faut enfin envisager le réglage du §5, point 16. Sources et sorties : …/scratchpad/relecture-cf-v7/x7m.test.ts, sorties-x7m-tete.txt, sorties-x7m-e1a7.txt.
- **minor** — Défaut mineur 3.1 traité seulement pour les lignes `signal` ; les lignes en erreur restent masquées sous politique, et CF-E1a en ajoute (création annulée par R5, doublon R2 a). `run` applique dès que `policyVerdict` n'a aucune raison : `nothingToDo` est faux à cause de la ligne en erreur, et `policyVerdict` ne regarde pas les erreurs. Sonde U7b (U7 prolongée, CF-E1a v7) : Camille ajoute une ligne sans référence. Sa création est annulée par R5 (« La référence A-3 … figure déjà à la ligne 3 du fichier, qui attend votre choix … Décidez d'abord de la ligne 3 »). Pourtant `connectors.run` rend `applied: true, reasons: []`, rien n'est écrit, et l'écran dirait « Synchronisation appliquée selon la politique : 0 ligne(s) … » (`ConnectionAccess.tsx:160-163`). Le `pendingRows` de CF-E0 ne compte que les lignes `signal` : la ligne de Camille n'est citée nulle part. Correction : compter aussi les lignes `error` dans `pendingRows`, dans le compte rendu de la politique et dans la raison « Rien n'est écrit » ; ajouter le cas à `connectors-lignes-signalees.spec.ts`.
- **minor** — En équipe, avant CF8, le §2.11 (« Pourquoi un choix et pas un refus ») affirme : « une ligne écrite par un autre poste désigne un objet qui arrivera par la synchronisation ; après réception, la ligne devient un rapprochement par référence ». C'est faux pour un objet créé par le connecteur de l'autre poste : il reste local (E1) et n'arrive jamais. U7 le montre déjà (la ligne 3 reste « à revoir »). De plus, comme les compteurs des postes suivent le point, cette ligne bloque sur l'autre poste la création suivante dont la référence prévue est la sienne (U7b : nouvelle ligne de Camille en erreur). Le motif de R5 propose alors « créer ou relier son objet », alors que relier est impossible. Cette conséquence manque au §2.17 et à la description de l'option A de D-CF-6. Correction : écrire la limite, ne pas proposer « relier » quand aucun objet ne porte la référence, et compléter les faits de D-CF-6. Sources : …/scratchpad/relecture-cf-v7/u7b.test.ts, sorties-u7b-e1a7.txt.

## Annexe M — Relecture d'architecte de la v8 (2026-10-19), texte reçu

*Texte retrouvé en v10 dans la transcription de l'agent relecteur (sortie structurée, onze défauts), recopié sans changement. Traitée au §8.5. Le §8.5 numérote ses réponses dans un autre ordre que les défauts : majeurs 1 et 2 ; puis X7m, R3 h, CF-T, ambiguïtés, citations, CF6, minimum, document de décision, fichiers chauds.*

Verdict : non approuvée.

- **major** — Les trois premières tranches, qui seront lancées en premier, ne sont pas indépendantes : CF-E0 dépend en fait de CF-E1a. L'e2e de CF-E0 `tests/e2e/connectors-lignes-signalees.spec.ts` (fiche l. 1211-1213, et §8.4 l. 3034) doit montrer une « ligne nouvelle sans référence dont la création est annulée par R5 (U7b) ». Or R5 n'existe qu'avec CF-E1a. À la tête, cette ligne est simplement créée et aucune ligne en erreur n'apparaît. L'essai ne peut donc ni être rouge puis vert dans CF-E0, ni passer avant l'intégration de CF-E1a. Cela contredit « Dépendances : aucune » (l. 1842) et « CF-E1a, CF-E0 et CF-C en parallèle » (l. 2161). Il y a aussi un couplage caché : le message « Rien à écrire … ou en erreur » de `SyncPanel.tsx:159` n'est affiché que si `nothingToDo` est vrai. Or `nothingToDo` est faux dès qu'une ligne est en erreur (`service.ts:1095`, statuts permis : unchanged, signal, skip). Ce message n'est donc atteignable que si CF-E1a change cette condition, ce que la fiche ne dit pas clairement. Correction : utiliser dans CF-E0 une erreur qui existe à la tête (seconde ligne « en double », `spreadsheet.ts:371`, ou un refus d'accès), et déplacer le cas U7b dans CF-E1a, ou bien déclarer CF-E0 après CF-E1a.
- **major** — CF-W (moteur) est déclarée « prête » (§3.1 l. 1726, §3.5 groupe 2) alors que la création d'un enregistrement chez l'outil n'est pas conçue. Le descripteur prévoit `write.create?` (l. 1548-1550), mais rien ne dit comment l'identifiant attribué par l'outil (réponse d'un POST REST) est lu, ni comment le lien est rangé sous cette clé. Sans cette clé, l'analyse suivante voit l'enregistrement créé comme une ligne nouvelle de la source (identité « identifiant distant exact, jamais par titre ni par référence », l. 704) : elle propose d'en créer l'objet, puis l'objet de nouveau chez l'outil. C'est une boucle de doublons comme X7, et elle est irréversible depuis Project OS puisqu'il n'y a « jamais de suppression distante » (l. 1553). Le comportement des objets Project OS absents de la source n'est pas fixé non plus. Le planificateur n'en produit aucun en mode entrant (`spreadsheet.ts:462`, `incoming ? [] : typeItems`). En mode fichier, il les ajoute par défaut (décision `add`, l. 464-465). Ce défaut contredirait « passer à both sans choisir de maître n'écrit rien chez l'outil » (l. 1546). Aucun essai de CF-W ne couvre la création (l. 1567-1570, 2074-2075). L'attribution des fichiers est aussi incomplète. `spreadsheet.ts` est absent des fichiers de CF-W et du §3.4 (l. 2126 : « CF-E1a → CF1a »). `sources/carddav.ts` est écrit par CF3 (rempli) et par CF-W (écriture), qui sont parallèles au point 5 de l'ordre (l. 2170-2171), sans ordre au §3.4. Enfin, l'écriture CardDAV a besoin de l'ETag lu par CF3, mais CF3 n'est pas une dépendance de CF-W. Correction : limiter CF-W v1 aux mises à jour, ou bien spécifier la lecture de l'identifiant créé et le lien rangé dans la même transaction, avec `skip` par défaut pour les objets absents de la source et un essai « création puis nouvelle analyse = relié, inchangé, aucun doublon ». Compléter aussi les fichiers et l'ordre.
- **minor** — Le cas 2 de X7m est mal rapporté, alors qu'il porte la marque [V]. La fiche dit « Cas 2 … : même effet » (l. 394), « idem » pour `e1a7` au tableau du §1.4 (l. 509), et les cas 1 et 2 deviennent des « témoins de limite (vert avant et après) » (l. 1008, l. 1794). Le résumé du rapport dit aussi « X7m cas 1 et 2 : la boucle reste possible ». Les sorties montrent autre chose. À la tête : 6 objets (`sorties-x7m-tete.txt` l. 92). Avec CF-E1a v7 : 2 objets, et l'essai est vert (`sorties-x7m-e1a7.txt` l. 92 et 115). La raison : la méthode « phases » a un type Action de préfixe A, donc R3 d laisse « A-1 » « à revoir ». C'est le « seul vert » que la fiche cite pourtant l. 396. Un témoin « vert avant et après » est donc impossible pour le cas 2 avec une attente utile. La condition réelle de la limite est « la méthode de l'espace qui lit n'a aucun type du préfixe écrit », et non « méthodes de préfixes différents » (§0 l. 67-69, §2.17 l. 1438, §5 point 16).
- **minor** — Le chemin de l'indicateur de R3 h jusqu'à la politique n'est pas spécifié. R3 h repose sur un « indicateur interne `replacesId` » (l. 1005, 1102). Or `policyVerdict` ne reçoit que l'analyse publique (`policy.ts:22`, type `Pick<ConnectorAnalysis…>` ; `service.ts:530-532` passe `full.public`). Le type public `ConnectorSyncRow` (`contracts/api/connectors.ts:395-415`) ne porte ni `fileOp` ni l'identifiant d'origine. Le filet v7 lisait un champ public (`allowed.includes('keep')`, `v7-sur-tete.diff` l. 116). Il faut donc soit ajouter un champ au contrat partagé, ce qui contredit « Aucune autre forme partagée ne change » (l. 1099), soit modifier `policyVerdict` et `run` pour leur passer un compte interne. La fiche doit choisir et le dire. Les fichiers listés pour R3 h (l. 1779) n'en tiennent pas compte.
- **minor** — La liste des fichiers de CF-T est incomplète. Avec une base de lien en `hmac1:`, la comparaison actuelle confronte une valeur à une empreinte (`spreadsheet.ts:612-633`, `sameValue(posV, baseV)`). Tout champ changé deviendrait alors un conflit, sauf si le planificateur compare des empreintes. Or `spreadsheet.ts` manque aux fichiers de CF-T (l. 1956-1964) et au §3.4 (l. 2126). Aucune sortie n'est définie non plus après la perte de la clé (poste restauré, coffre hors sauvegarde [H]). « Reconnexion nécessaire » (l. 1517) ne dit ni qu'une clé nouvelle est tirée, ni que les bases sont remises à zéro. Sans cela, la connexion reste inutilisable.
- **minor** — Deux ambiguïtés qui relèvent du propriétaire sont rangées parmi les points de coordination, alors que le §0 et le §4 disent « Plus aucune décision du propriétaire ouverte » (l. 103, l. 2271). (a) LDAP en écriture : D-CF-5 dit « contacts : lecture seule par défaut, deux sens activables ». La fiche fige pourtant `ldap` en lecture seule (l. 920-926, l. 1539) et renvoie la question au point 20, classé « pas du propriétaire ». (b) La recette Windows qui fait passer un connecteur à « vérifié » (point 18, l. 1656-1661) : la fiche propose la recette hébergée comme base. Or l'arbitrage du propriétaire (`DECISIONS.md:88`) confie « la recette humaine » à la machine virtuelle Windows 11, et `DELIVERY_PLAN.md:59` exige l'ouverture réelle dans Word et Excel. Ces deux points sont à présenter au propriétaire, pas à trancher par la coordination.
- **minor** — Plusieurs citations sont périmées à la tête `dfacd919`, alors que la fiche s'y dit révisée. Le registre a gagné 2 lignes vers la l. 433 depuis `a0d77cd4` : CH-39, CH-78 et CH-86 sont aux lignes 530, 538 et 546, pas 528, 536 et 544 (fiche l. 566, 1332, 1950, 2006, 2293). Le texte « seulement après une recette consignée avec le propriétaire (jamais par un chantier) » est à `status.ts:8-9`, pas 11-12 (l. 1646). Toutes les autres citations du code des connecteurs contrôlées sont exactes.
- **minor** — CF6 est déclarée « prête » sans contenu défini : « un descripteur et une entrée par fournisseur » (l. 2090-2091). Les entrées du catalogue couvrent pourtant des ressources hétérogènes : agendas, messages, OneDrive, SharePoint et Planner pour Microsoft, agendas et fichiers pour Google (`catalog.ts:102-103`). Ni la ressource, ni le type d'objet, ni le choix de passer par CalDAV ou par une API REST ne sont fixés, et CF-C ne couvre pas ce choix.
- **minor** — La fiche présente un « minimum qui couvre les six familles de R-26 » de 9,7 à 14,5 unités (l. 101-102, l. 2397). Ce minimum exclut CF8, CF3 et CF3b, que D-CF-6 = B (« avant la sortie ») et D-CF-7 (« dès la sortie ») rendent obligatoires pour la sortie. Le libellé est exact, mais il peut se lire comme un minimum de sortie. Il faut ajouter un minimum de sortie explicite.
- **minor** — Le document de décision présenté au propriétaire n'est pas corrigé. Il contient encore le fait faux de la v7 : « CF-E1a v7 ferme les chemins 1 à 3 dans les sondes » (`DECISIONS_A_PRENDRE.md:430`, et `connecteurs-familles.md:1857` dans le dépôt). La v8 ne propose aucune note de correction de ce document, alors que la relecture v7 relevait des faits « présentés faux au propriétaire ». La décision B ne dépend pas de ce fait, mais la traçabilité en a besoin.
- **minor** — Le tableau des fichiers chauds (§3.4) a d'autres trous. `sources/rest.ts` est touché par CF1a, CF5 et CF-W, mais n'est pas listé. CF-X injecte un transport simulé « dans l'échange borné (`exchange`) » (l. 1306, 1998), sans `remote.ts` dans ses fichiers et sans dépendre du port `httpFetch` de CF-R. La ligne `remote.ts` du tableau dit seulement « CF1a → CF-R ». Enfin, CF-IA figure au tableau des contrats (l. 1330) mais pas dans l'ordre du fichier de contrat (l. 2128).

Synthèse reçue :

> Fiche v8 non approuvée : deux défauts majeurs restent, et ils touchent les tranches déclarées prêtes.
>
> Défauts majeurs :
> - CF-E0 dépend en fait de CF-E1a. Son e2e exige une création annulée par R5, qui n'existe qu'avec CF-E1a. Cela contredit le lancement des trois premières tranches en parallèle.
> - CF-W est dite prête, mais la création chez l'outil n'est pas conçue. L'identifiant attribué par l'outil n'est jamais lu, ce qui ouvre une boucle de doublons irréversibles (aucune suppression distante). Aucun essai de création n'est prévu, et l'attribution des fichiers est incomplète (`spreadsheet.ts`, `sources/carddav.ts` partagé avec CF3).
>
> Ce qui tient :
> - Les douze décisions D-CF et les décisions voisines (D-SD-7, 9, 11 ; D3, D4, D6, D7, D8 ; D-UC08-2) sont citées mot pour mot. Je les ai comparées par script à `docs/DECISIONS.md`. Aucune n'est inventée ni contredite, à deux réserves près : LDAP figé en lecture seule malgré « contacts : deux sens activables », et le choix de la recette Windows. Ces deux points relèvent du propriétaire mais sont rangés en coordination.
> - Le défaut majeur de la v7 est traité sur le fond. D'après le code (`policyVerdict` et `newFileRow`, l. 778-798), R3 h ferme bien la voie de la politique dans les cas 3 et 4 de X7m, mais son indicateur `replacesId` n'atteint pas `policyVerdict` sans un ajout au contrat ou un passage par `run`. Les deux défauts mineurs (lignes en erreur, motif de R5) sont traités.
> - Les estimations sont recalculées et exactes.
> - J'ai refait la recherche P-8 : 24 branches, aucune correspondance.
> - Les citations du code des connecteurs sont exactes à la tête `dfacd919` (`spreadsheet.ts`, `service.ts`, `policy.ts`, contrats, écrans, `status.ts`, `catalog.ts`, `access`, `targets.ts`, `items.ts`).
>
> Défauts mineurs :
> - X7m cas 2 est mal rapporté : avec CF-E1a v7 il converge (2 objets, essai vert), contrairement à ce que dit la fiche.
> - CF-T omet `spreadsheet.ts` et ne définit aucune sortie après la perte de la clé.
> - Citations du registre décalées de 2 lignes ; `status.ts:11-12` au lieu de 8-9.
> - CF6 sans contenu défini.
> - Le « minimum » présenté omet CF8, CF3 et CF3b, obligatoires pour la sortie.
> - `DECISIONS_A_PRENDRE.md:430` garde le fait faux de la v7.
> - Le tableau des fichiers chauds a des trous.
>
> Relecture en lecture seule ; `git status` vide.


## Annexe N — Relecture d'architecte de la v9 (2026-10-19), texte reçu

*Clé « connecteurs-familles » de `relectures.json`, recopiée sans changement. Traitée au §8.6.*

Verdict : non approuvée.

- **major** — Le « minimum de sortie » et l'« ensemble recommandé » (§0 l. 115-117, §7 l. 2525-2527) contredisent des décisions et des textes confirmés du propriétaire. (a) Le sous-lot d'écriture CardDAV de CF-W est rangé dans les « Optionnelles » (§7 l. 2525). Or D-CF-5 fixe, mot pour mot, « lecture seule par défaut pour les tickets et les contacts, deux sens activables ». Comme l'écriture LDAP attend Q-CF-A, l'ensemble recommandé ne livre aucun deux-sens pour les contacts, sans décision du propriétaire. Les tickets ont pourtant leurs sous-lots REST dans l'ensemble recommandé. (b) Le minimum de sortie (15,4 à 23,4) ne contient ni CF-S, ni CF-D, ni CF-X, ni CF-W. Or R-30, confirmé (`DELIVERY_PLAN.md:90-92` : « Pour les connecteurs (R-26) : plateforme extensible et catalogue initial concret vérifié »), et UC-39 (`USE_CASES.md:72` : « ajout d'outil sans modifier le cœur ») sont des conditions de diffusion. La fiche écrit elle-même que ce sens du « cœur » est fixé par D-CF-10 (§1.10 point 5) : « aucun outil ne s'ajoute sans nouvelle version du produit ». Le chiffre présenté comme minimum de sortie ne permet donc pas de vérifier UC-39 à la sortie. C'est le même défaut de « minimum trompeur » que la relecture v8 avait relevé ; il n'est corrigé que pour D-CF-6 et D-CF-7. Correction attendue : inclure CF-S (et CF-D) et le deux-sens des contacts dans le minimum et dans l'ensemble recommandé. Sinon, poser explicitement la question au propriétaire, au lieu de déclasser une décision.
- **major** — CF-W est déclarée « prête (moteur) » (groupe 2, « aucun choix nécessaire »), mais sa séquence d'application n'est pas conçue quand plusieurs enregistrements sont écrits. Le seul chemin d'écriture distante qui existe (`applyRemote`, `service.ts:1207-1253`) repose sur un seul PUT conditionnel : passage à blanc, PUT, application refaite, puis `remoteRestore` en cas d'échec. Avec CF-W, une application de N lignes reliées envoie N PATCH. La fiche ne dit ni l'ordre entre ces PATCH et la transaction locale (synchrone, §2.3), ni que faire d'un 412 ou 409 à l'enregistrement k > 1, ni d'un refus du noyau après les PATCH (compensation, ou pas). Elle ne dit pas non plus ce que trace un succès partiel. Son affirmation « 412 ou 409 : rien n'est écrit, « relancez l'analyse » » (§2.21) est fausse par construction dès le second enregistrement, et le message actuel des échecs (« Rien n'a été modifié ») deviendrait faux dans la trace. Aucun essai prévu (§2.21, §3.3) ne couvre un échec au milieu de N écritures. C'est un trou de même nature que le défaut majeur 2 de la v8, sur la voie des mises à jour. À faire : écrire la séquence et l'état tracé d'un succès partiel, et ajouter l'essai « 412 sur l'enregistrement 2 de 3 ». À défaut, ranger CF-W en « après choix technique ».
- **minor** — « Ordre exact » contradictoire. La ligne `sources/rest.ts` du §3.4 impose CF1a → CF-W → CF-W2 → CF5. Or CF-W2 attend CF-C (« après CF-W et CF-C »). CF5, déclarée « prête » (groupe 3, étape 8 « après CF-R »), et CF6 à sa suite attendent donc en fait le choix CF-C. Pour ce fichier, mettre « une à la fois », ou placer CF5 avant CF-W2.
- **minor** — Fichiers attribués incomplets, donc parallélismes du §3.4, étape 5, non garantis. (1) CF-W ajoute une « méthode de réglage du sens » au contrat. Son gestionnaire dans `connectors/index.ts` est obligatoire (type complet `Handlers<keyof ConnectorsApi & string>`, rappelé au §1.2). Pourtant `index.ts` manque à la liste de CF-W et à sa ligne du §3.4. (2) La table `connector_write_intents` de CF-W2 doit entrer dans `stationTables` (`index.ts:33-37`). `connectors-portees.test.ts:44-46,56` exige que chaque table `connector_%` soit placée et compare `replication` exactement. Ni `index.ts` ni ce test ne figurent pour CF-W2. (3) La règle 1 du §2.18 énumère les genres traités par version (« CF0 : tout sauf webdav et caldav ; CF1a : plus rest »). CF3, CF3b, CF-F et CF7 doivent donc modifier `usable.ts` pour accepter `carddav`, `ldap`, `feed` et `git`. Ils ne le listent pas, et la ligne `usable.ts` ne porte que CF0 → CF1a → CF-W. CF3, CF3b, CF-F et CF-W, lancées « en parallèle », ne sont donc pas disjointes. (4) CF0 ne crée pas `catalog/feed.ts` : la ligne `catalog.ts` omet CF-F, qui doit ajouter un import. (5) La ligne `SyncPanel.tsx` omet CF-T, qui modifie l'écran de l'analyse (« dernier état : non conservé », réinitialisation). (6) CF-W2 doit faire produire au planificateur des lignes pour les objets absents de la source (CF-W les interdit en `both`), mais `spreadsheet.ts` n'est ni dans sa liste ni dans l'ordre du fichier.
- **minor** — Règle 2 du §2.18 et §2.21 : `both` est « permis pour `rest` et `carddav` dont le descripteur déclare `write` ». CardDAV est un genre standard, sans descripteur REST. La condition qui refuse `both` pour `carddav` entre l'intégration du moteur CF-W et celle du sous-lot d'écriture CardDAV n'est donc pas définie.
- **minor** — CF-E0 et CF-E1a sont indépendantes pour la construction, mais leurs essais sont couplés à l'intégration. L'e2e v9 de CF-E0 (`connectors-lignes-signalees.spec.ts`, « seconde ligne en double ») repose sur le comportement de la tête : la première ligne l'emporte, `spreadsheet.ts:369-374`. R2 a de CF-E1a met les deux lignes en erreur : le compte rendu citera alors deux lignes au lieu d'une. La liste des essais que CF-E1a rejoue ne comprend que l'e2e `connectors.spec.ts`. Écrire une attente qui reste vraie avec R2 a, ou imposer à la seconde tranche intégrée le rejeu de l'e2e de l'autre. Autre manque : la fiche ne dit pas comment `policyVerdict` saura que rien n'est à écrire quand `nothingToDo` est faux à cause d'une ligne en erreur (cas U7b). Les lignes publiques n'ont ni `op` ni `fileOp`, et aucun indicateur interne n'est prévu, contrairement à `replacingCreations`. Enfin, `VerdictContext` est écrit `replacingCreations: number` alors que la valeur doit valoir 0 si le champ est absent : le champ doit être facultatif.
- **minor** — Incohérences de rapport. Pour U7b à la tête, le tableau du §1.5 (l. 534) dit « sans objet », alors que le §3.2 (l. 1885) dit « rouge à la tête ». Le chapeau de l'annexe finale (l. 3276) dit encore « la v8 n'a pas été relue », alors que le §8.5 répond à cette relecture ; et le texte reçu de la relecture v8 (deux majeurs, neuf mineurs) n'est pas joint, si bien que les réponses du §8.5 ne peuvent pas être confrontées au texte reçu (traçabilité, CLAUDE.md). Les références `sync/service.ts:2965` et `:3009` de CF8 (point 8), datées « à 5b755ca9 », ne valent plus à la tête `dfacd919` : `41a6bc9a` a modifié ce fichier, et le message est maintenant l. 3028. Au §2.21, enfin, `spreadsheet.direction` est dans `config` et non dans `remote` ; `scopeOf` lit les deux (`service.ts:373`), donc la conclusion tient, mais la justification citée est inexacte.

Synthèse reçue :

> Relecture en lecture seule de la fiche connecteurs-familles v9, à la tête dfacd9194b40fc1a726146861cab5a9a4f892a70 ; `git status` vide, aucun fichier du dépôt modifié. Conclusion : non approuvée, deux défauts majeurs restent.
>
> Ce qui est vérifié et tient :
> - **Décisions** : les 12 décisions D-CF, ainsi que D-SD-7, D-SD-9, D-SD-11, D3, D4, D6, D7, D8 et D-UC08-2, sont citées mot pour mot, par comparaison scriptée avec `docs/DECISIONS.md`. Aucune décision n'est inventée : les ajouts sont marqués [P]. Q-CF-A et Q-CF-B sont des questions de précision légitimes.
> - **Défauts de la relecture v7 en annexe** : ils sont traités (R3 h, limite écrite, essais X7m, U7b, motif de R5). Les sorties X7m confirment le cas 2 vert avec la v7 : 2 objets contre 6 à la tête.
> - **Défauts majeurs de la relecture v8** :
>   - CF-E0 ne dépend plus de CF-E1a. Vérifié : `service.ts:1089-1095`, `SyncPanel.tsx:159` et la ligne en double de `spreadsheet.ts:371` sont exacts ; une ligne en erreur ne bloque pas `run`.
>   - La création chez l'outil est sortie de CF-W et forme CF-W2.
> - **Code et documents** : les références relues à la tête sont exactes — `policy.ts:22-23`, seuls appels de `policyVerdict` en `service.ts:532` et `:1268`, `ConnectorSyncRow` aux lignes 395-415 sans `fileOp`, `spreadsheet.ts:462` et `:464-465`, `status.ts:8-9`, `catalog.ts:100-107`, registre l. 530, 538 et 546, `DELIVERY_PLAN.md:5, 59, 90-94`, `DECISIONS.md:88`, `DECISIONS_A_PRENDRE.md:430`. Le diff `a0d77cd4..HEAD` ne touche que `sync/service.ts`, comme annoncé.
> - **Groupe 1** : CF-E1a, CF-E0 et CF-C ont des fichiers disjoints et des essais capables d'échouer. On peut les lancer.
>
> Défauts majeurs :
> 1. **Le minimum de sortie et l'ensemble recommandé déclassent des capacités décidées.** L'écriture CardDAV est « optionnelle » malgré D-CF-5 (« deux sens activables » pour les contacts). Le minimum de sortie ne contient aucune tranche d'extensibilité (CF-S, CF-D, CF-X), alors que R-30 (« plateforme extensible ») et UC-39 (« ajout d'outil sans modifier le cœur ») conditionnent la diffusion. La fiche écrit elle-même, au §1.10 point 5, que ce sens est fixé par D-CF-10.
> 2. **CF-W est dite « prête » sans séquence d'application pour plusieurs enregistrements.** Il manque l'ordre entre les PATCH et la transaction locale, le traitement d'un échec à l'enregistrement k et la trace d'un succès partiel. La promesse « 412 : rien n'est écrit » est fausse dès le second enregistrement, et aucun essai ne couvre ce cas.
>
> Défauts mineurs :
> - Ordre du fichier `sources/rest.ts` (CF1a → CF-W → CF-W2 → CF5) : il fait attendre CF-C à CF5, pourtant dite prête.
> - Fichiers non attribués :
>   - `index.ts` pour CF-W et CF-W2 ;
>   - `connectors-portees.test.ts` pour CF-W2 ;
>   - `usable.ts` pour CF3, CF3b, CF-F et CF7 (ces tranches lancées en parallèle ne sont donc pas disjointes) ;
>   - `catalog.ts` pour CF-F ;
>   - `SyncPanel.tsx` pour CF-T ;
>   - `spreadsheet.ts` pour CF-W2.
> - Condition de `both` pour CardDAV non définie : la règle parle d'un descripteur, qu'un genre standard n'a pas.
> - Couplage des essais à l'intégration : l'e2e « ligne en double » de CF-E0 change d'attente avec R2 a de CF-E1a.
> - Indicateur « rien n'est écrit » des lignes en erreur non conçu dans `policyVerdict`.
> - Incohérences de rapport :
>   - U7b est « sans objet » au §1.5 et « rouge » à la tête au §3.2 ;
>   - l'annexe dit encore que la v8 n'a pas été relue, et le texte de la relecture v8 n'est pas joint ;
>   - les références `sync/service.ts` de CF8 sont périmées à la tête ;
>   - la justification de `scopeOf` au §2.21 est inexacte.
>
> La fiche relue : /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/patches17/fiches/connecteurs-familles.md


## Annexe O — Relecture d'architecte de la v10 (2026-10-19), texte reçu

*Relecture reçue avec la consigne de la révision v11, recopiée sans changement. Traitée au §8.7.*

Verdict : non approuvée.

- **major** — Le minimum de sortie v10 (§0 l. 140-147, §7 l. 2681-2682) écarte encore une capacité décidée, sans poser de question au propriétaire. La question D-CF-4 proposait « C. Pas d'OAuth pour la sortie » (`DECISIONS_A_PRENDRE.md:405-415` ; elle visait les applications « chez Microsoft, Google, Atlassian » et « Bloque : CF5, CF5b, CF6 »). Le propriétaire a choisi B, donc il n'a pas retenu C. La fiche sort pourtant CF5 du minimum sous une hypothèse [H] : « tant que les outils retenus par CF-C pour CF1b et CF4 acceptent un jeton ». Cette condition dépend d'un critère que la coordination fixe elle-même dans CF-C (l. 2182, « authentification possible par jeton »). CF5b et CF6 n'y figurent pas du tout. Le minimum rétablit donc l'option C que le propriétaire n'a pas retenue. C'est le même défaut que le majeur 1 de la relecture v9, corrigé en v10 pour CardDAV et l'extensibilité, mais pas pour OAuth. À faire : inclure CF5 dans le minimum de sortie, ainsi que CF5b et CF6 selon la lecture retenue. Sinon, poser au propriétaire une question neutre (Q-CF-E) qui cite l'option C non retenue. Ne pas se servir du critère « jeton » de CF-C pour exclure OAuth.
- **major** — Risque de perte de données chez l'outil, non traité, dans des tranches désormais comptées dans le minimum de sortie. Le §2.21 (l. 1665-1667) et le §2.10 (l. 971) prévoient, pour CardDAV, un « `PUT` d'une carte existante avec `If-Match` ». Or un `PUT` CardDAV remplace la ressource vCard entière. La lecture de CF3 passe par `vcardTable`, qui ne rend que des colonnes, et `src/core/imports/vcard.ts` n'exporte aucun sérialiseur. Une écriture construite à partir des colonnes reliées effacerait donc chez le serveur la photo, les adresses, les notes, les autres numéros et les propriétés `X-`. Pour REST, `write.update` laisse le descripteur choisir sa méthode (« méthode, chemin, correspondance colonne vers pointeur JSON du corps »). Un `PUT` à corps partiel écrase les champs non décrits chez les outils où `PUT` remplace l'enregistrement. La garantie écrite au §2.21 (l. 1763-1764 : « les champs que le descripteur ne déclare pas ne sont jamais écrits ») est donc fausse pour ces deux chemins. Aucun essai ne la couvre : le sous-lot CardDAV ajoute seulement « `both` accepté pour `carddav` » (l. 2307-2308). La perte ne se rattrape pas depuis Project OS : il n'y a pas de compensation, et CF-T ne garde que des empreintes. À faire : imposer une lecture-modification-écriture à partir de la ressource relue à l'étape 1, qui ne remplace que les propriétés reliées et garde les autres octet pour octet. Limiter `write.update` à `PATCH`, ou exiger un corps complet relu pour `PUT`. Ajouter les essais « propriétés non reliées de la carte conservées après écriture » et leur équivalent REST en `PUT`.
- **minor** — Faits de chevauchement inexacts, dont un dans une question au propriétaire. La fiche dit CH-78 et CH-86 « actifs » (§3.1 l. 1912, 1915, 1926 ; §3.2 l. 2156 ; §3.3 l. 2217 ; §5 point 10), et elle fait attendre leur « examen » à CF-R, CF5, CF-X et CF-XC. Q-CF-C dit aussi au propriétaire « CH-86 (chantier actif) ». Or les deux chantiers sont consignés intégrés le 2026-10-11 : `f77c9ecb` (« CH-78/79/81/82/83 integres ») et `1ee53e0c` (« CH-86 integre »), tous deux ancêtres de `dfacd919`. Seul le registre est périmé. Le critère « prête » n'est pas non plus appliqué de façon égale : CH-81 (zone `src/core/contracts/api/**`) et CH-83 (zone `contracts/api/connectors.ts`, que CF-E1a modifie) sont eux aussi « actifs » au registre, mais la fiche ne les cite pas. À faire : constater les intégrations et demander la mise à jour du registre (point 9). Q-CF-C omet en outre un fait utile : la réponse à D-CF-10 reprend « C après X4 », seconde moitié de l'option D recommandée, dont la première moitié était « B pour la sortie ».
- **minor** — Le chantier en cours `fuites-historique-listes` n'est comparé que fichier par fichier, et le §1.9 est périmé. La fiche le place dans `wf_63d42a67-728-2` (`e034ecd4`) et écrit qu'« aucun ne touche les connecteurs ». Il vit aujourd'hui dans l'arbre `wf_a5baaab1-a48-1`, à `dfacd919`. Son `access/service.ts` (modifications indexées) filtre `connectors.analyse`, `connectors.apply`, `connectors.getSync` et `connectors.run` (`filterConnectorRows`, `neutralMessages`) : il retire les lignes liées à un objet que le compte ne lit pas, et il neutralise les avertissements, problèmes, raisons et causes qui citent la référence ou le titre de ces objets. Ses essais `acces-fuites-balayage-complet.test.ts` et `acces-fuites-charge-colonnes.test.ts` appellent ces méthodes. Ce sont exactement les sorties que CF-E1a modifie (raisons nommées, messages R2 a à R5) et qu'affiche CF-E0 (`pending-rows.ts`, à partir de `ConnectorPolicyRun.analysis`). Or seule CF-E1b prévoit un rejeu après ce chantier. À ajouter à CF-E1a et à CF-E0 : (1) le rejeu croisé de ces essais ; (2) une règle : un message qui nomme un objet est porté par une ligne qui porte l'`itemId` de cet objet. Les messages de R2 a (« nommera aussi l'objet relié ») et de R3 d (« l'objet A-3 est supprimé ») sont sur des lignes sans objet et échappent au filtre. (3) Un traitement des raisons qui citent « ligne 3 » quand cette ligne a été retirée de l'analyse filtrée. La v10 n'a pas refait P-8 ni relu les arbres, comme elle l'admet.
- **minor** — Un fichier d'essai reste non attribué. L'essai de CF0 « création `rest`, `carddav`, `git` et « entrante » refusées » (`connectors-usage-guard.test.ts`, l. 2093-2095) devient faux quand CF3 rend `carddav` activable, et de même pour `git` avec CF7. CF3 et CF7 doivent donc modifier ce fichier. Il manque pourtant à leurs listes, et la ligne du §3.4 (l. 2414) ne prévoit que « CF0 → CF1a → CF-W ». Or CF3 (vague 5) et CF-W (vague 6, qui n'attend que CF-S) peuvent se recouvrir sur ce fichier.
- **minor** — Trois trous de détail dans la séquence de CF-W (§2.21). (a) Le journal `connector_remote_writes` ne garde pas le compte qui confirme. La trace « interrompue » de l'étape 6 ne peut donc pas remplir `by_name NOT NULL` (`migrations.ts:44`), ni dire « qui ». (b) Seuls le 412, le 409 et la coupure, le délai ou la réponse illisible sont classés. Les réponses 400, 403, 404, 422, 429 et 5xx ne sont rangées ni en `refusé` ni en `inconnu`. Or ce classement décide du message « Rien n'a été modifié » et de la reprise, et une réponse 5xx peut avoir écrit. (c) T0 écrit « les liens correspondants » : il faut préciser que T0 ne refait pas la base des champs destinés à l'outil, et que seule Tk la refait. Sinon, après un 412, une modification faite chez l'outil apparaît comme un changement de ce seul côté, et le maître « Project OS » l'écrase sans conflit (`spreadsheet.ts:634-637`). Point plus marginal : l'attente « analyse suivante : r2 inchangé, base refaite » est inexacte. L'analyse ne refait pas la base ; seule une application le fait (`linkOp` `set`, `spreadsheet.ts:709`).
- **minor** — Interface non écrite entre CF-W et CF8 (D-CF-6 = B), et avec `sync-documents`. Une fois que CF8 capte les écritures de connecteur (`commitWrites`), c'est le point qui accepte ou refuse T0, après coup. L'invariant de CF-W « aucun refus du noyau ne peut survenir après un `PATCH` » devient alors faux en équipe : un `PATCH` peut publier chez l'outil la valeur d'une écriture locale encore en attente, que le point refusera ensuite. CF8 cite seulement « tableur, agenda, messagerie » et pas `applySource`. Par ailleurs, `sync-documents` exige que la tranche qui capte `connectors.*` applique R-ECR-7a et R-ECR-7b. Son essai d'inventaire T0n relève aussi les `assertWritable(` de `connectors/service.ts` (fiche sync-documents, l. 691 et 704). Ni CF8 ni CF-W n'en parlent.
- **minor** — Références présentées comme relues à la tête, mais approximatives. `policy.ts:63-73` pour `policyVerdict` : la fonction occupe les l. 57-69, et les l. 71-73 commentent `serverNotice`. `contracts/api/connectors.ts:102` pour le sens entrant de l'agenda : `direction: z.literal('incoming')` est à la l. 101. `catalog.ts:95-106` : les entrées occupent les l. 100-107. Les conclusions tirées de ces références restent justes.

Synthèse reçue :

> Relecture hostile de la v10 en lecture seule, à la tête `dfacd919`. `git status` est vide ; aucun arbre ni fichier n'a été créé dans le dépôt ni sous `/dev/shm`. Verdict : non approuvée. Deux défauts majeurs restent, ainsi que six mineurs.
>
> **Ce qui tient (vérifié)**
> - **Décisions** : les 10 lignes D-CF de `docs/DECISIONS.md` (l. 125-134) sont citées mot pour mot. Un script l'a contrôlé : chaque texte apparaît deux fois, au §1.1 et au §4. Les ajouts sont marqués [P] ; aucune décision n'est inventée.
> - **Annexes M et N** : elles sont identiques, texte pour texte, à `relecture-v8-cf.json` (11 défauts et la synthèse) et à la clé `connecteurs-familles` de `relectures.json`.
> - **Défauts de la v9** : les sept sont traités.
>   - Minimum de sortie avec CF-S, CF-D, CF-F, CF-W et l'écriture CardDAV ; Q-CF-C et Q-CF-D posées au propriétaire.
>   - Séquence de N écritures écrite, avec l'essai « 412 sur l'enregistrement 2 de 3 ». CF-W n'est plus dite prête.
>   - Ordre de `sources/rest.ts` corrigé.
>   - Attributions : `index.ts`, `connectors-portees.test.ts`, `capabilities` des modules de source, `catalog.ts`, `SyncPanel.tsx`.
>   - `both` refusé pour `carddav` tant que `capabilities.writes` est faux.
>   - Essais : attente robuste à R2 a, compte interne `writes` facultatif ; l'essai d'équivalence figé (`connectors-policy.test.ts:92-151`) reste vert.
>   - Cohérence du rapport : U7b et références de CF8 alignées.
> - **Références relues à la tête, exactes** : `service.ts:369-374`, `:373`, `:1089-1095`, `:1094`, `:1207-1253`, `:1246`, `:532`, `:1268` ; `index.ts:33-37`, `:43` ; `types.ts:26-28` ; `connectors-portees.test.ts:56` ; `spreadsheet.ts:369-374`, `:462`, `:464-465`, `:611-612`, `:640-641` ; `contracts/api/connectors.ts:393`, `:395-415`, `:369-371` ; `migrations.ts:45`, `:59` ; `SyncPanel.tsx:159`, `:259` ; `sync/service.ts:2984`, `:2988`, `:3028` ; `DELIVERY_PLAN.md:59`, `:90-92` ; `USE_CASES.md:72` ; `DECISIONS.md:88`. Le diff `a0d77cd4..HEAD` ne touche que `sync/service.ts` (+58/−39).
> - **Arithmétique du §7** : refaite, exacte (6,5–9,6 ; 9,4–15,0 ; 6,8–11,5 ; 3,8–5,4 ; 31,3–49,2 ; 10,0–14,8 ; 20,4–31,2 ; 23,8–36,6).
> - **Recherche P-8 refaite** : 24 branches non intégrées, aucune correspondance.
> - **Tranches prêtes** : CF-E1a, CF-E0 et CF-C ont des fichiers disjoints entre elles et des tranches prêtes des trois autres fiches.
>
> **Défauts majeurs**
> 1. **OAuth hors du minimum de sortie.** D-CF-4 = B a été choisie à la place de « C. Pas d'OAuth pour la sortie ». La fiche sort pourtant CF5 du minimum sous une hypothèse [H] fondée sur un critère que la coordination fixe elle-même (« authentification possible par jeton », dans CF-C). CF5b et CF6 en sont absents, et aucune question n'est posée au propriétaire.
> 2. **Écritures par remplacement entier non conçues.** Le `PUT` d'une vCard en CardDAV, et un `PUT` REST à corps partiel, effaceraient chez l'outil les propriétés non reliées. La garantie écrite « les champs non déclarés ne sont jamais écrits » est fausse pour ces chemins, et aucun essai ne la couvre.
>
> **Défauts mineurs**
> - CH-78 et CH-86 sont dits « actifs » alors qu'ils ont été intégrés le 2026-10-11 (`f77c9ecb`, `1ee53e0c`), y compris dans Q-CF-C. CH-81 et CH-83 ne sont pas cités.
> - Le chantier `fuites-historique-listes` (arbre `wf_a5baaab1-a48-1`) filtre déjà les résultats `connectors.analyse`, `apply`, `run` et `getSync`. CF-E1a et CF-E0 ne prévoient ni rejeu croisé ni règle pour leurs messages qui nomment un objet.
> - `connectors-usage-guard.test.ts` doit être modifié par CF3 et CF7, mais ne leur est pas attribué.
> - Séquence de CF-W : compte qui confirme absent du journal ; réponses 4xx et 5xx non classées ; base des liens à ne pas refaire dans T0.
> - Interface non écrite entre CF-W, CF8, `R-ECR-7` et l'inventaire T0n de `sync-documents`.
> - Quelques références approximatives.
>
> Fiche relue : /tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/patches18/fiches/connecteurs-familles.md


## Annexe P — Relecture d'architecte de la v11 (2026-10-19), texte reçu

Texte reçu tel quel (relecture de la v11 ; les numéros de ligne cités sont ceux de la v11). Réponses au §8.8.

- **major** — L'écriture REST sans perte n'est garantie ni par le schéma ni par un essai dès que le descripteur ne vient pas d'un sous-lot fourni. La fiche affirme pourtant cette garantie : §2.21, l. 1994, « vrai par `PATCH` ou `PUT` partiel documenté », et §2.17, « le reste de l'enregistrement est gardé ».

  (a) Pointeurs non bornés. Les pointeurs de `write.update.fields` ne sont pas limités (l. 1801, 1833-1840). Un jeton d'indice de tableau est permis, ainsi qu'un objet imbriqué. La façon de construire le corps à partir d'un pointeur n'est pas écrite. Or un `PATCH` documenté comme partiel au premier niveau remplace un tableau entier, et une fusion JSON Merge Patch (RFC 7396) aussi.
  - Scénario : la colonne « Responsable » est reliée à `/assignees/0/username`. C'est le pointeur naturel, celui de la lecture.
  - Le maître « Project OS » est permis, car la règle 3 (l. 1686) accepte toute colonne qui a un pointeur d'écriture.
  - Le corps envoyé est `{"assignees":[{"username":"x"}]}`.
  - Résultat : les autres responsables sont effacés chez l'outil. La perte est sans retour, car il n'y a pas de compensation et CF-T ne garde que des empreintes.

  (b) Aucune restriction selon l'origine. Rien n'empêche ces descripteurs de porter `write.update` :
  - un descripteur saisi à la main (CF-S, l. 2029) ;
  - un brouillon détecté puis modifié (CF-D, l. 2023) ;
  - un brouillon de l'IA (CF-IA) ;
  - un descripteur d'extension (CF-X).

  Rien ne vérifie leur écriture :
  - `semanticsDoc` n'est qu'une adresse, que personne ne relit ;
  - l'essai de connexion se limite à un `GET` (l. 1529) ;
  - le rejeu du profil n'exécute que la lecture (l. 1527) ;
  - seuls les sous-lots fournis ont un « profil simulé d'écriture » (l. 2572).

  CF-S, CF-D et CF-W font partie du minimum de sortie : ce chemin existe donc dès la sortie.

  À faire :
  1. Borner les pointeurs d'écriture : membres d'objet seulement, ni indice ni « - » ; une colonne `list` n'est écrite en entier que si elle est déclarée ainsi.
  2. Écrire comment le corps est construit à partir des pointeurs.
  3. En v1, n'accepter `write` que pour les descripteurs fournis. Sinon, exiger qu'un profil d'écriture soit rejoué avant de permettre `both`.
  4. Ajouter trois essais :
     - un pointeur indexé est refusé par le schéma ;
     - `both` est refusé pour un descripteur dont l'écriture n'a pas été rejouée ;
     - un champ tableau non relié est conservé chez l'outil après écriture.
- **minor** — La règle d'équipe de CF-W est incomplète (§2.21 « Équipe », l. 1924-1932 ; CF-WK, l. 2581-2585). Le port ne rend que les opérations `open`, `pending` et `interrupted`. Or `sync_ops` connaît deux autres états où la valeur locale n'a pas été acceptée par le point :
  - `local` : raisons `not-registered` et `old-node`, qui seront renvoyées, et `out-of-scope` et `too-large`, qui ne partiront jamais (`sync/service.ts:569, 2710, 2727, 3518`) ;
  - `refused` : l'effet reste sur le poste tant qu'un conflit est ouvert (`sync/service.ts:2826-2836`, « l'effet resté ici est présenté par le conflit du point »).

  La phrase « Un objet sans opération en attente a une valeur acceptée par le point » (l. 1928) est donc fausse. CF-W publierait chez l'outil une valeur que le point a refusée, ou qu'il n'a jamais reçue. L'outil la garderait jusqu'à une nouvelle application confirmée. C'est le risque que le mineur 6 de la relecture v10 visait. De plus, l'essai « opération refusée » de CF-WK n'écrit pas le résultat attendu.

  À faire : exclure tout objet qui a une opération autre que `applied` (au minimum `local`, et `refused` tant qu'un conflit est ouvert), et ajouter les essais correspondants.
- **minor** — CF-W écrit par la fonction d'échange commune `exchange`, c'est-à-dire `send` (`remote.ts:125-151`, §2.6). Or `send` transforme les échecs de transport en `PosError`, dont le texte dit « rien n'a été modifié » : délai (l. 142), serveur injoignable (l. 148), et `httpProblem` pour les réponses 3xx et 5xx (l. 154-163). En plus, le genre de l'échec est perdu.

  Pour un `PATCH`, un délai ou une coupure doit être classé `inconnu`, et ce texte serait faux. Pourtant :
  - `remote.ts` n'est pas dans les fichiers de CF-W (§3.4 : CF1a → CF-R → CF-X) ;
  - l'essai « délai sur r2 » ne vérifie pas que la ligne ne contient pas « rien n'a été modifié ».

  À faire :
  - que CF1a expose des erreurs de transport typées, ou une variante d'écriture d'`exchange` ;
  - dire quel message porte la ligne d'un enregistrement `inconnu` ;
  - étendre l'assertion « aucun « Rien n'a été modifié » » aux cas de délai et de coupure.
- **minor** — Un fichier d'essai reste non attribué, malgré la correction du mineur 5 de la v10. La liste de CF-W (l. 2564) place « `both`, dont `carddav` refusé » dans `connectors-usage-guard.test.ts`. Or le §3.4 (l. 2691) dit que ce fichier ne contient plus aucun cas `carddav` en v11.

  Le sous-lot d'écriture CardDAV doit inverser ce refus. Pourtant, ses fichiers (vague 7 : `vcard-patch.ts`, `connectors-vcard-patch.test.ts`, `sources/carddav.ts`, `connectors-sens.test.ts`) ne comprennent ni `connectors-usage-guard.test.ts` ni `connectors-usage-guard-carddav.test.ts`. Ce sous-lot ne peut donc pas s'intégrer vert sans toucher un fichier qui ne lui est pas attribué.

  À faire : mettre le refus dans `connectors-sens.test.ts`, ou attribuer le fichier au sous-lot et l'inscrire au §3.4.
- **minor** — CardDAV, colonne « Courriel » : `patchVCard` doit écrire « la propriété `EMAIL` que `vcardContact` a retenue en premier, repérée par sa ligne ». Mais :
  - `vcardContact` choisit cette adresse avec `byPreference` : `PREF` ou `TYPE=pref` d'abord, puis l'ordre du fichier, les valeurs vides étant écartées (`vcard.ts:273-276, 294`) ;
  - cette fonction n'est pas exportée ;
  - `VCardContact` ne rend que des textes, pas la propriété ni sa ligne ;
  - `vcard.ts` doit rester inchangé.

  `patchVCard` doit donc recopier la règle. Si sa copie diverge, il écrit dans une autre adresse `EMAIL` que celle montrée : une adresse que la personne n'a pas modifiée est écrasée chez le serveur, puis la même écriture est reproposée à chaque analyse. L'essai unitaire prévu ne couvre que « Fonction » et « Prénom ».

  À faire :
  - ajouter deux cas à l'essai : `EMAIL;TYPE=pref` en seconde position, et `EMAIL` vide en première position ;
  - ou faire exporter la sélection par le responsable de `vcard.ts` (R).
- **minor** — Q-CF-E : un fait utile au choix est laissé en hypothèse. La question dit que, sans CF5b, un compte Microsoft 365 ou Google ne se connecte en messagerie que si le fournisseur accepte encore un mot de passe d'application [H], « la fiche ne l'affirme pas ». Or Microsoft a publiquement désactivé l'authentification de base IMAP et POP dans Exchange Online à partir d'octobre 2022. Avec l'option (c), un compte de messagerie Microsoft 365 ne pourrait donc pas se connecter à la sortie.

  La question reste neutre dans sa forme, mais elle sous-estime l'effet de (c). À faire : vérifier ce fait par fournisseur avant de présenter la question, et l'écrire dans la colonne des faits.
- **minor** — Incohérences de rapport :
  - §2.16, « Réseau » (l. 1632) : la fiche dit encore « `GET` seulement pour une source REST », alors que CF-W envoie `PATCH` ou `PUT` en `both`.
  - U7b est placé dans `connectors-lien-orphelin.test.ts` (l. 2216) et dans `connectors-references-uniques.test.ts` (§3.4, l. 2689).
  - CF-WK annonce « fichier nouveau de `sync/` » (§3.4), mais son détail ajoute « et sa déclaration » (l. 2583), ce qui touche probablement `sync/index.ts`, fichier de T1c de `sync-documents`. Quand K choisit le port de `ModuleContext`, la ligne `types.ts` du §3.4 (« CF-R → CF5 ») ne cite pas CF-WK.

## 8. Réponses à la relecture

### 8.1 Relectures précédentes — rappel

*Les §8.1 à 8.3 reprennent les réponses aux relectures des versions v1 à v6, telles qu'écrites alors. Leurs mentions de décisions « ouvertes » datent de ces versions ; les arbitrages du 18 octobre 2026 sont au §4.*

- v1 : défauts 1 et 3 à 11 traités (extensibilité, mode équipe, données gardées, budget mémoire, P-8, relecture et
  empreinte, versions des descripteurs, Windows et hors ligne) ; défaut 2 corrigé en v3.
- v2 : défauts 1 à 7 traités en v3.
- v3 : défaut majeur 2 (sens des sources) corrigé en v4, confirmé. Défauts mineurs 3 à 8 traités en v4, confirmés.
  Défaut majeur 1 (rattachement par référence) traité en partie en v4, puis en v5.
- v4 : défaut majeur 1 (CF-E1a v4 ne fermait pas le rattachement ; Z) corrigé en v5 (R1 à R8), confirmé par la
  relecture de la v5 (Z, H1, C, S, D rejoués ; 254 essais verts) ; défauts mineurs 2 à 4 corrigés, confirmés.
- v5 : défaut majeur 1 (rapprochement par référence d'un autre objet ; P et Q) corrigé en v6 pour ce qu'il visait,
  confirmé par la relecture de la v6 (patch rejoué, P6, Q6, E6, F6, M6, unitaires) ; défaut mineur 2 (clés fixes)
  corrigé en v6, confirmé. Ci-dessous (§8.2), la réponse de la v6, gardée telle quelle.

### 8.2 Cinquième relecture (v5)

Réponse écrite en v6, gardée telle quelle. Deux de ses mesures sont remplacées en v7 (§8.3) : « R5 jusqu'à stabilité »
devient R5 borné ; les estimations sont refaites.

**Défaut 1 (majeur) — le rattachement par référence d'un autre objet (R3) reste ouvert par le chemin le plus courant en
équipe, et s'applique sans confirmation sous une politique.** **Juste, et plus large que dit.**

- Vérifié [V, annexe J] :
  - P et Q rejoués tels quels à `c502f493` : mêmes sorties qu'en relecture, sur `base` comme sur `e1da`.
  - Cause dans le code : `unlinkedByRef` et le rapprochement par référence sans choix (`spreadsheet.ts:364, 382-388`) ;
    `first_synchronisation` ne regarde que `a.first` (`policy.ts:33-34`) ; `policyVerdict` ne compte pas la ligne
    (l. 57-69).
  - Messages faux : l. 678 (condition sans `first`) et, en plus de ce que dit la relecture, la note de champ
    l. 616-618 (« Première synchronisation : le fichier est maître de ce champ. », vue dans E6).
  - Plus large : le même écrasement a lieu **en mode individuel** quand deux espaces partagent un fichier (sonde
    nouvelle E6). Et la **première synchronisation** d'un poste sur un fichier déjà écrit par un autre poste fait de
    même à la confirmation (sonde nouvelle PP6).
- Réfuté en partie : « « voulue pour relier une ligne à la main », que rien ne source : `J-connecteurs.md:43-44` ne
  décrit que la première synchronisation ». Juste pour le motif : aucun texte ne dit « relier à la main » ; il est
  retiré. Mais la règle elle-même est écrite par J : « ensuite, une ligne n'est reconnue que par sa référence Project
  OS » (`spreadsheet.ts:16-18`) et C-J-8 (`J-connecteurs.md:251`, `unlinkedByRef`). Le §1.1 cite ces textes.
- Fait (CF-E1a v6, §2.11) :
  - (a) de la relecture → **R3 c** : un rapprochement choisi hors première synchronisation compte dans
    `first_synchronisation` (« premier rapprochement »). Écart avec la lettre : la correspondance est dans
    `policy.ts` (M), pas dans `sensitive-operations.ts` (COORD) : le contrat dit que « chaque consommateur garde sa
    correspondance » et la catégorie existe déjà ; aucune liste nouvelle (CH-39).
  - (b) → **R3 b**, dans **tous les modes** et pas seulement en équipe (preuve E6) : ligne « à revoir », rien d'écrit
    par défaut ; le choix explicite « Relier la ligne à cet objet » (décision additive `link`) garde le cas légitime
    (M6). Le point 11 de la v5 est donc tranché dans CF-E1a, comme choix technique de M (aucun texte du propriétaire ;
    « aucune valeur devinée », J:27 ; RC-04).
  - (c) → essais **P6 et Q6** avec attentes, rouges à la tête et avec `e1da`, verts avec `e1a6` ; plus E6 (rouge
    partout sauf `e1a6`), M6 (cas légitime) et PP6 (témoin).
  - (d) → faits de D-CF-6 réécrits (trois chemins, dont P et Q) ; §2.11 (règle et limites) ; §2.16 (intégrité) ;
    phrase nouvelle du bandeau CF-E0 pour le tableur (« Une référence écrite dans le fichier depuis un autre poste
    peut désigner ici un autre objet … ») ; messages des l. 386, 616-618 et 678 corrigés, et celui de la première
    synchronisation nomme l'objet et son auteur.
  - « Rien à synchroniser » corrigé pour une ligne reliée sur choix (sans quoi M6 l'aurait affiché).
  - Prototype `e1a6` : P6, Q6, E6, F6, M6 verts ; sondes v5 identiques à `e1da` ; 744 essais verts sur 745 (un délai
    sous charge, vert seul) ; types verts. CF-E1a passe à 0,8–1,2 et touche trois fichiers de plus (`policy.ts`,
    contrat, `labels.ts`), tous disjoints de CF-E0.
  - Reste, écrit comme limite et point ouvert technique (§2.11, §5 point 11) : la première synchronisation (PP6). Ce
    n'est pas un défaut ouvert par CF-E1a : la règle de l'import est inchangée, montrée, confirmée, jamais par
    politique.

**Défaut 2 (mineur) — clés fixes de R4 et R5 périmées après les annulations de la simulation ; R6 rejette chaque
application sans nommer de ligne.** **Juste.**

- Vérifié [V, annexe J5] : F rejoué à `c502f493` ; `e1da` : trois refus « La référence A-2 figurerait sur plusieurs
  lignes … », sans ligne nommée. Cause confirmée : les refus sont appliqués après le plan (`service.ts:1017-1026`) ;
  une ligne annulée garde sa clé actuelle, absente de `plan.fixedKeys`. Le code actuel (`base`) écrit, lui, deux
  lignes A-2 (constat du code actuel, ajouté aux constats).
- Fait :
  - R4 complété : une ligne annulée garde sa clé actuelle ; calcul extrait dans `settleReferences`, appelée par le
    plan et par le service ;
  - R5 jusqu'à stabilité : après chaque passe qui annule une ligne, R4 est recalculé, puis la simulation rejouée ;
  - essais **F6** (intégration ; rouge à la tête et avec `e1da`, vert avec `e1a6`) et **W-annulé** (unitaire, chaîne
    W avec une réécriture annulée) ajoutés aux critères de CF-E1a ;
  - §2.17 corrigé : le message dit quelle ligne corriger (F6) ; R6 ne nomme que la référence et ne sert que de filet.

**Autres corrections trouvées en révisant** :

- Tête `c502f493` (registre seulement) ; numéros du registre mis à jour (CH-78 : 509 ; CH-86 : 517).
- Chantiers en cours cités comme dépendances, sans les reconcevoir : `sync-finance-portefeuille` (T6),
  `realign-magasin-sauvegardes` et le chantier du constat CS-1 avant CF8 (`sync/**`) ; rejeu des essais de CF-E1b
  après `fuites-preparation-divergences` et `realign-magasin-sauvegardes` ; `fuites-message-fournisseur` sans recouvrement
  avec CF-R (`providers/http.ts` hors de son périmètre).
- P-8 refait (24 branches, aucune correspondance) ; arbres de travail actuels listés ; contrôle des chevauchements
  rejoué (même verdict).
- Estimations refaites : sans décision 5,8 à 8,8 ; six familles 7,6 à 11,0 (8,2 à 12,3 avec CF-T en B2) ; ensemble
  recommandé 16,2 à 25,9.
- Aucune décision métier n'est prise : les règles R3 b et R3 c sont des choix techniques de M, réversibles. Les douze
  décisions restent ouvertes.

### 8.3 Sixième relecture (v6)

**Défaut 1 (majeur) — le cas « même fichier relié depuis deux postes, ou depuis deux espaces » reste ouvert par une
référence écrite ailleurs et inconnue ici.** **Juste, et un peu plus large que dit.**

- Vérifié [V, annexe K1, K2] :
  - U6 et EU6 rejoués avec attentes (U7, EU7) : sorties de la relecture retrouvées sur `base` (`c502f493`), `tete`
    (`5b755ca9`) et `e1a6`. U7 : `applied: true, reasons: []` sur A ; références réécrites en croix ; sur B, lignes
    `linked/update`, `allowed: []`, aucun avertissement ; objet de Bob « Ligne de Bob » sur B seulement, historique
    `created` puis `updated` ; doublon sur A (A-3 local, A-4 reçu). EU7 : « Objet de Camille » → « Ligne de Camille ».
  - Cause dans le code : une référence inconnue fait une ligne nouvelle, créée par défaut (`spreadsheet.ts:389`,
    `newFileRow` l. 778-779) et réécrite (l. 796-798) ; le lien est rangé par sa clé (`row_key`, `service.ts:1432-1433` ;
    `linkByKey`, l. 318). Rien ne distingue une référence Project OS écrite ailleurs d'un identifiant d'un autre outil.
  - Les affirmations citées étaient fausses ou incomplètes : §0 et faits de D-CF-6 (trois chemins seulement) ; §2.16
    (« n'est rapprochée que de l'objet de son lien » : vrai à la lettre, mais le lien désigne une ligne réécrite) ;
    §2.11 « Pourquoi tous les modes » ; phrase du bandeau (« ligne rapprochée par sa référence » seulement ; aucun
    bandeau en individuel) ; CF8, points 5 et 9.
  - Plus large : deux espaces qui relient le même fichier pour des types différents (actions et décisions) recréent un
    objet à chaque tour, par défaut (sonde nouvelle X7 : six objets en trois tours). Avec la règle proposée par la
    relecture (préfixe du type seul), X7 reste ouvert (premier prototype, K7). Dans un même espace, le cas n'existe
    pas : un fichier n'appartient qu'à une connexion active (`service.ts:650-657`, sonde X7-un-espace).
- Fait (CF-E1a v7, §2.11), sans décision du propriétaire (choix technique de M, même fondement que R3 b : J:27 et
  RC-04) :
  - **R3 d** : hors première synchronisation, une référence de forme `<préfixe>-<n>`, où le préfixe est celui d'un type
    de la méthode, sans objet disponible de ce type ici, n'est pas créée par défaut : « à revoir », choix explicite
    `create`, jamais par politique (filet ajouté à `policyVerdict`). Une clé vide ou d'une autre forme garde le
    comportement actuel (provenance ; essai témoin I6) ;
  - première synchronisation : création inchangée, avec un avertissement nouveau (R3 f ; témoin I7) ;
  - essais **U7, EU7, X7, X7-un-espace**, plus I4, I5, I7, I8 : rouges à la tête et avec `e1a6`, verts avec `e1a7g` ;
  - faits de D-CF-6 réécrits (quatre chemins) ; §0, §1.2, §1.4, §1.5, §1.10, §2.11 (R3 d, « Pourquoi tous les modes »,
    « Pourquoi la forme », « Pourquoi les préfixes de tous les types »), §2.16 (intégrité réécrite : la protection est
    chez celui qui écrit) ;
  - phrase du bandeau CF-E0 réécrite (« peut désigner ici un autre objet, ou aucun … créer son objet remplace sa
    référence … ») ; en individuel, le message de ligne porte l'information (dit au §1.4 et au §2.11) ;
  - CF8 : point 5 (une référence donnée par le point reste inconnue tant que l'objet n'est pas reçu : R3 d, puis R3 b)
    et point 9 (U7 inversée) ;
  - §2.15 : postes ou espaces à des versions différentes sur un même fichier, limite écrite et point ouvert 15.
- Coût écrit : un outil tiers dont les identifiants ont la forme préfixe-n demande un choix par ligne nouvelle
  (§2.17 ; §5, point 16).

**Défaut 2 (majeur) — R5 « jusqu'à stabilité » a un coût quadratique dans le processus principal.** **Juste, et vrai
aussi de R4.**

- Vérifié [V, annexe K4, K3] : R5n rejoué (R5n7) : `e1a6`, 400 lignes, 17,5 s et 401 lignes en erreur, chaque motif
  renvoyant à la ligne suivante. En plus de la relecture : le calcul de R4 de la v6 (`settleReferences`) refaisait une
  passe complète par ligne retenue ; sur une chaîne de 4 997 réécritures (R4n), le plan seul prend 4,5 à 6,1 s, et le
  motif renvoie lui aussi à la ligne voisine.
- Fait (§2.11, R4 et R5) :
  - R5 borné : **une seule simulation** des écritures du noyau par analyse ; elle rend aussi la référence obtenue par
    chaque création. Puis `settleCreations`, sans réécrire en base, compare les références prévues aux **clés
    actuelles** du fichier : une création annulée garde une clé déjà comptée, donc aucune cascade ; un seul passage.
    C'est la première correction proposée par la relecture ;
  - R4 linéaire (liste de travail, chaque réécriture retenue au plus une fois) ; le motif nomme la **ligne d'origine**
    d'une cascade (« la ligne à corriger est la ligne 5000 ») ;
  - motif de R5 vrai dans tous les cas : la ligne nommée porte la référence, et le motif est écrit après le recalcul
    de R4, selon l'état final de cette ligne : « Décidez d'abord de la ligne 4 … » (ligne « à revoir ») ; « Relancez
    l'analyse après l'application » (ligne créée ou réécrite par la même application) ; sinon le texte de la v6,
    « Retirez ou corrigez la ligne 4, puis relancez l'analyse » ;
  - essais **R5n7** (service, 5 000 lignes, sans choix et avec 4 999 créations choisies, durée bornée à 30 s, motifs
    attendus), **R4n** et **R5n** (pur, 5 000 lignes, durées bornées) : rouges avec `e1a6`, verts avec `e1a7g` (0,33 à
    0,49 s et 1,18 à 1,67 s ; 0,14 à 0,21 s ; 15 à 27 ms) ;
  - §6 : la parade « au plus une simulation de plus par ligne annulée » est retirée ; §2.16 et §2.17 : bornes et
    motifs écrits.
- Limite écrite : la comparaison aux clés actuelles est prudente ; une création dont la référence prévue est celle d'une
  ligne réécrite par la même application attend l'analyse suivante (§2.17).

**Défaut 3 (mineur) — messages et limites autour de R3 b.** **Juste, les deux points.**

1. « Rien à synchroniser » sous politique alors qu'une ligne attend un choix : vérifié (Q7 sur `e1a6` : « Rien à
   synchroniser. ») ; c'est aussi le cas du code actuel avec une ligne disparue (`policy.ts:67`, `service.ts:1095`), et
   l'écran de confirmation dit « … sont à jour » (`SyncPanel.tsx:159`). Fait :
   - `policyVerdict` (CF-E1a) : quand rien n'est à écrire et que des lignes sont signalées, la raison les nomme
     (« Rien n'est écrit : 2 ligne(s) signalée(s) … (ligne 3, ligne 4) … ») ; essais Pol7 et Q7, U7 ; même règle pour
     R2 b et toute ligne `signal` ;
   - quand d'autres lignes s'appliquent, le compte rendu de la politique cite les lignes signalées, et l'écran de
     confirmation ne dit plus « à jour » : fonction `pendingRows` et deux messages dans CF-E0 (fichiers déjà tenus par
     CF-E0 ; vrai avant et après CF-E1a) ; essais `connectors-lignes-signalees.test.ts` et `.spec.ts`. Pas de champ
     nouveau au contrat : `ConnectorPolicyRun.analysis` existe.
2. Limite PP6 : vérifié (`compareRow`, `spreadsheet.ts:669` : `allowed: []`). Écrit au §1.5 (PP6), au §2.11 (Ce que la
   règle ne change pas), au §2.17 et au §5, point 11, avec trois options et une recommandation (proposer « Ne rien
   faire » à la première synchronisation, défaut inchangé).

**Autres corrections trouvées en révisant** :

- Tête `a0d77cd4` : cinq commits arrivés pendant la révision, aucun sur les connecteurs ; tous les essais rejoués à
  `5b755ca9`, puis à `a0d77cd4` (K8) ; numéros du registre mis à jour (CH-39 : 528 ; CH-78 : 536 ; CH-86 : 544 ;
  `acces-resume-projet` : 387-393) ; `projectOfEntity` à `access/service.ts:293` ; `sync/service.ts:2965,3009` pour le
  poste ancien de CF8 (à `a0d77cd4` ; à `dfacd919` : 2984 et 3028, §2.11, CF8 point 8).
- Chantiers : la consigne de la tâche donnait en cours `sync-finance-portefeuille`, `fuites-preparation-divergences`,
  `realign-magasin-sauvegardes` et `fuites-message-fournisseur`. À `a0d77cd4`, les quatre sont intégrés
  (`5b755ca9`, `f12c67eb`, `90850a5c`). Le chantier du constat CS-1 est lancé (`realign-copie-chaque-cycle`), ainsi que
  `fuites-historique-listes`. CF8 n'attend plus que le premier ; CF-E1b rejoue ses essais après les deux. Aucun ne
  touche les fichiers de CF-E1a ou de CF-E0.
- §2.11, Coût de R3 b : la v6 citait « deuxième connexion sur le même fichier ». Dans un même espace, c'est impossible
  tant que la première est active (`service.ts:650-657`) ; après son retrait, c'est une première synchronisation.
  Corrigé.
- Sonde S : avec R3 d, la ligne « A-2 ; Ligne ignorée » n'est plus créée par défaut ; écrit au §1.4 et en K5.
- Estimations refaites : sans décision 6,1 à 9,1 ; six familles 7,9 à 11,3 (8,5 à 12,6 avec CF-T en B2) ; ensemble
  recommandé 16,5 à 26,2.
- Aucune décision métier n'est prise : R3 d, R5 borné et les raisons de la politique sont des choix techniques de M,
  réversibles. Les douze décisions restent ouvertes.




### 8.4 Septième relecture (v7) : réponses de la v8

La relecture de la v7 (texte reçu en annexe, en fin de fiche) concluait « non approuvée » : un défaut majeur, deux défauts mineurs. La
v8 les traite ; **rien de ce qui suit n'est prototypé** : les sorties citées sont celles de la relecture, **lues** (non rejouées) en
v8. La v8 n'est pas relue.

**Défaut 1 (majeur) — le chemin 3 n'est fermé que si les deux espaces ont la même méthode.** **Juste.**

- Vérifié [V par lecture des sorties de la relecture] :
  - Cause : R3 d construit la forme « Project OS » à partir des seuls préfixes de la méthode **locale** (`refShape`,
    `def.objectTypes[].refPrefix`). La référence d'un espace qui a une autre méthode est traitée comme l'identifiant d'un autre
    outil (R3 e) : création par défaut, cellule réécrite.
  - Cas 1 (même type Action des deux côtés, méthode importée T, J, K face à « simple » A, D, R), par défaut, trois tours : six
    objets créés (`sorties-x7m-tete.txt`, `sorties-x7m-e1a7.txt` : « X7m-1 objets créés au total : 6 (espace 1 : 3, espace 2 : 3) »).
    C'est la boucle de X7 que la v7 disait fermée.
  - Cas 3 et 4, **sous politique** : `run espace 2 : {"applied":true,"reasons":[]}` avec la tête et avec CF-E1a v7 ; fichier après
    le cas 3 : `T-2;Premier / T-3;Premier de Bob / T-4;Objet de Camille`. Le filet de `policyVerdict` (R3 c) exige
    `allowed.includes('keep')` et ne voit pas une création par défaut (`allowed: ['create','skip']`).
  - Essais de la relecture : tête, 4 rouges sur 4 ; CF-E1a v7, 3 rouges sur 4.
  - Phrases fausses ou trop larges, corrigées : §0 (chemin 3), §1.3 (dernière ligne), §2.11 (« Pourquoi les préfixes de tous les
    types », « Pourquoi tous les modes »), §2.16 (« ne réécrit jamais par défaut ni par politique »), critère « Terminé » de
    CF-E1a (§3.2), faits de D-CF-6 (repris au §0 ; la décision D-CF-6 = B ne dépend plus d'eux), §6.
- Fait (§2.11, R3 h ; choix technique de M, sans décision du propriétaire, même fondement que R3 b : « Aucune correction
  silencieuse ; aucune valeur devinée. », `J-connecteurs.md:27`, et RC-04) :
  - **fermer la voie de la politique** : hors première synchronisation, toute création de décision `create` dont la cellule
    d'identifiant non vide serait réécrite donne une raison « à confirmer » dans `policyVerdict`, que la décision soit le défaut ou le
    choix de R3 d ; `run` n'applique rien et nomme les lignes. Le défaut sous confirmation ne change pas ; le témoin I6 reste valable ;
  - **limite écrite sous confirmation** : création proposée avec l'avertissement « Réécriture … », boucle possible par défaut entre
    méthodes de préfixes différents (§2.11 « Ce que la règle ne change pas », §2.17, bandeau déjà vrai) ;
  - essais **X7m** : cas 3 et 4 rouges à la tête et avec la v7, verts avec R3 h (attentes : `applied: false`, lignes nommées,
    fichier et objets intacts) ; cas 1 : témoin de limite, cas 2 : garde de non-régression (corrigé en v9, §8.5) ;
  - pistes pour la confirmation, à trancher par M au moment A avec la mesure du §5, point 16 : forme élargie (tout identifiant de
    la forme lettres-tiret-nombre « à revoir »), ou réglage additif de la connexion (CF-E1c). Aucune n'est adoptée ici : la première
    coûterait un choix par ligne à tout fichier d'un outil tiers (« PROJ-12 »), la seconde demande une tranche à part.
- Reste, honnêtement : **sous confirmation, la boucle de X7m cas 1 n'est pas fermée** (le cas 2 est fermé par la v7 : corrigé en v9) ; elle exige que la personne confirme
  par défaut à chaque tour, avec un avertissement visible à chaque ligne. C'est une limite écrite, non un correctif.

**Défaut 2 (mineur) — lignes en erreur masquées sous politique.** **Juste.**

- Vérifié [V par lecture de `sorties-u7b-e1a7.txt`] : avec CF-E1a v7, la création de la ligne de Camille est annulée par R5, pourtant
  `connectors.run` rend `applied: true, reasons: []`, rien n'est écrit, et l'écran dirait « Synchronisation appliquée selon la politique :
  0 ligne(s) » ; `pendingRows` ne compte que les lignes `signal`.
- Fait : les lignes `error` (doublon R2 a, création annulée par R5, refus d'accès) sont comptées partout où les lignes `signal`
  l'étaient : raison « Rien n'est écrit : … ligne(s) signalée(s) ou en erreur … » de `policyVerdict`, `pendingRows`, compte rendu de la
  politique de `ConnectionAccess.tsx`, message de `SyncPanel.tsx` (§2.11, g et CF-E0). Cas U7b ajouté à `connectors-lien-orphelin.test.ts` ; **v9 (§8.5, point 1)** : l'e2e de CF-E0 emploie une ligne « en double » de la tête, U7b est essayé dans CF-E1a, et le message de `SyncPanel.tsx` ne cite que des lignes signalées. Une ligne en erreur ne bloque pas les autres lignes
  de la politique (comportement actuel), mais elle est citée.

**Défaut 3 (mineur) — « relier son objet » faux pour un objet local à un autre poste (§2.11, « Pourquoi un choix et pas un
refus »).** **Juste.**

- Vérifié [V par lecture de la sortie et du code] : un objet créé par le connecteur d'un autre poste est « local, déclaré » (E1) et
  n'arrive jamais ; la ligne reste « à revoir » (U7) ; les compteurs des postes suivant le point, elle bloque sur l'autre poste la
  création suivante dont la référence prévue est la sienne (U7b) ; le motif de R5 proposait « créer ou relier son objet » alors que
  relier est impossible.
- Fait : phrase de §2.11 réécrite ; limite ajoutée à §2.17 et au §0 ; le motif de R5 n'écrit « relier » que si un objet porte la
  référence (ligne R3 b), jamais pour une ligne R3 d ; **CF8 est la sortie** (D-CF-6 = B) : avec l'écriture répliquée, l'objet arrive,
  la ligne devient un rapprochement (R3 b) ; U7b inversée dans les essais de CF8.
- L'option A de D-CF-6, décrite en v7 sans cette conséquence, n'a plus d'objet de décision : le propriétaire a choisi B. La limite
  vaut « d'ici là ».

**Autres corrections de la v8** :

- Décisions du propriétaire intégrées (§1.1, §4) ; tranches nouvelles CF-C, CF-S, CF-D, CF-F, CF-IA, CF-W, CF3b, CF-V, CF-XC, CF-E1c ;
  CF9 supprimée (D-CF-1 = A) ; CF-T, CF5, CF5b, CF6, CF8, CF3, CF4, CF-X rendues à leurs décisions.
- Tête `dfacd919` ; `realign-copie-chaque-cycle` intégré (`41a6bc9a`) : CF8 n'attend plus ce chantier.
- P-8 refait (24 branches, aucune correspondance sur les mots des fonctions nouvelles).
- Estimations refaites (§7).


### 8.5 Huitième relecture (v8) : réponses de la v9

La relecture de la v8 concluait « non approuvée » : deux défauts majeurs, neuf mineurs (texte reçu en annexe M, retrouvé en v10). La v9
les traite. **Rien de ce qui suit n'est prototypé** ; seuls des faits de code ont été relus (en-tête). La v9 a ensuite été relue
(annexe N, §8.6).

1. **Majeur — CF-E0 dépendait en fait de CF-E1a.** **Juste.** L'e2e de CF-E0 montrait une création annulée par R5 (U7b), qui
   n'existe qu'avec CF-E1a ; et le message de `SyncPanel.tsx:159` n'est atteignable qu'avec `nothingToDo`, faux dès qu'une ligne est
   en erreur (`service.ts:1095`). Fait : l'e2e de CF-E0 emploie une erreur qui existe à la tête (seconde ligne « en double »,
   `spreadsheet.ts:371`) ; le message de `SyncPanel` ne cite que des lignes signalées (la condition `nothingToDo` n'est pas modifiée par
   CF-E0, et CF-E1a ne la rend que plus stricte) ; le compte rendu de la politique cite signalées et en erreur ; le cas U7b passe
   dans CF-E1a (raison de la politique + essai). « Dépendances : aucune » et le lancement en parallèle sont vrais (§2.11, §3.2, §3.4).
2. **Majeur — CF-W déclarée prête sans conception de la création.** **Juste.** Fait : CF-W v1 se limite aux **mises à jour de lignes
   reliées** ; les objets absents de la source sont en `skip` (la source `both` reste planifiée en mode entrant, `spreadsheet.ts:462`,
   sans le défaut `add` de `:464-465`) ; la création est une tranche à part, **CF-W2** (intention, identifiant lu, lien et trace dans une
   transaction, reprise sans second envoi, essai « création puis nouvelle analyse = relié, inchangé, aucun doublon »). Fichiers et ordre
   complétés : `spreadsheet.ts` (CF-E1a → CF1a → CF-T → CF-W), `sources/rest.ts`, `sources/carddav.ts` (CF3 avant l'écriture CardDAV), CF3
   n'est pas une dépendance du moteur mais du sous-lot CardDAV.
3. **Mineur — X7m cas 2 mal rapporté.** **Juste** (sorties relues). Cas 2 : six objets à la tête, deux avec CF-E1a v7, vert. Condition
   réelle de la limite : la méthode qui lit n'a aucun type du préfixe écrit. Corrigé au §0, §1.4, §2.11, §2.17, §3.2.
4. **Mineur — chemin de l'indicateur de R3 h.** **Juste.** Choix : compte interne `replacingCreations` dans `VerdictContext`, calculé
   par `service.ts` aux deux appels de `policyVerdict` ; aucun champ public (§2.11 h).
5. **Mineur — CF-T incomplète.** **Juste.** `spreadsheet.ts` ajouté (comparaison par empreintes) ; sortie après perte de la clé :
   `connectors.rekeyLinks`, marqueur `rekeyed`, conflit et non maître qui l'emporte (§2.20).
6. **Mineur — deux ambiguïtés du propriétaire rangées en coordination.** **Juste.** Présentées au propriétaire : Q-CF-A (LDAP en
   écriture) et Q-CF-B (quelle recette Windows) au §4 ; CF-V devient « pas prête » ; CF3b reste prête (lecture seule).
7. **Mineur — citations périmées.** **Juste.** CH-39 l. 530, CH-78 l. 538, CH-86 l. 546 ; `status.ts:8-9`.
8. **Mineur — CF6 sans contenu.** **Juste.** CF6 passe « après CF-C » ; CF-C fixe, par fournisseur, ressource, type d'objet et voie ;
   les ressources sont des sous-lots (§3.3).
9. **Mineur — minimum trompeur.** **Juste.** Minimum de sortie ajouté : 15,4 à 23,4 unités (§0, §7).
10. **Mineur — document de décision non corrigé.** **Juste.** Note de correction proposée (§5, point 35) : `DECISIONS_A_PRENDRE.md:430`
    et `connecteurs-familles.md:1857` du dépôt disent que CF-E1a v7 « ferme les chemins 1 à 3 dans les sondes » ; exact : à méthodes
    identiques ou à préfixe commun. Le dépôt n'est pas modifié par cette révision.
11. **Mineur — fichiers chauds.** **Juste.** `sources/rest.ts` et `sources/carddav.ts` ajoutés ; `remote.ts` : CF1a → CF-R → CF-X
    (paramètre facultatif de transport, sans dépendre du port de CF-R) ; CF-IA ajoutée à l'ordre du fichier de contrat (§3.4).

### 8.6 Neuvième relecture (v9) : réponses de la v10

La relecture de la v9 concluait « non approuvée » : deux défauts majeurs, cinq mineurs (texte reçu en annexe N). Chaque défaut a
été vérifié au code, à la tête `dfacd919`. Rien n'est prototypé : les corrections sont des propositions [P], avec leurs essais à
écrire rouge puis vert. Aucun fichier du dépôt n'est modifié ; aucune sonde n'a été exécutée. La v10 a ensuite été relue (annexe O, §8.7).

**Critère de « prête » appliqué en v10** (consigne de la révision) : aucune décision ouverte, fichiers disjoints de toute autre
tranche prête et de tout chantier en cours, intégrable seule sans rouvrir un défaut, essais capables d'échouer. Conséquence : seules
**CF-E1a, CF-E0 et CF-C** sont prêtes (§3.5). Les autres attendent leurs préalables et partent par vagues aux fichiers disjoints.

1. **Majeur — le minimum de sortie et l'ensemble recommandé déclassaient des capacités décidées.** **Juste.** Vérifié :
   `DELIVERY_PLAN.md:90-92` (« plateforme extensible et catalogue initial concret vérifié ») ; `USE_CASES.md:72` (« ajout d'outil
   sans modifier le cœur ») ; D-CF-5 (« deux sens activables » pour les tickets et les contacts) ; §7 de la v9 (écriture CardDAV
   « optionnelle », minimum sans CF-S, CF-D, CF-X ni CF-W). Fait :
   - le minimum de sortie v10 (20,4 à 31,2) ajoute CF-S, CF-D, CF-F (D-CF-10 nomme RSS), CF-W et deux sous-lots d'écriture,
     tickets (outil de CF1b) et CardDAV ;
   - l'écriture CardDAV passe des optionnelles au socle de l'ensemble recommandé (31,3 à 49,2) ;
   - deux lectures que seul le propriétaire peut trancher sont posées, sans déclasser de décision : **Q-CF-C** (CF-X et CF-IA à la
     sortie ? D-CF-10 répond à « par quelle voie pour la sortie ? », `DECISIONS_A_PRENDRE.md:475-484`, sans nommer les extensions
     déclaratives, et qualifie l'assistant de « facultatif ») et **Q-CF-D** (la création chez l'outil fait-elle partie de « deux
     sens » ?). Le plafond selon les réponses est écrit (23,8 à 36,6). CF5 hors du minimum sous une condition écrite [H].
2. **Majeur — CF-W « prête » sans séquence pour N enregistrements.** **Juste.** Vérifié : `applyRemote`
   (`service.ts:1207-1253`) n'envoie qu'un `PUT` ; « Rien n'a été modifié » (l. 1246) ; trace immuable (`migrations.ts:45`, `:59`) ;
   valeurs égales des deux côtés vues inchangées, base refaite (`spreadsheet.ts:611-612`, `:640-641`). Fait (§2.21, « Séquence
   d'application de N écritures ») : écritures vers Project OS validées **avant** tout envoi (le refus du noyau ne peut plus suivre
   un `PATCH`) ; journal propre au poste `connector_remote_writes` ; un `PATCH` conditionnel à la fois, ordre fixe, transaction
   locale par enregistrement ; arrêt au premier 412, 409 ou résultat inconnu ; aucune compensation, raisons écrites ; trace finale
   exacte, `outcome` inchangé (pas de reconstruction de table) ; « Rien n'a été modifié » seulement si c'est vrai ; reprise après
   un arrêt sans renvoi d'office. Essais imposés, dont **« 412 sur l'enregistrement 2 de 3 »**. CF-W n'est plus dite « prête » : elle
   est « après CF-T », dans la file commune après CF-S (§3.5). Taille : 1,8 à 2,6.
3. **Mineur — ordre de `sources/rest.ts`.** **Juste.** CF-W2 attend CF-C, et l'ordre imposé faisait attendre CF5. Corrigé : « CF1a →
   puis une à la fois, dans l'ordre d'arrivée : CF-W, CF5, CF-W2 » (§3.4).
4. **Mineur — fichiers attribués incomplets.** **Juste**, pour les six points. Vérifié : `index.ts:33-37` et `:43`, `types.ts:26-28`,
   `connectors-portees.test.ts:46-50` et `:56`, `catalog.ts:95-106`, `SyncPanel.tsx:259`. Fait :
   - (1) `index.ts` ajouté à CF-W (gestionnaire de `connectors.setDirection`, table dans `stationTables`) ;
   - (2) CF-W2 n'a plus de table propre : le journal `connector_remote_writes` est créé par CF-W, qui porte `index.ts` et
     `connectors-portees.test.ts:56` ; CF-W2 n'ajoute qu'une barrière ;
   - (3) `usable.ts` : la règle 1 lit les `capabilities` exportées par chaque module `sources/<genre>.ts`, réunis une fois par CF1a
     dans `sources/index.ts` ; CF3, CF3b, CF-F et CF7 ne modifient que leur propre fichier de source (§2.18) ;
   - (4) `catalog.ts` ajouté à CF-F (aucune entrée `feed` à la tête) ;
   - (5) `SyncPanel.tsx` ajouté à CF-T (« dernier état », l. 259) ;
   - (6) `spreadsheet.ts` (et `labels.ts`, décision `create_at_tool`) ajoutés à CF-W2.
   Trouvés en plus : `package.json` (CF3b, et CF-F si un composant XML est retenu), `migrations-frozen.test.ts` (l'intégrateur),
   `ProvidersPage.tsx` partagé avec la fiche `assistants-projet-admin`. Les parallélismes du §3.4 de la v9 sont remplacés par une file
   commune et des vagues dont la disjonction est écrite fichier par fichier (§3.5).
5. **Mineur — condition de `both` pour CardDAV.** **Juste** : un genre standard n'a pas de descripteur. Fait : `both` est permis pour
   un genre standard si `capabilities.writes` est vrai ; `sources/carddav.ts` le porte à faux jusqu'au sous-lot d'écriture CardDAV ;
   essai « `both` refusé pour `carddav` avant le sous-lot » (§2.18 règle 2, §2.21).
6. **Mineur — essais couplés à l'intégration, indicateur « rien n'est écrit », champ facultatif.** **Juste.** Vérifié :
   `spreadsheet.ts:369-374` (la première ligne l'emporte à la tête) ; `ConnectorRowStatus` (`contracts/api/connectors.ts:393`) ;
   `policy.ts:63-73`. Fait :
   - l'e2e « ligne en double » de CF-E0 affirme que chaque ligne `signal` ou `error` de l'analyse est citée, pas un nombre fixe :
     vrai à la tête et avec R2 a ;
   - la seconde des deux tranches intégrée rejoue les e2e de l'autre ;
   - compte interne `writes` (prédicat de `service.ts:1094`) passé à `policyVerdict`, comme `replacingCreations` ; essai Pol9 ;
   - `replacingCreations?` et `writes?` facultatifs ; champs absents : règle actuelle, équivalence figée inchangée.
7. **Mineur — incohérences de rapport.** **Juste.** Fait :
   - U7b : « sans objet » à la tête au §1.5. L'essai de CF-E1a y échoue sur sa précondition, ce qui ne prouve pas le défaut. La
     preuve est le rouge avec la v7 (§3.2). Les deux endroits disent la même chose.
   - Chapeau de l'annexe v7 corrigé. Le texte de la relecture v8, retrouvé dans la transcription de son agent, est joint (annexe M),
     comme celui de la v9 (annexe N).
   - Références de CF8 relues à la tête : `sync/service.ts:2984` (compte), `:2988` (`last_seq`), `:3028` (message).
   - §2.21 : `scopeOf` lit `remote` et `config` (l. 373), et `spreadsheet.direction` est dans `config`.

Ce qui reste ouvert après la v10 : les quatre questions au propriétaire (§4) ; les points techniques 36 à 39 du §5, à confirmer par M
au moment A ; la preuve rouge puis verte de chaque ajout, dans sa tranche.

### 8.7 Dixième relecture (v10) : réponses de la v11

La relecture de la v10 concluait « non approuvée » : deux défauts majeurs, six mineurs (texte reçu en annexe O). Chaque défaut a
été vérifié au code. **Tête relue : `e7c7ed4d`**, descendant de `dfacd919` (la consigne nommait `dfacd919`) ; le seul commit
d'écart intègre `fuites-historique-listes` et ne touche aucun fichier des connecteurs. Deux constats ont été sondés (§1.8, point
10) ; le reste des corrections est proposé [P], avec ses essais à écrire rouge puis vert. Aucun fichier du dépôt n'est modifié ;
l'arbre de sonde `/dev/shm/cf-v11-sonde` est retiré.

Les tranches prêtes restent **CF-E1a, CF-E0 et CF-C** (§3.5). Leur contenu change (règle R9, essais du lecteur partiel, rejeu des
essais `acces-fuites-*`) ; leurs fichiers restent disjoints entre eux, de tout chantier en cours (aucun à `e7c7ed4d`) et des tranches
prêtes des trois autres fiches.

1. **Majeur — OAuth hors du minimum de sortie.** **Juste.** Vérifié : `DECISIONS_A_PRENDRE.md:405-415` (« C. Pas d'OAuth pour la
   sortie », « Bloque : CF5, CF5b, CF6 ») ; D-CF-4 = B (`docs/DECISIONS.md:127`). La v10 se servait du critère « authentification
   possible par jeton » de CF-C pour sortir CF5 du minimum : c'était rétablir l'option C. Fait :
   - CF5 entre au minimum de sortie, sans condition (§0, §4, §7) ; le critère « jeton » de CF-C ne départage plus que des outils ;
   - question neutre **Q-CF-E** au propriétaire (§4) : elle cite l'option C non retenue et la question d'origine, et propose (a) CF5,
     CF5b et CF6 ; (b) CF5 et CF5b ; (c) CF5 seule ; recommandation (a) ;
   - en attendant, le minimum suit la lecture (a) [H] : CF5b et la première ressource de CF6 pour Microsoft et pour Google y sont
     (27,2 à 42,2 unités) ; (b) et (c) le réduisent, la variation est écrite (§7).
2. **Majeur — écritures par remplacement entier.** **Juste.** Vérifié : `vcard.ts` n'exporte aucun sérialiseur et `vcardTable` ne
   rend que 14 colonnes (`:316-331`) ; un `PUT` WebDAV ou CardDAV remplace la ressource. Fait (§2.21, « Écriture sans perte ») :
   - CardDAV : lecture-modification-écriture de la carte relue à l'étape 1 (texte brut et `ETag` gardés), par `patchVCard`
     (`vcard-patch.ts`, nouveau ; `vcard.ts` inchangé) ; seule la ligne logique de la propriété écrite change, toutes les autres
     lignes physiques restent octet pour octet ; sept colonnes écrivables, les autres refusées en maître « Project OS » (§2.18,
     règle 3) ; versions 3.0 et 4.0 seulement ; une carte par ressource ;
   - REST : `write.update` en `PATCH`, ou en `PUT` seulement avec `semantics: 'partial'` et la documentation qui le dit
     (`semanticsDoc`) ; corps limité aux champs à écrire ; un outil à écriture par remplacement entier n'est pas inscrit en écriture ;
   - la garantie fausse de la v10 est remplacée par une garantie tenue par ces mécanismes (§2.21, Limites ; §2.17) ;
   - essais : `connectors-vcard-patch.test.ts` (unitaire, carte riche) ; « propriétés non reliées de la carte conservées après
     écriture » et « `PUT` partiel : champs non reliés et de maître « la source » conservés chez l'outil » dans
     `connectors-sens.test.ts`, rouges contre une écriture reconstruite à partir des colonnes ou un corps qui porte toutes les
     colonnes ;
   - tailles : sous-lot CardDAV 0,6 à 0,9 ; CF-W 2,0 à 2,9.
3. **Mineur — faits de chevauchement inexacts.** **Juste**, et plus large. Vérifié : `f77c9ecb` (CH-78, 79, 81, 82, 83),
   `22134678` (CH-80), `1ee53e0c` (CH-86), `9cf7c8ff` et `b538bc53` (CH-87), tous ancêtres de la tête ; la table du registre les dit
   encore « actif » (l. 542 à 551). Fait : constat écrit (en-tête, §1.7, §1.9) ; CF-R, CF5, CF-X et CF-XC n'attendent plus d'examen
   de chantier actif (§3.1 à §3.3, §3.5) ; Q-CF-C corrigée (« CH-86 intégré ») et complétée du fait demandé (la réponse à D-CF-10
   reprend « C après X4 », seconde moitié de l'option D recommandée, dont la première moitié était « B pour la sortie » ; ni reprise,
   ni refusée) ; demande de mise à jour du registre, zones de CH-80, CH-81, CH-83 et CH-87 comprises (§5, point 9 ; point 10
   remplacé).
4. **Mineur — `fuites-historique-listes` comparé fichier par fichier.** **Juste** ; le chantier est depuis **intégré** par `e7c7ed4d`.
   Vérifié : `access/service.ts:198-201`, `:1219-1229`, `:1247-1260`, `:1346-1358` ; sonde S-F (§1.8, point 10) : un message de ligne
   gardée qui cite l'objet caché, et une raison qui cite le numéro de sa ligne, passent le filtre intacts. Fait :
   - (1) rejeu croisé de `acces-fuites-balayage-complet.test.ts` et `acces-fuites-charge-colonnes.test.ts` par CF-E1a, CF-E0, CF-E1b et
     CF-W (§3.2, §3.3, §3.4) ;
   - (2) règle R9 (§2.11) : un message de ligne ne nomme que l'objet de son `itemId` ; R2 a ne nomme plus l'objet relié ; les variantes
     de R3 d qui disent l'état d'un objet sont retirées ; le motif de R5 ne dit plus « relier son objet » ni « créer son objet » ;
   - (3) aucune raison ni aucun message de niveau synchronisation ne cite un numéro de ligne : les raisons de la politique comptent
     les lignes ; CF-E0 cite les lignes à partir des lignes rendues, donc filtrées, jamais du texte des raisons (§2.11, CF-E0) ;
   - essais : `connectors-lecteur-partiel.test.ts` (CF-E1a) ; cas « raison qui cite une ligne absente » (CF-E0) ;
   - P-8 refaite et arbres relus (§1.9) : 24 branches, aucune correspondance ; trois arbres, aucun chantier en cours.
5. **Mineur — fichier d'essai non attribué.** **Juste**, et aussi pour `ldap` (CF3b) et `feed` (CF-F). Fait : quatre fichiers
   `connectors-usage-guard-{carddav,ldap,feed,git}.test.ts` créés par CF0, chacun inversé par sa seule tranche ; le fichier commun ne
   garde que `rest`, l'entrant et `both` (CF0 → CF1a → CF-W) ; listes de CF3, CF3b, CF-F, CF7 et lignes du §3.4 et du §3.5 complétées.
6. **Mineur — trois trous de la séquence de CF-W.** **Juste** pour les trois et pour le point marginal. Vérifié :
   `migrations.ts:44` ; `spreadsheet.ts:634-637` et `:709` ; sonde S-B (§1.8, point 10). Fait (§2.21) :
   - (a) le journal garde `by_id`, `by_name` et le mode ; la trace « interrompue » est écrite au nom du compte qui avait confirmé ;
   - (b) table de classement des réponses : 2xx `fait` ; 412, 409, autres 4xx et 429 `refusé` ; 3xx, 5xx, coupure, délai, réponse
     illisible `inconnu` ; « Rien n'a été modifié » seulement sans `fait` ni `inconnu` ; essais par code ;
   - (c) T0 garde la base des champs destinés à l'outil ; seule Tk la refait ; l'essai « 412 sur 2 de 3 » attend maintenant r2 en
     conflit ;
   - attente corrigée : après une reprise, r2 est `unchanged` à l'analyse et sa base n'est refaite qu'à l'application suivante
     (`linkOp` `set`).
7. **Mineur — interface CF-W, CF8 et `sync-documents`.** **Juste.** Vérifié : table de R-ECR-7a de la fiche `sync-documents`
   (version `patches18`) pour `connectors/service.ts:729, 786` et `mail-service.ts:158, 262` ; `sync_ops` (`sync/index.ts:44-62`).
   Fait :
   - règle d'équipe de CF-W : seule une valeur sans opération locale en attente du point part vers l'outil ; port de lecture de K,
     tranche nouvelle **CF-WK** (0,2 à 0,4 ; forme choisie par K, §5 point 40) ; l'invariant est réécrit : aucun refus du noyau **sur
     ce poste** après un envoi ; un refus ultérieur de T0 par le point ne touche que des champs venus de l'outil (§2.21, « Équipe ») ;
   - CF8 cite `applySource` parmi les appelants de `commitWrites` (point 1), applique R-ECR-7a et R-ECR-7b, passe les relevés
     `pending-capture` de l'inventaire de T0n à `handled` ou `exception`, et attend T0n et T0r (points 14 et 15 ; §3.3, §3.4 ; taille
     3,4 à 5,4).
8. **Mineur — références approximatives.** **Juste pour deux sur trois ; réfuté pour une.**
   - `policy.ts:63-73` → `:57-69` : juste (grep : `export function policyVerdict` l. 57, accolade fermante l. 69). Corrigé (en-tête).
   - `catalog.ts:95-106` → `:100-107` : juste (entrées `carddav` l. 100 à `confluence-notion` l. 107). Corrigé (en-tête, CF-F).
   - `contracts/api/connectors.ts:102` → « l. 101 » : **réfuté**. `grep -n "z.literal('incoming')"` sur le fichier à la tête rend
     `102:  direction: z.literal('incoming'),` ; la l. 101 est `export const incomingCalendarConfigSchema = z.strictObject({`. La
     référence de la fiche est gardée.

Ce qui reste ouvert après la v11 : les cinq questions au propriétaire (§4) ; les points techniques 36 à 44 du §5, à confirmer par M
ou K au moment A ; la mise à jour du registre par COORD (point 9) ; la preuve rouge puis verte de chaque ajout, dans sa tranche.

### 8.8 Onzième relecture (v11) : réponses de la v12

La relecture de la v11 relevait un défaut majeur et six mineurs (texte reçu en annexe P). Chaque défaut a été vérifié au code à la
tête **`4a291a08`** ; la v12 applique en plus les décisions du propriétaire du 19 octobre 2026 et l'intégration de CF-E1a et de
CF-E0. Aucune sonde n'a été exécutée : les corrections sont des **propositions [P]**, avec leurs essais à écrire rouge puis vert dans
leur tranche. Aucun fichier du dépôt n'est modifié.

**Décisions du 19 octobre appliquées** (§1.1, §4, mot pour mot) : Q-CF-A (LDAP en lecture seule en v1 : §2.10, §2.21, CF3b, essai
de refus de `both`) ; Q-CF-B (recette hébergée, recette humaine pour un connecteur qui ouvre des fichiers Office : §2.23, CF-V, qui
n'attend plus de réponse) ; Q-CF-C (a) (CF-S, CF-D, CF-F, CF-X, CF-IA à la sortie : §2.22, §7) ; Q-CF-D (a) (CF-W2 à la sortie : §2.21,
§3.3) ; Q-CF-E (a) (CF5, CF5b, CF6 à la sortie : §3.3, §7) ; Q-PART (§2.24, sans effet sur les règles de la fiche). **Aucune question
au propriétaire ne reste ouverte** pour cette fiche (§4).

**Tranches marquées intégrées** : CF-E1a (`dfbe8fc1`) et CF-E0 (`ef745ae6`), relues au code (§1.11), avec ce qui n'a pas suivi
(écart, réserve UC-39, guide : §5, points 12 et 14). CF-C est **en cours** (second tour refusé, §1.9, §5 point 28).

1. **Majeur — écriture REST sans perte non garantie hors des sous-lots fournis.** **Juste.** Vérifié : la v11 n'imposait aucune borne
   aux pointeurs de `write.update.fields` ni la façon de construire le corps ; le rejeu de profil de CF-X n'exécutait que la lecture
   (§2.12 de la v11) ; aucune règle ne liait `both` à l'origine du descripteur. Fait :
   - (a) **pointeurs bornés** (§2.21) : pointeur JSON de 1 à 4 jetons, chaque jeton un nom de membre (ni indice, ni « - », ni vide) ;
     un seul jeton avec `merge: 'top-level'` ; pas de pointeurs en préfixe ; une colonne `list` n'est écrite en entier que si elle
     est déclarée `wholeList`, jamais une liste d'objets ; une colonne lue par un pointeur indexé n'est pas écrivable (règle 3 du §2.18) ;
   - (a) **construction du corps** écrite : `buildUpdateBody` (`rest-body.ts`, nouveau), objets intermédiaires seulement, conversion
     par genre, jamais `null`, valeur vidée = ligne en erreur ;
   - (b) **règle d'origine** (§2.18 règle 2, §2.21) : `both` permis pour une source REST seulement si son descripteur est `fourni` ou si
     le rejeu d'écriture de son profil a réussi pour son empreinte (CF-X étend le rejeu à l'écriture, §2.12 ; valable aussi pour un
     descripteur de CF-S, CF-D ou CF-IA auquel un profil est joint) ; même règle pour CF-W2 ;
   - **trois essais demandés**, dans `connectors-descriptor.test.ts` (pointeur indexé refusé par le schéma) et
     `connectors-sens.test.ts` (« `both` refusé pour un descripteur dont l'écriture n'a pas été rejouée », 0 requête ; « champ tableau
     non relié conservé chez l'outil après écriture », rouge contre un corps construit sur les pointeurs de lecture), plus
     `connectors-rest-body.test.ts` ;
   - la phrase fausse de la v11 (« vrai par `PATCH` ou `PUT` partiel documenté ») est remplacée par une garantie bornée et prouvée
     (§2.21, Limites ; §2.17) ; tailles : CF-W 2,3 à 3,3 ; CF-X 1,8 à 2,9.
2. **Mineur 1 — règle d'équipe incomplète.** **Juste**, et plus large que relevé. Vérifié : `sync_ops.state` a six valeurs
   (`sync/index.ts:56`) ; passages à `local` (`sync/service.ts:569`, `:2710`, `:2727`, `:3518`) ; refus qui laisse l'effet sur le poste
   (`:2829-2839`) ; en plus, **toute méthode `connectors.*` est `declared`** (`connectors/index.ts:36`, `dispatcher.ts:71`), donc
   gardée en `local` (`journal.ts:36`) sans nommer ses objets (`journal.ts:46-53`). Fait (§2.21 « Équipe », CF-WK §3.3) :
   - la phrase « un objet sans opération en attente a une valeur acceptée par le point » est retirée ;
   - règle : un enregistrement n'est pas envoyé si un champ à lui envoyer a été écrit sur ce poste par une opération dont l'état n'est
     pas `applied` (toute raison de `local`, `refused` jusqu'à une valeur renvoyée par le point ou un réalignement) ; la règle est **par
     champ**, faute de quoi la T0 de CF-W, locale avant CF8, bloquerait toute écriture ultérieure ;
   - CF-WK rend ces champs ; le mécanisme pour les opérations non captées est un choix de K, présenté avec trois options et une
     recommandation (§5, point 40) ; CF-WK passe à 0,4 à 0,7 et n'est pas prête tant que ce choix manque ;
   - essais : un cas par état et par raison, dont `local` `declared` d'une autre connexion (E3) et `refused` avec et sans conflit ; le
     résultat attendu de « opération refusée » est écrit (champ rendu, aucun `PATCH`).
3. **Mineur 2 — `send` et « rien n'a été modifié ».** **Juste.** Vérifié : `remote.ts:125-151`, textes l. 128, 142, 148 ; `httpProblem`
   l. 154-163. Fait : CF1a exporte `exchangeTyped` (échec typé, `sent: 'no' | 'maybe'`, aucun texte), `send` en devient l'enveloppe
   sans changement pour WebDAV et CalDAV (§2.6) ; CF-W et CF-W2 écrivent par `exchangeTyped` ; issues `inconnu` (délai, coupure,
   réponse trop grosse) et `non envoyé` (connexion impossible) classées, chacune avec le message de sa ligne (§2.21, étape 4) ;
   l'assertion « aucun « rien n'a été modifié » » couvre le délai et la coupure, sur la trace, les raisons, `warnings`, `problems` et les
   messages de ligne. `remote.ts` reste un fichier de CF1a (§3.4).
4. **Mineur 3 — fichier d'essai non attribué.** **Juste.** Fait : le refus de `both` pour `carddav` est dans `connectors-sens.test.ts`
   (CF-W), que le sous-lot CardDAV possède et inverse ; `connectors-usage-guard.test.ts` n'a plus aucun cas `carddav` ; listes de CF-W
   et du sous-lot, lignes du §3.4 corrigées.
5. **Mineur 4 — « Courriel » en CardDAV.** **Juste.** Vérifié : `byPreference` (`vcard.ts:273-276`) non exportée ; valeurs vides écartées
   après le tri (`:294`) ; `VCardContact` ne rend que des textes. Fait : `patchVCard` lit la carte par `parseVCards` (propriétés avec
   leur ligne) et recopie la règle ; les deux cas demandés (`EMAIL;TYPE=pref` en seconde position, `EMAIL` vide en première) ; carte
   aux seuls `EMAIL` vides refusée ; **essai différentiel** contre `vcardContact` sur au moins 40 cartes, rouge contre « première `EMAIL`
   du fichier ». L'export par R reste possible (§5, point 48). Sous-lot CardDAV : 0,7 à 1,0.
6. **Mineur 5 — fait laissé en hypothèse dans Q-CF-E.** **Sans objet depuis la décision.** Q-CF-E a été tranchée (a) le 19 octobre :
   CF5b (messagerie par OAuth) est à la sortie, ce qui couvre le cas visé (un compte Microsoft 365 ou Google sans mot de passe
   d'application). Le fait public cité par la relecture (fin de l'authentification de base IMAP et POP dans Exchange Online) n'a pas été
   relu à la source dans cette session [H] ; il ne change plus aucun choix et sera relu au lot de CF5b, avec les guides par
   fournisseur (§2.7).
7. **Mineur 6 — incohérences de rapport.** **Justes toutes trois.**
   - §2.16 « Réseau » réécrit : `GET` seulement en `incoming` ; en `both`, `PATCH` ou `PUT` partiel documenté, `PUT` conditionnel
     CardDAV, `POST` ou `PUT` `If-None-Match` de création (CF-W2) ; jamais `DELETE`.
   - U7b : vérifié dans `tests/integration/connectors-lien-orphelin.test.ts:313` (intégré) ; la ligne du §3.4 qui le plaçait dans
     `connectors-references-uniques.test.ts` est corrigée.
   - CF-WK : ses fichiers sont écrits (`types.ts` si le port est sur `BackendModule`, `sync/index.ts` pour sa déclaration,
     `sync/pending-local.ts`, son essai) ; la ligne `types.ts` du §3.4 cite CF-WK (après T6b, une tranche à la fois avec CF-R et CF5) ;
     `sync/index.ts` est inscrit après T1c de `sync-documents`.

**Ce que j'ai changé en plus, trouvé en vérifiant** :
- **numéros de ligne** des références qui servent aux tranches à construire, recalculés à `4a291a08` par `git diff -U0 e7c7ed4d HEAD`
  et `grep` (§1.11) : `connectors/service.ts` et `spreadsheet.ts` ont bougé avec CF-E1a, `types.ts` avec T6b (`resolveAccessTarget`
  l. 754), `SyncPanel.tsx` avec CF-E0 (l. 277) ; les sections historiques gardent ceux de leur tête ;
- **CF0 rendue prête** sans choix laissé au moment A : barrière retenue [P] (son retrait ne ferait que réduire la tranche) ; témoins
  « conçu » réécrits sans entrée nommée, ce qui évite à CF3, CF3b, CF-F, CF6 et CF4 de toucher `connectors-webdav.test.ts`,
  `connectors-caldav.test.ts` et `providers.spec.ts` ;
- **CF-E1b** : son essai rouge à la tête est l'inverse du témoin intégré de CF-E0 (`connectors-equipe-constat.test.ts:214`) ;
- **§5 point 11** : CF-E1a a été intégrée sans l'option (a) (`spreadsheet.ts:1005`, `allowed: []`) ; la recommandation passe à CF8 ;
- **points fermés** par l'intégration : 34, 37, 43 ; **points tranchés** par le propriétaire : 18, 20, 31.

**Tranches prêtes après la v12** (§3.5), dans l'ordre, fichiers disjoints entre elles et de tout code en cours (trois arbres
documentaires seulement), aucune question ouverte :
1. **CF0** — `src/core/contracts/api/connectors.ts`, `connectors/{usable,service,migrations}.ts`, `src/core/connectors/catalog.ts` et
   `catalog/<outil>.ts`, `ConnectionForm.tsx`, `ConnectorsPage.tsx`, `sources/registry.ts`, cinq formulaires et `panels/PagesPanel.tsx`
   vides, `providers/connector-families.ts`, `ProvidersPage.tsx` ; essais `connectors-contract`, `providers-familles`,
   `connectors-usage-guard` et ses quatre fichiers par genre, témoins réécrits de `connectors-webdav`, `connectors-caldav` et
   `providers.spec.ts` ;
2. **CF-E1b** — `connectors/access.ts` (nouveau), `connectors/index.ts` ; essais `connectors-acces-realignement` (nouveau),
   `connectors-equipe-constat` (R4 inversé).
Recouvrement noté avec les fiches voisines : `migrations-frozen.test.ts` (entrée de l'intégrateur, aussi listée par la T0 des
assistants) et `ProvidersPage.tsx` (T4, T7, T15 des assistants, non prêtes) : une tranche à la fois.

Ce qui reste ouvert après la v12 : aucune question au propriétaire ; la reprise de CF-C (point 28) ; le mécanisme de CF-WK (point 40) ;
les documents de la coordination laissés par CF-E1a et CF-E0 (points 12 et 14) ; la mise à jour du registre (point 9) ; les points
techniques 45 à 49, à confirmer par M au moment A ; la preuve rouge puis verte de chaque correction, dans sa tranche.

### 8.9 Réponses à la dernière relecture v12 (v13)

La dernière relecture de la v12 (2026-10-19, texte reçu en annexe « dernière relecture d'architecte (v12) ») a approuvé la fiche avec six défauts mineurs. Chacun a été
relu au code ou au dépôt à `bedbb95e`. Deux étaient déjà traités par les finitions de CF0, qui ont modifié la fiche dans le commit
`5b6cd1a6` ; la v13 le vérifie et achève le reste.

1. **Barrière marquée de deux façons ; préalables de CF0 absents de sa ligne.** **Juste ; fait.** Les finitions de CF0 ont donné au
   §2.19 une seule marque, fermé le §5 point 4 et repris les préalables dans la ligne de CF0. La v13 relit et clôt : §2.19 décrit la
   barrière **intégrée** [V] (`migrations.ts:166-178`, `migrations-frozen.test.ts:237`, essais l. 187-211) ; les préalables sont tous
   traités (registre mis à jour par `583f3d9c` ; examen de `ProvidersPage.tsx` consigné, `REGISTRE…:498` ; témoins « conçu » construits ;
   entrée de `migrations-frozen.test.ts`) ; points 9, 39 (pour CF0) et 49 du §5 fermés.
2. **Numéros de ligne périmés au §2.18 et au §2.20.** **Juste ; fait** (finition 1 : reprise incomplète, complétée au §8.10, point 5). Les finitions de CF0 avaient corrigé le §2.18 à `583f3d9c`, mais
   CF0 elle-même a ensuite décalé `service.ts`. La v13 relit à `bedbb95e` : `INCOMING_MANUAL` l. 294, gardes l. 468, 564, 707, 1012 et
   1321 (§2.3, §2.18) ; comparaison d'un champ `spreadsheet.ts:945-973`, « encore jamais synchronisé » l. 947-954 (§2.20) ; maître « la
   source » l. 966-969 (§2.11, CF8 point 15). L'en-tête ne prétend plus que « chaque numéro » est vérifié : il nomme les sections relues
   à `bedbb95e` ; les autres gardent la tête qu'elles citent. Table des numéros utiles aux tranches à construire : §1.12.
3. **« `PROPFIND` puis `GET` » au lieu d'un seul `GET`.** **Juste ; fait.** Corrigé au §3.2 et au §3.5 par la construction de CF0 ; la
   v13 corrige le dernier endroit, le §2.2, qui décrivait au présent la version d'avant CF0. Confirmé par la sonde v13 (défaut injecté) :
   l'analyse envoie un `GET`, le test de connexion un `PROPFIND` (§1.8, point 12).
4. **Pas d'essai négatif de CF-E1b sur une connexion d'un autre projet que le poste garde.** **Juste ; livré par la tranche.**
   `tests/integration/connectors-acces-realignement.test.ts:362` : après réalignement, un compte « collab » d'Alpha appelle `analyse`,
   `getSync` et `syncs` sur une connexion et une trace de Beta, projet que le poste garde (préconditions vérifiées : Beta, sa connexion et
   sa trace sur le poste, historique vide) ; refus qui nomme Beta ; témoin : Alpha reste permise. **Sonde v13** : rouge contre un crochet
   qui rend le projet de la première connexion du poste (Alpha) et contre un crochet qui lit l'`id` de `getSync` comme un identifiant de
   connexion ; vert à la tête (§1.8, point 12 ; §2.11 ; §3.2).
5. **Couplage d'essais avec T1c de `sync-documents` non écrit.** **Juste ; fait.** Écrit au registre (`REGISTRE…:493-496`) et dans le
   critère « Terminé » de T1c (`sync-documents.md:2321-2322`) ; la v13 l'écrit dans cette fiche : CF-E1b est intégrée la première, donc
   T1c rejoue `connectors-acces-realignement.test.ts` et `connectors-equipe-constat.test.ts` (§2.11 « CF-E1b », §3.4).
6. **Règle d'origine : le profil joint n'est qu'une attestation par son auteur.** **Juste ; fait.** Limite écrite au §2.17 (« une
   attestation, pas une preuve » : lecture seule tant que l'administrateur n'a pas rédigé de profil ; un profil faux peut laisser écrire
   un enregistrement qui perd un champ chez l'outil) et dans la ligne de risque du §6 ; §4 nuancé (« prouvée ou attestée »). Parade
   proposée [P] pour CF-W : avertissement fixe à l'écran du réglage du sens pour un descripteur qui n'est pas fourni. CF-W et CF-X ne sont
   pas prêtes : aucun essai n'est à écrire avant elles.

**Ce que j'ai changé en plus, trouvé en vérifiant** :
- **état réel** à `bedbb95e` (§1.12) : CF0, CF-E1b et CF-C intégrées ; la v12 disait CF-C « refusée au second tour » ; conséquences tirées
  pour CF1b, CF2, CF4 (O-1), CF6 (ressources fixées ; OAuth sur CalDAV, point 50), CF7 (n'attend plus CF-C), CF-W2 et les sous-lots REST
  (outil de CF1b), Trello (point 51) ;
- **sections de CF0 et de CF-E1b** (§2.11, §2.18, §2.19, §3.2) réécrites pour décrire ce qui est intégré, marqué [V], avec les finitions
  livrées (registre l. 498) ;
- **demande O-10** des assistants appliquée (§2.14, §2.22, §2.24, §3.1, §3.3, §5 point 24) ; état d'`ap-T0` relu (lancée, non intégrée) ;
- **§3.5 refait** : CF1a, puis CF-V (partie code ; retirée des tranches prêtes par la finition 1, §8.10 point 1) ; table des tranches des autres domaines prises au registre ; règle « une tranche à la
  fois » et fichiers partagés de la ligne CF ; vagues suivantes ; **CF1a détaillée au §3.2** (fichiers, fonctions, onze essais nommés
  avec leur défaut injecté, critère « terminé ») ; elle gagne le choix générique des sources dans `ConnectionForm.tsx` (sans lui, CF3,
  CF3b, CF-F et CF7 auraient chacune touché ce fichier, ou aucune source n'aurait d'écran) ;
- **CF-V découpée** en une partie code (déclarée prête en v13 ; plus prête depuis la finition 1, §8.10 point 1), qui ne touche plus
  `ProvidersPage.tsx`, et une exécution par connecteur ;
- **liste des fichiers des tranches prêtes** ajoutée après le §3.5 ; essayée sous le titre « Fichiers attribués » (que la procédure
  demande et que `check-overlaps.mjs` lit), elle révèle la double attribution M et CF au registre et fait échouer `npm run lint:overlaps` :
  elle garde donc un autre titre jusqu'au transfert (§5, point 52) ;
- **P-8** refaite sur un clone complet (le clone de la session était superficiel) : 14 branches non intégrées, aucune n'ajoute de code ;
- **sondes v13** (§1.8, point 12) ; **section « Livraisons à intégrer »** (après le §7) ; points 50 à 53 du §5 ; estimations du §7.

**Ce qui reste ouvert après la v13** : aucune question au propriétaire (`…/scratchpad/v13/questions-proprietaire.md` : « aucune ») ;
O-1 de la note CF-C ; le transfert de la zone de M à CF au registre, à faire avant CF1a (point 52) ; le mécanisme de CF-WK (point 40) ;
OAuth sur CalDAV (point 50) ; Trello (point 51) ; zones AP et SEC pour les tranches futures (point 53) ; documents de la coordination
(points 12, 14, 17) ; la preuve rouge puis verte de chaque essai de CF1a et de CF-V, dans leur tranche.

### 8.10 Réponses à la relecture v13, tour 1

La relecture d'architecte de la v13 (2026-10-20, texte reçu en annexe « Relecture d'architecte de la v13, tour 1 ») a approuvé la fiche avec six défauts mineurs. Chacun a été
relu au code de `bedbb95e`, identique à `HEAD` (`1521ac6d`) pour `src/`, `tests/`, `scripts/` et `package.json`. Les défauts qui portent
sur des essais de CF1a ont été éprouvés par la sonde f1 (§1.8, point 13). La fiche reste la v13 (finition 1).

1. **CF-V (partie code) : libellé « choix de la session CF » au §3.5, « choix de M » au §2.23 et au §5.** **Juste ; tranché selon le
   registre.** `TECH.etats-integration` est tenue par M (`REGISTRE…:221` à `bedbb95e`, l. 222 à `5500afbd`). La zone CF (l. 87) ne la
   nomme pas, et le transfert du point 52 non plus. Le responsable est donc écrit d'une seule façon, M, au §2.14, au §2.23, au §3.3, au
   §3.5 et au §5, point 19. Conséquence : **CF-V (partie code) n'est plus déclarée prête.** Elle le redevient quand la coordination
   inscrit au registre l'une de ces issues : le transfert à la session CF de `TECH.etats-integration`, ou du seul libellé qualifié des
   connecteurs (recommandé [P]) ; ou le choix de M, consigné (§5, point 19 ; ajout au point 52). L'en-tête, le §0, le §3.1, le §3.5
   (texte, table, vagues, « Pas prêtes »), la liste « Fichiers des tranches prêtes » (CF-V retirée) et « Livraisons à intégrer » le
   disent. CF1a reste prête avec son préalable de transfert (point 52) : ses choix (points 38 et 46) portent sur des fichiers que la ligne
   CF du registre donne à la session CF. Le libellé de CF-V relève d'une fonction transversale qu'aucune ligne ne donne à CF.
2. **R-7 : le cas « `PATCH` coupé, un seul `PATCH` reçu » ne pouvait pas échouer.** **Juste ; corrigé et prouvé.** La reprise n'a lieu
   que si l'origine a été jointe avec succès dans le processus depuis moins de dix minutes (`mayReuseConnection`, `remote.ts:120-123`,
   appliquée l. 147 ; `lastExchange`, l. 110, posé l. 138). R-7 a maintenant une précondition dans le même essai : un `GET` abouti vers
   la même origine, puis un `GET` coupé repris une fois. Les deux `GET` reçus sont l'assertion qui prouve que la connexion pouvait être
   reprise. Viennent ensuite `PATCH`, `PUT`, `POST` et `DELETE` coupés, un cas chacun : un seul envoi reçu. Le `GET` coupé suit la même
   règle, avec un cas de plus au premier échange (aucune reprise). Sonde f1 :
   - chaque méthode d'écriture ajoutée à `RETRYABLE_METHODS` rend son cas rouge ;
   - la reprise retirée rend la précondition rouge ;
   - le cas sans précondition (forme de la v13) reste vert avec « `PATCH` repris », comme la relecture l'avait montré avec `PUT`.
   Écrit au §2.6 et au §3.2 (R-7 a à f).
3. **R-11 : impossible à écrire tel quel avec l'outillage d'essai du dépôt.** **Juste ; remplacé.** Les essais tournent en `environment:
   'node'`, sans document simulé, et aucune dépendance n'est ajoutée. Le choix des genres et la requête de création sortent du composant :
   - `src/renderer/features/connectors/sources/source-choice.ts` (nouveau, ajouté aux fichiers de CF1a) : `restDescriptorsOffered`,
     `offeredSourceKinds`, `sourceCreateRequest` ;
   - `RestSourceForm.tsx` exporte une vue sans effet, `RestSourceFormView`, rendue en statique (`renderToStaticMarkup`, comme
     `connectors-equipe-bandeau.test.ts`) ;
   - `SourceFormProps` reçoit le catalogue (`sources/registry.ts`, ajouté aux fichiers).
   R-11 a quatre cas, chacun avec son défaut. Le premier (aucun choix sans entrée activable) a le défaut « genre proposé sans lire
   `activatable` ». Sonde f1 : à la tête, fichier rouge ; avec des prototypes minimaux, quatre verts ; chacun des cinq défauts rend son
   cas rouge ; frontières conformes, contrôle de types vert. Un e2e a été écarté : l'application assemblée de CF1a n'a aucune entrée
   activable, et le produit n'a pas de crochet d'essai pour en injecter une. Les e2e existants (`connectors.spec.ts`, `providers.spec.ts`)
   sont rejoués. R-1 crée sa connexion avec la requête de `sourceCreateRequest` : l'écran et le service jugent la même forme. Pour cela,
   `source-choice.ts` n'importe que `src/core/**` ; la sonde a montré qu'un import de `registry.ts` fait échouer `tsc -p
   tsconfig.node.json`.
4. **R-9 et §2.18 : motif mal prédit pour l'essai des l. 149-158.** **Juste ; corrigé, motifs exacts vérifiés.** La sonde f1 ouvre la
   règle 1 à `rest` et traite `incoming`, comme le fera CF1a. Les l. 23 (attente exacte l. 32), 70 (l. 73) et 76 (l. 81) reçoivent le
   motif exact de la règle 5 ; les l. 84 (l. 87) et 149 (l. 155), celui de la règle 2. Avec ces motifs écrits entiers et ancrés (`^…$`) :
   17 verts sur 17 ; à la tête, cinq rouges. Corrigé au §2.18 et au §3.2 (R-9 a).
5. **Numéros de ligne : reprise du mineur 2 de la v12 incomplète.** **Juste ; fait**, et étendu aux numéros trouvés en relisant :
   - §2.20 et §2.14 : `project`, `file`, `result` de `ConnectorFieldChange` aux l. 407-409 ;
   - §2.14 : `ConnectorPolicyRun` l. 577-584 (`analysis` l. 582) ; `connectors/index.ts:35-39` ; `types.ts:772` ; règle 11 de
     `docs/chantiers/README.md` aux l. 65-67 (l. 81-83 à `5500afbd`) ;
   - §2.14, registre : contrat sous `UC39.connecteurs` l. 198 ; `TECH.etats-integration` l. 221 ; trouvés en relisant la table,
     `UC38.extensions` l. 193 (au lieu de 189), `TECH.transport-http` l. 220 (210), IDENTITE l. 190 et 253 (186, 243),
     `TECH.operations-sensibles` l. 255 (245) ; tous à `bedbb95e` ;
   - §3.3 (CF-V), §1.12, §2.14 : `ConnectorCatalogDescriptor` l. 34-54, `alsoFamilies?` l. 39 ;
   - §1.11 : maître « la source » l. 966-969 et `stationCopies?` l. 772, déjà faux à `4a291a08` ; de même au §1.12, au §3.3 (CF-WK) et au
     §5, point 40 ;
   - §1.12 : liste des commits complétée (`f0a70fff`, `989041f2`), 16 en tout ;
   - §1.2 et §2.11 (sections historiques) : numéros du registre marqués de leur tête (`4a291a08`), avec ceux de `bedbb95e`.
   L'en-tête nomme les sections relues à `bedbb95e` : §2.3 à §2.6, §2.14, §2.18, §2.20, §3.2 « CF1a » et §3.3 « CF-V ».
6. **Deux mécanismes pour la source des descripteurs ; une fonction du noyau qui appellerait le service.** **Juste ; un seul mécanisme,
   deux couches.**
   - **Mécanisme** : `availableDescriptors(session: WorkspaceSession | null)`, seule signature (la session sert à CF-S) ;
     `usageContextFor(session)` (`activatable`, `entryOfDescriptor`, `descriptorOf`) devient le contexte par défaut de `ConnectorService`
     (l. 355). La règle d'usage (règles 5 et 6) et la lecture lisent le même `this.usage` ; les essais n'injectent que lui. Écrit au §2.4,
     au §2.12, au §2.18, au §3.2 (points 7 à 9) et au §3.3 (CF-S).
   - **Contexte de lecture** : `SourceReadContext` nommé au §3.2 (point 6) : configuration réseau, secret, descripteur, valeurs, colonnes
     reliées, budget restant.
   - **Couches** : `resourceUrl` (noyau) construit et encode seulement ; le contrôle d'adresse est fait par `exchange` et
     `exchangeTyped` (service), comme par `send` aujourd'hui (`remote.ts:126-129`), pour toute adresse autre que `remote.url`. `paging.ts`
     ne contrôle rien non plus. Écrit au §2.4, au §2.5 et au §3.2 (points 1, 3, 5).
   - Sonde f1 : un noyau qui importe le service fait échouer `check-boundaries.mjs` (code 1) ; la forme retenue passe les frontières et
     le contrôle de types, et garde 152 essais verts.

**Ce que j'ai changé en plus, trouvé en vérifiant** :
- §3.2 (CF-R) et §3.3 (CF-X) disaient CH-78 et CH-86 « encore actifs » au registre : leurs statuts sont corrigés depuis `583f3d9c`
  (`REGISTRE…:650` et `:658` à `bedbb95e`, « statut corrigé le 2026-10-19 »). Corrigé.
- R-10 : le cas `a/../b` de la v13 ne sortait pas du chemin de base (à cette profondeur, `..` reste sous `/api/v4/`), donc le défaut
  « sans `encodeURIComponent` » ne le rendait pas rouge sur « reste sous le chemin de base ». Remplacé par `../../../x`, qui sort sans
  encodage [V, sonde f1].
- R-4 : le défaut « suivant sans `allowedUrl` » est rattaché à l'échange du service, où le contrôle se fait (« contrôle d'adresse retiré
  de l'échange ») ; chaque essai de CF1a a au moins un défaut nommé, R-7 et R-11 un par cas.
- CF1a gagne deux fichiers d'écran (`sources/source-choice.ts`, nouveau ; `sources/registry.ts`) : §3.2, §3.4, §3.5, liste des fichiers.
  Taille et estimations du §7 inchangées [H].
- `node scripts/controle/check-overlaps.mjs --statique` sur la fiche finie : code 0, « aucun chevauchement trouvé » (la liste des
  fichiers garde son titre provisoire, point 52).

**Ce qui reste ouvert après la finition 1** : aucune question au propriétaire. Restent : le transfert du point 52 (avant CF1a) et celui
du point 19 (avant CF-V, partie code), par la coordination ; les cas marqués « non » dans la table du §3.2, à prouver dans la tranche ;
le reste comme au §8.9.

### 8.11 Réponses à la relecture v13, tour 2

La relecture d'architecte du tour 2 (2026-10-20, texte reçu en annexe finale) porte sur la finition 1. **Verdict reçu : « refusée »**,
pour un seul motif : le défaut mineur 1 (R-5 ne pouvait pas échouer avec son défaut nommé), la consigne de la relecture excluant
l'approbation dans ce cas. Aucun défaut bloquant ni majeur ; cinq mineurs. La relecture confirme le traitement des six défauts du
tour 1, dont R-7, R-9 et R-11 par sonde (sa synthèse, points 1 à 6). Chaque défaut a été relu au code de `bedbb95e`, identique à `HEAD`
(`1521ac6d`) pour `src/`, `tests/`, `scripts/` et `package.json`. Ceux qui portent sur un essai ont été éprouvés par la sonde f2 (§1.8,
point 14), e2e compris. La fiche reste la v13 (finition 2). L'en-tête suit le verdict reçu : « finition 1 refusée au tour 2 ;
finition 2 non relue ».

1. **R-5 : le défaut « `maxBytes` par échange au lieu du budget restant » ne rendait pas rouge le cas « 50 pages de 1 Mio »** (motif du
   refus). **Juste ; corrigé par la voie (a), complétée par la voie (c), et prouvé.**
   - **Une seule borne** (§2.3) : chaque échange reçoit `maxBytes` = budget restant ; la somme des corps lus ne sert qu'à calculer ce
     reste. La phrase « sur le modèle de `caldav.ts:160-168` » invitait à écrire aussi la somme comme seconde borne ; elle est remplacée.
     CalDAV additionne après lecture (`caldav.ts:167-168`) et peut lire une ressource entière de trop ; la source ne reprend pas cette
     forme.
   - **R-5 coupé en deux cas** (§3.2). R-5 b observe la borne passée à chaque échange. Il remplace `exchange` par `vi.mock`, avec une
     enveloppe qui note `opts.maxBytes` et la taille rendue, puis appelle l'échange réel. Précédents au dépôt de `vi.mock` avec
     l'original et de `vi.hoisted` : `imports-access-leftover-interne.test.ts:24-25`, `sync-station-verrou.test.ts:17`.
     `SourceReadContext` ne change pas : l'échange n'y entre pas, et le mécanisme reste unique (tour 1, défaut 6).
   - **Sonde f2.** Avec la conception, l'essai est vert : 11 requêtes, bornes décroissantes de 10 485 760 à 109 octets, refus avec
     motif. Avec le défaut nommé, somme gardée, le refus et le compte de requêtes restent verts, comme dans la sonde rf1 ; mais la borne
     de l'échange 2 est rouge (« expected 10485760 to be 9437195 »). Voie (c) : le défaut « aucun budget total, seule la borne de 10 Mio
     par échange » est rouge (50 pages lues, aucun refus).
   - **Numéro de ligne.** La relecture situe la somme de CalDAV aux l. 165-166. À `bedbb95e`, la somme est l. 167 et le refus l. 168 ;
     les l. 165-166 traitent les réponses 404 et les autres statuts [V, `sed -n`]. La fiche cite désormais `caldav.ts:162-168`, au §1.2
     et au §2.3.
2. **Critère « Terminé » de CF1a satisfait par un rouge à la tête.** **Juste ; resserré.**
   - « Terminé » (§3.2) : chaque ligne doit être rouge **avec son défaut nommé**, défaut et sortie consignés, puis verte.
   - Un rouge à la tête ne compte que pour un comportement qui existe à la tête : R-9 a ; R-1 et R-2, avec les modules nouveaux
     présents et le service de la tête. R-12 aussi est vert à la tête : sa preuve est son défaut.
   - Un échec au chargement, faute de module, ne prouve rien.
   - Le critère (4) du §3.5, texte de la consigne, garde sa lettre ; son application à CF1a est écrite à sa suite. La ligne CF1a du
     §3.5 et l'en-tête le disent aussi.
   - Chaque ligne de la table a désormais au moins un défaut nommé. R-3, R-6, R-8 et R-10 en ont un par sous-cas. R-11 d n'est plus
     « rouge à la tête ».
3. **Branchement des écrans de CF1a sans essai capable d'échouer.** **Juste ; deux essais ajoutés et une limite écrite.**
   - **Condition d'affichage : essai e2e nouveau R-12** (`tests/e2e/connectors-sources.spec.ts`), dans l'application assemblée. Il
     vérifie l'absence du choix, promesse visible de CF1a : libellés exacts du groupe « Emplacement du fichier », pour un tableur et pour
     un agenda, et aucun texte « Depuis un outil ». Sonde f2, avec une construction et un e2e réels sous `xvfb-run` :
     - vert à la tête et avec le prototype ;
     - rouge avec « choix rendu sans condition » ;
     - rouge trois fois sur trois avec une variante qui lit le catalogue sans `activatable`. Ce rouge suppose le catalogue chargé avant
       l'attente : la preuve de ce défaut reste R-11 a ;
     - les e2e existants `connectors`, `connectors-webdav` et `providers` restent verts avec le prototype.
     CF1b inversera R-12 pour le tableur (§3.3, §3.4).
   - **Filtre de `RestSourceForm` : `vi.mock` dans R-11 d.** `PROVIDED_DESCRIPTORS` est remplacé par `[ESSAI]`. Le défaut nommé
     « descripteurs fournis rendus sans lire le catalogue » rend le cas rouge. Sans `vi.mock`, le même défaut laisse le cas vert, comme
     la relecture l'a dit [V, sonde f2].
   - **Envoi : limite [O]** écrite au §3.2, point 11.
     - En CF1a, aucun essai n'atteint le gestionnaire d'envoi d'une source : l'application assemblée n'a aucune entrée activable.
     - Une requête bâtie à la main sans `direction` serait refusée par le service (règle 2 ; R-9 b), jamais acceptée en silence.
     - L'e2e de CF1b (`connectors-rest.spec.ts`) crée une source par le formulaire et garde ce chemin.
     - Extraire une fonction de plus ne changerait rien : un gestionnaire qui ne l'appellerait pas échapperait encore aux essais
       unitaires.
4. **`connectors-usage-guard-commun.ts` attribué sans changement écrit.** **Juste ; changement écrit** (§3.2, point 12).
   - Option `rest` de `useGuardEnvironment` : un serveur REST simulé démarré à côté du serveur WebDAV, rendu en `g.rest`.
   - `expectRefusedEverywhere` exige aussi le journal REST vide quand ce serveur est démarré.
   - Sans l'option, rien ne change pour les fichiers qui l'emploient.
   - R-9 b passe de `connectors-usage-guard.test.ts` à `connectors-rest.test.ts`, qui emploie `{ usage, rest: true }` : il a besoin d'une
     entrée activable et d'un serveur REST (« analyse permise »). `connectors-usage-guard.test.ts` ne garde que R-9 a.
5. **[P] Adresse d'une source : valeur `..` et base sans « / » final.** **Juste ; corrigé et prouvé.**
   - (a) **Valeurs « . » et « .. ».** Encoder les points ne suffit pas : le parseur d'adresse résout `%2E%2E` comme `..` [V, `node`].
     - La règle 6 refuse donc une valeur de `params` égale à « . » ou « .. ».
     - `resourceUrl` refuse, en seconde défense, tout segment « . » ou « .. » après substitution, deux valeurs « . » accolées
       comprises.
     - Cas ajoutés à R-10, un défaut chacun. Sonde f2 : verts, et chaque défaut rouge.
   - (b) **Racine d'une base REST.** C'est le chemin de base terminé par « / », ajouté s'il manque, pour `resourceUrl` comme pour
     `allowedUrl` (§2.4 ; §3.2, points 1 et 5). Une base sans « / » reste admise : `validate` ne l'exige pas, et la comparaison se fait
     sur une limite de segment.
     - Cas ajouté à R-4 b. Sonde f2 : `/api/v4evil/x`, `/api/v4/../v4evil/x` et `/api/v4/%2e%2e/v4evil/x` sont refusées, sans
       requête ni jeton.
     - Le défaut « racine sans « / » final » est rouge, de même que la racine de la tête (dossier du fichier).

**Observations de la relecture, reprises** :
- R-7 a : « serveur neuf » écrit (origine jamais jointe dans le fichier), au §2.6 et au §3.2 ;
- R-9 b : la parenthèse « (`GET` puis `PUT`) » devient « une requête au lieu de 0 » ;
- R-10 : les deux formes `Authorization` et `authorization` sont nommées ;
- R-8 : un défaut par sous-cas ;
- R-7 f : la précondition d'une première synchronisation est écrite ;
- annexes des relectures de la v13 : le texte reçu est placé dans un bloc délimité, pour que ses titres n'entrent plus dans le plan de
  la fiche. Il est inchangé ; un script l'a vérifié pour les deux annexes ;
- §0 : les relectures de la v13 y sont résumées.

**Points de la consigne de cette finition, relus** [V] :
- **R-7, cas `PATCH` coupé** : la précondition, un échange abouti vers la même origine pour que `mayReuseConnection` joue, est confirmée
  par les sondes f1 et rf1. Chaque méthode d'écriture ajoutée à `RETRYABLE_METHODS` rend son cas rouge. Inchangé.
- **R-9, motifs exacts** : confirmés par les sondes f1 et rf1. Inchangés.
- **Mécanisme unique et couches** : inchangés. La finition 2 n'ajoute rien à `SourceReadContext` ; R-5 b passe par `vi.mock`.
  - Le refus des segments « . » et « .. » de `resourceUrl` est dans le noyau et n'importe que `src/core/**` (`contracts/errors`) :
    `check-boundaries.mjs` rend « conformes » (sonde f2).
  - Le contrôle d'adresse reste dans l'échange du service.
- **Numéros de ligne** : `caldav.ts:160-168` est remplacé par `162-168` au §1.2 et au §2.3. Les autres numéros cités par la relecture
  ont été relus et sont exacts (« Vérifié en finition 2 de la v13 »).
- **CF-V et le libellé « vérifié »** : le responsable est écrit d'une seule façon, **M**, conforme au registre
  (`TECH.etats-integration`, `REGISTRE…:221` à `bedbb95e`, l. 222 à `5500afbd`) ; la relecture du tour 2 l'a confirmé. **CF-V
  (partie code) n'est pas déclarée prête** tant que la coordination n'a pas inscrit au registre le transfert de cette fonction, ou du
  seul libellé qualifié des connecteurs, à la session CF (§5, point 19). Un `grep` ne trouve aucune phrase qui la dise prête hors de
  l'historique.

**Ce que j'ai changé en plus, trouvé en vérifiant** :
- §3.4 : la ligne de `connectors-usage-guard.test.ts` disait « motifs des règles 5 et 6 ». Les motifs exacts de R-9 a sont ceux des
  règles 5 et 2 (§2.18) ; corrigé.
- §8.9, §8.10 et l'en-tête renvoyaient à « l'annexe finale », qui ne l'est plus : les renvois nomment leur annexe.
- La consigne de cette finition annonçait une relecture du tour 2 approuvée et demandait l'en-tête « v13 approuvée au tour 2 ». Le texte
  reçu (annexe finale) dit « Verdict : refusée » : l'en-tête suit le texte reçu.

**Ce qui reste ouvert après la finition 2** : aucune question au propriétaire. Restent :
- le transfert du point 52, avant CF1a, et celui du point 19, avant CF-V (partie code), par la coordination ;
- les cas marqués « non » dans la table du §3.2, à prouver dans la tranche ;
- la limite de l'envoi d'une source en CF1a, gardé à partir de CF1b ;
- le reste comme au §8.9.

### 8.12 Réponses aux relectures adverses de la construction CF1a (1 à 4), et finition 3 (reprise du 2026-10-23)

**Cadre.** La relecture d'architecte du tour 3 (finition 2, texte reçu en annexe) a refusé la fiche pour un défaut majeur (quota restant
dans l'empreinte) et cinq mineurs sur les essais de CF1a. Le propriétaire a répondu Q-CF-F (« Construire, corriger en route ») : ces
défauts ont été corrigés **pendant la construction** (entrée « Livraisons à intégrer », « Défauts du tour 3 corrigés en
construction »), puis la construction a été relue par quatre relectures adverses (code, sécurité, essais), dont les textes reçus sont
dans les quatre dernières annexes. Chaque réponse ci-dessous a été construite par une reprise, puis vérifiée par la relecture
suivante ; aucune n'est une simple affirmation de la fiche. Résumé, défaut par défaut :

**Relecture adverse 1** (2026-10-20, « Verdict : refusée » ; un essai incapable d'échouer, sept mineurs et la documentation) →
**reprise 1** (`f859ffa3`, `ec55d083`), vérifiée par la relecture 2 :
1. R-3, second cas, incapable d'échouer avec « forme canonique réduite à l'identifiant » (motif du refus) : cas de service de
   l'empreinte publiée (`analysis.file.sha256`) ajouté ; rouge avec le défaut dans `canonicalSource` comme par le service (`linked: []`).
2. et 3. Boucle de lecture (plus de 50 pages ; page écartée par `skipIf`) : deux cas « R-4 a dans le moteur », chacun rouge avec son
   défaut.
4. « Une seule attente » de quota : cas de deux 429 de suite, rouge avec « attentes répétées ».
5. Doublon propre aux sources : cas « la même source refusée, autre projet ou filtre acceptés », rouge avec « refus par adresse ».
6. R-5 b mesurait le tas retenu, pas le pic : mesure du pic du tas et des tampons pendant la lecture, avec ses deux défauts (rendue
   stable par la reprise 3).
7. Attribut `pattern` ignoré par Chromium : motifs compilés comme le navigateur (`^(?:motif)$`, drapeau `v`) par le schéma et la règle 6,
   motifs d'essai échappés ; vérifié dans Electron 44.7.0.
8. Documentation : §2.3, §3.2 et « Terminé » mis à jour.

**Relecture adverse 2** (2026-10-20, « Verdict : approuvée » ; sept mineurs, une information) → **reprise 2** (`3778c2ea`, `a46a5b12`),
vérifiée par la relecture 3 :
1. `offset-total` : un total illisible n'est plus lu comme 0 (motif, jamais la fin ; `"30"` lu 30).
2. Contrôles de `validate` propres à une source (clé « Identifiant », colonnes du descripteur, en création et en modification) : essayés.
3. Nombre de pages hors de l'empreinte : cas « 2 pages puis 3 », rouge avec « pages dans l'empreinte ».
4. Budget de temps de la lecture et `rateDecision` : essayés dans le moteur (rendu déterministe par la reprise 3).
5. `descriptor-source.ts` : essai nouveau `tests/unit/connectors-descriptor-source.test.ts`.
6. Phrase de la livraison contredite : corrigée, comptes refaits.
7. Cellule coupée jamais signalée : coupure comptée et signalée par l'analyse (R-5 c).
8. Information (doublon comparé sur l'objet `source` rangé) : renvoyée à CF1b (limite écrite).

**Relecture adverse 3** (2026-10-20, « Verdict : refusée » ; un majeur, trois mineurs, une information) → **reprise 3** (`ec0ea5d3`),
vérifiée par la relecture 4 (son compte rendu `reprise-3.md` n'avait pas été écrit : l'agent a été interrompu par la pause ; ce qu'il a
fait est relevé par le commit, par `rapports-agents/defauts-reprise-3/` et par la relecture 4, §2 ; `913bed62` l'a reconstitué depuis,
`pause-2026-10-20/rapports-agents/reprise-3.md`) :
1. **Majeur** : R-5 b (pic) instable sous charge → 40 pages de 1 Mio, seuil de 20 Mio, meilleure de trois ; stable dans cinq passages
   sous charge et dans la suite complète ; les deux défauts du pic restent rouges (39 à 42 Mio).
2. Avertissement de coupure dans l'empreinte, et colonne non reliée qui faisait refuser l'application → les deux voies : coupures des
   seules colonnes reliées comptées (`recordsOfPage(d, body, linked)`), avertissement retiré de l'empreinte ; essais W7 et « hors de
   l'empreinte » ; défauts K1, K2, K3 rouges.
3. R-6 dépendait de l'horloge réelle → horloge d'essai (`vi.spyOn(Date, 'now')`), aucun délai réel ; défauts I2, J2 rouges.
4. Compte des coupures essayé à un seul → deux coupures sur deux pages, « 2 valeur(s) » exigé ; défauts J1, J4 rouges.
5. Information (documentation) : faite par cette finition (M3 de la relecture 4).

**Relecture adverse 4** (2026-10-23, « Verdict : approuvée ») → **finition 3** (cette révision, fiche seule) et **commit final de la
session** :
- **M1** (avertissement de coupure essayé à une première synchronisation seulement ; défaut N3 vert) : **non corrigé par cette
  finition**, qui ne change pas de code ; **corrigé ensuite par les finitions** (`913bed62` : cas « coupure signalée aussi à une seconde
  synchronisation », N3 rouge, seul rouge sur 56). À faire par la session : essai T1 (synchronisation appliquée sans coupure, puis cellule reliée
  de 12 000 caractères, « 1 valeur(s) » exigé à l'analyse suivante), défaut N3 joué rouge. Écrit au §2.3, au §3.2 (R-5 c) et à la
  livraison.
- **M2** (R-5 b sans marge de durée sous saturation artificielle) : **non corrigé par cette finition** ; **corrigé ensuite par les
  finitions** (`913bed62` : arrêt à la première mesure sous le seuil ; vert en 11,2 s sous 12 boucles sur 4 cœurs ; « corps gardés » et
  « octets gardés » rouges, 39 à 40 Mio). À faire par la session : arrêt à la
  première mesure sous le seuil (`r5b-arret-premiere-mesure.diff`, vérifié par la relecture) ou délai explicite, puis les deux défauts
  du pic rejoués. Écrit comme limite au §2.3 et à la livraison.
- **M3** (documentation) : **fait pour la fiche** (la relecture de la finition 3, défaut 6, a relevé que l'en-tête disait « fait » sans
  réserve) — §2.3 (bornes mémoire, coupure, empreinte), §2.18 et §3.2 en [V], tableau des essais avec chaque
  défaut nommé et son rouge (W7, « hors de l'empreinte », K1 à K3, J1, J4, I2, J2, N1 à N10, T1), comptes de la relecture 4 (43
  fichiers, 588 essais, 55 cas dans `connectors-rest`), limites, entrée « Livraisons à intégrer ». Le tableau `defauts-injectes.md` est un
  rapport d'agent recopié tel quel dans `rapports-agents/` : il n'est pas réécrit ; les défauts de la relecture 4 sont dans le tableau du
  §3.2 et dans le texte reçu en annexe. Le compte rendu de la reprise 3 manque toujours (voir ci-dessus). **Ensuite** : `913bed62` met
  `defauts-injectes.md` à jour (relecture 4, finitions) et reconstitue `reprise-3.md`.
- **Point ouvert REV-DR-11** (§6 de la relecture) : inscrit comme **précondition de CF1b** (§2.16, §2.18, §3.1, §3.3 : tranche CF-G,
  essai tiré du témoin T2, et T3 pour le tableur) ; §2.24 révisé (D-UC08-2 et Q-PART remplacées par REV-DR-9, UC08-RO-IMPORT par REV-DR-9
  et REV-DR-11, SEC-3 par REV-DR-11). Le tableur existant (T3) est couvert par la même tranche : la règle de REV-DR-11 vaut pour
  « importer et connecteurs », sans distinction de genre ; la coordination en fixe l'ordre.
- **Informations** : I1 (N4, empreinte d'une source sans avertissements) : aucun changement, écrit au tableau ; I2 (écriture de Vitest
  dans `node_modules/.vite` du dépôt principal par un arbre lié) : §5, point 57 ; I3 (`Retry-After: 5`) : inchangé.

**Revue du propriétaire du 2026-10-20 et messages de la coordination** (finition 3) :
- REV-DR-11, REV-DR-12 (f), REV-IA-1, REV-IA-5 (b) et REV-EQ-1 citées mot pour mot (§1.1, par script, et §4) ; conséquences : §2.11
  (point 16, réglages d'équipe), §2.16 (droits selon la grille), §2.18 (droits hors de la règle d'usage), §2.21 (sens), §2.24 (UC-08,
  coédition), §3 (CF-G, CF-RC, CF1b après CF-G), §5 (points 54 à 57), §7 (tailles). Ce qui remplace UC08-RO-IMPORT et SEC-3 pour les
  connecteurs : REV-DR-11 avec REV-DR-9 (§1.1, §2.16). Ce qui dépend d'autres domaines : la grille (COORD, UC08), la règle par domaine
  commune avec l'import (SEC), le serveur commun (SD), le mécanisme des réglages d'équipe (COORD, AP, SEC), la coédition (SD).
- Messages de la coordination (`c08a1ac9`, `e6403753` ; `REPRISE.md` §6) : section « Fichiers attribués » renommée et complétée
  (`npm run lint:overlaps` code 0) ; en-tête et point 19 corrigés (libellé à CF, `TECH.etats-integration` à AP) ; file de
  `ProvidersPage.tsx` du registre reprise au §3.4 ; UC08-RO-IMPORT relue sous REV-DR-11 ; O-20 (identifiant de tranche dans les titres
  de commit) écrit au §3.5 et à la livraison ; zone de SEC sur `src/core/extensions/**` notée pour CF-X (§5, point 53).
- CF-V (partie code) redevient prête : critère vérifié au §3.5, détail de construction au §3.3.
- Consigne « retirer du §3.5 la mention « PAUSE » » : la fiche n'en contenait aucune (`grep -i pause` : 0 occurrence avant cette
  finition) ; rien à retirer. La note de pause et les rapports restent sous `pause-2026-10-20/`, hors livraison.
- **Aucune question au propriétaire** : la revue a tranché ce qui touche cette fiche ; les choix restants sont techniques ou de la
  coordination (§5, points 54 à 57). (Reprise 2 : la confirmation, par le propriétaire, de la lecture de REV-IA-1 par la coordination
  reste attendue ; elle est tenue par la coordination et touche CF-RC, §8.13.)

**Ce qui restait ouvert après la finition 3** : M1 et M2 (session ; faits depuis par `913bed62`) ; e2e et suite complète de la
livraison (session) ; intégration de CF1a et `npm run verify` sur l'assemblage (coordination) ; contrat de la grille avant CF-G ; le
reste comme au §8.11. La relecture de la finition 3 l'a refusée (§8.13).

### 8.13 Réponses à la relecture d'architecte de la finition 3 (2026-10-23, refusée) : reprise 2 de la fiche

**Cadre.** La relecture de la finition 3 (`b25248e4` sur `1e6f63f7`, fiche seule ; texte reçu en annexe finale) rend « Verdict :
refusée », pour un seul motif : CF-V (partie code) était déclarée prête alors que son critère (4) n'était pas rempli (défaut 1) ; six
autres mineurs, quatre informations, aucun bloquant ni majeur ; « Aucun de ces points ne demande de question au propriétaire ». La
reprise 2 ne change que la fiche ; le plan d'essais de CF-V est vérifié par une sonde sur un prototype hors du dépôt. Réponses, défaut par
défaut :

1. **CF-V (motif du refus)** — **fait** [V, sonde] (§3.3, §3.5 point 4, en-tête, §0) :
   - plan d'essais refait : 21 essais (V-1, V-2, V-3 en onze sous-cas, V-4 en cinq, V-5 en trois) ; **défaut nommé pour V-1** : D7
     « attribut posé sur une entrée de la version » (`verification` complète ajoutée à `catalog/webdav.ts`) et D8 « `LOCAL_TESTED_LABEL`
     ignoré », comme la relecture le proposait, plus D23 « présence de l'attribut non contrôlée » ;
   - **D3 → V-5** : V-5 (c) porte désormais sur le catalogue **et** sur toutes les entrées d'essai de V-2 à V-5 ; D3 y est rouge
     (constaté), ainsi que sur V-2 et V-4 (b) ;
   - **assertion `connectorActivatable` de V-5** : faite sur une entrée réelle du catalogue (`carddav`), chargée avec l'attribut par
     `vi.resetModules()` et `vi.doMock` du fichier d'outil, avec un témoin que l'attribut est posé ; défaut D21 « attribut rend
     activable » rouge ;
   - **un défaut nommé par contrôle de `verificationComplete`** : `run` (D1, D9), date (D2, D10), `head` (D11, D12), `e2e` (D13, D14),
     `platform` (D15), `basis` (D16), `humanRecipe` (D17 auteur, D18 date, D19 recette hors fichier Office), fichier Office (D4), état
     (D5), présence (D23) et, contrôle ajouté par la reprise, identifiant (D22) ; libellé D3, D6, D20 ;
   - **sonde** : copie `git archive` de `913bed62` sous `…/scratchpad/cf1a/sonde-cfv` (pas un `git worktree add`, qui aurait écrit dans
     `/home/user/project-os-desktop/.git/worktrees/`), `node_modules` en dossier de liens vers le dépôt principal sans `.vite` ni
     `.vite-temp`, `TMPDIR` du bloc-notes ; prototype minimal des deux fichiers de CF-V hors du dépôt
     (`…/scratchpad/cf1a/fiche-reprise-2/prototype/`) ; **23 défauts joués, 23 rouges sur les cas prévus** (contrôle de types à 0 sauf
     D23, rouge au contrôle de types comme voulu) ; prototype sain : 21 sur 21, 34 sur 34 avec `connectors-policy.test.ts`, avant et
     après ; `typecheck` et `lint:boundaries` à 0 ; neuf fichiers rejoués, 142 sur 142 ; sonde retirée ensuite ;
   - phrase du §3.5, point 4, et de l'en-tête corrigées. **CF-V (partie code) est rendue prête** : (1) aucune question ouverte ; (2)
     fichiers disjoints (refait : files de la table d'ordre de passage citées en entier, P-8 rafraîchie sur les sept branches de
     domaine, dont quatre avancées depuis la finition 3, et sur la coordination à `70102898`) ; (3) intégrable seule ; (4) vérifié par
     la sonde, à rejouer par la tranche.
2. **« Met à jour ce qu'il voit »** — **fait** (§0, §1.1, §2.16, §2.24, §3.1, §3.3 CF-G) : « met à jour ce que sa grille lui permet de
   modifier, et qu'il voit » (REV-DR-8, REV-DR-9, REV-DR-10) ; citation exacte de la préparation : « Pour Carla, si Marc l'ouvre, elle ne
   met à jour que ses actions, sans rien créer » (`domaine-F-2026-10-20.md`, §6, point 4, marquée [C]) ; G-1 écrit sur des objets
   modifiables, avec le sous-cas « vu mais non modifiable → mise à jour refusée » et son défaut ; **REV-DR-10 citée au §1.1** (cellules
   recopiées par script de `REVUE_2026-10-20.md` et de `DECISIONS.md`) ; la phrase « les autres décisions de la revue ne touchent pas
   cette fiche » remplacée par la liste de celles que la fiche emploie (REV-DR-7, REV-RE-1, REV-IA-5 (a) et (c), REV-PI-5 (b), REV-ST-3
   (b), REV-DO-3 (e)).
3. **REV-IA-1** — **fait** (§0, §1.1, §2.11 point 16, §3.1, §3.3 CF-RC, §3.5, §4, §5 point 55, §7) : « Ce que la décision demande »
   séparé en [D] (« laissé le choix »), [C] (lecture de la coordination), [P] (ce que la fiche en tire) et [O] ; **secret saisi par
   l'administrateur**, conformément à l'exemple acté de REV-IA-5 (b) ; la saisie « par la personne à qui il le confie », tirée du texte
   de l'option 1, est rangée en [O], non retenue ; CF-RC **dépend de la confirmation de la lecture de REV-IA-1 par le propriétaire**
   (`PLAN_REPRISE_2026-10-20.md`, §(e), point 2), tenue par la coordination, et non d'une question de la session CF (aucune trace de
   cette confirmation, ni à `913bed62` ni sur la coordination à `70102898`) ; **divergence avec la fiche SD** non intégrée (`sd` à
   `b258c5e7`, l. 4696-4697 : secret du connecteur de coédition au point) inscrite au point 55 comme point de coordination, et au §2.24.
4. **Messagerie** — **fait** (§0, §1.1, §2.16, §3.1, §3.3 G-5, §4, §5 point 54) : « Régler les connexions » limitée au réglage des
   comptes (`mailCreate`, `mailArchive`, `mailSetSecret`, `mailTest`) ; rattachement des lectures et des gestes d'usage en [O] au point
   54, nature d'aujourd'hui inchangée d'ici le contrat. Constat de la P-8 de contenu : la fiche UC08 v18 (non intégrée) range tout
   `mail*`, `create` et `update` de toute connexion, et `testRemote` autrement que cette fiche ; divergences inscrites au point 54, au
   contrat de la grille de trancher.
5. **Restes contradictoires** — **faits** :
   - §2.14 : colonne « Responsable » relue au registre à `1e6f63f7` pour toutes les lignes (`contracts/api/connectors.ts` à CF,
     `status.ts` à AP, `secret-binding.ts` à AP, `sync/**` à SD…) ; plus aucun « M » pour un fichier de la zone CF ;
   - §3.5 : la phrase sur « la seule file du registre » remplacée par la liste des cinq files qui touchent un fichier de la fiche
     (l. 574, 577, 578, 579, 580) ; aucune ne touche CF1a ni CF-V ;
   - §3.4 : file du registre de `connectors-portees.test.ts` et `connectors-station.test.ts` reprise (`ap-T6`, `ap-T15`, `ap-T14`) ;
     files de `assert-writable-inventory.ts` et de `recovery-fields.ts` ajoutées ; CF-RC ajoutée aux lignes `contracts/api/connectors.ts`,
     `connectors/index.ts` et `connectors/migrations.ts` ; `connectors-lecteur-partiel.test.ts` adapté par CF-G ;
   - §0 : minimum des six familles 10,9 à 16,4 (CF-G comprise) et minimum de sortie 33,2 à 51,9, reste 29,8 à 46,8 (sans CF-RC : 32,2
     à 50,1), comme au §7 ;
   - §2.18 : chaque numéro de ligne indique sa tête (`bedbb95e` ou `1e6f63f7`) : messages l. 79-119, `expectRefusedEverywhere` l. 148,
     règles 1 et 4 l. 77-80 et 101-104, `TREATED_REMOTE_KINDS` l. 35, à `1e6f63f7` ;
   - §6 : risque « Double attribution au registre » marqué fermé.
6. **M3** — **fait** (en-tête, §0, « Livraisons à intégrer », limites, §8.12) : « M3 fait pour la fiche » ; à la relecture,
   `defauts-injectes.md` et le compte rendu de la reprise 3 manquaient (agent de la reprise 3 interrompu) ; depuis, `913bed62` met le
   premier à jour et reconstitue le second : la fiche dit les deux états.
7. **Responsables proposés** — **fait** (§2.16, §3.3 CF-G et CF-RC, §5 point 54, §6) : fonction « domaine vu en entier », responsable
   unique proposé UC08 (variante SEC), ligne `UC08.domaine-vu-en-entier` proposée ; lignes `UC39.droits-grille` (CF-G) et
   `UC39.reglages-equipe` (CF-RC) proposées, responsable CF ; mécanisme commun de réglage d'équipe signalé comme fonction sans
   responsable, à désigner. Écrites comme **demandes à la coordination** : la session CF n'écrit pas le registre.

**Informations.** I1 (point ajouté dans « Réponse courte et lecture ») : dit au §1.1, mise en page. I2 (commit de l'issue (a) du point
19) : `c08a1ac9` ajoute la ligne `UC39.libelle-verifie` au registre, `e6403753` lève la retenue de CF-V ; corrigé dans l'en-tête, au §0 et
au §3.5. I3 (lectures ouvertes aujourd'hui à tout lecteur) : écrit au §2.16 et au point 54. I4 (manière d'intégrer CF1a) : écrite dans
l'entrée « Livraisons à intégrer » (31 fichiers à l'état de `cf1a-build`, la fiche ; pas `pause-2026-10-20/`, ni `31998413`).

**Demandes de la consigne de la reprise 2, en plus** :
- **Précondition REV-DR-11 de CF1b** écrite dans le détail de CF1b (§3.3) : constat de la relecture 4 (avec une entrée injectée, un
  compte qui ne voit pas tout le projet crée trois objets par une source, et deux par le tableur local), condition d'intégration (CF-G
  intégrée, G-1 et G-2 verts), e2e de CF1b avec un compte qui ne voit pas tout le domaine [P] ; risque ajouté au §6.
- **Entrée « Livraisons à intégrer » de `cf-CF1a`** mise à jour des commits de finition (`b25248e4`, `913bed62`, commit de cette
  reprise), de leurs vérifications (finitions : 3 fois 589 sur 589, N3 et les deux défauts du pic rouges) et de ce qui reste (e2e,
  suite complète).
- **Questions au propriétaire** : aucune (`…/scratchpad/cf1a/questions-proprietaire.md`). La confirmation de la lecture de REV-IA-1 est
  déjà demandée au propriétaire par le plan de reprise (§(e), point 2) et tenue par la coordination ; la session CF ne la repose pas.

**Ce qui reste ouvert après la reprise 2** : e2e et suite complète de la livraison de CF1a (session) ; intégration de CF1a et `npm run
verify` sur l'assemblage (coordination) ; contrat de la grille, avec les divergences UC08 du point 54 (coordination) ; confirmation de la
lecture de REV-IA-1 et secret de coédition (coordination, point 55) ; inscription des lignes proposées au §6 (coordination) ; e2e
`providers.spec.ts` de CF-V et rejeu des 23 défauts sur le code construit (tranche CF-V) ; la reprise 2 n'est pas relue.

## Annexe — dernière relecture d'architecte (v12, 2026-10-19), texte reçu
Verdict : approuvée.
- **minor** : Le choix de la barrière de version est marqué de deux façons contradictoires, et des préalables de CF0 n'apparaissent pas dans la table des tranches prêtes. Le §3.2, le §3.5 et le §8.8 disent « barrière retenue [P] » et « plus aucun choix laissé au moment A ». Pourtant, le §2.19 garde « Choix de la coordination au moment A de CF0 [O] », et le §5 point 4 reste ouvert (« la retenir ou écrire la limite »). D'autres points du §5 visent CF0 alors que la colonne « Question ouverte ? » de CF0 dit « aucune » : le point 49 (témoins « conçu », « à confirmer par M »), le point 39 (examen de chevauchement sur ProvidersPage.tsx avant CF0) et le point 9. Le point 9 a été vérifié : le registre, l. 567, dit encore CH-83 « actif » sur src/core/contracts/api/connectors.ts, et la fiche demande de le corriger avant la procédure de chevauchement. Aucun de ces points n'empêche CF0 d'être prête, puisqu'ils ne font au pire que réduire la tranche ou relèvent du rangement de la coordination. Mais la fiche doit le dire d'une seule façon : le §2.19 passe en [P] « retenue », le point 4 est fermé, et les préalables de coordination sont repris dans la ligne de CF0.
- **minor** : La fiche affirme que « chaque numéro de ligne écrit dans les sections à construire a été vérifié à 4a291a08 ». C'est faux pour deux sections. Au §2.18 (règle d'usage de CF0, règle 2), la fiche cite les gardes INCOMING_MANUAL à `service.ts:288,431,525` ; à la tête, la constante est l. 293 et les gardes sont l. 452, 546 et 985 (le §1.11 donne les bons numéros). Au §2.20 (CF-T), elle cite `spreadsheet.ts:612-633` et `:614-619` ; à la tête, la comparaison d'un champ est l. 945-973, comme le dit le §1.11. Il faut corriger ces deux sections ou nuancer l'affirmation.
- **minor** : Essai rouge de CF0, « connexion rest rangée : 0 requête ». La fiche dit qu'à la tête, la connexion est « lue comme du WebDAV, `PROPFIND` puis `GET` (annexe G3) ». Une sonde jouée à 4a291a08 (tête exportée sous /dev/shm, puis retirée) montre autre chose : `connectors.analyse` sur une ligne rangée en `remote.kind = 'rest'` envoie un seul `GET`. L'annexe G3 elle-même écrit « GET, GET, PUT » pour l'analyse suivie de l'application ; le `PROPFIND` vient de testRemote (G1). L'essai reste bien rouge à la tête, puisqu'il y a une requête au lieu de zéro. Seule la description est à corriger.
- **minor** : CF-E1b n'a aucun essai négatif qui vérifie que le crochet rend le projet de la connexion elle-même. L'essai rouge est l'inversion de R4 ; les cas Z, H1, P6, Q7 et U7 au rôle « collab » sont des cas positifs ; le cas « projet perdu » ne couvre qu'un projet retiré du poste. Un crochet qui rendrait un mauvais projet ne serait détecté par aucun essai : par exemple, s'il lisait l'id de getSync comme un id de connexion, ou s'il rendait le projet du compte. Il faut ajouter à connectors-acces-realignement.test.ts le cas suivant : après réalignement, un compte « collab » d'Alpha appelle analyse, puis getSync, sur une connexion ou une synchronisation de Beta, projet que le poste garde, et il est refusé. Cet essai est rouge contre un crochet qui rend un autre projet.
- **minor** : Le couplage d'essais du §3.5 ne cite que T1e. Or T1c de sync-documents, déclarée prête par cette fiche voisine, modifie le réalignement : versement au dossier de récupération des opérations `local` de raison `declared`, dont `connectors.apply`, et dossier écrit avant l'échange des copies. CF-E1b, elle, s'appuie sur le réalignement : connectors-equipe-constat R1 à R4, et connectors-acces-realignement. Il n'y a pas de fichier commun, mais il faut écrire que la seconde des deux tranches intégrée rejoue les essais de réalignement de l'autre.
- **minor** : Règle d'origine de l'écriture REST (§4, « pas une restriction de D-CF-5 »). Pour un descripteur saisi (CF-S), détecté (CF-D) ou proposé par l'IA (CF-IA), `both` exige que l'administrateur joigne un profil d'écriture. Or le rejeu compare ce profil au descripteur qu'il a lui-même écrit : c'est une attestation par l'auteur, pas une preuve de la sémantique partielle de l'outil. En pratique, un outil ajouté par l'administrateur reste en lecture seule tant que celui-ci n'a pas rédigé de profil. Il faut l'écrire comme une limite dans le §2.17 et dans la ligne de risque du §6. Cela touche CF-W et CF-X, qui ne sont pas des tranches prêtes.

Synthèse du relecteur : Relecture hostile de la fiche connecteurs-familles v12, à la tête 4a291a08. Le dépôt n'est pas modifié (`git status` vide). J'ai approuvé la fiche : aucun défaut bloquant ou majeur ne reste, seulement six mineurs.

**Décisions** [V]
- Je les ai comparées mot pour mot par script, de DECISIONS.md vers la fiche : D-CF-1 à D-CF-12, Q-CF-A à Q-CF-E, Q-PART, D-SD-7, D-SD-9, D-SD-11, D-UC08-2, D3, D4, D6, D7 et D8. Toutes sont présentes à l'identique.
- Les effets sont fidèles :
  - Q-CF-A : `ldap` refuse `both` ;
  - Q-CF-B : recette hébergée, recette humaine seulement pour les fichiers Office (lecture marquée [P]) ; CF-V vient après CF0, et une exécution facturable attend l'accord du propriétaire ;
  - Q-CF-C (a) : la lecture suit l'option (a) de DECISIONS_A_PRENDRE.md:853-861 ;
  - Q-CF-D (a) : CF-W2, CardDAV compris ;
  - Q-CF-E (a).
- J'ai refait le calcul du minimum de sortie : 31,5 à 48,9 unités, dont 2,0 à 2,9 faites, il reste 29,5 à 46,0. C'est exact.

**Défauts de l'annexe P** : les sept sont traités.
- Majeur : pointeurs bornés, `buildUpdateBody`, règle d'origine, trois essais.
- Mineurs : règle d'équipe par champ, tous les états autres que `applied` compris ; `exchangeTyped` et messages des issues « inconnu » et « non envoyé » ; refus CardDAV dans connectors-sens ; courriel CardDAV avec ses deux cas et un essai différentiel ; Q-CF-E sans objet depuis la décision ; incohérences corrigées.
- Au code : remote.ts:125-163, sync/index.ts:56, sync/service.ts:569, 2710, 2727, 3518 et 2829-2839, journal.ts:36 et 46-53, vcard.ts:16-26, 273-276 et 294. Tous exacts.

**Affirmations vérifiées**
- Numéros de ligne du §1.11 : service.ts, spreadsheet.ts, types.ts:754, access/service.ts:442, targets.ts:222, 231-232 et 240-246, contracts/api/connectors.ts:102, 113 et 129, ConnectionForm:55, ProvidersPage:319, les témoins webdav:97, caldav:73 et providers.spec:55, migrations.ts:35-44, archive.ts:291, 432 et 674-679, backup/index.ts. Tous exacts.
- Intégrations CF-E1a et CF-E0 : exactes.
- Documents de la coordination non suivis : confirmés (ECARTS, STATUS:86, guide).
- Registre:465-468 : exact.
- Arbres de travail : les trois en cours sont documentaires ; CF-C reconnaît n'avoir ouvert aucune page primaire.
- Recherche P-8 : 24 branches non intégrées, aucune ne contient les fonctions de CF0 ni de CF-E1b.
- check-overlaps.mjs : code 2, « vérification incomplète », comme annoncé.
- Les fichiers que les deux tranches doivent créer n'existent pas encore.

**Sondes**, sur la tête exportée par `git archive` sous /dev/shm/rev-cf-v12-sonde, dossier retiré ensuite
- Le témoin connectors-equipe-constat est vert à la tête (4 sur 4).
- Avec le prototype du crochet CF-E1b (access.ts plus une ligne d'index.ts), le contrôle de types est vert et seul R4 passe au rouge (connectors-equipe-constat.test.ts:214 : l'analyse est désormais permise). Restent verts connectors-station, connectors-portees, copies-titulaire, connectors-lien-orphelin, connectors-lecteur-partiel, les acces-fuites-*, documents-access et les essais access (38 fichiers, 256 essais). La tranche est donc intégrable seule et son essai peut échouer.
- Une connexion `rest` rangée dans la base est lue comme du WebDAV à la tête : `analyse` envoie un `GET`. L'essai « 0 requête » de CF0 est donc bien rouge à la tête.

**Tranches déclarées prêtes**
- CF0 et CF-E1b sont réellement prêtes : aucune question du propriétaire, fichiers disjoints entre eux, du code en cours et des tranches prêtes voisines (T1c, T2c, T3a, T12, T0 des assistants, FRR, E2, ACC-1).
- Seules exceptions : l'entrée de migrations-frozen, écrite par l'intégrateur une tranche à la fois, et ProvidersPage.tsx, partagé avec T4, T7 et T15 des assistants, qui ne sont pas prêtes.
- La règle d'usage est dans la même tranche que les contrats, et le crochet ne joue que lorsque l'historique ne donne pas le projet.

**Mineurs**
- Barrière notée tantôt [O], tantôt « retenue [P] », et points 4, 9, 39 et 49 du §5 non repris dans la ligne de CF0.
- Numéros de ligne périmés aux §2.18 et §2.20, contrairement à ce qu'affirme la fiche.
- Description du rouge de CF0 inexacte : « `PROPFIND` puis `GET` » au lieu d'un seul `GET`.
- Pas d'essai négatif de CF-E1b sur une connexion d'un autre projet que le poste garde.
- Couplage d'essais avec T1c (réalignement) non écrit.
- Règle d'origine : le profil joint par l'administrateur n'est qu'une attestation par l'auteur, à écrire comme limite.

## Annexe — Relecture d'architecte de la v13, tour 1, texte reçu

*Texte reçu tel quel (relecture du 2026-10-20 ; les numéros de ligne de la fiche qu'il cite sont ceux de la v13 avant la finition 1).
Réponses au §8.10. Finition 2 : le texte est placé dans un bloc délimité, pour que ses titres n'entrent pas dans le plan de la fiche
(observation de la relecture du tour 2) ; il est inchangé.*

~~~~text
Verdict : approuvée

Relecture hostile d'architecte de la fiche `docs/conception/propositions-2026-10-17/connecteurs-familles.md` révisée en v13 (session CF,
UC-39), le 2026-10-20. Le code et les documents sont relus à la tête `bedbb95e`, par `git show` et dans une copie exportée par
`git archive bedbb95e` sous `…/scratchpad/v13/sonde-r1`. Cette copie est retirée après usage. Je n'ai modifié aucun fichier du dépôt
(`git status` : seule la fiche, modifiée par le réviseur ; aucun commit, aucun arbre de travail).

[V] La branche locale est à `5500afbd` depuis le début de cette relecture. Elle a été avancée en avance rapide, hors de cette session et
avant elle, comme le dit l'en-tête de la fiche. Les cinq commits de `bedbb95e..5500afbd` sont documentaires.

Aucun défaut bloquant ni majeur. Six défauts mineurs, classés du plus utile au moins utile à corriger. Aucun n'empêche CF1a ni la partie
code de CF-V d'être prêtes au sens du critère du §3.5. Le défaut 1 retire seulement à CF-V une contradiction sur le responsable d'un
choix ; les défauts 2 à 4 portent sur des essais proposés [P], à corriger avant la construction ; les défauts 5 et 6 portent sur la
précision du texte.

---

## Défauts

### 1. Mineur — CF-V (partie code) : le choix du libellé est dit « de la session CF » au §3.5, mais reste ouvert et attribué à M ailleurs

**Constat.** [V] La ligne 2 du tableau des tranches prêtes (§3.5) dit : « point 19 (forme du libellé) : choix de la session CF ». Deux
autres passages de la fiche n'ont pas été mis à jour en v13 et disent le contraire :
- le §2.23 dit : « Choix de M (`TECH.etats-integration`) au moment A [O]. » ;
- le §5, point 19, dit : « attribut `verification` sans nouvel état (recommandé) ou autre solution ; choix de M
  (`TECH.etats-integration`). ».

Ces deux textes sont identiques à ceux de la v12, d'après `git show HEAD:` de la fiche. Au registre, à `bedbb95e`, la fonction
`TECH.etats-integration` est tenue par M, l. 221. Sa définition : « États d'une intégration externe : « conçu » …, « testé sur serveur
simulé », « vérifié sur un compte réel » (après recette avec le propriétaire) ». Elle est « reprise en lecture seule » par les autres
intégrations. La fiche la cite encore à « `REGISTRE…:211` » (§1.2, §2.14).

Le libellé qualifié que construit CF-V (« vérifié (serveur simulé, application assemblée, recette Windows du …) ») ajoute un état
affiché pour les connecteurs. Le transfert demandé au point 52 ne nomme que « les lignes `UC39.*` et la zone de M sur les
connecteurs », pas `TECH.etats-integration`. Pour les points 38 et 46, la v13 a écrit qu'ils revenaient à la session CF et les a
fermés. Pour le point 19, elle ne l'a pas fait. C'est la même forme de contradiction que le mineur 1 de la relecture v12 (une marque
[O] d'un côté, un choix retenu de l'autre).

**Correction attendue.** Choisir l'une des deux voies et l'écrire partout (§2.23, §5 point 19, §3.5, §8.9) :
- (a) fermer le [O] en faveur de la session CF. Justification possible [P] : le libellé est calculé dans `catalog.ts`
  (`connectorStatusLabel`, zone UC39) et `PROVIDER_STATUSES` reste inchangé. Il faut alors ajouter au préalable de coordination de
  CF-V (point 52) la mise à jour de la ligne `TECH.etats-integration`, qui doit mentionner le libellé qualifié des connecteurs
  (D-CF-1) ;
- (b) garder le choix à M, et l'inscrire comme préalable dans la ligne de CF-V.

### 2. Mineur — CF1a, essai R-7 : le cas « `PATCH` coupé, un seul `PATCH` reçu » ne peut pas échouer avec son défaut nommé

**Constat.** Le §3.2 (R-7) et le §2.6 proposent [P] l'essai suivant : « `PATCH` vers un serveur qui lit le corps puis ferme →
`{ kind: 'reset', sent: 'maybe' }` et **un seul** `PATCH` reçu ». Il doit devenir rouge avec le défaut « reprise d'une écriture
coupée » (deux `PATCH`).

[V, code] À la tête, la reprise n'a lieu que si `mayReuseConnection(origin, now)` est vrai (`remote.ts:120`, condition de la l. 147).
Cela suppose qu'un échange avec la même origine a abouti dans le processus, il y a moins de dix minutes (`lastExchange`, l. 110 et
l. 138).

[V, sonde r1] J'ai injecté le défaut « `PUT` ajouté à `RETRYABLE_METHODS` » et joué un serveur qui lit le corps puis coupe :
- premier échange avec l'origine : **1** `PUT` reçu (l'essai resterait vert malgré le défaut) ;
- après un `remoteGet` abouti vers la même origine : **2** `PUT` reçus (rouge) ;
- sans le défaut : 1 `PUT` dans les deux cas.

Écrit tel quel, sur un serveur neuf, l'essai ne détecte donc pas le défaut qu'il nomme. L'essai reste formellement « rouge à la tête »,
mais seulement parce qu'`exchangeTyped` n'existe pas encore. Or il garde la règle dont dépendra CF-W (« jamais de reprise d'une
écriture »).

**Correction attendue.** Écrire la précondition dans R-7 et au §2.6 : un `GET` abouti vers la même origine juste avant le `PATCH`,
dans le même essai, et une assertion qui prouve que la connexion pouvait être reprise. Le cas du `GET` coupé, qui dit déjà « sur
connexion réutilisée », suit la même règle.

### 3. Mineur — CF1a, essai R-11 (écran) : impossible à écrire tel quel avec l'outillage d'essai du dépôt

**Constat.** [V] Les essais tournent dans `environment: 'node'` (`tests/helpers/config-essais.mts:54`). Aucune bibliothèque de
document simulé n'est installée : `jsdom`, `happy-dom` et `@testing-library` sont absents de `package.json` et de `node_modules`. Les
essais `tests/unit-web/` existants ne font qu'un rendu statique (`renderToStaticMarkup`, par exemple
`connectors-equipe-bandeau.test.ts:7` et `:21`). Or :
- `ConnectionForm.tsx` charge ses données par `useQuery`, c'est-à-dire par un effet (`src/renderer/api/hooks.ts:17-35`). Un rendu
  statique ne lit donc aucun catalogue ;
- la requête envoyée est construite dans le gestionnaire d'envoi lui-même (`ConnectionForm.tsx:170-189`).

R-11 demande trois choses que ce rendu ne permet pas :
- « envoi de `remote.kind: 'rest'`, `source`, `direction: 'incoming'`, maîtres « la source » » ;
- le défaut « envoi sans `direction` → rouge » ;
- le premier cas, « sans entrée de source activable, aucun choix », est vert à la tête, et aucun défaut ne lui est nommé.

Un constructeur doit donc inventer une coupure testable, ou ajouter une dépendance. Une dépendance toucherait `package.json`,
fichier commun absent de la liste et soumis à l'examen des licences. Dans les deux cas, il s'écarte de la fiche.

**Correction attendue.** Nommer dans le §3.2 une fonction pure, exportée de `ConnectionForm.tsx` ou d'un fichier nouveau sous
`src/renderer/features/connectors/sources/` (à ajouter à la liste des fichiers). Par exemple, une fonction qui rend les genres
proposés pour un catalogue donné, et une qui construit la requête de création. R-11 les appelle directement, et rend
`RestSourceForm` en statique avec un descripteur et un catalogue donnés (propriétés ou `vi.mock`). Il faut aussi nommer un défaut pour
le premier cas, par exemple « choix affiché sans entrée activable ».

### 4. Mineur — CF1a, essai R-9 et §2.18 : motif mal prédit pour l'essai existant des l. 149-158

**Constat.** Le §3.2 (R-9) dit que les attentes des l. 23-35, 70-74, 76-82 et 149-158 de `connectors-usage-guard.test.ts` « prennent le
motif de la règle 5 ». Le §2.18 dit « le motif de la règle 5 ou 6 ».

[V, lecture et sonde r1] À la l. 149, l'essai range une source puis appelle `update` avec `spreadsheet: PROJECT_MASTERED`, sans
`direction`. La règle juge les valeurs après fusion (`service.ts:850-856`) ; la règle 2 refuse donc avant la règle 5. Dans la copie
exportée, j'ai ouvert la règle 1 à `rest` et le sens à `incoming`, comme le fera CF1a. Résultat :
- l'essai de la l. 149 reçoit « Une source « rest » est toujours entrante… », c'est-à-dire la règle 2, comme celui de la l. 84 ;
- ceux des l. 23, 70 et 76 reçoivent « Ce connecteur n'est pas encore testé… » (règle 5), comme prévu.

**Correction attendue.** Au §3.2 et au §2.18 : l. 23-35, 70-74 et 76-82 → règle 5 ; l. 84-88 **et 149-158** → règle 2.

### 5. Mineur — numéros de ligne : la reprise du mineur 2 de la v12 est incomplète

**Constat.** [V à `bedbb95e`] L'en-tête affirme que les numéros des §2.3 à §2.6, du §2.18, du §2.20 et du §3.2 (CF1a) sont relus à
`bedbb95e`. Le §8.9, point 2, dit « Juste ; fait ». Il reste pourtant ceci :
- **§2.20** (section annoncée relue) : `project`, `file`, `result` de `ConnectorFieldChange` sont cités à
  « `contracts/api/connectors.ts:369-371` ». Ce sont les numéros de `4a291a08`. À `bedbb95e`, ils sont aux l. 407-409, comme le dit
  le §1.12 lui-même. Les l. 369-371 tombent dans `ConnectorSummary` ;
- **§3.3 (CF-V, tranche prête)** : « `ConnectorCatalogDescriptor`, l. 33-54 à `bedbb95e` ». L'interface est aux l. 34-54. De même,
  le §1.12 et le §2.14 placent `alsoFamilies?` à la l. 38, au lieu de 39 ;
- **§1.11** : la note v13 dit que les numéros de `spreadsheet.ts` « valent encore à `bedbb95e` ». Elle couvre « maître « la
  source » l. 965-968 », or c'est l. 966-969, comme le dit le §8.9 ;
- **§2.14**, que le compte rendu du réviseur dit relu à `bedbb95e`, garde plusieurs numéros anciens sans marque de tête :
  - `:369-371` ;
  - `ConnectorPolicyRun.analysis` à `:522-529` (à la tête, l. 577 ; les l. 522-529 sont `ConnectorSync`) ;
  - `connectors/index.ts:33-37` (à la tête, l. 35-39) ;
  - `REGISTRE…:194` et `:211` (à la tête, l. 194 est `UC38.origine-visible` et `TECH.etats-integration` est l. 221) ;
- **§1.12** : la liste « Commits » donne 14 des 16 commits de `4a291a08..bedbb95e`. Elle omet `f0a70fff` (sd-T12, documentaire) et
  ne cite `989041f2` que dans l'en-tête.

**Correction attendue.** Corriger ces numéros, ou les marquer de la tête qu'ils citent. Compléter la liste des commits.

### 6. Mineur — CF1a : deux mécanismes pour la source des descripteurs, et une fonction du noyau qui appellerait le service

**Constat.** Deux mécanismes concurrents sont décrits [P] :
- le **§2.4** donne `availableDescriptors(session): { descriptor, entryId, activatable, origin }[]`, et dit que « `ConnectorService`
  reçoit en option une autre source (essais du moteur avec un descripteur d'essai…) » ;
- le **§3.2** (points 7 et 8) donne `availableDescriptors()` sans paramètre et `UsageContext.descriptorOf?(id)`. R-1 emploie ce
  second mécanisme.

Le §3.2 ne dit pas non plus d'où la lecture (`snapshot` → `sourceOf(kind).read(ctx)`) tire le descripteur, ni ce que contient `ctx`.

Par ailleurs, le §3.2 (point 1) place dans `src/core/connectors/descriptor.ts` une fonction `resourceUrl` dont l'« adresse finale [est]
contrôlée par `allowedUrl` ». Or `allowedUrl` est dans `src/backend/modules/connectors/remote.ts`. [V] Le noyau ne peut pas importer
le service : `scripts/check-boundaries.mjs`, `INTERNAL.core = ['core']`, contrôle qui fait partie de `npm run check`. Un constructeur
qui suivrait la lettre du texte ferait échouer ce contrôle.

**Correction attendue.**
- Retenir un seul mécanisme, par exemple `UsageContext.descriptorOf`, lu à la fois par la règle d'usage et par la lecture, et une
  seule signature d'`availableDescriptors`.
- Nommer le contenu de `ctx` : configuration réseau, secret, descripteur, valeurs, budget restant.
- Écrire que `resourceUrl` (noyau) construit et encode l'adresse seulement, et que le contrôle d'adresse est fait côté service, par
  `send` ou `exchange` (`remote.ts:126-129`), ce qui est déjà le cas pour toute adresse différente de `remote.url`.

---

## Synthèse de ce que j'ai vérifié

### États « intégrée » [V]

`git merge-base --is-ancestor` confirme que les trois commits sont ancêtres de `bedbb95e` :
- **CF0, `5b6cd1a6`** : 45 fichiers. Le message dit « 28 rouges sur 32 à la tête ; règle 5 et gestes permis prouvés par défauts
  injectés ».
- **CF-E1b, `43d0b2ad`** : 5 fichiers. Le message dit « suite complète 5 280 réussis, 4 échecs d'environnement ».
- **CF-C, `da565878`** : `CONNECTEURS_PRIORITES.md`, 224 lignes. Le registre, l. 475-478, dit « approuvés au tour 4 … et intégrés »,
  et `fcb702ee` ajoute la ligne de la coordination.

La fiche corrige à juste titre la v12, qui disait CF-C « refusée au second tour ».
- `c48c2955` écrit `CONTRACTS.md:425` et la phrase « tranches CF0 et CF-E1b intégrées » de `STATUS.md:86`.
- Le registre, l. 498, consigne les finitions.
- Entre `4a291a08` et `bedbb95e`, seuls `5b6cd1a6`, `43d0b2ad` et `989041f2` touchent `src/` ou `tests/` (49 fichiers).

### Numéros de ligne à `bedbb95e` [V]

J'ai relu un par un, par `sed -n`, les numéros des sections à construire :
- **`connectors/service.ts`** (1 751 lignes) : environ 60 numéros, tous exacts. Par exemple : `INCOMING_MANUAL` l. 294 ; gardes
  l. 468, 564, 707, 1012 et 1321 ; `assertUsable` l. 363-367 ; `testRemote` l. 446-460 ; `validate` l. 672-716 ; `create` et
  `update` ; `analyseFull` l. 994-1243 ; `applyRemote` l. 1270-1318 ; `applyCore` l. 1320-1327 ; `refusals` l. 1068 et 1557.
- **`usable.ts`** (99 lignes, règles 1 à 5) : exacts.
- **`remote.ts`** (249 lignes ; l. 35-48, 50-58, 71-85, 82, 87-123, 106, 125-151, 128, 142, 147, 148, 154-163, 169, 181, 224) :
  exacts.
- **`spreadsheet.ts`** (1 385 lignes ; l. 112, 123, 292, 294, 298, 308, 531, 539-540, 945-973, 947-954, 989, 1045-1046,
  1107-1139) : exacts.
- **Contrat** (683 lignes ; l. 40, 88, 94, 110, 121, 133, 144-147, 155, 172-179, 401, 407-409, 431, 433, 477-491, 488, 564, 577) :
  exacts.
- **CF-E1b** : `access.ts` (l. 30-63), `index.ts` (l. 13, 26, 35-39, 45, 58-59), `connectors-acces-realignement.test.ts` (457
  lignes, l. 155 à 404) : exacts.
- **Écrans et témoins** : `ConnectionForm.tsx` (l. 61, 64, 184, 259, 263), `ConnectorsPage.tsx` (l. 163, 218),
  `ProvidersPage.tsx` (l. 315, 330), témoins « conçu » (`connectors-webdav.test.ts:94-102`, `connectors-caldav.test.ts:70-76`,
  `providers.spec.ts:55-57`), `migrations.ts:166-178`, `migrations-frozen.test.ts:237`, `connectors-usage-guard-commun.ts`
  (l. 71, 123, 136), `connectors-usage-guard-catalogue.test.ts:17` : exacts.
- **Exceptions** : celles du défaut 5.

### Reprise des six mineurs de la v12

- **1. Barrière marquée d'une seule façon** : repris. Le §2.19 est marqué [V] et le point 4 du §5 est fermé. Les points 9, 39 et 49
  sont fermés, preuves au registre (`583f3d9c`, `12395101`, l. 498).
- **2. Numéros de ligne** : repris en partie. Les numéros du §2.18 et ceux de `spreadsheet.ts` au §2.20 sont justes. Il reste le
  défaut 5.
- **3. Un seul `GET`** : repris. Le §2.2 est corrigé. [V, sonde r1, avec le défaut « règle ouverte sans moteur »] l'analyse fait un
  `GET`, le test un `PROPFIND`, et la création est refusée par le format du fichier d'échange. À la tête : refus et 0 requête.
- **4. Essai négatif de CF-E1b** : livré (l. 362). [V, sonde r1] Il est vert à la tête, et rouge avec un crochet qui lit l'`id` de
  `getSync` comme un identifiant de connexion. Il échoue sur le témoin `getSync` d'Alpha, refusé « sur l'espace ».
- **5. Couplage avec T1c** : repris au §2.11, au §3.4 et au registre (l. 493-496). Le critère « Terminé » de T1c le dit aussi
  (`sync-documents.md:2321-2322`).
- **6. Attestation de l'auteur du profil** : reprise comme limite au §2.17 (l. 1981) et dans le risque du §6 (l. 3767). Le §4 est
  nuancé (l. 3543).

### Demande O-10 [V]

`assistants-projet-admin.md` à `bedbb95e`, AC-14 (l. 247-249) et O-10 (l. 1247-1248), demande trois choses : une tâche et un genre
dans `ask.ts` et `consent.ts`, le stockage de T6, et l'intégration après T0, T3, T4 et T6 sans second stockage. Elles sont écrites :
- au §3.1 (dépendances, « Ne s'intègre pas sans ») ;
- au §3.3 (CF-IA : `provider_answers`, aucune table nouvelle) ;
- au §2.22, au §2.24, au §2.14, au §3.4 et au §5, point 24.

[V] `ap-T0` est lancée, non intégrée : `ask.ts`, `consent.ts` et `ask-service.ts` sont absents de `bedbb95e`, de `5500afbd` et des
120 branches distantes (`git cat-file -e`).

### Tranches prêtes contre le critère

**Questions ouvertes.**
- Aucune question au propriétaire ne touche CF1a ni CF-V.
- Les points techniques 38 et 46 sont attribués à la session CF.
- CF-V garde la contradiction du défaut 1.

**Disjonction [V].**
- Le registre à `bedbb95e` donne les lignes SD, UC08 et AP (l. 88-90) et les vagues (l. 460-556) : `sd-T2c`, `sd-T3a`, `uc08-E2`,
  `uc08-ACC-1a`, `ap-T0`, `uc08-T8b`, `uc08-RO-1`. Aucun de leurs fichiers ne figure dans la liste des tranches prêtes.
- À `5500afbd`, les zones UC08, AP et SEC (l. 90-92) n'en contiennent aucun non plus.
- `ap-T0` touche `access/catalog.ts` et `migrations-frozen.test.ts`, que ni CF1a ni CF-V ne touchent.
- Les fiches `uc08-visibilite`, `sync-documents`, `assistants-projet-admin` et `SEC-fuites-modules`, à `5500afbd`, ne citent aucun
  fichier de CF1a ni de CF-V comme fichier d'une de leurs tranches.

**P-8 [V].**
- `git fetch --all --prune` a fait apparaître une branche nouvelle, `origin/claude/chantier-sec-fuites-modules` : un commit,
  `docs/chantiers/SEC-fuites-modules.md` seulement.
- 14 branches distantes ont des commits absents de `5500afbd`. Aucune ne touche `src/`, ni un fichier de la liste des tranches
  prêtes (`git diff --name-only <base> <branche>`).
- `git worktree list` : l'arbre principal seul. Deux branches locales seulement.

**Contrôle des chevauchements [V].**
- `node scripts/controle/check-overlaps.mjs --statique` sur la fiche v13 : code 0, « aucun chevauchement trouvé ».
- `--chantier CF --base HEAD` : code 2, « vérification incomplète », comme l'annonce la fiche. Le point 52, transfert de la zone de M
  à faire par la coordination, est un préalable bien écrit.

**Intégrable seule.**
- CF1a ne touche aucun fichier partagé de la ligne CF (l. 87), aucun contrat ni aucune migration, et n'a aucune entrée activable.
  Une version CF0 refuse toute source `rest` par la règle 1.
- CF-V ne touche que `catalog.ts` ; `ConnectorCatalogEntry` hérite de l'attribut, d'où la ligne de journal demandée à la
  coordination.
- [V] À la tête, les 10 fichiers d'essai de CF0 et de CF-E1b donnent 54 essais verts (sonde r1).

**Essais capables d'échouer.**
- R-1 et R-2 le sont [V, sonde r1].
- R-3 à R-6, R-8 et R-10 nomment un défaut plausible [P].
- R-7 (`PATCH`) ne l'est pas sans précondition (défaut 2, prouvé par sonde).
- R-11 n'est pas constructible tel quel (défaut 3).
- La prédiction de R-9 sur les l. 149-158 est fausse (défaut 4).
- Les essais de CF-V sont rouges à la tête et ont trois défauts nommés.

### Détail de CF1a pour un constructeur

Il est suffisant pour l'essentiel :
- 12 groupes de fichiers et de fonctions, avec leurs numéros de ligne exacts ;
- l'ordre des fichiers ;
- le critère « Terminé » ; les commandes `npm run check`, `npm run verify` et `npm run test:e2e` existent bien dans `package.json` ;
- la liste des essais existants rejoués.

Les manques sont ceux des défauts 3 et 6.

### « Livraisons à intégrer »

La section est présente, après le §7. Elle est vide, avec un gabarit complet : commit, fichiers, ligne du journal au format
`CONTRACTS.md` §8 « Date | Contrat | Changement | Compatibilité » (vérifié l. 166), ligne de `STATUS.md`, commandes et résultats.

### Décisions mot pour mot [V, script]

Pour chaque ligne des tableaux de `docs/DECISIONS.md` à `bedbb95e` (l. 91-186) dont le code est cité par la fiche, un script a
cherché le texte exact dans la fiche (espaces normalisés). Sont présents à l'identique :
- D-CF-1 à D-CF-12 (dont « D-CF-2, D-CF-3 ») ;
- Q-CF-A à Q-CF-E ;
- Q-PART, D-SD-7, D-SD-9, D-SD-11, D-UC08-2, D3, D4, D6, D7 et D8.

D-UC08-3 n'est pas cité entre guillemets mais résumé, sans prétention de citation. D9 est cité en partie, et l'extrait est exact.

La section « Connecteurs (session CF…) » (l. 192-195) est vide, comme le dit la fiche. À `5500afbd`, seule une section SEC a été
ajoutée.

### Estimations du §7 [V, recalcul]

- Minimum des six familles : 10,3 à 15,4, dont 3,2 à 4,7 faites.
- Minimum de sortie : 31,6 à 49,1, dont 3,4 à 5,1 faites ; reste 28,2 à 44,0.
- Ensemble recommandé : 33,3 à 52,3.
- Socle : 10,9 à 17,2.

Tous ces totaux sont exacts.

### Annexes reçues

Les annexes M, N, O, P et la dernière annexe v12 sont identiques à celles de `HEAD` : leurs textes reçus ne sont pas retouchés.

### Sondes [V]

Toutes ont été faites dans `…/scratchpad/v13/sonde-r1` (`git archive bedbb95e`, dépendances liées depuis `sonde-tete`). Chaque
défaut injecté a été rétabli, et la copie a été retirée ensuite :
1. règle 1 ouverte à `rest` avec le sens `incoming` → motifs de `connectors-usage-guard.test.ts` (défaut 4) ;
2. crochet de CF-E1b qui lit l'`id` de `getSync` comme un identifiant de connexion → rouge ;
3. sonde CF1a du réviseur rejouée, à la tête puis avec le défaut ;
4. `PUT` ajouté à `RETRYABLE_METHODS` → reprise visible seulement après un échange abouti (défaut 2) ;
5. 54 essais de CF0 et de CF-E1b rejoués à la tête.

### Points que je n'ai pas vérifiés [O]

- Je n'ai joué ni `npm run check` complet ni l'e2e.
- Je n'ai pas relu les numéros de ligne des sections historiques, des annexes et des tranches lointaines : la fiche les déclare
  relus au moment A de leur tranche.
- Je n'ai relu aucun fait externe de la note CF-C (O-1).
~~~~

## Annexe — Relecture d'architecte de la v13, tour 2, texte reçu

*Texte reçu tel quel, dans un bloc délimité (relecture du 2026-10-20, sur la finition 1 ; les numéros de ligne de la fiche qu'il cite
sont ceux de la finition 1). Réponses au §8.11.*

~~~~text
Verdict : refusée

Relecture hostile d'architecte de la **finition 1** de la fiche `docs/conception/propositions-2026-10-17/connecteurs-familles.md`
(v13, session CF, UC-39), le 2026-10-20. J'ai relu le diff de l'arbre de travail contre `HEAD`
(`git diff HEAD -- <fiche>` : 727 lignes ajoutées, 172 retirées), le compte rendu `finition-1.md` et les défauts d'origine
`relecture-1.md`.

Sondes : copie exportée par `git archive bedbb95e` sous
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/v13/sonde-rf1`. Les dépendances y sont
liées depuis `sonde-tete`. La copie est **retirée** après usage. Ses sources (essais, prototype, différence complète) sont gardées sous
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/v13/sources-rf1/`.

[V] La branche est à `1521ac6d`. `git diff --stat bedbb95e HEAD -- src tests scripts package.json` est vide : le code relu est celui de
`bedbb95e`. Je n'ai modifié aucun fichier du dépôt. `git status` ne montre que la fiche, modifiée par le réviseur. Aucun commit.

**Motif du refus.** Le défaut injecté nommé pour l'essai **R-5** de CF1a ne peut pas le faire échouer [V, sonde rf1]. La consigne de
cette relecture exclut l'approbation dans ce cas.

Pour le reste : aucun défaut bloquant ni majeur. Les six défauts de la relecture v13, tour 1, sont traités, au texte et au code ; les
sondes de R-7, R-9 et R-11 confirment le traitement. Cinq défauts mineurs restent, le premier étant le motif du refus. Ils sont classés
du plus utile au moins utile à corriger.

---

## Défauts

### 1. Mineur (motif du refus) : R-5, le défaut « `maxBytes` par échange au lieu du budget restant » ne rend pas rouge le cas « 50 pages de 1 Mio »

**Constat.**
- Le §3.2, R-5, dit : « 50 pages de 1 Mio → refus à 10 Mio avec motif, hausse du tas bornée (meilleure de trois mesures) ». Le défaut
  nommé est « `maxBytes` par échange au lieu du budget restant », et la colonne « Sonde » dit « non ».
- Le §2.3 décrit le budget « sur le modèle de `caldav.ts:160-168` ». Ce modèle fait la somme après chaque lecture et refuse au-delà de
  `CONNECTOR_MAX_BYTES` (`caldav.ts:165-166`, relu). Le même §2.3 dit aussi : « Chaque échange reçoit `maxBytes` = budget restant ».
- Le §3.2, point 6, dit le budget « décompté page à page par le module ».

Un constructeur qui suit la lettre écrit donc les deux bornes. Avec le défaut, la somme refuse encore la lecture, une page plus tard.

[V, sonde rf1, `sonde-rf1-r5.test.ts`] J'ai écrit une boucle de pages minimale sur le modèle de CalDAV, avec le prototype
d'`exchangeTyped`, contre un serveur `node:http` qui sert 50 pages de 1 Mio :

| Variante | Refus | Pages acceptées | Requêtes reçues | Réponses servies en entier | Motif |
|---|---|---|---|---|---|
| Fiche (`maxBytes` = budget restant) | oui | 10 | 11 | 11 | « La source dépasse 10 Mo. » |
| Avec le défaut nommé | oui | 11 | 11 | 11 | identique |

Les deux variantes sont vertes sur les attentes du cas. La seule différence est une page de 1 Mio de plus, lue puis libérée. Or le
§2.3 dit : « chaque page est convertie aussitôt […] le corps brut est libéré ». Cette page ne se voit donc pas sur la hausse du tas
mesurée en meilleure de trois.

Le défaut a pourtant un effet réel : une page peut aller jusqu'à 10 Mio au-delà du budget, soit près de 20 Mio lus au lieu de 10. Le
cas, lui, ne le voit pas.

C'est la même forme que le défaut 2 de la relecture du tour 1 sur R-7, que la finition 1 annonçait avoir réglée pour tous les essais.
L'en-tête dit en effet : « Les essais de CF1a sont rendus capables d'échouer ».

**Correction attendue.** Choisir l'une de ces voies, et l'écrire au §2.3 et au §3.2 (R-5) :
- (a) **observer la borne passée à chaque échange.** `readRest` reçoit l'échange par son contexte (`SourceReadContext`), ou l'essai
  remplace `exchange` par `vi.mock`. L'essai vérifie que l'appel `k` reçoit `CONNECTOR_MAX_BYTES` moins la somme des pages déjà lues.
  Défaut nommé inchangé → rouge ;
- (b) **un cas où une page dépasse le budget restant tout en restant sous 10 Mio**, avec un compte des octets lus rendu par le module
  (par exemple 9 pages de 1 Mio puis une page de 5 Mio : la fiche refuse après 10 Mio lus au plus ; le défaut en lit 14) ;
- (c) en plus du cas actuel, nommer pour lui le défaut qu'il détecte vraiment : « aucun budget total, seule la borne de 10 Mio par
  échange ».

### 2. Mineur : le critère « Terminé » de CF1a se satisfait d'un rouge à la tête, que tout fichier d'essai nouveau a sans rien prouver

**Constat.** Le §3.2 (CF1a, « Terminé ») dit : « chaque ligne de la table ci-dessus rouge (à la tête ou avec son défaut, consigné dans
la livraison) puis verte ». Le critère (4) du §3.5 dit de même : « rouge à la tête ou avec un défaut injecté nommé ».

[V, sonde rf1] À la tête, les fichiers d'essai nouveaux échouent **au chargement**, parce que leurs modules n'existent pas :
- R-1 à R-8 et R-10 : `connectors-rest.test.ts`, `connectors-paging.test.ts`, `connectors-rate-limit.test.ts`,
  `connectors-descriptor.test.ts` ;
- R-11 : `connectors-source-form.test.ts`, qui échoue sur « Cannot find module '../../src/core/connectors/descriptor' ».

C'est vrai même pour R-1. Son fichier importe `sourceCreateRequest` (`source-choice.ts`, nouveau) : à la vraie tête, il échoue à
l'import, pas par la règle 1. Le refus par la règle 1, sans aucune requête, n'a été vu qu'avec le prototype de `source-choice.ts`
présent (sonde f1 et sonde rf1).

Un constructeur peut donc remplir le critère sans jouer un seul défaut nommé. C'est ainsi que le trou du défaut 1 passerait inaperçu.
Ce critère existait déjà en v13 (« R-1 à R-11 rouges (à la tête ou avec leur défaut…) ») ; la finition 1 ne l'a pas resserré.

**Correction attendue.** Écrire : « chaque ligne **rouge avec son défaut nommé** (défaut et sortie consignés dans la livraison), puis
verte ». Un rouge « à la tête » ne compte que pour un comportement qui existe à la tête, c'est-à-dire :
- R-9 a ;
- R-1 et R-2, avec les modules nouveaux présents et le service de la tête (refus par la règle 1, aucune requête).

### 3. Mineur : le branchement des écrans de CF1a n'a aucun essai capable d'échouer

**Constat.** Les défauts nommés de R-11 portent sur les fonctions pures et la vue sans effet. Je les ai tous rendus rouges (sonde
rf1). Trois choses écrites au §3.2, point 11, ne sont gardées par aucun essai :
- **la condition d'affichage.** Le choix « Depuis un outil » n'est rendu que si `offeredSourceKinds(catalogue)` n'est pas vide. Un
  `ConnectionForm.tsx` qui l'affiche sans condition, ou qui lit `SOURCE_REMOTE_KINDS` directement, ne fait échouer aucun essai ;
- **l'envoi.** Le gestionnaire d'envoi d'une source « envoie `sourceCreateRequest(…)` et rien d'autre ». Un gestionnaire qui construit
  la requête à la main, sans `direction`, ne fait rien échouer (R-1 appelle la fonction pure, pas le composant) ;
- **le filtre de `RestSourceForm` par le catalogue.** Le second volet de R-11 d (« `RestSourceForm` avec le catalogue de la version :
  rendu vide ») reste vide quoi que fasse le composant, puisque `PROVIDED_DESCRIPTORS` est vide en CF1a.

Le §3.2 écarte un e2e au motif qu'il « ne peut pas montrer le choix ». C'est vrai pour montrer le choix, pas pour vérifier son
absence, qui est la promesse visible de CF1a (« aucun changement visible »). Or `tests/e2e/connectors.spec.ts` ouvre déjà le formulaire
« Nouvelle connexion » (l. 81, 158, 263 et 332 à `bedbb95e`).

**Correction attendue.**
- Ajouter à CF1a une attente e2e : dans l'application assemblée, le formulaire ne montre aucun choix « Depuis un outil ». Défaut nommé :
  « choix rendu sans condition » → rouge. Il faut alors un fichier e2e nouveau, ou `connectors.spec.ts` ajouté à la liste des fichiers.
- Dans R-11 d, remplacer `PROVIDED_DESCRIPTORS` par `vi.mock` (`[ESSAI]`) et rendre `RestSourceForm` avec le catalogue de la version :
  rendu vide attendu. Défaut nommé : « descripteurs fournis rendus sans lire le catalogue ».
- Pour l'envoi, soit sortir le choix de la requête dans une fonction pure appelée par le gestionnaire, soit écrire la limite [O].

### 4. Mineur : `connectors-usage-guard-commun.ts` est attribué à CF1a sans que la fiche dise ce qui y change

**Constat.** Le fichier figure :
- dans la ligne CF1a du §3.5 ;
- dans la liste « Fichiers des tranches prêtes » ;
- au §3.4 (« CF0 → CF1a → CF-W ») ;
- dans l'« Ordre de fichier » du §3.2.

Aucun des points 1 à 12 du §3.2 ne dit ce qu'il reçoit. [V] R-1 n'emploie que `useGuardEnvironment({ usage })`, qui existe déjà
(l. 71) et ne démarre qu'un serveur WebDAV (l. 74-76). Le paramètre `usage` reprend `UsageContext`, où `descriptorOf` devient
facultatif (point 8) : rien n'y oblige à un changement.

Un constructeur doit deviner : faut-il démarrer le serveur REST simulé, ajouter `descriptorOf` à une aide, ou ne rien toucher ? De
plus, attribuer un fichier commun sans changement écrit élargit la zone à tort (procédure de chevauchement).

**Correction attendue.** Écrire le changement au point 12 (par exemple « démarre aussi `rest-server.ts` sur demande »), ou retirer le
fichier des listes.

### 5. Mineur [P] : l'adresse d'une source reste confinée « sous le chemin de base » par un préfixe de texte, et une valeur `..` change la ressource lue

**Constat.**
- **(a) Valeur `..`.** `encodeURIComponent` ne touche ni `.` ni `..`. [V, `node`] Pour le gabarit `projects/{id}/issues` sous
  `https://gitlab.example/api/v4/` :
  - `..` donne `/api/v4/issues` ;
  - `.` donne `/api/v4/projects/issues`.

  L'adresse reste sous le chemin de base : le contrôle de l'échange la laisse passer, et la source lit une autre ressource que celle
  décrite. Seul le motif du paramètre (règle 6) peut l'arrêter. La finition a relevé ce comportement (§8.10 : « `a/../b` […] reste
  sous `/api/v4/` »), mais elle a changé la valeur de l'essai au lieu de la règle.
- **(b) Base sans « / » final.** Le §3.2, point 5, prend pour racine d'une source `rest` « le chemin de base entier, comme pour
  CalDAV (l. 82) ». CalDAV exige une adresse terminée par « / » (`caldavProblems`, `caldav.ts:83-91`). Rien ne l'exige pour une base
  REST, et le prototype de `resourceUrl` ajoute « / » en silence.

  [V, `node`] Avec la base `https://h.example/api/v4`, le chemin `/api/v4evil/x` passe le `startsWith` d'`allowedUrl`. L'origine est la
  même : le secret ne quitte pas le serveur. Mais « sous le chemin de base » n'est plus garanti.

**Correction attendue.**
- `resourceUrl` refuse une valeur égale à `.` ou `..`, ou encode les points. Ajouter un cas à R-10, avec le défaut « valeur `..` non
  refusée ».
- `validate` exige pour une base REST une adresse terminée par « / », comme CalDAV, ou `allowedUrl` compare sur une limite de segment.
  Ajouter un cas à R-4 b, avec le défaut « racine sans « / » final ».

---

## Synthèse de ce que j'ai vérifié

### Reprise des six défauts de la relecture v13, tour 1

1. **CF-V et le libellé « vérifié »** : repris [V].
   - Le responsable est écrit d'une seule façon, M, aux endroits suivants : l'en-tête (l. 2, l. 18-19), le §0 (l. 208), le §2.14, le
     §2.23, le §3.1 (l. 2775), le §3.3 (l. 3414-3418), le §3.5 (texte, table, vagues, « Pas prêtes »), la liste des fichiers, le §5
     (points 19 et 52), « Livraisons à intégrer » (l. 4008) et le §8.9.
   - Un `grep` ne trouve plus de « CF-V […] prête » hors de l'historique.
   - Au registre de `bedbb95e`, `TECH.etats-integration` est bien à la l. 221.
2. **R-7** : repris et prouvé [V, sonde rf1, `sonde-rf1-r7.test.ts`, serveur `node:http` qui lit le corps puis détruit la connexion].
   - Avec le prototype d'`exchangeTyped`, les 8 cas sont verts.
   - `PATCH`, `PUT`, `POST` ou `DELETE` ajouté à `RETRYABLE_METHODS` : seul le cas de cette méthode est rouge.
   - « Reprise retirée » : les 4 cas R-7 b sont rouges, sur la précondition.
   - « Reprise sans échange préalable » : R-7 a est rouge (deux `GET`).
   - « `ECONNREFUSED` classé `maybe` » : R-7 c est rouge. La fiche disait ce défaut « non joué ».
   - « Délai classé `sent: 'no'` » : R-7 e est rouge. La fiche disait « non ».
   - « Contrôle d'adresse retiré » : R-7 d est rouge.
3. **R-11** : repris et prouvé [V, sonde rf1].
   - À la tête, le fichier est rouge : module absent.
   - Avec les prototypes, les 4 cas sont verts.
   - Chacun des cinq défauts nommés rend son cas rouge. Deux variantes du défaut de R-11 a, « `activatable` ignoré pour `rest`
     seulement » et « ignoré pour les genres standard seulement », sont rouges aussi : le catalogue de la version a des entrées
     `carddav` et `ldap` conçues.
   - `tsc -p tsconfig.node.json` et `tsc -p tsconfig.web.json` rendent le code 0 ; `check-boundaries.mjs` rend « conformes ».
   - Un `import type { SourceValues } from './registry'` dans `source-choice.ts` fait échouer `tsc -p tsconfig.node.json` (code 141).
     La règle « jamais `registry.ts` » est donc juste. Le type se tire du contrat (`NonNullable<RemoteConfig['source']>`), comme le fait
     `registry.ts:16`.
4. **R-9** : repris et prouvé [V, sonde rf1].
   - Les cinq attentes (l. 32, 73, 81, 87 et 155) sont réécrites avec les motifs exacts, ancrés.
   - À la tête : 5 rouges et 12 verts.
   - Avec la règle 1 ouverte à `rest` et `TREATED_SOURCE_DIRECTIONS = ['incoming']` : 17 verts sur 17. Les six fichiers
     `connectors-usage-guard*` donnent 29 verts sur 29.
   - [V, lecture] `create` et `update` jugent l'usage avant `validate` (`service.ts:762` et `:855`, avant `:770` et `:860`). Le futur
     contrôle de `idColumn = SOURCE_ID_COLUMN` ne masquera donc pas ces motifs.
5. **Numéros de ligne** : repris [V, `git show bedbb95e:`].
   - Contrat : `ConnectorFieldChange` l. 401 (`project`, `file`, `result` l. 407-409) ; `ConnectorPolicyRun` l. 577-584
     (`analysis` l. 582).
   - Registre : `UC39.connecteurs` l. 198 ; `TECH.transport-http` l. 220 ; `TECH.etats-integration` l. 221 ; `UC38.extensions` l. 193 ;
     l. 190, 253 et 255 ; CH-78 l. 650 ; CH-86 l. 658.
   - `catalog.ts` : l. 34-54, `alsoFamilies?` l. 39, `descriptor?` l. 53.
   - `connectors/index.ts:35-39` ; `types.ts:772` ; `spreadsheet.ts:966-969`.
   - Règle 11 de `docs/chantiers/README.md` : l. 65-67, et l. 81-83 à `5500afbd`.
   - Numéros nouveaux : `service.ts` 351-356, 355, 365, 390-396, 446-460, 453, 462, 468, 542-552, 561, 564, 672-716, 683, 689-696,
     1029-1043, 1270-1318, 1325-1327 ; `remote.ts` 106, 110, 120-123, 126-129, 138, 147 ; `check-boundaries.mjs` l. 9-15 et 19 ;
     `config-essais.mts:54` ; `hooks.ts:17-35` ; `ProvidersPage.tsx:130` ; `connectors-usage-guard-commun.ts:71`.
   - Tous ces numéros sont exacts.
6. **Un seul mécanisme, deux couches** : repris [V].
   - La signature `availableDescriptors(session)` est la seule partout : §2.4 (l. 1259), §2.12 (l. 1896), §2.18 (l. 2085), §3.2
     (l. 3017) et §3.3 (l. 3177).
   - La phrase « reçoit en option une autre source » a disparu.
   - `SourceReadContext` est nommé (§3.2, point 6).
   - `resourceUrl` et `paging.ts` construisent l'adresse sans la contrôler ; le contrôle est fait par l'échange.
   - [V, sonde rf1] Un `descriptor.ts` (noyau) qui importe `allowedUrl` fait échouer `check-boundaries.mjs` (code 1) ; sans cet import,
     le code est 0.

### Chaque essai de CF1a face à son défaut nommé

- **Rouge avec son défaut, par sonde** [V, sonde rf1] :
  - **R-1**, avec le défaut « règle d'usage ouverte sans moteur » : la requête de `sourceCreateRequest` est refusée par `validate`
    (« La connexion est incomplète ou invalide. ») ;
  - **R-7 a à e** ;
  - **R-9 a** ;
  - **R-11 a à d**.
- **Déjà prouvés** [V] : R-2 (sonde v13, relecture du tour 1) ; R-4 b, côté échange (mon R-7 d).
- **Rouge par lecture** [P, non prototypés] :
  - R-3 : avec une empreinte des octets, l'ordre des pages et `updated_at` changent l'empreinte, d'où `CONFLICT`. La forme canonique,
    triée et réduite aux colonnes reliées, ne change pas.
  - R-4 a ; R-6 (`quotaRemaining` vaut `0` au lieu de `null`) ; R-8 ; R-9 b ; R-10.
  - R-7 f : rouge par « analyse refusée ». L'attente « aucune ligne disparue » n'a de sens qu'après une première synchronisation : à
    écrire dans le cas.
- **Ne peut pas échouer avec son défaut nommé** : **R-5** (défaut 1).

Observations, sans défaut compté :
- **R-7 a.** `lastExchange` est commun au module, pour tout le fichier : chaque fichier tourne dans son processus, avec
  `pool: 'forks'`. R-7 a demande donc une origine jamais jointe dans le fichier. Avec un serveur REST partagé (`beforeAll`, comme
  `useGuardEnvironment` le fait pour WebDAV), le code juste serait rouge. À écrire : « serveur neuf ».
- **R-9 b.** La parenthèse « (`GET` puis `PUT`) » vient du prototype de la v4. En CF1a, `applyRemote` n'appelle jamais `remotePut`.
  L'essai reste rouge par « 0 requête ».
- **R-10.** Nommer les deux formes de l'en-tête interdit (`Authorization` et `authorization`). Sinon, un contrôle sensible à la casse
  sur une liste en minuscules passe le cas « en minuscules ».
- **R-8.** Plusieurs sous-cas n'ont pas de défaut propre : ticket fermé, transition interdite, lien orphelin, secret masqué. Le défaut
  2 les rendrait visibles.

### Outillage [V]

- Les essais tournent en `environment: 'node'` avec `--expose-gc` (`config-essais.mts`).
- `react-dom/server` (`renderToStaticMarkup`) et `node:http` sont présents.
- `useGuardEnvironment({ usage })` existe (l. 71).
- La mesure du tas a des précédents (`backup-export-stream.test.ts`, `documents-sans-borne.test.ts`).
- `scripts/build.mjs` et `scripts/run-e2e.mjs` existent.
- Des essais importent déjà du code de `src/renderer` sous `tsconfig.node.json` (`team-setup-messages.test.ts:3`,
  `providers-familles.test.ts:8`).
- `rest-server.ts` et `rest-profiles/` sont à créer, après élargissement de la zone (point 52, préalable bien écrit).

### Détail de CF1a pour un constructeur

Le détail est suffisant pour l'essentiel :
- **12 groupes de fichiers et de fonctions**, avec des signatures, et des numéros de ligne justes.
- **Couches permises** (`check-boundaries.mjs` et `dependency-scopes.mjs`) :
  - les fichiers du noyau n'importent que `src/core/**` et `zod`, sans `Buffer` ni `process` ;
  - les fichiers du service restent dans le module, plus `workspace/session` en type ;
  - `source-choice.ts` n'importe que `src/core/**` ;
  - les prototypes passent le contrôle.
- **Contexte par défaut.** `usage = usageContextFor(s)` en paramètre par défaut du constructeur passe `tsc`. `index.ts:18` construit
  le service sans troisième argument et reçoit donc ce défaut.

Les manques sont ceux des défauts 3 et 4.

### Autres contrôles [V]

- Avec les prototypes, 12 fichiers et 152 essais existants restent verts (`connectors-usage-guard*`, `connectors-webdav`,
  `connectors-caldav`, `connectors.test.ts`, `tests/unit-web/connectors-*`), comme dans la sonde f1.
- `node scripts/controle/check-overlaps.mjs --statique` sur la fiche finie (copie) : code 0, « aucun chevauchement trouvé ».
- L'annexe finale contient `relecture-1.md` à l'identique : une occurrence, vérifiée par script. Elle garde ses titres de niveau 2
  (« ## Défauts », « ## Synthèse… »), comme elle le déclare. Ces titres apparaissent donc dans le plan de la fiche comme des sections
  de premier niveau. C'est une gêne de forme, sans défaut compté.
- Les sources de la sonde f1 citées au §1.8, point 13, sont toutes présentes sous `…/scratchpad/v13/sources-f1/`.
- Le §0 ne résume pas le §8.10 comme il résume le §8.9. C'est sans effet.

### Sondes de cette relecture [V]

Les sondes ont été faites dans `…/scratchpad/v13/sonde-rf1` : `git archive bedbb95e`, avec un dépôt git local à la copie pour rétablir
chaque défaut. La copie est **retirée**. Sources gardées sous
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/v13/sources-rf1/` : `sonde-rf1.diff`,
`sonde-rf1-r7.test.ts`, `sonde-rf1-r5.test.ts`, `sonde-rf1-r1.test.ts`, `connectors-source-form.test.ts` et `source-choice.ts`.

1. **R-9** : les cinq attentes sont réécrites, puis la règle 1 est ouverte à `rest` et le sens `incoming` traité.
2. **R-7** : prototype d'`exchangeTyped` et 8 cas, puis 9 défauts joués un à un.
3. **R-11** : prototypes, 4 cas, puis 8 défauts joués un à un. Le contrôle de types tourne aussi avec un import de type de
   `registry.ts`.
4. **R-5** : boucle de pages sur le modèle de CalDAV, jouée avec et sans le défaut nommé.
5. **R-1** : création par `sourceCreateRequest`, avec le défaut « règle ouverte sans moteur ».
6. **Couches** : noyau qui importe le service ; `tsc` pour `node` et pour le web ; `check-boundaries.mjs` ; `check-overlaps.mjs
   --statique`.
7. **Essais existants** : les 12 fichiers rejoués.

### Points que je n'ai pas vérifiés [O]

- Je n'ai joué ni `npm run check` complet ni l'e2e.
- Je n'ai prototypé ni R-3, ni R-4, ni R-6, ni R-8, ni R-9 b, ni R-10 au-delà de `resourceUrl`.
- Je n'ai relu aucun fait externe : pages des outils, note CF-C, O-1.
- Je n'ai pas relu les numéros de ligne des sections historiques, des annexes ni des tranches lointaines.
~~~~

## Annexe — Relecture d'architecte de la v13, tour 3 (finition 2, 2026-10-20), texte reçu

Verdict : refusée

Relecture hostile d'architecte de la **finition 2** de la fiche `docs/conception/propositions-2026-10-17/connecteurs-familles.md`
(v13, session CF, UC-39), le 2026-10-20. J'ai relu :
- le diff de l'arbre de travail contre `HEAD`, et en particulier la part de la finition 2 (différence entre
  `…/scratchpad/v13/fiche-v13-avant-f2.md` et la fiche : 749 lignes de différence) ;
- le compte rendu `finition-2.md` ;
- les défauts d'origine `relecture-2.md`.

Sondes : copie exportée par `git archive bedbb95e` sous
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/v13/sonde-rf2`, dépendances copiées de
`sonde-tete`, binaire d'Electron 44.7.0 téléchargé de la publication GitHub (SHA-256 `3ae7d5bd…555a`, identique à
`node_modules/electron/checksums.json`). Point de départ : `sources-f2/sonde-f2.diff` appliqué tel quel. La copie, le binaire et une
seconde copie (contrôle des chevauchements) sont **retirés**. Sources et sorties gardées sous
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/v13/sources-rf2/` ; scripts sous
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/v13/scripts-rf2/`.

[V] La branche est à `1521ac6d`. `git diff --quiet bedbb95e HEAD -- src tests scripts package.json` réussit : le code relu est celui de
`bedbb95e`. Je n'ai modifié aucun fichier du dépôt. `git status` ne montre que la fiche, modifiée par le réviseur. Aucun commit.

**Motifs du refus.**
- Un défaut **majeur** de conception de CF1a : le quota restant publié dans l'analyse entre dans l'empreinte d'application. Toute
  application d'une source dont le serveur décompte ses requêtes est refusée (`CONFLICT`) [V, sonde rf2, défaut 1].
- **Trois essais de CF1a ne peuvent pas échouer avec leur défaut nommé** [V, sonde rf2] :
  - R-5 a (défaut 2) ;
  - le second cas de R-3 (défaut 3) ;
  - le sous-cas « secret masqué » de R-8 (défaut 4).

  Les trois défauts nommés sont nouveaux en finition 2. Chacun a la forme du défaut qui a fait refuser le tour 2 : une seconde garde,
  déjà dans le code de la tête, rend le résultat attendu même quand le défaut est présent.

Pour le reste, les cinq défauts du tour 2 sont traités, au texte et au code. Les sondes de R-7, R-9 a, R-11, R-12 (e2e), R-5 b, R-4 b et
R-10 confirment chaque rouge annoncé. Deux mineurs s'ajoutent (défauts 5 et 6).

---

## Défauts

### 1. Majeur : le quota restant publié dans l'analyse entre dans l'empreinte d'application ; une source qui décompte ses requêtes n'est jamais appliquée

**Constat.**
- Le §2.5 dit : « Quota restant affiché ou « inconnu » ».
- Le §3.2, point 6 : `readRest` rend `SourceReading = { …, quotaRemaining }`.
- Le §3.2, point 9 : `analyseFull` remplit `public.source`. Le contrat a déjà `ConnectorAnalysis.source?: ConnectorSourceReading`, dont
  `quotaRemaining` (`src/core/contracts/api/connectors.ts`, `ConnectorSourceReading`).
- [V, lecture] L'empreinte rendue à `connectors.apply` est `checksumOf({ shown, … })`. `shown` est **toute l'analyse publiée**, sauf
  `fingerprint` et `connection` (`service.ts:1233-1241`).
- `applyRemote` relit la source (`snapshot`, l. 1276), puis `applyCore` compare les empreintes (l. 1325-1327).

Un serveur qui annonce un quota restant décroissant à chaque requête rend donc une autre valeur à la relecture. L'empreinte change, et
l'application est refusée avec « Le fichier, les objets du projet ou la connexion ont changé depuis l'analyse ». Une nouvelle analyse
n'y change rien : le cas se reproduit à chaque tentative.

Le §2.3 traite le rang des lignes (« L'analyse publiée, qui entre dans l'empreinte d'application […] est donc stable quand l'ordre des
pages change »), mais il oublie ce champ.

[V, sonde rf2, `sonde-rf2-quota.test.ts`, `simulation-quota.diff`] Dans le service de la tête, sur le chemin WebDAV (même
`analyseFull`, même `applyCore`), j'ai fait publier un `source` dont `quotaRemaining` baisse de 1 à chaque lecture. Je n'ai fait aucun
changement de données entre l'analyse et l'application :

| Variante | Résultat de l'application |
|---|---|
| Quota constant (témoin) | appliquée |
| Quota décroissant | `CONFLICT` |

Sorties : `quota-fixe.txt`, `quota-decroissant.txt`.

Aucun essai de CF1a ne le verrait. R-1 et R-3 n'exigent pas de quota annoncé, et R-6 vérifie le quota rendu sans appliquer.

[H, fait externe non relu ici] GitHub (`X-RateLimit-Remaining`) et GitLab (`RateLimit-Remaining`) annoncent un tel quota décroissant.
Ce sont les outils de CF1b. La fiche elle-même prévoit de lire ces en-têtes (§2.5 ; §3.2, point 4).

**Correction attendue.**
- Écrire au §2.3 et au §3.2, point 9, que les champs variables de la lecture n'entrent pas dans l'empreinte : au moins
  `source.quotaRemaining`, et toute attente signalée par `rateDecision`. Pour cela, soit `checksumOf` reçoit `shown` sans ces champs
  (`service.ts:1233-1241`, fichier de CF1a), soit le quota est publié hors de l'analyse empreinte.
- Ajouter à R-3 un cas : un serveur dont le quota restant baisse à chaque requête → analyse puis application acceptée. Défaut nommé :
  « quota dans l'empreinte » → rouge (`CONFLICT`).

### 2. Mineur (motif du refus) : R-5 a, le défaut « borne de 5 000 non appliquée » ne rend pas le cas rouge ; une seconde borne existe en aval

**Constat.**
- Le §3.2, R-5 a, dit : « plus de 5 000 enregistrements → refus avec motif, rien d'écrit ». Le défaut nommé est « borne de 5 000 non
  appliquée → rouge (analyse acceptée) ».
- [V, lecture] La table lue passe ensuite par `planSheetSync` (§3.2, points 9 et 10). Or `planSheetSync` refuse au-delà de
  `CONNECTOR_MAX_ROWS`, quel que soit le mode (`spreadsheet.ts:326`, dans la branche « table présente »). Le problème vient alors dans
  `public.problems`, les lignes sont vidées (`service.ts:1059-1060`), et l'application est refusée (`service.ts:1324`).
- Le fait annoncé, « analyse acceptée », est donc faux.

[V, sonde rf2, `sonde-rf2-bornes-aval.test.ts`, cas R-5 a, sortie `r5a-vu.txt`] Une table distante de 5 001 lignes, lue par le service
de la tête, rend :
- `problems` = « Le fichier contient 5 001 lignes : la limite est de 5 000. » (et « Le fichier réécrit compterait 5 001 lignes… ») ;
- 0 ligne ;
- `apply` refusé en `VALIDATION`.

Avec le défaut nommé, la lecture ne refuse plus, mais ce contrôle d'aval rend toujours « refus avec motif, rien d'écrit ». Le cas reste
vert. [P] La branche source n'est pas prototypée, mais elle emprunte ce même `planSheetSync` (point 9).

**Correction attendue.**
- Donner le motif propre de la lecture, par exemple « La source compte plus de 5 000 enregistrements : lecture arrêtée. Rien n'est lu
  ni écrit. ».
- Faire exiger par le cas ce motif exact, et l'arrêt de la lecture. Par exemple, 10 pages de 1 000 enregistrements : refus après la
  page 6, 6 requêtes.
- Écrire l'échec attendu avec le défaut : rouge, parce que le motif de `planSheetSync` remplace celui de la lecture et que 10
  requêtes partent au lieu de 6.

### 3. Mineur (motif du refus) : R-3, second cas, le défaut « forme canonique réduite à l'identifiant » laisse le cas vert

**Constat.**
- Le §3.2, R-3, dit : « colonne reliée changée → `CONFLICT` ». La finition 2 ajoute le défaut « forme canonique réduite à
  l'identifiant → rouge sur le second (application acceptée) ».
- [V, lecture] L'empreinte d'application couvre aussi les lignes publiées (`rows`, `changes`, `counts`, `nothingToDo` :
  `service.ts:1233-1241`). Une colonne reliée changée entre l'analyse et l'application change ces lignes à la relecture. Le
  `CONFLICT` vient donc aussi de là, quelle que soit l'empreinte du fichier.

[V, sonde rf2, `sonde-rf2-r3.test.ts`, `simulation-r3-forme-reduite.diff`] J'ai joué ce cas dans le service de la tête (chemin WebDAV,
maîtres « la source »), après une première synchronisation. J'ai simulé le défaut en rendant constants `fileSha`, `file.sha256` et
`changedOutside` pour une connexion réseau : c'est ce que rendrait une forme réduite aux identifiants, qui ne changent pas. Puis j'ai
changé le titre sur le serveur entre l'analyse et l'application.

| Variante | Résultat de l'application |
|---|---|
| Témoin | `CONFLICT` |
| Défaut simulé | `CONFLICT` |

Le cas reste vert avec le défaut. Sorties : `r3-temoin.txt`, `r3-forme-reduite-identifiant.txt`.

**Correction attendue.**
- Prouver la sensibilité de la forme canonique là où rien d'autre ne la masque : un essai unitaire de la fonction qui la calcule.
  Colonne reliée changée → empreinte différente ; ordre des pages, ou colonne non reliée changée → empreinte égale. Le défaut nommé
  y est rouge.
- Pour le cas de service, nommer un défaut qu'il voit : par exemple « lecture de l'analyse réutilisée à l'application, sans
  relecture » → rouge (application acceptée avec des données périmées).

### 4. Mineur (motif du refus) : R-8, sous-cas « secret masqué », le défaut nommé est masqué par le service ; la garde de `run` n'est pas observable telle qu'écrite

**Constat.**
- Le défaut nommé est « en-tête `authorization` repris dans le motif d'un 401 → rouge (jeton lisible) ».
- [V, lecture] Le service passe déjà toute erreur de lecture et de test par `scrubSecrets` : `snapshot`, l. 550 ; `testRemote`,
  l. 453 et 457 ; cause de la trace, l. 1679.

[V, sonde rf2, `sonde-rf2-bornes-aval.test.ts`, cas R-8, sortie `r8-vu.txt`] J'ai injecté dans `send` un motif de 401 qui reprend
l'en-tête. Connexion `bearer`, jeton `jeton-essai-4242`. L'analyse et le test de connexion rendent tous deux « Accès refusé (401) ;
en-tête envoyé : authorization: Bearer •••• ».

Le jeton n'est pas lisible : un cas qui exige « secret absent des messages » reste vert avec le défaut.

**Le même sous-cas de R-8 a une seconde faiblesse** [P, lecture] : « garde `SOURCE_MANUAL` absente → rouge (`run` applique) ».
- Sans politique rangée, `run` ne s'applique jamais : `policyVerdict` rend « Aucune politique d'application » (`policy.ts:74`).
- Or `setPolicy` refuse la politique pour une source.

Si l'on retire la seule garde de `run`, le cas ne voit donc « `run` refusé » rouge que s'il exige le motif `SOURCE_MANUAL` dans
`reasons`.

**Correction attendue.**
- Pour le secret, observer le motif avant le masquage du service : appeler `readRest` et `probeRest` sur un serveur qui répond 401, et
  exiger que le message ne contienne ni le jeton, ni `Bearer`, ni `authorization`. On peut aussi exiger l'absence de `Bearer` et
  d'`authorization` dans les messages du service.
- Pour `run`, exiger `reasons` = [`SOURCE_MANUAL`], et ranger une politique directement en base (`storeForm`) pour voir la garde de
  `run` seule.
- Corriger l'échec annoncé : ce n'est pas « `run` applique ».

### 5. Mineur : R-5 b se vide si la lecture ne passe pas par `exchange`

**Constat.** L'essai vérifie que « l'échange k reçoit `CONNECTOR_MAX_BYTES` moins la somme des corps déjà lus » pour chaque appel
**observé** de l'enveloppe. Or le point 5 exporte aussi `exchangeTyped`. Une lecture qui l'appelle directement n'est observée par aucun
appel, et la vérification de la borne ne porte alors sur rien.

[V, sonde rf2, sorties `r5b-par-echange.txt` et `r5b-contournement.txt`] J'ai joué l'essai de la sonde f2 :

| Variante | Résultat |
|---|---|
| Défaut nommé seul (« `maxBytes` par échange », somme gardée) | rouge, « échange 2: expected 10485760 to be 9437195 » |
| Même défaut, lecture par `exchangeTyped` | **vert** : refus « 10 Mo » et 11 requêtes, comme attendu, et aucune borne vérifiée |

**Correction attendue.** Ajouter à R-5 b : nombre d'appels observés = nombre de requêtes reçues par le serveur (11 ici).

### 6. Mineur : le critère « Terminé » n'exige pas de jouer **chaque** défaut nommé d'une ligne

**Constat.** Le §3.2, « Terminé », dit : « chaque ligne de la table ci-dessus rouge avec son défaut nommé ». Depuis la finition 2,
R-3, R-6, R-8 et R-10 portent plusieurs défauts, un par sous-cas. Un seul rouge par ligne remplit la lettre du critère. Les sous-cas des
défauts 3 et 4 passeraient alors inaperçus, comme R-5 au tour 2.

**Correction attendue.** Écrire « chaque défaut nommé de chaque ligne joué, rouge sur son cas, défaut et sortie consignés, puis vert ».

---

## Synthèse de ce que j'ai vérifié

### Reprise des cinq défauts du tour 2

1. **R-5, voie (a) complétée par la voie (c)** : repris pour R-5 b [V, sonde rf2].
   - Le §2.3 n'écrit plus qu'une borne.
   - L'essai de la sonde f2 est vert avec la conception, et rouge avec « `maxBytes` par échange » (« échange 2: expected 10485760 to
     be 9437195 »).
   - Défaut « aucun budget total » : sortie f2 relue (`r5-defaut-d2.txt`, « promise resolved { pages: 50, bytes: 52428291 } »), non
     rejoué.
   - Reste le trou du défaut 5. Le nouveau R-5 a a le défaut 2.
2. **Critère « Terminé »** : resserré [V, lecture]. Un échec au chargement ne compte plus. R-9 a, et R-1 et R-2 avec les modules
   présents, sont les seuls rouges « à la tête ». Reste la formulation du défaut 6.
3. **Écran** : repris et prouvé [V, sonde rf2, construction et e2e réels sous `xvfb-run`].
   - R-12 :
     - vert avec les écrans de `bedbb95e` ;
     - vert avec le prototype ;
     - rouge avec « choix rendu sans condition » (trois libellés au lieu de deux) ;
     - rouge avec « `SOURCE_REMOTE_KINDS` lu directement » (variante relevée au tour 2) ;
     - rouge trois fois sur trois avec « genre standard proposé sans lire `activatable` ».
   - R-11 d avec `vi.mock` : rouge avec « descripteurs fournis rendus sans lire le catalogue » (cas 4 et 4 bis). Sans `vi.mock`, le
     cas 4 reste vert.
   - Limite [O] de l'envoi : exacte [V, lecture]. Le gestionnaire de la tête (l. 155-197) n'ajoute pas `direction` à une création, et
     le service refuse toute requête mal formée : règles 2 et 3 ; `idColumn` contrôlé par `validate`, point 9.
4. **`connectors-usage-guard-commun.ts`** : changement écrit [V, lecture]. Les numéros sont exacts : `useGuardEnvironment` l. 71,
   serveur WebDAV l. 75, `expectRefusedEverywhere` l. 136, journal vérifié l. 148, 160 et 163.
5. **Adresse d'une source** : repris et prouvé [V, sonde rf2].
   - R-10 : vert. Chaque défaut est rouge sur son cas :
     - « seconde défense retirée » ;
     - « `..` admis par la règle 6 » ;
     - « sans `encodeURIComponent` », rouge sur le cas `%2e%2e`.
   - R-4 b : vert. Rouges :
     - « racine sans « / » final » (`Bearer jeton` reçu sur `/api/v4evil/x`) ;
     - la racine de la tête (dossier du fichier).
   - [V, lecture] `allowedUrl` compare `target.pathname` après `new URL(url, base)`, donc après résolution de `..` et de `%2e%2e`
     (`remote.ts:76-83`).

Observations reprises [V] :
- **R-7 a, « serveur neuf »** : justifié. Mon cas témoin montre qu'avec le code juste, un `GET` coupé vers une origine déjà jointe
  dans le fichier est repris (deux `GET`).
- **R-7 f, R-9 b et R-10** : précondition, parenthèse et deux formes écrites.
- **Annexes** : les deux relectures de la v13 sont présentes à l'identique, une occurrence chacune (vérifié par script). Les quatre
  titres `##` sont dans des blocs `~~~~`.

### Chaque essai de CF1a face à son défaut nommé

- **Rouge avec son défaut, par ma sonde** [V, sonde rf2] :
  - **R-7 a à e** : 9 cas écrits à neuf (`sonde-rf2-r7.test.ts`). Chacun des neuf défauts rend rouge son seul cas :
    - « écriture reprise » pour `PATCH`, `PUT`, `POST` et `DELETE`, un défaut par méthode ;
    - « reprise sans échange préalable » → R-7 a ;
    - « reprise retirée » → les 4 cas R-7 b, sur la précondition ;
    - « `ECONNREFUSED` classé `maybe` » → R-7 c ;
    - « délai classé `no` » → R-7 e ;
    - « contrôle d'adresse retiré » → R-7 d.
  - **R-9 a** :
    - cinq rouges avec `usable.ts` de la tête, 12 verts ;
    - 17 verts sur 17 avec la règle ouverte ;
    - 29 verts sur 29 sur les six fichiers `connectors-usage-guard*` ;
    - variante « sens non traité » : 3 rouges (l. 32, 73, 81).
  - **R-11 a à d** :
    - 5 verts ;
    - rouges : deux variantes de R-11 a, R-11 b, deux défauts de R-11 c, deux défauts de R-11 d.
  - **R-12**, **R-5 b**, **R-4 b**, **R-10** : comme ci-dessus.
- **Déjà prouvés par d'autres sondes** [V, sorties relues] : R-1 (sondes v13, f1, rf1) ; R-2 (sonde v13).
- **Rouge par lecture** [P, non prototypés] :
  - R-3, premier cas (empreinte des octets → `CONFLICT`) ;
  - R-4 a ;
  - R-6 (trois défauts) ;
  - R-7 f ;
  - R-8, sous-cas autres que ceux du défaut 4 ;
  - R-9 b (trois défauts).
- **Ne peuvent pas échouer avec leur défaut nommé** :
  - **R-5 a** (défaut 2) ;
  - **R-3, second cas** (défaut 3) ;
  - **R-8, sous-cas « secret masqué »** (défaut 4).

### Outillage [V]

- `vi.mock` avec l'original et `vi.hoisted` existent au dépôt : `imports-access-leftover-interne.test.ts:24-25`,
  `sync-station-verrou.test.ts:17`.
- `renderToStaticMarkup`, `node:http`, `@playwright/test` (`tests/e2e/app.ts` : `sandbox`, `launch`) sont présents.
- `scripts/build.mjs` (3,9 s) et `scripts/run-e2e.mjs`, qui prend un fichier en argument, existent. Playwright est configuré avec
  `testDir: 'tests/e2e'`, si bien que `npm run test:e2e` prendra `connectors-sources.spec.ts`.
- `xvfb-run` est présent. Le binaire d'Electron n'est pas dans les dépendances copiées : il faut le télécharger (fait, empreinte
  vérifiée).

### Détail de CF1a pour un constructeur

Le détail est suffisant, hors des défauts 1 à 5 :
- fichiers, fonctions et signatures ; numéros de ligne relus ci-dessous ;
- couches [V, sonde rf2, avec les prototypes] :
  - `tsc -p tsconfig.node.json` et `tsc -p tsconfig.web.json` rendent le code 0 ;
  - `node scripts/check-boundaries.mjs` rend « conformes » ;
  - `descriptor.ts` n'importe que `src/core/**`, `contracts/errors` compris ;
  - `source-choice.ts` n'importe que le noyau ;
  - `sources/rest.ts` importe `../remote` dans le module ;
- le fichier e2e nouveau entre dans le motif `connectors*` de la ligne CF du registre (l. 87 à `bedbb95e`), sous le même préalable de
  transfert (point 52).

Numéros relus à `bedbb95e`, tous exacts [V] :
- `caldav.ts` : 83-91, 162, 165, 167, 168 (la finition a raison contre ma relecture du tour 2) ;
- `remote.ts` : 71, 82, 106, 110, 120, 126, 138, 147 ;
- `transport.ts` : 70-135, 109-111 ;
- `ConnectionForm.tsx` : 155-197, 252-272 ;
- `tests/e2e/connectors.spec.ts` : 81, 158, 263, 332 ;
- `connectors-usage-guard-commun.ts` : 71, 75, 136, 148, 160, 163.

### Autres contrôles [V]

- Avec les prototypes de la sonde f2, 16 fichiers et 168 essais sont verts (`essais-rejoues.txt`). Ce sont les 15 fichiers et
  159 essais de la finition, plus mes 9 cas R-7.
- e2e `connectors-sources`, `connectors`, `connectors-webdav` et `providers` : 6 sur 6 verts (`e2e-rejoues.txt`).
- `node scripts/controle/check-overlaps.mjs --statique` sur la fiche finie, dans une copie : code 0, « aucun chevauchement trouvé »
  (`overlaps.txt`).

### Sondes de cette relecture [V]

Copie `git archive bedbb95e`, dépôt git local pour rétablir chaque défaut, puis copie **retirée**. Sources et sorties sous
`…/scratchpad/v13/sources-rf2/` :
- prototypes appliqués : `prototypes-f2-appliques.diff` ;
- essais : `sonde-rf2-r7.test.ts`, `sonde-rf2-bornes-aval.test.ts`, `sonde-rf2-r3.test.ts`, `sonde-rf2-quota.test.ts` ;
- simulations : `simulation-r3-forme-reduite.diff`, `simulation-quota.diff` ;
- une sortie par passage.

Les défauts ont été injectés par `scripts-rf2/jouer.sh` et `jouer-e2e.sh` (remplacement exact, une occurrence exigée), puis rétablis.

Deux injections ont d'abord échoué pour une mauvaise raison, une `ReferenceError` faute d'import :
- R-11 d, « sans catalogue » ;
- R-5 b, « par échange » et « contournement ».

Elles ont été rejouées avec l'import ; seules les sorties valides sont gardées.

### Points que je n'ai pas vérifiés [O]

- Je n'ai joué ni `npm run check` complet, ni la suite e2e entière.
- Je n'ai prototypé ni le moteur entrant, ni la pagination, ni R-3 (premier cas), R-4 a, R-6, R-7 f, R-8 (hors défaut 4) et R-9 b.
- Les en-têtes de quota de GitHub et de GitLab n'ont pas été relus ici (défaut 1, [H]).
- Je n'ai pas relu les numéros de ligne des sections historiques, des annexes ni des tranches lointaines.

## Annexe — Relecture adverse 1 de la construction CF1a (2026-10-20), texte reçu

*Texte reçu tel quel, dans un bloc délimité (relecture du 2026-10-20 sur la construction, branche `cf1a-build` à `fe28be54` ; source : `docs/conception/propositions-2026-10-17/pause-2026-10-20/rapports-agents/relecture-1.md`, identique à `…/scratchpad/cf1a/relecture-1.md`). Les numéros de ligne de la fiche qu'il cite sont ceux de la fiche relue à ce
moment-là. Réponses au §8.12.*

~~~~text
Verdict : refusée

# Relecture adverse 1 de la construction CF1a (code, sécurité, essais), 2026-10-20

Objet : branche locale `cf1a-build` (`fe28be54`, trois commits sur `claude/chantier-cf-connecteurs` = `4cd5738a`), arbre
`…/scratchpad/wt-cf1a`. J'ai lu le diff entier depuis `4cd5738a` (31 fichiers, +2 643 −96), `construction.md`,
`defauts-injectes.md`, `scripts/defauts.py`, `defauts/resultats.jsonl`. J'ai aussi relu la fiche : §2.3 à §2.6, §2.18, le bloc CF1a du
§3.2, la ligne 1 du §3.5 et l'annexe « Relecture d'architecte de la v13, tour 3 ».

Mes sorties sont sous `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/relecture-1/`,
noté `…/relecture-1/` dans la suite.

**Motif du refus.**
- Il n'y a ni bloquant ni majeur.
- Il reste **un essai incapable d'échouer avec son défaut nommé** : le second cas de service de R-3 (défaut 1 ci-dessous). C'est
  le point (3) de la consigne : « rendre le cas capable d'échouer avec « forme canonique réduite à l'identifiant » ». Il n'est pas
  rempli : la construction a ajouté un essai unitaire, mais le cas de service reste vert avec ce défaut, et le même défaut placé dans
  le service échappe à tous les essais livrés.
- Sept mineurs suivent. Quatre défauts plausibles inventés passent tous les essais livrés (défauts 2 à 5) ; le défaut 6 en ajoute
  un cinquième.

Corriger le défaut 1 suffit à lever le refus. Le défaut 1 se corrige par une assertion de quelques lignes ; l'essai témoin I3 la
fournit.

---

## Défauts

### 1. Mineur (motif du refus) : R-3, second cas, toujours incapable d'échouer avec « forme canonique réduite à l'identifiant »

**Constat [V].**
- Le cas de service `tests/integration/connectors-rest.test.ts:172-182` (« colonne reliée changée entre analyse et application →
  `CONFLICT` ») ne voit pas la forme canonique. Le `CONFLICT` vient des lignes publiées, qui entrent dans l'empreinte
  d'application. C'est ce que disait la relecture du tour 3, et `construction.md` l'écrit lui-même (« le cas de service reste vert »).
- La construction prouve la forme canonique par un essai unitaire de `canonicalSource` (R-3 b), et donne au cas de service un autre
  défaut (« lecture réutilisée »).
- Mais le même défaut nommé, placé dans le **service**, n'est vu par aucun essai : les colonnes reliées ne sont pas transmises à
  la lecture (`service.ts:405`, `linked: []`). La forme canonique est alors réduite à l'identifiant, exactement le défaut nommé.

**Preuves** (sonde `sonde-r1`, retirée ensuite ; script `…/relecture-1/scripts/sonder.py`) :

| Défaut injecté | Essais livrés | Cas de service R-3 | Témoin I3 de la sonde |
|---|---|---|---|
| N3 : forme réduite dans `canonicalSource` (défaut nommé de la construction) | 1 rouge sur 65 (l'essai unitaire R-3 b seul) | **vert** | — |
| I3 : `linked: []` dans `sourceContext` (`service.ts:405`) | **105 verts sur 105** (6 fichiers) | **vert** | **rouge** : « colonne reliée changée: expected 'f778b45a…' not to be 'f778b45a…' » |

Sorties : `…/relecture-1/defauts/N3-R3-canonique-identifiant.txt` et
`…/relecture-1/defauts/I3-colonnes-reliees-non-transmises.txt`.

**Correction attendue.**
- Dans le cas de service de R-3 (ou un cas voisin du même fichier), exiger que `analysis.file.sha256`, l'empreinte publiée de la
  source :
  - **change** quand une colonne reliée change ;
  - **reste égale** quand seule une colonne non reliée change, ou quand l'ordre des pages change.
- C'est le cas I3 du témoin, `…/relecture-1/sonde-relecture-r1.test.ts`. Il est vert avec le code livré, et rouge avec le défaut
  dans `canonicalSource` comme avec le défaut dans le service.
- Consigner ensuite les deux rouges : N3 sur le cas de service, et I3.

### 2. Mineur : la boucle de lecture peut conclure une liste incomplète après la 50e page sans qu'aucun essai le voie

**Constat [V].**
- R-4 a éprouve `nextPage` seul. La boucle de l'essai unitaire (`drive`, `connectors-paging.test.ts:14-27`) est écrite dans l'essai,
  pas dans le moteur.
- Dans le moteur, le motif rendu par `nextPage` (51e page, ou total illisible) est traité par `rest.ts:90`. Aucun essai
  d'intégration n'atteint ce chemin.

Défaut inventé I1 : `if (step.kind === 'problem') break;`. La lecture s'arrête alors à 50 pages et conclut. Les enregistrements
reliés au-delà sont signalés « disparus », contre le §2.5 : « Liste incomplète (borne, échec en route) : rien n'est conclu,
aucune disparition déduite ».

**Preuve.**
- Essais livrés : 105 verts sur 105.
- Témoin I1 (120 tickets, 2 par page, ordre inversé après une première synchronisation) : rouge, `expected [] to deeply equal
  [ StringMatching /plus de 50 pages/ ]`.
- Sortie : `…/relecture-1/defauts/I1-51e-page-lue-comme-fin.txt`.

**Correction attendue.** Ajouter à `connectors-rest.test.ts` le cas I1 : plus de 50 pages lues par `readRest` → analyse refusée
avec le motif, aucune ligne `missing_in_file`. Nommer le défaut « motif de pagination lu comme la fin » et le jouer.

### 3. Mineur : une page dont tous les enregistrements sont écartés par `skipIf` peut arrêter la lecture sans qu'aucun essai le voie

**Constat [V].**
- `rest.ts:89` passe à `nextPage` `records: page.rows.length + page.skipped`. C'est juste. Mais seul l'essai unitaire de
  `recordsOfPage` emploie `skipIf`.
- Aucun essai d'intégration ne sert une demande de fusion (`pull_request`).

Défaut inventé I2 : `records: page.rows.length`. Une page faite seulement de demandes de fusion est lue comme une page vide : fin
de liste. Le cas est plausible avec GitHub (exemple du §2.4). Les tickets suivants ne sont pas créés, et des tickets reliés seraient
signalés disparus.

**Preuve.**
- Essais livrés : 105 verts sur 105.
- Témoin I2 : rouge, `expected [] to deeply equal [ [ 'create', 'Ticket 3' ], …(1) ]`.
- Sortie : `…/relecture-1/defauts/I2-page-ecartee-lue-vide.txt`.

**Correction attendue.** Ajouter le cas I2 (première page faite seulement de demandes de fusion, les tickets en page 2) et nommer
le défaut.

### 4. Mineur : « une seule attente » de quota par lecture, sans essai

**Constat [V].**
- Le §2.5 dit : « Une seule attente si elle tient en 10 s et dans le budget ».
- La règle « une seule » est dans `readRest` (`waited`, `rest.ts:74`), pas dans `rateDecision`. R-6 ne sert qu'un seul 429.

Défaut inventé I5 : `waited = true` retiré. La lecture attend à chaque 429, tant que le budget de temps le permet.

**Preuve.**
- Essais livrés : 105 verts.
- Témoin I5 (deux 429 `Retry-After: 1` de suite) : rouge, `promise resolved "{ …(7) }" instead of rejecting`.
- Sortie : `…/relecture-1/defauts/I5-attentes-repetees.txt`.

**Correction attendue.** Ajouter à R-6 le cas « deux 429 de suite → arrêt "de nouveau après une attente", deux requêtes ».

### 5. Mineur : la règle du doublon propre aux sources (§3.2, point 9) n'a aucun essai

**Constat [V].** Le §3.2, point 9, dit : « doublon refusé seulement pour la **même** source (même adresse de base, même
descripteur, mêmes valeurs ; l. 689-696 compare aujourd'hui l'adresse seule) ». Le code le fait (`service.ts:776`).

Défaut inventé I6b, sous une forme qui passe le contrôle de types : le refus par la seule adresse, comme à la tête. Deux projets
d'un même outil ne peuvent alors pas avoir chacun leur connexion.

**Preuve.**
- Contrôle de types : code 0.
- Essais livrés : 105 verts.
- Témoin I6 : rouge, `PosError: La connexion est incomplète ou invalide.` à la création pour l'autre projet.
- Sortie : `…/relecture-1/defauts/I6b-doublon-par-adresse-compile.txt`. La première forme, I6, ne passait pas le contrôle de types ;
  elle est gardée pour la trace et non comptée.

**Correction attendue.** Ajouter le cas I6 : même source refusée ; même adresse de base avec d'autres valeurs acceptée.

### 6. Mineur : R-5 b, « hausse du tas bornée » mesure le tas retenu après la lecture, pas le pic ; « corps brut libéré » n'est pas prouvé

**Constat [V].**
- `connectors-rest.test.ts:257-276` appelle `gc()` après l'analyse, puis lit `heapUsed`. C'est l'ensemble **retenu** une fois
  la lecture finie : une fuite le ferait monter, mais pas un corps gardé pendant la lecture.
- Le §2.3 dit : « Chaque page est convertie aussitôt en lignes normalisées ; le corps brut est libéré ». Le dépôt a déjà une mesure
  du pic (`peakHeapDuring`, `tests/integration/backup-export-stream.test.ts:58-79`).

Défaut inventé I4 : les corps JSON des pages sont gardés dans un tableau local jusqu'à la fin de `readRest`.

**Preuve.**
- Essais livrés : 105 verts (R-5 b compris).
- Témoin I4 (pic sondé pendant `readRest`, 10 pages de 1 Mio, meilleure de trois mesures) :
  - code livré : pics de 3,30 Mio et 3,28 Mio au mieux, sur deux passages (`…/relecture-1/temoin-code-livre.txt`) ;
  - avec le défaut : 11,28 Mio au mieux, rouge (`…/relecture-1/defauts/I4-corps-gardes.txt`).

**Correction attendue.**
- Mesurer le **pic** pendant la lecture (sondage avec `gc`, comme `peakHeapDuring`), avec la meilleure de trois mesures.
- Nommer et jouer le défaut « corps des pages gardés jusqu'à la fin ».
- Garder la mesure actuelle pour les fuites.

### 7. Mineur (sécurité de saisie, sans effet sur le service) : l'attribut HTML `pattern` rendu par `RestSourceFormView` est ignoré par le Chromium d'Electron pour les motifs des descripteurs d'essai

**Constat [V].**
- Le HTML compile `pattern` avec le drapeau `v`. Le schéma du descripteur (`descriptor.ts:46`) et la règle 6 (`descriptor.ts:210`)
  compilent les motifs avec `u` seulement. Un trait d'union final dans une classe (`[a-z0-9-]`) est permis en `u`, mais refusé
  en `v`. Le navigateur ignore alors le motif.
- Sondes :
  - `node` : `new RegExp('[a-z0-9-]*','v')` → « Invalid character class ».
  - Electron 44.7.0 (Chromium 152.0.7977.130, binaire de `…/cf1a/electron-dist`, somme vérifiée de nouveau) : `checkValidity()` de
    « ABC » vaut `true` pour `[a-z0-9-]*`, `[a-z0-9][a-z0-9.-]*` (descripteur générique) et `^[a-z0-9-]+$` (descripteur de R-11 d).
    Elle vaut `false` pour le témoin `[a-z0-9\-]*`. Sortie : `…/relecture-1/pattern-electron.txt` ; script :
    `…/relecture-1/scripts/pattern-electron/main.js`.
- R-11 d (`connectors-source-form.test.ts:104`) n'exige que la présence de l'attribut. Le service refuse toujours la valeur hors
  motif (règle 6) : rien n'est lu à tort. Seule la promesse d'écran du §3.2, point 11, « motif […] porté par l'attribut
  `pattern` », est vide pour ces motifs.

**Correction attendue.**
- Refuser dans le schéma un motif qui ne se compile pas aussi avec `v`, ou bien ne rendre l'attribut que s'il se compile avec `v`.
- Corriger les motifs des descripteurs d'essai (`[a-z0-9\-]`).
- Ajouter à R-10 le cas « motif invalide en `v` refusé ».

### 8. Mineur (documentation) : le corps de la fiche contredit ce qui est construit

**Constat [V, lecture].** Les corrections du tour 3 ne figurent que dans l'entrée « Livraisons à intégrer ». Le texte de
conception reste celui que la relecture du tour 3 a refusé :
- §2.3, l. 1227 : « L'analyse publiée, qui entre dans l'empreinte d'application ». Le quota et le nombre de pages en sont
  maintenant exclus (`service.ts:1355-1357`).
- Tableau du §3.2 :
  - R-3, l. 3180 : « forme canonique réduite → rouge sur le second » ;
  - R-5 a, l. 3183 : « analyse acceptée », sans le motif propre ni les 6 requêtes ;
  - R-5 b : sans « appels observés = requêtes reçues » ;
  - R-8, l. 3192 : « `run` applique », « jeton lisible ».
- « Terminé », l. 3220 : « chaque ligne […] rouge avec son défaut nommé », au lieu de « chaque défaut nommé de chaque ligne ».

**Correction attendue.**
- Reporter dans le §2.3, le §3.2 (point 9 et tableau) et « Terminé » les six corrections du tour 3, telles que construites.
- Ajouter les cas des défauts 1 à 7.
- Garder [P] jusqu'à la relecture qui les passe en [V]. Les fichiers interdits n'ont pas à être touchés.

---

## Informations (pas des défauts de CF1a)

- **Descripteurs fournis jamais validés à l'exécution**, à traiter dans CF1b :
  - `availableDescriptors` (`descriptor-source.ts:36-47`) prend `PROVIDED_DESCRIPTORS` tel quel, sans `parseDescriptor`. Aucun
    essai ne passe chaque descripteur fourni au schéma. La liste est vide en CF1a.
  - L'échange fusionne `{ ...auth, ...extra }` (`remote.ts:171`) : un en-tête fixe `authorization` d'un descripteur remplacerait
    l'authentification. Seul le schéma l'empêche.
  - CF1b devrait ajouter un essai « chaque descripteur fourni passe `parseDescriptor` ». Le descripteur générique des essais passe
    le schéma [V, cas I0 du témoin].
- **Motifs de descripteur et temps de calcul** (CF-S, descripteurs venus de l'espace) : `fullMatch` compile un motif fourni par le
  descripteur sur des valeurs saisies (500 caractères au plus). C'est sans risque tant que les descripteurs sont livrés ; à revoir
  quand l'espace pourra en apporter.
- **Modification d'une source par le formulaire** : chemin `existing` de `ConnectionForm.tsx`, l. 170-195. Le sens est gardé, mais
  les maîtres viennent du formulaire. Ce chemin n'est pas atteignable en CF1a ; il est à couvrir par l'e2e de CF1b, comme la
  création.
- **e2e** : avec le `TMPDIR` long imposé, les six e2e échouent au lancement (« Socket path too long » de Chromium,
  `…/relecture-1/e2e-tmpdir-long.txt`). C'est une limite de l'environnement, que la construction avait déjà notée. Avec
  `TMPDIR=/tmp/cf1ar`, retiré ensuite, les six e2e sont verts.
- **`npm run verify`** n'a pas été joué, ni par la construction, ni par moi. Le critère « Terminé » de la fiche l'exige :
  l'entrée « Livraisons » le dit, sans annoncer « terminé ».

---

## Ce que j'ai vérifié, et résultats

**Contrôles** (`TMPDIR=…/cf1a/tmp`, dans `wt-cf1a`, sans rien modifier) :
- `npm run typecheck` : code 0 (`…/relecture-1/typecheck.txt`) ;
- `npm run lint:boundaries` : « conformes », code 0 (`…/relecture-1/boundaries.txt`) ;
- `npm run lint:overlaps` : « aucun chevauchement trouvé », code 0 (`…/relecture-1/overlaps.txt`).

**Régressions.** Dans la sonde (`git worktree add` de `HEAD` sous `…/cf1a/sonde-r1`), `npx vitest run
tests/integration/connectors-*.test.ts tests/unit/connectors-*.test.ts tests/unit-web/connectors-*.test.ts
tests/integration/acces-fuites-*.test.ts` donne **40 fichiers, 481 essais verts** (`…/relecture-1/rejeu-connecteurs-acces.txt`).

Pour ne rien écrire dans le dépôt principal, le `node_modules` de la sonde était un dossier de liens sans `.vite`. Le cache de Vitest
est donc resté dans la sonde, et la date du cache du dépôt principal est inchangée.

**e2e (application assemblée).**
- `node scripts/build.mjs` : code 0.
- `node scripts/run-e2e.mjs` sur `connectors-sources`, `connectors`, `connectors-webdav` et `providers` : **6 sur 6 verts**
  (`…/relecture-1/e2e-vert.txt`).
- Electron : l'archive de `…/cf1a/electron-dl` a la somme SHA-256 `3ae7d5bd…555a`. Je l'ai recalculée : elle est identique à
  `node_modules/electron/checksums.json`. Le binaire désarchivé est identique à celui de l'archive (`10a14d05…6564`), et l'archive
  comme le dossier comptent 72 fichiers.

**Sécurité** [V, lecture, et essais rejoués] :
- **Requêtes `GET` seulement.** `readRest` et `probeRest` n'appellent que `exchange(…, 'GET', …)`. `applyRemote` rend la main
  avant tout `remotePut` pour une source, et `applyCore` refuserait encore (`CONFLICT`) tout contenu à écrire sans `expectContent`.
  R-1 exige `GET` quatre fois.
- **Adresses.** Toutes les adresses d'une source, première page comprise, diffèrent de `remote.url` et passent par
  `allowedUrl` avant l'envoi. La racine REST se termine par « / », et la comparaison porte sur le chemin après résolution de
  `..` et de `%2e%2e`. Les redirections ne sont jamais suivies (`transport.ts:86`).
- **Règle d'usage.**
  - `testRemote`, `setPolicy`, `analyseAny`, `run`, `analyseFull` et `applyAny` appellent `assertUsable` avant toute lecture.
  - `inspect` ne lit qu'un fichier local.
  - La règle et la lecture lisent le même `this.usage`.
- **Aucune entrée activable.**
  - Aucune entrée de `src/core/connectors/catalog/*.ts` ne porte de `descriptor`, et `PROVIDED_DESCRIPTORS` est vide.
  - `carddav`, `ldap`, `git` et `feed` ont `implemented: false`.
  - Ni le catalogue, ni `src/core/contracts`, ni une migration, ni `src/core/access/catalog.ts`, ni `docs/CONTRACTS.md`, ni
    `docs/STATUS.md`, ni le registre, ni `docs/DECISIONS.md` ne sont touchés : `git diff --stat 4cd5738a HEAD` sur ces chemins
    est vide.
- **Secret.** Les motifs de `statusProblem` ne reprennent ni corps ni en-tête. Le service masque toute erreur de lecture et de test
  (`scrub`).

**Défauts nommés rejoués par moi** : douze, tous rouges sur leur cas et pour la bonne raison. Le contrôle de types passe pour
chacun, sauf N9. N9 est le défaut de la construction : il remet le service de la tête, qui ne connaît pas `descriptorOf` ; Vitest
le joue quand même, et il est rouge comme annoncé.

| Défaut | Rouge constaté |
|---|---|
| N1 quota dans l'empreinte | `CONFLICT` sur « quota qui baisse », seul rouge |
| N2 borne de 5 000 absente | motif de `planSheetSync` au lieu de celui de la lecture |
| N2b (variante) borne contrôlée seulement en fin de lecture | 10 requêtes au lieu de 6 |
| N3 forme canonique réduite | R-3 b unitaire seul ; le cas de service reste vert (défaut 1) |
| N4 `authorization: Bearer <jeton>` dans le motif d'un 401 | « not to contain 'jeton-essai-4242' » |
| N4b (variante) jeton dans le seul motif du test | rouge sur la sonde du test |
| N5 garde de `run` absente | `reasons` à 2 éléments au lieu de `[SOURCE_MANUAL]` |
| N6 lecture par `exchangeTyped` | R-5 b rouge, avec 5 autres essais |
| N7 (variante étroite) seule une coupure « injoignable » lue comme la fin | R-7 f seul |
| N8 règle 6 absente | les 2 cas de version |
| N9 règle ouverte sans moteur | 30 rouges, dont R-1 et R-2 |
| N10 première synchronisation non signalée | 2 rouges, dont « première synchronisation sensible » |
| e2e R-12 choix rendu sans condition | « Expected −2, Received +3 » |

Sorties : `…/relecture-1/defauts/<id>.txt`, `…/relecture-1/defauts/resultats.jsonl`, `…/relecture-1/defauts-journal.txt` et
`…/relecture-1/defauts/E2E-R12-sans-condition.txt`.

**Corrections du tour 3, point par point.**
- (1) Faite : `quotaRemaining` et `pages` sont hors de l'empreinte (`service.ts:1355-1357`), et N1 est rouge.
- (2) Faite : le cas R-5 a s'arrête sur une borne propre à la lecture (6 requêtes), avant `planSheetSync`. N2 et N2b sont rouges.
- (3) **Incomplète** : voir le défaut 1.
- (4) Faite : R-8 appelle `readRest` et `probeRest` directement, et la garde de `run` est observée par `reasons`. N4, N4b et N5
  sont rouges.
- (5) Faite : « appels observés = requêtes reçues ». N6 est rouge.
- (6) Faite pour la livraison : 54 défauts joués, 54 lignes, toutes rouges, sans doublon (`…/cf1a/defauts/resultats.jsonl`, relu
  par script). Le texte de « Terminé » dans la fiche n'est pas reporté (défaut 8).

**Défauts inventés** (non nommés), avec un essai témoin vert sur le code livré et rouge avec le défaut :

| Défaut | Ce qu'il fait | Essais livrés | Témoin |
|---|---|---|---|
| I1 | motif de `nextPage` lu comme la fin | 105 verts | rouge |
| I2 | page écartée par `skipIf` lue comme vide | 105 verts | rouge |
| I3 | `linked: []` dans le service | 105 verts | rouge |
| I4 | corps des pages gardés | 105 verts | rouge |
| I5 | attentes répétées | 105 verts | rouge |
| I6b | doublon par adresse | 105 verts | rouge |

Le témoin `…/relecture-1/sonde-relecture-r1.test.ts` donne 7 verts sur 7 avec le code livré, deux passages
(`…/relecture-1/temoin-code-livre.txt`).

**Nettoyage.**
- La sonde `…/cf1a/sonde-r1` est retirée (`git worktree remove --force`, puis `prune`). `git worktree list` ne montre plus que le
  dépôt principal et `wt-cf1a`. `/tmp/cf1ar` est retiré.
- `wt-cf1a` est propre, à `fe28be54`. Je n'ai fait aucun commit et n'ai rien modifié dans `wt-cf1a`.
- `/home/user/project-os-desktop` n'a pas été touché, hors la métadonnée de l'arbre de sonde, ajoutée puis retirée comme la
  consigne le demandait.

## Points que je n'ai pas vérifiés [O]

- `npm run check` complet et `npm run verify` : la construction a joué `npm run check` (8 rouges d'environnement, identiques à la
  base) ; je ne l'ai pas rejoué.
- Les 42 autres défauts nommés de la construction : j'ai relu leurs sorties dans `resultats.jsonl`, sans les rejouer.
- Les en-têtes de quota réels de GitHub et de GitLab.
~~~~

## Annexe — Relecture adverse 2 de la construction CF1a (2026-10-20), texte reçu

*Texte reçu tel quel, dans un bloc délimité (relecture du 2026-10-20 sur la reprise 1, `cf1a-build` à `ec55d083` ; source : `…/pause-2026-10-20/rapports-agents/relecture-2.md`, identique à `…/scratchpad/cf1a/relecture-2.md`). Les numéros de ligne de la fiche qu'il cite sont ceux de la fiche relue à ce
moment-là. Réponses au §8.12.*

~~~~text
Verdict : approuvée

# Relecture adverse 2 de la construction CF1a (code, sécurité, essais), 2026-10-20

**Objet.** Branche locale `cf1a-build` à `ec55d083`, dans l'arbre `…/scratchpad/wt-cf1a`. Elle compte cinq commits sur
`claude/chantier-cf-connecteurs` (`4cd5738a`, qui est aussi la base de fusion) :
- `f1546f38`, `0ab7bf6e` et `fe28be54` : construction ;
- `f859ffa3` et `ec55d083` : reprise 1.

**Ce que j'ai relu.**
- Le diff entier depuis `4cd5738a` : 31 fichiers.
- `construction.md`, `reprise-1.md`, `relecture-1.md` et `defauts-injectes.md`.
- Les scripts `scripts/defauts.py`, `defauts-reprise-1.py` et `jouer.py`, ainsi que `defauts-reprise-1/resultats.jsonl`.
- Dans la fiche : §2.3 à §2.6, §2.18, le bloc CF1a du §3.2 (table et « Terminé »), la ligne 1 du §3.5, la liste « Fichiers des
  tranches prêtes », l'entrée « Livraisons à intégrer » et l'annexe « Relecture d'architecte de la v13, tour 3 (finition 2) ».

**Où sont les sorties.** Dans la suite, `…/cf1a/` désigne
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/`. Mes sorties sont sous
`…/cf1a/relecture-2/`.

**Motif de l'approbation.**
- Aucun défaut bloquant ni majeur.
- **Aucun essai incapable d'échouer** :
  - les six corrections du tour 3 sont faites, et chacun de leurs défauts nommés, rejoué par moi, est rouge sur son cas, pour la
    bonne raison ;
  - les 65 défauts nommés consignés par la session sont tous rouges, et le seul qu'elle n'avait pas rejoué (N2b) est rouge chez
    moi ;
  - j'ai rejoué 13 défauts nommés, choisis parmi les plus douteux, et 2 variantes : tous rouges.
- Huit défauts mineurs restent (ci-dessous) :
  - six défauts plausibles que j'ai inventés passent les 491 essais livrés : ce sont des comportements écrits dans la fiche ou le code,
    mais jamais essayés (défauts 2 à 5) ;
  - un écart du code à la fiche (défaut 1) ;
  - deux points de documentation (défauts 6 et 7).

  Aucun ne touche la sécurité en CF1a. Je recommande de les traiter avant CF1b, qui rendra une source activable. Les défauts 2 et 5 en
  premier : ils gardent l'identité des enregistrements et l'entrée activable.

Statut des affirmations : [V] = vérifié par exécution ou par lecture du code cité ; [P] = déduit, non exécuté ; [O] = ouvert.

---

## Défauts

### 1. Mineur (écart du code à la fiche) : `offset-total`, un total `null`, `""`, `false` ou `[]` est lu comme 0 et termine la liste

**Constat [V].**
- `paging.ts:79` lit `Number(pointerGet(body, totalPointer))`. Or `Number(null)`, `Number("")`, `Number(false)` et `Number([])` valent 0,
  et 0 est fini. Le test `Number.isFinite` passe donc, la condition `offset < total` est fausse, et `nextPage` rend `end`.
- Ce que disent les textes :
  - l'en-tête de `paging.ts` et le §3.2, point 3 : « total illisible → motif » ;
  - le §2.5 : « Liste incomplète […] : rien n'est conclu, aucune disparition déduite. L'analyse est refusée avec le motif. »
- Conséquence [P] : avec un descripteur `offset-total` et un serveur qui rend `"total": null`, la lecture s'arrête après la page 1.
  - Les enregistrements reliés des pages suivantes sont signalés « disparus », mais jamais supprimés (seule décision : garder).
  - Les nouveaux enregistrements des pages suivantes ne sont pas créés.
- Aucun descripteur fourni n'emploie ce genre en CF1a : le défaut ne se voit pas dans la version.

**Preuve [V].**
- Sonde S1 : `…/cf1a/relecture-2/temoins/sonde-relecture-r2-pagination.test.ts`, jouée sur le code livré, dans la copie.
- Résultat : 4 rouges sur 6. Les totaux `null`, `""`, `false` et `[]` rendent `end`. `undefined` et `"abc"` rendent bien un motif.
- Sortie : `…/cf1a/relecture-2/sonde-S1-total-illisible.txt`.

**Correction attendue.**
- N'accepter comme total qu'un nombre fini, ou une chaîne de chiffres. Toute autre valeur rend le motif.
- Ajouter ces quatre cas à R-4 a (`connectors-paging.test.ts`).
- Nommer et jouer le défaut « total non numérique lu comme 0 ».

### 2. Mineur (essai manquant) : les contrôles de `validate` propres à une source n'ont aucun essai ; l'identifiant distant comme clé n'est gardé que par eux

**Constat [V, lecture].**
- `service.ts:755` refuse une colonne des identifiants autre que « Identifiant ».
- `service.ts:760` refuse une colonne reliée que le descripteur ne lit pas. Le §3.2, point 9, l'exige : « `idColumn` égal à
  `SOURCE_ID_COLUMN` et chaque colonne reliée parmi `descriptorHeaders` ».
- Pour une source, le moteur ne contrôle pas la clé. `spreadsheet.ts:308` n'impose `UID` qu'à l'agenda (`calendar-incoming`).
- Dans les essais, toute création passe par `sourceCreateRequest`, qui fixe la clé. Aucun essai n'appelle donc `connectors.create` ni
  `connectors.update` avec une autre clé ou une colonne inconnue.
- Le §2.3, « Identité : identifiant distant exact, jamais rapproché par titre », n'est ainsi gardé, au niveau de l'API, que par une
  ligne sans essai.
- CF1b rendra le chemin de modification du formulaire atteignable (chemin `existing`, relecture 1, informations). La clé y viendrait
  du formulaire.

**Preuve [V].** Défauts inventés, joués dans la copie `sonde-r2`, avec contrôle de types à 0 :

| Défaut | Essais livrés (40 fichiers des connecteurs et des fuites d'accès) | Témoin |
|---|---|---|
| I5 : contrôle de la clé neutralisé (`… && idColumn === ''`) | 491 verts sur 491 | W5 rouge : `connectors.create` avec `idColumn: 'Adresse'` est **accepté** (« expected undefined to be 'VALIDATION' ») |
| I6 : contrôle des colonnes reliées neutralisé | 491 verts sur 491 | W6 rouge : création avec une colonne « Inconnue » acceptée |

Sorties : `…/cf1a/relecture-2/defauts/I5-colonne-identifiants-libre.txt` et `…/I6-colonne-hors-descripteur.txt`. Le témoin est
`…/cf1a/relecture-2/temoins/sonde-relecture-r2.test.ts`, cas W5 et W6.

**Correction attendue.**
- Ajouter à R-1 (ou à R-9 b) les cas W5 et W6, en création comme en modification (`connectors.update` qui change la clé), avec leurs
  motifs exacts.
- Nommer et jouer les défauts « clé d'une source non contrôlée » et « colonne hors du descripteur acceptée ».

### 3. Mineur (essai manquant) : « `source.pages` hors de l'empreinte d'application » est écrit, mais aucun essai ne le voit

**Constat [V].**
- Le §2.3 et le §3.2, point 9, excluent de l'empreinte `source.quotaRemaining` **et** `source.pages`. La construction le présente
  comme un écart voulu (« le découpage des pages n'est pas une donnée »).
- Le cas « quota qui baisse » garde le défaut du quota. Mais aucun cas ne change le nombre de pages sans changer les enregistrements
  retenus.
- Le cas « pages rendues dans un autre ordre » garde 2 pages.
- Le cas réel visé par le §2.4 : GitHub, où des demandes de fusion, écartées par `skipIf`, s'ajoutent entre l'analyse et
  l'application.

**Preuve [V].**
- Défaut inventé I1 : `pages` remis dans l'empreinte, le quota restant exclu. C'est la première correction naturelle du défaut 1 du
  tour 3.
  - Essais livrés : 491 verts sur 491.
  - Témoin W1 : 3 tickets sur 2 pages, puis deux demandes de fusion ajoutées après l'analyse (3 pages, mêmes 3 enregistrements
    retenus). Il est rouge : `PosError: Le fichier, les objets du projet ou la connexion ont changé depuis l'analyse`.
- Avec le code livré, W1 est vert : l'application est acceptée.
- Sortie : `…/cf1a/relecture-2/defauts/I1-pages-dans-empreinte.txt`.

**Correction attendue.**
- Ajouter le cas W1 à R-3.
- Nommer et jouer le défaut « nombre de pages dans l'empreinte ».

### 4. Mineur (essai manquant) : le budget de temps de la lecture (5 min, §2.5) et son usage par `rateDecision` ne sont pas essayés dans le moteur

**Constat [V].**
- `rest.ts:67` arrête la lecture quand le budget de temps est épuisé.
- `rest.ts:72` passe le temps restant à `rateDecision`.
- R-6 n'essaie la règle « dans le budget » que sur la fonction pure (`connectors-rate-limit.test.ts`, « attente plus longue que le
  budget restant → arrêt »).
- Aucun essai du moteur ne donne un budget court.

**Preuve [V].** Défauts inventés :

| Défaut | Essais livrés | Témoin |
|---|---|---|
| I2 : contrôle `budget.deadline` retiré de `readRest` | 491 verts | W2 rouge : avec un budget déjà épuisé, la lecture réussit (« promise resolved … instead of rejecting ») |
| I3 : `rateDecision(quota, +∞)` dans `readRest` | 491 verts | W3 rouge : `Retry-After: 5` avec 2 s restantes. La lecture attend 5 s, puis s'arrête sur un autre motif (« temps de lecture épuisé ») au lieu de « il demande d'attendre 5 s » |

Sorties : `…/cf1a/relecture-2/defauts/I2-budget-temps-ignore.txt` et `…/I3-attente-hors-budget.txt`.

**Correction attendue.**
- Ajouter W2 et W3 à R-6, ou à R-5.
- Nommer et jouer les deux défauts.

### 5. Mineur (essai manquant) : `descriptor-source.ts` n'est appelé par aucun essai ; sa comparaison de version peut disparaître sans rien casser

**Constat [V].**
- Les essais du moteur injectent leur propre `UsageContext`. Le contexte par défaut du service, `usageContextFor` et
  `availableDescriptors` (§3.2, point 7 : « même identifiant et même version »), n'est donc jamais exécuté avec un descripteur.
- `PROVIDED_DESCRIPTORS` est vide en CF1a.
- R-11 b garde la même règle **côté écran** (`source-choice.ts`), pas côté service.
- Or c'est ce fichier qui décide, dans le produit, quel descripteur la règle d'usage et la lecture emploient. Il prépare l'entrée
  activable de CF1b.

**Preuve [V].**
- Défaut inventé I4 : `d.id === ref.id` seul, à `descriptor-source.ts:34`.
  - Essais livrés : 491 verts sur 491.
  - Témoin W4 : il remplace le catalogue et les descripteurs fournis par `vi.mock`, comme R-11 d. Il est rouge : avec une entrée en
    version 1 et un descripteur en version 2, le descripteur est rendu (« expected [ { descriptor: … } ] to deeply equal [] »).
- Sortie : `…/cf1a/relecture-2/defauts/I4-version-non-comparee-service.txt`.
- Témoin : `…/cf1a/relecture-2/temoins/sonde-relecture-r2-descripteurs.test.ts`.

**Correction attendue.**
- Ajouter W4 (fichier unitaire de CF1a).
- Nommer et jouer le défaut « version non comparée par le service ».
- CF1b pourra y ajouter l'essai déjà demandé par la relecture 1 : chaque descripteur fourni passe `parseDescriptor`.

### 6. Mineur (documentation) : l'entrée « Livraisons à intégrer » garde une phrase contredite par la reprise 1

**Constat [V, lecture].** La fiche, l. 4143-4144 (point (3) des « Défauts du tour 3 corrigés »), dit : « R-3 b unitaire sur
`canonicalSource` (rouge avec « forme canonique réduite à l'identifiant », le cas de service **restant vert avec ce défaut**, comme
annoncé) ». Or :
- la reprise 1 a rendu ce cas de service rouge (paragraphe « Reprise 1 », point (1)) ;
- je l'ai constaté (N3 ci-dessous).

La coordination lirait deux affirmations contraires dans le même paragraphe. Les comptes diffèrent aussi :
- l'entrée et `reprise-1.md` disent « 64 défauts distincts » ;
- `defauts-reprise-1/resultats.jsonl` porte 65 identifiants distincts, tous rouges ;
- `reprise-1.md` dit « 114 verts » pour les six fichiers de CF1a ; j'en compte 115, trois fois (`…/cf1a/relecture-2/cf1a-six-fichiers-passage-{1,2,3}.txt`).

**Correction attendue.**
- Réécrire le point (3) au présent de la reprise : cas de service rouge avec ce défaut, dans `canonicalSource` comme par le service.
- Corriger les deux comptes.

### 7. Mineur (code et documentation) : une cellule coupée à 10 000 caractères n'est jamais signalée, contrairement au commentaire de `SOURCE_CELL_MAX`

**Constat [V, lecture].**
- `descriptor.ts:24-25` dit : « au-delà, la valeur est coupée et la coupure signalée ».
- `recordsOfPage` compte bien les coupures (`cut`), mais `readRest` ne lit jamais `page.cut` (aucune occurrence dans `rest.ts`).
- La coupure est donc silencieuse. Une colonne reliée qui ne change qu'au-delà du 9 999e caractère ne change pas non plus la forme
  canonique [P].
- La fiche ne demande que des « cellules bornées » : c'est un écart au commentaire, pas à la fiche.

**Correction attendue.** Deux voies :
- signaler la coupure (avertissement de l'analyse, compte par lecture), avec un essai ;
- ou corriger le commentaire et écrire la limite dans la fiche (§2.3, « Bornes mémoire »).

### 8. Information (non exécutée) : le doublon compare l'objet `source` rangé, pas la ressource lue

[P, lecture de `service.ts:776`] La comparaison `jsonEqual(other.source, remote.source)` inclut `version` et la forme exacte de
`filters`. Exemple : `filters: { labels: '' }`, que le formulaire laisse quand on vide un filtre (`RestSourceForm.tsx:21`), et
l'absence de `filters` lisent la même ressource, mais ne sont pas des doublons. Il en va de même pour deux versions rangées
différentes.

Sans effet en CF1a. À trancher avec CF1b : comparer les valeurs effectives (filtres non vides), sans la version.

---

## Corrections du tour 3, point par point (consigne de la tranche)

| Point | État | Preuve rejouée par moi |
|---|---|---|
| (1) Majeur : quota (et pages) hors de l'empreinte, cas R-3 rouge avec « quota dans l'empreinte » | fait | N1 rouge : `CONFLICT` sur « quota restant qui baisse », seul rouge (1 sur 48). Les pages, elles, ne sont pas essayées : défaut 3 |
| (2) R-5 a rouge avec son défaut malgré `planSheetSync` | fait : la borne de la lecture agit après la page 6, avant celle du plan | N2 rouge : les motifs de `planSheetSync` (« Le fichier contient 10 000 lignes… », « Le fichier réécrit compterait… ») remplacent celui de la lecture. N2b (variante nommée, non rejouée par la reprise 1) rouge : 10 requêtes au lieu de 6 |
| (3) R-3, second cas, capable d'échouer avec « forme canonique réduite à l'identifiant » | fait | N3 : 2 rouges, R-3 b unitaire et le cas de service de l'empreinte publiée (« colonne reliée « Titre » changée: expected 'f778b45a…' not to be 'f778b45a…' »). N3b (`linked: []`) rouge. N3c (lecture réutilisée) rouge sur le cas `CONFLICT` |
| (4) R-8 secret et garde de `run` | fait | N4 rouge (« not to contain 'jeton-essai-4242' »). Variante N4b, le jeton seul dans le seul motif du test : rouge. N5 rouge : `reasons` = [périmètre changé, première synchronisation] au lieu de [`SOURCE_MANUAL`] |
| (5) R-5 b : appels observés = requêtes reçues | fait | N6 rouge : « appels observés = requêtes reçues: expected +0 to be 11 » |
| (6) « Terminé » : chaque défaut nommé de chaque essai joué | fait | 65 identifiants dans `…/cf1a/defauts-reprise-1/resultats.jsonl`, tous `rouge: true`, `manquants` vide (relu par script). J'ai confronté la table du §3.2 ligne par ligne : chaque défaut nommé y a sa sortie. Le seul joué par la seule relecture 1 (N2b) est rejoué ici, rouge |

## Défauts nommés rejoués par moi (13, et 2 variantes)

Ils sont joués dans une copie, `git worktree add` de `HEAD` sous `…/cf1a/sonde-r2`, retirée ensuite. Le script est
`…/cf1a/relecture-2/scripts/sonder.py`.

Pour chaque défaut :
- remplacement exact, une seule occurrence exigée ;
- contrôle de types (`tsc -p tsconfig.node.json`) : code 0 pour chacun ;
- fichier d'essai entier ;
- rétablissement, puis `git diff --quiet HEAD` : vrai après chacun.

| Défaut | Essai | Résultat |
|---|---|---|
| N1 quota dans l'empreinte | R-3 | rouge (1 sur 48) |
| N2 borne de 5 000 non appliquée dans la lecture | R-5 a | rouge (motif de `planSheetSync`) |
| N2b borne contrôlée seulement après la dernière page (variante nommée) | R-5 a | rouge (10 requêtes) |
| N3 forme canonique réduite à l'identifiant (`canonicalSource`) | R-3 b et R-3 (service) | rouge (2) |
| N3b colonnes reliées non transmises (`linked: []`) | R-3 (service) | rouge |
| N3c lecture de l'analyse réutilisée à l'application | R-3 (`CONFLICT`) | rouge (10 rouges dans le fichier) |
| N4 `authorization: Bearer <jeton>` dans le motif d'un 401 | R-8 | rouge |
| N4b variante : jeton seul dans le motif du test | R-8 | rouge |
| N5 garde `SOURCE_MANUAL` absente de `run` | R-8 | rouge |
| N6 lecture par `exchangeTyped` | R-5 b | rouge (+0 contre 11) |
| N7 corps des pages gardés | R-5 b (pic) | rouge : pics de 14,96, 14,05 et 15,02 Mio, seuil 6 Mio |
| N8 page écartée par `skipIf` lue comme vide | R-4 a (moteur) | rouge |
| N9 plusieurs attentes par lecture | R-6 | rouge |

Sorties : `…/cf1a/relecture-2/defauts/N*.txt`, `…/cf1a/relecture-2/defauts/resultats.jsonl` et
`…/cf1a/relecture-2/defauts-journal.txt`.

## Défauts inventés (non nommés) : six, tous passent les essais livrés

| Défaut | Essais livrés : 40 fichiers des connecteurs et des fuites d'accès | Témoin de la sonde (vert sur le code livré) |
|---|---|---|
| I1 pages dans l'empreinte | 491 verts | W1 rouge (défaut 3) |
| I2 budget de temps ignoré | 491 verts | W2 rouge (défaut 4) |
| I3 `rateDecision` sans le temps restant | 491 verts | W3 rouge (défaut 4) |
| I4 version non comparée par `availableDescriptors` | 491 verts | W4 rouge (défaut 5) |
| I5 clé d'une source non contrôlée | 491 verts | W5 rouge (défaut 2) |
| I6 colonne hors du descripteur acceptée | 491 verts | W6 rouge (défaut 2) |

Témoins :
- sur le code livré : 6 verts sur 6 (`…/cf1a/relecture-2/temoins-code-livre-1.txt`) ;
- sources : `…/cf1a/relecture-2/temoins/` ;
- journal : `…/cf1a/relecture-2/defauts-journal-inventes.txt`.

**Premier passage invalide.** La partie « essais livrés » du premier passage des défauts inventés ne valait rien : les motifs de
fichiers n'étaient pas développés (« No test files found »). Elle est gardée sous `…/cf1a/relecture-2/defauts/passage-1-livres-invalide/`
et n'est pas comptée. J'ai corrigé le script, puis rejoué les six défauts. La première forme de I5 (`false && …`) ne passait pas le
contrôle de types ; elle est remplacée par une forme qui le passe.

Essais incapables d'échouer : **aucun trouvé**. Les six défauts inventés touchent des comportements sans essai. Aucun ne rend vide
un essai existant.

## Sécurité [V, lecture et essais rejoués]

- **Requêtes `GET` seulement.**
  - `readRest` et `probeRest` n'appellent que `exchange(…, 'GET', …)`.
  - Pour une source, `applyRemote` rend la main avant `remotePut` et exige un passage à blanc sans contenu (sinon `INTERNAL`).
  - `applyCore` refuserait encore tout contenu à écrire sans `expectContent` (`CONFLICT`).
  - R-1 et R-8 exigent `GET` seulement, R-9 b aucune requête pour une forme refusée ; ils sont rejoués verts.
- **Adresses.**
  - Toute adresse autre que `remote.url` passe par `allowedUrl` avant l'envoi : même origine (schéma compris), aucun identifiant dans
    l'adresse, chemin sous la racine terminée par « / ».
  - Les redirections ne sont jamais suivies.
  - R-4 b et R-7 d sont rejoués verts, et leurs défauts nommés étaient rouges chez la session et chez la relecture 1.
- **Secret.**
  - Les motifs de `statusProblem` et de `jsonOf` ne reprennent ni corps ni en-tête.
  - Le service masque les erreurs de lecture, de test et de trace (`scrub`).
  - N4 et N4b sont rouges.
- **Règle d'usage.**
  - `testRemote`, `setPolicy`, `analyseAny`, `run` et `applyAny` appellent `assertUsable` avant toute lecture.
  - La règle et la lecture lisent le même `this.usage`.
  - Dans le produit, `ConnectorService` est construit sans contexte (`connectors/index.ts:18`), donc avec `usageContextFor(session)`.
- **Aucune entrée activable hors essais.**
  - `PROVIDED_DESCRIPTORS = []`.
  - Aucune entrée du catalogue ne porte de `descriptor`.
  - `carddav`, `git`, `ldap` et `feed` ont `implemented: false`.
  - Le choix « Depuis un outil » est absent de l'application assemblée (e2e R-12 vert).
  - `git diff --stat 4cd5738a…HEAD` est vide pour `src/core/contracts`, `src/core/access`, le catalogue, `docs/CONTRACTS.md`,
    `docs/STATUS.md`, `docs/DECISIONS.md`, `docs/chantiers`, `package.json` et toute migration.

## Vérifications exécutées

Les commandes tournent avec `TMPDIR=…/cf1a/tmp`, sauf l'e2e.

| Commande | Résultat | Sortie |
|---|---|---|
| `npm run typecheck` (wt-cf1a) | code 0 | `…/cf1a/relecture-2/typecheck.txt` |
| `npm run lint:boundaries` (wt-cf1a) | « conformes », code 0 | `…/cf1a/relecture-2/boundaries.txt` |
| `npm run lint:overlaps` (wt-cf1a) | « aucun chevauchement trouvé », code 0 | `…/cf1a/relecture-2/overlaps.txt` |
| `npx vitest run tests/integration/connectors-*.test.ts tests/unit/connectors-*.test.ts tests/unit-web/connectors-*.test.ts tests/integration/acces-fuites-*.test.ts` (sonde) | 40 fichiers, 491 verts, code 0 | `…/cf1a/relecture-2/rejeu-connecteurs-acces.txt` |
| Les six fichiers de CF1a, trois fois (stabilité du pic et des délais) | 115 verts sur 115, trois fois | `…/cf1a/relecture-2/cf1a-six-fichiers-passage-{1,2,3}.txt` |
| `node scripts/build.mjs` (sonde) | code 0 | `…/cf1a/relecture-2/e2e-build.txt` |
| `node scripts/run-e2e.mjs` sur `connectors-sources`, `connectors`, `connectors-webdav` et `providers` | **6 sur 6 verts**, code 0 | `…/cf1a/relecture-2/e2e.txt` |

Pour l'e2e :
- `TMPDIR=/tmp/cf1ar2`, retiré ensuite. Le `TMPDIR` long imposé fait échouer Chromium (« Socket path too long »), comme l'ont constaté
  la construction et la relecture 1.
- `ELECTRON_OVERRIDE_DIST_PATH=…/cf1a/electron-dist`.
- Vérification d'Electron 44.7.0 (`…/cf1a/relecture-2/electron-somme.txt`) :
  - SHA-256 de l'archive : `3ae7d5bd…555a`, identique à `node_modules/electron/checksums.json` ;
  - binaire désarchivé : `10a14d05…6564`, identique à celui de l'archive ;
  - 72 fichiers dans l'archive comme dans le dossier.

## Nettoyage

- La sonde `…/cf1a/sonde-r2` est retirée, `git worktree prune` passé. Son `node_modules` était un dossier de liens. Le cache de
  Vitest (`.vite`) a été écrit dans la sonde, puis supprimé.
- `git worktree list` ne montre plus que le dépôt principal et `wt-cf1a`.
- `wt-cf1a` est propre, à `ec55d083`. Je n'y ai fait aucune modification ni aucun commit.
- `/home/user/project-os-desktop` : `git status` est vide et la date de `node_modules/.vite` est inchangée (12:28:16). Seule la
  métadonnée de l'arbre de sonde a été ajoutée puis retirée, comme la consigne le prévoit.

## Points que je n'ai pas vérifiés [O]

- `npm run verify` (suite e2e entière) et `npm run check` complet : je ne les ai pas rejoués. La construction et la reprise ont joué
  `npm run check` : 8 rouges d'environnement, identiques à la base. Le critère « Terminé » exige `npm run verify` sur l'assemblage :
  la livraison ne l'annonce pas.
- Les autres défauts nommés (52 sur 65) : j'ai relu leurs sorties et leurs remplacements (`scripts/defauts.py`), sans les rejouer.
- Conséquences du défaut 2 à l'analyse (clé « Adresse » ou colonne inconnue après création) : [P], non exécutées.
- Passage du §2.18 et du §3.2 en [V] dans la fiche : il revient à la session, après traitement ou acceptation des mineurs ci-dessus.
~~~~

## Annexe — Relecture adverse 3 de la construction CF1a (2026-10-20), texte reçu

*Texte reçu tel quel, dans un bloc délimité (relecture du 2026-10-20 sur la reprise 2, `cf1a-build` à `a46a5b12` ; source : `…/pause-2026-10-20/rapports-agents/relecture-3.md`, identique à `…/scratchpad/cf1a/relecture-3.md`). Les numéros de ligne de la fiche qu'il cite sont ceux de la fiche relue à ce
moment-là. Réponses au §8.12.*

~~~~text
Verdict : refusée

# Relecture adverse 3 de la construction CF1a (reprise 2 : code, essais, sécurité), 2026-10-20

**Objet.** Branche locale `cf1a-build` à `a46a5b12`, dans l'arbre `…/scratchpad/wt-cf1a`. La reprise 2 ajoute deux commits à
`ec55d083`, approuvé par la relecture 2 :
- `3778c2ea` : code et essais ;
- `a46a5b12` : fiche.

**Ce que j'ai relu.**
- `git diff ec55d083 a46a5b12` en entier : 9 fichiers.
- `relecture-2.md`, `reprise-2.md`, `scripts/defauts-reprise-2.py` et `defauts-reprise-2/bilan.txt`.
- Les sorties de la session qui portent la trace de R-5 b, dont `defauts-reprise-2/anciens/R7c-connexion-maybe.txt`, et les fichiers
  de calibrage du pic (`calibrage-pic*.txt`, `pic-code-corrige.txt`).
- Dans la fiche : §2.3 (« Bornes mémoire »), §2.5, §3.2 (points 1, 3, 6, 7 et 9, lignes R-1, R-3, R-4 a, R-5 c, R-6 et R-11 b),
  « Terminé », et l'entrée « Livraisons à intégrer ».
- `tests/helpers/profil-essais.mts`, `echelle-delais.mts` et `.github/workflows/recette-windows.yml` (profil lent, recette Windows).

**Où sont les sorties.** Dans la suite, `…/cf1a/` désigne
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/`. Mes sorties sont sous
`…/cf1a/relecture-3/`.

**Motif du refus.** Un défaut majeur reste : l'essai R-5 b (pic mémoire) **échoue sans défaut**.
- Je l'ai vu rouge sur le code livré, sans aucun défaut injecté, sous la charge des 41 fichiers des connecteurs (défaut 1).
- Il est aussi rouge dans deux passages où le défaut injecté ne touche pas la mémoire, dont un passage de la session elle-même,
  passé inaperçu.
- Il n'est pas introduit par la reprise 2 : il date de la reprise 1, et la relecture 2 ne l'a pas vu.
- Mais il rend `npm run verify` rouge par intermittence. Or le critère « Terminé » exige ce verify vert sur l'assemblage.

**Ce qui est acquis.**
- Les sept mineurs de la relecture 2 sont corrigés.
- Chaque essai ajouté échoue avec le défaut visé : I1 à I6, la sonde S1 et le défaut 7 sont tous rejoués rouges par moi, pour la bonne
  raison.
- Aucune régression de sécurité.
- Aucun essai incapable d'échouer.

**Les autres défauts sont mineurs :**
- défaut 2 : un défaut nouveau, introduit par la reprise 2. L'avertissement de coupure entre dans l'empreinte d'application, si
  bien qu'une colonne **non reliée** fait refuser l'application ;
- défaut 3 : la fragilité de R-6 « épuisé entre deux pages ». Je propose une correction déterministe, vérifiée ;
- défaut 4 : le compte des coupures n'est essayé qu'à 1.

Statut des affirmations : [V] = vérifié par exécution ou par lecture du code cité ; [P] = déduit, non exécuté ; [O] = ouvert.

---

## Les sept mineurs de la relecture 2 : corrections et essais

Rejeu dans la copie `…/cf1a/sonde-r3`, faite par `git worktree add` de `a46a5b12`, puis retirée.

Pour chaque passage :
- remplacement exact, une seule occurrence exigée ;
- contrôle de types (`tsc -p tsconfig.node.json`) : code 0 pour chacun ;
- fichier d'essai entier ;
- rétablissement, puis `git diff --quiet HEAD` : vrai après chacun.

Le script est `…/cf1a/relecture-3/scripts/sonder3.py`. Les sorties sont sous `…/cf1a/relecture-3/defauts/` (`<id>.txt` et
`resultats.jsonl`) ; le journal est `…/cf1a/relecture-3/defauts-journal.txt`.

| Mineur (relecture 2) | Correction : juste ? | Défaut rejoué contre les essais livrés | Résultat [V] |
|---|---|---|---|
| 1. `offset-total`, total `null`, `""`, `false` ou `[]` lu comme 0 | Oui. `totalOf` n'accepte qu'un nombre fini ≥ 0 ou une chaîne de chiffres ; tout le reste rend le motif (`paging.ts:62-66, 90-91`) | **Sonde S1** : la forme exacte d'`ec55d083` (`Number(...)` et `Number.isFinite`) | **rouge**, 6 cas : `null`, `""`, `false`, `[]`, `-1`, `"1e3"`. Message : « expected { kind: 'end' } to deeply equal { kind: 'problem', … } ». Les 4 exigés y sont |
| 2. Clé d'une source et colonnes hors du descripteur sans essai | Oui (le code n'a pas changé, l'essai est ajouté à R-1, en création comme en modification) | **I5** (clé non contrôlée) | **rouge** : « création, clé « Adresse » : expected undefined to be 'VALIDATION' » |
| | | **I6** (colonne hors du descripteur) | **rouge** : « création, colonne « Inconnue » : expected undefined to be 'VALIDATION' » |
| 3. `source.pages` hors de l'empreinte, sans essai | Oui (cas W1 repris dans R-3) | **I1** (pages dans l'empreinte) | **rouge** : `PosError … ont changé depuis l'analyse` (l. 296) |
| 4. Budget de temps et `rateDecision` | Oui (deux cas dans R-6) | **I2** (contrôle de `budget.deadline` retiré) | **rouge** : « promise resolved … instead of rejecting » (l. 489) |
| | | **I3** (`rateDecision(quota, +∞)`) | **rouge** sur « attente demandée au-delà… » : attente de 5 s, puis l'autre motif (l. 501). Voir le défaut 1 : R-5 b est aussi rouge dans ce passage, sans lien avec I3 |
| 5. `descriptor-source.ts` sans essai | Oui (nouveau fichier `connectors-descriptor-source.test.ts`, `vi.mock` du catalogue et des descripteurs fournis) | **I4** (identifiant seul) | **rouge** : « expected [ { descriptor: … } ] to deeply equal [] » (l. 58) |
| 6. Documentation | Oui. Le point (3) est réécrit (cas de service rouge depuis la reprise 1) ; les comptes sont corrigés (65 défauts, 115 essais) | lecture | [V, lecture] |
| 7. Cellule coupée jamais signalée | La coupure est bien comptée et signalée, mais l'avertissement entre dans l'empreinte : voir le défaut 2 | **D7** (forme d'`ec55d083` : ni comptée ni signalée) | **rouge** : « expected +0 to be 1 » (l. 449) |

**Témoins de la relecture 2 sur le code livré [V].** W1 à W6 et S1 sont verts : 12 cas sur 12.

**Sortie** : `…/cf1a/relecture-3/temoins-code-livre.txt`. Le même fichier porte aussi mes témoins W7 (rouge, défaut 2) et W8 (vert).

**Défauts inventés sur le code de la reprise 2 [V].** Six des sept sont rouges sur les essais livrés, pour la bonne raison :

| Défaut | Résultat |
|---|---|
| J2 : budget contrôlé **après** l'échange | rouge : « aucune requête : expected [ { method: 'GET' … } ] » |
| J3 : `rateDecision` reçoit le budget entier (300 s) | rouge |
| J4 : coupures de la dernière page seulement | rouge : « expected +0 to be 1 » |
| J5 : total négatif accepté | rouge |
| J6 : total booléen lu comme nombre | rouge |
| J7 : `entryOfDescriptor` lu dans le catalogue sans `availableDescriptors` | rouge : « expected 'essai-rest' to be null » |
| J1 : compte des coupures figé à 1 | **passe les 508 essais** (défaut 4) |

**Essai incapable d'échouer : aucun trouvé.** Chaque cas ajouté par la reprise 2 est rouge avec son défaut, et avec au moins une
variante que j'ai inventée.

---

## Défauts

### 1. Majeur (essai instable, préexistant depuis la reprise 1, hors du diff de la reprise 2) : R-5 b (pic) échoue sans défaut

**Constat [V].** Cas « R-5 b (pic, relecture 1, défaut 6) », `connectors-rest.test.ts:421-436` :
- 16 pages de 1 Mio ;
- pic du tas et des tampons mesuré pendant la lecture ;
- meilleure de trois mesures, sous 6 Mio exigés.

J'ai trois rouges sans défaut qui touche la mémoire :

| Passage | Défaut injecté | Pics (Mio) | Sortie |
|---|---|---|---|
| Code livré, 41 fichiers des connecteurs et des fuites d'accès, avec un autre Vitest en même temps | **aucun** | 7,95 ; 7,78 ; 8,03 → 507 sur 508 | `…/cf1a/relecture-3/stabilite/D-charge-1.txt` |
| Ma sonde I3 (seule) | `rateDecision(quota, +∞)` : chemin du quota seulement, que R-5 b n'emprunte pas | 7,94 ; 7,05 ; 8,01 | `…/cf1a/relecture-3/defauts/I3-attente-hors-budget.txt` |
| Passage de la **session**, reprise 2 | R7c (classement d'un port fermé) : sans effet sur une lecture réussie | 10,93 ; 10,03 ; 10,00 | `…/cf1a/defauts-reprise-2/anciens/R7c-connexion-maybe.txt` |

Dans la sortie de la session, ce rouge est compté comme « rouge sur le cas attendu R-7 c », ce qui est exact. Le rouge en trop de R-5 b,
lui, n'est relevé nulle part.

**Mesures [V]**, dans `…/cf1a/relecture-3/stabilite/` :

| Situation | Meilleure mesure | Mesure isolée | Sortie |
|---|---|---|---|
| Seul, 8 passages du cas | 2,07 à 2,10 Mio | jusqu'à 9,26 Mio | `F-*.txt`, `F-pic.txt` |
| Processeur saturé (12 boucles actives sur 4 cœurs), 8 passages | 5,05 à 5,11 Mio, pour un seuil de 6 | | `G-*.txt` |
| Fichier entier, 6 passages seuls | verts | | `A-*.txt` |
| Fichier entier sous charge, 3 passages | verts | jusqu'à 10,96 Mio | `D-*.txt` |

Le calibrage de la session montre déjà le bruit, code corrigé compris : des mesures isolées de 7,04, 7,99 et 8,07 Mio
(`…/cf1a/pic-code-corrige.txt`), et des tampons de 7 à 10 Mio, que la lecture compte 10 ou 30 pages (`…/cf1a/calibrage-pic-2.txt`).

Le seuil de 6 Mio est donc **dans** la bande du bruit. La meilleure de trois ne protège que si un des trois tours est calme. Sous
charge, les trois tours sont corrélés.

**Conséquences.**
- `npm run verify` (exigé par « Terminé ») et l'étape « Unit and integration tests » de la recette Windows (`recette-windows.yml:161`,
  Vitest entier) deviennent rouges par intermittence.
- Le profil lent ne majore que des délais, pas un seuil de mémoire.
- Fréquence observée : 1 passage sur 5 sous la charge des 41 fichiers ; environ 1 sur 25 seul.

C'est la situation du précédent EC-58 / MC58-COORD : une durée affirmée sur une seule mesure, rouge sous la charge du verify. La
coordination y avait retenu : même remède **dès que l'un d'eux échoue**. Celui-ci a échoué trois fois.

**Pourquoi préexistant [P].**
- Le cas et le chemin mesuré sont inchangés depuis `ec55d083`. Seul `cut += page.cut` s'y ajoute, un entier.
- Le bruit est celui que la session a mesuré à la reprise 1.

Je ne l'ai pas re-mesuré sur `ec55d083`.

**Correction proposée, vérifiée [V].** Fichier : `…/cf1a/relecture-3/proposition/r5b-pic-40-pages.diff`. Sorties :
`…/cf1a/relecture-3/stabilite/P2-*.txt` et `P2-journal.txt`.

Principe :
- 40 pages au lieu de 16, budget de 5 × 10 Mio, seuil de 20 Mio ;
- le bruit des tampons ne grandit pas avec le nombre de pages (calibrage de la session) ;
- le défaut, lui, grandit d'1 Mio par page gardée.

Résultats, contrôle de types à 0 :

| Passage | Pics (Mio) | Résultat |
|---|---|---|
| Code livré, seul (2 passages) | jusqu'à 11,09 en mesure isolée | vert |
| Code livré, processeur saturé (4 passages) | meilleure de 5,12 à 5,14 ; isolée jusqu'à 8,14 | vert |
| Défaut nommé « corps gardés » | 38,15 à 41,45 | **rouge** |
| Défaut nommé « octets gardés » | 39,14 à 41,46 | **rouge** |

La marge passe de 2 fois au moins sous le seuil à 2 fois au moins au-dessus.

Variante plus forte, non jouée [P] : une observation déterministe de la libération.
- Envelopper `recordsOfPage` et l'échange, puis tenir un `WeakRef` du corps lu et des octets reçus de chaque page.
- Avant l'échange k (k ≥ 3), appeler `gc()` et exiger que les corps des pages < k - 1 soient collectés.

Il faut aussi mettre à jour le §2.3 et la ligne R-5 b du §3.2 (« 16 pages », « 6 Mio »), puis rejouer les deux défauts nommés.

### 2. Mineur (défaut nouveau, introduit par la reprise 2) : l'avertissement de coupure entre dans l'empreinte d'application ; une colonne non reliée fait refuser l'application

**Constat [V, lecture].**
- `recordsOfPage` compte les coupures de **toutes** les colonnes du descripteur, reliées ou non (`descriptor.ts:302-306`).
- L'analyse ajoute « Source : N valeur(s) … coupée(s) … » aux avertissements (`service.ts:1156-1158`).
- L'empreinte d'application hache `shown`, qui contient `warnings` (`service.ts:1361-1363`).

Conséquence : si une cellule d'une colonne **non reliée** franchit 10 000 caractères entre l'analyse et l'application, N change,
l'empreinte change, et l'application est refusée (`CONFLICT`). Cela contredit la règle de R-3 (§2.3 ; table du §3.2) : « champ non
relié changé entre analyse et application → application acceptée ».

C'est une régression par rapport à `ec55d083`, où la coupure était muette et hors de l'empreinte. L'avertissement, lui, est sans objet
pour une colonne non reliée : « une modification au-delà de cette longueur n'est pas vue » vaut pour toute modification d'une colonne
non reliée, coupée ou non. L'essai R-5 c lui-même se sert d'une colonne non reliée (« Étiquettes »).

**Preuve [V].** Témoin W7 : `…/cf1a/relecture-3/temoins/sonde-relecture-r3.test.ts`.
- Scénario : 3 tickets ; « Étiquettes » à 9 000 caractères ; analyse sans avertissement ; puis 12 000 caractères ; application avec
  l'empreinte de l'analyse.
- Sur `a46a5b12` : **rouge**. `PosError: Le fichier, les objets du projet ou la connexion ont changé depuis l'analyse`
  (`…/cf1a/relecture-3/temoins-code-livre.txt`).
- Contrôle, avertissement retiré (forme d'`ec55d083`) : W7 **vert**. Le seul rouge du fichier est alors W8, qui attend cet
  avertissement : c'est voulu (`…/cf1a/relecture-3/defauts/W7-controle-avertissement-retire.txt`).
- Correctif candidat, avertissement « Source : » filtré de `shown.warnings` dans l'empreinte : W7 et les 53 cas de
  `connectors-rest.test.ts` verts (`…/cf1a/relecture-3/defauts/W7-correctif-empreinte.txt`).

**Gravité.** Mineur : le refus va dans le sens sûr (rien n'est écrit, il suffit de relancer l'analyse), et le cas est rare. Mais c'est
un écart à une règle écrite et essayée, introduit par la correction elle-même.

**Correction attendue.**
- Voie préférée : ne compter que les coupures de l'identifiant et des colonnes reliées (`ctx.linked`). Le compte ne change alors que
  si la forme canonique change, et l'avertissement ne parle que de ce qui est synchronisé. R-5 c doit alors couper une colonne reliée.
- Voie minimale : garder l'avertissement hors de l'empreinte.
- Dans les deux cas : ajouter W7 à R-3, puis nommer et jouer le défaut « avertissement de coupure dans l'empreinte ».

### 3. Mineur (essai fragile) : R-6 « épuisé entre deux pages » dépend de l'horloge réelle ; une correction déterministe est proposée et vérifiée

**Constat [V, lecture].** Le cas (`connectors-rest.test.ts:492-494`) exige que la page 1 revienne avant 450 ms. Le serveur attend
300 ms (`rest-server.ts:83`) : il reste **150 ms** pour l'échange, le serveur, l'analyse du JSON et la boucle d'événements. Le serveur
tourne dans le même processus que la lecture.

Le défaut est d'un seul côté :
- une page 1 lente donne `['1']` au lieu de `['1', '2']`, d'où un faux rouge ;
- une page trop rapide est impossible (600 ms > 450 ms).

Le profil lent de la recette Windows majore les délais d'essai, mais **aucune** marge d'assertion (`profil-essais.mts` : « seul le
plafond de temps grandit, aucune assertion ne change »).

**Mesures [V].** Témoin `…/cf1a/relecture-3/temoins/sonde-relecture-r3-marge.test.ts` : même scénario, durée réelle de chaque page,
et cas livré rejoué tel quel.

| Situation | Dépassement au-delà de 300 ms (médiane, max) | Cas livré |
|---|---|---|
| Seul | 3 ms, 27 ms | 20 conformes sur 20 |
| Avec les 41 fichiers en même temps | 2 ms, 35 ms | 40 sur 40 |
| Processeur saturé (12 boucles actives sur 4 cœurs) | 4 ms, 84 ms | 20 sur 20 |

Sorties : `…/cf1a/relecture-3/stabilite/B2.txt`, `C2.txt` et `E.txt`.

Je n'ai pas vu d'échec sous Linux. Mais la marge descend à 1,8 fois le pire observé, sans facteur pour le poste lent.

**Correction proposée, vérifiée [V].** Fichier : `…/cf1a/relecture-3/proposition/r6-horloge.diff`.
- L'enveloppe de l'échange, déjà posée par le fichier pour R-5 b, appelle `seen.afterExchange?.()`.
- Le cas remplace `Date.now` par une horloge d'essai (`vi.spyOn(Date, 'now')`), avancée de 300 ms par échange. Le budget est de
  450 ms, sans `delayMs` et sans délai réel.
- `exchange` lit `Date.now` pour son propre délai : il reste entier, car l'horloge est figée pendant l'échange.

Résultats :

| Passage | Résultat |
|---|---|
| Code livré | **vert**, 53 sur 53 ; le cas dure environ 100 ms au lieu d'environ 700 ms |
| Avec I2 | **rouge** (« promise resolved ») |
| Avec la variante de la reprise 2, « budget contrôlé seulement avant la première page » | **rouge** |
| Avec J2 | **rouge** (« aucune requête ») |

Sorties : `…/cf1a/relecture-3/defauts/P1-r6-horloge-*.txt`.

Autre constat [V, lecture] : le cas « `Retry-After: 5`, 2 s restantes » affirme une durée inférieure à 1 500 ms. Cette marge est
large, et l'affirmation est redondante : avec I3 ou J3, le motif diffère déjà. C'est une information, sans correction demandée.

### 4. Mineur (essai partiel) : le compte des coupures n'est essayé qu'à 1

**Constat [V].** R-5 c n'a qu'une cellule coupée.
- Défaut inventé J1, avertissement figé à « 1 valeur(s) » : les 41 fichiers des connecteurs et des fuites d'accès passent, **508 sur
  508** (`…/cf1a/relecture-3/defauts/J1-compte-coupures-fige.txt`).
- Témoin W8, deux cellules coupées, sur deux pages : rouge avec J1, vert sur le code livré.

**Correction attendue.** Au moins deux coupures dans R-5 c, sur deux pages, et « 2 valeur(s) » exigé. On peut la faire avec la
correction du défaut 2.

### 5. Information : documentation de la livraison

- La fiche (« Livraisons à intégrer », Limites) ne dit rien de la marge de R-6 : seul `reprise-2.md` la signale. Elle ne dit rien non
  plus de l'instabilité de R-5 b.
- Les « 132 verts, trois passages » sont exacts. Ils ne disent rien de la stabilité sous charge (défaut 1).
- À reprendre avec les défauts 1 et 3.

L'information 8 de la relecture 2 (doublon comparé sur l'objet `source` rangé) est bien inscrite aux limites, et renvoyée à CF1b.

---

## Sécurité [V, lecture et essais]

- **Requêtes `GET` seulement.**
  - Le diff ne touche aucun appel d'échange.
  - `readRest` et `probeRest` n'appellent que `exchange(…, 'GET', …)`.
  - R-1 et R-8 (« `GET` seulement ») sont verts dans tous mes passages du code livré.
- **Adresses.**
  - `allowedUrl`, la pagination et les redirections ne sont pas touchés.
  - `totalOf` ne change que la lecture du total, pas l'adresse suivante.
- **Secret.**
  - Le nouvel avertissement ne porte qu'un compte et la constante 10 000.
  - `statusProblem`, `jsonOf` et `scrub` sont inchangés.
- **Règle d'usage.** `assertUsable` et `usageContextFor` sont inchangés. Le nouvel essai l'exécute pour la première fois avec un
  descripteur, et J7 montre qu'il voit un contournement par le catalogue.
- **Aucune entrée activable hors essais.**
  - `PROVIDED_DESCRIPTORS = []`.
  - Aucune entrée de `catalog.ts` ne porte de `descriptor`.
  - Le `vi.mock` du catalogue reste dans son fichier d'essai (`pool: 'forks'`).
  - `git diff --stat 4cd5738a a46a5b12` est vide pour `src/core/contracts`, `src/core/access`, `src/core/connectors/catalog.ts`,
    `src/backend/db`, `docs/CONTRACTS.md`, `docs/STATUS.md`, `docs/DECISIONS.md`, `docs/chantiers` et `package.json`.
- **Zone.**
  - Les fichiers modifiés sont ceux de la ligne 1 du §3.5, et un essai `connectors-*` nouveau.
  - `lint:overlaps` : aucun chevauchement.

## Vérifications exécutées

Elles tournent dans la copie `…/cf1a/sonde-r3`, avec `TMPDIR=…/cf1a/tmp`.

| Commande | Résultat | Sortie |
|---|---|---|
| `npm run typecheck` | code 0 | `…/cf1a/relecture-3/typecheck.txt` |
| `npm run lint:boundaries` | « conformes », code 0 | `…/cf1a/relecture-3/boundaries.txt` |
| `npm run lint:overlaps` | « aucun chevauchement trouvé », code 0 | `…/cf1a/relecture-3/overlaps.txt` |
| Les sept fichiers de CF1a (`--reporter=verbose`) | 132 verts sur 132 | `…/cf1a/relecture-3/cf1a-sept-fichiers-passage-1.txt` |
| 41 fichiers des connecteurs et des fuites d'accès, 5 passages sous charge | 4 fois 508 sur 508 ; **1 fois 507 sur 508** (R-5 b) | `…/cf1a/relecture-3/stabilite/C-charge.txt`, `C2-charge.txt`, `D-charge-{1,2,3}.txt` |
| `connectors-rest.test.ts` : 6 passages seuls, puis 3 sous charge | 9 fois 53 sur 53 | `…/cf1a/relecture-3/stabilite/A-*.txt`, `D-*.txt` |
| 21 passages de défauts, contrôles et propositions | voir plus haut | `…/cf1a/relecture-3/defauts/` |

Les scripts sont `…/cf1a/relecture-3/scripts/sonder3.py`, `stabilite.sh` et `pic-proposition.py`. Le journal de stabilité est
`…/cf1a/relecture-3/stabilite-journal.txt`.

## Nettoyage

- La copie `…/cf1a/sonde-r3` est retirée :
  - son `node_modules` était un dossier de liens vers `/home/user/project-os-desktop/node_modules` ; les liens et son cache `.vite` ont
    été supprimés avant le retrait ;
  - `git worktree remove --force`, puis `git worktree prune`.
- `git worktree list` ne montre plus que le dépôt principal et `wt-cf1a`.
- `wt-cf1a` est propre, à `a46a5b12`. Je n'y ai fait aucune modification ni aucun commit.
- `/home/user/project-os-desktop` : `git status` est vide, et la date de `node_modules/.vite` est inchangée (12:28:16).
- Les boucles actives des mesures sont arrêtées : aucun processus restant.

## Points que je n'ai pas vérifiés [O]

- `npm run verify` et `npm run check` complets : non rejoués. Le défaut 1 laisse prévoir un rouge intermittent sur R-5 b.
- Les e2e : non rejoués. La reprise 2 ne touche ni l'interface ni les specs ; la session les a rejoués, 6 sur 6.
- Le comportement de R-5 b et de la marge de R-6 sous Windows : non mesuré, mesures sous Linux seulement, 4 cœurs.
- R-5 b sur `ec55d083` : non re-mesuré (préexistant [P], voir le défaut 1).
- Les 79 défauts nommés de la session : je n'en ai rejoué que ceux de la relecture 2 (I1 à I6, S1 et le défaut 7). Les autres sont
  relus dans `bilan.txt`, pas rejoués.

## Ce qu'il faut pour approuver

1. R-5 b rendu stable :
   - proposition `r5b-pic-40-pages.diff`, ou observation déterministe de la libération ;
   - les deux défauts nommés « corps gardés » et « octets gardés » rejoués rouges ;
   - plusieurs passages sous la charge des 41 fichiers, verts.
2. Défaut 2 corrigé, avec W7 dans R-3 et son défaut nommé joué.
3. Recommandé, sans en faire une condition : défaut 3 (`r6-horloge.diff`), défaut 4 et la mise à jour des limites de la livraison.
~~~~

## Annexe — Relecture adverse 4 de la construction CF1a (2026-10-23), texte reçu

*Texte reçu tel quel, dans un bloc délimité (relecture du 2026-10-23 sur la reprise 3 (`ec0ea5d3`), `cf1a-build` à `1e6f63f7` ; source : `…/scratchpad/cf1a/relecture-4.md` (bloc-notes de la session, non conservé : ce texte en est la copie gardée)). Les numéros de ligne de la fiche qu'il cite sont ceux de la fiche relue à ce
moment-là. Réponses au §8.12.*

~~~~text
Verdict : approuvée

# Relecture adverse 4 de CF1a (reprise 3 : code, essais, sécurité), 2026-10-23

**Objet.** Branche locale `cf1a-build` à `1e6f63f7`, dans l'arbre `…/scratchpad/wt-cf1a`. La reprise 3 est le commit
`ec0ea5d3`, sur `a46a5b12` (relu et refusé par la relecture 3). Depuis `ec0ea5d3`, la tête n'ajoute que des fusions de la
coordination : aucune ne touche `src/backend/modules/connectors`, `src/core/connectors` ni les essais des connecteurs. La seule
différence de code est `src/core/access/catalog.ts`, une ligne : libellé « Utilisation de l'IA » (`80250b0c`, AP).

**Le verdict en bref.**
- Il ne reste rien de bloquant ni de majeur.
- Aucun essai incapable d'échouer : chaque essai ajouté ou changé par la reprise 3 devient rouge avec son défaut.
- Aucun essai instable sous la charge réelle : cinq passages sous charge et la suite complète sont verts.
- Trois mineurs restent, à corriger pendant la livraison (étape 3 de `REPRISE.md`) :
  - M1 : l'avertissement de coupure n'est essayé qu'à une première synchronisation ;
  - M2 : R-5 b (pic) dure 2,5 fois plus longtemps et n'a plus de marge face au délai de 20 s quand le processeur est saturé
    artificiellement ;
  - M3 : la fiche et le compte rendu de la reprise 3 ne sont pas à jour.
- Un point ouvert sur REV-DR-11 : le chemin n'existe que dans les essais. Il doit être fermé avant CF1b.

**Où sont les sorties.** Dans la suite, `…/cf1a/` désigne
`/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/`. Mes sorties sont sous
`…/cf1a/relecture-4/`.

**Où j'ai travaillé.** Dans la copie `…/cf1a/sonde-r4`, créée par `git worktree add --detach` de `HEAD` (`1e6f63f7`).
- Son `node_modules` est un dossier de liens vers `/home/user/project-os-desktop/node_modules`, sans `.vite`. Le cache de
  Vitest est donc resté dans la copie.
- `TMPDIR` vaut `…/cf1a/tmp`.
- La copie est retirée à la fin (voir « Nettoyage »).

**Statut des affirmations.** [V] = vérifié par exécution ou par lecture du code cité ; [P] = déduit, non exécuté ; [O] = ouvert.

---

## 1. Ce que j'ai relu

- `git diff a46a5b12..ec0ea5d3` en entier : 6 fichiers, 122 lignes ajoutées, 44 retirées.
- L'état à `HEAD` de `sources/rest.ts`, `sources/index.ts`, `descriptor.ts` (`recordsOfPage`, `sourceTable`, `canonicalSource`),
  `remote.ts` (`allowedUrl`, `exchangeTyped`, `exchange`) et `paging.ts`.
- Dans `rate-limit.ts` et `descriptor-source.ts` : `descriptors/index.ts`.
- Dans `service.ts` : `sourceContext`, `snapshot`, `testRemote`, `analyseFull` jusqu'à l'empreinte, `applyRemote`, `applyCore`,
  `refusals`.
- Les fichiers `connectors-rest.test.ts` et `connectors-descriptor.test.ts` en entier.
- `relecture-3.md`, `REPRISE.md`, `rapports-agents/defauts-reprise-3/resultats.jsonl` et le journal `…/cf1a/stabilite-reprise-3/`.
- REV-DR-8 à REV-DR-12 de `docs/DECISIONS.md`, `docs/revue/PLAN_REPRISE_2026-10-20.md` (§c et §d), et le §2.24 de la fiche
  (l. 2797 à 2805).

**Le défaut injecté non commité** (`cf1a-defaut-injecte-non-a-appliquer.patch`) :
- je ne l'ai pas appliqué ;
- il est absent de `HEAD` : `grep -c "cfg.spreadsheet.idColumn === ''"` rend 0 dans `service.ts`, et la ligne 758 porte le contrôle
  entier [V] ;
- il est textuellement identique au défaut I5 de la relecture 3, déjà joué rouge sur R-1, « clé et colonnes ».

## 2. Corrections de la relecture 3 : vérification

| Défaut (relecture 3) | Correction de la reprise 3 | Juste ? | Preuve [V] |
|---|---|---|---|
| **1. Majeur.** R-5 b (pic) instable | 40 pages de 1 Mio, budget de 5 × 10 Mio, seuil de 20 Mio, meilleure de trois (forme `r5b-pic-40-pages.diff` de la relecture 3) | Oui pour le **seuil**. La durée est traitée en M2 | 5 passages sous charge et suite complète : verts (§4). « Corps gardés » : pics 40,03 / 39,09 / 40,09 Mio → **rouge**. « Octets gardés » : 40,03 / 39,11 / 42,05 → **rouge** |
| **2. Mineur.** Avertissement dans l'empreinte ; une colonne non reliée faisait refuser | Les deux voies à la fois. (a) `recordsOfPage(d, body, linked)` ne compte que les colonnes reliées. (b) `Analysis.cutWarning` est filtré de `shown.warnings` dans l'empreinte. W7 ajouté à R-3, plus un cas « même forme canonique, avertissement apparu » | Oui. Le filtre est exact, à la chaîne près ; il ne vaut que pour une source (`readSource`). L'empreinte garde `fileSha`, c'est-à-dire la forme canonique des colonnes reliées : une donnée reliée qui change avant la coupure est toujours refusée | W7 : rouge seulement avec les deux voies retirées (K3 : 3 rouges). « Avertissement dans l'empreinte » (filtre retiré) : **rouge**, cas « avertissement de coupure hors de l'empreinte ». « Coupures des colonnes non reliées comptées » (K1) : **rouge** (unitaire et R-5 c : « colonne non reliée coupée : expected 1 to be +0 ») |
| **3. Mineur.** R-6 dépendait de l'horloge réelle | `seen.afterExchange` dans l'enveloppe de l'échange ; `vi.spyOn(Date, 'now')` avancé de 300 ms par échange ; budget de 450 ms ; aucun délai réel ; `mockRestore` dans un `finally` | Oui (forme `r6-horloge.diff` de la relecture 3) | Le cas dure 112 à 171 ms sous charge et 119 ms dans la suite. I2 (contrôle retiré) : **rouge** (« promise resolved … instead of rejecting »). J2 (contrôle après l'échange) : **rouge** (« aucune requête : expected [ { method: 'GET' … } ] ») |
| **4. Mineur.** Compte des coupures essayé à 1 seulement | R-5 c : deux cellules reliées coupées, une par page (tickets 1 et 3, `pages` = 2), « 2 valeur(s) » exigé ; l'unitaire compte 3 | Oui | J1 (« 1 valeur(s) » figé) : **rouge**. Inventé N10 (coupures de la dernière page oubliées) : **rouge** |
| 5. Information : documentation | Non faite : la fiche décrit encore la reprise 2 | — | Voir M3 |

**Rejeu des défauts nommés** [V]. Script : `…/cf1a/relecture-4/scripts/sonder4.py`. Méthode, pour chaque défaut :
- remplacement exact, une seule occurrence exigée ;
- `tsc -p tsconfig.node.json` ;
- fichiers d'essai visés ;
- si tout est vert : les 43 fichiers des connecteurs et des fuites d'accès ;
- puis rétablissement, et `git diff --quiet HEAD` vrai après chaque passage.

Les sorties sont sous `…/cf1a/relecture-4/defauts/` (`<id>.txt` et `resultats.jsonl`) ; le journal est
`…/cf1a/relecture-4/defauts-journal.txt`. Le contrôle de types vaut 0 pour tous.

| Défaut nommé | Résultat |
|---|---|
| « corps gardés » (R5b-corps-gardes) | rouge, R-5 b (pic) |
| « octets gardés » (R5b-octets-gardes) | rouge, R-5 b (pic) |
| W7 « avertissement dans l'empreinte » | rouge, R-3 « avertissement de coupure hors de l'empreinte » |
| « coupures de colonnes non reliées » (K1) | rouge, unitaire et R-5 c |
| forme exacte de la reprise 2 (K3) | rouge, 3 cas (W7, R-3, R-5 c) |
| I2 | rouge, R-6 budget |
| J2 | rouge, R-6 budget |
| J1/W8 | rouge, R-5 c |
| « quota dans l'empreinte » | rouge, R-3 « quota restant qui baisse » |

## 3. Défauts inventés par cette relecture [V]

| Id | Défaut plausible | Résultat |
|---|---|---|
| N1 | coupures comptées par ligne, pas par cellule | rouge (unitaire : « expected 2 to be 3 ») |
| N2 | `readRest` passe toutes les colonnes du descripteur comme reliées | rouge (R-5 c) |
| **N3** | **avertissement de coupure à la première synchronisation seulement** (`if (cutWarning && first)`) | **vert sur les 55 cas, puis sur les 43 fichiers (588 sur 588)** : voir M1 |
| N4 | empreinte d'une source sans aucun avertissement (`warnings: []`) | vert sur les 43 fichiers : sans conséquence aujourd'hui (information I1) |
| N5 | colonnes comptées décalées d'un rang (`descriptorHeaders` au lieu des colonnes) | rouge (unitaire) |
| N6 | **sécurité** : adresse suivante non contrôlée si elle commence par l'adresse configurée (préfixe de texte) | rouge, 4 cas R-4 b (« /api/v4evil/x : expected { ok: true … } ») |
| N7 | **sécurité** : motif d'un refus qui reprend `www-authenticate` | rouge, R-8 « secret masqué » (« not to match /bearer\|authorization/i ») |
| N8 | `<` au lieu de `<=` : une cellule de 10 000 caractères tout juste est coupée | rouge, 3 cas, dont « 10 000 caractères tout juste » |
| N9 | budget d'octets jamais décompté | rouge, R-5 b (50 pages) |
| N10 | coupures de la dernière page non ajoutées | rouge, R-5 c |

**Témoins** [V] : `…/cf1a/relecture-4/temoins/sonde-relecture-r4.test.ts`, posé dans la copie puis retiré. Sortie sur le code livré :
`…/cf1a/relecture-4/temoins-code-livre.txt`, 3 sur 3.
- **T1** : une synchronisation appliquée sans coupure, puis une cellule reliée de 12 000 caractères. À l'analyse suivante
  (`first` faux), l'avertissement « 1 valeur(s) » doit paraître. Résultat : vert sur le code livré, **rouge avec N3**
  (`…/cf1a/relecture-4/defauts/N3-temoin-T1.txt`).
- **T2 et T3** : constats sur REV-DR-11, voir le §6.

## 4. Stabilité [V]

Script : `…/cf1a/relecture-4/scripts/stabilite.sh` ; journal : `…/cf1a/relecture-4/stabilite/journal.txt`.

Chaque passage lance deux Vitest en même temps, comme « D-charge » de la relecture 3 :
- les 43 fichiers `tests/**/connectors*.test.ts` et `tests/**/acces-fuites*.test.ts`, avec `--maxWorkers=3` ;
- `connectors-rest.test.ts`, en verbeux.

Les 43 fichiers sont les 41 de la relecture 3, plus `tests/unit/connectors.test.ts` et `tests/integration/connectors.test.ts`.

| Passage | 43 fichiers | `connectors-rest` en même temps | Pics de R-5 b (Mio) | Durée de R-5 b (pic) |
|---|---|---|---|---|
| 1 | 588 sur 588 | 55 sur 55 | 7,92 ; 5,04 ; 8,09 | 7 262 ms |
| 2 | 588 sur 588 | 55 sur 55 | 8,01 ; 2,12 ; 5,09 | 6 380 ms |
| 3 | 588 sur 588 | 55 sur 55 | 8,02 ; 8,05 ; 8,07 | 6 014 ms |
| 4 | 588 sur 588 | 55 sur 55 | 7,92 ; 8,08 ; 5,08 | 7 198 ms |
| 5 | 588 sur 588 | 55 sur 55 | 7,97 ; 8,02 ; 8,08 | 6 646 ms |

Sur ces cinq passages :
- la meilleure mesure vaut au plus 8,02 Mio, pour un seuil de 20 ; la mesure isolée la plus haute vaut 8,09 Mio ;
- les deux défauts nommés montent de 39 à 42 Mio ;
- la marge est donc d'au moins 2 fois de part et d'autre du seuil.

**Suite Vitest complète**, lancée une fois dans la copie (`npx vitest run`) :
- 5 618 réussis, 8 échecs, 5 échecs attendus, 141 ignorés, sur 525 fichiers ;
- les 8 échecs sont **les mêmes 8** que ceux de l'environnement relevés à la base `4cd5738a` (`…/cf1a/echecs-env-a-la-base.txt`) :
  lecteur OneNote facultatif absent (`documents-one` 4, `formats-pieces` 2), Chromium (1), `formats-matrix` (1) ;
- aucun échec ne touche aux connecteurs ;
- R-5 b (pic) : vert en 5 383 ms ; R-5 b (50 pages) : 889 ms ; R-6 budget : 119 ms.

Sorties : `…/cf1a/relecture-4/suite-complete.txt` et `suite-complete.json`.

**Processeur saturé artificiellement** (`…/cf1a/relecture-4/stabilite/sature-journal.txt`) : voir M2.

## 5. Défauts restants

### M1. Mineur (essai partiel) : l'avertissement de coupure n'est essayé qu'à une première synchronisation

**Constat [V].** Tous les cas qui exigent l'avertissement analysent une connexion jamais appliquée, donc `first` est vrai :
- R-5 c, analyses `exact`, `unlinked` et `a` ;
- R-3, analyse `b` du cas « hors de l'empreinte ».

Le défaut N3 (`if (cutWarning && first) warnings.push(cutWarning)`) est donc invisible : 588 sur 588. Une source déjà
synchronisée couperait alors en silence à chaque analyse suivante, et c'est ce que le défaut 7 de la relecture 2 interdisait.

**Correction attendue.** Ajouter T1 à R-5 c ou à R-3 : appliquer une première synchronisation, faire passer une cellule reliée
au-delà de 10 000 caractères, puis exiger « 1 valeur(s) » à l'analyse suivante. Nommer et jouer le défaut N3, qui devient rouge
avec T1 (preuve ci-dessus).

### M2. Mineur (marge de durée) : R-5 b (pic) n'a plus de marge sous saturation artificielle

**Constat [V].** Passer de 16 à 40 pages multiplie la durée du cas par environ 2,5 : de 3,5 s dans les passages de la reprise 3 à
6 à 7,3 s dans les miens sous charge, et 5,4 s dans la suite complète. Le délai d'essai est de 20 s (`DELAIS.test`, profil normal).

| Charge | Durée du cas | Résultat | Sortie |
|---|---|---|---|
| 8 boucles `node -e 'for(;;){}'` sur 4 cœurs | 17 353 ; 19 000 ; 19 605 ms | vert, mais à moins de 3 s du délai | `sature-node8-*.txt` |
| 12 boucles `node` | 3 passages sur 3 | rouge : « Test timed out in 20000ms » | `sature-node12-*.txt` |
| 12 boucles `bash` | 4 passages sur 4 | rouge, même délai | `sature-*.txt` |

Dans ces rouges, le seuil de mémoire n'est jamais en cause : c'est le délai d'essai. Les sorties sont sous
`…/cf1a/relecture-4/stabilite/`.

La relecture 3 avait vu ce même cas vert sous 12 boucles `node`, en 15,8 s : la marge annoncée était déjà faible et, sur cette
machine, elle a disparu.

**Pourquoi mineur, et non « instable ».**
- Sous toutes les charges réelles mesurées, le cas est vert : 5 passages sur 5, plus la suite complète, avec au moins 2,7 fois de
  marge sur le délai.
- Les rouges ne viennent qu'avec 2 à 3 fois plus de processus actifs que de cœurs.
- La recette Windows multiplie le délai par 6 (`ECHELLE_LENT`).

Le risque reste un `npm run verify` rouge sur un poste local très chargé [P].

**Correction proposée, vérifiée [V].** Fichier : `…/cf1a/relecture-4/proposition/r5b-arret-premiere-mesure.diff`.
- Principe : s'arrêter à la première mesure sous le seuil (`if (peak < 20 * MIB) break;`).
- L'assertion est la même, puisque « la meilleure de trois sous le seuil » équivaut à « l'une des trois sous le seuil ».
- Sur le code sain, le cas ne fait alors qu'une lecture ; un défaut est toujours mesuré trois fois.

| Passage | Durée | Pics (Mio) | Résultat |
|---|---|---|---|
| Seul | 1 826 ; 2 099 ms | — | vert |
| 12 boucles `node` | 11 525 à 12 765 ms | 6,41 à 6,45 | vert |
| « corps gardés » | — | 41,45 ; 39,14 ; 39,12 | rouge |
| « octets gardés » | — | 41,46 ; 39,16 ; 40,13 | rouge |

Sorties : `…/cf1a/relecture-4/proposition/P-*.txt` et `P-journal.jsonl`.

Autre voie : donner au cas un délai explicite (`it(…, 60_000)`), puisqu'il mesure de la mémoire et non une durée.

### M3. Mineur (documentation, prévu à l'étape 3 de `REPRISE.md`) : la fiche et le compte rendu de la reprise 3 manquent

**Constat [V, lecture].** La fiche décrit encore la reprise 2 :
- §2.3, « Bornes mémoire », l. 1259 à 1262 : coupure comptée sur toutes les colonnes et avertissement sans réserve d'empreinte ;
- §3.2, ligne R-5 b (l. 3205) : « 16 pages de 1 Mio sous 6 Mio », pic de 14 Mio pour le défaut ;
- §3.2, ligne R-5 c (l. 3206) : `cut` = 1 ;
- l'entrée de CF1a dans « Livraisons à intégrer » : 41 fichiers, 508 essais, 132 verts dans les 7 fichiers.

`rapports-agents/reprise-3.md` n'existe pas : l'agent a été interrompu.

**Correction attendue, avec la livraison.**
1. Dans la fiche :
   - mettre à jour les lignes ci-dessus ;
   - ajouter W7, le cas « hors de l'empreinte », T1 (M1) et les défauts K1, K2, K3, N3 ;
   - écrire les comptes de cette relecture : 43 fichiers, 588 essais, 55 cas dans `connectors-rest`.
2. Dans les limites :
   - la marge de durée de R-5 b (M2, ou sa correction) ;
   - la limite déjà écrite (une différence au-delà de 10 000 caractères n'est pas vue, et une coupure qui seule change n'est pas
     un conflit, voir le cas R-3 ajouté).
3. Dans `defauts-injectes.md` : les défauts de la reprise 3 et ceux-ci.

## 6. Cohérence avec REV-DR-11 [V]

Rappel. REV-DR-11 : « ligne « Importer et connecteurs », règle par domaine ; fermée par défaut sauf Administrateur et
Responsable ; rien créé dans un domaine qu'on ne voit pas en entier ». REV-DR-12 (f) : connexions réservées à l'administrateur.

**Dans le produit, CF1a n'ouvre aucun chemin qui contredise REV-DR-11 [V].**
- `PROVIDED_DESCRIPTORS = []` (`src/core/connectors/descriptors/index.ts:10`).
- Aucune entrée de `src/core/connectors/catalog/*.ts` ne porte de `descriptor` (`grep` vide).
- Le contexte d'usage par défaut (`usageContextFor`) ne rend donc aucun descripteur, et toute source est refusée partout :
  `connectors-usage-guard.test.ts`, « source REST refusée », et « connexion `rest` rangée : refusée partout, 0 requête », verts
  dans mes 5 passages.
- Les droits des méthodes `connectors.*` sont inchangés.
- Les commits de CF1a (`4cd5738a..ec0ea5d3`) ne touchent ni `src/core/access/catalog.ts`, ni `src/core/contracts`, ni
  `src/backend/db`, ni `docs/CONTRACTS.md`, ni `docs/STATUS.md`, ni `docs/DECISIONS.md`, ni `docs/chantiers`, ni `package.json`
  (`git diff --stat` vide).

**Mais le moteur, une fois une entrée activable, contredirait REV-DR-11 [V, constat].** Témoin T2, avec l'entrée d'essai injectée
comme dans `connectors-rest.test.ts` :
- Coline lit un seul objet du projet ; elle a `items.create`, `items.update` et le groupe « Connecteurs » ;
- elle lance l'analyse puis l'application d'une source créée par l'administratrice ;
- **3 objets sont créés**, dans un projet dont elle ne voit pas l'objet « Objet caché ».

Le témoin T3 montre la même chose avec un tableur local (2 objets créés) : c'est **le chemin d'avant CF1a**. La source réutilise les
écritures du noyau (`refusals`, `authorizeServiceWrite`) sans y ajouter de règle, et l'import a sa propre garde (`partialAccount`,
`imports/service.ts:515`), absente des connecteurs. Ce n'est donc pas un défaut introduit par CF1a.

**Point ouvert [O], à inscrire à la fiche (étape 3 de `REPRISE.md` : « REV-DR-11 dans la fiche »).** `PLAN_REPRISE` (§c) attribue
à CF « REV-DR-11 et UC08-RO-IMPORT côté connecteurs ». Il faut :
1. faire de cette règle une **précondition de CF1b**, c'est-à-dire de la première entrée activable : aucune entrée de source ne
   devient activable avant que la création par un connecteur soit refusée à un compte qui ne voit pas tout le domaine ;
2. transformer T2 en essai, avec la création refusée et le même motif que l'import ;
3. réviser le §2.24 de la fiche (l. 2797 à 2805), qui cite encore D-UC08-2 et Q-PART, remplacées par REV-DR-9 et REV-DR-11.

Pour le tableur existant (T3), la décision revient à la coordination : même règle, autre tranche de CF.

## 7. Sécurité [V]

- **`GET` seulement.**
  - `readRest` et `probeRest` n'appellent que `exchange(…, 'GET', …)`, et la reprise 3 ne touche aucun échange.
  - R-1 (`['GET', 'GET', 'GET', 'GET']`), R-2 (« jamais `PROPFIND` ») et R-8 (`run` : `Set(['GET'])`) sont verts dans tous mes
    passages.
  - Les écritures `PATCH`, `PUT`, `POST` et `DELETE` ne sont jamais reprises (R-7 b, 4 cas verts).
- **Adresses contrôlées avant l'envoi.**
  - `exchangeTyped` refuse avant tout appel une autre origine, un identifiant dans l'adresse ou un chemin hors de la base
    (limite de segment, après résolution de `..` et `%2e%2e`).
  - La première page (`resourceUrl`, différente de `remote.url`) passe aussi par ce contrôle.
  - `snapshot` refait `remoteProblems` avant la lecture.
  - N6 est rouge sur 4 cas.
- **Secret jamais repris.**
  - Le nouvel avertissement ne porte qu'un compte et la constante 10 000.
  - `statusProblem` ne reprend ni corps ni en-tête ; `snapshot` et `testRemote` passent par `scrub`.
  - N7 est rouge (R-8).
  - Les en-têtes fixes d'un descripteur ne peuvent pas remplacer l'authentification : `Authorization`, `Cookie`,
    `Proxy-Authorization` et `Host` sont refusés par le schéma (R-10, verts).
- **Règle d'usage.**
  - `assertUsable` est refait avant toute lecture, toute analyse, toute application et tout test.
  - La lecture emploie le descripteur que la règle a jugé (`sourceContext`, `this.usage`).
  - La reprise 3 n'y touche pas.
- **Aucune entrée activable hors essais** : voir le §6.
  - Le contexte d'essai est injecté par `useGuardEnvironment({ usage })`, et les `vi.mock` restent dans leurs fichiers
    (`pool: 'forks'`).
  - L'e2e R-12 (« aucun choix « Depuis un outil » ») n'a pas été rejoué ici.
- **Horloge d'essai** (R-6). `vi.spyOn(Date, 'now')` est rétabli dans un `finally`. Pendant le cas, `lastExchange` reçoit une
  date d'essai de 600 ms en avance. Effet seulement sur l'éligibilité à la reprise unique d'un `GET` coupé, sans conséquence pour
  les cas suivants (R-7 a un serveur neuf par cas) [V, lecture].

## 8. Informations

- **I1.** Le défaut N4 (empreinte d'une source sans avertissements) n'est vu par aucun essai.
  - Pour une source, les avertissements de niveau synchronisation sont la phrase fixe « Source entrante… », « Première
    synchronisation… » (tiré de `first`, dans l'empreinte), ceux du plan (tirés des lignes, dans l'empreinte) et la coupure
    (exclue à dessein).
  - N4 est donc sans effet aujourd'hui [P].
  - Aucune correction demandée. À reconsidérer si un avertissement de source vient un jour de données hors de l'empreinte.
- **I2.** L'heure d'écriture de `/home/user/project-os-desktop/node_modules/.vite/vitest/da39a3ee…/results.json` est
  `2026-10-20 16:29:13`.
  - C'est une écriture de Vitest lancé dans `wt-cf1a`, dont `node_modules` est un **lien** vers le dépôt principal, sans doute par
    l'agent de la reprise 3 [P].
  - Le fichier n'est pas suivi et `git status` reste vide, mais c'est une écriture dans le dépôt principal.
  - Recommandation : lancer Vitest seulement dans une copie dont `node_modules` est un dossier de liens, comme les relectures 3 et
    4. Je n'ai rien changé à ce fichier (même heure avant et après).
  - **Écart de ma part, à corriger dans la méthode.** Mon dossier de liens excluait `.vite`, mais **pas `.vite-temp`**.
    - Vite écrit dans ce dossier les fichiers temporaires de chargement de `vitest.config.mts`, puis les efface. Ces écritures ont
      donc traversé le lien jusqu'à `/home/user/project-os-desktop/node_modules/.vite-temp/`.
    - Le dossier existait déjà : il était compté dans les 297 entrées au départ.
    - Il est vide à la fin, mais sa date est devenue `2026-10-23 14:52:42`.
    - Rien d'autre n'a changé : 297 entrées dans `node_modules`, `git status` du dépôt principal vide.
    - Une prochaine copie doit exclure `.vite` **et** `.vite-temp` des liens.
- **I3.** L'affirmation « `Retry-After: 5`, durée < 1 500 ms » (R-6) est inchangée ; l'information de la relecture 3 tient.

## 9. Vérifications exécutées

Toutes tournent dans `…/cf1a/sonde-r4`, à `1e6f63f7`.

| Commande | Résultat | Sortie |
|---|---|---|
| `npm run typecheck` | code 0 | `…/cf1a/relecture-4/typecheck.txt` |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. », code 0 | `…/cf1a/relecture-4/boundaries.txt` |
| `npm run lint:overlaps` | « aucun chevauchement trouvé », code 0 | `…/cf1a/relecture-4/overlaps.txt` |
| 43 fichiers des connecteurs et des fuites d'accès, 5 passages, `--maxWorkers=3`, avec `connectors-rest` en même temps | 5 fois 588 sur 588 ; 5 fois 55 sur 55 | `…/cf1a/relecture-4/stabilite/` |
| Suite Vitest complète | 5 618 réussis ; 8 échecs, tous ceux de l'environnement de la base | `…/cf1a/relecture-4/suite-complete.txt` |
| 19 défauts (9 nommés, 10 inventés) | 17 rouges ; N3 vert (M1) ; N4 vert (I1) | `…/cf1a/relecture-4/defauts/` |
| Témoins T1 à T3 | 3 sur 3 sur le code livré ; T1 rouge avec N3 | `…/cf1a/relecture-4/temoins-code-livre.txt` |
| R-5 b sous saturation, puis la proposition de M2 | voir M2 | `…/cf1a/relecture-4/stabilite/sature-*`, `…/cf1a/relecture-4/proposition/` |

Les scripts sont sous `…/cf1a/relecture-4/scripts/` : `stabilite.sh`, `sature.sh`, `sature-node.sh`, `sonder4.py` et
`proposition-r5b.py`.

**Non vérifié [O].**
- Les e2e, dont R-12 (`connectors-sources`) : la reprise 3 ne touche ni l'interface ni les specs.
- `npm run verify` complet.
- Le comportement sous Windows.

## 10. Ce qu'il faut pour livrer

Ces points relèvent de l'étape 3 de `REPRISE.md`. Aucun n'est une condition de cette approbation du code.

1. M1 : ajouter T1, puis nommer et jouer N3.
2. M2 : appliquer `r5b-arret-premiere-mesure.diff`, ou donner au cas un délai explicite, puis rejouer les deux défauts nommés.
3. M3 : mettre à jour la fiche, `defauts-injectes.md` et l'entrée « Livraisons à intégrer » ; écrire le compte rendu de la
   reprise 3.
4. Le §6 : inscrire REV-DR-11 comme précondition de CF1b, avec l'essai tiré de T2, et réviser le §2.24.
5. Rejouer `typecheck`, `lint:boundaries`, `lint:overlaps`, les e2e (`connectors-sources`, `connectors`, `connectors-webdav`,
   `providers`) et la suite complète, sans appliquer le `.patch` du défaut injecté.

## 11. Nettoyage [V]

- La copie `…/cf1a/sonde-r4` est retirée :
  - les 296 liens de son `node_modules` et son cache `.vite` local sont supprimés ;
  - `git worktree remove --force`, puis `git worktree prune`.
- `git worktree list` ne montre plus que le dépôt principal et `wt-cf1a`, tous deux à `1e6f63f7`.
- Le fichier de témoins a été retiré de la copie avant la suite complète. Chaque défaut a été rétabli, et
  `git diff --quiet HEAD` était vrai après chacun.
- **`git -C …/scratchpad/wt-cf1a status` est vide** (0 ligne), à `1e6f63f7`. Je n'y ai fait aucune modification ni aucun commit,
  et je n'y ai lancé aucun Vitest.
- `/home/user/project-os-desktop` :
  - `git status` est vide ;
  - `node_modules` compte toujours 297 entrées ;
  - `results.json` garde sa date de 2026-10-20 16:29 ;
  - seule la date du dossier vide `node_modules/.vite-temp` a changé (I2).
- Aucun processus restant : boucles actives arrêtées, aucun Vitest en cours.
- Rien n'a été poussé.
~~~~

## Annexe — Relecture d'architecte de la finition 3 (2026-10-23), texte reçu

*Texte reçu tel quel, dans un bloc délimité (relecture du 2026-10-23 sur la finition 3, `b25248e4` sur `1e6f63f7`, fiche seule ;
source : `…/scratchpad/cf1a/relecture-fiche.md`, bloc-notes de la session, non conservé : ce texte en est la copie gardée). Les numéros
de ligne de la fiche qu'il cite sont ceux de la fiche relue à ce moment-là. Réponses au §8.13.*

~~~~text
Verdict : refusée

# Relecture d'architecte de la fiche `connecteurs-familles` v13, finition 3 (cf-CF1a, reprise du 2026-10-23)

**Objet.** `git -C …/scratchpad/wt-cf1a diff HEAD~1 -- docs/conception/propositions-2026-10-17/connecteurs-familles.md`
(commit `b25248e4` sur `1e6f63f7`, fiche seule, +2 174 / −218) et le compte rendu `…/scratchpad/cf1a/fiche-reprise.md`.
Ici, `…/cf1a/` désigne `/tmp/claude-0/-home-user-project-os-desktop/4585eaf7-dfb0-5f84-97a6-a485cb19bd67/scratchpad/cf1a/`.
Je n'ai rien modifié dans `wt-cf1a` ni dans `/home/user/project-os-desktop` : `git status` vide dans les deux, avant et après.
Rien n'est poussé. Le `.patch` du défaut injecté n'est pas appliqué : `grep -c` rend 0 dans `service.ts`.

**Marques.** [V] : vérifié par commande ou par lecture du texte cité ; [P] : déduit ; [O] : ouvert.

**Le verdict en bref.**
- Rien de bloquant ni de majeur.
- Ce qui tient [V] :
  - les citations du propriétaire sont mot pour mot ;
  - la section « Fichiers attribués » est conforme : `lint:overlaps` rend le code 0 dans une copie ;
  - l'en-tête et le point 19 sont corrigés ;
  - l'entrée « Livraisons à intégrer » de `cf-CF1a` est exacte : commits, 31 fichiers et résultats concordent avec
    `relecture-4.md` et avec les sorties des essais ;
  - la table d'ordre de passage et le registre sont lus correctement pour CF-V ;
  - les annexes 1 à 4 sont identiques, octet pour octet, aux textes reçus.
- **Motif du refus : CF-V (partie code) ne remplit pas le critère (4) qui la dit « prête ».** Le §3.5 affirme que chaque cas, de
  V-1 à V-5, a son défaut nommé. C'est faux pour V-1, et une prédiction est fausse pour V-5 (défaut 1).
- Six mineurs. Trois portent sur des conséquences de la revue écrites plus largement que les textes du propriétaire :
  - « met à jour ce qu'il voit », et une préparation citée de travers (défaut 2) ;
  - qui saisit le secret, et la lecture de REV-IA-1 encore à confirmer (défaut 3) ;
  - toute la messagerie sous « Régler les connexions » (défaut 4).
  Les trois autres sont des restes contradictoires, des déclarations d'état inexactes et un responsable absent (défauts 5 à 7).

---

## Défauts

### 1. Mineur (motif du refus) : CF-V (partie code) déclarée prête alors que V-1 n'a aucun défaut nommé, et que D3 → V-5 est mal prédit

**Ce que dit la fiche.**
- Au §3.5, l. 4082, critère (4) : « **essais capables d'échouer** : chaque cas V-1 à V-5 a son défaut nommé (D1 à D6, §3.3) ».
- Le critère (4) lui-même, au §3.5, l. 4040-4043 : chaque essai nouveau est « rouge à la tête ou avec un défaut injecté nommé ».
  Depuis la finition 2, un rouge « à la tête » ne compte que pour un comportement qui existe à la tête.

**Constat [V, lecture du §3.3, l. 3864-3881, et de `src/core/connectors/catalog.ts:77-84` à `1e6f63f7`].**
- **V-1 n'a aucun défaut nommé.** La liste est la suivante :

  | Défaut | Cas rendus rouges |
  |---|---|
  | D1 | V-3 |
  | D2 | V-3 |
  | D3 | V-2 et V-5 |
  | D4 | V-4 |
  | D5 | V-5 |
  | D6 | V-2 et V-4 |

  V-1 exige qu'aucune entrée de la version ne porte `verification` et que les libellés restent ceux d'aujourd'hui. Il est vert à la
  tête. Il reste vert avec chacun des défauts D1 à D6, puisque aucune entrée de la version ne porte l'attribut. Le critère (4) n'est
  donc pas rempli pour V-1. C'est la classe de défaut qui a motivé les refus des tours 2 et 3 (R-5, R-3, R-5 a, R-8).
- **D3 → V-5 « rouge » est mal prédit [P, raisonnement sur la forme écrite].**
  - Avec D3, le code rend `PROVIDER_STATUS_LABELS.verified` quand `verificationComplete` est vrai.
  - L'entrée « conçue » de V-5 est écartée par le contrôle d'état : `verificationComplete` est faux. Elle rend donc « conçu ».
  - « Aucun libellé de connecteur ne contient « compte réel » » porte, tel qu'écrit, sur le catalogue de la version. Aucune entrée n'y
    porte `verification`.
  - V-5 reste donc vert avec D3. Seul V-2 le voit.
- **L'assertion « `connectorActivatable` faux » de V-5 ne peut pas échouer.** Pour une entrée d'essai injectée,
  `connectorActivatable(id)` cherche l'identifiant dans `CONNECTOR_CATALOG` (l. 81-84). L'entrée n'y est pas, donc la fonction rend
  faux quel que soit le code.
- **Contrôles sans défaut nommé.** Les sous-cas suivants n'en ont pas :
  - V-3 : `e2e`, `head` et `platform` ;
  - V-4 : `basis` qui ne correspond pas au transport ;
  - l'auteur vide de `humanRecipe`.

  Ils sont capables d'échouer par construction, mais aucun défaut nommé ne le prouvera. Il suffit d'en nommer un par contrôle.

**Correction attendue.**
1. Nommer un défaut qui rend V-1 rouge. Deux exemples :
   - « attribut posé sur une entrée de la version » : un `verification` complet ajouté à `webdav` ;
   - « `LOCAL_TESTED_LABEL` ignoré ».
2. Rendre V-5 rouge avec D3, en faisant porter « aucun libellé ne contient « compte réel » » aussi sur les entrées d'essai de V-2 et
   V-4. Sinon, retirer V-5 de la ligne de D3.
3. Retirer l'assertion `connectorActivatable` de V-5 pour une entrée injectée, ou la faire sur une entrée réelle du catalogue au moyen
   de `vi.mock` du fichier d'outil.
4. Nommer un défaut pour chaque contrôle de `verificationComplete` : `run`, date, `head`, `e2e`, `platform`, `basis`, `humanRecipe`.
5. Corriger la phrase du §3.5, point 4, et celle de l'en-tête, qui dit « Tranche déclarée prête : CF-V ».

### 2. Mineur : « met à jour ce qu'il voit » élargit REV-DR-8, et la préparation du domaine F est citée de travers

**Textes [V].**
- REV-DR-8, lecture de la coordination : « Pour modifier, il faut voir ». C'est une condition nécessaire, pas un droit.
- REV-DR-9, réponse du propriétaire : « chacun modifie ce que sa grille marque « Modifier » ».
- REV-DR-10 : « Seulement ce qui le concerne » = ses éléments ; « faire avancer sans créer ni supprimer ».
- `docs/revue/domaine-F-2026-10-20.md`, §6, point 4 : « Pour Carla, si Marc l'ouvre, elle ne met à jour **que ses actions**, sans
  rien créer. »

**Ce qu'écrit la fiche.** Quatre passages élargissent ces textes ; le deuxième cite la préparation de travers :
- §0, l. 289 : « un compte qui a « Modifier » sur la ligne met à jour ce qu'il voit » ;
- §2.16, l. 2256 : « Carla, si Marc lui ouvre la ligne, met à jour **ses objets visibles** et ne crée rien […]
  (`domaine-F-2026-10-20.md`, §6, point 4) ». La source dit « que ses actions » ;
- §2.24, l. 3035 : « un compte qui a « Modifier » sur cette ligne met à jour ce qu'il voit (REV-DR-8) » ;
- CF-G, l. 2253 et l. 3915 (G-1) : « les mises à jour d'objets visibles restent permises » et « sont appliquées ».

**Pourquoi c'est un défaut.**
- Voir un objet ne donne pas le droit de le modifier. Le compte « Voir » sur Actions avec « Modifier, seulement ce qui le concerne »
  (REV-DR-10) voit plus qu'il ne peut modifier.
- La fiche contient elle-même la bonne règle, au §2.24, premier tiret : « un compte n'écrit pas par un connecteur ce qu'il ne pourrait
  pas écrire à la main ». Les deux formulations se contredisent.
- G-1, pris à la lettre, attendrait l'application de mises à jour que le noyau refusera (`authorizeServiceWrite`).
- Le code d'aujourd'hui n'est pas en cause : les écritures passent par le noyau, objet par objet. Mais une règle plus large que les
  textes est attribuée à REV-DR-8 et à une préparation qui ne la dit pas.

**Correction attendue.**
- Écrire « met à jour ce que sa grille lui permet de modifier, et qu'il voit » (REV-DR-8, REV-DR-9, REV-DR-10).
- Corriger la citation du point 4 de la préparation.
- Écrire G-1 sur des objets « modifiables », avec un sous-cas « visible mais non modifiable → mise à jour refusée ».
- Citer REV-DR-10 au §1.1. Le §1.1, l. 426, dit que « les autres décisions de la revue ne touchent pas cette fiche, sauf par la
  grille » ; la fiche emploie pourtant aussi REV-DR-7, REV-RE-1, REV-IA-5 (a) et (c), REV-PI-5 (b), REV-ST-3 (b) et REV-DO-3 (e).

### 3. Mineur : REV-IA-1, une règle de la fiche donnée comme « ce que la décision demande », et une lecture encore à confirmer par le propriétaire

**Constat [V].**
- **Une règle prise dans le texte d'une option.** Le §2.11, point 16, l. 2096-2101, sous « Ce que la décision demande », écrit que le
  secret est « saisi une fois par PC, par l'administrateur **ou par la personne à qui il le confie** (même règle que l'IA,
  `domaine-F-2026-10-20.md`, question 1, option 1) ».
  - Ni la réponse (« laissé le choix ») ni la lecture de la coordination (« secrets dans le coffre de chaque PC ») ne le disent. Le
    détail vient du texte de l'option 1.
  - Il contredit l'exemple acté par le propriétaire en REV-IA-5 (b) : « seul Marc saisit le mot de passe du serveur Nextcloud ».
  - Il contredit aussi le §2.16 de la fiche, qui range `setSecret` et `clearSecret` sous « Régler les connexions », réservée à
    l'administrateur.
- **Une lecture encore à confirmer.** `docs/revue/PLAN_REPRISE_2026-10-20.md`, §(e), point 2, demande encore au propriétaire de
  « Confirmer les lectures de la coordination « à confirmer en fin de revue » (REV-DR-1 à 4, REV-EQ, **REV-IA-1**, REV-PI-4) ».
  - `eb3b7ab0` (« plan de reprise validé ») ne mentionne pas cette confirmation. `git grep` ne trouve aucune trace qu'elle ait été
    donnée.
  - Or la fiche fonde CF-RC sur cette lecture et l'ajoute au minimum de sortie (§7, « à confirmer par la coordination »). Elle écrit
    aussi, au §3.5 : « Aucune n'attend une réponse du propriétaire ».
- **Une contradiction avec une branche non intégrée** [V, P-8 sur `sd` à `b258c5e7`, dépôt nu `…/cf1a/p8-reprise`]. La fiche
  `sync-documents` v18.1 de SD écrit, pour le connecteur de coédition : « le secret est au point (l'intégrateur signe) […] le choix
  « PC par PC » de REV-IA-1 ne s'applique pas au secret » (l. 4696-4697 sur `sd`).
  - Cela contredit « secret dans le coffre de chaque PC » de CF-RC.
  - Le §2.24 et le point 55 de la fiche n'en disent rien. La P-8 de la finition 3 n'a comparé que des chemins, pas le contenu des
    fiches.

**Correction attendue.**
- Ranger le détail « ou la personne à qui il le confie » en [P] ou en [O], avec l'exemple acté « seul Marc saisit le mot de passe ».
- Dire au §2.11, point 16, au §3.1 (CF-RC), au §3.5 (« Pas prêtes ») et au §7 que CF-RC dépend de la confirmation de la lecture de
  REV-IA-1 par le propriétaire (§(e), point 2 du plan de reprise). Ce n'est pas une question de la session CF : la coordination la
  tient.
- Inscrire au point 55 la divergence avec SD sur l'endroit où est rangé le secret de coédition.

### 4. Mineur : « messagerie (`mail*`) » range toute la messagerie sous « Régler les connexions »

**Constat [V, `src/core/access/catalog.ts:379-408`].**
- Au §2.16, l. 2234-2235, « Régler les connexions » couvre « messagerie (`mail*`) ».
- `mail*` comprend :
  - deux lectures ouvertes aujourd'hui aux lecteurs : `mailAccounts` et `mailSends` ;
  - des gestes d'usage, et non de réglage : `mailMessages` (lire une boîte), `mailPropose`, `mailPreviewSend`, `mailSend`.
- Le texte acté (REV-IA-5 (b), préparation du domaine F, point b) range la « messagerie » parmi les réglages d'une connexion :
  « adresse, mot de passe, sens, application automatique, messagerie ». Aucun texte ne dit que lire la liste des comptes, lire les
  traces d'envoi ou envoyer un message relève de la ligne réservée à l'administrateur.
- CF-G (G-5) ne cite pas la messagerie.
- Le §2.16 dit aussi que l'acceptation d'une proposition née d'un message suit REV-RE-1. `mailPropose` se retrouve alors sous deux
  règles.

**Correction attendue.**
- Limiter « Régler les connexions » au réglage des comptes : `mailCreate`, `mailArchive`, `mailSetSecret`, `mailTest`.
- Écrire en [O], au point 54, le rattachement des lectures et des gestes d'usage. Leur nature d'aujourd'hui (administration) reste
  inchangée d'ici le contrat de la grille.

### 5. Mineur : restes contradictoires après la finition 3

Le compte rendu (`fiche-reprise.md`, §3) annonce « mêmes corrections au §0, au §2.14, au §2.23 ». Restent pourtant [V] :
- **§2.14, l. 2177** : le responsable de `src/core/providers/status.ts` est encore « M (`TECH.etats-integration`,
  `REGISTRE…:221`) ».
  - Le point 19 et le registre, l. 227, le mettent à AP.
  - L. 2170 : `contracts/api/connectors.ts` est encore « M (`UC39.connecteurs`…) ». Le registre, l. 202, donne `UC39.connecteurs`
    à CF.
  - La ligne `ConnectorCatalogDescriptor` (l. 2173) a, elle, été corrigée : la colonne mêle donc les deux états.
- **§3.5, l. 4085** : « à `1e6f63f7`, la seule file du registre qui touche un fichier de cette fiche est celle de
  `ProvidersPage.tsx` » est faux. La table d'ordre de passage cite aussi :
  - l. 580 : `connectors-portees.test.ts` et `connectors-station.test.ts` (zone CF), avec `ap-T6`, `ap-T15` et `ap-T14` « à leur
    tour » ;
  - l. 578 : `recovery-fields.ts` (`cf-CF8`) ;
  - l. 579 : `assert-writable-inventory.ts` (`cf-CF8`) ;
  - l. 574 : `access/catalog.ts`, que la fiche elle-même donne à CF-G, vague 2 bis.

  Au §3.4, la ligne `connectors-portees.test.ts` ne reprend pas les tranches d'AP inscrites au registre.
- **§3.4** : CF-RC manque dans les lignes `connectors/index.ts`, `connectors/migrations.ts` et `contracts/api/connectors.ts`, que son
  détail du §3.3 touche. La ligne `connectors-lecteur-partiel.test.ts` dit encore « rejoué par CF-W », alors que CF-G l'adapte (§3.3,
  point 56).
- **§0, l. 332-333** : le minimum des six familles (10,3 à 15,4, liste sans CF-G) et le minimum de sortie (31,6 à 49,1) sont ceux
  d'avant la finition. Le §7 donne 10,9 à 16,4 et 33,2 à 51,9, et dit que CF-G entre dans les deux, puisqu'elle est précondition de
  CF1b.
- **§2.18** : la section dit passer aux « numéros de ligne de `1e6f63f7` ». Pourtant, sans tête indiquée, restent :
  - « Messages [V, `usable.ts:63-97`] », qui sont aux l. 79-119 à `1e6f63f7` ;
  - « `connectors-usage-guard-commun.ts:136` », aujourd'hui l. 148 ;
  - les règles 1 et 4 aux « l. 61-64 » et « l. 85-88 », aujourd'hui l. 77-80 et 101-104 ;
  - `TREATED_REMOTE_KINDS` en « (l. 29) », aujourd'hui l. 35.
- **§6, l. 4505** : le risque « Double attribution au registre (v13) » reste écrit comme ouvert, alors que le point 52 est fermé.

### 6. Mineur : M3 déclaré « traité » ou « fait » alors que deux de ses trois demandes ne sont pas faites

- L'en-tête (l. 2 : « M3 traité par cette finition ») et le §8.12 (l. 6221 : « **M3** (documentation) : **fait** ») déclarent M3 fait.
- La relecture 4, M3 et §10.3, demandait trois choses : la fiche, `defauts-injectes.md`, et le compte rendu de la reprise 3.
- Seule la fiche est faite. La fiche l'explique au §8.12 : rapport d'agent recopié, agent interrompu. Mais elle ne le dit ni dans
  l'en-tête ni dans les « Limites » de l'entrée `cf-CF1a`.
- **Correction attendue** : écrire « M3 fait pour la fiche ; `defauts-injectes.md` non mis à jour et compte rendu de la reprise 3
  absent (raison) », dans l'en-tête et dans les limites de la livraison.

### 7. Mineur : la fonction nouvelle « domaine vu en entier » n'a pas de responsable proposé (CTRL-5)

- Le §2.16, le §3.3 (CF-G) et le point 54 proposent une fonction commune à l'import (SEC) et aux connecteurs (CF-G), « écrite une
  fois », dans « le noyau des droits » (`src/core/access/**`, zone UC08 et COORD), par un « fichier choisi par le contrat, avec SEC ».
- Aucun responsable unique n'est proposé.
- Aucune ligne de registre n'est proposée pour CF-G ni pour CF-RC. La liste « Registre (moment A) » du §6 n'a pas changé.
- **Correction attendue** : proposer au §6 les lignes de fonction de CF-G, de CF-RC et de la fonction commune, chacune avec un seul
  responsable proposé (CTRL-5), et l'inscrire au point 54 comme choix de la coordination.

---

## Informations (pas des défauts)

- **I1. Un point ajouté dans la colonne « Réponse courte et lecture » du §1.1.** La fiche écrit « Réponse courte : X. Lecture : Y. »
  avec un point après X, absent de `docs/DECISIONS.md`. Exemple : « « Pour modifier, il faut voir », partout. ». Le texte n'en est pas
  changé ; c'est une ponctuation de mise en page.
- **I2. Commit cité pour l'issue (a) du point 19.** L'en-tête et le §3.5 l'attribuent à `e6403753`. C'est `c08a1ac9` qui ajoute la
  ligne `UC39.libelle-verifie` au registre (`git log -S'| UC39.libelle-verifie |'`). `e6403753` lève la retenue de CF-V. Le point 19
  et le §2.23 citent les deux.
- **I3. Lectures ouvertes aujourd'hui à tout lecteur.** Le constat du §2.16 liste les lectures `list`, `get`, `analyse`, `syncs`…
  sans dire qu'elles sont ouvertes aujourd'hui à l'Observateur, au Contributeur et au Valideur (`presets.ts`, `reads`). Sous la grille
  (« fermée par défaut sauf Administrateur et Responsable »), elles changeront. Le rattachement est déjà renvoyé au contrat de la
  grille (point 54).
- **I4. Intégration des commits de CF1a.** L'entrée `cf-CF1a` dit que les commits sont entrés par la fusion « PAUSE (non livré) »
  `3742db53`, et que `pause-2026-10-20/` reste hors livraison. La coordination exclut d'habitude les commits PAUSE (« partie livrée
  seulement »). Une phrase sur la manière d'intégrer la serait utile : contenu de `ec0ea5d3` et commit final, sans `31998413`.

---

## Ce que j'ai vérifié [V]

### Citations mot pour mot

Script : `…/cf1a/relecture-fiche/cit.py` et `cit2.py`.
- **Questions et réponses** de REV-DR-8, REV-DR-9, REV-DR-11, REV-DR-12, REV-IA-1, REV-IA-5 et REV-EQ-1 dans la fiche (l. 415-421) :
  identiques, cellule à cellule, à `docs/revue/REVUE_2026-10-20.md` (l. 45, 46, 48, 49, 61, 170, 174).
- **Colonne « Réponse courte et lecture »** : identique à `docs/DECISIONS.md` (l. 258-262, 268, 322, 326), au point près (I1).
- **Q-CF-F, UC08-RO-IMPORT, SEC-3, D-UC08-2 et Q-PART** (fiche, l. 377, 395, 411, 432-435, 4199, 4205) : identiques, avec leurs
  mentions en italique, à `DECISIONS.md` (l. 121, 158, 196, 220, 231).
- **Textes cités de la coordination** : identiques à leur source.
  - Lecture de REV-IA-1 et effet de REV-EQ-1 : `REVUE_2026-10-20.md`, l. 176-177 et l. 63-65.
  - Point b de la préparation du domaine F : `domaine-F-2026-10-20.md`, l. 361-365.
- **Conséquences écrites sans [P] alors qu'elles ne sont pas dans les textes** : voir les défauts 2 à 4.
- **Conséquences justes** :
  - partage fichier du PC (« Importer et connecteurs ») et connexion à un serveur (« Régler les connexions ») ;
  - D-CF-5 confirmée ;
  - qui fait foi pour un fichier du PC ;
  - REV-DR-11 « fermée par défaut sauf Administrateur et Responsable » ;
  - CF-G avant CF1b ;
  - le tableau de départ du domaine F, §6 ;
  - SEC-3 et SEC-4 par domaine après le contrat de la grille (plan, §(d)) ;
  - la grille construite par UC08 (plan, §(c)) ;
  - REV-RE-1 ;
  - les lettres de REV-PI-5, REV-ST-3 et REV-DO-3.

### Code cité

Lecture à `1e6f63f7`. Les lignes citées par la finition sont exactes :
- `access/catalog.ts:379-408`, dont `create` et `update` aux l. 382-383 et `analyse` à la l. 385 ;
- `presets.ts` : le Responsable de projet a toutes les écritures ;
- `imports/service.ts:505-518`, `partialAccount` ;
- `usable.ts` : l. 35-42, 45-60 et 72-124 ;
- `service.ts` : l. 381, 418-422, 503, 526, 622, 629, 845-847, 935-940, 1082, 1159-1160, 1361-1374, 1389, 1403 et 1420-1423 ;
- `descriptors/index.ts:10` ;
- `descriptor.ts` : l. 229, 300, 339 et 346 ;
- `connectors/index.ts:35-39` ;
- `catalog.ts` : l. 34-54, 77-79 et 81-84 ;
- `service.ts:176-178` ;
- `contracts/api/connectors.ts:564-565` ;
- `ProvidersPage.tsx:330` ;
- `connectors-policy.test.ts` : l. 84 et 86-87 ;
- pagination à cinq formes ; budget de 10 Mio.

Exceptions : les lignes non mises à jour au §2.18 (défaut 5).

### Fichiers attribués

Copies `git archive` de `HEAD` et de `HEAD~1` sous `…/cf1a/relecture-fiche/`, retirées ensuite, puis
`node scripts/controle/check-overlaps.mjs --statique` (= `npm run lint:overlaps`) :
- **`HEAD`** : code 0, « aucun chevauchement trouvé » ; bloquants nouveaux 0, connus 0 ; « à examiner » 131 ; informations 9, dont
  les deux CH-105 ;
- **`HEAD~1`** : code 0, informations 7, plus la note « CF : aucune section « Fichiers attribués » ».
- Les sorties sont `…/cf1a/relecture-fiche/overlaps-head.txt` et `overlaps-avant.txt`. Elles sont identiques à celles du compte
  rendu (`fiche-reprise-overlaps.txt`), en-tête `npm` excepté.

Les puces couvrent :
- les 31 fichiers de `git diff --name-status 4cd5738a ec0ea5d3 -- . ':!docs'`. Un dossier écrit avec « / » final désigne tout son
  contenu (`overlaps-lib.mjs:318`) ;
- les cinq chemins demandés par la coordination, plus `xlsx-sheet.ts`.

Aucune puce ne contient « seulement » ni « uniquement ».

### En-tête et point 19

- La l. 2 est corrigée : libellé à CF (`UC39.libelle-verifie`, registre l. 203) et `TECH.etats-integration` à AP (l. 227).
- Les l. 14-15 sont annotées.
- Le point 19 est fermé, avec la trace.
- Restes : défaut 5 (§2.14) et I2.

### CF-V

- **Registre** : la ligne CF (l. 87) dit « CF1a et CF-V (partie code) ne sont plus retenues par le registre ».
- **Table d'ordre de passage** (l. 560-582) : aucune file ne cite `src/core/connectors/catalog.ts` ni `connectors-verification.test.ts`.
  À la l. 577, on lit « `cf-CF-V` n'y touche plus ».
- **Branches non intégrées** :
  - P-8 : aucune des sept branches de domaine ne touche ces fichiers (`git diff --stat` de `976bcdce` à chaque branche du dépôt nu
    `p8-reprise`) ;
  - j'ai aussi regardé les 120 références distantes locales, en lecture seule : aucune branche non intégrée ne touche la zone des
    connecteurs, à part `origin/claude/recette-windows`, une branche sans ancêtre commun qui ne porte que des journaux de recette.
- **Compatibilité de la signature** de `connectorStatusLabel` avec ses trois appels : vérifiée.
- **Le critère (4) n'est pas rempli** (défaut 1).

### Entrée « Livraisons à intégrer » de `cf-CF1a`

- **Commits** : 8 dans `4cd5738a..ec0ea5d3`, aux dates du 2026-10-20. Fusion `3742db53`, note `31998413`, puis `1e6f63f7` en
  premier parent.
- **Fichiers** : 31, +3 043 / −94. Aucun fichier partagé ni interdit (`git diff --stat … src/core/contracts … docs/chantiers` vide).
  Zone CF identique entre `bedbb95e` et `4cd5738a`.
- **Résultats**, concordants avec `relecture-4.md` (§2 à §4 et §9) et avec les sorties sous `…/cf1a/` :

  | Étape | Résultat | Sortie |
  |---|---|---|
  | Reprise 3 | `typecheck` et `boundaries` : code 0 ; 135 sur 135 en deux passages ; 5 × 511 et 5 × 55 ; 12 défauts rouges, contrôle de types à 0 | `reprise-3-*.txt`, `stabilite-reprise-3/journal.txt`, `defauts-reprise-3/resultats.jsonl` |
  | Relecture 4 | 5 × 588 et 5 × 55 ; 5 618 réussis et 8 échecs d'environnement ; 19 défauts dont 17 rouges ; T1 à T3 ; pics 39 à 42 Mio | `relecture-4/defauts/R5b-*.txt` |
  | Reprise 2 | e2e 6 sur 6, Electron 44.7.0 | `reprise-2-e2e.txt` |
  | Construction | `npm run check` : 8 échecs dans 5 fichiers | `npm-run-check.txt` |

- **Journal des contrats** « aucune » et **ligne STATUS** : exacts.
- **Écart** : M3 (défaut 6).

### Annexes

Les quatre dernières annexes sont identiques, octet pour octet, à `rapports-agents/relecture-{1,2,3}.md` et à `…/cf1a/relecture-4.md`
(`…/cf1a/relecture-fiche/annexes.py`).

### Totaux du §7

Recalculés :
- minimum des six familles : 10,9 à 16,4 ;
- minimum de sortie : 33,2 à 51,9 ;
- ensemble recommandé : 34,9 à 55,1.

Les trois sont justes.

### Arbres

`git status` est vide dans `wt-cf1a` et dans le dépôt principal, avant et après.

## Points que je n'ai pas vérifiés [O]

- Aucun essai n'a été rejoué : la finition ne touche que la fiche, et le code est relu à `1e6f63f7`.
- Pas de `npm run verify` ni d'e2e.
- La P-8 ne couvre pas les fiches des branches distantes autres que `sd` (voir le défaut 3, seulement pour `sd`).

## Ce qu'il faut pour approuver

1. Défaut 1 : nommer un défaut pour V-1 et pour chaque contrôle de `verificationComplete` ; corriger D3 → V-5 et l'assertion
   `connectorActivatable` ; corriger le point 4 du §3.5.
2. Défauts 2 à 4 : réécrire les conséquences au plus près des textes (« modifiable et vu ») ; corriger la citation du domaine F ;
   ranger en [P] ou [O] la saisie du secret par une personne déléguée ; dire que la lecture de REV-IA-1 est encore à confirmer ;
   limiter `mail*`.
3. Défauts 5 à 7 : corriger les restes, l'état de M3 et les responsables proposés au registre.

Aucun de ces points ne demande de question au propriétaire.

## Nettoyage [V]

- Les copies `git archive` (2 × 70 Mo) sont retirées.
- Restent sous `…/cf1a/relecture-fiche/` : `cit.py`, `cit2.py`, `annexes.py`, `overlaps-head.txt` et `overlaps-avant.txt`.
- Aucune modification ni aucun commit dans `wt-cf1a` ni dans `/home/user/project-os-desktop`.
- Rien n'est poussé.
~~~~
