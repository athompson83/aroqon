import { expect, it } from "vitest";
import { messageFiles } from "@/lib/message-files";
const part =
  'Content-Type: application/pdf\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment;\r\n filename="brief.pdf"\r\n\r\nJVBERi0=';
it("extracts only named supported attachments, including folded disposition headers", async () => {
  const result = messageFiles(
    [
      "From: someone@example.test",
      part,
      part.replace("attachment", "inline"),
      part.replace("brief.pdf", "../file.pdf"),
      part.replace("brief.pdf", "clip.mp4").replace("application/pdf", "video/mp4"),
    ].join("\r\n--abc\r\n") + "\r\n--abc--",
  );
  expect(result.map((f) => f.name)).toEqual(["brief.pdf", "clip.mp4"]);
  expect(await result[0].text()).toBe("%PDF-");
});
it("ignores HTML, disallowed extensions, malformed base64 and type mismatches", () => {
  for (const input of [
    "<p>text</p>",
    part.replace("brief.pdf", "bad.html"),
    part.replace("base64", "other"),
    part.replace("JVBERi0=", "****"),
    part.replace("application/pdf", "text/html"),
  ])
    expect(() => messageFiles(input)).toThrow();
});
