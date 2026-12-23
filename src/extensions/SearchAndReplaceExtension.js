import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export const searchAndReplacePluginKey = new PluginKey("searchAndReplace");

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Builds a global RegExp for the search query and options.
 */
export function buildSearchRegex(query, { caseSensitive = false, wholeWord = false } = {}) {
  if (!query) return null;
  let pattern = escapeRegExp(query);
  if (wholeWord) {
    pattern = `\\b${pattern}\\b`;
  }
  return new RegExp(pattern, caseSensitive ? "g" : "gi");
}

/**
 * Finds all text matches across a ProseMirror document (paragraphs, headings,
 * lists, block tables, math source, and custom CodeMirror codeBlock props).
 */
export function findSearchMatches(doc, query, options = {}) {
  const regex = buildSearchRegex(query, options);
  if (!regex || !doc) return [];

  const matches = [];

  doc.descendants((node, pos) => {
    // 1. Custom CodeMirror codeBlock stores its text in node.attrs.code
    if (node.type?.name === "codeBlock" && typeof node.attrs?.code === "string") {
      const code = node.attrs.code;
      regex.lastIndex = 0;
      let m;
      while ((m = regex.exec(code)) !== null) {
        if (m[0].length === 0) {
          regex.lastIndex++;
          continue;
        }
        matches.push({
          kind: "codeBlock",
          from: pos,
          to: pos + node.nodeSize,
          codeFrom: m.index,
          codeTo: m.index + m[0].length,
        });
      }
      return false;
    }

    // 2. Standard textblocks (paragraphs, headings, list items, table cells, mathBlock, etc.)
    if (node.isTextblock) {
      // Collect contiguous text segments with their exact ProseMirror start positions
      // so matches spanning inline marks (bold, italic, links, etc.) are found cleanly.
      const segments = [];
      let fullText = "";

      node.forEach((child, offset) => {
        if (child.isText && child.text) {
          segments.push({
            textStart: fullText.length,
            textEnd: fullText.length + child.text.length,
            pmStart: pos + 1 + offset,
          });
          fullText += child.text;
        } else if (child.isInline && child.isTextblock === false) {
          // Inline custom nodes (e.g. inline math holding plain text)
          if (child.type?.name === "math" && child.textContent) {
            segments.push({
              textStart: fullText.length,
              textEnd: fullText.length + child.textContent.length,
              pmStart: pos + 1 + offset + 1,
            });
            fullText += child.textContent;
          } else {
            // Non-text inline leaf (e.g. hardBreak) acts as a boundary
            fullText += "\n";
          }
        }
      });

      if (!fullText || segments.length === 0) return false;

      const mapTextIndexToPmPos = (textIdx, isEnd = false) => {
        for (let i = 0; i < segments.length; i++) {
          const seg = segments[i];
          if (isEnd) {
            if (textIdx >= seg.textStart && textIdx <= seg.textEnd) {
              return seg.pmStart + (textIdx - seg.textStart);
            }
          } else {
            if (textIdx >= seg.textStart && textIdx < seg.textEnd) {
              return seg.pmStart + (textIdx - seg.textStart);
            }
          }
        }
        return null;
      };

      regex.lastIndex = 0;
      let m;
      while ((m = regex.exec(fullText)) !== null) {
        if (m[0].length === 0) {
          regex.lastIndex++;
          continue;
        }
        const from = mapTextIndexToPmPos(m.index, false);
        const to = mapTextIndexToPmPos(m.index + m[0].length, true);
        if (from !== null && to !== null && to > from) {
          matches.push({ kind: "text", from, to });
        }
      }

      return false;
    }

    return true;
  });

  return matches;
}

function createDecorations(doc, matches, activeIndex) {
  if (!matches.length) return DecorationSet.empty;

  const decorations = [];
  const activeCodeBlockPos =
    matches[activeIndex]?.kind === "codeBlock" ? matches[activeIndex].from : null;
  const decoratedCodeBlocks = new Set();

  matches.forEach((match, idx) => {
    const isActive = idx === activeIndex;
    if (match.kind === "text") {
      decorations.push(
        Decoration.inline(match.from, match.to, {
          class: isActive ? "bn-search-match bn-search-match-active" : "bn-search-match",
          ...(isActive ? { "data-bn-search-active": "true" } : {}),
        })
      );
    } else if (match.kind === "codeBlock") {
      if (!decoratedCodeBlocks.has(match.from)) {
        decoratedCodeBlocks.add(match.from);
        const isBlockActive = match.from === activeCodeBlockPos;
        decorations.push(
          Decoration.node(match.from, match.to, {
            class: isBlockActive
              ? "bn-search-code-match bn-search-code-match-active"
              : "bn-search-code-match",
            ...(isBlockActive ? { "data-bn-search-active": "true" } : {}),
          })
        );
      }
    }
  });

  return DecorationSet.create(doc, decorations);
}

const EMPTY_STATE = {
  query: "",
  caseSensitive: false,
  wholeWord: false,
  matches: [],
  activeIndex: 0,
  decorations: DecorationSet.empty,
};

export const SearchAndReplaceExtension = Extension.create({
  name: "searchAndReplace",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: searchAndReplacePluginKey,
        state: {
          init() {
            return EMPTY_STATE;
          },
          apply(tr, prevState, _oldEditorState, newEditorState) {
            const meta = tr.getMeta(searchAndReplacePluginKey);

            if (meta?.clear) {
              return EMPTY_STATE;
            }

            const query = meta?.query !== undefined ? meta.query : prevState.query;
            const caseSensitive =
              meta?.caseSensitive !== undefined
                ? meta.caseSensitive
                : prevState.caseSensitive;
            const wholeWord =
              meta?.wholeWord !== undefined ? meta.wholeWord : prevState.wholeWord;

            if (!query) {
              if (!prevState.query) return prevState;
              return {
                ...EMPTY_STATE,
                caseSensitive,
                wholeWord,
              };
            }

            const needsRecompute =
              tr.docChanged ||
              meta?.query !== undefined ||
              meta?.caseSensitive !== undefined ||
              meta?.wholeWord !== undefined;

            const matches = needsRecompute
              ? findSearchMatches(newEditorState.doc, query, {
                  caseSensitive,
                  wholeWord,
                })
              : prevState.matches;

            let activeIndex =
              meta?.activeIndex !== undefined ? meta.activeIndex : prevState.activeIndex;

            if (matches.length === 0) {
              activeIndex = 0;
            } else {
              activeIndex = ((activeIndex % matches.length) + matches.length) % matches.length;
            }

            const activeChanged = activeIndex !== prevState.activeIndex;

            if (!needsRecompute && !activeChanged) {
              return prevState;
            }

            return {
              query,
              caseSensitive,
              wholeWord,
              matches,
              activeIndex,
              decorations: createDecorations(newEditorState.doc, matches, activeIndex),
            };
          },
        },
        props: {
          decorations(state) {
            return searchAndReplacePluginKey.getState(state)?.decorations ?? DecorationSet.empty;
          },
        },
      }),
    ];
  },
});

export function getSearchState(view) {
  if (!view?.state) return EMPTY_STATE;
  return searchAndReplacePluginKey.getState(view.state) || EMPTY_STATE;
}

export function scrollActiveMatchIntoView(view) {
  if (!view?.dom) return;
  requestAnimationFrame(() => {
    const activeEl = view.dom.querySelector('[data-bn-search-active="true"]');
    if (activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    }
  });
}

export function updateSearch(view, params, { scroll = true } = {}) {
  if (!view?.state) return EMPTY_STATE;
  const tr = view.state.tr.setMeta(searchAndReplacePluginKey, params);
  view.dispatch(tr);
  const next = getSearchState(view);
  if (scroll && next.matches.length > 0) {
    scrollActiveMatchIntoView(view);
  }
  return next;
}

export function clearSearch(view) {
  if (!view?.state) return;
  const tr = view.state.tr.setMeta(searchAndReplacePluginKey, { clear: true });
  view.dispatch(tr);
}

export function replaceCurrentMatch(view, replacement) {
  if (!view?.state) return EMPTY_STATE;
  const current = getSearchState(view);
  if (!current.matches.length) return current;

  const match = current.matches[current.activeIndex];
  if (!match) return current;

  const tr = view.state.tr;
  if (match.kind === "text") {
    tr.insertText(replacement, match.from, match.to);
  } else if (match.kind === "codeBlock") {
    const node = view.state.doc.nodeAt(match.from);
    if (node && typeof node.attrs?.code === "string") {
      const nextCode =
        node.attrs.code.slice(0, match.codeFrom) +
        replacement +
        node.attrs.code.slice(match.codeTo);
      tr.setNodeMarkup(match.from, undefined, { ...node.attrs, code: nextCode });
    }
  }

  tr.setMeta(searchAndReplacePluginKey, { activeIndex: current.activeIndex });
  view.dispatch(tr);
  const next = getSearchState(view);
  if (next.matches.length > 0) {
    scrollActiveMatchIntoView(view);
  }
  return next;
}

export function replaceAllMatches(view, replacement) {
  if (!view?.state) return EMPTY_STATE;
  const current = getSearchState(view);
  if (!current.matches.length) return current;

  const tr = view.state.tr;
  const codeBlockEdits = new Map();

  // Group codeBlock matches per node position; collect text matches
  const textMatches = [];
  for (const match of current.matches) {
    if (match.kind === "text") {
      textMatches.push(match);
    } else if (match.kind === "codeBlock") {
      if (!codeBlockEdits.has(match.from)) {
        codeBlockEdits.set(match.from, []);
      }
      codeBlockEdits.get(match.from).push(match);
    }
  }

  // Apply codeBlock replacements first (node markup doesn't change document positions)
  for (const [pos, nodeMatches] of codeBlockEdits.entries()) {
    const node = tr.doc.nodeAt(pos);
    if (!node || typeof node.attrs?.code !== "string") continue;
    let updatedCode = node.attrs.code;
    for (let i = nodeMatches.length - 1; i >= 0; i--) {
      const m = nodeMatches[i];
      updatedCode =
        updatedCode.slice(0, m.codeFrom) + replacement + updatedCode.slice(m.codeTo);
    }
    tr.setNodeMarkup(pos, undefined, { ...node.attrs, code: updatedCode });
  }

  // Apply ProseMirror text replacements in reverse order so earlier positions stay valid
  textMatches.sort((a, b) => b.from - a.from);
  for (const match of textMatches) {
    tr.insertText(replacement, match.from, match.to);
  }

  tr.setMeta(searchAndReplacePluginKey, { activeIndex: 0 });
  view.dispatch(tr);
  return getSearchState(view);
}
