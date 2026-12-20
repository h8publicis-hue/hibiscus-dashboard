import { useEffect, useMemo, useState } from 'react';
import { CAMERAS, CameraRecortada } from './Cameras';
import { fetchGradeTv, fetchRevTv, ItemGrade, TELAS_TV } from '../hooks/useTvGrade';

// Player do Modo TV: alterna as telas ativas da grade, cada uma pelo tempo configurado
export function TvGrade({ onExit }: { onExit?: () => void }) {
  const [grade, setGrade] = useState<ItemGrade[] | null>(null);
  const [pos, setPos] = useState(0);

  // Carrega e atualiza a configuração a cada 5 min (mudanças entram sem mexer na TV)
  useEffect(() => {
    let off = false;
    const load = () => fetchGradeTv().then(g => { if (!off) setGrade(g); });
    load();
    const id = setInterval(load, 5 * 60_000);
    return () => { off = true; clearInterval(id); };
  }, []);

  // A cada 30s confere a revisão; se mudou (grade salva / "Atualizar TVs agora"), recarrega a página
  useEffect(() => {
    if (onExit) return; // dentro do dashboard (prévia) não recarrega
    let rev0: number | null | undefined;
    const id = setInterval(async () => {
      const r = await fetchRevTv();
      if (r === null) return;
      if (rev0 === undefined) { rev0 = r; return; }
      if (r !== rev0) window.location.reload();
    }, 30_000);
    fetchRevTv().then(r => { if (rev0 === undefined && r !== null) rev0 = r; });
    return () => clearInterval(id);
  }, [onExit]);

  // "Câmeras" não entra no rodízio: quando ativa, vira uma faixa fixa à direita durante todo o Modo TV
  const comCameras = !!grade?.some(g => g.id === 'cameras' && g.ativo);
  const telas = useMemo(
    () => (grade ?? []).filter(g => g.ativo && g.id !== 'cameras').map(g => ({ ...g, tela: TELAS_TV.find(t => t.id === g.id)! })).filter(g => g.tela),
    [grade],
  );
  const chave = telas.map(t => `${t.id}:${t.segundos}`).join('|');
  const atual = telas.length ? telas[pos % telas.length] : null;

  useEffect(() => {
    if (!atual || telas.length < 2) return;
    const id = setTimeout(() => setPos(p => (p + 1) % telas.length), atual.segundos * 1000);
    return () => clearTimeout(id);
  }, [pos, chave]); // eslint-disable-line react-hooks/exhaustive-deps

  // Recarrega a página a cada 30 min (evita aba travada e pega versões novas)
  useEffect(() => {
    if (onExit) return;
    const id = setTimeout(() => window.location.reload(), 30 * 60_000);
    return () => clearTimeout(id);
  }, [onExit]);

  if (!grade) return <div className="min-h-screen bg-gray-900" />;
  if (!atual && !comCameras) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center text-sm">
        Nenhuma tela ativa na grade. Ative telas em Configurações → Modo TV.
      </div>
    );
  }
  return (
    <div className="fixed inset-0 bg-gray-900 flex">
      <div className="relative flex-1 min-w-0">
      {atual ? <iframe key={atual.id + pos} src={atual.tela.src} title={atual.tela.nome} allow="autoplay; fullscreen" className="absolute inset-0 w-full h-full border-0" />
        : <div className="absolute inset-0 flex items-center justify-center text-white/60 text-sm">Ative outras telas na grade para o rodízio.</div>}
      {onExit && (
        <button onClick={onExit} title="Sair do Modo TV"
          className="absolute top-2 right-2 z-20 px-2.5 py-1 rounded-lg bg-black/70 text-white text-xs opacity-0 hover:opacity-100 focus:opacity-100 transition-opacity">
          ✕ Sair do Modo TV
        </button>
      )}
      {atual && telas.length > 1 && (
        <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/20 z-10 pointer-events-none">
          <div key={`${atual.id}-${pos}`} className="h-full bg-emerald-500 kds-progress-bar" style={{ animationDuration: `${atual.segundos * 1000}ms` }} />
        </div>
      )}
      </div>
      {comCameras && (
        <div className="w-[23vw] shrink-0 bg-white flex flex-col justify-center gap-2 p-2">
          {CAMERAS.map(c => <CameraRecortada key={c.url} url={c.url} nome={c.nome} expira={c.expira} interativa className="w-full" />)}
        </div>
      )}
    </div>
  );
}
