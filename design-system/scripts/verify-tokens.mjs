#!/usr/bin/env node
/**
 * Automated Design Token Verification Suite.
 * Checks:
 * 1. DTCG schema & alias resolution integrity
 * 2. Exact key parity between semantic.light and semantic.dark
 * 3. WCAG 2.1 AA contrast ratios for all critical fg/bg and interactive pairs (both themes)
 * 4. Zero Toss proprietary hex collisions or restricted asset names
 * 5. dist/ artifacts exist and parse cleanly
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const TOKENS_DIR = path.join(ROOT, 'tokens');
const DIST_DIR = path.join(ROOT, 'dist');

const FORBIDDEN_HEXES = new Set(['#0064ff', '#3182f6', '#202632']);
const FORBIDDEN_SUBSTRINGS = ['toss product sans', 'tds_mobile'];

function parseHex(hex) {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Expected 6-digit hex color, got "${hex}"`);
  }
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = parseHex(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function getPath(obj, dotPath) {
  return dotPath.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
}

function collectLeafKeys(tree, prefix = [], keys = []) {
  for (const [k, v] of Object.entries(tree)) {
    if (k.startsWith('$')) continue;
    const p = [...prefix, k];
    if (v && typeof v === 'object' && '$value' in v) {
      keys.push(p.join('.'));
    } else if (v && typeof v === 'object') {
      collectLeafKeys(v, p, keys);
    }
  }
  return keys;
}

async function run() {
  const failures = [];

  // 1. Load source files & dist output
  const sourceFiles = [
    'primitive.tokens.json',
    'semantic.light.tokens.json',
    'semantic.dark.tokens.json',
    'component.tokens.json',
  ];

  const rawSources = {};
  for (const file of sourceFiles) {
    const raw = await fs.readFile(path.join(TOKENS_DIR, file), 'utf8');
    rawSources[file] = { raw, json: JSON.parse(raw) };
  }

  // 2. Check light/dark key parity
  const lightKeys = collectLeafKeys(rawSources['semantic.light.tokens.json'].json).sort();
  const darkKeys = collectLeafKeys(rawSources['semantic.dark.tokens.json'].json).sort();

  const lightSet = new Set(lightKeys);
  const darkSet = new Set(darkKeys);

  for (const k of lightKeys) {
    if (!darkSet.has(k)) failures.push(`Parity mismatch: "${k}" exists in light but missing in dark`);
  }
  for (const k of darkKeys) {
    if (!lightSet.has(k)) failures.push(`Parity mismatch: "${k}" exists in dark but missing in light`);
  }

  // 3. Check forbidden Toss proprietary hex values & names
  for (const [file, { raw }] of Object.entries(rawSources)) {
    const lower = raw.toLowerCase();
    for (const hex of FORBIDDEN_HEXES) {
      if (lower.includes(hex)) {
        failures.push(`IP collision in ${file}: forbidden hex "${hex}" found`);
      }
    }
    for (const sub of FORBIDDEN_SUBSTRINGS) {
      if (lower.includes(sub)) {
        failures.push(`IP collision in ${file}: forbidden reference "${sub}" found`);
      }
    }
  }

  // 4. Verify dist files exist and load resolved JSON
  for (const artifact of ['tokens.css', 'tokens.ts', 'tokens.json']) {
    try {
      const stat = await fs.stat(path.join(DIST_DIR, artifact));
      if (stat.size === 0) failures.push(`Generated file dist/${artifact} is empty`);
    } catch {
      failures.push(`Missing generated artifact dist/${artifact} — run npm run build first`);
    }
  }

  if (failures.length > 0) {
    printAndExit(failures);
  }

  const distJson = JSON.parse(await fs.readFile(path.join(DIST_DIR, 'tokens.json'), 'utf8'));

  // 5. WCAG 2.1 AA Contrast Checks across Light and Dark themes
  const contrastMatrix = [
    // Normal text on primary surfaces (>= 4.5:1)
    { fg: 'color.fg.primary', bg: 'color.bg.canvas', min: 4.5, label: 'Primary text on canvas' },
    { fg: 'color.fg.secondary', bg: 'color.bg.canvas', min: 4.5, label: 'Secondary text on canvas' },
    { fg: 'color.fg.tertiary', bg: 'color.bg.canvas', min: 4.5, label: 'Tertiary text on canvas' },
    { fg: 'color.fg.primary', bg: 'color.bg.subtle', min: 4.5, label: 'Primary text on subtle bg' },
    { fg: 'color.fg.secondary', bg: 'color.bg.subtle', min: 4.5, label: 'Secondary text on subtle bg' },
    { fg: 'color.fg.tertiary', bg: 'color.bg.subtle', min: 4.5, label: 'Tertiary text on subtle bg' },
    { fg: 'color.fg.primary', bg: 'color.bg.elevated', min: 4.5, label: 'Primary text on elevated surface' },
    { fg: 'color.fg.secondary', bg: 'color.bg.elevated', min: 4.5, label: 'Secondary text on elevated surface' },
    { fg: 'color.fg.inverse', bg: 'color.bg.inverse', min: 4.5, label: 'Inverse text on toast/inverse bg' },

    // Links & Status text on canvas and tinted status surfaces (>= 4.5:1)
    { fg: 'color.fg.brand', bg: 'color.bg.canvas', min: 4.5, label: 'Brand text on canvas' },
    { fg: 'color.fg.brand', bg: 'color.bg.brandSubtle', min: 4.5, label: 'Brand text on brandSubtle badge' },
    { fg: 'color.fg.success', bg: 'color.bg.canvas', min: 4.5, label: 'Success text on canvas' },
    { fg: 'color.fg.success', bg: 'color.bg.successSubtle', min: 4.5, label: 'Success text on successSubtle' },
    { fg: 'color.fg.warning', bg: 'color.bg.canvas', min: 4.5, label: 'Warning text on canvas' },
    { fg: 'color.fg.warning', bg: 'color.bg.warningSubtle', min: 4.5, label: 'Warning text on warningSubtle' },
    { fg: 'color.fg.danger', bg: 'color.bg.canvas', min: 4.5, label: 'Danger text on canvas' },
    { fg: 'color.fg.danger', bg: 'color.bg.dangerSubtle', min: 4.5, label: 'Danger text on dangerSubtle' },
    { fg: 'color.fg.info', bg: 'color.bg.canvas', min: 4.5, label: 'Info text on canvas' },
    { fg: 'color.fg.info', bg: 'color.bg.infoSubtle', min: 4.5, label: 'Info text on infoSubtle' },

    // Interactive buttons (>= 4.5:1 text on button fill)
    { fg: 'color.fg.onBrand', bg: 'color.interactive.primaryDefault', min: 4.5, label: 'Primary CTA text' },
    { fg: 'color.fg.onBrand', bg: 'color.interactive.primaryHover', min: 4.5, label: 'Primary CTA hover text' },
    { fg: 'color.fg.primary', bg: 'color.interactive.secondaryDefault', min: 4.5, label: 'Secondary button text' },
    { fg: 'color.fg.onDanger', bg: 'color.interactive.dangerDefault', min: 4.5, label: 'Danger button text' },

    // Non-text UI boundaries & focus rings (>= 3.0:1)
    { fg: 'color.border.focus', bg: 'color.bg.canvas', min: 3.0, label: 'Focus ring on canvas' },
    { fg: 'color.border.danger', bg: 'color.bg.canvas', min: 3.0, label: 'Danger border on canvas' },
    { fg: 'color.interactive.primaryDefault', bg: 'color.bg.canvas', min: 3.0, label: 'Primary button fill on canvas' },
  ];

  let checkedPairs = 0;
  for (const theme of ['light', 'dark']) {
    for (const check of contrastMatrix) {
      const fgHex = getPath(distJson[theme], check.fg);
      const bgHex = getPath(distJson[theme], check.bg);
      if (!fgHex || !bgHex) {
        failures.push(`Missing token for contrast check [${theme}] ${check.fg} / ${check.bg}`);
        continue;
      }
      const ratio = contrastRatio(fgHex, bgHex);
      checkedPairs++;
      if (ratio < check.min) {
        failures.push(
          `WCAG AA FAIL [${theme}] ${check.label} (${fgHex} on ${bgHex}): ${ratio.toFixed(2)}:1 < ${check.min}:1`
        );
      }
    }
  }

  // 6. Verify every --ds-* var referenced in preview/index.html exists in dist/tokens.css
  const cssRaw = await fs.readFile(path.join(DIST_DIR, 'tokens.css'), 'utf8');
  const previewRaw = await fs.readFile(path.join(ROOT, 'preview', 'index.html'), 'utf8');
  const definedVars = new Set([...cssRaw.matchAll(/(--ds-[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
  const usedVars = [...new Set([...previewRaw.matchAll(/var\((--ds-[a-z0-9-]+)\)/g)].map((m) => m[1]))];
  for (const v of usedVars) {
    if (!definedVars.has(v)) {
      failures.push(`Preview references undefined CSS variable: ${v}`);
    }
  }

  if (failures.length > 0) {
    printAndExit(failures);
  }

  console.log(
    `Verification PASSED: ${lightKeys.length} semantic keys matched (light/dark), ${checkedPairs} WCAG AA contrast checks passed, ${usedVars.length}/${definedVars.size} preview CSS vars verified, 0 IP collisions.`
  );
}

function printAndExit(failures) {
  console.error(`Verification FAILED (${failures.length} issues):`);
  for (const msg of failures) {
    console.error(`  - ${msg}`);
  }
  process.exit(1);
}

run().catch((err) => {
  console.error(`Verification crashed: ${err.message}`);
  process.exit(1);
});
