import { Users, Star, Target, MessageSquare, Smile, Info, Megaphone, X, Check, Pencil, Waves, RefreshCw } from 'lucide-react';
import { ReviewsTicker } from '../components/ReviewsTicker';
import { useState, useRef, useEffect, useMemo } from 'react';
import { useSurveyMonkey } from '../hooks/useSurveyMonkey';
import { usePaytour } from '../hooks/usePaytour';

import { useMonthRevenue } from '../hooks/useMonthRevenue';
import { useReceitaABS } from '../hooks/useReceitaABS';
import { useCheckin } from '../hooks/useCheckin';
import { fetchNextMonthVisitData, NextMonthVisit } from '../services/paytour';
import { Period, Goals, OccupancyState, SPACE_CONFIGS } from '../types';
import { useAviso, AvisoList, AvisoArea, AVISO_AREAS, AvisoLayout } from '../hooks/useAviso';
import { useChamadas, parseTempoSec } from '../hooks/useChamadas';
import { useEscalaHoje } from '../hooks/useEscalaHoje';
import { BEACH_SETORES, BEACH_SETOR_GRUPOS } from '../types';
import { useBeachTables, AREAS, AREA_COLORS } from '../hooks/useBeachTables';
import type { MesaArea } from '../hooks/useBeachTables';
import { fetchNpsMensal, fetchSatisfactionData, NpsMes } from '../services/googleSheets';
import clsx from 'clsx';

interface OverviewProps {
  period: Period;
  goals:  Goals;
  occupancy: OccupancyState;
}

// ── Tooltip de informação ─────────────────────────────────────────────────────
function InfoTooltip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos]   = useState<{ x: string; arrow: string }>({ x: '-translate-x-1/2 left-1/2', arrow: 'left-1/2 -translate-x-1/2' });
  const ref     = useRef<HTMLDivElement>(null);
  const tipRef  = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Ajusta posição horizontal para não sair da tela
  useEffect(() => {
    if (!open || !tipRef.current || !ref.current) return;
    const tip    = tipRef.current.getBoundingClientRect();
    const margin = 8;
    if (tip.left < margin) {
      setPos({ x: 'left-0', arrow: 'left-3' });
    } else if (tip.right > window.innerWidth - margin) {
      setPos({ x: 'right-0', arrow: 'right-3' });
    } else {
      setPos({ x: '-translate-x-1/2 left-1/2', arrow: 'left-1/2 -translate-x-1/2' });
    }
  }, [open]);

  return (
    <div ref={ref} className="relative inline-flex items-center">
      <button
        onClick={() => { setPos({ x: '-translate-x-1/2 left-1/2', arrow: 'left-1/2 -translate-x-1/2' }); setOpen(o => !o); }}
        className="text-gray-300 hover:text-brand-500 dark:text-gray-500 dark:hover:text-brand-400 transition-colors"
        aria-label="Saiba mais"
      >
        <Info size={11} />
      </button>
      {open && (
        <div
          ref={tipRef}
          className={`absolute z-50 bottom-full mb-2 w-56 bg-gray-900 dark:bg-gray-700 text-white text-[11px] leading-relaxed rounded-lg px-3 py-2 shadow-xl ${pos.x}`}
        >
          {text}
          <div className={`absolute top-full border-4 border-transparent border-t-gray-900 dark:border-t-gray-700 ${pos.arrow}`} />
        </div>
      )}
    </div>
  );
}

function fmtN(v: number) {
  return v.toLocaleString('pt-BR');
}

function monthName(offset: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + offset);
  const label = d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

// ── Linha compacta Beach / Prime ──────────────────────────────────────────────
function OccupancyRow({ label, current, max, hideMax, sublabel, limit, valor, unidade }: { label: string; current: number; max: number; hideMax?: boolean; sublabel?: string; limit?: number; valor?: number; unidade?: string }) {
  const pct  = limit ? current / limit : current / max;
  const over = limit ? current > limit : pct >= 0.9;
  const bar  = limit ? (over ? 'bg-red-500' : 'bg-green-500') : pct >= 0.9 ? 'bg-red-500' : pct >= 0.6 ? 'bg-yellow-400' : 'bg-green-500';
  const text = limit ? (over ? 'text-red-600' : 'text-green-600') : pct >= 0.9 ? 'text-red-600' : pct >= 0.6 ? 'text-yellow-600' : 'text-green-600';
  return (
    <div className="flex items-center gap-2 bg-gray-50 dark:bg-gray-700/40 rounded-lg px-3 py-2">
      <span className="text-xs font-medium text-gray-600 dark:text-gray-300 w-16 shrink-0">{label}</span>
      <div className="flex-1 flex flex-col gap-0.5">
        <div className="h-1.5 bg-gray-200 dark:bg-gray-600 rounded-full overflow-hidden">
          <div className={clsx('h-full rounded-full transition-all duration-300', bar)} style={{ width: `${Math.min(Math.round(pct * 100), 100)}%` }} />
        </div>
        {sublabel && <span className="text-[9px] text-gray-400 dark:text-gray-500">{sublabel}</span>}
      </div>
      <span className={clsx('text-xs font-bold min-w-12 text-right shrink-0', text)}>
        {valor != null
          ? <><span className="text-base font-black tabular-nums">{valor}</span>{unidade && <span className="block text-[9px] font-medium leading-none text-gray-500 dark:text-gray-400">{unidade}</span>}</>
          : hideMax ? current : `${current}/${max}`}
      </span>
    </div>
  );
}

// Lounges 501–515 + Prime 516 (o array de ocupação tem mais posições, sem uso)
const LOUNGES_EXIBIDOS = 16;
// Prime (516): até 8 pessoas fica verde; acima disso, vermelho (sem bloquear)
const PRIME_IDX = 15;
const PRIME_LIMITE = 8;

// ── Grupos de lounges ────────────────────────────────────────────────────────
const LOUNGE_GROUPS = [
  { label: 'Frente Mar', ids: [0, 2, 4, 6, 8, 10, 12] },
  { label: 'Atrás',      ids: [1, 3, 5, 7, 9, 11, 13] },
  { label: 'Anexo',      ids: [14] },
  { label: 'Prime ★',    ids: [15] },
] as const;

const MONTH_REV_TTL = 60 * 60 * 1000; // 1h — igual ao hook

function SyncCountdown({ ts }: { ts: number }) {
  const [pct, setPct] = useState(() => Math.max(0, 1 - (Date.now() - ts) / MONTH_REV_TTL));

  useEffect(() => {
    const id = setInterval(() => {
      const p = Math.max(0, 1 - (Date.now() - ts) / MONTH_REV_TTL);
      setPct(p);
    }, 10_000); // atualiza a cada 10s
    return () => clearInterval(id);
  }, [ts]);

  const mins = Math.ceil((ts + MONTH_REV_TTL - Date.now()) / 60_000);
  const color = pct > 0.5 ? 'bg-green-400' : pct > 0.2 ? 'bg-yellow-400' : 'bg-red-400';

  return (
    <div className="mt-1">
      <div className="flex justify-between text-[9px] text-gray-400 mb-0.5">
        <span>Próxima atualização</span>
        <span>{mins > 0 ? `em ${mins} min` : 'atualizando...'}</span>
      </div>
      <div className="h-0.5 w-full bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
        <div className={clsx('h-full rounded-full transition-all duration-[10s]', color)} style={{ width: `${Math.round(pct * 100)}%` }} />
      </div>
    </div>
  );
}

function LoungeLabel({ label, className }: { label: string; className?: string }) {
  if (!label.includes('★')) return <span className={className}>{label}</span>;
  const [before] = label.split('★');
  return <span className={className}>{before}<span className="text-yellow-400">★</span></span>;
}

function loungeBg(v: number, pct: number) {
  if (v === 0) return 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400';
  if (pct >= 0.9) return 'bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-200 border border-red-300 dark:border-red-600';
  if (pct >= 0.6) return 'bg-yellow-100 dark:bg-yellow-900/40 text-yellow-800 dark:text-yellow-200 border border-yellow-300 dark:border-yellow-600';
  return 'bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-200 border border-green-300 dark:border-green-600';
}

// ── Mapa de lounges — desktop ────────────────────────────────────────────────
function LoungeMap({ lounges, loungeObs, loungeData, reservas }: { lounges: number[]; loungeObs?: string[]; loungeData?: import('../types').LoungeInfo[]; reservas?: import('../types').LoungeReserva[] }) {
  const obs = loungeObs ?? [];
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  function hasActiveReserva(idx: number) {
    return (reservas ?? []).some(r => r.loungeIdx === idx && (r.status === 'reserva' || r.status === 'confirmada'));
  }

  function hasInfo(idx: number) {
    if ((lounges[idx] ?? 0) > 0) return true;
    if (hasActiveReserva(idx)) return true;
    const d = loungeData?.[idx];
    return !!(d && (d.nome || d.canal || d.veiculo || d.parceiro || d.obs));
  }

  function LoungeCell({ idx, extraClass }: { idx: number; extraClass?: string }) {
    const v = lounges[idx];
    const pct = v > 10 ? 1 : 0;
    const num = SPACE_CONFIGS.lounge.start + idx;
    const active = hasInfo(idx);
    const reserva = hasActiveReserva(idx) && v === 0;
    const baseBg = reserva
      ? 'bg-blue-50 dark:bg-blue-900/30 border border-dashed border-blue-300 dark:border-blue-600 text-blue-600 dark:text-blue-400'
      : idx === PRIME_IDX && v > 0
        ? loungeBg(v, v > PRIME_LIMITE ? 1 : 0)
        : loungeBg(v, pct);
    return (
      <div
        key={idx}
        onClick={() => active && setActiveIdx(idx)}
        className={clsx('relative rounded flex flex-col items-center justify-center py-2 text-center', baseBg, active ? 'cursor-pointer' : '', extraClass)}
      >
        <span className="text-[9px] leading-none opacity-60 font-medium">{num}</span>
        {reserva
          ? <span className="text-base font-bold leading-tight">📋</span>
          : <span className="text-2xl font-black leading-tight">{v}</span>
        }
        {active && !reserva && (
          <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-amber-400 border border-white dark:border-gray-800" />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">🛋️ Lounges</p>

      {/* Frente Mar + Atrás: duas linhas paralelas de 7 */}
      <div className="flex flex-col gap-1">
        {[LOUNGE_GROUPS[0], LOUNGE_GROUPS[1]].map((group) => (
          <div key={group.label} className="flex gap-1 items-center">
            <LoungeLabel label={group.label} className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 w-16 shrink-0 leading-tight" />
            <div className="flex flex-1 gap-1">
              {group.ids.map((idx) => (
                <LoungeCell key={idx} idx={idx} extraClass="flex-1" />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Separador visual */}
      <div className="border-t border-gray-100 dark:border-gray-700" />

      {/* Anexo à esquerda · Prime★ isolado à direita (abaixo do 514) */}
      <div className="flex items-start justify-between">
        <div className="flex gap-3 items-start">
          {[LOUNGE_GROUPS[2]].map((group) => (
            <div key={group.label} className="flex flex-col gap-1">
              <LoungeLabel label={group.label} className="text-[10px] font-semibold text-gray-500 dark:text-gray-400" />
              <div className="flex gap-1">
                {group.ids.map((idx) => (
                  <LoungeCell key={idx} idx={idx} extraClass="w-11" />
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Prime★ — isolado à direita abaixo do 514 */}
        <div className="flex flex-col gap-1 items-end">
          <LoungeLabel label="Prime ★" className="text-[10px] font-semibold text-yellow-600" />
          <div className="flex gap-1">
            {LOUNGE_GROUPS[3].ids.map((idx) => (
              <LoungeCell key={idx} idx={idx} extraClass="w-11 ring-1 ring-yellow-400" />
            ))}
          </div>
        </div>
      </div>

      {/* Legenda */}
      <div className="flex gap-2">
        <span className="flex items-center gap-1 text-[9px] text-gray-400 dark:text-gray-500"><span className="w-2 h-2 rounded-sm bg-gray-200 dark:bg-gray-600 inline-block"/>Livre</span>
        <span className="flex items-center gap-1 text-[9px] text-gray-400 dark:text-gray-500"><span className="w-2 h-2 rounded-sm bg-green-200 dark:bg-green-800 inline-block"/>Ocupado</span>
        <span className="flex items-center gap-1 text-[9px] text-gray-400 dark:text-gray-500"><span className="w-2 h-2 rounded-sm bg-red-200 dark:bg-red-800 inline-block"/>Cheio</span>
        <span className="flex items-center gap-1 text-[9px] text-gray-400 dark:text-gray-500"><span className="w-2 h-2 rounded-sm bg-blue-200 dark:bg-blue-800 inline-block"/>Reservado</span>
      </div>

      {/* Painel de resumo ao clicar no lounge */}
      {activeIdx !== null && (() => {
        const idx  = activeIdx;
        const num  = SPACE_CONFIGS.lounge.start + idx;
        const d    = loungeData?.[idx];
        const note = obs[idx] ?? '';
        // Se lounge vazio com reserva, mostrar dados da reserva
        const reservaAtiva = (reservas ?? []).find(r => r.loungeIdx === idx && (r.status === 'reserva' || r.status === 'confirmada'));
        const isReservaMode = (lounges[idx] ?? 0) === 0 && !!reservaAtiva;
        const rd = reservaAtiva?.info;
        const bgCls = isReservaMode
          ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-200 dark:border-blue-700'
          : 'bg-amber-50 dark:bg-amber-900/30 border-amber-200 dark:border-amber-700';
        const textCls = isReservaMode
          ? 'text-blue-800 dark:text-blue-300'
          : 'text-amber-800 dark:text-amber-300';
        const labelCls = isReservaMode
          ? 'text-blue-700 dark:text-blue-400'
          : 'text-amber-700 dark:text-amber-400';
        const icon = isReservaMode ? '📋' : '📝';
        const paxLabel = isReservaMode ? 'Reservado' : `${lounges[idx]} pax`;
        const nome    = rd?.nome    || d?.nome;
        const tel     = rd?.telefone || d?.telefone;
        const canal   = rd?.canal   || d?.canal;
        const veiculo = rd?.veiculo || d?.veiculo;
        const parceiro = rd?.parceiro || d?.parceiro;
        const codParceiro = rd?.codParceiro || d?.codParceiro;
        const obsText = rd?.obs || d?.obs || note;
        return (
          <div className={`mt-1 border rounded-xl px-3 py-2 flex items-start gap-2 ${bgCls}`}>
            <span className="shrink-0 mt-0.5">{icon}</span>
            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
              <p className={`text-[10px] font-bold uppercase tracking-wide ${labelCls}`}>Lounge {num} · {paxLabel}</p>
              {nome      && <p className={`text-xs leading-snug ${textCls}`}><b>Nome:</b> {nome}{tel ? ` · ${tel}` : ''}</p>}
              {canal     && <p className={`text-xs leading-snug ${textCls}`}><b>Canal:</b> {canal}</p>}
              {veiculo   && <p className={`text-xs leading-snug ${textCls}`}><b>Veículo:</b> {veiculo}</p>}
              {parceiro  && <p className={`text-xs leading-snug ${textCls}`}><b>Parceiro:</b> {parceiro}{codParceiro ? ` (${codParceiro})` : ''}</p>}
              {d?.transferido && <p className="text-xs text-orange-500 leading-snug">🔄 Transferência do Beach</p>}
              {obsText   && <p className={`text-xs leading-snug italic ${textCls}`}>{obsText}</p>}
            </div>
            <button onClick={() => setActiveIdx(null)} className={`shrink-0 ${isReservaMode ? 'text-blue-400 hover:text-blue-600' : 'text-amber-400 hover:text-amber-600'} dark:hover:opacity-80`}>
              <X size={13} />
            </button>
          </div>
        );
      })()}
    </div>
  );
}

// ── Mini KPI compacto ─────────────────────────────────────────────────────────
function StaffRanking({ ranked, medal, sc, preview }: {
  ranked: { id: string; name: string; sector: string; count: number }[];
  medal: string[];
  sc: Record<string, string>;
  preview: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? ranked : ranked.slice(0, preview);
  const hasMore = ranked.length > preview;
  return (
    <div className="border-t border-gray-100 dark:border-gray-700 pt-2">
      <button
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center justify-between mb-1.5 group"
      >
        <p className="text-[9px] font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-1">
          <Users size={9} /> Mais citados na pesquisa interna / 2026
        </p>
        {hasMore && (
          <span className="text-[9px] text-brand-500 group-hover:text-brand-700 font-semibold">
            {expanded ? '▲ menos' : `▼ +${ranked.length - preview} mais`}
          </span>
        )}
      </button>
      <div className="space-y-1">
        {visible.map((m, i) => (
          <div key={m.id} className="flex items-center gap-1.5">
            <span className="text-xs w-4 text-center shrink-0">{medal[i] ?? `${i + 1}`}</span>
            <span className="flex-1 text-[11px] font-semibold text-gray-700 dark:text-gray-200 truncate" title={m.name}>{m.name.split(' ')[0]}</span>
            <span className={`text-[8px] px-1 py-0.5 rounded font-bold shrink-0 ${sc[m.sector] ?? 'bg-gray-100 text-gray-500'}`}>{m.sector}</span>
            <span className="text-[11px] font-bold text-violet-600 dark:text-violet-400 w-5 text-right shrink-0">{m.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function MiniKPI({
  icon, label, value, sub, color = 'brand', loading, info,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  color?: string;
  loading?: boolean;
  info?: string;
}) {
  const colors: Record<string, string> = {
    brand:  'bg-brand-600',
    green:  'bg-green-500',
    purple: 'bg-purple-500',
    orange: 'bg-orange-500',
  };
  return (
    <div className="flex items-center gap-2 bg-gray-50 dark:bg-gray-700/40 rounded-lg p-2">
      <div className={clsx('w-8 h-8 rounded-lg flex items-center justify-center text-white flex-shrink-0', colors[color] ?? colors.brand)}>
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">{label}</p>
          {info && <InfoTooltip text={info} />}
        </div>
        {loading
          ? <div className="h-4 w-12 bg-gray-200 dark:bg-gray-600 rounded animate-pulse" />
          : <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{value}</p>
        }
        {sub && !loading && <p className="text-[9px] text-gray-400 truncate">{sub}</p>}
      </div>
    </div>
  );
}

// ── Lista de reservas aguardando lounge (recolhível) ──────────────────────────
function ListaEsperaOverview({ espera }: { espera: import('../types').LoungeReserva[] }) {
  const [aberta, setAberta] = useState<boolean | null>(null);
  if (!espera.length) return null;
  const mostrar = aberta ?? espera.length <= 3;
  return (
    <div className="rounded-lg border border-blue-200 dark:border-blue-700 bg-blue-50 dark:bg-blue-900/20 px-3 py-2">
      <button onClick={() => setAberta(!mostrar)} className="w-full flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider">Reservas aguardando lounge · {espera.length}</span>
        <span className="text-blue-500 text-xs">{mostrar ? '▴' : '▾'}</span>
      </button>
      {mostrar && (
        <ul className="mt-1 flex flex-col gap-1 max-h-40 overflow-y-auto pr-1">
          {espera.map(r => (
            <li key={r.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-gray-800 dark:text-gray-100 truncate">{r.info.nome || 'Sem nome'}</span>
              <span className="shrink-0 text-[10px] text-gray-500 dark:text-gray-400">
                {r.info.canal || '—'} · {r.status === 'confirmada' ? '✓ confirmada' : 'aguardando'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Mapa de lounges compacto para mobile ─────────────────────────────────────
function LoungeMapMini({ lounges }: { lounges: number[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-[9px] font-semibold text-gray-400 uppercase tracking-wider">🛋️ Lounges</p>

      {[LOUNGE_GROUPS[0], LOUNGE_GROUPS[1]].map((group) => (
        <div key={group.label} className="flex gap-1 items-center">
          <LoungeLabel label={group.label} className="text-[7px] text-gray-400 dark:text-gray-500 w-12 shrink-0 leading-tight" />
          <div className="flex flex-1 gap-0.5">
            {group.ids.map((idx) => {
              const v = lounges[idx];
              const pct = v > 10 ? 1 : 0;
              const num = SPACE_CONFIGS.lounge.start + idx;
              return (
                <div key={idx} className={clsx('flex-1 rounded flex flex-col items-center justify-center py-1 text-center', loungeBg(v, pct))}>
                  <span className="text-[6px] leading-none opacity-60">{num}</span>
                  <span className="text-xs font-black leading-tight">{v}</span>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <div className="flex gap-2 items-start">
        {[LOUNGE_GROUPS[2], LOUNGE_GROUPS[3]].map((group) => (
          <div key={group.label} className="flex flex-col gap-0.5">
            <LoungeLabel label={group.label} className="text-[7px] font-semibold text-gray-500 dark:text-gray-400" />
            <div className="flex gap-0.5">
              {group.ids.map((idx) => {
                const v = lounges[idx];
                const pct = v > 10 ? 1 : 0;
                const num = SPACE_CONFIGS.lounge.start + idx;
                return (
                  <div key={idx} className={clsx('w-8 rounded flex flex-col items-center justify-center py-1 text-center', loungeBg(v, pct))}>
                    <span className="text-[6px] leading-none opacity-60">{num}</span>
                    <span className="text-xs font-black leading-tight">{v}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <span className="flex items-center gap-1 text-[8px] text-gray-400 dark:text-gray-500"><span className="w-2 h-2 rounded-sm bg-gray-200 dark:bg-gray-600 inline-block"/>Livre</span>
        <span className="flex items-center gap-1 text-[8px] text-gray-400 dark:text-gray-500"><span className="w-2 h-2 rounded-sm bg-green-200 dark:bg-green-800 inline-block"/>Ocupado</span>
        <span className="flex items-center gap-1 text-[8px] text-gray-400 dark:text-gray-500"><span className="w-2 h-2 rounded-sm bg-red-200 dark:bg-red-800 inline-block"/>Cheio</span>
      </div>
    </div>
  );
}

// ── Overview ──────────────────────────────────────────────────────────────────
const NPS_PERIODS = [
  { key: 'today', label: 'Hoje' },
  { key: '7d',    label: '7d'   },
  { key: 'month', label: 'Mês'  },
  { key: '30d',   label: '30d'  },
  { key: 'year',  label: 'Ano'  },
] as const;

const MESES_ABREV = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

function NpsMensalStrip({ meta }: { meta: number }) {
  const [dados, setDados] = useState<NpsMes[] | null>(null);
  const [ano, setAno] = useState<{ nps: number; nota: number; n: number } | null>(null);
  useEffect(() => {
    let off = false;
    const load = () => {
      fetchNpsMensal(new Date().getFullYear()).then(d => { if (!off) setDados(d); }).catch(() => {});
      fetchSatisfactionData('year').then(d => { if (!off) setAno({ nps: d.npsScore, nota: d.avgScore, n: d.surveys[0]?.responses ?? 0 }); }).catch(() => {});
    };
    load();
    const id = setInterval(load, 10 * 60_000);
    return () => { off = true; clearInterval(id); };
  }, []);
  if (!dados) return null;
  const mesAtual = new Date().getMonth();
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Acumulado {new Date().getFullYear()} · meta {meta}</p>
        {ano && ano.n > 0 && (
          <p className={clsx('text-[11px] font-bold tabular-nums', ano.nps >= meta ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
            NPS {ano.nps} · {ano.nota} ★ <span className="font-normal text-gray-400">· {ano.n} respostas</span>
          </p>
        )}
      </div>
      <div className="grid grid-cols-12 gap-1">
        {dados.map(d => {
          const futuro = d.mes > mesAtual;
          const ok = d.nps != null && d.nps >= meta;
          return (
            <div key={d.mes} title={d.total ? `${d.total} respostas` : 'sem respostas'}
              className={clsx('rounded-md py-1 text-center',
                d.nps == null ? 'bg-gray-50 dark:bg-gray-700/30 text-gray-300 dark:text-gray-600'
                  : ok ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                  : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400',
                d.mes === mesAtual && 'ring-1 ring-gray-400 dark:ring-gray-500',
                futuro && 'opacity-40')}>
              <p className="text-[8px] uppercase leading-none">{MESES_ABREV[d.mes]}</p>
              <p className="text-[11px] font-bold leading-tight tabular-nums">{d.nps ?? '—'}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AreasBeachCompact() {
  const { tables, estado } = useBeachTables();
  const areasComMesas = (AREAS as MesaArea[]).filter(a => tables.some(t => t.area === a));
  if (areasComMesas.length === 0) return null;

  return (
    <div className="border-t border-gray-100 dark:border-gray-700 pt-3 flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <Waves size={12} className="text-blue-500" />
        <p className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Mesas das Áreas Beach</p>
      </div>
      <div className="flex flex-col gap-1.5">
        {areasComMesas.map(area => {
          const mesas = tables.filter(t => t.area === area);
          const total = mesas.length;
          const ocup  = mesas.filter(t => estado[t.numero]?.status === 'ocupada').length;
          const pct   = total > 0 ? Math.round((ocup / total) * 100) : 0;
          const color = AREA_COLORS[area];
          return (
            <div key={area} className="flex flex-col gap-0.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color.dot }} />
                  <p className="text-[11px] text-gray-700 dark:text-gray-300 font-medium truncate">{area}</p>
                </div>
                <span className="text-[11px] font-bold text-gray-800 dark:text-gray-200 tabular-nums shrink-0">
                  {ocup}/{total} <span className="text-gray-400 font-normal">{pct}%</span>
                </span>
              </div>
              <div className="w-full h-1 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: color.dot }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Overview({ period, goals: _goals, occupancy }: OverviewProps) {
  const [npsPeriod, setNpsPeriod] = useState<string>('month');
  const { data: survey,  loading: smL } = useSurveyMonkey(npsPeriod);
  const { data: paytour, loading: ptL } = usePaytour('today');
  const { data: checkin, loading: ckL } = useCheckin();
  const { avisos, saving: avisoSaving, save: saveAvisos } = useAviso();
  const [avisoDismissed, setAvisoDismissed] = useState(false);
  const [avisoEditing,   setAvisoEditing]   = useState(false);
  const [avisoCustom,    setAvisoCustom]    = useState('');
  const [avisoTicker,    setAvisoTicker]    = useState(0);
  const [avisoFade,      setAvisoFade]      = useState(true);
  const [avisoPresetsOpen, setAvisoPresetsOpen] = useState(false);
  const [avisoArea,        setAvisoArea]        = useState<AvisoArea>('todos');
  const [avisoLayout,      setAvisoLayout]      = useState<AvisoLayout>('compact');
  const [editingIdx,       setEditingIdx]       = useState<number | null>(null);
  const [editText,         setEditText]         = useState('');
  const [editArea,         setEditArea]         = useState<AvisoArea>('todos');
  const [editLayout,       setEditLayout]       = useState<AvisoLayout>('compact');
  const [portariaCount, setPortariaCount] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = () => fetch('/api/portaria').then(r => { if (!r.ok) throw new Error(); return r.json(); }).then((j: any) => { if (!cancelled) setPortariaCount(Number(j.count ?? 0)); }).catch(() => {});
    load();
    const id = setInterval(load, 60_000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);
  const { chamadas, loading: chamadasL } = useChamadas();
  const { validacao: escalaValidacao, garconsDia, totalHoje: totalGarcons, totalLounge: totalGarconsLounge, totalBeach: totalGarconsBeach, totalEscala, totalAtivos } = useEscalaHoje();
  const { revenue: monthRevRaw, bruto: monthBruto, descontos: monthDesc, loading: monthRevL, ts: monthRevTs, refreshing: monthRefreshing, refresh: refreshMonth } = useMonthRevenue();
  const { data: absData, loading: absL } = useReceitaABS();


  const [nextMonth,  setNextMonth]  = useState<NextMonthVisit | null>(null);
  const [nextMonthL, setNextMonthL] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setNextMonthL(true);
    // Atrasa 4s para não competir com os fetches principais (Paytour/Survey/Google) na inicialização
    const delay = setTimeout(() => {
      fetchNextMonthVisitData()
        .then(d  => { if (!cancelled) { setNextMonth(d);  setNextMonthL(false); } })
        .catch(() => { if (!cancelled) { setNextMonthL(false); } });
    }, 4_000);
    return () => { cancelled = true; clearTimeout(delay); };
  }, []);

  // ── Bloco: Ao Vivo ────────────────────────────────────────────────────────
  const blocoAoVivo = (
    <div className="bg-gradient-to-r from-brand-700 to-brand-900 rounded-xl p-4 shadow-sm text-white">
      <div className="flex items-center gap-1.5 mb-3">
        <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" />
        <h2 className="text-xs font-semibold uppercase tracking-wider opacity-90">Paytour — Ao Vivo</h2>
        {ptL && <span className="text-[10px] opacity-60 animate-pulse ml-auto">Carregando...</span>}
      </div>
      {ptL
        ? <div className="space-y-2"><div className="h-6 w-32 bg-white/20 rounded animate-pulse" /><div className="h-3 w-24 bg-white/10 rounded animate-pulse" /></div>
        : (
          <div className="space-y-3">
            <p className="text-2xl font-black">R$ {fmtN(Math.round((paytour?.todayRevenue ?? 0)))}</p>
            <div className="grid grid-cols-3 gap-2 pt-1 border-t border-white/20">
              {[
                { label: 'Atividades',   val: fmtN((paytour?.todayItems ?? 0)) },
                { label: 'Reservas',     val: fmtN((paytour?.todayOrders ?? 0)) },
                { label: 'Ticket médio', val: (paytour?.todayOrders ?? 0) > 0 ? `R$ ${fmtN(Math.round((paytour?.todayRevenue ?? 0) / (paytour?.todayOrders ?? 0)))}` : '—' },
              ].map(({ label, val }) => (
                <div key={label} className="text-center">
                  <p className="text-[9px] opacity-60 uppercase tracking-wide">{label}</p>
                  <p className="text-sm font-bold">{val}</p>
                </div>
              ))}
            </div>
          </div>
        )
      }
    </div>
  );

  // ── Bloco: Já Vendido ─────────────────────────────────────────────────────
  const monthRevenue  = monthRevRaw ?? 0;
  const monthGoal     = _goals.receitaTotal;
  const monthPct      = Math.min(monthRevenue / monthGoal, 1);
  const monthPctLabel = Math.round(monthPct * 100);
  const metaBatida    = monthGoal > 0 && monthRevenue >= monthGoal;
  const monthAbove    = metaBatida ? Math.round((monthRevenue / monthGoal - 1) * 1000) / 10 : 0;
  const monthAboveLabel = monthAbove.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  // Indicadores de ritmo
  const nowBRTmeta   = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Recife' }));
  const diasNoMes    = new Date(nowBRTmeta.getFullYear(), nowBRTmeta.getMonth() + 1, 0).getDate();
  const diaAtual     = nowBRTmeta.getDate();
  const diasRestantes = Math.max(1, diasNoMes - diaAtual + 1); // inclui hoje
  const diasDecorridos = diaAtual;
  const mediaDiaria   = diasDecorridos > 0 ? monthRevenue / diasDecorridos : 0;
  const projecaoMes   = mediaDiaria * diasNoMes;
  const falta         = Math.max(0, monthGoal - monthRevenue);
  const necessarioPorDia = falta / diasRestantes;
  const metaProporcional = (monthGoal / diasNoMes) * diaAtual;
  const ritmoRatio       = metaProporcional > 0 ? monthRevenue / metaProporcional : 1;
  const ritmo = monthRevenue >= monthGoal
    ? { label: 'Meta atingida',    color: 'text-green-700 dark:text-green-400',  bg: 'bg-green-50 dark:bg-green-900/20',  dot: 'bg-green-500' }
    : ritmoRatio >= 1.05
    ? { label: 'Acima do ritmo',   color: 'text-green-700 dark:text-green-400',  bg: 'bg-green-50 dark:bg-green-900/20',  dot: 'bg-green-500' }
    : ritmoRatio >= 0.90
    ? { label: 'Dentro do ritmo',  color: 'text-yellow-700 dark:text-yellow-400',bg: 'bg-yellow-50 dark:bg-yellow-900/20',dot: 'bg-yellow-400' }
    : { label: 'Abaixo do ritmo',  color: 'text-red-600 dark:text-red-400',      bg: 'bg-red-50 dark:bg-red-900/20',      dot: 'bg-red-500' };
  const projecaoAcima = projecaoMes > monthGoal;
  const projecaoPct   = projecaoMes > 0 ? Math.round(Math.abs(projecaoMes / monthGoal - 1) * 100 * 10) / 10 : 0;

  const blocoJaVendido = (
    <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow border border-gray-300 dark:border-gray-600">
      <div className="flex items-center gap-1.5 mb-3">
        <Target size={14} className="text-brand-600" />
        <h2 className="text-xs font-semibold text-gray-800 dark:text-white uppercase tracking-wider">
          Paytour — {monthName(0)}
        </h2>
        <button
          onClick={refreshMonth}
          disabled={monthRefreshing}
          title="Atualizar agora"
          aria-label="Atualizar faturamento agora"
          className="ml-auto p-1 rounded text-gray-400 hover:text-brand-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-60"
        >
          <RefreshCw size={13} className={monthRefreshing ? 'animate-spin' : ''} />
        </button>
      </div>
      {monthRevL
        ? <div className="space-y-2"><div className="h-6 w-32 bg-gray-200 dark:bg-gray-600 rounded animate-pulse" /><div className="h-2 w-full bg-gray-200 dark:bg-gray-600 rounded animate-pulse" /></div>
        : monthRevRaw !== null
            ? (
              <div className="space-y-2">
                {/* Valor principal */}
                <div className="flex items-end gap-2">
                  <p className="text-2xl font-black text-brand-600 dark:text-brand-400">
                    R$ {fmtN(Math.round(monthRevenue))}
                  </p>
                  {metaBatida && (
                    <span className="mb-0.5 text-xs font-bold text-green-600 bg-green-50 dark:bg-green-900/30 dark:text-green-400 px-1.5 py-0.5 rounded-full animate-bounce">
                      +{monthAboveLabel}% acima da meta
                    </span>
                  )}
                </div>
                {metaBatida && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-green-600 dark:text-green-400">
                    <span className="animate-ping inline-block w-2 h-2 rounded-full bg-green-500 opacity-75" />
                    <span>🏆 Meta Alcançada!</span>
                  </div>
                )}
                {monthBruto != null && monthDesc != null && monthDesc > 0 && (
                  <div className="flex justify-between text-[10px] text-gray-500 dark:text-gray-400">
                    <span>Total de reservas: R$ {fmtN(Math.round(monthBruto))}</span>
                  </div>
                )}
                {/* Barra de progresso */}
                <div>
                  <div className="flex justify-between text-[10px] text-gray-400 mb-1">
                    <span>Meta: R$ {fmtN(monthGoal)}</span>
                    <span className={monthPct >= 1 ? 'text-green-600 font-semibold' : ''}>{monthPctLabel}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                    <div
                      className={clsx('h-full rounded-full transition-all', monthPct >= 1 ? 'bg-green-500' : monthPct >= 0.6 ? 'bg-brand-600' : 'bg-brand-400')}
                      style={{ width: `${monthPctLabel}%` }}
                    />
                  </div>
                </div>
                {/* Faltam + Necessário por dia */}
                {monthPct < 1 && (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-red-50 dark:bg-red-900/20 p-2.5 flex items-center gap-2">
                      <span className="text-lg">🎯</span>
                      <div>
                        <p className="text-[9px] text-gray-500 dark:text-gray-400 leading-none">Faltam para a meta</p>
                        <p className="text-sm font-black text-red-600 dark:text-red-400 tabular-nums">R$ {fmtN(Math.round(falta))}</p>
                      </div>
                    </div>
                    <div className="rounded-lg bg-blue-50 dark:bg-blue-900/20 p-2.5 flex items-center gap-2">
                      <span className="text-lg">📊</span>
                      <div>
                        <p className="text-[9px] text-gray-500 dark:text-gray-400 leading-none">Meta do dia</p>
                        <p className="text-sm font-black text-blue-700 dark:text-blue-400 tabular-nums">R$ {fmtN(Math.round(necessarioPorDia))}</p>
                      </div>
                    </div>
                  </div>
                )}
                {/* Timestamp */}
                {monthRevTs && (
                  <p className="text-[10px] text-gray-400 text-right">
                    Atualizado às {new Date(monthRevTs).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    {' · '}próx. às {new Date(monthRevTs + 10 * 60 * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                )}
              </div>
            )
            : <p className="text-xs text-gray-400">Sem dados</p>
      }
    </div>
  );

  // ── Bloco: Resumo do Período ──────────────────────────────────────────────
  const blocoResumo = (
    <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow border border-gray-300 dark:border-gray-600 flex flex-col">
      <div className="flex items-center gap-1.5 mb-3">
        <Target size={14} className="text-brand-600" />
        <h2 className="text-xs font-semibold text-gray-800 dark:text-white uppercase tracking-wider">Resumo do Período</h2>
      </div>
      {ptL
        ? <div className="flex-1 flex items-center justify-center"><div className="h-4 w-24 bg-gray-200 dark:bg-gray-600 rounded animate-pulse" /></div>
        : paytour
          ? (
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Receita',      val: `R$ ${fmtN(Math.round(paytour.totalRevenue))}` },
                { label: 'Pedidos',      val: fmtN(paytour.totalSales) },
                { label: 'Atividades',   val: fmtN(paytour.totalItems) },
                { label: 'Ticket Médio', val: `R$ ${fmtN(Math.round(paytour.averageTicket))}` },
              ].map(({ label, val }) => (
                <div key={label} className="text-center">
                  <p className="text-[10px] text-gray-400 uppercase tracking-wide">{label}</p>
                  <p className="text-base font-bold text-gray-900 dark:text-white">{val}</p>
                </div>
              ))}
            </div>
          )
          : <div className="flex-1 flex items-center justify-center"><p className="text-xs text-gray-400">Sem dados</p></div>
      }
    </div>
  );

  // ── Bloco: Top Produto + Status Reservas ──────────────────────────────────
  const blocoTopProduto = paytour ? (
    <div className="bg-white dark:bg-gray-800 rounded-xl p-3 shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col gap-2">
      <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">🏆 Top Produto</p>
      {paytour.topProducts[0] && (
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-gray-800 dark:text-white truncate max-w-[60%]">{paytour.topProducts[0].name}</span>
          <span className="text-xs font-bold text-green-600">R$ {fmtN(Math.round(paytour.topProducts[0].revenue))}</span>
        </div>
      )}
      <div className="flex gap-2 pt-1 border-t border-gray-100 dark:border-gray-700">
        {[
          { label: 'Confirmadas', val: paytour.reservationStatus.confirmed, color: 'text-green-600' },
          { label: 'Pendentes',   val: paytour.reservationStatus.pending,   color: 'text-yellow-600' },
          { label: 'Canceladas',  val: paytour.reservationStatus.cancelled, color: 'text-red-500' },
        ].map(({ label, val, color }) => (
          <div key={label} className="flex-1 text-center">
            <p className="text-[9px] text-gray-400 uppercase">{label}</p>
            <p className={clsx('text-sm font-bold', color)}>{val}</p>
          </div>
        ))}
      </div>
    </div>
  ) : null;

  const blocoAvaliacao = null;

  // ── Bloco: Check-in Online ────────────────────────────────────────────────
  const blocoCheckin = (
    <div className="bg-white dark:bg-gray-800 rounded-xl px-4 py-3 shadow-sm border border-gray-200 dark:border-gray-700">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-1.5">
          <Users size={13} className="text-gray-400" />
          <span className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Check-in Online</span>
          {!ckL && checkin && <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" title="API ativa" />}
        </div>
        {ckL ? (
          <div className="h-4 w-48 bg-gray-100 dark:bg-gray-700 rounded animate-pulse" />
        ) : (
          <div className="flex items-baseline gap-3 text-[11px] tabular-nums">
            <span className="text-gray-500 dark:text-gray-400"><strong className="text-sm font-black text-purple-600 dark:text-purple-400">{checkin?.reservados ?? '—'}</strong> reservados</span>
            {checkin?.disponiveis != null && <span className="text-gray-500 dark:text-gray-400"><strong className="text-sm font-black text-orange-500">{checkin.disponiveis}</strong> disponíveis</span>}
            <span className="text-gray-500 dark:text-gray-400"><strong className="text-sm font-black text-green-600 dark:text-green-400">{checkin?.checkins ?? '—'}</strong> check-ins</span>
            <span className="text-gray-500 dark:text-gray-400"><strong className="text-sm font-black text-red-500">{checkin?.pendentes ?? '—'}</strong> pendentes</span>
          </div>
        )}
      </div>
      {!ckL && checkin?.detalhe && checkin.detalhe.length > 0 && (
        <div className="mt-2 space-y-1.5 pt-2 border-t border-gray-100 dark:border-gray-700">
          {checkin.detalhe.map(d => {
            const pct = d.capacidade ? Math.min(d.ocupados / d.capacidade, 1) : 0;
            const cor = pct >= 1 ? 'bg-red-500' : pct >= 0.8 ? 'bg-orange-400' : 'bg-green-500';
            return (
              <div key={d.nome}>
                <div className="flex items-baseline justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-gray-700 dark:text-gray-200">{d.nome}</span>
                  <span className="tabular-nums text-gray-500 dark:text-gray-400">
                    <strong className="text-gray-800 dark:text-gray-100">{d.ocupados}{d.capacidade ? `/${d.capacidade}` : ''}</strong>
                    {' · '}check-in {d.checkins} · pend. {d.pendentes}
                  </span>
                </div>
                {d.capacidade ? (
                  <div className="mt-1 h-1.5 w-full bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${cor}`} style={{ width: `${Math.round(pct * 100)}%` }} />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );


  // ── Bloco: Receita A&BS ───────────────────────────────────────────────────
  // blocoReceitaABS removido temporariamente (Power BI sem uso)

  // ── Bloco: Arretado / Em cima do muro / Putz ──────────────────────────────
  const blocoNPS = (() => {
    const promoters  = survey?.promoters  ?? null;
    const neutrals   = survey?.neutrals   ?? null;
    const detractors = survey?.detractors ?? null;
    const total      = survey?.surveys[0]?.responses ?? 0; // Fix 1: total do período, não all-time

    // Dias sem Putz: sempre global, independente do período
    const allNegs = (survey?.allTimeResponses ?? [])
      .filter(r => r.sentiment === 'negative')
      .map(r => new Date(r.date).getTime())
      .sort((a, b) => b - a); // mais recente primeiro

    const lastNegTs   = allNegs[0] ?? null;
    const daysSinceNeg = lastNegTs !== null
      ? Math.floor((Date.now() - lastNegTs) / (1000 * 60 * 60 * 24))
      : null;

    // Recorde: maior intervalo entre dois Putz consecutivos (ou desde o 1º Putz até hoje se só houve 1)
    let recordDays: number | null = null;
    if (allNegs.length === 1) {
      recordDays = Math.floor((Date.now() - allNegs[0]) / (1000 * 60 * 60 * 24));
    } else if (allNegs.length > 1) {
      const sorted = [...allNegs].sort((a, b) => a - b); // crescente
      let best = 0;
      for (let i = 1; i < sorted.length; i++) {
        const gap = Math.floor((sorted[i] - sorted[i - 1]) / (1000 * 60 * 60 * 24));
        if (gap > best) best = gap;
      }
      // também considera desde o último Putz até hoje
      const sinceLastMs = Math.floor((Date.now() - sorted[sorted.length - 1]) / (1000 * 60 * 60 * 24));
      recordDays = Math.max(best, sinceLastMs);
    }

    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow border border-gray-300 dark:border-gray-600 flex flex-col gap-3">
        <h2 className="text-xs font-semibold text-gray-800 dark:text-white uppercase tracking-wider">Satisfação &amp; Reputação do Dia</h2>
        {smL
          ? <div className="h-12 w-full bg-gray-200 dark:bg-gray-600 rounded animate-pulse" />
          : (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-2 text-center">
                  <p className="text-lg font-black text-green-700 dark:text-green-400">
                    {promoters !== null ? `${promoters}%` : '—'}
                  </p>
                  <p className="text-[9px] text-green-600 dark:text-green-500 font-medium mt-0.5">Arretado</p>
                  {promoters !== null && total > 0 && (
                    <p className="text-[8px] text-green-500 mt-0.5">{Math.round(promoters / 100 * total)} pessoas</p>
                  )}
                </div>
                <div className="bg-amber-50 dark:bg-amber-900/20 rounded-lg p-2 text-center">
                  <p className="text-lg font-black text-amber-700 dark:text-amber-400">
                    {neutrals !== null ? `${neutrals}%` : '—'}
                  </p>
                  <p className="text-[9px] text-amber-600 dark:text-amber-500 font-medium mt-0.5">Oxente</p>
                  {neutrals !== null && total > 0 && (
                    <p className="text-[8px] text-amber-500 mt-0.5">{Math.round(neutrals / 100 * total)} pessoas</p>
                  )}
                </div>
                <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-2 text-center">
                  <p className="text-lg font-black text-red-600 dark:text-red-400">
                    {detractors !== null ? `${detractors}%` : '—'}
                  </p>
                  <p className="text-[9px] text-red-500 dark:text-red-400 font-medium mt-0.5">Putz</p>
                  {detractors !== null && total > 0 && (
                    <p className="text-[8px] text-red-400 mt-0.5">{Math.round(detractors / 100 * total)} pessoas</p>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 items-stretch">
                <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-3 border border-green-100 dark:border-green-800 relative flex flex-col items-center justify-center gap-0.5 pt-6">
                  <div className="absolute top-1.5 right-1.5">
                    <InfoTooltip text="Quantos dias seguidos passaram desde o último cliente que deu nota 1 ou 2 (Putz). Reinicia sempre que um novo Putz é registrado." />
                  </div>
                  <p className="text-2xl font-black text-green-600 dark:text-green-400">
                    {daysSinceNeg !== null ? daysSinceNeg : '🏆'}
                  </p>
                  <p className="text-[10px] text-green-600 dark:text-green-500 font-medium text-center">
                    {daysSinceNeg !== null ? (daysSinceNeg === 1 ? 'dia sem Putz' : 'dias sem Putz') : 'Sem Putz registrado'}
                  </p>
                  <p className="text-[9px] text-green-400 dark:text-green-600">sequência atual</p>
                </div>
                <div className="bg-amber-50 dark:bg-amber-900/20 rounded-lg p-3 border border-amber-100 dark:border-amber-800 relative flex flex-col items-center justify-center gap-0.5 pt-6">
                  <div className="absolute top-1.5 right-1.5">
                    <InfoTooltip text="O maior intervalo sem nenhum Putz já registrado em todo o histórico. Meta da equipe: superar esse número e bater o recorde." />
                  </div>
                  <p className="text-2xl font-black text-amber-600 dark:text-amber-400">
                    {recordDays !== null ? recordDays : '—'}
                  </p>
                  <p className="text-[10px] text-amber-600 dark:text-amber-500 font-medium text-center">
                    {recordDays !== null && recordDays !== 1 ? 'dias' : 'dia'} sem Putz
                  </p>
                  <p className="text-[9px] text-amber-400 dark:text-amber-600">🏆 recorde histórico</p>
                </div>
              </div>

              {/* Ranking inline de colaboradores mais citados */}
              {(() => {
                const allResponses = (survey?.allTimeResponses ?? []).filter(r => r.date?.startsWith('2026'));
                let staffList: { id: string; name: string; sector: string; aliases?: string[] }[] = [];
                try { staffList = JSON.parse(localStorage.getItem('hibiscus-staff') ?? '[]'); } catch { /* */ }
                if (!staffList.length || !allResponses.length) return null;

                const ranked = staffList
                  .map(m => {
                    const terms = [m.name.split(' ')[0], ...(m.aliases ?? [])].filter(t => t.length >= 3);
                    if (!terms.length) return { ...m, count: 0 };
                    const regex = new RegExp(terms.map(t => `\\b${t}\\b`).join('|'), 'i');
                    return { ...m, count: allResponses.filter(r => regex.test(r.text)).length };
                  })
                  .filter(m => m.count > 0)
                  .sort((a, b) => b.count - a.count);

                if (!ranked.length) return null;
                const medal = ['🥇', '🥈', '🥉'];
                const sc: Record<string, string> = {
                  'ATENDIMENTO': 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400',
                  'A&B':         'bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400',
                  'RECEPÇÃO':    'bg-teal-100 text-teal-600 dark:bg-teal-900/30 dark:text-teal-400',
                };
                const PREVIEW = 3;
                return <StaffRanking ranked={ranked} medal={medal} sc={sc} preview={PREVIEW} />;
              })()}
            </>
          )
        }
      </div>
    );
  })();

  const blocoStaffRanking = null; // integrado no blocoNPS

  // ── Bloco: Satisfação ─────────────────────────────────────────────────────
  const blocoSatisfacao = (() => {
    const surveyAvg    = survey?.avgScore ?? null;
    const surveyVol    = survey?.surveys[0]?.responses ?? 0;

    const combined = surveyAvg;

    const loading = smL;
    const color   = combined === null ? 'gray' : combined >= 4.5 ? 'green' : combined >= 4.0 ? 'orange' : 'red';
    const label   = combined === null ? '—' : combined >= 4.5 ? 'Excelente' : combined >= 4.0 ? 'Bom' : 'Atenção';

    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow border border-gray-300 dark:border-gray-600 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-gray-800 dark:text-white uppercase tracking-wider">Avaliação NPS</h2>
          <div className="flex items-center gap-0.5 bg-gray-100 dark:bg-gray-700 rounded-lg p-0.5">
            {NPS_PERIODS.map(p => (
              <button
                key={p.key}
                onClick={() => setNpsPeriod(p.key)}
                className={clsx(
                  'px-2 py-0.5 text-[10px] font-semibold rounded-md transition-colors',
                  npsPeriod === p.key
                    ? 'bg-white dark:bg-gray-600 text-gray-800 dark:text-white shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                )}
              >{p.label}</button>
            ))}
          </div>
        </div>

        {/* Combinado */}
        <div className={clsx(
          'rounded-xl p-3 flex items-center justify-between',
          color === 'green'  && 'bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800',
          color === 'orange' && 'bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800',
          color === 'red'    && 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800',
          color === 'gray'   && 'bg-gray-50 dark:bg-gray-700/30 border border-gray-200 dark:border-gray-700',
        )}>
          <div>
            <div className="flex items-center gap-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">Nota Geral</p>
              <InfoTooltip text="Média entre a nota média da pesquisa interna e a nota do Google, ambas na escala 0–5. Ex.: Survey 4.6 + Google 4.5 → (4.6+4.5)/2 = 4.5." />
            </div>
            <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5">Survey interno · escala 0–5</p>
          </div>
          {loading
            ? <div className="h-8 w-16 bg-gray-200 dark:bg-gray-600 rounded animate-pulse" />
            : <div className="text-right">
                <p className={clsx('text-2xl font-bold',
                  color === 'green'  && 'text-green-600 dark:text-green-400',
                  color === 'orange' && 'text-yellow-600 dark:text-yellow-400',
                  color === 'red'    && 'text-red-600 dark:text-red-400',
                  color === 'gray'   && 'text-gray-400',
                )}>{combined != null ? `${combined} ★` : '—'}</p>
                <p className={clsx('text-[10px] font-medium',
                  color === 'green'  && 'text-green-500',
                  color === 'orange' && 'text-yellow-500',
                  color === 'red'    && 'text-red-500',
                  color === 'gray'   && 'text-gray-400',
                )}>{label}</p>
              </div>
          }
        </div>

        {/* Notas individuais */}
        <div className="grid grid-cols-2 gap-2">
          <MiniKPI icon={<Smile size={14} />} label="Survey" value={surveyAvg != null ? `${surveyAvg} ★` : '—'} sub={surveyVol > 0 ? `${surveyVol} respostas` : 'sem respostas'} color="green" loading={smL}
            info="Média das notas da pesquisa interna no período selecionado. Escala 1–5." />
          <MiniKPI icon={<Target size={14} />} label="NPS Survey" value={survey ? String(survey.npsScore) : '—'} sub={survey ? `Meta ${_goals.npsScore} · ${survey.npsScore >= _goals.npsScore ? '+' : '−'}${Math.abs(survey.npsScore - _goals.npsScore)} pts` : `Meta ${_goals.npsScore}`} color="purple" loading={smL}
            info="Net Promoter Score da pesquisa interna. Calculado como % Arretados (nota 4-5) menos % Putz (nota 1-2). Acima de 50 é Excelente." />
        </div>
        <NpsMensalStrip meta={_goals.npsScore} />
      </div>
    );
  })();

  // ── Bloco: Ocupação ───────────────────────────────────────────────────────
  const blocoOcupacao = (() => {
    const primeVal     = occupancy.lounges[15] ?? occupancy.prime;
    const loungesFull  = occupancy.lounges.filter(v => v >= SPACE_CONFIGS.lounge.max).length;
    const loungesVisiveis = occupancy.lounges.slice(0, LOUNGES_EXIBIDOS);
    const loungesTotal = loungesVisiveis.reduce((a, b) => a + b, 0);
    const loungesOcupados = loungesVisiveis.filter(v => v > 0).length;
    const reservasEspera = (occupancy.reservasHoje ?? []).filter(r => r.loungeIdx < 0 && (r.status === 'reserva' || r.status === 'confirmada'));
    // reservas já presas a um lounge vazio (legado) também contam
    const reservadosLegado = new Set((occupancy.reservasHoje ?? []).filter(r => r.loungeIdx >= 0 && r.loungeIdx < LOUNGES_EXIBIDOS && (r.status === 'reserva' || r.status === 'confirmada') && !(occupancy.lounges[r.loungeIdx] > 0)).map(r => r.loungeIdx)).size;
    const loungesComprometidos = loungesOcupados + reservadosLegado + reservasEspera.length;
    const nacasa       = occupancy.beach + loungesTotal;

    const agora = new Date();
    const h = agora.getHours(), m = agora.getMinutes();
    const depois1030 = h > 10 || (h === 10 && m >= 30);
    const reservasPendentes = depois1030
      ? (occupancy.reservasHoje ?? []).filter(r => r.status === 'reserva').length
      : 0;

    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow border border-gray-300 dark:border-gray-600 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Users size={14} className="text-gray-500" />
            <h3 className="text-xs font-semibold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Ocupação Atual</h3>
          </div>
          <a href="/ocupacao" className="text-[10px] text-brand-600 dark:text-white hover:underline">detalhes →</a>
        </div>

        {/* Portaria + Na Casa + Gap + Parceiros */}
        <div className="grid grid-cols-4 gap-1.5">
          <div className="border border-slate-400 dark:border-slate-500 rounded-lg p-1.5 text-center">
            <p className="text-[8px] text-slate-500 dark:text-slate-400 uppercase tracking-wider">🚪 Portaria</p>
            <p className="text-lg font-black text-slate-800 dark:text-slate-100">{portariaCount ?? '—'}</p>
          </div>
          <div className="border border-brand-400 rounded-lg p-1.5 text-center">
            <p className="text-[8px] text-brand-500 dark:text-orange-300 uppercase tracking-wider">👥 Na Casa</p>
            <p className="text-lg font-black text-brand-700 dark:text-orange-400">{nacasa}</p>
          </div>
          <div className="border border-red-400 dark:border-red-600 rounded-lg p-1.5 text-center">
            <p className="text-[8px] text-red-400 dark:text-red-500 uppercase tracking-wider">− Gap</p>
            <p className="text-lg font-black text-red-600 dark:text-red-400">
              {portariaCount !== null ? Math.max(0, portariaCount - nacasa) : '—'}
            </p>
          </div>
          <div className="border border-blue-400 dark:border-blue-600 rounded-lg p-1.5 text-center">
            <p className="text-[8px] text-blue-500 dark:text-blue-400 uppercase tracking-wider">🤝 Parceiros</p>
            <p className="text-lg font-black text-blue-700 dark:text-blue-400">{occupancy.parceiros ?? 0}</p>
          </div>
        </div>

        {/* Beach / Lounges / Prime */}
        <div className="flex flex-col gap-1">
          <OccupancyRow label="🏖️ Beach"   current={occupancy.beach}   max={SPACE_CONFIGS.beach.max} />
          <OccupancyRow
            label="🛋️ Lounges"
            current={loungesOcupados}
            max={LOUNGES_EXIBIDOS}
            hideMax
            sublabel={`${loungesComprometidos} de ${LOUNGES_EXIBIDOS} lounges${loungesComprometidos > loungesOcupados ? ` (${loungesOcupados} ocupado${loungesOcupados !== 1 ? 's' : ''} + ${loungesComprometidos - loungesOcupados} reservado${loungesComprometidos - loungesOcupados !== 1 ? 's' : ''})` : ''}`}
            valor={loungesTotal}
            unidade="clientes"
          />
          <OccupancyRow label="💎 Prime"   current={primeVal}          max={SPACE_CONFIGS.prime.max} limit={PRIME_LIMITE} hideMax />
        </div>

        <LoungeMap lounges={occupancy.lounges} loungeObs={occupancy.loungeObs} loungeData={occupancy.loungeData} reservas={occupancy.reservasHoje} />
        <ListaEsperaOverview espera={reservasEspera} />
        <AreasBeachCompact />
        {reservasPendentes > 0 && (
          <p className="text-xs font-semibold text-amber-700 bg-amber-50 dark:bg-amber-900/20 dark:text-amber-400 border border-amber-200 dark:border-amber-700 rounded-lg px-3 py-2 text-center">
            ⚠️ {reservasPendentes} reserva{reservasPendentes > 1 ? 's' : ''} pendente{reservasPendentes > 1 ? 's' : ''} — confirmar com o comercial
          </p>
        )}
        {loungesFull > 0 && (
          <p className="text-xs text-red-600 font-semibold text-right">
            {loungesFull} lounge{loungesFull > 1 ? 's' : ''} em Ocupação Máxima
          </p>
        )}
      </div>
    );
  })();

  // ── Dados de satisfação (compartilhado entre mobile e desktop) ──────────────
  const surveyAvgShared  = survey?.avgScore ?? null;
  const combinedShared   = surveyAvgShared;
  const satColor = combinedShared === null ? 'gray' : combinedShared >= 4.5 ? 'green' : combinedShared >= 4.0 ? 'orange' : 'red';
  const satLabel = combinedShared === null ? '—' : combinedShared >= 4.5 ? 'Excelente' : combinedShared >= 4.0 ? 'Bom' : 'Atenção';

  // ── Resumo de ocupação ────────────────────────────────────────────────────
  const occTotal      = occupancy.beach + occupancy.lounges.reduce((a, b) => a + b, 0) + occupancy.prime;
  const occMax        = SPACE_CONFIGS.beach.max + SPACE_CONFIGS.lounge.max * SPACE_CONFIGS.lounge.count + SPACE_CONFIGS.prime.max;
  const loungesFull   = occupancy.lounges.filter(v => v >= SPACE_CONFIGS.lounge.max).length;

  // ── Ticker de comunicados ─────────────────────────────────────────────────
  const FRASES_PRONTAS = [
    '🔴 Portaria fechada — capacidade máxima atingida',
    '🟡 Aproximando da capacidade máxima — portaria em atenção',
    '✅ Portaria aberta — vagas disponíveis',
    '➡️ Portaria fechada — indicar Hibiscus Mar & Cia',
    '🌊 Condições de mar adversas — passeio de lancha suspenso',
    '⚡ Sistema em manutenção — operar manualmente',
    '🍽️ A&B com alta demanda — reforçar equipe',
    '🅿️ Estacionamento lotado — orientar clientes para alternativas',
    '☀️ Dia de pico — equipe em alerta máximo',
    '🌧️ Previsão de chuva — ativar plano de contingência',
    '🎉 Evento especial hoje — seguir briefing do dia',
  ];

  const activeAvisos = avisos.filter(a => a.active && a.text.trim() && (a.area === 'todos' || a.area === 'visao-geral' || !a.area));

  useEffect(() => {
    if (activeAvisos.length <= 1) return;
    const id = setInterval(() => {
      setAvisoFade(false);
      setTimeout(() => {
        setAvisoTicker(t => (t + 1) % activeAvisos.length);
        setAvisoFade(true);
      }, 300);
    }, 5000);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAvisos.length]);

  const bannerAviso = (() => {
    const currentAviso = activeAvisos[avisoTicker % Math.max(activeAvisos.length, 1)];

    return (
      <div className="px-3 pt-2 lg:px-4 lg:pt-3">
        {/* Ticker de comunicados ativos */}
        {activeAvisos.length > 0 && !avisoDismissed && (
          <div className="relative flex items-center bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700 rounded-xl px-4 py-2 mb-2">
            <Megaphone size={14} className="text-amber-500 shrink-0 mr-2" />
            <p
              className="flex-1 text-sm text-amber-800 dark:text-amber-300 font-medium leading-snug text-center transition-opacity duration-300"
              style={{ opacity: avisoFade ? 1 : 0 }}
            >
              {currentAviso?.text}
            </p>
            <div className="flex items-center gap-2 shrink-0 ml-2">
              {activeAvisos.length > 1 && (
                <span className="text-[10px] text-amber-400 font-medium">
                  {(avisoTicker % activeAvisos.length) + 1}/{activeAvisos.length}
                </span>
              )}
              <button onClick={() => setAvisoDismissed(true)} className="text-amber-400 hover:text-amber-600 transition-colors">
                <X size={13} />
              </button>
            </div>
          </div>
        )}

        {/* Painel de gestão */}
        {avisoEditing ? (
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 mb-2 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">Comunicados ativos ({activeAvisos.length}/5)</p>
              <button onClick={() => setAvisoEditing(false)} className="text-gray-400 hover:text-gray-600"><X size={14} /></button>
            </div>

            {/* Lista dos comunicados */}
            {avisos.map((a, i) => a.text.trim() ? (
              editingIdx === i ? (
                <div key={i} className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-2.5 space-y-1.5 border border-amber-300 dark:border-amber-600">
                  {/* Área */}
                  <div className="flex flex-wrap gap-1">
                    {AVISO_AREAS.map(ar => (
                      <button key={ar.value} onClick={() => setEditArea(ar.value)}
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-colors ${editArea === ar.value ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-500 border-gray-300 hover:border-amber-400 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600'}`}>
                        {ar.emoji} {ar.label}
                      </button>
                    ))}
                  </div>
                  {/* Layout */}
                  <div className="flex gap-1.5 items-center">
                    <span className="text-[10px] text-gray-400 font-medium">Layout:</span>
                    {(['compact', 'expandido'] as AvisoLayout[]).map(l => (
                      <button key={l} onClick={() => setEditLayout(l)}
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-colors ${editLayout === l ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-500 border-gray-300 hover:border-amber-400 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600'}`}>
                        {l === 'compact' ? '▬ Compacto' : '☰ Expandido'}
                      </button>
                    ))}
                  </div>
                  {/* Texto */}
                  {editLayout === 'expandido' ? (
                    <textarea
                      className="w-full text-xs border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none"
                      rows={4} maxLength={2000} value={editText} onChange={e => setEditText(e.target.value)}
                    />
                  ) : (
                    <input
                      className="w-full text-xs border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-1.5 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      maxLength={300} value={editText} onChange={e => setEditText(e.target.value)}
                    />
                  )}
                  <div className="flex gap-1.5 justify-end">
                    <button onClick={() => setEditingIdx(null)}
                      className="text-[10px] px-2.5 py-1 rounded-lg border border-gray-300 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
                      Cancelar
                    </button>
                    <button
                      onClick={async () => {
                        if (!editText.trim()) return;
                        const next: AvisoList = avisos.map((av, idx) =>
                          idx === i ? { ...av, text: editText.trim(), area: editArea, layout: editLayout } : av
                        );
                        await saveAvisos(next);
                        setEditingIdx(null);
                      }}
                      disabled={avisoSaving || !editText.trim()}
                      className="text-[10px] px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white font-semibold rounded-lg flex items-center gap-1 disabled:opacity-40 transition-colors"
                    >
                      <Check size={10} /> Salvar
                    </button>
                  </div>
                </div>
              ) : (
                <div key={i} className="flex items-center gap-2 bg-amber-50 dark:bg-amber-900/20 rounded-lg px-3 py-1.5">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-amber-800 dark:text-amber-300 truncate">{a.text}</p>
                    <p className="text-[10px] text-amber-500 mt-0.5">
                      {AVISO_AREAS.find(ar => ar.value === (a.area ?? 'todos'))?.emoji}{' '}
                      {AVISO_AREAS.find(ar => ar.value === (a.area ?? 'todos'))?.label}
                      {a.layout === 'expandido' && ' · ☰ Expandido'}
                    </p>
                  </div>
                  <button
                    onClick={() => { setEditingIdx(i); setEditText(a.text); setEditArea(a.area ?? 'todos'); setEditLayout(a.layout ?? 'compact'); }}
                    className="shrink-0 text-amber-400 hover:text-amber-600 transition-colors"
                  >
                    <Pencil size={12} />
                  </button>
                  <button
                    onClick={async () => {
                      const next: AvisoList = avisos.filter((_, idx) => idx !== i);
                      await saveAvisos(next);
                    }}
                    className="shrink-0 text-amber-400 hover:text-red-500 transition-colors"
                  >
                    <X size={12} />
                  </button>
                </div>
              )
            ) : null)}

            {/* Frases prontas + seletor de área */}
            {avisos.filter(a => a.active && a.text.trim()).length < 5 && (
              <div className="space-y-1.5">

                {/* Seletor de área */}
                <div className="flex flex-wrap gap-1">
                  {AVISO_AREAS.map(ar => (
                    <button
                      key={ar.value}
                      onClick={() => setAvisoArea(ar.value)}
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-colors ${
                        avisoArea === ar.value
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-white text-gray-500 border-gray-300 hover:border-amber-400 hover:text-amber-600 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600'
                      }`}
                    >
                      {ar.emoji} {ar.label}
                    </button>
                  ))}
                </div>

                {/* Seletor de layout */}
                <div className="flex gap-1.5 items-center">
                  <span className="text-[10px] text-gray-400 font-medium">Layout:</span>
                  {(['compact', 'expandido'] as AvisoLayout[]).map(l => (
                    <button
                      key={l}
                      onClick={() => setAvisoLayout(l)}
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border transition-colors ${
                        avisoLayout === l
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-white text-gray-500 border-gray-300 hover:border-amber-400 hover:text-amber-600 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600'
                      }`}
                    >
                      {l === 'compact' ? '▬ Compacto' : '☰ Expandido'}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <button
                    onClick={() => setAvisoPresetsOpen(o => !o)}
                    className="w-full text-left text-xs px-3 py-1.5 rounded-lg border border-dashed border-amber-400 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors flex items-center gap-1"
                  >
                    <Megaphone size={11} /> Escolher frase pronta…
                  </button>
                  {avisoPresetsOpen && (
                    <div className="absolute left-0 right-0 mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-lg z-50 max-h-52 overflow-y-auto">
                      {FRASES_PRONTAS.map((f, i) => (
                        <button
                          key={i}
                          onClick={() => { setAvisoCustom(f); setAvisoPresetsOpen(false); }}
                          className="w-full text-left px-3 py-2 text-xs text-gray-700 dark:text-gray-300 hover:bg-amber-50 dark:hover:bg-amber-900/20 border-b border-gray-100 dark:border-gray-700 last:border-0 transition-colors"
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  {avisoLayout === 'expandido' ? (
                    <textarea
                      className="w-full text-xs border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none"
                      placeholder="Escreva o comunicado completo (parágrafos são preservados)…"
                      rows={5}
                      maxLength={2000}
                      value={avisoCustom}
                      onChange={e => setAvisoCustom(e.target.value)}
                    />
                  ) : (
                    <input
                      className="w-full text-xs border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-1.5 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      placeholder="Ou escreva um comunicado pontual…"
                      maxLength={300}
                      value={avisoCustom}
                      onChange={e => setAvisoCustom(e.target.value)}
                      onKeyDown={async e => {
                        if (e.key === 'Enter' && avisoCustom.trim()) {
                          const next: AvisoList = [...avisos.filter(a => a.text.trim()), { text: avisoCustom.trim(), active: true, area: avisoArea, layout: avisoLayout }];
                          await saveAvisos(next);
                          setAvisoCustom(''); setAvisoDismissed(false); setAvisoLayout('compact');
                        }
                      }}
                    />
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-gray-400">{avisoCustom.length}/{avisoLayout === 'expandido' ? 2000 : 300}</span>
                    <button
                      onClick={async () => {
                        if (!avisoCustom.trim()) return;
                        const next: AvisoList = [...avisos.filter(a => a.text.trim()), { text: avisoCustom.trim(), active: true, area: avisoArea, layout: avisoLayout }];
                        await saveAvisos(next);
                        setAvisoCustom(''); setAvisoDismissed(false); setAvisoLayout('compact');
                      }}
                      disabled={avisoSaving || !avisoCustom.trim()}
                      className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold rounded-lg flex items-center gap-1 disabled:opacity-40 transition-colors"
                    >
                      <Check size={11} /> Adicionar
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeAvisos.length > 0 && (
              <button
                onClick={async () => { await saveAvisos([]); setAvisoEditing(false); setAvisoDismissed(false); }}
                className="text-[10px] text-red-400 hover:text-red-600 transition-colors"
              >
                Limpar todos os comunicados
              </button>
            )}
          </div>
        ) : (
          <button
            onClick={() => setAvisoEditing(true)}
            className="flex items-center gap-1 text-[10px] text-gray-400 hover:text-amber-500 transition-colors mb-2"
          >
            <Pencil size={10} /> {activeAvisos.length > 0 ? `Gerenciar comunicados (${activeAvisos.length})` : 'Adicionar comunicado'}
          </button>
        )}
      </div>
    );
  })();

  // ── Bloco: Chamadas ──────────────────────────────────────────────────────────
  const chamadasHoje = chamadas;
  const pendentes    = chamadasHoje.filter(c => c.status === 'pendente').length;
  const finalizadas  = chamadasHoje.filter(c => c.status === 'finalizado').length;
  const comEspera    = chamadasHoje.filter(c => c.tempoEspera);
  const avgEspera    = comEspera.length
    ? Math.round(comEspera.reduce((s, c) => s + parseTempoSec(c.tempoEspera), 0) / comEspera.length)
    : 0;
  const avgMin       = Math.floor(avgEspera / 60);
  const avgSec       = avgEspera % 60;
  const demoradas    = chamadasHoje.filter(c => parseTempoSec(c.tempoEspera) >= 180).length;

  const setoresCount = chamadasHoje.reduce<Record<string, number>>((acc, c) => {
    if (c.setor) acc[c.setor] = (acc[c.setor] ?? 0) + 1;
    return acc;
  }, {});
  const setoresTop = Object.entries(setoresCount).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const maxSetor   = setoresTop[0]?.[1] ?? 1;

  // Setores com chamadas pendentes agora
  const setoresPendentes = [...new Set(
    chamadasHoje.filter(c => c.status === 'pendente' && c.setor).map(c => c.setor)
  )];

  // Chamadas pendentes — label: garçom > pulseira > setor
  const garconsPendentes = chamadasHoje
    .filter(c => c.status === 'pendente')
    .map(c => {
      const id = c.garcom || (c.mesa != null ? `${c.mesa}` : c.setor) || '—';
      return c.tempoEspera ? `${id} (${c.tempoEspera})` : id;
    });

  // Garçons com chamadas demoradas (≥60s) ainda pendentes
  const garconsDemorados = chamadasHoje
    .filter(c => c.status === 'pendente' && parseTempoSec(c.tempoEspera) >= 180)
    .map(c => {
      const id = c.garcom || (c.mesa != null ? `${c.mesa}` : c.setor) || '—';
      return `${id} (${c.tempoEspera})`;
    });

  // ── Escala: alerta + contadores para o blocoChamadas ─────────────────────────
  const agora = new Date();
  const hAgora = agora.getHours(), mAgora = agora.getMinutes();
  const depois09h = hAgora > 9 || (hAgora === 9 && mAgora >= 0);
  const escalaNaoValidada = depois09h && !escalaValidacao.validado;

  const beachPorSetorOv = BEACH_SETOR_GRUPOS.map(grupo => ({
    ...grupo,
    count: garconsDia.filter(g => g.area === 'beach' && grupo.setores.includes(g.setor ?? '')).length,
    subs: grupo.setores.length > 1
      ? BEACH_SETORES.filter(s => grupo.setores.includes(s.value)).map(s => ({
          label: s.label,
          count: garconsDia.filter(g => g.area === 'beach' && g.setor === s.value).length,
        })).filter(s => s.count > 0)
      : [],
  }));

  const blocoChamadas = (
    <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-gray-700">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Chamadas — Hoje</h2>
        {chamadasL && <span className="text-[10px] text-gray-400 animate-pulse">Carregando...</span>}
      </div>

      {/* Alerta escala não validada */}
      {escalaNaoValidada && (
        <div className="mb-3 flex items-center gap-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-lg px-3 py-2 text-amber-800 dark:text-amber-300 text-xs font-semibold">
          ⚠️ Líder não validou a escala de hoje
        </div>
      )}

      {/* Garçons em serviço quando validada */}
      {escalaValidacao.validado && totalGarcons > 0 && (
        <div className="mb-3 bg-teal-50 dark:bg-teal-900/20 border border-teal-100 dark:border-teal-800 rounded-lg px-3 py-2">
          <p className="text-[10px] font-semibold text-teal-700 dark:text-teal-400 uppercase tracking-wider mb-1.5">
            🛎️ Garçons em serviço — {totalGarcons}{totalEscala > 0 ? ` de ${totalEscala}` : ''}{totalEscala > 0 ? ` · ${Math.round((totalGarcons / totalEscala) * 100)}%` : ''}
          </p>
          <div className="flex flex-wrap gap-2">
            <span className="text-[10px] bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 font-semibold px-2 py-0.5 rounded-full">
              🛋️ Lounge: {totalGarconsLounge}
            </span>
            {beachPorSetorOv.map(s => (
              <span key={s.key} className="text-[10px] bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-semibold px-2 py-0.5 rounded-full">
                {s.emoji} {s.label}: {s.count}
                {s.subs.length > 0 && (
                  <span className="font-normal opacity-70 ml-1">({s.subs.map(sub => `${sub.label} ${sub.count}`).join(' · ')})</span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}


      {/* Stats na nova ordem: Pendentes · Demoradas · Finalizadas · Total */}
      <div className="grid grid-cols-4 gap-2 mb-3">
        {[
          { label: 'Pendentes',   val: pendentes,           color: 'text-amber-600 dark:text-amber-400' },
          { label: 'Demoradas',   val: demoradas,           color: demoradas > 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-800 dark:text-gray-200' },
          { label: 'Finalizadas', val: finalizadas,         color: 'text-green-600 dark:text-green-400' },
          { label: 'Total',       val: chamadasHoje.length, color: 'text-gray-800 dark:text-gray-200' },
        ].map(({ label, val, color }) => (
          <div key={label} className="text-center">
            <p className={`text-xl font-black ${color}`}>{val}</p>
            <p className="text-[9px] text-gray-400 uppercase tracking-wide mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Ticker — garçons com chamadas pendentes */}
      {garconsPendentes.length > 0 && (
        <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-lg px-2 py-1 mb-1 overflow-hidden">
          <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 shrink-0 uppercase tracking-wide">⚠ Mesas</span>
          <div className="flex-1 overflow-hidden relative">
            <div
              className="flex gap-4 whitespace-nowrap"
              style={{ animation: `ticker ${Math.max(8, garconsPendentes.length * 4)}s linear infinite` }}
            >
              {[...garconsPendentes, null, ...garconsPendentes, null].map((g, i) =>
                g === null
                  ? <span key={i} className="text-[9px] text-amber-400 dark:text-amber-600 mx-1 select-none">❯❯❯</span>
                  : <span key={i} className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">{g}</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Ticker — garçons com atendimento demorado */}
      {garconsDemorados.length > 0 && (
        <div className="flex items-center gap-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 rounded-lg px-2 py-1 mb-2 overflow-hidden">
          <span className="text-[9px] font-bold text-red-600 dark:text-red-400 shrink-0 uppercase tracking-wide">⏱ Demora</span>
          <div className="flex-1 overflow-hidden relative">
            <div
              className="flex gap-4 whitespace-nowrap"
              style={{ animation: `ticker ${Math.max(8, garconsDemorados.length * 4)}s linear infinite` }}
            >
              {[...garconsDemorados, null, ...garconsDemorados, null].map((g, i) =>
                g === null
                  ? <span key={i} className="text-[9px] text-red-400 dark:text-red-600 mx-1 select-none">❯❯❯</span>
                  : <span key={i} className="text-[10px] font-semibold text-red-700 dark:text-red-300">{g}</span>
              )}
            </div>
          </div>
        </div>
      )}

      {setoresPendentes.length > 0 && (
        <div className="flex items-center gap-1.5 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-lg px-3 py-1.5 mb-2">
          <span className="text-amber-500 text-xs shrink-0">⚠️</span>
          <p className="text-[11px] text-amber-800 dark:text-amber-300 font-medium leading-snug">
            <span className="font-semibold">Aguardando:</span>{' '}
            {setoresPendentes.length <= 3
              ? setoresPendentes.join(' · ')
              : `${setoresPendentes.slice(0, 3).join(' · ')} +${setoresPendentes.length - 3}`
            }
          </p>
        </div>
      )}

      {avgEspera > 0 && (
        <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-2 text-center">
          Tempo médio de espera: <span className="font-semibold text-gray-700 dark:text-gray-300">{avgMin}m {avgSec}s</span>
        </p>
      )}

      {/* Legenda compacta */}
      <div className="flex gap-3 mb-2">
        <span className="flex items-center gap-1 text-[9px] text-gray-400"><span className="w-2 h-2 rounded-full bg-green-500 inline-block"/>≤1min Arretado</span>
        <span className="flex items-center gap-1 text-[9px] text-gray-400"><span className="w-2 h-2 rounded-full bg-amber-400 inline-block"/>1–3min Oxente</span>
        <span className="flex items-center gap-1 text-[9px] text-gray-400"><span className="w-2 h-2 rounded-full bg-red-500 inline-block"/>≥3min Putz</span>
      </div>

      {setoresTop.length > 0 && (
        <div className="space-y-2 pt-1 border-t border-gray-100 dark:border-gray-700">
          {setoresTop.map(([setor, count]) => {
            const pct = Math.round((count / chamadasHoje.length) * 100);
            return (
            <div key={setor} className="flex items-center gap-2">
              <span className="text-[10px] text-gray-500 dark:text-gray-400 w-16 truncate shrink-0">{setor}</span>
              <div className="flex-1 bg-gray-100 dark:bg-gray-700 rounded-full h-2 overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${(count / maxSetor) * 100}%`, backgroundColor: '#3b82f6' }} />
              </div>
              <span className="text-[10px] font-semibold text-gray-700 dark:text-gray-300 w-6 text-right">{count}</span>
              <span className="text-[9px] text-gray-400 w-7 text-right">{pct}%</span>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* ── MOBILE: mesma estrutura do desktop em scroll vertical ────────── */}
      <div className="lg:hidden overflow-y-auto flex flex-col pb-20">
        {bannerAviso}
        <div className="p-3 flex flex-col gap-3">

        {/* RECEITA */}
        <p className="text-[9px] font-semibold text-gray-400 uppercase tracking-wider px-1">Receita</p>

        {blocoAoVivo}

        {blocoJaVendido}

        {/* OCUPAÇÃO */}
        <p className="text-[9px] font-semibold text-gray-400 uppercase tracking-wider px-1 mt-1">Ocupação</p>

        {blocoOcupacao}

        {blocoCheckin}

        {/* CHAMADAS */}
        <p className="text-[9px] font-semibold text-gray-400 uppercase tracking-wider px-1 mt-1">Atendimento</p>

        {blocoChamadas}

        {/* REPUTAÇÃO */}
        <p className="text-[9px] font-semibold text-gray-400 uppercase tracking-wider px-1 mt-1">Reputação</p>

        {blocoSatisfacao}

        {blocoNPS}

        <ReviewsTicker surveyData={survey} />

        {blocoStaffRanking}

        </div>{/* fecha div p-3 flex flex-col */}
      </div>

      {/* ── DESKTOP: grid ───────────────────────────────────────────────── */}
      <div className="hidden lg:flex flex-col overflow-y-auto">
        {bannerAviso}
        <div className="px-4 pt-1 pb-8">
          <div className="grid grid-cols-3 gap-3 w-full">

            {/* Coluna 1 — Receita + Chamadas */}
            <div className="flex flex-col gap-3">
              {blocoAoVivo}
              {blocoJaVendido}
              {blocoChamadas}
            </div>

            {/* Coluna 2 — Ocupação + Check-in */}
            <div className="flex flex-col gap-3">
              {blocoOcupacao}
              {blocoCheckin}
            </div>

            {/* Coluna 3 — Reputação */}
            <div className="flex flex-col gap-3">
              {blocoSatisfacao}
              {blocoNPS}
              <ReviewsTicker surveyData={survey} />
              {blocoStaffRanking}
            </div>

          </div>
        </div>
      </div>
    </>
  );
}
