import { createServer } from "node:http";

const objects = new Map();
const origin = "http://127.0.0.1:3217";
createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1:3218");
  response.setHeader("Access-Control-Allow-Origin", origin);
  response.setHeader("Access-Control-Allow-Methods", "PUT");
  response.setHeader("Access-Control-Allow-Headers", "content-type,if-none-match");
  if (request.method === "OPTIONS" || url.pathname === "/health") {
    response.writeHead(204).end();
    return;
  }
  if (request.method === "POST" && url.pathname === "/ai/chat/completions") {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const payload = JSON.parse(Buffer.concat(chunks).toString());
    const content = payload.messages[1].content;
    if (payload.model === "limited:free" || content.includes("সংশোধিত দলিল")) { response.writeHead(429).end(); return; }
    if (!content.includes("দলিল হলো") || /দলিলটি যুক্ত করব|আরও একটি দলিল দেখা দরকার/.test(content)) {
      response.writeHead(400).end();
      return;
    }
    const sections = { title: "সফরের চূড়ান্ত ফতোয়া", question: "সফরে নামাজ", evidences: "দলিল হলো", consensus: "পর্যালোচিত", ruling: "প্রকাশিত সিদ্ধান্ত" };
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(sections) } }] }));
    return;
  }
  if (request.method === "PUT") {
    const bytes = Number(url.pathname.split("/").at(-1)?.split("-")[0]);
    const headers = url.searchParams.get("X-Amz-SignedHeaders");
    if (headers !== "content-length;content-type;host;if-none-match" ||
        request.headers["if-none-match"] !== "*" || Number(request.headers["content-length"]) !== bytes ||
        bytes <= 0 || bytes > 153600) { response.writeHead(400).end(); return; }
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    if (objects.has(url.pathname)) { response.writeHead(412).end(); return; }
    const body = Buffer.concat(chunks);
    if (body.length !== bytes) { response.writeHead(400).end(); return; }
    objects.set(url.pathname, { body, type: request.headers["content-type"] });
    response.writeHead(200).end();
    return;
  }
  const object = objects.get(url.pathname);
  if (!object) { response.writeHead(404).end(); return; }
  const range = request.headers.range === "bytes=0-29";
  const body = range ? object.body.subarray(0, 30) : object.body;
  if (range) response.setHeader("Content-Range", `bytes 0-${body.length - 1}/${object.body.length}`);
  response.writeHead(range ? 206 : 200, { "Content-Type": object.type, "Content-Length": body.length });
  response.end(request.method === "HEAD" ? undefined : body);
}).listen(3218, "127.0.0.1");
