import { demoRepo } from './demoRepo';
import type { Repo } from './repoTypes';
import { supabase } from './supabase';
import { supabaseRepo } from './supabaseRepo';

/** Real backend when Supabase keys exist in .env, otherwise the offline demo. */
export const repo: Repo = supabase ? supabaseRepo : demoRepo;
export const isDemo = !supabase;
