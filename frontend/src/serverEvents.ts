/** Reads server-sent events from a response. EventSource can't send a bearer token or a body, so this reads it by hand. */
export async function* serverEvents<T>(response: Response): AsyncGenerator<{ name: string; data: T }> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    const blocks = (buffer + value).split("\n\n");
    buffer = blocks.pop()!;
    for (const block of blocks) {
      const lines = block.split("\n");
      const field = (key: string) => lines.find((line) => line.startsWith(`${key}: `))?.slice(key.length + 2);
      const data = field("data");
      if (data) yield { name: field("event") ?? "message", data: JSON.parse(data) };
    }
  }
}
