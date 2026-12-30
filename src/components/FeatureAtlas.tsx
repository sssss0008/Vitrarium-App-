import React, { useMemo, useState } from 'react';
import { Search, X, Shuffle, Star, RotateCcw } from 'lucide-react';
import {
  CATEGORY_LABELS,
  FEATURE_CATALOG,
  FEATURE_CATALOG_COUNT,
  type CatalogFeature,
  type FeatureCategory,
} from '../scene/featureCatalog';

interface FeatureAtlasProps {
  open: boolean;
  isDarkSky: boolean;
  activeId: string | null;
  favorites: string[];
  onClose: () => void;
  onApply: (feature: CatalogFeature) => void;
  onToggleFavorite: (id: string) => void;
  onResetStyles: () => void;
}

const CATEGORIES: Array<'all' | 'saved' | FeatureCategory> = [
  'all',
  'saved',
  'scenarios',
  'botany',
  'vessels',
  'stands',
  'lighting',
  'weather',
  'aquatic',
  'cameras',
];

const PAGE_SIZE = 60;

export const FeatureAtlas: React.FC<FeatureAtlasProps> = ({
  open,
  isDarkSky,
  activeId,
  favorites,
  onClose,
  onApply,
  onToggleFavorite,
  onResetStyles,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | 'saved' | FeatureCategory>('all');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const favSet = useMemo(() => new Set(favorites), [favorites]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FEATURE_CATALOG.filter((item) => {
      if (category === 'saved' && !favSet.has(item.id)) return false;
      if (category !== 'all' && category !== 'saved' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [query, category, favSet]);

  if (!open) return null;

  const panelStyle = isDarkSky
    ? 'bg-[#12161b]/95 border-white/14 text-[#edf1f3]'
    : 'bg-[#f4f1ea]/96 border-black/12 text-[#1d221e]';
  const mutedText = isDarkSky ? 'text-[#9aa6ad]' : 'text-[#555e58]';
  const rowHover = isDarkSky ? 'hover:bg-white/8' : 'hover:bg-black/6';
  const activeRow = isDarkSky ? 'bg-[#c9a35d]/22 border-[#c9a35d]/60' : 'bg-[#26382c]/12 border-[#26382c]/50';
  const inputBg = isDarkSky
    ? 'bg-[#1b2128] border-white/14 text-[#edf1f3] placeholder:text-[#7e8a92]'
    : 'bg-[#ebe6db] border-black/12 text-[#1d221e] placeholder:text-[#6e7770]';
  const activeTabBtn = isDarkSky
    ? 'bg-[#c9a35d] text-[#111518] font-medium'
    : 'bg-[#26382c] text-[#f5f3ee] font-medium';
  const inactiveTabBtn = isDarkSky
    ? 'text-[#b7c2c8] hover:bg-white/10'
    : 'text-[#424b45] hover:bg-black/7';

  const handleSurprise = () => {
    const pool = filtered.length > 0 ? filtered : FEATURE_CATALOG;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    onApply(pick);
  };

  const shown = filtered.slice(0, visibleLimit);

  return (
    <aside
      aria-label="Feature Atlas"
      className={`fixed top-16 right-6 bottom-[120px] z-30 flex w-[min(370px,90vw)] flex-col rounded-xl border shadow-2xl ${panelStyle}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-current/10 px-4 pt-3.5 pb-3">
        <div>
          <h2 className="font-display text-[22px] font-semibold leading-none">Feature Atlas</h2>
          <p className={`mt-1 text-[11px] font-mono-tabular ${mutedText}`}>
            {filtered.length.toLocaleString()} of {FEATURE_CATALOG_COUNT.toLocaleString()} interactive features
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleSurprise}
            title="Apply random feature"
            className={`flex h-7 items-center gap-1 rounded-md px-2 text-[11px] cursor-pointer ${inactiveTabBtn}`}
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Random</span>
          </button>
          <button
            type="button"
            onClick={onResetStyles}
            title="Reset material overrides"
            className={`flex h-7 w-7 items-center justify-center rounded-md cursor-pointer ${inactiveTabBtn}`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close atlas"
            className={`flex h-7 w-7 items-center justify-center rounded-md cursor-pointer ${inactiveTabBtn}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Search & Category Filters */}
      <div className="flex flex-col gap-2.5 border-b border-current/10 px-4 py-3">
        <div className="relative">
          <Search className={`pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 ${mutedText}`} />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleLimit(PAGE_SIZE);
            }}
            placeholder="Search species, vessels, skies, cameras..."
            className={`h-8 w-full rounded-md border pl-8 pr-3 text-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c9a35d] ${inputBg}`}
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {CATEGORIES.map((cat) => {
            const label = cat === 'saved' ? `Saved (${favorites.length})` : CATEGORY_LABELS[cat];
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setVisibleLimit(PAGE_SIZE);
                }}
                className={`rounded-md px-2 py-1 text-[10.5px] transition-colors cursor-pointer whitespace-nowrap ${
                  category === cat ? activeTabBtn : inactiveTabBtn
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Feature List */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2">
        {shown.length === 0 ? (
          <p className={`px-3 py-8 text-center text-[12px] ${mutedText}`}>
            No matching features found.
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {shown.map((item) => {
              const isActive = item.id === activeId;
              const isFav = favSet.has(item.id);
              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2 rounded-lg border border-transparent px-2.5 py-2 transition-colors ${
                    isActive ? activeRow : rowHover
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onApply(item)}
                    className="flex flex-1 items-center gap-2.5 text-left cursor-pointer min-w-0"
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-current/20"
                      style={{ backgroundColor: item.swatch || '#7b8c94' }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[12px] font-medium leading-tight">{item.title}</div>
                      <div className={`truncate text-[10.5px] leading-tight mt-0.5 ${mutedText}`}>
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(item.id)}
                    aria-label={isFav ? 'Remove bookmark' : 'Save bookmark'}
                    className={`p-1 rounded-md cursor-pointer transition-colors ${
                      isFav ? 'text-[#c9a35d]' : `${mutedText} hover:opacity-100 opacity-60`
                    }`}
                  >
                    <Star className="h-3.5 w-3.5" fill={isFav ? 'currentColor' : 'none'} />
                  </button>
                </div>
              );
            })}

            {filtered.length > visibleLimit && (
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
                className={`mt-1.5 w-full rounded-lg border border-current/15 py-2 text-[11px] font-medium cursor-pointer ${inactiveTabBtn}`}
              >
                Show {Math.min(PAGE_SIZE, filtered.length - visibleLimit)} more ({(filtered.length - visibleLimit).toLocaleString()} remaining)
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
