# TGG Studio Connect for Windows

1. If you downloaded a GitHub Actions artifact, extract the outer download, which contains this ZIP and a checksum.
2. Extract the inner ZIP to a local folder. Double-click **TGG Studio Connect.exe**. No installer, PowerShell entry point, admin access or service setup is needed. This WinForms application uses Windows .NET Framework 4.x.
3. Pick **TGG AI Studio v1.5**, **TGG AI Ultra**, **TGG AI Workspace**, or **Magic Master Core**, then open it. Studio Connect prefills AI Studio and AI Ultra only when their distinct standard installers' locations match. If you installed elsewhere, choose a trusted local EXE or project folder manually. The two known EXEs cannot be assigned to the other product. An EXE launch requires confirmation. Folders open in Explorer. Manual selections are session-only. Automatic detection is read-only, checks only two known paths, and never launches either executable.
4. **List local models** checks only Ollama already running on this computer. Review the JSON preview first; saving is optional and does not upload anything. It includes product selection status, optional numeric versions, model names and official repo names, never filesystem paths, project contents, credentials, prompts or game saves.
5. TGG OS Home uses the existing browser and registry. Private tools retain their sign-in.

**Platform protection:** This preview EXE is not code-signed. If Windows or your organization blocks it, keep protection in place and use **TGG OS Home.url** or **Gaming Studio Builder Preview.url** directly. The package never changes execution policy, removes file trust markers, turns off security, opens a listening port or starts services. It is a local launcher, not a PC connector for Dot.

For checking an extracted package from a terminal, run `"TGG Studio Connect.exe" --self-test` (from cmd.exe, not as a setup step). The CI smoke does not launch an installed app, contact Ollama or test your physical studio PC.

**Local Unreal readiness:** Click **Check local Unreal** after starting the existing Studio Phone Bridge independently. The dashboard health reply, editor-bridge listener, Pixel Streaming signalling listener and packaged-client status are shown separately. These are fixed default loopback probes only. A responding TCP port does not confirm Unreal or live video; verify moving frames in your existing player independently. Studio Connect never starts Unreal or the historical launcher, opens a new listener during normal use, reads the station file, asks for a token, or prints an endpoint payload.
