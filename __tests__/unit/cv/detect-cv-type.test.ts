// @vitest-environment node
import { describe, expect, it } from "vitest";
import { detectCvType } from "@/lib/cv/detect-cv-type";
import { readCvFixture, type CvFixture } from "./cv-test-fixtures";

function bytesOf(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

describe("detectCvType", () => {
  it.each<[CvFixture, "pdf" | "docx"]>([
    ["text-cv.pdf", "pdf"],
    ["encrypted-cv.pdf", "pdf"],
    ["text-cv.docx", "docx"],
    ["encrypted-cv.docx", "docx"],
    ["zip-bomb.docx", "docx"],
  ])("reads %s as %s from its bytes", (fixture, type) => {
    expect(detectCvType(readCvFixture(fixture))).toBe(type);
  });

  it.each<CvFixture>(["image-named.pdf", "not-a-docx.zip"])(
    "refuses %s whatever its name says",
    (fixture) => {
      expect(detectCvType(readCvFixture(fixture))).toBeNull();
    },
  );

  it.each([
    ["no bytes", new Uint8Array()],
    ["a truncated PDF signature", bytesOf("%PDF")],
    ["a PDF signature after leading whitespace", bytesOf(" %PDF-1.7\n")],
    ["plain text mentioning word/document.xml", bytesOf("word/document.xml")],
    [
      "a truncated ZIP that has lost its central directory",
      readCvFixture("text-cv.docx").slice(0, 200),
    ],
  ])("refuses %s", (_case, bytes) => {
    expect(detectCvType(bytes)).toBeNull();
  });
});
