import { buildSearchRegex, findSearchMatches } from './SearchAndReplaceExtension';

/**
 * Lightweight mock of a ProseMirror doc tree for testing findSearchMatches
 * across standard textblocks, multi-span inline formatting, inline math, and custom codeBlocks.
 */
function createMockDoc(nodes) {
  return {
    descendants(cb) {
      let pos = 0;
      for (const node of nodes) {
        cb(node, pos);
        pos += node.nodeSize || 20;
      }
    },
  };
}

function createTextblock(children) {
  return {
    isTextblock: true,
    type: { name: 'paragraph' },
    nodeSize: 50,
    forEach(fn) {
      let offset = 0;
      for (const child of children) {
        fn(child, offset);
        offset += child.nodeSize;
      }
    },
  };
}

describe('SearchAndReplaceExtension helpers', () => {
  test('buildSearchRegex handles escaping, case sensitivity, and whole word', () => {
    expect(buildSearchRegex('')).toBeNull();

    const ci = buildSearchRegex('a+b');
    expect('A+B and a+b'.match(ci)).toEqual(['A+B', 'a+b']);

    const cs = buildSearchRegex('a+b', { caseSensitive: true });
    expect('A+B and a+b'.match(cs)).toEqual(['a+b']);

    const ww = buildSearchRegex('cat', { wholeWord: true });
    expect('cat catalog scatter cat'.match(ww)).toEqual(['cat', 'cat']);
  });

  test('findSearchMatches matches across formatted text runs, inline math, and custom codeBlock props', () => {
    const doc = createMockDoc([
      // Text split across bold/normal inline marks: "Block" + "Note"
      createTextblock([
        { isText: true, text: 'Hello Block', nodeSize: 11 },
        { isText: true, text: 'Note world', nodeSize: 10 },
      ]),
      // Text containing inline math
      createTextblock([
        { isText: true, text: 'Formula ', nodeSize: 8 },
        { isText: false, isInline: true, isTextblock: false, type: { name: 'math' }, textContent: 'E = mc^2', nodeSize: 10 },
      ]),
      // Custom CodeMirror codeBlock storing code in attrs.code
      {
        isTextblock: false,
        type: { name: 'codeBlock' },
        attrs: { code: 'const note = "BlockNote";\nconsole.log(note);' },
        nodeSize: 2,
      },
    ]);

    const bnMatches = findSearchMatches(doc, 'blocknote');
    expect(bnMatches).toHaveLength(2);
    expect(bnMatches[0]).toEqual({ kind: 'text', from: 7, to: 16 });
    expect(bnMatches[1]).toMatchObject({ kind: 'codeBlock', codeFrom: 14, codeTo: 23 });

    const mathMatches = findSearchMatches(doc, 'mc^2');
    expect(mathMatches).toHaveLength(1);
    expect(mathMatches[0].kind).toBe('text');
  });
});
