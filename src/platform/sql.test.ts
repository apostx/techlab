import { expect, it } from 'vitest';
import { fillIn } from './sql';

it('fills values into a statement by position and by name', () => {
  expect(fillIn('UPDATE t SET a = ?, b = ? WHERE id = ?', ["it's", null, 3])).toBe("UPDATE t SET a = 'it''s', b = NULL WHERE id = 3");
  expect(fillIn('SELECT * FROM t WHERE a = :a AND b = @b OR a = $a', { a: 1, b: 'x' })).toBe("SELECT * FROM t WHERE a = 1 AND b = 'x' OR a = 1");
});

it('leaves texts and missing values alone', () => {
  expect(fillIn("SELECT 'why? it''s 10:30' WHERE a = ? AND b = ? AND c = :c", [1])).toBe("SELECT 'why? it''s 10:30' WHERE a = 1 AND b = ? AND c = :c");
});
