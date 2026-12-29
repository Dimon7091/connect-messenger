// modules/user-blocks/user-block.service.ts
import type { DbInstance } from '@messenger/database';
import type { BlockedUserItem, UserBlockRepository } from './user-block.repository.js';
import { BadRequestError, ConflictError } from '../../lib/errors.js';

type DbOrTx = Parameters<UserBlockRepository['withExecutor']>[0];

export interface BlockStatus {
  isBlockedByMe: boolean;
  isBlockedByTarget: boolean;
}

export interface UserBlockService {
  withExecutor(executor: DbOrTx): UserBlockService;
  blockUser(blockerId: string, blockedId: string): Promise<string>;
  unblockUser(blockerId: string, blockedId: string): Promise<boolean>;
  isEitherBlocked(userAId: string, userBId: string): Promise<boolean>;
  getBlockStatus(currentUserId: string, targetUserId: string): Promise<BlockStatus>;
  getBlockedUsers(
    blockerId: string,
    params: { limit: number; offset: number }
  ): Promise<BlockedUserItem[]>;
  getBlockedIds(blockerId: string): Promise<string[]>;
  clearCache(): void;
}

interface PairCacheEntry {
  // Храним ID тех, кто поставил блок в этой паре (Set из 0, 1 или 2 элементов)
  blockers: Set<string>;
}

export function createUserBlockService(
  repo: UserBlockRepository,
  sharedCache?: Map<string, PairCacheEntry>
): UserBlockService {
  const MAX_CACHE_SIZE = 5_000;
  // Используем общий кэш, чтобы экземпляры после withExecutor видели актуальный кэш
  const pairCache = sharedCache ?? new Map<string, PairCacheEntry>();

  function getPairKey(userAId: string, userBId: string): string {
    return userAId < userBId ? `${userAId}:${userBId}` : `${userBId}:${userAId}`;
  }

  function setCache(key: string, entry: PairCacheEntry): void {
    if (pairCache.has(key)) {
      pairCache.delete(key);
    } else if (pairCache.size >= MAX_CACHE_SIZE) {
      const oldestKey = pairCache.keys().next().value;
      if (oldestKey !== undefined) {
        pairCache.delete(oldestKey);
      }
    }
    pairCache.set(key, entry);
  }

  function getCachedPair(userAId: string, userBId: string): PairCacheEntry | undefined {
    const key = getPairKey(userAId, userBId);
    const entry = pairCache.get(key);
    if (entry) {
      // Обновляем позицию для LRU
      pairCache.delete(key);
      pairCache.set(key, entry);
    }
    return entry;
  }

  async function loadPairToCache(userAId: string, userBId: string): Promise<PairCacheEntry> {
    const status = await repo.getBlockStatus(userAId, userBId);
    const blockers = new Set<string>();
    if (status.isBlockedByMe) blockers.add(userAId);
    if (status.isBlockedByTarget) blockers.add(userBId);

    const entry: PairCacheEntry = { blockers };
    setCache(getPairKey(userAId, userBId), entry);
    return entry;
  }

  return {
    withExecutor(executor: DbInstance): UserBlockService {
      return createUserBlockService(repo.withExecutor(executor), pairCache);
    },

    async blockUser(blockerId: string, blockedId: string): Promise<string> {
      if (blockerId === blockedId) {
        throw new BadRequestError('Cannot block yourself');
      }

      await repo.block(blockerId, blockedId);

      // Обновляем или инвалидируем кэш для этой пары
      const key = getPairKey(blockerId, blockedId);
      const existing = pairCache.get(key);
      if (existing) {
        existing.blockers.add(blockerId);
        setCache(key, existing);
        return blockedId;
      } else {
        // Если пары не было в кэше, лучше загрузить полное состояние из БД
        // (вдруг blockedId уже блокировал blockerId ранее)
        await loadPairToCache(blockerId, blockedId);
        return blockedId;
      }
    },

    async unblockUser(blockerId: string, blockedId: string): Promise<boolean> {
      const removed = await repo.unblock(blockerId, blockedId);

      const key = getPairKey(blockerId, blockedId);
      const existing = pairCache.get(key);
      if (existing) {
        existing.blockers.delete(blockerId);
        setCache(key, existing);
      }

      return removed;
    },

    // Горячий путь: вызывается при каждой отправке сообщения (0 запросов в БД при попадании в кэш)
    async isEitherBlocked(userAId: string, userBId: string): Promise<boolean> {
      if (userAId === userBId) return false;

      const cached = getCachedPair(userAId, userBId) ?? (await loadPairToCache(userAId, userBId));
      return cached.blockers.size > 0;
    },

    async getBlockStatus(currentUserId: string, targetUserId: string): Promise<BlockStatus> {
      if (currentUserId === targetUserId) {
        return { isBlockedByMe: false, isBlockedByTarget: false };
      }

      const cached =
        getCachedPair(currentUserId, targetUserId) ??
        (await loadPairToCache(currentUserId, targetUserId));

      return {
        isBlockedByMe: cached.blockers.has(currentUserId),
        isBlockedByTarget: cached.blockers.has(targetUserId),
      };
    },

    async getBlockedUsers(
      blockerId: string,
      params: { limit: number; offset: number }
    ): Promise<BlockedUserItem[]> {
      return repo.findBlockedUsers(blockerId, params);
    },

    async getBlockedIds(blockerId): Promise<string[]> {
      return repo.findBlockedIds(blockerId);
    },

    clearCache(): void {
      pairCache.clear();
    },
  };
}
