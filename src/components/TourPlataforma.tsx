import { useEffect, useLayoutEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Info, Users, ClipboardList as Lista, Bell as Sino, Map as Mapa, LayoutDashboard, Smile, Activity, Map, Bell, FileText, Monitor, UtensilsCrossed, ClipboardList, Settings } from 'lucide-react';

const CHAVE = 'hibiscus_tour_v1';

type Passo = { to: string; icon: any; titulo: string; texto: string };

// Tours das telas públicas (sem menu lateral): cartão centralizado, só abre pelo botão
const TOURS_PUBLICOS: Record<string, Passo[]> = {
  '/entrada': [
    { to: '', icon: Info,  titulo: 'Controle de Ocupação', texto: 'Aqui você informa a ocupação do dia. Os números alimentam a Visão Geral e as TVs.' },
    { to: '', icon: Lista, titulo: 'Reservas', texto: 'Use os botões de reservas para ver as do dia, as próximas datas e cadastrar uma nova reserva.' },
    { to: '', icon: Info,  titulo: 'Precisa de ajuda?', texto: 'O botão no canto da tela envia sua dúvida para a equipe. Para rever este tour, abra-o e clique em "Fazer o tour".' },
  ],
  '/portaria': [
    { to: '', icon: Info, titulo: 'Controle de Portaria', texto: 'Registre aqui o movimento da portaria. Os números alimentam o Fluxo do dashboard.' },
    { to: '', icon: Info, titulo: 'Precisa de ajuda?', texto: 'O botão no canto da tela envia sua dúvida para a equipe. Para rever este tour, abra-o e clique em "Fazer o tour".' },
  ],
  '/rh': [
    { to: '', icon: Users, titulo: 'Equipe', texto: 'Cadastro e consulta da equipe. Para remover alguém, o sistema pede uma confirmação antes.' },
    { to: '', icon: Info,  titulo: 'Precisa de ajuda?', texto: 'O botão no canto da tela envia sua dúvida para a equipe. Para rever este tour, abra-o e clique em "Fazer o tour".' },
  ],
  '/lider': [
    { to: '', icon: Users,  titulo: 'App do Líder', texto: 'Tudo o que o líder precisa do turno, organizado em abas.' },
    { to: '', icon: Lista,  titulo: 'Escala', texto: 'Veja a escala de hoje e de amanhã e a escala do mês.' },
    { to: '', icon: Sino,   titulo: 'Chamadas e notificações', texto: 'Acompanhe as chamadas de hoje e as notificações pendentes.' },
    { to: '', icon: Mapa,   titulo: 'Mesas e áreas Beach', texto: 'Ocupe e libere mesas e áreas, inclusive várias mesas de uma vez.' },
    { to: '', icon: Info,   titulo: 'Precisa de ajuda?', texto: 'O botão no canto da tela envia sua dúvida para a equipe. Para rever este tour, abra-o e clique em "Fazer o tour".' },
  ],
  '/garcom': [
    { to: '', icon: Info, titulo: 'Mapa Beach', texto: 'Digite o PIN para entrar. Depois é só tocar numa mesa do mapa.' },
    { to: '', icon: Mapa, titulo: 'Ocupar e liberar', texto: 'Ao tocar numa mesa você informa quantos clientes estão nela, ou libera a mesa quando eles saírem.' },
    { to: '', icon: Info, titulo: 'Precisa de ajuda?', texto: 'O botão no canto da tela envia sua dúvida para a equipe. Para rever este tour, abra-o e clique em "Fazer o tour".' },
  ],
};

const PASSOS_DASH: Passo[] = [
  { to: '/',               icon: LayoutDashboard, titulo: 'Visão Geral',    texto: 'O resumo do dia numa tela só: faturamento, ocupação, metas e os números que mais importam para a operação.' },
  { to: '/satisfacao',     icon: Smile,           titulo: 'Survey',         texto: 'Notas e comentários dos clientes (NPS e avaliações), com alertas quando algo precisa de atenção.' },
  { to: '/fluxo',          icon: Activity,        titulo: 'Fluxo',          texto: 'Movimento de entrada e saída de pessoas ao longo do dia.' },
  { to: '/mapa-ocupacao',  icon: Map,             titulo: 'Mapa Beach',     texto: 'O mapa do beach club com o que está ocupado e o que está livre, em tempo real.' },
  { to: '/chamadas',       icon: Bell,            titulo: 'Chamadas',       texto: 'Pedidos de atendimento feitos pelos clientes nas mesas e o tempo de resposta.' },
  { to: '/relatorio',      icon: FileText,        titulo: 'Fechamento',     texto: 'O relatório de fechamento do dia, pronto para conferir e compartilhar.' },
  { to: '/cozinha',        icon: Monitor,         titulo: 'Painel Cozinha', texto: 'A tela da cozinha com os pedidos em andamento.' },
  { to: '/refeicao/admin', icon: UtensilsCrossed, titulo: 'Refeitório',     texto: 'Controle das refeições da equipe.' },
  { to: '/quadro',         icon: ClipboardList,   titulo: 'Quadro',         texto: 'O quadro do dia (agenda, tarifas e maré) que também vai para as TVs.' },
  { to: '/configuracoes',  icon: Settings,        titulo: 'Configurações',  texto: 'Senhas, grade do Modo TV, links de acesso e pedidos de ajuda. Para rever este tour, use o botão de ajuda no canto da tela.' },
];

// Tour guiado: destaca cada item do menu lateral. Abre sozinho na primeira visita
export default function TourPlataforma() {
  const { pathname } = useLocation();
  const publico = TOURS_PUBLICOS[pathname.replace(/\/$/, '')];
  const PASSOS = publico ?? PASSOS_DASH;
  const [passo, setPasso] = useState<number | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (!publico && !localStorage.getItem(CHAVE) && window.innerWidth >= 1024 && !window.location.search.includes('kiosk')) setPasso(0);
    const abrir = () => setPasso(0);
    window.addEventListener('hibiscus:tour', abrir);
    return () => window.removeEventListener('hibiscus:tour', abrir);
  }, []);

  useLayoutEffect(() => {
    if (passo === null) return;
    const medir = () => {
      const el = PASSOS[passo].to ? document.querySelector(`[data-tour="${PASSOS[passo].to}"]`) : null;
      setRect(el ? el.getBoundingClientRect() : null);
    };
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [passo, pathname]);

  if (passo === null) return null;
  const p = PASSOS[passo];
  const Icon = p.icon;
  const ultimo = passo === PASSOS.length - 1;
  const fechar = () => { localStorage.setItem(CHAVE, 'ok'); setPasso(null); };

  if (!p) return null;
  const top = rect ? Math.min(Math.max(rect.top + rect.height / 2 - 60, 12), window.innerHeight - 340) : Math.max(24, window.innerHeight / 2 - 150);
  const left = rect ? rect.right + 16 : Math.max(16, (window.innerWidth - 340) / 2);

  return (
    <div className="fixed inset-0 z-[100]">
      {rect ? (
        <div className="absolute rounded-lg pointer-events-none transition-all duration-200"
          style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8,
                   boxShadow: '0 0 0 9999px rgba(15,23,28,0.55)', outline: '2px solid #e0a83a' }} />
      ) : <div className="absolute inset-0 bg-black/55" />}
      <div role="dialog" aria-label={`Tour: ${p.titulo}`}
        className="absolute w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-gray-800 shadow-2xl p-5"
        style={{ top, left }}>
        <div className="flex items-start justify-between mb-3">
          <span className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-gray-800 dark:text-gray-100"><Icon size={20} /></span>
          <span className="text-xs text-gray-400 tabular-nums">{passo + 1} de {PASSOS.length}</span>
        </div>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">{p.titulo}</h2>
        <p className="text-sm text-gray-500 dark:text-gray-300 mt-1 leading-relaxed">{p.texto}</p>
        <div className="flex gap-1.5 mt-4">
          {PASSOS.map((_, i) => (
            <span key={i} className={`h-1.5 rounded-full transition-all ${i === passo ? 'w-7 bg-amber-400' : 'w-1.5 bg-gray-200 dark:bg-gray-600'}`} />
          ))}
        </div>
        <div className="flex items-center justify-between mt-5">
          <button onClick={fechar} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-600 text-sm font-semibold text-gray-700 dark:text-gray-200">
            {ultimo ? 'Fechar' : 'Pular tour'}
          </button>
          <div className="flex gap-2">
            {passo > 0 && (
              <button onClick={() => setPasso(passo - 1)} className="px-3 py-2 rounded-xl text-sm font-semibold text-gray-500 hover:text-gray-800 dark:hover:text-white">Voltar</button>
            )}
            <button onClick={() => (ultimo ? fechar() : setPasso(passo + 1))}
              className="flex items-center gap-1 px-4 py-2 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-sm font-semibold">
              {ultimo ? 'Concluir' : 'Próximo'} {!ultimo && <ChevronRight size={16} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
