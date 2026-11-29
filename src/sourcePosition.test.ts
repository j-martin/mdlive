import { describe, expect, test } from 'bun:test';
import { listContinuation, locateClick, shiftListItem, locateOffset, locateText, visibleSpaces } from './sourcePosition';

const blockOf = (source: string, block: string): { start: number; end: number } => {
  const start = source.indexOf(block);
  return { start, end: start + block.length };
};

describe('locateClick', () => {
  test('finds the clicked character in a plain paragraph', () => {
    const source = '# Title\n\nFirst paragraph.\n';
    const click = { ...blockOf(source, 'First paragraph.'), texts: ['First paragraph.'], offset: 6 };
    expect(locateClick(source, click)).toEqual({ line: 2, ch: 6 });
  });

  test('skips the Markdown syntax around formatted text', () => {
    const source = 'Some *em* and **bold** text.';
    const click = { start: 0, end: source.length, texts: ['Some ', 'em', ' and ', 'bold'], offset: 2 };
    expect(locateClick(source, click)).toEqual({ line: 0, ch: source.indexOf('bold') + 2 });
  });

  test('finds the right occurrence of a repeated word', () => {
    const source = 'go *go* go';
    const click = { start: 0, end: source.length, texts: ['go ', 'go', ' go'], offset: 1 };
    expect(locateClick(source, click)).toEqual({ line: 0, ch: 8 });
  });

  test('finds a click in a later line of a block', () => {
    const source = '- a\n- b\n';
    const click = { start: 0, end: source.length, texts: ['a', 'b'], offset: 0 };
    expect(locateClick(source, click)).toEqual({ line: 1, ch: 2 });
  });

  test('ignores the whitespace around a text', () => {
    const source = '| a | b |';
    const click = { start: 0, end: source.length, texts: [' b '], offset: 1 };
    expect(locateClick(source, click)).toEqual({ line: 0, ch: 6 });
  });

  test('falls back to the end of the last match when the clicked text is not in the source', () => {
    const source = 'Hello *there* &copy;';
    const click = { start: 0, end: source.length, texts: ['Hello ', 'there', ' ©'], offset: 1 };
    expect(locateClick(source, click)).toEqual({ line: 0, ch: source.indexOf('there') + 'there'.length });
  });

  test('stays inside the block', () => {
    const source = 'first\n\nsecond first';
    const click = { ...blockOf(source, 'second first'), texts: ['second first'], offset: 7 };
    expect(locateClick(source, click)).toEqual({ line: 2, ch: 7 });
  });
});

describe('locateText', () => {
  const source = 'Some *em* and **bold** text.';
  const block = { start: 0, end: source.length, texts: ['Some ', 'em', ' and ', 'bold', ' text.'] };

  test('finds the text that contains the offset', () => {
    expect(locateText(source, block, source.indexOf('bold') + 2)).toEqual({ index: 3, offset: 2 });
  });

  test('puts an offset right after a text at the end of that text', () => {
    expect(locateText(source, block, source.indexOf('bold') + 4)).toEqual({ index: 3, offset: 4 });
  });

  test('puts an offset inside Markdown syntax at the start of the next text', () => {
    expect(locateText(source, block, source.indexOf('**bold') + 1)).toEqual({ index: 3, offset: 0 });
  });

  test('keeps the whitespace around a text', () => {
    const table = { start: 0, end: 9, texts: [' a ', ' b '] };
    expect(locateText('| a | b |', table, 6)).toEqual({ index: 1, offset: 1 });
  });

  test('puts an offset after the last text at the end of the last text', () => {
    expect(locateText('- a\n- b\n', { start: 0, end: 8, texts: ['a', 'b'] }, 8)).toEqual({ index: 1, offset: 1 });
  });

  test('puts an offset in the spaces after a text at the end of that text, not in the next item', () => {
    expect(locateText('- a \n- b\n', { start: 0, end: 9, texts: ['a', 'b'] }, 4)).toEqual({ index: 0, offset: 1 });
  });

  test('returns null for a block without text', () => {
    expect(locateText('---\n', { start: 0, end: 4, texts: [] }, 1)).toBeNull();
  });
});

describe('listContinuation', () => {
  test('starts a new paragraph outside a list', () => {
    expect(listContinuation('Some text', 9)).toBe('\n\n');
  });

  test('repeats a bullet', () => {
    expect(listContinuation('- one', 5)).toBe('\n- ');
  });

  test('keeps the indentation of a nested bullet', () => {
    expect(listContinuation('- one\n  * two', 13)).toBe('\n  * ');
  });

  test('increments a numbered item', () => {
    expect(listContinuation('9. nine', 7)).toBe('\n10. ');
  });

  test('adds an empty checkbox after a task', () => {
    expect(listContinuation('- [x] done', 10)).toBe('\n- [ ] ');
  });

  test('inserts a single line break inside a code block', () => {
    expect(listContinuation('```\ncode', 8)).toBe('\n');
  });
});

describe('page copies', () => {
  test('work after a toString round trip', () => {
    const copy = new Function(`return ${locateOffset.toString()}`)() as typeof locateOffset;
    const text = new Function(`return ${locateText.toString()}`)() as typeof locateText;
    const list = new Function(`return ${listContinuation.toString()}`)() as typeof listContinuation;
    expect(copy('go *go* go', { start: 0, end: 10, texts: ['go ', 'go', ' go'], offset: 1 })).toBe(8);
    expect(text('go *go* go', { start: 0, end: 10, texts: ['go ', 'go', ' go'] }, 8)).toEqual({ index: 2, offset: 1 });
    expect(list('- one', 5)).toBe('\n- ');
  });
});

describe('trailing whitespace', () => {
  test('keeps a click after a trailing space of a text', () => {
    const source = 'Version **draft**';
    expect(locateOffset(source, { start: 0, end: source.length, texts: ['Version '], offset: 8 })).toBe(8);
  });

  test('finds a source offset after a trailing space of a text', () => {
    const source = 'Version **draft**';
    expect(locateText(source, { start: 0, end: source.length, texts: ['Version ', 'draft'] }, 8)).toEqual({ index: 0, offset: 8 });
  });
});

describe('visibleSpaces', () => {
  test('shows a space typed at the end of a line as a non-breaking space', () => {
    expect(visibleSpaces('foo ', 2, 5)).toBe('foo\u00a0');
  });

  test('turns the non-breaking space back into a space once a word follows', () => {
    expect(visibleSpaces('foo\u00a0b', 2, 5)).toBe('foo b');
  });

  test('keeps both spaces of a double space visible', () => {
    expect(visibleSpaces('foo  bar', 2, 6)).toBe('foo\u00a0\u00a0bar');
  });

  test('leaves spaces outside the range unchanged', () => {
    expect(visibleSpaces('a  b ', 4, 5)).toBe('a  b\u00a0');
  });
});

describe('shiftListItem', () => {
  const apply = (source: string, offset: number, outdent: boolean): string | null => {
    const shift = shiftListItem(source, offset, outdent);
    return shift === null ? null : source.slice(0, shift.from) + shift.text + source.slice(shift.to);
  };

  test('moves an item in under the previous item', () => {
    expect(apply('- a\n- b\n- c\n', 6, false)).toBe('- a\n  - b\n- c\n');
  });

  test('moves the items nested under it too', () => {
    expect(apply('- a\n- b\n  - c\n- d\n', 6, false)).toBe('- a\n  - b\n    - c\n- d\n');
  });

  test('moves a numbered item in by the width of the previous marker', () => {
    expect(apply('1. a\n2. b\n', 6, false)).toBe('1. a\n   1. b\n');
  });

  test('numbers a moved item after its new previous sibling', () => {
    expect(apply('1. a\n   1. b\n2. c\n', 15, false)).toBe('1. a\n   1. b\n   2. c\n');
    expect(apply('1. a\n   1. b\n2. c\n', 9, true)).toBe('1. a\n2. b\n2. c\n');
  });

  test('restarts at 1 a numbered item that follows a different list', () => {
    expect(apply('- a\n  2. b\n', 6, true)).toBe('- a\n1. b\n');
  });

  test('moves the caret with a marker that changes width', () => {
    const shift = shiftListItem('1. a\n   1. b\n10. c\n', 18, false);
    expect(shift?.text).toBe('   2. c');
    expect(shift?.caretDelta).toBe(2);
  });

  test('moves an item out to the level of its parent', () => {
    expect(apply('- a\n  - b\n- c\n', 6, true)).toBe('- a\n- b\n- c\n');
  });

  test('moves the nested items out when the item cannot move out', () => {
    expect(apply('- a\n  - b\n    - c\n  - d\n- e\n', 0, true)).toBe('- a\n- b\n  - c\n- d\n- e\n');
  });

  test('numbers the nested items it moves out after the item', () => {
    expect(apply('1. a\n   1. b\n   2. c\n', 0, true)).toBe('1. a\n2. b\n3. c\n');
    expect(apply('- a\n  2. b\n', 0, true)).toBe('- a\n1. b\n');
  });

  test('cannot move the first item in or a top level item out', () => {
    expect(shiftListItem('- a\n- b\n', 0, false)).toBeNull();
    expect(shiftListItem('- a\n- b\n', 4, true)).toBeNull();
  });

  test('ignores a line that is not an item', () => {
    expect(shiftListItem('text\n', 2, false)).toBeNull();
  });
});
