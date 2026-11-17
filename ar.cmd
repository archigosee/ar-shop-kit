@echo off
rem Shortcut for Windows: ".\ar build" is the same as "node tools\cli.mjs build".
node "%~dp0tools\cli.mjs" %*
