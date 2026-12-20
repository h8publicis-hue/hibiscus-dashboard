// Monitoramento: duas câmeras estratégicas lado a lado (links de visualização do UniFi Protect)
export const CAMERAS = [
  { nome: 'Câmera 1', url: 'https://monitor.ui.com/904a9fe6-de44-4d70-bc96-3d581573d041' },
  { nome: 'Câmera 2', url: 'https://monitor.ui.com/5d9dcf4a-41ad-4c7e-87bf-780deed3ecbc' },
];

export function CamerasTv() {
  return (
    <div className="h-screen w-screen bg-black grid grid-cols-1 md:grid-cols-2 gap-1 p-1">
      {CAMERAS.map(c => (
        <iframe key={c.url} src={c.url} title={c.nome} allow="autoplay; fullscreen" allowFullScreen className="w-full h-full min-h-0 border-0 rounded bg-slate-900" />
      ))}
    </div>
  );
}
