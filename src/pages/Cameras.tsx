import { useEffect, useRef, useState } from 'react';

// Monitoramento: duas câmeras estratégicas (links de visualização do UniFi Protect)
export const CAMERAS = [
  { nome: 'Câmera 1', url: 'https://monitor.ui.com/904a9fe6-de44-4d70-bc96-3d581573d041' },
  { nome: 'Câmera 2', url: 'https://monitor.ui.com/5d9dcf4a-41ad-4c7e-87bf-780deed3ecbc' },
];

// A página do UniFi desenha o vídeo no meio de uma tela branca com cabeçalho e rodapé. Como é de outro site, não dá
// para estilizar por dentro; então ela é renderizada num tamanho fixo (layout de desktop) e recortada só na área do vídeo.
const BASE_W = 980, BASE_H = 1457;                 // tamanho de renderização do iframe
const VID = { x: 38, y: 446, w: 930, h: 524 };      // posição/tamanho do vídeo dentro dessa página

export function CameraRecortada({ url, nome, interativa = false, className = '' }: { url: string; nome: string; interativa?: boolean; className?: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(0.2);
  useEffect(() => {
    const el = caixa.current; if (!el) return;
    const ro = new ResizeObserver(() => setEscala(el.clientWidth / VID.w));
    ro.observe(el); setEscala(el.clientWidth / VID.w);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={caixa} className={`relative overflow-hidden bg-black ${className}`} style={{ aspectRatio: `${VID.w} / ${VID.h}` }}>
      <iframe
        src={url} title={nome} tabIndex={interativa ? 0 : -1} allow="autoplay; fullscreen" allowFullScreen
        className={`absolute top-0 left-0 border-0 origin-top-left ${interativa ? '' : 'pointer-events-none'}`}
        style={{ width: BASE_W, height: BASE_H, transform: `scale(${escala}) translate(${-VID.x}px, ${-VID.y}px)` }}
      />
    </div>
  );
}

export function CamerasTv() {
  return (
    <div className="h-screen w-screen bg-black grid grid-cols-1 md:grid-cols-2 gap-1 p-1 content-center">
      {CAMERAS.map(c => <CameraRecortada key={c.url} url={c.url} nome={c.nome} interativa className="w-full" />)}
    </div>
  );
}
