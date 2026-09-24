export async function readJsonBody(req, maxBytes = 64 * 1024 * 1024) {
  if (!req.headers?.["content-type"]?.startsWith("application/json")) throw new Error("JSON request required");
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error("input exceeds 64 MiB");
    chunks.push(chunk);
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
}
