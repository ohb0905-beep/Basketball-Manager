# Quick feasibility test: can COLMAP recover camera poses from a video?
# Usage: test_recon.ps1 -Video <path> -Work <ascii work dir>
param(
  [Parameter(Mandatory)] [string]$Video,
  [Parameter(Mandatory)] [string]$Work,
  [int]$TargetFrames = 400,
  [int]$MaxMapperSeconds = 1200,
  [double]$Start = 0,          # seconds into the video
  [double]$Duration = 0,       # 0 = to the end
  [int]$Width = 1280,
  [double]$Fps = 0             # 0 = derive from TargetFrames
)
# 'Continue': COLMAP logs to stderr, which PowerShell 5.1 would treat as a fatal error under 'Stop'
$ErrorActionPreference = 'Continue'
$colmap = Join-Path $PSScriptRoot '..\..\tools\colmap\bin\colmap.exe'
$img = Join-Path $Work 'images'
New-Item -ItemType Directory -Force $img, (Join-Path $Work 'sparse') | Out-Null

$dur = [double](ffprobe -v error -show_entries format=duration -of csv=p=0 $Video)
if ($Duration -le 0) { $Duration = $dur - $Start }
$fps = if ($Fps -gt 0) { $Fps } else { [math]::Min(3, [math]::Max(0.5, $TargetFrames / $Duration)) }
ffmpeg -v error -y -ss $Start -t $Duration -i $Video -vf "fps=$fps,scale=${Width}:-2" -q:v 2 (Join-Path $img 'f_%05d.jpg')
$n = (Get-ChildItem $img -Filter *.jpg).Count

$db = Join-Path $Work 'db.db'
& $colmap feature_extractor --log_level 2 --database_path $db --image_path $img `
  --ImageReader.single_camera 1 --ImageReader.camera_model OPENCV 2>$null
& $colmap sequential_matcher --log_level 2 --database_path $db `
  --SequentialMatching.overlap 15 2>$null
& $colmap mapper --log_level 2 --database_path $db --image_path $img `
  --output_path (Join-Path $Work 'sparse') --Mapper.max_runtime_seconds $MaxMapperSeconds 2>$null

# Summarize each sub-model: registered images and 3D points
$models = Get-ChildItem (Join-Path $Work 'sparse') -Directory
$summary = foreach ($m in $models) {
  $txt = Join-Path $Work "txt_$($m.Name)"
  New-Item -ItemType Directory -Force $txt | Out-Null
  & $colmap model_converter --log_level 2 --input_path $m.FullName --output_path $txt --output_type TXT 2>$null
  $imgLine = Select-String -Path (Join-Path $txt 'images.txt') -Pattern 'Number of images: (\d+)' | Select-Object -First 1
  $ptLine  = Select-String -Path (Join-Path $txt 'points3D.txt') -Pattern 'Number of points: (\d+)' | Select-Object -First 1
  [pscustomobject]@{ model = $m.Name; images = [int]$imgLine.Matches[0].Groups[1].Value; points = [int]$ptLine.Matches[0].Groups[1].Value }
}
$best = $summary | Sort-Object images -Descending | Select-Object -First 1
[pscustomobject]@{
  video = Split-Path $Video -Leaf; frames = $n; fps = [math]::Round($fps, 2)
  models = @($summary).Count; best_images = $best.images; best_points = $best.points
  registered_pct = if ($n) { [math]::Round(100 * $best.images / $n) } else { 0 }
} | ConvertTo-Json -Compress
