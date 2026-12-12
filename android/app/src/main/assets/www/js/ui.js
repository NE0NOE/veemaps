/**
 * VeeMaps - UI & Interaction Controller
 * Streamlined controls, placement mode, telemetry HUD, IndexedDB media compression,
 * target database, comparison engine, and Visual Backup & Export Center.
 */

class UIController {
  constructor(markersManager, solver, offlineManager, mapController) {
    this.markersManager = markersManager;
    this.solver = solver;
    this.offlineManager = offlineManager;
    this.mapController = mapController;

    this.currentCalculation = null;
    this.selectedCandidateTarget = null;
    this.selectedZonePreset = 'managua-core';
    this.customSelectedBounds = null;
    this.pendingImportAnalysis = null;

    // Comparison Mode
    this.isCompareMode = false;

    // Modal state for saving/editing
    this.editingTargetId = null;
    this.selectedTargetColor = this.markersManager.presetColors[0].hex;
    this.currentModalMediaList = []; // [{ id, name, type, size, dataUrl, thumbUrl }]
    this.pendingLocationCallbacks = [];

    this.initDOMReferences();
    if (window.innerWidth <= 860 && this.sidebar) {
      this.sidebar.classList.remove('open');
      this.sidebar.classList.add('closed');
    }
    this.restoreSettingsToDOM();
    this.attachEventListeners();
    this.renderOriginsList();
    this.renderSavedTargetsList();
    this.updateStoredPacksList();
    this.updateOfflineEstimate();
    this.updateBackupStatusUI();
    this.updateOfflineStatusBadge();
    this.initLocationTracking();
  }

  escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  }

  initDOMReferences() {
    // Top Bar
    this.appStatusBadge = document.getElementById('app-status-badge');
    this.btnOpenBackups = document.getElementById('btn-open-backups');
    this.backupStatusDot = document.getElementById('backup-status-dot');
    this.btnOpenOffline = document.getElementById('btn-open-offline');
    this.offlineBadge = document.getElementById('offline-badge');
    this.btnToggleTheme = document.getElementById('btn-toggle-theme');
    this.btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
    this.panelCounterBadge = document.getElementById('panel-counter-badge');
    this.sidebar = document.getElementById('sidebar');
    this.sidebarBackdrop = document.getElementById('sidebar-backdrop');
    this.btnCloseSidebar = document.getElementById('btn-close-sidebar');

    // Grouped Map Control Rail & Placement Banner
    this.btnMapZoomIn = document.getElementById('btn-map-zoom-in');
    this.btnMapZoomOut = document.getElementById('btn-map-zoom-out');
    this.btnGPS = document.getElementById('btn-gps');
    this.btnFitBounds = document.getElementById('btn-fit-bounds');
    this.btnCustomCoords = document.getElementById('btn-custom-coords');
    this.btnMapLayersMenu = document.getElementById('btn-map-layers-menu');
    this.layersMenuPopup = document.getElementById('layers-menu-popup');
    this.checkVisCircles = document.getElementById('check-vis-circles');
    this.checkVisOrigins = document.getElementById('check-vis-origins');
    this.checkVisResiduals = document.getElementById('check-vis-residuals');
    this.checkVisTargets = document.getElementById('check-vis-targets');
    this.checkVisUserLocation = document.getElementById('check-vis-user-location');
    this.placementModeBanner = document.getElementById('placement-mode-banner');
    this.btnCancelPlacementBanner = document.getElementById('btn-cancel-placement-banner');

    // Floating Persistent Location Pill
    this.floatingUserLocationChip = document.getElementById('floating-user-location-chip');
    this.userLocationChipText = document.getElementById('user-location-chip-text');
    this.userLocationPulseDot = document.getElementById('user-location-pulse-dot');

    // Floating Dynamic HUD
    this.unifiedHudCard = document.getElementById('unified-hud-card');
    this.btnAddOriginMode = document.getElementById('btn-add-origin-mode');
    this.btnAddOriginText = document.getElementById('btn-add-origin-text');
    this.statusDot = document.getElementById('status-dot');
    this.solverStatusTitle = document.getElementById('solver-status-title');
    this.btnQuickNew = document.getElementById('btn-quick-new');
    this.btnMinimizeHUD = document.getElementById('btn-minimize-hud');
    this.telemetryBody = document.getElementById('telemetry-body');
    this.solverMessage = document.getElementById('solver-message');
    this.targetCandidatesBox = document.getElementById('target-candidates-box');
    this.gdopRecommendationHint = document.getElementById('gdop-recommendation-hint');
    this.candidatesList = document.getElementById('candidates-list');
    this.targetCoordsBox = document.getElementById('target-coordinates-box');
    this.targetCoordsText = document.getElementById('target-coords-text');
    this.targetAccuracyBadge = document.getElementById('target-accuracy-badge');
    this.targetMethodBadge = document.getElementById('target-method-badge');
    this.btnTargetAsOrigin = document.getElementById('btn-target-as-origin');
    this.btnSaveAsTarget = document.getElementById('btn-save-as-target');
    this.btnCopyCoords = document.getElementById('btn-copy-coords');
    this.btnCenterTarget = document.getElementById('btn-center-target');

    // Sidebar Tabs
    this.tabButtons = document.querySelectorAll('.tab-btn');
    this.tabContents = document.querySelectorAll('.tab-content');
    this.originCountEl = document.getElementById('origin-count');
    this.savedCountEl = document.getElementById('saved-count');

    // Origins Tab
    this.btnToggleManualForm = document.getElementById('btn-toggle-manual-form');
    this.btnClearAllOrigins = document.getElementById('btn-clear-all-origins');
    this.manualOriginCard = document.getElementById('manual-origin-card');
    this.btnCancelManualForm = document.getElementById('btn-cancel-manual-form');
    this.btnSubmitManualOrigin = document.getElementById('btn-submit-manual-origin');
    this.manualInputLabel = document.getElementById('manual-input-label');
    this.manualInputDist = document.getElementById('manual-input-dist');
    this.manualSelectUnit = document.getElementById('manual-select-unit');
    this.manualInputLat = document.getElementById('manual-input-lat');
    this.manualInputLng = document.getElementById('manual-input-lng');
    this.originsList = document.getElementById('origins-list');
    this.originsHelperText = document.getElementById('origins-helper-text');

    // Saved Targets Tab & Comparison
    this.btnToggleCompareMode = document.getElementById('btn-toggle-compare-mode');
    this.btnToggleAllTargetsVis = document.getElementById('btn-toggle-all-targets-vis');
    this.databaseCountHelper = document.getElementById('database-count-helper');
    this.comparisonCard = document.getElementById('comparison-card');
    this.comparisonBody = document.getElementById('comparison-body');
    this.btnCloseComparison = document.getElementById('btn-close-comparison');
    this.inputSearchSaved = document.getElementById('input-search-saved');
    this.savedColorFilters = document.getElementById('saved-color-filters');
    this.savedMarkersList = document.getElementById('saved-markers-list');
    this.btnOpenBackupsSaved = document.getElementById('btn-open-backups-saved');

    // Settings Tab
    this.selectEarthModel = document.getElementById('select-earth-model');
    this.inputSolverTolerance = document.getElementById('input-solver-tolerance');
    this.checkShowIntersections = document.getElementById('check-show-intersections');
    this.checkShowResiduals = document.getElementById('check-show-residuals');
    this.checkShowCircleFill = document.getElementById('check-show-circle-fill');
    this.settingsBackupSummary = document.getElementById('settings-backup-summary');
    this.btnOpenBackupsSettings = document.getElementById('btn-open-backups-settings');
    this.btnResetAllData = document.getElementById('btn-reset-all-data');

    // Backup Center Modal
    this.modalBackups = document.getElementById('modal-backups');
    this.btnCloseBackupsModal = document.getElementById('btn-close-backups-modal');
    this.btnCloseBackupsFooter = document.getElementById('btn-close-backups-footer');
    this.backupStatusBanner = document.getElementById('backup-status-banner');
    this.backupBannerIcon = document.getElementById('backup-banner-icon');
    this.backupBannerTitle = document.getElementById('backup-banner-title');
    this.backupBannerSubtitle = document.getElementById('backup-banner-subtitle');
    this.bkpStatTargets = document.getElementById('bkp-stat-targets');
    this.bkpStatOrigins = document.getElementById('bkp-stat-origins');
    this.bkpStatPresets = document.getElementById('bkp-stat-presets');
    this.bkpStatMedia = document.getElementById('bkp-stat-media');
    this.checkBackupIncludeMedia = document.getElementById('check-backup-include-media');
    this.btnExportJSON = document.getElementById('btn-export-json');
    this.btnExportGeoJSON = document.getElementById('btn-export-geojson');
    this.btnExportKML = document.getElementById('btn-export-kml');
    this.btnExportGPX = document.getElementById('btn-export-gpx');
    this.btnImportJSONTrigger = document.getElementById('btn-import-json-trigger');
    this.inputImportFile = document.getElementById('input-import-file');
    this.importPreviewCard = document.getElementById('import-preview-card');
    this.importPreviewFormat = document.getElementById('import-preview-format');
    this.importPreviewStats = document.getElementById('import-preview-stats');
    this.importPreviewSamples = document.getElementById('import-preview-samples');
    this.btnCancelImportPreview = document.getElementById('btn-cancel-import-preview');
    this.btnConfirmImportApply = document.getElementById('btn-confirm-import-apply');
    this.backupHistoryList = document.getElementById('backup-history-list');

    // Offline Modal
    this.modalOffline = document.getElementById('modal-offline');
    this.btnCloseOfflineModal = document.getElementById('btn-close-offline-modal');
    this.presetCards = document.querySelectorAll('.preset-card');
    this.selectZoomMin = document.getElementById('select-zoom-min');
    this.selectZoomMax = document.getElementById('select-zoom-max');
    this.estimateTileCount = document.getElementById('estimate-tile-count');
    this.estimateStorageSize = document.getElementById('estimate-storage-size');
    this.currentCachedCount = document.getElementById('current-cached-count');
    this.downloadProgressWrap = document.getElementById('download-progress-wrap');
    this.downloadProgressStatus = document.getElementById('download-progress-status');
    this.downloadProgressPercent = document.getElementById('download-progress-percent');
    this.downloadProgressFill = document.getElementById('download-progress-fill');
    this.btnStartDownload = document.getElementById('btn-start-download');
    this.btnCancelDownload = document.getElementById('btn-cancel-download');
    this.btnClearTileCache = document.getElementById('btn-clear-tile-cache');
    this.storedPacksList = document.getElementById('stored-packs-list');

    // Save / Edit Target Modal
    this.modalSaveTarget = document.getElementById('modal-save-target');
    this.modalTargetTitle = document.getElementById('modal-target-title');
    this.targetEditIdInput = document.getElementById('target-edit-id');
    this.btnCloseSaveTargetModal = document.getElementById('btn-close-save-target-modal');
    this.btnCancelSaveTarget = document.getElementById('btn-cancel-save-target');
    this.btnConfirmSaveTarget = document.getElementById('btn-confirm-save-target');
    this.btnDeleteFromModal = document.getElementById('btn-delete-from-modal');
    this.targetNameInput = document.getElementById('target-name-input');
    this.targetCategoryInput = document.getElementById('target-category-input');
    this.targetColorSwatches = document.querySelectorAll('.swatch-btn');
    this.btnToggleCustomColor = document.getElementById('btn-toggle-custom-color');
    this.customColorWrap = document.getElementById('custom-color-wrap');
    this.targetColorInput = document.getElementById('target-color-input');
    this.targetModalAccuracy = document.getElementById('target-modal-accuracy');
    this.targetModalLat = document.getElementById('target-modal-lat');
    this.targetModalLng = document.getElementById('target-modal-lng');
    this.targetDescInput = document.getElementById('target-desc-input');
    this.targetMediaInput = document.getElementById('target-media-input');
    this.targetMediaPreviewContainer = document.getElementById('target-media-preview-container');
    this.btnPasteMedia = document.getElementById('btn-paste-media');

    // Edit Origin Distance/Unit Modal
    this.modalEditOrigin = document.getElementById('modal-edit-origin');
    this.editOriginId = document.getElementById('edit-origin-id');
    this.editOriginLabel = document.getElementById('edit-origin-label');
    this.editOriginDist = document.getElementById('edit-origin-dist');
    this.editOriginUnit = document.getElementById('edit-origin-unit');
    this.editOriginCoordsPreview = document.getElementById('edit-origin-coords-preview');
    this.btnCloseEditOriginModal = document.getElementById('btn-close-edit-origin-modal');
    this.btnCancelEditOrigin = document.getElementById('btn-cancel-edit-origin');
    this.btnConfirmEditOrigin = document.getElementById('btn-confirm-edit-origin');

    // Double Delete Safety Confirmation Modal
    this.modalDeleteConfirm = document.getElementById('modal-delete-confirm');
    this.deleteStep1 = document.getElementById('delete-step-1');
    this.deleteStep2 = document.getElementById('delete-step-2');
    this.deleteFooterStep1 = document.getElementById('delete-footer-step1');
    this.deleteFooterStep2 = document.getElementById('delete-footer-step2');
    this.deleteTargetNameStep1 = document.getElementById('delete-target-name-step1');
    this.deleteTargetNameStep2 = document.getElementById('delete-target-name-step2');
    this.deleteTargetCoords = document.getElementById('delete-target-coords');
    this.deleteTargetMediaCount = document.getElementById('delete-target-media-count');
    this.deleteTargetDate = document.getElementById('delete-target-date');
    this.btnCloseDeleteModal = document.getElementById('btn-close-delete-modal');
    this.btnCancelDeleteStep1 = document.getElementById('btn-cancel-delete-step1');
    this.btnProceedDeleteStep2 = document.getElementById('btn-proceed-delete-step2');
    this.btnBackDeleteStep1 = document.getElementById('btn-back-delete-step1');
    this.btnFinalConfirmDelete = document.getElementById('btn-final-confirm-delete');
    this.pendingDeleteTargetId = null;

    // Preset Origins & GPS Origin elements
    this.btnOriginFromGPS = document.getElementById('btn-origin-from-gps');
    this.btnPresetOrigins = document.getElementById('btn-preset-origins');
    this.modalPresetOrigins = document.getElementById('modal-preset-origins');
    this.btnClosePresetOriginsModal = document.getElementById('btn-close-preset-origins-modal');
    this.btnClosePresetOriginsFooter = document.getElementById('btn-close-preset-origins-footer');
    this.presetOriginsList = document.getElementById('preset-origins-list');
    this.btnPresetUseGPS = document.getElementById('btn-preset-use-gps');
    this.inputNewPresetName = document.getElementById('input-new-preset-name');
    this.inputNewPresetLat = document.getElementById('input-new-preset-lat');
    this.inputNewPresetLng = document.getElementById('input-new-preset-lng');
    this.inputNewPresetDist = document.getElementById('input-new-preset-dist');
    this.selectNewPresetUnit = document.getElementById('select-new-preset-unit');
    this.btnSaveNewPreset = document.getElementById('btn-save-new-preset');

    // Custom Coords Modal
    this.modalCustomCoords = document.getElementById('modal-custom-coords');
    this.btnCloseCoordsModal = document.getElementById('btn-close-coords-modal');
    this.btnCancelJump = document.getElementById('btn-cancel-jump');
    this.btnConfirmJump = document.getElementById('btn-confirm-jump');
    this.inputJumpLat = document.getElementById('input-jump-lat');
    this.inputJumpLng = document.getElementById('input-jump-lng');

    // Fullscreen Image Viewer (Lightbox)
    this.modalImageViewer = document.getElementById('modal-image-viewer');
    this.imageViewerImg = document.getElementById('image-viewer-img');
    this.imageViewerTitle = document.getElementById('image-viewer-title');
    this.imageViewerCounter = document.getElementById('image-viewer-counter');
    this.imageViewerThumbs = document.getElementById('image-viewer-thumbs');
    this.imageViewerContent = document.getElementById('image-viewer-content');
    this.btnPrevImage = document.getElementById('btn-prev-image');
    this.btnNextImage = document.getElementById('btn-next-image');
    this.btnCloseImageViewer = document.getElementById('btn-close-image-viewer');
    this.activeGallery = null;
    this.touchStartX = 0;
    this.touchEndX = 0;

    // Toast Container
    this.toastContainer = document.getElementById('toast-container');
  }

  restoreSettingsToDOM() {
    const s = this.markersManager.settings;
    if (!s) return;

    if (this.selectEarthModel && s.earthModel) {
      this.selectEarthModel.value = s.earthModel;
      this.solver.setEarthModel(s.earthModel);
    }
    if (this.inputSolverTolerance && s.solverTolerance !== undefined) {
      this.inputSolverTolerance.value = s.solverTolerance;
      this.solver.tolerance = s.solverTolerance;
    }
    if (this.checkShowIntersections) {
      this.checkShowIntersections.checked = s.showIntersections !== false;
    }
    if (this.checkShowResiduals) {
      this.checkShowResiduals.checked = s.showResiduals !== false;
      if (this.checkVisResiduals) this.checkVisResiduals.checked = s.showResiduals !== false;
    }
    if (this.checkShowCircleFill) {
      this.checkShowCircleFill.checked = s.showCircleFill !== false;
    }

    const showCircles = s.showCircles !== false;
    const showOrigins = s.showOrigins !== false;
    const showTargets = s.showSavedTargets !== false;
    const showUserLoc = s.showUserLocation !== false;
    const showResiduals = s.showResiduals !== false;

    if (this.checkVisCircles) this.checkVisCircles.checked = showCircles;
    if (this.checkVisOrigins) this.checkVisOrigins.checked = showOrigins;
    if (this.checkVisTargets) this.checkVisTargets.checked = showTargets;
    if (this.checkVisUserLocation) this.checkVisUserLocation.checked = showUserLoc;
    if (this.checkVisResiduals) this.checkVisResiduals.checked = showResiduals;

    // Apply persisted visibility to Leaflet layers immediately
    this.mapController.setLayerVisibility('circles', showCircles);
    this.mapController.setLayerVisibility('origins', showOrigins);
    this.mapController.setLayerVisibility('savedTargets', showTargets);
    this.mapController.setLayerVisibility('userLocation', showUserLoc);
    this.mapController.setLayerVisibility('residuals', showResiduals);
    if (this.floatingUserLocationChip) {
      this.floatingUserLocationChip.style.display = showUserLoc ? 'flex' : 'none';
    }

    // Active base layer button highlight
    const activeBase = s.baseLayer || 'osm';
    document.querySelectorAll('.layer-choice').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-layer-key') === activeBase);
    });
  }

  attachEventListeners() {
    // Network status live badge
    document.addEventListener('network:status', () => this.updateOfflineStatusBadge());

    // Top Bar actions
    if (this.btnOpenBackups) {
      this.btnOpenBackups.addEventListener('click', () => this.openBackupCenter());
    }
    if (this.btnOpenBackupsSaved) {
      this.btnOpenBackupsSaved.addEventListener('click', () => this.openBackupCenter());
    }
    if (this.btnOpenBackupsSettings) {
      this.btnOpenBackupsSettings.addEventListener('click', () => this.openBackupCenter());
    }

    if (this.btnOpenOffline) {
      this.btnOpenOffline.addEventListener('click', () => {
        if (this.modalOffline) {
          this.modalOffline.classList.remove('hidden');
          this.updateOfflineEstimate();
          this.updateStoredPacksList();
        }
      });
    }
    if (this.btnCloseOfflineModal) {
      this.btnCloseOfflineModal.addEventListener('click', () => {
        if (this.modalOffline) this.modalOffline.classList.add('hidden');
      });
    }

    if (this.btnToggleTheme) {
      this.btnToggleTheme.addEventListener('click', () => {
        const html = document.documentElement;
        const newTheme = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        html.setAttribute('data-theme', newTheme);
        this.markersManager.settings.theme = newTheme;
        this.markersManager.saveToStorage();
        this.mapController.updateDarkTileFilter();
      });
    }

    // Sidebar Toggle
    if (this.btnToggleSidebar) {
      this.btnToggleSidebar.addEventListener('click', () => this.toggleSidebar());
    }
    if (this.btnCloseSidebar) {
      this.btnCloseSidebar.addEventListener('click', () => this.toggleSidebar(true));
    }
    if (this.sidebarBackdrop) {
      this.sidebarBackdrop.addEventListener('click', () => this.toggleSidebar(true));
    }

    // Priority Escape Handler
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (this.modalImageViewer && !this.modalImageViewer.classList.contains('hidden')) {
        this.closeImageViewer();
        return;
      }
      const openModals = [
        this.modalDeleteConfirm,
        this.modalEditOrigin,
        this.modalSaveTarget,
        this.modalBackups,
        this.modalOffline,
        this.modalPresetOrigins,
        this.modalCustomCoords
      ];
      for (const m of openModals) {
        if (m && !m.classList.contains('hidden')) {
          m.classList.add('hidden');
          return;
        }
      }
      if (this.mapController.isAddingOriginMode) {
        this.setPlacementMode(false);
        return;
      }
      if (window.innerWidth <= 860 && this.sidebar && this.sidebar.classList.contains('open')) {
        this.toggleSidebar(true);
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 860 && this.sidebarBackdrop) {
        this.sidebarBackdrop.classList.remove('active');
      }
    });

    // Map Tool Rail controls
    if (this.btnMapZoomIn) this.btnMapZoomIn.addEventListener('click', () => this.mapController.zoomIn());
    if (this.btnMapZoomOut) this.btnMapZoomOut.addEventListener('click', () => this.mapController.zoomOut());

    if (this.btnGPS) {
      this.btnGPS.addEventListener('click', () => this.recenterOnUserLocation(true));
    }
    if (this.floatingUserLocationChip) {
      this.floatingUserLocationChip.addEventListener('click', () => this.recenterOnUserLocation(true));
    }

    if (this.btnFitBounds) {
      this.btnFitBounds.addEventListener('click', () => {
        const target = this.currentCalculation && this.currentCalculation.target
          ? this.currentCalculation.target
          : null;
        const bounds = this.mapController.getAllBounds(this.markersManager.origins, target);
        if (bounds) {
          this.mapController.fitBounds(bounds);
        } else {
          this.showToast('Agrega orígenes para ajustar la vista.', 'info');
        }
      });
    }

    // Custom Coordinates Jump
    if (this.btnCustomCoords) {
      this.btnCustomCoords.addEventListener('click', () => {
        if (this.modalCustomCoords) {
          this.modalCustomCoords.classList.remove('hidden');
          setTimeout(() => this.inputJumpLat && this.inputJumpLat.focus(), 50);
        }
      });
    }
    if (this.btnCloseCoordsModal) this.btnCloseCoordsModal.addEventListener('click', () => this.modalCustomCoords.classList.add('hidden'));
    if (this.btnCancelJump) this.btnCancelJump.addEventListener('click', () => this.modalCustomCoords.classList.add('hidden'));
    if (this.btnConfirmJump) {
      this.btnConfirmJump.addEventListener('click', () => {
        const lat = parseFloat(this.inputJumpLat.value);
        const lng = parseFloat(this.inputJumpLng.value);
        if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
          this.showToast('Introduce coordenadas válidas (Lat -90..90, Lng -180..180).', 'error');
          return;
        }
        this.mapController.setView(lat, lng, 15);
        this.modalCustomCoords.classList.add('hidden');
        this.showToast(`Centrado en [${lat.toFixed(4)}, ${lng.toFixed(4)}]`, 'info');
      });
    }

    // Map Layers Dropdown
    if (this.btnMapLayersMenu) {
      this.btnMapLayersMenu.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.btnMapLayersMenu.parentElement) {
          this.btnMapLayersMenu.parentElement.classList.toggle('open');
        }
      });
    }

    document.addEventListener('click', (e) => {
      if (this.btnMapLayersMenu && !this.btnMapLayersMenu.contains(e.target) && this.layersMenuPopup && !this.layersMenuPopup.contains(e.target)) {
        if (this.btnMapLayersMenu.parentElement) {
          this.btnMapLayersMenu.parentElement.classList.remove('open');
        }
      }
    });

    document.querySelectorAll('.layer-choice').forEach((btn) => {
      btn.addEventListener('click', () => {
        const layerKey = btn.getAttribute('data-layer-key');
        const name = this.mapController.setBaseLayer(layerKey);
        this.markersManager.settings.baseLayer = layerKey;
        this.markersManager.saveToStorage();
        document.querySelectorAll('.layer-choice').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (this.btnMapLayersMenu && this.btnMapLayersMenu.parentElement) {
          this.btnMapLayersMenu.parentElement.classList.remove('open');
        }
        this.showToast(`Capa de mapa: ${name}`, 'info');
      });
    });

    // Layer Visibility Checkboxes
    if (this.checkVisCircles) {
      this.checkVisCircles.addEventListener('change', (e) => {
        const show = e.target.checked;
        this.markersManager.settings.showCircles = show;
        this.markersManager.saveToStorage();
        this.mapController.setLayerVisibility('circles', show);
      });
    }
    if (this.checkVisOrigins) {
      this.checkVisOrigins.addEventListener('change', (e) => {
        const show = e.target.checked;
        this.markersManager.settings.showOrigins = show;
        this.markersManager.saveToStorage();
        this.mapController.setLayerVisibility('origins', show);
      });
    }
    if (this.checkVisResiduals) {
      this.checkVisResiduals.addEventListener('change', (e) => {
        const show = e.target.checked;
        this.markersManager.settings.showResiduals = show;
        if (this.checkShowResiduals) this.checkShowResiduals.checked = show;
        this.markersManager.saveToStorage();
        this.mapController.setLayerVisibility('residuals', show);
        this.refreshCalculations();
      });
    }
    if (this.checkVisTargets) {
      this.checkVisTargets.addEventListener('change', (e) => {
        const show = e.target.checked;
        this.markersManager.settings.showSavedTargets = show;
        this.markersManager.saveToStorage();
        this.mapController.setLayerVisibility('savedTargets', show);
      });
    }
    if (this.checkVisUserLocation) {
      this.checkVisUserLocation.addEventListener('change', (e) => {
        const show = e.target.checked;
        this.markersManager.settings.showUserLocation = show;
        this.markersManager.saveToStorage();
        this.mapController.setLayerVisibility('userLocation', show);
        if (this.floatingUserLocationChip) {
          this.floatingUserLocationChip.style.display = show ? 'flex' : 'none';
        }
      });
    }

    // HUD - Explicit Origin Placement Mode
    if (this.btnAddOriginMode) {
      this.btnAddOriginMode.addEventListener('click', () => {
        this.setPlacementMode(!this.mapController.isAddingOriginMode);
      });
    }
    if (this.btnCancelPlacementBanner) {
      this.btnCancelPlacementBanner.addEventListener('click', () => this.setPlacementMode(false));
    }

    // HUD - Single Clean Clear Session listener (fixed duplicate!)
    if (this.btnQuickNew) {
      this.btnQuickNew.addEventListener('click', () => {
        if (this.markersManager.origins.length === 0) {
          this.setPlacementMode(true);
          this.showToast('Toca el mapa para situar tu primer origen.', 'info');
          return;
        }
        if (confirm('🔄 ¿Limpiar todos los orígenes de la medición actual?\n\nℹ️ Tus puntos guardados en la base de datos permanecerán intactos.')) {
          this.markersManager.clearOrigins();
          this.setPlacementMode(false);
          this.refreshCalculations();
          this.showToast('Sesión de medición limpiada.', 'success');
        }
      });
    }

    // HUD - Minimize Toggle
    if (this.btnMinimizeHUD) {
      this.btnMinimizeHUD.addEventListener('click', () => {
        if (this.telemetryBody) {
          this.telemetryBody.classList.toggle('collapsed');
          this.btnMinimizeHUD.innerText = this.telemetryBody.classList.contains('collapsed') ? '▲' : '▼';
        }
      });
    }

    // HUD - Target Actions
    if (this.btnTargetAsOrigin) {
      this.btnTargetAsOrigin.addEventListener('click', () => {
        if (this.currentCalculation && this.currentCalculation.target) {
          this.handleTargetAsOrigin(this.currentCalculation.target);
        }
      });
    }
    if (this.btnSaveAsTarget) {
      this.btnSaveAsTarget.addEventListener('click', () => {
        if (this.currentCalculation && this.currentCalculation.target) {
          this.openCreateTargetModal(this.currentCalculation.target);
        }
      });
    }
    if (this.btnCopyCoords) {
      this.btnCopyCoords.addEventListener('click', () => {
        if (this.currentCalculation && this.currentCalculation.target) {
          const t = this.currentCalculation.target;
          const text = `${t.lat.toFixed(6)}, ${t.lng.toFixed(6)}`;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text);
          }
          this.showToast(`Coordenadas copiadas: ${text}`, 'success');
        }
      });
    }
    if (this.btnCenterTarget) {
      this.btnCenterTarget.addEventListener('click', () => {
        if (this.currentCalculation && this.currentCalculation.target) {
          const t = this.currentCalculation.target;
          this.mapController.setView(t.lat, t.lng, 15);
        }
      });
    }

    // Delegated click handlers for dynamic lists (XSS/quote safe!)
    if (this.candidatesList) {
      this.candidatesList.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const idx = parseInt(btn.getAttribute('data-idx'), 10);
        const action = btn.getAttribute('data-action');
        if (action === 'cand-origin') this.quickCandidateAsOrigin(idx);
        else if (action === 'cand-save') this.quickSaveCandidate(idx);
        else if (action === 'cand-center') this.quickCenterCandidate(idx);
      });
    }

    if (this.originsList) {
      this.originsList.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        e.stopPropagation();
        const id = btn.getAttribute('data-id');
        const action = btn.getAttribute('data-action');
        if (action === 'pan-origin') this.panToOrigin(id);
        else if (action === 'edit-origin') this.openEditOriginModal(id);
        else if (action === 'preset-origin') this.handleSaveCurrentOriginAsPreset(id);
        else if (action === 'toggle-origin') this.toggleOriginState(id);
        else if (action === 'move-up') this.moveOriginItem(id, -1);
        else if (action === 'move-down') this.moveOriginItem(id, 1);
        else if (action === 'del-origin') this.deleteOriginItem(id);
      });
    }

    if (this.savedMarkersList) {
      this.savedMarkersList.addEventListener('click', (e) => {
        const el = e.target.closest('[data-action]');
        if (!el) return;
        e.stopPropagation();
        const id = el.getAttribute('data-id');
        const action = el.getAttribute('data-action');
        if (action === 'pan-target') this.panToSavedTarget(id);
        else if (action === 'toggle-compare') this.toggleTargetCompare(id);
        else if (action === 'toggle-vis') this.toggleSingleTargetVisibility(id);
        else if (action === 'review-target') this.handleReviewTarget(id);
        else if (action === 'edit-target') this.openEditTargetModal(id);
        else if (action === 'del-target') {
          const target = this.markersManager.getTargetById(id);
          this.handleDeleteTarget(id, target ? target.name : '');
        } else if (action === 'view-media') {
          this.openSavedTargetMediaViewer(id, 0);
        }
      });
    }

    if (this.presetOriginsList) {
      this.presetOriginsList.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const id = btn.getAttribute('data-id');
        const action = btn.getAttribute('data-action');
        if (action === 'use-preset') this.handleUsePresetOrigin(id);
        else if (action === 'del-preset') this.handleDeletePresetOrigin(id);
      });
    }

    if (this.storedPacksList) {
      this.storedPacksList.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action="del-pack"]');
        if (!btn) return;
        const id = btn.getAttribute('data-id');
        this.deleteOfflinePack(id);
      });
    }

    // Sidebar - Tab Switching
    this.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.switchTab(btn.getAttribute('data-tab'));
      });
    });

    // Sidebar Tab 1 - Manual Form & Origins actions
    if (this.btnToggleManualForm) {
      this.btnToggleManualForm.addEventListener('click', () => {
        if (this.manualOriginCard) {
          const isHidden = this.manualOriginCard.classList.toggle('hidden');
          if (!isHidden) {
            const center = this.mapController.getCenter();
            if (this.manualInputLat) this.manualInputLat.value = center.lat.toFixed(6);
            if (this.manualInputLng) this.manualInputLng.value = center.lng.toFixed(6);
            if (this.manualInputLabel) this.manualInputLabel.value = `Origen ${this.markersManager.origins.length + 1}`;
            if (this.manualInputDist) {
              this.manualInputDist.focus();
              this.manualInputDist.select();
            }
          }
        }
      });
    }

    if (this.btnCancelManualForm) {
      this.btnCancelManualForm.addEventListener('click', () => {
        if (this.manualOriginCard) this.manualOriginCard.classList.add('hidden');
      });
    }

    if (this.btnSubmitManualOrigin) {
      this.btnSubmitManualOrigin.addEventListener('click', () => {
        const dist = parseFloat(this.manualInputDist.value);
        const lat = parseFloat(this.manualInputLat.value);
        const lng = parseFloat(this.manualInputLng.value);
        const unit = this.manualSelectUnit.value || 'km';
        const label = this.manualInputLabel.value.trim() || `Origen ${this.markersManager.origins.length + 1}`;

        if (isNaN(dist) || dist <= 0 || isNaN(lat) || isNaN(lng)) {
          this.showToast('Completa la distancia y coordenadas válidas.', 'error');
          return;
        }

        this.markersManager.addOrigin({ lat, lng, distance: dist, unit, label });
        this.refreshCalculations();
        this.manualOriginCard.classList.add('hidden');
        this.showToast(`Origen "${label}" agregado.`, 'success');
      });
    }

    if (this.btnClearAllOrigins) {
      this.btnClearAllOrigins.addEventListener('click', () => {
        if (this.markersManager.origins.length === 0) return;
        if (confirm('🗑️ ¿Limpiar los orígenes de la medición actual?\n\nℹ️ Tus puntos guardados en la base de datos permanecerán intactos.')) {
          this.markersManager.clearOrigins();
          this.refreshCalculations();
          this.showToast('Orígenes de medición actual limpiados.', 'info');
        }
      });
    }

    // Sidebar Tab 2 - Comparison Mode & Visibility Toggle
    if (this.btnToggleAllTargetsVis) {
      this.btnToggleAllTargetsVis.addEventListener('click', () => this.toggleAllSavedTargetsVisibility());
    }

    if (this.btnToggleCompareMode) {
      this.btnToggleCompareMode.addEventListener('click', () => {
        this.isCompareMode = !this.isCompareMode;
        this.btnToggleCompareMode.classList.toggle('btn-primary', this.isCompareMode);
        this.btnToggleCompareMode.classList.toggle('btn-outline', !this.isCompareMode);
        this.btnToggleCompareMode.innerText = this.isCompareMode ? '✓ Comparando' : '⚖️ Comparar';

        if (!this.isCompareMode) {
          this.markersManager.clearComparisonSelection();
          this.mapController.clearComparison();
          if (this.comparisonCard) this.comparisonCard.classList.add('hidden');
        }
        this.renderSavedTargetsList();
      });
    }

    if (this.btnCloseComparison) {
      this.btnCloseComparison.addEventListener('click', () => {
        this.markersManager.clearComparisonSelection();
        this.mapController.clearComparison();
        if (this.comparisonCard) this.comparisonCard.classList.add('hidden');
        this.renderSavedTargetsList();
      });
    }

    if (this.inputSearchSaved) {
      this.inputSearchSaved.addEventListener('input', () => this.renderSavedTargetsList());
    }

    if (this.savedColorFilters) {
      this.savedColorFilters.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.setColorFilter(btn.getAttribute('data-color'));
        });
      });
    }

    // Sidebar Tab 3 - Settings
    if (this.selectEarthModel) {
      this.selectEarthModel.addEventListener('change', (e) => {
        this.markersManager.settings.earthModel = e.target.value;
        this.solver.setEarthModel(e.target.value);
        this.markersManager.saveToStorage();
        this.refreshCalculations();
        this.showToast('Modelo geodésico actualizado.', 'info');
      });
    }

    if (this.inputSolverTolerance) {
      this.inputSolverTolerance.addEventListener('change', (e) => {
        const val = parseFloat(e.target.value);
        if (!isNaN(val) && val > 0) {
          this.markersManager.settings.solverTolerance = val;
          this.solver.tolerance = val;
          this.markersManager.saveToStorage();
          this.refreshCalculations();
          this.showToast(`Tolerancia: ±${val} m`, 'info');
        }
      });
    }

    if (this.checkShowIntersections) {
      this.checkShowIntersections.addEventListener('change', (e) => {
        this.markersManager.settings.showIntersections = e.target.checked;
        this.markersManager.saveToStorage();
        this.refreshCalculations();
      });
    }

    if (this.checkShowResiduals) {
      this.checkShowResiduals.addEventListener('change', (e) => {
        const show = e.target.checked;
        this.markersManager.settings.showResiduals = show;
        if (this.checkVisResiduals) this.checkVisResiduals.checked = show;
        this.markersManager.saveToStorage();
        this.mapController.setLayerVisibility('residuals', show);
        this.refreshCalculations();
      });
    }

    if (this.checkShowCircleFill) {
      this.checkShowCircleFill.addEventListener('change', (e) => {
        this.markersManager.settings.showCircleFill = e.target.checked;
        this.markersManager.saveToStorage();
        this.mapController.renderOrigins(this.markersManager.origins, e.target.checked, this.solver);
      });
    }

    if (this.btnResetAllData) {
      this.btnResetAllData.addEventListener('click', async () => {
        if (confirm('⚠️ ¿Estás seguro de que deseas borrar TODOS los orígenes, puntos guardados y fotos locales? Esta acción es irreversible.')) {
          this.markersManager.resetAllData();
          await this.offlineManager.clearAllMediaAndTargets();
          this.refreshCalculations();
          this.renderSavedTargetsList();
          this.updateBackupStatusUI();
          this.showToast('Todos los datos locales han sido eliminados.', 'info');
        }
      });
    }

    // Backup Center Modal handlers
    if (this.btnCloseBackupsModal) this.btnCloseBackupsModal.addEventListener('click', () => this.closeBackupCenter());
    if (this.btnCloseBackupsFooter) this.btnCloseBackupsFooter.addEventListener('click', () => this.closeBackupCenter());
    if (this.btnExportJSON) this.btnExportJSON.addEventListener('click', () => this.handleExportBackupJSON());
    if (this.btnExportGeoJSON) this.btnExportGeoJSON.addEventListener('click', () => this.handleExportGeoJSON());
    if (this.btnExportKML) this.btnExportKML.addEventListener('click', () => this.handleExportKML());
    if (this.btnExportGPX) this.btnExportGPX.addEventListener('click', () => this.handleExportGPX());

    if (this.btnImportJSONTrigger && this.inputImportFile) {
      this.btnImportJSONTrigger.addEventListener('click', () => this.inputImportFile.click());
      this.inputImportFile.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
          try {
            const { format, data } = this.markersManager.parseImportFile(evt.target.result, file.name);
            const analysis = this.markersManager.analyzeImportData(data, format);
            if (!analysis || (analysis.targetsTotal === 0 && analysis.originsTotal === 0 && analysis.presetsTotal === 0)) {
              this.showToast('No se encontraron puntos válidos en este archivo.', 'error');
              return;
            }
            this.showImportPreview(analysis);
          } catch (err) {
            this.showToast(`Error al leer archivo: ${err.message}`, 'error');
          } finally {
            this.inputImportFile.value = '';
          }
        };
        reader.readAsText(file);
      });
    }

    if (this.btnCancelImportPreview) {
      this.btnCancelImportPreview.addEventListener('click', () => this.clearImportPreview());
    }
    if (this.btnConfirmImportApply) {
      this.btnConfirmImportApply.addEventListener('click', () => this.applyPendingImport());
    }

    // Modal: Save / Edit Target handlers
    if (this.btnCloseSaveTargetModal) this.btnCloseSaveTargetModal.addEventListener('click', () => this.modalSaveTarget.classList.add('hidden'));
    if (this.btnCancelSaveTarget) this.btnCancelSaveTarget.addEventListener('click', () => this.modalSaveTarget.classList.add('hidden'));
    if (this.btnConfirmSaveTarget) this.btnConfirmSaveTarget.addEventListener('click', () => this.handleConfirmSaveOrEditTarget());

    this.targetColorSwatches.forEach((btn) => {
      btn.addEventListener('click', () => this.selectColorInModal(btn.getAttribute('data-color')));
    });

    if (this.btnToggleCustomColor && this.customColorWrap) {
      this.btnToggleCustomColor.addEventListener('click', () => {
        this.customColorWrap.classList.toggle('hidden');
      });
    }
    if (this.targetColorInput) {
      this.targetColorInput.addEventListener('input', (e) => this.selectColorInModal(e.target.value));
    }

    // Multimedia upload with automatic image compression + thumbnail generation
    if (this.targetMediaInput) {
      this.targetMediaInput.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files);
        for (const file of files) {
          await this.addFileToModalMedia(file);
        }
        this.renderModalMediaPreviews();
        this.targetMediaInput.value = '';
      });
    }

    if (this.btnPasteMedia) {
      this.btnPasteMedia.addEventListener('click', async () => {
        try {
          const clipboardItems = await navigator.clipboard.read();
          let added = false;
          for (const item of clipboardItems) {
            for (const type of item.types) {
              if (type.startsWith('image/') || type.startsWith('video/')) {
                const blob = await item.getType(type);
                const fakeFile = new File([blob], `Portapapeles_${Date.now()}.${type.split('/')[1] || 'png'}`, { type });
                await this.addFileToModalMedia(fakeFile);
                added = true;
              }
            }
          }
          if (added) {
            this.renderModalMediaPreviews();
            this.showToast('Archivo pegado y optimizado.', 'success');
          } else {
            this.showToast('No se encontraron imágenes en el portapapeles.', 'info');
          }
        } catch (e) {
          this.showToast('Usa Ctrl + V directamente para pegar.', 'info');
        }
      });
    }

    // Modal: Offline Downloader events
    this.presetCards.forEach((card) => {
      card.addEventListener('click', () => {
        this.presetCards.forEach((c) => c.classList.remove('active'));
        card.classList.add('active');
        this.selectedZonePreset = card.getAttribute('data-zone');
        if (this.selectedZonePreset === 'custom-box') {
          this.modalOffline.classList.add('hidden');
          this.mapController.startBoxSelection();
          this.showToast('Arrastra sobre el mapa para seleccionar el rectángulo.', 'info');
        }
        this.updateOfflineEstimate();
      });
    });

    if (this.selectZoomMin) this.selectZoomMin.addEventListener('change', () => this.updateOfflineEstimate());
    if (this.selectZoomMax) this.selectZoomMax.addEventListener('change', () => this.updateOfflineEstimate());
    if (this.btnStartDownload) this.btnStartDownload.addEventListener('click', () => this.handleStartOfflineDownload());

    if (this.btnCancelDownload) {
      this.btnCancelDownload.addEventListener('click', () => {
        this.offlineManager.cancelDownload();
        this.downloadProgressWrap.classList.add('hidden');
        this.btnStartDownload.classList.remove('hidden');
        this.btnCancelDownload.classList.add('hidden');
        this.showToast('Descarga cancelada.', 'info');
      });
    }

    if (this.btnClearTileCache) {
      this.btnClearTileCache.addEventListener('click', async () => {
        if (confirm('¿Deseas limpiar toda la memoria caché de mapas guardada en este dispositivo?')) {
          await this.offlineManager.clearAllTiles();
          this.updateOfflineEstimate();
          this.updateStoredPacksList();
          this.updateOfflineStatusBadge();
          this.showToast('Caché de mapas eliminada.', 'info');
        }
      });
    }

    // Modal: Edit Origin Distance & Unit
    if (this.btnCloseEditOriginModal) this.btnCloseEditOriginModal.addEventListener('click', () => this.modalEditOrigin.classList.add('hidden'));
    if (this.btnCancelEditOrigin) this.btnCancelEditOrigin.addEventListener('click', () => this.modalEditOrigin.classList.add('hidden'));
    if (this.btnConfirmEditOrigin) this.btnConfirmEditOrigin.addEventListener('click', () => this.handleConfirmEditOrigin());

    // Modal: Double Safety Delete Confirmation
    if (this.btnCloseDeleteModal) this.btnCloseDeleteModal.addEventListener('click', () => this.modalDeleteConfirm.classList.add('hidden'));
    if (this.btnCancelDeleteStep1) this.btnCancelDeleteStep1.addEventListener('click', () => this.modalDeleteConfirm.classList.add('hidden'));
    if (this.btnProceedDeleteStep2) this.btnProceedDeleteStep2.addEventListener('click', () => this.proceedDeleteStep2());
    if (this.btnBackDeleteStep1) {
      this.btnBackDeleteStep1.addEventListener('click', () => {
        this.deleteStep1.classList.remove('hidden');
        this.deleteStep2.classList.add('hidden');
        this.deleteFooterStep1.classList.remove('hidden');
        this.deleteFooterStep2.classList.add('hidden');
      });
    }
    if (this.btnFinalConfirmDelete) this.btnFinalConfirmDelete.addEventListener('click', () => this.executeFinalDelete());

    // Preset Origins & GPS Origin Handlers
    if (this.btnOriginFromGPS) this.btnOriginFromGPS.addEventListener('click', () => this.handleCreateOriginFromGPS());
    if (this.btnPresetOrigins) this.btnPresetOrigins.addEventListener('click', () => this.openPresetOriginsModal());
    if (this.btnClosePresetOriginsModal) this.btnClosePresetOriginsModal.addEventListener('click', () => this.modalPresetOrigins.classList.add('hidden'));
    if (this.btnClosePresetOriginsFooter) this.btnClosePresetOriginsFooter.addEventListener('click', () => this.modalPresetOrigins.classList.add('hidden'));
    if (this.btnPresetUseGPS) this.btnPresetUseGPS.addEventListener('click', () => this.fillPresetFormWithGPS());
    if (this.btnSaveNewPreset) this.btnSaveNewPreset.addEventListener('click', () => this.handleSaveNewPresetFromForm());

    // Lightbox handlers
    if (this.btnCloseImageViewer) this.btnCloseImageViewer.addEventListener('click', () => this.closeImageViewer());
    if (this.btnPrevImage) {
      this.btnPrevImage.addEventListener('click', (e) => {
        e.stopPropagation();
        this.prevImageViewer();
      });
    }
    if (this.btnNextImage) {
      this.btnNextImage.addEventListener('click', (e) => {
        e.stopPropagation();
        this.nextImageViewer();
      });
    }
    if (this.modalImageViewer) {
      this.modalImageViewer.addEventListener('click', (e) => {
        if (e.target === this.modalImageViewer) this.closeImageViewer();
      });
    }

    window.addEventListener('keydown', (e) => {
      if (!this.modalImageViewer || this.modalImageViewer.classList.contains('hidden')) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.prevImageViewer();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.nextImageViewer();
      }
    });

    if (this.imageViewerContent) {
      this.imageViewerContent.addEventListener('touchstart', (e) => {
        if (e.touches.length === 1) this.touchStartX = e.touches[0].clientX;
      }, { passive: true });

      this.imageViewerContent.addEventListener('touchend', (e) => {
        if (e.changedTouches.length === 1) {
          this.touchEndX = e.changedTouches[0].clientX;
          const diffX = this.touchEndX - this.touchStartX;
          if (Math.abs(diffX) > 40) {
            if (diffX > 0) this.prevImageViewer();
            else this.nextImageViewer();
          }
        }
      }, { passive: true });
    }
  }

  /* --------------------------------------------------------------------------
     Media Compression, Thumbnails & IndexedDB Migration
     -------------------------------------------------------------------------- */

  fileToDataUrl(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.readAsDataURL(file);
    });
  }

  async compressImageFile(file, maxDimension = 1280, quality = 0.78) {
    const rawDataUrl = await this.fileToDataUrl(file);
    if (!file.type || !file.type.startsWith('image/')) {
      return { dataUrl: rawDataUrl, thumbUrl: '', size: file.size || 0 };
    }

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const compressedUrl = canvas.toDataURL('image/jpeg', quality);

        // Create tiny 160px thumbnail for localStorage / popups
        const tScale = Math.min(1, 160 / Math.max(img.width, img.height));
        const tw = Math.max(1, Math.round(img.width * tScale));
        const th = Math.max(1, Math.round(img.height * tScale));
        const tCanvas = document.createElement('canvas');
        tCanvas.width = tw;
        tCanvas.height = th;
        tCanvas.getContext('2d').drawImage(img, 0, 0, tw, th);
        const thumbUrl = tCanvas.toDataURL('image/jpeg', 0.65);

        resolve({
          dataUrl: compressedUrl,
          thumbUrl,
          size: Math.round(compressedUrl.length * 0.75)
        });
      };
      img.onerror = () => resolve({ dataUrl: rawDataUrl, thumbUrl: '', size: file.size || 0 });
      img.src = rawDataUrl;
    });
  }

  async createThumbnailFromDataUrl(dataUrl, maxSize = 160) {
    if (!dataUrl || !dataUrl.startsWith('data:image/')) return '';
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.65));
      };
      img.onerror = () => resolve('');
      img.src = dataUrl;
    });
  }

  async addFileToModalMedia(file) {
    const processed = await this.compressImageFile(file);
    this.currentModalMediaList.push({
      id: `media_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      name: file.name || 'archivo.jpg',
      type: file.type && file.type.startsWith('image/') ? 'image/jpeg' : (file.type || 'application/octet-stream'),
      size: processed.size,
      dataUrl: processed.dataUrl,
      thumbUrl: processed.thumbUrl,
      createdAt: new Date().toISOString()
    });
  }

  async migrateLegacyMediaToIndexedDB() {
    let migratedCount = 0;
    for (const target of this.markersManager.savedTargets) {
      if (!Array.isArray(target.mediaList) || target.mediaList.length === 0) continue;
      for (const m of target.mediaList) {
        if (m && m.dataUrl && m.dataUrl.length > 24000) {
          const thumbUrl = m.thumbUrl || (await this.createThumbnailFromDataUrl(m.dataUrl));
          await this.offlineManager.saveMedia({
            id: m.id,
            targetId: target.id,
            name: m.name || 'foto.jpg',
            type: m.type || 'image/jpeg',
            size: m.size || Math.round(m.dataUrl.length * 0.75),
            dataUrl: m.dataUrl,
            thumbUrl,
            createdAt: m.createdAt || target.createdAt || new Date().toISOString()
          });
          m.thumbUrl = thumbUrl;
          delete m.dataUrl;
          migratedCount++;
        }
      }
    }
    if (migratedCount > 0) {
      this.markersManager.saveToStorage();
      console.log(`[VeeMaps] Migrated ${migratedCount} legacy media items to IndexedDB.`);
    }
  }

  /* --------------------------------------------------------------------------
     Explicit Origin Placement Mode & Real-Time GPS Tracking
     -------------------------------------------------------------------------- */

  setPlacementMode(enabled) {
    this.mapController.setAddOriginMode(enabled);
    if (this.btnAddOriginMode) {
      this.btnAddOriginMode.classList.toggle('placement-active', enabled);
    }
    if (this.btnAddOriginText) {
      this.btnAddOriginText.textContent = enabled ? '✕ Cancelar' : '+ Origen';
    }
    if (this.placementModeBanner) {
      this.placementModeBanner.classList.toggle('hidden', !enabled);
    }
  }

  initLocationTracking() {
    this.hasCenteredInitialLocation = false;
    this.watchPositionId = null;
    const isAndroidNative = !!(window.AndroidBridge && typeof window.AndroidBridge.requestGpsLocation === 'function');

    this.mapController.onLocationAsOrigin = (loc) => {
      this.handleMapClick({ lat: loc.lat, lng: loc.lng });
    };
    this.mapController.onSaveLocationAsTarget = (loc) => {
      this.openCreateTargetModal({
        lat: loc.lat,
        lng: loc.lng,
        accuracyMeters: loc.accuracy || 0,
        notes: 'Ubicación GPS registrada'
      });
    };

    this.handleLocationUpdate = (lat, lng, accuracy, options = {}) => {
      if (lat === undefined || lat === null || lng === undefined || lng === null) return;
      const numLat = parseFloat(lat);
      const numLng = parseFloat(lng);
      if (isNaN(numLat) || isNaN(numLng)) return;
      const acc = accuracy ? parseFloat(accuracy) : 0;

      const isFirst = !this.hasCenteredInitialLocation && (!this.markersManager.origins || this.markersManager.origins.length === 0);

      this.mapController.updateUserLocation(numLat, numLng, acc, {
        center: isFirst || options.center,
        zoom: options.zoom || 16
      });

      if (isFirst || options.center) {
        this.hasCenteredInitialLocation = true;
      }

      if (this.userLocationChipText) {
        const accStr = acc > 0 ? ` (±${acc.toFixed(0)}m)` : '';
        this.userLocationChipText.innerHTML = `📍 ${numLat.toFixed(5)}, ${numLng.toFixed(5)}${accStr}`;
      }
      if (this.userLocationPulseDot) {
        this.userLocationPulseDot.className = 'pulse-dot gps-pulse';
      }
      if (this.btnGPS) {
        this.btnGPS.classList.add('active-gps');
      }

      // Resolve any one-shot GPS requests without breaking continuous tracking
      if (this.pendingLocationCallbacks.length > 0) {
        const callbacks = [...this.pendingLocationCallbacks];
        this.pendingLocationCallbacks = [];
        callbacks.forEach((cb) => cb(numLat, numLng, acc));
      }
    };

    // Single stable native Android GPS receiver
    window.onAndroidLocationReceived = (lat, lng, accuracy) => {
      const wasFirst = !this.hasCenteredInitialLocation;
      this.handleLocationUpdate(lat, lng, accuracy);
      if (wasFirst && window.AndroidBridge && window.AndroidBridge.vibrateSuccess) {
        window.AndroidBridge.vibrateSuccess();
      }
    };

    if (isAndroidNative) {
      if (this.userLocationChipText) {
        this.userLocationChipText.textContent = '📍 Obteniendo GPS nativo...';
      }
      window.AndroidBridge.requestGpsLocation();
      return;
    }

    // Web Geolocation API (only when NOT running inside Android native bridge)
    if (navigator.geolocation) {
      if (this.userLocationChipText) {
        this.userLocationChipText.textContent = '📍 Buscando GPS...';
      }

      this.watchPositionId = navigator.geolocation.watchPosition(
        (pos) => {
          const { latitude, longitude, accuracy } = pos.coords;
          this.handleLocationUpdate(latitude, longitude, accuracy);
        },
        (err) => {
          console.warn('Geolocation watch error:', err);
          if (this.userLocationChipText && !this.mapController.getUserLocation()) {
            this.userLocationChipText.textContent = '📍 Toca para activar GPS';
            if (this.userLocationPulseDot) this.userLocationPulseDot.className = 'pulse-dot';
          }
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
      );
    } else if (this.userLocationChipText) {
      this.userLocationChipText.textContent = '📍 GPS no compatible';
    }
  }

  recenterOnUserLocation(forceRequest = false) {
    const loc = this.mapController.getUserLocation();
    if (loc) {
      this.mapController.centerOnUserLocation(16);
      this.showToast(`📍 Centrado: [${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}]`, 'success');
      if (window.AndroidBridge && window.AndroidBridge.vibrate) window.AndroidBridge.vibrate(20);
    } else {
      this.showToast('Obteniendo coordenadas GPS...', 'info');
    }

    if (forceRequest || !loc) {
      if (window.AndroidBridge && typeof window.AndroidBridge.requestGpsLocation === 'function') {
        window.AndroidBridge.requestGpsLocation();
        return;
      }

      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const { latitude, longitude, accuracy } = pos.coords;
            this.handleLocationUpdate(latitude, longitude, accuracy, { center: true, zoom: 16 });
          },
          (err) => {
            this.showToast(`Error GPS: ${err.message}`, 'error');
          },
          { enableHighAccuracy: true, timeout: 10000 }
        );
      }
    }
  }

  /* --------------------------------------------------------------------------
     Core Interaction Handlers
     -------------------------------------------------------------------------- */

  handleMapClick(latlng) {
    const nextNumber = this.markersManager.origins.length + 1;
    const suggestedLabel = `Origen ${nextNumber}`;

    this.mapController.showQuickOriginPopup(latlng, suggestedLabel, (data) => {
      this.markersManager.addOrigin(data);
      this.setPlacementMode(false);
      this.refreshCalculations();
      this.showToast(`Punto "${data.label}" agregado (${data.distance} ${data.unit}).`, 'success');
    });
  }

  toggleSidebar(forceClose = false) {
    if (!this.sidebar) return;
    const isMobile = window.innerWidth <= 860;

    if (forceClose) {
      this.sidebar.classList.remove('open');
      this.sidebar.classList.add('closed');
      if (this.sidebarBackdrop) this.sidebarBackdrop.classList.remove('active');
    } else {
      const isOpening = isMobile
        ? !this.sidebar.classList.contains('open')
        : this.sidebar.classList.contains('closed');

      if (isMobile) {
        this.sidebar.classList.toggle('open', isOpening);
        this.sidebar.classList.toggle('closed', !isOpening);
        if (this.sidebarBackdrop) this.sidebarBackdrop.classList.toggle('active', isOpening);
      } else {
        this.sidebar.classList.toggle('closed');
        this.sidebar.classList.toggle('open', !this.sidebar.classList.contains('closed'));
      }
    }
  }

  switchTab(tabId) {
    this.tabButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tabId);
    });
    this.tabContents.forEach((content) => {
      content.classList.toggle('active', content.id === tabId);
    });
  }

  dismissEstimatedTarget() {
    this.currentCalculation = null;
    this.mapController.renderTarget(null);
    this.mapController.renderResiduals(null, []);
    this.updateTelemetryHUD({ originsCount: this.markersManager.origins.length, solved: false, message: 'Objetivo descartado.' });
    this.showToast('Objetivo estimado descartado.', 'info');
  }

  selectCandidateTarget(candidatePoint, idx) {
    this.selectedCandidateTarget = candidatePoint;
    const estimatedTarget = {
      lat: candidatePoint.lat,
      lng: candidatePoint.lng,
      accuracyMeters: candidatePoint.gap || 0,
      confidenceRadius: Math.max(candidatePoint.gap || 5, 10),
      isCandidate: true,
      candidateIndex: idx
    };
    this.currentCalculation = {
      status: 'solved',
      target: estimatedTarget,
      intersections: this.currentCalculation ? this.currentCalculation.intersections : []
    };
    this.mapController.renderTarget(estimatedTarget);
    this.mapController.setView(candidatePoint.lat, candidatePoint.lng, 15);
    this.updateTelemetryHUD(this.currentCalculation);
    this.showToast(`Candidato ${idx !== undefined ? idx + 1 : ''} fijado como objetivo.`, 'success');
  }

  handleReviewTarget(id) {
    const target = this.markersManager.getTargetById(id);
    if (!target) return;

    if (confirm(`¿Cargar la medición guardada de "${target.name}" para revisión en el mapa?`)) {
      if (this.markersManager.loadOriginsFromTarget(id)) {
        this.refreshCalculations();
        this.mapController.setView(target.lat, target.lng, 15);
        this.switchTab('tab-origins');
        this.showToast(`Medición de "${target.name}" cargada.`, 'success');
      } else {
        this.showToast('Este objetivo no tiene registro de orígenes guardado.', 'info');
      }
    }
  }

  /* --------------------------------------------------------------------------
     Calculation, Dynamic HUD & Geodesic Visualizations
     -------------------------------------------------------------------------- */

  refreshCalculations() {
    const activeOrigins = this.markersManager.origins.filter((o) => o.enabled !== false);
    const originCount = this.markersManager.origins.length;

    if (this.originCountEl) this.originCountEl.innerText = originCount;
    if (this.savedCountEl) this.savedCountEl.innerText = this.markersManager.savedTargets.length;
    if (this.panelCounterBadge) this.panelCounterBadge.innerText = originCount;
    if (this.databaseCountHelper) this.databaseCountHelper.innerText = `${this.markersManager.savedTargets.length} en base de datos`;

    this.mapController.renderOrigins(
      this.markersManager.origins,
      this.markersManager.settings.showCircleFill !== false,
      this.solver
    );

    const result = this.solver.solve(activeOrigins);
    this.currentCalculation = result;

    if (this.markersManager.settings.showIntersections !== false && result.intersections) {
      this.mapController.renderIntersections(result.intersections);
    } else {
      this.mapController.renderIntersections([]);
    }

    if (result.status === 'two_origins' && result.recommendation) {
      this.mapController.renderRecommendation(result.recommendation);
    } else {
      this.mapController.renderRecommendation(null);
    }

    if (result.target && result.target.lat && result.target.lng) {
      this.mapController.renderTarget(result.target);
      this.mapController.renderResiduals(
        result.target,
        result.originsWithResiduals,
        this.markersManager.settings.showResiduals !== false
      );
    } else {
      this.mapController.renderTarget(null);
      this.mapController.renderResiduals(null, []);
    }

    this.updateTelemetryHUD(result);
    this.renderOriginsList();
    this.updateBackupStatusUI();
  }

  updateTelemetryHUD(result) {
    const activeOrigins = this.markersManager.origins.filter((o) => o.enabled !== false);
    const count = activeOrigins.length;

    if (count === 0) {
      if (this.appStatusBadge) {
        this.appStatusBadge.innerText = 'Listo';
        this.appStatusBadge.className = 'badge badge-pulse';
      }
      if (this.statusDot) this.statusDot.className = 'pulse-dot';
      if (this.solverStatusTitle) this.solverStatusTitle.innerText = 'Sin orígenes';
      if (this.solverMessage) {
        this.solverMessage.innerHTML = '💡 Pulsa <strong>+ Origen</strong> y toca el mapa (o clic derecho) para agregar un punto y su distancia.';
        this.solverMessage.classList.remove('hidden');
      }
      if (this.targetCandidatesBox) this.targetCandidatesBox.classList.add('hidden');
      if (this.targetCoordsBox) this.targetCoordsBox.classList.add('hidden');
      return;
    }

    if (count === 1) {
      if (this.appStatusBadge) {
        this.appStatusBadge.innerText = '1 Origen';
        this.appStatusBadge.className = 'badge badge-info';
      }
      if (this.statusDot) this.statusDot.className = 'pulse-dot';
      if (this.solverStatusTitle) this.solverStatusTitle.innerText = '1 origen activo';
      if (this.solverMessage) {
        this.solverMessage.innerHTML = '📍 1 origen activo • Pulsa <strong>+ Origen</strong> para situar tu <strong>2do origen</strong> y calcular intersecciones.';
        this.solverMessage.classList.remove('hidden');
      }
      if (this.targetCandidatesBox) this.targetCandidatesBox.classList.add('hidden');
      if (this.targetCoordsBox) this.targetCoordsBox.classList.add('hidden');
      return;
    }

    if (count === 2) {
      const candidates = result.intersections || [];
      if (this.appStatusBadge) {
        this.appStatusBadge.innerText = `${candidates.length} Candidatos`;
        this.appStatusBadge.className = 'badge badge-info';
      }
      if (this.statusDot) this.statusDot.className = 'pulse-dot active-candidate';
      if (this.solverStatusTitle) this.solverStatusTitle.innerText = `2 orígenes (${candidates.length} candidatos)`;

      if (candidates.length > 0) {
        if (this.solverMessage) this.solverMessage.classList.add('hidden');
        if (this.gdopRecommendationHint) {
          this.gdopRecommendationHint.textContent = result.recommendation
            ? `🧭 ${result.recommendation.hint}`
            : 'Selecciona uno para guardarlo o agrega un 3er origen.';
        }
        if (this.targetCandidatesBox) {
          this.targetCandidatesBox.classList.remove('hidden');
          this.candidatesList.innerHTML = candidates.map((c, i) => `
            <div class="candidate-row-item">
              <span class="cand-label font-mono">Cand. ${i + 1}: ${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}</span>
              <div class="cand-btns">
                <button class="btn btn-xs btn-outline" data-action="cand-origin" data-idx="${i}" title="Crear origen aquí">➕</button>
                <button class="btn btn-xs btn-primary" data-action="cand-save" data-idx="${i}" title="Guardar como punto">💾</button>
                <button class="btn btn-xs btn-secondary" data-action="cand-center" data-idx="${i}" title="Fijar y centrar">🎯</button>
              </div>
            </div>
          `).join('');
        }
        if (this.targetCoordsBox) this.targetCoordsBox.classList.add('hidden');
      } else {
        if (this.solverMessage) {
          this.solverMessage.innerHTML = '⚠️ Los círculos no se intersectan directamente. Ajusta las distancias o agrega un 3er origen.';
          this.solverMessage.classList.remove('hidden');
        }
        if (this.targetCandidatesBox) this.targetCandidatesBox.classList.add('hidden');
        if (this.targetCoordsBox) this.targetCoordsBox.classList.add('hidden');
      }
      return;
    }

    if (result.target && result.target.lat && result.target.lng) {
      const t = result.target;
      const acc = t.accuracyMeters !== undefined ? t.accuracyMeters : (t.accuracy || 0);
      const modelLabel = this.markersManager.settings.earthModel === 'haversine' ? 'Haversine LM' : 'WGS-84 LM';

      if (this.appStatusBadge) {
        this.appStatusBadge.innerText = `±${acc.toFixed(1)}m`;
        this.appStatusBadge.className = 'badge badge-success';
      }
      if (this.statusDot) this.statusDot.className = 'pulse-dot active-solved';
      if (this.solverStatusTitle) this.solverStatusTitle.innerText = `🎯 Objetivo (${count} orígenes)`;

      if (this.solverMessage) this.solverMessage.classList.add('hidden');
      if (this.targetCandidatesBox) this.targetCandidatesBox.classList.add('hidden');
      if (this.targetCoordsBox) {
        this.targetCoordsBox.classList.remove('hidden');
        if (this.targetCoordsText) this.targetCoordsText.innerText = `${t.lat.toFixed(6)}, ${t.lng.toFixed(6)}`;
        if (this.targetAccuracyBadge) this.targetAccuracyBadge.innerText = `Precisión: ±${acc.toFixed(1)} m`;
        if (this.targetMethodBadge) this.targetMethodBadge.innerText = result.status === 'solved' ? modelLabel : 'Intersección';
      }
    } else {
      if (this.appStatusBadge) {
        this.appStatusBadge.innerText = `${count} Orígenes`;
        this.appStatusBadge.className = 'badge badge-secondary';
      }
      if (this.statusDot) this.statusDot.className = 'pulse-dot';
      if (this.solverStatusTitle) this.solverStatusTitle.innerText = `${count} orígenes activos`;
      if (this.solverMessage) {
        this.solverMessage.innerHTML = 'Calculando aproximación óptima...';
        this.solverMessage.classList.remove('hidden');
      }
      if (this.targetCandidatesBox) this.targetCandidatesBox.classList.add('hidden');
      if (this.targetCoordsBox) this.targetCoordsBox.classList.add('hidden');
    }
  }

  handleCandidateAsOrigin(candidatePt, idx) {
    const nextNum = this.markersManager.origins.length + 1;
    const suggestedLabel = `Origen ${nextNum} (Intersección ${idx !== undefined ? idx + 1 : ''})`;
    this.mapController.showQuickOriginPopup(
      { lat: candidatePt.lat, lng: candidatePt.lng },
      suggestedLabel,
      (data) => {
        this.markersManager.addOrigin(data);
        this.refreshCalculations();
        this.switchTab('tab-origins');
        this.showToast(`Nuevo origen creado desde candidato ${idx !== undefined ? idx + 1 : ''}.`, 'success');
      }
    );
  }

  quickCandidateAsOrigin(idx) {
    if (this.currentCalculation && this.currentCalculation.intersections && this.currentCalculation.intersections[idx]) {
      this.handleCandidateAsOrigin(this.currentCalculation.intersections[idx], idx);
    }
  }

  handleTargetAsOrigin(target) {
    if (!target || !target.lat || !target.lng) return;
    const nextNum = this.markersManager.origins.length + 1;
    const suggestedLabel = `Origen ${nextNum} (Objetivo)`;
    this.mapController.showQuickOriginPopup(
      { lat: target.lat, lng: target.lng },
      suggestedLabel,
      (data) => {
        this.markersManager.addOrigin(data);
        this.refreshCalculations();
        this.switchTab('tab-origins');
        this.showToast('Nuevo origen creado desde el objetivo resuelto.', 'success');
      }
    );
  }

  quickSaveCandidate(idx) {
    if (this.currentCalculation && this.currentCalculation.intersections && this.currentCalculation.intersections[idx]) {
      const pt = this.currentCalculation.intersections[idx];
      this.openCreateTargetModal({
        lat: pt.lat,
        lng: pt.lng,
        accuracyMeters: pt.gap || 0,
        notes: `Punto Candidato ${idx + 1} (2 orígenes)`
      });
    }
  }

  quickCenterCandidate(idx) {
    if (this.currentCalculation && this.currentCalculation.intersections && this.currentCalculation.intersections[idx]) {
      this.selectCandidateTarget(this.currentCalculation.intersections[idx], idx);
    }
  }

  /* --------------------------------------------------------------------------
     Sidebar Origins List Rendering & Edit Modal
     -------------------------------------------------------------------------- */

  renderOriginsList() {
    if (!this.originsList) return;
    const origins = this.markersManager.origins;

    if (this.originsHelperText) {
      this.originsHelperText.innerText = `${origins.length} registrado${origins.length === 1 ? '' : 's'}`;
    }

    if (origins.length === 0) {
      this.originsList.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📍</div>
          <p>No has agregado puntos de origen todavía.</p>
          <small>Pulsa <strong>+ Origen</strong> y toca el mapa, o usa <strong>Mi GPS</strong>.</small>
        </div>
      `;
      return;
    }

    this.originsList.innerHTML = origins.map((o, idx) => {
      const displayDist = o.rawDistance !== undefined
        ? o.rawDistance
        : (o.unit === 'km' ? (o.distance / 1000).toFixed(2) : o.distance.toFixed(1));
      const safeLabel = this.escapeHtml(o.label);
      const safeId = this.escapeHtml(o.id);

      return `
        <div class="origin-card ${o.enabled === false ? 'disabled-origin-card' : ''}" data-id="${safeId}">
          <div class="origin-card-left">
            <span class="origin-card-badge" style="background: ${o.color || '#38bdf8'};">${idx + 1}</span>
          </div>
          <div class="origin-card-body" data-action="pan-origin" data-id="${safeId}">
            <div class="origin-card-header">
              <strong class="origin-card-name">${safeLabel}</strong>
              <button class="origin-dist-chip" title="Modificar distancia y unidad" data-action="edit-origin" data-id="${safeId}">
                ${displayDist} ${this.escapeHtml(o.unit || 'km')} ✏️
              </button>
            </div>
            <div class="origin-card-coords font-mono">
              ${o.lat.toFixed(5)}, ${o.lng.toFixed(5)}
            </div>
          </div>
          <div class="origin-card-actions">
            <button class="btn-icon-tiny" title="Guardar en Favoritos" data-action="preset-origin" data-id="${safeId}">⭐</button>
            <button class="btn-icon-tiny" title="Modificar distancia y unidad" data-action="edit-origin" data-id="${safeId}">✏️</button>
            <button class="btn-icon-tiny" title="${o.enabled !== false ? 'Desactivar origen' : 'Activar origen'}" data-action="toggle-origin" data-id="${safeId}">
              ${o.enabled !== false ? '👁️' : '🚫'}
            </button>
            <div class="reorder-btns">
              <button class="btn-icon-tiny" title="Mover arriba" ${idx === 0 ? 'disabled' : ''} data-action="move-up" data-id="${safeId}">▲</button>
              <button class="btn-icon-tiny" title="Mover abajo" ${idx === origins.length - 1 ? 'disabled' : ''} data-action="move-down" data-id="${safeId}">▼</button>
            </div>
            <button class="btn-icon-tiny btn-danger-tiny" title="Eliminar origen" data-action="del-origin" data-id="${safeId}">🗑️</button>
          </div>
        </div>
      `;
    }).join('');
  }

  /* --------------------------------------------------------------------------
     GPS-Based Origin Creation (One-Shot Safe Queue)
     -------------------------------------------------------------------------- */

  requestSingleGpsPosition(onSuccess) {
    if (window.AndroidBridge && typeof window.AndroidBridge.requestGpsLocation === 'function') {
      if (window.AndroidBridge.vibrate) window.AndroidBridge.vibrate(25);
      this.pendingLocationCallbacks.push(onSuccess);
      window.AndroidBridge.requestGpsLocation();
      return;
    }

    if (!navigator.geolocation) {
      this.showToast('Geolocalización GPS no soportada en este navegador.', 'error');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        this.handleLocationUpdate(latitude, longitude, accuracy);
        onSuccess(latitude, longitude, accuracy);
      },
      (err) => {
        this.showToast(`Error al obtener GPS: ${err.message}`, 'error');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  handleCreateOriginFromGPS() {
    this.showToast('Obteniendo posición GPS para el nuevo origen...', 'info');
    this.requestSingleGpsPosition((lat, lng) => {
      this.openQuickOriginAtCoords({ lat, lng }, `Origen ${this.markersManager.origins.length + 1} (Mi GPS)`);
    });
  }

  openQuickOriginAtCoords(latlng, suggestedLabel, defaultDist = 1.5, defaultUnit = 'km') {
    this.mapController.setView(latlng.lat, latlng.lng, 16);
    this.mapController.showQuickOriginPopup(
      latlng,
      suggestedLabel,
      (data) => {
        this.markersManager.addOrigin(data);
        this.refreshCalculations();
        this.switchTab('tab-origins');
        this.showToast(`Punto "${data.label}" agregado (${data.distance} ${data.unit}).`, 'success');
      },
      defaultDist,
      defaultUnit
    );
  }

  /* --------------------------------------------------------------------------
     Preset Origins (Orígenes Favoritos)
     -------------------------------------------------------------------------- */

  openPresetOriginsModal() {
    this.renderPresetOriginsList();
    if (this.modalPresetOrigins) this.modalPresetOrigins.classList.remove('hidden');
  }

  renderPresetOriginsList() {
    if (!this.presetOriginsList) return;
    const presets = this.markersManager.getPresetOrigins();

    if (presets.length === 0) {
      this.presetOriginsList.innerHTML = `
        <div class="empty-state" style="padding: 12px 8px;">
          <div class="empty-icon" style="font-size: 24px;">⭐</div>
          <p style="font-size: 12px; margin-bottom: 2px;">No tienes orígenes favoritos guardados.</p>
          <small style="font-size: 11px;">Guarda puntos frecuentes abajo o usa ⭐ en cualquier origen activo.</small>
        </div>
      `;
      return;
    }

    this.presetOriginsList.innerHTML = presets.map((p) => {
      const safeId = this.escapeHtml(p.id);
      const safeName = this.escapeHtml(p.name);
      return `
        <div class="preset-origin-item-card">
          <div class="preset-origin-info">
            <strong class="preset-name">${safeName}</strong>
            <span class="preset-coords font-mono">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)} • Dist: ${p.defaultDistance || 1.5} ${this.escapeHtml(p.defaultUnit || 'km')}</span>
          </div>
          <div class="preset-origin-actions">
            <button class="btn btn-xs btn-primary" data-action="use-preset" data-id="${safeId}" title="Agregar a la medición actual">➕ Usar</button>
            <button class="btn-icon-tiny btn-danger-tiny" data-action="del-preset" data-id="${safeId}" title="Eliminar favorito">🗑️</button>
          </div>
        </div>
      `;
    }).join('');
  }

  handleUsePresetOrigin(presetId) {
    const preset = this.markersManager.presetOrigins.find((p) => p.id === presetId);
    if (!preset) return;

    if (this.modalPresetOrigins) this.modalPresetOrigins.classList.add('hidden');
    const nextNum = this.markersManager.origins.length + 1;
    const suggestedLabel = `${preset.name} (#${nextNum})`;

    this.openQuickOriginAtCoords(
      { lat: preset.lat, lng: preset.lng },
      suggestedLabel,
      preset.defaultDistance || 1.5,
      preset.defaultUnit || 'km'
    );
  }

  handleDeletePresetOrigin(presetId) {
    this.markersManager.removePresetOrigin(presetId);
    this.renderPresetOriginsList();
    this.updateBackupStatusUI();
    this.showToast('Origen favorito eliminado.', 'info');
  }

  handleSaveCurrentOriginAsPreset(originId) {
    const origin = this.markersManager.origins.find((o) => o.id === originId);
    if (!origin) return;

    const displayDist = origin.rawDistance !== undefined
      ? origin.rawDistance
      : (origin.unit === 'km' ? (origin.distance / 1000) : origin.distance);

    const name = prompt(`Nombre para guardar "${origin.label}" en Favoritos:`, origin.label);
    if (name && name.trim()) {
      this.markersManager.addPresetOrigin({
        name: name.trim(),
        lat: origin.lat,
        lng: origin.lng,
        defaultDistance: displayDist,
        defaultUnit: origin.unit || 'km'
      });
      this.updateBackupStatusUI();
      this.showToast(`"${name.trim()}" guardado en Favoritos.`, 'success');
    }
  }

  fillPresetFormWithGPS() {
    this.showToast('Obteniendo posición GPS...', 'info');
    this.requestSingleGpsPosition((lat, lng) => {
      if (this.inputNewPresetLat) this.inputNewPresetLat.value = lat.toFixed(6);
      if (this.inputNewPresetLng) this.inputNewPresetLng.value = lng.toFixed(6);
      if (this.inputNewPresetName && !this.inputNewPresetName.value) {
        this.inputNewPresetName.value = 'Mi Posición GPS Frecuente';
      }
      this.showToast('Coordenadas GPS insertadas en el formulario.', 'success');
    });
  }

  handleSaveNewPresetFromForm() {
    const name = this.inputNewPresetName ? this.inputNewPresetName.value.trim() : '';
    const lat = parseFloat(this.inputNewPresetLat ? this.inputNewPresetLat.value : NaN);
    const lng = parseFloat(this.inputNewPresetLng ? this.inputNewPresetLng.value : NaN);
    const dist = parseFloat(this.inputNewPresetDist ? this.inputNewPresetDist.value : 1.5);
    const unit = this.selectNewPresetUnit ? this.selectNewPresetUnit.value : 'km';

    if (!name || isNaN(lat) || isNaN(lng)) {
      this.showToast('Completa el nombre y coordenadas válidas.', 'error');
      return;
    }

    this.markersManager.addPresetOrigin({
      name,
      lat,
      lng,
      defaultDistance: !isNaN(dist) && dist > 0 ? dist : 1.5,
      defaultUnit: unit
    });

    if (this.inputNewPresetName) this.inputNewPresetName.value = '';
    if (this.inputNewPresetLat) this.inputNewPresetLat.value = '';
    if (this.inputNewPresetLng) this.inputNewPresetLng.value = '';

    this.renderPresetOriginsList();
    this.updateBackupStatusUI();
    this.showToast(`Favorito "${name}" guardado.`, 'success');
  }

  panToOrigin(id) {
    const origin = this.markersManager.origins.find((o) => o.id === id);
    if (origin) this.mapController.setView(origin.lat, origin.lng, 15);
  }

  openEditOriginModal(originId) {
    const origin = this.markersManager.origins.find((o) => o.id === originId);
    if (!origin) return;

    if (this.editOriginId) this.editOriginId.value = origin.id;
    if (this.editOriginLabel) this.editOriginLabel.value = origin.label || '';

    const displayDist = origin.rawDistance !== undefined
      ? origin.rawDistance
      : (origin.unit === 'km' ? (origin.distance / 1000) : origin.distance);

    if (this.editOriginDist) this.editOriginDist.value = displayDist;
    if (this.editOriginUnit) this.editOriginUnit.value = origin.unit || 'km';
    if (this.editOriginCoordsPreview) this.editOriginCoordsPreview.innerText = `${origin.lat.toFixed(6)}, ${origin.lng.toFixed(6)}`;

    if (this.modalEditOrigin) this.modalEditOrigin.classList.remove('hidden');
    setTimeout(() => {
      if (this.editOriginDist) {
        this.editOriginDist.focus();
        this.editOriginDist.select();
      }
    }, 50);
  }

  handleConfirmEditOrigin() {
    const id = this.editOriginId ? this.editOriginId.value : null;
    if (!id) return;

    const label = this.editOriginLabel ? this.editOriginLabel.value.trim() : '';
    const dist = parseFloat(this.editOriginDist ? this.editOriginDist.value : 0);
    const unit = this.editOriginUnit ? this.editOriginUnit.value : 'km';

    if (isNaN(dist) || dist <= 0) {
      this.showToast('Ingresa una distancia válida mayor a 0.', 'error');
      if (this.editOriginDist) this.editOriginDist.style.borderColor = '#ef4444';
      return;
    }

    this.markersManager.updateOrigin(id, {
      label: label || undefined,
      distance: dist,
      unit
    });

    if (this.modalEditOrigin) this.modalEditOrigin.classList.add('hidden');
    this.refreshCalculations();
    this.showToast(`Origen actualizado (${dist} ${unit}).`, 'success');
  }

  toggleOriginState(id) {
    const state = this.markersManager.toggleOrigin(id);
    this.refreshCalculations();
    this.showToast(state ? 'Origen activado' : 'Origen desactivado', 'info');
  }

  moveOriginItem(id, direction) {
    if (this.markersManager.moveOrigin(id, direction)) {
      this.refreshCalculations();
    }
  }

  deleteOriginItem(id) {
    this.markersManager.removeOrigin(id);
    this.refreshCalculations();
    this.showToast('Origen eliminado.', 'info');
  }

  /* --------------------------------------------------------------------------
     Database of Saved Targets, Visibility & Comparison Engine
     -------------------------------------------------------------------------- */

  openCreateTargetModal(target) {
    this.editingTargetId = null;
    this.currentModalMediaList = [];
    if (this.modalTargetTitle) this.modalTargetTitle.innerText = 'Guardar Punto en Base de Datos';
    if (this.targetEditIdInput) this.targetEditIdInput.value = '';
    if (this.targetNameInput) this.targetNameInput.value = `Objetivo ${this.markersManager.savedTargets.length + 1}`;
    if (this.targetModalLat) this.targetModalLat.value = target.lat ? target.lat.toFixed(6) : '';
    if (this.targetModalLng) this.targetModalLng.value = target.lng ? target.lng.toFixed(6) : '';
    const accVal = target.accuracyMeters || target.accuracy || 0;
    if (this.targetModalAccuracy) this.targetModalAccuracy.value = `±${Number(accVal).toFixed(1)} m`;
    if (this.targetDescInput) this.targetDescInput.value = target.notes || '';
    if (this.btnDeleteFromModal) this.btnDeleteFromModal.classList.add('hidden');

    this.selectColorInModal(this.markersManager.presetColors[0].hex);
    this.renderModalMediaPreviews();
    this.modalSaveTarget.classList.remove('hidden');
  }

  async openEditTargetModal(targetId) {
    const target = this.markersManager.getTargetById(targetId);
    if (!target) return;

    this.editingTargetId = targetId;
    // Resolve full media items from IndexedDB if available
    const rawMedia = Array.isArray(target.mediaList) ? target.mediaList : [];
    this.currentModalMediaList = await Promise.all(
      rawMedia.map(async (m) => {
        const stored = m && m.id ? await this.offlineManager.getMedia(m.id) : null;
        return stored ? { ...m, ...stored } : { ...m };
      })
    );

    if (this.modalTargetTitle) this.modalTargetTitle.innerText = 'Editar Punto Guardado';
    if (this.targetEditIdInput) this.targetEditIdInput.value = targetId;
    if (this.targetNameInput) this.targetNameInput.value = target.name || '';
    if (this.targetCategoryInput) this.targetCategoryInput.value = target.category || 'target';
    if (this.targetModalLat) this.targetModalLat.value = target.lat.toFixed(6);
    if (this.targetModalLng) this.targetModalLng.value = target.lng.toFixed(6);
    if (this.targetModalAccuracy) this.targetModalAccuracy.value = `±${target.accuracy ? target.accuracy.toFixed(1) : 0.0} m`;
    if (this.targetDescInput) this.targetDescInput.value = target.description || '';
    if (this.btnDeleteFromModal) {
      this.btnDeleteFromModal.classList.remove('hidden');
      this.btnDeleteFromModal.onclick = () => {
        this.modalSaveTarget.classList.add('hidden');
        this.handleDeleteTarget(targetId, target.name);
      };
    }

    this.selectColorInModal(target.color || this.markersManager.presetColors[0].hex);
    this.renderModalMediaPreviews();
    this.modalSaveTarget.classList.remove('hidden');
  }

  selectColorInModal(colorHex) {
    this.selectedTargetColor = colorHex;
    if (this.targetColorInput) this.targetColorInput.value = colorHex;
    this.targetColorSwatches.forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-color').toLowerCase() === colorHex.toLowerCase());
    });
  }

  renderModalMediaPreviews() {
    if (!this.targetMediaPreviewContainer) return;
    if (this.currentModalMediaList.length === 0) {
      this.targetMediaPreviewContainer.innerHTML = `
        <div class="empty-media-hint">
          Sin archivos adjuntos. Usa <strong>"Adjuntar"</strong> o presiona <strong>Ctrl + V</strong>.
        </div>
      `;
      return;
    }

    this.targetMediaPreviewContainer.innerHTML = this.currentModalMediaList.map((m, idx) => {
      const previewSrc = m.thumbUrl || m.dataUrl || '';
      const safeName = this.escapeHtml(m.name || 'archivo');
      return `
        <div class="media-thumb-item" title="Toca para ver ampliada" onclick="window.GeoApp.ui.openCurrentModalMediaViewer(${idx})">
          ${m.type && m.type.startsWith('video/') ? `
            <div class="media-video-thumb">🎥</div>
          ` : `
            <img src="${previewSrc}" alt="${safeName}" style="cursor: pointer;">
          `}
          <button type="button" class="btn-remove-media" title="Eliminar archivo" onclick="event.stopPropagation(); window.GeoApp.ui.removeModalMedia(${idx})">✕</button>
        </div>
      `;
    }).join('');
  }

  removeModalMedia(idx) {
    this.currentModalMediaList.splice(idx, 1);
    this.renderModalMediaPreviews();
  }

  /* --------------------------------------------------------------------------
     Fullscreen Image Viewer (Lightbox) with IndexedDB Full-Res Loading
     -------------------------------------------------------------------------- */

  async openImageViewer(itemsOrUrl, startIndex = 0, titlePrefix = 'Visualizador de Fotos') {
    if (!itemsOrUrl) return;

    let rawItems = [];
    if (Array.isArray(itemsOrUrl)) {
      rawItems = itemsOrUrl.filter((item) => !!(item && (item.id || item.dataUrl || item.thumbUrl || item.thumbnail || typeof item === 'string')));
    } else if (typeof itemsOrUrl === 'string') {
      rawItems = [{ dataUrl: itemsOrUrl, name: titlePrefix || 'Foto' }];
    } else if (typeof itemsOrUrl === 'object') {
      rawItems = [itemsOrUrl];
    }

    if (rawItems.length === 0) return;

    const resolvedItems = await Promise.all(
      rawItems.map(async (item) => {
        if (typeof item === 'string') return item;
        if (!item.dataUrl && item.id) {
          const fromDb = await this.offlineManager.getMedia(item.id);
          if (fromDb && fromDb.dataUrl) {
            return { ...item, dataUrl: fromDb.dataUrl, thumbUrl: fromDb.thumbUrl || item.thumbUrl };
          }
        }
        return item;
      })
    );

    this.activeGallery = {
      items: resolvedItems,
      currentIndex: Math.max(0, Math.min(startIndex, resolvedItems.length - 1)),
      titlePrefix: titlePrefix || 'Foto'
    };

    this.renderImageViewer();
    if (this.modalImageViewer) {
      this.modalImageViewer.classList.remove('hidden');
    }
  }

  closeImageViewer() {
    if (this.modalImageViewer) this.modalImageViewer.classList.add('hidden');
    this.activeGallery = null;
  }

  renderImageViewer() {
    if (!this.activeGallery || !this.activeGallery.items || this.activeGallery.items.length === 0) return;
    const { items, currentIndex, titlePrefix } = this.activeGallery;
    const currentItem = items[currentIndex];
    if (!currentItem) return;

    const src = typeof currentItem === 'string'
      ? currentItem
      : (currentItem.dataUrl || currentItem.thumbUrl || currentItem.thumbnail || '');
    const name = typeof currentItem === 'string' ? '' : (currentItem.name || '');

    if (this.imageViewerImg) {
      this.imageViewerImg.src = src;
      this.imageViewerImg.alt = name || `Foto ${currentIndex + 1}`;
    }

    if (this.imageViewerTitle) {
      this.imageViewerTitle.innerText = name
        ? `${titlePrefix ? `${titlePrefix} • ` : ''}${name}`
        : (titlePrefix || `Foto ${currentIndex + 1}`);
    }

    if (this.imageViewerCounter) {
      this.imageViewerCounter.innerText = `${currentIndex + 1} / ${items.length}`;
      this.imageViewerCounter.style.display = items.length > 1 ? 'inline-block' : 'none';
    }

    if (this.btnPrevImage) this.btnPrevImage.classList.toggle('hidden', items.length <= 1);
    if (this.btnNextImage) this.btnNextImage.classList.toggle('hidden', items.length <= 1);

    if (this.imageViewerThumbs) {
      if (items.length <= 1) {
        this.imageViewerThumbs.classList.add('hidden');
        this.imageViewerThumbs.innerHTML = '';
      } else {
        this.imageViewerThumbs.classList.remove('hidden');
        this.imageViewerThumbs.innerHTML = items.map((item, idx) => {
          const tSrc = typeof item === 'string' ? item : (item.thumbUrl || item.thumbnail || item.dataUrl || '');
          const isActive = idx === currentIndex;
          return `
            <div class="image-viewer-thumb-item ${isActive ? 'active' : ''}" onclick="window.GeoApp.ui.setImageViewerIndex(${idx})">
              <img src="${tSrc}" alt="Miniatura ${idx + 1}" loading="lazy">
            </div>
          `;
        }).join('');

        const activeThumb = this.imageViewerThumbs.querySelector('.image-viewer-thumb-item.active');
        if (activeThumb) {
          activeThumb.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      }
    }
  }

  prevImageViewer() {
    if (!this.activeGallery || this.activeGallery.items.length <= 1) return;
    const total = this.activeGallery.items.length;
    this.activeGallery.currentIndex = (this.activeGallery.currentIndex - 1 + total) % total;
    this.renderImageViewer();
  }

  nextImageViewer() {
    if (!this.activeGallery || this.activeGallery.items.length <= 1) return;
    const total = this.activeGallery.items.length;
    this.activeGallery.currentIndex = (this.activeGallery.currentIndex + 1) % total;
    this.renderImageViewer();
  }

  setImageViewerIndex(idx) {
    if (!this.activeGallery || !this.activeGallery.items) return;
    if (idx >= 0 && idx < this.activeGallery.items.length) {
      this.activeGallery.currentIndex = idx;
      this.renderImageViewer();
    }
  }

  openSavedTargetMediaViewer(targetId, mediaIdx = 0) {
    const target = this.markersManager.getTargetById(targetId);
    if (!target || !target.mediaList || target.mediaList.length === 0) return;
    this.openImageViewer(target.mediaList, mediaIdx, target.name);
  }

  openCurrentModalMediaViewer(mediaIdx = 0) {
    if (!this.currentModalMediaList || this.currentModalMediaList.length === 0) return;
    const name = (this.targetNameInput ? this.targetNameInput.value.trim() : '') || 'Foto';
    this.openImageViewer(this.currentModalMediaList, mediaIdx, name);
  }

  async handleConfirmSaveOrEditTarget() {
    const name = this.targetNameInput.value.trim();
    const lat = parseFloat(this.targetModalLat.value);
    const lng = parseFloat(this.targetModalLng.value);
    const category = this.targetCategoryInput.value;
    const description = this.targetDescInput.value.trim();
    const color = this.selectedTargetColor;

    if (!name || isNaN(lat) || isNaN(lng)) {
      this.showToast('Por favor completa el nombre y las coordenadas.', 'error');
      return;
    }

    const targetId = this.editingTargetId || `target_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;

    // Save full media exclusively in IndexedDB
    for (const item of this.currentModalMediaList) {
      if (item && item.dataUrl) {
        await this.offlineManager.saveMedia({
          ...item,
          targetId
        });
      }
    }

    if (this.editingTargetId) {
      const updated = this.markersManager.updateTarget(this.editingTargetId, {
        name,
        lat,
        lng,
        category,
        color,
        description,
        mediaList: this.currentModalMediaList
      });
      if (updated) await this.offlineManager.saveTarget(updated);
      this.showToast(`Punto "${name}" actualizado.`, 'success');
    } else {
      const accuracy = this.currentCalculation && this.currentCalculation.target
        ? (this.currentCalculation.target.accuracyMeters || this.currentCalculation.target.accuracy || 0)
        : 0;

      const created = this.markersManager.addTarget({
        id: targetId,
        name,
        lat,
        lng,
        accuracy,
        category,
        color,
        description,
        originsCount: this.markersManager.origins ? this.markersManager.origins.length : 0,
        originsSnapshot: JSON.parse(JSON.stringify(this.markersManager.origins)),
        mediaList: this.currentModalMediaList
      });
      await this.offlineManager.saveTarget(created);
      this.showToast(`Punto "${name}" guardado permanentemente.`, 'success');
    }

    this.modalSaveTarget.classList.add('hidden');
    this.renderSavedTargetsList();
    this.updateBackupStatusUI();
  }

  toggleAllSavedTargetsVisibility() {
    const targets = this.markersManager.savedTargets;
    if (targets.length === 0) {
      this.showToast('No hay puntos guardados en la base de datos.', 'info');
      return;
    }

    const anyVisible = targets.some((t) => t.visible !== false);
    const newVis = !anyVisible;
    this.markersManager.setAllTargetsVisibility(newVis);

    // Sync Map Layers checkbox
    this.markersManager.settings.showSavedTargets = true;
    if (this.checkVisTargets) this.checkVisTargets.checked = true;
    this.mapController.setLayerVisibility('savedTargets', true);

    this.renderSavedTargetsList();
    this.showToast(newVis ? 'Todos los marcadores mostrados.' : 'Marcadores guardados ocultados del mapa.', 'info');
  }

  toggleSingleTargetVisibility(targetId) {
    const state = this.markersManager.toggleTargetVisibility(targetId);
    this.renderSavedTargetsList();
    this.showToast(state ? 'Marcador visible en el mapa.' : 'Marcador ocultado del mapa.', 'info');
  }

  toggleTargetCompare(targetId) {
    this.markersManager.toggleTargetComparisonSelection(targetId);
    this.renderSavedTargetsList();
  }

  /**
   * Unified Saved Targets List & Map Renderer (handles search, color filter, visibility & compare mode)
   */
  renderSavedTargetsList() {
    if (!this.savedMarkersList) return;
    const query = this.inputSearchSaved ? this.inputSearchSaved.value : '';
    const targets = this.markersManager.getFilteredTargets(query);
    const totalCount = this.markersManager.savedTargets.length;

    if (this.savedCountEl) this.savedCountEl.innerText = totalCount;
    if (this.databaseCountHelper) {
      this.databaseCountHelper.innerText = targets.length === totalCount
        ? `${totalCount} en base de datos`
        : `${targets.length} de ${totalCount} visibles`;
    }
    this.syncColorFilterUI();

    const allVis = this.markersManager.savedTargets.some((t) => t.visible !== false);
    if (this.btnToggleAllTargetsVis) {
      this.btnToggleAllTargetsVis.innerText = allVis ? '👁️ Ocultar Todos' : '👁️ Mostrar Todos';
    }

    // Keep map synced with current filtered targets
    this.mapController.renderSavedTargets(
      targets,
      (id) => this.openEditTargetModal(id),
      (id, name) => this.handleDeleteTarget(id, name),
      (id) => this.handleReviewTarget(id)
    );

    if (targets.length === 0) {
      this.savedMarkersList.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📁</div>
          <p>${totalCount === 0 ? 'No hay puntos guardados todavía.' : 'No se encontraron puntos con los filtros aplicados.'}</p>
          <small>${totalCount === 0 ? 'Cuando calcules un objetivo, podrás guardarlo aquí.' : 'Prueba limpiando la búsqueda o eligiendo "Todos".'}</small>
        </div>
      `;
      this.updateComparisonCard();
      return;
    }

    this.savedMarkersList.innerHTML = targets.map((t) => {
      const isSelectedForComp = this.markersManager.selectedForComparison.includes(t.id);
      const isVisible = t.visible !== false;
      const safeId = this.escapeHtml(t.id);
      const safeName = this.escapeHtml(t.name);
      const safeDesc = this.escapeHtml(t.description || 'Sin notas de campo.');
      const mediaBadge = t.mediaList && t.mediaList.length > 0
        ? `<span class="badge badge-info" style="cursor: pointer;" data-action="view-media" data-id="${safeId}" title="Ver fotos">📷 ${t.mediaList.length}</span>`
        : '';
      const originsBadge = t.originsCount
        ? `<span class="badge badge-secondary" title="${t.originsCount} orígenes usados">📍 ${t.originsCount}</span>`
        : '';

      return `
        <div class="saved-target-card ${isSelectedForComp ? 'selected-for-comparison' : ''} ${!isVisible ? 'target-card-hidden' : ''}" style="border-left-color: ${t.color || '#0284c7'};">
          <div class="saved-card-header">
            <div class="saved-card-title-group" data-action="pan-target" data-id="${safeId}">
              ${this.isCompareMode ? `
                <input type="checkbox" class="comp-checkbox" ${isSelectedForComp ? 'checked' : ''} data-action="toggle-compare" data-id="${safeId}">
              ` : ''}
              <span class="dot-color-badge" style="background: ${t.color || '#0284c7'};"></span>
              <strong>${safeName}</strong>
            </div>
            <div class="saved-card-chips">
              <button class="btn-icon-tiny" title="${isVisible ? 'Ocultar en mapa' : 'Mostrar en mapa'}" data-action="toggle-vis" data-id="${safeId}">
                ${isVisible ? '👁️' : '🚫'}
              </button>
              <span class="badge badge-success">±${t.accuracy ? t.accuracy.toFixed(1) : 0}m</span>
              ${originsBadge}
              ${mediaBadge}
            </div>
          </div>
          <p class="saved-card-desc">${safeDesc}</p>
          <div class="saved-card-footer">
            <span class="font-mono font-tiny">${t.lat.toFixed(5)}, ${t.lng.toFixed(5)}</span>
            <div class="saved-card-actions">
              <button class="btn btn-xs btn-outline" data-action="review-target" data-id="${safeId}" title="Cargar medición">🔄</button>
              <button class="btn btn-xs btn-secondary" data-action="pan-target" data-id="${safeId}">Ver</button>
              <button class="btn btn-xs btn-primary" data-action="edit-target" data-id="${safeId}">Editar</button>
              <button class="btn btn-xs btn-outline-danger" data-action="del-target" data-id="${safeId}" title="Eliminar (Doble seguridad)">🗑️</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    this.updateComparisonCard();
  }

  /* --------------------------------------------------------------------------
     Two-Step Safety Deletion Confirmation
     -------------------------------------------------------------------------- */

  handleDeleteTarget(id, name = '') {
    this.openDeleteConfirmModal(id, name);
  }

  openDeleteConfirmModal(targetId, targetName = '') {
    this.pendingDeleteTargetId = targetId;
    const target = this.markersManager.getTargetById(targetId);
    const resolvedName = targetName || (target ? target.name : 'Marcador');

    if (this.deleteStep1) this.deleteStep1.classList.remove('hidden');
    if (this.deleteStep2) this.deleteStep2.classList.add('hidden');
    if (this.deleteFooterStep1) this.deleteFooterStep1.classList.remove('hidden');
    if (this.deleteFooterStep2) this.deleteFooterStep2.classList.add('hidden');

    if (this.deleteTargetNameStep1) this.deleteTargetNameStep1.innerText = `"${resolvedName}"`;
    if (this.deleteTargetNameStep2) this.deleteTargetNameStep2.innerText = `"${resolvedName}"`;

    if (target) {
      if (this.deleteTargetCoords) this.deleteTargetCoords.innerText = `${target.lat.toFixed(6)}, ${target.lng.toFixed(6)}`;
      if (this.deleteTargetMediaCount) this.deleteTargetMediaCount.innerText = `${target.mediaList ? target.mediaList.length : 0} archivo(s)`;
      if (this.deleteTargetDate) this.deleteTargetDate.innerText = target.createdAt ? new Date(target.createdAt).toLocaleString() : 'Fecha no registrada';
    }

    if (this.modalDeleteConfirm) this.modalDeleteConfirm.classList.remove('hidden');
  }

  proceedDeleteStep2() {
    if (this.deleteStep1) this.deleteStep1.classList.add('hidden');
    if (this.deleteStep2) this.deleteStep2.classList.remove('hidden');
    if (this.deleteFooterStep1) this.deleteFooterStep1.classList.add('hidden');
    if (this.deleteFooterStep2) this.deleteFooterStep2.classList.remove('hidden');
  }

  async executeFinalDelete() {
    if (!this.pendingDeleteTargetId) return;
    const id = this.pendingDeleteTargetId;
    const target = this.markersManager.getTargetById(id);

    if (target && Array.isArray(target.mediaList)) {
      for (const m of target.mediaList) {
        if (m && m.id) await this.offlineManager.deleteMedia(m.id);
      }
    }

    this.markersManager.removeTarget(id);
    await this.offlineManager.deleteTarget(id);

    if (this.modalDeleteConfirm) this.modalDeleteConfirm.classList.add('hidden');
    this.pendingDeleteTargetId = null;

    this.renderSavedTargetsList();
    this.updateBackupStatusUI();
    this.showToast('Ubicación eliminada permanentemente.', 'info');
  }

  updateComparisonCard() {
    if (!this.comparisonCard || !this.comparisonBody) return;
    const selected = this.markersManager.selectedForComparison;

    if (selected.length < 2) {
      this.mapController.clearComparison();
      if (this.isCompareMode) {
        this.comparisonCard.classList.remove('hidden');
        this.comparisonBody.innerHTML = `
          <p class="helper-text">Selecciona <strong>2 puntos</strong> de la lista para ver su distancia geodésica, azimut y comparativa.</p>
        `;
      } else {
        this.comparisonCard.classList.add('hidden');
      }
      return;
    }

    const comp = this.markersManager.compareTargets(selected[0], selected[1]);
    if (!comp) return;

    this.comparisonCard.classList.remove('hidden');
    this.comparisonBody.innerHTML = `
      <div class="comparison-grid">
        <div class="comp-pair-names">
          <strong>${this.escapeHtml(comp.targetA.name)}</strong> ↔ <strong>${this.escapeHtml(comp.targetB.name)}</strong>
        </div>
        <div class="comp-stat-row">
          <span>📏 Distancia Directa:</span>
          <strong class="font-mono" style="color: var(--accent-primary);">
            ${comp.distanceMeters >= 1000 ? `${comp.distanceKm.toFixed(2)} km` : `${comp.distanceMeters.toFixed(1)} m`}
          </strong>
        </div>
        <div class="comp-stat-row">
          <span>🧭 Rumbo / Azimut:</span>
          <strong class="font-mono">${comp.bearingDeg.toFixed(1)}° (${comp.bearingText})</strong>
        </div>
        <div class="comp-stat-row">
          <span>🎯 Dif. de Precisión:</span>
          <span class="font-mono">±${comp.accuracyDelta.toFixed(1)} m</span>
        </div>
      </div>
      <div style="margin-top: 8px; display: flex; gap: 6px;">
        <button class="btn btn-xs btn-primary btn-block" onclick="window.GeoApp.ui.highlightComparisonOnMap('${this.escapeHtml(selected[0])}', '${this.escapeHtml(selected[1])}')">
          ⛶ Ver Línea y Ajustar en Mapa
        </button>
      </div>
    `;

    this.mapController.renderComparison(comp.targetA, comp.targetB, comp);
  }

  highlightComparisonOnMap(idA, idB) {
    const comp = this.markersManager.compareTargets(idA, idB);
    if (comp) {
      this.mapController.renderComparison(comp.targetA, comp.targetB, comp);
      this.showToast(`Distancia: ${comp.distanceMeters >= 1000 ? `${comp.distanceKm.toFixed(2)} km` : `${comp.distanceMeters.toFixed(1)} m`}`, 'success');
    }
  }

  ensureSidebarOpen() {
    if (!this.sidebar) return;
    this.sidebar.classList.remove('closed');
    this.sidebar.classList.add('open');
    if (window.innerWidth <= 860 && this.sidebarBackdrop) {
      this.sidebarBackdrop.classList.add('active');
    }
  }

  panToSavedTarget(id) {
    const t = this.markersManager.getTargetById(id);
    if (t) this.mapController.setView(t.lat, t.lng, 16);
  }

  setColorFilter(color) {
    const current = (this.markersManager.activeColorFilter || 'all').toLowerCase();
    const target = (color || 'all').toLowerCase();

    if (target === 'all' || current === target) {
      this.markersManager.activeColorFilter = 'all';
    } else {
      this.markersManager.activeColorFilter = color;
    }

    this.renderSavedTargetsList();

    const active = this.markersManager.activeColorFilter;
    if (active === 'all' || !active) {
      this.showToast('Mostrando todos los marcadores.', 'info');
    } else {
      const pc = this.markersManager.presetColors.find((c) => c.hex.toLowerCase() === active.toLowerCase());
      this.showToast(`Filtrado por color ${pc ? pc.name : active}.`, 'info');
    }
  }

  syncColorFilterUI() {
    const activeColor = (this.markersManager.activeColorFilter || 'all').toLowerCase();
    if (!this.savedColorFilters) return;
    this.savedColorFilters.querySelectorAll('button').forEach((btn) => {
      const btnColor = (btn.getAttribute('data-color') || '').toLowerCase();
      btn.classList.toggle('active', activeColor === 'all' || !activeColor ? btnColor === 'all' : btnColor === activeColor);
    });
  }

  /* --------------------------------------------------------------------------
     Visual Backup & Export Center (JSON, GeoJSON, KML, GPX, Preview Import)
     -------------------------------------------------------------------------- */

  updateBackupStatusUI() {
    const status = this.markersManager.getBackupStatus();

    if (this.backupStatusDot) {
      this.backupStatusDot.className = `backup-dot backup-dot-${status.level}`;
    }

    if (this.settingsBackupSummary) {
      const dateStr = status.lastBackupAt
        ? new Date(status.lastBackupAt).toLocaleString()
        : 'Nunca';
      this.settingsBackupSummary.innerHTML = `
        <strong>Estado:</strong> ${this.escapeHtml(status.label)}<br>
        <span>Último respaldo: ${this.escapeHtml(dateStr)}</span>
      `;
    }

    if (this.backupStatusBanner) {
      this.backupStatusBanner.className = `backup-status-banner status-${status.level}`;
      if (this.backupBannerIcon) {
        this.backupBannerIcon.innerText = status.level === 'ok' ? '✅' : (status.level === 'warn' ? '⚠️' : '🚨');
      }
      if (this.backupBannerTitle) {
        this.backupBannerTitle.innerText = status.label;
      }
      if (this.backupBannerSubtitle) {
        this.backupBannerSubtitle.innerText = status.lastBackupAt
          ? `Último respaldo: ${new Date(status.lastBackupAt).toLocaleString()}`
          : 'Exporta un archivo JSON para resguardar tus puntos en otro dispositivo o nube.';
      }
    }
  }

  async openBackupCenter() {
    this.clearImportPreview();
    this.updateBackupStatusUI();
    await this.updateBackupCenterInventory();
    if (this.modalBackups) {
      this.modalBackups.classList.remove('hidden');
    }
  }

  closeBackupCenter() {
    if (this.modalBackups) this.modalBackups.classList.add('hidden');
    this.clearImportPreview();
  }

  async updateBackupCenterInventory() {
    if (this.bkpStatTargets) this.bkpStatTargets.innerText = this.markersManager.savedTargets.length;
    if (this.bkpStatOrigins) this.bkpStatOrigins.innerText = this.markersManager.origins.length;
    if (this.bkpStatPresets) this.bkpStatPresets.innerText = this.markersManager.presetOrigins.length;

    const mediaStats = await this.offlineManager.getMediaStorageStats();
    if (this.bkpStatMedia) {
      this.bkpStatMedia.innerText = `${mediaStats.count} (${this.formatBytes(mediaStats.totalBytes)})`;
    }

    if (this.backupHistoryList) {
      const history = this.markersManager.backupMeta.history || [];
      if (history.length === 0) {
        this.backupHistoryList.innerHTML = '<div class="helper-text">Sin respaldos ni importaciones registradas aún.</div>';
      } else {
        this.backupHistoryList.innerHTML = history.map((h) => `
          <div class="backup-history-item">
            <div>
              <strong>${h.action === 'export' ? '📤 Exportación' : '📥 Importación'} (${this.escapeHtml(h.format)})</strong><br>
              <span style="color: var(--text-secondary);">${this.escapeHtml(h.summary)}</span>
            </div>
            <span style="color: var(--text-muted); font-size: 10.5px;">${new Date(h.timestamp).toLocaleDateString()}</span>
          </div>
        `).join('');
      }
    }
  }

  async handleExportBackupJSON() {
    const includeMedia = this.checkBackupIncludeMedia ? this.checkBackupIncludeMedia.checked : true;
    let resolvedMediaMap = null;
    if (includeMedia) {
      const allMedia = await this.offlineManager.getAllMedia();
      resolvedMediaMap = new Map(allMedia.map((m) => [m.id, m]));
    }

    const backup = this.markersManager.exportAllData({ includeMedia, resolvedMediaMap });
    const filename = `veemaps_respaldo_${new Date().toISOString().slice(0, 10)}_${Date.now()}.json`;
    this.downloadFile(JSON.stringify(backup, null, 2), filename, 'application/json');

    this.markersManager.recordBackupAction(
      'export',
      'JSON',
      `${backup.savedTargets.length} puntos, ${backup.origins.length} orígenes, ${backup.presetOrigins.length} favoritos`
    );
    this.updateBackupStatusUI();
    await this.updateBackupCenterInventory();
    this.showToast('Copia de seguridad completa descargada.', 'success');
  }

  handleExportGeoJSON() {
    const geojson = this.markersManager.exportToGeoJSON();
    this.downloadFile(JSON.stringify(geojson, null, 2), `veemaps_mapa_${Date.now()}.geojson`, 'application/geo+json');
    this.markersManager.recordBackupAction('export', 'GeoJSON', `${geojson.features.length} elementos exportados`);
    this.updateBackupStatusUI();
    this.updateBackupCenterInventory();
    this.showToast('Datos exportados en formato GeoJSON.', 'success');
  }

  handleExportKML() {
    const kml = this.markersManager.exportToKML();
    this.downloadFile(kml, `veemaps_google_earth_${Date.now()}.kml`, 'application/vnd.google-earth.kml+xml');
    this.markersManager.recordBackupAction('export', 'KML', `${this.markersManager.savedTargets.length} puntos, ${this.markersManager.origins.length} orígenes`);
    this.updateBackupStatusUI();
    this.updateBackupCenterInventory();
    this.showToast('Archivo KML para Google Earth exportado.', 'success');
  }

  handleExportGPX() {
    const gpx = this.markersManager.exportToGPX();
    this.downloadFile(gpx, `veemaps_waypoints_${Date.now()}.gpx`, 'application/gpx+xml');
    this.markersManager.recordBackupAction('export', 'GPX', `${this.markersManager.savedTargets.length + this.markersManager.origins.length} waypoints`);
    this.updateBackupStatusUI();
    this.updateBackupCenterInventory();
    this.showToast('Archivo GPX exportado.', 'success');
  }

  showImportPreview(analysis) {
    this.pendingImportAnalysis = analysis;
    if (!this.importPreviewCard) return;
    this.importPreviewCard.classList.remove('hidden');
    if (this.importPreviewFormat) {
      this.importPreviewFormat.innerText = `📄 Detectado: ${analysis.format}`;
    }
    if (this.importPreviewStats) {
      const pills = [];
      if (analysis.targetsNew > 0) pills.push(`<span class="badge badge-success">+${analysis.targetsNew} puntos nuevos</span>`);
      if (analysis.targetsUpdate > 0) pills.push(`<span class="badge badge-info">~${analysis.targetsUpdate} actualizar</span>`);
      if (analysis.originsNew > 0) pills.push(`<span class="badge badge-info">+${analysis.originsNew} orígenes</span>`);
      if (analysis.presetsNew > 0) pills.push(`<span class="badge badge-secondary">+${analysis.presetsNew} favoritos</span>`);
      if (analysis.mediaCount > 0) pills.push(`<span class="badge badge-secondary">📷 ${analysis.mediaCount} fotos</span>`);
      this.importPreviewStats.innerHTML = pills.join('');
    }
    if (this.importPreviewSamples) {
      this.importPreviewSamples.innerText = analysis.sampleNames.length > 0
        ? `Ejemplos: ${analysis.sampleNames.join(', ')}${analysis.targetsTotal > analysis.sampleNames.length ? '...' : ''}`
        : 'Listo para importar.';
    }
  }

  clearImportPreview() {
    this.pendingImportAnalysis = null;
    if (this.importPreviewCard) this.importPreviewCard.classList.add('hidden');
  }

  async applyPendingImport() {
    if (!this.pendingImportAnalysis) return;
    const analysis = this.pendingImportAnalysis;
    const modeRadio = document.querySelector('input[name="import-mode"]:checked');
    const mergeMode = !modeRadio || modeRadio.value === 'merge';

    if (!mergeMode) {
      if (!confirm('⚠️ ¿Reemplazar TODOS tus puntos actuales con los del respaldo? Esta acción sustituirá tu lista actual.')) {
        return;
      }
      await this.offlineManager.clearAllMediaAndTargets();
    }

    const res = this.markersManager.importAllData(analysis.rawData, { merge: mergeMode });
    if (!res || !res.success) {
      this.showToast('Error al aplicar la importación.', 'error');
      return;
    }

    // Restore any embedded media directly into IndexedDB
    if (Array.isArray(res.restoredMediaItems) && res.restoredMediaItems.length > 0) {
      for (const m of res.restoredMediaItems) {
        await this.offlineManager.saveMedia(m);
      }
    }

    this.markersManager.recordBackupAction(
      'import',
      analysis.format,
      `+${res.targetsAdded} puntos, ${res.targetsUpdated} actualizados, +${res.originsAdded} orígenes`
    );

    this.clearImportPreview();
    this.refreshCalculations();
    this.renderSavedTargetsList();
    this.updateBackupStatusUI();
    await this.updateBackupCenterInventory();

    const parts = [];
    if (res.targetsAdded > 0) parts.push(`+${res.targetsAdded} puntos`);
    if (res.targetsUpdated > 0) parts.push(`${res.targetsUpdated} actualizados`);
    if (res.originsAdded > 0) parts.push(`+${res.originsAdded} orígenes`);
    if (res.presetsAdded > 0) parts.push(`+${res.presetsAdded} favoritos`);
    const detail = parts.length > 0 ? ` (${parts.join(', ')})` : '';
    this.showToast(`✓ Importación completada${detail}. Total: ${res.totalTargets} puntos.`, 'success');
  }

  /* --------------------------------------------------------------------------
     Offline Downloader Handlers
     -------------------------------------------------------------------------- */

  async updateOfflineStatusBadge() {
    if (!this.offlineBadge) return;
    const online = this.offlineManager.isOnline;
    const cached = await this.offlineManager.getCachedTileCount();
    if (!online) {
      this.offlineBadge.innerText = cached > 0 ? `Offline (${cached})` : 'Sin Red';
      this.offlineBadge.className = 'badge badge-info';
    } else {
      this.offlineBadge.innerText = cached > 0 ? `${cached} tiles` : 'Online';
      this.offlineBadge.className = 'badge badge-success';
    }
  }

  async updateOfflineEstimate() {
    let bounds;
    if (this.selectedZonePreset === 'managua-core') {
      bounds = { minLat: 12.0600, maxLat: 12.1800, minLng: -86.3400, maxLng: -86.1900 };
    } else if (this.selectedZonePreset === 'current-view') {
      const mapBounds = this.mapController.getBounds();
      bounds = {
        minLat: mapBounds.getSouth(),
        maxLat: mapBounds.getNorth(),
        minLng: mapBounds.getWest(),
        maxLng: mapBounds.getEast()
      };
    } else if (this.selectedZonePreset === 'custom-box' && this.customSelectedBounds) {
      bounds = {
        minLat: this.customSelectedBounds.getSouth(),
        maxLat: this.customSelectedBounds.getNorth(),
        minLng: this.customSelectedBounds.getWest(),
        maxLng: this.customSelectedBounds.getEast()
      };
    } else {
      bounds = { minLat: 12.06, maxLat: 12.18, minLng: -86.34, maxLng: -86.19 };
    }

    const minZoom = parseInt(this.selectZoomMin.value, 10) || 12;
    const maxZoom = parseInt(this.selectZoomMax.value, 10) || 15;

    const estimate = this.offlineManager.estimatePack(bounds, minZoom, maxZoom);
    if (this.estimateTileCount) this.estimateTileCount.innerText = `~${estimate.tileCount.toLocaleString()}`;
    if (this.estimateStorageSize) this.estimateStorageSize.innerText = `~${estimate.estimatedSizeMB} MB`;

    const cached = await this.offlineManager.getCachedTileCount();
    if (this.currentCachedCount) this.currentCachedCount.innerText = cached.toLocaleString();
  }

  async handleStartOfflineDownload() {
    let bounds;
    let name = 'Zona Personalizada';

    if (this.selectedZonePreset === 'managua-core') {
      name = 'Managua Completa';
      bounds = { minLat: 12.0600, maxLat: 12.1800, minLng: -86.3400, maxLng: -86.1900 };
    } else if (this.selectedZonePreset === 'current-view') {
      name = 'Vista Actual del Mapa';
      const mapBounds = this.mapController.getBounds();
      bounds = {
        minLat: mapBounds.getSouth(),
        maxLat: mapBounds.getNorth(),
        minLng: mapBounds.getWest(),
        maxLng: mapBounds.getEast()
      };
    } else if (this.customSelectedBounds) {
      name = 'Área Dibujada';
      bounds = {
        minLat: this.customSelectedBounds.getSouth(),
        maxLat: this.customSelectedBounds.getNorth(),
        minLng: this.customSelectedBounds.getWest(),
        maxLng: this.customSelectedBounds.getEast()
      };
    } else {
      bounds = { minLat: 12.06, maxLat: 12.18, minLng: -86.34, maxLng: -86.19 };
    }

    const minZoom = parseInt(this.selectZoomMin.value, 10) || 12;
    const maxZoom = parseInt(this.selectZoomMax.value, 10) || 15;
    const { layerKey, urlTemplate } = this.mapController.getCurrentLayerTemplate();

    this.downloadProgressWrap.classList.remove('hidden');
    this.btnStartDownload.classList.add('hidden');
    this.btnCancelDownload.classList.remove('hidden');

    try {
      await this.offlineManager.downloadZone({
        name,
        bounds,
        minZoom,
        maxZoom,
        layerKey,
        urlTemplate,
        onProgress: (progress) => {
          this.downloadProgressStatus.innerText = `Descargando: ${progress.downloaded} / ${progress.total} teselas (${progress.failed} errores)`;
          this.downloadProgressPercent.innerText = `${progress.percent}%`;
          this.downloadProgressFill.style.width = `${progress.percent}%`;
        }
      });

      this.showToast('¡Descarga offline completada con éxito!', 'success');
      this.updateOfflineEstimate();
      this.updateStoredPacksList();
      this.updateOfflineStatusBadge();
    } catch (e) {
      this.showToast(`Descarga interrumpida: ${e.message}`, 'error');
    } finally {
      this.btnStartDownload.classList.remove('hidden');
      this.btnCancelDownload.classList.add('hidden');
    }
  }

  async updateStoredPacksList() {
    if (!this.storedPacksList) return;
    const packs = await this.offlineManager.getStoredPacks();
    if (packs.length === 0) {
      this.storedPacksList.innerHTML = '<div class="pack-item empty-pack">No hay zonas descargadas aún.</div>';
      return;
    }

    this.storedPacksList.innerHTML = packs.map((p) => `
      <div class="pack-item">
        <div>
          <strong>${this.escapeHtml(p.name)}</strong><br>
          <small>${p.tileCount} teselas • Zoom ${p.minZoom}-${p.maxZoom}</small>
        </div>
        <button class="btn btn-xs btn-outline-danger" data-action="del-pack" data-id="${this.escapeHtml(p.id)}">Eliminar</button>
      </div>
    `).join('');
  }

  async deleteOfflinePack(id) {
    await this.offlineManager.deletePack(id);
    await this.updateStoredPacksList();
    await this.updateOfflineEstimate();
    await this.updateOfflineStatusBadge();
    this.showToast('Paquete offline y teselas eliminados.', 'info');
  }

  /* --------------------------------------------------------------------------
     Toast & Safe Download Helpers
     -------------------------------------------------------------------------- */

  showToast(message, type = 'info') {
    if (!this.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <div class="toast-content">${this.escapeHtml(message)}</div>
      <button class="toast-close" onclick="this.parentElement.remove()">✕</button>
    `;

    this.toastContainer.appendChild(toast);
    setTimeout(() => toast.classList.add('toast-show'), 10);
    setTimeout(() => {
      toast.classList.remove('toast-show');
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  downloadFile(content, fileName, contentType) {
    if (window.AndroidBridge && typeof window.AndroidBridge.shareFile === 'function') {
      window.AndroidBridge.shareFile(fileName, contentType, content);
      return;
    }

    const a = document.createElement('a');
    const file = new Blob([content], { type: contentType });
    const url = URL.createObjectURL(file);
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}

window.UIController = UIController;
