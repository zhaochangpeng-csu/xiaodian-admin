export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, data?: unknown): Promise<T> {
  const response = await fetch(
    path,
    data === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        },
  )
  const body = await response.json().catch(() => null)
  if (!response.ok || !body) {
    throw new ApiError(
      response.status,
      (body as { error?: string } | null)?.error || '连接失败，请稍后重试',
    )
  }
  return body as T
}

export function message(e: unknown) {
  return e instanceof Error ? e.message : '请求未完成，请稍后重试'
}
