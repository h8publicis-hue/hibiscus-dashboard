import { useEffect, useRef, useState } from 'react';

// Monitoramento: duas câmeras estratégicas (links de visualização do UniFi Protect)
// `expira`: validade do link de compartilhamento (aparece no rodapé da página do UniFi), se houver. Ao trocar o link, atualize aqui.
// Links padrão (usados enquanto nada foi salvo em Configurações → Câmeras)
export const CAMERAS_PADRAO: { nome: string; url: string; expira?: string }[] = [
  { nome: 'Portaria', url: 'https://monitor.ui.com/57dd29c3-4f1f-4893-a8a6-bff50cdbcca2' },
  { nome: 'Recepção Beach', url: 'https://monitor.ui.com/a9b77b71-8dbc-41e4-8c67-ed9b37ef3cab' },
  // Vagas livres: para usar, preencha o nome e o link de compartilhamento do UniFi
  { nome: 'Câmera 3', url: '' },
  { nome: 'Câmera 4', url: '' },
];

export type CameraCfg = { nome: string; url: string; expira?: string };

// Câmeras salvas em Configurações; sem nada salvo, usa as padrão. `null` = ainda carregando
export function useCameras(): CameraCfg[] | null {
  const [lista, setLista] = useState<CameraCfg[] | null>(null);
  useEffect(() => {
    fetch('/api/goals?type=cameras', { cache: 'no-store' }).then(r => r.json())
      .then(d => setLista(Array.isArray(d.cameras) && d.cameras.length ? d.cameras : CAMERAS_PADRAO))
      .catch(() => setLista(CAMERAS_PADRAO));
  }, []);
  return lista;
}

export async function saveCameras(cameras: CameraCfg[]): Promise<boolean> {
  try {
    const r = await fetch('/api/goals', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'cameras', cameras }) });
    return r.ok;
  } catch { return false; }
}

// Aviso de validade do link: vencido ou vencendo em menos de 48 h
function avisoValidade(expira?: string): string | null {
  if (!expira) return null;
  const ms = new Date(expira).getTime() - Date.now();
  if (ms <= 0) return 'Link vencido: peça um novo ao TI';
  if (ms < 48 * 3600_000) return `Link vence em ${ms < 3600_000 ? Math.ceil(ms / 60000) + ' min' : Math.floor(ms / 3600_000) + ' h'}`;
  return null;
}
const RELOAD_MS = 10 * 60_000; // reconecta a cada 10 min (recupera de "link em uso" ou queda sem precisar mexer na TV)

// A página do UniFi desenha o vídeo no meio de uma tela branca com cabeçalho e rodapé. Como é de outro site, não dá
// para estilizar por dentro; então ela é renderizada num tamanho fixo (layout de desktop) e recortada só na área do vídeo.
const BASE_W = 980, BASE_H = 1457;                 // tamanho de renderização do iframe
const VID = { x: 38, y: 446, w: 930, h: 524 };      // posição/tamanho do vídeo dentro dessa página

export function CameraRecortada({ url, nome, expira, interativa = false, className = '' }: { url: string; nome: string; expira?: string; interativa?: boolean; className?: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(0.2);
  const [rodada, setRodada] = useState(0);
  const [agora, setAgora] = useState(new Date());
  useEffect(() => {
    const r = setInterval(() => setRodada(n => n + 1), RELOAD_MS);
    const t = setInterval(() => setAgora(new Date()), 15_000);
    return () => { clearInterval(r); clearInterval(t); };
  }, []);
  const aviso = avisoValidade(expira);
  const hora = agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  useEffect(() => {
    const el = caixa.current; if (!el) return;
    const ro = new ResizeObserver(() => setEscala(el.clientWidth / VID.w));
    ro.observe(el); setEscala(el.clientWidth / VID.w);
    return () => ro.disconnect();
  }, []);
  if (!url) {
    return (
      <div className={`flex items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400 ${className}`} style={{ aspectRatio: `${VID.w} / ${VID.h}` }}>
        {nome} · livre
      </div>
    );
  }
  return (
    <div ref={caixa} className={`relative overflow-hidden rounded-xl bg-white ${className}`} style={{ aspectRatio: `${VID.w} / ${VID.h}` }}>
      <iframe
        key={rodada} src={url} title={nome} tabIndex={interativa ? 0 : -1} allow="autoplay; fullscreen" allowFullScreen
        className={`absolute top-0 left-0 border-0 origin-top-left ${interativa ? '' : 'pointer-events-none'}`}
        style={{ width: BASE_W, height: BASE_H, transform: `scale(${escala}) translate(${-VID.x}px, ${-VID.y}px)` }}
      />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-black/55 px-2 py-0.5 text-[11px] leading-tight text-white pointer-events-none">
        <span className="font-medium truncate">{nome}</span>
        <span className="tabular-nums shrink-0">{hora}</span>
      </div>
      {aviso && <div className="absolute inset-x-0 top-0 bg-amber-500 px-2 py-0.5 text-center text-[11px] font-semibold text-black pointer-events-none">{aviso}</div>}
    </div>
  );
}

export function CamerasTv() {
  const CAMERAS = useCameras();
  if (!CAMERAS) return <div className="h-screen w-screen bg-white" />;
  return (
    <div className="h-screen w-screen bg-white grid grid-cols-1 md:grid-cols-2 gap-1 p-1 content-center">
      {CAMERAS.map(c => <CameraRecortada key={c.nome + c.url} url={c.url} nome={c.nome} expira={c.expira} interativa className="w-full" />)}
    </div>
  );
}
