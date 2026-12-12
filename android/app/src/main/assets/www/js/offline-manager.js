/**
 * VeeMaps - Offline Map, Tile Manager & IndexedDB Media Storage
 * IndexedDB storage for tiles, packs, media, and target database
 */

class OfflineMapManager {
  constructor(options = {}) {
    this.dbName = 'GeoTrilaterationOfflineDB';
    this.dbVersion = 3;
    this.db = null;
    this.isDownloading = false;
    this.abortController = null;
    this.tileUrlTemplate = options.tileUrl || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    this.subdomains = ['a', 'b', 'c'];
    this.isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.isOnline = true;
        document.dispatchEvent(new CustomEvent('network:status', { detail: { online: true } }));
      });
      window.addEventListener('offline', () => {
        this.isOnline = false;
        document.dispatchEvent(new CustomEvent('network:status', { detail: { online: false } }));
      });
    }
  }

  /**
   * Initialize IndexedDB database (tiles, packs, media, targets)
   */
  async initDB() {
    if (this.db) return this.db;

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains('tiles')) {
          db.createObjectStore('tiles'); // key: `${layer}/${z}/${x}/${y}`
        }
        if (!db.objectStoreNames.contains('packs')) {
          db.createObjectStore('packs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('media')) {
          db.createObjectStore('media', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('targets')) {
          db.createObjectStore('targets', { keyPath: 'id' });
        }
      };

      request.onsuccess = (event) => {
        this.db = event.target.result;
        resolve(this.db);
      };

      request.onerror = (event) => {
        console.error('IndexedDB error:', event.target.error);
        reject(event.target.error);
      };
    });
  }

  async saveTarget(target) {
    await this.initDB();
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['targets'], 'readwrite');
      tx.objectStore('targets').put(target);
      tx.oncomplete = () => resolve(target.id);
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  async getAllTargets() {
    await this.initDB();
    return new Promise((resolve) => {
      const tx = this.db.transaction(['targets'], 'readonly');
      const req = tx.objectStore('targets').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  }

  async deleteTarget(targetId) {
    await this.initDB();
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['targets'], 'readwrite');
      tx.objectStore('targets').delete(targetId);
      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  async saveMedia(mediaItem) {
    if (!mediaItem || !mediaItem.id) return null;
    await this.initDB();
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['media'], 'readwrite');
      tx.objectStore('media').put(mediaItem);
      tx.oncomplete = () => resolve(mediaItem.id);
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  async getMedia(mediaId) {
    if (!mediaId) return null;
    await this.initDB();
    return new Promise((resolve) => {
      const tx = this.db.transaction(['media'], 'readonly');
      const req = tx.objectStore('media').get(mediaId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  async getAllMedia() {
    await this.initDB();
    return new Promise((resolve) => {
      const tx = this.db.transaction(['media'], 'readonly');
      const req = tx.objectStore('media').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  }

  async deleteMedia(mediaId) {
    if (!mediaId) return;
    await this.initDB();
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['media'], 'readwrite');
      tx.objectStore('media').delete(mediaId);
      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  async clearAllMediaAndTargets() {
    await this.initDB();
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['media', 'targets'], 'readwrite');
      tx.objectStore('media').clear();
      tx.objectStore('targets').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  async getMediaStorageStats() {
    const items = await this.getAllMedia();
    let totalBytes = 0;
    items.forEach((m) => {
      if (m.size) {
        totalBytes += Number(m.size) || 0;
      } else if (m.dataUrl) {
        totalBytes += Math.round(m.dataUrl.length * 0.75);
      }
    });
    return {
      count: items.length,
      totalBytes
    };
  }

  latLngToTile(lat, lng, zoom) {
    const latRad = (lat * Math.PI) / 180;
    const n = Math.pow(2, zoom);
    const x = Math.floor(((lng + 180) / 360) * n);
    const y = Math.floor(((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n);
    return { x, y, z: zoom };
  }

  getTilesForBounds(bounds, minZoom, maxZoom) {
    const tiles = [];
    const north = Math.min(85.0511, bounds.getNorth ? bounds.getNorth() : (bounds.maxLat || bounds.north));
    const south = Math.max(-85.0511, bounds.getSouth ? bounds.getSouth() : (bounds.minLat || bounds.south));
    const west = bounds.getWest ? bounds.getWest() : (bounds.minLng || bounds.west);
    const east = bounds.getEast ? bounds.getEast() : (bounds.maxLng || bounds.east);

    for (let z = minZoom; z <= maxZoom; z++) {
      const p1 = this.latLngToTile(north, west, z);
      const p2 = this.latLngToTile(south, east, z);

      const minX = Math.min(p1.x, p2.x);
      const maxX = Math.max(p1.x, p2.x);
      const minY = Math.min(p1.y, p2.y);
      const maxY = Math.max(p1.y, p2.y);

      for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
          tiles.push({ x, y, z });
        }
      }
    }
    return tiles;
  }

  estimatePack(bounds, minZoom, maxZoom) {
    const tiles = this.getTilesForBounds(bounds, minZoom, maxZoom);
    const avgTileSizeBytes = 18 * 1024;
    const totalBytes = tiles.length * avgTileSizeBytes;
    return {
      tileCount: tiles.length,
      estimatedSizeBytes: totalBytes,
      estimatedSizeMB: (totalBytes / (1024 * 1024)).toFixed(1)
    };
  }

  async downloadZone(options) {
    const { name, bounds, minZoom, maxZoom, onProgress, layerKey = 'osm', urlTemplate = null } = options;
    const tiles = this.getTilesForBounds(bounds, minZoom, maxZoom);
    const total = tiles.length;
    const template = urlTemplate || this.tileUrlTemplate;

    await this.initDB();
    this.isDownloading = true;
    this.abortController = new AbortController();

    let downloaded = 0;
    let failed = 0;
    const concurrency = 6;

    const pack = {
      id: `pack_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      name: name || 'Zona Personalizada',
      layerKey,
      bounds: {
        minLat: bounds.getSouth ? bounds.getSouth() : (bounds.minLat || bounds.south),
        maxLat: bounds.getNorth ? bounds.getNorth() : (bounds.maxLat || bounds.north),
        minLng: bounds.getWest ? bounds.getWest() : (bounds.minLng || bounds.west),
        maxLng: bounds.getEast ? bounds.getEast() : (bounds.maxLng || bounds.east)
      },
      minZoom,
      maxZoom,
      tileCount: total,
      createdAt: new Date().toISOString()
    };

    const downloadTile = async (t) => {
      if (!this.isDownloading) return;
      const sub = this.subdomains[(t.x + t.y) % this.subdomains.length];
      const url = template
        .replace('{s}', sub)
        .replace('{z}', t.z)
        .replace('{x}', t.x)
        .replace('{y}', t.y)
        .replace('{r}', '');

      const key = `${layerKey}/${t.z}/${t.x}/${t.y}`;

      try {
        const existing = await this.getTile(key);
        if (!existing) {
          const res = await fetch(url, { signal: this.abortController.signal });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const blob = await res.blob();
          await this.storeTile(key, blob);
        }
        downloaded++;
      } catch (err) {
        if (err.name === 'AbortError') throw err;
        failed++;
      }

      if (onProgress) {
        onProgress({
          downloaded,
          failed,
          total,
          percent: total > 0 ? Math.round(((downloaded + failed) / total) * 100) : 100
        });
      }
    };

    try {
      for (let i = 0; i < tiles.length; i += concurrency) {
        if (!this.isDownloading) break;
        const chunk = tiles.slice(i, i + concurrency);
        await Promise.all(chunk.map((t) => downloadTile(t)));
      }

      if (this.isDownloading) {
        await this.savePack(pack);
      }
      return pack;
    } finally {
      this.isDownloading = false;
      this.abortController = null;
    }
  }

  cancelDownload() {
    this.isDownloading = false;
    if (this.abortController) {
      this.abortController.abort();
    }
  }

  async storeTile(key, blob) {
    await this.initDB();
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['tiles'], 'readwrite');
      tx.objectStore('tiles').put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  async getTile(key) {
    await this.initDB();
    return new Promise((resolve) => {
      const tx = this.db.transaction(['tiles'], 'readonly');
      const req = tx.objectStore('tiles').get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  async savePack(pack) {
    await this.initDB();
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['packs'], 'readwrite');
      tx.objectStore('packs').put(pack);
      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  async getStoredPacks() {
    await this.initDB();
    return new Promise((resolve) => {
      const tx = this.db.transaction(['packs'], 'readonly');
      const req = tx.objectStore('packs').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  }

  async deletePack(packId) {
    await this.initDB();
    const allPacks = await this.getStoredPacks();
    const targetPack = allPacks.find((p) => p.id === packId);
    const remainingPacks = allPacks.filter((p) => p.id !== packId);

    // Delete pack record
    await new Promise((resolve, reject) => {
      const tx = this.db.transaction(['packs'], 'readwrite');
      tx.objectStore('packs').delete(packId);
      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e.target.error);
    });

    if (!targetPack || !targetPack.bounds) return;

    // Build set of keys protected by remaining packs
    const protectedKeys = new Set();
    remainingPacks.forEach((p) => {
      if (!p.bounds) return;
      const layer = p.layerKey || 'osm';
      const pTiles = this.getTilesForBounds(p.bounds, p.minZoom, p.maxZoom);
      pTiles.forEach((t) => protectedKeys.add(`${layer}/${t.z}/${t.x}/${t.y}`));
    });

    const targetLayer = targetPack.layerKey || 'osm';
    const targetTiles = this.getTilesForBounds(targetPack.bounds, targetPack.minZoom, targetPack.maxZoom);
    const keysToDelete = targetTiles
      .map((t) => `${targetLayer}/${t.z}/${t.x}/${t.y}`)
      .filter((k) => !protectedKeys.has(k));

    if (keysToDelete.length > 0) {
      await new Promise((resolve) => {
        const tx = this.db.transaction(['tiles'], 'readwrite');
        const store = tx.objectStore('tiles');
        keysToDelete.forEach((k) => store.delete(k));
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
  }

  async clearAllTiles() {
    await this.initDB();
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(['tiles', 'packs'], 'readwrite');
      tx.objectStore('tiles').clear();
      tx.objectStore('packs').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  async getCachedTileCount() {
    await this.initDB();
    return new Promise((resolve) => {
      const tx = this.db.transaction(['tiles'], 'readonly');
      const req = tx.objectStore('tiles').count();
      req.onsuccess = () => resolve(req.result || 0);
      req.onerror = () => resolve(0);
    });
  }

  /**
   * Leaflet Offline TileLayer implementation
   * Single-fetch caching (no double network request) + ObjectURL revocation to prevent memory leaks.
   */
  createOfflineTileLayer(layerKey = 'osm', urlTemplate = null, layerOptions = {}) {
    const manager = this;
    const template = urlTemplate || manager.tileUrlTemplate;

    const OfflineTileLayer = L.TileLayer.extend({
      createTile(coords, done) {
        const tile = document.createElement('img');
        let activeObjectUrl = null;

        const revokeActiveUrl = () => {
          if (activeObjectUrl) {
            URL.revokeObjectURL(activeObjectUrl);
            activeObjectUrl = null;
          }
        };

        L.DomEvent.on(tile, 'load', (ev) => {
          revokeActiveUrl();
          this._tileOnLoad(done, tile, ev);
        });
        L.DomEvent.on(tile, 'error', (ev) => {
          revokeActiveUrl();
          this._tileOnError(done, tile, ev);
        });

        if (this.options.crossOrigin || this.options.crossOrigin === '') {
          tile.crossOrigin = this.options.crossOrigin === true ? '' : this.options.crossOrigin;
        }

        tile.alt = '';
        tile.setAttribute('role', 'presentation');

        const key = `${layerKey}/${coords.z}/${coords.x}/${coords.y}`;
        const sub = manager.subdomains[(Math.abs(coords.x) + Math.abs(coords.y)) % manager.subdomains.length];
        const onlineUrl = template
          .replace('{s}', sub)
          .replace('{z}', coords.z)
          .replace('{x}', coords.x)
          .replace('{y}', coords.y)
          .replace('{r}', '');

        // 1. Try IndexedDB cache first
        manager.getTile(key).then((cachedBlob) => {
          if (cachedBlob) {
            activeObjectUrl = URL.createObjectURL(cachedBlob);
            tile.src = activeObjectUrl;
            return;
          }

          if (!manager.isOnline) {
            done(new Error('Offline and tile not cached'), tile);
            return;
          }

          // 2. Single fetch -> cache -> render via ObjectURL (avoids duplicate HTTP requests)
          fetch(onlineUrl, { mode: 'cors' })
            .then((res) => {
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              return res.blob();
            })
            .then((blob) => {
              manager.storeTile(key, blob).catch(() => {});
              activeObjectUrl = URL.createObjectURL(blob);
              tile.src = activeObjectUrl;
            })
            .catch(() => {
              // Direct img src fallback (e.g. if CORS blocks fetch but allows <img>)
              tile.src = onlineUrl;
            });
        }).catch(() => {
          tile.src = onlineUrl;
        });

        return tile;
      }
    });

    return new OfflineTileLayer(template, {
      maxZoom: layerOptions.maxZoom || 19,
      maxNativeZoom: layerOptions.maxNativeZoom || layerOptions.maxZoom || 19,
      attribution: layerOptions.attribution || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    });
  }
}

if (typeof window !== 'undefined') {
  window.OfflineMapManager = OfflineMapManager;
}
