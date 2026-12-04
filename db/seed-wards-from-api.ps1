# Seed phường/xã khi Overpass không dùng được: lấy từ provinces.open-api.vn (34 tỉnh, không có toạ độ)
# và ghép với bảng province đã seed (so khớp theo tên). Không xoá dữ liệu, chạy lại nhiều lần được.
# Cách dùng (backend đang chạy, bảng province đã có 34 tỉnh):
#   cd D:\OneDrive\Desktop\RideUp\db
#   powershell -ExecutionPolicy Bypass -File .\seed-wards-from-api.ps1
# Tham số: -DbUser root -DbPassword root -Database rideup -ApiBase http://localhost:8080/api
param(
    [string]$ApiBase = 'http://localhost:8080/api',
    [string]$DbUser = 'root',
    [string]$DbPassword = 'root',
    [string]$Database = 'rideup'
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Get-Json([string]$url) {
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing
    $txt = [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
    return $txt | ConvertFrom-Json
}

function Norm([string]$s) {
    $s = $s.ToLower().Replace([string][char]0x0111, 'd')
    $d = $s.Normalize([Text.NormalizationForm]::FormD)
    $sb = New-Object Text.StringBuilder
    foreach ($c in $d.ToCharArray()) {
        if ([Globalization.CharUnicodeInfo]::GetUnicodeCategory($c) -ne [Globalization.UnicodeCategory]::NonSpacingMark) { [void]$sb.Append($c) }
    }
    $t = $sb.ToString() -replace '[^a-z0-9 ]', ' '
    $t = ($t -replace '\s+', ' ').Trim()
    $t = $t -replace '^(thanh pho|tinh) ', ''
    return $t
}

function Esc([string]$s) { return $s.Replace('\', '\\').Replace("'", "''") }

Write-Host 'Lay danh sach tinh tu backend...'
$dbProvinces = (Get-Json "$ApiBase/locations/provinces").data
$map = @{}
foreach ($p in $dbProvinces) { $map[(Norm $p.name)] = $p.id }
Write-Host "Backend co $($dbProvinces.Count) tinh."

Write-Host 'Lay danh sach tinh tu provinces.open-api.vn...'
$apiProvinces = Get-Json 'https://provinces.open-api.vn/api/v2/p/'

$sql = New-Object Text.StringBuilder
[void]$sql.AppendLine("SET NAMES utf8mb4;")
[void]$sql.AppendLine("USE $Database;")
[void]$sql.AppendLine("DELETE FROM ward WHERE name LIKE '%?%';")
$unmatched = @()
$total = 0
foreach ($ap in $apiProvinces) {
    $key = Norm $ap.name
    if (-not $map.ContainsKey($key)) { $unmatched += $ap.name; continue }
    $provId = $map[$key]
    $detail = Get-Json "https://provinces.open-api.vn/api/v2/p/$($ap.code)?depth=2"
    $n = 0
    foreach ($w in $detail.wards) {
        $name = Esc $w.name
        [void]$sql.AppendLine("INSERT INTO ward (id, province_id, name, lat, lng, osmid) SELECT UUID(), '$provId', '$name', NULL, NULL, NULL FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM ward WHERE province_id = '$provId' AND name = '$name');")
        $n++
    }
    $total += $n
    Write-Host ("  {0}: {1} phuong/xa" -f $ap.name, $n)
}
if ($unmatched.Count -gt 0) { Write-Warning ("Khong ghep duoc tinh: " + ($unmatched -join ', ')) }

$out = Join-Path $PSScriptRoot 'seed-wards-generated.sql'
[IO.File]::WriteAllText($out, $sql.ToString(), (New-Object Text.UTF8Encoding($false)))
Write-Host "Da tao $out ($total phuong/xa)."

$mysql = Get-Command mysql -ErrorAction SilentlyContinue
if ($mysql) {
    Write-Host 'Dang nap vao MySQL...'
    $srcPath = $out.Replace('\', '/')
    & mysql -u $DbUser "-p$DbPassword" --default-character-set=utf8mb4 -e "source $srcPath"
    Write-Host 'Xong. Kiem tra: GET /api/admin/locations/stats'
} else {
    Write-Host 'Khong thay lenh mysql trong PATH: mo file seed-wards-generated.sql bang MySQL Workbench va chay (Ctrl+Shift+Enter).'
}
