# Production role routing

Seven direction and production roles are available for project assignments:
Director, Supervisor, Writer, Art, Audio, Build and QA. These are team roles in
a production workflow, not accounts or workers. Suggestions describe scoped
proposal deliverables; they do not start a model, contact anyone, or make edits.

## Try an exact Vault suggestion

Run this from the TGG OS checkout. It reads standard input only:

```sh
node gravity/suggest-production.mjs <<'JSON'
{
  "brief": {
    "id": "vault-producer-scene",
    "repository": "tggm803sc/tggm",
    "commit": "cbe28563e13a8bd643dcf9b3e294921aa86a06a0",
    "branch": "builder/hq-vault-producer-scene",
    "paths": ["world/docs/TGG-OPENING-CHAPTER-QA.md"]
  },
  "task": {
    "key": "receipt-on-reload",
    "role": "qa",
    "paths": ["world/docs/TGG-OPENING-CHAPTER-QA.md"],
    "objective": "Check the existing Rome pitch and door terms with no gameplay or economy change.",
    "checks": ["Use normal controls.", "Verify one $380 payout and receipt after Continue."]
  }
}
JSON
```

This refers to the immutable [Vault brief from TGG World #459](https://github.com/tggm803sc/tggm/blob/cbe28563e13a8bd643dcf9b3e294921aa86a06a0/world/docs/TGG-OPENING-CHAPTER-QA.md).
It does not reuse that draft's separate publication approval.
The output is intentionally **suggested**, with no remote job ID.

For an operator-controlled integration, construct `productionRouter` with the
actual permitted Gravity queue, an authenticated operator origin and a trusted
lookup for previously recorded reviews. Proposal submission is off by default.
An explicit review of the exact assignment ID, repository and origin is needed.
A changed objective, path, role or pinned revision is a different assignment.
The queue, not the proposed row, supplies the receipt; **submitted** means a
proposal job exists, not that it ran or performed edits. Keep Builder write
approval, remote deployment and credentials outside this adapter.

## Capacity proof

`node --test gravity/production-routing.test.mjs` exercises 1,200 deterministic
scoped fixture assignments across seven roles. It deliberately authorizes 1,100,
blocks the other 100, confirms replay returns the existing receipt, and uses the
same queue/lease/proposal runner with a peak of two synthetic active callbacks.
The fixture makes no model calls and has no deployed workers; this is not a
distributed throughput benchmark. It proves neither live Studio Cloud access
nor activation of a browser HQ control.
