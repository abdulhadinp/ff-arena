'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { WalletView } from '@/components/WalletView';

export default function WalletCallbackPage() {
  const router = useRouter();
  return (
    <AppShell
      activeTab="wallet"
      onTabChange={(tab) => {
        if (tab !== 'wallet') router.push('/');
      }}
    >
      <WalletView />
    </AppShell>
  );
}
