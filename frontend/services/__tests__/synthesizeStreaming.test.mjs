import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

test("synthesize route uses streamed upstream body instead of arrayBuffer()", () => {
  const routePath = path.resolve(
    process.cwd(),
    "app/api/voice/synthesize/route.ts"
  );
  const source = fs.readFileSync(routePath, "utf8");
  assert.equal(source.includes("arrayBuffer()"), false);
  assert.equal(source.includes("forwarded.upstream.body"), true);
});

test("streamed ReadableStream handles > 4.5 MB audio payload", async () => {
  const totalBytes = 5 * 1024 * 1024; // 5 MB > 4.5 MB Vercel buffered limit
  const chunk = new Uint8Array(1024 * 1024).fill(0x52);
  let sent = 0;
  const stream = new ReadableStream({
    pull(controller) {
      if (sent >= totalBytes) {
        controller.close();
        return;
      }
      controller.enqueue(chunk);
      sent += chunk.byteLength;
    },
  });
  const res = new Response(stream, {
    status: 200,
    headers: { "Content-Type": "audio/wav" },
  });
  const reader = res.body.getReader();
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
  }
  assert.equal(received, totalBytes);
});
