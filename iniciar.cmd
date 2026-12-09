@echo off
rem Abre o Caixa Central no Windows (dois cliques). Precisa do Docker Desktop aberto.
rem Usa o Git Bash de proposito: o "bash" do PATH no Windows costuma ser o do WSL.
cd /d "%~dp0"
set "GITBASH=%ProgramFiles%\Git\bin\bash.exe"
if not exist "%GITBASH%" set "GITBASH=%LocalAppData%\Programs\Git\bin\bash.exe"
if not exist "%GITBASH%" (
  echo Git for Windows nao encontrado. Instale em https://git-scm.com/download/win
  pause
  exit /b 1
)
"%GITBASH%" scripts/start.sh
pause
