import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyDomain, loadRules } from '../index.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const FIXTURE_PATH  = join(__dirname, 'fixtures', 'test-rules.json');
const REAL_RULES_PATH = join(__dirname, '..', 'category-rules.json');

describe('classifyDomain', () => {
  const rules = loadRules(FIXTURE_PATH);

  // ── 1. 完全一致: github.com → "dev" ──────────────────────────────────────
  it('maps github.com to "dev" (exact match)', () => {
    expect(classifyDomain('github.com', rules)).toBe('dev');
  });

  // ── 2. 完全一致: youtube.com → "entertainment" ───────────────────────────
  it('maps youtube.com to "entertainment" (exact match)', () => {
    expect(classifyDomain('youtube.com', rules)).toBe('entertainment');
  });

  // ── 3. 未知ドメイン → "other" ────────────────────────────────────────────
  it('maps unknown domain to "other"', () => {
    expect(classifyDomain('totally-unknown.example.com', rules)).toBe('other');
  });

  // ── 4. サフィックスマッチ: *.github.io → "dev" ──────────────────────────
  it('maps *.github.io to "dev" (suffix match)', () => {
    expect(classifyDomain('foo.github.io', rules)).toBe('dev');
    expect(classifyDomain('my-project.github.io', rules)).toBe('dev');
  });

  // ── パスパターン: google.com/search → "search" ───────────────────────────
  // サフィックス・完全一致より優先度が低いことも兼ねて検証
  it('maps google.com with /search path to "search" (path pattern)', () => {
    expect(classifyDomain('google.com', rules, '/search?q=test')).toBe('search');
  });

  it('maps google.com without /search path to "other"', () => {
    expect(classifyDomain('google.com', rules, '/')).toBe('other');
  });

  // ── 完全一致がサフィックスより優先される ─────────────────────────────────
  it('prefers exact match over suffix match', () => {
    // stackoverflow.com は domains に完全一致し、サフィックスルールは持たない
    expect(classifyDomain('stackoverflow.com', rules)).toBe('dev');
  });
});

// ── 5. category-rules.json の読み込み ────────────────────────────────────────
describe('loadRules', () => {
  it('loads test-rules.json and returns an array of CategoryRule', () => {
    const rules = loadRules(FIXTURE_PATH);

    expect(Array.isArray(rules)).toBe(true);
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) {
      expect(rule).toHaveProperty('id');
      expect(rule).toHaveProperty('displayName');
      expect(Array.isArray(rule.domains)).toBe(true);
    }
  });

  it('loads the real category-rules.json without errors', () => {
    const rules = loadRules(REAL_RULES_PATH);

    expect(rules.length).toBeGreaterThan(0);
    // 最低限 dev / entertainment が含まれていることを確認
    const ids = rules.map((r) => r.id);
    expect(ids).toContain('dev');
    expect(ids).toContain('entertainment');
  });
});
