# Tool 100 — Premiere Review Room

Open **TGG OS → Production Headquarters → Release queue**. This is a local review surface, not a publishing or streaming service.

1. In the existing Film Production Suite, complete the approval gates, record the approver and delivery reference, and export the production-package JSON. Your concept needs at least one valid storyboard shot. HQ accepts only records marked Approved with all the recorded gates and sign-off fields; this checks the supplied record, not the real-world identity or authority of the approver.
2. Select the exported package and an on-device seekable MP4 or WebM cut. The first frame is time zero. Compare cumulative planned shot starts and total runtime with the actual playable cut. Seeking to a planned start does not detect or infer the real edit boundary.
3. Select a storyboard shot, play or scrub the cut, and collect a note at the current playhead. Pass, Needs edit, and Hold are review labels, not release authority.
4. Download release notes before leaving. The review file contains the storyboard identity and export checksum, cut name, size and runtime, and timestamped notes. It never contains the raw video. Notes are held in the current review until exported or explicitly cleared; inputs lock to prevent notes from leaking to a different cut.

No upload, cloud service, publication, production save, merge or release action occurs in the Premiere Review Room. The fixture uses two generated solid colors, not filmed footage or a physical-device test.
