// Faturamento do mês — pedidos aprovados do mês corrente.
//
// Junho/2026: total hardcoded do XLS exportado (163 pedidos aprovados).
// Só busca pedidos novos com ID > XLS_JUNE_MAX_ID para minimizar chamadas à API.
// Meses futuros: acumulador Redis cresce conforme pedidos aparecem na janela de 50 recentes.
//
// Máximo de chamadas por refresh: 2 (1 auth + 1 listagem). Sem burst de centenas de requests.

const PT_KEY      = process.env.VITE_PAYTOUR_APP_KEY    ?? '';
const PT_SECRET   = process.env.VITE_PAYTOUR_APP_SECRET ?? '';
const PT_BASE     = 'https://api.paytour.com.br';
const PROXY_SECRET = process.env.PAYTOUR_PROXY_SECRET ?? '';
const KV_URL    = process.env.KV_REST_API_URL   ?? '';
const KV_TOKEN  = process.env.KV_REST_API_TOKEN ?? '';
const TOTAL_TTL = 10 * 60 * 1000;    // 10 min
const ACC_TTL   = 60 * 60 * 24 * 45; // 45 dias em segundos — TTL do acumulador Redis

const XLS_JUNE_TOTAL  = 46298.00;
const XLS_JUNE_MAX_ID = 4085703;

// Snapshot julho/2026 verificado no Resumo Financeiro Paytour em 22/07/2026.
const JULY_2026_SEED        = 91474.00;
const JULY_2026_SEED_CUTOFF = '2026-07-22';

// Snapshot setembro/2026 atualizado em 24/09/2026 — Receita Bruta R$128.251
// (Faturamento R$128.323 − Descontos R$72 = R$128.251).
// Acumulador v8 captura pedidos aprovados a partir de 25/09.
const SEPT_2026_SEED        = 128251.00;
const SEPT_2026_SEED_CUTOFF = '2026-09-24';

// Snapshot outubro/2026 (Resumo Financeiro, 30/10 ~10h20): Total de Reservas bruto R$227.255,00,
// Descontos R$10.107,10, Total Movimentado R$217.147,90 (valor da meta). Seed = valores até 29/10
// (menos R$4.459 de pedidos de 30/10, recontados pelo acumulador v12).
const OCT_2026_SEED        = 222796.00;
const OCT_2026_SEED_DESC   = 10107.10;
const OCT_2026_SEED_CUTOFF = '2026-10-29';

// Snapshot novembro/2026 (Resumo Financeiro Paytour, 25/11 ~10h): Faturamento R$225.923,00,
// Descontos R$76,00, Receita Bruta R$225.847,00. Seed = Faturamento menos R$1.409 de pedidos
// aprovados de 25/11 (recontados pelo acumulador v13). Corrige diferença de R$1.240 do v12.
const NOV_2026_SEED        = 224514.00;
const NOV_2026_SEED_DESC   = 76.00;
const NOV_2026_SEED_CUTOFF = '2026-11-24';

// Snapshot dezembro/2026 informado pela Moa em 15/12: R$158.248,00 (valor da Paytour, sem descontos à parte).
// Acumulador v14 recomeça e captura só pedidos aprovados a partir de 16/12.
const DEC_2026_SEED        = 171660.40;
const DEC_2026_SEED_CUTOFF = '2026-12-16';

let ptToken = ''; let ptTokenExpiry = 0;
let memCache: { revenue: number; bruto: number; descontos: number; ts: number } | null = null;
let inflight: Promise<Fat> | null = null;

async function kvGet(key: string) {
  if (!KV_URL || !KV_TOKEN) return null;
  try {
    const r = await fetch(`${KV_URL}/get/${encodeURIComponent(key)}`, { headers: { Authorization: `Bearer ${KV_TOKEN}` } });
    const j = await r.json() as any;
    const raw = j?.result;
    if (!raw) return null;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch { return null; }
}
async function kvSet(key: string, value: unknown, ttlSec: number) {
  if (!KV_URL || !KV_TOKEN) return;
  try {
    await fetch(`${KV_URL}/set/${encodeURIComponent(key)}?ex=${ttlSec}`, {
      method: 'POST', headers: { Authorization: `Bearer ${KV_TOKEN}`, 'Content-Type': 'text/plain' },
      body: JSON.stringify(value),
    });
  } catch { /* ignore */ }
}

function proxyHeaders(extra: Record<string, string> = {}) {
  return { 'x-proxy-secret': PROXY_SECRET, 'User-Agent': 'Mozilla/5.0', Origin: 'https://app.paytour.com.br', ...extra };
}

async function getPtToken(attempt = 1): Promise<string> {
  if (ptToken && Date.now() < ptTokenExpiry) return ptToken;
  const creds = Buffer.from(`${PT_KEY}:${PT_SECRET}`).toString('base64');
  const res = await fetch(`${PT_BASE}/v2/lojas/login?grant_type=application`, {
    method: 'POST',
    headers: proxyHeaders({ Authorization: `Basic ${creds}`, 'Content-Length': '0' }),
  });
  const text = await res.text();
  if (text.trim().startsWith('<') || res.status === 403) {
    console.warn(`[fat] getPtToken HTML/403 attempt=${attempt} status=${res.status}`);
    if (attempt < 3) {
      ptToken = ''; ptTokenExpiry = 0;
      await new Promise(r => setTimeout(r, 1000 * attempt));
      return getPtToken(attempt + 1);
    }
    throw new Error(`Paytour auth retornou HTML (status ${res.status})`);
  }
  const j = JSON.parse(text) as any;
  if (!j.access_token) throw new Error('Paytour auth failed');
  ptToken = j.access_token;
  ptTokenExpiry = Date.now() + (j.expires_in ?? 3600) * 1000 - 60_000;
  return ptToken;
}

async function paytourGet(path: string) {
  const tk = await getPtToken();
  const res = await fetch(`${PT_BASE}${path}`, {
    headers: proxyHeaders({ Authorization: `Bearer ${tk}`, Accept: 'application/json' }),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  if (text.trim().startsWith('<')) throw new Error(`Paytour retornou HTML (status ${res.status}) — possível rate limit`);
  return JSON.parse(text);
}

let lastDbg: unknown = null;
type Fat = { revenue: number; bruto: number; descontos: number };

async function computeRevenue(since: string, until: string): Promise<Fat> {
  const month = since.slice(0, 7);

  if (month === '2026-06') {
    let extraTotal = 0;
    let extraCount = 0;
    try {
      const page = await paytourGet('/v2/pedidos?por_pagina=200&pagina=1') as any;
      for (const o of page?.itens ?? []) {
        const id = Number(o.id);
        if (id <= XLS_JUNE_MAX_ID) continue;
        const d = (o.data_hora_pedido as string)?.slice(0, 10) ?? '';
        if (d >= since && d <= until && (o.status === 'aprovado' || o.status === 'confirmado')) {
          extraTotal += parseFloat(o.valor || '0') - parseFloat(o.desconto || '0');
          extraCount++;
        }
      }
    } catch (e: any) {
      console.warn(`[fat] junho/2026: falha extras (${e.message}) — usando só XLS`);
    }
    const total = XLS_JUNE_TOTAL + extraTotal;
    console.log(`[fat] junho/2026: XLS R$${XLS_JUNE_TOTAL} + ${extraCount} novos = R$${total.toFixed(2)}`);
    return { revenue: total, bruto: total, descontos: 0 };
  }

  // A partir de dez/2026: soma automática de todos os pedidos aprovados do mês (sem valor-base manual).
  // A API devolve 30 pedidos por página, do mais novo para o mais antigo, e o parâmetro de página é `page`.
  // Guarda o mapa de pedidos aprovados no Redis; a cada leitura renova só as páginas mais recentes e,
  // a cada 6 h (ou sem mapa), varre o mês inteiro para pegar cancelamentos antigos.
  if (month >= '2026-12') {
    try {
      const liveKey = `ptf-live-v1:${month}`;
      const saved = (await kvGet(liveKey)) as { map: Record<string, { v: number; d: number }>; fullTs: number } | null;
      const full = !saved || Date.now() - saved.fullTs > 6 * 3600_000;
      const map: Record<string, { v: number; d: number }> = saved?.map ?? {};
      const maxPages = full ? 90 : 8;
      let fim = false;
      for (let ini = 1; ini <= maxPages && !fim; ini += 6) {
        const lote = await Promise.all(Array.from({ length: Math.min(6, maxPages - ini + 1) }, (_, i) =>
          paytourGet(`/v2/pedidos?page=${ini + i}`)));
        if (ini === 1) lastDbg = (lote[0] as any)?.itens?.slice(0, 6).map((o: any) => ({ id: o.id, dt: o.data_hora_pedido, st: o.status, v: o.valor })) ?? (lote[0] as any);
        for (const page of lote as any[]) {
          const itens = page?.itens ?? [];
          if (!itens.length) { fim = true; continue; }
          for (const o of itens) {
            const dt = String(o.data_hora_pedido ?? '');
            if (dt < since) { fim = true; continue; }
            if (dt.slice(0, 10) > until) continue;
            const id = String(o.id);
            if (o.status === 'aprovado' || o.status === 'confirmado') map[id] = { v: parseFloat(o.valor || '0'), d: parseFloat(o.desconto || '0') };
            else delete map[id];
          }
        }
      }
      if (full && !fim) throw new Error('mês não terminou de paginar');
      await kvSet(liveKey, { map, fullTs: full ? Date.now() : saved!.fullTs }, ACC_TTL);
      const vals = Object.values(map);
      const bruto = vals.reduce((t, x) => t + x.v, 0);
      kvSet(`ptf-lastgood:${month}`, { revenue: bruto, bruto, descontos: 0 }, ACC_TTL);
      console.log(`[fat] ${month}: ao vivo ${vals.length} pedidos aprovados (${full ? 'varredura completa' : 'incremental'}) = R$${bruto.toFixed(2)}`);
      return { revenue: bruto, bruto, descontos: 0 };
    } catch (e: any) {
      console.warn(`[fat] ${month}: soma ao vivo falhou (${e.message}) — tentando último valor bom`);
      const ultimo = (await kvGet(`ptf-lastgood:${month}`)) as Fat | null;
      if (ultimo && ultimo.revenue > 0) return ultimo;
      console.warn(`[fat] ${month}: sem último valor bom — usando valor-base + acumulador`);
    }
  }

  // Acumulador Redis v2 — captura pedidos após o cutoff do seed; remove cancelados/estornados.
  // Seed + acc = total do mês sem dupla contagem.
  const accKey = `ptf-acc-v16:${month}`;
  const acc = (await kvGet(accKey)) as Record<string, { valor: number; desconto: number }> | null ?? {};

  const seeds: Record<string, { amount: number; desc?: number; cutoff: string }> = {
    '2026-07': { amount: JULY_2026_SEED, cutoff: JULY_2026_SEED_CUTOFF },
    '2026-09': { amount: SEPT_2026_SEED, cutoff: SEPT_2026_SEED_CUTOFF },
    '2026-10': { amount: OCT_2026_SEED, desc: OCT_2026_SEED_DESC, cutoff: OCT_2026_SEED_CUTOFF },
    '2026-11': { amount: NOV_2026_SEED, desc: NOV_2026_SEED_DESC, cutoff: NOV_2026_SEED_CUTOFF },
    '2026-12': { amount: DEC_2026_SEED, cutoff: DEC_2026_SEED_CUTOFF },
  };
  const seedCfg  = seeds[month];
  const seedAmt  = seedCfg?.amount  ?? 0;
  const seedDesc = seedCfg?.desc ?? 0;
  const seedCut  = seedCfg?.cutoff  ?? ''; // sem config: acumula desde o dia 1 (cutoff vazio não exclui nada)

  const CANCELLED = new Set(['cancelado', 'estornado', 'reembolsado', 'cancelado_pelo_cliente', 'cancelado_pelo_lojista']);

  try {
    const page = await paytourGet('/v2/pedidos?por_pagina=200&pagina=1') as any;
    let added = 0; let removed = 0; let updated = 0;
    for (const o of page?.itens ?? []) {
      const d = (o.data_hora_pedido as string)?.slice(0, 10) ?? '';
      // Só processa pedidos dentro do mês E após o cutoff do seed
      if (d < since || d > until || d <= seedCut) continue;
      const id = String(o.id);
      if (o.status === 'aprovado' || o.status === 'confirmado') {
        const newVal = parseFloat(o.valor || '0');
        const newDsc = parseFloat(o.desconto || '0');
        if (!acc[id]) {
          acc[id] = { valor: newVal, desconto: newDsc };
          added++;
        } else if (acc[id].valor !== newVal || acc[id].desconto !== newDsc) {
          acc[id] = { valor: newVal, desconto: newDsc };
          updated++;
        }
      } else if (CANCELLED.has(o.status) && acc[id]) {
        delete acc[id];
        removed++;
      }
    }
    if (added > 0 || removed > 0 || updated > 0) await kvSet(accKey, acc, ACC_TTL);
    const n = Object.keys(acc).length;
    const accRevenue = Object.values(acc).reduce((s: number, v: any) => s + v.valor, 0);
    const accDesc    = Object.values(acc).reduce((s: number, v: any) => s + v.desconto, 0);
    const bruto = seedAmt + accRevenue; const descontos = seedDesc + accDesc;
    const revenue = bruto - descontos;
    console.log(`[fat] ${month}: seed=R$${seedAmt} + acc(${n} pedidos, +${added} -${removed} ~${updated})=R$${accRevenue.toFixed(2)} → total=R$${revenue.toFixed(2)}`);
    return { revenue, bruto, descontos };
  } catch (e: any) {
    const accRevenue = Object.values(acc).reduce((s: number, v: any) => s + v.valor, 0);
    const accDesc    = Object.values(acc).reduce((s: number, v: any) => s + v.desconto, 0);
    const bruto = seedAmt + accRevenue; const descontos = seedDesc + accDesc;
    const revenue = bruto - descontos;
    console.warn(`[fat] acumulador ${month}: API falhou (${e.message}), retornando R$${revenue.toFixed(2)}`);
    return { revenue, bruto, descontos };
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');
  if (!PT_KEY || !PT_SECRET) return res.json({ revenue: 0 });

  const now   = new Date();
  const pad   = (n: number) => String(n).padStart(2, '0');
  const since = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
  const until = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate())}`;
  const key   = `ptf-v31:${since}_${until}`;

  // ?force=1 (botão "atualizar"): ignora o cache, mas no máx. 1 consulta à Paytour a cada 20 s
  const forcar = req.query?.force === '1' && !(memCache && Date.now() - memCache.ts < 20_000);
  if (!forcar && memCache && Date.now() - memCache.ts < TOTAL_TTL) return res.json({ revenue: memCache.revenue, bruto: memCache.bruto, descontos: memCache.descontos, since, until });
  const kv = forcar ? null : await kvGet(key);
  if (kv && Date.now() - kv.ts < TOTAL_TTL) { memCache = kv; return res.json({ revenue: kv.revenue, bruto: kv.bruto, descontos: kv.descontos, since, until }); }

  if (inflight) {
    try { const f = await inflight; return res.json({ ...f, since, until }); }
    catch { if (memCache) return res.json({ revenue: memCache.revenue, bruto: memCache.bruto, descontos: memCache.descontos, since, until, stale: true }); }
  }

  inflight = computeRevenue(since, until).finally(() => { inflight = null; });

  try {
    const f     = await inflight;
    if (req.query?.debug === '1') return res.json({ ...f, pagina1: lastDbg });
    const entry = { ...f, ts: Date.now() };
    memCache = entry;
    kvSet(key, entry, Math.floor(TOTAL_TTL / 1000));
    return res.json({ ...f, since, until });
  } catch (err: any) {
    console.error('[fat]', err.message);
    if (memCache) return res.json({ revenue: memCache.revenue, bruto: memCache.bruto, descontos: memCache.descontos, since, until, stale: true });
    return res.status(500).json({ error: String(err) });
  }
}
