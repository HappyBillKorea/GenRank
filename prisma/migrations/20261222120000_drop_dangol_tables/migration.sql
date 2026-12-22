-- 예전 서비스(단골집 지도·사장님용 진단/시안)의 표를 지운다. 지금 서비스는 이 표들을 쓰지 않는다.
-- 남기는 표: app_state, api_call_log, gr_cache, checks, check_votes
-- (지우기 전에 운영 DB 볼륨 백업을 만들어 두었다: before-drop-dangol-tables-2026-12-22)
-- 서로를 가리키는 외래 키는 CASCADE 로 함께 지운다. 이미 없는 표는 건너뛴다.
DROP TABLE IF EXISTS
  "applications",
  "businesses",
  "categories",
  "category_cache",
  "dangol_guards",
  "dangol_shops",
  "diagnoses",
  "entity_search_cache",
  "extracted_pages",
  "faq_items",
  "leads",
  "prospects",
  "rate_limit_log",
  "regions",
  "shop_ranks",
  "uploads"
CASCADE;
