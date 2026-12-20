# TGG Calculator 2027

A private, offline calculator. Auto mode updates the answer while typing; turn it off for manual equals. Haptic feedback is optional. Standard and scientific functions, DEG/RAD, history, clipboard and keyboard support. Percent divides the preceding value by 100 (e.g. 200×10% = 20). Press equals to commit history. No network access or ads.

Open `assets/index.html` in a browser or build the independent Android app (`com.tgg.calculator`) with Android SDK Platform 35, Build Tools, JDK and `bash build.sh`. Output: `build/TGG-Calculator-2027-debug.apk`. Debug builds are for local testing, not Play Store release. Run `node test.cjs` for arithmetic tests. Browser vibration depends on device/browser support; Android uses a native haptic bridge.
