import { CATEGORIES, positionOf } from "../config";

const ART = new Map(CATEGORIES.map((c) => [c.key, c.art]));
/** 카테고리 → public/art 의 그림 이름. 유소년은 무늬 없는 회색 선수(골키퍼는 장갑 낀 그림) */
export const artKey = (cat: string, keeper = false) => ART.get(cat) ?? (keeper && positionOf(cat) !== "GK" ? "youthgk" : "youth");
