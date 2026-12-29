import { useState, useEffect, useRef } from 'react';
import { Key, Link2, LogOut, Check, X, Copy, ExternalLink, QrCode, Tags, Plus, RotateCcw, LifeBuoy, Trash2 } from 'lucide-react';
import QRCode from 'qrcode';
import { useSectors } from '../hooks/useSectors';
import { telaDoItem, parceirosDe, larguras, ehExterna, useGradeTv, saveGradeTv, atualizarTvs, ItemGrade } from '../hooks/useTvGrade';

const DEFAULT_LIDER_PASSWORD = '@Hibiscus';

const LINKS_OPERACIONAIS = [
  { label: 'App / Entrada',    path: '/entrada',   desc: 'Controle de ocupação dos lounges' },
  { label: 'App / Portaria',   path: '/portaria',  desc: 'Registro de entrada de pessoas' },
  { label: 'App / RH',         path: '/rh',        desc: 'Contador de colaboradores' },
  { label: 'App / Cozinha',    path: '/cozinha',   desc: 'Painel da cozinha' },
  { label: 'Leitor QR / Refeitório', path: '/refeicao',  desc: 'Scanner de QR code e código de barras (câmera ou leitor físico)' },
  { label: 'App / Líder',      path: '/lider',     desc: 'Escala e validação — líder de atendimento' },
  { label: 'App / Garçom',     path: '/garcom',    desc: 'Mapa de mesas Beach — ocupar e liberar' },
  { label: 'Mapa Beach · KDS', path: '/mapa-kds',  desc: 'Mapa de mesas em tela cheia para TV/KDS' },
  { label: 'Quiosque TV',      path: '/?kiosk',    desc: 'Visão geral em modo tela cheia' },
  { label: 'Modo TV · Grade',  path: '/tv',        desc: 'Alterna as telas escolhidas em Configurações → Modo TV' },
  { label: 'Mapa Beach · Líder', path: '/mapa-ocupacao?t=@Hibiscus', desc: 'Mapa de mesas — acesso externo (somente leitura, PIN: @Hibiscus)' },
];

function SectionCard({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-700 flex items-center gap-2.5">
        <span className="text-brand-600 dark:text-brand-400">{icon}</span>
        <h2 className="font-bold text-gray-900 dark:text-white text-sm">{title}</h2>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function TrocaSenha() {
  const [atual,    setAtual]    = useState('');
  const [nova,     setNova]     = useState('');
  const [confirma, setConfirma] = useState('');
  const [msg,      setMsg]      = useState<{ ok: boolean; text: string } | null>(null);
  const [loading,  setLoading]  = useState(false);

  const input = 'w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500';

  const handleSalvar = async () => {
    if (!atual || !nova || !confirma) return;
    if (nova !== confirma) { setMsg({ ok: false, text: 'Nova senha e confirmação não conferem.' }); return; }
    if (nova.length < 6)   { setMsg({ ok: false, text: 'A nova senha deve ter ao menos 6 caracteres.' }); return; }
    setLoading(true); setMsg(null);
    try {
      const r = await fetch('/api/goals?type=config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ adminPassword: nova, senhaAtual: atual }) });
      if (r.status === 401) { setMsg({ ok: false, text: 'Senha atual incorreta.' }); return; }
      if (!r.ok) throw new Error('falha');
      setMsg({ ok: true, text: 'Senha alterada com sucesso!' });
      setAtual(''); setNova(''); setConfirma('');
    } catch { setMsg({ ok: false, text: 'Erro ao salvar. Tente novamente.' }); }
    finally  { setLoading(false); }
  };

  return (
    <div className="flex flex-col gap-3 max-w-sm">
      {[
        { label: 'Senha atual',          val: atual,    set: setAtual },
        { label: 'Nova senha',           val: nova,     set: setNova },
        { label: 'Confirmar nova senha', val: confirma, set: setConfirma },
      ].map(({ label, val, set }) => (
        <div key={label}>
          <label className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 block">{label}</label>
          <input type="password" value={val} onChange={e => set(e.target.value)}
            placeholder="••••••••" className={input} />
        </div>
      ))}

      {msg && (
        <div className={`flex items-center gap-2 text-sm px-3 py-2 rounded-lg ${msg.ok ? 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400' : 'bg-red-50 text-red-600 dark:bg-red-900/20 dark:text-red-400'}`}>
          {msg.ok ? <Check size={14} /> : <X size={14} />} {msg.text}
        </div>
      )}

      <button onClick={handleSalvar} disabled={loading || !atual || !nova || !confirma}
        className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors disabled:opacity-40">
        {loading ? 'Salvando…' : 'Alterar senha'}
      </button>
    </div>
  );
}

const inputCls = 'w-full border border-gray-200 dark:border-gray-600 rounded-xl px-3 py-2 text-sm bg-white dark:bg-gray-700 text-gray-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-300 dark:focus:ring-brand-700';

function QrInline({ path, label }: { path: string; label: string }) {
  const [dataUrl, setDataUrl] = useState('');
  const url = window.location.origin + path;
  useEffect(() => {
    QRCode.toDataURL(url, { width: 200, margin: 2 }).then(setDataUrl).catch(() => {});
  }, [url]);
  return (
    <div className="flex flex-col items-start gap-2">
      {dataUrl
        ? <img src={dataUrl} alt={`QR ${label}`} className="rounded-lg w-[160px] h-[160px] border border-gray-200 dark:border-gray-600" />
        : <div className="w-[160px] h-[160px] bg-gray-100 dark:bg-gray-700 rounded-lg animate-pulse" />
      }
      <div className="flex items-center gap-2">
        <p className="text-[10px] text-gray-400 break-all">{url}</p>
        <button onClick={() => { navigator.clipboard.writeText(url); }}
          className="p-1 rounded text-gray-400 hover:text-brand-600 transition-colors shrink-0" title="Copiar link">
          <Copy size={12} />
        </button>
      </div>
    </div>
  );
}

function SenhaLider() {
  const [nova,     setNova]     = useState('');
  const [confirma, setConfirma] = useState('');
  const [loading,  setLoading]  = useState(false);
  const [msg,      setMsg]      = useState<{ ok: boolean; text: string } | null>(null);

  async function handleSalvar() {
    if (nova !== confirma) { setMsg({ ok: false, text: 'Senhas não coincidem.' }); return; }
    if (nova.length < 4)   { setMsg({ ok: false, text: 'Mínimo de 4 caracteres.' }); return; }
    setLoading(true);
    try {
      await fetch('/api/goals?type=config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ liderPassword: nova }),
      });
      setMsg({ ok: true, text: 'Senha do líder alterada!' });
      setNova(''); setConfirma('');
    } catch { setMsg({ ok: false, text: 'Erro ao salvar.' }); }
    finally  { setLoading(false); }
  }

  return (
    <div className="flex flex-col gap-3 max-w-sm">
      <p className="text-xs text-gray-400">Senha atual: <span className="font-mono font-semibold text-gray-600 dark:text-gray-300">{DEFAULT_LIDER_PASSWORD}</span> (padrão)</p>
      {[
        { label: 'Nova senha',           val: nova,     set: setNova },
        { label: 'Confirmar nova senha', val: confirma, set: setConfirma },
      ].map(({ label, val, set }) => (
        <div key={label}>
          <label className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 block">{label}</label>
          <input type="password" value={val} onChange={e => set(e.target.value)}
            placeholder="••••••••" className={inputCls} />
        </div>
      ))}
      {msg && (
        <div className={`flex items-center gap-2 text-sm px-3 py-2 rounded-lg ${msg.ok ? 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400' : 'bg-red-50 text-red-600 dark:bg-red-900/20 dark:text-red-400'}`}>
          {msg.ok ? <Check size={14} /> : <X size={14} />} {msg.text}
        </div>
      )}
      <button onClick={handleSalvar} disabled={loading || !nova || !confirma}
        className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors disabled:opacity-40">
        {loading ? 'Salvando…' : 'Alterar senha do líder'}
      </button>
    </div>
  );
}

function QrModal({ path, label, onClose }: { path: string; label: string; onClose: () => void }) {
  const [dataUrl, setDataUrl] = useState('');
  const url = window.location.origin + path;

  useEffect(() => {
    QRCode.toDataURL(url, { width: 240, margin: 2 }).then(setDataUrl).catch(() => {});
  }, [url]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-xl flex flex-col items-center gap-4 max-w-xs w-full mx-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between w-full">
          <h3 className="text-sm font-bold text-gray-800 dark:text-white">{label}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"><X size={16} /></button>
        </div>
        {dataUrl
          ? <img src={dataUrl} alt="QR Code" className="rounded-lg w-[240px] h-[240px]" />
          : <div className="w-[240px] h-[240px] bg-gray-100 dark:bg-gray-700 rounded-lg animate-pulse" />
        }
        <p className="text-xs text-gray-400 text-center break-all">{url}</p>
      </div>
    </div>
  );
}

function LinksAcesso() {
  const [copiado, setCopiado] = useState('');
  const [qrPath,  setQrPath]  = useState<string | null>(null);
  const base = window.location.origin;

  const copiar = (path: string) => {
    navigator.clipboard.writeText(base + path);
    setCopiado(path);
    setTimeout(() => setCopiado(''), 2000);
  };

  return (
    <>
      {qrPath && (
        <QrModal
          path={qrPath}
          label={LINKS_OPERACIONAIS.find(l => l.path === qrPath)?.label ?? ''}
          onClose={() => setQrPath(null)}
        />
      )}
      <div className="flex flex-col gap-2">
        {LINKS_OPERACIONAIS.map(({ label, path, desc }) => (
          <div key={path} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-700">
            <div>
              <p className="text-sm font-semibold text-gray-900 dark:text-white">{label}</p>
              <p className="text-xs text-gray-400">{desc}</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button onClick={() => setQrPath(path)} title="Ver QR Code"
                className="p-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-400 hover:text-brand-600 transition-colors">
                <QrCode size={14} />
              </button>
              <button onClick={() => copiar(path)} title="Copiar link"
                className="p-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-400 hover:text-brand-600 transition-colors">
                {copiado === path ? <Check size={14} className="text-green-500" /> : <Copy size={14} />}
              </button>
              <a href={path} target="_blank" rel="noreferrer" title="Abrir em nova aba"
                className="p-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-400 hover:text-brand-600 transition-colors">
                <ExternalLink size={14} />
              </a>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

const DEFAULT_SECTORS = [
  'ESTRUTURA', 'ACESSIBILIDADE', 'MANUTENÇÃO', 'A&B', 'ATENDIMENTO',
  'PREÇO', 'RECEPÇÃO', 'RECREAÇÃO', 'BRINDES', 'SERVIÇOS GERAIS',
  'ATRAÇÕES', 'SOM', 'PISCINA', 'SINALIZAÇÃO', 'PRAIA', 'PASSEIO',
  'FILA', 'ANIMAIS',
];

function SetoresEditor() {
  const [sectors, setSectors] = useSectors();
  const [input, setInput]     = useState('');
  const inputRef              = useRef<HTMLInputElement>(null);

  const add = () => {
    const val = input.trim().toUpperCase();
    if (!val || sectors.includes(val)) { setInput(''); return; }
    setSectors([...sectors, val]);
    setInput('');
    inputRef.current?.focus();
  };

  const remove = (s: string) => setSectors(sectors.filter(x => x !== s));

  const reset = () => {
    if (window.confirm('Restaurar a lista padrão de setores? Os setores personalizados serão removidos.'))
      setSectors(DEFAULT_SECTORS);
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Setores usados para classificar avaliações do Survey. Clique no <span className="font-semibold">×</span> para remover.
      </p>

      <div className="flex flex-wrap gap-1.5">
        {sectors.map(s => (
          <span key={s} className="flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold bg-brand-50 dark:bg-brand-900/20 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-700">
            {s}
            <button onClick={() => remove(s)} className="ml-0.5 text-brand-400 hover:text-red-500 transition-colors leading-none">
              <X size={10} />
            </button>
          </span>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          ref={inputRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && add()}
          placeholder="Novo setor (ex: ESTACIONAMENTO)"
          className="flex-1 px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg text-sm bg-white dark:bg-gray-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <button onClick={add} disabled={!input.trim()}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors disabled:opacity-40">
          <Plus size={14} /> Adicionar
        </button>
      </div>

      <button onClick={reset} className="flex items-center gap-1.5 w-fit text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
        <RotateCcw size={11} /> Restaurar padrão
      </button>
    </div>
  );
}

function PedidosAjuda() {
  const [lista, setLista] = useState<any[] | null>(null);
  const carregar = () => fetch('/api/goals?type=ajuda').then(r => r.json()).then(j => setLista(j.pedidos ?? [])).catch(() => setLista([]));
  useEffect(() => { carregar(); }, []);
  const agir = async (corpo: object) => {
    await fetch('/api/goals', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'ajuda', ...corpo }) });
    carregar();
  };
  if (lista === null) return <p className="text-sm text-gray-400">Carregando…</p>;
  if (!lista.length) return <p className="text-sm text-gray-500 dark:text-gray-400">Nenhum pedido de ajuda por enquanto.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {lista.map(p => (
        <li key={p.id} className={`rounded-xl border border-gray-100 dark:border-gray-700 p-3 text-sm ${p.resolvido ? 'opacity-50' : ''}`}>
          <p className="text-gray-800 dark:text-gray-100 whitespace-pre-wrap">{p.texto}</p>
          <p className="text-xs text-gray-400 mt-1">
            {new Date(p.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
            {p.contato ? ` · ${p.contato}` : ''}{p.pagina ? ` · ${p.pagina}` : ''}
          </p>
          <div className="flex gap-3 mt-2">
            <button onClick={() => agir({ acao: 'resolver', id: p.id, resolvido: !p.resolvido })} className="text-xs font-semibold text-brand-600 hover:underline">
              {p.resolvido ? 'Reabrir' : 'Marcar como resolvido'}
            </button>
            <button onClick={() => agir({ acao: 'apagar', id: p.id })} className="text-xs text-red-500 hover:underline flex items-center gap-1"><Trash2 size={12} /> Apagar</button>
          </div>
        </li>
      ))}
    </ul>
  );
}

// Miniatura da TV para um grupo de telas: arraste as alças para mudar as larguras; o controle ajusta o zoom
function PreviaDivisao({ nomes, pcts, zoom, onPcts, onZoom }: { nomes: string[]; pcts: number[]; zoom?: number; onPcts: (p: number[]) => void; onZoom: (z: number | undefined) => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const arrastar = (alca: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    const el = caixa.current; if (!el) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const mover = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = Math.round(((ev.clientX - r.left) / r.width) * 100 / 5) * 5;
      const acum = pcts.reduce<number[]>((a, v) => [...a, (a[a.length - 1] ?? 0) + v], []); // bordas acumuladas
      const lim = [...acum];
      lim[alca] = Math.max((alca > 0 ? lim[alca - 1] : 0) + 10, Math.min(x, (alca < pcts.length - 2 ? lim[alca + 1] : 100) - 10));
      const novo = lim.slice(0, pcts.length - 1).concat(100).map((v, k, arr) => v - (k > 0 ? arr[k - 1] : 0));
      if (novo.join() !== pcts.join()) onPcts(novo);
    };
    const fim = () => { window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', fim); };
    window.addEventListener('pointermove', mover); window.addEventListener('pointerup', fim);
  };
  const PRESETS = pcts.length === 3 ? [[34, 33, 33], [50, 25, 25], [25, 50, 25], [25, 25, 50]] : [[70, 30], [60, 40], [50, 50], [40, 60], [30, 70]];
  return (
    <div className="basis-full w-full flex flex-col gap-2 pt-1">
      <div ref={caixa} className="relative w-full max-w-[520px] aspect-video rounded-lg border-2 border-gray-700 bg-gray-800 overflow-hidden flex select-none">
        {nomes.map((nome, k) => {
          const esc = zoom ? zoom / 100 : Math.min(1, (pcts[k] / 100 * 1920) / 1600);
          return (
            <div key={k} style={{ width: `${pcts[k]}%` }} className={`relative h-full overflow-hidden bg-gray-100 dark:bg-gray-200 ${k > 0 ? 'border-l-2 border-gray-800' : ''}`}>
              <div style={{ width: `${100 / esc}%`, height: `${100 / esc}%`, transform: `scale(${esc})`, transformOrigin: '0 0' }} className="p-[3%] grid grid-cols-3 gap-[2%] content-start opacity-60">
                {Array.from({ length: 9 }, (_, n) => <div key={n} className={`rounded bg-gray-400 ${n % 4 === 0 ? 'col-span-2 h-[9%] min-h-[24px]' : 'min-h-[24px]'}`} />)}
              </div>
              <span className="absolute left-1 bottom-1 right-1 text-[10px] font-semibold text-gray-800 bg-white/80 rounded px-1 truncate">{nome} · {pcts[k]}%</span>
            </div>
          );
        })}
        {pcts.slice(0, -1).map((_, a) => (
          <div key={a} onPointerDown={arrastar(a)} title="Arraste para mudar a largura"
            style={{ left: `calc(${pcts.slice(0, a + 1).reduce((x, y) => x + y, 0)}% - 7px)`, touchAction: 'none' }}
            className="absolute top-0 bottom-0 w-[14px] cursor-col-resize flex items-center justify-center z-10">
            <span className="h-10 w-1.5 rounded-full bg-emerald-500 shadow" />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600 dark:text-gray-300">
        <span className="flex items-center gap-1.5">
          Zoom
          <input type="range" min={30} max={100} step={5} value={zoom ?? 60} disabled={!zoom} onChange={e => onZoom(Number(e.target.value))} className="w-32 accent-emerald-600 disabled:opacity-40" />
          <span className="w-9 tabular-nums">{zoom ? `${zoom}%` : 'auto'}</span>
          <button onClick={() => onZoom(zoom ? undefined : 60)} className="px-2 py-0.5 rounded border border-gray-300 dark:border-gray-600 text-[11px] font-semibold">{zoom ? 'Automático' : 'Ajustar'}</button>
        </span>
        <span className="flex items-center gap-1">
          {PRESETS.map(p => <button key={p.join('/')} onClick={() => onPcts(p)} className={`px-1.5 py-0.5 rounded border text-[11px] ${p.join() === pcts.join() ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-300 dark:border-gray-600'}`}>{p.join('/')}</button>)}
        </span>
      </div>
    </div>
  );
}

function TvGradeEditor() {
  const [grade, setGrade] = useGradeTv();
  const [msg, setMsg] = useState('');
  const [copiado, setCopiado] = useState(false);
  const [novoNome, setNovoNome] = useState('');
  const [novoUrl, setNovoUrl] = useState('');
  if (!grade) return <p className="text-xs text-gray-400">Carregando…</p>;
  const adicionar = () => {
    const url = novoUrl.trim();
    if (!/^https:\/\/\S+$/i.test(url)) { setMsg('O link precisa começar com https://'); return; }
    setGrade([...grade, { id: `ext-${Date.now().toString(36)}`, ativo: true, segundos: 30, nome: novoNome.trim() || 'Link externo', url }]);
    setNovoNome(''); setNovoUrl(''); setMsg('Link adicionado. Clique em Salvar grade.');
  };
  const link = `${window.location.origin}/tv`;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(link); setCopiado(true); setTimeout(() => setCopiado(false), 2000); }
    catch { window.prompt('Copie o link:', link); }
  };

  const mudar = (i: number, p: Partial<ItemGrade>) => { setMsg(''); setGrade(grade.map((g, k) => k === i ? { ...g, ...p } : g)); };
  const mover = (i: number, d: -1 | 1) => {
    const j = i + d; if (j < 0 || j >= grade.length) return;
    const c = [...grade]; [c[i], c[j]] = [c[j], c[i]]; setMsg(''); setGrade(c);
  };
  const salvar = async () => {
    if (!grade.some(g => g.ativo)) { setMsg('Ative ao menos uma tela'); return; }
    setMsg((await saveGradeTv(grade)) ? 'Salvo. As TVs recarregam em até 30 s.' : 'Erro ao salvar');
  };

  const forcar = async () => setMsg((await atualizarTvs()) ? 'Pronto. As TVs recarregam em até 30 s.' : 'Erro ao atualizar');

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-gray-400">Escolha as telas, a ordem e quantos segundos cada uma fica visível. "Dividir com" mostra duas telas lado a lado (até 3 telas; as larguras seguem a ordem: esta tela, depois as escolhidas); as telas escolhidas só aparecem dentro da divisão. Abra a grade na TV pelo link abaixo.</p>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 dark:border-gray-700 px-3 py-2">
        <code className="font-mono text-xs text-gray-700 dark:text-gray-200 flex-1 min-w-0 truncate">{link}</code>
        <button onClick={copiar} className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200">{copiado ? 'Copiado' : 'Copiar'}</button>
        <a href="/tv" target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs font-semibold">Abrir</a>
      </div>
      <div className="flex flex-col gap-2">
        {grade.map((g, i) => {
          const t = telaDoItem(g); if (!t) return null;
          return (
            <div key={g.id} className={`flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2 ${g.ativo ? 'border-brand-300 bg-brand-50/40 dark:bg-gray-700/40' : 'border-gray-200 dark:border-gray-700'}`}>
              <input type="checkbox" checked={g.ativo} onChange={e => mudar(i, { ativo: e.target.checked })} className="w-4 h-4 accent-emerald-600" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-800 dark:text-white leading-tight">{t.nome}</p>
                <p className="text-[11px] text-gray-400 truncate">{t.desc}</p>
              </div>
              <label className="flex items-center gap-1 text-xs text-gray-500">
                <input type="number" min={5} max={600} value={g.segundos} disabled={!g.ativo}
                  onChange={e => mudar(i, { segundos: Math.min(600, Math.max(5, Number(e.target.value) || 5)) })}
                  className="w-16 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-sm text-right disabled:opacity-40" />
                s
              </label>
              {g.ativo && g.id !== 'cameras' && (() => {
                const parc = parceirosDe(g);
                const outras = grade.filter(o => o.id !== g.id && o.ativo && o.id !== 'cameras' && telaDoItem(o));
                const legado = !parc.length && !!g.junto;
                const n = legado ? 2 : parc.length + 1;
                const sel = 'rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-1.5 py-1 text-xs text-gray-600 dark:text-gray-300 max-w-[160px]';
                const setParc = (lista: string[]) => mudar(i, lista.length ? (lista.length === parc.length ? { com: lista } : { com: lista, junto: 50, prop: undefined }) : { com: undefined, junto: undefined, prop: undefined });
                return (
                  <div className="flex flex-col gap-1">
                    <select value={legado ? '' : (parc[0] ?? '-')} title="Mostra esta tela junto com outra, lado a lado" className={sel}
                      onChange={e => { const v = e.target.value; setParc(v === '-' ? [] : v ? [v, ...parc.slice(1)] : []); }}>
                      <option value="-">Sozinha</option>
                      {legado && <option value="">Com a próxima ativa</option>}
                      {outras.map(o => <option key={o.id} value={o.id}>Dividir com {telaDoItem(o)!.nome}</option>)}
                    </select>
                    {parc.length > 0 && (
                      <select value={parc[1] ?? '-'} className={sel} title="Terceira tela (opcional)"
                        onChange={e => setParc(e.target.value === '-' ? [parc[0]] : [parc[0], e.target.value])}>
                        <option value="-">Sem terceira tela</option>
                        {outras.filter(o => o.id !== parc[0]).map(o => <option key={o.id} value={o.id}>E também {telaDoItem(o)!.nome}</option>)}
                      </select>
                    )}
                  </div>
                );
              })()}
              {ehExterna(g) && (
                <button onClick={() => { setMsg(''); setGrade(grade.filter((_, k) => k !== i)); }} title="Remover link" className="text-xs text-red-500 hover:text-red-700">Remover</button>
              )}
              <div className="flex flex-col">
                <button onClick={() => mover(i, -1)} disabled={i === 0} className="text-gray-400 hover:text-gray-700 disabled:opacity-20 text-xs leading-none">▲</button>
                <button onClick={() => mover(i, 1)} disabled={i === grade.length - 1} className="text-gray-400 hover:text-gray-700 disabled:opacity-20 text-xs leading-none">▼</button>
              </div>
              {g.ativo && g.id !== 'cameras' && (() => {
                const parc = parceirosDe(g);
                const legado = !parc.length && !!g.junto;
                if (!parc.length && !legado) return null;
                const nomes = [t.nome, ...(legado ? [(() => { const k = grade.findIndex((x, ix) => ix > i && x.ativo && x.id !== 'cameras' && telaDoItem(x)); return k >= 0 ? telaDoItem(grade[k])!.nome : 'Próxima tela'; })()] : parc.map(id => { const o = grade.find(x => x.id === id); return o ? telaDoItem(o)?.nome ?? id : id; }))];
                return <PreviaDivisao nomes={nomes} pcts={larguras(g, nomes.length)} zoom={g.zoom}
                  onPcts={p => mudar(i, { prop: p, junto: p[0] })} onZoom={z => mudar(i, { zoom: z })} />;
              })()}
            </div>
          );
        })}
      </div>
      <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-600 px-3 py-2 flex flex-col gap-2">
        <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">Adicionar link externo</p>
        <div className="flex flex-wrap gap-2">
          <input value={novoNome} onChange={e => setNovoNome(e.target.value)} placeholder="Nome (ex.: Painel de vendas)" className="flex-1 min-w-[140px] rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-sm" />
          <input value={novoUrl} onChange={e => setNovoUrl(e.target.value)} placeholder="https://..." className="flex-[2] min-w-[180px] rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-sm font-mono" />
          <button onClick={adicionar} className="px-3 py-1 rounded-lg border border-gray-300 dark:border-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200">Adicionar</button>
        </div>
        <p className="text-[11px] text-gray-400">Só https. Alguns sites bloqueiam exibição dentro de outra página e aparecem em branco.</p>
      </div>
      <div className="flex items-center gap-3">
        <button onClick={salvar} className="px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-semibold">Salvar grade</button>
        <button onClick={forcar} className="px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-600 text-sm font-semibold text-gray-700 dark:text-gray-200">Atualizar TVs agora</button>
        {msg && <span className="text-xs text-gray-500">{msg}</span>}
      </div>
    </div>
  );
}

export function Configuracoes() {
  const handleLogout = () => {
    localStorage.removeItem('hibiscus-admin-auth-v2');
    window.location.href = '/';
  };

  return (
    <div className="p-4 max-w-2xl mx-auto flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-black text-gray-900 dark:text-white">Configurações</h1>
        <p className="text-xs text-gray-400 mt-0.5">Gerencie senha e acessos do Dashboard</p>
      </div>

      <SectionCard title="Alterar Senha" icon={<Key size={16} />}>
        <TrocaSenha />
      </SectionCard>

      <SectionCard title="Setores de Avaliação" icon={<Tags size={16} />}>
        <SetoresEditor />
      </SectionCard>

      <SectionCard title="App do Líder — Acesso" icon={<Key size={16} />}>
        <div className="flex flex-col gap-4">
          <SenhaLider />
          <div className="border-t border-gray-100 dark:border-gray-700 pt-4">
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-2">QR Code de acesso</p>
            <QrInline path="/lider" label="App do Líder" />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Modo TV — Grade de Telas" icon={<Link2 size={16} />}>
        <TvGradeEditor />
      </SectionCard>

      <SectionCard title="Links de Acesso Operacional" icon={<Link2 size={16} />}>
        <LinksAcesso />
      </SectionCard>

      <SectionCard title="Pedidos de ajuda" icon={<LifeBuoy size={16} />}>
        <PedidosAjuda />
      </SectionCard>

      <SectionCard title="Sessão" icon={<LogOut size={16} />}>
        <div className="flex flex-col gap-2">
          <p className="text-sm text-gray-500 dark:text-gray-400">Encerra sua sessão neste dispositivo. Você precisará digitar a senha novamente.</p>
          <button onClick={handleLogout}
            className="flex items-center gap-2 px-4 py-2 w-fit rounded-xl border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm font-semibold hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors">
            <LogOut size={14} /> Sair do Dashboard
          </button>
        </div>
      </SectionCard>
    </div>
  );
}
