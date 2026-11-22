import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { z } from 'zod';

const esewaRequestSchema = z.object({
  amount: z.number().min(50, 'Minimum deposit is रू 50').max(100000, 'Maximum deposit is रू 100,000'),
  userId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_\-]+$/),
  region: z.enum(['NP', 'BD']).default('NP'),
  mode: z.enum(['GATEWAY', 'MANUAL_QR']).default('GATEWAY'),
  referenceId: z.string().max(80).optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = esewaRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || 'Invalid deposit payload.' },
        { status: 400 }
      );
    }

    const { amount, userId, region, mode, referenceId } = parsed.data;
    const transactionUuid = `FF-ESW-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    if (mode === 'MANUAL_QR') {
      if (!referenceId || referenceId.trim().length < 4) {
        return NextResponse.json(
          { ok: false, error: 'Enter your eSewa Transaction Reference ID from the receipt.' },
          { status: 400 }
        );
      }
      return NextResponse.json({
        ok: true,
        provider: 'ESEWA',
        mode: 'MANUAL_QR',
        transactionUuid,
        referenceId: referenceId.trim(),
        amount,
        currency: region === 'NP' ? 'NPR' : 'BDT',
        status: 'PENDING',
        message: 'Manual eSewa QR reference submitted for admin verification.',
      });
    }

    const merchantCode = process.env.ESEWA_MERCHANT_CODE;
    const secretKey = process.env.ESEWA_SECRET_KEY;
    const apiBaseUrl = process.env.ESEWA_API_BASE_URL || 'https://rc-epay.esewa.com.np';
    const appUrl = process.env.APP_URL || 'http://localhost:3000';

    if (!merchantCode || !secretKey) {
      return NextResponse.json({
        ok: true,
        provider: 'ESEWA',
        mode: 'MANUAL_QR_FALLBACK',
        configured: false,
        transactionUuid,
        amount,
        currency: region === 'NP' ? 'NPR' : 'BDT',
        status: 'PENDING',
        merchantAccount: '9801122334 (FF Arena Nepal eSewa)',
        message:
          'eSewa merchant API keys are not configured in environment secrets yet. Use the Manual QR + Transaction Reference ID flow below so an admin can verify and credit your Deposit Balance.',
      });
    }

    const signedFieldNames = 'total_amount,transaction_uuid,product_code';
    const signaturePayload = `total_amount=${amount},transaction_uuid=${transactionUuid},product_code=${merchantCode}`;
    const signature = crypto
      .createHmac('sha256', secretKey)
      .update(signaturePayload)
      .digest('base64');

    return NextResponse.json({
      ok: true,
      provider: 'ESEWA',
      mode: 'GATEWAY',
      configured: true,
      transactionUuid,
      checkoutUrl: `${apiBaseUrl}/api/epay/main/v2/form`,
      formFields: {
        amount: String(amount),
        tax_amount: '0',
        total_amount: String(amount),
        transaction_uuid: transactionUuid,
        product_code: merchantCode,
        product_service_charge: '0',
        product_delivery_charge: '0',
        success_url: `${appUrl}/wallet?provider=esewa&status=success&tx=${transactionUuid}`,
        failure_url: `${appUrl}/wallet?provider=esewa&status=failed&tx=${transactionUuid}`,
        signed_field_names: signedFieldNames,
        signature,
      },
      userId,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Failed to process eSewa payment request.' },
      { status: 500 }
    );
  }
}
