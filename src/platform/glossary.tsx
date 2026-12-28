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
  htmlParsing: {
    name: 'How a browser reads HTML',
    short: 'The browser reads the HTML from start to end and builds the elements of the page. The character < followed by a letter starts an element, for example <p>. Everything else between the elements is text.',
    more: 'The browser does not report unknown elements. It adds them to the page, and they have no effect.',
  },
  eventAttribute: {
    name: 'Event attribute',
    short: 'An attribute whose name starts with on, such as onclick. Its value is JavaScript. The browser runs it when the event happens, for example when the user clicks on the element.',
    more: 'Some events need no user. For example, onerror of an image runs when the image cannot be loaded.',
    example: '<button onclick="save()">Save</button>',
  },
  characterReference: {
    name: 'Character reference',
    short: 'A way to write a character in HTML that otherwise has a special meaning. The browser shows &lt; as the character <, and does not start an element there.',
    more: 'These are the most important ones: &amp; for &, &lt; for <, &gt; for >, &quot; for " and &#39; for an apostrophe.',
    example: '<p>Write &lt;br&gt; for a new line.</p>',
  },
  urlScheme: {
    name: 'URL scheme',
    short: 'The part of an address before the first colon. It tells the browser what to do with the address. Web pages use http or https, and mailto opens an email program.',
    more: 'Capital letters make no difference: HTTPS and https are the same scheme.',
  },
  jwt: {
    name: 'JSON Web Token (JWT)',
    short: 'A text that says who the user is. The sign-in service creates it, and the app sends it with every request. It has three parts with a dot between them: the header, the payload with the data, and the signature.',
    more: 'The first two parts are JSON in Base64url. This is a way to write data with letters and digits. It is not encryption: everyone who has the token can read and change them.',
  },
  claims: {
    name: 'Claims',
    short: 'The values in the payload of a token. sub is the id of the user, aud is the service that the token is for, iat is the time when it was created, and exp is the time when it ends.',
    more: 'The times are in seconds since 1 January 1970. Date.now() returns milliseconds.',
    example: '{ "sub": "u7", "aud": "bookings",\n  "iat": 1767258000, "exp": 1767286800 }',
  },
  signature: {
    name: 'Signature',
    short: 'A value that is calculated from the header, the payload and a secret key. If one character of the payload changes, the calculation gives another value. Without the key, nobody can calculate the right one.',
    more: 'HS256 is a method that uses the same key to create and to check a signature. With RS256 or ES256, a service signs with a private key, and all others check with a public key.',
  },
  bearerToken: {
    name: 'Authorization header',
    short: 'The part of a request that carries the token. It contains the word Bearer, a space and the token. The server treats everyone who sends a token as its owner, so tokens must stay secret.',
    example: 'Authorization: Bearer eyJhbGciOi…',
  },
  tryCatch: {
    name: 'Errors in middleware',
    short: 'If a function throws an error and nobody catches it, Express answers with status 500. With try and catch, the middleware can send another status, such as 401.',
    example: 'try {\n  order = parseOrder(req.body);\n} catch {\n  return res.sendStatus(400);\n}',
  },
  apiKey: {
    name: 'API key',
    short: 'A secret text that a program sends with each request to another service. The service then knows which customer the request belongs to. It cannot see who really sends it.',
    more: 'A service often allows several keys for one customer. Each program can then have its own key.',
  },
  revoke: {
    name: 'Revoke a key',
    short: 'To end a key at the service that issued it. From this moment, the service refuses every request with this key, no matter who sends it.',
  },
  environmentVariable: {
    name: 'Environment variable',
    short: 'A named value that a server gives to a program when the program starts. In Node.js, the program reads it with process.env. The value is saved on the server and not in the code.',
    more: 'If the value changes later, a program that is already running keeps the old one.',
    example: 'const key = process.env.PAYMENT_KEY;',
  },
  gitHistory: {
    name: 'Git history',
    short: 'Git saves every commit with the content of all files at that time. A new commit does not remove the older ones. Everyone who has a copy of the repository can open them.',
  },
  auditLog: {
    name: 'Audit log',
    short: 'A list of actions that a service writes by itself: when, from which address and with which key somebody did something. It shows what happened, also when nobody noticed it at the time.',
    more: 'An IP address does not prove who acted. It helps to separate the known servers and offices from others.',
  },
  serviceIdentity: {
    name: 'Service identity',
    short: 'A program in the cloud has its own account, without a person behind it. With each request, the cloud sees which program sends it. In AWS, this account is called a role.',
    more: 'If several programs share one identity, they also share all rights, and the log does not show which of them did something.',
  },
  accessPolicy: {
    name: 'Access policy',
    short: 'A document that says what an identity may do. It is a list of statements. Each one names an effect (Allow or Deny), the actions, and the resources, which are the files, queues or secrets.',
    example: '{\n  "Effect": "Allow",\n  "Action": "queue:SendMessage",\n  "Resource": "orders"\n}',
  },
  policyDecision: {
    name: 'How the cloud decides',
    short: 'A statement fits a request if both the action and the resource fit. If no statement fits, the request is denied. If one with Allow fits, the request is allowed, except when one with Deny also fits.',
    more: 'The order of the statements has no effect. A statement with Deny is always stronger.',
  },
  wildcard: {
    name: 'Wildcard',
    short: 'The character * in an action or a resource stands for any characters. reports/2026/* fits all files in the folder reports/2026 and in the folders inside it.',
    more: 'reports/2026* also fits a folder with the name 2026-draft, because no slash limits the name.',
  },
  queryPlan: {
    name: 'Execution plan',
    short: 'The steps with which a database answers a query. SQL says which rows you want, and the database chooses how to find them. EXPLAIN QUERY PLAN shows this choice.',
    example: 'EXPLAIN QUERY PLAN\nSELECT * FROM orders WHERE id = 5;\n\nSEARCH orders USING\n  INTEGER PRIMARY KEY (rowid=?)',
  },
  scanAndSearch: {
    name: 'SCAN and SEARCH',
    short: 'Two words in the plans of SQLite. SCAN means that it reads all rows from start to end. SEARCH means that it jumps to the rows with a certain value and reads only those.',
    more: 'SCAN can be the right choice, for example when a report needs all rows or when a table is very small.',
  },
  dbIndex: {
    name: 'Index',
    short: 'A sorted list of the values of a column. Each entry points to its row in the table. The database finds a value in it without reading everything, like you find a word in the index of a book.',
    more: 'The database updates every index when a row is added, changed or deleted.',
    example: 'CREATE INDEX customers_email\nON customers (email);',
  },
  compositeIndex: {
    name: 'Index with several columns',
    short: 'A list that is sorted by the first column. Entries with the same value in the first column are sorted by the second one. An index on (country, city) has all cities of a country next to each other, in alphabetical order.',
    more: 'This index also helps a query that asks only for a country. It does not help a query that asks only for a city.',
    example: 'CREATE INDEX shops_place\nON shops (country, city);',
  },
  sortStep: {
    name: 'USE TEMP B-TREE',
    short: 'A line in the plans of SQLite. It means that SQLite puts all rows that it found into a temporary sorted list, because it did not read them in the right order. Only after the last row can it return the first one.',
  },
  uniqueConstraint: {
    name: 'Unique constraint',
    short: 'A rule for a table: no two rows can have the same value in a column. If a program tries to save such a row, the database refuses it with an error. In SQLite and most other databases, you can create the rule as a unique index.',
    more: 'The rule can also cover several columns. Then two rows may be equal in one of them, but not in all.',
    example: 'CREATE UNIQUE INDEX users_email\nON users (email);',
  },
  uniqueNull: {
    name: 'NULL in a unique column',
    short: 'A unique constraint does not compare rows with NULL. Many rows can have NULL in the column, because NULL means that there is no value.',
    more: 'GROUP BY works differently: it puts all rows with NULL into one group. SQL Server also differs, it allows only one NULL in a unique column.',
  },
  atLeastOnce: {
    name: 'Repeated messages',
    short: 'A sender cannot know whether a message was lost or only the answer. To be safe, it sends the message again until it gets an answer. The receiver can therefore get the same message several times.',
    more: 'This is called “at least once” delivery. Payment providers and message queues work in this way.',
  },
  having: {
    name: 'HAVING',
    short: 'A condition for groups. WHERE removes rows before GROUP BY builds the groups, and HAVING removes groups after that.',
    example: 'SELECT city, COUNT(*)\nFROM shops\nGROUP BY city\nHAVING COUNT(*) > 5',
  },
  transaction: {
    name: 'Transaction',
    short: 'A group of statements that the database handles as one unit. BEGIN starts it. Until it ends, its changes are not saved for good. Without BEGIN, each statement is a transaction of its own.',
    example: 'BEGIN;\nDELETE FROM seats WHERE show = 5;\nDELETE FROM shows WHERE id = 5;\nCOMMIT;',
  },
  commitRollback: {
    name: 'COMMIT and ROLLBACK',
    short: 'The two ways to end a transaction. COMMIT saves all its changes. ROLLBACK removes them, as if the statements after BEGIN had never run.',
    more: 'A connection to SQLite can have only one open transaction. If the code sends BEGIN again before the end, SQLite reports an error.',
  },
  checkConstraint: {
    name: 'CHECK constraint',
    short: 'A rule for the values in a row. The database refuses each statement that would break it, and reports an error.',
    example: 'CREATE TABLE seats (\n  id  INTEGER PRIMARY KEY,\n  row INTEGER CHECK (row <= 40)\n);',
  },
  awaitDatabase: {
    name: 'await',
    short: 'With await, a function pauses until the database has answered. In this time, the server continues with other requests. Another server never pauses for this one.',
  },
  changedRows: {
    name: 'Changed rows',
    short: 'After an UPDATE or DELETE, the database reports how many rows it changed. The result is 0 if no row fits the condition. This is not an error, so the code has to look at the number.',
    example: "const { changes } = await db.run(\n  'DELETE FROM drafts WHERE id = ?', 5);\n// changes is 0 if there is no draft 5",
  },
  writeLock: {
    name: 'Write lock',
    short: 'In SQLite, only one connection can write at a time. A statement that writes takes the lock and gives it back when it is done. In a transaction, the lock stays until the end. Other connections can wait for it.',
    more: 'PostgreSQL and MySQL lock single rows, so two connections can write to different rows at the same time.',
  },
  beginImmediate: {
    name: 'BEGIN IMMEDIATE',
    short: 'Starts a transaction and takes the write lock at once. A normal BEGIN takes it only with the first statement that writes. If the transaction has read data before, and somebody else has changed the database since then, SQLite refuses to write.',
  },
  rollingRelease: {
    name: 'Rolling release',
    short: 'A new version of an app replaces the old one server by server. The app stays online, but for some time both versions run and use the same database.',
  },
  alterTable: {
    name: 'ALTER TABLE',
    short: 'Changes a table that already has rows. You can add, rename or remove a column. In a new column, all existing rows have NULL, unless you give a default value.',
    example: 'ALTER TABLE shops ADD COLUMN phone TEXT;\nALTER TABLE shops DROP COLUMN fax;',
  },
  backfill: {
    name: 'Backfill',
    short: 'Fills a new column for rows that existed before it. Usually this is an UPDATE that calculates the value from other columns.',
    example: "UPDATE users\nSET initial = SUBSTR(name, 1, 1)\nWHERE initial IS NULL;",
  },
  roundCast: {
    name: 'ROUND and CAST',
    short: 'Two ways to make a whole number. ROUND goes to the nearest one. CAST … AS INTEGER cuts off everything after the point, so 6.99 becomes 6.',
    more: 'Decimal numbers such as 0.1 cannot be stored exactly as REAL. After a calculation, the result can be a tiny bit too small or too large.',
  },
  migrationTool: {
    name: 'Migration tool',
    short: 'A program that runs the steps of a change in the right order and notes which ones are done. On this page, each step runs in a transaction. If a statement fails, all changes of this step are removed.',
    more: 'Examples for Node.js are Knex, Prisma Migrate and node-pg-migrate.',
  },
  trimLower: {
    name: 'TRIM and LOWER',
    short: 'Functions that clean a text. TRIM removes the spaces at the start and at the end. LOWER writes all letters in lower case. For the database, two texts are different as soon as one character is different.',
    example: "SELECT LOWER(TRIM('  Lisbon '))\n-- lisbon",
  },
  substr: {
    name: 'SUBSTR and ||',
    short: 'SUBSTR takes a part of a text: the first number is the position of the first character, and the second one is the length. Without a length, it goes to the end. The sign || puts texts together.',
    example: "SELECT SUBSTR('AB-1234', 4, 2)\n-- 12\nSELECT 'No. ' || SUBSTR('AB-1234', 4)\n-- No. 1234",
  },
  caseWhen: {
    name: 'CASE',
    short: 'Chooses a value for each row by a condition, similar to if and else.',
    more: 'In a condition with LIKE, the sign _ stands for exactly one character and % for any number of characters.',
    example: "SELECT CASE\n  WHEN code LIKE '__-%' THEN 'new'\n  ELSE 'old'\nEND\nFROM tickets",
  },
  insertOrIgnore: {
    name: 'INSERT OR IGNORE',
    short: 'Saves only the rows that break no rule of the table. SQLite skips the others and reports no error.',
    more: 'PostgreSQL has INSERT … ON CONFLICT DO NOTHING for this. SQLite knows this form as well.',
  },
  reconciliation: {
    name: 'Reconciliation',
    short: 'After data moves from one system to another, you compare both sides in numbers. The records and sums on the old side must be equal to the new side plus everything that was rejected.',
  },
  roundTrip: {
    name: 'Round trip',
    short: 'The way of a query to the database and of its result back to the server. The two programs usually run on different computers, so each round trip needs some time, often about a millisecond. This is true even if the query itself is very fast.',
  },
  inList: {
    name: 'IN',
    short: 'Compares a column with several values at once. The condition is true if one of them is equal.',
    example: 'SELECT name\nFROM cities\nWHERE id IN (3, 8, 21)',
  },
  limitOffset: {
    name: 'LIMIT and OFFSET',
    short: 'LIMIT 10 returns at most ten rows. OFFSET 20 skips the first twenty rows of the result. The database counts them from the start each time the query runs.',
    example: 'SELECT name\nFROM songs\nORDER BY name\nLIMIT 10 OFFSET 20',
  },
  sortSeveral: {
    name: 'ORDER BY with two columns',
    short: 'The database sorts by the first column. Only for rows with the same value in it, it looks at the second one. If all columns are equal, or if there is only one column, it can return these rows in any sequence.',
    example: 'SELECT name, points\nFROM players\nORDER BY points DESC, name',
  },
  compareRows: {
    name: 'Comparing two columns at once',
    short: 'SQL can compare a pair of values. (a, b) < (5, 2) is true if a is smaller than 5. If a is exactly 5, then b must be smaller than 2.',
    more: 'SQLite, PostgreSQL and MySQL know this form. It means the same as a < 5 OR (a = 5 AND b < 2).',
  },
  connectionPool: {
    name: 'Connection pool',
    short: 'A fixed number of open connections to the database, which all requests share. A request takes a free connection, uses it and gives it back. If none is free, the request waits.',
    more: 'Opening a new connection takes time, and a database allows only a limited number. So most servers keep a small pool open.',
  },
  tryFinally: {
    name: 'finally',
    short: 'The block after finally runs whenever the code leaves the try block: at the end, after a return, and after an error. An error is not hidden. It goes on after the block.',
    example: "const file = await open('log.txt');\ntry {\n  return await file.readFile();\n} finally {\n  await file.close();\n}",
  },
  cache: {
    name: 'Cache',
    short: 'A fast store for copies of data that takes longer to get from its real place. The server first looks into the cache. If the data is not there, it asks the database and stores a copy for the next request.',
    more: 'Redis is a common cache server. Browsers and content delivery networks have caches as well.',
  },
  cacheKey: {
    name: 'Cache key',
    short: 'The name of an entry in the cache. The server builds the same name when it stores the entry and when it looks for it.',
    example: 'city:27',
  },
  expiryTime: {
    name: 'Time to live',
    short: 'The time after which the cache removes an entry. It is often called TTL. It starts when the entry is stored.',
  },
  backup: {
    name: 'Backup',
    short: 'A copy of the data from one moment. It does not change afterwards. Restoring means that you use this copy to bring data back.',
  },
  changeLog: {
    name: 'Change log',
    short: 'A table to which the app only adds rows. Each row says what changed, and when. Changes that somebody makes directly in the database are not in it.',
  },
  updateSubquery: {
    name: 'UPDATE with a subquery',
    short: 'The new value of a column can come from another table. The database runs the subquery for each row that it changes. If the subquery finds nothing, the new value is NULL.',
    example: 'UPDATE cities\nSET mayor = (\n  SELECT name FROM people\n  WHERE people.id = cities.mayor_id\n)',
  },
  patchMethod: {
    name: 'PATCH',
    short: 'An HTTP method that changes a part of something. The body contains only the fields that get a new value. PUT, in contrast, usually sends the whole thing again.',
    example: 'PATCH /songs/12\n\n{ "title": "Blue River" }',
  },
  allowList: {
    name: 'List of allowed names',
    short: 'A list in the code with everything that is accepted. All other names are ignored or refused, also those that nobody has thought of.',
  },
  webOrigin: {
    name: 'Origin',
    short: 'Protocol, host and port of a page, for example https://news.example. The browser sends it in the header Origin with each POST request. JavaScript on the page cannot change it.',
    more: 'If the page has no address of its own, for example in a sandboxed frame, the header says null. Programs that are not browsers can send any value.',
  },
  sameSiteCookie: {
    name: 'SameSite',
    short: 'A setting of a cookie. It says if the browser also sends the cookie with requests from other sites. Strict means never. Lax means only when somebody follows a link. None means always.',
  },
  fetchSite: {
    name: 'Sec-Fetch-Site',
    short: 'A header in which the browser says how far away the sending page is. same-origin means the same address, same-site a neighbour such as another subdomain, and cross-site another website.',
  },
  passwordHash: {
    name: 'Password hash',
    short: 'A value that is computed from a password. It is easy to compute, but nobody can compute the password from it. The server stores only the hash, and compares it with the hash of what somebody types.',
  },
  tooManyRequests: {
    name: 'Status 429',
    short: 'The name of this HTTP status is Too Many Requests. It tells the client to wait before it tries again.',
    more: 'The header Retry-After can say how many seconds the client should wait.',
  },
  dateNow: {
    name: 'Date.now()',
    short: 'Returns the current time as a number: the milliseconds since the start of 1970. So one minute later is the same number plus 60,000.',
    example: 'const inOneHour = Date.now() + 60 * 60 * 1000;',
  },
  parentFolder: {
    name: 'Two dots in a path',
    short: 'The part .. of a path means the folder above. One dot means the same folder.',
    example: '/home/ada/music/../photos\n→ /home/ada/photos',
  },
  joinResolve: {
    name: 'path.join and path.resolve',
    short: 'Both put parts together and return a clean path without dots. join treats every part as text below the one before. resolve starts again when a part begins with a slash, like cd in a terminal.',
    example: "path.join('/a/b', '/c')     // /a/b/c\npath.resolve('/a/b', '/c')  // /c",
  },
  toolCall: {
    name: 'Tool call',
    short: 'A language model can only write text. If it needs data or wants to do something, it writes the name of a function and its values. The server runs the function and gives the result back to the model.',
  },
  systemPrompt: {
    name: 'System prompt',
    short: 'A text at the start of each conversation, written by the developer. It tells the model its role and its rules. The model reads it together with all other texts.',
  },
} satisfies Record<string, GlossaryEntry>;

export type TermId = keyof typeof GLOSSARY;
