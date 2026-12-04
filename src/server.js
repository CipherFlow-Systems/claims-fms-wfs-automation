const http = require('node:http');
const { URL } = require('node:url');

const port = Number(process.env.PORT) || 3000;
let nextClaimNumber = 1001;
const claims = [
  { id: 'CLM-1000', policy: 'POL-UK-0000', claimant: 'Seed Claimant', summary: 'Seed claim', status: 'FNOL_INTAKE', queue: null, reserve: null },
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
      <pre data-testid="claims-error"></pre>
    </main>
    <script>
      async function post(path, body) {
        const errorEl = document.querySelector('[data-testid="claims-error"]');
        errorEl.textContent = '';
        const response = await fetch(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await response.json();
        if (!response.ok) {
          errorEl.textContent = data.error || 'Request failed';
          throw new Error(data.error || 'Request failed');
        }
        return data;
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
      const body = await readJson(request);
      if (!body.policy || !body.claimant) {
        return sendJson(response, 400, { error: 'Policy and claimant are required' });
      }
      const claim = {
        id: `CLM-${nextClaimNumber++}`,
        policy: String(body.policy).trim(),
        claimant: String(body.claimant).trim(),
        summary: body.summary ? String(body.summary).trim() : '',
        status: 'FNOL_INTAKE',
        queue: null,
        reserve: null,
      };
      claims.push(claim);
      return sendJson(response, 201, { claim });
    } catch {
      return sendJson(response, 400, { error: 'Invalid JSON' });
    }
  }

  if (request.method === 'POST' && url.pathname === '/api/wfs') {
    try {
      const body = await readJson(request);
      if (!body.id || !body.queue) {
        return sendJson(response, 400, { error: 'Claim ID and queue are required' });
      }
      const claim = claims.find((item) => item.id === body.id);
      if (!claim) return sendJson(response, 404, { error: 'Claim not found' });
      claim.queue = String(body.queue).trim();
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
      if (claim.status === 'FNOL_INTAKE') {
        return sendJson(response, 422, { error: 'Claim must be routed via WFS before FMS reserve or settlement' });
      }
      const amount = Number(body.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return sendJson(response, 400, { error: 'Reserve amount must be greater than zero' });
      }
      claim.reserve = amount;
      claim.status = body.settle ? 'SETTLED' : 'RESERVE_APPROVED';
      return sendJson(response, 200, { claim });
    } catch {
      return sendJson(response, 400, { error: 'Invalid JSON' });
    }
  }

  sendJson(response, 404, { error: 'Not found' });
});

server.listen(port, '127.0.0.1');
