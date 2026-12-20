import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import process from 'node:process';

test('demo seed submits fictional records to both workspaces', async () => {
  const requests = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    requests.push({ path: req.url, body: JSON.parse(body) });
    const data = req.url === '/api/auth/register'
      ? { accessToken: 'test-session', defaultWorkspaceId: 'personal-demo' }
      : req.url === '/api/workspaces' ? { workspace: { id: 'business-demo' } } : {};
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, data }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const child = spawn(process.execPath, ['scripts/seed-demo.mjs'], {
      env: { ...process.env, DEMO_API_URL: `http://127.0.0.1:${server.address().port}/api`,
        DEMO_USER_EMAIL: 'fiction@example.test', DEMO_USER_PASSWORD: 'Fiction123' },
      stdio: 'ignore',
    });
    const exitCode = await new Promise((resolve, reject) => {
      child.on('error', reject);
      child.on('exit', resolve);
    });
    assert.equal(exitCode, 0);
    const transactions = requests.filter(r => r.path === '/api/transactions');
    assert.equal(transactions.length, 21);
    assert.equal(transactions.filter(r => r.body.workspaceId === 'personal-demo').length, 12);
    assert.equal(transactions.filter(r => r.body.workspaceId === 'business-demo').length, 9);
    assert.equal(requests.filter(r => r.path === '/api/analytics/budgets').length, 2);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
