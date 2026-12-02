// Server-sent events, read from a fetch() stream (EventSource can't send an Authorization header)

/** Parse "event: x\ndata: {...}\n\n" blocks; returns what's left over */
export const parseSse = (buffer: string, onEvent: (event: string, data: string) => void) => {
  const blocks = buffer.split("\n\n");
  const rest = blocks.pop() ?? "";
  for (const block of blocks) {
    let event = "message";
    const data: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).trim());
    }
    if (data.length) onEvent(event, data.join("\n"));
  }
  return rest;
};
