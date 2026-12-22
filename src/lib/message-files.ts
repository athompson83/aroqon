import { filename, fileType } from "./lead-file-schema";

// Read only explicitly attached, base64-encoded parts from an exported email.
// Never display email HTML, contact a remote host, or trust a MIME filename as a path.
export const maxMessageSize = 36 * 1024 * 1024;

export function messageFiles(source: string): File[] {
  if (source.length > maxMessageSize) throw new Error("Use a message under 36 MB.");
  const result: File[] = [];
  for (const section of source.replaceAll("\r\n", "\n").split(/^--[^\n]{1,200}$/m)) {
    const part = section.trim();
    const end = part.indexOf("\n\n");
    if (end < 1 || end > 16384) continue;
    const headers = part.slice(0, end).replace(/\n[ \t]+/g, " ");
    const disposition = /^content-disposition:\s*attachment\s*;([^\n]*)/im.exec(headers);
    if (!disposition || !/^content-transfer-encoding:[ \t]*base64[ \t]*$/im.test(headers)) continue;
    const name = /(?:^|;)\s*filename\s*=\s*(?:"([^"]+)"|([^;\s]+))/i.exec(disposition[1]);
    const parsed = filename.safeParse(name?.[1] || name?.[2]);
    if (!parsed.success) continue;
    const type = fileType(parsed.data);
    const declared = /^content-type:\s*([^;\s]+)/im.exec(headers)?.[1]?.toLowerCase();
    if (declared !== type && declared !== "application/octet-stream") continue;
    const data = part.slice(end + 2).replace(/\s/g, "");
    if (!data || data.length % 4 !== 0 || result.length >= 30)
      throw new Error("Check the message for incomplete or extra attachments.");
    let decoded: string;
    try {
      decoded = atob(data);
    } catch {
      throw new Error("Could not read an attachment. Check the message source.");
    }
    const bytes = Uint8Array.from(decoded, (c) => c.charCodeAt(0));
    result.push(new File([bytes], parsed.data, { type }));
  }
  if (!result.length)
    throw new Error(
      "No supported attachments found. Try the original EML file or add the files directly.",
    );
  return result;
}
