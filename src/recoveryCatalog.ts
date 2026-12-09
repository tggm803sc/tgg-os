import type { SuiteApp } from './suite';

// Discovery entries only: neither installation nor a runnable release is implied.
// Deliberately omit private paths, asset names, credentials and unverified URLs.
export const RECOVERY_APPS: SuiteApp[] = [
  {
    "name": "TGG Recording Studio",
    "blurb": "Recover the actual recording application and session format.",
    "tag": "Recording & music",
    "icon": "🎙️",
    "tint": "#b39dff",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Sound Studio",
    "blurb": "Multitrack DAW, mixing and mastering; standalone release needs verification.",
    "tag": "Recording & music",
    "icon": "🎙️",
    "tint": "#b39dff",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG DJ Live",
    "blurb": "Recover the live DJ workspace and its launch target.",
    "tag": "Recording & music",
    "icon": "🎙️",
    "tint": "#b39dff",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Suno Preview",
    "blurb": "Recover the song-generation preview workspace.",
    "tag": "Recording & music",
    "icon": "🎙️",
    "tint": "#b39dff",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Music",
    "blurb": "Music catalog and artist tools; verify the application boundary.",
    "tag": "Recording & music",
    "icon": "🎙️",
    "tint": "#b39dff",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Video Studio",
    "blurb": "Recover the video editing workspace and project formats.",
    "tag": "Video & film",
    "icon": "🎬",
    "tint": "#ff4d8d",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG CUT Studio",
    "blurb": "Verify the existing editor candidate and export workflow.",
    "tag": "Video & film",
    "icon": "🎬",
    "tint": "#ff4d8d",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Reel Studio",
    "blurb": "Reconcile the short-form editor with Reels and CUT.",
    "tag": "Video & film",
    "icon": "🎬",
    "tint": "#ff4d8d",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Mic Drop",
    "blurb": "Recover the TGGM Universe media workflow.",
    "tag": "Video & film",
    "icon": "🎬",
    "tint": "#ff4d8d",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Film Studio",
    "blurb": "Verify the existing film production workflow.",
    "tag": "Video & film",
    "icon": "🎬",
    "tint": "#ff4d8d",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Cinematic Studio",
    "blurb": "Verify a standalone launch target; embedded game tools are separate.",
    "tag": "Video & film",
    "icon": "🎬",
    "tint": "#ff4d8d",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG VFX Supervisor",
    "blurb": "Recover shot tracking and visual effects workflows.",
    "tag": "Video & film",
    "icon": "🎬",
    "tint": "#ff4d8d",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Animators Supervisor",
    "blurb": "Verify animation production and asset handoff.",
    "tag": "Video & film",
    "icon": "🎬",
    "tint": "#ff4d8d",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG AI Builder Reel Lab",
    "blurb": "Verify the recovered Reel Lab application.",
    "tag": "Video & film",
    "icon": "🎬",
    "tint": "#ff4d8d",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Video AI",
    "blurb": "Verify the existing video service and its authorized runtime.",
    "tag": "Video & film",
    "icon": "🎬",
    "tint": "#ff4d8d",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Creative Universe",
    "blurb": "Recover the standalone creative workspace.",
    "tag": "3D & games",
    "icon": "🎮",
    "tint": "#7cffb2",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Game Studio",
    "blurb": "Verify the game authoring tools.",
    "tag": "3D & games",
    "icon": "🎮",
    "tint": "#7cffb2",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Character Studio",
    "blurb": "Verify avatar, rigging and character export.",
    "tag": "3D & games",
    "icon": "🎮",
    "tint": "#7cffb2",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG World Lab",
    "blurb": "Verify terrain and world authoring.",
    "tag": "3D & games",
    "icon": "🎮",
    "tint": "#7cffb2",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Graphics Studio",
    "blurb": "Verify the asset and graphics workflow.",
    "tag": "3D & games",
    "icon": "🎮",
    "tint": "#7cffb2",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Asset Lab",
    "blurb": "Verify asset import and export.",
    "tag": "3D & games",
    "icon": "🎮",
    "tint": "#7cffb2",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG 3D Forge",
    "blurb": "Reconcile the 3D production artifacts.",
    "tag": "3D & games",
    "icon": "🎮",
    "tint": "#7cffb2",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG World Unreal",
    "blurb": "Recover and test the separate Windows game build.",
    "tag": "3D & games",
    "icon": "🎮",
    "tint": "#7cffb2",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Living City",
    "blurb": "Verify the separate Living City runtime; not official TGG World.",
    "tag": "3D & games",
    "icon": "🎮",
    "tint": "#7cffb2",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Mystic Realms",
    "blurb": "Verify game content and release boundaries.",
    "tag": "3D & games",
    "icon": "🎮",
    "tint": "#7cffb2",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG AI Studio",
    "blurb": "Recover and test the existing AI studio.",
    "tag": "AI & engineering",
    "icon": "🧠",
    "tint": "#4de1ff",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Jarvis",
    "blurb": "Verify the existing assistant runtime.",
    "tag": "AI & engineering",
    "icon": "🧠",
    "tint": "#4de1ff",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Copilot",
    "blurb": "Verify the existing development assistant.",
    "tag": "AI & engineering",
    "icon": "🧠",
    "tint": "#4de1ff",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Code Forge",
    "blurb": "Reconcile existing code authoring tools.",
    "tag": "AI & engineering",
    "icon": "🧠",
    "tint": "#4de1ff",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Model Cloud",
    "blurb": "Verify local model discovery and inference.",
    "tag": "AI & engineering",
    "icon": "🧠",
    "tint": "#4de1ff",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Agent Factory",
    "blurb": "Reconcile existing agent workflows.",
    "tag": "AI & engineering",
    "icon": "🧠",
    "tint": "#4de1ff",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Development Bridge",
    "blurb": "Requires operator-approved task round-trip and security acceptance.",
    "tag": "AI & engineering",
    "icon": "🧠",
    "tint": "#4de1ff",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Visual Intelligence",
    "blurb": "Verify the existing visual intelligence foundation.",
    "tag": "AI & engineering",
    "icon": "🧠",
    "tint": "#4de1ff",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Hub Desktop",
    "blurb": "Verify the native desktop application.",
    "tag": "Devices & operations",
    "icon": "🗂️",
    "tint": "#ffd166",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Android All-in-One",
    "blurb": "Verify the existing Android release.",
    "tag": "Devices & operations",
    "icon": "🗂️",
    "tint": "#ffd166",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG CAST",
    "blurb": "Recover the casting build and verify device compatibility.",
    "tag": "Devices & operations",
    "icon": "🗂️",
    "tint": "#ffd166",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Device Cloud",
    "blurb": "Verify authorized device worker acceptance.",
    "tag": "Devices & operations",
    "icon": "🗂️",
    "tint": "#ffd166",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Asset Vault",
    "blurb": "Recover asset catalog and access boundaries.",
    "tag": "Devices & operations",
    "icon": "🗂️",
    "tint": "#ffd166",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG HistoryVault",
    "blurb": "Verify private asset references and backup recovery.",
    "tag": "Devices & operations",
    "icon": "🗂️",
    "tint": "#ffd166",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Cloud",
    "blurb": "Verify the existing infrastructure and service readiness.",
    "tag": "Devices & operations",
    "icon": "🗂️",
    "tint": "#ffd166",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Server",
    "blurb": "Verify authorized local runtime and health.",
    "tag": "Devices & operations",
    "icon": "🗂️",
    "tint": "#ffd166",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Client App Factory",
    "blurb": "Reconcile existing client-platform releases.",
    "tag": "Devices & operations",
    "icon": "🗂️",
    "tint": "#ffd166",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Site Builder",
    "blurb": "Verify the existing client website builder.",
    "tag": "Devices & operations",
    "icon": "🗂️",
    "tint": "#ffd166",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Business Center",
    "blurb": "Reconcile existing business operations workflows.",
    "tag": "Devices & operations",
    "icon": "🗂️",
    "tint": "#ffd166",
    "url": "",
    "status": "recovery"
  },
  {
    "name": "TGG Victor",
    "blurb": "Recover the existing entertainment-business assistant.",
    "tag": "Devices & operations",
    "icon": "🗂️",
    "tint": "#ffd166",
    "url": "",
    "status": "recovery"
  }
];
