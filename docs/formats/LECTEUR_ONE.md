# Lecture des sections OneNote dans Documents

État : en développement, sous-lot ONE-DOCS du 13 octobre 2026. Pré-livraison : 33 essais de stockage/protocole/courses et 59 régressions Documents réussis, typage réussi ; cinq essais du vrai lecteur et le parcours Electron restent à exécuter après livraison du composant. Ce document ne déclare encore aucun support de format vérifié.

Un fichier `.one` est importé comme document du projet. Project OS conserve le fichier entier, octet pour octet, et ses versions antérieures. Le lecteur local prépare un texte pour la recherche et l'action « Aperçu du texte ». Les pages restent séparées ; Project OS ne devient pas un éditeur OneNote.

La lecture F1 conserve les paragraphes et les libellés de liens sous forme de texte. Elle ne montre pas leur mise en forme, les images ni les pièces jointes. Les limites réellement constatées sont affichées dans l'aperçu et dans la note de version. Les cibles des liens ne sont jamais activées. Les auteurs techniques ne sont pas ajoutés à l'index, mais l'original les conserve éventuellement : un import n'anonymise pas ce fichier.

Les tableaux ne seront acceptés qu'après une preuve binaire réelle de leur lecture dans le bon ordre. L'encre, les équations, les contenus inconnus ou les avertissements du parseur entraînent un refus explicite de la lecture entière ; aucun aperçu partiel ne doit être présenté comme complet. Un fichier illisible ou protégé n'est pas identifié comme déchiffrable. Les collections `.onetoc2` et `.onepkg` ne sont pas prises en charge.

L'original fourni au lecteur et celui conservé par Documents proviennent de la même capture par descripteur, limitée à 16 Mio. Une lecture asynchrone ne relit pas le chemin source avant l'enregistrement. Les droits, le compte et l'espace actif sont réexaminés avant toute écriture ou restitution du texte.

Une modification faite dans l'éditeur du poste suit la synchronisation Documents. Si sa lecture échoue, la copie modifiée reste intacte et l'ancienne version consultable ; aucune nouvelle version faussement indexée n'est créée. Une modification simultanée de la copie ou de la version entraîne un conflit à réessayer.

Le composant doit être préparé avec l'application, avec son manifeste, ses licences et ses sources couvertes par MPL-2.0. Son manifeste est comparé à une empreinte intégrée au build de l'application, puis tous ses fichiers sont vérifiés. Aucun téléchargement n'est réalisé à l'import. Son absence, une empreinte différente ou des limites natives indisponibles produisent un diagnostic, jamais un import vide réussi. Le statut Windows ne peut pas être déduit des essais Linux.

La qualification exigée comprend le vrai moteur, un corpus binaire fictif redistribuable, import/version/aperçu/recherche/réouverture dans l'API et Electron, ainsi que les erreurs et courses. Les tests de stockage utilisant de simples octets fictifs sont distincts et ne constituent pas une preuve de lecture ONE.
