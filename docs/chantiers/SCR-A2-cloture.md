# SCR-A2 — Clôture de réunion : contrôles et génération automatique du brouillon

- **Branche** : `claude/scr-a2-cloture` (depuis `claude/scr-integration` après fusion de SCR-A4 et SCR-A1b)
- **UC** : UC-30, UC-31, UC-32
- **État** : actif — lancé le 2026-10-25 par ORCH
- **Source** : `docs/revue/ESSAI_SEANCE_CR_2026-10-25.md` points 2 et 3 (A2, A7) ; première version FPD : contrôles à la clôture + compte rendu généré à la clôture.
- **Estimation** [H] : 90-160 lignes, 2-3 h.

## Mission

Décisions du propriétaire (2026-10-25) : le compte rendu **se génère tout seul à la clôture, en brouillon** ; l'humain valide ensuite le contenu (publication déjà existante, avec le refus de SCR-A4 si les données ont changé).

1. **Présences non qualifiées** : participants dont la présence est « inconnue » (`attendance` unknown, `src/core/meetings/minutes.ts:64-70`, table propre au module réunions) bloquent le passage à « tenue », avec la liste des noms dans le message ; dérogation motivée possible comme pour les autres contrôles de transition.
2. **Décisions non finalisées, actions sans responsable ou échéance, réserves bloquantes ouvertes** : **aucun code** — ce sont des conditions `linked` de la méthode (SCR-A1) ; ajoute seulement un essai d'intégration qui configure ces conditions sur une méthode d'essai (types action/décision/réserve génériques, aucun contenu DSI) et prouve refus puis acceptation à la clôture. Ne code aucune règle métier de Exempleville.
3. **Génération à la clôture** : après le passage réussi à « tenue », appeler la génération existante du brouillon (`generateMinutes`, avec l'empreinte de SCR-A4). Le brouillon est marqué brouillon ; un échec de génération ne bloque pas la clôture mais est visible (message et possibilité de relancer par le bouton existant) ; une seule génération par clôture (pas de doublon si la transition est rejouée ou synchronisée entre postes).
4. Écran : afficher les contrôles qui bloquent (liste lisible) et le brouillon généré dans `SessionPanel.tsx` / `MinutesPanel.tsx` (texte minimal).

Hors périmètre : export en fichier (SCR-A5), pack de méthode DSI.

## Fichiers attribués (seuls modifiables)

- `src/backend/modules/meetings/service.ts` (fonction de passage à « tenue » / clôture et son appel à la génération uniquement)
- `src/backend/modules/meetings/index.ts`
- `src/core/meetings/closure.ts`
- `src/renderer/features/meetings/SessionPanel.tsx`
- `src/renderer/features/meetings/MinutesPanel.tsx`
- `tests/unit/meetings-closure.test.ts`
- `tests/integration/scr-a2-cloture.test.ts`
- `docs/chantiers/SCR-A2-cloture.md`

## Journal

2026-10-25 — Fiche lancée par ORCH (moment A : aucun bloquant, SCR-A4 et SCR-A1b intégrées dans claude/scr-integration, vérifiées : typecheck, lint:boundaries, 110 essais ciblés).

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
