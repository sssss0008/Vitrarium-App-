import React, { useState } from 'react';
import {
  Sun,
  Moon,
  Sunrise,
  Sunset,
  CloudFog,
  CloudRain,
  CloudLightning,
  Snowflake,
  Play,
  Pause,
  Shuffle,
  Volume2,
  VolumeX,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  ArrowUpFromLine,
  Orbit,
  Camera,
  Droplets,
  Clock,
  X,
  Sprout,
  Flower2,
  Trash2,
  Library,
} from 'lucide-react';
import {
  BIOME_CONFIGS,
  CAMERA_PRESETS,
  FIELD_NOTES,
  formatHour,
  getTimePeriodLabel,
  SEASON_META,
  VESSEL_META,
  type BiomePreset,
  type CameraPresetId,
  type PlaceableKind,
  type SeasonMode,
  type TerrariumState,
  type VesselStyle,
  type WeatherMode,
} from '../types/terrarium';

interface ControlDockProps {
  state: TerrariumState;
  activeNoteId: string | null;
  onDismissNote: () => void;
  onChange: (patch: Partial<TerrariumState>) => void;
  onRegenerate: () => void;
  onClearPlaced: () => void;
  onMistSpray: () => void;
  onCapturePhoto: () => void;
  onSelectCamera: (id: CameraPresetId) => void;
  atlasOpen: boolean;
  onToggleAtlas: () => void;
  catalogCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const WEATHER_OPTIONS: Array<{ id: WeatherMode; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'clear', label: 'Clear', icon: Sun },
  { id: 'mist', label: 'Mist', icon: CloudFog },
  { id: 'rain', label: 'Rain', icon: CloudRain },
  { id: 'storm', label: 'Storm', icon: CloudLightning },
  { id: 'snow', label: 'Snow', icon: Snowflake },
];

const BIOME_ORDER: BiomePreset[] = ['cloud-forest', 'alpine-moss', 'twilight-grotto'];
const VESSEL_ORDER: VesselStyle[] = ['cloche', 'apothecary', 'wardian'];
const SEASON_ORDER: SeasonMode[] = ['spring', 'summer', 'autumn', 'winter'];
const PLACE_OPTIONS: Array<{ id: PlaceableKind; label: string }> = [
  { id: 'none', label: 'Inspect' },
  { id: 'fern', label: 'Fern' },
  { id: 'flower', label: 'Bloom' },
  { id: 'mushroom', label: 'Cap' },
  { id: 'rock', label: 'Stone' },
];

const TIME_PRESETS = [
  { label: 'Dawn', hour: 6.3, icon: Sunrise },
  { label: 'Noon', hour: 12.5, icon: Sun },
  { label: 'Dusk', hour: 18.8, icon: Sunset },
  { label: 'Night', hour: 23.0, icon: Moon },
];

export const ControlDock: React.FC<ControlDockProps> = ({
  state,
  activeNoteId,
  onDismissNote,
  onChange,
  onRegenerate,
  onClearPlaced,
  onMistSpray,
  onCapturePhoto,
  onSelectCamera,
  atlasOpen,
  onToggleAtlas,
  catalogCount,
  collapsed,
  onToggleCollapse,
}) => {
  const [activeTab, setActiveTab] = useState<'climate' | 'flora' | 'views'>('climate');
  const periodLabel = getTimePeriodLabel(state.timeOfDay);
  const isDarkSky =
    state.timeOfDay < 6.4 || state.timeOfDay > 18.6 || state.weather === 'storm' || state.weather === 'rain';

  const panelStyle = isDarkSky
    ? 'bg-[#12161b]/90 border-white/14 text-[#edf1f3]'
    : 'bg-[#f4f1ea]/92 border-black/12 text-[#1d221e]';

  const mutedText = isDarkSky ? 'text-[#9aa6ad]' : 'text-[#555e58]';
  const inactiveBtn = isDarkSky
    ? 'text-[#c2cdd3] hover:bg-white/10 hover:text-white'
    : 'text-[#3c4540] hover:bg-black/7 hover:text-[#141815]';
  const activeBtn = isDarkSky
    ? 'bg-[#c9a35d] text-[#111518] font-medium'
    : 'bg-[#26382c] text-[#f5f3ee] font-medium';
  const selectStyle = isDarkSky
    ? 'bg-[#1a2026] border-white/15 text-[#edf1f3]'
    : 'bg-[#ebe6db] border-black/12 text-[#1d221e]';

  const headerText = isDarkSky ? 'text-[#f2f4f5]' : 'text-[#1c231e]';
  const headerSub = isDarkSky ? 'text-[#aeb9bf]' : 'text-[#4d5750]';
  const note = activeNoteId ? FIELD_NOTES[activeNoteId] : null;

  return (
    <>
      {/* Minimal Editorial Brand Lockup (Top-Left, unboxed metadata) */}
      <header className="pointer-events-none fixed top-5 left-6 z-20 flex flex-col gap-0.5 select-none">
        <h1 className={`font-display text-[28px] sm:text-[32px] font-semibold leading-none tracking-[0.01em] ${headerText}`}>
          Vitrarium
        </h1>
        <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] tracking-[0.01em] ${headerSub}`}>
          <span>{BIOME_CONFIGS[state.biome].label}</span>
          <span aria-hidden="true">·</span>
          <span>{SEASON_META[state.season].label}</span>
          <span aria-hidden="true">·</span>
          <span>{periodLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">{formatHour(state.timeOfDay)}</span>
          {state.placeMode !== 'none' && (
            <>
              <span aria-hidden="true">·</span>
              <span className={isDarkSky ? 'text-[#e5c178]' : 'text-[#26382c]'}>
                Click terrain to place {state.placeMode}
              </span>
            </>
          )}
        </div>
      </header>

      {/* Top-Right Compact Action Icons */}
      <div className="fixed top-5 right-6 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleAtlas}
          title={`Browse ${catalogCount.toLocaleString()} interactive features (A)`}
          aria-expanded={atlasOpen}
          className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
            atlasOpen ? activeBtn : panelStyle
          }`}
        >
          <Library className="h-3.5 w-3.5" />
          <span>Atlas {catalogCount.toLocaleString()}</span>
        </button>
        <button
          type="button"
          onClick={onMistSpray}
          title="Mist glass interior"
          aria-label="Mist glass interior"
          className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors cursor-pointer ${panelStyle}`}
        >
          <Droplets className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Mist</span>
        </button>
        <button
          type="button"
          onClick={onCapturePhoto}
          title="Save snapshot PNG"
          aria-label="Save snapshot PNG"
          className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${panelStyle}`}
        >
          <Camera className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onChange({ audioEnabled: !state.audioEnabled })}
          title={state.audioEnabled ? 'Mute soundscape' : 'Enable soundscape'}
          aria-label={state.audioEnabled ? 'Mute soundscape' : 'Enable soundscape'}
          className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${panelStyle} ${state.audioEnabled ? (isDarkSky ? 'text-[#e5c178]' : 'text-[#26382c]') : ''}`}
        >
          {state.audioEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => onChange({ autoOrbit: !state.autoOrbit })}
          title={state.autoOrbit ? 'Stop turntable orbit' : 'Start turntable orbit'}
          aria-label={state.autoOrbit ? 'Stop turntable orbit' : 'Start turntable orbit'}
          className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${panelStyle} ${state.autoOrbit ? (isDarkSky ? 'text-[#e5c178]' : 'text-[#26382c]') : ''}`}
        >
          <Orbit className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectCamera('overview')}
          title="Reset camera (R)"
          aria-label="Reset camera"
          className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${panelStyle}`}
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>

      {/* Dismissible Editorial Botanical Field Note (bottom-left above dock) */}
      {note && !collapsed && (
        <aside className={`fixed left-6 bottom-[126px] z-20 w-[min(295px,86vw)] rounded-xl border p-4 shadow-lg ${panelStyle}`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-[20px] font-semibold leading-tight">{note.title}</h2>
              <p className={`text-[11px] italic mt-0.5 ${mutedText}`}>{note.latin}</p>
            </div>
            <button
              type="button"
              onClick={onDismissNote}
              aria-label="Close field note"
              className={`p-1 rounded-md transition-colors cursor-pointer ${inactiveBtn}`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="text-[12px] leading-relaxed mt-2.5 opacity-90">{note.body}</p>
          <p className={`text-[11px] mt-2 pt-2 border-t border-current/10 ${mutedText}`}>{note.care}</p>
        </aside>
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <div
        className={`fixed bottom-4 left-1/2 z-20 -translate-x-1/2 w-[min(940px,95vw)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          collapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
        }`}
      >
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-expanded={!collapsed}
            className={`flex items-center gap-1.5 rounded-t-lg border border-b-0 px-3.5 py-1 text-[11px] font-medium tracking-[0.02em] transition-colors cursor-pointer whitespace-nowrap ${panelStyle}`}
          >
            {collapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Show Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Hide Controls</span>
              </>
            )}
          </button>
        </div>

        <div className={`rounded-xl border px-4 py-2.5 shadow-xl ${panelStyle}`}>
          {/* Top quiet tab strip inside dock */}
          <div className="flex items-center justify-between gap-3 border-b border-current/10 pb-2 mb-2.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('climate')}
                className={`px-3 py-1 text-[11px] rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'climate' ? activeBtn : inactiveBtn
                }`}
              >
                Light & Weather
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('flora')}
                className={`px-3 py-1 text-[11px] rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'flora' ? activeBtn : inactiveBtn
                }`}
              >
                Flora & Vessel
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('views')}
                className={`px-3 py-1 text-[11px] rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'views' ? activeBtn : inactiveBtn
                }`}
              >
                Views
              </button>
            </div>
            <span className={`hidden sm:inline text-[11px] ${mutedText}`}>
              Click pond to ripple · Click plants for field notes
            </span>
          </div>

          {/* TAB 1: Light, Time, Weather & Local Clock */}
          {activeTab === 'climate' && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
              <div className="flex items-center gap-2.5 flex-1 min-w-[240px]">
                <button
                  type="button"
                  onClick={() => onChange({ autoCycle: !state.autoCycle, syncRealClock: false })}
                  title={state.autoCycle ? 'Pause cycle (Space)' : 'Play cycle (Space)'}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-current/15 cursor-pointer ${
                    state.autoCycle ? activeBtn : inactiveBtn
                  }`}
                >
                  {state.autoCycle ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ syncRealClock: !state.syncRealClock, autoCycle: false })}
                  title="Sync lighting to real local time"
                  className={`flex h-7 items-center gap-1 rounded-md border border-current/15 px-2 text-[11px] cursor-pointer whitespace-nowrap ${
                    state.syncRealClock ? activeBtn : inactiveBtn
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>Live</span>
                </button>

                <div className="flex flex-col gap-1 flex-1 min-w-[110px]">
                  <div className="flex items-center justify-between text-[11px] leading-none">
                    <span className={mutedText}>Solar Time</span>
                    <span className="font-mono-tabular font-medium">{formatHour(state.timeOfDay)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={0.05}
                    value={state.timeOfDay}
                    onChange={(e) => onChange({ timeOfDay: parseFloat(e.target.value), autoCycle: false, syncRealClock: false })}
                    className={`vitrarium-slider w-full ${isDarkSky ? 'text-[#c9a35d]' : 'text-[#26382c]'}`}
                    style={{
                      background: isDarkSky ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.18)',
                      height: '3px',
                      borderRadius: '999px',
                    }}
                  />
                </div>

                <div className="hidden sm:flex items-center gap-0.5">
                  {TIME_PRESETS.map((p) => {
                    const Icon = p.icon;
                    const active = Math.abs(state.timeOfDay - p.hour) < 0.7 && !state.syncRealClock;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => onChange({ timeOfDay: p.hour, autoCycle: false, syncRealClock: false })}
                        title={p.label}
                        className={`flex h-7 w-7 items-center justify-center rounded-md cursor-pointer ${
                          active ? activeBtn : inactiveBtn
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {WEATHER_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = state.weather === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChange({ weather: opt.id })}
                      className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] cursor-pointer whitespace-nowrap ${
                        active ? activeBtn : inactiveBtn
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
                {state.weather !== 'clear' && (
                  <input
                    type="range"
                    min={0.25}
                    max={1.0}
                    step={0.05}
                    value={state.weatherIntensity}
                    aria-label="Weather intensity"
                    onChange={(e) => onChange({ weatherIntensity: parseFloat(e.target.value) })}
                    className={`vitrarium-slider w-[64px] ml-1 ${isDarkSky ? 'text-[#c9a35d]' : 'text-[#26382c]'}`}
                    style={{
                      background: isDarkSky ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.18)',
                      height: '3px',
                      borderRadius: '999px',
                    }}
                  />
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Vessel Shape, Biome, Season, Growth, Place Tools */}
          {activeTab === 'flora' && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={state.biome}
                  aria-label="Biome"
                  onChange={(e) => onChange({ biome: e.target.value as BiomePreset })}
                  className={`h-7 rounded-md border px-2 text-[11px] font-medium cursor-pointer ${selectStyle}`}
                >
                  {BIOME_ORDER.map((id) => (
                    <option key={id} value={id}>{BIOME_CONFIGS[id].label}</option>
                  ))}
                </select>

                <select
                  value={state.vessel}
                  aria-label="Glass vessel shape"
                  onChange={(e) => onChange({ vessel: e.target.value as VesselStyle })}
                  className={`h-7 rounded-md border px-2 text-[11px] font-medium cursor-pointer ${selectStyle}`}
                >
                  {VESSEL_ORDER.map((id) => (
                    <option key={id} value={id}>{VESSEL_META[id].label}</option>
                  ))}
                </select>

                <select
                  value={state.season}
                  aria-label="Season"
                  onChange={(e) => onChange({ season: e.target.value as SeasonMode })}
                  className={`h-7 rounded-md border px-2 text-[11px] font-medium cursor-pointer ${selectStyle}`}
                >
                  {SEASON_ORDER.map((id) => (
                    <option key={id} value={id}>{SEASON_META[id].label}</option>
                  ))}
                </select>

                <div className="flex items-center gap-1.5 px-1.5" title="Flora growth stage">
                  <Sprout className={`h-3.5 w-3.5 ${mutedText}`} />
                  <input
                    type="range"
                    min={0.68}
                    max={1.15}
                    step={0.02}
                    value={state.growth}
                    onChange={(e) => onChange({ growth: parseFloat(e.target.value) })}
                    className={`vitrarium-slider w-[66px] ${isDarkSky ? 'text-[#c9a35d]' : 'text-[#26382c]'}`}
                    style={{
                      background: isDarkSky ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.18)',
                      height: '3px',
                      borderRadius: '999px',
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <Flower2 className={`h-3.5 w-3.5 mr-0.5 ${mutedText}`} />
                {PLACE_OPTIONS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChange({ placeMode: p.id })}
                    className={`rounded-md px-2 py-1 text-[11px] cursor-pointer whitespace-nowrap ${
                      state.placeMode === p.id ? activeBtn : inactiveBtn
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
                {state.placedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearPlaced}
                    title="Clear placed items"
                    className={`flex h-7 w-7 items-center justify-center rounded-md cursor-pointer ${inactiveBtn}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onRegenerate}
                  title="Generate new ecosystem"
                  className={`flex h-7 items-center gap-1 rounded-md px-2 text-[11px] cursor-pointer whitespace-nowrap ${inactiveBtn}`}
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>Reseed</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ domeLifted: !state.domeLifted })}
                  className={`flex h-7 items-center gap-1 rounded-md px-2 text-[11px] cursor-pointer whitespace-nowrap ${
                    state.domeLifted ? activeBtn : inactiveBtn
                  }`}
                >
                  <ArrowUpFromLine className="h-3.5 w-3.5" />
                  <span>{state.domeLifted ? 'Close' : 'Lift'}</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: Curated Macro Close-Up Camera Presets */}
          {activeTab === 'views' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {CAMERA_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectCamera(preset.id)}
                    className={`rounded-md px-3 py-1.5 text-[11px] font-medium cursor-pointer whitespace-nowrap ${inactiveBtn} border border-current/12`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <span className={`text-[11px] ${mutedText}`}>
                Drag to orbit · Scroll to zoom · H hide dock · R reset
              </span>
            </div>
          )}
        </div>
      </div>
    </>
  );
};
