import { useState } from 'react';
import { HelpCircle, X, Check } from 'lucide-react';
import { useLocation } from 'react-router-dom';

const MAX = 300;
const CHAVE_CONTATO = 'hibiscus_ajuda_contato';

// Botão flutuante "Precisa de ajuda?" — o pedido fica salvo e aparece em Configurações
export default function AjudaFlutuante({ compacto = false }: { compacto?: boolean }) {
  const { pathname } = useLocation();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [contato, setContato] = useState(() => localStorage.getItem(CHAVE_CONTATO) ?? '');
  const [estado, setEstado] = useState<'idle' | 'enviando' | 'ok' | 'erro'>('idle');

  const fechar = () => { setAberto(false); if (estado === 'ok') { setEstado('idle'); setTexto(''); } };

  const enviar = async () => {
    if (!texto.trim() || estado === 'enviando') return;
    setEstado('enviando');
    localStorage.setItem(CHAVE_CONTATO, contato);
    try {
      const r = await fetch('/api/goals', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'ajuda', texto, contato, pagina: pathname }),
      });
      setEstado(r.ok ? 'ok' : 'erro');
    } catch { setEstado('erro'); }
  };

  return (
    <div className={`fixed right-4 ${compacto ? 'bottom-4' : 'bottom-[72px] lg:bottom-12'} z-50 flex flex-col items-end gap-3`}>
      {aberto && (
        <div className="w-[min(340px,calc(100vw-2rem))] rounded-2xl bg-white dark:bg-gray-800 shadow-2xl border border-gray-100 dark:border-gray-700 p-5">
          <div className="flex items-start justify-between mb-2">
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Precisa de ajuda?</h2>
            <button onClick={fechar} aria-label="Fechar" className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
          </div>
          {estado === 'ok' ? (
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <span className="w-10 h-10 rounded-full bg-green-100 text-green-600 flex items-center justify-center"><Check size={20} /></span>
              <p className="text-sm text-gray-600 dark:text-gray-300">Recebemos seu pedido. Em breve alguém retorna.</p>
            </div>
          ) : (
            <>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">Conte em poucas palavras o que aconteceu.</p>
              <textarea
                value={texto} maxLength={MAX} rows={3} autoFocus
                onChange={e => { setTexto(e.target.value); if (estado === 'erro') setEstado('idle'); }}
                placeholder="Ex.: não acho onde mudar a foto de capa"
                className="w-full resize-none rounded-xl border border-gray-200 dark:border-gray-600 bg-transparent px-3 py-2 text-sm text-gray-800 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-300/40"
              />
              <input
                value={contato} maxLength={80} onChange={e => setContato(e.target.value)}
                placeholder="Seu nome ou e-mail (opcional)"
                className="mt-2 w-full rounded-xl border border-gray-200 dark:border-gray-600 bg-transparent px-3 py-2 text-sm text-gray-800 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:border-amber-400"
              />
              <div className="flex items-center justify-between mt-3">
                <span className="text-xs text-gray-400 tabular-nums">{texto.length}/{MAX}</span>
                <button
                  onClick={enviar} disabled={!texto.trim() || estado === 'enviando'}
                  className="px-4 py-2 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-semibold disabled:bg-gray-300 dark:disabled:bg-gray-600 disabled:text-gray-500 transition-colors">
                  {estado === 'enviando' ? 'Enviando…' : 'Enviar'}
                </button>
              </div>
              <button onClick={() => { setAberto(false); window.dispatchEvent(new Event('hibiscus:tour')); }}
                className="mt-3 text-xs font-semibold text-gray-500 hover:text-gray-800 dark:hover:text-white underline">
                Fazer o tour pela plataforma
              </button>
              {estado === 'erro' && <p className="text-xs text-red-500 mt-2">Não foi possível enviar. Tente de novo.</p>}
            </>
          )}
        </div>
      )}
      <button
        onClick={() => (aberto ? fechar() : setAberto(true))}
        aria-label={aberto ? 'Fechar ajuda' : 'Precisa de ajuda?'}
        className="w-12 h-12 rounded-full bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow-lg flex items-center justify-center hover:scale-105 transition-transform">
        {aberto ? <X size={22} /> : <HelpCircle size={22} />}
      </button>
    </div>
  );
}
