# Chantier #7 — polices ODB : candidat et preuves locales

**Date : 14 octobre 2026. Statut : candidat livré sur branche, chantier ouvert.**

Branche : `reprise/2026-10-14-odb-nonregression`.
Base conservée : `132e18f3004fd6b19712db7f6cad5f50e7263595`.
Le fichier racine `SUIVI_REPRISE_PROJECTOS.md` conserve les autres travaux et leurs critères de clôture.

## 1. Problème retrouvé et distinction historique

Le journal Codex rapporte une installation fictive dont les polices de l’hôte
étaient masquées au profit d’OpenSymbol, puis une correction globale dont le
surcoût affectait la matrice des formats. Les dernières modifications locales
ne sont pas récupérées. Les 4 366 tests réussis, 36 ignorés et un timeout de cinq
minutes restent des résultats historiques, non rejoués dans ce chantier.

Les sources distantes vérifiées permettent d’établir un mécanisme précis :
`runtimeForTest` préfère le répertoire de polices du runtime préparé et
`prepareE2eInstallation` réutilise ce même choix pour l’installation de bureau.
Un runtime préparé ne contenant qu’OpenSymbol masque donc les polices complètes
lors de cette installation fictive. Le lecteur applicatif lui-même n’est pas
modifié ici.

Cette base distante utilisait déjà le choix restreint pour les tests de données.
Le candidat n’est donc **pas une accélération mesurée par rapport à cette base** :
il corrige le choix du profil de bureau sans imposer à tous les tests le choix
global de polices annoncé dans le dernier environnement Codex inaccessible.

## 2. Modifications limitées aux fixtures existantes

| Fichier | Modification |
|---|---|
| `tests/fixtures/imports/odb/runtime.ts` | Paramètre optionnel `fontProfile: 'data' \| 'desktop'`, défaut `data`. Refus explicite des profils invalides. Seul le slot `fonts` choisit `/usr/share/fonts` dans le mode `desktop`. |
| `tests/fixtures/imports/odb/e2e-installation.ts` | Appel explicite au profil `desktop`. Le reste de l’installation et du montage est inchangé. |

Le profil `data` conserve exactement le choix historique : répertoire préparé
s’il existe, sinon répertoire de l’hôte. Ce fallback n’est pas une garantie de
petit volume : le prérequis du runtime de tests reste à vérifier dans la recette
complète. Le profil `desktop` échoue si les polices de l’hôte sont indisponibles,
sans les remplacer silencieusement.

Aucun cache des empreintes, suppression d’assertion, augmentation du délai,
changement de liste de montages, modification de `src/**` ou assouplissement
du confinement. Les autres slots, configurations Firebird, realpaths et
contrôles applicatifs avant/après chaque lecture restent inchangés.

## 3. Tests ciblés réellement exécutés

```sh
node --experimental-vm-modules --test tests/odb-fonts/profile.node.mjs
```

Le chargeur exécute le code TypeScript réel des fixtures après effacement des
types avec Node 22.16.0. Les accès aux fichiers temporaires sont réels ; les
imports applicatifs sont des doublures explicites. Les essais d’appel de
l’installation s’arrêtent avant toute création d’espace de noms. Ce dispositif
n’est ni une compilation TypeScript complète ni une qualification du lecteur.

| Exécution | Résultat |
|---|---|
| Même suite finale sur les fixtures originales | 28 tests : 15 réussis, 13 échoués, 0 ignoré ; exit 1 |
| Même suite sur les fixtures candidates | 28 tests : 28 réussis, 0 échoué, 0 ignoré ; exit 0 |
| Première exécution depuis une copie propre | Arrêt de Node par SIGSEGV avant résultat de la suite ; exit 1 |
| Trois exécutions suivantes de la même copie, sans changement de sources | 28 réussis à chaque passage, aucun échec ni ignoré |

L’arrêt SIGSEGV reste **non expliqué**, et non « corrigé » par les exécutions
suivantes. Aucun résultat négatif n’est remplacé ; les journaux sont conservés.
Une recherche documentaire n’a pas établi de défaut amont correspondant à ce
cas : aucune attribution précise à Node, à son effaceur de types ou aux VM
n’est retenue. La stabilité doit être recontrôlée sur le runtime de CI prévu.
Les répétitions ne sont pas additionnées comme de nouveaux tests distincts.

La suite couvre les profils, l’absence d’état global, les appels intercalés,
les profils invalides avant tout effet de bord, les runtimes absents, le
fallback existant, les liens du répertoire préparé, les autres montages,
les configurations Firebird, l’absence de lecture de polices par le sélecteur,
et le choix du profil de bureau même dans la recette de refus du bwrap interne.

## 4. Témoin Fontconfig réellement exécuté

```sh
node --experimental-vm-modules tests/odb-fonts/fontconfig-witness.mjs
```

Le témoin crée un runtime synthétique contenant une copie temporaire d’une
police OpenSymbol réellement installée. Fontconfig lit seulement le répertoire
sélectionné, avec une configuration et un cache privés. Les résultats dont le
realpath sort de ce répertoire sont exclus. Les fichiers temporaires sont
supprimés ; aucune police système n’est fournie dans la livraison.

| Profil | Fichiers ordinaires | Octets inventoriés | 日 U+65E5 | 测 U+6D4B | 😀 U+1F600 |
|---|---:|---:|---:|---:|---:|
| `data` | 1 | 208 872 | 0 face | 0 face | 0 face |
| `desktop` | 2 582 | 832 936 339 | 55 faces | 36 faces | 9 faces |

Le corpus desktop contient en outre 179 liens symboliques, inventoriés par leur
texte sans suivre leur destination. Une première version trop restrictive du
témoin les refusait ; cet échec est conservé et n’est pas un défaut du produit.
Le témoin exécuté contre la base originale ne distinguait pas les deux profils
et échouait. Avec le candidat, les assertions de sélection et de couverture
ci-dessus passent.

Trois hachages successifs par profil conservent la même empreinte. Dans cette
mesure locale : médiane d’environ 1,6 ms pour `data` et 3 750 ms pour `desktop`.
Les durées sont sensibles aux caches et à la charge ; le hachage du témoin
n’est pas le vérificateur complet du produit. Le rapport de volumes 3 987,78
**ne signifie pas un gain de vitesse de ProjectOS** et ne démontre pas la
résolution du timeout de cinq minutes. La disponibilité d’une face Fontconfig
ne prouve pas non plus le rendu effectif d’une image Electron, le façonnage du
texte ou toutes les séquences emoji.

## 5. Ce qui bloque encore la clôture de #7

- Faire la revue indépendante et le contrôle multi-branches prescrits avant intégration. Aucune auto-revue n’est renommée revue indépendante.
- Recontrôler le chargeur de tests après son arrêt SIGSEGV isolé et exécuter le typage complet sur les dépendances verrouillées du projet.
- Préparer le runtime complet qualifié, puis exécuter les deux moteurs HSQLDB/Firebird avec le véritable confinement obligatoire. Le bwrap requis n’est pas installé dans cet environnement.
- Vérifier le vrai paquet Electron avec les mêmes données : japonais/emoji, aperçu, original, annulation, persistance et redémarrage. La simple lecture Fontconfig ne suffit pas.
- Vérifier les liens des polices dans les espaces de noms et les quotas du runtime complet, notamment la limite globale de 2 Gio. Aucun relèvement de limite n’est proposé.
- Rejouer la matrice des formats et `npm run verify` au complet, sans changer les cinq minutes, sans retirer d’assertion ni modifier la matrice à la main.
- Rapprocher les changements locaux Codex non récupérés et intégrer seulement après les contrôles nécessaires. FONC-002 reste partielle ; FONC-004 reste ouverte.

Les binaires Fontconfig sont disponibles ici, mais le clone complet, ses
dépendances verrouillées et la préparation de l’ancien runtime ne le sont pas.
La résolution DNS du terminal vers GitHub, npm et Debian a échoué ; les sources
ci-dessus sont récupérées par le connecteur GitHub. Ces limites ne sont pas
compensées par une désactivation du sandbox ou un faux succès des tests sautés.

## 6. Livraison et provenance

`validation.json` contient les empreintes des fichiers testés et les résultats
structurés. `fontconfig-witness.json` contient les mesures. Les journaux bruts,
positifs comme négatifs, restent dans `logs/` dans l’archive de livraison.
Le dépôt publie leur manifeste d’empreintes ; les journaux bruts sont fournis
dans le ZIP joint à la conversation. Ils ne contiennent que les données
et chemins de la recette synthétique, pas les fichiers personnels du propriétaire.

Blobs originaux contrôlés :
- `runtime.ts` : `0cf40834a23fdda7a7fa896b2fdbc87f3e95ebb3` ;
- `e2e-installation.ts` : `663d03cf3c264209386de443eceff7ff4eda762f` ;
- ancien suivi : `a29d171661c9f73569501c78c8486cc05d67c3b1`.

Aucun achat, runner, tâche distante, workflow, dépendance, licence, branche
`main` ou activation Windows modifié. La proposition reste sur sa branche et
ne ferme pas l’issue #7. Le suivi conserve tous les autres chantiers ouverts.

Références primaires consultées pour le dispositif de test :
- Node.js : https://nodejs.org/download/release/v22.16.0/docs/api/module.html#modulestriptypescripttypescode-options
- Node.js VM : https://nodejs.org/download/release/v22.16.0/docs/api/vm.html
- Fontconfig : https://fontconfig.pages.freedesktop.org/fontconfig/fontconfig-user.html
