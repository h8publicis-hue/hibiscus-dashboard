import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { CANAIS_PREVISAO, CAPACIDADE, DiaPrevisao, Previsao, QtdCanal, totaisDia, usePrevisao } from '../hooks/usePrevisao';
import { hojeBRT, nomeMes } from '../components/QuadroView';

const DIAS_SEM = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const mover = (mes: string, d: number) => {
  const [a, m] = mes.split('-').map(Number);
  const x = new Date(a, m - 1 + d, 1);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`;
};
const fmt = (n: number) => n.toLocaleString('pt-BR');
const corLotacao = (pct: number) => pct >= 100 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-400' : 'bg-emerald-500';

function Barra({ valor, max }: { valor: number; max: number }) {
  const pct = max > 0 ? Math.round((valor / max) * 100) : 0;
  return <div className="h-[0.35em] w-full rounded-full bg-slate-200"><div className={`h-full rounded-full ${corLotacao(pct)}`} style={{ width: `${Math.min(100, pct)}%` }} /></div>;
}

function ResumoDia({ d }: { d?: DiaPrevisao }) {
  const t = totaisDia(d);
  const tem = t.beach || t.loungeQtd || t.loungePessoas;
  if (!tem) return <span className="text-slate-300 text-[0.85em]">–</span>;
  const detalhe = CANAIS_PREVISAO.map(c => { const q = d?.canais?.[c.id]; return q ? `${c.nome}: Beach ${q.beach} · ${q.loungeQtd} lounges (${q.loungePessoas} pess.)` : ''; }).filter(Boolean).join('\n');
  return (
    <div className="flex flex-col gap-[0.3em] w-full" title={detalhe}>
      <div>
        <div className="flex justify-between text-[0.8em] leading-tight"><span className="text-slate-500">Beach</span><span className="font-semibold tabular-nums">{fmt(t.beach)}</span></div>
        <Barra valor={t.beach} max={CAPACIDADE.beach} />
      </div>
      <div>
        <div className="flex justify-between text-[0.8em] leading-tight"><span className="text-slate-500">Lounge</span><span className="font-semibold tabular-nums">{t.loungeQtd}/{CAPACIDADE.lounges}</span></div>
        <Barra valor={t.loungeQtd} max={CAPACIDADE.lounges} />
        {t.loungePessoas > 0 && <div className="text-[0.7em] text-slate-500 text-right tabular-nums">{fmt(t.loungePessoas)} pess.</div>}
      </div>
      {d?.obs && <div className="text-[0.7em] text-slate-600 leading-tight break-words">{d.obs}</div>}
    </div>
  );
}

function Calendario({ previsao, mes, onDiaClick }: { previsao: Previsao; mes: string; onDiaClick?: (data: string) => void }) {
  const hoje = hojeBRT();
  const [a, m] = mes.split('-').map(Number);
  const total = new Date(a, m, 0).getDate();
  const primeiro = new Date(a, m - 1, 1).getDay();
  const semanas = Math.ceil((primeiro + total) / 7);
  const Tag: any = onDiaClick ? 'button' : 'div';
  const props = (data: string) => onDiaClick ? { type: 'button', onClick: () => onDiaClick(data) } : {};
  return (
    <>
      <div className="hidden md:grid grid-cols-7 gap-[0.3em] mb-[0.3em]">
        {DIAS_SEM.map(d => <div key={d} className="text-center text-[0.85em] text-slate-500">{d}</div>)}
      </div>
      <div className="hidden md:grid grid-cols-7 gap-[0.3em] flex-1 min-h-0" style={{ gridTemplateRows: `repeat(${semanas}, minmax(0,1fr))` }}>
        {Array.from({ length: semanas * 7 }, (_, i) => {
          const dia = i - primeiro + 1;
          if (dia < 1 || dia > total) return <div key={i} className="rounded border border-slate-100 bg-slate-50/60" />;
          const data = `${mes}-${String(dia).padStart(2, '0')}`;
          const ehHoje = data === hoje;
          return (
            <Tag key={i} {...props(data)} className={`rounded border p-[0.35em] text-left flex flex-col gap-[0.25em] overflow-hidden min-h-0 ${data < hoje && !onDiaClick ? 'opacity-60' : ''} ${ehHoje ? 'border-indigo-500 ring-2 ring-indigo-300' : 'border-slate-200'} ${onDiaClick ? 'hover:bg-indigo-50 cursor-pointer' : ''}`}>
              <span className={`text-[0.85em] font-semibold leading-none ${ehHoje ? 'text-indigo-700' : 'text-slate-500'}`}>{dia}</span>
              <ResumoDia d={previsao.dias[data]} />
            </Tag>
          );
        })}
      </div>
      {/* Celular: um dia por linha, todos os dias do mês */}
      <div className="md:hidden flex flex-col gap-[0.4em]">
        {Array.from({ length: total }, (_, i) => i + 1).map(dia => {
          const data = `${mes}-${String(dia).padStart(2, '0')}`;
          const ehHoje = data === hoje;
          return (
            <Tag key={dia} {...props(data)} className={`flex gap-[0.7em] rounded border p-[0.5em] text-left ${ehHoje ? 'border-indigo-500 ring-2 ring-indigo-300' : 'border-slate-200'}`}>
              <div className="w-[3.2em] shrink-0 text-center leading-tight">
                <div className={`text-[1.3em] font-semibold ${ehHoje ? 'text-indigo-700' : 'text-slate-700'}`}>{dia}</div>
                <div className="text-[0.75em] text-slate-500">{DIAS_SEM[new Date(a, m - 1, dia).getDay()]}</div>
              </div>
              <div className="flex-1 min-w-0"><ResumoDia d={previsao.dias[data]} /></div>
            </Tag>
          );
        })}
      </div>
    </>
  );
}

const inp = 'border border-slate-300 rounded px-2 py-1 text-sm bg-white w-full text-right tabular-nums';

function EditorDia({ data, dia, onClose, onSave }: { data: string; dia?: DiaPrevisao; onClose: () => void; onSave: (d: DiaPrevisao) => void }) {
  const [canais, setCanais] = useState<DiaPrevisao['canais']>(() => JSON.parse(JSON.stringify(dia?.canais ?? {})));
  const [obs, setObs] = useState(dia?.obs ?? '');
  const set = (id: string, campo: keyof QtdCanal, v: string) => setCanais(c => ({ ...c, [id]: { beach: 0, loungeQtd: 0, loungePessoas: 0, ...(c as any)[id], [campo]: Math.max(0, parseInt(v.replace(/\D/g, '') || '0', 10)) } }));
  const t = totaisDia({ canais, obs });
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl w-full max-w-lg p-4 space-y-3 max-h-[90vh] overflow-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Previsão de {data.split('-').reverse().join('/')}</h3>
          <button onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </div>
        <div className="grid grid-cols-[1fr_5.5em_5.5em_5.5em] gap-x-2 gap-y-1.5 items-center text-sm">
          <span />
          <span className="text-xs text-slate-500 text-right">Beach (pess.)</span>
          <span className="text-xs text-slate-500 text-right">Lounges (qtd)</span>
          <span className="text-xs text-slate-500 text-right">Lounge (pess.)</span>
          {CANAIS_PREVISAO.map(c => {
            const q = (canais as any)[c.id] as QtdCanal | undefined;
            return [
              <span key={c.id}>{c.nome}</span>,
              ...(['beach', 'loungeQtd', 'loungePessoas'] as const).map(campo => (
                <input key={c.id + campo} className={inp} inputMode="numeric" value={q?.[campo] ? q[campo] : ''} placeholder="0" onChange={e => set(c.id, campo, e.target.value)} />
              )),
            ];
          })}
          <span className="font-semibold border-t pt-1">Total</span>
          <span className="font-semibold text-right border-t pt-1 tabular-nums">{fmt(t.beach)}</span>
          <span className="font-semibold text-right border-t pt-1 tabular-nums">{t.loungeQtd}</span>
          <span className="font-semibold text-right border-t pt-1 tabular-nums">{fmt(t.loungePessoas)}</span>
        </div>
        <input className="border border-slate-300 rounded px-2 py-1 text-sm bg-white w-full" value={obs} maxLength={200} placeholder="Observação (opcional)" onChange={e => setObs(e.target.value)} />
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded border border-slate-300">Cancelar</button>
          <button onClick={() => onSave({ canais, obs })} className="px-3 py-1.5 text-sm rounded bg-indigo-700 text-white">Salvar</button>
        </div>
      </div>
    </div>
  );
}

// Aba "Previsão de ocupação" dentro do Quadro (já protegida pela senha do Quadro)
export function PrevisaoEditor() {
  const { previsao, saving, salvar } = usePrevisao(0);
  const [mes, setMes] = useState(hojeBRT().slice(0, 7));
  const [dia, setDia] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const gravar = async (data: string, d: DiaPrevisao) => {
    const dias = { ...previsao.dias };
    const t = totaisDia(d);
    if (t.beach || t.loungeQtd || t.loungePessoas || d.obs.trim()) dias[data] = d; else delete dias[data];
    setDia(null);
    const ok = await salvar({ dias });
    setMsg(ok ? 'Salvo' : 'Erro ao salvar — confira a senha e tente de novo');
    setTimeout(() => setMsg(''), 2500);
  };
  return (
    <div className="p-4 space-y-3 max-w-[1500px] mx-auto">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-xl font-semibold">Previsão de ocupação · {nomeMes(mes)}</h1>
        <div className="flex items-center gap-1">
          <button onClick={() => setMes(mover(mes, -1))} className="p-1 rounded border border-slate-300" aria-label="Mês anterior"><ChevronLeft size={16} /></button>
          <button onClick={() => setMes(hojeBRT().slice(0, 7))} className="px-2 py-1 text-sm rounded border border-slate-300">Hoje</button>
          <button onClick={() => setMes(mover(mes, 1))} className="p-1 rounded border border-slate-300" aria-label="Próximo mês"><ChevronRight size={16} /></button>
        </div>
        <span className="text-sm text-slate-500">Clique num dia para preencher. {saving ? 'Salvando…' : msg}</span>
        <a href="/previsao" target="_blank" rel="noreferrer" className="ml-auto text-sm text-indigo-700 underline">Abrir link de visualização</a>
      </div>
      <div className="rounded-xl border border-slate-200 p-2 flex flex-col md:h-[min(75vh,760px)] md:min-h-[480px]">
        <Calendario previsao={previsao} mes={mes} onDiaClick={setDia} />
      </div>
      {dia && <EditorDia data={dia} dia={previsao.dias[dia]} onClose={() => setDia(null)} onSave={d => gravar(dia, d)} />}
    </div>
  );
}

// Página pública só de leitura, para compartilhar / TV
export function PrevisaoTv() {
  const { previsao } = usePrevisao(60_000);
  const [mes, setMes] = useState(hojeBRT().slice(0, 7));
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const atual = hojeBRT().slice(0, 7);
    if (mes === atual) return;
    const id = setTimeout(() => setMes(hojeBRT().slice(0, 7)), 120_000);
    return () => clearTimeout(id);
  }, [mes]);
  return (
    <div ref={raiz} className="fixed inset-0 overflow-y-auto bg-white p-4 flex flex-col">
      <div className="flex items-center justify-center gap-3 mb-3 shrink-0">
        <img src="/logo.png" alt="Grupo Hibiscus" className="h-10 w-auto mr-2" />
        <button onClick={() => setMes(mover(mes, -1))} aria-label="Mês anterior" className="p-1 rounded text-slate-500 hover:bg-slate-100"><ChevronLeft size={22} /></button>
        <h1 className="text-2xl font-semibold">Previsão de ocupação · {nomeMes(mes)}</h1>
        <button onClick={() => setMes(mover(mes, 1))} aria-label="Próximo mês" className="p-1 rounded text-slate-500 hover:bg-slate-100"><ChevronRight size={22} /></button>
      </div>
      <Calendario previsao={previsao} mes={mes} />
      <p className="text-center text-xs text-slate-400 mt-2 shrink-0">Beach em pessoas (capacidade {CAPACIDADE.beach}) · Lounges em quantidade (de {CAPACIDADE.lounges}) e pessoas</p>
    </div>
  );
}
