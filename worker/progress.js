const credentialPattern = /^[A-Za-z0-9_-]{32,128}$/;
const context = new TextEncoder().encode('tgg-hq-progress/operator/v1');
const hmac = { name: 'HMAC', hash: 'SHA-256' };

function json(value, status) {
  return Response.json(value, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

async function authorized(request, secret) {
  const candidate = request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_-]{32,128})$/i)?.[1];
  if (!candidate) return false;
  const encoder = new TextEncoder();
  const presentedKey = await crypto.subtle.importKey('raw', encoder.encode(candidate), hmac, false, ['sign']);
  const expectedKey = await crypto.subtle.importKey('raw', encoder.encode(secret), hmac, false, ['verify']);
  const proof = await crypto.subtle.sign('HMAC', presentedKey, context);
  return crypto.subtle.verify('HMAC', expectedKey, proof, context);
}

function projectFields(project) {
  const { id, name, registry_status, scope, verified_milestones, total_milestones, completion_percent, milestones } = project;
  return {
    id, name, registry_status, scope, verified_milestones, total_milestones, completion_percent,
    milestones: milestones.map(({ id, title, status, blocker, evidence }) => ({
      id, title, status, blocker,
      ...(evidence && { evidence: { commit: evidence.commit, url: evidence.url, verified_at: evidence.verified_at } }),
    })),
  };
}

export async function serveProgress(request, env) {
  if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
  const { TGG_HQ_OPERATOR_TOKEN: operatorToken, TGG_PROJECTS_INTERNAL_TOKEN: upstreamToken, TGG_PROJECTS_URL: configuredOrigin } = env;
  if (!operatorToken || !credentialPattern.test(operatorToken) || !upstreamToken || operatorToken === upstreamToken || !configuredOrigin) {
    return json({ error: 'progress_unavailable' }, 503);
  }

  try {
    if (!await authorized(request, operatorToken)) return json({ error: 'operator_authorization_required' }, 401);
    const upstream = new URL(configuredOrigin);
    if (upstream.protocol !== 'https:' || upstream.username || upstream.password || upstream.pathname !== '/' || upstream.search || upstream.hash) {
      return json({ error: 'progress_unavailable' }, 503);
    }
    upstream.pathname = '/v1/progress';
    const response = await fetch(upstream, {
      headers: { Authorization: `Bearer ${upstreamToken}`, Accept: 'application/json' },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return json({ error: 'progress_unavailable' }, 502);
    const report = await response.json();
    if (report.ok !== true || report.schema !== 'tgg.projects.progress.v1' || !Array.isArray(report.projects)) {
      return json({ error: 'progress_unavailable' }, 502);
    }
    return json({ ok: true, schema: report.schema, projects: report.projects.map(projectFields) }, 200);
  } catch {
    return json({ error: 'progress_unavailable' }, 502);
  }
}
