# Revue de la supervision Excel, de la publication et du contrôle final

Date : 14 octobre 2026. Base : `7919ec7ea3837533d360d159a1e98d75e59d617d`.
**VERDICT : vérification incomplète — candidat non intégrable sans qualification native et revue indépendante.**

Cette revue est réalisée par l’auteur des changements dans la présente conversation. Elle est contradictoire mais PAS indépendante. Aucun avis d’approbation d’un tiers, scan externe ou contrôle multi-branches complet n’est inventé.

## Périmètre réellement examiné

Préparateur, producteur TS, précontrôle et comparateur XLSB/Excel existants ; nouveau superviseur PowerShell, helper C#, protocole de gate, validateur de reçus, publication et vérificateur final ; tests associés. Les autres modules produit et les branches ONE/X4/ODB n’ont pas été fusionnés ni audités dans cette revue.

## Constats et corrections candidates

| Id | Constat | Traitement / preuve | Limite |
|---|---|---|---|
| EXR-01 | Le contrôle Git antérieur ignorait les fichiers non suivis ; un import pouvait être masqué sans rendre ce contrôle rouge. | Le nouveau contrôle refuse fichiers non suivis et ignorés sous src/scripts, liens suivis et sous-modules ; tests avec de vrais dépôts Git et fichiers de masquage. | Le scénario d’export complet n’a pas été exécuté ; intégrité de node_modules à obtenir de l’installation verrouillée. |
| EXR-02 | Un contenu concordant et un retour de Quit ne prouvent pas la sortie du processus Excel. | Nouveau rapport de cycle de vie obligatoire au contrôle final ; tests refusant timeout, Job non vide, worker/Excel vivants, absence de rapport et rapport remplacé. | Les reçus des tests sont synthétiques ; vérité des appels natifs non démontrée ici. |
| EXR-03 | Une instance dont l’identité est refusée ne doit pas recevoir Quit dans un finally. | Garde instanceApproved ajoutée ; une instance non vide est refusée avant enregistrement et modification des options. Gardes textuelles de l’ordre d’appel. | Pas de reproduction COM/Excel ; vérifier les effets de ReleaseComObject sur l’installation réelle. |
| EXR-04 | Une activation COM peut rester bloquée avant la remise du HWND, hors du Job du worker. | Échec explicite CLEANUP_UNPROVEN et aucune recherche destructive d’un Excel « probable ». Documenter restauration de la VM. | Risque non supprimé, pas de garantie de nettoyage d’une instance non identifiée ; bloque une revendication de qualification complète. |
| EXR-05 | Des fichiers partiellement produits ne doivent pas être consommés comme un lot réussi. | Publication réservée exclusivement, marqueur INCOMPLETE refusé, manifeste écrit en dernier, recontrôle des sources ; véritables IO et tests de collisions/échecs. | Les fichiers utilisés par ces tests de publication sont factices, pas des XLSB. |
| EXR-06 | Une lecture de quatre octets PK ne démontre pas la structure XLSB. | Le producteur utilise aussi le lecteur ZIP existant pour vérifier les parties workbook.bin/sheet*.bin et les CRC. | Code TS transpilé syntaxiquement, pas d’exécution avec le vrai exporteur ni d’ouverture Excel. |
| EXR-07 | La remise des fichiers de gate ne doit pas exposer un JSON partiellement écrit. | Écriture sur fichier temporaire puis déplacement sans écrasement ; lecture bornée et canonique. | Inspection de source seulement pour la variante PowerShell, aucune recette Windows. |
| EXR-08 | SafeHandle.Dispose ne doit pas être remplacé par une preuve fictive de succès natif. | Le retour de CloseHandle est conservé et conditionne jobClosed ; attente et arrêt utilisent les handles détenus, non un PID recherché après coup. | C# non compilé/exécuté ; erreurs Win32 à injecter dans la recette native. |
| EXR-09 | Un rapport pourrait changer entre deux lectures de vérification. | Empreinte de l’observation recontrôlée après comparaison et empreinte du reçu de supervision recontrôlée ; rejet des remplacements de contenu dans les tests. | Pas une preuve d’authenticité d’un fichier de provenance inconnue. |

## Résultats des essais de cette passe

- Les 80 tests de la livraison d’origine sont repassés avant modification.
- Première nouvelle suite : 51/52 réussis ; une garde textuelle était trop large et détectait `GetActiveObject` dans un commentaire disant de ne pas l’utiliser. Correction du test, pas d’une utilisation réelle de cette API. Journal rouge conservé.
- Suite finale : 136/136 réussis, aucune erreur, aucun test ignoré ; 7 contrôles sont textuels, pas natifs.
- Même suite rejouée depuis une copie propre des fichiers livrés : 136/136 réussis, aucun échec ni test ignoré. Journal et empreinte dans `validation.json`.
- JavaScript : contrôles de syntaxe réels. TypeScript 5.8.3 : transpilation syntaxique du producteur, pas typage complet.
- Le préparateur complet est essayé dans ce répertoire partiel et refuse avant création de sortie. Ce refus n’est ni un export réussi ni un défaut du moteur.

## Bloquants de revue encore ouverts

1. PowerShell >=7.4 / C# / Win32 non analysés ni exécutés. Les gardes textuelles ne suffisent pas.
2. Association d’Excel à un Job déjà occupé par le worker : compatibilité à vérifier sur l’installation réelle, notamment si Excel est déjà dans un autre Job. Un refus reste un échec, aucune option de breakaway ni atténuation des protections n’est ajoutée.
3. Fenêtre précédant l’identification COM et éventuels processus/brokers Office extérieurs au Job : aucune preuve de leur terminaison. Un nettoyage des processus suivis n’est pas un nettoyage global de toute l’installation Office.
4. HWND Long signé selon le marshalling COM : vérifier les valeurs effectives et l’architecture x64. Toute valeur non admise est refusée, pas tronquée silencieusement.
5. Exports réels, ouverture Excel, formats, chaînes vides et dates, refus/annulation/UI/paquet, non-régression de l’assemblage à exécuter.
6. Revue indépendante A/B/C, contrôle des responsabilités/chevauchements sur toutes les branches et typage complet à conclure avant fusion.
7. Vérifier disponibilité et droits Office de la session interactive dédiée. Aucun achat, installation ou forfait nouveau n’est engagé par le code.

Les statuts FONC-002 et FONC-004 ne sont pas fermés. La revue n’assouplit aucune attente pour obtenir une suite verte.
