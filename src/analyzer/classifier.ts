import { readFileSync } from 'node:fs';

export interface CategoryRule {
  id: string;
  displayName: string;
  domains: string[];
  suffixes?: string[];
  pathPatterns?: { domain: string; pathPrefix: string }[];
}

export function loadRules(rulesPath: string): CategoryRule[] {
  return JSON.parse(readFileSync(rulesPath, 'utf-8')) as CategoryRule[];
}

/**
 * ドメイン（とオプションのパス）を受け取りカテゴリIDを返す。
 * 優先順位: 完全一致 > サフィックス > パスパターン > "other"
 */
export function classifyDomain(
  domain: string,
  rules: CategoryRule[],
  path = '',
): string {
  for (const rule of rules) {
    if (rule.domains.includes(domain)) return rule.id;
  }

  for (const rule of rules) {
    if (rule.suffixes?.some((s) => domain.endsWith(s))) return rule.id;
  }

  for (const rule of rules) {
    if (
      rule.pathPatterns?.some(
        (p) => p.domain === domain && path.startsWith(p.pathPrefix),
      )
    )
      return rule.id;
  }

  return 'other';
}
