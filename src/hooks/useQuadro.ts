import { useCallback, useEffect, useState } from 'react';

export type CorNota = 'neutro' | 'folga' | 'evento' | 'alerta' | 'aviso';
export interface NotaDia { id: string; texto: string; cor: CorNota }
export interface Importante { id: string; texto: string }
export interface LinhaKpi { nome: string; semanal: number; mes: number; meta: number }
export interface BlocoKpi { nome: string; linhas: LinhaKpi[] }
export interface FaixaTarifa { de: string; ate: string; valores: string[] }
export interface GrupoTarifa { nome: string; colunas: string[]; faixas: FaixaTarifa[] }
export interface Quadro {
  dias: Record<string, NotaDia[]>;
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
  importante: [],
  kpis: [
    { nome: 'Hibiscus', linhas: ['Paytour', 'Foto / Vídeos', 'Passeios', 'Massagens', 'Lounge'].map(nome => ({ nome, semanal: 0, mes: 0, meta: 0 })) },
    { nome: 'Mar e Cia', linhas: [{ nome: 'Paytour', semanal: 0, mes: 0, meta: 0 }] },
  ],
  tarifas: [
    { nome: 'Tarifa · Hibiscus', colunas: ['Day use', 'Lounge'], faixas: [] },
    { nome: 'Tarifa · Mar e Cia', colunas: ['Valor 1', 'Valor 2'], faixas: [] },
  ],
};

const LS_KEY = 'hibiscus_quadro_v1';

function normaliza(q: any): Quadro {
  return {
    dias: q?.dias && typeof q.dias === 'object' ? q.dias : {},
    importante: Array.isArray(q?.importante) ? q.importante : [],
    kpis: Array.isArray(q?.kpis) && q.kpis.length ? q.kpis : QUADRO_VAZIO.kpis,
    tarifas: Array.isArray(q?.tarifas) && q.tarifas.length ? q.tarifas : QUADRO_VAZIO.tarifas,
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
        body: JSON.stringify({ quadro: next }),
      });
      return r.ok;
    } catch { return false; } finally { setSaving(false); }
  };

  return { quadro, saving, salvar };
}
