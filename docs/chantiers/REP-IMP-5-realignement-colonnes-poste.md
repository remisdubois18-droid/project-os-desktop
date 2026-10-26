# REP-IMP-5 — Réalignement : colonnes propres au poste remises à NULL face à un point ancien, et chemin du fichier source de ses propres lots conservé

- **Branche** : `claude/rep-imp-replication-imports-5` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-06, UC-42
- **État** : lancé le 2026-10-26 par ORCH (vague 26)
- **Source** : demande au coordinateur 1 de `docs/chantiers/REP-IMP-4-droit-et-fichier-source.md` (REP-IMP-4 fusionné, `types.ts` et `sync-portees-coordination.test.ts` ratifiés par ORCH) ; essai `it.fails` « point plus ancien : le réalignement… » de `tests/integration/sync-etat-reduit-fichiers-objets.test.ts`
- **Estimation** [H] : 1,5 à 4 $ ; arrêt à 6 $.

## Mission

REP-IMP-4 déclare `import_batches.stored_path` comme colonne **propre au poste** (`replication.stationColumns`) : le chemin du fichier source d'un lot est remis à NULL dans l'état initial, l'espace rejoint et l'état réduit servi, et le dossier `files/imports` ne voyage plus. La session a laissé **deux manques dans le réalignement** (`src/backend/modules/sync/realign.ts`, non touché par elle) :

1. **Point d'avant REP-IMP-4** : face à un point qui sert encore `stored_path` renseigné, le réalignement échoue à la réouverture (« fichier conservé référencé par la base absent » ; données d'origine conservées, donc pas de perte, mais le réalignement est refusé). Correction : appeler `nullStationColumns(db, modules, present)` (`src/backend/modules/sync/station.ts`) sur la copie préparée du réalignement, au même endroit que le retrait des dossiers propres au poste. Passe l'essai `it.fails` « point plus ancien : le réalignement… » en `it` (rouge d'abord : il est « attendu en échec » sur la base).
2. **Point à jour** : le poste réaligné **perd le chemin du fichier de ses propres lots** (le fichier reste sur disque, mais le lot ne le désigne plus : le détail du lot ne peut plus rouvrir son fichier d'origine). Correction : le réalignement doit **reporter** le `stored_path` d'origine pour les lots du poste (le même mécanisme que « historique propre au poste reporté » / « tables propres filtrées par projet » de `realign.ts` ; lis-le d'abord), sans jamais envoyer ce chemin au point. Essai deux postes rouge d'abord : A importe (chemin conservé), perd puis regagne un projet → réalignement, le lot de A désigne toujours son fichier, et le point/B n'ont toujours `stored_path` nul.

**Arrêts obligatoires** : une migration, un changement du format de `sync_ops` ou d'un contrat partagé devient nécessaire ; plus de 6 $. Si le correctif 2 n'est pas faisable proprement dans `realign.ts`, livre le 1, consigne la raison du 2 et garde la limite écrite au guide.

**Hors mission** : tout autre fichier de `sync/`, `integrity.ts`, `dispatcher.ts`, les droits, les autres défauts de la revue.

**Première étape** : lis `REP-IMP-4-droit-et-fichier-source.md` (journal I, demandes 1 et 2), `realign.ts`, `station.ts` (`nullStationColumns`, dossiers propres), l'essai `sync-etat-reduit-fichiers-objets.test.ts` et `sync-realign.test.ts` (montage).

**Preuve exigée** : essais rouges d'abord puis verts ; `npx vitest run tests/integration/sync tests/unit/sync-fichiers-objets tests/integration/imports tests/integration/dossier-partage tests/integration/documents-dossier tests/unit/migrations-frozen tests/unit/capture-declarations tests/unit/recovery-fields-inventory` ; `typecheck`, `lint:boundaries`. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/sync/realign.ts` (uniquement l'appel de `nullStationColumns` et le report du `stored_path` des lots du poste ; zone SD, passage accordé le 2026-10-26 par ORCH, P-6)
- `tests/integration/sync-etat-reduit-fichiers-objets.test.ts`, `tests/integration/sync-realign.test.ts` (uniquement ces cas)
- `docs/guide/10-import.md` (uniquement la limite sur le chemin du fichier source après réalignement), `docs/chantiers/REP-IMP-4-droit-et-fichier-source.md` (une ligne), `docs/chantiers/REP-IMP-5-realignement-colonnes-poste.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B) après la fusion de REP-IMP-4 (1,44 $).

2026-10-26 — Essais rouges : `it.fails` « point plus ancien : le réalignement… » converti en `it` (rouge : réouverture refusée) ; nouvel essai « point à jour » (Bob importe dans Alpha, perd Beta, réalignement : `stored_path` de son lot nul, rouge).
2026-10-26 — Correctif dans `realign.ts` (étape 8 b) : `nullStationColumns` sur la copie préparée, puis report du `stored_path` d'origine des lignes présentes dont le fichier existe encore sur le poste (chemin sûr sous `files/`), sans écriture au journal ni envoi au point. Essais verts ; commande de la fiche : 69 fichiers verts, 755 essais, 5 `expected fail` préexistants ; `typecheck`, `lint:boundaries` conformes. Guide mis à jour. Une relecture de diff faite.

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** : typecheck, lint des frontières, essais ciblés que tu ajoutes ou touches et essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » et continue sans.
- Aucune règle de sécurité n'est affaiblie. Aucun code Exempleville/DSI dans le noyau. Messages en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
