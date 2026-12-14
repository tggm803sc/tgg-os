type Tool = { name:string; remit:string; state:'reuse existing'|'draft'|'planned' };
export const toolGroups:{title:string;items:Tool[]}[] = [
 {title:'Ten TGG counterparts',items:[
   {name:'TGG Access Preview',remit:'Isolated player previews with private access, deny-by-default assets and rollback',state:'planned'},
   {name:'TGG Android Profiler',remit:'Use Device Lab route and frame-timing evidence; hardware confirmation remains separate',state:'reuse existing'},
   {name:'TGG Draft Desk',remit:'Inspect exact GitHub draft evidence from the release queue',state:'draft'},
   {name:'TGG Crew Room',remit:'Extend the OS team chat with private project and PR handoff links',state:'reuse existing'},
   {name:'TGG Storyboard Studio',remit:'Extend the existing production storyboard and visual review',state:'reuse existing'},
   {name:'TGG Model Workshop',remit:'Use Creative Universe and Builder for validated 3D assets and GLB export',state:'reuse existing'},
   {name:'TGG Crash Desk',remit:'Group sanitized private-preview errors by exact release revision',state:'planned'},
   {name:'TGG Asset Library',remit:'Use Projects and Asset Review for original references and approved outputs',state:'reuse existing'},
   {name:'TGG Game Capture',remit:'Build on Cinematic Studio recording and TV Watch capture reviews',state:'draft'},
   {name:'TGG Device Lab',remit:'Track test coverage on actual invited hardware and distinguish emulation',state:'reuse existing'},
 ]},
 {title:'Ten more TGG production tools',items:[
   {name:'TGG World Survey',remit:'Log road edges, terrain seams and walkable entrances along the opening route',state:'planned'},
   {name:'TGG Material Lab',remit:'Compare road, building, foliage and interior surfaces under fixed lighting',state:'planned'},
   {name:'TGG Motion Review',remit:'Reuse Animation Supervisor for rig, foot contact, turns and interaction checks',state:'reuse existing'},
   {name:'TGG Sound Desk',remit:'Review zone atmosphere, mute and one-time cues against the actual game',state:'planned'},
   {name:'TGG Save Clinic',remit:'Check version migration and recovery on disposable careers only',state:'planned'},
   {name:'TGG Co-op Lab',remit:'Use the existing opt-in private room with independent saves and two-device testing',state:'reuse existing'},
   {name:'TGG Vehicle Workshop',remit:'Review matched vehicle angles, handling invariants and Android budgets',state:'planned'},
   {name:'TGG Mission Map',remit:'Use the existing canonical mission graph and prerequisite notes',state:'reuse existing'},
   {name:'TGG Release Stamp',remit:'Reuse exact build identity and the existing post-publish smoke',state:'reuse existing'},
   {name:'TGG Model Router',remit:'Reuse Model Cloud and local model selection for approved scoped jobs',state:'reuse existing'},
 ]},
];
