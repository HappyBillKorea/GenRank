import "server-only";
import { getCatalog, type Catalog } from "@/lib/catalog";
import { mayFetchForVisitor, visitor } from "@/lib/visitor";

/** 제품군 목록. 저장본이 없을 때만 방문자 한도 안에서 GenRank /categories 를 한 번 부른다. */
export async function catalogForVisitor(): Promise<Catalog> {
  const c = await getCatalog();
  if (c.entries.length > 0) return c;
  const v = await visitor();
  if (v.bot || !(await mayFetchForVisitor())) return c;
  return getCatalog(true, "visit");
}
