// Local Music & Offline Audio Storage Service using IndexedDB
// This provides persistent storage for local music and offline downloaded network songs

import { openVibeMusicDb, VIBE_MUSIC_STORES } from "@/lib/storage/vibeMusicDb";
import { BlobUrlRegistry } from "./BlobUrlRegistry";

const STORE_NAME = VIBE_MUSIC_STORES.localMusic.name;
const OFFLINE_STORE = VIBE_MUSIC_STORES.offlineAudios.name;

export interface StoredMusic {
  id: string;
  fileData: ArrayBuffer;
  fileType: string;
  fileName: string;
  fileSize?: number;
  title: string;
  artist: string;
  album: string;
  duration: number;
  coverData?: string;
  lyrics?: string; // LRC format lyrics content
  addedAt: number;
}

export interface OfflineAudioRecord {
  id: string;
  songId: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  cover?: string;
  lyrics?: string;
  translationLyrics?: string;
  format?: string;
  source: string;
  quality: string; // "lossless" | "hires" | "320k" | "128k"
  bitrate?: number;
  mimeType: string;
  fileData: ArrayBuffer;
  fileSize: number;
  downloadedAt: number;
  lastPlayedAt: number;
  isPinned: boolean;
}

// Open IndexedDB connection with version migration
const isIDBAvailable = typeof indexedDB !== "undefined";
const inMemoryLocalMusic = new Map<string, StoredMusic>();
const inMemoryOfflineAudios = new Map<string, OfflineAudioRecord>();

// Schema/version/upgrade live in @/lib/storage/vibeMusicDb (single open path).

interface RecordSize {
  file: number;
  cover: number;
  lyrics: number;
}
type SizedRecord = StoredMusic | OfflineAudioRecord;

/** 每条记录多大。读过、存过一次就记着：算占用时不用再把几千个音频文件整个读一遍 */
const knownSizes = {
  [STORE_NAME]: new Map<IDBValidKey, RecordSize>(),
  [OFFLINE_STORE]: new Map<IDBValidKey, RecordSize>(),
};
type SizedStore = keyof typeof knownSizes;

function sizeOf(record: SizedRecord): RecordSize {
  const cover = "songId" in record ? record.cover : record.coverData;
  return {
    file: record.fileData?.byteLength || record.fileSize || 0,
    // 字符串在内存里每个字两字节，是个约数
    cover: (cover?.length ?? 0) * 2,
    lyrics: (record.lyrics?.length ?? 0) * 2,
  };
}

function rememberSizes(name: SizedStore, records: readonly SizedRecord[]): void {
  for (const record of records) {
    knownSizes[name].set("songId" in record ? record.songId : record.id, sizeOf(record));
  }
}

async function readSizes(name: SizedStore): Promise<Map<string, RecordSize>> {
  if (!isIDBAvailable) {
    const memory: ReadonlyMap<string, SizedRecord> =
      name === STORE_NAME ? inMemoryLocalMusic : inMemoryOfflineAudios;
    return new Map(Array.from(memory, ([id, record]) => [id, sizeOf(record)]));
  }
  const db = await openVibeMusicDb();
  const known = knownSizes[name];
  return new Promise((resolve, reject) => {
    const sizes = new Map<string, RecordSize>();
    const transaction = db.transaction([name], "readonly");
    const store = transaction.objectStore(name);
    const request = store.getAllKeys();
    request.onsuccess = () => {
      const keys = request.result;
      let next = 0;
      // 没见过的一条条读，读完就丢，不把音频同时搬进内存
      const step = () => {
        for (; next < keys.length; next += 1) {
          const key = keys[next];
          const size = known.get(key);
          if (!size) {
            const one = store.get(key);
            one.onsuccess = () => {
              known.set(key, sizeOf(one.result as SizedRecord));
              step();
            };
            return;
          }
          sizes.set(String(key), size);
        }
        resolve(sizes);
      };
      step();
    };
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

// Save music file to IndexedDB
export const saveMusicFile = async (music: StoredMusic): Promise<void> => {
  if (!isIDBAvailable) {
    inMemoryLocalMusic.set(String(music.id), music);
    return;
  }
  const db = await openVibeMusicDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.put(music);

    request.onsuccess = () => {
      rememberSizes(STORE_NAME, [music]);
      resolve();
    };
    request.onerror = () => reject(request.error);
  });
};

// Get all stored music
export const getAllStoredMusic = async (): Promise<StoredMusic[]> => {
  if (!isIDBAvailable) {
    return Array.from(inMemoryLocalMusic.values());
  }
  const db = await openVibeMusicDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], "readonly");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      rememberSizes(STORE_NAME, request.result ?? []);
      resolve(request.result || []);
    };
    request.onerror = () => reject(request.error);
  });
};

/** 不含音频本体的记录：列清单、查重、算占用都够用 */
export type StoredMusicInfo = Omit<StoredMusic, "fileData">;

/**
 * 逐条读，读完一条就丢掉音频本体。
 * 一次全读会把几百首歌的音频同时搬进内存，界面跟着停住几百毫秒。
 */
async function readWithoutAudio<T extends { fileData: ArrayBuffer; fileSize?: number }>(
  storeName: string
): Promise<Array<Omit<T, "fileData">>> {
  const db = await openVibeMusicDb();
  return new Promise((resolve, reject) => {
    const infos: Array<Omit<T, "fileData">> = [];
    const request = db.transaction([storeName], "readonly").objectStore(storeName).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve(infos);
        return;
      }
      infos.push(withoutAudio(cursor.value as T));
      cursor.continue();
    };
    request.onerror = () => reject(request.error);
  });
}

function withoutAudio<T extends { fileData: ArrayBuffer; fileSize?: number }>({
  fileData,
  ...info
}: T): Omit<T, "fileData"> {
  return { ...info, fileSize: fileData?.byteLength || info.fileSize || 0 };
}

export const getAllStoredMusicInfo = async (): Promise<StoredMusicInfo[]> =>
  isIDBAvailable
    ? readWithoutAudio<StoredMusic>(STORE_NAME)
    : Array.from(inMemoryLocalMusic.values(), withoutAudio);

/** 只取编号，不碰音频，几千首也很快 */
export const getStoredMusicIds = async (): Promise<Set<string>> => {
  if (!isIDBAvailable) return new Set(inMemoryLocalMusic.keys());
  const db = await openVibeMusicDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction([STORE_NAME], "readonly").objectStore(STORE_NAME).getAllKeys();
    request.onsuccess = () => resolve(new Set(request.result.map(String)));
    request.onerror = () => reject(request.error);
  });
};

// Get a single music file
export const getStoredMusic = async (id: string | number): Promise<StoredMusic | null> => {
  const strId = String(id);
  if (!isIDBAvailable) {
    return inMemoryLocalMusic.get(strId) || null;
  }
  const db = await openVibeMusicDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], "readonly");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(strId);

    request.onsuccess = () => {
      if (request.result) {
        resolve(request.result);
      } else {
        const numId = Number(id);
        if (!isNaN(numId) && String(numId) !== strId) {
          const fallbackReq = store.get(numId);
          fallbackReq.onsuccess = () => resolve(fallbackReq.result || null);
          fallbackReq.onerror = () => resolve(null);
        } else {
          resolve(null);
        }
      }
    };
    request.onerror = () => reject(request.error);
  });
};

// Delete a music file
export const deleteStoredMusic = async (id: string): Promise<void> => {
  if (!isIDBAvailable) {
    inMemoryLocalMusic.delete(String(id));
    return;
  }
  const db = await openVibeMusicDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
};

/** 一次删掉几首：要么都删掉，要么都还在 */
export const deleteStoredMusics = async (ids: readonly string[]): Promise<void> => {
  if (!isIDBAvailable) {
    for (const id of ids) inMemoryLocalMusic.delete(id);
    return;
  }
  const db = await openVibeMusicDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    for (const id of ids) store.delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
};

// Clear all stored music
export const clearAllStoredMusic = async (): Promise<void> => {
  if (!isIDBAvailable) {
    inMemoryLocalMusic.clear();
    return;
  }
  const db = await openVibeMusicDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.clear();

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
};

// === Offline Network Audio Operations ===

export const saveOfflineAudio = async (record: OfflineAudioRecord): Promise<void> => {
  if (!isIDBAvailable) {
    inMemoryOfflineAudios.set(String(record.songId), record);
    return;
  }
  const db = await openVibeMusicDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([OFFLINE_STORE], "readwrite");
    const store = transaction.objectStore(OFFLINE_STORE);
    const request = store.put(record);

    request.onsuccess = () => {
      rememberSizes(OFFLINE_STORE, [record]);
      resolve();
    };
    request.onerror = () => reject(request.error);
  });
};

export const getOfflineAudio = async (songId: string): Promise<OfflineAudioRecord | null> => {
  const key = String(songId);
  if (!isIDBAvailable) {
    return inMemoryOfflineAudios.get(key) || null;
  }
  const db = await openVibeMusicDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([OFFLINE_STORE], "readonly");
    const store = transaction.objectStore(OFFLINE_STORE);
    const request = store.get(key);

    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
};

export const getAllOfflineAudios = async (): Promise<OfflineAudioRecord[]> => {
  if (!isIDBAvailable) {
    return Array.from(inMemoryOfflineAudios.values());
  }
  const db = await openVibeMusicDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([OFFLINE_STORE], "readonly");
    const store = transaction.objectStore(OFFLINE_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      rememberSizes(OFFLINE_STORE, request.result ?? []);
      resolve(request.result || []);
    };
    request.onerror = () => reject(request.error);
  });
};

export const deleteOfflineAudio = async (songId: string): Promise<void> => {
  const key = String(songId);
  if (!isIDBAvailable) {
    inMemoryOfflineAudios.delete(key);
    return;
  }
  const db = await openVibeMusicDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([OFFLINE_STORE], "readwrite");
    const store = transaction.objectStore(OFFLINE_STORE);
    const request = store.delete(key);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
};

export const clearAllOfflineAudios = async (): Promise<void> => {
  if (!isIDBAvailable) {
    inMemoryOfflineAudios.clear();
    return;
  }
  const db = await openVibeMusicDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([OFFLINE_STORE], "readwrite");
    const store = transaction.objectStore(OFFLINE_STORE);
    const request = store.clear();

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
};

// Create blob URL from stored music
export const createBlobUrlFromStoredMusic = (music: StoredMusic): string => {
  if (!music || !music.fileData) return "";
  try {
    const mimeType = music.fileType || "audio/mpeg";
    const blob =
      music.fileData instanceof Blob
        ? music.fileData
        : new Blob([music.fileData], { type: mimeType });
    return BlobUrlRegistry.getInstance().register(blob, `stored_${music.id}`);
  } catch (e) {
    console.error("Failed to create blob URL from stored music:", e);
    return "";
  }
};

export const createBlobUrlFromOfflineAudio = (record: OfflineAudioRecord): string => {
  if (!record || !record.fileData) return "";
  try {
    const mimeType = record.mimeType || "audio/mpeg";
    const blob =
      record.fileData instanceof Blob
        ? record.fileData
        : new Blob([record.fileData], { type: mimeType });
    return BlobUrlRegistry.getInstance().register(blob, `offline_${record.songId}`);
  } catch (e) {
    console.error("Failed to create blob URL from offline audio:", e);
    return "";
  }
};

// Detailed Storage Calculation Helper
export interface StorageDetailResult {
  localMusicBytes: number;
  localMusicCount: number;
  offlineAudioBytes: number;
  offlineAudioCount: number;
  coversBytes: number;
  lyricsBytes: number;
  indexedDbEstimateBytes: number;
  totalUsageBytes: number;
  /** 浏览器没说就是 0 */
  quotaBytes: number;
  /** 每个导入的文件多大，算码率用 */
  fileBytes: ReadonlyMap<string, number>;
}

export const getStorageDetails = async (): Promise<StorageDetailResult> => {
  let localMusicBytes = 0;
  let localMusicCount = 0;
  let offlineAudioBytes = 0;
  let offlineAudioCount = 0;
  let coversBytes = 0;
  let lyricsBytes = 0;
  const fileBytes = new Map<string, number>();

  try {
    const files = await readSizes(STORE_NAME);
    localMusicCount = files.size;
    for (const [id, { file, cover, lyrics }] of files) {
      localMusicBytes += file;
      coversBytes += cover;
      lyricsBytes += lyrics;
      fileBytes.set(id, file);
    }
  } catch {
    // Ignore error
  }

  try {
    const downloads = await readSizes(OFFLINE_STORE);
    offlineAudioCount = downloads.size;
    for (const { file, cover, lyrics } of downloads.values()) {
      offlineAudioBytes += file;
      coversBytes += cover;
      lyricsBytes += lyrics;
    }
  } catch {
    // Ignore error
  }

  let totalUsageBytes = localMusicBytes + offlineAudioBytes + coversBytes + lyricsBytes;
  let quotaBytes = 0;
  let indexedDbEstimateBytes = totalUsageBytes;

  if (typeof navigator !== "undefined" && navigator.storage && navigator.storage.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      if (estimate.usage) {
        indexedDbEstimateBytes = estimate.usage;
        totalUsageBytes = Math.max(totalUsageBytes, estimate.usage);
      }
      if (estimate.quota) {
        quotaBytes = estimate.quota;
      }
    } catch {
      // Ignore
    }
  }

  return {
    localMusicBytes,
    localMusicCount,
    offlineAudioBytes,
    offlineAudioCount,
    coversBytes,
    lyricsBytes,
    indexedDbEstimateBytes,
    totalUsageBytes,
    quotaBytes,
    fileBytes,
  };
};
