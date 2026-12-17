import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Moon, Sun, ZoomIn, ZoomOut } from 'lucide-react';
import { MARES } from '../data/mares';
import { CorNota, CORES_NOTA, NotaDia, Quadro, casaDaTarifa, periodoTarifa, tarifasVisiveis, GrupoTarifa } from '../hooks/useQuadro';

const DIAS_SEM = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const COR_SEM = ['bg-rose-500', 'bg-orange-500', 'bg-yellow-500', 'bg-green-500', 'bg-teal-500', 'bg-indigo-700', 'bg-purple-600'];

export const COR_NOTA_CLASSE: Record<CorNota, string> = {
  neutro: 'bg-slate-100 text-slate-800 border-slate-200',
  folga:  'bg-sky-100 text-sky-900 border-sky-200',
  evento: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  alerta: 'bg-rose-100 text-rose-900 border-rose-200',
  aviso:  'bg-amber-100 text-amber-900 border-amber-200',
};

const fmt = (n: number) => n ? n.toLocaleString('pt-BR') : '–';

// Feriados nacionais + datas móveis (Páscoa pelo algoritmo de Meeus/Jones/Butcher)
export function feriadosDoAno(ano: number): Record<string, string> {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, mm = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * mm + 114) / 31), dia = ((h + l - 7 * mm + 114) % 31) + 1;
  const pascoa = new Date(ano, mes - 1, dia);
  const iso = (dt: Date) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  const mov = (n: number) => iso(new Date(ano, mes - 1, dia + n));
  const fix = (m: number, d2: number) => `${ano}-${String(m).padStart(2, '0')}-${String(d2).padStart(2, '0')}`;
  void pascoa;
  return {
    [fix(1, 1)]: 'Confraternização Universal',
    [mov(-48)]: 'Carnaval', [mov(-47)]: 'Carnaval',
    [mov(-2)]: 'Sexta-feira Santa', [mov(0)]: 'Páscoa',
    [fix(4, 21)]: 'Tiradentes', [fix(5, 1)]: 'Dia do Trabalho',
    [mov(60)]: 'Corpus Christi',
    [fix(9, 7)]: 'Independência', [fix(10, 12)]: 'N. Sra. Aparecida', [fix(11, 2)]: 'Finados',
    [fix(11, 15)]: 'Proclamação da República', [fix(11, 20)]: 'Consciência Negra', [fix(12, 25)]: 'Natal',
  };
}


// Tema escuro do Quadro: sobrescreve as cores claras dentro de .quadro-dark (grafite, sem preto puro)
const CSS_ESCURO = String.raw`
.quadro-dark{background:#16181d !important;color:#e5e7eb !important;color-scheme:dark}
.quadro-dark .text-slate-800,.quadro-dark .text-slate-700{color:#e5e7eb}
.quadro-dark .text-slate-500{color:#9ca3af}
.quadro-dark .text-slate-400{color:#8b93a1}
.quadro-dark .text-slate-300{color:#6b7280}
.quadro-dark .border-slate-200,.quadro-dark .border-slate-100{border-color:#2d313a}
.quadro-dark .bg-slate-50\/60{background:#1c1f26}
.quadro-dark .bg-slate-100{background:#2a2e37}
.quadro-dark .hover\:bg-slate-100:hover,.quadro-dark .hover\:text-slate-700:hover{background:#2a2e37;color:#e5e7eb}
.quadro-dark .bg-indigo-50\/70,.quadro-dark .bg-indigo-50,.quadro-dark .hover\:bg-indigo-50:hover{background:#23263a}
.quadro-dark .ring-indigo-300{--tw-ring-color:#4f46e5}
.quadro-dark .border-indigo-500{border-color:#818cf8}
.quadro-dark .text-indigo-700,.quadro-dark .text-indigo-800{color:#a5b4fc}
.quadro-dark .text-rose-600{color:#fb7185}
.quadro-dark .bg-slate-100.text-slate-800{background:#2a2e37;color:#e5e7eb;border-color:#3a3f4a}
.quadro-dark .bg-sky-100{background:#12324a;color:#bae6fd;border-color:#1e4f72}
.quadro-dark .bg-emerald-100{background:#0f3a2c;color:#a7f3d0;border-color:#1b5e46}
.quadro-dark .bg-rose-100{background:#4a1d28;color:#fecdd3;border-color:#7a2f40}
.quadro-dark .bg-amber-100{background:#4a3a12;color:#fde68a;border-color:#7a5f1f}
.quadro-dark .bg-orange-100{background:#4a2a12;color:#fed7aa}
.quadro-dark .bg-sky-50{background:#12263a;color:#bae6fd}
.quadro-dark .text-sky-800,.quadro-dark .text-sky-900{color:#bae6fd}
.quadro-dark .border-sky-200,.quadro-dark .border-sky-100{border-color:#1e4f72}
.quadro-dark .bg-amber-50\/50{background:#2a2412}
.quadro-dark .border-amber-200{border-color:#7a5f1f}
.quadro-dark .text-amber-800{color:#fde68a}
.quadro-dark .text-emerald-800{color:#a7f3d0}
.quadro-dark .text-orange-800{color:#fed7aa}
.quadro-dark .logo-q{background:#f1f5f9;border-radius:.5em;padding:.2em .5em}
`;

// Notas do dia: se não cabem na célula (TV), rolam sozinhas para cima em loop
function NotasDia({ notas, rolar }: { notas: NotaDia[]; rolar?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [estouro, setEstouro] = useState(false);
  const chave = notas.map(n => n.texto).join('|');
  useEffect(() => {
    const el = ref.current;
    if (!el || !rolar) { setEstouro(false); return; }
    const medir = () => setEstouro(el.scrollHeight > el.clientHeight + 2);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [chave, rolar]);
  const chips = (suf: string) => notas.map(n => (
    <span key={n.id + suf} className={`block border rounded px-[0.35em] py-[0.1em] mb-[0.2em] text-[0.8em] leading-tight break-words ${COR_NOTA_CLASSE[n.cor] ?? COR_NOTA_CLASSE.neutro}`}>{n.texto}</span>
  ));
  return (
    <div ref={ref} className={`flex-1 min-h-0 ${rolar ? 'overflow-hidden' : 'overflow-y-auto'}`}>
      <style>{'@keyframes quadro-sobe{0%,12%{transform:translateY(0)}100%{transform:translateY(-50%)}}'}</style>
      {estouro
        ? <div style={{ animation: `quadro-sobe ${Math.max(8, notas.length * 3)}s linear infinite` }}>{chips('a')}{chips('b')}</div>
        : <div>{chips('a')}</div>}
    </div>
  );
}

// Lista de avisos: na TV, com mais de 4, rola sozinha para cima em loop
function ImportanteLista({ itens, rolar }: { itens: { id: string; texto: string }[]; rolar?: boolean }) {
  const rola = !!rolar && itens.length > 4;
  const lista = (suf: string) => itens.map(i => <li key={i.id + suf} className="leading-snug text-[1.15em] mb-[0.3em]">• {i.texto}</li>);
  return (
    <div className={rola ? 'overflow-hidden' : ''} style={rola ? { height: '7.5em' } : undefined}>
      <style>{'@keyframes quadro-sobe{0%,12%{transform:translateY(0)}100%{transform:translateY(-50%)}}'}</style>
      {rola
        ? <ul style={{ animation: `quadro-sobe ${Math.max(10, itens.length * 3)}s linear infinite` }}>{lista('a')}{lista('b')}</ul>
        : <ul>{lista('a')}</ul>}
    </div>
  );
}

// Rolagem automática vertical (TV): se o conteúdo não cabe (ex.: com zoom), desce devagar,
// pausa no fim, volta ao topo e repete. Pausa 20s quando alguém mexe (roda/toque).
export function useAutoScroll(ref: React.RefObject<HTMLElement>, ativo: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !ativo) return;
    let raf = 0, pausaAte = 0, fase: 'topo' | 'desce' | 'fim' = 'topo', t0 = performance.now(), pos = 0;
    const mexeu = () => { pausaAte = performance.now() + 20_000; pos = el.scrollTop; };
    el.addEventListener('wheel', mexeu, { passive: true });
    el.addEventListener('touchstart', mexeu, { passive: true });
    const tick = (agora: number) => {
      const max = el.scrollHeight - el.clientHeight;
      if (max > 2 && agora > pausaAte) {
        if (fase === 'topo') { if (agora - t0 > 4000) { fase = 'desce'; pos = 0; } }
        else if (fase === 'desce') {
          pos = Math.min(max, pos + 0.5);
          el.scrollTop = pos;
          if (pos >= max) { fase = 'fim'; t0 = agora; }
        } else if (agora - t0 > 4000) { el.scrollTop = 0; fase = 'topo'; t0 = agora; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); el.removeEventListener('wheel', mexeu); el.removeEventListener('touchstart', mexeu); };
  }, [ref, ativo]);
}

// Card da maré (passeio às piscinas naturais). Mostra os dias com saída em "blocos"
// (sequências de dias seguidos, até 11 por página) com setas na barra azul; na TV troca de bloco sozinho.
const MESES_ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const LINHAS_MARE = 11;

// Próximas tarifas: uma metade para o HBC e outra para o HMEC; cada uma alterna sozinha (a TV não tem
// rolagem) e avisa quando a troca está a até 7 dias
function CardProximasTarifas({ tarifas, hoje }: { tarifas: GrupoTarifa[]; hoje: string }) {
  const atuais = new Set(tarifasVisiveis(tarifas, hoje));
  const futuras = tarifas
    .filter(g => !atuais.has(g))
    .map(g => ({ g, de: periodoTarifa(g, hoje).de, ate: periodoTarifa(g, hoje).ate }))
    .filter(x => x.de && x.de > hoje)
    .sort((a, b) => a.de!.localeCompare(b.de!));
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN(v => v + 1), 6000);
    return () => clearInterval(id);
  }, []);
  const dif = (iso: string) => Math.round((new Date(`${iso}T12:00:00`).getTime() - new Date(`${hoje}T12:00:00`).getTime()) / 86400000);
  const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const casas = [{ id: 'hbc' as const, sigla: 'HBC' }, { id: 'hmec' as const, sigla: 'HMEC' }]
    .map(c => ({ ...c, lista: futuras.filter(x => casaDaTarifa(x.g) === c.id).slice(0, 6) }))
    .filter(c => c.lista.length);
  if (!casas.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 overflow-hidden shrink-0">
      <div className="bg-indigo-600 text-white text-center py-[0.3em] font-medium">Próximas tarifas</div>
      {casas.map((c, ci) => {
        const x = c.lista[n % c.lista.length];
        const d = dif(x.de!);
        const nome = x.g.nome.replace(/^Tarifa · (Hibiscus|Mar e Cia) · /, '').replace(/^Tarifa · /, '');
        return (
          <div key={c.id} className={ci > 0 ? 'border-t border-slate-200' : ''}>
            <div className="flex items-center gap-[0.5em] px-[0.5em] pt-[0.35em]">
              <span className="rounded bg-indigo-100 text-indigo-800 font-bold text-[0.85em] px-[0.5em] py-[0.05em]">{c.sigla}</span>
              <span className="font-medium leading-tight min-w-0 truncate">{nome}</span>
              {d <= 7 && <span className="ml-auto shrink-0 rounded bg-amber-100 text-amber-900 text-[0.75em] font-semibold px-[0.5em] py-[0.1em]">{d === 1 ? 'muda amanhã' : `muda em ${d} dias`}</span>}
            </div>
            <div className="px-[0.5em] text-slate-500 text-[0.8em] leading-tight">{br(x.de!)}{x.ate ? ` a ${br(x.ate)}` : ''}{d > 7 ? ` · em ${d} dias` : ''}</div>
            <table className="w-full text-[0.9em] tabular-nums">
              <thead><tr className="text-slate-400 text-[0.8em]"><th /><th className="font-normal text-right px-[0.4em]">Cartão</th><th className="font-normal text-right pl-[0.4em] pr-[0.8em]">Pix</th></tr></thead>
              <tbody>
                {x.g.itens.map((it, k) => (
                  <tr key={k} className="border-t border-slate-100">
                    <td className="px-[0.5em] py-[0.1em] text-slate-700">{it.nome}</td>
                    <td className="px-[0.4em] py-[0.1em] text-right font-medium">{it.cartao || '–'}</td>
                    <td className="pl-[0.4em] pr-[0.8em] py-[0.1em] text-right font-medium">{it.pix || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {c.lista.length > 1 && (
              <div className="flex justify-center gap-[0.3em] pb-[0.3em]">
                {c.lista.map((_, k) => <span key={k} className={`h-[0.35em] w-[0.35em] rounded-full ${k === n % c.lista.length ? 'bg-indigo-600' : 'bg-slate-300'}`} />)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function CardMare({ hoje, mes, auto }: { hoje: string; mes: string; auto?: boolean }) {
  type Dia = { iso: string; d: Date; m: (typeof MARES)[string] };
  const mesAtual = hoje.slice(0, 7) === mes;
  // dias com saída do mês exibido (a partir de hoje se for o mês atual)
  const coletar = (inicio: string, mesAlvo: string) => {
    const out: Dia[] = []; let tem = false;
    for (let i = 0; i < 40; i++) {
      const d = new Date(`${inicio}T12:00:00`);
      d.setDate(d.getDate() + i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (iso.slice(0, 7) !== mesAlvo) break;
      const m = MARES[iso];
      if (m) tem = true;
      if (m?.saida) out.push({ iso, d, m });
    }
    return { out, tem };
  };
  let { out: dias, tem: haTabua } = coletar(mesAtual ? hoje : `${mes}-01`, mes);
  // fim do mês atual sem mais passeios: mostra o mês seguinte
  if (mesAtual && dias.length === 0) {
    const [a0, m0] = mes.split('-').map(Number);
    const prox = new Date(a0, m0, 1);
    const pm = `${prox.getFullYear()}-${String(prox.getMonth() + 1).padStart(2, '0')}`;
    const r2 = coletar(`${pm}-01`, pm);
    dias = r2.out; haTabua = haTabua || r2.tem;
  }
  // blocos: dias seguidos; blocos maiores que 11 viram mais de uma página
  const paginas: Dia[][] = [];
  let atual: Dia[] = [];
  dias.forEach((x, i) => {
    const ant = dias[i - 1];
    const seguido = ant && (x.d.getTime() - ant.d.getTime()) / 86400000 < 1.5;
    if (atual.length && (!seguido || atual.length >= LINHAS_MARE)) { paginas.push(atual); atual = []; }
    atual.push(x);
  });
  if (atual.length) paginas.push(atual);

  const [pg, setPg] = useState(0);
  const total = paginas.length;
  const idx = total ? Math.min(pg, total - 1) : 0;
  useEffect(() => { setPg(0); }, [mes, total]);
  useEffect(() => {
    if (!auto || total < 2) return;
    const id = setTimeout(() => setPg(p => (p + 1) % total), 8000);
    return () => clearTimeout(id);
  }, [auto, total, pg]);
  const ir = (delta: number) => setPg(p => (p + delta + total) % total);

  const lista = paginas[idx] ?? [];
  const faixa = lista.length
    ? `${String(lista[0].d.getDate()).padStart(2, '0')} ${MESES_ABREV[lista[0].d.getMonth()]} a ${String(lista[lista.length - 1].d.getDate()).padStart(2, '0')} ${MESES_ABREV[lista[lista.length - 1].d.getMonth()]}`
    : '';
  const listaRef = useRef<HTMLDivElement>(null);
  useAutoScroll(listaRef, !!auto);
  const seta = 'p-[0.15em] rounded hover:bg-white/20';
  return (
    <div className="rounded-xl border border-sky-200 overflow-hidden shrink-0 md:shrink md:min-h-[14em] md:flex md:flex-col">
      <div className="bg-sky-600 text-white flex items-center justify-between px-[0.4em] py-[0.3em] font-medium">
        {total > 1 ? <button type="button" onClick={() => ir(-1)} aria-label="Bloco anterior" className={seta}><ChevronLeft size={18} /></button> : <span className="w-[1.4em]" />}
        <span className="text-center">Maré · Piscinas naturais</span>
        {total > 1 ? <button type="button" onClick={() => ir(1)} aria-label="Próximo bloco" className={seta}><ChevronRight size={18} /></button> : <span className="w-[1.4em]" />}
      </div>
      {lista.length > 0 && (
        <div className="flex items-center justify-between px-[0.7em] py-[0.2em] text-[0.8em] text-sky-800 bg-sky-50 border-b border-sky-100">
          <span>{faixa}</span>
          {total > 1 && <span className="tabular-nums">Bloco {idx + 1} de {total}</span>}
        </div>
      )}
      {lista.length === 0
        ? <p className="px-[0.7em] py-[0.6em] text-slate-400 text-[0.9em]">{haTabua ? 'Sem passeios programados' : 'Tábua indisponível para esta data'}</p>
        : <div ref={listaRef} className="md:flex-1 md:min-h-0 md:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"><ul className="text-[0.9em]" style={total > 1 ? { minHeight: `${LINHAS_MARE * 1.85}em` } : undefined}>
            {lista.map(({ iso, d, m }) => (
              <li key={iso} className={`flex items-center gap-[0.6em] px-[0.6em] py-[0.2em] border-t border-slate-100 first:border-t-0 ${iso === hoje ? 'bg-sky-50 font-medium' : ''}`}>
                <span className="w-[4.2em] shrink-0 tabular-nums">{DIAS_SEM[d.getDay()].slice(0, 3)} {String(d.getDate()).padStart(2, '0')}</span>
                <span className="text-slate-500 tabular-nums">Maré {m.alt?.toFixed(1).replace('.', ',')}</span>
                <span className={`ml-auto rounded px-[0.5em] py-[0.05em] tabular-nums ${m.saida! <= '08:00' ? 'bg-orange-100 text-orange-800' : 'bg-emerald-100 text-emerald-800'}`}>Saída {m.saida}</span>
              </li>
            ))}
          </ul></div>}
      <p className="px-[0.6em] py-[0.25em] text-[0.7em] text-slate-400 border-t border-slate-100">Horário especial (até 08:00) em laranja · sujeito à maré</p>
    </div>
  );
}

// Relógio no fuso de Recife (atualiza a cada segundo)
function Relogio() {
  const fmtHora = () => new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Recife', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const [h, setH] = useState(fmtHora);
  useEffect(() => { const id = setInterval(() => setH(fmtHora()), 1000); return () => clearInterval(id); }, []);
  return <span className="text-[1.4em] font-medium tabular-nums text-indigo-700">{h}</span>;
}

export function hojeBRT() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Recife' });
}

export function nomeMes(mes: string) {
  const [a, m] = mes.split('-').map(Number);
  return `${MESES[m - 1]} ${a}`;
}

interface Props {
  quadro: Quadro;
  mes: string;                         // 'YYYY-MM'
  onDiaClick?: (data: string) => void; // presente = modo edição
  grande?: boolean;                    // TV: fonte proporcional à tela
  onMes?: (delta: number) => void;
  escuro?: boolean;
  zoom?: number;                        // multiplicador do tamanho (1 = 100%)
  onZoom?: (z: number) => void;         // presente = mostra os botões de zoom
  onEscuro?: (v: boolean) => void;      // presente = mostra o botão claro/escuro
  onIrPara?: (ym: string) => void;      // seletor de calendário (mês/dia)     // presente = mostra setas para trocar de mês
}

export function QuadroView({ quadro, mes, onDiaClick, grande, onMes, onIrPara, escuro, onEscuro, zoom = 1, onZoom }: Props) {
  const [ano, m] = mes.split('-').map(Number);
  const primeiro = new Date(ano, m - 1, 1).getDay();
  const total = new Date(ano, m, 0).getDate();
  const semanas = Math.ceil((primeiro + total) / 7);
  const hoje = hojeBRT();
  const feriados = feriadosDoAno(ano);
  for (const f of quadro.feriados ?? []) {
    const k = f.anual ? `${ano}-${f.data.slice(5)}` : f.data;
    feriados[k] = feriados[k] ? `${feriados[k]} · ${f.nome}` : f.nome;
  }
  const diaHoje = hoje.slice(0, 7) === mes ? Number(hoje.slice(8)) : 0;
  const semanaHoje = diaHoje ? Math.floor((primeiro + diaHoje - 1) / 7) : -1;
  const base = grande ? `calc(clamp(13px, 1.05vw, 22px) * ${zoom})` : '13px';

  return (
    <div className={`${escuro ? 'quadro-dark ' : ''}bg-white text-slate-800 w-full md:h-full flex flex-col gap-[1em] p-[1em]`} style={{ fontSize: base }}>
      {escuro && <style>{CSS_ESCURO}</style>}
      <div className="grid gap-[1em] md:flex-1 md:min-h-0 grid-cols-1 md:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-[0.8em] md:min-h-0">
        {/* Calendário */}
        <section className="flex flex-col md:flex-1 md:min-h-0">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-[0.6em] md:gap-[1em] mb-[0.5em]">
            <img src="/logo.png" alt="Grupo Hibiscus" className="logo-q h-[2.6em] w-auto justify-self-center md:justify-self-start" />
            <div className="flex flex-wrap items-baseline justify-center gap-x-[0.7em] gap-y-[0.2em] leading-tight">
              {onMes && <button type="button" onClick={() => onMes(-1)} aria-label="Mês anterior" className="self-center p-[0.2em] rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"><ChevronLeft size={20} /></button>}
              <h2 className="text-[1.6em] font-semibold">{nomeMes(mes)}</h2>
              {onMes && <button type="button" onClick={() => onMes(1)} aria-label="Próximo mês" className="self-center p-[0.2em] rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"><ChevronRight size={20} /></button>}
              {onIrPara && <label className="relative self-center p-[0.2em] rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer" title="Escolher mês e dia"><CalendarDays size={20} /><input type="date" value={mes + '-01'} aria-label="Escolher data" onClick={e => (e.currentTarget as any).showPicker?.()} onChange={e => e.target.value && onIrPara(e.target.value.slice(0, 7))} className="absolute inset-0 opacity-0 cursor-pointer w-full h-full" /></label>}
              {onEscuro && <button type="button" onClick={() => onEscuro(!escuro)} aria-label={escuro ? 'Tema claro' : 'Tema escuro'} title={escuro ? 'Tema claro' : 'Tema escuro'} className="self-center p-[0.2em] rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100">{escuro ? <Sun size={20} /> : <Moon size={20} />}</button>}
              {onZoom && <span className="self-center inline-flex items-center text-slate-400">
                <button type="button" onClick={() => onZoom(Math.max(0.6, Math.round((zoom - 0.1) * 10) / 10))} aria-label="Diminuir tamanho" title="Diminuir tamanho" className="p-[0.2em] rounded hover:text-slate-700 hover:bg-slate-100"><ZoomOut size={20} /></button>
                <button type="button" onClick={() => onZoom(1)} title="Voltar a 100%" className="text-[0.75em] tabular-nums min-w-[3em] text-center hover:text-slate-700">{Math.round(zoom * 100)}%</button>
                <button type="button" onClick={() => onZoom(Math.min(1.6, Math.round((zoom + 0.1) * 10) / 10))} aria-label="Aumentar tamanho" title="Aumentar tamanho" className="p-[0.2em] rounded hover:text-slate-700 hover:bg-slate-100"><ZoomIn size={20} /></button>
              </span>}
              <Relogio />
            </div>
            <div className="flex items-center justify-center md:justify-end gap-[0.4em] flex-wrap text-[0.8em]">
              {CORES_NOTA.map(c => (
                <span key={c.id} className={`border rounded px-[0.6em] py-[0.1em] ${COR_NOTA_CLASSE[c.id]}`}>{c.label}</span>
              ))}
            </div>
          </div>
          {/* Celular: agenda em lista com todos os dias do mês (dias vazios ficam compactos) */}
          <div className="md:hidden flex flex-col gap-[0.4em]">
            {Array.from({ length: total }, (_, i) => i + 1).map(dia => {
              const data = `${mes}-${String(dia).padStart(2, '0')}`;
              const notas = quadro.dias[data] ?? [];
              const feriado = feriados[data];
              const ehHoje = data === hoje;
              const vazio = !notas.length && !feriado;
              const Tag = onDiaClick ? 'button' : 'div';
              return (
                <Tag key={dia} {...(onDiaClick ? { onClick: () => onDiaClick(data), type: 'button' as const } : {})}
                  className={`flex gap-[0.7em] rounded border text-left ${vazio && !ehHoje ? 'p-[0.25em] items-center' : 'p-[0.5em]'} ${!onDiaClick && data < hoje ? 'opacity-50' : ''} ${ehHoje ? 'border-indigo-500 ring-2 ring-indigo-300' : 'border-slate-200'}`}>
                  <div className={`${vazio && !ehHoje ? 'w-[3.2em] flex items-baseline justify-center gap-[0.3em]' : 'w-[3.2em] text-center'} shrink-0 leading-tight`}>
                    <div className={`${vazio && !ehHoje ? 'text-[1em]' : 'text-[1.3em]'} font-semibold ${feriado ? 'text-rose-600' : ehHoje ? 'text-indigo-700' : 'text-slate-700'}`}>{dia}</div>
                    <div className="text-[0.75em] text-slate-500">{DIAS_SEM[new Date(ano, m - 1, dia).getDay()].slice(0, 3)}</div>
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col gap-[0.25em]">
                    {feriado && <span className="text-[0.8em] text-rose-600 font-medium">{feriado}</span>}
                    {notas.map(n => <span key={n.id} className={`border rounded px-[0.5em] py-[0.15em] text-[0.9em] break-words ${COR_NOTA_CLASSE[n.cor] ?? COR_NOTA_CLASSE.neutro}`}>{n.texto}</span>)}
                    {vazio && <span className="text-slate-300 text-[0.85em]">{ehHoje ? 'Hoje' : '–'}</span>}
                  </div>
                </Tag>
              );
            })}
          </div>
          <div className="hidden md:grid grid-cols-7 gap-[0.3em] mb-[0.3em]">
            {DIAS_SEM.map((d, i) => (
              <div key={d} className={`${COR_SEM[i]} text-white text-center rounded-full py-[0.2em] text-[0.85em]`}>{d}</div>
            ))}
          </div>
          <div className="hidden md:grid grid-cols-7 gap-[0.3em] flex-1 min-h-0" style={{ gridTemplateRows: `repeat(${semanas}, minmax(0,1fr))` }}>
            {Array.from({ length: semanas * 7 }, (_, i) => {
              const dia = i - primeiro + 1;
              if (dia < 1 || dia > total) return <div key={i} className="rounded border border-slate-100 bg-slate-50/60" />;
              const data = `${mes}-${String(dia).padStart(2, '0')}`;
              const notas = quadro.dias[data] ?? [];
              const ehHoje = data === hoje;
              const feriado = feriados[data];
              const passado = !onDiaClick && data < hoje;
              const naSemana = Math.floor(i / 7) === semanaHoje;
              const Tag = onDiaClick ? 'button' : 'div';
              return (
                <Tag
                  key={i}
                  {...(onDiaClick ? { onClick: () => onDiaClick(data), type: 'button' as const } : {})}
                  className={`rounded border p-[0.3em] text-left flex flex-col gap-[0.2em] overflow-hidden min-h-0 ${passado ? 'opacity-50' : ''} ${naSemana && !ehHoje ? 'bg-indigo-50/70' : ''} ${ehHoje ? 'border-indigo-500 ring-2 ring-indigo-300' : 'border-slate-200'} ${onDiaClick ? 'hover:bg-indigo-50 cursor-pointer' : ''}`}
                >
                  <span className={`text-[0.85em] font-semibold leading-none ${feriado ? 'text-rose-600' : ehHoje ? 'text-indigo-700' : 'text-slate-500'}`}>{dia}</span>
                  {feriado && <span className="text-[0.7em] leading-tight text-rose-600 font-medium">{feriado}</span>}
                  <NotasDia notas={notas} rolar={grande} />
                </Tag>
              );
            })}
          </div>
        </section>

      {/* Importante + KPIs */}
      <div className="grid gap-[0.8em] grid-cols-1 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] md:shrink-0 text-[0.85em]">
        <section className="rounded-xl border border-amber-200 bg-amber-50/50 p-[0.5em]">
          <h3 className="font-semibold text-amber-800 bg-amber-100 rounded px-[0.5em] py-[0.15em] mb-[0.25em] inline-block">Importante</h3>
          {quadro.importante.length === 0
            ? <p className="text-slate-400">Nenhum aviso</p>
            : <ImportanteLista itens={quadro.importante} rolar={grande} />}
        </section>
        {quadro.kpis.slice(0, 2).map(b => (
          <section key={b.nome} className="rounded-xl border border-slate-200 p-[0.5em]">
            <h3 className="font-semibold text-indigo-800 mb-[0.2em]">KPI Vendas · {b.nome}</h3>
            <table className="w-full tabular-nums text-[0.95em] leading-tight">
              <thead>
                <tr className="text-slate-500">
                  <th className="text-left font-normal"> </th>
                  <th className="font-normal text-right">Mês</th>
                  <th className="font-normal text-right">Meta</th>
                </tr>
              </thead>
              <tbody>
                {b.linhas.map(l => {
                  const real = l.meta > 0 ? Math.round((l.mes / l.meta) * 100) : null;
                  const pct = real === null ? null : Math.min(100, real);
                  const corBarra = real === null ? '' : real >= 100 ? 'bg-emerald-500' : real >= 60 ? 'bg-amber-400' : 'bg-rose-400';
                  return (
                    <tr key={l.nome} className="border-t border-slate-100 align-middle">
                      <td className="py-[0.05em]">
                        {l.nome}
                        {pct !== null && <div className="h-[0.3em] w-full rounded-full bg-slate-100 mt-[0.15em]"><div className={`h-full rounded-full ${corBarra}`} style={{ width: `${pct}%` }} /></div>}
                      </td>
                      <td className="text-right">
                        {fmt(l.mes)}
                        {real !== null && <span className="ml-[0.3em] text-slate-400 text-[0.85em]">{real}%</span>}
                      </td>
                      <td className="text-right font-medium">{fmt(l.meta)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        ))}
      </div>
        </div>

        {/* Tarifas, próximas tarifas e maré: coluna exclusiva */}
        <section className="flex flex-col gap-[0.8em] md:min-h-0 md:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tarifasVisiveis(quadro.tarifas, hoje).map(g => (
            <div key={g.nome} className="rounded-xl border border-slate-200 overflow-hidden shrink-0">
              <div className="bg-teal-600 text-white text-center py-[0.3em] font-medium">{g.nome}</div>
              {(g.de || g.ate) && <div className="text-center text-slate-500 text-[0.8em] pt-[0.2em]">Vigência {g.de}{g.ate ? ` a ${g.ate}` : ''}</div>}
              <table className="w-full text-[0.9em] tabular-nums">
                <thead>
                  <tr className="text-slate-500">
                    <th className="text-left font-normal px-[0.5em] py-[0.2em]"> </th>
                    <th className="font-normal px-[0.4em] py-[0.2em] text-right">Cartão</th>
                    <th className="font-normal pl-[0.4em] pr-[0.8em] py-[0.2em] text-right">Pix</th>
                  </tr>
                </thead>
                <tbody>
                  {g.itens.map((it, i) => (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="px-[0.5em] py-[0.15em] text-slate-700">{it.nome}</td>
                      <td className="px-[0.4em] py-[0.15em] text-right font-medium">{it.cartao || '–'}</td>
                      <td className="pl-[0.4em] pr-[0.8em] py-[0.15em] text-right font-medium">{it.pix || '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          <CardProximasTarifas tarifas={quadro.tarifas} hoje={hoje} />
          <CardMare hoje={hoje} mes={mes} auto={grande} />
        </section>
      </div>

      <p className="text-center text-[0.7em] text-slate-400">
        Desenvolvido por <a href="https://h8publi.com.br" target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline">H8 Publi</a>
      </p>
    </div>
  );
}
