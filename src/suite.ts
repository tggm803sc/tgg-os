import { RECOVERY_APPS } from './recoveryCatalog';

export type SuiteStatus = 'in-os' | 'live' | 'preview' | 'offline' | 'device' | 'recovery';

export interface SuiteApp {
  name: string;
  blurb: string;
  tag: string;
  icon: string;
  tint: string;
  url: string;
  status: SuiteStatus;
  /** Short label for the dock, where names get truncated. */
  dockLabel?: string;
}

/** Every TGG app, so one OS reaches the whole suite. */
export const SUITE_APPS: SuiteApp[] = [
  {
    name: 'TGG Snap',
    blurb: 'Snaps, stories and streaks from the booth.',
    tag: 'Snap',
    icon: '📸',
    tint: '#fffc00',
    url: '',
    status: 'in-os',
  },
  {
    name: 'TGG World',
    blurb: 'Official TGG World 2027 browser game.',
    tag: 'Game',
    icon: '🎮',
    tint: '#7cffb2',
    url: 'https://tggm803sc.github.io/tggm/world/world.html',
    status: 'live',
  },
  {
    name: 'Gaming Studio Builder',
    blurb: 'Game Production Supervisor: project tasks, portable packs and a link to World Builder.',
    tag: 'Build',
    icon: '🧱',
    tint: '#77dbff',
    url: 'https://tggm803sc.github.io/tggm/world/game-studio/index.html',
    status: 'preview',
    dockLabel: 'Builder',
  },
  {
    name: 'TGG World VM',
    blurb: 'TGGWORLD in a virtual Android on your phone, via Virtual Master.',
    tag: 'Device',
    icon: '🖥️',
    tint: '#a78bfa',
    url: 'https://play.google.com/store/apps/details?id=com.clone.android.dual.space',
    status: 'device',
    dockLabel: 'VM',
  },
  {
    name: 'TGG Phone',
    blurb: 'The in-world phone. Parked while this OS uses the slot.',
    tag: 'Tool',
    icon: '📱',
    tint: '#4de1ff',
    url: '',
    status: 'offline',
  },
  {
    name: 'TGG Reels',
    blurb: 'Short-form video studio.',
    tag: 'Video',
    icon: '🎬',
    tint: '#ff4d8d',
    url: 'https://site-db99a68e0ff74fa8b1dd92c222aa2ca8.freebuff.page',
    status: 'offline',
  },
  {
    name: 'TGG Suno',
    blurb: 'Song generation workspace. Offline until its site is republished.',
    tag: 'Audio',
    icon: '🎵',
    tint: '#b39dff',
    url: 'https://site-2a1765ed52884bd4ae871ed942404ba0.freebuff.page',
    status: 'offline',
  },
  {
    name: 'TGG AI Impact Desk',
    blurb: 'Industry intelligence desk and report.',
    tag: 'News',
    icon: '📊',
    tint: '#ff9a4d',
    url: 'https://site-16ce126d091a4f96a04895dfa0ac0dda.freebuff.page',
    status: 'live',
  },
  {
    name: 'TGG Studio Download',
    blurb: 'Android build of the studio.',
    tag: 'Download',
    icon: '📦',
    tint: '#ffd166',
    url: 'https://site-363c68e932f2463e9a132c0126332b2a.freebuff.page',
    status: 'live',
  },
  {
    name: 'TGG Cash',
    blurb: 'Bitcoin mining farm and cash wallet.',
    tag: 'Finance',
    icon: '\u{1F4B5}',
    tint: '#c8ff3d',
    url: 'https://site-fa61cbe050024fc2bc4c3f33a1e32323.freebuff.page',
    status: 'offline',
  },
  {
    name: 'TGG Store',
    blurb: 'TGG Cash, Pro and downloads in one place.',
    tag: 'Store',
    icon: '\u{1F6CD}\u{FE0F}',
    tint: '#c8ff3d',
    url: 'https://site-fa61cbe050024fc2bc4c3f33a1e32323.freebuff.page/store',
    status: 'offline',
  },
  {
    name: 'Tru Go Getta Mixtapes',
    blurb: 'Official Mixtape Catalog.',
    tag: 'Catalog',
    icon: '♫',
    tint: '#b39dff',
    url: 'https://trugogettamixtapes.blogspot.com/p/mixtape.html',
    status: 'live',
  },
  ...RECOVERY_APPS,
];

export const LIVE_APPS = SUITE_APPS.filter((app) => app.status === 'live');

/** Apps the dock can launch: the hosted ones plus anything with its own store link. */
export const DOCK_APPS = SUITE_APPS.filter(
  (app) => app.status === 'live' || app.status === 'preview' || app.status === 'device',
);

import apkMeta from './apk-meta.json';

export const STUDIO_PAGE_URL = 'https://site-363c68e932f2463e9a132c0126332b2a.freebuff.page';
export const STUDIO_APK_URL = `${STUDIO_PAGE_URL}/TGG-World-Studio.apk`;

// Refreshed before every build by scripts/apk-meta.mjs (npm run apk:meta to force).
export const STUDIO_APK_VERSION = apkMeta.versionName;
export const STUDIO_APK_BUILD = apkMeta.versionCode;
export const STUDIO_APK_SIZE = apkMeta.sizeLabel;
export const STUDIO_APK_PACKAGE = apkMeta.package;

export function statusLabel(status: SuiteStatus): string {
  if (status === 'in-os') return 'Inside';
  if (status === 'live') return 'Open';
  if (status === 'preview') return 'Preview';
  if (status === 'device') return 'On phone';
  if (status === 'recovery') return 'Pending release';
  return 'Pending';
}
