// Importação da Escala Mensal a partir de PDF (escala 5x2 gerada pelo planejamento).
//
// Layout esperado (por página): cabeçalho com os números dos dias (1..31), uma linha por colaborador com
// as marcações (só dias que não são de trabalho) e, à direita, os totais (Trab., Folgas, Dom.).
// Célula do colaborador: nome em cima, função embaixo ("Garçom Beach" / "Garçom Lounge").
// Legenda: F folga · C compensa · A atestado · V férias · L licença · VG viagem. Vazio = trabalha.
import type { EscalaGarcom, EscalaStatus } from '../types';

export interface PdfItem { str: string; x: number; y: number; w: number }
export interface PdfPage { items: PdfItem[] }

export interface EscalaPdfResultado {
  garcons: EscalaGarcom[];
  mes?: string;                       // 'YYYY-MM' lido do título do PDF
  diaIni?: number; diaFim?: number;   // intervalo de dias presente no PDF
  secao?: string;                     // seção importada ('Garçons'), se o PDF tiver várias
}

// Legenda do PDF → status da escala do dashboard (T trabalha · X folga · C compensa · F férias · A atestado)
const LEGENDA: Record<string, EscalaStatus> = { F: 'X', C: 'C', A: 'A', V: 'F', L: 'A', VG: 'X', X: 'X', T: 'T' };

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const cx = (i: PdfItem) => i.x + i.w / 2;

function acharCabecalho(items: PdfItem[]): { dia: number; x: number }[] {
  // agrupa números inteiros 1..31 por linha (y) e pega a linha com mais itens
  const nums = items.filter(i => /^\d{1,2}$/.test(i.str.trim()) && Number(i.str) >= 1 && Number(i.str) <= 31);
  const linhas: PdfItem[][] = [];
  for (const it of [...nums].sort((a, b) => a.y - b.y)) {
    const l = linhas.find(g => Math.abs(g[0].y - it.y) <= 2);
    if (l) l.push(it); else linhas.push([it]);
  }
  let melhor: PdfItem[] = [];
  for (const l of linhas) {
    const seq = [...l].sort((a, b) => a.x - b.x);
    // precisa ser sequência crescente de dias
    const ok = seq.every((it, k) => k === 0 || Number(it.str) > Number(seq[k - 1].str));
    if (ok && seq.length > melhor.length) melhor = seq;
  }
  return melhor.length >= 7 ? melhor.map(i => ({ dia: Number(i.str), x: cx(i) })) : [];
}

export function parseEscalaPages(pages: PdfPage[]): EscalaPdfResultado {
  const texto1 = pages[0]?.items.map(i => i.str).join(' ') ?? '';
  const mm = texto1.toLowerCase().match(new RegExp(`(${MESES.join('|')})\\s+de\\s+(\\d{4})`));
  const mes = mm ? `${mm[2]}-${String(MESES.indexOf(mm[1]) + 1).padStart(2, '0')}` : undefined;

  type Pessoa = { pg: number; y: number; nome: string; funcao: string; marcas: { dia: number; v: string }[]; secao: string };
  type Secao  = { pg: number; y: number; nome: string };
  const pessoas: Pessoa[] = [];
  const secoes: Secao[] = [];
  let diaIni = 99, diaFim = 0;

  pages.forEach((pg, pi) => {
    const cols = acharCabecalho(pg.items);
    if (cols.length === 0) return;
    const passo = (cols[cols.length - 1].x - cols[0].x) / Math.max(1, cols.length - 1);
    const xIni = cols[0].x - passo / 2, xFim = cols[cols.length - 1].x + passo / 2;
    cols.forEach(c => { diaIni = Math.min(diaIni, c.dia); diaFim = Math.max(diaFim, c.dia); });

    const esquerda = pg.items.filter(i => i.x < xIni - 4 && i.str.trim() !== '');
    const marcas   = pg.items.filter(i => cx(i) >= xIni && cx(i) <= xFim && /^[A-Z]{1,2}$/.test(i.str.trim()));
    const totais   = pg.items.filter(i => i.x > xFim && /^\d+$/.test(i.str.trim()));
    const yCab = Math.min(...pg.items.filter(i => /^\d{1,2}$/.test(i.str.trim()) && cols.some(c => Math.abs(c.x - cx(i)) < 1)).map(i => i.y));

    // âncoras: uma por colaborador (primeiro total à direita de cada linha)
    const ancoras: number[] = [];
    for (const t of [...totais].sort((a, b) => a.y - b.y)) {
      if (t.y <= yCab) continue;
      if (!ancoras.some(y => Math.abs(y - t.y) <= 2)) ancoras.push(t.y);
    }
    ancoras.sort((a, b) => a - b);

    // seções ("Garçons · 28", "Cozinha · Auxiliares · 39") = texto à esquerda sem total na linha
    const linhasEsq: PdfItem[][] = [];
    for (const it of [...esquerda].sort((a, b) => a.y - b.y || a.x - b.x)) {
      const l = linhasEsq.find(g => Math.abs(g[0].y - it.y) <= 1.5);
      if (l) l.push(it); else linhasEsq.push([it]);
    }
    for (const l of linhasEsq) {
      const t = l.sort((a, b) => a.x - b.x).map(i => i.str).join(' ').replace(/\s+/g, ' ').trim();
      const m = t.match(/^(.*?)\s*·\s*\d+$/);
      if (m && l[0].y > yCab) secoes.push({ pg: pi, y: l[0].y, nome: m[1].trim() });
    }

    ancoras.forEach((ya, k) => {
      const prox = ancoras[k + 1] ?? Infinity, ant = ancoras[k - 1] ?? -Infinity;
      const meio1 = (ant + ya) / 2, meio2 = (ya + prox) / 2;
      // texto da célula: tudo à esquerda entre as linhas vizinhas; nome = acima da âncora, função = abaixo
      const cel = esquerda.filter(i => i.y > Math.max(meio1, ya - 14) && i.y < Math.min(meio2, ya + 14));
      const lin = new Map<number, PdfItem[]>();
      for (const it of cel) {
        const chave = [...lin.keys()].find(y => Math.abs(y - it.y) <= 1.5) ?? it.y;
        lin.set(chave, [...(lin.get(chave) ?? []), it]);
      }
      const textos = [...lin.entries()].sort((a, b) => a[0] - b[0])
        .map(([, its]) => its.sort((a, b) => a.x - b.x).map(i => i.str).join(' ').replace(/\s+/g, ' ').trim())
        .filter(t => t && !/·\s*\d+$/.test(t));
      if (textos.length === 0) return;
      const funcIdx = textos.findIndex((t, i) => i > 0 && /^(gar[cç]om|l[ií]der|cozinh|bar|recep|recrea|servi)/i.test(t));
      const nome   = (funcIdx > 0 ? textos.slice(0, funcIdx) : textos.slice(0, 1)).join(' ');
      const funcao = funcIdx > 0 ? textos[funcIdx] : (textos.length > 1 ? textos[textos.length - 1] : '');

      const ms: { dia: number; v: string }[] = [];
      for (const m of marcas) {
        if (Math.abs(m.y - ya) > 3) continue;
        const col = cols.reduce((a, b) => Math.abs(b.x - cx(m)) < Math.abs(a.x - cx(m)) ? b : a);
        if (Math.abs(col.x - cx(m)) <= passo * 0.6) ms.push({ dia: col.dia, v: m.str.trim() });
      }
      const sec = [...secoes].filter(s => s.pg < pi || (s.pg === pi && s.y < ya)).sort((a, b) => a.pg - b.pg || a.y - b.y).pop();
      pessoas.push({ pg: pi, y: ya, nome, funcao, marcas: ms, secao: sec?.nome ?? '' });
    });
  });

  // PDF com várias seções (todos os setores): só entra Garçons. Sem seções: entra tudo (PDF já filtrado).
  const temSecoes = secoes.length > 0;
  const escolhidas = temSecoes ? pessoas.filter(p => /gar[cç]on/i.test(p.secao)) : pessoas;
  const secao = temSecoes ? (escolhidas[0]?.secao || undefined) : undefined;

  const garcons: EscalaGarcom[] = escolhidas
    .filter(p => p.nome.length >= 3 && !/^(trabalhando|folgando|necess|saldo|total)/i.test(p.nome))
    .map((p, i) => {
      const dias: Record<string, EscalaStatus> = {};
      if (diaIni <= diaFim) {
        for (let d = diaIni; d <= diaFim; d++) dias[String(d).padStart(2, '0')] = 'T';
      }
      for (const m of p.marcas) {
        const st = LEGENDA[m.v];
        if (st) dias[String(m.dia).padStart(2, '0')] = st;
      }
      return {
        id:   `pdf-${i + 1}`,
        nome: p.nome.toUpperCase().split(' ').slice(0, 3).join(' ').replace(/\s*[-–]\s*$/, ''),
        area: /lounge/i.test(p.funcao) ? 'lounge' : 'beach',
        dias,
      } as EscalaGarcom;
    });

  return { garcons, mes, diaIni: diaIni <= diaFim ? diaIni : undefined, diaFim: diaIni <= diaFim ? diaFim : undefined, secao };
}

// Lê o PDF no navegador (pdf.js carregado sob demanda) e converte para a escala
export async function parseEscalaPdf(file: File): Promise<EscalaPdfResultado> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: PdfPage[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const H = page.getViewport({ scale: 1 }).height;
    const tc = await page.getTextContent();
    pages.push({
      items: tc.items
        .filter((i: any) => typeof i.str === 'string' && i.str.trim() !== '')
        .map((i: any) => ({ str: i.str as string, x: i.transform[4] as number, y: H - (i.transform[5] as number), w: (i.width as number) || 0 })),
    });
  }
  return parseEscalaPages(pages);
}
