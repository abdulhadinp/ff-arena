'use client';

import React, { useState } from 'react';
import { AppShell, type MainTab } from '@/components/AppShell';
import { TournamentLobby } from '@/components/TournamentLobby';
import { MyMatchesView } from '@/components/MyMatchesView';
import { TeamsView } from '@/components/TeamsView';
import { WalletView } from '@/components/WalletView';
import { ProfileView } from '@/components/ProfileView';

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<MainTab>('lobby');

  return (
    <AppShell activeTab={activeTab} onTabChange={setActiveTab}>
      {activeTab === 'lobby' && <TournamentLobby onNavigate={setActiveTab} />}
      {activeTab === 'matches' && <MyMatchesView onNavigate={setActiveTab} />}
      {activeTab === 'teams' && <TeamsView onNavigate={setActiveTab} />}
      {activeTab === 'wallet' && <WalletView />}
      {activeTab === 'profile' && <ProfileView />}
    </AppShell>
  );
}
