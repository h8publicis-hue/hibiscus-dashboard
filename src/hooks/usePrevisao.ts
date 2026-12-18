import { useCallback, useEffect, useState } from 'react';

export const CANAIS_PREVISAO = [
  { id: 'paytour',   nome: 'Paytour' },
  { id: 'luck',      nome: 'Luck receptivo' },
  { id: 'navio',     nome: 'Navio' },
  { id: 'diretoria', nome: 'Diretoria' },
  { id: 'agenda',    nome: 'Agenda comercial' },
] as const;
export type CanalId = (typeof CANAIS_PREVISAO)[number]['id'];
export interface QtdCanal { beach: number; loungeQtd: number; loungePessoas: number }
export type CanaisDia = Partial<Record<CanalId, QtdCanal>>;
export type Casa = 'hbc' | 'hmec';
export const CASAS: { id: Casa; sigla: string; nome: string }[] = [
  { id: 'hbc',  sigla: 'HBC',  nome: 'Hibiscus Beach Club' },
  { id: 'hmec', sigla: 'HMEC', nome: 'Hibiscus Mar e Cia' },
];
// `canais` = HBC (formato original, mantém dados já salvos); `hmec` = Mar e Cia
export interface DiaPrevisao { canais: CanaisDia; hmec?: CanaisDia; obs: string }
export const canaisDa = (d: DiaPrevisao | undefined, casa: Casa): CanaisDia => (casa === 'hbc' ? d?.canais : d?.hmec) ?? {};
export interface Previsao { dias: Record<string, DiaPrevisao> }

// Capacidade do HBC (o HMEC ainda não tem capacidade definida: aparece só em números)
// Limite diário de pessoas do canal Paytour (pode-se lançar mais; o excedente aparece em vermelho)
export const PAYTOUR_MAX = 50;
export function paytourPessoas(d: DiaPrevisao | undefined, casa: Casa): number {
  const q = canaisDa(d, casa).paytour;
  return q ? (q.beach || 0) + (q.loungePessoas || 0) : 0;
}

export const CAPACIDADE = { beach: 600, lounges: 16, total: 600 };
// Ocupação total de uma casa = pessoas no Beach + pessoas nos lounges (limite de 600 por casa)
export function ocupacaoCasa(d: DiaPrevisao | undefined, casa: Casa) {
  const t = totaisDia(d, casa);
  const total = t.beach + t.loungePessoas;
  return { ...t, total, disponivel: CAPACIDADE.total - total, pct: Math.round((total / CAPACIDADE.total) * 100) };
}

export function totaisDia(d: DiaPrevisao | undefined, casa: Casa = 'hbc') {
  let beach = 0, loungeQtd = 0, loungePessoas = 0;
  for (const q of Object.values(canaisDa(d, casa))) { if (!q) continue; beach += q.beach; loungeQtd += q.loungeQtd; loungePessoas += q.loungePessoas; }
  return { beach, loungeQtd, loungePessoas };
}

const LS_KEY = 'hibiscus_previsao_v1';
const VAZIA: Previsao = { dias: {} };

export function usePrevisao(refreshMs = 60_000) {
  const [previsao, setPrevisao] = useState<Previsao>(() => { try { const r = localStorage.getItem(LS_KEY); return r ? JSON.parse(r) : VAZIA; } catch { return VAZIA; } });
  const [saving, setSaving] = useState(false);

  const carregar = useCallback(() =>
    fetch('/api/goals?type=previsao', { cache: 'no-store' }).then(r => r.json()).then((j: any) => {
      if (!j?.previsao) return;
      setPrevisao({ dias: j.previsao.dias ?? {} });
      try { localStorage.setItem(LS_KEY, JSON.stringify(j.previsao)); } catch { /* */ }
    }).catch(() => { /* usa o cache local */ }), []);

  useEffect(() => {
    carregar();
    if (!refreshMs) return;
    const id = setInterval(carregar, refreshMs);
    return () => clearInterval(id);
  }, [carregar, refreshMs]);

  const salvar = async (next: Previsao): Promise<boolean> => {
    setSaving(true);
    setPrevisao(next);
    try {
      const senha = (() => { try { return sessionStorage.getItem('hibiscus_quadro_senha') ?? ''; } catch { return ''; } })();
      const r = await fetch('/api/goals?type=previsao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ previsao: next, senha }) });
      if (r.ok) { try { localStorage.setItem(LS_KEY, JSON.stringify(next)); } catch { /* */ } }
      return r.ok;
    } catch { return false; } finally { setSaving(false); }
  };

  return { previsao, saving, salvar };
}
