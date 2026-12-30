import { useEffect, useMemo, useRef, useState } from 'react';
import { useCameras, CameraRecortada } from './Cameras';
import { fetchGradeTv, fetchRevTv, ItemGrade, TelaTv, telaDoItem, parceirosDe, layoutDe } from '../hooks/useTvGrade';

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
  const CAMERAS = useCameras() ?? [];
  const comCameras = !!grade?.some(g => g.id === 'cameras' && g.ativo);
  // Etapas do rodízio: uma tela, ou duas lado a lado quando o item está marcado "dividir com a próxima"
  const telas = useMemo(() => {
    const ativas = (grade ?? []).filter(g => g.ativo && g.id !== 'cameras').map(g => ({ g, tela: telaDoItem(g)! })).filter(x => x.tela);
    const out: { id: string; segundos: number; zoom?: number; linhas: { h: number; partes: { tela: TelaTv; pct: number }[] }[] }[] = [];
    // Passo 1: forma os grupos na ordem da grade; a tela escolhida como parceira só aparece dentro do grupo
    const usada = new Set<number>();
    const grupos = new Map<number, number[]>(); // índice da tela principal → índices dos parceiros
    ativas.forEach(({ g }, i) => {
      if (usada.has(i)) return;
      const ids = parceirosDe(g);
      let parc = ids.map(id => ativas.findIndex((x, k) => k !== i && x.g.id === id)).filter(k => k >= 0 && !usada.has(k));
      if (!ids.length && g.junto && i + 1 < ativas.length && !usada.has(i + 1)) parc = [i + 1]; // grades antigas: a próxima
      parc = [...new Set(parc)];
      if (parc.length) { usada.add(i); parc.forEach(k => usada.add(k)); grupos.set(i, parc); }
    });
    // Passo 2: monta as etapas
    ativas.forEach(({ g, tela }, i) => {
      const parc = grupos.get(i);
      if (parc) {
        const idx = [i, ...parc];
        let c = 0;
        const linhas = layoutDe(g, idx.length).map(l => ({ h: l.h, partes: l.w.map(pct => ({ tela: ativas[idx[c++]].tela, pct })) }));
        out.push({ id: idx.map(k => ativas[k].g.id).join('+'), segundos: g.segundos, zoom: g.zoom, linhas });
      } else if (!usada.has(i)) out.push({ id: g.id, segundos: g.segundos, linhas: [{ h: 100, partes: [{ tela, pct: 100 }] }] });
    });
    return out;
  }, [grade]);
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
      {atual ? (
        <div key={atual.id + pos} className="absolute inset-0 flex flex-col">
          {atual.linhas.map((l, r) => (
            <div key={r} style={{ height: `${l.h}%` }} className="flex w-full">
              {l.partes.map((p, k) => {
                const dividida = atual.linhas.length > 1 || l.partes.length > 1;
                return <ParteTv key={p.tela.id} tela={p.tela} pct={p.pct} zoom={dividida ? atual.zoom : undefined} dividida={dividida} borda={`${k > 0 ? 'border-l-2 ' : ''}${r > 0 ? 'border-t-2 ' : ''}border-gray-900`} />;
              })}
            </div>
          ))}
        </div>
      ) : <div className="absolute inset-0 flex items-center justify-center text-white/60 text-sm">Ative outras telas na grade para o rodízio.</div>}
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
          {CAMERAS.map(c => <CameraRecortada key={c.nome + c.url} url={c.url} nome={c.nome} expira={c.expira} interativa className="w-full" />)}
        </div>
      )}
    </div>
  );
}

// Uma tela dentro da divisão: renderiza num tamanho "virtual" maior e reduz (como se fosse uma TV cheia)
const LARGURA_VIRTUAL = 1600;
const ALTURA_VIRTUAL = 900;
function ParteTv({ tela, pct, zoom, dividida, borda }: { tela: TelaTv; pct: number; zoom?: number; dividida: boolean; borda: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [tam, setTam] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setTam({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setTam({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const escala = !dividida ? 1 : zoom ? zoom / 100 : Math.min(1, (tam.w || LARGURA_VIRTUAL) / LARGURA_VIRTUAL, (tam.h || ALTURA_VIRTUAL) / ALTURA_VIRTUAL);
  return (
    <div ref={box} style={{ width: `${pct}%` }} className={`relative h-full overflow-hidden ${borda}`}>
      <iframe src={tela.src} title={tela.nome} allow="autoplay; fullscreen" className="border-0 absolute top-0 left-0"
        style={escala >= 1 || !tam.w ? { width: '100%', height: '100%' }
          : { width: tam.w / escala, height: tam.h / escala, transform: `scale(${escala})`, transformOrigin: '0 0' }} />
    </div>
  );
}
