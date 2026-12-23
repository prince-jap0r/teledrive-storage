import { db } from "@/db";
import { shares } from "@/db/schema";
import { eq, lt, count } from "drizzle-orm";
export async function POST(r: Request) {
  if (
    r.headers.get("x-drive") !== "share" ||
    Number(r.headers.get("content-length") || Infinity) > 3000000
  )
    return new Response(null, { status: 413 });
  await db.delete(shares).where(lt(shares.expires, new Date()));
  if ((await db.select({ n: count() }).from(shares))[0].n >= 100)
    return new Response(null, { status: 429 });
  const id = crypto.randomUUID(),
    name = new URL(r.url).searchParams.get("name")?.slice(0, 220) || "file";
  const body = await r.arrayBuffer();
  if (body.byteLength > 3000000) return new Response(null, { status: 413 });
  await db
    .insert(shares)
    .values({
      id,
      name,
      data: Buffer.from(body).toString("base64"),
      expires: new Date(Date.now() + 86400000),
    });
  return Response.json({ id });
}
export async function GET(r: Request) {
  const id = new URL(r.url).searchParams.get("id") || "";
  const [file] = await db.select().from(shares).where(eq(shares.id, id));
  if (!file || file.expires <= new Date()) {
    await db.delete(shares).where(lt(shares.expires, new Date()));
    return new Response("Link expired or unavailable", { status: 404 });
  }
  return new Response(new Uint8Array(Buffer.from(file.data, "base64")), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
