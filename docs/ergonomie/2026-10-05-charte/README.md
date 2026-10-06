# Charte neutre — captures des options A et B (à présenter au propriétaire)

> Historique. Charte appliquée le 2026-10-06 (décision Q-22, carte blanche) : `../2026-10-06-charte-appliquee/`.
> L'essai `ux-charte-captures.spec.ts` produit désormais les captures de la charte appliquée.

- Chantier U — Ergonomie, 2026-10-05 ; proposition `../CHARTE.md` (§2 et §7, question 1).
- Captures produites par l'essai `tests/e2e/ux-charte-captures.spec.ts` sur l'application construite (Linux, xvfb,
  1280 × 800, police de substitution DejaVu Sans) ; **non vérifié sous Windows**.
- **Rien n'est appliqué à l'application** : l'option B est injectée seulement dans la page de l'essai
  (`page.addStyleTag`), jamais dans `styles.css`. Données fictives (« Projet de démonstration »).

| Écran | Option A (base actuelle rangée) | Option B (barre claire, bleu #2b5797) |
|---|---|---|
| Projets | `captures/u2-charte-a-1-projets.png` | `captures/u2-charte-b-1-projets.png` |
| Tableau de bord d'un projet | `captures/u2-charte-a-2-tableau-de-bord.png` | `captures/u2-charte-b-2-tableau-de-bord.png` |
| Vue « Actions » | `captures/u2-charte-a-3-actions.png` | `captures/u2-charte-b-3-actions.png` |
| Fiche d'un élément | `captures/u2-charte-a-4-fiche.png` | `captures/u2-charte-b-4-fiche.png` |

Contrastes de l'option B (calcul WCAG) : texte de la barre #1f2937 sur blanc 14,7 : 1 ; bleu principal #2b5797,
texte blanc sur bleu 7,2 : 1 ; libellés secondaires #4a5465 sur blanc 7,6 : 1.
