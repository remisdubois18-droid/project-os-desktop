# 13. Comptes, rôles et travail en équipe

Cas d’usage : UC-36, UC-42. [Retour au sommaire](README.md)

| Fonction | État (source : `STATUS.md`, commit `cde9ca3`) |
|---|---|
| Passage en espace d’équipe, comptes, rôles, attributions, refus expliqués — UC-36 | Intégré sous Linux (e2e `access.spec.ts`, `access-consequences.spec.ts`) ; Windows non vérifié |
| Authentification (mot de passe, annuaire) | **Conçu, non disponible** : contrôle local, sans authentification |
| Travailler sur le même espace depuis plusieurs PC — UC-42 | `STATUS.md` : « en développement (C1 à C4, C6 et C7 (a) à (c) intégrés ; C5 et C7 (d)(e) : protocole seul ; partage des enregistrements non codé) » ; **pas prouvé de bout en bout pour l’utilisateur** : aucun « Rejoindre » réussi à l’écran, fichiers non synchronisés |
| Point de synchronisation hébergé sur ce poste (chantier O) | UC-42, lot C6 « intégré » dans `STATUS.md` ; vérifié sous Linux par l’e2e `hosting.spec.ts` (point réel, adresse locale 127.0.0.1) ; Windows, serveur et conteneur réels non vérifiés |
| Assistant « Mise en place de l’équipe », jetons de compte et révocation (chantier P) | UC-42, lots C7 (a) à (c) « intégrés » dans `STATUS.md` ; e2e `team-setup.spec.ts` (point réel local, coffre indisponible) ; **« Rejoindre une équipe » : seuls les refus sont montrés**, aucun « Rejoindre » réussi à l’écran ; Windows non vérifié |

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

## Travailler à plusieurs postes — non disponible de bout en bout

> `STATUS.md` décrit UC-42 comme « en développement » : le point sur ce poste (C6) et les assistants d’équipe (C7 (a)
> à (c)) sont intégrés. **Rejoindre une équipe depuis un autre PC n’est pas prouvé** :
> le parcours e2e ne montre que des refus, le coffre du poste étant indisponible dans l’environnement de test. Les
> fichiers (documents, pièces jointes, enregistrements) ne sont pas synchronisés.

### Héberger le point sur ce poste

Section **Point sur ce poste** (après le passage en espace d’équipe) : choisissez le **Dossier du point**, puis **Créer
et démarrer le point**. Le **jeton d’amorçage** n’est affiché **qu’une seule fois** : notez-le, puis **J’ai noté le
jeton**. Par défaut, le point écoute seulement sur ce poste (« Joignable depuis » : « ce poste seulement ») ; le choix
« les autres postes du réseau » exige un certificat et une clé (HTTPS) et n’est pas vérifié hors de ce poste. **Arrêter le point**, **Démarrer le point** et
**Sauvegarder** (archive du dossier du point) sont disponibles. Le point n’est pas relancé automatiquement au
démarrage de l’application.

![Point créé : jeton affiché une fois](images/hosting-01-jeton.webp)

![Point relancé à la même adresse](images/hosting-02-en-marche.webp)

### Mettre en place l’équipe

Section **Mise en place de l’équipe** : un assistant en étapes.

1. **Sauvegarder l’espace maintenant…** avant tout changement.
2. Ouvrir **Membres et rôles** pour passer en espace d’équipe et créer les comptes.
3. Enregistrer l’**adresse du point** (HTTPS exigé hors de ce poste) ; un lien mène à **Point sur ce poste**.
4. Émettre le **jeton de chaque compte** (affiché une seule fois), et le **révoquer** si besoin : le point le refuse
   ensuite.

![Assistant après la sauvegarde](images/team-setup-01-sauvegarde.webp)

![Jeton d’un compte, affiché une seule fois](images/team-setup-02-jeton.webp)

L’onglet **Rejoindre une équipe** demande l’adresse du point, le jeton du compte et un dossier vide. Il n’est
accessible que depuis un espace déjà ouvert. Seuls ses refus (jeton trop court, dossier non vide) sont vérifiés.

![Rejoindre : refus d’un dossier non vide](images/team-setup-03-rejoindre.webp)

### Point de synchronisation

La section **Point de synchronisation** montre l’état de la synchronisation de ce poste. En espace individuel, elle
indique « rien n’est activé ». En espace d’équipe, elle montre l’adresse et le profil d’hébergement du point, le jeton
de ce poste (gardé dans le coffre du poste) et le journal des opérations de ce poste. La réplication (entités du noyau et
droits de l’équipe) est testée seulement sur serveur simulé.

![Point de synchronisation (configuration seulement)](images/sync-01-configuration.webp)
