/**
 * VeeMaps - Floating Overlay Manager (Modo Superposición Flotante)
 * Handles native Android FloatingOverlayService bridge communications,
 * origin synchronization, and an in-app web floating simulator for desktop/browser testing.
 */
class OverlayManager {
  constructor() {
    this.isAndroid = typeof window.AndroidBridge !== 'undefined' && typeof window.AndroidBridge.startFloatingOverlay === 'function';
    this.simulatorActive = false;
    this.simulatorEl = null;
    this.processedEventIds = new Set();

    this.init();
  }

  get markersManager() {
    return window.GeoApp && window.GeoApp.markersManager ? window.GeoApp.markersManager : null;
  }

  get mapController() {
    return window.GeoApp && window.GeoApp.mapController ? window.GeoApp.mapController : null;
  }

  get ui() {
    return window.GeoApp && window.GeoApp.ui ? window.GeoApp.ui : null;
  }

  trackEventId(eventId) {
    if (!eventId) return true;
    if (this.processedEventIds.has(eventId)) return false;
    this.processedEventIds.add(eventId);
    if (this.processedEventIds.size > 100) {
      const first = this.processedEventIds.values().next().value;
      this.processedEventIds.delete(first);
    }
    return true;
  }

  init() {
    window.onOverlayEventReceived = (eventType, data) => {
      this.handleNativeOverlayEvent(eventType, data);
    };

    window.onOverlayPendingEventsSync = (events) => {
      this.handlePendingEventsSync(events);
    };

    // Check pending events once GeoApp is ready
    if (this.isAndroid && window.AndroidBridge.getPendingOverlayEvents) {
      const syncPending = () => {
        try {
          const raw = window.AndroidBridge.getPendingOverlayEvents();
          if (raw && raw !== '[]') {
            const events = JSON.parse(raw);
            this.handlePendingEventsSync(events);
          }
        } catch (e) {
          console.error('Error syncing initial overlay events:', e);
        }
      };

      if (this.markersManager) {
        syncPending();
      } else {
        setTimeout(syncPending, 300);
      }
    }

    this.setupUIBindings();
  }

  setupUIBindings() {
    const btnTop = document.getElementById('btn-floating-overlay');
    if (btnTop) {
      btnTop.addEventListener('click', () => this.toggleOverlay());
    }

    const btnSettings = document.getElementById('btn-start-overlay-service');
    if (btnSettings) {
      btnSettings.addEventListener('click', () => this.toggleOverlay());
    }
  }

  /**
   * Toggle overlay mode:
   * On Android, checks permission and launches Foreground Service.
   * In browser, toggles the interactive DOM floating bubble.
   */
  toggleOverlay() {
    if (this.isAndroid) {
      this.launchAndroidOverlay();
    } else {
      this.toggleWebSimulator();
    }
  }

  launchAndroidOverlay() {
    if (!window.AndroidBridge.hasOverlayPermission()) {
      if (this.ui) {
        this.ui.showToast('ℹ️ Concede el permiso de "Mostrar sobre otras aplicaciones" para activar la burbuja flotante.', 'info');
      }
      window.AndroidBridge.requestOverlayPermission();
      return;
    }

    const currentOriginsJson = JSON.stringify(this.markersManager ? this.markersManager.origins : []);
    const success = window.AndroidBridge.startFloatingOverlay(currentOriginsJson);

    if (success && this.ui) {
      this.ui.showToast('🚀 Superposición iniciada. La app se minimizará.', 'success');
    }
  }

  handleNativeOverlayEvent(eventType, data) {
    const mm = this.markersManager;
    if (!mm) return;

    const payload = typeof data === 'string' ? JSON.parse(data) : (data || {});
    if (!this.trackEventId(payload.eventId)) return;

    if (eventType === 'ADD_ORIGIN' && payload) {
      const dist = Number(payload.radius || payload.distance) || 500;
      mm.addOrigin({
        id: payload.id,
        label: payload.label || `Origen ${mm.origins.length + 1}`,
        lat: payload.lat,
        lng: payload.lng,
        distance: dist,
        unit: 'm'
      });
      this.refreshMapAndUI(`✓ Origen añadido (${dist} m)`);
    } else if (eventType === 'DELETE_LAST_ORIGIN') {
      if (mm.origins.length > 0) {
        const last = mm.origins[mm.origins.length - 1];
        mm.removeOrigin(last.id);
        this.refreshMapAndUI(`🗑️ Origen "${last.label || ''}" eliminado`);
      }
    } else if (eventType === 'MODIFY_LAST_ORIGIN' && payload) {
      if (mm.origins.length > 0) {
        const last = mm.origins[mm.origins.length - 1];
        const newDist = Number(payload.radius || payload.distance) || 500;
        mm.updateOrigin(last.id, { distance: newDist, unit: 'm' });
        this.refreshMapAndUI(`✏️ Radio actualizado a ${newDist} m`);
      }
    }
  }

  handlePendingEventsSync(events) {
    const mm = this.markersManager;
    if (!Array.isArray(events) || events.length === 0 || !mm) return;

    let changes = 0;
    events.forEach((evt) => {
      if (!evt || !this.trackEventId(evt.eventId)) return;

      if (evt.type === 'ADD_ORIGIN' && evt.origin) {
        const dist = Number(evt.origin.radius || evt.origin.distance) || 500;
        mm.addOrigin({
          id: evt.origin.id,
          label: evt.origin.label || `Origen ${mm.origins.length + 1}`,
          lat: evt.origin.lat,
          lng: evt.origin.lng,
          distance: dist,
          unit: 'm'
        });
        changes++;
      } else if (evt.type === 'DELETE_LAST_ORIGIN') {
        if (mm.origins.length > 0) {
          const last = mm.origins[mm.origins.length - 1];
          mm.removeOrigin(last.id);
          changes++;
        }
      } else if (evt.type === 'MODIFY_LAST_ORIGIN') {
        if (mm.origins.length > 0) {
          const last = mm.origins[mm.origins.length - 1];
          const newDist = Number(evt.radius || evt.distance) || 500;
          mm.updateOrigin(last.id, { distance: newDist, unit: 'm' });
          changes++;
        }
      }
    });

    if (changes > 0) {
      this.refreshMapAndUI(`🔄 Sincronizados ${changes} cambios de la superposición`);
    }
  }

  refreshMapAndUI(message) {
    if (this.ui) {
      this.ui.refreshCalculations();
      if (message) this.ui.showToast(message, 'success');
    }
  }

  // ==========================================
  // IN-APP BROWSER / DESKTOP SIMULATOR WIDGET
  // ==========================================

  toggleWebSimulator() {
    if (this.simulatorActive) {
      this.destroyWebSimulator();
    } else {
      this.createWebSimulator();
    }
  }

  createWebSimulator() {
    if (this.simulatorEl) return;
    this.simulatorActive = true;

    const wrapper = document.createElement('div');
    wrapper.id = 'web-overlay-bubble-container';
    wrapper.className = 'web-overlay-bubble-container';
    wrapper.innerHTML = `
      <div id="web-overlay-speed-dial" class="web-overlay-speed-dial" style="display: none;">
        <button id="web-overlay-btn-close" class="overlay-dial-btn dial-close" title="Cerrar Superposición">
          <span>Cerrar</span> <span class="dial-icon">✕</span>
        </button>
        <button id="web-overlay-btn-delete" class="overlay-dial-btn dial-delete" title="Eliminar Último Origen">
          <span>Eliminar Origen</span> <span class="dial-icon">🗑️</span>
        </button>
        <button id="web-overlay-btn-modify" class="overlay-dial-btn dial-modify" title="Modificar Origen">
          <span>Modificar Origen</span> <span class="dial-icon">✏️</span>
        </button>
      </div>

      <div id="web-overlay-quick-add" class="web-overlay-card" style="display: none;">
        <div class="overlay-card-title">📍 Añadir Origen Actual</div>
        <div class="overlay-card-subtitle">Radio de cobertura (metros):</div>
        <div class="overlay-input-row">
          <input type="number" id="web-overlay-radius" value="500" min="1" step="any" />
          <span class="unit">m</span>
        </div>
        <div class="overlay-chips-row">
          <button type="button" class="overlay-chip" data-val="100">100m</button>
          <button type="button" class="overlay-chip" data-val="500">500m</button>
          <button type="button" class="overlay-chip" data-val="1000">1km</button>
          <button type="button" class="overlay-chip" data-val="3000">3km</button>
        </div>
        <div class="overlay-actions-row">
          <button type="button" id="web-overlay-add-cancel" class="btn-text-ghost">Cancelar</button>
          <button type="button" id="web-overlay-add-save" class="btn-overlay-save">✓ Guardar</button>
        </div>
      </div>

      <div id="web-overlay-modify-card" class="web-overlay-card" style="display: none;">
        <div class="overlay-card-title" style="color: #f59e0b;">✏️ Modificar Último Origen</div>
        <div class="overlay-card-subtitle">Nuevo radio (metros):</div>
        <div class="overlay-input-row">
          <input type="number" id="web-overlay-modify-radius" value="500" min="1" step="any" />
          <span class="unit">m</span>
        </div>
        <div class="overlay-actions-row">
          <button type="button" id="web-overlay-modify-cancel" class="btn-text-ghost">Cancelar</button>
          <button type="button" id="web-overlay-modify-save" class="btn-overlay-save" style="background: #f59e0b;">Actualizar</button>
        </div>
      </div>

      <div id="web-overlay-bubble" class="web-overlay-bubble" title="Burbuja flotante (Arrastra / Clic / Mantén presionado)">
        <span class="bubble-icon">📍</span>
      </div>
    `;

    document.body.appendChild(wrapper);
    this.simulatorEl = wrapper;

    this.setupSimulatorInteractions(wrapper);
    if (this.ui) {
      this.ui.showToast('🪟 Burbuja flotante activada. Arrástrala, tócala o mantenla presionada.', 'info');
    }
  }

  setupSimulatorInteractions(wrapper) {
    const bubble = wrapper.querySelector('#web-overlay-bubble');
    const speedDial = wrapper.querySelector('#web-overlay-speed-dial');
    const quickAdd = wrapper.querySelector('#web-overlay-quick-add');
    const modifyCard = wrapper.querySelector('#web-overlay-modify-card');
    const inputRadius = wrapper.querySelector('#web-overlay-radius');
    const inputModifyRadius = wrapper.querySelector('#web-overlay-modify-radius');

    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let initialLeft = 20;
    let initialTop = 150;
    let pressTimer = null;
    let isLongPress = false;

    wrapper.style.left = `${initialLeft}px`;
    wrapper.style.top = `${initialTop}px`;

    const onPointerDown = (e) => {
      if (e.target.closest('.web-overlay-card') || e.target.closest('.web-overlay-speed-dial')) return;

      isDragging = false;
      isLongPress = false;
      startX = e.clientX || (e.touches && e.touches[0].clientX) || 0;
      startY = e.clientY || (e.touches && e.touches[0].clientY) || 0;

      const rect = wrapper.getBoundingClientRect();
      initialLeft = rect.left;
      initialTop = rect.top;

      pressTimer = setTimeout(() => {
        isLongPress = true;
        speedDial.style.display = speedDial.style.display === 'none' ? 'flex' : 'none';
        quickAdd.style.display = 'none';
        modifyCard.style.display = 'none';
        if (navigator.vibrate) navigator.vibrate(50);
      }, 450);

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    };

    const onPointerMove = (e) => {
      const clientX = e.clientX || (e.touches && e.touches[0].clientX) || 0;
      const clientY = e.clientY || (e.touches && e.touches[0].clientY) || 0;
      const dx = clientX - startX;
      const dy = clientY - startY;

      if (Math.hypot(dx, dy) > 8) {
        isDragging = true;
        clearTimeout(pressTimer);
        wrapper.style.left = `${Math.max(10, Math.min(window.innerWidth - 70, initialLeft + dx))}px`;
        wrapper.style.top = `${Math.max(10, Math.min(window.innerHeight - 70, initialTop + dy))}px`;
      }
    };

    const onPointerUp = () => {
      clearTimeout(pressTimer);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      if (!isDragging && !isLongPress) {
        if (speedDial.style.display === 'flex') {
          speedDial.style.display = 'none';
        } else if (modifyCard.style.display === 'block') {
          modifyCard.style.display = 'none';
        } else {
          quickAdd.style.display = quickAdd.style.display === 'none' ? 'block' : 'none';
        }
      }
    };

    bubble.addEventListener('pointerdown', onPointerDown);

    wrapper.querySelectorAll('.overlay-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        inputRadius.value = chip.dataset.val;
      });
    });

    wrapper.querySelector('#web-overlay-add-save').addEventListener('click', () => {
      const radiusMeters = parseFloat(inputRadius.value);
      if (isNaN(radiusMeters) || radiusMeters <= 0) {
        if (this.ui) this.ui.showToast('Ingresa un radio válido mayor a 0.', 'error');
        return;
      }

      let lat = 12.1364;
      let lng = -86.2514;
      const mc = this.mapController;
      if (mc) {
        const userLoc = mc.getUserLocation ? mc.getUserLocation() : null;
        if (userLoc) {
          lat = userLoc.lat;
          lng = userLoc.lng;
        } else if (mc.map) {
          const center = mc.getCenter();
          lat = center.lat;
          lng = center.lng;
        }
      }

      const mm = this.markersManager;
      if (mm) {
        mm.addOrigin({
          label: `Origen ${mm.origins.length + 1} (Flotante)`,
          lat,
          lng,
          distance: radiusMeters,
          unit: 'm'
        });
        this.refreshMapAndUI(`✓ Origen añadido con radio ${radiusMeters} m`);
      }

      quickAdd.style.display = 'none';
    });

    wrapper.querySelector('#web-overlay-add-cancel').addEventListener('click', () => {
      quickAdd.style.display = 'none';
    });

    wrapper.querySelector('#web-overlay-btn-close').addEventListener('click', () => {
      this.destroyWebSimulator();
    });

    wrapper.querySelector('#web-overlay-btn-delete').addEventListener('click', () => {
      speedDial.style.display = 'none';
      const mm = this.markersManager;
      if (mm && mm.origins.length > 0) {
        const last = mm.origins[mm.origins.length - 1];
        mm.removeOrigin(last.id);
        this.refreshMapAndUI(`🗑️ Origen "${last.label}" eliminado`);
      } else if (this.ui) {
        this.ui.showToast('⚠️ No hay orígenes para eliminar', 'warning');
      }
    });

    wrapper.querySelector('#web-overlay-btn-modify').addEventListener('click', () => {
      speedDial.style.display = 'none';
      const mm = this.markersManager;
      if (!mm || mm.origins.length === 0) {
        if (this.ui) this.ui.showToast('⚠️ No hay orígenes para modificar', 'warning');
        return;
      }
      const last = mm.origins[mm.origins.length - 1];
      inputModifyRadius.value = Math.round(last.distance || 500);
      modifyCard.style.display = 'block';
    });

    wrapper.querySelector('#web-overlay-modify-save').addEventListener('click', () => {
      const newRadius = parseFloat(inputModifyRadius.value);
      if (isNaN(newRadius) || newRadius <= 0) {
        if (this.ui) this.ui.showToast('Ingresa un radio válido mayor a 0.', 'error');
        return;
      }
      const mm = this.markersManager;
      if (mm && mm.origins.length > 0) {
        const last = mm.origins[mm.origins.length - 1];
        mm.updateOrigin(last.id, { distance: newRadius, unit: 'm' });
        this.refreshMapAndUI(`✏️ Radio actualizado a ${newRadius} m`);
      }
      modifyCard.style.display = 'none';
    });

    wrapper.querySelector('#web-overlay-modify-cancel').addEventListener('click', () => {
      modifyCard.style.display = 'none';
    });
  }

  destroyWebSimulator() {
    if (this.simulatorEl && this.simulatorEl.parentNode) {
      this.simulatorEl.parentNode.removeChild(this.simulatorEl);
    }
    this.simulatorEl = null;
    this.simulatorActive = false;
    if (this.ui) {
      this.ui.showToast('Superposición cerrada.', 'info');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.overlayManager = new OverlayManager();
});
