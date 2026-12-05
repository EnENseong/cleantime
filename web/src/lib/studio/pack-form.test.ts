import { describe, expect, it } from 'vitest';
import {
  emptyForm,
  errorFieldLabels,
  imageProblem,
  isDirty,
  priceModeOf,
  errorsFromMissing,
  firstFormError,
  moveItem,
  normalizeForm,
  parseFormValues,
  toDraftPayload,
  validateForSave,
  validateForSubmit,
  type PackFormValues,
} from './pack-form';

const full = (): PackFormValues => ({
  title: '드럼 세탁기 고무패킹 관리',
  summary: '고무패킹 곰팡이를 막는 월 1회 관리',
  category: 'washer',
  conditionLabel: '드럼 세탁기',
  price: '0',
  cycle: '30',
  supplies: [
    { name: '마른 수건', purpose: '물기 제거', criteria: '' },
    { name: '고무장갑', purpose: '손 보호', criteria: '손목까지' },
  ],
  steps: ['문을 열어 둔다', '패킹을 닦는다'],
  sourceNote: '제조사 관리 안내',
});

describe('임시 저장 검증', () => {
  it('이름만 있으면 저장할 수 있다', () => {
    expect(validateForSave({ ...emptyForm(), title: '  드럼 세탁기 고무패킹 관리 ' })).toEqual({});
  });

  it('이름이 없으면 이름 오류', () => {
    expect(validateForSave(emptyForm()).title).toMatch(/팩 이름/);
  });

  it('적어 둔 가격·주기는 형식을 본다', () => {
    const e = validateForSave({ ...emptyForm(), title: 'x', price: '7', cycle: '400' });
    expect(Object.keys(e)).toEqual(['price', 'cycle']);
  });
});

describe('전시 신청 검증', () => {
  it('모두 채우면 오류 없음 (무료 0P, 5P 단위 유료도 가능)', () => {
    expect(validateForSubmit(full())).toEqual({});
    expect(validateForSubmit({ ...full(), price: '1500' })).toEqual({});
  });

  it('이름만 있는 초안은 신청할 수 없고, 화면 순서상 첫 오류는 소개', () => {
    const e = validateForSubmit({ ...emptyForm(), title: '이름만' });
    expect(Object.keys(e)).toEqual(['summary', 'category', 'conditionLabel', 'price', 'cycle', 'supplies', 'steps', 'sourceNote']);
    expect(firstFormError(e)).toBe('summary');
  });

  it('출처만 빠지면 출처, 가격 7P면 가격', () => {
    expect(Object.keys(validateForSubmit({ ...full(), sourceNote: ' ' }))).toEqual(['sourceNote']);
    expect(Object.keys(validateForSubmit({ ...full(), price: '7' }))).toEqual(['price']);
  });

  it('준비물은 이름과 용도가 모두 있어야 한다', () => {
    const e = validateForSubmit({ ...full(), supplies: [{ name: '수건', purpose: '', criteria: '' }] });
    expect(e.supplies).toMatch(/이름과 용도/);
  });
});

describe('정리 · 전송 형식', () => {
  it('빈 준비물 줄·빈 단계는 빼고 순서는 그대로', () => {
    const v = normalizeForm({ ...full(), supplies: [...full().supplies, { name: ' ', purpose: '', criteria: '' }], steps: ['b', ' ', 'a'] });
    expect(v.supplies.map((s) => s.name)).toEqual(['마른 수건', '고무장갑']);
    expect(v.steps).toEqual(['b', 'a']);
  });

  it('DB 본문: 빈 값은 null, 숫자는 숫자로', () => {
    expect(toDraftPayload({ ...emptyForm(), title: 'x' })).toMatchObject({ category: null, price_points: null, cycle_days: null, supplies: [], steps: [] });
    expect(toDraftPayload(full())).toMatchObject({ category: 'washer', price_points: 0, cycle_days: 30 });
  });

  it('받은 JSON은 아는 키만 남긴다', () => {
    const v = parseFormValues({ title: 'x', category: 'nope', supplies: [{ name: 'a', extra: 1 }], steps: ['s', 3] });
    expect(v).toMatchObject({ title: 'x', category: '', supplies: [{ name: 'a', purpose: '', criteria: '' }], steps: ['s', ''] });
    expect(parseFormValues('x')).toBeNull();
  });

  it('DB의 빠진 항목 → 화면 칸', () => {
    expect(Object.keys(errorsFromMissing(['source_note', 'price_points', 'unknown']))).toEqual(['sourceNote', 'price']);
  });
});

describe('moveItem', () => {
  it('위·아래로 옮기고 원본은 바꾸지 않는다', () => {
    const list = ['a', 'b', 'c'];
    expect(moveItem(list, 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveItem(list, 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(list, 0, -1)).toEqual(list);
    expect(list).toEqual(['a', 'b', 'c']);
  });
});

describe('12-J 작성 화면 도움', () => {
  it('이미지는 JPG·PNG·WEBP 2MB까지, 고른 즉시 같은 규칙으로 거른다', () => {
    expect(imageProblem({ type: 'image/png', size: 2 * 1024 * 1024 })).toBeNull();
    expect(imageProblem({ type: 'image/gif', size: 10 })).toMatch('JPG·PNG·WEBP');
    expect(imageProblem({ type: 'image/jpeg', size: 3.4 * 1024 * 1024 })).toMatch('3.4MB');
  });

  it('가격 방식: 빈 값은 미선택, 0은 무료, 그 밖은 포인트', () => {
    expect(priceModeOf('')).toBe('');
    expect(priceModeOf(' 0 ')).toBe('free');
    expect(priceModeOf('500')).toBe('paid');
  });

  it('채울 곳 이름은 화면 순서대로', () => {
    expect(errorFieldLabels({ sourceNote: 'x', summary: 'y', supplies: 'z' })).toEqual(['소개', '준비물', '출처']);
    expect(errorFieldLabels(undefined)).toEqual([]);
  });

  it('앞뒤 공백·빈 줄만 다르면 바뀌지 않은 것으로 본다', () => {
    const saved = { ...emptyForm(), title: '창틀' };
    expect(isDirty(saved, { ...saved, title: '창틀 ', steps: ['', ''] })).toBe(false);
    expect(isDirty(saved, { ...saved, summary: '새 소개' })).toBe(true);
  });
});
