param([Parameter(Mandatory=$true)][string]$WorkbookPath)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $WorkbookPath))
function Read-XmlPart([string]$name) {
    $reader = [System.IO.StreamReader]::new($archive.GetEntry($name).Open())
    try { return [xml]$reader.ReadToEnd() } finally { $reader.Dispose() }
}
try {
    $shared = Read-XmlPart 'xl/sharedStrings.xml'
    $strings = @($shared.sst.si | ForEach-Object { ($_.SelectNodes('.//*[local-name()="t"]') | ForEach-Object { $_.InnerText }) -join '' })
    $sheet = Read-XmlPart 'xl/worksheets/sheet1.xml'
    $rels = Read-XmlPart 'xl/worksheets/_rels/sheet1.xml.rels'
    $targets = @{}
    foreach ($rel in $rels.Relationships.Relationship) { $targets[$rel.Id] = $rel.Target }
    $links = @{}
    foreach ($link in $sheet.worksheet.hyperlinks.hyperlink) {
        $links[$link.ref] = $targets[$link.GetAttribute('id', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships')]
    }
    # Decode OOXML cell types explicitly. Hyperlink display text and target remain distinct.
    $rows = @($sheet.worksheet.sheetData.row | ForEach-Object {
        $cells = @{}
        foreach ($cell in $_.c) {
            $value = switch ($cell.t) {
                's' { $strings[[int]$cell.v] }
                'inlineStr' { $cell.is.InnerText }
                'b' { $cell.v -eq '1' }
                'e' { throw "Workbook error in $($cell.r)" }
                default { if ($null -eq $cell.v) { $null } else { [double]$cell.v } }
            }
            $cells[$cell.r -replace '\d+', ''] = $value
        }
        [pscustomobject]@{ Row=[int]$_.r; Name=$cells['A']; MapName=$cells['B']; Tags=$cells['C']; Address=$cells['D']; MapsUrl=$links['B' + $_.r] }
    })
    if ($rows[0].Name -ne '店名' -or $rows[0].Tags -ne '風格' -or $rows[0].Address -ne '地址') { throw 'Unexpected workbook columns.' }
    $ids = @('weiyang','annyoung','apricot','more','costumice','secondhalf','chamber','androom','island','zao','shelter','abouth')
    if ($rows.Count -ne 13) { throw 'Expected the supplied twelve-store catalog; review IDs before importing a different list.' }
    $colors = @('linear-gradient(135deg, #4b6652, #899473)','linear-gradient(135deg, #684732, #ad855d)','linear-gradient(135deg, #8f7b6b, #b7a68e)','linear-gradient(135deg, #654e49, #a5735e)')
    $catalog = @(for ($i=0; $i -lt $ids.Count; $i++) {
        $row = $rows[$i+1]
        $url = [uri]$row.MapsUrl
        if ($url.Scheme -ne 'https' -or $url.Host -ne 'maps.app.goo.gl') { throw "Unexpected Maps URL in row $($row.Row)" }
        [ordered]@{
            id=$ids[$i]; name=$row.Name.Trim(); word=$row.MapName.Trim(); tags=@($row.Tags.Trim() -split '、' | ForEach-Object { $_.Trim() }); mapsUrl=$row.MapsUrl
            capacity=24; available=@(0,2,4,0,5,7,0,9,11,0,13,16)[$i]; ahead=$(switch ($ids[$i]) { 'weiyang' { 2 }; 'more' { 3 }; 'chamber' { 4 }; default { 0 } })
            address=$row.Address.Trim(); area=$row.Address.Trim(); hours='清單未提供，請查看 Google Maps'
            description='店家名稱與標籤依組員整理的清單呈現；營業與服務資訊請以店家公告為準。'; color=$colors[$i % $colors.Count]
            sourceRow=$row.Row
        }
    })
    $project = Split-Path -Parent $PSScriptRoot
    $json = ConvertTo-Json -InputObject $catalog -Depth 5
    [System.IO.File]::WriteAllText((Join-Path $project 'web/cafe-catalog.js'), "// Imported from Cafe Hunter 店家清單.xlsx, 工作表1!A2:D13; seats are classroom assumptions.`nwindow.CafeHunterCatalog = $json;`n", [System.Text.UTF8Encoding]::new($false))
    Write-Output "Imported $($catalog.Count) cafes and their exact hyperlink targets."
} finally { $archive.Dispose() }
