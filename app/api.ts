const BASE = process.env.API_URL;

/** Публичный URL для прогрева (free-tier / cold start). По умолчанию — API_URL. */
const WAKE_BASE = (process.env.WAKE_URL || process.env.API_URL || '').replace(/\/$/, '');

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`);
  const json = (await res.json()) as { success?: boolean; data?: T; message?: string };

  if (!res.ok || json.success === false) {
    throw new Error(json.message || `GET ${path} failed`);
  }

  return json.data as T;
}

/**
 * Будит API (WAKE_URL или API_URL), пока не ответит /health.
 * Нужно для cold start / «засыпающих» инстансов (Vercel/Render free и т.п.).
 */
export async function wakeApi(options?: {
  attempts?: number;
  delayMs?: number;
  quiet?: boolean;
}): Promise<boolean> {
  if (!WAKE_BASE) {
    console.warn('[wake] WAKE_URL/API_URL не задан — пропуск прогрева');
    return false;
  }

  const attempts = options?.attempts ?? 12;
  const delayMs = options?.delayMs ?? 5_000;
  const quiet = options?.quiet ?? false;
  const healthUrl = WAKE_BASE.endsWith('/api')
    ? `${WAKE_BASE}/health`
    : `${WAKE_BASE}/api/health`;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetch(healthUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(20_000),
      });

      if (res.ok) {
        if (!quiet) console.log(`[wake] API готов (${healthUrl}), попытка ${attempt}`);
        return true;
      }

      console.warn(`[wake] ${healthUrl} → HTTP ${res.status}, попытка ${attempt}/${attempts}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[wake] ${healthUrl} недоступен (${message}), попытка ${attempt}/${attempts}`);
    }

    if (attempt < attempts) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }

  console.error(`[wake] не удалось разбудить API за ${attempts} попыток`);
  return false;
}

/** Периодический ping, чтобы free-tier не уснул, пока бот работает. */
export function startApiKeepAlive(intervalMs = 10 * 60_000): NodeJS.Timeout | undefined {
  if (!WAKE_BASE) return undefined;

  const timer = setInterval(() => {
    void wakeApi({ attempts: 2, delayMs: 2_000, quiet: true });
  }, intervalMs);

  // Не удерживаем процесс только из‑за таймера (бот и так long-running)
  timer.unref?.();
  return timer;
}

async function post<T>(path: string, body: object): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { success?: boolean; data?: T; message?: string };

  if (!res.ok || json.success === false) {
    throw new Error(json.message || `POST ${path} failed`);
  }

  return json.data as T;
}

export type CoffeeWeight = 250 | 500 | 1000;

export interface Coffee {
  _id: string;
  name: string;
  slug: string;
  country: string;
  region: string;
  variety: string;
  process: string;
  altitude: string;
  description: string;
  story: string;
  flavorNotes: string[];
  price: number;
  weights: CoffeeWeight[];
  image: string;
  gallery: string[];
  stock: number;
}

export interface CartItem {
  slug: string;
  name: string;
  weight: CoffeeWeight;
  quantity: number;
  price: number;
  country: string;
}

export interface CreateOrderPayload {
  items: Array<{ slug: string; weight: CoffeeWeight; quantity: number }>;
  customer: {
    name: string;
    phone: string;
    email: string;
    city: string;
    address: string;
    comment?: string;
  };
}

export interface Order {
  _id: string;
  totalPrice: number;
  status: string;
}

export interface CreateContactPayload {
  name: string;
  email: string;
  message: string;
}

export const getCoffees = () => get<Coffee[]>('/coffees');

export const getCoffeeBySlug = (slug: string) => get<Coffee>(`/coffees/${slug}`);

export const createOrder = (order: CreateOrderPayload) => post<Order>('/orders', order);

export const createContact = (contact: CreateContactPayload) => post('/contacts', contact);
