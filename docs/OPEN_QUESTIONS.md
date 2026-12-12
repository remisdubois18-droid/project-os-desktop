# Questions ouvertes et hypothèses

Ne bloque pas tout le développement pour ces questions. Traite-les avant la tranche qu'elles influencent et note les hypothèses réversibles.

| Sujet | Statut | Moment de décision |
|---|---|---|
| Nom définitif du produit et identité visuelle | Ouvert | Avant diffusion publique |
| Systèmes d'exploitation officiellement supportés | PC Windows est le contexte principal ; autres OS ouverts | Avant choix de stack et packaging |
| Stack desktop et stockage local | À comparer et prototyper | Avant construction du noyau |
| Format des packs méthode, espace et extension | À définir par contrat | Avant export/SDK |
| Périmètre exact de la première version distribuable | À cadrer depuis une tranche de valeur complète | Avant plan de release |
| Modèle de licence du futur logiciel | Ouvert | Avant publication du code ou choix de composants à copyleft fort |
| Niveau de confidentialité et de conservation des enregistrements | À définir selon le contexte de déploiement | Avant UC-30/31 |
| Rôles, permissions et collaboration distante | À concevoir sans serveur obligatoire | Avant UC-36/42 |
| Mode de synchronisation avec les systèmes externes | À préciser par connecteur et type de donnée | Avant UC-39 |
| Stratégie de mise à jour et migration d'espace | À définir | Avant livraison aux utilisateurs |

Un agent peut instruire ces sujets avec preuves et recommandations. Il ne doit pas présenter un choix non validé comme une décision de l'utilisateur.


## Suivi au 2026-09-26

| Sujet | Avancement | Référence |
|---|---|---|
| Stack desktop et stockage local | Comparés et prototypés ; hypothèse H-01/H-02 en attente de confirmation | `ANALYSE.md` A1, ADR-0001/0002 |
| Format des packs méthode, espace et extension | Espace v1 et méthode v1 définis ; pack de méthode confié au chantier B ; extensions à venir | `CONTRACTS.md` |
| Systèmes d'exploitation | Windows visé ; Linux utilisé pour le développement et les tests ; vérification Windows sur votre poste | `VERIFICATION_WINDOWS.md` |
| Stratégie de mise à jour et migration d'espace | Migrations par module, refus des espaces plus récents, sauvegarde avant migration (chantier A) ; canal de mise à jour ouvert | ADR-0002, A8 |
| Rôles, permissions, collaboration | Non commencé ; un utilisateur à la fois par espace (verrou) | `ANALYSE.md` A5 |
| Confidentialité des enregistrements | Non commencé ; réunions sans enregistrement audio | `ANALYSE.md` A6 |
| Nouvelles questions | Licence (A3), formats documentaires (A4), source du pack Exempleville (A7), nom/signature/mise à jour (A8) | `ANALYSE.md` §5 |

## Suivi au 2026-09-27 (décisions du propriétaire, soir)

| Sujet | Avancement | Référence |
|---|---|---|
| Stack desktop et stockage local | **Décidé** : Electron, TypeScript, React, SQLite (R-08) | `coordination/REGISTRE_DECISIONS.md` |
| Périmètre de la version distribuable | **Décidé** : application finie avec droits d'équipe (R-01) ; définition proposée à valider (R-30) | `DELIVERY_PLAN.md` |
| Modèle de licence | **Décidé** : licence propriétaire, aucune licence open source appliquée (R-09) ; texte juridique à préparer (R-25) | `coordination/REGISTRE_DECISIONS.md` |
| Rôles, permissions, collaboration distante | **Décidé** : comptes, rôles, même espace depuis plusieurs ordinateurs, hébergement local ou cloud au choix, aucun obligatoire (R-03) ; matrice (R-21) et exploitation du cloud (R-22) à préciser ; non implémenté | `conception/COLLABORATION.md` |
| Confidentialité et conservation des enregistrements | Audio et transcription engagés (R-04) ; moteur, consentement, conservation à préciser (R-23) | `conception/FOURNISSEURS.md` |
| Synchronisation avec les systèmes externes | Fichiers et outils (R-18) ; outils prioritaires à préciser (R-26) | `conception/FOURNISSEURS.md` |
| Formats documentaires | Tous les formats des suites Microsoft et LibreOffice : importer, prévisualiser, générer, exporter (R-02) ; inventaire à valider (R-20) | `conception/FORMATS.md` |
| Nom définitif, signature, mise à jour | Nom provisoire et mises à jour manuelles confirmés (R-05) ; nom final et signature à préciser (R-24) | `coordination/REGISTRE_DECISIONS.md` |

## Suivi au 2026-09-28 (réponses du propriétaire du matin)

| Sujet | Avancement | Référence |
|---|---|---|
| Périmètre de la version distribuable | **Validé** : les 42 cas d'usage vérifiés avant diffusion ; versions de travail pour recette permises (R-30) | `DELIVERY_PLAN.md` |
| Rôles et permissions | **Décidé** : rôles et permissions personnalisables sans liste fermée, catalogue de capacités, portées espace/projet/objet, refus par défaut, audit (R-21) ; exploitation du cloud encore ouverte (R-22) | `conception/COLLABORATION.md` |
| Confidentialité et conservation des enregistrements | Transcription locale et externe au choix (R-23) ; accord avant enregistrement ou envoi externe et durée de conservation encore ouverts (R-31) | `conception/FOURNISSEURS.md` §4.2 |
| Synchronisation avec les systèmes externes | **Décidé** : plateforme extensible et catalogue de connecteurs, toutes familles d'outils ; aucun connecteur non testé affiché fonctionnel (R-26) | `conception/FOURNISSEURS.md` §4.1 |
| Fournisseurs d'IA | **Décidé** : les plus connus, local et adaptateur générique ; liste révisable, modèles non figés (R-27) | `conception/FOURNISSEURS.md` §4.3 |
| Formats documentaires | **Décidé** : inventaire validé, produits hors suites inclus (R-20) | `conception/FORMATS.md` |
| Extensions exécutables | **Décidé par délégation** : octroi administrateur puis utilisateur, signature vérifiée, écritures par le noyau (R-29) | `conception/EXTENSIONS_CODE.md` §3.2 |
| Nom définitif, signature, licence | Ouverts (R-24, R-25) | `coordination/REGISTRE_DECISIONS.md` |

## Suivi au 2026-09-28, vers 09:34Z (réponses du propriétaire à R-22, R-24, R-25, R-31)

Plus aucune question n'attend une réponse du propriétaire. Restent à traiter avec lui **avant la diffusion** : nom
définitif et signature de l'installateur, validation du texte de licence par un professionnel du droit, comptes
externes, déploiements payants, données réelles.

| Sujet | Avancement | Référence |
|---|---|---|
| Hébergement de la collaboration | **Décidé** : local ou cloud et, pour le cloud, son exploitant, au choix de la personne ou de l'équipe ; aucun fournisseur, infrastructure payante ni abonnement imposés ; conséquences expliquées à la configuration ; aucune compatibilité promise avec un hébergeur non testé (R-22) | `conception/COLLABORATION.md` §3.1 |
| Confidentialité et conservation des enregistrements | **Décidé** : accord avant l'enregistrement, accord distinct avant tout envoi externe, choix tracés, informations visibles ; conservation de l'audio et de la transcription réglée séparément par le responsable de l'espace ; aucun minimum légal codé ; rien par défaut (R-31) | `conception/FOURNISSEURS.md` §4.2 |
| Nom définitif, signature | **Décidé** : nom provisoire de test ; choix du nom et de la signature par le propriétaire avant la diffusion ; aucun achat de certificat (R-24) | `coordination/REGISTRE_DECISIONS.md` |
| Licence | **Décidé** : licence propriétaire d'utilisation (R-25) ; texte à faire valider par un professionnel du droit | `juridique/POINTS_A_VALIDER_LICENCE.md` |

## Suivi au 2026-10-14 (reprise par la coordination seule) — décidé le 2026-10-15 (R-53)

Le propriétaire a confié toute la reprise à la coordination (Claude) et arrêté les autres agents. Les sujets
ci-dessous ont été tranchés par lui le 2026-10-15 (`coordination/REGISTRE_DECISIONS.md`, R-53 ; rapport
`coordination/reponses/REP-20261015-R-53.md`).

| Sujet | Décision du propriétaire (2026-10-15) | Suite |
|---|---|---|
| Jetons du point sans échéance (« grand-père ») | Date limite à 90 jours après la mise à jour du point (1B) | fait, `89fc01a7` |
| Valeur égale au nom de compte Windows du propriétaire dans des chemins d'essai | Valeur fictive, historique non réécrit (2B) | fait dans l'arbre de la branche (`ca9fede8`, `81643bf6` nom court 8.3, second nom de dossier de profil de douze lignes de documents Devin) ; pointe de `claude/recette-windows` corrigée (`c7bcfa4b`, choix du propriétaire) ; anciens commits et 104 autres branches non réécrits (choix du propriétaire) |
| Fusibles Electron | `NODE_OPTIONS`, `RunAsNode` et inspection coupés, intégrité de `app.asar` activée, application chargée depuis `app.asar` seulement ; contrôle au paquetage (3B, puis SEC-02 du 2026-12-11) | fait ; paquet Linux construit et lu le 2026-12-11 ; Windows à recetter |
| Paramètres KDF | scrypt N = 2^17 pour les fichiers (4C) | fait, `1f3ed12a`, `641c5bed` (régression e2e corrigée) |
| Recette de nuit Windows | Non réinstallée ; à la demande (5C) | consigné |
| Qualification Windows (issues #4 à #8) | GitHub Actions Windows (essais automatiques) et machine virtuelle Windows 11 locale (installateur, audio, recette) (6A+B) | proposition d'exécution dans le rapport ; chaque exécution facturable attend l'accord du propriétaire |
| Signature, distribution | Pas de signature ; diffusion de test restreinte jusqu'à la qualification Windows (7A) | consigné |
| Objet introuvable (zone 2 m8), opération mixte (MC88-U-9), invités et masquage (zone 2 m9), lecteur ONE sans bac à sable | 8C, 9A, 10A, 11A | faits : `9297ffa4`, `49a6686a`, `b513e216`, `fe8dc924`, et suites des revues indépendantes ; 8C complété (objet de portée introuvable retenu, poste réaligné) ; 10A : compte rendu envoyé aux invités partiels (décision du 2026-10-15) — aucun écart ouvert |
| Recette humaine | Sous Windows 11, après la qualification de l'installateur (12B) | attend la qualification |
| Licence, données réelles, validation finale | inchangé : réservé au propriétaire | R-24, R-25 |

## Suivi au 2026-10-16 (qualification Windows par GitHub Actions) — à trancher par le propriétaire

Exécutions Windows réelles autorisées le 2026-10-15 (« go pour les github actions / fait tout ceux que tu peux faire sans
moi »). Résultats et corrections : `chantiers/CORR-WIN-X4.md`, `chantiers/CORR-WIN-RETRAITS.md`, `STATUS.md`. Aucune des
décisions ci-dessous n'a été prise à la place du propriétaire ; chaque ligne propose des options et une recommandation.

| Sujet | Options | Recommandation |
|---|---|---|
| Extensions sous Windows (UC-38) : les 27 parcours fonctionnels passent sur Windows réel, les 10 cas natifs restent « non testés » (instrumentation exclue par la revue A/B : ni injection, ni écriture de mémoire distante) | A. Garder les extensions désactivées sous Windows (état actuel) ; B. Commander l'instrumentation native (nouvelle attribution, revue B/C, exécution facturable) ; C. Activer sans les cas natifs | **A** tant qu'aucune équipe n'a besoin des extensions sous Windows ; B si le besoin apparaît. C déconseillé (garanties du bac à sable non prouvées). |
| Durabilité du point de synchronisation sur disque lent : une validation sur disque par opération (≈ 4 synchronisations), lent sur un disque lent (envoi désormais repris par lots réduits, sans échec) | A. Garder (état actuel) ; B. Valider par lot (une validation par requête, points de reprise par opération ; un arrêt brutal fait perdre le lot en cours, que le poste renvoie) ; C. Journal WAL et synchronisation réduite au point | **A** jusqu'à une mesure sur la machine virtuelle Windows 11 (recette 12B) ; B si la mesure montre une attente gênante. C déconseillé (garantie de durabilité affaiblie, point parfois sur partage réseau). |
| Délai de 30 s par requête au point et bornes de l'envoi (16 reprises, 30 min) | A. Garder ; B. Les rendre réglables par l'administrateur du point | **A** (valeurs prudentes ; un point muet est dit en ≈ 4,5 min au lieu de 30 s). |
| Dossier de travail resté après un succès (export de modèle, export ou aperçu PDF, import exécuté) : tracé sur la sortie d'erreur du poste seulement, faute de champ d'avertissement dans les contrats d'API | A. Ajouter un champ `warnings` aux contrats concernés et l'afficher (chantier de coordination, écran compris) ; B. Laisser la trace technique | **A** (une copie des données de la personne ne doit pas rester sans qu'elle le sache ; cas rare, verrou durable seulement). |
| Anomalie amont : `rmSync` du Node d'Electron (libc++) refuse les fichiers en lecture seule sous Windows ; le correctif d'Electron (nodejs/node#64453) ne couvre pas ce cas d'après les sources | A. Signaler l'anomalie au projet Electron/Node (publication externe, à votre accord) ; B. Ne rien signaler (le produit ne dépend plus de `rmSync` pour ces dossiers) | **A** après confirmation par la sonde de la recette (codes fermés, sans donnée du projet). |
| Verrous de format ancien sous Windows : fenêtre résiduelle face à un ancien binaire lancé au même instant (`CORR-DATA.md`) | A. Accepter la fenêtre ; B. Retirer sous Windows la compatibilité avec les verrous fichiers des anciennes versions (migration imposée à l'installation) | **B** à la prochaine version installée, la diffusion étant encore restreinte (7A). |
| Recette humaine et performance réelle | Machine virtuelle Windows 11, compte standard, micro réel, Office (12B) | Prochaine étape utile : les exécutions hébergées ne remplacent ni un compte standard Windows 11, ni Office, ni un micro. |
| Sortie de l'équipe, inscription et déménagement pendant une synchronisation (relecture croisée du 2026-10-16 : une sortie pendant un envoi repris faisait refuser pour toujours des opérations au point) | A. Refuser ces changements pendant un cycle, avec un message (état actuel, jusqu'à ≈ 30 min d'envoi plus la réception) ; B. Annuler le cycle en cours puis faire le changement | **A** (aucune perte possible ; B demande une annulation propre de l'envoi, à concevoir et éprouver). |
| Taille d'une version « modifiée hors application » (relecture croisée : lecture sans borne, motif faux au-delà de 2 Gio) | A. Borne de 50 Mo, comme l'import et les lecteurs du module (état actuel : au-delà, génération, import d'une version et archivage de ce document refusés tant que la copie n'est pas réduite) ; B. Borne propre aux versions externes (par exemple 2 Gio - 1), lue en mémoire | **A** (cohérent avec le reste du module ; B charge des centaines de Mo dans le processus principal). |
| Document OneNote modifié qu'un poste ne peut pas relire (sous Windows, lecteur non activé) : refus affiché à chaque retour dans l'application | A. Garder (état actuel, antérieur à la relecture) ; B. Le passer sans message au relevé automatique et ne le signaler que sur demande (« Vérifier les fichiers modifiés », « Relire »), comme une copie trop volumineuse | **B** (même règle que pour les autres copies que le relevé automatique ne peut pas enregistrer ; la liste montre toujours « Modifié hors application »). |
| Point de montage dans une ancienne copie d'espace (« dossier NTFS monté ») : le retrait refuse de le parcourir (`EXDEV`), la copie reste et le réalignement suivant est refusé jusqu'au démontage | A. Refuser partout (état actuel) ; B. Sous Windows, retirer le point de montage lui-même sans le parcourir (démonte sans toucher au volume d'après libuv, non vérifié) | **A** (cas rare ; B suppose une vérification sous Windows réel avant toute adoption). |
| Rejeu sous le Node d'Electron incomplet (lecteur Access, export de modèle, conversions, état réduit du point non rejoués) | A. Poser `process.defaultApp` pour cette seule étape de la recette et y remettre ces essais (montage des essais modifié) ; B. S'en tenir aux preuves Linux et au parcours de l'application installée | **A** (preuve réelle sous Windows de corrections aujourd'hui démontrées par imitation seulement). |
| Connecteurs WebDAV et CalDAV : reprise automatique d'une lecture coupée sur une connexion gardée ouverte (recette Windows 38948936384 ; la revue MC27-M-1 demandait une décision avant toute reprise dans le transport) | A. Garder la reprise unique des lectures (état actuel : `GET`, `HEAD`, `OPTIONS`, `PROPFIND`, jamais une écriture, jamais au premier échange) ; B. La retirer (la personne relance l'analyse) ; C. Reprendre aussi les écritures conditionnelles (`If-Match`) | **A** (RFC 9112 § 9.3.1 ; aucune écriture renvoyée). C déconseillé : un `412` trompeur si la première écriture avait été appliquée. |
| Durcissement NTFS : la pose efface sans trace un refus explicite qu'un administrateur aurait posé pour le compte courant (constaté sur la SDDL relue, recette Windows 38973630195 ; supposé pour SYSTEM) | A. Garder (état actuel : pleins droits au compte courant et à SYSTEM, conformément à la décision ; accès ouvert à personne d'autre) ; B. Le tracer au journal de l'espace (« refus du compte courant levé par le durcissement ») | **B** (effacement constaté ; traçabilité d'un changement de droits fait par l'application). |
| Recette Excel/XLSB sur la machine virtuelle Windows 11 (décision 12B ; outillage `FMT.recette-excel-vm` porté de la PR #13, vérifié sous Linux seulement, jamais exécuté sous Windows) : conditions avant le premier passage | A. Préalables techniques d'abord, par la coordination : observateur créé suspendu, `native-lifetime.ps1` compilé et lancé sous Windows, `Value2` et `CountA` confirmés sur les cellules texte et vides, puis passage sur la VM avec un compte standard dédié et un instantané restaurable ; droit d'usage et d'automatisation d'Office établi par le propriétaire, sans achat implicite (`-OfficeUseAuthorized` n'est qu'une déclaration) ; B. Lancer `native-lifetime.ps1` sur le runner Windows hébergé sous un compte standard jetable, comme X4 (étape de workflow à ajouter, exécution facturable) avant la VM ; C. Différer la recette Excel (FONC-004 reste ouverte) | **A**, avec B en complément si le propriétaire autorise l'exécution hébergée : la VM reste la seule preuve Excel ; aucun verdict `OBSERVED_MATCH` n'a encore été obtenu. |
