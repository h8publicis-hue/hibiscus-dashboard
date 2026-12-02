import { CorNota, CORES_NOTA, Quadro } from '../hooks/useQuadro';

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
}

export function QuadroView({ quadro, mes, onDiaClick, grande }: Props) {
  const [ano, m] = mes.split('-').map(Number);
  const primeiro = new Date(ano, m - 1, 1).getDay();
  const total = new Date(ano, m, 0).getDate();
  const semanas = Math.ceil((primeiro + total) / 7);
  const hoje = hojeBRT();
  const base = grande ? 'clamp(11px, 1.05vw, 22px)' : '13px';

  return (
    <div className="bg-white text-slate-800 w-full h-full flex flex-col gap-[1em] p-[1em]" style={{ fontSize: base }}>
      <div className="grid gap-[1em] flex-1 min-h-0" style={{ gridTemplateColumns: 'minmax(0,3fr) minmax(0,1fr)' }}>
        {/* Calendário */}
        <section className="flex flex-col min-h-0">
          <div className="flex items-center justify-between gap-[1em] flex-wrap mb-[0.5em]">
            <h2 className="text-[1.5em] font-semibold">{nomeMes(mes)}</h2>
            <div className="flex items-center gap-[0.4em] flex-wrap text-[0.8em]">
              {CORES_NOTA.map(c => (
                <span key={c.id} className={`border rounded px-[0.6em] py-[0.1em] ${COR_NOTA_CLASSE[c.id]}`}>{c.label}</span>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-7 gap-[0.3em] mb-[0.3em]">
            {DIAS_SEM.map((d, i) => (
              <div key={d} className={`${COR_SEM[i]} text-white text-center rounded-full py-[0.2em] text-[0.85em]`}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-[0.3em] flex-1 min-h-0" style={{ gridTemplateRows: `repeat(${semanas}, minmax(0,1fr))` }}>
            {Array.from({ length: semanas * 7 }, (_, i) => {
              const dia = i - primeiro + 1;
              if (dia < 1 || dia > total) return <div key={i} className="rounded border border-slate-100 bg-slate-50/60" />;
              const data = `${mes}-${String(dia).padStart(2, '0')}`;
              const notas = quadro.dias[data] ?? [];
              const ehHoje = data === hoje;
              const Tag = onDiaClick ? 'button' : 'div';
              return (
                <Tag
                  key={i}
                  {...(onDiaClick ? { onClick: () => onDiaClick(data), type: 'button' as const } : {})}
                  className={`rounded border p-[0.3em] text-left flex flex-col gap-[0.2em] overflow-hidden min-h-0 ${ehHoje ? 'border-indigo-500 ring-2 ring-indigo-300' : 'border-slate-200'} ${onDiaClick ? 'hover:bg-indigo-50 cursor-pointer' : ''}`}
                >
                  <span className={`text-[0.85em] font-semibold leading-none ${ehHoje ? 'text-indigo-700' : 'text-slate-500'}`}>{dia}</span>
                  {notas.map(n => (
                    <span key={n.id} className={`border rounded px-[0.35em] py-[0.1em] text-[0.8em] leading-tight break-words ${COR_NOTA_CLASSE[n.cor] ?? COR_NOTA_CLASSE.neutro}`}>{n.texto}</span>
                  ))}
                </Tag>
              );
            })}
          </div>
        </section>

        {/* Tarifas */}
        <section className="flex flex-col gap-[0.8em] min-h-0 overflow-hidden">
          {quadro.tarifas.map(g => (
            <div key={g.nome} className="rounded-xl border border-slate-200 overflow-hidden">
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
        </section>
      </div>

      {/* Importante + KPIs */}
      <div className="grid gap-[1em]" style={{ gridTemplateColumns: 'minmax(0,1.2fr) minmax(0,1fr) minmax(0,1fr)' }}>
        <section className="rounded-xl border border-slate-200 p-[0.7em]">
          <h3 className="font-semibold text-orange-600 mb-[0.4em]">Importante</h3>
          {quadro.importante.length === 0
            ? <p className="text-slate-400">Nenhum aviso</p>
            : <ul className="space-y-[0.3em]">{quadro.importante.map(i => <li key={i.id} className="leading-snug">• {i.texto}</li>)}</ul>}
        </section>
        {quadro.kpis.slice(0, 2).map(b => (
          <section key={b.nome} className="rounded-xl border border-slate-200 p-[0.7em]">
            <h3 className="font-semibold text-indigo-800 mb-[0.4em]">KPI Vendas · {b.nome}</h3>
            <table className="w-full tabular-nums text-[0.9em]">
              <thead>
                <tr className="text-slate-500">
                  <th className="text-left font-normal"> </th>
                  <th className="font-normal text-right">Semanal</th>
                  <th className="font-normal text-right">Mês</th>
                  <th className="font-normal text-right">Meta</th>
                </tr>
              </thead>
              <tbody>
                {b.linhas.map(l => {
                  const pct = l.meta > 0 ? Math.min(100, Math.round((l.mes / l.meta) * 100)) : null;
                  return (
                    <tr key={l.nome} className="border-t border-slate-100 align-middle">
                      <td className="py-[0.15em]">{l.nome}</td>
                      <td className="text-right">{fmt(l.semanal)}</td>
                      <td className="text-right">
                        {fmt(l.mes)}
                        {pct !== null && <span className="ml-[0.3em] text-slate-400 text-[0.85em]">{pct}%</span>}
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
  );
}
