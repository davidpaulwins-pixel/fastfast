import crypto from 'node:crypto';

const PAYSTACK_BASE = (process.env.PAYSTACK_API_BASE || 'https://api.paystack.co').replace(/\/+$/, '');

export function paystackConfigured() {
  const key = process.env.PAYSTACK_SECRET_KEY || '';
  return key.startsWith('sk_');
}

async function request(path, { method = 'GET', body } = {}) {
  const key = process.env.PAYSTACK_SECRET_KEY || '';
  if (!key.startsWith('sk_')) {
    const error = new Error('Paystack is not connected on this server yet.');
    error.status = 503;
    throw error;
  }

  let response;
  try {
    response = await fetch(`${PAYSTACK_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (cause) {
    const error = new Error('Could not reach Paystack. Check your internet connection and try again.');
    error.status = 502;
    error.cause = cause;
    throw error;
  }

  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { status: false, message: text || `Paystack returned HTTP ${response.status}` };
  }

  if (!response.ok || payload.status === false) {
    const error = new Error(payload.message || `Paystack request failed (HTTP ${response.status}).`);
    error.status = response.status === 401 || response.status === 403 ? 502 : 502;
    error.paystackStatus = response.status;
    error.paystack = payload;
    throw error;
  }

  return payload.data ?? payload;
}

export function initializeTransaction({ email, amountKobo, reference, callbackUrl, metadata }) {
  return request('/transaction/initialize', {
    method: 'POST',
    body: {
      email,
      amount: amountKobo,
      reference,
      callback_url: callbackUrl,
      metadata,
    },
  });
}

export function verifyTransaction(reference) {
  return request(`/transaction/verify/${encodeURIComponent(reference)}`);
}

export function listBanks() {
  return request('/bank?country=nigeria&currency=NGN&perPage=100');
}

export function resolveAccountNumber(accountNumber, bankCode) {
  return request(
    `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
  );
}

export function createTransferRecipient({ name, accountNumber, bankCode }) {
  return request('/transferrecipient', {
    method: 'POST',
    body: {
      type: 'nuban',
      name,
      account_number: accountNumber,
      bank_code: bankCode,
      currency: 'NGN',
    },
  });
}

export function initiateTransfer({ amountKobo, recipient, reason, reference }) {
  return request('/transfer', {
    method: 'POST',
    body: {
      source: 'balance',
      amount: amountKobo,
      recipient,
      reason,
      reference,
    },
  });
}

export function finalizeTransfer({ transferCode, otp }) {
  return request('/transfer/finalize_transfer', {
    method: 'POST',
    body: { transfer_code: transferCode, otp },
  });
}

export function resendTransferOtp(transferCode) {
  return request('/transfer/resend_otp', {
    method: 'POST',
    body: { transfer_code: transferCode, reason: 'resend_otp' },
  });
}

export function verifyTransfer(reference) {
  return request(`/transfer/${encodeURIComponent(reference)}`);
}

export function isValidWebhookSignature(rawBody, signature) {
  const key = process.env.PAYSTACK_SECRET_KEY || '';
  if (!key || !signature || !Buffer.isBuffer(rawBody)) return false;
  const expected = crypto.createHmac('sha512', key).update(rawBody).digest('hex');
  const provided = Buffer.from(String(signature), 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');
  return provided.length === expectedBuffer.length && crypto.timingSafeEqual(provided, expectedBuffer);
}
