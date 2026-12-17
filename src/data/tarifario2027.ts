// Tarifário 2026/2027 informado pela diretoria comercial (Hibiscus Beach Club e Mar & Cia)
import type { GrupoTarifa } from '../hooks/useQuadro';

const hbc = (periodo: string, de: string, ate: string, dayCartao: string, dayPix: string, loungeCartao: string, loungePix: string, crianca?: string): GrupoTarifa => ({
  nome: `Tarifa · Hibiscus · ${periodo}`, casa: 'hbc', de, ate,
  itens: [
    { nome: 'Day use', cartao: dayCartao, pix: dayPix },
    { nome: 'Lounge', cartao: loungeCartao, pix: loungePix },
    ...(crianca ? [{ nome: 'Criança (6 a 11 anos)', cartao: crianca, pix: crianca }] : []),
  ],
});
const passeios = [
  { nome: 'Jipão (por pessoa)', cartao: '120', pix: '120' },
  { nome: 'Piscinas Naturais (por pessoa)', cartao: '100', pix: '100' },
];
const hmec = (periodo: string, de: string, ate: string, criancas: { nome: string; valor: string }[]): GrupoTarifa => ({
  nome: `Tarifa · Mar e Cia · ${periodo}`, casa: 'hmec', de, ate,
  itens: [
    { nome: 'Day use', cartao: '80', pix: '75' },
    ...criancas.map(c => ({ nome: c.nome, cartao: c.valor, pix: c.valor })),
    ...passeios,
  ],
});

export const TARIFARIO_2026_2027: GrupoTarifa[] = [
  hbc('Natal', '20/12/2026', '25/12/2026', '145', '125', '858', '758'),
  hbc('Réveillon', '26/12/2026', '31/12/2026', '145', '125', '1.298', '1.118'),
  hbc('Verão 2027 (1)', '02/01/2027', '09/01/2027', '155', '135', '1.598', '1.398'),
  hbc('Verão 2027 (2)', '10/01/2027', '23/01/2027', '145', '125', '1.298', '1.118'),
  hbc('Verão 2027 (3)', '24/01/2027', '04/02/2027', '145', '125', '1.118', '998'),
  hbc('Carnaval', '05/02/2027', '09/02/2027', '145', '125', '758', '698'),
  hbc('Valores 2027', '10/02/2027', '31/12/2027', '135', '115', '598', '548', '40'),
  hbc('Páscoa', '25/03/2027', '28/03/2027', '145', '125', '648', '598', '50'),
  hbc('Férias de julho', '04/07/2027', '31/07/2027', '145', '125', '648', '598', '50'),
  hbc('Saco cheio', '08/10/2027', '12/10/2027', '145', '125', '648', '598', '50'),
  hbc('Proclamação', '12/11/2027', '15/11/2027', '145', '125', '648', '598', '50'),
  hmec('Natal e Réveillon', '20/12/2026', '31/12/2026', [{ nome: 'Criança até 11 anos', valor: 'Grátis' }]),
  hmec('Verão (jan)', '02/01/2027', '22/01/2027', [{ nome: 'Criança até 5 anos', valor: 'Grátis' }, { nome: 'Criança 6 a 11 anos', valor: '25' }]),
  hmec('A partir de 23/01', '23/01/2027', '31/12/2027', []),
];
