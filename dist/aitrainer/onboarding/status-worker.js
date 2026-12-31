let timer = null;
let current = null;
let inFlight = false;

async function check() {
  if (!current || inFlight) return;
  inFlight = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(current.url, {
      headers: { Authorization: 'Bearer ' + current.token },
      cache: 'no-store',
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    self.postMessage({ type: 'result', ok: res.ok, status: res.status, result: data });
  } catch (error) {
    self.postMessage({ type: 'error', message: String((error && error.message) || error) });
  } finally {
    clearTimeout(timeout);
    inFlight = false;
  }
}

self.onmessage = (event) => {
  const data = event.data || {};
  if (data.type === 'start') {
    current = { url: data.url, token: data.token };
    if (timer) clearInterval(timer);
    check();
    timer = setInterval(check, data.intervalMs || 1500);
  } else if (data.type === 'stop') {
    current = null;
    if (timer) clearInterval(timer);
    timer = null;
  } else if (data.type === 'check') {
    check();
  }
};
