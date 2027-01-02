; -----------------------------------------------------------------------------
; Installateur : dossier du programme, place libre, contrôle de la copie, échange avec la version en place
; (audits du 30 et du 31/12/2026, D-1300 à D-1305, D-1451). Inclus par `customHeader` (build/installer.nsh), donc avant la section
; d'installation d'electron-builder. Dans l'ordre, dans tous les modes (assistant, silencieux, élevé) :
;   1. section « -preparer » : posPrepare contrôle tout ce qui peut l'être et ferme l'application, sans toucher à la version en place ;
;   2. posBeginCopy : la section d'electron-builder copie alors dans ${POS_NEW}, un dossier de travail ;
;   3. posSwap : la copie est contrôlée, puis prend la place de l'ancienne version par de simples changements de nom ;
;   4. raccourcis et inscription d'electron-builder, puis posVerifyCopy.
; Un arrêt, un disque plein ou un antivirus pendant 1 et 2, qui durent presque tout le temps, laisse la version en place comme elle était.
; -----------------------------------------------------------------------------
!include WordFunc.nsh
!include StrContains.nsh

; Codes de sortie, décrits dans docs/exploitation/GUIDE_DSI.md. 0 : réussi ; 1 : annulé ; 2 : arrêté par electron-builder.
!define POS_EXIT_FOLDER 3
!define POS_EXIT_SPACE 4
!define POS_EXIT_OLD 5
!define POS_EXIT_COPY 6
!define POS_EXIT_OPEN 7
!define POS_EXIT_KEPT 8
!define POS_EXIT_WINDOWS 9

; Ce qu'une version de Project OS pose à la racine de son dossier. Les noms des versions passées restent dans cette liste : elle sert
; à reconnaître un dossier qui ne contient que le programme, et à retirer une version dont le désinstallateur vide tout le dossier.
!define POS_ROOT_1 "|locales|resources|${APP_EXECUTABLE_FILENAME}|${UNINSTALL_FILENAME}|uninstallerIcon.ico|LICENSE.electron.txt|LICENSES.chromium.html|"
!define POS_ROOT_2 "|chrome_100_percent.pak|chrome_200_percent.pak|resources.pak|icudtl.dat|snapshot_blob.bin|v8_context_snapshot.bin|vk_swiftshader_icd.json|"
!define POS_ROOT_3 "|d3dcompiler_47.dll|dxcompiler.dll|dxil.dll|ffmpeg.dll|libEGL.dll|libGLESv2.dll|vk_swiftshader.dll|vulkan-1.dll|elevate.exe|~pos-neuf|~pos-avant|~pos-fini|"

Var posVolume     ; disque d'un dossier
Var posFree       ; place libre de ce disque, en Mo
Var posText       ; phrase à dire
Var posExitCode
Var posHandle
Var posAnnounced  ; mode déjà annoncé dans l'assistant
Var posProposed   ; dossier proposé par l'installateur, sans /D=
Var posOther      ; installation pour tous : dossier de la version du compte, à remplacer aussi
Var posKeepLinks  ; "1" si la personne avait enlevé le raccourci du Bureau de la version en place, puis celui du menu Démarrer
Var posKeepMenu
Var posPlace      ; dossier de la version en place, ou $INSTDIR
Var posTarget     ; $INSTDIR, pendant que la copie va dans ${POS_NEW}
Var posUnlisted   ; "1" : la liste d'une version en place n'a pas pu être écrite
Var posStep       ; "copie" tant que rien n'a été échangé : tout arrêt laisse la version en place
Var posLocation   ; inscription de la version en place, retirée le temps qu'electron-builder renonce à lancer son désinstallateur
Var posUninstall
Var posUninstallUser

; ----- Fins sans installation -----------------------------------------------------------------------------------------------

; Retire les dossiers vides que ce lancement a créés pour $INSTDIR : electron-builder crée celui de /D= dès le départ, avant tout contrôle.
; Un dossier plus ancien que ce lancement, même vide, est à la personne et reste.
Function posForgetFolder
  SetOutPath $TEMP ; le dossier courant ne peut pas être retiré
  System::Call 'kernel32::GetProcessTimes(p -1, *l .r1, *l .r3, *l .r3, *l .r3)'
  System::Call '*(i, l, l, l, i, i) p .r4' ; WIN32_FILE_ATTRIBUTE_DATA
  StrCpy $2 $INSTDIR
  ${Do}
    System::Call 'kernel32::GetFileAttributesExW(w r2, i 0, p r4) i .r3'
    ${If} $3 = 0
      ${ExitDo}
    ${EndIf}
    System::Call '*$4(i, l .r3)'
    System::Int64Op $3 < $1
    Pop $3
    ${If} $3 = 1
      ${ExitDo}
    ${EndIf}
    ClearErrors
    RMDir "$2"
    ${If} ${Errors}
      ${ExitDo}
    ${EndIf}
    ${GetParent} "$2" $2
  ${LoopUntil} $2 == ""
  System::Free $4
  ClearErrors
FunctionEnd

; Copie arrêtée avant l'échange : retire ce qui a été copié. La version en place n'a pas bougé.
Function posCleanCopy
  ${If} $posStep == "copie"
    StrCpy $posStep ""
    StrCpy $INSTDIR $posTarget
    SetOutPath $TEMP
    RMDir /r "$INSTDIR\${POS_NEW}"
    ClearErrors
  ${EndIf}
FunctionEnd

; Mise à jour lancée par l'application : l'ancienne version est toujours là, elle se rouvre et dira que la mise à jour a échoué.
Function posReopen
  ${If} ${isForceRun}
  ${AndIf} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${StdUtils.ExecShellAsUser} $0 "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "open" ""
  ${EndIf}
FunctionEnd

; Dit $posText puis arrête avec $posExitCode. En silencieux, aucune fenêtre : un outil de déploiement lit le code.
Function posStop
  Call posCleanCopy
  ${If} $posExitCode == ${POS_EXIT_COPY}
  ${AndIf} ${isForceRun}
    ; Mise à jour lancée par l'application, et plus de programme pour le dire : la personne attend devant son écran (D-1451).
    MessageBox MB_OK|MB_ICONEXCLAMATION|MB_TOPMOST "$posText"
  ${ElseIf} $posText != "" ; vide : déjà dit
    MessageBox MB_OK|MB_ICONEXCLAMATION|MB_TOPMOST "$posText" /SD IDOK
  ${EndIf}
  ${If} $posExitCode != ${POS_EXIT_COPY}
    Call posReopen
    Call posForgetFolder
  ${EndIf}
  SetErrorLevel $posExitCode
  Quit
FunctionEnd

; Arrêts qui ne passent pas par posStop : fichier que NSIS n'a pas pu écrire (« Abandonner », ou tout de suite en silencieux), ou
; « Annuler » dans un message. Le code de sortie est déjà choisi par posBeginCopy.
Function posAbandon
  ${If} $posStep == "copie"
    Call posCleanCopy
    Call posReopen
    Call posForgetFolder
  ${EndIf}
FunctionEnd

Function .onInstFailed
  Call posAbandon
FunctionEnd

Function .onGUIEnd
  Call posAbandon
FunctionEnd

; Avant toute question : Electron demande Windows 10. La version est demandée au noyau, qui répond juste même en mode de compatibilité.
Function posCheckWindows
  System::Call '*(i 276, i, i, i, i, &w128) p .r1' ; OSVERSIONINFOW
  System::Call 'ntdll::RtlGetVersion(p r1) i .r2'
  System::Call '*$1(i, i .r3)'
  System::Free $1
  ${If} $2 = 0
  ${AndIf} $3 < 10
    StrCpy $posText "${PRODUCT_NAME} demande Windows 10 ou Windows 11, en version 64 bits. Cet ordinateur a une version plus ancienne.$\r$\n$\r$\nRien n'a été installé."
    StrCpy $posExitCode ${POS_EXIT_WINDOWS}
    Call posStop
  ${EndIf}
FunctionEnd

; ----- Dossier du programme --------------------------------------------------------------------------------------------------

; Pile : un dossier. Rend le même, écrit en entier, sans « .. » ni barre finale.
Function posFullPath
  Exch $0
  System::Call 'kernel32::GetFullPathNameW(w r0, i ${NSIS_MAX_STRLEN}, w .r0, p 0)'
  Push $1
  StrCpy $1 $0 1 -1
  ${If} $1 == "\"
    StrCpy $0 $0 -1
  ${EndIf}
  Pop $1
  Exch $0
FunctionEnd

; Pile : un nom. Rend "1" si une version de Project OS pose ce nom à la racine de son dossier.
Function posIsOwnName
  Exch $0
  Push $1
  Push $2
  StrCpy $1 "0"
  ${WordFind} "${POS_ROOT_1}" "|" "E/$0" $2
  ${IfNot} ${Errors}
    StrCpy $1 "1"
  ${EndIf}
  ${WordFind} "${POS_ROOT_2}" "|" "E/$0" $2
  ${IfNot} ${Errors}
    StrCpy $1 "1"
  ${EndIf}
  ${WordFind} "${POS_ROOT_3}" "|" "E/$0" $2
  ${IfNot} ${Errors}
    StrCpy $1 "1"
  ${EndIf}
  ClearErrors
  StrCpy $0 $1
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

; Pile : un dossier. Rend le premier nom qui n'est pas à Project OS, ou "" (dossier absent, vide, ou programme seul).
Function posForeignName
  Exch $0
  Push $1
  Push $2
  Push $3
  StrCpy $3 ""
  FindFirst $1 $2 "$0\*.*"
  ${DoWhile} $2 != ""
    ${If} $2 != "."
    ${AndIf} $2 != ".."
      Push $2
      Call posIsOwnName
      Pop $3
      ${If} $3 == "1"
        StrCpy $3 ""
      ${Else}
        StrCpy $3 $2
        ${ExitDo}
      ${EndIf}
    ${EndIf}
    FindNext $1 $2
  ${Loop}
  FindClose $1
  ClearErrors
  StrCpy $0 $3
  Pop $3
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

; Note le dossier proposé : une désinstallation a pu y laisser un fichier de la personne, il convient quand même.
Function posPropose
  !insertmacro GetDParameter $R0
  StrCpy $posProposed ""
  ${If} $R0 == ""
    Push $INSTDIR
    Call posFullPath
    Pop $posProposed
  ${EndIf}
FunctionEnd

; Juge le dossier $0 : $posText = "" s'il convient, sinon la raison. L'emplacement déjà tenu par Project OS et celui que l'installateur
; propose conviennent même s'ils contiennent autre chose : on n'y touche qu'aux fichiers du programme.
Function posJudgeFolder
  Push $1
  Push $2
  StrCpy $posText ""
  ${If} $installMode == "all"
    ; Pour tous les comptes : la place que Windows prévoit pour un programme commun.
    Call posInPrograms
    ${If} $R0 != "1"
      StrCpy $posText "Pour tous les comptes de cet ordinateur, ${PRODUCT_NAME} s'installe seulement dans Program Files :$\r$\n$PROGRAMFILES64\${APP_FILENAME}"
    ${Else}
      Call posRealPlace
      ${If} $1 != ""
        StrCpy $posText "Pour tous les comptes de cet ordinateur, ${PRODUCT_NAME} s'installe seulement dans un vrai dossier de Program Files. Celui-ci est un lien :$\r$\n$0$\r$\nIl mène à :$\r$\n$1"
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ReadRegStr $1 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${If} $1 != ""
    Push $1
    Call posFullPath
    Pop $1
  ${EndIf}
  ${If} $installMode != "all"
    ReadRegStr $2 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${If} $2 != ""
      Push $2
      Call posFullPath
      Pop $2
      ${If} $0 == $2
        StrCpy $posText "Ce dossier est celui de ${PRODUCT_NAME} installé pour tous les comptes de cet ordinateur :$\r$\n$0"
      ${EndIf}
    ${EndIf}
  ${EndIf}
  StrLen $2 $0
  IntOp $2 $2 + ${POS_PLUS_LONG}
  IntOp $2 $2 + ${POS_WORK_LONG}
  ${If} $2 > 258 ; barre comprise, Windows s'arrête à 259 caractères
    StrCpy $posText "Le chemin de ce dossier est trop long pour Windows :$\r$\n$0"
  ${EndIf}
  ${If} $posText == ""
  ${AndIf} $0 != $1
    ; Places où l'application propose de ranger les Espaces de travail (src/backend/modules/backup/synced-folder.ts).
    SetShellVarContext current
    ${If} $0 == "$DOCUMENTS\${PRODUCT_NAME}"
    ${OrIf} $0 == "$PROFILE\${PRODUCT_NAME}"
      StrCpy $posText "Ce dossier est celui où ${PRODUCT_NAME} range vos Espaces de travail :$\r$\n$0"
    ${EndIf}
    ${If} $installMode == "all"
      SetShellVarContext all
    ${EndIf}
    ${If} $posText == ""
    ${AndIf} $0 != $posProposed
      Push $0
      Call posForeignName
      Pop $2
      ${If} $2 != ""
        StrCpy $posText "Ce dossier contient déjà autre chose que ${PRODUCT_NAME} (« $2 ») :$\r$\n$0"
      ${EndIf}
    ${EndIf}
  ${EndIf}
  Pop $2
  Pop $1
FunctionEnd

; Assistant : place le programme dans un dossier à lui, à partir du dossier choisi. $posText = "" si c'est fait.
Function posChooseFolder
  Push $INSTDIR
  Call posFullPath
  Pop $3
  ; Un dossier déjà nommé d'après Project OS est pris tel quel ; un autre reçoit un sous-dossier.
  ${GetFileName} "$3" $4
  ${StrContains} $5 "${APP_FILENAME}" $4
  ${If} $5 == ""
    StrCpy $0 "$3\${APP_FILENAME}"
  ${Else}
    StrCpy $0 "$3"
  ${EndIf}
  Call posJudgeFolder
  ${If} $posText == ""
    StrCpy $INSTDIR $0
    Return
  ${EndIf}
  ; Dossier pris par autre chose : un sous-dossier propre au programme, montré avant de continuer.
  StrCpy $6 $posText
  StrCpy $0 "$3\${APP_FILENAME} (programme)"
  Call posJudgeFolder
  ${If} $posText != ""
    StrCpy $posText "$6$\r$\n$\r$\nChoisissez un autre dossier."
    Return
  ${EndIf}
  MessageBox MB_OKCANCEL|MB_ICONINFORMATION "$6$\r$\n$\r$\nLe programme aura son propre dossier :$\r$\n$0" IDOK posChooseAccepted
  StrCpy $posText "-" ; la personne préfère choisir : rien à ajouter
  Return
  posChooseAccepted:
  StrCpy $INSTDIR $0
FunctionEnd

; Pour tous les comptes : une installation d'avant la 0.10.11 hors de Program Files y revient à sa mise à jour.
Function posAllUsersFolder
  ${If} $installMode == "all"
    !insertmacro GetDParameter $R0
    ${If} $R0 == ""
      Push $INSTDIR
      Call posFullPath
      Pop $0
      Call posJudgeFolder
      ${If} $posText != ""
        StrCpy $INSTDIR "$PROGRAMFILES64\${APP_FILENAME}"
      ${EndIf}
    ${EndIf}
  ${EndIf}
FunctionEnd

; Écrit pour de vrai dans $INSTDIR, puis efface toute trace. $posText = "" si c'est possible : sinon l'ancienne version serait retirée pour rien.
Function posCheckWrite
  Push $1
  Push $2
  StrCpy $posText ""
  StrCpy $1 $INSTDIR
  ${DoUntil} ${FileExists} "$1\*.*" ; dernier dossier qui existe déjà
    ${GetParent} "$1" $2
    ${If} $2 == ""
    ${OrIf} $2 == $1
      ${ExitDo}
    ${EndIf}
    StrCpy $1 $2
  ${Loop}
  CreateDirectory "$INSTDIR"
  GetTempFileName $2 "$INSTDIR"
  ${IfNot} ${FileExists} "$INSTDIR\*.*"
  ${OrIfNot} ${FileExists} "$2"
    StrCpy $posText "${PRODUCT_NAME} ne peut pas écrire dans ce dossier :$\r$\n$INSTDIR"
  ${EndIf}
  ${If} $2 != ""
    Delete "$2"
  ${EndIf}
  StrCpy $2 $INSTDIR
  ${DoWhile} $2 != $1
    ${If} $2 == ""
      ${ExitDo}
    ${EndIf}
    RMDir "$2"
    ${GetParent} "$2" $2
  ${Loop}
  ClearErrors
  Pop $2
  Pop $1
FunctionEnd

; ----- Place libre -----------------------------------------------------------------------------------------------------------

; $0 : un dossier, existant ou non. Rend $posVolume et $posFree (« ? » si Windows ne répond pas).
Function posDiskOf
  Push $1
  Push $2
  StrCpy $1 $0
  ${Do}
    ${If} ${FileExists} "$1\*.*"
      ${ExitDo}
    ${EndIf}
    ${GetParent} "$1" $2
    ${If} $2 == ""
    ${OrIf} $2 == $1
      ${ExitDo}
    ${EndIf}
    StrCpy $1 $2
  ${Loop}
  ClearErrors
  System::Call 'kernel32::GetVolumePathNameW(w "$1\", w .s, i ${NSIS_MAX_STRLEN}) i .r2'
  Pop $posVolume
  StrCpy $posFree "?"
  System::Call 'kernel32::GetDiskFreeSpaceExW(w "$1\", *l .s, p 0, p 0) i .r2'
  Pop $1
  ${If} $2 <> 0
    System::Int64Op $1 / 1048576
    Pop $posFree
  ${EndIf}
  Pop $2
  Pop $1
FunctionEnd

; $posText = "" si la place suffit. Besoin au plus fort : le paquet et sa copie ouverte dans le dossier temporaire, la copie de
; l'installateur que fait electron-builder (retirée à la fin), puis le programme lui-même, à côté de la version en place, gardée jusqu'au bout.
Function posCheckSpace
  StrCpy $posText ""
  IntOp $1 ${APP_64_UNPACKED_SIZE} / 1024
  IntOp $1 $1 + 50 ; Mo : le programme et une marge
  StrCpy $2 0 ; Mo : l'installateur lui-même
  ClearErrors
  FileOpen $3 "$EXEPATH" r
  ${IfNot} ${Errors}
    FileSeek $3 0 END $2
    FileClose $3
    IntOp $2 $2 / 1048576
  ${EndIf}
  ClearErrors
  StrCpy $0 $INSTDIR
  Call posDiskOf
  StrCpy $4 $posVolume
  StrCpy $5 $posFree
  StrCpy $0 $TEMP
  Call posDiskOf
  ; $8 = besoin sur le disque du programme ; $9 = besoin sur celui des fichiers temporaires.
  StrCpy $8 $1
  IntOp $9 $2 * 2
  IntOp $9 $9 + $1
  ${If} $posVolume == $4
    IntOp $8 $8 + $9
  ${ElseIf} $posFree != "?"
  ${AndIf} $posFree < $9
    StrCpy $posText "le disque $posVolume (fichiers temporaires de Windows) demande $9 Mo libres pendant l'installation, il en reste $posFree"
  ${EndIf}
  ${If} $5 != "?"
  ${AndIf} $5 < $8
    StrCpy $posText "le disque $4 demande $8 Mo libres pendant l'installation, il en reste $5"
  ${EndIf}
  ${If} $posText != ""
    StrCpy $posText "Il n'y a pas assez de place : $posText.$\r$\n$\r$\nLibérez de la place, puis recommencez. Rien n'a été changé."
  ${EndIf}
FunctionEnd

; ----- Échange avec la version en place ------------------------------------------------------------------------------------------

; Ajoute une ligne à la liste ouverte dans $posHandle. Un disque plein ne doit pas donner une liste coupée : ce qu'elle oublierait resterait sur
; le chemin de la nouvelle version.
!macro posNote LINE
  ClearErrors
  FileWrite $posHandle "${LINE}$\r$\n"
  ${If} ${Errors}
    StrCpy $posUnlisted "1"
  ${EndIf}
!macroend

; Pile : un dossier sous $posFolder. Inscrit dans $posHandle ses fichiers, puis lui-même. Un lien n'est pas suivi.
Function posListFolder
  Exch $0
  Push $1
  Push $2
  Push $3
  Push $4
  FindFirst $1 $2 "$posFolder\$0\*.*"
  ${DoWhile} $2 != ""
    ${If} $2 != "."
    ${AndIf} $2 != ".."
      ; Un nom que la liste ne saurait pas écrire n'est pas à Project OS, dont tous les noms sont en lettres simples : laissé en place.
      System::Call 'kernel32::WideCharToMultiByte(i 0, i 0x400, w "$2", i -1, m .r4, i ${NSIS_MAX_STRLEN}, p 0, *i .r3)'
      ${If} $3 <> 0
        FindNext $1 $2
        ${Continue}
      ${EndIf}
      System::Call 'kernel32::GetFileAttributesW(w "$posFolder\$0\$2") i .r3'
      IntOp $3 $3 & 0x410 ; dossier (0x10), lien (0x400)
      ${If} $3 = 0x10
        Push "$0\$2"
        Call posListFolder
      ${ElseIf} $3 = 0x410
        !insertmacro posNote "D            $0\$2"
      ${Else}
        !insertmacro posNote "F            $0\$2"
      ${EndIf}
    ${EndIf}
    FindNext $1 $2
  ${Loop}
  FindClose $1
  !insertmacro posNote "D            $0"
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Pop $0
FunctionEnd

; Ajoute à la liste ce que la nouvelle version va remplacer dans $INSTDIR : posListOld n'a pas reconnu le reste d'une installation coupée net
; (« resources » sans app.asar), ni suivi un lien. Un fichier inscrit deux fois ne bouge qu'une fois.
Function posListKnown
  FileOpen $R9 "$PLUGINSDIR\fichiers.txt" r
  ${Do}
    Call posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${EndIf}
    ${If} ${FileExists} "$posFolder\$R8"
      StrCpy $R3 "F"
      ${If} ${FileExists} "$posFolder\$R8\*.*"
        StrCpy $R3 "D"
      ${EndIf}
      ${If} $R3 == $R6 ; un dossier de la personne au nom d'un fichier du programme n'est pas touché
        !insertmacro posNote "$R6            $R8"
      ${EndIf}
    ${EndIf}
  ${Loop}
  FileClose $R9
FunctionEnd

; Inscrit dans $posList les fichiers de programme trouvés dans $posFolder, quelle que soit la version.
Function posListOld
  FileOpen $posHandle $posList w
  !insertmacro posNote "#" ; une liste vide se distingue d'une liste illisible
  FindFirst $R1 $R2 "$posFolder\*.*"
  ${DoWhile} $R2 != ""
    Push $R2
    Call posIsOwnName
    Pop $R3
    ${If} $R3 == "1"
      ${If} $R2 == "resources"
      ${OrIf} $R2 == "locales"
        ; Un dossier de ce nom n'est au programme que s'il en a le contenu, et s'il est bien ici : un lien n'est pas suivi.
        System::Call 'kernel32::GetFileAttributesW(w "$posFolder\$R2") i .R3'
        IntOp $R3 $R3 & 0x400
        ${If} $R3 = 0
          ${If} ${FileExists} "$posFolder\$R2\app.asar"
          ${OrIf} ${FileExists} "$posFolder\$R2\*.pak"
            Push $R2
            Call posListFolder
          ${EndIf}
        ${EndIf}
      ${ElseIfNot} ${FileExists} "$posFolder\$R2\*.*"
        !insertmacro posNote "F            $R2"
      ${EndIf}
    ${EndIf}
    FindNext $R1 $R2
  ${Loop}
  FindClose $R1
  ${If} $posFolder == $INSTDIR
    Call posListKnown
  ${EndIf}
  FileClose $posHandle
  ClearErrors
FunctionEnd

; $0 : « compte » (version du compte, remplacée par une installation pour tous), « place » (version en place) ou « cible » (ce qui reste d'une
; autre dans $INSTDIR, quand le programme change de dossier). Rend $posFolder, "" si rien n'est à ranger là, $posList, et $posAside, où
; ranger ses fichiers le temps de l'échange : dans son dossier, donc sur le même disque. Installation pour tous : seulement si ce dossier est
; celui de Program Files, que Windows protège ; sinon dans le dossier de l'installateur, qu'un autre compte ne peut pas modifier.
Function posAsideOf
  ${If} $0 == "compte"
    StrCpy $posFolder $posOther
  ${ElseIf} $0 == "place"
    StrCpy $posFolder $posPlace
  ${Else}
    StrCpy $posFolder $INSTDIR
    ${If} $posPlace == $INSTDIR
    ${OrIf} $posOther == $INSTDIR
      StrCpy $posFolder ""
    ${EndIf}
  ${EndIf}
  StrCpy $posList "$PLUGINSDIR\$0.txt"
  StrCpy $posAside "$posFolder\${POS_OLD}"
  ${If} $posSecure == "1"
  ${AndIf} $posFolder != $INSTDIR
    StrCpy $posAside "$PLUGINSDIR\$0"
  ${EndIf}
FunctionEnd

; $1 = le dossier vide qui dit, dans $posAside, de quelle version viennent ses fichiers : celle qui est inscrite.
!macro posMark
  ReadRegStr $1 SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
  StrCpy $1 "$posAside\~v$1"
!macroend

; Range à part la version $0, sans lancer son désinstallateur : jusqu'à la 0.10.10, il vidait tout le dossier. $posProblem nomme un fichier
; retenu.
Function posSetAside
  StrCpy $posProblem ""
  StrCpy $posUnlisted ""
  Call posAsideOf
  ${If} $posFolder != ""
    Call posListOld
    ${If} $posUnlisted == ""
      !insertmacro posMark
      CreateDirectory "$1"
      ${IfNot} ${FileExists} "$1\*.*"
        StrCpy $posUnlisted "1"
      ${EndIf}
    ${EndIf}
    ${If} $posUnlisted == ""
      Call posMoveOut
    ${Else}
      StrCpy $posProblem $posList
    ${EndIf}
  ${EndIf}
FunctionEnd

; Retire de $posAside ses dossiers vides. Un fichier qui y serait encore ($posBroken) n'est jamais effacé ici, et garde sa marque : il est à
; remettre.
Function posTidyAside
  FileOpen $R9 $posList r
  ${Do}
    Call posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${ElseIf} $R6 == "D"
      RMDir "$posAside\$R8"
    ${EndIf}
  ${Loop}
  FileClose $R9
  ${If} $posBroken == ""
    !insertmacro posMark
    RMDir "$1"
  ${EndIf}
  RMDir "$posAside"
  ClearErrors
FunctionEnd

; Prend dans $posAside les fichiers de $posList et les met dans $posFolder. $posBroken nomme le premier qui n'a pas pu y aller.
Function posMoveIn
  ${If} $posFolder == $INSTDIR ; ailleurs, les dossiers sont restés
    FileOpen $R9 $posList r
    ${Do}
      Call posNextLine
      ${If} $R6 == ""
        ${ExitDo}
      ${ElseIf} $R6 == "D"
        CreateDirectory "$posFolder\$R8"
      ${EndIf}
    ${Loop}
    FileClose $R9
  ${EndIf}
  Call posMoveBack
FunctionEnd

; Remet la version $0. Un fichier déjà noté dans $posBroken y reste.
Function posPutBack
  Push $posBroken
  StrCpy $posBroken ""
  Call posAsideOf
  ${If} $posFolder != ""
    Call posMoveIn
    Call posTidyAside
  ${EndIf}
  Pop $1
  ${If} $1 != ""
    StrCpy $posBroken $1
  ${EndIf}
  ClearErrors
FunctionEnd

; Remet tout ce qui a été rangé à part. $posBroken nomme un fichier qui n'a pas pu revenir.
Function posPutBackAll
  StrCpy $posBroken ""
  StrCpy $0 "compte"
  Call posPutBack
  StrCpy $0 "place"
  Call posPutBack
  StrCpy $0 "cible"
  Call posPutBack
FunctionEnd

; Une installation précédente a été coupée net pendant l'échange : la version $0, encore rangée à part, revient à sa place avant toute autre
; chose. Même si la suite échoue ou si la personne annule, elle marche. Ce qui occupe sa place vient de l'échange coupé. Si une autre version a
; été inscrite depuis (réparation avec un installateur plus ancien, qui ne connaît pas ce dossier), ce n'est plus qu'un reste.
Function posRestoreCut
  Call posAsideOf
  ${If} $posFolder == ""
  ${OrIf} $posAside != "$posFolder\${POS_OLD}"
  ${OrIfNot} ${FileExists} "$posAside\*.*"
  ${OrIf} ${FileExists} "$posFolder\${POS_DONE}\*.*"
    Return
  ${EndIf}
  !insertmacro posMark
  ${IfNot} ${FileExists} "$1\*.*"
    CreateDirectory "$posFolder\${POS_DONE}"
    Return
  ${EndIf}
  SetOutPath $TEMP ; un dossier courant ne peut pas être retiré
  Push $posList
  Push $posFolder
  Call posStopChecked
  StrCpy $posUnlisted ""
  StrCpy $posFolder $posAside
  FileOpen $posHandle $posList w
  !insertmacro posNote "#"
  FindFirst $R1 $R2 "$posAside\*.*"
  ${DoWhile} $R2 != ""
    StrCpy $R3 $R2 2
    ${If} $R2 != "."
    ${AndIf} $R2 != ".."
    ${AndIf} $R3 != "~v" ; posMark
      ${If} ${FileExists} "$posAside\$R2\*.*"
        Push $R2
        Call posListFolder
      ${Else}
        !insertmacro posNote "F            $R2"
      ${EndIf}
    ${EndIf}
    FindNext $R1 $R2
  ${Loop}
  FindClose $R1
  FileClose $posHandle
  Pop $posFolder
  Pop $posList
  ${If} $posUnlisted != ""
    StrCpy $posText "Le disque des fichiers temporaires de Windows est plein.$\r$\n$\r$\nLibérez de la place, puis relancez cet installateur."
    StrCpy $posExitCode ${POS_EXIT_SPACE}
    Call posStop
  ${EndIf}
  StrCpy $posProblem ""
  FileOpen $R9 $posList r
  ${Do}
    Call posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${ElseIf} $R6 == "F"
    ${AndIf} ${FileExists} "$posAside\$R8"
      Call posHold
      ${If} $posHeldOk == "1"
        Delete "$posFolder\$R8"
      ${EndIf}
    ${EndIf}
  ${Loop}
  FileClose $R9
  Call posRelease
  Call posMoveIn
  Call posTidyAside
  ${If} $posBroken != ""
    Call posNoneLeft
  ${EndIf}
FunctionEnd

; Retire de $INSTDIR ce que posMoveIn vient d'y mettre : ce qui n'est plus dans ${POS_NEW}. La place était libre avant (posCheckRoom).
Function posTakeOut
  FileOpen $R9 $posList r
  ${Do}
    Call posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${EndIf}
    ${IfNot} ${FileExists} "$posAside\$R8"
    ${OrIf} $R6 == "D"
      Call posHold
      ${If} $posHeldOk != "1"
        ${Continue}
      ${EndIf}
      ${If} $R6 == "D"
        Call posDropFolder
      ${Else}
        Delete "$posFolder\$R8"
      ${EndIf}
    ${EndIf}
  ${Loop}
  FileClose $R9
  Call posRelease
  ClearErrors
FunctionEnd

; Retire le dossier $posFolder\$R8 s'il est vide. Un lien de $INSTDIR reste : Windows le retirerait même quand il mène à des fichiers.
Function posDropFolder
  System::Call 'kernel32::GetFileAttributesW(w "$posFolder\$R8") i .R3'
  IntOp $R3 $R3 & 0x400
  ${If} $R3 = 0
  ${OrIf} $posFolder != $INSTDIR
    RMDir "$posFolder\$R8"
  ${EndIf}
FunctionEnd

; $posProblem : ce qui occupe encore, dans $INSTDIR, la place d'un fichier ou d'un dossier de la nouvelle version ; "" si tout est libre.
Function posCheckRoom
  StrCpy $posProblem ""
  FileOpen $R9 "$PLUGINSDIR\fichiers.txt" r
  ${Do}
    Call posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${EndIf}
    ${If} ${FileExists} "$INSTDIR\$R8"
      ${If} $R6 == "F"
      ${OrIfNot} ${FileExists} "$INSTDIR\$R8\*.*"
        StrCpy $posProblem "$INSTDIR\$R8"
        ${ExitDo}
      ${EndIf}
    ${EndIf}
  ${Loop}
  FileClose $R9
  ClearErrors
FunctionEnd

; Efface la version $0, rangée à part, et les dossiers qu'elle laisse vides. Ses fichiers sont tous partis : ce qui porte encore leur nom ici
; est à la nouvelle version. ${POS_DONE} le dit d'abord : coupé ensuite, ou retenu par un antivirus, ce n'est plus qu'un reste.
Function posDropAside
  Call posAsideOf
  ${If} $posFolder == ""
    Return
  ${EndIf}
  ${If} $posAside == "$posFolder\${POS_OLD}"
    CreateDirectory "$posFolder\${POS_DONE}"
  ${EndIf}
  FileOpen $R9 $posList r
  ${Do}
    Call posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${ElseIf} $R6 == "D"
      Call posHold
      ${If} $posHeldOk == "1"
        Call posDropFolder
      ${EndIf}
    ${EndIf}
  ${Loop}
  FileClose $R9
  Call posRelease
  RMDir /r "$posAside"
  ${IfNot} ${FileExists} "$posAside\*.*"
    RMDir "$posFolder\${POS_DONE}"
  ${EndIf}
  ${If} $posFolder != $INSTDIR
    RMDir "$posFolder"
  ${EndIf}
  ClearErrors
FunctionEnd

; Retire le raccourci $0. Windows, ou un antivirus, peut tenir un raccourci neuf un court instant et refuser sa suppression : dix secondes au plus.
Function posDropLink
  Push $1
  WinShell::UninstShortcut "$0"
  StrCpy $1 0
  ${Do}
    ClearErrors
    Delete "$0"
    ${IfNot} ${FileExists} "$0"
      ${ExitDo}
    ${EndIf}
    Sleep 250
    IntOp $1 $1 + 1
  ${LoopUntil} $1 >= 40
  ClearErrors
  Pop $1
FunctionEnd

; Raccourci $0 du compte, retiré s'il ouvre bien le programme de $posFolder.
Function posDeleteShortcut
  ${If} ${FileExists} "$0"
    Push $0
    Call posReadShortcutTarget
    Pop $1
    ${If} $1 == "$posFolder\${APP_EXECUTABLE_FILENAME}"
      Call posDropLink
    ${EndIf}
  ${EndIf}
FunctionEnd

; Démarrage avec Windows et liens « project-os: » du compte : s'ils ouvrent le programme de $posFolder, qui vient d'être retiré, ils ouvrent
; désormais celui de $INSTDIR. Un démarrage désactivé dans Windows le reste : son état est gardé ailleurs, sous le même nom.
Function posRetarget
  StrCpy $1 '"$posFolder\${APP_EXECUTABLE_FILENAME}"'
  StrLen $2 $1
  ReadRegStr $3 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Project OS"
  StrCpy $4 $3 $2
  ${If} $4 == $1
    StrCpy $3 $3 "" $2
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Project OS" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"$3'
  ${EndIf}
  ReadRegStr $3 HKCU "Software\Classes\project-os\shell\open\command" ""
  StrCpy $4 $3 $2
  ${If} $4 == $1
    StrCpy $3 $3 "" $2
    WriteRegStr HKCU "Software\Classes\project-os\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"$3'
  ${EndIf}
  ClearErrors
FunctionEnd

; Restes de $posFolder qui n'ont pas pu être effacés : l'échange n'y serait pas sûr.
Function posCheckLeft
  ${If} ${FileExists} "$posFolder\${POS_NEW}\*.*"
  ${OrIf} ${FileExists} "$posFolder\${POS_DONE}\*.*"
    StrCpy $posText "Une installation interrompue a laissé des fichiers qu'un autre logiciel tient, dans ce dossier :$\r$\n$posFolder$\r$\n$\r$\nRedémarrez l'ordinateur, puis relancez cet installateur."
    StrCpy $posExitCode ${POS_EXIT_OLD}
    Call posStop
  ${EndIf}
FunctionEnd

; Tout ce qui doit être vrai avant de copier. Rien de la version en place n'est touché.
Function posPrepare
  InitPluginsDir
  StrCpy $posSecure "0"
  ${If} $installMode == "all"
    StrCpy $posSecure "1"
  ${EndIf}
  ; 1. Le dossier : l'assistant l'a déjà jugé, sauf quand sa page est passée (silencieux, mise à jour).
  Push $INSTDIR
  Call posFullPath
  Pop $INSTDIR
  StrCpy $0 $INSTDIR
  Call posJudgeFolder
  ${If} $posText == ""
    Call posCheckWrite
  ${EndIf}
  ${If} $posText != ""
    StrCpy $posText "$posText$\r$\n$\r$\nRien n'a été installé."
    StrCpy $posExitCode ${POS_EXIT_FOLDER}
    Call posStop
  ${EndIf}
  ; 2. Ce qui est déjà installé.
  StrCpy $posOther ""
  ${If} $installMode == "all"
    ReadRegStr $posOther HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${If} $posOther != ""
    ${AndIfNot} ${FileExists} "$posOther\${APP_EXECUTABLE_FILENAME}"
      StrCpy $posOther ""
    ${EndIf}
  ${EndIf}
  ReadRegStr $posLocation SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
  StrCpy $posPlace $INSTDIR ; sans inscription : restes d'une version dont elle a disparu
  ${If} $posLocation != ""
    Push $posLocation
    Call posFullPath
    Pop $posPlace
  ${EndIf}
  ; 3. Une installation précédente coupée net (courant, arrêt forcé) : la version en place redevient entière, les restes sont effacés.
  Call posDropFormer
  StrCpy $0 "compte"
  Call posRestoreCut
  StrCpy $0 "place"
  Call posRestoreCut
  StrCpy $0 "cible"
  Call posRestoreCut
  StrCpy $posFolder $posPlace
  Call posDropWork
  ${If} $posSecure != "1" ; sinon, rien n'est rangé là (posAsideOf)
    Call posCheckLeft
  ${EndIf}
  StrCpy $posFolder $INSTDIR
  Call posDropWork
  Call posCheckLeft
  ; 4. La place, avant de fermer l'application.
  posSpaceAgain:
  Call posCheckSpace
  ${If} $posText != ""
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST "$posText" /SD IDCANCEL IDRETRY posSpaceAgain
    StrCpy $posText ""
    StrCpy $posExitCode ${POS_EXIT_SPACE}
    Call posStop
  ${EndIf}
  ; 5. L'application fermée partout où elle est remplacée.
  Call posStopAll
  ; Un raccourci enlevé par la personne ne revient pas (D-1426) ; la dernière page de l'assistant propose de remettre celui du Bureau.
  StrCpy $posKeepLinks "0"
  StrCpy $posKeepMenu "0"
  ReadRegStr $0 SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" DisplayVersion ; vide après une installation interrompue, avant ses raccourcis
  ${If} $0 != ""
  ${AndIf} ${FileExists} "$posPlace\${APP_EXECUTABLE_FILENAME}"
    ${IfNot} ${FileExists} "$DESKTOP\${SHORTCUT_NAME}.lnk"
      StrCpy $posKeepLinks "1"
    ${EndIf}
    ${IfNot} ${FileExists} "$SMPROGRAMS\${SHORTCUT_NAME}.lnk"
      StrCpy $posKeepMenu "1"
    ${EndIf}
  ${EndIf}
  ; 6. Sans cette ligne de l'inscription, electron-builder ne cherche pas à lancer l'ancien désinstallateur. posBeginCopy la remet aussitôt.
  ReadRegStr $posUninstall SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" UninstallString
  DeleteRegValue SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" UninstallString
  StrCpy $posUninstallUser ""
  ${If} $installMode == "all"
    ReadRegStr $posUninstallUser HKCU "${UNINSTALL_REGISTRY_KEY}" UninstallString
    DeleteRegValue HKCU "${UNINSTALL_REGISTRY_KEY}" UninstallString
  ${EndIf}
  WriteRegStr SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation "$INSTDIR" ; en silencieux, sa section relit ici où installer
  ClearErrors
FunctionEnd

; Appelée par la section d'electron-builder juste avant sa copie (customUnInstallCheck). L'inscription de la version en place est remise comme
; elle était, et la copie va dans ${POS_NEW}.
Function posBeginCopy
  ${If} $posUninstall != ""
    WriteRegStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" UninstallString $posUninstall
  ${EndIf}
  ${If} $posLocation != ""
    WriteRegStr SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation $posLocation
  ${Else}
    DeleteRegValue SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
    DeleteRegKey /ifempty SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}"
  ${EndIf}
  Push $INSTDIR
  Call posFullPath
  Pop $posTarget
  StrCpy $INSTDIR "$posTarget\${POS_NEW}"
  StrCpy $posStep "copie"
  SetErrorLevel ${POS_EXIT_KEPT} ; code d'un arrêt qui ne passe pas par posStop ; annulé par posSwap
  ClearErrors
FunctionEnd

; La nouvelle version n'est pas entière, ou n'a pas pu prendre sa place : l'ancienne est là.
Function posNotCopied
  StrCpy $posText "La nouvelle version n'a pas pu être copiée en entier (« $posProblem »).$\r$\n$\r$\nVérifiez la place libre et votre antivirus, puis relancez cet installateur."
  ${If} ${FileExists} "$posPlace\${APP_EXECUTABLE_FILENAME}"
    StrCpy $posText "$posText La version en place n'a pas changé."
  ${EndIf}
  StrCpy $posExitCode ${POS_EXIT_KEPT}
  Call posStop
FunctionEnd

; Ni l'ancienne version ni la nouvelle n'est entière : le cas le plus rare, un fichier tenu au milieu de l'échange et jusqu'au bout.
Function posNoneLeft
  StrCpy $posText "${PRODUCT_NAME} n'est plus entier : un autre logiciel tient ses fichiers.$\r$\n$posBroken$\r$\n$\r$\nRedémarrez l'ordinateur, puis relancez cet installateur. Vos Espaces de travail ne sont pas touchés."
  StrCpy $posExitCode ${POS_EXIT_COPY}
  Call posStop
FunctionEnd

; Range à part les versions à remplacer. $posProblem nomme un fichier retenu ; tout est alors remis.
Function posSetAsideAll
  StrCpy $posBroken ""
  StrCpy $0 "compte"
  Call posSetAside
  ${If} $posProblem == ""
    StrCpy $0 "place"
    Call posSetAside
  ${EndIf}
  ${If} $posProblem == ""
    StrCpy $0 "cible"
    Call posSetAside
  ${EndIf}
  ${If} $posProblem != ""
    Call posPutBackAll
  ${EndIf}
FunctionEnd

; Copie d'electron-builder finie, dans ${POS_NEW} : il n'y manque que le désinstallateur. Contrôlée avant de l'écrire : sur un disque plein,
; NSIS dirait seulement « erreur d'écriture ».
Function posCheckCopied
  File "/oname=$PLUGINSDIR\fichiers.txt" "${BUILD_RESOURCES_DIR}\installateur-genere\fichiers.txt"
  StrCpy $posFolder "$posTarget\${POS_NEW}"
  Call posVerifyFiles
  ${If} $posProblem != ""
  ${AndIf} $posProblem != "${UNINSTALL_FILENAME}"
    Call posNotCopied
  ${EndIf}
FunctionEnd

; La copie, contrôlée encore une fois, prend la place de l'ancienne version. Tout ou rien.
Function posSwap
  StrCpy $INSTDIR $posTarget
  SetOutPath $TEMP
  StrCpy $posFolder "$INSTDIR\${POS_NEW}"
  Call posVerifyFiles
  ${If} $posProblem != ""
    Call posNotCopied
  ${EndIf}
  posSwapAgain:
  Call posStopAll ; l'application a pu être rouverte pendant la copie
  Call posSetAsideAll
  ${If} $posBroken != ""
    Call posNoneLeft
  ${EndIf}
  ${If} $posUnlisted != ""
    Call posNotCopied
  ${ElseIf} $posProblem != ""
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST "La version en place n'a pas pu être remplacée : un autre logiciel tient ce fichier.$\r$\n$posProblem$\r$\n$\r$\nFermez ce logiciel, puis cliquez sur Réessayer. Avec Annuler, l'ancienne version reste comme elle était." /SD IDCANCEL IDRETRY posSwapAgain
    StrCpy $posText ""
    StrCpy $posExitCode ${POS_EXIT_OLD}
    Call posStop
  ${EndIf}
  Call posCheckRoom
  ${If} $posProblem != ""
    Push $posProblem
    StrCpy $posProblem ""
    Call posPutBackAll
    Pop $posProblem
    ${If} $posBroken != ""
      Call posNoneLeft
    ${EndIf}
    StrCpy $posExitCode ${POS_EXIT_KEPT}
    StrCpy $posText "La nouvelle version n'a pas été installée : sa place est prise par ce fichier ou ce dossier, qui n'est pas à ${PRODUCT_NAME}.$\r$\n$posProblem$\r$\n$\r$\nDéplacez-le, puis relancez cet installateur."
    ${If} $posSecure == "1"
      ${GetParent} "$posProblem" $0
      Call posRealPlace
      ${If} $1 != ""
        StrCpy $posExitCode ${POS_EXIT_FOLDER}
        StrCpy $posText "Un dossier de ${PRODUCT_NAME} est un lien vers un autre endroit :$\r$\n$0$\r$\n$\r$\nInstallé pour tous les comptes, il doit être un vrai dossier. Remettez-le en place, puis relancez cet installateur. Rien n'a été changé."
      ${EndIf}
    ${EndIf}
    Call posStop
  ${EndIf}
  StrCpy $posFolder $INSTDIR
  StrCpy $posAside "$INSTDIR\${POS_NEW}"
  StrCpy $posList "$PLUGINSDIR\fichiers.txt"
  Call posMoveIn
  StrCpy $posProblem $posBroken
  ${If} $posProblem == ""
    CreateDirectory "$INSTDIR\${POS_DONE}" ; dès le dernier fichier : coupé après, rien de plus ancien ne doit revenir ici
    Call posVerifyFiles
  ${EndIf}
  ${If} $posProblem != ""
    RMDir "$INSTDIR\${POS_DONE}"
    Push $posProblem
    Call posTakeOut
    StrCpy $posProblem ""
    Call posPutBackAll
    Pop $posProblem
    ${If} $posBroken != ""
      Call posNoneLeft
    ${EndIf}
    Call posNotCopied
  ${EndIf}
  ; L'échange est fait. Le reste ne fait plus que ranger.
  StrCpy $posStep ""
  SetErrorLevel -1
  ; Inscrite aussitôt à sa place : coupée ici, l'installation suivante et la désinstallation la trouvent. electron-builder écrit le reste.
  ${If} $posPlace != $INSTDIR
  ${AndIf} $posSecure != "1"
    WriteRegStr SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" "${POS_FORMER}" $posPlace
  ${EndIf}
  WriteRegStr SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation "$INSTDIR"
  StrCpy $0 "/currentuser"
  ${If} $installMode == "all"
    StrCpy $0 "/allusers"
  ${EndIf}
  WriteRegStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" UninstallString '"$INSTDIR\${UNINSTALL_FILENAME}" $0'
  WriteRegStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" QuietUninstallString '"$INSTDIR\${UNINSTALL_FILENAME}" $0 /S'
  RMDir /r "$INSTDIR\${POS_NEW}"
  StrCpy $0 "cible"
  Call posDropAside
  StrCpy $0 "place"
  Call posDropAside
  ${If} $posPlace != $INSTDIR
    Call posRetarget
    Call posDropFormer
  ${EndIf}
  ${If} $posOther != ""
    StrCpy $posFolder $posOther
    SetShellVarContext current
    StrCpy $0 "$DESKTOP\${SHORTCUT_NAME}.lnk"
    Call posDeleteShortcut
    StrCpy $0 "$SMPROGRAMS\${SHORTCUT_NAME}.lnk"
    Call posDeleteShortcut
    SetShellVarContext all
    StrCpy $0 "compte"
    Call posDropAside
    Call posRetarget
  ${EndIf}
  ${If} $installMode == "all"
    DeleteRegKey HKCU "${UNINSTALL_REGISTRY_KEY}"
    DeleteRegKey HKCU "${INSTALL_REGISTRY_KEY}"
  ${EndIf}
  SetOutPath $INSTDIR
  ClearErrors
FunctionEnd

; Ferme l'application dans chaque dossier que cette installation remplace.
Function posStopAll
  ${If} $posOther != ""
    StrCpy $posFolder $posOther
    Call posStopChecked
  ${EndIf}
  StrCpy $posFolder $INSTDIR
  Call posStopChecked
  ${If} $posPlace != $INSTDIR
    StrCpy $posFolder $posPlace
    Call posStopChecked
  ${EndIf}
FunctionEnd

Function posStopChecked
  Call posStopApp
  ${If} $posProblem != ""
    StrCpy $posText "${PRODUCT_NAME} est encore ouvert et n'a pas pu être fermé. Rien n'a été changé."
    StrCpy $posExitCode ${POS_EXIT_OPEN}
    Call posStop
  ${EndIf}
FunctionEnd

Section "-preparer"
  ${IfNot} ${Silent}
    SetDetailsPrint none
  ${EndIf}
  ; Même règle qu'electron-builder (installer.nsi) : en silencieux, une installation pour tous déjà en place décide du mode. Sans les
  ; droits, sa section relance l'installateur élevé, qui repasse ici.
  ${If} $hasPerMachineInstallation == "1"
  ${AndIf} ${Silent}
    ${If} ${UAC_IsAdmin}
      !insertmacro setInstallModePerAllUsers
      Call posAllUsersFolder
      Call posPropose
      Call posPrepare
    ${EndIf}
  ${Else}
    Call posAllUsersFolder
    ${If} ${Silent}
    ${OrIf} ${isUpdated}
      Call posPropose
    ${EndIf}
    Call posPrepare
  ${EndIf}
SectionEnd

; ----- Pages de l'assistant ----------------------------------------------------------------------------------------------------

; Après « pour qui ? » : deux Project OS côte à côte seulement si la personne le veut vraiment.
Function posModeLeave
  ${If} $installMode != "all"
    ReadRegStr $0 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${If} $0 != ""
    ${AndIf} ${FileExists} "$0\${APP_EXECUTABLE_FILENAME}"
      MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "${PRODUCT_NAME} est déjà installé pour tous les comptes de cet ordinateur :$\r$\n$0$\r$\n$\r$\nCette installation restera en place : vous auriez deux ${PRODUCT_NAME}, avec deux raccourcis du même nom. Pour la mettre à jour, choisissez « Pour tous les comptes ».$\r$\n$\r$\nInstaller quand même un second ${PRODUCT_NAME} pour votre compte ?" IDYES +2
      Abort
    ${EndIf}
  ${EndIf}
FunctionEnd

; Page du dossier. Dit d'abord ce qui va être remplacé : le mode est connu ici, et seulement ici.
Function posFolderPre
  ${If} ${isUpdated}
    Abort
  ${EndIf}
  Call posAllUsersFolder
  Call posPropose
  ${If} $posAnnounced == $installMode
    Return
  ${EndIf}
  ReadRegStr $1 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
  ReadRegStr $2 SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
  ${If} $installMode == "all"
  ${AndIf} $1 == ""
    ReadRegStr $1 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
    ReadRegStr $2 HKCU "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
  ${EndIf}
  ClearErrors
  ${If} $1 != ""
  ${AndIf} ${FileExists} "$1\${APP_EXECUTABLE_FILENAME}"
    StrCpy $3 "${PRODUCT_NAME} $2 est déjà installé :$\r$\n$1$\r$\n$\r$\nIl sera remplacé par la version ${VERSION}. Vos Espaces de travail, vos sauvegardes et vos réglages sont conservés."
    ${If} $2 != ""
      ${VersionCompare} "$2" "${VERSION}" $4
      ${If} $4 == "1"
        StrCpy $3 "$3$\r$\n$\r$\nAttention : la version ${VERSION} est plus ancienne. Un Espace de travail déjà ouvert avec la version $2 peut ne plus s'ouvrir."
      ${EndIf}
    ${EndIf}
    !ifndef POS_COMPLET
      ${If} ${FileExists} "$1\resources\engine\models\*.*"
        StrCpy $3 "$3$\r$\n$\r$\nAttention : cet installateur est l'édition légère. Le modèle de transcription de l'édition complète sera retiré ; ${PRODUCT_NAME} devra le télécharger pour transcrire une réunion."
      ${EndIf}
    !endif
    MessageBox MB_OKCANCEL|MB_ICONINFORMATION|MB_TOPMOST "$3$\r$\n$\r$\nContinuer ?" IDOK +3
    SetErrorLevel 1
    Quit
  ${EndIf}
  StrCpy $posAnnounced $installMode
FunctionEnd

Function posFolderLeave
  Call posChooseFolder
  ${If} $posText == "-"
    Abort
  ${ElseIf} $posText != ""
    MessageBox MB_OK|MB_ICONEXCLAMATION "$posText"
    Abort
  ${EndIf}
  Call posCheckWrite
  ${If} $posText == ""
    Call posCheckSpace
  ${EndIf}
  ${If} $posText != ""
    MessageBox MB_OK|MB_ICONEXCLAMATION "$posText"
    Abort
  ${EndIf}
  StrCpy $posFolder $INSTDIR
FunctionEnd

; Windows relit le champ du dossier après la page : le dossier retenu est remis juste avant la copie.
Function posInstallPre
  ${IfNot} ${isUpdated}
    StrCpy $INSTDIR $posFolder
  ${EndIf}
FunctionEnd

; Dernière page, case « Remettre le raccourci sur le Bureau » : montrée seulement s'il manque parce que la personne l'avait enlevé.
Function posFinishShow
  ${If} $posKeepLinks != "1"
    ShowWindow $mui.FinishPage.ShowReadme ${SW_HIDE}
  ${EndIf}
FunctionEnd

Function posRestoreLink
  CreateShortCut "$newDesktopLink" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 "" "" "${APP_DESCRIPTION}"
  WinShell::SetLnkAUMI "$newDesktopLink" "${APP_ID}"
  System::Call 'Shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
  ClearErrors
FunctionEnd

; ----- Après la copie --------------------------------------------------------------------------------------------------------------

; Chaque fichier de cette version est dans $posFolder, à sa taille, et le désinstallateur est bien celui de cette version : $posProblem = "",
; sinon le premier qui ne va pas.
Function posVerifyFiles
  StrCpy $posProblem "fichiers.txt" ; liste illisible
  System::Alloc 36 ; WIN32_FILE_ATTRIBUTE_DATA
  Pop $R4
  FileOpen $R9 "$PLUGINSDIR\fichiers.txt" r
  ${Do}
    Call posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${EndIf}
    ${If} $R6 == "F"
      StrCpy $posProblem ""
      System::Call 'kernel32::GetFileAttributesExW(w "$posFolder\$R8", i 0, p R4) i .R3'
      ${If} $R3 = 0
        StrCpy $posProblem $R8
        ${ExitDo}
      ${EndIf}
      ${If} $R7 != "            "
        System::Call '*$R4(i, i, i, i, i, i, i, i, i .R3)'
        IntFmt $R3 "%12u" $R3
        ${If} $R3 != $R7
          StrCpy $posProblem $R8
          ${ExitDo}
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${Loop}
  FileClose $R9
  System::Free $R4
  ${If} $posProblem == ""
    ${GetFileVersion} "$EXEPATH" $R3
    ${GetFileVersion} "$posFolder\${UNINSTALL_FILENAME}" $R4
    ${If} $R3 != $R4
      StrCpy $posProblem "${UNINSTALL_FILENAME}"
    ${EndIf}
  ${EndIf}
FunctionEnd

; À la toute fin : un antivirus a pu retirer un fichier depuis l'échange. Le dire, jamais « installation réussie ».
Function posVerifyCopy
  StrCpy $posFolder $INSTDIR
  Call posVerifyFiles
  ${If} $posProblem != ""
    StrCpy $posText "${PRODUCT_NAME} n'est pas complet (« $posProblem ») : il ne s'ouvrira pas.$\r$\n$\r$\nVérifiez votre antivirus, puis relancez cet installateur. Vos Espaces de travail ne sont pas touchés."
    StrCpy $posExitCode ${POS_EXIT_COPY}
    Call posStop
  ${EndIf}
FunctionEnd
