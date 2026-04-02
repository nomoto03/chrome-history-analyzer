import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadConfig } from '../index.js';
import { ConfigError } from '../../types/index.js';

let tmpDir: string;
let fileCount = 0;

beforeAll(() => {
  tmpDir = mkdtempSync(join(tmpdir(), 'cha-config-test-'));
});

afterAll(() => {
  rmSync(tmpDir, { recursive: true });
});

// 各テストで独立したファイルに書き出す（同一ファイルの上書き競合を防ぐ）
function writeEnv(content: string): string {
  const envPath = join(tmpDir, `.env.${++fileCount}`);
  writeFileSync(envPath, content, 'utf-8');
  return envPath;
}

describe('loadConfig', () => {
  // ── 1. CHROME_HISTORY_DB_PATH を .env から読める ──────────────────────────
  it('reads CHROME_HISTORY_DB_PATH from .env', () => {
    const envPath = writeEnv(
      'CHROME_HISTORY_DB_PATH=/path/to/History\nOBSIDIAN_VAULT_PATH=/path/to/vault\n',
    );

    const config = loadConfig({ envPath });

    expect(config.chromeHistoryDbPath).toBe('/path/to/History');
  });

  // ── 2. OBSIDIAN_VAULT_PATH を .env から読める ────────────────────────────
  it('reads OBSIDIAN_VAULT_PATH from .env', () => {
    const envPath = writeEnv(
      'CHROME_HISTORY_DB_PATH=/path/to/History\nOBSIDIAN_VAULT_PATH=/path/to/vault\n',
    );

    const config = loadConfig({ envPath });

    expect(config.obsidianVaultPath).toBe('/path/to/vault');
  });

  // ── 3. --vault-path が .env の OBSIDIAN_VAULT_PATH より優先される ─────────
  it('CLI --vault-path overrides OBSIDIAN_VAULT_PATH from .env', () => {
    const envPath = writeEnv(
      'CHROME_HISTORY_DB_PATH=/path/to/History\nOBSIDIAN_VAULT_PATH=/env/vault\n',
    );

    const config = loadConfig({ envPath, vaultPath: '/cli/vault' });

    expect(config.obsidianVaultPath).toBe('/cli/vault');
  });

  // ── 4a. CHROME_HISTORY_DB_PATH 未設定 → ConfigError ─────────────────────
  it('throws ConfigError when CHROME_HISTORY_DB_PATH is missing', () => {
    const envPath = writeEnv('OBSIDIAN_VAULT_PATH=/path/to/vault\n');

    expect(() => loadConfig({ envPath })).toThrow(ConfigError);
  });

  // ── 4b. OBSIDIAN_VAULT_PATH 未設定かつ --vault-path なし → undefined ───────
  // Obsidian を使わないコマンド (list / analyze) のために必須にしない
  it('returns undefined obsidianVaultPath when OBSIDIAN_VAULT_PATH is missing', () => {
    const envPath = writeEnv('CHROME_HISTORY_DB_PATH=/path/to/History\n');

    const config = loadConfig({ envPath });

    expect(config.obsidianVaultPath).toBeUndefined();
  });
});
