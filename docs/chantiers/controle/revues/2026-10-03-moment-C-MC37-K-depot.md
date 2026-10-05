# Vérification ciblée : chantier K, tranche C du code générique K-14 côté poste (dépôt, réception et état des copies)

- Publication : texte du rapport rendu par le relecteur (agent indépendant de la coordination, en lecture seule), reproduit par la coordination sans modification de fond. Suites données par la coordination en fin de document.
- Date : 2026-10-03 (17:55Z → 18:15Z environ).
- Têtes vérifiées : K `b182f61` (commits `d02f4ff`, `5fcd35c`, `278a9c3`, `b182f61` depuis `441a0d4`) ; fusion d'essai `bd52cf9` (= `255e0d9` + `b182f61`) ; essais K-20 rejoués aussi sur `b182f61` et `d02f4ff`.
- Cadre : worktree jetable `$SP/rv37-depot`, environnement redirigé ; dépôt principal non modifié. Essais et sources : `$SP/gen/mc37/essais-K-depot.txt`.
- Marques : [V] vérifié (commande ou ligne de code), [H] hypothèse, [P] proposition.

## Commandes et résultats exacts

| Heure (Z) | Commande (worktree `bd52cf9` sauf mention) | Résultat |
|---|---|---|
| 17:56:42 | `npx vitest run --no-cache tests/integration/sync-contenus-point.test.ts tests/integration/recordings-shares.test.ts` | 2 fichiers, 32 réussis |
| 17:56:57 | `CONTENT_RECEPTION_IN_CYCLE = true`, puis `npx vitest run` des 21 fichiers `tests/integration/*sync*`, `*record*`, `*share*`, `*point*`, `*team*`… | 20 fichiers réussis, 1 échoué : **seul** `sync-contenus-point` « lecteur : copie reçue… » (`received: 0` au lieu de 1, la copie étant déjà reçue par le cycle) ; `recordings-shares.test.ts` **réussi** ; 312 réussis / 1 échoué |
| 17:59:11 | même essai sur `b182f61` (tête de K), constante à `true` puis restaurée | `recordings-shares` réussi ; seul le test de K échoue (même cause) ; 29/30 |
| ~18:00 | même essai sur `d02f4ff` | `recordings-shares` 16/16 réussis |
| 17:58–18:00 | copie instrumentée du test de M (étape 1) | sur B, **aucun compte choisi** : `access.myPermissions` rend `projects.list`/`projects.get` `denied` (« Aucun compte. ») ; `tokenAccountId` = Lou ; aucune ligne `recording_share_contents` |
| 17:59:50 | variante V1 du test de M : `access.selectAccount(Lou)` sur B après `sync.join`, assertion inchangée, réception branchée | échoue : `poste B TEXTE-PRIVE-du-comite-0077…: expected [ 'recording_share_contents' ] to deeply equal []` (message cité par K) |
| 17:59:50 | variante V2 : même scénario, assertion proposée (§ K-20) | réussie avec réception branchée ; échoue sans réception (`expected [] to deeply equal [ 'recording_share_contents' ]`) : elle teste aussi la réception |
| 18:01:50 / 18:08:28 | essais E1 à E10 (`zz-essai-depot.test.ts`, copie du fichier de K + essais) | 9 essais exécutés, résultats ci-dessous |
| 18:04:41–18:06:05 | 8 mutations ciblées (`mut-depot.py`) contre `sync-contenus-point` + `recordings-shares` | 4 détectées, 3 non détectées, 1 équivalente |
| ~18:03 | espace créé avec `255e0d9` (0.8.0), rouvert avec `bd52cf9` | `sync.0010_shared_contents` appliquée, 3 tables créées, espace utilisable |
| ~18:03 | `npx vitest run tests/unit/capture-declarations.test.ts` | 5 réussis ; aucune table `sync_*` non déclarée |
| 18:06:48 | `node scripts/build.mjs` | sortie 0 |
| 18:07:11 | `node scripts/run-e2e.mjs tests/e2e/sync-move-leave.spec.ts` (dossier temporaire par défaut : le 1er passage, `TMPDIR` redirigé, a échoué sur « Socket path too long », non constat) | 1 réussi (11,7 s) |
| — | `git -C <dépôt principal> reflog show origin/claude/chantier-k-collaboration` | `441a0d4` lu au fetch du 2026-10-03 16:49:05Z ; `b182f61` au fetch de 17:48:25Z |

## Exigences

| Exigence | État | Preuve |
|---|---|---|
| 1a. Dépôt des seules lignes `published` dont le partage est `active`, condition et ligne dans une requête | faite | [V] `contents.ts` l. 91-94 (jointure unique) ; mutation KD-M1 détectée |
| 1b. Partage arrêté ou purgé jamais redéposé | **en partie** | [V] arrêt local : test de K ; **arrêt ou purge faits sur un autre poste : contenu redéposé au point** (E1, MC37-KD-1) |
| 1c. Présence par `HEAD`, `PUT` si absent | faite | [V] l. 101-121 (`404` et `410` → `PUT`) |
| 1d. État dans `sync_content_deposits` | faite | [V] E1, E3 (`present`, `refused` avec message du point) |
| 1e. Bon compte, bon `projectId` | **en partie** | `projectId` de la ligne publiée (= celui du partage chez M) [V] ; compte : jeton du coffre, **même non confirmé et d'un autre compte** (E2, MC37-KD-3) |
| 1f. `410` | faite, mais voir 1b | `PUT` (nécessaire pour un nouveau partage du même texte, E1b) |
| 1g. `403` jeton refusé / droit d'écriture perdu | en partie | jeton : `tokenRefused`, rien déposé [V code ; mutation KD-M2 non détectée] ; `no_write_access` : `refused`, puis **publication et toutes les opérations suivantes bloquées sans fin** (E3, MC37-KD-2) |
| 1h. `429` ; erreur réseau | en partie | `HEAD` 429 : nouvel essai sans trace ; `PUT` 429 ou 5xx : noté `refused` (définitif) au lieu de `retry` (MC37-KD-9) ; réseau : `retry` [V code, non testé] |
| 2a. Réception pour le titulaire confirmé = compte choisi | en partie | création de copie : `reads` exige compte choisi = titulaire [V `service.ts` l. 549] ; **garde non testée** (KD-M4 non détectée) ; `HEAD`/suppression faites pour le titulaire même si un autre compte est choisi (E4) |
| 2b. Lecture décidée sans refus tracé, aucun contrôle contourné | faite | [V] appels de premier niveau par le dispatcher sous le compte choisi ; aperçu `denied` → aucun appel ; test « non-lecteur » : aucun `access.denied` ajouté |
| 2c. Compte qui ne lit pas : jamais de texte | faite | [V] test de K (poste C, Zoé) ; essai instrumenté (aucun compte choisi : rien) |
| 2d. Empreinte SHA-256 et taille vérifiées ; altéré jamais gardé ; `pending` puis `held` | faite | [V] l. 243 ; test `278a9c3` ; KD-M3 détectée |
| 2e. Aucune écriture hors des tables prévues | faite | [V] E7 : seules `partages_contents` et `sync_content_copies` changent pendant `receiveContents` |
| 2f. Aucun chemin de fichier dérivé d'une donnée reçue | faite | [V] contenu en BLOB, aucun fichier ; empreinte mise dans l'URL sans contrôle hexadécimal (information, MC37-KD-12) |
| 3a. Ligne répliquée lue d'abord (arrêt, accord retiré → gardée et signalée ; purge, retrait → supprimée) | en partie | [V] tests arrêt et purge ; **limitée au titulaire actuel** : après un changement de jeton, une purge laisse la copie et son texte (E10, MC37-KD-5) ; copie `pending` d'un partage arrêté dite « gardée » sans contenu (E5, MC37-KD-8) |
| 3b. `HEAD` par copie ; `404` lecteur → « contenu absent du point », gardée ; `404` non-lecteur → retirée | en partie | [V] test « contenu absent du point » ; KD-M7 détectée ; **« ne sait pas » traité comme « ne lit pas »** : copie d'un lecteur retirée si le compte choisi n'est pas le titulaire (E4, MC37-KD-4) |
| 3c. `pending` annoncée après 24 h | faite | [V] test ; KD-M8 détectée |
| 3d. Premier jeton refusé → copies masquées, `HEAD` du cycle arrêtés | en partie | masquage testé [V] ; arrêt des `HEAD` non tenu par un test (KD-M5 non détectée) |
| 3e. `410` → rien | faite | [V] l. 227 ; KD-M6 équivalente (un `410` tombe sinon sur `status !== 200 → continue`) |
| 4. Chemin (2) nouveau point sans magasin | faite, testée en simulation | [V] magasin vidé (`DELETE FROM contents`), pas un point recréé depuis l'archive ; copie gardée et signalée, puis redéposée par l'origine |
| 4. Chemin (3) sortie d'équipe | faite, testée | [V] test d'intégration ; E6 : aucun octet du texte dans les fichiers de B après la sortie (`secure_delete`) ; écran `PointMoveLeave.tsx` dit le retrait avant la confirmation ; e2e `sync-move-leave.spec.ts` réussi |
| 4. Chemin (4) contenu jamais déposé | en partie | nouvel essai à chaque cycle, annonce après délai, redépôt par l'origine [V] ; **manquent** : test hors ligne, test « droit d'écriture perdu » (E3 montre un blocage), présentation d'un dépôt refusé à l'auteur (`depositProblems()` n'est appelé nulle part ; le journal ne dit rien) |
| 4. Limites annoncées par K | confirmées | [V] magasin C5 et `FilesPort` absents (`src/backend/content-store` inexistant) ; écran des dépôts refusés absent ; dépôt « droit perdu » non essayé par K |
| 5. Migration `sync.0010` | faite | [V] 3 tables dans `stationTables` ; `removeStationData`/`stationDataOf` génériques (copie de l'état initial et jonction) ; sans lien avec `retiredStationEventRanges` (historique) ; montée 0.8.0 → fusion réussie ; aucun `CHECK` (information, MC37-KD-11) |
| 6. Demande K-20 | analysée | voir section K-20 |

## Nouveaux constats

| N° | Gravité | Constat et preuve | Correction proposée |
|---|---|---|---|
| MC37-KD-1 | **bloquant** | **Contenu arrêté ou purgé redéposé au point quand l'arrêt ou la purge ont été faits sur un autre poste.** Le dépôt a lieu avant la réception du cycle : la ligne locale de l'origine est encore `active`, le point répond `HEAD 410 share_purged`, `deposit()` traite `410` comme `404` et fait `PUT` ; le point accepte (aucun contrôle de ligne active au `PUT`) et garde le texte jusqu'au prochain balayage, qui n'a lieu qu'au démarrage du point (`authority.ts` l. 107). E1 [V] : magasin `[]` après la purge par Max, puis `["a197cc:alpha"]` après la synchronisation de l'origine, ligne locale passée ensuite à `purged`. Cas systématique dans le produit : `stopAsManager`, `purgeAsManager`, `retire` exécuté par la file à l'échéance (tout compte), arrêt depuis un autre poste. Contraire à §9.1 point 4 (« un contenu arrêté ou purgé n'est jamais redéposé ») et point 6 (« le code du point ne fait que confirmer ») ; le dépôt est déjà branché dans le cycle, donc actif dès l'intégration. Non vu par les tests de K (arrêt local seulement). | [P] Sur `410`, ne déposer que si la publication du partage n'est pas encore acceptée par le point (opération `publish` dont `created_ids` contient le partage, état ≠ `applied`) : c'est le cas légitime d'un nouveau partage du même texte (E1b [V] : `HEAD 410 share_stopped` avant l'envoi, dépôt nécessaire). Sinon : aucun `PUT`, état `present` non écrit, la ligne répliquée décidera. Tests : E1 et E1b. |
| MC37-KD-2 | réserve | **Un dépôt refusé définitivement bloque toute la file d'envoi du poste, sans fin ni présentation.** E3 [V] : Max perd l'écriture sur Alpha ; `PUT` → `403 no_write_access` → `refused` ; sur 3 cycles, la publication **et** un `items.create` de Beta (où il écrit) restent `pending` ; le journal les montre « à envoyer au point », sans motif ; `depositProblems()` n'est appelé nulle part ; message « voir le journal » qui ne dit rien. Même effet pour `unknown_project` ou `413`. Seule sortie : rendre le droit. Test exigé par §9.3 chemin (4) (« dépôt refusé (droit d'écriture perdu) ») absent. | [P] Refus définitif (`no_write_access`, `unknown_project`, `too_large`, `sha_mismatch`) : envoyer la publication pour que le point la refuse (refus présenté comme toute opération), ou ne retenir que la publication et les opérations qui désignent ses `createdIds` ; afficher `depositProblems()` au journal ; test E3. |
| MC37-KD-3 | réserve | **Dépôt sous un jeton non confirmé d'un autre compte.** E2 [V] : publication de Camille non envoyée, `sync.setToken(Max)` : `tokenAccountId` `null`, opération gardée « autre compte », mais le contenu est déposé avec le jeton de Max, inscrit comme déposant (`HEAD` par Max : `x-pos-deliveries: 0`, réservé au déposant ou à un administrateur). Le dépôt ne suit pas la règle des envois (MC33-K-3). | [P] Ne déposer que les lignes `published` dont `account_id` = titulaire confirmé du coffre (`sendingHolder()`), rien si `null` ; test E2. |
| MC37-KD-4 | réserve | **Copie d'un lecteur retirée quand le compte choisi n'est pas le titulaire.** `reads()` rend `false` pour « autre compte » (l. 549) ; sur un `404`, la copie détenue est alors supprimée comme pour un non-lecteur. E4 [V] : Lou lit toujours le projet, Camille choisie sur B, magasin vidé (chemin (2)) → `removed: 1`, copie perdue. Contraire à §9.1 point 6 (retrait seulement si le compte ne lit plus le projet). Effet différé tant que la réception n'est pas dans le cycle. | [P] Décision à trois issues (lit, ne lit pas, inconnu) ; inconnu → copie gardée et signalée ; ou étapes 2 et 3 seulement si compte choisi = titulaire ; test E4. |
| MC37-KD-5 | réserve | **Purge reçue sans effet sur les copies d'un ancien titulaire.** L'étape 1 (ligne répliquée d'abord, sans réseau) ne regarde que `account_id = holder` et `receive()` sort tout de suite si le titulaire est `null`. E10 [V] : B passe au jeton de Zoé (titulaire non confirmé), purge reçue (`purged`), `receiveContents` → `removed: 0`, copie de Lou `held` avec « Contenu partagé de test ». Contraire à « purgé, retiré : copies supprimées partout » (`SHARED_CONTENT_STATE_EFFECTS`, R-46). | [P] Étape 1 sur toutes les lignes `received`, quel que soit le compte, même sans titulaire confirmé (décision locale) ; test E10. |
| MC37-KD-6 | réserve | **Gardes non tenues par un test** : mutations non détectées KD-M4 (exigence compte choisi = titulaire retirée : la copie serait décidée sur les droits du compte choisi), KD-M5 (arrêt des `HEAD` au premier jeton refusé), KD-M2 (jeton refusé au `HEAD` du dépôt) ; pas de test du dépôt hors ligne. | [P] Tests : compte choisi ≠ titulaire (aucune copie créée) ; nombre de requêtes après un premier `403` ; dépôt avec point injoignable (`retry`, publication gardée). |
| MC37-KD-7 | réserve (vérité) | **Échec annoncé à l'appui de K-20 non reproduit.** Avec la réception branchée, le test de M **réussit** sur `d02f4ff`, `b182f61` et `bd52cf9` : B n'a aucun compte choisi à l'étape 1 (essai instrumenté [V]). Le seul échec est le test de K lui-même. Le message cité par K n'apparaît que si Lou est choisie sur B avant la synchronisation (V1 [V]). La conclusion de fond reste juste (l'assertion de M contredit le contrat pour un lecteur choisi), mais l'essai décrit (« seul ce test échoue ») est inexact. | Corriger le compte rendu et la fiche K-20 ; adapter le test de K si la réception est branchée. |
| MC37-KD-8 | mineur | Copie `pending` (jamais reçue) d'un partage arrêté : état `stopped` et avis « copie gardée sur ce poste » sans contenu (E5 [V]). | [P] Supprimer une copie sans contenu quand le partage n'est plus actif, ou avis distinct. |
| MC37-KD-9 | mineur | `PUT` en `429` ou `5xx` noté `refused` (« dépôt refusé : voir le journal ») au lieu de `retry` ; `HEAD` en `429` sans trace. | [P] `refused` seulement pour les refus définitifs ; `429`/`5xx` → `retry`. |
| MC37-KD-10 | mineur | Message de synchronisation : les opérations en attente du dépôt sont comptées une seconde fois « en attente (autre compte ou ancien nœud) » (E3 [V] : « 2 en attente du dépôt… », « 2 en attente (autre compte ou ancien nœud) » pour les propres opérations de Max). `pendingOther - waiting` ne retire pas `awaitingContent`. | [P] Retirer `awaitingContent` du reste. |
| MC37-KD-11 | information | `sync.0010` : aucun `CHECK` sur `state`/`outcome`, alors que les tables propres au poste de K en ont (`sync_ops.state`, `sync_received.outcome`) ; la règle « aucun `CHECK` » du §9.1 vise les tables répliquées. Lignes de `sync_content_deposits` et `sync_content_copies` jamais retirées (partage arrêté, copie reçue ou supprimée). Jointure du dépôt sans `c.sha256 = s.sha256 AND c.project_id = s.project_id`. Montée de version 0.8.0 vérifiée. | [P] Avant de figer : `CHECK` ou raison écrite ; retrait des lignes devenues sans objet ; jointure complétée. |
| MC37-KD-12 | information | L'empreinte de la ligne répliquée est mise dans le chemin de l'URL sans contrôle hexadécimal (`contentPath`) ; même origine, hôte non modifiable, valeur déjà validée au rejeu par le schéma de M [H]. | [P] `contentKeySchema` avant la requête. |
| MC37-KD-13 | information | Chronologie : titre du compte rendu « 2026-10-02T18:28Z », commit `b182f61` le 2026-10-03T17:41:44Z ; `d02f4ff`…`278a9c3` n'étaient pas encore poussés au fetch de la coordination du 2026-10-03 16:49:05Z (reflog : `441a0d4`). Heures des essais de K cohérentes avec les commits (jamais postérieures). | Aucune ; à savoir pour « déjà poussée ». |

## Demande K-20 (analyse et proposition)

- **Le compte de B lit-il le projet ?** Oui [V] : Lou a un rôle « Administration » (`read`, `write`, `admin`, portée espace). D'après §9.1 point 6, §9.4 point 6 et §9.5 (`received`, `content` = copie `held`), un lecteur reçoit une copie qui contient l'enveloppe, donc le texte **et le titre** (R-46 D : titre et date réservés aux lecteurs).
- **L'assertion de M** (« texte absent de toutes les tables de B hors `items` et `events` ») est donc plus stricte que le contrat dès que Lou est le compte choisi : elle interdit la copie prévue. La règle réelle qu'elle protège : aucun texte ni titre dans une table répliquée, les paramètres captés ni `events.data`, et une copie reçue seulement chez un lecteur. Aujourd'hui elle passe **par accident** (aucun compte choisi sur B à l'étape 1).
- **Branchement essayé** (`CONTENT_RECEPTION_IN_CYCLE = true`, restauré ensuite) : ce qui échoue exactement, c'est le test de K « lecteur : copie reçue… » (`expected { … } to match object { received: 1, tokenRefused: false }` : la copie a déjà été reçue par `sync.syncNow`) ; `recordings-shares.test.ts` réussit. Avec Lou choisie sur B (V1), l'assertion de M échoue comme K l'a écrit.
- **Option techniquement juste [P] : (a).** L'option (b) (réception seulement sur demande) déplacerait aussi l'état des copies (`HEAD`, suppression à la purge) hors du cycle : une copie purgée resterait jusqu'à une action de l'utilisateur, contraire à §9.1 point 6. Forme exacte proposée pour l'étape 1 du test de M, essayée (V2 : réussit avec réception branchée, échoue sans) :

```ts
// après sync.join : Lou choisie sur son poste (cas réel)
await b.call('access.selectAccount', { accountId: lou.id });
// … publication, synchronisations …
const replicated = new Set(BACKEND_MODULES.flatMap((m) => m.replication?.replicatedTables ?? []));
for (const [who, x] of [['point', p], ['poste B', b]] as const) {
  expect(x.requireSession().db.get('SELECT id, state FROM recording_shares'), who).toEqual({ id: first.id, state: 'active' });
  for (const needle of [TEXT, TITLE]) {
    const found = tablesWith(x, needle).filter((t) => t !== 'items' && t !== 'events');
    expect(found, `${who} ${needle}`).toEqual(x === b ? ['recording_share_contents'] : []);
    expect(found.filter((t) => replicated.has(t)), `${who} ${needle} (répliquées)`).toEqual([]);
  }
  expect(JSON.stringify(x.requireSession().db.all('SELECT data FROM events')), who).not.toContain(TEXT);
  expect(JSON.stringify(x.requireSession().db.all("SELECT data FROM events WHERE entity_kind LIKE 'recording_share%'")), who).not.toContain(TITLE);
  expect(JSON.stringify(x.requireSession().db.all('SELECT params FROM sync_ops')), who).not.toContain(TEXT);
}
// Seule ligne qui porte le texte sur B : la copie reçue, détenue, du compte lecteur.
const rows = b.requireSession().db.all<{ direction: string; account_id: string; state: string; content: Uint8Array | null }>(
  'SELECT direction, account_id, state, content FROM recording_share_contents');
expect(rows.filter((r) => r.content && Buffer.from(r.content).toString('utf8').includes(TEXT)).map((r) => [r.direction, r.account_id, r.state]))
  .toEqual([['received', lou.id, 'held']]);
expect((await b.call('access.myPermissions', {})).capabilities.find((c) => c.method === 'projects.get')?.decision).not.toBe('denied');
```

  À ajouter [P] : après l'étape 3 (purge), `tablesWith(b, TEXT)` hors `items`/`events` vide (copie supprimée partout) ; un poste d'un compte sans lecture du projet (ou B avant le choix du compte) sans aucune ligne `received`. Côté K : adapter son test « lecteur » (copie attendue après `sync.syncNow`) et corriger d'abord MC37-KD-4 et MC37-KD-5, qui touchent `receive()`. La coordination tranche.

## Mutations

| N° | Mutation (`contents.ts` ou `service.ts`) | Résultat |
|---|---|---|
| KD-M1 | dépôt sans `s.state = 'active'` | détectée (« partage arrêté : jamais redéposé ») |
| KD-M2 | `HEAD` refusé (jeton) du dépôt ignoré | **non détectée** |
| KD-M3 | contenu reçu non vérifié | détectée (« contenu servi altéré ») |
| KD-M4 | `reads` sans exigence compte choisi = titulaire | **non détectée** |
| KD-M5 | après un jeton refusé, `HEAD` du cycle poursuivis | **non détectée** |
| KD-M6 | `410` traité comme un autre statut | non détectée, **équivalente** (même effet par `status !== 200`) |
| KD-M7 | `404` sur une copie détenue : toujours retirée | détectée |
| KD-M8 | attente annoncée sans délai | détectée |

Bilan : 4 détectées, 3 non détectées non équivalentes, 1 équivalente (K annonçait 16/16 sur son propre jeu ; jeux différents).

## Vérité du compte rendu

- 14 tests (5 du point, 9 du poste) : exact [V].
- « Essai : réception branchée → seul `recordings-shares.test.ts` (M) échoue » : **inexact** [V] (MC37-KD-7).
- Heures : mutations 18:14:28Z → 18:17:07Z sur `5fcd35c` (commit 18:14:12Z), rejeu 18:17:37Z sur `278a9c3` (commit 18:17:30Z), contrôle des chevauchements 18:17:53Z, verify 18:17:56Z → 18:28:12Z : cohérentes, jamais postérieures aux commits. Compte rendu committé 23 h plus tard ; commits poussés après le 2026-10-03 16:49Z (MC37-KD-13).
- Verify 2612/34 et 97 e2e : non rejoué (consigne : pas de `verify`) ; e2e `sync-move-leave` rejoué : réussi.
- Limites annoncées (droit perdu non essayé, écran des dépôts refusés, magasin C5, `FilesPort`) : exactes, mais l'essai du droit perdu montre un effet plus grave qu'une absence de test (MC37-KD-2).

## Verdict : non levée

Un bloquant, MC37-KD-1 : un texte arrêté ou purgé sur un autre poste est redéposé au point par l'origine. Ce code est déjà branché dans le cycle, donc actif dès l'intégration ; la correction est étroite (distinguer un `410` avant et après l'acceptation de la publication) et se teste avec E1 et E1b. Réserves : MC37-KD-2 (file entière bloquée par un dépôt refusé), KD-3 (dépôt sous un jeton non confirmé), KD-4 et KD-5 (état des copies, à corriger avant de brancher la réception), KD-6 (gardes non testées), KD-7 (prémisse de K-20 inexacte). Le reste est vérifié : jointure du dépôt, contenu reçu vérifié, aucun texte chez un non-lecteur, aucune écriture hors des tables prévues, sortie sans octet résiduel, migration et montée de version. K-20 : option (a), avec l'assertion proposée.

## Suites données par la coordination (2026-10-03)

- **Décision de la coordination : K `b182f61` n'est pas intégré à ce moment C.** Deux bloquants retenus : **MC37-KD-1** (contenu arrêté ou purgé sur un autre poste redéposé au point par l'origine ; vérifié aussi par la coordination à la lecture de `deposit()` dans `src/backend/modules/sync/contents.ts` de `b182f61` : un `HEAD` en `410` passe au `PUT` comme un `404`) et **MC37-KF-1**, relevé « réserve » par le relecteur de la file mais tenu pour **bloquant** par la coordination : régression prouvée (`sent: 2` sur `255e0d9`, `sent: 0` sur `bd52cf9`) des envois d'un poste dont le secret du nœud est à l'ancien format ; la coordination n'a pas la preuve qu'aucun poste de recette n'est dans ce cas, et un arrêt silencieux des envois n'est pas acceptable dans l'assemblage. L'assemblage reste `255e0d9` ; aucune migration figée (`sync.0010_shared_contents` le sera à l'intégration, après les suites de MC37-KD-11).
- Relance de K (LIV-20261003-1825-K, moment C MC37), dans cet ordre : (1) **MC37-KD-1** avec les essais E1 et E1b en tests (un `410` ne mène à un `PUT` que pour une publication pas encore acceptée par le point) ; (2) **MC37-KF-1** (secret du nœud sans titulaire : interroger le point, récrire `{ accountId, tokenSha }` ; `sent` vérifié dans le test MC33-K-2) ; (3) **MC37-KD-3 = MC37-KF-3** (ne déposer que les lignes du titulaire confirmé du coffre ; rien si titulaire inconnu) ; (4) **MC37-KD-2 = MC37-KF-2** (refus définitif d'un dépôt : la publication ne retient plus les opérations suivantes du compte ; refus présenté avec son motif ; test du chemin (4) « dépôt refusé (droit d'écriture perdu) », exigé par §9.3) ; (5) **MC37-KD-4**, **MC37-KD-5** (état des copies, avant tout branchement de la réception) ; (6) tests qui tuent les mutations survivantes (**MC37-KD-6**, **MC37-KF-4**) ; (7) vérité du compte rendu (**MC37-KD-7**, **MC37-KF-9** : échec cité à l'appui de K-20 non reproduit, titre daté de la veille, script de mutations à livrer) ; (8) mineurs KD-8 à KD-12, KF-5 à KF-8, KF-10. La relance LIV-20261003-1739-K (MC36-KS-1 d'abord) reste due ; elle passe après (1) et (2).
- **Demande K-20 répondue (choix réversible R-42, journal de `docs/CONTRACTS.md`) : option (a).** Un lecteur du projet reçoit sa copie (§9.1 point 6) ; l'assertion actuelle du test de M ne passe que parce qu'aucun compte n'est choisi sur B. Ordre : K corrige MC37-KD-4 et KD-5, adapte son test « lecteur » et branche la réception dans le cycle ; après l'intégration de ce branchement, M remplace son assertion par la forme proposée dans la revue `…-MC37-K-depot.md` (texte absent des tables répliquées, de `events.data` et des paramètres captés ; seule ligne qui le porte : la copie `received`, `held`, du compte lecteur choisi ; texte absent de B après la purge ; aucune copie chez un non-lecteur). La coordination livre cette partie à M à ce moment-là.
- Aucun cas d'usage ne change d'état ; `STATUS.md` note ce moment C sans intégration.
