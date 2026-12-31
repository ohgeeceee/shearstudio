import React, { useEffect, useId, useRef, useState } from 'react';
import {
  X,
  Search,
  Link as LinkIcon,
  FileCode2,
  Loader2,
  AlertCircle,
  ExternalLink,
  Upload,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  MAT_PRESETS,
  type OperationType,
  type ShearObject,
} from '../../types/shear';
import { useShearStore } from '../../store/useShearStore';
import { inToMm, mmToIn } from '../../geometry/units';
import { parseSvgToObject, type ParsedSvgResult } from './parseSvg';
import {
  fetchSvgFromUrl,
  searchIconify,
  searchWikimediaSvgs,
  SvgFetchError,
  type LibraryProvider,
  type LibrarySvgItem,
} from './sources';

type ImportTab = 'library' | 'url' | 'paste';

const STARTER_QUERIES = ['star', 'heart', 'flower', 'leaf', 'cat', 'arrow'];

export interface ImportSvgModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ImportSvgModal: React.FC<ImportSvgModalProps> = ({
  isOpen,
  onClose,
}) => {
  const project = useShearStore((state) => state.project);
  const theme = useShearStore((state) => state.theme);
  const addObject = useShearStore((state) => state.addObject);
  const isDark = theme === 'dark';
  const mat = MAT_PRESETS[project.matPreset];

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();
  const urlInputId = useId();
  const searchInputId = useId();
  const pasteInputId = useId();
  const sizeInputId = useId();
  const nameInputId = useId();

  const [tab, setTab] = useState<ImportTab>('library');
  const [provider, setProvider] = useState<LibraryProvider>('iconify');
  const [searchQuery, setSearchQuery] = useState('star');
  const [results, setResults] = useState<LibrarySvgItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);

  const [urlInput, setUrlInput] = useState('');
  const [pasteInput, setPasteInput] = useState('');
  const [rawSvgForPreview, setRawSvgForPreview] = useState<string | null>(null);
  const [sourceAttribution, setSourceAttribution] = useState<string | null>(null);

  const [targetMaxSizeIn, setTargetMaxSizeIn] = useState(3);
  const [draftName, setDraftName] = useState('');
  const [draftColor, setDraftColor] = useState('#10b981');
  const [draftOperation, setDraftOperation] = useState<OperationType>('cut');
  const [parsed, setParsed] = useState<ParsedSvgResult | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorIsCors, setErrorIsCors] = useState(false);

  // Sync native <dialog> open/close state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [isOpen]);

  // Cancel any in-flight request when unmounting or closing
  useEffect(() => {
    if (!isOpen) {
      abortRef.current?.abort();
      abortRef.current = null;
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [isOpen]);

  // Re-normalize preview geometry whenever target size changes
  useEffect(() => {
    if (!rawSvgForPreview) return;
    try {
      const next = parseSvgToObject(rawSvgForPreview, {
        maxSizeIn: targetMaxSizeIn,
      });
      setParsed((prev) =>
        prev
          ? {
              ...prev,
              pathData: next.pathData,
              width: next.width,
              height: next.height,
            }
          : next,
      );
    } catch {
      // Leave previous preview intact if size update fails unexpectedly
    }
  }, [targetMaxSizeIn, rawSvgForPreview]);

  const startAbortable = (): AbortSignal => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    return controller.signal;
  };

  const loadRawSvgPreview = (
    svg: string,
    suggestedName: string,
    attribution: string | null = null,
  ): void => {
    const result = parseSvgToObject(svg, {
      maxSizeIn: targetMaxSizeIn,
      name: suggestedName,
      defaultColor: '#10b981',
    });
    setRawSvgForPreview(svg);
    setSourceAttribution(attribution);
    setDraftName(result.name);
    setDraftColor(result.color);
    setDraftOperation(result.operation);
    setParsed(result);
    setError(null);
    setErrorIsCors(false);
  };

  const runLibrarySearch = async (
    queryText: string,
    selectedProvider: LibraryProvider,
  ): Promise<void> => {
    const trimmed = queryText.trim();
    if (!trimmed) return;

    const signal = startAbortable();
    setLoading(true);
    setError(null);
    setErrorIsCors(false);
    setHasSearched(true);

    try {
      const items =
        selectedProvider === 'iconify'
          ? await searchIconify(trimmed, { signal })
          : await searchWikimediaSvgs(trimmed, { signal });
      setResults(items);
    } catch (err) {
      if (err instanceof SvgFetchError && err.kind === 'aborted') return;
      setResults([]);
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to search the free SVG library.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSelectLibraryItem = async (item: LibrarySvgItem): Promise<void> => {
    const signal = startAbortable();
    setLoading(true);
    setError(null);
    setErrorIsCors(false);

    try {
      const { svg } = await fetchSvgFromUrl(item.svgUrl, { signal });
      loadRawSvgPreview(
        svg,
        item.title,
        `${item.attribution} (${item.license})`,
      );
    } catch (err) {
      if (err instanceof SvgFetchError && err.kind === 'aborted') return;
      if (err instanceof SvgFetchError && err.kind === 'cors') {
        setErrorIsCors(true);
      }
      setError(
        err instanceof Error ? err.message : 'Could not load that SVG.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleFetchUrl = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const signal = startAbortable();
    setLoading(true);
    setError(null);
    setErrorIsCors(false);

    try {
      const { svg, suggestedName } = await fetchSvgFromUrl(urlInput, {
        signal,
      });
      loadRawSvgPreview(svg, suggestedName, 'Public URL');
    } catch (err) {
      if (err instanceof SvgFetchError && err.kind === 'aborted') return;
      if (err instanceof SvgFetchError && err.kind === 'cors') {
        setErrorIsCors(true);
      }
      setError(
        err instanceof Error ? err.message : 'Could not fetch SVG from URL.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePreviewPasted = (): void => {
    setError(null);
    setErrorIsCors(false);
    try {
      loadRawSvgPreview(pasteInput, 'Pasted SVG', 'Local markup');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not parse SVG markup.',
      );
    }
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setErrorIsCors(false);
    try {
      const text = await file.text();
      setPasteInput(text);
      const name = file.name.replace(/\.svg$/i, '').replace(/[-_]+/g, ' ').trim();
      loadRawSvgPreview(text, name || 'Uploaded SVG', file.name);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not read SVG file.',
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleAddToMat = (): void => {
    if (!parsed) return;
    const x = Math.max(0, Math.round(((mat.widthIn - parsed.width) / 2) * 100) / 100);
    const y = Math.max(0, Math.round(((mat.heightIn - parsed.height) / 2) * 100) / 100);

    const newObj: Omit<ShearObject, 'id' | 'zIndex'> = {
      name: draftName.trim() || parsed.name,
      type: 'path',
      operation: draftOperation,
      visible: true,
      locked: false,
      color: draftColor,
      pathData: parsed.pathData,
      x,
      y,
      width: parsed.width,
      height: parsed.height,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    };

    addObject(newObj);
    setRawSvgForPreview(null);
    setParsed(null);
    setError(null);
    setErrorIsCors(false);
    onClose();
  };

  const displaySize =
    project.unit === 'mm'
      ? Number(inToMm(targetMaxSizeIn).toFixed(1))
      : Number(targetMaxSizeIn.toFixed(2));

  const handleSizeInputChange = (value: string): void => {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return;
    const inches = project.unit === 'mm' ? mmToIn(num) : num;
    setTargetMaxSizeIn(Math.max(0.25, Math.min(24, inches)));
  };

  const handleDialogBackdropClick = (
    e: React.MouseEvent<HTMLDialogElement>,
  ): void => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  const panelClass = isDark
    ? 'bg-neutral-900 text-neutral-100 border-neutral-700'
    : 'bg-white text-neutral-900 border-neutral-300';
  const subtleText = isDark ? 'text-neutral-400' : 'text-neutral-600';
  const inputClass = isDark
    ? 'bg-neutral-950 border-neutral-700 text-neutral-100 placeholder-neutral-500 focus:border-emerald-500'
    : 'bg-neutral-50 border-neutral-300 text-neutral-900 placeholder-neutral-400 focus:border-emerald-600';

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-modal="true"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleDialogBackdropClick}
      className={`p-0 rounded-xl border shadow-2xl w-[min(92vw,760px)] max-h-[88vh] overflow-hidden backdrop:bg-black/60 ${panelClass}`}
    >
      <div className="flex flex-col max-h-[88vh]">
        {/* Header */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between shrink-0 ${
            isDark ? 'border-neutral-800' : 'border-neutral-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600/20 text-emerald-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 id={titleId} className="text-sm font-semibold leading-tight">
                Import Free SVG
              </h2>
              <p className={`text-[11px] ${subtleText}`}>
                Open-license vector libraries, public CORS-enabled HTTPS URLs, or local SVG markup
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Import Dialog"
            className={`p-1.5 rounded-lg transition-colors ${
              isDark
                ? 'hover:bg-neutral-800 text-neutral-400 hover:text-white'
                : 'hover:bg-neutral-100 text-neutral-600 hover:text-black'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="SVG import sources"
          className={`px-5 pt-2.5 border-b flex gap-2 shrink-0 ${
            isDark ? 'border-neutral-800' : 'border-neutral-200'
          }`}
        >
          {(
            [
              { id: 'library', label: 'Free Library', icon: Search },
              { id: 'url', label: 'Public URL', icon: LinkIcon },
              { id: 'paste', label: 'Paste / Upload SVG', icon: FileCode2 },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTab(id);
                  setError(null);
                  setErrorIsCors(false);
                }}
                className={`px-3 py-2 text-xs font-medium flex items-center gap-1.5 border-b-2 transition-colors ${
                  active
                    ? 'border-emerald-500 text-emerald-400'
                    : `border-transparent ${subtleText} hover:text-emerald-400`
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-start gap-2.5 ${
                isDark
                  ? 'bg-red-950/50 border-red-800/70 text-red-200'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <div className="space-y-1.5 flex-1">
                <p>{error}</p>
                {errorIsCors && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab('paste');
                      setError(null);
                      setErrorIsCors(false);
                    }}
                    className="underline font-medium hover:text-emerald-400"
                  >
                    Switch to Paste / Upload SVG
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Free Library Tab */}
          {tab === 'library' && (
            <div role="tabpanel" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className={`inline-flex rounded-lg border overflow-hidden text-xs ${
                    isDark ? 'border-neutral-700' : 'border-neutral-300'
                  }`}
                >
                  {(
                    [
                      { id: 'iconify', label: 'Iconify (MIT / CC0 / Apache)' },
                      { id: 'wikimedia', label: 'Wikimedia Commons (PD / CC)' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setProvider(item.id);
                        setResults([]);
                        setHasSearched(false);
                        if (searchQuery.trim()) {
                          void runLibrarySearch(searchQuery, item.id);
                        }
                      }}
                      className={`px-3 py-1.5 font-medium transition-colors ${
                        provider === item.id
                          ? 'bg-emerald-600 text-white'
                          : isDark
                            ? 'bg-neutral-950 text-neutral-400 hover:text-white'
                            : 'bg-neutral-100 text-neutral-600 hover:text-black'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runLibrarySearch(searchQuery, provider);
                }}
                className="flex gap-2"
              >
                <label htmlFor={searchInputId} className="sr-only">
                  Search free SVG library
                </label>
                <input
                  id={searchInputId}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search icons or illustrations (e.g. flower, star, cat)..."
                  className={`flex-1 px-3 py-2 text-xs rounded-lg border outline-none ${inputClass}`}
                />
                <button
                  type="submit"
                  disabled={loading || !searchQuery.trim()}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white flex items-center gap-1.5 shrink-0"
                >
                  {loading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  Search
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className={subtleText}>Quick search:</span>
                {STARTER_QUERIES.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setSearchQuery(q);
                      void runLibrarySearch(q, provider);
                    }}
                    className={`px-2 py-0.5 rounded-full border transition-colors ${
                      isDark
                        ? 'border-neutral-700 text-neutral-300 hover:border-emerald-500 hover:text-emerald-400'
                        : 'border-neutral-300 text-neutral-700 hover:border-emerald-600 hover:text-emerald-700'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>

              {results.length > 0 ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5 pt-1">
                  {results.map((item) => (
                    <div
                      key={item.id}
                      className={`group rounded-lg border p-2 flex flex-col items-center text-center gap-1.5 transition-colors ${
                        isDark
                          ? 'border-neutral-800 bg-neutral-950/60 hover:border-emerald-500/70'
                          : 'border-neutral-200 bg-neutral-50 hover:border-emerald-500'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleSelectLibraryItem(item)}
                        className="w-full flex flex-col items-center gap-1.5 cursor-pointer"
                        title={`Preview ${item.title}`}
                      >
                        <div
                          className={`w-12 h-12 rounded flex items-center justify-center p-1.5 ${
                            isDark ? 'bg-neutral-900' : 'bg-white'
                          }`}
                        >
                          <img
                            src={item.previewUrl}
                            alt={item.title}
                            loading="lazy"
                            className="max-w-full max-h-full object-contain"
                          />
                        </div>
                        <span className="text-[11px] font-medium truncate w-full">
                          {item.title}
                        </span>
                      </button>
                      <div className="flex items-center justify-between w-full gap-1 pt-0.5">
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded truncate max-w-[80%] ${
                            isDark
                              ? 'bg-neutral-800 text-neutral-300'
                              : 'bg-neutral-200 text-neutral-700'
                          }`}
                          title={`${item.attribution} — ${item.license}`}
                        >
                          {item.license}
                        </span>
                        {item.sourcePageUrl && (
                          <a
                            href={item.sourcePageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`View license & source for ${item.title}`}
                            className={`${subtleText} hover:text-emerald-400`}
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  className={`py-8 text-center text-xs rounded-lg border border-dashed ${
                    isDark
                      ? 'border-neutral-800 text-neutral-500'
                      : 'border-neutral-300 text-neutral-500'
                  }`}
                >
                  {loading
                    ? 'Searching open-license SVGs…'
                    : hasSearched
                      ? 'No SVG results matched that query. Try another keyword.'
                      : 'Search Iconify or Wikimedia Commons to browse free, openly licensed SVGs.'}
                </div>
              )}
            </div>
          )}

          {/* Public URL Tab */}
          {tab === 'url' && (
            <form
              role="tabpanel"
              onSubmit={(e) => void handleFetchUrl(e)}
              className="space-y-3"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor={urlInputId}
                  className="text-xs font-medium block"
                >
                  Direct Public SVG URL (HTTPS)
                </label>
                <div className="flex gap-2">
                  <input
                    id={urlInputId}
                    type="url"
                    required
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://upload.wikimedia.org/.../example.svg"
                    className={`flex-1 px-3 py-2 text-xs rounded-lg border outline-none ${inputClass}`}
                  />
                  <button
                    type="submit"
                    disabled={loading || !urlInput.trim()}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white flex items-center gap-1.5 shrink-0"
                  >
                    {loading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LinkIcon className="w-3.5 h-3.5" />
                    )}
                    Fetch SVG
                  </button>
                </div>
              </div>
              <p className={`text-[11px] leading-relaxed ${subtleText}`}>
                Paste a direct link to a freely licensed, CORS-enabled <code>.svg</code> file (for example from Wikimedia Commons, GitHub raw files, or open icon CDNs). Because Shear Studio runs 100% locally in your browser with no proxy server, sites that block cross-origin requests will need to be downloaded and imported via the <strong>Paste / Upload SVG</strong> tab.
              </p>
            </form>
          )}

          {/* Paste / Upload Tab */}
          {tab === 'paste' && (
            <div role="tabpanel" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={pasteInputId} className="text-xs font-medium">
                  Paste raw <code>&lt;svg&gt;</code> markup or upload a local file
                </label>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".svg,image/svg+xml"
                    className="sr-only"
                    onChange={(e) => void handleFileUpload(e)}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 ${
                      isDark
                        ? 'border-neutral-700 hover:bg-neutral-800 text-neutral-200'
                        : 'border-neutral-300 hover:bg-neutral-100 text-neutral-700'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Choose .svg File
                  </button>
                </div>
              </div>

              <textarea
                id={pasteInputId}
                rows={6}
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder={'<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">\n  <path d="M12 2 L22 20 L2 20 Z" />\n</svg>'}
                className={`w-full px-3 py-2 text-xs font-mono rounded-lg border outline-none resize-y ${inputClass}`}
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handlePreviewPasted}
                  disabled={!pasteInput.trim()}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white"
                >
                  Parse &amp; Preview
                </button>
              </div>
            </div>
          )}

          {/* Sanitized Preview & Import Controls */}
          {parsed && (
            <section
              aria-label="SVG import preview"
              className={`rounded-xl border p-4 space-y-3 ${
                isDark
                  ? 'border-emerald-700/50 bg-neutral-950/80'
                  : 'border-emerald-300 bg-emerald-50/40'
              }`}
            >
              <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
                <div
                  className={`w-28 h-28 rounded-lg border flex items-center justify-center p-3 shrink-0 ${
                    isDark
                      ? 'bg-neutral-900 border-neutral-800'
                      : 'bg-white border-neutral-200'
                  }`}
                >
                  <svg
                    viewBox={`0 0 ${parsed.width} ${parsed.height}`}
                    className="w-full h-full overflow-visible"
                    aria-label={draftName || parsed.name}
                  >
                    <path
                      d={parsed.pathData}
                      fill={draftOperation === 'draw' ? 'none' : draftColor}
                      stroke={draftOperation === 'draw' ? draftColor : 'none'}
                      strokeWidth={
                        draftOperation === 'draw'
                          ? Math.max(parsed.width, parsed.height) * 0.04
                          : 0
                      }
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                <div className="flex-1 w-full space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-emerald-400">
                      Ready to import ({parsed.shapeCount}{' '}
                      {parsed.shapeCount === 1 ? 'path' : 'paths'})
                    </span>
                    <span className={`font-mono text-[11px] ${subtleText}`}>
                      {project.unit === 'mm'
                        ? `${inToMm(parsed.width).toFixed(1)} × ${inToMm(parsed.height).toFixed(1)} mm`
                        : `${parsed.width.toFixed(2)}" × ${parsed.height.toFixed(2)}"`}
                    </span>
                  </div>

                  {sourceAttribution && (
                    <p className={`text-[11px] ${subtleText}`}>
                      Source: {sourceAttribution}
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label htmlFor={nameInputId} className="space-y-1">
                      <span className={`block text-[11px] ${subtleText}`}>
                        Layer Name
                      </span>
                      <input
                        id={nameInputId}
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        className={`w-full px-2.5 py-1.5 rounded border text-xs outline-none ${inputClass}`}
                      />
                    </label>

                    <label htmlFor={sizeInputId} className="space-y-1">
                      <span className={`block text-[11px] ${subtleText}`}>
                        Max Size ({project.unit})
                      </span>
                      <input
                        id={sizeInputId}
                        type="number"
                        step={project.unit === 'mm' ? 5 : 0.25}
                        min={project.unit === 'mm' ? 6 : 0.25}
                        max={project.unit === 'mm' ? 600 : 24}
                        value={displaySize}
                        onChange={(e) => handleSizeInputChange(e.target.value)}
                        className={`w-full px-2.5 py-1.5 rounded border text-xs outline-none ${inputClass}`}
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <label className="flex items-center gap-1.5">
                      <span className={`text-[11px] ${subtleText}`}>
                        Operation
                      </span>
                      <select
                        value={draftOperation}
                        onChange={(e) =>
                          setDraftOperation(e.target.value as OperationType)
                        }
                        className={`px-2 py-1 rounded border text-xs outline-none ${inputClass}`}
                      >
                        <option value="cut">Cut</option>
                        <option value="draw">Draw</option>
                        <option value="score">Score</option>
                      </select>
                    </label>

                    <label className="flex items-center gap-1.5">
                      <span className={`text-[11px] ${subtleText}`}>Color</span>
                      <input
                        type="color"
                        value={draftColor}
                        onChange={(e) => setDraftColor(e.target.value)}
                        className="w-7 h-6 rounded border border-neutral-600 bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>

                  {parsed.warnings.length > 0 && (
                    <ul
                      className={`text-[11px] list-disc pl-4 space-y-0.5 ${
                        isDark ? 'text-amber-300' : 'text-amber-700'
                      }`}
                    >
                      {parsed.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-5 py-3 border-t flex items-center justify-between gap-2 shrink-0 ${
            isDark ? 'border-neutral-800' : 'border-neutral-200'
          }`}
        >
          <span className={`text-[11px] ${subtleText}`}>
            Sanitized locally — scripts and external handlers are stripped.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                isDark
                  ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200'
                  : 'bg-neutral-200 hover:bg-neutral-300 text-neutral-800'
              }`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAddToMat}
              disabled={!parsed}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              Add to Mat
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
};

export default ImportSvgModal;
