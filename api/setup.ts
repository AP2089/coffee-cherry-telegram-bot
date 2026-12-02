import type { VercelRequest, VercelResponse } from '@vercel/node';
import { bot } from '../app/bot.js';

function webhookUrl(): string {
  const url = (process.env.WEBHOOK_URL || '').replace(/\/$/, '');
  if (!url) {
    throw new Error('WEBHOOK_URL не задан');
  }
  return url;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (process.env.SETUP_SECRET) {
      const secret = req.query.secret ?? req.headers['x-setup-secret'];
      if (secret !== process.env.SETUP_SECRET) {
        res.status(401).json({ ok: false, error: 'unauthorized' });
        return;
      }
    }

    const url = webhookUrl();
    const secretToken = process.env.WEBHOOK_SECRET || undefined;

    await bot.api.deleteWebhook({ drop_pending_updates: true });
    await bot.api.setWebhook(url, {
      secret_token: secretToken,
      drop_pending_updates: true,
      allowed_updates: [
        'message',
        'callback_query',
        'inline_query',
        'chosen_inline_result',
      ],
    });

    const info = await bot.api.getWebhookInfo();
    res.status(200).json({ ok: true, webhook: info });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[setup]', message);
    res.status(500).json({ ok: false, error: message });
  }
}
