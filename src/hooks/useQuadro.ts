import { useCallback, useEffect, useState } from 'react';

export type CorNota = 'neutro' | 'folga' | 'evento' | 'alerta' | 'aviso';
export interface NotaDia { id: string; texto: string; cor: CorNota }
export interface Importante { id: string; texto: string }
export interface LinhaKpi { nome: string; semanal: number; mes: number; meta: number }
export interface BlocoKpi { nome: string; linhas: LinhaKpi[] }
export interface ItemTarifa { nome: string; cartao: string; pix: string }
export interface GrupoTarifa { nome: string; de: string; ate: string; itens: ItemTarifa[] }
export interface FeriadoManual { id: string; data: string; nome: string; anual: boolean }
export interface Quadro {
  dias: Record<string, NotaDia[]>;
  feriados: FeriadoManual[];
  importante: Importante[];
  kpis: BlocoKpi[];
  tarifas: GrupoTarifa[];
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
