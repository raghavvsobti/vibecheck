import { router } from 'expo-router';
import { Linking } from 'react-native';
import { tell } from '@/lib/dialog';
import { supabase } from '@/lib/supabase';

export const TERMS_VERSION = '2026-12-30';
export const POLICY_ORIGIN = (process.env.EXPO_PUBLIC_POLICY_ORIGIN || 'https://vibecheck-landing-nu.vercel.app').replace(/\/$/, '');
export const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || 'raghavvsobtii@gmail.com';
export const POLICY_LINKS = {
  privacy: POLICY_ORIGIN + '/privacy.html',
  terms: POLICY_ORIGIN + '/community.html',
  deletion: POLICY_ORIGIN + '/delete-account.html',
};
export const openPolicy = (url: string) => Linking.openURL(url).catch(() => tell('Could not open the page', 'Use a browser and try again.'));
export type ReportKind = 'profile' | 'checkin' | 'message' | 'recommendation' | 'party' | 'chat' | 'safety';
export const REPORT_REASONS = ['Harassment or bullying', 'Hate or discrimination', 'Sexual or violent content', 'Child safety concern', 'Spam or scam', 'Privacy violation', 'Other'] as const;
export type ReportReason = typeof REPORT_REASONS[number];

export function openReport(kind: ReportKind, id?: string, subject?: string) {
  router.push({ pathname: '/report', params: { kind, ...(id ? { id } : {}), ...(subject ? { subject } : {}) } });
}
export async function submitReport(kind: ReportKind, id: string | undefined, reason: ReportReason, details: string) {
  if (!supabase) throw Error('Reports are available in the live app.');
  const { data, error } = await supabase.rpc('submit_community_report', { target_kind: kind, target_id: id || null, report_reason: reason, report_details: details.trim() });
  if (error) throw Error(error.message);
  return String(data);
}
