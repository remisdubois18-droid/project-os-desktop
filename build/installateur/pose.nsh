; -----------------------------------------------------------------------------
; Installateur : dossier du programme, place libre, retrait de la version en place, contrôle de la copie
; (audit du 30/12/2026, D-1300 à D-1305). Inclus par `customHeader` (build/installer.nsh), donc avant la section d'installation
; d'electron-builder : la section « -preparer » passe avant elle dans tous les modes (assistant, silencieux, élevé).
; -----------------------------------------------------------------------------
!include WordFunc.nsh
!include StrContains.nsh

; Codes de sortie, décrits dans docs/exploitation/GUIDE_DSI.md. 0 : réussi ; 1 : annulé ; 2 : arrêté par electron-builder.
!define POS_EXIT_FOLDER 3
!define POS_EXIT_SPACE 4
!define POS_EXIT_OLD 5
!define POS_EXIT_COPY 6
!define POS_EXIT_OPEN 7

; Ce qu'une version de Project OS pose à la racine de son dossier. Les noms des versions passées restent dans cette liste : elle sert
; à reconnaître un dossier qui ne contient que le programme, et à retirer une version dont le désinstallateur vide tout le dossier.
!define POS_ROOT_1 "|locales|resources|${APP_EXECUTABLE_FILENAME}|${UNINSTALL_FILENAME}|uninstallerIcon.ico|LICENSE.electron.txt|LICENSES.chromium.html|"
!define POS_ROOT_2 "|chrome_100_percent.pak|chrome_200_percent.pak|resources.pak|icudtl.dat|snapshot_blob.bin|v8_context_snapshot.bin|vk_swiftshader_icd.json|"
!define POS_ROOT_3 "|d3dcompiler_47.dll|dxcompiler.dll|dxil.dll|ffmpeg.dll|libEGL.dll|libGLESv2.dll|vk_swiftshader.dll|vulkan-1.dll|elevate.exe|"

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

; Dit $posText puis arrête avec $posExitCode. En silencieux, aucune fenêtre : un outil de déploiement lit le code.
Function posStop
  ${If} $posText != "" ; vide : déjà dit
    MessageBox MB_OK|MB_ICONEXCLAMATION|MB_TOPMOST "$posText" /SD IDOK
  ${EndIf}
  ; Mise à jour lancée par l'application : l'ancienne version est toujours là, elle se rouvre et dira que la mise à jour a échoué.
  ${If} ${isForceRun}
  ${AndIf} $posExitCode != ${POS_EXIT_COPY}
  ${AndIf} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${StdUtils.ExecShellAsUser} $0 "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "open" ""
  ${EndIf}
  ${If} $posExitCode != ${POS_EXIT_COPY}
    Call posForgetFolder
  ${EndIf}
  SetErrorLevel $posExitCode
  Quit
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
    StrLen $1 "$PROGRAMFILES64\"
    StrCpy $1 $0 $1
    ${If} $1 != "$PROGRAMFILES64\"
      StrLen $1 "$PROGRAMFILES32\"
      StrCpy $1 $0 $1
      ${If} $1 != "$PROGRAMFILES32\"
        StrCpy $posText "Pour tous les comptes de cet ordinateur, ${PRODUCT_NAME} s'installe seulement dans Program Files :$\r$\n$PROGRAMFILES64\${APP_FILENAME}"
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
; l'installateur que fait electron-builder (retirée à la fin), puis le programme lui-même, moins la version en place, retirée avant. Sans ce contrôle, un disque plein laissait un programme incomplet.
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
  StrCpy $6 0 ; Mo rendus par la version en place, si elle est sur le même disque
  ReadRegStr $0 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${If} $0 != ""
  ${AndIf} ${FileExists} "$0\${APP_EXECUTABLE_FILENAME}"
    Call posDiskOf
    ReadRegDWORD $7 SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" EstimatedSize
    ${If} $posVolume == $4
    ${AndIf} $7 != ""
      IntOp $6 $7 / 1024
    ${EndIf}
  ${EndIf}
  ClearErrors
  StrCpy $0 $TEMP
  Call posDiskOf
  ; $8 = besoin sur le disque du programme ; $9 = besoin sur celui des fichiers temporaires.
  IntOp $8 $1 - $6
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

; ----- Retrait de la version en place ------------------------------------------------------------------------------------------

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
        FileWrite $posHandle "D            $0\$2$\r$\n"
      ${Else}
        FileWrite $posHandle "F            $0\$2$\r$\n"
      ${EndIf}
    ${EndIf}
    FindNext $1 $2
  ${Loop}
  FindClose $1
  FileWrite $posHandle "D            $0$\r$\n"
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Pop $0
FunctionEnd

; Inscrit dans $posList les fichiers de programme trouvés dans $posFolder, quelle que soit la version.
Function posListOld
  FileOpen $posHandle $posList w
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
        FileWrite $posHandle "F            $R2$\r$\n"
      ${EndIf}
    ${EndIf}
    FindNext $R1 $R2
  ${Loop}
  FindClose $R1
  FileClose $posHandle
  ClearErrors
FunctionEnd

; Range à part la version de $posFolder ($0 : « compte » ou « place »), sans lancer son désinstallateur : jusqu'à la 0.10.10, il vidait tout
; le dossier. $posProblem nomme un fichier retenu ; tout est alors remis.
Function posSetAside
  StrCpy $posProblem ""
  StrCpy $posList "$PLUGINSDIR\$0.txt"
  StrCpy $posAside "$PLUGINSDIR\$0"
  Call posListOld
  Call posMoveOut
FunctionEnd

; Finit le retrait de la version rangée à part par posSetAside : dossiers restés vides, puis les fichiers eux-mêmes.
Function posDropAside
  StrCpy $posList "$PLUGINSDIR\$0.txt"
  Call posRemoveListed
  RMDir /r "$PLUGINSDIR\$0"
FunctionEnd

; Raccourci $0 du compte, retiré s'il ouvre bien le programme de $posFolder.
Function posDeleteShortcut
  ${If} ${FileExists} "$0"
    Push $0
    Call posReadShortcutTarget
    Pop $1
    ${If} $1 == "$posFolder\${APP_EXECUTABLE_FILENAME}"
      WinShell::UninstShortcut "$0"
      Delete "$0"
    ${EndIf}
  ${EndIf}
FunctionEnd

Function posOldInUse
  StrCpy $posText "La version en place n'a pas pu être retirée : un autre logiciel tient ce fichier.$\r$\n$posProblem$\r$\n$\r$\nFermez ce logiciel, ou redémarrez l'ordinateur, puis recommencez. L'ancienne version est toujours là."
  StrCpy $posExitCode ${POS_EXIT_OLD}
  ${If} $posBroken != ""
    StrCpy $posText "La version en place n'a pas pu être retirée, ni remise en entier : un autre logiciel tient ses fichiers.$\r$\n$posBroken$\r$\n$\r$\nRedémarrez l'ordinateur, puis relancez cet installateur. Vos Espaces de travail ne sont pas touchés."
    StrCpy $posExitCode ${POS_EXIT_COPY}
  ${EndIf}
  Call posStop
FunctionEnd

; Tout ce qui doit être vrai avant de toucher à quoi que ce soit, puis le retrait de la version en place.
Function posPrepare
  InitPluginsDir
  StrCpy $posBroken ""
  StrCpy $posSecure "0"
  ${If} $installMode == "all"
    StrCpy $posSecure "1"
  ${EndIf}
  ; 1. Le dossier : l'assistant l'a déjà jugé, sauf quand sa page est passée (silencieux, mise à jour).
  Push $INSTDIR
  Call posFullPath
  Pop $0
  Call posJudgeFolder
  ${If} $posText == ""
    Call posCheckWrite
  ${EndIf}
  ${If} $posText != ""
    StrCpy $posText "$posText$\r$\n$\r$\nRien n'a été installé."
    StrCpy $posExitCode ${POS_EXIT_FOLDER}
    Call posStop
  ${EndIf}
  ; 2. La place, avant de fermer l'application.
  posSpaceAgain:
  Call posCheckSpace
  ${If} $posText != ""
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST "$posText" /SD IDCANCEL IDRETRY posSpaceAgain
    StrCpy $posText ""
    StrCpy $posExitCode ${POS_EXIT_SPACE}
    Call posStop
  ${EndIf}
  ; 3. L'application fermée partout où elle est remplacée, avant de toucher à un seul fichier.
  StrCpy $posOther ""
  ${If} $installMode == "all"
    ReadRegStr $posOther HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${If} $posOther != ""
    ${AndIfNot} ${FileExists} "$posOther\${APP_EXECUTABLE_FILENAME}"
      StrCpy $posOther ""
    ${EndIf}
    ${If} $posOther != ""
      StrCpy $posFolder $posOther
      Call posStopChecked
    ${EndIf}
  ${EndIf}
  Push $INSTDIR
  Call posFullPath
  Pop $posFolder
  Call posStopChecked
  ReadRegStr $posFolder SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${If} $posFolder == ""
    StrCpy $posFolder $INSTDIR ; restes d'une version dont l'inscription a disparu
  ${ElseIf} $posFolder != $INSTDIR
    Call posStopChecked
  ${EndIf}
  ; Un raccourci enlevé par la personne ne revient pas (D-1426) ; la dernière page de l'assistant propose de remettre celui du Bureau.
  StrCpy $posKeepLinks "0"
  StrCpy $posKeepMenu "0"
  ReadRegStr $0 SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" DisplayVersion ; vide après une installation interrompue, avant ses raccourcis
  ${If} $0 != ""
  ${AndIf} ${FileExists} "$posFolder\${APP_EXECUTABLE_FILENAME}"
    ${IfNot} ${FileExists} "$DESKTOP\${SHORTCUT_NAME}.lnk"
      StrCpy $posKeepLinks "1"
    ${EndIf}
    ${IfNot} ${FileExists} "$SMPROGRAMS\${SHORTCUT_NAME}.lnk"
      StrCpy $posKeepMenu "1"
    ${EndIf}
  ${EndIf}
  ; 4. Les versions à remplacer, rangées à part : tant que les deux ne le sont pas, rien n'est perdu.
  Push $posFolder
  ${If} $posOther != ""
    StrCpy $posFolder $posOther
    StrCpy $0 "compte"
    Call posSetAside
    ${If} $posProblem != ""
      Call posOldInUse
    ${EndIf}
  ${EndIf}
  Pop $posFolder
  StrCpy $0 "place"
  Call posSetAside
  ${If} $posProblem != ""
    ${If} $posOther != ""
      StrCpy $1 $posBroken
      StrCpy $posFolder $posOther
      StrCpy $posList "$PLUGINSDIR\compte.txt"
      StrCpy $posAside "$PLUGINSDIR\compte"
      Call posMoveBack
      ${If} $1 != ""
        StrCpy $posBroken $1
      ${EndIf}
    ${EndIf}
    Call posOldInUse
  ${EndIf}
  ; 5. Le retrait lui-même. Sans inscription, electron-builder ne cherche pas à lancer un désinstallateur.
  Call posDropAside
  DeleteRegKey SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}"
  WriteRegStr SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation "$INSTDIR" ; en silencieux, sa section relit ici où installer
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
  ${EndIf}
  ${If} $installMode == "all"
    DeleteRegKey HKCU "${UNINSTALL_REGISTRY_KEY}"
    DeleteRegKey HKCU "${INSTALL_REGISTRY_KEY}"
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

; Chaque fichier de cette version est là, à sa taille, et le désinstallateur est bien celui de cette version. Sinon : le dire, jamais
; « installation réussie ».
Function posVerifyCopy
  InitPluginsDir
  File "/oname=$PLUGINSDIR\fichiers.txt" "${BUILD_RESOURCES_DIR}\installateur-genere\fichiers.txt"
  StrCpy $posProblem ""
  System::Alloc 36 ; WIN32_FILE_ATTRIBUTE_DATA
  Pop $R4
  FileOpen $R9 "$PLUGINSDIR\fichiers.txt" r
  ${Do}
    Call posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${EndIf}
    ${If} $R6 == "F"
      System::Call 'kernel32::GetFileAttributesExW(w "$INSTDIR\$R8", i 0, p R4) i .R3'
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
    ${GetFileVersion} "$INSTDIR\${UNINSTALL_FILENAME}" $R4
    ${If} $R3 != $R4
      StrCpy $posProblem "${UNINSTALL_FILENAME}"
    ${EndIf}
  ${EndIf}
  ${If} $posProblem != ""
    StrCpy $posText "La copie de ${PRODUCT_NAME} n'est pas complète (« $posProblem »). Le programme ne s'ouvrira pas.$\r$\n$\r$\nVérifiez la place libre et votre antivirus, puis relancez cet installateur. Vos Espaces de travail ne sont pas touchés."
    StrCpy $posExitCode ${POS_EXIT_COPY}
    Call posStop
  ${EndIf}
FunctionEnd
