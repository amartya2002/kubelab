# Relay — Full Application Shell Implementation

## Objective

Build Relay: a local-first company workspace where users manage projects, teams, AI employees, conversations, and work.

Implement a **fully working frontend, Go backend, CLI, authentication, SQLite persistence, and real-time communication**.

The AI orchestration and context engine are not yet designed. Implement replaceable interfaces and a sophisticated mock executor instead.

**This is not a static prototype.** Every functional UI action must use the real Go backend, persist data when appropriate, and produce consistent results across multiple clients.

Build with production-quality structure, styling, error handling, and tests, without overengineering.

---

## 1. Architecture

- Language: Go
- Architecture: Modular monolith
- One Go service, one database, one executable (`relay`)
- HTTP API + WebSockets
- React + TypeScript frontend using Vite
- Cobra CLI and Bubble Tea TUI
- SQLite using `database/sql`, sqlc, and goose migrations
- No mandatory Docker or external infrastructure
- One backend shared by CLI, browser, and future desktop clients

Use `chi` for HTTP routing, TanStack Router and Query for React, and shadcn/ui for components.

Use the latest compatible stable versions after checking official documentation.

### Repository layout

I need the best production ready folder structure for keeping frontend and backend together in a monorepo

These are internal modules, not independent services. Avoid circular dependencies and unnecessary interfaces.

## 2. Frontend

No need to build anything from scratch, use oneplane-web and the packages ui, ignore and delete the other packages which u dont need

Use shadcn/ui primitives instead of recreating them.

Use shadcn AI Elements for message presentation, code blocks, streaming text, and related AI chat visuals where appropriate and compatible with Vite.

Don't implement your own markdown engine, syntax highlighter, dialog system, command palette, or table primitives.

### Main pages

**Home**

- Company overview
- Active projects
- Work requiring attention
- Recent activity
- Employees currently working
- Quick actions

**Projects**

- Project list and searchable project overview
- Create, edit, archive projects
- Project directory configuration
- Assigned teams and employees
- Project status and work progress

**Project detail**

- Overview
- Conversations
- Tasks
- Team
- Activity
- Settings

Each project can contain multiple conversations and tasks.

Support opening a project directory in VS Code, Cursor, and Zed through a local backend command where supported, with clear errors and command-copy fallback.

**Conversations**

- Chat-style interface
- Multiple conversations per project
- Multiple employees per conversation
- User messages and employee messages
- Message streaming
- Tool/activity event visualization
- Agent handoffs
- Participants selector
- Provider, model, and effort configuration
- Conversation history and search
- Collapsible conversation list
- Optional conversation details panel

Make it immediately obvious who is speaking and who is working.

**My Work**

- Tasks grouped by status and project
- Assigned employee
- Task details
- Dependencies
- Activity history

**Teams**

- Create and edit teams
- Assign employees
- Assign teams to projects
- Show team responsibilities and workload

**Employees**

- Named AI employees with roles and avatars
- Example: Maya (Backend Engineer), Leo (Reviewer), Nina (Designer), Aria (Growth)
- Assign to teams/projects
- Configure CLI provider, model, effort level
- View current task and recent activity

**CRM**

- Basic contacts, companies, opportunities, and stages
- Real CRUD and persistence
- Keep the interface deliberately lightweight

**Operations**

- Simple operational records and task tracking
- No full financial/accounting/ERP implementation
- Design this as an extensible module

**Usage**

- Usage history by employee, provider, model, and project
- Simulated tokens and costs, clearly labeled
- Provider availability and configuration

**Settings**

- Workspace settings
- Authentication/account
- Provider catalog
- General application settings

Do not combine every feature into one dashboard.

## 3. Backend

Implement functioning APIs for:

- Authentication and session management
- Workspaces
- Projects
- Teams and memberships
- Employees and project assignments
- Conversations, participants, and messages
- Tasks and task updates
- CRM entities
- Activity events
- Usage history
- Application settings

Use an OpenAPI specification and generate a typed frontend client.

Requirements:

- Consistent API errors
- Input validation
- Context-aware handlers
- Structured logging
- Pagination where appropriate
- Stable IDs
- Transactions for multi-record operations
- Database migrations
- Referential integrity
- Proper authorization and ownership checks



All persistent application data must live in SQLite.

## 4. Authentication

Implement basic local authentication, not a fake login screen.

- First-run account setup
- Password hashing using Argon2id
- Login/logout
- Server-managed sessions
- Secure, HttpOnly, SameSite cookies
- CSRF and Origin protections for state-changing requests
- Session expiration and revocation
- Protected API routes and WebSocket authentication
- No credentials in localStorage

Start with a single local owner account, but structure the domain so multi-user support can be added later.

Bind the local service to loopback by default. Do not expose an unaudited local-control API to the network.

## 5. Real-time infrastructure

Implement a genuine WebSocket event system.

WebSocket events must be produced by the Go backend.

Support:

- New messages
- Message streaming
- Execution started/progress/completed
- Employee status changes
- Task updates
- Handoffs
- Conversation updates
- Activity notifications

Persist important domain events before broadcasting them.

Include:

- Event IDs and ordering
- Reconnection
- Missed-event catch-up
- Client-side deduplication
- Heartbeat handling
- Multiple clients watching one conversation
- Clean connection shutdown

Use SQLite for durable records and an in-process Go dispatcher for live delivery.

Do not add NATS or Redis.

## 6. Mock AI execution engine

This is the most important part of the demonstration.

Define a provider-independent executor interface.

```go
type Executor interface {
    Start(ctx context.Context, req ExecutionRequest,
          emit EventEmitter) (ExecutionResult, error)
    Cancel(ctx context.Context, executionID string) error
}
```

Adapt signatures as necessary for cancellation and concurrency correctness.

Create:

- `MockExecutor` — implemented now
- `ClaudeCodeExecutor` — interface/placeholder only
- `CodexExecutor` — interface/placeholder only
- `OpenCodeExecutor` — interface/placeholder only

Do not implement provider APIs or actual CLI invocation yet.

### Mock scenarios

Implement deterministic, seeded scenarios rather than random chat strings.

**Scenario A: Single employee conversation**

User asks Maya to build an authentication module.

Maya:

1. Starts execution
2. Streams a message
3. Reports an activity step
4. Produces a mock implementation summary
5. Completes execution

**Scenario B: Employee handoff**

Maya asks Leo to review a component.

Backend:

1. Persists handoff request
2. Creates a task
3. Changes Leo's work status
4. Streams Leo's response into the conversation
5. Records review findings
6. Completes the task
7. Notifies Maya

**Scenario C: Multiple employees working concurrently**

Maya works on backend changes while Nina designs the frontend.

Show independent executions, overlapping timelines, and live progress.

**Scenario D: Task blocked**

An employee encounters a blocker and requests clarification.

User can resolve the blocker, allowing execution to continue.

**Scenario E: Execution failure**

A mock execution fails.

Show the failed state, recorded reason, and functional retry action.

**Scenario F: Context update**

One employee publishes a project decision.

Another receives a mock context-change event.

Store the event and display the change without pretending that the full future context engine exists.

Provide a development-only scenario selector or demo controls to trigger these workflows.

The frontend must not know whether events come from a mock executor or a real provider.

## 7. Context engine foundation

Do not implement the full context intelligence system.

Create domain types and replaceable interfaces for:

- Context records
- Decisions
- Findings
- Context revisions
- Checkpoints
- Handoffs
- Evidence references
- Context compilation

Implement only basic CRUD and deterministic retrieval where needed for the demo.

Store relevant context-related records in SQLite.

No embeddings, vector database, autonomous summarization, or LLM-powered retrieval yet.

## 8. CLI and service lifecycle

Implement:

```bash
relay init
relay start
relay status
relay stop
relay web
relay tui
relay project list
relay project create
relay employee list
relay conversation list
relay doctor
relay demo seed
relay demo reset
```

Requirements:

- `relay web` opens the browser
- CLI discovers or auto-starts the local backend
- Multiple CLI/web clients reuse the same service
- Prevent duplicate backend instances
- Graceful shutdown
- Configurable idle shutdown; never stop while executions or clients require the service
- OS-appropriate data and config directories
- No external services required

Bubble Tea TUI needs functional navigation, not a placeholder screen.

## 9. Database

Use SQLite as the single default database.

Implement migrations for all domain entities.

Enable foreign keys, configure WAL mode where appropriate, and establish sensible busy-timeout and connection policies.

Use sqlc for typed queries and repository interfaces only where they provide genuine separation.

Ensure database writes and domain-event persistence can be performed atomically when needed.

Seed sample workspaces, projects, employees, teams, conversations, tasks, CRM records, and usage events through an explicit demo command.

Do not automatically reinsert demo data every time the application starts.

## 10. Quality requirements

- TypeScript strict mode
-
- Playwright browser tests for critical workflows
- Linting and formatting
- Graceful handling of errors
- No uncaught browser exceptions
- Functional responsive layouts
- No dead buttons or decorative-only controls
- No hardcoded fake frontend responses
- No placeholder functionality labeled as implemented
- Never silently substitute mock results for real provider execution

Use mock fixtures only through backend demo/scenario modules.

## 11. Developer experience

Provide:

- Makefile commands
- `.env.example`
- README with setup steps
- Database migration commands
- Frontend dev mode with API proxying
- Production build embedding the Vite output in the Go binary using `go:embed`
- Test commands
- Sample demo credentials generated during explicit setup, not hardcoded into source
- Cross-platform build instructions

Target a single executable that can launch the backend and serve the frontend without a separate Node.js runtime in production.


Implement the application end to end, not isolated disconnected screens.

## 13. Final acceptance criteria

The project is complete when I can:

1. Run Relay locally and create an account.
2. Open the frontend from the CLI.
3. Create a workspace, project, team, and employee.
4. Assign employees to a project.
5. Open multiple conversations within that project.
6. Send a message and watch a simulated employee stream a response over WebSockets.
7. Trigger a handoff between two employees.
8. Observe two employees working concurrently.
9. Open the same conversation in two browser tabs and see live synchronized events.
10. Refresh the application without losing conversations, tasks, or activity history.
11. View usage and provider/model configurations.
12. Create CRM contacts and opportunities.
13. Open a configured local project directory using an editor action.
14. Restart Relay without losing persisted data.
15. Run tests and build a standalone Go executable.

Before delivery, run the application and verify the main flows using browser tests.

Do not stop after scaffolding or producing UI mockups. Implement the functional application shell.

**Important:** The mock executor is temporary. Design all boundaries so actual CLI execution, advanced orchestration, and the context engine can replace their mock implementations without major changes to the frontend or the rest of the backend.









1. Login page theme broken, the image
  2.home page borders, containers everything is broken, looks quite bad (all themes)
  3. no need for so many mock models, just keep a medium speed and effort levels, and treat it as a separate provider and model
  4. I think while creating an employee no point assigning it a agent, that needs to be conversations or project based
  5. On clickingemployee it should open modal, not just sidebar, and show everything properly in tabs like we do in pulse
  6 In the conversation page add option for sumarising whatever we are doing and all, make it a default prompt it will pass on to the existing cli. The default prompt will
  be set in settings and can be changed. Add option to save this in conversations summary (a new tab in covnersations), basically I need to keep track, with proper name,
  time stamp.
  7. while selecting project I need a proper project selector, needs to works across my computer.
  8. there should be option for chat which doesnt need reference to project dir. Add option for temporary chat.
  9. no transition when closing or opening the sidebars inside conversations, also make the conversations panel and the sidebar look better, very cluttered, need more
   breathing space. The UI needs to be optimised for non technical people. Complexites should be there inside settings, not on the main page.
   remove that demo button inside sidebar. I dont want to obstruct my main flow.
   10. when an agent is working show it online, add a page to see the agents/employees and their status
   11. affter summarising, we should have option to save it, and have a option to select such summarisations or handoffs when I am working in a different agent, I think calling it summarisation is bad, assets, arficats sounds better, partiualr file can be named summay, handoff, like that.