// The model behind every character and judge: DeepSeek V4.1 Flash through the Freebuff API
// (which routes it to Luminal), with DeepSeek's own API as a fallback. Each call asks for one
// function call so the reply is structured JSON. Calls are budgeted for the whole process
// (concurrency, per-minute rate, daily spend), time out, and never throw: a failed call returns
// null and the game falls back to its own rules.
//
// Keys come from the environment only: FREEBUFF_API_KEY (a Freebuff API key) and optionally
// DEEPSEEK_API_KEY. With neither, the game runs on its rule-based characters.

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface JsonSchema {
  type: 'object'
  properties: Record<string, unknown>
  required: string[]
}

interface Lane {
  name: string
  url: string
  key: string
  model: string
  /** USD per million tokens: prompt read fresh, prompt read from the cache, written. */
  price: { miss: number; hit: number; out: number }
}

const FREEBUFF_URL = 'https://freebuff.com/api/v1/paid/chat/completions'
const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions'
/** The most the whole server spends on the model in a UTC day. */
const DAILY_DOLLARS = 150
const MAX_CONCURRENT = 16
const PER_MINUTE = 600
const TIMEOUT_MS = 25_000

function lanes(): Lane[] {
  const out: Lane[] = []
  // In the browser (offline app build) there is no process env, so there are no model keys.
  const env = (typeof process !== 'undefined' ? process.env : {}) as Record<string, string | undefined>
  const fb = env.FREEBUFF_API_KEY
  if (fb) out.push({ name: 'freebuff', url: FREEBUFF_URL, key: fb, model: 'deepseek-v4.1-flash', price: { miss: 0.165, hit: 0.0033, out: 0.66 } })
  const ds = env.DEEPSEEK_API_KEY
  if (ds) out.push({ name: 'deepseek', url: DEEPSEEK_URL, key: ds, model: 'deepseek-chat', price: { miss: 0.27, hit: 0.07, out: 1.1 } })
  return out
}

export interface AiStats {
  asked: number
  answered: number
  failed: number
  skipped: number
  dollars: number
  day: string
  lanes: string[]
}

const stats: AiStats = { asked: 0, answered: 0, failed: 0, skipped: 0, dollars: 0, day: '', lanes: [] }
let inFlight = 0
const recent: number[] = []

export const aiAvailable = () => lanes().length > 0
export const aiStats = (): AiStats => ({ ...stats, lanes: lanes().map((l) => l.name) })

function budgetOk(): boolean {
  const today = new Date().toISOString().slice(0, 10)
  if (stats.day !== today) {
    stats.day = today
    stats.dollars = 0
  }
  const now = Date.now()
  while (recent.length && recent[0]! < now - 60_000) recent.shift()
  return stats.dollars < DAILY_DOLLARS && inFlight < MAX_CONCURRENT && recent.length < PER_MINUTE
}

/**
 * Asks the model to call `fn` with arguments matching `schema`. Returns the parsed arguments,
 * or null when no model is configured, the budget is spent, or anything goes wrong.
 */
export async function callJson<T>(messages: ChatMessage[], fn: { name: string; description: string; schema: JsonSchema }, opts: { maxTokens?: number; temperature?: number } = {}): Promise<T | null> {
  const ls = lanes()
  if (!ls.length) return null
  if (!budgetOk()) {
    stats.skipped++
    return null
  }
  stats.asked++
  recent.push(Date.now())
  inFlight++
  try {
    for (const lane of ls) {
      const out = await tryLane<T>(lane, messages, fn, opts)
      if (out) {
        stats.answered++
        return out
      }
    }
    stats.failed++
    return null
  } finally {
    inFlight--
  }
}

async function tryLane<T>(lane: Lane, messages: ChatMessage[], fn: { name: string; description: string; schema: JsonSchema }, opts: { maxTokens?: number; temperature?: number }): Promise<T | null> {
  try {
    const res = await fetch(lane.url, {
      method: 'POST',
      headers: { authorization: `Bearer ${lane.key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: lane.model,
        messages,
        max_tokens: opts.maxTokens ?? 700,
        temperature: opts.temperature ?? 0.9,
        tools: [{ type: 'function', function: { name: fn.name, description: fn.description, parameters: fn.schema } }],
        tool_choice: { type: 'function', function: { name: fn.name } },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      console.warn(`[ai] ${lane.name} ${res.status} ${body.slice(0, 160)}`)
      return null
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string | null; tool_calls?: { function?: { arguments?: string } }[] } }[]
      usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_cache_hit_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } }
    }
    const u = data.usage
    if (u) {
      const hit = u.prompt_cache_hit_tokens ?? u.prompt_tokens_details?.cached_tokens ?? 0
      const miss = Math.max(0, (u.prompt_tokens ?? 0) - hit)
      stats.dollars += (miss * lane.price.miss + hit * lane.price.hit + (u.completion_tokens ?? 0) * lane.price.out) / 1e6
    }
    const msg = data.choices?.[0]?.message
    const raw = msg?.tool_calls?.[0]?.function?.arguments ?? msg?.content ?? ''
    return parseJson<T>(raw)
  } catch (e) {
    console.warn(`[ai] ${lane.name} failed: ${(e as Error).message}`)
    return null
  }
}

/** The first JSON object in a string (models sometimes wrap it in prose or fences). */
export function parseJson<T>(raw: string): T | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    const start = raw.indexOf('{')
    const end = raw.lastIndexOf('}')
    if (start < 0 || end <= start) return null
    try {
      return JSON.parse(raw.slice(start, end + 1)) as T
    } catch {
      return null
    }
  }
}
