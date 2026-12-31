// Fonction Supabase « envoyer-emails » : appelée toutes les minutes par pg_cron (trigger_email_sending,
// supabase/2026-12-29-emails-supabase.sql), elle envoie avec Resend les e-mails de la file email_outbox.
// Déployée sans vérification du jeton Supabase : elle n'accepte que les appels portant le secret CRON_SECRET.
// Secrets (Edge Functions > Secrets) : RESEND_API_KEY, RESEND_FROM, SITE_URL, CRON_SECRET.
// SUPABASE_URL et la clé secrète (SUPABASE_SECRET_KEYS, ou l'ancienne SUPABASE_SERVICE_ROLE_KEY) sont fournis par Supabase.
import { sendPending } from './send.ts';

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function sameSecret(given: string, expected: string): boolean {
  if (given.length !== expected.length) {
    return false;
  }
  let difference = 0;
  for (let index = 0; index < given.length; index++) {
    difference |= given.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return difference === 0;
}

// Nouvelles clés de Supabase (objet JSON, clé « default »), sinon l'ancienne clé service_role.
function secretKey(): string | undefined {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, unknown>;
    const key = keys['default'] ?? Object.values(keys)[0];
    if (typeof key === 'string' && key) {
      return key;
    }
  } catch {
    // Valeur illisible : on se rabat sur l'ancienne clé.
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
}

Deno.serve(async request => {
  const secret = Deno.env.get('CRON_SECRET') ?? '';
  if (request.method !== 'POST' || secret.length < 32 || !sameSecret(request.headers.get('x-cron-secret') ?? '', secret)) {
    return json({ error: 'Accès refusé' }, 401);
  }

  const resendKey = Deno.env.get('RESEND_API_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = secretKey();
  if (!resendKey || !supabaseUrl || !serviceKey) {
    return json({ error: 'RESEND_API_KEY, SUPABASE_URL ou clé secrète Supabase manquant' }, 503);
  }

  try {
    const report = await sendPending({
      supabaseUrl,
      serviceKey,
      resendKey,
      from: Deno.env.get('RESEND_FROM') ?? 'Foundeel <noreply@foundeel.com>',
      siteUrl: Deno.env.get('SITE_URL') ?? 'https://foundeel.com',
    });
    return json({ ...report });
  } catch (error) {
    console.error('File d’e-mails indisponible', error);
    return json({ error: 'File d’e-mails indisponible' }, 500);
  }
});
