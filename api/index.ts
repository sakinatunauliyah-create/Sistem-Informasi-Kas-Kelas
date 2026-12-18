import type { IncomingMessage, ServerResponse } from 'node:http';
import { getExpressApp } from '../server.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const rawUrl = req.url || '/api';
  const parsed = new URL(rawUrl, 'http://localhost');
  const rewrittenPath = parsed.searchParams.get('__vercel_path');

  if (rewrittenPath !== null) {
    parsed.searchParams.delete('__vercel_path');
    const cleanSubpath = rewrittenPath.replace(/^\/+/, '');
    const remainingQuery = parsed.searchParams.toString();
    req.url = `/api${cleanSubpath ? `/${cleanSubpath}` : ''}${remainingQuery ? `?${remainingQuery}` : ''}`;
  }

  const app = await getExpressApp();
  await new Promise<void>((resolve) => {
    res.once('finish', resolve);
    res.once('close', resolve);
    app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
  });
}
