@echo off
rem Ein-Befehl-Start: organizer up | status | update | down
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0hetzner.ps1" %*
