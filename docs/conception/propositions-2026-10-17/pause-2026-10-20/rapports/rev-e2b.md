**Verdict : approuvée** : aucun bloquant, aucun majeur, 4 mineurs.
Objet : `8c915873` (E2-b, UC-08 M3), sur `4239f2f9`. Sondes faites dans un arbre détaché sous /dev/shm, retiré à la fin. L'arbre du constructeur et le dépôt principal n'ont pas été touchés.

## Résultats vérifiés (rejoués)
- Essais ciblés :
  - `acces-rattachement-envoi` et `acces-rattachement-reunion` : 28/28.
  - 18 autres fichiers qui appellent `providers.run`, `extractActions` ou `sourceItemId` : 268/268.
  - e2e `providers-meeting-source` et `providers` : 2/2, après `scripts/build.mjs`.
- `npm run typecheck` : sortie 0. `lint:boundaries` : « conformes ». `lint:overlaps` : « aucun chevauchement trouvé ».
- Tests rouges et gardes : avec le `service.ts` de `4239f2f9`, les 3 rouges échouent et les 4 gardes passent. Le classement est confirmé.
- Contournements cherchés, sans résultat :
  - `callInfo` n'est posé que par le dispatcher (`runInCall`). `runAsServiceOperation` ne change ni `method` ni `depth`. Une opération terminée rend `method: null`.
  - `providers.run` n'a qu'un point d'entrée, son gestionnaire. Les extensions et l'IPC appellent l'API sans l'imbriquer dans `extractActions`.
  - Dans l'extraction, `sourceItemId` vient de `t.meeting_id` (transcription en base), jamais d'un paramètre du client.
  - Sonde S4 : `providers.run` imbriqué sous une autre méthode de premier niveau (gestionnaire remplacé) est refusé, `FORBIDDEN`, aucune requête.
  - Sonde S5 : un rejeu reçu de `providers.run` est refusé (« Opération non rejouable (declared) »). `assertCitableSource` ne contrôle de toute façon jamais au rejeu reçu.
- Oracle : sonde S1 avec un compte qui ne lit pas les réunions.
  - Réunion cachée du projet, source inconnue, réunion d'un autre projet : réponse brute identique (`FORBIDDEN`, même message, `{reason:'proposal_source'}`).
  - Aucune requête au fournisseur. Le nombre de lignes de toutes les tables est inchangé.
- Pas de régression trouvée :
  - mode individuel avec réunion source : envoyé et rattaché (S2) ;
  - administratrice en équipe : rattaché (S3) ;
  - extraction en équipe : brouillons créés.
  - Le refus anticipé suit la décision de la création : `decideServiceWrite` ne lit `operationKind` que pour le libellé, et le compte est le même.
- Écart avec la fiche : aucun. Le code suit la règle m8 (`method === 'recordings.extractActions' && depth > 0`), l'indice reprend la phrase de la fiche, et les mutations de la fiche sont faites.

## Mutations nouvelles (absentes du rapport du constructeur)
| Mutation | Résultat |
|---|---|
| M1 `extraction = info.depth > 0` (méthode ignorée) | **survit** à 7/7 et 21/21 ; seule ma sonde S4 la tue |
| M2 contrôle seulement si la source existe | tuée (source inconnue) |
| M3 exception aussi si `recordingGuard.transcriptId` appartient à la réunion source | tuée (cas m8) |
| M6 `exists` ajouté aux détails du refus (oracle) | tuée (5 cas) |
| M7 contrôle déplacé dans `prepare` (aperçu refusé) | tuée (7 cas, dont la garde Obs) |
| M8 règle 3 sautée dans l'opération « assistant » (`proposals.ts`) | tuée par le cas Gus d'E2 : l'adaptation d'E2 ne perd pas cette barrière |

## Défauts (mineurs)
1. **Fichier hors liste**. `tests/integration/acces-rattachement-reunion.test.ts` (E2, COORD) a été modifié, alors qu'il n'est pas dans les fichiers d'E2-b (fiche v16 l. 969-970, ni v17 l. 482-484).
   - Le changement est nécessaire et correct.
   - L'« accord de la coordination » n'est écrit nulle part dans le dépôt.
   - RO-2 prévoit aussi d'adapter ce fichier (v17 l. 657).
   - À inscrire au registre et à la fiche à l'intégration.
2. **Essai incapable d'échouer (M1)**. La moitié « méthode » de l'exception m8 n'est fixée par aucun essai.
   - M1 est équivalente aujourd'hui : aucun autre module n'imbrique `providers.run` (recherche dans `src`).
   - Ajouter un cas comme S4 : remplacer un gestionnaire (`registerHandlers`, `override`) qui appelle `providers.run` imbriqué avec Copil, et attendre `FORBIDDEN` sans requête.
3. **Commentaire inexact** (`service.ts` l. 824) : « ses propositions passent ensuite par la règle 3 (création ou publication) ».
   - La publication crée ses propositions avec `sourceId: null` (`recordings/shares.ts` l. 913) : aucune règle 3 et aucun rattachement.
   - Seule la création du mode individuel passe par la règle 3.
4. **Chaîne copiée** : `'recordings.extractActions'` est écrite en dur au lieu de `EXTRACTION_SEND.topLevelMethod` (`core/access/partial-write.ts` l. 94-97, règle 5 de RO-1). Si l'une change, la règle 5 de RO-1 et E2-b divergeront.

## Limites écrites (pas des défauts) et points ouverts
- **Oracle de l'aperçu**, limite de la fiche (l. 767-768). Sonde S6, compte Direct : réunion lisible → aperçu rendu ; source inconnue → `NOT_FOUND` ; réunion d'un autre projet non lisible → `VALIDATION`.
- **Refus non tracé**, comme la règle 3 d'E2, qui décide « à blanc ». M3 dit « tracée » : point ouvert de la fiche.
- **Chevauchement avec ap-T0p** : aucun conflit. La fusion simulée avec `origin/claude/chantier-ap-assistants` est propre.
  - T0p (v12.1) ne touche que des commentaires, `send` et `runLedger`. Ses numéros de ligne après l. 818 se décalent de +11 (1173 → 1184, 1210 → 1221).
  - Depuis AP v12, c'est T3 (et non plus T0p, comme le dit le brouillon v17 l. 492) qui change `run()` et `prepare`. T3 devra garder ce contrôle en tête de `run()` et rejouer `acces-rattachement-envoi`.
- Sondes et sorties des mutations : `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/rev-e2b-sondes.test.ts` et `/tmp/claude-0/-home-user-project-os-desktop/7ce8c1c8-8b01-572d-afee-6538344bbc7f/scratchpad/rev-e2b-mut/`.
