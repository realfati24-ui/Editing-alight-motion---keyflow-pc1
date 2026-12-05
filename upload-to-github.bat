@echo off
setlocal
cd /d "%~dp0"
where git >nul 2>nul || (echo Git belum terpasang. Install dari https://git-scm.com/download/win lalu jalankan lagi.& pause & exit /b 1)
echo Buat repository kosong di https://github.com/new terlebih dahulu.
set /p REPO=Paste URL repository GitHub (contoh https://github.com/username/Jayden-Edit-PC.git):
if "%REPO%"=="" (echo URL kosong.& pause & exit /b 1)
if not exist .git git init
git add .
git commit -m "Initial Jayden Edit PC desktop app"
git branch -M main
git remote remove origin 2>nul
git remote add origin "%REPO%"
git push -u origin main
if errorlevel 1 (echo Upload gagal. Periksa URL repository dan login GitHub Anda.) else (echo Upload berhasil. Buka repository GitHub Anda lalu cek tab Actions untuk build Windows.)
pause
