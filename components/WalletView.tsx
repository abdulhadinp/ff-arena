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
  Copy,
  Check,
  ShieldCheck,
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
  const [manualRefId, setManualRefId] = useState('');
  const [senderNote, setSenderNote] = useState('');
  const [depositNotice, setDepositNotice] = useState('');
  const [depositBusy, setDepositBusy] = useState(false);
  const [copiedTransferId, setCopiedTransferId] = useState(false);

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

  async function handleCopyTransferId() {
    try {
      await navigator.clipboard.writeText(activeProviderConfig.qrMerchantId);
      setCopiedTransferId(true);
      setTimeout(() => setCopiedTransferId(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  }

  async function handleDepositSubmit(e: React.FormEvent) {
    e.preventDefault();
    setDepositNotice('');
    const numAmount = Number(depositAmount);
    if (!Number.isFinite(numAmount) || numAmount < activeProviderConfig.minDeposit) {
      setDepositNotice(
        `Minimum top-up for ${activeProviderConfig.name} is ${formatCurrency(activeProviderConfig.minDeposit, profile.region)}.`
      );
      return;
    }

    setDepositBusy(true);
    try {
      const res = await submitDeposit({
        amount: numAmount,
        provider: activeProviderConfig.id,
        referenceId: manualRefId,
        senderNote,
      });

      if (!res.ok) {
        setDepositNotice(res.message);
        return;
      }

      setManualRefId('');
      setSenderNote('');
      setDepositNotice(res.message);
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
          Two-bucket {regionCfg.currencyCode} balance with manual admin verification and an immutable ledger.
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
              Credited once an admin verifies your transfer reference ID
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
              Admin-approved manual payouts to eSewa, Khalti, or Bank / Fonepay
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
            <ArrowUpRight className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Manual Approval Top-Up & Withdraw Workspace */}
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
              Top-Up (Manual Approval)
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
              {/* Transfer Channel Selector */}
              <div className="space-y-2">
                <p className="text-xs text-zinc-400">
                  1. Choose {regionCfg.name} Transfer Channel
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
                          setDepositNotice('');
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
                  2. Top-Up Amount ({regionCfg.currencyCode})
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

              {/* Official QR / Transfer ID & Reference Submission */}
              <div className="p-4 rounded-xl bg-[#0b0d12] border border-white/[0.08] space-y-3.5">
                <div className="flex items-start gap-3.5">
                  <div className="w-16 h-16 rounded-xl bg-zinc-50 p-2 flex items-center justify-center shrink-0">
                    <QrCode className="w-12 h-12 text-zinc-950" />
                  </div>
                  <div className="text-xs space-y-1 min-w-0 flex-1">
                    <p className="font-semibold text-zinc-100">
                      {activeProviderConfig.qrAccountLabel}
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-amber-400 truncate">
                        {activeProviderConfig.qrMerchantId}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyTransferId}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[11px] text-zinc-200 cursor-pointer shrink-0"
                      >
                        {copiedTransferId ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-zinc-500 leading-relaxed">
                      Send {formatCurrency(Number(depositAmount) || 0, profile.region)} via{' '}
                      {activeProviderConfig.name}, then paste your receipt Reference ID below for
                      admin verification.
                    </p>
                  </div>
                </div>

                <div>
                  <label htmlFor="manual-ref-id" className="block text-[11px] text-zinc-400 mb-1">
                    3. Transaction Reference / Receipt ID *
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

                <div>
                  <label htmlFor="sender-note" className="block text-[11px] text-zinc-400 mb-1">
                    Sender Account / Mobile (Optional)
                  </label>
                  <input
                    id="sender-note"
                    type="text"
                    value={senderNote}
                    onChange={(e) => setSenderNote(e.target.value)}
                    placeholder="e.g. Sent from 9841234567"
                    className="w-full min-h-[40px] px-3 rounded-lg bg-[#111318] border border-white/10 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div className="flex items-start gap-2 text-[11px] text-zinc-400">
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Manual Approval Queue: Your request stays <strong className="text-amber-300">PENDING</strong> until an admin confirms the transfer and credits your Deposit Balance.
                </span>
              </div>

              {depositNotice && (
                <p className="text-xs text-amber-200 bg-amber-950/35 border border-amber-500/30 rounded-xl px-3.5 py-2.5 leading-relaxed">
                  {depositNotice}
                </p>
              )}

              <button
                type="submit"
                disabled={depositBusy}
                className="w-full min-h-[46px] rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                {depositBusy
                  ? 'Submitting...'
                  : `Submit ${activeProviderConfig.name} Top-Up for Approval`}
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
                  placeholder="e.g. eSewa 9841234567 (Aarav Gurung)"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="flex items-start gap-2 text-[11px] text-zinc-400">
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Requested winnings are reserved while an admin processes your manual payout. Rejected payouts are refunded automatically.
                </span>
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
                {withdrawBusy ? 'Submitting Payout...' : 'Request Withdrawal for Approval'}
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
              <option value="DEPOSIT">Top-Ups</option>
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
