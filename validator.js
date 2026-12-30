const { v4: uuidv4 } = require("uuid");

/**
 * Regex for standard UUID v4 format validation
 */
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Parses inline Markdown (inline code, links, bold, italic, strikethrough)
 * into BlockNote inline content items.
 */
function parseInlineMarkdown(text) {
  if (typeof text !== "string" || text.length === 0) return [];

  const tokens = [];
  // Match inline code, markdown links, bold (**...**), strikethrough (~~...~~), italic (*...*)
  const pattern = /(`[^`]+`|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|~~([^~]+)~~|\*([^*\n]+)\*)/g;
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({
        type: "text",
        text: text.slice(lastIndex, match.index),
        styles: {},
      });
    }

    const full = match[0];
    if (full.startsWith("`") && full.endsWith("`")) {
      tokens.push({
        type: "text",
        text: full.slice(1, -1),
        styles: { code: true },
      });
    } else if (match[2] !== undefined && match[3] !== undefined) {
      tokens.push({
        type: "link",
        href: match[3],
        content: [{ type: "text", text: match[2], styles: {} }],
      });
    } else if (match[4] !== undefined) {
      tokens.push({
        type: "text",
        text: match[4],
        styles: { bold: true },
      });
    } else if (match[5] !== undefined) {
      tokens.push({
        type: "text",
        text: match[5],
        styles: { strike: true },
      });
    } else if (match[6] !== undefined) {
      tokens.push({
        type: "text",
        text: match[6],
        styles: { italic: true },
      });
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push({
      type: "text",
      text: text.slice(lastIndex),
      styles: {},
    });
  }

  return tokens.length > 0 ? tokens : [{ type: "text", text, styles: {} }];
}

/**
 * Helper to normalize block content into an array of inline text/link objects
 */
function formatBlockContent(content, { parseMarkdown = false } = {}) {
  if (typeof content === "string") {
    return parseMarkdown
      ? parseInlineMarkdown(content)
      : [{ type: "text", text: content, styles: {} }];
  }
  if (Array.isArray(content)) {
    return content.map((item) => {
      if (typeof item === "string") {
        return { type: "text", text: item, styles: {} };
      }
      if (item && typeof item === "object") {
        if (item.type === "link") {
          return {
            type: "link",
            href: item.href || "",
            content: formatBlockContent(item.content || item.text || ""),
          };
        }
        if (item.type === "math") {
          return {
            type: "math",
            ...(item.props ? { props: item.props } : {}),
            content:
              typeof item.content === "string"
                ? item.content
                : formatBlockContent(item.content || item.text || ""),
          };
        }
        return {
          type: item.type || "text",
          text: String(item.text || ""),
          styles: item.styles && typeof item.styles === "object" ? item.styles : {},
        };
      }
      return { type: "text", text: String(item || ""), styles: {} };
    });
  }
  return [];
}

/**
 * Generates a unique valid UUID v4 for a block
 */
function getUniqueBlockId(id, seenIds) {
  let blockId = id && UUID_REGEX.test(String(id)) ? String(id) : uuidv4();
  if (seenIds && seenIds.has(blockId)) {
    blockId = uuidv4();
  }
  if (seenIds) seenIds.add(blockId);
  return blockId;
}

// ==========================================
// Individual Block Transformers
// ==========================================

function createHeadingBlock({ text = "", level = 1, props = {}, children = [], id, seenIds, parseMarkdown = false }) {
  return {
    id: getUniqueBlockId(id, seenIds),
    type: "heading",
    props: {
      backgroundColor: "default",
      textColor: "default",
      textAlignment: "left",
      level: [1, 2, 3].includes(Number(level)) ? Number(level) : 1,
      isToggleable: false,
      ...props,
    },
    content: formatBlockContent(text, { parseMarkdown }),
    children: Array.isArray(children) ? children : [],
  };
}

function createParagraphBlock({ text = "", props = {}, children = [], id, seenIds, parseMarkdown = false }) {
  return {
    id: getUniqueBlockId(id, seenIds),
    type: "paragraph",
    props: {
      backgroundColor: "default",
      textColor: "default",
      textAlignment: "left",
      ...props,
    },
    content: formatBlockContent(text, { parseMarkdown }),
    children: Array.isArray(children) ? children : [],
  };
}

function createBulletListItemBlock({ text = "", props = {}, children = [], id, seenIds, parseMarkdown = false }) {
  return {
    id: getUniqueBlockId(id, seenIds),
    type: "bulletListItem",
    props: {
      backgroundColor: "default",
      textColor: "default",
      textAlignment: "left",
      ...props,
    },
    content: formatBlockContent(text, { parseMarkdown }),
    children: Array.isArray(children) ? children : [],
  };
}

function createNumberedListItemBlock({ text = "", props = {}, children = [], id, seenIds, parseMarkdown = false }) {
  return {
    id: getUniqueBlockId(id, seenIds),
    type: "numberedListItem",
    props: {
      backgroundColor: "default",
      textColor: "default",
      textAlignment: "left",
      ...props,
    },
    content: formatBlockContent(text, { parseMarkdown }),
    children: Array.isArray(children) ? children : [],
  };
}

function createCheckListItemBlock({ text = "", checked = false, props = {}, children = [], id, seenIds, parseMarkdown = false }) {
  return {
    id: getUniqueBlockId(id, seenIds),
    type: "checkListItem",
    props: {
      backgroundColor: "default",
      textColor: "default",
      textAlignment: "left",
      checked: Boolean(checked),
      ...props,
    },
    content: formatBlockContent(text, { parseMarkdown }),
    children: Array.isArray(children) ? children : [],
  };
}

function createQuoteBlock({ text = "", props = {}, children = [], id, seenIds, parseMarkdown = false }) {
  return {
    id: getUniqueBlockId(id, seenIds),
    type: "quote",
    props: {
      backgroundColor: "default",
      textColor: "default",
      textAlignment: "left",
      ...props,
    },
    content: formatBlockContent(text, { parseMarkdown }),
    children: Array.isArray(children) ? children : [],
  };
}

function cleanCodeBlockText(rawText, defaultLang = "plain") {
  let text = typeof rawText === "string" ? rawText : extractTextFromBlock({ content: rawText });
  let language = defaultLang;

  if (!text) return { codeText: "", language };

  let trimmed = text.trim();
  if (trimmed.startsWith("```")) {
    const lines = text.split("\n");
    const startIdx = lines.findIndex((l) => l.trim().startsWith("```"));
    if (startIdx !== -1) {
      const fenceLine = lines[startIdx].trim();
      const detectedLang = fenceLine.slice(3).trim();
      if (detectedLang) {
        language = detectedLang;
      }
      lines.splice(startIdx, 1);
    }
    if (lines.length > 0 && lines[lines.length - 1].trim().startsWith("```")) {
      lines.pop();
    }
    text = lines.join("\n");
  }

  return { codeText: text, language };
}

function createCodeBlock({ text = "", language = "plain", props = {}, children = [], id, seenIds }) {
  const initialText = props.code !== undefined ? props.code : (text || "");
  const initialLang = props.language || language || "plain";

  const { codeText, language: cleanedLang } = cleanCodeBlockText(initialText, initialLang);

  const finalProps = {
    backgroundColor: "default",
    textColor: "default",
    textAlignment: "left",
    language: cleanedLang || "plain",
    code: codeText,
    ...props,
  };

  return {
    id: getUniqueBlockId(id, seenIds),
    type: "codeBlock",
    props: finalProps,
    content: formatBlockContent(codeText),
    children: Array.isArray(children) ? children : [],
  };
}

function createDividerBlock({ props = {}, id, seenIds }) {
  return {
    id: getUniqueBlockId(id, seenIds),
    type: "divider",
    props: { ...props },
    content: [],
    children: [],
  };
}

function createMathBlock({ text = "", props = {}, children = [], id, seenIds }) {
  const latex = typeof text === "string" ? text : extractTextFromBlock({ content: text });
  return {
    id: getUniqueBlockId(id, seenIds),
    type: "mathBlock",
    props: { ...props },
    content: latex,
    children: Array.isArray(children) ? children : [],
  };
}

function createAddDocBlock({ fileId, title, fileType, embedMode = "embed", props = {}, id, seenIds }) {
  const resolvedId = fileId || props.fileId || props.docId || "";
  return {
    id: getUniqueBlockId(id, seenIds),
    type: "addDoc",
    props: {
      fileId: resolvedId,
      docId: resolvedId,
      title: title || props.title || "Embedded File",
      fileType: fileType || props.fileType || "document-editor",
      embedMode: embedMode || props.embedMode || "embed",
      ...props,
    },
    content: [],
    children: [],
  };
}

/**
 * Normalizes any cell format (blockTableCell, legacy tableCell, InlineContent[], or string)
 * into a valid BlockNote 0.59 blockTableCell containing at least one block.
 */
function normalizeBlockTableCell(cell, { seenIds, parseMarkdown = false, isHeader = false } = {}) {
  const applyHeaderBold = (inlineItems) => {
    if (!isHeader || !Array.isArray(inlineItems)) return inlineItems;
    return inlineItems.map((item) => {
      if (item && item.type === "text") {
        return {
          ...item,
          styles: { bold: true, ...(item.styles || {}) },
        };
      }
      return item;
    });
  };

  if (cell && typeof cell === "object" && !Array.isArray(cell)) {
    if (cell.type === "blockTableCell") {
      const nestedBlocks =
        Array.isArray(cell.content) && cell.content.length > 0
          ? cell.content.map((b) => transformBlock(b, seenIds)).filter(Boolean)
          : [createParagraphBlock({ text: "", seenIds })];
      return {
        type: "blockTableCell",
        props: cell.props && typeof cell.props === "object" ? cell.props : {},
        content: nestedBlocks.length > 0 ? nestedBlocks : [createParagraphBlock({ text: "", seenIds })],
      };
    }

    // Legacy tableCell ({ type: "tableCell", props, content })
    const rawInline = formatBlockContent(cell.content !== undefined ? cell.content : cell.text || "", { parseMarkdown });
    return {
      type: "blockTableCell",
      props: cell.props && typeof cell.props === "object" ? cell.props : {},
      content: [
        createParagraphBlock({
          text: applyHeaderBold(rawInline),
          seenIds,
        }),
      ],
    };
  }

  // Raw string or InlineContent[]
  const rawInline = formatBlockContent(cell !== undefined && cell !== null ? cell : "", { parseMarkdown });
  return {
    type: "blockTableCell",
    props: {},
    content: [
      createParagraphBlock({
        text: applyHeaderBold(rawInline),
        seenIds,
      }),
    ],
  };
}

/**
 * Creates a BlockNote 0.59 `blockTable` block from either BlockNote JSON
 * (`blockTableContent` / legacy `tableContent` / `props.rows`) or parsed Markdown rows.
 */
function createBlockTableBlock({
  content,
  props = {},
  rows,
  headerRows,
  columnWidths,
  children = [],
  id,
  seenIds,
  parseMarkdown = false,
}) {
  const rawContentObj = content && typeof content === "object" && !Array.isArray(content) ? content : {};
  const rawRows = Array.isArray(rows)
    ? rows
    : Array.isArray(rawContentObj.rows)
      ? rawContentObj.rows
      : Array.isArray(props.rows)
        ? props.rows
        : [];

  const resolvedHeaderRows =
    headerRows !== undefined
      ? headerRows
      : rawContentObj.headerRows !== undefined
        ? rawContentObj.headerRows
        : 1;

  // Determine uniform column count so ProseMirror/BlockNote never receives ragged rows
  let maxCols = 0;
  const extractedRows = rawRows.map((row) => {
    const cells = Array.isArray(row) ? row : Array.isArray(row?.cells) ? row.cells : [];
    if (cells.length > maxCols) maxCols = cells.length;
    return cells;
  });

  const normalizedRows = extractedRows.map((cells, rowIdx) => {
    const padded = [...cells];
    while (padded.length < maxCols) padded.push("");
    const isHeader = Number(resolvedHeaderRows) > 0 && rowIdx < Number(resolvedHeaderRows);
    return {
      cells: padded.map((cell) =>
        normalizeBlockTableCell(cell, { seenIds, parseMarkdown, isHeader })
      ),
    };
  });

  const rawWidths = Array.isArray(columnWidths)
    ? columnWidths
    : Array.isArray(rawContentObj.columnWidths)
      ? rawContentObj.columnWidths
      : null;

  const resolvedColumnWidths =
    rawWidths && rawWidths.length === maxCols
      ? rawWidths
      : Array(maxCols).fill(undefined);

  const cleanProps = { ...props };
  delete cleanProps.rows;

  return {
    id: getUniqueBlockId(id, seenIds),
    type: "blockTable",
    props: {
      textColor: "default",
      ...cleanProps,
    },
    content: {
      type: "blockTableContent",
      columnWidths: resolvedColumnWidths,
      ...(Number(resolvedHeaderRows) > 0 ? { headerRows: Number(resolvedHeaderRows) } : {}),
      rows: normalizedRows,
    },
    children: Array.isArray(children) ? children : [],
  };
}

/**
 * Transforms any raw block object into a standard BlockNote block schema based on its type
 */
function transformBlock(block, seenIds = new Set()) {
  if (!block || typeof block !== "object") return null;

  const type = block.type || "paragraph";
  const props = block.props && typeof block.props === "object" ? block.props : {};
  const children = Array.isArray(block.children)
    ? block.children.map((child) => transformBlock(child, seenIds)).filter(Boolean)
    : [];

  const textContent = block.content !== undefined ? block.content : extractTextFromBlock(block);

  switch (type) {
    case "heading":
      return createHeadingBlock({ text: textContent, level: props.level || 1, props, children, id: block.id, seenIds });
    case "header":
    case "headerH1":
      return createHeadingBlock({ text: block.data?.text || textContent, level: 1, props, children, id: block.id, seenIds });
    case "headerH2":
      return createHeadingBlock({ text: block.data?.text || textContent, level: 2, props, children, id: block.id, seenIds });
    case "headerH3":
      return createHeadingBlock({ text: block.data?.text || textContent, level: 3, props, children, id: block.id, seenIds });
    case "headerH4":
    case "headerH5":
    case "headerH6":
      return createHeadingBlock({ text: block.data?.text || textContent, level: 3, props, children, id: block.id, seenIds });
    case "paragraph":
      return createParagraphBlock({ text: block.data?.text || textContent, props, children, id: block.id, seenIds });
    case "bulletListItem":
      return createBulletListItemBlock({ text: textContent, props, children, id: block.id, seenIds });
    case "numberedListItem":
      return createNumberedListItemBlock({ text: textContent, props, children, id: block.id, seenIds });
    case "checkListItem":
      return createCheckListItemBlock({ text: textContent, checked: props.checked, props, children, id: block.id, seenIds });
    case "quote":
      return createQuoteBlock({ text: textContent, props, children, id: block.id, seenIds });
    case "code":
    case "jsCode":
      return createCodeBlock({ text: block.data?.html || block.data?.code || textContent, language: block.data?.language || "bash", props, children, id: block.id, seenIds });
    case "codeBlock":
      return createCodeBlock({ text: textContent, language: props.language, props, children, id: block.id, seenIds });
    case "table":
    case "blockTable":
      return createBlockTableBlock({
        content: block.content,
        props,
        rows: block.rows || block.data?.rows,
        children,
        id: block.id,
        seenIds,
      });
    case "mathBlock":
      return createMathBlock({ text: textContent, props, children, id: block.id, seenIds });
    case "delimiter":
    case "divider":
      return createDividerBlock({ props, id: block.id, seenIds });
    case "addDoc":
      return createAddDocBlock({
        fileId: props.fileId || props.docId,
        title: props.title,
        fileType: props.fileType,
        embedMode: props.embedMode || "embed",
        props,
        id: block.id,
        seenIds,
      });
    default:
      return createParagraphBlock({ text: block.data?.text || textContent, props, children, id: block.id, seenIds });
  }
}

function extractTextFromBlock(block) {
  if (typeof block.content === "string") return block.content;
  if (Array.isArray(block.content)) {
    return block.content
      .map((item) => (typeof item === "string" ? item : item?.text || ""))
      .join("");
  }
  if (block.data && typeof block.data === "object") {
    return block.data.text || block.data.html || block.data.code || "";
  }
  return block.text || "";
}

/**
 * Splits a single Markdown table row into trimmed cell strings,
 * preserving escaped pipes (`\|`) and pipes inside inline code spans (`` `a|b` ``).
 */
function splitMarkdownTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) trimmed = trimmed.slice(0, -1);

  const cells = [];
  let current = "";
  let inCode = false;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "\\" && i + 1 < trimmed.length && trimmed[i + 1] === "|") {
      current += "|";
      i++;
      continue;
    }
    if (ch === "`") {
      inCode = !inCode;
      current += ch;
      continue;
    }
    if (ch === "|" && !inCode) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Checks whether a line is a valid GFM table separator row (e.g. `| --- | :---: | ---: |`).
 */
function isMarkdownTableSeparator(line) {
  if (!line || !line.includes("|") && !line.includes("-")) return false;
  const cells = splitMarkdownTableRow(line);
  if (cells.length === 0) return false;
  return cells.every((cell) => /^:?-{3,}:?$/.test(cell.trim()));
}

/**
 * Converts raw markdown string into BlockNote JSON block objects using block transformers
 */
function convertMarkdownToBlockNoteBlocks(markdownText, seenIds = new Set()) {
  if (!markdownText) return [];
  const lines = String(markdownText).split("\n");
  const blocks = [];
  let inCodeBlock = false;
  let codeLanguage = "plain";
  let codeLines = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.trim().startsWith("```")) {
      if (inCodeBlock) {
        blocks.push(createCodeBlock({ text: codeLines.join("\n"), language: codeLanguage || "plain", seenIds }));
        inCodeBlock = false;
        codeLines = [];
      } else {
        inCodeBlock = true;
        codeLanguage = line.trim().slice(3).trim() || "plain";
        codeLines = [];
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) continue;

    // Detect GFM Markdown table (header line with '|' + separator line)
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isMarkdownTableSeparator(lines[i + 1].trim())
    ) {
      const tableRows = [splitMarkdownTableRow(trimmed)];
      i += 2; // Skip header and separator lines

      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes("|") || rowLine.startsWith("```")) {
          i--; // Step back so outer loop processes this non-table line
          break;
        }
        tableRows.push(splitMarkdownTableRow(rowLine));
        i++;
      }

      blocks.push(
        createBlockTableBlock({
          rows: tableRows,
          headerRows: 1,
          seenIds,
          parseMarkdown: true,
        })
      );
      continue;
    }

    // Check for markdown embed directives: ::addDoc{...}, ::embed[...]{...}, [embed: <fileId>]
    const addDocDirectiveMatch = trimmed.match(/^::addDoc\{(.*)\}$/i);
    const embedDirectiveMatch = trimmed.match(/^::embed\[(.*?)\]\{(.*)\}$/i);
    const shortcodeMatch = trimmed.match(/^\[embed(?:-doc)?:?\s*["']?([a-f0-9-]{36})["']?\s*(?:fileType=["']?(.*?)["']?)?\s*(?:title=["']?(.*?)["']?)?\]$/i);

    if (addDocDirectiveMatch) {
      const attrsStr = addDocDirectiveMatch[1];
      const getAttr = (key) => {
        const m = attrsStr.match(new RegExp(`${key}=["']([^"']*)["']|${key}=([^\\s}]+)`, "i"));
        return m ? (m[1] !== undefined ? m[1] : m[2]) : "";
      };
      const fId = getAttr("fileId") || getAttr("docId") || getAttr("id");
      const fTitle = getAttr("title") || "Embedded Document";
      const fType = getAttr("fileType") || "document";
      const eMode = getAttr("embedMode") || "embed";
      if (fId) {
        blocks.push(createAddDocBlock({ fileId: fId, title: fTitle, fileType: fType, embedMode: eMode, seenIds }));
        continue;
      }
    } else if (embedDirectiveMatch) {
      const fTitle = embedDirectiveMatch[1] || "Embedded Document";
      const attrsStr = embedDirectiveMatch[2];
      const getAttr = (key) => {
        const m = attrsStr.match(new RegExp(`${key}=["']([^"']*)["']|${key}=([^\\s}]+)`, "i"));
        return m ? (m[1] !== undefined ? m[1] : m[2]) : "";
      };
      const fId = getAttr("fileId") || getAttr("docId") || getAttr("id");
      const fType = getAttr("fileType") || "document";
      const eMode = getAttr("embedMode") || "embed";
      if (fId) {
        blocks.push(createAddDocBlock({ fileId: fId, title: fTitle, fileType: fType, embedMode: eMode, seenIds }));
        continue;
      }
    } else if (shortcodeMatch) {
      const fId = shortcodeMatch[1];
      const fType = shortcodeMatch[2] || "document";
      const fTitle = shortcodeMatch[3] || "Embedded Document";
      if (fId) {
        blocks.push(createAddDocBlock({ fileId: fId, title: fTitle, fileType: fType, embedMode: "embed", seenIds }));
        continue;
      }
    }

    if (trimmed.startsWith("# ")) {
      blocks.push(createHeadingBlock({ text: trimmed.slice(2).trim(), level: 1, seenIds, parseMarkdown: true }));
    } else if (trimmed.startsWith("## ")) {
      blocks.push(createHeadingBlock({ text: trimmed.slice(3).trim(), level: 2, seenIds, parseMarkdown: true }));
    } else if (trimmed.startsWith("### ")) {
      blocks.push(createHeadingBlock({ text: trimmed.slice(4).trim(), level: 3, seenIds, parseMarkdown: true }));
    } else if (/^[-*]\s+\[([ xX])\]\s+/.test(trimmed)) {
      const m = trimmed.match(/^[-*]\s+\[([ xX])\]\s+(.*)$/);
      blocks.push(createCheckListItemBlock({ text: m[2].trim(), checked: m[1].toLowerCase() === "x", seenIds, parseMarkdown: true }));
    } else if (trimmed.startsWith("* ") || trimmed.startsWith("- ")) {
      blocks.push(createBulletListItemBlock({ text: trimmed.slice(2).trim(), seenIds, parseMarkdown: true }));
    } else if (/^\d+\.\s/.test(trimmed)) {
      const itemText = trimmed.replace(/^\d+\.\s/, "").trim();
      blocks.push(createNumberedListItemBlock({ text: itemText, seenIds, parseMarkdown: true }));
    } else if (trimmed.startsWith("> ")) {
      blocks.push(createQuoteBlock({ text: trimmed.slice(2).trim(), seenIds, parseMarkdown: true }));
    } else if (trimmed === "---" || trimmed === "***") {
      blocks.push(createDividerBlock({ seenIds }));
    } else {
      blocks.push(createParagraphBlock({ text: trimmed, seenIds, parseMarkdown: true }));
    }
  }

  return blocks;
}

/**
 * Creates and transforms raw input/details into a clean array of BlockNote blocks
 */
function createBlocksFromDetails(rawContent) {
  if (!rawContent && rawContent !== "") return [];
  const seenIds = new Set();

  if (Array.isArray(rawContent)) {
    const blocks = rawContent.map((b) => transformBlock(b, seenIds)).filter(Boolean);
    if (blocks.length > 0) return blocks;
  }

  const textContent = String(rawContent).trim();

  // Try extracting JSON array bounds [ ... ] from textContent
  const firstBracket = textContent.indexOf("[");
  const lastBracket = textContent.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    try {
      const jsonCandidate = textContent.substring(firstBracket, lastBracket + 1);
      const parsed = JSON.parse(jsonCandidate);
      if (Array.isArray(parsed)) {
        const blocks = parsed.map((b) => transformBlock(b, seenIds)).filter(Boolean);
        if (blocks.length > 0) return blocks;
      }
    } catch (e) {
      console.warn("[DocumentEditorValidator] JSON parse fallback to markdown conversion.");
    }
  }

  return convertMarkdownToBlockNoteBlocks(textContent, seenIds);
}

/**
 * Validates raw content and returns structured document-editor payload
 * @param {string|Array|Object} rawContent
 * @returns {Array<Object>} Document payload structure
 */
function validateAndTransform(rawContent) {
  const formattedBlocks = createBlocksFromDetails(rawContent);
  return [
    {
      type: "document-editor",
      data: {
        blocks: formattedBlocks,
      },
    },
  ];
}

module.exports = {
  validateAndTransform,
  createBlocksFromDetails,
  transformBlock,
  createBlockTableBlock,
  convertMarkdownToBlockNoteBlocks,
  parseInlineMarkdown,
  cleanCodeBlockText,
};
