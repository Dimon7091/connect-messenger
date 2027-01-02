// plugins/stompPlugin.ts
import fp from 'fastify-plugin';
import websocket from '@fastify/websocket';
import type { FastifyInstance } from 'fastify';
import type { WebSocket } from '@fastify/websocket';

export interface StompBroker {
  send: (destination: string, headers: Record<string, string>, body: string) => void;
  sendToUser: (
    userId: string,
    queue: string,
    headers: Record<string, string>,
    body: string
  ) => void;
  setListeners: (listeners: {
    onConnect: (userId: string, session: object) => void;
    onDisconnect: (userId: string, session: object) => void;
  }) => void;
}

export type StompHandler = (
  event: { type: string; payload: unknown },
  headers: Record<string, string>,
  broker: StompBroker
) => Promise<void> | void;

interface Subscription {
  session: ClientSession;
  subId: string;
  destination: string;
}

interface ClientSession {
  socket: WebSocket;
  userId: string;
  subscriptions: Map<string, Subscription>;
  sendSockJs: (rawStompFrame: string) => void;
}

// ---------- константы ----------
const STOMP_HB_SEND_MS = 10_000; // что сервер обещает в CONNECTED
const STOMP_HB_RECV_MS = 10_000; // чего сервер ждёт от клиента
const MAX_BUFFER_BYTES = 64 * 1024; // макс. незавершённый фрейм
const MAX_FRAME_BYTES = 256 * 1024; // maxPayload для ws
const SOCKJS_HB_MS = 25_000;

// ---------- сборка исходящего фрейма ----------
function sanitizeHeaderValue(v: string): string {
  return String(v).replace(/[\r\n\0]/g, '');
}

function buildFrame(command: string, headers: Record<string, string>, body = ''): string {
  const lines = [sanitizeHeaderValue(command)];
  for (const [k, v] of Object.entries(headers)) {
    lines.push(`${sanitizeHeaderValue(k)}:${sanitizeHeaderValue(String(v))}`);
  }
  if (body) {
    lines.push(`content-length:${Buffer.byteLength(body, 'utf8')}`);
  }
  return `${lines.join('\n')}\n\n${body}\0`;
}

// ---------- парсинг входящего фрейма ----------
interface ParsedFrame {
  command: string;
  headers: Record<string, string>;
  body: string;
  contentLengthMismatch: boolean;
}

function getHeader(headers: Record<string, string>, name: string): string | undefined {
  if (name in headers) return headers[name];
  const lower = name.toLowerCase();
  for (const k of Object.keys(headers)) {
    if (k.toLowerCase() === lower) return headers[k];
  }
  return undefined;
}

function parseFrame(raw: string): ParsedFrame | null {
  const clean = raw.replace(/\0+$/, '');
  const splitIdx = clean.indexOf('\n\n');
  if (splitIdx === -1) return null;

  const headerLines = clean.slice(0, splitIdx).split(/\r?\n/);
  const command = headerLines.shift()?.trim().toUpperCase();
  if (!command) return null;

  const headers: Record<string, string> = {};
  for (const line of headerLines) {
    const colon = line.indexOf(':');
    if (colon !== -1) {
      headers[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
    }
  }

  const body = clean.slice(splitIdx + 2);

  let contentLengthMismatch = false;
  const cl = getHeader(headers, 'content-length');
  if (cl) {
    const expected = parseInt(cl, 10);
    if (!Number.isNaN(expected) && Buffer.byteLength(body, 'utf8') !== expected) {
      contentLengthMismatch = true;
    }
  }

  return { command, headers, body, contentLengthMismatch };
}

// ---------- извлечение полных фреймов из буфера ----------
function extractFrames(buffer: Buffer): { frames: string[]; remaining: Buffer } {
  const frames: string[] = [];
  let offset = 0;

  while (offset < buffer.length) {
    const slice = buffer.subarray(offset);

    // Пропускаем входящие STOMP-heartbeat (\n или \r\n)
    let skip = 0;
    while (
      skip < slice.length &&
      (slice[skip] === 0x0a || (slice[skip] === 0x0d && slice[skip + 1] === 0x0a))
    ) {
      skip += slice[skip] === 0x0a ? 1 : 2;
    }
    if (skip > 0) {
      offset += skip;
      continue;
    }

    const headerEnd = slice.indexOf('\n\n');
    if (headerEnd === -1) break;

    const headerText = slice.subarray(0, headerEnd).toString('utf8');
    const clMatch = /(?:^|\n)\s*content-length\s*:\s*(\d+)/i.exec(headerText);

    let frameEndRel: number;
    if (clMatch && clMatch[1]) {
      const bodyLen = parseInt(clMatch[1], 10);
      const bodyStart = headerEnd + 2;
      const nullPos = bodyStart + bodyLen;
      if (slice.length < nullPos + 1) break;
      frameEndRel = nullPos + 1; // +1 на \0
    } else {
      const nullIdx = slice.indexOf(0, headerEnd + 2);
      if (nullIdx === -1) break;
      frameEndRel = nullIdx + 1;
    }

    const frameBuf = slice.subarray(0, frameEndRel - 1); // без \0
    frames.push(frameBuf.toString('utf8'));
    offset += frameEndRel;
  }

  return { frames, remaining: buffer.subarray(offset) };
}

// ---------- плагин ----------
export default fp(
  async (app: FastifyInstance) => {
    await app.register(websocket, {
      options: { maxPayload: MAX_FRAME_BYTES },
    });

    const sessions = new Set<ClientSession>();
    const subsByDest = new Map<string, Set<Subscription>>();

    const addSubscription = (session: ClientSession, subId: string, dest: string) => {
      const old = session.subscriptions.get(subId);
      if (old) removeSubscription(old);

      const sub: Subscription = { session, subId, destination: dest };
      session.subscriptions.set(subId, sub);

      let set = subsByDest.get(dest);
      if (!set) {
        set = new Set();
        subsByDest.set(dest, set);
      }
      set.add(sub);
    };

    const removeSubscription = (sub: Subscription) => {
      sub.session.subscriptions.delete(sub.subId);
      const set = subsByDest.get(sub.destination);
      if (set) {
        set.delete(sub);
        if (set.size === 0) subsByDest.delete(sub.destination);
      }
    };

    const removeSession = (session: ClientSession) => {
      for (const sub of Array.from(session.subscriptions.values())) {
        removeSubscription(sub);
      }
      sessions.delete(session);
    };

    let onConnectListener: ((userId: string, session: object) => void) | null = null;
    let onDisconnectListener: ((userId: string, session: object) => void) | null = null;

    const stomp: StompBroker = {
      send(destination, headers, body) {
        const subs = subsByDest.get(destination);

        if (!subs) return;
        for (const sub of subs) {
          if (sub.session.socket.readyState !== 1) continue;
          const frame = buildFrame(
            'MESSAGE',
            {
              ...headers,
              destination,
              subscription: sub.subId,
              'message-id': `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
              'content-type': headers['content-type'] ?? 'application/json',
            },
            body
          );
          try {
            sub.session.sendSockJs(frame);
          } catch (err) {
            app.log.error({ err, destination }, 'STOMP: send failed');
          }
        }
      },
      sendToUser(userId, queue, headers, body) {
        stomp.send(`/user/${userId}/queue/${queue}`, headers, body);
      },

      setListeners(listeners) {
        onConnectListener = listeners.onConnect;
        onDisconnectListener = listeners.onDisconnect;
      },
    };

    // --- регистрация обработчика ---
    let currentHandler: StompHandler | null = null;

    app.decorate('stomp', stomp);
    app.decorate('stompHandlers', {
      async handle(
        event: { type: string; payload: unknown },
        headers: Record<string, string>,
        broker: StompBroker
      ) {
        if (!currentHandler) {
          app.log.warn('STOMP: no handler registered');
          return;
        }
        return currentHandler(event, headers, broker);
      },
      set(handler: StompHandler | null) {
        currentHandler = handler;
      },
    });

    // --- SockJS info ---
    app.get('/ws/info', async (_req, reply) => {
      reply.header('Access-Control-Allow-Origin', '*');
      reply.header('Cache-Control', 'no-store');
      return {
        websocket: true,
        origins: ['*:*'],
        cookie_needed: false,
        entropy: Math.floor(Math.random() * 1_000_000_000),
      };
    });

    // --- WebSocket endpoint ---
    app.get('/ws/:serverId/:sessionId/websocket', { websocket: true }, socket => {
      let session: ClientSession | null = null;
      let buffer: Buffer = Buffer.alloc(0);
      let sockJsHeartbeat: NodeJS.Timeout | null = null;
      let stompHeartbeat: NodeJS.Timeout | null = null;
      let inactivityTimer: NodeJS.Timeout | null = null;
      let recvTimeoutMs = 0;
      let closed = false;

      socket.send('o');

      sockJsHeartbeat = setInterval(() => {
        if (socket.readyState === 1) socket.send('h');
      }, SOCKJS_HB_MS);

      const sendSockJs = (rawStompFrame: string) => {
        if (socket.readyState === 1) {
          socket.send(`a${JSON.stringify([rawStompFrame])}`);
        }
      };

      const closeSoon = () => {
        // Даём ws секунду на flush уже запланированных кадров
        setTimeout(() => {
          try {
            socket.close();
          } catch {
            /* noop */
          }
        }, 10);
      };

      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (sockJsHeartbeat) clearInterval(sockJsHeartbeat);
        if (stompHeartbeat) clearInterval(stompHeartbeat);
        if (inactivityTimer) clearTimeout(inactivityTimer);
        if (session) {
          removeSession(session);
          onDisconnectListener?.(session.userId, session);
          app.log.info({ userId: session.userId }, 'STOMP: disconnected');
        }
      };

      const resetInactivity = (ms: number) => {
        if (inactivityTimer) clearTimeout(inactivityTimer);
        if (ms <= 0) return;
        inactivityTimer = setTimeout(() => {
          app.log.warn({ userId: session?.userId }, 'STOMP: heartbeat timeout');
          try {
            socket.close(1001, 'Heartbeat timeout');
          } catch {
            /* noop */
          }
        }, ms);
      };

      const handleFrame = async (frame: ParsedFrame) => {
        // ---------- CONNECT / STOMP ----------
        if (frame.command === 'CONNECT' || frame.command === 'STOMP') {
          if (session) {
            sendSockJs(buildFrame('ERROR', { message: 'Already connected' }));
            closeSoon();
            return;
          }

          const rawAuth =
            getHeader(frame.headers, 'Auth-Token') ?? getHeader(frame.headers, 'Authorization');
          if (!rawAuth) {
            sendSockJs(buildFrame('ERROR', { message: 'Missing Auth-Token' }));
            closeSoon();
            return;
          }

          const token = rawAuth.startsWith('Bearer ') ? rawAuth.slice(7).trim() : rawAuth;

          // 1. Валидация JWT-токена
          let userId: string;
          try {
            const decoded = app.jwt.verify(token) as { sub?: unknown };
            if (!decoded || typeof decoded.sub !== 'string' || decoded.sub.length === 0) {
              throw new Error('Invalid sub claim');
            }
            userId = decoded.sub;
          } catch (err) {
            app.log.warn({ err }, 'STOMP: invalid token');
            sendSockJs(buildFrame('ERROR', { message: 'Invalid token' }));
            closeSoon();
            return;
          }

          // 2. Проверка бана (из кэша / БД)
          try {
            const isBanned = await app.userService.isUserBanned(userId);
            if (isBanned) {
              sendSockJs(buildFrame('ERROR', { message: 'Account is banned' }));
              closeSoon();
              return;
            }
          } catch (err) {
            app.log.error({ err, userId }, 'STOMP: failed to check ban status');
            sendSockJs(buildFrame('ERROR', { message: 'Internal server error' }));
            closeSoon();
            return;
          }

          // 3. Регистрация активной сессии
          session = {
            socket,
            userId,
            subscriptions: new Map(),
            sendSockJs,
          };
          sessions.add(session);
          onConnectListener?.(session.userId, session);

          // ----- negotiate heart-beat -----
          const hb = getHeader(frame.headers, 'heart-beat');
          let sendInterval = 0;
          if (hb) {
            const [cxS = '0', cyS = '0'] = hb.split(',');
            const cx = parseInt(cxS, 10) || 0;
            const cy = parseInt(cyS, 10) || 0;

            if (cy > 0 && STOMP_HB_SEND_MS > 0) {
              // Клиент готов принимать (cy); наш интервал отправки = max(sv_send, cy)
              sendInterval = Math.max(STOMP_HB_SEND_MS, cy);
            }

            if (cx > 0 && STOMP_HB_RECV_MS > 0) {
              // Клиент будет слать (cx); ждём max(sv_recv, cx) с запасом x2
              recvTimeoutMs = Math.max(STOMP_HB_RECV_MS, cx) * 2;
            }
          }

          sendSockJs(
            buildFrame('CONNECTED', {
              version: '1.2',
              'heart-beat': `${STOMP_HB_SEND_MS},${STOMP_HB_RECV_MS}`,
              session: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
            })
          );

          if (sendInterval > 0) {
            stompHeartbeat = setInterval(() => {
              if (socket.readyState === 1) sendSockJs('\n');
            }, sendInterval);
          }
          if (recvTimeoutMs > 0) resetInactivity(recvTimeoutMs);

          app.log.info({ userId: session.userId }, 'STOMP: connected');
          return;
        }

        if (!session) {
          sendSockJs(buildFrame('ERROR', { message: 'Not connected' }));
          closeSoon();
          return;
        }

        const receiptId = getHeader(frame.headers, 'receipt');
        const sendReceipt = () => {
          if (receiptId) {
            sendSockJs(buildFrame('RECEIPT', { 'receipt-id': receiptId }));
          }
        };

        // ---------- SUBSCRIBE ----------
        if (frame.command === 'SUBSCRIBE') {
          const subId = getHeader(frame.headers, 'id');
          let dest = getHeader(frame.headers, 'destination');
          if (!subId || !dest) {
            sendSockJs(buildFrame('ERROR', { message: 'Missing id or destination' }));
            return;
          }

          const ack = getHeader(frame.headers, 'ack');
          if (ack && ack !== 'auto') {
            app.log.warn(
              { userId: session.userId, ack },
              'STOMP: only ack:auto supported, treating as auto'
            );
          }

          if (dest.startsWith('/user/queue/')) {
            const queue = dest.slice('/user/queue/'.length);
            dest = `/user/${session.userId}/queue/${queue}`;
          } else if (dest.startsWith('/user/')) {
            app.log.warn({ userId: session.userId, dest }, 'STOMP: forbidden subscription');
            sendSockJs(buildFrame('ERROR', { message: 'Forbidden destination' }));
            return;
          }

          addSubscription(session, subId, dest);
          app.log.info({ userId: session.userId, dest, subId }, 'STOMP: subscribed');
          sendReceipt();
          return;
        }

        // ---------- UNSUBSCRIBE ----------
        if (frame.command === 'UNSUBSCRIBE') {
          const subId = getHeader(frame.headers, 'id');
          if (subId) {
            const sub = session.subscriptions.get(subId);
            if (sub) removeSubscription(sub);
          }
          sendReceipt();
          return;
        }

        // ---------- SEND ----------
        if (frame.command === 'SEND') {
          // Блокируем любые исходящие команды от забаненного пользователя и разрываем сессию
          if (await app.userService.isUserBanned(session.userId)) {
            sendSockJs(buildFrame('ERROR', { message: 'Account is banned' }));
            closeSoon();
            return;
          }

          const dest = getHeader(frame.headers, 'destination') ?? '';
          if (!dest.startsWith('/app/')) {
            sendSockJs(
              buildFrame('ERROR', {
                message: 'SEND only allowed to /app/*',
              })
            );
            return;
          }

          let event: { type: string; payload: unknown };
          try {
            event = JSON.parse(frame.body);
          } catch {
            app.log.warn({ body: frame.body }, 'STOMP: invalid JSON');
            sendSockJs(buildFrame('ERROR', { message: 'Invalid JSON' }));
            return;
          }
          if (!event || typeof event.type !== 'string') {
            sendSockJs(buildFrame('ERROR', { message: 'Missing event.type' }));
            return;
          }

          try {
            await app.stompHandlers.handle(
              event,
              { ...frame.headers, 'x-user-id': session.userId },
              stomp
            );
            sendReceipt();
          } catch (err) {
            app.log.error({ err, event }, 'STOMP: handler error');
            sendSockJs(buildFrame('ERROR', { message: 'Handler error' }));
          }
          return;
        }

        // ---------- DISCONNECT ----------
        if (frame.command === 'DISCONNECT') {
          sendReceipt();
          closeSoon();
          return;
        }

        // ---------- ACK / NACK ----------
        if (frame.command === 'ACK' || frame.command === 'NACK') {
          return; // поддерживаем только ack:auto
        }

        app.log.debug({ command: frame.command }, 'STOMP: unhandled command');
      };

      const processBuffer = async () => {
        if (buffer.length > MAX_BUFFER_BYTES) {
          app.log.warn({ size: buffer.length, userId: session?.userId }, 'STOMP: buffer overflow');
          sendSockJs(buildFrame('ERROR', { message: 'Buffer overflow' }));
          try {
            socket.close(1009, 'Frame too large');
          } catch {
            /* noop */
          }
          return;
        }

        const { frames, remaining } = extractFrames(buffer);
        buffer = remaining;

        for (const raw of frames) {
          if (!raw) continue;
          const frame = parseFrame(raw);
          if (!frame) continue;
          if (frame.contentLengthMismatch) {
            app.log.warn({ command: frame.command }, 'STOMP: content-length mismatch');
          }
          await handleFrame(frame);
          if (closed) return;
        }
      };

      // Сериализуем обработку сообщений, чтобы SEND'ы не обгоняли друг друга
      let processing: Promise<void> = Promise.resolve();

      socket.on('message', data => {
        processing = processing
          .then(async () => {
            if (closed) return;

            if (recvTimeoutMs > 0) resetInactivity(recvTimeoutMs);

            let incoming: Buffer;
            if (Buffer.isBuffer(data)) incoming = data;
            else if (Array.isArray(data)) incoming = Buffer.concat(data);
            else if (data instanceof ArrayBuffer) incoming = Buffer.from(data);
            else incoming = Buffer.from(String(data));

            // SockJS-обёртка: a["..."]
            const text = incoming.toString('utf8');
            let sockJsMessages: string[];
            try {
              const parsed = JSON.parse(text);
              sockJsMessages = Array.isArray(parsed) ? parsed.map(String) : [String(parsed)];
            } catch {
              sockJsMessages = [text];
            }

            for (const msg of sockJsMessages) {
              // SockJS-хартбит
              if (msg === '\n' || msg === '\r\n' || msg === 'h') {
                if (recvTimeoutMs > 0) resetInactivity(recvTimeoutMs);
                continue;
              }
              buffer = Buffer.concat([buffer, Buffer.from(msg, 'utf8')]);
            }

            await processBuffer();
          })
          .catch(err => {
            app.log.error({ err }, 'STOMP: message processing error');
          });
      });

      socket.on('error', err => {
        app.log.error({ err, userId: session?.userId }, 'STOMP: socket error');
        cleanup();
      });

      socket.on('close', cleanup);
    });

    app.addHook('onClose', async () => {
      onConnectListener = null;
      onDisconnectListener = null;
    });
  },
  {
    name: 'stomp',
    // Если в проекте используется старая версия пакета, замените на 'fastify-jwt'
    dependencies: ['@fastify/jwt'],
  }
);
