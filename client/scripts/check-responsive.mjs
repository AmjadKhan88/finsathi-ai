import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Run after the production build to check the emitted Tailwind rules.
const chunks = '.next/static/chunks';
const css = readdirSync(chunks).filter(name => name.endsWith('.css'))
  .map(name => readFileSync(join(chunks, name), 'utf8')).join('\n');
const source = path => readFileSync(join('src', path), 'utf8');
const shell = source('components/layout/AppShell.tsx');
const topbar = source('components/layout/Topbar.tsx');
const dashboard = source('components/analytics/FinancialAnalytics.tsx');

function checkRule(breakpoint, selector, declaration) {
  const rule = `${selector}{${declaration}}`;
  const sections = css.split(`@media (min-width:${breakpoint}rem){`).slice(1);
  assert(sections.some(section => section.split('@media')[0].includes(rule)), `Missing ${rule} at ${breakpoint}rem`);
}

for (const width of [390, 768, 1440]) {
  const desktop = width >= 1024;
  const tablet = width >= 768;
  assert(shell.includes('hidden w-64') && shell.includes('lg:block'));
  assert(shell.includes('lg:pl-64') && shell.includes('lg:hidden'));
  assert(topbar.includes('lg:hidden'));
  assert(dashboard.includes('sm:grid-cols-2 xl:grid-cols-4'));
  if (tablet) checkRule(40, '.sm\\:grid-cols-2', 'grid-template-columns:repeat(2,minmax(0,1fr))');
  if (desktop) {
    checkRule(64, '.lg\\:block', 'display:block');
    checkRule(64, '.lg\\:hidden', 'display:none');
    checkRule(64, '.lg\\:pl-64', 'padding-left:calc(var(--spacing) * 64)');
  }
  if (width >= 1280) checkRule(80, '.xl\\:grid-cols-4', 'grid-template-columns:repeat(4,minmax(0,1fr))');
  console.log(`${width}px responsive rules verified`);
}
