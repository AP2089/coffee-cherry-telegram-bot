import 'dotenv/config';
import { bot } from './bot.js';

async function startBot(attempt = 1): Promise<void> {
  try {
    await bot.start({
      onStart: () => console.log('coffee cherry bot запущен (polling)'),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Не удалось запустить бота (попытка ${attempt}):`, message);

    if (message.includes('409') || message.toLowerCase().includes('conflict')) {
      console.error('Конфликт getUpdates: оставьте только один экземпляр бота с этим BOT_TOKEN.');
    }

    const delay = Math.min(30_000, 3000 * attempt);
    await new Promise((r) => setTimeout(r, delay));
    return startBot(attempt + 1);
  }
}

void startBot();
