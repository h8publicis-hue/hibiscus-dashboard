// PRÉVIA (não publicada): box "Day use no mercado" — concorrentes vs. Hibiscus e Mar e Cia.
import { useState } from 'react';
import { TARIFARIO_2026_2027 } from '../data/tarifario2027';
import { tarifasVisiveis, casaDaTarifa, useQuadro, MERCADO_PADRAO } from '../hooks/useQuadro';

const num = (s: string) => Number(String(s).replace(/\./g, '').replace(',', '.')) || 0;

export function BoxMercado({ iniciarAberto = false }: { iniciarAberto?: boolean }) {
  const [aberto, setAberto] = useState(iniciarAberto);
  const { quadro } = useQuadro(60_000);
  const mercado = quadro.mercado ?? MERCADO_PADRAO;
  const CONCORRENTES = mercado.concorrentes.map(c => ({ nome: c.nome, valor: num(c.valor) })).filter(c => c.valor > 0);
  const ATUALIZADO = mercado.atualizadoEm;
  const hoje = new Date().toISOString().slice(0, 10);
  const dia = (casa: 'hbc' | 'hmec') => {
    for (const base of [quadro.tarifas, TARIFARIO_2026_2027]) {
      const v = num(tarifasVisiveis(base, hoje).find(g => casaDaTarifa(g) === casa)?.itens.find(i => /day use/i.test(i.nome))?.cartao ?? '0');
      if (v > 0) return v;
    }
    return 0;
  };
  const hbc = dia('hbc'), hmec = dia('hmec');

  const lista = [
    ...CONCORRENTES.map(c => ({ ...c, tipo: 'c' as const })),
    { nome: 'Hibiscus Beach Club', valor: hbc, tipo: 'hbc' as const },
    { nome: 'Mar e Cia', valor: hmec, tipo: 'hmec' as const },
  ].filter(x => x.valor > 0).sort((a, b) => b.valor - a.valor);
  const max = Math.max(...lista.map(x => x.valor));
  const media = CONCORRENTES.length ? CONCORRENTES.reduce((t, c) => t + c.valor, 0) / CONCORRENTES.length : 0;
  const pos = lista.findIndex(x => x.tipo === 'hbc') + 1;
  const dif = media > 0 ? Math.round(((hbc - media) / media) * 100) : 0;

  const Resumo = ({ rotulo, valor, sub, destaque }: { rotulo: string; valor: string; sub: string; destaque?: boolean }) => (
    <div className={`rounded-lg px-2 py-1 min-w-0 ${destaque ? 'bg-amber-50 text-amber-800' : 'bg-slate-50 text-slate-800'}`}>
      <p className="text-[9px] opacity-70 truncate">{rotulo}</p>
      <p className="text-[15px] font-semibold tabular-nums leading-tight">{valor}</p>
      <p className="text-[9px] opacity-70 truncate">{sub}</p>
    </div>
  );

  // recolhido: top 3 + Hibiscus + Mar e Cia (sem repetir)
  const resumida = lista.filter((x, i) => i < 3 || x.tipo !== 'c');
  const visiveis = aberto ? lista : resumida;

  return (
      <div className="w-full rounded-xl bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 p-3 shadow-sm">
        <div className="flex items-baseline justify-between mb-2">
          <h2 className="text-xs font-semibold text-slate-800">Day use no mercado</h2>
          <span className="text-[9px] text-slate-400">atualizado {ATUALIZADO}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 mb-2">
          <Resumo rotulo="Hibiscus" valor={`${pos}º`} sub={`de ${lista.length}`} />
          <Resumo rotulo="Média mercado" valor={`R$ ${Math.round(media)}`} sub={`${CONCORRENTES.length} praias`} />
          <Resumo rotulo="vs média" valor={`${dif > 0 ? '+' : ''}${dif}%`} sub={`R$ ${hbc} vs R$ ${Math.round(media)}`} destaque />
        </div>
        <div className="flex flex-col gap-px">
          {visiveis.map(x => {
            const cor = x.tipo === 'hbc' ? 'bg-blue-700' : x.tipo === 'hmec' ? 'bg-green-700' : 'bg-slate-400';
            const caixa = x.tipo === 'hbc' ? 'bg-blue-50 text-blue-800 font-medium' : x.tipo === 'hmec' ? 'bg-green-50 text-green-800 font-medium' : 'text-slate-700';
            return (
              <div key={x.nome} className={`grid grid-cols-[7.5rem_1fr_1.75rem] items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] ${caixa}`}>
                <span className="truncate">{x.nome}</span>
                <div className="h-1.5 rounded bg-slate-100"><div className={`h-1.5 rounded ${cor}`} style={{ width: `${(x.valor / max) * 100}%` }} /></div>
                <span className="text-right font-medium tabular-nums">{x.valor}</span>
              </div>
            );
          })}
        </div>
        <button onClick={() => setAberto(a => !a)} className="mt-1 w-full text-center text-[10px] text-blue-700 hover:underline">
          {aberto ? 'Mostrar menos' : `Ver todos (${lista.length})`}
        </button>
      </div>
  );
}

export function Mercado() {
  return (
    <div className="overflow-y-auto p-4 pb-24 flex justify-center">
      <div className="w-full max-w-md self-start"><BoxMercado iniciarAberto /></div>
    </div>
  );
}
