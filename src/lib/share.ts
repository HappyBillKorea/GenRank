import "server-only";
import { prisma } from "@/lib/db";
import { getCategoryView } from "@/lib/categories";
import { isKeywordKey, keywordOf } from "@/lib/category-key";
import { getDetailView, getShopStanding } from "@/lib/diagnosis";
import { TITLE_LABEL, titleMessage, titleTier, type Standing, type TitleTier } from "@/lib/fun";

export type ShareCardData = {
  shopName: string;
  categoryName: string;
  tier: TitleTier;
  title: string;
  message: string;
  standing: Standing;
  weekStart: string | null;
};

/**
 * 공유 카드에 들어갈 내용. 저장된 확인 결과만 읽는다(GenRank 호출 0건).
 * 칭호의 근거가 되는 순위 자료가 없으면 null (카드를 만들지 않는다).
 */
export async function getShareCard(id: string): Promise<ShareCardData | null> {
  const d = await prisma.diagnosis.findUnique({ where: { id } });
  if (!d) return null;
  const [view, detail, { standing }] = await Promise.all([getCategoryView(d.categoryKey), getDetailView(d), getShopStanding(d)]);
  if (!standing) return null;
  const selected = view?.name ?? (isKeywordKey(d.categoryKey) ? keywordOf(d.categoryKey) : "선택한 업종");
  // 업체 조회로 확인한 순위는 그 순위가 매겨진 업종 이름으로 적는다.
  const categoryName = (d.stage === 2 && detail?.overview?.categoryRank?.name) || selected;
  const tier = titleTier(standing.rank);
  return { shopName: d.searchName, categoryName, tier, title: TITLE_LABEL[tier], message: titleMessage(standing, categoryName), standing, weekStart: d.weekStart };
}
