; Banc de compilation de build/installer.nsh (D-341) : mêmes crochets qu'electron-builder (customInit, page après le
; dossier, customInstall, customUnInstall), variables d'electron-builder simulées, avertissements traités en erreurs.
; Compilé par tests/unit/d341-installateur-libreoffice.test.ts avec le makensis du cache d'electron-builder.
Unicode true
!pragma warning error all
!define PRODUCT_NAME "Project OS"
!define APP_EXECUTABLE_FILENAME "Project OS.exe"
Var hasPerUserInstallation
Var hasPerMachineInstallation
Var perUserInstallationFolder
Var perMachineInstallationFolder
Var installMode
!macro _isUpdated _a _b _t _f
  StrCmp "" "x" `${_t}` `${_f}`
!macroend
!define isUpdated `"" isUpdated ""`
!macro _isKeepShortcuts _a _b _t _f
  StrCmp "" "x" `${_t}` `${_f}`
!macroend
!define isKeepShortcuts `"" isKeepShortcuts ""`
!ifdef BUILD_UNINSTALLER
Var oldDesktopLink
Var oldStartMenuLink
!endif
; Même ordre qu'electron-builder : le fichier inclus vient avant MUI2 (en-tête commun), les pages après.
!include "${POS_INSTALLER_NSH}"
!include MUI2.nsh
OutFile "${POS_OUT}"
InstallDir "C:\\posinst"
RequestExecutionLevel user
!ifndef BUILD_UNINSTALLER
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro customPageAfterChangeDir
!insertmacro MUI_PAGE_INSTFILES
!else
; Ordre d'electron-builder (assistedInstaller.nsh) : accueil du désinstallateur (customUnWelcomePage) avant
; MUI_UNPAGE_INSTFILES ; la page d'installation n'est là que pour la section qui écrit le désinstallateur.
!insertmacro customUnWelcomePage
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_INSTFILES
!endif
!insertmacro MUI_LANGUAGE "French"
Function .onInit
  StrCpy $hasPerUserInstallation "0"
  StrCpy $hasPerMachineInstallation "0"
  StrCpy $perUserInstallationFolder ""
  StrCpy $perMachineInstallationFolder ""
  StrCpy $installMode CurrentUser
  !insertmacro customInit
FunctionEnd
!ifndef BUILD_UNINSTALLER
Section
  !insertmacro customInstall
SectionEnd
!else
Section
  WriteUninstaller "${POS_OUT}.un.exe"
SectionEnd
Section "Uninstall"
  !insertmacro customUnInstall
SectionEnd
!endif
