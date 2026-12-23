import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  getSearchState,
  updateSearch,
  clearSearch,
  replaceCurrentMatch,
  replaceAllMatches,
} from '../extensions/SearchAndReplaceExtension';

function SearchBar({ editor, isOpen, initialShowReplace = false, initialQuery = '', openToken = 0, onClose }) {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [showReplace, setShowReplace] = useState(initialShowReplace);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [matchCount, setMatchCount] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);

  const searchInputRef = useRef(null);

  const getView = useCallback(() => {
    try {
      return editor?.prosemirrorView || null;
    } catch {
      return null;
    }
  }, [editor]);

  const syncFromState = useCallback((state) => {
    setMatchCount(state?.matches?.length || 0);
    setActiveIndex(state?.activeIndex || 0);
  }, []);

  // When opened, optionally pre-fill from selection and focus/select input
  useEffect(() => {
    if (!isOpen) return;

    if (initialShowReplace) {
      setShowReplace(true);
    }

    const view = getView();
    if (initialQuery) {
      setQuery(initialQuery);
      if (view) {
        const next = updateSearch(view, {
          query: initialQuery,
          caseSensitive,
          wholeWord,
          activeIndex: 0,
        });
        syncFromState(next);
      }
    } else if (query && view) {
      const next = updateSearch(view, {
        query,
        caseSensitive,
        wholeWord,
      });
      syncFromState(next);
    }

    requestAnimationFrame(() => {
      if (searchInputRef.current) {
        searchInputRef.current.focus();
        searchInputRef.current.select();
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialQuery, initialShowReplace, openToken]);

  // Keep match count in sync when document edits happen while search bar is open
  useEffect(() => {
    if (!isOpen || !editor) return;
    const unsubscribe = editor.onChange?.(() => {
      const view = getView();
      if (view) {
        syncFromState(getSearchState(view));
      }
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [isOpen, editor, getView, syncFromState]);

  const handleClose = useCallback(() => {
    const view = getView();
    if (view) {
      clearSearch(view);
    }
    setMatchCount(0);
    setActiveIndex(0);
    onClose();
    requestAnimationFrame(() => {
      try {
        editor?.focus();
      } catch (_) {}
    });
  }, [editor, getView, onClose]);

  const handleQueryChange = (e) => {
    const val = e.target.value;
    setQuery(val);
    const view = getView();
    if (view) {
      const next = updateSearch(view, {
        query: val,
        caseSensitive,
        wholeWord,
        activeIndex: 0,
      });
      syncFromState(next);
    }
  };

  const handleToggleCase = () => {
    const nextVal = !caseSensitive;
    setCaseSensitive(nextVal);
    const view = getView();
    if (view) {
      const next = updateSearch(view, {
        query,
        caseSensitive: nextVal,
        wholeWord,
        activeIndex: 0,
      });
      syncFromState(next);
    }
  };

  const handleToggleWholeWord = () => {
    const nextVal = !wholeWord;
    setWholeWord(nextVal);
    const view = getView();
    if (view) {
      const next = updateSearch(view, {
        query,
        caseSensitive,
        wholeWord: nextVal,
        activeIndex: 0,
      });
      syncFromState(next);
    }
  };

  const handleNext = useCallback(() => {
    const view = getView();
    if (!view || matchCount === 0) return;
    const next = updateSearch(view, { activeIndex: activeIndex + 1 });
    syncFromState(next);
  }, [getView, matchCount, activeIndex, syncFromState]);

  const handlePrev = useCallback(() => {
    const view = getView();
    if (!view || matchCount === 0) return;
    const next = updateSearch(view, { activeIndex: activeIndex - 1 });
    syncFromState(next);
  }, [getView, matchCount, activeIndex, syncFromState]);

  const handleReplace = () => {
    const view = getView();
    if (!view || matchCount === 0) return;
    const next = replaceCurrentMatch(view, replacement);
    syncFromState(next);
  };

  const handleReplaceAll = () => {
    const view = getView();
    if (!view || matchCount === 0) return;
    const next = replaceAllMatches(view, replacement);
    syncFromState(next);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      handleClose();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey) {
        handlePrev();
      } else {
        handleNext();
      }
    }
  };

  const handleReplaceKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      handleClose();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (e.metaKey || e.ctrlKey) {
        handleReplaceAll();
      } else {
        handleReplace();
      }
    }
  };

  if (!isOpen) return null;

  const hasQuery = query.length > 0;
  const countLabel = !hasQuery
    ? ''
    : matchCount > 0
      ? `${activeIndex + 1} / ${matchCount}`
      : 'No results';

  return (
    <div
      className="bn-page-search-bar"
      role="dialog"
      aria-label="Find in page"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="bn-page-search-row">
        <button
          type="button"
          className={`bn-page-search-icon-btn bn-page-search-toggle-replace ${showReplace ? 'expanded' : ''}`}
          onClick={() => setShowReplace((prev) => !prev)}
          title={showReplace ? 'Hide replace' : 'Toggle replace'}
          aria-label="Toggle replace"
        >
          <i className={showReplace ? 'ri-arrow-down-s-line' : 'ri-arrow-right-s-line'}></i>
        </button>

        <div className="bn-page-search-input-wrap">
          <i className="ri-search-line bn-page-search-input-icon"></i>
          <input
            ref={searchInputRef}
            type="text"
            className="bn-page-search-input"
            placeholder="Find in page..."
            value={query}
            onChange={handleQueryChange}
            onKeyDown={handleKeyDown}
            aria-label="Find in page"
          />
          {hasQuery && (
            <span
              className={`bn-page-search-count ${matchCount === 0 ? 'no-results' : ''}`}
              aria-live="polite"
            >
              {countLabel}
            </span>
          )}
        </div>

        <button
          type="button"
          className={`bn-page-search-icon-btn bn-page-search-flag-btn ${caseSensitive ? 'active' : ''}`}
          onClick={handleToggleCase}
          title="Match Case"
          aria-pressed={caseSensitive}
        >
          Aa
        </button>

        <button
          type="button"
          className={`bn-page-search-icon-btn bn-page-search-flag-btn ${wholeWord ? 'active' : ''}`}
          onClick={handleToggleWholeWord}
          title="Match Whole Word"
          aria-pressed={wholeWord}
        >
          ab
        </button>

        <span className="bn-page-search-divider" />

        <button
          type="button"
          className="bn-page-search-icon-btn"
          onClick={handlePrev}
          disabled={matchCount === 0}
          title="Previous match (Shift+Enter)"
          aria-label="Previous match"
        >
          <i className="ri-arrow-up-line"></i>
        </button>

        <button
          type="button"
          className="bn-page-search-icon-btn"
          onClick={handleNext}
          disabled={matchCount === 0}
          title="Next match (Enter)"
          aria-label="Next match"
        >
          <i className="ri-arrow-down-line"></i>
        </button>

        <button
          type="button"
          className="bn-page-search-icon-btn"
          onClick={handleClose}
          title="Close (Esc)"
          aria-label="Close find bar"
        >
          <i className="ri-close-line"></i>
        </button>
      </div>

      {showReplace && (
        <div className="bn-page-search-row bn-page-replace-row">
          <div className="bn-page-search-input-wrap bn-page-replace-input-wrap">
            <input
              type="text"
              className="bn-page-search-input bn-page-replace-input"
              placeholder="Replace with..."
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
              onKeyDown={handleReplaceKeyDown}
              aria-label="Replace with"
            />
          </div>

          <button
            type="button"
            className="bn-page-search-action-btn"
            onClick={handleReplace}
            disabled={matchCount === 0}
            title="Replace current match (Enter)"
          >
            Replace
          </button>

          <button
            type="button"
            className="bn-page-search-action-btn"
            onClick={handleReplaceAll}
            disabled={matchCount === 0}
            title="Replace all matches (Cmd/Ctrl+Enter)"
          >
            All
          </button>
        </div>
      )}
    </div>
  );
}

export default SearchBar;
