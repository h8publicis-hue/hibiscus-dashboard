import { useState, useRef, useCallback, useEffect } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, Megaphone } from 'lucide-react';
import clsx from 'clsx';
import { useBeachTables, MesaConfig, MesaEstado, AREAS, AREA_COLORS } from '../hooks/useBeachTables';
import { useOccupancy } from '../hooks/useOccupancy';
import { useAviso } from '../hooks/useAviso';
import mapaImg from '../assets/mapa-hibiscus-beach.webp';

// ── Portaria polling (igual ao Overview) ─────────────────────────────────────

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

// ── Boxes superiores ──────────────────────────────────────────────────────────

interface BoxProps { label: string; value: string | number; sub?: string; color?: string; border?: string }

function Box({ label, value, sub, color = 'text-gray-800', border = 'border-gray-200' }: BoxProps) {
  return (
    <div className={clsx('bg-white rounded-xl border-2 px-3 py-2 flex flex-col gap-0.5 shadow-sm', border)}>
      <p className="text-[9px] font-semibold text-gray-400 uppercase tracking-widest">{label}</p>
      <p className={clsx('text-xl font-black tabular-nums leading-none', color)}>{value}</p>
      {sub && <p className="text-[9px] text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

// ── Marcador de mesa (readonly) ───────────────────────────────────────────────

function TableDot({ mesa, estado, size }: { mesa: MesaConfig; estado: MesaEstado | undefined; size: number }) {
  const status = estado?.status ?? 'livre';
  return (
    <div
      style={{ left: `${mesa.x}%`, top: `${mesa.y}%` }}
      className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none select-none"
    >
      <div
        style={{ width: size, height: size, fontSize: Math.max(7, Math.round(size * 0.38)) }}
        className={clsx(
          'rounded-full flex items-center justify-center font-bold text-white leading-none shadow',
          status === 'ocupada' ? 'bg-blue-800' : 'bg-gray-400',
        )}
      >
        {mesa.numero.replace(/^0+/, '')}
      </div>
    </div>
  );
}

// ── MapaKds ───────────────────────────────────────────────────────────────────

export function MapaKds() {
  const { tables, estado, markerSize } = useBeachTables();
  const [occupancy]        = useOccupancy();
  const portaria           = usePortaria();
  const { avisos }         = useAviso();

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

  const [zoom, setZoom]           = useState(1);
  const [pan, setPan]             = useState({ x: 0, y: 0 });
  const [dragging, setDragging]   = useState(false);
  const [panStart, setPanStart]   = useState({ mx: 0, my: 0, px: 0, py: 0 });
  const [imgAspect, setImgAspect] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null!);

  // ── Cálculos ─────────────────────────────────────────────────────────────────

  const loungesTotal = occupancy.lounges.reduce((a, b) => a + b, 0);
  const naCasa       = occupancy.beach + loungesTotal;
  const gap          = portaria !== null ? Math.max(0, portaria - naCasa) : null;

  const ocupadas  = Object.values(estado).filter(e => e.status === 'ocupada').length;
  const livres    = tables.length - ocupadas;
  const clientes  = Object.values(estado).reduce((s, e) => s + (e.quantidadeClientes ?? 0), 0);
  const taxa      = tables.length > 0 ? Math.round((ocupadas / tables.length) * 100) : 0;

  // ── Zoom / pan ────────────────────────────────────────────────────────────────

  const handleZoom = (delta: number) => setZoom(z => Math.max(0.5, Math.min(4, z + delta)));
  const handleReset = () => { setZoom(1); setPan({ x: 0, y: 0 }); };

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    setDragging(true);
    setPanStart({ mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y });
  }, [pan]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragging) return;
    setPan({ x: panStart.px + e.clientX - panStart.mx, y: panStart.py + e.clientY - panStart.my });
  }, [dragging, panStart]);

  const handleMouseUp = useCallback(() => setDragging(false), []);

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div className="h-screen bg-gray-900 flex flex-col overflow-hidden" style={{ userSelect: 'none' }}>

      {/* Header compacto */}
      <header className="shrink-0 bg-gray-900 px-4 py-1.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="Hibiscus"
            className="h-6 w-auto object-contain brightness-0 invert opacity-80"
            onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
          />
          <span className="text-xs font-bold text-white/70 tracking-wide">Mapa de Ocupação · Beach</span>
        </div>
        <span className="text-[9px] text-white/30">atualiza a cada 30s</span>
      </header>

      {/* Banner de comunicados */}
      {activeAvisos.length > 0 && (
        <div className="shrink-0 mx-3 mb-1 flex items-center gap-2 bg-amber-500/20 border border-amber-500/40 rounded-xl px-4 py-2">
          <Megaphone size={13} className="text-amber-400 shrink-0" />
          <p
            className="flex-1 text-xs text-amber-200 font-medium leading-snug text-center transition-opacity duration-300"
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

      {/* Área principal: painel fixo + mapa lado a lado */}
      <div className="flex-1 flex overflow-hidden min-h-0">

        {/* Painel lateral fixo */}
        <div className="w-60 shrink-0 flex flex-col gap-2 p-3 overflow-y-auto">

          {/* Bloco clube */}
          <div className="bg-gray-800 rounded-2xl p-3 flex flex-col gap-2.5">
            <p className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Clube</p>
            {[
              { label: 'Portaria',  value: portaria ?? '—', color: 'text-white' },
              { label: 'Na Casa',   value: naCasa,          color: 'text-blue-300', sub: `Beach ${occupancy.beach} · Lounge ${loungesTotal}` },
              { label: '– GAP',     value: gap ?? '—',      color: gap && gap > 0 ? 'text-red-400' : 'text-white/30' },
              { label: 'Parceiros', value: occupancy.parceiros, color: 'text-yellow-300' },
            ].map(({ label, value, color, sub }) => (
              <div key={label} className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[9px] text-white/40 leading-none truncate">{label}</p>
                  {sub && <p className="text-[8px] text-white/25 leading-none mt-0.5 truncate">{sub}</p>}
                </div>
                <span className={clsx('text-xl font-black tabular-nums leading-none shrink-0', color)}>{value}</span>
              </div>
            ))}
          </div>

          {/* Bloco mesas */}
          <div className="bg-gray-800 rounded-2xl p-3 flex flex-col gap-2.5">
            <p className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Mesas Beach</p>
            {[
              { label: 'Ocupadas', value: ocupadas,   color: 'text-red-400' },
              { label: 'Livres',   value: livres,     color: 'text-green-400' },
              { label: 'Clientes', value: clientes,   color: 'text-blue-300' },
              { label: 'Taxa',     value: `${taxa}%`, color: taxa >= 80 ? 'text-red-400' : taxa >= 50 ? 'text-yellow-300' : 'text-green-400' },
            ].map(({ label, value, color }) => (
              <div key={label} className="flex items-center justify-between gap-2">
                <p className="text-[9px] text-white/40 leading-none">{label}</p>
                <span className={clsx('text-xl font-black tabular-nums leading-none', color)}>{value}</span>
              </div>
            ))}
          </div>

          {/* Lounges */}
          <div className="bg-gray-800 rounded-2xl p-3 flex flex-col gap-2">
            <p className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Lounges</p>
            {/* Frente Mar: idx 0,2,4,6,8,10,12 → 501,503,505,507,509,511,513 */}
            <div className="flex flex-col gap-1">
              <p className="text-[8px] text-white/25 uppercase tracking-wider">Frente Mar</p>
              <div className="flex gap-1 flex-wrap">
                {[0,2,4,6,8,10,12].map(idx => {
                  const n = occupancy.lounges[idx] ?? 0;
                  return (
                    <div key={idx} className={clsx('flex flex-col items-center rounded-lg px-1.5 py-1 min-w-[26px]', n > 10 ? 'bg-red-600/40 border border-red-500/60' : n > 0 ? 'bg-green-600/30 border border-green-500/40' : 'bg-white/5')}>
                      <span className="text-[7px] text-white/30 leading-none">{501 + idx}</span>
                      <span className={clsx('text-xs font-black leading-none tabular-nums', n > 10 ? 'text-red-300' : n > 0 ? 'text-green-300' : 'text-white/20')}>{n}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            {/* Atrás: idx 1,3,5,7,9,11,13 → 502,504,506,508,510,512,514 */}
            <div className="flex flex-col gap-1">
              <p className="text-[8px] text-white/25 uppercase tracking-wider">Atrás</p>
              <div className="flex gap-1 flex-wrap">
                {[1,3,5,7,9,11,13].map(idx => {
                  const n = occupancy.lounges[idx] ?? 0;
                  return (
                    <div key={idx} className={clsx('flex flex-col items-center rounded-lg px-1.5 py-1 min-w-[26px]', n > 10 ? 'bg-red-600/40 border border-red-500/60' : n > 0 ? 'bg-green-600/30 border border-green-500/40' : 'bg-white/5')}>
                      <span className="text-[7px] text-white/30 leading-none">{501 + idx}</span>
                      <span className={clsx('text-xs font-black leading-none tabular-nums', n > 10 ? 'text-red-300' : n > 0 ? 'text-green-300' : 'text-white/20')}>{n}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            {/* Outros: idx 14=515 Anexo, 15=516 Prime */}
            <div className="flex gap-1 flex-wrap">
              {[{idx:14,label:'Anexo'},{idx:15,label:'Prime'}].map(({idx,label}) => {
                const n = occupancy.lounges[idx] ?? 0;
                return (
                  <div key={idx} className={clsx('flex flex-col items-center rounded-lg px-1.5 py-1 min-w-[30px]', idx === 15 ? (n > 8 ? 'bg-red-600/40 border border-red-500/60' : n > 0 ? 'bg-yellow-600/30 border border-yellow-500/50' : 'bg-yellow-900/20 border border-yellow-700/30') : n > 10 ? 'bg-red-600/40 border border-red-500/60' : n > 0 ? 'bg-green-600/30 border border-green-500/40' : 'bg-white/5')}>
                    <span className="text-[7px] text-white/30 leading-none">{label}</span>
                    <span className={clsx('text-xs font-black leading-none tabular-nums', idx === 15 ? 'text-yellow-300' : n > 10 ? 'text-red-300' : n > 0 ? 'text-green-300' : 'text-white/20')}>{n}</span>
                  </div>
                );
              })}
            </div>
            {/* Total */}
            <div className="flex items-center justify-between border-t border-white/10 pt-1.5 mt-0.5">
              <span className="text-[9px] text-white/40">Total clientes</span>
              <span className="text-lg font-black text-blue-300 tabular-nums">{loungesTotal}</span>
            </div>
          </div>

          {/* Áreas */}
          {AREAS.some(a => tables.some(t => t.area === a)) && (
            <div className="bg-gray-800 rounded-2xl p-3 flex flex-col gap-2">
              <p className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Áreas</p>
              {AREAS.map(area => {
                const mesas = tables.filter(t => t.area === area);
                const total = mesas.length;
                if (total === 0) return null;
                const ocup = mesas.filter(t => estado[t.numero]?.status === 'ocupada').length;
                const pct  = Math.round((ocup / total) * 100);
                return (
                  <div key={area} className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: AREA_COLORS[area].dot }} />
                        <p className="text-[9px] text-white/60 truncate leading-none">{area}</p>
                      </div>
                      <span className="text-[10px] font-bold text-white/80 tabular-nums shrink-0">{ocup}/{total} &nbsp;<span className="text-white/40">{pct}%</span></span>
                    </div>
                    <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: AREA_COLORS[area].dot }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Legenda + zoom */}
          <div className="bg-gray-800 rounded-2xl p-3 flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-[9px] text-white/50">
              <span className="w-2.5 h-2.5 rounded-full bg-gray-400 shrink-0" /> Livre
            </div>
            <div className="flex items-center gap-1.5 text-[9px] text-white/50">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-800 shrink-0" /> Ocupada
            </div>
            <div className="flex gap-1 mt-1">
              {[
                { icon: <ZoomOut size={11} />, fn: () => handleZoom(-0.2) },
                { icon: <ZoomIn  size={11} />, fn: () => handleZoom(0.2)  },
                { icon: <RotateCcw size={11} />, fn: handleReset          },
              ].map((b, i) => (
                <button key={i} onClick={b.fn}
                  className="flex-1 h-6 rounded-lg bg-white/10 text-white/60 flex items-center justify-center hover:bg-white/20 transition-colors">
                  {b.icon}
                </button>
              ))}
            </div>
          </div>

          {/* Crédito */}
          <p className="text-[8px] text-white/20 text-center mt-auto pt-2 pb-1 leading-tight">
            Tecnologia <a href="https://h8publi.com.br" target="_blank" rel="noopener noreferrer" className="hover:underline">H8 Publi</a>
          </p>
        </div>

        {/* Mapa — ocupa o restante */}
        <div
          className="flex-1 overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <div
            ref={containerRef}
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
              position: 'relative',
              ...(imgAspect
                ? { aspectRatio: String(imgAspect), maxWidth: '100%', maxHeight: '100%' }
                : { width: '100%', height: '100%' }),
            }}
          >
            <img
              src={mapaImg}
              alt="Mapa Beach"
              draggable={false}
              className="w-full h-full select-none block"
              onLoad={e => {
                const img = e.currentTarget;
                setImgAspect(img.naturalWidth / img.naturalHeight);
              }}
              onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0'; }}
            />
            {tables.map(mesa => (
              <TableDot key={mesa.numero} mesa={mesa} estado={estado[mesa.numero]} size={markerSize} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
