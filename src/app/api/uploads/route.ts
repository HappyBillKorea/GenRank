import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { LIMITS } from "@/config/site";
import { consumeIpLimit } from "@/lib/ratelimit";

function sniff(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

// 사진 업로드. 파일 내용(매직 바이트)으로 형식을 확인하고 DB에 저장한다.
export async function POST(req: NextRequest) {
  if (Number(req.headers.get("content-length") ?? 0) > LIMITS.photoMaxBytes + 100_000)
    return NextResponse.json({ ok: false, message: "사진은 3MB 이하만 올릴 수 있습니다." }, { status: 413 });
  if (!(await isAdmin()) && !(await consumeIpLimit("upload")))
    return NextResponse.json({ ok: false, message: "오늘 올릴 수 있는 사진 수를 초과했습니다." }, { status: 429 });
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ ok: false, message: "파일이 없습니다." }, { status: 400 });
  if (file.size > LIMITS.photoMaxBytes) return NextResponse.json({ ok: false, message: "사진은 3MB 이하만 올릴 수 있습니다." }, { status: 413 });
  const data = new Uint8Array(await file.arrayBuffer());
  const mime = sniff(data);
  if (!mime) return NextResponse.json({ ok: false, message: "JPG, PNG, WEBP 사진만 올릴 수 있습니다." }, { status: 400 });
  const up = await prisma.upload.create({ data: { mime, data } });
  return NextResponse.json({ ok: true, url: `/api/uploads/${up.id}` });
}
