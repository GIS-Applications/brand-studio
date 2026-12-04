# ============================================================================
# Script PowerShell de deploiement GitHub - GIS Brand & Print Studio
# Usage : Executer depuis A:\GIS-Brand-Studio
# ============================================================================

param(
    [string]$RepoUrl = "https://github.com/Mayelixs-tech/gis-brand-studio.git",
    [string]$CommitMessage = "Release GIS Brand & Print Studio V2 (Frontend + RLS + Edge Functions)"
)

Write-Host "Initialisation du depot Git local..." -ForegroundColor Cyan

if (-not (Test-Path ".git")) {
    git init
    git branch -M main
}

git add .
git commit -m $CommitMessage

$existingRemote = git remote get-url origin 2>$null
if (-not $existingRemote) {
    git remote add origin $RepoUrl
} else {
    git remote set-url origin $RepoUrl
}

Write-Host "Envoi vers GitHub ($RepoUrl)..." -ForegroundColor Cyan
git push -u origin main

Write-Host "Depot pousse avec succes. Etape suivante : connecter a Cloudflare Pages." -ForegroundColor Green
