# P3a — Rappel de bureau au lancement (retards, décisions attendues)

- **Branche** : `claude/p3a-rappels` (depuis `claude/scr-integration`)
- **UC** : UC-31, transversal
- **État** : livré sur la branche, à intégrer — 3 demandes au coordinateur ci-dessous (dont 1 essai existant qui échoue tant que son plafond n'est pas relevé)
- **Source** : `docs/revue/cadrages/CADRAGE_P3-RAPPELS.md` et contre-revue `REVUE_P3-RAPPELS.md` ; RC-14, RC-15
- **Estimation** [H] : 3-5 h d'agent.

## Mission

RC-14/RC-15. Au lancement, après ouverture d'un espace, si un élément est en retard ou une décision attendue (valeurs de `computeCockpit` via `loadMyWork`, aucune règle nouvelle, projets lisibles seulement), le shell appelle `shell.notifyDesktop {overdue, decisions}` (entiers bornés, aucun texte). Le processus principal compose « N éléments en retard, M décisions attendues » (nombres seulement), émet une `Notification` Électron, une fois par lancement ; clic = fenêtre au premier plan. Réglage « Rappels de bureau » dans `settings.json` (`.default(true)`, ancien fichier relu sans perte), jamais synchronisé. Notification non prise en charge : `{shown:false}`, dit à l'écran. Ni mail, ni service, ni planification, ni modification de `MyWorkPage.tsx`/`data.ts`. Preuve exigée : essai unitaire (texte, entiers, garde par lancement, ancien `settings.json`), essai du contrat/catalogue de droits, e2e Électron avec double injecté (retard → appel unique), typecheck, lint:boundaries. Dire : affichage OS non vérifié.

Décisions par défaut retenues (non bloquantes) : rappel une fois par lancement ; activé par défaut et désactivable ; pas de rappel quotidien en v1 (RC-15 : « au lancement »). P3b (liste à cocher) viendra après P1a. Fichiers partagés ci-dessous à modifier au minimum (ajouts), la coordination résout les conflits d'ajout avec COM-1a et P1a.

## Fichiers attribués (seuls modifiables)

- `src/main/desktop-reminders.ts`
- `src/renderer/shell/launch-reminder.ts`
- `tests/unit/reminder.test.ts`
- `tests/e2e/rappels.spec.ts`
- `src/main/main.ts` (uniquement l'appel du rappel ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/main/shell-handlers.ts` (uniquement le gestionnaire `shell.notifyDesktop` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/contracts/api/shell.ts` (uniquement la méthode `notifyDesktop` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/core/access/catalog.ts` (uniquement la ligne de `shell.notifyDesktop` ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/backend/app/settings.ts` (uniquement le réglage « Rappels de bureau » ; passage accordé le 2026-10-25 par ORCH, P-6)
- `src/renderer/shell/WorkspaceLayout.tsx` (uniquement un appel du déclencheur ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/CONTRACTS.md` (uniquement la ligne du journal ; passage accordé le 2026-10-25 par ORCH, P-6)
- `docs/chantiers/P3a-rappels.md`

## Journal

2026-10-25 — Fiche écrite par ORCH (moment A ; mission corrigée par la contre-revue indépendante). Passages accordés (P-6) sur les fichiers de chantiers à l'arrêt ou sans branche poussée ; P1a (en cours) partage `catalog.ts`, `CONTRACTS.md`, `migrations-frozen.test.ts` : sérialisation à l'intégration par la coordination.

2026-10-25 — P3a livré : contrat `shell.notifyDesktop` (entiers bornés), service `desktop-reminders.ts` (texte, garde par lancement, réglage), réglage `desktopReminders` (`.default(true)`), déclencheur du shell, ligne de catalogue, ligne du journal de contrat, essais unitaires (17) et e2e (3, double injecté). Affichage réel par le système non vérifié.

## Demandes au coordinateur

1. **`tests/unit/access.test.ts` (ligne 112)** : le plafond des méthodes « toujours permises » passe de 65 à 66 (`expect(always.length).toBeLessThanOrEqual(65)`) ; ajouter à son commentaire « 66 (P3a) : `shell.notifyDesktop`, rappel de bureau du poste, deux nombres bornés, aucune donnée de l'espace ». Fichier non attribué : **cet essai échoue sur cette seule assertion** tant que ce n'est pas fait (constaté : `expected 66 to be less than or equal to 65`). Alternative si la coordination refuse le relèvement : retirer la ligne du catalogue (alors la méthode serait soumise aux droits d'équipe, ce qui n'a pas de sens pour un rappel du poste).
2. **`docs/chantiers/controle/REGISTRE_RESPONSABILITES.md`** : inscrire `RAPPEL.notification-bureau` (fichiers : `src/main/desktop-reminders.ts`, `src/renderer/shell/launch-reminder.ts`).
3. **Interrupteur à l'écran** : le réglage `desktopReminders` existe dans `settings.json` (lu à chaque rappel) mais aucune méthode ni écran ne le modifie (`profile.*`/réglages du poste hors fichiers attribués). À décider : une méthode `profile.update` élargie ou un écran de réglages du poste.
4. **Collision de chargement avec « Mon travail »** : `loadMyWork` n'admet qu'un chargement actif (compteur de génération privé de `data.ts`). Le rappel attend 2,5 s et reprend une fois s'il est dépassé, mais sa lecture peut encore faire échouer un chargement de l'écran « Mon travail » en cours au même instant (l'écran afficherait une erreur jusqu'à sa relecture). Remède propre, chez le responsable de `data.ts` (IDENTITE) : un paramètre pour ne pas dépasser un chargement actif.

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 000 tests) : `npx tsc --noEmit` (ou le typecheck du dépôt), le lint, les essais ciblés que tu ajoutes ou touches, et les essais existants des fichiers modifiés.
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucun code Exempleville/DSI dans le noyau ; réserve, remarque, acteur = pack de méthode, hors de ce chantier. Les méthodes prêtes à l'emploi (empreintes figées) ne changent pas.
- Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation d'heures ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
