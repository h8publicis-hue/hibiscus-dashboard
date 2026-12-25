import { useState, useEffect, useCallback, useRef } from 'react';
import { OccupancyState, SPACE_CONFIGS, LOUNGE_INFO_EMPTY } from '../types';

const DEFAULT_STATE: OccupancyState = {
  beach: 0,
  lounges: Array(SPACE_CONFIGS.lounge.count).fill(0),
  prime: 0,
  parceiros: 0,
  colaboradores: 0,
  loungeObs: Array(SPACE_CONFIGS.lounge.count).fill(''),
  loungeData: Array(SPACE_CONFIGS.lounge.count).fill(null).map(() => ({ ...LOUNGE_INFO_EMPTY })),
  beachChdFree: 0, beachChd: 0,
  beachCtz:     0,
  beachAlmoco:  0,
  beachCondo:   0,
  loungeChdFree: 0, loungeChd: 0,
  loungeCtz:     0,
};

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

// Devolve null se a leitura falhar: nunca inventa um estado zerado (evita salvar zeros por cima dos dados reais)
async function fetchOcc(): Promise<OccupancyState | null> {
  try {
    const r = await fetch('/api/ocupacao');
    if (!r.ok) throw new Error();
    const d = await r.json() as Partial<OccupancyState>;
    return {
      beach:         clamp(d.beach ?? 0, 0, 600),
      lounges:       Array(SPACE_CONFIGS.lounge.count).fill(0).map((_, i) => clamp(d.lounges?.[i] ?? 0, 0, 999)),
      prime:         clamp(d.prime ?? 0, 0, 999),
      parceiros:     clamp(d.parceiros ?? 0, 0, 999),
      colaboradores: clamp(d.colaboradores ?? 0, 0, 999),
      loungeObs:     Array(SPACE_CONFIGS.lounge.count).fill('').map((_, i) => d.loungeObs?.[i] ?? ''),
      loungeData:    Array(SPACE_CONFIGS.lounge.count).fill(null).map((_, i) => d.loungeData?.[i] ?? { ...LOUNGE_INFO_EMPTY }),
      reservasHoje:  Array.isArray((d as any).reservasHoje) ? (d as any).reservasHoje : [],
      beachChdFree:  d.beachChdFree  ?? 0,
      beachChd:      d.beachChd      ?? 0,
      beachCtz:      d.beachCtz      ?? 0,
      beachAlmoco:   d.beachAlmoco   ?? 0,
      beachCondo:    d.beachCondo    ?? 0,
      loungeChdFree: d.loungeChdFree ?? 0,
      loungeChd:     d.loungeChd     ?? 0,
      loungeCtz:     d.loungeCtz     ?? 0,
    };
  } catch {
    return null;
  }
}

async function saveOcc(state: OccupancyState, zerar = false): Promise<void> {
  try {
    await fetch('/api/ocupacao', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...state, zerar }),
    });
  } catch { /* ignore */ }
}

export interface OccupancyActions {
  setBeach: (n: number) => void;
  setLounge: (idx: number, n: number) => void;
  setLoungeObs: (idx: number, text: string) => void;
  setPrime: (n: number) => void;
  setParceiros: (n: number) => void;
  setColaboradores: (n: number) => void;
  resetSilent: () => void;
  reset: () => void;
}

export function useOccupancy(): [OccupancyState, OccupancyActions] {
  const [state, setState] = useState<OccupancyState>({ ...DEFAULT_STATE, lounges: Array(SPACE_CONFIGS.lounge.count).fill(0) });
  const carregado = useRef(false);

  // Carrega do servidor na montagem e polling a cada 30s
  useEffect(() => {
    let cancelled = false;
    const load = () => fetchOcc().then(d => { if (!cancelled && d) { carregado.current = true; setState(d); } });
    load();
    const id = setInterval(load, 30_000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  const update = useCallback((next: OccupancyState, zerar = false) => {
    setState(next);
    if (!carregado.current) return; // nunca leu do servidor: não grava (evita sobrescrever com zeros)
    saveOcc(next, zerar);
  }, []);

  const actions: OccupancyActions = {
    setBeach:     (n) => update({ ...state, beach: clamp(n, 0, 600) }),
    setLounge:    (idx, n) => {
      const lounges = [...state.lounges];
      lounges[idx] = clamp(n, 0, 10);
      update({ ...state, lounges });
    },
    setLoungeObs: (idx, text) => {
      const loungeObs = [...(state.loungeObs ?? Array(SPACE_CONFIGS.lounge.count).fill(''))];
      loungeObs[idx] = text.slice(0, 200);
      update({ ...state, loungeObs });
    },
    setPrime:     (n) => update({ ...state, prime: clamp(n, 0, 10) }),
    setParceiros:     (n) => update({ ...state, parceiros: clamp(n, 0, 999) }),
    setColaboradores: (n) => update({ ...state, colaboradores: clamp(n, 0, 999) }),
    resetSilent: () => {
      const emptyData = Array(SPACE_CONFIGS.lounge.count).fill(null).map(() => ({ ...LOUNGE_INFO_EMPTY }));
      update({ beach: 0, lounges: Array(SPACE_CONFIGS.lounge.count).fill(0), prime: 0, parceiros: 0, colaboradores: state.colaboradores, loungeObs: Array(SPACE_CONFIGS.lounge.count).fill(''), loungeData: emptyData, beachChdFree: 0, beachChd: 0, beachCtz: 0, beachAlmoco: 0, beachCondo: 0, loungeChdFree: 0, loungeChd: 0, loungeCtz: 0 }, true);
    },
    reset: async () => {
      if (window.confirm('Zerar todos os contadores de ocupação?')) {
        await fetch('/api/fluxo-snapshot', { method: 'POST' }).catch(() => {});
        const emptyData = Array(SPACE_CONFIGS.lounge.count).fill(null).map(() => ({ ...LOUNGE_INFO_EMPTY }));
        update({ beach: 0, lounges: Array(SPACE_CONFIGS.lounge.count).fill(0), prime: 0, parceiros: 0, colaboradores: 0, loungeObs: Array(SPACE_CONFIGS.lounge.count).fill(''), loungeData: emptyData, beachChdFree: 0, beachChd: 0, beachCtz: 0, beachAlmoco: 0, beachCondo: 0, loungeChdFree: 0, loungeChd: 0, loungeCtz: 0 }, true);
      }
    },
  };

  return [state, actions];
}
