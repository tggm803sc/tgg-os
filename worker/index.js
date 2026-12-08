import { serveProgress } from './progress.js';

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/api/hq/progress') return serveProgress(request, env);
    return env.ASSETS.fetch(request);
  },
};
