// Génère supabase/2026-12-17b-listes-fermees.sql à partir des listes du site (source unique) :
// src/app/core/config/sectors.ts (SECTORS, BUDGET_RANGES) et src/app/core/config/places.ts (REGIONS, départements).
// Usage, depuis la racine du dépôt : node supabase/outils/generer-listes-fermees.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const sectorsTs = read('src/app/core/config/sectors.ts');
const placesTs = read('src/app/core/config/places.ts');

function stringArray(source, name) {
  const block = source.match(new RegExp(`export const ${name}[^=]*= \\[([\\s\\S]*?)\\n\\];`));
  if (!block) throw new Error(`Liste ${name} introuvable`);
  return [...block[1].matchAll(/'([^']*)'/g)].map(match => match[1]);
}

const sectors = stringArray(sectorsTs, 'SECTORS');
const budgets = stringArray(sectorsTs, 'BUDGET_RANGES');
const regions = stringArray(placesTs, 'REGIONS');
const departments = [...placesTs.matchAll(/\['([0-9AB]+)', '([^']+)', '([^']+)'\]/g)].map(([, code, name, region]) => ({ code, name, region }));
const franceEntiere = placesTs.match(/FRANCE_ENTIERE = '([^']+)'/)[1];
const aDistance = placesTs.match(/A_DISTANCE = '([^']+)'/)[1];

if (departments.length !== 101 || regions.length !== 18) {
  throw new Error(`Listes inattendues : ${departments.length} départements, ${regions.length} régions`);
}

const q = value => `'${value.replace(/'/g, "''")}'`;
const arr = values => `array[\n    ${values.map(q).join(',\n    ')}\n  ]::text[]`;

const template = read('supabase/outils/listes-fermees.modele.sql');
const sql = template
  .replace('/*SECTORS*/', arr(sectors))
  .replace('/*BUDGETS*/', arr(budgets))
  .replace('/*REGIONS*/', arr(regions))
  .replace('/*FRANCE_ENTIERE*/', q(franceEntiere))
  .replaceAll('/*A_DISTANCE*/', q(aDistance))
  .replace('/*DEPARTMENTS*/', departments.map(d => `(${q(d.code)}, ${q(d.name)}, ${q(d.region)})`).join(',\n    '));

writeFileSync(new URL('../2026-12-17b-listes-fermees.sql', import.meta.url), sql);

// Mêmes listes pour le back Python (brouillon d'annonce par l'IA : secteur et région pris dans la liste).
const py = value => JSON.stringify(value);
writeFileSync(new URL('../../backend/app/closed_lists.py', import.meta.url), `"""Listes fermées (généré par supabase/outils/generer-listes-fermees.mjs, ne pas modifier à la main)."""

SECTORS: tuple[str, ...] = (
${sectors.map(v => `    ${py(v)},`).join('\n')}
)

REGION_CHOICES: tuple[str, ...] = (
    ${py(franceEntiere)},
${regions.map(v => `    ${py(v)},`).join('\n')}
)
`);
console.log(`${sectors.length} secteurs, ${budgets.length} tranches, ${regions.length} régions, ${departments.length} départements`);
