import { useState, useEffect, useRef, useCallback } from 'react';
import { Megaphone, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import { OccupancyState, SPACE_CONFIGS, Pessoa } from '../types';
import { useAviso } from '../hooks/useAviso';

type ScanFeedback =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'sucesso';   pessoa: Pessoa; hora: string }
  | { kind: 'duplicada'; nome: string; horaAnterior: string }
  | { kind: 'invalido' };

interface RegistroLog {
  id:         string;
  nome:       string;
  categoria:  string;
  empresa?:   string;
  hora:       string;
  status:     'sucesso' | 'duplicada' | 'invalido';
  tentativas: number;
}

function AvisoCardExp({ text }: { text: string }) {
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

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

async function fetchOcc(): Promise<OccupancyState> {
  try {
    const r = await fetch('/api/ocupacao');
    if (!r.ok) throw new Error();
    const d = await r.json() as Partial<OccupancyState>;
    return {
      beach:         clamp(d.beach ?? 0, 0, 600),
      lounges:       Array(SPACE_CONFIGS.lounge.count).fill(0).map((_, i) => clamp(d.lounges?.[i] ?? 0, 0, 10)),
      prime:         clamp(d.prime ?? 0, 0, 10),
      parceiros:     clamp(d.parceiros ?? 0, 0, 999),
      colaboradores: clamp(d.colaboradores ?? 0, 0, 999),
      loungeObs:     Array(SPACE_CONFIGS.lounge.count).fill('').map((_, i) => d.loungeObs?.[i] ?? ''),
    };
  } catch {
    return { beach: 0, lounges: Array(SPACE_CONFIGS.lounge.count).fill(0), prime: 0, parceiros: 0, colaboradores: 0, loungeObs: Array(SPACE_CONFIGS.lounge.count).fill('') };
  }
}

function pctColor(pct: number) {
  if (pct >= 0.9) return { border: 'border-red-400',    bg: 'bg-red-50',    num: 'text-red-600',    badge: 'bg-red-100 text-red-700',    bar: 'bg-red-500'    };
  if (pct >= 0.6) return { border: 'border-yellow-400', bg: 'bg-yellow-50', num: 'text-yellow-700', badge: 'bg-yellow-100 text-yellow-700', bar: 'bg-yellow-400' };
  return               { border: 'border-green-400',  bg: 'bg-green-50',  num: 'text-green-700',  badge: 'bg-green-100 text-green-700',  bar: 'bg-green-500'  };
}

function KitchenCard({
  emoji, label, value, max, sub, accent,
}: {
  emoji: string; label: string; value: number; max?: number; sub?: string;
  accent?: { border: string; bg: string; num: string; badge: string; bar: string };
}) {
  const pct    = max ? value / max : null;
  const colors = accent ?? { border: 'border-blue-300', bg: 'bg-blue-50', num: 'text-blue-700', badge: 'bg-blue-100 text-blue-700', bar: 'bg-blue-400' };

  return (
    <div className={`rounded-2xl border-2 ${colors.border} ${colors.bg} p-3 md:p-5 flex flex-col items-center gap-1.5 md:gap-2 flex-1`}>
      <span className="text-2xl md:text-3xl">{emoji}</span>
      <p className="text-[10px] md:text-xs font-bold text-gray-500 uppercase tracking-widest text-center">{label}</p>
      <p className={`text-[3.5rem] md:text-[5.5rem] font-black tabular-nums leading-none ${colors.num}`}>{value}</p>
      {pct !== null && max && (
        <>
          <div className="w-full h-2 bg-black/10 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all duration-500 ${colors.bar}`} style={{ width: `${Math.min(100, Math.round(pct * 100))}%` }} />
          </div>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${colors.badge}`}>
            {Math.round(pct * 100)}% · de {max}
          </span>
        </>
      )}
      {sub && <p className="text-[10px] text-gray-400 text-center mt-0.5">{sub}</p>}
    </div>
  );
}

function Clock() {
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const hhmm = time.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const ss   = time.toLocaleTimeString('pt-BR', { second: '2-digit' });
  const data = time.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });

  return (
    <div className="text-center">
      <div className="flex items-end justify-center gap-1">
        <span className="text-3xl md:text-5xl font-black text-gray-800 tabular-nums leading-none">{hhmm}</span>
        <span className="text-lg md:text-2xl font-bold text-gray-400 tabular-nums leading-none mb-0.5">{ss}</span>
      </div>
      <p className="text-[10px] md:text-xs text-gray-400 capitalize mt-0.5 hidden sm:block">{data}</p>
    </div>
  );
}

export function Cozinha() {
  const [occ, setOcc]                 = useState<OccupancyState | null>(null);
  const [almocosHoje, setAlmocosHoje] = useState(0);
  const [almocosHojePorCat, setAlmocosHojePorCat] = useState<{ colaborador: number; extra: number; parceiro: number; visitante: number }>({ colaborador: 0, extra: 0, parceiro: 0, visitante: 0 });
  const [cafesHojePorCat,   setCafesHojePorCat]   = useState<{ colaborador: number; extra: number; parceiro: number; visitante: number }>({ colaborador: 0, extra: 0, parceiro: 0, visitante: 0 });
  const [ticker, setTicker]           = useState(0);
  const [fade, setFade]               = useState(true);
  const [scanFb, setScanFb]           = useState<ScanFeedback>({ kind: 'idle' });
  const [scanLog, setScanLog]         = useState<RegistroLog[]>([]);
  const { avisos }                    = useAviso();

  const kbBuffer  = useRef('');
  const kbTimer   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanFbRef = useRef<ScanFeedback>({ kind: 'idle' });
  useEffect(() => { scanFbRef.current = scanFb; }, [scanFb]);

  const processarQR = useCallback(async (qr: string) => {
    setScanFb({ kind: 'loading' });
    try {
      const lookup = await fetch(`/api/refeicoes?action=lookup&qr=${encodeURIComponent(qr)}`).then(r => r.json());
      if (!lookup.found || !lookup.pessoa?.ativo) {
        setScanFb({ kind: 'invalido' });
        setTimeout(() => setScanFb({ kind: 'idle' }), 3000);
        return;
      }
      const pessoa: Pessoa = lookup.pessoa;
      const reg = await fetch('/api/refeicoes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pessoaId: pessoa.id, nome: pessoa.nome, categoria: pessoa.categoria,
          empresa: pessoa.empresa, tipoRefeicao: 'almoco', origemRegistro: 'QRCode',
        }),
      }).then(r => r.json());

      if (reg.status === 'duplicada') {
        const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Recife' });
        setScanFb({ kind: 'duplicada', nome: pessoa.nome, horaAnterior: reg.horaAnterior });
        setScanLog(prev => {
          const top = prev[0];
          if (top && top.nome === pessoa.nome && top.status === 'duplicada') {
            return [{ ...top, tentativas: top.tentativas + 1, hora }, ...prev.slice(1)];
          }
          return [
            { id: `${Date.now()}`, nome: pessoa.nome, categoria: pessoa.categoria, empresa: pessoa.empresa, hora, status: 'duplicada' as const, tentativas: 1 },
            ...prev,
          ].slice(0, 30);
        });
      } else {
        const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Recife' });
        setScanFb({ kind: 'sucesso', pessoa, hora });
        setAlmocosHoje(n => n + 1);
        setScanLog(prev => [
          { id: `${Date.now()}`, nome: pessoa.nome, categoria: pessoa.categoria, empresa: pessoa.empresa, hora, status: 'sucesso' as const, tentativas: 1 },
          ...prev,
        ].slice(0, 30));
      }
    } catch {
      setScanFb({ kind: 'invalido' });
    }
    setTimeout(() => setScanFb({ kind: 'idle' }), 3000);
  }, []);

  // Captura leitor físico USB/BT (simula teclado: caracteres rápidos + Enter)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const state = scanFbRef.current.kind;
      if (state === 'loading' || state === 'sucesso' || state === 'duplicada' || state === 'invalido') return;
      if (e.key === 'Enter') {
        const code = kbBuffer.current.trim();
        kbBuffer.current = '';
        if (kbTimer.current) { clearTimeout(kbTimer.current); kbTimer.current = null; }
        if (code.length >= 4) processarQR(code);
      } else if (e.key.length === 1) {
        kbBuffer.current += e.key;
        if (kbTimer.current) clearTimeout(kbTimer.current);
        kbTimer.current = setTimeout(() => { kbBuffer.current = ''; }, 500);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [processarQR]);
  const activeAvisos                  = avisos.filter(a => a.active && a.text.trim() && (a.area === 'todos' || a.area === 'cozinha' || !a.area));
  const avisosCompact                 = activeAvisos.filter(a => a.layout !== 'expandido');
  const avisosExpand                  = activeAvisos.filter(a => a.layout === 'expandido');

  useEffect(() => {
    const load = () => fetchOcc().then(d => setOcc(d));
    load();
    const id = setInterval(load, 10_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const loadAlmocos = () =>
      fetch('/api/refeicoes')
        .then(r => r.json())
        .then(j => {
          setAlmocosHoje(j?.porTipo?.almoco ?? 0);
          const registros: any[] = j?.refeicoes ?? [];
          const porCat  = { colaborador: 0, extra: 0, parceiro: 0, visitante: 0 };
          const porCatC = { colaborador: 0, extra: 0, parceiro: 0, visitante: 0 };
          registros.filter((r: any) => r.status === 'registrada').forEach((r: any) => {
            const cat = r.categoria as keyof typeof porCat;
            if (r.tipoRefeicao === 'almoco' && cat in porCat)  porCat[cat]++;
            if (r.tipoRefeicao === 'cafe'   && cat in porCatC) porCatC[cat]++;
          });
          setAlmocosHojePorCat(porCat);
          setCafesHojePorCat(porCatC);
          const log: RegistroLog[] = registros
            .filter((r: any) => r.status === 'registrada' && r.tipoRefeicao === 'almoco')
            .sort((a: any, b: any) => (b.timestamp ?? 0) - (a.timestamp ?? 0))
            .slice(0, 30)
            .map((r: any) => ({
              id:         r.id,
              nome:       r.nome,
              categoria:  r.categoria ?? '',
              empresa:    r.empresa   ?? '',
              hora:       r.hora,
              status:     'sucesso' as const,
              tentativas: 1,
            }));
          setScanLog(prev => {
            const duplicadas = prev.filter(r => r.status === 'duplicada');
            return [...duplicadas, ...log].slice(0, 30);
          });
        })
        .catch(() => {});
    loadAlmocos();
    const id = setInterval(loadAlmocos, 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (avisosCompact.length <= 1) return;
    const id = setInterval(() => {
      setFade(false);
      setTimeout(() => { setTicker(t => (t + 1) % avisosCompact.length); setFade(true); }, 300);
    }, 5000);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avisosCompact.length]);

  const loungesTotal = occ ? occ.lounges.reduce((a, b) => a + b, 0) : 0;
  const loungesMax   = SPACE_CONFIGS.lounge.max * SPACE_CONFIGS.lounge.count;
  const refeitorio   = occ ? (occ.colaboradores ?? 0) + (occ.parceiros ?? 0) : 0;
  const currentAviso = avisosCompact[ticker % Math.max(avisosCompact.length, 1)];

  // Horário do refeitório: 11h–15h (BRT)
  const REFEITORIO_OPEN  = 11;
  const REFEITORIO_CLOSE = 15;
  const nowBRT = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Recife' }));
  const nowH   = nowBRT.getHours() + nowBRT.getMinutes() / 60;
  const refeitorioAberto = nowH >= REFEITORIO_OPEN && nowH < REFEITORIO_CLOSE;
  const refeitorioProgresso = refeitorioAberto
    ? Math.min(100, Math.round(((nowH - REFEITORIO_OPEN) / (REFEITORIO_CLOSE - REFEITORIO_OPEN)) * 100))
    : 0;
  const minutosParaAbrir  = refeitorioAberto ? 0 : Math.round((REFEITORIO_OPEN - nowH) * 60);
  const minutosParaFechar = refeitorioAberto ? Math.round((REFEITORIO_CLOSE - nowH) * 60) : 0;

  const beachColors  = occ ? pctColor(occ.beach / SPACE_CONFIGS.beach.max) : undefined;
  const loungeColors = occ ? pctColor(loungesTotal / loungesMax)             : undefined;

  return (
    <div className="min-h-screen md:h-screen md:overflow-hidden bg-gray-100 flex flex-col">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-3 md:px-6 py-2 md:py-3 flex items-center justify-between gap-2 md:gap-4">
        <div className="flex items-center gap-2 md:gap-3 min-w-0">
          <span className="text-xl md:text-2xl shrink-0">🍳</span>
          <div className="min-w-0">
            <p className="text-[9px] md:text-[10px] text-gray-400 uppercase tracking-wider hidden sm:block">Hibiscus Beach Club</p>
            <h1 className="text-sm md:text-base font-black text-gray-900 leading-tight truncate">Cozinha</h1>
          </div>
        </div>

        {/* Relógio */}
        <Clock />

        <div className="flex flex-col items-end gap-0.5 shrink-0">
          <img src="/logo.png" alt="Hibiscus Beach Club" className="h-6 md:h-7 object-contain" />
          <p className="text-[9px] text-gray-300 hidden lg:block">↺ atualiza a cada 10s</p>
        </div>
      </div>

      {/* Banner comunicados compactos (ticker) */}
      {avisosCompact.length > 0 && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center gap-2">
          <Megaphone size={14} className="text-amber-500 shrink-0" />
          <p
            className="flex-1 text-sm text-amber-800 font-medium leading-snug text-center transition-opacity duration-300"
            style={{ opacity: fade ? 1 : 0 }}
          >
            {currentAviso?.text}
          </p>
          {avisosCompact.length > 1 && (
            <span className="text-[10px] text-amber-400 font-medium shrink-0">
              {(ticker % avisosCompact.length) + 1}/{avisosCompact.length}
            </span>
          )}
        </div>
      )}
      {/* Cards expandidos */}
      {avisosExpand.length > 0 && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex flex-col gap-1.5">
          {avisosExpand.map((a, i) => <AvisoCardExp key={i} text={a.text} />)}
        </div>
      )}

      {/* Conteúdo principal */}
      {!occ ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-gray-400 text-sm animate-pulse">Carregando...</p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 p-3 md:p-4 flex flex-col gap-3 max-w-7xl mx-auto w-full">

          {/* Linha de cima: Refeitório + Últimas Entradas */}
          <div className="flex flex-col lg:flex-row gap-3 md:flex-1 md:min-h-0">

            {/* Refeitório */}
            <div className={`rounded-2xl border-2 p-4 md:p-6 flex flex-col items-center gap-2 lg:w-80 shrink-0 ${refeitorioAberto ? 'border-blue-300 bg-blue-50' : 'border-gray-300 bg-gray-50'}`}>
              <span className="text-3xl">🍽️</span>
              <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">Refeitório</p>

              {refeitorioAberto ? (
                <span className="text-xs font-bold bg-green-100 text-green-700 px-3 py-0.5 rounded-full">
                  ● Aberto · fecha em {minutosParaFechar}min
                </span>
              ) : (
                <span className="text-xs font-bold bg-gray-200 text-gray-500 px-3 py-0.5 rounded-full">
                  ○ Encerrado · {minutosParaAbrir > 0 ? `abre em ${minutosParaAbrir}min` : 'abre às 11h'}
                </span>
              )}

              <p className={`text-[4rem] md:text-[6rem] font-black tabular-nums leading-none ${refeitorioAberto ? 'text-blue-700' : 'text-gray-400'}`}>{refeitorio}</p>
              <p className="text-sm text-gray-400 -mt-1 text-center">Previsão de ocupação do refeitório</p>

              {refeitorio > 0 && (
                <div className="w-full flex flex-col gap-1.5 mt-1 bg-white/60 rounded-xl px-3 py-2">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-green-700">✅ {almocosHoje} já almoçaram</span>
                    <span className="text-gray-500">🕐 {Math.max(0, refeitorio - almocosHoje)} faltam</span>
                  </div>
                  <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-green-500 transition-all duration-700"
                      style={{ width: `${Math.min(100, Math.round((almocosHoje / refeitorio) * 100))}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-gray-400 text-center">
                    {Math.min(100, Math.round((almocosHoje / refeitorio) * 100))}% do previsto
                  </p>
                </div>
              )}

              <div className="w-full flex flex-col gap-1 mt-1">
                <div className="w-full h-2.5 bg-black/10 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-1000 ${refeitorioAberto ? 'bg-blue-500' : 'bg-gray-300'}`}
                    style={{ width: `${refeitorioProgresso}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-gray-400">
                  <span>11h</span>
                  <span>{refeitorioAberto ? `${refeitorioProgresso}% do período` : '—'}</span>
                  <span>15h</span>
                </div>
              </div>

              <div className="flex gap-2 mt-1 flex-wrap justify-center">
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${refeitorioAberto ? 'bg-blue-100 text-blue-700' : 'bg-gray-200 text-gray-500'}`}>
                  👷 {occ.colaboradores ?? 0} colab.
                </span>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${refeitorioAberto ? 'bg-blue-100 text-blue-700' : 'bg-gray-200 text-gray-500'}`}>
                  🤝 {occ.parceiros ?? 0} parceiros
                </span>
              </div>

              {/* Breakdown de bipes por categoria */}
              {(almocosHoje > 0 || Object.values(cafesHojePorCat).some(v => v > 0)) && (
                <div className="w-full mt-1 bg-white/60 rounded-xl px-3 py-2 flex flex-col gap-2">
                  {Object.values(cafesHojePorCat).some(v => v > 0) && (
                    <>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider text-center">☕ Café da manhã</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          { key: 'colaborador', label: 'Colab.',   textCls: 'text-indigo-700', bgCls: 'bg-indigo-50' },
                          { key: 'extra',       label: 'Extra',    textCls: 'text-orange-700', bgCls: 'bg-orange-50' },
                          { key: 'parceiro',    label: 'Parceiro', textCls: 'text-emerald-700',bgCls: 'bg-emerald-50' },
                        ] as const).map(c => (
                          <div key={c.key} className={`flex flex-col items-center ${c.bgCls} rounded-lg py-1.5 px-1`}>
                            <span className={`text-lg font-black ${c.textCls}`}>{cafesHojePorCat[c.key]}</span>
                            <span className="text-[9px] text-gray-500 font-semibold leading-none">{c.label}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                  {almocosHoje > 0 && (
                    <>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider text-center">🍽️ Almoço</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([
                          { key: 'colaborador', label: 'Colab.',   textCls: 'text-indigo-700', bgCls: 'bg-indigo-50' },
                          { key: 'extra',       label: 'Extra',    textCls: 'text-orange-700', bgCls: 'bg-orange-50' },
                          { key: 'parceiro',    label: 'Parceiro', textCls: 'text-emerald-700',bgCls: 'bg-emerald-50' },
                        ] as const).map(c => (
                          <div key={c.key} className={`flex flex-col items-center ${c.bgCls} rounded-lg py-1.5 px-1`}>
                            <span className={`text-lg font-black ${c.textCls}`}>{almocosHojePorCat[c.key]}</span>
                            <span className="text-[9px] text-gray-500 font-semibold leading-none">{c.label}</span>
                          </div>
                        ))}
                      </div>
                      {almocosHojePorCat.visitante > 0 && (
                        <div className="flex justify-center">
                          <div className="flex flex-col items-center bg-purple-50 rounded-lg py-1 px-3">
                            <span className="text-base font-black text-purple-700">{almocosHojePorCat.visitante}</span>
                            <span className="text-[9px] text-gray-500 font-semibold leading-none">Visitante</span>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Últimas Entradas */}
            <div className="min-h-48 md:flex-1 md:min-h-0 rounded-2xl border-2 border-gray-200 bg-white flex flex-col overflow-hidden">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest text-center pt-4 pb-3 border-b border-gray-100">
                Últimas Entradas
              </p>
              <div className="overflow-y-auto flex-1 min-h-0">
                {scanLog.length === 0 ? (
                  <div className="flex items-center justify-center h-full">
                    <p className="text-sm text-gray-300">Aguardando bipes...</p>
                  </div>
                ) : (
                  scanLog.map((r, i) => (
                    <div
                      key={r.id}
                      className={`flex items-center gap-3 px-5 py-3 border-b border-gray-50 transition-all ${
                        i === 0
                          ? r.status === 'sucesso' ? 'bg-green-50 ring-1 ring-inset ring-green-300' : 'bg-amber-50 ring-1 ring-inset ring-amber-300'
                          : 'hover:bg-gray-50'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${r.status === 'sucesso' ? 'bg-green-500' : 'bg-amber-400'}`} />
                      <span className="font-black text-gray-800 flex-1 truncate text-lg leading-tight uppercase tracking-wide">{r.nome}</span>
                      {r.empresa && (
                        <span className="text-gray-400 text-sm shrink-0 hidden md:block">{r.empresa}</span>
                      )}
                      <span className={`shrink-0 text-xs font-bold px-2 py-0.5 rounded-full ${
                        r.status === 'sucesso' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        {r.status === 'sucesso' ? '✓' : `${r.tentativas}×`}
                      </span>
                      <span className="text-gray-400 text-sm shrink-0 tabular-nums">{r.hora}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Linha de baixo: Beach + Lounge */}
          <div className="flex gap-3 h-36 md:h-44">
            <KitchenCard
              emoji="🏖️"
              label="Espaço Beach"
              value={occ.beach}
              max={SPACE_CONFIGS.beach.max}
              accent={beachColors}
            />
            <KitchenCard
              emoji="🛋️"
              label="Espaço Lounge"
              value={loungesTotal}
              max={loungesMax}
              accent={loungeColors}
            />
          </div>

        </div>
      )}

      {/* Overlay leitor físico */}
      {scanFb.kind !== 'idle' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6" style={{ background: 'rgba(0,0,0,0.55)' }}>
          {scanFb.kind === 'loading' && (
            <div className="bg-white rounded-3xl p-10 flex flex-col items-center gap-4 shadow-2xl">
              <div className="w-14 h-14 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
              <p className="text-gray-600 font-semibold">Verificando...</p>
            </div>
          )}
          {scanFb.kind === 'sucesso' && (
            <div className="bg-green-500 rounded-3xl p-10 flex flex-col items-center gap-3 shadow-2xl min-w-[280px]">
              <CheckCircle size={56} className="text-white" />
              <p className="text-3xl font-black text-white text-center">{scanFb.pessoa.nome}</p>
              {scanFb.pessoa.empresa && <p className="text-green-100 text-sm">{scanFb.pessoa.empresa}</p>}
              <p className="text-white text-lg font-bold">Bom almoço! 🍽️</p>
              <p className="text-green-200 text-sm">{scanFb.hora}</p>
            </div>
          )}
          {scanFb.kind === 'duplicada' && (
            <div className="bg-amber-500 rounded-3xl p-10 flex flex-col items-center gap-3 shadow-2xl min-w-[280px]">
              <AlertCircle size={56} className="text-white" />
              <p className="text-2xl font-black text-white text-center">{scanFb.nome}</p>
              <p className="text-amber-100 text-base text-center">
                Almoço já registrado hoje às <span className="font-bold">{scanFb.horaAnterior}</span>
              </p>
            </div>
          )}
          {scanFb.kind === 'invalido' && (
            <div className="bg-red-600 rounded-3xl p-10 flex flex-col items-center gap-3 shadow-2xl min-w-[280px]">
              <XCircle size={56} className="text-white" />
              <p className="text-2xl font-black text-white">Não encontrado</p>
              <p className="text-red-200 text-sm">Código não cadastrado no sistema</p>
            </div>
          )}
        </div>
      )}

      {/* Indicador leitor físico ativo */}
      <div className="flex items-center justify-center gap-1.5 py-2 border-t border-gray-100 bg-gray-50">
        <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
        <p className="text-[11px] text-gray-400">Leitor de crachá ativo — bipe para registrar almoço</p>
      </div>

      {/* Rodapé */}
      <div className="text-center py-2 border-t border-gray-200">
        <p className="text-[9px] text-gray-300 leading-tight">Desenvolvido por</p>
        <p className="text-[11px] font-bold text-gray-400 leading-tight"><a href="https://h8publi.com.br" target="_blank" rel="noopener noreferrer" className="hover:underline">H8 Publi</a></p>
      </div>
    </div>
  );
}
