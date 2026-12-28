import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import { useQuadro, Quadro as QuadroT, CORES_NOTA, CorNota, NotaDia, casaDaTarifa, tarifaVigente, MERCADO_PADRAO } from '../hooks/useQuadro';
import { TARIFARIO_2026_2027 } from '../data/tarifario2027';
import { PrevisaoEditor } from './Previsao';
import { QuadroView, COR_NOTA_CLASSE, hojeBRT, useAutoScroll } from '../components/QuadroView';

const uid = () => Math.random().toString(36).slice(2, 10);
function useZoom() {
  const [z, set] = useState(() => { try { const v = Number(localStorage.getItem('hibiscus_quadro_zoom')); return v >= 0.6 && v <= 1.6 ? v : 1; } catch { return 1; } });
  return [z, (v: number) => { set(v); try { localStorage.setItem('hibiscus_quadro_zoom', String(v)); } catch { /* */ } }] as const;
}
function useEscuro() {
  const [escuro, set] = useState(() => { try { return localStorage.getItem('hibiscus_quadro_escuro') === '1'; } catch { return false; } });
  return [escuro, (v: boolean) => { set(v); try { localStorage.setItem('hibiscus_quadro_escuro', v ? '1' : '0'); } catch { /* */ } }] as const;
}
const mover = (mes: string, d: number) => {
  const [a, m] = mes.split('-').map(Number);
  const x = new Date(a, m - 1 + d, 1);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`;
};

// Página pública para a TV (sem login): só exibe, atualiza sozinha
export function QuadroTv() {
  const { quadro } = useQuadro(30_000);
  const [escuro, setEscuro] = useEscuro();
  const [zoom, setZoom] = useZoom();
  const [mes, setMes] = useState(hojeBRT().slice(0, 7));
  // Navegação entre meses: volta sozinha para o mês atual após 1 min sem mexer
  useEffect(() => {
    const atual = hojeBRT().slice(0, 7);
    if (mes === atual) return;
    const id = setTimeout(() => setMes(hojeBRT().slice(0, 7)), 60_000);
    return () => clearTimeout(id);
  }, [mes]);
  // Virada de mês: quem está vendo o mês atual passa para o novo
  const mesAtualRef = useRef(hojeBRT().slice(0, 7));
  useEffect(() => {
    const id = setInterval(() => {
      const novo = hojeBRT().slice(0, 7);
      if (novo !== mesAtualRef.current) { const velho = mesAtualRef.current; mesAtualRef.current = novo; setMes(m => (m === velho ? novo : m)); }
    }, 5 * 60_000);
    return () => clearInterval(id);
  }, []);
  const raiz = useRef<HTMLDivElement>(null);
  useAutoScroll(raiz, true); // com zoom a página cresce: rola sozinha para mostrar tudo
  return <div ref={raiz} className={`fixed inset-0 overflow-y-auto ${escuro ? 'bg-[#16181d]' : 'bg-white'}`}><QuadroView quadro={quadro} mes={mes} grande escuro={escuro} onEscuro={setEscuro} zoom={zoom} onZoom={setZoom} onMes={d => setMes(mover(mes, d))} onIrPara={setMes} /></div>;
}

const inp = 'border border-slate-300 rounded px-2 py-1 text-sm bg-white w-full';

function EditorDia({ data, notas, onClose, onSave }: { data: string; notas: NotaDia[]; onClose: () => void; onSave: (n: NotaDia[]) => void }) {
  const [lista, setLista] = useState<NotaDia[]>(notas);
  const [d, m, a] = [data.slice(8), data.slice(5, 7), data.slice(0, 4)];
  const set = (id: string, p: Partial<NotaDia>) => setLista(l => l.map(n => n.id === id ? { ...n, ...p } : n));
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl w-full max-w-md p-4 space-y-3 max-h-[90vh] overflow-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Anotações de {d}/{m}/{a}</h3>
          <button onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </div>
        {lista.map(n => (
          <div key={n.id} className="space-y-1">
            <div className="flex gap-2">
              <input className={inp} value={n.texto} maxLength={200} placeholder="Ex.: Folga Patty" onChange={e => set(n.id, { texto: e.target.value })} />
              <button onClick={() => setLista(l => l.filter(x => x.id !== n.id))} aria-label="Remover" className="text-rose-600"><Trash2 size={16} /></button>
            </div>
            <div className="flex gap-1 flex-wrap">
              {CORES_NOTA.map(c => (
                <button key={c.id} type="button" onClick={() => set(n.id, { cor: c.id as CorNota })}
                  className={`border rounded px-2 py-0.5 text-xs ${COR_NOTA_CLASSE[c.id]} ${n.cor === c.id ? 'ring-2 ring-indigo-500' : ''}`}>{c.label}</button>
              ))}
            </div>
          </div>
        ))}
        {lista.length < 8 && (
          <button onClick={() => setLista(l => [...l, { id: uid(), texto: '', cor: 'neutro' }])} className="flex items-center gap-1 text-sm text-indigo-700"><Plus size={14} /> Adicionar nota</button>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded border border-slate-300">Cancelar</button>
          <button onClick={() => onSave(lista.filter(n => n.texto.trim()))} className="px-3 py-1.5 text-sm rounded bg-indigo-700 text-white">Salvar</button>
        </div>
      </div>
    </div>
  );
}

// Abre uma página imprimível (ou "Salvar como PDF") com todas as tarifas de uma casa, em ordem de data
function imprimirTarifario(tarifas: QuadroT['tarifas'], casa: 'hbc' | 'hmec') {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const chave = (g: { de?: string }) => { const m = (g.de ?? '').match(/^(\d+)\/(\d+)(?:\/(\d+))?/); return m ? Number(m[3] ?? 2026) * 10000 + Number(m[2]) * 100 + Number(m[1]) : 0; };
  const grupos = tarifas.filter(g => casaDaTarifa(g) === casa).sort((a, b) => chave(a) - chave(b));
  const titulo = casa === 'hbc' ? 'Hibiscus Beach Club (HBC)' : 'Hibiscus Mar e Cia (HMEC)';
  const blocos = grupos.map(g => {
    const nome = g.nome.replace(/^Tarifa · (Hibiscus|Mar e Cia) · /, '').replace(/^Tarifa · /, '');
    const per = g.de || g.ate ? `${g.de ?? ''} a ${g.ate ?? ''}` : '';
    return `<div class=b><h3>${esc(nome)}</h3><p>${esc(per)}</p><table><tr><th></th><th>Cartão</th><th>Pix</th></tr>${g.itens.map(i => `<tr><td>${esc(i.nome)}</td><td>${esc(i.cartao || '–')}</td><td>${esc(i.pix || '–')}</td></tr>`).join('')}</table></div>`;
  }).join('');
  const w = window.open('', '_blank');
  if (!w) { window.alert('Permita pop-ups para imprimir.'); return; }
  const hoje = new Date().toLocaleDateString('pt-BR');
  w.document.write(`<!doctype html><meta charset=utf-8><title>Tarifário ${casa.toUpperCase()}</title><style>@page{margin:14mm}body{font:12px Arial;color:#222}h1{font-size:20px;margin:12px 0 2px;color:#0d9488}.s{color:#666;margin:0 0 14px}.g{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}.b{border:1px solid #ddd;border-radius:6px;padding:8px;break-inside:avoid}h3{margin:0;font-size:13px}p{margin:2px 0 6px;color:#666;font-size:11px}table{width:100%;border-collapse:collapse}td,th{padding:2px 4px;border-top:1px solid #eee;text-align:right}td:first-child,th:first-child{text-align:left}th{font-weight:normal;color:#888}</style><img src="${window.location.origin}/logo.png" style="height:56px"><h1>Tarifário · ${titulo}</h1><p class=s>Uso interno · valores em R$ · atualizado em ${hoje}</p><div class=g>${blocos || 'Nenhuma tarifa cadastrada.'}</div>`);
  w.document.close();
  const img = w.document.querySelector('img');
  const imprimir = () => { w.focus(); w.print(); };
  if (img && !img.complete) { img.onload = imprimir; img.onerror = imprimir; } else setTimeout(imprimir, 200);
}

function Quadro_() {
  const { quadro, saving, salvar } = useQuadro(0); // sem polling: evita sobrescrever a edição
  const [escuro, setEscuro] = useEscuro();
  const [mes, setMes] = useState(hojeBRT().slice(0, 7));
  const [dia, setDia] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState<QuadroT | null>(null);
  const [msg, setMsg] = useState('');
  const q = rascunho ?? quadro;

  const gravar = async (next: QuadroT) => {
    const ok = await salvar(next);
    setMsg(ok ? 'Salvo' : 'Erro ao salvar — tente de novo');
    setTimeout(() => setMsg(''), 2500);
    return ok;
  };

  const salvarDia = async (notas: NotaDia[]) => {
    const dias = { ...q.dias };
    if (notas.length) dias[dia!] = notas; else delete dias[dia!];
    setDia(null);
    if (await gravar({ ...q, dias })) setRascunho(null);
  };

  const edit = (f: (c: QuadroT) => QuadroT) => setRascunho(f(JSON.parse(JSON.stringify(q))));
  const salvarRascunho = async () => { if (rascunho && await gravar(rascunho)) setRascunho(null); };

  return (
    <div className="p-4 space-y-4 max-w-[1500px] mx-auto">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-xl font-semibold">Quadro de avisos</h1>
        <div className="flex items-center gap-1">
          <button onClick={() => setMes(mover(mes, -1))} className="p-1 rounded border border-slate-300" aria-label="Mês anterior"><ChevronLeft size={16} /></button>
          <button onClick={() => setMes(hojeBRT().slice(0, 7))} className="px-2 py-1 text-sm rounded border border-slate-300">Hoje</button>
          <button onClick={() => setMes(mover(mes, 1))} className="p-1 rounded border border-slate-300" aria-label="Próximo mês"><ChevronRight size={16} /></button>
        </div>
        <span className="text-sm text-slate-500">Clique num dia para anotar. {saving ? 'Salvando…' : msg}</span>
        <a href="/quadro-tv" target="_blank" rel="noreferrer" className="ml-auto text-sm text-indigo-700 underline">Abrir versão TV</a>
      </div>

      <div className="rounded-xl border border-slate-200 md:overflow-hidden md:h-[min(70vh,720px)] md:min-h-[480px]">
        <QuadroView quadro={quadro} mes={mes} onDiaClick={setDia} escuro={escuro} onEscuro={setEscuro} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 p-3 space-y-2">
          <h2 className="font-semibold">Importante</h2>
          {q.importante.map(i => (
            <div key={i.id} className="flex gap-2">
              <input className={inp} value={i.texto} maxLength={400} onChange={e => edit(c => ({ ...c, importante: c.importante.map(x => x.id === i.id ? { ...x, texto: e.target.value } : x) }))} />
              <button onClick={() => edit(c => ({ ...c, importante: c.importante.filter(x => x.id !== i.id) }))} aria-label="Remover" className="text-rose-600"><Trash2 size={16} /></button>
            </div>
          ))}
          <button onClick={() => edit(c => ({ ...c, importante: [...c.importante, { id: uid(), texto: '' }] }))} className="flex items-center gap-1 text-sm text-indigo-700"><Plus size={14} /> Adicionar aviso</button>
        </section>

        <section className="rounded-xl border border-slate-200 p-3 space-y-3">
          <h2 className="font-semibold">KPI Vendas</h2>
          {q.kpis.map((b, bi) => (
            <div key={b.nome}>
              <p className="text-sm text-slate-600 mb-1">{b.nome}</p>
              <div className="grid grid-cols-[1fr_repeat(2,minmax(0,6.5rem))] gap-1 text-xs text-slate-500">
                <span /><span>Mês</span><span>Meta</span>
                {b.linhas.map((l, li) => (
                  <div key={l.nome} className="contents">
                    <span className="self-center text-sm text-slate-800">{l.nome}</span>
                    {(['mes', 'meta'] as const).map(k => (
                      <input key={k} type="number" min={0} className={inp} value={l[k] || ''} placeholder="0"
                        onChange={e => edit(c => { c.kpis[bi].linhas[li][k] = Number(e.target.value) || 0; return c; })} />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>

        <section className="rounded-xl border border-slate-200 p-3 space-y-2 md:col-span-2">
          <h2 className="font-semibold">Feriados e datas especiais <span className="text-xs font-normal text-slate-500">(os nacionais já entram sozinhos)</span></h2>
          {(q.feriados ?? []).map(f => (
            <div key={f.id} className="flex gap-2 items-center flex-wrap">
              <input type="date" className={`${inp} !w-40`} value={f.data} onChange={e => edit(c => ({ ...c, feriados: c.feriados.map(x => x.id === f.id ? { ...x, data: e.target.value } : x) }))} />
              <input className={`${inp} !w-64`} value={f.nome} maxLength={40} placeholder="Ex.: Aniversário da cidade" onChange={e => edit(c => ({ ...c, feriados: c.feriados.map(x => x.id === f.id ? { ...x, nome: e.target.value } : x) }))} />
              <label className="flex items-center gap-1 text-sm text-slate-600"><input type="checkbox" checked={f.anual} onChange={e => edit(c => ({ ...c, feriados: c.feriados.map(x => x.id === f.id ? { ...x, anual: e.target.checked } : x) }))} /> Repete todo ano</label>
              <button onClick={() => edit(c => ({ ...c, feriados: c.feriados.filter(x => x.id !== f.id) }))} aria-label="Remover" className="text-rose-600"><Trash2 size={16} /></button>
            </div>
          ))}
          <button onClick={() => edit(c => ({ ...c, feriados: [...(c.feriados ?? []), { id: uid(), data: hojeBRT(), nome: '', anual: true }] }))} className="flex items-center gap-1 text-sm text-indigo-700"><Plus size={14} /> Adicionar feriado</button>
        </section>

        <section className="rounded-xl border border-slate-200 p-3 space-y-3 md:col-span-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-semibold">Tarifas por período</h2>
            <span className="text-xs text-slate-500">O quadro mostra sozinho a tarifa do período em vigor hoje, para cada casa (se houver mais de uma, vale o período mais curto).</span>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button onClick={() => edit(c => ({ ...c, tarifas: [...c.tarifas, { nome: 'Tarifa · Hibiscus · Novo período', casa: 'hbc', de: '', ate: '', itens: [{ nome: 'Day use', cartao: '', pix: '' }, { nome: 'Lounge', cartao: '', pix: '' }] }] }))} className="flex items-center gap-1 text-sm text-indigo-700"><Plus size={14} /> Adicionar período</button>
            <button onClick={() => {
              const ja = new Set(q.tarifas.map(g => g.nome));
              const novas = TARIFARIO_2026_2027.filter(g => !ja.has(g.nome));
              if (!novas.length) { window.alert('O tarifário 2026/2027 já está carregado.'); return; }
              if (window.confirm(`Adicionar ${novas.length} períodos do tarifário 2026/2027? As tarifas atuais continuam; depois clique em Salvar.`)) edit(c => ({ ...c, tarifas: [...c.tarifas, ...JSON.parse(JSON.stringify(novas))] }));
            }} className="text-sm text-indigo-700 underline">Carregar tarifário 2026/2027</button>
            <button onClick={() => imprimirTarifario(q.tarifas, 'hbc')} className="text-sm text-indigo-700 underline">Imprimir tarifário HBC</button>
            <button onClick={() => imprimirTarifario(q.tarifas, 'hmec')} className="text-sm text-indigo-700 underline">Imprimir tarifário HMEC</button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {q.tarifas.map((g, gi) => (
              <div key={gi} className="space-y-1 rounded-lg border border-slate-200 p-2">
                <div className="flex gap-1 items-center">
                  <input className={`${inp} font-medium`} value={g.nome} maxLength={50} onChange={e => edit(c => { c.tarifas[gi].nome = e.target.value; return c; })} />
                  <button onClick={() => { if (window.confirm(`Remover "${g.nome}"?`)) edit(c => { c.tarifas.splice(gi, 1); return c; }); }} aria-label="Remover período" className="text-rose-600 shrink-0"><Trash2 size={16} /></button>
                </div>
                <div className="flex gap-1 items-center">
                  <select className={inp} value={casaDaTarifa(g)} onChange={e => edit(c => { c.tarifas[gi].casa = e.target.value as 'hbc' | 'hmec'; return c; })}>
                    <option value="hbc">HBC · Hibiscus Beach Club</option>
                    <option value="hmec">HMEC · Mar e Cia</option>
                  </select>
                  {tarifaVigente(g, hojeBRT()) && <span className="text-xs rounded bg-emerald-100 text-emerald-800 px-2 py-1 whitespace-nowrap">Vigente hoje</span>}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <input className={inp} value={g.de} maxLength={10} placeholder="De (20/12/2026)" onChange={e => edit(c => { c.tarifas[gi].de = e.target.value; return c; })} />
                  <input className={inp} value={g.ate} maxLength={10} placeholder="Até (25/12/2026)" onChange={e => edit(c => { c.tarifas[gi].ate = e.target.value; return c; })} />
                </div>
                <div className="grid grid-cols-[1fr_minmax(0,6rem)_minmax(0,6rem)_1.5rem] gap-1 text-xs text-slate-500 items-center">
                  <span /><span>Cartão</span><span>Pix</span><span />
                  {g.itens.map((it, ii) => (
                    <div key={ii} className="contents">
                      <input className={inp} value={it.nome} maxLength={40} onChange={e => edit(c => { c.tarifas[gi].itens[ii].nome = e.target.value; return c; })} />
                      <input className={inp} value={it.cartao} maxLength={12} placeholder="0,00" onChange={e => edit(c => { c.tarifas[gi].itens[ii].cartao = e.target.value; return c; })} />
                      <input className={inp} value={it.pix} maxLength={12} placeholder="0,00" onChange={e => edit(c => { c.tarifas[gi].itens[ii].pix = e.target.value; return c; })} />
                      <button onClick={() => edit(c => { c.tarifas[gi].itens.splice(ii, 1); return c; })} aria-label="Remover" className="text-rose-600"><Trash2 size={14} /></button>
                    </div>
                  ))}
                </div>
                {g.itens.length < 24 && (
                  <button onClick={() => edit(c => { c.tarifas[gi].itens.push({ nome: '', cartao: '', pix: '' }); return c; })} className="flex items-center gap-1 text-sm text-indigo-700"><Plus size={14} /> Adicionar item</button>
                )}
              </div>
            ))}
          </div>
        </section>
        <section className="rounded-xl border border-slate-200 p-3 space-y-3 md:col-span-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-semibold">Day use dos concorrentes</h2>
            <span className="text-xs text-slate-500">Aparece na aba Players, comparado com a tarifa vigente do Hibiscus e do Mar e Cia.</span>
          </div>
          <label className="flex items-center gap-2 text-sm">Atualizado em
            <input className={`${inp} max-w-[8rem]`} value={(q.mercado ?? MERCADO_PADRAO).atualizadoEm} maxLength={20} placeholder="jan/2027"
              onChange={e => edit(c => { c.mercado = { ...(c.mercado ?? MERCADO_PADRAO), atualizadoEm: e.target.value }; return c; })} />
          </label>
          <div className="space-y-1.5">
            {(q.mercado ?? MERCADO_PADRAO).concorrentes.map((it, i) => (
              <div key={i} className="grid grid-cols-[1fr_6rem_auto] gap-2 items-center">
                <input className={inp} value={it.nome} maxLength={40} placeholder="Nome da praia" onChange={e => edit(c => { const m = c.mercado ?? JSON.parse(JSON.stringify(MERCADO_PADRAO)); m.concorrentes[i].nome = e.target.value; c.mercado = m; return c; })} />
                <input className={inp} inputMode="numeric" value={it.valor} maxLength={8} placeholder="R$" onChange={e => edit(c => { const m = c.mercado ?? JSON.parse(JSON.stringify(MERCADO_PADRAO)); m.concorrentes[i].valor = e.target.value; c.mercado = m; return c; })} />
                <button onClick={() => edit(c => { const m = c.mercado ?? JSON.parse(JSON.stringify(MERCADO_PADRAO)); m.concorrentes.splice(i, 1); c.mercado = m; return c; })} aria-label="Remover" className="text-rose-600"><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
          <button onClick={() => edit(c => { const m = c.mercado ?? JSON.parse(JSON.stringify(MERCADO_PADRAO)); m.concorrentes.push({ nome: '', valor: '' }); c.mercado = m; return c; })} className="flex items-center gap-1 text-sm text-indigo-700"><Plus size={14} /> Adicionar concorrente</button>
        </section>
      </div>

      {rascunho && (
        <div className="sticky bottom-12 z-50 flex items-center justify-end gap-2">
          {(saving || msg) && <span className="text-sm text-slate-600 bg-white/90 rounded px-2 py-1">{saving ? 'Salvando…' : msg}</span>}
          <button onClick={() => setRascunho(null)} className="px-3 py-2 text-sm rounded border border-slate-300 bg-white">Descartar</button>
          <button onClick={salvarRascunho} className="px-4 py-2 text-sm rounded bg-indigo-700 text-white shadow">Salvar alterações</button>
        </div>
      )}

      {dia && <EditorDia data={dia} notas={quadro.dias[dia] ?? []} onClose={() => setDia(null)} onSave={salvarDia} />}
    </div>
  );
}

const LS_SENHA = 'hibiscus_quadro_senha';
async function postQuadro(corpo: Record<string, unknown>) {
  const r = await fetch('/api/goals?type=quadro', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
  return r;
}

// Tela de edição do Quadro protegida por senha (a TV pública /quadro-tv continua aberta)
export function Quadro() {
  const [liberado, setLiberado] = useState(false);
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [trocando, setTrocando] = useState(false);
  const [nova, setNova] = useState('');
  const [msgTroca, setMsgTroca] = useState('');
  const [aba, setAba] = useState<'quadro' | 'previsao'>('quadro');

  // Reabre sem pedir senha de novo enquanto a aba estiver aberta
  useEffect(() => {
    let salva = ''; try { salva = sessionStorage.getItem(LS_SENHA) ?? ''; } catch { /* */ }
    if (!salva) return;
    postQuadro({ acao: 'login', senha: salva }).then(r => { if (r.ok) setLiberado(true); else try { sessionStorage.removeItem(LS_SENHA); } catch { /* */ } }).catch(() => {});
  }, []);

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault(); setCarregando(true); setErro('');
    try {
      const r = await postQuadro({ acao: 'login', senha });
      if (r.ok) { try { sessionStorage.setItem(LS_SENHA, senha); } catch { /* */ } setLiberado(true); }
      else setErro('Senha incorreta.');
    } catch { setErro('Erro de conexão. Tente de novo.'); }
    setCarregando(false);
  };

  const trocar = async (e: React.FormEvent) => {
    e.preventDefault();
    let atual = ''; try { atual = sessionStorage.getItem(LS_SENHA) ?? ''; } catch { /* */ }
    const r = await postQuadro({ acao: 'definirSenha', senha: atual, nova }).catch(() => null);
    if (r?.ok) { try { sessionStorage.setItem(LS_SENHA, nova); } catch { /* */ } setMsgTroca('Senha alterada'); setNova(''); setTimeout(() => { setTrocando(false); setMsgTroca(''); }, 1500); }
    else setMsgTroca('Não foi possível alterar (mínimo 4 caracteres)');
  };

  if (!liberado) {
    return (
      <div className="p-4 flex justify-center">
        <form onSubmit={entrar} className="w-full max-w-sm rounded-xl border border-slate-200 bg-white dark:bg-gray-800 p-5 space-y-3 mt-10">
          <h1 className="text-lg font-semibold">Quadro de avisos</h1>
          <p className="text-sm text-slate-500">Digite a senha para editar o quadro e as tarifas.</p>
          <input type="password" autoFocus value={senha} onChange={e => setSenha(e.target.value)} placeholder="Senha" className={inp} />
          {erro && <p className="text-sm text-rose-600">{erro}</p>}
          <button disabled={carregando || !senha} className="w-full px-3 py-2 text-sm rounded bg-indigo-700 text-white disabled:opacity-40">{carregando ? 'Verificando…' : 'Entrar'}</button>
        </form>
      </div>
    );
  }
  return (
    <>
      <div className="px-4 pt-3 max-w-[1500px] mx-auto flex items-center justify-between gap-2">
        <div className="flex gap-1 text-sm">
          {([['quadro', 'Quadro de avisos'], ['previsao', 'Previsão de ocupação']] as const).map(([id, nome]) => (
            <button key={id} onClick={() => setAba(id)} className={`px-3 py-1 rounded-full border ${aba === id ? 'bg-indigo-700 text-white border-indigo-700' : 'border-slate-300 text-slate-600'}`}>{nome}</button>
          ))}
        </div>
        {trocando ? (
          <form onSubmit={trocar} className="flex items-center gap-2 text-sm">
            <input type="password" value={nova} onChange={e => setNova(e.target.value)} placeholder="Nova senha do Quadro" className="border border-slate-300 rounded px-2 py-1 bg-white" />
            <button className="px-2 py-1 rounded bg-indigo-700 text-white">Salvar</button>
            <button type="button" onClick={() => { setTrocando(false); setMsgTroca(''); }} className="text-slate-500">Cancelar</button>
            {msgTroca && <span className="text-slate-500">{msgTroca}</span>}
          </form>
        ) : <button onClick={() => setTrocando(true)} className="text-xs text-slate-500 underline">Trocar senha do Quadro</button>}
      </div>
      {aba === 'quadro' ? <Quadro_ /> : <PrevisaoEditor />}
    </>
  );
}
