// One line for every game request. Packed graphics, text and effects let us
// serialize transfers without making a slow host receive hundreds of requests.
const base = import.meta.env?.BASE_URL ?? './';
const assets = typeof __BOOKWORM_ASSETS__ === 'undefined' ? null : __BOOKWORM_ASSETS__;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
export function backoff(header, attempt, now = Date.now()) {
  const seconds = header?.trim();
  const requested = !seconds ? NaN : /^\d+$/.test(seconds) ? Number(seconds)*1000 : Date.parse(seconds)-now;
  return Math.min(30000, Number.isFinite(requested) && requested > 0 ? requested : 1000 * 2**attempt);
}

class CutShort extends Error {}

export function networkQueue({request = fetch, wait = delay, status = () => {}} = {}) {
  let tail = Promise.resolve();
  return function schedule(url, expected, label = String(url)) {
    const job = tail.then(async () => {
      for (let attempt = 0; ; attempt++) {
        const timer = new AbortController();
        const timeout = setTimeout(() => timer.abort(), 60000);
        let retry = null, reason;
        try {
          const response = await request(url, {signal:timer.signal, cache:attempt ? 'reload' : 'default'});
          const code = response.status;
          if (code !== 200) {
            await response.body?.cancel();
            reason = 'HTTP ' + code;
            if (code !== 429 && code !== 503) throw new Error(reason);
            retry = response.headers.get('Retry-After');
          } else {
            const bytes = await response.arrayBuffer();
            // A body that ends early is asked for again, like a refusal.
            const announced = response.headers.get('Content-Encoding') ? null : response.headers.get('Content-Length');
            if (!bytes.byteLength || bytes.byteLength < (expected ? expected[0] : Number(announced))) throw new CutShort('onvolledig bestand');
            if (expected && bytes.byteLength !== expected[0]) throw new Error('onjuiste lengte');
            if (expected && globalThis.crypto?.subtle) {
              const sum = await crypto.subtle.digest('SHA-256',bytes);
              const hex = Array.from(new Uint8Array(sum), b => b.toString(16).padStart(2,'0')).join('');
              if (hex !== expected[1]) throw new Error('onjuiste inhoud');
            }
            return bytes;
          }
        } catch (error) {
          if (!(error instanceof CutShort || error instanceof TypeError || error.name === 'AbortError')) throw error;
          reason = error instanceof CutShort ? error.message : 'geen verbinding';
        } finally { clearTimeout(timeout); }
        if (attempt === 6) throw new Error(reason);
        const ms = backoff(retry,attempt);
        status({label,reason,ms});
        await wait(ms);
        status(null);
      }
    });
    tail = job.catch(() => {});
    return job;
  };
}

const pending = new Map();
let busy = null;
function notice() {
  let bar = document.getElementById('download-status');
  const first = pending.entries().next().value;
  if (!first && !busy) { bar?.remove(); return; }
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'download-status';
    bar.setAttribute('role','status');
    document.body.append(bar);
  }
  if (busy) {
    bar.textContent = 'De server is druk. We proberen het over ' + Math.ceil(busy.ms/1000) + ' s opnieuw…';
    return;
  }
  const [label, {error, resolve}] = first;
  bar.textContent = 'Laden van ' + label + ' mislukt (' + error.message + '). ';
  const button = document.createElement('button');
  button.textContent = 'Opnieuw proberen';
  button.onclick = () => { pending.delete(label); notice(); resolve(); };
  bar.append(button);
}
const send = networkQueue({status(value) { busy = value; notice(); }});
const transfers = new Map();
function validated(url, expected, label) {
  if (transfers.has(url)) return transfers.get(url);
  const promise = (async () => {
    for (;;) {
      try { return await send(url,expected,label); }
      catch (error) {
        // Release the queue while waiting. A refused background cue must
        // never block other files, input, or saving the current game.
        await new Promise(resolve => { pending.set(label,{error,resolve}); notice(); });
      }
    }
  })();
  transfers.set(url,promise);
  return promise;
}
const groups = new Map();
export async function fileBytes(name) {
  const entry = assets?.index[name];
  if (!entry || (assets.packs[entry[0]][3] && typeof DecompressionStream === 'undefined')) {
    const loose = name==='manifest.json' && typeof __BOOKWORM_CLASSIC_MANIFEST__!=='undefined'
      ? __BOOKWORM_CLASSIC_MANIFEST__ : name;
    const path = base + 'assets/' + loose;
    return (await validated(path,assets?.files[name],name)).slice(0);
  }
  const [id, offset, length] = entry;
  if (!groups.has(id)) {
    const [path, size, hash, zipped] = assets.packs[id];
    const url = base + path;
    groups.set(id,validated(url,[size,hash],path).then(async bytes => {
      transfers.delete(url);
      if (!zipped) return bytes;
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(stream).arrayBuffer();
    }));
  }
  return (await groups.get(id)).slice(offset,offset+length);
}
export function wasmBytes(url) { return validated(url,assets?.files.wasm,'bookworm.wasm'); }
export async function readJSON(path) {
  return JSON.parse(new TextDecoder().decode(await fileBytes(path)));
}
export async function imageURL(path) {
  return URL.createObjectURL(new Blob([await fileBytes(path)], {type:'image/png'}));
}
