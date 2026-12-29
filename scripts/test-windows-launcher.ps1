# Runs only in disposable hosted Windows QA. No physical-device or real AI/service proof.
param([Parameter(Mandatory=$true)][string]$Setup)
$ErrorActionPreference='Stop'
$Setup=(Resolve-Path -LiteralPath $Setup).Path
$root=Join-Path $env:LOCALAPPDATA 'TGG\OSLauncher'
$installed=Join-Path $root 'TGG-OS.exe'
if (Test-Path -LiteralPath $root){throw 'QA installation path is not empty; refusing to touch any existing installation'}
$ws=New-Object -ComObject WScript.Shell
$programs=$ws.SpecialFolders.Item('Programs')
$startup=$ws.SpecialFolders.Item('Startup')
$openLink=Join-Path $programs 'TGG OS Workspace.lnk'
$settingsLink=Join-Path $programs 'TGG OS Startup Settings.lnk'
$bootLink=Join-Path $startup 'TGG OS Workspace Startup.lnk'
foreach($link in @($openLink,$settingsLink,$bootLink)){if(Test-Path -LiteralPath $link){throw 'QA shortcut collision; refusing to touch it'}}
function Invoke-Launcher([string]$File,[string[]]$Arguments,[bool]$ExpectFailure=$false){
 $p=Start-Process -FilePath $File -ArgumentList $Arguments -PassThru
 if(!$p.WaitForExit(30000)){throw 'Launcher command timed out'}
 if($ExpectFailure){if($p.ExitCode -eq 0){throw 'Expected refusal'}}
 elseif($p.ExitCode -ne 0){throw "Launcher command failed: $($Arguments[0]) exit $($p.ExitCode)"}
}
function Get-LauncherStatus {
 $out=Join-Path $env:RUNNER_TEMP 'tgg-launcher-status.json'
 $err=Join-Path $env:RUNNER_TEMP 'tgg-launcher-status-error.txt'
 $p=Start-Process -FilePath $Setup -ArgumentList '--status' -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
 if(!$p.WaitForExit(30000)){throw 'Status command timed out'}
 if($p.ExitCode -ne 0){throw 'Status command failed'}
 return Get-Content -LiteralPath $out -Raw|ConvertFrom-Json
}
function Verify-Link([string]$Link,[string]$Arguments){
 if(!(Test-Path -LiteralPath $Link)){throw 'Expected shortcut missing'}
 $l=$ws.CreateShortcut($Link)
 if(![string]::Equals($l.TargetPath,$installed,[StringComparison]::OrdinalIgnoreCase) -or $l.Arguments -cne $Arguments){throw 'Shortcut points to an unexpected target or arguments'}
}
function Assert-NoStartup{if(Test-Path -LiteralPath $bootLink){throw 'Startup unexpectedly enabled'}}
try{
 Invoke-Launcher $Setup @('--install','--startup','off')
 if(!(Test-Path -LiteralPath $installed)){throw 'Installed launcher missing'}
 if((Get-FileHash -Algorithm SHA256 $Setup).Hash -ne (Get-FileHash -Algorithm SHA256 $installed).Hash){throw 'Installed bytes differ'}
 Verify-Link $openLink '--open'
 Verify-Link $settingsLink '--settings'
 Assert-NoStartup
 $status=Get-LauncherStatus
 if(!$status.installed -or $status.startup -ne 'disabled'){throw 'Expected installed, disabled startup'}
 Invoke-Launcher $Setup @('--enable-startup')
 Verify-Link $bootLink '--startup'
 Invoke-Launcher $Setup @('--enable-startup')
 Verify-Link $bootLink '--startup'
 if((Get-LauncherStatus).startup -ne 'enabled'){throw 'Expected enabled startup'}
 Invoke-Launcher $Setup @('--disable-startup')
 Assert-NoStartup
 Invoke-Launcher $Setup @('--install','--startup','on')
 Verify-Link $bootLink '--startup'
 Invoke-Launcher $Setup @('--disable-startup')
 Assert-NoStartup
 # Actual installed EXE starts only bundled local preview; opening the browser
 # and physical sign-in still require an owner-device check.
 Invoke-Launcher $installed @('--prepare')
 $page=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3002/' -TimeoutSec 5
 if($page.StatusCode -ne 200 -or $page.Content -notmatch 'name="tgg-app" content="tgg-os"' -or $page.Content -notmatch '<title>TGG OS</title>'){throw 'Actual embedded workspace missing'}
 if($page.Content -match 'fonts\.googleapis\.com|fonts\.gstatic\.com'){throw 'Remote font request on startup'}
 Invoke-Launcher $installed @('--prepare')
 $owned=@(Get-CimInstance Win32_Process -Filter "Name='TGG-OS.exe'"|Where-Object {$_.ExecutablePath -eq $installed -and $_.CommandLine -match '--serve'})
 if($owned.Count -ne 1){throw 'Expected exactly one owned preview'}
 if((Get-LauncherStatus).preview -ne 'tgg-os'){throw 'Expected recognized workspace'}
 Invoke-Launcher $Setup @('--stop')
 for($i=0;$i -lt 20;$i++){if((Get-LauncherStatus).preview -eq 'vacant'){break};Start-Sleep -Milliseconds 200}
 if((Get-LauncherStatus).preview -ne 'vacant'){throw 'Owned preview did not stop'}
 # Refuse to replace a foreign loopback listener and leave it bound.
 $foreign=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,3002)
 $foreign.Start()
 try{
  Invoke-Launcher $installed @('--prepare') $true
  if(!$foreign.Server.IsBound){throw 'Foreign listener was terminated'}
 }finally{$foreign.Stop()}
 $fixture=Join-Path $root 'preserve-project-fixture.txt'
 Set-Content -LiteralPath $fixture -Value 'unrelated test data'
 Invoke-Launcher $Setup @('--enable-startup')
 Invoke-Launcher $Setup @('--uninstall')
 if((Test-Path -LiteralPath $installed) -or (Test-Path -LiteralPath $openLink) -or (Test-Path -LiteralPath $settingsLink) -or (Test-Path -LiteralPath $bootLink)){throw 'Uninstall did not remove own launcher and shortcuts'}
 if(!(Test-Path -LiteralPath $fixture)){throw 'Uninstall removed unrelated data'}
 if((Get-LauncherStatus).installed){throw 'Unexpected installed status'}
 Remove-Item -LiteralPath $fixture
 if(Test-Path -LiteralPath $root){Remove-Item -LiteralPath $root}
 Write-Output 'PASS: installed exact EXE, per-user Start Menu, opt-in sign-in shortcut on/off, one actual embedded loopback workspace, refused foreign listener, uninstall preserved unrelated data. No physical Windows or private-service test.'
}finally{
 if(Test-Path -LiteralPath $installed){try{Invoke-Launcher $Setup @('--uninstall')}catch{Write-Warning 'Disposable QA cleanup requires review'}}
}
