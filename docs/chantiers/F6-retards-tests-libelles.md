# F6 — Essais et libellés en retard après P1a et COM-1a

- **Branche** : `claude/f6-retards-tests-libelles` (depuis `claude/scr-integration`)
- **UC** : UC-36, UC-23
- **État** : terminé le 2026-10-25 (4/4 corrections, aucun changement de comportement du produit) — lancé par ORCH (vague 14)
- **Source** : `docs/chantiers/P1a-fix-essais-acces.md` (demandes au coordinateur) et `docs/chantiers/COM-1a-communications.md` (demandes 1 et 2)
- **Estimation** [H] : 1-2 h d'agent.

## Mission

Quatre corrections de retard, sans toucher au comportement du produit. (1) `tests/integration/sec2f-nom-projet-liste.test.ts` : 2 essais en échec depuis P1a (RC-16 : `projects.list` est permise à tout compte actif ; `decision.ts:239-246`). Essai « compte qui ne liste pas le projet » : sortir **Tia** (lit les actions d'Alpha sans la capacité `projects.list` ; `projects.list` lui rend Alpha, nom montré, la règle SEC-9 « nom montré ⟺ listé » tient) de la liste des comptes masqués et la placer avec Ivy/Kim ; essai « fiche lue sans Lister les projets » (Quinn) : attendre `listed: true`. Les cinq autres comptes masqués (Ole, Ned, Dee, Rob, Pia) restent à `[false, false]` : n'affaiblis rien. Vérifie par sonde, avant de modifier, que ce diagnostic de P1a-fix est exact. (2) e2e `tests/e2e/access.spec.ts` et `tests/e2e/uc08-lecture-limitee.spec.ts` : rejoue-les (`node scripts/build.mjs` d'abord) ; s'ils échouent parce que le refus de « Créer un projet » / « Lister les projets » est levé par RC-16, adapte-les en gardant les refus de fiche, d'objets et d'historique. (3) Libellés du journal pour `entityKind: 'communication'` (actions `communications.created/updated/archived/restored`) dans `src/renderer/features/history/JournalPage.tsx` et `src/backend/modules/backup/audit.ts` (suggestion « Communication », comme `finance_capacity: 'Capacité'`) ; les règles du Journal recopiées dans `access/service.ts` (HIST) et `backup/audit.ts` se modifient ensemble : vérifie que l'essai `acces-historique-lecture` les compare toujours. (4) `docs/guide/README.md` : ajouter la ligne `| 15 | [Communications](15-communications.md) | UC-23 à UC-25, UC-32 |` ; `node docs/guide/verifier-guide.mjs` (le commit de référence de STATUS.md peut échouer pour une raison ancienne : dis-le sans le corriger). Lance ensuite les essais touchés.



## Fichiers attribués (seuls modifiables)

- `tests/integration/sec2f-nom-projet-liste.test.ts`
- `tests/e2e/access.spec.ts` (uniquement l'adaptation à RC-16 : refus de « Créer un projet » / « Lister les projets » levé ; passage accordé le 2026-10-25 par ORCH, P-6 ; QA terminé, aucun commit non intégré sur ce fichier)
- `tests/e2e/uc08-lecture-limitee.spec.ts`
- `src/renderer/features/history/JournalPage.tsx` (uniquement le libellé `communication` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/modules/backup/audit.ts` (uniquement le libellé `communication`, avec les règles du Journal inchangées ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/guide/README.md` (uniquement la ligne 15 ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/F6-retards-tests-libelles.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A). P1a, P1a-fix, COM-1a, P3a, P4a, P8a sont intégrées dans `claude/scr-integration` ; P3b, P8b, P4B sont en cours et partagent `catalog.ts`, `recovery-fields.ts`, `CONTRACTS.md`, `migrations-frozen.test.ts` : ajouts seulement, la coordination résout les conflits d'ajout.

2026-10-25 — Session F6. (1) Sonde avant modification, sur le scénario « ne liste pas » : Ole, Ned, Dee, Rob, Pia → `[listed, opens]` = `[false, false]`, nom « (projet non visible) » ; Tia → `[true, false]`, nom « Alpha SECRET-PNAME ». Diagnostic de P1a-fix exact. `sec2f-nom-projet-liste.test.ts` : Tia déplacée avec Ivy/Kim (listée, nom montré, fiche refusée) ; Quinn attend `listed: true` ; les cinq autres restent à `[false, false]`. 7/7.

2026-10-25 — (2) e2e rejoués après `node scripts/build.mjs` : tous deux en échec comme prévu (RC-16). `access.spec.ts` : Bob crée désormais son projet (accordé) ; le refus expliqué et tracé au Journal porte sur `items.delete` d'Alpha (Bob n'y a que « Créer un objet »), obtenu par le pont ; tableau des permissions : `projects.create` accordée, `items.delete` accordée seulement sur le projet de Bob. `uc08-lecture-limitee.spec.ts` : plus de message de liste refusée (Carla, Gil), Alpha absent de la liste de Gil, aucun refus inscrit pendant le parcours. Refus de fiche, d'objets et d'historique conservés. 2/2.

2026-10-25 — (3) Libellé `communication: 'Communication'` dans `JournalPage.tsx` et `backup/audit.ts` (règles du Journal inchangées ; `acces-historique-lecture` passe). (4) Ligne 15 dans `docs/guide/README.md` ; `verifier-guide.mjs` échoue toujours pour une raison ancienne (commit de référence `afef7f9` inconnu de git ; « commit de référence de STATUS.md absent » pour 03 et 15 ; écarts d'états UC-28/30/31) : 13 lignes de sortie avant et après, non corrigé.

2026-10-25 — Vérifié : `npm run typecheck` et `lint:boundaries` propres ; essais touchés (8 fichiers, 56 essais) passent.

## Demandes au coordinateur

(aucune)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
