const http = require('node:http');
const { URL } = require('node:url');

const port = 3000;
const claims = [
  { id: 'CLM-1000', status: 'FNOL_INTAKE', queue: null, reserve: null },
];

const html = `<!doctype html>
<html>
  <body>
    <main>
      <input data-testid="fnol-policy" />
      <input data-testid="fnol-claimant" />
      <input data-testid="fnol-summary" />
      <button data-testid="fnol-submit" type="button">Submit FNOL</button>

      <input data-testid="wfs-claim-id" />
      <input data-testid="wfs-queue" />
      <button data-testid="wfs-submit" type="button">Route claim</button>

      <input data-testid="fms-claim-id" />
      <input data-testid="fms-amount" />
      <input data-testid="fms-settle" type="checkbox" />
      <button data-testid="fms-submit" type="button">Set reserve</button>

      <pre data-testid="claims-output"></pre>
    </main>
    <script>
      async function post(path, body) {
        const response = await fetch(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body)
        });
        if (!response.ok) throw new Error(await response.text());
        return response.json();
      }

      document.querySelector('[data-testid="fnol-submit"]').addEventListener('click', async () => {
        const result = await post('/api/fnol', {
          policy: document.querySelector('[data-testid="fnol-policy"]').value,
          claimant: document.querySelector('[data-testid="fnol-claimant"]').value,
          summary: document.querySelector('[data-testid="fnol-summary"]').value
        });
        document.querySelector('[data-testid="claims-output"]').textContent = JSON.stringify(result.claim);
      });
      document.querySelector('[data-testid="wfs-submit"]').addEventListener('click', async () => {
        const result = await post('/api/wfs', {
          id: document.querySelector('[data-testid="wfs-claim-id"]').value,
          queue: document.querySelector('[data-testid="wfs-queue"]').value
        });
        document.querySelector('[data-testid="claims-output"]').textContent = JSON.stringify(result.claim);
      });
      document.querySelector('[data-testid="fms-submit"]').addEventListener('click', async () => {
        const result = await post('/api/fms', {
          id: document.querySelector('[data-testid="fms-claim-id"]').value,
          amount: document.querySelector('[data-testid="fms-amount"]').value,
          settle: document.querySelector('[data-testid="fms-settle"]').checked
        });
        document.querySelector('[data-testid="claims-output"]').textContent = JSON.stringify(result.claim);
      });
    </script>
  </body>
</html>`;

function sendJson(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(value));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
  });
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);

  if (request.method === 'GET' && url.pathname === '/health') {
    return sendJson(response, 200, { status: 'ok' });
  }
  if (request.method === 'GET' && url.pathname === '/api/claims') {
    return sendJson(response, 200, { claims });
  }
  if (request.method === 'GET' && url.pathname === '/') {
    response.writeHead(200, { 'content-type': 'text/html' });
    return response.end(html);
  }

  if (request.method === 'POST' && url.pathname === '/api/fnol') {
    try {
      await readJson(request);
      const claim = { id: 'CLM-1001', status: 'FNOL_INTAKE', queue: null, reserve: null };
      const existing = claims.findIndex((item) => item.id === claim.id);
      if (existing >= 0) claims.splice(existing, 1);
      claims.push(claim);
      return sendJson(response, 201, { claim });
    } catch {
      return sendJson(response, 400, { error: 'Invalid JSON' });
    }
  }

  if (request.method === 'POST' && url.pathname === '/api/wfs') {
    try {
      const body = await readJson(request);
      const claim = claims.find((item) => item.id === body.id);
      if (!claim) return sendJson(response, 404, { error: 'Claim not found' });
      claim.queue = body.queue;
      claim.status = 'WFS_ASSESSMENT';
      return sendJson(response, 200, { claim });
    } catch {
      return sendJson(response, 400, { error: 'Invalid JSON' });
    }
  }

  if (request.method === 'POST' && url.pathname === '/api/fms') {
    try {
      const body = await readJson(request);
      const claim = claims.find((item) => item.id === body.id);
      if (!claim) return sendJson(response, 404, { error: 'Claim not found' });
      claim.reserve = Number(body.amount);
      claim.status = body.settle ? 'SETTLED' : 'RESERVE_APPROVED';
      return sendJson(response, 200, { claim });
    } catch {
      return sendJson(response, 400, { error: 'Invalid JSON' });
    }
  }

  sendJson(response, 404, { error: 'Not found' });
});

server.listen(port, '127.0.0.1');
