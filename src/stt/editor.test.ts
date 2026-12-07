import { describe, expect, test } from "bun:test";
import { fakeTextarea } from "../testing/fakes.ts";
import { createLiveSpan, insertAtCursor, replaceAll } from "./editor.ts";

/** Like the real textarea: offsets count display cells, not string units. */
function cellTextarea(initial: string, cursor: number) {
  const draft = fakeTextarea(initial, cursor);
  const segmenter = new Intl.Segmenter();
  const stringOffset = (cells: number) => {
    const text = draft.plainText;
    for (const { index } of segmenter.segment(text)) {
      if (Bun.stringWidth(text.slice(0, index)) >= cells) return index;
    }
    return text.length;
  };
  return {
    ...draft,
    get plainText() {
      return draft.plainText;
    },
    get cursorOffset() {
      return Bun.stringWidth(draft.plainText.slice(0, draft.cursorOffset));
    },
    set cursorOffset(cells: number) {
      draft.cursorOffset = stringOffset(cells);
    },
    editBuffer: {
      offsetToPosition: (cells: number) => ({ row: 0, col: stringOffset(cells) }),
      getTextRange: (a: number, b: number) =>
        draft.plainText.slice(stringOffset(a), stringOffset(b)),
      measureText: (text: string) => Bun.stringWidth(text),
    },
  };
}

describe("insertAtCursor", () => {
  test("adds a separating space after a word", () => {
    const t = fakeTextarea("hello");
    insertAtCursor(t, "world");
    expect(t.plainText).toBe("hello world");
  });
  test("no extra space at start or after whitespace", () => {
    const a = fakeTextarea("");
    insertAtCursor(a, "hi");
    expect(a.plainText).toBe("hi");
    const b = fakeTextarea("hi ");
    insertAtCursor(b, "there");
    expect(b.plainText).toBe("hi there");
  });
});

describe("live span", () => {
  test("rewrites its own range in place, keeping surrounding text", () => {
    const t = fakeTextarea("before after", 6); // cursor after "before"
    const s = createLiveSpan(t);
    expect(s.set("xin")).toBe(true);
    expect(t.plainText).toBe("before xin after");
    expect(s.set("xin chào các bạn")).toBe(true);
    expect(t.plainText).toBe("before xin chào các bạn after");
    expect(s.set("xin chào")).toBe(true);
    expect(t.plainText).toBe("before xin chào after");
  });

  test("works across multiple lines", () => {
    const t = fakeTextarea("line one\nline two", 8);
    const s = createLiveSpan(t);
    s.set("A");
    s.set("ABC\nDEF");
    s.set("Z");
    expect(t.plainText).toBe("line one Z\nline two");
  });

  test("detaches when the user edits, and never overwrites their text", () => {
    const t = fakeTextarea("", 0);
    const s = createLiveSpan(t);
    s.set("hello");
    t.cursorOffset = t.plainText.length;
    t.insertText("!!"); // user typed
    expect(s.set("hello world")).toBe(false);
    expect(s.detached).toBe(true);
    expect(t.plainText).toBe("hello!!");
  });

  test("remove deletes only the owned text", () => {
    const t = fakeTextarea("keep", 4);
    const s = createLiveSpan(t);
    s.set("dictated words");
    s.remove();
    expect(t.plainText).toBe("keep");
  });

  test("remove preserves the draft when the editor counts cells instead of string units", () => {
    const t = cellTextarea("漢字 keep this", 2);
    const s = createLiveSpan(t);
    expect(s.set("đie\u0302\u0323n thoa\u0323i")).toBe(true);
    expect(s.set("kiểm tra")).toBe(true);
    expect(t.plainText).toBe("漢字 kiểm tra keep this");
    s.remove();
    expect(t.plainText).toBe("漢字 keep this");
  });

  test("replaceAll leaves no tail when the editor counts cells", () => {
    const t = cellTextarea("漢字 please fit the test", 0);
    replaceAll(t, "漢字 please fix the test");
    expect(t.plainText).toBe("漢字 please fix the test");
  });

  test("replaceAll swaps the whole field", () => {
    const t = fakeTextarea("fit the test");
    replaceAll(t, "fix the test");
    expect(t.plainText).toBe("fix the test");
    expect(t.cursorOffset).toBe(12);
  });
});
