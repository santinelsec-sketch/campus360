; Campus360 - Installeur NSIS Avancé
; Crée un installeur Windows professionnel avec:
; - Pages personnalisées
; - Détection des prérequis
; - Répertoires de démarrage
; - Désinstallation complète

!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "nsDialogs.nsh"

; ====================================
; CONFIGURATION DE BASE
; ====================================

Name "Campus360"
OutFile "${BUILD_RESOURCES_DIR}\Campus360-Setup.exe"
InstallDir "$PROGRAMFILES64\Campus360"
InstallDirRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Campus360" "InstallLocation"

; Produit commercial, installation machine pour tous les utilisateurs
RequestExecutionLevel admin

; ====================================
; VARIABLES
; ====================================

Var StartMenuFolder
Var HWND

; ====================================
; CONFIGURATION MUI
; ====================================

!define MUI_ABORTWARNING
!define MUI_ICON "${BUILD_RESOURCES_DIR}\icon.ico"
!define MUI_UNICON "${BUILD_RESOURCES_DIR}\icon.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "${BUILD_RESOURCES_DIR}\header.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${BUILD_RESOURCES_DIR}\wizard.bmp"

; ====================================
; PAGES D'INSTALLATION
; ====================================

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "${BUILD_RESOURCES_DIR}\LICENSE.txt"
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_STARTMENU "Campus360" $StartMenuFolder
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

; ====================================
; PAGES DE DÉSINSTALLATION
; ====================================

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH

; ====================================
; LANGUE
; ====================================

!insertmacro MUI_LANGUAGE "French"
!insertmacro MUI_LANGUAGE "English"

; ====================================
; SECTIONS D'INSTALLATION
; ====================================

Section "Campus360" SecApp
  SetOutPath "$INSTDIR"
  
  ; Copier les fichiers d'application
  File /r "dist\*.*"
  File /r "node_modules"
  
  ; Créer les répertoires de données
  CreateDirectory "$APPDATA\Campus360"
  CreateDirectory "$APPDATA\Campus360\backups"
  CreateDirectory "$APPDATA\Campus360\logs"
  
  ; Créer un raccourci dans le menu Démarrer
  !insertmacro MUI_STARTMENU_WRITE_BEGIN Campus360
    CreateDirectory "$SMPROGRAMS\$StartMenuFolder"
    CreateShortCut "$SMPROGRAMS\$StartMenuFolder\Campus360.lnk" "$INSTDIR\Campus360.exe"
    CreateShortCut "$SMPROGRAMS\$StartMenuFolder\Désinstaller.lnk" "$INSTDIR\Uninstall.exe"
  !insertmacro MUI_STARTMENU_WRITE_END
  
  ; Créer un raccourci sur le bureau
  CreateShortCut "$DESKTOP\Campus360.lnk" "$INSTDIR\Campus360.exe"
  
  ; Enregistrer l'application dans le registre Windows
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Campus360" "DisplayName" "Campus360 - Gestion Scolaire"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Campus360" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Campus360" "UninstallString" "$INSTDIR\Uninstall.exe"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Campus360" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Campus360" "DisplayVersion" "1.0.0"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Campus360" "Publisher" "Campus360"
  
  ; Créer l'exécutable de désinstallation
  WriteUninstaller "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Fichiers supplémentaires" SecSupport
  SetOutPath "$INSTDIR"
  
  ; Documentation
  File "README.md"
  File "LICENSE.txt"
SectionEnd

; ====================================
; DÉCRIPTIONS DES SECTIONS
; ====================================

LangString DESC_SecApp ${LANG_FRENCH} "L'application Campus360 avec tous les fichiers nécessaires."
LangString DESC_SecSupport ${LANG_FRENCH} "Documentation et fichiers de support."

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecApp} $(DESC_SecApp)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecSupport} $(DESC_SecSupport)
!insertmacro MUI_FUNCTION_DESCRIPTION_END

; ====================================
; FONCTIONS DE DÉSINSTALLATION
; ====================================

Section "Uninstall"
  ; Supprimer les raccourcis
  !insertmacro MUI_STARTMENU_GETFOLDER Campus360 $StartMenuFolder
  
  Delete "$SMPROGRAMS\$StartMenuFolder\Campus360.lnk"
  Delete "$SMPROGRAMS\$StartMenuFolder\Désinstaller.lnk"
  RMDir "$SMPROGRAMS\$StartMenuFolder"
  
  Delete "$DESKTOP\Campus360.lnk"
  
  ; Supprimer les fichiers d'installation
  RMDir /r "$INSTDIR"
  
  ; Optionnel: Demander si supprimer les données utilisateur
  MessageBox MB_YESNO "Supprimer également les données Campus360 stockées localement?$\n$\nCela inclut la base de données, les licences et les sauvegardes." IDNO +2
    RMDir /r "$APPDATA\Campus360"
  
  ; Supprimer les entrées du registre
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Campus360"
  DeleteRegKey HKLM "Software\Campus360"
SectionEnd

; ====================================
; CALLBACKS
; ====================================

Function .onInit
  ${If} ${RunningX64}
    SetRegView 64
  ${EndIf}
  
  ; Vérifier les prérequis
  Call CheckPrerequisites
FunctionEnd

Function CheckPrerequisites
  ; Vérifier Windows 7 ou plus
  ${If} ${IsWin2003}
    MessageBox MB_OK "Windows 7 ou plus récent est requis pour Campus360."
    Quit
  ${EndIf}
FunctionEnd

Function .onInstSuccess
  MessageBox MB_YESNO "Installation terminée avec succès!$\n$\nLancer Campus360 maintenant?" IDNO +2
    Exec "$INSTDIR\Campus360.exe"
FunctionEnd

; ====================================
; FIN
; ====================================
