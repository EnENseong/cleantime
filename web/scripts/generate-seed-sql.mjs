// src/lib/catalog/seed.ts → supabase/seed.sql 생성
// 실행: npm run db:seed-sql   (Node 24의 타입 제거 기능으로 .ts를 직접 읽는다)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SEED_PACKS, SEED_SUPPLIES } from '../src/lib/catalog/seed.ts';

const lit = (v) => (v === null || v === undefined ? 'null' : typeof v === 'string' ? `'${v.replaceAll("'", "''")}'` : String(v));
const values = (rows) => rows.map((r) => `  (${r.map(lit).join(', ')})`).join(',\n');

export function buildSeedSql() {
  const ids = SEED_PACKS.map((p) => lit(p.id)).join(', ');
  const supplies = SEED_SUPPLIES.map((s) => [s.id, s.name, s.purpose, s.criteria, s.shop_url, s.shop_label]);
  const packs = SEED_PACKS.map((p) => [
    p.id, p.title, p.summary, p.category, p.condition_label, p.price_points, p.cycle_days,
    p.status, p.sort_order, p.source_note, p.is_demo_content,
  ]);
  const areas = SEED_PACKS.flatMap((p) => p.areas.map((a, i) => [p.id, a.id, a.name, a.description, i + 1]));
  const links = SEED_PACKS.flatMap((p) => p.supplies.map(([area, supply], i) => [p.id, area, supply, i + 1]));
  const steps = SEED_PACKS.flatMap((p) => p.steps.map(([area, body], i) => [p.id, area, i + 1, body]));
  return `-- 자동 생성 파일: scripts/generate-seed-sql.mjs (원본 src/lib/catalog/seed.ts). 직접 고치지 않는다.
-- 12-I: 출처는 각 팩의 source_note(확인한 공식 안내 또는 근거 없음 표시). 원격 기존 데이터에는 이 파일 대신 supabase/ops/12i-*.sql 을 쓴다(부위 삭제가 일정 FK를 깬다).
begin;

insert into public.supplies (id, name, purpose, criteria, shop_url, shop_label) values
${values(supplies)}
on conflict (id) do update set name = excluded.name, purpose = excluded.purpose, criteria = excluded.criteria,
  shop_url = excluded.shop_url, shop_label = excluded.shop_label;

insert into public.packs (id, title, summary, category, condition_label, price_points, cycle_days, status, sort_order, source_note, is_demo_content) values
${values(packs)}
on conflict (id) do update set title = excluded.title, summary = excluded.summary, category = excluded.category,
  condition_label = excluded.condition_label, price_points = excluded.price_points, cycle_days = excluded.cycle_days,
  status = excluded.status, sort_order = excluded.sort_order, source_note = excluded.source_note,
  is_demo_content = excluded.is_demo_content;

delete from public.pack_steps where pack_id in (${ids});
delete from public.pack_supplies where pack_id in (${ids});
delete from public.pack_areas where pack_id in (${ids});

insert into public.pack_areas (pack_id, id, name, description, sort_order) values
${values(areas)};

insert into public.pack_supplies (pack_id, area_id, supply_id, sort_order) values
${values(links)};

insert into public.pack_steps (pack_id, area_id, step_no, body) values
${values(steps)};

commit;
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = fileURLToPath(new URL('../supabase/seed.sql', import.meta.url));
  writeFileSync(out, buildSeedSql());
  console.info(`생성: ${out}`);
}
