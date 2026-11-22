'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  QrCode,
  ReceiptText,
  CheckCircle2,
  Clock,
  XCircle,
  Wallet as WalletIcon,
} from 'lucide-react';
import { useArena } from './ArenaProvider';
import { formatCurrency, REGION_CONFIGS } from '@/lib/localization';
import type { PaymentProvider, WalletTxType } from '@/lib/types';

export function WalletView() {
  const { profile, ledger, submitDeposit, requestWithdrawal } = useArena();

  const regionCfg = REGION_CONFIGS[profile.region];
  const providers = regionCfg.paymentProviders;

  const [actionTab, setActionTab] = useState<'deposit' | 'withdraw'>('deposit');
  const [selectedProvider, setSelectedProvider] = useState<PaymentProvider>(providers[0].id);
  const [depositAmount, setDepositAmount] = useState<string>('500');
  const [depositMode, setDepositMode] = useState<'GATEWAY' | 'MANUAL_QR'>('GATEWAY');
  const [manualRefId, setManualRefId] = useState('');
  const [gatewayNotice, setGatewayNotice] = useState('');
  const [depositBusy, setDepositBusy] = useState(false);

  const [withdrawAmount, setWithdrawAmount] = useState<string>('500');
  const [withdrawProvider, setWithdrawProvider] = useState<PaymentProvider>(providers[0].id);
  const [withdrawDestination, setWithdrawDestination] = useState('');
  const [withdrawError, setWithdrawError] = useState('');
  const [withdrawBusy, setWithdrawBusy] = useState(false);

  const [ledgerFilter, setLedgerFilter] = useState<'ALL' | WalletTxType>('ALL');

  const activeProviderConfig =
    providers.find((p) => p.id === selectedProvider) || providers[0];

  const myLedger = useMemo(() => {
    return ledger
      .filter((tx) => tx.userId === profile.uid)
      .filter((tx) => ledgerFilter === 'ALL' || tx.type === ledgerFilter);
  }, [ledger, profile.uid, ledgerFilter]);

  async function handleDepositSubmit(e: React.FormEvent) {
    e.preventDefault();
    setGatewayNotice('');
    const numAmount = Number(depositAmount);
    if (!Number.isFinite(numAmount) || numAmount < activeProviderConfig.minDeposit) {
      setGatewayNotice(
        `Minimum deposit for ${activeProviderConfig.name} is ${formatCurrency(activeProviderConfig.minDeposit, profile.region)}.`
      );
      return;
    }

    setDepositBusy(true);
    try {
      const res = await submitDeposit({
        amount: numAmount,
        provider: activeProviderConfig.id,
        mode: depositMode,
        referenceId: depositMode === 'MANUAL_QR' ? manualRefId : undefined,
      });

      if (!res.ok) {
        setGatewayNotice(res.message);
        return;
      }

      if (res.fallbackToManualQr) {
        setDepositMode('MANUAL_QR');
        setGatewayNotice(res.message);
      } else {
        setManualRefId('');
        setGatewayNotice(res.message);
      }
    } finally {
      setDepositBusy(false);
    }
  }

  async function handleWithdrawSubmit(e: React.FormEvent) {
    e.preventDefault();
    setWithdrawError('');
    const numAmount = Number(withdrawAmount);
    if (!Number.isFinite(numAmount) || numAmount < 200) {
      setWithdrawError('Minimum withdrawal is रू 200.');
      return;
    }
    setWithdrawBusy(true);
    try {
      const res = await requestWithdrawal({
        amount: numAmount,
        provider: withdrawProvider,
        destination: withdrawDestination,
      });
      if (!res.ok) {
        setWithdrawError(res.error || 'Withdrawal request failed.');
      } else {
        setWithdrawDestination('');
      }
    } finally {
      setWithdrawBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-zinc-50 tracking-wide">
          Arena Wallet
        </h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          Two-bucket {regionCfg.currencyCode} balance secured by immutable Firestore ledger checks.
        </p>
      </div>

      {/* Two-Bucket Balance Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-6 rounded-2xl border border-white/[0.08] bg-[#111318] flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs text-zinc-400">Deposit Balance (Tournament Entries)</p>
            <p className="font-mono-tabular text-3xl font-bold text-zinc-50">
              {formatCurrency(profile.depositBalance, profile.region)}
            </p>
            <p className="text-[11px] text-zinc-500">
              Usable for Battle Royale & Clash Squad entry fees
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-orange-500/10 border border-orange-500/25 flex items-center justify-center text-orange-400 shrink-0">
            <WalletIcon className="w-6 h-6" />
          </div>
        </div>

        <div className="p-6 rounded-2xl border border-white/[0.08] bg-[#111318] flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs text-zinc-400">Winning Balance (Withdrawable Prizes)</p>
            <p className="font-mono-tabular text-3xl font-bold text-amber-400">
              {formatCurrency(profile.winningBalance, profile.region)}
            </p>
            <p className="text-[11px] text-zinc-500">
              Withdraw directly to eSewa, Khalti, or Bank / Fonepay QR
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
            <ArrowUpRight className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Deposit & Withdraw Action Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#111318] p-6 space-y-5">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#0b0d12] border border-white/[0.06]">
            <button
              type="button"
              onClick={() => setActionTab('deposit')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                actionTab === 'deposit'
                  ? 'bg-orange-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Add Money
            </button>
            <button
              type="button"
              onClick={() => setActionTab('withdraw')}
              className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                actionTab === 'withdraw'
                  ? 'bg-orange-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Withdraw Winnings
            </button>
          </div>

          {actionTab === 'deposit' ? (
            <form onSubmit={handleDepositSubmit} className="space-y-4">
              {/* Payment Provider Selector */}
              <div className="space-y-2">
                <p className="text-xs text-zinc-400">
                  Select {regionCfg.name} Payment Gateway
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {providers.map((prov) => {
                    const active = activeProviderConfig.id === prov.id;
                    return (
                      <button
                        key={prov.id}
                        type="button"
                        onClick={() => {
                          setSelectedProvider(prov.id);
                          setGatewayNotice('');
                        }}
                        className={`min-h-[44px] px-2 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-orange-500/15 border-orange-500/60 text-zinc-50'
                            : 'bg-[#0b0d12] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {prov.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Amount Input + Quick Chips */}
              <div className="space-y-2">
                <label htmlFor="deposit-amount" className="block text-xs text-zinc-400">
                  Deposit Amount ({regionCfg.currencyCode})
                </label>
                <input
                  id="deposit-amount"
                  type="number"
                  min={activeProviderConfig.minDeposit}
                  max={100000}
                  required
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-base text-zinc-50 focus:outline-none focus:border-orange-500"
                />
                <div className="flex flex-wrap gap-2">
                  {[100, 250, 500, 1000, 2000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDepositAmount(String(preset))}
                      className="px-2.5 py-1 rounded-lg bg-[#171a21] hover:bg-[#1f232d] border border-white/[0.08] font-mono-tabular text-[11px] text-zinc-300 cursor-pointer"
                    >
                      {regionCfg.currencySymbol} {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Flow Mode Switch */}
              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-zinc-400">Verification Method</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setDepositMode('GATEWAY')}
                    className={`cursor-pointer ${
                      depositMode === 'GATEWAY' ? 'text-orange-400 font-semibold' : 'text-zinc-500'
                    }`}
                  >
                    Instant API
                  </button>
                  <span className="text-zinc-700">/</span>
                  <button
                    type="button"
                    onClick={() => setDepositMode('MANUAL_QR')}
                    className={`cursor-pointer ${
                      depositMode === 'MANUAL_QR' ? 'text-orange-400 font-semibold' : 'text-zinc-500'
                    }`}
                  >
                    Manual QR + Ref ID
                  </button>
                </div>
              </div>

              {depositMode === 'MANUAL_QR' && (
                <div className="p-4 rounded-xl bg-[#0b0d12] border border-white/[0.08] space-y-3">
                  <div className="flex items-center gap-3.5">
                    <div className="w-16 h-16 rounded-xl bg-zinc-50 p-2 flex items-center justify-center shrink-0">
                      <QrCode className="w-12 h-12 text-zinc-950" />
                    </div>
                    <div className="text-xs space-y-0.5">
                      <p className="font-semibold text-zinc-100">
                        {activeProviderConfig.qrAccountLabel}
                      </p>
                      <p className="font-mono-tabular text-amber-400">
                        ID: {activeProviderConfig.qrMerchantId}
                      </p>
                      <p className="text-zinc-500">
                        Scan QR or transfer, then enter your receipt Reference ID below.
                      </p>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="manual-ref-id" className="block text-[11px] text-zinc-400 mb-1">
                      Transaction Reference ID
                    </label>
                    <input
                      id="manual-ref-id"
                      type="text"
                      required
                      value={manualRefId}
                      onChange={(e) => setManualRefId(e.target.value)}
                      placeholder="e.g. ESW-90481203 or KHL-883910"
                      className="w-full min-h-[42px] px-3 rounded-lg bg-[#111318] border border-white/10 font-mono-tabular text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                    />
                  </div>
                </div>
              )}

              {gatewayNotice && (
                <p className="text-xs text-amber-200 bg-amber-950/35 border border-amber-500/30 rounded-xl px-3.5 py-2.5 leading-relaxed">
                  {gatewayNotice}
                </p>
              )}

              <button
                type="submit"
                disabled={depositBusy}
                className="w-full min-h-[46px] rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                {depositBusy
                  ? 'Processing...'
                  : depositMode === 'MANUAL_QR'
                    ? `Submit ${activeProviderConfig.name} QR Reference`
                    : `Pay via ${activeProviderConfig.name}`}
              </button>
            </form>
          ) : (
            <form onSubmit={handleWithdrawSubmit} className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs text-zinc-400">Payout Channel</p>
                <div className="grid grid-cols-3 gap-2">
                  {providers.map((prov) => (
                    <button
                      key={prov.id}
                      type="button"
                      onClick={() => setWithdrawProvider(prov.id)}
                      className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        withdrawProvider === prov.id
                          ? 'bg-orange-500/15 border-orange-500/60 text-zinc-50'
                          : 'bg-[#0b0d12] border-white/[0.08] text-zinc-400'
                      }`}
                    >
                      {prov.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="withdraw-amount" className="block text-xs text-zinc-400 mb-1">
                  Amount ({regionCfg.currencyCode}) — Available:{' '}
                  <span className="font-mono-tabular text-amber-400">
                    {formatCurrency(profile.winningBalance, profile.region)}
                  </span>
                </label>
                <input
                  id="withdraw-amount"
                  type="number"
                  min={200}
                  max={profile.winningBalance}
                  required
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 font-mono-tabular text-base text-zinc-50 focus:outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label htmlFor="withdraw-dest" className="block text-xs text-zinc-400 mb-1">
                  {withdrawProvider} ID or Bank Account / QR Details
                </label>
                <input
                  id="withdraw-dest"
                  type="text"
                  required
                  value={withdrawDestination}
                  onChange={(e) => setWithdrawDestination(e.target.value)}
                  placeholder="e.g. eSewa 9841234567 or Nabil Bank A/C"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                />
              </div>

              {withdrawError && (
                <p className="text-xs text-red-400 bg-red-950/40 border border-red-500/30 rounded-lg px-3 py-2">
                  {withdrawError}
                </p>
              )}

              <button
                type="submit"
                disabled={withdrawBusy}
                className="w-full min-h-[46px] rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                {withdrawBusy ? 'Submitting Payout...' : 'Request Withdrawal'}
              </button>
            </form>
          )}
        </section>

        {/* Immutable Wallet Ledger */}
        <section className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#111318] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-bold text-zinc-50 flex items-center gap-2">
              <ReceiptText className="w-5 h-5 text-orange-400" />
              Immutable Wallet Ledger
            </h2>

            <select
              aria-label="Filter ledger transactions"
              value={ledgerFilter}
              onChange={(e) => setLedgerFilter(e.target.value as 'ALL' | WalletTxType)}
              className="min-h-[38px] px-3 rounded-lg bg-[#0b0d12] border border-white/[0.08] text-xs text-zinc-200 focus:outline-none focus:border-orange-500"
            >
              <option value="ALL">All Activity</option>
              <option value="DEPOSIT">Deposits</option>
              <option value="ENTRY_FEE">Entry Fees</option>
              <option value="PRIZE_CREDIT">Prizes</option>
              <option value="REFUND">Refunds</option>
              <option value="WITHDRAWAL">Withdrawals</option>
            </select>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {myLedger.length === 0 ? (
              <p className="text-xs text-zinc-500 py-8 text-center">
                No transactions recorded for this filter.
              </p>
            ) : (
              myLedger.map((tx) => {
                const isCredit =
                  tx.type === 'DEPOSIT' || tx.type === 'PRIZE_CREDIT' || tx.type === 'REFUND';
                return (
                  <div
                    key={tx.id}
                    className="py-3.5 flex items-start justify-between gap-4 text-xs"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          isCredit
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-100 truncate">{tx.description}</p>
                        <p
                          suppressHydrationWarning
                          className="text-[11px] text-zinc-500 mt-0.5 font-mono-tabular"
                        >
                          {tx.provider} · {tx.referenceId || tx.id} ·{' '}
                          {new Date(tx.createdAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                        {tx.adminNote && (
                          <p className="text-[11px] text-zinc-400 mt-0.5">Note: {tx.adminNote}</p>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono-tabular font-bold text-sm ${
                          isCredit ? 'text-emerald-400' : 'text-zinc-200'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatCurrency(tx.amount, profile.region)}
                      </p>
                      <p
                        className={`text-[11px] font-medium mt-0.5 inline-flex items-center gap-1 ${
                          tx.status === 'APPROVED' || tx.status === 'COMPLETED'
                            ? 'text-emerald-400'
                            : tx.status === 'PENDING'
                              ? 'text-amber-400'
                              : 'text-red-400'
                        }`}
                      >
                        {tx.status === 'APPROVED' || tx.status === 'COMPLETED' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : tx.status === 'PENDING' ? (
                          <Clock className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        {tx.status}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
