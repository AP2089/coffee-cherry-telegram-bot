import GigaChat from 'gigachat';
import { Agent } from 'node:https';
import { getCoffees, type Coffee } from './api.js';
import { fmt, formatCoffeeName, priceForWeight } from './helpers.js';

const DEFAULT_MODEL = 'GigaChat';
const DEFAULT_SCOPE = 'GIGACHAT_API_PERS';
const DEFAULT_BASE_URL = 'https://gigachat.devices.sberbank.ru/api/v1';

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

function credentials(): string {
  const value = process.env.GIGACHAT_CREDENTIALS?.trim();
  if (!value) throw new Error('GIGACHAT_CREDENTIALS не задан');
  return value;
}

function modelName(): string {
  return process.env.GIGACHAT_MODEL?.trim() || DEFAULT_MODEL;
}

function createClient(): GigaChat {
  return new GigaChat({
    credentials: credentials(),
    scope: process.env.GIGACHAT_SCOPE?.trim() || DEFAULT_SCOPE,
    baseUrl: process.env.GIGACHAT_BASE_URL?.trim() || DEFAULT_BASE_URL,
    timeout: 90,
    httpsAgent: new Agent({ rejectUnauthorized: false }),
  });
}

function catalogText(coffees: Coffee[]) {
  if (!coffees.length) return 'Каталог пуст или недоступен.';

  return coffees
    .map((c) => {
      const prices = (c.weights?.length ? c.weights : ([250, 500, 1000] as const))
        .map((w) => `${w} г: ${fmt(priceForWeight(c.price, w))}`)
        .join(', ');

      return [
        `• ${formatCoffeeName(c.name)} (${c.slug})`,
        `  ${c.country}, ${c.region}`,
        `  Обработка: ${c.process} | Сорт: ${c.variety} | Высота: ${c.altitude}`,
        `  Цены: ${prices}`,
        `  Остаток: ${c.stock}`,
        `  Вкус: ${c.flavorNotes?.join(', ') || '—'}`,
        `  Описание: ${c.description}`,
      ].join('\n');
    })
    .join('\n\n');
}

async function shopContext() {
  const coffees = await getCoffees().catch(() => [] as Coffee[]);

  return [
    'Каталог specialty-кофе:',
    catalogText(coffees),
    '',
    'Доставка и заказ:',
    '• Оформить заказ можно в боте (Корзина) или в Telegram Mini App',
    '• Веса фасовки: 250 г, 500 г, 1000 г',
    '• Цена в каталоге указана за 250 г; 500 г ×1.9, 1000 г ×3.6',
    '• Обратная связь: раздел Контакты в боте',
    '• Бренд: coffee cherry — 5 сортов specialty-кофе',
  ].join('\n');
}

async function chatComplete(messages: ChatMessage[], attempt = 1): Promise<string> {
  const maxAttempts = 3;
  const model = modelName();

  try {
    const client = createClient();
    const completion = await client.chat({
      model,
      temperature: 0.3,
      messages,
    });

    const content = completion.choices[0]?.message.content?.trim();
    if (!content) throw new Error('GigaChat вернула пустой ответ');
    return content.slice(0, 4000);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const retryable =
      /429|5\d\d|timeout|ECONNRESET|fetch failed|socket|network/i.test(msg) ||
      msg.includes('401');

    if (retryable && attempt < maxAttempts) {
      console.warn(`[gigachat] retry ${attempt}/${maxAttempts} (${model}):`, msg);
      await new Promise((r) => setTimeout(r, 1000 * attempt));
      return chatComplete(messages, attempt + 1);
    }

    throw err instanceof Error ? err : new Error(msg);
  }
}

export async function askAboutCoffee(question: string) {
  const context = await shopContext();
  const messages: ChatMessage[] = [
    {
      role: 'system',
      content: [
        'Ты помощник магазина coffee cherry (specialty-кофе).',
        'Отвечай на вопросы о магазине, сортах, вкусах, ценах, фасовке, доставке и контактах.',
        'Если вопрос не связан с кофе или магазином — вежливо откажи.',
        'Используй только данные ниже. Не выдумывай цены, сорта и контакты.',
        'Отвечай кратко на русском. Markdown: **жирный**, *курсив*, списки через - .',
        '',
        context,
      ].join('\n'),
    },
    { role: 'user', content: question },
  ];

  return chatComplete(messages);
}
