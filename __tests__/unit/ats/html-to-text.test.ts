import { describe, expect, it } from "vitest";
import { htmlToPlainText } from "@/lib/ats/html-to-text";

describe("htmlToPlainText", () => {
  it("removes script, style and noscript elements with their content", () => {
    const html =
      '<p>Hello</p><script>alert("x")</script><style>p { color: red; }</style><noscript>Enable JavaScript</noscript><p>World</p>';

    expect(htmlToPlainText(html)).toBe("Hello\n\nWorld");
  });

  it("keeps heading case, prefixes list items, drops link URLs, normalises spaces and collapses blank lines", () => {
    const html =
      '<h2>About the Role</h2><p>Build&nbsp;things</p><p></p><p></p><ul><li>One</li><li>Two</li></ul><p><a href="https://example.com/apply">Apply</a></p>';

    expect(htmlToPlainText(html)).toBe(
      "About the Role\n\nBuild things\n\n- One\n- Two\n\nApply",
    );
  });
});
