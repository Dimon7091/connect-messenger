// modules/presence/presence.service.ts
import type { UserPresenceResponse } from '@messenger/shared-schema';
import type { StompBroker } from '../../plugins/stompPlugin.js';

export interface PresenceService {
  subscribe(subscriberId: string, targetUserId: string): Promise<UserPresenceResponse>;
  unsubscribe(subscriberId: string, targetUserId: string): void;
  onSessionConnected(userId: string, sessionRef: object): void;
  onSessionDisconnected(userId: string, sessionRef: object): void;
  getUserPresence(userId: string): Promise<UserPresenceResponse>;
  getUsersPresenceMap(
    users: Array<{ id: string; lastSeenAt: Date | null }>
  ): Promise<Map<string, UserPresenceResponse>>;
  getOnlineUsersCount(): Promise<number>;
  destroy(): void;
}

export const createPresenceService = (deps: {
  updateLastSeenInDb: (userId: string, lastSeenAt: Date) => Promise<void>;
  getUserLastSeenFromDb: (userId: string) => Promise<Date | null>;
  getStomp: () => StompBroker;
  onError?: (err: unknown, context: string) => void;
}): PresenceService => {
  // 1. Кэш активных STOMP-сессий: userId -> Set<session>
  const activeSessions = new Map<string, Set<object>>();
  // 2. Кэш последнего времени в сети: userId -> Date
  const lastSeenCache = new Map<string, Date>();
  // 3. Таймеры отложенного офлайна (grace period 5 сек)
  const offlineTimers = new Map<string, NodeJS.Timeout>();

  // 4. Реестр подписок
  // targetUserId -> Set<subscriberId> (кто подписан на targetUserId)
  const subscribersByTarget = new Map<string, Set<string>>();
  // subscriberId -> Set<targetUserId> (на кого подписан subscriberId — для быстрой очистки при дисконнекте)
  const targetsBySubscriber = new Map<string, Set<string>>();

  const GRACE_PERIOD_MS = 3_000;

  const MAX_LAST_SEEN_CACHE_SIZE = 5_000;

  function setLastSeenCache(userId: string, date: Date): void {
    // Удаляем, чтобы при повторной вставке ключ переместился в конец (стал самым "свежим")
    if (lastSeenCache.has(userId)) {
      lastSeenCache.delete(userId);
    } else if (lastSeenCache.size >= MAX_LAST_SEEN_CACHE_SIZE) {
      // Вытесняем самый старый элемент из начала Map
      const oldestKey = lastSeenCache.keys().next().value;
      if (oldestKey !== undefined) {
        lastSeenCache.delete(oldestKey);
      }
    }
    lastSeenCache.set(userId, date);
  }

  function buildStatusEvent(userId: string, isOnline: boolean, lastSeenAt: Date | null): string {
    return JSON.stringify({
      type: 'user_presence',
      payload: {
        userId,
        isOnline,
        lastSeenAt: lastSeenAt ? lastSeenAt.toISOString() : null,
      } satisfies UserPresenceResponse,
    });
  }

  // Аналог broadcastStatusToSubscribers
  function broadcastStatusToSubscribers(
    targetUserId: string,
    isOnline: boolean,
    timestamp: Date
  ): void {
    const subscribers = subscribersByTarget.get(targetUserId);

    if (!subscribers || subscribers.size === 0) return;

    const stomp = deps.getStomp();
    const body = buildStatusEvent(targetUserId, isOnline, timestamp);

    for (const subscriberId of subscribers) {
      stomp.sendToUser(subscriberId, 'status', {}, body);
    }
  }

  // Очистка всех подписок пользователя, если он полностью отключился
  function cleanupSubscriber(subscriberId: string): void {
    const targets = targetsBySubscriber.get(subscriberId);
    if (!targets) return;

    for (const targetId of targets) {
      const subs = subscribersByTarget.get(targetId);
      if (subs) {
        subs.delete(subscriberId);
        if (subs.size === 0) subscribersByTarget.delete(targetId);
      }
    }
    targetsBySubscriber.delete(subscriberId);
  }

  return {
    async subscribe(subscriberId: string, targetUserId: string): Promise<UserPresenceResponse> {
      let subs = subscribersByTarget.get(targetUserId);
      if (!subs) {
        subs = new Set();
        subscribersByTarget.set(targetUserId, subs);
      }
      subs.add(subscriberId);

      let targets = targetsBySubscriber.get(subscriberId);
      if (!targets) {
        targets = new Set();
        targetsBySubscriber.set(subscriberId, targets);
      }
      targets.add(targetUserId);

      // Вычисляем текущий статус targetUserId
      const isOnline = (activeSessions.get(targetUserId)?.size ?? 0) > 0;
      let lastSeen = lastSeenCache.get(targetUserId) ?? null;

      if (!lastSeen && !isOnline) {
        lastSeen = await deps.getUserLastSeenFromDb(targetUserId);
        if (lastSeen) {
          setLastSeenCache(targetUserId, lastSeen);
        }
      }

      return {
        userId: targetUserId,
        isOnline,
        lastSeenAt: lastSeen ? lastSeen.toISOString() : null,
      };
    },

    unsubscribe(subscriberId: string, targetUserId: string): void {
      const subs = subscribersByTarget.get(targetUserId);
      if (subs) {
        subs.delete(subscriberId);
        if (subs.size === 0) subscribersByTarget.delete(targetUserId);
      }

      const targets = targetsBySubscriber.get(subscriberId);
      if (targets) {
        targets.delete(targetUserId);
        if (targets.size === 0) targetsBySubscriber.delete(subscriberId);
      }
    },

    // Вызывается из stompPlugin при CONNECT
    onSessionConnected(userId: string, sessionRef: object): void {
      const pendingTimer = offlineTimers.get(userId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        offlineTimers.delete(userId);
      }

      let userSessions = activeSessions.get(userId);
      const wasOffline = !userSessions || userSessions.size === 0;

      if (!userSessions) {
        userSessions = new Set();
        activeSessions.set(userId, userSessions);
      }

      userSessions.add(sessionRef);
      const now = new Date();
      setLastSeenCache(userId, now);

      if (wasOffline) {
        broadcastStatusToSubscribers(userId, true, now);
      }
    },

    // Вызывается из stompPlugin при DISCONNECT / close
    onSessionDisconnected(userId: string, sessionRef: object): void {
      const userSessions = activeSessions.get(userId);
      if (!userSessions) return;

      userSessions.delete(sessionRef);

      if (userSessions.size === 0) {
        activeSessions.delete(userId);

        const timer = setTimeout(async () => {
          offlineTimers.delete(userId);
          if ((activeSessions.get(userId)?.size ?? 0) > 0) return;

          // Удаляем подписки ушедшего в офлайн пользователя, чтобы не слать ему события впустую
          cleanupSubscriber(userId);

          const offlineAt = new Date();
          setLastSeenCache(userId, offlineAt);

          try {
            await deps.updateLastSeenInDb(userId, offlineAt);
          } catch (err) {
            deps.onError?.(err, 'updateLastSeenInDb');
          }

          broadcastStatusToSubscribers(userId, false, offlineAt);
        }, GRACE_PERIOD_MS);

        timer.unref();
        offlineTimers.set(userId, timer);
      }
    },

    // Для HTTP-эндпоинтов (список чатов, профиль)
    async getUserPresence(userId: string): Promise<UserPresenceResponse> {
      const isOnline = (activeSessions.get(userId)?.size ?? 0) > 0;
      const cachedDate = lastSeenCache.get(userId) ?? (await deps.getUserLastSeenFromDb(userId));

      return {
        userId,
        isOnline,
        lastSeenAt: cachedDate ? cachedDate.toISOString() : null,
      };
    },

    async getUsersPresenceMap(
      users: Array<{ id: string }>
    ): Promise<Map<string, UserPresenceResponse>> {
      const result = new Map<string, UserPresenceResponse>();
      for (const u of users) {
        result.set(u.id, await this.getUserPresence(u.id));
      }
      return result;
    },

    async getOnlineUsersCount(): Promise<number> {
      return activeSessions.size;
    },

    destroy(): void {
      for (const timer of offlineTimers.values()) {
        clearTimeout(timer);
      }
      offlineTimers.clear();
      activeSessions.clear();
      lastSeenCache.clear();
      subscribersByTarget.clear();
      targetsBySubscriber.clear();
    },
  };
};
