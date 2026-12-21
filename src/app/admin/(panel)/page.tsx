import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

// 관리자 첫 화면은 단골집 관리다.
export default async function AdminHome() {
  await requireAdmin();
  redirect("/admin/dangol");
}
