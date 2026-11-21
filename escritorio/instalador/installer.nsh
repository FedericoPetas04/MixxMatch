; =========================================================================
; MIXXMATCH ESCRITORIO - AGREGADOS AL INSTALADOR (NSIS)
; electron-builder incluye este archivo en el instalador (por usuario, todo en HKCU). Suma:
;  - El protocolo mixxmatch:// (electron-builder solo lo registra en macOS y Linux).
;  - MixxMatch en "Abrir con" de los .txt (los textos de EQ de Equalizer APO, AutoEQ y squig.link),
;    sin quedar como programa predeterminado: solo se agrega a la lista OpenWithProgids.
; La extensión .mixxeq la asocia electron-builder (package.json: fileAssociations).
; Al desinstalar se borra lo mismo, más la extensión .mixxeq si sigue apuntando a MixxMatch (la
; plantilla de electron-builder la deja) y las descargas de las actualizaciones. El protocolo se
; borra solo si apunta a esta instalación. Los datos del usuario (%APPDATA%\MixxMatch) quedan.
; =========================================================================

!macro customInstall
  WriteRegStr SHELL_CONTEXT "Software\Classes\mixxmatch" "" "URL:MixxMatch"
  WriteRegStr SHELL_CONTEXT "Software\Classes\mixxmatch" "URL Protocol" ""
  WriteRegStr SHELL_CONTEXT "Software\Classes\mixxmatch\DefaultIcon" "" "$appExe,0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\mixxmatch\shell\open\command" "" '"$appExe" "%1"'

  WriteRegStr SHELL_CONTEXT "Software\Classes\MixxMatch.TextoEq" "" "Texto de EQ"
  WriteRegStr SHELL_CONTEXT "Software\Classes\MixxMatch.TextoEq\DefaultIcon" "" "$appExe,0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\MixxMatch.TextoEq\shell\open\command" "" '"$appExe" "%1"'
  WriteRegStr SHELL_CONTEXT "Software\Classes\.txt\OpenWithProgids" "MixxMatch.TextoEq" ""
  ; Avisa al Explorador que cambiaron las asociaciones
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customUnInstall
  ReadRegStr $0 SHELL_CONTEXT "Software\Classes\mixxmatch\shell\open\command" ""
  ${if} $0 == '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
    DeleteRegKey SHELL_CONTEXT "Software\Classes\mixxmatch"
  ${endIf}

  DeleteRegValue SHELL_CONTEXT "Software\Classes\.txt\OpenWithProgids" "MixxMatch.TextoEq"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\MixxMatch.TextoEq"

  ReadRegStr $0 SHELL_CONTEXT "Software\Classes\.mixxeq" ""
  ${if} $0 == "MixxMatch.Perfil"
    DeleteRegKey SHELL_CONTEXT "Software\Classes\.mixxeq"
  ${endIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'

  ; Las descargas de electron-updater (una copia del instalador y la versión pendiente). Durante una
  ; actualización no: el instalador nuevo corre desde ahí
  ${ifNot} ${isUpdated}
    RMDir /r "$LOCALAPPDATA\${APP_PACKAGE_NAME}-updater"
  ${endIf}
!macroend
