import type { WorkspaceData } from '../types/nexus';
import { getSupabaseClient } from './supabase';

export async function fetchWorkspaceFromSupabase(userId: string): Promise<WorkspaceData | null> {
  try {
    const client = await getSupabaseClient();
    if (!client) return null;

    const { data, error } = await client
      .from('nexus_user_workspaces')
      .select('data')
      .eq('user_id', userId)
      .maybeSingle();

    if (error || !data || !data.data || typeof data.data !== 'object') {
      return null;
    }
    return data.data as WorkspaceData;
  } catch {
    return null;
  }
}

export async function syncWorkspaceToSupabase(userId: string, workspaceData: WorkspaceData): Promise<boolean> {
  try {
    const client = await getSupabaseClient();
    if (!client) return false;

    const { error } = await client.from('nexus_user_workspaces').upsert(
      {
        user_id: userId,
        data: workspaceData,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );

    return !error;
  } catch {
    return false;
  }
}
