; -----------------------------------------------------------------------------
; Personnalisations NSIS de l'installateur electron-builder (CH-98, SEC-H-12).
;
; Fichier inclus via `nsis.include` (electron-builder.yml) : electron-builder
; l'insère dans l'en-tête partagé du script généré — il est donc compilé à la
; fois dans l'installateur et dans le script qui produit le désinstallateur.
; Seules des macros utilisées par les crochets d'electron-builder sont définies :
;
;   customInit        — exécuté par l'installateur (.onInit, après initMultiUser)
;   customUnInstall   — exécuté par le désinstallateur (section un.*, juste après
;                       setLinkVars et AVANT la suppression des raccourcis et
;                       des fichiers par le code amont)
;
; Constats SEC-H-12 (audit CH-88) et ce qui est corrigé ici :
;   (2) le désinstallateur supprimait les raccourcis « par nom » : un lien n'est
;       désormais retiré que si sa cible réelle pointe vers l'exécutable du
;       dossier désinstallé (lecture COM IShellLinkW) ; un raccourci homonyme
;       étranger est conservé ;
;   (4) le raccourci Bureau « restant » de l'audit tenait à un profil de test
;       non redirigé à la désinstallation ; la suppression vérifiée garantit
;       qu'un raccourci qui pointe réellement vers l'installation est retiré ;
;   (1) en installation interactive, l'utilisateur est averti qu'une
;       installation existante va être désinstallée (annulation possible).
;
; Limites assumées (non corrigeables par script NSIS, documentées au registre) :
;   (1) en mode silencieux /S aucune interaction n'est possible : une seconde
;       installation désinstalle toujours l'existante silencieusement
;       (uninstallOldVersion lance l'ancien désinstallateur avec /S) ;
;   (3) l'identité de désinstallation (clé GUID appId) est partagée par
;       conception : une seconde installation écrase l'entrée Uninstall de la
;       précédente — changer la clé casserait la détection de mise à niveau.
; -----------------------------------------------------------------------------

!include LogicLib.nsh
!include Win\COM.nsh
!include nsDialogs.nsh
!include FileFunc.nsh

; -----------------------------------------------------------------------------
; LibreOffice embarqué (D-341, décision du propriétaire du 2026-12-15) : le MSI
; officiel est livré dans resources\libreoffice ; une page de l'installation
; propose de l'installer pour ce compte (case cochée par défaut, choix gardé pour
; les mises à jour). Installation sans droits d'administrateur : extraction
; administrative du MSI (msiexec /a) dans le dossier ci-dessous, puis copie
; locale du runtime Visual C++ fourni par le MSI (sinon destiné à System32).
; En mode silencieux : /LIBREOFFICE=0 ou /LIBREOFFICE=1, sinon le dernier choix
; (1 la première fois). Version : celle de scripts/prepare-libreoffice.mjs.
; D-373 (recette sur le poste de rémis, 16/12/2026) : l'extraction du MSI dépose le programme directement sous le
; dossier (…\Project OS LibreOffice\program\soffice.exe), pas sous un sous-dossier « LibreOffice » : l'ancien chemin
; attendu faisait tout effacer (« code 0 »). Si une autre version du MSI rangeait tout sous « LibreOffice », son contenu
; est remonté d'un niveau : un seul emplacement, celui que cherche converter.ts (bundledLibreOffice).
; -----------------------------------------------------------------------------
!define POS_LO_VERSION "26.8.3.1"
!define POS_LO_DIR "$LOCALAPPDATA\Programs\Project OS LibreOffice"
!define POS_LO_PROGRAM "${POS_LO_DIR}\program"
!define POS_LO_SOFFICE "${POS_LO_PROGRAM}\soffice.exe"
!define POS_LO_MARK "${POS_LO_DIR}\project-os-libreoffice.txt"
!define POS_LO_REG "Software\Project OS"

; Les fonctions de la page sont définies DANS la macro customPageAfterChangeDir : electron-builder insère ce fichier
; avant `!include MUI2.nsh` (en-tête commun), mais développe cette macro après, au niveau des pages de l'installateur
; (assistedInstaller.nsh) ; MUI_HEADER_TEXT n'existe qu'à partir de là. Le désinstallateur ne la développe pas.
!macro customPageAfterChangeDir
Var posLoChoice
Var posLoCheckbox

; Choix initial : option de ligne de commande, sinon le dernier choix gardé, sinon « oui » à une installation et « non »
; à une mise à jour silencieuse d'un poste qui n'a jamais eu à choisir (aucun LibreOffice imposé par une mise à jour).
; Installation « pour tous les utilisateurs » : LibreOffice n'est pas proposé (il s'installe par compte).
Function posLibreOfficeInitChoice
  Push $0
  Push $1
  Push $2
  ReadRegStr $0 HKCU "${POS_LO_REG}" "LibreOffice"
  ${If} $0 == "0"
  ${OrIf} $0 == "1"
    StrCpy $posLoChoice $0
  ${ElseIf} ${Silent}
  ${AndIf} ${isUpdated}
    StrCpy $posLoChoice "0"
  ${Else}
    StrCpy $posLoChoice "1"
  ${EndIf}
  ${GetParameters} $1
  ClearErrors
  ${GetOptions} $1 "/LIBREOFFICE=" $2
  ${IfNot} ${Errors}
    ${If} $2 == "0"
    ${OrIf} $2 == "1"
      StrCpy $posLoChoice $2
    ${EndIf}
  ${EndIf}
  Pop $2
  Pop $1
  Pop $0
FunctionEnd

Function posLibreOfficePage
  ${If} $installMode == "all"
    StrCpy $posLoChoice "0"
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "LibreOffice" "Aperçu fidèle des documents, export PDF et diapositives en séance"
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 104u "Project OS emploie LibreOffice pour afficher fidèlement les documents Word, Excel et PowerPoint, les exporter en PDF et projeter les diapositives en séance. Sans LibreOffice, Word, Excel et PowerPoint du poste prennent le relais s'ils sont installés, sauf pour les documents venus d'Internet ou d'un courriel, dont seul le texte est alors montré.$\r$\n$\r$\nLibreOffice ${POS_LO_VERSION} est fourni avec cette installation. Il s'installe pour votre compte seulement, sans droits d'administrateur (environ 1,5 Go sur le disque, quelques minutes). La désinstallation de Project OS le retire."
  Pop $0
  ${NSD_CreateCheckbox} 0 110u 100% 12u "Installer LibreOffice ${POS_LO_VERSION}"
  Pop $posLoCheckbox
  ${If} $posLoChoice == "1"
    ${NSD_Check} $posLoCheckbox
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function posLibreOfficeLeave
  Push $0
  ${NSD_GetState} $posLoCheckbox $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $posLoChoice "1"
  ${Else}
    StrCpy $posLoChoice "0"
  ${EndIf}
  Pop $0
FunctionEnd

; Version inscrite par une installation précédente, sur la pile ("" sinon).
Function posLibreOfficeInstalledVersion
  Push $0
  Push $1
  StrCpy $0 ""
  ${If} ${FileExists} "${POS_LO_SOFFICE}"
  ${AndIf} ${FileExists} "${POS_LO_MARK}"
    ClearErrors
    FileOpen $1 "${POS_LO_MARK}" r
    ${IfNot} ${Errors}
      FileRead $1 $0
      FileClose $1
    ${EndIf}
  ${EndIf}
  Pop $1
  Exch $0
FunctionEnd

; Machine d'un fichier PE (chemin sur la pile) : "8664" pour x64, autre valeur ou "" sinon. Le MSI dépose dans le dossier
; System64 les copies x64 ET ARM64 du runtime Visual C++ (mêmes noms) : seules les copies x64 sont gardées.
Function posPeMachine
  Exch $0
  Push $1
  Push $2
  Push $3
  Push $4
  StrCpy $4 ""
  ClearErrors
  FileOpen $1 $0 r
  ${IfNot} ${Errors}
    FileSeek $1 60
    FileReadByte $1 $2
    FileReadByte $1 $3
    IntOp $3 $3 << 8
    IntOp $2 $2 + $3
    FileReadByte $1 $3
    IntOp $3 $3 << 16
    IntOp $2 $2 + $3
    FileSeek $1 $2
    FileReadByte $1 $3
    ${If} $3 == 80 ; « P » de « PE\0\0 »
      FileSeek $1 4 CUR
      FileReadByte $1 $2
      FileReadByte $1 $3
      IntOp $3 $3 << 8
      IntOp $2 $2 + $3
      IntFmt $4 "%X" $2
    ${EndIf}
    FileClose $1
  ${EndIf}
  StrCpy $0 $4
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

Function posLibreOfficeInstall
  Push $0
  Push $1
  Push $2
  Push $3
  Push $R0
  StrCpy $R0 "$INSTDIR\resources\libreoffice\LibreOffice.msi"
  ${If} $installMode == "all"
    StrCpy $posLoChoice "0"
    DetailPrint "Installation pour tous les utilisateurs : LibreOffice n'est pas installé (il s'installe pour un compte). Sans lui, les documents venus d'Internet ou d'un courriel ne sont montrés qu'en texte : chaque compte peut installer LibreOffice lui-même."
  ${ElseIf} $posLoChoice == "1"
    Call posLibreOfficeInstalledVersion
    Pop $0
    ${If} $0 == "${POS_LO_VERSION}"
      DetailPrint "LibreOffice ${POS_LO_VERSION} déjà installé pour ce compte : conservé."
    ${ElseIf} ${FileExists} $R0
      RMDir /r "${POS_LO_DIR}"
      CreateDirectory "${POS_LO_DIR}"
      DetailPrint "Installation de LibreOffice ${POS_LO_VERSION} pour ce compte (quelques minutes)…"
      ExecWait '"$SYSDIR\msiexec.exe" /a "$R0" /qn /l*v "$TEMP\project-os-libreoffice.log" TARGETDIR="${POS_LO_DIR}"' $1
      ; Rangement sous un sous-dossier « LibreOffice » : remonté d'un niveau (D-373), un seul emplacement possible.
      ${If} $1 == 0
      ${AndIfNot} ${FileExists} "${POS_LO_SOFFICE}"
      ${AndIf} ${FileExists} "${POS_LO_DIR}\LibreOffice\program\soffice.exe"
        DetailPrint "LibreOffice extrait sous « LibreOffice » : contenu remonté dans ${POS_LO_DIR}."
        FindFirst $2 $3 "${POS_LO_DIR}\LibreOffice\*.*"
        ${DoWhile} $3 != ""
          ${If} $3 != "."
          ${AndIf} $3 != ".."
            Rename "${POS_LO_DIR}\LibreOffice\$3" "${POS_LO_DIR}\$3"
          ${EndIf}
          FindNext $2 $3
        ${Loop}
        FindClose $2
        RMDir "${POS_LO_DIR}\LibreOffice"
      ${EndIf}
      ${If} $1 == 0
      ${AndIf} ${FileExists} "${POS_LO_SOFFICE}"
        ; Runtime Visual C++ (prévu pour System32 par le MSI) : copies x64 seulement, à côté de soffice.exe.
        FindFirst $2 $3 "${POS_LO_DIR}\System64\*.dll"
        ${DoWhile} $3 != ""
          Push "${POS_LO_DIR}\System64\$3"
          Call posPeMachine
          Pop $0
          ${If} $0 == "8664"
            CopyFiles /SILENT "${POS_LO_DIR}\System64\$3" "${POS_LO_PROGRAM}"
          ${Else}
            DetailPrint "Runtime Visual C++ : $3 ignoré (machine $0, pas x64)."
          ${EndIf}
          FindNext $2 $3
        ${Loop}
        FindClose $2
        ${IfNot} ${FileExists} "${POS_LO_PROGRAM}\vcruntime140.dll"
        ${AndIfNot} ${FileExists} "$SYSDIR\vcruntime140.dll"
          DetailPrint "Runtime Visual C++ x64 introuvable : LibreOffice pourrait ne pas démarrer (journal : $TEMP\project-os-libreoffice.log)."
        ${EndIf}
        ; Polices fournies par LibreOffice (prévues pour le dossier Fonts de Windows) : rangées dans ses polices propres.
        CreateDirectory "${POS_LO_DIR}\share\fonts\truetype"
        CopyFiles /SILENT "${POS_LO_DIR}\Fonts\*.*" "${POS_LO_DIR}\share\fonts\truetype"
        RMDir /r "${POS_LO_DIR}\Fonts"
        RMDir /r "${POS_LO_DIR}\System64"
        RMDir /r "${POS_LO_DIR}\System"
        Delete "${POS_LO_DIR}\*.msi"
        FileOpen $2 "${POS_LO_MARK}" w
        FileWrite $2 "${POS_LO_VERSION}"
        FileClose $2
        DetailPrint "LibreOffice ${POS_LO_VERSION} installé : ${POS_LO_DIR}"
      ${Else}
        RMDir /r "${POS_LO_DIR}"
        DetailPrint "LibreOffice n'a pas pu être installé (code $1, journal : $TEMP\project-os-libreoffice.log) ; Project OS fonctionne sans lui."
        ${IfNot} ${Silent}
          MessageBox MB_OK|MB_ICONEXCLAMATION "LibreOffice n'a pas pu être installé (code $1).$\r$\n$\r$\nProject OS est installé et fonctionne sans lui : Word, Excel et PowerPoint du poste prennent le relais s'ils sont présents. Vous pourrez relancer cette installation plus tard."
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${Else}
    ${If} ${FileExists} "${POS_LO_MARK}"
      DetailPrint "LibreOffice non choisi : la copie installée par Project OS est retirée."
      RMDir /r "${POS_LO_DIR}"
    ${EndIf}
  ${EndIf}
  ${If} $installMode != "all"
    WriteRegStr HKCU "${POS_LO_REG}" "LibreOffice" $posLoChoice
  ${EndIf}
  ; L'installateur de LibreOffice ne sert plus une fois le choix appliqué : il ne reste pas sur le disque.
  Delete $R0
  Pop $R0
  Pop $3
  Pop $2
  Pop $1
  Pop $0
FunctionEnd

  Page custom posLibreOfficePage posLibreOfficeLeave
!macroend

!macro customInstall
  Call posLibreOfficeInstall
!macroend

!macro customInit
  !ifndef INSTALL_MODE_PER_ALL_USERS
    ; Une installation antérieure éventuelle sera désinstallée par
    ; uninstallOldVersion (ancien désinstallateur relancé en /S — silencieux par
    ; construction, aucune confirmation possible en mode /S). En mode
    ; interactif : avertissement et possibilité d'annuler avant toute écriture.
    ${If} $hasPerUserInstallation == "1"
    ${OrIf} $hasPerMachineInstallation == "1"
      StrCpy $0 ""
      ${If} $hasPerUserInstallation == "1"
        StrCpy $0 $perUserInstallationFolder
      ${ElseIf} $hasPerMachineInstallation == "1"
        StrCpy $0 $perMachineInstallationFolder
      ${EndIf}
      DetailPrint "Installation existante de ${PRODUCT_NAME} détectée : $0 — elle sera remplacée (données utilisateur conservées)."
      ${IfNot} ${Silent}
        MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST "Une installation existante de ${PRODUCT_NAME} a été trouvée :$\r$\n$0$\r$\n$\r$\nContinuer la désinstallera avant d'installer cette version (vos données personnelles sont conservées).$\r$\n$\r$\nContinuer ?" IDOK +2
        Quit
      ${EndIf}
    ${EndIf}
  !endif
  !ifndef BUILD_UNINSTALLER
    Call posLibreOfficeInitChoice
  !endif
!macroend

!ifdef BUILD_UNINSTALLER
; Lit la cible d'un raccourci .lnk via COM (IPersistFile::Load puis
; IShellLinkW::GetPath, SLGP_RAWPATH) — aucun plugin additionnel : le plugin
; System de NSIS suffit (appels vtable `objet->index`).
; Entrée : chemin du .lnk sur la pile ; sortie : cible absolue ou "" si illisible.
Function un.posReadShortcutTarget
  Exch $0            ; $0 = chemin du .lnk ; pile : [$0_orig]
  Push $1            ; $1 = cible lue (résultat)
  Push $2            ; $2 = IShellLinkW*
  Push $3            ; $3 = HRESULT
  Push $4            ; $4 = 1 si CoUninitialize est à appeler
  Push $9            ; $9 = IPersistFile*
  StrCpy $1 ""
  StrCpy $4 "0"
  System::Call 'ole32::CoInitialize(p 0) i .r3'
  ${If} $3 = 0       ; S_OK
  ${OrIf} $3 = 1     ; S_FALSE (déjà initialisé par ce fil)
    StrCpy $4 "1"
  ${EndIf}
  !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r2 .r3
  ${If} $3 = 0
  ${AndIf} $2 P<> 0
    ${IUnknown::QueryInterface} $2 '("${IID_IPersistFile}",.r9).r3'
    ${If} $3 = 0
    ${AndIf} $9 P<> 0
      ${IPersistFile::Load} $9 '("$0",0).r3'
      ${If} $3 = 0
        ; GetPath(pszFile, cch, pfd=NULL, SLGP_RAWPATH=4)
        ${IShellLink::GetPath} $2 '(.r1,${NSIS_MAX_STRLEN},0,4).r3'
        ${If} $3 != 0
          StrCpy $1 ""
        ${EndIf}
      ${EndIf}
      ${IUnknown::Release} $9 ""
    ${EndIf}
    ${IUnknown::Release} $2 ""
  ${EndIf}
  ${If} $4 = 1
    System::Call 'ole32::CoUninitialize()'
  ${EndIf}
  StrCpy $0 $1
  Pop $9
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Exch $0            ; $0 restauré ; pile : [résultat]
FunctionEnd

; $LIEN (variable) : si le raccourci existe et que sa cible ne pointe pas vers
; l'exécutable désinstallé, la variable est vidée — la suppression amont
; (`WinShell::UninstShortcut` + `Delete`, uninstaller.nsh) devient sans effet
; et le raccourci étranger est préservé.
!macro posKeepShortcutIfForeign LIEN
  ${If} "${LIEN}" != ""
  ${AndIf} ${FileExists} "${LIEN}"
    Push "${LIEN}"
    Call un.posReadShortcutTarget
    Pop $R8
    ${If} $R8 != "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      DetailPrint `Raccourci "${LIEN}" conservé : cible étrangère "$R8" (attendue : $INSTDIR\${APP_EXECUTABLE_FILENAME}).`
      StrCpy ${LIEN} ""
    ${EndIf}
  ${EndIf}
!macroend
!endif

; -----------------------------------------------------------------------------
; Effacer aussi les réglages du poste à la désinstallation (OPS-N05, D-427).
; Une page du désinstallateur (après l'accueil) propose une case, DÉCOCHÉE par défaut. Cochée, la désinstallation efface
; seulement le dossier des réglages de l'application — userData d'Electron, %APPDATA%\Project OS : son nom vient du
; `productName` de package.json (« Project OS »), qui donne aussi ${PRODUCT_NAME} ici. Il contient les réglages, la clé
; du poste, le coffre des mots de passe (dont celui de la sauvegarde programmée), le réglage des sauvegardes programmées,
; les journaux, les dictionnaires. Jamais un espace (ils sont rangés où la personne les a créés, par défaut
; Documents\Project OS), jamais une sauvegarde, jamais le dossier Documents.
; Rien n'est effacé en mode silencieux (/S) ni pendant une mise à jour : la case n'existe que dans l'assistant.
; Installation « pour tous les utilisateurs » ($installMode == "all", proposée par l'assistant puisque oneClick et
; perMachine sont à false) : le désinstallateur s'élève, il peut tourner sous le compte d'un administrateur et son
; %APPDATA% « courant » ne serait pas celui de la personne. La page n'est alors pas proposée et rien n'est effacé.
; Les fonctions sont dans la macro (développée après MUI2, dans le désinstallateur seulement), comme pour LibreOffice.
; -----------------------------------------------------------------------------
!define POS_SETTINGS_DIR "$APPDATA\${PRODUCT_NAME}"

!macro customUnWelcomePage
!insertmacro MUI_UNPAGE_WELCOME
Var posEraseSettings
Var posEraseCheckbox

Function un.posSettingsPage
  StrCpy $posEraseSettings "0"
  ${If} ${Silent}
  ${OrIf} ${isUpdated}
  ${OrIf} $installMode == "all"
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "Réglages de ce poste" "Vos espaces et vos sauvegardes ne sont pas touchés"
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 62u "Project OS garde sur ce poste ses réglages, les accès et mots de passe enregistrés et les clés des espaces dont vous avez choisi de vous souvenir. Par défaut, la désinstallation les conserve : une réinstallation retrouve tout.$\r$\n$\r$\nVos espaces et vos sauvegardes ne sont jamais effacés par la désinstallation. Si vous cochez la case, il faudra retaper le mot de passe de chaque espace ; un espace créé sans mot de passe ne pourrait plus s'ouvrir."
  Pop $0
  ${NSD_CreateCheckbox} 0 72u 100% 24u "Effacer aussi les réglages et les clés gardées sur ce poste (vos espaces et vos sauvegardes ne sont pas touchés)"
  Pop $posEraseCheckbox
  ${NSD_Uncheck} $posEraseCheckbox
  nsDialogs::Show
FunctionEnd

Function un.posSettingsLeave
  ${NSD_GetState} $posEraseCheckbox $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $posEraseSettings "1"
  ${Else}
    StrCpy $posEraseSettings "0"
  ${EndIf}
FunctionEnd

UninstPage custom un.posSettingsPage un.posSettingsLeave
!macroend

!macro customUnInstall
  ; Inséré avant la suppression amont des raccourcis : même garde `isKeepShortcuts`
  ; que le code amont (mise à jour demandant de conserver les raccourcis).
  ${IfNot} ${isKeepShortcuts}
    !ifdef BUILD_UNINSTALLER
      !insertmacro posKeepShortcutIfForeign $oldDesktopLink
      !insertmacro posKeepShortcutIfForeign $oldStartMenuLink
    !endif
  ${EndIf}
  ; Démarrage avec la session Windows (EP-14, US-048) : l'application inscrit elle-même la valeur « Project OS » de la clé
  ; Run du compte (`app.setLoginItemSettings`, nom fixé dans src/main/background.ts) ; la désinstallation la retire, avec son
  ; état « approuvé » du gestionnaire des tâches. Une mise à jour ne la touche pas (choix de la personne gardé, entrée
  ; désactivée comprise) : le chemin de l'exécutable ne change pas.
  ; LibreOffice installé par Project OS (D-341) : retiré avec lui, gardé pour une mise à jour.
  ${IfNot} ${isUpdated}
    RMDir /r "${POS_LO_DIR}"
    DeleteRegValue HKCU "${POS_LO_REG}" "LibreOffice"
  ${EndIf}
  ${IfNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Project OS"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Project OS"
  ${EndIf}
  ; Case « Effacer aussi les réglages » : cochée par la personne dans l'assistant seulement (jamais en mode silencieux,
  ; jamais pendant une mise à jour, jamais pour une installation « pour tous les utilisateurs », où la page n'est pas
  ; proposée : voir plus haut). Un seul dossier, jamais « Documents » ni un espace ni une sauvegarde. Installation par
  ; compte : Electron range userData dans le profil de ce compte, contexte « courant ».
  ${IfNot} ${Silent}
  ${AndIfNot} ${isUpdated}
    !ifdef BUILD_UNINSTALLER
      ${If} $posEraseSettings == "1"
      ${AndIf} $installMode != "all"
        SetShellVarContext current
        ${If} "$APPDATA" != ""
          ClearErrors
          RMDir /r "${POS_SETTINGS_DIR}"
          ${If} ${Errors}
            DetailPrint "Certains réglages n'ont pas pu être effacés : ${POS_SETTINGS_DIR}"
            MessageBox MB_OK|MB_ICONEXCLAMATION "Certains réglages n'ont pas pu être effacés (un fichier était peut-être encore ouvert).$\r$\n$\r$\nVous pouvez supprimer vous-même ce dossier :$\r$\n${POS_SETTINGS_DIR}" /SD IDOK
          ${Else}
            DetailPrint "Réglages du poste effacés : ${POS_SETTINGS_DIR}"
          ${EndIf}
        ${EndIf}
      ${EndIf}
    !endif
  ${EndIf}
!macroend
