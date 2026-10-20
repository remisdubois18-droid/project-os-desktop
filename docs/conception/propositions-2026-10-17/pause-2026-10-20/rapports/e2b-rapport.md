# E2-b (UC-08) : rapport de construction

## Finitions de la relecture (amend)

- Commit : `6c03a99ccc5d2ec2f834fe7fdebea8152c642d05`, qui remplace `8c915873`. Toujours un seul commit, non poussé.
- (2) Cas S4 ajouté à `acces-rattachement-envoi`, qui passe à 8 cas. Un gestionnaire `providers.runs` remplacé (`registerHandlers`, `override`) appelle `providers.run` imbriqué avec Copil. Résultat attendu : `{ok:false, error:{FORBIDDEN, SOURCE_REFUSED, {reason:'proposal_source'}}}`, aucune requête, aucune trace.
  - Le cas échoue à la tête : il est rangé parmi les rouges.
  - Sous la mutation M1 (`extraction = info.depth > 0`), seul S4 échoue (7/8).
- (3) Commentaire de `run()` corrigé : seule la création du mode individuel passe par la règle 3. En équipe, la publication crée ses propositions avec `sourceId: null`.
- (4) `EXTRACTION_SEND.topLevelMethod` est importé de `core/access/partial-write.ts`. L'import respecte `lint:boundaries`.
- Mutations rejouées sur le fichier final : chacune fait échouer au moins un cas, et le fichier est restauré (`cmp` identique).
  - tête : 4 cas sur 8 échouent ;
  - contrôle après `prepare`, exception retirée, exception par `defer`, M1 : 1 cas chacune.
- Essais ciblés `acces-rattachement* tests/**/providers*` : 152/152 sur 17 fichiers.
- `npm run typecheck` : sortie 0. `lint:boundaries` : conformes. `lint:overlaps` : aucun chevauchement trouvé.
- Suite complète : 507 fichiers ; 14 échecs, 5371 réussis, 5 échecs attendus, 139 ignorés.
  - 10 échecs d'environnement connus.
  - 4 dépassements de délai de 20 s sous charge : `formats-office-export` ×3, `controle-chevauchements-portee` ×1. Relancés seuls, ces deux fichiers passent : 17/17.

Les sections suivantes décrivent le commit précédent `8c915873`. Leurs chiffres sont antérieurs aux finitions.

- Commit : `8c9158734152c99b9d11a1564aeb6bfc497dd0ea`, commit unique sur `4239f2f9`, non poussé.
- Arbre : `/home/user/project-os-desktop/.claude/worktrees/agent-a1d368c51bf0ee80c` (HEAD détachée).

## Fichiers (4 ; +236, −7)

1. `src/backend/modules/providers/service.ts`, dans `run()` seulement (+11). Avant `prepare`, si `p.sourceItemId` est donné, le code appelle `this.s.proposals.assertCitableSource(p.projectId, p.sourceItemId)`.
   - Seule exception : l'appel imbriqué de l'extraction, `callInfo().method === 'recordings.extractActions' && depth > 0`.
   - `recordingGuard.defer` n'est jamais consulté (correction m8).
2. `src/renderer/features/providers/AssistantsTab.tsx` : l'indice reprend la phrase de la fiche, suivie de la phrase sur les notes générales.
3. `tests/integration/acces-rattachement-envoi.test.ts` (nouveau) : 7 cas. Le fournisseur simulé compte les requêtes `/chat/completions`.
   - 3 rouges : Direct + Copil ; source inconnue et source d'un autre projet ; cas m8, où Ext2 appelle `providers.run` direct avec `recordingGuard{defer:true}` réel et la source Copil.
   - 4 gardes : Direct sans source ; Rédac (écrit le type réunion) + Copil, propositions rattachées puis action produite par Copil ; Obs avec `providers.preview` sur la connexion réelle et sur une connexion inconnue ; extraction en équipe par Ext2, brouillons créés.
4. `tests/integration/acces-rattachement-reunion.test.ts` (essai d'E2, accord de la coordination) : le cas « Direct, source Copil » attend désormais `FORBIDDEN` (`SOURCE_REFUSED`, `{reason:'proposal_source'}`) et zéro requête au fournisseur simulé. Un commentaire dit qu'E2-b avance le refus avant l'envoi.

Aucun contrat, aucune migration.

## Commandes et résultats

- Avant l'adaptation d'E2 :
  - `npx vitest run tests/integration/acces-rattachement* tests/**/providers*` : 150/151 sur 17 fichiers. Le seul échec était le cas d'E2, adapté ensuite.
  - `npm run lint:boundaries` : « conformes ».
  - `npm run lint:overlaps` : « aucun chevauchement trouvé ».
- Après l'adaptation :
  - `npx vitest run tests/integration/acces-rattachement-reunion.test.ts tests/integration/acces-rattachement-envoi.test.ts tests/unit/controle-chevauchements-portee.test.ts` : 31/32. L'échec est un dépassement de délai de `controle-chevauchements-portee` (23 s) pendant que les trois fichiers tournent ensemble.
  - `controle-chevauchements-portee` seul : 4/4. Les deux essais d'accès sont verts : 21 + 7.
  - `npm run typecheck` : sortie 0 avant et après l'adaptation.
- `node scripts/build.mjs` puis `node scripts/run-e2e.mjs tests/e2e/providers-meeting-source.spec.ts tests/e2e/providers.spec.ts` : 2/2.
- Qualité : `node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts tests/qualite/parcours3-reunion-assistee.spec.ts` : 3/3 (parcours 3, garde QA-04, témoin API avec `sourceItemId`).
- Suite complète `TMPDIR=/dev/shm/e2b/tmp npx vitest run --maxWorkers=3`, lancée avant l'adaptation d'E2 : 507 fichiers ; 12 échecs, 5372 réussis, 5 échecs attendus, 139 ignorés. Les 12 échecs :
  - 10 d'environnement connus : documents-one ×4, extensions-x3-securite ×2, extensions-x3 (files.choose) ×1, formats-pieces ×2, formats-matrix ×1.
  - 1 dépassement de délai sous charge : `controle-chevauchements-portee`, qui passe seul.
  - 1 cas d'E2, adapté depuis et vert. La suite complète n'a pas été relancée après cette adaptation.

## Mutations (essai `acces-rattachement-envoi`)

| Mutation | Résultat | Cas rouges |
|---|---|---|
| Tête (bloc retiré, E2 seule) | 3 rouges, 4/7 | Copil : « Appel accepté » ; inconnue : `NOT_FOUND` au lieu de `FORBIDDEN` ; m8 : « Appel accepté » |
| Contrôle placé après `prepare` | 6/7 | Source inconnue : `NOT_FOUND` au lieu de `FORBIDDEN` |
| Exception retirée | 6/7 | Garde de l'extraction : `PosError` « La source indiquée n'existe pas… » |
| Exception reconnue par `defer` (`const extraction = !!p.recordingGuard?.defer`) | 6/7 | Cas m8 : « Appel accepté : un refus était attendu. » |

Après les mutations, le fichier est restauré (`cmp` identique) et l'essai repasse à 7/7. Les sorties sont dans `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/mut/` (`*.out`, `*.diff`).

## Lignes proposées

- Journal des contrats : aucun contrat.
- STATUS UC-08 : « E2-b (`8c915873`) : refus `FORBIDDEN` avant l'envoi d'un appel direct à l'assistant avec une réunion source non citable (règle 3 d'E2 avant `prepare`, aucune requête) ; exception de l'extraction reconnue par la méthode de premier niveau de l'opération, jamais par `defer` ; construite, à relire. »

## Limites

- L'aperçu (`providers.preview`) garde les réponses de `prepare`. Il ne dit pas si le compte peut citer la réunion (limite prévue par la fiche).
- Le refus se fait avant la vérification de l'empreinte : avec une source non citable, une empreinte fausse donne `FORBIDDEN`, pas `CONFLICT`.
- L'exception couvre tout envoi imbriqué sous `recordings.extractActions`, différé ou non. En mode individuel, la règle 3 accorde toujours. En équipe, l'extraction diffère toujours.
- Le cas « jamais au rejeu reçu » n'est pas essayé : `providers.run` n'est pas capté, donc jamais rejoué. Il est couvert par `attachmentCheckedHere`.
- `controle-chevauchements-portee` dépasse son délai de 20 s sous charge parallèle, indépendamment de cette tranche.
