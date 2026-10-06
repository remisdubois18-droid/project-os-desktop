# Charte neutre — appliquée (U2)

- Chantier U — Ergonomie, version 3, 2026-10-06 (version 2 : 2026-10-05, précisions MC69-UA-18).
- **Statut : appliquée, présentée au propriétaire.** Décision Q-22 du propriétaire (2026-10-06 13:47Z,
  `docs/coordination/reponses/REP-20261006-1347-R-50-Q22.md`) : « sur le style et charte graphique je n'ai rien pour le
  moment je te laisse carte blanche afin de me proposer le meilleur résultat visuel ». Choix de U (réversible, R-42),
  appliqué par les jetons nommés de `styles.css` ; captures avant et après : `2026-10-06-charte-appliquee/`. Le
  propriétaire peut demander un changement.
- **Choix retenu** : la **barre latérale sombre de l'option A** et le **bleu sobre de l'option B** (#2b5797). La barre
  sombre sépare nettement la navigation du contenu et porte bien les icônes ; le bleu plus posé donne un aspect calme
  aux boutons et aux liens, avec un meilleur contraste (7,2 : 1 au lieu de 5,8 : 1).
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

## 2. Couleurs appliquées

Jetons nommés dans `styles.css` (`:root`) ; la barre latérale n'a plus aucune couleur écrite en dur. Les 14 couleurs
écrites en dur des feuilles de modules (autres chantiers) restent à reprendre par leurs responsables.

| Jeton | Valeur | Usage | Contraste vérifié |
|---|---|---|---|
| `--text` | #1c2330 | texte principal | 15,8 : 1 sur blanc |
| `--text-2` | #4a5465 | texte secondaire | 7,6 : 1 sur blanc |
| `--muted` | #5f6b7c | aides, dates | 5,0 : 1 sur `--bg`, 5,4 : 1 sur blanc |
| `--primary` (**changé**) | #2b5797 (option B ; avant #1f5fd1) | boutons principaux, liens, focus | 7,21 : 1 (texte blanc sur bleu, et bleu sur blanc) ; 6,67 : 1 sur `--bg` |
| `--primary-hover` / `--primary-soft` (**changés**) | #234a80 / #e6edf7 | survol ; fonds doux | 8,89 : 1 (blanc sur survol) ; 6,12 : 1 (`--primary` sur `--primary-soft`) |
| `--danger` / `--danger-soft` | #b42318 / #fdecea | erreurs, retard | 5,75 : 1 sur son fond clair ; 6,57 : 1 sur blanc |
| `--warning` / `--warning-soft` | #9a5b00 / #fff4e0 | avertissements | 4,98 : 1 sur son fond clair ; 5,43 : 1 sur blanc |
| `--success` / `--success-soft` | #17703a / #e6f4ea | succès | 5,41 : 1 sur son fond clair ; 6,15 : 1 sur blanc |
| `--info` / `--info-soft` (**changés**) | #2b5797 / #e6edf7 | information (même bleu que `--primary`) | 6,12 : 1 sur son fond clair ; 7,21 : 1 sur blanc |
| `--sidebar-bg` | #1b2433 | fond de la barre latérale | — |
| `--sidebar-text` | #e6e9ef | entrées principales de la barre | 12,82 : 1 |
| `--sidebar-subtext` | #c3cad6 | sous-entrées (projets) | 9,46 : 1 ; 6,64 : 1 sur l'entrée ouverte |
| `--sidebar-muted` | #9aa6b8 | libellés de groupe, « Espace » | 6,33 : 1 |
| `--sidebar-hover` / `--sidebar-active` | #273246 / #2f3d55 | survol ; entrée ouverte | texte de la barre sur survol 10,59 : 1 ; blanc sur entrée ouverte 10,94 : 1 |
| `--sidebar-active-text` | #ffffff | texte de l'entrée ouverte | 10,94 : 1 sur `--sidebar-active` |
| `--sidebar-accent` | #9cc0ff | repère de l'entrée ouverte (trait à gauche), « Nouveau » | 5,94 : 1 sur l'entrée ouverte |
| `--sidebar-border` | #334055 | séparateurs de la barre | — |
| `--sidebar-link` | #b9cdf5 | liens du pied de la barre | 9,74 : 1 |
| `--sidebar-focus` | #9cc0ff | contour de focus sur la barre | 8,46 : 1 (constat 45, U1) |

Contrastes calculés avec la formule WCAG 2.2 (luminance relative), tous au-dessus des seuils du §1 (texte ≥ 4,5 : 1,
contours et focus ≥ 3 : 1) ; recalculés depuis les jetons par l'essai `tests/unit/ux-charte-contrastes.test.ts`
(MC86-U-4) ; non mesurés sous Windows.

**Barre latérale** (MC86-COORD-1) : 256 px (au lieu de 240), marges resserrées, barre de défilement fine, entrées
principales en 12,6 px (0,9 rem ; au-dessus du minimum de 12 px), écart icône-libellé de 6 px : les libellés courants
tiennent sur une ligne (essai `tests/e2e/ux-charte-captures.spec.ts`, police de substitution DejaVu Sans, plus large que
« Segoe UI »). Une barre de 280 px réduisait trop la zone de contenu : un essai d'un autre chantier
(`extensions-applied.spec.ts`, ligne de tableau entièrement visible) échouait (256 et 248 px : réussi).

Options présentées le 2026-10-05 (captures `2026-10-05-charte/`) : A (base actuelle rangée) et B (barre claire, bleu
#2b5797). Retenu : barre de A, bleu de B (voir l'en-tête).

## 3. Espacements (jetons déclarés dans `styles.css`)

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

## 6. Icônes (décision Q-22 : « en plus du texte […] ne pas surcharger le menu et les pages »)

Bibliothèque `lucide-react` 1.52.0 (licence ISC ; icônes dérivées de Feather, MIT), retenue avec Q-23 et ajoutée par la
coordination. Un seul fichier la lit : `src/renderer/components/icons.tsx` (import par noms ; contrôle des frontières et
contrôle après regroupement). Règles appliquées :

1. une icône par **entrée principale** du menu (entrées du cadre et rubriques) ; aucune sur les sous-entrées (projets)
   ni dans les lignes de tableau ; une rubrique d'un module sans icône déclarée reçoit un repère neutre (cercle) ;
2. dans les pages : seulement là où l'icône **double un mot** : états vides (« Aucun … »), bandeau d'erreur,
   notifications ; aucune icône sur les titres pour l'instant, ni sur les cartes ou les boutons ;
3. une famille, un trait (1,75), deux tailles (16 et 20 px), couleur du texte ; couleur d'état seulement quand l'icône
   double un mot d'état (erreur, succès, information) ;
4. `aria-hidden` : le texte reste le nom accessible (essais `tests/unit-web/ux-icones.test.ts`,
   `tests/e2e/ux-charte-captures.spec.ts`) ;
5. toute icône employée est déclarée dans `icons.tsx`.

## 7. Questions du 2026-10-05 — réponses

1. Option A ou B : **carte blanche** (Q-22) ; retenu : barre de A, bleu de B.
2. Nom affiché : « Project OS » reste le nom affiché [H].
3. Icônes dans le menu : **oui**, en plus du texte, sans surcharge (Q-22).
