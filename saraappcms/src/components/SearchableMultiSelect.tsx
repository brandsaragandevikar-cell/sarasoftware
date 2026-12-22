import { useState, useRef, useEffect, useId } from 'react';
import { Search, Check, ChevronDown, X } from 'lucide-react';

interface Option {
  id: string;
  name: string;
}

interface SearchableMultiSelectProps {
  /** List of all available options */
  options: Option[];
  /** Currently selected option IDs */
  selectedIds: string[];
  /** Called whenever the selection changes */
  onChange: (selectedIds: string[]) => void;
  /** Placeholder shown when nothing is selected */
  placeholder?: string;
  /** Field label — used for accessibility */
  label?: string;
  /** Whether more than one option can be selected simultaneously */
  multiSelect?: boolean;
}

/**
 * A searchable dropdown that supports both single-select and multi-select modes.
 * Renders as a styled trigger button that opens a dropdown panel with:
 * - A live search input to filter options
 * - Checkboxes for each option
 * - Selected-item chips on the trigger button
 */
export function SearchableMultiSelect({
  options,
  selectedIds,
  onChange,
  placeholder = 'Select...',
  label,
  multiSelect = true,
}: SearchableMultiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const uid = useId();

  /** Close the dropdown when the user clicks outside */
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearch('');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  /** Focus the search input whenever the dropdown opens */
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const filteredOptions = options.filter((opt) =>
    opt.name.toLowerCase().includes(search.toLowerCase())
  );

  const selectedOptions = options.filter((opt) => selectedIds.includes(opt.id));

  const toggleOption = (id: string) => {
    if (multiSelect) {
      // Toggle: add if not present, remove if present
      const next = selectedIds.includes(id)
        ? selectedIds.filter((s) => s !== id)
        : [...selectedIds, id];
      onChange(next);
    } else {
      // Single-select: replace selection and close
      onChange(selectedIds.includes(id) ? [] : [id]);
      setIsOpen(false);
      setSearch('');
    }
  };

  const removeChip = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(selectedIds.filter((s) => s !== id));
  };

  const clearAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange([]);
  };

  return (
    <div ref={containerRef} className="relative w-full" id={uid}>
      {/* Trigger */}
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={label}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`
          w-full min-h-[42px] flex items-center gap-1.5
          bg-canvas border rounded-lg px-3 py-2 text-left
          transition-colors duration-150 cursor-pointer
          ${isOpen ? 'border-info-500 ring-1 ring-info-500/30' : 'border-fg/10 hover:border-fg/20'}
        `}
      >
        {selectedOptions.length === 0 ? (
          <span className="text-ink-500 text-sm flex-1 min-w-0 truncate">{placeholder}</span>
        ) : (
          <span className="flex flex-1 flex-wrap gap-1.5 min-w-0">
            {selectedOptions.map((opt) => (
              <span
                key={opt.id}
                className="flex items-center gap-1 bg-info-500/15 text-info-300 border border-info-500/30 rounded-md px-2 py-0.5 text-xs font-medium"
              >
                {opt.name}
                <button
                  type="button"
                  onClick={(e) => removeChip(opt.id, e)}
                  className="hover:text-info-100 ml-0.5"
                  aria-label={`Remove ${opt.name}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </span>
        )}

        <span className="ml-auto flex items-center gap-2 shrink-0 pl-1">
          {multiSelect && selectedOptions.length > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="text-ink-500 hover:text-ink-300 transition-colors"
              aria-label="Clear all"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <ChevronDown
            className={`w-4 h-4 text-ink-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {/* Dropdown Panel */}
      {isOpen && (
        <div className="absolute z-50 top-full mt-1.5 left-0 right-0 bg-surface-2 border border-fg/10 rounded-xl shadow-2xl overflow-hidden">
          {/* Search input */}
          <div className="p-2 border-b border-fg/5">
            <div className="flex items-center gap-2 bg-canvas border border-fg/10 rounded-lg px-3 py-1.5">
              <Search className="w-3.5 h-3.5 text-ink-500 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="flex-1 min-w-0 bg-transparent text-sm text-heading placeholder-ink-600 outline-none"
                aria-label={`Search ${label || 'options'}`}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-ink-500 hover:text-ink-300"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Options list */}
          <ul
            role="listbox"
            aria-multiselectable={multiSelect}
            aria-label={label}
            className="max-h-52 overflow-y-auto py-1"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-4 py-3 text-sm text-ink-500 text-center">
                No results for &ldquo;{search}&rdquo;
              </li>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = selectedIds.includes(opt.id);
                return (
                  <li
                    key={opt.id}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => toggleOption(opt.id)}
                    className={`
                      flex items-center gap-3 px-3 py-2.5 cursor-pointer text-sm
                      transition-colors duration-100 select-none
                      ${isSelected
                        ? 'bg-info-500/10 text-info-300'
                        : 'text-ink-300 hover:bg-fg/5'
                      }
                    `}
                  >
                    {/* Checkbox / check indicator */}
                    <span
                      className={`
                        w-4 h-4 shrink-0 rounded border flex items-center justify-center
                        transition-colors duration-100
                        ${isSelected
                          ? 'bg-info-500 border-info-500'
                          : 'bg-transparent border-fg/20'
                        }
                      `}
                    >
                      {isSelected && <Check className="w-3 h-3 text-heading" />}
                    </span>
                    <span className="flex-1 truncate">{opt.name}</span>
                  </li>
                );
              })
            )}
          </ul>

          {/* Footer: selection count */}
          {multiSelect && selectedIds.length > 0 && (
            <div className="px-3 py-2 border-t border-fg/5 flex items-center justify-between">
              <span className="text-xs text-ink-500">
                {selectedIds.length} selected
              </span>
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-xs text-danger-400 hover:text-danger-300 transition-colors"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
