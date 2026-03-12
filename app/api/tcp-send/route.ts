import { NextRequest, NextResponse } from 'next/server';
import net from 'net';
import crypto from 'crypto';

export async function POST(req: NextRequest) {
  const { host = 'localhost', port, messagePattern, body } = await req.json();

  if (!port || !messagePattern) {
    return NextResponse.json(
      { error: 'port and messagePattern are required' },
      { status: 400 },
    );
  }

  try {
    const result = await sendTcp(host, Number(port), messagePattern, body ?? {});
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

function normalizePattern(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw));
  } catch {
    // Handle JS-like syntax: { cmd: 'get-all-companies' } → {"cmd":"get-all-companies"}
    const fixed = raw
      .replace(/'/g, '"')
      .replace(/(\w+)\s*:/g, '"$1":');
    try {
      return JSON.stringify(JSON.parse(fixed));
    } catch {
      return raw;
    }
  }
}

function sendTcp(
  host: string,
  port: number,
  pattern: string,
  data: unknown,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const client = new net.Socket();
    let responseData = '';

    const timeout = setTimeout(() => {
      client.destroy();
      reject(new Error('Connection timeout (10s)'));
    }, 10000);

    client.connect(port, host, () => {
      const payload = JSON.stringify({
        pattern: normalizePattern(pattern),
        data,
        id: crypto.randomUUID(),
      });

      const messageLength = Buffer.byteLength(payload);
      client.write(messageLength.toString() + '#' + payload);
    });

    client.on('data', (chunk) => {
      responseData += chunk.toString();

      const hashIndex = responseData.indexOf('#');
      if (hashIndex !== -1) {
        const expectedLength = parseInt(responseData.substring(0, hashIndex), 10);
        const jsonPart = responseData.substring(hashIndex + 1);

        if (Buffer.byteLength(jsonPart) >= expectedLength) {
          clearTimeout(timeout);
          client.destroy();
          try {
            resolve(JSON.parse(jsonPart.substring(0, expectedLength)));
          } catch {
            resolve({ raw: jsonPart.substring(0, expectedLength) });
          }
        }
      }
    });

    client.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });

    client.on('close', () => {
      clearTimeout(timeout);
      if (responseData) {
        try {
          const hashIndex = responseData.indexOf('#');
          if (hashIndex !== -1) {
            resolve(JSON.parse(responseData.substring(hashIndex + 1)));
          } else {
            resolve({ raw: responseData });
          }
        } catch {
          resolve({ raw: responseData });
        }
      }
    });
  });
}
