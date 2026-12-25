import { expect, test } from "bun:test";
import { renderMarkdown } from "../src/lib/markdown";

test("markdown escapes URLs once and keeps inline code literal", () => {
  expect(renderMarkdown("`**code**` [x](https://a.test/?a=1&b=2)")).toBe(
    '<p><code>**code**</code> <a href="https://a.test/?a=1&amp;b=2" rel="noreferrer" target="_blank">x</a></p>',
  );
});

test("markdown drops unsafe link protocols", () => {
  expect(renderMarkdown("[x](javascript:alert(1))")).toContain('href="#"');
});
