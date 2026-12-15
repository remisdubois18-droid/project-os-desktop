# Packs de méthode proposés — BROUILLONS à valider par le propriétaire

> **Statut : brouillon.** Tout ce que contient `reunions-projet-brouillon.pack.json` vient de l'analyse de la première version (FPD V1.96.0,
> `docs/revue/COMPARAISON_FPD_V19600_2026-10-25.md`, lue sur ses textes, jamais exécutée). **Rien n'est validé : tout est à valider par le propriétaire.**
> Ce n'est ni la méthodologie de la DSI de Exempleville, ni une règle du noyau (CLAUDE.md : la méthode est un pack facultatif).

## Ce que contient le pack `reunions-projet-brouillon`

Clé `pack.reunions_projet_brouillon`, version `0.1.0`. C'est une méthode complète, dérivée de la méthode fournie « simple » 1.3.0 (qui reste intacte) :

| Élément | Contenu | Statut |
|---|---|---|
| Type **Réserve** (`RS`) | états **ouverte**, **bloquante**, **levée** | à valider par le propriétaire |
| Type **Remarque** (`RM`) | champ **Acteur** obligatoire (liste ci-dessous) et texte | à valider par le propriétaire |
| Types **Décision** et **Action** | ceux de la méthode « simple » (déjà présents) | repris tels quels |
| Type de réunion `reunion_projet` | sections : participants, ordre du jour, faits, **réserves ouvertes**, **remarques** (acteur sur chaque ligne), décisions et actions validées, propositions en attente, points incertains | à valider par le propriétaire |
| Conditions de clôture (réunion « planifiée → tenue », sans dérogation) | refus s'il reste une réserve **bloquante**, une action **sans responsable**, une action **sans échéance**, une décision **non finalisée** (« à instruire ») | à valider par le propriétaire |

La condition « présences non qualifiées » de la première version est déjà un contrôle du module Réunions (SCR-A2) : elle s'applique avec ce pack sans configuration.

### Catégories d'acteur proposées — toutes à valider par le propriétaire

Demandeur · Sponsor · DSI · RSSI · DPO · Exploitation et support · Avis divergent · Hypothèse · Information pour la phase suivante.

## Utilisation

- **Non inclus par défaut** : le pack n'est pas dans la bibliothèque de méthodes ni dans les méthodes fournies ; rien ne l'active dans un espace.
- Pour l'essayer : import d'un pack du Studio (vérifié par l'API `studio.readPack` puis `studio.importPack` ; l'écran d'import n'a pas été regardé dans ce chantier). Créer ensuite un projet avec la méthode « Réunions de projet — BROUILLON ».
- **Lier à la réunion** : réserves, remarques, actions et décisions comptent pour la réunion (clôture et brouillon) quand elles sont ajoutées à **son ordre du jour** comme objet existant (lien `meetings.agenda_item`). Un objet jamais ajouté à la réunion n'est ni contrôlé ni listé.

## Limites et points ouverts

1. **Remarques « par acteur »** : la section de compte rendu liste les remarques triées par référence, avec l'acteur sur chaque ligne ; un regroupement ou un filtre par acteur demande une option générique dans le noyau (non faite, demandée au coordinateur dans la fiche SCR-P).
2. **Questions par jalon, modèles par phase, référentiels** de la première version (`meeting-templates.js`) : **non repris** (non lus en entier, validation du propriétaire nécessaire).
3. Les contrôles de clôture sont **sans dérogation** (choix de prudence, à valider : la première version refusait). Les messages sont des propositions.
4. La liste des acteurs et les états des réserves sont une lecture des textes de la première version, **non vérifiée par exécution** de celle-ci.
5. Pas de version « validée » du pack : toute modification se fait avec une nouvelle version et le propriétaire décide de la validation.

## Régénérer le fichier

Le pack est construit par `tests/integration/scr-p-pack.test.ts` (fonction `construire()`), qui vérifie aussi qu'il n'y a pas de dérive :
`SCR_P_REGEN=1 npx vitest run tests/integration/scr-p-pack.test.ts`.
