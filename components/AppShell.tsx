'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Trophy,
  Crosshair,
  Users,
  Wallet,
  UserCircle2,
  ShieldAlert,
  X,
  CheckCircle2,
  AlertCircle,
  Info,
  LogOut,
  Mail,
  Lock,
} from 'lucide-react';
import { useArena } from './ArenaProvider';
import { t } from '@/lib/localization';

export type MainTab = 'lobby' | 'matches' | 'teams' | 'wallet' | 'profile';

interface AppShellProps {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
  children: React.ReactNode;
}

export function AppShell({ activeTab, onTabChange, children }: AppShellProps) {
  const {
    authUser,
    profile,
    effectiveAccountStatus,
    canAccessAdmin,
    toasts,
    dismissToast,
    loginWithGoogle,
    loginWithApple,
    loginWithEmail,
    signupWithEmail,
    logout,
  } = useArena();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const lang = profile.language;

  const navItems: Array<{ id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'lobby', label: t(lang, 'navLobby'), icon: Trophy },
    { id: 'matches', label: t(lang, 'navMyMatches'), icon: Crosshair },
    { id: 'teams', label: t(lang, 'navTeams'), icon: Users },
    { id: 'wallet', label: t(lang, 'navWallet'), icon: Wallet },
    { id: 'profile', label: t(lang, 'navProfile'), icon: UserCircle2 },
  ];

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    if (!emailInput.trim() || passwordInput.length < 6) {
      setAuthError('Enter a valid email and a password of at least 6 characters.');
      return;
    }
    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        await loginWithEmail(emailInput, passwordInput);
      } else {
        await signupWithEmail(emailInput, passwordInput, nameInput);
      }
      setAuthModalOpen(false);
      setEmailInput('');
      setPasswordInput('');
      setNameInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#090a0d] text-zinc-100 flex flex-col">
      {/* 3-Zone Top Bar Contract (52px compact on mobile, 64px on desktop) */}
      <header className="sticky top-0 z-40 h-[52px] md:h-16 bg-[#090a0d]/92 backdrop-blur-md border-b border-white/[0.08] no-print">
        <div className="max-w-7xl mx-auto h-full px-4 md:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => onTabChange('lobby')}
            className="font-display text-2xl font-bold tracking-wider text-zinc-50 hover:text-orange-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            FF ARENA
          </button>

          {/* Zone 2: 5 Concise Single-Line Desktop Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`relative py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active ? 'text-zinc-50' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-orange-500 rounded-full" />
                  )}
                </button>
              );
            })}
            {canAccessAdmin && (
              <Link
                href="/admin"
                className="py-2 text-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
              >
                {t(lang, 'navAdmin')}
              </Link>
            )}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            {authUser ? (
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#171a21] hover:bg-[#1f232d] border border-white/10 text-xs font-semibold text-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-zinc-400" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-zinc-950 font-semibold text-xs tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t(lang, 'signIn')}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Real-time Account Restriction Notice (ACTIVE accounts see nothing) */}
      {effectiveAccountStatus !== 'ACTIVE' && (
        <div
          role="alert"
          className="bg-red-950/60 border-b border-red-500/30 px-4 py-3 text-sm text-red-100 no-print"
        >
          <div className="max-w-7xl mx-auto flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                Account Status: {effectiveAccountStatus.replace('_', ' ')}
              </p>
              <p className="text-xs text-red-200/85">
                {profile.statusReason ||
                  'Tournament registrations, withdrawals, and Room ID reveals are currently restricted.'}
                {profile.suspensionExpiresAt
                  ? ` Suspension expires: ${new Date(profile.suspensionExpiresAt).toLocaleString()}.`
                  : ''}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area (padded bottom on mobile for 64px tab bar) */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-5 pb-24 md:pb-12">
        {children}
      </main>

      {/* Mobile Fixed Bottom Navigation (64px height; 52 + 64 = 116px <= 15% of 844px) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#0d0f14]/95 backdrop-blur-md border-t border-white/[0.08] no-print"
      >
        <div className="grid grid-cols-5 h-full max-w-lg mx-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] gap-1 transition-colors cursor-pointer ${
                  active ? 'text-orange-400' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Stack */}
      <div
        aria-live="polite"
        className="fixed top-16 md:top-20 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none no-print"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl border text-sm shadow-xl bg-[#14171f] ${
              toast.tone === 'success'
                ? 'border-emerald-500/35 text-emerald-100'
                : toast.tone === 'error'
                  ? 'border-red-500/35 text-red-100'
                  : 'border-amber-500/35 text-zinc-100'
            }`}
          >
            {toast.tone === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            )}
            {toast.tone === 'error' && (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            )}
            {toast.tone === 'info' && <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
            <span className="flex-1 text-xs leading-relaxed">{toast.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-zinc-400 hover:text-zinc-100 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Supabase Authentication Modal (Google, Apple, Email/Password) */}
      {authModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-dialog-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
        >
          <div className="w-full md:max-w-md bg-[#111318] border border-white/10 rounded-t-3xl md:rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2
                  id="auth-dialog-title"
                  className="font-display text-2xl font-bold tracking-wide text-zinc-50"
                >
                  {authMode === 'login' ? 'Sign In to FF Arena' : 'Create FF Arena Account'}
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Sync your Free Fire UID, saved squads, and NPR wallet securely.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                aria-label="Close sign in modal"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  setAuthError('');
                  setAuthBusy(true);
                  try {
                    await loginWithGoogle();
                    setAuthModalOpen(false);
                  } catch (err) {
                    setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-zinc-50 hover:bg-white text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <span className="font-bold text-base">G</span>
                Continue with Google
              </button>

              <button
                type="button"
                disabled={authBusy}
                onClick={async () => {
                  setAuthError('');
                  setAuthBusy(true);
                  try {
                    await loginWithApple();
                    setAuthModalOpen(false);
                  } catch (err) {
                    setAuthError(
                      err instanceof Error
                        ? err.message
                        : 'Enable Apple Sign-In in your Supabase Dashboard.'
                    );
                  } finally {
                    setAuthBusy(false);
                  }
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#181b23] hover:bg-[#222631] border border-white/10 text-zinc-100 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                Continue with Apple
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-zinc-500">
              <span className="h-px flex-1 bg-white/10" />
              <span>or use email & password</span>
              <span className="h-px flex-1 bg-white/10" />
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3">
              {authMode === 'signup' && (
                <div>
                  <label htmlFor="auth-fullname" className="block text-xs text-zinc-400 mb-1">
                    Full Name
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="e.g. Aarav Gurung"
                    required
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-zinc-100 focus:outline-none focus:border-orange-500"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs text-zinc-400 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-email"
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="player@ffarena.np"
                    required
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-zinc-100 focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs text-zinc-400 mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-password"
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Minimum 6 characters"
                    required
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#0b0d12] border border-white/10 text-sm text-zinc-100 focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              {authError && (
                <p className="text-xs text-red-400 bg-red-950/40 border border-red-500/25 rounded-lg px-3 py-2">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[44px] rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-60 text-zinc-950 font-semibold text-sm transition-colors cursor-pointer"
              >
                {authBusy
                  ? 'Please wait...'
                  : authMode === 'login'
                    ? 'Sign In with Email'
                    : 'Create Account'}
              </button>
            </form>

            <div className="flex items-center justify-between text-xs text-zinc-400 pt-1">
              <span>
                {authMode === 'login' ? 'New to FF Arena?' : 'Already have an account?'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setAuthError('');
                  setAuthMode(authMode === 'login' ? 'signup' : 'login');
                }}
                className="text-orange-400 hover:text-orange-300 font-semibold cursor-pointer"
              >
                {authMode === 'login' ? 'Register now' : 'Back to Sign In'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
