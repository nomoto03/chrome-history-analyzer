import { Command } from 'commander';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config/index.js';
import { runListCommand } from './commands/list.js';
import { ConfigError } from './types/index.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const RULES_PATH   = join(__dirname, 'analyzer', 'category-rules.json');
const SESSION_PATH = join(homedir(), '.cha', 'last-list.json');

const program = new Command();
program
  .name('cha')
  .description('Chrome History Analyzer')
  .version('0.1.0');

program
  .command('list')
  .description('閲覧履歴を一覧表示し ~/.cha/last-list.json に保存する')
  .option('--days <n>',       '対象日数 (デフォルト: 1)', '1')
  .option('--from <date>',    '開始日 YYYY-MM-DD')
  .option('--to <date>',      '終了日 YYYY-MM-DD')
  .option('--cat <id>',       'カテゴリIDでフィルタ')
  .option('--domain <domain>','ドメインでフィルタ')
  .option('--all',            '全件表示 (デフォルト上位50件)', false)
  .option('--vault-path <path>', 'Obsidian vault パス (.env より優先)')
  .action((opts: Record<string, string | boolean>) => {
    try {
      const config = loadConfig({
        envPath: '.env',
        ...(typeof opts['vaultPath'] === 'string' ? { vaultPath: opts['vaultPath'] } : {}),
      });

      const options = {
        days: parseInt(opts['days'] as string, 10),
        all:  opts['all'] as boolean,
        ...(opts['from']   ? { from:   opts['from']   as string } : {}),
        ...(opts['to']     ? { to:     opts['to']     as string } : {}),
        ...(opts['cat']    ? { cat:    opts['cat']    as string } : {}),
        ...(opts['domain'] ? { domain: opts['domain'] as string } : {}),
      };

      runListCommand({
        dbPath: config.chromeHistoryDbPath,
        options,
        rulesPath:   RULES_PATH,
        sessionPath: SESSION_PATH,
        out: (line) => console.log(line),
      });
    } catch (err) {
      if (err instanceof ConfigError) {
        console.error(`[config error] ${err.message}`);
        process.exit(1);
      }
      throw err;
    }
  });

program.parse(process.argv);
