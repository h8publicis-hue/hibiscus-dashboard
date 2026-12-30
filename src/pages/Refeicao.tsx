import { useState, useEffect, useRef, useCallback } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { CheckCircle, XCircle, AlertCircle, UtensilsCrossed } from 'lucide-react';
import { Pessoa, TipoRefeicao } from '../types';

const TIPOS: { key: TipoRefeicao; label: string; emoji: string }[] = [
  { key: 'cafe',   label: 'Café',   emoji: '☕' },
  { key: 'almoco', label: 'Almoço', emoji: '🍽️' },
  { key: 'jantar', label: 'Jantar', emoji: '🌙' },
  { key: 'lanche', label: 'Lanche', emoji: '🥪' },
];

// Janelas de horário (HH:MM)
const JANELAS: { key: TipoRefeicao; label: string; inicio: string; fim: string; emoji: string }[] = [
  { key: 'cafe',   label: 'Café da Manhã', inicio: '08:30', fim: '09:40', emoji: '☕' },
  { key: 'almoco', label: 'Almoço',        inicio: '11:00', fim: '15:00', emoji: '🍽️' },
];

function horaEmMinutos(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function detectarJanelaAtual(): TipoRefeicao | null {
  const agora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Recife' });
  const min   = horaEmMinutos(agora);
  for (const j of JANELAS) {
    if (min >= horaEmMinutos(j.inicio) && min <= horaEmMinutos(j.fim)) return j.key;
  }
  return null;
}

type FeedbackState =
  | { kind: 'idle' }
  | { kind: 'scanning' }
  | { kind: 'loading' }
  | { kind: 'sucesso';       pessoa: Pessoa; hora: string }
  | { kind: 'duplicada';     nome: string;  horaAnterior: string; tipo: string }
  | { kind: 'nao_permitida'; nome: string;  permitidas: string[] }
  | { kind: 'invalido' }
  | { kind: 'instabilidade' };

export function Refeicao() {
  const [tipo, setTipo]       = useState<TipoRefeicao>(() => detectarJanelaAtual() ?? 'almoco');
  const [fb, setFb]           = useState<FeedbackState>({ kind: 'idle' });
  const scannerRef            = useRef<Html5Qrcode | null>(null);
  const scanningRef           = useRef(false);
  const tipoRef               = useRef<TipoRefeicao>('almoco');

  // Buffer para leitor físico (USB/Bluetooth) — digita rápido + Enter
  const kbBuffer  = useRef('');
  const kbTimer   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fbRef     = useRef<FeedbackState>({ kind: 'idle' });

  useEffect(() => { tipoRef.current = tipo; }, [tipo]);
  useEffect(() => { fbRef.current = fb; }, [fb]);

  const stopScanner = useCallback(async () => {
    if (scannerRef.current) {
      try { await scannerRef.current.stop(); } catch { /* ignore */ }
      scannerRef.current = null;
    }
    scanningRef.current = false;
  }, []);

  const startScanner = useCallback(async () => {
    if (scanningRef.current) return;
    scanningRef.current = true;
    setFb({ kind: 'scanning' });

    await new Promise(r => setTimeout(r, 100));

    const el = document.getElementById('qr-reader');
    if (!el) { scanningRef.current = false; return; }

    const qr = new Html5Qrcode('qr-reader');
    scannerRef.current = qr;

    try {
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 260, height: 260 } },
        async (decodedText) => {
          if (!scanningRef.current) return;
          scanningRef.current = false;
          setFb({ kind: 'loading' });

          try { await qr.stop(); } catch { /* ignore */ }
          scannerRef.current = null;

          await processarQR(decodedText.trim(), tipoRef.current);
        },
        () => { /* erros de leitura ignorados */ },
      );
    } catch {
      scanningRef.current = false;
      setFb({ kind: 'idle' });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const processarQR = async (qr: string, tipoRefeicao: TipoRefeicao) => {
    try {
      const lookupRes = await fetch(`/api/refeicoes?action=lookup&qr=${encodeURIComponent(qr)}`);
      if (!lookupRes.ok) throw new Error('instabilidade');
      const lookup    = await lookupRes.json();

      if (!lookup.found || !lookup.pessoa?.ativo) {
        setFb({ kind: 'invalido' });
        setTimeout(() => voltarAoScanner(), 3000);
        return;
      }

      const pessoa: Pessoa = lookup.pessoa;
      const regRes = await fetch('/api/refeicoes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pessoaId:       pessoa.id,
          nome:           pessoa.nome,
          categoria:      pessoa.categoria,
          empresa:        pessoa.empresa,
          tipoRefeicao,
          origemRegistro: 'QRCode',
        }),
      });
      if (!regRes.ok) throw new Error('instabilidade');
      const reg = await regRes.json();

      if (reg.status === 'nao_permitida') {
        const permitidasLabel = (reg.permitidas as string[]).map(k => JANELAS.find(j => j.key === k)?.label ?? k).join(' e ');
        setFb({ kind: 'nao_permitida', nome: pessoa.nome, permitidas: [permitidasLabel] });
      } else if (reg.status === 'duplicada') {
        const tipoLabel = TIPOS.find(t => t.key === tipoRefeicao)?.label ?? tipoRefeicao;
        setFb({ kind: 'duplicada', nome: pessoa.nome, horaAnterior: reg.horaAnterior, tipo: tipoLabel });
      } else if (reg.status !== 'registrada') {
        throw new Error('instabilidade');
      } else {
        const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Recife' });
        setFb({ kind: 'sucesso', pessoa, hora });
      }
    } catch {
      // falha de rede/servidor: não diz "QR não encontrado" (o cartão pode estar certo)
      setFb({ kind: 'instabilidade' });
    }
    setTimeout(() => voltarAoScanner(), 3000);
  };

  const voltarAoScanner = useCallback(() => {
    setFb({ kind: 'idle' });
    startScanner();
  }, [startScanner]);

  useEffect(() => {
    startScanner();
    return () => { stopScanner(); };
  }, [startScanner, stopScanner]);

  // Suporte a leitor físico (USB/BT) — captura teclado rápido + Enter
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Ignora se estiver em loading/sucesso/duplicada/invalido
      const state = fbRef.current.kind;
      if (state === 'loading' || state === 'sucesso' || state === 'duplicada' || state === 'invalido' || state === 'instabilidade') return;

      if (e.key === 'Enter') {
        const code = kbBuffer.current.trim();
        kbBuffer.current = '';
        if (kbTimer.current) { clearTimeout(kbTimer.current); kbTimer.current = null; }
        if (code.length >= 4) {
          // Para a câmera e processa como se tivesse sido lido pela câmera
          stopScanner().then(() => {
            setFb({ kind: 'loading' });
            processarQR(code, tipoRef.current);
          });
        }
      } else if (e.key.length === 1) {
        kbBuffer.current += e.key;
        // Limpa buffer se nenhum Enter vier em 500ms (digitação humana, não scanner)
        if (kbTimer.current) clearTimeout(kbTimer.current);
        kbTimer.current = setTimeout(() => { kbBuffer.current = ''; }, 500);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stopScanner]); // eslint-disable-line react-hooks/exhaustive-deps

  const tipoAtual = TIPOS.find(t => t.key === tipo)!;
  const janelaAtiva = JANELAS.find(j => j.key === detectarJanelaAtual());
  const proximaJanela = janelaAtiva ? null : JANELAS.find(j => {
    const agora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Recife' });
    return horaEmMinutos(j.inicio) > horaEmMinutos(agora);
  });

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col select-none">
      {/* Header */}
      <div className="bg-gray-800 border-b border-gray-700 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <UtensilsCrossed size={18} className="text-emerald-400" />
          <div>
            <p className="text-[10px] text-gray-400 uppercase tracking-wider">Hibiscus Beach Club</p>
            <h1 className="text-sm font-bold text-white leading-tight">Refeitório</h1>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {TIPOS.map(t => (
            <button
              key={t.key}
              onClick={async () => {
                setTipo(t.key);
                await stopScanner();
                setTimeout(() => startScanner(), 200);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tipo === t.key
                  ? 'bg-emerald-600 text-white'
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              {t.emoji} {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Banner de janela de horário */}
      {janelaAtiva ? (
        <div className="bg-emerald-700 px-4 py-1.5 flex items-center justify-center gap-2">
          <span className="text-xs text-emerald-100 font-semibold">
            {janelaAtiva.emoji} {janelaAtiva.label} aberto · {janelaAtiva.inicio}–{janelaAtiva.fim}
          </span>
        </div>
      ) : proximaJanela ? (
        <div className="bg-amber-700 px-4 py-1.5 flex items-center justify-center gap-2">
          <span className="text-xs text-amber-100 font-semibold">
            Fora do horário · próximo: {proximaJanela.emoji} {proximaJanela.label} às {proximaJanela.inicio}
          </span>
        </div>
      ) : (
        <div className="bg-gray-700 px-4 py-1.5 flex items-center justify-center gap-2">
          <span className="text-xs text-gray-400">
            {JANELAS.map(j => `${j.emoji} ${j.label} ${j.inicio}–${j.fim}`).join('  ·  ')}
          </span>
        </div>
      )}

      {/* Área principal */}
      <div className="flex-1 relative flex items-center justify-center">

        {/* Scanner — sempre montado no DOM, visível quando scanning */}
        <div
          className="absolute inset-0 flex flex-col items-center justify-center"
          style={{ display: (fb.kind === 'idle' || fb.kind === 'scanning') ? 'flex' : 'none' }}
        >
          <p className="text-gray-400 text-sm mb-4">Aproxime o QR Code da câmera ou use o leitor físico</p>
          <div className="relative">
            <div id="qr-reader" className="rounded-2xl overflow-hidden" style={{ width: 300, height: 300 }} />
            {/* Guia visual */}
            <div className="absolute inset-0 pointer-events-none rounded-2xl border-2 border-brand-400 opacity-60" />
          </div>
          <p className="text-gray-500 text-xs mt-4">{tipoAtual.emoji} Leitura para: <span className="text-gray-300 font-semibold">{tipoAtual.label}</span></p>
        </div>

        {/* Loading */}
        {fb.kind === 'loading' && (
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-full border-4 border-brand-500 border-t-transparent animate-spin" />
            <p className="text-gray-300 text-sm">Verificando...</p>
          </div>
        )}

        {/* Sucesso */}
        {fb.kind === 'sucesso' && (
          <div className="w-full h-full bg-green-600 flex flex-col items-center justify-center gap-4 px-6 animate-in fade-in duration-300">
            {fb.pessoa.foto ? (
              <img src={fb.pessoa.foto} alt={fb.pessoa.nome} className="w-24 h-24 rounded-full object-cover border-4 border-white/30" />
            ) : (
              <div className="w-24 h-24 rounded-full bg-green-500 flex items-center justify-center text-4xl font-black text-white">
                {fb.pessoa.nome.charAt(0).toUpperCase()}
              </div>
            )}
            <CheckCircle size={48} className="text-white" />
            <div className="text-center">
              <p className="text-3xl font-black text-white">{fb.pessoa.nome}</p>
              {fb.pessoa.empresa && <p className="text-green-200 text-sm mt-1">{fb.pessoa.empresa}</p>}
              {fb.pessoa.setor   && <p className="text-green-300 text-xs">{fb.pessoa.setor}</p>}
            </div>
            <p className="text-white text-lg font-semibold">Bom {tipoAtual.label.toLowerCase()}! 🎉</p>
            <p className="text-green-200 text-sm">{fb.hora}</p>
          </div>
        )}

        {/* Duplicada */}
        {fb.kind === 'duplicada' && (
          <div className="w-full h-full bg-amber-500 flex flex-col items-center justify-center gap-4 px-6">
            <AlertCircle size={56} className="text-white" />
            <div className="text-center">
              <p className="text-2xl font-black text-white">{fb.nome}</p>
              <p className="text-amber-100 text-base mt-2">
                {fb.tipo} já registrado hoje às <span className="font-bold">{fb.horaAnterior}</span>
              </p>
            </div>
          </div>
        )}

        {/* Não permitida */}
        {fb.kind === 'nao_permitida' && (
          <div className="w-full h-full bg-orange-500 flex flex-col items-center justify-center gap-4 px-6">
            <XCircle size={56} className="text-white" />
            <div className="text-center">
              <p className="text-2xl font-black text-white">{fb.nome}</p>
              <p className="text-orange-100 text-base mt-2">
                Refeição não incluída no seu acesso
              </p>
              <p className="text-orange-200 text-sm mt-1">
                Permitido: {fb.permitidas[0]}
              </p>
            </div>
          </div>
        )}

        {/* Instabilidade */}
        {fb.kind === 'instabilidade' && (
          <div className="w-full h-full bg-amber-500 flex flex-col items-center justify-center gap-4 px-6">
            <XCircle size={56} className="text-white" />
            <div className="text-center">
              <p className="text-2xl font-black text-white">Sistema instável</p>
              <p className="text-amber-100 text-sm mt-2">Não foi possível registrar. Leia o QR de novo em instantes</p>
            </div>
          </div>
        )}

        {/* Inválido */}
        {fb.kind === 'invalido' && (
          <div className="w-full h-full bg-red-600 flex flex-col items-center justify-center gap-4 px-6">
            <XCircle size={56} className="text-white" />
            <div className="text-center">
              <p className="text-2xl font-black text-white">QR Code não encontrado</p>
              <p className="text-red-200 text-sm mt-2">Cartão não cadastrado no sistema</p>
            </div>
          </div>
        )}
      </div>

      {/* Rodapé */}
      <div className="text-center py-3 border-t border-gray-700">
        <p className="text-[9px] text-gray-600 leading-tight">Desenvolvido por <a href="https://h8publi.com.br" target="_blank" rel="noopener noreferrer" className="hover:underline">H8 Publi</a></p>
      </div>
    </div>
  );
}
