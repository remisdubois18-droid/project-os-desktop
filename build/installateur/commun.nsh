; -----------------------------------------------------------------------------
; Installateur et désinstallateur : fonctions communes (audit du 30/12/2026, D-1300 à D-1302).
; Inclus par `customHeader` (build/installer.nsh), après les variables et les tests d'electron-builder. Dans le script du
; désinstallateur, chaque fonction porte le préfixe « un. » exigé par NSIS.
;
; Une « liste » nomme les fichiers posés par une version, une ligne par élément, en texte simple (le NSIS livré avec electron-builder
; ignore sans le dire FileReadUTF16LE et FileWriteUTF16LE) :
;   F<taille sur 12 caractères, vide si elle n'est pas connue><chemin sous le dossier du programme>
;   D<12 espaces><dossier sous le dossier du programme>, toujours après ce qu'il contient.
; Elle est écrite par scripts/liste-installateur.mjs à la construction. On ne retire que ce qu'elle nomme : un fichier que la
; personne a rangé à côté du programme n'est jamais touché.
; -----------------------------------------------------------------------------
Var posFolder   ; dossier du programme visé, sans barre finale
Var posList     ; liste des fichiers de ce programme
Var posAside    ; où ranger à part les fichiers de ce programme
Var posProblem  ; "" : réussi ; sinon le fichier qui a résisté
Var posBroken   ; "" : version en place entière ; sinon le fichier qui n'a pas pu y revenir
Var posKill     ; "1" : les processus trouvés sont arrêtés
Var posWait     ; tours d'une demi-seconde laissés à l'application pour se fermer elle-même
Var posSecure   ; "1" : chaque dossier est contrôlé puis tenu avant d'y toucher
Var posHeldName ; dossier tenu ; posHeld : son identifiant ; posHeldOk : "1" s'il est bien à sa place
Var posHeld
Var posHeldOk

; Dossiers de travail d'une installation, dans celui du programme donc sur le même disque : y prendre ou y ranger un fichier n'est qu'un
; changement de nom (D-1451). Des noms qu'une personne ne donnerait pas : un reste est effacé par l'installation ou le retrait suivant.
!define POS_NEW "~pos-neuf"   ; la nouvelle version, copiée et contrôlée avant de toucher à l'ancienne
!define POS_OLD "~pos-avant"  ; l'ancienne, le temps de l'échange : s'il est encore là, l'échange n'a pas abouti, et elle est à remettre
!define POS_DONE "~pos-fini"  ; dossier vide posé quand la nouvelle est en place et inscrite : ${POS_OLD} n'est plus qu'un reste à effacer
!define POS_FORMER "AncienDossier" ; valeur du registre : l'ancien dossier, après un changement de dossier, tant qu'il n'est pas vidé
!define POS_WORK_LONG 11      ; caractères de plus qu'ils ajoutent à un chemin, barre comprise

; Lit une ligne de $R9 : $R6 = F, D ou "" à la fin ; $R7 = taille ; $R8 = chemin.
Function ${POS_UN}posNextLine
  FileRead $R9 $R5
  ${Do}
    StrCpy $R6 $R5 1 -1
    ${If} $R6 == "$\r"
    ${OrIf} $R6 == "$\n"
      StrCpy $R5 $R5 -1
    ${Else}
      ${ExitDo}
    ${EndIf}
  ${Loop}
  StrCpy $R6 $R5 1
  StrCpy $R7 $R5 12 1
  StrCpy $R8 $R5 "" 13
FunctionEnd

; Tient ouvert le dossier qui contient $posFolder\$R8, le temps d'y travailler ; $posHeldOk = "1" s'il est bien à cette place.
; Utile seulement à une installation pour tous ($posSecure = "1"), qui travaille avec les droits d'administrateur dans un dossier que
; d'autres comptes peuvent modifier : un dossier tenu ne peut plus être déplacé ni remplacé par un lien.
Function ${POS_UN}posHold
  ${If} $posSecure != "1"
    StrCpy $posHeldOk "1"
    Return
  ${EndIf}
  Push $0
  Push $1
  ${GetParent} "$posFolder\$R8" $0
  ${If} $0 != $posHeldName
    Call ${POS_UN}posRelease
    StrCpy $posHeldName $0
    ; FILE_LIST_DIRECTORY, partage en lecture et écriture sans effacement, OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS (liens suivis)
    System::Call 'kernel32::CreateFileW(w r0, i 1, i 3, p 0, i 3, i 0x02000000, p 0) p .s'
    Pop $posHeld
    ${If} $posHeld P<> -1
      System::Call 'kernel32::GetFinalPathNameByHandleW(p $posHeld, w .r1, i ${NSIS_MAX_STRLEN}, i 0) i .n'
      System::Call 'kernel32::GetLongPathNameW(w r0, w .r0, i ${NSIS_MAX_STRLEN}) i .n'
      ${If} $1 == "\\?\$0"
        StrCpy $posHeldOk "1"
      ${EndIf}
    ${EndIf}
  ${EndIf}
  Pop $1
  Pop $0
FunctionEnd

Function ${POS_UN}posRelease
  ${If} $posHeldName != ""
  ${AndIf} $posHeld P<> -1
    System::Call 'kernel32::CloseHandle(p $posHeld)'
  ${EndIf}
  StrCpy $posHeldName ""
  StrCpy $posHeld -1
  StrCpy $posHeldOk "0"
FunctionEnd

; Range à part (dans $posAside) les fichiers de $posList qui sont dans $posFolder. Un fichier retenu par un autre logiciel : tout est
; remis en place et $posProblem le nomme. Les dossiers restent, jusqu'à posRemoveListed. Un fichier que posHold refuse reste aussi, sans être
; nommé : l'installateur regarde ensuite si la place est libre (posCheckRoom).
Function ${POS_UN}posMoveOut
  StrCpy $posProblem ""
  SetOutPath $TEMP
  CreateDirectory "$posAside"
  FileOpen $R9 $posList r
  ${Do}
    Call ${POS_UN}posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${ElseIf} $R6 == "D"
      CreateDirectory "$posAside\$R8"
    ${EndIf}
  ${Loop}
  FileSeek $R9 0
  ${Do}
    Call ${POS_UN}posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${EndIf}
    ${If} $R6 == "F"
    ${AndIf} ${FileExists} "$posFolder\$R8"
    ${AndIf} "$posFolder\$R8" != $EXEPATH ; le désinstallateur, s'il s'exécute depuis sa place
      Call ${POS_UN}posHold
      ${If} $posHeldOk == "1"
        ClearErrors
        Rename "$posFolder\$R8" "$posAside\$R8"
        ; Vers un autre disque, Windows copie puis efface, et dit « réussi » même si l'original, tenu, est resté.
        ${If} ${Errors}
        ${OrIf} ${FileExists} "$posFolder\$R8"
          StrCpy $posProblem "$posFolder\$R8"
          ${If} ${FileExists} "$posFolder\$R8" ; l'original est là : sa copie ne sert à rien
            Delete "$posAside\$R8"
          ${EndIf}
          ${ExitDo}
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${Loop}
  FileClose $R9
  Call ${POS_UN}posRelease
  ${If} $posProblem != ""
    Call ${POS_UN}posMoveBack
  ${EndIf}
  ClearErrors
FunctionEnd

; Met dans $posFolder les fichiers rangés dans $posAside. $posBroken nomme le premier qui n'a pas pu y aller ("" : ils y sont tous).
Function ${POS_UN}posMoveBack
  StrCpy $posBroken ""
  StrCpy $R4 0 ; lignes lues
  StrCpy $R5 0
  Push $R5     ; attentes, pour tous les fichiers ensemble
  FileOpen $R9 $posList r
  ${Do}
    Call ${POS_UN}posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${EndIf}
    StrCpy $R4 1
    ${If} $R6 == "F"
    ${AndIf} ${FileExists} "$posAside\$R8"
    ${AndIf} "$posFolder\$R8" != $posProblem ; le fichier retenu par posMoveOut n'est pas parti : $posAside n'en a qu'une copie
      ${If} ${FileExists} "$posFolder\$R8" ; place prise par autre chose
        ${If} $posBroken == ""
          StrCpy $posBroken "$posFolder\$R8"
        ${EndIf}
        ${Continue}
      ${EndIf}
      Call ${POS_UN}posHold
      Pop $R5
      ${DoWhile} $posHeldOk == "1"
        Rename "$posAside\$R8" "$posFolder\$R8"
        ${If} ${FileExists} "$posFolder\$R8"
        ${OrIf} $R5 >= 30 ; un antivirus tient souvent quelques secondes un fichier qui vient de bouger
          ${ExitDo}
        ${EndIf}
        IntOp $R5 $R5 + 1
        Sleep 500
      ${Loop}
      Push $R5
      ${If} $posBroken == ""
      ${AndIfNot} ${FileExists} "$posFolder\$R8"
        StrCpy $posBroken "$posFolder\$R8"
      ${EndIf}
    ${EndIf}
  ${Loop}
  FileClose $R9
  Pop $R5
  Call ${POS_UN}posRelease
  ${If} $R4 = 0 ; liste illisible : rien n'a bougé
  ${AndIf} ${FileExists} "$posAside\*.*"
    StrCpy $posBroken "$posAside"
  ${EndIf}
  ClearErrors
FunctionEnd

!ifdef BUILD_UNINSTALLER ; l'installateur n'efface jamais une version en place : il l'échange
; Efface les fichiers de $posList dans $posFolder, puis ses dossiers seulement s'ils sont vides. $posProblem : premier fichier resté.
Function ${POS_UN}posRemoveListed
  StrCpy $posProblem ""
  SetOutPath $TEMP
  FileOpen $R9 $posList r
  ${Do}
    Call ${POS_UN}posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${EndIf}
    Call ${POS_UN}posHold
    ${If} $posHeldOk != "1"
      ${Continue}
    ${EndIf}
    ${If} $R6 == "D"
      RMDir "$posFolder\$R8"
    ${ElseIf} ${FileExists} "$posFolder\$R8"
      ClearErrors
      Delete "$posFolder\$R8"
      ${If} ${Errors}
      ${AndIf} $posProblem == ""
        StrCpy $posProblem "$posFolder\$R8"
      ${EndIf}
    ${EndIf}
  ${Loop}
  FileClose $R9
  Call ${POS_UN}posRelease
  RMDir "$posFolder"
  ClearErrors
FunctionEnd
!endif

; $R0 = "1" si le dossier $0 est sous Program Files, que Windows protège.
Function ${POS_UN}posInPrograms
  StrLen $R0 "$PROGRAMFILES64\"
  StrCpy $R0 $0 $R0
  ${If} $R0 != "$PROGRAMFILES64\"
    StrLen $R0 "$PROGRAMFILES32\"
    StrCpy $R0 $0 $R0
    ${If} $R0 != "$PROGRAMFILES32\"
      StrCpy $R0 "0"
      Return
    ${EndIf}
  ${EndIf}
  StrCpy $R0 "1"
FunctionEnd

; $1 = "" si le dossier $0, ou le dernier de son chemin qui existe déjà, est bien à cette place ; sinon l'endroit où mène un lien, ou « ? ».
Function ${POS_UN}posRealPlace
  Push $2
  Push $3
  StrCpy $2 $0
  ${DoUntil} ${FileExists} "$2\*.*"
    ${GetParent} "$2" $1
    ${If} $1 == ""
    ${OrIf} $1 == $2
      ${ExitDo}
    ${EndIf}
    StrCpy $2 $1
  ${Loop}
  StrCpy $1 "?"
  System::Call 'kernel32::CreateFileW(w r2, i 0, i 7, p 0, i 3, i 0x02000000, p 0) p .r3' ; FILE_FLAG_BACKUP_SEMANTICS (liens suivis)
  ${If} $3 P<> -1
    System::Call 'kernel32::GetFinalPathNameByHandleW(p r3, w .r1, i ${NSIS_MAX_STRLEN}, i 0) i .n'
    System::Call 'kernel32::CloseHandle(p r3)'
    System::Call 'kernel32::GetLongPathNameW(w r2, w .r2, i ${NSIS_MAX_STRLEN}) i .n'
    ${If} $1 == "\\?\$2"
      StrCpy $1 ""
    ${Else}
      StrCpy $1 $1 "" 4
      ${If} $1 == ""
        StrCpy $1 "?"
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ClearErrors
  Pop $3
  Pop $2
FunctionEnd

; Efface dans $posFolder les restes d'une installation coupée net. Installation pour tous : seulement sous Program Files. L'installateur
; n'efface une ancienne version rangée à part que si ${POS_DONE} le permet : sinon posRestoreCut la remet. Le désinstallateur efface tout.
Function ${POS_UN}posDropWork
  StrCpy $R0 "1"
  ${If} $posSecure == "1"
    Push $0
    Push $1
    StrCpy $0 $posFolder
    Call ${POS_UN}posInPrograms
    Call ${POS_UN}posRealPlace
    ${If} $1 != ""
      StrCpy $R0 "0"
    ${EndIf}
    Pop $1
    Pop $0
  ${EndIf}
  ${If} $R0 == "1"
    RMDir /r "$posFolder\${POS_NEW}"
    !ifndef BUILD_UNINSTALLER
      ${If} ${FileExists} "$posFolder\${POS_DONE}\*.*"
    !endif
        RMDir /r "$posFolder\${POS_OLD}"
        ${IfNot} ${FileExists} "$posFolder\${POS_OLD}\*.*"
          RMDir /r "$posFolder\${POS_DONE}"
        ${EndIf}
    !ifndef BUILD_UNINSTALLER
      ${EndIf}
    !endif
  ${EndIf}
  ClearErrors
FunctionEnd

; Changement de dossier : efface dans l'ancien ce qu'une coupure y a laissé. Son adresse reste inscrite jusque-là.
Function ${POS_UN}posDropFormer
  ReadRegStr $0 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" "${POS_FORMER}"
  ReadRegStr $1 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${If} $0 != ""
    ${If} $0 != $1 ; sinon le programme y est encore, ou y est revenu
      StrCpy $posFolder $0
      ${If} ${FileExists} "$posFolder\${POS_OLD}\*.*"
      ${OrIf} ${FileExists} "$posFolder\${POS_DONE}\*.*"
        CreateDirectory "$posFolder\${POS_DONE}"
        Call ${POS_UN}posDropWork
        File "/oname=$PLUGINSDIR\fichiers.txt" "${BUILD_RESOURCES_DIR}\installateur-genere\fichiers.txt"
        FileOpen $R9 "$PLUGINSDIR\fichiers.txt" r
        ${Do}
          Call ${POS_UN}posNextLine
          ${If} $R6 == ""
            ${ExitDo}
          ${ElseIf} $R6 == "D"
            RMDir "$posFolder\$R8" ; vide, sinon il reste
          ${EndIf}
        ${Loop}
        FileClose $R9
      ${EndIf}
      RMDir "$posFolder"
    ${EndIf}
    ${If} $0 == $1
    ${OrIfNot} ${FileExists} "$0\${POS_DONE}\*.*" ; retiré par posDropWork quand plus rien ne reste
      DeleteRegValue SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" "${POS_FORMER}"
    ${EndIf}
  ${EndIf}
  ClearErrors
FunctionEnd

; $R6 : un processus ; $R1 : longueur de « $posFolder\ » ; $R2 : ce processus-ci. $R9 = "1" si son programme est DANS $posFolder (barre finale
; comprise : « Project OS sauvegardes » n'en est pas). Appels directs à Windows, sans PowerShell : une apostrophe dans le chemin ne gêne plus,
; et un poste où PowerShell est bloqué est traité pareil.
Function ${POS_UN}posIsOurs
  StrCpy $R9 "0"
  ${If} $R6 <> $R2
    System::Call 'kernel32::OpenProcess(i 0x1000, i 0, i R6) p .R7' ; PROCESS_QUERY_LIMITED_INFORMATION
    ${If} $R7 P<> 0
      System::Call 'kernel32::QueryFullProcessImageNameW(p R7, i 0, w .R8, *i ${NSIS_MAX_STRLEN}) i .R9'
      System::Call 'kernel32::CloseHandle(p R7)'
      ${If} $R9 = 0
        StrCpy $R8 ""
      ${EndIf}
      StrCpy $R8 $R8 $R1
      StrCpy $R9 "0"
      ${If} $R8 == "$posFolder\"
        StrCpy $R9 "1"
      ${EndIf}
    ${EndIf}
  ${EndIf}
FunctionEnd

; $R0 = nombre de processus dont le programme est dans $posFolder, sans compter celui-ci.
Function ${POS_UN}posCountProcesses
  StrCpy $R0 0
  StrLen $R1 "$posFolder\"
  System::Call 'kernel32::GetCurrentProcessId() i .R2'
  System::Call 'kernel32::CreateToolhelp32Snapshot(i 2, i 0) p .R3' ; TH32CS_SNAPPROCESS
  ${If} $R3 P<> -1
    System::Alloc 556 ; PROCESSENTRY32W d'un programme 32 bits
    Pop $R4
    System::Call '*$R4(i 556)'
    System::Call 'kernel32::Process32FirstW(p R3, p R4) i .R5'
    ${DoWhile} $R5 <> 0
      System::Call '*$R4(i, i, i .R6)'
      Call ${POS_UN}posIsOurs
      ${If} $R9 == "1"
        IntOp $R0 $R0 + 1
        ${If} $posKill == "1"
          System::Call 'kernel32::OpenProcess(i 1, i 0, i R6) p .R7' ; PROCESS_TERMINATE
          ${If} $R7 P<> 0
            System::Call 'kernel32::TerminateProcess(p R7, i 1)'
            System::Call 'kernel32::CloseHandle(p R7)'
          ${EndIf}
        ${EndIf}
      ${EndIf}
      System::Call 'kernel32::Process32NextW(p R3, p R4) i .R5'
    ${Loop}
    System::Free $R4
    System::Call 'kernel32::CloseHandle(p R3)'
  ${EndIf}
FunctionEnd

; Demande à l'application de $posFolder de se fermer elle-même (D-1425), par les deux messages que Windows prévoit pour un installateur :
; WM_QUERYENDSESSION puis WM_ENDSESSION, raison ENDSESSION_CLOSEAPP. Elle met à l'abri la saisie en cours, ferme l'Espace de travail et
; s'arrête (src/main/installer-close.ts). $posWait : combien de tours l'attendre ; 0 si aucune fenêtre n'a pu être prévenue (application
; ouverte dans une autre session Windows, ou installation lancée par le système).
Function ${POS_UN}posAskApp
  StrCpy $posWait 0
  StrLen $R1 "$posFolder\"
  System::Call 'kernel32::GetCurrentProcessId() i .R2'
  StrCpy $R3 0
  ${Do}
    System::Call 'user32::FindWindowExW(p 0, p R3, w "Chrome_WidgetWin_1", p 0) p .R3' ; les fenêtres d'Electron, cachées comprises
    ${If} $R3 P= 0
      ${ExitDo}
    ${EndIf}
    System::Call 'user32::GetWindowThreadProcessId(p R3, *i .R6) i .n'
    Call ${POS_UN}posIsOurs
    ${If} $R9 == "1"
      System::Call 'user32::SendMessageTimeoutW(p R3, i 0x11, p 0, p 1, i 2, i 5000, *p .R7) p .R8' ; SMTO_ABORTIFHUNG
      ${If} $R8 P<> 0
      ${AndIf} $R7 P<> 0
        System::Call 'user32::SendMessageTimeoutW(p R3, i 0x16, p 1, p 1, i 2, i 5000, *p .R7) p .R8'
        StrCpy $posWait 6 ; avant la 0.10.12 : elle ferme l'Espace de travail aussitôt, mais reste ouverte
      ${EndIf}
    ${EndIf}
  ${Loop}
  ${If} $posWait > 0
    StrCpy $R1 0
    GetDLLVersion "$posFolder\${APP_EXECUTABLE_FILENAME}" $R1 $R2 ; $R1 = 10 pour 0.10 ; $R2 commence par le troisième nombre
    IntOp $R2 $R2 >> 16
    ${If} $R1 = 10
    ${AndIf} $R2 < 12
      StrCpy $R1 0
    ${EndIf}
    ${If} $R1 >= 10
      StrCpy $posWait 80 ; elle se ferme toute seule, en 36 secondes au plus (installer-close.ts)
    ${EndIf}
    ClearErrors
  ${EndIf}
FunctionEnd

; Attend au plus $posWait tours que plus rien ne tourne dans $posFolder ; $R0 = processus encore là.
Function ${POS_UN}posWaitApp
  ${Do}
    Call ${POS_UN}posCountProcesses
    ${If} $R0 = 0
    ${OrIf} $posWait <= 0
      ${ExitDo}
    ${EndIf}
    IntOp $posWait $posWait - 1
    Sleep 500
  ${Loop}
FunctionEnd

; Ferme l'application de $posFolder si elle tourne. $posProblem = "" quand plus rien ne tourne. Dans l'assistant, la personne est
; prévenue d'abord ; « Annuler » arrête tout, avant tout changement. L'application est arrêtée net seulement si elle ne se ferme pas.
Function ${POS_UN}posStopApp
  StrCpy $posProblem ""
  StrCpy $posKill "0"
  StrCpy $posWait 0
  ${If} ${isUpdated} ; mise à jour lancée par l'application : elle finit de se fermer d'elle-même
    StrCpy $posWait 20
  ${EndIf}
  Call ${POS_UN}posWaitApp
  ${If} $R0 = 0
    Return
  ${EndIf}
  ${IfNot} ${isUpdated}
    MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST "${PRODUCT_NAME} est ouvert (peut-être seulement près de l'horloge).$\r$\n$\r$\nEnregistrez votre travail, puis cliquez sur OK : ${PRODUCT_NAME} sera fermé." /SD IDOK IDOK posStopAsk
    Goto posStopCancel
  ${EndIf}
  posStopAsk:
  SetDetailsPrint textonly
  DetailPrint "Fermeture de ${PRODUCT_NAME}…"
  SetDetailsPrint lastused
  Call ${POS_UN}posAskApp
  StrCpy $R4 $posWait
  Push $R4
  Call ${POS_UN}posWaitApp
  Pop $R4
  ${If} $R0 > 0
  ${AndIf} $R4 > 6 ; elle sait se fermer elle-même, et ne l'a pas fait : la personne choisit
    MessageBox MB_YESNOCANCEL|MB_ICONEXCLAMATION "${PRODUCT_NAME} n'est pas encore fermé : il vous pose peut-être une question, ou finit d'enregistrer.$\r$\n$\r$\nOui : l'attendre encore.$\r$\nNon : l'arrêter tout de suite. Ce qui n'est pas enregistré sera perdu.$\r$\nAnnuler : ne rien installer ni retirer." /SD IDNO IDYES posStopAsk IDNO posStopNow
    Goto posStopCancel
  ${EndIf}
  posStopNow:
  ${If} $R0 > 0
    StrCpy $R1 0
    ${Do}
      Push $R1
      StrCpy $posKill "1"
      Call ${POS_UN}posCountProcesses
      Sleep 500
      StrCpy $posKill "0"
      Call ${POS_UN}posCountProcesses
      Pop $R1
      IntOp $R1 $R1 + 1
      ${If} $R0 = 0
      ${OrIf} $R1 > 10
        ${ExitDo}
      ${EndIf}
    ${Loop}
    ${If} $R0 > 0
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${PRODUCT_NAME} n'a pas pu être fermé. Fermez-le vous-même, puis cliquez sur Réessayer." /SD IDCANCEL IDRETRY posStopNow
      StrCpy $posProblem "$posFolder\${APP_EXECUTABLE_FILENAME}"
    ${EndIf}
  ${EndIf}
  Return
  posStopCancel:
  SetErrorLevel 1
  Quit
FunctionEnd
