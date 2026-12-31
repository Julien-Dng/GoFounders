// Réunit les trois fichiers de la fonction « envoyer-emails » en un seul, à coller dans l'éditeur du tableau de bord
// Supabase : supabase/production/envoyer-emails-a-coller.ts. À relancer après chaque modification de la fonction.
// Usage, depuis la racine du dépôt : node supabase/outils/generer-fonction-emails.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const folder = new URL('../functions/envoyer-emails/', import.meta.url);
export const OUTPUT = new URL('../production/envoyer-emails-a-coller.ts', import.meta.url);

export function bundle() {
  const parts = ['templates.ts', 'send.ts', 'index.ts'].map(name =>
    readFileSync(new URL(name, folder), 'utf8')
      .replace(/^import .* from '\.\/.*';\n/gm, '')
      .replace(/^export /gm, '')
      .trim(),
  );
  return `// GÉNÉRÉ par supabase/outils/generer-fonction-emails.mjs : ne pas modifier ici.
// À coller en entier dans Supabase > Edge Functions, fonction « envoyer-emails ».

${parts.join('\n\n')}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(OUTPUT, bundle());
  console.log('supabase/production/envoyer-emails-a-coller.ts écrit');
}
