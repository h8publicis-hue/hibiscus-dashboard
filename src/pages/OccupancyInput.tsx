import { useState, useEffect, useRef, useCallback } from 'react';
import { OccupancyState, SPACE_CONFIGS, LoungeInfo, LoungeReserva, LOUNGE_INFO_EMPTY } from '../types';
import { useAviso } from '../hooks/useAviso';

const LOUNGE_GROUPS = [
  { label: 'Frente Mar', ids: [0, 2, 4, 6, 8, 10, 12] },
  { label: 'Atrás',      ids: [1, 3, 5, 7, 9, 11, 13] },
  { label: 'Anexo',      ids: [14] },
  { label: 'Prime ★',    ids: [15] },
] as const;

const CANAIS   = ['', 'Balcão', 'Paytour', 'Comercial', 'Diretoria', 'Edilene', 'Outros'] as const;
const VEICULOS = ['', 'TX/UBER/PRIV', 'Particular', 'Luck', 'WS', 'CTZ', 'Van', 'Não identificado'] as const;

function AvisoCard({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const first = text.split('\n').find(l => l.trim()) ?? text;
  return (
    <div className="bg-amber-100 border border-amber-300 rounded-lg overflow-hidden">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-start gap-1.5 px-3 py-2 text-left">
        <span className="shrink-0 mt-0.5">⚠️</span>
        <p className="flex-1 text-xs font-semibold text-amber-900 truncate">{first}</p>
        <span className="shrink-0 text-amber-500 text-[10px] mt-0.5">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="px-3 pb-2.5">
          <p className="text-xs text-amber-800 whitespace-pre-wrap leading-relaxed">{text}</p>
        </div>
      )}
    </div>
  );
}

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

function todayBRT(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Recife' });
}

function emptyInfo(): LoungeInfo { return { ...LOUNGE_INFO_EMPTY }; }

const DEFAULT: OccupancyState = {
  beach: 0, lounges: Array(SPACE_CONFIGS.lounge.count).fill(0),
  prime: 0, parceiros: 0, colaboradores: 0,
  loungeObs: Array(SPACE_CONFIGS.lounge.count).fill(''),
  loungeData: Array(SPACE_CONFIGS.lounge.count).fill(null).map(emptyInfo),
  beachChdFree: 0, beachChd: 0, beachCtz: 0, beachAlmoco: 0, beachCondo: 0,
  loungeChdFree: 0, loungeChd: 0, loungeCtz: 0,
};

function clamp(n: number, min: number, max: number) { return Math.min(max, Math.max(min, n)); }

// null = leitura falhou (nunca devolve zeros inventados)
async function fetchOcc(): Promise<(OccupancyState & { reservasHoje?: LoungeReserva[] }) | null> {
  try {
    const r = await fetch('/api/ocupacao');
    if (!r.ok) throw new Error();
    const d = await r.json() as any;
    return {
      beach:         clamp(d.beach ?? 0, 0, 600),
      lounges:       Array(SPACE_CONFIGS.lounge.count).fill(0).map((_, i) => clamp(d.lounges?.[i] ?? 0, 0, 999)),
      prime:         clamp(d.prime ?? 0, 0, 999),
      parceiros:     clamp(d.parceiros ?? 0, 0, 999),
      colaboradores: clamp(d.colaboradores ?? 0, 0, 999),
      loungeObs:     Array(SPACE_CONFIGS.lounge.count).fill('').map((_, i) => d.loungeObs?.[i] ?? ''),
      loungeData:    Array(SPACE_CONFIGS.lounge.count).fill(null).map((_, i) => d.loungeData?.[i] ?? emptyInfo()),
      reservasHoje:  Array.isArray(d.reservasHoje) ? d.reservasHoje : [],
      beachChdFree:  d.beachChdFree  ?? 0,
      beachChd:      d.beachChd      ?? 0,
      beachCtz:      d.beachCtz      ?? 0,
      beachAlmoco:   d.beachAlmoco   ?? 0,
      beachCondo:    d.beachCondo    ?? 0,
      loungeChdFree: d.loungeChdFree ?? 0,
      loungeChd:     d.loungeChd     ?? 0,
      loungeCtz:     d.loungeCtz     ?? 0,
    };
  } catch { return null; }
}

async function saveOcc(state: OccupancyState) {
  await fetch('/api/ocupacao', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(state),
  });
}

type ConflitoReserva = { nome: string; data: string; loungeIdx: number };
async function upsertReserva(reserva: LoungeReserva): Promise<{ ok: boolean; conflito?: ConflitoReserva }> {
  try {
    const r = await fetch(`/api/ocupacao?action=reservas&data=${reserva.data}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reserva }),
    });
    if (r.status === 409) {
      const j = await r.json().catch(() => ({})) as any;
      return { ok: false, conflito: j?.existente };
    }
    return { ok: r.ok };
  } catch { return { ok: false }; }
}

const nomeLounge = (r: { loungeIdx: number }) => r.loungeIdx >= 0 ? `Lounge ${501 + r.loungeIdx}` : 'Sem lounge';
const fmtDataBR = (iso: string) => iso.split('-').reverse().join('/');
function avisoConflito(c: ConflitoReserva | undefined, loungeNum: number, data: string) {
  const quem = c?.nome ? ` (${c.nome})` : '';
  alert(`Não foi possível salvar.\n\nO Lounge ${c ? 501 + c.loungeIdx : loungeNum} já tem uma reserva em ${fmtDataBR(c?.data ?? data)}${quem}.\n\nPara reservar de novo, cancele a reserva existente.`);
}

async function fetchReservas(data: string): Promise<LoungeReserva[]> {
  try {
    const r = await fetch(`/api/ocupacao?action=reservas&data=${data}`);
    const j = await r.json() as any;
    return Array.isArray(j.reservas) ? j.reservas : [];
  } catch { return []; }
}

// ── StepBtn com long-press ────────────────────────────────────────────────────
function StepBtn({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  const timerRef    = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onClickRef  = useRef(onClick);
  useEffect(() => { onClickRef.current = onClick; }, [onClick]);

  const stop = useCallback(() => {
    if (timerRef.current)    { clearTimeout(timerRef.current);    timerRef.current = null; }
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
  }, []);

  const start = useCallback(() => {
    onClickRef.current();
    timerRef.current = setTimeout(() => {
      intervalRef.current = setInterval(() => onClickRef.current(), 80);
    }, 400);
  }, []);

  return (
    <button
      disabled={disabled}
      className="w-16 h-16 rounded-2xl bg-white border-2 border-gray-200 text-3xl font-light text-gray-700 active:bg-gray-100 select-none shadow-sm disabled:opacity-30"
      onPointerDown={(e) => { if (disabled) return; e.preventDefault(); start(); }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
    >{label}</button>
  );
}

// ── Counter genérico ──────────────────────────────────────────────────────────
function Counter({ label, sublabel, value, max, color, onInc, onDec }: {
  label: string; sublabel?: string; value: number; max: number; color: string;
  onInc: () => void; onDec: () => void;
}) {
  const pct = value / max;
  const pctN = Math.round(pct * 100);
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-bold text-gray-800">{label}</p>
          {sublabel && <p className="text-xs text-gray-400">{sublabel}</p>}
        </div>
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${color}`}>{pctN}%</span>
      </div>
      <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-300 ${pct >= 0.9 ? 'bg-red-500' : pct >= 0.6 ? 'bg-yellow-400' : 'bg-green-500'}`}
          style={{ width: `${pctN}%` }} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <StepBtn label="−" onClick={onDec} />
        <div className="flex-1 text-center">
          <span className="text-5xl font-bold text-gray-900">{value}</span>
          <span className="text-lg text-gray-400 ml-1">/{max}</span>
        </div>
        <StepBtn label="+" onClick={onInc} />
      </div>
    </div>
  );
}

// ── Mini contador compacto (categorias especiais) ─────────────────────────────
function MiniCounter({ label, value, onInc, onDec }: {
  label: string; value: number; onInc: () => void; onDec: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-1 flex-1">
      <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide text-center leading-tight">{label}</span>
      <div className="flex items-center gap-1.5">
        <button
          className="w-8 h-8 rounded-xl bg-gray-100 text-gray-600 text-lg font-light active:bg-gray-200 select-none"
          onPointerDown={e => { e.preventDefault(); onDec(); }}
        >−</button>
        <span className="text-xl font-bold text-gray-900 w-8 text-center">{value}</span>
        <button
          className="w-8 h-8 rounded-xl bg-gray-100 text-gray-600 text-lg font-light active:bg-gray-200 select-none"
          onPointerDown={e => { e.preventDefault(); onInc(); }}
        >+</button>
      </div>
    </div>
  );
}

// ── Formulário de LoungeInfo ──────────────────────────────────────────────────
function LoungeInfoForm({ info, onChange }: { info: LoungeInfo; onChange: (i: LoungeInfo) => void }) {
  const set = (field: keyof LoungeInfo, val: any) => onChange({ ...info, [field]: val });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <div className="flex-1 flex flex-col gap-1">
          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Nome</label>
          <input value={info.nome} onChange={e => set('nome', e.target.value)}
            placeholder="Nome do cliente" maxLength={100}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-300" />
        </div>
        <div className="w-36 flex flex-col gap-1">
          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Telefone</label>
          <input value={info.telefone} onChange={e => set('telefone', e.target.value)}
            placeholder="(00) 00000-0000" maxLength={30}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-300" />
        </div>
      </div>

      <div className="flex gap-2">
        <div className="flex-1 flex flex-col gap-1">
          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Canal</label>
          <select value={info.canal} onChange={e => set('canal', e.target.value)}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-gray-300">
            {CANAIS.map(c => <option key={c} value={c}>{c || '— selecionar —'}</option>)}
          </select>
        </div>
        <div className="flex-1 flex flex-col gap-1">
          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Veículo</label>
          <select value={info.veiculo} onChange={e => set('veiculo', e.target.value)}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-gray-300">
            {VEICULOS.map(v => <option key={v} value={v}>{v || '— selecionar —'}</option>)}
          </select>
        </div>
      </div>

      <div className="flex gap-2">
        <div className="flex-1 flex flex-col gap-1">
          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Parceiro</label>
          <input value={info.parceiro} onChange={e => set('parceiro', e.target.value)}
            placeholder="Nome do parceiro" maxLength={100}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-300" />
        </div>
        <div className="w-32 flex flex-col gap-1">
          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Cód. Parceiro</label>
          <input value={info.codParceiro} onChange={e => set('codParceiro', e.target.value)}
            placeholder="Código" maxLength={50}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-300" />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Observação</label>
        <textarea value={info.obs} onChange={e => set('obs', e.target.value)}
          placeholder="Informações adicionais..." rows={2} maxLength={500}
          className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 placeholder-gray-300 resize-none focus:outline-none focus:ring-2 focus:ring-gray-300" />
      </div>
    </div>
  );
}

// ── Modal de edição do lounge ─────────────────────────────────────────────────
function LoungeModal({ idx, value, info: infoInit, currentBeach, max, onClose, onSave }: {
  idx: number; value: number; info: LoungeInfo; currentBeach: number; max: number;
  onClose: () => void;
  onSave: (novoLounge: number, novoBeach: number, info: LoungeInfo) => void;
}) {
  const [qty,  setQty]  = useState(value);
  const [info, setInfo] = useState<LoungeInfo>({ ...infoInit });
  const [step, setStep] = useState<'edit' | 'transfer'>('edit');
  const [confirmaExcluir, setConfirmaExcluir] = useState(false);
  const name  = SPACE_CONFIGS.lounge.start + idx;
  const delta = qty - value;

  function handleConfirm() {
    if (delta > 0) { setStep('transfer'); }
    else { onSave(qty, currentBeach, info); onClose(); }
  }

  function handleExcluir() {
    onSave(0, currentBeach, emptyInfo());
    onClose();
  }

  function handleTransfer(isTransfer: boolean) {
    const novoBeach = isTransfer ? clamp(currentBeach - delta, 0, SPACE_CONFIGS.beach.max) : currentBeach;
    // Transferência já registrada permanece, mesmo que a entrada seguinte seja direta no lounge
    const jaTransf = (info.transferidos ?? 0) + (isTransfer ? delta : 0);
    onSave(qty, novoBeach, { ...info, transferido: isTransfer || !!info.transferido, transferidos: jaTransf });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 px-0 sm:px-4">
      <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-sm p-6 flex flex-col gap-4 shadow-xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}>

        {step === 'edit' ? (
          <>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-800">Lounge {name}</h3>
              <button onClick={onClose} className="text-gray-400 text-xl leading-none">✕</button>
            </div>

            <div className="flex items-center justify-between gap-4">
              <StepBtn label="−" onClick={() => setQty(q => clamp(q - 1, 0, max))} />
              <div className="flex-1 text-center">
                <span className="text-5xl font-bold text-gray-900">{qty}</span>
                <span className="text-lg text-gray-400 ml-1">/{max}</span>
              </div>
              <StepBtn label="+" onClick={() => setQty(q => clamp(q + 1, 0, max))} disabled={qty >= max} />
            </div>

            <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all ${qty / max >= 0.9 ? 'bg-red-500' : qty / max >= 0.6 ? 'bg-yellow-400' : 'bg-green-500'}`}
                style={{ width: `${Math.round((qty / max) * 100)}%` }} />
            </div>

            {/* Transferência do Beach: registro (não altera os contadores) — permite corrigir se foi perdida */}
            <div className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 ${info.transferido ? 'bg-orange-50 border border-orange-200' : 'bg-gray-50'}`}>
              <div className="min-w-0">
                <p className={`text-xs font-semibold ${info.transferido ? 'text-orange-600' : 'text-gray-500'}`}>🔄 Transferência do Beach</p>
                <p className="text-[10px] text-gray-400">Só registro para o relatório — não altera o Beach</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button type="button" className="w-7 h-7 rounded-lg bg-white border border-gray-200 text-gray-600 active:bg-gray-100 select-none"
                  onClick={() => setInfo(i => { const n = Math.max(0, (i.transferidos ?? 0) - 1); return { ...i, transferidos: n, transferido: n > 0 }; })}>−</button>
                <span className="text-base font-bold text-gray-900 w-5 text-center">{info.transferidos ?? 0}</span>
                <button type="button" className="w-7 h-7 rounded-lg bg-white border border-gray-200 text-gray-600 active:bg-gray-100 select-none"
                  onClick={() => setInfo(i => { const n = (i.transferidos ?? 0) + 1; return { ...i, transferidos: n, transferido: true }; })}>+</button>
              </div>
            </div>

            {/* Categorias do lounge — linked ao contador principal */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="bg-gray-50 rounded-xl p-3 flex flex-col gap-1.5">
                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide text-center">CHD</p>
                <div className="flex items-center justify-center gap-3">
                  <button className="w-8 h-8 rounded-xl bg-white border border-gray-200 text-gray-600 text-lg active:bg-gray-100 select-none"
                    onPointerDown={e => { e.preventDefault(); setInfo(i => { const cur = i.chd ?? 0; if (cur <= 0) return i; setQty(q => clamp(q - 1, 0, max)); return { ...i, chd: cur - 1 }; }); }}>−</button>
                  <span className="text-xl font-bold text-gray-900 w-6 text-center">{info.chd ?? 0}</span>
                  <button className="w-8 h-8 rounded-xl bg-white border border-gray-200 text-gray-600 text-lg active:bg-gray-100 select-none"
                    onPointerDown={e => { e.preventDefault(); setQty(q => clamp(q + 1, 0, max)); setInfo(i => ({ ...i, chd: (i.chd ?? 0) + 1 })); }}>+</button>
                </div>
              </div>
              <div className="bg-gray-50 rounded-xl p-3 flex flex-col gap-1.5">
                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide text-center">CHD FREE</p>
                <div className="flex items-center justify-center gap-3">
                  <button className="w-8 h-8 rounded-xl bg-white border border-gray-200 text-gray-600 text-lg active:bg-gray-100 select-none"
                    onPointerDown={e => { e.preventDefault(); setInfo(i => { const cur = i.chdFree ?? 0; if (cur <= 0) return i; setQty(q => clamp(q - 1, 0, max)); return { ...i, chdFree: cur - 1 }; }); }}>−</button>
                  <span className="text-xl font-bold text-gray-900 w-6 text-center">{info.chdFree ?? 0}</span>
                  <button className="w-8 h-8 rounded-xl bg-white border border-gray-200 text-gray-600 text-lg active:bg-gray-100 select-none"
                    onPointerDown={e => { e.preventDefault(); setQty(q => clamp(q + 1, 0, max)); setInfo(i => ({ ...i, chdFree: (i.chdFree ?? 0) + 1 })); }}>+</button>
                </div>
              </div>
              <div className="bg-gray-50 rounded-xl p-3 flex flex-col gap-1.5">
                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide text-center">CTZ</p>
                <div className="flex items-center justify-center gap-3">
                  <button className="w-8 h-8 rounded-xl bg-white border border-gray-200 text-gray-600 text-lg active:bg-gray-100 select-none"
                    onPointerDown={e => { e.preventDefault(); setInfo(i => { const cur = i.ctz ?? 0; if (cur <= 0) return i; setQty(q => clamp(q - 1, 0, max)); return { ...i, ctz: cur - 1 }; }); }}>−</button>
                  <span className="text-xl font-bold text-gray-900 w-6 text-center">{info.ctz ?? 0}</span>
                  <button className="w-8 h-8 rounded-xl bg-white border border-gray-200 text-gray-600 text-lg active:bg-gray-100 select-none"
                    onPointerDown={e => { e.preventDefault(); setQty(q => clamp(q + 1, 0, max)); setInfo(i => ({ ...i, ctz: (i.ctz ?? 0) + 1 })); }}>+</button>
                </div>
              </div>
            </div>

            <LoungeInfoForm info={info} onChange={setInfo} />

            <button onClick={handleConfirm}
              className="w-full py-3 rounded-2xl bg-gray-900 text-white text-sm font-semibold active:bg-gray-700">
              Confirmar
            </button>

            {value > 0 && (confirmaExcluir ? (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-3 flex flex-col gap-2">
                <p className="text-xs text-red-700 text-center">Excluir os dados do Lounge {name} e zerar a ocupação?</p>
                <div className="flex gap-2">
                  <button onClick={() => setConfirmaExcluir(false)}
                    className="flex-1 py-2 rounded-xl bg-white border border-gray-200 text-xs font-semibold text-gray-600">Cancelar</button>
                  <button onClick={handleExcluir}
                    className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold active:bg-red-700">Sim, excluir</button>
                </div>
              </div>
            ) : (
              <button onClick={() => setConfirmaExcluir(true)}
                className="w-full py-2 text-xs font-semibold text-red-600 active:text-red-700">
                Excluir informações
              </button>
            ))}
          </>
        ) : (
          <>
            <div className="text-center">
              <p className="text-2xl mb-1">🔄</p>
              <h3 className="text-base font-bold text-gray-800">Transferência do Beach?</h3>
              <p className="text-xs text-gray-400 mt-1">
                +{delta} {delta === 1 ? 'pessoa' : 'pessoas'} adicionada{delta === 1 ? '' : 's'} no Lounge {name}
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button onClick={() => handleTransfer(true)}
                className="w-full py-3 rounded-2xl bg-orange-500 text-white text-sm font-semibold active:bg-orange-600">
                Sim — abater {delta} do Beach (Beach: {currentBeach} → {clamp(currentBeach - delta, 0, SPACE_CONFIGS.beach.max)})
              </button>
              <button onClick={() => handleTransfer(false)}
                className="w-full py-3 rounded-2xl bg-gray-900 text-white text-sm font-semibold active:bg-gray-700">
                Não — entrada direta no Lounge
              </button>
              <button onClick={() => setStep('edit')}
                className="w-full py-2 text-sm text-gray-400 hover:text-gray-600">← Voltar</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── Seletor de lounge com status (verde = ocupado, azul = reservado) ──────────
function LoungeSelect({ value, onChange, data, ignoreId }: {
  value: number;
  onChange: (n: number) => void;
  data: string;
  ignoreId?: string;
}) {
  const [open,      setOpen]      = useState(false);
  const [reservas,  setReservas]  = useState<LoungeReserva[]>([]);
  const [ocupados,  setOcupados]  = useState<number[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const ehHoje = data === todayBRT();

  useEffect(() => {
    let vivo = true;
    fetchReservas(data).then(rs => { if (vivo) setReservas(rs); });
    if (ehHoje) fetchOcc().then(o => { if (vivo && o) setOcupados(o.lounges ?? []); });
    else setOcupados([]);
    return () => { vivo = false; };
  }, [data, ehHoje]);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  const reservaDe = (idx: number) =>
    reservas.find(r => r.id !== ignoreId && r.loungeIdx === idx && (r.status === 'reserva' || r.status === 'confirmada'));
  const estado = (idx: number) => {
    const r = reservaDe(idx);
    if (r) return { tipo: 'reservado' as const, rotulo: `Reservado${r.info.nome ? ` · ${r.info.nome}` : ''}` };
    if ((ocupados[idx] ?? 0) > 0) return { tipo: 'ocupado' as const, rotulo: `Ocupado · ${ocupados[idx]} pessoa${ocupados[idx] > 1 ? 's' : ''}` };
    return { tipo: 'livre' as const, rotulo: '' };
  };
  const atual = estado(value - 501);

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between gap-2 rounded-xl border border-gray-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-gray-300">
        <span className="flex items-center gap-2 min-w-0">
          <span className={`w-2 h-2 rounded-full shrink-0 ${atual.tipo === 'reservado' ? 'bg-blue-500' : atual.tipo === 'ocupado' ? 'bg-green-500' : 'bg-gray-300'}`} />
          <span className="truncate">Lounge {value}</span>
        </span>
        <span className="text-gray-400 text-xs">▾</span>
      </button>
      {open && (
        <div className="absolute z-20 left-0 w-72 max-w-[85vw] mt-1 max-h-64 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg py-1">
          {Array.from({ length: SPACE_CONFIGS.lounge.count }, (_, i) => {
            const n = 501 + i, e = estado(i), bloqueado = e.tipo === 'reservado';
            return (
              <button type="button" key={n} disabled={bloqueado}
                onClick={() => { onChange(n); setOpen(false); }}
                className={`w-full text-left px-3 py-2 text-sm flex items-center justify-between gap-2 ${
                  e.tipo === 'reservado' ? 'bg-blue-50 text-blue-700 cursor-not-allowed'
                  : e.tipo === 'ocupado' ? 'bg-green-50 text-green-700 hover:bg-green-100'
                  : 'text-gray-700 hover:bg-gray-50'} ${n === value ? 'font-bold' : ''}`}>
                <span className="whitespace-nowrap">{n === value ? '✓ ' : ''}Lounge {n}</span>
                {e.rotulo && <span className="text-[10px] font-semibold truncate max-w-[55%]">{e.rotulo}</span>}
              </button>
            );
          })}
          <p className="px-3 pt-1 pb-1.5 text-[10px] text-gray-400 border-t border-gray-100 mt-1">
            <span className="text-green-600 font-semibold">Verde</span>: ocupado agora · <span className="text-blue-600 font-semibold">Azul</span>: já reservado na data
          </p>
        </div>
      )}
    </div>
  );
}

// ── Modal de nova reserva ─────────────────────────────────────────────────────
function ReservaModal({ onClose, onSave }: {
  onClose: () => void;
  onSave: (r: LoungeReserva) => void;
}) {
  const hoje = todayBRT();
  const [data,      setData]      = useState(hoje);
  const [info,      setInfo]      = useState<LoungeInfo>(emptyInfo());
  const [saving,    setSaving]    = useState(false);

  async function handleSave() {
    if (!info.nome.trim()) return alert('Informe o nome do cliente.');
    setSaving(true);
    const reserva: LoungeReserva = {
      id: uuid(), loungeIdx: -1, data,
      info, status: 'reserva', criadaEm: Date.now(),
    };
    const res = await upsertReserva(reserva);
    if (!res.ok) {
      setSaving(false);
      alert('Não foi possível salvar a reserva. Tente de novo.');
      return;
    }
    onSave(reserva);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 px-0 sm:px-4">
      <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-sm p-6 flex flex-col gap-4 shadow-xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-gray-800">Nova Reserva</h3>
          <button onClick={onClose} className="text-gray-400 text-xl leading-none">✕</button>
        </div>

        <div className="flex gap-2">
          <div className="flex-1 flex flex-col gap-1">
            <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Data</label>
            <input type="date" value={data} min={hoje}
              onChange={e => setData(e.target.value)}
              className="rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300" />
          </div>
        </div>

        <p className="text-[11px] text-gray-400 -mt-2">O lounge é escolhido na chegada do cliente.</p>

        <LoungeInfoForm info={info} onChange={setInfo} />

        <button onClick={handleSave} disabled={saving}
          className="w-full py-3 rounded-2xl bg-blue-600 text-white text-sm font-semibold active:bg-blue-700 disabled:opacity-50">
          {saving ? 'Salvando...' : 'Confirmar Reserva'}
        </button>
      </div>
    </div>
  );
}

// ── Formulário de edição de reserva (hoje e futuras) ───────────────────────────
function ReservaEditForm({ r, onSaved, onClose }: {
  r: LoungeReserva;
  onSaved: (updated: LoungeReserva) => void;
  onClose: () => void;
}) {
  const hoje = todayBRT();
  const [info,   setInfo]   = useState<LoungeInfo>({ ...r.info });
  const [data,   setData]   = useState(r.data);
  const [saving, setSaving] = useState(false);

  async function salvar() {
    if (!info.nome.trim()) return alert('Informe o nome do cliente.');
    setSaving(true);
    const updated: LoungeReserva = { ...r, data, info };
    const res = await upsertReserva(updated);
    if (!res.ok) {
      setSaving(false);
      if (res.conflito) avisoConflito(res.conflito, 501 + r.loungeIdx, data);
      else alert('Não foi possível salvar a reserva. Tente de novo.');
      return;
    }
    // mudou de data: cancela a entrada antiga no dia original (mesmo dia = mesmo registro, já atualizado)
    if (r.data !== data) await upsertReserva({ ...r, status: 'cancelada' });
    setSaving(false);
    onSaved(updated);
  }

  return (
    <>
      <p className="text-xs font-bold text-gray-500 mb-1">Editando reserva</p>
      <div className="flex gap-2 mb-1">
        <div className="flex-1 flex flex-col gap-1">
          <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Data</label>
          <input type="date" value={data} min={hoje} onChange={e => setData(e.target.value)}
            className="rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300" />
        </div>
      </div>
      <LoungeInfoForm info={info} onChange={setInfo} />
      <div className="flex gap-2 pt-1">
        <button onClick={salvar} disabled={saving}
          className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold active:bg-blue-700 disabled:opacity-50">
          {saving ? 'Salvando…' : '✓ Salvar'}
        </button>
        <button onClick={onClose}
          className="px-4 py-2 rounded-xl border border-gray-200 text-gray-500 text-xs font-semibold active:bg-gray-50">
          Cancelar
        </button>
      </div>
    </>
  );
}

// ── Modal para gerenciar reservas do dia ──────────────────────────────────────
function ReservasModal({ reservas, onClose, onUpdate, editarId, onAcomodar }: {
  onAcomodar: (r: LoungeReserva) => void;
  reservas: LoungeReserva[];
  onClose: () => void;
  onUpdate: (r: LoungeReserva) => void;
  editarId?: string | null;
}) {
  const ativas = reservas.filter(r => r.status === 'reserva' || r.status === 'confirmada');
  const [editingId, setEditingId] = useState<string | null>(editarId ?? null);

  async function changeStatus(reserva: LoungeReserva, status: LoungeReserva['status']) {
    const updated = { ...reserva, status };
    await upsertReserva(updated);
    onUpdate(updated);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 px-0 sm:px-4">
      <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-sm p-6 flex flex-col gap-4 shadow-xl max-h-[85vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-gray-800">Reservas de Hoje</h3>
          <button onClick={onClose} className="text-gray-400 text-xl leading-none">✕</button>
        </div>

        {ativas.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-4">Nenhuma reserva ativa para hoje</p>
        ) : ativas.map(r => (
          <div key={r.id} className="border border-blue-200 rounded-2xl p-3 flex flex-col gap-2">
            {editingId === r.id ? (
              <ReservaEditForm r={r} onClose={() => setEditingId(null)}
                onSaved={u => { setEditingId(null); onUpdate(u); }} />
            ) : (<>
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-gray-800">{nomeLounge(r)}</span>
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${r.status === 'confirmada' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                {r.status === 'confirmada' ? '✓ Confirmada' : 'Aguardando'}
              </span>
            </div>
            {r.info.nome && <p className="text-xs text-gray-600">{r.info.nome} {r.info.telefone ? `· ${r.info.telefone}` : ''}</p>}
            {r.info.canal && <p className="text-xs text-gray-400">Canal: {r.info.canal}</p>}
            {r.info.obs   && <p className="text-xs text-gray-400 italic">"{r.info.obs}"</p>}
            <div className="flex gap-2 pt-1">
              {r.status === 'reserva' && (
                <button onClick={() => changeStatus(r, 'confirmada')}
                  className="flex-1 py-2 rounded-xl bg-green-600 text-white text-xs font-semibold active:bg-green-700">
                  ✓ Confirmou que vem
                </button>
              )}
              {r.loungeIdx < 0 ? (
                <button onClick={() => onAcomodar(r)}
                  className="flex-1 py-2 rounded-xl bg-gray-900 text-white text-xs font-semibold active:bg-gray-700">
                  Acomodar
                </button>
              ) : (
                <button onClick={() => changeStatus(r, 'chegou')}
                  className="flex-1 py-2 rounded-xl bg-gray-900 text-white text-xs font-semibold active:bg-gray-700">
                  Chegou
                </button>
              )}
              <button onClick={() => changeStatus(r, 'cancelada')}
                className="px-3 py-2 rounded-xl border border-red-200 text-red-500 text-xs font-semibold active:bg-red-50">
                ✕
              </button>
            </div>
            <button onClick={() => setEditingId(r.id)}
              className="w-full py-1.5 rounded-xl bg-gray-100 text-gray-700 text-xs font-semibold active:bg-gray-200">
              ✏️ Editar reserva
            </button>
            </>)}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Modal de reservas futuras ─────────────────────────────────────────────────
function ProximasModal({ onClose, onCancel, onEdit }: {
  onClose: () => void;
  onCancel: (id: string, data: string) => void;
  onEdit: (r: LoungeReserva) => void;
}) {
  const [items,     setItems]     = useState<LoungeReserva[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const hoje = todayBRT();

  useEffect(() => {
    async function load() {
      // Uma chamada traz as reservas de todas as datas futuras (até ~13 meses)
      let results: LoungeReserva[][] = [];
      try {
        const j = await (await fetch('/api/ocupacao?action=reservas-proximas&dias=400')).json() as any;
        results = [Array.isArray(j.reservas) ? j.reservas : []];
      } catch { results = []; }
      const todas = results.flat().filter(r =>
        r.data > hoje && (r.status === 'reserva' || r.status === 'confirmada')
      );
      todas.sort((a, b) => a.data.localeCompare(b.data));
      setItems(todas);
      setLoading(false);
    }
    load();
  }, []);

  async function cancelar(r: LoungeReserva) {
    if (!window.confirm(`Cancelar a reserva de ${r.info.nome || 'cliente sem nome'}?`)) return;
    await upsertReserva({ ...r, status: 'cancelada' });
    onCancel(r.id, r.data);
    setItems(prev => prev.filter(x => x.id !== r.id));
  }

  function aposEditar(r: LoungeReserva, updated: LoungeReserva) {
    setItems(prev => prev.map(x => x.id === r.id ? updated : x).filter(
      x => x.data > hoje && (x.status === 'reserva' || x.status === 'confirmada')
    ).sort((a, b) => a.data.localeCompare(b.data)));
    setEditingId(null);
    onEdit(updated);
  }

  function fmtData(iso: string) {
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }

  const porData = items.reduce<Record<string, LoungeReserva[]>>((acc, r) => {
    (acc[r.data] = acc[r.data] ?? []).push(r); return acc;
  }, {});

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 px-0 sm:px-4">
      <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-sm p-6 flex flex-col gap-4 shadow-xl max-h-[85vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-gray-800">📅 Próximas Reservas</h3>
          <button onClick={onClose} className="text-gray-400 text-xl leading-none">✕</button>
        </div>

        {loading ? (
          <p className="text-sm text-gray-400 text-center py-4 animate-pulse">Carregando...</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-4">Nenhuma reserva futura</p>
        ) : Object.entries(porData).map(([data, rs]) => (
          <div key={data}>
            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-2">{fmtData(data)}</p>
            {rs.map(r => (
              <div key={r.id} className="border border-purple-200 rounded-2xl p-3 flex flex-col gap-1.5 mb-2">
                {editingId === r.id ? (
                  <ReservaEditForm r={r} onClose={() => setEditingId(null)} onSaved={u => aposEditar(r, u)} />
                ) : (
                  /* ── Modo visualização ── */
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-gray-800">{nomeLounge(r)}</span>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${r.status === 'confirmada' ? 'bg-green-100 text-green-700' : 'bg-purple-100 text-purple-700'}`}>
                        {r.status === 'confirmada' ? '✓ Confirmada' : 'Aguardando'}
                      </span>
                    </div>
                    {r.info.nome     && <p className="text-xs text-gray-600">{r.info.nome}{r.info.telefone ? ` · ${r.info.telefone}` : ''}</p>}
                    {r.info.canal    && <p className="text-xs text-gray-400">Canal: {r.info.canal}{r.info.veiculo ? ` · ${r.info.veiculo}` : ''}</p>}
                    {r.info.parceiro && <p className="text-xs text-gray-400">Parceiro: {r.info.parceiro}</p>}
                    {r.info.obs      && <p className="text-xs text-gray-400 italic">"{r.info.obs}"</p>}
                    <div className="flex gap-2 mt-1">
                      <button onClick={() => setEditingId(r.id)}
                        className="flex-1 py-1.5 rounded-xl bg-gray-100 text-gray-700 text-xs font-semibold active:bg-gray-200">
                        ✏️ Editar
                      </button>
                      <button onClick={() => cancelar(r)}
                        className="flex-1 py-1.5 rounded-xl border border-red-200 text-red-500 text-xs font-semibold active:bg-red-50">
                        Cancelar reserva
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Lista de espera (recolhível; abre sozinha só quando há poucas reservas) ──────
function ListaEspera({ espera, acomodando, setAcomodando }: {
  espera: LoungeReserva[];
  acomodando: LoungeReserva | null;
  setAcomodando: (r: LoungeReserva | null) => void;
}) {
  const [aberta, setAberta] = useState<boolean | null>(null);
  if (!espera.length) return null;
  const mostrar = aberta ?? (espera.length <= 3 || !!acomodando);
  return (
    <div className="mb-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2">
      <button onClick={() => setAberta(!mostrar)} className="w-full flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">Lista de espera · {espera.length}</span>
        <span className="text-blue-500 text-xs">{mostrar ? '▴' : '▾'}</span>
      </button>
      {acomodando && (
        <p className="mt-1.5 text-[11px] font-semibold text-orange-700 bg-orange-50 border border-orange-200 rounded-lg px-2 py-1">
          Toque no lounge livre para acomodar {acomodando.info.nome || 'o cliente'}
          <button onClick={() => setAcomodando(null)} className="ml-2 underline">cancelar</button>
        </p>
      )}
      {mostrar && (
        <div className="mt-1.5 flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-1">
          {espera.map(r => (
            <div key={r.id} className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-800 truncate">{r.info.nome || 'Sem nome'}</p>
                <p className="text-[11px] text-gray-500 truncate">
                  {r.status === 'confirmada' ? '✓ Confirmada' : 'Aguardando'}{r.info.canal ? ` · ${r.info.canal}` : ''}{r.info.obs ? ` · ${r.info.obs}` : ''}
                </p>
              </div>
              <button onClick={() => setAcomodando(acomodando?.id === r.id ? null : r)}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold ${acomodando?.id === r.id ? 'bg-orange-100 text-orange-700' : 'bg-gray-900 text-white'}`}>
                Acomodar
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Grade dos lounges ─────────────────────────────────────────────────────────
function LoungeGrid({ occ, reservas, update, onReservaUpdate, onEditarReserva, acomodando, setAcomodando }: {
  acomodando: LoungeReserva | null;
  setAcomodando: (r: LoungeReserva | null) => void;
  occ: OccupancyState;
  reservas: LoungeReserva[];
  update: (s: OccupancyState) => void;
  onReservaUpdate: (r: LoungeReserva) => void;
  onEditarReserva: (r: LoungeReserva) => void;
}) {
  const [editing, setEditing] = useState<number | null>(null);
  const [moveOrigem, setMoveOrigem] = useState<number | null>(null);
  const [reservaPreview, setReservaPreview] = useState<LoungeReserva | null>(null);

  // reservas já chegam filtradas para hoje — sem necessidade de filtrar por data aqui
  function hasActiveReserva(idx: number) {
    return reservas.some(r => r.loungeIdx === idx && (r.status === 'reserva' || r.status === 'confirmada'));
  }

  function cellColor(v: number, p: number, idx: number) {
    if (hasActiveReserva(idx) && v === 0) return 'bg-blue-50 border-blue-300 text-blue-600 border-dashed';
    if (v === 0) return 'bg-gray-50 border-gray-200 text-gray-400';
    if (p >= 0.9) return 'bg-red-100 border-red-400 text-red-700';
    if (p >= 0.6) return 'bg-yellow-100 border-yellow-400 text-yellow-700';
    return 'bg-green-100 border-green-400 text-green-700';
  }

  function executarMove(ori: number, dest: number) {
    const oriNum  = SPACE_CONFIGS.lounge.start + ori;
    const destNum = SPACE_CONFIGS.lounge.start + dest;
    const reservaNaOrigem = reservas.find(r => r.loungeIdx === ori && (r.status === 'reserva' || r.status === 'confirmada'));
    const reservaNoDestino = reservas.find(r => r.loungeIdx === dest && (r.status === 'reserva' || r.status === 'confirmada'));
    if (reservaNaOrigem && reservaNoDestino) {
      window.alert(`O Lounge ${destNum} já tem uma reserva (${reservaNoDestino.info.nome || 'sem nome'}).\n\nCancele a reserva do destino antes de mover.`);
      return;
    }
    const destOcup = occ.lounges[dest] > 0 || reservas.some(r => r.loungeIdx === dest && (r.status === 'reserva' || r.status === 'confirmada'));
    const msg = destOcup
      ? `Mover Lounge ${oriNum} → ${destNum}?\n\nATENÇÃO: o destino já tem dados. Serão substituídos.`
      : `Mover Lounge ${oriNum} → ${destNum}?\n\nTodos os dados e observações serão transferidos.`;
    if (!window.confirm(msg)) return;

    const lounges    = [...occ.lounges];
    const loungeData = [...(occ.loungeData ?? Array(SPACE_CONFIGS.lounge.count).fill(null).map(emptyInfo))];
    const loungeObs  = [...occ.loungeObs];
    lounges[dest]    = lounges[ori];
    loungeData[dest] = { ...loungeData[ori] };
    loungeObs[dest]  = loungeObs[ori];
    lounges[ori]     = 0;
    loungeData[ori]  = emptyInfo();
    loungeObs[ori]   = '';
    update({ ...occ, lounges, loungeData, loungeObs });

    // Se havia reserva na origem, move para o destino
    const reservaOri = reservas.find(r => r.loungeIdx === ori && (r.status === 'reserva' || r.status === 'confirmada'));
    if (reservaOri) {
      const updated = { ...reservaOri, loungeIdx: dest };
      onReservaUpdate(updated);
      upsertReserva(updated);
    }

    setMoveOrigem(null);
  }

  function handleChegou(reserva: LoungeReserva, idxEscolhido?: number) {
    // Converte reserva em ocupação real e abre painel de edição para ajustar pax
    const idx = idxEscolhido ?? reserva.loungeIdx;
    if (idxEscolhido !== undefined) reserva = { ...reserva, loungeIdx: idxEscolhido };
    const lounges    = [...occ.lounges];
    const loungeData = [...(occ.loungeData ?? Array(SPACE_CONFIGS.lounge.count).fill(null).map(emptyInfo))];
    // Mantém o valor atual se já houver pessoas; caso contrário inicia com 1
    lounges[idx]    = clamp(Math.max(lounges[idx], 1), 0, SPACE_CONFIGS.lounge.max);
    loungeData[idx] = { ...reserva.info, transferido: !!loungeData[idx]?.transferido, transferidos: loungeData[idx]?.transferidos ?? 0 };
    update({ ...occ, lounges, loungeData });
    onReservaUpdate({ ...reserva, status: 'chegou' });
    upsertReserva({ ...reserva, status: 'chegou' });
    // Abre o painel de edição para o usuário ajustar a quantidade real de pessoas
    setEditing(idx);
  }

  function LoungeCell({ idx }: { idx: number }) {
    const v   = occ.lounges[idx];
    const p   = v > 10 ? 1 : 0;
    const num = SPACE_CONFIGS.lounge.start + idx;
    const info = occ.loungeData?.[idx];
    const hasData = info && (info.nome || info.obs || info.canal || info.veiculo || info.parceiro || info.telefone);
    const transferred = info?.transferido;
    const reserva = reservas.find(r => r.loungeIdx === idx && (r.status === 'reserva' || r.status === 'confirmada'));
    const isOrigem = moveOrigem !== null && moveOrigem >= 0 && moveOrigem === idx;
    const inMoveMode = moveOrigem !== null;

    function handleClick() {
      if (acomodando) {
        if (v > 0 || reserva) { window.alert(`O Lounge ${num} não está livre. Escolha um lounge vazio.`); return; }
        const r = acomodando;
        setAcomodando(null);
        handleChegou(r, idx);
        return;
      }
      if (inMoveMode) {
        if (moveOrigem === -1) {
          if (v === 0 && !reserva) { window.alert('Selecione um lounge ocupado ou reservado como origem.'); return; }
          setMoveOrigem(idx);
          return;
        }
        if (isOrigem) { setMoveOrigem(-1); return; }
        if (idx === moveOrigem) return;
        executarMove(moveOrigem, idx);
        return;
      }
      // Se há reserva ativa e lounge vazio, mostrar painel da reserva (não confirma automaticamente)
      if (reserva && v === 0) {
        setReservaPreview(reserva);
        return;
      }
      setEditing(idx);
    }

    let extraBorder = '';
    if (inMoveMode) {
      if (isOrigem) extraBorder = '!border-orange-400 !bg-orange-50 !text-orange-700 animate-pulse';
      else if (moveOrigem === -1 && v > 0) extraBorder = '!border-green-400';
      else if (moveOrigem >= 0 && !isOrigem) extraBorder = v === 0
        ? '!border-blue-300 border-dashed'
        : '!border-purple-300';
    }

    return (
      <div className="relative">
        <button onClick={handleClick}
          className={`w-full rounded-lg flex flex-col items-center justify-center py-2.5 border-2 transition-colors active:scale-95 ${cellColor(v, p, idx)} ${extraBorder}`}>
          <span className="text-[9px] opacity-60 leading-none">{num}</span>
          {reserva && v === 0 ? (
            <span className="text-[10px] font-bold leading-tight">📋</span>
          ) : (
            <span className="text-xl font-black leading-tight">{v}</span>
          )}
          <div className="w-5 h-0.5 bg-black/10 rounded-full mt-1 overflow-hidden">
            <div className="h-full bg-current rounded-full" style={{ width: `${Math.round(p * 100)}%` }} />
          </div>
        </button>
        {hasData  && <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-amber-400 border border-white" />}
        {transferred && <span className="absolute top-0.5 left-0.5 text-[9px] leading-none">🔄</span>}
      </div>
    );
  }

  return (
    <>
      {/* Lista de espera: reservas de hoje ainda sem lounge */}
      <ListaEspera
        espera={reservas.filter(r => r.loungeIdx < 0 && (r.status === 'reserva' || r.status === 'confirmada'))}
        acomodando={acomodando} setAcomodando={setAcomodando}
      />

      {/* Painel de preview da reserva — aparece ao tocar num lounge reservado */}
      {reservaPreview && (
        <div className="mb-2 bg-blue-50 border border-blue-200 rounded-xl px-3 py-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-blue-800">📋 Reserva — {nomeLounge(reservaPreview)}</span>
            <button onClick={() => setReservaPreview(null)} className="text-blue-400 hover:text-blue-600 text-lg leading-none">✕</button>
          </div>
          {reservaPreview.info.nome     && <p className="text-xs text-blue-700">{reservaPreview.info.nome}{reservaPreview.info.telefone ? ` · ${reservaPreview.info.telefone}` : ''}</p>}
          {reservaPreview.info.canal    && <p className="text-xs text-blue-600">Canal: {reservaPreview.info.canal}{reservaPreview.info.veiculo ? ` · ${reservaPreview.info.veiculo}` : ''}</p>}
          {reservaPreview.info.parceiro && <p className="text-xs text-blue-600">Parceiro: {reservaPreview.info.parceiro}</p>}
          {reservaPreview.info.obs      && <p className="text-xs text-blue-600 italic">"{reservaPreview.info.obs}"</p>}
          <button
            onClick={() => { handleChegou(reservaPreview); setReservaPreview(null); }}
            className="w-full py-2.5 rounded-xl bg-gray-900 text-white text-sm font-semibold active:bg-gray-700">
            ✓ Confirmar chegada
          </button>
          <button
            onClick={() => { onEditarReserva(reservaPreview); setReservaPreview(null); }}
            className="w-full py-2 rounded-xl bg-white border border-blue-200 text-blue-700 text-xs font-semibold active:bg-blue-100">
            ✏️ Editar reserva
          </button>
        </div>
      )}

      {/* Botão mover + banner de instrução */}
      <div className="flex items-center justify-between mb-1">
        <button
          onClick={() => setMoveOrigem(prev => prev !== null ? null : -1)}
          className={`text-xs font-semibold px-3 py-1 rounded-full transition-colors ${
            moveOrigem !== null
              ? 'bg-orange-100 text-orange-700 border border-orange-300'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          {moveOrigem !== null ? '✕ Cancelar mover' : '↔ Mover lounge'}
        </button>
        {moveOrigem !== null && moveOrigem === -1 && (
          <span className="text-[10px] text-gray-400">Toque no lounge de origem</span>
        )}
        {moveOrigem !== null && moveOrigem >= 0 && (
          <span className="text-[10px] text-orange-600 font-semibold">
            {SPACE_CONFIGS.lounge.start + moveOrigem} selecionado → toque no destino
          </span>
        )}
      </div>

      <div className="flex flex-col gap-3 pt-1">
        {[LOUNGE_GROUPS[0], LOUNGE_GROUPS[1]].map(group => (
          <div key={group.label}>
            <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">
              {group.label.includes('★') ? <>{group.label.replace('★','')}<span className="text-yellow-400">★</span></> : group.label}
            </p>
            <div className="grid grid-cols-7 gap-1.5">
              {group.ids.map(idx => <LoungeCell key={idx} idx={idx} />)}
            </div>
          </div>
        ))}

        <div className="flex gap-4">
          {[LOUNGE_GROUPS[2], LOUNGE_GROUPS[3]].map(group => (
            <div key={group.label}>
              <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">
                {group.label.includes('★') ? <>{group.label.replace('★','')}<span className="text-yellow-400">★</span></> : group.label}
              </p>
              <div className="flex gap-1.5">
                {group.ids.map(idx => <LoungeCell key={idx} idx={idx} />)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {editing !== null && (
        <LoungeModal
          idx={editing}
          value={occ.lounges[editing]}
          info={occ.loungeData?.[editing] ?? emptyInfo()}
          currentBeach={occ.beach}
          max={SPACE_CONFIGS.lounge.max}
          onClose={() => setEditing(null)}
          onSave={(novoLounge, novoBeach, novaInfo) => {
            const lounges    = [...occ.lounges];
            const loungeData = [...(occ.loungeData ?? Array(SPACE_CONFIGS.lounge.count).fill(null).map(emptyInfo))];
            const loungeObs  = [...occ.loungeObs];
            lounges[editing]    = novoLounge;
            loungeData[editing] = novoLounge === 0 ? emptyInfo() : novaInfo;
            loungeObs[editing]  = novoLounge === 0 ? '' : novaInfo.obs;
            const loungeChd     = loungeData.reduce((s, d) => s + (d?.chd     ?? 0), 0);
            const loungeChdFree = loungeData.reduce((s, d) => s + (d?.chdFree ?? 0), 0);
            const loungeCtz     = loungeData.reduce((s, d) => s + (d?.ctz     ?? 0), 0);
            update({ ...occ, lounges, loungeData, loungeObs, beach: novoBeach, loungeChd, loungeChdFree, loungeCtz });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

// ── PDF (jsPDF — sem popup) ───────────────────────────────────────────────────
async function getLogoBase64(): Promise<string> {
  try {
    const r = await fetch('/logo.png');
    const blob = await r.blob();
    return await new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });
  } catch { return ''; }
}

async function gerarPDF(occ: OccupancyState, reservas: LoungeReserva[], dataRef?: string) {
  const { jsPDF } = await import('jspdf');
  const today     = dataRef || todayBRT();
  const [yr, mo, dy] = today.split('-');
  const dateFmt   = `${dy}/${mo}/${yr}`;
  const hora      = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Recife', hour: '2-digit', minute: '2-digit' });

  const doc  = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const PW   = doc.internal.pageSize.getWidth();   // 210
  const PH   = doc.internal.pageSize.getHeight();  // 297
  const ML   = 14;
  const CW   = PW - ML * 2;

  const hex = (h: string): [number,number,number] => [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)];

  // ── Cabeçalho ──────────────────────────────────────────────────────
  // Faixa roxa no topo
  doc.setFillColor(...hex('#7c3aed'));
  doc.rect(0, 0, PW, 2, 'F');

  // Logo
  const logoB64 = await getLogoBase64();
  let logoW = 0;
  if (logoB64) {
    await new Promise<void>(resolve => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const iw = img.naturalWidth  || img.width  || 200;
          const ih = img.naturalHeight || img.height || 200;
          canvas.width = iw; canvas.height = ih;
          canvas.getContext('2d')!.drawImage(img, 0, 0);
          const logoH = 14;
          logoW = Math.min(Math.round((iw / ih) * logoH), 40);
          doc.addImage(canvas.toDataURL('image/png'), 'PNG', ML, 5, logoW, logoH, undefined, 'FAST');
        } catch { /* ignore */ }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = logoB64;
    });
  }

  const tx = ML + logoW + (logoW > 0 ? 4 : 0);
  doc.setFontSize(15); doc.setFont('helvetica', 'bold'); doc.setTextColor(...hex('#7c3aed'));
  doc.text('Hibiscus Beach Club', tx, 11);
  doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.setTextColor(...hex('#374151'));
  doc.text(`Fechamento do Dia  —  ${dateFmt}`, tx, 17);
  doc.setFontSize(8); doc.setTextColor(...hex('#9ca3af'));
  doc.text(`Gerado as ${hora}`, PW - ML, 11, { align: 'right' });

  let y = 26;

  // ── Resumo (cards 5×2) ─────────────────────────────────────────────
  const totalLounges = occ.lounges.reduce((a, b) => a + b, 0);
  const resAtivas    = reservas.filter(r => r.status === 'reserva' || r.status === 'confirmada').length;
  const summaryCards = [
    { label: 'Beach Pax',      val: String(occ.beach) },
    { label: 'Lounge Pax',     val: String(totalLounges) },
    { label: 'Parceiros',      val: String(occ.parceiros) },
    { label: 'Reservas',       val: String(resAtivas) },
    { label: 'CHD Beach',      val: String(occ.beachChd ?? 0) },
    { label: 'CHD Lounge',     val: String(occ.loungeChd ?? 0) },
    { label: 'CHD FREE Beach', val: String(occ.beachChdFree ?? 0) },
    { label: 'CHD FREE Lge',   val: String(occ.loungeChdFree ?? 0) },
    { label: 'CTZ Beach',      val: String(occ.beachCtz ?? 0) },
    { label: 'CTZ Lounge',     val: String(occ.loungeCtz ?? 0) },
    { label: 'Almoco Beach',   val: String(occ.beachAlmoco ?? 0) },
    { label: 'Cond Beach',     val: String(occ.beachCondo ?? 0) },
  ];
  const cols5 = 6, cardW5 = (CW - (cols5 - 1) * 2) / cols5, cardH5 = 13;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < cols5; col++) {
      const c = summaryCards[row * cols5 + col];
      if (!c) continue;
      const cx = ML + col * (cardW5 + 2);
      const cy = y + row * (cardH5 + 2);
      doc.setFillColor(...hex('#f3f4f6'));
      doc.roundedRect(cx, cy, cardW5, cardH5, 1.5, 1.5, 'F');
      doc.setFontSize(6.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...hex('#6b7280'));
      doc.text(c.label, cx + cardW5 / 2, cy + 4.5, { align: 'center' });
      doc.setFontSize(11); doc.setFont('helvetica', 'bold'); doc.setTextColor(...hex('#111827'));
      doc.text(c.val, cx + cardW5 / 2, cy + 10.5, { align: 'center' });
    }
  }
  y += 2 * (cardH5 + 2) + 3;

  // ── Box: transferências do Beach para os lounges ───────────────────
  const transf: { num: number; q: number }[] = [];
  for (let i = 0; i < SPACE_CONFIGS.lounge.count; i++) {
    const inf = occ.loungeData?.[i];
    if (inf?.transferido) transf.push({ num: 501 + i, q: inf.transferidos ?? 0 });
  }
  const totalTransf = transf.reduce((a, t) => a + t.q, 0);
  const transfTxt = transf.length === 0
    ? 'Nenhuma transferência registrada no dia'
    : transf.map(t => `Lounge ${t.num}: ${t.q > 0 ? t.q : 'qtde não registrada'}`).join('   ·   ');
  doc.setFontSize(7.5);
  const transfLines = doc.splitTextToSize(transfTxt, CW - 8) as string[];
  const boxH = 8 + transfLines.length * 4 + 2;
  doc.setFillColor(...hex('#fff7ed'));
  doc.setDrawColor(...hex('#fdba74'));
  doc.roundedRect(ML, y, CW, boxH, 1.5, 1.5, 'FD');
  doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(...hex('#c2410c'));
  doc.text(`Transferências do Beach para o Lounge${transf.length > 0 ? `  —  Total: ${totalTransf} pessoa${totalTransf === 1 ? '' : 's'}` : ''}`, ML + 4, y + 5);
  doc.setFont('helvetica', 'normal'); doc.setTextColor(...hex('#374151'));
  transfLines.forEach((ln, k) => doc.text(ln, ML + 4, y + 9.5 + k * 4));
  y += boxH + 4;

  // ── Tabela (somente lounges com dados ou reserva) ──────────────────
  const tCols = [
    { h: 'Lounge',  w: 14 },
    { h: 'Pax',     w: 16 },
    { h: 'Nome',    w: 44 },
    { h: 'Canal',   w: 22 },
    { h: 'Veículo', w: 26 },
    { h: 'Obs',     w: CW - 14 - 16 - 44 - 22 - 26 },
  ];
  const obsW    = tCols[5].w - 3;
  const lineH   = 4.5;
  const padV    = 3;
  const hdrH    = 7;

  // cabeçalho
  doc.setFillColor(...hex('#1a1a2e'));
  doc.rect(ML, y, CW, hdrH, 'F');
  doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(255, 255, 255);
  let cx2 = ML;
  tCols.forEach(c => { doc.text(c.h, cx2 + 2, y + 4.8); cx2 += c.w; });
  y += hdrH;

  let rowIdx = 0;
  for (let i = 0; i < SPACE_CONFIGS.lounge.count; i++) {
    const num       = 501 + i;
    const pax       = occ.lounges[i];
    const info      = occ.loungeData?.[i];
    const activeRes = reservas.filter(r => r.loungeIdx === i && (r.status === 'reserva' || r.status === 'confirmada'));
    const hasData   = info && (info.nome || info.canal || info.veiculo || info.parceiro || info.telefone || info.obs || (info.chd ?? 0) > 0 || (info.chdFree ?? 0) > 0 || (info.ctz ?? 0) > 0);
    const isReserva = activeRes.length > 0 && pax === 0;
    if (!isReserva && pax === 0 && !hasData) continue;

    const src    = isReserva ? activeRes[0].info : info;
    // badges CHD/CTZ inline na obs
    const badges: string[] = [];
    if (!isReserva && (info?.chd     ?? 0) > 0) badges.push(`CHD: ${info!.chd}`);
    if (!isReserva && (info?.chdFree ?? 0) > 0) badges.push(`CHD FREE: ${info!.chdFree}`);
    if (!isReserva && (info?.ctz     ?? 0) > 0) badges.push(`CTZ: ${info!.ctz}`);
    const obsRaw   = [src?.obs || '', ...badges].filter(Boolean).join('  |  ');
    doc.setFontSize(7.5);
    const obsLines  = doc.splitTextToSize(obsRaw, obsW) as string[];
    // sub-linhas do Nome: telefone, parceiro, Transf. Beach
    const nomeSubLines: string[] = [];
    if (src?.telefone) nomeSubLines.push(src.telefone);
    if (src?.parceiro) nomeSubLines.push(`Parceiro: ${src.parceiro}`);
    if (!isReserva && info?.transferido) nomeSubLines.push((info.transferidos ?? 0) > 0 ? `Transf. Beach: ${info.transferidos}` : 'Transf. Beach');
    const nomeRowLines = 1 + nomeSubLines.length;
    const rowH  = Math.max(nomeRowLines * lineH + padV * 2, obsLines.length * lineH + padV * 2);

    if (y + rowH > PH - 14) { doc.addPage(); y = 14; }

    if (rowIdx % 2 === 0) {
      doc.setFillColor(...hex('#f8fafc'));
      doc.rect(ML, y, CW, rowH, 'F');
    }
    rowIdx++;

    const midY = y + padV + lineH * 0.75;
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...hex('#111827'));

    // col 0 — Lounge (bold)
    cx2 = ML;
    doc.setFont('helvetica', 'bold');
    doc.text(String(num), cx2 + 2, midY); cx2 += tCols[0].w;

    // col 1 — Pax (somente o número)
    doc.setFont('helvetica', 'normal');
    if (isReserva) doc.setTextColor(...hex('#1d4ed8')); else doc.setTextColor(...hex('#111827'));
    doc.text(isReserva ? 'Reserva' : `${pax} pax`, cx2 + 2, midY);
    cx2 += tCols[1].w;

    // col 2 — Nome + sub-linhas (telefone, parceiro, Transf. Beach)
    doc.setTextColor(...hex('#111827'));
    const nomeColW = tCols[2].w - 3;
    const nomeLines2 = doc.splitTextToSize(src?.nome || '', nomeColW) as string[];
    doc.setFont('helvetica', 'normal');
    doc.text(nomeLines2[0] || '', cx2 + 2, midY);
    nomeSubLines.forEach((sub, si) => {
      const isTransf = sub.startsWith('Transf. Beach');
      doc.setFontSize(6);
      doc.setFont('helvetica', isTransf ? 'bold' : 'normal');
      doc.setTextColor(...hex(isTransf ? '#ea580c' : '#6b7280'));
      const subLines = doc.splitTextToSize(sub, nomeColW) as string[];
      doc.text(subLines[0], cx2 + 2, midY + (si + 1) * lineH);
    });
    doc.setFontSize(7.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(...hex('#111827'));
    cx2 += tCols[2].w;

    // col 3-4 — Canal, Veículo (truncado ao width)
    [src?.canal || '', src?.veiculo || ''].forEach((val, ci) => {
      const colW  = tCols[ci + 3].w - 3;
      const lines = doc.splitTextToSize(val, colW) as string[];
      doc.text(lines[0] || '', cx2 + 2, midY);
      cx2 += tCols[ci + 3].w;
    });

    // col 5 — Obs (multi-linha, roxa se badge)
    const obsX = cx2 + 2;
    obsLines.forEach((line, li) => {
      const isBadge = badges.some(b => line.includes(b.slice(0, 6)));
      doc.setTextColor(...hex(isBadge ? '#7c3aed' : '#374151'));
      doc.text(line, obsX, y + padV + (li + 0.75) * lineH);
    });

    // linha separadora
    doc.setDrawColor(...hex('#e5e7eb'));
    doc.line(ML, y + rowH, ML + CW, y + rowH);

    y += rowH;
  }

  if (rowIdx === 0) {
    doc.setFontSize(9); doc.setFont('helvetica', 'italic'); doc.setTextColor(...hex('#9ca3af'));
    doc.text('Nenhum lounge com ocupacao registrada.', ML, y + 8);
    y += 16;
  }

  // ── Rodapé ─────────────────────────────────────────────────────────
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFillColor(...hex('#7c3aed'));
    doc.rect(0, PH - 2, PW, 2, 'F');
    doc.setFontSize(7); doc.setFont('helvetica', 'italic'); doc.setTextColor(...hex('#9ca3af'));
    doc.text('Desenvolvido por H8 Publi · h8publi.com.br', ML, PH - 4);
    doc.text(`Pagina ${p} de ${pages}`, PW - ML, PH - 4, { align: 'right' });
  }

  doc.save(`fechamento-${today}.pdf`);
}

// ── Histórico de dias anteriores ─────────────────────────────────────────────
function HistoricoBtn() {
  const [data,    setData]    = useState('');
  const [loading, setLoading] = useState(false);
  const [msg,     setMsg]     = useState('');
  const hoje = todayBRT();

  async function handleCarregar() {
    if (!data) return;
    setLoading(true); setMsg('');
    try {
      const r = await fetch(`/api/ocupacao?action=historico&data=${data}`);
      const j = await r.json() as any;
      if (!j.historico) { setMsg('Nenhum histórico encontrado para esta data.'); return; }
      const hist = j.historico;
      const occHist: OccupancyState = {
        beach:         hist.beach ?? 0,
        lounges:       Array(SPACE_CONFIGS.lounge.count).fill(0).map((_: unknown, i: number) => hist.lounges?.[i] ?? 0),
        prime:         hist.prime ?? 0,
        parceiros:     hist.parceiros ?? 0,
        colaboradores: hist.colaboradores ?? 0,
        loungeObs:     Array(SPACE_CONFIGS.lounge.count).fill('').map((_: unknown, i: number) => hist.loungeObs?.[i] ?? ''),
        loungeData:    Array(SPACE_CONFIGS.lounge.count).fill(null).map((_: unknown, i: number) => hist.loungeData?.[i] ?? emptyInfo()),
        beachChdFree:  hist.beachChdFree  ?? 0,
        beachChd:      hist.beachChd      ?? 0,
        beachCtz:      hist.beachCtz      ?? 0,
        beachAlmoco:   hist.beachAlmoco   ?? 0,
        beachCondo:    hist.beachCondo    ?? 0,
        loungeChdFree: hist.loungeChdFree ?? 0,
        loungeChd:     hist.loungeChd     ?? 0,
        loungeCtz:     hist.loungeCtz     ?? 0,
      };
      const reservasHist: LoungeReserva[] = [];
      gerarPDF(occHist, reservasHist, data);
    } catch { setMsg('Erro ao carregar histórico.'); }
    finally { setLoading(false); }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          type="date" value={data} max={hoje}
          onChange={e => { setData(e.target.value); setMsg(''); }}
          className="flex-1 rounded-2xl border-2 border-dashed border-gray-200 px-3 py-2.5 text-sm text-gray-600 focus:outline-none focus:border-blue-300"
        />
        <button
          onClick={handleCarregar} disabled={!data || loading}
          className="px-4 py-2.5 rounded-2xl border-2 border-dashed border-gray-200 text-sm text-gray-500 hover:border-blue-300 hover:text-blue-500 transition-colors disabled:opacity-40"
        >
          {loading ? '...' : '🕐 Histórico'}
        </button>
      </div>
      {msg && <p className="text-xs text-center text-gray-400">{msg}</p>}
    </div>
  );
}

// ── Página principal ──────────────────────────────────────────────────────────
export function OccupancyInput() {
  const { avisos } = useAviso();
  const activeAvisos  = avisos.filter(a => a.active && a.text.trim() && (a.area === 'todos' || a.area === 'entrada' || !a.area));
  const avisosCompact = activeAvisos.filter(a => a.layout !== 'expandido');
  const avisosExpand  = activeAvisos.filter(a => a.layout === 'expandido');
  const [avisoTick,    setAvisoTick]    = useState(0);
  const [avisoFade,    setAvisoFade]    = useState(true);
  const [avisoDismiss, setAvisoDismiss] = useState(false);
  useEffect(() => {
    if (avisosCompact.length <= 1) return;
    const id = setInterval(() => {
      setAvisoFade(false);
      setTimeout(() => { setAvisoTick(t => (t + 1) % avisosCompact.length); setAvisoFade(true); }, 300);
    }, 5000);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avisosCompact.length]);

  const [occ,      setOcc]      = useState<OccupancyState>({ ...DEFAULT });
  const [reservas, setReservas] = useState<LoungeReserva[]>([]);
  const [saved,    setSaved]    = useState(false);
  const [loading,  setLoading]  = useState(true);
  const [acomodando, setAcomodando] = useState<LoungeReserva | null>(null);
  const [showReservaModal,   setShowReservaModal]   = useState(false);
  const [showReservasModal,  setShowReservasModal]  = useState(false);
  const [showProximasModal,  setShowProximasModal]  = useState(false);
  const [editarReservaId,    setEditarReservaId]    = useState<string | null>(null);
  const [alertaReservas, setAlertaReservas] = useState(false);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const occRef    = useRef(occ);
  occRef.current  = occ;

  const lido = useRef(false);
  useEffect(() => {
    let vivo = true; let t: ReturnType<typeof setTimeout>;
    const aplicar = (d: any) => {
      const { reservasHoje, ...rest } = d;
      setOcc(rest);
      setReservas(reservasHoje ?? []);
    };
    const primeira = () => fetchOcc().then(d => {
      if (!vivo) return;
      if (d) { lido.current = true; aplicar(d); setLoading(false); }
      else t = setTimeout(primeira, 5000); // falhou: tenta de novo, sem mostrar nem salvar zeros
    });
    primeira();
    const id = setInterval(() => fetchOcc().then(d => { if (vivo && d) { lido.current = true; aplicar(d); } }), 30_000);
    return () => { vivo = false; clearTimeout(t); clearInterval(id); };
  }, []);

  // Alerta 10h30
  useEffect(() => {
    function checkAlerta() {
      const agora = new Date();
      const brt = new Date(agora.toLocaleString('en-US', { timeZone: 'America/Recife' }));
      const h = brt.getHours(), m = brt.getMinutes();
      const depois1030 = h > 10 || (h === 10 && m >= 30);
      const pendentes = reservas.filter(r => r.data === todayBRT() && r.status === 'reserva').length;
      setAlertaReservas(depois1030 && pendentes > 0);
    }
    checkAlerta();
    const id = setInterval(checkAlerta, 60_000);
    return () => clearInterval(id);
  }, [reservas]);

  const update = useCallback((next: OccupancyState) => {
    setOcc(next);
    if (!lido.current) return; // nunca leu do servidor: não grava
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      await saveOcc(next);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }, 300);
  }, []);

  const totalLounges = occ.lounges.reduce((a, b) => a + b, 0);
  const maxLounges   = SPACE_CONFIGS.lounge.max * SPACE_CONFIGS.lounge.count;
  const pctLounge    = totalLounges / maxLounges;
  const pctBeach     = occ.beach / SPACE_CONFIGS.beach.max;
  const badgeColor   = (pct: number) =>
    pct >= 0.9 ? 'bg-red-100 text-red-700' : pct >= 0.6 ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700';

  const reservasAtivas = reservas.filter(r => r.data === todayBRT() && (r.status === 'reserva' || r.status === 'confirmada'));

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-400 text-sm animate-pulse">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 shadow-sm sticky top-0 z-10">
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-400 uppercase tracking-wider">Hibiscus Beach Club</p>
            <h1 className="text-base font-bold text-gray-900">Controle de Ocupação</h1>
          </div>
          <div className={`text-xs font-medium px-3 py-1 rounded-full transition-all ${
            saved ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-400'
          }`}>
            {saved ? '✓ Salvo' : new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
          </div>
        </div>
        {/* Avisos */}
        {activeAvisos.length > 0 && !avisoDismiss && (
          <div className="bg-amber-50 border-t border-amber-200 px-4 py-2 flex flex-col gap-1.5">
            {avisosCompact.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-amber-500">📢</span>
                <p
                  className="flex-1 text-xs font-medium text-amber-800 transition-opacity duration-300"
                  style={{ opacity: avisoFade ? 1 : 0 }}
                >
                  {avisosCompact[avisoTick % avisosCompact.length]?.text}
                </p>
                {avisosCompact.length > 1 && (
                  <span className="text-[10px] text-amber-400 shrink-0">
                    {(avisoTick % avisosCompact.length) + 1}/{avisosCompact.length}
                  </span>
                )}
                <button onClick={() => setAvisoDismiss(true)} className="text-amber-400 hover:text-amber-600 shrink-0">
                  <span className="text-xs">✕</span>
                </button>
              </div>
            )}
            {avisosExpand.map((a, i) => <AvisoCard key={i} text={a.text} />)}
          </div>
        )}
      </div>

      {/* Banner alerta 10h30 */}
      {alertaReservas && (
        <div
          className="animate-pulse bg-amber-400 text-amber-900 text-sm font-semibold text-center py-2.5 px-4 cursor-pointer"
          onClick={() => setShowReservasModal(true)}
        >
          ⚠️ {reservasAtivas.filter(r => r.status === 'reserva').length} reserva(s) pendente(s) — confirmar com o comercial
        </div>
      )}

      <div className="max-w-lg mx-auto px-4 pt-5 flex flex-col gap-4">

        {/* Parceiros */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-gray-800">🤝 Parceiros</p>
              <p className="text-xs text-gray-400">Uber, Táxi e Guias</p>
            </div>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">hoje</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <StepBtn label="−" onClick={() => update({ ...occRef.current, parceiros: clamp((occRef.current.parceiros ?? 0) - 1, 0, 999) })} />
            <div className="flex-1 text-center">
              <span className="text-5xl font-bold text-gray-900">{occ.parceiros ?? 0}</span>
            </div>
            <StepBtn label="+" onClick={() => update({ ...occRef.current, parceiros: clamp((occRef.current.parceiros ?? 0) + 1, 0, 999) })} />
          </div>
          <p className="text-xs text-gray-300 text-center">Toque e segure +/− para alterar rapidamente</p>
        </div>

        {/* Beach */}
        <Counter
          label="Beach"
          sublabel={`Capacidade total: ${SPACE_CONFIGS.beach.max} pessoas`}
          value={occ.beach} max={SPACE_CONFIGS.beach.max} color={badgeColor(pctBeach)}
          onInc={() => update({ ...occRef.current, beach: clamp(occRef.current.beach + 1, 0, SPACE_CONFIGS.beach.max) })}
          onDec={() => update({ ...occRef.current, beach: clamp(occRef.current.beach - 1, 0, SPACE_CONFIGS.beach.max) })}
        />

        {/* Categorias Beach */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col gap-2">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Categorias Beach</p>
          <div className="grid grid-cols-2 gap-3">
            <MiniCounter label="CHD" value={occ.beachChd ?? 0}
              onInc={() => update({ ...occRef.current, beachChd: (occRef.current.beachChd ?? 0) + 1, beach: clamp(occRef.current.beach + 1, 0, SPACE_CONFIGS.beach.max) })}
              onDec={() => { const cur = occRef.current; if ((cur.beachChd ?? 0) <= 0) return; update({ ...cur, beachChd: cur.beachChd! - 1, beach: clamp(cur.beach - 1, 0, SPACE_CONFIGS.beach.max) }); }} />
            <MiniCounter label="CHD FREE" value={occ.beachChdFree ?? 0}
              onInc={() => update({ ...occRef.current, beachChdFree: (occRef.current.beachChdFree ?? 0) + 1, beach: clamp(occRef.current.beach + 1, 0, SPACE_CONFIGS.beach.max) })}
              onDec={() => { const cur = occRef.current; if ((cur.beachChdFree ?? 0) <= 0) return; update({ ...cur, beachChdFree: cur.beachChdFree! - 1, beach: clamp(cur.beach - 1, 0, SPACE_CONFIGS.beach.max) }); }} />
            <MiniCounter label="CTZ" value={occ.beachCtz ?? 0}
              onInc={() => update({ ...occRef.current, beachCtz: (occRef.current.beachCtz ?? 0) + 1, beach: clamp(occRef.current.beach + 1, 0, SPACE_CONFIGS.beach.max) })}
              onDec={() => { const cur = occRef.current; if ((cur.beachCtz ?? 0) <= 0) return; update({ ...cur, beachCtz: cur.beachCtz! - 1, beach: clamp(cur.beach - 1, 0, SPACE_CONFIGS.beach.max) }); }} />
            <MiniCounter label="ALMOÇO" value={occ.beachAlmoco ?? 0}
              onInc={() => update({ ...occRef.current, beachAlmoco: (occRef.current.beachAlmoco ?? 0) + 1, beach: clamp(occRef.current.beach + 1, 0, SPACE_CONFIGS.beach.max) })}
              onDec={() => { const cur = occRef.current; if ((cur.beachAlmoco ?? 0) <= 0) return; update({ ...cur, beachAlmoco: cur.beachAlmoco! - 1, beach: clamp(cur.beach - 1, 0, SPACE_CONFIGS.beach.max) }); }} />
            <MiniCounter label="CONDOMÍNIO" value={occ.beachCondo ?? 0}
              onInc={() => update({ ...occRef.current, beachCondo: (occRef.current.beachCondo ?? 0) + 1, beach: clamp(occRef.current.beach + 1, 0, SPACE_CONFIGS.beach.max) })}
              onDec={() => { const cur = occRef.current; if ((cur.beachCondo ?? 0) <= 0) return; update({ ...cur, beachCondo: cur.beachCondo! - 1, beach: clamp(cur.beach - 1, 0, SPACE_CONFIGS.beach.max) }); }} />
          </div>
        </div>

        {/* Lounges */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-bold text-gray-800">🛋️ Lounges</p>
              <p className="text-xs text-gray-400">{SPACE_CONFIGS.lounge.count} lounges · {SPACE_CONFIGS.lounge.max} espreguiçadeiras cada</p>
            </div>
            <div className="flex items-center gap-2">
              {reservasAtivas.length > 0 && (
                <button onClick={() => setShowReservasModal(true)}
                  className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                  📋 {reservasAtivas.length}
                </button>
              )}
              <button onClick={() => setShowProximasModal(true)}
                className="text-xs font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 hover:bg-purple-200">
                📅 Próximas
              </button>
              <button onClick={() => setShowReservaModal(true)}
                className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200">
                + Reserva
              </button>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${badgeColor(pctLounge)}`}>
                {Math.round(pctLounge * 100)}%
              </span>
            </div>
          </div>

          <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all duration-300 ${pctLounge >= 0.9 ? 'bg-red-500' : pctLounge >= 0.6 ? 'bg-yellow-400' : 'bg-green-500'}`}
              style={{ width: `${Math.round(pctLounge * 100)}%` }} />
          </div>

          <div className="text-center py-1">
            <span className="text-5xl font-bold text-gray-900">{totalLounges}</span>
            <span className="text-lg text-gray-400 ml-1">/{maxLounges}</span>
          </div>

          {(() => {
            const total     = SPACE_CONFIGS.lounge.count;
            const ocupados  = occ.lounges.slice(0, total).filter(v => v > 0).length;
            const semLounge = reservasAtivas.filter(r => r.loungeIdx < 0).length;
            const presos    = new Set(reservasAtivas.filter(r => r.loungeIdx >= 0 && !(occ.lounges[r.loungeIdx] > 0)).map(r => r.loungeIdx)).size;
            const reservados = semLounge + presos;
            const livres    = Math.max(0, total - ocupados - reservados);
            return (
              <div className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${livres === 0 ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
                <div>
                  <p className={`text-[10px] font-bold uppercase tracking-wider ${livres === 0 ? 'text-red-700' : 'text-green-700'}`}>Disponíveis para venda</p>
                  <p className="text-[11px] text-gray-500">{ocupados} ocupado{ocupados !== 1 ? 's' : ''} · {reservados} reservado{reservados !== 1 ? 's' : ''} · {total} no total</p>
                </div>
                <p className={`text-3xl font-black tabular-nums leading-none ${livres === 0 ? 'text-red-600' : 'text-green-700'}`}>
                  {livres}<span className="text-sm font-semibold text-gray-400"> /{total}</span>
                </p>
              </div>
            );
          })()}

          <LoungeGrid
            occ={occ} reservas={reservasAtivas}
            update={update}
            onReservaUpdate={r => setReservas(prev => prev.map(x => x.id === r.id ? r : x))}
            onEditarReserva={r => { setEditarReservaId(r.id); setShowReservasModal(true); }}
            acomodando={acomodando} setAcomodando={setAcomodando}
          />

        </div>

        {/* Exportar PDF */}
        <div className="flex flex-col gap-2">
          <button
            onClick={() => gerarPDF(occ, reservas)}
            className="w-full py-3 rounded-2xl border-2 border-dashed border-blue-200 text-sm text-blue-500 hover:border-blue-400 hover:text-blue-600 transition-colors"
          >
            📄 Exportar relatório de hoje (PDF)
          </button>
          <HistoricoBtn />
        </div>

        {/* Zerar tudo */}
        <button
          onClick={() => {
            const senha = window.prompt('Digite a senha para zerar:');
            if (senha === null) return;
            if (senha !== '@!$') { window.alert('Senha incorreta.'); return; }
            update({
              beach: 0, lounges: Array(SPACE_CONFIGS.lounge.count).fill(0),
              prime: 0, parceiros: 0, colaboradores: occRef.current.colaboradores,
              loungeObs: Array(SPACE_CONFIGS.lounge.count).fill(''),
              loungeData: Array(SPACE_CONFIGS.lounge.count).fill(null).map(emptyInfo),
              beachChdFree: 0, beachChd: 0, beachCtz: 0, beachAlmoco: 0, beachCondo: 0,
              loungeChdFree: 0, loungeChd: 0, loungeCtz: 0,
            });
          }}
          className="w-full py-3 rounded-2xl border-2 border-dashed border-gray-200 text-sm text-gray-400 hover:border-red-300 hover:text-red-400 transition-colors"
        >
          Zerar tudo
        </button>

      </div>

      <div className="text-center py-6">
        <p className="text-[10px] text-gray-300 leading-tight">Desenvolvido por</p>
        <p className="text-[11px] font-bold text-gray-400 leading-tight"><a href="https://h8publi.com.br" target="_blank" rel="noopener noreferrer" className="hover:underline">H8 Publi</a></p>
      </div>

      {showReservaModal   && <ReservaModal  onClose={() => setShowReservaModal(false)}  onSave={r => setReservas(prev => [...prev, r])} />}
      {showReservasModal  && <ReservasModal reservas={reservasAtivas} editarId={editarReservaId}
        onAcomodar={r => { setAcomodando(r); setShowReservasModal(false); setEditarReservaId(null); }}
        onClose={() => { setShowReservasModal(false); setEditarReservaId(null); }}
        onUpdate={r => setReservas(prev => r.data === todayBRT()
          ? prev.map(x => x.id === r.id ? r : x)
          : prev.filter(x => x.id !== r.id))} />}
      {showProximasModal  && <ProximasModal onClose={() => setShowProximasModal(false)}
        onCancel={(id, _data) => setReservas(prev => prev.map(x => x.id === id ? { ...x, status: 'cancelada' } : x))}
        onEdit={u => setReservas(prev => u.data === todayBRT()
          ? (prev.some(x => x.id === u.id) ? prev.map(x => x.id === u.id ? u : x) : [...prev, u])
          : prev.filter(x => x.id !== u.id))} />}
    </div>
  );
}
