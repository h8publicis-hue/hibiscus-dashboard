import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { CANAIS_PREVISAO, CAPACIDADE, CASAS, Casa, CanaisDia, DiaPrevisao, Previsao, QtdCanal, canaisDa, PAYTOUR_MAX, ocupacaoCasa, paytourPessoas, totaisDia, usePrevisao } from '../hooks/usePrevisao';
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

function Disponivel({ disponivel }: { disponivel: number }) {
  return disponivel >= 0
    ? <span className="text-emerald-700 font-semibold">{fmt(disponivel)} disp.</span>
    : <span className="text-rose-600 font-semibold">{fmt(-disponivel)} acima</span>;
}

function PaytourLinha({ n, className = '' }: { n: number; className?: string }) {
  if (!n) return null;
  const acima = n > PAYTOUR_MAX;
  return (
    <div className={`flex justify-between gap-2 ${acima ? 'text-red-600 font-semibold' : 'text-slate-600'} ${className}`}>
      <span>Paytour</span><span className={`tabular-nums ${acima ? '' : 'font-semibold text-slate-900'}`}>{fmt(n)}/{PAYTOUR_MAX}{acima ? ` (+${n - PAYTOUR_MAX})` : ''}</span>
    </div>
  );
}

function BlocoCasaDesktop({ d, casa }: { d?: DiaPrevisao; casa: Casa }) {
  const o = ocupacaoCasa(d, casa);
  if (!(o.beach || o.loungeQtd || o.loungePessoas)) return null;
  const sigla = CASAS.find(c => c.id === casa)!.sigla;
  return (
    <div className="w-full rounded-lg bg-slate-50 border border-slate-100 p-2 tabular-nums">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-bold text-indigo-700">{sigla}</span>
        <span className="text-lg font-bold leading-none">{fmt(o.total)}<span className="text-xs font-normal text-slate-500">/{CAPACIDADE.total}</span></span>
      </div>
      <Barra valor={o.total} max={CAPACIDADE.total} />
      <div className="text-xs text-right mt-0.5"><Disponivel disponivel={o.disponivel} /></div>
      <div className="mt-1 text-sm leading-snug text-slate-600">
        <div className="flex justify-between"><span>Beach</span><span className="font-semibold text-slate-900">{fmt(o.beach)}</span></div>
        <div className="flex justify-between gap-2"><span>Lounge</span><span className="font-semibold text-slate-900 whitespace-nowrap">{o.loungeQtd}{casa === 'hbc' ? `/${CAPACIDADE.lounges}` : ''}</span></div>
        <div className="text-right text-xs text-slate-500 whitespace-nowrap">{fmt(o.loungePessoas)} pessoas nos lounges</div>
        <PaytourLinha n={paytourPessoas(d, casa)} className="border-t border-slate-200 mt-1 pt-1" />
      </div>
    </div>
  );
}

const detalheCasas = (d?: DiaPrevisao) => CASAS.map(cs => {
  const linhas = CANAIS_PREVISAO.map(c => { const q = canaisDa(d, cs.id)[c.id]; return q ? `  ${c.nome}: Beach ${q.beach} · ${q.loungeQtd} lounges (${q.loungePessoas} pess.)` : ''; }).filter(Boolean);
  return linhas.length ? `${cs.sigla}\n${linhas.join('\n')}` : '';
}).filter(Boolean).join('\n');

function ResumoDia({ d }: { d?: DiaPrevisao }) {
  const tem = CASAS.some(c => { const t = totaisDia(d, c.id); return t.beach || t.loungeQtd || t.loungePessoas; });
  if (!tem && !d?.obs) return <span className="text-slate-300 text-[0.85em]">–</span>;
  return (
    <div className="flex flex-col gap-2 w-full" title={detalheCasas(d)}>
      {CASAS.map(c => <BlocoCasaDesktop key={c.id} d={d} casa={c.id} />)}
      {d?.obs && <div className="text-xs text-slate-600 leading-tight break-words">{d.obs}</div>}
    </div>
  );
}

function CartaoDiaMobile({ dia, data, semana, d, ehHoje, onDiaClick }: { dia: number; data: string; semana: string; d?: DiaPrevisao; ehHoje: boolean; onDiaClick?: (data: string) => void }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const casasComDado = CASAS.filter(c => { const t = totaisDia(d, c.id); return t.beach || t.loungeQtd || t.loungePessoas; });
  const tem = casasComDado.length > 0;
  useEffect(() => { if (ehHoje) ref.current?.scrollIntoView({ block: 'center' }); }, [ehHoje]);
  const clique = () => { if (onDiaClick) onDiaClick(data); else if (tem) setAberto(o => !o); };
  return (
    <div ref={ref} className={`rounded-xl border ${ehHoje ? 'border-indigo-500 ring-2 ring-indigo-300' : 'border-slate-200'} ${!tem && !ehHoje ? 'bg-slate-50/60' : 'bg-white'}`}>
      <button type="button" onClick={clique} className="w-full flex items-start gap-3 p-3 text-left min-h-[3.5rem]">
        <div className="w-12 shrink-0 text-center leading-tight">
          <div className={`text-2xl font-semibold ${ehHoje ? 'text-indigo-700' : 'text-slate-700'}`}>{dia}</div>
          <div className="text-xs text-slate-500">{semana}</div>
        </div>
        {tem ? (
          <div className="flex-1 min-w-0 flex flex-col gap-3">
            {casasComDado.map(c => {
              const o = ocupacaoCasa(d, c.id);
              return (
                <div key={c.id} className="rounded-lg bg-slate-50 border border-slate-100 p-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-bold text-indigo-700">{c.sigla}</span>
                    <span className="text-xl font-bold tabular-nums leading-none">{fmt(o.total)}<span className="text-sm font-normal text-slate-500">/{CAPACIDADE.total}</span></span>
                  </div>
                  <Barra valor={o.total} max={CAPACIDADE.total} />
                  <div className="text-sm text-right mt-0.5"><Disponivel disponivel={o.disponivel} /></div>
                  <div className="grid grid-cols-2 gap-3 mt-1.5 text-sm tabular-nums">
                    <div><span className="text-slate-500">Beach </span><span className="font-semibold">{fmt(o.beach)}</span></div>
                    <div className="text-right"><span className="text-slate-500">Lounge </span><span className="font-semibold">{o.loungeQtd}{c.id === 'hbc' ? `/${CAPACIDADE.lounges}` : ''}</span><span className="text-slate-500"> · {fmt(o.loungePessoas)} pess.</span></div>
                  </div>
                  <PaytourLinha n={paytourPessoas(d, c.id)} className="text-sm mt-1" />
                </div>
              );
            })}
          </div>
        ) : <span className="flex-1 text-sm text-slate-300 self-center">{ehHoje ? 'Hoje · sem previsão' : 'Sem previsão'}</span>}
        {!onDiaClick && tem && <ChevronDown size={18} className={`shrink-0 self-center text-slate-400 transition-transform ${aberto ? 'rotate-180' : ''}`} />}
      </button>
      {d?.obs && <div className="px-3 pb-2 -mt-1 text-sm text-slate-600 break-words">{d.obs}</div>}
      {aberto && !onDiaClick && (
        <div className="border-t border-slate-100 px-3 py-2 text-sm space-y-2">
          {casasComDado.map(cs => (
            <div key={cs.id}>
              <div className="text-xs font-semibold text-indigo-700 mb-1">{cs.sigla}</div>
              <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 gap-y-1 tabular-nums">
                <span /><span className="text-xs text-slate-500 text-right">Beach</span><span className="text-xs text-slate-500 text-right">Lounges</span><span className="text-xs text-slate-500 text-right">Pess.</span>
                {CANAIS_PREVISAO.filter(c => canaisDa(d, cs.id)[c.id]).map(c => { const q = canaisDa(d, cs.id)[c.id]!; return [
                  <span key={c.id} className="text-slate-700">{c.nome}</span>,
                  <span key={c.id + 'b'} className="text-right">{q.beach || '–'}</span>,
                  <span key={c.id + 'l'} className="text-right">{q.loungeQtd || '–'}</span>,
                  <span key={c.id + 'p'} className="text-right">{q.loungePessoas || '–'}</span>,
                ]; })}
              </div>
            </div>
          ))}
        </div>
      )}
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
      <div className="hidden md:grid grid-cols-7 gap-[0.3em] flex-1" style={{ gridTemplateRows: `repeat(${semanas}, minmax(6.5em, auto))` }}>
        {Array.from({ length: semanas * 7 }, (_, i) => {
          const dia = i - primeiro + 1;
          if (dia < 1 || dia > total) return <div key={i} className="rounded border border-slate-100 bg-slate-50/60" />;
          const data = `${mes}-${String(dia).padStart(2, '0')}`;
          const ehHoje = data === hoje;
          return (
            <Tag key={i} {...props(data)} className={`rounded-lg border p-2 text-left flex flex-col gap-2 ${data < hoje && !onDiaClick ? 'opacity-60' : ''} ${ehHoje ? 'border-indigo-500 ring-2 ring-indigo-300' : 'border-slate-200'} ${onDiaClick ? 'hover:bg-indigo-50 cursor-pointer' : ''}`}>
              <span className={`text-base font-semibold leading-none ${ehHoje ? 'text-indigo-700' : 'text-slate-500'}`}>{dia}</span>
              <ResumoDia d={previsao.dias[data]} />
            </Tag>
          );
        })}
      </div>
      {/* Celular: um cartão por dia (toque para ver os canais) */}
      <div className="md:hidden flex flex-col gap-2">
        {Array.from({ length: total }, (_, i) => i + 1).map(dia => (
          <CartaoDiaMobile key={dia} dia={dia} data={`${mes}-${String(dia).padStart(2, '0')}`} semana={DIAS_SEM[new Date(a, m - 1, dia).getDay()]} d={previsao.dias[`${mes}-${String(dia).padStart(2, '0')}`]} ehHoje={`${mes}-${String(dia).padStart(2, '0')}` === hoje} onDiaClick={onDiaClick} />
        ))}
      </div>
    </>
  );
}

const inp = 'border border-slate-300 rounded px-2 py-1 text-sm bg-white w-full text-right tabular-nums';

function EditorDia({ data, dia, onClose, onSave }: { data: string; dia?: DiaPrevisao; onClose: () => void; onSave: (d: DiaPrevisao) => void }) {
  const [casa, setCasa] = useState<Casa>('hbc');
  const [hbc, setHbc] = useState<CanaisDia>(() => JSON.parse(JSON.stringify(dia?.canais ?? {})));
  const [hmec, setHmec] = useState<CanaisDia>(() => JSON.parse(JSON.stringify(dia?.hmec ?? {})));
  const [obs, setObs] = useState(dia?.obs ?? '');
  const canais = casa === 'hbc' ? hbc : hmec;
  const setCanais = casa === 'hbc' ? setHbc : setHmec;
  const set = (id: string, campo: keyof QtdCanal, v: string) => setCanais(c => ({ ...c, [id]: { beach: 0, loungeQtd: 0, loungePessoas: 0, ...(c as any)[id], [campo]: Math.max(0, parseInt(v.replace(/\D/g, '') || '0', 10)) } }));
  const t = totaisDia({ canais, obs }, 'hbc');
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl w-full max-w-lg p-4 space-y-3 max-h-[90vh] overflow-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Previsão de {data.split('-').reverse().join('/')}</h3>
          <button onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {CASAS.map(c => {
            const oc = ocupacaoCasa({ canais: hbc, hmec, obs: '' }, c.id);
            return (
              <button key={c.id} type="button" onClick={() => setCasa(c.id)} className={`rounded-lg border px-3 py-2 text-left ${casa === c.id ? 'border-indigo-600 bg-indigo-50 ring-1 ring-indigo-600' : 'border-slate-300'}`}>
                <div className="font-semibold text-sm">{c.sigla}</div>
                <div className="text-[11px] text-slate-500 leading-tight">{c.nome}</div>
                <div className="text-[11px] text-slate-600 tabular-nums mt-0.5">{fmt(oc.total)}/{CAPACIDADE.total} · {oc.disponivel >= 0 ? `${fmt(oc.disponivel)} disp.` : `${fmt(-oc.disponivel)} acima`}</div>
              </button>
            );
          })}
        </div>
        <div className="space-y-2">
          {CANAIS_PREVISAO.map(c => {
            const q = (canais as any)[c.id] as QtdCanal | undefined;
            return (
              <div key={c.id} className="rounded-lg border border-slate-200 p-2">
                <div className="text-sm font-medium mb-1 flex justify-between">{c.nome}{c.id === 'paytour' && (() => { const n = (q?.beach || 0) + (q?.loungePessoas || 0); return <span className={`tabular-nums ${n > PAYTOUR_MAX ? 'text-red-600 font-semibold' : 'text-slate-500 font-normal'}`}>{n}/{PAYTOUR_MAX}{n > PAYTOUR_MAX ? ' · acima do limite' : ''}</span>; })()}</div>
                <div className="grid grid-cols-3 gap-2">
                  {([['beach', 'Beach (pess.)'], ['loungeQtd', 'Lounges (qtd)'], ['loungePessoas', 'Lounge (pess.)']] as const).map(([campo, rot]) => (
                    <label key={campo} className="block">
                      <span className="block text-[11px] text-slate-500 leading-tight mb-0.5">{rot}</span>
                      <input className={inp + ' !py-2 text-base'} inputMode="numeric" value={q?.[campo] ? q[campo] : ''} placeholder="0" onChange={e => set(c.id, campo, e.target.value)} />
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
          <div className="grid grid-cols-3 gap-2 text-sm font-semibold tabular-nums border-t pt-2">
            <span>Beach: {fmt(t.beach)}</span><span>Lounges: {t.loungeQtd}</span><span>Pess.: {fmt(t.loungePessoas)}</span>
          </div>
        </div>
        <input className="border border-slate-300 rounded px-2 py-1 text-sm bg-white w-full" value={obs} maxLength={200} placeholder="Observação (opcional)" onChange={e => setObs(e.target.value)} />
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded border border-slate-300">Cancelar</button>
          <button onClick={() => onSave({ canais: hbc, hmec, obs })} className="px-3 py-1.5 text-sm rounded bg-indigo-700 text-white">Salvar</button>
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
    const algum = CASAS.some(c => { const t = totaisDia(d, c.id); return t.beach || t.loungeQtd || t.loungePessoas; });
    if (algum || d.obs.trim()) dias[data] = d; else delete dias[data];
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
      <div className="rounded-xl border border-slate-200 p-2 flex flex-col md:min-h-[480px]">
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
    <div ref={raiz} className="fixed inset-0 overflow-y-auto bg-white p-3 md:p-4 flex flex-col">
      <div className="flex flex-col md:flex-row items-center justify-center gap-2 md:gap-3 mb-3 shrink-0">
        <img src="/logo.png" alt="Grupo Hibiscus" className="h-10 w-auto md:mr-2 object-contain" />
        <div className="flex items-center justify-center gap-2 w-full md:w-auto">
          <button onClick={() => setMes(mover(mes, -1))} aria-label="Mês anterior" className="p-2 rounded text-slate-500 hover:bg-slate-100 shrink-0"><ChevronLeft size={22} /></button>
          <h1 className="text-lg md:text-2xl font-semibold text-center leading-tight flex-1 md:flex-none min-w-0">Previsão de ocupação<br className="md:hidden" /><span className="hidden md:inline"> · </span>{nomeMes(mes)}</h1>
          <button onClick={() => setMes(mover(mes, 1))} aria-label="Próximo mês" className="p-2 rounded text-slate-500 hover:bg-slate-100 shrink-0"><ChevronRight size={22} /></button>
        </div>
      </div>
      <Calendario previsao={previsao} mes={mes} />
      <p className="text-center text-xs text-slate-400 mt-2 shrink-0">Ocupação = pessoas no Beach + pessoas nos lounges · capacidade de {CAPACIDADE.total} pessoas por casa (HBC e HMEC)</p>
    </div>
  );
}
