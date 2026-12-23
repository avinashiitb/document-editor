/**
 * Sanitize inline content arrays (text, links, inline math, etc.) without treating
 * nested inline content as block arrays.
 */
const sanitizeInlineContent = (content) => {
  if (typeof content === 'string') {
    return [{ type: 'text', text: content, styles: {} }];
  }
  if (!Array.isArray(content)) {
    return [];
  }

  return content.map((inline) => {
    if (typeof inline === 'string') {
      return { type: 'text', text: inline, styles: {} };
    }
    if (!inline || typeof inline !== 'object') {
      return { type: 'text', text: '', styles: {} };
    }

    if (inline.type === 'link') {
      return {
        type: 'link',
        href: inline.href || '',
        content: sanitizeInlineContent(inline.content),
      };
    }

    if (inline.type === 'math') {
      const plainContent =
        typeof inline.content === 'string'
          ? inline.content
          : Array.isArray(inline.content)
            ? inline.content.map((item) =>
                typeof item === 'string'
                  ? { type: 'text', text: item, styles: {} }
                  : { type: 'text', text: item?.text || '', styles: {} }
              )
            : '';
      return {
        type: 'math',
        ...(inline.props ? { props: inline.props } : {}),
        content: plainContent,
      };
    }

    if (inline.type && inline.type !== 'text') {
      return {
        ...inline,
        ...(inline.content !== undefined
          ? {
              content:
                typeof inline.content === 'string'
                  ? inline.content
                  : sanitizeInlineContent(inline.content),
            }
          : {}),
      };
    }

    return {
      type: 'text',
      text: inline.text || '',
      styles: inline.styles || {},
    };
  });
};

/**
 * Normalize a single table cell (legacy simple tableCell / inline content or blockTableCell)
 * into a valid BlockNote 0.59 blockTableCell containing at least one block.
 */
const normalizeToBlockTableCell = (cell) => {
  if (cell && typeof cell === 'object' && !Array.isArray(cell)) {
    if (cell.type === 'blockTableCell') {
      const sanitizedCellBlocks =
        Array.isArray(cell.content) && cell.content.length > 0
          ? sanitizeBlocks(cell.content)
          : [{ type: 'paragraph', content: [] }];
      return {
        ...cell,
        type: 'blockTableCell',
        props: cell.props || {},
        content: sanitizedCellBlocks,
      };
    }

    // Legacy tableCell with inline content -> wrap inline content in a paragraph block
    return {
      type: 'blockTableCell',
      props: cell.props || {},
      content: [
        {
          type: 'paragraph',
          content: sanitizeInlineContent(cell.content),
        },
      ],
    };
  }

  // Raw string or InlineContent[] cell sugar
  return {
    type: 'blockTableCell',
    props: {},
    content: [
      {
        type: 'paragraph',
        content: sanitizeInlineContent(cell),
      },
    ],
  };
};

/**
 * Robust sanitation helper to convert legacy/invalid block configurations to standard BlockNote structure.
 *
 * @param {Array} blocks - Array of block objects to sanitize
 * @returns {Array} Sanitized block list matching standard BlockNote specifications
 */
export const sanitizeBlocks = (blocks) => {
  if (!Array.isArray(blocks)) return [];

  return blocks.map((block) => {
    if (!block || typeof block !== 'object') {
      return { type: 'paragraph', content: [] };
    }

    const sanitized = { ...block };

    // Handle both legacy simple `table` blocks and 0.59 `blockTable` blocks,
    // upgrading legacy `table` blocks seamlessly to `blockTable` so old saved documents work with block tables.
    if (sanitized.type === 'table' || sanitized.type === 'blockTable') {
      sanitized.type = 'blockTable';
      if (
        sanitized.content &&
        typeof sanitized.content === 'object' &&
        !Array.isArray(sanitized.content)
      ) {
        const tableContent = { ...sanitized.content, type: 'blockTableContent' };
        if (Array.isArray(tableContent.rows)) {
          tableContent.rows = tableContent.rows.map((row) => {
            if (row && typeof row === 'object' && Array.isArray(row.cells)) {
              return {
                ...row,
                cells: row.cells.map(normalizeToBlockTableCell),
              };
            }
            return { cells: [] };
          });
        } else {
          tableContent.rows = [];
        }
        sanitized.content = tableContent;
      } else {
        sanitized.content = {
          type: 'blockTableContent',
          rows: [],
        };
      }
    } else if (sanitized.type === 'column_list' || sanitized.type === 'column') {
      sanitized.content = undefined;
    } else if (sanitized.type === 'mathBlock') {
      if (typeof sanitized.content === 'string') {
        // Keep partial plain-content string as-is
      } else if (Array.isArray(sanitized.content)) {
        sanitized.content = sanitized.content.map((item) =>
          typeof item === 'string'
            ? { type: 'text', text: item, styles: {} }
            : { type: 'text', text: item?.text || '', styles: {} }
        );
      } else {
        sanitized.content = '';
      }
    } else {
      sanitized.content = sanitizeInlineContent(sanitized.content);
    }

    // Map unsupported 'code' blocks gracefully to standard paragraphs with code inline styling
    if (sanitized.type === 'code') {
      sanitized.type = 'paragraph';
      const rawText = block.content || '';
      sanitized.content = [
        {
          type: 'text',
          text: typeof rawText === 'string' ? rawText : JSON.stringify(rawText),
          styles: { code: true },
        },
      ];
    }

    if (sanitized.type === 'codeBlock') {
      let codeText = '';
      if (sanitized.content && Array.isArray(sanitized.content)) {
        codeText = sanitized.content.map((inline) => inline.text || '').join('');
      } else if (typeof sanitized.content === 'string') {
        codeText = sanitized.content;
      }
      sanitized.props = {
        ...sanitized.props,
        code: sanitized.props?.code || codeText,
      };
      sanitized.content = [];
    }

    // Recursively sanitize child blocks
    if (sanitized.children) {
      sanitized.children = sanitizeBlocks(sanitized.children);
    }

    return sanitized;
  });
};

const BLOCK_MATH_TOKEN_RE = /BNMATHBLOCK(\d+)END/g;
const INLINE_MATH_TOKEN_RE = /(BNMATHINLINE\d+END)/g;

/**
 * Extracts LaTeX display math ($$...$$) and inline math ($...$) from raw Markdown
 * before passing it to BlockNote's Markdown parser, skipping fenced code blocks
 * and inline code spans so backslashes (\\, \,) and symbols are preserved losslessly.
 */
export const extractMarkdownMath = (markdown) => {
  const blockMathMap = new Map();
  const inlineMathMap = new Map();
  if (typeof markdown !== 'string' || !markdown.includes('$')) {
    return { text: markdown, blockMathMap, inlineMathMap };
  }

  let out = '';
  let i = 0;
  const len = markdown.length;

  const isEscaped = (idx) => {
    let backslashes = 0;
    let j = idx - 1;
    while (j >= 0 && markdown[j] === '\\') {
      backslashes++;
      j--;
    }
    return backslashes % 2 === 1;
  };

  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  while (i < len) {
    const atLineStart = i === 0 || markdown[i - 1] === '\n';

    // Handle fenced code blocks (``` or ~~~)
    if (atLineStart) {
      let j = i;
      while (j < len && markdown[j] === ' ' && j - i < 3) j++;
      const ch = markdown[j];
      if (ch === '`' || ch === '~') {
        let k = j;
        while (k < len && markdown[k] === ch) k++;
        const runLen = k - j;
        if (runLen >= 3) {
          const lineEnd = markdown.indexOf('\n', k);
          const endIdx = lineEnd === -1 ? len : lineEnd + 1;
          const restOfLine = markdown.slice(k, lineEnd === -1 ? len : lineEnd);
          if (!inFence) {
            // Opening backtick fence cannot contain backticks in its info string
            if (ch === '~' || !restOfLine.includes('`')) {
              inFence = true;
              fenceChar = ch;
              fenceLen = runLen;
              out += markdown.slice(i, endIdx);
              i = endIdx;
              continue;
            }
          } else if (ch === fenceChar && runLen >= fenceLen && restOfLine.trim() === '') {
            inFence = false;
            out += markdown.slice(i, endIdx);
            i = endIdx;
            continue;
          }
        }
      }
    }

    if (inFence) {
      const lineEnd = markdown.indexOf('\n', i);
      const endIdx = lineEnd === -1 ? len : lineEnd + 1;
      out += markdown.slice(i, endIdx);
      i = endIdx;
      continue;
    }

    // Skip inline code spans (`...`, ``...``, etc.)
    if (markdown[i] === '`' && !isEscaped(i)) {
      let tickEnd = i;
      while (tickEnd < len && markdown[tickEnd] === '`') tickEnd++;
      const tickCount = tickEnd - i;
      const closing = '`'.repeat(tickCount);
      let searchPos = tickEnd;
      let closeIdx = -1;
      while (searchPos < len) {
        const idx = markdown.indexOf(closing, searchPos);
        if (idx === -1) break;
        const afterIdx = idx + tickCount;
        const prevIsTick = idx > 0 && markdown[idx - 1] === '`';
        const nextIsTick = afterIdx < len && markdown[afterIdx] === '`';
        if (!prevIsTick && !nextIsTick) {
          closeIdx = afterIdx;
          break;
        }
        searchPos = idx + 1;
      }
      if (closeIdx !== -1) {
        out += markdown.slice(i, closeIdx);
        i = closeIdx;
        continue;
      }
    }

    // Display math: $$...$$
    if (markdown[i] === '$' && markdown[i + 1] === '$' && !isEscaped(i)) {
      let searchPos = i + 2;
      let closeIdx = -1;
      while (searchPos < len) {
        const idx = markdown.indexOf('$$', searchPos);
        if (idx === -1) break;
        if (!isEscaped(idx)) {
          closeIdx = idx;
          break;
        }
        searchPos = idx + 1;
      }

      if (closeIdx !== -1) {
        const rawLatex = markdown.slice(i + 2, closeIdx).trim();
        if (rawLatex.length > 0) {
          const lineStartIdx = markdown.lastIndexOf('\n', i - 1) + 1;
          const beforeOnLine = markdown.slice(lineStartIdx, i);
          const nextNewline = markdown.indexOf('\n', closeIdx + 2);
          const afterOnLine = markdown.slice(
            closeIdx + 2,
            nextNewline === -1 ? len : nextNewline
          );
          const isStandaloneBlock =
            beforeOnLine.trim() === '' && afterOnLine.trim() === '';

          if (isStandaloneBlock) {
            const token = `BNMATHBLOCK${blockMathMap.size}END`;
            blockMathMap.set(token, rawLatex);
            out += `\n\n${token}\n\n`;
          } else {
            const token = `BNMATHINLINE${inlineMathMap.size}END`;
            inlineMathMap.set(token, rawLatex);
            out += token;
          }
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Inline math: $...$ (single line, no leading/trailing space to avoid currency false positives)
    if (
      markdown[i] === '$' &&
      markdown[i + 1] !== '$' &&
      !isEscaped(i)
    ) {
      const lineEnd = markdown.indexOf('\n', i + 1);
      const limit = lineEnd === -1 ? len : lineEnd;
      let closeIdx = -1;
      for (let j = i + 1; j < limit; j++) {
        if (markdown[j] === '$' && !isEscaped(j)) {
          if (markdown[j + 1] !== '$') {
            closeIdx = j;
            break;
          }
        }
      }

      if (closeIdx !== -1) {
        const inner = markdown.slice(i + 1, closeIdx);
        if (inner.length > 0 && !/^\s|\s$/.test(inner)) {
          const token = `BNMATHINLINE${inlineMathMap.size}END`;
          inlineMathMap.set(token, inner);
          out += token;
          i = closeIdx + 1;
          continue;
        }
      }
    }

    out += markdown[i];
    i++;
  }

  return { text: out, blockMathMap, inlineMathMap };
};

const restoreInlineMath = (content, inlineMathMap) => {
  if (!Array.isArray(content) || inlineMathMap.size === 0) return content;

  const result = [];
  for (const item of content) {
    if (typeof item === 'string') {
      if (item.includes('BNMATHINLINE')) {
        const parts = item.split(INLINE_MATH_TOKEN_RE);
        for (const part of parts) {
          if (!part) continue;
          if (inlineMathMap.has(part)) {
            result.push({ type: 'math', content: inlineMathMap.get(part) });
          } else {
            result.push({ type: 'text', text: part, styles: {} });
          }
        }
      } else {
        result.push(item);
      }
    } else if (item && typeof item === 'object') {
      if (item.type === 'link' && Array.isArray(item.content)) {
        result.push({
          ...item,
          content: restoreInlineMath(item.content, inlineMathMap),
        });
      } else if (
        (item.type === 'text' || !item.type) &&
        !item.styles?.code &&
        typeof item.text === 'string' &&
        item.text.includes('BNMATHINLINE')
      ) {
        const parts = item.text.split(INLINE_MATH_TOKEN_RE);
        for (const part of parts) {
          if (!part) continue;
          if (inlineMathMap.has(part)) {
            result.push({ type: 'math', content: inlineMathMap.get(part) });
          } else {
            result.push({
              type: 'text',
              text: part,
              styles: item.styles || {},
            });
          }
        }
      } else {
        result.push(item);
      }
    } else {
      result.push(item);
    }
  }
  return result;
};

/**
 * Restores extracted LaTeX display math (mathBlock) and inline math (math)
 * placeholders inside parsed BlockNote blocks.
 */
export const restoreMarkdownMath = (blocks, blockMathMap, inlineMathMap) => {
  if (!Array.isArray(blocks)) return [];
  if (blockMathMap.size === 0 && inlineMathMap.size === 0) return blocks;

  const out = [];
  for (const block of blocks) {
    if (!block || typeof block !== 'object') {
      out.push(block);
      continue;
    }

    const children = Array.isArray(block.children)
      ? restoreMarkdownMath(block.children, blockMathMap, inlineMathMap)
      : block.children;

    // Replace standalone block-math placeholder paragraphs with mathBlock
    if (block.type === 'paragraph' && blockMathMap.size > 0) {
      const plainText = Array.isArray(block.content)
        ? block.content
            .map((item) => (typeof item === 'string' ? item : item?.text || ''))
            .join('')
            .trim()
        : typeof block.content === 'string'
          ? block.content.trim()
          : '';

      if (blockMathMap.has(plainText)) {
        out.push({
          type: 'mathBlock',
          content: blockMathMap.get(plainText),
          ...(children ? { children } : {}),
        });
        continue;
      }

      if (plainText.includes('BNMATHBLOCK')) {
        const segments = plainText.split(/(BNMATHBLOCK\d+END)/g);
        for (const seg of segments) {
          const trimmed = seg.trim();
          if (!trimmed) continue;
          if (blockMathMap.has(trimmed)) {
            out.push({ type: 'mathBlock', content: blockMathMap.get(trimmed) });
          } else {
            out.push({
              type: 'paragraph',
              content: restoreInlineMath(
                [{ type: 'text', text: trimmed, styles: {} }],
                inlineMathMap
              ),
            });
          }
        }
        continue;
      }
    }

    // Handle tables (both tableContent and blockTableContent)
    if (
      (block.type === 'table' || block.type === 'blockTable') &&
      block.content &&
      typeof block.content === 'object' &&
      Array.isArray(block.content.rows)
    ) {
      const nextRows = block.content.rows.map((row) => ({
        ...row,
        cells: Array.isArray(row.cells)
          ? row.cells.map((cell) => {
              if (cell && typeof cell === 'object' && !Array.isArray(cell)) {
                if (cell.type === 'blockTableCell') {
                  return {
                    ...cell,
                    content: restoreMarkdownMath(
                      cell.content,
                      blockMathMap,
                      inlineMathMap
                    ),
                  };
                }
                return {
                  ...cell,
                  content: restoreInlineMath(cell.content, inlineMathMap),
                };
              }
              return Array.isArray(cell)
                ? restoreInlineMath(cell, inlineMathMap)
                : cell;
            })
          : [],
      }));

      out.push({
        ...block,
        content: { ...block.content, rows: nextRows },
        ...(children ? { children } : {}),
      });
      continue;
    }

    out.push({
      ...block,
      ...(Array.isArray(block.content)
        ? { content: restoreInlineMath(block.content, inlineMathMap) }
        : {}),
      ...(children ? { children } : {}),
    });
  }

  // Avoid unused regex lint warning if needed
  BLOCK_MATH_TOKEN_RE.lastIndex = 0;

  return out;
};

/**
 * Parses Markdown into BlockNote blocks while preserving LaTeX display math ($$...$$)
 * and inline math ($...$) losslessly.
 */
export const parseMarkdownWithMath = (markdown, parseFn) => {
  const { text, blockMathMap, inlineMathMap } = extractMarkdownMath(markdown);
  const parsedBlocks = parseFn(text);
  const withMath = restoreMarkdownMath(parsedBlocks, blockMathMap, inlineMathMap);
  return sanitizeBlocks(withMath);
};
