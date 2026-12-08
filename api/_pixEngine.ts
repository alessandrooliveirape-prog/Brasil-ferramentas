/**
 * Motor Zero-Trust de Pagamentos PIX (Mercado Pago + HMAC-SHA256 Stateless)
 * ToolBrasil (www.toolbrasil.com.br)
 */

export interface PixProductDef {
  id: string;
  amount: number;
  amountCents: number;
  title: string;
}

export const SITE_ID = 'toolbrasil';
export const SITE_URL = 'https://www.toolbrasil.com.br';
export const PIX_ORDER_TTL_MS = 30 * 60 * 1000;
export const PIX_UNLOCK_TTL_MS = 24 * 60 * 60 * 1000;
export const PIX_IDEMPOTENCY_WINDOW_MS = 15 * 60 * 1000;

export const PIX_PRODUCTS: Record<string, PixProductDef> = {
  descomplica_contrato_pro: {
    id: 'descomplica_contrato_pro',
    amount: 6.9,
    amountCents: 690,
    title: 'ToolBrasil — Descomplica Contrato PRO (Parecer Completo + Minuta de Contraproposta)',
  },
};

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const orderMutexMap = new Map<string, Promise<unknown>>();
const processedOrderIds = new Set<string>();

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export function isSafePublicImageUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed)) return true;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '[::1]' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return false;
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return false;
    if (a === 169 && b === 254) return false;
    if (a === 192 && b === 168) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
  }
  return true;
}

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecodeToString(str: string): string {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacSignBytes(message: string, secret: string): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return new Uint8Array(sig);
}

export async function computeIdempotencyKey(params: {
  site?: string;
  productId: string;
  resourceId?: string;
  email: string;
  nowMs?: number;
  secret: string;
}): Promise<string> {
  const bucket = Math.floor((params.nowMs ?? Date.now()) / PIX_IDEMPOTENCY_WINDOW_MS);
  const raw = `${params.site || SITE_ID}|${params.productId}|${params.resourceId || 'default'}|${params.email.trim().toLowerCase()}|${bucket}`;
  const sig = await hmacSignBytes(raw, params.secret);
  return Array.from(sig)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 36);
}

export async function signToken(payload: Record<string, unknown>, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const body = base64UrlEncodeBytes(enc.encode(JSON.stringify(payload)));
  const sig = base64UrlEncodeBytes(await hmacSignBytes(body, secret));
  return `${body}.${sig}`;
}

export async function verifyToken(
  token: string,
  secret: string,
  nowMs: number = Date.now()
): Promise<Record<string, any> | null> {
  if (typeof token !== 'string' || !token.includes('.') || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = base64UrlEncodeBytes(await hmacSignBytes(body, secret));
  if (!timingSafeEqualStr(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(base64UrlDecodeToString(body));
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < nowMs) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function verifyUnlockTokenForProduct(
  unlockToken: unknown,
  expectedProductId: string
): Promise<Record<string, any> | null> {
  const hmacSecret = String(process.env.PAYMENT_HMAC_SECRET || process.env.APP_SIGNING_SECRET || '').trim();
  if (!hmacSecret || typeof unlockToken !== 'string') return null;
  const verified = await verifyToken(unlockToken, hmacSecret);
  if (!verified || verified.kind !== 'unlock' || verified.site !== SITE_ID || verified.productId !== expectedProductId) {
    return null;
  }
  return verified;
}

export async function withOrderMutex<T>(orderId: string, fn: () => Promise<T>): Promise<T> {
  const prev = orderMutexMap.get(orderId) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current);
  orderMutexMap.set(orderId, chained);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (orderMutexMap.get(orderId) === chained) {
      orderMutexMap.delete(orderId);
    }
  }
}

export function checkRateLimit(key: string, maxRequests: number, windowMs = 60_000, nowMs = Date.now()): boolean {
  const entry = rateLimitMap.get(key);
  if (!entry || entry.resetAt <= nowMs) {
    rateLimitMap.set(key, { count: 1, resetAt: nowMs + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

export function resetPixTestState(): void {
  rateLimitMap.clear();
  orderMutexMap.clear();
  processedOrderIds.clear();
}

function getClientIp(req: any): string {
  const fwd = req?.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return String(req?.socket?.remoteAddress || 'unknown');
}

function parseJsonBody(req: any): Record<string, any> {
  if (!req?.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return typeof req.body === 'object' ? req.body : {};
}

function applyCorsHeaders(res: any): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
}

async function dispatchPaidAlert(order: {
  orderId: string;
  productId: string;
  amountCents: number;
  email: string;
}) {
  const protocol = `TB-${order.orderId.slice(0, 8).toUpperCase()}`;
  const product = PIX_PRODUCTS[order.productId];
  const amountBRL = `R$ ${(order.amountCents / 100).toFixed(2).replace('.', ',')}`;
  const tasks: Promise<unknown>[] = [];

  const tgToken = process.env.TELEGRAM_BOT_TOKEN;
  const tgChat = process.env.TELEGRAM_CHAT_ID;
  if (tgToken && tgChat) {
    const text = `💰 PIX APROVADO — ToolBrasil\n🔖 Protocolo: ${protocol}\n📦 Produto: ${product ? product.title : order.productId}\n💵 Valor: ${amountBRL}\n✉️ Comprador: ${order.email}`;
    tasks.push(
      fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: tgChat, text: text.slice(0, 3800) }),
      }).catch(() => null)
    );
  }
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    const toEmail = process.env.CONTACT_TO_EMAIL || process.env.ADMIN_EMAIL || 'alessandrooliveirape@gmail.com';
    const fromEmail = process.env.CONTACT_FROM_EMAIL || 'ToolBrasil <onboarding@resend.dev>';
    tasks.push(
      fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          reply_to: order.email,
          subject: `[ToolBrasil PIX] ${protocol} — ${amountBRL}`,
          html: `<h2>PIX Aprovado — ToolBrasil</h2><p><strong>Protocolo:</strong> ${escapeHtml(protocol)}</p><p><strong>Valor:</strong> ${escapeHtml(amountBRL)}</p><p><strong>Comprador:</strong> ${escapeHtml(order.email)}</p>`,
        }),
      }).catch(() => null)
    );
  }
  if (tasks.length > 0) await Promise.allSettled(tasks);
  return protocol;
}

export async function handlePixCreate(req: any, res: any) {
  applyCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Método não permitido.' });

  const ip = getClientIp(req);
  if (!checkRateLimit(`create:${ip}`, 15, 60_000)) {
    return res.status(429).json({ success: false, error: 'Muitas solicitações de PIX. Aguarde um instante.' });
  }

  const body = parseJsonBody(req);
  const isProd = process.env.NODE_ENV !== 'development';
  if (body.simulate === true && isProd) {
    return res.status(403).json({ success: false, error: 'Modo de simulação bloqueado em produção.' });
  }

  const productId = String(body.productId || 'descomplica_contrato_pro').trim();
  const product = PIX_PRODUCTS[productId];
  if (!product) return res.status(400).json({ success: false, error: 'Produto PIX inválido.' });

  const email = String(body.email || '').trim().toLowerCase();
  if (!isValidEmail(email)) {
    return res.status(400).json({ success: false, error: 'Informe um e-mail válido antes de gerar o PIX.' });
  }

  const mpAccessToken = String(process.env.MERCADOPAGO_ACCESS_TOKEN || '').trim();
  const hmacSecret = String(process.env.PAYMENT_HMAC_SECRET || process.env.APP_SIGNING_SECRET || '').trim();
  if (!mpAccessToken || mpAccessToken.includes('placeholder') || !hmacSecret || hmacSecret.length < 16) {
    return res.status(503).json({
      success: false,
      error: 'Gateway PIX indisponível no momento. Configure MERCADOPAGO_ACCESS_TOKEN e PAYMENT_HMAC_SECRET.',
    });
  }

  const resourceId = String(body.resourceId || 'contrato').trim().slice(0, 64);
  const nowMs = Date.now();
  const orderId = await computeIdempotencyKey({
    site: SITE_ID,
    productId,
    resourceId,
    email,
    nowMs,
    secret: hmacSecret,
  });
  const expiresAt = new Date(nowMs + PIX_ORDER_TTL_MS).toISOString();

  try {
    const mpRes = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mpAccessToken}`,
        'X-Idempotency-Key': orderId,
      },
      body: JSON.stringify({
        transaction_amount: product.amount,
        description: product.title,
        payment_method_id: 'pix',
        date_of_expiration: expiresAt,
        payer: { email, first_name: 'Cliente', last_name: 'ToolBrasil' },
        external_reference: orderId,
        notification_url: `${SITE_URL}/api/pix/webhook`,
      }),
    });

    const mpData = await mpRes.json().catch(() => ({}));
    const txData = mpData?.point_of_interaction?.transaction_data;
    if (!mpRes.ok || !txData?.qr_code) {
      return res.status(503).json({ success: false, error: 'Não foi possível gerar o QR Code PIX no Mercado Pago.' });
    }

    const externalId = String(mpData.id);
    const orderToken = await signToken(
      {
        kind: 'order',
        site: SITE_ID,
        orderId,
        externalId,
        productId,
        resourceId,
        email,
        amountCents: product.amountCents,
        iat: nowMs,
        exp: nowMs + PIX_ORDER_TTL_MS,
      },
      hmacSecret
    );

    return res.status(200).json({
      success: true,
      orderId,
      orderToken,
      externalId,
      productId,
      amount: product.amount,
      qrCode: txData.qr_code,
      qrCodeBase64: txData.qr_code_base64 ? `data:image/png;base64,${txData.qr_code_base64}` : '',
      expiresAt,
    });
  } catch {
    return res.status(503).json({ success: false, error: 'Erro de comunicação com o Mercado Pago.' });
  }
}

export async function handlePixStatus(req: any, res: any) {
  applyCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ isApproved: false, error: 'Método não permitido.' });

  const ip = getClientIp(req);
  if (!checkRateLimit(`status:${ip}`, 40, 60_000)) {
    return res.status(429).json({ isApproved: false, error: 'Muitas consultas de status.' });
  }

  const mpAccessToken = String(process.env.MERCADOPAGO_ACCESS_TOKEN || '').trim();
  const hmacSecret = String(process.env.PAYMENT_HMAC_SECRET || process.env.APP_SIGNING_SECRET || '').trim();
  if (!mpAccessToken || !hmacSecret) {
    return res.status(503).json({ isApproved: false, error: 'Gateway PIX indisponível.' });
  }

  const orderToken = String(req.query?.orderToken || '');
  const ctx = await verifyToken(orderToken, hmacSecret);
  if (!ctx || ctx.kind !== 'order' || ctx.site !== SITE_ID) {
    return res.status(401).json({ isApproved: false, error: 'Token de pedido inválido ou expirado.' });
  }

  const product = PIX_PRODUCTS[ctx.productId];
  if (!product) return res.status(400).json({ isApproved: false, error: 'Produto inválido.' });

  try {
    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(ctx.externalId)}`, {
      headers: { Authorization: `Bearer ${mpAccessToken}` },
    });
    const mpData = await mpRes.json().catch(() => ({}));
    const isPaid =
      mpRes.ok &&
      mpData?.status === 'approved' &&
      Number(mpData?.transaction_amount || 0) >= product.amount - 0.05 &&
      (!mpData?.external_reference || String(mpData.external_reference) === String(ctx.orderId));

    if (!isPaid) {
      return res.status(200).json({
        isApproved: false,
        status: mpData?.status || 'pending',
        orderId: ctx.orderId,
      });
    }

    const protocol = `TB-${String(ctx.orderId).slice(0, 8).toUpperCase()}`;
    await withOrderMutex(ctx.orderId, async () => {
      if (!processedOrderIds.has(ctx.orderId)) {
        processedOrderIds.add(ctx.orderId);
        await dispatchPaidAlert({
          orderId: ctx.orderId,
          productId: ctx.productId,
          amountCents: ctx.amountCents,
          email: ctx.email,
        });
      }
    });

    const nowMs = Date.now();
    const unlockToken = await signToken(
      {
        kind: 'unlock',
        site: SITE_ID,
        orderId: ctx.orderId,
        externalId: ctx.externalId,
        productId: ctx.productId,
        resourceId: ctx.resourceId,
        email: ctx.email,
        amountCents: ctx.amountCents,
        protocol,
        iat: nowMs,
        exp: nowMs + PIX_UNLOCK_TTL_MS,
      },
      hmacSecret
    );

    return res.status(200).json({
      isApproved: true,
      status: 'approved',
      orderId: ctx.orderId,
      productId: ctx.productId,
      resourceId: ctx.resourceId,
      protocol,
      unlockToken,
    });
  } catch {
    return res.status(502).json({ isApproved: false, error: 'Erro ao consultar status no gateway.' });
  }
}

export async function handlePixVerifyUnlock(req: any, res: any) {
  applyCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ valid: false, error: 'Método não permitido.' });

  const body = parseJsonBody(req);
  const expectedProduct = String(body.productId || 'descomplica_contrato_pro');
  const verified = await verifyUnlockTokenForProduct(body.unlockToken, expectedProduct);
  if (!verified) {
    return res.status(403).json({ valid: false, error: 'Token de desbloqueio inválido ou expirado.' });
  }

  return res.status(200).json({
    valid: true,
    orderId: verified.orderId,
    productId: verified.productId,
    resourceId: verified.resourceId,
    protocol: verified.protocol,
  });
}

export async function handlePixWebhook(req: any, res: any) {
  applyCorsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ received: false });

  const mpAccessToken = String(process.env.MERCADOPAGO_ACCESS_TOKEN || '').trim();
  const hmacSecret = String(process.env.PAYMENT_HMAC_SECRET || process.env.APP_SIGNING_SECRET || '').trim();
  if (!mpAccessToken || !hmacSecret) return res.status(503).json({ received: false });

  const webhookSecret = String(process.env.MERCADOPAGO_WEBHOOK_SECRET || '').trim();
  if (webhookSecret) {
    const sigHeader = String(req.headers?.['x-signature'] || '');
    const reqId = String(req.headers?.['x-request-id'] || '');
    const parts = Object.fromEntries(
      sigHeader.split(',').map((kv) => kv.trim().split('=').map((s) => s.trim()))
    );
    const dataId = String(req.query?.['data.id'] || '');
    if (!parts.ts || !parts.v1 || !dataId) {
      return res.status(401).json({ received: false, error: 'Assinatura ausente.' });
    }
    const manifest = `id:${dataId};request-id:${reqId};ts:${parts.ts};`;
    const expectedHex = Array.from(await hmacSignBytes(manifest, webhookSecret))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    if (!timingSafeEqualStr(String(parts.v1).toLowerCase(), expectedHex.toLowerCase())) {
      return res.status(401).json({ received: false, error: 'Assinatura inválida.' });
    }
  }

  const body = parseJsonBody(req);
  const paymentId = String(body?.data?.id || req.query?.['data.id'] || '').trim();
  if (!paymentId || !/^\d+$/.test(paymentId)) {
    return res.status(200).json({ received: true, ignored: true });
  }

  try {
    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Bearer ${mpAccessToken}` },
    });
    const mpData = await mpRes.json().catch(() => ({}));
    if (mpRes.ok && mpData?.status === 'approved' && mpData?.external_reference) {
      const orderId = String(mpData.external_reference);
      await withOrderMutex(orderId, async () => {
        if (!processedOrderIds.has(orderId)) {
          processedOrderIds.add(orderId);
          await dispatchPaidAlert({
            orderId,
            productId: 'descomplica_contrato_pro',
            amountCents: Math.round(Number(mpData.transaction_amount || 0) * 100),
            email: mpData?.payer?.email || 'cliente@toolbrasil.com.br',
          });
        }
      });
    }
    return res.status(200).json({ received: true });
  } catch {
    return res.status(502).json({ received: false });
  }
}
