// Worker Cloudflare devant le conteneur du back Python (Dockerfile). Il transmet chaque requête au conteneur,
// qui démarre à la première requête et s'endort après 15 minutes sans requête (les e-mails ne dépendent pas de
// lui : ils partent de Supabase). Un seul conteneur sert tout le site, ce qui garde juste la limite de demandes à
// l'IA par heure, comptée en mémoire.
// Secrets (npx wrangler secret put NOM, ou Workers & Pages > gofounders-api > Settings > Variables and Secrets) :
// SUPABASE_SERVICE_ROLE_KEY, openAIkey, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET ; facultatifs : ANTHROPIC_API_KEY,
// AI_DAILY_ANALYSES, AI_DAILY_LISTING_CALLS. Valeurs publiques (adresses) : « vars » de wrangler.jsonc.
import { Container, getContainer } from '@cloudflare/containers';

// Variables transmises au conteneur ; les autres variables du Worker n'y entrent pas.
const FORWARDED = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'openAIkey',
  'OPENAI_MODEL',
  'ANTHROPIC_API_KEY',
  'ALLOWED_ORIGINS',
  'SITE_URL',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'MAX_REQUESTS_PER_HOUR',
  'AI_DAILY_ANALYSES',
  'AI_DAILY_LISTING_CALLS',
] as const;

const REQUIRED = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'] as const;

type ForwardedName = (typeof FORWARDED)[number];

export interface Env extends Partial<Record<ForwardedName, string>> {
  API_CONTAINER: DurableObjectNamespace<ApiContainer>;
}

export class ApiContainer extends Container<Env> {
  defaultPort = 8000;
  sleepAfter = '15m';

  constructor(ctx: ConstructorParameters<typeof Container>[0], env: Env) {
    super(ctx, env);
    const vars: Record<string, string> = { PORT: '8000' };
    for (const name of FORWARDED) {
      const value = env[name];
      if (value) {
        vars[name] = value;
      }
    }
    this.envVars = vars;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Sans ces valeurs, le back Python s'arrête au démarrage : on dit laquelle manque plutôt que d'échouer sans raison.
    const missing = REQUIRED.filter(name => !env[name]);
    if (missing.length) {
      return Response.json({ detail: `Configuration incomplète : ${missing.join(', ')}` }, { status: 503 });
    }
    return getContainer(env.API_CONTAINER).fetch(request);
  },
} satisfies ExportedHandler<Env>;
