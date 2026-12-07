@echo off
rem Double-click to open Bodian Building in your browser. Close this window to close it.
rem If BODIAN_HUB_URL and BODIAN_HUB_TOKEN are set for this user, it also reports this PC's floors to that hub.
rem Add --hub none to keep everything on this PC.
node "%~dp0server.js" --open %*
if errorlevel 1 pause
