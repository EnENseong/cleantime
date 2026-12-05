import { beforeEach, describe, expect, it } from 'vitest';
import { forgetCompleted, markCompleted, takeCompleted } from './fresh-completion';

describe('완료 연출 표시', () => {
  beforeEach(forgetCompleted);

  it('같은 일정의 같은 회차에서 한 번만 쓰인다', () => {
    markCompleted('a', 3);
    expect(takeCompleted('a', 3)).toBe(true);
    expect(takeCompleted('a', 3)).toBe(false);
  });

  it.each([
    ['다른 일정', 'b', 3],
    ['다른 회차', 'a', 4],
  ])('%s이면 쓰지 않고 지운다', (_, id, round) => {
    markCompleted('a', 3);
    expect(takeCompleted(id, round)).toBe(false);
    expect(takeCompleted('a', 3)).toBe(false);
  });

  it('화면을 떠나면 남지 않는다', () => {
    markCompleted('a', 3);
    forgetCompleted();
    expect(takeCompleted('a', 3)).toBe(false);
  });
});
