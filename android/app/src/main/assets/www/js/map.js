/**
 * VeeMaps - Map Controller
 * Leaflet map setup, offline layers, geodesic circles, GDOP guides,
 * residual vectors, target markers, comparison lines & interactive placement.
 */

class MapController {
  constructor(containerId, options = {}) {
    this.containerId = containerId;
    this.options = options;
    this.map = null;

    // Layer Groups
    this.originsLayer = L.layerGroup();
    this.circlesLayer = L.layerGroup();
    this.circleLabelsLayer = L.layerGroup();
    this.recommendationLayer = L.layerGroup();
    this.residualsLayer = L.layerGroup();
    this.intersectionsLayer = L.layerGroup();
    this.targetLayer = L.layerGroup();
    this.savedTargetsLayer = L.layerGroup();
    this.comparisonLayer = L.layerGroup();
    this.tempLayer = L.layerGroup();
    this.selectionLayer = L.layerGroup();
    this.userLocationLayer = L.layerGroup();

    this.userLocationMarker = null;
    this.userLocationAccuracyCircle = null;
    this.currentUserLocation = null;

    this.isAddingOriginMode = false;
    this.isDrawingBoxMode = false;
    this.boxStartPoint = null;
    this.selectionRectangle = null;

    // Callbacks
    this.onOriginPlaced = options.onOriginPlaced || null;
    this.onPlacementCancelled = options.onPlacementCancelled || null;
    this.onOriginMoved = options.onOriginMoved || null;
    this.onOriginUpdated = options.onOriginUpdated || null;
    this.onOriginDeleted = options.onOriginDeleted || null;
    this.onOriginToggled = options.onOriginToggled || null;
    this.onBoxSelected = options.onBoxSelected || null;
    this.onCandidateSelected = options.onCandidateSelected || null;
    this.onCandidateAsOrigin = options.onCandidateAsOrigin || null;
    this.onSaveCandidate = options.onSaveCandidate || null;
    this.onSaveEstimatedTarget = options.onSaveEstimatedTarget || null;
    this.onTargetAsOrigin = options.onTargetAsOrigin || null;
    this.onDismissEstimatedTarget = options.onDismissEstimatedTarget || null;
    this.onReviewTarget = options.onReviewTarget || null;
    this.onLocationAsOrigin = options.onLocationAsOrigin || null;
    this.onSaveLocationAsTarget = options.onSaveLocationAsTarget || null;
    this.onOpenTargetMedia = options.onOpenTargetMedia || null;
  }

  escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Initialize Leaflet map
   */
  init(offlineManager, initialBaseLayer = 'osm') {
    const defaultCenter = [12.1364, -86.2514];
    const defaultZoom = 13;

    this.map = L.map(this.containerId, {
      center: defaultCenter,
      zoom: defaultZoom,
      zoomControl: false,
      preferCanvas: true
    });

    // Base Tile Layers
    this.baseLayers = {
      osm: {
        name: '🗺️ Calles (OpenStreetMap)',
        invertInDark: true,
        layer: offlineManager
          ? offlineManager.createOfflineTileLayer('osm', 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
              maxZoom: 19,
              attribution: '&copy; OpenStreetMap'
            })
          : L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
              maxZoom: 19,
              attribution: '&copy; OpenStreetMap'
            })
      },
      carto_dark: {
        name: '🌑 Oscuro Nativo (ESRI Dark)',
        invertInDark: false,
        layer: L.layerGroup([
          offlineManager
            ? offlineManager.createOfflineTileLayer(
                'esri_dark_base',
                'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
                { maxZoom: 19, maxNativeZoom: 16, attribution: 'Tiles &copy; Esri' }
              )
            : L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
                maxZoom: 19,
                maxNativeZoom: 16,
                attribution: 'Tiles &copy; Esri'
              }),
          offlineManager
            ? offlineManager.createOfflineTileLayer(
                'esri_dark_ref',
                'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
                { maxZoom: 19, maxNativeZoom: 16, attribution: 'Tiles &copy; Esri' }
              )
            : L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
                maxZoom: 19,
                maxNativeZoom: 16,
                attribution: 'Tiles &copy; Esri'
              })
        ])
      },
      satellite: {
        name: '🛰️ Satélite (ESRI Imagery)',
        invertInDark: false,
        layer: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
          maxZoom: 19,
          maxNativeZoom: 18,
          attribution: 'Tiles &copy; Esri'
        })
      },
      topo: {
        name: '🏔️ Topográfico (OpenTopoMap)',
        invertInDark: false,
        layer: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
          maxZoom: 17,
          attribution: '&copy; OpenTopoMap (CC-BY-SA)'
        })
      },
      carto: {
        name: '🏙️ Claro Minimalista (ESRI Light)',
        invertInDark: false,
        layer: L.layerGroup([
          offlineManager
            ? offlineManager.createOfflineTileLayer(
                'esri_light_base',
                'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
                { maxZoom: 19, maxNativeZoom: 16, attribution: 'Tiles &copy; Esri' }
              )
            : L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
                maxZoom: 19,
                maxNativeZoom: 16,
                attribution: 'Tiles &copy; Esri'
              }),
          offlineManager
            ? offlineManager.createOfflineTileLayer(
                'esri_light_ref',
                'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
                { maxZoom: 19, maxNativeZoom: 16, attribution: 'Tiles &copy; Esri' }
              )
            : L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
                maxZoom: 19,
                maxNativeZoom: 16,
                attribution: 'Tiles &copy; Esri'
              })
        ])
      }
    };

    const startKey = this.baseLayers[initialBaseLayer] ? initialBaseLayer : 'osm';
    this.currentBaseLayerKey = startKey;
    this.baseLayers[startKey].layer.addTo(this.map);
    this.updateDarkTileFilter();

    // Add Layer Groups to Map in strict Z-order
    this.circlesLayer.addTo(this.map);
    this.circleLabelsLayer.addTo(this.map);
    this.recommendationLayer.addTo(this.map);
    this.residualsLayer.addTo(this.map);
    this.comparisonLayer.addTo(this.map);
    this.originsLayer.addTo(this.map);
    this.intersectionsLayer.addTo(this.map);
    this.savedTargetsLayer.addTo(this.map);
    this.targetLayer.addTo(this.map);
    this.tempLayer.addTo(this.map);
    this.selectionLayer.addTo(this.map);
    this.userLocationLayer.addTo(this.map);

    this.setupEvents();
  }

  updateDarkTileFilter() {
    const mapEl = document.getElementById(this.containerId);
    if (!mapEl) return;
    const cfg = this.baseLayers[this.currentBaseLayerKey];
    const shouldInvert = !!(cfg && cfg.invertInDark);
    mapEl.classList.toggle('map-invert-dark', shouldInvert);
  }

  setBaseLayer(layerKey) {
    if (!this.baseLayers[layerKey]) return null;
    if (this.currentBaseLayerKey !== layerKey) {
      this.map.removeLayer(this.baseLayers[this.currentBaseLayerKey].layer);
      this.baseLayers[layerKey].layer.addTo(this.map);
      this.currentBaseLayerKey = layerKey;
    }
    this.updateDarkTileFilter();
    return this.baseLayers[layerKey].name;
  }

  getCurrentLayerTemplate() {
    if (this.currentBaseLayerKey === 'carto_dark') {
      return {
        layerKey: 'esri_dark_base',
        urlTemplate: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
      };
    }
    if (this.currentBaseLayerKey === 'carto') {
      return {
        layerKey: 'esri_light_base',
        urlTemplate: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'
      };
    }
    return { layerKey: 'osm', urlTemplate: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png' };
  }

  setupEvents() {
    // Explicit placement mode: single click places origin only when mode is active
    this.map.on('click', (e) => {
      if (this.isDrawingBoxMode) return;
      if (this.isAddingOriginMode && this.onOriginPlaced) {
        this.onOriginPlaced(e.latlng);
      }
    });

    // Power-user shortcut: right click / long press contextmenu always lets user place origin
    this.map.on('contextmenu', (e) => {
      if (this.isDrawingBoxMode) return;
      if (this.onOriginPlaced) {
        this.onOriginPlaced(e.latlng);
      }
    });

    this.map.on('mousedown', (e) => {
      if (this.isDrawingBoxMode) {
        this.boxStartPoint = e.latlng;
        this.map.dragging.disable();
      }
    });

    this.map.on('mousemove', (e) => {
      if (this.isDrawingBoxMode && this.boxStartPoint) {
        const bounds = L.latLngBounds(this.boxStartPoint, e.latlng);
        if (!this.selectionRectangle) {
          this.selectionRectangle = L.rectangle(bounds, {
            color: '#38bdf8',
            weight: 2,
            dashArray: '4, 4',
            fillColor: '#38bdf8',
            fillOpacity: 0.15
          }).addTo(this.selectionLayer);
        } else {
          this.selectionRectangle.setBounds(bounds);
        }
      }
    });

    this.map.on('mouseup', (e) => {
      if (this.isDrawingBoxMode && this.boxStartPoint) {
        const bounds = L.latLngBounds(this.boxStartPoint, e.latlng);
        this.boxStartPoint = null;
        this.map.dragging.enable();
        this.isDrawingBoxMode = false;
        const mapEl = document.getElementById(this.containerId);
        if (mapEl) mapEl.style.cursor = '';
        if (this.onBoxSelected) {
          this.onBoxSelected(bounds);
        }
      }
    });
  }

  setAddOriginMode(enabled) {
    this.isAddingOriginMode = !!enabled;
    const mapEl = document.getElementById(this.containerId);
    if (mapEl) {
      mapEl.style.cursor = this.isAddingOriginMode ? 'crosshair' : '';
      mapEl.classList.toggle('map-placement-active', this.isAddingOriginMode);
    }
  }

  startBoxSelection() {
    this.isDrawingBoxMode = true;
    this.selectionLayer.clearLayers();
    this.selectionRectangle = null;
    const mapEl = document.getElementById(this.containerId);
    if (mapEl) mapEl.style.cursor = 'crosshair';
  }

  clearSelectionBox() {
    this.selectionLayer.clearLayers();
    this.selectionRectangle = null;
  }

  setView(lat, lng, zoom = 14) {
    this.map.flyTo([lat, lng], zoom, { duration: 0.85 });
  }

  zoomIn() {
    if (this.map) this.map.zoomIn();
  }

  zoomOut() {
    if (this.map) this.map.zoomOut();
  }

  fitBounds(bounds) {
    if (!bounds || !bounds.isValid || !bounds.isValid()) return;
    this.map.fitBounds(bounds, { padding: [60, 60], maxZoom: 16 });
  }

  getBounds() {
    return this.map.getBounds();
  }

  getCenter() {
    return this.map.getCenter();
  }

  setLayerVisibility(layerKey, visible) {
    const layerGroups = {
      circles: [this.circlesLayer, this.circleLabelsLayer],
      origins: [this.originsLayer],
      savedTargets: [this.savedTargetsLayer],
      intersections: [this.intersectionsLayer],
      target: [this.targetLayer],
      residuals: [this.residualsLayer],
      userLocation: [this.userLocationLayer]
    };

    const groups = layerGroups[layerKey];
    if (!groups) return;

    groups.forEach((group) => {
      if (visible) {
        if (!this.map.hasLayer(group)) this.map.addLayer(group);
      } else if (this.map.hasLayer(group)) {
        this.map.removeLayer(group);
      }
    });
  }

  /**
   * Open Quick Interactive Placement Popup directly on Map
   */
  showQuickOriginPopup(latlng, suggestedLabel, onConfirm, defaultDist = 1.5, defaultUnit = 'km') {
    const safeLabel = this.escapeHtml(suggestedLabel || 'Nuevo Origen');
    const popupContent = document.createElement('div');
    popupContent.className = 'map-quick-origin-popup';
    popupContent.innerHTML = `
      <div class="popup-title">📍 ${safeLabel}</div>
      <div class="popup-coords">${latlng.lat.toFixed(5)}, ${latlng.lng.toFixed(5)}</div>
      <div class="popup-input-row">
        <label>Distancia al objetivo:</label>
        <div class="popup-dist-group">
          <input type="number" id="quick-dist-input" class="popup-input-dist" value="${defaultDist}" step="any" min="0.01" autofocus>
          <select id="quick-unit-select" class="popup-select-unit">
            <option value="km" ${defaultUnit === 'km' ? 'selected' : ''}>km</option>
            <option value="m" ${defaultUnit === 'm' ? 'selected' : ''}>m</option>
            <option value="mi" ${defaultUnit === 'mi' ? 'selected' : ''}>mi</option>
            <option value="ft" ${defaultUnit === 'ft' ? 'selected' : ''}>ft</option>
          </select>
        </div>
      </div>
      <div class="popup-btn-row">
        <button id="btn-quick-confirm" class="btn btn-sm btn-primary" style="flex: 1;">
          ✓ Agregar
        </button>
        <button id="btn-quick-cancel" class="btn btn-sm btn-secondary">
          ✕
        </button>
      </div>
    `;

    const popup = L.popup({
      closeButton: false,
      autoClose: true,
      closeOnClick: true,
      className: 'custom-leaflet-popup'
    })
      .setLatLng(latlng)
      .setContent(popupContent)
      .openOn(this.map);

    setTimeout(() => {
      const distInput = popupContent.querySelector('#quick-dist-input');
      const unitSelect = popupContent.querySelector('#quick-unit-select');
      const btnConfirm = popupContent.querySelector('#btn-quick-confirm');
      const btnCancel = popupContent.querySelector('#btn-quick-cancel');

      if (distInput) {
        distInput.focus();
        distInput.select();
        distInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            btnConfirm.click();
          }
        });
      }

      btnConfirm.onclick = () => {
        const dist = parseFloat(distInput.value);
        if (isNaN(dist) || dist <= 0) {
          distInput.style.borderColor = '#ef4444';
          return;
        }
        this.map.closePopup(popup);
        onConfirm({
          lat: latlng.lat,
          lng: latlng.lng,
          distance: dist,
          unit: unitSelect ? unitSelect.value : 'km',
          label: suggestedLabel
        });
      };

      btnCancel.onclick = () => {
        this.map.closePopup(popup);
      };
    }, 50);
  }

  /**
   * Render Origin Markers, Geodesic Circles & Distance Labels
   */
  renderOrigins(origins, showCircleFill = true, solver = null) {
    this.originsLayer.clearLayers();
    this.circlesLayer.clearLayers();
    this.circleLabelsLayer.clearLayers();

    origins.forEach((origin, index) => {
      const pos = [origin.lat, origin.lng];
      const color = origin.color || '#38bdf8';
      const isEnabled = origin.enabled !== false;
      const currentUnit = origin.unit || 'km';
      const safeLabel = this.escapeHtml(origin.label);

      const icon = L.divIcon({
        className: 'custom-origin-marker',
        html: `
          <div class="origin-marker-pin ${isEnabled ? '' : 'disabled-origin-pin'}" style="background: ${color};" title="${safeLabel}">
            ${index + 1}
          </div>
        `,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
      });

      const marker = L.marker(pos, {
        icon,
        draggable: true
      });

      marker.on('dragend', (e) => {
        const newPos = e.target.getLatLng();
        if (this.onOriginMoved) {
          this.onOriginMoved(origin.id, newPos.lat, newPos.lng);
        }
      });

      const displayDist = origin.rawDistance !== undefined
        ? origin.rawDistance
        : (origin.unit === 'km' ? (origin.distance / 1000).toFixed(2) : origin.distance.toFixed(1));

      marker.bindPopup(`
        <div class="origin-marker-popup">
          <div class="popup-header-row">
            <span class="dot-color-badge" style="background: ${color};"></span>
            <strong>${safeLabel}</strong>
          </div>
          <div class="popup-subtext font-mono">${origin.lat.toFixed(5)}, ${origin.lng.toFixed(5)}</div>

          <div class="popup-dist-edit-box">
            <label>Distancia:</label>
            <div class="dist-edit-inline">
              <input type="number" id="popup-origin-dist-${origin.id}" value="${displayDist}" step="any" min="0.01" style="width: 75px;">
              <select id="popup-origin-unit-${origin.id}" class="popup-select-unit-inline">
                <option value="km" ${currentUnit === 'km' ? 'selected' : ''}>km</option>
                <option value="m" ${currentUnit === 'm' ? 'selected' : ''}>m</option>
                <option value="mi" ${currentUnit === 'mi' ? 'selected' : ''}>mi</option>
                <option value="ft" ${currentUnit === 'ft' ? 'selected' : ''}>ft</option>
              </select>
              <button id="btn-popup-update-${origin.id}" class="btn btn-xs btn-primary" title="Guardar distancia y unidad">✓</button>
            </div>
          </div>

          <div class="popup-action-row">
            <button id="btn-popup-toggle-${origin.id}" class="btn btn-xs btn-secondary" style="flex: 1;">
              ${isEnabled ? '👁️ Desactivar' : '👁️ Activar'}
            </button>
            <button id="btn-popup-del-${origin.id}" class="btn btn-xs btn-danger" title="Eliminar origen">
              🗑️
            </button>
          </div>
        </div>
      `, { className: 'custom-leaflet-popup' });

      marker.on('popupopen', () => {
        const distInput = document.getElementById(`popup-origin-dist-${origin.id}`);
        const unitSelect = document.getElementById(`popup-origin-unit-${origin.id}`);
        const btnUpdate = document.getElementById(`btn-popup-update-${origin.id}`);
        const btnToggle = document.getElementById(`btn-popup-toggle-${origin.id}`);
        const btnDel = document.getElementById(`btn-popup-del-${origin.id}`);

        if (btnUpdate && distInput && this.onOriginUpdated) {
          btnUpdate.onclick = () => {
            const val = parseFloat(distInput.value);
            const chosenUnit = unitSelect ? unitSelect.value : currentUnit;
            if (!isNaN(val) && val > 0) {
              this.onOriginUpdated(origin.id, { distance: val, unit: chosenUnit });
              marker.closePopup();
            }
          };
          distInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              btnUpdate.click();
            }
          });
        }

        if (btnToggle && this.onOriginToggled) {
          btnToggle.onclick = () => {
            this.onOriginToggled(origin.id);
            marker.closePopup();
          };
        }

        if (btnDel && this.onOriginDeleted) {
          btnDel.onclick = () => {
            this.onOriginDeleted(origin.id);
            marker.closePopup();
          };
        }
      });

      this.originsLayer.addLayer(marker);

      if (isEnabled && origin.distance > 0) {
        const circle = L.circle(pos, {
          radius: origin.distance,
          color: color,
          weight: 2.5,
          opacity: 0.85,
          fillColor: color,
          fillOpacity: showCircleFill ? 0.08 : 0,
          dashArray: '4, 4'
        });

        this.circlesLayer.addLayer(circle);

        // Radius badge at north edge of circle
        const labelPos = solver
          ? solver.getDestinationPoint(origin.lat, origin.lng, 0, origin.distance)
          : { lat: origin.lat + origin.distance / 111320, lng: origin.lng };

        const radiusText = `${displayDist} ${currentUnit}`;
        const labelIcon = L.divIcon({
          className: 'circle-radius-badge-wrap',
          html: `<span class="circle-radius-badge" style="border-color: ${color}; color: ${color};">#${index + 1} · ${this.escapeHtml(radiusText)}</span>`,
          iconSize: [86, 20],
          iconAnchor: [43, 10]
        });
        const labelMarker = L.marker([labelPos.lat, labelPos.lng], {
          icon: labelIcon,
          interactive: false
        });
        this.circleLabelsLayer.addLayer(labelMarker);
      }
    });
  }

  /**
   * Render GDOP Perpendicular Guide Line for 2-Origin Ambiguity
   */
  renderRecommendation(recommendation) {
    this.recommendationLayer.clearLayers();
    if (!recommendation || !recommendation.guideEndA || !recommendation.guideEndB) return;

    const line = L.polyline(
      [
        [recommendation.guideEndA.lat, recommendation.guideEndA.lng],
        [recommendation.guideEndB.lat, recommendation.guideEndB.lng]
      ],
      {
        color: '#f59e0b',
        weight: 2.5,
        opacity: 0.8,
        dashArray: '6, 8'
      }
    );
    this.recommendationLayer.addLayer(line);

    const badgeIcon = L.divIcon({
      className: 'gdop-guide-badge-wrap',
      html: `<div class="gdop-guide-pill">🧭 3er origen óptimo ~${Math.round(recommendation.suggestedBearing)}°</div>`,
      iconSize: [176, 24],
      iconAnchor: [88, 12]
    });
    const badgeMarker = L.marker([recommendation.guideEndA.lat, recommendation.guideEndA.lng], {
      icon: badgeIcon,
      interactive: false
    });
    this.recommendationLayer.addLayer(badgeMarker);
  }

  /**
   * Render Residual Error Vectors from each origin to the solved target
   */
  renderResiduals(target, originsWithResiduals, enabled = true) {
    this.residualsLayer.clearLayers();
    if (!enabled || !target || !Array.isArray(originsWithResiduals) || originsWithResiduals.length < 3) {
      return;
    }

    originsWithResiduals.forEach((o) => {
      const residual = o.residualMeters || 0;
      const absErr = Math.abs(residual);
      const lineColor = absErr <= 15 ? '#10b981' : (absErr <= 60 ? '#f59e0b' : '#ef4444');

      const line = L.polyline(
        [
          [o.lat, o.lng],
          [target.lat, target.lng]
        ],
        {
          color: lineColor,
          weight: 1.75,
          opacity: 0.72,
          dashArray: '3, 5'
        }
      );
      this.residualsLayer.addLayer(line);

      const midLat = (o.lat + target.lat) / 2;
      const midLng = (o.lng + target.lng) / 2;
      const sign = residual >= 0 ? '+' : '';
      const errLabel = `${sign}${residual.toFixed(1)}m`;

      const errIcon = L.divIcon({
        className: 'residual-badge-wrap',
        html: `<span class="residual-pill" style="border-color: ${lineColor}; color: ${lineColor};">${errLabel}</span>`,
        iconSize: [64, 18],
        iconAnchor: [32, 9]
      });

      this.residualsLayer.addLayer(
        L.marker([midLat, midLng], { icon: errIcon, interactive: false })
      );
    });
  }

  /**
   * Render Pairwise Circle Intersections
   */
  renderIntersections(intersections) {
    this.intersectionsLayer.clearLayers();
    if (!intersections || intersections.length === 0) return;

    intersections.forEach((pt, idx) => {
      const isApprox = pt.isApproximate;
      const isTang = pt.isTangent;
      const label = isTang ? 'Punto Tangente' : (isApprox ? 'Punto Aproximado' : `Candidato ${idx + 1}`);

      const icon = L.divIcon({
        className: 'custom-intersection-marker',
        html: `<div class="intersection-candidate-marker" title="${this.escapeHtml(label)}">${idx + 1}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });

      const marker = L.marker([pt.lat, pt.lng], { icon });

      marker.bindPopup(`
        <div class="candidate-popup-card">
          <strong class="candidate-popup-title">🎯 ${this.escapeHtml(label)}</strong>
          <div class="popup-subtext font-mono">${pt.lat.toFixed(6)}, ${pt.lng.toFixed(6)}</div>
          ${pt.gap !== undefined ? `<small class="candidate-gap">Brecha: ${pt.gap.toFixed(1)}m</small>` : ''}
          <div class="candidate-popup-actions" style="display: flex; gap: 4px; flex-wrap: wrap; margin-top: 8px;">
            <button id="btn-orig-cand-${idx}" class="btn btn-xs btn-outline" style="flex: 1;" title="Crear un nuevo origen desde esta intersección">
              ➕ Como Origen
            </button>
            <button id="btn-save-cand-${idx}" class="btn btn-xs btn-primary" style="flex: 1;" title="Guardar en Base de Datos">
              💾 Guardar
            </button>
            <button id="btn-select-cand-${idx}" class="btn btn-xs btn-secondary" title="Fijar como objetivo actual">
              🎯 Fijar
            </button>
          </div>
        </div>
      `, { className: 'custom-leaflet-popup' });

      marker.on('popupopen', () => {
        const btnAsOrigin = document.getElementById(`btn-orig-cand-${idx}`);
        if (btnAsOrigin && this.onCandidateAsOrigin) {
          btnAsOrigin.onclick = () => {
            marker.closePopup();
            this.onCandidateAsOrigin(pt, idx);
          };
        }
        const btnSave = document.getElementById(`btn-save-cand-${idx}`);
        if (btnSave && this.onSaveCandidate) {
          btnSave.onclick = () => {
            marker.closePopup();
            this.onSaveCandidate(pt, idx);
          };
        }
        const btnSelect = document.getElementById(`btn-select-cand-${idx}`);
        if (btnSelect && this.onCandidateSelected) {
          btnSelect.onclick = () => {
            marker.closePopup();
            this.onCandidateSelected(pt, idx);
          };
        }
      });

      this.intersectionsLayer.addLayer(marker);
    });
  }

  /**
   * Render Calculated Estimated Target
   */
  renderTarget(target) {
    this.targetLayer.clearLayers();
    if (!target || !target.lat || !target.lng) return;

    const pos = [target.lat, target.lng];

    const icon = L.divIcon({
      className: 'custom-target-marker',
      html: `
        <div class="target-marker-wrapper">
          <div class="target-radar-ring"></div>
          <div class="target-marker-pin" title="🎯 Punto Final Localizado">
            🎯
          </div>
          <div class="target-label-badge">OBJETIVO</div>
        </div>
      `,
      iconSize: [48, 48],
      iconAnchor: [24, 24]
    });

    const marker = L.marker(pos, { icon, zIndexOffset: 1000 });
    const accVal = target.accuracyMeters !== undefined ? target.accuracyMeters : (target.accuracy || 0);
    marker.bindPopup(`
      <div class="target-popup-card">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="font-size: 18px;">🎯</span>
          <strong class="target-popup-title">Punto Final Localizado</strong>
        </div>
        <div class="popup-subtext font-mono" style="font-size: 13px; font-weight: 600;">
          ${target.lat.toFixed(6)}, ${target.lng.toFixed(6)}
        </div>
        <div class="target-accuracy-pill">
          Precisión: ±${Number(accVal).toFixed(1)} m
        </div>

        <div class="target-popup-actions" style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px;">
          <button id="btn-popup-target-as-origin" class="btn btn-sm btn-outline" style="flex: 1;" title="Crear un nuevo origen en este punto">
            ➕ Como Origen
          </button>
          <button id="btn-popup-save-estimated" class="btn btn-sm btn-primary" style="flex: 1;">
            💾 Guardar Punto
          </button>
          <button id="btn-popup-dismiss-estimated" class="btn btn-sm btn-ghost" title="Descartar">
            ✕
          </button>
        </div>
      </div>
    `, { className: 'custom-leaflet-popup' });

    marker.on('popupopen', () => {
      const btnAsOrigin = document.getElementById('btn-popup-target-as-origin');
      if (btnAsOrigin && this.onTargetAsOrigin) {
        btnAsOrigin.onclick = () => {
          marker.closePopup();
          this.onTargetAsOrigin(target);
        };
      }
      const btnSave = document.getElementById('btn-popup-save-estimated');
      if (btnSave && this.onSaveEstimatedTarget) {
        btnSave.onclick = () => {
          marker.closePopup();
          this.onSaveEstimatedTarget(target);
        };
      }
      const btnDismiss = document.getElementById('btn-popup-dismiss-estimated');
      if (btnDismiss && this.onDismissEstimatedTarget) {
        btnDismiss.onclick = () => {
          marker.closePopup();
          this.onDismissEstimatedTarget();
        };
      }
    });

    this.targetLayer.addLayer(marker);

    const radius = target.confidenceRadius || (target.accuracyMeters ? Math.max(target.accuracyMeters * 1.96, 5) : 5);
    if (radius > 1) {
      const confidenceCircle = L.circle(pos, {
        radius: radius,
        color: '#10b981',
        weight: 2,
        fillColor: '#10b981',
        fillOpacity: 0.15,
        dashArray: '4, 4'
      });
      this.targetLayer.addLayer(confidenceCircle);
    }
  }

  /**
   * Render Saved Target Markers from Local Database
   */
  renderSavedTargets(savedTargets, onEditTarget, onDeleteTarget, onReviewTarget) {
    this.savedTargetsLayer.clearLayers();

    savedTargets.forEach((t) => {
      if (t.visible === false) return;

      const color = t.color || '#0284c7';
      const safeName = this.escapeHtml(t.name);
      const safeDesc = this.escapeHtml(t.description || 'Sin notas de campo.');

      const icon = L.divIcon({
        className: 'custom-saved-marker',
        html: `
          <div class="saved-marker-wrapper">
            <div style="
              width: 32px;
              height: 32px;
              border-radius: 50%;
              background: ${color};
              border: 2px solid #ffffff;
              box-shadow: 0 0 14px ${color}aa, 0 2px 8px rgba(0,0,0,0.5);
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 15px;
              cursor: pointer;
            " title="${safeName}">
              📌
            </div>
            <span class="saved-marker-name-tag" style="background: ${color};">${safeName}</span>
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 16]
      });

      const marker = L.marker([t.lat, t.lng], { icon, zIndexOffset: 500 });

      let mediaPreviewHtml = '';
      if (t.mediaList && t.mediaList.length > 0) {
        mediaPreviewHtml = `
          <div style="margin-top: 8px; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 6px;">
            <div style="font-size: 11px; font-weight: 600; color: var(--text-secondary); margin-bottom: 4px;">
              📷 Adjuntos (${t.mediaList.length}) • <span style="color: var(--accent-primary); font-size: 10px;">Toca para ampliar</span>
            </div>
            <div class="popup-media-strip" style="display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px;">
              ${t.mediaList.map((m, mIdx) => {
                const thumbSrc = m.thumbUrl || m.dataUrl || m.thumbnail || '';
                const safeMediaName = this.escapeHtml(m.name || 'Imagen');
                return thumbSrc ? `
                  <img src="${thumbSrc}"
                       data-media-idx="${mIdx}"
                       class="popup-media-thumb-btn"
                       style="width: 52px; height: 52px; object-fit: cover; border-radius: 6px; flex-shrink: 0; border: 1px solid var(--border-color); cursor: pointer;"
                       title="${safeMediaName}"
                       alt="${safeMediaName}">
                ` : `
                  <button type="button"
                          data-media-idx="${mIdx}"
                          class="popup-media-thumb-btn btn btn-xs btn-secondary"
                          style="width: 52px; height: 52px; flex-shrink: 0;">📷</button>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }

      marker.bindPopup(`
        <div class="saved-marker-popup">
          <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 4px;">
            <span style="display: inline-block; width: 12px; height: 12px; border-radius: 50%; background: ${color}; box-shadow: 0 0 6px ${color}; flex-shrink: 0;"></span>
            <strong style="color: ${color}; font-size: 14px;">${safeName}</strong>
          </div>
          <p style="margin: 4px 0 6px 0; color: var(--text-secondary); font-size: 12px;">${safeDesc}</p>
          <div style="display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: var(--text-muted);">
            <span class="font-mono">${t.lat.toFixed(5)}, ${t.lng.toFixed(5)}</span>
            <span class="badge badge-success">±${t.accuracy ? t.accuracy.toFixed(1) : 0}m</span>
          </div>
          ${mediaPreviewHtml}
          <div style="margin-top: 10px; display: flex; gap: 6px; flex-wrap: wrap;">
            <button id="btn-popup-review-${t.id}" class="btn btn-xs btn-outline" style="flex: 1;" title="Cargar medición para revisión">
              🔄 Revisar
            </button>
            <button id="btn-popup-edit-${t.id}" class="btn btn-xs btn-primary" style="flex: 1;">
              ✏️ Editar
            </button>
            <button id="btn-popup-delete-${t.id}" class="btn btn-xs btn-outline-danger" title="Eliminar este marcador">
              🗑️
            </button>
          </div>
        </div>
      `, { className: 'custom-leaflet-popup' });

      marker.on('popupopen', (e) => {
        const popupEl = e.popup.getElement();
        if (popupEl) {
          popupEl.querySelectorAll('.popup-media-thumb-btn').forEach((el) => {
            el.addEventListener('click', (ev) => {
              ev.stopPropagation();
              const idx = parseInt(el.getAttribute('data-media-idx'), 10) || 0;
              if (this.onOpenTargetMedia) {
                this.onOpenTargetMedia(t.id, idx);
              } else if (window.GeoApp && window.GeoApp.ui) {
                window.GeoApp.ui.openSavedTargetMediaViewer(t.id, idx);
              }
            });
          });
        }

        const btnReview = document.getElementById(`btn-popup-review-${t.id}`);
        if (btnReview && onReviewTarget) {
          btnReview.onclick = () => {
            marker.closePopup();
            onReviewTarget(t.id);
          };
        }
        const btnEdit = document.getElementById(`btn-popup-edit-${t.id}`);
        if (btnEdit && onEditTarget) {
          btnEdit.onclick = () => {
            marker.closePopup();
            onEditTarget(t.id);
          };
        }
        const btnDelete = document.getElementById(`btn-popup-delete-${t.id}`);
        if (btnDelete && onDeleteTarget) {
          btnDelete.onclick = () => {
            marker.closePopup();
            onDeleteTarget(t.id, t.name);
          };
        }
      });

      this.savedTargetsLayer.addLayer(marker);
    });
  }

  /**
   * Render Comparison Line & Measurements between 2 Targets
   */
  renderComparison(targetA, targetB, comparisonData) {
    this.comparisonLayer.clearLayers();
    if (!targetA || !targetB) return;

    const latlngs = [
      [targetA.lat, targetA.lng],
      [targetB.lat, targetB.lng]
    ];

    const polyline = L.polyline(latlngs, {
      color: '#38bdf8',
      weight: 3.5,
      opacity: 0.9,
      dashArray: '6, 6'
    });
    this.comparisonLayer.addLayer(polyline);

    const midLat = (targetA.lat + targetB.lat) / 2;
    const midLng = (targetA.lng + targetB.lng) / 2;

    const distText = comparisonData.distanceMeters >= 1000
      ? `${comparisonData.distanceKm.toFixed(2)} km`
      : `${comparisonData.distanceMeters.toFixed(1)} m`;

    const badgeIcon = L.divIcon({
      className: 'comparison-line-badge',
      html: `
        <div class="comparison-pill">
          📏 ${distText} • ${comparisonData.bearingDeg.toFixed(0)}° (${comparisonData.bearingText})
        </div>
      `,
      iconSize: [160, 24],
      iconAnchor: [80, 12]
    });

    const badgeMarker = L.marker([midLat, midLng], { icon: badgeIcon });
    this.comparisonLayer.addLayer(badgeMarker);

    const bounds = L.latLngBounds(latlngs);
    this.fitBounds(bounds);
  }

  clearComparison() {
    this.comparisonLayer.clearLayers();
  }

  getAllBounds(origins, target) {
    const latLngs = [];
    origins.forEach((o) => {
      if (o.enabled !== false) {
        latLngs.push([o.lat, o.lng]);
        const latDelta = o.distance / 111320;
        const lngDelta = o.distance / (111320 * Math.cos((o.lat * Math.PI) / 180));
        latLngs.push([o.lat + latDelta, o.lng]);
        latLngs.push([o.lat - latDelta, o.lng]);
        latLngs.push([o.lat, o.lng + lngDelta]);
        latLngs.push([o.lat, o.lng - lngDelta]);
      }
    });

    if (target && target.lat && target.lng) {
      latLngs.push([target.lat, target.lng]);
    }

    if (latLngs.length === 0) return null;
    return L.latLngBounds(latLngs);
  }

  /**
   * Update or create User Location Marker without flickering/closing open popups
   */
  updateUserLocation(lat, lng, accuracy = 0, options = {}) {
    if (lat === undefined || lat === null || lng === undefined || lng === null) return;

    this.currentUserLocation = {
      lat: parseFloat(lat),
      lng: parseFloat(lng),
      accuracy: accuracy ? parseFloat(accuracy) : 0,
      timestamp: Date.now()
    };

    const pos = [this.currentUserLocation.lat, this.currentUserLocation.lng];
    const accMeters = this.currentUserLocation.accuracy;

    if (!this.userLocationMarker) {
      const icon = L.divIcon({
        className: 'custom-user-location-marker',
        html: `
          <div class="user-location-marker-wrapper">
            <div class="user-location-radar-ring"></div>
            <div class="user-location-pin" title="Tu Ubicación Actual">
              <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
                <circle cx="12" cy="12" r="7"></circle>
              </svg>
            </div>
            <div class="user-location-badge">📍 TÚ</div>
          </div>
        `,
        iconSize: [44, 44],
        iconAnchor: [22, 22]
      });

      this.userLocationMarker = L.marker(pos, {
        icon,
        zIndexOffset: 950
      });

      this.userLocationAccuracyCircle = L.circle(pos, {
        radius: Math.max(accMeters, 5),
        color: '#0284c7',
        weight: 1.5,
        opacity: 0.6,
        fillColor: '#38bdf8',
        fillOpacity: 0.12,
        dashArray: '4, 4'
      });

      this.userLocationLayer.addLayer(this.userLocationAccuracyCircle);
      this.userLocationLayer.addLayer(this.userLocationMarker);

      this.bindUserLocationPopupHandlers();
      this.updateUserLocationPopup();
    } else {
      this.userLocationMarker.setLatLng(pos);
      if (this.userLocationAccuracyCircle) {
        this.userLocationAccuracyCircle.setLatLng(pos);
        this.userLocationAccuracyCircle.setRadius(Math.max(accMeters, 5));
      }
      this.updateUserLocationPopup();
    }

    if (options.center) {
      this.centerOnUserLocation(options.zoom || 16);
    }
  }

  bindUserLocationPopupHandlers() {
    if (!this.userLocationMarker) return;
    this.userLocationMarker.bindPopup('', { className: 'custom-leaflet-popup' });
    this.userLocationMarker.on('popupopen', () => {
      const btnAsOrigin = document.getElementById('btn-popup-loc-as-origin');
      if (btnAsOrigin && this.onLocationAsOrigin) {
        btnAsOrigin.onclick = () => {
          this.userLocationMarker.closePopup();
          this.onLocationAsOrigin(this.currentUserLocation);
        };
      }

      const btnSave = document.getElementById('btn-popup-loc-save-target');
      if (btnSave && this.onSaveLocationAsTarget) {
        btnSave.onclick = () => {
          this.userLocationMarker.closePopup();
          this.onSaveLocationAsTarget(this.currentUserLocation);
        };
      }

      const btnCopy = document.getElementById('btn-popup-loc-copy');
      if (btnCopy && this.currentUserLocation) {
        btnCopy.onclick = () => {
          const text = `${this.currentUserLocation.lat.toFixed(6)}, ${this.currentUserLocation.lng.toFixed(6)}`;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text);
          }
          btnCopy.innerText = '✓ Copiado';
          setTimeout(() => { btnCopy.innerText = '📋 Copiar'; }, 2000);
        };
      }
    });
  }

  updateUserLocationPopup() {
    if (!this.userLocationMarker || !this.currentUserLocation) return;
    const { lat, lng, accuracy } = this.currentUserLocation;
    const accText = accuracy > 0 ? `±${accuracy.toFixed(0)}m` : 'Alta';

    const popupHtml = `
      <div class="user-location-popup-card">
        <div class="user-popup-header">
          <span class="user-popup-icon">📍</span>
          <strong class="user-popup-title">Tu Ubicación Actual</strong>
        </div>
        <div class="user-popup-coords font-mono">${lat.toFixed(6)}, ${lng.toFixed(6)}</div>
        <div class="user-accuracy-badge">
          <span class="pulse-dot-sm"></span> Precisión GPS: ${accText}
        </div>
        <div class="user-popup-actions">
          <button id="btn-popup-loc-as-origin" class="btn btn-xs btn-primary" title="Usar esta ubicación como origen">
            ➕ Como Origen
          </button>
          <button id="btn-popup-loc-save-target" class="btn btn-xs btn-outline" title="Guardar punto en la base de datos">
            💾 Guardar Punto
          </button>
          <button id="btn-popup-loc-copy" class="btn btn-xs btn-ghost" title="Copiar Coordenadas">
            📋 Copiar
          </button>
        </div>
      </div>
    `;

    const popup = this.userLocationMarker.getPopup();
    if (popup) {
      popup.setContent(popupHtml);
    } else {
      this.userLocationMarker.bindPopup(popupHtml, { className: 'custom-leaflet-popup' });
    }
  }

  getUserLocation() {
    return this.currentUserLocation;
  }

  centerOnUserLocation(zoom = 16) {
    if (!this.currentUserLocation) return false;
    this.map.flyTo([this.currentUserLocation.lat, this.currentUserLocation.lng], zoom, { duration: 0.85 });
    return true;
  }
}

window.MapController = MapController;
