import { Bot } from 'grammy';
import { askAboutCoffee } from '../gigachat.js';
import { cancelKb, backKb, mdToHtml, HTML } from '../helpers.js';
import type { Ctx } from '../types/common.js';

export async function enterAiChat(ctx: Ctx) {
  ctx.session.step = 'ai:chat';
  await ctx.reply('🤖 Задайте вопрос про сорта coffee cherry:', { reply_markup: cancelKb() });
}

export function registerAi(bot: Bot<Ctx>) {
  bot.callbackQuery('ai', async (ctx) => {
    await ctx.answerCallbackQuery();
    await enterAiChat(ctx);
  });
}

export async function handleAiText(ctx: Ctx, text: string) {
  const thinking = await ctx.reply('⏳ Думаю…');
  await ctx.replyWithChatAction('typing');

  try {
    const answer = await askAboutCoffee(text);
    const html = mdToHtml(answer);

    try {
      await ctx.api.editMessageText(ctx.chat!.id, thinking.message_id, html, {
        ...HTML,
        reply_markup: backKb(),
      });
    } catch {
      await ctx.api.editMessageText(ctx.chat!.id, thinking.message_id, answer, {
        reply_markup: backKb(),
      });
    }
  } catch (err) {
    console.error('AI error:', err);
    const msg = err instanceof Error ? err.message : String(err);
    let detail = 'Ошибка AI. Попробуйте позже.';

    if (msg.includes('GIGACHAT_CREDENTIALS')) detail = 'Не задан GIGACHAT_CREDENTIALS.';
    else if (msg.trim()) detail = msg.slice(0, 500);

    await ctx.api.editMessageText(ctx.chat!.id, thinking.message_id, detail, {
      reply_markup: backKb(),
    });
  }
}
