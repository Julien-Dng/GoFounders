// Tests des e-mails (modèles et envoi), sans réseau : node --test supabase/functions/envoyer-emails/emails.test.ts
// (Node 22.18 ou plus récent) ou deno test. Ce fichier n'est pas déployé : seul index.ts et ses imports le sont.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sendPending, type SendConfig } from './send.ts';
import { TEMPLATES, render } from './templates.ts';

const CONFIG: SendConfig = {
  supabaseUrl: 'https://projet.supabase.co',
  serviceKey: 'eyJ-cle-service',
  resendKey: 'cle-resend',
  from: 'Foundeel <notifications@site.fr>',
  siteUrl: 'https://site.fr/',
};

test('chaque modèle a un lien et aucune accolade restante', () => {
  assert.equal(Object.keys(TEMPLATES).length, 20);
  for (const name of Object.keys(TEMPLATES)) {
    const email = render(name, { listing_label: 'SaaS, Bretagne', listing_id: 'abc', project_id: 'p', reason: 'Nom visible' }, 'https://site.fr/', 'Claire');
    assert.ok(email);
    assert.ok(email.subject);
    assert.ok(email.text.includes('https://site.fr/'));
    assert.ok(!email.text.includes('{') && !email.html.includes('{'), name);
    assert.ok(email.text.startsWith('Bonjour Claire,'));
  }
});

test('le nouveau message ne reprend jamais le contenu', () => {
  const email = render('new_message', { content: 'Le prix est de 300 k€' }, 'https://site.fr');
  assert.ok(email && !email.text.includes('300') && !email.html.includes('300'));
  assert.ok(email.text.includes('https://site.fr/messages'));
});

test('le HTML échappe les valeurs', () => {
  const email = render('listing_rejected', { listing_label: '<b>SaaS</b>', reason: '<script>x</script>' }, 'https://site.fr');
  assert.ok(email && !email.html.includes('<script>') && email.html.includes('&lt;script&gt;'));
});

test('motif absent : paragraphe retiré, modèle inconnu : null', () => {
  const email = render('listing_changes_requested', { listing_label: 'Café, Lyon' }, 'https://site.fr');
  assert.ok(email && !email.text.includes('\n\n\n\n'));
  assert.equal(render('inconnu', {}, 'https://site.fr'), null);
  assert.equal(render('constructor', {}, 'https://site.fr'), null);
});

test('un lot : envoyé, échec retenté, adresse ou modèle introuvable définitifs', async () => {
  const items = [
    { id: '1', template: 'access_request', payload: { listing_label: 'SaaS, Bretagne' }, attempts: 0, email: 'a@x.fr', display_name: 'Claire Martin' },
    { id: '2', template: 'access_approved', payload: { listing_label: 'E-commerce', listing_id: 'L' }, attempts: 2, email: 'b@x.fr', display_name: null },
    { id: '3', template: 'inconnu', payload: {}, attempts: 0, email: 'c@x.fr', display_name: null },
    { id: '4', template: 'new_message', payload: {}, attempts: 0, email: null, display_name: null },
  ];
  const finished: Array<Record<string, unknown>> = [];
  const sent: Array<Record<string, unknown>> = [];

  const fakeFetch = async (url: string, init?: RequestInit): Promise<Response> => {
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    if (url.endsWith('/rpc/claim_pending_emails')) {
      assert.equal((init?.headers as Record<string, string>)['Authorization'], 'Bearer eyJ-cle-service');
      return new Response(JSON.stringify(items), { status: 200 });
    }
    if (url.endsWith('/rpc/finish_email')) {
      finished.push(body);
      return new Response(null, { status: 204 });
    }
    assert.equal((init?.headers as Record<string, string>)['Authorization'], 'Bearer cle-resend');
    if ((body['to'] as string[])[0] === 'b@x.fr') {
      return new Response('indisponible', { status: 503 });
    }
    sent.push(body);
    return new Response('{"id":"r"}', { status: 200 });
  };

  const report = await sendPending(CONFIG, fakeFetch);
  assert.deepEqual(report, { sent: 1, failed: 3 });
  assert.equal(sent.length, 1);
  assert.ok(String(sent[0]['text']).startsWith('Bonjour Claire,'));
  assert.equal(sent[0]['from'], 'Foundeel <notifications@site.fr>');
  const byId = Object.fromEntries(finished.map(item => [item['p_id'], item]));
  assert.equal(byId['1']['p_sent'], true);
  assert.equal(byId['2']['p_sent'], false);
  assert.equal(byId['2']['p_final'], false);
  assert.match(String(byId['2']['p_error']), /Resend \(503\)/);
  assert.equal(byId['3']['p_final'], true);
  assert.equal(byId['4']['p_final'], true);
});

test('envoyé mais compte rendu impossible : compté comme envoyé, pas retenté', async () => {
  const item = { id: '9', template: 'new_message', payload: {}, attempts: 0, email: 'a@x.fr', display_name: null };
  const finished: unknown[] = [];
  const report = await sendPending(CONFIG, async (url: string, init?: RequestInit) => {
    if (url.endsWith('/rpc/claim_pending_emails')) {
      return new Response(JSON.stringify([item]), { status: 200 });
    }
    if (url.endsWith('/rpc/finish_email')) {
      finished.push(init?.body);
      return new Response('indisponible', { status: 503 });
    }
    return new Response('{"id":"r"}', { status: 200 });
  });
  assert.deepEqual(report, { sent: 1, failed: 0 });
  assert.equal(finished.length, 1);
});

test('file vide : rien envoyé', async () => {
  const report = await sendPending(CONFIG, async () => new Response('[]', { status: 200 }));
  assert.deepEqual(report, { sent: 0, failed: 0 });
});

test('compte de démonstration : jamais envoyé, abandonné', async () => {
  const item = { id: '10', template: 'new_message', payload: {}, attempts: 0, email: 'marie@gofounders.test', display_name: null };
  const finished: Record<string, unknown>[] = [];
  const report = await sendPending(CONFIG, async (url: string, init?: RequestInit) => {
    if (url.endsWith('/rpc/claim_pending_emails')) {
      return new Response(JSON.stringify([item]), { status: 200 });
    }
    assert.ok(url.endsWith('/rpc/finish_email'), url);
    finished.push(JSON.parse(String(init?.body)));
    return new Response(null, { status: 204 });
  });
  assert.deepEqual(report, { sent: 0, failed: 0 });
  assert.equal(finished[0]['p_sent'], false);
  assert.equal(finished[0]['p_final'], true);
});

test('nouvelle clé Supabase (sb_secret_…) : envoyée par apikey seulement', async () => {
  const headers: Record<string, string>[] = [];
  const read = async (_url: string, init?: RequestInit) => {
    headers.push(init?.headers as Record<string, string>);
    return new Response('[]', { status: 200 });
  };
  await sendPending({ ...CONFIG, serviceKey: 'sb_secret_x' }, read);
  await sendPending({ ...CONFIG, serviceKey: 'eyJx' }, read);
  assert.equal(headers[0]['apikey'], 'sb_secret_x');
  assert.equal(headers[0]['Authorization'], undefined);
  assert.equal(headers[1]['Authorization'], 'Bearer eyJx');
});

test('le fichier à coller dans Supabase est à jour', async () => {
  const { readFileSync } = await import('node:fs');
  const { OUTPUT, bundle } = await import('../../outils/generer-fonction-emails.mjs');
  assert.equal(readFileSync(OUTPUT, 'utf8'), bundle(), 'relancer node supabase/outils/generer-fonction-emails.mjs');
});
