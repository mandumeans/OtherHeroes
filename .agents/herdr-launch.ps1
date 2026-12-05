param(
    [string]$ProjectDir = (Split-Path -Parent $PSScriptRoot),
    [string]$WorkspaceLabel = "OtherHeroes",
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"

$herdr = Join-Path $env:LOCALAPPDATA "Programs\Herdr\bin\herdr.exe"
if (-not (Test-Path $herdr)) {
    $cmd = Get-Command herdr -ErrorAction SilentlyContinue
    if ($cmd) {
        $herdr = $cmd.Source
    } else {
        Write-Error "Herdr binary not found. Install it with: powershell -ExecutionPolicy Bypass -c `"irm https://herdr.dev/install.ps1 | iex`""
        exit 1
    }
}

$prevEap = $ErrorActionPreference
$ErrorActionPreference = "Continue"
$raw = & $herdr workspace list 2>$null
$exitCode = $LASTEXITCODE
$ErrorActionPreference = $prevEap
if ($exitCode -ne 0 -or -not $raw) {
    if ($DryRun) { Write-Output "DRYRUN: Herdr server not running; startup will create workspace at $ProjectDir" }
    exit 0
}

$parsed = $raw | ConvertFrom-Json
$workspaces = @($parsed.result.workspaces)
$match = $workspaces | Where-Object { $_.label -eq $WorkspaceLabel } | Select-Object -First 1

if ($match) {
    if ($DryRun) {
        Write-Output "DRYRUN: Would focus existing workspace $($match.workspace_id) ($WorkspaceLabel)"
        exit 0
    }
    & $herdr workspace focus $match.workspace_id | Out-Null
    exit 0
}

if ($DryRun) {
    Write-Output "DRYRUN: Would create workspace '$WorkspaceLabel' at '$ProjectDir' and launch .\run-harness.cmd in root pane"
    exit 0
}

$prevEap = $ErrorActionPreference
$ErrorActionPreference = "Continue"
$createdRaw = & $herdr workspace create --cwd $ProjectDir --label $WorkspaceLabel --focus 2>$null
$createExit = $LASTEXITCODE
$ErrorActionPreference = $prevEap
if ($createExit -eq 0 -and $createdRaw) {
    $created = $createdRaw | ConvertFrom-Json
    $rp = $created.result.root_pane
    $paneId = if ($rp -is [string]) { $rp } elseif ($rp.pane_id) { $rp.pane_id } else { $null }
    if ($paneId) {
        Start-Sleep -Milliseconds 800
        & $herdr pane run $paneId ".\run-harness.cmd" | Out-Null
    }
}
