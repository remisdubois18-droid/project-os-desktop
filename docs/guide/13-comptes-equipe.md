# 13. Comptes, rôles et travail en équipe

Cas d’usage : UC-36, UC-42. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `09cba6d`) |
|---|---|
| Passage en espace d’équipe, comptes, rôles, attributions, refus expliqués — UC-36 | Intégré sous Linux (e2e `access.spec.ts`, `access-consequences.spec.ts`) ; Windows non vérifié |
| Authentification (mot de passe, annuaire) | **Conçu, non disponible** : contrôle local, sans authentification |
| Travailler sur le même espace depuis plusieurs PC — UC-42 | **Non disponible pour l’utilisateur** — `STATUS.md` : « en développement (C1, C2, C3 intégrés ; C4 à C7 non commencés) » ; écran « Point de synchronisation » présent, mais aucun écran pour rejoindre un espace ; réplication testée seulement sur serveur simulé |

## Mode individuel (par défaut)

Un espace neuf est en **mode individuel** : pas de compte, pas de mot de passe. Votre nom (saisi à la création de
l’espace, modifiable par « Modifier mon nom ») signe l’historique.

## Passer en espace d’équipe

Section **Membres et rôles**, **Passer en espace d’équipe…**. Ce passage est facultatif.

> **Limite importante** : le contrôle des droits est **local et sans authentification**. Il ne protège pas contre une
> personne qui accède directement aux fichiers de l’espace ou qui choisit un autre compte sur le poste. L’écran le
> rappelle.

Ensuite :

- onglet **Comptes** : **Nouveau compte** ;
- onglet **Rôles** : **Nouveau rôle…**, en partant d’un préréglage (administrateur, responsable de projet,
  contributeur, valideur, observateur) ou de rien, puis ajout de permissions (**Capacité**, **Ajouter la
  permission**). Les rôles sont entièrement personnalisables ; les préréglages sont des copies ;

![Rôle personnalisé](images/access-01-role.webp)

- onglet **Attributions** : un **Compte**, un **Rôle** et une **Portée** (tout l’espace ou un projet), puis
  **Attribuer**.

**Choisir mon compte** puis **Utiliser ce compte** change le compte courant, affiché dans le cadre de l’application.

## Refus et aperçu des permissions

Tout ce qui n’est pas accordé est refusé. Le refus est expliqué et tracé au journal :

![Opération refusée](images/access-02-refus.webp)

Le tableau **Permissions effectives** montre, pour un compte et une portée, ce qui est accordé et par quel rôle. Le
dépliant « Règles et limites du contrôle des droits » détaille les limites (pas d’élévation de privilèges, écritures
indirectes).

![Permissions effectives](images/access-03-apercu.webp)

Une note « Conséquences pour ce compte » avertit des effets surprenants d’un rôle (par exemple un droit d’écriture
sans droit de lecture : aucun projet visible).

![Conséquences pour ce compte](images/access-05-consequences.webp)

## Travailler à plusieurs postes — non disponible

La section **Point de synchronisation** existe. En espace individuel, elle indique « rien n’est activé ». En espace
d’équipe, on peut y choisir un profil d’hébergement et une adresse (HTTPS exigé hors du poste), mais **aucun écran ne
permet de rejoindre un espace depuis un autre PC** dans cette version. Les lots C4 à C7 (chantiers K, O et P de la vague 7)
visent cette fonction ; elle n’est pas disponible au commit `09cba6d`.

![Point de synchronisation (configuration seulement)](images/sync-01-configuration.webp)
