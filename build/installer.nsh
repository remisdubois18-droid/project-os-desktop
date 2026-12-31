; -----------------------------------------------------------------------------
; Personnalisations NSIS de l'installateur electron-builder (CH-98, SEC-H-12).
;
; Fichier inclus via `nsis.include` (electron-builder.yml) : electron-builder
; l'insère dans l'en-tête partagé du script généré — il est donc compilé à la
; fois dans l'installateur et dans le script qui produit le désinstallateur.
; Seules des macros utilisées par les crochets d'electron-builder sont définies :
;
;   customWelcomePage, customPageAfterChangeDir, customFinishPage — pages de l'assistant : contrôle après « pour qui ? », dossier, fin
;   customHeader      — fonctions du projet et section « -preparer », avant la section d'electron-builder
;   customInit        — version de Windows, avant toute question
;   customCheckAppRunning — application ouverte
;   customUnInstallCheck, customUnInstallCheckCurrentUser — juste avant la copie, là où electron-builder relit le résultat d'un ancien
;                       désinstallateur, jamais lancé ici : la copie est envoyée dans un dossier de travail
;   customFiles_x64   — copie finie : contrôle, puis échange avec la version en place
;   customInstall     — après la copie des fichiers
;   customUnWelcomePage, customUninstallPage, customRemoveFiles — pages et retrait du désinstallateur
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
;       installation existante va être remplacée (annulation possible) : posFolderPre, une fois le mode choisi.
;
; Limites assumées (non corrigeables par script NSIS, documentées au registre) :
;   (1) en mode silencieux /S aucune interaction n'est possible : une seconde
;       installation remplace toujours l'existante du même mode, sans question ;
;   (3) l'identité de désinstallation (clé GUID appId) est partagée par
;       conception : une seconde installation écrase l'entrée Uninstall de la
;       précédente — changer la clé casserait la détection de mise à niveau.
;
; Audit du 30/12/2026 (D-1300 à D-1305) : le corps est dans build/installateur/ (commun.nsh, pose.nsh). La liste des fichiers posés
; (build/installateur-genere/) est écrite à chaque construction par scripts/liste-installateur.mjs, crochet d'electron-builder.yml.
; -----------------------------------------------------------------------------

!include "installateur-genere\liste.nsh"
!include LogicLib.nsh
!include Win\COM.nsh
!include nsDialogs.nsh

; Préfixe exigé par NSIS pour une fonction du désinstallateur.
!ifdef BUILD_UNINSTALLER
  !define POS_UN "un."
!else
  !define POS_UN ""
!endif

; -----------------------------------------------------------------------------
; LibreOffice n'est plus livré (choix du propriétaire du 2026-12-22, remplace la partie LibreOffice de D-341) : Word,
; Excel et PowerPoint du poste font l'aperçu et l'export, et un LibreOffice installé à part reste employé. Les versions
; précédentes en installaient une copie pour le compte (environ 1,5 Go) dans le dossier ci-dessous, qui
; n'appartient qu'à Project OS : l'installation et la désinstallation la retirent, avec le choix gardé au registre.
; Jamais « pour tous les utilisateurs » : $LOCALAPPDATA y désigne C:\ProgramData (SetShellVarContext all), où n'importe quel
; compte peut poser un dossier ou un lien, et l'effacement se ferait avec les droits d'administrateur.
; -----------------------------------------------------------------------------
!define POS_OLD_LO_DIR "$LOCALAPPDATA\Programs\Project OS LibreOffice"
!define POS_OLD_LO_REG "Software\Project OS"

!macro posRemoveOldLibreOffice
  ${If} $installMode != "all"
    ${If} ${FileExists} "${POS_OLD_LO_DIR}\*.*"
      DetailPrint "Retrait du LibreOffice installé par une version précédente de Project OS : ${POS_OLD_LO_DIR}"
      RMDir /r "${POS_OLD_LO_DIR}"
    ${EndIf}
    DeleteRegValue HKCU "${POS_OLD_LO_REG}" "LibreOffice"
    DeleteRegKey /ifempty HKCU "${POS_OLD_LO_REG}"
  ${EndIf}
!macroend

!macro customHeader
  !include "installateur\textes.nsh"
  !include "installateur\commun.nsh"
  !ifndef BUILD_UNINSTALLER
    !include "installateur\pose.nsh"
  !endif
!macroend

; ----- Pages de l'installateur ------------------------------------------------------------------------------------------------------

; Fonction appelée à la sortie de la page suivante, « pour qui ? » (multiUserUi.nsh).
!macro customWelcomePage
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE posModeLeave
!macroend

; Page du dossier, à la place de celle d'electron-builder (`allowToChangeInstallationDirectory: false`) : elle seule peut refuser un
; dossier et le dire. La constante est rétablie ensuite : installUtil.nsh s'en sert pour recréer les raccourcis à une installation à la main.
!macro customPageAfterChangeDir
  !define MUI_PAGE_CUSTOMFUNCTION_PRE posFolderPre
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE posFolderLeave
  !define MUI_DIRECTORYPAGE_TEXT_TOP "${PRODUCT_NAME} va être installé dans le dossier ci-dessous. Le dossier proposé convient dans presque tous les cas.$\r$\n$\r$\nCe dossier est celui du programme, pas celui de vos Espaces de travail."
  !insertmacro MUI_PAGE_DIRECTORY
  !define MUI_PAGE_CUSTOMFUNCTION_PRE posInstallPre
  ; « Abandonner » devant un fichier que Windows n'a pas pu écrire : rien n'a encore été échangé (posSwap).
  !define MUI_INSTFILESPAGE_ABORTHEADER_TEXT "Installation arrêtée"
  !define MUI_INSTFILESPAGE_ABORTHEADER_SUBTEXT "Rien n'a changé sur cet ordinateur. Vérifiez la place libre, puis relancez cet installateur."
  !define allowToChangeInstallationDirectory
!macroend

; Dernière page : celle d'electron-builder (assistedInstaller.nsh), avec une case de plus (D-1426), montrée par posFinishShow.
!macro customFinishPage
  Function StartApp
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" ""
  FunctionEnd
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_FUNCTION StartApp
  !define MUI_FINISHPAGE_SHOWREADME
  !define MUI_FINISHPAGE_SHOWREADME_TEXT "Remettre le raccourci sur le Bureau"
  !define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
  !define MUI_FINISHPAGE_SHOWREADME_FUNCTION posRestoreLink
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW posFinishShow
  !insertmacro MUI_PAGE_FINISH
!macroend

; ----- Installation -----------------------------------------------------------------------------------------------------------------

!macro customInit
  Call posCheckWindows
!macroend

!macro customUnInstallCheck
  Call posBeginCopy
!macroend

!macro customUnInstallCheckCurrentUser
  ${If} $posUninstallUser != "" ; retirée si l'installation pour tous aboutit
    WriteRegStr HKCU "${UNINSTALL_REGISTRY_KEY}" UninstallString $posUninstallUser
  ${EndIf}
!macroend

; Le désinstallateur est posé avec le reste, contrôlé et échangé avec lui ; electron-builder ne le réécrit pas ensuite.
!macro customFiles_x64
  Call posCheckCopied
  File "/oname=${UNINSTALL_FILENAME}" "${UNINSTALLER_OUT_FILE}"
  Call posSwap
  SetOverwrite off
!macroend

; L'installateur s'en est occupé dans la section « -preparer » ; electron-builder ne le fait pas quand l'installateur est élevé.
!macro customCheckAppRunning
  !ifdef BUILD_UNINSTALLER
    StrCpy $posFolder $INSTDIR
    Call un.posStopApp
    ${If} $posProblem != ""
      SetErrorLevel 7
      Quit
    ${EndIf}
  !endif
!macroend

!macro customInstall
  SetOverwrite on
  ${If} $posKeepLinks == "1"
    WinShell::UninstShortcut "$newDesktopLink"
    Delete "$newDesktopLink"
  ${EndIf}
  ${If} $posKeepMenu == "1"
    WinShell::UninstShortcut "$newStartMenuLink"
    Delete "$newStartMenuLink"
    StrCpy $launchLink "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
  ${EndIf}
  !insertmacro posRemoveInstallerCopy
  Call posVerifyCopy
  !insertmacro posRemoveOldLibreOffice
!macroend

; electron-builder garde une copie de l'installateur (environ 200 Mo) pour ses propres mises à jour, dont Project OS ne se sert pas.
!macro posRemoveInstallerCopy
  SetShellVarContext current
  ${GetParent} "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}" $0
  Delete "$LOCALAPPDATA\${APP_INSTALLER_STORE_FILE}"
  RMDir "$0"
  ${If} $installMode == "all"
    SetShellVarContext all
  ${EndIf}
  ClearErrors
!macroend

; Lit la cible d'un raccourci .lnk via COM (IPersistFile::Load puis
; IShellLinkW::GetPath, SLGP_RAWPATH) — aucun plugin additionnel : le plugin
; System de NSIS suffit (appels vtable `objet->index`).
; Entrée : chemin du .lnk sur la pile ; sortie : cible absolue ou "" si illisible.
Function ${POS_UN}posReadShortcutTarget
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
; Les fonctions sont dans la macro (développée après MUI2, dans le désinstallateur seulement).
; -----------------------------------------------------------------------------
!define POS_SETTINGS_DIR "$APPDATA\${PRODUCT_NAME}"

; La page vient après « quelle installation retirer ? » (IW-14, D-1305) : avant, une case cochée ne disait rien si la personne
; choisissait ensuite l'installation pour tous. electron-builder place cette question après les pages du projet : elle est posée ici, et
; la constante INSTALL_MODE_PER_ALL_USERS, retirée par customUninstallPage avant toute autre lecture, l'empêche de la poser deux fois.
!macro customUnWelcomePage
!insertmacro MUI_UNPAGE_WELCOME
!insertmacro PAGE_INSTALL_MODE
!define INSTALL_MODE_PER_ALL_USERS
Var posEraseSettings
Var posEraseCheckbox

Function un.posSettingsPage
  StrCpy $posEraseSettings "0"
  ${If} ${Silent}
  ${OrIf} ${isUpdated}
  ${OrIf} $installMode == "all"
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "Réglages de ce poste" "Vos Espaces de travail et vos sauvegardes ne sont pas touchés"
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 72u "Project OS garde sur ce poste ses réglages, les accès et mots de passe enregistrés et les clés des Espaces de travail dont vous avez choisi de vous souvenir. Par défaut, la désinstallation les conserve : une réinstallation retrouve tout.$\r$\n$\r$\nVos Espaces de travail et vos sauvegardes ne sont jamais effacés par la désinstallation. Si vous cochez la case, il faudra retaper le mot de passe de chaque Espace de travail ; un Espace de travail créé sans mot de passe ne pourrait plus s'ouvrir."
  Pop $0
  ${NSD_CreateCheckbox} 0 80u 100% 24u "Effacer aussi les réglages et les clés gardées sur ce poste (vos Espaces de travail et vos sauvegardes ne sont pas touchés)"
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

!macro customUninstallPage
  !undef INSTALL_MODE_PER_ALL_USERS
!macroend

; Option d'electron-builder que Project OS refuse (D-1453) : « --delete-app-data » efface sans rien demander les réglages, les accès enregistrés
; et les clés gardées sur ce poste, sans lesquelles un Espace de travail créé sans mot de passe ne s'ouvre plus. Seule la case de l'assistant
; les efface. Le modèle relit la ligne de commande à la fin de sa section : l'option en est retirée dès le départ.
!macro customUnInit
  StrCpy $R0 0
  ${Do}
    StrCpy $R1 $CMDLINE 17 $R0
    ${If} $R1 == ""
      ${ExitDo}
    ${ElseIf} $R1 == "--delete-app-data"
      StrCpy $R1 $CMDLINE $R0
      IntOp $R2 $R0 + 17
      StrCpy $R2 $CMDLINE "" $R2
      StrCpy $CMDLINE "$R1$R2"
    ${Else}
      IntOp $R0 $R0 + 1
    ${EndIf}
  ${Loop}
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
  ; Copie de LibreOffice laissée par une version précédente (fichier ouvert pendant la mise à jour, par exemple).
  !insertmacro posRemoveOldLibreOffice
  ; Démarrage avec la session Windows (EP-14, US-048) : l'application inscrit elle-même la valeur « Project OS » de la clé
  ; Run du compte (`app.setLoginItemSettings`, nom fixé dans src/main/background.ts) ; la désinstallation la retire, avec son
  ; état « approuvé » du gestionnaire des tâches. Une mise à jour ne la touche pas (choix de la personne gardé, entrée
  ; désactivée comprise) : le chemin de l'exécutable ne change pas.
  ${IfNot} ${isUpdated}
    ; Ni l'un ni l'autre n'est retiré s'il ouvre un autre Project OS que celui-ci (installation pour tous restée en place).
    Push $0
    Push $1
    Push $2
    StrLen $1 '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
    ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Project OS"
    StrCpy $2 $0 $1
    ${If} $2 == '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Project OS"
      DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Project OS"
    ${EndIf}
    ; Liens d'une fiche (D-1105) : l'application inscrit « project-os: » pour le compte (src/main/launch-requests.ts). La clé n'est retirée
    ; que si elle ouvre bien l'exécutable désinstallé.
    ReadRegStr $0 HKCU "Software\Classes\project-os\shell\open\command" ""
    StrCpy $2 $0 $1
    ${If} $2 == '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
      DeleteRegKey HKCU "Software\Classes\project-os"
    ${EndIf}
    Pop $2
    Pop $1
    Pop $0
    !insertmacro posRemoveInstallerCopy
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
            MessageBox MB_OK|MB_ICONEXCLAMATION "Certains réglages n'ont pas pu être effacés (un fichier était peut-être encore ouvert).$\r$\n$\r$\nVous pouvez supprimer vous-même ce dossier :$\r$\n${POS_SETTINGS_DIR}" /SD IDOK
          ${Else}
            DetailPrint "Réglages du poste effacés : ${POS_SETTINGS_DIR}"
          ${EndIf}
        ${EndIf}
      ${EndIf}
    !endif
  ${EndIf}
!macroend

; Retrait des fichiers (IW-01, D-1300) : seulement ceux que cette version a posés, puis les dossiers restés vides. Un Espace de travail ou un
; document rangé au même endroit n'est jamais touché. electron-builder, lui, vidait tout le dossier.
!macro customRemoveFiles
  InitPluginsDir
  File "/oname=$PLUGINSDIR\fichiers.txt" "${BUILD_RESOURCES_DIR}\installateur-genere\fichiers.txt"
  StrCpy $posFolder $INSTDIR
  StrCpy $posList "$PLUGINSDIR\fichiers.txt"
  StrCpy $posAside "$PLUGINSDIR\ancien"
  StrCpy $posSecure "0"
  ${If} $installMode == "all" ; mêmes contrôles que l'installateur
    StrCpy $posSecure "1"
  ${EndIf}
  ${If} ${isUpdated} ; lancé par l'installateur d'une version plus ancienne
    Call un.posMoveOut ; tout ou rien : un fichier tenu par un autre logiciel laisse la version en place
    ${If} $posProblem != ""
      Abort "Fichier tenu par un autre logiciel : $posProblem"
    ${EndIf}
  ${EndIf}
  Call un.posDropWork
  Call un.posRemoveListed
  ${If} $posProblem == ""
    ${If} ${FileExists} "$INSTDIR\${POS_OLD}\*.*"
      StrCpy $posProblem "$INSTDIR\${POS_OLD}"
    ${ElseIf} ${FileExists} "$INSTDIR\${POS_NEW}\*.*"
      StrCpy $posProblem "$INSTDIR\${POS_NEW}"
    ${EndIf}
  ${EndIf}
  Call un.posDropFormer
  StrCpy $0 $INSTDIR
  ${If} $posProblem == ""
  ${AndIf} ${FileExists} "$posFolder\${POS_OLD}\*.*" ; l'ancien dossier, après un changement de dossier
    StrCpy $posProblem "$posFolder\${POS_OLD}"
    StrCpy $0 $posFolder
  ${EndIf}
  ${If} $posProblem != "" ; Project OS n'est plus dans la liste de Windows : sans ce message, personne ne saurait qu'il en reste
    MessageBox MB_OK|MB_ICONEXCLAMATION "${PRODUCT_NAME} est retiré, mais un autre logiciel tient encore ce fichier :$\r$\n$posProblem$\r$\n$\r$\nFermez ce logiciel ou redémarrez l'ordinateur, puis effacez vous-même ce qui reste du programme dans ce dossier :$\r$\n$0" /SD IDOK
  ${EndIf}
!macroend
