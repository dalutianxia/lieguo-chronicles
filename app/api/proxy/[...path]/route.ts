import { NextRequest } from "next/server";
import dns from "node:dns";

dns.setDefaultResultOrder("ipv4first");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

const TARGET = "https://ldrnxrivhnsuakrerrqpg.supabase.co";

async function proxy(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path } = await ctx.params;
    const target = `${TARGET}/${path.join("/")}${req.nextUrl.search}`;

    const headers = new Headers();
    req.headers.forEach((v, k) => {
      const lk = k.toLowerCase();
      if (!["host", "connection", "content-length", "accept-encoding"].includes(lk)) {
        headers.set(k, v);
      }
    });

    const res = await fetch(target, {
      method: req.method,
      headers,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : await req.arrayBuffer(),
      redirect: "manual",
    });

    const out = new Headers(res.headers);
    out.delete("content-encoding");
    out.delete("content-length");

    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers: out,
    });
  } catch (e: any) {
    return Response.json(
      {
        error: String(e?.message || e),
        cause: String(e?.cause?.message || e?.cause || ""),
        code: String(e?.cause?.code || e?.code || ""),
      },
      { status: 502 }
    );
  }
}

export {
  proxy as GET,
  proxy as POST,
  proxy as PUT,
  proxy as PATCH,
  proxy as DELETE,
  proxy as OPTIONS,
  proxy as HEAD,
};
