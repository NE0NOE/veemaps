/**
 * VeeMaps - Main Application Bootstrap
 */

document.addEventListener('DOMContentLoaded', async () => {
  const markersManager = new MarkersManager();
  const solver = new TrilaterationSolver({
    tolerance: markersManager.settings.solverTolerance || 0.05,
    earthModel: markersManager.settings.earthModel || 'wgs84'
  });
  const offlineManager = new OfflineMapManager();

  if (window.AndroidBridge) {
    document.documentElement.classList.add('android-native');
  }

  if (markersManager.settings.theme) {
    document.documentElement.setAttribute('data-theme', markersManager.settings.theme);
  }

  let ui = null;

  const mapController = new MapController('map', {
    onOriginPlaced: (latlng) => {
      if (ui) ui.handleMapClick(latlng);
    },

    onOriginMoved: (id, newLat, newLng) => {
      markersManager.updateOrigin(id, { lat: newLat, lng: newLng });
      if (ui) {
        ui.refreshCalculations();
        ui.showToast('Origen reubicado y cálculo actualizado.', 'info');
      }
    },

    onOriginUpdated: (id, updates) => {
      markersManager.updateOrigin(id, updates);
      if (ui) {
        ui.refreshCalculations();
        ui.showToast('Distancia de origen actualizada.', 'success');
      }
    },

    onOriginDeleted: (id) => {
      markersManager.removeOrigin(id);
      if (ui) {
        ui.refreshCalculations();
        ui.showToast('Origen eliminado.', 'info');
      }
    },

    onOriginToggled: (id) => {
      const state = markersManager.toggleOrigin(id);
      if (ui) {
        ui.refreshCalculations();
        ui.showToast(state ? 'Origen activado' : 'Origen desactivado', 'info');
      }
    },

    onBoxSelected: (bounds) => {
      if (ui) {
        ui.customSelectedBounds = bounds;
        ui.modalOffline.classList.remove('hidden');
        ui.updateOfflineEstimate();
        ui.showToast('Área personalizada seleccionada.', 'success');
      }
    },

    onCandidateSelected: (candidatePoint, idx) => {
      if (ui) ui.selectCandidateTarget(candidatePoint, idx);
    },

    onCandidateAsOrigin: (candidatePoint, idx) => {
      if (ui) ui.handleCandidateAsOrigin(candidatePoint, idx);
    },

    onSaveCandidate: (candidatePoint, idx) => {
      if (ui) {
        ui.openCreateTargetModal({
          lat: candidatePoint.lat,
          lng: candidatePoint.lng,
          accuracyMeters: candidatePoint.gap || 0,
          notes: `Punto candidato ${idx !== undefined ? idx + 1 : ''} (2 orígenes)`
        });
      }
    },

    onSaveEstimatedTarget: (target) => {
      if (ui) ui.openCreateTargetModal(target);
    },

    onTargetAsOrigin: (target) => {
      if (ui) ui.handleTargetAsOrigin(target);
    },

    onDismissEstimatedTarget: () => {
      if (ui) ui.dismissEstimatedTarget();
    },

    onOpenTargetMedia: (targetId, mediaIdx) => {
      if (ui) ui.openSavedTargetMediaViewer(targetId, mediaIdx);
    }
  });

  mapController.init(offlineManager, markersManager.settings.baseLayer || 'osm');

  ui = new UIController(markersManager, solver, offlineManager, mapController);

  // Expose global app instance before async tasks
  window.GeoApp = {
    markersManager,
    solver,
    offlineManager,
    mapController,
    ui
  };

  // Migrate any legacy heavy base64 images out of localStorage into IndexedDB
  await ui.migrateLegacyMediaToIndexedDB();

  // Render initial state & apply persisted layer visibility
  ui.refreshCalculations();
  ui.renderSavedTargetsList();
  ui.updateBackupStatusUI();
  ui.updateOfflineStatusBadge();

  const initialBounds = mapController.getAllBounds(
    markersManager.origins,
    ui.currentCalculation && ui.currentCalculation.target ? ui.currentCalculation.target : null
  );
  if (initialBounds) {
    mapController.fitBounds(initialBounds);
  }

  // Register Service Worker for 100% Offline PWA Capability
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js')
        .then((reg) => {
          console.log('Service Worker registered with scope:', reg.scope);
        })
        .catch((err) => {
          console.warn('Service Worker registration failed:', err);
        });
    });
  }
});
