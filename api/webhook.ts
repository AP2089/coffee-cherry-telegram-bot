import { webhookCallback } from 'grammy';
import { bot } from '../app/bot.js';

export default webhookCallback(bot, 'http', 'throw', 80_000, process.env.WEBHOOK_SECRET);
