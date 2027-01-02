import type { StompBroker, StompHandler } from '../plugins/stompPlugin';
declare module 'fastify' {
  interface FastifyInstance {
    stomp: StompBroker;
    stompHandlers: {
      handle: (
        event: { type: string; payload: unknown },
        headers: Record<string, string>,
        broker: StompBroker
      ) => Promise<void>;
      set: (handler: StompHandler | null) => void;
    };
  }
}
