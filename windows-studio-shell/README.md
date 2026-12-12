# TGG Studio Connect for Windows

1. Extract the complete ZIP to a normal local folder on a fixed drive.
2. Double-click **TGG Studio Connect.cmd**. No install or admin access is needed.
3. Pick **TGG AI Studio v1.5**, **TGG AI Ultra**, **TGG AI Workspace**, or **Magic Master Core**, then select an EXE you already trust or a local project folder. Each EXE launch requires explicit confirmation. Folders open in Explorer, and choices are session-only.
4. **List local models** reads names from Ollama on this computer only if you click it. Review the JSON preview before saving a copy. Saving is optional and never uploads anything. The preview shows product status, available numeric file versions, model names and official repo names, not filesystem paths or project contents.
5. Launch official browser products via TGG OS Home, whose existing product registry remains the main launch directory. Private destinations keep their own sign-in.

This is a portable launcher and local inventory, not a remote-control or file-sync app. It does not connect the PC to Dot, install models, start services, open listening ports or scan your drive. Local executable actions accept no extra arguments and reject network paths, removable drives, symlinks/junctions, and OneDrive placeholders. In managed Windows environments keep your current policies. If the script is blocked, use **TGG OS Home.url** or **Gaming Studio Builder Preview.url** directly in Explorer; do not bypass policy.

## Existing optional Studio Shell (unchanged)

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
