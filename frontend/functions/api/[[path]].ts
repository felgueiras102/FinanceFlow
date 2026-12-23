/**
 * Cloudflare Pages: passa os pedidos /api/* à API, que está noutro servidor. Para o browser é tudo o
 * mesmo site, por isso os cookies e o CSRF funcionam como nas outras instalações (docs/deploy.md).
 */
type Context = {
  request: Request
  env: { API_ORIGIN?: string; PROXY_SECRET?: string }
}

export async function onRequest({ request, env }: Context): Promise<Response> {
  if (!env.API_ORIGIN || !env.PROXY_SECRET) {
    return Response.json(
      { title: 'API_ORIGIN or PROXY_SECRET is not configured', status: 503 },
      { status: 503 },
    )
  }
  const { pathname, search } = new URL(request.url)
  const headers = new Headers(request.headers)
  // a API só acredita neste IP porque o segredo prova que o pedido veio daqui
  headers.set('X-Client-IP', request.headers.get('CF-Connecting-IP') ?? '')
  headers.set('X-Proxy-Secret', env.PROXY_SECRET)

  return fetch(env.API_ORIGIN + pathname + search, {
    method: request.method,
    headers,
    body: request.body,
    redirect: 'manual',
    // o Node (testes) exige-o quando o corpo é um stream; o Cloudflare ignora-o
    duplex: 'half',
  } as RequestInit)
}
