'use client';

import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

export type SupabaseAuthUser = User;

export const BOOTSTRAPPED_ADMIN_EMAIL =
  process.env.NEXT_PUBLIC_ADMIN_EMAIL || 'abdulhadi4172@gmail.com';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || '';

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  !supabaseUrl.includes('YOUR_PROJECT_REF') &&
  !supabaseAnonKey.includes('YOUR_SUPABASE_ANON');

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!clientInstance) {
    clientInstance = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    });
  }
  return clientInstance;
}

function getOAuthRedirectUrl(): string {
  if (typeof window !== 'undefined') {
    return `${window.location.origin}/auth/callback`;
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') || '';
  return siteUrl ? `${siteUrl}/auth/callback` : '/auth/callback';
}

export async function signInWithGoogle() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error(
      'Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel or .env.local to enable live sign-in.'
    );
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: getOAuthRedirectUrl(),
    },
  });
  if (error) throw new Error(error.message);
}

export async function signInWithApple() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error(
      'Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel or .env.local first.'
    );
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'apple',
    options: {
      redirectTo: getOAuthRedirectUrl(),
    },
  });
  if (error) {
    throw new Error(
      `Apple Sign-In failed: ${error.message}. Enable Apple under Supabase Dashboard -> Authentication -> Providers.`
    );
  }
}

export async function signInWithEmail(email: string, password: string) {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error(
      'Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel or .env.local first.'
    );
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw new Error(error.message);
  return data.user;
}

export async function registerWithEmail(email: string, password: string, fullName: string) {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error(
      'Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel or .env.local first.'
    );
  }
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo: getOAuthRedirectUrl(),
      data: {
        full_name: fullName.trim().slice(0, 80),
      },
    },
  });
  if (error) throw new Error(error.message);
  return data.user;
}

export async function signOutUser() {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function requestWebPushOptIn(): Promise<{
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  message: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      supported: false,
      permission: 'unsupported',
      message: 'Browser notifications are unavailable in this context; live in-app alerts remain active.',
    };
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        supported: true,
        permission,
        message: 'Browser notifications blocked. Live in-app Notification Center alerts remain active.',
      };
    }
    return {
      supported: true,
      permission: 'granted',
      message: 'Browser match & wallet alerts enabled alongside live in-app notifications.',
    };
  } catch {
    return {
      supported: false,
      permission: 'unsupported',
      message: 'Browser push unavailable in embedded view; live in-app alerts are active.',
    };
  }
}
