!include "StrFunc.nsh"
!include "FileFunc.nsh"
!ifdef BUILD_UNINSTALLER
  ${UnStrRep}
  !define FidarynStrRep '${UnStrRep}'
!else
  ${StrRep}
  !define FidarynStrRep '${StrRep}'
!endif

!macro customAppRunningMessages
  Push $0
  Push $1
  ${If} $IsPowerShellAvailable == 0
    System::Call 'kernel32::SetEnvironmentVariable(t "FIDARYN_INSTALL_DIR", t "$INSTDIR")'
    nsExec::ExecToStack `"$PowerShellPath" -NoProfile -NonInteractive -C "Get-CimInstance -ClassName Win32_Process | Where-Object { $$_.ExecutablePath -and [IO.Path]::GetDirectoryName($$_.ExecutablePath) -eq $$env:FIDARYN_INSTALL_DIR } | ForEach-Object { [IO.Path]::GetFileNameWithoutExtension($$_.ExecutablePath) } | Where-Object { $$_ -in 'FIDARYN Code (Alpha)', 'FIDARYN Code (Beta)', 'FIDARYN Code (Nightly)', 'FIDARYN Code', 'T3 Code (Alpha)', 'T3 Code (Beta)', 'T3 Code (Nightly)', 'T3 Code' } | Select-Object -First 1 | ForEach-Object { [Console]::Write($$_) }"`
    Pop $0
    Pop $1
    System::Call 'kernel32::SetEnvironmentVariable(t "FIDARYN_INSTALL_DIR", p 0)'
    ${If} $0 == 0
      ${If} $1 == "FIDARYN Code (Alpha)"
      ${OrIf} $1 == "FIDARYN Code (Beta)"
      ${OrIf} $1 == "FIDARYN Code (Nightly)"
      ${OrIf} $1 == "FIDARYN Code"
      ${OrIf} $1 == "T3 Code (Alpha)"
      ${OrIf} $1 == "T3 Code (Beta)"
      ${OrIf} $1 == "T3 Code (Nightly)"
      ${OrIf} $1 == "T3 Code"
        ${FidarynStrRep} $appRunningMessage $appRunningMessage "${PRODUCT_NAME}" $1
        ${FidarynStrRep} $appClosingMessage $appClosingMessage "${PRODUCT_NAME}" $1
        ${FidarynStrRep} $appCannotBeClosedMessage $appCannotBeClosedMessage "${PRODUCT_NAME}" $1
      ${EndIf}
    ${EndIf}
  ${EndIf}
  Pop $1
  Pop $0
!macroend

!macro customInstall
  ${IfNot} ${Silent}
  ${AndIfNot} ${isUpdated}
    ${GetTime} "" "LS" $0 $1 $2 $3 $4 $5 $6
    StrCpy $2 "en"
    ${If} $LANGUAGE == 1031
      StrCpy $2 "de"
    ${EndIf}
    ClearErrors
    FileOpen $7 "$INSTDIR\resources\legal\terms-acceptance.txt" w
    ${IfNot} ${Errors}
      FileWrite $7 "version=1$\r$\neffective_date=2026-12-03$\r$\nlanguage=$2$\r$\naccepted_at=$3-$1-$0T$4:$5:$6Z$\r$\n"
      FileClose $7
    ${EndIf}
  ${EndIf}
  !ifndef DO_NOT_CREATE_START_MENU_SHORTCUT
    ${IfNot} ${FileExists} "$newStartMenuLink"
      !insertmacro createMenuDirectory
      CreateShortCut "$newStartMenuLink" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
      ClearErrors
      WinShell::SetLnkAUMI "$newStartMenuLink" "${APP_ID}"
    ${EndIf}
  !endif
!macroend
