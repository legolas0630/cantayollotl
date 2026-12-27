import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

interface RevenueCatEvent {
  type: string;
  app_user_id?: string;
  aliases?: string[];
  transferred_from?: string[];
  transferred_to?: string[];
  expiration_at_ms?: number | null;
  entitlement_ids?: string[] | null;
  entitlement_id?: string | null;
}

interface RevenueCatPayload {
  event?: RevenueCatEvent;
}

const PRO_ENTITLEMENT_ID = 'pro';

function isUuid(value: string | undefined): value is string {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function hasProEntitlement(event: RevenueCatEvent): boolean {
  if (Array.isArray(event.entitlement_ids) && event.entitlement_ids.length > 0) {
    return event.entitlement_ids.includes(PRO_ENTITLEMENT_ID);
  }
  if (event.entitlement_id) return event.entitlement_id === PRO_ENTITLEMENT_ID;
  return true;
}

function toIsoOrNull(ms: number | null | undefined): string | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers: { 'Content-Type': 'application/json' } });
  }

  const expectedSecret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET');
  const authHeader = req.headers.get('authorization') ?? '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : authHeader.trim();

  if (!expectedSecret || bearerToken !== expectedSecret) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Server misconfigured' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let payload: RevenueCatPayload;
  try {
    payload = (await req.json()) as RevenueCatPayload;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }

  const event = payload.event;
  if (!event?.type) {
    return new Response(JSON.stringify({ error: 'Missing event.type' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }

  const expiresAtIso = toIsoOrNull(event.expiration_at_ms);
  const nowMs = Date.now();
  const stillWithinPaidWindow = typeof event.expiration_at_ms === 'number' && event.expiration_at_ms > nowMs;

  if (event.type === 'TRANSFER') {
    const fromIds = (event.transferred_from ?? []).filter(isUuid);
    const toIds = (event.transferred_to ?? []).filter(isUuid);

    if (fromIds.length > 0) {
      await supabase.from('profiles').update({ subscription_tier: 'free', subscription_expires_at: null }).in('id', fromIds);
    }
    if (toIds.length > 0) {
      await supabase.from('profiles').update({ subscription_tier: 'pro', subscription_expires_at: expiresAtIso }).in('id', toIds);
    }

    return new Response(JSON.stringify({ ok: true, event: event.type, transferredTo: toIds.length }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  const userId = event.app_user_id;
  if (!isUuid(userId)) {
    return new Response(JSON.stringify({ ok: true, ignored: 'non_uuid_app_user_id' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  if (!hasProEntitlement(event)) {
    return new Response(JSON.stringify({ ok: true, ignored: 'non_pro_entitlement' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  let nextTier: 'free' | 'pro' | null = null;
  switch (event.type) {
    case 'INITIAL_PURCHASE':
    case 'RENEWAL':
    case 'UNCANCELLATION':
    case 'NON_RENEWING_PURCHASE':
    case 'SUBSCRIPTION_EXTENDED':
    case 'RENEWAL_EXTENDED':
    case 'PRODUCT_CHANGE':
      nextTier = 'pro';
      break;
    case 'CANCELLATION':
      nextTier = stillWithinPaidWindow ? 'pro' : 'free';
      break;
    case 'EXPIRATION':
      nextTier = 'free';
      break;
    case 'BILLING_ISSUE':
      nextTier = stillWithinPaidWindow ? 'pro' : 'free';
      break;
    default:
      return new Response(JSON.stringify({ ok: true, ignored: event.type }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  const updatePayload: Record<string, string | null> = { subscription_tier: nextTier };
  if (expiresAtIso !== null || event.type === 'EXPIRATION') {
    updatePayload.subscription_expires_at = expiresAtIso;
  }

  const { error } = await supabase.from('profiles').update(updatePayload).eq('id', userId);
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }

  return new Response(JSON.stringify({ ok: true, event: event.type, tier: nextTier }), { status: 200, headers: { 'Content-Type': 'application/json' } });
});
