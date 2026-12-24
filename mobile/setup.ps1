# Run from the extracted commission-portal directory. Creates an Expo project once.
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
if (Test-Path "$Root\mobile-app") {
    Write-Error "mobile-app already exists. Move it or copy App.js manually to avoid overwriting your work."
}
npx create-expo-app@latest mobile-app --template blank
if ($LASTEXITCODE -ne 0) { throw "Expo initialization failed." }
Copy-Item "$Root\mobile\App.js" "$Root\mobile-app\App.js"
Copy-Item "$Root\mobile\.env.example" "$Root\mobile-app\.env.example"
Write-Host "Created mobile-app. Configure .env with your backend IP, then run cd mobile-app; npx expo start."
