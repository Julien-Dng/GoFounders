// Fonction Supabase « envoyer-emails » : appelée toutes les minutes par pg_cron (trigger_email_sending,
// supabase/2026-12-29-emails-supabase.sql), elle envoie avec Resend les e-mails de la file email_outbox.
// Déployée sans vérification du jeton Supabase : elle n'accepte que les appels portant le secret CRON_SECRET.
// Secrets (Edge Functions > Secrets) : RESEND_API_KEY, RESEND_FROM, SITE_URL, CRON_SECRET.
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase.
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

Deno.serve(async request => {
  const secret = Deno.env.get('CRON_SECRET') ?? '';
  if (request.method !== 'POST' || secret.length < 32 || !sameSecret(request.headers.get('x-cron-secret') ?? '', secret)) {
    return json({ error: 'Accès refusé' }, 401);
  }

  const resendKey = Deno.env.get('RESEND_API_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!resendKey || !supabaseUrl || !serviceKey) {
    return json({ error: 'RESEND_API_KEY, SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manquant' }, 503);
  }

  try {
    const report = await sendPending({
      supabaseUrl,
      serviceKey,
      resendKey,
      from: Deno.env.get('RESEND_FROM') ?? 'GoFounders <notifications@example.com>',
      siteUrl: Deno.env.get('SITE_URL') ?? 'http://localhost:4200',
    });
    return json({ ...report });
  } catch (error) {
    console.error('File d’e-mails indisponible', error);
    return json({ error: 'File d’e-mails indisponible' }, 500);
  }
});
