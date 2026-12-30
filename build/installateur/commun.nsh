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
Var posProblem  ; "" : réussi ; sinon le fichier qui a résisté
Var posKill     ; "1" : les processus trouvés sont arrêtés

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

; Range à part ($PLUGINSDIR\ancien) les fichiers de $posList qui sont dans $posFolder. Un fichier retenu par un autre logiciel :
; tout est remis en place et $posProblem le nomme.
Function ${POS_UN}posMoveOut
  StrCpy $posProblem ""
  SetOutPath $TEMP
  CreateDirectory "$PLUGINSDIR\ancien"
  FileOpen $R9 $posList r
  ${Do}
    Call ${POS_UN}posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${ElseIf} $R6 == "D"
      CreateDirectory "$PLUGINSDIR\ancien\$R8"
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
      ClearErrors
      Rename "$posFolder\$R8" "$PLUGINSDIR\ancien\$R8"
      ; Vers un autre disque, Windows copie puis efface, et dit « réussi » même si l'original, tenu, est resté.
      ${If} ${Errors}
      ${OrIf} ${FileExists} "$posFolder\$R8"
        StrCpy $posProblem "$posFolder\$R8"
      ${EndIf}
      ${If} $R8 == "${UNINSTALL_FILENAME}" ; le désinstallateur en cours d'exécution
        StrCpy $posProblem ""
      ${ElseIf} $posProblem != ""
        ${ExitDo}
      ${EndIf}
    ${EndIf}
  ${Loop}
  ${If} $posProblem != ""
    FileSeek $R9 0
    ${Do}
      Call ${POS_UN}posNextLine
      ${If} $R6 == ""
        ${ExitDo}
      ${EndIf}
      ${If} $R6 == "F"
      ${AndIf} ${FileExists} "$PLUGINSDIR\ancien\$R8"
        Rename "$PLUGINSDIR\ancien\$R8" "$posFolder\$R8"
      ${EndIf}
    ${Loop}
    FileClose $R9
  ${Else}
    FileClose $R9
    Call ${POS_UN}posRemoveListed
    StrCpy $posProblem "" ; tout est rangé à part : ce qui resterait (le désinstallateur) sera remplacé
  ${EndIf}
  ClearErrors
FunctionEnd

; Efface les fichiers de $posList dans $posFolder, puis ses dossiers seulement s'ils sont vides. $posProblem : premier fichier resté.
Function ${POS_UN}posRemoveListed
  StrCpy $posProblem ""
  SetOutPath $TEMP
  FileOpen $R9 $posList r
  ${Do}
    Call ${POS_UN}posNextLine
    ${If} $R6 == ""
      ${ExitDo}
    ${ElseIf} $R6 == "D"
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
  RMDir "$posFolder"
  ClearErrors
FunctionEnd

; $R0 = nombre de processus dont le programme est DANS $posFolder (barre finale comprise : « Project OS sauvegardes » n'en est pas),
; sans compter celui-ci. Appels directs à Windows, sans PowerShell : une apostrophe dans le chemin ne gêne plus, et un poste où
; PowerShell est bloqué est traité pareil.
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
      ${If} $R6 <> $R2
        System::Call 'kernel32::OpenProcess(i 0x1000, i 0, i R6) p .R7' ; PROCESS_QUERY_LIMITED_INFORMATION
        ${If} $R7 P<> 0
          System::Call 'kernel32::QueryFullProcessImageNameW(p R7, i 0, w .R8, *i ${NSIS_MAX_STRLEN}) i .R9'
          System::Call 'kernel32::CloseHandle(p R7)'
          ${If} $R9 = 0
            StrCpy $R8 ""
          ${EndIf}
          StrCpy $R9 $R8 $R1
          ${If} $R9 == "$posFolder\"
            IntOp $R0 $R0 + 1
            ${If} $posKill == "1"
              System::Call 'kernel32::OpenProcess(i 1, i 0, i R6) p .R7' ; PROCESS_TERMINATE
              ${If} $R7 P<> 0
                System::Call 'kernel32::TerminateProcess(p R7, i 0)'
                System::Call 'kernel32::CloseHandle(p R7)'
              ${EndIf}
            ${EndIf}
          ${EndIf}
        ${EndIf}
      ${EndIf}
      System::Call 'kernel32::Process32NextW(p R3, p R4) i .R5'
    ${Loop}
    System::Free $R4
    System::Call 'kernel32::CloseHandle(p R3)'
  ${EndIf}
FunctionEnd

; Ferme l'application de $posFolder si elle tourne. $posProblem = "" quand plus rien ne tourne. Dans l'assistant, la personne est
; prévenue d'abord ; « Annuler » arrête tout, avant tout changement.
Function ${POS_UN}posStopApp
  StrCpy $posProblem ""
  StrCpy $posKill "0"
  Call ${POS_UN}posCountProcesses
  ${If} ${isUpdated} ; mise à jour lancée par l'application : elle finit de se fermer d'elle-même
    StrCpy $R1 0
    ${DoWhile} $R0 > 0
      IntOp $R1 $R1 + 1
      ${If} $R1 > 20
        ${ExitDo}
      ${EndIf}
      Push $R1
      Sleep 500
      Call ${POS_UN}posCountProcesses
      Pop $R1
    ${Loop}
  ${ElseIf} $R0 > 0
    MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST "${PRODUCT_NAME} est ouvert (peut-être seulement près de l'horloge).$\r$\n$\r$\nEnregistrez votre travail, puis cliquez sur OK : ${PRODUCT_NAME} sera fermé." /SD IDOK IDOK +2
    Quit
  ${EndIf}
  ${If} $R0 > 0
    posStopAgain:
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
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${PRODUCT_NAME} n'a pas pu être fermé. Fermez-le vous-même, puis cliquez sur Réessayer." /SD IDCANCEL IDRETRY posStopAgain
      StrCpy $posProblem "$posFolder\${APP_EXECUTABLE_FILENAME}"
    ${EndIf}
  ${EndIf}
FunctionEnd
