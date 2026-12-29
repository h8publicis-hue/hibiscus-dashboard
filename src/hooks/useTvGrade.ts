import { useEffect, useState } from 'react';

export interface TelaTv { id: string; nome: string; desc: string; src: string; }
export interface ItemGrade { id: string; ativo: boolean; segundos: number; nome?: string; url?: string; junto?: number; com?: string | string[]; prop?: number[]; zoom?: number; lay?: LinhaLay[]; }

// Layout em grade: linhas (altura %) e, em cada linha, as larguras (%) das telas, na ordem em que foram escolhidas
export interface LinhaLay { h: number; w: number[]; }

// Parceiros da divisão (até 2) — aceita o formato antigo (um id só)
export const parceirosDe = (g: ItemGrade): string[] => (Array.isArray(g.com) ? g.com : g.com ? [g.com] : []).slice(0, 5);
// Larguras (%) das telas do grupo (a própria + parceiros); se a proporção salva não serve, divide igual
export function larguras(g: ItemGrade, n: number): number[] {
  if (g.prop && g.prop.length === n && Math.abs(g.prop.reduce((a, b) => a + b, 0) - 100) < 2) return g.prop;
  if (n === 2 && g.junto) return [g.junto, 100 - g.junto];
  return Array.from({ length: n }, (_, i) => (i === 0 ? 100 - Math.floor(100 / n) * (n - 1) : Math.floor(100 / n)));
}

export const ehExterna = (g: { id: string }) => g.id.startsWith('ext-');

// Tela (nome/desc/src) de um item da grade: fixa da lista ou link externo cadastrado
export function telaDoItem(g: ItemGrade): TelaTv | undefined {
  if (ehExterna(g)) return g.url ? { id: g.id, nome: g.nome || 'Link externo', desc: g.url, src: g.url } : undefined;
  return TELAS_TV.find(t => t.id === g.id);
}

// Telas disponíveis para a grade do Modo TV
export const TELAS_TV: TelaTv[] = [
  { id: 'overview', nome: 'Visão Geral',     desc: 'Painel completo (quiosque)',      src: '/?kiosk' },
  { id: 'mapa',     nome: 'Mapa Beach · KDS', desc: 'Mapa de mesas em tela cheia',     src: '/mapa-kds' },
  { id: 'cozinha',  nome: 'Painel Cozinha',   desc: 'Ocupação para a cozinha',         src: '/cozinha' },
  { id: 'ocupacao', nome: 'Mapa de Ocupação', desc: 'Mesas e lounges (somente leitura)', src: '/mapa-ocupacao?t=@Hibiscus' },
  { id: 'quadro',   nome: 'Quadro de Avisos', desc: 'Calendário, avisos, KPIs e tarifas', src: '/quadro-tv' },
  { id: 'previsao', nome: 'Previsão de Ocupação', desc: 'Calendário de ocupação HBC e HMEC', src: '/previsao' },
  { id: 'cameras', nome: 'Câmeras', desc: 'Faixa fixa à direita com as 2 câmeras, o tempo todo', src: '/cameras' },
];

export const GRADE_PADRAO: ItemGrade[] = TELAS_TV.map(t => ({ id: t.id, ativo: t.id === 'overview', segundos: 60 }));

// Completa/ordena a grade salva com as telas conhecidas (telas novas entram desativadas no fim)
export function normalizarGrade(salva: ItemGrade[] | null | undefined): ItemGrade[] {
  if (!salva || salva.length === 0) return GRADE_PADRAO;
  const conhecidas = salva.filter(g => TELAS_TV.some(t => t.id === g.id) || (ehExterna(g) && !!g.url));
  const faltantes = TELAS_TV.filter(t => !conhecidas.some(g => g.id === t.id)).map(t => ({ id: t.id, ativo: false, segundos: 30 }));
  return [...conhecidas, ...faltantes];
}

export async function fetchGradeTv(): Promise<ItemGrade[]> {
  try {
    const r = await fetch('/api/goals?type=tvgrade', { cache: 'no-store' });
    const { grade } = await r.json();
    return normalizarGrade(grade);
  } catch { return GRADE_PADRAO; }
}

// Revisão para forçar recarga das TVs (muda a cada "Salvar grade" ou "Atualizar TVs agora")
export async function fetchRevTv(): Promise<number | null> {
  try {
    const r = await fetch('/api/goals?type=tvgrade', { cache: 'no-store' });
    const { rev } = await r.json();
    return typeof rev === 'number' ? rev : 0;
  } catch { return null; }
}

export async function atualizarTvs(): Promise<boolean> {
  try {
    const r = await fetch('/api/goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'tvgrade', refresh: true }),
    });
    return r.ok;
  } catch { return false; }
}

export async function saveGradeTv(grade: ItemGrade[]): Promise<boolean> {
  try {
    const r = await fetch('/api/goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'tvgrade', grade }),
    });
    return r.ok;
  } catch { return false; }
}

export function useGradeTv() {
  const [grade, setGrade] = useState<ItemGrade[] | null>(null);
  useEffect(() => { fetchGradeTv().then(setGrade); }, []);
  return [grade, setGrade] as const;
}

const alt = (n: number) => Array.from({ length: n }, (_, i) => (i === 0 ? 100 - Math.floor(100 / n) * (n - 1) : Math.floor(100 / n)));
const lin = (...rows: number[][]): LinhaLay[] => rows.map((w, i) => ({ h: alt(rows.length)[i], w }));
// Layouts prontos por quantidade de telas no grupo (o primeiro é o padrão)
export const LAYOUTS_PRONTOS: Record<number, { nome: string; lay: LinhaLay[] }[]> = {
  2: [[70, 30], [60, 40], [50, 50], [40, 60], [30, 70]].map(w => ({ nome: w.join('/'), lay: lin(w) })),
  3: [
    { nome: '34/33/33', lay: lin([34, 33, 33]) }, { nome: '50/25/25', lay: lin([50, 25, 25]) },
    { nome: '25/50/25', lay: lin([25, 50, 25]) }, { nome: '25/25/50', lay: lin([25, 25, 50]) },
    { nome: '2 + 1', lay: lin([50, 50], [100]) }, { nome: '1 + 2', lay: lin([100], [50, 50]) },
  ],
  4: [{ nome: '2×2', lay: lin([50, 50], [50, 50]) }, { nome: '1 linha', lay: lin([25, 25, 25, 25]) }, { nome: '3 + 1', lay: lin([34, 33, 33], [100]) }],
  5: [{ nome: '3 + 2', lay: lin([34, 33, 33], [50, 50]) }, { nome: '2 + 3', lay: lin([50, 50], [34, 33, 33]) }, { nome: '1 linha', lay: lin([20, 20, 20, 20, 20]) }],
  6: [{ nome: '2×3', lay: lin([34, 33, 33], [34, 33, 33]) }, { nome: '3×2', lay: lin([50, 50], [50, 50], [50, 50]) }, { nome: '1 linha', lay: lin([17, 17, 17, 17, 16, 16]) }],
};

const soma = (a: number[]) => a.reduce((x, y) => x + y, 0);
// Layout efetivo de um grupo com n telas: o salvo (se bater com n), senão o antigo (uma linha) ou o padrão
export function layoutDe(g: ItemGrade, n: number): LinhaLay[] {
  const l = g.lay;
  if (l && l.length && Math.abs(soma(l.map(r => r.h)) - 100) < 2 && l.every(r => r.w.length && Math.abs(soma(r.w) - 100) < 2) && soma(l.map(r => r.w.length)) === n) return l;
  if (n <= 3) return [{ h: 100, w: larguras(g, n) }];
  return (LAYOUTS_PRONTOS[n] ?? LAYOUTS_PRONTOS[6])[0].lay;
}

// Layouts "vertical": telas empilhadas, uma por linha, alturas em %
const vert = (hs: number[]) => hs.map(h => ({ h, w: [100] }));
export const LAYOUTS_VERTICAIS: Record<number, { nome: string; lay: LinhaLay[] }[]> = {
  2: [[70, 30], [60, 40], [50, 50], [40, 60], [30, 70]].map(h => ({ nome: h.join('/'), lay: vert(h) })),
  3: [[34, 33, 33], [50, 25, 25], [25, 50, 25], [25, 25, 50]].map(h => ({ nome: h.join('/'), lay: vert(h) })),
  4: [[25, 25, 25, 25], [40, 20, 20, 20]].map(h => ({ nome: h.join('/'), lay: vert(h) })),
  5: [[20, 20, 20, 20, 20], [30, 20, 20, 15, 15]].map(h => ({ nome: h.join('/'), lay: vert(h) })),
  6: [[17, 17, 17, 17, 16, 16]].map(h => ({ nome: h.join('/'), lay: vert(h) })),
};
export const ehVertical = (l: LinhaLay[]) => l.length > 1 && l.every(r => r.w.length === 1);
