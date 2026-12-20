import { useEffect, useState } from 'react';
import { Video, X } from 'lucide-react';
import { CAMERAS } from '../pages/Cameras';

// Miniaturas ao vivo das câmeras na lateral; ao clicar, a câmera abre grande no meio da tela
export function CamerasSidebar({ expandido }: { expandido: boolean }) {
  const [aberta, setAberta] = useState<number | null>(null);
  useEffect(() => {
    if (aberta === null) return;
    const fecha = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberta(null); };
    window.addEventListener('keydown', fecha);
    return () => window.removeEventListener('keydown', fecha);
  }, [aberta]);

  return (
    <>
      {expandido ? (
        <div className="flex flex-col gap-2 border-t border-gray-100 dark:border-gray-700 pt-2 mt-2">
          <span className="px-1 text-[11px] text-gray-400 flex items-center gap-1"><Video size={12} /> Câmeras</span>
          {CAMERAS.map((c, i) => (
            <button key={c.url} onClick={() => setAberta(i)} title={`Ampliar ${c.nome}`} className="relative w-full aspect-video overflow-hidden rounded-lg border border-gray-200 dark:border-gray-600 bg-slate-900 hover:ring-2 hover:ring-emerald-400 transition">
              {aberta === null && <iframe src={c.url} title={c.nome} tabIndex={-1} allow="autoplay" className="absolute top-0 left-0 border-0 pointer-events-none origin-top-left" style={{ width: '800px', height: '450px', transform: 'scale(0.2)' }} />}
              <span className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-[10px] px-1 text-left">{c.nome}</span>
            </button>
          ))}
        </div>
      ) : (
        <button onClick={() => setAberta(0)} title="Ver câmeras" className="flex justify-center py-2.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700">
          <Video size={18} />
        </button>
      )}

      {aberta !== null && (
        <div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-6" onClick={() => setAberta(null)}>
          <div className="w-full max-w-5xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2 text-white">
              <div className="flex gap-2">
                {CAMERAS.map((c, i) => (
                  <button key={c.url} onClick={() => setAberta(i)} className={`px-3 py-1 rounded-full text-sm ${i === aberta ? 'bg-white text-gray-900' : 'bg-white/20 hover:bg-white/30'}`}>{c.nome}</button>
                ))}
              </div>
              <button onClick={() => setAberta(null)} aria-label="Fechar" className="p-1 rounded hover:bg-white/20"><X size={22} /></button>
            </div>
            <div className="aspect-video w-full rounded-xl overflow-hidden bg-black">
              <iframe key={aberta} src={CAMERAS[aberta].url} title={CAMERAS[aberta].nome} allow="autoplay; fullscreen" allowFullScreen className="w-full h-full border-0" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
