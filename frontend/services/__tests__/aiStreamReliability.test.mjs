import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const routePath = path.resolve(
  process.cwd(),
  'app/api/ai/stream/route.ts'
);

test('ai/stream route exports maxDuration = 60 and removes bx5l fallback', () => {
  const src = fs.readFileSync(routePath, 'utf8');
  assert.match(src, /export\s+const\s+maxDuration\s*=\s*60/);
  assert.doesNotMatch(src, /bx5l/);
  assert.match(src, /ai_service_not_configured/);
});

test('ai/stream route uses createUpstreamSignal and classifyProxyFetchError for bounded deadlines', () => {
  const src = fs.readFileSync(routePath, 'utf8');
  assert.match(src, /createUpstreamSignal/);
  assert.match(src, /classifyProxyFetchError/);
  assert.match(src, /terminalEmitted/);
});
