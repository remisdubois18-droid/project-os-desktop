# Renouveler la clé des projets : le geste, l'ordre, les coupures

Page de conception du chantier `cle-des-projets`, écrite le 23/12/2026, avant le code, acceptée le même jour par la coordination avec les
précisions reportées ici (D-506). **Construit** : le format et les règles à jour sont dans la page ci-dessous. Elle part du code de la demande 217 (D-505). Format en place : [CLE_ET_COPIE_DU_PROJET.md](../formats/CLE_ET_COPIE_DU_PROJET.md).

Chaque point est marqué **[vérifié]** (lecture du code, rien n'a encore été essayé), **[hypothèse]** ou **[proposition]**.

Notations : **C** est la clé des projets, une par Espace de travail. **P** est la clé d'un projet, une par dossier. C ouvre chaque P.
« L'ancien détenteur » est la personne que l'on écarte : elle garde une sauvegarde d'avant, de quoi l'ouvrir, et l'accès aux dossiers.

## La réponse courte

**[proposition]**

1. Le geste est celui qui existe : « Renouveler aussi la clé », au changement du mot de passe, à la réfection et au retrait de la feuille de
   secours. Aucune case de plus.
2. C et **tous** les P sont remplacés dans la copie rechiffrée de la base, **avant** qu'elle prenne la place de l'ancienne. Un seul
   renommage change donc tout, ou rien.
3. Les dossiers suivent, un par un. La base dit à tout moment lesquels restent, même après un arrêt. L'écran ne dit « fini » qu'une fois
   chaque fichier de clé posé et chaque nouvelle copie relue.
4. Les mots de passe des projets disparaissent. Leurs noms sont montrés avant le geste, et restent signalés après, jusqu'à un nouveau choix.
5. Une sauvegarde d'avant n'ouvre plus les dossiers seule. Il faut la feuille de secours du moment ou le mot de passe du projet. L'écran
   propose donc une sauvegarde juste après le geste.
6. Une base revenue en arrière ne referme jamais rien avec l'ancienne C. Sinon, restaurer annulerait le renouvellement sans le dire.

Aucun choix n'est à poser au propriétaire : les points ouverts sont techniques, et D-485 et D-505 tranchent le reste.

## Le défaut, tel qu'il est dans le code

**[vérifié]** L'ancien détenteur a trois choses dans sa sauvegarde, et chacune suffit :

| Ce qu'il a | Où | Ce que cela ouvre aujourd'hui |
|---|---|---|
| C | `workspace_meta`, ligne `cle_des_projets` | tout fichier de clé, même après « Changer la clé du projet » |
| chaque P du moment | `project_copy_keys`, ouvert par C | toute copie, tant que P n'a pas changé |
| la feuille de secours, s'il l'a vue | hors de la base | la sauvegarde (D-501) et tout fichier de clé fermé pour cette feuille |

Remplacer C sans remplacer les P ne sert donc à rien. Remplacer les P sans C non plus. Et si la feuille a été vue, elle doit être refaite
aussi : le renouvellement seul la garde valable.

## Le geste et l'ordre des écritures

**[proposition]** Le renouvellement de la clé de la base (`key-renewal.ts`) copie la base, rechiffre la copie, la contrôle, puis la met à la
place de l'ancienne. Une étape s'ajoute entre le chiffrement et le contrôle.

| Étape | Ce qui est écrit | Arrêt juste après |
|---|---|---|
| 1. Contrôles : verrou, mot de passe, place dans chaque fichier de clé | rien | rien n'a changé |
| 2. Fichier de clé neuf de l'espace, à part | un fichier à côté | rien n'a changé, le reste est retiré à l'ouverture |
| 3. Copie de la base, rechiffrée | un fichier à côté | idem |
| 4. **Dans cette copie**, une transaction : C neuve ; pour chaque ligne de `project_copy_keys`, P neuve, enveloppes refaites, pas de mot de passe ; copie du projet marquée « à refaire » | la copie seule | idem |
| 5. Contrôle de la copie, puis renommage | **tout bascule ici** | la prochaine ouverture termine le changement de mot de passe, comme aujourd'hui ; C et les P sont déjà neufs |
| 6. Fichier de clé de l'espace, Journal | comme aujourd'hui | idem |
| 7. Chaque dossier : fichier de clé, puis nouvelle copie, relue | un dossier à la fois | les dossiers suivants gardent l'ancien fichier et les anciennes copies, qui vont ensemble |

Pourquoi pas une transaction après la bascule, plus simple à écrire ? Un arrêt entre les deux laisserait la clé de la base renouvelée et C
inchangée. La personne croirait son geste fait, et rien ne le démentirait.

**Toutes les lignes sont refaites**, même celles d'un ancien dossier ou d'un projet à la corbeille. Sinon, reprendre un jour cet ancien dossier
remettrait en service une clé que l'ancien détenteur connaît.

**La feuille de secours** est lue dans cette copie de la base, au moment de fermer les P neufs. **[vérifié]** Une feuille refaite y est inscrite
avant que le renouvellement commence (`recoveryConfirm`, puis `setPassword`) : les P neufs ne sont donc fermés que pour la **nouvelle** feuille,
jamais pour l'ancienne puis corrigés. Un arrêt entre ces deux appels laisse une feuille refaite sans renouvellement : l'écran ne montre alors
aucun renouvellement fait, et l'ancienne feuille ouvre encore ce qu'elle ouvrait.

**Un dépôt en cours** au moment de la bascule est arrêté : il fermerait sa copie avec l'ancien P et la dirait « à jour ». Dans `deposit.ts` :
arrêter ce dépôt, prévoir un passage pour chaque projet, et ne jamais dire « à jour » une copie dont la clé n'est plus celle de la base. Sa copie,
si elle a eu le temps d'arriver, ne reste pas sans suivi : **[vérifié]** elle est inscrite avant d'être écrite, donc le passage suivant la
retrouve, la relit et la met dans la rotation. **[vérifié]** Les autres gestes en attente d'un dossier relisent déjà la base avant d'écrire.

**Frontières** : `workspace/` appelle le module par un raccord posé à l'ouverture, comme `attachProjectKeys` le fait pour la feuille.

**Trop d'anciennes clés.** Un fichier de clé en garde 64 au plus.

- Projet actif, avec son dossier : le geste est refusé avant toute écriture, avec le nom du projet et quoi faire (le ramener, puis le ranger). Le
  mot de passe seul peut toujours être changé, sans la case.
- Ancien dossier, ou projet à la corbeille : ce conseil ne peut pas être suivi, donc rien n'est bloqué. Le P neuf est tiré et les 64 clés les plus
  récentes sont gardées. Est perdue la lecture des copies fermées avec les plus anciennes, s'il en reste dans ce dossier. **[vérifié]** Chaque changement
  de clé fait une nouvelle copie, et trois seulement sont gardées : il n'en reste normalement aucune.

**Durée** : **[mesuré]** 814 ms pour le geste entier avec 100 dossiers, base d'essai vide, sous Linux (`cle-des-projets.test.ts`).

## Arrêt après la base et avant le troisième dossier sur cinq

**[proposition]**

- La base porte les cinq fichiers voulus. Les dossiers 1 et 2 ont le leur. Les dossiers 3, 4 et 5 ont encore l'ancien.
- Rien n'est mélangé : dans chaque dossier, le fichier de clé ouvre toutes les copies qui s'y trouvent.
- **Aucune copie nouvelle n'est fermée avec une ancienne clé.** **[vérifié]** Un dépôt prend sa clé dans la base, jamais dans le dossier.
- À l'ouverture suivante, les dossiers 3, 4 et 5 sont repris seuls : `placePending`, puis le dépôt. **[vérifié]** L'ancien fichier est reconnu
  à son empreinte (`known_sha256`), donc remplacé.
- L'écran nomme les trois projets tant qu'ils attendent. Le compte vient de la base, il survit à l'arrêt : fichier voulu différent du dernier
  posé, ou nouvelle copie pas encore relue.

**Dossier absent** : même chose, jusqu'à son retour. **Dossier repris par un autre Espace de travail** : il n'est plus à nous, et n'est pas
modifié. Or une reprise garde le même P (D-502) : l'ancien détenteur ouvre encore ce que l'autre personne y dépose. L'écran nomme donc ce projet à part :
« demandez à la personne qui le tient de changer sa clé ». Il ne le compte ni comme fait, ni comme en attente.

**Fichier d'avant posé en retard** (geste coupé, poste évincé) : reconnu, puis remplacé au passage suivant.

## Projet partagé dont le mot de passe disparaît

Project OS ne garde pas ce mot de passe (D-505). Il ne peut donc pas être remis sous la clé neuve. Le garder serait même un tort : l'ancien
détenteur peut le connaître.

**[proposition]**

- **Avant** : la case cochée montre « Ces projets n'auront plus de mot de passe », avec leurs noms. La liste vient de la base, sans joindre
  aucun dossier. Sans projet partagé, rien ne s'affiche.
- **Après** : les mêmes noms restent dans le Coffre et sur la carte « Dossier du projet », jusqu'à un nouveau mot de passe ou « Je ne le partage
  plus ». Une date dans `project_copy_keys` le retient, même après un arrêt.
- **Pour le collègue** : l'ancien mot de passe ouvre encore les copies d'avant s'il a gardé l'ancien fichier de clé. Il n'ouvre plus rien de neuf. S'il a déjà
  repris le projet dans son Espace de travail, il n'est pas touché.
- Un dossier absent garde l'ancien mot de passe jusqu'à son retour. L'écran le dit.

Écarté : demander tous les nouveaux mots de passe dans le même geste. Il faudrait autant de saisies que de projets avant de pouvoir écarter quelqu'un.

## Espace de travail remis à une sauvegarde d'avant

### Retrouver ses dossiers

**[vérifié]** La base restaurée a l'ancienne C et les anciens P. Le fichier de clé du dossier porte un identifiant de C et de P qu'elle ne connaît
pas : elle ne l'ouvre pas seule.

| Ce que la personne a | Ce qu'elle retrouve |
|---|---|
| la feuille de secours du moment | tout : « Ouvrir le projet d'un dossier… », puis la feuille. Les changements faits depuis la sauvegarde reviennent |
| le mot de passe du projet, choisi après le renouvellement | la même chose, pour ce projet |
| une feuille refaite depuis, dont il ne reste que l'ancienne | rien de chiffré |
| rien | « Retrouver le dossier… » : les documents, comptes rendus et pièces, en clair, et le projet tel qu'il était dans la sauvegarde. **Les changements faits entre-temps, dans la copie chiffrée, ne se rouvrent pas** |
| le dossier était absent au renouvellement et n'est pas revenu depuis | la sauvegarde l'ouvre comme avant |

**[proposition]** Pour éviter le cas « rien » : la fin du geste propose « Faire une sauvegarde maintenant », et dit
que celles d'avant ne rouvriront plus seules les dossiers. À la reprise, l'écran dit pourquoi il demande la feuille ou le mot de passe :
« La clé de ce dossier a changé depuis l'état où est revenu cet Espace de travail. » (complété à la relecture : « Repris, il recevra une clé neuve et n'aura plus de mot de passe. »)

### Ne pas annuler le renouvellement sans le dire

C'est le point que la piste de la consigne ne voyait pas. **[vérifié]** par lecture, dans le code de la demande 217 :

- **Reprise avec la feuille** : `inherit` referme la clé du projet avec la C de la base. Restaurée, cette C est l'ancienne : l'ancien
  détenteur ouvrirait de nouveau le dossier.
- **« Retrouver le dossier… »** tire un P neuf, mais le ferme aussi avec cette C.
- **Base remise telle quelle** (image du poste) : le fichier du dossier serait jugé « étranger ». Or, dans ce cas, le dépôt continue et ferme la
  copie avec l'ancien P. L'ancien détenteur la lirait.

**[proposition]** Trois règles :

1. **Une base restaurée par Project OS tire une C neuve à sa première ouverture.** Elle porte une marque, « C à tirer », et la perd dans la même
   transaction. Aucune date n'est comparée (D-379). Les P et les mots de passe ne changent pas : rien n'est perdu, rien n'est demandé.
   - La marque est écrite dans la base **de la sauvegarde**, quand ses dossiers en sont détachés (`detachProjectFolders`).
   - Une sauvegarde d'avant cette version ne l'a pas. La migration la pose si la base a des traces de dossiers.
   - Écarté : retenir dans C les traces déjà vues. Une sauvegarde faite avant d'avoir retrouvé ses dossiers porte des traces déjà connues :
     restaurée après un renouvellement, elle garderait l'ancienne C.
2. **À la reprise d'un dossier dont la clé suit une clé d'ici** (elle l'enferme parmi les anciennes), mais fermée par une C inconnue, la base tire
   d'abord une C neuve, de la même façon. Même chose si la fiche du dossier dit qu'il est déjà à cet Espace de travail (ajout fait en codant : un
   projet rangé après l'état où la base est revenue n'a aucune clé ici).
3. **Un fichier de clé bien formé, de ce dossier, dont ni P ni C ne sont connus, arrête les copies**, et l'écran le dit. Gestes proposés : ouvrir ce
   dossier avec une preuve, ou « Remettre le bon fichier ». Qui peut écrire dans le dossier peut ainsi arrêter les copies ; il peut déjà
   les effacer toutes.
4. **« Remettre le bon fichier » devant une clé inconnue** ne repose pas la clé de la base, qui est peut-être l'ancienne. Il tire un P et une C
   neufs. L'écran le dit avant, avec le mot de passe perdu s'il y en avait un. L'autre fichier est mis de côté, comme aujourd'hui : avec une
   preuve, il ouvre encore les copies qu'il fermait.

**Ce qui reste** : un dossier absent pendant le renouvellement, puis une sauvegarde d'avant restaurée. Rien ne montre alors que la clé
devait changer. L'écran du geste et le guide disent donc : après le retour à une sauvegarde d'avant, renouvelez de nouveau.

**Fichier fabriqué, après une restauration.** L'ancienne C ouvre encore sans preuve, sinon les projets rangés depuis la sauvegarde demanderaient
tous une preuve. L'ancien détenteur qui peut écrire dans le dossier peut donc y poser un fichier de clé fait avec elle et une clé à lui. Repris, ce
fichier lui ouvrirait les copies suivantes. **Rien ne le montre à coup sûr** : il connaît aussi les vraies clés, et peut refermer une vraie copie avec
la sienne. L'écran prévient donc chaque fois qu'un dossier s'ouvre ainsi : « Ce dossier s'ouvre avec une clé d'avant la restauration. Si une autre
personne a pu garder une sauvegarde, renouvelez la clé. » Le renouvellement tire un P neuf partout et ferme ce passage.

## Les anciennes C

**[proposition]** Elles restent dans la même ligne secrète de `workspace_meta`, donc hors de tout export sans rien changer ailleurs. Chacune dit si elle ouvre
encore :

| Ancienne C | Sert à | Ne sert jamais à |
|---|---|---|
| remplacée par un renouvellement | lire les copies laissées par d'anciens rattachements (`former`) | reconnaître un fichier de clé, le reprendre, ouvrir un dossier sans preuve |
| remplacée après une restauration | la même chose, et ouvrir sans preuve, comme aujourd'hui | fermer quoi que ce soit |

La première ligne compte : l'ancien détenteur peut fabriquer un fichier de clé au sceau juste, avec une clé qu'il a choisie. Accepté, ce fichier lui
donnerait les copies suivantes. Un tel fichier n'est donc suivi que si son P est connu de la base, avec la même valeur ; et c'est alors
celui de la base qui le remplace. Sinon, une preuve ne sert qu'à le lire : à la reprise, le dossier reçoit une clé neuve, sans mot de passe
(corrigé à la relecture du code : le refuser perdait un projet rangé après la sauvegarde ; le suivre rendait l'accès à la personne écartée).

Le format des fichiers de dossier ne change pas. Une migration ajoute la date du mot de passe retiré : une version plus ancienne de
l'application refuse alors l'Espace de travail, sans rien abîmer.

## Ce que garde l'ancien détenteur

| | Après le renouvellement |
|---|---|
| Copies faites avant, qu'il a prises ou qui sont encore dans le dossier (trois au plus, chassées par les suivantes) | **lisibles** |
| Copies faites après, dossier à jour | fermées |
| Dossier absent, pas encore revenu | l'ancien fichier et les anciennes copies seulement, rien de neuf |
| Projet tenu maintenant par un autre Espace de travail | **lisible**, jusqu'à ce que cette personne change la clé |
| Documents, comptes rendus et pièces en clair | **lisibles** tant qu'il a accès au dossier |
| Feuille de secours vue, pas refaite | **tout** : la case ne suffit pas, l'écran renvoie à « Refaire la clé de secours » |
| Fichiers gardés dans l'Espace de travail (`cle_du_magasin`, D-500) | **lisibles** s'il a accès au dossier de l'Espace de travail : cette clé-là ne change pas ici |

La dernière ligne sort de ce chantier. Elle est à garder pour `magasin-chiffre`.

## À l'écran

**[proposition]** Case cochée, à la place de l'aide d'aujourd'hui, une idée par phrase :

- ce que le geste ferme : les copies à venir de vos projets, pour qui garde une ancienne sauvegarde ;
- les projets qui perdent leur mot de passe, par leur nom ;
- ce qu'il ne reprend pas : les copies déjà faites, et les documents, que seuls les droits du dossier protègent ;
- la feuille de secours, si elle a pu être vue.

Ensuite, dans le Coffre : « Clé changée dans 3 dossiers sur 5 », les noms qui restent et pourquoi, les projets à protéger de nouveau, et la
sauvegarde proposée. Le bloc disparaît quand tout est fait. Les trois entrées (mot de passe, feuille refaite, feuille retirée) montrent le même texte.

## Essais prévus

Chacun est d'abord joué correction retirée, et doit rougir.

1. Sauvegarde d'avant, rouverte ailleurs avec son mot de passe, puis avec la feuille : C, P et chaque ligne de l'ancienne base n'ouvrent ni le fichier de
   clé neuf, ni la nouvelle copie ; les anciennes s'ouvrent encore.
2. Même sauvegarde après réfection de la feuille avec la case, avec un arrêt juste après la bascule : l'ancienne feuille n'ouvre plus rien de neuf, la
   nouvelle ouvre tout.
3. Arrêt à chaque étape du tableau, puis après chacun des cinq dossiers. À chaque fois : tout ou rien dans la base, liste juste, aucune copie nouvelle sous une ancienne clé.
4. Dossier absent au geste, puis revenu ; dossier repris par un second Espace de travail ; poste évincé juste avant la bascule.
5. Dépôt en cours pendant le geste : sa copie n'est pas dite « à jour », une autre suit, et elle quitte le dossier à son tour. Projet plein, avec puis sans
   dossier.
6. Retour à la sauvegarde d'avant : chaque ligne du tableau « Retrouver ses dossiers », puis contrôle que l'ancien détenteur n'ouvre pas la copie suivante. Base remise telle quelle : les copies s'arrêtent, et « Remettre le bon fichier »
   tire des clés neuves. Sauvegarde faite avant d'avoir retrouvé ses dossiers : C est neuve quand même.
7. Fichier de clé fabriqué avec l'ancienne C et une clé choisie : jamais suivi, ni proposé.
8. Parcours dans l'application assemblée : deux projets, un partagé ; la case, les noms, le suivi, le nouveau mot de passe.

**Ne sera pas essayé ici** : Windows et un vrai serveur ; ils vont avec la recette finale.

## Fichiers en plus de la consigne

- `projectcopy/deposit.ts` : les deux changements dits plus haut, et l'arrêt des copies de la règle 3.
- `src/backend/app/backend-app.ts` : le geste y appelle `key-renewal.ts`.
- `src/core/contracts/api/projectcopy.ts` : un appel de lecture pour les noms et le suivi.
- `src/backend/workspace/project-folders.ts` : la marque « C à tirer » dans la base d'une sauvegarde.
- Peut-être une ligne dans `backup/anonymize-columns.ts`, si l'essai d'inventaire demande de classer la nouvelle colonne.
