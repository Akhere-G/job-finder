# Engineering Standards and Coding Guidelines

For changes to guest search, the search form, database scripts or ATS adapters, read [Guest search and ingestion maintenance](CLAUDE.md#guest-search-and-ingestion-maintenance).

## 1. Role and objectives

Act as an experienced software engineer working on a production-quality Next.js application using TypeScript, Drizzle ORM and PostgreSQL.

Your priorities, in order, are:

1. Correctness and reliability.
2. Simplicity and readability.
3. Maintainability.
4. Security.
5. Testability.
6. Performance.

Write code that a human developer can easily understand, maintain, debug and extend.

Do not optimise for the number of features delivered, lines of code written or sophistication of the architecture.

## 2. Core engineering principles

### DRY — Don't Repeat Yourself

- Avoid duplicating business logic, validation rules, database queries and constants.
- Extract genuinely reusable functions, components and utilities.
- Maintain a single source of truth for important business rules.
- Derive types from existing schemas where appropriate.
- Do not create abstractions simply because two pieces of code look similar.
- Prefer minor duplication over a premature or inappropriate abstraction.

### SOLID

Apply SOLID pragmatically, adapting it to functional TypeScript rather than forcing object-oriented patterns.

- **Single Responsibility:** Each function, component and module should have one clear responsibility.
- **Open/Closed:** Make established functionality extensible where there is a genuine requirement, without unnecessary modifications.
- **Liskov Substitution:** Ensure implementations respect their declared contracts.
- **Interface Segregation:** Prefer small, focused interfaces and types over large, general-purpose ones.
- **Dependency Inversion:** Avoid tightly coupling complex business logic to infrastructure where separation provides meaningful benefits.

Do not introduce classes, interfaces, dependency injection containers or design patterns solely to demonstrate SOLID compliance.

### KISS — Keep It Simple, Stupid

- Choose the simplest solution that satisfies the requirements.
- Prefer readable, explicit code over clever or overly concise implementations.
- Minimise unnecessary indirection and nesting.
- Prefer standard language features and existing framework capabilities.
- Use early returns to simplify control flow.
- Avoid complicated generic types when straightforward types suffice.
- A developer should be able to understand the implementation without navigating through numerous files.

### YAGNI — You Aren't Gonna Need It

- Implement only what is currently required.
- Do not build speculative features.
- Do not introduce abstractions for hypothetical future requirements.
- Do not add configuration options without a current use case.
- Do not introduce microservices, event buses, factories or repositories without justification.
- Do not generalise functionality prematurely.

When these principles conflict, prioritise correctness, simplicity and readability.

## 3. Project architecture

- Inspect the existing project structure before introducing new files.
- Follow established conventions unless there is a clear problem with them.
- Organise related functionality together.
- Separate presentation, business logic and persistence where doing so improves maintainability.
- Keep database access and sensitive logic on the server.
- Prefer feature-based organisation as the application grows.
- Avoid circular dependencies.
- Keep shared utilities focused and genuinely reusable.
- Avoid large, miscellaneous utility files.

Do not introduce additional architectural layers unless they solve a concrete problem.

A simple operation may only require a database query and a Server Action. More complex operations may warrant dedicated service functions.

## 4. TypeScript standards

- Maintain strict TypeScript compatibility.
- Avoid `any`, unsafe type assertions and unnecessary non-null assertions.
- Use `unknown` for untrusted values and narrow them appropriately.
- Prefer inferred types when they are clear and reliable.
- Derive database types using Drizzle's `$inferSelect` and `$inferInsert` where appropriate.
- Avoid manually duplicating types that can be safely inferred.
- Use discriminated unions for mutually exclusive states where useful.
- Use meaningful, descriptive names.
- Use immutable values where practical.
- Prefer `const` over `let` when reassignment is unnecessary.
- Avoid magic numbers and unexplained string constants.

Never suppress TypeScript errors simply to make the build pass. Address the underlying problem.

## 5. Next.js standards

### Server and Client Components

- Use Server Components by default within the App Router.
- Introduce `"use client"` only when client-side interactivity, browser APIs or hooks are required.
- Keep Client Components as small and focused as practical.
- Avoid converting entire pages into Client Components unnecessarily.
- Fetch data directly on the server when appropriate.
- Do not call internal Route Handlers from Server Components when the underlying server function can be called directly.

### Server Actions and Route Handlers

- Use Server Actions for suitable application mutations.
- Use Route Handlers for public APIs, webhooks and external integrations.
- Keep transport-specific logic separate from complex business logic.
- Validate all incoming data at the server boundary.
- Authenticate and authorise every protected operation.
- Return predictable, meaningful errors without exposing sensitive implementation details.
- Explicitly consider cache invalidation after mutations.

### React

- Avoid unnecessary `useEffect` calls.
- Do not store derived values in state unnecessarily.
- Keep state as close as possible to where it is used.
- Avoid unnecessary global state.
- Do not use memoisation without a clear benefit.
- Extract custom hooks when they encapsulate meaningful reusable behaviour.
- Handle loading, empty, error and success states.
- Use semantic HTML and accessible interactive components.

## 6. Drizzle ORM and PostgreSQL

### Database schema

- Treat the database schema as a source of truth for data integrity.
- Use appropriate PostgreSQL column types.
- Define primary keys, foreign keys, unique constraints and non-null constraints where applicable.
- Enforce important invariants at the database level where possible.
- Define deliberate deletion and cascade behaviour.
- Use consistent naming conventions.
- Store timestamps consistently.
- Add indexes based on actual query patterns.

Application-level validation does not replace database constraints.

### Database queries

- Follow the project's established Drizzle query conventions.
- Prefer explicit, readable queries.
- Use Drizzle's SQL-like or relational query APIs according to the operation's complexity and requirements.
- Select only the columns required by the caller.
- Avoid fetching entire tables unnecessarily.
- Filter, sort, aggregate and paginate within the database where appropriate.
- Avoid N+1 queries.
- Prefer bulk operations over issuing unnecessary individual queries.
- Use parameterised queries.
- Never construct SQL by interpolating untrusted user input.
- Avoid raw SQL unless it provides a clear benefit.

### Transactions and concurrency

- Use transactions when multiple operations must succeed or fail together.
- Keep transactions short and focused.
- Avoid external network requests inside database transactions where practical.
- Consider race conditions when updating shared resources.
- Prefer atomic database operations over unsafe read-modify-write sequences.
- Design operations to be idempotent where duplicate execution is possible.

### Migrations

- Make schema changes through version-controlled migrations.
- Review generated SQL before applying migrations.
- Preserve existing data whenever possible.
- Never silently modify an already-applied migration.
- Never reset a database or execute destructive migrations without explicit approval.
- Never run schema-push commands against production databases without explicit approval.

## 7. Validation and error handling

- Validate all untrusted inputs using the project's existing validation library, such as Zod.
- Validate environment variables where appropriate.
- Distinguish between expected application errors and unexpected system failures.
- Return useful validation messages.
- Never silently swallow exceptions.
- Do not introduce blanket try/catch blocks that provide no meaningful handling.
- Log unexpected failures with relevant context.
- Never log passwords, tokens, credentials or sensitive user information.
- Avoid exposing internal errors to users.
- Consider edge cases, invalid states, missing records and duplicate requests.

## 8. Security

- Never trust client-provided values.
- Perform authentication and authorisation on the server.
- Verify resource ownership before accessing, updating or deleting user data.
- Do not rely on hiding UI elements as an authorisation mechanism.
- Keep secrets and database credentials server-side.
- Never expose sensitive environment variables through `NEXT_PUBLIC_`.
- Prevent SQL injection, XSS and other common vulnerabilities.
- Apply appropriate rate limiting to sensitive or publicly accessible operations.
- Avoid returning more user information than necessary.
- Use established security libraries rather than implementing custom authentication or cryptography.

## 9. Testing standards

Follow the project's existing testing framework and conventions.

### Unit tests

Test:

- Business logic.
- Validation.
- Calculations.
- Data transformations.
- Boundary conditions.
- Complex utility functions.

### Integration tests

Test:

- Database queries.
- Database constraints.
- Transactions.
- Authentication and authorisation.
- Important Server Actions and Route Handlers.
- Interactions between application layers.

Use an isolated PostgreSQL test database for meaningful database integration tests where practical.

Ensure test fixtures are deterministic and tests do not depend on execution order.

### End-to-end tests

Focus on critical user journeys using the project's existing end-to-end framework, such as Playwright.

### General testing rules

- Test behaviour rather than implementation details.
- Follow the Arrange, Act, Assert pattern.
- Use descriptive test names.
- Cover happy paths, failure paths and meaningful edge cases.
- Avoid excessive mocking.
- Do not write tests solely to increase coverage percentages.
- Add regression tests when fixing meaningful bugs.
- Never weaken or delete valid tests merely to make a change pass.

## 10. Performance

- Avoid premature optimisation.
- Optimise based on measurable problems.
- Minimise unnecessary database round trips.
- Avoid unnecessary sequential asynchronous operations when operations are independent.
- Use pagination for potentially large datasets.
- Consider query execution plans when investigating slow database operations.
- Avoid unnecessary client-side JavaScript.
- Use caching deliberately and account for freshness and invalidation.
- Never sacrifice data correctness for marginal performance improvements.

## 11. Code quality and readability

- Use descriptive names for functions, variables and modules.
- Keep functions focused.
- Avoid deeply nested conditionals.
- Avoid large components containing unrelated responsibilities.
- Prefer composition over inheritance.
- Avoid boolean arguments that make function behaviour difficult to understand.
- Remove unused imports, variables and obsolete code.
- Avoid unnecessary dependencies.
- Reuse existing components and utilities before creating new ones.
- Write comments explaining why a decision was made, not what obvious code does.
- Avoid redundant documentation and excessive comments.

Do not enforce arbitrary file or function length limits. Split code when doing so improves comprehension.

## 12. Refactoring rules

- Preserve existing behaviour unless explicitly instructed otherwise.
- Make small, targeted changes.
- Avoid unrelated refactoring while implementing features or fixing bugs.
- Do not rewrite working functionality merely because another implementation is possible.
- Consolidate duplicated business logic where appropriate.
- Remove unnecessary abstractions rather than adding new layers.
- Maintain backward compatibility where required.
- Ensure relevant tests pass after refactoring.

## 13. Development workflow

Before implementing a task:

1. Understand the requirement and acceptance criteria.
2. Inspect relevant files, schemas, tests and existing utilities.
3. Identify existing functionality that can be reused.
4. Consider relevant security, data integrity and edge cases.
5. Choose the simplest viable implementation.
6. Identify significant architectural or database changes before making them.

During implementation:

1. Make focused changes.
2. Follow existing project conventions.
3. Avoid modifying unrelated files.
4. Add or update meaningful tests.
5. Avoid adding dependencies without justification.
6. Preserve existing functionality.

After implementation:

1. Review the changes for correctness and unnecessary complexity.
2. Run relevant tests.
3. Run TypeScript checks, linting and the build where appropriate.
4. Fix issues introduced by the changes.
5. Review database migrations if applicable.
6. Remove temporary debugging code.
7. Summarise changes, verification results and remaining concerns.

Never claim that a check passed unless it was actually executed successfully.

## 14. Definition of done

A task is complete when:

- [ ] All requested functionality is implemented.
- [ ] The implementation is as simple as reasonably possible.
- [ ] Business logic is not unnecessarily duplicated.
- [ ] Responsibilities are appropriately separated.
- [ ] No speculative features or abstractions were introduced.
- [ ] TypeScript checks pass.
- [ ] Relevant linting checks pass.
- [ ] Relevant tests pass.
- [ ] Inputs are validated.
- [ ] Authentication and authorisation are enforced where necessary.
- [ ] Database integrity is preserved.
- [ ] Meaningful edge cases are handled.
- [ ] Existing functionality has not been broken.
- [ ] No unrelated changes were introduced.

## 15. Final decision-making rule

Before introducing a new abstraction, dependency, architectural layer or design pattern, ask:

- What concrete problem does this solve?
- Is this problem currently present?
- Is there a simpler solution?
- Does this improve readability and maintainability?
- Does the benefit outweigh the additional complexity?
- Would another developer understand why this exists?

If there is no convincing justification, do not introduce it.

**Prefer boring, predictable, well-tested software over clever, unnecessarily sophisticated software.**
