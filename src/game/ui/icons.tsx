"use client";

import { Archive, Armchair, Backpack, Banknote, Briefcase, Clapperboard, Coffee, CookingPot, CreditCard, Crown, Dumbbell, FileText, Gem, Glasses, GraduationCap, HandCoins, HousePlug, Image as ImageIcon, KeyRound, Landmark, Layers, Languages, LineChart, MessageSquareText, Mic, Music, NotebookPen, Package, PhoneOff, PiggyBank, Radio, Refrigerator, Search, Server, ShieldCheck, Shirt, ShoppingBag, ShoppingCart, Signal, Sparkles, Sprout, Tag, TicketsPlane, ToyBrick, Trophy, Utensils, UtensilsCrossed, Wind, BedSingle, type LucideIcon } from "lucide-react";
import { CATEGORIES, positionOf } from "../config";

// 카테고리 상징 아이콘
const ICONS: Record<string, LucideIcon> = {
  "places-cafes": Coffee, "products-beauty-makeup": Sparkles, "products-fashion-accessories": Gem, "products-fashion-activewear": Dumbbell, "products-fashion-bags": ShoppingBag,
  "products-fashion-casual": Shirt, "products-fashion-denim": Tag, "products-fashion-eyewear": Glasses, "products-fashion-luggage": Backpack, "products-fashion-outerwear": Wind,
  "products-fashion-suits": Briefcase, "products-fashion-underwear": Layers, "products-home-cookware": CookingPot, "products-home-tableware": UtensilsCrossed, "services-restaurant-brands": Utensils, "software-ecommerce-shopping": ShoppingCart,
  "orgs-brands": Crown, "products-baby-nursery": BedSingle, "products-baby-toys": ToyBrick, "products-home-decor": Armchair, "products-sports-team": Trophy, "services-travel-booking": TicketsPlane,
  "software-ai-assistants": MessageSquareText, "software-ai-image": ImageIcon, "software-ai-meetings": Mic, "software-ai-writing": NotebookPen, "software-education-languages": Languages, "software-education-study": GraduationCap,
  "software-entertainment-live": Radio, "software-entertainment-musicstreaming": Music, "software-entertainment-videostreaming": Clapperboard, "software-lifestyle-translation": Languages,
  "products-home-appliances-major": Refrigerator, "services-financial-advisors": LineChart, "services-financial-banks": Banknote, "services-financial-insurance": ShieldCheck, "services-financial-loans": HandCoins,
  "services-financial-payments": CreditCard, "services-rental": KeyRound, "services-telecom-mobile": Signal, "software-finance-budgeting": PiggyBank, "software-finance-tax": FileText,
  "orgs-government": Landmark, "products-electronics-smarthome": HousePlug, "products-home-air": Wind, "products-home-storage": Archive, "services-hosting": Server, "services-logistics-courier": Package,
  "software-lifestyle-search": Search, "software-security-spam": PhoneOff, youth: Sprout,
};
export function CatIcon({ cat, size = 24 }: { cat: string; size?: number }) {
  const I = ICONS[cat] ?? Trophy;
  return <I size={size} strokeWidth={2.2} aria-hidden />;
}

const ART = new Map(CATEGORIES.map((c) => [c.key, c.art]));
/** 카테고리 → public/art 의 그림 이름. 유소년은 무늬 없는 회색 선수(골키퍼는 장갑 낀 그림) */
export const artKey = (cat: string, keeper = false) => ART.get(cat) ?? (keeper && positionOf(cat) !== "GK" ? "youthgk" : "youth");
