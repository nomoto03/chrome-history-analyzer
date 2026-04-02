import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { ConfigError } from '../types/index.js';

export interface AppConfig {
  chromeHistoryDbPath: string;
  /** cha run / cha memo のみ必須。list / analyze では undefined でよい */
  obsidianVaultPath: string | undefined;
  obsidianDailyNoteDir: string;
}

export interface LoadConfigOptions {
  /** .env ファイルのパス。省略時は環境変数のみ参照する */
  envPath?: string;
  /** CLI の --vault-path 引数。.env の OBSIDIAN_VAULT_PATH より優先される */
  vaultPath?: string;
}

function parseEnvFile(envPath: string): Record<string, string> {
  if (!existsSync(envPath)) {
    throw new ConfigError(`.env file not found: ${envPath}`);
  }
  return parse(readFileSync(envPath, 'utf-8'));
}

/**
 * .env ファイルと CLI 引数から設定を組み立てて返す。
 * dotenv.config() は呼ばない（process.env を汚染しないため）。
 */
export function loadConfig({ envPath, vaultPath }: LoadConfigOptions = {}): AppConfig {
  const env = envPath !== undefined ? parseEnvFile(envPath) : {};

  const chromeHistoryDbPath = env['CHROME_HISTORY_DB_PATH'] ?? '';
  const obsidianVaultPath   = vaultPath ?? env['OBSIDIAN_VAULT_PATH'];
  const obsidianDailyNoteDir = env['OBSIDIAN_DAILY_NOTE_DIR'] ?? 'Daily Notes';

  if (!chromeHistoryDbPath) {
    throw new ConfigError(
      'CHROME_HISTORY_DB_PATH is required. Set it in .env.',
    );
  }

  return { chromeHistoryDbPath, obsidianVaultPath, obsidianDailyNoteDir };
}
