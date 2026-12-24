import { describe, expect, it } from 'vitest';
import { delayDuring, type TimedEvent } from './interactionDelay';

const controls = document.createElement('div');
const input = controls.appendChild(document.createElement('input'));
const outside = document.createElement('button');
const event = (startTime: number, duration: number, interactionId: number, target: Node | null = input): TimedEvent => ({ startTime, duration, interactionId, target });
const RUN = { start: 1000, end: 2000 };

describe('delayDuring', () => {
  it('takes the longest event of each interaction, then the slowest interaction', () => {
    const events = [event(1100, 24, 1), event(1150, 80, 1), event(1300, 40, 2)];
    expect(delayDuring(RUN, events, controls)).toEqual({ interactions: 2, worstMs: 80 });
  });

  it.each([
    ['before the run', event(999, 500, 1)],
    ['after the run', event(2001, 500, 1)],
    ['outside the test controls, like the click on Run', event(1500, 500, 1, outside)],
    ['on an element that is gone', event(1500, 500, 1, null)],
    ['that belong to no interaction, like mouse moves', event(1500, 500, 0)],
  ])('ignores events %s', (_name, e) => {
    expect(delayDuring(RUN, [e], controls)).toEqual({ interactions: 0, worstMs: 0 });
  });

  it('counts an interaction that started in the run and was painted after it', () => {
    expect(delayDuring(RUN, [event(1990, 120, 1)], controls).worstMs).toBe(120);
  });
});
