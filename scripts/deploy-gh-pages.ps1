# One-click GitHub Pages Redeploy Script for Mơ Màng Show 3D Demo
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = "Stop"

$proj = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $proj

Write-Host "[1/3] Building fresh production bundle..."
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Build failed" }

Write-Host "[2/3] Preparing gh-pages staging directory..."
$stage = Join-Path $env:TEMP ("momang-gh-pages-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Path $stage -Force | Out-Null
Copy-Item -Path (Join-Path $proj "dist\*") -Destination $stage -Recurse -Force
New-Item -ItemType File -Path (Join-Path $stage ".nojekyll") -Force | Out-Null

$remoteUrl = (git remote get-url origin).Trim()

Write-Host "[3/3] Pushing dist/ to gh-pages branch..."
Push-Location $stage
try {
    git init -b gh-pages | Out-Null
    git add -A
    git commit -m "Deploy Mơ Màng Show 3D Demo" | Out-Null
    git remote add origin $remoteUrl
    git -c credential.helper= -c "credential.helper=!gh auth git-credential" push --force origin gh-pages
} finally {
    Pop-Location
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $stage
}

Write-Host "DONE! Live link: https://thankdt.github.io/mo-mang-show-3d/"
