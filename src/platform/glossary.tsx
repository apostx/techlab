import type { GlossaryEntry } from './types';

/**
 * Definitions shared by all scenarios. Written with the Explanation Planning skill:
 * reader new to the topic but an experienced developer, B1 English, concrete behaviour first.
 * A definition must not give away the cause of a scenario's problem.
 */
export const GLOSSARY = {
  primaryKey: {
    name: 'Primary key',
    short: 'The column that identifies one row in a table. No two rows can have the same value in it. In orders, the primary key is id: the value 1044 always means one specific order.',
    more: 'Other tables use this value to point to the row. That is why it should not change after the row is created.',
  },
  foreignKey: {
    name: 'Foreign key',
    short: 'A column that stores the primary key of a row in another table. In orders, customer_id stores the id of a row in customers. This is how an order points to its customer.',
    more: 'The database can check this link when a row is saved: it then rejects a customer_id that does not exist in customers.',
    example: 'customer_id INTEGER REFERENCES customers (id)',
  },
  join: {
    name: 'JOIN',
    short: 'Combines rows from two tables into one result. For each order, the database looks for a customer row that meets the condition after ON. It then puts the columns of both rows into one result row.',
    more: 'JOIN is the short form of INNER JOIN. The condition usually compares a foreign key with the primary key that it points to. If two customer rows met the condition for one order, the result would contain that order twice.',
    example: 'FROM orders o\nJOIN customers c ON c.id = o.customer_id',
  },
  null: {
    name: 'NULL',
    short: 'Marks that a row has no value in a column. NULL is different from the number 0 and from an empty text.',
    more: 'A comparison with NULL is never true, not even NULL = NULL. To find rows without a value, use IS NULL.',
    example: 'WHERE email IS NULL',
  },
  leftJoin: {
    name: 'LEFT JOIN',
    short: 'Combines two tables like JOIN, but keeps every row of the first table, the one written before LEFT JOIN. If no row of the second table meets the condition, the result row has NULL in the columns of the second table.',
    example: 'FROM orders o\nLEFT JOIN customers c ON c.id = o.customer_id',
  },
  coalesce: {
    name: 'COALESCE',
    short: 'A function that returns the first of its arguments that is not NULL. With a column and a fixed text, it returns the column value if there is one, and the text if there is not.',
    example: "COALESCE(c.name, 'Guest')",
  },
  oneToMany: {
    name: 'One-to-many relationship',
    short: 'A row in one table can have several rows in another table that belong to it. An order can have several rows in order_items, one for each product. Each of these rows belongs to exactly one order.',
    more: 'The foreign key is in the table on the “many” side: every row in order_items stores the id of its order in order_id.',
  },
  groupBy: {
    name: 'GROUP BY',
    short: 'Puts all rows with the same value into one group and returns one result row for each group. GROUP BY country returns one row for each country.',
    more: 'The database first runs FROM, JOIN and WHERE. It then builds the groups from the rows that these steps produced.',
    example: 'SELECT country, COUNT(*)\nFROM orders\nGROUP BY country',
  },
  aggregate: {
    name: 'COUNT and SUM',
    short: 'Functions that calculate one value from all rows of a group. COUNT(*) returns the number of rows. SUM(total) adds up the values in the column total.',
    more: 'Without GROUP BY, all rows form one group. With a column name in parentheses, both functions ignore NULL: COUNT(email) counts only the rows that have an email.',
  },
  subquery: {
    name: 'Subquery',
    short: 'A query in parentheses inside another query. After FROM or JOIN, its result works like a table. It gets a short name after the parentheses, so that the outer query can use its columns.',
    more: 'You can run a subquery alone to see its result. A WITH clause does the same job, but it stands before the main query and is easier to read when a query has several steps.',
    example: 'SELECT p.name, s.pieces\nFROM products p\nJOIN (SELECT product_id, pieces\n      FROM stock\n      WHERE pieces < 10) s\n  ON s.product_id = p.id',
  },
  distinct: {
    name: 'DISTINCT',
    short: 'Removes repeated values. SELECT DISTINCT country returns each country once. Inside COUNT or SUM, equal values are removed before the function counts them or adds them up.',
    example: 'SELECT COUNT(DISTINCT country)\nFROM orders',
  },
  session: {
    name: 'Session',
    short: 'Links the requests of one browser to a user who signed in. After the sign-in, the server stores a session with the id of the user. It sends the session id to the browser in a cookie, and the browser sends this cookie with every later request.',
    more: 'The server ends a session by deleting it. A person who copies the session id of another user can send requests as that user. That is why session ids are long, random and secret.',
  },
  middleware: {
    name: 'Middleware',
    short: 'A function that runs before the function that answers the request. It can add data to the request and call next() to pass it on. It can also send an answer itself, and then the later functions do not run.',
    example: "app.get('/orders', requireSignIn, listOrders)",
  },
  authentication: {
    name: 'Authentication',
    short: 'Finds out who sends a request. A server can do this by reading the session id from the cookie and looking up the user of this session. The result is an identity, for example user 7.',
    more: 'A password, a passkey or a one-time code proves this identity when the user signs in.',
  },
  authorization: {
    name: 'Authorization',
    short: 'Decides whether a user may perform one action on one object, for example whether user 7 may read order 1044.',
    more: 'The decision can use the role of the user, the owner of the object, or both. The rules together are called the access policy.',
  },
  ownership: {
    name: 'Object ownership',
    short: 'The link between an object and the user or company that it belongs to. In a database, it is often a column: an invoice row stores the id of its customer in customerId.',
    more: 'The owner can be a group. If the owner is a company, all users of this company share its objects.',
  },
  refusalCodes: {
    name: 'Status 401, 403, 404',
    short: 'Three HTTP status codes that a server sends when it does not return the requested object. 401: the server does not know who sent the request, so the user has to sign in. 403: the server knows the user, but this user may not perform the action. 404: there is no object at this address.',
    more: 'Some servers also send 404 for an object that exists when the user may not see it. The answer then does not reveal that the object exists.',
  },
  untrustedInput: {
    name: 'Untrusted input',
    short: 'Every value that comes from outside the server. This includes the address, the search text, cookies and headers. A visitor can put any text into them, also without the page of the shop.',
    more: 'A check in the browser helps users to correct mistakes. It does not protect the server, because a request can be sent without the page.',
  },
  like: {
    name: 'LIKE',
    short: 'Compares a text with a pattern. In the pattern, % stands for any characters, also for none. The pattern %rope% finds every name that contains rope.',
    more: 'In SQLite, LIKE does not distinguish between a and A. The character _ stands for exactly one character.',
    example: "WHERE name LIKE '%rope%'",
  },
  sqlText: {
    name: 'Text and comments in SQL',
    short: 'In SQL, a text stands between two apostrophes. The first apostrophe starts the text and the next one ends it. Two hyphens start a comment: the database ignores the rest of the line.',
    more: 'An apostrophe inside a text is written twice. SQL has no backslash for this, unlike JavaScript.',
    example: "WHERE name = 'Dock rope' -- a comment",
  },
  union: {
    name: 'UNION',
    short: 'Puts the rows of two queries into one result. Both queries need the same number of columns. The result has the column names of the first query.',
    example: 'SELECT name FROM products\nUNION\nSELECT name FROM brands',
  },
  sqlParameter: {
    name: 'SQL parameter',
    short: 'A question mark in an SQL statement that stands for a value. The server sends the value apart from the statement. The database first reads the statement and then uses the value in this place.',
    more: 'A parameter can stand only for a value, such as a text or a number. It cannot stand for a table, a column or a word like DESC.',
    example: "db.prepare('SELECT * FROM products WHERE id = ?')\n  .get(4)",
  },
} satisfies Record<string, GlossaryEntry>;

export type TermId = keyof typeof GLOSSARY;
