@echo off
REM Build installer with MSVC - auto-detect compiler

REM First, check if cl.exe is already in PATH
where cl.exe >nul 2>&1
if %errorlevel% equ 0 (
    echo Found cl.exe in PATH
    goto :build
)

REM Scan for Visual Studio installations
set "VCVARS="

REM Check VS 2022 Build Tools
set "VS2022BT=C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat"
if exist "%VS2022BT%" (
    set "VCVARS=%VS2022BT%"
    goto :found
)

REM Check VS 2022 Community/Professional/Enterprise
set "VS2022=C:\Program Files\Microsoft Visual Studio\2022"
for %%v in (Community Professional Enterprise) do (
    if exist "%VS2022%\%%v\VC\Auxiliary\Build\vcvarsall.bat" (
        set "VCVARS=%VS2022%\%%v\VC\Auxiliary\Build\vcvarsall.bat"
        goto :found
    )
)

REM Check VS 2019 Build Tools
set "VS2019BT=C:\Program Files (x86)\Microsoft Visual Studio\2019\BuildTools\VC\Auxiliary\Build\vcvarsall.bat"
if exist "%VS2019BT%" (
    set "VCVARS=%VS2019BT%"
    goto :found
)

REM Check VS 2019 Community/Professional/Enterprise
set "VS2019=C:\Program Files (x86)\Microsoft Visual Studio\2019"
for %%v in (Community Professional Enterprise) do (
    if exist "%VS2019%\%%v\VC\Auxiliary\Build\vcvarsall.bat" (
        set "VCVARS=%VS2019%\%%v\VC\Auxiliary\Build\vcvarsall.bat"
        goto :found
    )
)

REM Check VS 2017 (older installations)
set "VS2017=C:\Program Files (x86)\Microsoft Visual Studio\2017"
for %%v in (BuildTools Community Professional Enterprise) do (
    if exist "%VS2017%\%%v\VC\Auxiliary\Build\vcvarsall.bat" (
        set "VCVARS=%VS2017%\%%v\VC\Auxiliary\Build\vcvarsall.bat"
        goto :found
    )
)

REM Try vswhere (installed with VS 2017+)
set "VSWHERE=C:\Program Files (x86)\Microsoft Visual Studio\Installer\vswhere.exe"
if exist "%VSWHERE%" (
    for /f "tokens=*" %%i in ('"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath') do (
        set "VSINSTALL=%%i"
    )
    if defined VSINSTALL (
        set "VCVARS=%VSINSTALL%\VC\Auxiliary\Build\vcvarsall.bat"
        if exist "%VCVARS%" goto :found
    )
)

echo ERROR: MSVC compiler not found.
echo.
echo Install one of the following:
echo   - Visual Studio 2022/2019 with C++ workload
echo   - Visual Studio Build Tools with C++ workload
echo   https://visualstudio.microsoft.com/visual-cpp-build-tools/
exit /b 1

:found
echo Found: %VCVARS%
call "%VCVARS%" x64 >nul 2>&1

:build
echo Building installer...
cl /std:c++17 /EHsc /utf-8 /MT /O2 /DUNICODE /D_UNICODE ^
   installer.cpp ^
   /link user32.lib shell32.lib advapi32.lib shlwapi.lib comdlg32.lib ^
   /SUBSYSTEM:CONSOLE ^
   /MANIFEST:EMBED ^
   /MANIFESTINPUT:installer.manifest ^
   /OUT:installer.exe

if %errorlevel% equ 0 (
    echo.
    echo Build successful: installer.exe
    del installer.obj >nul 2>&1
) else (
    echo.
    echo Build failed.
)
pause
