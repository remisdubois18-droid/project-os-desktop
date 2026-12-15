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
; -----------------------------------------------------------------------------
!define POS_LO_VERSION "26.8.3.1"
!define POS_LO_DIR "$LOCALAPPDATA\Programs\Project OS LibreOffice"
!define POS_LO_SOFFICE "${POS_LO_DIR}\LibreOffice\program\soffice.exe"
!define POS_LO_MARK "${POS_LO_DIR}\project-os-libreoffice.txt"
!define POS_LO_REG "Software\Project OS"

!ifndef BUILD_UNINSTALLER
Var posLoChoice
Var posLoCheckbox

; Choix initial : option de ligne de commande, sinon le dernier choix gardé, sinon « oui ».
Function posLibreOfficeInitChoice
  StrCpy $posLoChoice "1"
  ReadRegStr $0 HKCU "${POS_LO_REG}" "LibreOffice"
  ${If} $0 == "0"
    StrCpy $posLoChoice "0"
  ${EndIf}
  ${GetParameters} $1
  ClearErrors
  ${GetOptions} $1 "/LIBREOFFICE=" $2
  ${IfNot} ${Errors}
    ${If} $2 == "0"
      StrCpy $posLoChoice "0"
    ${ElseIf} $2 == "1"
      StrCpy $posLoChoice "1"
    ${EndIf}
  ${EndIf}
FunctionEnd

Function posLibreOfficePage
  !insertmacro MUI_HEADER_TEXT "LibreOffice" "Aperçu fidèle des documents, export PDF et diapositives en séance"
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 64u "Project OS emploie LibreOffice pour afficher fidèlement les documents Word, Excel et PowerPoint, les exporter en PDF et projeter les diapositives en séance. Sans LibreOffice, Word, Excel et PowerPoint du poste prennent le relais s'ils sont installés.$\r$\n$\r$\nLibreOffice ${POS_LO_VERSION} est fourni avec cette installation ; il s'installe pour votre compte seulement, sans droits d'administrateur (environ 1 Go sur le disque). La désinstallation de Project OS le retire."
  Pop $0
  ${NSD_CreateCheckbox} 0 74u 100% 12u "Installer LibreOffice ${POS_LO_VERSION}"
  Pop $posLoCheckbox
  ${If} $posLoChoice == "1"
    ${NSD_Check} $posLoCheckbox
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function posLibreOfficeLeave
  ${NSD_GetState} $posLoCheckbox $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $posLoChoice "1"
  ${Else}
    StrCpy $posLoChoice "0"
  ${EndIf}
FunctionEnd

; Rend dans $0 la version inscrite par une installation précédente ("" sinon).
Function posLibreOfficeInstalledVersion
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
FunctionEnd

Function posLibreOfficeInstall
  StrCpy $R0 "$INSTDIR\resources\libreoffice\LibreOffice.msi"
  ${If} $posLoChoice == "1"
    Call posLibreOfficeInstalledVersion
    ${If} $0 == "${POS_LO_VERSION}"
      DetailPrint "LibreOffice ${POS_LO_VERSION} déjà installé pour ce compte : conservé."
    ${ElseIf} ${FileExists} $R0
      RMDir /r "${POS_LO_DIR}"
      CreateDirectory "${POS_LO_DIR}"
      DetailPrint "Installation de LibreOffice ${POS_LO_VERSION} pour ce compte (quelques minutes)…"
      ExecWait '"$SYSDIR\msiexec.exe" /a "$R0" /qn TARGETDIR="${POS_LO_DIR}"' $1
      ${If} $1 == 0
      ${AndIf} ${FileExists} "${POS_LO_SOFFICE}"
        ; Runtime Visual C++ fourni par le MSI pour System32 : déployé à côté de soffice.exe (déploiement local).
        CopyFiles /SILENT "${POS_LO_DIR}\System64\*.dll" "${POS_LO_DIR}\LibreOffice\program"
        RMDir /r "${POS_LO_DIR}\System64"
        RMDir /r "${POS_LO_DIR}\System"
        Delete "${POS_LO_DIR}\*.msi"
        FileOpen $2 "${POS_LO_MARK}" w
        FileWrite $2 "${POS_LO_VERSION}"
        FileClose $2
        DetailPrint "LibreOffice ${POS_LO_VERSION} installé : ${POS_LO_DIR}"
      ${Else}
        RMDir /r "${POS_LO_DIR}"
        DetailPrint "LibreOffice n'a pas pu être installé (code $1) ; Project OS fonctionne sans lui."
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
  WriteRegStr HKCU "${POS_LO_REG}" "LibreOffice" $posLoChoice
  ; L'installateur de LibreOffice ne sert plus une fois le choix appliqué : il ne reste pas sur le disque.
  Delete $R0
FunctionEnd
!endif

!macro customPageAfterChangeDir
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
!macroend
