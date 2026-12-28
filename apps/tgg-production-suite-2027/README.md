# TGG Production Suite 2027 — v0.2
A dependency-free, original TGG Sound Studio + TGG CCTV local application suite. No paid APIs and no commercial music or plugin assets.

## Web
Open index.html, piano.html, fx.html or cctv.html in a modern Chromium browser. On Windows, run a local server from this folder:
`python -m http.server 8080 --bind 127.0.0.1`
and open http://localhost:8080/index.html or /cctv.html. The audio mixer and piano/drum instruments are browser-local. Microphone/camera permissions require compatible secure browser contexts; Android file-preview apps may block them. Save the session before navigating away.

### Studio
12 audio tracks, actual Web Audio playback, trim/split, track and master FX, 16-bit 44.1 kHz WAV, portable session, headphones monitoring, user-played polyphonic keys (two octaves visible, octave shifts, 400–480 Hz A reference), 16-step beat maker, offline track-copy gate, high-band de-esser, experimental monophonic pitch-synchronous pitch correction, and a rule-based Star Mix gain analysis tool. Select the muted processed track and mute the original to compare. The FX chain is fixed-order; actual AAX/VST3/AU binaries and realtime tuning are not implemented. Use TGG FX preset JSON export to move rack settings. The piano synthesizes tones, not a sampled concert-grand piano. No prefilled beat or melody.

### CCTV
Explicitly enable your authorized live camera, optional microphone, manual clips, local motion pixel-change detection, optional 12s motion clips, snapshot/recording review and export. Recording ends when app becomes hidden or camera stops. Event memory is limited (40 events/96 MB), so export important files before leaving. This is not remote IP-camera/NVR software or guaranteed alarm/security coverage. Motion detection may miss movement or misfire with lighting changes.

## Android
Install free Android SDK platform 35 and build-tools 35.0.0 plus JDK:
`sdkmanager "platforms;android-35" "build-tools;35.0.0"`
Unix/macOS: `./android/build-apk.sh`
Four APKs: com.tgg.soundstudio, com.tgg.piano, com.tgg.fxlab and com.tgg.cctv. Both debug-signed, min API 26 / target API 35; no Internet permission. Android WebView secure asset intercept, runtime media permission checks, storage access framework picker. APK signing key is development-only; keep your own local debug key for upgrades. Actual installation, mic/camera, playback and Bluetooth latency need device tests.

## Windows
Run `dotnet publish windows/TggDesktop.csproj -c Release -r win-x64 --self-contained false -o artifacts/windows` on a Windows PC or standard Windows build runner. Install Microsoft .NET 8 Desktop Runtime and WebView2 Runtime if missing (free). Keep the executable, DLLs and assets folder together. TGG Desktop is the original native host for both HTML engines, not a new native DSP engine. Launch --cctv, --piano, or --fx to go directly to the corresponding tool.

## Test
`node tests/core.mjs` — signal-generation math, pitch detector and corrected tone, gate, de-esser, WAV serialization, state and mocked Web Audio graph.
`node tests/cctv.mjs` — detector and privacy state.
`python -m pip install playwright` and `python -m playwright install chromium` then `python tests/browser.py` — real Chromium at localhost, fake mic/camera, browser layout and user workflow. A successful run is browser simulation, not physical device testing.

## Portable Windows fallback
On Linux with GNU binutils, run `python3 windows/build-portable-launchers.py`. Four native x64 PE launchers open bundled HTML in Edge app mode (or the default browser); keep the assets folder beside them. These are browser launchers, not the separate compiled .NET WebView2 host. PE format and imports were verified; Windows launch itself is not yet physically tested.
