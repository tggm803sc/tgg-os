# TGG Gravity
Queue workspace, not an autonomous coding release.
Run node --test gravity/*.test.mjs and npm run build.
Start the single-process queue with node gravity/start.mjs after setting TGG_GRAVITY_TOKEN (random secret at least 32 characters), TGG_GRAVITY_ORIGIN (trusted HTTPS frontend origin), TGG_GRAVITY_REPOS (comma-separated repository allowlist), and TGG_GRAVITY_STORE (private persistent file outside the checkout). Bind remains loopback; use an authorized HTTPS reverse proxy. Never commit the token or queue file.
The optional planner module uses a locally installed Ollama-compatible model at loopback port 11434. It returns text proposals only. It is not connected to queue execution yet. No model-generated commands are executed.
Release gates: browser/mobile testing, durable worker claims and recovery, isolated code execution, authorized GitHub PR integration, offline cache verification, physical Android and live deployment. GitHub Pages hosts the frontend only.
