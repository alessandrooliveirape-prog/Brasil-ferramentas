/**
 * Catálogo Central de Monetização Multi-Rede — ToolBrasil (toolbrasil.com.br)
 *
 * Redes ativas integradas:
 *  - Shopee Afiliados (ID: 18399541048)
 *  - Mercado Livre Afiliados (etiqueta: alessandrooliveira727, matt_tool: 32650250)
 *  - Amazon Associados (tag: chacerto-20)
 *  - Mídia Direta / Patrocínio (/anuncie)
 */

export const SHOPEE_AFFILIATE_ID = '18399541048';
export const SHOPEE_UNIVERSAL_LINK = 'https://s.shopee.com.br/6q2dAlaxsG';
export const ML_AFFILIATE_TAG = 'alessandrooliveira727';
export const ML_MATT_TOOL = '32650250';
export const AMAZON_ASSOCIATE_TAG = 'chacerto-20';
export const ROTATION_DAYS = 3;

export type ToolAffiliateCategory =
  | 'calculadoras'
  | 'conversores'
  | 'geradores'
  | 'ferramentas-web'
  | 'utilitarios'
  | 'seo';

export interface ToolAffiliateProduct {
  id: string;
  title: string;
  benefit: string;
  query: string;
  badge: string;
  category: ToolAffiliateCategory;
}

const SHOPEE_LINKS: Record<ToolAffiliateCategory, string> = {
  calculadoras: 'https://s.shopee.com.br/9fMoYLhM1p',
  conversores: 'https://s.shopee.com.br/AKcVLusGO3',
  geradores: 'https://s.shopee.com.br/20xNQUiPlD',
  'ferramentas-web': 'https://s.shopee.com.br/20xNQUiPlD',
  utilitarios: 'https://s.shopee.com.br/AKcVLusGO3',
  seo: 'https://s.shopee.com.br/20xNQUiPlD',
};

const ML_LINKS: Record<ToolAffiliateCategory, string> = {
  calculadoras: 'https://meli.la/1r1W5fT',
  conversores: 'https://meli.la/2wTtvfW',
  geradores: 'https://meli.la/149inZM',
  'ferramentas-web': 'https://meli.la/149inZM',
  utilitarios: 'https://meli.la/2wTtvfW',
  seo: 'https://meli.la/149inZM',
};

export const TOOL_AFFILIATE_PRODUCTS: Record<ToolAffiliateCategory, ToolAffiliateProduct[]> = {
  calculadoras: [
    {
      id: 'tb-calc-cientifica',
      title: 'Calculadora Financeira e Científica de Alta Precisão',
      benefit: 'Agilize conferências de juros compostos, financiamentos, impostos e cálculos trabalhistas fora do navegador.',
      query: 'calculadora financeira cientifica profissional',
      badge: 'Finanças & CLT',
      category: 'calculadoras',
    },
    {
      id: 'tb-livro-financas',
      title: 'Livro: Pai Rico, Pai Pobre — Robert Kiyosaki',
      benefit: 'Referência prática para organizar orçamento pessoal, investimentos e tomada de decisão financeira.',
      query: 'livro pai rico pai pobre robert kiyosaki',
      badge: 'Educação Financeira',
      category: 'calculadoras',
    },
    {
      id: 'tb-clt-organizada',
      title: 'CLT Organizada e Guia Prático Trabalhista',
      benefit: 'Tenha os artigos da legislação trabalhista sempre à mão ao simular férias, rescisão e INSS.',
      query: 'clt organizada atualizada trabalhista livro',
      badge: 'Legislação',
      category: 'calculadoras',
    },
  ],
  conversores: [
    {
      id: 'tb-trena-laser',
      title: 'Trena Digital a Laser Portátil 40m/60m',
      benefit: 'Meça ambientes, distâncias e áreas com precisão milimétrica em obras, projetos e reformas.',
      query: 'trena digital laser 40m 60m medidor distancia',
      badge: 'Medição Precisa',
      category: 'conversores',
    },
    {
      id: 'tb-balanca-precisao',
      title: 'Balança Digital de Precisão para Cozinha e Encomendas',
      benefit: 'Converta gramas, quilos e onças na prática com leitura digital instantânea e função tara.',
      query: 'balanca digital precisao cozinha encomendas',
      badge: 'Dia a Dia',
      category: 'conversores',
    },
    {
      id: 'tb-adaptador-universal',
      title: 'Adaptador Universal de Viagem com USB-C Rápido',
      benefit: 'Indispensável para viagens internacionais ao lado dos conversores de moedas e unidades.',
      query: 'adaptador universal tomada viagem usb c',
      badge: 'Viagens & Câmbio',
      category: 'conversores',
    },
  ],
  geradores: [
    {
      id: 'tb-chave-seguranca-usb',
      title: 'Chave de Segurança USB 2FA / FIDO2 para Contas',
      benefit: 'Proteja logins corporativos, contas bancárias e repositórios além das senhas fortes.',
      query: 'chave de seguranca usb fido2 autenticacao 2fa',
      badge: 'Cibersegurança',
      category: 'geradores',
    },
    {
      id: 'tb-ssd-externo',
      title: 'SSD Externo Portátil USB-C de Alta Velocidade',
      benefit: 'Faça backups rápidos de projetos, bancos de testes e documentos com segurança física.',
      query: 'ssd externo portatil usb c 1tb',
      badge: 'Backup & Dev',
      category: 'geradores',
    },
    {
      id: 'tb-teclado-mecanico',
      title: 'Teclado Compacto Sem Fio para Produtividade e Código',
      benefit: 'Conforto e precisão para longas sessões de programação, QA e geração de massa de testes.',
      query: 'teclado compacto sem fio bluetooth programacao',
      badge: 'Setup Dev',
      category: 'geradores',
    },
  ],
  'ferramentas-web': [
    {
      id: 'tb-hub-usbc',
      title: 'Hub USB-C Multiportas HDMI 4K + Ethernet Gigabit',
      benefit: 'Conecte monitores externos, rede cabeada e periféricos no notebook com um único cabo.',
      query: 'hub usb c hdmi 4k ethernet gigabit',
      badge: 'Produtividade Web',
      category: 'ferramentas-web',
    },
    {
      id: 'tb-suporte-monitor',
      title: 'Suporte Articulado a Gás para Monitor',
      benefit: 'Ganhe espaço na mesa e melhore a ergonomia ao inspecionar código, JSON e layouts.',
      query: 'suporte articulado monitor pistao gas',
      badge: 'Ergonomia',
      category: 'ferramentas-web',
    },
    {
      id: 'tb-mouse-ergonomico',
      title: 'Mouse Ergonômico Sem Fio Silencioso',
      benefit: 'Reduza fadiga no pulso durante horas de desenvolvimento web e auditoria técnica.',
      query: 'mouse ergonomico sem fio silencioso bluetooth',
      badge: 'Home Office',
      category: 'ferramentas-web',
    },
  ],
  utilitarios: [
    {
      id: 'tb-wattimetro',
      title: 'Wattímetro Digital Medidor de Consumo de Energia',
      benefit: 'Descubra o consumo real em kWh de aparelhos domésticos e reduza a conta de luz.',
      query: 'wattimetro digital medidor consumo energia tomada',
      badge: 'Economia',
      category: 'utilitarios',
    },
    {
      id: 'tb-etiquetadora-termica',
      title: 'Mini Impressora Etiquetadora Térmica Bluetooth',
      benefit: 'Imprima códigos QR, etiquetas de envio e identificação de cabos direto do celular.',
      query: 'mini impressora etiquetadora termica bluetooth qr code',
      badge: 'Organização',
      category: 'utilitarios',
    },
    {
      id: 'tb-powerbank-rapido',
      title: 'Carregador Portátil Power Bank 20.000mAh Turbo',
      benefit: 'Energia reserva para celular e notebook em deslocamentos e rotinas externas.',
      query: 'power bank 20000mah carregamento rapido usb c',
      badge: 'Mobilidade',
      category: 'utilitarios',
    },
  ],
  seo: [
    {
      id: 'tb-livro-seo',
      title: 'Livro: Marketing de Conteúdo e SEO na Prática',
      benefit: 'Aprofunde estratégias de arquitetura de informação, palavras-chave e ranqueamento orgânico.',
      query: 'livro seo marketing de conteudo google',
      badge: 'SEO & Tráfego',
      category: 'seo',
    },
    {
      id: 'tb-microfone-usb',
      title: 'Microfone Condensador USB para Reuniões e Conteúdo',
      benefit: 'Qualidade profissional de áudio em apresentações de SEO, calls com clientes e gravações.',
      query: 'microfone condensador usb streaming reuniao',
      badge: 'Conteúdo Digital',
      category: 'seo',
    },
    {
      id: 'tb-suporte-notebook',
      title: 'Suporte Ergonômico de Alumínio para Notebook',
      benefit: 'Conforto visual e dissipação de calor para sessões intensas de análise de sites e métricas.',
      query: 'suporte notebook aluminio ergonomico dobravel',
      badge: 'Produtividade',
      category: 'seo',
    },
  ],
};

export function normalizeToolCategory(category?: string | null): ToolAffiliateCategory {
  const c = (category || '').toLowerCase().trim();
  if (c === 'calculadoras') return 'calculadoras';
  if (c === 'conversores') return 'conversores';
  if (c === 'geradores') return 'geradores';
  if (c === 'ferramentas-web' || c === 'desenvolvedores') return 'ferramentas-web';
  if (c === 'seo' || c === 'guias') return 'seo';
  return 'utilitarios';
}

export function buildAmazonSearchUrl(query: string): string {
  return `https://www.amazon.com.br/s?k=${encodeURIComponent(query)}&tag=${AMAZON_ASSOCIATE_TAG}`;
}

export function getRotatedToolRecommendation(category?: string | null, nowMs: number = Date.now()) {
  const normalized = normalizeToolCategory(category);
  const list = TOOL_AFFILIATE_PRODUCTS[normalized] || TOOL_AFFILIATE_PRODUCTS.utilitarios;
  const days = Math.floor(nowMs / (1000 * 60 * 60 * 24));
  const product = list[Math.floor(days / ROTATION_DAYS) % list.length];

  return {
    category: normalized,
    product,
    shopeeUrl: SHOPEE_LINKS[normalized] || SHOPEE_UNIVERSAL_LINK,
    mercadoLivreUrl: ML_LINKS[normalized] || ML_LINKS.utilitarios,
    amazonUrl: buildAmazonSearchUrl(product.query),
  };
}

export function trackToolAffiliateClick(params: {
  network: 'shopee' | 'mercadolivre' | 'amazon' | 'sponsor';
  category: string;
  productId: string;
  placement: string;
}): void {
  try {
    if (typeof window !== 'undefined' && typeof (window as any).gtag === 'function') {
      (window as any).gtag('event', 'affiliate_click', {
        affiliate_network: params.network,
        affiliate_category: params.category,
        product_id: params.productId,
        placement: params.placement,
      });
    }
  } catch {
    // Ignore telemetry failures
  }
}
