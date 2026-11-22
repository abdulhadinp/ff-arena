import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';

const khaltiRequestSchema = z.object({
  amount: z.number().min(50, 'Minimum deposit is रू 50').max(100000, 'Maximum deposit is रू 100,000'),
  userId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_\-]+$/),
  customerName: z.string().min(2).max(80).default('FF Arena Player'),
  customerEmail: z.string().email().max(120).optional(),
  mode: z.enum(['GATEWAY', 'MANUAL_QR']).default('GATEWAY'),
  referenceId: z.string().max(80).optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = khaltiRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || 'Invalid Khalti request.' },
        { status: 400 }
      );
    }

    const { amount, userId, customerName, customerEmail, mode, referenceId } = parsed.data;
    const purchaseOrderId = `FF-KHL-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    if (mode === 'MANUAL_QR') {
      if (!referenceId || referenceId.trim().length < 4) {
        return NextResponse.json(
          { ok: false, error: 'Enter your Khalti Transaction ID from the receipt.' },
          { status: 400 }
        );
      }
      return NextResponse.json({
        ok: true,
        provider: 'KHALTI',
        mode: 'MANUAL_QR',
        transactionUuid: purchaseOrderId,
        referenceId: referenceId.trim(),
        amount,
        currency: 'NPR',
        status: 'PENDING',
        message: 'Manual Khalti QR reference submitted for admin verification.',
      });
    }

    const khaltiSecretKey = process.env.KHALTI_SECRET_KEY;
    const khaltiBaseUrl = process.env.KHALTI_API_BASE_URL || 'https://a.khalti.com/api/v2';
    const appUrl = process.env.APP_URL || 'http://localhost:3000';

    if (!khaltiSecretKey) {
      return NextResponse.json({
        ok: true,
        provider: 'KHALTI',
        mode: 'MANUAL_QR_FALLBACK',
        configured: false,
        transactionUuid: purchaseOrderId,
        amount,
        currency: 'NPR',
        status: 'PENDING',
        merchantAccount: 'khalti@ffarena.np (FF Arena Esports Pvt. Ltd.)',
        message:
          'Khalti live secret key is not set in server secrets yet. Scan the Khalti Merchant QR and submit your Transaction Reference ID for verification.',
      });
    }

    // Strict allowlist check on Khalti API endpoint host to prevent SSRF
    const parsedUrl = new URL(`${khaltiBaseUrl}/epayment/initiate/`);
    if (!['a.khalti.com', 'khalti.com', 'dev.khalti.com'].includes(parsedUrl.hostname)) {
      return NextResponse.json(
        { ok: false, error: 'Invalid Khalti gateway host configuration.' },
        { status: 500 }
      );
    }

    const khaltiRes = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: {
        Authorization: `Key ${khaltiSecretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        return_url: `${appUrl}/wallet?provider=khalti&tx=${purchaseOrderId}`,
        website_url: appUrl,
        amount: Math.round(amount * 100), // Paisa
        purchase_order_id: purchaseOrderId,
        purchase_order_name: `FF Arena Deposit (${userId})`,
        customer_info: {
          name: customerName,
          email: customerEmail || 'player@ffarena.np',
        },
      }),
    });

    const data = await khaltiRes.json();
    if (!khaltiRes.ok) {
      return NextResponse.json(
        { ok: false, error: data?.detail || 'Khalti initiation failed.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      provider: 'KHALTI',
      mode: 'GATEWAY',
      configured: true,
      transactionUuid: purchaseOrderId,
      pidx: data.pidx,
      paymentUrl: data.payment_url,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Failed to process Khalti payment request.' },
      { status: 500 }
    );
  }
}
