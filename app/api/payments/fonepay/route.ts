import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';

const fonepayRequestSchema = z.object({
  amount: z.number().min(100, 'Minimum Fonepay deposit is रू 100').max(100000, 'Maximum deposit is रू 100,000'),
  userId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_\-]+$/),
  mode: z.enum(['GATEWAY', 'MANUAL_QR']).default('GATEWAY'),
  referenceId: z.string().max(80).optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = fonepayRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || 'Invalid Fonepay request.' },
        { status: 400 }
      );
    }

    const { amount, userId, mode, referenceId } = parsed.data;
    const prn = `FF-FP-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    if (mode === 'MANUAL_QR') {
      if (!referenceId || referenceId.trim().length < 4) {
        return NextResponse.json(
          { ok: false, error: 'Enter your Fonepay / Bank Trace Reference ID.' },
          { status: 400 }
        );
      }
      return NextResponse.json({
        ok: true,
        provider: 'FONEPAY',
        mode: 'MANUAL_QR',
        transactionUuid: prn,
        referenceId: referenceId.trim(),
        amount,
        currency: 'NPR',
        status: 'PENDING',
        message: 'Manual Fonepay / Bank QR reference submitted for admin verification.',
      });
    }

    const merchantCode = process.env.FONEPAY_MERCHANT_CODE;
    const secretKey = process.env.FONEPAY_SECRET_KEY;
    const apiBaseUrl = process.env.FONEPAY_API_BASE_URL || 'https://dev-clientapi.fonepay.com';
    const appUrl = process.env.APP_URL || 'http://localhost:3000';

    if (!merchantCode || !secretKey) {
      return NextResponse.json({
        ok: true,
        provider: 'FONEPAY',
        mode: 'MANUAL_QR_FALLBACK',
        configured: false,
        transactionUuid: prn,
        amount,
        currency: 'NPR',
        status: 'PENDING',
        merchantAccount: 'FP-NP-8841209 (FF Arena Nepal — Nabil Bank QR)',
        message:
          'Fonepay merchant credentials are not configured in server secrets yet. Scan the Fonepay Dynamic QR and submit your Trace/Reference ID for instant admin verification.',
      });
    }

    const now = new Date();
    const dt = `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}/${now.getFullYear()}`;
    const r1 = `FF Arena Deposit`;
    const r2 = userId;
    const dvPayload = `${merchantCode},P,${prn},${amount},NPR,${dt},${r1},${r2},${appUrl}/wallet?provider=fonepay`;
    const dv = crypto.createHmac('sha512', secretKey).update(dvPayload).digest('hex');

    return NextResponse.json({
      ok: true,
      provider: 'FONEPAY',
      mode: 'GATEWAY',
      configured: true,
      transactionUuid: prn,
      redirectUrl: `${apiBaseUrl}/api/merchantRequest?PID=${encodeURIComponent(merchantCode)}&MD=P&PRN=${encodeURIComponent(prn)}&AMT=${amount}&CRN=NPR&DT=${encodeURIComponent(dt)}&R1=${encodeURIComponent(r1)}&R2=${encodeURIComponent(r2)}&DV=${dv}&RU=${encodeURIComponent(`${appUrl}/wallet?provider=fonepay`)}`,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Failed to process Fonepay payment request.' },
      { status: 500 }
    );
  }
}
