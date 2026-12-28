# TechLab

## Purpose

TechLab is an English-language, problem-based learning platform for software engineers. It helps learners develop practical technical skills and prepare for technical interviews by solving realistic engineering problems.

TechLab is not primarily a technology playground, a collection of interview questions, or an architecture diagram editor. Learners investigate a situation, understand the relevant concepts, make changes, and verify whether their solution actually works.

## Initial scope

Build two independently usable learning modules in a single repository:

1. **Database Lab**
2. **Cybersecurity Lab**

Develop and test the modules incrementally. Establish a complete, usable learning experience with a small number of high-quality scenarios before expanding the scenario catalogue.

The shared platform should support additional modules in the future, such as Distributed Systems, Kubernetes, Terraform, AI Engineering, and broader system migration scenarios. Future modules must not delay or complicate the first two.

## Core requirements

- The entire initial application must run on GitHub Pages.
- All interface text, scenarios, definitions, hints, feedback, and documentation must be in English.
- Learners must be able to complete the initial scenarios directly in a browser without installing software, starting a backend, creating an account, paying for a service, or supplying an API key.
- Keep the platform modular. Scenarios, module-specific features, and validation rules should be independently developable and testable.
- Use realistic but fictional businesses, systems, data, and incidents. Never require access to a real company's systems or data.
- Prefer meaningful interaction with code, queries, configurations, and system components over multiple-choice questions.
- Visualizations must help learners investigate a problem, understand relationships, or see the consequences of their actions. They must not be purely decorative.
- Prefer actual browser-compatible execution where practical. Where a system must be simulated, clearly disclose what is modeled and what is not.
- The initial application must not depend on AI for operation, content delivery, or solution validation.

## Learning experience

The target learner may already be an experienced software developer while having little or no knowledge of the specific topic. Do not assume that general engineering experience implies knowledge of database internals, security concepts, or terminology.

Start from common technical interview topics, but turn them into realistic workplace problems instead of presenting conventional questions and answers. The learner should gain both practical problem-solving experience and the ability to explain the underlying concept in an interview.

A scenario should normally provide:

1. **Situation:** a concrete problem, its business or technical impact, and the expected outcome.
2. **Evidence:** the relevant system diagram, data model, source code, configuration, logs, metrics, query results, or other information needed to investigate.
3. **Investigation:** interactive views or tools that allow the learner to explore the evidence.
4. **Solution:** a way to implement a change, such as editing SQL or code, modifying permissions, or adjusting a configuration.
5. **Verification:** reproducible checks and clear feedback about what works and what still fails.
6. **Explanation:** after the exercise, explain the root cause, why the solution works, its limitations, and relevant alternative approaches. Include a short interview-oriented recap.

Learning support must be available at every stage:

- Explain unfamiliar technical terms through accessible, clickable or hoverable tooltips, inline definitions, or a contextual glossary. Support touch and keyboard use, not just mouse hover.
- Explain prerequisite concepts before relying on them. Do not require the learner to leave the application and research basic terminology.
- Keep definitions short by default, with optional expanded explanations and examples.
- Offer progressive hints, from a small clue to a guided walkthrough. The learner should be able to request help without losing progress.
- Avoid exposing the root cause or ready-made solution in the initial problem statement, definitions, or visualizations.
- Start with introductory scenarios, even for topics that commonly appear in senior interviews. Increase complexity gradually.
- Allow learners to retry, reset, and experiment without lasting consequences. A wrong answer should produce useful feedback.

## Explanation quality

Use the existing [Text Quality Guard](https://github.com/apostx/text-quality-guard-mcp) project's [Explanation Planning skill](https://github.com/apostx/text-quality-guard-mcp/tree/main/skills/explanation-planning) when authoring definitions, concept tooltips, hints, prerequisite explanations, and solution explanations.

Use the skill during content authoring, not as a required runtime AI service. Follow its current documented installation and activation instructions, including its reference material where relevant. The existing skill guides explanation generation; it is not an independent automated correctness validator.

Recommended audience profile for introductory content:

- Topic knowledge: newcomer or beginner in the specific subject.
- General software development knowledge: experienced, where appropriate.
- English: clear B1-style English while retaining precise technical terminology.
- Detail: brief for tooltips; standard or detailed for expanded explanations.
- Abstraction: concrete behavior before broader principles or formal definitions.

Explanations must establish the necessary context, identify the entities and their relationships, and explain what actually happens and why. Avoid vague wording, unexplained jargon, unnecessary background, oversimplification that changes the meaning, and definitions that merely restate a term.

Author and review explanations for technical accuracy. Reuse shared concept definitions where the meaning is the same, and add context-specific details only where needed.

## Database Lab

Focus initially on relational databases and SQL, with the option to add other database technologies later. Scenarios should be based on realistic application behavior, data correctness, and database performance.

Suggested initial scenario sequence, subject to refinement:

| Scenario | Concepts to learn | Example completion criteria |
| --- | --- | --- |
| Missing orders in a report | Tables, primary and foreign keys, JOINs | Return the correct records, including the required edge cases. |
| Incorrect sales totals | Aggregation, grouping, duplicate rows | Produce correct totals for the supplied data and additional test cases. |
| Slow order history API | Indexes, query execution plans, filtering and sorting | Preserve query results and demonstrate an appropriate improvement using reproducible execution-plan or operation-count evidence. |
| Duplicate customer or order records | Unique constraints, data integrity | Prevent unwanted duplicates without rejecting legitimate records. |
| Inconsistent account balance | Transactions, atomicity, rollback | Preserve the required business invariants when an operation fails. |
| Concurrent updates | Isolation, locking, lost updates | Prevent inconsistent outcomes in a controlled concurrent scenario. |
| Evolve a database schema used by a running application | Schema migration, backfill, backward compatibility | Preserve existing records and application functionality throughout the modeled migration; verify the final schema and data. |
| Consolidate legacy customer records | Data mapping, transformation, deduplication, reconciliation | Migrate the supplied records without unintended loss or duplication; report rejected or unresolved records. |

Later topics may include normalization, deadlocks, replication, partitioning, connection pooling, and backup and recovery. NoSQL, Redis, Elasticsearch, and DynamoDB may be added after the relational database foundation.

Depending on the scenario, provide an interactive data-model diagram, table/data explorer, SQL editor, query results, execution plans, and before/after comparisons.

Use a browser-compatible SQL engine for real SQL execution where feasible. Declare which SQL dialect is used. Do not present simulated query costs, timings, concurrency behavior, or engine-specific features as measurements from a real production database.

### Migration exercises

Treat migration as a practical scenario category, initially within Database Lab. Start with simple schema changes and data migration, then increase complexity through realistic multi-step changes and failure cases.

- Visualize the source and target schemas, existing records, field mappings, and dependencies between application versions and database versions.
- Let learners implement migration scripts or mapping rules, execute them in the controlled environment, and inspect intermediate and final states.
- Cover data preservation, validation, reconciliation, backfills, and safe handling of missing, invalid, or duplicate data.
- Introduce backward-compatible changes, staged deployment, expand-and-contract migrations, rollback or forward recovery, and safe retry behavior as the scenarios become more advanced.
- Verify business invariants, not just row counts. Where relevant, test application compatibility during the transition and behavior after a failed or repeated migration.
- Use deterministic fixtures and clearly labeled simulations for production concerns such as live traffic, downtime, and multi-system cutover.

Future cross-module exercises may cover database-engine migrations, legacy authentication migration, monolith-to-service migration, or cloud/on-premises migration. These should remain optional extensions and must not require a live production environment.

## Cybersecurity Lab

Focus initially on application and cloud security from a software engineer's perspective. The goal is to recognize, understand, and fix security weaknesses, not to attack external systems.

Suggested initial scenario sequence, subject to refinement:

| Scenario | Concepts to learn | Example completion criteria |
| --- | --- | --- |
| Customer can see another customer's invoice | Authentication vs. authorization, object ownership, access control | Authorized users retain access; unauthorized users cannot access other customers' data. |
| Unsafe database search | Untrusted input, SQL injection, parameterized queries | Legitimate input works and security regression checks pass. |
| Unsafe comment rendering | Cross-site scripting, output encoding | User-generated content is rendered safely without breaking legitimate content. |
| Incorrect token validation | Sessions, JWT, signature and claim validation | Accept valid sessions and reject invalid or expired tokens. |
| Leaked application credential | Secret management, credential rotation | Remove exposed credentials and demonstrate the correct remediation in the simulated environment. |
| Overly permissive service access | IAM, least privilege | Required actions still work while unnecessary access is denied. |

Later topics may include CSRF, OAuth 2.0 and OpenID Connect, tenant isolation, dependency security, network security, incident investigation, and AI application security.

Depending on the scenario, provide an interactive system or request-flow diagram, source code, access policies, mock application logs, request and response inspection, and security test results.

Use only self-contained, controlled educational environments, synthetic credentials, and fictional data. Do not send learner-supplied requests to arbitrary external targets. Keep intentionally vulnerable examples isolated from the main application and other browser data. GitHub Pages must remain a static learning host, not an intentionally vulnerable public backend.

## Solution validation

- Prefer deterministic, executable checks over exact string matching or AI-based grading.
- Evaluate behavior and acceptance criteria rather than insisting on one predetermined implementation.
- Support multiple valid solutions when they satisfy the same requirements.
- Include positive cases, negative cases, and relevant edge cases. A security fix must preserve intended functionality as well as preventing unauthorized behavior.
- For performance tasks, use reproducible indicators rather than unreliable absolute timing thresholds on different devices.
- Give specific, understandable feedback for failed checks and identify the remaining problem without automatically revealing the solution.
- Every scenario should have reproducible initial data, a reset mechanism, and automated tests covering its initial failure and at least one valid resolution.
- All client-side content and test fixtures are inspectable. Do not claim that public browser-based tests provide secret or tamper-proof assessment.

## Shared platform and deployment

The two labs should share navigation, scenario progression, a consistent workbench, contextual learning assistance, and result presentation. Each lab may provide its own specialized interactive views and evaluation logic.

Use a static deployment compatible with the repository's GitHub Pages URL, including direct navigation and asset loading. Store progress locally in the browser if persistence is needed; no server-side storage is required for the initial version.

The precise frontend framework, browser execution libraries, and repository structure are implementation decisions. Select them based on correctness, maintainability, isolation, and GitHub Pages compatibility.

## Delivery approach

1. Build the minimum shared learning experience and one complete Database Lab scenario.
2. Add one complete Cybersecurity Lab scenario using the same learning flow, with the appropriate specialized views.
3. Validate that both scenarios work on GitHub Pages, including definitions, hints, solution editing, verification, and reset.
4. Expand the initial scenario catalogue in small, testable iterations.

Prioritize technically correct, understandable, realistic, and genuinely interactive learning experiences over the number of scenarios or features.

The first release is successful when a learner with no prior knowledge of the selected topics can understand the supplied evidence, learn the necessary concepts in context, implement a solution, and verify the outcome directly in a browser.

## Development

The application is a static site built with React, TypeScript and Vite. It needs Node.js 22 or later.

```bash
npm install
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm test` | Unit tests for the engines, the scenario checks and saved progress |
| `npm run build` | Type check and production build in `dist/` |
| `npm run e2e` | Browser tests against the production build, on desktop and phone sizes. Run `npm run build` first. |

### Structure

- `src/platform/`: everything the labs share, such as the catalogue, the glossary, progress in `localStorage`, the workbench (`components/Workbench.tsx`) and the course of a scenario (`useScenario.ts`). For a scenario in which the learner follows single requests or steps, `components/TraceScenario.tsx` is the whole page. It only needs the data, the checks and the texts.
- `src/platform/server/`: a small model of a Node.js server in the style of Express. It runs learner code in [QuickJS](https://github.com/justjake/quickjs-emscripten), a JavaScript engine compiled to WebAssembly, in a web worker with a time limit. The code gets no function of the browser, so it cannot reach the network, the page or `localStorage`. Its database is either a set of tables in a file or a real SQLite database. A request can come with its own time, and a scenario can add its own modules, such as a cache or a connection pool.
- `src/labs/<lab>/`: views and engines of one lab.
  - Database Lab runs learner SQL in SQLite ([sql.js](https://github.com/sql-js/sql.js)). `engine/concurrent.ts` runs two servers with one database and decides in which order their statements run. `engine/connections.ts` models the locks between two connections, because sql.js has only one.
  - Cybersecurity Lab uses the server model for most scenarios. Some of them add their own small model, for example `leaked-credential` for keys and servers, `service-access` for access policies, and `file-download` for a disk with `node:fs` and `node:path`.
- `src/labs/<lab>/scenarios/<scenario>/`: one scenario with its data, checks, texts and tests. Checks evaluate the result of a solution, never its text.
- `src/styles/tokens.css`: the complete colour scheme.

To add a scenario, create its folder and add an entry with a `load` function to `src/platform/catalogue.ts`. Entries without `load` appear as planned. Then add it to `e2e/pages.spec.ts` and `e2e/scenarios.spec.ts`. The unit tests of a scenario run its starting state, several valid solutions and typical wrong ones.

### What is simulated

SQLite and QuickJS really run the solutions. Everything around them is a model, and the note at the end of each scenario says what it leaves out. The main simplifications are:

- Servers handle one request after the other and have no network.
- A power cut stops the server after its first change in the database. Then the page removes the changes without a COMMIT, as SQLite does.
- Two servers never run at the same time. The page gives them turns, so that every run has the same result.
- A release goes through five fixed phases. In each one, the page runs the SQL statements of the active versions, not their servers.
- The numbers of rows in “Slow order history API” are counted by SQLite, and the numbers of queries in “Too many queries for one page” by the server model. The pages show no times.
- The connection pool, the cache, the mail service, the disk and the password function are short programs with the most important behaviour of the real ones.
- The clock of a server shows the times that the scenario needs, so 15 minutes pass in a moment.
- The headers of a browser and the addresses of computers are part of the test data.
- There is no AI model. A small program plays it and always asks for the same things.

### Deployment

`.github/workflows/pages.yml` tests every pull request and deploys `main` to GitHub Pages. This needs one setting in the repository: **Settings > Pages > Source: GitHub Actions**.
