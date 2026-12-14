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
  ${IfNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Project OS"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Project OS"
  ${EndIf}
!macroend
