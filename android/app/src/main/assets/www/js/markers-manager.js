/**
 * VeeMaps - Markers, Data & Backup Management
 * Handles origin points, solved target database, comparison engine,
 * GeoJSON/KML/GPX/JSON export, smart merge import, and backup metadata tracking.
 */

class MarkersManager {
  constructor() {
    this.STORAGE_KEY_ORIGINS = 'geotrilat_origins_v1';
    this.STORAGE_KEY_TARGETS = 'geotrilat_targets_v1';
    this.STORAGE_KEY_SETTINGS = 'geotrilat_settings_v1';
    this.STORAGE_KEY_PRESET_ORIGINS = 'geotrilat_preset_origins_v1';
    this.STORAGE_KEY_BACKUP_META = 'veemaps_backup_meta_v1';

    this.origins = [];
    this.savedTargets = [];
    this.presetOrigins = [];
    this.activeColorFilter = null;
    this.selectedForComparison = [];

    this.settings = {
      earthModel: 'wgs84',
      solverTolerance: 0.05,
      showIntersections: true,
      showCircleFill: true,
      showResiduals: true,
      showCircles: true,
      showOrigins: true,
      showSavedTargets: true,
      showUserLocation: true,
      baseLayer: 'osm',
      theme: 'dark'
    };

    this.backupMeta = {
      lastBackupAt: null,
      unsavedChanges: 0,
      history: []
    };

    this.presetColors = [
      { hex: '#0284c7', name: 'Azul Océano', category: 'blue' },
      { hex: '#38bdf8', name: 'Azul Cyan Neón', category: 'blue' },
      { hex: '#ec4899', name: 'Rosa Fucsia', category: 'pink' },
      { hex: '#f43f5e', name: 'Rosa Frambuesa', category: 'pink' },
      { hex: '#eab308', name: 'Amarillo Sol', category: 'yellow' },
      { hex: '#64748b', name: 'Gris Pizarra', category: 'grey' }
    ];

    this.colorPalette = this.presetColors.map((c) => c.hex);

    this.loadFromStorage();
  }

  convertToMeters(value, unit) {
    const val = parseFloat(value);
    if (isNaN(val)) return 0;
    switch (unit) {
      case 'km': return val * 1000;
      case 'mi': return val * 1609.344;
      case 'ft': return val * 0.3048;
      case 'm':
      default:
        return val;
    }
  }

  formatDistance(meters, unit = 'm') {
    if (meters === undefined || meters === null || isNaN(meters)) return '--';
    if (unit === 'km' || (meters >= 1000 && unit !== 'm' && unit !== 'ft')) {
      return `${(meters / 1000).toFixed(2)} km`;
    }
    if (unit === 'mi') {
      return `${(meters / 1609.344).toFixed(2)} mi`;
    }
    if (unit === 'ft') {
      return `${(meters / 0.3048).toFixed(1)} ft`;
    }
    return `${meters.toFixed(1)} m`;
  }

  getNextColor() {
    const index = this.origins.length % this.colorPalette.length;
    return this.colorPalette[index];
  }

  _getStorage() {
    if (typeof localStorage !== 'undefined') return localStorage;
    return null;
  }

  loadFromStorage() {
    const storage = this._getStorage();
    if (!storage) return;

    try {
      const savedOrigins = storage.getItem(this.STORAGE_KEY_ORIGINS);
      if (savedOrigins) this.origins = JSON.parse(savedOrigins);

      const savedTargets = storage.getItem(this.STORAGE_KEY_TARGETS);
      if (savedTargets) this.savedTargets = JSON.parse(savedTargets);

      const savedSettings = storage.getItem(this.STORAGE_KEY_SETTINGS);
      if (savedSettings) this.settings = { ...this.settings, ...JSON.parse(savedSettings) };

      const savedPresets = storage.getItem(this.STORAGE_KEY_PRESET_ORIGINS);
      if (savedPresets) {
        this.presetOrigins = JSON.parse(savedPresets);
      } else {
        this.presetOrigins = [
          { id: 'preset_mga_centro', name: '🇳🇮 Managua Centro', lat: 12.1364, lng: -86.2514, defaultDistance: 2, defaultUnit: 'km' },
          { id: 'preset_mga_metrocentro', name: '🏢 Metrocentro / Galerías', lat: 12.1150, lng: -86.2360, defaultDistance: 1.5, defaultUnit: 'km' },
          { id: 'preset_granada', name: '🏛️ Granada Centro', lat: 11.9344, lng: -85.9560, defaultDistance: 2.5, defaultUnit: 'km' }
        ];
      }

      const savedMeta = storage.getItem(this.STORAGE_KEY_BACKUP_META);
      if (savedMeta) {
        this.backupMeta = { ...this.backupMeta, ...JSON.parse(savedMeta) };
      }
    } catch (e) {
      console.warn('Error reading from localStorage:', e);
    }
  }

  /**
   * Compact media items before storing in localStorage so base64 payloads never exceed quota.
   */
  _compactMediaRef(m) {
    if (!m) return null;
    const isTinyThumb = m.thumbUrl && m.thumbUrl.length <= 28000;
    const isTinyDataUrl = !m.thumbUrl && m.dataUrl && m.dataUrl.length <= 24000;
    return {
      id: m.id,
      name: m.name || 'archivo',
      type: m.type || 'image/jpeg',
      size: m.size || 0,
      thumbUrl: isTinyThumb ? m.thumbUrl : (isTinyDataUrl ? m.dataUrl : undefined)
    };
  }

  saveToStorage() {
    const storage = this._getStorage();
    if (!storage) return true;

    try {
      const compactTargets = this.savedTargets.map((t) => ({
        ...t,
        mediaList: Array.isArray(t.mediaList)
          ? t.mediaList.map((m) => this._compactMediaRef(m)).filter(Boolean)
          : []
      }));

      storage.setItem(this.STORAGE_KEY_ORIGINS, JSON.stringify(this.origins));
      storage.setItem(this.STORAGE_KEY_TARGETS, JSON.stringify(compactTargets));
      storage.setItem(this.STORAGE_KEY_SETTINGS, JSON.stringify(this.settings));
      storage.setItem(this.STORAGE_KEY_PRESET_ORIGINS, JSON.stringify(this.presetOrigins));
      storage.setItem(this.STORAGE_KEY_BACKUP_META, JSON.stringify(this.backupMeta));
      return true;
    } catch (e) {
      console.error('Error saving to localStorage:', e);
      return false;
    }
  }

  markUnsavedChange(count = 1) {
    this.backupMeta.unsavedChanges = (this.backupMeta.unsavedChanges || 0) + count;
  }

  recordBackupAction(action, format, summary) {
    const entry = {
      id: `bkp_${Date.now()}`,
      action, // 'export' | 'import'
      format,
      summary,
      timestamp: new Date().toISOString()
    };
    this.backupMeta.history = [entry, ...(this.backupMeta.history || [])].slice(0, 6);
    if (action === 'export') {
      this.backupMeta.lastBackupAt = entry.timestamp;
      this.backupMeta.unsavedChanges = 0;
    }
    this.saveToStorage();
  }

  getBackupStatus() {
    const totalPoints = this.savedTargets.length + this.origins.length;
    const unsaved = this.backupMeta.unsavedChanges || 0;
    const lastBackupAt = this.backupMeta.lastBackupAt;

    let level = 'ok'; // 'ok' | 'warn' | 'alert'
    let label = 'Respaldo al día';

    if (totalPoints === 0 && !lastBackupAt) {
      level = 'ok';
      label = 'Sin puntos aún';
    } else if (!lastBackupAt && totalPoints > 0) {
      level = 'alert';
      label = 'Sin respaldo';
    } else if (unsaved > 0) {
      level = 'warn';
      label = `${unsaved} cambio${unsaved === 1 ? '' : 's'} sin respaldar`;
    }

    return {
      level,
      label,
      lastBackupAt,
      unsavedChanges: unsaved,
      history: this.backupMeta.history || []
    };
  }

  /* --------------------------------------------------------------------------
     Preset Origins (Orígenes Predeterminados / Favoritos)
     -------------------------------------------------------------------------- */
  getPresetOrigins() {
    return this.presetOrigins;
  }

  addPresetOrigin(data) {
    const preset = {
      id: data.id || `preset_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      name: data.name || `Punto Frecuente ${this.presetOrigins.length + 1}`,
      lat: parseFloat(data.lat),
      lng: parseFloat(data.lng),
      defaultDistance: data.defaultDistance ? parseFloat(data.defaultDistance) : 1.5,
      defaultUnit: data.defaultUnit || 'km',
      createdAt: data.createdAt || new Date().toISOString()
    };
    this.presetOrigins.push(preset);
    this.markUnsavedChange();
    this.saveToStorage();
    return preset;
  }

  removePresetOrigin(id) {
    this.presetOrigins = this.presetOrigins.filter((p) => p.id !== id);
    this.markUnsavedChange();
    this.saveToStorage();
  }

  /* --------------------------------------------------------------------------
     Origin Points CRUD
     -------------------------------------------------------------------------- */
  addOrigin(data) {
    const rawDist = data.distance !== undefined ? parseFloat(data.distance) : parseFloat(data.radius);
    const unit = data.unit || 'm';
    const distanceMeters = this.convertToMeters(rawDist, unit);
    const origin = {
      id: data.id || `origin_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      label: data.label || `Origen ${this.origins.length + 1}`,
      lat: parseFloat(data.lat),
      lng: parseFloat(data.lng),
      distance: distanceMeters,
      rawDistance: rawDist,
      unit,
      color: data.color || this.getNextColor(),
      enabled: data.enabled !== undefined ? data.enabled : true,
      notes: data.notes || '',
      createdAt: data.createdAt || new Date().toISOString()
    };

    this.origins.push(origin);
    this.markUnsavedChange();
    this.saveToStorage();
    return origin;
  }

  updateOrigin(id, updates) {
    const idx = this.origins.findIndex((o) => o.id === id);
    if (idx === -1) return null;

    const currentOrigin = this.origins[idx];
    const unit = updates.unit !== undefined ? updates.unit : (currentOrigin.unit || 'km');
    const cleanUpdates = { ...updates };

    if (cleanUpdates.distance !== undefined) {
      const rawVal = parseFloat(cleanUpdates.distance);
      cleanUpdates.rawDistance = rawVal;
      cleanUpdates.distance = this.convertToMeters(rawVal, unit);
      cleanUpdates.unit = unit;
    } else if (cleanUpdates.unit !== undefined && cleanUpdates.unit !== currentOrigin.unit) {
      const rawVal = currentOrigin.rawDistance !== undefined ? currentOrigin.rawDistance : currentOrigin.distance;
      cleanUpdates.rawDistance = rawVal;
      cleanUpdates.distance = this.convertToMeters(rawVal, unit);
      cleanUpdates.unit = unit;
    }

    this.origins[idx] = { ...this.origins[idx], ...cleanUpdates };
    this.markUnsavedChange();
    this.saveToStorage();
    return this.origins[idx];
  }

  removeOrigin(id) {
    this.origins = this.origins.filter((o) => o.id !== id);
    this.markUnsavedChange();
    this.saveToStorage();
  }

  clearOrigins() {
    this.origins = [];
    this.saveToStorage();
  }

  toggleOrigin(id) {
    const origin = this.origins.find((o) => o.id === id);
    if (origin) {
      origin.enabled = !origin.enabled;
      this.saveToStorage();
      return origin.enabled;
    }
    return false;
  }

  moveOrigin(id, direction) {
    const index = this.origins.findIndex((o) => String(o.id) === String(id));
    if (index === -1) return false;

    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= this.origins.length) return false;

    const item = this.origins.splice(index, 1)[0];
    this.origins.splice(newIndex, 0, item);

    this.origins.forEach((o, idx) => {
      o.color = this.colorPalette[idx % this.colorPalette.length];
      if (/^Origen\s*\d+$/i.test(o.label) || /^Punto\s*\d+$/i.test(o.label)) {
        o.label = `Origen ${idx + 1}`;
      }
    });

    this.saveToStorage();
    return true;
  }

  /* --------------------------------------------------------------------------
     Database of Solved Final Targets (Puntos Guardados)
     -------------------------------------------------------------------------- */
  addTarget(data) {
    const mediaRefs = Array.isArray(data.mediaList)
      ? data.mediaList.map((m) => this._compactMediaRef(m)).filter(Boolean)
      : [];

    const target = {
      id: data.id || `target_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      name: data.name || `Punto Final ${this.savedTargets.length + 1}`,
      description: data.description || '',
      category: data.category || 'target',
      color: data.color || this.presetColors[0].hex,
      lat: parseFloat(data.lat),
      lng: parseFloat(data.lng),
      accuracy: data.accuracy || 0,
      originsCount: data.originsCount || (this.origins ? this.origins.length : 0),
      mediaList: mediaRefs,
      originsSnapshot: data.originsSnapshot || JSON.parse(JSON.stringify(this.origins)),
      visible: data.visible !== undefined ? data.visible : true,
      createdAt: data.createdAt || new Date().toISOString()
    };

    this.savedTargets.unshift(target);
    this.markUnsavedChange();
    this.saveToStorage();
    return target;
  }

  updateTarget(id, updates) {
    const idx = this.savedTargets.findIndex((t) => String(t.id) === String(id));
    if (idx === -1) return null;

    const cleanUpdates = { ...updates };
    if (Array.isArray(cleanUpdates.mediaList)) {
      cleanUpdates.mediaList = cleanUpdates.mediaList.map((m) => this._compactMediaRef(m)).filter(Boolean);
    }

    this.savedTargets[idx] = {
      ...this.savedTargets[idx],
      ...cleanUpdates,
      updatedAt: new Date().toISOString()
    };

    this.markUnsavedChange();
    this.saveToStorage();
    return this.savedTargets[idx];
  }

  toggleTargetVisibility(id) {
    const target = this.getTargetById(id);
    if (!target) return false;
    target.visible = target.visible === false;
    this.saveToStorage();
    return target.visible;
  }

  setAllTargetsVisibility(visible) {
    this.savedTargets.forEach((t) => {
      t.visible = !!visible;
    });
    this.saveToStorage();
  }

  removeTarget(id) {
    this.savedTargets = this.savedTargets.filter((t) => String(t.id) !== String(id));
    this.selectedForComparison = this.selectedForComparison.filter((tid) => tid !== id);
    this.markUnsavedChange();
    this.saveToStorage();
  }

  getTargetById(id) {
    return this.savedTargets.find((t) => String(t.id) === String(id)) || null;
  }

  getFilteredTargets(searchQuery = '') {
    const query = (searchQuery || '').toLowerCase().trim();
    return this.savedTargets.filter((t) => {
      const matchColor =
        !this.activeColorFilter ||
        this.activeColorFilter === 'all' ||
        (t.color || '').toLowerCase() === this.activeColorFilter.toLowerCase();
      const matchQuery =
        !query ||
        (t.name && t.name.toLowerCase().includes(query)) ||
        (t.description && t.description.toLowerCase().includes(query)) ||
        (t.category && t.category.toLowerCase().includes(query));
      return matchColor && matchQuery;
    });
  }

  loadOriginsFromTarget(targetId) {
    const target = this.getTargetById(targetId);
    if (!target || !target.originsSnapshot || target.originsSnapshot.length === 0) {
      return false;
    }

    this.origins = JSON.parse(JSON.stringify(target.originsSnapshot));
    this.saveToStorage();
    return true;
  }

  /* --------------------------------------------------------------------------
     Comparison Engine
     -------------------------------------------------------------------------- */
  toggleTargetComparisonSelection(targetId) {
    const idx = this.selectedForComparison.indexOf(targetId);
    if (idx >= 0) {
      this.selectedForComparison.splice(idx, 1);
    } else {
      if (this.selectedForComparison.length >= 2) {
        this.selectedForComparison.shift();
      }
      this.selectedForComparison.push(targetId);
    }
    return this.selectedForComparison;
  }

  clearComparisonSelection() {
    this.selectedForComparison = [];
  }

  compareTargets(idA, idB) {
    const tA = this.getTargetById(idA);
    const tB = this.getTargetById(idB);
    if (!tA || !tB) return null;

    const toRad = (d) => (d * Math.PI) / 180;
    const toDeg = (r) => (r * 180) / Math.PI;
    const R = 6371000;

    const lat1 = toRad(tA.lat);
    const lat2 = toRad(tB.lat);
    const dLat = toRad(tB.lat - tA.lat);
    const dLng = toRad(tB.lng - tA.lng);

    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distanceMeters = R * c;

    const y = Math.sin(dLng) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    const bearingDeg = (toDeg(Math.atan2(y, x)) + 360) % 360;

    return {
      targetA: tA,
      targetB: tB,
      distanceMeters,
      distanceKm: distanceMeters / 1000,
      bearingDeg,
      bearingText: this.bearingToCompass(bearingDeg),
      accuracyDelta: Math.abs((tA.accuracy || 0) - (tB.accuracy || 0)),
      timeDeltaDays: Math.abs(new Date(tB.createdAt || 0) - new Date(tA.createdAt || 0)) / (1000 * 60 * 60 * 24)
    };
  }

  bearingToCompass(bearing) {
    const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const index = Math.round(bearing / 22.5) % 16;
    return directions[index];
  }

  /* --------------------------------------------------------------------------
     Export / Import / Backup (JSON, GeoJSON, KML, GPX)
     -------------------------------------------------------------------------- */
  _escapeXml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  _hexToKmlColor(hex, alphaHex = 'ff') {
    const clean = (hex || '#0284c7').replace('#', '');
    if (clean.length !== 6) return `${alphaHex}c78402`;
    const r = clean.slice(0, 2);
    const g = clean.slice(2, 4);
    const b = clean.slice(4, 6);
    return `${alphaHex}${b}${g}${r}`.toLowerCase();
  }

  exportToGeoJSON() {
    const features = [];

    this.origins.forEach((o, i) => {
      features.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [o.lng, o.lat]
        },
        properties: {
          featureType: 'origin',
          id: o.id,
          order: i + 1,
          label: o.label,
          distanceMeters: o.distance,
          rawDistance: o.rawDistance,
          unit: o.unit,
          color: o.color,
          enabled: o.enabled !== false,
          notes: o.notes || ''
        }
      });
    });

    this.savedTargets.forEach((t) => {
      features.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [t.lng, t.lat]
        },
        properties: {
          featureType: 'saved_target',
          id: t.id,
          name: t.name,
          description: t.description || '',
          category: t.category || 'target',
          color: t.color || '#0284c7',
          accuracy: t.accuracy || 0,
          mediaCount: t.mediaList ? t.mediaList.length : 0,
          createdAt: t.createdAt
        }
      });
    });

    return {
      type: 'FeatureCollection',
      features
    };
  }

  exportToKML() {
    const usedColors = new Set();
    this.savedTargets.forEach((t) => usedColors.add((t.color || '#0284c7').toLowerCase()));
    this.origins.forEach((o) => usedColors.add((o.color || '#38bdf8').toLowerCase()));

    const stylesXml = Array.from(usedColors).map((hex) => {
      const styleId = `style_${hex.replace('#', '')}`;
      const kmlColor = this._hexToKmlColor(hex, 'ff');
      return `
    <Style id="${styleId}">
      <IconStyle>
        <color>${kmlColor}</color>
        <scale>1.1</scale>
        <Icon><href>http://maps.google.com/mapfiles/kml/paddle/wht-blank.png</href></Icon>
      </IconStyle>
    </Style>`;
    }).join('');

    const targetsXml = this.savedTargets.map((t) => {
      const styleId = `style_${(t.color || '#0284c7').replace('#', '').toLowerCase()}`;
      const desc = `${t.description || ''}\nCategoría: ${t.category || 'target'}\nPrecisión: ±${(t.accuracy || 0).toFixed(1)} m\nFecha: ${t.createdAt || ''}`.trim();
      return `
      <Placemark>
        <name>${this._escapeXml(t.name)}</name>
        <description>${this._escapeXml(desc)}</description>
        <styleUrl>#${styleId}</styleUrl>
        <ExtendedData>
          <Data name="featureType"><value>saved_target</value></Data>
          <Data name="category"><value>${this._escapeXml(t.category || 'target')}</value></Data>
          <Data name="color"><value>${this._escapeXml(t.color || '#0284c7')}</value></Data>
          <Data name="accuracy"><value>${t.accuracy || 0}</value></Data>
        </ExtendedData>
        <Point><coordinates>${t.lng},${t.lat},0</coordinates></Point>
      </Placemark>`;
    }).join('');

    const originsXml = this.origins.map((o) => {
      const styleId = `style_${(o.color || '#38bdf8').replace('#', '').toLowerCase()}`;
      const distText = this.formatDistance(o.distance, o.unit || 'km');
      return `
      <Placemark>
        <name>${this._escapeXml(o.label)}</name>
        <description>${this._escapeXml(`Origen de trilateración • Radio: ${distText}`)}</description>
        <styleUrl>#${styleId}</styleUrl>
        <ExtendedData>
          <Data name="featureType"><value>origin</value></Data>
          <Data name="distanceMeters"><value>${o.distance || 0}</value></Data>
          <Data name="unit"><value>${this._escapeXml(o.unit || 'km')}</value></Data>
          <Data name="color"><value>${this._escapeXml(o.color || '#38bdf8')}</value></Data>
        </ExtendedData>
        <Point><coordinates>${o.lng},${o.lat},0</coordinates></Point>
      </Placemark>`;
    }).join('');

    return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>VeeMaps Exportación Geodésica</name>
    <description>Exportado desde VeeMaps el ${new Date().toISOString()}</description>${stylesXml}
    <Folder>
      <name>Puntos Guardados (${this.savedTargets.length})</name>${targetsXml}
    </Folder>
    <Folder>
      <name>Orígenes Activos (${this.origins.length})</name>${originsXml}
    </Folder>
  </Document>
</kml>`;
  }

  exportToGPX() {
    const targetWpts = this.savedTargets.map((t) => `
  <wpt lat="${t.lat}" lon="${t.lng}">
    <time>${this._escapeXml(t.createdAt || new Date().toISOString())}</time>
    <name>${this._escapeXml(t.name)}</name>
    <desc>${this._escapeXml(`${t.description || ''} [Precisión: ±${(t.accuracy || 0).toFixed(1)}m]`.trim())}</desc>
    <type>${this._escapeXml(t.category || 'target')}</type>
  </wpt>`).join('');

    const originWpts = this.origins.map((o) => `
  <wpt lat="${o.lat}" lon="${o.lng}">
    <time>${this._escapeXml(o.createdAt || new Date().toISOString())}</time>
    <name>${this._escapeXml(o.label)}</name>
    <desc>${this._escapeXml(`Origen • Radio: ${this.formatDistance(o.distance, o.unit || 'km')}`)}</desc>
    <type>origin</type>
  </wpt>`).join('');

    return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="VeeMaps v2.1" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>VeeMaps Puntos Geodésicos</name>
    <time>${new Date().toISOString()}</time>
  </metadata>${targetWpts}${originWpts}
</gpx>`;
  }

  exportAllData(options = {}) {
    const { includeMedia = true, resolvedMediaMap = null } = options;

    const exportedTargets = this.savedTargets.map((t) => {
      const cloned = { ...t };
      if (!includeMedia) {
        cloned.mediaList = [];
      } else if (Array.isArray(t.mediaList) && resolvedMediaMap) {
        cloned.mediaList = t.mediaList.map((m) => {
          const full = resolvedMediaMap.get(m.id);
          return full ? { ...m, dataUrl: full.dataUrl || m.dataUrl || m.thumbUrl, thumbUrl: full.thumbUrl || m.thumbUrl } : m;
        });
      }
      return cloned;
    });

    return {
      app: 'VeeMaps',
      version: '2.1.0',
      exportedAt: new Date().toISOString(),
      origins: this.origins,
      savedTargets: exportedTargets,
      presetOrigins: this.presetOrigins,
      settings: this.settings
    };
  }

  /**
   * Parse raw text from JSON, GeoJSON, KML, or GPX into a standard import payload
   */
  parseImportFile(text, filename = '') {
    const trimmed = (text || '').trim();
    const lowerName = (filename || '').toLowerCase();

    if (!trimmed) throw new Error('Archivo vacío');

    // JSON / GeoJSON
    if (trimmed.startsWith('{') || trimmed.startsWith('[') || lowerName.endsWith('.json') || lowerName.endsWith('.geojson')) {
      const parsed = JSON.parse(trimmed);
      const format = parsed && parsed.type === 'FeatureCollection' ? 'GeoJSON' : 'VeeMaps JSON';
      return { format, data: parsed };
    }

    // XML (KML or GPX)
    if (typeof DOMParser === 'undefined') {
      throw new Error('DOMParser no disponible para XML');
    }
    const parser = new DOMParser();
    const xml = parser.parseFromString(trimmed, 'application/xml');
    const parseErr = xml.querySelector('parsererror');
    if (parseErr) throw new Error('XML inválido');

    const rootTag = (xml.documentElement && xml.documentElement.tagName || '').toLowerCase();

    if (rootTag.includes('kml') || lowerName.endsWith('.kml')) {
      const placemarks = Array.from(xml.getElementsByTagName('Placemark'));
      const features = [];
      placemarks.forEach((pm) => {
        const name = (pm.getElementsByTagName('name')[0]?.textContent || 'Punto KML').trim();
        const desc = (pm.getElementsByTagName('description')[0]?.textContent || '').trim();
        const coordsText = pm.getElementsByTagName('coordinates')[0]?.textContent?.trim();
        if (!coordsText) return;
        const parts = coordsText.split(/[\s,]+/).filter(Boolean);
        const lng = parseFloat(parts[0]);
        const lat = parseFloat(parts[1]);
        if (isNaN(lat) || isNaN(lng)) return;

        const extData = {};
        Array.from(pm.getElementsByTagName('Data')).forEach((d) => {
          const k = d.getAttribute('name');
          const v = d.getElementsByTagName('value')[0]?.textContent;
          if (k) extData[k] = v;
        });

        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [lng, lat] },
          properties: {
            featureType: extData.featureType || 'saved_target',
            name,
            label: name,
            description: desc,
            category: extData.category || 'target',
            color: extData.color || '#0284c7',
            accuracy: parseFloat(extData.accuracy || 0) || 0,
            distanceMeters: extData.distanceMeters ? parseFloat(extData.distanceMeters) : undefined,
            unit: extData.unit || 'km'
          }
        });
      });
      return { format: 'KML', data: { type: 'FeatureCollection', features } };
    }

    if (rootTag.includes('gpx') || lowerName.endsWith('.gpx')) {
      const wpts = Array.from(xml.getElementsByTagName('wpt'));
      const features = [];
      wpts.forEach((w) => {
        const lat = parseFloat(w.getAttribute('lat'));
        const lng = parseFloat(w.getAttribute('lon'));
        if (isNaN(lat) || isNaN(lng)) return;
        const name = (w.getElementsByTagName('name')[0]?.textContent || 'Waypoint GPX').trim();
        const desc = (w.getElementsByTagName('desc')[0]?.textContent || '').trim();
        const type = (w.getElementsByTagName('type')[0]?.textContent || 'target').trim();
        const time = (w.getElementsByTagName('time')[0]?.textContent || '').trim();

        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [lng, lat] },
          properties: {
            featureType: type === 'origin' ? 'origin' : 'saved_target',
            name,
            label: name,
            description: desc,
            category: type === 'origin' ? 'target' : type,
            createdAt: time || new Date().toISOString()
          }
        });
      });
      return { format: 'GPX', data: { type: 'FeatureCollection', features } };
    }

    throw new Error('Formato de archivo no reconocido (usa JSON, GeoJSON, KML o GPX).');
  }

  /**
   * Normalize incoming JSON / GeoJSON / Array payload without mutating current state
   */
  _normalizeImportPayload(data) {
    if (!data || typeof data !== 'object') return null;

    let incomingOrigins = [];
    let incomingTargets = [];
    let incomingPresets = [];
    let incomingSettings = null;

    if (data.type === 'FeatureCollection' && Array.isArray(data.features)) {
      data.features.forEach((feat, idx) => {
        if (!feat || !feat.geometry || !feat.geometry.coordinates) return;
        const [lng, lat] = feat.geometry.coordinates;
        if (isNaN(parseFloat(lat)) || isNaN(parseFloat(lng))) return;
        const props = feat.properties || {};

        if (props.featureType === 'origin' || props.distanceMeters !== undefined) {
          const distMeters = parseFloat(props.distanceMeters || props.distance || 1000);
          const unit = props.unit || 'km';
          incomingOrigins.push({
            id: props.id || `origin_imp_${Date.now()}_${idx}`,
            label: props.label || props.name || `Origen ${idx + 1}`,
            lat: parseFloat(lat),
            lng: parseFloat(lng),
            distance: distMeters,
            rawDistance: props.rawDistance !== undefined ? parseFloat(props.rawDistance) : (unit === 'km' ? +(distMeters / 1000).toFixed(2) : distMeters),
            unit,
            color: props.color || this.colorPalette[idx % this.colorPalette.length],
            enabled: props.enabled !== false,
            notes: props.notes || ''
          });
        } else {
          incomingTargets.push({
            id: props.id || `target_imp_${Date.now()}_${idx}`,
            name: props.name || props.label || `Punto Importado ${idx + 1}`,
            lat: parseFloat(lat),
            lng: parseFloat(lng),
            description: props.description || props.notes || '',
            category: props.category || 'target',
            color: props.color || '#0284c7',
            accuracy: parseFloat(props.accuracy || 0) || 0,
            mediaList: Array.isArray(props.mediaList) ? props.mediaList : [],
            createdAt: props.createdAt || new Date().toISOString(),
            visible: props.visible !== false
          });
        }
      });
    } else if (Array.isArray(data)) {
      data.forEach((item) => {
        if (!item || item.lat === undefined || item.lng === undefined) return;
        if (item.distance !== undefined) {
          incomingOrigins.push(item);
        } else {
          incomingTargets.push(item);
        }
      });
    } else {
      if (Array.isArray(data.origins)) incomingOrigins = data.origins;
      if (Array.isArray(data.savedTargets)) incomingTargets = data.savedTargets;
      if (Array.isArray(data.presetOrigins)) incomingPresets = data.presetOrigins;
      if (data.settings && typeof data.settings === 'object') incomingSettings = data.settings;
    }

    return { incomingOrigins, incomingTargets, incomingPresets, incomingSettings };
  }

  /**
   * Preview what an import will add/update without modifying stored data
   */
  analyzeImportData(data, formatLabel = 'JSON') {
    const norm = this._normalizeImportPayload(data);
    if (!norm) return null;

    let targetsNew = 0;
    let targetsUpdate = 0;
    let originsNew = 0;
    let originsUpdate = 0;
    let presetsNew = 0;
    let mediaCount = 0;

    norm.incomingTargets.forEach((incT) => {
      if (!incT || isNaN(incT.lat) || isNaN(incT.lng)) return;
      const lat = parseFloat(incT.lat);
      const lng = parseFloat(incT.lng);
      if (Array.isArray(incT.mediaList)) mediaCount += incT.mediaList.length;

      const byId = this.savedTargets.some((t) => t.id === incT.id);
      const byCoords = this.savedTargets.some(
        (t) =>
          Math.abs(t.lat - lat) < 1e-6 &&
          Math.abs(t.lng - lng) < 1e-6 &&
          (t.name || '').trim().toLowerCase() === (incT.name || '').trim().toLowerCase()
      );
      if (byId || byCoords) targetsUpdate++;
      else targetsNew++;
    });

    norm.incomingOrigins.forEach((incO) => {
      if (!incO || isNaN(incO.lat) || isNaN(incO.lng)) return;
      const lat = parseFloat(incO.lat);
      const lng = parseFloat(incO.lng);
      const byId = this.origins.some((o) => o.id === incO.id);
      const byCoords = this.origins.some(
        (o) =>
          Math.abs(o.lat - lat) < 1e-6 &&
          Math.abs(o.lng - lng) < 1e-6 &&
          (o.label || '').trim().toLowerCase() === (incO.label || '').trim().toLowerCase()
      );
      if (byId || byCoords) originsUpdate++;
      else originsNew++;
    });

    norm.incomingPresets.forEach((incP) => {
      if (!incP || isNaN(incP.lat) || isNaN(incP.lng)) return;
      const exists = this.presetOrigins.some(
        (p) => p.id === incP.id || ((p.name || '').trim().toLowerCase() === (incP.name || '').trim().toLowerCase())
      );
      if (!exists) presetsNew++;
    });

    return {
      format: formatLabel,
      targetsTotal: targetsNew + targetsUpdate,
      targetsNew,
      targetsUpdate,
      originsTotal: originsNew + originsUpdate,
      originsNew,
      originsUpdate,
      presetsTotal: norm.incomingPresets.length,
      presetsNew,
      mediaCount,
      sampleNames: norm.incomingTargets.slice(0, 4).map((t) => t.name || 'Sin nombre'),
      rawData: data
    };
  }

  /**
   * Import data and either merge intelligently or replace cleanly
   */
  importAllData(data, options = { merge: true }) {
    const norm = this._normalizeImportPayload(data);
    if (!norm) return { success: false, error: 'invalid_data' };

    const { incomingOrigins, incomingTargets, incomingPresets, incomingSettings } = norm;

    let originsAdded = 0;
    let originsUpdated = 0;
    let targetsAdded = 0;
    let targetsUpdated = 0;
    let presetsAdded = 0;
    let presetsUpdated = 0;
    const restoredMediaItems = [];

    const shouldMerge = options.merge !== false;

    const collectTargetMedia = (targetObj) => {
      if (!Array.isArray(targetObj.mediaList)) return [];
      const compactRefs = [];
      targetObj.mediaList.forEach((m) => {
        if (!m) return;
        const mId = m.id || `media_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
        if (m.dataUrl) {
          restoredMediaItems.push({
            id: mId,
            targetId: targetObj.id,
            name: m.name || 'foto.jpg',
            type: m.type || 'image/jpeg',
            size: m.size || Math.round(m.dataUrl.length * 0.75),
            dataUrl: m.dataUrl,
            thumbUrl: m.thumbUrl || (m.dataUrl.length <= 28000 ? m.dataUrl : undefined),
            createdAt: m.createdAt || new Date().toISOString()
          });
        }
        compactRefs.push(this._compactMediaRef({ ...m, id: mId }));
      });
      return compactRefs.filter(Boolean);
    };

    if (shouldMerge) {
      incomingTargets.forEach((incT) => {
        if (!incT || isNaN(incT.lat) || isNaN(incT.lng)) return;
        const lat = parseFloat(incT.lat);
        const lng = parseFloat(incT.lng);

        const existingByIdIdx = this.savedTargets.findIndex((t) => t.id === incT.id);
        if (existingByIdIdx !== -1) {
          const mergedRefs = collectTargetMedia({ ...incT, id: this.savedTargets[existingByIdIdx].id });
          this.savedTargets[existingByIdIdx] = {
            ...this.savedTargets[existingByIdIdx],
            ...incT,
            lat,
            lng,
            mediaList: mergedRefs.length > 0 ? mergedRefs : (this.savedTargets[existingByIdIdx].mediaList || [])
          };
          targetsUpdated++;
        } else {
          const existingByCoordsIdx = this.savedTargets.findIndex(
            (t) =>
              Math.abs(t.lat - lat) < 1e-6 &&
              Math.abs(t.lng - lng) < 1e-6 &&
              (t.name || '').trim().toLowerCase() === (incT.name || '').trim().toLowerCase()
          );

          if (existingByCoordsIdx !== -1) {
            const mergedRefs = collectTargetMedia({ ...incT, id: this.savedTargets[existingByCoordsIdx].id });
            this.savedTargets[existingByCoordsIdx] = {
              ...this.savedTargets[existingByCoordsIdx],
              ...incT,
              lat,
              lng,
              mediaList: mergedRefs.length > 0 ? mergedRefs : (this.savedTargets[existingByCoordsIdx].mediaList || [])
            };
            targetsUpdated++;
          } else {
            const newId =
              incT.id && !this.savedTargets.some((t) => t.id === incT.id)
                ? incT.id
                : `target_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
            const compactRefs = collectTargetMedia({ ...incT, id: newId });

            this.savedTargets.push({
              ...incT,
              id: newId,
              lat,
              lng,
              mediaList: compactRefs,
              createdAt: incT.createdAt || new Date().toISOString()
            });
            targetsAdded++;
          }
        }
      });

      incomingOrigins.forEach((incO) => {
        if (!incO || isNaN(incO.lat) || isNaN(incO.lng)) return;
        const lat = parseFloat(incO.lat);
        const lng = parseFloat(incO.lng);

        const existingByIdIdx = this.origins.findIndex((o) => o.id === incO.id);
        if (existingByIdIdx !== -1) {
          this.origins[existingByIdIdx] = { ...this.origins[existingByIdIdx], ...incO, lat, lng };
          originsUpdated++;
        } else {
          const existingByCoordsIdx = this.origins.findIndex(
            (o) =>
              Math.abs(o.lat - lat) < 1e-6 &&
              Math.abs(o.lng - lng) < 1e-6 &&
              (o.label || '').trim().toLowerCase() === (incO.label || '').trim().toLowerCase()
          );
          if (existingByCoordsIdx !== -1) {
            this.origins[existingByCoordsIdx] = { ...this.origins[existingByCoordsIdx], ...incO, lat, lng };
            originsUpdated++;
          } else {
            const newId =
              incO.id && !this.origins.some((o) => o.id === incO.id)
                ? incO.id
                : `origin_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
            this.origins.push({ ...incO, id: newId, lat, lng });
            originsAdded++;
          }
        }
      });

      incomingPresets.forEach((incP) => {
        if (!incP || isNaN(incP.lat) || isNaN(incP.lng)) return;
        const idx = this.presetOrigins.findIndex(
          (p) => p.id === incP.id || ((p.name || '').trim().toLowerCase() === (incP.name || '').trim().toLowerCase())
        );
        if (idx !== -1) {
          this.presetOrigins[idx] = { ...this.presetOrigins[idx], ...incP };
          presetsUpdated++;
        } else {
          this.presetOrigins.push({
            ...incP,
            id: incP.id || `preset_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`
          });
          presetsAdded++;
        }
      });

      if (incomingSettings) {
        this.settings = { ...this.settings, ...incomingSettings };
      }
    } else {
      this.origins = incomingOrigins.map((o) => ({ ...o, lat: parseFloat(o.lat), lng: parseFloat(o.lng) }));
      this.savedTargets = incomingTargets.map((t) => {
        const id = t.id || `target_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
        const compactRefs = collectTargetMedia({ ...t, id });
        return { ...t, id, lat: parseFloat(t.lat), lng: parseFloat(t.lng), mediaList: compactRefs };
      });
      if (incomingPresets.length > 0) {
        this.presetOrigins = incomingPresets;
        presetsAdded = incomingPresets.length;
      }
      if (incomingSettings) {
        this.settings = { ...this.settings, ...incomingSettings };
      }
      targetsAdded = this.savedTargets.length;
      originsAdded = this.origins.length;
    }

    this.markUnsavedChange(targetsAdded + originsAdded);
    this.saveToStorage();

    return {
      success: true,
      targetsAdded,
      targetsUpdated,
      originsAdded,
      originsUpdated,
      presetsAdded,
      presetsUpdated,
      restoredMediaItems,
      totalTargets: this.savedTargets.length,
      totalOrigins: this.origins.length
    };
  }

  resetAllData() {
    this.origins = [];
    this.savedTargets = [];
    this.selectedForComparison = [];
    this.backupMeta.unsavedChanges = 0;
    this.saveToStorage();
  }
}

if (typeof window !== 'undefined') {
  window.MarkersManager = MarkersManager;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = MarkersManager;
}
