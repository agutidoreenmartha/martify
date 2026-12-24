# build-martify.ps1
#
# Builds the Martify desktop app.
# Put this file, and the "martify-files" folder, in the folder that holds BOTH
# spotify-frontend and spotify-backend. Then right-click this file and choose "Run with PowerShell",
# or run:  .\build-martify.ps1
#
# The first run takes a few minutes and needs internet (it downloads Maven).

$ErrorActionPreference = "Stop"

$root     = $PSScriptRoot
$frontend = Join-Path $root "spotify-frontend"
$backend  = Join-Path $root "spotify-backend"
$files    = Join-Path $root "martify-files"
$output   = Join-Path $root "Martify"

function Check($what) {
    if ($LASTEXITCODE -ne 0) { throw "$what failed. Read the messages above for the reason." }
}

if (-not (Test-Path $frontend)) { throw "Cannot find the folder $frontend" }
if (-not (Test-Path $backend))  { throw "Cannot find the folder $backend" }
if (-not (Test-Path $files))    { throw "Cannot find the folder $files" }
if (-not (Test-Path (Join-Path $backend "mvnw.cmd"))) {
    throw "mvnw.cmd is missing in spotify-backend. Copy mvnw, mvnw.cmd and the .mvn folder from a start.spring.io project into it."
}

Write-Host ""
Write-Host "1/5  Building the website..." -ForegroundColor Green
Push-Location $frontend
npm install
Check "npm install"
npm run build
Check "npm run build"
Pop-Location

Write-Host ""
Write-Host "2/5  Copying the website into the backend..." -ForegroundColor Green
$static = Join-Path $backend "src\main\resources\static"
if (Test-Path $static) { Remove-Item $static -Recurse -Force }
New-Item -ItemType Directory -Path $static | Out-Null
Copy-Item (Join-Path $frontend "dist\*") $static -Recurse

Write-Host ""
Write-Host "3/5  Packaging the app (the first time this downloads Maven and can take a few minutes)..." -ForegroundColor Green
Push-Location $backend
.\mvnw.cmd -Pdesktop -DskipTests clean package
Check "Packaging"
Pop-Location

Write-Host ""
Write-Host "4/5  Preparing the Martify folder..." -ForegroundColor Green
New-Item -ItemType Directory -Force -Path $output | Out-Null
$jar = Get-ChildItem (Join-Path $backend "target") -Filter "*.jar" |
       Where-Object { $_.Name -notlike "*original*" } |
       Select-Object -First 1
if (-not $jar) { throw "No .jar file was made in spotify-backend\target" }
Copy-Item $jar.FullName (Join-Path $output "martify.jar") -Force
Copy-Item (Join-Path $files "*") $output -Recurse -Force

Write-Host ""
Write-Host "5/5  Making a zip file to share (without any of your own data)..." -ForegroundColor Green
$zip = Join-Path $root "Martify-for-sharing.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }
Get-ChildItem $output -Exclude "data" | Compress-Archive -DestinationPath $zip

Write-Host ""
Write-Host "Done!" -ForegroundColor Green
Write-Host "  To use it:    open the Martify folder and double-click 'Start Martify.bat'"
Write-Host "  To share it:  send Martify-for-sharing.zip (it contains no songs and none of your data)"
