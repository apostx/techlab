import { checkResult, findFirst, firstFailure, withSecondCheck } from '../../../../platform/checks';
import type { ServerAnswer, ServerOutcome } from '../../../../platform/server/run';
import type { CheckResult } from '../../../../platform/types';
import { SECOND_DATA, type Booking, type DataSet } from './data';

/** One request with its answer, and the pool after it. */
export interface Step {
  number: number;
  booking: Booking;
  /** Why the booking must fail, or null if it is valid. */
  obstacle: 'room' | 'taken' | 'guest' | null;
  answer: ServerAnswer;
  saved: boolean;
  /** The requests that hold a connection after this one. */
  holders: number[];
  /** The requests that wait for a connection. */
  waiting: number[];
}

export function readSteps(data: DataSet, answers: ServerAnswer[]): Step[] {
  const taken = new Set<string>();
  let holders: number[] = [];
  let waiting: number[] = [];
  let rows = 0;
  return data.bookings.map((booking, i) => {
    const answer = answers[i]!;
    const number = i + 1;
    const place = `${booking.roomId} ${booking.night}`;
    const obstacle = !data.rooms.some(({ id }) => id === booking.roomId) ? 'room' : booking.guest === null ? 'guest' : taken.has(place) ? 'taken' : null;
    if (!obstacle) taken.add(place);

    const pool = answer.notes.at(-1) as { inUse: number; waiting: number } | undefined;
    if (pool) {
      holders = [...holders, ...Array<number>(Math.max(pool.inUse - holders.length, 0)).fill(number)].slice(0, pool.inUse);
      waiting = pool.waiting > waiting.length ? [...waiting, number] : waiting.slice(waiting.length - pool.waiting);
    }
    const count = answer.state!.bookings!.length;
    const saved = count > rows;
    rows = count;
    return { number, booking, obstacle, answer, saved, holders, waiting };
  });
}

const isSuccess = (status: number | null) => status !== null && status >= 200 && status < 300;

function findRefusedGuest({ number, booking, answer, saved }: Step): string | null {
  if (answer.status === null) return `Request ${number} from ${booking.guest} never got an answer.`;
  if (answer.error) return `Request ${number} from ${booking.guest} ended with an error: ${answer.error.replace(/^Error: /, '')}.`;
  if (!isSuccess(answer.status)) return `Request ${number} from ${booking.guest} is valid, but got status ${answer.status}.`;
  return saved ? null : `The server confirmed request ${number} from ${booking.guest}, but did not save the booking.`;
}

/** Looks at the answers, the bookings and the pool. The code itself is never read. */
export function checkSteps(steps: Step[]): CheckResult[] {
  return [
    checkResult('valid', 'Every valid booking is confirmed', findFirst(steps.filter(({ obstacle }) => !obstacle), findRefusedGuest), 'All these guests have their room.'),
    checkResult(
      'refused',
      'A booking that fails gets an error status',
      findFirst(steps.filter(({ obstacle }) => obstacle), ({ number, answer, saved }) => {
        if (saved) return `Request ${number} must fail, but the server saved a booking for it.`;
        if (answer.status === null) return `Request ${number} never got an answer.`;
        return answer.status >= 400 ? null : `Request ${number} failed, but the server answered with status ${answer.status}.`;
      }),
      'The app can tell these guests that the booking did not work.',
    ),
    checkResult(
      'pool',
      'Each request gives its connection back',
      findFirst(steps, ({ number, holders }) => (holders.includes(number) ? `Request ${number} is over, but its connection is still in use.` : null)),
      'After each request, all connections are free.',
    ),
  ];
}

/** All acceptance checks for one run of the learner's code on both data sets. */
export function checkSolution(visible: Step[], second: ServerOutcome): CheckResult[] {
  return withSecondCheck(checkSteps(visible), {
    title: 'The same code works after many errors',
    success: 'After six failed requests, the server still takes bookings.',
    findProblem: () => (second.ok ? firstFailure(checkSteps(readSteps(SECOND_DATA, second.answers)), 'other bookings and errors') : second.error),
  });
}
