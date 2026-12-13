import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { askModel } from '../api/_lib';

describe('Google Gemini request', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.GEMINI_API_KEY;
  });

  it('asks gemini-3.1-flash-lite for schema-shaped JSON, photo inline, key only in a header', async () => {
    process.env.GEMINI_API_KEY = 'test-key';
    let url = '';
    let init: RequestInit | undefined;
    vi.stubGlobal('fetch', (u: string, i: RequestInit) => {
      url = String(u);
      init = i;
      const parts = [{ text: 'thinking it over', thought: true }, { text: '{"destination_id":"101"}' }];
      return Promise.resolve(new Response(JSON.stringify({ candidates: [{ content: { parts } }] })));
    });
    const schema = z.object({ destination_id: z.string() });

    const out = await askModel(schema, 'q', { image: 'AAAA', timeout: 10_000, signal: new AbortController().signal });

    expect(out).toEqual({ destination_id: '101' }); // the thought part is not part of the answer
    expect(url).toContain('/models/gemini-3.1-flash-lite:generateContent');
    expect(url).not.toContain('test-key');
    expect((init!.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key');
    const body = JSON.parse(String(init!.body));
    expect(body.generationConfig).toMatchObject({
      temperature: 0,
      responseMimeType: 'application/json',
      responseJsonSchema: z.toJSONSchema(schema),
      thinkingConfig: { thinkingLevel: 'low' },
    });
    expect(body.contents[0].parts[1]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } });
  });
});
