// Contador de portaria — armazena por dia no KV.

const KV_URL   = process.env.KV_REST_API_URL   ?? '';
const KV_TOKEN = process.env.KV_REST_API_TOKEN ?? '';

function todayBRT(): string {
  return new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function kvKey(date: string) { return `portaria:${date}`; }

const _cache = new Map<string, { t: number; v: number }>();
// Lança erro se o banco falhar (antes devolvia 0 e a tela zerava). Tenta 2x.
async function kvGet(key: string, ttlMs = 0): Promise<number> {
  if (!KV_URL || !KV_TOKEN) throw new Error('KV não configurado');
  const hit = _cache.get(key);
  if (ttlMs && hit && Date.now() - hit.t < ttlMs) return hit.v;
  let ultimo = '';
  for (let t = 0; t < 2; t++) {
    try {
      const r = await fetch(`${KV_URL}/get/${encodeURIComponent(key)}`, { headers: { Authorization: `Bearer ${KV_TOKEN}` } });
      const j = await r.json() as any;
      if (r.ok && !j?.error) { const v = Number(j?.result ?? 0) || 0; if (ttlMs) _cache.set(key, { t: Date.now(), v }); return v; }
      ultimo = `${r.status} ${String(j?.error ?? '').slice(0, 160)}`;
    } catch (e: any) { ultimo = String(e?.message ?? e).slice(0, 160); }
  }
  throw new Error(ultimo || 'KV falhou');
}

async function kvSet(key: string, value: number) {
  if (!KV_URL || !KV_TOKEN) return;
  _cache.delete(key);
  await fetch(`${KV_URL}/set/${encodeURIComponent(key)}?ex=${25 * 60 * 60}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KV_TOKEN}`, 'Content-Type': 'text/plain' },
    body: String(value),
  });
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');

  const today = todayBRT();
  const key   = kvKey(today);

  if (req.method === 'GET') {
    try { return res.json({ date: today, count: await kvGet(key, 5000) }); }
    catch (e: any) { console.error('[portaria] KV', e.message); return res.status(503).json({ error: 'kv', detalhe: e.message }); }
  }

  if (req.method === 'POST') {
    const body  = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
    // delta: +N para entrada, pode ser negativo para correção
    const delta = Number(body.delta ?? 1);
    // set: substitui o valor inteiro (para zerar com senha)
    const set   = body.set !== undefined ? Number(body.set) : null;

    let current = 0;
    try { current = await kvGet(key); }
    catch (e: any) { console.error('[portaria] KV', e.message); return res.status(503).json({ error: 'kv', detalhe: e.message }); }
    const next    = set !== null ? Math.max(0, set) : Math.max(0, current + delta);
    // Zerar um contador com 5+ entradas exige a senha (conferida aqui, no servidor)
    if (next === 0 && current >= 5) {
      const esperada = process.env.ZERAR_SENHA ?? '';
      if (!esperada || String(body.senha ?? '') !== esperada) return res.status(403).json({ error: 'senha incorreta', date: today, count: current });
    }
    await kvSet(key, next);
    return res.json({ date: today, count: next });
  }

  return res.status(405).end();
}
