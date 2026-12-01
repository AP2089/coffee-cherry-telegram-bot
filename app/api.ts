const BASE = process.env.API_URL;

const WAKE_URL = (process.env.WAKE_URL || '').replace(/\/$/, '');

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`);
  const json = (await res.json()) as { success?: boolean; data?: T; message?: string };

  if (!res.ok || json.success === false) {
    throw new Error(json.message || `GET ${path} failed`);
  }

  return json.data as T;
}

export async function wakeApi(options?: {
  attempts?: number;
  delayMs?: number;
  quiet?: boolean;
}): Promise<boolean> {
  if (!WAKE_URL) {
    console.warn('[wake] WAKE_URL не задан — пропуск прогрева');
    return false;
  }

  const attempts = options?.attempts ?? 12;
  const delayMs = options?.delayMs ?? 5_000;
  const quiet = options?.quiet ?? false;
  const wakeUrl = `${WAKE_URL}/`;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetch(wakeUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(45_000),
      });

      if (!quiet) {
        console.log(`[wake] Vercel ответил ${res.status} (${wakeUrl}), попытка ${attempt}`);
      }
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[wake] ${wakeUrl} недоступен (${message}), попытка ${attempt}/${attempts}`);
    }

    if (attempt < attempts) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }

  console.error(`[wake] не удалось разбудить Vercel за ${attempts} попыток`);
  return false;
}

export function startApiKeepAlive(intervalMs = 5 * 60_000): NodeJS.Timeout | undefined {
  if (!WAKE_URL) return undefined;

  const timer = setInterval(() => {
    void wakeApi({ attempts: 2, delayMs: 2_000, quiet: true });
  }, intervalMs);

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
