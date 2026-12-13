# Đẩy ảnh cũ trong rideup-backend\uploads lên Supabase Storage (ảnh giấy tờ -> bucket private, còn lại -> bucket public).
# Đọc supabase.url / service-key / bucket từ rideup-backend\src\main\resources\application-local.yml. Chạy lại nhiều lần được (ghi đè).
# Cách dùng:
#   cd D:\OneDrive\Desktop\RideUp\db
#   powershell -ExecutionPolicy Bypass -File .\upload-images-to-supabase.ps1
# Xong thì chạy db/move-public-images-to-supabase.sql để đổi đường dẫn avatar / ảnh xe trong DB.
$ErrorActionPreference = 'Stop'

$root = Split-Path $PSScriptRoot -Parent
$ymlPath = Join-Path $root 'rideup-backend\src\main\resources\application-local.yml'
$uploadDir = Join-Path $root 'rideup-backend\uploads'

$cfg = @{}
$inBlock = $false
foreach ($line in Get-Content $ymlPath) {
    if ($line -match '^supabase:\s*$') { $inBlock = $true; continue }
    if ($inBlock -and $line -match '^\S') { break }
    if ($inBlock -and $line -match '^\s+([\w-]+):\s*(.+?)\s*$') { $cfg[$Matches[1]] = $Matches[2].Trim('"', "'") }
}
foreach ($k in 'url', 'service-key', 'public-bucket', 'private-bucket') {
    if (-not $cfg[$k]) { throw "Thiếu supabase.$k trong application-local.yml" }
}
$url = $cfg['url'].TrimEnd('/')
$key = $cfg['service-key']
$privatePrefixes = 'cccd-front-', 'cccd-back-', 'gplx-', 'vehicle-reg-', 'report-evidence-'

$files = Get-ChildItem $uploadDir -File
$ok = 0; $failed = @(); $i = 0
foreach ($f in $files) {
    $i++
    Write-Host "[$i/$($files.Count)] $($f.Name)"
    $isPrivate = $privatePrefixes | Where-Object { $f.Name.StartsWith($_) }
    $bucket = if ($isPrivate) { $cfg['private-bucket'] } else { $cfg['public-bucket'] }
    $type = switch ($f.Extension.ToLower()) { '.png' { 'image/png' } '.webp' { 'image/webp' } default { 'image/jpeg' } }
    $code = & curl.exe -s -o NUL -w '%{http_code}' -X POST "$url/storage/v1/object/$bucket/$($f.Name)" `
        -H "apikey: $key" -H "Authorization: Bearer $key" -H "Content-Type: $type" -H 'x-upsert: true' `
        --data-binary "@$($f.FullName)"
    if ($code -eq '200') { $ok++ } else { $failed += "$($f.Name) (HTTP $code)" }
}

Write-Host "Đã upload $ok file."
if ($failed.Count -gt 0) {
    Write-Host "Lỗi $($failed.Count) file:" -ForegroundColor Red
    $failed | ForEach-Object { Write-Host "  $_" }
}
