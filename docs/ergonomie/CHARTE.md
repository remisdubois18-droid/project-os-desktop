# Charte neutre — proposition (U2)

- Chantier U — Ergonomie, version 2, 2026-10-05 (précisions MC69-UA-18).
- **Statut : proposition, non appliquée.** Décision R-50 Q7 du propriétaire : « Charte neutre à proposer ». La
  coordination la présente au propriétaire avant toute application. Les **jetons techniques** (espacements, tailles,
  couleurs de la barre latérale nommées) peuvent être ajoutés à `styles.css` sans changer l'apparence ; ils ne changent
  rien à l'écran tant que la charte n'est pas validée.
- Aucune identité d'organisation : nom provisoire « Project OS », aucune couleur ni logo d'une collectivité. Une charte
  d'organisation pourra venir plus tard comme réglage, jamais codée dans le noyau.
- Contrastes calculés (formule WCAG 2.2) ; **non mesurés sous Windows** (rendu des polices différent).

## 1. Principes

1. Garder la base actuelle, jugée saine par l'audit (contrastes corrects, composants communs suivis) : la charte
   **range** plus qu'elle ne change.
2. Une couleur principale (bleu), des couleurs d'état (danger, avertissement, succès, information), des gris. Aucune
   couleur seule pour porter une information (toujours un mot : « En retard », « Bloquée »).
3. Texte jamais sous 12 px ; contraste du texte ≥ 4,5 : 1, des contours et du focus ≥ 3 : 1.
4. Un seul bouton principal par zone.

## 2. Couleurs proposées

Valeurs actuelles gardées sauf mention ; elles deviennent des jetons nommés (aujourd'hui, la barre latérale et 14
couleurs des feuilles de modules sont écrites en dur).

| Jeton | Valeur | Usage | Contraste vérifié |
|---|---|---|---|
| `--text` | #1c2330 | texte principal | 15,8 : 1 sur blanc |
| `--text-2` | #4a5465 | texte secondaire | 7,6 : 1 sur blanc |
| `--muted` | #5f6b7c | aides, dates | 5,0 : 1 sur `--bg`, 5,4 : 1 sur blanc |
| `--primary` | #1f5fd1 | boutons principaux, liens | 5,8 : 1 (texte blanc sur bleu) |
| `--danger` / `--danger-soft` | #b42318 / #fdecea | erreurs, retard | 5,75 : 1 sur son fond clair ; 6,57 : 1 sur blanc |
| `--warning` / `--warning-soft` | #9a5b00 / #fff4e0 | avertissements | 4,98 : 1 sur son fond clair ; 5,43 : 1 sur blanc |
| `--success` / `--success-soft` | #17703a / #e6f4ea | succès | 5,41 : 1 sur son fond clair ; 6,15 : 1 sur blanc |
| `--info` / `--info-soft` | #1d4ed8 / #e7eefc | information | 5,75 : 1 sur son fond clair ; 6,70 : 1 sur blanc |
| `--sidebar-bg` (nouveau nom) | #1d2533 | fond de la barre latérale | — |
| `--sidebar-text` (nouveau nom) | #e6e9ef | entrées principales de la barre | 12,65 : 1 |
| `--sidebar-subtext` (nouveau nom) | #c3cad6 | sous-entrées (projets) | 9,3 : 1 |
| `--sidebar-muted` (nouveau nom) | #9aa6b8 | libellés de groupe | 6,2 : 1 |
| `--sidebar-focus` (**changé**) | #9cc0ff | contour de focus sur la barre | 8,35 : 1 (au lieu de 2,65 : 1, constat 45 ; appliqué dès U1 au titre de R10, gain rapide accepté en Q0) |

**Variante à présenter** (option B, plus sobre) : barre latérale claire (#ffffff, texte #1f2937, 14,7 : 1) et bleu
principal plus foncé #2b5797 (7,2 : 1). Elle change l'aspect général ; à montrer avec captures avant choix.

## 3. Espacements (jetons techniques, sans effet visuel immédiat)

`--space-1` 4 px · `--space-2` 8 px · `--space-3` 12 px · `--space-4` 16 px · `--space-5` 24 px · `--space-6` 32 px
(21 valeurs différentes aujourd'hui, audit §5.2). Les écrans de U passent à ces jetons au fil des lots U3 à U5.

## 4. Typographie

| Jeton | Taille (base 14 px) | Usage |
|---|---|---|
| `--text-sm` | 12 px (0,86 rem) | aides, badges, dates — **minimum** (appliqué dès U1 dans `styles.css`) |
| `--text-base` | 14 px | texte courant |
| `--text-lg` | 16 px | titres de carte |
| `--text-xl` | 20 px | titres de section |
| `--text-2xl` | 24 px | titre de page |

Police : celle du système (« Segoe UI » sous Windows, repli `system-ui`) ; aucune police à distribuer, donc aucune
licence de police à revoir.

## 5. Composants à ajouter dans `components/` (par ajouts, exports existants inchangés)

- `PageHeader` (titre, une phrase, une action principale) ;
- `ConfirmDialog` (remplace à terme les `window.confirm` des écrans de U ; les autres écrans sur demande) ;
- `Menu` (fait en U1 : `components/Menu.tsx`) ;
- `OverdueTag` (fait en U1 : `components/overdue.tsx`) ;
- `HelpDisclosure` (« En savoir plus », « Comment est-ce calculé ? », « Détails techniques ») ;
- `plural()` (fait en U1 : `components/text.ts`).

## 6. Icônes

Aucune icône aujourd'hui. Si le propriétaire en veut, une bibliothèque sous licence permissive (MIT ou ISC) sera
proposée **avec sa revue de licence** avant tout ajout ; rien n'est ajouté par cette proposition.

## 7. Questions pour le propriétaire (présentées par la coordination)

1. Option A (base actuelle rangée) ou option B (barre claire, bleu plus foncé) ?
2. Garder « Project OS » comme nom affiché en attendant le nom définitif ?
3. Icônes dans le menu : oui ou non ?
