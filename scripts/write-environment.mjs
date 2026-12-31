// Écrit src/environments/environment.ts à partir des variables d'environnement de l'hébergeur (Cloudflare, Vercel...).
// Le fichier n'est pas versionné : en local, on garde le sien ; sans SUPABASE_URL, le script ne touche à rien.
// Valeurs vérifiées comme le fait le site (SupabaseService) : une valeur mal formée arrête le build avec un message
// clair, au lieu de publier un site qui retomberait en mode démo.
import { writeFileSync } from 'node:fs';

const env = process.env;

// Espaces, retours à la ligne et guillemets autour d'une valeur collée.
const clean = value => (value ?? '').trim().replace(/^["']|["']$/g, '').trim();

const supabaseUrl = clean(env.SUPABASE_URL).replace(/\/+$/, '');
const anonKey = clean(env.SUPABASE_ANON_KEY);

if (!supabaseUrl) {
  console.log('SUPABASE_URL absente : environment.ts local conservé.');
  process.exit(0);
}

const problems = [];
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl)) {
  problems.push(
    `SUPABASE_URL doit être l'adresse du projet, de la forme https://<référence>.supabase.co ` +
      `(Supabase > Project Settings > Data API), pas le lien du tableau de bord. Reçu : « ${supabaseUrl.slice(0, 60)} »`,
  );
}
if (anonKey.length <= 20) {
  problems.push('SUPABASE_ANON_KEY manquante ou trop courte : clé « anon » (eyJ…) ou « publishable » (sb_publishable_…).');
}
if (/^sb_secret_/.test(anonKey) || anonKey.includes('service_role')) {
  problems.push('SUPABASE_ANON_KEY contient la clé secrète (service_role) : elle ne doit jamais aller dans le site.');
}
if (problems.length) {
  for (const problem of problems) {
    console.error(`✘ ${problem}`);
  }
  process.exit(1);
}

const config = {
  production: true,
  supabaseUrl,
  supabaseAnonKey: anonKey,
  // Le site en ligne paie avec Stripe ; PAYMENT_MODE=simulation pour revenir aux achats simulés.
  paymentMode: clean(env.PAYMENT_MODE) === 'simulation' ? 'simulation' : 'stripe',
  // Adresse publique du back (backend/wrangler.jsonc) ; AI_API_URL la remplace si besoin.
  aiApiUrl: clean(env.AI_API_URL).replace(/\/+$/, '') || 'https://api.foundeel.com',
};

writeFileSync('src/environments/environment.ts', `export const environment = ${JSON.stringify(config, null, 2)};\n`);
console.log(`environment.ts écrit pour ${config.supabaseUrl} (paiements : ${config.paymentMode}, back : ${config.aiApiUrl})`);
