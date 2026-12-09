# TGG Gravity
Queue workspace, not an autonomous coding release.
Run node --test gravity/*.test.mjs and npm run build.
Start the single-process queue with node gravity/start.mjs after setting TGG_GRAVITY_TOKEN (random secret at least 32 characters), TGG_GRAVITY_ORIGIN (trusted HTTPS frontend origin), TGG_GRAVITY_REPOS (comma-separated repository allowlist), and TGG_GRAVITY_STORE (private persistent file outside the checkout). Bind remains loopback; use an authorized HTTPS reverse proxy.
Never commit the token or queue file.
The optional planner module uses a locally installed Ollama-compatible model at loopback port 11434. It returns text proposals only. Set TGG_GRAVITY_MODEL to enable automatic proposal processing (two concurrent jobs). Interrupted planning jobs are requeued on single-worker restart.
A proposal can be approved or rejected on the device. The review gate writes a local record only (gravity/review.mjs). The latest decision for a job and worker origin wins, and the record set is bounded.
The claims module (gravity/claims.mjs) gives a job a lease and a holder so two workers cannot plan the same job. The runner claims before planning and clears the claim when a proposal is ready. Recovery reclaims expired claims. Set TGG_GRAVITY_WORKER for the holder name and TGG_GRAVITY_LEASE for the lease in milliseconds.
No model-generated commands are executed. The changes, snapshot and artifact modules provide detached review packages only; they are not wired to autonomous editing.
Release gates: browser/mobile testing, durable worker claims and recovery, isolated code execution, authorized GitHub PR integration, offline cache verification, physical Android and live deployment. GitHub Pages hosts the frontend only.
