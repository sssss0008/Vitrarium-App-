/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { TerrariumEngine } from './scene/TerrariumEngine';
import { ControlDock } from './components/ControlDock';
import { FeatureAtlas } from './components/FeatureAtlas';
import { FEATURE_CATALOG_COUNT, type CatalogFeature } from './scene/featureCatalog';
import type { CameraPresetId, TerrariumState } from './types/terrarium';

const STORAGE_KEY = 'vitrarium-preferences-v3';
const FAV_KEY = 'vitrarium-favorites-v1';

const DEFAULT_STATE: TerrariumState = {
  timeOfDay: 10.4,
  autoCycle: false,
  syncRealClock: false,
  cycleSpeed: 0.45,
  weather: 'clear',
  weatherIntensity: 0.72,
  season: 'summer',
  biome: 'cloud-forest',
  vessel: 'cloche',
  seed: 42,
  growth: 1.0,
  domeLifted: false,
  autoOrbit: true,
  audioEnabled: false,
  placeMode: 'none',
  placedItems: [],
  overrides: {},
};

function loadInitialState(): TerrariumState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<TerrariumState>;
    return {
      ...DEFAULT_STATE,
      ...parsed,
      audioEnabled: false,
      placeMode: 'none',
      placedItems: Array.isArray(parsed.placedItems) ? parsed.placedItems : [],
      overrides: parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TerrariumEngine | null>(null);
  const [state, setState] = useState<TerrariumState>(loadInitialState);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [activeFeatureId, setActiveFeatureId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const placeModeRef = useRef(state.placeMode);
  placeModeRef.current = state.placeMode;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new TerrariumEngine(container, state, {
      onTimeTick: (hour) => {
        setState((prev) => ({ ...prev, timeOfDay: hour }));
      },
      onSelectNote: (noteId) => {
        setActiveNoteId(noteId);
      },
      onPlaceItem: (x, z) => {
        const kind = placeModeRef.current;
        if (kind === 'none') return;
        setState((prev) => ({
          ...prev,
          placedItems: [
            ...prev.placedItems,
            {
              id: Date.now() + Math.floor(Math.random() * 1000),
              kind,
              x,
              z,
              scale: 0.8 + Math.random() * 0.45,
              rotationY: Math.random() * Math.PI * 2,
            },
          ],
        }));
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.syncState(state);
    try {
      const { audioEnabled: _a, placeMode: _p, ...persistable } = state;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persistable));
    } catch {
      // Ignore storage errors
    }
  }, [state]);

  useEffect(() => {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage errors
    }
  }, [favorites]);

  const handlePatch = useCallback((patch: Partial<TerrariumState>) => {
    setState((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleApplyFeature = useCallback((feature: CatalogFeature) => {
    setActiveFeatureId(feature.id);
    setState((prev) => ({
      ...prev,
      ...feature.patch,
      overrides: feature.overrides ? { ...prev.overrides, ...feature.overrides } : prev.overrides,
    }));
    if (feature.camera) {
      engineRef.current?.goToCamera(feature.camera.position, feature.camera.target, feature.camera.fov ?? 36);
    }
    if (feature.mistBurst) {
      engineRef.current?.mistGlass();
    }
  }, []);

  const handleToggleFavorite = useCallback((id: string) => {
    setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const handleResetStyles = useCallback(() => {
    setActiveFeatureId(null);
    setState((prev) => ({
      ...prev,
      overrides: {},
      vessel: 'cloche',
      season: 'summer',
      growth: 1.0,
    }));
  }, []);

  const handleRegenerate = useCallback(() => {
    setState((prev) => ({
      ...prev,
      seed: (((prev.seed * 1664525 + 1013904223) >>> 0) % 99991) + 1,
      placedItems: [],
    }));
  }, []);

  const handleClearPlaced = useCallback(() => {
    setState((prev) => ({ ...prev, placedItems: [] }));
  }, []);

  const handleMistSpray = useCallback(() => {
    engineRef.current?.mistGlass();
  }, []);

  const handleCapturePhoto = useCallback(() => {
    engineRef.current?.capturePhoto();
  }, []);

  const handleSelectCamera = useCallback((id: CameraPresetId) => {
    engineRef.current?.goToPreset(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'h' || e.key === 'H') setDockCollapsed((c) => !c);
      else if (e.key === 'a' || e.key === 'A') setAtlasOpen((o) => !o);
      else if (e.code === 'Space') {
        e.preventDefault();
        setState((prev) => ({ ...prev, autoCycle: !prev.autoCycle, syncRealClock: false }));
      } else if (e.key === 'r' || e.key === 'R') {
        engineRef.current?.goToPreset('overview');
      } else if (e.key === 'Escape') {
        setActiveNoteId(null);
        setAtlasOpen(false);
        setState((prev) => ({ ...prev, placeMode: 'none' }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isDarkSky =
    state.timeOfDay < 6.4 || state.timeOfDay > 18.6 || state.weather === 'storm' || state.weather === 'rain';

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#1a222a]">
      <div
        ref={mountRef}
        className={`absolute inset-0 h-full w-full ${
          state.placeMode !== 'none' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
        aria-label="Interactive 3D glass terrarium canvas"
      />

      <ControlDock
        state={state}
        activeNoteId={activeNoteId}
        onDismissNote={() => setActiveNoteId(null)}
        onChange={handlePatch}
        onRegenerate={handleRegenerate}
        onClearPlaced={handleClearPlaced}
        onMistSpray={handleMistSpray}
        onCapturePhoto={handleCapturePhoto}
        onSelectCamera={handleSelectCamera}
        atlasOpen={atlasOpen}
        onToggleAtlas={() => setAtlasOpen((o) => !o)}
        catalogCount={FEATURE_CATALOG_COUNT}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((c) => !c)}
      />

      <FeatureAtlas
        open={atlasOpen}
        isDarkSky={isDarkSky}
        activeId={activeFeatureId}
        favorites={favorites}
        onClose={() => setAtlasOpen(false)}
        onApply={handleApplyFeature}
        onToggleFavorite={handleToggleFavorite}
        onResetStyles={handleResetStyles}
      />
    </main>
  );
}
