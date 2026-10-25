# SCR-P — Pack de méthode « réunions de projet » : brouillon à valider

- **Branche** : `claude/scr-p-pack-brouillon` (depuis `claude/scr-integration`)
- **UC** : UC-13, UC-30, UC-32
- **État** : livré en brouillon le 2026-10-25 (à valider par le propriétaire ; en attente d'intégration par ORCH)
- **Source** : décision du propriétaire (pack DSI facultatif à valider) ; `COMPARAISON_FPD_V19600_2026-10-25.md`
- **Estimation** [H] : 1,5-2,5 h

## Mission

Écrire, **comme proposition à valider par le propriétaire** (CLAUDE.md : la méthodologie DSI n'entre jamais dans le noyau, pack facultatif), un pack de méthode partageable (format de pack existant du Studio, voir `src/core/packs/format.ts` et l'export de pack) qui configure : types « Réserve » (états ouverte, bloquante, levée) et « Remarque » (champ acteur en liste de valeurs), « Décision » et « Action » s'ils manquent, un type de réunion avec sections `items` (réserves ouvertes, remarques par acteur), et les conditions de clôture de la première version (réserves bloquantes ouvertes, actions sans responsable ou échéance, décisions non finalisées) via la condition `linked`. Les catégories d'acteur proposées viennent de `docs/revue/COMPARAISON_FPD_V19600_2026-10-25.md` (demandeur, sponsor, DSI, RSSI, DPO, exploitation et support, avis divergent, hypothèse, information pour la phase suivante) : marque-les **« à valider »** dans le pack et dans une note `docs/packs/LISEZ-MOI.md`. Aucune règle Exempleville inventée, rien dans `src/`, pack **non inclus par défaut**. Essai d'intégration : importer le pack, créer une réunion, une réserve bloquante, vérifier clôture refusée puis acceptée et section du brouillon.

## Fichiers attribués (seuls modifiables)

- `docs/packs/**`
- `tests/integration/scr-p-pack.test.ts`
- `docs/chantiers/SCR-P-pack-brouillon.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A).
2026-10-25 — Lecture : fiche, comparaison FPD, essai séance/CR ; A1 (`linked`) et A3 (section `items`) déjà intégrées sur la base ; le lien réunion→objet est `meetings.agenda_item` (le champ `reference` n'est pas lu par les sections `items`).
2026-10-25 — Pack écrit (`docs/packs/reunions-projet-brouillon.pack.json`, construit par `construire()` dans l'essai) : Réserve, Remarque (acteur, 9 catégories), clôture `linked` x4, type de réunion `reunion_projet`. Tout marqué « à valider par le propriétaire ».
2026-10-25 — Note `docs/packs/LISEZ-MOI.md`. Essai `tests/integration/scr-p-pack.test.ts` : 4 verts (dérive, marquage « à valider », pack non inclus par défaut, import → clôture refusée puis acceptée → brouillon). `tsc` (node + web), `lint:boundaries`, `lint:overlaps` : OK. Rien dans `src/`.

## Demandes au coordinateur

- **Demande (noyau, SCR-A3)** : option générique d'une section `items` pour **grouper ou filtrer par valeur de champ** (ex. une section par acteur). Sans elle, les remarques sont listées par référence, l'acteur affiché sur chaque ligne. Non faite ici (hors fichiers attribués).

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
