# Runs one Blender pipeline stage (or all of them) headless.
#   pipeline/run.ps1 -Stage court|bowl|overhead|bake|export|all
param(
  [Parameter(Mandatory)] [ValidateSet('court', 'bowl', 'overhead', 'bake', 'export', 'all')] [string]$Stage
)
$ErrorActionPreference = 'Continue'  # Blender logs to stderr; rely on exit codes instead
$root = Split-Path -Parent $PSScriptRoot
$blender = if ($env:BLENDER_EXE) { $env:BLENDER_EXE } else { 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' }
$scripts = @{
  court    = 'build_court.py'
  bowl     = 'build_bowl.py'
  overhead = 'build_overhead.py'
  bake     = 'light_bake.py'
  export   = 'export_glb.py'
}
$order = @('court', 'bowl', 'overhead', 'bake', 'export')
$stages = if ($Stage -eq 'all') { $order } else { @($Stage) }

Push-Location $root
try {
  & npx tsx scripts/export-spec.ts | Out-Null
  foreach ($s in $stages) {
    $py = Join-Path $root "pipeline/blender/$($scripts[$s])"
    if (-not (Test-Path $py)) { Write-Host "skip $s (no script yet)"; continue }
    $t0 = Get-Date
    $env:PYTHONPATH = Join-Path $root 'pipeline/blender'
    $log = Join-Path $root "pipeline/out/$s.log"
    New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
    & $blender --background --factory-startup --python-exit-code 1 --python $py -- --root $root *> $log
    if ($LASTEXITCODE -ne 0) { Write-Host "stage $s FAILED (exit $LASTEXITCODE), see $log"; Get-Content $log -Tail 25; exit 1 }
    Write-Host ("stage {0} ok ({1:n0}s)" -f $s, ((Get-Date) - $t0).TotalSeconds)
    if ($s -eq 'export') {
      & npx tsx scripts/optimize-glb.ts
      if ($LASTEXITCODE -ne 0) { Write-Host 'optimize-glb FAILED'; exit 1 }
    }
  }
} finally { Pop-Location }
