[CmdletBinding()]
param([switch]$CheckPackage,[switch]$CheckUi)
$ErrorActionPreference = 'Stop'

function Get-TggLocalItem([string]$Path, [bool]$Directory) {
    if ($Path -notmatch '^[A-Za-z]:\\[^\\]' -or $Path.Substring(2).Contains(':') -or $Path -match '[\x00-\x1f]') {
        throw 'Choose a normal local drive path, not a network or device path.'
    }
    $full = [IO.Path]::GetFullPath($Path)
    $drive = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($full))
    if ($drive.DriveType -ne [IO.DriveType]::Fixed) { throw 'Choose an app or folder on a fixed local drive.' }
    foreach ($syncRoot in @($env:OneDrive, $env:OneDriveConsumer, $env:OneDriveCommercial)) {
        if (!$syncRoot) { continue }
        $prefix = $syncRoot.TrimEnd('\')
        if ($full.Equals($prefix, [StringComparison]::OrdinalIgnoreCase) -or
            $full.StartsWith($prefix + '\', [StringComparison]::OrdinalIgnoreCase)) {
            throw 'Choose a local copy outside synced OneDrive folders.'
        }
    }
    $part = $drive.RootDirectory.FullName
    foreach ($segment in $full.Substring($part.Length).TrimEnd('\').Split('\')) {
        if (!$segment) { continue }
        $part = Join-Path $part $segment
        $step = Get-Item -LiteralPath $part -Force
        if ($step.Attributes -band [IO.FileAttributes]::ReparsePoint) {
            throw 'Network redirects, links, and sync placeholders are not supported.'
        }
    }
    $item = Get-Item -LiteralPath $full -Force
    if ($item.PSIsContainer -ne $Directory -or (!$Directory -and $item.Extension -ne '.exe')) {
        throw 'Choose an actual local EXE or a folder, not a shortcut or script.'
    }
    return $item
}

function Get-TggSummary($Slots, $Selections, [string[]]$Models) {
    $products = foreach ($slot in $Slots) {
        $pick = $Selections[$slot]
        $version = $null
        if ($pick -and !$pick.directory) {
            $clean = [Diagnostics.FileVersionInfo]::GetVersionInfo($pick.path).FileVersion
            if ($clean -match '^\d{1,6}(\.\d{1,6}){0,4}$') { $version = $clean }
        }
        [ordered]@{
            product = $slot
            selection = if (!$pick) {'not selected'} elseif ($pick.directory) {'local project folder'} else {'local application'}
            fileVersion = $version
        }
    }
    return [ordered]@{ schema = 1; products = @($products); localOllamaModels = @($Models | Where-Object { $_ }); repositories = @('tggm803sc/tgg-os','tggm803sc/tggm') }
}

function Get-TggModelNames {
    $url = 'http://127.0.0.1:11434/api/tags'
    # Direct loopback only, no proxy, credentials, redirects, prompts, or disk reads.
    $client = [Net.HttpWebRequest]::CreateHttp($url)
    $client.Proxy = $null
    $client.UseDefaultCredentials = $false
    $client.AllowAutoRedirect = $false
    $client.Timeout = 3500
    $client.ReadWriteTimeout = 2000
    $response = $client.GetResponse()
    try {
        if ([int]$response.StatusCode -ne 200) { throw 'Ollama did not return a model list.' }
        $reader = [IO.StreamReader]::new($response.GetResponseStream())
        try {
            $buffer = New-Object char[] 65537
            $count = $reader.ReadBlock($buffer, 0, $buffer.Length)
            if ($count -lt 1) { throw 'Ollama returned an empty response.' }
            if ($count -gt 65536) { throw 'The local model list is too large.' }
            $answer = (-join $buffer[0..($count-1)]) | ConvertFrom-Json
            return @($answer.models | ForEach-Object { $_.name } | Where-Object {
                $_ -is [string] -and $_ -cmatch '^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,95}$'
            } | Sort-Object -Unique | Select-Object -First 80)
        } finally { $reader.Dispose() }
    } finally { $response.Dispose() }
}

$slots = @('TGG AI Studio v1.5','TGG AI Ultra','TGG AI Workspace','Magic Master Core')
$urls = [ordered]@{
    'TGG OS Home' = 'https://tggm803sc.github.io/tgg-os/'
    'Gaming Studio Builder' = 'https://tggm803sc.github.io/tggm/world/game-studio/index.html'
    'Play TGG World' = 'https://tggm803sc.github.io/tggm/world/world.html'
}
if ($CheckPackage) {
    $item = Get-TggLocalItem $PSScriptRoot $true
    if (!$item.PSIsContainer) { throw 'Expected local package directory.' }
    $rejected = $false
    try { $null = Get-TggLocalItem '\\example.invalid\share\tool.exe' $false } catch { $rejected = $true }
    if (!$rejected) { throw 'Unexpected UNC acceptance.' }
    $rejected = $false
    try { $null = Get-TggLocalItem (Join-Path $PSScriptRoot 'StudioConnect.ps1') $false } catch { $rejected = $true }
    if (!$rejected) { throw 'Unexpected script acceptance.' }
    $s = Get-TggSummary $slots @{} @()
    if ($s.products.Count -ne 4 -or $s.localOllamaModels.Count -ne 0) { throw 'Unexpected empty inventory.' }
    foreach ($shortcut in @('TGG OS Home.url','Gaming Studio Builder Preview.url')) {
        if (!(Test-Path -LiteralPath (Join-Path $PSScriptRoot $shortcut))) { throw 'Missing browser fallback.' }
    }
    [pscustomobject]@{ status='ok'; productSlots=4; headless=$true; modelsQueried=$false }
    return
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$form = New-Object Windows.Forms.Form
$form.Text = 'TGG Studio Connect'
$form.Width = 790
$form.Height = 630
$form.MinimumSize = [Drawing.Size]::new(790,630)
$form.StartPosition = 'CenterScreen'
$root = New-Object Windows.Forms.FlowLayoutPanel
$root.Dock = 'Fill'
$root.Padding = [Windows.Forms.Padding]::new(14)
$root.FlowDirection = 'TopDown'
$root.WrapContents = $false
$root.AutoScroll = $true
$form.Controls.Add($root)
$selected = @{}
$state = @{ models = @() }
$font = [Drawing.Font]::new('Segoe UI',10)
$form.Font = $font

function Add-TggLine($Text) {
    $label = New-Object Windows.Forms.Label
    $label.Text = $Text
    $label.Width = 705
    $label.Height = 32
    $label.AutoEllipsis = $true
    $root.Controls.Add($label)
}
function New-TggRow {
    $panel = New-Object Windows.Forms.FlowLayoutPanel
    $panel.Width = 710
    $panel.Height = 41
    $panel.WrapContents = $false
    $root.Controls.Add($panel)
    return $panel
}
function Add-TggButton($Panel,$Caption,$Action) {
    $b = New-Object Windows.Forms.Button
    $b.Text = $Caption
    $b.Width = 163
    $b.Height = 34
    $b.Tag = $Action
    $b.Add_Click({ param($sender,$eventArgs)
        try { & ($sender.Tag) $sender }
        catch { [void][Windows.Forms.MessageBox]::Show($_.Exception.Message,'TGG Studio Connect') }
    })
    $Panel.Controls.Add($b)
}

Add-TggLine 'Open TGG from one place. Nothing is installed or shared.'
$row = New-TggRow
foreach ($label in $urls.Keys) {
    $link = $urls[$label]
    Add-TggButton $row $label ({ Start-Process -FilePath $link }.GetNewClosure())
}
Add-TggLine 'Choose a local EXE or project folder. A folder opens in Explorer; it does not run.'
$row = New-TggRow
$picker = New-Object Windows.Forms.ComboBox
$picker.Width = 195
$picker.DropDownStyle = 'DropDownList'
$picker.Items.AddRange($slots)
$picker.SelectedIndex = 0
$row.Controls.Add($picker)
Add-TggButton $row 'Choose EXE' {
    $dialog = New-Object Windows.Forms.OpenFileDialog
    try {
        $dialog.Filter = 'Local applications (*.exe)|*.exe'
        $dialog.CheckFileExists = $true
        if ($dialog.ShowDialog() -eq 'OK') {
            $item = Get-TggLocalItem $dialog.FileName $false
            $selected[[string]$picker.SelectedItem] = @{ path=$item.FullName; directory=$false }
            & $refresh
        }
    } finally { $dialog.Dispose() }
}
Add-TggButton $row 'Choose folder' {
    $dialog = New-Object Windows.Forms.FolderBrowserDialog
    try {
        $dialog.ShowNewFolderButton = $false
        if ($dialog.ShowDialog() -eq 'OK') {
            $item = Get-TggLocalItem $dialog.SelectedPath $true
            $selected[[string]$picker.SelectedItem] = @{ path=$item.FullName; directory=$true }
            & $refresh
        }
    } finally { $dialog.Dispose() }
}
Add-TggButton $row 'Open selected item' {
    $pick = $selected[[string]$picker.SelectedItem]
    if (!$pick) { throw 'Choose a local application or project folder first.' }
    $item = Get-TggLocalItem $pick.path $pick.directory
    if (!$pick.directory) {
        $question = 'Run the selected EXE?' + [Environment]::NewLine + $item.FullName
        if ([Windows.Forms.MessageBox]::Show($question,'Confirm local app','YesNo','Question') -ne 'Yes') { return }
        Start-Process -FilePath $item.FullName -WorkingDirectory $item.DirectoryName
    } else { Invoke-Item -LiteralPath $item.FullName }
}
Add-TggLine 'Preview only: no full paths, passwords, prompts, source contents, or game saves.'
$summary = New-Object Windows.Forms.TextBox
$summary.Multiline = $true
$summary.ReadOnly = $true
$summary.ScrollBars = 'Both'
$summary.Width = 700
$summary.Height = 280
$root.Controls.Add($summary)
$refresh = { $summary.Text = Get-TggSummary $slots $selected $state.models | ConvertTo-Json -Depth 6 }
$row = New-TggRow
Add-TggButton $row 'List local models' {
    $state.models = @(Get-TggModelNames)
    & $refresh
}
Add-TggButton $row 'Save preview as JSON' {
    $dialog = New-Object Windows.Forms.SaveFileDialog
    try {
        $dialog.Filter = 'JSON (*.json)|*.json'
        $dialog.FileName = 'TGG-Studio-Inventory.json'
        $dialog.OverwritePrompt = $true
        if ($dialog.ShowDialog() -eq 'OK') { [IO.File]::WriteAllText($dialog.FileName,$summary.Text,[Text.UTF8Encoding]::new($false)) }
    } finally { $dialog.Dispose() }
}
& $refresh
if ($CheckUi) {
    if ($root.Controls.Count -lt 7 -or !$summary.Text.Contains('TGG AI Studio v1.5')) { throw 'Constructed launcher did not show the expected review controls.' }
    $form.Dispose()
    return [pscustomobject]@{ status='ok'; uiConstructed=$true; appsLaunched=$false }
}
[void]$form.ShowDialog()
