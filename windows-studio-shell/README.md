# TGG OS Windows launch files

- Open **TGG OS Home.url** from File Explorer. It reuses the default browser
  and existing sign-ins. From TGG OS Home or TGG Hub, open **Gaming Studio
  Builder · Preview**. The Builder opens the current Game Production
  Supervisor, not a new site. Any existing sign-in request must still be
  completed in the browser. Until the Home update is live, **Gaming Studio\n  Builder Preview.url** opens that same official preview directly.
- Optional local status: from your existing Studio Shell, run
  `./Open-TGG-Studio.ps1 -CheckLocal -ExistingTggmCheckout 'C:\your\tggm'`.
  For existing Studio Cloud operator checks, optionally add your already
  configured private `-StudioCloudUrl`. The official installed
  `world/studio-cloud/Start-TGG.ps1` validates that URL.
- The local check never starts services, requests elevation, installs software,
  changes an execution policy, or enables remote access. It does not take
  credentials. If Windows policy prevents the PowerShell script from running,
  use the browser shortcut and keep that policy unchanged.
- The browser shortcut opens a web app. It is not a Windows EXE or installer.
