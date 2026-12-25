import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MapPin, X, LogOut, ArrowRight, Megaphone, Waves } from 'lucide-react';
import clsx from 'clsx';
import { useBeachTables, MesaEstado, MesaConfig, AREAS, AREA_COLORS } from '../hooks/useBeachTables';
import { useOccupancy } from '../hooks/useOccupancy';
import { useAviso } from '../hooks/useAviso';
import mapaImg from '../assets/mapa-hibiscus-beach.webp';

const PIN_KEY     = 'hibiscus-garcom-auth';
const CORRECT_PIN = '12345';

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtTempo(horaOcupacao: string | null): string {
  if (!horaOcupacao) return '';
  const mins = Math.floor((Date.now() - new Date(horaOcupacao).getTime()) / 60000);
  if (mins < 60) return `${mins}min`;
  return `${Math.floor(mins / 60)}h ${mins % 60}min`;
}

function fmtHora(horaOcupacao: string | null): string {
  if (!horaOcupacao) return '';
  return new Date(horaOcupacao).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

// ── Portaria polling ──────────────────────────────────────────────────────────

function usePortaria() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetch('/api/portaria')
        .then(r => { if (!r.ok) throw new Error(); return r.json(); })
        .then((j: any) => { if (!cancelled) setCount(Number(j.count ?? 0)); })
        .catch(() => {});
    load();
    const id = setInterval(load, 30_000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);
  return count;
}

// ── PIN screen ────────────────────────────────────────────────────────────────

function PinScreen({ onAuth }: { onAuth: () => void }) {
  const [pin, setPin]   = useState('');
  const [erro, setErro] = useState(false);

  const handleDigit = (d: string) => {
    if (pin.length >= 5) return;
    const next = pin + d;
    setPin(next);
    setErro(false);
    if (next.length === 5) {
      if (next === CORRECT_PIN) { sessionStorage.setItem(PIN_KEY, '1'); onAuth(); }
      else setTimeout(() => { setPin(''); setErro(true); }, 300);
    }
  };

  const digits = ['1','2','3','4','5','6','7','8','9','','0','⌫'];

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-6">
      <div className="mb-8 text-center">
        <div className="w-14 h-14 bg-emerald-500 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-lg shadow-emerald-200">
          <MapPin size={28} className="text-white" />
        </div>
        <h1 className="text-xl font-bold text-gray-800">Mapa Beach</h1>
        <p className="text-sm text-gray-400 mt-1">Digite o PIN para entrar</p>
      </div>

      <div className="flex gap-3 mb-8">
        {[0,1,2,3,4].map(i => (
          <div key={i} className={clsx(
            'w-4 h-4 rounded-full border-2 transition-all duration-150',
            pin.length > i
              ? erro ? 'bg-red-400 border-red-400' : 'bg-emerald-500 border-emerald-500'
              : 'bg-transparent border-gray-300',
          )} />
        ))}
      </div>

      {erro && <p className="text-xs text-red-400 mb-4 -mt-4">PIN incorreto, tente novamente</p>}

      <div className="grid grid-cols-3 gap-3 w-full max-w-xs">
        {digits.map((d, i) => (
          d === '' ? <div key={i} /> :
          d === '⌫' ? (
            <button key={i} onClick={() => setPin(p => p.slice(0, -1))}
              className="h-14 rounded-2xl bg-gray-200 text-gray-500 text-xl font-medium flex items-center justify-center active:bg-gray-300 transition-colors">
              ⌫
            </button>
          ) : (
            <button key={i} onClick={() => handleDigit(d)}
              className="h-14 rounded-2xl bg-white text-gray-800 text-xl font-semibold shadow-sm border border-gray-200 active:bg-gray-100 transition-colors">
              {d}
            </button>
          )
        ))}
      </div>
    </div>
  );
}

// ── Modal da Mesa ─────────────────────────────────────────────────────────────

function MesaModal({
  numero, estado, onClose, onOcupar, onLiberar,
}: {
  numero: string;
  estado: MesaEstado | undefined;
  onClose: () => void;
  onOcupar: (n: string, c: number) => void;
  onLiberar: (n: string) => void;
}) {
  const [confirmLiberar, setConfirmLiberar] = useState(false);
  const status = estado?.status ?? 'livre';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative bg-white rounded-t-3xl shadow-xl w-full max-w-sm p-6 z-10 pb-8">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <MapPin size={20} className="text-emerald-500" />
            <h2 className="text-lg font-bold text-gray-800">Mesa {numero.replace(/^0+/, '')}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full bg-gray-100 text-gray-400">
            <X size={18} />
          </button>
        </div>

        <div className={clsx(
          'inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-semibold mb-5',
          status === 'ocupada' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500',
        )}>
          <span className={clsx('w-2 h-2 rounded-full', status === 'ocupada' ? 'bg-blue-800' : 'bg-gray-400')} />
          {status === 'ocupada' ? 'OCUPADA' : 'LIVRE'}
        </div>

        {status === 'ocupada' ? (
          <>
            {estado?.horaOcupacao && (
              <div className="bg-gray-50 rounded-xl p-3 mb-5 text-sm space-y-1">
                <div className="flex justify-between text-gray-400">
                  <span>Ocupada desde</span>
                  <span className="font-medium text-gray-700">{fmtHora(estado.horaOcupacao)}</span>
                </div>
                <div className="flex justify-between text-gray-400">
                  <span>Tempo na mesa</span>
                  <span className="font-medium text-gray-700">{fmtTempo(estado.horaOcupacao)}</span>
                </div>
              </div>
            )}
            {!confirmLiberar ? (
              <button onClick={() => setConfirmLiberar(true)}
                className="w-full py-3.5 rounded-2xl bg-red-500 text-white text-base font-bold active:bg-red-600 transition-colors">
                Liberar mesa
              </button>
            ) : (
              <div className="border border-red-200 rounded-2xl p-4 text-center space-y-3">
                <p className="text-sm font-medium text-gray-600">Confirmar liberação?</p>
                <div className="flex gap-2">
                  <button onClick={() => { onLiberar(numero); onClose(); }}
                    className="flex-1 py-3 rounded-xl bg-red-500 text-white font-bold active:bg-red-600">Sim</button>
                  <button onClick={() => setConfirmLiberar(false)}
                    className="flex-1 py-3 rounded-xl bg-gray-100 text-gray-600 font-bold active:bg-gray-200">Não</button>
                </div>
              </div>
            )}
          </>
        ) : (
          <button onClick={() => { onOcupar(numero, 0); onClose(); }}
            className="w-full py-3.5 rounded-2xl bg-emerald-500 text-white text-base font-bold active:bg-emerald-600 transition-colors">
            Ocupar mesa
          </button>
        )}
      </div>
    </div>
  );
}

// ── Marcador readonly no mapa ─────────────────────────────────────────────────

function MapaDot({ mesa, estado, size, onPress }: { mesa: MesaConfig; estado: MesaEstado | undefined; size: number; onPress: () => void }) {
  const status = estado?.status ?? 'livre';
  return (
    <button
      onClick={onPress}
      style={{ left: `${mesa.x}%`, top: `${mesa.y}%` }}
      className="absolute -translate-x-1/2 -translate-y-1/2"
    >
      <div
        style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
        className={clsx(
          'rounded-full flex items-center justify-center font-bold text-white leading-none shadow active:scale-110 transition-transform',
          status === 'ocupada' ? 'bg-blue-800' : 'bg-gray-400',
        )}
      >
        {mesa.numero.replace(/^0+/, '')}
      </div>
    </button>
  );
}

// ── GarcomApp ─────────────────────────────────────────────────────────────────

function GarcomApp() {
  const [searchParams] = useSearchParams();
  const { tables, estado, markerSize, ocuparMesa, liberarMesa } = useBeachTables();
  const [occupancy] = useOccupancy();
  const portaria    = usePortaria();
  const { avisos }  = useAviso();

  const activeAvisos = avisos.filter(a => a.active && a.text.trim() && (!a.area || a.area === 'todos'));
  const [ticker, setTicker] = useState(0);
  const [fade,   setFade]   = useState(true);

  useEffect(() => {
    if (activeAvisos.length <= 1) return;
    const id = setInterval(() => {
      setFade(false);
      setTimeout(() => { setTicker(t => (t + 1) % activeAvisos.length); setFade(true); }, 300);
    }, 5000);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAvisos.length]);

  const [modal, setModal]   = useState<string | null>(null);
  const [irMesa, setIrMesa] = useState('');
  const [ate, setAte]       = useState('');
  const [confirmRange, setConfirmRange] = useState<{ mesas: string[]; acao: 'ocupar' | 'liberar' } | null>(null);
  const [loadingRange, setLoadingRange] = useState(false);
  const [imgAspect, setImgAspect] = useState<number | null>(null);
  const [dotSize, setDotSize] = useState<number>(() => {
    try { return Number(localStorage.getItem('garcom-dot-size') ?? '12') || 12; } catch { return 12; }
  });
  const containerRef = useRef<HTMLDivElement>(null!);
  const inputRef     = useRef<HTMLInputElement>(null);

  const changeDotSize = (delta: number) => {
    setDotSize(prev => {
      const next = Math.max(4, Math.min(20, prev + delta));
      try { localStorage.setItem('garcom-dot-size', String(next)); } catch { /* */ }
      return next;
    });
  };

  useEffect(() => {
    const m = searchParams.get('mesa');
    if (m) setModal(m.padStart(3, '0'));
  }, [searchParams]);

  const mesaByNum = useCallback((raw: string) => {
    const n = raw.trim().replace(/^0+/, '');
    return tables.find(t => t.numero.replace(/^0+/, '') === n);
  }, [tables]);

  const handleIrMesa = useCallback(() => {
    if (ate.trim()) {
      const de  = parseInt(irMesa.trim(), 10);
      const ateN = parseInt(ate.trim(), 10);
      if (isNaN(de) || isNaN(ateN) || de > ateN) return;
      const mesas = tables
        .filter(t => { const n = parseInt(t.numero, 10); return n >= de && n <= ateN; })
        .map(t => t.numero);
      if (mesas.length === 0) return;
      setConfirmRange({ mesas, acao: 'ocupar' });
      return;
    }
    const found = mesaByNum(irMesa);
    if (found) { setModal(found.numero); setIrMesa(''); inputRef.current?.blur(); }
  }, [irMesa, ate, tables, mesaByNum]);

  const handleConfirmRange = useCallback(async () => {
    if (!confirmRange) return;
    setLoadingRange(true);
    for (const num of confirmRange.mesas) {
      if (confirmRange.acao === 'ocupar') await ocuparMesa(num, 1);
      else await liberarMesa(num);
    }
    setLoadingRange(false);
    setConfirmRange(null);
    setIrMesa('');
    setAte('');
  }, [confirmRange, ocuparMesa, liberarMesa]);

  const handleLogout = () => { sessionStorage.removeItem(PIN_KEY); window.location.reload(); };

  // Stats
  const loungeReservado = (idx: number) =>
    (occupancy.lounges[idx] ?? 0) === 0 &&
    (occupancy.reservasHoje ?? []).some(r => r.loungeIdx === idx && (r.status === 'reserva' || r.status === 'confirmada'));
  const loungesTotal = occupancy.lounges.reduce((a, b) => a + b, 0);
  const naCasa       = occupancy.beach + loungesTotal;
  const gap          = portaria !== null ? Math.max(0, portaria - naCasa) : null;
  const ocupadas     = Object.values(estado).filter(e => e.status === 'ocupada').length;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col pb-6">

      {/* Header */}
      <header className="bg-white px-4 py-3 flex items-center justify-between sticky top-0 z-10 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-emerald-500 rounded-xl flex items-center justify-center shadow">
            <MapPin size={16} className="text-white" />
          </div>
          <div>
            <p className="text-sm font-bold text-gray-800 leading-tight">Mapa Beach</p>
            <p className="text-[10px] text-gray-400 leading-tight">{ocupadas} ocupadas · {tables.length - ocupadas} livres</p>
          </div>
        </div>
        <button onClick={handleLogout} className="p-2 rounded-xl text-gray-400 active:bg-gray-100">
          <LogOut size={18} />
        </button>
      </header>

      {/* Comunicados */}
      {activeAvisos.length > 0 && (
        <div className="mx-4 mt-3 flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
          <Megaphone size={14} className="text-amber-500 shrink-0" />
          <p
            className="flex-1 text-xs text-amber-700 font-medium leading-snug transition-opacity duration-300"
            style={{ opacity: fade ? 1 : 0 }}
          >
            {activeAvisos[ticker % activeAvisos.length]?.text}
          </p>
          {activeAvisos.length > 1 && (
            <span className="text-[10px] text-amber-500 shrink-0">
              {(ticker % activeAvisos.length) + 1}/{activeAvisos.length}
            </span>
          )}
        </div>
      )}

      <div className="flex flex-col gap-3 px-4 pt-4">

        {/* Clube */}
        <div className="bg-white rounded-2xl p-4 grid grid-cols-2 gap-3 shadow-sm border border-gray-100">
          {[
            { label: 'Portaria',  value: portaria ?? '—', color: 'text-gray-800' },
            { label: 'Na Casa',   value: naCasa,          color: 'text-blue-600' },
            { label: 'GAP',       value: gap ?? '—',      color: gap && gap > 0 ? 'text-red-500' : 'text-gray-300' },
            { label: 'Parceiros', value: occupancy.parceiros, color: 'text-yellow-500' },
          ].map(({ label, value, color }) => (
            <div key={label} className="flex flex-col gap-0.5">
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">{label}</p>
              <span className={clsx('text-2xl font-black tabular-nums leading-none', color)}>{value}</span>
            </div>
          ))}
        </div>

        {/* Áreas */}
        {AREAS.some(a => tables.some(t => t.area === a)) && (
          <div className="bg-white rounded-2xl p-4 flex flex-col gap-2.5 shadow-sm border border-gray-100">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Áreas</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
              {AREAS.map(area => {
                const mesas = tables.filter(t => t.area === area);
                const total = mesas.length;
                if (total === 0) return null;
                const ocup = mesas.filter(t => estado[t.numero]?.status === 'ocupada').length;
                const pct  = Math.round((ocup / total) * 100);
                return (
                  <div key={area} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: AREA_COLORS[area].dot }} />
                        <p className="text-[9px] text-gray-500 truncate leading-none">{area}</p>
                      </div>
                      <span className="text-[10px] font-bold text-gray-700 tabular-nums shrink-0">{ocup}/{total} <span className="text-gray-400">{pct}%</span></span>
                    </div>
                    <div className="w-full h-1 bg-gray-200 rounded-full overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: AREA_COLORS[area].dot }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Lounges */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
          <div className="flex items-center gap-2 mb-3">
            <Waves size={13} className="text-gray-400" />
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Lounges</p>
          </div>
          {/* Frente Mar */}
          <p className="text-[9px] text-gray-400 uppercase tracking-wider mb-1">Frente Mar</p>
          <div className="grid grid-cols-7 gap-1 mb-2">
            {[0,2,4,6,8,10,12].map((idx, pos) => {
              const n = 501 + idx; const c = occupancy.lounges[idx] ?? 0;
              return (
                <div key={pos} className={clsx('rounded-lg py-1 flex flex-col items-center', c > 10 ? 'bg-red-100' : c > 0 ? 'bg-emerald-50' : loungeReservado(idx) ? 'bg-blue-50 border border-dashed border-blue-300' : 'bg-gray-100')}>
                  <span className={clsx('text-[8px] leading-none', loungeReservado(idx) ? 'text-blue-500' : 'text-gray-400')}>{n}</span>
                  <span className={clsx('text-xs font-bold leading-snug', c > 10 ? 'text-red-600' : c > 0 ? 'text-emerald-600' : loungeReservado(idx) ? 'text-blue-600' : 'text-gray-300')}>{loungeReservado(idx) ? '📋' : c}</span>
                </div>
              );
            })}
          </div>
          {/* Atrás */}
          <p className="text-[9px] text-gray-400 uppercase tracking-wider mb-1">Atrás</p>
          <div className="grid grid-cols-7 gap-1 mb-2">
            {[1,3,5,7,9,11,13].map((idx, pos) => {
              const n = 501 + idx; const c = occupancy.lounges[idx] ?? 0;
              return (
                <div key={pos} className={clsx('rounded-lg py-1 flex flex-col items-center', c > 10 ? 'bg-red-100' : c > 0 ? 'bg-emerald-50' : loungeReservado(idx) ? 'bg-blue-50 border border-dashed border-blue-300' : 'bg-gray-100')}>
                  <span className={clsx('text-[8px] leading-none', loungeReservado(idx) ? 'text-blue-500' : 'text-gray-400')}>{n}</span>
                  <span className={clsx('text-xs font-bold leading-snug', c > 10 ? 'text-red-600' : c > 0 ? 'text-emerald-600' : loungeReservado(idx) ? 'text-blue-600' : 'text-gray-300')}>{loungeReservado(idx) ? '📋' : c}</span>
                </div>
              );
            })}
          </div>
          {/* Outros */}
          <p className="text-[9px] text-gray-400 uppercase tracking-wider mb-1">Outros</p>
          <div className="grid grid-cols-7 gap-1 mb-2">
            {[
              { label: 'Anx', idx: 14 },
              { label: 'Prime', idx: 15 },
            ].map(({ label, idx }) => {
              const c = occupancy.lounges[idx] ?? 0;
              return (
                <div key={idx} className={clsx('rounded-lg py-1 flex flex-col items-center', (idx === 15 ? c > 8 : c > 10) ? 'bg-red-100' : c > 0 ? (idx === 15 ? 'bg-yellow-50' : 'bg-emerald-50') : loungeReservado(idx) ? 'bg-blue-50 border border-dashed border-blue-300' : 'bg-gray-100')}>
                  <span className={clsx('text-[8px] leading-none', loungeReservado(idx) ? 'text-blue-500' : 'text-gray-400')}>{label}</span>
                  <span className={clsx('text-xs font-bold leading-snug', (idx === 15 ? c > 8 : c > 10) ? 'text-red-600' : c > 0 ? (idx === 15 ? 'text-yellow-600' : 'text-emerald-600') : loungeReservado(idx) ? 'text-blue-600' : 'text-gray-300')}>{loungeReservado(idx) ? '📋' : c}</span>
                </div>
              );
            })}
          </div>
          <div className="flex justify-end pt-1 border-t border-gray-100">
            {(occupancy.reservasHoje ?? []).some(r => r.status === 'reserva' || r.status === 'confirmada') && (
              <span className="text-[9px] text-blue-500 mr-auto">📋 = reservado</span>
            )}
            <span className="text-[9px] text-gray-400">Total lounges: </span>
            <span className="text-[9px] font-bold text-gray-500 ml-1">{(occupancy.lounges ?? []).reduce((a: number, b: number) => a + b, 0)}</span>
          </div>
        </div>

        {/* Seletor De → Até */}
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">Mesa individual ou intervalo (de → até)</p>
          <div className="flex gap-2 w-full items-center">
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              value={irMesa}
              onChange={e => setIrMesa(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleIrMesa()}
              placeholder="De"
              className="w-0 flex-1 text-xl font-black text-gray-800 bg-gray-100 rounded-xl px-3 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-gray-300"
            />
            <input
              type="text"
              inputMode="numeric"
              value={ate}
              onChange={e => setAte(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleIrMesa()}
              placeholder="Até"
              className="w-0 flex-1 text-xl font-black text-gray-800 bg-gray-100 rounded-xl px-3 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder-gray-300"
            />
            <button
              onClick={handleIrMesa}
              className="shrink-0 w-14 rounded-xl bg-emerald-500 text-white font-bold active:bg-emerald-600 transition-colors flex items-center justify-center h-[52px]"
            >
              <ArrowRight size={22} />
            </button>
          </div>
        </div>

        {/* Mapa */}
        <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100">
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Mapa</p>
            <div className="flex items-center gap-1">
              <button onClick={() => changeDotSize(-2)}
                className="w-6 h-6 rounded-lg bg-gray-100 text-gray-500 text-sm font-bold flex items-center justify-center active:bg-gray-200">−</button>
              <span className="text-[9px] text-gray-400 tabular-nums w-7 text-center">{dotSize}px</span>
              <button onClick={() => changeDotSize(2)}
                className="w-6 h-6 rounded-lg bg-gray-100 text-gray-500 text-sm font-bold flex items-center justify-center active:bg-gray-200">+</button>
            </div>
          </div>
          <div className="flex items-center justify-center bg-gray-50 px-2 pb-3">
            <div
              ref={containerRef}
              style={{
                position: 'relative',
                ...(imgAspect
                  ? { aspectRatio: String(imgAspect), width: '100%' }
                  : { width: '100%', paddingBottom: '66%' }),
              }}
            >
              <img
                src={mapaImg}
                alt="Mapa Beach"
                draggable={false}
                className="absolute inset-0 w-full h-full object-contain select-none"
                onLoad={e => {
                  const img = e.currentTarget;
                  setImgAspect(img.naturalWidth / img.naturalHeight);
                }}
              />
              {tables.map(mesa => (
                <MapaDot
                  key={mesa.numero}
                  mesa={mesa}
                  estado={estado[mesa.numero]}
                  size={dotSize}
                  onPress={() => setModal(mesa.numero)}
                />
              ))}
            </div>
          </div>
        </div>

      </div>

      <footer className="mt-4 text-center py-2 text-[10px] text-gray-300 select-none">
        Desenvolvido por <a href="https://h8publi.com.br" target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline">H8 Publi</a>
      </footer>

      {confirmRange && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => !loadingRange && setConfirmRange(null)} />
          <div className="relative bg-white rounded-t-3xl shadow-xl w-full max-w-sm p-6 z-10 pb-8">
            <h2 className="text-lg font-bold text-gray-800 mb-2">Ocupar {confirmRange.mesas.length} mesas?</h2>
            <p className="text-sm text-gray-400 mb-5">
              Mesas {parseInt(confirmRange.mesas[0], 10)} → {parseInt(confirmRange.mesas[confirmRange.mesas.length - 1], 10)}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => !loadingRange && setConfirmRange(null)}
                disabled={loadingRange}
                className="flex-1 py-3 rounded-xl bg-gray-100 text-gray-600 font-bold active:bg-gray-200 disabled:opacity-40"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmRange}
                disabled={loadingRange}
                className="flex-1 py-3 rounded-xl bg-emerald-500 text-white font-bold active:bg-emerald-600 disabled:opacity-70 flex items-center justify-center gap-2"
              >
                {loadingRange ? (
                  <><svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>Registrando…</>
                ) : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {modal && (
        <MesaModal
          numero={modal}
          estado={estado[modal]}
          onClose={() => setModal(null)}
          onOcupar={ocuparMesa}
          onLiberar={liberarMesa}
        />
      )}
    </div>
  );
}

// ── Entry ─────────────────────────────────────────────────────────────────────

export function Garcom() {
  const [authed, setAuthed] = useState(() => sessionStorage.getItem(PIN_KEY) === '1');
  if (!authed) return <PinScreen onAuth={() => setAuthed(true)} />;
  return <GarcomApp />;
}
