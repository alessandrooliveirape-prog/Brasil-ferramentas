import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkRateLimit,
  computeIdempotencyKey,
  escapeHtml,
  handlePixCreate,
  handlePixStatus,
  isSafePublicImageUrl,
  resetPixTestState,
  signToken,
  verifyToken,
} from '../api/_pixEngine';
import descomplicaHandler from '../api/descomplica-contrato';

const TEST_SECRET = 'test-hmac-secret-toolbrasil-2026-abcdef0123456789';
const TEST_MP_TOKEN = 'APP_USR-test-tb-token-777777';

function createMockRes() {
  return {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: null as any,
    setHeader(k: string, v: string) {
      this.headers[k] = v;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(data: any) {
      this.body = data;
      return this;
    },
    end() {
      return this;
    },
  };
}

test('Layer 1 (Unit): HMAC sign/verify, SSRF guard, HTML escaping & rate limit', async () => {
  resetPixTestState();
  const tok = await signToken({ kind: 'unlock', site: 'toolbrasil', exp: Date.now() + 60_000 }, TEST_SECRET);
  assert.equal((await verifyToken(tok, TEST_SECRET))?.site, 'toolbrasil');
  assert.equal(await verifyToken(tok.slice(0, -2) + 'zz', TEST_SECRET), null);
  assert.equal(isSafePublicImageUrl('https://toolbrasil.com.br/logo.png'), true);
  assert.equal(isSafePublicImageUrl('https://127.0.0.1/secret'), false);
  assert.equal(isSafePublicImageUrl('https://169.254.169.254/latest/meta-data/'), false);
  assert.equal(escapeHtml('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  assert.equal(checkRateLimit('tb:rl', 1, 60_000), true);
  assert.equal(checkRateLimit('tb:rl', 1, 60_000), false);
});

test('Layer 2 (Idempotency): deterministic 15-min idempotency key', async () => {
  const now = 1_800_000_000_000;
  const k1 = await computeIdempotencyKey({ productId: 'descomplica_contrato_pro', resourceId: 'c1', email: 'a@tb.com', nowMs: now, secret: TEST_SECRET });
  const k2 = await computeIdempotencyKey({ productId: 'descomplica_contrato_pro', resourceId: 'c1', email: 'A@TB.COM', nowMs: now + 10_000, secret: TEST_SECRET });
  assert.equal(k1, k2);
});

test('Layer 3 (Race Condition): parallel Promise.all status polls dispatch Telegram once', async () => {
  resetPixTestState();
  process.env.MERCADOPAGO_ACCESS_TOKEN = TEST_MP_TOKEN;
  process.env.PAYMENT_HMAC_SECRET = TEST_SECRET;
  process.env.TELEGRAM_BOT_TOKEN = 'tg-token';
  process.env.TELEGRAM_CHAT_ID = '99999';

  const origFetch = globalThis.fetch;
  let tgCalls = 0;
  globalThis.fetch = (async (url: any) => {
    const u = String(url);
    if (u.includes('api.mercadopago.com/v1/payments/333444')) {
      return new Response(
        JSON.stringify({ id: 333444, status: 'approved', transaction_amount: 6.9, external_reference: 'tb-race-1' }),
        { status: 200 }
      );
    }
    if (u.includes('api.telegram.org')) {
      await new Promise((r) => setTimeout(r, 20));
      tgCalls += 1;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    return new Response('{}', { status: 200 });
  }) as any;

  try {
    const orderToken = await signToken(
      {
        kind: 'order',
        site: 'toolbrasil',
        orderId: 'tb-race-1',
        externalId: '333444',
        productId: 'descomplica_contrato_pro',
        resourceId: 'contrato-locacao',
        email: 'cli@tb.com',
        amountCents: 690,
        iat: Date.now(),
        exp: Date.now() + 60_000,
      },
      TEST_SECRET
    );

    const results = await Promise.all(
      Array.from({ length: 5 }, async () => {
        const res = createMockRes();
        await handlePixStatus({ method: 'GET', headers: {}, query: { orderToken } }, res);
        return res;
      })
    );

    results.forEach((r) => {
      assert.equal(r.statusCode, 200);
      assert.equal(r.body.isApproved, true);
    });
    assert.equal(tgCalls, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Layer 4 (Security / Pentest): prod blocks simulate=true (403), missing MP token (503), and PRO endpoint rejects forged/client unlock bypass (403)', async () => {
  resetPixTestState();
  process.env.NODE_ENV = 'production';
  process.env.MERCADOPAGO_ACCESS_TOKEN = TEST_MP_TOKEN;
  process.env.PAYMENT_HMAC_SECRET = TEST_SECRET;

  const simRes = createMockRes();
  await handlePixCreate({ method: 'POST', headers: {}, body: { productId: 'descomplica_contrato_pro', email: 'x@y.com', simulate: true } }, simRes);
  assert.equal(simRes.statusCode, 403);

  process.env.MERCADOPAGO_ACCESS_TOKEN = '';
  const noMpRes = createMockRes();
  await handlePixCreate({ method: 'POST', headers: {}, body: { productId: 'descomplica_contrato_pro', email: 'x@y.com' } }, noMpRes);
  assert.equal(noMpRes.statusCode, 503);
  assert.equal(JSON.stringify(noMpRes.body).includes('SIM-'), false);

  const bypassRes = createMockRes();
  await descomplicaHandler(
    {
      method: 'POST',
      body: {
        text: 'Cláusula 10: Em caso de rescisão antecipada será cobrada multa de 50% do saldo total e renovação automática.',
        mode: 'pro',
        is_unlocked: true,
        unlockToken: 'forged.token',
      },
    },
    bypassRes
  );
  assert.equal(bypassRes.statusCode, 403);
});

test('Layer 5 (E2E): create PIX (R$ 6,90) -> approved status -> unlock Descomplica Contrato PRO report', async () => {
  resetPixTestState();
  process.env.NODE_ENV = 'production';
  process.env.MERCADOPAGO_ACCESS_TOKEN = TEST_MP_TOKEN;
  process.env.PAYMENT_HMAC_SECRET = TEST_SECRET;

  const origFetch = globalThis.fetch;
  let idempKey = '';
  let sentAmount = 0;

  globalThis.fetch = (async (url: any, init: any = {}) => {
    const u = String(url);
    if (u === 'https://api.mercadopago.com/v1/payments' && init.method === 'POST') {
      idempKey = init.headers['X-Idempotency-Key'];
      sentAmount = JSON.parse(init.body).transaction_amount;
      return new Response(
        JSON.stringify({
          id: 444555,
          status: 'pending',
          point_of_interaction: { transaction_data: { qr_code: '000201PIXTB...', qr_code_base64: 'iVBORw0KGgo=' } },
        }),
        { status: 201 }
      );
    }
    if (u.includes('api.mercadopago.com/v1/payments/444555')) {
      return new Response(
        JSON.stringify({ id: 444555, status: 'approved', transaction_amount: 6.9, external_reference: idempKey }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as any;

  try {
    const createRes = createMockRes();
    await handlePixCreate(
      { method: 'POST', headers: {}, body: { productId: 'descomplica_contrato_pro', email: 'comprador@tb.com', amount: 0.01 } },
      createRes
    );
    assert.equal(createRes.statusCode, 200);
    assert.equal(sentAmount, 6.9);

    const statusRes = createMockRes();
    await handlePixStatus({ method: 'GET', headers: {}, query: { orderToken: createRes.body.orderToken } }, statusRes);
    assert.equal(statusRes.statusCode, 200);
    assert.equal(statusRes.body.isApproved, true);

    const proRes = createMockRes();
    await descomplicaHandler(
      {
        method: 'POST',
        body: {
          text: 'Cláusula 8: Multa de 50% por rescisão antecipada, renovação automática anual e foro de eleição em São Paulo com perda do sinal.',
          mode: 'pro',
          unlockToken: statusRes.body.unlockToken,
        },
      },
      proRes
    );
    assert.equal(proRes.statusCode, 200);
    assert.equal(proRes.body.mode, 'pro');
    assert.equal(proRes.body.risk, 'ALTO');
    assert.ok(Array.isArray(proRes.body.clausesRiskTable) && proRes.body.clausesRiskTable.length >= 2);
    assert.ok(typeof proRes.body.counterProposalMessage === 'string' && proRes.body.counterProposalMessage.length > 40);
  } finally {
    globalThis.fetch = origFetch;
  }
});
