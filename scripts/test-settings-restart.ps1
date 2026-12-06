# Run from the repository root against the local Compose stack.
param(
    [uri]$BaseUrl = 'http://127.0.0.1:8080',
    [string[]]$ComposeArgs = @()
)

$ErrorActionPreference = 'Stop'
$webPort = docker compose @ComposeArgs port web 80
if ($LASTEXITCODE -ne 0 -or $BaseUrl.Scheme -ne 'http' -or $BaseUrl.Host -ne '127.0.0.1' -or
    $webPort -ne $BaseUrl.Authority) {
    throw 'The selected Compose project does not own the loopback URL.'
}
$endpoint = [uri]::new($BaseUrl, '/api/v1/settings')

function Get-SettingsWhenReady {
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        try {
            return Invoke-RestMethod -Uri $endpoint -TimeoutSec 3
        } catch {
            Start-Sleep -Seconds 1
        }
    }
    throw 'The local Settings API did not become ready.'
}

function Set-Settings($preferences) {
    Invoke-RestMethod -Method Patch -Uri $endpoint -ContentType 'application/json' `
        -Body ($preferences | ConvertTo-Json -Compress) -TimeoutSec 5
}

$original = Get-SettingsWhenReady
$restore = @{ default_locale = $original.default_locale; gemini_enabled = $original.gemini_enabled }
$changed = @{
    default_locale = if ($restore.default_locale -eq 'vi') { 'en' } else { 'vi' }
    gemini_enabled = -not $restore.gemini_enabled
}

try {
    $written = Set-Settings $changed
    docker compose @ComposeArgs restart api
    if ($LASTEXITCODE -ne 0) { throw 'Docker Compose could not restart the API.' }
    $readBack = Get-SettingsWhenReady
    foreach ($field in @('default_locale', 'gemini_enabled', 'gemini_status')) {
        if ($readBack.$field -ne $written.$field) { throw "Settings changed after the API restart: $field" }
    }
    if (@($readBack.PSObject.Properties.Name).Count -ne 3) { throw 'Unexpected Settings response fields.' }
    Write-Output 'Settings persisted through the API restart.'
} finally {
    $null = Get-SettingsWhenReady
    $restored = Set-Settings $restore
    if ($restored.default_locale -ne $restore.default_locale -or $restored.gemini_enabled -ne $restore.gemini_enabled) {
        throw 'The original Settings values were not restored.'
    }
}
