const DEFAULT_OCC = { beach: 0, lounges: Array(19).fill(0), prime: 0, parceiros: 0, colaboradores: 0, loungeObs: Array(19).fill(''), loungeData: Array(19).fill(null).map(() => ({ nome:'',telefone:'',canal:'',veiculo:'',parceiro:'',codParceiro:'',obs:'',transferido:false })) };
const clamp = (n: unknown, min: number, max: number) => Math.min(max, Math.max(min, Number(n) || 0));

const KV_URL   = process.env.KV_REST_API_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN;

function uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

function todayBRT(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Recife' });
}

const _cache = new Map<string, { t: number; v: any }>();
const _inv = (key: string) => { _cache.delete(key); };
async function kvGet(key: string, ttlMs = 0) {
  if (!KV_URL || !KV_TOKEN) return null;
  const hit = _cache.get(key);
  if (ttlMs && hit && Date.now() - hit.t < ttlMs) return hit.v;
  let j: any = null; let ultimo = '';
  for (let t = 0; t < 2; t++) {   // tenta 2x; falha do banco vira erro (antes virava "vazio")
    try {
      const r = await fetch(`${KV_URL}/get/${encodeURIComponent(key)}`, { headers: { Authorization: `Bearer ${KV_TOKEN}` } });
      const x = await r.json() as any;
      if (r.ok && !x?.error) { j = x; break; }
      ultimo = `${r.status} ${String(x?.error ?? '').slice(0, 160)}`;
    } catch (e: any) { ultimo = String(e?.message ?? e).slice(0, 160); }
  }
  if (!j) throw new Error(ultimo || 'KV falhou');
  const result = j?.result;
  let v: any = null;
  if (result) { try { v = typeof result === 'string' ? JSON.parse(result) : result; } catch { v = null; } }
  if (ttlMs) _cache.set(key, { t: Date.now(), v });
  return v;
}

async function kvSet(key: string, value: unknown) {
  if (!KV_URL || !KV_TOKEN) return;
  _inv(key);
  await fetch(`${KV_URL}/set/${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KV_TOKEN}`, 'Content-Type': 'text/plain' },
    body: JSON.stringify(value),
  });
}

function emptyInfo() {
  return { nome:'',telefone:'',canal:'',veiculo:'',parceiro:'',codParceiro:'',obs:'',transferido:false };
}

function sanitizeInfo(raw: any) {
  if (!raw || typeof raw !== 'object') return emptyInfo();
  return {
    nome:        String(raw.nome        ?? '').slice(0, 100),
    telefone:    String(raw.telefone    ?? '').slice(0, 30),
    canal:       String(raw.canal       ?? '').slice(0, 50),
    veiculo:     String(raw.veiculo     ?? '').slice(0, 50),
    parceiro:    String(raw.parceiro    ?? '').slice(0, 100),
    codParceiro: String(raw.codParceiro ?? '').slice(0, 50),
    obs:         String(raw.obs         ?? '').slice(0, 500),
    transferido: Boolean(raw.transferido),
    transferidos: clamp(raw.transferidos, 0, 9999),
    chd:         clamp(raw.chd,     0, 9999),
    chdFree:     clamp(raw.chdFree, 0, 9999),
    ctz:         clamp(raw.ctz,     0, 9999),
  };
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  const action = (req.query?.action as string) ?? '';

  // ── HISTÓRICO ────────────────────────────────────────────────────────────────
  if (action === 'historico' && req.method === 'GET') {
    const data = ((req.query?.data as string) || todayBRT()).trim();
    const hist = await kvGet(`historico:lounges:${data}`);
    return res.json({ data, historico: hist ?? null });
  }

  // ── RESERVAS FUTURAS (todas as datas dos próximos N dias, 1 chamada ao KV) ────
  if (action === 'reservas-proximas' && req.method === 'GET') {
    const dias = Math.min(500, Math.max(1, Number(req.query?.dias) || 400));
    const base = new Date(todayBRT() + 'T12:00:00Z');
    const keys: string[] = [];
    for (let i = 1; i <= dias; i++) { const d = new Date(base); d.setUTCDate(d.getUTCDate() + i); keys.push(`reservas:${d.toISOString().slice(0, 10)}`); }
    if (!KV_URL || !KV_TOKEN) return res.json({ reservas: [] });
    const r = await fetch(KV_URL, { method: 'POST', headers: { Authorization: `Bearer ${KV_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(['MGET', ...keys]) });
    const j = await r.json() as any;
    const reservas: any[] = [];
    for (const v of (Array.isArray(j?.result) ? j.result : [])) {
      if (!v) continue;
      try { const arr = typeof v === 'string' ? JSON.parse(v) : v; if (Array.isArray(arr)) reservas.push(...arr); } catch { /* ignora */ }
    }
    return res.json({ reservas });
  }

  // ── RESERVAS ──────────────────────────────────────────────────────────────────
  if (action === 'reservas') {
    const data = ((req.query?.data as string) || todayBRT()).trim();
    const key  = `reservas:${data}`;

    if (req.method === 'GET') {
      const reservas = (await kvGet(key)) ?? [];
      return res.json({ reservas });
    }

    if (req.method === 'POST') {
      const raw = req.body?.reserva;
      if (!raw) return res.status(400).json({ error: 'reserva obrigatória' });
      const reserva = {
        id:        raw.id || uuid(),
        loungeIdx: raw.loungeIdx == null || Number(raw.loungeIdx) < 0 ? -1 : Number(raw.loungeIdx),
        data:      String(raw.data || data).slice(0, 10),
        info:      sanitizeInfo(raw.info),
        status:    String(raw.status || 'reserva'),
        criadaEm:  raw.criadaEm || Date.now(),
      };
      const reservas: any[] = (await kvGet(key)) ?? [];
      // Não permite sobrepor: outro lounge reservado/confirmado na mesma data só depois de cancelar
      if (reserva.loungeIdx >= 0 && (reserva.status === 'reserva' || reserva.status === 'confirmada')) {
        const outra = reservas.find((r: any) => r.id !== reserva.id && r.loungeIdx === reserva.loungeIdx && (r.status === 'reserva' || r.status === 'confirmada'));
        if (outra) return res.status(409).json({ error: 'conflito', existente: { id: outra.id, nome: outra.info?.nome ?? '', loungeIdx: outra.loungeIdx, data: outra.data } });
      }
      const idx = reservas.findIndex((r: any) => r.id === reserva.id);
      if (idx >= 0) reservas[idx] = reserva; else reservas.push(reserva);
      await kvSet(key, reservas);
      return res.json({ ok: true, reserva });
    }

    if (req.method === 'DELETE') {
      const id = (req.query?.id as string ?? '').trim();
      if (!id) return res.status(400).json({ error: 'id obrigatório' });
      const reservas: any[] = (await kvGet(key)) ?? [];
      const updated = reservas.map((r: any) => r.id === id ? { ...r, status: 'cancelada' } : r);
      await kvSet(key, updated);
      return res.json({ ok: true });
    }

    return res.status(405).end();
  }

  // ── ESCALA ────────────────────────────────────────────────────────────────────
  if (action === 'escala-get') {
    const mes = ((req.query?.mes as string) || todayBRT().slice(0, 7)).trim();
    const escala = await kvGet(`escala:${mes}`);
    return res.json({ escala: escala ?? [] });
  }

  if (action === 'escala-save' && req.method === 'POST') {
    const mes    = ((req.query?.mes as string) || todayBRT().slice(0, 7)).trim();
    const garcons = req.body?.garcons;
    if (!Array.isArray(garcons)) return res.status(400).json({ error: 'garcons obrigatório' });
    await kvSet(`escala:${mes}`, garcons);
    return res.json({ ok: true });
  }

  // Histórico de validações do mês (para o relatório de rotatividade por área)
  if (action === 'escala-rotatividade') {
    const mes = ((req.query?.mes as string) || todayBRT().slice(0, 7)).trim();
    if (!/^\d{4}-\d{2}$/.test(mes)) return res.status(400).json({ error: 'mes inválido' });
    const [ano, m] = mes.split('-').map(Number);
    const dias = new Date(ano, m, 0).getDate();
    const datas = Array.from({ length: dias }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`);
    const vals = await Promise.all(datas.map(d => kvGet(`escala-validacao:${d}`)));
    const out = datas
      .map((data, i) => ({ data, v: vals[i] as any }))
      .filter(x => x.v?.validado && Array.isArray(x.v.garcons))
      .map(x => ({ data: x.data, garcons: x.v.garcons }));
    return res.json({ mes, dias: out });
  }

  if (action === 'escala-valida') {
    const data = ((req.query?.data as string) || todayBRT()).trim();
    const key  = `escala-validacao:${data}`;
    if (req.method === 'GET') {
      const val = await kvGet(key);
      return res.json(val ?? { validado: false, garcons: [] });
    }
    if (req.method === 'POST') {
      const payload = { validado: true, garcons: req.body?.garcons ?? [], validadoEm: Date.now() };
      await kvSet(key, payload);
      return res.json({ ok: true, ...payload });
    }
    return res.status(405).end();
  }

  // ── Backup/auditoria da ocupação ─────────────────────────────────────────────
  if (action === 'backup' && req.method === 'GET') {
    return res.json({ backup: await kvGet('ocupacao:backup'), log: (await kvGet('ocupacao:log')) ?? [] });
  }

  // ── OCUPAÇÃO GET ──────────────────────────────────────────────────────────────
  if (req.method === 'GET') {
    try {
      const occ  = (await kvGet('ocupacao', 5000)) ?? DEFAULT_OCC;
      const hoje = todayBRT();
      const reservas = (await kvGet(`reservas:${hoje}`, 5000)) ?? [];
      return res.json({ ...occ, reservasHoje: reservas });
    } catch (e: any) {
      console.error('[ocupacao] KV', e?.message);
      return res.status(503).json({ error: 'kv', detalhe: String(e?.message ?? e) });
    }
  }

  // ── OCUPAÇÃO POST ─────────────────────────────────────────────────────────────
  if (req.method === 'POST') {
    const d   = req.body;
    // Proteção: gravação zerada por cima de dados reais só passa com pedido explícito (botão Zerar)
    const soma = (o: any) => (Number(o?.beach) || 0) + (Number(o?.prime) || 0) + (Number(o?.parceiros) || 0) + (Number(o?.beachCondo) || 0)
      + (Array.isArray(o?.lounges) ? o.lounges.reduce((a: number, b: unknown) => a + (Number(b) || 0), 0) : 0);
    const atual = await kvGet('ocupacao');
    const logEvento = async (tipo: string) => {
      const log = ((await kvGet('ocupacao:log')) as any[]) ?? [];
      log.unshift({ em: new Date().toISOString(), tipo, antes: soma(atual), ip: String(req.headers?.['x-forwarded-for'] ?? '').split(',')[0], ua: String(req.headers?.['user-agent'] ?? '').slice(0, 120) });
      await kvSet('ocupacao:log', log.slice(0, 30));
    };
    if (atual && soma(atual) > 0) await kvSet('ocupacao:backup', { ...atual, backupEm: new Date().toISOString() });
    if (soma(atual) >= 5 && soma(d) === 0) {
      if (!d?.zerar) { await logEvento('bloqueado'); return res.status(409).json({ blocked: true, reason: 'zero por cima de dados' }); }
      const esperada = process.env.ZERAR_SENHA ?? '';
      if (!esperada || String(d?.senha ?? '') !== esperada) { await logEvento('senha-errada'); return res.status(403).json({ error: 'senha incorreta' }); }
      await logEvento('zerado');
    }
    const obs = Array.isArray(d.loungeObs)  ? d.loungeObs  : [];
    const ld  = Array.isArray(d.loungeData) ? d.loungeData : [];
    const data = {
      beach:         clamp(d.beach, 0, 600),
      lounges:       Array(19).fill(0).map((_: unknown, i: number) => clamp((d.lounges as number[])?.[i], 0, 999)),
      prime:         clamp(d.prime, 0, 999),
      parceiros:     clamp(d.parceiros, 0, 999),
      colaboradores: clamp(d.colaboradores, 0, 999),
      loungeObs:     Array(19).fill('').map((_: unknown, i: number) => String(obs[i] ?? '').slice(0, 200)),
      loungeData:    Array(19).fill(null).map((_: unknown, i: number) => sanitizeInfo(ld[i])),
      beachChd:      clamp(d.beachChd,      0, 9999),
      beachChdFree:  clamp(d.beachChdFree,  0, 9999),
      beachCtz:      clamp(d.beachCtz,      0, 9999),
      beachAlmoco:   clamp(d.beachAlmoco,   0, 9999),
      beachCondo:    clamp(d.beachCondo,    0, 9999),
      loungeChd:     clamp(d.loungeChd,     0, 9999),
      loungeChdFree: clamp(d.loungeChdFree, 0, 9999),
      loungeCtz:     clamp(d.loungeCtz,     0, 9999),
    };
    await kvSet('ocupacao', data);
    return res.json(data);
  }

  return res.status(405).end();
}
