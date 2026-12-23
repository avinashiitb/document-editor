import { sanitizeBlocks, extractMarkdownMath, parseMarkdownWithMath } from './editorUtils';

describe('sanitizeBlocks', () => {
  test('upgrades legacy simple table blocks to blockTable while preserving metadata and cell props', () => {
    const legacyDoc = [
      {
        id: 'tbl-1',
        type: 'table',
        props: { textColor: 'default' },
        content: {
          type: 'tableContent',
          columnWidths: [180, 240],
          headerRows: 1,
          headerCols: 0,
          rows: [
            {
              cells: [
                {
                  type: 'tableCell',
                  props: { backgroundColor: 'gray', textColor: 'default', textAlignment: 'left' },
                  content: [{ type: 'text', text: 'Header 1', styles: { bold: true } }],
                },
                'Header 2',
              ],
            },
            {
              cells: [
                {
                  type: 'tableCell',
                  props: { colspan: 2, rowspan: 1 },
                  content: [
                    { type: 'text', text: 'See ', styles: {} },
                    {
                      type: 'link',
                      href: 'https://example.com',
                      content: [{ type: 'text', text: 'docs', styles: {} }],
                    },
                  ],
                },
              ],
            },
          ],
        },
        children: [],
      },
    ];

    const result = sanitizeBlocks(legacyDoc);
    expect(result).toHaveLength(1);
    expect(result[0].type).toBe('blockTable');
    expect(result[0].content.type).toBe('blockTableContent');
    expect(result[0].content.columnWidths).toEqual([180, 240]);
    expect(result[0].content.headerRows).toBe(1);

    const row0 = result[0].content.rows[0].cells;
    expect(row0[0]).toEqual({
      type: 'blockTableCell',
      props: { backgroundColor: 'gray', textColor: 'default', textAlignment: 'left' },
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Header 1', styles: { bold: true } }],
        },
      ],
    });
    expect(row0[1]).toEqual({
      type: 'blockTableCell',
      props: {},
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Header 2', styles: {} }],
        },
      ],
    });

    const row1Cell0 = result[0].content.rows[1].cells[0];
    expect(row1Cell0.props).toEqual({ colspan: 2, rowspan: 1 });
    expect(row1Cell0.content[0].content[1]).toEqual({
      type: 'link',
      href: 'https://example.com',
      content: [{ type: 'text', text: 'docs', styles: {} }],
    });
  });

  test('preserves blockTable cells with multiple nested blocks and ensures empty cells get a paragraph', () => {
    const doc = [
      {
        type: 'blockTable',
        content: {
          type: 'blockTableContent',
          rows: [
            {
              cells: [
                {
                  type: 'blockTableCell',
                  props: {},
                  content: [
                    { type: 'bulletListItem', content: 'Item 1' },
                    { type: 'checkListItem', props: { checked: true }, content: 'Done' },
                  ],
                },
                {
                  type: 'blockTableCell',
                  props: {},
                  content: [],
                },
              ],
            },
          ],
        },
      },
    ];

    const result = sanitizeBlocks(doc);
    const cells = result[0].content.rows[0].cells;
    expect(cells[0].content).toHaveLength(2);
    expect(cells[0].content[0].type).toBe('bulletListItem');
    expect(cells[0].content[1].type).toBe('checkListItem');
    expect(cells[1].content).toEqual([{ type: 'paragraph', content: [] }]);
  });

  test('preserves mathBlock and inline math content without mangling', () => {
    const doc = [
      {
        type: 'mathBlock',
        content: 'a^2 + b^2 = c^2',
      },
      {
        type: 'mathBlock',
        content: [{ type: 'text', text: 'E = mc^2', styles: {} }],
      },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Formula: ', styles: {} },
          { type: 'math', props: {}, content: [{ type: 'text', text: 'e^{i\\pi} + 1 = 0', styles: {} }] },
        ],
      },
    ];

    const result = sanitizeBlocks(doc);
    expect(result[0]).toEqual({ type: 'mathBlock', content: 'a^2 + b^2 = c^2' });
    expect(result[1]).toEqual({
      type: 'mathBlock',
      content: [{ type: 'text', text: 'E = mc^2', styles: {} }],
    });
    expect(result[2].content[1]).toEqual({
      type: 'math',
      props: {},
      content: [{ type: 'text', text: 'e^{i\\pi} + 1 = 0', styles: {} }],
    });
  });

  test('preserves custom codeBlock, column_list, column, and addDoc blocks', () => {
    const doc = [
      {
        type: 'column_list',
        children: [
          {
            type: 'column',
            props: { width: '1' },
            children: [
              {
                type: 'codeBlock',
                props: { language: 'javascript', code: 'const x = 1;', wordWrap: 'true' },
              },
            ],
          },
        ],
      },
      {
        type: 'addDoc',
        props: { fileId: 'f1', title: 'Spec', fileType: 'document', embedMode: 'card' },
      },
    ];

    const result = sanitizeBlocks(doc);
    expect(result[0].type).toBe('column_list');
    expect(result[0].content).toBeUndefined();
    expect(result[0].children[0].type).toBe('column');
    expect(result[0].children[0].children[0].props.code).toBe('const x = 1;');
    expect(result[1].type).toBe('addDoc');
    expect(result[1].props.fileId).toBe('f1');
  });
});

describe('parseMarkdownWithMath', () => {
  test('extracts block math and inline math while ignoring code spans, fenced code blocks, and currency', () => {
    const md = [
      'Inline $E = mc^2$ and $\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}$.',
      '',
      'Currency: costs $5 and $10 total.',
      'Code span: `$not_math$` and `$$also_not_math$$`.',
      '',
      '$$',
      'A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}, \\quad \\det(A) = -2',
      '$$',
      '',
      '```js',
      'const price = "$100";',
      'const block = "$$x$$";',
      '```',
    ].join('\n');

    const { text, blockMathMap, inlineMathMap } = extractMarkdownMath(md);

    expect(inlineMathMap.size).toBe(2);
    expect(Array.from(inlineMathMap.values())).toEqual([
      'E = mc^2',
      '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}',
    ]);

    expect(blockMathMap.size).toBe(1);
    expect(Array.from(blockMathMap.values())).toEqual([
      'A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}, \\quad \\det(A) = -2',
    ]);

    expect(text).toContain('costs $5 and $10 total.');
    expect(text).toContain('`$not_math$` and `$$also_not_math$$`');
    expect(text).toContain('const price = "$100";');
    expect(text).toContain('const block = "$$x$$";');
  });

  test('restores mathBlock and inline math nodes losslessly through parseMarkdownWithMath', () => {
    const md = 'Intro $e^{i\\pi} + 1 = 0$ end.\n\n$$\n\\int_0^\\infty e^{-x^2}\\,dx\n$$';

    const blocks = parseMarkdownWithMath(md, (preprocessed) =>
      preprocessed
        .split(/\n\n+/)
        .map((chunk) => chunk.trim())
        .filter(Boolean)
        .map((chunk) => ({
          type: 'paragraph',
          content: [{ type: 'text', text: chunk, styles: {} }],
        }))
    );

    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toEqual({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Intro ', styles: {} },
        { type: 'math', content: 'e^{i\\pi} + 1 = 0' },
        { type: 'text', text: ' end.', styles: {} },
      ],
    });
    expect(blocks[1]).toEqual({
      type: 'mathBlock',
      content: '\\int_0^\\infty e^{-x^2}\\,dx',
    });
  });
});
