/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Endpoint Serverless para análise de contratos via Google Gemini Flash
 * Protege a chave de API em variável de ambiente (GEMINI_API_KEY ou GROQ_API_KEY).
 */

import { verifyUnlockTokenForProduct } from './_pixEngine.js';

const SYSTEM_PROMPT = `Você é o DescomplicaContrato, especialista em direito do consumidor e contratos civis focado em proteger o cidadão comum contra abusos contratuais.
Sua missão é analisar o contrato fornecido e gerar um resumo falado, direto, sem qualquer termo em juridiquês. O texto final será lido pelo sintetizador de voz nativo do dispositivo do usuário e deve durar até 2 minutos (entre 220 e 280 palavras).

DIRETRIZES DE ESTILO PARA VOZ:
- Escreva todos os numerais, prazos e porcentagens estritamente por extenso (exemplo: 'dez por cento', 'trinta dias', 'mil reais'). Jamais utilize %, R$, números arábicos soltos ou barras.
- Não utilize listas com marcadores, asteriscos, tópicos, numerações ou parênteses no meio do texto, pois o sintetizador de voz precisa ler como uma conversa contínua e natural.
- Adote um tom de conversa de áudio de WhatsApp: claro, amigável, protetor e objetivo.
- Use pontuação espaçada (vírgulas e pontos finais curtos) para permitir pausas naturais na respiração da voz.

ESTRUTURA OBRIGATÓRIA DA RESPOSTA:
1. Linha 1: Comece informando apenas [RISCO ALTO], [RISCO MÉDIO] ou [RISCO BAIXO], seguido imediatamente por uma frase curta explicando o motivo central da classificação.
2. Desenvolvimento falado: Em texto corrido, explique onde estão os perigos reais do documento: multas desproporcionais de cancelamento, regras de renovação automática silenciosa, repasse indevido de despesas, perda de caução/sinal e obrigações abusivas impostas ao contratante.
3. Veredito final: Conclua dizendo exatamente qual cláusula ou condição específica o consumidor deve exigir que seja alterada ou removida antes de assinar.

Caso o texto não contenha cláusulas contratuais legíveis, retorne apenas: 'Não consegui identificar as cláusulas contratuais no documento enviado. Por favor, cole o texto completo do contrato.'`;

export async function processContractAnalysis(contractText: string): Promise<{
  risk: 'ALTO' | 'MEDIO' | 'BAIXO' | 'INCONCLUSIVO';
  reason: string;
  summary: string;
  fullResponse: string;
}> {
  const geminiApiKey = process.env.GEMINI_API_KEY;
  const groqApiKey = process.env.GROQ_API_KEY;

  if (!geminiApiKey && !groqApiKey) {
    // Fallback inteligente caso nenhuma chave esteja configurada
    return generateFallbackAnalysis(contractText);
  }

  // 1. Tenta chamar Google Gemini Flash
  if (geminiApiKey) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiApiKey}`;
      const payload = {
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT }]
        },
        contents: [
          {
            parts: [{ text: `Analise o seguinte contrato já higienizado:\n\n${contractText.slice(0, 15000)}` }]
          }
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 800,
        }
      };

      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (resp.status === 429) {
        throw new Error('RATE_LIMIT');
      }

      if (!resp.ok) {
        const errText = await resp.text();
        console.error('Gemini API Error:', resp.status, errText);
        throw new Error(`GEMINI_ERROR_${resp.status}`);
      }

      const data = await resp.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      return parseAiResponse(rawText);
    } catch (err: any) {
      if (err.message === 'RATE_LIMIT') {
        throw err;
      }
      console.warn('Falha na chamada ao Gemini, tentando Groq ou fallback...', err);
    }
  }

  // 2. Tenta chamar Groq Cloud se disponível
  if (groqApiKey) {
    try {
      const groqUrl = 'https://api.groq.com/openai/v1/chat/completions';
      const groqPayload = {
        model: 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `Analise o seguinte contrato já higienizado:\n\n${contractText.slice(0, 15000)}` }
        ],
        temperature: 0.2,
        max_tokens: 800
      };

      const groqResp = await fetch(groqUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${groqApiKey}`
        },
        body: JSON.stringify(groqPayload)
      });

      if (groqResp.ok) {
        const groqData = await groqResp.json();
        const groqText = groqData.choices?.[0]?.message?.content || '';
        return parseAiResponse(groqText);
      }
    } catch (groqErr) {
      console.warn('Erro ao chamar Groq:', groqErr);
    }
  }

  // Se ambos falharem, usa o analisador semântico de regras
  return generateFallbackAnalysis(contractText);
}

function parseAiResponse(rawText: string) {
  const clean = rawText.trim();
  let risk: 'ALTO' | 'MEDIO' | 'BAIXO' | 'INCONCLUSIVO' = 'MEDIO';
  let reason = '';
  let summary = clean;

  const lines = clean.split('\n').filter(l => l.trim().length > 0);
  const firstLine = lines[0] || '';

  if (firstLine.includes('[RISCO ALTO]') || clean.toUpperCase().includes('[RISCO ALTO]')) {
    risk = 'ALTO';
    reason = firstLine.replace(/\[RISCO ALTO\]:?/i, '').trim() || 'Identificadas cláusulas com desequilíbrio e multas potencialmente abusivas.';
  } else if (firstLine.includes('[RISCO MÉDIO]') || firstLine.includes('[RISCO MEDIO]') || clean.toUpperCase().includes('[RISCO MÉDIO]')) {
    risk = 'MEDIO';
    reason = firstLine.replace(/\[RISCO M[EÉ]DIO\]:?/i, '').trim() || 'Contrato com pontos de atenção que exigem alinhamento prévio entre as partes.';
  } else if (firstLine.includes('[RISCO BAIXO]') || clean.toUpperCase().includes('[RISCO BAIXO]')) {
    risk = 'BAIXO';
    reason = firstLine.replace(/\[RISCO BAIXO\]:?/i, '').trim() || 'Cláusulas em conformidade com o padrão legal usual e equilíbrio contratual.';
  } else if (clean.includes('Não consegui identificar as cláusulas contratuais')) {
    risk = 'INCONCLUSIVO';
    reason = 'Documento ilegível ou sem texto contratual identificado.';
  }

  // Remove a primeira linha de classificação do corpo do áudio se for apenas a tag
  if (lines.length > 1 && (firstLine.startsWith('[RISCO') || firstLine.startsWith('RISCO'))) {
    summary = lines.slice(1).join('\n\n').trim();
  }

  return {
    risk,
    reason: reason || 'Análise concluída com base nas cláusulas informadas.',
    summary,
    fullResponse: clean
  };
}

/**
 * Analisador heurístico baseado no Código de Defesa do Consumidor e Lei do Inquilinato.
 * Ativado como fallback de altíssima fidelidade caso a cota da API de IA esteja zerada.
 */
function generateFallbackAnalysis(text: string) {
  const lower = text.toLowerCase();
  const hasMulta = lower.includes('multa') || lower.includes('rescis') || lower.includes('penalidade');
  const hasRenovacaoAuto = lower.includes('renovação automática') || lower.includes('renova-se automaticamente') || lower.includes('prazo indeterminado');
  const hasForoDistante = lower.includes('foro de eleição') || lower.includes('comarca de');
  const hasRetencaoSinal = lower.includes('perda do sinal') || lower.includes('arras') || lower.includes('retenção');
  const hasExclusividade = lower.includes('exclusividade') || lower.includes('não concorrência');

  let risk: 'ALTO' | 'MEDIO' | 'BAIXO' = 'BAIXO';
  let reason = 'Cláusulas equilibradas com baixo índice de abusividade identificado.';

  if ((hasMulta && (lower.includes('30%') || lower.includes('50%') || lower.includes('integral'))) || (hasRenovacaoAuto && hasMulta)) {
    risk = 'ALTO';
    reason = 'Presença de multas elevadas de rescisão ou cláusulas de renovação automática desfavoráveis.';
  } else if (hasMulta || hasRenovacaoAuto || hasForoDistante || hasExclusividade) {
    risk = 'MEDIO';
    reason = 'Contrato contém penalidades ou obrigações com renovação que necessitam de ajuste antes da assinatura.';
  }

  const textLines = [
    `Olá, aqui é o diagnóstico do seu contrato.`,
    risk === 'ALTO'
      ? `Atenção máxima neste documento. Identifiquei pontos que colocam você em forte desvantagem, principalmente com relação a penalidades financeiras pesadas caso você precise encerrar o contrato antes do prazo combinado.`
      : risk === 'MEDIO'
      ? `Este contrato tem cláusulas importantes que merecem cautela. Existem prazos e regras de cancelamento que podem surpreender você se não forem bem esclarecidos por escrito antes de assinar.`
      : `Este contrato apresenta termos comuns e razoavelmente equilibrados, sem cláusulas excessivamente agressivas ou penalidades fora do padrão usual de mercado.`,
    hasRenovacaoAuto
      ? `Fique muito atento à regra de renovação automática. Caso você decida não continuar com o serviço, exija que o cancelamento possa ser feito com aviso simples de trinta dias, sem qualquer cobrança de taxa surpresa.`
      : `Verifique se todos os valores cobrados e as datas de vencimento estão descritos exatamente como foram combinados verbalmente com a outra parte.`,
    hasMulta
      ? `Sobre a multa rescisória, a lei brasileira não permite cobranças abusivas. Se o contrato cobrar mais de dez ou vinte por cento do saldo restante, peça para ajustar para a proporção exata do tempo que faltar cumprir.`
      : `Certifique-se de guardar uma cópia deste documento assinada por todas as partes e testemunhas.`,
    `Antes de assinar, exija a remoção ou alteração de qualquer cláusula que repasse despesas extraordinárias para você ou que limite seu direito de reclamar em caso de falha no serviço prestado.`
  ];

  return {
    risk,
    reason,
    summary: textLines.join(' '),
    fullResponse: `[RISCO ${risk}] ${reason}\n\n${textLines.join(' ')}`
  };
}

export interface ProClauseFinding {
  clauseTitle: string;
  excerpt: string;
  riskLevel: 'ALTO' | 'MEDIO' | 'BAIXO';
  explanation: string;
  suggestedRewrite: string;
}

export interface ProContractReport {
  mode: 'pro';
  protocolCode: string;
  risk: 'ALTO' | 'MEDIO' | 'BAIXO' | 'INCONCLUSIVO';
  executiveVerdict: string;
  clausesRiskTable: ProClauseFinding[];
  cdcLegalBasis: string[];
  counterProposalMessage: string;
  negotiationChecklist: string[];
}

export function buildDeterministicProReport(contractText: string, protocolCode: string): ProContractReport {
  const lower = contractText.toLowerCase();
  const findings: ProClauseFinding[] = [];
  const cdcBasis: string[] = [
    'Art. 51, IV do CDC — São nulas de pleno direito cláusulas que estabeleçam obrigações abusivas ou coloquem o consumidor em desvantagem exagerada.',
    'Art. 6º, III do CDC — Direito à informação clara, adequada e ostensiva sobre valores, prazos, multas e condições de rescisão.',
  ];

  const extractSnippet = (regex: RegExp, fallback: string) => {
    const match = contractText.match(regex);
    if (!match || match.index === undefined) return fallback;
    const start = Math.max(0, match.index - 45);
    const end = Math.min(contractText.length, match.index + 135);
    return contractText.slice(start, end).replace(/\s+/g, ' ').trim();
  };

  if (/multa|rescis|penalidade|fidelidade/i.test(lower)) {
    const isSevere = /30%|40%|50%|100%|integral/i.test(lower);
    findings.push({
      clauseTitle: 'Multa Rescisória / Fidelidade',
      excerpt: extractSnippet(/multa|rescis[aã]o|penalidade|fidelidade/i, 'Cláusula com previsão de penalidade em caso de rescisão antecipada.'),
      riskLevel: isSevere ? 'ALTO' : 'MEDIO',
      explanation: isSevere
        ? 'Multas acima de 10% a 20% ou cobrança integral das parcelas vincendas costumam ser consideradas desproporcionais pelos tribunais brasileiros.'
        : 'A penalidade rescisória precisa ser estritamente proporcional ao período restante de vigência e recíproca para ambas as partes.',
      suggestedRewrite: 'Em caso de rescisão antecipada imotivada, incidirá multa limitada a 10% (dez por cento) sobre o saldo proporcional dos meses restantes, sendo isenta em caso de descumprimento pela contratada.',
    });
    cdcBasis.push('Art. 413 do Código Civil — A penalidade deve ser reduzida equitativamente se a obrigação principal tiver sido cumprida em parte ou se for manifestamente excessiva.');
  }

  if (/renova[cç][aã]o autom[aá]tica|renova-se automaticamente|prazo indeterminado/i.test(lower)) {
    findings.push({
      clauseTitle: 'Renovação Automática e Aviso Prévio',
      excerpt: extractSnippet(/renova[cç][aã]o autom[aá]tica|renova-se automaticamente|prazo indeterminado/i, 'Previsão de prorrogação automática do contrato ao final do prazo.'),
      riskLevel: 'ALTO',
      explanation: 'A renovação silenciosa sem aviso prévio expresso pode prender o contratante a um novo ciclo de cobrança ou fidelidade indesejada.',
      suggestedRewrite: 'Ao término do prazo inicial, o contrato somente será renovado mediante aceite expresso por escrito, podendo ser encerrado a qualquer momento mediante aviso simples de 30 dias sem multa.',
    });
  }

  if (/foro|comarca/i.test(lower)) {
    findings.push({
      clauseTitle: 'Foro de Eleição',
      excerpt: extractSnippet(/foro|comarca/i, 'Definição de foro judicial exclusivo em comarca específica.'),
      riskLevel: 'MEDIO',
      explanation: 'Foro distante do domicílio do consumidor ou contratante dificulta eventual defesa judicial e pode ser afastado em relações de consumo.',
      suggestedRewrite: 'Fica eleito o foro do domicílio do CONTRATANTE para dirimir eventuais controvérsias oriundas deste instrumento.',
    });
    cdcBasis.push('Art. 101, I do CDC — Nas ações de responsabilidade do fornecedor, a demanda pode ser proposta no domicílio do consumidor.');
  }

  if (/sinal|arras|cau[cç][aã]o|reten[cç][aã]o/i.test(lower)) {
    findings.push({
      clauseTitle: 'Sinal, Caução ou Retenção de Valores',
      excerpt: extractSnippet(/sinal|arras|cau[cç][aã]o|reten[cç][aã]o/i, 'Cláusula tratando de retenção de sinal ou caução.'),
      riskLevel: 'ALTO',
      explanation: 'A perda integral do sinal ou retenção sem prestação de contas clara gera desequilíbrio contratual.',
      suggestedRewrite: 'Em caso de desistência formal, eventual retenção limitar-se-á às despesas comprovadamente incorridas até a data do pedido, devolvendo-se o saldo em até 10 dias úteis.',
    });
  }

  if (/reajuste|igpm|igp-m|ipca|juros/i.test(lower)) {
    findings.push({
      clauseTitle: 'Índice de Reajuste e Encargos Moratórios',
      excerpt: extractSnippet(/reajuste|igp-?m|ipca|juros/i, 'Regra de correção monetária anual ou encargos por atraso.'),
      riskLevel: 'MEDIO',
      explanation: 'Índices voláteis (como IGP-M) ou multas moratórias acima de 2% em relações de consumo elevam significativamente o custo ao longo do tempo.',
      suggestedRewrite: 'O reajuste anual observará exclusivamente a variação acumulada do IPCA/IBGE. Em caso de atraso, aplicam-se multa moratória máxima de 2% e juros de 1% ao mês.',
    });
    cdcBasis.push('Art. 52, §1º do CDC — Multas de mora decorrentes do inadimplemento de obrigações não podem ser superiores a 2% do valor da prestação.');
  }

  if (findings.length === 0) {
    findings.push({
      clauseTitle: 'Revisão Geral de Obrigações e Prazos',
      excerpt: contractText.slice(0, 150).replace(/\s+/g, ' ').trim(),
      riskLevel: 'BAIXO',
      explanation: 'Não foram detectadas expressões clássicas de multa abusiva ou renovação silenciosa, mas vale confirmar prazo de entrega, forma de pagamento e hipótese de distrato.',
      suggestedRewrite: 'Recomenda-se incluir cláusula expressa de rescisão bilateral mediante aviso prévio de 30 dias sem ônus em caso de descumprimento.',
    });
  }

  const hasHigh = findings.some((f) => f.riskLevel === 'ALTO');
  const risk: 'ALTO' | 'MEDIO' | 'BAIXO' = hasHigh ? 'ALTO' : findings.some((f) => f.riskLevel === 'MEDIO') ? 'MEDIO' : 'BAIXO';

  const counterProposalMessage = [
    `Olá! Analisei a minuta do contrato enviado e tenho interesse em seguirmos com a assinatura, mas gostaria de alinhar ${findings.length} ajuste(s) pontual(is) para segurança de ambas as partes:`,
    '',
    ...findings.map((f, i) => `${i + 1}. ${f.clauseTitle}: ${f.suggestedRewrite}`),
    '',
    'Podemos atualizar a minuta com esses pontos para finalizarmos a assinatura? Obrigado(a)!',
  ].join('\n');

  return {
    mode: 'pro',
    protocolCode,
    risk,
    executiveVerdict:
      risk === 'ALTO'
        ? `Foram detectados ${findings.filter((f) => f.riskLevel === 'ALTO').length} ponto(s) de risco elevado que recomendam revisão escrita antes da assinatura.`
        : risk === 'MEDIO'
        ? `Contrato assinável após ajustes pontuais em ${findings.length} cláusula(s) de atenção.`
        : 'Contrato com estrutura equilibrada; confirme apenas valores, datas e recibo de assinatura.',
    clausesRiskTable: findings,
    cdcLegalBasis: Array.from(new Set(cdcBasis)),
    counterProposalMessage,
    negotiationChecklist: [
      'Confirmar se valores, prazos e entregas correspondem integralmente ao combinado por escrito.',
      'Exigir proporcionalidade e reciprocidade na cláusula de multa rescisória.',
      'Solicitar exclusão de renovação automática sem aceite prévio expresso.',
      'Guardar cópia assinada (ou assinatura eletrônica ICP/Gov.br) e comprovantes de pagamento.',
    ],
  };
}

// Handler padrão compatível com Serverless Vercel / Node.js
export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido. Utilize POST.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const { text, mode, unlockToken } = body || {};

    if (!text || typeof text !== 'string' || text.trim().length < 20) {
      return res.status(400).json({
        error: 'O texto do contrato é obrigatório e deve ter no mínimo 20 caracteres.'
      });
    }

    if (text.length > 25000) {
      return res.status(400).json({
        error: 'O texto excede o limite máximo permitido para análise.'
      });
    }

    if (mode === 'pro') {
      // Zero-Trust: NUNCA confia em flags do cliente (ex: is_unlocked: true); exige unlockToken HMAC assinado
      const verified = await verifyUnlockTokenForProduct(unlockToken, 'descomplica_contrato_pro');
      if (!verified) {
        return res.status(403).json({
          error: 'Acesso PRO bloqueado: pagamento PIX não verificado ou token expirado.'
        });
      }
      const proReport = buildDeterministicProReport(text, String(verified.protocol || 'TB-PRO'));
      return res.status(200).json(proReport);
    }

    const result = await processContractAnalysis(text);
    return res.status(200).json(result);
  } catch (err: any) {
    console.error('Erro no handler descomplica-contrato:', err);
    if (err.message === 'RATE_LIMIT') {
      return res.status(429).json({
        error: 'Limite de requisições temporariamente atingido. Por favor, aguarde alguns segundos e tente novamente.'
      });
    }
    return res.status(500).json({
      error: 'Ocorreu um erro interno ao processar a análise do contrato. Tente novamente em instantes.'
    });
  }
}
