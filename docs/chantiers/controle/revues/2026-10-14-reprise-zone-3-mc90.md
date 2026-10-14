> Revue en lecture seule du 2026-10-14, état **avant** correctifs (base `132e18f3`). Suites données : `2026-10-14-reprise-suites.md`.

# Revue indépendante MC90 — zone 3 (G, K, L, M, N, U) — lecture seule

Référence : HEAD `132e18f3` (codex/qualification-one-windows). Les six têtes sont ancêtres de HEAD (`git merge-base --is-ancestor`). Delta relu = `merge-base(fdf2c1a4, origin/claude/chantier-X)..tête`. Aucune commande modifiant le dépôt ; `check-overlaps` NON lancé (son `merge-tree --write-tree` écrit des objets git) : registre contrôlé à la main. Les essais n'ont pas été exécutés (lecture seule) : [V] = lu dans le code/essai, [H] = déduit, [C] = calculé à la main.

## 1. Deltas relus

| Chantier | Tête | Base | Contenu du delta |
|---|---|---|---|
| G | 1a87ec3 | 49b7611 | fiche seule (+1 ligne) |
| K | 47a5b2a | 26428f5 | `core/access/catalog.ts` (+3 précisions), 1 essai, fiche |
| L | 1d4bc9d | 26428f5 | `print-html.ts`, `ExportViewAction.tsx`, `views.ts`, `conversions.ts`, `MATRICE.md`, 3 essais, fiche |
| M | f6e4ab9 | 26428f5 | `mail-wire.ts`, `connectors/{index,migrations,service}.ts`, `providers/index.ts`, `recordings/index.ts`, simulateur, 3 essais, fiche |
| N | e9b00b0 | 8146830 | `extensions/index.ts` (commentaire), `CodePanel.tsx`, 1 essai, fiche |
| U | 035486a | 8146830 | `menu/model.ts`, `WorkspaceLayout.tsx`, `styles.css`, 3 essais, README captures, fiche |

## 2. Constats MC88 / MC89 : verdict par constat

### M (la preuve est dans le code, pas dans la fiche)

| Constat | Verdict | Preuve |
|---|---|---|
| **MC88-M-1 (bloquant)** | **FERMÉ** | [V] `connectors/migrations.ts` (tête M) : migration neuve `connectors.0004_station_syncs` = `DROP TRIGGER IF EXISTS connector_syncs_no_delete` ; `connector_syncs_no_update` conservé ; migration 0001 intacte (le diff n'a aucune ligne `-`). [C] SHA-256 du SQL normalisé de 0004 = `3701d4e4…7582` = valeur inscrite dans `tests/unit/migrations-frozen.test.ts:188`. Essai `connectors-station.test.ts` : synchronisation de tableur tracée, puis état initial du point **et** `sync.join` : 6 tables propres au poste à 0 ligne ; messagerie copiée ; poste d'origine intact ; `UPDATE connector_syncs` refusé (IMMUTABLE). Le bloquant est donc réellement levé, par d18cd87 (code) ; f6e4ab9 n'est qu'une fiche (accusé). Au HEAD, la voie générique de K (`sync/station.ts:105-113`, levée/recréation des `BEFORE DELETE` dans la transaction) double la correction ; `connectors.0005` rétablit le déclencheur (frozen test ligne ~190) : hors delta. |
| MC88-M-2 | **FERMÉ** | [V] `mail-wire.ts` : `setInterval(WATCH_MS=20)` sur `client.stats().received`, `client.close()` + rejet `PosError VALIDATION`, `clearInterval` dans `finally`, promesse `overflow` mise en course avec `.catch` anti-rejet non géré. Essais `floodExamine` / `floodSearch` (40 Mio proposés, écriture < 16 Mio, < 10 s). |
| MC88-M-3 | **FERMÉ** | [V] `service.ts` : événements `connector` created/updated portent `fileName` (nom seul), plus `filePath`. Essai : `!includes(chemin)`, `fileName === 'suivi.csv'` sur A, point et B. Aucun lecteur du champ `filePath` des événements dans `src` (grep). |
| MC88-M-4 | **FERMÉ** | [V] `connectors-portees.test.ts` : `toEqual` sur `tableScopes` entier (via `connector_mail_accounts`) et sur `replication` ; égalité tables du module = stationTables ∪ clés de portée. |
| MC88-M-5 | **PARTIEL** (information) | [V] L'essai vérifie toujours `uncapturedReason(...).not.toBeNull()`, pas `declared`. Sans conséquence de sûreté. |
| MC88-M-6 | **OUVERT, limite écrite** (information) | [V] aucun changement de code ; M l'écrit dans sa fiche (§ suites MC88). Acceptable. |
| MC88-M-7 | **FERMÉ** (réserve d'exhaustivité) | [V] `/^(Closed|NoConnection)/` → « liaison fermée par le serveur (code) » ; essai serveur qui répond puis ferme. [H] `EConnectionClosed`, cité par la revue, n'est pas dans l'expression : un tel code resterait « injoignable ». Mineur. |
| MC88-M-8 | **FERMÉ pour M, tenu par K** | [V] M n'a rien à faire. Au HEAD `realign.ts:528-535` et `reduced.ts:133-137` lèvent/recréent déjà les `BEFORE DELETE` (dont `connector_mail_sends_no_delete`). Hors delta. |
| MC86-M-1…M-8 (IMAP) | FERMÉS [V] | `imapClientOptions` exporté et testé (logger false, `clientInfo` vide, bornes), `ID NIL`, STARTTLS refusé en français, délai muet, `mailServerProblems` rejoués à chaque appel, SNI omis pour une IP (mail-wire et `upgrade`). |
| M-19 (providers propres au poste) | FAIT [V] | `providers/index.ts` : `stationTables` = 3 tables ; aucune n'a de déclencheur `BEFORE DELETE` (migrations lues) ; essai de portée : `stationTables` == toutes les `provider_%` de la base. |

### N

| Constat | Verdict | Preuve |
|---|---|---|
| MC88-N-1 (a) | **FERMÉ** | [V] `extensions-station.test.ts` : (i) après une exécution réelle, `UPDATE extension_calls` refusé « IMMUTABLE: un appel tracé ne se modifie pas » ; (ii) essai statique : aucun fichier de `src` ne contient `DELETE FROM extension_runs|calls|grants|schedule_state`, et la liste des fichiers à `DELETE FROM ${…}` est figée (au HEAD : contents, realign, reduced, station — ligne 401, test adapté par K). Limite [H] : l'essai statique ne voit ni `DELETE FROM main.extension_calls` ni une suppression par un autre moyen (`DROP TABLE`, `writable_schema`) ; acceptable. |
| MC88-N-1 (b) / N-2 | **FERMÉ au HEAD (hors delta)** | [V] `station.ts:105-113` ; `sync-retrait-declencheurs.test.ts:61` (archive d'avant 0007/0004) ; `extensions.0008` + `connectors.0005` figés. Dans le delta N, c'est « transmis à K » : correct. |
| MC88-N-3 | **FERMÉ** | [V] `CodePanel.tsx` : « Activité sur ce poste », phrase explicative, « Aucune exécution sur ce poste. ». Pas d'essai d'écran sur ces libellés (information). |
| MC88-N-4, N-7 | **FERMÉS** | [V] `index.ts` : un seul bloc de commentaire, raison corrigée (journal des appels). |
| MC88-N-5 | **FERMÉ** | [V] `for (const t of [...station, ...scoped]) expect(tables).toContain(t)`. |
| MC88-N-6 | **FERMÉ** | [V] ligne dans la fiche (suites MC88). |
| MC88-N-8 | **FERMÉ** | [V] `extensions.0007` figée (`migrations-frozen.test.ts:185`, `f37623fd…` = valeur de la revue) ; `EXTENSIONS_CODE.md:110` dit « sur le poste qui a exécuté ». N n'a touché à aucune migration. |

### L (borne du HTML d'impression)

| Constat | Verdict | Preuve |
|---|---|---|
| MC88-L-1 | **FERMÉ** | [V] `print-html.ts` (tête L) : `<th>`/`<td>` poussés cellule par cellule ; chaque `push` compte les octets UTF-8 et refuse dès > 20 Mio (`VALIDATION`). Ligne de 16 400 colonnes de 32 767 car. : refus nommé < 2 s (essai unitaire). |
| MC88-L-2 | **FERMÉ** | [V] essai unitaire porté à 16 400 lignes × 32 767 car. avec borne de temps < 2 s : un contrôle repoussé à la fin (RangeError ou secondes) le ferait échouer. |
| MC89-L-1 | **FERMÉ, prouvé par le produit** | [V] `documents-export-pdf-print.test.ts` : espace réel, méthode avec vue `description`, 140 éléments de 32 767 « & » → `documents.exportView` format `pdf` → `VALIDATION` « …dépasse 20 Mio… », < 5 s, port jamais appelé, rien d'écrit. Cohérence [V] : borne module (20 Mio, `PRINT_HTML_LIMITS.maxBytes`) = borne de la porte (`print-gate.ts` `PRINT_MAX_INPUT_BYTES`). |
| Plafond 20 000 lignes | **TENU** | [V] `print-html.ts:60-67` : somme des lignes de toutes les tables, avant tout assemblage, message avec nombre et borne ; seuls appelants de `htmlToPdf` : `export-view.ts:110-111` et `planning-export.ts:38-39`, tous deux derrière `printHtml`. Défense en profondeur [H] : ni `print-gate.ts` ni `src/main/print-host.ts` ne bornent les lignes (la porte ne borne que les octets, 120 s de délai) ; le plafond repose sur le seul module `documents`. Cohérent avec le commentaire de la porte, mais à garder dans le registre des risques si un 2ᵉ module obtenait l'impression (aujourd'hui `PRINT_MODULES = {documents}`). |
| MC89-L-3 | **FERMÉ** | [V] essais ajoutés : R-41 de la vue en PDF (CONFLICT, fichier intact, port non appelé, remplacement confirmé) ; borne par `exportPlanningPdf` (3 lignes > 2). |
| MC89-L-4, L-8 | **FERMÉS** | [V] `ExportViewAction.tsx` : message et paragraphe selon le format ; `views.ts` « refus expliqué (`UNSUPPORTED`) » ; limite « sans convertisseur » ajoutée dans `views.ts` et `conversions.ts` ; `MATRICE.md` alignée mot pour mot. |
| MC88-L-3, L-5 | FERMÉS [V] | `it.skipIf(browser === null)` (browser fixé par `await` de module, donc connu à la collecte) ; assertion creuse `unscoped` retirée avec raison écrite. |
| MC89-L-2, L-5, L-6 | FERMÉS [V] hors L | K : précisions d'accès (voir K) ; `print-gate.test.ts:34` vérifie le texte français ; `CONTRACTS.md:407` ligne du §8. |
| MC89-L-7, L-9 | OUVERTS (information) | e2e sans marque Chromium ; pas d'`extension: '.pdf'`, résultat non-PDF en `VALIDATION`. |

### U

| Constat | Verdict | Preuve |
|---|---|---|
| MC88-U-1, U-5 | **FERMÉS** | [V] `ui-charte-contrastes.test.ts` : `sidebar-accent` sur bg/hover/active et 4 couleurs d'état sur blanc au seuil 4,5. [C] 8,46 / 6,99 / 5,94 et 6,57 / 5,43 / 6,15 / 7,21 : tous passent. |
| MC88-U-2 | **FERMÉ** | [V] `closeWorkspaceGuarded` pure (`menu/model.ts`), 3 issues essayées (`ux-garde-sortie.test.ts`) ; déplacer `setGuard(null)` avant la fermeture ferait échouer l'essai « fermeture refusée » (garde retirée, `go` rend true). `WorkspaceLayout.tsx` l'appelle et n'affiche l'erreur que pour `failed`. |
| MC88-U-3 | **FERMÉ** | [V] CSS `:has(.nav-new)` + `flex-basis:100%` ; e2e : disposition « seules entrées du cadre connues », une ligne par libellé (hauteur < 28 px). Marge gauche `22px` en dur (alignement sur l'icône non vérifié, cosmétique). |
| MC88-U-4 | **FERMÉ sans essai** | [V] `.nav-label { overflow-wrap: anywhere }` ; aucun essai ne couvre le libellé insécable (mineur). |
| MC88-U-8 | **PARTIEL** | [V] README corrigé (1280 × 840), mais visibilité d'« Extensions » toujours non protégée par l'e2e (information). |
| MC88-U-6, U-7 | hors U (outil de la coordination / information) |

### K (pour L1) et `expectedAccountId`

| Constat | Verdict | Preuve |
|---|---|---|
| MC88-U-10 (commentaire `link`) | **FERMÉ** | [V] `backend/modules/types.ts:354-357` : deux portées, une par extrémité, « origine seule » ; cas « extrémité de portée espace = neutre » et « `via` nul » écrits dans la fiche K (§ « Pour L1 »). |
| MC88-U-9 (opération mêlant lignes de A et ligne « origine seule ») | **PARTIEL** | [V] Décision écrite dans la fiche K (remise à personne, écart enregistré et signalé au point, réalignement du poste, concordance verte après). [V] Au HEAD : l'anomalie n'est qu'un `console.error` à la construction de l'état réduit (`authority.ts:579-581`) ; aucun écart enregistré « ligne sans projet » ni signalé au tirage (`grep "ligne sans projet" src` : 0) ; aucun essai de l'opération mixte ; la concordance ignore les lignes « origine seule » des deux côtés (`sync-concordance-portee.test.ts:104`), ce qui diffère de « ne pas exclure de lignes » pour ce cas. À trancher avant de lever L1. |
| MC88-M-8 / N-1b / N-2 (décisions K) | FAITS [V] | voir M et N. |
| **`expectedAccountId` (contrat d'appel du pont) avant le L3 de K** | **OUVERT — bloquant pour le L3** | [V] `core/contracts/bridge.ts:18-19` : `invoke(method, params?)` seulement ; `preload` `invoke: (method, params)` ; `main.ts:251` ne lit que `method` et `params` ; aucune occurrence de `account_changed` ni de « Le compte de ce poste a changé » dans `src`. `expectedAccountId` n'existe que pour `POST /v1/register` (`protocol.ts:285`, autre usage). La LIVRAISON 1710 promettait « ajouté par la coordination avant L3 ». Or des sous-lots L3 (L3.3 `be68f700`, L3.4 `79812afd`) sont déjà au HEAD sans la garde U-16 (a). Le L3 ne peut donc pas être déclaré clos. |

## 3. Nouvelles régressions cherchées dans les deltas

Aucune régression bloquante trouvée. Points relevés :

1. **L / M-1 de l'essai statique (N)** : l'essai de N liste exactement 2 fichiers à `DELETE FROM ${`. Au HEAD il a été corrigé (4 fichiers, ligne 401) : preuve qu'il est fragile (se casse à chaque ajout légitime côté K) mais pas d'impact produit. Mineur.
2. **M** : `DROP TRIGGER` de 0004 s'applique à tous les espaces au prochain démarrage ; la trace `connector_syncs` perd sa défense « aucune suppression » entre 0004 et 0005 (rétabli au HEAD). Fenêtre purement historique. Mineur.
3. **M** : `imapSession` rejoue `mailServerProblems` à chaque appel ; une connexion enregistrée avant ce contrôle (clair vers un autre poste) devient refusée à l'usage : changement de comportement voulu (MC86-M-7), à annoncer aux utilisateurs concernés. Information.
4. **K** : `documents.exportProjectXml` passe de la règle par défaut (écriture, espace, jamais permise en équipe par défaut) à « lecture du projet de la pièce » : un lecteur de projet peut maintenant écrire un fichier XML hors espace. Décision R-42 de la coordination (REP-…-L-18) et alignée sur `exportPdf` ; test positif (lecteur) et négatif (tiers FORBIDDEN, rien d'écrit). Élargissement de droit explicite, à ne pas perdre de vue. Information.
5. **U** : `.nav-item:has(.nav-new)` suppose `:has()` (Electron 44, ok) ; non vérifié sous Windows (dit par U).
6. Fiches M/N/U/L : les affirmations « verify vert », « mutation détectée » sont des comptes rendus de l'auteur, non rejoués ici [H].

## 4. Registre des responsabilités, noyau, migrations

- **Registre** [V, lecture manuelle] : fichiers touchés rattachés à leur responsable : K → `core/access/catalog.ts` (UC36.comptes-droits / IF.k14-precisions-acces) ; L → `print-html.ts`, `views.ts`, `conversions.ts`, `ExportViewAction.tsx`, `MATRICE.md` (UC23.export-pdf, UC23.export-vues, UC23.formats-suites) ; M → `connectors/**`, `providers/**`, `recordings/index.ts` (UC39, UC40, UC42.partage-enregistrements-module), simulateur de messagerie ; N → `extensions/**` ; U → `renderer/shell/**`, `styles.css` (CH-48, ERGO.*). G : fiche seule. Aucun chantier n'a écrit dans le fichier d'un autre ; aucun fichier de la coordination (`CONTRACTS.md`, `REGISTRE_*`, `LIVRAISONS.md`) n'est modifié dans les six deltas. Ligne de remarque : `recordings/index.ts` (portées) et `providers/index.ts` sont des modules de M ; leur `replication`/`tableScopes` relèvent du contrat de K (R-48), déclaré par M sous autorisation L0 : conforme.
- **Exempleville** [V] : `grep -i "exemplevil|Expression_Besoin|DSI"` sur les lignes ajoutées de `src` et `tests` des six deltas : 0 occurrence. Aucune règle métier de pack dans le noyau.
- **Migrations figées** [V] : la seule migration ajoutée dans les six deltas est `connectors.0004` (aucune ligne retirée du fichier) ; son empreinte [C] correspond à l'inscription figée. Aucune migration livrée modifiée (L, K, N, U, G : aucun fichier de migration).

## 5. Verdict par chantier

| Chantier | Verdict | Réserves |
|---|---|---|
| G | **levable** | fiche seule |
| K | **levable sous réserves** (delta : précisions L-18 correctes et essayées) | (1) `expectedAccountId` / garde U-16 (a) absente du contrat du pont alors que des sous-lots L3 sont intégrés : à ajouter avant de clore L3 ; (2) MC88-U-9 : comportement décidé mais non construit ni essayé (écart au point, réalignement du poste, essai d'opération mixte) |
| L | **levable** | L-7, L-9 (information) ; défense en profondeur du plafond de lignes côté porte/hôte non faite (acceptée) |
| M | **levable** | M-5 (essai `declared`), M-6 (limite écrite), `EConnectionClosed` non couvert : mineurs. Le bloquant MC88-M-1 est réellement fermé dans le code |
| N | **levable** | N-1 (b)/N-2 fermés au HEAD par K et `extensions.0008` ; essai statique fragile (information) |
| U | **levable** | U-4 sans essai, U-8 (visibilité d'« Extensions ») non protégée : mineurs |

## Résumé (15 lignes)

1. Les six têtes sont déjà ancêtres de HEAD ; delta relu en lecture seule, essais non rejoués ([V] code lu, [C] calculs à la main).
2. MC88-M-1 (bloquant) est FERMÉ dans le code : `connectors.0004` supprime `connector_syncs_no_delete`, 0001 intacte, empreinte [C] = valeur figée, essai point + `sync.join` avec synchronisation tracée. Il est de d18cd87 ; f6e4ab9 est une fiche.
3. M-2, M-3, M-4, M-7 fermés ; M-5 partiel, M-6 limite écrite, `EConnectionClosed` non couvert (mineurs) ; M-8 tenu par K au HEAD.
4. N : N-1(a), N-3 à N-8 fermés ; N-1(b)/N-2 fermés au HEAD (`station.ts` + `extensions.0008`).
5. L : MC88-L-1/L-2 et MC89-L-1 fermés, prouvés par l'espace réel (140 × 32 767 « & » → refus « 20 Mio », port non appelé) ; plafond 20 000 lignes tenu avant le port, seuls 2 appelants.
6. Le plafond de lignes n'est pas redoublé dans `print-gate.ts` ni `print-host.ts` (octets et délai seulement) : acceptable tant que seul `documents` imprime.
7. U : U-1 à U-5 fermés (contrastes [C] 5,94 à 8,46 ; fonction pure de fermeture à 3 issues) ; U-8 partiel.
8. K : U-10 fermé (commentaire `link`) ; U-9 PARTIEL (décision écrite, rien de construit ni essayé pour l'opération mixte).
9. `expectedAccountId` du pont : OUVERT. `bridge.ts` et `main.ts` n'ont que `method, params` ; aucune garde « compte changé », alors que des sous-lots L3 sont déjà au HEAD.
10. Aucune régression bloquante dans les deltas ; K élargit le droit d'`exportProjectXml` à la lecture du projet (décision R-42, testée).
11. Registre : chaque fichier touché appartient à son chantier ; aucun fichier de coordination modifié.
12. Aucune règle Exempleville dans `src` ni `tests` des deltas.
13. Migrations : seule `connectors.0004` ajoutée, rien de modifié.
14. Verdicts : G levable ; K levable sous réserves ; L, M, N, U levables.
15. À faire avant de clore K-L3 : ajouter `expectedAccountId` au contrat d'appel du pont et construire/essayer la garde ; trancher et essayer MC88-U-9.
