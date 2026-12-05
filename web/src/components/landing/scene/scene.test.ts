import { describe, expect, it } from 'vitest';
import { LANDING_PACK_ID } from '@/lib/catalog/landing';
import { SEED_PACKS } from '@/lib/catalog/seed';
import { SCENE_AREAS } from './areas';
import { BACK, againScene, contactGaps, findPose, outPose } from './scenes';
import { buildTrack, evenPace, follow, progressAt, samePlace, settle } from './timeline';

// 1280×720에서 잰 값과 비슷한 배치
const TRACK = buildTrack({ stage: 671, findHeight: 2385, pickTop: 2385, againTop: 3727, againRun: 1690 });

describe('첫 화면 장면 계산 (11-2D-2)', () => {
  it('그림 속 부위는 대표 팩의 실제 부위와 순서까지 같아야 한다', () => {
    expect([...SCENE_AREAS]).toEqual(SEED_PACKS.find((p) => p.id === LANDING_PACK_ID)?.areas.map((a) => a.id));
  });

  it('청소 도구가 때를 뚫지 않아야 한다 (다섯 곳 × 400단계)', () => {
    SCENE_AREAS.forEach((id, hero) => {
      const gaps = Array.from({ length: 400 }, (_, i) => contactGaps(hero, i / 400)).flat();
      expect(gaps.length, id).toBeGreaterThan(0);
      expect(Math.min(...gaps), id).toBeGreaterThan(-1e-9);
    });
  });

  it('다 닦으면 때가 사라지고 14일 동안 다시 생겨야 한다', () => {
    SCENE_AREAS.forEach((id, hero) => {
      expect(againScene(hero, 1, 0).motes.every((m) => m.k === 0), id).toBe(true);
      expect(againScene(hero, 1, 14).motes.every((m) => m.k === 1 && !m.far), id).toBe(true);
    });
  });

  it('카메라 길은 장면 사이에서 끊기지 않아야 한다', () => {
    const end = findPose(1);
    const start = outPose(0);
    expect(start.az).toBeCloseTo(end.az, 5);
    expect(start.w).toBeCloseTo(end.w, 5);
    start.t.forEach((v, i) => expect(v).toBeCloseTo(end.t[i], 5));
    expect(outPose(1).az).toBe(BACK.az);
    expect(outPose(1).w).toBeCloseTo(BACK.w, 3);
  });

  it('같은 스크롤 위치는 언제나 같은 장면이어야 한다', () => {
    expect(progressAt(0, TRACK)).toMatchObject({ find: 0, out: 0, slide: 0, again: 0, wipe: 0, day: 0 });
    expect(progressAt(TRACK.again + TRACK.againRun, TRACK)).toMatchObject({ find: 1, out: 1, again: 1, wipe: 1, day: 14 });
  });

  it('완성 구도 가까이에서 멈추면 정착하고, 진행 방향과 반대로는 당기지 않아야 한다', () => {
    const hold = TRACK.holds[0];
    const near = hold.from - hold.before * 0.3;
    expect(settle(near, TRACK.holds, 1, true)).toBeCloseTo(hold.from, 5);
    expect(settle(near, TRACK.holds, 1, false)).toBeGreaterThanOrEqual(near);
    expect(settle(near, TRACK.holds, -1, false)).toBe(near);
    expect(settle(10, TRACK.holds, 1, true)).toBe(10);
  });

  it('보간은 60Hz와 120Hz에서 같은 자리에 닿고 정확히 멈춰야 한다', () => {
    const run = (dt: number, ms: number) => {
      let at = { pos: 0, vel: 0 };
      for (let t = 0; t < ms; t += dt) at = follow(at, 100, dt, 400);
      return at;
    };
    expect(run(1000 / 60, 200).pos).toBeCloseTo(run(1000 / 120, 200).pos, -1);
    expect(run(1000 / 60, 1000)).toEqual({ pos: 100, vel: 0 });
  });

  it('아주 빠른 스크롤에서도 정한 거리보다 뒤처지지 않아야 한다', () => {
    expect(follow({ pos: 0, vel: 0 }, 5000, 16, 300).pos).toBe(4700);
    expect(follow({ pos: 5000, vel: 0 }, 0, 16, 300).pos).toBe(300);
  });

  it('시간 나누기는 처음과 끝을 지키고 되돌아가지 않아야 한다', () => {
    const pace = evenPace(findPose, { left: 600, top: 49, width: 640, height: 671 }, 1280, 720);
    const values = Array.from({ length: 50 }, (_, i) => pace(i / 49));
    expect(values[0]).toBeCloseTo(0, 3);
    expect(values[49]).toBeCloseTo(1, 3);
    values.slice(1).forEach((v, i) => expect(v).toBeGreaterThanOrEqual(values[i]));
  });

  it('화면 크기가 바뀌어도 보던 장면의 같은 자리를 찾아야 한다', () => {
    expect(samePlace(50, [0, 100, 300], [0, 200, 900])).toBe(100);
    expect(samePlace(200, [0, 100, 300], [0, 200, 900])).toBe(550);
    expect(samePlace(400, [0, 100, 300], [0, 200, 900])).toBe(1000);
  });
});
