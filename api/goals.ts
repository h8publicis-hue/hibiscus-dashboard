// Metas e comunicados do dashboard — compartilhados via KV (todos os PCs veem o mesmo valor).

const KV_URL   = process.env.KV_REST_API_URL   ?? '';
const KV_TOKEN = process.env.KV_REST_API_TOKEN ?? '';
const KV_KEY        = 'dashboard:goals';
const KV_KEY_AVISO  = 'dashboard:aviso';
const TTL_SEC  = 365 * 24 * 3600; // 1 ano

const _cache = new Map<string, { t: number; v: any }>();
const _inv = (key: string) => { _cache.delete(key); };

// Leitura com cache curto (só nos GET) e erro de verdade se o banco falhar (antes virava "vazio")
async function kvGet(key: string, ttlMs = 0) {
  if (!KV_URL || !KV_TOKEN) return null;
  const hit = _cache.get(key);
  if (ttlMs && hit && Date.now() - hit.t < ttlMs) return hit.v;
  let ultimo = '';
  for (let t = 0; t < 2; t++) {
    try {
      const r = await fetch(`${KV_URL}/get/${encodeURIComponent(key)}`, { headers: { Authorization: `Bearer ${KV_TOKEN}` } });
      const j = await r.json() as any;
      if (!r.ok || j?.error) { ultimo = `${r.status} ${String(j?.error ?? '').slice(0, 160)}`; continue; }
      const raw = j?.result;
      const v = !raw ? null : (typeof raw === 'string' ? JSON.parse(raw) : raw);
      if (ttlMs) _cache.set(key, { t: Date.now(), v });
      return v;
    } catch (e: any) { ultimo = String(e?.message ?? e).slice(0, 160); }
  }
  throw new Error(ultimo || 'KV falhou');
}

async function kvSet(key: string, value: unknown) {
  if (!KV_URL || !KV_TOKEN) return;
  _inv(key);
  await fetch(`${KV_URL}/set/${encodeURIComponent(key)}?ex=${TTL_SEC}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KV_TOKEN}`, 'Content-Type': 'text/plain' },
    body: JSON.stringify(value),
  });
}

export default async function handler(req: any, res: any) {
  try { return await tratar(req, res); }
  catch (e: any) {
    console.error('[goals] KV', e?.message);
    res.setHeader('Content-Type', 'application/json');
    return res.status(503).json({ error: 'kv', detalhe: String(e?.message ?? e) });
  }
}

async function tratar(req: any, res: any) {
  const kg = (k: string) => kvGet(k, req.method === 'GET' ? 5000 : 0);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');

  const type = (req.query?.type ?? req.body?.type ?? '') as string;

  // ── Config (senha admin) ────────────────────────────────────────────────────
  if (type === 'config') {
    if (req.method === 'GET') {
      const stored = await kg('dashboard:config');
      if (stored && typeof stored === 'object') { const { quadroPassword: _q, adminPassword: _a, ...resto } = stored as any; return res.json({ config: resto }); }
      return res.json({ config: stored ?? null });
    }
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
      const current = ((await kg('dashboard:config')) ?? {}) as any;
      const senhaAdmin = String(current.adminPassword ?? 'Admin@!$');
      // A senha de administrador nunca sai do servidor: o login e a troca são conferidos aqui
      if (body.acao === 'verificarAdmin') return res.json({ ok: String(body.senha ?? '') === senhaAdmin });
      if (body.adminPassword && String(body.senhaAtual ?? '') !== senhaAdmin) return res.status(401).json({ ok: false, erro: 'Senha atual incorreta' });
      const updated = { ...current };
      if (body.adminPassword) updated.adminPassword = String(body.adminPassword).slice(0, 100);
      await kvSet('dashboard:config', updated);
      return res.json({ ok: true });
    }
  }

  // ── Grade do Modo TV (telas + tempo de cada) ─────────────────────────────────
  if (type === 'tvgrade') {
    if (req.method === 'GET') {
      const stored = await kg('dashboard:tvgrade');
      const rev = (await kg('dashboard:tvrev')) ?? 0;
      return res.json({ grade: stored ?? null, rev });
    }
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
      // refresh=true: só manda as TVs recarregarem (sem alterar a grade)
      if (body.refresh) { await kvSet('dashboard:tvrev', Date.now()); return res.json({ ok: true }); }
      const grade = (Array.isArray(body.grade) ? body.grade : []).slice(0, 20).map((g: any) => ({
        id: String(g?.id ?? '').slice(0, 40),
        ativo: !!g?.ativo,
        segundos: Math.min(600, Math.max(5, Math.round(Number(g?.segundos) || 30))),
        // divide a tela com a próxima ativa: % da largura desta tela (20–80)
        ...(Number(g?.junto) >= 20 && Number(g?.junto) <= 80 ? { junto: Math.round(Number(g.junto)) } : {}),
        ...((Array.isArray(g?.com) ? g.com : g?.com ? [g.com] : []).length
          ? { com: (Array.isArray(g.com) ? g.com : [g.com]).slice(0, 5).map((x: any) => String(x).slice(0, 40)) } : {}),
        ...(Array.isArray(g?.lay) && g.lay.length >= 1 && g.lay.length <= 6 && g.lay.every((r: any) => Number(r?.h) >= 10 && Number(r?.h) <= 100 && Array.isArray(r?.w) && r.w.length >= 1 && r.w.length <= 6 && r.w.every((n: any) => Number(n) >= 10 && Number(n) <= 100))
          ? { lay: g.lay.map((r: any) => ({ h: Math.round(Number(r.h)), w: r.w.map((n: any) => Math.round(Number(n))) })) } : {}),
        ...(Number(g?.zoom) >= 25 && Number(g?.zoom) <= 100 ? { zoom: Math.round(Number(g.zoom)) } : {}),
        ...(Array.isArray(g?.prop) && g.prop.length >= 2 && g.prop.length <= 3 && g.prop.every((n: any) => Number(n) >= 10 && Number(n) <= 80)
          ? { prop: g.prop.map((n: any) => Math.round(Number(n))) } : {}),
        // tela externa: só https
        ...(String(g?.id ?? '').startsWith('ext-') && /^https:\/\//i.test(String(g?.url ?? ''))
          ? { nome: String(g?.nome ?? 'Link externo').slice(0, 60), url: String(g.url).slice(0, 600) } : {}),
      })).filter((g: any) => g.id && (!g.id.startsWith('ext-') || g.url));
      await kvSet('dashboard:tvgrade', grade);
      await kvSet('dashboard:tvrev', Date.now()); // salvar a grade também força as TVs a recarregarem
      return res.json({ ok: true });
    }
  }

  // ── Câmeras do Modo TV (links de visualização do UniFi, com validade) ─────────
  if (type === 'cameras') {
    if (req.method === 'GET') return res.json({ cameras: (await kg('dashboard:cameras')) ?? null });
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
      const cameras = (Array.isArray(body.cameras) ? body.cameras : []).slice(0, 4).map((c: any) => {
        const url = String(c?.url ?? '').trim();
        const expira = String(c?.expira ?? '').trim();
        return {
          nome: String(c?.nome ?? '').slice(0, 40),
          url: /^https:\/\/\S+$/i.test(url) ? url.slice(0, 600) : '',
          ...(expira && !isNaN(new Date(expira).getTime()) ? { expira: expira.slice(0, 40) } : {}),
        };
      });
      await kvSet('dashboard:cameras', cameras);
      await kvSet('dashboard:tvrev', Date.now()); // TVs recarregam com os links novos
      return res.json({ ok: true });
    }
  }

  // ── Revisão do NPS (correções humanas de classificação) ──────────────────────
  if (type === 'npsfix') {
    if (req.method === 'GET') {
      return res.json({ fixes: (await kg('dashboard:nps-fixes')) ?? {} });
    }
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
      const id = String(body.id ?? '').slice(0, 120);
      const cls = body.cls;
      if (!id || !['arretado', 'oxente', 'putz', null].includes(cls)) return res.status(400).json({ error: 'dados inválidos' });
      const fixes = ((await kg('dashboard:nps-fixes')) ?? {}) as Record<string, any>;
      if (cls === null) delete fixes[id];
      else fixes[id] = { cls, em: Date.now() };
      await kvSet('dashboard:nps-fixes', fixes);
      return res.json({ ok: true });
    }
  }

  // ── Comunicados rápidos ──────────────────────────────────────────────────────
  // ── Tags de setor das avaliações ─────────────────────────────────────────────
  if (type === 'tags') {
    if (req.method === 'GET') {
      const stored = await kg('dashboard:sector-tags');
      return res.json({ tags: stored ?? {} });
    }
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
      if (body.tags && typeof body.tags === 'object') {
        await kvSet('dashboard:sector-tags', body.tags);
      }
      return res.json({ ok: true });
    }
  }

  // ── Pedidos de ajuda (botão flutuante) ───────────────────────────────────────
  if (type === 'ajuda') {
    const KEY = 'dashboard:ajuda';
    if (req.method === 'GET') {
      const stored = await kg(KEY);
      return res.json({ pedidos: Array.isArray(stored?.pedidos) ? stored.pedidos : [] });
    }
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
      const stored = await kg(KEY);
      let pedidos: any[] = Array.isArray(stored?.pedidos) ? stored.pedidos : [];
      if (body.acao === 'resolver') {
        pedidos = pedidos.map(p => p.id === body.id ? { ...p, resolvido: !!body.resolvido } : p);
      } else if (body.acao === 'apagar') {
        pedidos = pedidos.filter(p => p.id !== body.id);
      } else {
        const texto = String(body.texto ?? '').trim().slice(0, 300);
        if (!texto) return res.status(400).json({ error: 'vazio' });
        pedidos.unshift({
          id: Date.now().toString(36),
          texto,
          contato: String(body.contato ?? '').trim().slice(0, 80),
          pagina: String(body.pagina ?? '').slice(0, 80),
          em: new Date().toISOString(),
          resolvido: false,
        });
        pedidos = pedidos.slice(0, 100);
      }
      await kvSet(KEY, { pedidos });
      return res.json({ ok: true });
    }
  }

  if (type === 'aviso') {
    if (req.method === 'GET') {
      const stored = await kg(KV_KEY_AVISO);
      const avisos = Array.isArray(stored?.avisos) ? stored.avisos : [];
      return res.json({ avisos });
    }
    if (req.method === 'POST') {
      const body   = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
      const avisos = (Array.isArray(body.avisos) ? body.avisos : [])
        .slice(0, 5)
        .map((a: any) => ({
          text:   String(a.text ?? '').slice(0, 2000),
          active: !!a.active,
          area:   a.area   ?? 'todos',
          layout: a.layout ?? 'compact',
        }));
      await kvSet(KV_KEY_AVISO, { avisos });
      return res.json({ ok: true, avisos });
    }
  }

  // ── Vendas diárias ───────────────────────────────────────────────────────────
  if (type === 'vendas') {
    const months: string[] = [];
    const now = new Date();
    // suporta ?months=2 para buscar mês atual + anterior
    const monthsParam = parseInt(String(req.query?.months ?? '1'), 10) || 1;
    for (let i = 0; i < Math.min(monthsParam, 3); i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }

    if (req.method === 'GET') {
      const results = await Promise.all(months.map(m => kg(`dashboard:vendas:${m}`)));
      const merged: Record<string, unknown> = {};
      for (const r of results.reverse()) {
        if (r && typeof r === 'object') Object.assign(merged, r);
      }
      return res.json({ vendas: merged });
    }

    if (req.method === 'POST') {
      const body  = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
      const entry = body.entry as { date?: string; [k: string]: unknown } | undefined;
      if (!entry?.date) return res.status(400).json({ error: 'entry.date required' });
      const monthKey = `dashboard:vendas:${entry.date.slice(0, 7)}`;
      const existing = (await kg(monthKey)) ?? {};
      const updated  = { ...existing, [entry.date]: entry };
      await kvSet(monthKey, updated);
      return res.json({ ok: true });
    }
  }

  // ── Escalas de trabalho ──────────────────────────────────────────────────────
  if (type === 'escala') {
    const KV_ESCALAS = 'dashboard:escalas';

    if (req.method === 'GET') {
      const token = req.query?.token as string | undefined;
      const escalas: any[] = (await kg(KV_ESCALAS)) ?? [];
      if (token) {
        const found = escalas.find((e: any) => e.token === token);
        if (!found) return res.status(404).json({ error: 'Escala não encontrada' });
        return res.json({ escala: found });
      }
      return res.json({ escalas: escalas.map((e: any) => ({ id: e.id, mes: e.mes, token: e.token, uploadedAt: e.uploadedAt, setores: (e.sheets ?? []).map((s: any) => s.setor) })) });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
      const { mes, sheets } = body;
      if (!mes || !Array.isArray(sheets)) return res.status(400).json({ error: 'mes e sheets obrigatórios' });
      const id = 'e_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      const token = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
      const nova = { id, mes, token, sheets, uploadedAt: new Date().toISOString() };
      const existentes: any[] = (await kg(KV_ESCALAS)) ?? [];
      await kvSet(KV_ESCALAS, [nova, ...existentes].slice(0, 8));
      return res.json({ ok: true, id, token });
    }

    if (req.method === 'DELETE') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
      const { id } = body;
      if (!id) return res.status(400).json({ error: 'id obrigatório' });
      const existentes: any[] = (await kg(KV_ESCALAS)) ?? [];
      await kvSet(KV_ESCALAS, existentes.filter((e: any) => e.id !== id));
      return res.json({ ok: true });
    }
  }

  // ── Previsão de ocupação (calendário preenchido à mão) ───────────────────────
  if (type === 'previsao') {
    if (req.method === 'GET') {
      const stored = await kg('dashboard:previsao');
      return res.json({ previsao: stored ?? null });
    }
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
      const cfg = ((await kg('dashboard:config')) ?? {}) as any;
      const senhaQuadro = String(cfg.quadroPassword ?? cfg.adminPassword ?? 'Admin@!$');
      if (String(body.senha ?? '') !== senhaQuadro) return res.status(401).json({ ok: false, erro: 'Senha incorreta' });
      const CANAIS = ['paytour', 'luck', 'navio', 'diretoria', 'agenda'];
      const n = (v: unknown) => Math.min(99999, Math.max(0, Math.round(Number(v) || 0)));
      const dias: Record<string, any> = {};
      for (const [k, v] of Object.entries((body.previsao?.dias ?? {}) as Record<string, any>).slice(0, 800)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
        const limpa = (src: any) => {
          const out: Record<string, any> = {};
          for (const c of CANAIS) {
            const x = src?.[c] ?? {};
            const item = { beach: n(x.beach), loungeQtd: n(x.loungeQtd), loungePessoas: n(x.loungePessoas) };
            if (item.beach || item.loungeQtd || item.loungePessoas) out[c] = item;
          }
          return out;
        };
        const canais = limpa(v?.canais);
        const hmec = limpa(v?.hmec);
        const obs = String(v?.obs ?? '').slice(0, 200);
        if (Object.keys(canais).length || Object.keys(hmec).length || obs) dias[k] = { canais, hmec, obs };
      }
      const clean = { dias, atualizadoEm: Date.now() };
      await kvSet('dashboard:previsao', clean);
      return res.json({ ok: true, previsao: clean });
    }
  }

  // ── Quadro de Avisos (calendário, importante, KPIs, tarifas) ─────────────────
  if (type === 'quadro') {
    if (req.method === 'GET') {
      const stored = await kg('dashboard:quadro');
      return res.json({ quadro: stored ?? null });
    }
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
      // Senha do Quadro: a própria (quadroPassword) ou, se ainda não definida, a senha de administrador
      const cfg = ((await kg('dashboard:config')) ?? {}) as any;
      const senhaQuadro = String(cfg.quadroPassword ?? cfg.adminPassword ?? 'Admin@!$');
      if (String(body.senha ?? '') !== senhaQuadro) return res.status(401).json({ ok: false, erro: 'Senha incorreta' });
      if (body.acao === 'login') return res.json({ ok: true });
      if (body.acao === 'definirSenha') {
        const nova = String(body.nova ?? '').slice(0, 100);
        if (nova.length < 4) return res.status(400).json({ ok: false, erro: 'Mínimo de 4 caracteres' });
        await kvSet('dashboard:config', { ...cfg, quadroPassword: nova });
        return res.json({ ok: true });
      }
      const q = body.quadro ?? {};
      const s = (v: unknown, n: number) => String(v ?? '').slice(0, n);
      const num = (v: unknown) => Math.max(0, Number(v) || 0);
      const dias: Record<string, any[]> = {};
      for (const [k, v] of Object.entries(q.dias ?? {}).slice(0, 400)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !Array.isArray(v)) continue;
        const notas = (v as any[]).slice(0, 8)
          .map(n => ({ id: s(n?.id, 40), texto: s(n?.texto, 200), cor: s(n?.cor, 12) || 'neutro' }))
          .filter(n => n.texto);
        if (notas.length) dias[k] = notas;
      }
      const clean = {
        dias,
        importante: (Array.isArray(q.importante) ? q.importante : []).slice(0, 12)
          .map((i: any) => ({ id: s(i?.id, 40), texto: s(i?.texto, 400) })).filter((i: any) => i.texto),
        feriados: (Array.isArray(q.feriados) ? q.feriados : []).slice(0, 60)
          .map((f: any) => ({ id: s(f?.id, 40), data: s(f?.data, 10), nome: s(f?.nome, 40), anual: !!f?.anual }))
          .filter((f: any) => /^\d{4}-\d{2}-\d{2}$/.test(f.data) && f.nome),
        kpis: (Array.isArray(q.kpis) ? q.kpis : []).slice(0, 4).map((b: any) => ({
          nome: s(b?.nome, 40),
          linhas: (Array.isArray(b?.linhas) ? b.linhas : []).slice(0, 12).map((l: any) => ({
            nome: s(l?.nome, 40), semanal: num(l?.semanal), mes: num(l?.mes), meta: num(l?.meta),
          })).filter((l: any) => l.nome),
        })),
        tarifas: (Array.isArray(q.tarifas) ? q.tarifas : []).slice(0, 40).map((g: any) => ({
          nome: s(g?.nome, 50), de: s(g?.de, 10), ate: s(g?.ate, 10), casa: g?.casa === 'hmec' ? 'hmec' : g?.casa === 'hbc' ? 'hbc' : undefined,
          itens: (Array.isArray(g?.itens) ? g.itens : []).slice(0, 24)
            .map((i: any) => ({ nome: s(i?.nome, 40), cartao: s(i?.cartao, 12), pix: s(i?.pix, 12) }))
            .filter((i: any) => i.nome),
        })),
        mercado: Array.isArray(q.mercado?.concorrentes) ? {
          atualizadoEm: s(q.mercado.atualizadoEm, 20),
          concorrentes: q.mercado.concorrentes.slice(0, 40)
            .map((c: any) => ({ nome: s(c?.nome, 40), valor: s(c?.valor, 8) })).filter((c: any) => c.nome),
        } : undefined,
        atualizadoEm: Date.now(),
      };
      await kvSet('dashboard:quadro', clean);
      return res.json({ ok: true, quadro: clean });
    }
  }

  // ── Metas ────────────────────────────────────────────────────────────────────
  if (req.method === 'GET') {
    const goals = await kg(KV_KEY);
    return res.json({ goals: goals ?? null });
  }

  if (req.method === 'POST') {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
    await kvSet(KV_KEY, body);
    return res.json({ ok: true, goals: body });
  }

  return res.status(405).end();
}
