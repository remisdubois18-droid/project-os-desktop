# Consigne de chantier — Vérifier les corrections déjà faites

Suite de l'audit complet du 21/12/2026. Chantier lancé par la coordination le 22/12/2026 (D-292 : un chantier = une conversation).

- Code du chantier : `verification-corrections` · contrôle prévu par `../README.md` (« audit ciblé des vagues 1 et 2 »)
- Branche : `claude/audit2112-verification-corrections`, partie de `main` à jour
- Modèle et effort : Opus 5.6, effort élevé. Niveau 2 : lecture seule, mais les points contrôlés touchent aux données et à la sécurité.
- But : pour chaque constat déjà traité, dire si la correction tient dans l'application assemblée, et si elle a cassé autre chose.

**Ce n'est pas un nouvel audit.** Le propriétaire l'a dit le 21/12 : l'audit est fait, il ne se refait pas. Aucune recherche de
nouveaux défauts hors des corrections ci-dessous et de leurs effets directs.

## Constats à contrôler

Les demandes sont toutes dans `main` (n° 156, 162 à 166). Le texte de chaque constat est dans la consigne de son chantier.

| Consigne | Constats |
|---|---|
| `chiffrement` | FDP-02, RCD-03, ERG-17, SAP-05, SAP-07, EFC-12, FDP-01, FDP-03, RCD-13, FSE-10, FDP-11, NOV-03 |
| `fiabilite` | RCI-01, RCI-03, FSE-01, RCD-02, RCI-05, RCD-07, FSE-09, RCD-01, RCD-04, RCD-12, RCD-16, RCD-17, RCD-18, RCD-19, FDP-15 |
| `fichiers-recus` | STU-01, ATQ-01, ATQ-02, ATQ-03, ATQ-04, SAP-06 |
| `essais-fabrication` | EFC-01, EFC-02, EFC-03, EFC-04, EFC-05, EFC-10, EFC-11, EFC-14, EFC-15, FSE-08, RCD-08 |
| `premiers-pas` | NOV-02, NOV-16, NOV-09, NOV-10, FDP-15, NOV-15, NOV-23, ERG-08, FSE-15 |
| `navigation` | NOV-06, ERG-02, NOV-07, NOV-12, NOV-13, NOV-18, ERG-06, ERG-12, ERG-11, NOV-17, ERG-03, ERG-07, NOV-19, ERG-05, NOV-10 |
| `studio-editeur` | ERG-01, STU-11, NOV-14, DSA-20, ERG-10, STU-09, STU-03, STU-07, STU-17, STU-18, ERG-20, RCI-05 |
| `studio-assistant` | NOV-01, NOV-05, STU-08, STU-02, STU-16, STU-06, STU-10, STU-13, ERG-09, STU-14, ERG-16, ERG-22, STU-04, STU-05, RCD-10 |
| `installation` | RCD-09, FSE-11, FSE-02, FSE-06, FSE-07, NOV-03 |
| `durcissement` | SAP-04, SAP-02, SAP-03, FDP-05, FDP-12, SAP-09, SAP-10, SAP-11, EFC-08, FDP-04 |
| `donnees-personnelles` | SAP-01, SAP-13, FDP-06, FDP-07, FDP-08, FDP-09, FDP-10 |
| `qualite-code-1` | RCI-02, RCD-05, FSE-13 |

## Méthode

1. Pour chaque constat, lis sa preuve d'origine, puis le code de `main` d'aujourd'hui. Classe-le :
   **réglé** (avec la preuve : essai, parcours ou code), **réglé en partie**, **non réglé**, **écarté par décision** (numéro de la
   décision), **confié à un autre chantier** (lequel).
2. Commence par les quinze constats majeurs du rapport, puis ceux qui touchent aux données, au chiffrement, aux fichiers reçus et
   aux droits. Les constats d'affichage viennent après.
3. Pour un constat majeur ou de données, une lecture ne suffit pas : fais tourner l'essai ou le parcours qui le prouve, ou
   refais le geste dans l'application assemblée. Vérifie que l'essai échouerait si la correction était retirée.
4. Cherche les effets de bord des corrections entre elles : une garde de sortie contre une fermeture, une lecture en échec contre
   une écriture, un mot de passe contre une sauvegarde programmée, le menu contre un lien direct.
5. Relève au passage, sans les chercher ailleurs, les constats du rapport qui restent pour les trois chantiers suivants, avec leur
   état réel : Accessibilité, Apparence et cohérence visuelle, Qualité du code (suite, dont RCI-07 et RCI-08).

Les demandes 170 (mots, méthodes, fiches) et la suivante (interface, outils RGPD, verrouillage, composants livrés) changent aussi
ces écrans : si `main` avance pendant le contrôle, intègre-la et dis à quelle révision chaque résultat a été établi.

## Ce que tu rends

- Un seul document, `VERIFICATION.md`, dans `docs/qualite/audit-2112/` : un tableau (constat, état, preuve, reste à faire), puis les
  défauts trouvés, du plus grave au moins grave, avec le geste pour les reproduire.
- **Aucune correction de code.** Un défaut grave (donnée perdue, écrasée ou lisible par un tiers) se signale tout de suite dans la
  conversation, sans attendre la fin.
- Une demande en brouillon qui ne contient que ce document et, au besoin, des essais qui montrent un défaut.

## Fichiers

Attribués : ce document `VERIFICATION.md` et de nouveaux fichiers d'essai. Tout le reste est en lecture seule.

## Règles communes

- Lis `CLAUDE.md` puis les documents qu'il cite. Ces consignes ne remplacent pas `CLAUDE.md`.
- Sobriété : pas de passage complet répété, pas d'essai programmé ni récurrent, une seule relance d'un contrôle GitHub. Quatre
  sous-agents de lecture au plus (Opus 5.6), chacun sur des constats différents ; revérifie toi-même ce qu'ils classent « non réglé ».
- Ne tranche aucune décision du propriétaire et ne touche pas aux réglages de GitHub.
- Aucun secret dans les essais (valeurs générées). Pas de `npm audit fix`.
- Contrôles avant de rendre : `npm run typecheck`, `lint`, `lint:docs`, et les essais ajoutés.
- Ne fusionne pas ta demande : la coordination la relit et l'intègre.
- Compte rendu final, en français simple : combien de constats réglés, en partie, non réglés ; les défauts trouvés ; les limites ;
  puis les trois lignes de `CLAUDE.md` (niveau, modèle et effort, vérifications).
- Le rapport d'audit complet : https://claude.ai/artifact/2YpPrhq5TbRyQP7FqBY8to
