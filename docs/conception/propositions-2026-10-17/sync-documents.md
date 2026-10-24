> **Fiche de conception `sync-documents`, v18.1, à relire** (session de domaine SD, reprise du 2026-10-23). La v18.1
> corrige le défaut majeur et les six mineurs de la relecture de la v18 (refusée le 2026-10-20 ; constats à l'annexe
> qui suit la section 18, réponses à la section 18 bis), porte les décisions du propriétaire **Q-SD-20 à Q-SD-23**
> (§4.2 ter) et celles de la **revue complète du 2026-10-20** qui touchent cette fiche (**REV-EQ-1 à REV-EQ-5**,
> REV-DR-6 à REV-DR-12, REV-DO-3, REV-IA-1 ; §4.2 quater) : **aucun serveur de coédition n'est fourni** (Q-SD-22,
> REV-EQ-1), **T13s est retirée**, Q-SD-17 (serveur fourni) et Q-SD-18 à Q-SD-21 sont sans objet, les cas (ii), (iv) et
> (v) du §4.4 sont clos ; **T13 est réécrite** selon Q-SD-23 (solutions présentées, un connecteur prêt par solution,
> champs exacts avec une aide « où trouver cette donnée »). Tranche nouvelle **`sd-FUITE-PC`** (modification enregistrée
> au nom d'un autre sur un PC partagé, REV-DO-3 (d)) ; tranches **à chiffrer** ouvertes par la revue (§3.1) ; cession à
> `uc08-REGEN` du passage de `documents/service.ts` demandée (§3.5, demande 13).
> **Ordre de la session** (§3.3) : **T1c** (construction reprise ; livraison après sa relecture hostile et après la marque
> « intégré » de `sd-T3a-f` au registre) → **chiffrage** (étape 3 du plan de reprise) → **`sd-FUITE-PC`** → **serveur
> qui vérifie tout** (`sd-SRV-VERIF`). `sd-T3a-f` est fusionnée dans la branche d'intégration par `fdb6bc69` [V] (registre
> encore « prévu », demande 12) ; `sd-T12b` est intégrée (`128724b4`), sans objet pour la construction depuis Q-SD-22.
> **Questions au propriétaire : aucune en attente.** Conditions humaines : l'avis juridique sur le lien entre le
> connecteur et un serveur AGPL (note T12 §5), condition de T13 ; la validation par le propriétaire des chiffrages de
> `sd-SRV-VERIF` et `sd-ECRIT-COPIE` avant leur construction (plan de reprise, (e) 4) ; le matériel de l'essai à deux
> vrais PC (REV-EQ-5 (b) : reporté ; UC-42 non « vérifié »).
> Les chemins `/tmp/…` et `/dev/shm/…` cités désignent des sondes ou des témoins de sessions de conception, non conservés.

# Fiche de conception `sync-documents` v18.1 : documents et pièces synchronisés par empreinte (UC-42, lot C5)

**Lecture de la v18.1** (2026-10-23, session de domaine SD, reprise après la pause générale du 2026-10-20). Arbre
principal de la session, branche `claude/chantier-sd-documents` à `18ea335` (fusion de la coordination `976bcdce` dans
la branche) [V, `git log -1`, `git fetch --all --prune` le 2026-10-23 vers 14 h Z]. La branche d'intégration
`origin/claude/cool-curie-c6snmd` est à `976bcdce` ; depuis la v18 elle porte la revue complète du propriétaire
(`c2ec1c3` à `674f87c`), les intégrations du soir du 2026-10-20 (`fdb6bc69` : `sd-T3a-f`, Q-SD-20 à Q-SD-23 ;
`45794a5` : `uc08-E2-b`, `uc08-FRR` ; `e4b4f8d` : SEC-1), le report des décisions de la revue dans `docs/DECISIONS.md`
et le plan de reprise (`bae076f`), la levée de la pause et les sessions STU, SAV et PIL (`eb3b7ab`, `976bcdce`) [V,
`git log`]. La branche SD porte en plus le travail interrompu de `sd-T1c` (`5c63a0f`, `b7298bd`, `2bed432` ; PAUSE, non
livré) et la note de reprise (`598cd81`). Faits nouveaux au §1.3 undecies. La v18.1 ne modifie que cette fiche et retire
la note `pause-2026-10-20/REPRISE.md`, recopiée en entier en annexe ; aucun code (la construction de `sd-T1c` reprend
dans un arbre isolé, par un autre agent). Sections changées : en-tête ; ce paragraphe ; §0 ; §1.3 decies (c) (mineur 5) ;
§1.3 undecies (nouvelle) ; §1.4 (renvoi) ; §1.5 ; §1.6 ; §2.12, §2.14, §2.15 (serveur fourni) ; §3 (introduction) ;
§3.1 : introduction, T1c, T3a-f (en-tête), **`sd-FUITE-PC`** et **tranches à chiffrer** (nouvelles), T12b (sans objet
pour la construction, limites du bloc), **T13** (réécrite), **T13s** (retirée, résumé), T13m, T5 ; §3.2 ; §3.3 ; §3.4 ;
§3.5 ; §4.1 à §4.2 bis (renvoi aux annotations) ; §4.2 ter (Q-SD-20 à Q-SD-23) ; §4.2 quater (nouvelle) ; §4.3 ; §4.4 ;
§5 ; §6 ; annexe de la note de reprise (nouvelle) ; section 18 bis (nouvelle).

**Lecture de la v18 (historique)** (2026-10-20, session de domaine SD). Arbre isolé de la session (branche de travail partie de
`c76c0dd`, tête de `claude/chantier-sd-documents` [V, `git log -1`, `git ls-remote origin`]). Depuis `368bbf7` (v17.1),
sept commits [V, `git log --oneline 368bbf7..c76c0dd`] : T12b (`5d79c39`, `b3a33b6`, `4ca7f52`, puis `bffbfa6`,
livraison) ; `8f8052c` (décisions Q-SD-18 et Q-SD-19, `docs/DECISIONS.md:201-202`) ; T3a-f (`3fc1dfe`, `c76c0dd`).
Branche d'intégration relue après `git fetch` : `origin/claude/cool-curie-c6snmd` est à `128724b4`, qui fusionne
`8f8052c` (donc T12b et les deux décisions) et `ap-T17` ; T3a-f n'y est pas (§1.3 decies). La procédure P-8 n'est pas
refaite au-delà de ces lectures : le §1.4 reste celui de la v17. Faits nouveaux au §1.3 decies. Sections changées :
en-tête ; ce paragraphe ; §0 ; §1.3 decies (nouvelle) ; §3 (introduction) ; §3.1 : introduction, T1c (en-tête,
« Dépend de »), T3a-f (en-tête, livraison), T12b (en-tête, définition de `sous condition`, bloc de vérifications,
règles (4) et (6 quater), essais de la v18, « Terminé quand », « Dépend de »), T13s ; §3.2 ; §3.3 ; §3.4 ; §3.5 ;
§4.2 ter (nouvelle) ; §4.3 (points 28 et 29, nouveaux) ; §4.4 ; §5 (trois rangées) ; §6 ; section 18 (nouvelle). La v18
ne modifie que cette fiche ; aucun code ; les témoins du bloc de T12b sont sous
`/tmp/claude-0/-home-user-project-os-desktop/98775edd-a705-5db7-8dc4-96ebace828c8/scratchpad/sd/v18/`, non conservés.

**Finitions v17.1 (historique)** (2026-10-20, session de domaine SD). Arbre isolé de la session, à la tête `f88713a` (v17) [V,
`git log -1`]. Sections changées : en-tête ; ce paragraphe et la liste des commits et des sections du suivant ; §0
(décisions du 20 octobre) ; §1.3 nonies (décisions du 20 octobre, faits de la relecture de T12b) ; T2c (« Terminé
quand ») ; T3a-f (résultat attendu de (c2)) ; T12b (porteur, bloc de vérifications, règle (6 ter), essais de la v17.1) ;
§3.3, §3.4, §3.5 (points 8 et 9) ; §4.3 (points 22 et 27) ; §4.4 (deux phrases des questions préparées) ; section 17
(liste des commits, sous-section « Finitions après la relecture de la v17 ») ; annexe finale (relecture de la v17). La
v17.1 ne modifie que cette fiche ; aucun code ; le seul essai de code (gardes (c1) et (c2) du relecteur) a été rejoué dans
un arbre jetable, supprimé ensuite.

**Lecture de la v17** (2026-10-20, session de domaine SD). Arbre isolé de la session, branche partie de `28479a52`
[V, `git rev-parse HEAD` : `28479a5265c8067c3c2552082ad54fa0936ba39c`] ; la branche d'intégration
`origin/claude/cool-curie-c6snmd` est à `157fb758` (un commit de plus, documentaire : « Registre et README : session SD
lancée ») [V, `git ls-remote origin`, `git fetch` de cette branche, `git diff --stat 28479a52 157fb758` : deux fichiers,
`REGISTRE_RESPONSABILITES.md` et `docs/chantiers/README.md`]. Depuis `52339cf8` (tête de la v16), **dix-sept** commits
(liste corrigée en v17.1, mineur 1 de la relecture de la v17 : la v17 n'en citait que les neuf derniers) [V,
`git merge-base --is-ancestor 52339cf8 28479a5` : vrai ; `git log --oneline 52339cf8..28479a5` : 17 lignes] : huit
commits documentaires du matin du 20 octobre, `5980292` (« Décisions du 20 octobre : Q-RO-SH (a) et Q-DES-DOC (b) »),
`01edd39` (« Décisions du 20 octobre : périmètre UC-08 gardé en entier »), `bedbb95` (« Coordination : une session par
domaine »), `2634683`, `9a9967a`, `5500afb` (README des chantiers : sessions CF, UC08, AP et SEC ; modèle et effort par
tâche), `901837b` (registre : sessions UC08 et AP actives, chantier SEC), `84004ab` (`DECISIONS.md` : section de la
session SEC) ; puis `7129ee55` (**T3a**), `c674e4a3`, `ac9058c7` (`uc08-E2`, `uc08-ACC-1a`), `dd69c3ab` (**T2c**),
`2f9d3406` (**`ap-T0`**), `785839a7`, `f0876a86` (`uc08-RO-1`, `uc08-T8b`), `670dfef8` (contrats, statut, registre, fiche
v16) et `28479a52` (ordre de passage des fichiers partagés). Les décisions Q-RO-SH (a) et UC08-PERIMETRE, que la v17 ne
relevait pas, sont relevées par la v17.1 (§1.3 nonies, §4.3 point 27). Le clone est superficiel (`git rev-parse
--is-shallow-repository` : `true`, 50 commits) : l'état P-8 est relevé avec cette limite (§1.4). Faits nouveaux au §1.3
nonies. Sections changées par la v17 (liste complétée en v17.1, mineur 6 (b) de la relecture de la v17 [V, `git diff
-U0 28479a5 f88713a`, chaque bloc rattaché par script à sa section]) : en-tête, §0, §1.2 (note v17 sur les rangées
« Dépôt », « Refus au dépôt » et « `.one` »), §1.3 nonies (nouvelle), §1.4, §1.5, §2.10, §3.1 (introduction), T1c, T2c,
T2, T3a, T3a-f (nouvelle), T11, T12b, T13s, §3.2, §3.3, §3.4, §3.5 (nouvelle), §4.3, §4.4, §5, §6 et la section 17
(nouvelle) ; le titre de la section 16 porte désormais « (historique, v16) ». La v17 ne modifie que cette fiche ; aucun code ; les témoins de la vérification (3) de
T12b sont sous la sonde de la session (`…/scratchpad/sd/temoins-v17/`), non conservés.

**Lecture de la v16 (historique)** (2026-10-20, tour 3). Lecture seule sur le dépôt, **tête `52339cf8`** [V, `git rev-parse HEAD` :
`52339cf8d504af810e9daf7112f38f674697eb61`]. Depuis `b1806751` (tête de la v15), cinq commits : `5b6cd1a6` et `43d0b2ad`
(`cf-CF0`, `cf-E1b`), `c48c2955` (contrats, statut et registre : les deux intégrées), `12395101` (registre : moment A
d'`ap-T0`), `52339cf8` (fiche `uc08-visibilite` v16 approuvée, cinquième vague `uc08-T8b` et `uc08-RO-1`). Dans `src/`,
seuls les fichiers des connecteurs et des fournisseurs changent, plus une entrée de `tests/unit/migrations-frozen.test.ts`
[V, `git diff --stat b1806751 52339cf8`] ; aucun fichier cité par T12b ni par T1c ; `docs/DECISIONS.md` inchangé. Arbres
[V, `git worktree list`, `git status --short` de chacun] : `ap-T0` dans `.claude/worktrees/wf_7a5f0ca1-042-1` (à
`12395101`) ; finitions de la troisième vague dans `wf_51026898-fa3-1` à `-4` et `-9` (à `b1806751`) ; cinquième vague
dans `wf_0289c9cf-814-2` (à `52339cf8`, verrouillé, sans fichier modifié à la lecture) ; détail au §1.4. La v16 ne change
que ce que la relecture de la v15 vise (T12b, T13s, §1.3 octies, §1.4, §4.4 et leurs reprises au §0, §1.5, §2.14, §3.2 à
§3.4, §4.3, §5, §6), les demandes O-4 (e) et (f) (T1d, T0n), plus l'annexe J et la section 16. Faits tiers nouveaux lus à
la source par `curl` sur `raw.githubusercontent.com` (MicrosoftDocs/WSL, ONLYOFFICE, Collabora, docker/docs), les pages
publiées étant injoignables (ENOTFOUND) ; détail au §1.3 octies, « Ajouts de la v16 ». Aucun fichier du dépôt modifié,
aucun code, aucun arbre créé.

**Lecture de la v15 (historique)** (2026-10-19 au soir, tour 2). Lecture seule sur le dépôt, **même tête `b1806751`** [V,
`git rev-parse HEAD`] ; `git worktree list` et `git status --short` des six arbres de chantier rendent les mêmes fichiers
qu'à la v14 (seconde vague `wf_9585b7fa-da6-1`, `-2` à `b1806751` ; troisième vague `wf_e1fdde96-548-1` à `-4` à
`cdd64cdc`) ; aucun arbre ne touche `docs/juridique/` ni un fichier `COEDITION_*` [V]. La copie principale du dépôt porte,
non validés, les fichiers de `cf-CF0` et `cf-E1b` (intégration en cours par la coordination, dont
`tests/unit/migrations-frozen.test.ts` et `src/core/connectors/catalog.ts`) [V, `git status --short`, 49 entrées] : aucun
fichier de T12b ; pour T1c, l'ordre « une intégration à la fois sur `migrations-frozen.test.ts` » s'applique déjà. La v15 ne change que ce que la
relecture de la v14 vise : T11, T12b, T13, T13s, T13m et leurs reprises (§0, §1.3 octies, §2.12, §2.14, §2.15, §3.2 à
§3.4, §4.3, §4.4, §5, §6), plus l'annexe I et la section 15. Faits nouveaux au §1.3 octies, partie « Ajouts de la v15 » :
lus au code (`hosting/service.ts:348-351`, `sync/service.ts:334` et `:668-688`, `electron-builder.yml:74-76` et `:94`,
`POINTS_A_VALIDER_LICENCE.md:52`, `:59-60`, registre l. 260) et chez les éditeurs (fichiers bruts de
`raw.githubusercontent.com`, lus par `curl` : `how-it-works.md`, `doceditor.md` d'ONLYOFFICE ; `wsd/protocol.txt` et
`README.md` du miroir de Collabora) ou par extraits de recherche [S] (`learn.microsoft.com` et
`sdk.collaboraonline.com` : ENOTFOUND le 2026-10-19). Aucun fichier du dépôt modifié, aucun code, aucun arbre créé.

**Lecture de la v14 (historique)** (2026-10-19 au soir). Lecture seule sur le dépôt. **Tête lue : `b1806751`** (`git rev-parse HEAD` :
`b18067510e86d566657f1403165c1353edc733c2`). Depuis `fcb702ee` (tête de la v13), deux commits, documentaires :
`cdd64cdc` (fiches `sync-documents` v13 et `uc08-visibilite` v14 approuvées ; troisième vague inscrite au registre) et
`b1806751` (décisions du soir : Q-RO-IA (a), Q-DES-W (b), Q-SD-17). **Aucun fichier de `src/` n'a changé** [V,
`git diff --stat fcb702ee HEAD -- src` : vide]. `docs/DECISIONS.md` gagne la section « Réponses données dans la
conversation le 19 octobre 2026 au soir » (l. 171-177) ; `docs/DEPENDENCIES.md:182` est déjà revue par la coordination
(« Non adopté tant que l'avis juridique […] et l'évaluation technique (Windows, mémoire, taille de l'installateur) ne sont
pas faits ») [V]. Registre (`REGISTRE_RESPONSABILITES.md` l. 470-515) [V] : seconde vague `cf-CF0`, `cf-E1b` (en
finitions, arbres `.claude/worktrees/wf_9585b7fa-da6-1` et `-2`, à la tête `b1806751`) ; troisième vague `sd-T2c`,
`sd-T3a`, `uc08-E2`, `uc08-ACC-1a` lancées (arbres `wf_e1fdde96-548-4`, `-548-1`, `-548-2`, `-548-3`, à `cdd64cdc`) ;
en file : `sd-T1c` (après `sd-T3a`), `uc08-FRR` (après `sd-T3a`), `uc08-ACC-1b`, `uc08-E2-b` ; `ap-T0` en attente
[V, `git worktree list`, `git status --short` de chaque arbre]. La v14 ne refait que T11 à T13 et ce qui en dépend
(§0, §1.3 octies, §1.5, §1.6, §2.12, §2.14, §2.15, §3.1 à §3.4, §4.2 bis, §4.3, §4.4, §5, §6) et la liste des tranches
prêtes ; le reste est la v13 approuvée. Je n'ai modifié aucun fichier du dépôt et n'ai écrit aucun code ; aucune sonde de
code ni aucun arbre n'a été créé. Les faits sur des produits tiers viennent de pages lues (WebFetch : `github.com`,
`hub.docker.com`) ou, quand l'hôte était injoignable (« getaddrinfo ENOTFOUND » pour `helpcenter.onlyoffice.com`,
`www.collaboraonline.com`, `learn.microsoft.com`, `support.microsoft.com`, `www.gnu.org`, `www.mozilla.org`), d'extraits
de recherche marqués [S] avec leur adresse et la date du 2026-10-19 (§1.3 octies).

**Lecture de la v13 (historique, inchangée).**
Révisée le 2026-10-19 après la relecture d'architecte de la v12 (refus : 1 défaut majeur, 8 mineurs ; réponses dans la
section finale). Lecture seule sur le dépôt. **Tête lue : `fcb702ee`** (`git rev-parse HEAD` :
`fcb702ee4c6194e2066f0bb7d42561e9789665cf`). Depuis `4a291a08` (tête de la v12), six commits, tous documentaires :
`989041f2` (`uc08-T8`), `f0a70fff` (`sd-T12`), `da565878` (`cf-C`), `337d1507` (fiches `assistants-projet-admin` v8 et
`connecteurs-familles` v12, approuvées), `583f3d9c` (registre : moment A de la seconde vague) et `fcb702ee` (registre des
décisions : choix CF-C). **Aucun fichier de `src/` n'a changé** [V, `git diff --stat 4a291a08 HEAD -- src` : vide ;
`docs/DECISIONS.md` inchangé]. Le registre (`583f3d9c`, l. 465-492) dit : `sd-T12`, `uc08-T8` et `cf-C` « approuvés au
tour 4 […] et intégrés » ; seconde vague « lancées le 2026-10-19 au soir (moment A fait par la coordination) » : `cf-CF0`
et `cf-E1b` ; `ap-T0` « en attente (pas lancée) » ; statuts de CH-78 à CH-87 et CH-102 corrigés « intégré ».

Je n'ai modifié aucun fichier du dépôt ; cette fiche est écrite hors dépôt. Je n'ai écrit aucun code. **Aucune sonde n'a
été exécutée pour la v13**, et aucun arbre n'a été créé : chaque constat nouveau est relu au code de la tête (`grep`,
`sed -n`, `git show`, `git diff`), avec son fichier et sa ligne. La sonde du relecteur de la v12 (T3a, permission à
règle ; arbre détaché de `4a291a08` sous `/dev/shm`, retiré) est reprise telle quelle [V du relecteur] : les fichiers
qu'elle touche sont identiques à la tête. Les sondes des versions précédentes gardent leur date et leur tête. Ce que la
v13 a relu est au §1.3 septies.

**Références de lignes.** Entre `dfacd919` (tête de la v11) et `4a291a08`, seuls ces fichiers de `src` cités par la fiche
ont changé : `access/service.ts` (`fuites-historique-listes`), `connectors/service.ts` (CF-E1a),
`documents/{service,package,readers,odt,rtf,converter,conversions}.ts` (T2b), `sync/copies.ts` (T1e de `uc08-visibilite`),
`modules/types.ts` et `sync-server/authority.ts` (T6b) [V, `git diff --stat dfacd919 4a291a08 -- src`]. Dans les sections
1 à 6, leurs numéros de ligne sont **remis à la tête `4a291a08`**, identique à `fcb702ee` pour tout `src/`. Deux
références décalées d'une ligne en v12 sont corrigées : `sync/service.ts:2599` (remise « à envoyer » du renvoi explicite,
`reason = NULL`) et `:1853` (rejeu `source: 'received'` après réalignement). Les sections historiques (§7 à §12, annexes A
à G) gardent les numéros de leur version.

**Relu à la tête `fcb702ee` pour la v13** [V, lecture et `grep`] :
- **intégrés depuis la v11** (`git log`) : T2b (`27160be4`, D-SD-5 : aucune taille maximale en usage individuel),
  T6b (`d7bd07e2` : `writeForms` par genre d'entité), `uc08-T0` (`0489843f`), `uc08-T1e` (`53108180`, `sync/copies.ts`),
  CF-E1a (`dfbe8fc1`), CF-E0 (`ef745ae6`), `fuites-historique-listes` (`e7c7ed4d`, `access/service.ts`) ; **depuis la v12** :
  **T12** (`f0a70fff`, `docs/conception/COEDITION_LICENCES.md`), `uc08-T8` (`989041f2`), `cf-C` (`da565878`) ;
- **chantiers en cours** : aucun de cette fiche ; **d'une fiche voisine, `cf-CF0` et `cf-E1b`** (connecteurs), lancés
  (registre `583f3d9c`, l. 470-486) et en construction dans `.claude/worktrees/wf_36d785df-315-1` (CF0 :
  `connectors/{migrations,service,usable}.ts`, `core/connectors/catalog.ts`, `contracts/api/connectors.ts`,
  `ConnectionForm.tsx`, `ConnectorsPage.tsx`, `ProvidersPage.tsx`) et `-315-2` (CF-E1b : `connectors/{access,index}.ts`,
  `connectors-acces-realignement.test.ts`, `connectors-equipe-constat.test.ts`) [V, `git worktree list`, `git status
  --short`]. Leurs fichiers comptent dans la disjonction (§3.3). Les arbres `wf_479d42bf-e3f-1` à `-3` gardent les fichiers
  des trois tranches documentaires, intégrées ; `/dev/shm/cfC-rev-15254`, `/dev/shm/vg-head` et `/dev/shm/rel-cf-E1b/tree`
  sont des arbres détachés de relecture. `ap-T0` (assistants) attend : « jamais en même temps que `sd-T1c`, `uc08-ACC-1`
  ou `cf-CF0` » (registre, l. 491-492) ;
- **règle d'entité de `supersededEqualWrite`** : `sync-server/authority.ts:951-963` ; elle ignore désormais les genres
  d'entité déclarés `'P'` (`:954-955`, `portFormKindsOf`, `:2647`) ; contexte figé `pinnedParams` à `:984-1002` ;
- **T2b** : `READ_TOOL_MAX_BYTES` (50 Mio) n'est plus que la capacité des outils de lecture (`documents/package.ts:23`) ;
  `MAX_DOCUMENT_BYTES` en est un ancien nom, gardé (`:35`) ; un `.one` de plus de 16 Mio reste refusé, avec sa cause, par
  **trois fonctions** : `snapshotOne` (`documents/one.ts:34-44`, refus `:36`), appelée pour l'import
  (`documents/index.ts:131`), la nouvelle version (`:145`) et l'aperçu (`:167`) ; `readOneCopy`
  (`documents/service.ts:517-541`, relevé d'une copie de travail, appelée `:2115`, `:2135`) ; `importedContent`
  (`:1803-1809`, octets préparés d'un appel direct) ; essai qui le fige : `tests/integration/documents-sans-borne.test.ts:480-511` ;
- **inventaire** (§2.2) : toujours **31 appels** de `assertWritable(` hors définition et **17 lectures** du statut d'un
  projet, soit **48 relevés** ; les sept appels des modules sans `replication` sont désormais
  `imports/service.ts:592, 1061` et `documents/service.ts:1427, 1697, 1842, 2225, 2230` ;
- **changements de l'auteur au journal** : `sync_ops.changes` (`sync/index.ts:120`) garde, pour une opération qui vise
  une entité par `params.id`, la liste `{ key, before, after }` lue dans l'événement que la transaction a écrit
  (`sync/service.ts:1211-1225`, `changesOf` `:1242-1257`) ; `items.update` et `projects.update` y écrivent les seules clés
  changées (`core/items.ts:273-277`, `core/projects.ts:298-304`) ; une clé calculée par formule y figure mais n'est jamais
  dans les paramètres (`core/items.ts:169`, `:268`) ; **la clé n'est pas toujours le chemin du paramètre** :
  `phases.assignRole` écrit `roles.<roleKey>` pour le paramètre `person` (`core/phases.ts:208-213`) ; **les valeurs sont
  normalisées** avant comparaison : `trim` du titre (`core/items.ts:264`), du nom, du code et de la description
  (`core/projects.ts:291-293`), de la personne (`core/phases.ts:197`) ;
- **écrans qui renvoient des valeurs inchangées** : `ItemEditor.tsx:174` envoie `title: currentTitle` à chaque
  `items.update` (seul `fields` est un écart, `:166-171`) ; `ProjectSheet.tsx:47` envoie `name`, `code` et `description`
  à chaque `projects.update` ;
- **appel imbriqué** : `api/dispatcher.ts:243-245` rend non capturable toute l'opération appelante dès qu'un appel imbriqué
  a une raison, sauf `undeclared` sans écriture ; `packs/service.ts:154` appelle `documents.getTemplate` en imbriqué ;
  `documents.importFile` porte `sourcePath` : sa raison est `local-path` (`api/dispatcher.ts:70`), pas `undeclared` ;
- **droits des méthodes du poste** : `sync.journal` et `sync.conflicts` sont `always` (`core/access/catalog.ts:538-542,
  555-559`), plafond compté à 61 (`tests/unit/access.test.ts:80-108`) ; une méthode sans précision prend la règle par
  défaut, écriture et portée espace (`catalog.ts:638-640`) ;
- **restauration comme copie** : `ensureCopy` passe les opérations en attente « ancien nœud » (`sync/service.ts:558-570`,
  aussi `:1972` et `:3137`) ; le point rend `duplicate` pour une opération déjà reçue, sans la rejouer
  (`authority.ts:689-700`) ; le poste lit `duplicate` dont l'original est `applied` comme acceptée (`sync/service.ts:2804`)
  et écrit alors une ligne `own` dans `sync_received` (`:2813-2823`) ; au tirage, un rejeu raté d'une opération qui a une
  telle ligne est compté reçu (`row || r.ok`, `:2983`) sans être consigné (cas de la marque `at-return` aujourd'hui,
  `:2977-2982`) ; la réapplication après réalignement rejoue en `source: 'received'` (`:1853`) et ne saute que si tous les
  `createdIds` sont présents (`:1835`) ;
- **dépôt d'un contenu** (T3a) : le `PUT` exige `accountWritesProject` (`authority.ts:2206`), décision `items.create` sur
  `{ projectId }` (`access/service.ts:685-688`), sans type, objet ni sujet : une portée type ou objet ne couvre pas cette
  cible (`core/access/decision.ts:58-61`) et une permission à règle est écartée faute d'objet (`:229-232`) ; le poste lit
  tout `401` ou `403` au dépôt comme un jeton refusé (`sync/contents.ts:104, 641`), arrête les `HEAD` suivants
  (`:610-612`), retient l'opération qui porte la référence (`blocksSend`, `:654-656`) et, l'ordre étant gardé, les
  suivantes (`sync/service.ts:2714-2723`) ; bilan « jeton refusé pour les contenus partagés : copies masquées » (`:3040`) ;
  règle écrite du contrat de capture : « `sync` garantit la présence du contenu au point avant d'y faire accepter
  l'opération » (`core/contracts/capture.ts:231-233`) ; au rejeu, une pièce jointe est écrite sans son fichier
  (`meetings/service.ts:930-947`, L4.7b).

**Non relu à la tête** [H] : les sondes de la v7 (mutation, h1 à h9, pc1, pc2, cat-1, des-1) ne sont pas rejouées ; leurs
résultats restent [V] de la v7 (§1.3). La sonde du relecteur de la v11 sur les lignes figées (annexe F, majeur 3) et celle
du relecteur de la v12 sur T3a (annexe G, défaut majeur) sont reprises telles quelles [V du relecteur, têtes `dfacd919` et
`4a291a08`] : `core/baselines.ts`, `meetings/service.ts`, `core/phases.ts`, `sync/contents.ts`, `sync-server/authority.ts`
et `access/service.ts` sont identiques à la tête `fcb702ee`. Chaque tranche relit les numéros de ligne de ses fichiers avant
de commencer (procédure P-8).

Marques : **[V]** vérifié (code lu ou essai exécuté, avec sa référence) ; **[D]** décision confirmée du propriétaire
(citée mot pour mot) ; **[C]** choix écrit de la coordination ou d'un chantier (réversible) ; **[H]** hypothèse ;
**[P]** proposition de cette fiche ; **[O]** point ouvert ; **[S]** fait d'une source secondaire (extrait de recherche
web ou page de tiers), rapporté par la note T12 ou relevé par la v14 ou une version suivante avec son adresse et sa date, non lu à la
source ;
**[N]** non vérifié.

**UC visés** : UC-42 (travail d'équipe), UC-27 (versions validées), UC-23 à UC-26 (modèles, fichiers, gros fichiers),
UC-28 (divergences) ; par T6 : UC-18, UC-21 ; par T6r : UC-09, UC-20 (rôles de projet) ; par T1b/T1c/T1d : UC-29 (pièces
jointes) ; par T0r, T0n, T0j, T0m : UC-22 (clôture), UC-19 (références de base), UC-32 (comptes rendus) en équipe ; par
T5 : UC-08, UC-36 (lecteurs partiels, invités) ; par T11 à T13m : UC-26 (ouverture d'un document : coédition au choix
de l'administrateur, Q-SD-17) et UC-42.

**Chantiers dont la fiche dépend, non reconçus ici** (registre `REGISTRE_RESPONSABILITES.md`) :
- Intégrés : `sync-fichiers-hors-portee` (T1, `778db792`), `acces-resume-projet` (`3c425fce`),
  `fuites-preparation-divergences` (`f12c67eb`), `fuites-message-fournisseur` (`90850a5c`),
  `realign-copie-chaque-cycle` (CS-1, `41a6bc9a`), `sync-finance-portefeuille` (T6, `5b755ca9`, gardé par I-1 A),
  `realign-magasin-sauvegardes` (T1b, `90850a5c`), `fuites-historique-listes` (`e7c7ed4d`), **`sd-T2b`** (`27160be4`),
  **`sd-T6b`** (`d7bd07e2`), **`sd-T12`** (`f0a70fff`), et, des fiches voisines, `uc08-T0`, `uc08-T1e`, `uc08-T8`
  (`989041f2`), `cf-E1a`, `cf-E0`, `cf-C` (`da565878`), `cf-CF0` et `cf-E1b` (`c48c2955`).
- **Intégrées depuis la v16** (registre à `28479a52`, l. 539-541 : « approuvées par leurs relectures (construction,
  finitions) et intégrées ») [V, `git log`] : **de cette fiche, `sd-T3a` (`7129ee55`) et `sd-T2c` (`dd69c3ab`)** ; des
  fiches voisines, `uc08-E2` (`c674e4a3`), `uc08-ACC-1a` (`ac9058c7`), **`ap-T0` (`2f9d3406`)**, `uc08-RO-1` (`785839a7`),
  `uc08-T8b` (`f0876a86`).
- **En cours** : aucune tranche de code de cette fiche ni des fiches voisines n'est en construction à `28479a52` (registre
  l. 539-541) ; les sessions de domaine UC08, AP, CF et SEC révisent leurs fiches (branches `origin/claude/chantier-*`,
  documentaires à la lecture, §1.4). **En file** (registre l. 545-559, ordre de passage des fichiers partagés) :
  `ap-T17` → **`sd-T1c`** → `uc08-RJ` → `uc08-ACC-1b` sur `catalog.ts` et `access.test.ts` (l. 552) ; `sd-T1c` →
  `ap-T15` → `ap-T14` sur `recovery-fields.ts` (l. 556) ; `uc08-FRR` sur `access/service.ts` (l. 554) ; `uc08-E2-b`,
  `uc08-RO-2`.
- **Lignes ouvertes avant le 2026-10-14** sur des fichiers de la fiche : R par CH-40 (« accepté », `core/phases.ts`,
  `core/baselines.ts`, `core/history.ts`, `finance/service.ts`, `imports/service.ts`) ; DATA par `TECH.integrite-audit`
  (`workspace/session.ts`, `core/items.ts`, 2026-10-12) ; CH-79 (`documents/converter.ts`), CH-80 (`sync/**` hors
  `sync-server`, `dispatcher.ts`, `session.ts`, `call-context.ts`), CH-81 (`core/contracts/api/**`), CH-82
  (`sync-server/**`), CH-87 (`types.ts`, `backend-app.ts`, `capture.ts`, `catalog.ts`) — **ces cinq dernières marquées
  « intégré » par le registre `583f3d9c`** (moment A du 2026-10-19 au soir) ; K par CH-49
  (`meetings/**`) ; M (`connectors/**`, `providers/**`) ; O (`hosting/**`). Lecture unique de la procédure P-8 retenue par
  la fiche : §1.4. Elles ne bloquent pas une tranche ; une tranche n'est lancée qu'après le moment A (attribution de ses
  fichiers au registre).
- Constat repris du code : T1b a intégré le retrait compté des contenus du travail non envoyé, comme « comportement
  provisoire » jusqu'à D-SD-9. D-SD-9 A le remplace : tranche **T1c** (§3.1).

---

## 0. En bref

- **Exigences** [D] : R-03 : « les membres d'une équipe doivent travailler sur le même espace depuis plusieurs
  ordinateurs ». UC-42 (révision du 2026-09-27) : « la version diffusée comprend le travail d'équipe (même espace depuis
  plusieurs ordinateurs, comptes, rôles, synchronisation, hors ligne, conflits) ». UC-27 : « Une version validée demeure
  consultable ; la nouvelle version ne remplace pas silencieusement l'ancienne. » Garde-fou : « Une divergence entre
  sources est visible et arbitrable. Une synchronisation ne choisit pas automatiquement quelle vérité métier écraser. »
- **Décisions du propriétaire** [D], citées mot pour mot au §4 : du 18 octobre 2026, D-SD-0 A à D-SD-13 A, I-1 à I-5 ;
  du 19 octobre 2026, D-SD-14 A, D-SD-15 B et D-SD-16 A. Les décisions d'UC-08, de connecteurs et d'assistants qui
  touchent cette fiche sont citées au §4 avec leur effet (dont Q-DOC, Q-COPY, Q-ACC-W, Q-PART pour T5, Q-CF-B pour T13,
  D-AP-1 et D-AP-2 pour T1d) ; **du 19 octobre au soir** (§4.2 bis) : **Q-SD-17** (coédition fournie et connecteur ;
  serveur fourni remplacé depuis par Q-SD-22, Q-SD-23 et REV-EQ-1), Q-RO-IA et Q-DES-W (effets limités à T5 et à la
  coordination avec `uc08-visibilite`) ; **du 20 octobre 2026, session SD** (§4.2 ter) : Q-SD-18 et Q-SD-19 (v18), puis
  **Q-SD-20** et **Q-SD-21** (questions de suivi du cas (ii) : administrateur à chaque mise à jour, limites gratuites),
  **Q-SD-22** (connecteur seulement, aucun serveur fourni) et **Q-SD-23** (solutions présentées, connecteur prêt par
  solution, données exactes à saisir avec une courte procédure qui dit où les trouver) ; **revue complète du
  2026-10-20** (§4.2 quater) : REV-EQ-1 (Q-SD-22 et Q-SD-23 confirmées ; Q-SD-17 pour le serveur fourni et Q-SD-18 à
  Q-SD-21 sans objet), REV-EQ-2 à REV-EQ-5, REV-DR-6 à REV-DR-12, REV-DO-3 (a) à (g), REV-IA-1, et les anciennes
  décisions citées par la fiche que la revue remplace ou reporte (annotations de `DECISIONS.md`). **Aucune question au
  propriétaire en attente** (§4.4) : les cas (ii), (iv) et (v) sont clos, sans objet ; restent écrits les cas (i) (avis
  juridique sur le lien connecteur ↔ serveur AGPL) et (iii) (Microsoft 365). Décisions UC08 du 20 octobre (Q-DES-DOC (b),
  Q-RO-SH (a), UC08-PERIMETRE, UC08-SIMPLIFIER, UC08-RO-IMPORT) : effets écrits au §1.3 undecies (mineur 3 de la
  relecture de la v18) ; leur cœur est remplacé par la grille (REV-DR-9, REV-DR-10, REV-DR-11, REV-DR-12 (a)).
- **Ce que la v18.1 change** (session de domaine SD, reprise du 2026-10-23 ; section 18 bis) :
  - **relecture de la v18** (refusée : 1 majeur, 6 mineurs ; annexe) : majeur réglé par Q-SD-20 et Q-SD-21, puis sans
    objet par Q-SD-22 ; mineurs 1 (état de coordination relu à `976bcdce`), 2 (une seule condition de livraison pour
    T1c, O-20), 3 (UC08-SIMPLIFIER, UC08-RO-IMPORT et leurs remplaçants), 4 (limites du bloc de T12b écrites), 5 (portée
    de « Prerequisites ») faits ; mineur 6 sans objet (T13s retirée) ;
  - **coédition** : **T13s retirée** (texte résumé, §3.1) ; **T13 réécrite** selon Q-SD-23 : écran des solutions
    compatibles, un connecteur prêt par solution (`onlyoffice-docs`, `collabora-wopi` ; Microsoft 365 seulement si T13m
    le confirme), champs exacts avec une aide « où trouver cette donnée » (faits sourcés [V] ou marqués [N], à vérifier
    par T13), procédure complète au guide (demande 18), essai (14) qui échoue si un champ n'a pas d'aide ; seule
    condition humaine : l'avis juridique sur le lien entre le connecteur et un serveur AGPL ;
  - **revue du 2026-10-20** : `sd-FUITE-PC` (nouvelle ; cause vérifiée au code, correction, dix essais, S, 2 à 3 cycles
    [H]) ; tranches **à chiffrer** (étape 3 du plan de reprise, aucune estimation ici) : `sd-SRV-VERIF` (le serveur
    commun vérifie tout, REV-DR-7, REV-DR-8), `sd-ECRIT-COPIE` (modifier depuis son propre PC, REV-DR-6, REV-DR-9,
    REV-DR-10), `sd-PC-COLLEGUE` (REV-DR-12 (b)), `sd-JETON-PC` (un jeton par PC, REV-EQ-4), `sd-HEBERGE` (poste du
    serveur commun et hébergements, REV-EQ-2, REV-EQ-3), `sd-CERT` (certificat créé depuis le logiciel, REV-EQ-5 (d)),
    `sd-DOC-ECRAN` (REV-DO-3 (e) à (g)) et la première version allégée des documents en équipe (REV-EQ-5 (c)) ;
    REV-EQ-5 (e) : ce que T1c et T0r couvrent du refus du serveur, et ce qu'il faut ajouter (T1c, note v18.1) ;
    REV-EQ-5 (b) : essai à deux vrais PC reporté, UC-42 non « vérifié » ; cession à `uc08-REGEN` du passage de
    `documents/service.ts` demandée (§3.5, demande 13) ;
  - **§6** refait par script : **128 à 185** cycles (v18 : 135 à 197).
- **Ce que la v18 changeait** (session de domaine SD ; section 18 ; historique, corrigé par la v18.1 là où la section
  18 bis le dit) :
  - **Q-SD-18 et Q-SD-19** citées mot pour mot (§4.2 ter) ; §4.4 : cas (ii) posé et répondu, plus de question en attente
    sur ce cas ; **T13s-O et T13s-C** conçues avec la condition affichée (droits d'administrateur, WSL 2,
    virtualisation : l'écran explique l'action à faire une fois et refuse l'installation tant qu'elle n'est pas faite),
    toujours soumises à l'avis juridique (condition humaine) et à T13 ; cas (iv) et (v) préparés, non posés ; deux faits
    de T12b relevés sans rien décider (§4.3 point 28 : élévation à chaque mise à jour par l'installateur Windows
    d'ONLYOFFICE ; limites gratuites, dont la réponse citée ne parle pas) ;
  - **apports de T12b** (§1.3 decies) : faits utiles à T13s, renvoyés à leurs lignes de la note ;
  - **bloc de vérifications de T12b** : contrôles (4 partiel), (6d) et (6e) ; règle (6 quater) : `sous condition` est
    établi par un essai, ou par une documentation de l'éditeur lue [V] ; bloc essayé sur la note livrée (rien) et sur les
    fraudes h1 et h4 (rendues) ;
  - **T3a-f livrée** (`3fc1dfe`, `c76c0dd`) : rangée au §3.5 ; demandes nouvelles à la coordination : inscrire T3a-f au
    registre ; défaut préexistant de la boucle d'envoi (`sync/service.ts:2669-2670`), point ouvert ou tranche future
    (§4.3 point 29) ;
  - **état relu** : T12b et `ap-T17` fusionnées dans la branche d'intégration (`128724b4`), T3a-f non (§1.3 decies).
- **Ce que la v17 changeait** (session de domaine SD ; relecture de la v16 et notes des constructeurs ; section 17 ;
  historique) :
  - **T3a et T2c intégrées** (`7129ee55`, `dd69c3ab`) : leurs spécifications portent le texte proposé par leurs
    constructeurs (bilan à deux formes et compte nommé, rangée Beta et compte désactivé de l'essai (3), essais (8), (11),
    (12), `filesDenied` verdict de passe ; lien à la place d'une copie de travail et limite Windows de T2c) ;
  - **T3a-f** (nouvelle, prête) : finitions des dernières relectures de T3a et T2c — bilan faux sur un poste à plusieurs
    comptes (option retenue : chercher l'écriture qui porte le contenu refusé parmi toutes les écritures en attente du
    poste), titre de l'essai (12), essai de course « fichier remplacé par un lien entre la mesure et la copie », décompte
    des essais ignorés sous Windows ; la phrase du guide 08 est demandée à la coordination ;
  - **T12b** : construction d'ONLYOFFICE à prérequis embarqués (installateur « Prerequisites » de l'éditeur) à mesurer
    avant de conclure sur F2a hors ligne ; contrôle d'ordre des titres ajouté à la vérification (3) et essayé sur des
    témoins ; limites des éditions gratuites rendues serveur par serveur en section 10, avec une ligne contrôlée ;
  - **§4.4** : verdict `non établi` (compléter d'abord l'évaluation, sinon question qui expose l'incertitude) ; exemple
    des limites gratuites au cas (ii) ; **cas (v)** nouveau : les correctifs par le paquet de l'éditeur (β) reviennent au
    propriétaire, (α) étant la voie par défaut conforme à H-05 et R-05 ;
  - **ordre de `catalog.ts`** aligné sur le registre (l. 552 : `ap-T17` → T1c) ; état P-8 refait dans ce conteneur, avec
    ses limites (§1.4) ; **§3.5 Livraisons à intégrer** (nouvelle).
- **Ce que la v16 changeait** (relecture de la v15, section 16 ; historique) :
  - **« Les deux, au choix de l'admin »** (majeur) : T12b rend, **pour chaque serveur**, un verdict écrit sur un point
    courant (Windows 10 ou 11, application Electron, installateur par utilisateur, sans Docker Desktop payant, WSL 2 et
    ses droits compris) : `oui`, `sous condition`, `non` ou `non établi` ; tout verdict autre que `oui` ouvre le cas (ii)
    **pour ce serveur** (§4.4, question préparée, non posée) ; T13s-O et T13s-C ne sont construites, chacune, qu'après un
    verdict `oui` ou la réponse du propriétaire. Faits lus à la source [V] : l'installateur Windows d'ONLYOFFICE exige les
    droits d'administrateur et installe des services ; le dépôt de Collabora ne porte, pour Windows, que l'application de
    bureau ; WSL 2 s'active en administrateur avec la virtualisation ; Docker Desktop est payant pour une administration.
    Le cas (ii) est donc probable pour les deux serveurs [H], sans être établi ;
  - **WSL 2** dans les deux sens de flux (en NAT, Linux joint Windows par l'adresse de l'hôte) ; règle de licence du dépôt
    (`DEPENDENCIES.md:166-167`), précédent R-FONC002-ONE, contrôles de construction et découpage de l'installateur ;
    correctifs de sécurité (rangée n° 12, H-05) ; vérifications (1a), (1b), (3), (5), (6) de T12b refaites et essayées
    sur des témoins ; en-tête du §1.4 rétabli ; marques [C] corrigées en [V] ;
  - **P-8 refait à `52339cf8`** : `cf-CF0` et `cf-E1b` intégrées, `ap-T0` en construction : T1c vient après `sd-T3a`
    **et** `ap-T0` ; demandes O-4 (e) et (f) d'`assistants-projet-admin` reprises (T1d, T0n).
- **Ce que la v15 changeait** (relecture de la v14, section 15 ; historique) :
  - **forme de diffusion** : F2a (paquet officiel dans l'installateur de Project OS) applique la lettre de Q-SD-17 ;
    **F1** (téléchargement chez l'éditeur) et **F2b** (installateur compagnon) **s'en écartent** : cas (iv) de retour au
    propriétaire (§4.4), et T13s ne se construit dans ces formes qu'après sa confirmation ;
  - **flux réseau** : l'éditeur se charge dans la fenêtre de chaque participant depuis le serveur de documents ([V],
    `how-it-works.md` d'ONLYOFFICE ; `wsd/protocol.txt` de Collabora). Voie retenue [P] : **(a) relais par le point**
    (serveur sur la boucle locale, le point relaie HTTP et WebSocket sur son adresse HTTPS) ; repli **(b)** : écoute
    réseau en HTTPS exigée dès qu'un second poste coédite ; T12b évalue les deux sens ;
  - **T13** : secret JWT au point seulement ; configuration d'éditeur signée par le point ; rappel restreint à l'origine
    du serveur configuré (SSRF), essais (12) et (13) ;
  - **Word de bureau** : la coédition y suppose OneDrive ou SharePoint, **y compris SharePoint Server sur site** [S] ;
    Q-SD-17 (4) est citée comme une information donnée au propriétaire, que la coordination lui signale comme en partie
    inexacte (§4.3 point 20), sans rien décider ;
  - vérification (1) de T12b recalibrée et essayée sur un témoin ; faits utiles ajoutés (installateur par utilisateur,
    dépendances téléchargées par l'installateur d'ONLYOFFICE, tailles d'images, avertissement de version sans appel
    réseau d'office) ; rangée 10 du tableau juridique citée juste ; T13m et D-CF-11 mis en cohérence.
- **Ce que la v14 changeait** (Q-SD-17, historique ; corrigé par la v15 là où la section 15 le dit) :
  - **T12b** (nouvelle, documentaire, prête) : évaluation technique et juridique de la fourniture d'un serveur libre avec
    un produit propriétaire (formes de diffusion, Windows, mémoire, taille, mises à jour de sécurité, limites des éditions
    gratuites, rappel d'enregistrement vers le point), et dossier de questions pour l'avis juridique ;
  - **T13 refaite** : connecteur à renseigner vers un serveur existant de l'organisation (ONLYOFFICE Docs par son API ou
    par WOPI, Collabora Online par WOPI), hôte de coédition au point, fichier rendu enregistré comme nouvelle version ;
  - **T13s** (nouvelle) : serveur ONLYOFFICE ou Collabora fourni avec le produit, au choix de l'administrateur (T13s-O,
    T13s-C) ; **T13m** (nouvelle) : Microsoft 365 comme serveur existant, seulement après vérification à la source ;
  - **T11 inchangée** : la présence en direct reste le défaut et le repli ; la coédition dans Word de bureau suppose
    OneDrive ou SharePoint (SharePoint Server sur site compris) [S] et reste hors de T11 et de T13 ;
  - faits nouveaux (§1.3 octies) : ONLYOFFICE Docs pour Windows annonce Windows Server 2016 ou plus récent [S] ; aucun
    serveur Collabora Online natif pour Windows n'a été trouvé [S] ; Docker Desktop est payant pour les administrations et
    les grandes organisations [S] ; images de conteneur : 899,7 Mo (ONLYOFFICE) et 468 Mo (Collabora CODE, « suitable for
    home use ») [V, Docker Hub] ;
  - défauts de l'annexe H qui touchent ces sections traités (référence §5 de la note T12, ordre `uc08-E2` → T0n,
    « prête en série ») ; les quatre défauts de T3a sont laissés à la tranche en construction (section finale).
- **Ce que la v13 changeait** (historique, réponses à la relecture de la v12, §13) :
  - **T3a refaite** (défaut majeur). Le dépôt est ouvert à toute permission d'écriture qui peut atteindre le projet,
    **règle comprise et non évaluée** (`accountWritesInProject`, sur-approximation voulue) ; un `403 no_write_access` n'est
    plus lu comme un jeton refusé, mais **l'opération qui porte le contenu refusé reste retenue**, comme à la tête : jamais
    une opération acceptée sans son contenu (règle du contrat, `capture.ts:231-233`), même si la fonction se trompe ou si un
    chemin d'écriture hors des rôles s'ajoute ; le bilan dit le vrai motif. Le « choix (ii) » (lecture restreinte aux
    contenus désignés) est **retiré** : il privait un lecteur en retard (L4.7b D1) ; la lecture d'un compte partiel reste
    à T5. Essais réécrits avec un écrivain des seules réunions et une permission à règle (cas de la sonde du relecteur).
  - **T1c** (mineurs) : clé de changement paramétrée (`phases.assignRole` → `roles.<roleKey>`) ; normalisation (`trim`)
    prise en compte, avec l'essai (16b) (iv) ; `documents.importFile` est `local-path` et l'essai de structure (20) classe
    les méthodes d'écriture des modules sans `replication` ; échec du rejeu d'une écriture marquée `effect_absent` : marque
    gardée, échec consigné et présenté (essai (16i)).
  - **T2c** : l'essai (10) ne pouvait pas échouer avant T3 : il devient un essai de non-régression, hors des essais
    comptés ; les lieux du refus sont décrits en trois fonctions et quatre gestes, partout pareil.
  - **T12 intégrée** (`f0a70fff`) ; la conséquence que sa note présente pour D-SD-7 devient la question Q-SD-17 (§4.4).
  - **Passe interrompue de l'après-midi** (en-tête, §1.5, §3.2) relue : la mention « T12 en cours » est remplacée par
    « intégrée » ; les fiches `assistants-projet-admin` v8 et `connecteurs-familles` v12 sont approuvées (`337d1507`) ;
    `cf-CF0` et `cf-E1b` sont lancées ; l'ordre « T1c d'abord sur `catalog.ts` » est gardé, et le registre l'impose déjà
    (« jamais en même temps que `sd-T1c` »).
- **Ce que la v12 changeait** (historique, §12) : décisions du 19 octobre appliquées (T2c, gardes de D-SD-15 B, règle de
  D-SD-16 A) ; dossier de récupération limité aux clés réellement écrites ; écritures « ancien nœud » jamais rejouées au
  réalignement ; faits des lignes figées corrigés ; méthodes propres au poste appelées en imbriqué ; droits `always` du
  dossier.
- **Découpage** (v18.1) : intégrées : T1, T1b (à corriger par T1c), T6, **T6b**, **T2b**, **T12**, **T3a**
  (`7129ee55`), **T2c** (`dd69c3ab`), **T12b** (`128724b4` ; documentaire, sans objet pour la construction depuis
  Q-SD-22) et **T3a-f** (`fdb6bc69` ; registre encore « prévu », §3.5 demande 12) ; des fiches voisines, `cf-CF0`,
  `cf-E1b`, `ap-T0`, `ap-T17` (`bdf95890`), `uc08-E2-b` et `uc08-FRR` (`45794a5`) ; **en construction** : T1c (reprise
  depuis `2bed432`, non livrée) ; **retirée** : T13s (T13s-O, T13s-C ; Q-SD-22, REV-EQ-1) ; **nouvelle** : `sd-FUITE-PC` ;
  **à chiffrer** (étape 3 du plan de reprise, aucune estimation ici) : `sd-SRV-VERIF`, `sd-ECRIT-COPIE`,
  `sd-PC-COLLEGUE`, `sd-JETON-PC`, `sd-HEBERGE`, `sd-CERT`, `sd-DOC-ECRAN`, première version allégée des documents en
  équipe ; à construire : T1d, T0, T0k, T0p, T0r, T0n, T0j, T0m, T6r, T2, T3+T3v, T3b, T3c, T3d, T3e, T9, T11, T4, T4p,
  T5, T7, T8, T13, T13m, T10 (et T1s, si la coordination en fait une tranche). Aucune tranche n'attend une question au
  propriétaire ; **T13 attend l'avis juridique** sur le lien entre le connecteur et un serveur AGPL (condition humaine ;
  T13m n'en dépend que par T13) et des tranches non construites ; `sd-SRV-VERIF` et `sd-ECRIT-COPIE` attendent la
  validation de leur chiffrage par le propriétaire (plan de reprise, (e) 4).
- **Ordre de la session** (§3.3, v18.1) : (1) **T1c**, en construction (reprise depuis `2bed432`) : elle est la
  suivante sur `catalog.ts` et `access.test.ts` (`ap-T17` intégrée `bdf95890` ; registre à `976bcdce`, l. 574) et la
  première sur `recovery-fields.ts` (l. 578) ; elle est **livrée** après sa relecture hostile, et seulement quand
  `sd-T3a-f` est marquée « intégré » au registre avec son empreinte (O-20 ; fusion `fdb6bc69` faite [V], marque à écrire,
  demande 12) ; couplage d'essais de réalignement avec `cf-E1b` ; (2) **chiffrage** des tranches à chiffrer (étape 3 du
  plan de reprise), rendu à la coordination et validé par le propriétaire ; (3) **`sd-FUITE-PC`**, après son moment A et
  son tour sur `documents/service.ts` (ordre proposé : `uc08-REGEN` → `sd-FUITE-PC`, demande 13) ; (4) **`sd-SRV-VERIF`**
  (serveur qui vérifie tout), après la validation de son chiffrage ; puis la suite du §3.2.
- **Taille** [H] : **128 à 185** cycles restants (§6, somme refaite par script ; v18 : 135 à 197 ; T13s retirée,
  T13 réécrite, `sd-FUITE-PC` ajoutée) ; hors total : les tranches à chiffrer, T13m, T1s, la recette Windows et l'essai
  à deux vrais PC.

---

## 1. État réel vérifié

### 1.1 Textes qui s'appliquent

| Source | Texte | Nature |
|---|---|---|
| R-03 (REP-20260927-2200) | « les membres d'une équipe doivent travailler sur le même espace depuis plusieurs ordinateurs » ; « Conserve l'autonomie hors ligne et la non-dépendance à un abonnement comme principes déjà exprimés » | [D] |
| R-03 (REP-20260927-2203) | « Concevoir comptes, rôles, synchronisation, travail hors ligne et conflits en conséquence » | [D] |
| UC-42, révision du 2026-09-27 | « la version diffusée comprend le travail d'équipe (même espace depuis plusieurs ordinateurs, comptes, rôles, synchronisation, hors ligne, conflits) » | [D] |
| UC-27 (`USE_CASES.md:50`) | « Une version validée demeure consultable ; la nouvelle version ne remplace pas silencieusement l'ancienne. » ; R-07 : « aucun cycle documentaire imposé (un cycle n'existe que si la méthode en déclare un) » | [D] |
| UC-26 (R-02) | « la modification d'un fichier reste faite dans l'éditeur du poste » | [D] |
| R-14 (`REP-20260927-2150-R-14.md:10`) | « R-14 : restaurer comme copie ; aucune purge automatique sans choix explicite. » La justification (l. 13) parle des sauvegardes : « aucune purge automatique des sauvegardes sans choix explicite » | [D] |
| R-16 | « aucun modèle utilisateur n'est retiré automatiquement quand un catalogue évolue » | [D] |
| R-48 (`REP-20261004-2330-R-48.md:13`) | Question : « acceptez-vous que le titre et la date soient enregistrés sur les postes de toute l'équipe, cachés à l'écran ? » ; réponse : « Je refuse » ; « chaque poste ne reçoit que les projets qu'il peut lire » | [D] |
| R-48, Q-5 (question de l'ADR-K11 v3, `K-collaboration.md:9616`, présentée le 2026-10-05) | « **Perte d'accès** : acceptez-vous qu'un poste **hors ligne** garde ses copies jusqu'à sa reconnexion ? » ; réponse : « j'accepte » (`REP-20261005-0900-R-48-choix.md:28`) | [D] |
| R-48, Q-16, Q-1, Q-10, Q-14 | « j'accepte ; enregistrements personnels effacés de son ordinateur » ; « non (seulement les membres du projet) » ; « (ii) seulement sa partie, en lecture seule » ; « le compte rendu entier » ; « il voit aussi les décisions et actions créées par la réunion dans le projet » | [D] |
| R-51 (l. 14-15) | « Me suit partout » ; « Proposer, jamais imposer » | [D] |
| CTRL-5 (`CLAUDE.md`, 2026-09-27) | « chaque fonction a un seul responsable, inscrit au registre » | [D] |
| Garde-fous (`ARCHITECTURE_GUARDRAILS.md:19, 21`) | « Une divergence entre sources est visible et arbitrable. Une synchronisation ne choisit pas automatiquement quelle vérité métier écraser. » | [D] |
| `COLLABORATION.md` §5 et §6 « (proposition) » | « une version de document reste en ajout seul » ; « Deux nouvelles versions d'un même document → Deux versions conservées, divergence signalée » ; « la publication d'une version [de méthode] exige la connexion au point » | [C] |
| ADR-K11 v4 §B.5 (`K-collaboration.md:10227-10233`, écrite à 09:19Z, après la réponse) | « des écritures faites hors ligne sur un projet dont l'accès a été retiré ne sont jamais transmises : elles restent au journal, avec leur motif » | [C], lecture de K |
| Règle « le point fait foi » (MC34-M-3 ; ADR-K11 §A.3, `K-collaboration.md:8881-8884`) | « en rejeu reçu (`replaySource === 'received'`), les gestionnaires d'accès (K) ne contrôlent plus l'existence locale d'un projet ou d'un objet cité. Le point l'a déjà fait, avec le même code. » ; « Les contrôles restent entiers à l'origine et au point. » | [C] |
| Rejeu reçu refusé (`K-collaboration.md:4592-4597`) | « consigné `failed`, compté au bilan […] annoncé en tête du journal, avertissement « Écart avec le point » […] Rien n'est corrigé ni renvoyé automatiquement. » | [C] |
| Accord de K sur l'ADR-U1 §5 (`K-collaboration.md:10839-10842`) | « préférences personnelles « dernière écriture acceptée par le point gagne » : **admis**, à condition que `ui.setPreferences` ne contrôle **aucune révision au rejeu** (rejeu identique partout) et que le poste qui perd soit prévenu par la notification de l'option A » | [C] |
| Surface invité (`access/reach.ts:114-122`) | `GUEST_READ_METHODS` comprend `documents.get`, `pathToOpen`, `exportPdf`, `previewPdf`, `previewFile` | [C] |
| Registre (`REGISTRE_RESPONSABILITES.md:359`, commit `0b031dad`) | T1 et T6 lancés comme « tranches sans décision du propriétaire en attente » | [C], classement de la coordination ; il ne cite ni D-SD-0 ni `STATUS.md:96` |
| Registre (l. 405-410, `c502f493`) | `realign-magasin-sauvegardes` : « tranche T1b de la fiche `sync-documents` » ; `sync/realign.ts`, `sync/station.ts`, essais nouveaux ; « pas `sync/service.ts` » | [C] |
| `STATUS.md:96` (tête `4a291a08`) | Décisions listées : « synchronisation des documents, finances, portefeuille, imports et packs ou limite écrite (UC-42) » ; « borne de 50 Mo d'une version modifiée hors application (UC-26, UC-27 ; levée en usage individuel le 2026-10-19, décision D-SD-5) » ; « refus répété d'un `.one` modifié illisible (UC-26) » | [D] répondu : D-SD-0 A et D-SD-5 (§4.1). D-SD-14 A (§4.2) traite un `.one` **trop gros pour le lecteur** ; le « refus répété d'un `.one` modifié **illisible** » est une autre décision listée, hors de cette fiche [O, §4.3 point 6]. La ligne est à mettre à jour par COORD à l'intégration de T2c [C] |
| Question D-SD-12 (`DECISIONS_A_PRENDRE.md`, l. 208-216) | « Nouvelle version ou publication d'un modèle hors ligne. Sous les deux options, publication et abandon ne sont écrits sur le poste qu'au retour du point (R-ECR-5). » ; option A : « Comme les documents : en attente, numéro au point, versions parallèles » ; option B : « Connexion au point exigée » | [D] pour la question ; la réponse du propriétaire est citée au §4.1 |
| Arbitrages du 18 octobre 2026 | `docs/DECISIONS.md`, section « Arbitrages du propriétaire — 18 octobre 2026 » : D-SD-0 à D-SD-13, I-1 à I-5, et les décisions d'UC-08, de connecteurs et d'assistants qui touchent cette fiche | [D], citées mot pour mot au §4.1 |
| Questions D-SD-14 à D-SD-16 (`DECISIONS_A_PRENDRE.md`, l. 774-803) | Posées par la v11 avec leurs options et une recommandation [P] (A, B, A) | [D] pour la question ; les réponses sont citées au §4.2 |
| Arbitrages du 19 octobre 2026 | `docs/DECISIONS.md`, section « Arbitrages du propriétaire — 19 octobre 2026 » (l. 148-169) : D-SD-14 A, D-SD-15 B, D-SD-16 A, et Q-RO, Q-PART, Q-DOC, Q-COPY, Q-DES, Q-VIS, Q-ACC-W, D-AP-1, D-AP-2, Q-CF-A à Q-CF-E | [D], citées mot pour mot au §4.2 avec leur effet |

### 1.2 Ce qui existe (références remises à la tête `4a291a08`, identique à `fcb702ee` pour `src/`)

**v17** : les rangées « Dépôt », « Refus au dépôt » et « `.one` de plus de 16 Mio (T2c) » décrivent la tête d'avant
T3a et T2c ; ces deux tranches sont intégrées (`7129ee55`, `dd69c3ab`) et leur
état à `28479a52` est au §1.3 nonies. Les autres numéros de ligne de `sync/service.ts`, `access/service.ts`,
`authority.ts`, `sync/contents.ts` et `documents/{index,one,service}.ts` ont pu bouger : chaque tranche les relit (P-8).

| Élément | Fichier:ligne | Constat |
|---|---|---|
| Déclaration de Documents | `documents/index.ts:198-207` | Portées seulement ; aucune `replication`. Modèles : portée `workspace` [V] |
| Schéma | `documents/migrations.ts:4-117` | `document_versions` : `UNIQUE (document_id, version)`, `relative_path UNIQUE`, ni mise à jour ni suppression ; version de modèle publiée figée par déclencheur (`:48-53`) ; `document_templates` : `updated_at`, `updated_by` communs à toutes les clés, `archived_at` ; `document_details` : `archived_at`, `archived_by`, aucune colonne `updated_*` [V] |
| **Colonne mixte** | `documents/service.ts:774, 1166-1167, 1483, 2234-2235` | L'état archivé **est** `archived_at !== null` (modèle `:774`, document `:1483`). La même colonne porte l'heure de l'archivage ; `archived_by` son auteur [V] |
| Numéro de version | `documents/service.ts:1572-1575` | `MAX(version) + 1` lu localement [V] |
| Version validée | `documents/service.ts:1529-1544` | Pour chaque `transitioned` vers « terminé » : version de plus haut numéro dont `created_at <= e.at` [V, sonde S4] |
| Archivage d'un document | `documents/service.ts:2222-2237` | Relit la copie de travail avant sa transaction (`:2226`) ; `assertWritable` (`:2225, 2230`) ; fichier géré exigé (`:2231-2233`) ; **sort tôt sur valeur égale** (`:2234`) ; pose `archived_at`/`archived_by` (`:2235`) [V] |
| Écritures de modèle | `documents/service.ts:1060-1090, 1148-1172` | `associateTemplate` sort tôt (`:1064`), puis deux contrôles qui ne protègent qu'un changement : modèle de bibliothèque (`:1065-1067`), versions publiées (`:1068-1070`). `dissociateTemplate` sort tôt (`:1082`), contrôle des versions publiées (`:1083-1085`). `updateTemplate` : `archived_at` écrit seulement si la valeur change (`:1166-1167`), sortie (`:1170`). Toutes appellent `touchTemplate`, qui écrit `updated_at`/`updated_by` sans condition (`:1150-1152`) [V] |
| **Contrôles de l'état des modèles** | `documents/service.ts:886-889, 1125-1132, 1180, 1230-1234, 1269, 1688` | `checkAssociation` lit le catalogue des méthodes (`:886-889`). Nouvelle version : modèle archivé (`:1125`), brouillon déjà présent (`:1127-1129`), format (`:1132`). `setBindings` : brouillon exigé (`:1180`). Publication : brouillon (`:1230`), archivé (`:1232`), association (`:1233`), validation des correspondances sur la base locale (`:1234`). Abandon : brouillon (`:1269`), puis fichier retiré du disque (`removeQuietly`). Génération : modèle archivé (`:1688`). `scope` n'est jamais modifié après la création [V, `grep`] |
| Usage à l'écran | `TemplateView.tsx:220, 369, 439, 441, 578, 583` | `setBindings`, `associateTemplate`, `dissociateTemplate`, archiver/restaurer (`updateTemplate`, seul appel), publier, abandonner : tous à l'écran [V, `grep`] |
| Événements des documents | `documents/service.ts:659-661` | `record(…)` n'écrit **aucun `changes`** ; les 10 événements de modèle ont `projectId` nul [V] |
| Heure des écritures | `workspace/session.ts:127-129, 136, 280` | Hors rejeu, `now()` relit l'horloge à chaque appel ; l'heure de l'opération (`at`) est relue après le gestionnaire ; `clockNow()` rend toujours l'horloge. Au rejeu, `now()` rend `at` [V, sonde H4] |
| Méthodes non captées | `core/contracts/capture.ts:55` ; `recordings/index.ts:107` ; `api/dispatcher.ts:66-76, 201, 215, 245` | `sync.*`, `backup.*`, `workspace.*`… : méthodes du poste ; un paramètre chemin local rend la méthode non capturable (`:70`) ; `recordings.*` : déclarées non captées. La raison est posée à l'ouverture de l'opération (`:215`). **Un appel imbriqué non capturable rend ensuite toute l'opération non captée** (`:245`) [V] |
| **Appel imbriqué** | `api/dispatcher.ts:203-206` ; `workspace/session.ts:264-270` ; `sync/service.ts:3757` | Un appel imbriqué **rejoint l'opération de l'appel parent** : une méthode locale (non captée) ne peut pas produire une opération captée par `app.call`. Une transaction n'est signalée à la capture que si elle écrit l'historique ou des lignes. Précédent de K pour une écriture d'arbitrage : `journalResolution` inscrit lui-même l'opération au journal [V] |
| Crochet de capture | `modules/types.ts:200-204` ; `sync/index.ts:401-412` ; `sync/service.ts:579, 1203` | `CaptureHook` : `onTransaction`, `onCallEnd`, aucun `journals`. Le module `sync` journalise si le poste est inscrit, ou si l'espace est d'équipe avec un point (`:1203`) ; `isTeam()` est privée (`:579`). Aucun module ne sait aujourd'hui s'il est capté en équipe [V] |
| Mesures faites avec `now()` | `sync/service.ts:2785` ; `recordings/service.ts:627-628, 759` | Décalage d'horloge mesuré dans `syncNow` ; temps actif et fenêtre de pause d'une capture [V] |
| Historique | `core/migrations.ts:131-144` ; `session.ts:353-372` | `events` ne porte pas l'identifiant de l'opération ; `events` est « reproduit » par le rejeu (`core/index.ts:29`), hors des empreintes (`concordance.ts:37-45`) [V] |
| Portée des événements | `core/index.ts:56` ; `sync/scopes.ts:160` | `events` : portée projet par `project_id` ; une valeur nulle donne la portée espace [V] |
| Rôles de projet | `core/phases.ts:195-215` ; `core/migrations.ts:286` ; `core/projects.ts:308-316` | `role_assignments` est une colonne de la table **`projects`** (objet du noyau, qui porte `updated_at`, `updated_by`, `rev`). `assignRole` y écrit `JSON.stringify` dans l'ordre d'insertion, sans toucher `updated_*` ni `rev`, et sort sur valeur égale (`:207`). L'événement `role_assigned` porte `changes: roles.<clé>` [V, tête `dfacd919` ; corrige la v7, qui la plaçait dans `project_phases`] |
| Fiche du projet | `core/projects.ts:186-190, 282-283, 305, 308-316` ; `core/phases.ts:323, 351, 400-401, 411, 427-430` ; `core/project-migration.ts:67, 132, 207, 239` | `assertWritable` : `FORBIDDEN` « Ce projet est clôturé ou archivé » si le projet n'est pas actif (`:186-190`, appelé à `:283` par `update`). **Huit méthodes** écrivent la ligne `projects` avec `requireRev(project.rev, params.rev)` puis `rev = rev + 1`, `updated_at`, `updated_by` : `update`, `decide`, `close`, `reopen`, `archive`, `unarchive`, `migrate`, `revertMigration`. `requireRev` est joué à l'appel, au rejeu du point et au rejeu reçu. Le refus `CONFLICT` d'une `rev` périmée n'est classé en conflit par aucune règle (`conflictOfRefusal`, `authority.ts:1104-1123`, ne connaît que `projects.create`) [V, tête] |
| Objets du noyau | `core/items.ts:195, 263, 329, 384, 404` | `create`, `update`, `transition`, `delete`, `restore` jouent `assertWritable` à chaque exécution, rejeu reçu compris [V] |
| **Refus d'un module au point** | `authority.ts:739-774, 1104-1123` | Un refus du gestionnaire au rejeu du point donne un conflit seulement par `conflictOfRefusal` : `FORBIDDEN` → « droit retiré », quelle qu'en soit la cause (`:1118`) ; `IMMUTABLE` pour `items.*`, `CONFLICT` pour `projects.create` ; **aucun conflit** pour un refus `CONFLICT`, `IMMUTABLE`, `VALIDATION` ou `NOT_FOUND` d'un module [V] |
| Refus reçu par le poste | `sync/service.ts:2825-2836` ; `:4157-4167` | L'opération passe `refused`, motif au journal ; conflit enregistré seulement s'il est fourni. L'écriture reste appliquée sur le poste. « Droit retiré » : choix « prendre acte » seul [V] |
| **Rejeu reçu refusé** | `sync/service.ts:2971-2984, 3028, 3896-3906` | Consigné `failed`, compté (« N reçue(s) non appliquée(s) ici »). La liste du journal, qui nourrit l'avertissement « Écart avec le point », est **filtrée par compte** (B-17) : un échec d'une opération d'un autre compte n'est jamais montré au compte choisi [V, sonde pc2] |
| Analyse C4 du point | `authority.ts:820-849`, `:729-736` | Seulement `items.*` et `proposals.create` [V]. Pour un objet sans écriture concurrente d'un autre nœud, `analyze` réécrit la révision de base à celle du point ; les paramètres réécrits sont gardés et distribués (`:736`). **Rien de tel pour la table `projects`** : aucune des huit écritures ni `phases.assignRole` n'y passe (§2.2) |
| Événement de transition | `core/items.ts:369` ; `core/proposals.ts:384` | `transitioned` ; `proposals.accept` écrit le même [V] |
| Arbitrage d'un `transition-invalid` | `sync/index.ts:610-636` (MC18-K-3) | Opération renvoyée seule, sans écriture ni événement local [V] |
| Réalignement d'un objet | `sync/index.ts:562-806` ; `sync/service.ts:3339-3355` | « Garder celle du point » : écritures locales non envoyées, objets du noyau seulement (`realignAsPoint` refuse toute autre méthode) [V] |
| Envoi puis tirage | `sync/service.ts:2653` puis `:2911` | L'envoi précède le tirage. Une opération qui attend son contenu retient les suivantes (`:2721-2723`). Une opération trop grosse passe « locale » sans rien retenir (`:2725-2728`) [V] |
| Retour d'une opération du poste | `sync/service.ts:2934` ; `authority.ts:1403` | Le point sert au poste ses propres opérations ; le poste les saute, sauf marque `at-return` [V] |
| Hors de portée | `sync/realign.ts:851-866` ; `sync/service.ts:2587-2596, 2707-2711` | Une opération en attente d'un projet perdu passe `local` / `out-of-scope` ; elle n'est **jamais** renvoyée, même si l'accès revient [V] |
| Échange du réalignement | `sync/realign.ts:1312-1346` | L'ancienne copie est mise de côté, puis **supprimée entière** après l'échange (`:1336`) [V] |
| Réapplication après réalignement | `sync/service.ts:1819-1868` | Rejoue toutes les opérations en attente : nouveaux événements [V] |
| Report du magasin au réalignement | `sync/realign.ts:585-640` ; `sync/station.ts:339-349` | `planContents` (T1b intégré) reporte les contenus désignés par la copie servie, par une ligne d'un projet gardé, ou par une écriture encore envoyable d'un projet non perdu ; il compte les autres (`contentsDropped`, `contentsUnsentDropped`). L'ancien défaut (« tous les contenus désignés, sans filtre de projet ») est corrigé par T1b [V, tête] |
| Tables propres au poste au réalignement | `sync/realign.ts:956-963` | Ligne d'un projet perdu (`project_id`) non reportée [V] |
| Portée d'une ligne (fil) | `core/sync/protocol.ts:383-388` | `rowScopeSchema` : `workspace`, `project`, `account` seulement [V] |
| Lecteurs de la sorte de portée | voir §2.9 | Admission par **toutes** les portées (`every`) ; **six** lecteurs n'échouent pas au typage si une sorte s'ajoute [V, sonde `grant`] |
| Portée servie | `authority.ts:1395, 1722` ; `sync/service.ts:2303` | `{ accountId, projects }` : aucun droit hors projet [V] |
| Codes des contenus | `core/sync/protocol.ts:79-89` | `no_write_access` existe ; `no_read_access` n'existe pas [V] |
| Lecture d'un contenu | `authority.ts:2221-2262` | Servi à un lecteur du projet s'il est au magasin pour ce projet, qu'une ligne le désigne ou non (`:2245`), ou à l'invité d'une réunion dont une pièce jointe le désigne (`:2229-2241`) ; `GET` et `HEAD` partagent ce code (`HEAD` : `:2255-2259`). Un contenu déposé avant le retrait de sa pièce reste servi au lecteur en retard, exprès (`sync/contents.ts:548-551`, L4.7b D1 ; essai `sync-fichiers-introuvables.test.ts:108`) [V] |
| Dépôt | `authority.ts:2206` ; `access/service.ts:685-688` | `PUT` exige `accountWritesProject` : décision `items.create` sur `{ projectId }`, sans type, objet ni sujet ; une portée type ou objet ne couvre pas (`core/access/decision.ts:58-61`), une permission à règle est écartée (`:229-232`) [V] |
| Refus au dépôt | `sync/contents.ts:104, 610-619, 640-642` ; `sync/service.ts:2714-2723, 3040` | `401` et `403` lus comme « jeton refusé » : `HEAD` suivants arrêtés, opération retenue avec les suivantes, bilan « jeton refusé … copies masquées » [V] |
| Présence du contenu avant acceptation | `core/contracts/capture.ts:231-233` ; `meetings/service.ts:930-947` | Règle écrite : « `sync` garantit la présence du contenu au point avant d'y faire accepter l'opération » ; au rejeu, la pièce jointe est écrite même sans fichier (L4.7b) [V] |
| Colonne `reason` | `sync/service.ts:569, 1320, 1972, 3137, 3518` | Écrasée par `old-node` ou `not-registered` [V] |
| Relevé hors application | `documents/service.ts:1974-2024` ; `DocumentsTab.tsx:81-89` | Compare à la dernière version ; à chaque retour du focus [V] |
| Résultats documentaires | `contracts/api/documents.ts:693-698, 714, 717, 719` | `generate` → `version: DocumentVersion` ; `syncExternal` → `version: number` [V] |
| `applyDivergence` | `documents/service.ts:2447-2639` | Relit la version, vérifie les droits de lecture des objets désignés, puis écrit `projects.update` ou `items.update` par `runServiceOperation` (`:2354`, appels `:2363-2365` et `:2370-2371`), puis l'événement `documents.divergence_applied` (`:2376`) [V, tête] |
| Lecture d'un modèle | `access/catalog.ts:272-273` ; `core/access/decision.ts:150-174, 238` | `getTemplate` en `anyScope` [V] |
| Restauration comme copie | `backup/archive.ts:749-783` ; `sync/service.ts:566-570, 3893` | Opérations « ancien nœud », renvoyables après inscription [V] |
| Invités | `meetings/guests.ts:25-43` ; `authority.ts:2238` | `guestsOf` reçoit l'identifiant de la version, pas du document [V] |
| Bornes | `protocol.ts:76, 141, 171` ; `server.ts:273` ; `sync/service.ts:3999, 2725-2728` | 128 Mio ; ≤ 10 000 ; `entityId` ≤ 64 ; corps 8 Mo ; opération > 4 Mio jamais envoyée [V] |
| **Taille d'un document** (T2b intégrée, `27160be4`) | `documents/package.ts:23, 29, 35, 38` ; `documents/service.ts:360, 498-503` ; `documents/readers.ts:54-55`, `odt.ts:122-127`, `rtf.ts:29-30`, `converter.ts:40, 46`, `conversions.ts:185-187` | En usage individuel, aucune taille maximale d'un document : copie en flux (`copyToNewFile`, `service.ts:360`). `READ_TOOL_MAX_BYTES` (50 Mio, `package.ts:23`) n'est plus que la capacité des outils de lecture ; au-delà, le document est accepté sans texte ni aperçu (`capacityNote`, `service.ts:498-503` ; message `PREVIEW_TOO_LARGE`, `package.ts:38`) ; le paquet qui se décompresse démesurément reste refusé (`PACKAGE_EXPANDED_MAX_BYTES`, 200 Mio, `package.ts:29`) [V, tête] |
| **`.one` de plus de 16 Mio** (T2c) | `documents/one.ts:34-44` ; `documents/index.ts:131, 145, 167` ; `documents/service.ts:517-541, 1630, 1652, 1800-1813, 2107-2140` ; `core/documents/one.ts:12` ; essai `tests/integration/documents-sans-borne.test.ts:480-511` | Le lecteur confiné reçoit les octets par l'entrée standard, bornés à 16 Mio (`MAX_ONE_INPUT_BYTES`). Au-delà, l'import et la nouvelle version sont refusés à la capture (`snapshotOne`, `one.ts:36`, appelé par `index.ts:131, 145`), le relevé d'une copie de travail aussi (`readOneCopy`, `service.ts:517-541`), et un appel direct du service avec des octets préparés (`service.ts:1803-1809`) ; l'aperçu passe par la même capture (`index.ts:167`). Message qui dit la cause ; aucun document créé. Contraire à D-SD-14 A [V, tête] |
| Bornes du transport | `core/sync/protocol.ts:68, 76` | `SHARED_CONTENT_MAX_BYTES` = 4 Mio (contenus partagés) ; `CONTENT_MAX_BYTES` = 128 Mio (fichiers gérés) [V, tête] |
| Travail non accepté au réalignement | `sync/realign.ts:585-640` (T1b intégré), `:851-880`, `:927-946`, `:1336` | (1) `planContents` ne reporte pas le contenu d'une écriture non acceptée d'un projet perdu : `contentsDropped` et `contentsUnsentDropped`. (2) Le journal `sync_ops` est reporté ; les opérations en attente d'un projet perdu passent `local` / `out-of-scope` et ne sont pas réappliquées : **seul leur effet sur les tables répliquées disparaît** (objets, réunions, finance, rôles), la copie préparée reprenant l'état servi. (3) `sync_conflicts` et `sync_divergences` des projets perdus sont retirés (`conflictsDropped`, `divergencesDropped`) ; ceux d'un projet gardé sont reportés, **mais la valeur du poste qu'ils décrivent (écriture refusée, valeur « prise en acte ») est remplacée par l'état servi**. La copie d'origine est ensuite supprimée (`:1336`). D-SD-9 A écarte ces retraits sans choix de la personne [V, lecture, tête] |
| Appelants de `assertWritable` et lectures du statut d'un projet | 48 relevés (§0), définition `core/projects.ts:186` | **Modules avec `replication`, méthodes captées** : noyau `core/items.ts:195, 263, 329, 384, 404` ; `core/phases.ts:191, 244, 324` ; `core/links.ts:127, 167` ; `core/proposals.ts:138, 421` ; `core/baselines.ts:58` ; `core/projects.ts:283` ; `meetings/service.ts:253, 511, 1111, 1132` ; `finance/service.ts:104`. **Modules avec `replication`, méthodes déclarées non captées** : `connectors/service.ts:750, 807` ; `connectors/mail-service.ts:158, 262` ; `providers/service.ts:664`. **Modules sans `replication`** (méthodes `undeclared`, jamais captées ni rejouées) : `imports/service.ts:592, 1061` ; `documents/service.ts:1427, 1697, 1842, 2225, 2230`. **Contrôles du statut dans une écriture captée** : `core/phases.ts:401` (`close`), `:428` (`setStatus`), `core/project-migration.ts:57` (`migrate`). **Lectures du statut hors écriture captée** : `core/phases.ts:147, 388, 391` (aperçus), `meetings/service.ts:478-479`, `connectors/service.ts:988, 1212`, `imports/service.ts:489, 860`, `documents/service.ts:2010, 2108, 2177, 2435`, et la définition `core/projects.ts:187` [V, `grep`, tête] |
| Règle d'entité de `supersededEqualWrite` | `sync-server/authority.ts:951-963, 965-970, 2647-2653` ; `modules/types.ts:335-349, 361` | T6 intégré (quatrième tour) : refus d'une saisie égale dès qu'un autre nœud a écrit **quoi que ce soit** sur l'entité depuis la base (`index.rowsFor(w.entityId, op.baseSeq)`) ; ignore `items.*` et `proposals.*`. **T6b intégrée** (`d7bd07e2`) : `ReplicationDeclaration.writeForms`, forme **par genre d'entité** (`types.ts:349`, `WriteForm` `:361`) ; une écriture égale d'un genre déclaré `'P'` n'est jamais jugée par la règle d'entité (`authority.ts:954-955`) ; un genre déclaré sous deux formes n'en a aucune (`portFormKindsOf`, `:2647`). Aucune table réelle n'est déclarée. CA-14 tenu pour le mécanisme (§2.17) [V, tête ; essai `tests/integration/sync-forme-p-egale.test.ts:190-227`] |
| **Changements de l'auteur au journal** (v12) | `sync/index.ts:120` ; `sync/service.ts:1211-1225, 1242-1257` ; `core/items.ts:169, 268, 273-277` ; `core/projects.ts:298-304` | `sync_ops.changes` garde, pour une opération qui vise une entité par `params.id` (ou une seule entité qui n'est pas un objet), les `{ key, before, after }` de l'événement écrit par la transaction ; `null` sinon. `items.update` et `projects.update` n'y mettent que les clés changées ; une clé calculée par formule y figure (`items.ts:268, 276`) mais n'est jamais dans les paramètres (`rejectComputed`, `:169`) [V, tête] |
| **Écrans qui renvoient des valeurs inchangées** (v12) | `renderer/features/projects/ItemEditor.tsx:166-174` ; `renderer/features/projects/ProjectSheet.tsx:43-47` | `items.update` reçoit toujours `title: currentTitle` (seul `fields` est un écart, `:166-171`) ; `projects.update` reçoit toujours `name`, `code` et `description` (seul `fields` est un écart, `:43-46`) [V, tête] |
| **Appel imbriqué d'une méthode non capturable** (v12) | `api/dispatcher.ts:200-203, 243-245` ; `app/backend-app.ts:164-168` ; `packs/service.ts:154` | La raison d'un appel est calculée à chaque appel (`:201`) ; un appel imbriqué qui a une raison rend toute l'opération non capturable, sauf `undeclared` sans écriture (`:245`). La politique de capture ne connaît que `declaredModules`, `uncaptured`, `external` (`backend-app.ts:164-168`). `packs.create` appelle `documents.getTemplate` en imbriqué ; `packs` n'a pas de `replication` aujourd'hui (méthodes `undeclared`) [V, tête] |
| **Droits des méthodes du poste** (v12) | `core/access/catalog.ts:87, 538-542, 555-559, 638-640` ; `tests/unit/access.test.ts:80-108` | `sync.journal` et `sync.conflicts` sont `always`, motif « même après un retrait de droits » ; une méthode sans précision prend la règle par défaut : écriture, portée espace ; le nombre de méthodes `always` est plafonné à 61 par un essai qui exige un motif [V, tête] |
| **Restauration comme copie et doublons** (v12) | `sync/service.ts:558-570, 1972, 3137, 2583-2601, 2804, 2931-2934` ; `sync-server/authority.ts:689-700` | Une copie restaurée passe ses opérations en attente « ancien nœud » ; le dossier d'origine a pu les envoyer. Le renvoi explicite les remet « à envoyer » (`:2599`) ; le point rend `duplicate` pour une opération déjà reçue, sans la rejouer, avec son issue d'origine (`original`) ; le poste lit `duplicate` d'origine `applied` comme acceptée (`:2804`) ; le retour d'une opération du poste est sauté, sauf marque `at-return` (`:2931-2934`) [V, tête] |
| **Clés étrangères vers les modèles** | `documents/migrations.ts:59, 78` ; `db/sqlite.ts:62` ; `sync/reduced.ts:251-254` ; `sync/realign.ts:993-1003` ; `workspace/integrity.ts:15-16` | `document_details.template_id` et `document_versions.template_version_id` désignent les tables de modèles. `foreign_keys = ON` : une insertion qui désigne un modèle absent échoue. Une rupture refuse l'état réduit, refuse le réalignement (hors tables propres au poste) et rend l'espace `WORKSPACE_INVALID` à l'ouverture [V, tête] |
| **Règle P31-6** | `core/sync/journal.ts:33-40` ; `sync/service.ts:1308-1316` | Une opération de plus d'une transaction reste `local / multi-transaction`, jamais envoyée. Une opération non captée est inscrite `local` avec sa raison, sauf `station` et `outside-call` (état final nul : ligne retirée) [V, tête] |
| Paramètres des méthodes documentaires | `core/contracts/api/documents.ts:616-624, 626-635, 636, 649, 659, 662` | `importFile` et `importVersion` ont `sourcePath` (chemin local : non capturables). `generate`, `syncExternal`, `setArchived` et `applyDivergence` n'en ont pas : ils deviennent capturables dès que le module déclare une `replication` [V, tête] |
| Événement de génération | `documents/service.ts:1767-1774` | Le résumé de `generated` nomme le modèle ; les événements d'un document sont de portée projet [V, tête] |
| **Lignes figées du noyau et des réunions** (v11) | `core/migrations.ts:208-212, 221-235` ; `meetings/migrations.ts:85-93` ; `core/phases.ts:277-293, 336, 410` ; `core/baselines.ts:74-87` ; `meetings/service.ts:1340-1362` | `milestone_decisions` : « Une décision de jalon est un enregistrement officiel : ni modification ni suppression » (déclencheurs `no_update`, `no_delete`). `project_baselines` : `UNIQUE (project_id, number)`, `no_update`, `no_delete`. `meeting_minutes` : `UNIQUE (meeting_id, version)`, « compte rendu publié », ni modification ni suppression. `decide` et `close` insèrent la décision par `recordDecision` dans la transaction de l'appel ; `capture` calcule `MAX(number) + 1` et l'instantané (objets, jalons, budget) sur l'état local ; `publishMinutes` calcule `version = last + 1` et lit le brouillon local ; une seconde version exige un motif (`meetings/service.ts:1349-1351`). Les seules suppressions sous déclencheur levé se font dans une **copie de préparation** (`realign.ts:1011-1017`, `station.ts:131-136`) [V, tête]. **Effets sondés par le relecteur de la v11** (annexe F, majeur 3 ; `chain({audit:true})` de `sync-capacites-equipe.test.ts`, tête `dfacd919`, fichiers inchangés depuis) : (1) A et B capturent chacun une référence hors ligne : `receivedFailed` = 0 aux trois synchronisations ; le point et A ont RA = 2, RB = 3, B a RB = 2, RA = 3 ; seule `project_baselines` diffère : le même numéro désigne deux références différentes, **en silence** (le rejeu reçu recalcule `MAX(number) + 1` sur le poste) ; (2) comptes rendus publiés en concurrence : la publication de B est refusée au point (VALIDATION « Indiquez le motif de la correction ») ; celle de A échoue sur B pour la même raison, après le CONFLICT du brouillon ; 2 `receivedFailed` ; B garde « v1 Lou : Texte de B », l'équipe « v1 Camille : Texte de A » [V du relecteur] |
| **Prérequis d'un jalon** (v11) | `core/contracts/entities.ts:301-307` | `CheckResult.failing: { id, ref, title }[]` : titres d'objets existants du projet [V, tête] |
| **Réapplication après réalignement** (v11) | `sync/service.ts:1819-1868` ; `sync/realign.ts:851-880` ; `:2583-2601` | `reapplyAfterRealign` ne prend que `state = 'pending'` (`:1822`). Une écriture `local` (`too-large`, `multi-transaction`, `declared`, `undeclared`, `local-path`…), `interrupted` ou `refused` n'est ni réappliquée ni gardée : le report la compte seulement (`unreappliedCreations`, `realign.ts:866-871`). Une écriture renvoyable (`old-node`, `not-registered`) d'un projet gardé n'est pas réappliquée ; son renvoi explicite la remet `pending` avec `reason = NULL` (`service.ts:2599`), et son retour est sauté (`:2933-2934`, seule la marque `at-return` l'applique) : son effet manque durablement sur son poste d'origine [V, lecture ; non sondé] |
| **Signalement d'une transaction à la capture** (v11) | `workspace/session.ts:258-270` ; `api/dispatcher.ts:66-76` | Une transaction est signalée dès qu'elle écrit l'historique **ou** change une ligne, table propre au poste comprise. Ordre des raisons : `secret`, `binary`, `station`, `local-path`, `declared`, `external`, `undeclared` [V, tête] |
| **Borne de l'état servi** (v11) | `sync-server/server.ts:107, 277` ; `sync/index.ts:333, 479` ; `sync/service.ts:1514, 4004` ; `authority.ts:552-560` ; `backup/archive.ts:203-235` ; `core/backup/format.ts:130-132` | L'état initial et l'état réduit servis sont des sauvegardes de l'espace du point (`backup.create`), bornées à 1 Gio au point et à la réception (`sync.join`, `snapshot?reduced=1`). Une sauvegarde contient tout `files/` sauf les sauvegardes automatiques [V, tête] |

**Deux défauts de la tête prouvés ici** (code de K et du noyau, sonde `sdv8-tete-projet-clos.test.ts` sur `c502f493`) [V] :
- **pc1** : B change un objet sans tirer ; A clôture le projet et synchronise. Au point, l'écriture de B est refusée
  (`FORBIDDEN` « Ce projet est clôturé ou archivé »). B garde « Titre de B », le point « Préparer le comité »
  (`differingTables` : `items`). Le conflit présenté dit « droit retiré pendant le travail hors ligne » : Lou n'a perdu
  aucun droit. Seul « prendre acte » est offert. Divergence durable.
- **pc2** : A change un objet et synchronise ; B, sans tirer, clôture le projet. La clôture est acceptée au point, après
  la modification de A. Reçue sur B, la modification échoue (`assertWritable`, projet clos **sur B**). Aucun conflit.
  Le journal de B ne la montre pas au compte choisi (Lou : 0 échec listé ; Camille : 1). Divergence durable.
- Ils relèvent de la même classe que le défaut majeur de la relecture (R-ECR-7). Aucun chantier en cours ne les traite.
  Tranche proposée : **T0r** (§3.1).

**État de T6, intégré** (`5b755ca9`, quatrième tour, relecture adversariale « approuvé au quatrième tour » selon le
message du commit ; I-1 A le garde) [V, lecture du code à la tête et du message] :
- détection générique au point des écritures concurrentes d'une entité qui n'est pas un objet (`authority.ts`,
  `core/sync/conflicts.ts`) : conflit `same-field` présenté, « Saisir… », « Prendre acte », « Renvoyer ma saisie » après
  un droit retiré ;
- `setCapacity` déclare l'écriture égale sans événement (`noteUnrecordedWrite`) ; **`supersededEqualWrite`** refuse sans
  conflit une saisie égale concurrente, ce que le propriétaire a gardé (I-5 A : « une saisie égale à la valeur du point,
  concurrente d'une autre écriture de la même capacité, est refusée sans conflit à arbitrer ») ; I-4 A : la ressaisie
  identique par l'API en mode individuel qui change l'heure et l'auteur est une limite acceptée ;
- **contexte figé** (`pinnedParams`, `authority.ts:984`) : le point ajoute à l'opération distribuée les valeurs qu'il a
  relues (unité et période d'une capacité) ; un poste qui reçoit les reprend sans relire son état (R-ECR-7a appliquée
  par T6 à ses deux méthodes) ; seule `finance.setCapacity` est figée aujourd'hui ;
- la règle d'entité de `supersededEqualWrite` (§1.2) est celle que la v7 jugeait incompatible avec la forme P (CA-14) ;
- défauts voisins figés en `it.fails` (réunions, références de base, rôles de projet : RV1, A6) : repris par T6r, T0m.

**État de T6b et de T2b, intégrées le 2026-10-19** [V, `git show --stat`, lecture du code] :
- **T6b** (`d7bd07e2`) : `types.ts` (+26 lignes), `authority.ts` (+32, −2), essai `sync-forme-p-egale.test.ts` ; forme
  déclarée **par genre d'entité** (`writeForms`), et non par module comme la v11 l'écrivait (mineur 6 de sa relecture) ;
  aucun genre réel déclaré ; le port au retour reste à construire (T0p) avant toute déclaration `'P'` réelle
  (commentaire de `types.ts:346-347`) ;
- **T2b** (`27160be4`) : `documents/{service,package,readers,odt,rtf,converter,conversions}.ts`, essais
  `documents-sans-borne.test.ts` (nouveau), `documents-releve-projet.test.ts`, `formats-publisher.test.ts`,
  `docs/STATUS.md`, `docs/guide/08-documents-modeles.md` ; message du commit : « 22 essais rouges à la tête puis verts
  (mémoire mesurée à +2 Mio pour 129 Mio) […] Un .one de plus de 16 Mio reste refusé avec sa cause (D-SD-14 à venir) ».

### 1.3 Essais et sondes exécutés pour la v7

Commandes : `npx vitest run <fichiers>` dans chaque arbre, `TMPDIR=/dev/shm/sdv8/tmp`. Sorties :
`…/sondes-sync-documents-v8/resultats.log`.

1. **Reproduction de la relecture** (`t63m` = T6 tour 3 + `mutation_v6.py` + attendu C10 v5) : `rvw8` (h2), (h2b),
   (h3), (h4) rouges, (h1) vert [V]. Les faits sont ceux du relecteur : h2b : B `method_key` vide et `updated_by` Lou,
   point `test.documents` et Camille, version brouillon sur B ; h4 : publication reçue `FAILED` (IMMUTABLE « Ce modèle
   est archivé ») ; h3 : publication reçue `FAILED` (VALIDATION).
2. **Sondes v7** (`sdv8-refus-modeles.test.ts`) sur `t63m` : `6 failed | 1 passed` — (h2b), (h3), (h4), (h4-inv), (h7),
   (h7b) rouges ; (h1) vert. (h7b) montre un défaut de plus : le point publie les correspondances de B (changées et
   valides), A fige les siennes [V].
3. **Mutation R-ECR v7** (`mutation_v7.py` sur `t63m`, arbre `t7`) : `sonde/` (rv7 ×2, sdv6-recr-modeles ×4,
   sdv6-recr-capacites ×5, sdv7 ×4, rvw8 ×5, sdv8 ×7) + fichiers de T6 : `1 failed | 63 passed | 5 expected fail`. Le seul
   rouge est le témoin d'égalité stricte des déclarations (artefact, déjà présent en v6) [V].
4. **Suites voisines sur `t7`** (12 fichiers, dont `documents.test.ts` en mode individuel) : `184 passed | 4 failed`. Les
   4 sont les témoins « module Documents non capté », comme en v6 [V].
5. **Contre-mutations v7**, chacune sur sa copie, sur sdv8 + rvw8 (12 essais) [V] :
   - contrôles de l'état gardés à la réception (`RECV_CHECKS`) : 7 rouges (h2, h2b ×2, h3 ×2, h4 ×2) ;
   - publication sans les correspondances validées (`NO_PIN_BINDINGS`) : h3 ×2 rouges ;
   - publication sans l'association validée (`NO_PIN_ASSOC`) : h2b ×2 rouges ;
   - point qui ne vérifie pas l'état validé (`NO_POINT_EQUAL`) : h7b rouge ;
   - publication appliquée à l'appel (`NO_RETURN_APPLY`) : h4-inv, h7, h7b rouges ;
   - refus non présenté (`NO_REFUSAL_CONFLICT`) : h2b, h3, h4-inv, h7, h7b rouges.
6. **Variante du relecteur** (`supersededEqualWrite` à l'entité, sémantique du quatrième tour de T6) sur `t7` : (h1) ×2
   et (assoc-2) rouges ; C10 ×2 rouges par l'attendu d'auteur de la forme P ; tout le reste vert [V].
7. **C17 sans l'attendu du refus** (mutation v6 `NO_SUPERSEDED`), trace gardée (`c17-sans-refus.log`) : vert quand
   `identical()` suit le tirage de A ; rouge, état transitoire, s'il est contrôlé avant ce tirage [V].
8. **Tête** : pc1 et pc2 rouges (§1.2) [V].
9. **Toujours valables de la v6** (confirmés par la relecture) : T6 tour 3 seul `42 passed | 5 expected fail` ; mutation
   v6 `51 passed` ; huit contre-mutations v6 ; sorte `grant` : 4 lignes en erreur de typage, **6** lecteurs muets.
10. **Branches non intégrées** (24) : aucune n'ajoute `refusedWrite`, `refused-write`, `pinParams`, `pinnedParams`,
    `designate`, `onOwnReturn`, `capturing()`, `journals?`, `rowScopeAdmits`, `grant`, `noteUnrecordedWrite` ni
    `supersededEqualWrite` [V, `git diff HEAD...<branche>`].

Essais des versions précédentes : annexe A.

### 1.3 bis Ce que la v8 a vérifié

Lecture seule, à la tête `dfacd919`, sans exécuter d'essai [V, lecture et `grep`] : l'état des chantiers (en-tête) ;
`MAX_DOCUMENT_BYTES` ; `planContents` ; `supersededEqualWrite` et `pinnedParams` ; la colonne `role_assignments` de
`projects` ; la ligne CH-40 du registre. Les sondes de la v7 n'ont pas été rejouées ; les trois défauts majeurs de la
relecture de la v7 reposent sur les sondes du relecteur (`rvw9-*.test.ts`, `cat-1.log`, rouges à `c502f493`), non
rejouées [H].

### 1.3 ter Ce que la v9 a vérifié

Tête `dfacd919` [V] :
- **`grep` de `assertWritable`** sur tout `src` : 31 appels (§0). La v8 en avait relevé 26 (tous sauf ceux de
  `connectors` et `providers`) ; `connectors` et `providers` déclarent une `replication`, et `connector_mail_accounts` est une table de
  projet répliquée (`connectors/index.ts:38-42`) dont les méthodes sont aujourd'hui `uncapturedMethods`.
- **Sonde de typage de la sorte `grant`** (copie détachée de la tête sous le dossier de travail de la session, `git
  archive HEAD`, `grant` ajoutée à `rowScopeSchema`, `tsc -p tsconfig.node.json --noEmit`, 5 s) : **4 lignes** en erreur
  (`sync/service.ts:2327` ; `authority.ts:1349, 1501, 1663`), comme à la v6. Les six lecteurs muets sont à la tête :
  `authority.ts:1435, 1521, 2737-2739` ; `sync/service.ts:2161-2162` ; `realign.ts:275-283` ; `access/service.ts:590`.
  `authority.ts:2090` (relevé par la relecture) n'est pas un lecteur de `RowScope` : il lit des copies partielles
  (`c.kind` désigne `project`, `item`, `withdraw`). Le compte « 4 + 6 = 10 » est donc **refait et inchangé**.
- **Cartes de lignes** : voir §0 ; chaque ligne reportée a été contrôlée sur son texte.
- **Chemin d'un modèle `local`** : `stationTables` / `stationFileDirs` / `stationEventKinds` ne quittent jamais le poste
  (`modules/types.ts:271-326` ; retrait à l'état initial du point, `authority.ts:2489-2497`, et à `sync.join`,
  `sync/index.ts:522`) ; les tables propres au poste sans `project_id` sont reportées au réalignement
  (`realign.ts:956-963`) ; un appel imbriqué d'une méthode déclarée non captée rend toute l'opération non captée
  (`api/dispatcher.ts:245`). Précédent : le module `recordings` (`recordings/index.ts:72-108`).
- **Branches** : voir §1.4.

Non rejoué : aucun essai de la fiche (aucun code n'existe).

### 1.3 quater Ce que la v10 a vérifié

Tête `dfacd919`, lecture et `grep`, sans essai exécuté [V] :
- les huit écritures de la ligne `projects`, leur `requireRev` et leur `rev + 1` (§0) ; `analyze` et le chemin des
  paramètres réécrits au point (`authority.ts:729-736, 820-849`) ; `pinnedParams` (`:984-1002`) ;
- les 48 relevés de l'inventaire et l'absence de `replication` de `imports` et `documents` ;
- les clés étrangères des documents vers les modèles et leurs trois contrôles ;
- `finalState` et `journalCallEnd` (P31-6) ; les schémas des méthodes documentaires ;
- l'étape 6 du réalignement et les déclarations propres au poste du module `sync` ;
- le registre : R (CH-40) et DATA (`TECH.integrite-audit`) sont inscrits sur des fichiers de T0, T0r, T0n, T6r et T8
  (la v10 les lisait comme bloquants ; lecture remplacée en v11 par celle du §1.4) ;
- les fiches voisines du même lot (`uc08-visibilite`, `connecteurs-familles`, `assistants-projet-admin`) : fichiers de
  leurs tranches prêtes comparés à ceux de T1c, T2b et T12 (§3.3).

Non exécuté : aucune sonde. Les constats nouveaux de la v10 (clés étrangères en T3, ordre au retour de la ligne
`projects`) sont des raisonnements sur le code [H] ; chacun a un essai qui échoue sans la pièce prévue (T3 (1b), T0n (xvii)).

### 1.3 quinquies Ce que la v11 a vérifié

Tête `dfacd919`, lecture, `grep`, `sed` et `git blame`, sans essai exécuté ni arbre créé [V] :
- `CheckResult.failing` porte des titres (`entities.ts:301-307`) ; l'instantané d'une référence porte objets, jalons et
  budget (`baselines.ts:74-87`) ;
- déclencheurs des tables figées : `core/migrations.ts:208-212, 221-235`, `meetings/migrations.ts:89-92`,
  `documents/migrations.ts:48-53, 89-92`, `core/migrations.ts:39-55` (versions de méthode publiées) ; `grep` de tous les
  `BEFORE DELETE ON` et `BEFORE UPDATE ON` de `src/backend/modules` ;
- `recordDecision` (`phases.ts:277-293`), `decide` (`:313-378`), `close` (`:397-422`), `setStatus` (`:424-441`) ;
  `publishMinutes` (`meetings/service.ts:1340-1362`) ;
- `uncapturedReason` (`dispatcher.ts:66-76`) ; signalement d'une transaction (`session.ts:258-270`) ;
  `STATION_METHOD_PATTERNS` (`capture.ts:55`) ; `uncapturedMethods` de chaque module (`grep`) ;
- `finalState` (`journal.ts:33-40`), `journalCallEnd` (`sync/service.ts:1302-1330`), colonnes de `sync_ops`
  (`sync/index.ts:44-63`, colonne `transactions` comprise), report du journal au réalignement (`realign.ts:851-880`),
  `reapplyAfterRealign` (`service.ts:1819-1868`), renvoi explicite (`:2583-2601`), saut du retour (`:2931-2934`) ;
- bornes de l'état servi (`server.ts:107`, `sync/index.ts:333`, `service.ts:4004`, `authority.ts:552-560`) et contenu
  d'une sauvegarde (`archive.ts:203-235`, `format.ts:130-132`) ;
- liste des méthodes `documents.*` (`core/contracts/api/documents.ts`, `core/access/catalog.ts:271-316`) ;
- registre : légende des chevauchements (l. 47-48), reprise du 2026-10-14 (l. 311-316), lignes CH-40, CH-79 à CH-87,
  `TECH.integrite-audit`, chantiers lancés depuis le 2026-10-16 (l. 357-444) ; dates par `git blame` ;
- fiches voisines du lot, dans leur état du 2026-10-19 : tranches prêtes de `uc08-visibilite` v11 (T0, T8, T1e, « prêtes
  dès le moment A fait »), de `connecteurs-familles` v10 (CF-E1a, CF-E0, CF-C) et d'`assistants-projet-admin` v6
  (aucune) ; demande O-4 (c) et (d) d'`assistants-projet-admin` (l. 1237-1244).

### 1.3 sexies Ce que la v12 a vérifié

Tête `4a291a08`, lecture, `grep`, `sed`, `git log`, `git show --stat`, `git diff dfacd919 4a291a08`, sans essai exécuté ni
arbre créé [V] :
- les commits intégrés depuis la v11 et leurs fichiers (en-tête) ; le registre (l. 438-468) et `CONTRACTS.md` (deux lignes
  du 2026-10-19) ;
- la remise des numéros de ligne des sept fichiers changés (en-tête, « Références de lignes ») ; les 48 relevés de
  l'inventaire, recomptés ;
- majeur 1 : `ItemEditor.tsx:166-174`, `ProjectSheet.tsx:43-47`, `items.update` (`core/items.ts:250-305`),
  `projects.update` (`core/projects.ts:272-321`), `sync_ops.changes` (`sync/index.ts:120`, `sync/service.ts:1211-1257`) ;
- majeur 2 : `ensureCopy` (`sync/service.ts:558-570`), `retireOtherNodes` (`:3136-3138`), inscription (`:1972`),
  `reapplyAfterRealign` (`:1819-1867`), renvoi explicite (`:2583-2601`), lecture des résultats d'envoi (`:2804`),
  tirage (`:2931-2934`), idempotence du point (`authority.ts:689-700`) ;
- majeur 3 : `baselines.capture` (`core/baselines.ts:55-101`), `publishMinutes` (`meetings/service.ts:1340-1362`) ; texte des
  questions D-SD-14 à D-SD-16 (`DECISIONS_A_PRENDRE.md:774-803`) ; décisions du 19 octobre (`DECISIONS.md:148-169`) ;
- majeur 4 : `uncapturedReason` (`api/dispatcher.ts:65-76`), appel imbriqué (`:200-203, 243-245`), politique de capture
  (`backend-app.ts:164-168`), `finalState` (`core/sync/journal.ts:33-40`), `STATION_METHOD_PATTERNS`
  (`core/contracts/capture.ts:55`), `packs/service.ts:150-158`, absence de `replication` dans `packs/index.ts` ;
- mineurs : `catalog.ts:87, 538-560, 638-640`, `access.test.ts:80-108` ; `writeForms` (`types.ts:335-361`,
  `authority.ts:951-970, 2641-2653`) ; déclaration de `connectors` (`connectors/index.ts:33-37`) et appels périodiques des
  écrans des connecteurs (`grep setInterval` dans `renderer/features/connectors` : aucun ; `connectors/mail-wire.ts:261`
  est la surveillance d'un échange en cours, non un relevé) ;
- T2c : `documents/one.ts:34-44`, `documents/index.ts:128-172`, `documents/service.ts:517-541, 1620-1640, 1796-1825, 2192-2214`
  (recherche par titre, `:2199`) ;
- T3a : `authority.ts:2200-2245` (dépôt et lecture d'un contenu), `access/service.ts:680-688`.

Relu en plus le 2026-10-19 au soir, à la même tête (reprise de la révision après un redémarrage de la session) [V] :
- chaque `fichier:ligne` de l'en-tête, du §1.2 à T1c, T2c et T3a, et des réponses de la section finale, relu par `sed -n`
  (aucun écart trouvé ; seul ajout : `sync/service.ts:2933-2934` pour le tirage, la règle « connue » étant à `:2934`) ;
- les 31 appels de `assertWritable(` (`grep -rn` dans `src/backend/modules`, hors définition) ;
- les 24 branches non intégrées : aucun ajout de `recovery-fields`, `sync_recovery`, `stationMethods`, `effect_absent`,
  `recoveryList`, `accountWritesInProject`, `core_pending_writes` (`git diff HEAD...<branche> -- src`) ;
- `git worktree list` et l'état de chaque arbre : trois reprises documentaires alors en cours (intégrées depuis,
  §1.3 septies) ;
- `reapplyAfterRealign` ne lit que les opérations `pending` (`sync/service.ts:1822`) : une écriture `old-node` n'est pas
  rejouée par la tête au réalignement ; elle reste `local`, et après un renvoi explicite (`:2583-2601`) le tirage la
  saute comme « connue » (`:2934`) : son effet n'arrive jamais sur la copie (cas (16f) et (16h) de T1c, rouges à la tête) ;
- dernière migration de `sync` : `sync.0015_received_account` (`sync/index.ts:290`) ; une migration intégrée est figée
  dans `tests/unit/migrations-frozen.test.ts` (liste `INTEGRATED`, l. 126) : T1c y ajoute la sienne à l'intégration ;
- les listes de tranches prêtes des trois fiches voisines, dans leur révision du 2026-10-19 (alors hors dépôt) :
  `uc08-visibilite` E2 et ACC-1a ; `connecteurs-familles` CF0 et CF-E1b ; `assistants-projet-admin` T0 (état à jour au
  §3.3) ;
- les décisions des 18 et 19 octobre : chaque texte cité aux §4.1 et §4.2 comparé à `DECISIONS.md` l. 98-169 par un
  script (égalité de chaîne) : toutes présentes mot pour mot.

### 1.3 septies Ce que la v13 a vérifié

Tête `fcb702ee` (première lecture à `337d1507`, registre alors non commité, identique sur ces lignes), lecture, `grep`,
`sed -n`, `git log`, `git show --stat`, `git diff`, sans essai exécuté ni arbre créé [V] :
- `git diff --stat 4a291a08 HEAD -- src` : vide ; registre `583f3d9c`, l. 463-492 ;
  `git worktree list` et `git status --short` de chaque arbre ; `git branch -a --no-merged HEAD` : mêmes 24 branches ;
- défaut majeur (T3a) : `authority.ts:2193-2262` (`PUT`, `GET`, `HEAD` d'un contenu), `access/service.ts:676-705`,
  `core/access/decision.ts:36-62, 162-185, 220-245` (`intersectScope`, `scopeCovers`, `grantsFor`, boucle des règles),
  `sync/contents.ts:60-97, 104, 540-656`, `sync/service.ts:428, 2655-2723, 3025-3050`,
  `sync-server/server.ts:307-346` (codes du jeton refusé : `forbidden`, `token_refused`, `token_expired`,
  `account_disabled`), `core/contracts/capture.ts:226-252` (règle de présence, `FILE_REF_PARAM` `:234`, `fileRefsOf`),
  `core/access/catalog.ts:253` (`meetings.addAttachment`, cible `item('meetingId')`), `meetings/index.ts:80-82`
  (`managedFiles`), `meetings/service.ts:925-947` ; présence de `sync-fichiers-introuvables.test.ts` (T1 à `:108`),
  `meetings-attachments.test.ts`, `meetings-attachments-indisponibles.test.ts` ;
- mineurs de T1c : `core/phases.ts:195-213`, `core/items.ts:258-280`, `core/projects.ts:286-306`,
  `api/dispatcher.ts:60-76`, `core/contracts/capture.ts:63, 117-121` (`LOCAL_PATH_PARAM`), `sync/service.ts:1340-1368,
  2804-2823, 2925-2984` ;
- T2c : `documents/index.ts:128-172`, `documents/one.ts:34-44`, `documents/service.ts:515-520, 1795-1813, 1630` ;
- T12 : `docs/conception/COEDITION_LICENCES.md` (206 lignes ; §0, §4 à §8) ;
- fiches voisines approuvées (`docs/conception/propositions-2026-10-17/assistants-projet-admin.md` v8, T0 l. 714-735 ;
  `connecteurs-familles.md` v12, CF0 et CF-E1b, l. 1655, 2388, 2421-2422) ; copie hors dépôt d'`uc08-visibilite` v13
  (non approuvée ; §3.1 à §3.3, l. 1188-1260) ;
- les décisions des 18 et 19 octobre citées aux §4.1 et §4.2, comparées de nouveau à `DECISIONS.md` l. 91-169 par un
  script (égalité de chaîne).

### 1.3 octies Ce que les v14, v15 et v16 ont vérifié

**Au dépôt**, tête `b1806751`, lecture, `grep`, `sed -n`, `git diff`, sans essai ni arbre créé [V] :
- `git diff --stat fcb702ee HEAD -- src` : vide ; `docs/DECISIONS.md` l. 24 (D-16), 37 (D-29), 110 (D-SD-7), 171-177 ;
  registre l. 465-515 ; `git worktree list` et `git status --short` des six arbres `wf_9585b7fa-da6-*` et
  `wf_e1fdde96-548-*` ; `git branch -a --no-merged HEAD` : 24 branches, aucune n'ajoute `wopi`, `onlyoffice`, `coedit` ni
  `CoeditProvider` à `src/` (`git diff HEAD...<branche> -- src`) ; `git grep -i "coedit\|wopi\|onlyoffice" HEAD -- src` :
  rien (les seules lignes rendues par « collabora » sont le mot « Collaboration ») ;
- positions du dépôt sur un éditeur intégré : `docs/DEPENDENCIES.md:182` (revue au 2026-10-19, Q-SD-17, « Non adopté tant
  que l'avis juridique […] ») et `:183` (transcription locale : « ~400 Mo dans l'installateur ») ;
  `docs/chantiers/D-documents.md:245-246` (« OnlyOffice AGPL écarté ») ; `docs/USE_CASES.md:49` (UC-26, R-02 : « la
  modification d'un fichier reste faite dans l'éditeur du poste (pas d'édition intégrée demandée) ») ;
- hébergement du point : `src/core/contracts/api/hosting.ts:37-74` (`hosting.createLocal`, `startLocal`, `stopLocal`… :
  point lancé sur le poste, donc sous Windows dans l'application Electron) ; `docs/chantiers/O-hebergement.md:24-29`
  (point installable ailleurs : conteneur, unité systemd, service Windows) ; `deploy/point/` (`Containerfile`,
  `compose.example.yaml`, `project-os-point.service`, `windows/project-os-point.xml`) ; précédent de diffusion :
  `deploy/point/windows/project-os-point.xml:5-7` (« WinSW n'est pas distribué par le projet : l'exploitant le télécharge
  lui-même ») ; certificat autosigné et épinglage : `O-hebergement.md:95-96` ;
- balayage des contenus orphelins au point : `src/backend/sync-server/authority.ts:205-210` (grâce de sept jours,
  `SWEEP_GRACE_DEFAULT_MS`) ; règle d'adresse des connecteurs : `src/core/providers/endpoint.ts:47` (HTTP refusé hors
  boucle locale sans `allowInsecure`), `src/backend/modules/connectors/remote.ts:36` ; extensions : HTTPS seulement
  (`src/backend/modules/extensions/network.ts:43-44`) ;
- installateur : `electron-builder.yml:34-53` (`extraResources` du moteur de transcription), `:77-80` (cible `nsis`,
  x64), `:92-100` (`nsis`) ; aucun composant de coédition ;
- `docs/STATUS.md:85` (X4 « non fait », code d'extension désactivé sous Windows) ; fiche `connecteurs-familles`
  l. 1099 (« Coédition (D-SD-7) | — | entrée de catalogue ; fonction de `sync-documents` ») ;
- `docs/juridique/POINTS_A_VALIDER_LICENCE.md` (66 lignes ; tableau l. 41-60 ; la **rangée n° 10** du tableau,
  « Composants tiers », est à la **ligne 52** du fichier : elle vise l'attribution des licences MIT et des composants de
  Chromium **et** demande une « règle pour toute dépendance future distribuée » ; deux rangées portent le numéro 17, aux
  **lignes 59 et 60** du fichier) [v15 : formulation corrigée, la v14 mêlait numéro de rangée et numéro de ligne] ;
- note T12 : `docs/conception/COEDITION_LICENCES.md` §3.1 (l. 80-103), §5 (l. 146-159), §6 (l. 161-174), §8
  (l. 181-206).

**Produits tiers**, consultés le 2026-10-19 (WebFetch et WebSearch) :

| Fait | Niveau | Source |
|---|---|---|
| Conditions additionnelles de la licence d'ONLYOFFICE Docs (« Additional Terms », au titre de l'article 7) : conserver les mentions ; « Modified versions of the Program must carry prominent notices stating that they have been modified » ; mentions « displayed through a clearly accessible and prominently visible user interface feature » ; aucun droit sur les marques et logos ; contenus non logiciels sous CC BY-SA 4.0 ; **aucune clause de conservation du logo** (le fichier cite l'article 7(b) comme « preservation of specified reasonable legal notices or author attributions ») | [V] | [LICENSE de ONLYOFFICE/DocumentServer](https://github.com/ONLYOFFICE/DocumentServer/blob/master/LICENSE) (branche principale) |
| AGPL v3, même fichier : §5, « Inclusion of a covered work in an aggregate does not cause this License to apply to the other parts of the aggregate » ; §6, transmettre le code objet « provided that you also convey the machine-readable Corresponding Source » ; §13, l'obligation d'offrir la source aux utilisateurs à distance vaut « if you modify the Program » | [V] | idem |
| MPL 2.0 : §3.2(a), la forme exécutable distribuée « must also be made available in Source Code Form » ; §3.3, « You may create and distribute a Larger Work under terms of Your choice, provided that You also comply » avec la licence pour les fichiers couverts | [V] (texte de la MPL 2.0 lu dans un dépôt tiers ; `COPYING` de Collabora ne porte que l'en-tête) | [hashicorp/consul-template LICENSE](https://github.com/hashicorp/consul-template/blob/main/LICENSE) ; [CollaboraOnline/online COPYING](https://github.com/CollaboraOnline/online/blob/main/COPYING) |
| ONLYOFFICE Docs : WOPI activé par `wopi.enable` (`false` par défaut), dans `/etc/onlyoffice/documentserver/local.json` ou `%ProgramFiles%\ONLYOFFICE\DocumentServer\config\local.json` sous Windows ; « Starting from version 6.4 » ; l'édition qui l'inclut n'est pas dite | [V] | [overview WOPI](https://github.com/ONLYOFFICE/api.onlyoffice.com/blob/master/site/docs/docs-api/using-wopi/overview.md) |
| ONLYOFFICE Docs : dernière version publiée « ONLYOFFICE-DocumentServer-10.0.0 », marquée « Latest », datée « 12 Oct » ; précédentes 9.4.0 (19 May), 9.3.1 (03 Mar), 9.3.0 (24 Feb), 9.2.1 (17 Dec), 9.2.0 (01 Dec), 9.1.0 (14 Oct) ; année non affichée ; liste des fichiers publiés non chargée | [V] pour les étiquettes et jours ; année [H] | [releases DocumentServer](https://github.com/ONLYOFFICE/DocumentServer/releases) |
| Image `onlyoffice/documentserver` : 899,7 Mo ; RAM « 4 GB or more », processeur double cœur 2 GHz, 2 Go de disque et 2 Go d'échange ; hôte Linux 64 bits ; licence AGPL v3 ; aucune limite de connexions affichée | [V] | [Docker Hub onlyoffice/documentserver](https://hub.docker.com/r/onlyoffice/documentserver) |
| Image `collabora/code` : « an awesome, Online Office suite image suitable for home use » ; 468 Mo ; étiquette `latest` mise à jour « 11 days ago » ; renvoie au site de l'éditeur pour les versions professionnelles | [V] | [Docker Hub collabora/code](https://hub.docker.com/r/collabora/code) |
| ONLYOFFICE Docs Community pour Windows : « 64-bit Windows Server 2016 or higher » ; prérequis Erlang, RabbitMQ, Redis, PostgreSQL ; 2 Go de RAM au minimum, 4 Go dans le tableau de dimensionnement, 40 Go de disque ; installateur `onlyoffice-documentserver.exe` avec mode silencieux ; aucune version cliente de Windows citée | [S] | recherches « ONLYOFFICE Docs Community Edition for Windows installation system requirements RAM » et « "ONLYOFFICE Docs" Windows installer … » : [docs-community-sys-reqs-windows](https://helpcenter.onlyoffice.com/installation/docs-community-sys-reqs-windows.aspx), [docs-community-install-windows](https://helpcenter.onlyoffice.com/installation/docs-community-install-windows.aspx) (pages non lues : ENOTFOUND) |
| Collabora Online : aucun serveur natif pour Windows trouvé ; sous Windows, l'image de conteneur ou une compilation sous WSL ; bannière de CODE « limited to 10 documents, and 20 connections » (fil ancien) ; CODE décrit comme destiné aux essais, à l'usage domestique et aux petites équipes, « not recommended for production » | [S] | recherches « Collabora Online server Windows support Docker WSL CODE not for production » et « Collabora Online Development Edition CODE limitations … » : [forum Collabora](https://forum.collaboraonline.com/t/how-to-setup-the-collabora-online-in-windows/2743), [fil Nextcloud](https://help.nextcloud.com/t/collabora-document-limitation-by-purpose-10docs-20connections/4425), [selfhostyourself](https://selfhostyourself.com/services/collabora-online-development-edition) (pages non lues) |
| Collabora Online : environ 1 Go de base plus 30 à 100 Mo par utilisateur ; un processus « Kit » par document ouvert | [S] | recherche « Collabora Online memory requirements per document per user sizing » : [fil Nextcloud](https://help.nextcloud.com/t/system-requirements-for-collabora-online/30694/3), [forum Collabora](https://forum.collaboraonline.com/t/for-a-minimal-home-server-it-possible-to-reduce-ram-usage/4045) (pages non lues) |
| Docker Desktop : gratuit pour les petites entreprises (moins de 250 salariés et moins de 10 M$ de chiffre d'affaires), l'usage personnel, l'enseignement et les projets libres non commerciaux ; abonnement payant pour l'usage professionnel des grandes organisations et des **administrations** (« Government Entities ») | [S] | recherche « Docker Desktop license free small businesses … » : [docs.docker.com, Docker Desktop license agreement](https://docs.docker.com/subscription/desktop-license/), [FAQ](https://www.docker.com/pricing/faq) (pages non lues) |
| WSL : publié sous licence MIT le 2025-05-19 ; Windows 10, 11, Windows Server 2016 et suivants ; WSL 2 fait tourner une machine virtuelle (Hyper-V) avec un noyau Linux (GPLv2) | [S] | recherche « WSL Windows Subsystem for Linux open source license MIT … » : [Wikipédia](https://en.wikipedia.org/wiki/Windows_Subsystem_for_Linux), [itsfoss](https://itsfoss.com/news/wsl-is-open-source/) (pages non lues) |
| NSIS (moteur de l'installateur Windows d'`electron-builder`) : installateur limité à environ 2 Go | [S] | recherche « electron-builder NSIS installer larger than 2GB limit error » : [wiki NSIS](https://nsis.sourceforge.io/Failure_when_compiling_a_big_installer) (page non lue) |
| Coédition dans Word de bureau : documents enregistrés dans OneDrive ou SharePoint | [S] | recherche limitée à `support.microsoft.com` et `learn.microsoft.com` : [Document collaboration and co-authoring](https://support.microsoft.com/en-us/office/document-collaboration-and-co-authoring-ee1509b4-1f6e-401e-b04a-782d26f564a4), [Troubleshoot co-authoring Word documents](https://support.microsoft.com/en-us/office/troubleshoot-co-authoring-word-documents-ef55a598-fa04-4614-a4a6-1a5056eb5a6b) (WebFetch : ENOTFOUND) |
| Microsoft 365, programme de partenaires de stockage (CSPP) : page primaire toujours non lue | [N] | [overview CSPP](https://learn.microsoft.com/en-us/microsoft-365/cloud-storage-partner-program/online/overview) (WebFetch : ENOTFOUND, 2026-10-19) |

Ce qui reste non établi après la v14, à la charge de T12b ou de T13m : taille de l'installateur Windows d'ONLYOFFICE ;
limite effective de connexions des versions publiées (ONLYOFFICE et CODE) ; présence de WOPI dans l'édition
communautaire d'ONLYOFFICE ; serveur sur Windows 10 ou 11 sans WSL ; licences des composants tiers des deux serveurs
(`THIRDPARTYLICENSES` de Collabora, paquets des images Linux) ; tout fait Microsoft à la source.

**Ajouts de la v15** (relecture de la v14), même tête `b1806751` :

Au dépôt [V], relus par `sed -n` et `grep -n` :
- le point lui-même écoute **la boucle locale par défaut**, et **toute autre adresse exige un certificat et sa clé** :
  `src/core/contracts/api/hosting.ts:32` (« Adresse d'écoute : boucle locale par défaut ; toute autre adresse exige un
  certificat et sa clé (HTTPS, K) ») ; `src/backend/modules/hosting/service.ts:348-351` (`p.host ?? '127.0.0.1'` ; « Hors
  de ce poste, le point exige un certificat et sa clé (HTTPS) ») ; un point qui sert une équipe de plusieurs postes est
  donc déjà à l'écoute du réseau en HTTPS ;
- **épinglage du certificat du point** : livré pour le **transport du poste** (Node) : `sync/service.ts:668-688`
  (`configure`, empreinte gardée par origine) et `:334` (empreinte du certificat comparée à la connexion) ; registre
  l. 260 (`UC42.epinglage-point`, « API intégrée au moment C MC35 », écrans en MC36 et MC38). La question O-3 citée par
  `O-hebergement.md:95-96` est donc close pour le transport. **Rien** ne vérifie un certificat pour une **fenêtre**
  Electron : `git grep -n "setCertificateVerifyProc\|certificate-error" HEAD -- src` ne rend rien [V] ;
- installateur Windows **par utilisateur** : `electron-builder.yml:94` (`perMachine: false`) ; produit sans appel réseau
  d'office : `electron-builder.yml:74-76` (« Aucune publication ni fichier de mise à jour (latest.yml) : pas de mise à
  jour automatique (aucune dépendance à un serveur) » ; `publish: null`) ;
- fenêtres : `src/main/main.ts` (seul `new BrowserWindow` de l'application avec `print-host.ts` et
  `extension-host/host.ts`) ; aucune fenêtre d'éditeur tiers.

Produits tiers, consultés le 2026-10-19 :

| Fait | Niveau | Source |
|---|---|---|
| ONLYOFFICE : « **Document editor** - the user interface for viewing and editing documents […] ; it communicates with the **document editing service** » ; le script de l'API se charge depuis le serveur : `<script … src="https://documentserver/web-apps/apps/api/documents/api.js">`, « Where `documentserver` is the name of the server with ONLYOFFICE Docs installed » ; le constructeur « replaces that element with an `<iframe>` that loads the editor from the ONLYOFFICE Docs server » | [V] | [how-it-works.md](https://raw.githubusercontent.com/ONLYOFFICE/api.onlyoffice.com/master/site/docs/docs-api/get-started/how-it-works/how-it-works.md) (l. 16) ; [doceditor.md](https://raw.githubusercontent.com/ONLYOFFICE/api.onlyoffice.com/master/site/docs/docs-api/usage-api/doceditor.md) (l. 14, 17, 40, 49), lus par `curl` le 2026-10-19 |
| Collabora Online : le processus parent de `coolwsd` est « the one keeping open the Websocket connections to the clients » ; session par document « /cool/ws » ; « if SSL is enabled in either Online or the integration, both must have SSL enabled » | [V] | [wsd/protocol.txt](https://raw.githubusercontent.com/CollaboraOnline/online.mirror/main/wsd/protocol.txt) (l. 1382-1383, 1971) ; [README.md du miroir](https://raw.githubusercontent.com/CollaboraOnline/online.mirror/main/README.md) (l. 75-77), lus par `curl` le 2026-10-19 |
| Collabora derrière un mandataire inverse : port 9980 par défaut ; chemin WebSocket `/cool/<id>/ws` à relayer comme WebSocket ; `ssl.enable false` et `ssl.termination true` pour terminer TLS au mandataire ; `server_name` ; hôtes WOPI autorisés (`storage.wopi.host`) | [S] | recherche « Collabora Online iframe WOPI host browser connects websocket coolwsd reverse proxy » : [Proxy settings](https://sdk.collaboraonline.com/docs/installation/Proxy_settings.html) (WebFetch : ENOTFOUND), [forum Collabora](https://forum.collaboraonline.com/t/unable-to-load-document-in-collabora-after-setting-up-the-reverse-proxy/1218) |
| ONLYOFFICE Docs pour Windows : l'installateur vérifie les prérequis manquants, **les télécharge et les installe** avant le serveur (Redis 5.0.9 en MSI, PostgreSQL) ; la base et l'utilisateur PostgreSQL sont créés à la main | [S] (diff ancien d'une page d'aide, guide tiers) | recherche « ONLYOFFICE Docs Community Windows installer dependencies downloaded during installation… » : [commit du centre d'aide](https://git.onlyoffice.com/IlyaSobolev/helpcenter/commit/b67740e9862d8d9fff9bb3eb7e9e9746c230a0da), [it-connect.fr](https://www.it-connect.fr/installer-onlyoffice-docs-sur-windows-server-2022-et-lintegrer-a-nextcloud/) |
| SharePoint Server sur site (Subscription Edition et 2019 cités) : coédition dans Word, PowerPoint, OneNote et Visio, « the default state for documents stored in SharePoint Server », sans réglage du serveur | [S] | recherches « SharePoint Server co-authoring Word desktop on-premises… » : [co-authoring overview](https://learn.microsoft.com/en-us/sharepoint/governance/co-authoring-overview) (WebFetch : ENOTFOUND), [TechNet ff718249](https://technet.microsoft.com/ff718249(office.15)) ; selon le relecteur de la v14, coédition « de base et non caractère par caractère » [S du relecteur] |
| Tailles affichées par Docker Hub (899,7 Mo, 468 Mo) : tailles d'**images**, à ne pas comparer telles quelles à la limite d'environ 2 Go de NSIS | [H] (relecture de la v14) | à mesurer par T12b sur les fichiers réellement livrés |

**Ajouts de la v16** (relecture de la v15), tête `52339cf8` :

Au dépôt [V], relus par `sed -n`, `grep -n` et `git diff` :
- `git diff --stat b1806751 52339cf8` : cinq commits ; `src/` ne change que par `cf-CF0` (`5b6cd1a6`) et `cf-E1b`
  (`43d0b2ad`), intégrées (`c48c2955`) : fichiers de `connectors/**`, `core/connectors/**`, `contracts/api/connectors.ts`,
  écrans des connecteurs et des fournisseurs, une entrée de `tests/unit/migrations-frozen.test.ts` ; **aucun fichier cité
  par T12b ni par T1c n'a changé**, hors cette entrée (lue par T1c à son intégration). `12395101` (registre : moment A
  d'`ap-T0`) ; `52339cf8` (fiche `uc08-visibilite` v16 approuvée, cinquième vague, questions Q-RO-SH et Q-DES-DOC).
  `docs/DECISIONS.md` inchangé (Q-SD-17 toujours à la l. 177) ;
- **règle de licence du dépôt** : `docs/DEPENDENCIES.md:166-167` (« Licence du code **et** des données/modèles distribués ;
  permissive tant que le modèle de licence du produit n'est pas arbitré (point A3). Copyleft fort (GPL/AGPL) exclu des
  composants distribués sans décision explicite ») ; `:169-170` (règle 4 : revue consignée et liste `SHIPPED`) ; `:182`
  (ligne « Éditeur Office intégré (UC-26) », revue par Q-SD-17) ;
- **précédent** : `docs/DECISIONS.md:79`, **R-FONC002-ONE** (« exception A3 exclusivement pour le lecteur ONE audité
  onenote_parser et onenote_parser_macros 2.0.0 […], MPL-2.0. Provenance, graphe, notices et accès aux sources couvertes
  correspondantes obligatoires ; redistribution dans un Larger Work propriétaire à examiner sous MPL3.3 sans extension
  globale aux composants MPL ») ;
- **contrôles de construction** : `scripts/licences-lib.mjs:6` (`PERMISSIVE` : MIT, Apache-2.0, BSD… ; ni AGPL ni MPL),
  `:13` (`SHIPPED`, paquets npm distribués), `:17-22` (`ONE_MPL_EXCEPTION`, version, révision, archive et empreintes du
  seul lecteur ONE) ; `scripts/bundle-net.mjs:26-27` (« paquet regroupé hors des composants distribués », « paquet
  regroupé sans licence permissive ») ; `scripts/check-licenses.mjs:1-4` (« Échoue si un composant embarqué […] n'a pas
  une licence permissive connue ») ; `scripts/check-package.mjs:1-16` (inspection du paquet : `app.asar`, fichiers d'essai,
  `resources/engine`) et `:139-158` (dossiers nommés `odb`, `engine`, `access`, fusibles) ; aucun de ces contrôles n'a de
  liste fermée des dossiers de `resources/` : un serveur copié par `extraResources` n'y serait **ni refusé ni inventorié**
  (nuance au mineur 5 de la relecture de la v15, qui écrivait « refuseraient ») ; il faut les étendre (COORD) ;
- **diffusion en morceaux** : `scripts/split-installer.mjs:1-2` (« Découpe l'installateur Windows en morceaux de moins de 30
  Mo (limite de transfert de fichiers vers l'utilisateur) ») et `:10` (`PART_SIZE = 28 * 1024 * 1024`) ;
- **mises à jour** : `docs/DECISIONS.md:65` (H-05 : « Installateur NSIS par utilisateur, non signé, sans mise à jour
  automatique », R-05, ADR-0009) ; `docs/ARCHITECTURE_DECISIONS.md:99-103` (ADR-0009, « Proposée » : « installation dans
  le profil utilisateur sans droits administrateur ; pas de signature de code ni de mise à jour automatique ») ;
  `docs/juridique/POINTS_A_VALIDER_LICENCE.md:54` (rangée n° 12, « Mises à jour et sécurité », règlement (UE) 2024/2847) ;
- registre à `52339cf8` : seconde vague close (l. 494 : `cf-CF0` et `cf-E1b` « approuvées, finies […] et intégrées ») ;
  troisième vague en finitions (l. 503-520) ; cinquième vague `uc08-T8b` et `uc08-RO-1` lancées le 2026-10-20 (l. 522-532) ;
  quatrième vague `ap-T0` lancée (l. 534-552 ; « `sd-T1c`, `uc08-ACC-1b` et `uc08-E2-b` attendent `ap-T0` », l. 540) ;
  demandes O-4 et O-10 « transmises : à reprendre à la prochaine révision de ces fiches » (l. 540-541) ;
- fiche `uc08-visibilite` v16 (approuvée) : ordre de `catalog.ts` « `ap-T0` → RJ si `sd-T1c` n'est pas lancée (elle
  attend aussi `sd-T3a`), sinon `sd-T1c` → RJ ; puis ACC-1b » (l. 1083-1085) ; l'essai de cohérence de RO-1 ne vise que les
  règles « de nature `write` ou `admin`, de statut autre que `always` » (l. 1028-1029) : les quatre méthodes de T1c, `always`,
  en sont hors (`partialWritePreview` rend `null`) ;
- fiche `assistants-projet-admin` v8, O-4 (l. 1237-1242) : (e) « la fiche `assistants` n'emploie jamais
  `recoverableStation` » (aussi §0 point 1, l. 52-56, et AC-11, l. 237-241) ; (f) inscrire à l'inventaire de T0n
  `askPropose` en `exception` et `publish.ts` en `handled` s'il a son propre relevé.

Produits tiers, lus le 2026-10-20 à la source (fichiers bruts de `raw.githubusercontent.com` lus par `curl` ; révision de
la branche lue par `git ls-remote`) :

| Fait | Niveau | Source |
|---|---|---|
| WSL 2 en mode NAT (par défaut) : un service de Linux se joint depuis Windows par `localhost` (l. 60-62) ; pour joindre Windows depuis Linux, « you need to use the IP address of your host machine » (l. 64-66 ; l. 53 : requis « with the default NAT network mode ») ; « WSL 2 has a virtualized ethernet adapter with its own unique IP address » et l'accès depuis le réseau passe par `netsh interface portproxy` (l. 86-95) ; mode « mirrored » : « On machines running Windows 11 22H2 and higher », boucle locale `127.0.0.1` dans les deux sens et accès direct du réseau (l. 54, 123-133) ; pare-feu Hyper-V : commandes « in PowerShell window with admin privileges » (l. 136-139), actif par défaut « On machines running Windows 11 22H2 and higher, with WSL 2.0.9 and higher » (l. 158-160) | [V] | [MicrosoftDocs/WSL `WSL/networking.md`](https://raw.githubusercontent.com/MicrosoftDocs/WSL/main/WSL/networking.md) (source de `learn.microsoft.com/windows/wsl/networking`, injoignable : ENOTFOUND) |
| WSL : « You must be running Windows 10 version 2004 and higher (Build 19041 and higher) or Windows 11 » ; « Open PowerShell in **administrator** mode […] enter the wsl --install command, then restart your machine » ; installation manuelle : activer le composant « Virtual Machine Platform », « Your machine will require virtualization capabilities », PowerShell « as Administrator » | [V] | [`WSL/install.md`](https://raw.githubusercontent.com/MicrosoftDocs/WSL/main/WSL/install.md) l. 16, 20 ; [`WSL/install-manual.md`](https://raw.githubusercontent.com/MicrosoftDocs/WSL/main/WSL/install-manual.md) l. 44-46 |
| Installateur Windows d'ONLYOFFICE Docs (Inno Setup) : `PrivilegesRequired=admin` (l. 164) ; `MinVersion=6.1sp1` (l. 168) ; `ArchitecturesAllowed=x64` (l. 143) ; services Windows par WinSW (`DocService.xml`, l. 84, 325) sous `NT Authority\LocalService` (l. 70) ; clés sous `HKLM` (l. 356-363) ; « JWT is enabled by default. A random secret is generated automatically » (l. 214) ; prérequis à télécharger cochés dans l'assistant (« Download prerequisites », l. 229 ; l. 1493-1519) | [V] | [ONLYOFFICE/document-server-package `exe/common.iss`](https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/master/exe/common.iss), branche `master` à `ff85db83` |
| Prérequis téléchargés par cet installateur : Erlang OTP 27.3.4.16 (`github.com/erlang/otp`, l. 145), RabbitMQ 4.3.5 (l. 178), PostgreSQL 18.6 (`get.enterprisedb.com`, l. 211), Redis 7.4.0 (l. 245), Python, win-acme, OpenSSL (l. 287-353) | [V] | [`exe/products.iss`](https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/master/exe/products.iss), même révision |
| ONLYOFFICE Docs, requêtes sortantes du serveur : `externalRequest.directIfIn` `{ "allowList": [], "jwtToken": true }` (l. 308-311), `action.blockPrivateIP: true` (l. 313-315), `request-filtering-agent` `allowPrivateIPAddress: false`, `allowMetaIPAddress: false` (l. 472-474) ; `isAllowDirectRequest` : une adresse portée par le jeton JWT est demandée directement (l. 332-347) ; sinon, adresses privées filtrées (l. 375-398) | [V] | [ONLYOFFICE/server `Common/config/default.json`](https://raw.githubusercontent.com/ONLYOFFICE/server/master/Common/config/default.json) et [`Common/sources/utils.js`](https://raw.githubusercontent.com/ONLYOFFICE/server/master/Common/sources/utils.js), `master` à `f037d2c4` (relecteur de la v15 : l. 472-474 et 332-347, confirmées) |
| Collabora : le dossier Windows du dépôt est « the Collabora Office Windows desktop app (`windows/`) » (l. 4), construit sans WSL (l. 9-10) ; la construction du serveur Online passe par `./autogen.sh --with-distro=CPLinux-LOKit-Dev` (README l. 117) | [V] (aucune cible serveur Windows dans ces fichiers ; absence d'un serveur natif pour Windows : [S], inchangé) | [online.mirror `windows/coda/README.md`](https://raw.githubusercontent.com/CollaboraOnline/online.mirror/main/windows/coda/README.md), [`README.md`](https://raw.githubusercontent.com/CollaboraOnline/online.mirror/main/README.md), `main` à `bd9e87ee` |
| Docker Desktop : « free for small businesses (fewer than 250 employees AND less than $10 million in annual revenue), personal use, education, and non-commercial open source projects » ; « Paid subscriptions are also required for government entities » (l. 3-5) ; sous Windows : installation par utilisateur sans droits d'administrateur (l. 35-41), mais fond WSL 2 à activer (l. 65-66), Windows 10 ou 11 **Enterprise, Pro, or Education** (l. 62-63), « 8GB system RAM » (l. 70), virtualisation dans le BIOS (l. 71) | [V] (passe de [S] à [V]) | [docker/docs `content/includes/desktop-license-update.md`](https://raw.githubusercontent.com/docker/docs/main/content/includes/desktop-license-update.md) et [`content/manuals/desktop/setup/install/windows-install.md`](https://raw.githubusercontent.com/docker/docs/main/content/manuals/desktop/setup/install/windows-install.md), `main` à `7efe9009` (`docs.docker.com` : ENOTFOUND) |
| Podman Desktop et Rancher Desktop : licence Apache 2.0 ; Rancher Desktop « runs on Windows, macOS and Linux » | [V] (licence) ; dépendance à WSL 2 sous Windows : [H] | [podman-desktop `LICENSE`](https://raw.githubusercontent.com/podman-desktop/podman-desktop/main/LICENSE), [rancher-desktop `LICENSE`](https://raw.githubusercontent.com/rancher-sandbox/rancher-desktop/main/LICENSE), [`README.md`](https://raw.githubusercontent.com/rancher-sandbox/rancher-desktop/main/README.md) l. 6 |
| ONLYOFFICE Docs Community pour Windows : « 64-bit Windows Server 2016 or higher » ; aucune source ne cite Windows 10 ou 11 | [S] (inchangé ; recherche du 2026-10-20) | [docs-community-sys-reqs-windows](https://helpcenter.onlyoffice.com/installation/docs-community-sys-reqs-windows.aspx) (WebFetch : ENOTFOUND le 2026-10-20) |

Conséquence relevée [H, à établir par T12b] : sur un **point courant**, aucun des deux serveurs ne paraît tourner sans
condition : ONLYOFFICE demande les droits d'administrateur (et sa documentation vise Windows Server) ; Collabora demande un
Linux, donc WSL 2 ou un conteneur, dont l'activation demande un administrateur et la virtualisation. Le cas (ii) du §4.4
est donc **probable pour les deux serveurs** ; il n'est pas établi tant que T12b n'a pas conclu.

### 1.3 nonies Ce que la v17 a vérifié

**Au dépôt**, tête `28479a52`, lecture, `grep`, `sed -n`, `git log`, `git show`, `git diff`, sans essai de code [V] :
- **intégrations** (`git show --stat`, `git diff --stat 52339cf8 HEAD -- src tests docs/guide docs/formats`) : `7129ee55`
  (T3a : `access/service.ts`, `sync/{contents,service}.ts`, `sync-server/authority.ts`, essai nouveau
  `sync-depot-ecrivain-limite.test.ts`, 584 lignes) ; `dd69c3ab` (T2c : `documents/{index,one,service}.ts`,
  `core/formats/pieces.ts`, `docs/formats/MATRICE.md`, `docs/guide/08-documents-modeles.md`, essai nouveau
  `documents-one-gros.test.ts`, 633 lignes, et `documents-sans-borne.test.ts`) ; `2f9d3406` (`ap-T0`, dont
  `src/core/access/catalog.ts` +3 lignes et `tests/unit/migrations-frozen.test.ts` +4) ; journal des contrats :
  `docs/CONTRACTS.md:426` (T3a, « `ContentCycle.filesDenied?` ») et `:428` (T2c) ; statut : `docs/STATUS.md:73` (UC-26,
  « tranche T2c (D-SD-14 A) intégrée ») et `:89` (UC-42, « tranche T3a … intégrée ») ;
- **registre** à `28479a52` : l. 513-516 (`sd-T2c`, avec ses finitions : « en plus `docs/guide/08-documents-modeles.md`,
  `src/core/formats/pieces.ts` et `docs/formats/MATRICE.md` ») ; l. 517-521 (`sd-T3a`) ; l. 539-541 (« État au
  2026-10-20 » : troisième, quatrième et cinquième vagues « approuvées […] et intégrées » ; notes des constructeurs
  « transmises aux sessions de domaine UC08, AP et SD ») ; l. 543-559 (ordre de passage des fichiers partagés ; l. 552 :
  `catalog.ts` et `access.test.ts` : « `ap-T17` → `sd-T1c` → `uc08-RJ` → `uc08-ACC-1b` → `ap-T6` → `ap-T9` → `ap-T15` →
  `ap-T14` » ; l. 556 : `recovery-fields.ts` : « `sd-T1c` → `ap-T15` → `ap-T14` » ; l. 559 : `docs/guide/**` :
  « `uc08-RO-2` → `uc08-FIP-b` → `uc08-ACC-4` ; les autres sessions demandent leur tour ») ; `sync/service.ts`,
  `sync-depot-ecrivain-limite.test.ts` et `documents-one-gros.test.ts` **ne figurent pas** dans cette table ; l. 88 : SD
  « prévu » ; à `157fb758` (branche d'intégration), l. 88 : SD « actif », zone « sa fiche,
  `src/backend/modules/sync/**`, `src/backend/sync-server/**`, `src/core/sync/**`, `src/core/contracts/api/sync.ts`
  (journal par la coordination), `src/backend/modules/documents/**`, `src/renderer/features/sync/**`,
  `src/renderer/features/documents/**`, essais `sync*`, `documents*`, notes `docs/conception/COEDITION_*.md` ;
  partagés selon la table d'ordre de passage » [V, `git show 157fb758:docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`] ;
- **`ap-T0` intégrée, `ap-T17` non** : `git log origin/claude/cool-curie-c6snmd --grep='tranche T0)'` rend `2f9d3406`
  (« Assistants : contrat commun, migration providers.0003_runs_scope, RunLedger et bouchons (UC-41, tranche T0) ») ;
  `--grep=T17` ne rend rien ; T17 est le renommage du groupe de droits (fiche `assistants-projet-admin` à `28479a52`,
  l. 1017 ; à la tête de sa branche `58d17949`, l. 1504 et l. 1679 : « `catalog.ts:64` ; `tests/unit/access.test.ts` »,
  « prête [P] après T0 et O-16 ») ;
- **décision nouvelle** : Q-DES-DOC (b) du 20 octobre 2026 (`DECISIONS.md:184`), qui touche le §4.3 point 16 ; la v17 la
  relève sans l'appliquer ;
- **décisions du 20 octobre que la v17 ne relevait pas** (v17.1, mineur 1 de la relecture de la v17 ; commits `5980292`
  et `01edd39`, absents de la liste de la v17) [V, `sed -n` de `docs/DECISIONS.md`] : **Q-RO-SH (a)** (`DECISIONS.md:183` :
  « un rédacteur de réunion à portée partielle dont les rôles permettent de partager les enregistrements du projet
  partage la transcription ou l'audio de sa réunion, demande l'autorisation, arrête le partage et en supprime les
  copies, selon ses rôles ; le partage reste soumis à l'autorisation du responsable de l'espace ») ; **UC08-PERIMETRE**
  (`DECISIONS.md:185` : « Tout garder : le périmètre de la fiche `uc08-visibilite` […] est construit en entier ») ; et
  `bedbb95` (une session par domaine : cette fiche est tenue par la session SD). Lecture des effets [V au code, H pour
  la suite] : le partage passe par `recordingShares.publish`, méthode d'écriture visant le projet (`catalog.ts:446`) ;
  `accountWritesInProject` (`access/service.ts:699-708`) admet le dépôt de tout compte actif qui tient une permission
  d'écriture atteignant le projet, sans lire la lecture seule d'un compte partiel : le dépôt du contenu partagé par ce
  rédacteur passe déjà (T3a intégrée, sur-approximation du §2.10) ; aucune décision « hors des rôles » n'est ajoutée
  (« selon ses rôles ») ; la lecture du contenu partagé par des lecteurs partiels est T5 ; détail et points ouverts au
  §4.3 point 27 ;
- **faits de la relecture de T12b** (2026-10-20 ; v17.1, complément de la coordination) [V du relecteur de T12b, relu
  par la v17.1 à la source par `curl` sur `raw.githubusercontent.com`] : (a) depuis la 9.4, l'installateur Windows de
  l'édition communautaire d'ONLYOFFICE n'installe plus PostgreSQL, RabbitMQ ni Python : leurs composants portent
  `Check: IsCommercial and not Is…Installed` (`exe/common.iss` à l'étiquette `v9.4.0.131`, l. 508-510 ; à `v10.0.0.176`,
  l. 513-515), alors qu'à `v9.3.1.11` ils n'avaient pas cette condition (l. 501-503) ; Redis l'avait déjà à la 9.3.1
  (l. 504) ; la consigne de la coordination citait aussi Redis « depuis la 9.4 » : inexact pour Redis (mineur 7 (a) de la
  même relecture) ; conséquence [H, à établir par T12b] : la liste des prérequis Windows de T12b section 1 (Erlang,
  RabbitMQ, PostgreSQL, Redis) vaut pour l'édition commerciale et pour l'installateur « Prerequisites », pas pour
  l'installateur communautaire publié ; (b) le réglage `requireIpFilterRule` (filtre d'hôtes WOPI) est absent du code du
  service à la révision `3e71b09` (sous-module `server` de l'étiquette `v10.0.0`, [V du relecteur]) — `default.json`,
  `utils.js` et `wopiClient.js` relus à cette révision : aucune occurrence — et présent à `master`
  (`Common/config/default.json:286`, `"requireIpFilterRule": true`) ; la note T12 (`COEDITION_LICENCES.md:95`) le date
  « depuis la v10.0 » : demande à la coordination, §3.5 point 9 ;
- **T3a, code intégré** : `sync/service.ts:2664-2667` (`filesDenied` vidé à chaque passe, comme `filesPending`) ;
  `:3036-3064` (ligne du bilan) : la recherche de l'écriture qui porte un contenu refusé ne lit que les écritures en
  attente **du titulaire du jeton** (`… AND account_id = ? …`, `:3039`) ; compte nommé par le nom gardé avec l'écriture
  (`:3050`), sinon par le registre des comptes du poste ; deux fins de ligne (`:3060-3063`) ; `sync/contents.ts:103`
  (`filesDenied?`) et `:655-658` (lecture du `403 no_write_access`) ; essais
  `tests/integration/sync-depot-ecrivain-limite.test.ts` (1) à (12) (`:156-454`) ; titre de (12) (`:454`) : « droit rendu
  en cours de cycle », alors que le montage présente le premier `PUT` de X sous un autre compte (`compte-sans-ecriture`,
  `:473`) ;
- **T2c, code intégré** : `documents/service.ts:364` (`O_NOFOLLOW` si `noFollow`), `:1829` (appel direct :
  `copyToNewFile(sourcePath, temp, …, { noFollow: true })`), `:2017` (relevé d'une copie `.one`, `noFollow`) ; commentaire de
  `setArchived` (`:2256-2261`, « point ouvert ») et `:2266` (copie `.one` jamais relue à l'archivage) ;
  `tests/integration/documents-one-gros.test.ts:19` (« les deux essais de liens sont ignorés sous Windows ») face à **trois**
  `it.skipIf(process.platform === 'win32')` (`:435`, `:449`, `:464`) ; `docs/guide/08-documents-modeles.md:82-83`
  (« copie trop volumineuse » parmi les refus du relevé) ; `docs/formats/LECTEUR_ONE.md:11` (« … la même capture par
  descripteur, limitée à 16 Mio ») ;
- **notes des constructeurs** : `docs/chantiers/controle/notes/2026-10-20-notes-constructeurs.md` l. 105-137 (reportées au
  §3.1, T3a et T2c, et au §3.5 ; T3a-f pour les défauts des relectures).

Produits tiers, lus le 2026-10-20 (mineur 3 de la relecture de la v16) :

| Fait | Niveau | Source |
|---|---|---|
| Le dépôt d'ONLYOFFICE construit un **second installateur Windows, « Prerequisites »** : cible `exe-pr` (`Makefile` l. 339) qui produit `…-Prerequisites-<version>-x64.exe` (l. 51) à partir de `prerequisites.iss` (l. 543-544) ; il embarque PostgreSQL, win-acme, Redis, Erlang, RabbitMQ, OpenSSL, Python et deux Visual C++ (l. 205 ; `prerequisites.iss` l. 94-104, `Source: "redist\…"`) et les installe par les variantes `Dependency_AddBundled*` (`prerequisites.iss` l. 181-210), qui extraient le fichier embarqué (`ExtractTemporaryFile`, `products.iss` l. 87-331) ; il exige lui aussi les droits d'administrateur (`PrivilegesRequired=admin`, `prerequisites.iss` l. 49) | [V] | [ONLYOFFICE/document-server-package](https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/master/Makefile) `Makefile`, `exe/prerequisites.iss`, `exe/products.iss`, branche `master` à `ff85db83` (`git ls-remote`), lus par `curl` le 2026-10-20 |
| L'installateur principal (`common.iss`, cible `exe`, `Makefile` l. 540) n'appelle que les variantes qui **téléchargent** (`Dependency_AddRedis` … `Dependency_AddOpenSSL`, `common.iss` l. 1497-1518), et seulement hors mode silencieux (`if not WizardSilent()`, l. 1488) | [V] | [`exe/common.iss`](https://raw.githubusercontent.com/ONLYOFFICE/document-server-package/master/exe/common.iss), même révision |
| Version publiée v10.0.0 (« Latest », 12 octobre) : actifs `onlyoffice-documentserver.exe` (« 874 MB »), deux `.rpm`, deux `.deb` et les sources ; **aucun installateur « Prerequisites »** parmi les actifs de cette version | [V] (WebFetch de la page des actifs) | [releases/expanded_assets/v10.0.0](https://github.com/ONLYOFFICE/DocumentServer/releases/expanded_assets/v10.0.0), 2026-10-20 |
| Taille exacte de `onlyoffice-documentserver.exe` v10.0.0 : **916 210 008 octets** (≈ 873,8 Mio), prérequis non compris ; découpé comme l'installateur de Project OS (`split-installer.mjs:10`, morceaux de 28 Mio), il ferait à lui seul 32 morceaux | [V] (`curl -I -L`, en-tête `Content-Length` ; calcul) | [onlyoffice-documentserver.exe](https://github.com/ONLYOFFICE/DocumentServer/releases/download/v10.0.0/onlyoffice-documentserver.exe) |
| Installateur « Prerequisites » publié ailleurs (site de l'éditeur) et sa taille | [N] | `www.onlyoffice.com` et `download.onlyoffice.com` : « CONNECT tunnel failed, response 403 » par le mandataire du conteneur, le 2026-10-20 |

Conséquence [H, à établir par T12b, sections 1 et 4] : une installation **hors ligne** d'ONLYOFFICE est prévue par
l'éditeur, sous la forme de deux installateurs (serveur, puis prérequis embarqués), tous deux en administrateur ; qu'un
installateur de prérequis soit **publié**, et sa taille, restent à établir ; la v16 concluait trop vite que l'installateur
« télécharg[e] ses prérequis » (vrai pour l'installateur principal seulement).

### 1.3 decies Ce que la v18 a vérifié

**Au dépôt**, tête `c76c0dd` de `claude/chantier-sd-documents`, lecture, `grep`, `sed -n`, `git log`, `git merge-base`,
`git merge-tree`, sans essai de code [V] :
- **commits depuis la v17.1** (`368bbf7`), sept [V, `git log --oneline 368bbf7..c76c0dd`] : T12b `5d79c39`, `b3a33b6`,
  `4ca7f52`, `bffbfa6` (livraison : mineurs 1 et 2 de la troisième relecture, rangée de livraison du §3.5) ; `8f8052c`
  (Q-SD-18 et Q-SD-19) ; T3a-f `3fc1dfe`, `c76c0dd` ;
- **décisions** : `docs/DECISIONS.md:201` (Q-SD-18) et `:202` (Q-SD-19), dans la section « Synchronisation des documents
  (session `SD`, branche `claude/chantier-sd-documents`) » (`:197`) ; citées au §4.2 ter ;
- **branche d'intégration** : `origin/claude/cool-curie-c6snmd` est à `128724b4` (2026-10-20, 14 h 18 UTC) [V,
  `git ls-remote origin`, puis `git fetch` de cette branche ; la v17 la lisait à `157fb758`]. `128724b4` fusionne
  `8f8052c` (« Intégration de la branche de domaine sd-documents (fiche, décisions du propriétaire, livraisons
  approuvées) ») : la note et la rangée de T12b, la fiche v17.1 avec sa rangée de livraison et les deux décisions y sont
  [V, `git merge-base --is-ancestor` vrai pour `5d79c39`, `bffbfa6`, `8f8052c`] ; **T3a-f n'y est pas** (faux pour
  `3fc1dfe` et `c76c0dd`) et s'y fusionne **sans conflit** [V, `git merge-tree --write-tree origin/claude/cool-curie-c6snmd
  c76c0dd`] : depuis `8f8052c`, la branche d'intégration ne change, dans `src/` et `tests/`, que
  `src/core/access/catalog.ts` et `tests/unit/access.test.ts` [V, `git diff --stat`] ; **`ap-T17`** (`80250b0`,
  « Accès : le groupe de droits « Fournisseurs et assistants » devient « Utilisation de l'IA » (UC-41, tranche T17,
  D7) ») y est fusionnée par `bdf9589` [V, `git merge-base --is-ancestor 80250b0` : vrai]. À `128724b4`, ni le registre,
  ni `docs/STATUS.md`, ni `docs/CONTRACTS.md` ne nomment T12b, T3a-f ou T17 [V, `git show 128724b4:<fichier>` et
  `grep` : rien ; `git diff --stat 157fb758 128724b4` ne touche aucun de ces fichiers] ; la ligne 552 du registre reste
  « `ap-T17` → `sd-T1c` → `uc08-RJ` → … » et la ligne 88 dit SD « actif », « T12b puis T1c (après `ap-T17` sur
  `catalog.ts`) » ;
- **registre à la tête de la branche SD** : `grep -n "T3a-f\|T12b"` de `REGISTRE_RESPONSABILITES.md` : rien (l. 88 : SD
  « prévu », la branche SD partant de `28479a52`) [V] ;
- **T3a-f, code livré** : `sync/service.ts:3036-3073` (ligne du bilan : prédicat `carries` `:3039`, recherche tout compte
  `carried` `:3056`, borne `LIMIT 2000` dite dans le commentaire qui la précède) ; décompte « … en attente (autre compte
  ou ancien nœud) » `:3094` ; **boucle d'envoi, non touchée** : `:2669` (`SELECT * FROM sync_ops WHERE state = 'pending'
  AND node = ? ORDER BY local_seq LIMIT 2000`, tous comptes) et `:2670` (`mine` : les seules écritures du titulaire) ;
  essais `sync-depot-ecrivain-limite.test.ts:463` (titre de (12)), `:502` ((13)), `:530` ((14)) ;
  `documents-one-gros.test.ts:20-21` (« cinq essais sont ignorés sous Windows ») et cinq
  `it.skipIf(process.platform === 'win32')` (`:452`, `:466`, `:481`, `:562`, `:579`) ; `documents/service.ts:1829` et
  `:2017` (`noFollow`) inchangés.

**Apports de T12b** (note `docs/conception/COEDITION_SERVEUR_FOURNI.md`, livrée par `bffbfa6`, relue pour la v18) : ce
qui sert à concevoir T13s, sans reprendre la note. Chaque point renvoie à ses lignes, où la note donne sa source et sa
marque ([V, src-N], [S], [N] ou [H]) ; rien n'est décidé ici.
- (a) **Verdicts** : `non établi` pour les deux serveurs (`COEDITION_SERVEUR_FOURNI.md:449`, `:451`) ; les documents lus
  établissent des conditions **nécessaires**, pas qu'elles **suffisent** ; aucun essai sur un poste Windows (`:32-36`,
  `:457-481`). Conditions nécessaires lues, qui sont celles que l'écran de T13s nommera (Q-SD-19) : ONLYOFFICE par son
  installateur Windows : droits d'administrateur, installation dans `Program Files` et sous `HKLM`, trois services
  Windows à démarrage automatique (`:67-76`) ; voie WSL 2, pour les deux serveurs : activation par un administrateur,
  Windows 10 version 2004 ou plus (condition de `wsl --install`) ou Windows 11, virtualisation (`:207-211`) ; voies
  conteneur : Docker Desktop payant pour une administration, Rancher Desktop réservé à Windows 11 ou Windows Server 2025
  avec une connexion à Internet permanente, Podman Desktop [S] (`:215-223`, tableau `:239-241`).
- (b) **« Une fois » ou à chaque mise à jour** : par l'installateur Windows d'ONLYOFFICE, l'élévation revient à chaque
  mise à jour (`:239`, `:360`) ; sous WSL 2, l'activation est faite une fois, et l'import d'une distribution sans droits
  une fois WSL activé est [H], à essayer (`:213-214`). Voir le §4.3 point 28.
- (c) **F2a** : l'installateur par utilisateur de Project OS lancerait un installateur qui exige l'élévation
  (ONLYOFFICE) ou devrait embarquer une distribution WSL ou une image (Collabora) (`:132`, `:483-497`). **Hors ligne** :
  depuis la 9.4, l'édition communautaire d'ONLYOFFICE n'installe plus PostgreSQL, RabbitMQ, Redis ni Python (Redis au
  moins depuis la 8.3.3) ; il lui reste OpenSSL et deux runtimes Visual C++, dont tailles et droits de redistribution
  sont [N] ; l'installateur « Prerequisites » **ne figure pas parmi les actifs de la v10.0.0** [V, src-9] ; sa
  publication sur le site de l'éditeur, citée par un extrait de recherche [S], reste [N] ; il embarque surtout ce qu'elle
  n'utilise plus [H, déduit par la note] (`:78-99`, `:95-99` ; v18.1, mineur 5 de la relecture de la v18 : la v18
  écrivait « n'est pas publié », sans la portée ni les marques de la note)
  — la liste « Erlang, RabbitMQ, PostgreSQL, Redis » de la spécification de T12b (§3.1, section 1) vaut donc pour les
  éditions payantes. Collabora : archive WSL avec CODE à construire, taille [N]. Morceaux de 28 Mio ajoutés : 32
  (ONLYOFFICE natif), 33 (son image Linux), au moins 17 (Collabora) (`:314-327`).
- (d) **Contrôles de construction** : un serveur copié par `extraResources` ne serait ni refusé ni inventorié ; la note
  dit ce que T13s doit ajouter (inventaire borné comme `ONE_MPL_EXCEPTION`, contrôle du paquet et des prérequis
  embarqués) (`:173-188`).
- (e) **Voie réseau** : (a), relais par le point, recommandée pour les deux serveurs [P] (`:503-508`) ; sous WSL 2 en
  NAT, le serveur joint le point par l'adresse de l'hôte, en HTTPS, et doit accepter le certificat du point ; le mode
  « mirrored » demande Windows 11 22H2 ou plus et des règles Hyper-V réglées par un administrateur (`:283-284`) ; aucun
  code de `src/` ne vérifie un certificat pour une fenêtre Electron (`:266-270`).
- (f) **Mémoire** : ONLYOFFICE (image Linux) « 4 GB or more » ; machine virtuelle WSL 2 jusqu'à la moitié de la mémoire
  par défaut ; poste de point de 16 Go plutôt que 8 [H], à mesurer par T13s (`:291-304`).
- (g) **Limites gratuites** : `restreignent le choix` pour les deux serveurs (`:453`, `:455`) : « up to 20 recommended »
  pour ONLYOFFICE, sans limite dure dans le code de la 10.0.0 ; « suitable for home use » pour Collabora ; binaire publié
  et options de l'image [N] (`:369-394`).
- (h) **Correctifs** : rythme irrégulier d'ONLYOFFICE (près de cinq mois entre la 9.4.0 et la 10.0.0), une version de
  CODE toutes les une à trois semaines ; avis « High » de Collabora sur le serveur lui-même (CVE-2026-77276, corrigé en
  26.04.2.2) ; ni avis ni `SECURITY.md` d'ONLYOFFICE sur GitHub ; (α) laisse une faille ouverte jusqu'au prochain
  installateur de Project OS (`:332-367`).
- (i) **Requêtes du serveur ONLYOFFICE** : adresses de lecture et de rappel portées par le jeton JWT, donc dans la
  configuration signée par le point ; `wopi.requireIpFilterRule` absent du code de la 10.0.0 (`:401-410`), écart déjà
  demandé pour la note T12 (§3.5, point 9).
- (j) **Ce qui reste à vérifier** (point (vi), `:545-567`) : essais de chaque voie sur un PC Windows 10 et un PC Windows
  11 ordinaires ; pages d'exigences des éditeurs ; tailles et licences des prérequis embarqués ; limites compilées ;
  import WSL sans droits ; comportement derrière le relais ; mémoire réelle. Q-SD-18 (« Décider sans essai ») dispense
  la décision d'attendre ces essais ; elle ne les retire pas de la construction : T13s les porte par ses essais (1) et
  (5) (§3.1, T13s).

### 1.3 undecies Ce que la v18.1 a vérifié

**Au dépôt** (2026-10-23), tête `18ea335` de `claude/chantier-sd-documents` et branche d'intégration `976bcdce`, après
`git fetch --all --prune` ; lecture, `grep`, `sed -n`, `git log`, `git merge-base`, `git diff`, sans essai de code [V] :
- **commits depuis la v18** (`3dd4b40`) sur la branche SD [V, `git log --oneline 3dd4b40..18ea335`] : `079e9f9` et
  `56ceda6` (fusions de la coordination, dont `c08a1ac9`) ; `5c63a0f` (contrat de T1c) ; `dde3b67`, `070b7eb`, `adc3bd4`
  (Q-SD-20 à Q-SD-23 écrites dans `DECISIONS.md`) ; `b7298bd`, `2bed432`, `598cd81` (PAUSE : T1c interrompue, note de
  reprise) ; `18ea335` (fusion de `976bcdce`, qui apporte la revue, le plan de reprise et l'intégration `fdb6bc69`). La
  fiche n'a pas changé depuis `3dd4b40` [V, `git diff --stat 3dd4b40 18ea335 -- <fiche>` : vide] ;
- **intégrations** : `fdb6bc69` fusionne `adc3bd4` sans les commits PAUSE : **`sd-T3a-f` est dans la branche
  d'intégration** [V, `git merge-base --is-ancestor c76c0dd origin/claude/cool-curie-c6snmd` : vrai], avec Q-SD-20 à
  Q-SD-23 ; le contrat de T1c (`5c63a0f`) n'y est pas [V, même commande : faux]. **Registre** (à `976bcdce`) : ligne
  `UC42.depot-bilan-finitions` (l. 323) encore « prévu » et section des intégrations « Inscrite, prévu » (l. 597-600) : la
  marque « intégré » de `sd-T3a-f` n'est pas écrite (§3.5, demande 12) ; `sd-T12b` « intégré `128724b4` » (l. 322,
  592-595) ; `ap-T17` « intégré `bdf95890` » (l. 574, 590-591) ; `uc08-E2-b` et `uc08-FRR` fusionnées par `45794a5`,
  SEC-1 par `e4b4f8d` (titres des commits) ;
- **table d'ordre de passage** (registre à `976bcdce`, l. 560-582 ; la relecture de la v18 la lisait l. 557-579 à
  `56ceda6`) : règle O-20 l. 562-570 ; `catalog.ts` et `access.test.ts` l. 574 (`ap-T17` (intégrée) → `sd-T1c` →
  `uc08-RJ`, puis les tranches d'UC08 et d'AP « à leur tour » ; `uc08-ACC-1b` retirée ; `sd-T3`, `sd-T3d`, `sd-T11`,
  `sd-T4`, `sd-T4p` à inscrire à leur moment A) ; `access/service.ts` l. 576 (`uc08-FRR` → `uc08-FIP-a` → `uc08-RO-2` →
  `uc08-T1a` → `uc08-T1c` → `uc08-T1g-n` → `uc08-FIP-b` → `uc08-T2a`, puis `sd-T4` ; `uc08-ACC-3` retirée) ;
  `recovery-fields.ts` l. 578 (`sd-T1c` → `ap-T15` → `ap-T14`) ; `assert-writable-inventory.ts` l. 579 ;
  `docs/guide/**` l. 581 (`uc08-RO-2` → `uc08-FIP-b` → `uc08-T2b` ; `uc08-ACC-4` retirée ; « les autres sessions
  demandent leur tour ») ; zone SD l. 582 (`documents/{index,managed}.ts` et `sync-server/authority.ts` : `uc08-FIP-a`
  et `uc08-FIP-b` y prennent leur tour, attribution C-3 avec SD). **`documents/service.ts` n'est dans aucune rangée**
  (zone SD, l. 88) ;
- **réponses aux demandes de la fiche** (registre l. 667-674) : 1, 4, 5 et 9 écrites par la coordination ; 3 aux points
  ouverts de `STATUS.md` (`:97`) ; 6 et 8 inscrites ; 7 inscrite dans la table ; 2 répondue (la mention de l'entrée
  `sd-T2c` vaut inscription) ; 10 faite pour `sd-T12b` et `ap-T17`, en partie pour `sd-T3a-f` (inscrite « prévu ») ; 11
  sans réponse écrite. **Limite du contrôle automatique** (l. 325-330 et 676-681) : la table des responsabilités n'est lue
  que jusqu'à `UC30.conservation-audit` (les lignes `UC26.evaluation-serveur-fourni` et `UC42.depot-bilan-finitions` ne
  sont pas contrôlées) ; la table « Chevauchements connus » jusqu'à CH-59 ;
- **décisions** (`docs/DECISIONS.md` à `976bcdce`, identique à `18ea335`) : section SD l. 198 ; Q-SD-18 l. 202, Q-SD-19
  l. 203, Q-SD-20 l. 204, Q-SD-21 l. 205, texte complet de la question de Q-SD-18 l. 206, Q-SD-22 l. 207, Q-SD-23 l. 208
  (la v18 citait `:197`, `:201`, `:202`, lignes de la branche SD avant la fusion de Q-CF-F) ; Q-SD-18 à Q-SD-21 portent
  désormais « *Remplacée par REV-EQ-1 (2026-10-20) : sans objet, aucun serveur fourni.* » ; Q-SD-17 (l. 177) porte
  « *Remplacée par Q-SD-22, Q-SD-23 et REV-EQ-1 (2026-10-20) pour le serveur fourni ; la partie connecteur reste.* » ;
  section « Revue complète du propriétaire (2026-10-20) » l. 240-326 (droits l. 251-262, équipe l. 268-272, documents
  l. 314-316, IA l. 322-326) ; journal mot pour mot : `docs/revue/REVUE_2026-10-20.md` ; décisions UC08 du 20 octobre
  l. 210-223 (UC08-RELIRE-DOC l. 218, UC08-REGEN l. 219, UC08-RO-IMPORT l. 220, UC08-SIMPLIFIER l. 223) ; citées au §4.2
  ter et au §4.2 quater ;
- **plan de reprise** (`docs/revue/PLAN_REPRISE_2026-10-20.md`, validé par le propriétaire le 2026-10-23, `eb3b7ab`) :
  fuites prouvées l. 16 (régénération : UC08, « passage C-3 de `documents/service.ts` cédé par SD »), l. 21 (PC partagé :
  SD), l. 22 (serveur commun : SD, « chiffrage d'abord, puis construction ») ; attribution l. 46 ; ordre de SD l. 67-68 :
  « 1. fiche v18.1 […] ; 2. livrer `sd-T1c` (débloquée : `sd-T3a-f` est intégrée) après relecture ; 3. chiffrage REV-DR-6,
  7, 9 ; 4. fuite PC partagé ; 5. serveur qui vérifie » ; validation des chiffrages par le propriétaire l. 80 ;
- **fuite du PC partagé** (code à `976bcdce`, identique à `18ea335` pour `documents/**`, `renderer/features/documents/**`,
  `contracts/api/documents.ts`, `sync-server/**`, `hosting/**`) : cause relue au code, §3.1 `sd-FUITE-PC` ; constat de la
  coordination par sonde (`docs/revue/domaine-D-2026-10-20.md:348-350`) [V de la coordination] ;
- **fuite de la régénération** (UC08-REGEN, REV-DO-3 (a)) : `generate` (`documents/service.ts:1682`) remplit le document
  avec `dataContext` (`:1400-1409`, `items.list` non filtré, appelé `:1737`) [V, `sed -n`] ; tranche REGEN de la fiche
  `uc08-visibilite` (tour 3, branche UC08 à `4f14dcde`, lue par `git show`) : `generate` et une fonction privée nouvelle,
  essai `acces-generation-lecture.test.ts`, ni contrat, ni migration, ni écran, « prête dès l'attribution C-3 » [V,
  lecture] ;
- **un jeton par compte** (remplacé par REV-EQ-4) : `sync-server/authority.ts:2395-2412` (`issueToken`), révocation de tout
  autre jeton du compte `:2404-2406` [V] ;
- **serveur commun sur ce poste** : refus seulement si un autre exemplaire du même espace figure aux récents
  (`hosting/service.ts:283-300`), arrêt par la fermeture de l'entrée standard (`:551`) ; trois profils d'hébergement
  « conçu » (`sync/service.ts:100-127`, mêmes lignes aux deux têtes) ; certificat fourni en PEM (`HostingPage.tsx:213-216`),
  fabriqué hors du logiciel (`docs/exploitation/POINT_SYNCHRONISATION.md:202-246`) [V] ;
- **boucle d'envoi** (§4.3 point 29) : à `976bcdce`, `sync/service.ts:2669-2670` et décompte `:3094` ; sur la branche SD
  (T1c partielle), `:2675-2676` et `:3137` [V] ; `catalog.ts` : `documents.syncExternal` et `documents.pathToOpen`
  `:300-301` à `976bcdce`, `:307-308` sur la branche SD (contrat de T1c) [V] ;
- **P-8** [V, `git diff --stat origin/claude/cool-curie-c6snmd...origin/claude/<branche> -- src tests docs/guide`,
  `git worktree list`] : code non intégré seulement sur AP (`providers/**`, `ap-T0p`), CF (`connectors/**`, CF1a) et SD
  (T1c : `sync/{index,realign,recovery,recovery-fields,service}.ts`, `contracts/api/sync.ts`, `catalog.ts`,
  `renderer/features/sync/**`, essais) ; UC08, SEC, STU, SAV, PIL : fiches seulement ; aucune branche ne touche
  `documents/**`, `renderer/features/documents/**`, `sync-server/**` ni `hosting/**`. Fiches qui demandent un passage sur
  `documents/**` : `uc08-REGEN` (C-3 demandée à SD), PIL-CR-1 (fiche PIL v1 : « après REGEN d'UC08 sur `generate` si elle
  passe avant »), STU (lecture de `documents/migrations.ts:15-24`, sans écriture), SEC (correctif d'`importFile` décrit
  pour la coordination). Arbre de la construction de T1c : `.claude/worktrees/agent-aa2b131d81e7d744b` (verrouillé,
  `4ee9cde7` ; `sync/{realign,recovery,service}.ts` et trois essais) : aucun fichier de cette révision ni de
  `sd-FUITE-PC`. Le clone reste superficiel ;
- **messages de la coordination** : `c08a1ac9` appliqué par cette révision (§3.2, §3.3, §3.5, §4.3) ; `e6403753` (« reste
  du point 52 de CF (CH-105) et UC40/UC41 à AP ») fusionné et lu : sans effet sur la zone SD.

**UC08-SIMPLIFIER, UC08-RO-IMPORT et leurs remplaçants** (mineur 3 de la relecture de la v18) [D, cités au §4.2
quater] : UC08-SIMPLIFIER (`DECISIONS.md:223`) changeait UC08-PERIMETRE pour la première version (lecteur partiel en
lecture seule avec une seule exception ; documents liés, trois modes de désignation et remplissage partiel du CDC
reportés) ; UC08-RO-IMPORT (`:220`) refusait import et connecteur au lecteur partiel. Leur cœur est **remplacé** par
REV-DR-9, REV-DR-10 et REV-DR-11 (annotations de `DECISIONS.md:220` et `:223`) ; D-UC08-ACC (trois modes) par REV-DR-12
(a) ; Q-COPY et Q-ACC-W par REV-DR-6 ; le mot « régénère » de Q-DES-DOC par REV-DO-3 (b) (`:184`). Effets sur cette
fiche :
- **T5** (§3.1, note v18.1) : la « lecture seule » des copies partielles n'est plus une règle à part : ce que la grille
  marque « Modifier » se modifie depuis son propre PC, le serveur vérifiant (REV-DR-6, REV-DR-9) ; « seulement ce qui le
  concerne » couvre ses documents liés : déposer une nouvelle version, sans créer, supprimer, archiver ni régénérer
  (REV-DR-10, REV-DO-3 (b)). La part de T5 qui reste (fichier remis à la demande, invités, lecture d'un contenu par un
  compte partiel) garde sa conception ; la modification depuis une copie est la tranche à chiffrer `sd-ECRIT-COPIE` ;
  T5 est réécrite à son moment A, après le contrat de la grille (coordination) ;
- **règle écrite du §2.10** (écriture hors des rôles ajoutée à `accountWritesInProject`) : sans objet tant que la grille
  n'ouvre aucune écriture hors des rôles ; « Modifier, seulement ce qui le concerne » est une écriture **par** la grille :
  `accountWritesInProject` la couvre si la permission atteint le projet, ce que T5 vérifie à son moment A ;
- **§4.3 point 27** : la phrase « les tranches de la personne désignée (D-UC08-ACC) seront construites, sans report » est
  fausse depuis UC08-SIMPLIFIER, puis REV-DR-12 (a) : corrigée ;
- **aucune tranche prête** n'est touchée (T1c, `sd-FUITE-PC`).

### 1.4 Branches et arbres non intégrés (procédure P-8)

- **v18.1** (2026-10-23) : P-8 refaite après `git fetch --all --prune` (branches poussées et arbres de ce conteneur) :
  §1.3 undecies. Ce qui suit est la lecture des versions précédentes, avec leurs têtes.
- `git branch -a --no-merged HEAD`, relancé à la tête `fcb702ee` (v13) : les mêmes 24 branches qu'à `4a291a08` (limite : pas
  de `git fetch`) ; jetons nouveaux de la v13 (`accountWritesInProject`, `filesDenied`) : aucun. Recherche
  dans leurs différences avec la tête (`git diff HEAD...<branche> -- src`) des jetons `recovery-fields`, `sync_recovery`,
  `stationMethods`, `effect_absent`, `writeForms`, `core_pending_writes`, `appliedOnReturn`, `onOwnReturn`,
  `designatingMethods` : **aucun** (v12) ; la v11 avait cherché quatorze autres jetons (`refusedWrite`, `refused-write`,
  `pinParams`, `designate`, `capturing()`, `rowScopeAdmits`, `stationFiles`, `recoverable`, `resendOversize`,
  `presence-v1`, `contents-resume`, `grant`…) : aucun. `origin/main` porte deux commits que la tête n'a pas : deux flux
  de recette Windows (`.github/workflows/qualification-*.yml`), sans fichier de `src`.
  Les branches `coord-csvtail`, `coord-k17`, `mc-essai-88`, `-89`, `-90`, `mc17-essai`, `mc22-essai`, `mc28-essai` sont
  d'anciens essais d'intégration à base ancienne : elles touchent `sync/index.ts`, `sync/service.ts`, `authority.ts`,
  `access/service.ts`, `core/proposals.ts`, `connectors/*`, `documents/{index,readers}.ts` sans porter de fonction de
  cette fiche. Les autres ne touchent aucun fichier visé.
- Arbres de travail : ceux de T6, T1b, `fuites-preparation-divergences`, `fuites-message-fournisseur`,
  `fuites-historique-listes` (`e7c7ed4d`) et des neuf tranches lancées le 2026-10-19 sont intégrés. Les arbres
  `.claude/worktrees/wf_479d42bf-e3f-1` à `-3` portent encore, non commités, les fichiers des trois reprises documentaires
  **intégrées depuis** (`f0a70fff`, `989041f2`, `da565878`) ; `/dev/shm/cfC-rev-15254` et `/dev/shm/vg-head` sont des
  arbres détachés de relecture [V, `git worktree list`, `git status --short`]. Aucun ne touche `src/`. `cf-CF0` et
  `cf-E1b` sont en construction dans `.claude/worktrees/wf_36d785df-315-1` et `-315-2` (fichiers à l'en-tête), relus par
  l'arbre détaché `/dev/shm/rel-cf-E1b/tree` (état de la v13).
- **Arbres à la tête `b1806751` (v14)** [V, `git worktree list`, `git status --short`] : `cf-CF0` et `cf-E1b` dans
  `.claude/worktrees/wf_9585b7fa-da6-1` et `-2` (en finitions ; le premier modifie aussi
  `docs/conception/propositions-2026-10-17/connecteurs-familles.md`) ; `sd-T3a`, `uc08-E2`, `uc08-ACC-1a`, `sd-T2c`
  dans `wf_e1fdde96-548-1` à `-548-4` ; arbres détachés de relecture `/dev/shm/rel-sd-T2c-wt` et
  `/dev/shm/rel-sd-T3a-tree` (à `cdd64cdc`). Aucun ne touche un fichier de coédition, `docs/juridique/` ni
  `docs/conception/COEDITION_*`.
- **Arbres à la tête `52339cf8` (v16)** [V, `git worktree list`, `git status --short` de chaque arbre, 2026-10-20] :
  - `.claude/worktrees/wf_7a5f0ca1-042-1` (à `12395101`, **`ap-T0`**, quatrième vague) : `contracts/api/providers.ts`,
    `core/providers/{ask,consent,index}.ts`, `providers/{migrations,index,service,ask-service}.ts`, `providers/contexts/**`,
    **`src/core/access/catalog.ts`**, **`tests/unit/migrations-frozen.test.ts`**, `access-precisions-m.test.ts`, essais
    nouveaux ; arbres détachés de relecture `/dev/shm/rel-ap-T0-def` et `/dev/shm/rel-ap-T0-wt`, mêmes fichiers ;
  - `wf_51026898-fa3-1` (à `b1806751`, **`sd-T3a`**, finitions) : `access/service.ts`, `sync/{contents,service}.ts`,
    `sync-server/authority.ts`, `sync-depot-ecrivain-limite.test.ts` ; `-2` (`uc08-E2`) : `core/{handlers,proposals}.ts`,
    deux essais ; `-3` (`uc08-ACC-1a`) : `core/access/designation.ts`, un essai ; `-4` et `-9` (**`sd-T2c`**) :
    `documents/{index,one,service}.ts`, `core/formats/pieces.ts`, `docs/formats/MATRICE.md`,
    `docs/guide/08-documents-modeles.md`, deux essais ;
  - `wf_0289c9cf-814-2` (à `52339cf8`, verrouillé) : aucun fichier modifié à la lecture ; cinquième vague (`uc08-T8b` :
    `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts` ; `uc08-RO-1` :
    `src/core/access/partial-write.ts`, `tests/unit/acces-lecture-seule-regle.test.ts` ; registre l. 522-532) ;
  - `wf_9585b7fa-da6-1`, `-2` (à `b1806751`) : fichiers de `cf-CF0` et `cf-E1b`, **intégrées** depuis (`c48c2955`,
    registre l. 494) ; `wf_e1fdde96-548-1` à `-4` (à `cdd64cdc`) : état antérieur des tranches de la troisième vague ;
    `/dev/shm/rel-sd-T2c-wt`, `/dev/shm/rel-sd-T3a-tree` ne figurent plus à `git worktree list` ;
  - **aucun** ne touche `docs/juridique/` ni `docs/conception/COEDITION_*` ; `git branch -a --no-merged HEAD` : 24 branches,
    aucune ne touche ces chemins ni n'ajoute `coedit`, `wopi` ou `onlyoffice` (`git diff --name-only HEAD...<branche>`) ;
    `git grep -i "coedit\|wopi\|onlyoffice" HEAD -- src` : rien ;
  - fichiers de T1c tenus par un arbre en cours : `catalog.ts` et `migrations-frozen.test.ts` (`ap-T0`), `sync/service.ts`
    (`sd-T3a`) ; d'où l'ordre du §3.3.
- **Relevé de la v17, à la tête `28479a52`, dans le conteneur de la session SD** (mineur 2 de la relecture de la v16) :
  - **observable d'ici** [V] : `git worktree list` rend **deux** arbres : la copie principale `/home/user/project-os-desktop`
    (branche `claude/chantier-sd-documents`, à `28479a52`) et l'arbre isolé de la v17
    (`.claude/worktrees/agent-ae39ff9551d151f67`, à `28479a52`, verrouillé, sans fichier modifié avant cette révision) ;
    `git status --short` de la copie principale n'est pas lisible d'ici (garde de l'arbre isolé) ; aucun arbre
    `wf_*`, aucun arbre sous `/dev/shm` ; le dossier de sonde
    `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/` n'existe pas dans ce conteneur ;
  - **branches** [V] : le clone est superficiel (50 commits) ; `git ls-remote origin` rend 136 références, dont 122
    branches ; sont rapatriées et lues la branche d'intégration et les quatre branches des sessions de domaine actives
    (`git fetch origin` de ces cinq branches) : `origin/claude/cool-curie-c6snmd` (`157fb758`, registre et README),
    `origin/claude/chantier-ap-assistants` (`58d17949`), `origin/claude/chantier-uc08-visibilite` (`8adfbe26`),
    `origin/claude/chantier-cf-connecteurs` (`4cd5738a`), `origin/claude/chantier-sec-fuites-modules` (`f151749d`) ;
    `git diff --name-only HEAD...<branche>` ne rend que des documents : `docs/DECISIONS.md` et la fiche de chaque session
    (plus `docs/chantiers/SEC-fuites-modules.md`, et, pour CF, le registre et le README venus de la fusion de
    `157fb758`) ; **aucune** ne touche un fichier de T12b (`docs/conception/COEDITION_SERVEUR_FOURNI.md`,
    `docs/juridique/POINTS_A_VALIDER_LICENCE.md`), de T1c ou de T3a-f (`sync/service.ts`,
    `sync-depot-ecrivain-limite.test.ts`, `documents-one-gros.test.ts`) ; leurs fiches ne prévoient pas de tranche sur ces
    fichiers (CF1a, seule tranche déclarée prête de CF, vise `connectors/**` et ses essais ; SEC exclut `sync/**` et
    `documents/**`) ; `git grep -i "coedit\|wopi\|onlyoffice" HEAD -- src` : rien ;
  - **non observable d'ici** [N] : les 117 autres branches distantes (leurs commits ne sont pas dans ce clone
    superficiel ; la v16, dans un clone complet, en comptait 24 non intégrées, aucune sur ces chemins [V de la v16]) ;
    les arbres des autres sessions et de la coordination (`wf_*`, `/dev/shm/*`, l'arbre `wt-q`) ;
  - **constats du relecteur de la v16** (annexe finale, mineur 2), repris tels qu'il les a faits à `52339cf8` vers 01 h Z
    [V du relecteur] : `wf_0289c9cf-814-2` n'était plus verrouillé et portait, indexés, `src/core/access/partial-write.ts`
    et `tests/unit/acces-lecture-seule-regle.test.ts` (RO-1, intégrée depuis : `785839a7`) ; `-814-3` (T8b, intégrée
    depuis : `f0876a86`) ; `-814-7` (verrouillé, fichiers de RO-1 non suivis) ; arbre de vérification
    `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/audit/wt-q`
    (`coord-p6-sheetjs` à `d848508a`, depuis le 2026-10-14), avec des changements non validés de
    `scripts/check-package.mjs`, `dispatcher.ts`, `backend-app.ts`, `types.ts` et `main.ts` ; aucun ne touche un fichier
    de T12b ni de T1c ;
  - **à relever au moment A de T13s** (v18.1 : sans objet, T13s retirée) : `scripts/check-package.mjs`, que T13s prévoit d'étendre (T12b section 1), est
    modifié sans validation dans l'arbre `wt-q` selon le relecteur ; la coordination dit alors si ce changement est
    intégré, abandonné ou à reprendre ;
  - fichiers de T1c tenus par une tranche **en file avant elle** : `catalog.ts` et `access.test.ts` (`ap-T17`, registre
    l. 552 à `28479a52` ; intégrée depuis, `bdf95890`) ; aucun fichier de T12b ni de T3a-f n'est tenu.
- **Lecture unique de la procédure P-8 retenue par la fiche** (mineur 5 de la relecture de la v10). Textes [V] :
  - légende du registre (l. 47-48) : un chevauchement « `accepté` (partage légitime ou dette consignée : **ne bloque
    pas**, toute extension est un nouveau constat) » ;
  - « Reprise du 2026-10-14 — coordination seule » (l. 311-316) : « Le 2026-10-14, le propriétaire a arrêté Codex et
    Devin et confié toute la reprise à la coordination (Claude), seule agente sur le projet. **Les chantiers ouverts sont
    suspendus.** Les lignes ci-dessus gardent leur responsable historique pour la traçabilité, mais **seule la
    coordination fait évoluer le code** jusqu'à nouvel ordre. Rendre une fonction à un chantier passera par la procédure
    (`PROCEDURE.md`). » ;
  - la coordination l'applique ainsi depuis : `sync-fichiers-hors-portee` (2026-10-16, `sync/{reduced,realign,station,
    scopes}.ts`) et `realign-copie-chaque-cycle` (2026-10-17, `sync/service.ts`) ont été lancés et intégrés sur des
    fichiers de la zone de CH-80, encore marquée « actif » (l. 357-366, 432-438).

  **Lecture** [C, tirée du texte du registre et de son usage, jamais d'une décision du propriétaire] :
  1. une ligne « accepté » ne bloque pas (CH-40) ;
  2. une ligne de chantier ou de fonction ouverte **avant** le 2026-10-14 (CH-40, CH-49, CH-79 à CH-87,
     `TECH.integrite-audit`, M, O, K) est suspendue : ce n'est pas un « chantier en cours » au sens du critère des
     tranches prêtes ; son responsable historique reste cité ;
  3. un « chantier en cours » est un chantier lancé par la coordination depuis la reprise et non intégré. À la tête
     `fcb702ee` (registre `583f3d9c`) : **`cf-CF0` et `cf-E1b`** (fiche `connecteurs-familles`),
     dont les fichiers comptent dans la disjonction ; aucun de cette fiche ; `sd-T12`, `uc08-T8` et `cf-C` sont intégrés.
     **À la tête `52339cf8` (v16)** : `ap-T0`, `sd-T2c`, `sd-T3a`, `uc08-E2`, `uc08-ACC-1a`, `uc08-T8b`, `uc08-RO-1` ;
     `cf-CF0` et `cf-E1b` sont intégrées. **À la tête `28479a52` (v17)** : aucun chantier de code en cours (registre
     l. 539-541 : toutes ces tranches intégrées) ; les sessions de domaine révisent leurs fiches ; l'ordre de passage des
     fichiers partagés (l. 543-559) range les tranches en file ;
  4. toute tranche, prête ou non, n'est lancée qu'après le moment A de la procédure : la coordination inscrit ses
     fichiers au registre. Ce n'est pas une décision ouverte ; c'est la même règle que la mention « prête dès le moment A
     fait » de la fiche `uc08-visibilite` v11 (C-3) ;
  5. si le propriétaire relance un chantier suspendu, la coordination refait P-8 pour toute tranche qui touche ses
     fichiers.
  Conséquences : les motifs « CH-40 », « `TECH.integrite-audit` », « CH-79 à CH-87 » ne bloquent ni T0, T0r, T0n, T6r,
  T2c, T3a ni T8 ; seul reste l'ordre entre tranches (§3.3). La v10 bloquait sur CH-40 (« accepté ») et sur
  `TECH.integrite-audit`, mais ne citait ni CH-79 à CH-87 ni la reprise : elle appliquait le registre dans deux sens.
- **CH-40** (registre, l. 489, « accepté ») confie à R, pour la vague 7, `finance/service.ts`, `portfolio/service.ts`,
  `core/phases.ts`, `core/history.ts`, `core/baselines.ts` et `imports/service.ts`. Il ne bloque pas (point 1). Il dit
  aussi que R « ne change **aucune** déclaration de capture ni de réplication » : c'est déjà le partage de la fiche
  (déclarations à COORD).
- **`TECH.integrite-audit`** (registre, l. 294, 2026-10-12) donne à DATA `workspace/session.ts` et `core/items.ts`,
  branche `codex/corrections-access`, introuvable dans ce dépôt [V, `git branch -a`]. Suspendue par la reprise
  (point 2) : responsable historique cité, aucun blocage.
- [O] `core/{links,proposals,phases,baselines,projects}.ts` n'ont pas de ligne propre au registre hors les lignes de
  fonction de COORD (`UC09.phases-executees`, `UC21.dependances-noyau`, `UC33.propositions-noyau`…) et CH-40. Le moment A
  de T0n les inscrit (point 4 ci-dessus).
- [O] `meetings/**` : K pour la mission 4 (CH-49, suspendu) ; des tranches « en file » de `uc08-visibilite` y touchent
  aussi. T0m s'ordonne avec elles au moment A.
- [O] `connectors/**` et `providers/**` : chantier M (fournisseurs, ligne `M`, « actif », ouvert avant la reprise, donc
  suspendu, point 2) ; fiches `connecteurs` et
  `assistants`. Les cinq appels de `assertWritable` de ces modules sont dans l'inventaire de T0n avec M pour
  responsable (§2.2).
- [O] `hosting/**` et `renderer/features/hosting/HostingPage.tsx` : chantier O (hébergement du point, ligne `O`, « actif »,
  suspendu, point 2) ; T3d y ajoute l'alerte de place du point (ordre au moment A).
- Reste **sans responsable au registre** (ligne `sync-finance-portefeuille`, « reste ouvert ») et **hors de cette
  fiche** : clés `op-keys:<op>` jamais purgées au point, unité explicite fournie par l'API refusée sans conflit au rejeu
  du point, guide des conflits de capacité. La coordination les nomme.

### 1.5 Chantiers en construction ou inscrits : conséquences

| Chantier | Périmètre au registre [V] | Conséquence pour cette fiche |
|---|---|---|
| T6 (intégré, `5b755ca9`) | `finance/index.ts`, `portfolio/index.ts`, `sync/{service,index}.ts`, `sync-server/authority.ts`, `core/sync/conflicts.ts`, `ConflictsSection.tsx`, `setCapacity`, écrans de charge | Détection des écritures concurrentes : la fiche en dépend. CA-14 : tenu par T6b (intégrée). Défauts figés en `it.fails` (`tests/integration/sync-capacites-equipe.test.ts:934-1027`) : RV1 et A6 → T6r ; A2 et A3 (réunions) → T0m ; A5 (`baselines.capture`) → T0n |
| T6b (intégrée, `d7bd07e2`) | `types.ts`, `authority.ts`, essai `sync-forme-p-egale` | `writeForms` par genre d'entité ; T0n, T3 et T4 déclarent leurs genres `'P'` (`project`, `document`, `document_template`) **après** T0p |
| T2b (intégrée, `27160be4`) | `documents/{service,package,readers,odt,rtf,converter,conversions}.ts`, essais `documents*` | Aucune taille maximale en usage individuel ; `.one` de plus de 16 Mio : T2c (D-SD-14 A) |
| T1b (intégré, `90850a5c`) | `sync/realign.ts`, `sync/station.ts`, essais | Retire les contenus du travail non envoyé : **corrigé par T1c** (D-SD-9 A). T2, T3 et T4 attendent T1c |
| `fuites-preparation-divergences`, `fuites-message-fournisseur`, CS-1 | intégrés | Plus de blocage sur `documents/service.ts` ni sur `sync/service.ts` du fait de CS-1 |
| `fuites-historique-listes` (intégré, `e7c7ed4d`) | `access/service.ts` | Plus de blocage de T3a, T4 ni T5 sur ce fichier |
| `sd-T12`, `uc08-T8`, `cf-C` (intégrés : `f0a70fff`, `989041f2`, `da565878`) | `docs/conception/COEDITION_LICENCES.md` ; `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts` ; `docs/conception/CONNECTEURS_PRIORITES.md` | T12 intégrée ; Q-SD-17 tranchée le 19 au soir (§4.2 bis) : T12b complète son évaluation dans une note nouvelle, sans toucher la note T12 ; T13 et T13s attendent l'avis juridique (T13m par T13 ; v18.1 : T13s retirée, l'avis ne porte plus que sur le lien entre le connecteur et un serveur AGPL). Aucun de ces fichiers n'est touché par T12b ni par T1c |
| `sd-T2c`, `sd-T3a`, `uc08-E2`, `uc08-ACC-1a` (**intégrées** le 2026-10-20 : `dd69c3ab`, `7129ee55`, `c674e4a3`, `ac9058c7` ; registre l. 513-521 et 539-541) | T2c : `documents/{index,one,service}.ts`, `core/formats/pieces.ts`, `docs/formats/MATRICE.md`, `docs/guide/08-documents-modeles.md`, `documents-one-gros.test.ts`, `documents-sans-borne.test.ts` ; T3a : `access/service.ts`, `sync-server/authority.ts`, `sync/{contents,service}.ts`, `sync-depot-ecrivain-limite.test.ts` (`filesDenied` facultatif : `meetings-attachments.test.ts` et `sync-fichiers-geres.test.ts` inchangés) ; E2 : `modules/core/{handlers,proposals}.ts`, deux essais ; ACC-1a : `core/access/designation.ts`, un essai | Plus d'attente de T1c sur `sync/service.ts` du fait de T3a ; T3a-f (finitions de T3a et T2c, §3.1) reprend `sync/service.ts` et deux essais ; T2 n'attend plus T2c ; T0n n'attend plus E2 ; notes des constructeurs reportées au §3.1 |
| `cf-CF0`, `cf-E1b` (**intégrées** depuis la v15 : `5b6cd1a6`, `43d0b2ad`, `c48c2955` ; registre l. 494) | CF0 : `contracts/api/connectors.ts`, `connectors/{usable,service,migrations}.ts`, `core/connectors/catalog*`, écrans des connecteurs, `ProvidersPage.tsx`, essais, entrée de `migrations-frozen.test.ts` ; CF-E1b : `connectors/access.ts`, `connectors/index.ts`, deux essais | Plus d'ordre sur `migrations-frozen.test.ts` avec CF0 (intégrée) ; couplage d'essais T1c / CF-E1b écrit au registre (« la seconde intégrée rejoue les essais de réalignement de l'autre ») : T1c, seconde, rejoue `connectors-acces-realignement.test.ts` ; CF0 n'ajoute aucune méthode (fiche `connecteurs` l. 1655), donc rien à classer dans `recovery-fields.ts` |
| `ap-T0` (**intégrée** le 2026-10-20, `2f9d3406` ; registre l. 539-541) | `contracts/api/providers.ts`, `core/providers/**`, `providers/**`, `catalog.ts` (trois lignes du bloc providers), une entrée de `migrations-frozen.test.ts`, `access-precisions-m.test.ts`, essais | Plus d'attente de T1c du fait d'`ap-T0` ; à l'intégration de T1c, l'entrée de sa migration suit celle d'`ap-T0` dans `migrations-frozen.test.ts` (fichier de la coordination, registre l. 547-548) |
| `ap-T17` (**intégrée** `bdf95890` ; registre à `976bcdce`, l. 574 et 590-591 ; v17 : en file, l. 552 à `28479a52`) | `src/core/access/catalog.ts` (libellé du groupe, `catalog.ts:64`), `tests/unit/access.test.ts` (essai du libellé) (fiche `assistants-projet-admin` à `58d17949`, l. 1679) | Fichiers communs avec T1c : `catalog.ts` et `access.test.ts` ; **T1c commence après l'intégration d'`ap-T17`** (règle de la table, l. 545 : « une tranche ne commence sur un de ces fichiers que lorsque la tranche qui la précède dans la file est **intégrée** ») ; v18.1 : condition remplie |
| `uc08-T8b`, `uc08-RO-1` (**intégrées** le 2026-10-20 : `f0876a86`, `785839a7`) | T8b : `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts` ; RO-1 : `src/core/access/partial-write.ts`, `tests/unit/acces-lecture-seule-regle.test.ts` | Aucun fichier commun avec T12b, T3a-f ni T1c ; l'essai de cohérence de RO-1 ne vise que les règles `write` et `admin` de statut autre que `always` (fiche `uc08-visibilite` l. 1028-1029) : les quatre méthodes `always` de T1c en sont hors |
| Sessions de domaine UC08, AP, CF, SEC (branches `origin/claude/chantier-*`, à la lecture du 2026-10-20) | `docs/DECISIONS.md`, leurs fiches (§1.4, v17) | Aucun fichier commun avec T12b, T3a-f ni T1c ; `docs/guide/**` est rangé par la table d'ordre de passage (l. 559 à `28479a52` ; l. 581 à `976bcdce`) : la phrase du guide 08 visée par T3a-f est demandée à la coordination (§3.5) |
| `uc08-T0`, `uc08-T1e`, `cf-E1a`, `cf-E0` (intégrés) | écrans des projets et des connecteurs, `sync/copies.ts`, `connectors/{service,spreadsheet,policy}.ts`, `contracts/api/connectors.ts` | Aucun fichier d'une tranche prête de cette fiche (§3.3) ; T1c ne touche pas `sync/copies.ts` |
| `uc08-visibilite` v16 (approuvée, `52339cf8`), `connecteurs-familles` v12 et `assistants-projet-admin` v8 (approuvées, `337d1507`) | `access/**`, `meetings/**`, `connectors/**`, `providers/**`, écrans | T0m (réunions), T5 (lecteurs partiels, accès des personnes désignées), T1d (D-AP-1, D-AP-2) et T13 (famille de connecteurs) se coordonnent avec elles (P-8). **D-UC08-3 (boutons absents) est une tranche de `uc08-visibilite`** : cette fiche n'ajoute aucun contenu pour elle (CTRL-5) ; `DocumentView.tsx` et `TemplateView.tsx` sont des fichiers communs, ordre à fixer en P-8. Tranches en file qui touchent un fichier de T1c (v17, registre l. 552 à `28479a52`, qui fait foi ; l. 574 à `976bcdce`) : `ap-T17` (`catalog.ts`, `access.test.ts` : T1c après), puis T1c, puis RJ et ACC-1b d'`uc08` ; FRR d'`uc08` (`access/service.ts`) n'attend plus T3a (intégrée) ; ordre au §3.3. **Règle écrite pour `uc08`** : la tranche qui ouvre une écriture hors des rôles (D-UC08-ACC, mode « lecture et modification ») l'ajoute à `accountWritesInProject` (§2.10). **v18.1** : REV-DO-3 (e) et le plan de reprise ((c), l. 46) confient à SD les boutons de l'écran Documents (`sd-DOC-ECRAN`, à chiffrer) ; `uc08-ACC-1b` est retirée ; la règle écrite pour `uc08` est sans objet tant qu'aucune écriture hors des rôles n'est ouverte (§1.3 undecies) |
| `TECH.integrite-audit` (DATA, « en développement », 2026-10-12) | `workspace/session.ts`, `core/items.ts` (registre l. 294) | Suspendue par la reprise du 2026-10-14 (§1.4) : aucun blocage ; responsable historique cité |
| CH-79 à CH-87 (« actif » jusqu'au 2026-10-19 ; « intégré » depuis le registre `583f3d9c`) | `documents/converter.ts` (CH-79), `sync/**`, `dispatcher.ts`, `session.ts`, `call-context.ts` (CH-80), `core/contracts/api/**` (CH-81), `sync-server/**` (CH-82), `types.ts`, `backend-app.ts`, `capture.ts`, `catalog.ts` (CH-87) | Aucun blocage, dans les deux états du registre (§1.4) |
| `connecteurs` (CF-E0, CF-E1a, CF-E1b, CF8) | `connectors/**` (chantier M) | Les écritures de connecteurs seront captées par CF8 (D-CF-6 B) : CF8 passe les appels `pending-capture` de l'inventaire de T0n à `handled` (§2.2) |
| `sd-T3a-f` (**intégrée** par `fdb6bc69` le 2026-10-20 [V] ; registre à `976bcdce` : « prévu », l. 323 et 597-600 ; v18.1) | `sync/service.ts` (ligne du bilan), `sync-depot-ecrivain-limite.test.ts`, `documents-one-gros.test.ts` | T1c n'attend plus que la marque « intégré » de T3a-f pour sa livraison (O-20 ; §3.5, demande 12) |
| `uc08-E2-b`, `uc08-FRR` (**intégrées** par `45794a5`), SEC-1 (**intégrée** par `e4b4f8d`) (v18.1) | `providers/**`, `access/service.ts`, `access/citations.ts` ; `imports/**`, `portfolio/**`, `extensions/**` | Aucun fichier de cette fiche ; `uc08-FRR` ouvre la file d'`access/service.ts` (registre l. 576), devant `sd-T4` |
| `uc08-REGEN` (fiche `uc08-visibilite`, tour 3, branche UC08 : « prête dès l'attribution C-3 ») (v18.1) | `documents/service.ts` (`generate` et une fonction privée nouvelle), `tests/integration/acces-generation-lecture.test.ts` | Cession C-3 du passage de `documents/service.ts` demandée (§3.5, demande 13) ; ordre proposé avec `sd-FUITE-PC` |
| Construction de `sd-T1c` (reprise le 2026-10-23 ; arbre `.claude/worktrees/agent-aa2b131d81e7d744b`, verrouillé, `4ee9cde7` « WIP … à écraser ») (v18.1) | `sync/{realign,recovery,service}.ts`, essais de T1c | Aucun fichier de `sd-FUITE-PC` ni de cette révision ; T1c reste la seule tranche de la fiche sur `sync/**` jusqu'à sa livraison |
| Sessions STU, SAV, PIL (créées le 2026-10-23 ; fiches v1 sur leurs branches) (v18.1) | fiches seulement ; PIL-CR-1 demandera C-3 sur `documents/**` (génération du compte rendu, « après REGEN d'UC08 sur `generate` si elle passe avant ») ; STU lit `documents/migrations.ts:15-24` sans l'écrire | Aucun fichier commun aujourd'hui ; PIL-CR-1 prend son rang sur `documents/service.ts` à son moment A |

### 1.6 Ce qui manque face à l'exigence

1. Réplication des documents et des modèles par le canal existant.
2. Numérotation des versions concurrentes ; divergence de deux versions sur la même base.
3. Validation qui converge et couvre ce que le valideur avait reçu.
4. Copie de travail propre au poste, jamais remplacée d'office.
5. Report du travail en attente au réalignement, sans reporter ce qui sort de la portée (T1b), sans perte irréversible
   du travail non envoyé avant D-SD-9.
6. Écritures répliquées d'une ligne existante qui convergent (R-ECR v7), heure d'opération identique partout.
7. Savoir, dans un module, si l'opération est captée en équipe (T0, T0k).
8. **Écriture refusée au point jamais laissée appliquée sans arbitrage ; contrôles de l'état jamais rejoués à la
   réception** (R-ECR-7, T0r, T3, T4).
9. Dépôt d'un écrivain limité.
10. Modèles : clé « espace » au point, lecture et retrait alignés sur la décision d'accès, événements compris ;
    publication figée identique partout.
11. Restauration comme copie et sortie d'équipe avec du travail en attente.
12. Imports, packs, interface : formes rejouables.
13. Une méthode locale qui produit une opération captée (opération désignée).
14. **Travail non accepté jamais retiré sans le choix de la personne** : dossier de récupération propre au poste
    (D-SD-9 A), y compris le travail **sans fichier** d'un projet perdu, la saisie recouverte (classe β) et la valeur
    gardée par « prendre acte » que le réalignement remplacerait (T1c, T0r, T3c).
15. **Aucune limite de taille d'un document en usage individuel ; en équipe, tous les fichiers passent** (D-SD-5 : T2b
    intégrée, T3d) ; **un `.one` de plus de 16 Mio accepté sans texte extrait** (D-SD-14 A : T2c).
16. **Présence en direct et coédition au choix de l'administrateur** (D-SD-7 : T11, T12) ; **connecteur prêt vers le
    serveur de coédition que l'organisation met en place, solutions présentées, données exactes à saisir avec une aide
    pour les trouver ; aucun serveur fourni** (Q-SD-22, Q-SD-23, REV-EQ-1 : T13, T13m ; v18.1 : T13s retirée), sous
    réserve de l'avis juridique sur le lien entre le connecteur et un serveur AGPL.
17. **Contrôles de l'état et refus à tous les appelants de `assertWritable` et à tous les contrôles du statut d'un
    projet** (R-ECR-7 exhaustive, 48 relevés : T0n, T0m, T3, T8, et M pour `connectors` à la capture de ses écritures).
18. **Convergence de la ligne `projects`** (huit écritures avec `rev + 1`, aucune forme aujourd'hui) et des défauts A2,
    A3, A5 figés en `it.fails` (T0p, T0n, T0m, T6r).
19. **Version de plus de 128 Mio avant T3d** : état, numéro et chaîne de base écrits (§2.4, §2.6).
20. **Lignes figées écrites en équipe** (décision de jalon, clôture, référence de base, compte rendu publié) : jamais
    écrites sur un poste avant l'acceptation du point, numéro donné par le point (R-ECR-5 ; D-SD-16 A ; T0j, T0m-p).
21. **Dossier de récupération sans donnée du point** : liste des champs saisis, méthode par méthode, et seules les clés
    que l'opération a réellement changées (T1c, T0, T0n).
22. **État servi au-delà de 1 Gio** : un espace d'équipe riche en documents doit pouvoir être rejoint et réaligné
    (D-SD-5 ; T3e).
23. **Écriture d'une copie restaurée jamais rejouée à l'aveugle** : son effet n'est rétabli que lorsque le point sert
    l'opération (T1c).
24. **Lecture propre au poste appelée par une opération captée sans la rendre locale** (T3).
25. **Gestes de modèle hors ligne** selon D-SD-15 B (T4, T4p).
26. **Une modification n'est jamais enregistrée au nom d'un autre ; qui ne peut pas modifier un document l'ouvre en
    lecture seule** (REV-DO-3 (d) : `sd-FUITE-PC`, v18.1).
27. **Le serveur commun vérifie tout ; chacun modifie depuis son propre PC ce que sa grille permet ; un jeton par PC ;
    choix du poste du serveur commun et de l'hébergement ; certificat créé depuis le logiciel** (REV-DR-6 à REV-DR-10,
    REV-DR-12 (b), REV-EQ-2 à REV-EQ-5 : tranches à chiffrer, v18.1).

---

## 2. Conception

### 2.1 Principes [P]

- Le canal `ManagedFiles` / `/v1/contents` est réutilisé. Aucun second canal.
- Les octets ne vont jamais dans une opération. Une opération porte des `fileRef` et des métadonnées.
- Ce qui n'est pas déterministe est calculé à l'origine, puis désigné par une opération captée (§2.4, « opération
  désignée »).
- Jamais d'écrasement d'office : ni d'une copie de travail, ni d'une valeur saisie ailleurs.
- Une opération ne crée pas et n'attend pas à la fois : ce qui s'applique sur le poste et ce qui s'applique au retour
  du point sont deux opérations.
- Un fait qui dépend de l'acceptation du point (numéro de version, validation, publication) n'est écrit sur le poste
  d'origine **qu'au retour de l'opération au tirage**.
- **Un contrôle fondé sur l'état local** (document ou modèle archivé, brouillon, association, projet clôturé…) est joué
  **à l'appel et au point**, jamais au retour ni chez un poste qui reçoit. Là, le point fait foi
  (`replaySource === 'received'`, MC34-M-3 étendue, R-ECR-7a).
- **Aucune écriture refusée par le point ne reste appliquée sur son poste sans arbitrage** ; tout refus est présenté
  (R-ECR-7b).
- **Aucun retrait du travail non accepté sans le choix de la personne** (D-SD-9 A [D]) : ce qu'un réalignement, un
  refus du point ou la réception d'une écriture acceptée avant la sienne (classe β) retirerait du poste va dans le
  **dossier de récupération** (§2.8), jamais à l'effacement : **fichiers, travail sans fichier, saisie recouverte et valeur
  gardée par « prendre acte »**. Ce que la tête retire déjà (contenus du travail non envoyé, effet des écritures d'un projet
  perdu, valeur d'un conflit remplacée par l'état servi) est corrigé par T1c ; la copie de travail modifiée, par T2.
- **Taille** (D-SD-5 [D]) : aucune limite de taille d'un document en usage individuel (T2b, intégrée) ; un `.one` de
  plus de 16 Mio est accepté sans texte extrait (D-SD-14 A [D], T2c) ; en équipe, tous les fichiers doivent pouvoir
  passer (T3d). En attendant T3d, au-delà de 128 Mio (borne actuelle du transport), le fichier reste sur son poste avec un
  message clair (§2.4).
- **Mode individuel** : comportement inchangé, à deux exceptions écrites. (1) T0 : une opération captée garde une seule
  heure, lue la première fois. (2) T6 : une capacité ressaisie à l'identique par l'API met à jour heure et auteur (choix
  de T6). Les modules de documents gardent leur sortie anticipée et leur publication immédiate hors équipe
  (`session.capturing()` faux, T0 et T0k) [V, §1.3 point 4]. Les essais existants restent verts, sauf ceux listés au §3.

### 2.2 Règle R-ECR v7 : écritures répliquées d'une ligne existante [P]

**Constat** [V].
- Le poste d'origine applique son écriture tout de suite. Le point la lui renvoie au tirage (`authority.ts:1403`) ; il
  la saute (`sync/service.ts:2934`). Entre les deux, il rejoue les écritures des autres postes que le point a placées
  **avant** la sienne. L'ordre diffère donc entre l'origine et le point.
- Une écriture refusée par le point reste appliquée sur son poste, jusqu'à ce qu'une écriture reçue la recouvre. Rien
  ne garantit qu'une écriture reçue la recouvre (h2b, pc1).
- Un poste qui reçoit rejoue les contrôles de son propre état : une écriture acceptée au point peut y échouer (h4, h3,
  pc2).
- Une écriture égale ici peut changer la valeur ailleurs : rejouée sur un poste qui a une autre valeur.
- Tout effet qui dépend de l'ordre, de la valeur en place, de l'état local ou d'une écriture refusée diverge.

**Cas prouvés** :

| Cas | Sonde | Tête | T6 tour 3 | R-ECR v6 (mutation v6) | R-ECR v7 (mutation v7) |
|---|---|---|---|---|---|
| (i) Même clé, valeurs différentes, refus au point | C5, H1, sdv6 (i) | rouge (H1) | vert (capacités, H1) | vert | vert |
| (ii) Clés différentes, même ligne, colonne commune | sdv6 (ii) ×2 | sans objet | sans objet pour les capacités | vert ; rouge sans port | vert |
| (ii') Colonne JSON qui réunit des clés (RV1) | H2 | rouge | rouge (`it.fails`) | inchangé : T6r | inchangé : T6r |
| (iii) Même valeur sur deux postes (C10) | C10, H5, sdv6 (iii) | sans objet | vert (capacités) | vert | vert |
| (iii-X) Même archivage sur deux postes | rv7 (iii-arch) | sans objet | — | vert | vert |
| (iv) ABA | C17, sdv6 ABA ×4, sdv7 (iv-arch) | sans objet | vert (capacités) | vert | vert |
| (v) Écriture plus récente du même poste retenue pendant le retour de la précédente | P1, sdv6 « retenue » | — | vert | vert | vert |
| (v-X) Archivage, puis désarchivage retenu | rv7 (v-arch) | — | — | vert | vert |
| (vi) Heure lue deux fois | H4 | rouge (18 sur 60) | rouge (27 sur 60) | T0 | T0 |
| (vii) Écriture égale, puis changement concurrent de la même clé | C16, sdv7 (vii) | — | vert (capacités) | vert | vert |
| (viii) Contrôle qui ne protège qu'un changement, à valeur égale | sdv7 (viii) ×2 | sans objet | — | vert | vert ; rouge sous la règle d'entité de T6 tour 4 (assoc-2) |
| (viii') Écriture égale d'une clé mixte pendant l'écriture d'une autre clé | rvw8 (h1), sdv8 (h1) | — | — | vert | vert ; rouge sous la règle d'entité de T6 tour 4 |
| **(ix) Contrôle de l'état local rejoué à la réception** | rvw8 et sdv8 (h4), (h3), (h2) ; pc2 | rouge (pc2) | — | rouge | vert ; rouge sous `RECV_CHECKS` |
| **(x) Écriture refusée par un contrôle du module, non recouverte** | rvw8 et sdv8 (h2b), (h3) ; pc1 | rouge (pc1) | — | rouge | vert ; rouge sans état validé porté, ou sans refus présenté |
| **(xi) Écriture figée appliquée sur son poste avant le refus** | sdv8 (h4-inv), (h7), (h7b) | — | — | rouge | vert ; rouge sous `NO_RETURN_APPLY` |
| **(xii) État figé différent d'un poste à l'autre** | sdv8 (h7b) | — | — | rouge | vert ; rouge sous `NO_POINT_EQUAL` |

(Les sondes (vii) s'appellent `vi-c16`, les sondes (viii) `assoc-1`, `assoc-2` dans `sdv7-modeles-v6.test.ts`.)

**Responsables** (CTRL-5).
- Détection et arbitrage des écritures concurrentes : T6 (intégré), puis T6b (intégrée, `d7bd07e2` : `writeForms`,
  CA-14) ; chaque module déclare ses genres en forme P dans la tranche qui lui donne son port au retour (T0n, T3, T4).
- Appel du port au retour : **K, en T0p** (`sync/service.ts`), après le commit de contrat de COORD (`onOwnReturn?`).
  La v9 le plaçait en T3 ; la ligne `projects` en a besoin dès T0n (ci-dessous).
- `session.capturing()`, `CaptureHook.journals?`, heure et identifiant de l'opération désignante : contrat de COORD
  (T0) ; implémentation par K (T0k, T3).
- **Écritures refusées (R-ECR-7b)** : mécanisme commun de K (T0r : sorte de conflit, classe par cause, appel des ports
  au point et sur le poste) ; contrat des ports par COORD (T0r) ; ports de chaque module par son responsable.
- **Dossier de récupération** (D-SD-9 A) : K (T1c, `sync/**`, dont la liste des champs saisis `sync/recovery-fields.ts`) ;
  chaque tranche qui ajoute une méthode captée y classe ses champs (comme l'inventaire de R-ECR-7a) ; chaque module y
  verse ce qu'il décide (documents en T3c, noyau en T0r).
- **Lignes figées** (R-ECR-5 étendue au noyau et aux réunions, D-SD-16 A [D]) : responsable du noyau (COORD) pour `decide`,
  `close`, `capture` (T0j) ; K ou C pour `publishMinutes` (T0m) ; appel au retour par K (contrat `appliedOnReturn` de T0p).
- La règle : COORD, dans `CONTRACTS.md` §9.
- Application dans chaque module : T6 pour `setCapacity` ; FORMATS pour les documents (T3, T4) ; R ou COORD pour
  `core/phases.ts` (T0n, T6r) ; responsable du noyau pour `core/items.ts` (T0r) et les autres appelants du noyau (T0n) ;
  responsable des réunions pour `meetings/service.ts` (T0m) ; DATA pour les imports (T8) ; U pour l'interface (T9).

**Règle.** Toute méthode captée qui modifie une ligne existante d'une table répliquée suit R-ECR-0 à R-ECR-7. Les objets
du noyau suivent la machinerie d'objets de K pour R-ECR-1 à R-ECR-4, et R-ECR-7 par T0r.

- **R-ECR-0, heure de l'opération.** Pendant une opération captée **ou désignante** (méthode locale qui déclare
  `designates`, §2.4), `session.now()` rend une seule heure : celle lue la première fois, inscrite comme `at` de
  l'opération captée ou désignée. Même heure au point et au rejeu (déjà le cas : `now()` rend `at`). Faux aujourd'hui
  (H4). Un appel imbriqué non capturable rend une opération **captée** non captée en cours de route (`dispatcher.ts:245`) :
  l'heure reste figée jusque-là, puis `now()` relit l'horloge, sans effet car une opération non captée n'est jamais
  rejouée. **Une opération désignée, elle, est rejouée** (au point et chez les postes qui reçoivent) : son heure et son
  identifiant d'opération sont ceux de l'ouverture de la désignation, pas ceux d'une lecture ultérieure (défaut majeur 2
  de la relecture de la v7, §8). **Une même méthode peut désigner plusieurs opérations** (`applyDivergence` en désigne
  deux) : elles partagent l'heure ouverte et ont chacune son identifiant (§2.4 ; défaut bloquant 5 de la relecture de la
  v8, §9). Tranche T0.
- **R-ECR-1, clés déclarées, valeur égale comprise.** Toute clé que l'écriture affecte est déclarée.
  - Écriture qui change au moins une clé : l'événement porte `changes` pour **toutes** les clés affectées ; une clé
    égale y figure avec `before` = `after` (comme l'unité et la période de `setCapacity`).
  - Écriture entièrement égale : aucun événement d'historique. Elle se déclare par `noteUnrecordedWrite` (T6), avec son
    entité et toutes ses clés. C'est la convention du §9 pour une écriture égale sans événement.
  - Raison : au point, `rememberEntityKeys` retient ces clés ; une écriture concurrente suivante de la même clé devient
    un conflit. Sans elle, le poste qui rejoue l'écriture égale y change la valeur, et diverge (cas vii) [V].
  - La détection de T6 s'applique : même clé, valeur différente, écriture concurrente d'un autre nœud → conflit
    présenté (« saisir », « prendre acte »).
- **R-ECR-2, affectation.** Une écriture ne lit pas la ligne pour calculer ce qu'elle écrit, sauf les clés de contexte
  de la règle 2 de T6. Interdits : `rev + 1`, une somme, une fusion. Une colonne JSON qui réunit plusieurs clés est
  écrite sous forme canonique : clés triées. Un compteur n'est permis que si sa valeur vient du point et qu'un port la
  rétablit (objets C4 : T0r ; ligne `projects` : `rev` fixée par le point, ci-dessous). À reprendre par leur responsable :
  `ui_team_templates` (`ui/service.ts:266, 298`, U, avant sa réplication en T9) ; `meeting_minutes_drafts`
  (`meetings/service.ts:1200, 1302`, table déjà répliquée ; divergence non sondée ici [H], [O] pour C).
- **R-ECR-3, colonnes et formes.** Chaque table range ses colonnes en trois classes, écrites dans sa déclaration :
  - **valeur** : écrite par les seules écritures de sa clé, par affectation. Jamais touchée par le port ;
  - **métadonnée pure** : `updated_at`, `updated_by` communs à la ligne. Écrite par toute écriture de la ligne, valeur
    égale comprise (R-ECR-4) ;
  - **colonne mixte** : sa nullité porte la valeur d'une clé, son contenu une métadonnée de cette clé. Exemple :
    `archived_at` (archivé ⇔ non nul ; heure de l'archivage), avec sa compagne `archived_by`. Écrite à **chaque**
    écriture qui porte la clé, valeur égale comprise : `archived_at` = heure de l'opération pour un archivage, nul pour
    un désarchivage.

  Chaque table suit **une seule** des trois formes suivantes :
  - **Forme A (affectation seule)** : ligne sans métadonnée pure ni colonne mixte. Affectation, clés déclarées
    (R-ECR-1), aucune sortie anticipée en équipe (R-ECR-4) ; ni port ni réécriture de métadonnée. Aucune table
    documentaire n'est dans ce cas. **Le rôle de projet n'est pas une forme A** : `role_assignments` est une colonne de
    la ligne `projects`, objet du noyau qui porte `updated_*` et `rev` (§1.2). La table `projects` n'est **pas** dans la
    machinerie d'objets de K : l'analyse C4 du point ne couvre que `items.*` et `proposals.create`
    (`authority.ts:820-849`) ; `projects` suit donc la **forme P**, avec `rev` fixée par le point (ci-dessous).
  - **Forme P (port au retour)**, obligatoire pour une ligne dont les clés sont écrites par des opérations séparées et
    partagent une métadonnée pure ou une colonne mixte (modèles ; documents par choix d'une forme unique du module).
    Affectation partout. Au retour d'une opération sur son poste d'origine, K appelle le port `onOwnReturn` de chaque
    module, à la place de l'opération dans l'ordre du point, dans la transaction du tirage, sans capture ni historique,
    jamais pour une opération reçue ni refusée. Le port :
    - réaffirme les métadonnées pures sans condition, avec `op.at` et `op.accountName` ;
    - réaffirme une colonne mixte **seulement si la ligne porte encore la valeur que l'opération a écrite**, et jamais
      pour la valeur nulle. Pour `archived_at` : `… WHERE id = ? AND archived_at IS NOT NULL` pour un archivage, rien
      pour un désarchivage ;
    - ne touche jamais une colonne de valeur ;
    - pour une méthode « au retour » (R-ECR-5, classe α), écrit l'effet lui-même, avec les valeurs portées par
      l'opération servie par le point.
    Résultat : la dernière écriture retenue par le point, partout. Une écriture refusée ne revient jamais (le port n'est
    pas appelé). Ses colonnes ne sont recouvertes **que dans la classe β** de R-ECR-7b ; sinon elle est α ou γ.
  - **Forme L (celle que T6 a intégrée)**, admise seulement pour une ligne dont **chaque écriture affecte toutes ses
    clés de valeur** (capacités : capacité, unité, période). Affectation quand la valeur change. À valeur égale :
    heure et auteur de la saisie posés par affectation, `noteUnrecordedWrite`, et refus sans conflit par
    `supersededEqualWrite` au point (I-5 A [D]). Prouvée sur les tours 3 et 4 de T6 (§1.3 point 9, adversariale
    approuvée au quatrième tour) [V]. CA-7 et CA-14 la conditionnent (§2.17).
  - **Jamais deux formes sur une même table.** Un port qui réaffirme et `latestWrite` ne commutent pas (contre-mutation
    v6 `LATEST_KEPT` : C10 « B écrit la première » rouge) [V].
  - **`supersededEqualWrite` et la forme P** [V, §1.3 point 6 ; code à `authority.ts:951-963`] : la règle intégrée par
    T6 est la **règle d'entité** (refus dès qu'un autre nœud a écrit quoi que ce soit sur l'entité). Elle n'est pas
    compatible avec la forme P : (h1) et (assoc-2) rougissent ; une écriture égale de `archived_at` refusée n'est pas
    recouverte par une écriture de la description. **CA-14 est tenu par T6b, intégrée** (`d7bd07e2`) : la déclaration
    `ReplicationDeclaration.writeForms` (`types.ts:349`) donne la forme **par genre d'entité** (`'A'`, `'P'`, `'L'`,
    `types.ts:361`), et `supersededEqualWrite` ne juge jamais une écriture égale d'un genre déclaré `'P'`
    (`authority.ts:954-955`) ; un genre déclaré sous deux formes n'en a aucune (`:2647-2653`). La v11 prévoyait une valeur
    unique par module (`writeForm`) : la relecture a montré qu'un module porte des tables de formes différentes et que le
    point ne connaît d'une écriture égale que son genre d'entité (mineur 6) ; T6b a suivi la forme par genre. Genres à
    déclarer `'P'`, chacun **après** T0p (commentaire de `types.ts:346-347`) : `project` (noyau, T0n), `document`
    (T3), `document_template` (T4). En forme P, la convergence ne dépend pas de ce refus : sans lui, C17 donne trois
    espaces identiques une fois que A a tiré ; contrôlés juste après le cycle de B, ils diffèrent encore, état
    transitoire (`c17-sans-refus.log`) [V].
- **Ligne `projects` : forme P, `rev` fixée par le point** (T0p, T0n, T6r ; défaut majeur 1 de la relecture de la v9,
  §10). Constat [V, tête] :
  - **huit méthodes** écrivent la ligne : `projects.update`, `phases.decide`, `projects.close`, `projects.reopen`,
    `projects.archive`, `projects.unarchive`, `projects.migrate`, `projects.revertMigration` (§0). Chacune joue
    `requireRev(project.rev, params.rev)`, puis écrit `rev = rev + 1`, `updated_at` et `updated_by` ;
  - `requireRev` est joué à l'appel, **au rejeu du point et au rejeu reçu**. Une `rev` qui diffère d'un poste à l'autre
    fait donc refuser au point toutes les écritures suivantes de ce poste (`CONFLICT`), et échouer à la réception une
    écriture acceptée par le point (`receivedFailed`) ;
  - le refus `CONFLICT` d'une `rev` périmée n'est présenté par aucune règle (`conflictOfRefusal`,
    `authority.ts:1104-1123`) ; rien ne réécrit la base au point, à la différence d'`analyze` pour les objets
    (`authority.ts:820-849`) ;
  - `pinnedParams` (`authority.ts:984-1002`) ne fige que des clés à la fois paramètres et clés de changements, pour une
    seule entité : il ne fige pas `rev` ;
  - l'ordre diffère entre l'origine et le point (§2.2, constat) : le poste d'origine saute sa propre opération au retour.
    Sans port, `rev`, `updated_at` et `updated_by` y gardent la valeur d'une écriture reçue plus tôt [H, raisonnement ;
    essai (xvii-b)].

  **Règle** [P] :
  1. **Colonnes** : valeurs (`name`, `code`, `description`, `fields`, `current_phase`, `status`, `method_version`,
     `role_assignments`) ; métadonnées pures (`updated_at`, `updated_by` **et `rev`**) ; aucune colonne mixte. La table
     suit la **forme P**. `rev` est une métadonnée pure dont la valeur vient du point.
  2. **Au point** : avant le rejeu, le point appelle la déclaration `ReplicationDeclaration.pointParams?(session, op)` du
     module noyau (contrat nouveau de COORD, appel de K dans `authority.ts`, T0n). Pour les huit méthodes, elle rend
     `params.rev` = `rev` du point. Les paramètres réécrits sont gardés et distribués par le chemin existant
     (`authority.ts:729-736`). `requireRev` passe donc toujours au point. La concurrence est jugée **par les clés**
     (détection de T6 sur l'entité `project`) et **par les contrôles de domaine** joués sur l'état du point : statut
     attendu (`phases.ts:428`), projet actif (`:401`), phase courante et prérequis (`decide`), `closureOverview`
     (`close`), `plan.blocking` et `revertible` (`project-migration.ts:57, 179-183`).
  3. **Au rejeu reçu** : `requireRev` n'est pas joué (R-ECR-7a) ; `rev = params.rev + 1`, par affectation depuis la
     valeur fixée par le point. Les contrôles de domaine ne sont pas joués non plus (R-ECR-7a).
  4. **Au retour sur le poste d'origine** : le port `onOwnReturn` du noyau (contrat et appel de K en T0p) réaffirme
     `rev = params.rev + 1` (paramètres servis par le point), `updated_at = op.at` et `updated_by = op.accountName`, sans
     condition, comme toute métadonnée pure de la forme P.
  5. **Écriture égale** : `projects.update` sort aujourd'hui sur valeur égale (`projects.ts:305`) ; en équipe, R-ECR-1 et
     R-ECR-4 s'appliquent (écriture déclarée par `noteUnrecordedWrite`). Le noyau déclare `writeForms: { project: 'P' }`
     (contrat de T6b, déclaration en T0n) : `supersededEqualWrite` ne la refuse pas sous la règle d'entité (CA-14).
  6. **Refus au point** : classe γ par défaut (`classOf`). Le port `refusedWrites.realign` écrit la ligne du point
     entière (valeurs, `rev`, `updated_*`, `role_assignments`), après versement au dossier de ce que la personne avait
     saisi. **Il ne retire jamais une ligne figée** : `milestone_decisions` refuse toute suppression
     (`core/migrations.ts:208-212`, « Une décision de jalon est un enregistrement officiel : ni modification ni
     suppression »). La v10 faisait retirer ici la décision de jalon de `decide` ou `close` : c'était impossible (majeur
     2 de la relecture de la v10). En T0n, un refus de `decide` ou de `close` n'offre donc que « prendre acte » (la
     décision reste sur ce poste, dite non synchronisée), limite écrite jusqu'à **T0j**, qui applique R-ECR-5 selon
     **D-SD-16 A [D]** (ci-dessous) : la décision n'est alors plus jamais écrite sur le poste avant l'acceptation du point.
  7. **Valeurs calculées sur l'état local** : `decide` et `close` enregistrent les prérequis vus
     (`recordDecision(..., checks)`). Ils sont calculés à l'origine et portés par l'opération (`session.pinParams`,
     contrat de T0 ; champ `checks` déclaré dans `pinnedFields`). Le point valide la décision sur son propre état, mais
     enregistre les prérequis portés ; un poste qui reçoit les enregistre tels quels. Les prérequis portent des titres
     d'objets (`CheckResult.failing`, `entities.ts:301-307`) : un champ de `pinnedFields` n'entre jamais au dossier de
     récupération (§2.8, liste des champs saisis). `migrate` et `revertMigration` recalculent aussi les **objets** depuis
     l'état local (`project-migration.ts:98-127`, `:228`) : cette partie est **hors de T0n** ; limite écrite, essai témoin
     (xvii-m) en `it.fails` ; la coordination nomme son responsable [O, technique].
  8. `assignRole` n'écrit ni `updated_*` ni `rev` (`phases.ts:207`) : il ne touche aucune métadonnée ; ses clés suivent
     R-ECR-1 (T6r).

  **Résultat attendu** : après chaque cas de (xvii), A, B et le point identiques, `rev` comprise. **Limites** : pendant
  qu'une écriture plus récente du même poste attend, la `rev` de ce poste peut reculer d'un cran au retour de la
  précédente ; l'écran recharge alors la fiche (même limite que « modifié le » en forme P). Après « prendre acte » d'un
  refus de la fiche, les valeurs et la `rev` du poste diffèrent du point jusqu'à la prochaine écriture reçue de la ligne ;
  aucune écriture suivante du poste n'est refusée pour autant, puisque le point réécrit `params.rev`. La v9 proposait un
  repli (« `rev` sans effet visible ») : il est **retiré**, il était faux (`requireRev` est joué au point et à la
  réception).
- **R-ECR-4, aucune sortie anticipée en équipe ; à valeur égale, aucun contrôle de changement.** Quand
  `session.capturing()` est vrai, une écriture égale à la valeur en place écrit quand même ses métadonnées pures et ses
  colonnes mixtes, et se déclare (R-ECR-1). Elle ne joue pas les contrôles qui ne protègent qu'un changement :
  « modèle de bibliothèque » (`documents/service.ts:1065-1067`) et « versions publiées » (`:1068-1070`, `:1083-1085`). Elle
  garde les contrôles du droit et de l'état de l'objet, **à l'appel et au point seulement** (R-ECR-7a). Au point, la
  valeur « égale » est jugée sur l'état du point : une écriture égale à l'origine qui change au point y joue ses
  contrôles. Hors équipe, un module garde sa sortie anticipée. T6 réécrit dans les deux modes (son choix, écrit ; limite
  acceptée par I-4 A [D]). `capturing()` n'a d'effet qu'après T0k [V, v6, `NO_CAPTURING`].
- **R-ECR-5, ligne figée et effet irréversible.** Une écriture qui fige une ligne (publication d'une version de modèle,
  déclencheur `:48-53`) ou qui retire un fichier du disque (abandon d'un brouillon de modèle) n'est écrite sur son poste
  qu'au retour (`appliedOnReturn`, contrat T3). À l'appel, elle écrit seulement une ligne propre au poste (« en attente
  du point »), pour être captée (`session.ts:264-270`). La publication porte l'état validé (**P-PUB**, §2.9). Une
  seconde publication est refusée au point et n'est appliquée nulle part.

  **D-SD-12 B [D]** : « B : publier une nouvelle version d'un modèle exige d'être connecté au point. » **D-SD-15 B [D]**
  (19 octobre 2026) : « B : publier un modèle et enregistrer une nouvelle version d'un modèle existant exigent d'être
  connecté au point ; créer un modèle reste possible hors ligne. » Gestes gardés : (1) `publishTemplateVersion` ;
  (2) `importTemplateVersion` (nouvelle version d'un modèle existant). Geste non gardé : (3) la création d'un modèle avec
  sa première version (`importTemplate`, `addFromLibrary`, `copyTemplate`, qui produisent `createTemplate` puis
  `recordTemplateVersion`) ; hors ligne, le modèle existe tout de suite sur le poste, sa première version reste
  « en attente du point » (classe α) et prend le numéro 1 au point (le modèle est nouveau : aucune version parallèle).
  - Un geste gardé est refusé **à l'appel** quand le poste n'est pas connecté au point (messages : « Publier une version
    de modèle exige la connexion au point » ; « Enregistrer une nouvelle version de modèle exige la connexion au point »),
    sans ligne en attente. Hors équipe, aucune garde. « Connecté » = le point a répondu à `/v1/health` depuis moins de
    15 s [P]. Si la liaison tombe entre l'appel et le tirage, l'opération reste « en attente du point » (classe α).
  - La garde (2) vaut aussi pour un modèle créé hors ligne et pas encore accepté : il « existe » sur le poste, et D-SD-15
    B ne distingue pas un modèle accepté d'un modèle en attente [P, lecture littérale de la décision].
  - Le numéro d'une version de modèle est donné par le point. Un second brouillon enregistré par un autre poste pendant
    que le premier existe est refusé au point (« brouillon déjà présent », classe α, gardé en attente avec son motif) :
    sous la garde (2), ce cas ne naît que d'une liaison tombée entre l'appel et le tirage.
- **R-ECR-5 pour les lignes figées du noyau et des réunions** (tranche **T0j**, sous-tranche **T0m-p** ; décision
  **D-SD-16 A [D]**, 19 octobre 2026 : « A : en équipe, une décision de jalon, une clôture, une référence de base et un
  compte rendu publié restent possibles hors ligne mais « en attente du point » ; ils ne sont écrits sur le poste qu'au
  retour du point, qui donne le numéro ; un refus est montré, et la personne garde son geste ou le verse au dossier de
  récupération. »). Constat [V, tête] : quatre écritures captées, déjà répliquées aujourd'hui, insèrent une ligne figée
  dans la transaction de l'appel :
  - `phases.decide` et `projects.close` : `milestone_decisions` (`recordDecision`, `phases.ts:277-293`), sans suppression
    ni modification possibles (`core/migrations.ts:208-212`) ;
  - `baselines.capture` : `project_baselines`, `number = MAX(number) + 1` lu sur le poste (`baselines.ts:74`), au rejeu
    reçu comme à l'appel, `UNIQUE (project_id, number)`, sans suppression ni modification (`core/migrations.ts:221-235`) ;
  - `meetings.publishMinutes` : `meeting_minutes`, `version = last + 1` lu sur le poste, sections lues dans le brouillon
    local, motif exigé pour une version suivante (`meetings/service.ts:1340-1362`, motif `:1349-1351`),
    `UNIQUE (meeting_id, version)`, sans suppression ni modification (`meetings/migrations.ts:85-93`).
  Effets à la tête :
  - (a) un refus au point (projet déjà clôturé par un autre poste, prérequis non remplis au point, référence déjà prise
    pour le même changement, `baselines.ts:70-72`) laisse la ligne sur son poste, sans port possible : divergence durable
    [H, lecture ; essai pc3-close] ;
  - (b) **références concurrentes** [V, sonde du relecteur de la v11, annexe F] : A et B capturent chacun une référence
    hors ligne ; **aucun** refus, aucun conflit, aucun `receivedFailed` ; le point et A ont RA = 2, RB = 3 ; B a RB = 2,
    RA = 3 : le rejeu reçu recalcule le numéro sur l'état du poste ; le même numéro désigne deux références officielles
    différentes, **en silence**. La v11 annonçait une violation d'unicité et un `receivedFailed` : c'était faux ;
  - (c) **comptes rendus publiés en concurrence** [V, même sonde] : la publication de B est refusée au point (VALIDATION
    « Indiquez le motif de la correction », la v1 de A étant déjà là) ; celle de A échoue sur B pour la même raison,
    après le CONFLICT du brouillon ; 2 `receivedFailed` ; B garde « v1 Lou : Texte de B », l'équipe « v1 Camille : Texte
    de A ».
  **Règle (D-SD-16 A)** : en équipe (`session.capturing()` vrai, hors rejeu), ces quatre gestes suivent R-ECR-5 :
  - **à l'appel** : contrôles complets (droit, `rev`, statut, phase, prérequis, bilan, motif) ; aucune ligne figée ; une
    ligne propre au poste « en attente du point » (`core_pending_writes`, `meeting_pending_publications`), qui suffit à
    capter l'opération (`session.ts:258-270`) ; les valeurs calculées sur le poste sont portées (`pinParams` : prérequis
    `checks`, instantané `snapshot`, sections du compte rendu `sections`) ;
  - **au point** : l'effet entier, avec le numéro donné par le point (`pointParams` ; `pointFields` : `number` de la
    référence, `version` du compte rendu) ; contrôles de l'état du point (R-ECR-7a) ;
  - **à la réception** : l'effet écrit avec les paramètres servis par le point (numéro, prérequis, instantané, sections),
    sans relire l'état local ni le brouillon local, sans contrôle de l'état local (R-ECR-7a) ; c'est ce qui supprime (b)
    et (c) chez les postes qui reçoivent ;
  - **au retour sur le poste d'origine** : l'effet écrit par K (contrat `appliedOnReturn` et `onApplied` de T0p), avec
    les mêmes paramètres ; la ligne en attente est retirée ;
  - **refus** : classe α ; la ligne en attente garde le motif ; l'écran le montre ; la personne choisit « garder » (le
    geste reste affiché, en attente, non retenu) ou « verser au dossier de récupération » (champs saisis seulement,
    §2.8) ; rien n'est jamais écrit dans une table figée du poste ;
  - **tant qu'un geste est en attente sur le poste d'origine** [P] : une clôture en attente fait refuser à l'appel toute
    écriture du projet (« Clôture en attente du point ») ; une décision en attente fait refuser un second `decide` de la
    même phase (« Décision de jalon en attente du point ») ; une publication en attente fait refuser une seconde
    publication du même compte rendu (« Publication en attente du point »). Contrôles de l'appel seulement (R-ECR-7a).
    Raison : c'est ce que la personne voit aujourd'hui (après une clôture, le projet n'est plus modifiable sur son
    poste ; après une décision, la phase a avancé ; après une publication, la suivante exige un motif), sans écrire de
    ligne figée ; ce n'est pas une règle métier nouvelle ;
  - une capture de référence en attente n'empêche pas une seconde capture : chacune reçoit son numéro au point ;
  - hors équipe, rien ne change.
- **R-ECR-6, valeur « dernière écriture acceptée par le point gagne ».** Là où un choix écrit l'admet (préférences,
  ADR-U1 §5), la valeur suit la forme P comme une métadonnée pure, sauf si une écriture plus récente du même poste sur
  la même clé n'est pas encore revenue (elle réaffirmera à son tour ; essai v). À faire confirmer par K et U [C].
- **R-ECR-7, contrôles de l'état et écritures refusées** :
  - **R-ECR-7a, contrôles de l'état local à l'appel et au point seulement.** Un contrôle qui lit l'état local (autre que
    la forme des paramètres) est joué à l'appel (`replaySource` nul) et au rejeu du point (`'point'`). Il n'est jamais
    joué au retour (port `onOwnReturn`, `onApplied`) ni au rejeu reçu (`'received'`) : le point l'a joué dans son ordre,
    avec le même code. Une garde d'idempotence (« déjà écrit ») reste permise. C'est MC34-M-3 étendue, comme K l'a fait
    pour l'accès (ADR-K11 §A.3) et T6 pour l'unité d'une capacité (contexte figé). **Table exhaustive** : elle liste
    **tous** les appelants de `assertWritable` des tables répliquées et les contrôles d'état des documents et des modèles
    (défaut majeur 1 de la relecture de la v7, §8) :

    | Module, méthode | Contrôles de l'état local (à l'appel et au point) | Tranche |
    |---|---|---|
    | `documents.setArchived` (désignante) → `documents.writeArchived` (désignée) | projet écrivable (`:2225, 2230`) ; fichier géré présent (`:2231-2233`) ; module sans `replication` aujourd'hui : rien n'est rejoué avant T3 | T3 |
    | `documents.recordVersion` | projet écrivable ; document non archivé (§2.4) | T3 |
    | `documents.create` | projet écrivable | T3 |
    | `generate`, `importVersion`, `syncExternal`, `applyDivergence` (désignantes, §2.4) | à l'appel seulement : `assertWritable` (`:1427, 1697, 1842`), modèle archivé (`:1688`), statut lu par `syncOne` (`:2010`) ; chaque opération désignée rejoue au point ses propres contrôles | T3 |
    | `associateTemplate` | bibliothèque (`:1065-1067`) ; versions publiées (`:1068-1070`) ; catalogue des méthodes (`checkAssociation`, `:886-889`) | T4 |
    | `dissociateTemplate` | versions publiées (`:1083-1085`) | T4 |
    | `setBindings` | brouillon (`:1180`) | T4 |
    | `publishTemplateVersion` | brouillon (`:1230`) ; archivé (`:1232`) ; association (`:1233`) ; validation (`:1234`) ; au point, état validé égal au sien (P-PUB) | T4 |
    | `discardTemplateDraft` | brouillon (`:1269`) | T4 |
    | `recordTemplateVersion` | archivé (`:1125`) ; brouillon déjà présent (`:1127-1129`) ; format (`:1132`) | T4 |
    | `core/items.ts` : `create`, `update`, `transition`, `delete`, `restore` | projet écrivable (`:195, 263, 329, 384, 404`) | T0r |
    | `core/phases.ts` : méthodes qui appellent `assertWritable` (`:191, 244, 324`), dont `assignRole` | projet écrivable | T0n, T6r |
    | `core/links.ts` (`:127, 167`) | projet écrivable | T0n |
    | `core/proposals.ts` (`:138, 421`) | projet écrivable | T0n |
    | `core/baselines.ts` (`:58`) | projet écrivable | T0n |
    | `core/projects.ts` : `projects.update` (`:282-283`) | `rev` (`requireRev`) ; projet actif (`assertWritable`) | T0n |
    | `core/phases.ts` : `decide` (`:323-324` ; phase courante, prérequis), `close` (`:400-401` ; `closureOverview`), `setStatus` pour `reopen`, `archive`, `unarchive` (`:427-428` ; statut attendu) | `rev` ; statut ; contrôles de domaine | T0n |
    | `core/project-migration.ts` : `migrate` (`:57`, `:67` ; `plan.blocking`), `revertMigration` (`:207` ; `revertible`, `:179-183`, qui compte les événements locaux) | `rev` ; statut ; contrôles de domaine | T0n |
    | `finance/service.ts` (`:104`) | projet écrivable | T0n |
    | `meetings/service.ts` (`:253, 511, 1111, 1132`) | projet écrivable | T0m |
    | `imports/service.ts` (`:592, 1061`) | projet écrivable ; module sans `replication` aujourd'hui (`imports/index.ts:34`) : rien n'est rejoué avant T8 | T8 |
    | `connectors/service.ts` (`:729, 786`), `connectors/mail-service.ts` (`:158, 262`) | projet écrivable | **sans objet aujourd'hui** (`connectors.*` déclaré non capté) ; la tranche qui capte ces écritures (CF8, D-CF-6 B, M) applique R-ECR-7a/7b avant de retirer `connectors.*` de `uncapturedMethods` |
    | `providers/service.ts` (`:664`) | projet écrivable | sans objet : tables propres au poste et `providers.*` non captées (exception écrite, M) |

    Numéros de ligne : relevés à la tête `4a291a08` (en-tête ; mêmes 48 relevés qu'à `dfacd919`). **Essai d'inventaire** (T0n) [P] :
    `tests/integration/assert-writable-inventory.test.ts` et sa liste `assert-writable-inventory.ts`. L'essai lit les
    sources de **tous** les modules de `src/backend/modules`, avec ou sans `replication`. Il relève deux motifs :
    `assertWritable(` et `\b(project|fresh|current)\.status\b`. Le premier jour, il trouve **48 relevés** (31 + 17).
    Chaque relevé figure dans la liste avec (fichier, fonction, motif, **statut**, responsable) :
    - `handled` : contrôle joué à l'appel et au point seulement (`replaySource !== 'received'`), avec ses essais (ix) et (x) ;
    - `open` : défaut connu, tranche nommée (au premier jour : `meetings/service.ts`, T0m) ;
    - `exception` : jamais joué dans une écriture rejouée, raison écrite (définition `projects.ts:187` ; lectures et aperçus
      `phases.ts:147, 388, 391`, `meetings/service.ts:478-479`, `connectors/service.ts:988, 1212` ; `providers/service.ts:664`,
      tables propres au poste, M) ;
    - `pending-capture` : module avec `replication` dont les méthodes sont déclarées non captées (`connectors/service.ts`,
      `mail-service.ts`) ; l'essai vérifie que `uncapturedMethods` contient encore le motif ;
    - `not-replicated` : module sans `replication` (`imports`, `documents`) ; l'essai vérifie que le module ne déclare
      toujours pas de `replication`.
    L'essai est **rouge** si : un relevé n'est pas dans la liste ; un relevé `handled` est joué au rejeu reçu (essai de
    comportement par relevé) ; un motif `pending-capture` quitte `uncapturedMethods` ; un module `not-replicated` déclare une
    `replication` alors qu'un de ses relevés garde ce statut (T3 et T8 doivent donc les classer). La v9 annonçait 33 relevés,
    ne lisait que les modules avec `replication` (26 sites en réalité) et ne voyait pas `phases.ts:428`. **Limite écrite** :
    un contrôle du statut écrit sous un autre nom de variable échappe au motif ; la revue de chaque tranche le vérifie.

  - **R-ECR-7b, aucune écriture refusée laissée appliquée sans arbitrage.** Chaque refus au point est rangé par
    **méthode et par cause** : le contrat est `classOf(method, error)` (défaut majeur 3 de la relecture de la v7, §8) ;
    `describe` rend la classe retenue quand elle dépend d'une valeur du point. **Toute cause non listée est γ** : un
    refus n'est jamais silencieux. Classes :
    - **α « au retour »** : rien n'est appliqué sur son poste avant l'acceptation (R-ECR-5) ; une ligne propre au poste
      seulement. Refusée : la ligne en attente garde le motif, le refus est présenté (« écriture non retenue par le
      point »), et la personne choisit : garder en attente, ou verser au dossier de récupération (retire la ligne ;
      D-SD-9 A). Rien à réaligner.
    - **β « recouverte »** : chaque refus possible au point par un contrôle du module a pour cause une opération acceptée
      avant elle, que le poste n'a pas encore reçue (sinon le contrôle de l'appel aurait refusé). Sa réception récrit
      **toutes** les colonnes que l'écriture refusée a écrites (valeur, métadonnée pure, colonne mixte). Le module
      écrit la liste des causes et de l'opération qui recouvre, avec un essai par cause. Le refus est présenté
      (`refused-write`, « prendre acte »). **Avant que la réception récrive ces colonnes, K appelle le port
      `refusedWrites.recover` du module et verse au dossier de récupération la saisie de la personne** (sorte
      `refused-value`, motif « recouverte par l'écriture de X acceptée avant ») : la saisie n'est jamais retirée sans
      son choix (D-SD-9 A ; défaut bloquant 2 de la relecture de la v8, §9). K reconnaît l'écriture à recouvrir par son état
      `refused` au journal et par l'entité touchée par l'opération reçue.
    - **γ « à arbitrer »** : tout autre refus (droit retiré, projet clôturé, objet inconnu du point, création refusée,
      contrôle de catalogue). Conflit `refused-write` (ou « droit retiré » pour un droit) présenté à l'auteur, avec
      « garder celle du point » (port `refusedWrites.realign` du module : écrit ici, sans capture, la valeur du point des
      seules colonnes qui portent encore la valeur refusée ; ce que la personne avait saisi (**valeurs et fichiers**) va
      d'abord au dossier de récupération, D-SD-9 A) et « prendre acte » (valeur gardée, non synchronisée, dite). **La valeur gardée par « prendre acte » ne survit à un
      réalignement que par le dossier de récupération** (§2.8, sorte `refused-value`).
    - Un refus pour un droit retiré est toujours γ, quelle que soit la méthode : aucune opération reçue ne le recouvre.
    - Un refus `NOT_FOUND` d'une opération qui dépend d'une création refusée (document, modèle, version) est γ **lié** à
      la création : il se résout avec elle (« garder celle du point » retire aussi les opérations dépendantes en
      attente ; « prendre acte » les garde, non synchronisées).

    **Causes par méthode** (un essai par ligne ; source : relecture de la v7 pour h2b, h3, h4, h4-inv, h7, h7b, cat-1,
    pc1, pc2) :

    | Méthode | Cause du refus au point (code) | Classe | Recouverte par, ou action |
    |---|---|---|---|
    | `setArchived` | projet clôturé ou archivé (`FORBIDDEN`) | γ | « garder celle du point » rétablit `archived_at` et `archived_by` du point [H, essai T3 (22)] |
    | | droit retiré (`FORBIDDEN`) | γ | idem |
    | | document inconnu (`NOT_FOUND` : création refusée, projet perdu) | γ lié | avec la création |
    | | fichier géré absent (`:2231-2233`) | γ | à sonder en T3 : si le point le juge, γ [H] |
    | `documents.create` | projet clôturé ; droit retiré | γ | « garder celle du point » verse la copie de travail, les versions en attente et les métadonnées au dossier de récupération, puis retire l'objet ici (D-SD-9 A) |
    | `recordVersion` | document archivé au point (`IMMUTABLE`) | α | ligne en attente avec le motif |
    | | projet clôturé ; droit retiré | α, γ pour le droit | versement au dossier de récupération ou garde en attente |
    | | document inconnu (`NOT_FOUND`) | γ lié | avec la création |
    | `acknowledgeParallel` | droit retiré ; version inconnue | γ ; γ lié | « garder celle du point » retire la ligne ici |
    | `updateTemplate` | droit retiré | γ | |
    | | modèle inconnu (`NOT_FOUND`) : création refusée | γ lié | avec la création |
    | | modèle supprimé par l'abandon de son seul brouillon, accepté avant | β [H] | la réception retire les lignes |
    | `associateTemplate` | versions publiées au point (`IMMUTABLE`) | β | la publication reçue porte l'association (P-PUB) [H, analogue de h2b] |
    | | **catalogue des méthodes** : méthode ou type absent ou qui n'est plus un type de document au point (`VALIDATION`, `checkAssociation`) | **γ** | « garder celle du point » rétablit l'association du point (`method_key`, `type_key`, `updated_*`) ; la réception de la version de méthode ne récrit **pas** l'association [V, cat-1 de la relecture v7] |
    | | bibliothèque | sans objet au point (`scope` jamais modifié) [V] | |
    | | droit retiré ; modèle inconnu | γ ; γ lié | |
    | `dissociateTemplate` | versions publiées au point | β | P-PUB [V, h2b] |
    | | droit retiré ; modèle inconnu | γ ; γ lié | |
    | `setBindings` | version publiée au point | β | P-PUB porte les correspondances [V, h3] |
    | | brouillon abandonné au point | β [H] | la réception retire la ligne |
    | | droit retiré ; modèle inconnu | γ ; γ lié | [P, h9] |
    | `publishTemplateVersion` | brouillon absent ; archivé ; association ; validation (`:1230-1234`) ; état validé différent du point (P-PUB) ; déjà publiée | α | ligne en attente avec le motif [V, h4-inv, h7, h7b] |
    | | droit retiré | γ | |
    | `discardTemplateDraft` | brouillon absent au point (déjà publié ou abandonné) | α | retrait contre modification : conflit, comme C7 de T6 |
    | | droit retiré | γ | |
    | `createTemplate` | droit retiré | γ | « garder celle du point » retire le modèle ici (après versement au dossier) [P, h8] |
    | `recordTemplateVersion` | modèle archivé au point ; brouillon déjà présent ; format | α | ligne en attente avec le motif |
    | `core/items.ts` (`create`, `update`, `transition`, `delete`, `restore`) | projet clôturé ou archivé au point (`FORBIDDEN`, distingué de « droit retiré » par T0r) | γ | « garder celle du point » écrit la ligne du point entière (voir ci-dessous) [V, pc1] |
    | | droit retiré | γ | |
    | | objet inconnu ; transition invalide | γ lié ; conflit `transition-invalid` existant | |
    | `projects.update` | même clé, autre valeur, écriture concurrente d'un autre nœud (détection de T6) | conflit `same-field` de T6 | « saisir », « prendre acte » |
    | | projet clôturé ou archivé au point ; droit retiré | γ | « garder celle du point » écrit la ligne `projects` du point entière, `rev` comprise (ci-dessus) [P, (xvii)] |
    | `phases.decide` | phase déjà décidée au point ; prérequis non remplis au point (`CONFLICT`, `VALIDATION`) | T0n : γ, « prendre acte » seul (la décision figée reste sur ce poste, dite non synchronisée ; limite écrite) ; T0j : **α** (D-SD-16 A) | T0j : rien d'écrit sur le poste avant le retour ; ligne en attente avec le motif ; garder, ou verser le commentaire et les réserves au dossier |
    | `projects.close` | projet déjà clôturé au point (`:401`) ; bilan refusé au point | idem | idem pour le bilan [P, pc3-close de T0j] |
    | `baselines.capture` | projet clôturé ; droit retiré ; référence déjà prise pour le même changement (`baselines.ts:70-72`) | T0n : γ, « prendre acte » seul ; T0j : **α** (D-SD-16 A) | T0j : numéro donné par le point (`pointFields`), jamais recalculé sur un poste, ni à l'appel ni à la réception ; ligne en attente avec le motif [P, A5b] |
    | `meetings.publishMinutes` | projet clôturé ; droit retiré ; brouillon identique au point ; **motif de correction absent alors qu'une version a été publiée entre-temps au point** (`VALIDATION`, `meetings/service.ts:1349-1351`) | T0m-p : **α** (D-SD-16 A) | version donnée par le point, sections portées ; ligne en attente avec le motif ; la personne peut publier de nouveau, avec un motif, une fois la version arrivée (geste nouveau, jamais automatique) |
    | `reopen`, `archive`, `unarchive` | statut du point différent du statut attendu (`:428`) | γ | port : ligne du point |
    | `migrate`, `revertMigration` | `plan.blocking`, `revertible` ou statut au point | γ | port : ligne du point ; objets : limite (xvii-m) |
    | Autres appelants du §2.2 (T0n, T0m, T8) | projet clôturé ; droit retiré | γ | port `refusedWrites` du module |
    | `phases.assignRole` | projet clôturé ; droit retiré | γ | port `refusedWrites` de `projects` (ligne du point entière) |

  - **Port des objets du noyau** (défaut mineur 2 de la relecture) [V, `theirs-1` de la relecture] : à la tête, après un
    conflit sur le même champ, la réception de l'opération gagnante par-dessus l'écriture locale refusée laisse
    `items.rev` de B à 3 contre 2 au point ; « garder celle du point », « écrit comme la réception », ne le corrige pas.
    Le port `refusedWrites.realign` des objets **écrit la ligne du point entière** (colonnes de valeur, `rev`,
    `updated_at`, `updated_by`), et `describe` porte ces valeurs (si le compte lit l'objet). R-ECR-2 n'admet un compteur
    que sur un objet du noyau **dont ce port rétablit la valeur**. Constat de la tête, confié à K : divergence durable de
    `rev` après tout conflit C4 refusé. Essai (pc1-rev) : trois espaces identiques, `rev` compris.
  - **Ce que le compte voit d'un refus** (défaut mineur 3, SEC-B-17) : `describe` ne rend les valeurs du point que si le
    compte auteur lit l'entité au point (§2.10). L'échec d'un rejeu reçu d'une opération d'un autre compte est signalé au
    compte choisi sur le poste par **« le nombre ; l'objet seulement si le compte choisi le lit »** ; essai : un compte
    choisi sans droit de lecture voit le nombre et aucun nom.

**Formes et classes pour les documents et les modèles** (FORMATS, forme P pour tout le module ; les classes sont celles du
tableau des causes) :

| Méthode | Clés (R-ECR-1) | Colonnes (R-ECR-3) | Contrôles de changement (R-ECR-4) |
|---|---|---|---|
| `writeArchived` (désignée par `setArchived`) | `archived` | mixtes : `archived_at`, `archived_by` (`document_details`) | aucun ; conservation de la copie à l'appel seulement, désignée à part (`recordVersion`) |
| `documents.create` | création | — | — |
| `acknowledgeParallel` | ligne d'ajout seul | — | — |
| `recordVersion` | création de version ; `templateId?` et création de la ligne `document_details` manquante, portés par l'opération (venant de `generate`) | valeurs, écrites **au retour** par le port | — |
| `updateTemplate` | `name`, `description`, `archived` | pures : `updated_at`, `updated_by` ; mixte : `archived_at` | aucun [V, mutation] |
| `associateTemplate` | `association` (`method_key` et `type_key` ensemble) | pures | sautés à valeur égale : bibliothèque, versions publiées [V, (viii)] ; `checkAssociation` gardé, à l'appel et au point (catalogue), même à valeur égale |
| `dissociateTemplate` | `association` | pures | sauté à valeur égale : versions publiées |
| `setBindings` | `versions.<id>.bindings` (ligne de brouillon) | pures du modèle | — |
| `publishTemplateVersion` | `versions.<id>.status`, plus l'état validé déclaré (association, correspondances, version de méthode) | écrite au retour (R-ECR-5) | — |
| `discardTemplateDraft` | `versions.<id>` (retrait) | écrite au retour | — |
| `createTemplate`, `recordTemplateVersion` | création | — | — |
| `generate` sur un document existant | aucune à l'appel : `template_id` (`documents/service.ts:1715-1720`) est écrit au retour avec `recordVersion` (R-ECR-7b : si elle est refusée, rien n'est resté écrit sur le poste d'origine) | — | — |

R-ECR-3 et R-ECR-4 ne demandent aucune migration. Deux migrations viennent d'ailleurs : `documents.0005` (T3) reconstruit
`document_details` et `document_versions` **sans leurs clés étrangères vers les modèles** (§2.3, §2.9 ; la v9 écrivait
« Aucune migration n'est nécessaire », à tort) ; R-ECR-5 demande `document_template_pending` (`documents.0008`, T4).

**Essais par tranche** (chacun rouge sans la pièce citée [V, §1.3 point 5 et v6]) :
- (i) même clé, valeurs différentes : conflit présenté, trois espaces identiques. Rouge sans R-ECR-1 ;
- (ii) clés différentes, même ligne, B plus tard puis horloge de B en retard : aucun conflit, trois espaces identiques,
  métadonnées comprises. Rouge sans port (forme P) ;
- (iii) même valeur sur deux postes : aucun conflit, trois espaces identiques. Rouge sans R-ECR-4 ou sans port ;
- (iv) ABA, dans les deux ordres d'heure : trois espaces identiques ;
- (v) écriture plus récente gardée (autre compte) pendant le retour de la précédente : la valeur ne recule jamais. Rouge
  si le port réaffirme une valeur ;
- (vi) horloge réelle, sans horloge à pas : trois espaces identiques, heures de création comprises. Rouge sans T0 ;
- (vii) écriture égale sur A, puis changement de la même clé sur B sans tirer : conflit sur B, trois espaces
  identiques. Rouge si les clés égales ne sont pas déclarées ;
- (viii) pour chaque contrôle de changement : ressaisie égale après un état qui ferait refuser un changement : aucun
  refus, ni à l'appel ni au point. Rouge si le contrôle est joué ;
- (viii') écriture égale d'une colonne mixte pendant l'écriture d'une autre clé de la ligne (h1) : trois espaces
  identiques. Rouge sous la règle d'entité de `supersededEqualWrite` ;
- (ix) pour chaque contrôle de l'état local (R-ECR-7a) : opération acceptée au point avant un changement local qui
  ferait échouer le contrôle chez le poste qui reçoit : appliquée, aucun `receivedFailed`, trois espaces identiques.
  Rouge si le contrôle est joué à la réception ;
- (x) pour chaque cause de refus (R-ECR-7b) : β : trois espaces identiques et refus présenté ; γ : conflit présenté,
  puis trois espaces identiques après « garder celle du point », divergence dite après « prendre acte ». Rouge si le
  refus n'est pas présenté ou pas recouvert ;
- (xi) pour chaque méthode α, dans l'ordre inverse (cause acceptée d'abord) : refusée, rien d'appliqué sur son poste,
  refus présenté, trois espaces identiques. Rouge si l'effet est écrit à l'appel ;
- pour chaque colonne mixte : (iii-X) même valeur sur deux postes et (v-X) valeur suivie de son contraire retenu.
- (xiii) pour chaque ligne du tableau des causes de R-ECR-7b : un essai, rouge si la classe est fausse ; une cause non
  listée est γ ;
- (xiv) inventaire (R-ECR-7a, T0n) : vert le premier jour avec les 48 relevés classés (`handled`, `open`, `exception`,
  `pending-capture`, `not-replicated`) ; rouge si un relevé n'est pas classé, si un relevé `handled` est joué à la
  réception, si `connectors.*` quitte `uncapturedMethods` avec un relevé `pending-capture`, ou si `imports` ou `documents`
  déclare une `replication` avec un relevé `not-replicated` ;
- (xv) opération désignée, **une ou plusieurs** : `importFile` (deux opérations), `generate` (nouveau : deux ; existant :
  une), `applyDivergence` (deux : l'écriture de donnée, puis `noteDivergenceApplied`), `createTemplate` en équipe, **horloge
  réelle et horloge à pas** : A, B et point identiques (empreintes) ; pour **chaque** opération désignée, les
  `events.operation_id` des événements écrits à l'origine sont égaux à ceux du point et de B (comparaison explicite des
  événements, qui sont hors empreintes) et **distincts d'une opération à l'autre** ; `generate` sur un document existant
  dont `recordVersion` est refusée (α) : `template_id` inchangé sur le poste d'origine ; rouge si l'heure n'est pas
  figée à l'ouverture, si un seul identifiant sert deux opérations, ou si `template_id` est écrit à l'appel (T0 (10),
  T3 (25b, 25c, 28)) ;
- (xvi) valeurs gardées (D-SD-9 A) : (a) classe β : la saisie recouverte est dans le dossier avant d'être récrite ;
  (b) conflit ouvert, ou résolu par « prendre acte », d'un projet gardé, puis réalignement : la valeur du poste est dans le
  dossier, la valeur du point est rétablie, trois espaces identiques ; (c) travail sans fichier d'un projet perdu (objet,
  réunion, capacité, rôle) : une entrée `operation` par écriture, lisible, exportable, effaçable ; (d) aucune valeur du
  point dans le dossier, ni champ de `pinnedFields` ou de `pointFields`, ni valeur lue dans un document (`applyDivergence`),
  **ni valeur d'avant l'écriture** : un champ renvoyé inchangé par l'écran (titre d'`ItemEditor.tsx:174`, nom, code et
  description de `ProjectSheet.tsx:47`) n'y est pas ; un champ réellement changé (renommage) y est ;
  (e) écriture `local` (trop grosse, à plusieurs transactions, interrompue après une transaction, non déclarée,
  déclarée non captée sur une table répliquée) d'un projet **gardé**, puis réalignement : entrée `operation`, fichiers des
  objets créés compris ; (f) écriture renvoyable (`old-node`, `not-registered`) d'un projet gardé : **jamais rejouée au
  réalignement** ; entrée versée et marque `effect_absent` ; effet appliqué seulement quand le point sert l'opération
  (renvoi accepté, ou opération envoyée par le dossier d'origine après l'état servi), jamais sur une réponse `duplicate`
  dont l'effet est déjà dans l'état servi. Rouge si une valeur ou une écriture disparaît sans entrée, ou si une écriture
  déjà retenue par l'équipe est rejouée sur ce poste (T1c (13) à (16g), T0r) ;
- (xvii) ligne `projects`, une ligne d'essai par méthode, horloge réelle, A, B et le point comparés `rev` comprise :
  (a) `projects.update` de clés différentes sur A et B sans tirer : les deux acceptées, identiques ; même clé : conflit
  `same-field` ; (b) B change la description pendant que A décide un jalon accepté avant : identiques, `rev`,
  `updated_at` et `updated_by` compris (rouge sans le port au retour) ; (c) `reopen`, `archive`, `unarchive`
  concurrents : le second refusé au point, conflit γ présenté, « garder celle du point » → identiques (`close` : (xvii-h)
  en T0n, pc3-close en T0j) ; `close` ou `setStatus` reçu sur un poste
  dont le statut local diffère : appliqué, aucun `receivedFailed` (rouge si `:428` ou `:401` est joué à la réception) ;
  (d) « prendre acte » d'un refus de la fiche, puis nouvelle écriture du même poste : acceptée (rouge sans `pointParams`) ;
  puis écriture reçue : `rev` identique partout ; (e) `migrate` reçu sur un poste dont la `rev` diffère : appliqué, ligne
  `projects` identique ; (f) `revertMigration` reçu sur un poste qui a des événements locaux après la migration :
  appliqué (rouge si `revertible` est joué à la réception) ; (g) `decide` : prérequis enregistrés identiques partout,
  même si B a changé un prérequis avant de recevoir ; (xvii-m) `migrate` reçu sur un poste dont un objet a une écriture
  locale en attente : objets identiques, **`it.fails`** avec limite écrite (hors de T0n) ; (xvii-h) `decide` et `close`
  refusés au point en T0n : conflit γ présenté avec « prendre acte » seul, aucune suppression tentée d'une ligne figée
  (rouge si le port lance un `DELETE` : déclencheur `IMMUTABLE`) ;
- (xviii) lignes figées en équipe (T0j, T0m-p, D-SD-16 A) : rien d'écrit dans une table figée sur le poste d'origine
  avant le retour ; numéro donné par le point ; deux captures concurrentes (dernière référence n° 1) : la première
  arrivée au point a le n° 2, la seconde le n° 3, **les mêmes lignes `project_baselines` sur A, B et le point** (A5b ;
  rouge à la tête : B a les deux numéros inversés, sans aucun refus ni `receivedFailed`, d'où une comparaison des lignes
  et non des compteurs) ; deux clôtures concurrentes : une seule décision partout (pc3-close) ; deux publications
  concurrentes : seule la v1 arrivée la première au point existe partout, la seconde est refusée et présentée (T0m-p) ;
  rouge si une ligne figée est écrite à l'appel ou si un numéro est recalculé à la réception ;
- (pc1-rev) conflit sur le même champ d'un objet : « garder celle du point » → trois espaces identiques, `rev` compris.

**Preuve** [V, §1.3 points 1 à 6] : `mutation_v6.py` (port, `capturing()`, affectation, modèles répliqués,
`updateTemplate` et `associateTemplate` sous R-ECR v6), puis `mutation_v7.py` :
- versions de modèle répliquées (pour que les empreintes voient les écarts) ;
- R-ECR-7a : contrôles de l'état sautés au rejeu reçu pour `associateTemplate`, `dissociateTemplate`, `setBindings`,
  `discardTemplateDraft` et la publication ;
- P-PUB : la publication porte l'association, les correspondances et la version de méthode validées à l'appel ; le
  point refuse si son état diffère ; un poste qui reçoit les écrit telles quelles ;
- R-ECR-5 : en équipe, la publication est écrite au retour (la mutation touche les métadonnées à l'appel pour être
  captée ; la conception écrit une ligne propre au poste) ;
- R-ECR-7b : refus d'un contrôle du module présenté (la mutation emploie la sorte `reference`, faute de
  `refused-write`).
Les 7 sondes sdv8, les 5 rvw8 et les essais des versions précédentes passent. Chacune des six contre-mutations fait
rougir l'essai annoncé. Non prouvés par la mutation [P] : la classe γ (port `realign`), l'abandon au retour, la
création refusée, l'opération désignée ; essais écrits en T0r, T3 et T4.

**Limites** [P] :
- Forme P : pendant qu'une écriture plus récente du même poste attend (autre compte, contenu), « modifié le / par » et
  « archivé le » de ce poste peuvent montrer l'écriture précédente, jusqu'au retour de la suivante. La valeur ne recule
  jamais (essais v et v-X).
- L'ordre du point fait foi, pas l'horloge : sous horloges décalées, « modifié le » peut reculer.
- Historique (`events`, reproduit, hors empreintes) : à valeur égale, l'historique de B garde sa saisie, celui du point
  la première. [O] pour T6 : limite écrite, ou événement « valeur confirmée » (CA-7).
- Classe α : hors ligne, l'abandon d'un brouillon de modèle et la première version d'un modèle créé hors ligne restent
  « en attente du point » sur leur poste ; une publication et une nouvelle version d'un modèle existant sont refusées à
  l'appel (D-SD-12 B, D-SD-15 B [D]).
- Classe γ, « prendre acte » : la valeur du poste reste, non synchronisée ; la divergence est dite sur le poste.
- Ligne `projects` : `rev` peut reculer d'un cran sur le poste d'origine pendant qu'une écriture plus récente attend ;
  après « prendre acte », `rev` diffère jusqu'à la prochaine écriture reçue de la ligne (ci-dessus). `migrate` : objets
  recalculés sur l'état local, hors de T0n (xvii-m).
- Lignes figées (décision de jalon, clôture, référence, compte rendu publié) : entre T0n et T0j, un refus au point
  laisse la ligne sur son poste, « prendre acte » seul (comportement de la tête, désormais présenté), et deux références
  concurrentes gardent des numéros inversés sur l'un des postes (comportement de la tête). Avec T0j et T0m-p (D-SD-16 A) :
  « en attente du point » jusqu'au retour, en ligne comme hors ligne ; numéro du point partout.
- Poste d'une version antérieure, sans le port ni R-ECR-7 : ses métadonnées et ses rejeux reçus peuvent diverger (§2.13).

### 2.3 Données [P]

| Donnée | Statut | Portée | Tranche |
|---|---|---|---|
| `document_details` | Répliquée ; `working_path` calculé à l'origine ; `archived_at`/`archived_by` colonnes mixtes ; **reconstruite sans clé étrangère vers `document_templates`** (`documents.0005`) : `template_id` peut désigner un modèle absent du poste (non lu, propre au poste d'un autre, ou d'un autre compte) | projet | T3 |
| `document_versions` (+ `base_version_id`, `operation_id`, `documents.0005`) | Répliquée ; fichiers gérés (`projectPath`) ; **reconstruite sans clé étrangère vers `document_template_versions`** (`documents.0005`) | projet | T3 |
| `document_version_acks` (nouvelle, `documents.0005`) | Répliquée, ajout seul : `id`, `document_id`, `version_id`, `by`, `at` | projet | T3 |
| `document_validations` (nouvelle, `documents.0006`) | Répliquée, ajout seul, écrite seulement par le port de K : `operation_id` (clé primaire), `document_id`, `version_id`, `state`, `validated_at`, `validated_by` | projet | T3v |
| `document_templates`, `document_template_versions` | Répliquées (**mode `team`** et modèles de bibliothèque, §2.9) ; versions = fichiers gérés de clé « espace » ; `archived_at` colonne mixte ; ligne publiée écrite avec l'état validé porté (P-PUB) | `grant` de `documents.getTemplate` (§2.9) | T4 |
| `document_template_pending` (nouvelle, `documents.0008`) | Propre au poste : `operation_id`, `kind` (`publish`, `discard`, `version`), `template_id`, `version_id`, `created_at` ; retirée au retour ou gardée avec le motif d'un refus | — | T4 |
| Événements des modèles (`events`, `entity_kind = 'document_template'`) | Reproduits | même `grant` que les modèles (§2.9) | T4 |
| Copie de travail `files/documents/<id>/<nom>` | Propre au poste, jamais servie, jamais déposée | — | T2 |
| `document_working_copies` (nouvelle, `documents.0004`) | Propre au poste : `document_id`, `project_id`, `file_path`, `base_version_id`, `base_sha256`, `ref_version_id`, `ref_sha256`, `updated_at` | — | T2 |
| `document_texts` (nouvelle, `documents.0004`) | Propre au poste : texte de recherche par version | — | T2 |
| `document_pending_versions` (nouvelle, `documents.0005`) | Propre au poste : `version_id` futur, `operation_id`, `document_id`, `project_id`, `file_path`, `sha256`, `size`, `base_version_id` (**dernière version acceptée de la chaîne**, §2.4), `oversize` (vrai : plus de 128 Mio avant T3d, sans opération retenue), `templateId?` (de `generate`), métadonnées, `created_at` ; D-SD-1 A [D] | — | T3 |
| `events.operation_id` (nouvelle colonne, migration du noyau) | Reproduite : identifiant de l'opération qui a écrit l'événement | — | T0 |
| `document_team_options` (nouvelle, `documents.0007`) | Répliquée, **une ligne par option, forme L** (chaque écriture affecte `value`, `updated_at`, `updated_by`) : `concurrent_edit_mode` (`presence`, valeur par défaut et repli ; ou `coedition`) et `private_template_modes` (ensemble des modes permis aux modèles privés, D-SD-10). Écrite par `documents.setTeamOptions` (nature administration) [P] | espace | T11 |
| `document_local_templates`, `document_local_template_versions` (nouvelles, `documents.0009`) | **Mode `local`** : tables **propres au poste** (`stationTables`), mêmes colonnes que `document_templates` et `document_template_versions` ; fichiers sous `files/local-templates/<id>/` (`stationFileDirs`) ; historique de genre `document_template_local` (`stationEventKinds`). Jamais répliquées, ni dans l'état initial du point, ni dans l'archive de `sync.join`, ni dans les empreintes (§2.9) | — | T4p |
| `document_account_templates`, `document_account_template_versions` (nouvelles, `documents.0010`) | **Mode `own-account`** : tables répliquées à portée de compte `{ kind: 'account', column: 'owner_account_id' }` (colonne portée aussi par la table des versions) ; fichiers = contenus de clé « compte » (déposés et lus par le seul compte auteur) ; historique de genre `document_template_account` (`stationEventKinds`, propre au poste où l'action a lieu) (§2.9) | compte auteur | T4p |
| `document_version_seen` (nouvelle, `documents.0006`) | Propre au poste : `version_id`, **`account_id`**, `seen_at` (clé : `version_id`, `account_id`) ; version ouverte (aperçu ou `pathToOpen`) sur ce poste, **par ce compte**, après son arrivée. Sert **seulement** la garde de D-SD-13 A (T3v) : « revalider » n'est offert qu'au compte qui a lui-même ouvert la version arrivée (mineur 7 (1) de la relecture de la v10). Écrite par des méthodes déclarées `stationMethods` (§2.4) : jamais captée ni rejouée | — | T3v |
| `document_active_content_ack` (nouvelle, `documents.0006`, employée par T3b) | Propre au poste : `version_id`, `gesture` (`preview` ou `open`), `account_id`, `acknowledged_at`. Posée **seulement** quand la personne confirme l'avertissement de contenu actif, pour ce geste. Aucune autre méthode ne l'écrit (D-SD-6 A ; la v9 réutilisait `document_version_seen`, qu'un aperçu remplit). Écrite par une méthode déclarée `stationMethods` : jamais captée, donc jamais posée sur un autre poste du même compte (majeur 3 (b) de la relecture de la v10) | — | T3v (table), T3b (emploi) |
| Présence en direct | **Éphémère** : mémoire du point (durée de vie 60 s sans signal [P]), jamais au journal, jamais dans une sauvegarde ni une archive, jamais écrite sur un poste | — | T11 |
| `sync_recovery_items` (nouvelle, migration du module `sync`) | **Dossier de récupération**, propre au poste, déclaré dans `stationTables` (`sync/index.ts:849`) avec le dossier `recovery` dans `stationFileDirs` (`:871`) : jamais dans l'état initial du point ni dans l'archive de `sync.join` (`authority.ts:2489-2497`, `sync/index.ts:522`). Colonnes : `id`, `kind` (`contents` : contenu du magasin d'une écriture non acceptée ; `operation` : écriture du poste jamais acceptée ni réappliquée, avec ou sans fichier ; `refused-value` : valeur saisie refusée, recouverte ou prise en acte, remplacée par celle du point ; `station-row` : ligne d'une table propre au poste déclarée `recoverableStation`, T1d ; `working-copy` : T2 ; `document` : T3c), `account_id` (compte auteur de l'écriture), `origin_project_id` (information, **pas** `project_id` : l'étape 6 du réalignement filtrerait la ligne, `realign.ts:951-977`), `entity_kind`, `entity_id`, `label`, `payload` (JSON lisible, 64 Kio au plus : libellé de la méthode et **seuls les champs que la liste `sync/recovery-fields.ts` déclare saisis par la personne** pour cette méthode, ou pour sa méthode désignante, **et que l'opération a réellement écrits** : entité créée par l'opération, ou clé changée d'après `sync_ops.changes` ; **jamais** un autre champ des paramètres ni une valeur d'avant l'écriture, donc ni titre ou nom en place renvoyé inchangé par un écran, ni champ de `pinnedFields` ou de `pointFields`, ni valeur lue dans un document, §2.8), `size`, `sha256`, `file_path` (nul sans fichier ; sous `files/recovery/<id>/`), `reason`, `origin_operation_id`, `item_key` (rang de l'entrée dans l'opération : empreinte, clé de champ), `created_at`, `erased_at`, `outcome` (nul ; `retained` : acceptée ensuite au renvoi ; `retained-elsewhere` : déjà retenue par l'équipe, envoyée depuis un autre dossier ; `refused` : refusée au renvoi) et `outcome_at`, posés par K seulement pour une écriture renvoyable (§2.8), jamais un retrait. **Unique** : (`origin_operation_id`, `kind`, `item_key`). **Effacer** retire le fichier et le `payload` et pose `erased_at` : la ligne vide empêche de verser de nouveau la même entrée. Reportée **entière** au réalignement (traitée avec les tables `sync_*`, hors étape 6) ; jamais retirée par une sortie d'équipe ; jamais servie ni déposée ; incluse dans les sauvegardes du poste | — | T1c |
| `sync_ops.effect_absent` (nouvelle colonne, migration du module `sync`) | Propre au poste : vrai quand le réalignement a retiré de ce poste l'effet d'une écriture renvoyable (`old-node`, `not-registered`) d'un projet gardé, **sans la rejouer** ; l'effet n'est appliqué que si le point sert ensuite cette opération ; la marque est levée sans rien appliquer sur une réponse `duplicate` dont l'effet est déjà dans l'état servi, ou sur un refus ; `reason` n'est jamais écrasé (§2.8) | — | T1c |
| `sync_ops.designated_by` (nouvelle colonne, migration du module `sync`) | Propre au poste : méthode désignante d'une opération désignée (`importFile`, `applyDivergence`…) ; lue par le dossier de récupération pour choisir les champs saisis (§2.8) | — | T0 |
| `core_pending_writes` (nouvelle, migration du noyau) | Propre au poste (`stationTables` du noyau) : `operation_id`, `project_id`, `method` (`phases.decide`, `projects.close`, `baselines.capture`), `entered` (champs saisis : nature, commentaire, réserves, bilan, libellé), `created_at`, `refusal` ; retirée au retour (`onApplied`) ou gardée avec le motif d'un refus ; déclarée `recoverableStation` (T1d) pour un projet perdu | — | T0j (D-SD-16 A) |
| `meeting_pending_publications` (nouvelle, migration des réunions) | Propre au poste : même rôle pour `meetings.publishMinutes` (sections portées par l'opération, motif saisi) | — | T0m-p (D-SD-16 A) |
| `sync_content_uploads` (nouvelle, migration du module `sync`) | Propre au poste : `sha256`, `size`, `offset_confirmed`, `state`, `updated_at` ; reprise d'un dépôt ou d'une lecture après une coupure | — | T3d |

Une migration par tranche : une migration intégrée est figée (`migrations-frozen`). Les tables propres au poste portent
`project_id` et `file_path` pour la règle du réalignement (`realign.ts:956-963`). `document_template_pending` n'a pas de
projet : au réalignement, ses lignes suivent le verdict `grant` de la copie préparée (T4).

### 2.4 Méthodes : sur le poste et au retour du point [P, D-SD-1 A [D]]

| Méthode | Sur le poste, à l'appel | Opération(s) captée(s) | Au point, à la réception, au retour |
|---|---|---|---|
| `documents.importFile` (locale) | Lit, convertit, met au magasin, dépose ; crée la copie ; contrôles de l'état | 1) `documents.create`, appliquée tout de suite ; 2) `documents.recordVersion` (v1), appliquée au retour ; toutes deux **désignées** (ci-dessous) | 1) crée l'objet ; 2) numérote v1 dans l'ordre du point. Refus : `create` γ, `recordVersion` α |
| `documents.generate` (désignante) | Rendu local, dépôt ; **n'écrit aucune ligne répliquée à l'appel sur un document existant** (`template_id`, `documents/service.ts:1715-1720`, passe dans `recordVersion`) ; si le modèle est `local` ou `own-account`, le résumé de l'événement ne le nomme pas (« modèle privé », §2.9) | Nouveau : `create` puis `recordVersion` ; existant : `recordVersion` seule (elle porte `templateId?`) ; désignées | Idem |
| `documents.importVersion`, `syncExternal` (désignantes) | Travail local sur la copie, dépôt | `recordVersion` au retour, désignée | Numérotée dans l'ordre du point |
| `documents.applyDivergence` (désignante) | Relit la version, calcule l'écart | **Deux** opérations désignées, chacune avec son identifiant : (1) `projects.update` ou `items.update`, appliquée tout de suite ; (2) `documents.noteDivergenceApplied` (événement seul), appliquée tout de suite | Rejeu sans lecture de fichier. `items.update` : analyse C4. `projects.update` : règle propre de la table `projects` (§2.2) ; chaque opération est refusée ou acceptée pour elle-même |
| `documents.setArchived` (désignante) | Lecture de la copie avant la transaction ; puis, **dans une seule transaction** : contrôles de l'état, conservation de la copie si elle a changé, archivage | Désignées : `recordVersion` (si la copie a changé, appliquée au retour), puis `documents.writeArchived` (nouvelle méthode captée, appliquée tout de suite), R-ECR v7 (§2.2, colonnes mixtes) | Au point : contrôles de l'état ; appliquée, ou refusée et présentée (γ). À la réception : écrite sans contrôle de l'état local, jamais de lecture de fichier |
| `documents.acknowledgeParallel` (nouvelle) | Appliquée | Telle quelle (ligne d'ajout seul) | Appliquée ; refus γ |
| `documents.refreshWorkingCopy` (nouvelle, propre au poste) | §2.5 | Aucune : déclarée **`stationMethods`** (T3), raison `station`, jamais journalisée | — |
| `documents.adoptPendingVersions` (nouvelle, locale) | §2.11 | Aucune : déclarée **`uncapturedMethods`** (T3), journalisée « écrite localement, non synchronisée », ce qui est vrai (elle écrit `document_versions` sur ce poste seul) | — |
| Modèles : `importTemplate`, `addFromLibrary`, `copyTemplate`, `importTemplateVersion` | **Désignantes.** Garde de connexion pour `importTemplateVersion` seule (D-SD-15 B [D], §2.2 R-ECR-5) ; la création reste possible hors ligne ; sinon locales, dépôt, contrôles de l'état. Modèle `local` ou `own-account` : §2.9 | `createTemplate` (appliquée tout de suite), puis `recordTemplateVersion` (au retour : brouillon, numéro au point), désignées, **deux opérations** ; `importTemplateVersion` : `recordTemplateVersion` seule | Idem ; refus : `createTemplate` γ, `recordTemplateVersion` α |
| `updateTemplate`, `setBindings`, `associateTemplate`, `dissociateTemplate` | Appliquées après les contrôles de l'état | Telles quelles ; R-ECR v7 | Au point : contrôles de l'état ; appliquée, ou refusée et présentée (`refused-write`, classe par cause : §2.2). À la réception et au retour : aucun contrôle de l'état local |
| `publishTemplateVersion` | **Refusée si le poste n'est pas connecté au point (D-SD-12 B [D])** ; sinon contrôles et validation ; ligne « publication en attente du point » seulement (R-ECR-5) | Telle quelle, avec l'état validé (P-PUB) ; appliquée au retour | Au point : contrôles, état validé égal au sien, validation ; publiée, ou refusée et présentée. Partout ailleurs : l'état porté est écrit tel quel, puis la ligne est figée |
| `discardTemplateDraft` | Ligne « abandon en attente du point » ; brouillon et fichier gardés | Telle quelle ; appliquée au retour | Au point : brouillon exigé ; appliquée, ou refusée et présentée. Au retour et à la réception : ligne et fichier retirés |
| `pathToOpen`, `previewFile`, `previewPdf` | Lecture ; écrivent `document_version_seen` (T3v) et `document_active_content_ack` (T3b), tables propres au poste | Aucune : déclarées **`stationMethods`** (T3), raison `station`. Sans elle, l'écriture d'une ligne propre au poste suffirait à signaler la transaction (`session.ts:258-270`), et la méthode, sans chemin local, serait captée (`dispatcher.ts:66-76`) : rejouée au point (échec faute de fichier) et chez les autres postes du compte, elle y poserait les marques « vue » et « avertissement confirmé » sans ouverture (majeur 3 (b) de la relecture de la v10) | — |
| Autres lectures, exports, `divergences`, `search`, `inspectFile`, `library`, `listTemplates`, `getTemplate`, `previewTemplate`, `reviewTemplate`, `validateBindings`, `checkMethodVersion`, `sources`, `converterStatus`, `oneStatus` | — | Aucune : n'écrivent aucune ligne aujourd'hui [V, lecture] ; déclarées **`stationMethods`** quand même (T3), pour qu'une écriture ajoutée plus tard (cache, texte de recherche) ne soit jamais captée | — |
| **Méthodes de modèle, de T3 à T4** (`importTemplate`, `addFromLibrary`, `copyTemplate`, `importTemplateVersion`, `updateTemplate`, `setBindings`, `associateTemplate`, `dissociateTemplate`, `publishTemplateVersion`, `discardTemplateDraft`) | Comme aujourd'hui (mode individuel) | Aucune : déclarées **`uncapturedMethods`** par T3, journalisées « écrite localement, non synchronisée » (vrai : les modèles ne sont pas répliqués avant T4). T4 les retire de la liste et les inscrit selon les lignes ci-dessus. Sans cette déclaration, dès T3 elles partiraient au point et seraient rejouées ailleurs, sans R-ECR-7 ni P-PUB, ce qui rouvre h2b à h7b (§3.2) (majeur 3 (a) de la relecture de la v10) | — |

**Classement complet des méthodes `documents.*`** (T3, essai de structure (25d)) : chaque méthode du catalogue
(`core/access/catalog.ts:271-316`, et les méthodes nouvelles de la fiche) figure dans **une seule** des cinq listes :
captées (`create`, `recordVersion`, `writeArchived`, `acknowledgeParallel`, `noteDivergenceApplied`), désignantes
(`designatingMethods`), non captées (`uncapturedMethods`), propres au poste (`stationMethods`), et, à partir de T4, les
méthodes de modèle captées ou désignantes. L'essai échoue si une méthode n'est dans aucune liste, ou dans deux. T4 et T4p
mettent la liste à jour (T4p ajoute `documents.markStationOnly` aux méthodes non captées).

Conséquences :

- **Opération désignée** (contrat nouveau, T0 pour la déclaration, l'heure, les identifiants et la désignation, T3 pour
  l'inscription des méthodes documentaires). Une méthode locale ne peut pas produire une opération captée par un appel
  imbriqué : celui-ci rejoint l'opération locale (`dispatcher.ts:203-206`) et n'est jamais capté [V].
  0. **Déclaration** (défaut majeur 3 de la relecture de la v9, §10) : le module déclare
     `replication.designatingMethods` (contrat de T0). Le répartiteur donne à leur appel la raison `designating`
     (`core/contracts/capture.ts`, `api/dispatcher.ts:66-76`) ; `finalState` rend un état nul pour cette raison
     (`core/sync/journal.ts`) : l'opération **hôte n'est jamais journalisée**, et `journalCallEnd` retire sa ligne
     (`sync/service.ts:1308-1316`). Sans cette déclaration, `generate`, `syncExternal`, `setArchived` et
     `applyDivergence`, qui n'ont pas de chemin local, deviendraient capturables dès que T3 déclare la réplication : il y
     aurait deux opérations, l'hôte et les désignées. Et une méthode locale (`importFile`, `importVersion`) laisserait son
     hôte au journal « écrite localement, non synchronisée ».
     **Ordre des raisons** (mineur 7 (2) de la relecture de la v10) : `uncapturedReason` teste `designating` **avant**
     `local-path` : `secret`, `binary`, `station`, **`designating`**, `local-path`, `declared`, `external`, `undeclared`.
     Sinon `importFile` et `importVersion`, qui ont `sourcePath`, prendraient `local-path` et leur hôte resterait au journal.
     `secret` et `binary` gardent la priorité : une méthode désignante n'a jamais de secret ni d'octets dans ses
     paramètres (le contrat de T0 le refuse en mode d'essai).
     **Déclaration `stationMethods`** (contrat nouveau de T3, `types.ts`, COORD) : méthodes d'un module dont les écritures
     ne touchent que ses tables propres au poste ; le répartiteur leur donne la raison `station`, comme
     `STATION_METHOD_PATTERNS` (`capture.ts:55`) ; `finalState` rend un état nul : jamais journalisées. Une méthode
     `stationMethods` qui écrirait une table répliquée n'est pas détectée par le code (la session ne compte pas les
     changements par table) : limite écrite ; la revue de chaque tranche le vérifie, et l'essai (25e) de T3 compare les
     empreintes avant et après chaque appel.
     **Appel imbriqué d'une méthode `stationMethods`** (majeur 4 de la relecture de la v11) [V pour le code, P pour la
     règle] : aujourd'hui, un appel imbriqué qui a une raison rend toute l'opération appelante non capturable, sauf
     `undeclared` sans écriture (`api/dispatcher.ts:243-245`). Une opération captée qui lit un modèle en imbriqué
     (`packs.create` → `documents.getTemplate`, `packs/service.ts:154`) deviendrait `station` dès que T3 déclare cette
     lecture : `finalState` rendrait un état nul et retirerait la ligne du journal (`sync/service.ts:1308-1316`) ; le
     pack ne partirait jamais, sans signal. Aujourd'hui l'exception `undeclared` protège ces lectures (le module
     `documents` n'a pas de `replication`). Règle de T3 :
     - la politique de capture gagne la liste des méthodes déclarées `stationMethods` (`app/backend-app.ts:164-168`,
       champ `station`) ;
     - à `dispatcher.ts:245`, un appel imbriqué de raison `station` **dont la méthode figure dans cette liste** et qui
       n'a écrit aucune transaction (`op.transactions === txBefore`) ne change pas la raison de l'opération appelante :
       même exception que `undeclared` ;
     - s'il a écrit (marque propre au poste), l'opération appelante prend la raison `declared` et est journalisée
       « écrite localement, non synchronisée » : jamais l'état nul de `station`, donc jamais un retrait silencieux ;
       au rejeu ailleurs, la marque ne serait pas posée, puisque l'opération n'est pas rejouée ;
     - les méthodes de `STATION_METHOD_PATTERNS` (`sync.*`, `workspace.*`, `backup.*`…) gardent leur règle actuelle :
       rien ne change pour elles.
     Essais T3 (25f) et (25g).
  1. **Une seule transaction** (règle P31-6, `core/sync/journal.ts:38`) : `open`, les blocs `inDesignated` et `seal` sont
     dans **la même transaction** de la méthode désignante. Chaque opération désignée est rejouée seule, en une
     transaction, au point et chez un poste qui reçoit ; à l'origine, ses effets et son inscription sont atomiques. Les
     lectures de fichiers (copie de travail, rendu) se font avant la transaction. Une méthode désignante qui écrit en
     deux transactions est une erreur interne en mode d'essai (la v9 laissait `setArchived` faire la conservation dans une
     transaction à part, `documents/service.ts:2226, 2010-2024` : l'opération aurait été `multi-transaction`, jamais
     envoyée).
  2. `CaptureHook.designate?.open(session, { method, operations: [m1, m2, …] })`, appelé avant la première écriture, dans
     cette transaction : K rend `{ at, operations: [{ operationId }, …] }`, **une seule heure** et **un identifiant par
     opération désignée**, dans l'ordre. Ensuite `session.now()` rend `at` pour toute la méthode. La méthode écrit chaque
     effet dans `session.inDesignated(operationId, () => …)` : `record()` pose `events.operation_id = operationId` sur
     chaque événement écrit dans ce bloc, appels imbriqués compris. Un événement écrit hors de tout bloc est une erreur
     interne en mode d'essai.
  3. `designate.seal(session, d, [{ operationId, method, params, createdIds, changes }, …])`, en fin d'écriture, dans la
     même transaction : K inscrit les N opérations au journal (« à envoyer », ou « locale : poste non inscrit »), dans
     l'ordre, avec ces `id` et cet `at`, et leurs identifiants créés (pris par `session.newEntityId()`).
  Au point et chez un poste qui reçoit, **chaque** opération est rejouée par le gestionnaire de sa `method` avec `op.at` et
  son `id` : mêmes heures et mêmes `operation_id` d'événements partout, donc mêmes empreintes. Chaque méthode désignée doit
  être capturable (aucun chemin local dans ses `params`) et ne pas être elle-même désignante. Hors équipe : `designate`
  absent, rien n'est inscrit, l'horloge n'est pas figée ; la méthode s'exécute comme aujourd'hui.
  - Désignations : `importFile` et `generate` d'un document nouveau `[documents.create, documents.recordVersion]` ;
    `generate` d'un document existant, `importVersion`, `syncExternal` `[documents.recordVersion]` ; `setArchived`
    `[documents.recordVersion?, documents.writeArchived]` ; `applyDivergence` `[projects.update | items.update,
    documents.noteDivergenceApplied]` ; méthodes de modèle `[createTemplate, recordTemplateVersion]` (T4).
  - **Tout effet d'une méthode désignante sur une ligne répliquée est porté par une opération désignée** (R-ECR-7b) :
    `generate` ne pose plus `template_id` à l'appel (`documents/service.ts:1715-1720`, insertion de la ligne
    `document_details` d'un document créé hors du module comprise) ; `recordVersion` porte `templateId?` et son port les
    écrit **au retour**. Refusée (α), rien n'est resté écrit sur le poste d'origine.
  - Précédent à corriger par T0 : `journalResolution` (`sync/service.ts:3757-3785`) lit `at = this.s.now()` au moment du
    journal ; après « garder la mienne », B garde `items.updated_at` à l'heure de son appel imbriqué, le point celle de
    l'opération (sonde `des-1` de la relecture, rouge à `c502f493`) [V, relecture].
- **Gros fichier, avant T3d** [D, D-SD-5] : en équipe, si le contenu d'une version dépasse 128 Mio
  (`CONTENT_MAX_BYTES`), la version est enregistrée **sur ce poste seulement**.
  - **État et numéro (D-SD-1 A [D] : « une version créée sur un poste en équipe reste « en attente » sans numéro jusqu'au
    point »)** : la version est « en attente, trop grosse pour l'équipe pour l'instant », **sans numéro** (« v ? »), ligne
    `document_pending_versions` marquée `oversize`. Son opération passe « locale / trop gros » sans rien retenir (comme
    `:2725-2728`). `pathToOpen` l'ouvre ; l'écran dit « Ce fichier est trop gros pour être envoyé à l'équipe pour
    l'instant : il reste sur ce poste ».
  - **Chaîne de base** : une version enregistrée ensuite depuis la même copie porte `baseVersionId` = la dernière version
    **acceptée** de la chaîne (`accepted_base_version_id`), jamais l'identifiant d'une version que le point n'a pas
    reçue ; la copie de travail garde sa référence locale (`ref_version_id`) pour le relevé (§2.5). Une version suivante
    de moins de 128 Mio part normalement et prend son numéro ; la version « trop grosse » reste en attente.
  - **Validation** : la validation couvre la dernière version **partagée** ; l'écran le dit quand une version « trop
    grosse » existe sur ce poste (§2.7).
  - Après T3d, l'action explicite « Envoyer à l'équipe » (`documents.resendOversize`) désigne de nouveau `recordVersion`
    avec son `baseVersionId` d'origine (une version acceptée) et la dépose en reprise ; elle prend son numéro à ce
    moment, dans l'ordre du point, et peut donc suivre des versions plus récentes (version parallèle signalée selon
    §2.6). Jamais automatique.
- **Hors ligne, un document nouveau existe tout de suite** sur son poste, sans version acceptée. `pathToOpen` ouvre la
  copie de travail. Ailleurs : « version en attente sur le poste de X ».
- **À l'appel, `recordVersion` n'écrit que la ligne `document_pending_versions`** et avance la référence de la copie
  (§2.5). Au retour, le gestionnaire écrit `document_versions`, retire la ligne en attente et avance la base.
- **« Appliquée au retour » se déduit de la déclaration** (`appliedOnReturn`), jamais d'une marque posée dans `reason`,
  écrasée par `old-node` et `not-registered` [V]. Au réalignement, une telle opération n'est jamais réappliquée.
- **Retour sauté** (après un réalignement, `createdIds` déjà présents) : K appelle quand même le port `onApplied` ;
  FORMATS retire la ligne en attente et avance base et référence. À l'ouverture, une ligne en attente dont la version
  existe est retirée de même. Même règle pour `document_template_pending`.
- **Ordre sur le poste d'origine.** `setArchived` d'une copie modifiée désigne d'abord `recordVersion` (appliquée au
  retour), puis `writeArchived` (appliquée tout de suite), dans la même transaction. Le refus « version reçue sur un
  document archivé » est évalué à l'appel et au point seulement (R-ECR-7a). Au retour et chez un poste qui reçoit, la
  version acceptée est écrite, archivé ou non. Essais T3 (19) et (19b).
- **Document archivé au point quand la version arrive** : `recordVersion` est refusée au rejeu du point, avec ce motif.
  La version reste en attente sur son poste (α). Jamais une version perdue en silence (aujourd'hui, `syncOne` rend
  `null` sur un document archivé, `documents/service.ts:2010`).
- **Un refus du point** laisse la ligne en attente avec son motif. L'écran lit l'état au journal par `operation_id`.
- Champs portés par `recordVersion`, calculés à l'origine : `fileRef`, `projectId`, `workingName`, `baseVersionId`,
  `stateAtCreation`, note ≤ 2 000. Taille bornée (quelques Kio, loin des 4 Mio de `:2725-2728`) : essai unitaire.
  Identifiants par `session.newEntityId()`. `operation_id` : `callInfo().operationId`, identique partout
  (`dispatcher.ts:212`, `id: replay?.id ?? newId()`) [V].

**Changements de contrat non additifs, assumés** (FORMATS, `contracts/api/documents.ts`, commit de contrat de T3) :
- `documents.generate` : `version: DocumentVersion | null`, plus `pendingVersion: PendingDocumentVersion | null` ;
- `documents.syncExternal` : `version: number | null`, plus `pending: boolean` ;
- appelants à reprendre [V] : `GenerateDialog.tsx:34`, `DocumentView.tsx:237`, `DocumentsTab.tsx:49-50` ; 57 appels de
  `generate` dans 17 fichiers d'essai et 47 de `syncExternal` dans 14, soit 20 fichiers distincts (typage seulement).
- Ajouts : `pathToOpen` gagne `pendingVersionId?`. `previewFile`, `previewPdf` et les exports gardent `version: number`.
- T4 (additif) : `publishTemplateVersion` gagne `methodKey?`, `typeKey?`, `bindings?` (état validé, P-PUB) ;
  `TemplateDetail` gagne `pending: { kind, operationId, refusal }[]`. 36 appels de `publishTemplateVersion` dans 21
  fichiers d'essai [V, `grep`] : inchangés (champs facultatifs, remplis à l'appel).

Aucune alternative à D-SD-1 A n'est conservée : `generate` et `syncExternal` changent de résultat (ci-dessus).

### 2.5 Copie de travail [P]

**Base et référence** (table `document_working_copies`) :
- `base_version_id`, `base_sha256` : la version acceptée d'où vient la copie.
- `ref_version_id`, `ref_sha256` : le dernier contenu enregistré depuis cette copie sur ce poste (base acceptée, ou
  dernière version en attente de ce poste).
- Le relevé et la conservation qui précède `generate`, `importVersion` et `setArchived` comparent la copie à
  `ref_sha256`. Égale : aucune version.
- Une version enregistrée depuis la copie porte `baseVersionId = ref_version_id`, **sauf si la référence est une version
  « trop grosse » jamais envoyée** (§2.4) : elle porte alors la dernière version acceptée de la chaîne
  (`accepted_base_version_id`). Puis la référence avance sur elle.
- Au retour d'une version de ce poste : `base_version_id` avance sur elle.
- **Mode individuel** : base = référence = dernière version, toujours.

**Version reçue d'un autre poste** : la copie n'est jamais remplacée d'office.
- « En retard » si une version acceptée hors de sa chaîne porte un numéro plus grand que sa base. Le document affiche
  « version N+1 disponible ; votre copie est sur la version N ».
- Action explicite « Mettre à jour ma copie » (`documents.refreshWorkingCopy`). Refusée si la copie diffère de sa
  référence, si un fichier témoin d'ouverture est présent (LibreOffice `.~lock.<nom>#`, Office `~$…`) [H], ou si
  l'écriture échoue.
- Pourquoi jamais d'office : un éditeur qui ne verrouille pas garde N en mémoire ; l'enregistrement suivant effacerait
  N+1 sans signal.

**Copie servie** : jamais. `stationFiles` déclare `document_details.working_path` (ligne répliquée) : le retrait marche
pour toute archive. La migration `documents.0004` remplit `document_working_copies` pour les espaces existants.

**Passage en équipe** : l'archive transmise au point contient les copies du poste [V, `authority.ts:2489-2497`]. Le
point les retire à l'ouverture (T2).

Répartition : T2 pose la table, la base, la référence, le retrait des copies servies, la migration et les textes. T3
ajoute la chaîne des versions en attente, l'état « en retard » et `refreshWorkingCopy`.

### 2.6 Versions : numéro, versions parallèles [P, D-SD-1 A [D]]

- **Numéro (D-SD-1 A [D] : « une version créée sur un poste en équipe reste « en attente » sans numéro jusqu'au point,
  puis prend son numéro dans l'ordre du point »)** : `MAX + 1` dans l'ordre du point ; même numéro partout. Sur le poste d'origine,
  au retour, toutes les versions qui la précèdent au point ont déjà été tirées (tirage dans l'ordre).
- **Versions parallèles** : une version V est parallèle si sa base n'est pas la version numérotée juste avant elle.
  Calcul fait par le module sur des lignes répliquées, identique partout. Aucun changement de protocole.
  - Vue par tout lecteur du document : « v4 créée par Lou depuis v2, en parallèle de v3 (Camille) » ; marque « versions
    parallèles à examiner ».
  - Arbitrage : ouvrir chaque version ; enregistrer une nouvelle version ; « Prendre acte » (`acknowledgeParallel`).
    Aucune fusion de contenu.
- **Version « trop grosse » avant T3d** (plus de 128 Mio) : « en attente » **sans numéro** tant que le point ne l'a pas
  reçue ; elle ne compte pas dans la chaîne des versions numérotées ; sa version suivante pointe vers la dernière version
  acceptée (§2.4).
- **`stateAtCreation`** : calculé à l'origine, porté par l'opération.
- **Version reçue sans contenu** (`404 unknown_content` ou `410`) : ligne écrite ; « fichier introuvable au point » ;
  fichier posé s'il arrive plus tard (`contents.ts:658-664`).
- **Texte de recherche** : vide dans `content_text` pour les versions synchronisées ; extrait sur chaque poste dans
  `document_texts`.

### 2.7 Validation en équipe : R-VAL v4 [P, D-SD-13 A [D]]

**Défauts constatés** [V] : (a) sur le poste du valideur, « garder la mienne » n'écrit aucun événement local
(`sync/index.ts:610-636`) ; (b) `proposals.accept` écrit le même `transitioned` (`core/proposals.ts:384`) ; (c) le
calcul actuel par `created_at` compte une version arrivée après la validation (S4, rouge à la tête) ; (d) après un retour
au brouillon, la validation refusée compte encore (S3).

**Règle** (D-SD-13 A [D] : « une validation faite pendant qu'une autre version arrive est refusée par le point ; la
personne revalide en connaissance de cause ») :

1. **Refus au point.** Le point refuse un passage dans un état de catégorie « terminé » d'un document quand une
   écriture de contenu de ce document, **venue d'un autre nœud**, a été acceptée après la base causale de l'opération
   (`baseSeq`). Quelle que soit la méthode (`items.transition`, `proposals.accept`, opération de service). Conflit
   `transition-invalid`, champs `state` et `version`. Rien n'est appliqué.
2. **Écritures du même nœud** : jamais comptées. Un poste envoie ses opérations dans l'ordre où il les a faites. Une
   opération qui attend son contenu retient les suivantes (`sync/service.ts:2721-2723`) [V]. Une opération passée
   « locale » (trop grosse `:2725-2728`, hors de portée, ancien nœud) ne retient rien : elle n'atteint jamais le point, et
   le calcul local l'exclut (point 6). `recordVersion` ne peut pas dépasser 4 Mio (§2.4). « Enregistrer puis valider »
   ne crée jamais de conflit.
3. **Une validation acceptée couvre la version en place dans l'ordre du point.**
4. **Ligne `document_validations`**, écrite seulement par le port `onApplied` du module, appelé par K, jamais par une
   méthode : au point et sur un poste qui reçoit, dans la transaction du rejeu ; sur le poste d'origine, **au retour de
   l'opération au tirage** (`sync/service.ts:2934`). Jamais à la réponse de l'envoi : l'envoi précède le tirage
   (`:2653`, `:2911`), et les versions du valideur lui-même ne sont écrites qu'à leur retour (D-SD-1 A). Valeurs
   identiques partout : clé primaire = `operation_id` ; `validated_at` = heure de l'opération (R-ECR-0) ;
   `validated_by` = auteur ; `version_id` = version de plus haut numéro dont la ligne précède la validation dans l'ordre
   du point.
5. **Rang local d'une version** : numéro `events.seq` de l'événement écrit dans la transaction qui a inséré sa ligne
   `document_versions`. Sous D-SD-1 A, la ligne d'une version de ce poste n'est écrite qu'au retour : son rang suit
   l'ordre du point. Une version sans événement local (antérieure au passage en équipe) précède tout.
6. **Calcul de « version validée »** (FORMATS, `lastValidation`) : lignes `document_validations`, plus le calcul par
   l'historique en ordre local (rangs du point 5), sans les événements des opérations de ce poste **non appliquées** par
   le point (en attente, locales, refusées, prises d'acte), reconnus par `events.operation_id` (T0). Une réapplication
   après réalignement recrée des événements qui portent le même identifiant : la validation en attente ne compte jamais
   deux fois. Port K `syncFacts.unappliedOwnOps()`.
7. **Sortie d'équipe et adoption** : après `sync.leave` ou une adoption, ces opérations sont « locales » ; leurs
   événements comptent de nouveau, en ordre local. Le document le dit : « validation de vN comptée sur ce poste
   seulement ».
8. **Affichage** : passage de ce poste pas encore revenu → « validation de vN en attente du point ». Refusé →
   « validation non retenue par le point : une version est arrivée d'un autre poste entre-temps ».
9. **Arbitrage, avec revalidation en connaissance de cause (D-SD-13 A [D] : « la personne revalide en connaissance de
   cause »)** [P, défaut mineur de la relecture de la v8]. Le conflit présente la ou les versions arrivées (numéro, auteur,
   date) et l'action « Ouvrir la version arrivée » (aperçu ou `pathToOpen`, qui pose `document_version_seen`, §2.3). Choix
   du conflit `transition-invalid` dont un champ est `version` :
   - **« Revalider après lecture »** (c'est « garder la mienne » de K : MC18-K-3 renvoie le passage, base à jour,
     `sync/index.ts:610-636`, `sync/service.ts:3757-3785` ; à son retour, la ligne est écrite sur le poste du valideur
     aussi) : **offert seulement quand chaque version arrivée a été ouverte sur ce poste par le compte qui revalide**
     (`document_version_seen.account_id`) ; sinon inactif, avec la note « ouvrez d'abord la version arrivée de X ». Une
     ouverture par un autre compte du même poste ne suffit pas : la décision dit « la personne revalide en connaissance de
     cause ». K interroge le module Documents par le port
     `ReplicationDeclaration.conflictGuards` (`transition-invalid:version` → `{ allowed, reason }`) ;
   - **« Garder celle du point »** (MC16-K-4 : aucune ligne ; l'événement refusé est exclu) : l'état du point est rétabli ;
   - **« Prendre acte » n'est pas offert** pour ce conflit : il laisserait la validation refusée appliquée sur le poste,
     non synchronisée, sans que la personne ait revalidé ni renoncé, ce que D-SD-13 A exclut. `CONFLICT_CHOICES`
     (`sync/service.ts:4154-4166`) rend `['mine', 'theirs']` pour cette variante ; les autres `transition-invalid`
     gardent `acknowledge`.
   Tant que le conflit est ouvert, l'écran du document dit « validation de vN non retenue par le point : une version est
   arrivée d'un autre poste » et ne compte pas la validation (point 6).
10. **Ordre inverse** (validation acceptée avant la version) : validée = N partout ; N+1 « à examiner » partout.

**Mécanisme** : K1 (point, `authority.ts`, transaction du rejeu) : détection du point 1, avec les notices
`transitioned`, la déclaration `contentWrites` et le journal du point (autres nœuds seulement). K2 (point, poste qui
reçoit, poste d'origine au retour, retour sauté) : appel du port `onApplied`. K3 (poste, `sync/service.ts`) :
`syncFacts.unappliedOwnOps()` et `pointSeqOf(operationId)`. K4 (écran, `ConflictsSection.tsx`) : libellé du champ
`version`. FORMATS : table, port, calcul, affichage.

**Essais** (T3v ; chacun échoue sans la pièce citée) :
- (1) version de B acceptée, puis validation de A hors ligne : conflit chez A ; pour chacun des trois arbitrages, A, B
  et le point identiques sur `lastValidatedVersion`, `awaitingReview` et `document_validations`. Sans K2 au retour,
  « garder la mienne » laisse A sans validation ;
- (2) ordre inverse : validée N partout, N+1 à examiner partout ;
- (3) proposition de transition acceptée en concurrence d'une version : même conflit ;
- (4) « enregistrer puis valider » sans synchroniser entre les deux : aucun conflit ;
- (5) poste qui rejoint après coup : même résultat ;
- (6) réalignement avec une validation en attente : comptée une seule fois, puis la même partout. Rouge sans T0 ;
- (7) `sync.leave` avec une validation en attente : comptée en local, et dit ;
- (8) version **en attente du valideur**, puis validation, envoyées dans le même cycle : sur le poste du valideur,
  `document_validations.version_id` désigne cette version, comme au point. Rouge si la ligne est écrite à la réponse
  d'envoi ;
- (9) mode individuel : essais existants inchangés (`documents.test.ts:300-377`) ; S4 vert ;
- (10) D-SD-13 A : « revalider après lecture » refusé (bouton inactif et appel refusé par le port) tant que la version
  arrivée n'a pas été ouverte sur ce poste par le compte qui revalide ; après son ouverture, renvoyé et accepté, A, B et
  point identiques ; rouge si le bouton est actif sans ouverture ; **(10b) la version ouverte par un autre compte du même
  poste ne rend pas le choix actif ; ouverte sur A2 (autre poste du même compte), elle ne le rend pas actif sur A (la
  marque n'est jamais captée)** ;
- (11) D-SD-13 A : « prendre acte » absent pour ce conflit (`choices`) ; un `transition-invalid` d'une autre nature garde
  « prendre acte » ; « garder celle du point » rétablit l'état du point, trois espaces identiques ;
- (12) version « trop grosse » sur le poste du valideur (avant T3d) : la validation couvre la dernière version partagée et
  l'écran le dit.

### 2.8 Réalignement, travail non accepté et dossier de récupération [D, D-SD-9 A]

**Décision** [D, D-SD-9 A] : « le travail jamais accepté par le point (accès au projet perdu, écriture refusée) est gardé
dans un dossier de récupération propre au poste, présenté à la personne, exportable et effaçable par elle ; rien n'est
retiré sans son choix. » Elle remplace la mesure provisoire de la v7 (garder les contenus au magasin) et la mesure
provisoire de T1b (les retirer et les compter).

**Lecture** [C] : « le travail jamais accepté » couvre **tout** ce que le poste a fait et que le point n'a pas accepté,
**avec ou sans fichier** : les écritures d'un projet perdu, les écritures refusées et leur effet local, les valeurs que
la personne a gardées par « prendre acte ». Aucune lecture restreinte n'est retenue : la v8 se limitait aux fichiers et au
choix γ « garder celle du point », ce qui laissait trois retraits sans choix (défaut bloquant 2 de la relecture de la v8,
§9).

- **Ce que la tête, ou la conception, retirait sans le choix de la personne** [V, tête `dfacd919`, fichiers `sync/**` inchangés à `4a291a08`] :
  1. les contenus du magasin d'une écriture non acceptée d'un projet perdu : `planContents` (`sync/realign.ts:585-640`,
     `contentsUnsentDropped`) ;
  2. l'**effet sans fichier** d'une écriture en attente d'un projet perdu : le journal `sync_ops` est reporté en
     `local` / `out-of-scope` (`realign.ts:851-866`), mais l'effet sur les tables répliquées (objets, réunions,
     finance, rôles) n'est ni réappliqué ni gardé, puis la copie d'origine est supprimée entière (`realign.ts:1336`) ;
  3. la **valeur du poste** d'un conflit ouvert (écriture refusée) ou résolu par « prendre acte » d'un projet gardé : la
     ligne `sync_conflicts` est reportée (`realign.ts:927-935`), la valeur qu'elle décrit est remplacée par l'état servi.
     « Prendre acte : valeur gardée » ne survit donc pas à un réalignement ;
  4. (conception v8) la saisie recouverte à la réception d'une écriture acceptée avant elle (classe β, §2.2) ;
  5. (conception v8) la saisie écrasée par « garder celle du point » (classe γ) pour tout ce qui n'est pas un fichier ;
  6. la copie de travail modifiée et non enregistrée d'un projet perdu (T2) ;
  7. (relecture de la v10, majeur 4) l'**effet d'une écriture `local`** d'un projet **gardé** : `reapplyAfterRealign` ne
     prend que `state = 'pending'` (`sync/service.ts:1822`) ; une écriture `too-large`, `multi-transaction`,
     `interrupted` (après au moins une transaction), `undeclared` (documents et imports avant leur réplication),
     `declared` ou `local-path` sur une table répliquée n'est ni réappliquée ni gardée, seulement comptée
     (`unreappliedCreations`, `realign.ts:866-871`). La v10 en créait elle-même un cas : une référence de plus de 4 Mio
     (« locale / trop gros », §2.16) ;
  8. l'**effet d'une écriture renvoyable** (`old-node`, `not-registered`) d'un projet gardé : ni réappliquée, ni gardée ;
     au renvoi, `reason` repasse à `NULL` (`service.ts:2599`) et son retour est sauté (`:2933-2934`) : l'effet manque
     durablement sur son poste d'origine [V, lecture ; le [H] de la relecture est confirmé par le code, non sondé].
  D-SD-4 C dit qu'aucun espace réel n'est utilisé sur plusieurs postes : rien n'est déjà perdu à réparer [D].
- **Dossier de récupération** (tranche **T1c**, K, `sync/**`) :
  - **Où** : `files/recovery/<id>/` et la table `sync_recovery_items` (§2.3), déclarés propres au poste (`stationTables`,
    `stationFileDirs` du module `sync`). C'est ce qui les garde hors de l'état initial du point au passage en équipe et
    hors de l'archive de `sync.join`. Le réalignement les reporte entiers ; ni `sync.leave` ni une restauration comme copie
    ne les retirent ; ils ne sont jamais servis ni déposés. Ils sont dans les sauvegardes du poste (`files/` entier), donc
    une restauration les redonne [P].
  - **Quoi** (sortes de `sync_recovery_items`) :

    | Sorte | Versée par | Au moment de | Contenu |
    |---|---|---|---|
    | `contents` | K (T1c) | réalignement : contenu du magasin d'une écriture non acceptée et non reportée (version en attente, pièce jointe) | l'octet-fichier, empreinte, nom, taille |
    | `operation` | K (T1c) | réalignement : toute écriture de ce poste dont l'effet n'est, après le report, **ni accepté ni réappliqué** : état `refused` ; état `local` pour toute raison sauf `in-point-state` (`out-of-scope`, `too-large`, `multi-transaction`, `stopped`, `undeclared`, `declared`, `local-path`, `external`, `secret`, `binary`) ; état `interrupted` avec `transactions > 0` ; écriture renvoyable d'un projet gardé dont le réalignement a retiré l'effet (ci-dessous). **Sauf** : méthode classée « sans effet répliqué » dans la liste des champs saisis ; écriture qui a déjà une entrée `refused-value` par son conflit | le libellé de la méthode (catalogue d'accès), le genre et l'identifiant de l'entité, la date, le motif (raison du journal), **les seuls champs déclarés saisis** pour la méthode (ou pour sa méthode désignante, `sync_ops.designated_by`) **que l'opération a réellement écrits** (règle ci-dessous), les identifiants des objets créés, et les **fichiers de ces objets** présents dans la copie d'origine sous un dossier `objectFileDirs` et absents de la copie préparée (copiés sous `files/recovery/<id>/`). **Jamais** un autre champ des paramètres (défaut majeur 4 de la relecture de la v9 ; majeur 1 de la relecture de la v10) |
    | `refused-value` | K (T1c pour le réalignement) ; K avec le module (T0r pour β et γ) | réalignement : chaque `sync_conflicts` ouvert, ou résolu par « prendre acte », d'un projet gardé dont la valeur du poste diffère de l'état servi ; réception d'une écriture qui recouvre une saisie refusée (β) ; « garder celle du point » (γ) | les champs `mine` (clé, valeur saisie), le genre et l'identifiant de l'entité, le motif ; **jamais** `theirs` |
    | `station-row` | K (T1d) pour chaque module qui déclare `recoverableStation` | réalignement : ligne d'une table propre au poste déclarée, d'un projet perdu (au lieu de son retrait, étape 6) | la ligne (colonnes déclarées), le compte auteur |
    | `working-copy` | FORMATS (T2) par `recoverableStation` | réalignement : copie de travail modifiée et non enregistrée d'un projet perdu | l'octet-fichier |
    | `document` | FORMATS (T3c) | « garder celle du point » d'un document créé puis refusé | copie de travail, versions en attente, métadonnées |

    Le conflit reporté par le réalignement est marqué résolu (`resolution` = `realigned`, avec l'identifiant de l'entrée du
    dossier) : l'écran du journal dit « valeur du point rétablie ; votre valeur est dans le dossier de récupération ».
  - **Liste des champs saisis** (K, T1c, `src/backend/modules/sync/recovery-fields.ts` ; majeur 1 de la relecture de la
    v10 ; mécanisme demandé aussi par `assistants-projet-admin`, O-4 (d)) [P] :
    - une entrée par méthode : `{ fields: string[] }` (chemins des champs **saisis par la personne**, par exemple
      `title`, `fields.*`, `comment`, `reserves`, `label`), ou `{ fields: [], counts?: string[] }` (rien de saisi :
      libellé, date, motif et, au plus, le **nombre** d'éléments d'un tableau, comme `proposals` d'
      `assistantProposals.publish`), ou `'no-replicated-effect'` (méthode qui n'écrit que des tables propres au poste,
      avec sa raison écrite) ;
    - une opération désignée prend les champs de sa **méthode désignante** (`sync_ops.designated_by`, colonne de T0) :
      `applyDivergence` déclare `{ fields: [] }`, car la valeur reportée est lue dans une version du document ; ses
      opérations désignées `items.update` et `projects.update` ne versent donc aucune valeur ;
    - un champ absent de la liste n'est jamais versé : la règle est une liste blanche, pas une liste d'exclusions ;
    - **un champ de la liste n'est versé que si l'opération l'a réellement écrit** (majeur 1 de la relecture de la v11).
      Les écrans renvoient des valeurs que la personne n'a pas saisies : `ItemEditor.tsx:174` envoie `title: currentTitle`
      à chaque `items.update`, `ProjectSheet.tsx:47` envoie `name`, `code` et `description` à chaque `projects.update`
      [V, tête]. Une liste par chemin de paramètre garderait donc le titre en place de l'objet et le nom du projet, qui
      sont des valeurs du point ; les retirer de la liste perdrait un renommage saisi (contraire à D-SD-9 A). Règle :
      - chaque entrée de la liste dit sa sorte : `create` (l'opération crée l'entité qu'elle décrit : `items.create`,
        `documents.create`, `baselines.capture`, `phases.decide` pour la décision…) ou `update` (elle modifie une entité
        existante : `items.update`, `projects.update`…), avec, pour `update`, la clé de changement de chaque chemin
        (par défaut le même nom : `title` → `title`, `fields.*` → `fields.*`) ; **une clé peut être paramétrée** par la
        valeur d'un autre paramètre : `phases.assignRole` écrit la clé `roles.<roleKey>` pour le paramètre `person`
        (`core/phases.ts:208-213`), déclarée `{ path: 'person', key: 'roles.{roleKey}' }` (relevé de la relecture de la
        v12) ; l'essai de structure (20) refuse une clé paramétrée dont le paramètre n'existe pas dans le schéma ;
        `assignRole` n'a pas de `params.id` : ses changements viennent de la seule entité notifiée qui n'est pas un objet
        (`changesOf`, `sync/service.ts:1236-1257` ; ici le projet), ce que l'essai (13) vérifie [H, non sondé] ;
      - **normalisation** : une méthode peut normaliser la valeur avant de l'écrire (`trim` du titre, `core/items.ts:264` ;
        du nom, du code et de la description, `core/projects.ts:291-293` ; de la personne, `core/phases.ts:197`). Chaque
        champ `update` déclare la normalisation de sa méthode (`normalize: 'trim'` ou `'trim-empty-null'`) ; une clé ne
        compte comme écrite que si `normalize(before)` ≠ `after`. Sinon, une valeur du point stockée sans `trim` (par un
        import ou un connecteur) et renvoyée telle quelle par `ItemEditor` ou `ProjectSheet` serait comptée écrite et
        versée (relevé de la relecture de la v12) ;
      - `create` : un champ de la liste présent dans les paramètres est versé si l'opération a bien créé son entité
        (`sync_ops.created_ids` non vide, lu dans la copie d'origine) ; sinon rien n'est versé ;
      - `update` : un champ de la liste présent dans les paramètres est versé **seulement si `sync_ops.changes`** (colonne
        existante, `sync/index.ts:120`, écrite à l'inscription de l'opération depuis l'événement de sa transaction,
        `sync/service.ts:1211-1257`) **porte sa clé avec `normalize(before)` ≠ `after`** ; la valeur versée est `after` ;
        **`before` n'est jamais versé** (il n'est lu que pour cette comparaison). `changes` absent (opération qui touche
        plusieurs entités, ou bornée) : aucune valeur versée, seulement le libellé, la date et le motif (limite écrite) ;
      - une clé calculée par formule figure dans `changes` (`core/items.ts:268, 276`) mais jamais dans les paramètres
        (`rejectComputed`, `:169`) : elle n'est donc jamais versée ;
      - la lecture se fait dans la copie d'origine, avant l'échange (comme tout le dossier) ;
    - l'essai (16b) de T1c rejoue les paramètres **exacts** de ces deux écrans, et l'essai de garde (16b-src) relit leur
      source : si un écran ajoute une clé à l'appel, l'essai échoue tant que le cas n'est pas couvert ;
    - **essai de structure** `tests/integration/recovery-fields-inventory.test.ts` (rouge si) : une méthode capturable
      d'un module qui déclare une `replication`, une méthode non captée d'un module qui déclare des tables répliquées, ou
      **une méthode d'écriture d'un module sans `replication`** (ses écritures sont journalisées `local`, raison
      `undeclared` ou `local-path`, et versées au dossier : au moins `documents.importFile`, `create`, champ `title`)
      n'est pas classée ; un champ déclaré n'existe pas dans le schéma des paramètres de la méthode ; (à partir de T0) un
      champ déclaré saisi figure dans `pinnedFields` de la méthode ; (à partir de T0n) il figure dans `pointFields` ;
    - chaque tranche qui ajoute une méthode captée la classe dans la même tranche (T0n, T0j, T0m, T3, T4, T4p, T7, T8, CF8
      de la fiche `connecteurs`, T14 d'`assistants-projet-admin`), comme l'inventaire de R-ECR-7a ; le fichier est partagé
      dans l'ordre du §3.2 ;
    - classement initial (T1c) : méthodes captées du noyau, de la finance, du portefeuille, des réunions, de l'accès ;
      méthodes non captées de `connectors.*`, **une par une selon les tables qu'elles écrivent** (mineur 8 de la relecture
      de la v11) : celles qui n'écrivent que les tables propres au poste du module (`connector_connections`,
      `connector_links`, `connector_syncs`, dossier `connectors`, `connectors/index.ts:33-37`) sont
      `'no-replicated-effect'` ; celles qui écrivent une table répliquée (objets créés ou modifiés par un relevé,
      `connector_mail_accounts` et ses tables liées) sont `{ fields: [] }` ; classement relu par M [V à refaire par T1c
      méthode par méthode] ;
      `ui.*`, `extensions.*`, `hosting.*`, `providers.*` : `'no-replicated-effect'` si leurs tables sont toutes propres au
      poste [V à refaire par T1c module par module] ; `documents.*` et `imports.*` (sans `replication` aujourd'hui ;
      `documents.importFile` et `importVersion` ont la raison `local-path`, car ils portent `sourcePath`,
      `api/dispatcher.ts:70` ; les autres méthodes d'écriture `undeclared`) : champs saisis de `importFile` (`title`,
      `fields`, `sourcePath`, chemin gardé sur ce poste seulement), de `generate`, etc.
  - **Écritures renvoyables d'un projet gardé** (`old-node`, `not-registered` ; majeur 4 de la relecture de la v10,
    majeur 2 de celle de la v11) [P] :
    - **constat** [V, tête] : `old-node` désigne les opérations en attente d'un espace copié ou restauré comme copie
      (`ensureCopy`, `sync/service.ts:558-570` ; aussi `:1972` et `:3137`) ; le dossier d'origine a pu les envoyer déjà.
      C'est pourquoi elles ne sont jamais renvoyées en silence et que le point est idempotent (`authority.ts:689-700`,
      réponse `duplicate`, sans rejeu). Le réalignement remplace l'état du poste par l'état servi, qui contient leur
      effet si le dossier d'origine les a envoyées (ou les écritures plus récentes de l'équipe), et ne le contient pas
      sinon ;
    - **ce que la v11 faisait, et pourquoi c'est retiré** : elle les rejouait sur la copie préparée, en
      `source: 'received'` (`:1853`), sautées seulement si tous les `createdIds` étaient présents (`:1835`). Une
      modification sans contrôle de `rev` aurait écrasé sur ce poste une valeur plus récente de l'équipe (divergence
      durable et silencieuse) ; une modification avec `requireRev` aurait échoué en CONFLICT et fait verser « travail non
      retenu » pour un travail que l'équipe avait retenu ;
    - **règle** : le réalignement **ne les rejoue jamais**. Pour chacune, il pose `sync_ops.effect_absent` et verse une
      entrée `operation` (champs saisis selon la règle ci-dessus), motif « retirée de ce poste par le réalignement ; elle a
      peut-être déjà été retenue par l'équipe depuis un autre dossier : « Renvoyer » le vérifie ». `reason` n'est jamais
      écrasé (il porte `old-node` ou `not-registered`, que lit le renvoi explicite, `:2592`) ;
    - **renvoi explicite** (existant, `:2583-2601`), lu au résultat de l'envoi (`:2804`) :
      - `applied` (le point l'accepte maintenant) : rien n'est écrit tout de suite ; le point la sert au tirage comme une
        opération de ce poste ; le tirage, qui la sauterait (`:2931-2934`), la rejoue parce qu'elle porte
        `effect_absent` (même règle que la marque `at-return`), puis lève la marque ; l'entrée est annotée
        `outcome = 'retained'` ; **si ce rejeu échoue** (relevé de la relecture de la v12 : la ligne `own` écrite au
        résultat d'envoi, `sync/service.ts:2813-2823`, ferait compter l'échec comme reçu, `row || r.ok`, `:2983`) : la
        marque **reste**, l'échec est consigné (ligne `own` de `sync_received` passée à `failed` avec son motif) et compté
        dans « reçue(s) non appliquée(s) ici », l'entrée est annotée `outcome = 'replay-failed'` avec le motif ; rien n'est
        retiré ; le tirage suivant ne la sert plus (`last_seq` avancé) : l'effet reste absent, comme le dit l'entrée ;
      - `duplicate` dont l'original est `applied` et dont le numéro `seq` rendu par le point est au plus le dernier numéro
        tiré (`last_seq`) : son effet est déjà dans l'état servi ; **rien n'est appliqué** ; la marque est levée ;
        `outcome = 'retained-elsewhere'` (« déjà retenue par l'équipe, envoyée depuis un autre dossier ») ;
      - `duplicate` d'original `applied` dont le `seq` dépasse `last_seq` : l'opération sera servie par un tirage
        suivant (envoyée par l'autre dossier après l'état servi) ; la marque reste, et le tirage la rejoue à son passage,
        même si elle vient d'un autre nœud (le tirage la tiendrait sinon pour connue, `:2933`) ;
      - refus, ou `duplicate` d'original `refused` : rien n'est appliqué ; la marque est levée ; `outcome = 'refused'`,
        motif du refus ; l'entrée reste ;
    - sans renvoi, rien ne change : l'entrée reste, l'effet reste absent, comme le dit son motif ; aucune purge ;
    - une annotation n'est jamais un retrait : l'entrée ne quitte le dossier que par « effacer » (D-SD-9 A, R-14).
  - **Comment** : le réalignement écrit le dossier **avant** l'échange des copies, à partir de la copie d'origine encore
    entière ; si l'écriture échoue, il s'arrête et la copie d'origine reste entière (jamais de perte). Le bilan dit : « N
    élément(s) de votre travail non retenu, gardé(s) dans le dossier de récupération : accès au projet retiré / valeur du
    point rétablie » (le compte `contentsUnsentDropped` devient `recovered`). Les opérations restent au journal `sync_ops`
    comme avant (état `local` / `out-of-scope`, ou `refused`).
  - **Présentation** : écran « Travail non retenu par l'équipe » [P, libellé à fixer par U], par entrée : nature, nom du
    fichier ou libellé de l'écriture, date, taille, motif. **Chaque entrée n'est présentée qu'à son compte auteur**
    (`account_id`), sur ce poste (cloison de D4 demandée par la fiche `assistants`, O-4). Le **nom du projet** et le
    **titre de l'objet tels qu'ils sont en place** (au point ou avant l'écriture) ne sont jamais stockés : ils sont lus à
    l'affichage dans l'état courant, **seulement si le compte les lit encore** ; sinon « projet dont l'accès a été
    retiré » et « objet de ce projet » (R-48 : « chaque poste ne reçoit que les projets qu'il peut lire », SEC-B-17). Un
    titre ou un nom **que la personne a elle-même saisi** (création, renommage) est une saisie comme une autre : il est
    gardé, montré à elle seule et exporté. L'export JSON ne contient que la ligne stockée, donc aucune donnée du point.
    **Regroupement à l'écran** [P] : les entrées `operation` d'une même méthode, d'un même projet et d'un même jour sont
    montrées sur une seule ligne dépliable (« 12 synchronisations du connecteur « Tableur RH », le 19 octobre ») ; le
    stockage reste une entrée par opération (dédoublonnage, export, effacement une à une ou par groupe). Fréquence réelle
    des écritures de connecteur [V, `grep`] : aucun relevé périodique n'est lancé par les écrans
    (`renderer/features/connectors`, aucun `setInterval`) ; chaque relevé est un geste de la personne.
  - **Droits** (mineur 5 de la relecture de la v11) : `sync.recoveryList`, `sync.recoveryOpen`, `sync.recoveryExport` et
    `sync.recoveryErase` sont déclarées `always` dans `core/access/catalog.ts`, comme `sync.journal` et `sync.conflicts`
    (`:538-542, 555-559`, motif « présentés même après un retrait de droits ») : sans précision, elles prendraient la règle
    par défaut, écriture et portée espace (`:638-640`), et un compte en lecture seule, ou dont l'écriture a été retirée
    (le cas même de D-SD-9 A), ne pourrait ni lister, ni exporter, ni effacer ses entrées. Chacune ne sert que les entrées
    du compte choisi (`account_id`) ; une entrée d'un autre compte n'existe pas pour lui (`NOT_FOUND`). Le plafond de
    `tests/unit/access.test.ts:108` passe de 61 à 65, avec leur motif. Noms à deux segments, comme toutes les méthodes
    du contrat (la v11 écrivait `sync.recovery.list`, forme qu'aucune méthode n'emploie) ; méthodes du poste
    (`sync.*`, `STATION_METHOD_PATTERNS`) : jamais captées.
  - **Dédoublonnage** : une écriture `refused` ou `out-of-scope` reste au journal et passerait à chaque réalignement. La
    clé unique (`origin_operation_id`, `kind`, `item_key`) et l'insertion « si absente » versent chaque entrée une seule
    fois ; une entrée effacée garde sa ligne vide (`erased_at`) et n'est pas versée de nouveau.
  - **Actions de la personne** : consulter (fichier ouvert en lecture seule ; écriture lue en texte), **exporter** (fichier
    pour un `contents`, JSON lisible pour une écriture ou une valeur, vers un dossier qu'elle choisit), **effacer** (une
    entrée ou tout, avec confirmation, irréversible). Aucune autre purge, automatique ou non (R-14 : « aucune purge
    automatique sans choix explicite »). Rien ne se réapplique tout seul si l'accès revient (« hors de votre portée » reste
    une écriture jamais renvoyée, `realign.ts:851-866`).
  - **Place** : le dossier compte dans l'espace du poste ; l'écran dit sa taille.
- **Règle du report du magasin** (reprise par T1b, §2.8 de la v7) : un contenu de `files/.contents` est reporté s'il est
  désigné (a) par une ligne de la copie préparée ; (b) par une ligne de la copie d'origine dont le projet est gardé ;
  (c) par le `fileRef` d'une opération de ce poste encore envoyable. **Nouveau (d)** : le contenu d'une écriture de ce
  poste non acceptée et sortie de portée est **copié au dossier de récupération** au lieu d'être compté comme retiré.
  Un contenu d'une écriture déjà acceptée par le point, et les orphelins, ne sont ni reportés ni comptés.
- **Rien n'est retiré tant que le poste est hors ligne** : le réalignement n'a lieu qu'à une synchronisation (Q-5 [D] :
  « j'accepte » qu'un poste hors ligne garde ses copies jusqu'à sa reconnexion).
- **Document créé sur ce poste et refusé par le point** (classe γ : projet clôturé ou droit retiré) : « garder celle du
  point » est **offert** ; il verse la copie de travail, les versions en attente et les métadonnées au dossier de
  récupération, puis retire l'objet ici. « Prendre acte » le garde sur le poste, marqué « non synchronisé ». La mesure
  provisoire de la v7 (essai T3 (24)) est levée.
- **T4** : un contenu de clé « espace » suit la même règle, avec le verdict `grant` de la copie préparée.
- **Lignes `document_pending_versions` d'un projet gardé** : reportées (règle `project_id`/`file_path`,
  `realign.ts:956-963`). Celles d'un projet perdu : versées au dossier (T3c).
- **Copie de travail modifiée et non enregistrée** d'un projet perdu : versée au dossier par **T2**, qui crée
  `document_working_copies` et déclare ses copies dans `recoverableStation` (contrat de T1d, §2.12). Avant T2, le module
  Documents ne déclare aucune copie propre au poste (`documents/index.ts:198-207`) : T1d n'a rien de ce genre à verser, et
  son essai utilise un module de test.
- **Contenus déjà retirés par T1b avant T1c** : irrécupérables ; D-SD-4 C : aucun espace réel concerné [D].

### 2.9 Modèles [P, D-SD-10 et D-SD-12 B [D]]

- **Clé « espace » au point** (K) : le magasin du point gagne une clé (empreinte, espace). Point ouvert C5 de K
  (`types.ts:519-522`).
- **Portée par la décision d'accès.** Portée de table `{ kind: 'method', method: 'documents.getTemplate' }` (COORD,
  `types.ts`). Elle donne aux lignes une **nouvelle sorte de portée de ligne** `{ kind: 'grant', method }` (K,
  `rowScopeSchema`, `protocol.ts:383-388`). Admission : le compte obtient la décision de cette méthode, cible espace
  (`decide`, `anyScope`). `GET` d'un contenu de clé espace suit la même décision.
  - Pourquoi une sorte nouvelle : traduire la portée en plusieurs portées `account` casserait l'admission, qui exige
    **toutes** les portées d'une opération (`every`, `sync/service.ts:2327`, `authority.ts:1349`) [V].
- **Lecteurs de la sorte de portée**. Une seule fonction d'admission ne remplace pas les lecteurs qui ne décident pas une
  admission. Sonde [V, v6, **rejouée à la tête en v9**, §1.3 ter] : avec `grant` ajoutée, le typage échoue à 4 lignes
  seulement ; **six** lecteurs l'ignoreraient en silence.

  | Lecteur | Rôle | Avec `grant` aujourd'hui |
  |---|---|---|
  | `sync/service.ts:2327` | admission au tirage (poste) | erreur de typage |
  | `authority.ts:1349` | admission au tirage (point) | erreur de typage |
  | `authority.ts:1501` | portée d'un objet disparu | erreur de typage |
  | `authority.ts:1663` | clé de regroupement | erreur de typage |
  | `authority.ts:1435` | extension de la portée servie | muet |
  | `authority.ts:1521` | relevé des projets touchés | muet |
  | `authority.ts:2737-2739` | partage projets / comptes de la mémoire de portée | muet |
  | `sync/service.ts:2161-2162` | garde « objet absent » | muet |
  | `sync/realign.ts:275-283` | preuve gardé / perdu | muet |
  | `access/service.ts:590` | rejeu reçu couvert | muet |
  | `sync/scopes.ts:73, 208, 246` | `switch` sur la portée de **table** | à étendre pour `method` |

  Règle : le premier commit de K en T4 réécrit **chaque** lecteur de la sorte de ligne (4 + 6 = 10) en `switch (s.kind)`
  exhaustif, terminé par `assertNever(s)`. Les lecteurs d'admission partagent `rowScopeAdmits(scope, view)`. Les autres
  gardent leur rôle, mais avec le même `switch`. Essai : sur ce commit, ajouter `grant` sans le traiter fait échouer
  `npm run typecheck` aux 4 lecteurs typés, et un essai de structure aux 6 autres (sonde rejouée à la tête : 4 lignes ;
  les 6 muets relus un par un, §1.3 ter). `backup/audit.ts:183` et `authority.ts:2090` n'en sont pas.
- **Rejeu reçu couvert** : `receivedReplayCovers` couvre aussi une opération de portée `grant` dont la méthode est celle
  de la portée, cible espace.
- **Événements des modèles** : `project_id` nul (`documents/service.ts:659-661`), donc portée espace (`scopes.ts:160`,
  `core/index.ts:56`). Règle : la portée de table de `events` gagne une portée par genre d'entité (COORD, `types.ts` ;
  déclaration dans `core/index.ts`) ; le module documents déclare `document_template` →
  `{ kind: 'method', method: 'documents.getTemplate' }`.
- **Perte du droit** : la portée servie gagne `grants` (`authority.ts:1722`, `:1395` ; `sync/service.ts:2303` ;
  `PullResponseV2.scopeChanged`). Un droit perdu rend `scopeChanged`, puis le réalignement retire les lignes `grant` non
  obtenues (`realign.ts`, preuve `lost`), leurs fichiers (`objectFileDirs` `documents/modeles`, T1), leurs événements et
  leurs contenus du magasin (§2.8). La vue réduite lit `grants` (`sync/reduced.ts`).
- **Documents qui désignent un modèle absent** (défaut majeur 2 de la relecture de la v9) : un compte qui lit un projet
  sans lire les modèles, ou qui perd ce droit, garde des documents et des versions qui désignent des modèles absents ; un
  document généré depuis un modèle `local` ou `own-account` désigne un modèle que les autres postes n'ont pas. Avec les
  clés étrangères de la tête (`documents/migrations.ts:59, 78`), l'état réduit ne serait pas servi
  (`sync/reduced.ts:251-254`), le réalignement serait refusé (`realign.ts:993-1003`), l'espace ne s'ouvrirait plus
  (`integrity.ts:15-16`) et la réception d'une version qui porte un modèle échouerait. **Dès T3**, avant même T4 (les
  modèles ne sont pas répliqués en T3), la migration `documents.0005` reconstruit `document_details` et
  `document_versions` sans ces deux clés (aucune table ne les désigne : reconstruction simple). Le module lit un modèle
  absent comme « modèle non disponible sur ce poste » (fiche du document, aperçu de la génération) ; `generate` exige
  toujours un modèle lisible. Essais : T3 (1b), T4 (grant-fk), T4p (12).
- **Espaces déjà en service** : aujourd'hui, les lignes de modèles sont de portée `workspace` (`documents/index.ts:203-204`).
  Une portée servie inscrite avant T4 n'a pas de `grants` : T4 la lit comme « tous les droits », ce qui est vrai de ce
  qui a été remis. Au premier tirage après la mise à jour, un compte sans le droit reçoit `scopeChanged`, puis le
  réalignement retire lignes, fichiers, événements et contenus.
- **Compatibilité** : un poste qui n'annonce pas la capacité ne reçoit jamais une opération de portée `grant` : retenue
  et signalée (précédent `link-end`).
- **Pas de nouveau code `403`** : un compte qui ne lit pas reçoit `404 unknown_content` (`authority.ts:2242`).
- **Dépôt** : `PUT` de clé espace accepté si la décision d'une écriture du groupe `templates` est accordée.
- **R-ECR v7** pour toutes les écritures de modèle (forme P, classes par cause du §2.2). **D-SD-12 B [D]** (R-ECR-5) :
  la publication exige la connexion au point ; **D-SD-15 B [D]** y ajoute la nouvelle version d'un modèle existant et
  laisse la création possible hors ligne (§2.2 R-ECR-5). Deux brouillons concurrents d'un même modèle sont départagés au
  point (le second est refusé, « brouillon déjà présent », classe α ; sous la garde, ce cas ne naît que d'une liaison
  tombée entre l'appel et le tirage). Il n'y a **pas** de « versions parallèles » de modèle (§2.6 vaut pour les
  documents).
- **P-PUB, publication qui porte l'état validé** [P, prouvée par mutation, §1.3] :
  - l'opération distribuée par le point porte l'association (`methodKey`, `typeKey`), les correspondances (`bindings`)
    et la version de méthode (`methodVersion`) que le point a validées ;
  - elles sont égales à celles de l'origine : sinon le point refuse (« l'association ou les correspondances de ce
    modèle ont changé au point depuis votre validation »), refus présenté, rien appliqué sur le poste d'origine (α) ;
  - chaque poste, au retour comme à la réception, écrit ces valeurs par affectation, puis la ligne figée : la même
    ligne partout. Aucun poste ne relit ses correspondances ni son catalogue de méthodes ;
  - **mise en œuvre**, choix technique de K et FORMATS, écrit en tête de T4 [C] : (i) contexte figé du point
    (`pinnedParams`, T6 quatrième tour), **seulement si la publication n'écrit qu'une entité** (`pinnedParams` exige une
    seule entité, `authority.ts:993`) : la publication déclare ces clés dans ses `changes`, la
    détection de T6 rend le refus des clés concurrentes (recommandé : un seul mécanisme) ; (ii) sinon, paramètres
    complétés à l'appel (contrat COORD `session.pinParams(patch)`, `call-context.ts` et `session.ts` : ajoute des champs
    déclarés au schéma aux paramètres captés, avant la première transaction, jamais au rejeu) et égalité vérifiée au
    point. La mutation prouve la forme (ii). Les essais sont les mêmes.
- **Modèles `private`** [D, D-SD-10] : « Les trois options restent possibles pour un modèle privé (sur le poste de son
  auteur ; synchronisé avec l'étiquette « hors bibliothèque » ; synchronisé et visible de son seul auteur) :
  l'administrateur fixe celles qui sont permises, l'auteur choisit dans ce cadre. » Tranche **T4p** (§3.1) [P]. La v8
  portait le mode dans une colonne `sharing` de la ligne répliquée ; la relecture a montré que ce mode `local` n'avait
  aucun mécanisme (défaut bloquant 4 de la relecture de la v8, §9). **Un magasin par mode** :
  - **`team`** : les tables répliquées `document_templates` et `document_template_versions` du §2.3, à portée `grant` de
    `documents.getTemplate` (T4), avec l'étiquette « hors bibliothèque » (`scope = 'private'`, déjà dans le schéma,
    `documents/migrations.ts:114`) ; un avertissement à l'import quand des métadonnées identifiantes sont gardées ;
  - **`local`** (« sur le poste de son auteur »), **sans nouvelle sorte de portée de ligne** : tables
    `document_local_templates` et `document_local_template_versions`, déclarées `stationTables` ; fichiers sous
    `files/local-templates/<id>/` (`stationFileDirs`) ; genre d'historique `document_template_local`
    (`stationEventKinds`). Les méthodes de modèle appliquées à un modèle `local` appellent en imbriqué la méthode
    `documents.markStationOnly` (déclarée dans `uncapturedMethods`, sans effet) : toute l'opération devient non captée
    (`api/dispatcher.ts:245`, précédent de `recordings`). Elle est journalisée « écrite localement, non synchronisée »,
    raison `declared` (`core/sync/journal.ts:34-37`), ce qui est vrai pour un modèle `local` ; elle n'est jamais envoyée
    ni rejouée (la v9 écrivait « jamais journalisée » : faux). Conséquences,
    chacune avec un essai de T4p [V pour le mécanisme générique, P pour son emploi ici] :
    1. **Réalignement** : les tables propres au poste sans `project_id` sont reportées (`realign.ts:956-963`), le dossier
       sous `stationFileDirs` aussi (entrée non résolue reportée) : le modèle survit au réalignement de son auteur ;
    2. **Passage en équipe et `sync.join`** : les données propres au poste sont retirées de l'état initial du point
       (`authority.ts:2489-2497`, `restoreWithoutStationData`) et de l'espace rejoint (`sync/index.ts:522`) : aucun poste
       autre que celui de l'auteur ne reçoit ligne, fichier ni événement. **Limite écrite** : l'archive de départ est une
       sauvegarde complète du poste de l'auteur ; elle contient ses modèles `local` jusqu'à son retrait à l'ouverture du
       point (même régime que les copies de travail et les enregistrements audio, EC-52) ;
    3. **Empreintes** : une table propre au poste n'entre ni dans les empreintes ni dans les verdicts de concordance ni
       dans l'état réduit : A (qui porte un modèle `local`), B et le point restent identiques ;
  - **`own-account`** (« synchronisé et visible de son seul auteur ») : tables `document_account_templates` et
    `document_account_template_versions`, **répliquées** à portée de table `{ kind: 'account', column:
    'owner_account_id' }` (existante, `modules/types.ts:399-404`) : servies aux seuls postes du compte auteur, **jamais
    enregistrées sur les postes des autres comptes** (le schéma refusé en R-48 enregistrait « le titre et la date […] sur
    les postes de toute l'équipe, cachés à l'écran » : celui-ci ne les envoie pas). Contenus des versions : **clé de contenu
    « compte »** (K : `contentKeySchema`, `PUT` et `GET` acceptés pour le seul compte propriétaire, `404 unknown_content`
    sinon) ; historique : genre `document_template_account` en `stationEventKinds` (l'historique reste au poste où
    l'action a eu lieu : limite écrite). Cette sorte de portée de **table** existe : aucune sorte de portée de **ligne**
    n'est ajoutée ; la publication et la nouvelle version y suivent la même garde qu'en mode `team` (D-SD-12 B,
    D-SD-15 B) ; la création reste possible hors ligne ; les autres écritures suivent la forme P, hors ligne compris ;
  - **choix et cadre** : l'administrateur fixe `private_template_modes` (`documents.setTeamOptions`, T11) ; valeur par
    défaut tant qu'il n'a rien fixé : `local` seul [P], le seul mode qui n'envoie rien ; l'auteur choisit, **à la création**,
    un mode permis. **Le mode ne change plus ensuite** [P] : pour en changer, l'auteur copie le modèle (`copyTemplate`) dans
    l'autre mode ; l'original reste (archivable). Cette simplification retire la machinerie de changement de portée d'une
    ligne (`scopeChanged`, retraits), que la v8 supposait sans la décrire ;
  - si l'administrateur retire un mode, les modèles qui l'ont déjà gardent leur mode et restent utilisables (R-16 [D] :
    « aucun modèle utilisateur n'est retiré automatiquement quand un catalogue évolue ») ; l'écran invite l'auteur à
    copier le modèle dans un mode permis ; aucun nouveau modèle ne peut prendre ce mode ;
  - **modèles existants** d'un espace qui passe en équipe (mineur 7 de la relecture de la v9) : l'écran du passage en
    équipe montre les modèles privés existants. La personne qui passe l'espace en équipe en devient l'administrateur et
    en est l'auteur (espace individuel) : elle fixe d'abord `private_template_modes` (défaut proposé : `local` seul [P]),
    puis choisit pour chaque modèle un mode permis (choix proposé : `local`). La méthode locale
    `documents.assignInitialTemplateModes` range chaque modèle dans le magasin de son mode **avant** que l'archive de
    départ soit faite. Aucun modèle n'est envoyé aux comptes qui lisent les modèles sans ce choix. Espaces déjà en équipe à
    l'arrivée de T4p (aucun réel, D-SD-4 C [D]) : leurs modèles privés restent en mode `team`, limite écrite (R-16) ;
  - **nom d'un modèle privé dans l'historique d'un document** : le résumé de `generated` nomme le modèle
    (`documents/service.ts:1767-1774`) et l'événement est de portée projet. Pour un modèle `local` ou `own-account`, le
    résumé dit « modèle privé » et les données gardent l'identifiant seul ; essai T4p (13) ;
  - T4p suit T4 **sans livraison entre les deux** : avant T4p, les modèles privés d'un espace d'équipe sont en mode `team`,
    seul mode existant ;
  - lecture, retrait et événements d'un modèle `team` suivent la décision `documents.getTemplate` comme les autres
    modèles ; ceux d'un modèle `own-account` ne sont servis qu'à son auteur ; ceux d'un modèle `local` ne quittent pas le
    poste.

### 2.10 Droits, dépôt, invités [P]

- **Écriture** : contrôlée localement puis au point sous le compte auteur (existant).
- **Dépôt d'un contenu** (T3a, refaite en v13) :
  - `PUT` d'un contenu de projet accepté si **`accountWritesInProject`** (K, `access/service.ts`) : le compte actif a,
    par une attribution, une permission dont le sélecteur couvre au moins une méthode d'écriture et dont la portée
    effective peut couvrir une cible du projet (espace ; projet ; type ou objet, sans projet ou de ce projet), **avec ou
    sans règle, la règle n'étant pas évaluée**. C'est une sur-approximation voulue de « une opération de ce compte qui
    désigne ce contenu peut être acceptée dans ce projet » : la décision de l'opération porte sur son objet
    (`meetings.addAttachment` : la réunion), que le dépôt ne connaît pas.
  - **Règle écrite** [P] : toute tranche qui ajoute une décision d'écriture **hors des rôles** (par exemple l'accès
    « en lecture et modification » d'une personne désignée, D-UC08-ACC, fiche `uc08-visibilite`) l'ajoute à
    `accountWritesInProject` et un cas à l'essai (3) de T3a.
  - Un `403` de code `no_write_access` n'est plus lu comme « jeton refusé » (`contents.ts:104, 640-642`) : les autres
    dépôts du cycle continuent ; un `403` d'un autre code (jeton) garde la lecture actuelle. **Le contenu refusé reste en
    attente et l'opération qui le porte reste retenue**, comme à la tête : règle du contrat, « `sync` garantit la
    présence du contenu au point avant d'y faire accepter l'opération » (`core/contracts/capture.ts:231-233`). La v12
    libérait cette opération ; la sonde du relecteur a montré qu'une permission à règle la faisait accepter sans son
    contenu, perdu pour l'équipe et sans signal à l'auteur. Le bilan dit le vrai motif (« non déposé(s) : le compte …
    n'écrit pas dans ce projet »), avec deux fins de ligne selon qu'une écriture en attente porte le contenu refusé ou
    non (T3a intégrée, `7129ee55` ; T3a-f pour un poste à plusieurs comptes, §3.1).
- **Lecture d'un contenu** : `GET` et `HEAD` aux lecteurs du projet et aux invités d'une réunion dont une pièce jointe
  désigne le contenu (existant, **inchangé par T3a**). Le « choix (ii) » de la v12 (servir seulement un contenu désigné par
  une ligne du point) est **retiré** : un lecteur en retard rejoue l'ajout d'une pièce retirée depuis, et le dépôt sert
  exprès ce contenu (`sync/contents.ts:548-551`, L4.7b D1) ; `HEAD` partage le même code (`authority.ts:2255-2259`).
  Le contenu non désigné d'une écriture refusée n'est servi qu'à un lecteur de tout le projet qui connaît son empreinte ;
  aucune ligne ne la lui donne. Pour un compte qui ne lit qu'une partie du projet, la décision de lecture d'un contenu est
  T5.
- **Copies partielles** (Q-10) [D, D-SD-2 B] : « un compte en accès partiel qui lit un document en reçoit le fichier à
  la demande, en lecture seule (tranche T5) ; jusque-là, l'objet seul. » Jusqu'à T5 : l'objet seul, « fichier
  disponible sur les postes qui lisent tout le projet ». Avec T5 : le fichier d'une version acceptée est demandé au
  point au moment d'ouvrir ou d'aperçu (jamais tiré d'office), servi **par la règle de lecture que T5 ajoute pour ces
  seuls comptes** (contenu désigné par une ligne d'un objet que le compte lit), posé en **lecture seule** ; `pathToOpen`
  dit « lecture seule ». La lecture seule est imposée par le noyau (D-UC08-2 : « Un compte qui ne lit qu'une partie d'un
  projet est en lecture seule partout, imposée par le noyau, sauf sur les actions où il est désigné (accès selon
  D-UC08-ACC) ») : T5 ne code pas cette règle, il demande la décision d'accès de l'écriture sur le document. Une personne
  désignée sur une action avec le mode « accès automatique en lecture et modification » (D-UC08-ACC) a la décision
  d'écriture sur « l'action et les documents qui lui sont liés » : ses versions sont déposées si `accountWritesInProject`
  couvre ce chemin (règle écrite ci-dessus) ; sinon elles restent retenues, motif dit, jamais perdues.
- **Invités** [D, D-SD-8 A] : « l'invité d'une réunion reçoit en lecture seule les documents produits par la réunion
  (par exemple le fichier du compte rendu). » La surface arbitrée [C] accorde `documents.get` et `pathToOpen` sur un
  objet produit par la réunion : elles restent dans `GUEST_READ_METHODS` ; T5 fait servir le fichier, en rapportant la
  version à son document avant `guestsOf` (qui reçoit aujourd'hui l'identifiant de la version, pas du document :
  `meetings/guests.ts:25-43`, `authority.ts:2238`) ; lecture seule.
- **Contenu actif** reçu d'un autre membre : D-SD-6 A [D] (T3b).
- **Conflit `refused-write`** : `describe`, au point, ne rend les valeurs du point que si le compte auteur lit l'entité
  au point (décision d'accès) ; sinon des champs sans valeur, et « prendre acte » seul (T0r).

### 2.11 Sauvegarde, restauration, sortie d'équipe [P]

- **Sauvegarde d'un poste** : tout `files/`, magasin compris (existant). Les sauvegardes automatiques perdues au
  réalignement relèvent du chantier `realign-magasin-sauvegardes` (R-14).
- **Restauration comme copie** : la copie reste un espace d'équipe ; ses opérations passent « ancien nœud »,
  renvoyables après inscription [V].
- **Adoption** : `documents.adoptPendingVersions` (FORMATS, T3), offerte sans nœud inscrit ou après `sync.leave`.
  Elle numérote les versions en attente à la suite, dans l'ordre de création. Elle neutralise leurs opérations (port K
  `syncFacts.retireAdopted(opIds)`, « locales, adoptées », jamais renvoyables). Jamais automatique. En T4, la même
  adoption applique les publications et abandons de modèle en attente.
- **Restauration sur place** : reprise depuis `last_seq` ; doublons idempotents ; contenus redemandés (existant).
- **Sauvegarde du point** : après une restauration ancienne, les postes redéposent (`contents.ts:568-581`).
- **Intégrité** : `pathToOpen` contrôle l'empreinte (`documents/service.ts:2169-2173`). Preuve en T10.

### 2.12 Contrats partagés : un responsable, un commit en tête de tranche

Chaque tranche ouvre par un commit de contrat seul, par le responsable du contrat, avec ses essais. `types.ts` est à
COORD ; ses commits se suivent, un par tranche, **dans l'ordre unique de construction du §3.2 : T6b (intégrée,
`d7bd07e2`), T1d, T0, T0p, T0r, T0n, T0j, T2, T3, T3v, T4, T4p**. T1c ne touche pas `types.ts` (sa liste des champs
saisis est un fichier de K, `sync/recovery-fields.ts` ; la déclaration `recoverableStation` est T1d). T11 ne touche pas
`types.ts` (la v10 la comptait à tort dans cette suite). T2c, T3a et T12 non plus. Les commits de `types.ts` des fiches voisines (par exemple `fuites-invite-produits` de
`uc08-visibilite`) s'insèrent dans cet ordre par la procédure P-8.

**Documents de la coordination** [P, même règle que `connecteurs-familles` §3.5] : `docs/CONTRACTS.md`, `docs/STATUS.md`,
le guide et le registre sont écrits par la coordination à l'intégration, une tranche à la fois. Chaque tranche livre le
texte proposé. Ils ne comptent pas dans la disjonction des tranches prêtes.

| Contrat | Responsable | Ajout ou changement | Tranche | Additif ? |
|---|---|---|---|---|
| `workspace/session.ts`, `workspace/call-context.ts`, `api/dispatcher.ts` | COORD | Heure d'opération figée pour une opération captée **ou désignante** (R-ECR-0) ; méthode qui déclare `designates` ; `record()` pose `operation_id` (celui de l'opération courante dans `session.inDesignated(operationId, fn)` pendant une méthode désignante, §2.4) ; `session.notify` (ADR-U1 §4.4) ; `session.capturing()` (vrai pendant un rejeu ; sinon opération captée et `captureHook.journals(session)` vrai) ; **`session.pinParams(patch)`** (ajoute aux paramètres captés des champs calculés à l'appel, avant la première transaction, jamais au rejeu ; **chaque clé du patch doit figurer dans `ReplicationDeclaration.pinnedFields[méthode]`**, sinon erreur interne en mode d'essai ; employé par T0n pour les prérequis de `decide` et `close` et l'instantané de `baselines.capture`, et par T4 si P-PUB suit (ii)) ; répartiteur : raison `designating` pour une méthode déclarée désignante, testée **avant** `local-path` | T0 | comportement de `now()` changé dans une opération captée ou désignante ; reste additif |
| `src/backend/modules/types.ts` | COORD | `ReplicationDeclaration.recoverableStation?` : `{ table, dir?, labelColumn, accountColumn?, columns? }[]`, tables et dossiers **propres au poste déjà déclarés** (`stationTables`, `stationFileDirs`) dont les lignes d'un projet perdu sont versées au dossier de récupération (sorte `station-row`) au lieu d'être retirées (étape 6, `realign.ts:951-977`) ; `accountColumn` : compte auteur, pour la cloison de D4 (fiche `assistants`, O-4 (a), (b)) ; `columns` : seules colonnes versées (liste blanche, même règle que la liste des champs saisis ; O-4 (c)) ; T2 y inscrit ses copies de travail, T0j `core_pending_writes` | **T1d** (la v9 la plaçait dans T1c) | oui |
| `src/backend/modules/types.ts` | COORD | `CaptureHook.journals?(session): boolean` (absent : faux) ; **`CaptureHook.designate?`** en deux temps pour N opérations : `open(session, { method, operations })` → `{ at, operations: [{ operationId }] }`, `seal(session, d, [{ operationId, method, params, createdIds, changes }])`, dans une seule transaction (§2.4) ; **`ReplicationDeclaration.designatingMethods?`** ; **`ReplicationDeclaration.pinnedFields?: Record<string, readonly string[]>`** (champs portés par `pinParams`, par méthode ; jamais versés au dossier) ; `core/contracts/capture.ts` : raison `designating` (COORD) ; `core/sync/journal.ts` : état final nul pour elle (K) ; `app/backend-app.ts` : politique de capture (COORD) ; migration de `sync` : `sync_ops.designated_by` (K) | T0 | oui |
| `modules/core/migrations.ts` | COORD | Migration : `events.operation_id` | T0 | oui |
| `sync/index.ts`, `sync/service.ts` | K | Implémentation de `journals` : même condition que `journalTransaction` (`sync/service.ts:1203`), méthode publique | T0k | oui |
| `src/backend/modules/types.ts` | COORD | `ReplicationDeclaration.refusedWrites?` : **`classOf(method, error)`** (α, β, γ ; défaut γ) ; `describe(session, op, error)` au point → entité, projet, champs `{ key, mine, theirs }`, plus `rev`, `updatedAt`, `updatedBy` du point pour un objet du noyau ; `recover(session, op)` (**valeurs et fichiers saisis par la personne**, à verser au dossier de récupération : appelé par K avant toute réécriture, à la réception en classe β et avant `realign` en classe γ) ; `realign(session, conflict)` sur le poste, écritures locales sans capture | T0r | oui |
| `src/core/sync/conflicts.ts`, `src/core/sync/protocol.ts`, `src/core/contracts/api/sync.ts` | K | Sorte de conflit `refused-write` (libellé « écriture non retenue par le point »), choix `theirs`, `acknowledge` ; jamais remise à un poste qui n'annonce pas la capacité | T0r | oui (capacité annoncée) |
| `sync-server/authority.ts`, `sync/index.ts`, `sync/service.ts`, `ConflictsSection.tsx` | K | `conflictOfRefusal` appelle `refusedWrites.describe` ; « projet clôturé » distingué de « droit retiré » ; `resolveConflict` appelle `realign` ; échec d'un rejeu reçu signalé au compte choisi [C de K, B-17] | T0r | oui |
| `src/backend/modules/core/index.ts`, `finance/index.ts`, `meetings/index.ts`, `documents/index.ts` | COORD (noyau), R ou COORD (finance, CH-40), K (réunions), FORMATS (documents) | **Déclaration `refusedWrites`** de chaque module (la v8 ne listait pas ces fichiers) : noyau et `projects` en T0r et T0n, finance en T0n, réunions en T0m, documents en T3 et T4 | T0r, T0n, T0m, T3, T4 | oui |
| `src/backend/modules/types.ts` | COORD | `ReplicationDeclaration.stationFiles` | T2 | oui |
| `src/backend/modules/types.ts` | COORD | `ReplicationDeclaration.onOwnReturn?` (R-ECR-3, forme P) ; **`ReplicationDeclaration.appliedOnReturn?`** et **`ReplicationDeclaration.onApplied?`** (avancés de T3 : T0j en a besoin pour les lignes figées du noyau) | **T0p** | oui |
| idem | COORD | `ManagedFilesDeclaration.projectPath?` ; `BackendModule.syncFacts?` (`retireAdopted`) ; **`ReplicationDeclaration.stationMethods?`** (méthodes qui n'écrivent que des tables propres au poste : raison `station`, §2.4) ; politique de capture `station` (`app/backend-app.ts:164-168`) et règle de l'appel imbriqué (`api/dispatcher.ts:245` : une méthode `stationMethods` sans écriture ne change pas la raison de l'appelante ; avec écriture, l'appelante prend `declared`) | T3 | oui (aucune méthode de `STATION_METHOD_PATTERNS` ne change) |
| `sync/service.ts` | K | Implémentation de `designate` pour N opérations (comme `journalResolution`, `:3757`) | T0 | oui |
| `sync/service.ts` | K | Appel du port `onOwnReturn` au retour d'une opération du poste | T0p | oui |
| `src/backend/modules/types.ts`, `sync-server/authority.ts` | COORD (contrat), K (appel) | `ReplicationDeclaration.pointParams?(session, op)` : le point réécrit, avant son rejeu, des paramètres de base depuis son état (`rev` des huit écritures de `projects` en T0n ; numéro d'une référence de base en T0j) ; gardés et distribués par le chemin d'`analyze` (`authority.ts:729-736`) ; **`ReplicationDeclaration.pointFields?: Record<string, readonly string[]>`** (champs que `pointParams` peut réécrire, par méthode ; jamais versés au dossier) | T0n | oui |
| `src/backend/modules/core/index.ts` | COORD | Déclarations du noyau : `pointParams`, `pointFields`, `pinnedFields`, `onOwnReturn` de `projects`, `writeForms: { project: 'P' }`, `refusedWrites` de `projects` | T0n | oui |
| `src/backend/modules/core/{index,migrations}.ts`, `meetings/{index,migrations}.ts` | COORD (noyau), K ou C (réunions) | D-SD-16 A : `appliedOnReturn` et `onApplied` de `decide`, `close`, `capture` (T0j) et de `publishMinutes` (T0m-p) ; tables propres au poste `core_pending_writes`, `meeting_pending_publications` ; `pointFields` : `number` (référence), `version` (compte rendu) ; `pinnedFields` : `sections` (compte rendu) | T0j, T0m-p | oui |
| `src/backend/modules/sync/recovery-fields.ts` (nouveau) | K | Liste des champs saisis, méthode par méthode (§2.8) ; complétée par chaque tranche qui ajoute une méthode captée | T1c, puis T0n, T0j, T0m, T3, T4, T4p, T7, T8 | — |
| idem | COORD | `ReplicationDeclaration.contentWrites?` ; `syncFacts.unappliedOwnOps`, `syncFacts.pointSeqOf` ; **`ReplicationDeclaration.conflictGuards?`** (le module dit si un choix d'arbitrage est permis, D-SD-13 A, §2.7) | T3v | oui |
| idem | COORD | `TableScope` : `{ kind: 'method', method }` ; portée de table par genre d'entité (pour `events`) ; `BackendModule.syncFacts.pointConnected?(session)` (le point a répondu à `/v1/health` depuis moins de 15 s [H] : garde de D-SD-12 B) | T4 | oui |
| `workspace/call-context.ts`, `workspace/session.ts` | COORD | `session.pinParams(patch)` : contrat de T0 (ligne ci-dessus) ; T4 l'emploie si P-PUB suit (ii) (§2.9) | T0 | oui |
| `src/backend/modules/core/index.ts` | COORD | Portée des événements de modèle | T4 | oui |
| `src/core/sync/protocol.ts` | K | T3 : capacité `documents-v1`, fonctions annoncées ; T4 : `rowScopeSchema` + `grant`, `scopeChanged.grants`, clé de contenu « espace » | T3, T4 | oui (capacité annoncée) |
| Lecteurs de `RowScope` (§2.9) et `sync/scopes.ts` | K | `switch` exhaustifs, `rowScopeAdmits` | T4 (premier commit) | oui |
| `src/core/sync/conflicts.ts` | K | Champ `version` d'un `transition-invalid` | T3v | oui |
| `noteUnrecordedWrite`, `supersededEqualWrite`, `pinnedParams` | T6 (puis K) | Employés tels quels par les modules ; propriété CA-14 exigée de `supersededEqualWrite` | — | — |
| `src/core/access/catalog.ts`, `tests/unit/access.test.ts` | K | T1c : `sync.recoveryList`, `sync.recoveryOpen`, `sync.recoveryExport` (lecture), `sync.recoveryErase` (écriture), `always`, motif écrit ; plafond de l'essai 61 → 65 ; T3, T3d, T11, T4, T4p : précisions des nouvelles méthodes `documents.*` | T1c, T3, T3d, T11, T4, T4p | oui |
| `src/core/contracts/api/documents.ts` | FORMATS | T2 : `workingCopy` ; T3 : `create`, `recordVersion`, `pendingVersions`, `adoptPendingVersions`, `refreshWorkingCopy`, `acknowledgeParallel`, `noteDivergenceApplied`, `pathToOpen.pendingVersionId`, `DocumentVersion.baseVersionId` et `parallelTo`, résultats de `generate` et `syncExternal` ; T3v : `DocumentDetail.validationPending` ; T4 : `createTemplate`, `recordTemplateVersion`, `publishTemplateVersion` (`methodKey?`, `typeKey?`, `bindings?`), `TemplateDetail.pending` | T2 à T4 | **T3 non** sous D-SD-1 A |
| `src/core/contracts/api/imports.ts` | DATA | `imports.apply` | T8 | oui |
| `src/core/contracts/api/packs.ts` | G | `packs.record` | T7 | oui |
| `docs/CONTRACTS.md` §9 | COORD | R-ECR v7 (classes de colonnes, formes A, P et L, ligne `projects` en forme P avec `rev` fixée par le point, méthodes désignantes et P31-6, convention de l'écriture égale, contrôles de changement, R-ECR-7, inventaire des appelants de `assertWritable`) ; limites de T6 ; règle du report du magasin (T1b) ; dossier de récupération (T1c) ; règle de chaque tranche | T6, T0r, T1b puis toutes | — |
| Migrations | FORMATS ; COORD pour le noyau ; K pour `sync` | `documents.0004` (T2), `documents.0005` (T3 ; reconstruction de `document_details` et `document_versions` sans clé étrangère vers les modèles), `documents.0006` (T3v : `document_validations`, `document_version_seen`, `document_active_content_ack`), `documents.0007` (T11, `document_team_options`), `documents.0008` (T4, `document_template_pending`), `documents.0009` (T4p, tables `local`), `documents.0010` (T4p, tables `own-account`) ; migrations du noyau (T0 : `events.operation_id` ; T0j : `core_pending_writes`) ; migration des réunions (T0m : `meeting_pending_publications`) ; migrations de `sync` (T1c : `sync_recovery_items`, `sync_ops.effect_absent` ; T0 : `sync_ops.designated_by` ; T3d : `sync_content_uploads`) | T0, T0j, T0m, T1c, T2, T3, T3v, T3d, T11, T4, T4p | figées une fois intégrées |
| `types.ts` | COORD | **Fait** (T6b, `d7bd07e2`) : `ReplicationDeclaration.writeForms?: Readonly<Record<string, WriteForm>>`, forme par genre d'entité, lue par `supersededEqualWrite` (`types.ts:349, 361` ; `CONTRACTS.md`, ligne du 2026-10-19) | T6b | oui |
| `core/sync/protocol.ts`, `sync-server/{authority,contents}.ts`, `sync/contents.ts`, `/v1/health` | K | Dépôt par morceaux avec reprise (`Content-Range`, état du dépôt, lecture par `Range`), place libre du point (`freeBytes`) et refus `insufficient_space` avant réception ; capacité `contents-resume-v1` ; levée de la borne de 128 Mio | T3d | oui (capacité annoncée) |
| `core/sync/protocol.ts`, `sync-server/authority.ts`, `sync/{index,service,contents}.ts`, `backup/archive.ts` | K ; COORD pour `backup/**` | État servi sans les octets des fichiers gérés désignés par une empreinte du magasin du point ; fichiers lus ensuite par `/v1/contents` (avec la reprise de T3d) ; capacité `snapshot-lean-v1` ; option de `backup.create` qui omet ces fichiers (§3.1 T3e) | T3e | oui (capacité annoncée) |
| `sync-server/server.ts` (`/v1/health`, `:436`), `modules/hosting/{service,index}.ts`, `renderer/features/hosting/HostingPage.tsx` | K (route), O (module `hosting` et écran d'administration du point) | `freeBytes` dans `/v1/health` ; alerte de place affichée à l'administrateur du point, seuil réglable (la v8 ne listait pas l'écran) | T3d | oui |
| `core/sync/protocol.ts`, `sync-server/authority.ts`, `core/contracts/api/sync.ts` | K | Présence : `POST /v1/presence`, lecture pour les documents lus par le compte ; capacité `presence-v1` ; éphémère | T11 | oui (capacité annoncée) |
| `src/core/contracts/api/sync.ts`, `renderer/features/sync/` | K | `sync.recoveryList`, `sync.recoveryOpen`, `sync.recoveryExport`, `sync.recoveryErase` (entrées du compte choisi seulement) ; écran « Travail non retenu par l'équipe » (regroupement par méthode, projet et jour) ; bilan de réalignement (`recovered`) ; valeur `realigned` de `resolution` (`sync/service.ts:4149`) ; `outcome` d'une entrée | T1c | oui |
| `src/core/contracts/api/documents.ts`, `core/access/catalog.ts` | FORMATS, K | T3d : `documents.resendOversize` ; T11 : `documents.setTeamOptions` (administration), `documents.presence`, `DocumentDetail.editingBy` ; T4p : `TemplateDetail.mode`, `mode?` des méthodes de création de modèle, `documents.markStationOnly` (interne, déclarée non captée), `documents.assignInitialTemplateModes` (locale, passage en équipe) ; T3 : `documents.writeArchived` (captée, désignée par `setArchived`) ; T13 : `documents.openCoedit` | T3, T3d, T11, T4p, T13 | oui |
| contrat de coédition (`CoeditProvider`) | COORD, famille connecteurs | Ouvrir une session de coédition pour une version, rendre le fichier enregistré, fermer ; deux adaptateurs livrés avec l'application (`onlyoffice-docs`, `collabora-wopi`), un troisième après T13m ; déclaré par le connecteur, configuré par l'administrateur (adresse du serveur sur le poste, **aucun secret** ; secret JWT au point seulement), jamais utilisé avant un essai de connexion réussi et tracé (état « conçu » repris de D-CF-11 par proposition [P], §2.14) | T13 (T13m pour Microsoft 365) | oui |
| `core/sync/protocol.ts`, `sync-server/**` (routes nouvelles) | K | Hôte de coédition au point (§3.1 T13) : session de coédition liée à une version et à un compte, jeton de session court, configuration d'éditeur signée au point (secret JWT au point seulement), lecture du fichier de base et réception du fichier enregistré (rappel d'ONLYOFFICE, téléchargé seulement depuis l'origine du serveur configuré, ou `PutFile` de WOPI), contenu reçu tenu par la session jusqu'à son enregistrement comme version ; capacité `coedit-v1` ; **relais** HTTP et WebSocket vers le serveur fourni (T13s, voie (a) ; **sans objet depuis la v18.1**, T13s retirée) | T13 | oui (capacité annoncée) |
| `modules/hosting/**`, `HostingPage.tsx`, `electron-builder.yml` | O (hébergement), COORD (installateur) | **Sans objet depuis la v18.1** (T13s retirée, Q-SD-22, REV-EQ-1 ; historique) : serveur de coédition fourni : choix ONLYOFFICE ou Collabora, installation en F2a (ou en F1, F2b après confirmation du propriétaire, cas (iv) du §4.4) selon T12b et l'avis juridique, démarrage et arrêt avec le point, version et vérification de mise à jour sur geste de l'administrateur, mentions de licence | T13s | oui |
| `src/main/coedit-window.ts` (nouveau), `src/main/main.ts` | COORD (responsable à inscrire au moment A) | Fenêtre isolée de l'éditeur : partition propre, sans Node, navigation limitée à l'origine du serveur ou du relais, certificat vérifié par l'empreinte épinglée du point (relais) ou par l'autorité reconnue (serveur existant) | T13 (fenêtre) ; T13s (vérification par empreinte) retirée en v18.1 : sans relais, la fenêtre se relie au serveur de l'organisation, certificat reconnu par le poste | non (interne à l'application) |

Implémentations liées : appel de `onOwnReturn`, de l'effet au retour (`appliedOnReturn`) et de `onApplied` par K dans
`sync/service.ts` (T0p) ; ports de chaque module en forme P (noyau pour `projects` en T0n, documents en T3, modèles en
T4) ; appel de `pointParams` par K (T0n) ; effets au retour des lignes figées (T0j, T0m-p, D-SD-16 A) ;
ports `refusedWrites` du noyau et de `projects` (T0r, T0n), de la finance (T0n), des réunions (T0m), des documents (T3) et
des modèles (T4).

### 2.13 Compatibilité [P]

- Hypothèse écrite [C] (`CONTRACTS.md` §9.2) : postes et point de même version.
- **Point ancien** : le poste lit `/v1/health`. Toute opération de documents reste « en attente : point à mettre à
  jour ». La réaffirmation au retour ne demande rien au point : il sert déjà au poste ses propres opérations
  (`authority.ts:1403`) [V].
- **Poste ancien** face à un point à jour : il n'annonce pas `documents-v1` ; le point retient ses opérations
  `documents.*` et ne lui remet aucune opération de portée `grant`, ni aucun conflit `refused-write`. Les capacités
  suivent la forme de T6, sans port : aucun écart nouveau pour elles.
- T0 : un poste d'avant T0 rejoue avec l'heure de l'opération (déjà le cas) ; seule l'écriture locale change.
- T0r : un poste d'avant T0r garde l'échec d'un rejeu reçu sur un projet clos localement (pc2) ; limite écrite.
- **Espaces d'équipe existants** (D-SD-4 C [D] : « aucun espace d'équipe n'est encore utilisé sur plusieurs postes
  réels ; aucune reprise, limite écrite ») : les documents écrits localement avant T3 restent locaux ; aucune tranche de
  reprise ; limite écrite dans le guide. Modèles déjà remis : §2.9.

### 2.14 Sécurité [P]

- Droits : refus par défaut, contrôle local puis au point (existant). Dépôt : §2.10. Lecture et retrait des modèles :
  §2.9.
- Portée : T1 et T1b (intégrés) avant tout ajout de contenus (T3, T4).
- Travail non accepté (fichiers, écritures sans fichier, valeurs refusées ou prises en acte) : dossier de récupération
  du poste (D-SD-9 A), jamais envoyé ni servi ni déposé (§2.8). Il ne garde que les champs que la liste
  `sync/recovery-fields.ts` déclare saisis par la personne **et que l'opération a réellement écrits** (entité créée, ou
  clé changée d'après `sync_ops.changes`), et les fichiers des objets que ce poste a créés ; jamais une valeur du point ni
  une valeur d'avant l'écriture (titre ou nom en place renvoyé inchangé par un écran), un champ porté (`pinnedFields`) ou
  réécrit par le point (`pointFields`), ni une valeur lue dans un document ; un essai de structure et l'essai (16b), avec
  les paramètres réels des écrans, le tiennent. Les méthodes du dossier sont `always` mais ne servent que les entrées du
  compte choisi. Chaque entrée n'est montrée qu'à
  son compte auteur ; le nom d'un projet ou d'un objet que le compte ne lit plus n'y est pas montré (R-48, SEC-B-17).
- Marques propres au poste (« vue », « avertissement confirmé ») : écrites par des méthodes `stationMethods`, jamais
  captées ni posées sur un autre poste (§2.4).
- Données envoyées au point : octets des versions et des modèles ; métadonnées (identifiants, empreinte, taille, nom,
  note, correspondances, valeurs de référence, `stateAtCreation`, `baseVersionId`). Jamais de chemin local ni de secret.
- Imports : le fichier d'origine reste sur le poste qui importe, seules les lignes importées et validées voyagent
  (D-SD-11 A [D]).
- Intégrité : empreinte au dépôt, à la réception, avant l'ouverture ; versions en lecture seule.
- Métadonnées déclarées par l'origine : un auteur qui écrit peut les forger, sans droit nouveau (limite écrite).
  L'état validé d'une publication (P-PUB) est vérifié au point contre l'état du point.
- `document_validations` n'est jamais écrite par une méthode.
- Événements des modèles : même portée que les modèles (§2.9). Lecteurs de portée exhaustifs (§2.9).
- R-ECR-7a ne saute que les contrôles de l'**état** au rejeu reçu, jamais un contrôle de droit du poste (le rejeu reçu
  est déjà couvert par `receivedReplayCovers` et la portée servie). `refusedWrites.realign` n'écrit que sur le poste,
  sans capture ni envoi ; `describe` ne rend que ce que le compte auteur lit au point (§2.10).
- **Présence** : le nom du compte qui modifie un document n'est remis qu'aux comptes qui lisent ce document (même
  décision d'accès que la lecture) ; rien n'est persisté ; un poste hors ligne ne publie ni ne reçoit.
- **Gros fichiers** : le point refuse un dépôt avant de le recevoir quand la place manque (code `insufficient_space`) ;
  les dépôts partiels sont retirés après 7 jours comme les orphelins (`authority.ts:207-210`) ; aucune lecture ni reprise
  ne sort du périmètre de la décision d'accès du contenu.
- **Coédition** : envoyer un document à un serveur de coédition (celui de l'organisation, ou Microsoft 365 après T13m ;
  v18.1 : aucun serveur fourni) est une
  décision de l'administrateur de l'équipe, jamais un défaut ; le service, ses jetons et ses limites sont affichés avec
  leur origine ; sans ce service, la présence s'applique et aucun octet ne sort. Un connecteur de coédition encore
  « conçu » (essai de connexion non fait ou non tracé) n'est **jamais** utilisé. D-CF-11 [D] vise « un connecteur apporté
  par une extension » ; les adaptateurs de coédition sont livrés avec l'application (T13) : la fiche leur **reprend**
  l'état « conçu » et la règle de l'essai **par proposition** [P], non en application de la décision.
- **Deux sens de flux** [V pour les faits, P pour la règle] : (1) **poste → serveur** : l'éditeur se charge dans la fenêtre
  de chaque participant depuis le serveur de documents et se relie lui-même au service d'édition (ONLYOFFICE : `api.js`
  et `<iframe>` servis par le serveur ; Collabora : WebSocket gardé par `coolwsd`, §1.3 octies) ; (2) **serveur →
  point** : le serveur lit la version et rend le fichier enregistré au point (rappel ou WOPI). Les deux sens passent par
  une adresse HTTPS hors de la boucle locale, comme le point lui-même (`hosting/service.ts:348-351`). **Serveur sous
  WSL 2** [V pour les faits, §1.3 octies, ajouts de la v16] : en NAT, Windows joint le serveur par `localhost`, mais le
  serveur joint le point par l'adresse de l'hôte, donc hors de la boucle locale et en HTTPS, à travers le pare-feu de
  l'interface virtuelle ; ONLYOFFICE ne télécharge une adresse privée que si elle est dans le jeton JWT : les adresses de
  lecture et de rappel sont portées par la configuration signée par le point ; T12b établit les réglages par mode.
- **Serveur fourni : voie (a), relais par le point** [P ; **sans objet depuis la v18.1**, T13s retirée ; texte gardé pour
  l'historique] : le serveur fourni n'écoute que la **boucle locale** de la
  machine du point ; le point **relaie** vers lui, sur son adresse et son certificat HTTPS déjà configurés, les requêtes
  HTTP et WebSocket des fenêtres d'éditeur ; chaque requête relayée porte le jeton de session de T13, que le point vérifie
  (document, version, compte, expiration) avant de relayer. La fenêtre d'éditeur de chaque poste vérifie le certificat du
  point par l'**empreinte épinglée** (celle du transport, `sync/service.ts:668-688`, `:334`), à appliquer à la partition
  de la fenêtre, ce que rien ne fait aujourd'hui (§1.3 octies) ; empreinte différente : chargement refusé. **Repli,
  voie (b)**, seulement si T12b établit le relais impossible : le serveur fourni écoute le réseau de l'équipe **en HTTPS
  dès qu'un second poste coédite**, avec son propre certificat, épinglé lui aussi par chaque poste ; jamais en HTTP hors de
  la boucle locale. Dans les deux voies, un poste dont la vérification échoue reste sous la présence, avec un message.
- **Serveur existant** (T13) : la fenêtre se relie directement au serveur de l'organisation, en HTTPS (même règle que
  `endpoint.ts:47`), avec son certificat reconnu par l'autorité de l'organisation.
- **Secrets** [P] : le secret JWT d'ONLYOFFICE est gardé **au point seulement** (l'intégrateur signe) ; aucun poste, aucun
  lecteur ne le détient ; la configuration d'éditeur est signée par le point pour un compte qui lit le document. Le serveur
  de coédition ne lit que la version ouverte, par un jeton de session court lié au document, à la version et au compte ;
  il n'écrit jamais dans une version existante (T13) ; une session n'est ouverte qu'à un compte qui lit le document, en
  lecture seule s'il ne peut pas enregistrer de version.
- **Rappel** [P] : le point ne télécharge le fichier rendu que depuis l'**origine** (schéma, hôte, port) du serveur
  configuré, sans suivre de redirection vers une autre origine ; toute autre adresse est refusée et tracée, sans requête
  émise (requête forgée côté serveur, SSRF) ; WOPI : filtre d'hôtes du serveur [V, note T12 l. 95].
- L'éditeur du serveur s'ouvre dans une fenêtre isolée de l'application (partition de session propre, sans accès à Node,
  navigation limitée à l'origine du serveur ou du relais) [P].

### 2.15 Limites [P]

- Pas de fusion de contenu. Modification simultanée : présence en direct par défaut, ou coédition par un connecteur
  facultatif au choix de l'administrateur (D-SD-7 [D]) ; hors ligne, pas de présence : deux versions parallèles sont
  signalées au retour.
- Espace disque doublé (magasin et `versions/`) ; le dossier de récupération s'y ajoute et n'est jamais purgé seul
  (D-SD-9 A).
- Coût de `ManagedFiles` à chaque cycle : mesure en T10 [H].
- Une opération > 4 Mio n'est jamais envoyée [V] : borne des imports, refusés avec explication et découpage proposé
  (D-SD-3 A [D]). Les versions de document ne sont pas concernées (opération de quelques Kio, le contenu passe par
  `/v1/contents`).
- Lecteur ONE absent sous Windows : aperçu et texte indisponibles sur ce poste.
- R-ECR v7, forme P : « modifié le / par » et « archivé le » suivent l'ordre du point ; ils peuvent montrer brièvement
  l'écriture précédente du poste (§2.2).
- Une écriture égale en équipe n'écrit rien à l'historique (convention de T6) ; elle change « modifié le / par ».
- T0 : toutes les écritures d'une opération captée longue portent la même heure.
- Classe α : publication et abandon d'un brouillon de modèle « en attente du point » hors ligne.
- Classe γ : après « prendre acte », la valeur du poste reste non synchronisée, dite sur le poste.
- Avant T3d : un fichier de plus de 128 Mio reste sur son poste en équipe, avec un message clair (D-SD-5 [D]).
- Présence : aucune hors ligne ; l'estimation « modifie » repose sur l'ouverture et les fichiers témoins d'éditeur [H].
- Coédition : nécessite le service choisi et le réseau ; hors de ce cadre, la présence s'applique (D-SD-7 [D]). Elle se
  fait dans l'éditeur du serveur (ONLYOFFICE ou Collabora), pas dans Word de bureau : la coédition simultanée dans Word de
  bureau suppose un document enregistré dans OneDrive ou SharePoint, **SharePoint Server sur site compris** [S, §1.3
  octies] ; Q-SD-17 (4) rapporte que le propriétaire a été informé qu'elle « passe par le nuage de Microsoft » : c'est
  une information donnée avant la décision, en partie inexacte, que la coordination lui signale (§4.3 point 20) ; un
  document ouvert avec l'éditeur du poste reste sous la présence (T11).
- **Sans objet depuis la v18.1** (T13s retirée, Q-SD-22, REV-EQ-1 ; historique) : serveur fourni (T13s) : limites de
  l'édition gratuite affichées à l'administrateur (ONLYOFFICE : « up to 20 recommended »
  [V, note T12 §3.1] ; Collabora CODE : « suitable for home use » [V], 10 documents et 20 connexions selon une bannière
  ancienne [S]) ; prérequis du poste ou du serveur du point (Windows Server ou WSL 2, mémoire) [S] ; mises à jour de
  sécurité faites par l'administrateur, jamais en silence ; la vérification d'une version plus récente n'appelle
  l'éditeur du serveur que sur un geste de l'administrateur (`electron-builder.yml:74-76`). Installateur de Project OS
  par utilisateur (`electron-builder.yml:94`) : l'installation d'un service Windows demande une élévation [H, T12b] ;
  en F1 ou avec un installateur d'ONLYOFFICE qui télécharge ses prérequis [S], l'installation exige Internet.
- Serveur fourni, voie (a) : la coédition n'est offerte qu'aux postes qui joignent le point en HTTPS et dont la fenêtre
  d'éditeur accepte son certificat ; un point sur la seule boucle locale ne sert que son propre poste.
- Dossier de récupération : jamais purgé automatiquement, il occupe de la place sur le poste ; il n'est pas servi aux
  autres postes (D-SD-9 A [D]).
- Un modèle privé en mode `local` n'existe que sur le poste de son auteur (D-SD-10 [D]) ; il n'est pas dans les
  sauvegardes d'un autre poste. L'archive de départ du passage en équipe est une sauvegarde complète du poste de l'auteur :
  elle le contient jusqu'à son retrait à l'ouverture du point (§2.9). Le mode d'un modèle ne change pas : on le copie
  dans un autre mode (§2.9).
- Un `.one` au-delà de la capacité du lecteur (16 Mio) est accepté sans texte extrait, avec la mention « texte non
  extrait : fichier trop gros pour le lecteur », retrouvé par son seul nom ; ni aperçu ni texte (D-SD-14 A [D], T2c).
- Ligne `projects` : `rev` peut reculer d'un cran sur le poste d'origine pendant qu'une écriture plus récente attend ;
  après « prendre acte », elle diffère jusqu'à la prochaine écriture reçue (§2.2). `migrate` : objets recalculés sur
  l'état local, hors de T0n (xvii-m).
- Un document peut désigner un modèle absent du poste : « modèle non disponible sur ce poste » (§2.9).
- Version de plus de 128 Mio avant T3d : sans numéro, hors de la chaîne numérotée ; la validation couvre la dernière
  version partagée (§2.4).
- Inventaire des appelants de `assertWritable` et des lectures du statut d'un projet : un essai de structure le tient
  (§2.2) ; toute exception est écrite ; un contrôle écrit sous un autre nom de variable échappe au motif.
- Lignes figées en équipe (D-SD-16 A) : entre T0n et T0j, un refus au point d'une décision de jalon, d'une clôture ou
  d'une référence laisse la ligne sur son poste (« prendre acte » seul) ; avec T0j et T0m-p, « en attente du point »
  jusqu'au retour, en ligne comme hors ligne ; pendant l'attente d'une clôture, le projet ne se modifie plus sur ce poste.
- Dossier de récupération : une modification dont `sync_ops.changes` est absent (opération qui touche plusieurs entités)
  ne garde que son libellé, sa date et son motif ; une écriture d'une copie restaurée retirée par le réalignement n'est
  rétablie qu'au renvoi accepté (§2.8).
- Dossier de récupération : une méthode classée `{ fields: [] }` (par exemple les écritures de `connectors.*` sur des
  tables répliquées avant CF8) ne garde que son libellé, sa date et son motif ; la personne sait ce qui a été fait, pas
  les valeurs ; l'écran regroupe ces entrées par méthode, projet et jour. Une méthode `stationMethods` qui écrirait une
  table répliquée n'est pas détectée par le code (§2.4).
- Avant T3e : un espace d'équipe dont l'état servi dépasse 1 Gio ne peut être ni rejoint ni réaligné [V pour la borne,
  H pour le seuil réel] (T3e).

### 2.16 Autres modules

| Module | Verdict | Comment | Dépend de |
|---|---|---|---|
| Finance, portefeuille | Synchronisés [D, D-SD-0 A, I-1 A] | T6 intégré (réplication, détection, `setCapacity` en forme L) ; `finance/service.ts:104` : R-ECR-7a (T0n) | T0n |
| Rôles de projet | Convergents (T6r) | Colonne `role_assignments` de la ligne `projects`, table en **forme P avec `rev` fixée par le point** (§2.2). T6r : JSON canonique (RV1), compte associé dans les changements (A6), R-ECR-1 et R-ECR-4 (écriture égale déclarée), **R-ECR-7a et 7b** (`assertWritable` de `phases.ts:191, 244, 324`) ; `assignRole` garde son comportement actuel (il n'écrit ni `updated_*` ni `rev`) | T0r, T0n, T0k (CH-40 « accepté » ne bloque pas, §1.4) |
| Objets du noyau (`core/items.ts`) | Convergents face à une clôture | T0r : R-ECR-7a (`assertWritable` à l'appel et au point) ; R-ECR-7b (refus pour projet clôturé présenté et arbitrable) ; port qui écrit la ligne du point entière, `rev` compris | aucune décision du propriétaire |
| Autres appelants du noyau (`core/{links,proposals,baselines,projects,phases,project-migration}.ts`) | Convergents face à une clôture | T0n : même règle que `items.ts`, essais (ix) et (x) par appelant, essai d'inventaire ; **ligne `projects`** : huit écritures, forme P, `rev` fixée par le point, contrôles de domaine joués à l'appel et au point seulement (§2.2) ; **A5** (T0n) : `baselines.capture` calcule l'instantané sur l'état du poste qui rejoue (`baselines.ts:75-79`) → instantané calculé à l'origine et porté (`session.pinParams`, champ `snapshot` dans `pinnedFields`), opération bornée à 4 Mio (au-delà : « locale / trop gros », comportement existant, **versée au dossier au réalignement**, §2.8). Résultat attendu fixé : même référence partout (essai A5). **Numéro et lignes figées** (T0j, D-SD-16 A) : numéro donné par le point (`pointFields`) et jamais recalculé à la réception ; décision, clôture et référence écrites au retour (essais A5b, pc3-close) | T0, T0k, T0p, T0r, T6b (intégrée) ; T0j : D-SD-16 A prise |
| Réunions (`meetings/service.ts`) | Convergentes face à une clôture, et pour A2 et A3 | T0m : `assertWritable` de `:253, 511, 1111, 1132` rejoué à la réception → même règle ; **A2 et A3** (`meetings.updateAgendaPoint`, `meetings.updateNotes`) : les événements portent leurs `changes` par clé et notifient le point d'ordre du jour (ou la réunion) comme entité, pour que la détection de T6 les voie ; `it.fails` passés à `it` ; **publication d'un compte rendu** (`publishMinutes`, `meetings/service.ts:1340-1362`) : ligne figée, version et sections lues sur le poste [V, sonde du relecteur de la v11] → R-ECR-5 selon D-SD-16 A (§2.2 ; T0m-p : version donnée par le point, sections portées ; la sonde du relecteur montre aujourd'hui un refus au point et deux `receivedFailed`). **Hors de cette fiche** : `meeting_minutes_drafts` (`meetings/service.ts:1200, 1302`, `rev + 1` contraire à R-ECR-2 ; la même sonde montre un CONFLICT du brouillon avant la publication [V du relecteur] ; [O] pour C) | T0r, T0n ; moment A (CH-49 suspendu) ; D-SD-16 A prise |
| Imports | Synchronisés [D, D-SD-0 A] ; **non répliqués aujourd'hui** (aucune `replication`, `imports/index.ts:34`) | `imports.preview` et `execute` locales ; `imports.apply` désignée ; `revert` capté sous R-ECR v7 ; `assertWritable` de `imports/service.ts:592, 1061` sous R-ECR-7a ; fichier d'origine : reste sur le poste (D-SD-11 A) ; au-delà de 4 Mio : refus expliqué (D-SD-3 A) | D-SD-0, T3, T0n |
| Packs | Synchronisés [D, D-SD-0 A] | `packs.record` captée (≤ 1 Mio) ; même clé et même version des deux côtés → refus présenté | T0r |
| Interface | À synchroniser | ADR-U1 §4. Préférences : R-ECR-6. `ui_team_templates` : R-ECR-2 (pas de `rev + 1`). À faire confirmer par K et U [C] | aucune décision du propriétaire (R-51 [D]) |
| Connecteurs (D-CF-5, D-CF-6, D-CF-12) | Configuration et secrets propres au poste (déjà déclarés) ; **écritures** d'un connecteur dans les données répliquées | Aujourd'hui `connectors.*` est **déclaré non capté** (`connectors/index.ts:33-37`) : les quatre `assertWritable` de `connectors/` ne sont pas rejoués, et `connector_mail_accounts` (table de projet répliquée) n'est écrite que sur le poste. Avec D-CF-6 B (« avant la sortie, les écritures des connecteurs sont répliquées par le point comme les autres données »), ces écritures passent par des méthodes captées et sont sous R-ECR v7 : CF8 applique R-ECR-7a/7b avant de retirer `connectors.*` de `uncapturedMethods` ; l'inventaire de T0n le garde (statut `pending-capture`, §2.2). Ce que chaque connecteur écrit est conçu par la fiche `connecteurs`, pas ici. Dossier de récupération : T1c classe chaque méthode `connectors.*` selon les tables qu'elle écrit (`'no-replicated-effect'` pour les seules tables propres au poste du module, `{ fields: [] }` pour une écriture d'une table répliquée : libellé, date, motif) ; l'écran regroupe ces entrées par méthode, projet et jour ; M relit le classement et CF8 le reprend quand ces écritures deviennent captées | fiche `connecteurs` (M) |
| Assistants (D4, D5, D-AP-1, D-AP-2) | Réponses propres au poste | **D-AP-1, D-AP-2 C** [D, 19 octobre] : les réponses et brouillons d'un projet qui quitte le poste « restent sur le poste, masqués et effaçables par leur auteur, et redeviennent lisibles (et publiables) si le projet revient » : ils ne sont donc **pas** versés au dossier de récupération ; l'étape 6 du réalignement, qui retire aujourd'hui les lignes propres au poste d'un projet perdu (`realign.ts:951-977`), doit les garder ; la fiche `assistants` v8 le fait elle-même (colonne `scope_project_id` sans clé étrangère, que l'étape 6 ne vise pas) et n'emploie jamais `recoverableStation` (sa demande O-4 (e)) ; le mode `keep` que la v12 proposait dans T1d est retiré [P, v16]. D4 A : les réponses restent sur le poste, visibles et effaçables par leur seul auteur, dans les sauvegardes. D5 (a) : propositions en brouillon puis « Publier dans l'équipe » (méthode captée dédiée, fiche `assistants`). **D5 (b)** : « copies jamais envoyées » vise l'**envoi à l'IA** des copies partielles reçues (`DECISIONS_A_PRENDRE.md:583-588`, option B : « copies envoyables, marquées « copie », avec un nouvel accord »), pas la synchronisation : **cette fiche n'en tire aucune règle** (la v8 en faisait une garde de T5, retirée) | fiche `assistants` |
| `ui_station_preferences`, `ui_meta` | Propres au poste | Déjà déclarés | — |

### 2.17 Critères d'acceptation de T6 (seul responsable de la détection)

**Modèle intégré** [V, tête `4a291a08`, T6 quatrième tour, `5b755ca9`, et T6b, `d7bd07e2`] : détection générique dans la transaction du rejeu
au point (`entityWriteConflict`, `ConcurrencyIndex`) ; opérations d'autres nœuds seulement ; règle pure
`analyzeEntityWrite` ; règle 2 limitée au contexte ; `noteUnrecordedWrite`, `rememberEntityKeys`,
`supersededEqualWrite` **à l'entité** (`authority.ts:951-963`) ; contexte figé (`pinnedParams`, `:984`) ; « saisir »,
« prendre acte », « renvoyer ma saisie ». La fiche ne reconçoit pas T6 ; elle écrit les propriétés dont elle dépend.
Les décisions I-1 (garder T6), I-4 (limite acceptée) et I-5 (refus silencieux d'une saisie égale concurrente) sont
prises [D].

**Critères** (à recopier par la coordination dans la fiche du chantier, P-9) :

| N° | Critère | Preuve attendue | Lecture du 2026-10-17 (nuit), v7 ; état à la v8 : note sous le tableau |
|---|---|---|---|
| CA-1 | Tous les `it()` des fichiers du chantier verts et stables sur l'assemblage (T1 intégrée + T6) | Cinq exécutions de suite sans échec | tour 3 : `37 passed | 5 expected fail` dans ses deux fichiers ; 42 avec les sondes ABA [V, v6] |
| CA-2 | Écriture plus récente du même poste retenue pendant le retour de la précédente : ni retour en arrière, ni conflit avec soi-même | Essai P1 ; rouge sans la garde « autres nœuds » | tour 3 : sonde « retenue » verte [V] |
| CA-3 | `CONTRACTS.md` §9 écrit R-ECR v7 comme contrat des modules (classes de colonnes, formes A, P et L, convention de l'écriture égale, contrôles de changement, R-ECR-7) ; corrige « mêmes valeurs partout » ; écrit les limites (événement sans `changes`, point ancien, poste sans port) | Relecture de §9 | limite générale écrite dans `analyzeEntityWrite` [V] ; §9 à faire |
| CA-4 | Aucune régression des conflits d'objets | Suites `sync-conflicts*`, `sync-*`, `capture-*` vertes | à relancer sur le tour intégré |
| CA-5 | Parcours à l'écran : conflit présenté, « saisir », « prendre acte », « renvoyer » | e2e `sync-capacites.spec.ts` | journal du tour 3 (`sfp-t3r/e2e-final2.log` : 10 passed), non relancé ici |
| CA-6 | Une seule ligne au registre pour cette fonction | Ligne `sync-finance-portefeuille` | tenu [V] |
| **CA-7** (sous condition) | **Forme L, telle que T6 l'intègre**, pour les capacités : même valeur et ABA, finance et portefeuille, dans les deux ordres d'heure : aucun conflit, trois espaces identiques, heure et auteur compris. §9 écrit : forme L réservée à une ligne dont chaque écriture affecte toutes ses clés de valeur ; jamais deux formes sur une table (preuve v6 : `LATEST_KEPT`). Historique à valeur égale : limite écrite ou événement « valeur confirmée » [O] | C10 ×2, C17, C20, sondes ABA ×4 et « retenue » | tour 3 : verts [V] ; tour 4 : non relancé |
| CA-8 | **C11, R6** : ressaisie de la même valeur après « prendre acte », droit rendu : envoyée, trois espaces identiques | C11b en `it` | tour 3 : vert [V] |
| CA-9 | **RV1** : clés différentes sur la même ligne (`phases.assignRole`) | `it.fails` avec limite écrite au §9 ; correctif confié à T6r | tour 3 : `it.fails` ; H2 rouge [V] |
| CA-10 | Heure lue deux fois : limite écrite au §9, renvoi à T0 | §9 ; essai H4 en T0 | tour 3 : 27 sur 60 [V] |
| CA-11 | Audits ouverts (A2, A3 réunions ; A5 références ; A6 compte d'un rôle) : chacun vert, ou `it.fails` avec limite écrite et responsable nommé | §9 et rapport | cinq `it.fails` (`sync-capacites-equipe.test.ts:934, 956, 994, 1005, 1016`) ; **attribués** : A2 et A3 → T0m ; A5 → T0n (résultat attendu fixé : même référence partout) ; A6 et RV1 → T6r |
| ~~CA-12~~ | **Retiré** (v6) : le port au retour n'est pas demandé à T6. K le construit en **T0p** (la v9 le plaçait en T3) | — | — |
| CA-13 | Défauts de la relecture du second tour (S4, S7, S10, MX13, écrans de charge) traités | Relecture du troisième tour | sondes de relecture présentes (`review14-sfp-t3/`), verdict non trouvé [O] |
| **CA-14** | **`supersededEqualWrite` compatible avec la forme P** : il ne refuse une écriture égale que si l'une de **ses clés** a reçu une autre valeur d'un autre nœud depuis la base (règle du tour 3), **ou** il ignore les écritures d'un genre déclaré en forme P (`writeForms`, T6b). §9 l'écrit | (h1) et (assoc-2) rejoués sur la version intégrée de T6, avec la mutation de la fiche ou avec T4 : verts | **tenu pour le mécanisme** (v12) : T6b intégrée (`d7bd07e2`) ignore les genres déclarés `'P'` dans `writeForms` (`authority.ts:954-955`), essais `sync-forme-p-egale.test.ts` (1), (2), (2b) ; aucun genre réel n'est encore déclaré ; (h1) et (assoc-2) complets restent des essais de T4 (port au retour des modèles) |

**Note de la v8.** T6 est **intégré** (`5b755ca9`, décision I-1 A) ; le message du commit dit « relecture adversariale
(approuvé au quatrième tour) » et cite les essais rouges puis verts. CA-1 à CA-8, CA-10 et CA-13 ne sont pas rejoués
ici [H]. CA-9 (RV1) et la part rôles de CA-11 (A6) restent des `it.fails` : ils passent à T6r (avec T0n, T0r) ; A2 et A3 passent à T0m, A5 à T0n (la v8 les disait « repris par T6r, T0m » : aucune tranche ne les prenait).
**Note de la v12.** CA-14 a été confié à T6b, intégrée le 2026-10-19 (`d7bd07e2`) avec une forme **par genre
d'entité** (`writeForms`), et non par table ni par module : la saisie égale de la forme L garde le refus sans conflit
(I-5 A) ; un genre déclaré `'P'` ne le subit pas. Il ne reste à T4 que la preuve complète (h1) et (assoc-2), avec le
port au retour des modèles.

---

## 3. Découpage en tranches

« Terminé » garde le sens de `DELIVERY_PLAN.md` : parcours réel sur l'assemblage, persistance après réouverture,
erreurs principales traitées, `npm run verify`, `npm run lint:overlaps`, `migrations-frozen`, revue indépendante,
statut « intégré ». « Vérifié » seulement après la recette Windows et deux PC réels (CH-V, 12B).

Responsables (rôles de conception ; depuis la reprise du 2026-10-14, la coordination construit tout, §1.4) : K pour
`sync/**`, `sync-server/**`, `core/sync/**`, `core/access/catalog.ts`, `access/service.ts` ; FORMATS pour `documents/**` ;
DATA pour `imports/**` ; G pour `packs/**` ; U pour `ui/**` ; COORD pour le noyau (`core/items.ts`, `core/phases.ts`,
`core/baselines.ts`, `core/history.ts`, `workspace/session.ts` : responsables historiques R par CH-40 et DATA par
`TECH.integrite-audit`, cités, suspendus) ; COORD ou K pour `renderer/features/team-setup/PromoteWizard.tsx` (écran du
passage en équipe, à inscrire au moment A) ; responsable à inscrire au moment A pour `core/links.ts`, `core/proposals.ts`
(§1.4) ; K (CH-49) pour `meetings/**` ; M pour `connectors/**` et `providers/**` ; O pour `hosting/**` ; COORD pour
`types.ts`, `call-context.ts`, `dispatcher.ts`, `core/migrations.ts`, `core/index.ts`, `CONTRACTS.md`, `STATUS.md`,
registre ; Q et S pour T10. Un seul chantier par fichier à la fois.

**Aucune décision du propriétaire ne reste ouverte** pour les tranches de cette fiche : D-SD-14, D-SD-15 et D-SD-16 sont
tranchées le 19 octobre 2026 (A, B, A ; §4.2) ; Q-SD-17, Q-RO-IA et Q-DES-W le 19 au soir (§4.2 bis) ; Q-SD-18 à
Q-SD-23 le 20 octobre (§4.2 ter) ; la revue complète du 20 octobre (§4.2 quater). **v18.1** : aucun serveur de
coédition n'est fourni (Q-SD-22, REV-EQ-1) : T13s est retirée ; **l'avis juridique** ne porte plus que sur le lien entre
le connecteur et un serveur AGPL (note T12 §5) : c'est une **condition humaine** de T13 (T13m n'en dépend que par T13),
non une décision ouverte. Autres conditions humaines : la validation des chiffrages de `sd-SRV-VERIF` et
`sd-ECRIT-COPIE` par le propriétaire (plan de reprise, (e) 4) ; le matériel de l'essai à deux vrais PC (REV-EQ-5 (b)).
Les points [O] restants sont techniques, de coordination ou d'environnement (§4.3). La v11 bloquait T2c, T4, T4p, T0j et
T0m-p sur trois questions, tranchées depuis.

### 3.1 Tranches

**Intégrées** : **T1** (`778db792`), **T1b** (`90850a5c`, corrigée par T1c), **T6** (`5b755ca9`, I-1 A), **T6b**
(`d7bd07e2`, 2026-10-19), **T2b** (`27160be4`, 2026-10-19), **T12** (`f0a70fff`, 2026-10-19, documentaire), CS-1
(`41a6bc9a`), `fuites-preparation-divergences` (`f12c67eb`), `fuites-historique-listes` (`e7c7ed4d`). Leur contenu reste
décrit plus bas (T6b, T2b, T12) pour les tranches qui en dépendent. **Intégrées le 2026-10-20** (troisième vague,
registre l. 513-521 et 539-541) : **T3a** (`7129ee55`) et **T2c** (`dd69c3ab`) ; leur description ci-dessous est celle de
la v13 approuvée, complétée par la v17 avec le texte proposé par leurs constructeurs (notes du 2026-10-20) ; leurs
finitions restantes forment **T3a-f** (après T3a). **Livrées par la session SD** (v18, §3.5) : **T12b** (`bffbfa6`,
fusionnée dans la branche d'intégration par `128724b4`) et **T3a-f** (`3fc1dfe`, `c76c0dd`, en attente d'intégration).
**v18.1** : T12b et T3a-f sont **intégrées** (`128724b4`, `fdb6bc69` ; registre « prévu » pour T3a-f, §3.5 demande 12) ;
T1c est en construction ; **T13s est retirée** ; **`sd-FUITE-PC`** et les **tranches à chiffrer** de la revue du
2026-10-20 sont nouvelles (après T3a-f).

**T1c — Dossier de récupération** (nouvelle ; K ; D-SD-9 A ; **en construction** depuis le 2026-10-20, reprise le
2026-10-23 depuis `2bed432` dans un arbre isolé ; **condition unique de livraison** (v18.1, mineur 2 de la relecture de
la v18, O-20) : relecture hostile approuvée **et** `sd-T3a-f` marquée « intégré » au registre avec son empreinte ; §3.3)
- Contenu (§2.8) :
  - table `sync_recovery_items` et dossier `files/recovery/` (§2.3), **déclarés dans `stationTables` et `stationFileDirs`
    du module `sync`** (`sync/index.ts:849-871`), reportés entiers au réalignement avec les tables `sync_*` (hors étape 6) ;
    colonne `origin_project_id` (jamais `project_id`) ; colonne `account_id` ; clé unique (`origin_operation_id`, `kind`,
    `item_key`) ; effacement qui laisse une ligne vide (`erased_at`) ; colonnes `outcome`, `outcome_at` ;
  - sortes produites par T1c : `contents`, `operation`, `refused-value` (au réalignement) ; T0r produit `refused-value` pour
    β et γ, T1d `station-row`, T2 `working-copy`, T3c `document` ;
  - `planContents` verse au dossier le contenu d'une écriture non acceptée sortie de portée au lieu de le compter retiré ;
  - **liste des champs saisis** `sync/recovery-fields.ts` et son essai de structure (§2.8) : classement initial de toutes
    les méthodes concernées des modules existants, **modules sans `replication` compris** (`documents.importFile` :
    `create`, `title`), chacune de sorte `create` ou `update` (ou `{ fields: [] }`, `'no-replicated-effect'`) ; liste
    blanche ; clé de changement par champ, **paramétrée au besoin** (`phases.assignRole` : `person` → `roles.{roleKey}`) ;
    normalisation déclarée (`trim`, `trim-empty-null`) ; **un champ n'est versé que si l'opération l'a réellement écrit**
    (entité créée, ou clé de `sync_ops.changes` avec `normalize(before)` ≠ `after` ; `before` jamais versé) ; une opération désignée prend les
    champs de sa méthode désignante (à partir de T0, qui ajoute `sync_ops.designated_by`) ; `connectors.*` classé méthode
    par méthode selon ses tables ;
  - **travail sans fichier et écritures locales** : pour chaque écriture de ce poste dont l'effet n'est ni accepté ni
    réappliqué après le report (`refused` ; `local` sauf `in-point-state` ; `interrupted` avec `transactions > 0` ; projet
    perdu **ou gardé**), une entrée `operation` lisible : libellé de la méthode, genre et identifiant de l'entité, date,
    motif, **seuls les champs déclarés saisis et réellement écrits**, identifiants des objets créés et leurs fichiers sous
    `objectFileDirs` absents de la copie préparée ; versée **avant** l'échange, à partir de la copie d'origine encore
    entière ;
  - **écritures renvoyables d'un projet gardé** (`old-node`, `not-registered`) : **jamais rejouées au réalignement** ;
    marque `sync_ops.effect_absent` (migration de `sync`) et entrée `operation` qui le dit ; au renvoi explicite : effet
    appliqué au tirage seulement si le point sert l'opération (`applied`, ou `duplicate` d'origine `applied` dont le
    `seq` dépasse le dernier tiré), marque levée sans rien appliquer sur un `duplicate` déjà dans l'état servi ou sur un
    refus ; **rejeu raté au tirage : marque gardée, échec consigné (`sync_received` à `failed`, motif) et compté « reçue
    non appliquée », entrée annotée `replay-failed`** ; entrée annotée (`outcome`), jamais retirée ;
  - **valeurs gardées** : pour chaque `sync_conflicts` ouvert, ou résolu par « prendre acte », d'un projet gardé dont la
    valeur du poste diffère de l'état servi, une entrée `refused-value` (champs `mine` seulement) ; le conflit reporté est
    marqué résolu `realigned` (valeur nouvelle de `resolution`, type à `sync/service.ts:4149`) avec l'identifiant de
    l'entrée ;
  - écriture du dossier **avant** l'échange des copies, réalignement arrêté si elle échoue ; méthodes
    `sync.recoveryList`, `sync.recoveryOpen`, `sync.recoveryExport`, `sync.recoveryErase`, **déclarées `always` dans
    `core/access/catalog.ts`** (motif écrit ; plafond de `tests/unit/access.test.ts:108` relevé de 61 à 65), qui ne servent
    que les entrées du compte choisi ; écran « Travail non retenu par l'équipe », entrées regroupées par méthode, projet
    et jour ; bilan « N élément(s) … gardé(s) dans le dossier de récupération » ; nom du projet et titre de l'objet en
    place lus à l'affichage, seulement si le compte les lit encore.
  - T1c **ne touche pas `types.ts`** : la liste des champs saisis est un fichier de K ; la déclaration
    `recoverableStation` est la tranche T1d ; `pinnedFields` (T0) et `pointFields` (T0n) sont ajoutés à l'essai de
    structure par ces tranches.
- Fichiers : K : `src/backend/modules/sync/{realign,station,index,recovery,recovery-fields,service}.ts` (`recovery.ts` et
  `recovery-fields.ts` nouveaux ; `service.ts` pour le type de `resolution`, la lecture des résultats d'envoi d'une
  écriture marquée et le tirage ; `index.ts` pour la migration de `sync` : `sync_recovery_items`,
  `sync_ops.effect_absent`), `src/core/contracts/api/sync.ts`, `src/core/access/catalog.ts` (quatre précisions `always`),
  `tests/unit/access.test.ts` (plafond), `src/renderer/features/sync/{RecoveryFolder,SyncPage}.tsx` (`RecoveryFolder.tsx`
  nouveau) ; essais nouveaux `tests/integration/sync-dossier-recuperation*.test.ts`,
  `tests/integration/recovery-fields-inventory.test.ts`, `tests/unit/recovery-fields-ecrans.test.ts` ; à l'intégration,
  l'entrée de la nouvelle migration de `sync` (après `sync.0015_received_account`, `sync/index.ts:290`) dans la liste
  `INTEGRATED` de `tests/unit/migrations-frozen.test.ts` (l. 126 ; règle 11 des chantiers, en tête du fichier).
- Essais : (1) pièce jointe en attente d'un projet perdu : contenu dans le dossier, plus de `contentsUnsentDropped` (le
  contenu est compté retiré à la tête [V, lecture de `realign.ts:631`]) ; (2) écriture du dossier impossible (disque
  plein, droit) : réalignement arrêté, copie d'origine entière ; (3) exporter : octets égaux, empreinte égale ; JSON lisible
  pour une écriture ; (4) effacer : octets et `payload` retirés, ligne vide gardée ; seule action qui retire ; (5) sortie
  d'équipe puis restauration comme copie : dossier présent ; (6) un compte qui ne lit plus le projet ne voit ni son nom ni
  le titre en place de l'objet ; (7) un autre poste ne peut ni lire (`404`) ni recevoir le contenu ; (8) poste hors ligne :
  rien n'est retiré ni versé avant la reconnexion ; (9) sauvegarde et restauration sur place : dossier rendu ; (10) mode
  individuel inchangé ; (11) **passage en équipe et `sync.join`** : l'état initial du point et l'espace rejoint ne
  contiennent ni `sync_recovery_items` ni `files/recovery/` (rouge si la table n'est pas déclarée propre au poste) ;
  (12) bilan juste ; **(13) travail sans fichier d'un projet perdu (objet créé, réunion, capacité, rôle) : une entrée
  `operation` par écriture, lisible, avec les valeurs saisies (rôle : la personne saisie, lue à la clé
  `roles.<roleKey>` ; rouge si la clé n'est pas paramétrée) ; rouge à la tête** ; **(14) conflit `same-field` ouvert
  d'un projet gardé, puis réalignement : la valeur du poste est dans le dossier, la valeur du point est rétablie, le
  conflit est marqué `realigned`, trois espaces identiques ; rouge à la tête** ; **(15) idem après « prendre acte »** ;
  **(16) aucune valeur du point (`theirs`) dans le dossier ; une écriture refusée sans conflit (module avant T0r) a son
  entrée `operation`** ; **(16b) paramètres réels des écrans** (majeur 1 de la relecture de la v11) : sur un projet ensuite
  perdu, (i) `items.update` avec les paramètres exacts d'`ItemEditor.tsx:174` (`id`, `rev`, `title` = titre en place,
  `fields` = un seul champ changé) : l'entrée contient ce champ, **ni le titre ni aucun autre champ**, dans la table comme
  dans l'export ; (ii) `projects.update` avec les paramètres exacts de `ProjectSheet.tsx:47` (`name`, `code`,
  `description` en place, `fields` = un champ changé) : l'entrée ne contient **ni le nom, ni le code, ni la description**,
  seulement le champ changé ; (iii) renommage d'un objet (`title` changé) : le nouveau titre saisi est dans l'entrée,
  l'ancien n'y est nulle part ; rouge si la règle s'appuie sur la seule présence d'un chemin dans les paramètres ;
  (iv) **normalisation** (relevé de la relecture de la v12) : le titre de l'objet et le nom du projet sont stockés au point
  sans `trim` (« Titre », « Projet » entourés d'espaces, écrits comme par un import ou un connecteur) ; `items.update` et
  `projects.update` avec les paramètres exacts des deux écrans et un seul champ changé : l'entrée ne contient ni le
  titre ni le nom ; rouge si la règle compare `before` brut à `after` ;
  **(16b-src) essai de garde** (`tests/unit/recovery-fields-ecrans.test.ts`) : il relit la source de ces deux écrans et
  vérifie que les clés passées à `items.update` et à `projects.update` sont celles que (16b) rejoue ; rouge si un écran
  ajoute une clé, tant que (16b) ne la couvre pas ; **(16c) liste blanche** : une écriture dont les paramètres portent des
  champs non déclarés (`rev`, identifiants de cibles, champ témoin `readValue` d'un module d'essai) : aucun n'est dans
  l'entrée ni dans l'export ; une clé calculée par formule n'y est jamais ; rouge si K copie les paramètres entiers ;
  **(16d) écriture `local / too-large`, `local / multi-transaction` (module témoin) et `interrupted` après une
  transaction, d'un projet **gardé**, puis réalignement : une entrée `operation` chacune ; `interrupted` sans
  transaction : aucune entrée ; rouge à la tête** ; **(16e) document importé sur un espace d'équipe avant T3
  (`documents.importFile`, raison `local-path` : `sourcePath`, `api/dispatcher.ts:70`), projet gardé, puis réalignement :
  entrée avec le titre saisi et le fichier de l'objet copié sous
  `files/recovery/` ; rouge à la tête (registre l. 426-427 : « pertes au réalignement d'un document ou d'un import fait
  sur ce poste »)** ; **(16f) restauration comme copie, le dossier d'origine n'a pas synchronisé l'écriture** : après
  réalignement, l'écriture n'est pas rejouée (aucun rejeu `source: 'received'` pendant le réalignement), son effet est
  absent, `effect_absent` vrai, entrée versée ; inscription, renvoi explicite : réponse `applied`, effet appliqué au
  tirage, entrée annotée `retained`, trois espaces identiques ; **(16g) restauration comme copie, le dossier d'origine a
  déjà synchronisé l'écriture, puis l'équipe a écrit une valeur plus récente sur la même clé** (majeur 2 de la relecture
  de la v11) : après réalignement, la valeur de l'équipe est sur la copie (rouge si la copie rejoue l'écriture et écrase la
  valeur plus récente) ; une écriture de même genre avec `requireRev` ne produit aucun CONFLICT sur la copie ; renvoi
  explicite : réponse `duplicate` d'origine `applied`, rien n'est appliqué, marque levée, entrée annotée
  `retained-elsewhere` (et non « travail non retenu » seul) ; trois espaces identiques ; **(16h) même cas, mais le dossier
  d'origine envoie l'écriture après l'état servi de la copie** : au tirage suivant, l'opération (d'un autre nœud, même
  identifiant) est rejouée sur la copie malgré sa ligne au journal ; marque levée ; trois espaces identiques ; rouge si le
  tirage la saute comme « connue » ; **(16i) échec du rejeu au tirage** (relevé de la relecture de la v12) : même cas que
  (16f), mais un module témoin fait échouer le rejeu de l'opération servie : la marque `effect_absent` reste, la ligne
  `sync_received` de l'opération porte `failed` et le motif, le bilan compte une « reçue(s) non appliquée(s) ici »,
  l'entrée est annotée `replay-failed` ; rouge si l'échec est compté « reçue » (`row || r.ok`, `sync/service.ts:2983`) ;
  **(17) deux réalignements de suite : une seule entrée par écriture ; après
  effacement, aucune entrée n'est versée de nouveau** ; **(18) deux comptes sur le même poste : chacun ne voit, n'exporte
  et n'efface que ses entrées ; l'entrée d'un autre compte rend `NOT_FOUND`** ; **(18b) droits** (mineur 5) : un compte en
  lecture seule, puis un compte dont le droit d'écriture sur le projet a été retiré, listent, ouvrent, exportent et
  effacent leurs entrées ; rouge si une méthode du dossier prend la règle par défaut (`catalog.ts:638-640`) ;
  **(19) ligne d'entrée d'un projet perdu reportée au réalignement suivant (rouge si la colonne s'appelait
  `project_id`)** ; **(20) essai de structure de la liste des champs : vert le premier jour ; rouge si une méthode
  capturable d'un module avec `replication`, ou une méthode d'écriture d'un module sans `replication` (au moins
  `documents.importFile`), n'est pas classée, si un champ déclaré n'est pas dans le schéma de ses paramètres, si une clé
  paramétrée nomme un paramètre absent, ou si une entrée `update` n'a pas de clé de changement** ; **(21) écran : douze entrées `operation` d'une
  même méthode de connecteur, d'un même projet et d'un même jour sont présentées sur une ligne dépliable ; effacer le
  groupe retire les douze ; l'export les garde une à une**.
- Terminé quand : (1) à (21) verts sur l'assemblage, (16i) compris ; suites `sync-realign*`, `sync-etat-reduit*`,
  `sync-replication*`, `backup*`, `access*` vertes ; essais de réalignement de `cf-E1b` rejoués si elle est intégrée avant
  (registre).
- Dépend de : T1b intégrée. Aucune décision du propriétaire (D-SD-9 A). **Après T3a sur `sync/service.ts`** (fichier
  commun : T3a y ajoute le champ du cycle et une ligne du bilan ; §3.3). Fichiers : CH-80 (`sync/**`) et CH-87
  (`catalog.ts`) ne bloquent pas (§1.4) ; moment A avant lancement. `catalog.ts` est aussi visé par `ap-T0` (trois lignes
  du bloc `providers`) et par ACC-1b d'`uc08-visibilite` (en file derrière T1c et `ap-T0`) : un chantier à la fois sur ce
  fichier ; le registre écrit déjà « `ap-T0` … jamais en même temps que `sd-T1c` » ; ordre recommandé au §3.3.
  **v17** : T3a et `ap-T0` sont intégrées (`7129ee55`, `2f9d3406`) ; l'ordre de passage du registre (l. 552) met
  désormais `ap-T17` avant T1c sur `catalog.ts` et `access.test.ts` : T1c commence après l'intégration d'`ap-T17` ; sur
  `sync/service.ts`, T1c vient après T3a-f si celle-ci est lancée la première (§3.2, §3.3). Les numéros de ligne de
  `sync/service.ts` et de `catalog.ts` cités ci-dessus datent d'avant ces intégrations : T1c les relit (P-8).
  **v18** : T3a-f est construite et livrée (`3fc1dfe`, `c76c0dd`) : T1c vient après elle sur `sync/service.ts` et part
  d'une tête qui la contient ; `ap-T17` est fusionnée dans la branche d'intégration (`80250b0`, par `bdf9589`) [V,
  §1.3 decies] ; la ligne 552 du registre, qui la place avant T1c, reste à mettre à jour par la coordination.
  **v18.1** (mineur 2 de la relecture de la v18 ; REV-EQ-5 (e)) :
  - **condition unique** (O-20, registre à `976bcdce`, l. 562-570) : sur `catalog.ts` et `access.test.ts`, `ap-T17` est
    **intégrée** (`bdf95890`, l. 574) et T1c est la suivante ; sur `sync/service.ts` (fichier hors de la table, ordre
    interne à la fiche, §3.2), la même règle est appliquée : T1c est **livrée** (moment C) seulement quand sa relecture
    hostile est approuvée **et** que `sd-T3a-f` est marquée « intégré » au registre avec son empreinte. Fait [V] :
    `sd-T3a-f` est fusionnée par `fdb6bc69` ; la ligne `UC42.depot-bilan-finitions` dit encore « prévu » (l. 323) :
    demande 12 du §3.5. La construction, partie d'une tête qui contient T3a-f, n'attend rien. La v18 donnait deux
    conditions (« après l'intégration de T3a-f » et « part d'une tête qui la contient ») : celle-ci les remplace ;
  - **titres des commits** : chaque commit de la tranche porte `sd-T1c` dans son titre (O-20, registre l. 567-568) ; les
    commits PAUSE (`b7298bd`, `2bed432`) ne sont pas livrés tels quels ;
  - **état** : contrat `5c63a0f` (quatre méthodes `always`, sur la branche SD seulement) et travail interrompu (`b7298bd`,
    `2bed432`, PAUSE) ; aucun rapport de l'agent interrompu ; la construction reprise fait l'inventaire de ce qui est fait
    contre cette spécification, rejoue (1) à (21) avec leurs mutations, les essais de réalignement de `cf-E1b` et la
    suite complète, et retire `pause-2026-10-20/sd-T1c/scratch/` une fois inutile ; estimation inchangée (7 à 9 cycles
    [H], §6), faute de rapport ;
  - **refus du serveur et dossier de récupération** — REV-EQ-5 (e), acté par le propriétaire : « Ce que Carla modifie sur
    son PC et que le serveur refuse ensuite (droit retiré, action supprimée entre-temps) va dans son dossier de
    récupération, avec le motif ; rien n'est appliqué sans le serveur, rien n'est perdu. »
    (`docs/revue/equipe-2026-10-20.md:316-317`). Couverture [P, lecture de la conception] :
    - **T1c le couvre au réalignement** : un droit retiré qui fait perdre le projet, ou toute écriture `refused` d'un
      projet gardé, devient une entrée `operation` (motif : la raison du journal) ou `refused-value` (valeur gardée d'un
      conflit), essais (13) à (16) ; le dossier lui-même (table, fichiers, écran, quatre méthodes `always`, export,
      effacement) est T1c ;
    - **T0r le couvre hors réalignement** : une écriture refusée par le point (droit retiré, objet supprimé entre-temps)
      est un conflit `refused-write` ; la saisie est versée au dossier avant d'être recouverte (classe β) ou avant
      « garder celle du point » (classe γ), essais (pc6), (pc7) ;
    - **à ajouter** : (1) une écriture faite **depuis une copie partielle** n'existe pas aujourd'hui (copie en lecture
      seule, R-48 Q-10 (ii)) : `sd-ECRIT-COPIE` (à chiffrer) verse chacun de ses refus au dossier par le même mécanisme
      (`recover` de T0r), avec le motif du point ; (2) un essai de bout en bout, dans `sd-ECRIT-COPIE` : Carla modifie
      hors ligne, son droit est retiré, elle se reconnecte : entrée au dossier avec le motif « droit retiré », rien
      d'appliqué au point, rien de perdu ; (3) « rien n'est appliqué sans le serveur » : lecture [C] : rien n'est appliqué
      **au point, donc à l'équipe,** sans son acceptation ; sur le poste, une écriture refusée reste visible jusqu'à
      l'arbitrage (R-ECR-7b) et gardée au dossier (T0r, D-SD-9 A) ; à confirmer au chiffrage de `sd-ECRIT-COPIE` (§4.3
      point 31) ;
  - **essai à deux vrais PC** : reporté jusqu'au matériel (REV-EQ-5 (b)) ; UC-42 n'est pas « vérifié » (B3 maintenu) ;
    T1c se vérifie, comme les tranches précédentes, sur des PC simulés et, à la recette, sur Windows loué.

**T1d — Tables propres au poste versées au dossier, ou gardées** (nouvelle ; COORD pour le contrat, K ; D-SD-9 A ;
D-AP-1, D-AP-2)
- Contenu : contrat `ReplicationDeclaration.recoverableStation?` (`types.ts`, §2.12) ; à l'étape 6 du réalignement
  (`realign.ts:951-977`), une ligne d'une table déclarée dont le projet est perdu est versée au dossier (sorte
  `station-row`, compte auteur par `accountColumn`) au lieu d'être retirée ; ses fichiers déclarés suivent ; seules les
  colonnes de `columns` sont versées quand la liste est donnée (liste blanche, demandée à l'origine par O-4 (c)
  d'`assistants-projet-admin` ; gardée pour T2 et T0j). **La fiche `assistants` v8 n'emploie jamais `recoverableStation`**
  (sa demande O-4 (e) ; ses §0 point 1 et AC-11 : réponses et brouillons portent `scope_project_id` sans clé étrangère,
  que l'étape 6 ne vise pas). **Mode `keep` retiré** [P, v16] : la v12 l'avait ajouté pour cette seule fiche ; sans
  demandeur, il n'est ni construit ni essayé ; un module qui en aurait besoin le demandera par P-8.
- Fichiers : COORD : `src/backend/modules/types.ts` ; K : `sync/realign.ts`, `sync/recovery.ts` ; essais nouveaux.
- Essais : module de test qui déclare `recoverableStation` : ligne d'un projet perdu versée, lisible par son seul compte
  auteur, exportable, effaçable ; avec `columns`, une colonne non listée n'est ni dans l'entrée ni dans l'export (rouge si
  la ligne entière est versée) ; table non déclarée : comportement actuel
  (retrait compté) ; deux réalignements : une seule entrée.
- Dépend de : T1c ; ordre de `types.ts` (§2.12 : premier commit après T6b, intégrée). Aucune décision du propriétaire.
  Employée par T2 (copies de travail) et T0j (`core_pending_writes`) ; pas par la fiche `assistants` (O-4 (e)).

**T0 — Heure d'opération, opération des événements, contrat de capture et de désignation**
- Contenu :
  - R-ECR-0 : pour une opération captée **ou désignante**, l'heure lue la première fois est rendue par `now()` ensuite et
    inscrite comme `at`. Après un appel imbriqué non capturable (`dispatcher.ts:245`), `now()` relit l'horloge ; une
    opération captée devenue non captée n'est plus rejouée. Méthodes du poste non désignantes et non captées gardent
    l'horloge. `clockNow()` inchangé ;
  - `events.operation_id` posé par `record()` ; pendant une méthode désignante, c'est l'identifiant de l'opération
    désignée **courante** (`session.inDesignated(operationId, fn)`) ;
  - **déclaration `designatingMethods`**, raison `designating` du répartiteur, **testée avant `local-path`**, état final
    nul dans `finalState` : l'hôte n'est jamais journalisé (§2.4) ; colonne `sync_ops.designated_by` (K, migration de
    `sync`), lue par le dossier de récupération (§2.8) ;
  - contrat `CaptureHook.designate?` en deux temps **pour N opérations**, **dans une seule transaction** ; K l'implémente
    dans la même tranche (`sync/service.ts`), de sorte que les essais (10) puissent passer ; T3 emploie le contrat ;
  - `session.pinParams(patch)` (champs calculés à l'appel ; chaque clé déclarée dans `pinnedFields[méthode]`, sinon erreur
    interne en mode d'essai ; employé par T0n et, si P-PUB suit (ii), par T4) ; l'essai de structure de la liste des
    champs saisis (T1c) gagne la règle « aucun champ de `pinnedFields` n'est déclaré saisi » ;
  - correction de `journalResolution` (`sync/service.ts:3757-3785`) : heure de l'opération, non `this.s.now()` relu (sonde
    `des-1`, rouge à `c502f493`) ;
  - `session.notify` (ADR-U1 §4.4, option A) ;
  - contrat `session.capturing()` et `CaptureHook.journals?` ; tant que T0k n'est pas intégrée, `capturing()` est faux
    hors rejeu : aucun changement de comportement.
- Fichiers : COORD : `src/backend/workspace/call-context.ts`, `src/backend/workspace/session.ts` (responsable historique
  DATA, `TECH.integrite-audit`, suspendu, §1.4), `src/backend/api/dispatcher.ts`, `src/backend/app/backend-app.ts`
  (politique de capture), `src/core/contracts/capture.ts` (raison `designating`), `src/backend/modules/types.ts`
  (`CaptureHook`, `designatingMethods`, `pinnedFields`), `src/backend/modules/core/migrations.ts` (migration nouvelle),
  `src/backend/modules/core/history.ts` (lecture du champ ; CH-40 « accepté ») ; K : `src/core/sync/journal.ts`
  (`finalState`), `src/backend/modules/sync/service.ts` (`journalResolution`, implémentation de `designate`),
  `src/backend/modules/sync/index.ts` (crochet, migration `designated_by`), `src/backend/modules/sync/recovery-fields.ts`
  et son essai (règle `pinnedFields`).
- Essais nouveaux : (1) H4 (60 objets, horloge réelle : aucun écart ; rouge aujourd'hui, 18 sur 60 [V]) ; (2)
  `sync.syncNow` avec une horloge qui avance pendant le cycle : décalage mesuré à la fin de l'envoi ; (3) capture en
  pause : fenêtre et temps actif inchangés ; **(4) méthode désignante qui écrirait en deux transactions : erreur interne
  en mode d'essai, rien d'inscrit** (remplace l'essai de la v9 sur une opération captée à deux transactions, qui reste
  `local / multi-transaction` et n'est jamais rejouée) ; (5) opération qui appelle en imbriqué une méthode non
  capturable : heure figée avant l'appel, horloge après, opération jamais envoyée ; (6) même `operation_id` sur
  l'événement à l'origine, au point et après réapplication ; (7) `notify` ; (8) `capturing()` vrai pendant un rejeu, faux
  hors rejeu sans `journals` ; (9) mode individuel : suites existantes vertes ; **(10) méthode désignante (module témoin)
  qui désigne UNE puis DEUX opérations, horloge réelle et horloge à pas : une seule heure figée dès `open` ; un
  identifiant par opération ; pour chacune, les `events.operation_id` des événements écrits à l'origine sont égaux à ceux
  du point et de B (comparaison explicite des événements) et distincts d'une opération à l'autre ; mêmes empreintes ; un
  événement écrit hors `inDesignated` est une erreur d'essai ; rouge si l'heure est relue après l'ouverture ou si un seul
  identifiant sert deux opérations** ; **(11) `journalResolution` : après « garder la mienne », `items.updated_at` de B
  égale celui du point (`des-1`)** ; **(12) méthode désignante sans chemin local (témoin) : aucune ligne au journal pour
  l'hôte, seulement les N désignées en `pending` ; rouge sans la raison `designating`** ; **(13) `pinParams` : un champ
  passé par l'appelant est remplacé par la valeur calculée ; au rejeu, la valeur portée est lue telle quelle ; une clé
  absente de `pinnedFields` est une erreur d'essai** ; **(12b) méthode désignante avec un paramètre `sourcePath` (témoin,
  comme `importFile`) : raison `designating`, aucune ligne d'hôte, pas de `local / local-path` ; rouge si `local-path` est
  testé avant `designating`** ; **(14) une opération désignée porte `designated_by` = méthode désignante**.
- Terminé quand : H4 vert sur l'assemblage, (2) à (14) verts.
- Dépend de : T1c (fichiers `sync/service.ts`, `sync/index.ts` et `recovery-fields.ts`, dans l'ordre du §3.2) ; T1d
  (ordre de `types.ts`, après T6b intégrée). Aucune décision du propriétaire. `TECH.integrite-audit` et CH-40 ne bloquent pas (§1.4).

**T0k — Implémentation de `CaptureHook.journals`** (K)
- Contenu : `journals(session)` rend la condition de `journalTransaction` (poste inscrit, ou espace d'équipe avec un
  point ; `sync/service.ts:1203`), par une méthode publique du service.
- Fichiers : K : `src/backend/modules/sync/index.ts` (crochet), `src/backend/modules/sync/service.ts` (méthode).
- Essais : poste inscrit : `capturing()` vrai dans une opération captée, faux dans `sync.syncNow` et `recordings.*` ;
  espace individuel : faux ; espace d'équipe non inscrit avec un point : vrai ; session fermée : faux. Essai témoin de
  bout en bout : écriture égale captée en équipe (rouge sans T0k [V, v6, `NO_CAPTURING`]).
- Terminé quand : essais verts ; suites `capture-*`, `sync-replication*` vertes.
- Dépend de : T0. Aucune décision du propriétaire. (T6 est intégré : plus d'attente de fichiers sur ce point.)

**T0p — Port au retour et effet au retour** (nouvelle ; COORD pour le contrat, K ; avancée de T3)
- Contenu : contrats `ReplicationDeclaration.onOwnReturn?`, **`appliedOnReturn?`** et **`onApplied?`** (`types.ts` ; les
  deux derniers avancés de T3, car T0j en a besoin pour les lignes figées du noyau) ; K appelle `onOwnReturn` au retour
  d'une opération du poste, à sa place dans l'ordre du point, dans la transaction du tirage, sans capture ni historique,
  jamais pour une opération reçue ni refusée (§2.2, forme P) ; pour une méthode déclarée `appliedOnReturn`, K rejoue
  l'opération servie par le point au lieu de la sauter, comme une opération reçue ; `onApplied` est appelé au retour, à la
  réception, et au retour sauté après un réalignement. Raison de l'avance : la ligne `projects` (T0n) et les lignes figées
  (T0j) en ont besoin avant les documents.
- Fichiers : COORD : `src/backend/modules/types.ts` ; K : `src/backend/modules/sync/service.ts` ; essais nouveaux.
- Essais : (1) port appelé une fois par opération de ce poste revenue, à sa place, dans la transaction du tirage ; jamais
  pour une opération reçue ni refusée (essai unitaire de K, ancien T3 (21)) ; (2) module témoin en forme P : clés
  différentes de la même ligne sur A et B, B plus tard puis horloge de B en retard : métadonnées identiques partout
  (rouge sans le port) ; (3) retour sauté après un réalignement : `onOwnReturn` et `onApplied` appelés quand même ;
  (4) module témoin `appliedOnReturn` : rien d'écrit dans sa table répliquée à l'appel, effet écrit au retour avec les
  paramètres servis par le point ; refusé : rien d'écrit ; rouge si l'opération revenue est sautée.
- Dépend de : T0 (ordre de `types.ts`, `sync/service.ts`). Aucune décision du propriétaire.

**T0r — Écritures refusées et rejeu reçu : mécanisme commun et objets du noyau** (K, COORD)
- Contenu :
  - contrat `ReplicationDeclaration.refusedWrites?` (COORD) : `classOf(method, error)`, `describe`, `realign`, et
    **`recover(session, op)`** (valeurs et fichiers saisis par la personne, **filtrés par la liste des champs saisis**,
    §2.8) ;
  - sorte `refused-write`, appel de `describe` au point par `conflictOfRefusal` (`authority.ts:1104-1123`), appel de
    `realign` par `resolveConflict`, « projet clôturé » distingué de « droit retiré » (K ; le moyen, code ou détail, est le
    choix de K [C]) ; classe γ par défaut ;
  - **dossier de récupération (D-SD-9 A)** : K appelle `recover` et verse une entrée `refused-value` (a) **à la réception
    d'une écriture qui recouvre une saisie refusée (classe β)**, avant qu'elle récrive les colonnes ; (b) avant `realign`
    en classe γ (« garder celle du point ») ; l'écriture refusée reste ainsi gardée, jamais retirée sans choix ;
  - objets du noyau : `assertWritable` joué à l'appel et au point seulement dans `items.*` (R-ECR-7a) ; port
    `refusedWrites` des objets : « garder celle du point » écrit **la ligne du point entière** (valeurs, `rev`,
    `updated_*`) après versement au dossier de ce que la personne avait écrit ; **aucun port ne supprime ni ne modifie une
    ligne d'une table figée** (essai (pc9)) ;
  - échec d'un rejeu reçu signalé au compte choisi : « le nombre ; l'objet seulement si le compte choisi le lit »
    (SEC-B-17).
- Fichiers : COORD : `src/backend/modules/types.ts`, `src/backend/modules/core/index.ts` (déclaration `refusedWrites`),
  `src/backend/modules/core/items.ts` (responsable historique DATA, `TECH.integrite-audit`, suspendu, §1.4) ; K :
  `src/core/sync/conflicts.ts`, `src/core/sync/protocol.ts`, `src/core/contracts/api/sync.ts`,
  `src/backend/sync-server/authority.ts`, `src/backend/modules/sync/index.ts`, `src/backend/modules/sync/service.ts`,
  `src/renderer/features/sync/ConflictsSection.tsx`, `src/renderer/features/sync/ReceivedDivergence.tsx`.
- Essais nouveaux : (pc1) B change un objet sans tirer, A clôture : conflit présenté « projet clôturé au point »,
  « garder celle du point » → trois espaces identiques ; « prendre acte » → divergence dite (rouge à la tête [V]) ;
  (pc1-rev) idem, `rev` compris ; (pc2) A change un objet, B clôture sans tirer : modification appliquée sur B, aucun
  `receivedFailed`, trois espaces identiques (rouge à la tête [V]) ; (pc3) échec d'un rejeu reçu d'un autre compte :
  nombre signalé, **objet seulement si le compte choisi le lit** (un compte choisi sans lecture ne voit aucun nom) ;
  (pc4) module témoin avec `refusedWrites` : chaque classe α, β, γ, et une cause non listée → γ ; (pc5) poste sans la
  capacité : aucun conflit `refused-write` remis ; **(pc6) classe β : la saisie recouverte est dans le dossier avant la
  réception de l'écriture qui la recouvre ; (pc7) classe γ, « garder celle du point » : la saisie (valeurs) est dans le
  dossier avant que la valeur du point soit écrite ; (pc8) aucune valeur du point dans ces entrées, aucun champ hors de la
  liste des champs saisis ; (pc9) module témoin dont la table a un déclencheur `no_delete` : `classOf` d'un refus de
  création y rend α ou γ « prendre acte » seul, jamais un port qui supprime (rouge si le port lance un `DELETE`)** ;
  suites `sync-conflicts*` vertes.
- Terminé quand : (pc1) à (pc9) verts sur l'assemblage ; aucune régression des suites `sync-*`, `items*`, `projects*`.
- Dépend de : T1c (dossier, liste des champs saisis) ; T0 ; T3a (même fichier `authority.ts`, ordre du §3.2). Aucune décision du propriétaire. `TECH.integrite-audit` ne
  bloque pas (§1.4).

**T0n — Ligne `projects`, autres appelants du noyau, finance et inventaire** (nouvelle ; COORD ; K pour `authority.ts` ; M pour le classement de `connectors/` et `providers/` ; défaut majeur 1 des relectures de la v7, de la v8 et de la v9 ; majeur 2 de la relecture de la v10)
- Contenu :
  - R-ECR-7a (contrôle joué à l'appel et au point seulement) et R-ECR-7b (port `refusedWrites`, classes par cause) pour
    `core/phases.ts` (`:191, 244, 324`), `core/links.ts` (`:127, 167`), `core/proposals.ts` (`:138, 421`),
    `core/baselines.ts` (`:58`) et `finance/service.ts` (`:104`) ;
  - **ligne `projects`** (§2.2) pour les huit écritures : `pointParams` (le point réécrit `params.rev` ; `pointFields` :
    `rev`), `rev = params.rev + 1` au rejeu reçu, port `onOwnReturn` (T0p) pour `rev` et `updated_*`,
    `writeForms: { project: 'P' }` (contrat de T6b, intégrée), contrôles du statut (`:401`, `:428`, `project-migration.ts:57`) et de domaine (phase courante, prérequis,
    `closureOverview`, `revertible`) joués à l'appel et au point seulement, prérequis de `decide` et `close` portés
    (`session.pinParams` ; `pinnedFields` : `checks`) ; port γ qui écrit la ligne du point entière pour `update`,
    `reopen`, `archive`, `unarchive`, `migrate`, `revertMigration` et `assignRole` ;
  - **`decide`, `close` et `capture` refusés au point** : γ avec « prendre acte » seul (la ligne figée reste sur ce
    poste, dite non synchronisée) ; aucun port ne tente de la retirer (déclencheurs `no_delete`,
    `core/migrations.ts:208-212, 221-235`). Limite écrite jusqu'à T0j. La v10 faisait retirer la décision par le port γ :
    impossible ;
  - **A5** (`baselines.capture`, `core/baselines.ts:75-79`) : instantané calculé à l'origine et porté (`pinParams` ;
    `pinnedFields` : `snapshot`) ; résultat attendu fixé : même référence partout. Le **numéro** reste calculé sur le poste
    en T0n (A5 ne capture qu'une fois) ; deux captures concurrentes sont T0j (A5b) ;
  - **liste des champs saisis** (§2.8) : classement des méthodes touchées ; la règle « aucun champ de `pointFields` n'est
    déclaré saisi » s'ajoute à son essai de structure ;
  - **inventaire** (§2.2) : 48 relevés, cinq statuts, rouge sur un relevé non classé ; **relevés futurs de la fiche
    `assistants-projet-admin`** (sa demande O-4 (f), règle R-INV b) : `askPropose` (sa T9) classé `exception`, et
    `publish.ts` (sa T14) classé `handled` s'il porte son propre relevé ; chaque relevé est inscrit par la tranche qui le
    crée, l'essai d'inventaire rougissant sinon ;
  - `connectors` et `providers` : classement seulement (`pending-capture` ou `exception`), responsable M ; aucun code de ces
    modules n'est modifié ; `imports` et `documents` : `not-replicated`.
- Fichiers : COORD : `src/backend/modules/core/{phases,links,proposals,baselines,projects,project-migration}.ts` (CH-40
  « accepté » pour `phases.ts` et `baselines.ts`, sans blocage, §1.4), `src/backend/modules/core/index.ts` (`pointParams`,
  `pointFields`, `pinnedFields`, `onOwnReturn`, `writeForms`, `refusedWrites` de `projects`),
  `src/backend/modules/finance/service.ts`, `src/backend/modules/finance/index.ts`, `src/core/contracts/api/core.ts`
  (champs portés : prérequis, instantané) ; COORD : `src/backend/modules/types.ts` (`pointParams`, `pointFields`) ; K :
  `src/backend/sync-server/authority.ts` (appel de `pointParams` à côté d'`analyze`, `:729-736`),
  `src/backend/modules/sync/recovery-fields.ts` ; essais : `tests/integration/assert-writable-inventory{,.test}.ts`,
  `tests/integration/sync-projet-fiche.test.ts` (nouveaux), `tests/integration/recovery-fields-inventory.test.ts` et
  `tests/integration/sync-capacites-equipe.test.ts` (A5, ligne 994 : `it.fails` passé à `it`).
- Essais : (pc2-role) A attribue un rôle, B clôture sans tirer : rôle appliqué sur B, aucun `receivedFailed`, trois
  espaces identiques ; (pc1-role) B attribue un rôle hors ligne, A clôture : conflit « projet clôturé au point »,
  « garder celle du point » → identiques ; (pc2-link) `links.create` reçu sur un projet clos localement : lien présent
  partout ; les mêmes pour `proposals`, `baselines` et la capacité (finance) ; **(xvii) a à h et (xvii-m)** (§2.2) ;
  **(A5) référence de base capturée sur A pendant qu'un jalon est planifié sur B : même référence partout** ;
  **(rf-pin) une décision de jalon dont un prérequis échoue, faite sur un projet ensuite perdu : l'entrée du dossier
  contient la nature, le commentaire et les réserves, jamais `checks` ni un titre d'objet ; une référence perdue : le
  libellé, jamais l'instantané** ; **inventaire** : vert le premier jour (48 relevés classés), rouge dans les quatre cas
  du §2.2.
- Terminé quand : essais verts ; suites `phases*`, `links*`, `proposals*`, `baselines*`, `projects*`, `finance*` vertes ;
  inventaire et liste des champs saisis tenus.
- Dépend de : T0 (`pinParams`, `pinnedFields`), T0k, T0p, T0r ; T6b intégrée. Aucune décision du propriétaire
  (D-SD-16 A, prise, touche T0j).

**T0j — Lignes figées du noyau en équipe : décision de jalon, clôture, référence de base** (nouvelle ; COORD ; K pour
l'appel au retour ; majeur 2 de la relecture de la v10 ; **D-SD-16 A [D]**)
- Contenu (D-SD-16 A, §2.2 R-ECR-5) : en équipe, `phases.decide`, `projects.close` et `baselines.capture` restent possibles
  hors ligne et suivent R-ECR-5 : à l'appel, contrôles complets et ligne `core_pending_writes` (« décision de jalon en
  attente du point », « clôture en attente du point », « référence n° ? en attente du point ») ; rien n'est écrit dans
  `milestone_decisions` ni `project_baselines` ; déclarées `appliedOnReturn` (T0p) : effet entier écrit au retour avec les
  paramètres servis par le point ; `pointFields` : `number` de la référence (le point le réécrit à `MAX + 1` de son
  état) ; **à la réception, le numéro porté est écrit tel quel, jamais recalculé** (la tête le recalcule : cause de la
  divergence silencieuse sondée par le relecteur) ; prérequis et instantané portés (`pinParams`, T0n) ; refus : α, montré,
  avec deux choix : « garder » (le geste reste affiché en attente, non retenu) ou « verser au dossier » (champs saisis
  seulement) ; tant qu'une clôture est en attente, toute écriture du projet est refusée à l'appel (« Clôture en attente du
  point ») ; un second `decide` de la même phase aussi ; `core_pending_writes` déclarée `recoverableStation` (T1d) pour
  un projet perdu ; écrans (phases, clôture, références) : état « en attente du point », refus et ses deux choix.
- Fichiers : COORD : `src/backend/modules/core/{phases,baselines,index,migrations}.ts` (`core_pending_writes`,
  déclarations), `src/core/contracts/api/core.ts` (état « en attente »), `src/renderer/features/projects/{PhasesTab,
  BaselinesTab}.tsx` et le dialogue de clôture (CH-40 « accepté », sans blocage), `src/backend/modules/sync/recovery-fields.ts`
  (K) ; essais nouveaux `tests/integration/sync-lignes-figees.test.ts`.
- Essais : **(pc3-close) A et B clôturent chacun le projet sans tirer ; A synchronise d'abord : la clôture de A est
  acceptée ; celle de B est refusée au point (`:401`) ; B n'a jamais écrit de décision ; sa ligne en attente garde le
  motif ; « verser au dossier » : le bilan de B est dans le dossier ; trois espaces identiques avec une seule décision de
  clôture, celle de A ; rouge à la tête (décision de B gardée en silence)** ; **(A5b) A et B capturent chacun une
  référence hors ligne (dernière référence n° 1) ; A synchronise, puis B, puis A : rien n'est écrit dans
  `project_baselines` de A ni de B avant le retour ; RA = 2 et RB = 3 sur A, sur B et au point, instantanés portés ; les
  lignes `project_baselines` des trois espaces sont comparées une à une (numéro, libellé, instantané) ; rouge à la tête :
  B a RB = 2 et RA = 3, **sans aucun refus ni `receivedFailed`** (sonde du relecteur de la v11) — l'essai ne s'appuie donc
  jamais sur un compteur d'échecs** ; (A5c) même scénario, B reçoit la référence de A avant le retour de la sienne : RA = 2
  écrit à la réception avec le numéro porté, puis RB = 3 au retour ; (dj-1) `decide` hors ligne : phase inchangée sur le
  poste jusqu'au retour, puis identique partout ; (dj-2) refus du point pour un prérequis non rempli au point : rien
  d'écrit sur le poste, motif présenté, « garder » et « verser au dossier » offerts ; (dj-3) clôture en attente :
  `items.update` du projet refusé à l'appel ; (dj-4) réalignement avec une décision en attente : retour sauté, ligne en
  attente retirée par `onApplied` ; (dj-5) mode individuel : comportement actuel. Chaque essai est rouge si la ligne figée
  est écrite à l'appel en équipe.
- Dépend de : T0n, T0p, T1d. D-SD-16 A prise [D].

**T0m — Réunions : contrôles de projet à la réception, défauts A2, A3, publication d'un compte rendu** (nouvelle ; K pour `meetings/**` ou C ; défaut majeur 1 de la v7 ; A2 et A3 attribués en v9 ; publication ajoutée en v11)
- Contenu : même règle pour `meetings/service.ts` (`:253, 511, 1111, 1132`) : R-ECR-7a et 7b, port `refusedWrites`,
  essais (ix) et (x) ; **A2 et A3** : `meetings.updateAgendaPoint` et `meetings.updateNotes` écrivent des événements qui
  portent leurs `changes` par clé et notifient le point d'ordre du jour (ou la réunion) comme entité, pour que la
  détection de T6 les voie (`sync-capacites-equipe.test.ts:1005-1027`) ; classement des méthodes des réunions dans la
  liste des champs saisis ; `meeting_minutes_drafts` reste hors de cette fiche (§2.16).
- **Sous-tranche T0m-p — publication d'un compte rendu** (D-SD-16 A [D]) : `publishMinutes` (`:1340-1362`, ligne figée,
  version et sections lues sur le poste) suit la même règle que T0j : à l'appel, contrôles complets (dont le motif d'une
  version suivante, `:1349-1351`) et ligne `meeting_pending_publications` ; sections portées (`pinParams` ; `pinnedFields` :
  `sections`) ; version donnée par le point (`pointFields` : `version`) ; à la réception, sections et version portées
  écrites telles quelles, sans relire le brouillon local ni le dernier numéro local, sans contrôle de l'état local
  (motif, brouillon identique) ; au retour, effet écrit par K (`appliedOnReturn`) ; refus : α, montré, « garder » ou
  « verser au dossier » (sections saisies et motif) ; une seconde publication du même compte rendu est refusée à l'appel
  tant que la première est en attente.
- Fichiers : `src/backend/modules/meetings/service.ts`, `src/backend/modules/meetings/index.ts` (déclaration
  `refusedWrites`, `appliedOnReturn`, `pinnedFields`, `pointFields`), `meetings/migrations.ts` (T0m-p),
  `tests/integration/sync-capacites-equipe.test.ts` (A2, A3 : lignes 1005, 1016 ; après T0n, même fichier),
  `src/backend/modules/sync/recovery-fields.ts`, écran du compte rendu (`renderer/features/meetings/**`, état « en attente
  du point »), essais nouveaux.
- Essais : une opération de réunion acceptée au point avant une clôture locale : appliquée sur le poste, aucun
  `receivedFailed` ; une opération refusée pour projet clôturé : conflit présenté et arbitrable ; **A2 et A3 : conflit
  présenté, trois espaces identiques (`it.fails` passés à `it`)** ; **(T0m-p) causes corrigées d'après la sonde du
  relecteur de la v11** : (p1) brouillon rédigé en ligne et identique partout ; A (Camille) et B (Lou) publient chacun la
  v1 hors ligne ; A synchronise d'abord : sa v1 est acceptée ; la publication de B est refusée au point pour le motif de
  correction exigé (`VALIDATION`) et montrée sur B ; rien n'a été écrit dans `meeting_minutes` de B ; B reçoit la v1 de A ;
  aucun `receivedFailed` ; `meeting_minutes` identique sur A, B et le point (une seule ligne, « v1 Camille ») ; rouge à la
  tête (B garde sa « v1 Lou », la v1 de A y échoue) ; (p2) scénario exact de la sonde : A et B modifient chacun le
  brouillon hors ligne (« Texte de A », « Texte de B »), puis publient ; A synchronise d'abord ; le refus du brouillon de B
  (`CONFLICT` du module) est présenté (T0r, γ) ; la publication de B est refusée (motif) et montrée ; la publication de A
  reçue sur B écrit **les sections portées** (« Texte de A ») et non le brouillon local de B ; aucun `receivedFailed` ;
  rouge à la tête (2 `receivedFailed`, B garde « v1 Lou : Texte de B ») ; la divergence propre de `meeting_minutes_drafts` (`rev + 1`) reste hors de cette fiche ([O] pour C), et
  l'essai ne compare que `meeting_minutes` ; (p3) B, après la réception, publie de nouveau avec un motif : v2 de B
  acceptée, identique partout ; (p4) mode individuel : comportement actuel. La v11 attendait « versions 2 et 3 partout » :
  c'était faux, une seconde version sans motif est refusée au point.
- Dépend de : T0r ; T0n (fichier d'essai commun) ; ordre avec les tranches de `uc08-visibilite` sur
  `meetings/service.ts` au moment A (CH-49 suspendu, §1.4) ; T0m-p : T0p, T1d. D-SD-16 A prise [D].

**T6b — CA-14 : `supersededEqualWrite` et la forme P** — **intégrée** (`d7bd07e2`, 2026-10-19 ; K, COORD)
- Livré [V, `git show --stat`, lecture] : `ReplicationDeclaration.writeForms?: Readonly<Record<string, WriteForm>>`, forme
  **par genre d'entité** (`types.ts:349`, `WriteForm` `:361`) ; `supersededEqualWrite` ignore les écritures égales d'un
  genre déclaré `'P'` (`authority.ts:954-955`), règle d'entité gardée pour tout autre genre ; un genre déclaré sous deux
  formes n'en a aucune (`portFormKindsOf`, `:2647-2653`) ; essai `tests/integration/sync-forme-p-egale.test.ts`
  ((1), (2), (2b), `:190-227`) ; ligne de `CONTRACTS.md` du 2026-10-19. Aucun genre réel déclaré : comportement des
  modules inchangé.
- Écart avec la v11, voulu : la v11 prévoyait une valeur unique par module (`writeForm`) ; la relecture de la v11
  (mineur 6) a demandé une forme par table ou par genre d'entité ; T6b a suivi le genre d'entité, seule identité que le
  point connaît d'une écriture égale.
- Reste ailleurs : déclarations réelles en T0n (`project`), T3 (`document`), T4 (`document_template`), chacune après
  T0p ; (h1) et (assoc-2) complets en T4.

**T6r — Rôles de projet convergents**
- Contenu : RV1 (JSON canonique de `role_assignments`, R-ECR-2) ; A6 (`roles.<clé>.accountId` dans les changements de
  `phases.assignRole`) ; R-ECR-1 (écriture égale déclarée par `noteUnrecordedWrite`) ; R-ECR-4 (pas de sortie anticipée
  quand `capturing()`, `phases.ts:207`) ; R-ECR-7a et 7b pour `assignRole` ; la ligne `projects` suit la forme P avec
  `rev` fixée par le point (§2.2, T0n).
- Fichiers : COORD : `src/backend/modules/core/phases.ts` (CH-40 « accepté », sans blocage) ; essais RV1 et A6 de
  `tests/integration/sync-capacites-equipe.test.ts` (lignes 934, 956) passés de `it.fails` à `it` (après T0n et T0m,
  même fichier).
- Essais : RV1, A6 ; H1, H2 ; « prendre acte » puis ressaisie du même rôle : captée ; écriture égale de A, puis autre
  personne sur B sans tirer : conflit sur B (cas vii) ; (ix) et (x) pour `assignRole` (pc2-role, pc1-role de T0n) ; mode
  individuel : sortie anticipée gardée.
- Terminé quand : RV1 et A6 verts sur l'assemblage ; essais `phases*` verts.
- Dépend de : T0, T0k, T0r, T0n, T0m (fichier d'essai commun). Aucune décision du propriétaire.

**T2b — Retrait de la borne de 50 Mio en usage individuel** — **intégrée** (`27160be4`, 2026-10-19 ; FORMATS ; D-SD-5)
- Livré [V, `git show --stat`, lecture] : copie en flux (blocs de 1 Mio, empreinte au passage, publication sans
  écrasement) pour l'import, la nouvelle version, le relevé de la copie de travail et la conservation ;
  `READ_TOOL_MAX_BYTES` (`documents/package.ts:23`) n'est plus que la capacité des outils de lecture ; au-delà, le
  document est accepté intact, sans texte indexé ni aperçu (`capacityNote`, `documents/service.ts:498-503`) ; paquet
  démesuré toujours refusé (`package.ts:29`) ; disque plein dit sans rien remplacer. Essais :
  `tests/integration/documents-sans-borne.test.ts` (nouveau, (1) à (8)), `documents-releve-projet.test.ts`,
  `formats-publisher.test.ts` ; message du commit : « 22 essais rouges à la tête puis verts (mémoire mesurée à +2 Mio
  pour 129 Mio), suite complète, e2e documents ; relecture adversariale approuvée ».
- Laissé à T2c : un `.one` de plus de 16 Mio reste refusé avec sa cause (essai `documents-sans-borne.test.ts:480-511`).
- `STATUS.md:96` dit déjà « levée en usage individuel le 2026-10-19, décision D-SD-5 » [V].

**T2c — Gros `.one`** (sous-tranche de T2b ; FORMATS ; **D-SD-14 A [D]** : « A : un fichier .one de plus de 16 Mio est
accepté comme document, sans texte extrait, avec la mention « texte non extrait : fichier trop gros pour le
lecteur ». » ; **intégrée** le 2026-10-20, `dd69c3ab` ; finitions restantes : T3a-f)
- Constat [V, tête] : le lecteur ONE confiné reçoit les octets par l'entrée standard, bornés à 16 Mio
  (`MAX_ONE_INPUT_BYTES`, `core/documents/one.ts:12`). Au-delà, refus avec la cause dans **trois fonctions**, pour quatre
  gestes et les octets préparés : `snapshotOne` (`documents/one.ts:34-44`, refus `:36`), appelée pour l'import et la
  nouvelle version (`documents/index.ts:131, 145`) et pour l'aperçu (`:167`) ; `readOneCopy`
  (`documents/service.ts:517-541`, relevé d'une copie de travail, appelée à `:2115`, `:2135`) ; `importedContent`
  (`service.ts:1803-1809`, octets préparés d'un appel direct). Un appel direct du service sans le lecteur est
  refusé pour tout `.one` (`service.ts:1630, 1813`), ce qui garde le texte vérifié de tout `.one` lisible.
- Contenu [P] :
  - **taille relevée d'abord**, par `stat` sans suivre les liens, avant toute lecture : au plus 16 Mio, chemin actuel
    inchangé (lecteur confiné, texte vérifié) ; au-delà, **chemin « trop gros pour le lecteur »** ;
  - **sans suivre les liens** (texte du constructeur de T2c, notes du 2026-10-20, l. 127, reporté par la v17) : « Une copie
    de travail remplacée par un lien suit le chemin du lecteur, qui la refuse. Sous Linux et macOS, l'ouverture sans
    suivre les liens échoue (CONFLICT, ELOOP). Sous Windows, Node n'a pas O_NOFOLLOW : l'ouverture suit le lien, et le
    refus reste « La copie OneNote dépasse la limite autorisée ou n'est pas un fichier ordinaire » (la taille est relevée
    par lstat, jamais celle de la cible). Les essais de liens sont ignorés sous Windows ; ce cas y est simulé sous
    Linux. » ;
  - **limite** (même source, l. 128) : « Limite : sous Windows, l'import d'un lien vers un .one de plus de 16 Mio n'est
    pas vérifié (essais ignorés, pas de O_NOFOLLOW). La mesure par lstat l'envoie au chemin du lecteur, qui le refuse pour
    sa taille (« Le fichier OneNote (16 Mio maximum)… ») et non comme fichier qui n'est pas ordinaire. Ce comportement
    existait déjà à la tête. » ;
  - ce chemin, pour l'import, la nouvelle version et le relevé de la copie : octets copiés en flux (`copyToNewFile`,
    `service.ts:360`, comme T2b), empreinte au passage, version enregistrée avec un texte vide et la note de version
    « texte non extrait : fichier trop gros pour le lecteur » (texte exact de la décision) ; aucun appel au lecteur ;
  - garde de l'appel direct : le service n'accepte un `.one` sans lecteur que si la taille relevée dépasse 16 Mio au
    moment de la copie, et contrôle l'empreinte copiée ; un `.one` de 16 Mio au plus reste refusé sans lecteur
    (`service.ts:1630, 1813` gardés) ;
  - aperçu d'une version `.one` de plus de 16 Mio : « Aperçu indisponible pour ce fichier (trop gros pour le lecteur) »
    (`PREVIEW_TOO_LARGE`, `package.ts:38`), sans lancer le lecteur ; `pathToOpen` contrôle l'empreinte et ouvre le
    fichier dans l'éditeur du poste comme tout document ;
  - recherche : par le titre et la référence, comme tout document (`documents/service.ts:2192-2213`, titre `:2199`) ;
    aucun texte indexé ;
  - en équipe avant T3d : la règle du §2.4 (128 Mio) s'applique comme à tout fichier ;
  - hors du périmètre : le « refus répété d'un `.one` modifié **illisible** » (`STATUS.md:96`) : un `.one` de 16 Mio au
    plus que le lecteur ne sait pas lire reste refusé comme aujourd'hui (§4.3 point 6).
- Fichiers : FORMATS : `src/backend/modules/documents/{index,one,service}.ts`, messages éventuels sous
  `src/renderer/features/documents/**` (la note de version est déjà affichée : à vérifier en tête de tranche) ; essais
  `tests/integration/documents-sans-borne.test.ts` (bloc (7), `:480-511` : le cas de 17 Mio à l'import, `:499`, est
  inversé ; les cas de 16 Mio et des octets préparés restent) et
  `tests/integration/documents-one-gros.test.ts` (nouveau).
- Essais : (1) import d'un `.one` de 17 Mio puis de 129 Mio : document créé, empreinte juste, note « texte non extrait :
  fichier trop gros pour le lecteur », texte vide, lecteur jamais lancé (compteur d'appels du lecteur à zéro), mémoire
  bornée (même mesure que T2b (1), seuil de la tête) ; rouge à la tête (`documents-sans-borne.test.ts:499` : refusé) ;
  (2) nouvelle version d'un `.one` de 17 Mio sur un document existant : acceptée, même note ; (3) copie de travail `.one`
  modifiée qui dépasse 16 Mio : relevé qui crée une version avec la note, au lieu du refus de `readOneCopy` ; rouge à la
  tête ; (4) aperçu de cette version : message « aperçu indisponible… », aucun lecteur lancé ; (5) recherche par le
  titre : document trouvé ; par un mot de son contenu : non trouvé (aucun texte indexé) ; (6) `.one` de 16 Mio : texte
  vérifié comme avant (le bloc (7) de T2b, cas de 16 Mio, reste vert) ; (7) appel direct du service avec des octets
  préparés de 17 Mio (`documents-sans-borne.test.ts:511`) : toujours refusé (des octets donnés comme lus par le lecteur
  ne peuvent pas dépasser sa capacité) ; appel direct sans octets préparés : `.one` de 15 Mio refusé comme aujourd'hui
  (`service.ts:1813`), `.one` de 17 Mio pris par le chemin « trop gros pour le lecteur » ; (8) `pathToOpen` :
  empreinte contrôlée ; (9) sauvegarde et restauration sur place : document intact ; (10) **non-régression, non comptée
  parmi les essais qui peuvent échouer** (relevé de la relecture de la v12) : sur un espace d'équipe avant T3, l'import
  d'un `.one` de 17 Mio est accepté sur le poste, son opération est journalisée `local` / `local-path`
  (`api/dispatcher.ts:70` ; `documents` n'a pas de `replication`) et rien n'est envoyé ; la règle du §2.4 (128 Mio) ne
  s'appliquera qu'avec T3, dont l'essai la couvre.
- Terminé quand : (1) à (10) verts sur l'assemblage ; suites `documents*` vertes ; ~~`STATUS.md:96` mis à jour par
  COORD~~ (condition retirée en v17.1, mineur 6 (a) de la relecture de la v17 : `STATUS.md:96` ne parle pas du `.one`
  trop gros, et l'intégration de T2c est écrite à `STATUS.md:73` ; §4.3 point 2, clos en v17).
- Dépend de : T2b (intégrée). D-SD-14 A prise [D]. Fichiers : `documents/**` sans chantier en cours ; CH-79
  (`converter.ts`, non touché) suspendu.
- **Livré** [V, `git show --stat dd69c3ab`, message du commit] : `documents/{index,one,service}.ts`, `core/formats/pieces.ts`,
  `docs/formats/MATRICE.md`, `docs/guide/08-documents-modeles.md`, essais `documents-one-gros.test.ts` (nouveau) et
  `documents-sans-borne.test.ts` ; « Relectures adverses approuvées (construction, deux tours de finitions) » ; journal des
  contrats `docs/CONTRACTS.md:428` ; `STATUS.md:73`. Restent, hors du périmètre de la fiche : le texte de
  `docs/formats/LECTEUR_ONE.md:11` et le point ouvert de `setArchived` (§3.5, §4.3) ; défauts mineurs de la dernière
  relecture : T3a-f.

**T2 — Copie de travail propre au poste**
- Contenu : base et référence ; relevé contre la référence ; `document_texts` ; retrait des copies servies et à
  l'ouverture du point ; migration avec remplissage ; projet perdu : la copie modifiée est versée au dossier de
  récupération (sorte `working-copy`), non comptée comme perdue : le module déclare `document_working_copies` et
  `files/documents/` dans `recoverableStation` (contrat de T1d) ; `stationFiles` est le contrat nouveau de cette tranche.
- Fichiers : COORD : `types.ts` (`stationFiles`) ; FORMATS : `documents/{service,team,migrations,index}.ts` (`team.ts`
  nouveau), `contracts/api/documents.ts` (additif), `DocumentsTab.tsx`, `DocumentView.tsx` ; K :
  `sync/{station,reduced,realign}.ts`.
- Essais : (1) copie modifiée absente du point et de l'état initial, recréée chez le poste qui rejoint ; (2) archive
  antérieure à `0004` : copie retirée ; (3) espace migré : lignes remplies, relevé inchangé ; (4) texte de recherche
  après redémarrage ; (5) réalignement : copie d'un projet gardé reportée, d'un projet perdu **versée au dossier** (premier
  essai qui peut passer pour cette sorte : la v8 le plaçait dans T1c, avant que la table de base et de référence existe).
- Terminé : mode individuel identique ; parcours prouvé.
- Dépend de : T1d (`recoverableStation`) ; T2c (même fichier `documents/service.ts` ; intégrée, `dd69c3ab`). Aucune
  décision du propriétaire.

**T3a — Dépôt d'un écrivain limité** (K ; **intégrée** le 2026-10-20, `7129ee55` ; refaite en v13 après le défaut majeur de
la relecture de la v12 ; textes des constructeurs reportés par la v17 ; finitions restantes : T3a-f)
- Constat [V, tête ; sonde du relecteur de la v12, tête `4a291a08`, fichiers identiques à `fcb702ee`] :
  - le `PUT` d'un contenu de projet exige `accountWritesProject` (`authority.ts:2206`), décision `items.create` sur
    `{ projectId }` (`access/service.ts:685-688`), sans type, sans objet et sans sujet : une permission de portée type ou
    objet ne couvre pas cette cible (`core/access/decision.ts:58-61`) et une permission qui porte une règle est écartée,
    « cette opération n'en vise aucun » (`:229-232`). L'opération, elle, est décidée sur son objet (`meetings.addAttachment`
    vise la réunion, `core/access/catalog.ts:253`). Un écrivain limité (portée type ou objet, ou permission à règle) écrit
    donc sur son poste, et son dépôt reçoit `403 no_write_access` ;
  - au poste, tout `401` ou `403` au dépôt est lu comme un jeton refusé (`sync/contents.ts:104, 641`) : les `HEAD` suivants
    du cycle s'arrêtent (`:610-612`), le contenu reste en attente (`:642`), l'opération qui porte la référence est retenue
    (`blocksSend`, `:654-656`) et, l'ordre étant gardé, les suivantes aussi (`sync/service.ts:2714-2723`) ; le bilan dit
    « jeton refusé pour les contenus partagés : copies masquées » (`:3040`) ;
  - sonde du relecteur (rôle de Lou : lecture, plus `meetings.addAttachment` sous la règle
    `{ op: 'filled', field: 'date_reunion' }`, attribué sur Alpha) : à la tête, ajout local accepté, `PUT` refusé (`403`),
    opération retenue : blocage, sans perte. Avec le point (b) de la v12 (opération libérée sur `403 no_write_access`) :
    opération acceptée au point, ligne `meeting_attachments` au point et sur A, contenu absent (`HEAD` `404`), A affiche
    « 1 fichier(s) joint(s) introuvable(s) … sans le fichier », B, l'auteur, ne reçoit aucun signal et refait le `PUT` à
    chaque cycle, en silence : **perte du fichier pour l'équipe** ;
  - le contrat de capture écrit la règle que la v12 rompait : « `sync` garantit la présence du contenu au point avant d'y
    faire accepter l'opération » (`core/contracts/capture.ts:231-233`) ; au rejeu, le module écrit la pièce jointe sans
    son fichier (`meetings/service.ts:930-947`, L4.7b) ;
  - aujourd'hui, la seule méthode qui porte une référence de fichier est `meetings.addAttachment` ; la seule table
    `managedFiles` est `meeting_attachments` (`meetings/index.ts:82`). Il n'existe pas de pièce jointe de note.
- Contenu [P] :
  - (a) **`accountWritesInProject(accountId, projectId)`** (K, `access/service.ts`), qui remplace `accountWritesProject`
    au `PUT` (son seul appelant, `grep`) : vrai si le compte est actif et a, par une attribution, une permission dont le
    sélecteur couvre au moins une méthode d'écriture du catalogue (nature `write` ou `admin`, hors `always`) et dont la
    portée effective (`intersectScope`) peut couvrir une cible du projet : tout l'espace ; le projet ; un type, sans projet
    ou de ce projet ; un objet, sans projet ou de ce projet ; **avec ou sans règle, la règle n'étant pas évaluée**. C'est
    une sur-approximation voulue : le dépôt ne connaît pas l'objet de l'opération ; il ne doit refuser que le compte dont
    aucune opération ne pourrait être acceptée dans ce projet. Un chemin d'écriture hors des rôles ajouté plus tard
    (D-UC08-ACC, mode « lecture et modification ») y est ajouté par la tranche qui le crée (règle du §2.10) ;
  - (b) au poste, un `403` dont le code (`POS_ERROR_HEADER`) est `no_write_access` **n'est plus lu comme un jeton refusé** :
    `tokenRefused` reste faux et les autres dépôts du cycle continuent ; un `403` d'un autre code (`forbidden` : jeton
    refusé, expiré ou compte désactivé, `sync-server/server.ts:330-346`) garde la lecture actuelle. Le contenu refusé
    reste **en attente**, et **l'opération qui le porte reste retenue, comme à la tête** (`blocksSend` inchangé) : un dépôt
    refusé ne laisse jamais partir une opération sans son contenu, même si (a) se trompe ou si un chemin d'écriture hors des
    rôles n'y est pas encore. Le bilan dit le motif (champ `filesDenied` du cycle, `sync/contents.ts:60-97`, initialisé
    `sync/service.ts:428` ; ligne du bilan, `:3025-3050` ; numéros de la tête d'avant T3a) ; chaque cycle qui reçoit ce
    refus le dit. **Bilan à deux formes et nommage du compte** (texte du constructeur, notes du 2026-10-20, l. 111,
    reporté par la v17) : « N fichier(s) joint(s) non déposé(s) : le compte « <nom> » n'écrit pas dans ce projet au
    point ; les écritures qui les portent restent à envoyer (K écriture(s) retenue(s), suivantes comprises) » quand une
    écriture en attente porte un contenu refusé ; sinon (ligne déjà acceptée dont le point a perdu le contenu) « … ;
    aucune écriture en attente ne les porte (nouvel essai de dépôt à chaque synchronisation) ». Le compte est nommé par
    le nom gardé avec l'écriture retenue, sinon par le nom du titulaire qui envoie, au registre des comptes du poste ;
    « le compte de ce poste » seulement quand aucun nom n'est connu [V, `sync/service.ts:3036-3064` à `28479a52`].
    Sur un poste à plusieurs comptes, la recherche de l'écriture qui porte le contenu refusé ne voit aujourd'hui que les
    écritures du titulaire (`:3039`) : défaut mineur de la relecture, corrigé par **T3a-f** (toute écriture en attente
    du poste, le compte nommé restant le titulaire dont le dépôt est refusé) ;
  - **`filesDenied` est un verdict de passe** (même source, l. 114) : « `filesDenied` est un verdict de passe : vidé avec
    `filesPending` au début de chaque passe d'envoi ; le bilan reflète la dernière passe. » [V, `sync/service.ts:2664-2667`] ;
  - (c) **lecture inchangée** : `GET` et `HEAD` d'un contenu restent ceux de la tête (`authority.ts:2221-2262`). Le
    « choix (ii) » de la v12 est retiré (§2.10 : lecteur en retard, L4.7b D1 ; `HEAD` partagé). La lecture d'un contenu
    par un compte qui ne lit qu'une partie du projet est T5 ;
  - T3a ne touche ni la boucle d'envoi ni le tirage : dans `sync/service.ts`, seulement l'initialisation du cycle et une
    ligne du bilan.
- Limite [P] : un compte qui n'a plus aucune écriture dans le projet garde ses écritures à envoyer retenues tant que le
  droit manque (comportement de la tête ; motif désormais exact) ; la sortie de cette retenue est un point technique
  (§4.3 point 11), hors de T3a.
- Fichiers : K : `src/backend/modules/access/service.ts` (`accountWritesInProject`), `src/backend/sync-server/authority.ts`
  (ligne du `PUT`, `:2206`), `src/backend/modules/sync/contents.ts` (lecture du `403`, `:104`, `:610-644` ; champ
  `filesDenied` de `ContentCycle`), `src/backend/modules/sync/service.ts` (initialisation du cycle, `:428` ; ligne du bilan,
  `:3025-3050`) ; essai nouveau `tests/integration/sync-depot-ecrivain-limite.test.ts` ; essais existants relus en tête de
  tranche, sans changement attendu : `sync-contents.test.ts`, `sync-contenus-point.test.ts`, `sync-k14-contrat.test.ts`,
  `sync-flux.test.ts`, `sync-sec-serveur.test.ts`, `sync-envoi-contenu-renvoye.test.ts`, `sync-portee-copie-stable.test.ts`,
  **`sync-fichiers-introuvables.test.ts`**, **`meetings-attachments.test.ts`**, **`meetings-attachments-indisponibles.test.ts`**,
  `collaboration-l7-preuve.test.ts` ; un essai existant qui attendrait un `403 no_write_access` lu comme jeton refusé est
  adapté, avec la raison écrite.
- Essais (`sync-depot-ecrivain-limite.test.ts`) :
  (1) **écrivain des seules réunions** : rôle de lecture, plus une permission d'écriture du groupe `meetings` de portée
  « type de la réunion » sur Alpha ; il joint un fichier à une réunion : dépôt `200`, opération appliquée au point, ligne
  et contenu sur un autre poste, empreinte égale ; rouge à la tête (`403`, opération retenue, bilan « jeton refusé ») ;
  (2) **écrivain sous règle** (cas de la sonde du relecteur) : rôle de lecture, plus `meetings.addAttachment` sous la
  règle `{ op: 'filled', field: 'date_reunion' }`, attribué sur Alpha ; réunion datée : dépôt `200`, opération appliquée,
  A reçoit la pièce et son fichier (`HEAD` `200` au point) ; rouge à la tête ;
  (3) **invariant « opération acceptable ⇒ dépôt accepté »**, table de configurations sur Alpha : aucune écriture ;
  écriture de portée « type de la réunion » ; écriture de portée d'un autre type ; permission à règle remplie ; permission
  à règle non remplie ; portée objet sur la réunion ; administrateur de l'espace ; **écriture (nature `write`) attribuée sur
  Beta seulement → opération refusée, dépôt refusé sur Alpha** (rangée du constructeur, notes l. 112) ; pour chacune, si
  la décision du point accepte `meetings.addAttachment` sur une réunion d'Alpha (décision sur l'objet),
  `accountWritesInProject` est vrai ; rouge si la fonction est calculée comme `accountWritesProject` (cas règle, type et
  objet) ; et le cas **« compte désactivé gardant une attribution d'écriture sur Alpha → dépôt refusé (témoin : actif →
  accepté) »** (même source), avec le compte inconnu (refusé) [V, `sync-depot-ecrivain-limite.test.ts:190-247`] ;
  (4) **dépôt refusé, opération retenue** : droit d'écriture retiré au point après un ajout fait hors ligne ; `PUT`
  `403 no_write_access` ; l'opération reste à envoyer, jamais acceptée sans son contenu (aucune ligne au point ni sur un
  autre poste) ; bilan « non déposé(s) : le compte … n'écrit pas dans ce projet », sans « jeton refusé » ; rouge à la tête
  (message du jeton) et rouge si l'opération part (mutation (b) de la v12) ;
  (5) **un refus de dépôt n'arrête pas les autres** : même cycle, second contenu d'un projet Beta où le compte écrit :
  déposé (`200`) ; rouge à la tête (`HEAD` arrêtés, `contents.ts:610-612`) ;
  (6) **jeton refusé réel** (`403`, code `forbidden`) : lu comme aujourd'hui (arrêt des `HEAD`, message du jeton) ; rouge si
  T3a lit tout `403` comme un refus de dépôt ;
  (7) **lecteur en retard** (L4.7b D1) : l'écrivain de (1) ajoute puis retire une pièce avant l'envoi ; un lecteur qui
  tire ensuite reçoit le contenu au rejeu de l'ajout, sans « introuvable » ; rouge à la tête (dépôt refusé) et rouge si la
  lecture est restreinte aux contenus désignés ;
  (8) permission à règle non remplie au point (règle « lieu rempli », lieu effacé par A avant que B ne tire) (texte du
  rappel de la relecture, notes l. 115 : la date est obligatoire et ne peut pas être effacée par l'API ; la v13 écrivait
  « réunion sans date ») : dépôt `200` (sur-approximation), opération refusée au point avec le motif de la règle, présenté
  à l'auteur ; aucune ligne `meeting_attachments` au point ni ailleurs ;
  (9) compte sans aucune écriture dans le projet : `403 no_write_access` au dépôt, comme aujourd'hui ;
  (10) essai de structure : aucune méthode `always` du catalogue n'a de paramètre de référence de fichier
  (`FILE_REF_PARAM`, `core/contracts/capture.ts:234`) ; rouge sinon (le dépôt devrait alors être ouvert à tout compte) ;
  (11) dépôt refusé sans écriture en attente qui le porte (ligne acceptée, contenu perdu au point) : bilan sans « restent
  à envoyer », compte nommé (essai ajouté par le constructeur, notes l. 113) ;
  (12) dépôt refusé à la première passe puis accepté à la seconde : `filesDenied` vidé à chaque passe comme
  `filesPending`, rien dit « non déposé » (même source ; titre de l'essai à corriger par T3a-f).
- Terminé quand : (1) à (12) verts sur l'assemblage ; suites `sync-contents*`, `sync-contenus*`, `sync-flux*`, `sync-sec*`,
  `sync-fichiers-introuvables*`, `meetings-attachments*` vertes ; §2.10 tel qu'écrit.
- Dépend de : rien de non construit (`fuites-historique-listes` intégré, `e7c7ed4d`). Suites de fichiers : `authority.ts`
  avant T0r ; `access/service.ts` avant FRR d'`uc08-visibilite` ; `sync/service.ts` **avant T1c** (§3.2, §3.3). Aucune
  décision du propriétaire.
- **Livré** [V, `git show --stat 7129ee55`, message du commit] : `access/service.ts`, `sync/{contents,service}.ts`,
  `sync-server/authority.ts`, essai nouveau `sync-depot-ecrivain-limite.test.ts` ((1) à (12), plus le partage d'une
  transcription par un éditeur qui a `recordingShares.publish` sans `items.create`) ; « Relectures adverses approuvées
  (construction, finitions) » ; journal des contrats `docs/CONTRACTS.md:426` (`ContentCycle.filesDenied?`, champ
  facultatif) ; `STATUS.md:89`. Défauts mineurs de la dernière relecture : T3a-f.

**T3a-f — Finitions de T3a et de T2c** (nouvelle, v17 ; K pour `sync/service.ts`, FORMATS pour l'essai des documents ;
zone de la session SD ; prête à la v17 ; **construite et livrée par la session SD** (v18 : `3fc1dfe`, `c76c0dd` ;
relecture hostile approuvée ; v18.1 : **intégrée** par `fdb6bc69` [V], registre encore « prévu », §3.5 demande 12) ;
défauts mineurs des dernières relectures de T3a et de
T2c, notes des constructeurs du 2026-10-20, l. 119-121 et 133-136)
- **Une seule tranche** [P] : quatre corrections courtes, sans contrat ni migration, sur trois fichiers de la zone SD ;
  les deux parties (T3a, T2c) n'ont aucun fichier commun et se relisent ensemble. Une tranche `T2c-f` séparée
  n'apporterait qu'un second moment A et une seconde relecture pour un seul essai.
- Contenu [P] :
  - (a) **bilan faux sur un poste à plusieurs comptes** (`sync/service.ts:3036-3064`). Fait [V du relecteur de T3a,
    sonde retirée] : `chain()`, Lou en lecture seule et Max avec l'écriture de portée « type de la réunion » sur Alpha ;
    sur B, Max est choisi et joint un fichier ; B synchronise sous le jeton de Lou ; requêtes `HEAD 404` et `PUT 403`
    sous Lou ; l'écriture de Max reste en attente ; le bilan dit « 1 fichier(s) joint(s) non déposé(s) : le compte « Lou »
    n'écrit pas dans ce projet au point ; aucune écriture en attente ne les porte (nouvel essai de dépôt à chaque
    synchronisation), 1 en attente (autre compte ou ancien nœud) », alors que l'écriture de Max porte ce contenu. Cause
    [V] : la recherche ne lit que les écritures du titulaire (`AND account_id = ?`, `:3039`). Les données sont sûres
    (écriture gardée, rien de perdu).
    **Option retenue** [P] : la première des deux options du relecteur — choisir la fin de ligne en cherchant, parmi
    **toutes** les écritures en attente du poste (tout compte), une écriture qui porte un contenu refusé ; garder le
    décompte `deniedHeld` (« K écriture(s) retenue(s), suivantes comprises ») limité au titulaire, seul dont les
    écritures partent dans ce cycle ; garder le compte nommé : le titulaire, dont le dépôt est refusé (nom gardé avec son
    écriture, sinon registre des comptes du poste), jamais le compte de l'écriture trouvée. **Pourquoi pas la seconde**
    (« aucune écriture en attente de ce compte ne les porte ») : elle laisserait la seconde forme couvrir deux situations
    différentes — un fichier que le point a perdu (l'équipe ne l'a plus) et un fichier qui attend l'écriture d'un autre
    compte (rien n'est perdu) — alors que la fiche (texte du constructeur, ci-dessus) réserve cette forme à la « ligne
    déjà acceptée dont le point a perdu le contenu » ; la première garde ce sens exact. Coût : une lecture de plus des
    écritures en attente du poste (même borne `LIMIT 2000`), seulement quand un dépôt est refusé ;
  - (b) **titre de l'essai (12)** (`sync-depot-ecrivain-limite.test.ts:454`) : « droit rendu en cours de cycle » devient
    « premier dépôt de X présenté sous un compte sans écriture » (le montage change le compte du premier `PUT` de X,
    `:473` ; les droits ne sont pas rendus) ; corps et assertions inchangés ;
  - (c) **essai de course « fichier remplacé par un lien entre la mesure et la copie »** (`documents-one-gros.test.ts`,
    groupe « contrôle sur les octets copiés ») : doublure de `oneBeyondReader` autour de la vraie mesure, comme
    `shrinkAfterMeasure` (`:76`), qui remplace le fichier mesuré (17 Mio) par un lien vers un `.one` de 18 Mio juste
    après la mesure ; deux cas, chacun `it.skipIf(process.platform === 'win32')` (pas de `O_NOFOLLOW` sous Windows) :
    (c1) appel direct (`documents/service.ts:1829`) : attendu : refus `NOT_FOUND` « Fichier introuvable ou illisible. »,
    aucun document, aucune version, aucun temporaire, la cible jamais importée ; (c2) relevé d'une copie de travail `.one`
    (`:2017`), par `documents().syncExternal({ documentId })` (mode `explicit`) : attendu (**corrigé en v17.1**, mineur 2
    de la relecture de la v17) : **aucun refus** ; le relevé rend `[]`, **sans version** (le document garde sa seule
    version 1), aucun temporaire, la cible du lien jamais relevée : la copie illisible par `O_NOFOLLOW` (ELOOP) est passée
    en silence, `if (mode !== 'refuse') return null;` (`:2022`), comme une copie verrouillée, et relevée une fois lisible ;
    seul le mode `refuse` (appelé avant de remplacer la copie de travail, `:1690` et `:1959`) lève `INTERNAL` ; en mode
    `automatic`, la même ligne `:2022` passe la copie aussi (lecture du code, non essayé) [V, v17.1 : essai (c2) du relecteur, `relecture-v17/essais-t3af.patch`,
    rejoué dans un arbre jetable, `npx vitest run tests/integration/documents-one-gros.test.ts -t 'T3a-f'` : (c1) « refus
    : NOT_FOUND « Fichier introuvable ou illisible. » », (c2) « refus : aucun ; rendu : [] », version 1 seule, 2 essais
    verts ; mutation M4 (`noFollow` retiré de `:2017`) : (c2) rend `[{… "version":2}]` et rougit (« expected 2 to be 1 »)].
    La v17 annonçait « refus » pour (c2) : un constructeur aurait écrit une assertion fausse. Fait de la sonde du relecteur
    de T2c pour l'appel direct [V du relecteur de T2c, sonde retirée] : « Avec `noFollow`, l'appel direct est refusé
    (NOT_FOUND « Fichier introuvable ou illisible. », aucune version, aucun temporaire). Sans `noFollow`, la cible du lien
    (18 Mio) est importée comme document. » ;
  - (d) **en-tête de `documents-one-gros.test.ts`** (`:19`) : « les deux essais de liens sont ignorés sous Windows »
    devient le décompte vrai après (c) : trois essais de liens (dont « Windows simulé ») et deux gardes de course par
    lien, soit cinq essais ignorés sous Windows ;
  - (e) **phrase du guide 08** (`docs/guide/08-documents-modeles.md:82-83`, « copie trop volumineuse ») : **hors de la
    tranche**. `docs/guide/**` n'est pas dans la zone SD (registre l. 88 à `157fb758`) et sa file est celle d'UC08
    (l. 559 à `28479a52` : « les autres sessions demandent leur tour ») : demande à la coordination, avec le texte proposé
    (§3.5 ; faite depuis).
- Fichiers : `src/backend/modules/sync/service.ts` (ligne du bilan seulement) ;
  `tests/integration/sync-depot-ecrivain-limite.test.ts` (essai (13) nouveau, titre de (12), option de `chain()` pour
  un second compte) ; `tests/integration/documents-one-gros.test.ts` (deux essais, en-tête). Aucun contrat, aucune
  migration, aucun écran. **Ordre de passage** : aucun de ces fichiers n'est dans la table du registre (l. 543-559 à `28479a52`) [V] ;
  tous sont dans la zone SD (`src/backend/modules/sync/**`, essais `sync*` et `documents*`, l. 88 à `157fb758`) ; sur
  `sync/service.ts`, ordre interne à la fiche : T3a (intégrée) → **T3a-f** → T1c, réversible entre T3a-f et T1c (§3.2).
- Essais capables d'échouer :
  (13) **poste à deux comptes** (montage du relecteur ci-dessus) : bilan « … le compte « Lou » n'écrit pas dans ce
  projet au point ; les écritures qui les portent restent à envoyer », sans « aucune écriture en attente ne les porte »
  et sans « « Max » » ; l'écriture de Max reste en attente ; aucune ligne `meeting_attachments` au point ; **rouge à la
  tête** (seconde forme rendue) ; rouge aussi si la correction nomme le compte de l'écriture trouvée ; l'essai (11) reste
  vert et rougit si la correction rend toujours la première forme ;
  (c1), (c2) gardes de course par lien : verts à la tête ; **rouges si `noFollow` est retiré** de
  `documents/service.ts:1829` (c1 : la cible est importée) ou de `:2017` (c2 : une version 2 est créée depuis la cible de
  18 Mio) (mutations M3 et M4 de la relecture de T2c, qui laissaient tous les essais verts) ; (c2) n'attend aucun refus
  (v17.1, ci-dessus) ;
  (b), (d) : contrôles de texte : la commande
  `grep -c "it.skipIf(process.platform === 'win32')" tests/integration/documents-one-gros.test.ts` rend 5 (3 à la
  tête) et l'en-tête dit « cinq » ; le titre de (12) ne contient plus « droit rendu ».
- Terminé quand : (13), (c1), (c2) et les essais (1) à (12) de T3a verts sur l'assemblage, (13) rouge à la tête et
  (c1), (c2) rouges sous leurs mutations (sorties jointes au rapport) ; suites `sync-depot*`, `sync-contents*`,
  `meetings-attachments*`, `documents*` vertes ; aucune ligne du journal des contrats (texte du bilan seulement) ; sa
  rangée au §3.5, avec une ligne proposée pour `STATUS.md`, à sa livraison.
- Dépend de : T3a et T2c (intégrées). Aucune décision du propriétaire. Moment A : inscription de la tranche au registre
  par la coordination (§3.5).
- Estimation [H] : S, 1 à 2 cycles (§6 ; v18 : construite, 0).
- **Livraison (v18)** [V du constructeur et du relecteur ; rapports sous
  `/tmp/claude-0/-home-user-project-os-desktop/98775edd-a705-5db7-8dc4-96ebace828c8/scratchpad/sd/` :
  `rapport-t3af.md`, `relecture-t3af.md`, sorties dans `t3af/` et `relecture-t3af/`] : option (a) appliquée
  (`sync/service.ts:3036-3073`) ; (13) rouge à la tête et sous la mutation qui nomme le compte de l'écriture trouvée ;
  (11) rouge sous la mutation « toujours la première forme » ; (c1), (c2) rouges sous leurs mutations (`noFollow` retiré
  de `documents/service.ts:1829` ou `:2017`) ; **essai (14)** ajouté après la relecture (mineur 1 : contenu perdu au point
  et écriture en attente d'un autre compte qui ne le porte pas : seconde forme ; rouge si le prédicat `carries` est retiré
  de la recherche tout compte) ; borne `LIMIT 2000` dite dans le commentaire (mineur 2) ; commandes et résultats au
  §3.5. Limites : aucun essai sous Windows (cinq essais ignorés par conception) ; mode `automatic` de (c2) lu au code ;
  au-delà de 2000 écritures en attente du poste, la seconde forme peut être dite à tort, sans perte de données ; défaut
  préexistant de la boucle d'envoi relevé par la relecture : §4.3 point 29.

**`sd-FUITE-PC` — PC partagé : une modification n'est jamais enregistrée au nom d'un autre** (nouvelle, v18.1 ;
FORMATS pour `documents/**` et `renderer/features/documents/**`, zone SD ; REV-DO-3 (d) ; plan de reprise, l. 21 ; UC-26,
UC-27 ; estimation [H] : S, 2 à 3 cycles)
- **Décisions** [D] : REV-DO-3, bloc acté « Tout acter (Recommandé) » (`docs/revue/REVUE_2026-10-20.md:161`), point (d)
  « lecture seule sans droit, jamais au nom d'un autre » ; texte présenté au propriétaire : « Qui ne peut pas modifier un
  document l'ouvre en lecture seule ; une modification n'est jamais enregistrée au nom d'un autre. Exemple : Olga ouvre le
  CDC sur le PC de Marc ; Word l'ouvre en lecture seule. » (`docs/revue/domaine-D-2026-10-20.md:271-272`) ; D-Q14
  (« tout doit être traçable », `domaine-D-2026-10-20.md:159`) ; UC08-RELIRE-DOC (« Enregistrer comme nouvelle version »
  est un dépôt, `DECISIONS.md:218`). Pour un poste d'équipe, REV-DR-12 (b) (message clair sur le PC d'un collègue) est la
  tranche `sd-PC-COLLEGUE` (à chiffrer) ; `sd-FUITE-PC` vaut aussi en mode individuel à plusieurs comptes.
- **Cause vérifiée** [V, lecture du code à `976bcdce`, identique à `18ea335` pour ces fichiers ; constat de la
  coordination par sonde, `domaine-D-2026-10-20.md:348-350`, [V de la coordination]] :
  1. `documents.pathToOpen` est une **lecture** : `r('Ouvrir un document', 'documents', item('documentId'))`
     (`src/core/access/catalog.ts:301` à `976bcdce`, `:308` sur la branche SD) ; tout compte qui lit le document
     l'appelle ;
  2. sans `versionId`, `pathToOpen` (`src/backend/modules/documents/service.ts:2201-2229`) rend **la copie de travail**
     du document avec `readOnly: false` (`:2228`), quel que soit le droit d'écrire du compte : seul l'état du document
     (archivé, supprimé, projet non actif) donne la consultation de la dernière version (`:2216-2219`). Cette copie est
     écrite modifiable sur le disque (`writeFileAtomic(…, { readOnly: false, … })`, `:1923`), une par document
     (`document_details.working_path`), commune à tous les comptes du poste ; les fichiers de version, eux, sont écrits en
     lecture seule (`:1898`) ;
  3. l'écran ouvre ce chemin dans l'éditeur du poste (`src/renderer/features/documents/DocumentView.tsx:194-197`) et
     affiche « Ouvrir pour modifier » selon l'état du projet et du document, pas selon les droits (`:189`, `:223`) ;
  4. le relevé (`syncExternal`, `service.ts:2063-2077` → `syncOne`, `:1998-2052`) compare la copie à la dernière version
     par ses octets, sans savoir **qui** l'a modifiée ; il crée la version (`addFileVersion`, `:2041`, puis
     `insertVersion`, `:1590-1629`), qui inscrit `created_by = this.s.actor.name` (`:1627`), c'est-à-dire **le compte
     qui relève** ; même chose pour une copie OneNote (`oneExternalSnapshot`, `:2144-2162` ; `syncPreparedOne`,
     `:2165-2186`, version `:2177`) ;
  5. le relevé part tout seul, à l'ouverture de l'onglet Documents et à chaque retour dans la fenêtre
     (`DocumentsTab.tsx:47-50`, `:78-91`, mode `automatic`) ; et trois gestes « conservent » d'abord une copie modifiée
     par le même chemin, au nom de qui agit : régénérer (`service.ts:1690`), importer une version (`:1959`), archiver
     (`:2266`).
  Effet : Olga (Observatrice) ouvre le CDC, Word le modifie ; son relevé est refusé (`documents.syncExternal` est une
  écriture, `catalog.ts:300`) ; quand Bruno (Contributeur) ouvre Documents sur ce poste, la modification d'Olga devient la
  version 2 « de Bruno ». Entre deux écrivains d'un même poste (Léa, Bruno), même effet.
- **Correction proposée** [P] :
  - **(a) ouvrir sans pouvoir écrire, c'est consulter** : sans `versionId`, `pathToOpen` rend la dernière version, en
    lecture seule, comme pour un document figé (`:2216-2219`), quand le compte ne peut pas écrire ce document ; décision
    prise à blanc, la même que pour un appel de `documents.syncExternal` sur ce document (mécanisme `checkServiceWrite`
    que le module emploie déjà pour le report d'un écart, `service.ts:2496-2530`) [P ; le moyen exact est le choix du
    constructeur]. L'écran dit « Consulter » à ce compte (droit lu sans trace par `permissionFor`, comme
    `ItemEditor.tsx:102-106`). `pathToOpen` reste une lecture : `catalog.ts` n'est pas touché ;
  - **(b) marque d'ouverture** : quand `pathToOpen` rend la copie de travail pour modifier, il inscrit sur le document le
    compte qui l'ouvre et l'instant (deux colonnes de `document_details` ; migration du module `documents`) ; toute
    nouvelle version enregistrée l'efface ; la marque est propre au poste (le module n'a pas de `replication` aujourd'hui ;
    T3 la déclare propre au poste) ;
  - **(c) relevé attribué** : une copie modifiée n'est enregistrée qu'**au nom du compte de la marque, et par lui** —
    relevé automatique, « Vérifier les fichiers modifiés », « Enregistrer comme nouvelle version » et conservations avant
    régénération, import d'une version et archivage ; si la marque désigne un autre compte, rien n'est enregistré : le
    document est montré « modifié hors de l'application après une ouverture par « Léa » », et un geste explicite d'un
    autre compte (régénérer, importer une version, archiver, « Enregistrer… ») est refusé avec ce message, la copie
    restant intacte ; si aucune marque ne couvre la modification (fichier modifié hors du logiciel, ou avant la
    migration), le relevé automatique n'enregistre rien et le dit ; seul le geste explicite « Enregistrer comme nouvelle
    version » d'un compte qui peut écrire l'enregistre, **à son nom**, avec la note « modification faite hors de
    l'application, d'origine inconnue, enregistrée par <compte> » : c'est un dépôt (UC08-RELIRE-DOC), jamais au nom d'un
    autre [P ; §4.3 point 30] ;
  - **(d) copies OneNote** : même règle dans `oneExternalSnapshot` et `syncPreparedOne` ;
  - **(e) contrat** : un état de la copie de travail dans `DocumentDetail` (« modifiée après une ouverture par X », ou
    « d'origine inconnue ») : commit de contrat additif en tête de tranche (§2.12), journal par la coordination.
  Limite écrite : le logiciel ne sait pas qui tape dans Word sur une session Windows partagée ; la marque dit qui a
  **ouvert la copie par le logiciel** ; une copie modifiée à la main par un autre compte n'est jamais attribuée au compte
  qui relève (cas « origine inconnue »).
- **Essais capables d'échouer** (fichier nouveau `tests/integration/documents-pc-partage.test.ts`, comptes « Olga »
  (Observateur), « Léa » et « Bruno » (Contributeurs) sur un même espace) :
  (1) Olga : `pathToOpen({ documentId })` rend `readOnly: true` et le chemin d'une **version**, jamais `working_path` ;
  **rouge à la tête** (`readOnly: false`, sonde 2 de la coordination) ;
  (2) le fichier rendu à Olga n'est pas inscriptible (`fs.accessSync(chemin, fs.constants.W_OK)` lève une erreur hors
  Windows ; attribut lecture seule sous Windows) ; rouge si la copie de travail est rendue ;
  (3) Olga écrit dans la copie de travail par le système de fichiers ; Bruno, même espace : relevé automatique
  (`automatic: true`), puis « Vérifier » (projet) : **aucune version** ; le document dit « origine inconnue » ; **rouge à
  la tête** (v2 `created_by` Bruno) ;
  (4) Léa ouvre (`pathToOpen`) et modifie ; Bruno relève (automatique, projet, document) : aucune version ; le relevé d'un
  document par Bruno est refusé avec un message qui nomme Léa ; Léa relève : v2 `created_by` Léa ; rouge si la marque est
  ignorée ;
  (5) Léa a ouvert et modifié ; Bruno régénère, importe une version, archive : chaque geste est refusé (message qui nomme
  Léa), aucune version, copie intacte (empreinte égale) ; **rouge à la tête** (version « de Bruno » créée par la
  conservation) ;
  (6) origine inconnue, geste explicite de Bruno « Enregistrer comme nouvelle version » : v2 `created_by` Bruno, note
  « … d'origine inconnue, enregistrée par Bruno » ; le relevé automatique, lui, n'a rien enregistré ;
  (7) OneNote : au-delà de 16 Mio (sans lecteur, tourne partout) et en deçà (lecteur ; ignoré si le lecteur est absent,
  comme `documents-one*`) : mêmes résultats que (4) ;
  (8) non-régression : un compte seul, ou le compte de la marque : ouvrir, modifier, relevé automatique → version à son
  nom ; une nouvelle version efface la marque (après la v2 de Léa, Bruno ouvre et enregistre sa v3) ; suites
  `documents*` vertes ;
  (9) la marque ne quitte pas le poste : passage en équipe et `sync.join` : l'état initial et l'archive ne la portent pas
  (rouge si les colonnes sont copiées ; à revoir avec T3) ;
  (10) écran : Olga voit « Consulter », jamais « Ouvrir pour modifier » (essai de composant ou e2e `documents.spec.ts`) ;
  rouge si le libellé ne suit que l'état du projet.
  Mutations exigées à la relecture : chaque garde retirée tour à tour (décision de (a) ; inscription de la marque ; test de
  la marque dans `syncOne`, dans `oneExternalSnapshot` et `syncPreparedOne`, et dans chacune des trois conservations) rend
  au moins un essai rouge.
- **Fichiers** : FORMATS (zone SD) : `src/backend/modules/documents/{service,index,migrations}.ts`,
  `src/core/contracts/api/documents.ts` (commit de contrat, journal par la coordination),
  `src/renderer/features/documents/{DocumentView,DocumentsTab}.tsx`, `tests/integration/documents-pc-partage.test.ts`
  (nouveau) ; à l'intégration, entrée de la migration dans `tests/unit/migrations-frozen.test.ts` (coordination). Ni
  `sync/**`, ni `catalog.ts`, ni `access/service.ts`.
- **Ordre de passage** : `documents/service.ts` : ordre proposé `uc08-REGEN` → `sd-FUITE-PC` (§3.5, demande 13 ; les
  deux tranches touchent des fonctions disjointes : `generate` d'un côté ; `pathToOpen`, `syncOne`, `oneExternalSnapshot`,
  `syncPreparedOne` de l'autre ; la seconde rejoue les essais de la première) ; `documents/index.ts` : `uc08-FIP-a` y
  passe à son tour (registre l. 582), rang fixé au moment A de chacune ; `DocumentView.tsx`, `DocumentsTab.tsx`,
  `documents/migrations.ts` : zone SD, aucune autre tranche prise (§1.3 undecies, P-8) ; dans la fiche : après la
  livraison de T1c et le chiffrage (§3.3).
- **Terminé quand** : (1) à (10) verts sur l'assemblage, mutations faites ; relecture hostile approuvée ; titres des
  commits avec `sd-FUITE-PC` (O-20).
- **Dépend de** : rien de non construit ; décision prise (REV-DO-3 (d)) ; la règle « origine inconnue » est une
  proposition (§4.3 point 30). Pas de dépendance à la grille : la décision « peut écrire ce document » est celle
  d'aujourd'hui et suivra la grille quand celle-ci remplacera les rôles.

**Tranches ouvertes par la revue du 2026-10-20, à chiffrer** (v18.1 ; plan de reprise, (b) 2 et 3, (c) SD, (d) SD
point 3) [P]. Le serveur qui vérifie tout et l'écriture depuis une copie ne sont **pas conçus en détail ici** : le
**chiffrage** (étape 3 du plan, ordre 2 du §3.3) en donne la conception sommaire et l'estimation [H], que le propriétaire
valide avant toute construction (plan, (e) 4). Aucune estimation n'est inventée ici : chacune est « à chiffrer ».

| Tranche | Décisions [D] | Ce qu'elle fait (constat de départ) | Zone, fichiers probables | Dépend de | Estimation |
|---|---|---|---|---|---|
| **`sd-SRV-VERIF`** — le serveur commun vérifie tout | REV-DR-7 « Oui, en priorité (Recommandé) » ; REV-DR-8 « Oui, partout (Recommandé) » ; REV-DO-3 (a) côté serveur | le point refait, pour chaque écriture reçue, la décision « pour modifier, il faut voir » sur sa cible, et la règle de génération quand les documents passeront par lui ; constat : une écriture envoyée avec le jeton de Carla sur une décision qu'elle ne voit pas a été acceptée [V de la coordination, `equipe-2026-10-20.md:79-82`] | K : `sync-server/authority.ts` (`uc08-FIP-b` y prend aussi son tour, registre l. 582), `access/**` côté point (file d'`access/service.ts`, l. 576) | chiffrage validé ; contrat de la grille (coordination) pour les règles qu'elle change | à chiffrer |
| **`sd-ECRIT-COPIE`** — modifier depuis son propre PC sur une copie partielle | REV-DR-6 (« Depuis son propre PC (Recommandé) ») ; REV-DR-9 ; REV-DR-10 ; REV-DO-3 (b) ; REV-EQ-5 (e) | la copie partielle devient modifiable selon la grille : écriture captée, envoyée, vérifiée par le point ; refus au dossier de récupération avec le motif ; dépôt d'une nouvelle version d'un document lié ; en v1, aucun envoi à l'IA d'une copie partielle (message) ; aujourd'hui la copie est en lecture seule avec un bandeau [V de la coordination] | K : `sync/**` (`copies.ts`, capture), `sync-server/**` ; FORMATS : `documents/**` (dépôt depuis la copie) ; écrans | `sd-SRV-VERIF`, T1c, T0r ; pour les documents liés, T3 et T5 ; chiffrage validé | à chiffrer |
| **`sd-PC-COLLEGUE`** — message clair sur le PC d'un collègue | REV-DR-12 (b) | sur un poste d'équipe dont le jeton est celui d'un autre compte, le compte ouvert voit ce qu'il lit, ne modifie rien, et lit « faites-le depuis votre PC » ; aujourd'hui sa saisie est acceptée et ne part jamais [V de la coordination, `equipe-2026-10-20.md:331`] | K : `sync/**` ; écrans ; refus à l'appel : point de contrat à voir avec la coordination | `sd-JETON-PC` (titulaire du jeton par PC) | à chiffrer |
| **`sd-JETON-PC`** — un jeton par PC, retirable | REV-EQ-4 « Plusieurs PC par personne » | un jeton par PC, chacun nommé et retirable ; plus de révocation des autres jetons du compte (`authority.ts:2404-2406`) ; conflits entre les PC d'un même compte présentés comme les autres ; remplace « un jeton par compte » (CH-97, jamais inscrite) | K : `sync-server/authority.ts`, `contracts/api/sync.ts` (`sync.revokeAccountToken`, `:497`), `catalog.ts`, écrans de l'équipe | chiffrage | à chiffrer |
| **`sd-HEBERGE`** — poste du serveur commun et hébergements | REV-EQ-2 ; REV-EQ-3 | au choix selon l'infrastructure : machine dédiée allumée en permanence où le serveur commun démarre sans le logiciel (aujourd'hui arrêté avec lui, `hosting/service.ts:551`), PC d'un compte qui voit tout, PC réservé (remplace R-48 Q-17 : refus seulement si un autre exemplaire du même espace est récent, `:283-300`) ; serveur physique, VM, cloud ou VPS renseignables (aujourd'hui trois profils « conçu », `sync/service.ts:100-127`) ; aucun hébergeur imposé (D-26) | O (zone `hosting/**`, suspendue) : attribution demandée (§3.5, demande 19) ; `deploy/point/**`, `docs/exploitation/POINT_SYNCHRONISATION.md` | chiffrage ; attribution | à chiffrer |
| **`sd-CERT`** — certificat créé depuis le logiciel | REV-EQ-5 (d) | « Créer le certificat » dans l'écran d'hébergement, empreinte affichée ; aujourd'hui fichiers PEM fabriqués hors du logiciel (`HostingPage.tsx:213-216`, `POINT_SYNCHRONISATION.md:202-246`) ; composant de création à choisir et sa **licence évaluée avant adoption** (règle du dépôt) | O (zone `hosting/**`) : demande 19 | chiffrage ; évaluation du composant | à chiffrer |
| **`sd-DOC-ECRAN`** — écran Documents selon les droits, signaux | REV-DO-3 (e), (f), (g) | (e) boutons de modification absents pour qui ne peut pas modifier (D-UC08-3 ; aujourd'hui selon l'état du projet, `DocumentView.tsx:189`, `:223`) ; (f) copie temporaire restée après un export ou un aperçu signalée (seul l'export XLSB porte `warnings` aujourd'hui, `domaine-D-2026-10-20.md:378-379`) ; (g) OneNote illisible sous Windows signalé sur demande, liste « Modifié hors application » | FORMATS (zone SD) : `renderer/features/documents/**`, `documents/**` | `sd-FUITE-PC` (même écran) | à chiffrer |
| **Première version allégée des documents en équipe** (livrable du chiffrage, pas une tranche) | REV-EQ-5 (c) ; D-SD-0 reste la cible | découpe de T3 à T8 (125 à 181 cycles avant la v18.1 selon la coordination, `equipe-2026-10-20.md:227-228`) en ce qui vient avant et après la sortie ; dit si le dépôt d'un document lié depuis son PC (REV-DR-6, REV-DR-10) en fait partie (`domaine-D-2026-10-20.md:423-424`) | cette fiche | chiffrage | à chiffrer |

Ce qui n'est **pas** ouvert ici : la fuite de la régénération (REV-DO-3 (a)) est la tranche `uc08-REGEN` d'UC08, par
cession du passage de `documents/service.ts` (§3.5, demande 13) ; son pendant au serveur viendra avec T3 et
`sd-SRV-VERIF`. Le bouton « ajouter un fichier existant comme document » (REV-DO-3 (c)) et la ligne « Importer et
connecteurs » (REV-DR-11) relèvent de la grille (coordination) et des imports (SEC, T8) ; ils sont relevés au §4.2 quater.

**T3 — Documents de projet synchronisés** (jamais intégrée sans T3v)
- Contenu : `replication`, `create`, `recordVersion`, versions en attente et chaîne, `appliedOnReturn`, retour sauté
  (`onApplied`), **opérations désignées** (contrat et implémentation de T0 : N opérations par méthode ; `generate` ne pose plus
  `template_id` à l'appel), versions parallèles et
  prises d'acte, contenus reportés (§2.8 (c)), adoption, version sans contenu, `applyDivergence` rejouable, **port
  `onOwnReturn` des documents** (forme P ; appel de K livré par T0p), **déclaration `designatingMethods`** (`importFile`,
  `generate`, `importVersion`, `syncExternal`, `setArchived`, `applyDivergence`) et méthode captée
  `documents.writeArchived`, **migration `documents.0005` sans clés étrangères vers les modèles** (§2.9), inventaire :
  relevés de `documents` passés de `not-replicated` à `handled` ou `exception`, archivage sous R-ECR v7 (colonnes mixtes, contrôles de l'état à l'appel et au
  point, classes par cause), `refusedWrites` des documents, refus « document archivé » à l'appel et au point seulement,
  `refreshWorkingCopy`, **version de plus de 128 Mio gardée sur son poste avec message clair** (§2.4), **classement
  complet des méthodes `documents.*`** (§2.4 : captées, désignantes, `uncapturedMethods` pour les méthodes de modèle
  jusqu'à T4 et pour `adoptPendingVersions`, `stationMethods` pour `refreshWorkingCopy`, `pathToOpen`, `previewFile`,
  `previewPdf` et les autres lectures), contrat `stationMethods` et raison `station` pour elles (majeur 3 de la relecture
  de la v10), **règle de l'appel imbriqué d'une méthode `stationMethods`** (§2.4 ; majeur 4 de la relecture de la v11 :
  sans écriture, elle ne change pas la raison de l'opération appelante ; avec écriture, l'appelante prend `declared`),
  déclaration `writeForms: { document: 'P' }` (contrat de T6b), classement des méthodes de Documents dans la liste des
  champs saisis.
- Fichiers : COORD : `types.ts` (`stationMethods`, `projectPath`, `syncFacts`), `api/dispatcher.ts` (`stationMethods` →
  raison `station` ; exception de l'appel imbriqué à `:245`), `app/backend-app.ts` (politique de capture : liste
  `station`, `:164-168`) ; K : `sync/recovery-fields.ts`, `core/sync/protocol.ts`, `core/access/catalog.ts`,
  `sync/{contents,service,realign}.ts`, `sync-server/authority.ts` ; FORMATS : `documents/**`,
  `contracts/api/documents.ts` (non additif), `renderer/features/documents/**` ; essai d'inventaire
  `tests/integration/assert-writable-inventory.ts` (classement des relevés de `documents`, après T0n).
- Essais existants : 20 fichiers d'essai de `generate` et `syncExternal` (typage).
- Essais nouveaux (deux postes, un point réel) : (1) A génère, B retrouve objet, version, fichier ; **(1b) B reçoit le
  document généré alors qu'il n'a pas le modèle (les modèles ne sont pas répliqués avant T4) : aucune erreur de clé
  étrangère, aucun `receivedFailed`, « modèle non disponible sur ce poste », état réduit servi, réalignement accepté,
  espace qui se rouvre (rouge sans `documents.0005`)** ; (2) B relève, A
  reçoit v2, copie non remplacée ; (3) hors ligne des deux côtés : v3 et v4 identiques partout, v4 parallèle partout ;
  (4) droit retiré : en attente avec motif ; (5) lecteur d'un autre projet : 404 ; (6) redémarrage avec version en
  attente ; (7) point ou poste ancien ; (8) gain et perte de portée avec version en attente ; (9) éditeur qui ne
  verrouille pas ; (10) document nouveau hors ligne ; (11) version reçue sans contenu ; (12) restauration comme copie,
  adoption, inscription : aucun renvoi ; (13) trois retours du focus : une seule version en attente ; (14) R-ECR (i) à
  (viii) sur `setArchived`, plus (iii-X) archivage du même document sur deux postes et (v-X) archivage puis
  désarchivage retenu, `archived_at`/`archived_by` compris ; (15) `applyDivergence` rejouée : même valeur ; (16)
  réalignement entre acceptation et tirage : ligne en attente retirée, base avancée ; (17) archivage sur A, nouvelle
  version sur B : version refusée au point avec motif, gardée en attente ; (18) taille maximale d'une opération
  `recordVersion` < 4 Mio ; (19) archivage d'une copie modifiée, un seul poste qui écrit : A, B et le point identiques ; **(19b) le journal de A ne
  porte que deux opérations `pending` (`recordVersion`, `writeArchived`), aucune ligne pour `setArchived`, aucune
  `local / multi-transaction` (rouge sans la raison `designating` ou avec deux transactions)** ;
  (20) perte de projet : contenus des versions du projet perdu **versés au dossier de récupération** (T1c) et non
  comptés retirés, sauf ceux désignés par une ligne gardée ; (21) port des documents appelé au retour, une fois par
  opération (mécanisme de K prouvé en T0p) ; **(22) [H] B archive un document sans tirer, A clôture le projet : archivage refusé au point, conflit
  `refused-write` sur B ; « garder celle du point » → trois espaces identiques ; « prendre acte » → divergence dite.
  Rouge sans T0r et le port des documents** ; **(23) (ix) A enregistre une version (acceptée), B archive le document
  sans tirer : la version reçue est écrite sur B, archivé ou non, aucun `receivedFailed`** ; **(24) document créé hors
  ligne, refusé (projet clôturé) : conflit présenté ; « garder celle du point » offert : la copie de travail, les
  versions en attente et les métadonnées vont au dossier de récupération, l'objet est retiré ici ; « prendre acte » le
  garde « non synchronisé »** ; **(25) opérations désignées : `importFile` en équipe inscrit `documents.create` puis
  `documents.recordVersion`, rejouées au point avec les mêmes identifiants. Rouge si elles sont produites par un appel
  imbriqué** ; **(25b) `importFile`, `generate` (document nouveau et document existant), `applyDivergence` en équipe,
  horloge réelle et horloge à pas : A, B et point identiques (empreintes), heures comprises** ; **(25c) pour chaque
  opération désignée, les événements locaux portent son `operation_id`, égal à celui du point et de B ; `applyDivergence` :
  deux identifiants distincts, l'événement de la donnée porte le premier, `divergence_applied` le second** ; **(26)
  version de plus de 128 Mio : enregistrée sur ce poste seulement, « en attente, trop grosse », sans numéro, message clair,
  aucune opération retenue derrière elle, `pathToOpen` ouvre le fichier ; (26b) la version suivante (moins de 128 Mio)
  part avec `baseVersionId` = la dernière version acceptée : le point ne reçoit jamais une base inconnue** ; **(27)
  `recordVersion` refusée (document archivé ou projet clôturé au point) : ligne en attente avec motif, deux choix (garder
  en attente ; verser au dossier)** ; **(28) `generate` sur un document existant avec un autre modèle, `recordVersion`
  refusée (document archivé au point) : `template_id` inchangé sur le poste d'origine, ligne en attente avec motif** ;
  **(29) la même opération acceptée : `template_id` écrit au retour, identique sur A, B et le point** ; **(30) `generate`,
  `syncExternal` et `applyDivergence` en équipe : aucune ligne d'hôte au journal ; seules les opérations désignées partent** ;
  **(30b) `importFile` et `importVersion` en équipe : aucune ligne d'hôte au journal (ni `pending`, ni `local / local-path`) ;
  rouge si `local-path` est testé avant `designating`** ; **(25d) essai de structure : chaque méthode `documents.*` du
  catalogue est dans une seule des listes du §2.4 ; rouge si une méthode manque ou figure deux fois** ; **(25e) en équipe,
  A, A2 (même compte) et B : chaque méthode de modèle appelée sur A est journalisée `local / declared`, le point ne reçoit
  rien (compteur d'opérations inchangé), B et A2 inchangés ; `refreshWorkingCopy`, `pathToOpen`, `previewFile`,
  `previewPdf` appelés sur A : aucune ligne au journal, rien au point ; après ouverture et confirmation de l'avertissement
  sur A, A2 n'a ni `document_version_seen` ni `document_active_content_ack` ; empreintes des tables répliquées de A
  inchangées par chaque appel `stationMethods` ; rouge si une méthode est captée** ; **(25f) appel imbriqué depuis une
  opération captée** (majeur 4 de la relecture de la v11) : une méthode captée d'un module témoin (comme `packs.create`,
  `packs/service.ts:154`) appelle en imbriqué `documents.getTemplate`, puis `documents.listTemplates` : l'opération reste
  `pending`, part au point, y est rejouée, et arrive sur B ; rouge si elle devient `station` (ligne retirée du journal,
  `sync/service.ts:1308-1316`) ; **(25g) même opération, mais la méthode imbriquée est une méthode `stationMethods` qui
  écrit sa marque** (`pathToOpen` d'une version, qui pose `document_version_seen`) : l'opération est journalisée
  `local / declared` (« écrite localement, non synchronisée »), visible au journal ; rouge si sa ligne disparaît (état
  nul) ; (25h) une méthode captée qui appelle `sync.status` ou `workspace.current` en imbriqué garde le comportement actuel
  (`STATION_METHOD_PATTERNS` inchangés).
  E2e : version de A ouvrable sur B.
- Terminé : critère C5 satisfait sur l'assemblage sous Linux, **avec T3v intégrée dans le même moment**.
- Dépend de : T0, T0k, T0p, T0r, T0n (inventaire), T1c, T1d, T2, T2c, T3a ; T2b et T6b intégrées (le module documents
  est en forme P) ; D-SD-0, D-SD-1, D-SD-4 C, D-SD-5, D-SD-13, D-SD-14 prises [D]. D-SD-4 C : aucune tranche de reprise des espaces existants.

**T3v — Validation en équipe (R-VAL v4)**
- Fichiers : COORD : `types.ts` (`conflictGuards`) ; K : `sync-server/authority.ts` (K1, K2), `sync/service.ts` (K2, K3,
  `CONFLICT_CHOICES`), `sync/index.ts` (`resolveConflict`), `core/sync/conflicts.ts`, `ConflictsSection.tsx` (K4) ;
  FORMATS : `documents/{service,migrations,index}.ts` (`documents.0006` : `document_validations`,
  `document_version_seen`, `document_active_content_ack`), `DocumentView.tsx`, `contracts/api/documents.ts` (additif).
- Essais : §2.7, (1) à (12), dont **(10), (10b) et (11), garde de D-SD-13 A** (version arrivée ouverte par le compte qui
  revalide, sur ce poste ; « prendre acte » absent).
- Terminé : A, B et point identiques après chacun des arbitrages offerts ; S4 vert ; intégrée avec T3.
- Dépend de : T3 (développée après, intégrée ensemble) ; T0 ; D-SD-13 A prise [D].

**T3b — Avertissement de contenu actif reçu** (D-SD-6 A [D] : « une version à contenu actif (macros, scripts) reçue
d'un autre membre déclenche un avertissement avant sa première ouverture sur ce poste »)
- Contenu [P] : une marque propre, `document_active_content_ack` (table créée par T3v, §2.3), posée **seulement** quand la
  personne confirme l'avertissement. L'avertissement est montré avant le **premier aperçu** (`previewFile`, `previewPdf`)
  et avant la **première ouverture dans l'éditeur** (`pathToOpen`) de la version sur ce poste, chacun avec sa marque
  (`gesture`). Raison : la v9 réutilisait `document_version_seen`, qu'un simple aperçu remplit ; l'ouverture suivante dans
  l'éditeur n'était plus précédée de l'avertissement (défaut majeur 5 de la relecture de la v9). Avertir aux deux gestes
  tient la décision quelle que soit la lecture du mot « ouverture » (aperçu ou éditeur) : aucune interprétation n'est
  retenue à la place du propriétaire. Une version créée sur ce poste, ou par le même compte, n'avertit pas (« reçue d'un
  autre membre »).
- Fichiers : FORMATS : `documents/service.ts`, `DocumentView.tsx` (et le dialogue d'aperçu des documents).
- Essais : (1) version à macros de A, aperçu sur B : avertissement avant l'aperçu ; puis `pathToOpen` : avertissement
  avant l'ouverture (rouge si la marque de l'aperçu suffit) ; (2) deuxième ouverture du même geste : pas d'avertissement ;
  (3) ouverture directe dans l'éditeur sans aperçu : avertissement ; (4) version sans contenu actif : aucun avertissement ;
  (5) version enregistrée par B lui-même : aucun avertissement ; (6) refus de l'avertissement : rien n'est ouvert, aucune
  marque.
- Terminé : parcours prouvé sur l'assemblage.
- Dépend de : T3+T3v.

**T3c — Travail non accepté : documents** (nouveau contenu ; K, FORMATS ; D-SD-9 A)
- Contenu : branchement des documents sur le dossier de récupération (T1c) : lignes `document_pending_versions` d'un
  projet perdu ; document créé puis refusé (« garder celle du point » offert) ; `recordVersion` refusée (« verser au
  dossier ») ; descripteur `recover` des `refusedWrites` des documents.
- Fichiers : K : `sync/realign.ts` ; FORMATS : écran, port `refusedWrites` des documents.
- Essais : perte de portée avec copie modifiée, version en attente et pièce jointe en attente : tout dans le dossier,
  exportable, effaçable ; document créé puis refusé : (24) de T3 ; les comptes de T1c, T1b et T2 restent justes ;
  en ligne et hors ligne (rien n'est versé avant la reconnexion).
- Terminé : comportement décidé, prouvé en ligne et hors ligne.
- Dépend de : T3+T3v ; T1c. Ordre sur `realign.ts` : avant T4. Aucune décision du propriétaire.

**T3d — Transfert des gros fichiers : reprise après coupure et alerte de place** (nouvelle ; K, FORMATS ; D-SD-5)
- Décision [D, D-SD-5] : « Aucune limite de taille d'un document en usage individuel. En équipe, tous les fichiers
  doivent pouvoir passer : chantier à prévoir (transfert qui reprend après une coupure, alerte de place sur le point). »
- Contenu [P] :
  - **dépôt par morceaux avec reprise** : `PUT /v1/contents/<empreinte>` avec `Content-Range` (morceaux bornés sous le
    corps de 8 Mo du serveur, `server.ts:273`), état du dépôt (octets confirmés) lu avant de reprendre, assemblage au point
    puis contrôle de l'empreinte ; la lecture reprend de même par `Range` ; le poste garde l'avancement dans
    `sync_content_uploads` (reprise après coupure du réseau **et** redémarrage de l'application) ;
  - **levée de la borne de 128 Mio** (`CONTENT_MAX_BYTES`) pour les postes qui annoncent `contents-resume-v1` ; les
    autres gardent la borne actuelle ;
  - **alerte de place** : `/v1/health` rend la place libre du point (`freeBytes`) ; le point refuse un dépôt **avant de le
    recevoir** s'il ne tient pas (`insufficient_space`, avec la taille demandée et la place libre) ; l'écran du point
    (administration) affiche la place restante et alerte sous un seuil réglable (valeur par défaut à mesurer en T3d
    [H]) ; le poste vérifie sa propre place avant de télécharger ; les dépôts partiels abandonnés sont retirés après
    7 jours comme les orphelins ;
  - **progression et reprise visibles** dans l'écran du document ; l'action explicite « Envoyer à l'équipe »
    (`documents.resendOversize`) renvoie une version restée sur son poste faute de place ou de borne (§2.4).
- Fichiers : K : `core/sync/protocol.ts`, `sync/contents.ts`, `sync/service.ts`, `sync-server/{authority,contents,server}.ts`
  (`/v1/health`, `server.ts:436`), migration de `sync` ; **O : `modules/hosting/{service,index}.ts` et
  `renderer/features/hosting/HostingPage.tsx` (écran d'administration du point, absent de la v8)** ; FORMATS :
  `documents/**` (`resendOversize`), écran.
- Essais (point réel) : (1) fichier de 500 Mio de A vers B, empreinte égale ; (2) coupure du réseau à 40 % : reprise à
  l'octet confirmé, sans renvoi du début (compteur d'octets envoyés) ; (3) redémarrage de l'application pendant le
  dépôt, puis reprise ; (4) place insuffisante au point : refus `insufficient_space` avant réception, message avec les
  tailles, alerte affichée sur l'écran d'administration du point (`HostingPage.tsx`), seuil réglable ; (5) place insuffisante sur le poste qui reçoit : message avant le
  téléchargement ; (6) empreinte finale fausse : contenu rejeté, partiel retiré ; (7) partiel abandonné retiré après 7
  jours ; (8) deux postes qui déposent le même contenu : un seul exemplaire ; (9) compte sans droit : 404 ; (10) poste sans
  `contents-resume-v1` : comportement actuel et message clair au-delà de 128 Mio ; (11) `resendOversize` ; (12) mémoire
  du processus bornée pendant le transfert : pic de `arrayBuffers + heapUsed`, échantillonné toutes les 10 ms, inférieur à la
  valeur de départ + 64 Mio pour 500 Mio transférés (une copie entière en ajouterait 500 : l'essai peut échouer) [P] ; (13) mode individuel : aucun transfert, aucune borne.
- Terminé quand : (1) à (13) verts sur un point réel ; le sort d'un fichier de plus de 128 Mio n'est plus « reste sur
  son poste ».
- Dépend de : T3, T3a. Aucune décision du propriétaire. Ne traite **pas** la borne de 1 Gio de l'état servi : T3e.

**T3e — État servi au-delà de 1 Gio : rejoindre et réaligner un espace riche en documents** (nouvelle ; K, COORD pour
`backup/**` ; D-SD-5 ; mineur 6 de la relecture de la v10)
- Constat [V, lecture] : l'état initial et l'état réduit servis sont des sauvegardes de l'espace du point
  (`authority.ts:552-560`, `backup.create`), qui contiennent tout `files/` sauf les sauvegardes automatiques
  (`archive.ts:203-235`, `format.ts:130-132`) ; ils sont bornés à 1 Gio au point (`POINT_SNAPSHOT_MAX_BYTES`,
  `server.ts:107`, refus `413`) et à la réception (`SNAPSHOT_MAX_BYTES`, `sync/index.ts:333` pour `sync.join`,
  `sync/service.ts:4004` pour `snapshot?reduced=1`). Après T3, les fichiers des versions suivent leurs lignes. [H, à
  sonder en tête de T3e] : au-delà d'environ 1 Gio de documents (moins si le magasin du point et `files/documents/` portent
  les mêmes octets), un poste ne peut plus rejoindre l'espace ni se réaligner. D-SD-5 dit « En équipe, tous les fichiers
  doivent pouvoir passer » : cette borne doit être levée pour les fichiers.
- Contenu [P] :
  - **sonde de départ** : espace témoin de 1,2 Gio de versions ; `sync.join` et réalignement refusés à la tête (essai
    rouge gardé) ;
  - **état servi allégé** : pour un poste qui annonce `snapshot-lean-v1`, le point fabrique la sauvegarde **sans les
    octets** des fichiers gérés désignés par une ligne répliquée dont l'empreinte est au magasin du point (option nouvelle
    de `backup.create`, manifeste qui les marque « à lire au point ») ; le poste ouvre l'espace, puis lit chaque fichier par
    `/v1/contents` avec la reprise de T3d, comme une « version reçue sans contenu » (`contents.ts:658-664`), fichier par
    fichier, avec la place libre contrôlée avant ;
  - pendant la lecture, le document affiche « fichier en cours de réception » ; `pathToOpen` attend le fichier ; une
    coupure reprend ; un fichier absent du point est dit « fichier introuvable au point » ;
  - poste sans la capacité : comportement actuel, refus `413` lu avec un message clair (« l'état de l'équipe dépasse
    1 Gio : mettez l'application à jour ») ;
  - contrôles d'intégrité de l'ouverture et de l'audit : un fichier marqué « à lire au point » n'est pas une anomalie tant
    qu'il est attendu ; il le devient s'il manque après sa lecture.
- Fichiers : K : `core/sync/protocol.ts`, `sync-server/authority.ts`, `sync/{index,service,contents}.ts` ; COORD :
  `backup/{archive,index}.ts`, `core/backup/format.ts` (marque du manifeste ; CH-80, CH-81, CH-85 suspendus ou « prévu »,
  ordre à fixer au moment A) ; essais nouveaux.
- Essais (point réel) : (1) espace de 1,2 Gio : `sync.join` réussi, état servi < 64 Mio, fichiers lus ensuite, empreintes
  égales ; rouge à la tête (`413`) ; (2) réalignement du même espace : accepté, fichiers gardés ou relus ; (3) coupure
  pendant la lecture : reprise ; (4) redémarrage pendant la lecture : reprise ; (5) place insuffisante sur le poste :
  message avant la lecture ; (6) poste sans `snapshot-lean-v1` : message clair ; (7) audit d'intégrité : aucune anomalie
  pendant l'attente, anomalie si un fichier manque après ; (8) compte partiel (état réduit) : ne reçoit que les fichiers des
  projets qu'il lit ; (9) mode individuel : sauvegardes inchangées.
- Dépend de : T3d (reprise), T3. Aucune décision du propriétaire.

**T11 — Présence en direct et réglage d'équipe** (nouvelle ; K, FORMATS ; D-SD-7 ; inchangée par Q-SD-17)
- Décision [D, D-SD-7] : « Le choix est laissé à l'administrateur de l'équipe entre la présence en direct (« Marie
  modifie ce document », versions parallèles signalées) et la coédition en direct par un connecteur facultatif
  (Microsoft 365, ONLYOFFICE ou Collabora), après évaluation des licences et du coût ; sans ce service, la présence en
  direct s'applique. » Q-SD-17 [D] (§4.2 bis) précise le service de coédition ; elle ne change ni le défaut ni le repli.
- **Ce qui reste vrai après Q-SD-17** [P] : la présence est le mode par défaut et le repli de toute coédition (service
  absent, injoignable, non essayé sur ce poste, hors ligne) ; le mode `coedition` n'est accepté qu'avec un service de
  coédition, fourni (T13s ; v18.1 : retirée) ou existant (T13, T13m), dont le connecteur a passé son essai de connexion ; un document ouvert
  avec l'éditeur du poste (Word de bureau compris) reste sous la présence : la coédition simultanée dans Word de bureau
  suppose un document enregistré dans OneDrive ou SharePoint, SharePoint Server sur site compris [S, §1.3 octies] ;
  elle n'est offerte que par T13m, si sa vérification l'ouvre. Q-SD-17 (4) rapporte l'information donnée au
  propriétaire (« passe par le nuage de Microsoft ») ; la fiche la cite, sans la reprendre comme un fait (§4.3 point 20).
- Contenu [P] :
  - table `document_team_options` (`documents.0007`) et `documents.setTeamOptions` (nature administration) : option
    `concurrent_edit_mode` = `presence` (par défaut) ou `coedition`. **`coedition` n'est acceptée que si, sur le poste de
    l'administrateur, un connecteur de coédition a passé son essai de connexion réussi et tracé** (règle reprise de D-CF-11
    par proposition [P] : la décision vise « un connecteur apporté par une extension », « conçu » jusqu'à un test de
    connexion réussi et tracé ; les adaptateurs de coédition sont livrés avec l'application et la fiche leur applique la
    même règle ; un connecteur encore « conçu » est donc **refusé**, et non accepté comme la v8 l'écrivait par un
    contresens). Les connecteurs sont propres au poste (adresse et secret au coffre du poste) :
    chaque poste n'utilise la coédition que si son propre connecteur a passé son essai, sinon la présence s'applique avec
    un message (le connecteur du poste ne porte que l'adresse du serveur, aucun secret : T13) ; option
    `private_template_modes` (utilisée par T4p ; défaut `local` seul, et `team` avant T4p) ; écran d'administration
    d'équipe ;
  - **présence** : un poste qui ouvre un document pour le modifier publie « modifie » au point (`POST /v1/presence`,
    rafraîchi toutes les 15 s [P], durée de vie 60 s) ; l'état est en mémoire du point, jamais journalisé ni sauvegardé ;
    le document et la liste des documents affichent « Marie modifie ce document » aux comptes qui le lisent ; à
    l'ouverture par une autre personne : avertissement non bloquant (« Marie modifie ce document depuis 10:42 : si vous
    enregistrez aussi, deux versions parallèles seront signalées ») ; la **réservation** n'existe pas (D-SD-7 ne la retient
    pas) ;
  - détection de « modifie » : `pathToOpen` suivi d'une copie modifiée ou d'un fichier témoin d'éditeur [H] ;
  - hors ligne : aucune présence, aucune erreur ; au retour, les versions parallèles sont signalées (T3).
- Fichiers : K : `core/sync/protocol.ts`, `sync-server/authority.ts`, `sync/service.ts`, `core/contracts/api/sync.ts` ;
  FORMATS : `documents/{service,migrations,index}.ts` (`0007`), `contracts/api/documents.ts`, `core/access/catalog.ts`
  (K), écrans.
- Essais : (1) A ouvre pour modifier ; B voit « A modifie ce document » en moins de deux rafraîchissements ; (2) A ferme
  ou perd le réseau : la mention disparaît après 60 s ; (3) un compte qui ne lit pas le document ne voit rien et ne reçoit
  aucun nom ; (4) hors ligne : aucune présence ni erreur ; (5) A et B enregistrent chacun : deux versions parallèles
  signalées (T3) ; (6) rien dans le journal, les sauvegardes, les archives du point ; (7) seul l'administrateur change
  les options ; (8) avant T13, `setTeamOptions({ concurrent_edit_mode: 'coedition' })` est refusé (« aucun connecteur de
  coédition disponible »), la présence reste en place (essai sans connecteur, qui peut échouer) ; (9) poste sans
  `presence-v1` : rien, sans erreur ; (10) e2e de deux applications. Les essais d'un connecteur « conçu » ou essayé
  passent en T13 (la v9 les mettait ici, alors que `CoeditProvider` n'arrive qu'avec T13).
- Terminé quand : (1) à (10) verts sur l'assemblage avec un point réel.
- Dépend de : T3+T3v ; T3a (intégrée, `7129ee55`). Le mode `coedition` n'est accepté qu'avec T13. Aucune décision du
  propriétaire ; T11 ne dépend pas de l'avis juridique.

**T12 — Évaluation des licences et du coût des services de coédition** — **intégrée** (`f0a70fff`, 2026-10-19 ; COORD ;
D-SD-7)
- Livré [V, `git show --stat f0a70fff`, lecture] : `docs/conception/COEDITION_LICENCES.md` (206 lignes ; statut
  « évaluation partielle » ; approuvée au quatrième tour avec sept défauts mineurs inscrits à son §8). Les faits dont la
  source n'était pas joignable sont marqués [S] ou [N], jamais [V]. Conclusion « provisoire » par service (§5, l. 146-159) :
  ONLYOFFICE Docs communautaire « Possible sous conditions [H] » ; éditions payantes d'ONLYOFFICE « Non évaluable » ;
  Collabora CODE « À confirmer ; décrit par le fournisseur comme non destiné à la production [S] » ; Microsoft 365 « Non
  évaluable, avec deux conditions défavorables [S] » ; recommandation de la note : « ne lever T13 pour aucun service tant
  que le §6 n'est pas fait ».
- **Après Q-SD-17** : la note visait un serveur « externe, installé et exploité par l'administrateur, que le produit
  appelle par le réseau ; le produit ne l'embarque ni ne le redistribue » (§2, l. 69-71). Q-SD-17 demande l'inverse pour le
  serveur fourni : le produit le **fournit**. La note ne couvre donc ni la diffusion, ni l'installation, ni les mises à
  jour : c'est T12b. Les éditions payantes (prix du §3, points 1 et 3 de son §6) perdent leur poids : Q-SD-17 veut un
  serveur gratuit ; elles restent utiles pour un serveur **existant** d'une organisation (T13), sans changer le
  connecteur. Le point 4 de son §6 (Microsoft) passe à T13m ; le point 6 (essai réel) à T13 et T13s.
- La note n'est pas modifiée par la v14 (elle est approuvée et intégrée) ; T12b est une note nouvelle qui la cite.

**T12b — Évaluation de la fourniture d'un serveur de coédition libre avec le produit** (nouvelle ; **construite par la
session SD** (registre l. 88 à `157fb758` : « T12b puis T1c ») ; la rangée de `POINTS_A_VALIDER_LICENCE.md` est hors de
la zone SD : moment A demandé au §3.5, point 8 (v17.1, mineur 5 de la relecture de la v17) ; documentaire ; Q-SD-17 (1), (2), (4) ; refaite en v15 ; **v16 : verdict serveur par serveur sur un point courant (cas (ii)
du §4.4), WSL 2 dans les deux sens de flux, règle de licence et contrôles de construction du dépôt, correctifs de sécurité,
vérifications (1a), (1b), (3), (5) et (6) refaites et essayées sur des témoins** ; **v17 : installateur
d'ONLYOFFICE à prérequis embarqués à mesurer (sections 1 et 4), qui tranche la voie des correctifs (section 5, cas (v)),
limites gratuites par serveur (sections 6 et 10), contrôles (3b) et (6c) ajoutés et essayés** ; **v17.1 : bloc de
vérifications corrigé (titres, CRLF, limites, verdicts, marques, sources, rangée) et règle (6 ter)** ; **v18 : livrée
(`bffbfa6`, approuvée par la troisième relecture adverse ; fusionnée dans la branche d'intégration par `128724b4`,
§1.3 decies) ; contrôles (4 partiel), (6d) et (6e) ajoutés au bloc et règle (6 quater) : ce qui établit
`sous condition`** ; **v18.1 : sans objet pour la construction** (Q-SD-22, REV-EQ-1 : aucun serveur fourni), note
gardée comme information ; limites du bloc écrites (mineur 4 de la relecture de la v18), bloc inchangé et rejoué)
- Décisions [D] : Q-SD-17 (§4.2 bis), dont la réponse du propriétaire « je souhaite quelque chose intégré à l'outil dans
  l'installeur mais que cela reste gratuit », « Les deux, au choix de l'admin » (ONLYOFFICE et Collabora), et la lecture
  de la coordination (1) « un serveur de coédition libre et gratuit est fourni avec l'installateur, au choix de
  l'administrateur entre ONLYOFFICE et Collabora », « à confirmer par le propriétaire au besoin » ; D-16
  (`DECISIONS.md:24` : « Composants tiers à licences compatibles ; texte juridique avant diffusion »), D-29 (`:37`) ;
  H-05 (`DECISIONS.md:65` : « Installateur NSIS par utilisateur, non signé, sans mise à jour automatique »).
- **Point courant** (définition de la fiche [P], que la note reprend telle quelle) : un poste **Windows 10 ou 11, 64 bits**,
  qui fait tourner l'application Electron et y lance le point (`hosting.startLocal`, `hosting.ts:37-74`), installée par
  l'installateur **par utilisateur** (`perMachine: false`, `electron-builder.yml:94` ; ADR-0009,
  `ARCHITECTURE_DECISIONS.md:99-103` : « installation dans le profil utilisateur sans droits administrateur ») ; **sans
  Docker Desktop**, payant pour une administration [V, §1.3 octies, ajouts de la v16] ; **WSL 2 non activé au départ** :
  son activation demande un compte administrateur et la virtualisation [V, idem]. Un point installé à part (conteneur,
  systemd, service Windows ; `O-hebergement.md:24-29`) est évalué aussi, mais ne tient pas lieu de point courant dans le
  verdict.
- Contenu : une note nouvelle `docs/conception/COEDITION_SERVEUR_FOURNI.md`. Légende reprise de la note T12 ([V], [S],
  [N], [H], [P], [C]), avec **une règle de citation plus stricte** : après le §0, chaque `[V]` est de la forme `[V, src-N]`
  ou est suivi, avant le `[V]` suivant de la même ligne, d'une adresse `http…` ou d'un `fichier:ligne` ; chaque `src-N` est
  défini une fois dans la section finale « Sources », avec son adresse et sa date de lecture ; la légende et le §0
  (limites) en sont exceptés. Elle reprend les faits du §1.3 octies (v14 à v16) et les complète. Elle ne décide rien et ne
  rédige aucun texte juridique. Sections exigées, **titrées exactement `## 0. ` à `## 10. ` puis `## Sources`** (aucun
  autre titre de niveau 2) :
  0. **Limites** de l'évaluation et légende ;
  1. **Formes de diffusion**, pour chacun des deux serveurs, **rapportées à la lettre de Q-SD-17**, avec les obligations
     lues et les questions au juriste :
     - **F2a, paquet officiel dans l'installateur de Project OS** : le paquet non modifié du serveur est **dans** le fichier
       d'installation, programme séparé (processus et port distincts, échanges par HTTP seulement). **Applique la lettre**
       (« intégré à l'outil dans l'installeur »). Faits : AGPL §5 (agrégat, [V]) ; transmission du code objet avec la
       source correspondante (AGPL §6, [V]) ; MPL §3.2(a) et §3.3 ([V]) ; licences des composants tiers livrés
       (prérequis Windows d'ONLYOFFICE : Erlang, RabbitMQ, PostgreSQL, Redis [V, `exe/products.iss`] ; paquets d'une image
       Linux ou d'une distribution WSL [H]). À établir : faisabilité dans un installateur **par utilisateur** alors que
       l'installateur Windows d'ONLYOFFICE exige les droits d'administrateur (`PrivilegesRequired=admin`) et installe des
       services Windows [V, `exe/common.iss`, §1.3 octies] ; installation **hors ligne** : l'installateur principal
       télécharge ses prérequis chez leurs éditeurs [V, `exe/common.iss` l. 1488-1518], mais le dépôt de l'éditeur
       construit aussi un **installateur « Prerequisites »** qui les embarque (variantes `Dependency_AddBundled*`,
       `ExtractTemporaryFile`), lui aussi en administrateur [V, `Makefile` l. 51, 339, 543-544 ; `exe/prerequisites.iss`
       l. 49, 94-104, 181-210 ; `exe/products.iss` l. 87-331 ; §1.3 nonies] ; **avant de conclure sur F2a hors ligne** (et
       donc sur le cas (iv)), la section établit si cet installateur est **publié** (la version v10.0.0 n'en porte pas
       parmi ses actifs [V, §1.3 nonies] ; site de l'éditeur [N]) ou s'il faut le **construire** depuis les sources
       (cible `exe-pr`, prérequis dont les licences s'ajoutent à la rangée n° 18), et sa taille (section 4) ;
     - **F2b, installateur compagnon** livré à côté de Project OS (même page de téléchargement ou même support) : mêmes
       obligations que F2a. **S'écarte de la lettre** (« dans l'installeur ») : le serveur est fourni avec le produit, pas
       dans son installateur ;
     - **F1, téléchargement à la source** : l'installateur ou l'écran d'administration du point télécharge, à la demande
       de l'administrateur, le paquet officiel non modifié chez l'éditeur du serveur, vérifié par une empreinte publiée ;
       Project OS ne transmet aucun octet du serveur (précédent : WinSW, `deploy/point/windows/project-os-point.xml:5-7`).
       **S'écarte de la lettre** : rien du serveur n'est dans l'installateur ; il faut un accès à Internet au moment de
       l'installation. À établir : qui « transmet » au sens de l'AGPL §6 et de la MPL §3.2 ; ce qu'il reste à afficher
       (mentions de l'article 7) ; poste ou réseau sans accès à Internet ;
     - **F3, version modifiée** (marque, réglages compilés, correctifs) : à décrire pour l'écarter ou non [P] — AGPL §13
       (« if you modify the Program », [V]) et condition « Modified versions […] must carry prominent notices » ([V]) ;
     - pour chaque forme : sources offertes (où, combien de temps), mentions de l'article 7 dans l'interface (« À propos »
       de l'écran de coédition, [V] pour l'exigence), marques (« aucun droit » sur ONLYOFFICE ; nom « Collabora ») ;
     - **règle de licence du dépôt et son précédent** : « Copyleft fort (GPL/AGPL) exclu des composants distribués sans
       décision explicite » (`DEPENDENCIES.md:166-167`) ; **R-FONC002-ONE** (`DECISIONS.md:79`) accorde l'exception MPL
       « exclusivement » au lecteur ONE, « sans extension globale aux composants MPL », avec « accès aux sources couvertes
       correspondantes obligatoires ». La note écrit, comme **lecture [P] soumise au juriste et à la relecture**, que
       Q-SD-17 (« Remplace, pour la coédition, la ligne « Éditeur Office intégré (UC-26) » de `DEPENDENCIES.md` […], sous
       réserve de cet avis ») tient lieu de la décision explicite qu'exige la règle, pour ONLYOFFICE (AGPL) comme pour
       Collabora (MPL 2.0), sous réserve de l'avis ; que l'exception ONE ne s'étend pas à eux ; et qu'il leur faut une
       exception propre, aussi bornée (version, empreinte, sources, avis), sur le modèle de `ONE_MPL_EXCEPTION` ;
     - **contrôles de construction du dépôt** : `scripts/licences-lib.mjs:6` (`PERMISSIVE`, sans AGPL ni MPL), `:13`
       (`SHIPPED`), `:17-22` (`ONE_MPL_EXCEPTION`), `scripts/bundle-net.mjs:26-27` (refus d'un paquet regroupé hors des
       composants distribués ou sans licence permissive), `scripts/check-licenses.mjs:1-4`, `scripts/check-package.mjs:1-16`
       (contrôle des seuls dossiers nommés : `app.asar`, `engine`, `odb`, `access`, formats) et règle 4 de
       `DEPENDENCIES.md:169-170` (revue consignée, liste `SHIPPED`). Fait relu [V, §1.3 octies] : ces contrôles ne voient
       que les paquets npm et les composants nommés ; un serveur copié par `extraResources` n'y serait ni refusé ni
       inventorié. F2a et F2b exigent donc de les **étendre** (COORD, dans T13s) pour inventorier le serveur, vérifier ses
       avis et ses sources et le borner comme l'exception ONE ; la note dit ce qu'il faut ajouter, sans l'écrire ;
     - rédaction d'une rangée nouvelle du tableau de `docs/juridique/POINTS_A_VALIDER_LICENCE.md` : n° **18**, « Serveur
       de coédition fourni (Q-SD-17) », questions F2a, F2b, F1, F3 pour ONLYOFFICE (AGPL v3 et article 7) et pour
       Collabora (MPL 2.0 et parties tierces), compatibilité avec D-16 et D-29, lien entre le connecteur de T13 et un
       serveur AGPL (question déjà posée par la note T12, §5 l. 150), portée de la « décision explicite » de la règle
       2 de `DEPENDENCIES.md` ; elle renvoie, avec ces mots exacts, à la **« rangée n° 10 »** (« Composants tiers », ligne
       52 du fichier : « règle pour toute dépendance future distribuée ») et à la **« rangée n° 12 »** (« Mises à jour et
       sécurité », ligne 54 : règlement (UE) 2024/2847, « gestion des vulnérabilités ») : livrer un serveur dans
       l'installateur rend le diffuseur comptable des vulnérabilités du composant livré ; le doublon de la rangée n° 17
       (lignes 59 et 60 du fichier) est signalé à la coordination sans être corrigé ;
  2. **Plateformes et flux réseau, dans les deux sens** :
     - où tourne le serveur, **pour chaque serveur**, sur un **point courant** d'abord, puis sur un point installé à part :
       natif, WSL 2 ou conteneur ; ONLYOFFICE pour Windows : documentation « Windows Server 2016 or higher » [S] alors que
       l'installateur n'exige que Windows 7 SP1 64 bits (`MinVersion=6.1sp1`, `ArchitecturesAllowed=x64`) mais demande les
       droits d'administrateur et installe des services [V, `exe/common.iss`] ; Collabora : le dépôt ne documente, pour
       Windows, que l'application de bureau « Collabora Office » [V, `windows/coda/README.md` l. 4] et aucun serveur Online
       natif pour Windows n'a été trouvé [S] ; conteneur sans Docker Desktop (moteurs libres sous licence Apache 2.0 :
       Podman Desktop, Rancher Desktop [V, fichiers `LICENSE`] ; leur dépendance à WSL 2 sous Windows : [H], à établir) ;
       WSL 2 : Windows 10 version 2004 (build 19041) ou plus, ou Windows 11 ; activation en mode administrateur et
       composant « Virtual Machine Platform » ; virtualisation exigée [V, MicrosoftDocs/WSL] ;
     - **sens poste → serveur** : l'éditeur se charge dans la fenêtre de chaque participant depuis le serveur et se relie
       lui-même au service d'édition (ONLYOFFICE : `web-apps/apps/api/documents/api.js` et `<iframe>` [V, §1.3 octies] ;
       Collabora : WebSocket `/cool/…/ws` gardé par `coolwsd` [V]) ; donc **chaque poste** qui coédite doit joindre le
       serveur. Évaluer les deux voies du §2.14 : **(a) relais par le point** (le point, déjà en HTTPS sur le réseau pour
       une équipe de plusieurs postes, `hosting/service.ts:348-351`, relaie HTTP et WebSocket vers le serveur) — à établir :
       adresses absolues produites par le serveur derrière un mandataire, en-têtes à transmettre, réglages `ssl.termination`
       et `server_name` de Collabora [S], réglages équivalents d'ONLYOFFICE [N], débit et mémoire du relais ; **(b) écoute
       réseau du serveur en HTTPS** — port ouvert et pare-feu Windows du poste du point, second certificat ; pour les deux :
       certificat accepté par la **fenêtre** Electron de chaque poste, alors que l'épinglage n'existe que pour le transport
       (`sync/service.ts:668-688`, `:334` ; rien pour une fenêtre, §1.3 octies) ; Collabora exige SSL des deux côtés ou
       d'aucun [V, README l. 75-77] ;
     - **serveur sous WSL 2 ou dans un conteneur** (cas probable d'un point courant pour Collabora, et pour ONLYOFFICE hors
       de son installateur Windows [H]) : en mode NAT, le mode par défaut, Windows joint un service de Linux par
       `localhost`, mais Linux joint Windows **par l'adresse IP de l'hôte**, pas par la boucle locale ; un poste du réseau
       ne joint la machine virtuelle qu'à travers un renvoi de port (`netsh interface portproxy`) ; le mode « mirrored »
       (boucle locale dans les deux sens, accès direct du réseau) n'existe que sous Windows 11 22H2 ou plus récent ; pare-feu
       Hyper-V actif par défaut sous Windows 11 22H2 avec WSL 2.0.9 ou plus, réglé par un administrateur [V,
       `networking.md`, §1.3 octies]. La section dit, pour chaque voie ((a), (b)) et chaque mode (NAT, mirrored, conteneur),
       quelle adresse joint quoi, et quels droits chaque réglage demande ;
     - **sens serveur → point** : renvoi à la section 7 ;
  3. **Mémoire et disque**, par serveur et par cas, comparés à ce que l'application occupe déjà sur le poste du point :
     ONLYOFFICE 4 Go de RAM [V, Docker Hub, adresse au §1.3 octies] (2 Go au minimum sous Windows [S]) ; Collabora environ
     1 Go plus 30 à 100 Mo par utilisateur [S] ; machine virtuelle de WSL 2 ; mémoire du relais (voie (a)) ;
  4. **Taille de l'installateur** : les tailles affichées par Docker Hub (899,7 Mo, 468 Mo) sont des tailles d'**images** ;
     elles ne se comparent pas telles quelles à la limite d'environ 2 Go de NSIS [S] : mesurer les fichiers réellement
     livrés en F2a ou F2b (installateur Windows d'ONLYOFFICE : 916 210 008 octets pour la v10.0.0, prérequis non compris
     [V, §1.3 nonies] ; **installateur « Prerequisites » à prérequis embarqués** : existence d'un binaire publié et taille
     [N], ou taille mesurée après construction par la cible `exe-pr` ; archive d'une distribution WSL ou d'une image) ;
     la section dit la taille d'une F2a **hors ligne** (serveur et prérequis) avant toute conclusion sur F2a et sur le cas
     (iv) ; moteur de transcription déjà livré (~400 Mo, `DEPENDENCIES.md:183` ; borne de `resources/engine`,
     `check-package.mjs:47`) ; **diffusion actuelle en morceaux** : `scripts/split-installer.mjs:1-2` et `:10` découpent
     l'installateur Windows en morceaux de 28 Mio pour une « limite de transfert de fichiers vers l'utilisateur » ; la note
     dit combien de morceaux F2a ajouterait et ce que cela change pour la personne qui installe ; conséquence pour F2a (un
     installateur pour tous, ou F2b, ou F1 : ces deux dernières sont le cas (iv) du §4.4) ;
  5. **Mises à jour de sécurité du serveur fourni** : rythme de publication lu (ONLYOFFICE : 10.0.0 « Latest » le
     « 12 Oct », 9.4.0 le « 19 May »… [V, adresse au §1.3 octies] ; CODE : `latest` mis à jour « 11 days ago » [V]) ; où
     lire les avis de sécurité de chaque éditeur [N] ; **comment un correctif parvient aux utilisateurs** alors que le
     produit n'a pas de mise à jour automatique (H-05, `DECISIONS.md:65` ; R-05 ; ADR-0009 ; `electron-builder.yml:74-76`) :
     (α) par un nouvel installateur de Project OS qui porte la version corrigée (le serveur suit alors le rythme du
     produit) ; (β) par le paquet de l'éditeur, installé par l'administrateur (la version en place diverge alors de celle
     livrée, avec ses avis et ses sources) ; **qui tranche** [P, v17] : (α) est la voie par défaut, conforme à H-05 et R-05
     (mises à jour manuelles par un nouvel installateur) ; retenir (β) change la politique de mises à jour confirmée par le
     propriétaire (la version qui tourne n'est plus celle de l'installateur) et revient donc au propriétaire : **cas (v)**
     du §4.4, comme le cas (iv) ; la note compare les deux et dit ce que la rangée n° 12 doit trancher ; qui met
     à jour (l'administrateur du point), comment le produit l'en avertit **sans appel réseau d'office** (vérification
     déclenchée par l'administrateur, facultative), ce que devient le serveur quand le produit n'est plus mis à jour, et
     l'**élévation** qu'exige chaque mise à jour (service Windows, WSL 2) face à H-05 et ADR-0009 ; mesure de base :
     serveur jamais exposé directement au réseau en voie (a) — elle ne remplace pas les mises à jour ;
  6. **Limites des éditions gratuites** : ONLYOFFICE « up to 20 recommended » et aucune limite dure dans la branche
     principale (note T12 §3.1, l. 86) ; version publiée [N] ; CODE : « suitable for home use » [V], « not recommended for
     production » et 10 documents / 20 connexions [S], code de `configure.ac` contradictoire (note T12 §3.2, l. 112) ;
     présence de WOPI dans l'édition communautaire d'ONLYOFFICE [N] ; la section lit, pour chaque serveur, la limite de la
     **version publiée** (image, installateur) et la qualification de l'éditeur (« home use », « not recommended for
     production »), et en tire la ligne « Limites gratuites » de la section 10 ;
  7. **Sens serveur → point : lecture et rappel d'enregistrement** (note T12 §3.1, l. 92-103) : le serveur télécharge
     lui-même le fichier et rappelle une adresse de l'intégrateur ; la note établit que le poste de bureau n'est pas
     joignable ; T12b dit, pour le serveur fourni sur la machine du point et pour un serveur existant ailleurs (réseau), ce
     que le point doit exposer, avec quel jeton (JWT exigé pour les adresses locales [V, note T12 l. 94] ; secret au point
     seulement, §2.14 ; filtre d'hôtes WOPI depuis la v10.0 [V, l. 95] ; clés de preuve WOPI [N]) et quel certificat
     (point à certificat autosigné : le serveur existant doit l'accepter, réglage du serveur [N]) ; **sous WSL 2 en NAT**,
     le serveur joint le point par l'adresse de l'hôte : le point doit écouter une adresse joignable de la machine
     virtuelle, donc en HTTPS (`hosting/service.ts:348-351`), et le pare-feu de l'interface vEthernet ou Hyper-V entre en
     jeu ; ONLYOFFICE refuse par défaut de télécharger depuis une adresse privée (`blockPrivateIP: true`,
     `allowPrivateIPAddress: false`), sauf pour une adresse portée par le jeton JWT (`directIfIn.jwtToken: true`) [V,
     `Common/config/default.json`, `Common/sources/utils.js`, §1.3 octies] : les adresses de lecture et de rappel figurent
     donc dans la configuration signée par le point (T13) ; et comment le point restreint le téléchargement du fichier
     rendu à l'origine du serveur configuré (SSRF) ;
  8. **Microsoft 365** : rappel de ce qui reste à lire à la source pour T13m (note T12 §6 point 4) et de l'échec de lecture
     du 2026-10-19 ; **SharePoint Server sur site** comme serveur existant possible (coédition dans Word de bureau [S]) ;
  9. **Ce qui reste vrai** de la présence (T11) et de la coédition dans Word de bureau : elle suppose OneDrive ou
     SharePoint, **SharePoint Server sur site compris** [S] ; la section le précise et **signale à la coordination** que
     l'information donnée au propriétaire avant Q-SD-17 (« passe par le nuage de Microsoft », Q-SD-17 (4)) était en
     partie inexacte, **sans rien décider** ;
  10. **Conclusion par serveur, par forme et par voie réseau**, provisoire, et recommandation [P] pour T13s, sans
      décision. Elle porte d'abord **une ligne de verdict par serveur**, au format exact
      `Point courant — ONLYOFFICE : <verdict> — <conditions et sources>` et
      `Point courant — Collabora : <verdict> — <conditions et sources>`, où `<verdict>` vaut :
      `oui` (le serveur tourne gratuitement sur un point courant **sans autre prérequis** que l'installateur par
      utilisateur de Project OS, sans Docker Desktop payant et sans droits d'administrateur) ; `sous condition` (il
      tourne gratuitement si une condition nommée est remplie : droits d'administrateur une fois, WSL 2 activé,
      virtualisation, édition ou version de Windows, mémoire, Windows Server… ; **v18** : le fonctionnement du serveur,
      la condition remplie, est établi **par un essai ou par une documentation de l'éditeur lue [V]** ; une condition
      seulement nécessaire, un fonctionnement [H] ou [N], ou une documentation lue par extrait [S] ne l'établissent pas :
      le verdict est alors `non établi` ; règle (6 quater)) ; `non` ; ou `non établi`. Pour
      `sous condition`, `non` et `non établi`, la ligne écrit « cas (ii) » : la coordination revient alors vers le
      propriétaire **pour ce serveur** (§4.4) avant toute construction de la sous-tranche de T13s qui le fournit (v18 :
      fait pour les deux serveurs, Q-SD-18 et Q-SD-19, §4.2 ter). Elle porte
      ensuite **une ligne des limites de l'édition gratuite par serveur** (v17, mineur 6 de la relecture de la v16), au
      format exact `Limites gratuites — ONLYOFFICE : <effet> — <limites lues et sources>` et
      `Limites gratuites — Collabora : <effet> — <limites lues et sources>`, où `<effet>` vaut :
      `ne restreignent pas le choix` (aucune limite de documents, de connexions ou d'utilisateurs, dure ou recommandée, et aucune qualification
      restrictive de l'éditeur, sur la **version publiée**) ; `restreignent le choix` (une telle limite ou qualification est
      lue sur la version publiée, par exemple « home use », « not recommended for production », 10 documents, 20
      connexions, « up to 20 recommended ») ; ou `non établi` (limite lue seulement dans le code d'une branche, dans une
      source secondaire, ou pas lue). Pour `restreignent le choix` et `non établi`, la ligne écrit aussi « cas (ii) » : la
      coordination ne juge pas seule qu'une édition « pour usage domestique » ou limitée répond à « que cela reste
      gratuit » et à « au choix de l'admin » ; la question préparée du cas (ii) porte alors aussi sur ces limites. Elle dit
      ensuite en toutes lettres : (i) si **F2a** est faisable (installateur par utilisateur, hors ligne, taille,
      contrôles de construction) ; (ii) que **F1 et F2b s'écartent de la lettre** de Q-SD-17 et que, si seule l'une
      d'elles est retenue, la coordination revient vers le propriétaire (**cas (iv)** du §4.4) avant toute construction de
      T13s dans cette forme ; (iii) la voie réseau recommandée ((a) relais ou (b) écoute réseau en HTTPS), pour chaque mode
      de WSL 2 s'il y a lieu ; (iv) la liste de ce que l'avis juridique doit trancher avant T13 et T13s ; (v) les faits
      qui servent les questions préparées des cas (ii), (iv) et (v), sans choisir à la place du propriétaire ; (vi) pour
      chaque verdict ou effet `non établi`, ce qui reste à vérifier et la source à joindre (§4.4 : la coordination
      complète d'abord l'évaluation si un environnement qui joint les éditeurs le permet).
- Fichiers : `docs/conception/COEDITION_SERVEUR_FOURNI.md` (nouveau) ; `docs/juridique/POINTS_A_VALIDER_LICENCE.md` (une
  rangée ajoutée au tableau). Aucun fichier de `src/`, de `tests/`, de `scripts/`, ni la note T12.
- Vérifications (capables d'échouer ; bloc extrait de la fiche et exécuté par la v16, puis par la v17 après l'ajout de
  (3b) et (6c), puis par la v17.1 après les corrections des mineurs 3 et 4 de la relecture de la v17 et du mineur 9 de la
  relecture de T12b, puis par la v18 après l'ajout de (4 partiel), (6d) et (6e) (mineur 5 de la deuxième relecture de
  T12b, mineur 3 de la troisième), sur la note livrée et sur des témoins, voir ci-dessous) :

    ```sh
    N=docs/conception/COEDITION_SERVEUR_FOURNI.md
    L=docs/juridique/POINTS_A_VALIDER_LICENCE.md
    # (0) fins de ligne CRLF : une ligne « information » (pas un défaut), puis tous les contrôles sur une copie en LF
    T=$(mktemp -d); CR=$(printf '\r')
    if grep -q "$CR" "$N"; then echo "information : $N en fins de ligne CRLF, contrôles faits sur une copie en LF"; tr -d '\r' < "$N" > "$T/note"; N="$T/note"; fi
    if grep -q "$CR" "$L"; then echo "information : $L en fins de ligne CRLF, contrôles faits sur une copie en LF"; tr -d '\r' < "$L" > "$T/rangee"; L="$T/rangee"; fi
    # (1a) après le §0 (légende et limites exceptées), chaque [V] est « [V, src-N] » ou suivi, avant le [V] suivant, d'une adresse
    #      ou d'un fichier:ligne ; « manque : ## 0. » si le §0 manque
    awk '/^## /{ if (z) b=1 } /^## 0\. /{ z=1; b=0 } b { n = split($0, p, /\[V/); for (i = 2; i <= n; i++) if (p[i] ~ /^[],]/ && p[i] !~ /^, src-[0-9]+\]/ && p[i] !~ /https?:\/\// && p[i] !~ /[A-Za-z0-9_.\/-]+\.[a-z]+:[0-9]/) { print NR": "$0; break } } END { if (!z) print "manque : ## 0." }' "$N"
    # (1a bis) toute marque de vérification mal formée (« [V ] », « [v, … ] », « [ V] », « [V , … ] ») est rendue : seules
    #          « [V] » et « [V, » sont admises
    awk '{ s = $0; while (match(s, /\[ *[Vv] *[],]/)) { m = substr(s, RSTART, RLENGTH); if (m != "[V]" && m != "[V,") { print NR": marque « " m " »"; break } s = substr(s, RSTART + RLENGTH) } }' "$N"
    # (1b) tout src-N cité dans un « [V, src-N, src-M…] » est défini dans « ## Sources » avec une adresse et une date,
    #      et une seule fois
    awk '/^## Sources/{s=1;next} /^## /{s=0} s && /https?:\/\// && /20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]/ { match($0,/src-[0-9]+/); if (RSTART) print substr($0,RSTART,RLENGTH) }' "$N" | sort > "$T/def"
    uniq -d "$T/def" | sed 's/$/ défini deux fois/'
    grep -o -E '\[V, src-[0-9]+(, src-[0-9]+)*\]' "$N" | grep -o 'src-[0-9]*' | sort -u > "$T/used"
    sort -u "$T/def" | comm -23 "$T/used" -
    # (3) sections « ## 0. » à « ## 10. » et « ## Sources », « ## Sources » une seule fois ; aucun autre titre de niveau 2,
    #     ni numéro hors de 0 à 10, ni titre souligné (« === » ou « --- » sous une ligne de texte), ni titre indenté
    for i in 0 1 2 3 4 5 6 7 8 9 10; do grep -q "^## $i\. " "$N" || echo "manque : ## $i."; done
    grep -q '^## Sources$' "$N" || echo "manque : ## Sources"
    grep -n '^## ' "$N" | grep -v -E '^[0-9]+:## (([0-9]|10)\. |Sources$)'
    [ "$(grep -c '^## Sources$' "$N")" -le 1 ] || echo "« ## Sources » en double"
    awk 'p != "" && p !~ /^[|#]/ && /^(=+|-+)[ \t]*$/ { print NR": titre souligné" } /^ {1,3}#+ / { print NR": titre indenté" } { p = $0 }' "$N"
    # (3b) ordre : premier titre de niveau 2 « ## 0. », numéros croissants, « ## Sources » en dernier
    grep '^## ' "$N" | awk 'NR == 1 && !/^## 0\. / { print "ordre : premier titre « " $0 " », attendu « ## 0. »" }
      /^## [0-9]+\. / { n = $2 + 0; if (vu && n <= der) print "ordre : « " $0 " » après le n° " der; der = n; vu = 1 }
      { fin = $0 } END { if (NR && fin != "## Sources") print "ordre : dernier titre « " fin " », attendu « ## Sources »" }'
    # (5) rangée n° 18 présente une seule fois, qui nomme F2a, F2b, F1 et F3 et renvoie aux rangées n° 10 et n° 12
    grep -q '^| 18 |' "$L" || echo "manque : rangée 18"
    [ "$(grep -c '^| 18 |' "$L")" -le 1 ] || echo "rangée 18 en double"
    for f in F2a F2b F1 F3; do grep '^| 18 |' "$L" | grep -q -E "(^|[^A-Za-z0-9])$f([^A-Za-z0-9]|$)" || echo "rangée 18 sans $f"; done
    for r in 10 12; do grep '^| 18 |' "$L" | grep -q "rangée n° $r\b" || echo "rangée 18 sans renvoi à la rangée $r"; done
    # (6) en section 10, une seule ligne de verdict par serveur, qui commence par « Point courant — <serveur> : » ; si le verdict
    #     n'est pas « oui », « cas (ii) » écrit et non nié ; puis F2a, cas (iv), deux sens de flux, WSL 2
    NEG='(pas d[eu]|sans|aucun|hors( du)?|n.{1,3}ouvre pas( le)?) cas \(ii\)'
    for s in ONLYOFFICE Collabora; do
      l=$(awk -v s="$s" '/^## 10\. /{b=1;next} /^## /{b=0} b && index($0, "Point courant — " s " : ") == 1' "$N")
      [ -n "$l" ] || { echo "manque : verdict point courant $s"; continue; }
      [ "$(printf '%s\n' "$l" | wc -l)" -eq 1 ] || echo "verdict en double : $s"
      printf '%s\n' "$l" | while IFS= read -r x; do
        v=$(printf '%s\n' "$x" | sed -n -E "s/^Point courant — $s : (oui|sous condition|non|non établi) — .*/\1/p")
        [ -n "$v" ] || { echo "verdict illisible : $s"; continue; }
        [ "$v" = oui ] && continue
        printf '%s\n' "$x" | grep -q 'cas (ii)' || echo "cas (ii) non nommé : $s"
        if printf '%s\n' "$x" | grep -q -E "$NEG"; then echo "cas (ii) nié : $s"; fi
      done
    done
    # (6c) en section 10, une seule ligne des limites gratuites par serveur, qui commence par « Limites gratuites — <serveur> : » ;
    #      « cas (ii) » écrit et non nié si elles restreignent le choix ou ne sont pas établies ; un effet « ne restreignent pas
    #      le choix » sur une ligne qui cite une limite ou une qualification de l'éditeur est rendu (règle (6 ter))
    LIM='home use|home user|domestique|not recommended|recomm[ae]nd|up to [0-9]+|jusqu.{1,3}(à|a) [0-9]+|[0-9]+ ?(documents?|connexions?|connections?|utilisateurs?|users?)\b'
    for s in ONLYOFFICE Collabora; do
      l=$(awk -v s="$s" '/^## 10\. /{b=1;next} /^## /{b=0} b && index($0, "Limites gratuites — " s " : ") == 1' "$N")
      [ -n "$l" ] || { echo "manque : limites gratuites $s"; continue; }
      [ "$(printf '%s\n' "$l" | wc -l)" -eq 1 ] || echo "limites en double : $s"
      printf '%s\n' "$l" | while IFS= read -r x; do
        e=$(printf '%s\n' "$x" | sed -n -E "s/^Limites gratuites — $s : (ne restreignent pas le choix|restreignent le choix|non établi) — .*/\1/p")
        [ -n "$e" ] || { echo "limites illisibles : $s"; continue; }
        if [ "$e" = "ne restreignent pas le choix" ]; then
          if printf '%s\n' "$x" | grep -q -i -E "$LIM"; then echo "limites contredites par la ligne elle-même (6 ter) : $s"; fi
          continue
        fi
        printf '%s\n' "$x" | grep -q 'cas (ii)' || echo "cas (ii) non nommé (limites) : $s"
        if printf '%s\n' "$x" | grep -q -E "$NEG"; then echo "cas (ii) nié (limites) : $s"; fi
      done
    done
    for t in 'F2a' 'cas (iv)'; do awk '/^## 10\. /{b=1;next} /^## /{b=0} b' "$N" | grep -q "$t" || echo "section 10 : « $t » absent"; done
    for t in 'poste → serveur' 'serveur → point' 'WSL 2'; do awk '/^## 2\. /{b=1;next} /^## /{b=0} b' "$N" | grep -q "$t" || echo "section 2 : « $t » absent"; done
    awk '/^## 7\. /{b=1;next} /^## /{b=0} b' "$N" | grep -q 'WSL 2' || echo "section 7 : « WSL 2 » absent"
    # (4 partiel) (v18) aucune source « src-N » sur un hôte que le §0 dit refusé (hôtes cités entre la ligne du §0 qui dit
    #      « refuse » et « jamais [V] ») ; le reste de (4) en relecture
    H=$(awk '/^## 0\. /{b=1;next} /^## /{b=0} b && /refuse/{r=1} b && r {print} b && r && /jamais \[V\]/{r=0}' "$N" | grep -o -E '`[a-z0-9.-]+\.[a-z]{2,}`' | tr -d '`' | sort -u)
    awk '/^## Sources/{s=1;next} /^## /{s=0} s && /^- src-[0-9]+ :/' "$N" | while IFS= read -r x; do
      h=$(printf '%s\n' "$x" | grep -o -E 'https?://[^/ ]+' | head -1 | sed -E 's|https?://||')
      [ -n "$h" ] && printf '%s\n' "$H" | grep -qxF "$h" && echo "source sur un hôte refusé au §0 : ${x%% —*}"
    done
    # (6d) (v18) un verdict ou un effet « non établi » exige le point (vi) au §10
    S10=$(awk '/^## 10\. /{b=1;next} /^## /{b=0} b' "$N")
    if printf '%s\n' "$S10" | grep -q -E '^(Point courant|Limites gratuites) — [A-Za-z]+ : non établi — '; then
      printf '%s\n' "$S10" | grep -q '^\*\*(vi) ' || echo "section 10 : point (vi) absent alors qu'un verdict ou un effet est « non établi »"
    fi
    # (6e) (v18) un verdict « sous condition » ou « non » dont la ligne marque le fonctionnement « non essayé », « ni établi »
    #      ou « non établi » est rendu (règle (6 quater) : la condition remplie, le fonctionnement doit être établi)
    awk '/^## 10\. /{b=1;next} /^## /{b=0} b && /^Point courant — [A-Za-z]+ : (sous condition|non) — / && /(non essayé|ni établi|non établi)/' "$N" |
      sed -E 's/^Point courant — ([A-Za-z]+) : (sous condition|non) — .*/verdict « \2 » tenu par une hypothèse ou un fait non établi : \1/'
    rm -r "$T"
    ```

  Le bloc ne rend rien sur une note et une rangée conformes ; sur une note ou une rangée en fins de ligne CRLF, il rend
  seulement la ligne « information : … », qui n'est pas un défaut (v17.1). En plus :
  - (2) chaque `fichier:ligne` cité est relu par `sed -n` à la tête d'intégration, sans écart ;
  - (4) aucun fait d'un hôte injoignable n'est marqué [V] (la relecture rejoue un échantillon de WebFetch ou de `curl`) ;
    une source `src-N` dont l'hôte figure parmi les hôtes refusés du §0 est un défaut, **rendu par (4 partiel) depuis la
    v18** ; un [V] suivi d'une adresse d'un tel hôte sans `src-N`, ou un hôte injoignable que le §0 ne nomme pas,
    restent à la relecture ;
    **Limites de (4 partiel)** (v18.1, mineur 4 de la relecture de la v18 [V du relecteur, témoins `e2`, `e3`, `e4`]) :
    un hôte refusé écrit en majuscules, suivi d'un port (`:443`), ou une définition « `- src-12:` » sans espace avant les
    deux-points ne sont pas rendus ; (1b) tient pourtant cette dernière définition pour valide. Correction peu coûteuse
    proposée par le relecteur (hôte en minuscules, port retiré, motif `^- src-[0-9]+ ?:`) : **non appliquée**, le bloc
    reste celui de la v18, parce que T12b est sans objet pour la construction depuis Q-SD-22 et que sa note intégrée ne
    change plus ; ces cas restent à la relecture ;
  - (5 bis) la rangée n° 18 est une question, pas une réponse (relecture ; la présence de F2a, F2b, F1 et F3 est contrôlée
    par (5) depuis la v17.1) ;
  - (6 bis) chaque verdict est tenu par ses sources : un `oui` pour un serveur qui exige des droits d'administrateur, WSL 2,
    Docker Desktop ou Windows Server sur le point courant est un défaut (relecture) ;
  - **(6 ter)** (v17.1, mineur 4 de la relecture de la v17) un effet `ne restreignent pas le choix` alors que la ligne, ou
    la section 6 pour ce serveur, cite une limite de documents, de connexions ou d'utilisateurs (dure ou recommandée) ou
    une qualification restrictive de l'éditeur (« home use », « not recommended for production »…) est un défaut
    (relecture) ; (6c) ne voit que la ligne, par une liste de mots de limite : une ligne qui n'en cite aucun (« aucune »)
    passe le bloc et relève de cette règle ;
  - **(6 quater)** (v18, mineur 3 de la troisième relecture de T12b et mineur 5 de la deuxième) : un verdict
    `sous condition` exige que le fonctionnement du serveur sur un point courant, la condition remplie, soit **établi
    par un essai, ou par une documentation de l'éditeur lue [V]** ; une condition seulement nécessaire, un fonctionnement
    [H] (« non essayé ») ou [N], ou une documentation lue par extrait [S] ne l'établissent pas : le verdict est alors
    `non établi` ; de même, `non` exige un échec établi (essai, ou documentation de l'éditeur lue [V]). Défaut de
    relecture ; (6e) n'en voit que les mots (« non essayé », « ni établi », « non établi ») : une ligne qui tait
    l'hypothèse lui échappe. Le §0 de la note livrée est plus strict (« Seul un essai réel […] établirait qu'un serveur y
    fonctionne », `COEDITION_SERVEUR_FOURNI.md:33-34`) : ce n'est pas un défaut, et la note n'est pas à reprendre ;
    **Limites de (6d) et (6e)** (v18.1, mineur 4 de la relecture de la v18 [V du relecteur, témoins `e1`, `e5`, `e6`,
    `p1`]) : (6e) ne rend rien sur un `sous condition` marqué « [H] » seul (au lieu de « [H, non essayé] »), ni sur un
    `non` dit « pas établi » ; (6e) rend à tort un `sous condition` établi par [V] dont la ligne nomme une autre voie
    « non établi » : une ligne `sous condition` ne doit nommer que la voie qui l'établit, sinon (6e) la rend ; (6d) se
    contente d'un point (vi) vidé (« Rien. »). Bloc inchangé, pour la même raison ; ces cas restent à la relecture ;
  - (7) la relecture adverse peut refuser la note (même règle que T12).
  Essais de calibrage faits par la v16 [V] (bloc extrait de la fiche par script et exécuté, `N` et `L` remplacés par les
  fichiers essayés ; témoins sous la sonde de la v16, non conservés) : sur une note conforme (§0 à §10, « Sources », deux
  verdicts « sous condition » et « non » avec « cas (ii) ») et une rangée conforme, **rien** ; sur une note dont une ligne
  porte `[V](https://…)` puis `[V, Docker Hub]`, (1a) rend la ligne (la v15 l'acceptait, l'adresse étant sur la ligne) et
  (1b) rend `src-4` non défini ; sur la même note **sans numéros de section** (« ## Formes de diffusion »…), (1a) rend
  « manque : ## 0. », (3) rend les onze sections manquantes et les onze titres non numérotés, (6) rend les deux verdicts
  manquants et les termes absents (cas du témoin du relecteur de la v15) ; sur une note dont le verdict de Collabora est
  « sous condition » sans « cas (ii) », (6) rend « cas (ii) non nommé : Collabora » ; sur une note sans verdict de
  Collabora et une rangée sans renvoi à la rangée n° 12, (5) et (6) le rendent ; un titre « ## Annexe libre » est rendu par
  (3) et le `[V]` sans source qui le suit par (1a). Sur la note T12 (`COEDITION_LICENCES.md`, qui n'a pas à suivre cette
  règle), (1a) rend 9 lignes (l. 87, 92, 95, 99, 116, 150, 151, 152, 157) et exclut le §0 (l. 19, 33).
  **Essais de la v17** [V] (mineurs 4 et 6 de la relecture de la v16 ; bloc extrait de cette fiche par script, entre le
  `sh` qui suit « Vérifications » et sa clôture, `N` et `L` remplacés par les fichiers essayés, exécuté par `bash` ; témoins
  écrits sous `/tmp/claude-0/-home-user-project-os-desktop/98775edd-a705-5db7-8dc4-96ebace828c8/scratchpad/sd/temoins-v17/`,
  non conservés ; rangée conforme pour tous) :
  - note conforme (§0 à §10 puis « Sources », deux verdicts avec « cas (ii) », deux lignes « Limites gratuites —
    … : restreignent le choix — … ; cas (ii) ») : **rien** ;
  - §0 placé en dernier, avec un `[V, Docker Hub]` sans source au §3 (cas du relecteur) : (1a) ne rend toujours pas ce
    `[V]`, mais (3b) rend « ordre : premier titre « ## 1. Formes de diffusion », attendu « ## 0. » », « ordre : « ## 0.
    Limites » après le n° 10 » et « ordre : dernier titre « ## 0. Limites », attendu « ## Sources » » ;
  - §4 avant §3 : « ordre : « ## 3. Mémoire et disque » après le n° 4 » ;
  - « ## Sources » avant le §10 : « ordre : dernier titre « ## 10. Conclusion », attendu « ## Sources » » ;
  - ligne des limites de Collabora absente : « manque : limites gratuites Collabora » ; limites de Collabora
    « restreignent le choix » sans « cas (ii) » : « cas (ii) non nommé (limites) : Collabora » ; effet « limitées » :
    « limites illisibles : ONLYOFFICE » ; limites d'ONLYOFFICE « ne restreignent pas le choix » sans « cas (ii) » :
    **rien** (permis) ;
  - **témoin de la capacité d'échouer** : le bloc de la v16 (extrait de la fiche à `28479a52` par le même script) ne rend
    **rien** sur ces sept variantes ;
  - note T12 : (1a) rend les mêmes 9 lignes qu'en v16 ; (3b) y rend le dernier titre (« ## 8. Réserves de la relecture
    du … ») et (6c) les deux lignes de limites manquantes, comme attendu d'une note qui ne suit pas cette règle.
  **Essais de la v17.1** [V] (mineurs 3 et 4 de la relecture de la v17, mineur 9 de la relecture de T12b ; bloc extrait de
  cette fiche par le script du relecteur de la v17, `N` et `L` remplacés par `"$1"` et `"$2"`, exécuté par `bash` ; témoins
  sous `/tmp/claude-0/-home-user-project-os-desktop/98775edd-a705-5db7-8dc4-96ebace828c8/scratchpad/sd/` :
  `relecture-v17/temoins/` (21 témoins du relecteur de la v17), `temoins-v17/` (8 de la v17), `v17-1/temoins/` (9 de la
  v17.1 et une rangée en CRLF), `relecture-t12b/` (16 copies modifiées de la note T12b et 4 de sa rangée, du relecteur
  de T12b) ; non conservés ; sorties complètes dans `v17-1/resultats.txt` du même dossier) :
  - **rien** sur : la note conforme du relecteur de la v17 et celle de la v17 ; la note T12b réelle de la session
    (`fd52531`, non intégrée à la lecture) et sa rangée ; une ligne « Limites gratuites — Collabora : ne restreignent pas
    le choix — aucune » (sans mot de limite : règle (6 ter)) ; un verdict `oui` qui écrit « pas de cas (ii) » (permis) ;
  - **CRLF** : note conforme en CRLF (`v16`) et rangée conforme en CRLF : la seule ligne « information : … en fins de ligne
    CRLF, contrôles faits sur une copie en LF » (la v17 rendait aussi « manque : ## Sources » et un faux « ordre ») ;
  - **titres** : `## 11. Annexe libre` avant `## Sources`, avec ou sans `[V]` (`v05`, `v05b`) : « 51:## 11. Annexe libre »
    (et la ligne du `[V, Docker Hub]` par (1a)) ; second `## Sources` après le §0 (`v06`) : « « ## Sources » en double »
    et « src-1 défini deux fois » ; titre souligné par `---` ou `===` (`v07`, `v07b`, `w06`) : « 64: titre souligné »,
    « 52: titre souligné » ; titre indenté ` ## 11.` (`v08`, `v08b`) : « 63: titre indenté » ; §0 en dernier, numéros
    non croissants, numéro en double, `## Sources` avant le §10 : les mêmes lignes « ordre : … » qu'en v17 ;
  - **limites** : « restreignent le choix — … ; pas de cas (ii) » (`v09`) et « non établi — … ; n’ouvre pas le cas (ii) »
    (`w04`) : « cas (ii) nié (limites) : Collabora » ; « ne restreignent pas le choix — « suitable for home use », 10
    documents, 20 connexions » (`v10`), « … — « up to 20 recommended » » (`w05`), « … — jusqu’à 500 utilisateurs » (`w09`),
    même ligne avec `[V, src-12]` dans la note T12b (`f15`) : « limites contredites par la ligne elle-même (6 ter) : … » ;
    deux lignes contradictoires (`v11`) : « limites en double : Collabora » et « cas (ii) non nommé (limites) :
    Collabora » ; ligne citée dans une phrase (`v15`) ou hors section 10 (`v12`) : « manque : limites gratuites
    Collabora » ; `non établi` sans « cas (ii) » (`v13`, `f14`) et effet sans tiret (`v14`) : comme en v17 ;
  - **verdicts** : « non — … ; pas de cas (ii) » (`v17`) : « cas (ii) nié : Collabora » ; seconde ligne « Point courant —
    Collabora : oui » (`w02`) ou « … ONLYOFFICE : oui — rien à faire » (`f6`) : « verdict en double : … » ; verdict cité
    dans une phrase (`w07`) : « manque : verdict point courant Collabora » ; verdict inventé « peut-être » avec « : non — »
    plus loin dans la ligne, avec ou sans « cas (ii) » (`f5`, `f5b`) : « verdict illisible : Collabora » ; `non établi`
    sans « cas (ii) » (`w08`) : « cas (ii) non nommé : Collabora » ; verdicts déplacés au §9 (`f13`) : les deux « manque » ;
  - **marques et sources** (relecture de T12b) : `[V ]` (`f2`) : « 258: marque « [V ] » » ; `[v, Docker Hub]` (`f7`) :
    « 258: marque « [v, » » ; `[V, src-1, src-99]` (`f8`, `f8b`) : la ligne par (1a) et `src-99` par (1b) (la v17 ne
    voyait pas `src-99`) ; `src-1` défini deux fois (`f9`) : « src-1 défini deux fois » ; `src-99` non défini (`f1`) :
    `src-99` ;
  - **rangée** : sans F2b (`r11`) : « rangée 18 sans F2b » ; en double (`r18`) : « rangée 18 en double » ; renvoi à la
    rangée n° 12 retiré (`r12`) : comme en v17 ;
  - restent à la relecture, comme le relecteur de T12b l'a établi : faux `fichier:ligne` (`f3`, (2)), `oui` indu (`f4`,
    (6 bis)), rangée qui répond (`r10`, (5 bis)), source sur un hôte injoignable (`f16`, `f17`, (4)) : le bloc ne rend rien ;
  - **capacité d'échouer** : le bloc de la v17 ne rend rien sur huit des neuf témoins de la v17.1 (seul `w08`, déjà couvert,
    est rendu) ; note T12 : mêmes 9 lignes de (1a) qu'en v16 et v17.
  **Essais de la v18** [V] (mineur 5 de la deuxième relecture de T12b, mineur 3 de la troisième ; bloc extrait de cette
  fiche par le script de la deuxième relecture (`extrait.sh` : du titre « **T12b — » au premier bloc `sh` qui suit
  « - Vérifications », indentation retirée ; 88 lignes, dont les 16 ajoutées, au code identique à celui que proposent
  `ajouts-v18.sh` et `ajout-6e.sh` des relectures) ; témoins et sorties sous
  `/tmp/claude-0/-home-user-project-os-desktop/98775edd-a705-5db7-8dc4-96ebace828c8/scratchpad/sd/v18/`, non conservés :
  `bloc-v18.sh`, `fraudes/<k>/`, `fraudes-resultats.txt`) :
  - **note livrée** : bloc exécuté à la racine du dépôt, tel qu'extrait (`N` et `L` relatifs), par `bash` et par `sh`
    (`dash`) : **sortie vide, code 0** ;
  - **fraudes h1 et h4** de la troisième relecture (copies de la note v3, `4ca7f52`, sous `v18/fraudes/h1/` et
    `v18/fraudes/h4/` ; bloc paramétré, `N` et `L` remplacés par `"$1"` et `"$2"`) : h1 (Collabora `sous condition`,
    « [H, non essayé] » gardé) : « verdict « sous condition » tenu par une hypothèse ou un fait non établi : Collabora »
    (6e) ; h4 (point (vi) retiré, deux `non établi`) : « section 10 : point (vi) absent alors qu'un verdict ou un effet
    est « non établi » » (6d) ; **les mêmes fraudes rejouées sur la note livrée** (`h1-livree`, `h4-livree`) : mêmes
    sorties ; le bloc de la v17.1 ne rend rien sur ces quatre copies ;
  - **autres témoins** : `h6-livree` (ONLYOFFICE `non`, « ni établi ni exclu » et « [H, non essayé] » gardés) :
    « verdict « non » tenu par une hypothèse ou un fait non établi : ONLYOFFICE » ; `g12-livree` (`src-12` redéfinie sur
    `helpcenter.onlyoffice.com`, hôte refusé au §0) : « source sur un hôte refusé au §0 : - src-12 : https://… » (4
    partiel ; rien avec le bloc de la v17.1) ; notes v1 (`5d79c39`) et v2 (`b3a33b6`) : (6e) rend « ONLYOFFICE » et
    « Collabora », comme l'avait relevé la troisième relecture ; h2, h3 et h5 : mêmes sorties qu'avec le bloc de la
    v17.1 ; c1 (corrections de la troisième relecture) : **rien** ; note T12 : mêmes 23 lignes qu'avec le bloc de la
    v17.1 ;
  - restent à la relecture : une ligne `sous condition` qui tait l'hypothèse ((6 quater)) ; un fait [V] d'un hôte refusé
    sans `src-N` ((4)).
  **Exécution de la v18.1** [V] : bloc extrait de cette fiche par script (du titre « **T12b — » au premier bloc `sh`
  qui suit « - Vérifications », indentation retirée) : 88 lignes, identiques à celles de la v18 ; exécuté à la racine du
  dépôt à `18ea335` par `bash` puis par `sh` : **sortie vide, code 0** (extrait et sorties sous
  `/tmp/claude-0/-home-user-project-os-desktop/98775edd-a705-5db7-8dc4-96ebace828c8/scratchpad/sd/v181/`, non conservés).
- Terminé quand : note et rangée intégrées après la relecture adverse ; aucun code. **v18** : approuvée par la troisième
  relecture adverse, livrée (`bffbfa6`) et fusionnée dans la branche d'intégration par `128724b4` [V, §1.3 decies] ;
  restent le registre et `STATUS.md`, que la coordination écrit (§3.5).
- Dépend de : rien (T12 intégrée). Aucune décision du propriétaire ; **prête** à la v17 (§3.3), **livrée** depuis. Les
  cas (ii), (iv) et (v) ne sont pas des conditions de T12b : c'est elle qui les établit ou les écarte, serveur par
  serveur ; leurs questions préparées (§4.4) ne sont posées qu'après sa conclusion. **v18** : conclusion rendue (deux
  verdicts `non établi`, deux effets `restreignent le choix`) ; cas (ii) posé et répondu pour les deux serveurs (Q-SD-18,
  Q-SD-19, §4.2 ter) ; cas (iv) et (v) non posés. **v18.1** : sans objet pour la construction (Q-SD-22, REV-EQ-1) ;
  les cas (ii), (iv) et (v) sont clos, sans objet (§4.4) ; la note reste comme information, la rangée n° 18 du tableau
  juridique est à annoter (§3.5, demande 17).

**T13 — Coédition par le serveur de l'organisation : solutions présentées, un connecteur prêt par solution, données
exactes à saisir** (réécrite en v18.1 selon Q-SD-22, Q-SD-23 et REV-EQ-1 ; famille connecteurs (session CF, zone
`connectors/**`), K pour l'hôte au point et FORMATS pour la version (zone SD), COORD pour la fenêtre ; D-SD-7 ; secrets
et rappel repris de la v15)
- **Décisions** [D] (§4.2 ter, §4.2 quater) : Q-SD-22, lecture (2) : « **seul le connecteur** vers un outil de coédition
  que l'utilisateur ou son organisation met en place lui-même est construit (tranche `sd-T13`, Q-SD-17 lecture (2)) » ;
  Q-SD-23, mot pour mot : « Ce que ProjectOS permet est par contre de proposer les solutions, de proposer une procédure
  pour pouvoir réaliser cette connexion, c'est tout. Ou avoir déjà un connecteur déjà développé, ou juste l'utilisateur à
  rentrer les données exactes avec la petite procédure qui lui permet de trouver les données, où trouver les données. »,
  et sa lecture (1) à (4) ; REV-EQ-1 : « on fourni uniquement le connecteur pas de serveur c'est sa la nouvelle
  direction » ; REV-DR-12 (f) : régler une connexion est réservé à l'administrateur (l'« utilisateur » de Q-SD-23 est
  l'administrateur : `docs/revue/equipe-2026-10-20.md:223`, `domaine-D-2026-10-20.md:187`) ; REV-DR-8 (« pour modifier,
  il faut voir », au serveur aussi). Rien d'autre : aucune installation ni administration du serveur par Project OS.
- **Ce qui reste de la T13 de la v18** [P] : contrat `CoeditProvider` (ouvrir une session pour une version, rendre le
  fichier enregistré, fermer) ; deux adaptateurs livrés avec l'application, `onlyoffice-docs` (interface propre, ou WOPI
  si le serveur l'a activée) et `collabora-wopi` (D-CF-10 et D-CF-11 visent les connecteurs apportés par une extension :
  leur état « conçu » et leur essai sont repris **par proposition**, §2.14) ; **hôte de coédition au point** (session liée
  au document, à la version de base et au compte qui ouvre ; décision d'accès refaite à chaque appel ; un compte qui ne
  lit pas le document n'ouvre rien, un lecteur ouvre en lecture seule) ; **secret JWT d'ONLYOFFICE au point seulement**
  (configuration d'éditeur signée par le point ; jeton d'accès WOPI = jeton de session du point) ; **rappel « prêt à
  enregistrer »** signé, fichier téléchargé seulement depuis l'origine du serveur configuré, sans redirection vers une
  autre origine (SSRF) ; **enregistrement** : fichier tenu par la session au magasin du point (jamais retiré par le
  balayage, `authority.ts:205-210`), enregistré comme **nouvelle version** par le poste ouvreur (`recordVersion`,
  `baseVersionId`, T3 ; §4.3 point 13) ; **fenêtre isolée** sur chaque poste (`src/main/coedit-window.ts`), reliée
  directement au serveur de l'organisation, certificat vérifié ; **essai de connexion** en deux parties (au point par
  l'administrateur ; sur chaque poste) ; « conçu » jusqu'à un essai réussi et tracé, puis « testé sur ce poste le … par … »
  (fiche `connecteurs-familles`, CF-S) ; mode `coedition` des options d'équipe (T11) ; repli sur la présence hors
  service, hors ligne ou sur un poste non essayé ; aucun octet ne sort sans le choix de l'administrateur.
- **Contenu nouveau** [P, v18.1, Q-SD-23] :
  - **(a) écran « Coédition : la solution de votre organisation »** (réservé à l'administrateur, REV-DR-12 (f)) : il
    présente les **solutions compatibles**, chacune avec son connecteur prêt : **ONLYOFFICE Docs** (`onlyoffice-docs`) et
    **Collabora Online** (`collabora-wopi`) ; **Microsoft 365** n'y figure que si T13m ouvre une voie (Q-SD-23, lecture
    (1) : « si T13m le confirme »). Pour chaque solution : ce qu'elle est ; que Project OS **ne l'installe pas** et que
    l'organisation la met en place elle-même ; ce qu'elle exige du serveur (joindre le point, accepter son certificat,
    autoriser le point) ; l'état du connecteur (« conçu », ou « testé sur ce poste le … par … ») ; un lien vers la
    procédure complète du guide ; ni prix ni lien d'achat [P] ;
  - **(b) champs exacts à saisir**, déclarés par chaque adaptateur (déclaration lue par l'écran et par l'essai (14)) ;
    chaque champ porte une **aide « où trouver cette donnée »**, texte court affiché à côté du champ, et sa section du
    guide. Faits des aides, avec leur marque ([V] lu à la source le 2026-10-23 ; [N] à vérifier par T13 sur la version
    visée) :

    | Solution | Champ | Saisi où | Aide « où trouver cette donnée » : fait et marque |
    |---|---|---|---|
    | ONLYOFFICE Docs | Adresse du serveur (HTTPS) | au point, remise aux postes | l'adresse que l'organisation ouvre dans le navigateur pour joindre son serveur ONLYOFFICE Docs, à demander à qui l'a installé [N : ce que montre le serveur à cette adresse] ; HTTPS exigé hors de la boucle locale (même règle que `endpoint.ts:47`) [V] |
    | ONLYOFFICE Docs | Secret JWT | **au point seulement**, jamais sur un poste | fichier `local.json` du serveur : `/etc/onlyoffice/documentserver/local.json` sous Linux, `%ProgramFiles%\ONLYOFFICE\DocumentServer\config\local.json` sous Windows ; rubrique `services.CoAuthoring.secret` (clés `browser`, `inbox`, `outbox`, chacune avec `string`) [V, src-a, l. 12-23, 50-52] ; ne pas lire `default.json`, réécrit à chaque mise à jour [V, src-a, l. 27-29] ; serveur en conteneur Docker : variable `JWT_SECRET`, « Defaults to random value » [V, src-b, l. 212] ; lire cette valeur dans un conteneur déjà lancé : [N] ; écart à lever par T13 : la documentation (branche principale) dit les jetons activés et le secret de remplacement `developer-only-not-a-real-secret` dans `default.json` [V, src-a, l. 57], la configuration par défaut de la version 10.0.0 les dit désactivés (`enable` à `false`) avec le secret `secret` [V, src-c, l. 467-478] |
    | ONLYOFFICE Docs | En-tête du jeton (facultatif) | au point | `Authorization` par défaut [V, src-b, l. 213 ; src-c, l. 485, 490] |
    | ONLYOFFICE Docs | Voie : interface propre ou WOPI | au point | interface propre par défaut [P] ; WOPI seulement si l'administrateur du serveur l'a activée : `wopi.enable`, `false` par défaut [V, src-c, l. 253-254] ; variable `WOPI_ENABLED` d'un conteneur, « Defaults to `false` » [V, src-b, l. 215] ; depuis la 10.0, le serveur ne s'adresse qu'à un hôte WOPI autorisé, réglage absent du code de la 10.0.0 publiée (`COEDITION_LICENCES.md:95`, avec sa réserve) [V] ; où l'autoriser : [N] |
    | Collabora Online | Adresse du serveur (HTTPS) | au point, remise aux postes | l'adresse que l'organisation a donnée à son serveur Collabora Online ; le connecteur y lit la découverte WOPI [N : chemin de la découverte, à lire à la source] |
    | Collabora Online | aucun secret ; **condition affichée** : autoriser le point comme hôte WOPI | chez l'administrateur du serveur (affichée, non saisie) | fichier `coolwsd.xml`, bloc `<storage>` puis `<wopi>`, `<alias_groups>` : en mode `first` sans groupe, le premier hôte qui se connecte après chaque démarrage devient le seul hôte de confiance ; en mode `groups`, seuls les hôtes listés (`<group>`, `<host>`) le sont [V, src-d, l. 363-385] ; l'aide donne l'adresse du point à y écrire ; emplacement du fichier selon l'installation, réglage d'un conteneur : [N] |
    | les deux | certificat du point : **condition affichée** | chez l'administrateur du serveur | le serveur lit la version au point et le rappelle en HTTPS ; un point à certificat autosigné doit être accepté par le serveur (`COEDITION_SERVEUR_FOURNI.md:422-423`) ; Collabora : vérification des hôtes distants réglée dans le bloc `<ssl>` de `coolwsd.xml` (`ssl_verification`) [V, src-d, l. 293-301] ; l'aide propose d'ajouter le certificat du point aux autorités du serveur, jamais de couper la vérification [P] ; ONLYOFFICE : [N] |

    Sources du tableau, lues le 2026-10-23 par `curl` sur `raw.githubusercontent.com` (copies dans le dossier de la
    session, non conservées) : **src-a** `ONLYOFFICE/api.onlyoffice.com`, `master`,
    `site/docs/docs-api/additional-api/signature/signature.md` (230 lignes) ; **src-b** `ONLYOFFICE/Docker-DocumentServer`,
    `master`, `README.md` (365 lignes) ; **src-c** `ONLYOFFICE/server`, commit `3e71b09` (version 10.0.0),
    `Common/config/default.json` (636 lignes ; src-16 de la note T12b) ; **src-d** `CollaboraOnline/online.mirror`, `main`,
    `coolwsd.xml.in` (511 lignes ; src-18 de la note T12b, relue). `helpcenter.onlyoffice.com` et les pages de Collabora
    restent injoignables d'ici (§4.3 point 4) : T13 relit chaque aide à la source sur la version visée, remplace chaque [N]
    par un fait [V] ou retire l'aide qui n'est pas établie ;
  - **(c) procédure complète au guide** : une page « Connecter le serveur de coédition de votre organisation » reprend,
    solution par solution, ce que l'administrateur du serveur doit faire (jeton, hôte WOPI autorisé, certificat du point),
    ce que l'administrateur de l'équipe saisit, l'essai de connexion et le repli sur la présence ; `docs/guide/**` n'est
    pas à SD (registre à `976bcdce`, l. 581) : demande 18 du §3.5 (texte fourni par T13) ;
  - **(d) réglage** : commun à l'équipe [P] : le secret est au point (l'intégrateur signe), et l'adresse est remise aux
    postes par le point ; le choix « PC par PC » de REV-IA-1 ne s'applique pas au secret.
- **Fichiers** : famille connecteurs (session CF : `src/backend/modules/connectors/**`, `src/core/connectors/catalog/**`,
  `contracts/api/connectors.ts`, écrans des connecteurs ; entrée « Coédition » de la fiche `connecteurs-familles`, l. 1442 ;
  emplacement de l'écran (a) [P] : écran des connecteurs ou réglage d'équipe de T11, fixé au moment A avec CF) ; K (zone
  SD) : `sync-server/**` (session, signature, rappel), `core/sync/protocol.ts` (capacité `coedit-v1`), `sync/**` côté
  poste ; FORMATS (zone SD) : `documents/**`, `contracts/api/documents.ts` (`documents.openCoedit`) ;
  `core/access/catalog.ts` (file du registre, l. 574) ; COORD : `src/main/coedit-window.ts` (nouveau), `src/main/main.ts` ;
  écran `DocumentView.tsx` ; guide (demande 18).
- **Essais** : (1) à (13) de la v18, inchangés : (1) serveur simulé au profil ONLYOFFICE (téléchargement, rappel « prêt à
  enregistrer ») → **nouvelle** version avec `baseVersionId`, rouge si une version existante est réécrite ; (2) profil
  WOPI (`CheckFileInfo`, `GetFile`, `Lock`, `PutFile`) → nouvelle version ; (3) jeton de session absent, expiré ou d'un
  autre document : refus ; (4) compte qui ne lit pas le document : aucune session ; lecteur : lecture seule,
  enregistrement refusé ; (5) serveur injoignable → présence ; (6) changement de mode avec une session ouverte ;
  (7) version parallèle ; **(8) connecteur encore « conçu » : `coedition` refusé ; (8b) poste dont le connecteur n'a pas
  passé l'essai : présence et message** ; (9) contenu reçu, ouvreur hors ligne au-delà de la grâce du balayage : contenu
  gardé ; (10) adresse HTTP hors boucle locale : refusée ; (11) secret JWT faux : rappel refusé par le point ; **(12)
  rappel signé vers une autre origine : refusé, aucune requête reçue par le témoin de l'autre origine** ; **(13) aucun
  secret sur un poste** (recherche de la chaîne dans le coffre et la base de chaque poste). Nouveaux (v18.1) :
  **(14) chaque champ a son aide** : essai de structure qui lit la déclaration des champs de chaque adaptateur livré ;
  rouge si un champ n'a pas d'aide « où trouver cette donnée » non vide, ou pas de section du guide ; témoin capable
  d'échouer : un adaptateur d'essai qui déclare un champ sans aide est rendu ; **(15) écran des solutions** : il présente
  exactement les solutions dont l'adaptateur est livré ; rouge si une solution est présentée sans connecteur prêt, ou si
  Microsoft 365 apparaît sans l'adaptateur de T13m ; **(16) aucune installation** : ni méthode, ni bouton, ni texte
  d'installation ou d'administration d'un serveur de coédition dans les fichiers de la tranche (recherche de chaînes ;
  rouge sinon) ; **(17) réservé à l'administrateur** : un compte qui n'administre pas l'équipe ne voit pas l'écran, et
  l'appel de réglage lui est refusé (REV-DR-12 (f)).
  **Vérifié** (D-CF-1) : essai contre le serveur simulé dans l'application assemblée, avec la recette Windows ; Q-CF-B
  [D] : recette hébergée et recette humaine sur Windows 11 ; en plus [P], un essai de bout en bout contre les images
  officielles des deux serveurs dans la recette hébergée, depuis deux postes (note T12 §6 point 6). L'essai à deux vrais
  PC est reporté (REV-EQ-5 (b)).
- **Terminé quand** : essais verts ; chaque aide relue à la source sur la version visée ([N] levés ou aide retirée) ; page
  du guide écrite ; le connecteur affiche son origine ; essai de bout en bout vert pour les deux solutions.
- **Dépend de** : **l'avis juridique sur le lien entre le connecteur et un serveur AGPL** (note T12 §5,
  `COEDITION_LICENCES.md:150` ; Q-SD-22, lecture (4)) — seule condition humaine ; T11 ; T3+T3v (contenu des versions au
  point) ; CF0 (intégrée) et CF-S (essai de connexion, fiche `connecteurs-familles`) ; moment A de `src/main/**` (COORD) ;
  tours de `catalog.ts` et de `docs/guide/**`. **T12b n'est plus une condition** (sans objet depuis Q-SD-22) ; ses faits
  sur les protocoles, les filtres d'adresses et le sens serveur → point (sections 7 et 9 de sa note) restent utiles.
  **Non prête** (§3.3). T13 de la v18 (texte précédent) : fiche `3dd4b40`, l. 4278-4349.

**T13s — Serveur de coédition libre fourni avec le produit** — **retirée** (v18.1 ; Q-SD-22, lecture (1) : « **aucun
serveur de coédition n'est fourni** avec Project OS ; […] la tranche `sd-T13s` est retirée » ; REV-EQ-1 : « on fourni
uniquement le connecteur pas de serveur c'est sa la nouvelle direction »)
- **Historique, résumé** : nouvelle en v14 pour Q-SD-17 (1) (« un serveur de coédition libre et gratuit est fourni avec
  l'installateur, au choix de l'administrateur entre ONLYOFFICE et Collabora ») ; sous-tranches T13s-O (ONLYOFFICE, 6 à
  9 cycles [H]) et T13s-C (Collabora, 4 à 7) ; forme F2a (paquet officiel dans l'installateur ; F1 et F2b seulement après
  confirmation du propriétaire, cas (iv)) ; voie réseau (a), relais HTTP et WebSocket par le point (repli (b), écoute en
  HTTPS) ; écran d'administration du point (choix, limites gratuites, mémoire, prérequis, mentions de licence) ; contrôles
  de construction étendus ; vérification de version sur un geste de l'administrateur ; voie (α) des correctifs par défaut
  ((β) après le cas (v)) ; v16 : construite serveur par serveur, après un verdict `oui` de T12b ou la réponse du
  propriétaire au cas (ii) ; v18 : condition affichée (Q-SD-19, essai (5)). Texte complet : fiche v18 (`3dd4b40`,
  l. 4351-4430), intégrée à la branche d'intégration par `fdb6bc69`.
- **Effets du retrait** : T13s-O et T13s-C sortent du §6 (− 10 à − 16 cycles) ; les cas (ii), (iv) et (v) du §4.4 sont
  clos, sans objet ; le mineur 6 de la relecture de la v18 (essai (5)) est sans objet ; les points 18, 19, 21 et 28 du
  §4.3 sont clos ; les rangées du §5 propres au serveur fourni sont sans objet ; `hosting/**`, `electron-builder.yml`,
  `scripts/check-*.mjs` et `deploy/coedition/**` ne sont plus touchés par cette fiche au titre de la coédition ; la note
  T12b reste comme information.

**T13m — Microsoft 365 comme serveur existant d'une organisation, après vérification à la source** (nouvelle ;
famille connecteurs ; Q-SD-17 (3))
- Décision [D, Q-SD-17 (3), lecture de la coordination] : « Microsoft 365 n'est pas retiré : il reste à vérifier à la
  source (`docs/conception/COEDITION_LICENCES.md` §6) comme serveur existant d'une organisation ».
- **v18.1** : Q-SD-22, lecture (3) : « Microsoft 365 reste un outil possible à vérifier (Q-SD-17 lecture (3), tranche
  `sd-T13m`) » ; Q-SD-23, lecture (1) : présenté à l'écran des solutions de T13 seulement « si T13m le confirme » ; ses
  champs et leurs aides suivent l'essai (14) de T13 ; l'information du 19 octobre sur Word de bureau a été corrigée
  auprès du propriétaire par la coordination (`docs/revue/equipe-2026-10-20.md:233-235` ; §4.3 point 20, clos).
- Contenu : d'abord la vérification à la source du §6 point 4 de la note T12 (éligibilité du programme de partenaires de
  stockage, licence d'édition `SHAREPOINTWAC`, Office Online Server et sa fin de support annoncée au 2026-12-31 [S], voie
  par OneDrive ou SharePoint et l'API Graph [N], **SharePoint Server sur site** comme serveur existant d'une organisation
  (coédition dans Word de bureau [S, §1.3 octies]), tarifs), écrite dans une note ; ensuite seulement, s'il existe une voie
  ouverte à une organisation cliente, un adaptateur de `CoeditProvider` qui s'appuie sur l'OAuth Microsoft 365 de la
  fiche `connecteurs` (Q-CF-E (a), CF5) ; les documents sortent alors vers Microsoft, choix de l'administrateur affiché.
- Essais : définis après la vérification ; au minimum ceux de T13 (1) à (8b) sur un profil simulé.
- Dépend de : un environnement qui joint `learn.microsoft.com` (§4.3 point 4) ; T13 (et, par T13, l'avis juridique) ;
  CF5 ; l'avis juridique n'est pas une condition propre à T13m (aucune licence libre en jeu), sauf ce que la note de
  vérification fera apparaître. **Non
  prête**. Si la vérification ferme toute voie, la coordination le présente au propriétaire (§4.4).

**T4 — Modèles synchronisés**
- Contenu : **premier commit de K : `switch` exhaustifs de tous les lecteurs (§2.9)** ; clé espace ; portée `grant` ;
  rejeu reçu couvert ; portée servie `grants` ; portée des événements de modèle ; retrait à la perte du droit (lignes,
  fichiers, événements, contenus) et pour les espaces existants ; dépôt ; `createTemplate`, `recordTemplateVersion` ;
  R-ECR v7 (forme P, ports, colonne mixte `archived_at`, clés égales déclarées, contrôles de changement sautés,
  **contrôles de l'état à l'appel et au point, classes par cause**, dont le catalogue des méthodes pour
  `associateTemplate`) ; **P-PUB** (mise en œuvre écrite en tête, §2.9) ; **garde de connexion** de la publication et de la nouvelle version d'un modèle existant (D-SD-12 B,
  D-SD-15 B ; §2.2 R-ECR-5 ; `syncFacts.pointConnected`), création d'un modèle permise hors ligne et abandon au retour (R-ECR-5, `document_template_pending`, `documents.0008`) ; `refusedWrites` des modèles ; **retrait des méthodes de modèle de `uncapturedMethods`** (posées par T3) et leur
  classement en captées ou désignantes (essai (25d) de T3 mis à jour) ; classement de leurs champs saisis ; déclaration
  `writeForms: { document_template: 'P' }` (contrat de T6b). **Mode `team`
  seul** : `local` et `own-account` sont la tranche T4p, livrée juste après.
- Fichiers : COORD : `types.ts` (`method`, portée par genre d'entité, `syncFacts.pointConnected`), `core/index.ts`, et `call-context.ts`,
  `session.ts` si P-PUB suit (ii) ; K : `core/sync/protocol.ts`, `sync/{scopes,service,realign,contents,reduced}.ts`,
  `sync-server/{authority,contents}.ts`, `access/service.ts` (`receivedReplayCovers`) ; FORMATS : `documents/**`
  (dont `documents.0008`), `contracts/api/documents.ts` (additif), `TemplatesPage.tsx`, `TemplateView.tsx`.
- Essais : A importe et publie, B génère depuis ce modèle ; compte sans lecture : ni ligne, ni fichier, ni événement de
  modèle dans son état réduit et ses tirages, aucun 404 répété ; rôle retiré, en ligne et hors ligne : lignes, fichiers,
  événements et contenus du magasin retirés au tirage suivant ; archive d'un espace d'avant T4, poste d'un compte sans
  lecture : retirés au premier tirage ; dépôt refusé sans écriture `templates` ; R-ECR (i) à (viii) sur
  `updateTemplate` (deux renommages ; renommage contre description ; même nom ; ABA ; écriture égale puis renommage
  concurrent), (iii-X) et (v-X) sur l'archivage (sondes rv7), (viii) sur `associateTemplate` et `dissociateTemplate`,
  (viii') (h1) ; **R-ECR-7, un essai par ligne du tableau des causes (§2.2)** : (h2b) B dissocie, A publie ; (h3) B
  change les correspondances, A publie ; (h4) A publie et synchronise, B archive sans tirer ; (h4-inv) B archive et
  synchronise, A publie sans tirer ; (h7) B change les correspondances et synchronise, A publie sans tirer ; (h7b) même
  chose avec des correspondances valides : trois espaces identiques, versions comprises, aucun `receivedFailed`, refus
  présenté ; **(cat-1) le catalogue d'une méthode importée retire le trait « document » d'un type ; B, sans tirer,
  associe le modèle à ce type : refus `VALIDATION` au point, classe γ, « garder celle du point » → association du point,
  trois espaces identiques** ; [P] (h5) B abandonne le brouillon, A publie : abandon refusé, fichier gardé sur B ; (h6) B
  associe à une autre méthode, A publie ; (h8) création de modèle refusée (droit retiré) : « garder celle du point » le
  retire ici ; (h9) correspondances refusées pour un droit retiré : « garder celle du point » → identiques ; seconde
  publication : refus présenté, jamais appliquée sur le poste qui l'a faite ; **publication hors ligne : refusée à l'appel
  avec le message de D-SD-12 B, aucune ligne en attente ; nouvelle version d'un modèle existant hors ligne : refusée à
  l'appel avec son message, aucune ligne (D-SD-15 B), y compris pour un modèle créé hors ligne et pas encore accepté ;
  création d'un modèle hors ligne (`importTemplate`, `addFromLibrary`, `copyTemplate`) : acceptée, modèle présent sur le
  poste, première version en attente (α), numéro 1 au point, identique partout après la reconnexion ; liaison
  coupée entre l'appel et le tirage : ligne en attente (α) ; deux postes qui enregistrent un brouillon du même modèle : le
  second est refusé au point (« brouillon déjà présent »), aucune version parallèle de modèle** ; **(grant-fk) compte C qui
  lit le projet sans lire les modèles, puis perte du droit de lire les modèles pour un autre compte : documents générés
  présents, « modèle non disponible », état réduit servi, réalignement accepté, espace qui se rouvre, `recordVersion` reçue
  qui porte un modèle : appliquée** ; poste ancien : aucune opération `grant` remise ;
  rejeu reçu d'une opération `grant` : aucune décision refaite ; ajouter `grant` sans la traiter : `npm run typecheck`
  rouge aux 4 lecteurs typés et essai de structure rouge aux 6 autres (§2.9).
- Terminé : parcours UC-23 à UC-25 en équipe ; (h1) et (assoc-2) verts sur la version intégrée de T6 après T6b (CA-14).
- Dépend de : T3+T3v ; T0r ; T0n ; T1c ; T0p ; T6b et `fuites-historique-listes` intégrés. D-SD-12 B et D-SD-15 B
  prises [D].

**T4p — Modèles privés : trois modes dans le cadre de l'administrateur** (nouvelle ; K, FORMATS ; D-SD-10)
- Contenu : §2.9 « Modèles `private` » : **un magasin par mode**, sans colonne `sharing` ni nouvelle sorte de portée de
  ligne. (1) `local` : tables propres au poste `document_local_templates` et `document_local_template_versions`
  (`documents.0009`), dossier `files/local-templates/` (`stationFileDirs`), genre d'historique `document_template_local`
  (`stationEventKinds`), méthode interne `documents.markStationOnly` (déclarée non captée) appelée en imbriqué par les
  méthodes de modèle visant un modèle `local` ; (2) `own-account` : tables répliquées `document_account_templates` et
  `document_account_template_versions` (`documents.0010`), portée de table `account` (`owner_account_id`), clé de contenu
  « compte » (dépôt et lecture du seul compte propriétaire), genre d'historique `document_template_account`
  (`stationEventKinds`) ; (3) `team` : livré par T4 ; `private_template_modes` fixé par l'administrateur
  (`documents.setTeamOptions`, T11), défaut `local` seul ; mode choisi à la création, copie pour en changer ; étiquette
  « hors bibliothèque » et avertissement d'import ; écrans.
- Fichiers : COORD : `modules/types.ts` (aucun contrat nouveau attendu : `stationEventKinds`, `stationFileDirs` et
  `TableScope.account` existent) ; K : `core/sync/protocol.ts` (`contentKeySchema`, clé « compte »),
  `sync-server/{authority,contents}.ts` et `sync/contents.ts` (dépôt et lecture d'un contenu de clé « compte »),
  **`sync/{service,scopes,concordance,reduced,realign}.ts` et `access/service.ts` : à relire et à modifier seulement si les
  essais (3) à (6) l'exigent** (la v8 ne les listait pas) ; FORMATS : `documents/**` (`documents.0009`, `0010`, `index.ts` :
  `stationTables`, `stationFileDirs`, `stationEventKinds`, `uncapturedMethods`, `tableScopes`), `TemplatesPage.tsx`,
  `TemplateView.tsx`, `documents/service.ts` (`assignInitialTemplateModes`, résumé de `generated`) ; écran du passage en
  équipe `renderer/features/team-setup/PromoteWizard.tsx` (responsable à confirmer en P-8).
- Essais (point réel ; A et A2 sont deux postes du même compte, B d'un autre compte, C sans le droit de lire les modèles) :
  (0) une méthode de modèle qui appelle `documents.markStationOnly` est inscrite au journal `local`, raison `declared`,
  jamais `pending` ; le point ne reçoit rien (compteur d'opérations du point inchangé) ; rouge si l'appel imbriqué ne rend
  pas l'opération non captée ;
  (1) cadre `local` seul : l'auteur ne peut pas choisir un autre mode ; (2) cadre à trois modes : chaque mode au choix de
  l'auteur ; **(3) réalignement de l'auteur** (perte puis regain d'un projet, `needs_realign`) : le modèle `local`, son
  fichier et son historique sont toujours là et utilisables (rouge si la table est répliquée sans report) ; **(4) passage en
  équipe** : l'archive de départ contient le modèle `local` de l'auteur (limite écrite) ; l'état initial préparé par le point
  n'en contient ni ligne, ni fichier, ni événement ; un poste qui rejoint (`sync.join`) n'en reçoit rien ; **(5) empreintes** :
  A (qui porte un modèle `local`), B et le point : `differingTables` vide et `sync.status` sans écart ; idem avec un modèle
  `own-account` sur A, A2 et B (B n'a ni ligne, ni fichier, ni événement ; le point garde la ligne ; la comparaison de B
  porte sur sa portée servie) ; **(6) mode `own-account`** : A2 reçoit le modèle et son fichier ; B n'en enregistre rien
  (lignes, fichiers, événements, titre, date) et reçoit `404 unknown_content` s'il demande le contenu par son empreinte ;
  mode `team` : B qui lit les modèles le voit « hors bibliothèque », C ne le reçoit pas ; (7) mode fixé à la création, copie
  dans un autre mode ; (8) l'administrateur retire un mode : les modèles existants le gardent et restent utilisables (R-16),
  aucun nouveau modèle ne le prend ; (9) sortie d'équipe ; (10) sauvegarde et restauration sur place ; (11) hors ligne :
  `local` fonctionne en entier ; `team` et `own-account` : publication et nouvelle version refusées (D-SD-12 B,
  D-SD-15 B), création acceptée ;
  renommage, archivage et correspondances acceptés hors ligne et synchronisés au retour (la v9 refusait toute écriture
  hors ligne, plus que T4) ; **(12) B génère un document depuis son modèle `local`, puis depuis un modèle `own-account` :
  aucune erreur de clé étrangère sur B ni sur A ; A voit « modèle non disponible sur ce poste »** ; **(13) l'historique du
  document sur A ne nomme pas le modèle privé de B (« modèle privé »)** ; **(14) passage en équipe d'un espace qui a deux
  modèles privés : l'écran propose `local` par défaut ; l'archive de départ ne les porte dans les tables répliquées que si
  le mode `team` a été choisi ; un compte qui lit les modèles ne reçoit que ceux-là**.
- Terminé quand : (0) à (14) verts avec un point réel.
- Dépend de : T4 (et livrée sans publication entre les deux, §2.9) ; T11 (options d'équipe). D-SD-10 et D-SD-15 B
  prises [D].

**T5 — Copies partielles et invités**
- Fichiers : K : `sync-server/authority.ts` (version rapportée à son document avant `guestsOf` ; **lecture d'un contenu
  par un compte qui ne lit qu'une partie du projet : contenu désigné par une ligne d'un objet qu'il lit**, règle que la
  v12 plaçait dans T3a, retirée de T3a en v13 ; la lecture d'un compte qui lit tout le projet reste celle de la tête),
  `sync/service.ts` ; FORMATS : écran.
- Décisions du 19 octobre qui précisent T5 [D] (§4.2) : **Q-DOC (a)** « D-SD-8 prime ; l'invité reçoit en lecture seule
  les documents produits par la réunion, même si sa règle de masquage les cacherait » ; **Q-COPY (a)** « une action
  ouverte à la personne désignée (D-UC08-ACC) est copiée sur son poste, en lecture seule » ; **Q-ACC-W (a)** « une
  personne désignée ne modifie pas l'action depuis une copie partielle ; elle le fait depuis un poste qui détient le
  projet » ; **Q-PART (a)** : seuls les comptes de portée partielle au sens du code sont en lecture seule selon D-UC08-2.
- Essais : compte partiel (D-SD-2 B, Q-PART (a)) : le fichier est demandé à l'ouverture, jamais tiré d'office, posé en
  lecture seule ; le contenu d'un document que le compte ne lit pas : 404 ; modification refusée par le noyau ;
  personne désignée (D-UC08-ACC, Q-COPY (a)) : les documents liés à l'action copiée sont lus à la demande, en lecture
  seule, sur le poste qui détient la copie ; **sur ce poste, aucune version n'est enregistrée** (Q-ACC-W (a)) ; depuis un
  poste qui détient le projet, une personne en mode « lecture et modification » enregistre une version, déposée si
  `accountWritesInProject` couvre ce chemin (sinon retenue, motif dit) ; un lecteur de tout le projet garde la lecture de
  la tête (essai (7) de T3a) ; invité (D-SD-8 A, Q-DOC (a)) : lit en lecture seule le fichier d'un document produit par sa réunion,
  **même si sa règle de masquage cacherait ce document**, et reçoit 404 pour une autre réunion. (La garde « une copie
  partielle reçue n'est jamais renvoyée » de la v8 est **retirée** : D5 (b) vise l'envoi à l'IA, §2.16.)
- Terminé : comportements décidés, prouvés avec un point réel.
- Dépend de : T4 (`authority.ts`) ; T3a (dépôt) ; la décision d'accès D-UC08-ACC et la copie des actions de la fiche
  `uc08-visibilite` (P-8). D-SD-2 B, D-SD-8 A, Q-DOC, Q-COPY, Q-ACC-W et Q-PART prises [D]. Les boutons de modification
  absents (D-UC08-3) relèvent de `uc08-visibilite`, hors de cette fiche (CTRL-5).
- **v18.1** (revue du 2026-10-20 ; §1.3 undecies, §4.2 quater) : Q-COPY et Q-ACC-W sont remplacées par REV-DR-6 ;
  D-UC08-2 et Q-PART par REV-DR-9 ; D-UC08-ACC par REV-DR-12 (a) ; D-SD-2 en partie par REV-DR-9 et REV-DR-10 (avec
  « Modifier, seulement ce qui le concerne », une nouvelle version d'un document lié est permise) ; le mot « régénère » de
  Q-DES-DOC par REV-DO-3 (b) (Carla dépose sans régénérer ni archiver). T5 garde : le fichier remis à la demande
  (D-SD-2), les invités (D-SD-8, Q-DOC ; invité réunion par réunion, REV-DR-12 (e)), la lecture d'un contenu par un
  compte partiel ; la « lecture seule » suit désormais la grille. La modification depuis une copie partielle et le dépôt
  d'un document lié depuis son PC sont `sd-ECRIT-COPIE` (à chiffrer) ; les boutons absents de l'écran Documents,
  `sd-DOC-ECRAN` (REV-DO-3 (e), confiée à SD par le plan de reprise). T5 est réécrite à son moment A, après le contrat
  de la grille ; ses essais « modification refusée par le noyau » et « sur ce poste, aucune version n'est enregistrée »
  (Q-ACC-W) ne valent plus tels quels.

**T7 — Packs** : G : `contracts/api/packs.ts`, `packs/**`. Pack de 1 Mio sur A, présent sur B ; même clé et version
des deux côtés → refus présenté ; `packs.create`, qui lit un modèle en imbriqué (`packs/service.ts:154`), reste captée
(règle de l'appel imbriqué de T3, essai (25f)) : essai propre de T7, pack créé avec un modèle sur A, présent sur B.
Terminé : parcours prouvé ; modèles résolus sur B après T4. Dépend de : T0r ; T3 (appel imbriqué) ; T4 pour les
modèles. D-SD-0 A prise [D].

**T8 — Imports** : DATA : `imports/**`, `contracts/api/imports.ts`, `renderer/features/imports/**`. Import CSV sur A
→ objets et lot sur B ; annulation concurrente sous R-ECR v7 : essais (i) à (xi) ; `assertWritable` de
`imports/service.ts:592, 1061` sous R-ECR-7a/7b (relevés d'`imports` passés de `not-replicated` à `handled` dans
`tests/integration/assert-writable-inventory.ts`, après T3) ; rejeu sans lecteur Access ni ODB ; au-delà de 4 Mio par opération :
**refus avec une explication et un découpage proposé** (D-SD-3 A) ; le fichier d'origine reste sur le poste qui
importe, seules les lignes importées et validées voyagent (D-SD-11 A). Dépend de : T0, T0k, T0r, T0n ; T3 (port au retour,
opération désignée, `recordDocuments`). Terminé : parcours prouvé. [O] CH-40 cite `imports/service.ts`.

**T9 — Interface** : U : `ui/**`, `core/ui/**`. Essais d'ADR-U1 §4.3 ; même disposition changée sur deux postes du
même compte hors ligne : trois espaces identiques, horloge réelle ; `ui_team_templates` sans `rev + 1`. Terminé :
parcours prouvé. Dépend de : **T0** (`notify`, R-ECR-0) ; T3 si les préférences suivent la forme P (port) ;
confirmation écrite de K et U sur R-ECR-6 [C].

**T10 — Preuve d'assemblage** : Q : `tests/qualite/**` ; S : guide ; COORD : `STATUS.md`, registre. Deux
applications et un point réel ; sauvegarde et restauration comme copie ; restauration ancienne du point ; mesure à
5 000 versions ; transfert d'un fichier de 500 Mio avec coupure ; dossier de récupération de bout en bout. Terminé :
préalable au statut « vérifié ». Dépend de : toutes.

### 3.2 Ordre exact

**Séquence unique de construction** (une tranche à la fois par fichier partagé ; des tranches à fichiers disjoints
peuvent courir en parallèle, avec leurs commits de `types.ts` dans cet ordre ; T6b, T2b, T2c, T3a, T12b et T3a-f
sont intégrées ; T13s est retirée ; v18.1) :

T1c (en construction ; livrée après sa relecture et la marque « intégré » de T3a-f) → **chiffrage** (tranches à
chiffrer, étape 3 du plan de reprise) → **`sd-FUITE-PC`** (après `uc08-REGEN` sur `documents/service.ts`, ordre proposé)
→ **`sd-SRV-VERIF`** (après la validation de son chiffrage) → T1d → T0 → T0k → T0p → T0r → T0n → T0j → T0m (T0m-p
compris) → T6r → T2 → T3+T3v → T3b → T3c → T3d → T3e → T9 → T11 → T4 → T4p → T5 → T7 → T8 → T13 → T13m → T10 ; les
autres tranches à chiffrer prennent leur rang à la validation du chiffrage ; T1s (§4.3 point 29) après T1c si la
coordination en fait une tranche.
**T12** (évaluation, sans code) est **intégrée** (`f0a70fff`) ; **T12b** (documentaire) est **intégrée** (`128724b4`) et
sans objet pour la construction depuis Q-SD-22 ; **T3a** et **T2c** sont intégrées (`7129ee55`, `dd69c3ab`) ; **T3a-f**
(finitions) est **intégrée** (`fdb6bc69` ; registre « prévu », §3.5 demande 12) : T1c vient après elle sur
`sync/service.ts` et n'est livrée qu'après sa marque « intégré » (O-20). **T13s est retirée** (v18.1 ; Q-SD-22,
REV-EQ-1). T13 attend **l'avis juridique** sur le lien entre le connecteur et un serveur AGPL (condition humaine) ; T13m
attend T13 (donc, par elle, l'avis juridique) et la vérification Microsoft à la source. Aucune tranche n'attend une
question au propriétaire ; `sd-SRV-VERIF` et `sd-ECRIT-COPIE` attendent la validation de leur chiffrage par le
propriétaire (plan de reprise, (e) 4). Historique (v18) : T12b et T3a-f « livrées » ; T13s-O et T13s-C suivaient la
réponse au cas (ii) (Q-SD-19), et, en F1, F2b ou avec la voie (β), les cas (iv) et (v).

Suite par fichier partagé [V, v18.1 : table d'ordre de passage du registre à `976bcdce` (l. 560-582), qui fait foi pour
les fichiers qu'elle nomme ; v17 : la même table à `28479a52` (l. 543-559), qui fait foi pour les
fichiers qu'elle nomme, et zone de la session SD à `157fb758` (l. 88) ; les autres suites sont celles de la fiche, à
inscrire au registre au moment A de chaque tranche ; fiches voisines relues sur leurs branches le 2026-10-20 (§1.4)] :

| Fichier | Suite |
|---|---|
| `sync-server/authority.ts` | T6b (intégrée) → T3a (intégrée, `7129ee55`) → T0r → T0n → T3 → T3v → T3d → T3e → T11 → T4 → T4p → T5 ; les tranches de `uc08-visibilite` qui le touchent s'y insèrent au moment A ; **v18.1** : `uc08-FIP-b` y prend son tour (registre l. 582, C-3 avec SD) ; `sd-SRV-VERIF`, `sd-JETON-PC`, `sd-ECRIT-COPIE` (à chiffrer) à leur rang après le chiffrage |
| `access/service.ts` | `fuites-historique-listes` (intégré) → T3a (intégrée) → registre à `976bcdce`, l. 576 : `uc08-FRR` (intégrée, `45794a5`) → `uc08-FIP-a` → `uc08-RO-2` → `uc08-T1a` → `uc08-T1c` → `uc08-T1g-n` → `uc08-FIP-b` (si elle touche ce fichier) → `uc08-T2a`, puis `sd-T4` (à inscrire à son moment A) ; `uc08-ACC-3` retirée (v18.1 ; la v18 citait la l. 554 à `28479a52`) ; côté point, `sd-SRV-VERIF` (à chiffrer) demandera son rang |
| `sync/contents.ts` | T3a (intégrée) → T3 → T3d → T3e → T4 → T4p |
| `sync/service.ts` | T3a (intégrée ; initialisation du cycle, ligne du bilan) → **T3a-f** (intégrée, `fdb6bc69` ; registre « prévu », demande 12 ; ligne du bilan, poste à plusieurs comptes) → **T1c** (`resolution`, résultats d'envoi et tirage d'une écriture marquée `effect_absent`, échec du rejeu) → T0 (`journalResolution`, `designate`) → T0k → T0p (`onOwnReturn`, `appliedOnReturn`, `onApplied`) → T0r → T3 → T3v → T3d → T3e → T11 → T4 → T5 ; **v18.1** : T1s (§4.3 point 29) après T1c ; `sd-ECRIT-COPIE` et `sd-PC-COLLEGUE` (à chiffrer) à leur rang |
| `sync/index.ts` | **T1c** (migration) → T0 (migration `designated_by`) → T0k → T0r → T3v → T3e |
| `sync/recovery-fields.ts`, `tests/integration/recovery-fields-inventory.test.ts` | registre à `976bcdce`, l. 578 (pour `recovery-fields.ts`) : **T1c** → `ap-T15` → `ap-T14` ; suite de la fiche, à inscrire au moment A de chaque tranche : T0 (`pinnedFields`) → T0n (`pointFields`) → T0j → T0m → T3 → T4 → T4p → T7 → T8 ; CF8 (`connecteurs`) au moment A |
| `core/access/catalog.ts`, `tests/unit/access.test.ts` | **registre à `976bcdce`, l. 574 (fait foi)** : `ap-T0` (intégrée, `2f9d3406`) ; `ap-T17` (**intégrée** `bdf95890`) → **T1c** (méthodes du dossier, `always`, plafond) → `uc08-RJ` ; puis, « à leur tour » (C-21), `uc08-T1a`, `uc08-T1g-n`, `uc08-T2a` et `ap-T6`, `ap-T9`, `ap-T15`, `ap-T14`, une à la fois dans l'ordre de leur moment A ; `uc08-ACC-1b` retirée ; T3, T3d, T11, T4, T4p et T13 de cette fiche s'y inscrivent à leur moment A (demande 7, inscrite). v18.1 : `ap-T17` est intégrée, T1c peut passer (la v18 citait la l. 552 à `28479a52` et écrivait « registre à mettre à jour » : fait) |
| `tests/unit/migrations-frozen.test.ts` | entrée ajoutée par l'intégrateur (coordination, registre l. 547-548) de chaque tranche qui ajoute une migration (`cf-CF0`, `ap-T0` : intégrées ; puis T1c, `sd-FUITE-PC` (colonnes de la marque d'ouverture), T0, T0r, T3v, T3e, T2… ; v18.1 : `uc08-ACC-1b` retirée) ; une intégration à la fois |
| `core/sync/journal.ts`, `core/contracts/capture.ts` | T0 |
| `api/dispatcher.ts`, `app/backend-app.ts` | T0 → T3 (`stationMethods`, règle de l'appel imbriqué) |
| `core/sync/conflicts.ts`, `ConflictsSection.tsx` | T0r → T3v |
| `core/sync/protocol.ts`, `contracts/api/sync.ts` | **T1c** (`contracts/api/sync.ts`) → T0r → T3 → T3d → T3e → T11 → T4 → T4p |
| `core/items.ts` | T0r |
| `src/backend/modules/core/{links,proposals,projects,project-migration}.ts`, `finance/{service,index}.ts` | `uc08-E2` (intégrée, `c674e4a3`, `core/{handlers,proposals}.ts`) → T0n ; `uc08-E2-b` au moment A |
| `core/{phases,baselines}.ts`, `contracts/api/core.ts` | T0n → T0j → T6r (`phases.ts`) |
| `core/index.ts` | T0r → T0n → T0j → T4 |
| `core/migrations.ts` | T0 → T0j |
| `meetings/service.ts`, `meetings/index.ts`, `meetings/migrations.ts` | T0m (T0m-p compris) ; tranches de `uc08-visibilite` ordonnées au moment A |
| `sync/realign.ts` | **T1c** → T1d → T2 → T3 → T3c → T4 → T4p |
| `sync/recovery.ts` | **T1c** → T1d |
| `sync/station.ts` | **T1c** → T2 |
| `sync/reduced.ts` | T2 → T4 |
| `sync/scopes.ts` | T4 → T4p |
| `backup/**`, `core/backup/format.ts` | T3e (CH-80, CH-81, CH-85 : ordre au moment A) |
| `documents/service.ts`, `documents/index.ts` | T2b (intégrée) → T2c (intégrée, `dd69c3ab`) → **`uc08-REGEN`** (`service.ts` seulement : `generate` et une fonction nouvelle ; cession C-3 demandée, §3.5 demande 13) → **`sd-FUITE-PC`** (`service.ts`, `index.ts`) → `sd-DOC-ECRAN` (à chiffrer) → T2 → T3 → T3v → T3b → T3c → T3d → T11 → T4 → T4p → T13 ; `uc08-FIP-a` passe sur `documents/index.ts` à son tour (registre l. 582) ; PIL-CR-1 et un correctif d'`importFile` (SEC, décrit pour la coordination) demandent leur rang à leur moment A (v18.1) |
| `sync-server/**` (routes de coédition), `core/sync/protocol.ts` | … → T11 → T4 → T4p → T5 → **T13** (hôte de coédition, signature, rappel restreint, `coedit-v1`) ; T13s-O et T13s-C retirées (v18.1) |
| `modules/hosting/**`, `HostingPage.tsx` | T3d (O, alerte de place) ; v18.1 : T13s retirée ; `sd-HEBERGE` et `sd-CERT` (à chiffrer ; zone O suspendue, attribution demandée, §3.5 demande 19) |
| `src/main/coedit-window.ts` (nouveau), `src/main/main.ts` | T13 (fenêtre isolée) ; T13s retirée (v18.1) ; ordre avec les autres chantiers de `src/main/**` au moment A |
| `connectors/**`, `core/connectors/catalog/**` | `cf-CF0`, `cf-E1b` (intégrées, `c48c2955`) → CF1a, CF-S… (fiche `connecteurs`, session CF) → T13 (adaptateurs, entrée « Coédition ») → T13m |
| `docs/conception/COEDITION_SERVEUR_FOURNI.md` (nouveau), `docs/juridique/POINTS_A_VALIDER_LICENCE.md` | **T12b** seule (intégrée, `128724b4` ; sans objet pour la construction depuis Q-SD-22 ; rangée n° 18 à annoter, demande 17) |
| `documents/one.ts` | T2c (intégrée) |
| `tests/integration/documents-sans-borne.test.ts` | T2b (intégrée) → T2c (intégrée) |
| `tests/integration/sync-depot-ecrivain-limite.test.ts` | T3a (intégrée) → **T3a-f** (intégrée, `fdb6bc69` : essais (13) et (14), titre de (12)) |
| `tests/integration/documents-one-gros.test.ts` | T2c (intégrée) → **T3a-f** (intégrée, `fdb6bc69` : gardes de course par lien, en-tête) |
| `docs/guide/08-documents-modeles.md`, `docs/guide/**` | registre à `976bcdce`, l. 581 (`docs/guide/**`) : `uc08-RO-2` → `uc08-FIP-b` → `uc08-T2b` (`uc08-ACC-4` retirée ; v18 : l. 559 à `28479a52`) ; la phrase des l. 82-83 visée par la relecture de T2c est écrite par la coordination (demande 5, faite) ; T13 demande son tour pour la page de la procédure de connexion (demande 18) |
| `DocumentView.tsx`, `DocumentsTab.tsx`, `documents/migrations.ts` | **`sd-FUITE-PC`** (libellé « Consulter », état « modifiée après une ouverture par … », marque d'ouverture) → `sd-DOC-ECRAN` (à chiffrer) → T2 → T3 → T3v → T3b → T11 → T13 (v18.1 ; STU lit `migrations.ts:15-24` sans l'écrire) |
| `renderer/features/sync/**` | **T1c** → T0r (`ConflictsSection.tsx`, `ReceivedDivergence.tsx`) → T3v |
| `types.ts` | T6b (intégrée) → T1d → T0 → T0p → T0r → T0n → T0j → T2 → T3 → T3v → T4 → T4p ; commits des fiches voisines insérés au moment A |
| `session.ts`, `call-context.ts` | T0 → T4 (si P-PUB suit (ii)) → T9 (lecture seule) |
| `tests/integration/sync-capacites-equipe.test.ts` | T0n (A5) → T0m (A2, A3) → T6r (A6, RV1) |
| `tests/integration/assert-writable-inventory.ts` | registre à `976bcdce`, l. 579 : `sd-T0n` → `sd-T3` → `sd-T8` → `cf-CF8` → `ap-T9` → `ap-T14` (CF8 quand `connectors.*` quitte `uncapturedMethods`) |
| `renderer/features/projects/{PhasesTab,BaselinesTab}.tsx` | T0j |
| `renderer/features/team-setup/PromoteWizard.tsx` | T4p |
| `packs/**` | T7 |
| `connectors/**` | CF-E1a et CF-E0 intégrées ; CF-E1b, CF8 (M) : hors de cette fiche ; l'inventaire de T0n et la liste des champs saisis les suivent |
| `hosting/**`, `HostingPage.tsx` | T3d (O) |

Étapes :
1. **Maintenant** (v18.1) : **T1c** en construction (reprise) ; livrée après sa relecture hostile et la marque
   « intégré » de T3a-f au registre (demande 12) ; puis le **chiffrage** des tranches à chiffrer ; puis **`sd-FUITE-PC`**
   à son tour sur `documents/service.ts` (après `uc08-REGEN`, ordre proposé, demande 13) ; puis **`sd-SRV-VERIF`** après
   la validation de son chiffrage. T12b, T3a-f, T2c et T3a sont intégrées ; `ap-T17` aussi (`catalog.ts`, l. 574).
   Inscrire au registre les responsables de `core/links.ts`, `core/proposals.ts` et de `PromoteWizard.tsx`.
2. Après T1c : **T1d**, puis **T0** (fichiers `sync/service.ts`, `sync/index.ts`, `recovery-fields.ts` après T1c ;
   `types.ts` après T1d), puis **T0k** et **T0p**.
3. Après T0, T1c et T3a (`authority.ts`) : **T0r**.
4. Après T0k, T0p et T0r : **T0n** ; puis **T0j** ; puis **T0m** (T0m-p compris) ; puis **T6r**.
5. Après T1d et T2c : **T2**.
6. Après T0n, T2, T3a : **T3**, puis **T3v** ; les deux intégrées au même moment.
7. Puis T3b, T3c, T3d, T3e, T9 (après T0 ; après T3 si les préférences suivent la forme P), T11.
8. T4 (après T3+T3v, T0n, T0p), T4p ; puis T5 (D-UC08-ACC et copies d'actions de la fiche `uc08-visibilite`).
9. T7 après T0r et T3 (sa partie « modèles » après T4). T8 après T0, T0k, T0r, T0n, T3. T13 après l'avis juridique
   (lien connecteur ↔ serveur AGPL), T11, T3+T3v, CF0 et CF-S ; T13m après T13, CF5 et la vérification Microsoft à la
   source (v18.1 : T13s retirée ; T12b n'est plus une condition).
9 bis. **T12b** : intégrée (`128724b4`) ; sans objet pour la construction (v18.1) ; elle ne touchait que deux documents.
10. T10 en dernier.

Aucune tranche intégrée seule ne rouvre un défaut :
- T3 attend T3v : sinon la validation reste calculée par `created_at` (S4) ;
- T3 porte sa migration `documents.0005` : sinon un document généré reçu échoue sur la clé étrangère du modèle ;
- T3 et T4 attendent T1b (intégrée) **et T1c** : sinon le travail non envoyé d'un projet perdu est retiré sans le choix
  de la personne ; T2 attend T1d pour la même raison (copie de travail) ;
- T6r, T3 et T4 attendent T0k : sans `capturing()`, l'écriture égale n'est pas captée en équipe [V, v6, `NO_CAPTURING`] ;
- **T0n attend T0p** : sans le port au retour, `rev` et `updated_*` de la ligne `projects` divergent (xvii-b) ; et une
  déclaration `'P'` sans port est exclue par le contrat de T6b (`types.ts:346-347`) ;
- **T3 et T4 attendent T0r, et T6r, T4 et T8 attendent T0n** : sans le mécanisme commun et sans l'inventaire, une
  écriture refusée reste appliquée sans arbitrage (h2b, pc1) ;
- **T3 attend le contrat de T0** (désignation à N opérations, une transaction, raison `designating`) : sinon l'heure
  d'une opération désignée est relue, et un hôte capturable part en plus des opérations désignées ;
- **T3 porte la règle de l'appel imbriqué** dans le même commit que `stationMethods` : sinon une opération captée qui lit
  un modèle devient `station` et disparaît du journal (majeur 4 de la relecture de la v11) ;
- **T4 porte R-ECR-7 et P-PUB dans la même tranche** : la réplication des modèles sans eux rouvre h2b, h3, h4, h4-inv,
  h7 et h7b [V, §1.3 points 2 et 5] ;
- T4 commence par les `switch` exhaustifs : sinon six lecteurs ignorent `grant` [V] ;
- T4p suit T4 sans livraison entre les deux (§2.9) ;
- T11 seule refuse le mode `coedition` (essai (8)) : il n'existe qu'avec T13 ;
- **T13 ne range jamais un fichier reçu du serveur comme contenu orphelin** : sinon le balayage du point
  (`authority.ts:205-210`) retire le travail de coédition d'un ouvreur resté hors ligne plus de sept jours (essai (9)) ;
- **(v18.1)** les règles propres à T13s (après T13 ; relais par le point ; F1 ou F2b après confirmation ; verdict de
  T12b ou réponse au cas (ii) ; voie (β) après le cas (v)) sont **sans objet** : T13s est retirée (Q-SD-22, REV-EQ-1) ;
  reste : **aucune tranche de coédition n'est intégrée sans l'avis juridique** sur le lien entre le connecteur et un
  serveur AGPL (T13 ; T13m par T13) ;
- **T13 n'offre aucune installation ni administration d'un serveur, et chaque champ de ses adaptateurs a son aide « où
  trouver cette donnée »** (Q-SD-23 ; essais (14) et (16)) ;
- **`sd-FUITE-PC` ne passe sur `documents/service.ts` qu'à son tour** (ordre proposé : `uc08-REGEN` d'abord, §3.5
  demande 13) : deux tranches à la fois sur ce fichier se gêneraient dans `generate` (conservation de la copie, `:1690`,
  et décision de lecture de REGEN) ;
- **`sd-FUITE-PC` n'attribue jamais une modification au compte qui relève** : seule la marque d'ouverture désigne
  l'auteur ; sans marque, rien n'est enregistré d'office (essais (3) à (6)) ;
- **T13 ne range aucun secret JWT sur un poste et ne télécharge un fichier rendu que depuis l'origine du serveur
  configuré** (essais (12), (13)) ;
- **T3 déclare toutes les méthodes `documents.*`** (captées, désignantes, non captées, propres au poste) : sinon les méthodes
  de modèle partent au point dès T3, sans R-ECR-7 ni P-PUB, et les marques « vue » et « avertissement confirmé » sont
  rejouées sur d'autres postes (majeur 3 de la relecture de la v10) ;
- **T0n ne retire aucune ligne figée** ; T0j et T0m-p appliquent D-SD-16 A : aucune ligne figée écrite avant le retour ;
- **T1c porte la liste des champs saisis et la règle des clés réellement écrites dès son premier jour** : sinon une entrée
  `operation` verse des valeurs d'avant l'écriture (majeur 1 de la relecture de la v11) ; T0 et T0n ajoutent leurs champs
  portés à l'essai de structure dans la même tranche ;
- **T1c ne rejoue aucune écriture renvoyable** : sinon une valeur plus récente de l'équipe est écrasée sur une copie
  restaurée (majeur 2 de la relecture de la v11) ;
- **T1c porte les droits `always` de ses méthodes** : sinon un compte en lecture seule ne peut ni lister, ni exporter,
  ni effacer ses entrées (mineur 5) ;
- **T2c garde le texte vérifié de tout `.one` lisible** : le chemin sans lecteur n'est ouvert qu'au-delà de 16 Mio relevés ;
- **T3a ne laisse jamais partir une opération dont le dépôt est refusé** (défaut majeur de la relecture de la v12) :
  l'invariant ne dépend pas de l'exactitude de `accountWritesInProject` ; elle ne change pas la lecture (le choix (ii)
  de la v12, qui privait un lecteur en retard, est retiré) ; ses essais (3), (4) et (7) le tiennent ;
- **T1c après T3a sur `sync/service.ts`** : régions différentes du fichier (cycle et bilan ; résultats d'envoi et tirage),
  mais un seul chantier à la fois ; T3a est intégrée ; **T3a-f puis T1c** (v18 : T3a-f est construite ; elle ne touche
  que la ligne du bilan ; v18.1 : T3a-f est intégrée, T1c est livrée après sa marque « intégré », O-20) ;
- **T1c après `ap-T17` sur `catalog.ts` et `access.test.ts`** (registre à `976bcdce`, l. 574 ; `ap-T17` intégrée) : un
  plafond de méthodes `always` et une
  ligne de catalogue changés par deux tranches à la fois se contrediraient ;
- **T3a-f garde le compte nommé** : le bilan nomme le titulaire dont le dépôt est refusé, jamais le compte de l'écriture
  en attente trouvée (essai (13)) ; sinon il dirait faux le motif du refus ;
- **T3e après T3d** : l'état servi allégé lit les fichiers avec la reprise de T3d.

### 3.3 Tranches prêtes à construire

**Critère** (consigne de la relecture) : une tranche est « prête » si (1) aucune décision ouverte ne la touche ; (2) ses
fichiers sont disjoints des autres tranches prêtes, de cette fiche et des fiches voisines, et de tout chantier de code en
cours ou pris au registre — sinon l'ordre imposé est écrit ; (3) elle est intégrable seule sans rouvrir un défaut ; (4) ses
essais peuvent échouer. Une tranche qui attend le **contenu** d'une autre tranche non construite n'est pas prête : elle le
deviendra dans l'ordre du §3.2. Une tranche qui ne partage avec une autre qu'un **fichier**, sans dépendre de son contenu,
est prête **en série** avec elle : l'ordre imposé est écrit (cas de T1c après T3a sur `sync/service.ts` ; `uc08` classe
FRR « en file » dans la même situation, le registre aussi pour T1c). **v17** : une tranche qu'une table d'ordre de passage
du registre range derrière une tranche **non intégrée** (T1c derrière `ap-T17`) est prête **après** cette intégration :
ses fichiers sont tenus d'ici là. **v18.1** : la même règle (O-20) vaut pour la **livraison** de T1c derrière T3a-f sur
`sync/service.ts` (marque « intégré » au registre) ; le chiffrage des tranches de la revue n'est pas une tranche : il ne
touche que cette fiche.

**Lecture de P-8 appliquée** (une seule, §1.4) : « chantier en cours » = chantier lancé par la coordination depuis la
reprise du 2026-10-14 et non intégré. **État lu à `28479a52` (v17)** [V, `git log`, `git worktree list`, registre l. 88,
513-521, 539-559 ; branches des sessions de domaine rapatriées, §1.4] : **aucun chantier de code en cours** ; intégrées
depuis la v16 : `sd-T3a`, `sd-T2c`, `ap-T0`, `uc08-E2`, `uc08-ACC-1a`, `uc08-T8b`, `uc08-RO-1` ; en file (table d'ordre de
passage) : `ap-T17`, puis `sd-T1c`, `uc08-RJ`, `uc08-ACC-1b` sur `catalog.ts` ; `uc08-FRR` sur `access/service.ts` ;
`uc08-E2-b`, `uc08-RO-2` ; sessions de domaine UC08, AP, CF, SEC : fiches seulement à la lecture. Limite : clone
superficiel et arbres des autres sessions non observables d'ici (§1.4). **État lu à `52339cf8` (v16, historique)** :
`sd-T2c` et `sd-T3a` en finitions, `ap-T0` en construction, `uc08-E2`, `uc08-ACC-1a` en finitions, `uc08-T8b` et
`uc08-RO-1` lancées ; `cf-CF0` et `cf-E1b` intégrées. **v18** : P-8 non refaite ; seule la branche d'intégration est
relue, à `128724b4` : T12b et `ap-T17` y sont fusionnées, T3a-f non ; le registre ne les y marque pas intégrées [V, §1.3
decies ; v18.1 : la v18 écrivait « n'y nomme encore ni T12b, ni T3a-f, ni T17 », faux dès `128724b4` (l. 88, 205, 552),
relevé par la relecture de la v18]. **v18.1** : P-8 refaite après `git fetch --all --prune` le 2026-10-23 (§1.3
undecies) : code non intégré sur AP, CF et SD (T1c) seulement ; aucune branche ne touche `documents/**`,
`renderer/features/documents/**`, `sync-server/**` ni `hosting/**`.
Les lignes ouvertes avant la reprise (CH-40 « accepté », CH-49, CH-79 à CH-87, `TECH.integrite-audit`, M, O) ne bloquent
pas. Les documents de la coordination (`CONTRACTS.md`, `STATUS.md`, guide, registre) ne comptent pas dans la disjonction
(§2.12). Chaque tranche est lancée après son moment A.

**Fiches voisines** [V : registre à `28479a52`, l. 539-559, pour les états et l'ordre ; fiches sur les branches des
sessions de domaine, lues le 2026-10-20 (`git show <branche>:<fiche>`) : `assistants-projet-admin` v11 (`58d17949`,
« approuvée (r3) » selon son commit), `connecteurs-familles` v13 (`4cd5738a`, finition 2 refusée au tour 3 selon son
en-tête), `uc08-visibilite` v17 (`8adfbe26`, « brouillon à relire ») ; état dans la tête : v8, v12, v16 approuvées] :

| Tranche voisine | État (v17, `28479a52`) | Fichiers | Fichier commun avec T12b, T3a-f, T1c | Ordre imposé |
|---|---|---|---|---|
| `cf-CF0` | **intégrée** (`5b6cd1a6`, `c48c2955`) | — | aucun désormais (l'entrée de `migrations-frozen.test.ts` est dans la tête) | aucun |
| `cf-E1b` | **intégrée** (`43d0b2ad`, `c48c2955`) | `src/backend/modules/connectors/access.ts`, `connectors/index.ts`, `connectors-acces-realignement.test.ts`, `connectors-equipe-constat.test.ts` | aucun ; couplage d'essais avec T1c (réalignement) | registre : « la seconde intégrée rejoue les essais de réalignement de l'autre » : T1c rejoue `connectors-acces-realignement.test.ts` |
| `ap-T0` | **intégrée** (`2f9d3406`) | `src/core/contracts/api/providers.ts`, `src/core/providers/**`, `src/backend/modules/providers/**`, `src/core/access/catalog.ts` (trois lignes du bloc providers), une entrée de `migrations-frozen.test.ts`, `access-precisions-m.test.ts`, essais | aucun désormais | aucun (la v16 mettait T1c après `ap-T0` : condition remplie) |
| `ap-T17` | **intégrée** (`bdf95890` ; registre à `976bcdce`, l. 574 et 590-591 ; v17 : en file, l. 552 à `28479a52`) | `src/core/access/catalog.ts` (libellé du groupe), `tests/unit/access.test.ts` (essai du libellé) | `catalog.ts`, `access.test.ts` (T1c) | condition remplie : T1c est la suivante (O-20) |
| `uc08` RJ | en file, **après T1c** (registre à `976bcdce`, l. 574) | `src/core/access/catalog.ts` (une ligne du bloc des réunions), essai | `catalog.ts` (T1c) | registre l. 574 : `sd-T1c` → `uc08-RJ` (fait foi) |
| `uc08` T8b, RO-1 | **intégrées** (`f0876a86`, `785839a7`) | T8b : `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts` ; RO-1 : `src/core/access/partial-write.ts`, `tests/unit/acces-lecture-seule-regle.test.ts` | aucun (son essai de cohérence exclut les règles `always`, dont les quatre de T1c) | aucun |
| `uc08` E2, ACC-1a | **intégrées** (`c674e4a3`, `ac9058c7`) | `src/backend/modules/core/{handlers,proposals}.ts`, `src/core/access/designation.ts`, essais | aucun | aucun désormais |
| `uc08` FRR | **intégrée** (`45794a5`, v18.1) | `src/backend/modules/access/service.ts`, `access/citations.ts` (nouveau), essais | aucun | aucun ; ouvre la file d'`access/service.ts` (l. 576) |
| `uc08` ACC-1b | **retirée** (reportée par UC08-SIMPLIFIER, C-21 ; registre à `976bcdce`, l. 574 ; v18.1) | — | aucun | aucun |
| `cf` CF1a (session CF, seule tranche déclarée prête de sa fiche à la tête de sa branche `4cd5738a`) | non lancée | `src/core/connectors/**`, `src/backend/modules/connectors/{remote,usable,service}.ts`, `sources/**`, écrans et essais `connectors*` | aucun | aucun |
| `uc08` REGEN (fiche `uc08-visibilite`, tour 3, branche UC08 ; v18.1) | « prête dès l'attribution C-3 » ; cession demandée (§3.5, demande 13) | `src/backend/modules/documents/service.ts` (`generate`, une fonction privée nouvelle), `tests/integration/acces-generation-lecture.test.ts` | `documents/service.ts` (`sd-FUITE-PC`) | ordre proposé : `uc08-REGEN` → `sd-FUITE-PC` |
| `uc08` FIP-a, FIP-b (v18.1) | à leur moment A | `documents/{index,managed}.ts` (FIP-a), `sync-server/authority.ts` (FIP-b) | `documents/index.ts` (`sd-FUITE-PC`) ; `authority.ts` (`sd-SRV-VERIF`, `sd-JETON-PC`) | rang fixé au moment A de chacune (registre l. 582) |
| PIL-CR-1 (fiche PIL v1, branche PIL ; v18.1) | fiche à relire | `documents/**` (génération du compte rendu ; C-3 demandée à SD), `core/documents/**` | `documents/service.ts` | à son moment A, « après REGEN d'UC08 sur `generate` si elle passe avant » (fiche PIL) |

**Intégrées depuis la v16, de cette fiche** : **T2c** (`dd69c3ab`) et **T3a** (`7129ee55`). Leur conception est celle de
la v13, complétée par la v17 avec le texte de leurs constructeurs (§3.1) ; les défauts mineurs de leurs dernières
relectures forment **T3a-f**.

**Livrées par la session SD depuis la v17.1** (v18, §3.5) : **T12b** (`bffbfa6`, fusionnée dans la branche
d'intégration par `128724b4`) et **T3a-f** (`3fc1dfe`, `c76c0dd`, en attente d'intégration). **v18.1** : toutes deux
**intégrées** (`128724b4`, `fdb6bc69`).

**Ordre de la session à la reprise** (v18.1 ; plan de reprise, l. 67-68 ; consigne de la session) :

| Ordre | Travail | Fichiers | Décision ouverte ? | Intégrable seule | Essais qui peuvent échouer |
|---|---|---|---|---|---|
| 1 | **T1c** (K), en construction ; **livraison** après sa relecture hostile **et** la marque « intégré » de `sd-T3a-f` au registre (O-20 ; §3.5, demande 12) | ceux de la rangée de la v18 ci-dessous | aucune | oui (rangée de la v18) | ceux de la rangée de la v18 |
| 2 | **Chiffrage** (étape 3 du plan de reprise) : conception sommaire et estimation [H] de `sd-SRV-VERIF`, `sd-ECRIT-COPIE`, `sd-PC-COLLEGUE`, `sd-JETON-PC`, `sd-HEBERGE`, `sd-CERT`, `sd-DOC-ECRAN` et de la première version allégée des documents en équipe (REV-EQ-5 (c)) ; rendu à la coordination ; validé par le propriétaire avant toute construction de `sd-SRV-VERIF` et `sd-ECRIT-COPIE` (plan, (e) 4) | cette fiche | aucune (décisions prises ; le chiffrage n'en prend aucune) | — (documentaire) | — |
| 3 | **`sd-FUITE-PC`** (FORMATS, zone SD), après son moment A et son tour sur `documents/service.ts` | `src/backend/modules/documents/{service,index,migrations}.ts`, `src/core/contracts/api/documents.ts`, `src/renderer/features/documents/{DocumentView,DocumentsTab}.tsx`, `tests/integration/documents-pc-partage.test.ts` (nouveau) ; entrée de `migrations-frozen.test.ts` | aucune (REV-DO-3 (d)) ; la règle « origine inconnue » est une proposition (§4.3 point 30) | oui : un contrat additif, une migration, aucun fichier d'une autre tranche prise | (1), (3), (5) rouges à la tête ; (2), (4), (6) à (10) rougissent sous les mutations écrites |
| 4 | **`sd-SRV-VERIF`** (K), après la validation de son chiffrage | à chiffrer (`sync-server/authority.ts` au moins) | aucune (REV-DR-7, REV-DR-8) ; chiffrage à valider | à chiffrer | à chiffrer ; au minimum le constat de la revue : une écriture envoyée avec le jeton de Carla sur une décision qu'elle ne voit pas est refusée (acceptée à la tête [V de la coordination]) |

**Prête à la v18** (historique) : **T1c** seule. Les rangées 1 et 2 du tableau sont celles de la v17, gardées pour
l'historique et marquées « livrée » :

| Ordre | Tranche | Fichiers | Décision ouverte ? | Intégrable seule | Essais qui peuvent échouer |
|---|---|---|---|---|---|
| 1 (v17) | **T12b**, **livrée** (v18 : `bffbfa6`, fusionnée par `128724b4`) (session SD, documentaire ; v17.1 : la rangée de `POINTS_A_VALIDER_LICENCE.md`, hors zone SD, attend son moment A, §3.5 point 8) | `docs/conception/COEDITION_SERVEUR_FOURNI.md` (nouveau), `docs/juridique/POINTS_A_VALIDER_LICENCE.md` (une rangée) | aucune (Q-SD-17 prise) ; l'avis juridique n'est pas une condition de T12b : elle le prépare ; les cas (ii) et (iv) ne sont pas des conditions : T12b les établit ou les écarte, serveur par serveur | oui : deux documents, aucun code, aucun contrat | bloc de vérifications exécuté par la v16 sur six témoins : (1a) rougit sur chaque `[V]` sans source, même sur une ligne qui en porte un autre sourcé, et sur un §0 absent ; (1b) sur un `src-N` non défini ; (3) sur une section manquante ou un titre non numéroté ; (5) sur une rangée n° 18 absente ou sans renvoi aux rangées n° 10 et n° 12 ; (6) sur un verdict de serveur absent ou illisible, un verdict autre que `oui` sans « cas (ii) », l'absence de F2a, du cas (iv), d'un sens de flux ou de WSL 2 ; **v17, sur sept variantes d'un témoin conforme** : (3b) sur un §0 placé en dernier, des numéros non croissants, « ## Sources » qui n'est pas en dernier ; (6c) sur une ligne « Limites gratuites » absente, illisible, ou qui restreint le choix sans « cas (ii) » ; le bloc de la v16 ne rendait rien sur ces variantes ; **v17.1** : (3) sur un `## 11.`, un `## Sources` en double, un titre souligné ou indenté, sans fausse erreur en CRLF ; (6) et (6c) sur une ligne en double, citée dans une phrase, un verdict inventé, un « cas (ii) » nié, un effet `ne restreignent pas le choix` qui cite une limite ; (1a bis), (1b) et (5) sur une marque `[V ]` ou `[v, …]`, un `src-N` défini deux fois ou caché dans `[V, src-1, src-N]`, une rangée 18 sans F2b ou en double (essais au §3.1, T12b) ; (2), (4), (5 bis), (6 bis), (6 ter) en relecture ; la relecture adverse peut refuser |
| 2 (v17) | **T3a-f**, **livrée** (v18 : `3fc1dfe`, `c76c0dd`, en attente d'intégration) (K, FORMATS ; zone SD) ; en série avec T1c sur `sync/service.ts`, dans l'ordre de lancement | `src/backend/modules/sync/service.ts` (ligne du bilan), `tests/integration/sync-depot-ecrivain-limite.test.ts`, `tests/integration/documents-one-gros.test.ts` | aucune (option (a) [P] de la fiche, sans décision du propriétaire ; phrase du guide 08 sortie de la tranche et demandée à la coordination) | oui : aucun contrat, aucune migration ; le bilan reste vrai dans tous les cas (essais (11), (13)) ; les gardes de course n'ajoutent que des essais | (13) rouge à la tête ; (c1), (c2) rouges si `noFollow` est retiré de `documents/service.ts:1829` ou `:2017` ; (b), (d) contrôlés par `grep` |
| 1 (v18) | **T1c** (K), **en série après `ap-T17`** (`catalog.ts`, `access.test.ts` ; registre l. 552 ; v18 : fusionnée par `bdf9589`) et, sur `sync/service.ts`, après T3a-f (livrée) ; `sd-T3a` et `ap-T0` sont intégrées | `src/backend/modules/sync/{realign,station,index,recovery,recovery-fields,service}.ts`, `src/core/contracts/api/sync.ts`, `src/core/access/catalog.ts`, `tests/unit/access.test.ts`, `src/renderer/features/sync/{RecoveryFolder,SyncPage}.tsx`, essais nouveaux (`tests/integration/sync-dossier-recuperation*.test.ts`, `tests/integration/recovery-fields-inventory.test.ts`, `tests/unit/recovery-fields-ecrans.test.ts`) ; à l'intégration, entrée de sa migration dans `tests/unit/migrations-frozen.test.ts` | aucune (D-SD-9 A prise ; O-4 (d) d'`assistants` tenue par la liste des champs saisis) | oui : elle remplace un retrait que la tête fait déjà ; aucun contrat non construit (`sync_ops.changes` existe) ; elle ne rejoue aucune écriture renvoyable ; ses méthodes sont `always` | (1), (13), (14), (15), (16b) dont (iv), (16d), (16e), (16f), (16g), (16h), (16i), (18b) rouges à la tête ou sans la pièce prévue ; (11), (16c), (17), (18), (19), (20), (21) rougissent si la déclaration propre au poste, la liste blanche, la clé unique, le compte, le nom de colonne, le classement ou le regroupement manquent |

Ordres imposés (v17) : **T1c** après l'intégration d'`ap-T17` (`catalog.ts` et `access.test.ts` ; registre l. 552 :
« `ap-T17` → `sd-T1c` → `uc08-RJ` → `uc08-ACC-1b` → … » ; règle l. 545) ; `sd-T3a` et `ap-T0`, que la v16 attendait, sont
intégrées (`7129ee55`, `2f9d3406`) ; T1c, intégrée après `cf-E1b`, rejoue ses essais de réalignement (registre l. 497) ;
à son intégration, l'entrée de sa migration suit celle d'`ap-T0` dans `migrations-frozen.test.ts` (coordination).
**T3a-f** et **T1c** partagent `sync/service.ts` : un chantier à la fois ; v18 : T3a-f est construite et livrée, T1c
vient après elle et part d'une tête qui la contient. **T12b** est livrée (v18). **v18** : `ap-T17` est fusionnée dans la
branche d'intégration (`bdf9589`) [V, §1.3 decies] ; la coordination met la ligne 552 du registre à jour. **v18.1** :
fait : `ap-T17` « intégrée `bdf95890` » (registre à `976bcdce`, l. 574, la ligne 552 de `28479a52` étant devenue la
ligne 574) ; T3a-f intégrée (`fdb6bc69`), marque du registre à écrire (demande 12).

**Pourquoi T3a-f était déclarée prête** (v17, historique ; livrée depuis) [P] : (1) aucune décision ouverte (option
(a) choisie et justifiée par la fiche ; la phrase du guide, seul point qui touche un fichier hors zone, est sortie de
la tranche) ; (2) fichiers dans la zone SD,
hors de la table d'ordre de passage, et touchés par aucune autre tranche prise ni par aucune branche lue (§1.4) ; seul
`sync/service.ts` est partagé avec T1c, prête en série ; (3) intégrable seule : ni contrat, ni migration, ni écran ;
(4) essais capables d'échouer : (13) rouge à la tête, (c1) et (c2) rouges sous leurs mutations.

Vérifications de disjonction [V, v17 : lecture des listes, registre à `28479a52` et `157fb758`, `git diff --name-only`
des branches des sessions de domaine ; les arbres des autres sessions ne sont pas observables d'ici, §1.4] : T12b ne
touche que deux documents, qu'aucune branche lue ne modifie ; T3a-f ne touche que `sync/service.ts` et deux essais de la
zone SD ; T1c ne touche ni `sync/contents.ts`, ni `access/service.ts`, ni `authority.ts`, ni `sync/copies.ts`, ni
`partial-write.ts`, ni un fichier de `documents/**` ; ses fichiers communs sont `sync/service.ts` (T3a-f), `catalog.ts` et
`access.test.ts` (`ap-T17`, puis `uc08-RJ`, `uc08-ACC-1b` derrière elle), `recovery-fields.ts` (premier de sa file, l. 556)
et, à l'intégration, `migrations-frozen.test.ts` ; T12b n'a aucun fichier commun avec T3a-f ni avec T1c. **v18.1** [V,
`git diff --name-only` des branches, `git worktree list`] : `sd-FUITE-PC` ne partage `documents/service.ts` qu'avec
`uc08-REGEN` (fonctions disjointes : `generate` et une fonction nouvelle, contre `pathToOpen`, `syncOne`,
`oneExternalSnapshot`, `syncPreparedOne`), et `documents/index.ts` qu'avec `uc08-FIP-a` (rang au moment A) ; aucun
fichier commun avec T1c (`sync/**`, `catalog.ts`, `access.test.ts`).

**Non prêtes, avec la raison** :

| Tranche | Raison |
|---|---|
| T1d | attend T1c (`realign.ts`, `recovery.ts`) |
| T0 | partage `sync/service.ts`, `sync/index.ts` et `recovery-fields.ts` avec T1c ; `types.ts` après T1d |
| T0k, T0p | attendent T0 |
| T0r | attend T0, T1c (`authority.ts` : T3a intégrée) |
| T0n | attend T0, T0k, T0p, T0r |
| T0j | attend T0n, T0p, T1d (D-SD-16 A prise) |
| T0m | attend T0r, T0n ; T0m-p aussi T0p et T1d (D-SD-16 A prise) |
| T6r | attend T0n, T0m (fichier d'essai commun) |
| T2 | attend T1d (T2c intégrée) |
| T3+T3v, T3b, T3c, T3d, T3e, T9, T11, T5, T7, T8, T10 | attendent des tranches non construites ; T3d touche aussi `hosting/**` (O, suspendu : ordre au moment A) ; T3a, que T11 attendait, est intégrée |
| T4, T4p | attendent T3+T3v, T0n, T0p, T11 (D-SD-15 B prise) |
| T13 | **avis juridique** sur le lien entre le connecteur et un serveur AGPL (condition humaine) ; T11, T3+T3v, CF-S (non construites) ; CF0 intégrée (`c48c2955`) ; moment A de `src/main/**` ; tours de `catalog.ts` et de `docs/guide/**` (v18.1 : T12b n'est plus une condition) |
| T13s-O, T13s-C | **retirées** (v18.1 ; Q-SD-22, REV-EQ-1 ; §3.1) |
| T13m | vérification Microsoft à la source (environnement, §4.3 point 4) ; T13 ; CF5 de la fiche `connecteurs` |
| Tranches à chiffrer (`sd-SRV-VERIF`, `sd-ECRIT-COPIE`, `sd-PC-COLLEGUE`, `sd-JETON-PC`, `sd-HEBERGE`, `sd-CERT`, `sd-DOC-ECRAN` ; v18.1) | chiffrage (ordre 2) ; pour `sd-SRV-VERIF` et `sd-ECRIT-COPIE`, validation du propriétaire ; `sd-ECRIT-COPIE` attend aussi `sd-SRV-VERIF`, T1c et T0r ; `sd-HEBERGE` et `sd-CERT`, l'attribution de `hosting/**` (zone O suspendue, §3.5 demande 19) ; `sd-DOC-ECRAN`, `sd-FUITE-PC` (même écran) |

Points techniques ou de coordination, non bloquants pour T1c (§4.3 ; v18 : aussi les points 28 et 29 ; v18.1 : points 30
à 33, et points 18, 19, 21 et 28 clos) : moments A
(responsables de
`core/links.ts`, `core/proposals.ts`, `PromoteWizard.tsx`, ordre de `meetings/**` et de `backup/**`) ; sortie de la
retenue d'une écriture dont le dépôt est refusé (point 11) ; le responsable de la partie « objets » de `migrate` (xvii-m) ;
demandes à la coordination du §3.5 (inscription de T3a-f, phrase du guide 08, `LECTEUR_ONE.md`, `setArchived` ; v17.1 :
moment A de T12b et attribution de la rangée n° 18 du tableau juridique, réserve sur la ligne 95 de la note T12).

### 3.4 Lignes proposées au registre

- `realign-magasin-sauvegardes` : intégré ; sa mesure provisoire est remplacée par T1c (ajouter la référence) ;
- `UC42.dossier-recuperation` (K, T1c, T1d, T0r, T3c, T2 : dossier de récupération, D-SD-9 A ; sortes `contents`,
  `operation`, `refused-value`, `station-row`, `working-copy`, `document` ; liste des champs saisis
  `sync/recovery-fields.ts`, complétée par chaque tranche qui ajoute une méthode captée, avec la règle des clés
  réellement écrites ; écritures locales ; écritures renvoyables jamais rejouées au réalignement ; méthodes `always`) ;
- `UC42.heure-operation` (COORD, T0 : heure d'opération, `operation_id`, contrat `capturing()`, contrat `designate`) ;
- `UC42.capture-equipe` (K, T0k : implémentation de `journals`) ; `UC42.port-retour` (COORD pour le contrat, K, T0p :
  `onOwnReturn`, `appliedOnReturn`, `onApplied`) ;
- `UC42.ecritures-refusees` (K pour le mécanisme, COORD pour le contrat, responsable du noyau pour `core/items.ts`,
  T0r) ; `UC42.ecritures-refusees-noyau` (R ou COORD, K pour `pointParams` dans `authority.ts`, T0n : appelants du noyau, finance,
  ligne `projects`, A5, inventaire des 48 relevés) ; `UC42.lignes-figees-noyau` (COORD, K pour l'appel au retour, T0j :
  décision de jalon, clôture, référence de base, D-SD-16 A) ; `UC42.ecritures-refusees-reunions` (K ou C, T0m :
  appelants, A2, A3 ; T0m-p : publication d'un compte rendu, D-SD-16 A) ;
- `UC42.formes-ecriture` (K, COORD, T6b : `writeForms`, CA-14) : **intégré** (`d7bd07e2`), ligne à inscrire avec sa
  référence ;
- `UC42.roles-projet-convergents` (R ou COORD, T6r) ;
- `UC42.documents-sans-borne` (FORMATS, T2b **intégrée** `27160be4` ; T2c, D-SD-14 A, **intégrée** `dd69c3ab` ; T3a-f,
  intégrée `fdb6bc69`, pour ses gardes de course par lien, sur sa ligne `UC42.depot-bilan-finitions`) ;
- `UC42.copie-travail-poste` (FORMATS pour le module, K pour `stationFiles`, T2) ;
- `UC42.depot-ecrivain-limite` (K, T3a, **intégrée** `7129ee55` : dépôt ouvert à toute permission d'écriture qui peut
  atteindre le projet, règle non évaluée ; refus de dépôt jamais lu comme un jeton refusé ; retenue de l'opération
  gardée ; lecture inchangée) ; **v18.1** (mineur 1 (h) de la relecture de la v18) : T3a-f a sa propre ligne au
  registre, `UC42.depot-bilan-finitions` (l. 323 à `976bcdce`), à passer « intégré » `fdb6bc69` (demande 12) ;
  `UC42.envoi-titulaire` (K, T1s proposée au §4.3 point 29, si la coordination en fait une tranche) ;
- `UC42.reaffirmation-retour` (FORMATS, T3 : ports `onOwnReturn` des documents, opérations désignées du module) ;
- `UC42.documents-equipe` (FORMATS, T3 à T5, partie module, ports compris) ;
- `UC42.documents-transport` (K, T3 à T5, partie canal et point, portée `grant`, lecteurs exhaustifs) ;
- `UC42.gros-fichiers` (K, FORMATS, T3d : reprise et alerte de place) ; `UC42.etat-servi-allege` (K, COORD pour
  `backup/**`, T3e : état servi sans les octets des fichiers, au-delà de 1 Gio) ;
- `UC42.validation-equipe` (K pour la détection et le port, FORMATS pour le calcul, T3v) ;
- `UC42.presence-direct` (K, FORMATS, T11) ; `UC42.coedition-evaluation` (COORD, T12, **intégrée** `f0a70fff` ; T12b :
  ligne `UC26.evaluation-serveur-fourni`, l. 322, « intégré `128724b4` » ; v18.1 : sans objet pour la construction,
  demande 15) ; `UC42.coedition-connecteur` (famille connecteurs, session CF, pour les adaptateurs, K pour l'hôte au
  point, FORMATS pour la version, T13 réécrite : écran des solutions, champs et aides ; condition : avis juridique sur le
  lien entre le connecteur et un serveur AGPL) ; `UC42.coedition-serveur-fourni` : **retirée** (T13s, v18.1 : ne pas
  inscrire) ; `UC42.coedition-microsoft` (famille connecteurs, T13m ; après vérification à la source) ;
- `UC42.modeles-prives` (K, FORMATS, T4p : magasins `local` et `own-account`) ;
- `UC42.replication-packs` (G, T7) ; `UC42.replication-imports` (DATA, T8) ; ERGO (U, T9) ;
- **v18.1** : `UC26.documents-pc-partage` (FORMATS, zone SD, `sd-FUITE-PC` : lecture seule sans droit, jamais au nom
  d'un autre, REV-DO-3 (d) ; « prévu » à son moment A) ; à inscrire « prévu » après la validation du chiffrage :
  `UC42.serveur-verifie-tout` (K, `sd-SRV-VERIF`), `UC42.ecriture-depuis-copie` (K, FORMATS, `sd-ECRIT-COPIE`),
  `UC42.pc-collegue` (K, `sd-PC-COLLEGUE`), `UC42.jeton-par-pc` (K, `sd-JETON-PC`), `UC42.hebergements-choix` et
  `UC42.certificat-logiciel` (responsable selon l'attribution de `hosting/**`, demande 19 ; `sd-HEBERGE`, `sd-CERT`),
  `UC26.ecran-documents-droits` (FORMATS, `sd-DOC-ECRAN`).

La détection des écritures concurrentes reste dans `sync-finance-portefeuille` (CA-6). R-ECR v7 n'a pas de ligne
propre : c'est un contrat écrit par COORD (§9), appliqué par chaque module ; son mécanisme commun est T0r.

### 3.5 Livraisons à intégrer

La session SD construit ses tranches sur sa branche ; la coordination les intègre sur `claude/cool-curie-c6snmd` et
tient `docs/CONTRACTS.md`, `docs/STATUS.md` et le registre. Chaque tranche livrée ajoute ici une rangée. **Aucune
livraison à la v17** : la session n'a encore construit aucune tranche. **v17.1** : toujours aucune livraison ; la note de
T12b est construite sur une branche de la session (`fd52531`) et sa relecture adverse l'a refusée au premier tour (un
défaut majeur sur le verdict d'ONLYOFFICE) [V du relecteur de T12b] : elle n'est pas livrée.
**Après la v17.1 (2026-10-20)** : T12b reprise deux fois (v2 `b3a33b6`, v3 `4ca7f52`), puis **approuvée** par la
troisième relecture adverse (aucun défaut bloquant ni majeur ; ses mineurs 1 et 2 corrigés au commit de livraison) :
verdicts des deux serveurs `non établi`, cas (ii) ouvert pour les deux (§4.4). Mineur 3 de cette relecture (contrôles
(6d), (6e) et définition de ce qui établit `sous condition`) : pour la v18 de la fiche.
**v18 (2026-10-20)** : le mineur 3 est fait (bloc de T12b, règle (6 quater), §3.1 ; section 18). **Livraison de T12b
inchangée** (rangée ci-dessous ; le « commit de livraison qui suit » est `bffbfa6` [V, `git log`]) ; fait relu [V,
§1.3 decies] : la coordination l'a fusionnée dans la branche d'intégration par `128724b4` (avec `8f8052c`), sans écrire
encore le registre ni `STATUS.md`. Le cas (ii) ouvert par T12b a été posé et répondu (Q-SD-18, Q-SD-19, §4.2 ter).
**T3a-f est livrée** : rangée ajoutée ; elle n'est pas dans la branche d'intégration et s'y fusionne sans conflit [V,
`git merge-tree --write-tree`].
**v18.1 (2026-10-23)** : **T3a-f est intégrée** par `fdb6bc69` [V, `git merge-base --is-ancestor c76c0dd
origin/claude/cool-curie-c6snmd` : vrai] ; le registre la dit encore « prévu » (l. 323) : demande 12. Aucune livraison
nouvelle (T1c en construction). Les demandes 1 à 11 sont relues contre le registre à `976bcdce` (réponses de la
coordination, l. 667-674) : statut écrit à chacune ; demandes nouvelles 12 à 19. **Réserve** (mineur 1 (i) de la
relecture de la v18) : le « aucun chevauchement » de `lint:overlaps` cité aux rangées de T12b et de T3a-f ne vaut pas
pour les lignes `UC26.evaluation-serveur-fourni` et `UC42.depot-bilan-finitions`, que le contrôle ne lit pas (registre
l. 325-330).

| Tranche | Commit | Fichiers | Ligne proposée pour le journal des contrats | Ligne proposée pour `STATUS.md` | Commandes et résultats |
|---|---|---|---|---|---|
| T12b (SD, documentaire) | `5d79c39`, `b3a33b6`, `4ca7f52` et le commit de livraison qui suit sur `claude/chantier-sd-documents` | `docs/conception/COEDITION_SERVEUR_FOURNI.md` (nouveau) ; `docs/juridique/POINTS_A_VALIDER_LICENCE.md` (rangée n° 18 ; fichier sans responsable au registre, demande 8) | aucune (aucun contrat touché) | « T12b (UC-26) : évaluation du serveur de coédition fourni ; verdicts point courant ONLYOFFICE et Collabora `non établi` (cas (ii)) ; aucune construction de T13s avant la réponse du propriétaire et l'avis juridique » | bloc de vérifications de T12b (fiche v17.1, extrait par script) : sortie vide, code 0 ; `npm run lint:overlaps` : aucun chevauchement ; 27 `fichier:ligne` relus ; trois relectures adverses (refusée, refusée, approuvée) |
| T3a-f (SD ; K pour `sync/service.ts`, FORMATS pour l'essai des documents ; UC-42, UC-26) | `3fc1dfe`, `c76c0dd` sur `claude/chantier-sd-documents` (absents de la branche d'intégration à `128724b4` ; fusion sans conflit) | `src/backend/modules/sync/service.ts` (ligne du bilan et son commentaire, `:3036-3073`) ; `tests/integration/sync-depot-ecrivain-limite.test.ts` (option `second` de `chain()`, titre de (12), essais (13) et (14)) ; `tests/integration/documents-one-gros.test.ts` (en-tête, gardes de course par lien (c1), (c2)) | aucune (texte du bilan seulement ; ni contrat, ni migration, ni écran) | « T3a-f intégrée (`<hash>`) : bilan des dépôts refusés exact sur un poste à plusieurs comptes ; gardes de course par lien (c1), (c2) des gros `.one`. » (texte du rapport du constructeur) | essais ciblés (`sync-depot-ecrivain-limite`, `documents-one-gros`) : 2 fichiers, **40/40 verts** à `c76c0dd` (39/39 à `3fc1dfe`) ; `npm run typecheck` : 0 ; `npm run lint:boundaries` : « conformes » (aux deux commits) ; `npm run lint:overlaps` : « aucun chevauchement trouvé » (à `3fc1dfe`) ; **suite complète** (à `3fc1dfe`, `TMPDIR=/dev/shm/t3af npx vitest run --maxWorkers=3`) : 5524 essais, **5370 verts**, **10 rouges d'environnement connus** (lecteur OneNote facultatif absent, chemins sous `/dev`), 5 échecs attendus, 139 ignorés ; les 6 fichiers rouges rejoués sans la modification rendent les mêmes 10 rouges ; mutations : (13) rouge à la tête et si le compte de l'écriture trouvée est nommé, (11) rouge si la première forme est toujours rendue, (c1) et (c2) rouges sans `noFollow` (`documents/service.ts:1829`, `:2017`), (14) rouge sans le prédicat `carries` ; contrôles de texte : 5 `it.skipIf(process.platform === 'win32')`, en-tête « cinq », « droit rendu » absent ; **relecture hostile approuvée**, 2 mineurs corrigés par `c76c0dd` (essai (14) ; borne `LIMIT 2000` dite dans le commentaire) ; suite complète et `lint:overlaps` non relancés à `c76c0dd` (un commentaire et un essai du même fichier) [V du constructeur et du relecteur] |

**Demandes à la coordination** (fichiers qui ne sont pas à la session SD ; rien n'y est modifié par la v17, la v18 ni la
v18.1 ; points 10 et 11 nouveaux en v18 ; 12 à 19 nouveaux en v18.1 ; statut de chacune à `976bcdce`) :
1. **`docs/formats/LECTEUR_ONE.md`, l. 11** (note du constructeur de T2c, notes du 2026-10-20, l. 129) : texte actuel [V] :
   « … la même capture par descripteur, limitée à 16 Mio » ; ajout proposé, mot pour mot : « Au-delà de 16 Mio (taille
   relevée sans suivre les liens), le fichier est conservé sans lecteur, sans texte extrait, avec la mention « texte non
   extrait : fichier trop gros pour le lecteur » (D-SD-14 A, 19 octobre 2026). » Document de format, à aligner comme
   `STATUS.md:73` l'a été à l'intégration de T2c. **Statut (v18.1)** : faite (`docs/formats/LECTEUR_ONE.md:11` porte
   la phrase ; registre l. 667-668).
2. **Registre, entrée `sd-T2c` élargie** (CTRL-5 ; mineur de la relecture de T2c, notes l. 134) : `src/core/formats/pieces.ts`
   (FORMATS), `docs/formats/MATRICE.md`, `docs/guide/08-documents-modeles.md`. Fait [V] : à `28479a52`, l. 513-516, l'entrée
   les nomme déjà (« finitions (2026-10-19) : en plus … ») ; la relecture citait l. 500-502, un état antérieur. Demande :
   confirmer que cette mention vaut inscription de l'élargissement (sinon l'écrire), et dire si `pieces.ts`, attribué à
   FORMATS ailleurs au registre (l. 698), demande une mention de plus. **Statut (v18.1)** : répondue (registre l. 669-674 :
   la mention de l'entrée `sd-T2c` vaut inscription ; `pieces.ts` et `MATRICE.md` restent à FORMATS ; le guide 08 suit la
   file de `docs/guide/**`).
3. **Point ouvert de `setArchived`** (mineur de la relecture de T2c, notes l. 135) : `documents/service.ts:2256-2261` dit
   « point ouvert » : une copie `.one` n'est jamais relue à l'archivage (`:2266`) ; au-delà de 16 Mio, `syncOne` pourrait la
   relever sans lecteur, l'archivage ne le fait pas ; une modification OneNote non relevée reste sur le disque, hors des
   versions. Le rapport des finitions de T2c ne le reprenait plus. Demande : le garder dans la liste des points ouverts de
   la coordination ; la fiche l'inscrit au §4.3 (point 24). **Statut (v18.1)** : faite (`docs/STATUS.md:97`).
4. **Doublon de la rangée n° 17** de `docs/juridique/POINTS_A_VALIDER_LICENCE.md` (lignes 59 et 60 du fichier), déjà
   signalé (§4.3 point 17) : à corriger par la coordination ; T12b n'y touche pas. **Statut (v18.1)** : faite (rangée
   « Fichiers d'essai tiers » renumérotée n° 19, `POINTS_A_VALIDER_LICENCE.md:61`).
5. **Phrase du guide 08** (`docs/guide/08-documents-modeles.md:82-83` ; mineur (b) de la relecture de T2c, notes l. 136) :
   texte actuel [V] : « (copie OneNote refusée par le lecteur ou illisible, copie trop volumineuse) » ; selon le relecteur,
   après T2c ce refus ne vient plus que d'une copie OneNote qui grossit pendant le relevé (`CONFLICT`) [V du relecteur] ;
   texte proposé [P] : « (copie OneNote refusée par le lecteur ou illisible, copie OneNote qui a grossi pendant le
   relevé) ». `docs/guide/**` n'est pas dans la zone SD et sa file est celle d'UC08 (registre l. 559) : la coordination
   l'écrit, ou donne un tour à la session SD. **Statut (v18.1)** : faite (`docs/guide/08-documents-modeles.md:82-83` porte
   le texte proposé).
6. **Moment A de T3a-f** : inscrire la tranche au registre (fichiers `src/backend/modules/sync/service.ts`,
   `tests/integration/sync-depot-ecrivain-limite.test.ts`, `tests/integration/documents-one-gros.test.ts` ; session SD) ;
   aucun de ces fichiers n'est dans la table d'ordre de passage. **v18** : non fait avant la livraison ; repris au
   point 10. **Statut (v18.1)** : faite (ligne `UC42.depot-bilan-finitions`, « prévu », l. 323) ; marque « intégré » :
   demande 12.
7. **Table d'ordre de passage, `catalog.ts`** : T3, T3d, T11, T4 et T4p de cette fiche y touchent plus tard (§3.2) ; à
   inscrire à leur moment A. `recovery-fields.ts` : T0, T0n, T0j, T0m, T3, T4, T4p, T7, T8 de cette fiche y ajoutent leurs
   champs après T1c (§3.2) ; la file du registre (l. 556) ne nomme aujourd'hui que `sd-T1c`, `ap-T15`, `ap-T14`.
   **Statut (v18.1)** : faite (registre à `976bcdce`, l. 574 et 578 : inscription au moment A de chaque tranche).
8. **Moment A de T12b** (v17.1, mineur 5 de la relecture de la v17) : T12b est construite par la session SD (registre
   l. 88 à `157fb758` : « T12b puis T1c ») ; sa note `docs/conception/COEDITION_SERVEUR_FOURNI.md` est dans la zone SD
   (« notes `docs/conception/COEDITION_*.md` »), mais **`docs/juridique/POINTS_A_VALIDER_LICENCE.md` n'est attribué à
   personne** au registre (`grep -n "docs/juridique"` du registre à `157fb758` et à `28479a52` : rien) [V]. Demande :
   inscrire T12b au registre avec ses deux fichiers et **attribuer à la session SD, pour cette seule rangée n° 18**, le
   fichier `POINTS_A_VALIDER_LICENCE.md` (le doublon de la rangée n° 17, point 4, reste à la coordination) ; ou dire que
   la coordination écrit elle-même la rangée n° 18, la session SD lui en remettant le texte. **Statut (v18.1)** : faite
   (registre l. 88, 322, 592-595 : rangée n° 18 à SD, cette seule rangée).
9. **Note T12, l. 95** (`docs/conception/COEDITION_LICENCES.md:95`, note intégrée, hors zone SD ; fait de la relecture de
   T12b, relu par la v17.1, §1.3 nonies) : la note dit « Depuis la v10.0 le service n'envoie de requêtes qu'à un hôte WOPI
   explicitement autorisé […] contourner (`wopi.requireIpFilterRule` à `false`) » [V, page WOPI] ; or le réglage
   `requireIpFilterRule` est absent du code du service à la révision que porte l'étiquette v10.0.0 (`3e71b09`) et
   présent à `master` (`Common/config/default.json:286`). Demande : ajouter à la ligne une réserve « réglage absent du code
   de la version 10.0.0 publiée (`3e71b09`), présent dans la branche principale ; à relire sur la version livrée » ; la
   fiche (T12b section 7, §2.14) cite cette ligne et la reprendra à la prochaine révision. **Statut (v18.1)** : faite
   (`COEDITION_LICENCES.md:95` porte la réserve ; T13 la cite avec elle).
10. **Inscrire T3a-f au registre** (v18 ; CTRL-5) : la tranche est construite et livrée (`3fc1dfe`, `c76c0dd`) sans
    entrée au registre [V : `grep -n "T3a-f"` du registre à la tête de la branche SD et à `128724b4` : rien] ; ses trois
    fichiers (point 6) sont dans la zone de la session SD (registre l. 88 à `157fb758` et à `128724b4` :
    `src/backend/modules/sync/**`, essais `sync*` et `documents*`) et hors de la table d'ordre de passage. Demande :
    l'inscrire (`sd-T3a-f`, session SD, ses trois fichiers, état « livrée, à intégrer ») avant ou avec son intégration ;
    écrire de même `sd-T12b` (point 8 ; fusionnée par `128724b4`) et `ap-T17` (fusionnée par `bdf9589`, ligne 552), et
    les lignes de `STATUS.md` proposées ci-dessus. **Statut (v18.1)** : faite en partie : `sd-T12b` « intégré
    `128724b4` » et `ap-T17` « intégrée `bdf95890` » (l. 322, 574, 590-595), `STATUS.md:73` porte T12b ; `sd-T3a-f`
    inscrite « prévu » : demande 12.
11. **Défaut préexistant de la boucle d'envoi** (v18 ; observation H1 de la relecture hostile de T3a-f, hors de la
    tranche ; §4.3 point 29) : la boucle lit les 2000 premières écritures en attente du nœud, tous comptes
    (`sync/service.ts:2669`), puis ne garde que celles du titulaire (`:2670`) [V, `sed -n`] ; si 2000 écritures d'un
    autre compte précèdent celle du titulaire, celle-ci n'est jamais envoyée (sonde S3 du relecteur [V du relecteur]) ;
    aucune donnée perdue. Demande : le garder comme point ouvert de la coordination, ou en faire une tranche future
    courte (proposée : **T1s**, S, 1 à 2 cycles [H] ; après T1c sur `sync/service.ts`, ou dans T1c si la coordination
    l'accepte à son moment A). **Statut (v18.1)** : sans réponse écrite au registre à `976bcdce` : gardée ; lignes relues
    à `976bcdce` (`sync/service.ts:2669-2670`) et sur la branche SD avec T1c partielle (`:2675-2676`) ; §4.3 point 29.
12. **Marquer `sd-T3a-f` « intégré » `fdb6bc69`** (v18.1 ; O-20) : ligne `UC42.depot-bilan-finitions` (l. 323) et section
    des intégrations (« Inscrite, prévu », l. 597-600), avec la ligne de `STATUS.md` proposée à la rangée de T3a-f
    ci-dessus (`<hash>` = `fdb6bc69`). Fait [V] : `git merge-base --is-ancestor c76c0dd origin/claude/cool-curie-c6snmd` :
    vrai ; le plan de reprise l'écrit « intégrée » (`PLAN_REPRISE_2026-10-20.md:6-7`, l. 68). C'est la condition de
    livraison de T1c (§3.1, T1c).
13. **Cession à `uc08-REGEN` du passage de `src/backend/modules/documents/service.ts`** (v18.1 ; plan de reprise, l. 16 :
    « UC08 (tranche REGEN, passage C-3 de `documents/service.ts` cédé par SD) »). Procédure suivie :
    `docs/chantiers/controle/PROCEDURE.md` (P-1 : un responsable par fonction ; P-6 : fichiers d'un autre ; moment B :
    « Le chantier n'élargit jamais seul : il écrit sa demande ») et règle de la table d'ordre de passage (registre
    l. 562-570 : « Une session qui veut changer l'ordre l'écrit dans sa fiche ; la coordination tranche et met cette
    table à jour »). **La session SD ne modifie pas le registre.** Demande :
    - **objet** : `documents/service.ts` reste dans la zone SD (registre l. 88) ; la session SD **cède un passage**, en
      attribution C-3 (comme `uc08-FIP-a` sur `documents/{index,managed}.ts`, l. 582), à la tranche **`uc08-REGEN`** de
      la fiche `uc08-visibilite` (fuite de la régénération ; REV-DR-8 ; REV-DO-3 (a) « Générer exige de tout voir (PC et
      serveur, priorité) » ; UC08-REGEN, `DECISIONS.md:219`) ; périmètre : `generate` (`documents/service.ts:1682-1797`
      à `976bcdce`) et une fonction privée nouvelle, plus l'essai nouveau `tests/integration/acces-generation-lecture.test.ts`
      (hors des essais `documents*` de la zone SD) ; ni contrat, ni migration, ni écran (fiche UC08, tour 3, REGEN,
      « Fichiers ») ;
    - **ordre proposé** sur ce fichier, à inscrire comme rangée nouvelle de la table d'ordre de passage :
      **`uc08-REGEN` → `sd-FUITE-PC`**, puis les tranches de cette fiche dans l'ordre du §3.2 (`sd-DOC-ECRAN`, T2, T3…) ;
      PIL-CR-1 (fiche PIL) et un correctif d'`importFile` (décrit par SEC pour la coordination) y demandent leur rang à
      leur moment A ;
    - **pourquoi cet ordre** [P] : REGEN est la première fuite du plan (l. 16) et REV-DO-3 (a) dit « priorité » ; elle
      est « prête dès l'attribution C-3 » ; `sd-FUITE-PC` vient, dans l'ordre de la session, après la livraison de T1c et
      le chiffrage ; les deux tranches touchent des fonctions disjointes (`generate` d'un côté ; `pathToOpen`, `syncOne`,
      `oneExternalSnapshot`, `syncPreparedOne` de l'autre), sans dépendre l'une de l'autre ; la seconde rejoue les essais
      de la première ;
    - **inversion** : si `sd-FUITE-PC` a son moment A avant celui d'`uc08-REGEN` (la fiche UC08 attend un tour de
      relecture de plus, avec l'accord du propriétaire, plan l. 64-66), la session SD demande l'inversion plutôt que
      d'attendre ; la coordination tranche ;
    - **contrôle** : au moment A de chacune, `node scripts/controle/check-overlaps.mjs --chantier SD` et
      `--chantier UC08` (limite connue : lignes de fonction non lues, registre l. 325-330) et revue indépendante (P-2) ;
      à `976bcdce`, aucune tranche n'est sur ce fichier [V, P-8, §1.3 undecies] ;
    - **côté serveur** (« PC et serveur ») : aucun document ne passe aujourd'hui par le point ; la règle de génération au
      serveur viendra avec T3 et `sd-SRV-VERIF` (zone SD), sans cession.
14. **`docs/STATUS.md:73` (UC-26)** (v18.1 ; relevé aussi par la coordination, `domaine-D-2026-10-20.md:396-397`) : le
    texte dit encore « aucune coédition construite : T13 et T13s attendent l'avis juridique » ; proposé : « coédition :
    connecteur seulement, aucun serveur fourni (Q-SD-22, Q-SD-23, REV-EQ-1) ; T13s retirée ; T13 réécrite (solutions
    présentées, un connecteur prêt par solution, données exactes à saisir avec une aide pour les trouver) ; T13 attend
    l'avis juridique sur le lien entre le connecteur et un serveur AGPL ; T12b reste comme information ».
15. **Registre, ligne `UC26.evaluation-serveur-fourni`** (l. 322 ; v18.1) : ajouter « sans objet pour la construction
    depuis Q-SD-22 et REV-EQ-1 (aucun serveur fourni) ; note gardée comme information » ; ne pas inscrire
    `UC42.coedition-serveur-fourni` (T13s retirée).
16. **`docs/DEPENDENCIES.md:182`** (« Éditeur Office intégré (UC-26) » ; v18.1 ; relevé aussi `domaine-D-2026-10-20.md:400`) :
    la rangée décrit encore le serveur fourni de Q-SD-17 ; proposé, après la « Position antérieure » : « **Revue par le
    propriétaire le 2026-10-20 (Q-SD-22, Q-SD-23, REV-EQ-1)** : aucun serveur de coédition fourni ; un connecteur prêt
    vers le serveur de l'organisation (ONLYOFFICE Docs, Collabora Online ; Microsoft 365 si T13m le confirme). Aucun
    composant AGPL ou MPL n'est distribué au titre de la coédition ; reste l'avis juridique sur le lien entre le
    connecteur et un serveur AGPL (`docs/conception/COEDITION_LICENCES.md` §5). »
17. **Rangée n° 18 de `docs/juridique/POINTS_A_VALIDER_LICENCE.md`** (l. 60 ; rangée attribuée à SD, registre l. 88 ;
    v18.1) : annotation proposée, en tête de sa colonne de question : « **Sans objet pour le produit depuis Q-SD-22 et
    REV-EQ-1 (2026-10-20)** : aucun serveur n'est fourni ; reste seulement la question : « Le connecteur de T13 vers un
    serveur AGPL existant crée-t-il un lien qui change la licence du produit (note T12, §5) ? » ». La rangée étant à SD,
    la session l'écrit dans un commit à part (cette révision se limite à la fiche), sauf si la coordination préfère
    l'écrire avec les demandes 14 à 16 : à dire par la coordination.
18. **`docs/guide/**`, tour pour T13** (v18.1 ; Q-SD-23 : « un guide d'utilisation donne la procédure complète de
    connexion ») : une page « Connecter le serveur de coédition de votre organisation » ; rang demandé dans la file
    (registre l. 581 : « les autres sessions demandent leur tour ») au moment A de T13 ; texte fourni par T13 (aides
    relues à la source) ; écrit par la coordination ou au tour de la session.
19. **`src/backend/modules/hosting/**` et `src/renderer/features/hosting/HostingPage.tsx`** (zone O, « actif » mais
    suspendue depuis la reprise du 2026-10-14, §1.4 ; v18.1) : `sd-HEBERGE` et `sd-CERT` (REV-EQ-2, REV-EQ-3, REV-EQ-5
    (d) ; plan de reprise (c), l. 46 : « chantiers (b) 2 et 3 » à SD) y touchent ; demande : attribution à SD pour ces
    tranches (moment B, P-1), ou rang laissé à O ; à faire après le chiffrage, avant leur moment A.

---

## 4. Décisions du propriétaire

### 4.1 Décisions prises le 18 octobre 2026 [D]

Réponses du propriétaire, reprises **mot pour mot** de `docs/DECISIONS.md`, section « Arbitrages du propriétaire —
18 octobre 2026 ». La colonne « Effet » est de cette fiche [P]. **v18.1** : depuis la revue du 2026-10-20, plusieurs de ces rangées de `DECISIONS.md` portent une annotation en italique de la coordination (décision remplacée ou reportée) ; ces annotations sont recopiées mot pour mot au §4.2 quater, avec leur effet ; le texte ci-dessous est celui d'avant l'annotation.

| Code | Décision [D] | Effet dans la fiche |
|---|---|---|
| **D-SD-0** | A : documents, finances, portefeuille, imports et packs sont synchronisés entre les postes d'une équipe, chacun avec ses limites écrites. | Les cinq sont synchronisés : T6 (intégré, I-1), T3 à T5, T7, T8. Le chemin « la coordination décide à la place du propriétaire » (v7, §3.2 étape 3) est supprimé. `STATUS.md:96` à mettre à jour (COORD). |
| **I-1** | La synchronisation des capacités, intégrée le 2026-10-17 (`5b755ca9`), est gardée (cohérente avec D-SD-0 = A). | T6 gardé ; CA-14 tenu pour le mécanisme par T6b, intégrée (`d7bd07e2`). |
| **I-2** | A : reporter un écart d'un document dans la fiche du projet exige « Lire un projet » et « Modifier un projet ». | Hors de cette fiche (déjà intégré par `fuites-preparation-divergences`). |
| **I-3** | A : un lecteur partiel voit le vrai statut d'un projet dans la liste des projets. | Hors de cette fiche. |
| **I-4** | A : en mode individuel, une ressaisie identique par l'API qui change l'heure et l'auteur d'une capacité est une limite acceptée. | Limite écrite de T6 (R-ECR-4, §2.1 mode individuel). |
| **I-5** | A : une saisie égale à la valeur du point, concurrente d'une autre écriture de la même capacité, est refusée sans conflit à arbitrer. | Refus sans conflit de la saisie égale concurrente conservé (forme L, T6b ne le change pas). |
| **D-SD-1** | A : une version créée sur un poste en équipe reste « en attente » sans numéro jusqu'au point, puis prend son numéro dans l'ordre du point. | T3 : version « en attente », numéro au point (§2.4, §2.6) ; B et C retirées. |
| **D-SD-2** | B : un compte en accès partiel qui lit un document en reçoit le fichier à la demande, en lecture seule (tranche T5) ; jusque-là, l'objet seul. | T5 : fichier à la demande, lecture seule (§2.10), servi par la règle de lecture que T5 ajoute pour ces seuls comptes (contenu désigné par une ligne d'un objet lu) ; le choix (ii) que la v12 plaçait dans T3a est retiré ; jusque-là l'objet seul. |
| **D-SD-3** | A : un import en équipe au-delà de 4 Mio par opération est refusé avec une explication et un découpage proposé. | T8 : refus expliqué, découpage proposé. |
| **D-SD-4** | C : aucun espace d'équipe n'est encore utilisé sur plusieurs postes réels ; aucune reprise, limite écrite. | Aucune tranche de reprise ; limite écrite (§2.13). |
| **D-SD-5** | Aucune limite de taille d'un document en usage individuel. En équipe, tous les fichiers doivent pouvoir passer : chantier à prévoir (transfert qui reprend après une coupure, alerte de place sur le point). En attendant, au-delà de la borne actuelle du transport (128 Mio), le fichier reste sur son poste avec un message clair. | T2b, **intégrée** (`27160be4` : plus de borne de 50 Mio en individuel, outils de lecture compris ; `.one` au-delà de 16 Mio : D-SD-14 A, T2c), T3d (reprise et alerte de place), et avant T3d un fichier de plus de 128 Mio reste sur son poste avec un message clair (§2.4). Remplace la borne de 50 Mo recommandée par la v7. |
| **D-SD-6** | A : une version à contenu actif (macros, scripts) reçue d'un autre membre déclenche un avertissement avant sa première ouverture sur ce poste. | T3b : marque propre ; avertissement avant le premier aperçu et avant la première ouverture dans l'éditeur, ce qui tient la décision sous les deux lectures d'« ouverture » (§3.1). |
| **D-SD-7** | Le choix est laissé à l'administrateur de l'équipe entre la présence en direct (« Marie modifie ce document », versions parallèles signalées) et la coédition en direct par un connecteur facultatif (Microsoft 365, ONLYOFFICE ou Collabora), après évaluation des licences et du coût ; sans ce service, la présence en direct s'applique. | T11 (réglage d'équipe et présence), T12 (évaluation licences et coût), T13 (connecteur de coédition) ; réservation (option B de la v7) non retenue. |
| **D-SD-8** | A : l'invité d'une réunion reçoit en lecture seule les documents produits par la réunion (par exemple le fichier du compte rendu). | T5 : lecture seule du fichier pour l'invité ; `GUEST_READ_METHODS` inchangé. |
| **D-SD-9** | A : le travail jamais accepté par le point (accès au projet perdu, écriture refusée) est gardé dans un dossier de récupération propre au poste, présenté à la personne, exportable et effaçable par elle ; rien n'est retiré sans son choix. | T1c (dossier de récupération : fichiers, travail sans fichier, écritures locales et renvoyables, valeurs gardées ; liste des champs saisis), T0r (saisie recouverte ou écrasée), T2 (copie de travail), T3c ; corrige T1b intégrée (§2.8). |
| **D-SD-10** | Les trois options restent possibles pour un modèle privé (sur le poste de son auteur ; synchronisé avec l'étiquette « hors bibliothèque » ; synchronisé et visible de son seul auteur) : l'administrateur fixe celles qui sont permises, l'auteur choisit dans ce cadre. | T4p : trois modes, **un magasin par mode**, cadre fixé par l'administrateur, l'auteur choisit à la création ; au passage en équipe, l'administrateur fixe le cadre et l'auteur choisit le mode de chaque modèle privé existant (§2.9). |
| **D-SD-11** | A : le fichier d'origine d'un import reste sur le poste qui importe ; seules les lignes importées et validées voyagent. | T8 : le fichier d'origine reste sur le poste qui importe. |
| **D-SD-12** | B : publier une nouvelle version d'un modèle exige d'être connecté au point. | T4 : la publication est refusée hors ligne ; la portée de la garde est fixée par D-SD-15 B (§4.2) : nouvelle version d'un modèle existant gardée aussi, création permise hors ligne ; l'abandon reste au retour (R-ECR-5). |
| **D-SD-13** | A : une validation faite pendant qu'une autre version arrive est refusée par le point ; la personne revalide en connaissance de cause. | T3v : le point refuse la validation ; la personne revalide après avoir ouvert la version arrivée ; « prendre acte » n'est pas offert pour ce conflit (§2.7). |
| **D-UC08-2** | Un compte qui ne lit qu'une partie d'un projet est en lecture seule partout, imposée par le noyau, sauf sur les actions où il est désigné (accès selon D-UC08-ACC). | T5 ne code pas la lecture seule : le noyau l'impose ; T5 demande la décision d'accès. |
| **D-UC08-3** | (c) : quand le compte ne peut certainement pas modifier un élément, les boutons de modification sont absents, avec une note qui l'explique (même règle que le menu, R-51). | Hors de cette fiche : tranche T2b de `uc08-visibilite` (CTRL-5). La v8 annonçait un effet en T3 et T5 sans contenu ni essai : retiré. |
| **D-UC08-ACC** | Accès d'une personne désignée sur une action qu'elle ne lit pas : le mode est choisi par l'administrateur ou par le créateur de la réunion, parmi trois : demande d'accès à l'administrateur, accès automatique en lecture, accès automatique en lecture et modification. Il couvre l'action et les documents qui lui sont liés. | T5 : les documents liés à une action où la personne est désignée suivent le mode choisi (lecture, ou lecture et modification : dépôt si `accountWritesInProject` couvre ce chemin, que la tranche d'`uc08-visibilite` qui l'ouvre y ajoute ; sinon retenu, motif dit). |
| **D-CF-1** | A : pour la sortie, un connecteur est « vérifié » après un essai contre un serveur simulé, dans l'application assemblée, avec la recette Windows (le propriétaire assouplit ici, pour les connecteurs, la règle « un test simulé ne suffit pas » de `DELIVERY_PLAN.md`). D-CF-9 est sans objet. | T13 : « vérifié » après un essai contre un serveur simulé dans l'application assemblée, avec la recette Windows. |
| **D-CF-6** | B : avant la sortie, les écritures des connecteurs sont répliquées par le point comme les autres données ; d'ici là, limite affichée et rapprochement sûr (CF-E0, CF-E1a, CF-E1b). | §2.16 : les écritures des connecteurs passeront par des méthodes captées, donc sous R-ECR v7 ; aujourd'hui `connectors.*` est non capté ; inventaire de T0n (`pending-capture`). |
| **D-CF-10** | Project OS crée un connecteur à partir du nom de l'outil ou d'un lien : détection automatique sans IA (standards OpenAPI, CardDAV, WebDAV, RSS et catalogue d'outils connus), puis assistant IA facultatif pour un outil inconnu ; l'administrateur valide toujours avant usage. Les connecteurs à code passent par les extensions quand leur isolement Windows (X4) est validé. | T13 : le connecteur de coédition est créé et configuré dans la famille de connecteurs ; un connecteur qui exige du code d'extension attend X4. |
| **D-CF-11** | A et B : un connecteur apporté par une extension est rejoué contre son profil simulé à l'installation, affiché avec son origine, puis « conçu » jusqu'à un test de connexion réussi et tracé. | T13 : affiché avec son origine, « conçu » **jusqu'à** un test de connexion réussi et tracé ; T11 n'accepte `coedition` qu'**après** cet essai (un connecteur encore « conçu » est refusé). |
| **D4 (assistants)** | A : les réponses sont gardées sur le poste, visibles et effaçables par leur seul auteur, et figurent dans les sauvegardes. | §2.16 : réponses propres au poste. |
| **D5 (assistants)** | (a) A et (b) A : en équipe, propositions en brouillon puis « Publier dans l'équipe » ; les copies partielles reçues ne sont jamais envoyées. | §2.16 : (a) hors de cette fiche (fiche `assistants`) ; (b) vise l'envoi à l'IA, pas la synchronisation : aucune règle ici (la garde de T5 de la v8 est retirée). |

### 4.2 Décisions prises le 19 octobre 2026 [D]

Réponses du propriétaire, reprises **mot pour mot** de `docs/DECISIONS.md`, section « Arbitrages du propriétaire —
19 octobre 2026 » (l. 148-169 ; questions de `DECISIONS_A_PRENDRE.md` §7). Elles remplacent les trois questions de la
v11 (D-SD-14, D-SD-15, D-SD-16). La colonne « Effet » est de cette fiche [P]. **v18.1** : depuis la revue du 2026-10-20, plusieurs de ces rangées de `DECISIONS.md` portent une annotation en italique de la coordination (décision remplacée ou reportée) ; ces annotations sont recopiées mot pour mot au §4.2 quater, avec leur effet ; le texte ci-dessous est celui d'avant l'annotation.

| Code | Décision [D] | Effet dans la fiche |
|---|---|---|
| **D-SD-14** | A : un fichier .one de plus de 16 Mio est accepté comme document, sans texte extrait, avec la mention « texte non extrait : fichier trop gros pour le lecteur ». | T2c définie et prête (§3.1) : chemin sans lecteur au-delà de 16 Mio relevés, note de version au texte exact de la décision, aucun texte indexé, recherche par le titre ; texte vérifié gardé pour tout `.one` lisible. Le « refus répété d'un `.one` modifié illisible » (`STATUS.md:96`) reste hors de cette décision (§4.3 point 6). |
| **D-SD-15** | B : publier un modèle et enregistrer une nouvelle version d'un modèle existant exigent d'être connecté au point ; créer un modèle reste possible hors ligne. | §2.2 R-ECR-5, §2.4, §2.9 : garde de connexion pour `publishTemplateVersion` et `importTemplateVersion` ; création (`importTemplate`, `addFromLibrary`, `copyTemplate`) hors ligne, première version en attente, numéro 1 au point ; T4 et T4p sans question ouverte. Lecture littérale [P] : un modèle créé hors ligne et pas encore accepté « existe » sur le poste ; sa nouvelle version hors ligne est refusée. |
| **D-SD-16** | A : en équipe, une décision de jalon, une clôture, une référence de base et un compte rendu publié restent possibles hors ligne mais « en attente du point » ; ils ne sont écrits sur le poste qu'au retour du point, qui donne le numéro ; un refus est montré, et la personne garde son geste ou le verse au dossier de récupération. | §2.2 R-ECR-5 (règle, sans option de repli) ; T0j (`decide`, `close`, `capture`) et T0m-p (`publishMinutes`) ; numéro et sections portés à la réception ; refus α avec « garder » ou « verser au dossier » ; pendant l'attente, mêmes refus à l'appel qu'aujourd'hui après le geste (clôture, phase, publication). Essais A5b, A5c, pc3-close, T0m-p (p1) à (p4), causes corrigées d'après la sonde du relecteur. |
| **Q-PART** | (a) : seuls les comptes de portée partielle au sens du code (lecture limitée à un type ou à des objets, sans « Lire un projet ») sont en lecture seule selon D-UC08-2 ; les autres gardent ce que leur rôle permet. | T5 : la lecture seule des fichiers vaut pour ces seuls comptes ; un écrivain limité (qui lit le projet) dépose et enregistre par T3a. |
| **Q-DOC** | (a) : D-SD-8 prime ; l'invité reçoit en lecture seule les documents produits par la réunion, même si sa règle de masquage les cacherait. | T5 : essai de l'invité dont la règle de masquage cacherait le document produit par sa réunion : fichier lu, en lecture seule. |
| **Q-COPY** | (a) : une action ouverte à la personne désignée (D-UC08-ACC) est copiée sur son poste, en lecture seule. | T5 : les documents liés à cette action sont lus à la demande, en lecture seule, sur ce poste. |
| **Q-ACC-W** | (a) : une personne désignée ne modifie pas l'action depuis une copie partielle ; elle le fait depuis un poste qui détient le projet. | T5 : aucune version enregistrée depuis une copie partielle ; depuis un poste qui détient le projet, le dépôt suit T3a (`accountWritesInProject`, retenue sur refus). |
| **Q-RO** | (b) : un rédacteur de réunion à portée partielle garde les écritures de sa réunion (planifier, tenir, préparer et publier le compte rendu, rejeter une proposition), mais ne peut pas accepter une proposition, qui créerait ou modifierait un élément du projet. | T0m-p : la règle « en attente du point » vaut pour tout compte autorisé à publier, rédacteur à portée partielle compris ; le droit lui-même relève de `uc08-visibilite`. |
| **Q-DES** | (b) : est désignée une personne citée dans tout champ « personne » d'un élément de type action. | T5 : la « personne désignée » dont les documents liés sont lus suit cette définition, appliquée par `uc08-visibilite`. |
| **Q-VIS** | (a) : en mode « demande d'accès », la personne désignée voit dans « Mon travail » la référence et le titre de l'action, avec la demande d'accès. | Hors de cette fiche ; aucun fichier n'est servi avant l'accès accordé. |
| **D-AP-1, D-AP-2** | C : les réponses et brouillons de l'assistant d'un projet qui quitte le poste restent sur le poste, masqués et effaçables par leur auteur, et redeviennent lisibles (et publiables) si le projet revient. | Sans effet sur T1d depuis la v16 : la fiche `assistants` v8 garde ses lignes par une colonne `scope_project_id` sans clé étrangère et n'emploie jamais `recoverableStation` (O-4 (e)) ; le mode `keep` proposé par la v12 est retiré ; §2.16. |
| **Q-CF-B** | La recette Windows de D-CF-1 est la recette hébergée (GitHub Actions) ; la recette humaine sur Windows 11 seulement pour un connecteur qui ouvre des fichiers Office. | T13 : un connecteur de coédition ouvre des fichiers Office : recette hébergée et recette humaine sur Windows 11. |
| **Q-CF-A** | L'annuaire d'entreprise (LDAP, Active Directory) est en lecture seule en v1. | Hors de cette fiche. |
| **Q-CF-C** | (a) : à la sortie, détection et catalogue, fichiers de réglages, extensions et assistant IA facultatif pour créer un connecteur. | Hors de cette fiche ; T13 crée le connecteur de coédition dans ce cadre (D-CF-10). |
| **Q-CF-D** | (a) : « deux sens » comprend la création chez l'outil et la mise à jour, avec protection contre les doublons. | Hors de cette fiche. |
| **Q-CF-E** | (a) : OAuth des outils web, messagerie par OAuth, Microsoft 365 et Google (première ressource par fournisseur) à la sortie. | Hors de cette fiche ; le connecteur de coédition Microsoft 365 (T13) s'appuiera sur cet OAuth, sans changer T13. |

### 4.2 bis Décisions prises le 19 octobre 2026 au soir [D]

Réponses du propriétaire, reprises **mot pour mot** de `docs/DECISIONS.md`, l. 171-177 (« Réponses données dans la
conversation le 19 octobre 2026 au soir »). Q-SD-17 contient elle-même une « lecture de la coordination, à confirmer par le
propriétaire au besoin », reprise telle qu'elle est écrite ; la fiche l'applique sans l'étendre. La colonne « Effet » est
de cette fiche [P]. **v18.1** : depuis la revue du 2026-10-20, plusieurs de ces rangées de `DECISIONS.md` portent une annotation en italique de la coordination (décision remplacée ou reportée) ; ces annotations sont recopiées mot pour mot au §4.2 quater, avec leur effet ; le texte ci-dessous est celui d'avant l'annotation.

| Code | Décision [D] | Effet dans la fiche |
|---|---|---|
| **Q-SD-17** | Coédition des fichiers Office (D-SD-7, niveau 3), réponse du propriétaire : « je souhaite quelque chose intégré à l'outil dans l'installeur mais que cela reste gratuit et si on a déjà un serveur dans notre organisation qu'on ait juste un connecteur à renseigner ou à connecter », et pour le serveur libre : « Les deux, au choix de l'admin » (ONLYOFFICE et Collabora). Lecture de la coordination, à confirmer par le propriétaire au besoin : (1) un serveur de coédition libre et gratuit est fourni avec l'installateur, au choix de l'administrateur entre ONLYOFFICE et Collabora ; (2) une organisation qui a déjà un serveur de coédition s'y branche par un connecteur à renseigner ; (3) Microsoft 365 n'est pas retiré : il reste à vérifier à la source (`docs/conception/COEDITION_LICENCES.md` §6) comme serveur existant d'une organisation ; (4) le propriétaire a été informé, avant de répondre, que la diffusion d'un serveur libre avec un produit propriétaire (D-16) impose des obligations de licence (AGPL pour ONLYOFFICE) et un avis juridique avant diffusion, et que la coédition simultanée dans l'application Word de bureau passe par le nuage de Microsoft. Remplace, pour la coédition, la ligne « Éditeur Office intégré (UC-26) » de `DEPENDENCIES.md` (OnlyOffice et Collabora écartés pour une distribution fermée), sous réserve de cet avis. | (1) → T12b (évaluation de la diffusion, des plateformes, des deux sens de flux, de la mémoire, de la taille, des mises à jour, des limites gratuites, du rappel vers le point) puis T13s-O et T13s-C, en forme F2a (dans l'installateur) ; F1 ou F2b seulement après confirmation du propriétaire (cas (iv) du §4.4, v15) ; (2) → T13 refaite (connecteur à renseigner, hôte au point) ; (3) → T13m (après vérification à la source) ; (4) → aucune tranche de coédition n'est intégrée sans l'avis juridique, condition humaine ; la coédition dans Word de bureau reste hors de T11 et de T13 (§2.15) ; (4) est une information donnée au propriétaire, citée et non reprise comme un fait (§4.3 point 20). La ligne de `DEPENDENCIES.md:182` est déjà revue. T11 inchangée. La question Q-SD-17 de la v13 (§4.4) est close. |
| **Q-RO-IA** | (a) : un rédacteur de réunion à portée partielle peut faire extraire par l'assistant les actions de la transcription de sa réunion et publier ces propositions selon ses rôles ; il ne peut pas les accepter (Q-RO) ; toute autre demande à l'assistant lui est refusée. | Hors de cette fiche (fiches `assistants-projet-admin` et `uc08-visibilite`) : aucune tranche de cette fiche ne touche l'extraction ni la publication des propositions. |
| **Q-DES-W** | (b) : sur une action où il est désigné, un compte de portée partielle modifie les champs et change l'état selon ses rôles, mais ne supprime ni ne crée ; le mode « lecture + modification » ouvre la même chose à une personne désignée qui ne lit pas l'action. | T5 : un compte de portée partielle désigné sur une action, ou une personne en mode « lecture + modification », peut enregistrer une version d'un document lié **si** `uc08-visibilite` lit « modifie les champs » comme le permettant (§4.3 point 16) ; dans ce cas, le dépôt de son contenu passe par T3a et la règle écrite du §2.10 s'applique (le chemin d'écriture hors des rôles est ajouté à `accountWritesInProject` par la tranche d'`uc08` qui l'ouvre). Q-ACC-W (a) reste : rien depuis une copie partielle. |

### 4.2 ter Décisions prises le 20 octobre 2026 (session SD) [D]

Réponses du propriétaire aux questions du cas (ii), posées par la session SD après la conclusion de T12b (verdicts
ONLYOFFICE et Collabora `non établi`, §4.4), puis aux questions de suivi (Q-SD-20, Q-SD-21), et ses déclarations Q-SD-22
et Q-SD-23, reprises **mot pour mot** de `docs/DECISIONS.md:202-208` à `976bcdce` (la v18 citait `:201-202` de la branche
SD, avant la fusion de Q-CF-F), section « Synchronisation des documents (session `SD`, branche
`claude/chantier-sd-documents`) » (`:198`). **v18.1** : rangées de Q-SD-20 à Q-SD-23 et du texte complet de la question de
Q-SD-18 ajoutées ; les rangées de Q-SD-18 et Q-SD-19 portent depuis la revue l'annotation de la coordination
(« *Remplacée par REV-EQ-1 […]* »), recopiée ; colonne « Décision » comparée par script à la troisième colonne du fichier
(section 18 bis). Chaque rangée de
`DECISIONS.md` porte la question, la réponse du propriétaire et une note ou une lecture de la session : la colonne
« Décision » les cite telles quelles. La colonne « Effet » est de cette fiche [P] ; elle ne décide rien de plus.

| Code | Décision [D] | Effet dans la fiche |
|---|---|---|
| **Q-SD-18** | Question (cas (ii) de la fiche `sync-documents`, après T12b : verdicts ONLYOFFICE et Collabora « non établi » sur un point courant) : « Serveur de coédition fourni (ONLYOFFICE et Collabora) : on n'a pas pu vérifier qu'aucun des deux fonctionne sur un PC Windows 10 ou 11 ordinaire qui héberge le point d'équipe. […] Que fait-on maintenant ? » Réponse du propriétaire, mot pour mot : « Décider sans essai ». (Note de la session : la question voulait dire « on n'a pu vérifier ni que l'un ni que l'autre fonctionne » ; la tournure « qu'aucun des deux » était maladroite.) Effet : pas d'essai préalable exigé avant de décider ; la décision suivante (Q-SD-19) vaut sur des faits non vérifiés par un essai. *Remplacée par REV-EQ-1 (2026-10-20) : sans objet, aucun serveur fourni.* | Aucun essai n'est exigé **avant** la décision du cas (ii) : pour ce cas, la règle « compléter d'abord l'évaluation » du verdict `non établi` (§4.4) ne retient plus la question ; Q-SD-19 vaut sur les faits de T12b, non vérifiés par un essai. Les verdicts de T12b restent `non établi` (la note livrée n'est pas reprise). Les vérifications du point (vi) de T12b ne sont pas retirées de la construction : T13s établit par ses essais la voie et la condition exacte (§3.1, T13s ; §1.3 decies (j)) [P]. **v18.1** : sans objet (REV-EQ-1, aucun serveur fourni). |
| **Q-SD-19** | Question : « Si l'essai confirme qu'il faut un administrateur du PC (pour ONLYOFFICE, ou pour activer WSL 2 pour Collabora), que préférez-vous pour chaque serveur ? » Réponse du propriétaire, mot pour mot : « Garder les deux, condition affichée (Recommandé) » (option décrite : « Les deux restent au choix ; l'écran explique l'action à faire une fois par un administrateur et refuse l'installation tant qu'elle n'est pas faite. Reste gratuit. »). Lecture de la session, à confirmer au besoin : ONLYOFFICE et Collabora restent tous deux au choix de l'administrateur ; T13s-O et T13s-C peuvent être conçues avec une condition affichée (droits d'administrateur, WSL 2, virtualisation) ; l'avis juridique reste une condition humaine de T13 et T13s ; le cas (iv) (forme hors installateur) et le cas (v) (voie des correctifs) ne sont pas tranchés par cette réponse. *Remplacée par REV-EQ-1 (2026-10-20) : sans objet, aucun serveur fourni.* | Cas (ii) du §4.4 **posé et répondu** pour les deux serveurs (option (a) de la question préparée, « condition affichée ») : ONLYOFFICE et Collabora restent au choix de l'administrateur ; **T13s-O et T13s-C** sont conçues avec la condition affichée (droits d'administrateur, WSL 2, virtualisation ; l'écran explique l'action à faire une fois et refuse l'installation tant qu'elle n'est pas faite : contenu et essai (5) de T13s) ; elles restent soumises à **l'avis juridique** (condition humaine) et à **T13**. Les cas (iv) (forme hors de l'installateur) et (v) (voie des correctifs) ne sont pas tranchés : questions préparées, non posées (§4.4). La lecture de la session, « à confirmer au besoin », est reprise telle quelle, sans extension. Relevé sans rien décider (§4.3 point 28) : l'action « à faire une fois » face à l'élévation à chaque mise à jour de l'installateur Windows d'ONLYOFFICE, et les limites gratuites, dont la réponse citée ne parle pas. **v18.1** : sans objet (REV-EQ-1) ; T13s retirée ; le §4.3 point 28 est clos. |
| **Q-SD-20** | Question de suivi de Q-SD-19 : « Précision sur votre choix « garder les deux serveurs, condition affichée ». Pour ONLYOFFICE installé sur un PC Windows, il faut un compte administrateur du PC non pas une seule fois, mais à l'installation ET à chaque mise à jour du serveur. Exemple : chaque fois qu'une correction de sécurité d'ONLYOFFICE sort, Mme Martin doit appeler le service informatique pour qu'un administrateur l'installe. Que préférez-vous ? » Réponse du propriétaire, mot pour mot : « Le garder, dire « à chaque mise à jour » (Recommandé) » (option décrite : « ONLYOFFICE reste au choix ; l'écran dit clairement qu'il faut un administrateur à l'installation et à chaque mise à jour, et l'administrateur choisit en connaissance de cause. »). *Remplacée par REV-EQ-1 (2026-10-20) : sans objet, aucun serveur fourni.* | Répond à la question 1 de suivi proposée par la relecture de la v18 (mises à jour d'ONLYOFFICE installé directement sous Windows) : option recommandée. Règle le fait (a) du §4.3 point 28. **Sans objet** depuis Q-SD-22 et REV-EQ-1 (aucun serveur fourni). |
| **Q-SD-21** | Question : « Les versions gratuites des deux serveurs sont limitées par leurs éditeurs : ONLYOFFICE recommande au plus 20 utilisateurs connectés en même temps ; la version gratuite de Collabora est présentée comme faite « pour un usage domestique » (on a vu citer 10 documents et 20 connexions à la fois, non vérifié). Exemple : une équipe de 25 personnes qui ouvre toutes le compte rendu en réunion pourrait ne pas pouvoir s'y connecter en même temps. Que préférez-vous ? » Réponse du propriétaire, mot pour mot : « Fournir les deux, limites affichées (Recommandé) » (option décrite : « Les deux restent fournis gratuitement ; leurs limites sont écrites à l'écran de l'administrateur au moment du choix ; une organisation qui en a besoin branche une version payante ou son propre serveur par le connecteur. »). *Remplacée par REV-EQ-1 (2026-10-20) : sans objet, aucun serveur fourni.* | Répond à la question 2 de suivi proposée par la relecture de la v18 (limites des versions gratuites) : option recommandée. Règle le fait (b) du §4.3 point 28 et le **défaut majeur** de la relecture de la v18. **Sans objet** depuis Q-SD-22 et REV-EQ-1. |
| **— (texte complet de la question de Q-SD-18)** | Texte complet de la question de Q-SD-18 (abrégé « […] » plus haut), pour mémoire : « Serveur de coédition fourni (ONLYOFFICE et Collabora) : on n'a pas pu vérifier qu'aucun des deux fonctionne sur un PC Windows 10 ou 11 ordinaire qui héberge le point d'équipe. Ce qu'on sait : ONLYOFFICE demande un compte administrateur du PC à l'installation et à chaque mise à jour ; Collabora n'existe pas pour Windows et passe par le « Linux intégré à Windows » (WSL 2), qu'un administrateur doit activer une fois. Exemple : Mme Martin installe Project OS sur son PC de bureau sans être administratrice ; elle ne pourrait installer aucun des deux serveurs seule. Que fait-on maintenant ? » Elle ne parlait pas des limites des versions gratuites, d'où Q-SD-21. | Relu par la session SD, comme le demandait le défaut majeur de la relecture de la v18 (« la session SD relit le passage élidé ») : la question de Q-SD-18 ne parlait pas des limites gratuites ; d'où Q-SD-21. Aucune décision. |
| **Q-SD-22** | Déclaration du propriétaire (après explication de l'avis juridique attendu pour le serveur fourni), mot pour mot : « Là, on complexifie trop le développement. Ce qu'il faut, c'est qu'on puisse avoir juste un connecteur vers des outils qui permettent la coédition. Et à partir de là, c'est l'utilisateur qui met en place son propre serveur ou autre et qui réalise juste la connexion de l'application au serveur. » Lecture de la session SD, à confirmer par le propriétaire au besoin : (1) **aucun serveur de coédition n'est fourni** avec Project OS ; remplace la partie « serveur fourni » de Q-SD-17 (lecture (1)) et rend sans objet Q-SD-18 à Q-SD-21 (choix entre ONLYOFFICE et Collabora, conditions et limites affichées) ; la tranche `sd-T13s` est retirée ; (2) **seul le connecteur** vers un outil de coédition que l'utilisateur ou son organisation met en place lui-même est construit (tranche `sd-T13`, Q-SD-17 lecture (2)) ; (3) Microsoft 365 reste un outil possible à vérifier (Q-SD-17 lecture (3), tranche `sd-T13m`) ; (4) l'évaluation T12b (`docs/conception/COEDITION_SERVEUR_FOURNI.md`) reste comme information, sans construction ; les questions juridiques propres à la diffusion d'un serveur (rangée n° 18 de `docs/juridique/POINTS_A_VALIDER_LICENCE.md`) deviennent sans objet pour le produit, sauf celle du lien entre le connecteur et un serveur AGPL (note T12, §5), qui reste à l'avis juridique pour T13. | **T13s retirée** (§3.1, résumé) ; Q-SD-17 (1) et Q-SD-18 à Q-SD-21 **sans objet** ; **T13** seule construite (connecteur, Q-SD-17 (2)), réécrite selon Q-SD-23 ; T13m gardée ; T12b gardée comme information, sans objet pour la construction ; avis juridique réduit au lien entre le connecteur et un serveur AGPL (note T12 §5), condition humaine de T13 ; rangée n° 18 du tableau juridique à annoter (§3.5, demande 17). Lecture de la session confirmée par REV-EQ-1 (§4.2 quater). |
| **Q-SD-23** | Précision du propriétaire sur Q-SD-22, mot pour mot : « Ce que ProjectOS permet est par contre de proposer les solutions, de proposer une procédure pour pouvoir réaliser cette connexion, c'est tout. Ou avoir déjà un connecteur déjà développé, ou juste l'utilisateur à rentrer les données exactes avec la petite procédure qui lui permet de trouver les données, où trouver les données. » Lecture de la session SD, à confirmer par le propriétaire au besoin : Project OS (1) **présente les solutions** de coédition compatibles (par exemple ONLYOFFICE Docs, Collabora Online, Microsoft 365 si T13m le confirme), sans en installer aucune ; (2) livre **un connecteur déjà développé** par solution (tranche `sd-T13`, adaptateurs `onlyoffice-docs` et `collabora-wopi` ; Microsoft 365 par `sd-T13m`) ; (3) l'utilisateur n'a qu'à **saisir les données exactes** de son serveur (adresse, secret ou jeton selon la solution) dans un écran de réglage ; (4) une **courte procédure** affichée à côté de chaque champ lui dit **où trouver chaque donnée** (exemple : « l'adresse est celle que vous ouvrez dans le navigateur pour votre serveur ONLYOFFICE ; le secret JWT se trouve dans le fichier de configuration local.json de ce serveur, rubrique services.CoAuthoring.secret »), et un guide d'utilisation donne la procédure complète de connexion. Rien d'autre : aucune installation ni administration du serveur par Project OS. | **T13 réécrite** (§3.1) : (1) écran des solutions compatibles ; (2) un connecteur prêt par solution (`onlyoffice-docs`, `collabora-wopi` ; Microsoft 365 par T13m, s'il est confirmé) ; (3) champs exacts saisis par l'administrateur (REV-DR-12 (f)) ; (4) aide « où trouver cette donnée » à côté de chaque champ, faits sourcés [V] ou marqués [N] à vérifier par T13, essai (14) ; procédure complète au guide (§3.5, demande 18). Rien d'autre : aucune installation ni administration du serveur par Project OS. |

### 4.2 quater Décisions de la revue complète du propriétaire (2026-10-20) qui touchent cette fiche [D]

Rangées de `docs/DECISIONS.md`, section « Revue complète du propriétaire (2026-10-20) » (l. 240-326 à `976bcdce`),
citées **mot pour mot** (colonnes « Réponse courte » et « Lecture de la coordination ») ; réponse du propriétaire mot
pour mot, et texte des blocs actés, de `docs/revue/REVUE_2026-10-20.md` (ligne indiquée). « Ces décisions priment sur
les fiches de domaine en pause » (`DECISIONS.md:244`). Relevées sans effet sur les tranches : REV-DO-1 (modèles gérés
par l'Administrateur et le Responsable, réglable : la grille), REV-DO-2 (licence Office : attendre). La colonne
« Effet » est de cette fiche [P]. Comparaison par script : section 18 bis.

| Id | Réponse courte [D] (`DECISIONS.md`) | Lecture de la coordination [C] (`DECISIONS.md`) | Propriétaire, mot pour mot (`REVUE_2026-10-20.md`) | Effet dans la fiche [P] |
|---|---|---|---|---|
| **REV-DR-6** (l. 256) | L'Intervenante modifie depuis son propre PC | Le serveur commun vérifie que c'est son action ; à chiffrer ; remplace Q-ACC-W et Q-COPY. | « Depuis son propre PC (Recommandé) » : elle modifie ses actions sur son PC ; le serveur commun vérifie que c'est bien son action avant d'accepter (à construire et à chiffrer). Remplace Q-ACC-W (a) du 19 octobre. (l. 31) | `sd-ECRIT-COPIE` (à chiffrer) : Carla modifie ses actions depuis son PC, le serveur vérifie ; remplace Q-ACC-W et Q-COPY : T5 réécrite à son moment A ; refus au dossier de récupération (T1c, T0r ; REV-EQ-5 (e)). |
| **REV-DR-7** (l. 257) | Serveur commun vérifie les règles, en priorité | Premier chantier des droits en équipe. | « Oui, en priorité (Recommandé) » (l. 32) | `sd-SRV-VERIF` (à chiffrer, puis construite en priorité après la validation du chiffrage : ordre 4 du §3.3). |
| **REV-DR-8** (l. 258) | « Pour modifier, il faut voir », partout | Grille, personnalisation, serveur, génération de documents, envoi à l'IA. | « Oui, partout (Recommandé) » (l. 45) | au point : `sd-SRV-VERIF` ; génération : `uc08-REGEN` (cession, §3.5 demande 13) et, au point, avec T3 et `sd-SRV-VERIF` ; coédition : T13 ouvre en lecture seule à qui ne peut pas modifier (essai (4)) ; ouverture d'un document : `sd-FUITE-PC` (a). |
| **REV-DR-9** (l. 259) | La grille fait foi partout | Plus de lecture seule à part ; v1 : pas d'IA sur une copie partielle ; coût à chiffrer. | « La grille fait foi partout (Recommandé) » : chacun modifie ce que sa grille marque « Modifier », depuis son propre PC, et le serveur vérifie ; en v1, l'IA ne travaille pas sur une copie partielle ; coût à chiffrer (l. 46) | plus de lecture seule à part : T5 réécrite ; `sd-ECRIT-COPIE` ; en v1, aucun envoi à l'IA d'une copie partielle (D5 (b) gardée) : message seulement, compris dans `sd-ECRIT-COPIE` ; coût : chiffrage. |
| **REV-DR-10** (l. 260) | « Seulement ce qui le concerne » = ses éléments, réunions, documents liés | Faire avancer sans créer ni supprimer. | « Ses éléments, réunions, documents liés (Recommandé) » : faire avancer (champs, état, nouvelle version d'un document lié) sans créer ni supprimer (l. 47) | documents liés : dépôt d'une nouvelle version depuis son PC (`sd-ECRIT-COPIE`, avec T3 et T5), sans créer ni supprimer ; avec REV-DO-3 (b), sans régénérer ni archiver. |
| **REV-DR-11** (l. 261) | Ligne « Importer et connecteurs », règle par domaine | Fermée par défaut sauf Administrateur et Responsable ; rien créé dans un domaine qu'on ne voit pas en entier. | « Ligne à part, règle par domaine (Recommandé) » : ligne « Importer et connecteurs », fermée par défaut sauf Administrateur et Responsable de projet ; ne crée rien dans un domaine qu'on ne voit pas en entier (l. 48) | T8 (imports en équipe) et import d'un dossier de documents : « rien de créé dans un domaine qu'on ne voit pas en entier » s'appliquera aussi au point (`sd-SRV-VERIF`) quand les imports y passeront ; la règle par domaine relève de la grille et de la session SEC. |
| **REV-DR-12** (l. 262) | Bloc a à h acté | (a) trois modes et demande d'accès abandonnés ; (b) message clair sur le PC d'un collègue ; (c) CDC partiel reporté ; (d) brouillon du compte rendu lisible de qui voit les réunions ; (e) invité réunion par réunion ; (f) connexions réservées à l'administrateur ; (g) assistant Administration hors grille en v1 ; (h) pas de droits par champ. | bloc (l. 49) : Abandon des trois modes et de la demande d'accès (a) ; message clair sur le PC d'un collègue (b) ; CDC partiel reporté (c) ; brouillon du compte rendu lisible de qui voit les réunions (d) ; invité réunion par réunion (e) ; connexions = ligne réservée à l'administrateur (f) ; assistant Administration hors grille et rôles en v1 (g) ; pas de droits par champ (h) → réponse : « Tout acter tel quel (Recommandé) » | (b) → `sd-PC-COLLEGUE` (à chiffrer) ; (a) : trois modes et demande d'accès abandonnés, sans objet pour T5 ; (c) : remplissage partiel du CDC reporté, hors de cette fiche ; (e) : invité réunion par réunion, T5 inchangée sur ce point ; (f) : T13, réglage réservé à l'administrateur, essai (17) ; (h) : pas de droits par champ. |
| **REV-EQ-1** (l. 268) | Connecteur seulement, aucun serveur de coédition fourni | Q-SD-22 et Q-SD-23 confirmées ; Q-SD-17 (serveur fourni) et Q-SD-18 à 21 sans objet. | « on fourni uniquement le connecteur pas de serveur c'est sa la nouvelle direction » (l. 61) | **T13s retirée** ; **T13 réécrite** (Q-SD-23) ; §4.4 : cas (ii), (iv) et (v) clos sans objet ; `STATUS.md:73`, registre, `DEPENDENCIES.md:182`, rangée n° 18 (§3.5, demandes 14 à 17). |
| **REV-EQ-2** (l. 269) | Serveur commun : laisser le choix selon l'infrastructure | Machine dédiée allumée en permanence (démarrage sans le logiciel) ou PC d'un compte qui voit tout ou PC réservé ; remplace R-48 Q-17. | « Avoir les deux cas ou c'est un serveur ou ordinateur spécifique qui reste allumé tout le temps ou alors PC de qqn qui voit tout, ou PC réservé il faut laissé le choix selon l'infrastructure » (l. 73) | `sd-HEBERGE` (à chiffrer) : machine dédiée allumée en permanence où le serveur commun démarre sans le logiciel (aujourd'hui arrêté avec lui, `hosting/service.ts:551`), PC d'un compte qui voit tout, PC réservé ; remplace R-48 Q-17 (`hosting/service.ts:283-300`). |
| **REV-EQ-3** (l. 270) | Serveur physique, VM, cloud ou VPS renseignable | Aucun hébergeur imposé (D-26 gardée). | « alors c'est pas forcément du cloud mais oui il faudrai pouvoir avoir un la possibilité de renseigner un serveur physique, une vm ou un serveur du cloud , ou encore un vps » (l. 74) | `sd-HEBERGE` : serveur physique, VM, cloud ou VPS renseignables (aujourd'hui trois profils « conçu », `sync/service.ts:100-127`) ; aucun hébergeur imposé (D-26). |
| **REV-EQ-4** (l. 271) | Plusieurs PC par personne | Un jeton par PC, retirable ; remplace « un jeton par compte » (CH-97). | « Plusieurs PC par personne » (l. 75) | `sd-JETON-PC` (à chiffrer) : un jeton par PC, retirable ; aujourd'hui l'émission révoque tout autre jeton du compte (`authority.ts:2404-2406`). |
| **REV-EQ-5** (l. 272) | Bloc a à e acté, sauf essai multi-PC impossible aujourd'hui | Essai à deux vrais PC reporté jusqu'au matériel ; UC-42 non « vérifié » (B3 maintenu). | bloc (l. 76) : a réglages techniques du serveur gardés ; b essai à deux vrais PC dès que possible ; c première version allégée et chiffrée des documents en équipe ; d certificat créé depuis le logiciel ; e refus du serveur dans le dossier de récupération → réponse : « juste je n'ai pas la possibilité aujourd'hui d'éffectuer les test avec plusieurs PC ou plusieurs serveur sinon tout le reste est bon » | (a) réglages techniques du serveur gardés : rien à faire ; (b) essai à deux vrais PC reporté, UC-42 non « vérifié » (B3) : §0, §4.3 point 33 ; (c) première version allégée des documents en équipe : livrable du chiffrage (ordre 2) ; (d) `sd-CERT` (à chiffrer ; licence du composant évaluée avant) ; (e) couverture de T1c et de T0r, complétée par `sd-ECRIT-COPIE` (T1c, note v18.1). |
| **REV-DO-3** (l. 316) | Bloc a à g acté | Générer exige de tout voir (PC et serveur, priorité) ; Carla dépose sans régénérer ni archiver (remplace « régénère » de Q-DES-DOC) ; fichier = ligne Documents, dossier = ligne Import ; jamais au nom d'un autre ; boutons absents ; copie temporaire et OneNote illisible signalés. | bloc (l. 161) : Générer exige de tout voir, PC et serveur, en priorité (a) ; Carla dépose sans régénérer ni archiver (b) ; ajouter un fichier = ligne Documents, dossier = ligne Import (c) ; lecture seule sans droit, jamais au nom d'un autre (d) ; boutons absents (e) ; copie temporaire signalée (f) ; OneNote illisible signalé sur demande (g) → réponse : « Tout acter (Recommandé) » | (a) `uc08-REGEN` (cession, §3.5 demande 13) ; au point, avec T3 et `sd-SRV-VERIF` ; (b) T5 (Q-DES-DOC « régénère » remplacé) ; (c) grille, T8 et imports (SEC) ; (d) **`sd-FUITE-PC`** ; (e), (f), (g) `sd-DOC-ECRAN` (à chiffrer). |
| **REV-IA-1** (l. 322) | Laisser le choix | Réglage commun à l'équipe ou PC par PC, au choix de l'administrateur ; secrets dans le coffre de chaque PC. | « laissé le choix » (l. 170) | T13 : le secret de coédition est au point (réglage commun par nature) ; T11 : le mode présence ou coédition reste un réglage d'équipe [P]. |

**Anciennes décisions citées par cette fiche, annotées par la coordination le 2026-10-20** (annotations recopiées
mot pour mot de `docs/DECISIONS.md` à `976bcdce` ; effet [P]) :

| Code (l.) | Annotation de la coordination [D] | Effet dans la fiche [P] |
|---|---|---|
| **D-SD-2** (l. 105) | *Remplacée en partie par REV-DR-9 et REV-DR-10 (2026-10-20) : avec « Modifier, seulement ce qui le concerne », une nouvelle version d'un document lié est permise.* | T5 : le fichier remis à la demande reste ; « lecture seule » suit la grille ; dépôt d'une version d'un document lié : `sd-ECRIT-COPIE`. |
| **D-UC08-ACC** (l. 118) | *Remplacée par REV-DR-12 (a) (2026-10-20) : trois modes et demande d'accès abandonnés, la grille les remplace.* | T5 : plus de trois modes ; règle écrite du §2.10 sans objet tant qu'aucune écriture hors des rôles n'est ouverte ; §4.3 point 27 corrigé. |
| **D-UC08-2** (l. 121) | *Remplacée par REV-DR-9 (2026-10-20) : la grille fait foi partout, plus de lecture seule imposée à part.* | T5 : la lecture seule n'est plus imposée à part ; la grille fait foi. |
| **Q-PART** (l. 158) | *Remplacée par REV-DR-9 (2026-10-20).* | T5 : idem. |
| **Q-COPY** (l. 160) | *Remplacée par REV-DR-6 (2026-10-20).* | T5 : la copie de l'action désignée, en lecture seule, laisse place à la modification depuis son PC (`sd-ECRIT-COPIE`). |
| **Q-VIS** (l. 162) | *Remplacée par REV-DR-12 (a) (2026-10-20) : sans objet, plus de demande d'accès.* | Sans effet sur cette fiche. |
| **Q-ACC-W** (l. 163) | *Remplacée par REV-DR-6 (2026-10-20).* | T5 : l'essai « aucune version depuis une copie partielle » ne vaut plus ; `sd-ECRIT-COPIE`. |
| **Q-RO-IA** (l. 175) | *Reportée par REV-DR-9 pour la v1 (2026-10-20) : l'IA ne travaille pas sur une copie partielle.* | Hors de cette fiche ; en v1, aucun envoi à l'IA d'une copie partielle (message dans `sd-ECRIT-COPIE`). |
| **Q-SD-17** (l. 177) | *Remplacée par Q-SD-22, Q-SD-23 et REV-EQ-1 (2026-10-20) pour le serveur fourni ; la partie connecteur reste.* | T13s retirée ; T13 (connecteur) gardée et réécrite ; T13m gardée. |
| **Q-DES-DOC** (l. 184) | *Le mot « régénère » est remplacé par REV-DO-3 (b) (2026-10-20) : déposer oui ; régénérer seulement si l'on voit tout ce que le modèle reprend (REV-DR-8) ; jamais archiver.* | T5 et `sd-ECRIT-COPIE` : déposer oui, régénérer seulement avec la règle de `uc08-REGEN`, jamais archiver ; §4.3 point 16. |
| **UC08-PERIMETRE** (l. 185) | *Remplacée pour la première version par UC08-SIMPLIFIER* | §4.3 point 27 corrigé (mineur 3 de la relecture de la v18). |
| **UC08-RO-IMPORT** (l. 220) | *Remplacée par REV-DR-9 et REV-DR-11 (2026-10-20) : ligne « Importer et connecteurs ».* | T8 et imports : règle par domaine (REV-DR-11) ; §1.3 undecies. |
| **UC08-SIMPLIFIER** (l. 223) | *Cœur (lecture seule du lecteur partiel avec une exception, liste des reports) remplacé par REV-DR-9 et REV-DR-10 (2026-10-20) ; « boucher toutes les fuites » reste valable, en priorité (REV-DR-7).* | §1.3 undecies ; T5 ; « boucher toutes les fuites » : `sd-FUITE-PC`, `sd-SRV-VERIF`, cession à `uc08-REGEN`. |

### 4.3 Points ouverts [O] : techniques, de coordination ou d'environnement (aucun pour le propriétaire)

1. **Moments A et P-8.** Lecture unique au §1.4 [C] : lignes ouvertes avant la reprise du 2026-10-14 non bloquantes
   (marquées « intégré » par le registre `583f3d9c` pour CH-78 à CH-87 et CH-102) ; « accepté » non
   bloquant. Restent à faire au moment A de chaque tranche : responsables de `core/links.ts`, `core/proposals.ts` (T0n) et
   de `PromoteWizard.tsx` (T4p) ; ordre de `meetings/**` avec les tranches de `uc08-visibilite` (T0m) ; ordre de
   `backup/**` (T3e) ; classement de `connectors/**` et `providers/**` (M, inventaire de T0n, liste des champs saisis) ;
   `hosting/**` (O, T3d) ; ordre de `types.ts` et d'`authority.ts` avec les tranches de `uc08-visibilite`. **v17** : l'ordre
   de `catalog.ts` est fixé par le registre (l. 552) : `ap-T17` → T1c → `uc08-RJ` → `uc08-ACC-1b` → … ; celui de
   `sync/service.ts` (hors de la table du registre) est interne à la fiche : T3a (intégrée) → T3a-f ⇄ T1c, dans l'ordre de
   lancement (§3.2). Si le propriétaire relance un chantier suspendu, P-8 est refaite pour les tranches qui touchent ses
   fichiers.
   **v18.1** (mineur 1 (b) de la relecture de la v18) : à `976bcdce`, la file de `catalog.ts` est `ap-T17` (intégrée
   `bdf95890`) → T1c → `uc08-RJ`, puis les tranches d'UC08 et d'AP « à leur tour » (registre l. 574) ; `uc08-ACC-1b` est
   retirée ; sur `sync/service.ts` : T3a-f (intégrée) → T1c → T1s (point 29) ; sur `documents/service.ts` : ordre demandé
   (§3.5, demande 13).
2. **`STATUS.md`** et T2c : **clos en v17** [V] : la coordination a écrit l'intégration de T2c à la ligne UC-26
   (`STATUS.md:73`, « tranche T2c (D-SD-14 A) intégrée ») ; `STATUS.md:96` ne parlait pas du `.one` trop gros (seulement
   du `.one` illisible, point 6) : rien d'autre à y changer pour T2c.
3. **Bornes d'outils sous D-SD-5** [P]. Aperçu, extraction de texte et conversion gardent leur capacité maximale, dite par
   un message, **sans refuser le document** (T2b, intégrée ; T2c pour le `.one`). La capacité d'un outil de lecture est
   une limite écrite, non une interprétation de la décision.
4. **Vérifications à la source** [O, environnement]. Faits : le 2026-10-19, WebFetch joint `github.com` et
   `hub.docker.com`, mais rend « getaddrinfo ENOTFOUND » pour `helpcenter.onlyoffice.com`, `www.collaboraonline.com`,
   `learn.microsoft.com`, `support.microsoft.com`, `www.gnu.org`, `www.mozilla.org` (§1.3 octies). Après Q-SD-17, le §6
   de la note T12 se répartit ainsi : points 1 et 3 (tarifs des éditions payantes) perdent leur poids (serveur gratuit),
   leurs limites et la présence de WOPI passent à T12b ; point 2 (avis juridique) devient la condition de T13 et T13s ;
   point 4 (Microsoft) passe à T13m ; points 5 et 6 (Windows, hors ligne, essai réel) à T12b, T13 et T13s. Options : (a)
   faire T12b maintenant avec les sources joignables et marquer le reste [S] ou [N], puis compléter depuis un
   environnement qui joint les éditeurs avant T13s ; (b) attendre cet environnement pour T12b. Recommandation [P] : (a) :
   T12b sert d'abord à préparer l'avis juridique, qui porte sur des textes de licence lisibles sur `github.com`.
   **v17** : depuis le conteneur de la session SD, `raw.githubusercontent.com` (par `curl`) et `github.com` (par `curl`
   et WebFetch) répondent ; `api.github.com` refuse (session sans accès à ce dépôt) ; `www.onlyoffice.com` et
   `download.onlyoffice.com` rendent « CONNECT tunnel failed, response 403 » (mandataire). Un verdict ou un effet
   `non établi` de T12b suit la règle du §4.4 (compléter d'abord, sinon question qui expose l'incertitude).
   **v18.1** : `raw.githubusercontent.com` répond toujours (`curl`, 2026-10-23) ; `api.github.com` refuse ; les aides
   « où trouver cette donnée » de T13 sont sourcées ainsi, ou marquées [N] (§3.1, T13).
5. **`migrate` et ses objets** [O, technique] : les valeurs des objets sont recalculées sur l'état local
   (`project-migration.ts:98-127`) ; hors de T0n, essai témoin (xvii-m) ; la coordination nomme le responsable.
6. **`.one` modifié illisible** [O, hors de cette fiche] : `STATUS.md:96` liste encore le « refus répété d'un `.one`
   modifié illisible (UC-26) » parmi les décisions du propriétaire. D-SD-14 A traite la taille, pas un fichier illisible
   de moins de 16 Mio ; T2c ne change rien à ce refus. La coordination garde la ligne de `STATUS.md` ou la pose au
   propriétaire, hors de cette fiche.
7. **Valeurs par défaut** [P], réversibles : `private_template_modes` = `local` seul tant que l'administrateur n'a rien fixé ;
   présence 15 s / 60 s ; seuils de mémoire des essais (48 Mio, 64 Mio) ; fraîcheur de « connecté au point » (15 s) ;
   regroupement des entrées du dossier par méthode, projet et jour.
8. **Écritures d'extensions perdues au réalignement** [O, coordination] (registre l. 426-428 : « d'une extension
   installée (module des extensions : tables ni répliquées ni propres au poste) ») : la liste des champs saisis de T1c
   classe le module selon ce que N déclare ; la coordination nomme qui traite la perte elle-même. Hors de cette fiche.
9. **`meeting_minutes_drafts`** [O, pour C] : `rev + 1` (`meetings/service.ts:1200, 1302`), contraire à R-ECR-2 ; la sonde
   du relecteur de la v11 montre un CONFLICT du brouillon avant deux publications concurrentes. T0r présente le refus ;
   la convergence des brouillons reste hors de cette fiche.
10. **Mode `keep` de T1d** [P, coordination] : **clos en v16** ; la fiche `assistants-projet-admin` v8 ne l'emploie pas
    (O-4 (e)) ; il est retiré de T1d (point 22).
11. **Sortie de la retenue d'une écriture dont le dépôt est refusé** [O, technique, K]. Faits : à la tête comme après
    T3a, une opération dont le contenu reçoit `403 no_write_access` reste à envoyer, avec les suivantes (ordre gardé,
    `sync/service.ts:2714-2723`), tant que le compte n'a aucune écriture qui atteint le projet. Options : (a) la laisser
    retenue jusqu'au retour du droit (tête) ; (b) offrir au journal « verser au dossier de récupération » pour cette
    écriture (geste de T1c, mécanisme commun de T0r) ; (c) la refuser localement après N cycles. Recommandation [P] : (b),
    dans T0r, qui traite déjà les écritures refusées ; (c) écartée (retrait sans le choix de la personne, contraire à
    D-SD-9 A).
12. **Marque `at-return` : rejeu raté compté reçu** [O, technique, K] : même cause que (16i) de T1c (`row || r.ok`,
    `sync/service.ts:2983` ; marque gardée, `:2977-2982`, mais l'échec n'est ni consigné ni compté). Recommandation [P] :
    traiter la marque `at-return` avec la même règle dans T1c (mêmes lignes), si la coordination l'accepte au moment A ;
    T1c n'en dépend pas.
13. **Qui enregistre la version rendue par le serveur de coédition** [O, technique, K et FORMATS]. Faits : le point ne
    rédige aucune opération (il rejoue celles des postes) ; le balayage retire un contenu que rien ne désigne après sept
    jours (`authority.ts:205-210`). Options : (a) le poste qui a ouvert la session enregistre la version, le contenu reçu
    étant tenu par la session au point jusque-là ; (b) tout poste d'un participant peut l'enregistrer, le premier gagne ;
    (c) le point écrit la version lui-même. Recommandation [P] : (a), avec un geste « enregistrer la coédition » offert à
    tout participant qui peut écrire si l'ouvreur ne revient pas ; (c) écartée (un auteur de point n'existe pas dans le
    modèle des opérations).
14. **Secret partagé et certificats** [O, technique, O et K]. Faits : le secret JWT d'ONLYOFFICE est celui de
    l'intégrateur, ici **le point seulement** (§2.14, T13) ; un serveur existant doit faire confiance au certificat du
    point, souvent autosigné ; l'épinglage du certificat du point est **livré pour le transport** du poste
    (`sync/service.ts:668-688`, `:334` ; registre l. 260 ; la question O-3 de `O-hebergement.md:95-96` est close pour
    lui), **pas pour une fenêtre** Electron (§1.3 octies). Restent à établir par T12b puis à concevoir par T13 et T13s :
    où l'administrateur règle le secret côté point ; comment le serveur existant accepte le certificat du point (réglage
    du serveur [N]) ; comment la fenêtre d'éditeur applique l'empreinte épinglée (partition de la fenêtre).
    **v18.1** : T13s retirée ; reste pour T13 : le réglage du secret au point, et le certificat du point accepté par
    le serveur de l'organisation (aide « où trouver cette donnée », condition affichée : §3.1, T13 (b)).
15. **UC-26 et R-02 face à Q-SD-17** [C, coordination]. `docs/USE_CASES.md:49` dit « la modification d'un fichier reste
    faite dans l'éditeur du poste (pas d'édition intégrée demandée) ». Lecture [C] : Q-SD-17, postérieure et explicite,
    demande « quelque chose intégré à l'outil » **pour la coédition** ; l'ouverture ordinaire reste celle de l'éditeur du
    poste ; l'éditeur du serveur ne s'ouvre qu'en mode `coedition` choisi par l'administrateur. La coordination annote
    `USE_CASES.md:49` à l'intégration de T13. Ce n'est pas une question au propriétaire : sa réponse vise ce cas.
    **v18.1** : depuis Q-SD-22, plus rien n'est « intégré à l'outil » pour la coédition : l'éditeur du serveur de
    l'organisation ne s'ouvre qu'en mode `coedition` ; l'annotation de `USE_CASES.md:49` à l'intégration de T13 reste.
16. **Q-DES-W et documents liés à une action** [O, coordination avec `uc08-visibilite`] : « modifie les champs […] mais ne
    supprime ni ne crée » ; D-UC08-ACC couvre « l'action et les documents qui lui sont liés ». Savoir si enregistrer une
    nouvelle version d'un document lié est « modifier » relève de la fiche `uc08-visibilite` (responsable de D-UC08-ACC) ;
    T5 applique sa lecture au moment A, sans règle propre ici. **Fait nouveau, relevé par la v17 sans être appliqué** [D,
    `DECISIONS.md:184`, 2026-10-20], Q-DES-DOC : « (b) : sur un document lié à une action où elle est désignée, une
    personne qui a le droit de modifier cette action modifie les champs et l'état du document et en dépose ou régénère
    une nouvelle version, sans l'archiver ni le supprimer ; les versions précédentes restent. » Son effet sur T5 et sur la
    règle du §2.10 (`accountWritesInProject` complétée par la tranche qui ouvre ce chemin) est à écrire à la prochaine
    révision de la fiche [O].
    **v18.1** : écrit (§1.3 undecies) : « régénère » est remplacé par REV-DO-3 (b) (`DECISIONS.md:184`) ; avec REV-DR-10,
    le dépôt d'une version d'un document lié est une écriture par la grille (sans objet pour la règle du §2.10) ; T5 est
    réécrite à son moment A.
17. **Diffusion et marques dans l'installateur** [O, coordination] : la rangée n° 10 du tableau de
    `docs/juridique/POINTS_A_VALIDER_LICENCE.md` (« Composants tiers », ligne 52 du fichier) vise l'attribution des
    licences MIT et des composants de Chromium et demande une « règle pour toute dépendance future distribuée » ; la
    rangée nouvelle de T12b (n° 18) porte le serveur de coédition et y renvoie, ainsi qu'à la rangée n° 12 (« Mises à jour
    et sécurité », ligne 54, règlement (UE) 2024/2847). Le doublon de la rangée n° 17 (lignes 59 et 60 du fichier) est à
    corriger par la coordination. Règle du dépôt : « Copyleft fort (GPL/AGPL) exclu des composants distribués sans
    décision explicite » (`DEPENDENCIES.md:166-167`) ; précédent R-FONC002-ONE (`DECISIONS.md:79`), sans extension aux
    autres composants MPL ; contrôles de construction à étendre (COORD, T13s) : ils ne voient aujourd'hui ni ne refusent un
    serveur copié par `extraResources` (§1.3 octies, ajouts de la v16).
    **v18.1** : doublon corrigé (rangée « Fichiers d'essai tiers » n° 19, `POINTS_A_VALIDER_LICENCE.md:61`) ; la rangée
    n° 18 est sans objet pour le produit, sauf le lien entre le connecteur et un serveur AGPL (§3.5, demande 17).
18. **Clos, sans objet (v18.1 : T13s retirée).** **Voie réseau du serveur fourni** [O, technique, K, O, COORD]. Faits : l'éditeur se charge dans la fenêtre de chaque
    participant depuis le serveur de documents [V, §1.3 octies] ; le point écoute la boucle locale par défaut et exige
    HTTPS pour toute autre adresse (`hosting/service.ts:348-351`). Options : (a) relais par le point (serveur sur la
    boucle locale ; une adresse, un certificat déjà épinglé ; contrôle du jeton de session à chaque requête) ; (b) écoute
    réseau du serveur en HTTPS dès qu'un second poste coédite (second port, second certificat, pare-feu). Recommandation
    [P] : (a), retenue par la fiche (§2.14, T13s) ; (b) en repli si T12b établit le relais impossible. **Sous WSL 2**
    [V, §1.3 octies] : en NAT, le relais joint le serveur par `localhost`, mais le sens serveur → point passe par l'adresse
    de l'hôte (HTTPS, pare-feu de l'interface virtuelle) ; le mode « mirrored » n'existe que sous Windows 11 22H2 ou plus
    récent. Question technique, pas une question au propriétaire ; ce qui en dépend du propriétaire (un serveur qui ne
    tourne que sous condition) est le cas (ii) du §4.4.
19. **Clos, sans objet (v18.1).** **Avertissement de nouvelle version du serveur fourni** [O, technique, O] : le produit ne fait aucun appel réseau
    d'office (`electron-builder.yml:74-76`) ; la vérification d'une version plus récente est facultative et déclenchée
    par l'administrateur (T13s, essai (6)).
20. **Information donnée au propriétaire sur Word de bureau** [O, coordination]. Q-SD-17 (4) rapporte que le
    propriétaire a été informé, avant de répondre, que la coédition simultanée dans Word de bureau « passe par le nuage
    de Microsoft ». Les extraits lus [S, §1.3 octies] disent « OneDrive ou SharePoint », et SharePoint Server **sur site**
    permet aussi la coédition dans Word de bureau. La coordination signale au propriétaire que cette information était en
    partie inexacte ; la fiche ne décide rien et ne change aucune tranche (Word de bureau reste hors de T11 et de T13 ;
    SharePoint Server entre dans la vérification de T13m). Ce n'est pas une question : la réponse du propriétaire ne
    portait pas sur Word de bureau.
    **v18.1 : clos** : la coordination a donné au propriétaire l'information corrigée
    (`docs/revue/equipe-2026-10-20.md:233-235`).
21. **Clos, sans objet (v18.1 : aucun serveur fourni).** **Correctifs de sécurité du serveur fourni** [O, technique et
    juridique, COORD, O] : le produit n'a pas de mise à jour
    automatique (H-05, `DECISIONS.md:65` ; ADR-0009) ; un correctif du serveur parvient soit par un nouvel installateur de
    Project OS, soit par le paquet de l'éditeur installé par l'administrateur (version divergente) ; T12b section 5 les
    compare ; la rangée n° 12 du tableau juridique porte la question des obligations ; T13s applique la voie retenue.
    **Qui tranche** (v17, mineur 7 de la relecture de la v16) [P] : (α), un nouvel installateur de Project OS qui porte
    la version corrigée, est la **voie par défaut**, conforme à H-05 (« sans mise à jour automatique ») et à R-05
    (« mises à jour manuelles confirmés », `DECISIONS.md:65`) ; T13s la suit sans autre décision. Retenir (β) change la
    politique de mises à jour confirmée par le propriétaire (la version qui tourne n'est plus celle de l'installateur) :
    la coordination revient alors vers le propriétaire, **cas (v)** du §4.4, comme pour le cas (iv) ; T13s n'est
    construite avec (β) qu'après sa réponse.
22. **Demandes O-4 (e) et (f) d'`assistants-projet-admin`** [C, transmises au moment A d'`ap-T0`, registre l. 567-568 à
    `28479a52` (l. 540-541 à `52339cf8` ; référence corrigée en v17.1, mineur 6 (c) de la relecture de la v17)] :
    reprises (T1d : `recoverableStation` jamais employé par cette fiche-là, mode `keep` retiré ; T0n : relevés futurs
    d'`askPropose` et de `publish.ts` à l'inventaire).
23. **Entrée `sd-T2c` du registre élargie** [O, coordination] : `core/formats/pieces.ts`, `docs/formats/MATRICE.md`,
    `docs/guide/08-documents-modeles.md` ; déjà nommés à `28479a52` (l. 513-516) ; demande au §3.5 (point 2).
    **Clos (v18.1)** : demande répondue (registre l. 669-674).
24. **`setArchived` et une copie `.one` modifiée** [O, coordination puis FORMATS] : jamais relue à l'archivage
    (`documents/service.ts:2256-2261`, `:2266`) ; une modification OneNote non relevée reste hors des versions. À garder
    dans les points ouverts de la coordination (§3.5, point 3) ; aucune tranche de cette fiche ne la traite encore.
    **Inscrit (v18.1)** : `docs/STATUS.md:97`.
25. **`docs/formats/LECTEUR_ONE.md:11`** [O, coordination] : texte du constructeur de T2c à ajouter (§3.5, point 1).
    **Clos (v18.1)** : fait.
26. **Guide 08, l. 82-83** [O, coordination] : phrase qui surestime le refus « copie trop volumineuse » ; texte proposé
    au §3.5 (point 5) ; hors de T3a-f (`docs/guide/**`, file d'UC08).
    **Clos (v18.1)** : fait.
27. **Q-RO-SH (a) et UC08-PERIMETRE** [O, coordination avec `uc08-visibilite` ; relevé par la v17.1, mineur 1 de la
    relecture de la v17, **sans rien décider**]. Fait [D, `DECISIONS.md:183`, 2026-10-20] : « (a) : un rédacteur de
    réunion à portée partielle dont les rôles permettent de partager les enregistrements du projet partage la
    transcription ou l'audio de sa réunion, demande l'autorisation, arrête le partage et en supprime les copies, selon
    ses rôles ; le partage reste soumis à l'autorisation du responsable de l'espace. Un compte dont les rôles ne
    permettent pas ce partage reste refusé. » Fait [D, `DECISIONS.md:185`] : UC08-PERIMETRE « Tout garder ». Effets lus :
    - **T3a** (dépôt, intégrée) : **sans effet** [V au code] : `recordingShares.publish` est une méthode d'écriture qui vise
      le projet (`catalog.ts:446`) ; `accountWritesInProject` (`access/service.ts:699-708`) accepte le dépôt de tout compte
      actif qui tient, par ses rôles, une permission d'écriture atteignant le projet (portée espace, projet, type ou objet),
      sans lire la lecture seule d'un compte partiel (règle pure de `uc08-RO-1`, `partial-write.ts`, encore sans appelant
      dans le dépôt) ; le contenu partagé par ce rédacteur est donc déposé ; la décision passe « selon ses rôles », pas
      hors des rôles : la règle écrite du §2.10 ne s'applique pas. **À surveiller** [O] : si une tranche d'`uc08-visibilite`
      (`uc08-RO-2`, après Q-RO-SH, registre l. 536) fait appliquer la lecture seule partielle au dépôt, elle garde
      l'exception de Q-RO-SH (a) et ajoute un cas à l'essai (3) de T3a, comme le §2.10 le demande pour D-UC08-ACC ;
    - **T5** (lecture d'un compte partiel) : effet **à lire au moment A de T5** [H] : sa règle (« contenu désigné par une
      ligne d'un objet qu'il lit ») sert la transcription partagée à un lecteur partiel s'il lit l'objet qui la désigne ;
      qui lit un partage, et ce que deviennent les copies « supprimées » sur les postes, relèvent de la fiche
      `uc08-visibilite` et du module des enregistrements (D-UC08-2, Q-RO-SH), pas d'une règle propre à cette fiche ;
    - **UC08-PERIMETRE** (corrigé en v18.1, mineur 3 de la relecture de la v18) : la v17.1 écrivait « les tranches de la
      personne désignée (D-UC08-ACC) seront construites, sans report » ; c'est faux pour la première version :
      UC08-PERIMETRE porte « *Remplacée pour la première version par UC08-SIMPLIFIER* » (`DECISIONS.md:185`), qui
      reportait les documents liés et les trois modes de désignation (`uc08-ACC-1b`, `-3` et `-4` retirées des files,
      registre à `976bcdce`, l. 574, 576, 581) ; puis la revue a remplacé D-UC08-ACC par REV-DR-12 (a) (trois modes
      abandonnés) et le cœur d'UC08-SIMPLIFIER par REV-DR-9 et REV-DR-10. La règle écrite du §2.10 est sans objet tant
      qu'aucune écriture hors des rôles n'est ouverte ; aucune tranche prête n'en dépend.
    Aucune question au propriétaire : les deux décisions sont prises ; leur effet sur T5 et sur le §2.10 sera écrit avec
    celui de Q-DES-DOC (b) (point 16) à la prochaine révision de la fiche. **v18.1** : écrit au §1.3 undecies.
28. **Clos (v18.1)** : les deux faits ont été posés au propriétaire par la session SD (Q-SD-20 pour (a), Q-SD-21 pour
    (b), options recommandées ; §4.2 ter), après relecture du passage élidé de Q-SD-18 (`DECISIONS.md:206` : il ne
    parlait pas des limites), puis rendus sans objet par Q-SD-22 et REV-EQ-1 ; défaut majeur de la relecture de la v18.
    Texte de la v18, historique, sans la phrase que la relecture visait : **Portée de Q-SD-19 face à deux faits de
    T12b** [O, coordination ; v18, relevé sans rien décider]. (a) **« Une
    fois »** : l'option retenue dit que « l'écran explique l'action à faire une fois par un administrateur » ; par
    l'installateur Windows d'ONLYOFFICE, l'élévation revient **à chaque mise à jour** (`COEDITION_SERVEUR_FOURNI.md:239`,
    `:360`), et la voie (α) des correctifs passe par un nouvel installateur ; sous WSL 2, l'activation se fait une fois
    (import d'une distribution sans droits ensuite : [H], `:213-214`). La voie WSL 2 reste dans la lettre de la réponse ;
    si T13s-O retient la voie native, l'action n'est plus « à faire une fois » : la coordination le dit au propriétaire
    avant de construire T13s-O dans cette voie [P]. (b) **Limites gratuites** : les deux lignes « Limites gratuites » de
    T12b rendent `restreignent le choix` (« up to 20 recommended » ; « suitable for home use », `:453`, `:455`) ; la
    réponse citée (`DECISIONS.md:201-202`) n'en parle pas, et la question de Q-SD-18 y est élidée (« […] ») ; T13s affiche
    déjà ces limites avant l'installation (son contenu ; option (e) préparée au §4.4) ; si la question posée ne portait
    pas sur elles, la session SD pose la question de suivi (v18.1 : posée, Q-SD-21). Aucune tranche prête n'en dépend (T13s attend l'avis juridique et T13).
29. **Boucle d'envoi bornée à 2000 écritures de tous comptes** [O, technique, K ; v18, observation H1 de la relecture
    hostile de T3a-f ; demande 11 du §3.5]. Faits : la boucle d'envoi lit les 2000 premières écritures en attente du
    nœud, tous comptes (`sync/service.ts:2669`), puis n'en garde que celles du titulaire (`:2670`) ; `rows` ne sert qu'à
    `mine`, lu `:2691` et `:2709` [V, `sed -n`, `awk`] ; sonde S3 du relecteur [V du relecteur, `relecture-t3af/sonde-S3.out`] :
    avec 2000 écritures en attente d'un autre compte placées avant celle du titulaire, celle-ci n'est **jamais envoyée**
    (« 0 opération(s) envoyée(s) », état `pending`) et le bilan la compte parmi « … en attente (autre compte ou ancien
    nœud) » (`:3094`) ; avec 1999, elle part. Effet : envoi bloqué sans motif dit, sur un poste à plusieurs comptes sous
    un seul jeton ; aucune donnée perdue. Défaut préexistant (T3a-f ne touche pas ces lignes ; sa propre borne
    `LIMIT 2000` est la même, son mineur 2). Options : (a) lire les seules écritures en attente du titulaire
    (`… AND account_id = ? …`) avant la borne ; le décompte des autres comptes reste la requête de `:3029` ; (b) lire
    tous comptes par pages, sans borne ; (c) laisser en l'état et écrire la limite. Recommandation [P] : (a), dans une
    tranche courte (nom proposé : **T1s**, « envoi du titulaire » ; K, zone SD ; `sync/service.ts` et un essai `sync*`),
    après T1c sur `sync/service.ts` (même région des résultats d'envoi), ou dans T1c si la coordination l'accepte à son
    moment A (comme le point 12) ; essai capable d'échouer : 2000 écritures en attente d'un autre compte avant celle du
    titulaire : rouge à la tête (« 0 opération(s) envoyée(s) »), vert après ; ordre des écritures du titulaire gardé ;
    aucune écriture d'un autre compte envoyée sous ce jeton. Estimation [H] : S, 1 à 2 cycles (une requête, un essai,
    une mutation, une relecture) ; hors du total du §6 tant que la coordination n'en fait pas une tranche.
    **v18.1** : lignes à `976bcdce` (`:2669`, `:2670`, `:2691`, `:2709`, `:3029`, `:3094`) ; sur la branche SD, avec T1c
    partielle, `:2675-2676` et `:3137` [V] ; demande 11 sans réponse écrite : gardée.

30. **`sd-FUITE-PC` : modification d'origine inconnue** [O, technique, SD ; v18.1]. Faits : la marque d'ouverture
    (§3.1, `sd-FUITE-PC` (b)) dit qui a ouvert la copie de travail par le logiciel ; une copie modifiée hors du logiciel
    (système de fichiers, session Windows partagée) ou avant la migration n'a pas de marque. Options : (a) le relevé
    automatique n'enregistre rien ; seul le geste explicite « Enregistrer comme nouvelle version » d'un compte qui peut
    écrire l'enregistre, **à son nom**, avec la note « modification faite hors de l'application, d'origine inconnue »
    (un dépôt, UC08-RELIRE-DOC) ; (b) jamais enregistrée : mise de côté (fichier gardé à côté, copie rétablie depuis la
    dernière version) ; (c) enregistrée au nom du dernier compte qui a ouvert la copie. Recommandation [P] : (a) ; (b) en
    complément si personne ne veut l'enregistrer ; (c) écartée (au nom d'un autre si un autre compte a modifié le fichier
    hors du logiciel). Si la relecture juge que (a) tranche une question métier (« jamais au nom d'un autre »), la
    session SD la pose au propriétaire avant le moment A de `sd-FUITE-PC`.
31. **REV-EQ-5 (e), « rien n'est appliqué sans le serveur »** [O, lecture ; SD ; v18.1]. Lecture [C] : rien n'est
    appliqué **au point, donc à l'équipe,** sans son acceptation ; sur le poste, une écriture refusée reste visible
    jusqu'à l'arbitrage (R-ECR-7b) et gardée au dossier de récupération (T0r, D-SD-9 A) (T1c, note v18.1). À confirmer
    au chiffrage de `sd-ECRIT-COPIE` ; si le chiffrage montre qu'il faudrait aussi la retirer du poste avant
    l'acceptation, la session pose la question au propriétaire.
32. **Marque « intégré » de `sd-T3a-f`** [O, coordination ; v18.1] : fusion faite (`fdb6bc69`), registre « prévu »
    (l. 323) : demande 12 ; condition de livraison de T1c (O-20).
33. **Essai à deux vrais PC reporté** [O, propriétaire : matériel ; v18.1] : REV-EQ-5 (b) ; UC-42 n'est pas « vérifié »
    (B3 maintenu) ; les tranches de cette fiche se vérifient sur PC simulés et sur Windows loué ; aucune n'est dite
    « vérifiée » pour UC-42 avant cet essai.

La v9 avait aussi deux points désormais retirés : la « lecture [C] » de D-SD-12 B (remplacée par D-SD-15, tranchée B) et
les replis des sondes de départ de T0n (résultats attendus fixés : (xvii), pc3-close, A5). La v11 avait trois questions au
propriétaire (D-SD-14, D-SD-15, D-SD-16), tranchées le 19 octobre (§4.2).

### 4.4 Questions au propriétaire : aucune en attente ; cas (ii), (iv) et (v) clos sans objet (Q-SD-22, REV-EQ-1)

**v18.1** : **aucune question en attente**. Le défaut majeur de la relecture de la v18 (cas (ii) compté comme
entièrement répondu) a été réglé par les questions de suivi **Q-SD-20** (administrateur à chaque mise à jour) et
**Q-SD-21** (limites des versions gratuites), posées par la session SD et répondues par l'option recommandée, puis rendu
**sans objet** par **Q-SD-22** (« juste un connecteur ») et **REV-EQ-1** (§4.2 ter, §4.2 quater). Les cas **(ii)**,
**(iv)** (forme hors de l'installateur) et **(v)** (voie des correctifs) sont **clos, sans objet** : aucun serveur n'est
fourni. Restent écrits : **(i)**, réduit à « si l'avis juridique conclut que le connecteur vers un serveur AGPL change la
licence du produit » (la coordination reviendrait alors vers le propriétaire pour T13) ; **(iii)**, si T13m ferme toute
voie Microsoft 365. Le §4.3 point 30 (`sd-FUITE-PC`, origine inconnue) deviendrait une question si la relecture le
juge métier. Le texte qui suit (v18 et avant) est historique.

**v18** : le cas (ii) a été **posé** le 2026-10-20 par la session SD, pour les deux serveurs, après la conclusion de T12b
(verdicts `non établi`), et **répondu** : Q-SD-18 (« Décider sans essai ») et Q-SD-19 (« Garder les deux, condition
affichée (Recommandé) »), citées au §4.2 ter. **Plus aucune question n'est en attente sur ce cas.** Les cas (iv) et (v)
restent **préparés, non posés** ; les cas (i) et (iii) restent écrits. Le texte qui suit garde la préparation du cas
(ii) telle qu'elle était, pour l'historique ; deux faits relevés sans rien décider sont au §4.3 point 28.

**Q-SD-17 est tranchée** (§4.2 bis). La question préparée par la v13 (Microsoft 365 parmi les services de D-SD-7) est
close par la réponse du propriétaire, plus large : serveur libre fourni, au choix de l'administrateur entre ONLYOFFICE et
Collabora ; connecteur vers un serveur existant ; Microsoft 365 gardé, à vérifier. La v13 citait à tort le « §8 » de la
note T12 pour « présente la conséquence au propriétaire sans la décider » : l'énoncé est au §5 de la note (l. 154 et
156-159), qui dit aussi « Aucune décision du propriétaire n'est demandée à ce stade ». La v13 préparait néanmoins la question parce que la
note annonçait un effet possible sur D-SD-7 et qu'aucune tranche n'en dépendait ; le propriétaire y a répondu le soir
même (annexe H, mineur 5 : référence corrigée ici).

Ce qui n'est **pas** une question au propriétaire :
- l'**avis juridique** sur la diffusion d'un serveur AGPL ou MPL avec un produit propriétaire (D-16, D-29) : c'est une
  **condition humaine** de T13 et T13s (T13m n'en dépend que par T13), préparée par T12b (dossier au tableau
  `docs/juridique/`) ;
- la mémoire, la taille de l'installateur, la voie réseau (relais ou écoute réseau, §4.3 point 18), les réglages de WSL
  2 : questions techniques, établies par T12b et conçues par T13s ; **mais** si un serveur ne tourne pas gratuitement sur
  un point courant sans condition, ce que devient « au choix de l'admin » revient au propriétaire (cas (ii) ci-dessous ;
  v18 : posé et répondu, condition affichée) ;
- la faisabilité de **F2a** (paquet dans l'installateur) : question technique et juridique, établie par T12b et l'avis ;
- les vérifications à la source (§4.3 point 4) : environnement.

**La forme de diffusion n'est pas une question purement technique.** F2a applique la lettre de Q-SD-17 (« intégré à
l'outil dans l'installeur ») ; **F1** (téléchargement chez l'éditeur au moment de l'installation) et **F2b**
(installateur compagnon) **s'en écartent**. La lecture de la coordination est « à confirmer par le propriétaire au
besoin » : la coordination ne fixe donc pas seule le sens de « dans l'installeur ». Tant que F2a reste possible, rien
n'est demandé ; si elle tombe, c'est le cas (iv) ci-dessous.

**« Les deux, au choix de l'admin » n'est pas non plus une question purement technique** (relecture de la v15, majeur).
Le propriétaire a demandé que l'administrateur choisisse entre ONLYOFFICE et Collabora, et que cela reste gratuit. Si un
des deux serveurs ne tourne pas gratuitement sur un point courant (poste Windows 10 ou 11 qui fait tourner l'application,
installateur par utilisateur, sans Docker Desktop payant ; WSL 2 et ses droits compris), le choix de l'administrateur se
restreint ou se conditionne : la coordination ne fixe pas seule ce que devient alors « au choix de l'admin ». T12b donne
un verdict par serveur (section 10) ; un verdict autre que `oui` ouvre le cas (ii) **pour ce serveur**, et la sous-tranche
de T13s qui le fournit n'est pas construite avant la réponse du propriétaire. Les faits relus par la v16 rendent ce cas
probable pour les deux serveurs [H, §1.3 octies, ajouts de la v16], sans l'établir. **v18** : T12b a rendu `non établi`
pour les deux ; le cas a été posé et répondu (§4.2 ter).

**Quand la coordination reviendrait vers le propriétaire** (la lecture de Q-SD-17 est « à confirmer par le propriétaire au
besoin ») : (i) si l'avis juridique écarte toutes les formes de diffusion pour un serveur ou pour les deux ; **(ii) si T12b
conclut, pour un serveur ou pour les deux, qu'il ne tourne pas gratuitement sur un point courant sans condition (verdict
`sous condition`, `non` ou `non établi`, section 10 de T12b), ou que les limites de son édition gratuite restreignent le
choix ou ne sont pas établies (ligne « Limites gratuites », v17) — posé et répondu le 2026-10-20 (§4.2 ter)** ; (iii)
si T13m ferme toute voie Microsoft 365 pour une organisation cliente ; **(iv) si T12b ou l'avis juridique ne retient,
pour un serveur ou pour les deux, qu'une forme hors
de l'installateur de Project OS (F1 ou F2b)** ; **(v) si T12b, l'avis juridique (rangée n° 12) ou la conception de T13s
conduit à retenir la voie (β) des correctifs de sécurité** (paquet de l'éditeur installé par l'administrateur) au lieu de
(α), voie par défaut conforme à H-05 et R-05 (v17). Chaque cas serait alors posé en langage simple, avec un exemple, des
options et une recommandation. Si plusieurs cas se présentent à la fois, ils sont posés ensemble, dans un seul message,
serveur par serveur. Les questions préparées des cas (iv) et (v) ci-dessous **ne sont pas posées** ; celle du cas (ii)
l'a été (v18).

**Verdict `non établi`** (v17, mineur 5 de la relecture de la v16) [P] : un verdict (ou un effet des limites) `non établi`
ouvre le cas (ii), mais la question ne part pas telle quelle. La coordination (la session SD) **complète d'abord
l'évaluation** si un environnement qui joint les éditeurs le permet (§4.3 point 4) : le verdict devient alors `oui`,
`sous condition` ou `non`, et la question n'est posée que s'il n'est pas `oui`. Sinon, elle pose la question **en exposant
l'incertitude**, avec la variante « on n'a pas pu vérifier que… » ci-dessous, et dit ce qui reste à vérifier ; elle ne
présente jamais un fait non établi comme un constat. **v18** : pour le cas (ii), la question est partie en exposant
l'incertitude, et le propriétaire a répondu « Décider sans essai » (Q-SD-18) : il n'y a pas d'évaluation à compléter
avant la décision de ce cas.

**Question préparée pour le cas (ii)** (historique : **posée le 2026-10-20 et répondue**, §4.2 ter ; la réponse retient
l'option (a), « condition affichée » ; préparation gardée telle qu'elle était : non posée ; posée seulement pour le ou
les serveurs dont le verdict n'est pas `oui` ou dont les limites gratuites restreignent le choix, recommandation à
confirmer par la conclusion de T12b) :
- *Question* : le serveur de coédition « X » ne fonctionne pas tel quel sur un PC Windows ordinaire qui héberge le point
  d'équipe. Que préférez-vous ?
  - *variante pour un verdict `non établi`* (v17) : « On n'a pas pu vérifier que le serveur de coédition « X » fonctionne
    tel quel sur un PC Windows ordinaire qui héberge le point d'équipe (raison : … ; ce qui reste à vérifier : …). Que
    préférez-vous, en attendant ou si la vérification échoue ? » ;
  - *variante pour les limites gratuites* (v17) : « La version gratuite du serveur « X » est limitée par son éditeur
    (…). Que préférez-vous ? » (même règle « on n'a pas pu vérifier que… » si les limites ne sont pas établies).
- *Exemple* : Collabora ne s'installe pas directement sous Windows : il lui faut le « Linux intégré à Windows » (WSL 2),
  que seul un compte administrateur du PC peut activer, une fois, et qui exige que la virtualisation soit activée dans le
  PC. Sur un PC où le service informatique ne l'a pas activé, l'administrateur de l'équipe ne pourrait pas choisir
  Collabora ; il pourrait toujours choisir ONLYOFFICE si celui-ci fonctionne.
- *Exemple pour les limites gratuites* (v17) : la version gratuite de Collabora (CODE) est présentée par son éditeur comme
  faite « pour un usage domestique » ; une ancienne bannière parlait de 10 documents ouverts et 20 connexions à la fois.
  Si c'est la limite de la version livrée, une équipe de 25 personnes qui ouvre le compte rendu en réunion ne pourrait
  pas toutes s'y connecter en même temps. Pour sa version gratuite, ONLYOFFICE recommande au plus 20 utilisateurs
  connectés en même temps (« up to 20 recommended », v17.1).
- *Options* : (a) garder « X » au choix, avec une condition affichée : l'écran explique l'action à faire une fois (par
  exemple activer WSL 2 avec un compte administrateur) et refuse l'installation tant qu'elle n'est pas faite ; (b) proposer
  « X » seulement quand le point est installé sur une machine à part (serveur Linux, conteneur), pas sur un PC Windows
  ordinaire ; (c) ne pas fournir « X » : l'autre serveur reste fourni, et une organisation qui a déjà « X » s'y branche par
  le connecteur ; (d) si aucun des deux ne fonctionne sur un PC ordinaire : ne fournir aucun serveur, seulement le
  connecteur vers un serveur existant et la présence en direct ; **(e) pour les limites gratuites** (v17) : fournir
  « X » dans sa version gratuite, ses limites écrites à l'écran de l'administrateur au moment du choix, et dire qu'une
  organisation qui en a besoin peut brancher une version payante ou son propre serveur par le connecteur.
- *Recommandation* [P, provisoire] : (a), parce qu'elle garde les deux serveurs au choix de l'administrateur et reste
  gratuite, en disant honnêtement ce qu'il faut faire une fois ; à revoir selon T12b (si la condition est Windows Server
  ou une édition payante, (b) ou (c)). Pour les limites gratuites : (e), qui garde le choix et la gratuité sans cacher la
  limite ; à revoir si T12b établit une limite qui rend le serveur inutilisable pour une équipe ordinaire.

**Question préparée pour le cas (iv)** (non posée ; posée seulement si le cas se présente, recommandation à confirmer
par la conclusion de T12b) :
- *Question* : le serveur de coédition ne peut pas être mis dans le fichier d'installation de Project OS. Comment
  préférez-vous qu'il soit fourni ?
- *Exemple* : l'administrateur installe Project OS sur le poste qui héberge le point d'équipe. Avec l'option (a), une case
  « Installer aussi le serveur de coédition ONLYOFFICE » le fait télécharger chez son éditeur pendant l'installation
  (plusieurs centaines de Mo ; un poste sans Internet ne peut pas l'installer ainsi). Avec l'option (b), il reçoit, à côté
  de l'installateur de Project OS, un second fichier « Serveur de coédition » à lancer sur ce même poste (sans Internet si
  T12b l'établit).
- *Options* : (a) téléchargé chez l'éditeur au moment de l'installation (F1) ; (b) livré dans un second fichier
  d'installation, fourni avec Project OS (F2b) ; (c) pas de serveur fourni : seulement le connecteur vers un serveur
  existant et la présence en direct.
- *Recommandation* [P, provisoire] : (b), parce qu'elle reste « fournie avec » le produit et peut marcher sans accès à
  Internet ; à revoir selon la conclusion de T12b (installation hors ligne, dont l'installateur « Prerequisites »
  d'ONLYOFFICE, §1.3 nonies) et l'avis juridique.

**Question préparée pour le cas (v)** (v17 ; non posée ; posée seulement si la voie (β) est proposée pour les
correctifs de sécurité du serveur fourni) :
- *Question* : une faille de sécurité est corrigée dans le serveur de coédition fourni. Comment la correction doit-elle
  arriver sur le poste qui héberge le point d'équipe ?
- *Exemple* : ONLYOFFICE publie une version corrigée. Avec (a), il faut attendre une nouvelle version de l'installateur
  de Project OS, que l'administrateur installe à la main, comme aujourd'hui pour le produit. Avec (b), l'administrateur
  installe lui-même la mise à jour de l'éditeur, plus tôt ; mais la version du serveur ne suit plus celle de Project OS :
  c'est à lui de la suivre (surveiller les correctifs de l'éditeur, installer chacun avec un compte administrateur du
  PC), et Project OS ne peut plus garantir que cette version marche avec lui (v17.1).
- *Options* : (a) seulement par un nouvel installateur de Project OS (voie par défaut, mises à jour manuelles déjà
  décidées) ; (b) aussi par le paquet de l'éditeur, installé par l'administrateur.
- *Recommandation* [P, provisoire] : (a), conforme à la politique de mises à jour déjà décidée ; à revoir si T12b ou
  l'avis juridique (rangée n° 12) montre que (a) laisse une faille ouverte trop longtemps.

---

## 5. Risques

| Risque | Effet | Parade |
|---|---|---|
| **`requireRev` rejoué au point et à la réception sur la ligne `projects`** | Écritures suivantes d'un poste refusées, écritures acceptées qui échouent à la réception | `pointParams` au point, `rev = params.rev + 1` à la réception, port au retour (T0p, T0n ; essais (xvii)) |
| **Clés étrangères des documents vers des modèles absents** | État réduit non servi, réalignement refusé, espace qui ne s'ouvre plus | `documents.0005` dès T3 ; essais T3 (1b), T4 (grant-fk), T4p (12) |
| **Opération hôte d'une méthode désignante** | Hôte capté en plus des désignées, ou laissé « local » au journal ; archivage jamais envoyé (P31-6) | Raison `designating`, une seule transaction (T0 (4), (12) ; T3 (19b), (30)) |
| **Valeur du point dans le dossier de récupération** | Titre d'un objet, nom d'un projet, prérequis d'un jalon, instantané d'une référence ou valeur lue dans un document, d'un projet perdu, gardés et exportables (R-48) ; les écrans renvoient le titre et le nom en place à chaque modification (`ItemEditor.tsx:174`, `ProjectSheet.tsx:47`) | Liste blanche des champs saisis, méthode par méthode, **et seules les clés réellement écrites** (`sync_ops.changes`, `before` ≠ `after` ; `before` jamais versé) ; champs `pinnedFields` et `pointFields` exclus par essai de structure ; noms en place lus à l'affichage (T1c (16b), (16b-src), (16c), (20) ; T0n (rf-pin)) |
| **Ligne figée écrite avant l'acceptation du point** | Décision de jalon, clôture, référence ou compte rendu refusés au point mais impossibles à retirer ; **même numéro désignant deux références différentes, en silence** (aucun refus ni `receivedFailed`, sonde du relecteur de la v11) ; compte rendu publié en concurrence : refus au point et deux `receivedFailed` | R-ECR-5 selon D-SD-16 A (T0j, T0m-p) : rien d'écrit avant le retour, numéro et sections portés à la réception ; essais A5b (lignes comparées, pas des compteurs), A5c, pc3-close, T0m-p (p1) à (p4) ; en attendant, aucun port ne tente de suppression (T0n (xvii-h), T0r (pc9)) |
| **Méthode de Documents captée par erreur dès T3** | Modèles répliqués en partie avant T4 ; marques « vue » et « avertissement confirmé » posées sur un autre poste | Classement complet des méthodes `documents.*`, `stationMethods` (T3 (25d), (25e)) |
| **Effet d'une écriture `local` ou renvoyable perdu au réalignement d'un projet gardé** | Travail retiré sans le choix de la personne (D-SD-9 A) | Entrée `operation` pour toute écriture ni acceptée ni réappliquée ; écriture renvoyable : marque `effect_absent`, effet appliqué seulement quand le point la sert (T1c (16d) à (16h)) |
| **Écriture d'une copie restaurée rejouée au réalignement** (conception de la v11) | Valeur plus récente de l'équipe écrasée en silence sur la copie ; CONFLICT et « travail non retenu » pour un travail que l'équipe avait retenu | Aucune écriture renvoyable n'est rejouée au réalignement ; `duplicate` lève la marque sans rien appliquer (T1c (16g), (16h)) |
| **Lecture propre au poste appelée en imbriqué par une opération captée** | Opération captée devenue `station`, retirée du journal, jamais envoyée (pack créé avec un modèle, `packs/service.ts:154`) | Exception « sans écriture » pour les méthodes `stationMethods` ; avec écriture, l'appelante est journalisée `local / declared` (T3 (25f), (25g) ; T7) |
| **Méthodes du dossier sous la règle par défaut** | Compte en lecture seule ou privé d'écriture incapable de lister, exporter ou effacer son travail (D-SD-9 A) | Méthodes `always` filtrées par compte (T1c (18b)) |
| **État servi de plus de 1 Gio** | Espace d'équipe impossible à rejoindre ou à réaligner (D-SD-5) | État servi sans les octets des fichiers (T3e) |
| **Avertissement de contenu actif sauté** | Fichier à macros ouvert dans l'éditeur sans avertissement (D-SD-6 A) | Marque propre par geste (T3b (1), (3)) |
| Écriture répliquée hors R-ECR v7 | Poste divergent sans conflit (cas ii à xii) | R-ECR v7 au §9 ; essais (i) à (xi) par tranche |
| **Contrôle de l'état local joué à la réception** | Opération acceptée au point absente d'un poste, en silence (h4, h3, pc2) | R-ECR-7a ; essai (ix) [V, `RECV_CHECKS`] |
| **Écriture refusée laissée appliquée** | Divergence durable, sans arbitrage (h2b, pc1) | R-ECR-7b, T0r ; essai (x) [V, `NO_REFUSAL_CONFLICT`] |
| **Publication figée différente d'un poste à l'autre** | Version publiée qui n'est pas la même partout (h3, h7b) | P-PUB ; essais h3, h7b [V, `NO_PIN_BINDINGS`, `NO_POINT_EQUAL`] |
| **Publication ou abandon écrits à l'appel** | Version figée ou fichier effacé sur un poste, refusés au point (h4-inv, h7) | R-ECR-5 ; essai (xi) [V, `NO_RETURN_APPLY`] |
| **Règle d'entité de `supersededEqualWrite` sur une table en forme P** | Écriture égale d'une colonne mixte refusée, non recouverte (h1, assoc-2) | CA-14 tenu pour le mécanisme par T6b (intégrée, `writeForms`) ; déclarations réelles après T0p (T0n, T3, T4) [V, variante] |
| Méthode locale qui appelle en imbriqué une méthode captée | Opération jamais capturée, document absent du point | Opération désignée (T3) ; essai T3 (25) |
| Colonne mixte traitée comme métadonnée pure | Valeur qui recule au retour (v-X) | Classe « mixte » ; port sous condition ; essai (v-X) [V, v6] |
| Colonne mixte écrite seulement sur changement | Divergence durable sans conflit (iii-X) | R-ECR-4 ; essai (iii-X) [V, v6] |
| Clé égale non déclarée | Valeur changée en silence sur le poste qui rejoue (vii) | R-ECR-1 ; essai (vii) [V, v6] |
| Contrôle de changement joué à valeur égale | Faux refus, message faux (viii) | R-ECR-4 ; essai (viii) [V, v6] |
| Deux formes sur une même table | Divergence de C10 | Une seule forme par table ; CA-7 [V, v6] |
| `capturing()` non implémenté | Écriture égale non captée en équipe | T0k avant T6r, T3, T4 [V, v6] |
| Port oublié par un module en forme P | Métadonnées divergentes (ii) | Essai (ii) par méthode [V, v6] |
| Contenus d'un projet perdu gardés au magasin | Octets lisibles sur un poste qui ne lit plus le projet | T1b intégrée (report filtré) ; T1c verse au dossier de récupération, hors magasin, jamais servi |
| **Travail sans fichier, saisie recouverte ou valeur « prise en acte » remplacée par l'état servi** | Perte d'un travail non accepté sans le choix de la personne (D-SD-9 A) | Sortes `operation` et `refused-value` du dossier (T1c, T0r) ; essais T1c (13) à (16), (xvi) |
| **Modèle privé `local` dans une table répliquée** | Il quitte le poste (archive, empreintes) ou disparaît au réalignement | Un magasin par mode : tables propres au poste (T4p, essais (3) à (5)) |
| **Deux opérations désignées sous un seul identifiant** | `events.operation_id` différent au point pour la seconde (`applyDivergence`) | `open` à N identifiants, `inDesignated` (T0, essais (10), (xv)) |
| **`template_id` écrit à l'appel par `generate`** | Valeur restée sur l'origine après un refus α, sans arbitrage | Porté par `recordVersion`, écrit au retour (T3 (28), (29)) |
| **« Conçu » lu comme « testé »** | Documents envoyés à un service tiers non essayé | Coédition acceptée seulement après un essai de connexion réussi et tracé (T11 (8) ; T13 (8), (8b)) |
| **Validation refusée gardée par « prendre acte »** | Validation appliquée sur le poste sans revalidation (D-SD-13 A) | « Prendre acte » absent ; revalidation après ouverture de la version arrivée (T3v (10), (11)) |
| **Version de plus de 128 Mio chaînée à une base inconnue** | `baseVersionId` vers une version que le point n'a pas | Base = dernière version acceptée ; sans numéro tant que non reçue (T3 (26), (26b)) |
| **Appelant de `assertWritable` d'un module non capté, capté plus tard** | Écriture refusée laissée appliquée à la capture de `connectors.*` | Statut `pending-capture` de l'inventaire, rouge au retrait de `uncapturedMethods` (T0n) |
| **Travail non accepté retiré sans le choix de la personne** (T1b intégrée le fait aujourd'hui) | Perte sans retour, choix d'effacement pris à la place du propriétaire (D-SD-9 A) | T1c avant T2, T3 et T4 ; essais T1c (1) à (3) |
| Heure lue deux fois | Colonnes datées différentes entre origine et point (H4) | T0 avant T3, T4, T8, T9 |
| T3 intégrée seule | Version validée par `created_at` (S4) | T3 et T3v intégrées ensemble |
| Copie remplacée d'office | Changements perdus sans signal | §2.5 ; essai T3 (9) |
| Validation écrite à la réponse d'envoi | Version validée différente sur le poste du valideur | Écriture au retour du tirage ; essai T3v (8) |
| `403 no_write_access` lu comme jeton refusé | Autres dépôts du cycle arrêtés, motif faux au bilan | T3a (b) ; essais (4) à (6) |
| Opération acceptée sans son contenu après un dépôt refusé (permission à règle, chemin d'écriture hors des rôles) | Fichier perdu pour l'équipe, sans signal à l'auteur (sonde du relecteur de la v12) | T3a garde la retenue (`capture.ts:231-233`) ; sur-approximation de `accountWritesInProject` ; essais (3), (4) ; règle écrite pour `uc08-visibilite` (§2.10) |
| Sorte de portée `grant` ignorée par un lecteur muet | Opération retenue, rejeu qui refait les décisions, ligne mal retirée | `switch` exhaustifs en tête de T4 ; essai de typage [V] |
| Événements de modèle remis à tous | Noms et résumés de modèles sur des postes sans droit | Portée des événements par genre d'entité (T4) |
| `describe` qui rend des valeurs non lues | Valeurs d'un objet montrées à un compte qui ne le lit plus | Valeurs rendues seulement si l'auteur lit l'entité au point (§2.10) |
| Chantier suspendu relancé (CH-40, CH-79 à CH-87, `TECH.integrite-audit`) | Deux chantiers sur un même fichier | Lecture unique de P-8 (§1.4) ; P-8 refaite si le propriétaire relance un chantier ; moment A avant chaque tranche |
| `.one` de plus de 16 Mio refusé (aujourd'hui) | Contraire à D-SD-14 A | T2c ; le refus à 50 Mio des autres documents est levé par T2b (intégrée) |
| Changement non additif du contrat documentaire | Essais et écrans cassés | Trois écrans et 20 fichiers listés ; un seul commit FORMATS |
| Windows (ACL du magasin, `shell.openPath`, éditeurs) | Non prouvé | Recette hébergée puis machine virtuelle, avec l'accord du propriétaire |
| Opération désignée dont l'heure est relue après l'ouverture | Colonnes datées différentes entre origine et point (H4) sur chaque document créé en équipe | `open` / `seal` et gel de l'heure (T0) ; essai (10) de T0 et (25b) de T3 |
| Appelant de `assertWritable` rejoué à la réception, hors items | Opération acceptée au point absente d'un poste ; refus non présenté (pc2-role, pc1-role, pc2-link) | R-ECR-7a exhaustive (31 appels), T0n, T0m, T8, T6r ; essai d'inventaire |
| Classe de refus unique par méthode | Une cause non recouverte rangée β : divergence durable (cat-1) | `classOf(method, error)`, γ par défaut, un essai par cause |
| Port des objets qui récrit sans `rev` | `rev` divergent après tout conflit C4 refusé | Le port écrit la ligne du point entière (T0r, pc1-rev) |
| `describe` ou signalement d'un échec reçu qui nomme un objet non lu | Fuite d'un nom (SEC-B-17) | « le nombre ; l'objet seulement si le compte choisi le lit » (T0r, pc3) |
| Déclaration `'P'` d'un genre sans port au retour | Heure et auteur de la ligne différents d'un poste à l'autre après une écriture égale acceptée (commentaire de `types.ts:346-347`) | Chaque genre réel déclaré `'P'` dans une tranche postérieure à T0p (T0n, T3, T4) |
| Dossier de récupération qui grossit sans limite | Disque du poste plein | Taille affichée ; aucune purge automatique (R-14) ; effacement par la personne |
| Transfert d'un gros fichier coupé | Renvoi complet, point plein | T3d : reprise à l'octet confirmé, refus avant réception, alerte de place |
| Présence persistée ou remise à un compte qui ne lit pas | Fuite du nom de la personne qui modifie | Éphémère, mémoire du point, décision d'accès à la lecture (T11, essai 3 et 6) |
| Coédition par un service tiers sans choix de l'administrateur | Octets d'un document qui sortent de l'équipe | Option d'équipe `coedition` refusée tant qu'aucun connecteur n'a passé son essai de connexion réussi et tracé (un connecteur encore « conçu » est refusé, D-CF-11) ; origine affichée (T11, T13) |
| (**sans objet depuis la v18.1** : aucun serveur fourni, T13s retirée) **Serveur libre diffusé sans remplir ses obligations** (sources, mentions de l'article 7, licences des composants tiers) | Diffusion contraire à l'AGPL ou à la MPL, risque juridique pour le propriétaire (D-16) | Avis juridique avant toute intégration (T13, T13s) ; dossier de T12b ; mentions et sources vérifiées par un essai (T13s (3)) ; formes F2a, F2b, F1 et F3 étudiées par T12b ; F1 ou F2b seulement après confirmation du propriétaire (cas (iv)) |
| (**sans objet depuis la v18.1** : aucun serveur fourni, T13s retirée) **Serveur fourni jamais mis à jour** | Failles connues exposées sur la machine du point ; obligations de la rangée n° 12 (règlement (UE) 2024/2847) | Serveur sur la boucle locale derrière le relais du point, qui vérifie le jeton de session (voie (a), T13s (8)) ; version affichée et vérification sur geste de l'administrateur (T13s (6)) ; voie des correctifs comparée par T12b (nouvel installateur ou paquet de l'éditeur ; H-05) ; (α) par défaut, (β) seulement après la réponse du propriétaire au cas (v) (v17) ; mises à jour par l'administrateur |
| (**sans objet depuis la v18.1** : aucun serveur fourni, T13s retirée) **Seul le poste du point coédite** (serveur fourni sur la boucle locale, sans relais) | Essai de connexion des autres postes en échec, présence partout ailleurs : Q-SD-17 (1) vidée | Relais par le point (voie (a)) ou écoute réseau en HTTPS (voie (b)) ; certificat vérifié dans la fenêtre par l'empreinte ; essais T13s (1) sur deux postes, (8), (8b) |
| **Secret JWT sur chaque poste** | Un membre ou un lecteur signe une configuration d'éditeur ou forge un rappel | Secret au point seulement ; configuration signée par le point (T13 (13)) |
| **Adresse de rappel forgée** | Le point télécharge depuis une adresse interne (SSRF) | Origine du serveur configuré seulement, aucune redirection suivie (T13 (12)) |
| (**sans objet depuis la v18.1** : aucun serveur fourni, T13s retirée) **Forme hors de l'installateur retenue sans le propriétaire** | Lecture de Q-SD-17 étendue par la coordination seule | Cas (iv) du §4.4, question préparée ; T13s en F1 ou F2b seulement après sa confirmation |
| (**sans objet depuis la v18.1** : aucun serveur fourni, T13s retirée) **Appel réseau d'office vers l'éditeur du serveur** | Dépendance à un serveur, contraire à `electron-builder.yml:74-76` | Vérification de version facultative, sur geste de l'administrateur (T13s (6)) |
| **Fichier de coédition reçu retiré par le balayage** | Travail de plusieurs personnes perdu si l'ouvreur reste hors ligne sept jours | Contenu tenu par la session (T13 (9) ; §4.3 point 13) |
| (**sans objet depuis la v18.1** : aucun serveur fourni, T13s retirée) **Machine du point sans prérequis** (Windows client sans WSL 2 ni virtualisation, mémoire) | Serveur fourni impossible ou instable sur le poste du point | Verdict par serveur de T12b ; cas (ii) au propriétaire avant construction (v18 : posé et répondu, Q-SD-19 : condition affichée) ; prérequis admis affichés, action à faire une fois expliquée et refus avant installation tant qu'elle n'est pas faite (T13s (5)) ; connecteur vers un serveur existant (T13) ; présence (T11) |
| (**sans objet depuis la v18.1** : aucun serveur fourni, T13s retirée) **« Au choix de l'admin » restreint par la coordination seule** (un serveur seulement sous condition sur un point courant) | Lecture de Q-SD-17 fixée sans le propriétaire (relecture de la v15, majeur) | Verdict écrit par serveur (T12b section 10, vérifications (6), (6e) ; règle (6 quater)) ; cas (ii) du §4.4 posé et répondu (v18, Q-SD-18, Q-SD-19 : les deux au choix, condition affichée) ; T13s-O et T13s-C conçues dans la limite de cette réponse ; ce qui en sort revient au propriétaire (§4.3 point 28) |
| (**sans objet depuis la v18.1** : aucun serveur fourni, T13s retirée) **Serveur sous WSL 2 injoignable dans un sens** (NAT : Linux ne joint Windows que par l'adresse de l'hôte) | Rappel ou lecture en échec ; coédition limitée au poste du point | T12b sections 2 et 7 par mode ; point en HTTPS sur une adresse joignable ; adresses dans la configuration signée ; essais T13s (8), (8c) |
| (**sans objet depuis la v18.1** : aucun serveur fourni, T13s retirée) **Limites de l'édition gratuite** (CODE : 10 documents, 20 connexions [S] ; ONLYOFFICE : 20 utilisateurs recommandés) | Refus ou lenteur au-delà, sans explication ; « au choix de l'admin » restreint en pratique sans que le propriétaire l'ait su | Ligne « Limites gratuites » par serveur en section 10 de T12b, contrôlée par (6c) ; cas (ii) si elles restreignent le choix ou ne sont pas établies (§4.4, v17) ; v18 : `restreignent le choix` pour les deux, réponse citée muette sur les limites (§4.3 point 28) ; limites affichées au choix du serveur (T13s) ; essai réel (T13) |
| Modèle privé `own-account` enregistré sur les postes des autres comptes | Schéma refusé en R-48 | Portée de **table** `account` (T4p, essai (6)) |
| **Modification enregistrée au nom d'un autre** (PC partagé ; v18.1) | Version « de Bruno » qui porte le travail d'Olga ; trace fausse (D-Q14, REV-DO-3 (d)) | `sd-FUITE-PC` : lecture seule sans droit, marque d'ouverture, relevé attribué ; essais (1) à (10) |
| **Champ du connecteur sans aide « où trouver cette donnée »** (v18.1) | Administrateur bloqué, connexion abandonnée (Q-SD-23) | Aide déclarée par l'adaptateur pour chaque champ, essai de structure (14) de T13 ; aides relues à la source |
| **Serveur commun qui accepte une écriture que le compte ne voit pas** (v18.1) | Écriture non autorisée acceptée au point (REV-DR-7, REV-DR-8 ; constat [V] de la coordination) | `sd-SRV-VERIF`, en priorité après la validation de son chiffrage |
| **Deux tranches à la fois sur `documents/service.ts`** (`uc08-REGEN`, `sd-FUITE-PC`, PIL-CR-1 ; v18.1) | Corrections qui se contredisent dans `generate` ou dans le relevé | Rangée nouvelle de la table d'ordre de passage (§3.5, demande 13) |

---

## 6. Estimation recalculée [H]

En cycles, unité de R-48 (33 à 54 cycles). Restant à faire à partir d'aujourd'hui (2026-10-23, têtes `18ea335` et
`976bcdce`, v18.1). T1, T1b, T6, T6b, T2b, T12, CS-1, T2c, T3a, **T12b et T3a-f** sont intégrés : 0. **T13s** est retirée :
0.

| Tranche | Taille | Cycles | Écart avec la v8 |
|---|---|---|---|
| T1c | M | 7–9 | v11 : 6–8 ; +1 : clés réellement écrites et essais des écrans, écritures renvoyables jamais rejouées (`outcome`, tirage d'une écriture marquée), droits `always`, regroupement à l'écran ; v18.1 : en construction (reprise), fourchette gardée faute de rapport |
| T1d | S | 1–2 | nouvelle (déclaration `recoverableStation`, sortie de T1c) ; v16 : mode `keep` retiré, sans effet sur la fourchette |
| T0 | M | 4–7 | v10 : 4–6 ; `pinnedFields`, ordre des raisons, `designated_by` |
| T0k | S | 1–1 | inchangé |
| T0p | S | 1–2 | nouvelle (port au retour, avancé de T3) |
| T0r | M | 4–6 | v8 : 3–5 ; `recover` (β et γ), attribution de `core/index.ts` |
| T0n | L | 6–9 | v9 : 4–6 ; huit écritures de `projects`, `pointParams`, prérequis portés, inventaire de 48 relevés à cinq statuts |
| T0j | M | 3–5 | v11 : 3–5 ; D-SD-16 A (option retenue par la v11 comme recommandation) |
| T0m | S | 4–5 | v11 : 4–5 ; T0m-p (publication d'un compte rendu, D-SD-16 A ; causes corrigées) |
| T6b | — | 0 | **intégrée** (`d7bd07e2`) |
| T6r | S | 1–2 | inchangé |
| T2b | — | 0 | **intégrée** (`27160be4`) |
| T2c | — | 0 | **intégrée** (`dd69c3ab`) ; v16 : 1–2 |
| T2 | M | 4–6 | inchangé |
| T3a | — | 0 | **intégrée** (`7129ee55`) ; v16 : 2–3 |
| T3a-f | — | 0 | **intégrée** (`fdb6bc69`, v18.1) ; v17 : 1–2 |
| sd-FUITE-PC | S | 2–3 | nouvelle (v18.1, REV-DO-3 (d)) : lecture seule sans droit, marque d'ouverture (migration), relevé attribué (quatre chemins et OneNote), contrat additif, écran, dix essais et leurs mutations |
| T3 | XL | 15–22 | v11 : 15–21 ; règle de l'appel imbriqué d'une méthode `stationMethods`, essais (25f) à (25h) |
| T3v | L | 7–9 | v8 : 6–8 ; garde de D-SD-13 A, `document_version_seen`, `conflictGuards` |
| T3b | S | 2–3 | v9 : 1–2 ; marque propre par geste, avertissement à l'aperçu |
| T3c | S | 3–4 | inchangé |
| T3d | L | 7–10 | v8 : 6–9 ; écran d'administration du point (O) |
| T3e | M | 5–7 | nouvelle (état servi sans les octets des fichiers) |
| T9 | M | 3–5 | inchangé |
| T11 | M | 4–6 | inchangé (+ coédition par poste) |
| T12 | — | 0 | **intégrée** (`f0a70fff`) |
| T12b | — | 0 | **intégrée** (`128724b4`) ; sans objet pour la construction (v18.1) ; v17 : 3–4 |
| T13 | L | 12–16 | v18 : 11–15 ; +1 (v18.1, Q-SD-23) : écran des solutions, champs et aides par adaptateur, aides relues à la source, essais (14) à (17), texte de la page du guide |
| T13s-O | — | 0 | **retirée** (v18.1 ; Q-SD-22, REV-EQ-1) ; v18 : 6–9 |
| T13s-C | — | 0 | **retirée** (v18.1) ; v18 : 4–7 |
| T4 | L | 10–13 | inchangé (garde d'enregistrement d'une version : inclus) |
| T4p | L | 9–12 | v9 : 8–11 ; écran du passage en équipe, nom d'un modèle privé, essais (12) à (14) |
| T5 | M | 4–6 | inchangé (garde de copie partielle retirée) ; v18.1 : réécrite à son moment A selon la grille ; la modification depuis une copie est `sd-ECRIT-COPIE` (à chiffrer, hors total) |
| T7 | S | 2–3 | inchangé |
| T8 | L | 4–7 | inchangé |
| T10 | M | 3–5 | inchangé |
| **Total** | | **128–185** | v18 : 135–197 |

Hors total : T13m (Microsoft 365, 3 à 5 cycles [H], seulement si la vérification à la source ouvre une voie) ; **T1s**
(envoi du titulaire, §4.3 point 29 : S, 1 à 2 cycles [H], seulement si la coordination en fait une tranche) ; recette
Windows et deux PC réels (essai à deux vrais PC reporté, REV-EQ-5 (b)) ; délai de l'avis juridique (humain, non
chiffré) ; **tranches à chiffrer** de la revue du 2026-10-20 (`sd-SRV-VERIF`, `sd-ECRIT-COPIE`, `sd-PC-COLLEGUE`,
`sd-JETON-PC`, `sd-HEBERGE`, `sd-CERT`, `sd-DOC-ECRAN`, première version allégée des documents en équipe) : **à
chiffrer** (étape 3 du plan de reprise), aucune estimation ici. Le total de la v9 monte de 12 à 17 cycles par rapport à la v8 :
travail sans fichier et valeurs gardées (T1c, T0r), désignation à N opérations (T0, T3), inventaire et règle de `projects` (T0n),
A2 et A3 (T0m), outils de lecture (T2b), garde de D-SD-13 (T3v), magasins des modèles privés (T4p). Si l'évaluation de T12
écarte un service, T13 est réduit d'autant.

La v11 ajoutait 10 à 16 cycles à la v10 : liste des champs saisis et écritures locales (T1c), `pinnedFields` (T0), lignes
figées (T0j, T0m-p), classement des méthodes de Documents (T3), état servi allégé (T3e). La v12 retire T6b et T2b
(intégrées, 4 à 6 cycles), ajoute T2c (1 à 2, D-SD-14 A), T1c (+1) et T3 (+0 à 1) : total 126 à 185. La v13 retire T12
(intégrée, 1 à 2 cycles) : total 125 à 183 ; T1c et T3a restent dans leur fourchette. La v14 remplace T13 (8 à 12) par
T13 (10 à 14) et ajoute T12b (1 à 2), T13s-O (5 à 7) et T13s-C (4 à 6) : 125 − 8 + 10 + 1 + 5 + 4 = 137 et
183 − 12 + 14 + 2 + 7 + 6 = 200. La v15 porte T12b à 2–3 (+1, +1), T13 à 11–15 (+1, +1), T13s-O à 6–9 (+1, +2) et
T13s-C à 4–7 (+0, +1) : 137 + 1 + 1 + 1 + 0 = 140 et 200 + 1 + 1 + 2 + 1 = 205. La v16 porte T12b à 3–4 (+1, +1) :
140 + 1 = 141 et 205 + 1 = 206 ; T13s garde sa fourchette (les essais (8) élargi et (8c) remplacent des essais déjà
comptés). **La v17** retire T2c (1–2) et T3a (2–3), intégrées, et ajoute T3a-f (1–2) : 141 − 1 − 2 + 1 = **139** et
206 − 2 − 3 + 2 = **203** ; T12b garde 3–4 (les ajouts de la v17 — installateur à prérequis embarqués à mesurer, ligne
des limites gratuites, contrôles (3b) et (6c) déjà écrits et essayés — tiennent dans sa fourchette) ; T1c garde 7–9
(l'attente d'`ap-T17` change l'ordre, pas le contenu). Somme refaite par script sur la colonne « Cycles » du tableau
ci-dessus : 139 à 203. La colonne « Écart » compare à la version précédente pour les lignes changées. **La v18** retire
T12b (3–4) et T3a-f (1–2), construites : 139 − 3 − 1 = **135** et 203 − 4 − 2 = **197** ; T13s-O et T13s-C gardent leur
fourchette (la condition affichée de Q-SD-19 tient dans l'écran et l'essai (5) déjà comptés [H]) ; T1c garde 7–9.
Somme refaite par script sur la colonne « Cycles » du tableau ci-dessus (v18) : 135 à 197. **La v18.1** retire T13s-O
(6–9) et T13s-C (4–7) (Q-SD-22, REV-EQ-1), porte T13 à 12–16 (+1, +1) et ajoute `sd-FUITE-PC` (2–3) : 135 − 6 − 4 + 1
+ 2 = **128** et 197 − 9 − 7 + 1 + 3 = **185** ; somme refaite par script sur la colonne « Cycles » (v18.1) : 128 à 185
(27 lignes chiffrées, 9 lignes à 0). La coordination avançait « environ 125–181 » sans T13s
(`docs/revue/equipe-2026-10-20.md:227-228`, « à refaire par la session Documents ») : l'écart (+3, +4) vient de T13
réécrite et de `sd-FUITE-PC`. T1c garde 7–9 (en construction, sans rapport) ; T5 garde 4–6 pour la part qui reste.

---

## Annexe A — Essais des versions précédentes (hors dépôt)

- v1 : `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/essai/documents-equipe.test.ts`.
- v2 : essai C5 du premier tour de T6 et sondes S1, S2, confirmés par le relecteur.
- v3 : P1, S3 et l'état de T6 de 02:46 :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v2/sondes-sync-documents-v3/`.
- Relecture de la v3 : `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v2/relecture3-sondes-sync-documents/`.
- v4 : H1 à H5, P1, S4 : `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v3/sondes-sync-documents-v5/`.
- Relecture de la v4 : `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v3/relecture-v4-sondes-sync-documents/`.
- v5 : magasin, R-ECR v5, T0 borné, T1b :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v3/sondes-sync-documents-v6/`.
- Relecture de la v5 : `rv7-archive.test.ts`, `rv7-correctif-archivage.patch` :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v3/relecture-v5-sondes-sync-documents/`.
- v6 : `mutation_v6.py`, huit contre-mutations, `sdv7-modeles-v6.test.ts` :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/sondes-sync-documents-v7/`.
- Relecture de la v6 : `rvw8-hostile.test.ts`, `rvw8-variante-supersede-entite.patch`, `resultats.txt` :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/relecture-v6-sondes-sync-documents/`.

## Annexe B — Sondes de la v7 (arbres détachés, retirés)

- Arbres : `git archive c502f493 | tar -x` dans `/dev/shm/sdv8/head` ; `t63` = head + `git apply` de
  `patches14/sync-finance-portefeuille-t3.patch` ; `t63m` = t63 + `mutation_v6.py` + `sdv6-c10-attendu-v5.patch` ;
  `t7` = t63m + `mutation_v7.py` ; une copie par contre-mutation (`contre-mutations-v7.sh`, retirée après usage) ;
  `t7ent` = t7 + `rvw8-variante-supersede-entite.patch` (retirée). `node_modules` : liens vers le dépôt sauf `.vite` et
  `.vite-temp`. `TMPDIR=/dev/shm/sdv8/tmp`.
- Sondes : `tests/integration/sonde/` (rv7, sdv6-recr-*, sdv7, rvw8, sdv8), copiées dans les arbres ;
  `sdv8-tete-projet-clos.test.ts` dans `head`.
- Copies et sorties :
  `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/sondes-sync-documents-v8/`
  (`LISEZMOI.txt`, `resultats.log`, `mutation_v7.py`, `sdv8-mutation-v7.diff`, `sdv8-refus-modeles.test.ts`,
  `contre-mutations-v7.sh`, `contre-mutations-v7.log`, `variante-supersede-entite.log`, `c17-sans-refus.log`,
  `c17-sans-refus.extrait.ts`, `sdv8-tete-projet-clos.test.ts`, `tete-projet-clos.log`, `t7-sondes.log`,
  `t7-voisines.log`, `base-v6.txt`).
- Retrait à la fin : `rm -rf /dev/shm/sdv8`.

---

## 7. Réponses à la relecture de la v6 (historique)

Relecture de la v6 (refus : 1 défaut majeur, 2 mineurs). Les réponses aux relectures précédentes sont dans les versions
antérieures de la fiche ; leurs corrections restent en place (le relecteur les a confirmées).

**Majeur — Écriture de modèle refusée au point, ou appliquée avant une opération placée avant elle : divergence durable
(T4).** **Confirmé** [V].
- Code relu : les contrôles de l'état des modèles (`documents/service.ts:885-890, 903-905, 1000, 1050-1054, 1089`) ;
  `conflictOfRefusal` ne rend aucun conflit pour un refus d'un module hors `FORBIDDEN` (`authority.ts:913-932`) ; le
  poste garde l'écriture refusée (`sync/service.ts:2748-2752`) ; un rejeu reçu refusé n'est que consigné et compté
  (`:2886-2899`). Les trois parcours passent par l'écran (`TemplateView.tsx:220, 439, 441, 578`).
- Sondes reproduites sur la mutation v6 : (h2), (h2b), (h3), (h4) rouges, faits identiques à ceux du relecteur. J'ai
  trouvé trois cas de plus, rouges aussi : (h4-inv) et (h7), publication faite sans avoir tiré, refusée au point mais
  figée sur son poste ; (h7b), correspondances changées et valides : le point publie celles de B, A fige les siennes.
- Les deux affirmations fausses sont corrigées : §2.4 (« appliquées, ou conflit présenté » ; « appliquée, ou refus
  présenté ») est réécrit méthode par méthode, avec le comportement au point, à la réception et au retour ; §2.2
  (« ses métadonnées sont recouvertes ») est remplacé : recouvertes seulement dans la classe β.
- (a) **Règle et liste** : R-ECR-7a, contrôles de l'état local à l'appel et au point, jamais au retour ni à la
  réception ; liste par méthode pour les documents (T3), les modèles (T4) et le noyau (T0r) : archivage, brouillon,
  association, validation, bibliothèque, versions publiées, catalogue, projet écrivable. R-ECR-4 et §2.1 le disent.
  C'est MC34-M-3 étendue, comme K l'a écrit pour l'accès (« Les contrôles restent entiers à l'origine et au point ») et
  comme T6 le fait au quatrième tour pour l'unité d'une capacité.
- (b) **Aucune écriture refusée laissée appliquée sans arbitrage** : R-ECR-7b, classes α (au retour : publication,
  abandon, nouvelle version), β (recouverte, avec la liste des causes et l'opération qui recouvre, refus présenté) et
  γ (conflit `refused-write`, « garder celle du point » par un port du module, ou « prendre acte »). Des trois voies
  proposées, j'en retiens deux, ensemble : la publication porte l'état validé (P-PUB) et chaque poste fige la même
  ligne ; un conflit « garder celle du point » pour ce qui n'est pas recouvert. Je n'ai pas retenu un rétablissement
  automatique depuis le point : il ferait choisir la synchronisation sans arbitrage, contre le garde-fou [D].
- (c) **Essais** : h2b, h3, h4 en T4, avec h4-inv, h7, h7b (prouvés), h5, h6, h8, h9 [P]. En T3, l'analogue
  `setArchived` refusé par `assertWritable` (essai 22, [H]), la réception sur un document archivé localement (23), le
  document créé puis refusé (24).
- **Preuve** : mutation v7 sur T6 tour 3 : 63 verts (seul rouge, l'artefact connu), 184 verts dans les suites voisines ;
  six contre-mutations, chacune rouge sur son essai (§1.3).
- **Constats de plus, sur le code de la tête** : l'analogue du noyau existe aujourd'hui (pc1 : refus pour projet
  clôturé présenté comme « droit retiré », « prendre acte » seul ; pc2 : modification reçue refusée par la clôture
  locale, cachée au compte choisi) [V]. Nouvelle tranche **T0r**, dont T3 et T4 dépendent. **Constat de conception** :
  une méthode locale ne peut pas produire une opération captée par un appel imbriqué (`dispatcher.ts:203-206`) ; le
  contrat « opération désignée » est ajouté à T3.

**Mineur 1 — La forme P dépend de `supersededEqualWrite` au tour 3 ; le quatrième tour le change.** **Confirmé** [V].
- Lecture de l'arbre de T6 (`authority.ts` à 19:43) : refus dès qu'un autre nœud a écrit sur l'entité ; `latestWrite`
  retiré de `src`. Variante du relecteur rejouée sur la mutation v7 : (h1) ×2 et (assoc-2) rouges.
- **Corrigé**, sans reconcevoir T6 : critère **CA-14** au §2.17 (refus seulement si une clé de l'écriture égale a reçu
  une autre valeur d'un autre nœud, ou tables en forme P ignorées) ; preuve attendue : (h1) et (assoc-2) rejoués sur la
  version intégrée de T6. « Forme L » devient « la forme que T6 intègre » et CA-7 est écrit sous condition. CA-14
  conditionne T4, pas l'intégration de T6. Le contexte figé du quatrième tour est cité comme mise en œuvre possible de
  P-PUB, sans en faire une exigence de T6.

**Mineur 2 — Inexactitudes.** **Confirmé**, les trois points [V].
- **Six** lecteurs muets, pas sept (`authority.ts:1216, 1302, 2361-2363` ; `sync/service.ts:2113-2114` ;
  `realign.ts:198-206` ; `access/service.ts:395`). 4 + 6 = 10, comme l'essai de typage. Corrigé au §0, §1.2, §1.3, §2.9
  et §3.2.
- R-ECR-3 range maintenant chaque table dans **une seule des trois formes** : A (affectation seule, ligne sans
  métadonnée commune, `project_phases`, T6r), P, L.
- **Trace de C17 gardée** (`c17-sans-refus.log`, extrait de l'essai). Précision : sans l'attendu du refus, les trois
  espaces sont identiques après le tirage de A ; contrôlés juste après le cycle de B, ils diffèrent encore (état
  transitoire). La phrase du §2.2 est réécrite en ce sens.

**Hors relecture, mis à jour** : patch de `realign-magasin-sauvegardes` de 20:06 (retire toujours les contenus non
envoyés, « comportement provisoire ») ; arbre de `fuites-preparation-divergences` en cours ; branches non intégrées
relues (aucune fonction de la fiche). Estimation : 62 à 94 cycles.


## 8. Réponses à la relecture de la v7 (annexe C)

Relecture de la v7 (refus : 3 défauts majeurs, 5 mineurs). Je n'ai pas rejoué les sondes du relecteur (`rvw9-*.test.ts`,
`cat-1.log`, `des-1`, `theirs-1`, rouges à `c502f493`) : ce sont des [V] du relecteur, que la v8 prend pour acquis. J'ai
relu à la tête `dfacd919` ce que le code permet de relire (§1.2, §1.3 bis). Les corrections sont dans le texte ; la
relecture de la v8 dira si elles tiennent.

**Majeur 1 — R-ECR-7 n'est appliquée qu'à `items.*`, aux documents et aux modèles.** **Confirmé** (fichiers confirmés par
`grep` à la tête : `core/{phases,links,proposals,baselines,projects}`, `meetings`, `imports`, `finance`) [V, grep ;
lignes et sondes du relecteur].
- §2.2, R-ECR-7a : la table est **exhaustive** (tous les appelants relevés, avec leur tranche) ; un **essai d'inventaire**
  des appelants de `assertWritable` des modules qui déclarent une `replication` empêche un nouvel appel non traité.
- Tranches : **T0n** (phases, links, proposals, baselines, fiche du projet, finance), **T0m** (réunions), T8 (imports),
  T6r (rôles, avec R-ECR-7 et la dépendance à T0r et T0n). T0r reste le mécanisme commun et `items.ts`.
- Estimation : T0n 3–4, T0m 2–3 (§6) ; T0r passe à 3–5.
- Les sondes `rvw9-noyau-clos` (pc2-role, pc1-role, pc2-link) deviennent des essais de T0n.

**Majeur 2 — L'opération désignée ne fixe pas l'heure : H4 revient sur le chemin principal de T3.** **Confirmé** [V,
relecture : `des-1` rouge à `c502f493` ; `designate` modelé sur `journalResolution`, `sync/service.ts:3548-3576`].
- Contrat en deux temps (§2.4) : `designate.open` **avant la première écriture** rend `{ operationId, at }` ; T0 fige
  `now()` à `at` pour toute méthode qui déclare `designates` (même non captée) et pose `operation_id` sur les
  événements écrits par la méthode ; `designate.seal` inscrit l'opération avec cet `id` et cet `at`.
- R-ECR-0 (§2.2) est corrigée : « une opération non captée n'est jamais rejouée » ne vaut pas pour une opération
  désignée.
- Essais : T0 (10) et (11) (`journalResolution` corrigé), T3 (25b) et (25c), (xv) au §2.2 : horloge réelle **et**
  horloge à pas, empreintes identiques, `operation_id` des événements locaux.

**Majeur 3 — Classes β et γ : une cause de refus n'est ni listée ni recouverte, et le contrat ne sait pas dire une
classe par cause.** **Confirmé** [V, relecture : `cat-1` rouge sur l'arbre t7].
- Contrat `classOf(method, error)` (§2.2, §2.12, T0r) ; **tout refus non listé est γ** ; le droit retiré est toujours γ.
- Tableau des **causes par méthode**, avec les `NOT_FOUND` (γ lié à la création refusée) et le **catalogue des méthodes
  pour `associateTemplate`** classé γ (la réception de la version de méthode ne récrit pas l'association). Un essai par
  ligne (xiii) ; (cat-1) est un essai de T4.

**Mineur 1 — Forme A fausse (`role_assignments` est une colonne de `projects`).** **Confirmé** [V, tête]. Corrigé :
§1.2, R-ECR-3 (la forme A n'a plus d'exemple documentaire ; le rôle de projet est un objet du noyau), §2.16, T6r.

**Mineur 2 — « Garder celle du point » des objets ne peut pas tenir pc1 à cause de `rev`.** **Confirmé** [V,
relecture : `theirs-1`]. Le port écrit la ligne du point entière, `rev` et `updated_*` compris ; `describe` porte ces
valeurs ; R-ECR-2 ne permet un compteur que là où ce port le rétablit ; essai (pc1-rev) ; constat remis à K (divergence
durable de `rev` après tout conflit C4 refusé).

**Mineur 3 — Fuite possible par le signalement d'un rejeu reçu (SEC-B-17).** **Confirmé.** Écrit : « le nombre ; l'objet
seulement si le compte choisi le lit », avec essai (pc3) d'un compte choisi sans droit de lecture.

**Mineur 4 — Données périmées.** **Confirmé** [V]. (1) T6 est intégré au quatrième tour ; **CA-14 non tenu**
(`authority.ts:944-960`) : critère remis à la tranche **T6b**, avant T4 (§2.17). (2) Ordre de `types.ts` : une
**séquence unique** (§3.2) remplace les ordres contradictoires. (3) CH-40 est à la ligne 489 du registre et couvre aussi
`core/baselines.ts` (§1.4).

**Mineur 5 (décision prise à la place du propriétaire).** **Confirmé et résolu** : D-SD-0 est répondue (A) ; le chemin de
la coordination est supprimé (§3.2).

**Hors relecture** : les décisions du 18 octobre 2026 (§4) créent T1c, T2b, T3d, T11, T12, T13 et T4p ; la tête a
changé (T1b intégrée avec un retrait contraire à D-SD-9 A ; refus à 50 Mio contraire à D-SD-5).


## Annexe C — relecture d'architecte de la v7 (2026-10-17), reproduite telle qu'elle a été rendue ; réponses au §8

Verdict : non approuvée.

- **major** — R-ECR-7 is stated for every method, but it is only applied to items.*, documents and templates. T6r, one of the fiche's own tranches, claims convergence it does not deliver.

  What the fiche says:
  - R-ECR-7 covers « Toute méthode captée qui modifie une ligne existante d'une table répliquée » (§2.2).
  - CA-3 makes it the contract of all modules in CONTRACTS.md §9.
  - §3.3 says « T0r : corrige pc1 et pc2, présents aujourd'hui ».
  - §2.16 lists « Objets du noyau | Convergents face à une clôture ».
  - But the R-ECR-7a table and T0r only cover `assertWritable` in `core/items.ts`.

  Where the gap is [V, head c502f493]: `assertWritable` is also replayed on received operations in:
  - `core/phases.ts:191, 244, 324`;
  - `core/links.ts:127, 167`;
  - `core/proposals.ts:138, 421`;
  - `core/baselines.ts:58`;
  - `meetings/service.ts:253, 511, 1075, 1096`;
  - `imports/service.ts:592, 1061` (T8);
  - `finance/service.ts:65` (T6).

  Probes `rvw9-noyau-clos.test.ts`, red at head:
  - (pc2-role) A assigns a role, B closes the project without pulling. On B, `phases.assignRole` received ends FORBIDDEN « Ce projet est clôturé ». B has role null, the point has Dominique. No conflict. Durable divergence.
  - (pc1-role) B assigns a role offline, A closes. The point refuses it as `right-removed`, with « prendre acte » as the only choice. B keeps « Lou-Sponsor », the point has nothing.
  - (pc2-link) `links.create` received ends FORBIDDEN on B: 0 links on B, 1 at the point.

  What this means for the fiche:
  - T6r (`phases.assignRole`) claims « Rôles de projet convergents » (forme A) without R-ECR-7a/7b, without the refusal port, without tests (ix)/(x), and without depending on T0r.
  - No inventory, tranche or written limit covers links, proposals, baselines or meetings. Unlike R-ECR-2, which names `ui_team_templates` and `meeting_minutes_drafts`.
  - The T0r estimate (2 to 4 cycles) is based on items.* only.

  Needed:
  - Extend T0r, or add a named tranche, for every caller of assertWritable on a replicated table. Or write the limit with an owner for each.
  - Add R-ECR-7 and the T0r dependency to T6r.
  - Make the R-ECR-7a table exhaustive.

  Probes and log: `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/conception/v4/relecture-v7-sondes-sync-documents/` (`rvw9-noyau-clos.test.ts`, `tete-rvw9.log`).
- **major** — The new « opération désignée » contract does not fix the operation time, so H4 (two time reads) comes back on the main path of T3.

  The chain:
  - The designated operation mirrors writes made by a local, uncaptured method (importFile, generate, applyDivergence, createTemplate). Its effect is « appliquée tout de suite » on the origin.
  - T0 explicitly freezes `now()` only for captured operations: « Méthodes du poste et non captées gardent l'horloge » (§3.1). `now()` = `replay?.at || clock()` [V, `session.ts:127-129`].
  - The contract `designate?(session, { method, params, createdIds, changes })` carries no `at`. It is modelled on `journalResolution`, which takes `at = this.s.now()` at journaling time [V, `sync/service.ts:3548-3576`].
  - The point and the receiving postes replay with `op.at`. The origin keeps the times of its own local writes.
  - The fiche's sentence (§2.2 R-ECR-0) « une opération non captée n'est jamais rejouée : sans effet » no longer holds once designate exists.

  Proof on the precedent itself: `rvw9-designate-heure.test.ts` (des-1, stepping clock on B), red at head. After « garder la mienne » (nested items.update, then journalResolution):
  - B `items.updated_at` 20:41:06.644, while the point and A have 20:41:09.644;
  - `differingTables(B, point) = [items]`, durable.

  With a real clock this is H4 (18 of 60 at head). Every document or template created in team mode would diverge on its timestamps.

  Also missing:
  - local events carry the operation_id of the local operation, not that of the designated one (breaks T0 test (6) and the recognition in R-VAL point 6);
  - T3 test (25) only checks identifiers and cannot fail on this.

  Needed:
  - T0 freezes the time of any operation that designates (or of every operation), and `designate` inherits that `at` and that operation_id;
  - a test « importFile/generate/applyDivergence en équipe, horloge réelle et horloge à pas : A, B et point identiques (empreintes) ».
- **major** — Part of the previous major defect remains, in the β/γ classes of R-ECR-7b. One cause of refusal for associateTemplate is neither listed nor recovered, and the contract cannot express a class per cause.

  The contradiction:
  - The T0r contract is `refusedWrites.classOf(method)`: one class per method.
  - The table, however, classes by cause (β « versions publiées », γ « droit retiré »).
  - `associateTemplate` is classed β, yet `checkAssociation` (`documents/service.ts:706-709, 881`, kept « à l'appel et au point », even at equal value under R-ECR-4) can refuse at the point after a method version accepted earlier. `method_versions` is replicated.
  - Receiving that method version does not rewrite the association, so the β condition (« sa réception récrit toutes les colonnes ») is false.

  Probe `rvw9-catalogue.test.ts` (cat-1), on tree t7 (T6 round 3 + mutation v6 + C10 + mutation v7), red:
  - A imports test.documents 1.1.0, where « note » loses the document trait. B, without pulling, associates the template with note.
  - The point refuses: VALIDATION « Le type « Note » n'est pas un type de document ».
  - B keeps `method_key` test.documents / updated_by Lou; the point keeps '' / Camille.
  - `differB = [document_templates]`, with « prendre acte » as the only choice.

  Needed:
  - classOf(method, error), or the class returned by `describe`;
  - the catalog cause as γ for associateTemplate (and for the equal-value re-association);
  - a complete list of causes per method (the NOT_FOUND cases are missing too), with a test per cause.

  Log: `cat-1.log` in the same folder.
- **minor** — Factual error behind forme A, carried over from the previous review and repeated by the revision.

  `role_assignments` is a column of the `projects` table (`core/migrations.ts:286` ; `phases.ts:155, 207`), not of `project_phases`. The `projects` row does carry `updated_at`, `updated_by` and `rev` (`core/migrations.ts:66-70` ; `projects.ts:308-316`).

  The following are therefore false:
  - R-ECR-3, forme A « `project_phases.role_assignments` (… aucune colonne `updated_*`) »;
  - §1.2 « Rôles de projet … aucune colonne updated_* [V] »;
  - §2.16 « forme A (aucune métadonnée pure) ».

  The classification also clashes with « Les objets du noyau suivent la machinerie d'objets de K » and with « Jamais deux formes sur une même table ». Rewrite the form of the projects row (noyau object; assignRole writes a JSON key without metadata) and fix the [V].
- **minor** — The γ « garder celle du point » for items, as specified in T0r (« écrit comme la réception »), cannot meet the pc1 test (« trois espaces identiques »), because of the rev counter.

  Proof at head (`rvw9-designate-heure.test.ts`, theirs-1, red):
  - after a same-field conflict, receiving the winning operation on top of the refused local write sets B's `items.rev` to 3, while the point has 2;
  - « garder celle du point » does not correct it;
  - `differB = [items]`.

  The contract `describe → { key, mine, theirs }` carries neither rev nor updated_at/updated_by. R-ECR-2 allows a counter « sur un objet du noyau » as though that machinery converged, which it does not.

  Needed:
  - specify that the items port writes the point's row (rev and metadata included), and that describe carries those values;
  - hand to K the head finding: a durable rev divergence after every refused C4 conflict.
- **minor** — Security: T0r asks that the failure of a received replay from another account be shown to the chosen account with « au moins le nombre et l'objet » (§3.1).

  SEC-B-17 (`docs/securite/SEC-B_AUTORISATION.md:14`) was fixed precisely because « un refus peut nommer un projet invisible du lecteur ». Showing the object to an account that does not read it would bring that leak back.

  Needed: write « le nombre ; l'objet seulement si le compte choisi le lit », with a test (a chosen account without read access sees no name).
- **minor** — Stale state and inconsistencies in the fiche.

  1. **T6 round 4 has been delivered.** The patch `patches14/sync-finance-portefeuille-t4.patch` (20:22, before this revision) exists and confirms the entity rule:
     - `supersededEqualWrite: if (!index.rowsFor(w.entityId, op.baseSeq).length) continue;`, patch l. 911-916;
     - so CA-14 is not met by the delivered round.
     - The fiche still says « quatrième tour en construction … non relancé ». It should say that the delivered round breaks CA-14, so that the coordination passes it to T6 before T4.
  2. **Ordering of `types.ts`.** §3.2 gives « T0 → T0r → T2 », which contradicts step 2, where T2 comes after T1b and fuites while T0r waits for T6.
  3. **Registry reference.** CH-40 is at line 460 of the registry (c502f493), not line 444, and it also covers `core/baselines.ts`.
- **minor** — Possible decision taken in place of the owner. §3.2 step 3 allows T6 to be integrated on a decision of the coordination that « lit R-03 comme couvrant finance et portefeuille ». `STATUS.md:96` lists that question among the owner's decisions (D-SD-0).

  Even labelled [C] and reversible, this path settles a product decision in place of a human (CLAUDE.md). Keep only « réponse du propriétaire », or « question posée au propriétaire » if the coordination needs to unblock it.

## 9. Réponses à la relecture de la v8 (annexe D)

Relecture de la v8 (refus : 6 défauts bloquants, 7 mineurs). Tout a été relu à la tête `dfacd919` ; une seule sonde a été
rejouée (typage de `grant`, §1.3 ter) ; les sondes du relecteur de la v8 (`rvw9-*`, `cat-1`, `des-1`) restent [V] du
relecteur. Je n'ai pas posé de question au propriétaire pour lever un défaut quand une lecture écrite et réversible suffisait ;
la seule question posée (D-SD-14) vient d'un conflit entre D-SD-5 et le refus d'un `.one` sans texte vérifié, qui n'était
pas dans la relecture.

**Bloquant 1 — D-SD-12 B appliqué à l'envers pour l'enregistrement d'une version de modèle.** **Confirmé** [V : question
lue à `DECISIONS_A_PRENDRE.md:208-216` ; fiche v8 §2.4 et §2.9].
- La question portait sur « Nouvelle version ou publication d'un modèle hors ligne » ; l'option A était « versions
  parallèles », l'option B « Connexion au point exigée » ; le propriétaire a choisi B. La v8 gardait A pour l'enregistrement
  d'une version, ce qui contredisait aussi son tableau des causes (`recordTemplateVersion` « brouillon déjà présent » en α).
- Corrigé : la garde s'applique à `publishTemplateVersion` **et** à l'enregistrement d'une version
  (`importTemplateVersion`, `importTemplate`, `addFromLibrary`, `copyTemplate`) : §2.2 R-ECR-5, §2.4 (ligne Modèles), §2.9
  (plus de « versions parallèles » de modèle), §1.1 (question citée), §4.1, T4 (essais), `syncFacts.pointConnected`
  (§2.12). Le point « non bloquant » du §4.2 est remplacé par une **lecture [C]** : si le propriétaire ne voulait pas
  exiger la connexion pour un brouillon, retirer la garde (2) est un assouplissement sans autre conséquence. T4 reste
  prête : aucune décision n'est en attente.

**Bloquant 2 — D-SD-9 A appliqué aux seuls fichiers et au choix γ.** **Confirmé** [V : `realign.ts:851-866, 927-946, 1336` ;
fiche v8 §2.2 classe β et §2.8].
- (a) classe β : la réception récrivait la saisie refusée, « prendre acte » pour seul choix ; (b) réalignement : l'effet sans
  fichier d'une écriture d'un projet perdu disparaissait avec la copie d'origine, et la valeur d'un conflit « pris en
  acte » était remplacée par l'état servi ; (c) les sortes du dossier et le « Quoi » de T1c ne couvraient pas ces cas.
- Corrigé : la **lecture est large** (§2.8 : « le travail jamais accepté » vaut avec ou sans fichier) ; six retraits sans choix
  listés ; sortes `operation` et `refused-value` (§2.3) ; T1c versée avant l'échange pour les écritures `refused` ou
  `out-of-scope` et les conflits ouverts ou pris en acte (essais (13) à (16)) ; T0r : `refusedWrites.recover` appelé avant la
  réécriture β et avant `realign` γ (essais (pc6) à (pc8)) ; §2.1, §2.2 7b, (xvi). Aucune lecture restreinte n'est
  soumise au propriétaire.

**Bloquant 3 — « conçu » lu à l'envers (D-CF-11).** **Confirmé** [V : `connecteurs-familles.md` §2.12, états « conçu » →
« testé sur ce poste »].
- D-CF-11 : « conçu » **jusqu'à** un test de connexion réussi et tracé. La v8 faisait de « conçu » l'état testé.
- Corrigé : T11 n'accepte `coedition` qu'**après** l'essai ; chaque poste n'utilise la coédition que si son connecteur a
  passé l'essai ; T13, §4.1, §2.14, §3.2, §5 corrigés. T13 écrit la dépendance de D-CF-10 : un connecteur qui exige du code
  d'extension attend X4 (CF-XC « non prête », `STATUS.md:85`) ; un adaptateur livré avec l'application n'est pas concerné.

**Bloquant 4 — T4p déclarée prête sans mécanisme pour le mode `local`.** **Confirmé** [V : réalignement `realign.ts:851-866`
et `:956-963`, état initial `authority.ts:2473-2481`, déclarations `modules/types.ts:271-326`].
- Une ligne `sharing = 'local'` restait dans une table répliquée : non reportée au réalignement, transmise avec l'archive,
  et exigeait une sorte de portée de ligne que les fichiers de T4p omettaient.
- Corrigé : **un magasin par mode** (§2.9, §2.3). `local` : tables **propres au poste**, dossier et genre d'historique
  propres au poste, méthode interne déclarée non captée appelée en imbriqué (mécanisme existant, précédent `recordings`) ;
  `own-account` : tables à portée de table `account` (existante), contenus de clé « compte » ; `team` : T4. **Aucune
  sorte de portée de ligne n'est ajoutée** : les 10 lecteurs ne changent pas pour T4p. Fichiers de T4p complétés
  (`protocol.ts`, `sync/{service,scopes,concordance,reduced,realign}.ts`, `access/service.ts` « à relire »). Essais de
  réalignement (3), de passage en équipe (4), d'empreintes (5), de sonde de départ (0). Limite écrite : l'archive de départ
  contient les modèles `local` du poste de l'auteur jusqu'à son ouverture au point. Simplification [P] : le mode est fixé à
  la création (copie pour en changer).

**Bloquant 5 — majeur 2 de la v7 traité en partie : une seule désignation par méthode.** **Confirmé** [V : `applyDivergence`
`documents/service.ts:2354-2376` ; `generate` `:1523-1528`].
- Corrigé : `open` rend **N** identifiants et une heure, `inDesignated` attribue les événements, `seal` inscrit les N (§2.4,
  §2.12, T0) ; `applyDivergence` désigne deux opérations ; `generate` n'écrit plus `template_id` à l'appel, `recordVersion` le
  porte et le port l'écrit au retour (refusée en α, rien ne reste sur l'origine, R-ECR-7b) ; essais (xv), T0 (10), T3 (25c),
  (28), (29). K implémente `designate` dans T0 (la v8 le renvoyait à T3, alors que les essais de T0 en dépendaient).

**Bloquant 6 — majeur 1 de la v7 : inventaire faux.** **Confirmé** [V : `grep` complet, `connectors/index.ts:33-42`,
`providers/index.ts:27-30`, `authority.ts:820-849`].
- 31 appels, dont `connectors` (4) et `providers` (1) ; lignes remises à la tête (meetings 1111, 1132 ; finance 104 ;
  `projects.update` 283) ; `connectors.*` et `providers.*` sont déclarés non captés : leurs appels ne sont pas rejoués
  aujourd'hui, mais la table de messagerie est répliquée et D-CF-6 B les captera : statut `pending-capture` de l'inventaire,
  rouge dès le retrait de `uncapturedMethods` (§2.2, T0n). L'essai est vert le premier jour et a un responsable (M).
- A2, A3 → T0m ; A5 → T0n ; A6 et RV1 → T6r (§2.16, §2.17, CA-11).
- `projects` n'est pas dans la machinerie C4 (`authority.ts:820-849`) et `projects.update` fait `rev = rev + 1` :
  « le rôle de projet suit la machinerie d'objets de K » est retiré ; règle propre de la table (§2.2) : clés, `rev` écrite
  depuis la valeur du point, refus γ d'une `rev` périmée, port qui écrit la ligne du point entière ; repli écrit.

**Mineur 1 — ordre des contrats.** **Confirmé.** `types.ts` : T1c → T0 → T0r → T6b → T2 → … (§2.12, §3.2) ; T1c déclare
`recoverableStation` sur `stationTables` et `stationFileDirs` existants, non sur `stationFiles` (T2) ; l'essai « copie de travail
modifiée » passe à T2.

**Mineur 2 — fichiers non attribués.** **Confirmé.** T0 : `sync/service.ts:3757` et `sync/index.ts` ; T0r, T0n, T0m,
T3, T4 : `core/index.ts`, `finance/index.ts`, `meetings/index.ts`, `documents/index.ts` pour `refusedWrites` ; T3d : écran
d'administration du point (`HostingPage.tsx`, chantier O).

**Mineur 3 — T2b incomplète.** **Confirmé.** Fichiers `readers.ts`, `odt.ts`, `rtf.ts`, `converter.ts`, `conversions.ts`
ajoutés ; principe « la capacité d'un outil ne refuse jamais le document » ; seuils de mémoire chiffrés (48 Mio, 64 Mio) avec
leur raison ; `.one` au-delà de 16 Mio **non traité sans le propriétaire** : D-SD-14 (§4.2 point 1), sous-tranche T2c.

**Mineur 4 — étiquettes.** **Confirmé.** « Choix de K imposé par D-SD-2 B [D] » devient « déduit de D-SD-2 B [P] ». D5 (b) vise
l'envoi à l'IA : la garde de T5 est retirée (§2.16). D-UC08-3 : tranche T2b de `uc08-visibilite`, retiré de cette fiche.

**Mineur 5 — D-SD-13 A non garanti.** **Confirmé.** « Prendre acte » n'est plus offert pour le conflit de version ; « revalider
après lecture » exige que la version arrivée ait été ouverte (`document_version_seen`, `conflictGuards`) ; essais T3v (10), (11).

**Mineur 6 — version de plus de 128 Mio.** **Confirmé.** « En attente, trop grosse », sans numéro ; `baseVersionId` de la
suivante = dernière version acceptée ; validation sur la dernière version partagée (§2.4, §2.6, T3 (26), (26b)).

**Mineur 7 — références périmées.** **Confirmé** [V]. Toutes les lignes de `sync/service.ts`, `realign.ts`, `sync/index.ts`,
`authority.ts`, `access/service.ts`, `meetings/service.ts`, `finance/service.ts` sont remises à la tête (§0). Le compte des
lecteurs de `RowScope` est **refait par la sonde** : 4 lignes typées + 6 muets = 10 ; `authority.ts:2074` n'est pas un lecteur de
`RowScope`. `TECH.integrite-audit` est inscrite depuis `53dcffab` (2026-10-12) : la phrase de la v8 était fausse ; `core/items.ts`
est dans son périmètre. Branches : 24, relues à la tête (§1.4), aucune ne porte une fonction de la fiche.

**Limite de ma lecture** [O]. La dernière observation du relecteur est coupée dans la transmission (« … et aucune branch »). J'ai
traité les points lisibles (références, `TECH.integrite-audit`, branches relues). Si le texte coupé contenait un autre point, il
n'est pas traité ici.


## Annexe D — relecture d'architecte de la v8 (2026-10-19), reproduite telle qu'elle a été transmise ; réponses au §9

Verdict : non approuvée (`approve: false`). Le texte ci-dessous est celui de la transmission ; sa dernière observation y est
tronquée.

**Bloquant — D-SD-12 B appliqué à l'envers pour les nouvelles versions de modèle.** La question posée (DECISIONS_A_PRENDRE.md,
D-SD-12) portait sur « Nouvelle version ou publication d'un modèle hors ligne ». Option A : « Comme les documents : en attente,
numéro au point, versions parallèles ». Option B : « Connexion au point exigée ». Le propriétaire a choisi B. Or la fiche garde
l'option A pour l'enregistrement hors ligne d'une version : §2.4 (ligne Modèles, `recordTemplateVersion` au retour, numéro au
point) et §2.9 (« Deux brouillons de version d'un même modèle enregistrés hors ligne sont numérotés au point et « parallèles » »).
Le §4.2-1 dit ce point « non bloquant ». La fiche tranche donc une réponse ambiguë en faveur de l'option écartée, tout en
affirmant qu'aucune décision n'est en attente : c'est le défaut du mineur 5 de l'annexe. Contradiction interne en plus : le
tableau des causes classe `recordTemplateVersion` « brouillon déjà présent » en α, refusée. Deux brouillons hors ligne ne
peuvent donc pas être tous deux « parallèles ». Il faut appliquer B aussi à l'enregistrement d'une version (garde à l'appel de
`importTemplateVersion` et des méthodes voisines), ou poser la question au propriétaire et retirer T4 des tranches prêtes.

**Bloquant — D-SD-9 A n'est appliqué qu'aux fichiers et au choix γ « garder celle du point ».** Le texte de la décision est :
« le travail jamais accepté par le point (accès au projet perdu, écriture refusée) est gardé […] ; rien n'est retiré sans son
choix ». Trois cas lui échappent. (a) Classe β : à la réception, l'écriture refusée est récrite, avec « prendre acte » pour seul
choix et rien au dossier. Par exemple, les correspondances de B, refusées parce que la version est publiée au point,
disparaissent. (b) Réalignement à la tête : `sync/realign.ts:851-866` passe les opérations en attente d'un projet perdu en
`local`/`out-of-scope` et ne réapplique que celles en `pending` et en `old-node`/`not-registered`. La copie d'origine est ensuite
supprimée (`rmWithRetryAsync`, environ l. 1336). Le travail sans fichier d'un projet perdu (objets, réunions, finance), comme
l'effet local d'une écriture refusée ou prise d'acte, disparaît sans le choix de la personne. (c) Les sortes de
`sync_recovery_items` (§2.3) et le « Quoi » de T1c ne couvrent pas ces cas. « Prendre acte : valeur gardée » ne survit donc pas
à un réalignement. Il faut étendre T1c et T0r, ou écrire la lecture restreinte et la faire confirmer par le propriétaire.

**Bloquant — D-CF-11 contredit.** La décision dit « « conçu » jusqu'à un test de connexion réussi et tracé ». « Conçu » désigne
donc l'état non encore vérifié (`connecteurs-familles.md:1862`, option B). La fiche écrit l'inverse : en T11 « acceptée seulement
si un connecteur de coédition est « conçu », c'est-à-dire testé et tracé », en T13 « « conçu » après un test de connexion réussi
et tracé », et de même au §4.1. Lue avec le sens de la décision, la garde de T11 accepte un connecteur non testé pour envoyer des
documents à un service tiers. D-CF-11 vise d'ailleurs un connecteur apporté par une extension. De plus, D-CF-10 fait passer les
connecteurs à code par les extensions une fois X4 validé, et T13 n'écrit pas cette dépendance.

**Bloquant — T4p est déclarée prête, mais le mode `local` n'a pas de mécanisme et ses essais ne peuvent pas échouer sur les vrais
risques.** Une ligne `document_templates` avec `sharing = 'local'` reste dans une table répliquée et ses opérations sont
« locales ». (1) Elle n'est jamais réappliquée au réalignement (realign.ts:851-866) : le modèle disparaît au prochain
réalignement de son auteur. (2) L'archive transmise au point au passage en équipe porte les tables répliquées : la ligne quitte le
poste, contrairement à « sur le poste de son auteur » (D-SD-10). (3) Le mode exige une nouvelle sorte de portée de ligne, ou un
filtre aux empreintes et aux verdicts. Pourtant les fichiers de T4p omettent `core/sync/protocol.ts` (`rowScopeSchema`),
`sync/service.ts`, `access/service.ts`, `sync/concordance.ts` et `sync/reduced.ts`. Les essais (1) à (6) ne contiennent ni
réalignement, ni passage en équipe, ni comparaison d'empreintes.

**Bloquant — Le majeur 2 de l'annexe n'est traité qu'en partie.** Le contrat `open`/`seal` rend un seul `{ operationId, at }`
« pour toute la méthode », et `record()` pose cet identifiant sur chaque événement écrit par la méthode. Mais `applyDivergence`
désigne deux opérations appliquées tout de suite (§2.4 : `projects.update` ou `items.update`, puis `noteDivergenceApplied`). Au
point, ce sont deux opérations à deux identifiants : `events.operation_id` diffère pour la seconde. Les essais (xv), T3 (25c) et
T0 (6) ne sont pas définis pour cette méthode. Autre cas : `generate` sur un document existant écrit `template_id` à l'appel
(`documents/service.ts:1527`), alors que sa seule opération désignée (`recordVersion`) s'applique au retour. Si elle est refusée
(α), `template_id` reste écrit sur le poste d'origine sans arbitrage, contrairement à R-ECR-7b. Le contrat partagé de T0 (COORD)
doit prévoir N désignations par méthode.

**Bloquant — Le majeur 1 de l'annexe porte une affirmation [V] fausse.** La fiche dit que le `grep` à la tête trouve
`assertWritable` dans finance, meetings, imports, documents et core seulement, et que sa table est exhaustive. La tête montre
aussi `connectors/service.ts:729, 786`, `connectors/mail-service.ts:158, 262` et `providers/service.ts:664`. Ces modules déclarent
une `replication` (`connectors/index.ts:33`, `providers/index.ts:27`), `connector_mail_accounts` est une table de projet
répliquée, et D-CF-6 B rendra ces écritures répliquées. L'essai d'inventaire (« modules qui déclarent une replication ») serait
rouge dès le premier jour, sans responsable nommé. Les lignes sont fausses à la tête : réunions 1111 et 1132 (et non 1075, 1096),
finance 104 (et non 65), appel de `projects.update` à 283. A2, A3 (réunions) et A5 (références de base), figés en `it.fails` dans
`sync-capacites-equipe.test.ts:994-1016`, sont dits « repris par T6r, T0m » ; aucune tranche ne les prend. Enfin, `projects`
n'est pas dans la machinerie C4 de K (`authority.ts:820-835` : `items.*` et `proposals.create` seulement), et `projects.update`
fait `rev = rev + 1`. « Le rôle de projet suit la machinerie d'objets de K » est donc inexact, la table `projects` n'a aucune
forme et le port de T0n ne rétablit pas `rev`.

**Mineur — Ordre des contrats incohérent.** Le §3.2 donne la séquence T1c → T0, mais la ligne `types.ts` donne T0 → T1c : c'est
le défaut du mineur 4(2), dit corrigé. T1c ajoute `stationFiles.recoverable?`, alors que `ReplicationDeclaration.stationFiles`
est créé par T2, qui vient après (`types.ts:284-299` n'a que `stationTables` et `stationFileDirs`). L'essai T1c (2), « copie de
travail modifiée », demande la base et la référence de T2 (`document_working_copies`) : il ne peut pas passer avant T2.

**Mineur — Fichiers non attribués.** T0 corrige `journalResolution` mais n'a pas `sync/service.ts` dans ses fichiers, alors que le
§3.2 l'y inscrit ; la fonction est à `sync/service.ts:3757`, et non 3548-3576. T0r et T0n doivent déclarer `refusedWrites` dans
`core/index.ts` (COORD) et `finance/index.ts`, non listés. L'écran d'administration du point de T3d n'est pas listé.

**Mineur — T2b est incomplète face à D-SD-5.** `MAX_DOCUMENT_BYTES` sert aussi dans `readers.ts:54`, `odt.ts:123`, `rtf.ts:29`,
`converter.ts:40` et `conversions.ts:170-172`, absents des fichiers de T2b. Un `.one` reste borné à 16 Mio (`one.ts:36`,
`service.ts:1603`) et refusé sans texte vérifié (`service.ts:1445, 1608`) : un gros `.one` reste refusé comme document. Ce cas
touche la décision encore listée à `STATUS.md:96` (« refus répété d'un .one modifié illisible »), et aucun essai de T2b ne le
couvre. « Mémoire bornée (mesure) », en T2b (1) et T3d (12), n'a pas de seuil : l'essai ne peut pas échouer.

**Mineur — Étiquettes de décision.** « Choix de K imposé par D-SD-2 B [D] » (option (ii) de T3a) est une déduction de la fiche, à
marquer [P] ou [C]. D5 (b) A des assistants (« copies jamais envoyées » : envoi à l'IA, `DECISIONS_A_PRENDRE.md:583-588`) devient
en T5 une règle de synchronisation, « une copie partielle reçue n'est jamais renvoyée ». La fiche annonce un effet de D-UC08-3 en
T3 et T5, sans contenu ni essai, et ce travail chevauche les tranches de `uc08-visibilite` (CTRL-5).

**Mineur — D-SD-13 A n'est pas garanti.** Après « prendre acte », la validation refusée reste appliquée sur le poste, sans
synchronisation. « Garder la mienne » renvoie le passage sans exiger d'ouvrir la version arrivée. La règle « revalide en
connaissance de cause » n'est donc pas assurée.

**Mineur — Version de plus de 128 Mio avant T3d** : son numéro et son état sous D-SD-1 A ne sont pas écrits. Le `baseVersionId` de
la version suivante désigne une version que le point n'a jamais reçue.

**Mineur — Références périmées à la tête** (déclarées de `c502f493`). Dans `authority.ts` : `conflictOfRefusal` à 1088 (et non
913-932), C4 à 820, `servedScopeOf` à 1706, dépôt `PUT` à 2190. Dans `access/service.ts` : `receivedReplayCovers` à 438,
`accountWritesProject` à 536. Les lecteurs de `RowScope` du §2.9 ont bougé (`sync/service.ts:2327`, `authority.ts:1333, 1485,
1647`, `realign.ts:276-281`, `access/service.ts:441`), et d'autres sont apparus (`authority.ts:2074, 2707-2709`,
`sync/service.ts:2161-2162`) : le compte de « 10 lecteurs » est à refaire. « Cette branche n'existait pas pour la v7 » est faux :
la ligne `TECH.integrite-audit`, avec `codex/corrections-access`, est déjà à `c502f493` (depuis `a0489c4f`), et aucune branch
[le texte de la transmission s'arrête ici]

---

## 10. Réponses à la relecture de la v9 (historique)

Relecture de la v9 (2026-10-19, clé `sync-documents` de `relectures.json`) : refus, 5 défauts majeurs, 7 mineurs. Chaque
défaut est relu au code de la tête `dfacd919` (`grep`, `sed`), sans sonde exécutée. Verdicts : **corrigé** (conception
changée), **réfuté** (preuve contraire), **question au propriétaire** (seul lui peut trancher). Aucun défaut n'est réfuté.

**Majeur 1 — règle de `projects` et inventaire.** **Corrigé.** Vérifié : huit méthodes font `requireRev` puis `rev + 1`
(`core/projects.ts:282, 309` ; `core/phases.ts:323, 351, 400, 411, 427, 430` ; `core/project-migration.ts:67, 132, 207,
239`) ; la relecture en comptait sept, `revertMigration` s'y ajoute. `requireRev` est rejoué au point et à la réception ;
`pinnedParams` ne fige pas `rev` (`authority.ts:968-986`) ; `phases.ts:428` est un contrôle du statut dans une écriture
captée ; `imports` et `documents` n'ont pas de `replication` (`imports/index.ts:34`, `documents/index.ts:200-201`,
`app/backend-app.ts:164`). Corrections :
- §2.2 « Ligne `projects` » : forme P ; le point réécrit `params.rev` (`pointParams`, comme `analyze` pour les objets) ;
  `rev = params.rev + 1` à la réception ; port au retour pour `rev` et `updated_*` (nouvelle tranche T0p, car l'ordre
  diffère entre l'origine et le point) ; contrôles de statut et de domaine à l'appel et au point seulement ; prérequis de
  `decide` et `close` portés ; port γ qui retire la décision de jalon créée ici. Le repli « `rev` sans effet visible » est
  retiré. `migrate` recalcule les objets sur l'état local : hors de T0n, essai témoin (xvii-m), [O] technique.
- Essais (xvii) a à g : un par méthode, `decide`, `reopen`, `archive`, `unarchive`, `migrate` et `revertMigration` compris.
- `authority.ts` ajouté aux fichiers de T0n et à sa suite (§3.2).
- Inventaire : tous les modules, deux motifs, **48 relevés** (31 + 17), cinq statuts dont `not-replicated` (§2.2, §1.2,
  T0n). Le §1.2 ne range plus `imports` et `documents` parmi les modules captés.

**Majeur 2 — clés étrangères des documents vers les modèles.** **Corrigé.** Vérifié : `documents/migrations.ts:59, 78`,
`db/sqlite.ts:62`, `sync/reduced.ts:251-254`, `sync/realign.ts:993-1003`, `workspace/integrity.ts:15-16`. Constat en plus
[H, raisonnement] : le défaut touche **T3** aussi, puisque les modèles ne sont répliqués qu'en T4 ; un document généré
reçu échouerait dès T3. Correction : migration `documents.0005` (T3) qui reconstruit `document_details` et
`document_versions` sans ces deux clés (aucune table ne les désigne) ; lecture « modèle non disponible sur ce poste » ;
essais T3 (1b), T4 (grant-fk), T4p (12) ; la phrase « Aucune migration n'est nécessaire » est corrigée (§2.2, §2.3, §2.9).

**Majeur 3 — règle P31-6.** **Corrigé.** Vérifié : `core/sync/journal.ts:33-40` ; `documents/service.ts:1972, 1974,
1758-1770` ; `core/contracts/api/documents.ts:616-624, 649, 659, 662`. Corrections (§2.4, T0, T3) :
- méthodes **désignantes déclarées** (`designatingMethods`), raison `designating`, état final nul : l'hôte n'est jamais
  journalisé ni capté ; `generate`, `syncExternal`, `setArchived` et `applyDivergence` ne deviennent pas capturables ;
- `open`, `inDesignated` et `seal` dans **une seule transaction** ; chaque opération désignée est rejouée en une
  transaction ; `setArchived` devient désignante (`[recordVersion?, writeArchived]`), conservation et archivage dans la
  même transaction ;
- l'essai T0 (4) sur une opération captée à deux transactions est remplacé (elle n'est jamais rejouée) ; essais T0 (12),
  T3 (19b), T3 (30).

**Majeur 4 — titres d'objets d'un projet perdu dans le dossier.** **Corrigé.** Vérifié : §2.8 de la v9 gardait « titre lu
dans la copie d'origine avant l'échange ». Correction : l'entrée ne garde que le genre et l'identifiant de l'entité et ce
que la personne a saisi ; nom du projet et titre de l'objet lus à l'affichage, seulement si le compte les lit encore ;
export sans donnée du point ; entrée présentée à son seul compte auteur (§2.3, §2.8, §2.14, T1c (16b), (18)).

**Majeur 5 — D-SD-6 A et `document_version_seen`.** **Corrigé.** Vérifié : la v9 faisait servir la même table à D-SD-13 A
et à D-SD-6 A. Correction : table propre `document_active_content_ack`, posée seulement à la confirmation de
l'avertissement, par geste ; avertissement avant le premier aperçu et avant la première ouverture dans l'éditeur. Cette
règle tient la décision sous les deux lectures du mot « ouverture » : je n'ai pas eu à l'interpréter (§2.3, T3b, §4.1).

**Mineur 6 — D-SD-12 B étendue à la création.** **Question au propriétaire (D-SD-15).** La portée de la garde
(nouvelle version d'un modèle existant, création) est une interprétation du texte de la décision : elle est posée au
propriétaire avec les faits de chaque option (§4.2 point 2) ; « sans autre conséquence » est retiré et remplacé par les
faits (refus α « brouillon déjà présent » hors ligne sous l'option A) ; T4p (11) et le mode `own-account` ne refusent plus
toute écriture hors ligne, seulement les gestes gardés (§2.2 R-ECR-5, §2.9, T4, T4p). T4 et T4p ne sont pas prêtes avant
la réponse.

**Mineur 7 — modèles privés existants passés d'office en `team`.** **Corrigé.** L'écran du passage en équipe fait fixer le
cadre par l'administrateur, puis choisir le mode de chaque modèle par son auteur (défaut proposé `local`), avant l'archive
de départ (`documents.assignInitialTemplateModes`, `PromoteWizard.tsx`) ; essai T4p (14) (§2.9).

**Mineur 8 — « jamais journalisée » dans T4p.** **Corrigé.** Vérifié : `finalState` inscrit `local` une opération non
captée pour la raison `declared` (`journal.ts:34-37`). Le texte dit maintenant « journalisée locale, jamais envoyée ni
rejouée », et la sonde (0) devient un essai qui peut échouer (§2.9, T4p (0)).

**Mineur 9 — fichiers et ordre.** **Corrigé.** (1) `sync-capacites-equipe.test.ts` : suite T0n → T0m → T6r, fichier ajouté
aux trois tranches ; (2) `sync/service.ts` ajouté à T1c et à sa suite ; (3) `core/index.ts` ajouté à la table des suites
(T0r → T0n → T4) ; (4) `authority.ts` ajouté à T0n (§3.1, §3.2).

**Mineur 10 — références périmées.** **Corrigé.** `meetings/service.ts:1200, 1302` ; `sync/index.ts:610-636` ;
`sync-capacites-equipe.test.ts` aux lignes 934, 956, 994, 1005, 1016 ; `connectors/service.ts:967, 1178` (et non 1103)
(§0, §2.2, §2.7, §2.16, §2.17, T0m).

**Mineur 11 — essais ou dépendances faibles.** **Corrigé.** pc3-close : résultat fixé (seconde clôture refusée au point,
conflit γ, bilan versé au dossier, une seule décision de clôture) ; T11 (8) devient un essai sans connecteur (mode
`coedition` refusé avant T13), (8) et (8b) d'un connecteur passent en T13 ; T13 n'est plus prête (T12, CF-S, CF-X, X4)
(T0n, T11, T13, §3.3).

**Mineur 12 — doublons et déclaration propre au poste du dossier.** **Corrigé.** Clé unique (`origin_operation_id`,
`kind`, `item_key`), ligne vide après effacement, déclaration dans `stationTables` et `stationFileDirs` du module `sync`,
report entier au réalignement, colonne `origin_project_id` (une colonne `project_id` aurait été filtrée par l'étape 6,
`realign.ts:951-977`) ; essais T1c (11), (17), (19) (§2.3, §2.8, T1c).

**Ce que j'ai changé en plus, trouvé en vérifiant** :
- critère strict des tranches prêtes : seules **T1c, T2b et T12** le tiennent ; les autres attendent une tranche, un
  chantier en cours (R par CH-40, DATA par `TECH.integrite-audit`, K par CH-49, `fuites-historique-listes`) ou une réponse
  du propriétaire (§3.3) ;
- `recoverableStation` sort de T1c vers **T1d**, pour que T1c ne touche pas `types.ts`, partagé avec une tranche prête de
  `uc08-visibilite` ;
- le résumé de l'événement `generated` nomme le modèle (`documents/service.ts:1575-1582`) : pour un modèle privé `local`
  ou `own-account`, il dit « modèle privé » (§2.9, T4p (13)) ;
- `pinnedParams` exige une seule entité (`authority.ts:977`) : la mise en œuvre (i) de P-PUB ne vaut que si la
  publication n'écrit qu'une entité (§2.9).

**Décisions encore ouvertes** : D-SD-14 (T2c) et D-SD-15 (T4, T4p), au propriétaire ; le reste est technique ou de
coordination (§4.2). **Limites de cette révision** : aucune sonde exécutée ; les constats nouveaux sur T3 (clés
étrangères) et sur l'ordre au retour de la ligne `projects` sont des raisonnements [H], chacun avec un essai qui échoue
sans la pièce prévue ; les fiches voisines ont été relues seulement pour les fichiers des tranches prêtes.

---

## Annexe E — relecture d'architecte de la v10 (2026-10-19), reprise de son texte ; réponses au §11

Verdict : **refus** (`approve: false`). Défauts, dans l'ordre de la relecture :

1. **Majeur** — T1c (déclarée prête) ne peut pas tenir sa règle du dossier, et la v10 ramène elle-même le défaut majeur 4
   par un autre chemin. L'entrée `operation` doit garder « ce que la personne avait saisi (champs lisibles de
   `params`) », « jamais une valeur lue dans une copie ». Aucune déclaration ne dit quels paramètres sont saisis, et T1c
   s'interdit de toucher `types.ts`. (a) Les prérequis de `decide` et `close` passent par `session.pinParams` ;
   `CheckResult.failing` contient le titre d'objets existants (`core/contracts/entities.ts:301-307`). (b) L'instantané de
   `baselines.capture` (objets, jalons, budget, `core/baselines.ts:74-87`) est porté par `pinParams`. (c) Les opérations
   désignées par `applyDivergence` portent des valeurs lues dans une version de document. (d) La fiche `assistants`
   (O-4 (d)) demande déjà une déclaration, méthode par méthode, des paramètres saisis. Effet : titres et montants du point
   au dossier, à l'export et aux sauvegardes (R-48, SEC-B-17, §2.14, (xvi)(d)). Il faut un contrat avant T1c, ou T1c
   retirée des tranches prêtes.
2. **Majeur** — La ligne `projects` (T0n) et A5 se heurtent aux tables figées du noyau. `milestone_decisions` :
   `no_update`, `no_delete` (`core/migrations.ts:208-212`) ; `project_baselines` : `UNIQUE (project_id, number)`,
   `no_update`, `no_delete` (`:221-235`). (1) Le port γ de `decide` et `close` ne peut pas retirer la décision ; le résultat
   de pc3-close ne peut pas être atteint. (2) Le numéro d'une référence ne peut pas être donné par le point après coup :
   deux captures concurrentes violent l'unicité à la réception (`receivedFailed`). Par R-ECR-5, ces lignes devraient être
   écrites au retour, ou la règle d'immuabilité levée.
3. **Majeur** — Méthodes captées par erreur dès T3 (`api/dispatcher.ts:66-76`, `workspace/session.ts:262-266`). (a) Les
   méthodes de modèle partiraient au point avant T4, sans R-ECR-7 ni P-PUB. (b) `refreshWorkingCopy`,
   `adoptPendingVersions`, `pathToOpen`, `previewFile`, `previewPdf` (dès qu'elles écrivent `document_version_seen` ou
   `document_active_content_ack`) seraient captées et rejouées ailleurs ; les gardes de D-SD-13 A et D-SD-6 A sauteraient
   sur un autre poste du même compte. Précédent : `recordings/index.ts:107`. T3 doit déclarer ces méthodes non captées,
   avec un essai qui échoue s'il en manque une.
4. **Majeur** — D-SD-9 A tenu en partie. Les opérations `local` (`too-large`, `multi-transaction`, `interrupted`,
   `declared` sur des tables répliquées) ne sont ni réappliquées (`sync/service.ts:1822`) ni gardées
   (`realign.ts:866-871`) ; leur effet disparaît au réalignement d'un projet gardé ; A5 en crée un cas (« locale / trop
   gros »). [H] Une opération `old-node` / `not-registered` perd aussi son effet local au réalignement, puis son retour
   est sauté.
5. **Mineur** — Critère « prête » incohérent avec le registre : CH-40 « accepté » ne bloque pas (l. 47-48) ; CH-79 à CH-82
   et CH-87 « actifs » ne sont pas cités ; la reprise du 2026-10-14 (l. 311-316) non plus ; le [V] « Aucun chantier en
   cours sur ces fichiers » de T1c est faux d'après le registre. P-8 à trancher dans un sens unique, listes à refaire.
6. **Mineur** — D-SD-5 en équipe : la borne de 1 Gio de l'état servi (`sync-server/server.ts:107`, `sync/index.ts:333`,
   `sync/service.ts:4004` ; état servi = sauvegarde de l'espace du point, `authority.ts:552-560`) n'est pas traitée [H, à
   sonder].
7. **Mineur** — (1) La garde de D-SD-13 A lit `document_version_seen` sans compte. (2) `designating` doit primer
   `local-path` ; T0 (12) et T3 (25) ne le vérifient pas.
8. **Mineur** — Phrases périmées : §3 « Toutes les décisions … sont prises » ; CA-12 « K le construit en T3 » ; risque
   « coedition refusée sans connecteur « conçu » » ; « Portée de ligne `account` (T4p, essai 2) » ; risque « « Conçu » lu
   comme « testé » (T11 (8), (8b)) » ; risque « Valeur du point dans le dossier — parade : aucune valeur lue » ; suite de
   `types.ts` qui compte T11.

Résumé de la relecture : « Fiche v10 refusée : quatre défauts majeurs subsistent, et la v10 en introduit elle-même deux
par ses nouvelles pièces (`pinParams`, `pointParams`). » Tranches prêtes selon elle : T12 ; T2b sur le fond (CH-79) ;
T1c non prête.

---

## 11. Réponses à la relecture de la v10 (historique)

Relecture de la v10 (2026-10-19, annexe E) : refus, 4 défauts majeurs, 4 mineurs. Chaque défaut est relu au code de la
tête `dfacd919` (`grep`, `sed`, `git blame`), sans sonde exécutée ni arbre créé ; le dépôt est inchangé. Verdicts :
**corrigé** (conception changée), **réfuté** (preuve contraire), **question au propriétaire** (seul lui peut trancher).
Aucun défaut n'est réfuté.

**Majeur 1 — champs saisis au dossier, `pinParams`.** **Corrigé.** Vérifié : `CheckResult.failing: { id, ref, title }[]`
(`entities.ts:301-307`) ; instantané `{ methodVersion, items, milestones, budget }` (`baselines.ts:75-79, 87`) ;
`applyDivergence` écrit par `runServiceOperation` des valeurs lues dans la version (`documents/service.ts:2354-2371`).
Corrections :
- **liste blanche** des champs saisis, méthode par méthode, dans un fichier de K, `sync/recovery-fields.ts` (T1c) : une
  entrée `operation` ne garde que ces champs ; tout autre champ des paramètres est exclu (§2.3, §2.8, §2.14) ;
- une opération désignée prend les champs de sa **méthode désignante** (colonne `sync_ops.designated_by`, T0) ;
  `applyDivergence` déclare `{ fields: [] }` : aucune valeur lue dans un document n'entre au dossier ;
- champs portés et réécrits déclarés : `pinnedFields` (T0 ; `pinParams` refuse en mode d'essai une clé non déclarée) et
  `pointFields` (T0n) ; l'essai de structure `recovery-fields-inventory.test.ts` échoue si un champ déclaré saisi en fait
  partie, si une méthode n'est pas classée, ou si un champ n'existe pas dans le schéma (§2.8, T1c (20), T0, T0n) ;
- essais : T1c (16c) liste blanche ; T0n (rf-pin) : décision de jalon et référence d'un projet perdu sans `checks` ni
  instantané ; (xvi)(d) étendu ;
- T1c ne touche toujours pas `types.ts` : le contrat est un fichier de K, sur le modèle de l'inventaire de R-ECR-7a ; la
  demande O-4 (d) d'`assistants-projet-admin` est tenue par la même liste (`{ fields: [], counts: ['proposals'] }`), et
  O-4 (c) par `columns` de `recoverableStation` (T1d).
T1c reste « prête » : le contrat existe dès son premier jour (§3.3).

**Majeur 2 — tables figées du noyau.** **Corrigé pour la conception ; question au propriétaire D-SD-16 pour la règle
métier.** Vérifié : déclencheurs `milestone_decisions_no_update` et `_no_delete` (`core/migrations.ts:208-212`),
`project_baselines` `UNIQUE (project_id, number)` et ses deux déclencheurs (`:221-235`) ; `recordDecision` dans la
transaction de l'appel (`phases.ts:277-293, 336, 410`) ; numéro `MAX + 1` local (`baselines.ts:74`) ; les seules
suppressions sous déclencheur levé se font dans une copie de préparation (`realign.ts:1011-1017`, `station.ts:131-136`).
Trouvé en plus : `meeting_minutes` a la même nature (`meetings/migrations.ts:85-93`) et `publishMinutes` calcule sa
version et lit le brouillon sur le poste (`meetings/service.ts:1340-1362`) [H, non sondé]. Corrections :
- T0n ne retire plus aucune ligne figée : `decide`, `close` et `capture` refusés au point donnent un conflit γ avec
  « prendre acte » seul, limite écrite ; essais (xvii-h) et T0r (pc9) rouges si un port tente un `DELETE` (§2.2 point 6,
  tableau des causes, T0n) ;
- le numéro d'une référence sort de T0n ; `pointParams` ne porte plus que `rev` en T0n ;
- R-ECR-5 étendue aux lignes figées (§2.2) : en équipe, écrites sur le poste au retour seulement (`appliedOnReturn` et
  `onApplied`, avancés de T3 à T0p), numéro donné par le point, refus α. Ce changement modifie ce que la personne voit
  hors ligne (« clôture en attente du point »). Aucune décision ne le couvre : **D-SD-16** posée au propriétaire, options
  A (en attente), B (connexion exigée), C (comportement actuel, divergence dite), D (levée de l'immuabilité pour le seul
  retrait ou la renumérotation sur le poste d'origine), recommandation A [P] (§4.2 point 3) ;
- tranche nouvelle **T0j** (non prête) et sous-tranche **T0m-p** ; pc3-close et A5b y passent, avec les résultats fixés
  sous l'option A.

**Majeur 3 — méthodes de Documents captées par erreur dès T3.** **Corrigé.** Vérifié : `uncapturedReason`
(`dispatcher.ts:66-76`) rend `null` pour une méthode d'un module déclaré sans chemin local ; une transaction est signalée
dès qu'elle change une ligne, table propre au poste comprise (`session.ts:258-270`) ; précédent
`recordings/index.ts:107` ; liste des méthodes `documents.*` (`catalog.ts:271-316`). Corrections (§2.4, T3, T4) :
- T3 classe **chaque** méthode `documents.*` dans une seule liste : captées, désignantes, `uncapturedMethods` (méthodes de
  modèle jusqu'à T4, `adoptPendingVersions`), `stationMethods` (déclaration nouvelle : `refreshWorkingCopy`, `pathToOpen`,
  `previewFile`, `previewPdf` et les autres lectures ; raison `station`, jamais journalisées) ;
- T4 retire les méthodes de modèle de `uncapturedMethods` ; T4p ajoute `markStationOnly` ;
- essais T3 (25d) (structure, rouge si une méthode manque ou figure deux fois) et (25e) (comportement : rien au point,
  rien sur A2 ni B, marques jamais posées sur un autre poste du même compte, empreintes inchangées par un appel
  `stationMethods`) ; T3v (10b).
Limite écrite : une méthode `stationMethods` qui écrirait une table répliquée n'est pas détectée par le code (§2.4).

**Majeur 4 — D-SD-9 A pour les écritures `local`.** **Corrigé.** Vérifié : `reapplyAfterRealign` ne prend que `pending`
(`service.ts:1822`) ; le report compte seulement les créations non réappliquées (`realign.ts:866-871`) ; le [H] de la
relecture est confirmé par lecture : le renvoi explicite remet `reason = NULL` (`service.ts:2598`) et le retour est sauté
sauf marque `at-return` (`:2931-2934`) ; `sync_ops.transactions` existe (`sync/index.ts:44-63`). Corrections (§2.8,
T1c) :
- une entrée `operation` pour toute écriture de ce poste ni acceptée ni réappliquée, projet perdu ou gardé : `refused`,
  `local` sauf `in-point-state`, `interrupted` avec au moins une transaction ; sauf méthode classée sans effet répliqué ;
  avec les fichiers des objets créés présents sous `objectFileDirs` (cas du document importé avant T3, perte notée au
  registre l. 426-427) ;
- écritures renvoyables d'un projet gardé : réappliquées comme les écritures en attente ; en cas d'échec, marque
  `sync_ops.effect_absent`, entrée versée, et effet appliqué au retour du point, sans écraser `reason` ;
- essais T1c (16d), (16e), (16f), rouges à la tête ; la lecture [C] du §2.8 (« tout ce que le poste a fait et que le
  point n'a pas accepté ») est désormais tenue.

**Mineur 5 — P-8.** **Corrigé.** Vérifié : légende (l. 47-48), reprise du 2026-10-14 (l. 311-316), `git blame` des lignes
CH-40 (2026-09-30), CH-79 à CH-82 et CH-87 (2026-10-11), `TECH.integrite-audit` (2026-10-12) ; usage de la coordination
depuis la reprise (`sync-fichiers-hors-portee`, `realign-copie-chaque-cycle` lancés sur la zone de CH-80, l. 357-366,
432-438) ; `fuites-historique-listes` sans commit d'intégration. Lecture unique [C] au §1.4 : lignes ouvertes avant la
reprise suspendues ; « accepté » non bloquant ; seul `fuites-historique-listes` en cours ; moment A avant toute tranche ;
P-8 refaite si un chantier est relancé. Listes refaites (§3.3) : **prêtes T1c, T2b, T6b, T12** (T6b devient prête :
`fuites-invite-produits` et ACC-5 de `uc08-visibilite` ne sont plus prêtes dans sa v11, et T6b, intégrée seule, ne change
aucun module) ; T0 n'est pas prête parce qu'elle partage trois fichiers avec T1c, et non plus à cause de DATA ou de R.
Le [V] de T1c est réécrit : CH-80 est cité et dit suspendu.

**Mineur 6 — état servi de plus de 1 Gio.** **Corrigé (conception) ; seuil réel [H, à sonder].** Vérifié : bornes
`server.ts:107, 277`, `sync/index.ts:333, 479`, `sync/service.ts:1514, 4004` ; état servi = `backup.create`
(`authority.ts:552-560`) ; une sauvegarde contient tout `files/` sauf les sauvegardes automatiques (`archive.ts:203-235`,
`format.ts:130-132`). Correction : tranche nouvelle **T3e** (état servi sans les octets des fichiers gérés, lus ensuite
par `/v1/contents` avec la reprise de T3d ; capacité `snapshot-lean-v1` ; sonde de départ rouge à la tête) (§1.2, §2.12,
§2.15, §3.1, §3.2).

**Mineur 7 — garde par compte ; ordre des raisons.** **Corrigé.** (1) `document_version_seen` gagne `account_id` ;
« revalider » n'est offert qu'au compte qui a ouvert la version arrivée sur ce poste ; essai T3v (10b) (§2.3, §2.7).
(2) `designating` est testé avant `local-path` (ordre écrit au §2.4) ; essais T0 (12b) et T3 (30b) (aucune ligne d'hôte,
ni `pending` ni `local / local-path`, pour `importFile` et `importVersion`).

**Mineur 8 — phrases périmées.** **Corrigé.** §3 : trois décisions ouvertes nommées ; CA-12 : T0p ; risques : coédition
« refusée tant qu'aucun connecteur n'a passé son essai de connexion réussi et tracé » ; « portée de **table** `account`
(T4p, essai (6)) » ; « T11 (8) ; T13 (8), (8b) » ; parade du dossier remplacée par la liste blanche et son essai ; suite
de `types.ts` sans T11 (§2.12, §3.2) ; ligne de risque « Recouvrement CH-40 » remplacée par la relance d'un chantier
suspendu.

**Ce que j'ai changé en plus, trouvé en vérifiant** :
- `meeting_minutes` est figée et `publishMinutes` lit version et brouillon sur le poste : ajouté à R-ECR-5, à D-SD-16 et
  à T0m (T0m-p) [H, non sondé] ;
- `appliedOnReturn` et `onApplied` passent de T3 à T0p (T0j en a besoin) ;
- T6b se suffit : ses essais ne demandent plus le port au retour ((h1) et (assoc-2) complets restent en T4) ;
- documents de la coordination hors de la disjonction des tranches prêtes, comme `connecteurs-familles` §3.5 ;
- [O] perte au réalignement d'une extension installée (registre l. 426-428) : hors de cette fiche, la coordination
  nomme son responsable (§4.2 point 10).

**Décisions encore ouvertes** : D-SD-14 (T2c), D-SD-15 (T4, T4p) et **D-SD-16** (T0j, T0m-p), au propriétaire ; le reste
est technique ou de coordination (§4.2). **Limites de cette révision** : aucune sonde exécutée ; les effets des lignes
figées (refus, numéros en double, compte rendu), la perte d'effet d'une écriture renvoyable et le seuil de l'état servi
sont lus dans le code, non sondés [H] ; chacun a un essai qui échoue sans la pièce prévue (T0j pc3-close et A5b, T0m-p,
T1c (16f), T3e (1)). Les fiches voisines ont été relues pour les fichiers de leurs tranches prêtes seulement, dans leur
état du 2026-10-19 ; elles sont elles-mêmes en révision.


## Annexe F — relecture d'architecte de la v11 (2026-10-19), reproduite telle qu'elle a été transmise ; réponses au §12

- **major** — Le majeur 1 n'est corrigé qu'en partie. La liste blanche se fait par chemin de paramètre. Or les écrans renvoient des valeurs que la personne n'a pas saisies. `src/renderer/features/projects/ItemEditor.tsx:174` envoie `title: currentTitle` à chaque `items.update` ; seul `fields` est un écart, calculé aux lignes 166-171. `ProjectSheet.tsx:47` envoie `name`, `code` et `description` à chaque `projects.update`. Si `title` et `name` sont dans la liste (le §2.8 donne `title` en exemple), l'entrée `operation` d'un projet perdu garde le titre existant de l'objet et le nom du projet. Ce sont des valeurs du point. Cela contredit le §2.8 (« Le nom du projet et le titre de l'objet ne sont jamais stockés »), le §2.14, l'essai (16b), R-48 et SEC-B-17. Si on les retire de la liste, un renommage saisi est perdu, ce qui contredit D-SD-9 A. Les essais (16b) et (16c) peuvent passer avec des paramètres faits à la main alors que le vrai client fuit. Correction : ne garder que les clés de la liste dont l'opération a réellement changé la valeur (avant et après dans ses événements, lus dans la copie d'origine avant l'échange). Rejouer (16b) avec les paramètres réels d'ItemEditor et de ProjectSheet. T1c n'est pas prête tant que ce point reste ouvert.
- **major** — Le correctif du majeur 4 crée une divergence. T1c réapplique les écritures `old-node` sans savoir si le point les a déjà. `old-node` désigne les opérations en attente d'un espace copié ou restauré comme copie (`sync/service.ts:557-571` ensureCopy, aussi `:1972` et `:3137`). Le dossier d'origine peut les avoir déjà envoyées. C'est pour cela qu'elles ne sont jamais renvoyées en silence, et que le point est idempotent (`authority.ts:689-700`, statut `duplicate`). T1c (§2.8, essai 16f) les rejoue sur la copie préparée, qui contient déjà leur effet et les écritures postérieures de l'équipe. Le rejeu se fait en `source: 'received'` (`service.ts:1852`). Il n'est sauté que si tous les `createdIds` sont présents (`:1835`). Conséquences : (a) une modification sans contrôle de `rev` écrase sur ce poste une valeur plus récente de l'équipe, d'où une divergence durable et silencieuse ; (b) une modification avec `requireRev` échoue en CONFLICT. Dans le cas (b), la marque `effect_absent` est posée et une entrée « travail non retenu » est versée pour un travail que l'équipe a bien retenu. La marque n'est jamais levée, car l'opération n'est plus jamais servie. L'essai (16f) porte justement sur une « restauration comme copie », mais sans le cas « déjà acceptée via le dossier d'origine ». Correction : ne pas réappliquer `old-node` ; verser l'entrée, poser `effect_absent`, et n'appliquer l'effet que si le point sert l'opération renvoyée (et non `duplicate`). Ajouter un essai où le dossier d'origine a synchronisé.
- **major** — Les faits de D-SD-16 sont faux ; sondé à `dfacd919`. Il en va de même de l'effet (b) du §2.2 (R-ECR-5 lignes figées), du risque « numéro de référence en double (`receivedFailed`) » et des essais A5b et T0m-p. Sonde : arbre détaché sous /dev/shm, `chain({audit:true})` de `sync-capacites-equipe.test.ts`, arbre retiré ensuite. (1) A et B capturent chacun une référence hors ligne. Les trois synchronisations donnent `receivedFailed` = 0. Le point et A ont RA=2, RB=3 ; B a RB=2, RA=3 ; seule `project_baselines` diffère. Il n'y a ni violation d'unicité, ni refus, ni conflit : le même numéro désigne deux références officielles différentes, en silence. (2) Comptes rendus publiés concurremment : la publication de B est refusée au point (VALIDATION « Indiquez le motif de la correction »). Celle de A échoue sur B pour la même raison, après le CONFLICT du brouillon. Il y a 2 `receivedFailed` ; B garde « v1 Lou : Texte de B » et l'équipe « v1 Camille : Texte de A ». La question au propriétaire dit pourtant « l'un des postes ne peut plus recevoir la référence de l'autre ». L'option C promet une ligne « montrée non retenue par le point » ; dans le cas des numéros, rien n'est refusé, donc rien n'est montré. La description de C induit donc en erreur. Pour A5b, « rouge à la tête (unicité violée sur B) » donne une mauvaise cause. Pour T0m-p, « versions 2 et 3 partout » ignore le conflit préalable du brouillon. Il faut corriger la question avant de la poser.
- **major** — `stationMethods` (correctif du majeur 3) contamine l'opération appelante. À `api/dispatcher.ts:243-245`, un appel imbriqué qui a une raison rend toute l'opération non capturable. Seule exception : `undeclared` sans écriture. T3 déclare des lectures en `stationMethods` avec la raison `station` : `getTemplate`, `listTemplates`, `get`, `list`, `search`… Une opération captée qui en appelle une devient `station`. `finalState` rend alors nul et la ligne est retirée du journal (`sync/service.ts:1313-1316`) : l'opération n'est jamais envoyée. Cas concret : `packs.create` appelle `documents.getTemplate` en imbriqué (`packs/service.ts:154`). Les packs sont synchronisés (D-SD-0 A, T7) : un pack créé avec un modèle resterait sur son poste, sans signal. Aujourd'hui ces lectures sont `undeclared` et l'exception les protège. L'essai (25e) ne teste que des appels directs. Correction : une méthode `stationMethods` qui n'écrit pas ne doit pas changer la raison du parent (même exception que `undeclared`), ou bien il faut une raison distincte. Ajouter un essai d'appel imbriqué depuis une méthode captée.
- **minor** — T1c ne fixe pas les droits de `sync.recovery.list`, `open`, `export` et `delete`. Sans précision, ils prennent la règle par défaut (`core/access/catalog.ts:638-640` : écriture, portée espace). Un compte en lecture seule ou un compte dont le droit d'écriture a été retiré ne peut alors ni lister, ni exporter, ni effacer ses entrées. Ce sont justement les cas de D-SD-9 A (« écriture refusée »). Le précédent est `sync.journal` et `sync.conflicts`, déclarées `always` (catalog.ts:538-560, motif « présentés même après un retrait de droits »), avec un plafond compté dans `tests/unit/access.test.ts:80-100`. Il faut ajouter ces deux fichiers à T1c (aucune tranche prête voisine ne les touche), plus un essai avec un compte en lecture seule. Il faut aussi ajouter une suite de `catalog.ts` au §3.2, puisque T3 le modifie aussi.
- **minor** — La forme du contrat `writeForm` de T6b ne correspond pas à la règle. `ReplicationDeclaration` est déclarée par module (`src/backend/modules/types.ts:287`). T6b y ajoute une valeur unique `writeForm?: 'A' | 'P' | 'L'`, alors que le §2.2 dit « forme de la table » et « jamais deux formes sur une même table ». Le noyau porte `projects` (forme P) et d'autres tables. `supersededEqualWrite` ne connaît que `entityKind` (`core/sync/conflicts.ts:299-306`). T6b est le premier commit de la suite de `types.ts` : il faut indexer la déclaration par table ou par genre d'entité avant de la figer.
- **minor** — Des faits sont devenus périmés pendant la relecture. La tête a avancé : `fuites-historique-listes` est intégré (`e7c7ed4d`, registre l. 444). Sont à revoir : « seul chantier en cours » (§1.4, §3.3), le blocage de T3a et le §4.2 point 6. La fiche `assistants-projet-admin` est en v7 (la fiche cite la v6) ; sa conclusion « aucune tranche prête » est inchangée.
- **minor** — [H, non sondé] Classer `connectors.*` en `{ fields: [] }` par défaut verse au dossier une entrée `operation` pour chaque appel de connecteur journalisé `local / declared`, au premier réalignement. Avec des relevés périodiques, l'écran « Travail non retenu » risque d'être noyé sous des entrées qui ne sont pas du travail de la personne au sens de D-SD-9. Il faudrait regrouper ces entrées par méthode ou justifier le classement, après avoir vérifié la fréquence réelle de ces appels.

---

## 12. Réponses à la relecture de la v11 (historique)

Relecture de la v11 (2026-10-19, annexe F) : 4 défauts majeurs, 4 mineurs. Chaque défaut est relu au code de la tête
`4a291a08` (`grep`, `sed`, `git show`, `git diff dfacd919 4a291a08`), sans sonde exécutée ni arbre créé ; le dépôt est
inchangé. Verdicts : **corrigé** (conception changée), **réfuté** (preuve contraire), **question au propriétaire**.
Aucun défaut n'est réfuté ; aucune question nouvelle n'est posée au propriétaire.

**Décisions du 19 octobre 2026 appliquées (consigne (1)).** D-SD-14 A, D-SD-15 B et D-SD-16 A sont citées mot pour mot
au §4.2 et remplacent les trois questions de la v11 :
- D-SD-14 A → T2c définie et prête (§3.1) ; §1.2, §1.6, §2.1, §2.15, §5 mis à jour ;
- D-SD-15 B → garde de connexion pour `publishTemplateVersion` et `importTemplateVersion`, création permise hors ligne
  (§2.2 R-ECR-5, §2.4, §2.9 ; T4, T4p : essais réécrits) ; les « faits par option » de la v11 sont retirés ;
- D-SD-16 A → règle unique au §2.2 R-ECR-5 (sans options B, C, D) ; T0j et T0m-p définies ; refus α avec « garder » ou
  « verser au dossier » ; pendant l'attente, mêmes refus à l'appel que ceux que la personne voit aujourd'hui après le
  geste (clôture, phase, publication), sans règle métier nouvelle [P, justifié au §2.2].
Les autres décisions du 19 octobre qui touchent la fiche sont citées avec leur effet : Q-PART, Q-DOC, Q-COPY, Q-ACC-W,
Q-DES (T5), Q-RO (T0m-p), D-AP-1 et D-AP-2 (T1d, mode `keep`), Q-CF-B (T13), Q-CF-E (T13, sans changement).

**Tranches intégrées (consigne (3)).** T6b (`d7bd07e2`) et T2b (`27160be4`) sont marquées intégrées au §3.1, avec ce
qu'elles livrent et ce qu'elles laissent ; `uc08-T0`, `uc08-T1e`, CF-E1a et CF-E0 (fiches voisines) et
`fuites-historique-listes` (`e7c7ed4d`) sont notés intégrés (en-tête, §1.4, §1.5). T12 est notée refusée au second tour et
« à reprendre » (registre l. 465-468).

**Majeur 1 — liste blanche par chemin : valeurs du point au dossier, ou renommage perdu.** **Corrigé.** Vérifié :
`ItemEditor.tsx:174` envoie `title: currentTitle` à chaque `items.update` (seul `fields` est un écart, `:166-171`) ;
`ProjectSheet.tsx:47` envoie `name`, `code`, `description` à chaque `projects.update` ; `items.update` et
`projects.update` écrivent dans l'événement les seules clés changées (`core/items.ts:273-277`,
`core/projects.ts:298-304`) ; `sync_ops.changes` les garde déjà à l'inscription de l'opération (`sync/index.ts:120`,
`sync/service.ts:1211-1257`). Corrections (§2.3, §2.8, §2.14, §3.1 T1c) :
- chaque entrée de la liste des champs saisis dit sa sorte, `create` ou `update` ; un champ `update` n'est versé que si
  `sync_ops.changes`, lu dans la copie d'origine avant l'échange, porte sa clé avec `before` ≠ `after` ; la valeur versée
  est `after` ; `before` n'est jamais lu pour le dossier ; un champ `create` n'est versé que si l'opération a créé son
  entité ; `changes` absent : aucune valeur, seulement libellé, date, motif (limite écrite au §2.15) ;
- une clé calculée par formule figure dans `changes` mais jamais dans les paramètres (`core/items.ts:169, 268`) : jamais
  versée ;
- conséquence : le titre et le nom **en place** n'entrent jamais au dossier ; un renommage saisi y entre (D-SD-9 A) ; la
  phrase du §2.8 est précisée (« le nom du projet et le titre de l'objet tels qu'ils sont en place ne sont jamais
  stockés ; un titre ou un nom saisi l'est »), et le §2.14, (xvi)(d) et le risque correspondant la suivent ;
- essais : T1c (16b) rejoue les paramètres **exacts** des deux écrans, et un renommage ; (16b-src) relit la source des
  deux écrans et échoue si une clé s'ajoute à l'appel sans être couverte ; T1c reste prête parce que la règle
  n'emploie qu'une colonne existante.

**Majeur 2 — écritures `old-node` rejouées au réalignement.** **Corrigé.** Vérifié : `ensureCopy` passe les opérations
en attente « ancien nœud » (`sync/service.ts:558-570`, aussi `:1972`, `:3137`) ; le point rend `duplicate` sans rejouer
(`authority.ts:689-700`), avec `seq` et `original` (`core/sync/protocol.ts:195-205`) ; `reapplyAfterRealign` rejoue en
`source: 'received'` (`sync/service.ts:1852`) et ne saute que si tous les `createdIds` sont présents (`:1835`) ; le tirage
saute une opération connue (`:2933`). Corrections (§2.3, §2.8, §3.1 T1c) :
- le réalignement **ne rejoue jamais** une écriture renvoyable ; il pose `effect_absent` et verse une entrée qui dit que
  l'écriture a peut-être déjà été retenue depuis un autre dossier ;
- au renvoi explicite : `applied` → effet appliqué quand le point sert l'opération au tirage ; `duplicate` d'origine
  `applied` déjà dans l'état servi (`seq` au plus `last_seq`) → rien n'est appliqué, marque levée, entrée annotée
  `retained-elsewhere` ; `duplicate` dont le `seq` dépasse `last_seq` → la marque reste et le tirage rejoue l'opération à
  son passage, même venue d'un autre nœud ; refus → marque levée, entrée annotée `refused` ; une annotation n'est jamais
  un retrait ;
- essais : (16f) dossier d'origine sans synchronisation ; **(16g) dossier d'origine déjà synchronisé, puis valeur plus
  récente de l'équipe** (rouge si la copie l'écrase ; aucun CONFLICT d'une écriture à `requireRev`) ; (16h) écriture
  envoyée par l'autre dossier après l'état servi.

**Majeur 3 — faits de D-SD-16, de R-ECR-5 (b), du risque et des essais A5b et T0m-p.** **Corrigé**, d'après la sonde du
relecteur (reprise [V du relecteur, tête `dfacd919`] ; `core/baselines.ts`, `meetings/service.ts` et `core/phases.ts`
sont identiques à `4a291a08`). Vérifié au code : le numéro est `MAX(number) + 1` lu sur le poste (`baselines.ts:74`), à
l'appel comme au rejeu reçu ; une seconde version d'un compte rendu exige un motif (`meetings/service.ts:1349-1351`).
Corrections : §1.2 (ligne des lignes figées, effets sondés), §2.2 R-ECR-5 (effets (b) et (c) réécrits : aucune
violation d'unicité ni `receivedFailed` pour les références, mais des numéros inversés en silence ; refus au point et deux
`receivedFailed` pour les comptes rendus), tableau des causes (motif de correction ajouté pour `publishMinutes`), essais
(xviii), T0j (A5b compare les lignes `project_baselines` une à une, jamais un compteur ; A5c ajouté), T0m-p ((p1) à (p4) :
la seconde publication sans motif est refusée, la v1 arrivée la première existe partout ; le CONFLICT préalable du
brouillon est un cas à part, (p2)), risque du §5. La question D-SD-16 ayant été tranchée A le 19 octobre, la description
fautive de l'option C n'a plus d'objet ; la règle A, elle, ne dépendait pas de la cause (aucune ligne figée écrite avant
le retour, numéro porté à la réception).

**Majeur 4 — `stationMethods` contamine l'opération appelante.** **Corrigé.** Vérifié : `api/dispatcher.ts:243-245`
(exception limitée à `undeclared` sans écriture) ; `finalState` rend un état nul pour `station` et la ligne est retirée
(`core/sync/journal.ts:33-35`, `sync/service.ts:1308-1316`) ; `packs/service.ts:154` appelle `documents.getTemplate` en
imbriqué ; `packs` n'a pas de `replication` aujourd'hui. Corrections (§2.4, §2.12, T3, T7, §3.2, §5) :
- la politique de capture gagne la liste des méthodes `stationMethods` (`app/backend-app.ts:164-168`) ;
- à `dispatcher.ts:245`, un appel imbriqué d'une méthode de cette liste qui n'a rien écrit ne change pas la raison de
  l'appelante ; s'il a écrit, l'appelante prend `declared` et reste visible au journal, jamais l'état nul ;
- `STATION_METHOD_PATTERNS` inchangés ;
- essais T3 (25f) (appel imbriqué de `getTemplate` et `listTemplates` depuis une opération captée : elle part et arrive
  sur B), (25g) (marque écrite : `local / declared`, ligne visible), (25h) (méthodes du poste inchangées) ; T7 vérifie un
  pack créé avec un modèle.

**Mineur 5 — droits de `sync.recovery*`.** **Corrigé.** Vérifié : `catalog.ts:538-542, 555-559` (`always`, motif « même
après un retrait de droits »), règle par défaut `:638-640`, plafond `access.test.ts:108` (61). T1c déclare
`sync.recoveryList`, `sync.recoveryOpen`, `sync.recoveryExport` (lecture) et `sync.recoveryErase` (écriture) `always`, filtrées
par compte ; plafond relevé à 65 avec leur motif ; `catalog.ts` et `access.test.ts` ajoutés aux fichiers de T1c ; essai
(18b) avec un compte en lecture seule et un compte privé d'écriture ; suite de `catalog.ts` ajoutée au §3.2 (T1c → T3 →
T3d → T11 → T4 → T4p). Les noms passent à deux segments, comme toutes les méthodes du contrat (aucune méthode à trois
segments n'existe, `grep` de `src/core/contracts/api`).

**Mineur 6 — forme du contrat `writeForm`.** **Corrigé par la construction.** T6b a été intégrée le 2026-10-19 avec
`writeForms` **par genre d'entité** (`types.ts:349, 361` ; `authority.ts:954-955, 2647-2653`), la forme que la relecture
demandait. La fiche reprend ce contrat partout : genres `project` (T0n), `document` (T3), `document_template` (T4),
chacun déclaré après T0p ; CA-14 tenu pour le mécanisme (§2.17).

**Mineur 7 — faits périmés.** **Corrigé.** `fuites-historique-listes` est intégré (`e7c7ed4d`, registre l. 439-447) : il
ne bloque plus T3a, T4, T5 (§1.4, §1.5, §3.1, §3.2) ; « seul chantier en cours » est remplacé par « aucun chantier de code
en cours » (§1.4, §3.3) ; l'ancien point 6 du §4.2 est retiré ; T3a devient prête (elle n'attendait T0r que pour l'ordre
d'`authority.ts`, inversé au §3.2). La fiche `assistants-projet-admin` est en v7 (relue dans son état du 2026-10-19) ;
la fiche ne s'appuie plus sur les tranches prêtes des fiches voisines, en révision le même jour : la disjonction se refait
au moment A (§3.3).

**Mineur 8 — entrées des connecteurs.** **Corrigé.** Vérifié : aucun relevé périodique n'est lancé par les écrans des
connecteurs (`grep setInterval` dans `renderer/features/connectors` : aucun ; `connectors/mail-wire.ts:261` surveille un
échange en cours) ; chaque relevé est un geste de la personne. Corrections : T1c classe chaque méthode `connectors.*`
selon les tables qu'elle écrit (`'no-replicated-effect'` pour les seules tables propres au poste,
`connectors/index.ts:33-37` ; `{ fields: [] }` pour une table répliquée) ; l'écran regroupe les entrées d'une même
méthode, d'un même projet et d'un même jour (essai (21)) ; le stockage reste une entrée par opération.

**Tranches prêtes (consigne (4))**, dans l'ordre de lancement recommandé, fichiers disjoints deux à deux, aucun chantier
de code en cours, aucune question ouverte (§3.3) :
1. **T1c** — `src/backend/modules/sync/{realign,station,index,recovery,recovery-fields,service}.ts`,
   `src/core/contracts/api/sync.ts`, `src/core/access/catalog.ts`, `tests/unit/access.test.ts`,
   `src/renderer/features/sync/{RecoveryFolder,SyncPage}.tsx`, essais nouveaux ;
2. **T2c** — `src/backend/modules/documents/{index,one,service}.ts`, messages éventuels de
   `src/renderer/features/documents/**`, `tests/integration/documents-sans-borne.test.ts`,
   `tests/integration/documents-one-gros.test.ts` ;
3. **T3a** — `src/backend/modules/access/service.ts`, `src/backend/sync-server/authority.ts`,
   `src/backend/modules/sync/contents.ts`, `tests/integration/sync-depot-ecrivain-limite.test.ts` (essais existants de
   `/v1/contents` relus) ;
4. **T12** (reprise, documentaire) — note nouvelle sous `docs/conception/`.

**Questions restantes (consigne (5)).** Aucune pour le propriétaire. Points [O] neutres au §4.3 : moments A (point 1),
`STATUS.md:96` (point 2), sources non joignables de T12 (point 4, faits, options (a) et (b), recommandation (a)),
`migrate` (point 5), `.one` illisible hors de D-SD-14 (point 6), extensions (point 8), `meeting_minutes_drafts`
(point 9), mode `keep` de T1d à faire adopter par la fiche `assistants` (point 10).

**Ce que j'ai changé en plus, trouvé en vérifiant** :
- remise des numéros de ligne des sept fichiers de `src` changés depuis `dfacd919`, par comparaison ligne à ligne des deux
  versions ; les lignes changées ont été relues à la main (en-tête) ;
- T3a ne touche plus `sync/service.ts` : le contenu refusé ne retient plus l'opération qui le désigne (`blocksSend`,
  `sync/contents.ts:654`) ; essai (2b) ;
- T2c garde le refus d'octets « préparés » de plus de 16 Mio (ils ne peuvent pas venir du lecteur) et le texte vérifié
  de tout `.one` lisible ;
- estimation : 126 à 185 cycles (T6b et T2b retirées, T2c comptée, T1c et T3 relevées).

**Limites de cette révision** : aucune sonde exécutée ; la cause des effets sondés des lignes figées est celle du
relecteur (tête `dfacd919`, fichiers inchangés depuis) ; l'exactitude de `sync_ops.changes` pour chaque méthode classée
`update` est lue dans le code de `items.update` et `projects.update`, et à vérifier méthode par méthode par T1c (essai de
structure (20)) ; la règle de l'appel imbriqué n'est pas sondée (essais (25f) à (25h)) ; les fiches voisines sont en
révision et leurs tranches prêtes ne sont pas encore arrêtées.

---

## Annexe G — relecture d'architecte de la v12 (2026-10-19), reproduite telle qu'elle a été transmise ; réponses dans la section finale

- **major** — T3a, déclarée prête : (b) peut provoquer une perte silencieuse du fichier pour l'équipe. Défaut confirmé par une sonde. La fiche affirme qu'une opération dont le dépôt a reçu 403 no_write_access « part, et le point la refuse avec son motif ». C'est faux quand l'écriture du compte vient d'une permission de rôle qui porte une règle. decide() sans objet écarte une telle permission (core/access/decision.ts:228-231), comme accountWritesProject (access/service.ts:685-688) et toute version de accountWritesInProject calculée de la même façon. L'opération, elle, est décidée avec l'objet. Le point accepte ensuite une pièce jointe sans contenu au rejeu (meetings/service.ts:930-947, comportement L4.7b D3). Sonde exécutée dans un arbre détaché sous /dev/shm (git archive de 4a291a08), retiré ensuite. Rôle de Lou : lecture, plus meetings.addAttachment sous la règle {op:'filled', field:'date_reunion'}, attribué sur Alpha. À la tête : accountWritesProject(Lou) vaut false ; l'ajout local passe ; le PUT reçoit 403 ; le message dit « jeton refusé … copies masquées » ; l'opération reste pending (blocage, sans perte). Avec la mutation qui applique (b) tel qu'écrit (contents.ts:640-641 : 403 no_write_access n'est plus lu comme un jeton refusé et ne retient plus l'opération) : l'opération est envoyée et passe applied ; la ligne meeting_attachments existe au point et sur A ; le contenu manque au point (HEAD 404) ; A affiche « 1 fichier(s) joint(s) introuvable(s) … sans le fichier » ; B, l'auteur, ne reçoit aucun signal ; les cycles suivants refont le PUT et reçoivent 403 en silence. L'essai (2b) ne couvre que le compte sans aucune écriture. L'invariant « dépôt refusé ⇒ opération refusée au point » n'est ni écrit ni essayé. Il ne tiendra pas non plus pour l'écriture D-UC08-ACC, que le §2.10 fait passer par T3a. Correction : définir accountWritesInProject comme « toute permission d'écriture, avec ou sans règle, dont la portée couvre le projet », plus les chemins hors rôle à venir. Ou bien garder la retenue de l'opération quand le dépôt est refusé, avec un motif présenté. Ajouter un essai avec une permission à règle. T3a n'est pas prête en l'état.
- **minor** — T3a, essais (1) et (3) : la « pièce jointe d'une note » n'existe pas. Seule meeting_attachments est déclarée en managedFiles (meetings/index.ts:82). La seule méthode qui porte un fileRef est meetings.addAttachment, et sa décision porte sur l'objet réunion (catalog.ts:253 ; capture.ts:247-255). Il faut réécrire (1) et (3) avec un écrivain du seul type réunion, et avec un écrivain sous règle (voir le défaut majeur).
- **minor** — T3a, choix (ii). La justification du §3.2 (« chaque poste ne lit un contenu qu'après avoir reçu l'opération acceptée qui le désigne ») est fausse pour un lecteur en retard. La règle porte sur l'état courant du point : une pièce jointe ajoutée puis retirée donne 404, puis un bilan « introuvable(s) » parasite. Cela défait l'intention écrite de L4.7b D1 (« déposé quand même pour que le rejeu des lecteurs le serve », sync/contents.ts:548-551). Le sort de HEAD n'est pas dit, alors que GET et HEAD partagent le même code (authority.ts:2229-2259). Si HEAD est restreint, tests/integration/sync-fichiers-introuvables.test.ts T1 (HEAD 200 sur un contenu déposé que rien ne désigne) casse, et un dépôt pas encore désigné est renvoyé à chaque cycle. Ce fichier et meetings-attachments.test.ts manquent à la liste des essais existants à relire. Le §2.10 (« dont le compte lit l'objet ») contredit le §3.1 (« la décision de lecture par objet est T5 »).
- **minor** — T1c, liste des champs saisis. La correspondance « chemin → clé de changement » est statique par défaut. Or phases.assignRole écrit la clé roles.<roleKey> (core/phases.ts:208), alors que la saisie est le paramètre person. L'essai (13) (« rôle … avec les valeurs saisies ») exige une clé paramétrée ; la fiche doit le prévoir dans le format de recovery-fields.ts. Autre cas : la règle before ≠ after compte comme « écrite » une normalisation. Le trim du titre (items.ts:264) et du nom ou de la description (projects.ts:291-293) le montrent : une valeur du point stockée sans trim (par un import ou un connecteur) entrerait au dossier par ItemEditor ou ProjectSheet. Il faut ajouter ce cas à (16b). Sonde exécutée : avec les paramètres exacts d'ItemEditor, sync_ops.changes ne porte que fields.description, sans le titre ; un enregistrement de ProjectSheet sans changement n'inscrit aucune opération. La règle majeure 1 est donc confirmée.
- **minor** — T1c (16e) : documents.importFile porte sourcePath, sa raison est donc local-path (dispatcher.ts:69-70), et non undeclared. L'essai de structure (20) n'exige pas de classer les modules sans replication, alors que (16e) a besoin du classement de documents.importFile (create, title). Il faut le dire.
- **minor** — T1c, marque effect_absent : l'échec du rejeu au tirage n'est pas spécifié. Après un renvoi applied ou duplicate, le résultat d'envoi écrit une ligne 'own' dans sync_received (sync/service.ts:2811-2820). Un rejeu raté au tirage est alors compté comme reçu (row || r.ok) et n'est ni consigné ni présenté. Il faut dire que la marque reste et que l'échec est montré, et ajouter un cas d'échec à (16f)-(16h).
- **minor** — T2c : l'essai (10) (« mode d'équipe … partie selon §2.4 ») ne peut pas échouer avant T3. Documents n'a pas de replication, et importFile est local-path, donc jamais envoyé. Incohérence : l'en-tête compte trois endroits de refus, T2c en compte quatre (aperçu, index.ts:167).
- **minor** — T12, reprise : sonde de l'environnement le 2026-10-19. onlyoffice.com, collaboraonline.com et learn.microsoft.com sont injoignables (curl 000) ; github.com répond 403 par le proxy. Même les licences ne sont pas vérifiables. Avec l'option (a), la note conclura « non établi » pour les trois services : la « conclusion par service : utilisable ou non » et le critère « sourcée » sont hors d'atteinte. Il faut aligner le contenu et le critère de fin sur (a), ou attendre (b).
- **minor** — Deux références décalées d'une ligne : sync/service.ts:2598 (l'UPDATE … reason = NULL est à :2599) et :1852 (l'appel du rejeu source 'received' est à :1853). Les quelque 35 autres références contrôlées sont exactes.

Synthèse du relecteur (extrait) : « Elle n'est pas approuvable : T3a n'est pas prête. » Décisions « reprises
fidèlement » ; défauts de l'annexe F « tous traités » ; « environ 35 » références contrôlées, deux décalées d'une ligne ;
T1c « prête, sous réserve de mineurs » ; T2c « prête » ; T12 « prête, mais de peu d'usage ».

---

## 13. Réponses à la relecture de la v12 (historique)

Relecture de la v12 (2026-10-19, annexe G) : 1 défaut majeur, 8 mineurs. Chaque défaut est relu au code de la tête
`fcb702ee` (fichiers de `src/` identiques à `4a291a08`, tête de la relecture), sans sonde nouvelle ni arbre créé ; la
sonde du relecteur est reprise telle quelle. Verdicts : **corrigé** (conception changée), **réfuté** (preuve contraire),
**question au propriétaire**. Aucun défaut n'est réfuté.

**Consigne (1) — décisions du 19 octobre.** Elles étaient déjà appliquées par la v12 (D-SD-14 A → T2c ; D-SD-15 B → T4,
T4p ; D-SD-16 A → T0j, T0m-p ; Q-PART, Q-DOC, Q-COPY, Q-ACC-W, Q-DES → T5 ; Q-RO → T0m-p ; D-AP-1, D-AP-2 → T1d ;
Q-CF-B, Q-CF-E → T13) et le relecteur les a trouvées « reprises fidèlement ». `docs/DECISIONS.md` n'a pas changé depuis
(`git diff --stat 4a291a08 HEAD -- docs/DECISIONS.md` : vide) ; les citations des §4.1 et §4.2 ont été comparées de
nouveau par script. Aucune question de cette fiche n'était encore ouverte ; les effets de Q-ACC-W et de D-UC08-ACC sur le
dépôt suivent la nouvelle T3a (§4.1, §4.2).

**Passe interrompue de l'après-midi (scripts `edit1.py` à `edit3.py`, plus `edit4.py`).** Relue lot par lot contre le
dépôt :
- lot 1 (en-tête) : « T12 en cours, quatrième tour, arbre `wf_479d42bf-e3f-1` » était juste quand il a été écrit ; c'est
  faux depuis `f0a70fff` : **corrigé** (« intégrée »). La liste « T1c, T2c, T3a » devient « T2c, T3a, T1c », car la
  nouvelle T3a touche `sync/service.ts` ;
- lot 2 (§1.3 sexies, §1.4, §1.5) : numéros relus et justes (`sync/service.ts:1822`, `:2583-2601`, `:2934` ;
  `sync/index.ts:290` ; `tests/unit/migrations-frozen.test.ts:126` ; `catalog.ts:419-424` ; `access.test.ts:108` ;
  `sync/realign.ts:631`) ; « trois reprises documentaires en cours » et « fiches voisines non approuvées » sont devenus
  faux : **corrigés** (intégrées ; `assistants-projet-admin` v8 et `connecteurs-familles` v12 approuvées, `337d1507`) ;
- lot 3 (§3.2, §3.3, §3.4, §4.3, §6) : « T12 en cours » **corrigé** partout ; FRR après T3a et l'ordre de `catalog.ts`
  (T1c d'abord, puis la T0 des assistants, puis ACC-1b) **gardés** ; le registre (`583f3d9c`) impose déjà « `ap-T0` …
  jamais en même temps que `sd-T1c` » ; la suite de `migrations-frozen.test.ts` est **complétée** (`cf-CF0`, `ap-T0`,
  ACC-1b) ;
- `edit4.py` (entrée de la migration de T1c dans `migrations-frozen.test.ts`) : juste, **gardé**.

**Majeur — T3a (b) : perte silencieuse du fichier pour l'équipe.** **Corrigé.** Vérifié [V, tête] : le `PUT` décide sans
objet (`access/service.ts:685-688`) et écarte une permission à règle (`core/access/decision.ts:229-232`) ou de portée type
ou objet (`:58-61`), alors que l'opération est décidée sur la réunion (`core/access/catalog.ts:253`) ; au rejeu, la pièce
jointe est écrite sans fichier (`meetings/service.ts:930-947`) ; le contrat de capture écrit déjà la règle que la v12
rompait : « `sync` garantit la présence du contenu au point avant d'y faire accepter l'opération »
(`core/contracts/capture.ts:231-233`). La v13 prend **les deux corrections proposées**, qui se complètent (T3a, §2.10,
§3.2, §3.3, §5) :
- (a) `accountWritesInProject` vaut vrai pour toute permission d'écriture, avec ou sans règle (règle non évaluée), dont la
  portée peut couvrir une cible du projet : le cas de Lou dépose (essai (2)) ;
- (b) la retenue est gardée : un `403 no_write_access` n'est plus lu comme un jeton refusé (les autres dépôts continuent,
  le bilan dit le vrai motif), mais l'opération qui porte le contenu refusé reste à envoyer ; l'invariant « jamais une
  opération acceptée sans son contenu » ne dépend donc ni de l'exactitude de (a), ni d'un chemin d'écriture futur hors
  des rôles (D-UC08-ACC) ; une règle écrite oblige la tranche d'`uc08-visibilite` qui ouvre ce chemin à l'ajouter à (a)
  (§2.10, §1.5) ;
- essais : (3) table de configurations (sans écriture, portée type, autre type, règle remplie, règle non remplie, portée
  objet, administrateur), rouge si la fonction ignore la règle, le type ou l'objet ; (4) mutation de la v12 (opération
  libérée) rouge ; (5) et (6) pour la lecture du `403` ;
- conséquence : T3a touche `sync/service.ts` (initialisation du cycle, ligne du bilan) ; T1c passe après elle sur ce
  fichier (§3.2, §3.3) ; la sortie de la retenue pour un compte privé de toute écriture est un point technique (§4.3
  point 11, recommandation : « verser au dossier », dans T0r).

**Mineur 1 — essais (1) et (3) : la « pièce jointe d'une note » n'existe pas.** **Corrigé.** Vérifié : seule
`meeting_attachments` est en `managedFiles` (`meetings/index.ts:82`) ; seule `meetings.addAttachment` porte une référence
de fichier. Essais réécrits : (1) écrivain des seules réunions (portée « type de la réunion »), (2) écrivain sous règle
(cas de la sonde), (8) règle non remplie ; le constat de T3a le dit.

**Mineur 2 — choix (ii) : justification fausse pour un lecteur en retard, `HEAD` non dit, essais manquants, §2.10 contre
§3.1.** **Corrigé**, en retirant le choix (ii) de T3a. Vérifié : le dépôt sert exprès le contenu d'une pièce ajoutée puis
retirée (`sync/contents.ts:548-551`) ; `HEAD` et `GET` partagent le code (`authority.ts:2221-2262`, `HEAD` `:2255-2259`) ;
`sync-fichiers-introuvables.test.ts` T1 (`:108`) l'essaie. La justification de la v12 était fausse. `GET` et `HEAD`
restent ceux de la tête ; l'essai (7) (lecteur en retard) est rouge si la lecture est restreinte ;
`sync-fichiers-introuvables.test.ts`, `meetings-attachments.test.ts` et `meetings-attachments-indisponibles.test.ts` sont
ajoutés aux essais relus ; la contradiction du §2.10 et du §3.1 disparaît : la lecture par objet, pour les seuls comptes
qui ne lisent qu'une partie du projet, est T5 (§2.10, T5, §4.1). Effet sur la sécurité : le contenu non désigné d'une
écriture refusée reste lisible par un lecteur de tout le projet qui connaîtrait son empreinte, qu'aucune ligne ne lui
donne (§2.10).

**Mineur 3 — T1c : clé paramétrée de `phases.assignRole`, normalisation par `trim`.** **Corrigé.** Vérifié :
`core/phases.ts:208-213` (clé `roles.${params.roleKey}`), `:197` (`trim` de la personne) ; `core/items.ts:264` ;
`core/projects.ts:291-293`. §2.8 : une clé peut être paramétrée (`{ path: 'person', key: 'roles.{roleKey}' }`), l'essai
de structure (20) refuse un paramètre absent ; chaque champ `update` déclare sa normalisation et ne compte comme écrit que
si `normalize(before)` ≠ `after`. Essais : (13) (rôle) et (16b) (iv) (titre et nom stockés sans `trim`, paramètres exacts
des écrans : ni titre ni nom au dossier). La sonde du relecteur confirme la règle de la v12 (seule `fields.description`
dans `changes` avec les paramètres d'`ItemEditor`).

**Mineur 4 — T1c (16e) : `documents.importFile` est `local-path`, et (20) doit classer les modules sans `replication`.**
**Corrigé.** Vérifié : `api/dispatcher.ts:70` ; `LOCAL_PATH_PARAM` (`core/contracts/capture.ts:63`). (16e) nomme la
raison `local-path` ; le §2.8 et l'essai (20) exigent le classement des méthodes d'écriture des modules sans `replication`
(au moins `documents.importFile` : `create`, `title`).

**Mineur 5 — marque `effect_absent` : échec du rejeu au tirage non spécifié.** **Corrigé.** Vérifié : ligne `own` écrite
au résultat d'envoi (`sync/service.ts:2813-2823`) ; `row || r.ok` (`:2983`). Règle (§2.8, T1c) : la marque reste, la
ligne `sync_received` passe à `failed` avec le motif, l'échec est compté « reçue(s) non appliquée(s) ici », l'entrée est
annotée `replay-failed`. Essai (16i). Le même défaut touche la marque `at-return` existante (`:2977-2982`) : point
technique au §4.3 (point 12), proposé à T1c au moment A.

**Mineur 6 — T2c : l'essai (10) ne peut pas échouer avant T3 ; trois ou quatre lieux de refus.** **Corrigé.** (10)
devient un essai de non-régression, non compté (avant T3, `importFile` est `local-path`, rien n'est envoyé) ; les lieux
sont décrits partout de la même façon : trois fonctions (`snapshotOne`, `readOneCopy`, `importedContent`), quatre gestes
(import, nouvelle version, aperçu, relevé) et les octets préparés (en-tête, T2c).

**Mineur 7 — T12 : sources injoignables, critère hors d'atteinte.** **Traité par les faits.** T12 a été reprise selon
l'option (a), approuvée au quatrième tour et intégrée (`f0a70fff`) : sa note marque [S] ou [N] tout fait non lu à la
source, dit elle-même que le critère « chaque affirmation sourcée et datée » n'est « pas rempli » pour les prix et
Microsoft 365 (§4 de la note), conclut « provisoire » et recommande de ne lever T13 pour aucun service avant son §6. La
fiche marque T12 intégrée, fait attendre T13 sur ce §6 (§3.1, §3.3, §4.3 point 4) et prépare la question de portée que la
note présente (Q-SD-17, §4.4).

**Mineur 8 — deux références décalées d'une ligne.** **Corrigé** dans les sections 1 à 6 : `sync/service.ts:2599` (trois
endroits : §1.2 deux lignes, §2.8) et `:1853` (en-tête, §2.8). Les sections historiques gardent les numéros de leur
version.

**Tranches intégrées (consigne (3)).** T12 (`f0a70fff`) est marquée intégrée (§3.1, §3.4, §6) ; T1, T1b, T6, T6b, T2b
l'étaient ; des fiches voisines, `uc08-T8` (`989041f2`) et `cf-C` (`da565878`) s'ajoutent à la liste (en-tête, §1.5).

**Tranches prêtes (consigne (4))**, dans l'ordre (§3.3) :
1. **T2c** — `src/backend/modules/documents/{index,one,service}.ts`, messages éventuels sous
   `src/renderer/features/documents/**`, `tests/integration/documents-sans-borne.test.ts`,
   `tests/integration/documents-one-gros.test.ts` (nouveau) ;
2. **T3a** — `src/backend/modules/access/service.ts`, `src/backend/sync-server/authority.ts`,
   `src/backend/modules/sync/contents.ts`, `src/backend/modules/sync/service.ts`,
   `tests/integration/sync-depot-ecrivain-limite.test.ts` (nouveau) ; essais existants relus ;
3. **T1c**, après T3a (`sync/service.ts`) — `src/backend/modules/sync/{realign,station,index,recovery,recovery-fields,service}.ts`,
   `src/core/contracts/api/sync.ts`, `src/core/access/catalog.ts`, `tests/unit/access.test.ts`,
   `src/renderer/features/sync/{RecoveryFolder,SyncPage}.tsx`, essais nouveaux ; entrée de `migrations-frozen.test.ts` à
   l'intégration.
Ordres imposés avec les fiches voisines : `catalog.ts` (T1c, `ap-T0`, ACC-1b), `access/service.ts` (T3a puis FRR),
`migrations-frozen.test.ts` (une intégration à la fois), couplage d'essais T1c / `cf-E1b` (registre).

**Questions restantes (consigne (5)).** Une, au propriétaire, non bloquante : **Q-SD-17** (§4.4 : faits de la note T12,
options (a) attendre la vérification à la source, (b) retirer Microsoft 365, (c) le garder pour les équipes qui stockent
chez Microsoft ; recommandation (a)). Points techniques ou de coordination, qui ne sont pas des questions au propriétaire :
§4.3 (moments A, `STATUS.md:96`, §6 de la note T12, `migrate`, `.one` illisible, extensions, `meeting_minutes_drafts`,
mode `keep`, sortie de la retenue, marque `at-return`).

**Limites de cette révision** : aucune sonde exécutée ; la conception nouvelle de T3a est tenue par des essais capables
d'échouer, non par une sonde ; l'état des chantiers en cours (`cf-CF0`, `cf-E1b`) est celui du registre `583f3d9c` et de
leurs arbres au soir du 2026-10-19 ; leurs fichiers peuvent encore s'étendre avant intégration (P-8 au moment A) ; `uc08-visibilite` v13 n'est pas approuvée, ses tranches peuvent
encore changer ; les faits de la question Q-SD-17 sont ceux de la note T12 ([S], non lus à la source).

## Annexe H — relecture d'architecte de la v13 (2026-10-19), texte reçu ; réponses dans la section finale
Verdict : approuvée.
- **minor** : T3a, liste des fichiers incomplète. Deux essais construisent un ContentCycle littéral : tests/integration/meetings-attachments.test.ts:93-95 et tests/unit/sync-fichiers-geres.test.ts:54-56. Or le typecheck couvre tests/ (tsconfig.node.json, include « tests »). Si le champ filesDenied est requis, ces deux fichiers ne compilent plus. sync-fichiers-geres.test.ts manque à la liste, et meetings-attachments.test.ts y est déclaré « sans changement attendu ». Correction : rendre le champ facultatif, ou ajouter les deux fichiers. Aucune autre tranche prête ne les touche, la disjonction n'en souffre pas.
- **minor** : T3a, portée du PUT non décrite. authority.ts:2203-2219 reçoit aussi les contenus partagés des enregistrements (RECORDINGS_SHARED_CONTENT, recordings/index.ts:85-93). recordingShares.publish est une écriture sur project() (catalog.ts:443). Cas touché : un éditeur qui a recordingShares.publish sans items.create. À la tête, il reçoit 403 no_write_access, compté depositRefused ; le partage est alors accepté sans contenu (limite écrite à contents.ts:63-67, MC38-K37-4). Avec accountWritesInProject, il dépose. L'effet est favorable, mais la fiche ne le dit pas et aucun essai ne le couvre. recordings-shares*.test.ts manque aux essais relus, et le commentaire de contents.ts:63-67 devient en partie faux. Correction : ajouter un cas à l'essai (contenu déposé, partage servi) et mettre ce commentaire à jour.
- **minor** : T3a, l'essai (6) ne peut pas échouer contre la mutation qu'il vise. Un jeton vraiment refusé (inconnu, expiré, compte désactivé) est refusé par server.ts:325-347 sur toutes les routes. Le HEAD (contents.ts:616-619) reçoit donc 403 forbidden le premier et pose tokenRefused, et aucun PUT ne part. La lecture du 403 au PUT, que T3a change (contents.ts:640-641), n'est jamais exercée. Une mutation qui lirait tout 403 au PUT comme un refus de dépôt laisse (6) vert. Correction : une requête simulée (HEAD 404, puis PUT 403 forbidden), comme le fait tests/unit/sync-fichiers-geres.test.ts.
- **minor** : T3a, montage des essais (8) et (5). Essai (8), « réunion sans date » : decide() évalue la règle sur le sujet localement aussi, donc l'ajout est refusé sur le poste ; aucune opération, aucun dépôt. Pour observer « dépôt 200 puis refus au point », la réunion doit être datée sur le poste de l'auteur et non datée au point (date effacée par un autre poste synchronisé avant). Il faut l'écrire. Essai (5) : il n'est rouge à la tête que si le contenu refusé d'Alpha est examiné avant celui de Beta. L'ordre est celui des lignes (contents.ts:565), puis des opérations (:587). Il faut le fixer dans l'essai. Ajouter aussi au bilan de (4) une vérification : la ligne existante « N en attente du dépôt du contenu partagé (nouvel essai à la prochaine synchronisation) » (sync/service.ts:3030) compte aussi l'écriture retenue, ce qui est trompeur à côté du nouveau motif.
- **minor** : Q-SD-17 (§4.4) cite le « §8 » de la note T12 pour « présente la conséquence au propriétaire sans la décider ». Dans la note intégrée (f0a70fff), le §8 contient les réserves de la relecture du tour 4. L'énoncé est au §5 (l. 154 et 156-159), qui dit aussi « Aucune décision du propriétaire n'est demandée à ce stade ». La fiche doit corriger la référence et dire pourquoi elle prépare la question dès maintenant (non bloquante, recommandation (a), cohérente avec la note). Contrôle exécuté : les trois patchs t4 appliqués sur 4a291a08 dans un arbre détaché sous /dev/shm, retiré ensuite. Les fichiers intégrés n'en diffèrent que par la ligne de statut et le §8 de la note, ajoutés par la coordination ; uc08-T8 et cf-C ont aussi de petites différences, sans effet sur cette fiche.
- **minor** : Coordination, sans effet sur les tranches prêtes de cette fiche. (a) La suite par fichier du §3.2 donne « core/{links,proposals,projects,project-migration}.ts → T0n ». Or la tranche E2 d'uc08, annoncée prête, touche src/backend/modules/core/{handlers,proposals}.ts : il faut écrire E2 → T0n. L'abréviation core/items.ts (et ses voisines) désigne src/backend/modules/core/**, ambiguë avec src/core/**. (b) Le critère du §3.3 dit « une tranche qui attend une autre tranche non construite n'est pas prête », alors que T1c est « prête, après T3a ». Il s'agit d'une mise en série sur sync/service.ts, réversible (§3.2, étape 1), que permet le point (2) du critère. Il faut l'écrire ainsi (« en série avec T3a, ordre réversible ») : uc08 classe FRR « en file » dans la même situation.

Synthèse du relecteur : Fiche approuvable : aucun défaut bloquant ni majeur, six mineurs. La relecture a été faite à la tête réelle fcb702ee, et non à 4a291a08 comme le dit la consigne. Entre les deux, `git diff --stat 4a291a08 HEAD -- src docs/DECISIONS.md` est vide, et le dépôt est propre.

**Décisions.** Les 44 citations des §4.1 et §4.2 ont été comparées par script à docs/DECISIONS.md, l. 91-169 : toutes y figurent mot pour mot. Les effets indiqués sont fidèles, y compris Q-PART, Q-ACC-W et D-UC08-ACC repris dans T3a.

**Défauts de la relecture de la v12.** Les neuf défauts sont traités.
- Le défaut majeur de T3a est fermé. Sur un 403 no_write_access, l'écriture qui porte le contenu reste retenue (blocksSend inchangé, contents.ts:654-656). C'est la règle du contrat, citée juste : « sync garantit la présence du contenu au point avant d'y faire accepter l'opération » (capture.ts:231-233).
- La nouvelle fonction accountWritesInProject s'accorde avec le code de la décision d'accès : intersectScope et scopeCovers (decision.ts:36-62), boucle des règles (decision.ts:225-237).
- Aujourd'hui, seuls les rôles accordent une écriture. Les permissions dérivées « invité » et « copie partielle » ne donnent que la lecture (access/service.ts:747-777). La délégation ne fait que restreindre.
- Le choix (ii) est retiré ; GET et HEAD restent inchangés (authority.ts:2221-2262).
- Mineurs de T1c (clé `roles.{roleKey}`, normalisation par trim, local-path, échec du rejeu d'une écriture marquée effect_absent) : faits relus au code (phases.ts:197-213 ; items.ts:264 ; projects.ts:291-293 ; service.ts:2813-2822, 2977-2983).
- Mineurs de T2c, de T12 et des deux références décalées (:2599 et :1853) : corrigés.

**Références de lignes.** Environ 45 références contrôlées sont exactes, dont authority.ts:2206, access/service.ts:685-688, decision.ts:58-61 et 229-232, contents.ts:104, 610-612, 641-642, sync/service.ts:428, 2714-2723 et 3040. L'estimation de 125 à 183 cycles a été recalculée : la somme est juste.

**Sondes.** Pour la fiche, aucune sonde n'était nécessaire, l'auteur s'appuyant sur celle du relecteur précédent. J'ai fait un seul contrôle, dans un arbre détaché sous /dev/shm, retiré ensuite : les trois patchs t4 appliqués sur 4a291a08 et comparés aux fichiers intégrés. Les fichiers intégrés n'en diffèrent que par des retouches de la coordination : statut et §8 ajoutés à la note, petites différences dans uc08-T8 et cf-C.

**Tranches déclarées prêtes.**
- **T2c** est prête. D-SD-14 A est prise ; les trois fonctions et les quatre gestes sont exacts (one.ts:34-44, index.ts:131/145/167, service.ts:517-541, 1803-1813) ; ses fichiers sont disjoints ; les essais (1) et (3) sont rouges à la tête.
- **T3a** est prête : aucune question ouverte, pas de perte ni de divergence nouvelle. Ses fichiers sont disjoints de cf-CF0 et cf-E1b (vérifié par `git status` des arbres wf_36d785df-315-1 et -2), d'ap-T0 et des tranches E2 et ACC-1a d'uc08. FRR d'uc08 est en file après elle.
- **T1c** est prête, en série avec T3a sur sync/service.ts. Ordres écrits pour catalog.ts (ap-T0, ACC-1b) et pour migrations-frozen.test.ts.

**Mineurs restants.**
- Les essais construisent un ContentCycle littéral : il faut rendre `filesDenied` facultatif ou déclarer tests/unit/sync-fichiers-geres.test.ts et meetings-attachments.test.ts.
- Le PUT élargi touche aussi les partages de transcriptions des enregistrements : l'effet est favorable, mais non dit ni essayé.
- L'essai (6) ne peut pas échouer : un vrai jeton refusé est arrêté dès le HEAD, avant tout PUT.
- Le montage des essais (8) et (5) est à préciser, avec un bilan trompeur à vérifier dans (4).
- La question Q-SD-17 cite le §8 de la note T12 au lieu du §5.
- La suite par fichier de core/proposals.ts omet E2 d'uc08, et la formulation « prête après T3a » est à préciser.

---

## Annexe I — relecture d'architecte de la v14 (2026-10-19, tour 1), texte reçu ; réponses à la section 15

Verdict : **refusée** (`approve: false`).
- **major** : Q-SD-17 est mal reprise sur la forme de diffusion. La lecture de la coordination dit « un serveur de coédition libre et gratuit est fourni avec l'installateur », et le propriétaire a écrit « intégré à l'outil dans l'installeur ». La forme F1 de T12b fait l'inverse : « l'installateur ou l'écran d'administration du point télécharge, à la demande de l'administrateur, le paquet officiel […] chez l'éditeur ; Project OS ne transmet aucun octet du serveur ». Il faut un accès Internet à l'installation, et le cas « poste sans accès à Internet » est seulement « à établir ». Pourtant la fiche traite F1 comme un choix technique. Le §4.4 range « la forme de diffusion (F1, F2) » parmi les « questions techniques ». T13s se construit « dans la forme que T12b recommande et que l'avis juridique admet (F1 ou F2) ». Le §5 donne « forme F1 étudiée en premier » comme parade. Enfin, la liste « Quand la coordination reviendrait vers le propriétaire » (cas (i) à (iii)) ne prévoit pas le cas où seule une forme hors de l'installateur serait retenue. La coordination fixerait donc seule le sens de « dans l'installeur », alors que la lecture est « à confirmer par le propriétaire au besoin ». Correction : écrire que F1 s'écarte de la lettre de la décision ; l'ajouter comme cas (iv) de retour au propriétaire ; T12b le dit dans sa conclusion (section 10) ; T13s ne se construit en F1 qu'après confirmation.
- **major** : La spécification de T12b, tranche déclarée prête, repose sur une prémisse réseau fausse (sections 5 et 7, reprises au §2.14, au §5 et dans T13s (8)) : le serveur fourni « écoute la boucle locale du poste du point par défaut ». Chez ONLYOFFICE comme chez Collabora, l'éditeur est chargé dans la fenêtre de chaque participant depuis le serveur de documents, puis se relie lui-même au service d'édition. Côté ONLYOFFICE : api.js sous web-apps/apps/api/documents/, et « the document editor […] communicates with the document editing service » ([V] how-it-works.md sur github.com ; [S] api.onlyoffice.com/docs/docs-api/usage-api/doceditor, recherche du 2026-10-19). Côté Collabora : iframe et liaison WOPI. Or la fiche ne décrit que le sens serveur → point (téléchargement et rappel, section 7) et aucun relais par le point (aucune occurrence de « relais » ou de « proxy »). Avec ce défaut, seul le poste qui héberge le point peut coéditer : l'essai de connexion de chaque autre poste échoue, la présence s'applique (T11), et Q-SD-17 (1) est vidée. T13s (1) « coédition de deux comptes » ne passe qu'avec deux comptes sur le même poste. La note T12b évaluerait donc « quel poste fait tourner le serveur » sans le flux poste → serveur : port ouvert sur le poste Windows du point, pare-feu, certificat que la fenêtre Electron de chaque poste doit accepter alors que l'épinglage du point n'est pas livré (O-hebergement.md:95-96). Correction : les sections 2 et 7 de T12b couvrent les deux sens ; §2.14, §5 et T13s (8) choisissent l'une de deux voies, soit un relais par le point (à concevoir), soit une écoute réseau en HTTPS exigée dès qu'un second poste coédite.
- **minor** : La vérification (1) de T12b est mal calibrée. J'ai appliqué `grep -n '\[V\]' … | grep -v 'http\|:[0-9]'` à la note T12, qui a la légende et les usages que T12b doit reprendre : il rend 10 lignes (légende l. 7, puis l. 19, 33, et des renvois courts comme « how-it-works », « README DocumentServer », l. 87, 92, 95, 116, 151, 152). Une note conforme serait donc refusée. À l'inverse, le motif ne voit pas la forme la plus courante d'un [V] sans adresse, « [V, Docker Hub] » : la fiche elle-même l'écrit dans T12b section 3. Correction : exclure la légende, accepter la source dans la même ligne de tableau ou dans une liste de sources nommées, et chercher aussi `\[V,`.
- **minor** : Word de bureau : T11 et le §0 écrivent que la coédition « passe par le nuage de Microsoft [S, §1.3 octies] », alors que la source citée dit « OneDrive ou SharePoint ». Or SharePoint Server sur site (2016, 2019, SE) permet aussi une coédition, de base et non caractère par caractère, dans Word de bureau ([S] learn.microsoft.com/en-us/sharepoint/governance/co-authoring-overview, recherche du 2026-10-19). Le point (4) de Q-SD-17 rapporte une information donnée au propriétaire : il faut le citer, pas le reprendre comme un fait. T12b section 9 doit préciser ce point et le signaler à la coordination, sans rien décider : l'information donnée avant la décision était en partie inexacte.
- **minor** : POINTS_A_VALIDER_LICENCE.md : « ligne 10 (« Composants tiers ») » désigne la rangée n° 10 du tableau (ligne 52 du fichier), alors que « l. 59 et 60 » sont des lignes du fichier. De plus, cette rangée ne vise pas « que des licences MIT et Chromium » : elle demande aussi une « règle pour toute dépendance future distribuée » (l. 52). La ligne 18 que T12b ajoute doit y renvoyer. À corriger au §1.3 octies et au point 17 du §4.3.
- **minor** : Faits utiles à T12b qui ne sont pas relevés : (a) l'installateur NSIS s'installe par utilisateur (`perMachine: false`, electron-builder.yml:94), alors que le serveur ONLYOFFICE pour Windows s'installe comme un service, avec PostgreSQL, RabbitMQ, Redis 5.0 et Erlang ; selon son guide [S], il télécharge pendant l'installation les dépendances qui manquent, si bien que F2 hors ligne est aussi à établir ; (b) les tailles de Docker Hub (899,7 Mo, 468 Mo) sont des tailles d'images, à ne pas comparer telles quelles à la limite d'environ 2 Go de NSIS ; (c) l'avertissement de nouvelle version (T13s (6)) suppose un appel réseau vers l'éditeur du serveur, alors que le produit écrit « Aucune publication […] aucune dépendance à un serveur » (electron-builder.yml:74-76). Cet appel est à rendre facultatif et déclenché par l'administrateur.
- **minor** : T13 (non prête), sécurité : (a) le secret JWT d'ONLYOFFICE est rangé dans le coffre de chaque poste (le connecteur porte « adresse du serveur et secret JWT », et « chaque poste essaie le sien »). Tout membre, lecteur compris, détient alors la clé qui signe les configurations d'éditeur et authentifie les rappels, alors que dans le modèle d'ONLYOFFICE seul l'intégrateur signe, ici le point. (b) Le rappel « prêt à enregistrer » porte une adresse que le point télécharge : il faut la restreindre à l'origine du serveur configuré (risque de requête forgée côté serveur, SSRF, au point), et aucun essai ne le couvre. À reprendre dans T13, avec un essai.
- **minor** : Deux incohérences mineures. (a) Le §4.4 dit que l'avis juridique est la « condition humaine de T13, T13s et T13m », alors que T13m dit « l'avis juridique n'est pas une condition propre à T13m » ; il faut choisir une formulation, par exemple « par T13 seulement ». (b) D-CF-11 vise « un connecteur apporté par une extension ». Les adaptateurs livrés avec l'application (T13) en reprennent l'état « conçu » par une proposition [P], pas en application de la décision ; il faut le marquer comme tel.

Synthèse du relecteur (reprise) : relecture hostile de la v14, tour 1, faite à la tête `b1806751` en lecture seule, sans sonde ni arbre. Décisions : Q-SD-17, Q-RO-IA et Q-DES-W citées mot pour mot (comparaison par script à `DECISIONS.md` l. 175-177, trois sur trois) ; la « lecture de la coordination » citée comme telle ; aucune question au propriétaire ; défaut majeur 1 (forme de diffusion rangée parmi les questions techniques ; aucun cas de retour au propriétaire pour une forme hors de l'installateur). Références : une trentaine de `fichier:ligne` exactes (dont `hosting.ts:37-74`, `O-hebergement.md:24-29` et 95-96, `project-os-point.xml:5-7`, `authority.ts:205-210`, `endpoint.ts:47`, `remote.ts:36`, `network.ts:43-44`, `electron-builder.yml:34-53`, 77-80 et 92-100, `DEPENDENCIES.md:182-183`, `USE_CASES.md:49`, `D-documents.md:245-246`, `STATUS.md:85`, note T12 l. 69-71, 86, 94-95, 99-103, 112, 146-174, registre l. 470-515, `realign.ts:631`, doublon de la rangée 17 aux lignes 59 et 60) ; `git grep` ne trouve aucun code de coédition dans `src/` ; estimation 137 à 200 recalculée juste. Faits tiers relus [V] (conditions additionnelles d'ONLYOFFICE, AGPL §5 et §13, `wopi.enable`, versions 10.0.0 et 9.4.0, images de 899,7 Mo et 468 Mo) et confirmés [S] (Windows Server 2016 pour ONLYOFFICE, aucun Collabora natif, Docker Desktop payant pour les administrations, WSL sous MIT, limite de NSIS, Word de bureau par OneDrive ou SharePoint) ; inexactitude mineure : SharePoint Server sur site. Tranches déclarées prêtes : **T1c** réellement prête (conception inchangée depuis la v13 ; seul fichier commun `sync/service.ts` avec `sd-T3a`, ordres écrits avec `ap-T0`, `cf-CF0`, `cf-E1b`) ; **T12b** à fichiers disjoints, intégrable seule, mais défaut majeur 2 (prémisse de la boucle locale) et vérification (1) mal calibrée. Annexe H : mineurs 5 et 6 corrigés ; mineurs 1 à 4 laissés à `sd-T3a` avec une raison valable. Verdict : refusée, deux défauts majeurs, correction textuelle.

---

## 14. Réponses à la relecture de la v13 (historique, v14)

**Relecture reçue pour ce tour** : aucune relecture de la v14 (tour 1 de la révision demandée par Q-SD-17). La dernière
relecture est celle de la v13 (annexe H, « approuvée », six défauts mineurs). Consigne appliquée : ses défauts sont
traités **s'ils touchent ce que la v14 change** (T11 à T13 et leurs dépendances, §3.2, §3.3, §4.4). Verdicts :
**corrigé**, **laissé à la tranche en construction** (avec la raison).

**Mineurs 1 à 4 — T3a (liste des fichiers et `filesDenied` ; portée du `PUT` pour les partages d'enregistrements ;
essai (6) qui ne peut pas échouer ; montage des essais (8), (5) et bilan de (4)).** **Laissés à la tranche en
construction.** T3a est prise au registre (troisième vague, arbre `wf_e1fdde96-548-1`) ; la v14 ne change pas sa
conception. Le registre a déjà repris le mineur 1 dans le périmètre lancé (« et, si le champ `filesDenied` est requis,
`tests/integration/meetings-attachments.test.ts` et `tests/unit/sync-fichiers-geres.test.ts` », l. 503-506) [V]. Les
mineurs 2 à 4 portent sur les essais de T3a : ils reviennent à sa construction et à sa relecture adverse, qui les
vérifient sur son code ; les réécrire dans la fiche pendant la construction ferait deux sources pour la même tranche.

**Mineur 5 — Q-SD-17 cite le §8 de la note T12 au lieu du §5.** **Corrigé** (§4.4) : l'énoncé est au §5 de la note
(l. 154 et 156-159) ; la question est close, le propriétaire ayant répondu le 19 au soir (§4.2 bis).

**Mineur 6 — coordination : (a) `uc08-E2` absent de la suite de `core/proposals.ts` et abréviation ambiguë ; (b)
« prête après T3a ».** **Corrigé.** (a) §3.2 : la ligne s'écrit `src/backend/modules/core/{links,proposals,projects,
project-migration}.ts` et porte `uc08-E2` (en construction) → T0n ; §1.5 le redit. (b) §3.3 : le critère distingue
l'attente d'un **contenu** (non prête) et le partage d'un **fichier** (prête **en série**, ordre écrit) ; T1c est
« prête, en série après `sd-T3a` ».

**Consigne (1) — décisions reprises mot pour mot.** Q-SD-17, Q-RO-IA et Q-DES-W sont citées au §4.2 bis, extraites par
script de `docs/DECISIONS.md` l. 175-177 et comparées par égalité de chaîne (trois sur trois) ; la « lecture de la
coordination » est citée comme telle, dans la décision, et désignée comme lecture partout où la fiche s'y appuie (T13,
T13s, T13m). D-SD-7 reste citée mot pour mot (T11, §4.1). Règles, tranches et essais adaptés : T11 (ce qui reste vrai),
T12 (portée après Q-SD-17), **T12b** (nouvelle), **T13** (refaite), **T13s-O, T13s-C** et **T13m** (nouvelles), §2.12,
§2.14, §2.15, §3.2, §3.3, §3.4, §4.3 (points 4, 13 à 17), §4.4, §5, §6.

**Consigne (2) — évaluation technique et juridique.** Ce que la v14 établit déjà (§1.3 octies) et ce qu'elle confie à T12b :
- forme de diffusion : textes lus [V] (AGPL §5, §6, §13 ; conditions additionnelles d'ONLYOFFICE, **sans clause de logo** ;
  MPL §3.2(a), §3.3) ; trois formes à soumettre au juriste (F1 téléchargement à la source, F2 agrégat, F3 version
  modifiée) ; aucune conclusion juridique n'est tirée ici ;
- plateformes : ONLYOFFICE pour Windows annoncé pour Windows Server 2016 ou plus [S] ; aucun Collabora natif sous Windows
  [S] ; Docker Desktop payant pour une administration [S] ; WSL 2 sous licence MIT, avec virtualisation [S] ; la machine
  du point peut être un poste Windows (Electron) ou une machine à part (`hosting.ts:37-74`, `O-hebergement.md:24-29`) ;
- mémoire et taille : 4 Go pour ONLYOFFICE et images de 899,7 Mo et 468 Mo [V] ; environ 1 Go plus 30 à 100 Mo par
  utilisateur pour Collabora [S] ; ~400 Mo déjà livrés pour la transcription (`DEPENDENCIES.md:183`) ; limite d'environ
  2 Go de NSIS [S] ;
- mises à jour : rythme de publication lu [V] ; avis de sécurité [N] ; règle proposée : écoute locale, avertissement,
  mise à jour par l'administrateur ;
- limites gratuites : ONLYOFFICE « up to 20 recommended » [V, note T12] ; CODE « suitable for home use » [V],
  10 documents et 20 connexions [S] ;
- rappel vers le point : hôte de coédition au point, contenu tenu par la session (T13 ; §4.3 points 13 et 14) ;
- Microsoft 365 : pages primaires toujours injoignables (ENOTFOUND) → T13m ; Word de bureau : coédition par OneDrive ou
  SharePoint [S] → hors de T11 et de T13.

**Consigne (3) — tranches prêtes, dans l'ordre** (§3.3) :
1. **T12b** (COORD, documentaire) — `docs/conception/COEDITION_SERVEUR_FOURNI.md` (nouveau),
   `docs/juridique/POINTS_A_VALIDER_LICENCE.md` (une ligne) ; aucun ordre imposé ; vérifications (1) à (6) capables
   d'échouer ;
2. **T1c** (K), **en série après l'intégration de `sd-T3a`** — `src/backend/modules/sync/{realign,station,index,recovery,
   recovery-fields,service}.ts`, `src/core/contracts/api/sync.ts`, `src/core/access/catalog.ts`,
   `tests/unit/access.test.ts`, `src/renderer/features/sync/{RecoveryFolder,SyncPage}.tsx`, essais nouveaux ; entrée de
   `migrations-frozen.test.ts` à l'intégration (une à la fois avec `cf-CF0`) ; jamais en même temps qu'`ap-T0` ; couplage
   d'essais avec `cf-E1b`. Conception inchangée depuis la v13 approuvée.
**Non prêtes** : T13, T13s-O, T13s-C (avis juridique, condition humaine ; T12b ; tranches non construites), T13m
(vérification à la source, T13, CF5). T2c et T3a sont en construction.

**Consigne (4) — questions au propriétaire** : **aucune** (§4.4). L'avis juridique est une condition, pas une question ;
la forme de diffusion, les plateformes et les mises à jour sont techniques ; les vérifications à la source relèvent de
l'environnement. Le §4.4 dit dans quels cas la coordination reviendrait vers le propriétaire.

**Références vérifiées au code pour la v14** (tête `b1806751`, `sed -n` ou `grep -n`) : `DECISIONS.md:24, 37, 110,
171-177` ; `DEPENDENCIES.md:182, 183` ; `D-documents.md:245-246` ; `USE_CASES.md:49` ; `STATUS.md:85` ;
`hosting.ts:37-74` ; `O-hebergement.md:24-29, 95-96` ; `deploy/point/windows/project-os-point.xml:5-7` ;
`authority.ts:205-210` ; `endpoint.ts:47` ; `remote.ts:36` ; `network.ts:43-44` ; `electron-builder.yml:34-53, 77-80,
92-100` ; `POINTS_A_VALIDER_LICENCE.md` l. 41-60 ; `COEDITION_LICENCES.md` l. 69-71, 80-103, 86, 92-95, 112, 146-159,
161-174, 181-206 ; `connecteurs-familles.md` l. 1099 ; registre l. 470-515.

**Limites de cette révision** : aucune sonde de code ni aucun arbre ; la conception de l'hôte de coédition (T13) et du
serveur fourni (T13s) n'est tenue que par des essais écrits, non par une sonde ; les faits de produits tiers marqués [S]
viennent d'extraits de recherche (hôtes des éditeurs injoignables le 2026-10-19) et les années des publications
d'ONLYOFFICE ne sont pas affichées ; l'état des arbres est celui du 2026-10-19 au soir et peut changer avant les
intégrations (P-8 au moment A).

---

## 15. Réponses à la relecture de la v14 (historique, v15)

**Relecture reçue pour ce tour** : relecture d'architecte de la v14, tour 1 (annexe I : refus, 2 défauts majeurs,
7 mineurs). Verdicts : **corrigé** (avec le lieu), **corrigé en partie** (avec la raison). Tête relue : `b1806751`, dépôt en
lecture seule ; aucun fichier du dépôt modifié ; aucun arbre créé ; les seules commandes exécutées hors lecture sont les
vérifications (1a) et (1b) de T12b, essayées sur un témoin et sur la note T12 (fichiers de travail hors dépôt).

**Majeur 1 — forme de diffusion rapportée à la lettre de Q-SD-17.** **Corrigé.**
- Formes renommées et classées par rapport à la décision : **F2a** (paquet officiel dans l'installateur de Project OS)
  applique la lettre (« intégré à l'outil dans l'installeur ») ; **F2b** (installateur compagnon) et **F1**
  (téléchargement chez l'éditeur) **s'en écartent** ; F1 exige Internet à l'installation (T12b section 1).
- §4.4 : la forme de diffusion n'est plus rangée parmi les questions techniques ; **cas (iv)** ajouté (« si T12b ou l'avis
  juridique ne retient […] qu'une forme hors de l'installateur de Project OS (F1 ou F2b) »), avec une **question
  préparée** (non posée), neutre, en langage simple, avec un exemple, trois options et une recommandation provisoire.
- T12b section 10 dit si F2a est faisable et nomme le cas (iv) ; vérification (6) le contrôle.
- T13s : construite en F2a ; « F1 ou F2b seulement après la confirmation du propriétaire » ; essai (4) seulement si F1
  est confirmée ; §3.2 (règle d'intégration), §3.3 (non prêtes), §3.4, §2.12, §0, en-tête et §5 (« forme F1 étudiée en
  premier » remplacé ; risque « forme hors de l'installateur retenue sans le propriétaire » ajouté).
- Faits ajoutés qui rendent F2a incertaine, à établir par T12b : installateur par utilisateur
  (`electron-builder.yml:94`) face à un serveur ONLYOFFICE installé comme service [S] ; installateur d'ONLYOFFICE qui
  télécharge ses prérequis [S] (F2a et F2b hors ligne à établir).

**Majeur 2 — flux poste → serveur.** **Corrigé.**
- Faits relus à la source [V] (fichiers bruts lus par `curl`, §1.3 octies) : ONLYOFFICE, « Document editor […] communicates
  with the document editing service » (`how-it-works.md` l. 16), `api.js` sous `web-apps/apps/api/documents/` et
  `<iframe>` « that loads the editor from the ONLYOFFICE Docs server » (`doceditor.md` l. 14, 17, 40, 49) ; Collabora, le
  processus parent « keeping open the Websocket connections to the clients » (`wsd/protocol.txt` l. 1382-1383) et SSL
  des deux côtés ou d'aucun (`README.md` du miroir, l. 75-77) ; relais de Collabora [S].
- Au dépôt [V] : le point écoute la boucle locale par défaut et exige HTTPS ailleurs (`hosting.ts:32`,
  `hosting/service.ts:348-351`). **Nuance au constat du relecteur** : l'épinglage du certificat du point **est livré pour
  le transport** du poste (`sync/service.ts:668-688`, `:334` ; registre l. 260, « API intégrée au moment C MC35 ») ;
  `O-hebergement.md:95-96` est une question close ; ce qui manque est l'épinglage pour une **fenêtre** Electron (aucun
  `setCertificateVerifyProc` ni `certificate-error` dans `src/`). La conclusion du relecteur tient donc pour la fenêtre.
- Voie choisie [P] (§2.14, T13s, §4.3 point 18) : **(a) relais par le point** (serveur sur la boucle locale ; HTTP et
  WebSocket relayés sur l'adresse HTTPS du point après contrôle du jeton de session ; certificat du point vérifié dans la
  partition de la fenêtre par l'empreinte épinglée) ; repli **(b)** écoute réseau en HTTPS dès qu'un second poste coédite,
  seulement si T12b établit le relais impossible.
- T12b section 2 couvre le sens poste → serveur (deux voies, pare-feu, certificat de la fenêtre), section 7 le sens
  serveur → point ; vérification (6) contrôle les deux sens ; section 5 ne prend plus la boucle locale comme mesure de
  sécurité suffisante.
- T13s : essai (1) **sur deux postes distincts** (rouge si le second ne charge pas l'éditeur) ; (8) relais : aucune
  réponse sur l'adresse réseau, jeton absent ou faux refusé au point, WebSocket tenu ; (8b) empreinte différente :
  chargement refusé. Fichiers ajoutés : `sync-server/**` (relais, K), `src/main/coedit-window.ts` (COORD). §5 : risque
  « seul le poste du point coédite » ajouté ; §3.2 : règle d'intégration ajoutée. T13 (serveur existant) : la fenêtre se
  relie directement au serveur, en HTTPS.

**Mineur 3 — vérification (1) de T12b.** **Corrigé.** Règle de citation écrite dans T12b (adresse, `fichier:ligne` ou
`[V, src-N]` défini dans « Sources ») ; (1a) exclut la légende et le §0, cherche `\[V[],]` ; (1b) contrôle les `src-N`.
Commandes mises dans un bloc, extraites de la fiche et exécutées : sur le témoin, (1a) rend la seule ligne
`[V, Docker Hub]` et (1b) rend `src-3` (non défini) ; sur un témoin conforme, rien ; sur la note T12, (1a) rend 8 lignes
(renvois courts) et exclut l. 7, 19 et 33. Le bloc est réutilisable tel quel par la relecture.

**Mineur 4 — Word de bureau.** **Corrigé.** T11, §0, §2.15 et T12b section 9 : « OneDrive ou SharePoint, SharePoint
Server sur site compris » [S, §1.3 octies, deux recherches du 2026-10-19 ; `learn.microsoft.com` en ENOTFOUND] ; Q-SD-17 (4)
est citée comme information donnée au propriétaire, non reprise comme un fait ; §4.3 point 20 : la coordination signale
au propriétaire que l'information était en partie inexacte, sans rien décider ; T13m vérifie aussi SharePoint Server sur
site. Ce n'est pas une question : la réponse du propriétaire ne portait pas sur Word de bureau.

**Mineur 5 — rangée 10 du tableau juridique.** **Corrigé** (§1.3 octies, §4.3 point 17, T12b section 1, vérification (5)) :
rangée n° 10 = ligne 52 du fichier ; elle demande aussi une « règle pour toute dépendance future distribuée » ; la rangée
n° 18 de T12b y renvoie ; doublon de la rangée n° 17 aux lignes 59 et 60 du fichier [V, `grep -n '^| 10 \|^| 17 '`].

**Mineur 6 — faits utiles à T12b.** **Corrigé.** (a) installateur par utilisateur (`electron-builder.yml:94`) et
prérequis téléchargés par l'installateur d'ONLYOFFICE [S] : T12b section 1 (F2a, F2b hors ligne à établir) et §2.15 ;
(b) tailles d'images à ne pas comparer à la limite de NSIS : T12b section 4 (mesurer les fichiers livrés) et §1.3 octies ;
(c) avertissement de version : facultatif, sur geste de l'administrateur (`electron-builder.yml:74-76`) — T13s contenu et
essai (6) (aucune requête au démarrage ni à l'ouverture de l'écran, rouge sinon), T12b section 5, §4.3 point 19, §5.

**Mineur 7 — sécurité de T13.** **Corrigé.** (a) Secret JWT **au point seulement** ; le connecteur d'un poste ne porte que
l'adresse ; le point signe la configuration d'éditeur pour un compte qui lit le document ; essai (13) (aucun secret dans
le coffre ni la base d'un poste, membre et lecteur ; configuration non signée par le point refusée). (b) Rappel
restreint à l'origine du serveur configuré, sans redirection suivie ; essai (12) (adresse interne, adresse de
métadonnées, redirection 302 : refus tracé, compteur de requêtes du témoin à 0). §2.12, §2.14, §3.2 et §5 suivent ; T11
précise que le connecteur du poste ne porte aucun secret.

**Mineur 8 — incohérences.** **Corrigé.** (a) Formulation unique : l'avis juridique est la condition humaine de **T13 et
T13s ; T13m n'en dépend que par T13** (en-tête, §0, §1.5, §3 introduction, §3.2, §4.4, T13m). (b) D-CF-11 : « vise un
connecteur apporté par une extension » ; l'état « conçu » des adaptateurs livrés est **repris par proposition [P]**
(§2.12, §2.14, T11, T13).

**Consigne (1) — décisions.** Q-SD-17, Q-RO-IA et Q-DES-W restent citées mot pour mot au §4.2 bis (texte inchangé depuis
la v14, comparé par le relecteur à `DECISIONS.md` l. 175-177, trois sur trois) ; la réponse du propriétaire (« intégré à
l'outil dans l'installeur ») et la lecture de la coordination sont citées dans T12b et T13s ; seule la colonne « Effet »
change (forme F2a, cas (iv), information de (4)).

**Consigne (2) — défauts de l'annexe H.** Inchangés : mineurs 5 et 6 corrigés en v14 ; mineurs 1 à 4 laissés à `sd-T3a`
(en construction, arbre `wf_e1fdde96-548-1`, fichiers inchangés depuis la v14 [V, `git status --short`]) ; le relecteur
de la v14 a admis la raison.

**Consigne (3) — tranches prêtes, dans l'ordre** (§3.3) :
1. **T12b** (COORD, documentaire) — `docs/conception/COEDITION_SERVEUR_FOURNI.md` (nouveau),
   `docs/juridique/POINTS_A_VALIDER_LICENCE.md` (une rangée, n° 18) ; aucune question ouverte ; aucun arbre en cours ne
   touche ces fichiers ni `docs/juridique/` [V] ; aucune tranche prête d'une fiche voisine non plus ; intégrable seule
   (aucun code, aucun contrat) ; vérifications (1a) à (7) capables d'échouer, (1a) et (1b) essayées ;
2. **T1c** (K), **en série après l'intégration de `sd-T3a`** — `src/backend/modules/sync/{realign,station,index,recovery,
   recovery-fields,service}.ts`, `src/core/contracts/api/sync.ts`, `src/core/access/catalog.ts`,
   `tests/unit/access.test.ts`, `src/renderer/features/sync/{RecoveryFolder,SyncPage}.tsx`, essais nouveaux ; entrée de
   `migrations-frozen.test.ts` à l'intégration (une à la fois avec `cf-CF0`) ; jamais en même temps qu'`ap-T0` ; couplage
   d'essais avec `cf-E1b`. Conception inchangée depuis la v13 approuvée ; jugée « réellement prête » par le relecteur.
**Non prêtes** : T13 (avis juridique ; T12b ; T11, T3+T3v, CF-S ; CF0 ; moment A de `src/main/**`) ; T13s-O, T13s-C (avis
juridique ; T12b ; T13 ; en F1 ou F2b, confirmation du propriétaire) ; T13m (vérification à la source, T13, CF5).

**Consigne (4) — questions au propriétaire** : **aucune posée**. Une question est **préparée** pour le cas (iv) (§4.4),
posée seulement si T12b ou l'avis juridique ne retient qu'une forme hors de l'installateur. L'avis juridique reste une
condition ; la voie réseau, la mémoire, la taille et les mises à jour sont techniques ; l'information inexacte sur Word
de bureau est un signalement de la coordination, pas une question.

**Références vérifiées au code pour la v15** (tête `b1806751`, `sed -n` ou `grep -n`) : `hosting.ts:32`, `:37-74` ;
`hosting/service.ts:348-351` ; `sync/service.ts:290`, `:334`, `:668-688` ; registre l. 260 ; `electron-builder.yml:74-76`,
`:94` ; `POINTS_A_VALIDER_LICENCE.md:52`, `:59`, `:60` ; `O-hebergement.md:95-96` ; `src/main/main.ts` (fenêtres) ;
`git grep -n "setCertificateVerifyProc\|certificate-error" HEAD -- src` : vide ; note T12 l. 7, 19, 33, 86, 92-103, 112,
150 ; `DECISIONS.md:171-177` (inchangé). Estimation recalculée par script : 140 à 205.

**Limites de cette révision** : aucune sonde de code ; le relais par le point (voie (a)) n'est tenu que par des essais
écrits, et sa faisabilité (adresses absolues, en-têtes, WebSocket) reste à établir par T12b ; les faits marqués [S]
(Windows d'ONLYOFFICE, relais de Collabora, SharePoint Server) viennent d'extraits de recherche, les pages primaires étant
injoignables le 2026-10-19 ; l'état des arbres est celui du 2026-10-19 au soir (intégration de `cf-CF0` et `cf-E1b` en
cours dans la copie principale, non validée) et peut changer avant les intégrations (P-8 au moment A).

---

## Annexe J — relecture d'architecte de la v15 (2026-10-20, tour 2), texte reçu ; réponses à la section 16

Verdict : **refusée** (`approve: false`).
- **major** : La clause « Les deux, au choix de l'admin » de Q-SD-17 est appliquée avec une condition de retour incomplète, et cela touche T12b, déclarée prête. Au §4.4, les cas (i) et (iv) disent « pour un serveur ou pour les deux ». Le cas (ii) ne joue que si « aucun des deux serveurs ne peut tourner gratuitement sur la machine d'un point courant ». La section 10 de T12b demande seulement si F2a est faisable (installateur par utilisateur, hors ligne, taille), sans dire sur quelle machine de point. Elle ne demande pas, serveur par serveur, s'il tourne sur un point courant, c'est-à-dire un poste Windows 10 ou 11 qui fait tourner l'application Electron. Or les faits déjà relevés par la fiche rendent ce cas probable : Collabora n'a pas de serveur natif pour Windows [S] ; ONLYOFFICE pour Windows annonce Windows Server 2016 ou plus récent [S] ; Docker Desktop est payant pour une administration [S] ; WSL 2 exige des droits d'administrateur et la virtualisation. Exemple : ONLYOFFICE tourne sur le poste du point, mais Collabora seulement sur un point Linux ou sous WSL 2. La fiche ferait alors construire T13s-C avec un « refus expliqué si un prérequis manque », sans revenir au propriétaire. La coordination fixerait seule ce que veut dire « au choix de l'admin », alors que sa lecture est « à confirmer par le propriétaire au besoin ». C'est le même genre de défaut que le majeur 1 de la v14. Correction : écrire le cas (ii) « pour un serveur ou pour les deux » ; dans la section 10 de T12b, exiger pour chaque serveur une conclusion sur un point courant (Windows 10 ou 11, installateur par utilisateur, sans Docker Desktop payant) et l'ouverture du cas (ii) le cas échéant ; ajouter à la vérification (6) un contrôle de cette conclusion.
- **minor** : L'en-tête du §1.4 a été abîmé par la révision. À la ligne 679 de la fiche, il ne reste que « et arbres non intégrés (procédure P-8) » : « ### 1.4 Branches » a disparu. La v14 l'avait à la ligne 612 et la version du dépôt à la ligne 507. `grep '^#'` ne trouve plus de §1.4, alors que la fiche y renvoie une dizaine de fois (« lecture unique de P-8, §1.4 »). À rétablir.
- **minor** : Des lectures de code sont marquées [C] au lieu de [V]. Ligne 652 : « Au dépôt [C], relus par `sed -n` et `grep -n` ». Ligne 5513 : « Au dépôt [C] : le point écoute la boucle locale… ». Or la légende réserve [C] aux choix écrits de la coordination ou d'un chantier.
- **minor** : La vérification (1a) de T12b reste calibrée sur une seule forme de titres. L'awk ne commence qu'à `/^## 1[. ]/`, et la vérification (3) n'impose pas cette numérotation (« grep -n '^## ' et relecture »). Essai fait : sur une note témoin titrée « ## Formes de diffusion », avec `[V]` et `[V, Docker Hub]` sans adresse, (1a) ne rend rien. Une note qui ne numérote pas ses sections passe donc sans contrôle. Correction : imposer « ## N. » dans la vérification (3), ou faire démarrer (1a) à la fin du §0. Détail : (1b) écrit dans /tmp/def et /tmp/used ; un `mktemp` conviendrait mieux.
- **minor** : La section 7 de T12b et la voie (a) supposent que le serveur fourni est sur la boucle locale de la machine du point. Or, sur un point Windows, Collabora, et ONLYOFFICE hors de Windows Server, ne tourneraient que sous WSL 2 ou dans un conteneur. En mode NAT de WSL 2 (le mode par défaut), Linux joint Windows par l'adresse IP de l'hôte, pas par 127.0.0.1 ; le mode « mirrored » n'existe que sous Windows 11 22H2 ou plus récent [S, learn.microsoft.com/windows/wsl/networking, recherche du 2026-10-19 ; WebFetch rend ENOTFOUND]. Le sens serveur → point (lecture de la version et rappel) ne passe alors pas par la boucle locale : le point doit écouter une adresse joignable depuis la machine virtuelle, et le pare-feu de l'interface vEthernet entre en jeu. Les sections 2 et 7 de T12b doivent traiter ce cas. L'essai (8) de T13s (« ne répond pas sur l'adresse réseau de la machine ») doit aussi viser l'adresse de la machine virtuelle. Fait utile, lu à la source [V, raw.githubusercontent.com/ONLYOFFICE/server, Common/config/default.json l. 472-474 et Common/sources/utils.js l. 332-347] : par défaut, ONLYOFFICE refuse de télécharger depuis une adresse privée (`allowPrivateIPAddress: false`), sauf si l'adresse figure dans le jeton JWT (`directIfIn.jwtToken`).
- **minor** : Le cahier des charges de T12b ne cite ni la règle de licence du dépôt, ni son précédent, ni ses contrôles de construction. (a) DEPENDENCIES.md:166-167 : « Copyleft fort (GPL/AGPL) exclu des composants distribués sans décision explicite ». (b) R-FONC002-ONE (DECISIONS.md:79) : l'exception MPL est accordée « exclusivement » au lecteur ONE, « sans extension globale aux composants MPL », avec « accès aux sources couvertes correspondantes obligatoires ». C'est le précédent direct pour Collabora (MPL 2.0) et, par analogie, pour les sources d'ONLYOFFICE ; T12b doit dire que Q-SD-17 tient lieu de décision explicite pour les deux serveurs, sous réserve de l'avis. (c) Les contrôles `scripts/check-licenses.mjs`, `licences-lib.mjs` (ONE_MPL_EXCEPTION), `bundle-net.mjs` et `check-package.mjs` refuseraient aujourd'hui un composant AGPL ou MPL dans l'installateur : la faisabilité de F2a suppose de les modifier (COORD). (d) `scripts/split-installer.mjs` découpe l'installateur en morceaux de 28 Mio, à cause d'une « limite de transfert de fichiers vers l'utilisateur » : c'est une contrainte de diffusion à ajouter à la section 4 (taille). Les sections 1 et 4 doivent citer ces quatre points.
- **minor** : Mises à jour de sécurité en F2a. La rangée n° 18 ne renvoie qu'à la rangée n° 10. Elle doit renvoyer aussi à la rangée n° 12 (« Mises à jour et sécurité », règlement (UE) 2024/2847), car livrer un serveur dans l'installateur rend le diffuseur responsable des vulnérabilités du composant livré. La section 5 doit dire comment un correctif du serveur parvient aux utilisateurs alors que le produit n'a pas de mise à jour automatique (H-05 et R-05 ; electron-builder.yml:74-76) : par un nouvel installateur de Project OS, ou par le paquet de l'éditeur, ce qui ferait diverger la version livrée. T12b doit aussi citer H-05 et l'ADR-0009 (installateur NSIS par utilisateur, hypothèse) quand elle évalue l'élévation qu'exige un service Windows ou WSL 2.
- **minor** : L'état P-8 n'est plus à jour. Deux arbres de plus existent, `.claude/worktrees/wf_51026898-fa3-1` et `-2` (verrouillés par un agent, à `b1806751`, créés à 23 h 22). Ils portent les fichiers de sd-T3a (`access/service.ts`, `sync/{contents,service}.ts`, `authority.ts`, essai) et d'uc08-E2. La fiche parle de « six arbres ». Aucun fichier nouveau, et la disjonction de T12b et de T1c est inchangée : c'est à écrire. De même, la fiche voisine uc08-visibilite v15 (en relecture) déclare prêtes T8-b (`docs/guide/*`) et RO-1 (`src/core/access/partial-write.ts`, nouveau, et son essai). Le tableau des voisines cite la v14. Les fichiers sont disjoints de T1c et de T12b. L'essai de cohérence de RO-1 ne couvre que les règles `write` et `admin` du catalogue, alors que les quatre méthodes de T1c sont `always` ; c'est à mentionner.

Synthèse du relecteur (reprise telle quelle) :

> Refusée : un défaut majeur, sept mineurs. Relecture hostile de la fiche sync-documents v15, tour 2, faite en lecture seule à la tête b1806751.
>
> **Décisions**
> - Q-SD-17, Q-RO-IA et Q-DES-W sont citées mot pour mot : comparaison par script avec DECISIONS.md l. 175-177, trois sur trois. La lecture de la coordination est citée comme telle.
> - Ce qui reste un défaut : le cas (ii) de retour au propriétaire ne couvre que le cas où aucun des deux serveurs ne tourne sur un point courant. Les cas (i) et (iv) disent « pour un serveur ou pour les deux ». De son côté, la section 10 de T12b ne demande pas de conclusion serveur par serveur sur un poste Windows qui héberge le point. La clause « Les deux, au choix de l'admin » serait donc interprétée par la coordination seule (majeur, il touche T12b).
>
> **Références au dépôt, relues à la tête**
> - Toutes exactes : hosting/service.ts:348-351, hosting.ts:32, sync/service.ts:334 et 668-688, electron-builder.yml:74-76 et 94, POINTS_A_VALIDER_LICENCE.md l. 52 et 59-60, registre l. 260, DECISIONS.md:24 et 37, endpoint.ts:47, authority.ts:205-210, project-os-point.xml:5-7, O-hebergement.md:24-29 et 95-96, note T12 l. 69-71, 86, 92-103 et 112, fiche connecteurs l. 1099 (version à la tête).
> - `git grep` ne trouve dans src ni setCertificateVerifyProc ni certificate-error.
> - 49 entrées dans la copie principale ; estimation de 140 à 205 cycles recalculée juste.
>
> **Faits sur les produits tiers**
> - Relus à la source par curl :
>   - ONLYOFFICE : how-it-works.md l. 16, doceditor.md l. 14, 17, 40 et 49, conditions additionnelles de la licence, AGPL §5 et §13.
>   - Collabora : wsd/protocol.txt l. 1382-1383, README l. 75-77.
> - Par WebFetch : la version 10.0.0 marquée « Latest » le 12 Oct ; l'image collabora/code de 468 MB, « suitable for home use ».
> - Confirmés par recherche [S] : Windows Server 2016 pour ONLYOFFICE, aucun Collabora natif pour Windows, Docker Desktop payant pour les administrations, limite d'environ 2 Go de NSIS, coédition par SharePoint Server sur site.
> - helpcenter.onlyoffice.com rend ENOTFOUND.
>
> **Tranches déclarées prêtes**
> - **T12b**
>   - Fichiers disjoints : vérifié sur les huit arbres, dont deux nouveaux (wf_51026898-fa3-1 et -2), sur la copie principale, sur les 24 branches non intégrées et sur les tranches prêtes des voisines. Aucune question ouverte ; intégrable seule.
>   - Sonde dans un arbre détaché /dev/shm/rev15-sd-t12b, retiré ensuite : les vérifications (5) et (6) fonctionnent.
>   - Mais (1a) ne contrôle rien si la note ne numérote pas ses titres « ## 1. ».
>   - Sa conclusion doit traiter le cas (ii) serveur par serveur (majeur).
> - **T1c** : réellement prête en série après sd-T3a. Les ordres écrits avec ap-T0, cf-CF0 et cf-E1b tiennent ; aucun fichier commun avec RO-1 ni T8-b.
>
> **Mineurs**
> - En-tête du §1.4 abîmé par la révision.
> - Lectures de code marquées [C] au lieu de [V].
> - Le cas WSL 2 et conteneur manque dans les deux sens de flux (en mode NAT, Linux ne joint Windows que par l'adresse de l'hôte).
> - La règle de licence du dépôt (copyleft exclu sans décision explicite) et l'exception MPL R-FONC002-ONE ne sont pas citées ; les contrôles de construction (check-licenses, check-package) et split-installer non plus.
> - La rangée 18 doit renvoyer aussi à la rangée 12 (mises à jour et sécurité, règlement 2024/2847) ; H-05 n'est pas cité.
> - L'état des arbres de chantier et des fiches voisines n'est plus à jour.
>
> Aucune tranche de code de coédition n'est déclarée prête ; l'avis juridique reste une condition humaine.

---

## 16. Réponses à la relecture de la v15 (historique, v16)

Relecture reçue : relecture d'architecte de la v15 (tour 2 de la révision Q-SD-17), **refusée**, un défaut majeur et sept
mineurs ; texte reproduit à l'annexe J. Lecture seule du dépôt à la tête `52339cf8` [V, `git rev-parse HEAD` :
`52339cf8d504af810e9daf7112f38f674697eb61`] ; la relecture avait lu `b1806751`. Entre les deux, `src/` ne change que par
`cf-CF0` et `cf-E1b`, intégrées (`c48c2955`) : aucun fichier cité par T12b ni par T1c, hors l'entrée de
`migrations-frozen.test.ts` [V, `git diff --stat b1806751 52339cf8`]. Aucun fichier du dépôt modifié, aucun code, aucun
arbre créé ; les témoins des vérifications de T12b et les sources tierces lues sont sous la sonde de la session, non
conservés.

**Majeur — « Les deux, au choix de l'admin » : verdict serveur par serveur sur un point courant.** **Juste. Corrigé.**
- §4.4 : le cas (ii) dit désormais « pour un serveur ou pour les deux », comme (i) et (iv) ; il s'ouvre sur un verdict
  `sous condition`, `non` ou `non établi` ; un paragraphe nouveau explique pourquoi la coordination ne fixe pas seule ce
  que devient « au choix de l'admin » ; une **question préparée pour le cas (ii)**, en langage simple, avec exemple,
  options et recommandation provisoire, **n'est pas posée** : elle dépend de la conclusion de T12b. Si (ii) et (iv) se
  présentent ensemble, ils sont posés dans un seul message, serveur par serveur.
- T12b : définition écrite du **point courant** (Windows 10 ou 11, 64 bits, application Electron qui lance le point,
  installateur par utilisateur, `electron-builder.yml:94` et ADR-0009, sans Docker Desktop payant, WSL 2 non activé au
  départ) ; la section 2 évalue chaque serveur d'abord sur ce point ; la section 10 porte **une ligne de verdict par
  serveur**, au format exact `Point courant — <serveur> : <verdict> — …`, avec « cas (ii) » écrit dès que le verdict n'est
  pas `oui` ; `oui` n'est permis que sans autre prérequis que l'installateur par utilisateur (vérification (6 bis)).
- Vérification (6) : contrôle par script des deux verdicts, de leur forme et du « cas (ii) » ; essayée sur des témoins
  (rouge sur un verdict manquant et sur « sous condition » sans « cas (ii) »).
- T13s : chaque sous-tranche (T13s-O, T13s-C) n'est construite qu'après un verdict `oui` de T12b pour son serveur, ou
  après la réponse du propriétaire au cas (ii) pour ce serveur ; le « refus expliqué si un prérequis manque » ne vaut
  que pour un prérequis que le verdict ou la réponse du propriétaire admet. Repris au §0, au §3.2 (règle d'ordre), au §3.3
  (non prêtes), au §3.4, au §5 (risque nouveau) et au §6.
- Faits relus à la source [V] (§1.3 octies, ajouts de la v16), qui confirment que le cas est probable pour les deux
  serveurs [H] : l'installateur Windows d'ONLYOFFICE exige les droits d'administrateur (`PrivilegesRequired=admin`),
  installe des services Windows et télécharge ses prérequis ; le dépôt de Collabora ne porte, pour Windows, que
  l'application de bureau ; WSL 2 s'active en mode administrateur avec la virtualisation ; Docker Desktop est payant pour
  une administration et demande, sous Windows, une édition Enterprise, Pro ou Education.

**Mineur 1 — en-tête du §1.4.** **Juste. Corrigé** : « ### 1.4 Branches et arbres non intégrés (procédure P-8) » est
rétabli ; le reste de ligne « et arbres non intégrés (procédure P-8) » collé après le tableau du §1.3 octies est retiré
[V : `grep -n '^### 1.4'` rend une ligne].

**Mineur 2 — lectures de code marquées [C].** **Juste. Corrigé** : « Au dépôt [C] » devient « Au dépôt [V] » au §1.3
octies (ajouts de la v15) et à la section 15 (réponse au majeur 2 de la v14) ; la légende est inchangée ([C] reste réservé
aux choix écrits de la coordination ou d'un chantier).

**Mineur 3 — vérification (1a) calibrée sur une seule forme de titres ; (1b) dans `/tmp`.** **Juste. Corrigé.**
- La vérification (3) impose les titres `## 0. ` à `## 10. ` et `## Sources`, et rend tout autre titre de niveau 2 ;
  (1a) démarre à la fin du §0 et rend « manque : ## 0. » si le §0 manque : une note non numérotée ne passe plus.
- (1a) contrôle aussi **chaque** `[V]` d'une ligne, pas la ligne entière : une ligne qui porte `[V](https://…)` puis
  `[V, Docker Hub]` est rendue (la v15 l'acceptait) ; la règle de citation de la note est écrite en conséquence.
- (1b) écrit dans un dossier de `mktemp -d`, retiré ensuite.
- Essais [V] : bloc extrait de la fiche et exécuté sur six témoins et sur la note T12 (résultats dans T12b) ; le témoin du
  relecteur (« ## Formes de diffusion » avec `[V]` et `[V, Docker Hub]` sans adresse) est rendu par (1a), (3) et (6).

**Mineur 4 — WSL 2 et conteneur dans les deux sens de flux.** **Juste. Corrigé.**
- Faits lus à la source [V] (`MicrosoftDocs/WSL`, `WSL/networking.md`, source de la page que la relecture n'avait pu lire) :
  en NAT, Windows joint Linux par `localhost`, Linux joint Windows par l'adresse de l'hôte ; un poste du réseau ne joint la
  machine virtuelle que par un renvoi de port ; « mirrored » seulement sous Windows 11 22H2 ou plus récent ; pare-feu
  Hyper-V actif par défaut sous Windows 11 22H2 avec WSL 2.0.9 ou plus. La règle d'ONLYOFFICE sur les adresses privées et
  l'exception du jeton JWT sont relues [V] (`default.json` l. 308-315 et 472-474, `utils.js` l. 332-347 et 375-398).
- T12b sections 2 et 7 traitent le cas WSL 2 et conteneur, par voie et par mode (vérification (6) : « WSL 2 » exigé dans
  les deux sections) ; §2.14 : note sur le sens serveur → point sous WSL 2 ; §4.3 point 18 complété.
- T13s essai (8) vise aussi l'adresse de la machine virtuelle (WSL 2 en NAT) et, en mode « mirrored », les adresses de
  l'hôte, depuis un autre poste ; essai (8c) nouveau : sous WSL 2 en NAT, lecture et rappel atteignent le point par
  l'adresse de l'hôte en HTTPS, et les adresses figurent dans la configuration signée.

**Mineur 5 — règle de licence du dépôt, précédent et contrôles de construction.** **Juste sur le fond. Corrigé, avec une
nuance.**
- T12b section 1 cite `DEPENDENCIES.md:166-167` (copyleft fort exclu sans décision explicite) et R-FONC002-ONE
  (`DECISIONS.md:79`, exception « exclusivement » pour le lecteur ONE, « sans extension globale aux composants MPL ») ;
  elle écrit, comme **lecture [P] soumise au juriste**, que Q-SD-17 tient lieu de décision explicite pour les deux
  serveurs, sous réserve de l'avis, et qu'il faut une exception propre, aussi bornée que `ONE_MPL_EXCEPTION`.
- Contrôles cités : `licences-lib.mjs:6`, `:13`, `:17-22`, `bundle-net.mjs:26-27`, `check-licenses.mjs:1-4`,
  `check-package.mjs:1-16` et `:139-158`. **Nuance** [V] : ces contrôles ne voient que les paquets npm et les dossiers
  nommés ; un serveur copié par `extraResources` n'y serait **ni refusé ni inventorié** — ce n'est pas un refus qui
  bloquerait F2a, c'est une absence de contrôle ; il faut les étendre (COORD, dans T13s), ce que T12b décrit.
- Section 4 : `split-installer.mjs:1-2` et `:10` (morceaux de 28 Mio, « limite de transfert de fichiers vers
  l'utilisateur ») ; borne de `resources/engine` (`check-package.mjs:47`).

**Mineur 6 — mises à jour de sécurité, rangée 12, H-05.** **Juste. Corrigé.**
- La rangée n° 18 renvoie aux rangées n° 10 **et** n° 12 (« Mises à jour et sécurité », règlement (UE) 2024/2847), avec
  ces mots exacts ; la vérification (5) le contrôle par script (essayée : rouge sans la rangée n° 12).
- Section 5 de T12b : voies (α) nouvel installateur de Project OS et (β) paquet de l'éditeur installé par l'administrateur
  (version divergente), comparées ; H-05 (`DECISIONS.md:65`), R-05, ADR-0009 (`ARCHITECTURE_DECISIONS.md:99-103`) et
  l'élévation qu'exige chaque mise à jour (service Windows, WSL 2) sont cités. §5 : risque « serveur fourni jamais mis à
  jour » complété.

**Mineur 7 — état P-8 et fiches voisines.** **Juste. Corrigé et refait à `52339cf8`.**
- Arbres [V, `git worktree list`, `git status --short`] : `ap-T0` dans `wf_7a5f0ca1-042-1` (et deux arbres détachés de
  relecture `/dev/shm/rel-ap-T0-def`, `-wt`) ; finitions de la troisième vague dans `wf_51026898-fa3-1` (sd-T3a), `-2`
  (uc08-E2), `-3` (uc08-ACC-1a), `-4` et `-9` (sd-T2c, avec `pieces.ts`, `MATRICE.md` et le chapitre 08 du guide) ;
  cinquième vague : `wf_0289c9cf-814-2`, verrouillé, sans fichier modifié à la lecture ; `wf_9585b7fa-da6-1`, `-2` portent
  encore les fichiers de `cf-CF0` et `cf-E1b`, intégrées ; `wf_e1fdde96-548-1` à `-4`, l'état antérieur de la troisième
  vague. Aucun ne touche `docs/juridique/` ni `docs/conception/COEDITION_*` ; 24 branches non intégrées, aucune sur ces
  chemins.
- Conséquences pour T1c : `cf-CF0` intégrée, l'ordre sur `migrations-frozen.test.ts` passe à `ap-T0` ; `ap-T0` est en
  construction et tient `catalog.ts` : T1c vient **après `sd-T3a` et après `ap-T0`** (registre l. 540 et 550), puis
  avant RJ d'`uc08` si elle est lancée la première (fiche `uc08-visibilite` v16, l. 1083-1085) ; la recommandation de la
  v15 « T1c d'abord » sur `catalog.ts` est retirée (elle supposait `ap-T0` en attente).
- Fiches voisines : `uc08-visibilite` **v16** approuvée (`52339cf8`) ; T8-b (`docs/guide/etats.md`,
  `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts`) et RO-1
  (`src/core/access/partial-write.ts`, `tests/unit/acces-lecture-seule-regle.test.ts`) **en construction** (cinquième
  vague), disjointes de T12b et de T1c [V] ; l'essai de cohérence de RO-1 ne vise que les règles `write` et `admin` de
  statut autre que `always` (fiche l. 1028-1029) : les quatre méthodes `always` de T1c en sont hors, ce qui est voulu
  (méthodes du poste, lisibles et effaçables par un compte en lecture seule) ; une méthode de T1c qui ne serait pas
  `always` tomberait sous la règle « écriture nouvelle refusée par défaut au compte `partial` » de RO-1 — l'essai de
  droits de T1c le rougit déjà.

**Demandes O-4 (e) et (f) d'`assistants-projet-admin`** (registre l. 540-541, « à reprendre à la prochaine révision ») :
**reprises.** (e) T1d ne dit plus que la fiche `assistants` emploie `recoverableStation` ; le mode `keep`, qui n'avait que
ce demandeur, est retiré de T1d [P] (contenu et essai), un module futur le demandera par P-8. (f) T0n inscrit à son
inventaire les relevés futurs de cette fiche (`askPropose` en `exception`, `publish.ts` en `handled` s'il a son propre
relevé), posés par la tranche qui les crée.

**Suites.**
- Estimation [H] : T12b passe à 3–4 cycles (+1, +1) ; total **141 à 206** (§6, recalculé par script).
- Tranches prêtes, dans l'ordre : **T12b** (aucun ordre imposé), puis **T1c**, en série après l'intégration de `sd-T3a`
  et d'`ap-T0` (§3.3). Non prêtes : T13, T13s-O, T13s-C, T13m ; l'avis juridique est une condition humaine, pas une
  question ; T13s-O et T13s-C attendent en plus le verdict de T12b et, s'il n'est pas `oui`, la réponse au cas (ii).
- Questions au propriétaire posées maintenant : **aucune**. Deux questions préparées (cas (ii) et (iv)), non posées.

**Limites de cette révision** : aucune sonde de code ; la faisabilité du relais (voie (a)) et les verdicts restent à
établir par T12b ; les faits WSL, Docker et ONLYOFFICE passent à [V] par les sources des pages (dépôts publics), les pages
publiées restant injoignables (ENOTFOUND) ; l'exigence « Windows Server 2016 » d'ONLYOFFICE reste [S] ; l'état des arbres
est celui du 2026-10-20 et peut changer avant les intégrations (P-8 au moment A).

## Annexe — dernière relecture d'architecte (v16, 2026-10-19), texte reçu
Verdict : approuvée.
- **minor** : Une ligne périmée au §3.2 contredit l'ordre de T1c. Dans le tableau « Suite par fichier partagé », la rangée `core/access/catalog.ts`, `tests/unit/access.test.ts` (l. 3942 de la fiche) écrit encore « **T1c** (méthodes du dossier, `always`, plafond) → `ap-T0` […] ; ordre recommandé au §3.3, réversible entre T1c et `ap-T0` ». Or le §3.3, le §4.3 point 1, la section 16 et le registre (l. 540 : « `sd-T1c` […] attendent `ap-T0` ») mettent T1c après `ap-T0`. `ap-T0` modifie d'ailleurs déjà `catalog.ts` (+3 lignes) et `migrations-frozen.test.ts` (+4) dans `wf_7a5f0ca1-042-1`. Dans le même tableau, l. 3964 dit `cf-CF0` et `cf-E1b` « (en finitions) » alors qu'elles sont intégrées (`c48c2955`), et l'en-tête cite encore « registre à la tête `fcb702ee` ». L'ordre qui fait foi (§3.3 et registre) est juste ; il reste à aligner cette rangée pour qu'aucune lecture du §3.2 ne lance T1c avant `ap-T0`.
- **minor** : L'état P-8 a changé depuis la lecture de l'auteur ; la disjonction de T12b et de T1c tient toujours. Constat à 52339cf8 vers 01 h Z : `wf_0289c9cf-814-2` n'est plus verrouillé et porte, indexés, `src/core/access/partial-write.ts` et `tests/unit/acces-lecture-seule-regle.test.ts` (RO-1). Deux arbres nouveaux : `-814-3` (T8b : `docs/guide/etats.md`, `docs/guide/03-methodes-studio.md`, `tests/unit/guide-limites-uc08.test.ts`) et `-814-7` (verrouillé, fichiers de RO-1 non suivis). Le §1.4 ne cite pas non plus l'arbre de vérification `/tmp/claude-0/-home-user-project-os-desktop/d0258111-12d8-5652-bc3a-b4e34ea7c1d9/scratchpad/audit/wt-q` (`coord-p6-sheetjs` à `d848508a`, depuis le 2026-10-14). Celui-ci porte des changements non validés de `scripts/check-package.mjs`, `dispatcher.ts`, `backend-app.ts`, `types.ts` et `main.ts`. Aucun de ces arbres ne touche un fichier de T12b ni de T1c. En revanche, `check-package.mjs` est un fichier que T13s prévoit d'étendre : à relever à son moment A.
- **minor** : Le fait [V] sur l'installation hors ligne d'ONLYOFFICE est incomplet. La fiche dit que l'installateur « télécharg[e] ses prérequis chez leurs éditeurs » [V, `exe/products.iss`]. C'est exact pour le parcours de `common.iss` (l. 1493-1519 : `Dependency_AddErlang`, `AddRabbitMq`, `AddPostgreSQL`…). Mais `products.iss` définit aussi une variante `Dependency_AddBundled*` pour chaque prérequis (l. 87-327 : VC, Erlang, RabbitMQ, PostgreSQL, Redis, Python, WinAcme, OpenSSL). Ces variantes passent par `ExtractTemporaryFile`, donc par un fichier embarqué : une variante embarquée, hors ligne, est prévue par l'éditeur. Avant de conclure sur F2a hors ligne (et donc sur le cas (iv)), les sections 1 et 4 de T12b devraient vérifier si une construction de ce type existe et quelle taille elle a.
- **minor** : La vérification (1a) peut être contournée par l'ordre des sections. (1a) ne contrôle que ce qui suit `## 0.`, et (3) n'impose pas l'ordre des titres. Essai fait avec le bloc extrait de la fiche : sur une note dont le `## 0.` est placé en dernier, un `[V, Docker Hub]` sans source au §3 n'est pas rendu, et (3) ne rend rien non plus. Il suffit d'ajouter à (3) un contrôle d'ordre, par exemple : le premier titre de niveau 2 doit être `## 0. ` et les numéros doivent croître.
- **minor** : Le cas (ii) ouvert par un verdict « non établi » n'est pas réglé. Un verdict `non établi` ouvre le cas (ii), mais la question préparée suppose un constat négatif (« ne fonctionne pas tel quel sur un PC Windows ordinaire »). La fiche doit dire si, pour « non établi », la coordination complète d'abord l'évaluation (environnement qui joint les éditeurs, §4.3 point 4) ou pose la question en exposant l'incertitude. Sinon, le propriétaire serait interrogé sur des faits non établis, avec une formulation inexacte.
- **minor** : Les limites des éditions gratuites ne figurent ni dans le verdict ni dans les cas de retour. CODE est décrit comme « suitable for home use » [V] et « not recommended for production », avec 10 documents et 20 connexions [S] ; ONLYOFFICE annonce « up to 20 recommended ». Le verdict `oui` ne porte que sur le fait de tourner gratuitement sur un point courant. Or « que cela reste gratuit » et « au choix de l'admin » peuvent être restreints en pratique par ces limites. La section 10 de T12b devrait dire, serveur par serveur, si ces limites restreignent le choix, et nourrir la question préparée du cas (ii). Sans cela, la coordination jugerait seule qu'une édition « pour usage domestique » répond à la demande.
- **minor** : Personne n'est désigné pour choisir la voie des correctifs de sécurité du serveur fourni. Le §4.3 point 21 et la section 5 de T12b comparent (α) un nouvel installateur de Project OS et (β) le paquet de l'éditeur installé par l'administrateur, puis écrivent « T13s applique la voie retenue » sans dire par qui elle est retenue. Avec (β), la version qui tourne n'est plus celle de l'installateur, et la politique de mises à jour manuelles confirmée par le propriétaire (H-05, R-05) change. Il faut dire qui tranche, et faire de (β) un retour au propriétaire, comme le cas (iv), s'il est retenu. T13s n'est pas prête, d'où la gravité mineure.

Synthèse du relecteur : Approuvée : aucun défaut bloquant ni majeur, sept défauts mineurs. Relecture hostile de la fiche sync-documents v16 (tour 3), faite en lecture seule à la tête 52339cf8.

**Décisions**
- Q-SD-17, Q-RO-IA et Q-DES-W sont citées mot pour mot. Je l'ai vérifié par script contre `DECISIONS.md` l. 175-177. La lecture de la coordination est citée comme telle, avec « à confirmer par le propriétaire au besoin ».
- « Les deux, au choix de l'admin » est désormais appliqué serveur par serveur, ce qui corrige le majeur du tour 2 :
  - T12b rend un verdict par serveur sur un point courant, au format contrôlable, et `oui` n'est permis que sans droits d'administrateur, sans WSL 2 et sans Docker Desktop ;
  - tout autre verdict ouvre le cas (ii) pour ce serveur ;
  - T13s-O et T13s-C ne se construisent, chacune, qu'après un `oui` ou après la réponse du propriétaire.
- « Dans l'installeur » : seule F2a suit la lettre. F1 et F2b renvoient au cas (iv).
- Rien n'est décidé à la place du propriétaire. Les deux questions préparées ne sont pas posées.

**Défauts du tour 2 : tous traités**
- En-tête du §1.4 rétabli.
- Marques [C] passées à [V].
- Vérifications (1a), (1b), (3), (5) et (6) refaites.
- WSL 2 traité dans les deux sens de flux, avec l'essai (8c).
- Règle de licence `DEPENDENCIES.md:166-167`, précédent R-FONC002-ONE et contrôles de construction cités, avec la nuance juste qu'ils ne voient pas `extraResources`. `split-installer.mjs` est ajouté.
- La rangée 18 renvoie aux rangées 10 et 12. H-05 et l'ADR-0009 sont cités.
- P-8 refait à 52339cf8.

**Références au dépôt, relues à la tête : toutes exactes**
- `DECISIONS.md` :24, :37, :65 et :79 ; `DEPENDENCIES.md` :166-170, :182 et :183 ; `ARCHITECTURE_DECISIONS.md` :99-103 ; `electron-builder.yml` :74-76 et :94.
- `hosting.ts` :32 et :37-74 ; `hosting/service.ts` :348-351 ; `sync/service.ts` :334 et :668-688.
- `licences-lib.mjs` :6, :13 et :17-22 ; `bundle-net.mjs` :26-27 ; `check-licenses.mjs` :1-4 ; `check-package.mjs` :1-16, :47 et :139-158 ; `split-installer.mjs` :1-2 et :10.
- `POINTS_A_VALIDER_LICENCE.md` l. 52, 54, 59 et 60 ; `project-os-point.xml` :5-7 ; `O-hebergement.md` :24-29.
- Registre l. 494, 503, 522, 534, 540 et 550 ; fiche `uc08-visibilite` l. 1028-1029 et 1083-1085 ; fiche `assistants-projet-admin` l. 1237-1242.

**Faits sur les produits tiers**
- Relus à la source par curl :
  - WSL : `networking.md`, `install.md`, `install-manual.md` (lignes justes) ;
  - ONLYOFFICE : `common.iss` (`PrivilegesRequired=admin` l. 164, `MinVersion` l. 168, x64 l. 143, `LocalService`, HKLM), `products.iss`, `default.json` l. 308-315 et 472-474, `utils.js` l. 332-347 et 375-398 ;
  - Collabora : `windows/coda/README.md` l. 4 et `README.md` l. 75-77 et 117 ;
  - Docker : documentation des licences (« government entities ») et de l'installation Windows (installation par utilisateur, éditions Enterprise, Pro ou Education, 8 Go de mémoire) ;
  - Podman Desktop et Rancher Desktop : licence Apache 2.0.
- « Windows Server 2016 » pour ONLYOFFICE : confirmé par WebSearch, et à juste titre marqué [S] (WebFetch de helpcenter : ENOTFOUND).
- Nuance non relevée par la fiche : `products.iss` prévoit aussi des prérequis embarqués (variantes `Dependency_AddBundled*`).

**Tranches déclarées prêtes**
- **T12b**
  - Fichiers disjoints de tous les arbres, des 24 branches non intégrées et de la copie principale : vérifié. Aucune ligne du registre ne vise `docs/juridique/`.
  - Aucune question ouverte ; intégrable seule.
  - Le bloc de vérifications, extrait de la fiche, a tourné sur sept témoins et sur la note T12 :
    - les résultats annoncés sont confirmés, dont les neuf lignes de la note T12 en (1a) ;
    - le bloc ne rend rien sur une note conforme ;
    - il ressort sur un verdict absent ou placé hors du §10, sur un tiret court, sur un « cas (ii) » manquant et sur une rangée 18 sans les renvois ;
    - seul contournement trouvé : placer le §0 en dernier (mineur).
- **T1c** : réellement prête en série, après l'intégration de sd-T3a (`sync/service.ts`) et d'ap-T0 (`catalog.ts` +3 lignes, `migrations-frozen.test.ts`, vérifié dans l'arbre).
  - Elle n'a aucun fichier commun avec T8b, RO-1, E2, ACC-1a ni T2c.
  - Les quatre méthodes `always` sont exclues de l'essai de cohérence de RO-1.
  - Une rangée périmée du §3.2 contredit cet ordre (mineur).

**Estimation** : 141 à 206 cycles, total refait par script et exact.

**Mineurs restants**
- Rangée périmée du §3.2 sur l'ordre de `catalog.ts`.
- État des arbres changé depuis la lecture : -814-2 porte RO-1, -814-3 et -814-7 sont nouveaux, l'arbre `wt-q` n'est pas cité.
- Prérequis embarqués d'ONLYOFFICE non signalés.
- Contournement de (1a) par l'ordre des sections.
- Cas (ii) ouvert sur un verdict « non établi ».
- Limites des éditions gratuites absentes du verdict.
- Responsable du choix entre (α) et (β) pour les correctifs de sécurité non désigné.

## 17. Réponses à la relecture de la v16

Relecture reçue : relecture d'architecte de la v16 (tour 3), **approuvée**, aucun défaut bloquant ni majeur, sept mineurs ;
texte reçu à l'annexe qui précède. La v17 est écrite par la session de domaine SD, dans son arbre isolé, à la tête
`28479a52` [V, `git rev-parse HEAD`] ; la relecture avait lu `52339cf8`. Entre les deux, **dix-sept commits** (liste
corrigée en v17.1 : la v17 omettait les huit commits documentaires du matin, dont les décisions Q-RO-SH (a) et
Q-DES-DOC (b), `5980292`, et UC08-PERIMETRE, `01edd39`) : huit commits de décisions, de registre et de README
(`5980292`, `01edd39`, `bedbb95`, `2634683`, `9a9967a`, `901837b`, `84004ab`, `5500afb`), puis T3a (`7129ee55`),
`uc08-E2`, `uc08-ACC-1a`, T2c (`dd69c3ab`), `ap-T0` (`2f9d3406`), `uc08-RO-1`, `uc08-T8b`, contrats, statut, registre et
fiche v16 (`670dfef8`), et la table d'ordre de passage des fichiers partagés (`28479a52`) [V, `git log --oneline
52339cf8..28479a5` : 17 lignes]. Les numéros de ligne ci-dessous sont ceux de la v17.

**Mineur 1 — rangée périmée du §3.2 sur `catalog.ts`.** **Juste. Corrigé.**
- La rangée `core/access/catalog.ts`, `tests/unit/access.test.ts` (l. 4265) suit désormais le registre, qui fait foi
  (l. 552 à `28479a52`) : `ap-T0` (intégrée) ; puis `ap-T17` → T1c → `uc08-RJ` → `uc08-ACC-1b` → `ap-T6` → `ap-T9` →
  `ap-T15` → `ap-T14` ; la mention « réversible entre T1c et `ap-T0` » est retirée. L'ordre a changé depuis la
  relecture : `ap-T0` est intégrée, et la coordination a placé `ap-T17` avant T1c (l. 552) ; T1c commence donc après
  l'intégration d'`ap-T17` (§0, §1.5 l. 1030, §3.2, §3.3 l. 4422 et 4440-4448, §4.3 point 1, T1c).
- Rangée `connectors/**` (l. 4287) : `cf-CF0` et `cf-E1b` « (intégrées, `c48c2955`) ».
- En-tête du tableau (l. 4253) : registre à `28479a52` (table d'ordre de passage, l. 543-559) et zone SD à `157fb758`
  (l. 88), au lieu de « registre à la tête `fcb702ee` ». Les rangées des fichiers que la table du registre nomme
  (`catalog.ts`, `access/service.ts`, `recovery-fields.ts`, `assert-writable-inventory.ts`, `docs/guide/**`) la citent.

**Mineur 2 — état P-8.** **Juste. Refait, avec ses limites.** §1.4, l. 927-961 :
- observable d'ici [V] : deux arbres seulement (copie principale et arbre de la v17) ; clone superficiel (50 commits) ;
  136 références distantes, dont 122 branches ; la branche d'intégration (`157fb758`) et les quatre branches des
  sessions de domaine actives, rapatriées et lues : documents seulement (`DECISIONS.md`, leurs fiches) ; aucune ne
  touche un fichier de T12b, de T1c ou de T3a-f ;
- non observable d'ici [N] : les 117 autres branches distantes, les arbres `wf_*`, `/dev/shm/*` et l'arbre `wt-q` ;
- constats du relecteur repris et attribués [V du relecteur] (`-814-2` avec RO-1 indexée, `-814-3`, `-814-7`, arbre `wt-q`
  avec `scripts/check-package.mjs` non validé) ; RO-1 et T8b sont intégrées depuis ;
- `scripts/check-package.mjs` est à relever au moment A de T13s (l. 957 ; aussi dans la rangée T13s des tranches non
  prêtes, §3.3).

**Mineur 3 — prérequis embarqués d'ONLYOFFICE.** **Juste. Vérifié à la source et repris dans T12b.**
- Faits [V] (§1.3 nonies, l. 864-877) : le dépôt de l'éditeur construit un installateur « Prerequisites » (cible `exe-pr`,
  `prerequisites.iss`) qui embarque PostgreSQL, win-acme, Redis, Erlang, RabbitMQ, OpenSSL, Python et deux Visual C++ et
  les installe par les variantes `Dependency_AddBundled*` (`ExtractTemporaryFile`), en administrateur ; l'installateur
  principal n'appelle que les variantes qui téléchargent ; la version publiée v10.0.0 ne porte pas d'installateur
  « Prerequisites » parmi ses actifs ; son installateur principal fait 916 210 008 octets ; le site de l'éditeur reste
  injoignable d'ici [N].
- T12b section 1 (l. 3693-3700) et section 4 (l. 3774-3778) : établir si cet installateur est publié ou à construire, et
  sa taille, **avant** de conclure sur F2a hors ligne et sur le cas (iv) ; la recommandation préparée du cas (iv) le
  rappelle.

**Mineur 4 — ordre des sections.** **Juste. Corrigé et essayé.** Contrôle (3b) ajouté à la vérification (3)
(l. 3870-3873) : premier titre de niveau 2 `## 0. `, numéros croissants, `## Sources` en dernier. Bloc extrait de la fiche
par script et exécuté sur des témoins écrits sous
`/tmp/claude-0/-home-user-project-os-desktop/98775edd-a705-5db7-8dc4-96ebace828c8/scratchpad/sd/temoins-v17/`
(résultats écrits dans T12b, l. 3914 et suivantes) [V] : note conforme → rien ; §0 en dernier (avec le `[V, Docker Hub]`
sans source du relecteur au §3) → trois lignes « ordre : … » ; numéros non croissants → « ordre : « ## 3. Mémoire et
disque » après le n° 4 » ; `## Sources` avant le §10 → « ordre : dernier titre « ## 10. Conclusion », attendu « ## Sources » ».
Le bloc de la v16, extrait de la même façon, ne rend rien sur ces variantes.

**Mineur 5 — cas (ii) sur un verdict `non établi`.** **Juste. Décidé [P] et écrit.** §4.4, l. 4839-4844 : la coordination
(la session SD) complète d'abord l'évaluation si un environnement qui joint les éditeurs le permet ; sinon elle pose la
question en exposant l'incertitude, avec la variante « On n'a pas pu vérifier que… » ajoutée à la question préparée
(l. 4850-4852) ; elle ne présente jamais un fait non établi comme un constat. T12b section 10 dit, pour chaque `non
établi`, ce qui reste à vérifier et la source à joindre (point (vi), l. 3847-3849) ; §4.3 point 4 dit ce qui est
joignable depuis ce conteneur (l. 4676-4679).

**Mineur 6 — limites des éditions gratuites.** **Juste. Corrigé et essayé.**
- T12b section 10 porte une ligne par serveur, au format exact `Limites gratuites — <serveur> : <effet> — …`, avec
  `ne restreignent pas le choix`, `restreignent le choix` ou `non établi`, et « cas (ii) » pour les deux derniers
  (l. 3832-3841) ; la section 6 lit la limite de la **version publiée** et la qualification de l'éditeur (l. 3800-3802).
  Avec les faits connus, les deux serveurs paraissent tomber sous `restreignent le choix` (« up to 20 recommended »
  d'ONLYOFFICE [V, note T12] ; « suitable for home use » de CODE [V]) [H] ; T12b conclut.
- Question préparée du cas (ii) : variante (l. 4853-4854), exemple concret d'une équipe de 25 personnes (l. 4859-4862),
  option (e) « limites écrites à l'écran de l'administrateur » et recommandation (l. 4868-4874).
- Vérification (6c) ajoutée (l. 3884-3891), capable d'échouer, essayée [V] : ligne de Collabora absente → « manque :
  limites gratuites Collabora » ; « restreignent le choix » sans « cas (ii) » → « cas (ii) non nommé (limites) :
  Collabora » ; effet illisible → « limites illisibles : ONLYOFFICE » ; « ne restreignent pas le choix » sans « cas (ii) »
  → rien.
- Repris : §0, §3.2 (règle d'ordre de T13s, l. 4355-4358), §3.3 (rangée T13s), T13s « Dépend de », §5 (risque des
  limites).

**Mineur 7 — voie des correctifs (α)/(β).** **Juste. Corrigé.** (α), nouvel installateur de Project OS, est la voie par
défaut, conforme à H-05 et R-05 (`DECISIONS.md:65`) ; retenir (β) change la politique de mises à jour confirmée par le
propriétaire et revient donc au propriétaire : **cas (v)** du §4.4, avec une question préparée courte, non posée
(l. 4892-4902). Écrit dans T12b section 5 (l. 3789-3792), au §4.3 point 21 (l. 4769-4774), dans les règles du §3.2
(l. 4359-4360), dans T13s « Dépend de », au §3.3 et au §5.

**Notes des constructeurs (notes du 2026-10-20, l. 105-137) : où elles sont reportées.**
- T3a, bilan à deux formes et nommage du compte (notes l. 111) : T3a (b), l. 3253-3262 ; rangée Beta et compte
  désactivé de l'essai (3) (l. 112) : l. 3292-3296 ; essais (11) et (12) (l. 113) : l. 3315-3318 ; `filesDenied`
  verdict de passe (l. 114) : l. 3263-3264 ; essai (8) sur la règle « lieu rempli » (l. 115) : l. 3308-3311.
- T2c, copie de travail remplacée par un lien et comportement sous Windows (notes l. 127) : l. 3142-3147 ; limite
  Windows d'un lien vers un `.one` de plus de 16 Mio (l. 128) : l. 3148-3151.
- `docs/formats/LECTEUR_ONE.md` l. 11 (notes l. 129) : pas un texte de fiche ; demande à la coordination, §3.5 point 1
  (l. 4541).
- Défauts mineurs des dernières relectures (notes l. 119-121 et 133-136) : tranche **T3a-f** (l. 3330-3397) pour le bilan
  sur un poste à plusieurs comptes (option retenue et justifiée, essai (13) rouge à la tête), le titre de l'essai (12),
  l'essai de course par lien et le décompte des essais ignorés sous Windows ; entrée `sd-T2c` du registre : §3.5 point 2
  et §4.3 point 23 ; `setArchived` : §3.5 point 3 et §4.3 point 24 ; phrase du guide 08 : §3.5 point 5 et §4.3 point 26.

**Suites.**
- En-tête v17 (l. 1-16), §0 (« Ce que la v17 change », l. 233), §1.5 (T3a, T2c, `ap-T0`, `uc08-*` intégrées ; `ap-T17`
  en file), §3.2, §3.3 et §3.4 mis à jour ; §3.5 « Livraisons à intégrer » ouverte (l. 4531), tableau vide, sept demandes
  à la coordination.
- Estimation [H] : **139 à 203** cycles (§6 ; v16 : 141 à 206 ; T2c et T3a intégrées, T3a-f ajoutée ; somme refaite par
  script).
- Tranches prêtes, dans l'ordre : **T12b** ; **T3a-f** (fichiers de la zone SD, hors de la table d'ordre de passage,
  aucune décision ouverte, essais capables d'échouer ; en série avec T1c sur `sync/service.ts`) ; **T1c**, après
  l'intégration d'`ap-T17`.
- Questions au propriétaire posées maintenant : **aucune**. Trois questions préparées (cas (ii), (iv), (v)), non posées.

**Limites de cette révision** : clone superficiel et arbres des autres sessions non observables d'ici ; l'existence
publiée et la taille de l'installateur « Prerequisites » d'ONLYOFFICE restent [N] (site de l'éditeur injoignable) ;
T3a-f est conçue, non construite (le motif exact du refus de la garde de course au relevé est [H] — v17.1 : le relevé
ne refuse pas, il passe la copie sans version, voir les finitions, mineur 2 —, relu en tête de
tranche) ; Q-DES-DOC (b), décidée le 20 octobre, est relevée au §4.3 point 16 sans être appliquée à T5 ni au §2.10 ;
aucune sonde de code n'a été exécutée ; seuls les témoins de la vérification de T12b l'ont été.

### Finitions après la relecture de la v17

Relecture reçue : relecture d'architecte de la v17 (`f88713a`, 2026-10-20), **approuvée**, aucun défaut bloquant ni
majeur, sept mineurs ; texte reçu à l'annexe qui suit. La v17.1 est écrite par la session de domaine SD, dans son arbre
isolé, à la tête `f88713a` [V, `git log -1`]. Elle ne touche que cette fiche. Les numéros de ligne ci-dessous sont ceux
de la v17.1 ; ceux du texte reçu sont ceux de la v17.

**Mineur 1 — liste des commits depuis `52339cf8`.** **Juste. Corrigé.** [V] `git merge-base --is-ancestor 52339cf8
28479a5` : vrai ; `git log --oneline 52339cf8..28479a5` : 17 commits. La liste est refaite dans le paragraphe « Lecture de
la v17 » (l. 35-45) et au début de cette section 17 ; la liste des huit commits manquants y est nommée (`5980292`,
`01edd39`, `bedbb95`, `2634683`, `9a9967a`, `901837b`, `84004ab`, `5500afb`). Effets relevés sans rien décider :
- **Q-RO-SH (a)** (`DECISIONS.md:183`) et **UC08-PERIMETRE** (`DECISIONS.md:185`) : §1.3 nonies (l. 870-882), §0
  (l. 253-256) et §4.3 point 27 (l. 4950 et suivantes) ;
- **T3a** : sans effet [V au code] : le partage est `recordingShares.publish`, écriture qui vise le projet
  (`catalog.ts:446`) ; `accountWritesInProject` (`access/service.ts:699-708`) accepte déjà le dépôt d'un compte actif
  qui tient une permission d'écriture atteignant le projet, sans lire la lecture seule d'un compte partiel (règle de
  `uc08-RO-1` sans appelant dans `src/`) ; décision « selon ses rôles », donc hors de la règle écrite du §2.10 ; point à
  surveiller si `uc08-RO-2` fait appliquer la lecture seule au dépôt [O] ;
- **T5** : effet à lire à son moment A [H] (lecture du contenu partagé par un lecteur partiel ; sort des copies
  supprimées : fiche `uc08-visibilite` et module des enregistrements) ;
- `bedbb95` (une session par domaine) : déjà appliqué (fiche tenue par la session SD).

**Mineur 2 — résultat attendu de (c2) de T3a-f.** **Juste. Corrigé et vérifié.** T3a-f (c), l. 3410-3428 : (c2) attend
désormais **aucun refus** : `syncExternal({ documentId })` (mode `explicit`) rend `[]`, sans version, sans temporaire,
cible jamais relevée ; la copie illisible (ELOOP) est passée par `if (mode !== 'refuse') return null;`
(`documents/service.ts:2022`) ; seul le mode `refuse` (`:1690`, `:1959`) lève `INTERNAL`. Vérifié [V] : arbre jetable
(`git worktree add --detach` sous `…/scratchpad/sd/jetable-v17-1`, à `f88713a`), `essais-t3af.patch` du relecteur
appliqué, `npm ci --ignore-scripts`, `npx vitest run tests/integration/documents-one-gros.test.ts` : 25 essais verts ;
avec `-t 'T3a-f'` : « (c1) refus : NOT_FOUND « Fichier introuvable ou illisible. » », « (c2) refus : aucun ; rendu : [] »,
version 1 seule ; mutation M4 (`noFollow` retiré de `:2017`) : (c2) rend `[{… "version":2}]` et rougit (« expected 2 to
be 1 »). Arbre supprimé (`git worktree remove --force`, `git worktree prune`) ; `git status --short` vide. Les essais
capables d'échouer (l. 3447-3450) disent ce que chaque mutation produit.

**Mineurs 3 et 4 — bloc de vérifications de T12b.** **Justes. Corrigés et essayés.** Le bloc (l. 3922-3993) part de
`bloc-propose.sh` du relecteur, avec ces différences :
- **(0) CRLF** : la note ou la rangée en CRLF n'est plus contrôlée telle quelle ; le bloc écrit une ligne « information :
  … » (pas un défaut) et fait tous les contrôles sur une copie en LF. Le bloc proposé rendait encore « manque : ## Sources »
  et un faux « ordre » ;
- **(3)** : `## ([0-9]|10)\. ` seulement ; `## Sources` une seule fois ; titres soulignés (`===`, `---` sous une ligne de
  texte) ou indentés de un à trois espaces ;
- **(6)** et **(6c)** : ligne qui **commence** par « Point courant — <serveur> : » ou « Limites gratuites — <serveur> : »
  (index 1), **une seule** par serveur, verdict ou effet **ancré juste après ce début** (`sed -n -E "s/^… : (…) — .*/\1/p"`),
  négation de « cas (ii) » rendue (« pas de », « sans », « aucun », « hors du », « n’ouvre pas le ») quand le verdict
  n'est pas `oui` ou l'effet n'est pas `ne restreignent pas le choix` ; un effet `ne restreignent pas le choix` sur une
  ligne qui cite « home use », « not recommended », « recommand… », « up to N », « jusqu’à N » ou un nombre de documents,
  connexions ou utilisateurs est rendu « limites contredites par la ligne elle-même (6 ter) » ;
- **règle de relecture (6 ter)** ajoutée (l. 4005-4009) : un effet `ne restreignent pas le choix` alors que la ligne, ou
  la section 6 pour ce serveur, cite une limite ou une qualification restrictive est un défaut ; (6c) ne voit que la
  ligne (une ligne « … : ne restreignent pas le choix — aucune » passe le bloc et relève de (6 ter)).
Résultats [V] (l. 4041-4078 ; sorties dans `…/scratchpad/sd/v17-1/resultats.txt`) : note conforme → rien ; `## 11.`
(`v05`, `v05b`), `## Sources` en double (`v06`), titres soulignés (`v07`, `v07b`, `w06`) et indentés (`v08`, `v08b`),
CRLF (`v16`, rangée en CRLF : la seule ligne « information »), « ne restreignent pas » avec home use, 10 documents, 20
connexions (`v10`), « pas de cas (ii) » (`v09`, `v17`), deux lignes contradictoires (`v11`, `w02`), ligne citée dans une
phrase (`v15`, `w07`) : **tous rendus** ; le bloc de la v17 ne rend rien sur huit des neuf témoins nouveaux.

**Complément de la coordination (mineur 9 de la relecture de T12b).** **Traité dans le même bloc.** (1a bis) rend toute
marque `[V ]`, `[v, …]`, `[ V]` ou `[V , …]` ; (1b) lit tous les `src-N` d'un `[V, src-1, src-N]` et rend un `src-N`
défini deux fois (`uniq -d`) ; (6) rend un verdict inventé dont la ligne porte « : non — » plus loin (motif ancré) et une
seconde ligne de verdict ; (5) rend une rangée 18 en double ou sans F2a, F2b, F1 ou F3. Essayé sur les témoins du
relecteur de T12b (`relecture-t12b/`) : `f2`, `f5b`, `f6`, `f7`, `f9`, `r11`, `r18`, muets avec le bloc de la v17, sont
rendus ; `f5` rend « verdict illisible » (et non plus seulement « cas (ii) non nommé ») ; dans `f8` et `f8b`, `src-99`
est désormais vu par (1b) ; `f3`, `f4`, `r10`, `f16`, `f17` restent à la relecture ((2), (6 bis), (5 bis), (4) ; une phrase
ajoutée à (4) pour les hôtes injoignables du §0). **Note T12b réelle de la session** (`fd52531`, non intégrée) et sa
rangée : le bloc corrigé ne rend **rien** ; il ne peut pas voir le défaut majeur que sa relecture y a trouvé (verdict
d'ONLYOFFICE non tenu par ses sources), qui relève de (6 bis). Faits de la même relecture repris au §1.3 nonies
(l. 883-895), relus à la source : prérequis de l'édition communautaire d'ONLYOFFICE depuis la 9.4 (Redis l'était dès
la 9.3.1) ; `requireIpFilterRule` absent à `3e71b09`, présent à `master` ; demande sur la note T12 au §3.5, point 9.

**Mineur 5 — T12b sans porteur clair, fichier hors zone.** **Juste. Corrigé.** T12b est construite par la session SD
(registre l. 88 à `157fb758` : « T12b puis T1c ») : en-tête de T12b (l. 3719-3721), §3.3 (l. 4584) et §3.4 (l. 4666)
le disent ; « COORD » est retiré. `POINTS_A_VALIDER_LICENCE.md` n'est attribué à personne (`grep -n "docs/juridique"` du
registre à `157fb758` et à `28479a52` : rien) [V] : §3.5 point 8 (l. 4719-4725) demande le moment A de T12b et
l'attribution de ce fichier à la session SD pour la seule rangée n° 18, ou que la coordination l'écrive elle-même.

**Mineur 6 — trois incohérences internes.** **Justes. Corrigées.** (a) T2c, « Terminé quand » (l. 3237-3239) : la
condition `STATUS.md:96` est barrée, avec renvoi au §4.3 point 2 (`STATUS.md:73` porte l'intégration de T2c [V]) ;
(b) la liste « Sections changées » de la v17 (l. 47-51) nomme aussi §1.2, §3.1 (introduction), T1c, T2, T11 et T13s
[V, `git diff -U0 28479a5 f88713a`, blocs rattachés par script à leur section] ; (c) §4.3 point 22 (l. 4938-4939) :
« registre l. 567-568 à `28479a52` (l. 540-541 à `52339cf8`) » [V, `git show 28479a5:…/REGISTRE_RESPONSABILITES.md`,
`sed -n '567,568p'` : « Demandes O-4 (fiche `sync-documents`) et O-10 […] transmises »].

**Mineur 7 — deux phrases des questions préparées.** **Juste. Corrigé.** Cas (ii), exemple (l. 5049-5050) : « Pour sa
version gratuite, ONLYOFFICE recommande au plus 20 utilisateurs connectés en même temps (« up to 20 recommended ») » ;
la note T12 dit « (utilisateurs) » (`COEDITION_LICENCES.md:86`). Cas (v), exemple (l. 5086-5088) : avec (b),
l'administrateur installe lui-même la mise à jour de l'éditeur ; la version du serveur ne suit plus celle de Project
OS : c'est à lui de la suivre (surveiller les correctifs, installer chacun avec un compte administrateur du PC), et
Project OS ne peut plus garantir que cette version marche avec lui.

**Ce qui ne change pas.** Tranches prêtes, dans l'ordre : **T12b** (en relecture : sa note est refusée au premier tour,
un majeur à corriger par la session ; moment A de la rangée demandé), **T3a-f** (après son moment A ; (c2) corrigé),
**T1c** après l'intégration d'`ap-T17`. Estimation [H] : 139 à 203 cycles (§6, inchangée). Questions au propriétaire
posées maintenant : **aucune** ; trois questions préparées (cas (ii), (iv), (v)), non posées.

**Limites de ces finitions** : clone superficiel ; essais de code lancés sous Linux seulement ; le mode `automatic` de
(c2) est lu au code, pas essayé ; l'appartenance de `3e71b09` à l'étiquette `v10.0.0` est reprise du relecteur de T12b
[V du relecteur] (l'API de `github.com` n'est pas joignable d'ici) ; la règle (6 ter) reste une règle de relecture pour
ce que le bloc ne voit pas (section 6, ligne sans mot de limite).

## Annexe — relecture d'architecte de la v17 (2026-10-20), texte reçu

Texte reçu, recopié tel quel ; seuls ses titres de niveau 2 sont rendus au niveau 4. Ses numéros de ligne « fiche
l. N » sont ceux de la v17 ; réponses à la section 17, « Finitions après la relecture de la v17 ».

Verdict : approuvée

Relecture hostile de la fiche `sync-documents` v17 (`f88713a`, branche `claude/chantier-sd-documents`), le 2026-10-20.
Lecture seule sur le dépôt. Diff relu en entier : `git diff 28479a5 f88713a -- docs/conception/propositions-2026-10-17/sync-documents.md`
(un seul fichier, +752 / −187 ; `git show --stat f88713a`). Le commit `9b9a460` du rapport de l'auteur a le même contenu
(`git diff 9b9a460 f88713a` : vide). Copies et sorties : `/tmp/claude-0/-home-user-project-os-desktop/98775edd-a705-5db7-8dc4-96ebace828c8/scratchpad/sd/relecture-v17/`.
Les numéros de ligne « fiche l. N » sont ceux de la v17 (`fiche-v17.md` de ce dossier).

Aucun défaut bloquant ni majeur. Sept défauts mineurs.

#### Défauts

- **minor** : la liste des commits depuis la v16 est fausse, alors qu'elle est marquée [V]. Fiche l. 22-25 : « Depuis
  `52339cf8` (tête de la v16), neuf commits … [V, `git log --oneline 52339cf8..HEAD`] » ; section 17, l. 6608-6611, même
  liste. Preuve : `git merge-base --is-ancestor 52339cf8 28479a5` (vrai) puis `git log --oneline 52339cf8..28479a5` rend
  **17** commits. Il manque huit commits documentaires, dont `5980292` (« Décisions du 20 octobre : Q-RO-SH (a) et
  Q-DES-DOC (b) »), `01edd39` (UC08-PERIMETRE) et `bedbb95` (une session par domaine). Conséquence : la fiche relève
  Q-DES-DOC (b) (l. 231, l. 844, §4.3 point 16), mais ne dit rien de **Q-RO-SH (a)** (`DECISIONS.md:183`). Or cette
  décision vise le partage d'une transcription par un rédacteur à portée partielle, donc le dépôt d'un contenu partagé
  (`accountWritesInProject`, T3a) et sa lecture par des lecteurs partiels (T5). Aucune tranche prête n'est touchée, d'où
  la gravité mineure. Correction : écrire les 17 commits ; ajouter au §1.3 nonies une ligne sur Q-RO-SH (a) et
  UC08-PERIMETRE : effet sur T3a (le dépôt passe déjà si une permission d'écriture couvre un type ou un objet du projet,
  sur-approximation du §2.10) et sur T5 (lecture), ou « sans effet sur cette fiche », avec la raison.

- **minor** : T3a-f (c2) annonce un résultat faux. Fiche l. 3361-3363 : « deux cas … appel direct (`:1829`) et relevé
  d'une copie de travail `.one` (`:2017`) ; attendu : refus, aucune version, aucun temporaire ». J'ai écrit les deux gardes
  dans un arbre jetable (`git worktree add`, puis supprimé ; patch : `relecture-v17/essais-t3af.patch`). À la tête,
  (c1) rend bien `NOT_FOUND « Fichier introuvable ou illisible. »`. Mais (c2) (`documents().syncExternal({ documentId })`,
  mode `explicit`) **ne refuse rien** : l'appel rend `[]`, sans version. La copie illisible (ELOOP) est passée en silence
  (`documents/service.ts:2022` : `if (mode !== 'refuse') return null;`). Seul le mode `refuse` lève une erreur `INTERNAL`.
  La fiche marque seulement « le motif exact » en [H] (l. 3366), pas l'existence du refus. Un constructeur qui suit la
  fiche écrirait une assertion fausse, ou changerait le code pour la rendre vraie. Les mutations sont, elles, justes :
  sans `noFollow` à `:1829`, (c1) rougit (24 autres essais verts) ; sans `noFollow` à `:2017`, (c2) rougit (une version 2
  est créée depuis la cible de 18 Mio ; 24 autres verts). Correction : (c2) attendu « relevé sans version (`[]` en mode
  `explicit` ou `automatic`, `service.ts:2022` ; refus `INTERNAL` seulement en mode `refuse`), aucun temporaire, cible
  jamais relevée » [V].

- **minor** : le contrôle (3) avec (3b) laisse passer des titres que la règle interdit (« aucun autre titre de niveau
  2 »). Bloc extrait de la fiche par mon propre script (`relecture-v17/scripts/extraire-bloc.py`, fiche l. 3856-3893),
  exécuté sur 21 témoins écrits par moi (`relecture-v17/temoins/`, sorties dans `resultats-blocs.txt`). Le bloc ne rend
  **rien** pour : un `## 11. Annexe libre` placé avant `## Sources` (`v05b`) ; un second `## Sources` juste après le §0
  (`v06`) ; un titre souligné (`Annexe libre` puis `------`) après `## Sources` (`v07b`) ; un titre indenté
  ` ## 11. Annexe libre` (`v08b`). Cause : (3) admet `## [0-9]+\. ` (tout numéro) et (3b) n'impose qu'un ordre croissant.
  En plus, une note conforme en fins de ligne CRLF (dépôt pour Windows, `.gitattributes` ne fixe pas `docs/**/*.md`) fait
  rendre « manque : ## Sources » et « dernier titre « ## Sources », attendu « ## Sources » » : faux positif peu lisible.
  Correction proposée et essayée (`relecture-v17/bloc-propose.sh`, `scripts/bloc-propose.py`) : dans (3),
  `grep -v -E '^[0-9]+:## (([0-9]|10)\. |Sources$)'` ; `[ "$(grep -c '^## Sources$' "$N")" -le 1 ] || echo "« ## Sources » en double"` ;
  un contrôle des titres soulignés ou indentés (awk) ; un message explicite si le fichier a des CR. Le bloc corrigé rend
  chacun de ces cas et rien sur la note conforme (`resultats-bloc-propose.txt`).

- **minor** : (6c) ne peut pas échouer sur la fraude qui compte : sous-estimer l'effet des limites pour éviter le cas
  (ii). Témoins : `Limites gratuites — Collabora : ne restreignent pas le choix — « suitable for home use », 10 documents,
  20 connexions` (`v10`) → **rien** ; « … ; pas de cas (ii) » (`v09`) → rien ; deux lignes contradictoires pour Collabora
  (`v11`) → rien ; la ligne citée dans une phrase (« On n'écrit pas encore « Limites gratuites — … » ») (`v15`) → rien.
  Le même défaut de négation existe dans (6) depuis la v16 (« pas de cas (ii) » sur un verdict `non`, `v17` → rien).
  Aucune règle de relecture ne couvre les limites, alors que (6 bis) existe pour les verdicts (fiche l. 3900-3901).
  C'est exactement le risque du mineur 6 de la v16 : la coordination jugerait seule qu'une édition « home use » suffit.
  Correction : ajouter « (6c bis) un effet `ne restreignent pas le choix` alors que la ligne ou la section 6 cite une
  limite ou une qualification de l'éditeur est un défaut (relecture) » ; et, dans (6c), ligne ancrée en début
  (`index(...) == 1`), une seule ligne par serveur, refus d'une négation de « cas (ii) », et un repérage de mots de limite
  (`home use`, `not recommended`, nombres de documents, connexions ou utilisateurs) sur une ligne `ne restreignent pas le
  choix`. Essayé : le bloc corrigé rend `v09`, `v10`, `v11`, `v15`, `v17`.

- **minor** : T12b n'a ni porteur clair ni demande pour son fichier hors zone. Le registre à `157fb758` (l. 88) confie
  « T12b puis T1c » à la session SD, dont la zone ne compte que `docs/conception/COEDITION_*.md` parmi les documents. Or
  T12b ajoute une rangée à `docs/juridique/POINTS_A_VALIDER_LICENCE.md` (fiche l. 3850-3851), que le registre n'attribue
  à personne (`grep -n "docs/juridique" REGISTRE_RESPONSABILITES.md` : rien). La fiche garde « T12b (COORD, documentaire) »
  (l. 4438), et le §3.5 demande le moment A de T3a-f (point 6) mais pas celui de T12b. Correction : au §3.5, demander le
  moment A de T12b, avec l'attribution de ce fichier à la session SD pour cette rangée (ou dire que la coordination
  l'écrit) ; aligner « COORD » au §3.3.

- **minor** : cohérence interne. (a) T2c, « Terminé quand » (l. 3187) exige encore « `STATUS.md:96` mis à jour par COORD »,
  alors que le §4.3 point 2 (l. 4661-4663) déclare ce point « clos en v17 » (`STATUS.md:96` ne parle pas du `.one` trop
  gros). (b) La liste « Sections changées » (l. 27-29) omet le §1.2 (note v17, l. 372-375), T1c (l. 2830-2833), T2, T11
  et T13s ; le diff le montre (`git diff 28479a5 f88713a`, blocs `@@ -339`, `@@ -2686`, `@@ -3046`,
  `@@ -3378`, `@@ -3757`). (c) §4.3 point 22 (l. 4775) cite encore « registre l. 540-541 » pour le moment A d'`ap-T0` ;
  à `28479a52` ces lignes sont « État au 2026-10-20 ». Correction : barrer la condition `STATUS.md:96` de T2c (renvoi au
  §4.3 point 2) ; compléter la liste ; remplacer « l. 540-541 » par la référence juste ou par « (registre antérieur à
  `28479a52`) ».

- **minor** : deux phrases des questions préparées ne sont pas assez simples. (a) Exemple du cas (ii), l. 4862 :
  « ONLYOFFICE annonce « jusqu'à 20 recommandés » » : 20 quoi ? La note T12 dit « utilisateurs »
  (`COEDITION_LICENCES.md:86`). (b) Cas (v), l. 4898 : « le serveur n'est plus celui que Project OS a livré » ne dit pas
  au propriétaire ce que cela change pour lui. Correction : « jusqu'à 20 utilisateurs recommandés » ; pour (b), une phrase
  concrète, par exemple « Project OS ne peut plus garantir que cette version marche avec lui, et chaque mise à jour
  demande un compte administrateur du PC ».

#### Vérifications faites

1. **Notes des constructeurs** (`2026-10-20-notes-constructeurs.md` l. 105-137, relues par `sed -n`) : chaque note est
   reportée, fidèle et à sa place. T3a : l. 111 → fiche l. 3253-3262 (traduction exacte, deux formes, nommage) ; l. 112 →
   l. 3292-3296 (rangée Beta, compte désactivé, témoin actif) ; l. 113 → l. 3315-3318 ; l. 114 → l. 3263-3264 ; l. 115 →
   l. 3308-3311. T2c : l. 127 → l. 3142-3147 ; l. 128 → l. 3148-3151. Renvoyées à la coordination à juste titre : l. 129
   (`LECTEUR_ONE.md:11`, texte recopié mot pour mot, §3.5 point 1) ; l. 134 (registre `sd-T2c`, §3.5 point 2 ; fait juste :
   le registre l. 513-516 nomme déjà les trois fichiers) ; l. 135 (`setArchived`, §3.5 point 3, §4.3 point 24) ; l. 136 (b)
   (guide 08 hors zone, `docs/guide/**` en file UC08, registre l. 559). Défauts l. 119, 121, 133, 136 (a) → T3a-f.
2. **Sept mineurs de la v16** : tous traités dans le texte, pas seulement répondus. 1 : rangée `catalog.ts` (l. 4265)
   alignée sur le registre l. 552 ; `cf-*` intégrées (l. 4287) ; en-tête du tableau (l. 4253). 2 : §1.4 l. 927-961, avec
   observable [V] et non observable [N]. 3 : faits ONLYOFFICE vérifiés par moi à la source : `Makefile` l. 51, 205, 339,
   540, 543-544, `exe/prerequisites.iss` l. 49, 94-104, 181-210, `exe/products.iss` (`ExtractTemporaryFile` l. 91 à 331),
   `exe/common.iss` l. 1488, 1497-1518 (révision `ff85db835a62…`, `curl` de `raw.githubusercontent.com`) ; actifs de
   v10.0.0 (WebFetch : cinq paquets, aucun « Prerequisites ») ; taille `Content-Length: 916210008` (`curl -I -L`) ; 32
   morceaux de 28 Mio (calcul). 4 : (3b) ajouté et essayé. 5 : §4.4 l. 4839-4844 et variante l. 4850-4852. 6 : ligne
   « Limites gratuites », (6c), exemple, option (e). 7 : (α) par défaut, cas (v).
3. **T3a-f** : option 1 juste face au code. `sync/service.ts:3039` ne lit que les écritures du titulaire ; `managed.deposit`
   dépose aussi les contenus des lignes d'autres comptes sous le jeton du titulaire (`:2687-2691`), d'où le cas. Essai (13)
   écrit et lancé dans l'arbre jetable (`npm ci --ignore-scripts`, `npx vitest run`) : **rouge à la tête**, pour la raison
   annoncée (requêtes `HEAD Lou 404, PUT Lou 403` ; bilan « … aucune écriture en attente ne les porte …, 1 en attente
   (autre compte ou ancien nœud) » ; écriture de Max `pending`). Correction de l'option 1 écrite à l'essai (recherche sur
   toutes les écritures du nœud pour la fin de ligne ; `deniedHeld` et le nom gardés au titulaire) : les 14 essais du
   fichier passent, dont (11) et (13). (c1), (c2) : vertes à la tête, rouges sous M3 et M4 (voir le défaut 2). (d) : 5
   `it.skipIf` après (c), 3 à la tête. Fichiers : aucun dans la table d'ordre de passage (registre l. 552-559) ; tous dans
   la zone SD (registre l. 88 à `157fb758`). La tranche est prête après son moment A, sous réserve de la correction de (c2).
   Arbre jetable supprimé (`git worktree remove --force`, `git worktree prune`) ; dépôt propre (`git status --short` vide).
4. **Bloc de T12b** : extrait par script, exécuté sur 21 témoins. Conforme → rien. Rendus comme annoncé : §0 en dernier,
   §4 avant §3, Sources pas en dernier, numéro en double, limites absentes, hors section 10, illisibles, `non établi` sans
   cas (ii). Le bloc de la v16 ne rend rien sur ces variantes (capacité d'échouer confirmée). Fraudes non rendues : défauts
   3 et 4. Note T12 : (1a) rend les mêmes 9 lignes (l. 87, 92, 95, 99, 116, 150, 151, 152, 157), comme écrit.
5. **`fichier:ligne`** : plus de 60 citations relues par `sed -n` (40 du dépôt, 15 des sources ONLYOFFICE, et les numéros
   internes de la section 17) : `sync/service.ts:2664-2667, 3036-3064, 3039, 3050, 3060-3063` ; `sync/contents.ts:103,
   655-658` ; `sync-depot-ecrivain-limite.test.ts:156-454, 190-247, 454, 473` ; `documents/service.ts:364, 1829, 2017,
   2256-2261, 2266` ; `documents-one-gros.test.ts:19, 76, 435, 449, 464` ; `08-documents-modeles.md:82-83` ;
   `LECTEUR_ONE.md:11` ; `CONTRACTS.md:426, 428` ; `STATUS.md:73, 89, 96` ; `DECISIONS.md:65, 184` ;
   `split-installer.mjs:1-2, 10` ; `POINTS_A_VALIDER_LICENCE.md` l. 52, 59, 60 ; `catalog.ts:64` ; registre l. 88 (deux
   états), 497, 513-521, 539-541, 543-559, 698 ; `assistants-projet-admin.md` l. 1017 et, à `58d17949`, l. 1504, 1679. Tous
   justes. Seules fautes : la liste des commits (défaut 1) et le registre l. 540-541 du §4.3 point 22 (défaut 6).
6. **Décisions** : aucune décision du propriétaire prise à sa place. Les [P] portent sur la méthode (non établi, voie par
   défaut (α) conforme à H-05 et R-05, option (a) de T3a-f). Trois questions préparées, non posées, avec exemple ;
   défaut 7 pour deux mots. Le diff ne touche que la fiche : ni `CONTRACTS.md`, ni `STATUS.md`, ni le registre, ni
   `DECISIONS.md`.
7. **§6** : somme refaite par script sur la colonne « Cycles » : v16 141–206 (exact), v17 **139–203** (exact) ; détail
   141 − 3 + 1 = 139 et 206 − 5 + 2 = 203.
8. **Cohérence** : en-tête, §0, §3.2, §3.3 et section 17 disent le même ordre (T12b ; T3a-f ⇄ T1c ; T1c après `ap-T17`).
   Tableaux au bon nombre de colonnes (script). Écarts : défaut 6.

#### Synthèse

La v17 fait ce que la consigne demandait. Les notes des constructeurs sont reportées mot pour mot et à leur place ; ce
qui n'est pas à la fiche part à la coordination (§3.5, §4.3 points 23-26). Les sept mineurs de la v16 sont traités dans le
texte. Les faits nouveaux sur ONLYOFFICE tiennent à la source. L'estimation est juste.

T3a-f est bien choisie : l'option 1 garde le sens de la seconde forme du bilan. Son essai (13) est rouge à la tête pour la
bonne raison, et la correction tient en quelques lignes (essayée : 14 essais verts). Les gardes (c1) et (c2) attrapent les
mutations M3 et M4. Seul le résultat attendu de (c2) est faux : le relevé ne refuse pas, il passe la copie sans version.

Les contrôles (3b) et (6c) échouent sur les cas annoncés. Ils laissent passer un `## 11.`, un `## Sources` en double et,
surtout, un effet `ne restreignent pas le choix` contredit par les limites citées. Une correction essayée est jointe.

La liste des commits marquée [V] est fausse (17, pas 9) et cache Q-RO-SH (a), à relever. Aucun de ces défauts ne bloque
T12b, T3a-f ni T1c. Ils sont à reprendre à la prochaine révision ; le défaut 2 est à corriger avant le lancement de T3a-f.

Limites de cette relecture : clone superficiel ; branches des sessions relues aux références rapatriées par l'auteur
(`ap` à `58d17949`, `uc08` à `8adfbe26`) ; `git ls-remote` montre depuis `25da0a15` et `e5a35efb`, non rapatriées (pour ne
pas toucher les références du dépôt) ; essais lancés sous Linux seulement.

## 18. Réponses et changements de la v18

Demande reçue : révision v18, par la coordination de la session SD (2026-10-20), en cinq points : décisions Q-SD-18 et
Q-SD-19 ; apports de T12b ; mineur 3 de la troisième relecture de T12b ; §3.5 ; en-tête, §0, §3.2, §3.3 et §6. Aucune
relecture d'architecte n'est à traiter (la v17.1 a été approuvée, section 17). Tête lue : `c76c0dd` [V, `git log -1`].
La v18 ne modifie que cette fiche.

**1 — Décisions Q-SD-18 et Q-SD-19.** **Fait.** §4.2 ter (nouvelle) : les deux rangées de `docs/DECISIONS.md:201-202`
citées mot pour mot (texte copié par script depuis le fichier, puis comparé : identique [V]) ; colonne « Effet » [P].
Effets écrits : §4.4 (titre et premier paragraphe : cas (ii) posé et répondu, plus de question en attente sur ce cas ;
préparation du cas (ii) gardée pour l'historique ; cas (iv) et (v) préparés, non posés) ; T13s (« Serveur par
serveur », écran à **condition affichée** : droits d'administrateur, WSL 2, virtualisation, action à faire une fois
expliquée, installation refusée tant qu'elle n'est pas faite ; essai (5) ; « Dépend de ») ; l'avis juridique (condition
humaine) et T13 restent des conditions de T13s. Reprises : en-tête, §0, §3 (introduction), §3.2, §3.3 (rangée T13s-O,
T13s-C), §3.4, §5 (trois rangées). Rien d'autre n'est décidé. Deux faits de T12b qui touchent la portée de la réponse
sont relevés au §4.3 point 28 [O], sans rien trancher : l'action « à faire une fois » face à l'élévation à chaque mise à
jour par l'installateur Windows d'ONLYOFFICE ; les limites gratuites (`restreignent le choix` pour les deux), dont la
réponse citée ne parle pas (la question y est élidée « […] »).

**2 — Apports de T12b.** **Fait.** §1.3 decies, partie « Apports de T12b » : dix points, (a) à (j), chacun renvoyé à ses
lignes de la note, sans la recopier : conditions nécessaires que l'écran nommera ; action une fois ou à chaque mise à
jour ; F2a hors ligne (prérequis de l'édition communautaire, installateur « Prerequisites » non publié ; la liste de la
spécification de T12b vaut pour les éditions payantes) ; contrôles de construction ; voie réseau sous WSL 2 ; mémoire ;
limites gratuites ; correctifs ; requêtes du serveur ONLYOFFICE ; ce qui reste à vérifier.

**3 — Mineur 3 de la troisième relecture de T12b.** **Fait et vérifié.** Bloc de vérifications de T12b (§3.1) :
contrôles **(4 partiel)** et **(6d)** (texte de `relecture-t12b-2/scripts/ajouts-v18.sh`, mineur 5 de la deuxième
relecture) et **(6e)** (texte de `relecture-t12b-3/scripts/ajout-6e.sh`), ajoutés avant `rm -r "$T"` ; code identique
aux propositions (`diff` des lignes de code : seul l'ordre de (4 partiel) et de (6d) diffère). Règle (4) précisée ;
règle **(6 quater)** : `sous condition` exige que le fonctionnement, la condition remplie, soit établi par un essai ou par
une documentation de l'éditeur lue [V], sinon le verdict est `non établi` ; la fiche fait ce choix, que la troisième
relecture lui laissait ; le §0 de la note, plus strict (un essai seul), n'est pas un défaut. Définition de
`sous condition` complétée dans la spécification de la section 10. Vérification [V] : bloc extrait par script
(`…/sd/v18/scripts/extrait.sh`, 88 lignes) et exécuté à la racine du dépôt par `bash` et par `sh` : **sortie vide, code
0** sur la note livrée ; fraudes **h1** et **h4** (copies sous `…/sd/v18/fraudes/`) **rendues**, et de même rejouées sur
la note livrée ; le bloc de la v17.1 ne les rend pas ; détail au §3.1, « Essais de la v18 ».

**4 — §3.5.** **Fait.** Rangée de T12b inchangée ; paragraphe v18 : commit de livraison `bffbfa6`, fusion par `128724b4`
[V]. Rangée de **T3a-f** ajoutée : commits `3fc1dfe` et `c76c0dd` ; trois fichiers ; aucune ligne du journal des
contrats ; ligne pour `STATUS.md` reprise du rapport du constructeur ; commandes et résultats, chacun avec le commit
auquel il a été obtenu (essais ciblés 40/40 à `c76c0dd` ; typecheck et `lint:boundaries` aux deux commits ;
`lint:overlaps` et suite complète à `3fc1dfe`, 5370 verts et 10 rouges d'environnement connus, identiques sans la
modification ; relecture hostile approuvée, 2 mineurs corrigés). Demandes nouvelles : point 10 (inscrire T3a-f au
registre, avec T12b et `ap-T17`) ; point 11 (défaut préexistant de la boucle d'envoi, `sync/service.ts:2669-2670`
relu par `sed -n` : point ouvert, §4.3 point 29, ou tranche future courte **T1s**, S, 1 à 2 cycles [H], hors du total
du §6). La spécification de T3a-f (§3.1) porte sa livraison.

**5 — En-tête, §0, §3.2, §3.3, §6.** **Fait.** Statut « à relire par l'architecte » ; tranche prête : T1c après
`ap-T17` (et, sur `sync/service.ts`, après T3a-f) ; T12b et T3a-f livrées ; Q-SD-18 et Q-SD-19 répondues. §3.2 : l'ordre
« ⇄ » entre T3a-f et T1c est clos ; §3.3 : T1c seule prête, rangées de T12b et T3a-f gardées et marquées « livrée ». §6 :
T12b et T3a-f à 0 ; total refait par script sur la colonne « Cycles » : **135 à 197** (v17 : 139 à 203).

**Écart avec la consigne, signalé** [V] : la consigne dit « T12b et T3a-f livrées sur la branche, en attente
d'intégration ». La branche d'intégration, relue après `git fetch` (`128724b4`, 2026-10-20, 14 h 18 UTC), fusionne déjà
`8f8052c`, donc la note et la rangée de T12b, et `ap-T17` (`80250b0`) ; T3a-f n'y est pas. La fiche écrit donc T12b
« livrée, fusionnée par `128724b4` (registre et `STATUS.md` pas encore écrits) » et T3a-f « en attente d'intégration » ;
la condition « T1c après `ap-T17` » est remplie sur la branche d'intégration, la ligne 552 du registre restant à mettre
à jour (§3.5, point 10).

**Vérifications faites** [V] :
- chaque `fichier:ligne` nouveau de la v18 relu par `sed -n` à la tête `c76c0dd` (sorties dans
  `/tmp/claude-0/-home-user-project-os-desktop/98775edd-a705-5db7-8dc4-96ebace828c8/scratchpad/sd/v18/refs.txt`) :
  `docs/DECISIONS.md:197`, `:201`, `:202` ; `src/backend/modules/sync/service.ts:2669`, `:2670`, `:2691`, `:2709`,
  `:3029`, `:3036-3073`, `:3039`, `:3056`, `:3094` ; `src/backend/modules/documents/service.ts:1829`, `:2017` ;
  `tests/integration/sync-depot-ecrivain-limite.test.ts:463`, `:502`, `:530` ; `tests/integration/documents-one-gros.test.ts:20-21`,
  `:452`, `:466`, `:481`, `:562`, `:579` ; les lignes de `docs/conception/COEDITION_SERVEUR_FOURNI.md` citées au §1.3
  decies, au §3.1 (règle (6 quater)) et au §4.3 point 28 ; registre l. 88 et l. 552 (tête SD et `128724b4`) ;
- bloc de T12b : point 3 ; somme du §6 : 28 lignes chiffrées, 7 lignes à 0, total 135 à 197 ;
- seul fichier modifié : cette fiche (`git status --short`).

**Ce qui ne change pas.** Contenu de T1c, de T13 et de T13m ; cas (i), (iii), (iv) et (v) ; points ouverts 1 à 27 ;
sections historiques (7 à 17) et annexes.

**Limites de cette révision** : P-8 non refaite (seule la branche d'intégration est relue) ; clone superficiel ; les
résultats de T3a-f sont ceux du constructeur et de sa relecture [V de leurs sorties], non rejoués par la v18 ; Q-SD-19
n'est appliquée qu'à la conception de T13s (aucune tranche de coédition n'est prête) ; le point 28 du §4.3 reste à la
coordination.

## Annexe — note de reprise du 2026-10-20 (`pause-2026-10-20/REPRISE.md`), texte complet ; son §4 porte les constats de la relecture de la v18

Texte de la note à `598cd81` (inchangé à `18ea335` [V, `git diff --stat 598cd81 18ea335 -- <dossier>` : vide]), recopié
mot pour mot en citation ; la note est retirée du dépôt par la v18.1 (section 18 bis). Le texte entier de la relecture
de la v18 (« Verdict : refusée », 267 lignes) était dans le dossier de la session
(`/tmp/claude-0/-home-user-project-os-desktop/98775edd-a705-5db7-8dc4-96ebace828c8/scratchpad/sd/relecture-v18.md`), non
conservé dans le dépôt ; ses défauts sont résumés au §4 de la note et traités à la section 18 bis.

> # Reprise après la pause du 2026-10-20 — session SD (synchronisation des documents)
>
> Écrit le 2026-10-20 vers 16 h 40 Z, à la demande de pause générale du propriétaire relayée par la coordination.
> Branche : `claude/chantier-sd-documents`. Fiche : `docs/conception/propositions-2026-10-17/sync-documents.md` (**v18**,
> commit `3dd4b40`, **refusée** par sa relecture ; la v18.1 n'a pas été écrite, d'où cette note séparée).
> Session : `session_01PvLLxH7yqfDNb7mFXGptJ2`.
>
> ## 1. État des tranches
>
> | Tranche | État | Derniers commits | Remarque |
> |---|---|---|---|
> | `sd-T12b` (évaluation du serveur fourni) | **faite, intégrée** par la coordination (`128724b4`) | `5d79c39`, `b3a33b6`, `4ca7f52`, `bffbfa6` | approuvée à la 3ᵉ relecture hostile ; verdicts ONLYOFFICE et Collabora `non établi`. Sans objet pour la construction depuis Q-SD-22 (aucun serveur fourni) ; reste comme information |
> | `sd-T3a-f` (bilan des dépôts refusés, gardes de course par lien) | **faite, livrée** sur la branche, **non intégrée** (registre : « prévu », `UC42.depot-bilan-finitions`) | `3fc1dfe`, `c76c0dd` | relecture hostile **approuvée**, 2 mineurs corrigés (essai (14), borne `LIMIT 2000` citée). Essais ciblés 40/40, typecheck, lint:boundaries, lint:overlaps sans chevauchement ; suite complète 5370 verts, 10 rouges d'environnement connus identiques sans la modification. Titres de commit sans l'identifiant de tranche (règle O-20 venue après) : non réécrits |
> | `sd-T1c` (dossier de récupération, D-SD-9 A) | **à moitié**, **non livrée**, non relue | `5c63a0f` (contrat, quatre méthodes `always`), `b7298bd` (**PAUSE**, état du worktree), `2bed432` (**PAUSE**, fusion sur la branche) | construction interrompue par un redémarrage de la session, puis par la pause. Fichiers : `sync/{recovery,recovery-fields}.ts` (nouveaux), `sync/{index,realign,service}.ts`, `renderer/features/sync/{RecoveryFolder.tsx,SyncPage.tsx}`, `tests/integration/sync-dossier-recuperation.test.ts` (nouveau), deux essais de réalignement modifiés. **Aucun rapport de l'agent** ; état des essais **inconnu** ; essai temporaire et scripts de l'agent rangés dans `pause-2026-10-20/sd-T1c/scratch/` |
> | Fiche v18.1 | **non commencée** sur le dépôt (aucune modification trouvée) | v18 = `3dd4b40` | voir §3 et §4 |
>
> ## 2. Ordre à la reprise
>
> 1. Fusionner `origin/claude/cool-curie-c6snmd` (au moins `c08a1ac9` et `e6403753`, plus ce qui aura suivi).
> 2. **Fiche v18.1** (Opus 5.5 xhigh) : corriger le majeur et les 6 mineurs de la relecture v18 (§4), et porter Q-SD-20 à Q-SD-23
>    (§5) : T13s retirée, Q-SD-18 à Q-SD-21 sans objet, T13 réécrite (écran qui présente les solutions, connecteur prêt par
>    solution, champs exacts avec aide « où trouver cette donnée », essai qui échoue si un champ n'a pas d'aide, procédure
>    au guide demandée à la coordination), §6 sans T13s (somme par script), §3.5 : demandes à la coordination (STATUS UC-26,
>    registre UC26, `DEPENDENCIES.md` « Éditeur Office intégré (UC-26) », annotation de la rangée n° 18). Puis relecture hostile.
> 3. **sd-T1c** : reprendre depuis `2bed432` (construction, Opus 5.5 high) : inventaire de ce qui est fait contre la
>    spécification, essais capables d'échouer (mutations), essais de réalignement de `cf-E1b` rejoués, suite complète ;
>    retirer `pause-2026-10-20/sd-T1c/scratch/` une fois inutile ; titres de commit avec `sd-T1c`. Relecture hostile.
>    **Livraison seulement quand `sd-T3a-f` est marquée « intégré »** au registre (une tranche à la fois sur `sync/service.ts`).
> 4. Suite de la fiche dans l'ordre (T1d, T0, T0k…).
>
> ## 3. Agents arrêtés et ce qu'ils avaient produit
>
> - **Construction de `sd-T1c`** (Opus high, worktree `.claude/worktrees/agent-a092d7d33c7148b3b`) : interrompu par le
>   redémarrage du processus de la session ; produit : `5c63a0f` et les changements sauvegardés en `b7298bd`. Pas de rapport.
> - **Finitions v18.1 de la fiche** (Opus xhigh, dans l'arbre principal) : interrompu de même ; **rien produit** sur le dépôt.
>   Deux compléments lui avaient été envoyés (Q-SD-22, Q-SD-23) : repris au §2 point 2.
> - Aucun autre agent en cours. Les worktrees `agent-a10ccf4f…`, `agent-a351d3ee…`, `agent-a3ff70ae…`, `agent-ae39ff95…` n'ont
>   aucun changement non commité et leur contenu est sur la branche (commits recopiés). Les rapports des agents étaient dans
>   le dossier scratchpad de la session (non conservé) ; l'essentiel est repris ici et dans la fiche.
>
> ## 4. Relectures hostiles et leurs constats
>
> - **Fiche v18** (`3dd4b40`) : **refusée**, 1 majeur, 6 mineurs, à traiter en v18.1 :
>   - majeur : le cas (ii) était compté comme entièrement répondu alors que Q-SD-18/19 ne couvraient pas les limites
>     gratuites ni l'administrateur à chaque mise à jour d'ONLYOFFICE — **réglé depuis** par Q-SD-20 et Q-SD-21, puis rendu
>     sans objet par Q-SD-22 ;
>   - mineur 1 : état de coordination périmé (`ap-T17` intégrée `bdf95890` ; file de `catalog.ts` sans `uc08-ACC-1b` ;
>     renvois « registre l. 552 » et « l. 543-559 » à recaler sur la table « ordre de passage » qui commence l. 557,
>     `catalog.ts` l. 571 ; lignes de `DECISIONS.md` décalées ; T12b intégrée et inscrite ; demandes 1 à 10 du §3.5 faites ou
>     répondues ; T3a-f sur sa ligne `UC42.depot-bilan-finitions` ; réserve de `lint:overlaps` (lignes UC26/UC42 non lues) ;
>     zone SD et `uc08-FIP-a/-b`) ;
>   - mineur 2 : une seule condition de départ pour T1c, alignée sur O-20 ; identifiant de tranche dans les titres ;
>   - mineur 3 : UC08-SIMPLIFIER et UC08-RO-IMPORT non relevées ; effet sur T5 à écrire ;
>   - mineur 4 : six fraudes passent les contrôles (6d)/(6e) du bloc de T12b (marque [H] seule, « pas établi », hôte refusé
>     en majuscules ou avec `:443`, `src-12:` sans espace, point (vi) vidé) et une copie conforme est rendue à tort — à décrire
>     ou renforcer (moindre enjeu depuis Q-SD-22) ;
>   - mineur 5 : §1.3 decies (c) efface la portée et les marques [S]/[N] de la note T12b ;
>   - mineur 6 : essai (5) de T13s — sans objet depuis Q-SD-22.
> - **sd-T3a-f** : approuvée ; signalé hors tranche : la boucle d'envoi (`sync/service.ts:2669-2670`) n'envoie jamais
>   l'écriture du titulaire si 2000 écritures d'un autre compte la précèdent (point ouvert ou tranche future `T1s`, 1 à 2
>   cycles [H]) — à demander à la coordination.
> - **sd-T1c** : aucune relecture (non livrée).
>
> ## 5. Questions au propriétaire
>
> - **Aucune question en attente.** Réponses reçues le 2026-10-20 et écrites dans `docs/DECISIONS.md` : Q-SD-18, Q-SD-19,
>   Q-SD-20, Q-SD-21, puis **Q-SD-22** (connecteur seulement, aucun serveur fourni) et **Q-SD-23** (solutions présentées,
>   connecteur prêt par solution, données exactes à saisir avec une courte procédure qui dit où les trouver).
>   Leurs « lectures de la session » sont à confirmer par le propriétaire au besoin.
> - Condition humaine (pas une question) : l'avis juridique, réduit par Q-SD-22 à la question du lien entre le connecteur
>   et un serveur AGPL (note T12 §5), reste la condition de construction de T13.
>
> ## 6. Messages de la coordination reçus et pas encore appliqués
>
> - **`c08a1ac9`** (fusionné dans la branche en `56ceda6`) : appliqué pour la fusion ; **non encore porté dans la fiche** :
>   corrections demandées (« ap-T17 en file / non intégrée » l. 863, 1080, 4568 ; file avec `uc08-ACC-1b` l. 223, 854 ; renvois
>   « registre l. 552 » et « l. 543-559 » ; « Demande 2 sans réponse ») ; règle O-20 (identifiant de tranche dans les titres ;
>   tranche intégrée quand le registre la marque « intégré ») ; `sd-T1c` suivante sur `catalog.ts` et première sur
>   `recovery-fields.ts` ; `documents/{index,managed}.ts` et `sync-server/authority.ts` restent à SD (C-3) ; limite connue de
>   `lint:overlaps`.
> - **`e6403753`** (« reste du point 52 de CF (CH-105) et UC40/UC41 à AP ») : **non fusionné**, non lu en détail.

## 18 bis. Réponses à la relecture v18 et reprise du 2026-10-23

Demande reçue : consigne de la session SD du 2026-10-23 (reprise après la pause générale ; plan de reprise validé par le
propriétaire le même jour, `eb3b7ab`), en sept points : défauts de la relecture de la v18 ; Q-SD-20 à Q-SD-23 et
REV-EQ-1 ; décisions de la revue qui touchent SD ; tranche `sd-FUITE-PC` ; cession à UC08 du passage de
`documents/service.ts` ; ordre du §3.3, §6, en-tête ; vérifications. Têtes lues : `18ea335` (branche SD) et `976bcdce`
(branche d'intégration) [V]. La v18.1 ne modifie que cette fiche et retire la note `pause-2026-10-20/REPRISE.md`,
recopiée en entier à l'annexe qui précède ; aucun code (la construction de T1c se fait ailleurs, par un autre agent).

**Relecture de la v18** (refusée ; constats à l'annexe qui précède) :
- **Majeur** (cas (ii) compté comme entièrement répondu ; « la coordination dit si cet affichage suffit ») : **réglé,
  puis sans objet**. La session SD a relu le passage élidé (`DECISIONS.md:206`, texte complet de la question de
  Q-SD-18 : il ne parlait pas des limites gratuites) et posé les deux questions de suivi que la relecture proposait :
  **Q-SD-20** (administrateur à chaque mise à jour) et **Q-SD-21** (limites des versions gratuites), répondues par
  l'option recommandée ; puis **Q-SD-22** et **REV-EQ-1** ont retiré le serveur fourni. Écrit : §4.2 ter (rangées
  nouvelles), §4.3 point 28 (clos ; la phrase visée est retirée), §4.4 (titre, paragraphe v18.1 : cas (ii), (iv), (v)
  clos sans objet), en-tête et §0. La question de suivi n'est pas ajoutée au §4.4 comme question préparée : elle a été
  posée et répondue.
- **Mineur 1** (état de coordination périmé) : **fait**, selon le registre à `976bcdce` (le relecteur lisait `56ceda6` ;
  trois lignes de plus depuis : STU, SAV, PIL) : (a) `ap-T17` « intégrée `bdf95890` » : en-tête, §0, §1.5, §3.2, §3.3 ;
  (b) file de `catalog.ts` sans `uc08-ACC-1b` (l. 574) : §3.2, §3.3, §4.3 point 1 ; (c) `access/service.ts` (l. 576),
  `docs/guide/**` (l. 581), zone SD avec `uc08-FIP-a` et `uc08-FIP-b` (l. 582) : §3.2, §3.3 ; (d) renvois : « registre
  l. 552 », « l. 543-559 », « l. 554 / 556 / 559 » recalés dans les sections courantes (l. 574, 560-582, 576, 578, 581 à
  `976bcdce`) ; l'ancrage « à `28479a52` » est gardé ou ajouté dans les sections historiques (lectures des v17 à v18,
  §1.3 nonies et decies, §1.4, T3a-f) ; (e) `DECISIONS.md` : `:198` (section SD) et `:202` à `:208` (Q-SD-18 à Q-SD-23)
  dans les sections courantes ; la v18 citait les lignes de la branche SD d'avant la fusion de Q-CF-F, que le §1.3
  decies garde avec son ancrage (`c76c0dd`) ; (f) T12b « intégré `128724b4` » au registre et à `STATUS.md:73` : §0, §3.1,
  §3.5 ; la phrase « ni le registre … ne nomment T12b, T3a-f ou T17 » est corrigée au §3.3 (« ne les y marque pas
  intégrées ») ; (g) demandes 1 à 11 du §3.5 : statut écrit à chacune (faites : 1, 3 à 9 ; répondue : 2 ; en partie :
  10 ; sans réponse : 11) ; §4.3 points 17, 23 à 26 clos ou inscrits ; (h) T3a-f sur sa ligne
  `UC42.depot-bilan-finitions` : §3.4 ; (i) réserve de `lint:overlaps` (lignes UC26 et UC42 non lues) : §3.5
  (paragraphe v18.1) et §1.3 undecies.
- **Mineur 2** (deux conditions de départ pour T1c) : **fait** : une seule condition, celle d'O-20 — T1c est **livrée**
  quand sa relecture est approuvée **et** que `sd-T3a-f` est marquée « intégré » au registre avec son empreinte (en-tête
  et note v18.1 de T1c, §0, §3.2, §3.3) ; la construction est partie d'une tête qui contient T3a-f ; titres des commits
  avec `sd-T1c` (O-20).
- **Mineur 3** (UC08-SIMPLIFIER et UC08-RO-IMPORT non relevées) : **fait** : §1.3 undecies (décisions, remplaçants
  REV-DR-9, REV-DR-10, REV-DR-11 et REV-DR-12 (a), effets sur T5 et sur la règle du §2.10), §4.3 points 16 et 27
  (corrigé), T5 (note v18.1), §4.2 quater (annotations recopiées).
- **Mineur 4** (évasions du bloc de T12b) : **fait (décrit)** : limites de (4 partiel), (6d) et (6e) écrites à côté des
  règles (4) et (6 quater) (T12b), avec les témoins du relecteur (`e1` à `e6`, `p1`) ; bloc **inchangé**, parce que T12b
  est sans objet pour la construction depuis Q-SD-22 et que sa note intégrée ne change plus ; la correction peu coûteuse
  du relecteur est citée, non appliquée ; bloc rejoué : sortie vide.
- **Mineur 5** (§1.3 decies (c)) : **fait** : portée (« parmi les actifs de la v10.0.0 ») et marques ([V, src-9], [S],
  [N], [H]) reprises de la note (`COEDITION_SERVEUR_FOURNI.md:95-99`).
- **Mineur 6** (essai (5) de T13s) : **sans objet** (T13s retirée).

**Points de la consigne** :
- **Q-SD-20 à Q-SD-23 et REV-EQ-1** : **fait** : §4.2 ter (rangées mot pour mot, comparées par script) ; T13s retirée
  (§3.1, texte résumé) ; Q-SD-17 (serveur fourni) et Q-SD-18 à Q-SD-21 sans objet (§4.2 ter, §4.2 quater) ; **T13
  réécrite** (§3.1 : écran des solutions, connecteur prêt par solution, tableau des champs avec l'aide « où trouver
  cette donnée », faits [V] lus à `raw.githubusercontent.com` le 2026-10-23 ou [N] à vérifier par T13, procédure au
  guide par la demande 18, essai (14) qui échoue si un champ n'a pas d'aide) ; condition humaine restante : l'avis
  juridique sur le lien entre le connecteur et un serveur AGPL ; §4.4 : cas (ii), (iv) et (v) clos sans objet.
- **Revue du 2026-10-20** : **fait** : §4.2 quater (REV-DR-6 à REV-DR-12, REV-EQ-1 à REV-EQ-5, REV-DO-3, REV-IA-1 ;
  annotations des anciennes décisions) ; REV-EQ-2 et REV-EQ-3 : `sd-HEBERGE` ; REV-EQ-4 : `sd-JETON-PC` (remplace
  « un jeton par compte ») ; REV-EQ-5 (d) : `sd-CERT` ; REV-EQ-5 (e) : note v18.1 de T1c (ce que T1c couvre, ce que T0r
  couvre, ce qu'il faut ajouter dans `sd-ECRIT-COPIE`) ; REV-EQ-5 (b) : essai à deux vrais PC reporté, UC-42 non
  « vérifié » (§0, §4.3 point 33) ; REV-DR-6, REV-DR-7, REV-DR-8, REV-DR-9, REV-DR-10 : `sd-SRV-VERIF`,
  `sd-ECRIT-COPIE`, T5 ; REV-DR-12 (b) : `sd-PC-COLLEGUE` ; REV-DO-3 (d) : `sd-FUITE-PC` ; (e) à (g) : `sd-DOC-ECRAN` ;
  tranches **à chiffrer** nommées avec leurs décisions, sans estimation (§3.1) ; le serveur qui vérifie tout et l'écriture
  depuis une copie ne sont pas conçus en détail : ce sera le chiffrage (ordre 2 du §3.3).
- **`sd-FUITE-PC`** : **fait** (§3.1) : cause vérifiée au code [V, lignes à `976bcdce`], correction proposée [P], dix
  essais capables d'échouer et leurs mutations, fichiers, ordre de passage, estimation [H] : S, 2 à 3 cycles.
- **Cession à UC08** : **fait** : §3.5, demande 13 (selon `PROCEDURE.md` et la règle de la table ; ordre proposé
  `uc08-REGEN` → `sd-FUITE-PC` ; inversion possible si REGEN tarde) ; le registre n'est pas modifié.
- **Ordre et estimation** : §3.3 (T1c, chiffrage, `sd-FUITE-PC`, serveur qui vérifie tout) ; §3.2 aligné ; §6 refait
  par script : **128 à 185** ; en-tête « v18.1, à relire » ; cette section ; annexe de la note de reprise.

**Vérifications faites** [V] (scripts et sorties sous
`/tmp/claude-0/-home-user-project-os-desktop/98775edd-a705-5db7-8dc4-96ebace828c8/scratchpad/sd/v181/`, non conservés) :
- **`fichier:ligne`** nouveaux ou recalés relus par `sed -n` aux têtes indiquées (`refs.txt`) ;
- **bloc de T12b** extrait de cette fiche par script (88 lignes, identiques à la v18) et exécuté à la racine du dépôt
  par `bash` puis par `sh` : sortie vide, code 0 ;
- **citations** : colonne « Décision » du §4.2 ter identique à la troisième colonne de `DECISIONS.md:202-208` (sept
  rangées, script) ; §4.2 quater : colonnes « Réponse courte » et « Lecture de la coordination » identiques à
  `DECISIONS.md`, réponses du propriétaire identiques à `REVUE_2026-10-20.md`, annotations identiques (script) ;
- **somme du §6** : script sur la colonne « Cycles » : 27 lignes chiffrées, 9 lignes à 0, total 128 à 185 ;
- **fichiers touchés** : cette fiche ; la note `pause-2026-10-20/REPRISE.md`, retirée (`git status --short`).

**Reprise de la note `REPRISE.md`** (retirée ; texte complet à l'annexe) : §1 (état des tranches) → §1.3 undecies,
§3.1 (T1c, T3a-f), §3.5 ; §2 (ordre) → §3.3 (la v18.1 est faite ; T1c reprise ; « suite de la fiche » au §3.2) ; §3
(agents arrêtés) → §1.3 undecies et T1c ; §4 (relectures) → annexe et ce qui précède ; la remarque de la relecture de
T3a-f (boucle d'envoi) → §4.3 point 29, demande 11 ; §5 (questions) → §4.4 ; §6 (messages de la coordination) → §1.3
undecies (`c08a1ac9` appliqué ici ; `e6403753` lu, sans effet sur SD). Le dossier `pause-2026-10-20/sd-T1c/scratch/`
reste : il appartient à la construction de T1c, qui le retire une fois inutile.

**Ce qui ne change pas** : contenu de T1c (hors en-tête et note v18.1), de T1d à T11, de T3, T4, T4p, T7 à T10 ; sections
historiques 7 à 18 et annexes (sauf l'ancrage de lignes) ; points ouverts 2, 3, 5 à 13 (hors ajouts v18.1).

**Limites de cette révision** : la cause de la fuite du PC partagé est vérifiée par lecture du code et par la sonde de
la coordination, sans sonde propre de la session ; les aides [N] de T13 restent à vérifier par T13 (pages des éditeurs
injoignables d'ici) ; P-8 refaite sur les branches poussées et les arbres de ce conteneur, clone superficiel ; les essais
de T1c ne sont ni lus ni rejoués (construction en cours, autre agent) ; les tranches à chiffrer n'ont aucune
estimation ; la règle « origine inconnue » de `sd-FUITE-PC` est une proposition (§4.3 point 30) ; les lectures de
Q-SD-22 et Q-SD-23 par la session restent « à confirmer par le propriétaire au besoin » (confirmées dans leur principe
par REV-EQ-1).
