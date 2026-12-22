import { NextResponse, type NextRequest } from "next/server";
import { conditionsQuery, parseConditions } from "@/lib/sim/conditions";

// 자바스크립트 없이 첫 화면 입력을 보냈을 때: /category/{제품군}?조건 으로 보낸다.
export function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const cat = (sp.get("cat") ?? "").trim().slice(0, 60);
  const url = new URL(cat ? `/category/${encodeURIComponent(cat.replace(/\s+/g, ""))}${conditionsQuery(parseConditions(sp))}` : "/", req.url);
  return NextResponse.redirect(url, 303);
}
