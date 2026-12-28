import { useCallback, useEffect, useState } from 'react';

export type CorNota = 'neutro' | 'folga' | 'evento' | 'alerta' | 'aviso';
export interface NotaDia { id: string; texto: string; cor: CorNota }
export interface Importante { id: string; texto: string }
export interface LinhaKpi { nome: string; semanal: number; mes: number; meta: number }
export interface BlocoKpi { nome: string; linhas: LinhaKpi[] }
export interface ItemTarifa { nome: string; cartao: string; pix: string }
export interface GrupoTarifa { nome: string; de: string; ate: string; itens: ItemTarifa[]; casa?: 'hbc' | 'hmec' }

// ── Tarifas por período ──────────────────────────────────────────────────────
export const casaDaTarifa = (g: GrupoTarifa): 'hbc' | 'hmec' => g.casa ?? (/mar\s*(e|&)\s*cia/i.test(g.nome) ? 'hmec' : 'hbc');

// "dd/mm/aaaa" ou "dd/mm" (sem ano: usa o ano da outra ponta ou o de hoje) → "aaaa-mm-dd"
function paraIso(txt: string, anoPadrao: number): string | null {
  const m = txt.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (!m) return null;
  const ano = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : anoPadrao;
  return `${ano}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}
export function periodoTarifa(g: GrupoTarifa, hoje: string): { de: string | null; ate: string | null } {
  const anoHoje = Number(hoje.slice(0, 4));
  const anoDe = (g.de.match(/\/(\d{4})$/)?.[1]) ? Number(g.de.match(/\/(\d{4})$/)![1]) : null;
  const anoAte = (g.ate.match(/\/(\d{4})$/)?.[1]) ? Number(g.ate.match(/\/(\d{4})$/)![1]) : null;
  const de = g.de ? paraIso(g.de, anoAte ?? anoHoje) : null;
  let ate = g.ate ? paraIso(g.ate, anoDe ?? (de ? Number(de.slice(0, 4)) : anoHoje)) : null;
  if (de && ate && ate < de && !anoAte) ate = `${Number(ate.slice(0, 4)) + 1}${ate.slice(4)}`;
  return { de, ate };
}
export const tarifaVigente = (g: GrupoTarifa, hoje: string) => {
  const { de, ate } = periodoTarifa(g, hoje);
  if (!de && !ate) return false;
  return (!de || de <= hoje) && (!ate || hoje <= ate);
};
// Para cada casa: o período vigente hoje (se houver mais de um, o mais curto, que é o mais específico,
// como um feriado dentro da tarifa base); sem período vigente: tarifas sem datas; depois a próxima; depois a última.
export function tarifasVisiveis(tarifas: GrupoTarifa[], hoje: string): GrupoTarifa[] {
  const out: GrupoTarifa[] = [];
  const dias = (g: GrupoTarifa) => { const { de, ate } = periodoTarifa(g, hoje); return de && ate ? (Date.parse(ate) - Date.parse(de)) : Infinity; };
  for (const casa of ['hbc', 'hmec'] as const) {
    const da = tarifas.filter(g => casaDaTarifa(g) === casa);
    const vig = da.filter(g => tarifaVigente(g, hoje)).sort((a, b) => dias(a) - dias(b));
    if (vig.length) { out.push(vig[0]); continue; }
    const semData = da.filter(g => !g.de && !g.ate);
    if (semData.length) { out.push(...semData); continue; }
    const comData = da.map(g => ({ g, ...periodoTarifa(g, hoje) }));
    const proxima = comData.filter(x => x.de && x.de > hoje).sort((a, b) => a.de!.localeCompare(b.de!))[0];
    const ultima = comData.filter(x => x.ate && x.ate < hoje).sort((a, b) => b.ate!.localeCompare(a.ate!))[0];
    const esc = proxima ?? ultima;
    if (esc) out.push(esc.g);
  }
  return out;
}
export interface Concorrente { nome: string; valor: string }
export interface MercadoDados { atualizadoEm: string; concorrentes: Concorrente[] }
export const MERCADO_PADRAO: MercadoDados = {
  atualizadoEm: 'dez/2026',
  concorrentes: [
    ['Praero Barra de São Miguel', '200'], ['Praero Ipioca', '150'], ['Vivari', '120'], ['Guarda Rios', '120'],
    ['Lontra', '120'], ['Capitão Nikolas', '100'], ['Milagres do Toque', '100'], ['Corais', '80'],
    ['Sonhos dos Milagres', '70'], ['Sonho Verde (Reverte)', '50'], ['Anauê', '50'], ['Milagre do Porto', '50'],
  ].map(([nome, valor]) => ({ nome, valor })),
};
export interface FeriadoManual { id: string; data: string; nome: string; anual: boolean }
export interface Quadro {
  dias: Record<string, NotaDia[]>;
  feriados: FeriadoManual[];
  importante: Importante[];
  kpis: BlocoKpi[];
  tarifas: GrupoTarifa[];
  mercado?: MercadoDados;
  atualizadoEm?: number;
}

export const CORES_NOTA: { id: CorNota; label: string }[] = [
  { id: 'neutro', label: 'Geral' },
  { id: 'folga',  label: 'Folga' },
  { id: 'evento', label: 'Evento' },
  { id: 'alerta', label: 'Atenção' },
  { id: 'aviso',  label: 'Lembrete' },
];

export const QUADRO_VAZIO: Quadro = {
  dias: {},
  feriados: [],
  importante: [],
  kpis: [
    { nome: 'Hibiscus', linhas: ['Paytour', 'Foto / Vídeos', 'Passeios', 'Massagens', 'Lounge'].map(nome => ({ nome, semanal: 0, mes: 0, meta: 0 })) },
    { nome: 'Mar e Cia', linhas: [{ nome: 'Paytour', semanal: 0, mes: 0, meta: 0 }] },
  ],
  tarifas: [
    { nome: 'Tarifa · Hibiscus', de: '', ate: '', itens: ['Day use', 'Lounge', 'Lancha', 'Caiaque', 'Massagem 20 min', 'Massagem 30 min', 'Massagem 40 min', 'Massagem 60 min'].map(nome => ({ nome, cartao: '', pix: '' })) },
    { nome: 'Tarifa · Mar e Cia', de: '', ate: '', itens: ['Day use', 'Lounge', 'Carro quebrado', 'Piscinas naturais'].map(nome => ({ nome, cartao: '', pix: '' })) },
  ],
};

const LS_KEY = 'hibiscus_quadro_v1';

function normaliza(q: any): Quadro {
  return {
    dias: q?.dias && typeof q.dias === 'object' ? q.dias : {},
    feriados: Array.isArray(q?.feriados) ? q.feriados : [],
    importante: Array.isArray(q?.importante) ? q.importante : [],
    kpis: Array.isArray(q?.kpis) && q.kpis.length ? q.kpis : QUADRO_VAZIO.kpis,
    tarifas: Array.isArray(q?.tarifas) && q.tarifas.length && q.tarifas.every((g: any) => Array.isArray(g?.itens)) ? q.tarifas : QUADRO_VAZIO.tarifas,
    mercado: Array.isArray(q?.mercado?.concorrentes) ? {
      atualizadoEm: String(q.mercado.atualizadoEm ?? ''),
      concorrentes: q.mercado.concorrentes.map((c: any) => ({ nome: String(c?.nome ?? ''), valor: String(c?.valor ?? '') })),
    } : undefined,
    atualizadoEm: q?.atualizadoEm,
  };
}

// refreshMs = 0 desativa o polling (usado na edição, para não sobrescrever o que está sendo digitado)
export function useQuadro(refreshMs = 30_000) {
  const [quadro, setQuadro] = useState<Quadro>(() => {
    try { const r = localStorage.getItem(LS_KEY); return r ? normaliza(JSON.parse(r)) : QUADRO_VAZIO; } catch { return QUADRO_VAZIO; }
  });
  const [saving, setSaving] = useState(false);

  const carregar = useCallback(() =>
    fetch('/api/goals?type=quadro', { cache: 'no-store' })
      .then(r => r.json())
      .then((j: any) => {
        if (!j?.quadro) return;
        const q = normaliza(j.quadro);
        setQuadro(q);
        try { localStorage.setItem(LS_KEY, JSON.stringify(q)); } catch { /* */ }
      })
      .catch(() => { /* usa cache local */ }), []);

  useEffect(() => {
    carregar();
    if (!refreshMs) return;
    const id = setInterval(carregar, refreshMs);
    return () => clearInterval(id);
  }, [carregar, refreshMs]);

  const salvar = async (next: Quadro): Promise<boolean> => {
    setSaving(true);
    setQuadro(next);
    try { localStorage.setItem(LS_KEY, JSON.stringify(next)); } catch { /* */ }
    try {
      const r = await fetch('/api/goals?type=quadro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quadro: next, senha: (() => { try { return sessionStorage.getItem('hibiscus_quadro_senha') ?? ''; } catch { return ''; } })() }),
      });
      return r.ok;
    } catch { return false; } finally { setSaving(false); }
  };

  return { quadro, saving, salvar };
}
