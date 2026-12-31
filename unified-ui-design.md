# Unified UI and Embedded Distribution

Status: current accepted contract, 2026-09-09.
Authority: [ADR-017](adr/017-builtin-typed-data-integration.md) and the
[approved workbench direction](plans/2026-09-09-operation-workflow-redesign.md).
Actual verification belongs in the
[acceptance matrix](plans/2026-09-08-builtin-acceptance-matrix.md).

## 1. Product ownership

Planx has one maintained frontend in planx-engine/web for building integrations and
observing execution. Engine embeds its built assets for local distribution.
The old Admin app and placeholder frontend are not parallel products.

This replaces the earlier three-frontend problem statement, dark-first/top-tab
proposal and completed migration checklist. It does not reopen framework,
runtime or expression-language choices. Source placement is amended by
[ADR-020](adr/020-designer-source-in-engine.md).

## 2. Constraints

- One Catalog, Resolver and DAG Runtime for builtin and genuine external work.
- Public Typed Records and backend CEL semantics; no browser reimplementation.
- One frontend source implementation; embedding is a distribution concern.
- Preserve tenant isolation, exact data, cancellation and safe diagnostics.
- No new Planx login/RBAC, marketplace, automatic retry, scheduler or production access.
- A simpler navigation sequence does not reduce the approved connector matrix
  or change the static DAG contract.

## 3. Distribution and routing

### 3.1 Embedded frontend

Designer produces static assets for the Engine build. Engine serves those
assets rather than importing frontend runtime logic. Development may use Vite;
packaged distribution does not require a second frontend process.

The owner approved Designer source consolidation into `planx-engine/web/` on
2026-10-24 (ADR-020). Keep independent frontend tooling and the HTTP boundary;
frontend and Engine releases use the same Engine commit. The original Designer
checkout is retained as history, not a fallback source for builds.

### 3.2 Routing

Engine HTTP operations use `/api/*`. The SPA owns application routes such as
`/designer`, `/pipelines` and `/executions`. Unknown API paths must not return
SPA HTML. Static asset handling and application deep links remain separate.

Do not repeat the completed API-prefix migration, restore a proxy that strips
the required prefix or reinstate a second Admin server.

### 3.3 Pipeline version

The canonical value is `apiVersion: planx/v4`. Use existing Go/TypeScript
constants and the canonical pipeline contract. Do not restore the obsolete
domain-qualified value or weaken validators to accept it. A future protocol
version requires a real contract change, not merely changing a constant.

### 3.4 Local Admin retirement

Admin capabilities are maintained in Designer. The old planx-admin local
repository was removed after reviewed replacement and history preservation.
[Repository disposition](planx-repo-layout.lock) and the
asset review own the
evidence. Remote archive/delete remains a separately authorized operation.

## 4. Workbench

### 4.1 Visual direction

Preserve the accepted Logo, professional step navigation, adjustable
configuration/data split and expandable wide data area. The owner authorized
full palette selection and switchable themes on 2026-10-09; the earlier
sage/cream color restriction is superseded. Keep temporary style-choice
previews separate from shipped product flows. The owner approved Professional
blue as the default, with Graphite, Forest,
Midnight and Follow system available from the navigation footer. Follow system
uses Professional blue in light mode and Midnight in dark mode.

The owner authorized palette, button, style and layout redesign on 2026-10-03
for usability. Judge revisions by the integration implementer who understands
basic SQL and the operator who must inspect tasks and failures. Keep brand
identity recognizable while allowing visual refinement. Normal text needs at
least 4.5:1 contrast; use semantic secondary-text colors instead of translucent
foreground text. Primary controls and table content use readable type, and
small-screen targets need enough space for reliable touch. Keep navigation
labels visible, distinguish draft Save from confirmed Run, disclose detailed
validation on demand and preserve complete values/errors in accessible detail.
Wide record tables may scroll inside a named, keyboard-accessible region.
Visual layout changes must not read samples, change task definitions or expire
valid data evidence.

The 2026-10-09 readability correction first strengthens the current palette
with opaque body/secondary text and visible control boundaries. Each theme
must use its own readable surface/text pairs. Reserve saturated colors for
actions, selection and status. Keep status meanings independent of the theme's
primary action color.
Disabled action labels remain readable on a distinct neutral surface. Buttons
retain their icons and complete labels; action groups wrap as units, node-kind
badges size to the selected language, and shell controls fit a 320px viewport.
Long data-dependent action labels may wrap inside their available width. Verify
both English and Simplified Chinese in the actual browser, including narrow
configuration panels and hover/disabled states.

Use the available space for data and editing. At the default browser scale,
desktop forms and navigation use 13 px text, field labels and secondary details
use 12 px, and panel headings use 14–16 px. Allow browser zoom. Aim for 30 px
desktop controls and preserve 44 px touch controls on small screens. Fit short
choices and quantities to their content, align related inputs on the same line
where they fit, and let SQL, expressions and JSON grow with their contents.
Keep validation messages, write warnings and pending changes visible.

### 4.2 Information architecture

Build and Operate are related activities in one app. Keep pipeline, execution,
catalog and tenant context accessible. The workbench guides a data task; users
should not need to understand OS processes, SDK internals or component IDs.

The static DAG remains the actual execution structure. Navigation order is not
permission to flatten branches or replace declared edges. Unsupported bounded
preview paths must be explained without changing full execution semantics.

Operator refinements place connection and business-object configuration before
optional node identity settings. Forms keep Catalog field labels, types and
validation semantics; optional configuration may be disclosed without removing
its controls or authored values. Monitoring presents the execution result and
complete failure reason before low-level timing/transport details. Commit counts,
source confirmation and local cleanup remain separately named, exact observations;
missing measurements never become zero or inferred success.

Tenant text edits are local until an explicit Apply or Enter. Applying keeps the
existing tenant-bound editor and query lifecycle; it does not save or run work.
Mobile navigation has bounded focus, Escape/close controls and focus restoration.
Task-list rows retain table semantics with independent expand buttons; small-screen
summaries expose task identity, status and operation entries without requiring
horizontal scrolling. Full record/diagnostic tables retain keyboard scrolling.

Task observations name the latest execution result separately from automatic
continuation. Reuse the existing `AutomaticRunView`; disabled authorization is
paused even when its current execution is still running. Waiting exposes the
next time, attention exposes the recorded diagnostic and existing execution link.
Unavailable observations never become manual or healthy. List/detail reads do
not authorize, stop or recover work and do not probe connections. The existing
tenant/page list poll owns refresh; rows do not keep another automatic state.

Show the read scope separately from automatic execution. Explain what a
manual run reads, which position the next round uses and when it starts.
For SQL Server distinguish ordered appends from edits behind the cursor.
For InfluxDB flag a fixed end even when automatic running is available.
Following new points requires windows, a publication delay, polling and a
per-round limit. Reuse the existing source parameters and explicit automatic
authorization. Changing the read scope never enables execution.
Label the scope as the editor configuration when the observed automatic
state does not identify its revision. Warn that switching between fixed
windows and follow invalidates an existing InfluxDB checkpoint. Preserve
unapplied drafts when navigating to a source field.

Task search and automatic-run filters apply across the current tenant before
counting and pagination. `GET /api/pipelines` accepts an optional `q` (trimmed
literal substring of the name or ID, up to 256 characters, case-insensitive for
ASCII letters) and `automatic=enabled|manual`. Enabled includes tasks needing
attention while still authorized. Manual includes paused tasks and tasks without
authorization. Omitting either filter leaves that dimension unrestricted.
Changing filters returns to page one and keeps the existing read permissions.

#### Preparing and operating saved tasks

An empty workspace offers Connections directly. Use the same Catalog profiles,
structured editor and explicit tests as node configuration. Distinguish the
display name, generated resource ID and database login. Show only nonsecret
metadata. A saved resource does not prove that a connection test succeeded.

Import reads canonical v4 task definitions locally. Review the destination
workspace and resolve missing references against compatible ready resources.
Operators can create a connection without leaving the import. Reuse one explicit
choice for matching references and component kinds. Preserve the DAG, exact
numbers, query text and range guards. Never import credentials, execution
records, automatic authorization or checkpoints as task configuration.

Keep connection selection separate from reviewing the task list. Show each
binding once with its database and login. Keep generated IDs available in
details. Summarize each task by name, source, target and read mode. Expand a
task to inspect the SQL, limits and fixed values. Keep confirmation controls
outside the scrolling list. Identify managed fields from the component
declaration, including nested fields.

Copy starts from a saved definition. Require a distinct name and explicit
review of the source, target, source namespace and any fixed receipt values.
Show these values by their configured column names without interpreting business
meaning. Both operations only create new manual drafts. They never update a
shared connection or change the original task. Show per-task save outcomes.
Resolve uncertain outcomes against the task list before creating anything again.

For selected tasks, show saved scope, connection bindings, latest status and
automatic authorization before explicit confirmation. Manual runs, enabling
automatic runs and pausing are separate actions using existing single-task
contracts. Preserve revision and request identity checks. Report each outcome
independently. Review explicit rejections separately from accepted or unknown
requests. State which tasks need another check and that the user still has to confirm
before anything runs. Do not offer another submission for an unknown outcome.
Do not navigate away from remaining submissions through result links.
Neither selection nor a shared interval ensures simultaneous delivery.

Show a reason and a next step when preview is unavailable in the configured
mode. Arbitrary SQL queries remain outside the bounded sample contract. Preserve
the authored SQL, including empty-range predicates. Distinguish unsupported
mode, policy visibility, connection test failure and a successful empty sample.

User-facing copy uses concise, consistent operator terms. Persistent help
explains the current action, result or next step; shared boundaries are stated
once. For a selected Sink, schema derivation, target comparison and checking
come first; optional samples remain mounted in a native disclosure so hiding them
does not discard input or evidence. Unsupported previews have one capability
message rather than unusable controls. Upsert-key guidance belongs to upsert mode.
Catalog labels and descriptions own field vocabulary. Protocol details, raw
schema and complete diagnostics remain accessible in existing disclosures.
Warnings about unknown outcomes, connection-change impact and exact data remain
explicit where they affect decisions. Disclosure changes never trigger resource
operations or weaken backend validation.

The owner's 2026-10-09 DAG workbench review makes Flow editor the default
working context. The graph and the selected object's configuration share the
workspace. Samples and structure is a separate wide inspection view of the same
selection; expanding either panel preserves its draft/evidence and the graph
viewport. There are at most two working panels. Hidden canvases release keyboard
listeners; their viewport remains owned by the workbench across view changes.

The component selector locates existing nodes, grouped by role with the Catalog
function and node name. It is not an execution-order list. Selection of no node,
an edge or multiple graph objects must not silently edit the Source. Show direct
upstream/downstream relations from authored edges, with keyboard-accessible
navigation and insertion. The graph and configuration use the same selection.

Adding an unconnected component, adding a downstream component/branch, and
inserting a processor on a chosen edge are explicit, distinct actions. The picker
shows the affected node/edge before selection and limits roles accordingly. An
existing Source cannot be replaced through Add component. Downstream addition and
edge insertion each update nodes, edges and undo history atomically. Other edges,
handles and drafts remain intact. Fan-out sends output to downstream nodes under
the existing DAG contract; it does not introduce conditional routing or joins.
Unsupported sample paths remain explicit and do not invalidate the whole DAG.

Configuration and data expansion/collapse controls live in their own card
headers. The adjustable width reset stays beside configuration expansion.
Language and appearance remain paired in the left navigation footer, including
mobile navigation. Catalog function names distinguish processors; package
identity is secondary. Existing themes, Connection dialogs and schema forms stay
shared. This refinement supersedes the default configuration-first layout,
while retaining its wide data area and the prior control-placement corrections.

Creating or editing a Connection uses a separate dialog with keyboard focus
containment, Escape/close controls and return focus. It preserves the existing
explicit credential actions, impact review and unknown-save handling. An optional
Connection Catalog `visibleWhen: {field, equals}` declares applicability to one
non-secret enumerated selector. The general form uses that metadata to show the
selected version's fields; it contains no database-specific field list. Switching
a new connection's variant discards locally entered inactive credentials and
submits only applicable parameters, with explicit actions for all declared secrets.
The Catalog marks version selectors with `immutable: true`; a saved protocol
version remains fixed. Authentication selectors remain editable through the
existing credential actions and impact review. Required fields apply only to
the selected variant; domain validation still checks the entire resource. Visibility is display metadata, not a replacement for domain
validation or permission to execute resource operations.

The same builtin Factory may publish optional HTTP Catalog `formHints`, keyed
by declared field paths (`operations.from` denotes an array item's property).
Hints identify advanced fields, multiline input, exact JSON value/scalar shape,
supported record kinds and sibling applicability/requiredness. Optional
`stringItems: true` selects ordered string-list editing for a plain ARRAY;
it does not change stored values or domain validation. Reuse the existing array
editor and JSON entry point. Route by declared metadata, not current values;
imported non-string values remain in the same JSON editor after repair until
the user explicitly returns to the form. Preserve order, exact text, duplicates,
missing/NULL/empty distinctions and unapplied drafts. Conditions use
bounded scalar equality/absence, not executable expressions. Shared forms show
business fields in their declared order and keep resource limits in the advanced
section. Imported inapplicable values remain visible with a diagnostic; an
explicit selector edit removes newly inapplicable/conflicting values in the
same undoable configuration change. No hidden configuration copy is retained.
Undeclared external `connection_ref` strings remain ordinary strings; managed
Connection controls require an explicit component Connection declaration.

The selected node's authored edges and `input_mode` determine visible input
semantics. Broadcast sends records to every successor. Processor/Sink default to
Single input; multiple incoming edges require explicit Append records. Append
retains duplicates in declared edge order and does not merge fields. Display the
mode for multiple incoming edges or an authored append, including after only one
edge remains. Drafts retain incomplete graphs; execution validates before I/O.
Do not silently infer append, discard edges or rewrite topology.

Pipeline is the single flow resource; a node is saved component configuration,
while an Execution creates runtime instances. Graph branches/paths describe the
existing graph. Field enrichment explicitly supplements original records;
concurrency controls name the work unit. Use these meanings consistently in the
Catalog, graph, forms, diagnostics and en/zh-Hans resources. No extra Workflow
resource, generic Parallel/Branch container or virtual child execution is added.

The bounded Lookup enrichment node contains 2..4 lookup items in one canonical
`config.lookups` array. Show an item list and a flat selected-item form with the
existing SchemaForm, managed Connection and exact-value controls. Organize the
form around lookup source and returned field to new output field. The node can
show its item count; its advanced Lookup concurrency control limits simultaneous
items. Child schema/hints come from this component's Factory and prohibit field
overwrite. Only the selected item ID is local selection state. Item changes,
selection/reorder/delete and late Connection responses retain existing draft,
undo/redo, tenant/version and evidence-invalidation protections. Validation and
preview belong to the real parent node. Router and complete branch preview
remain deferred. Configuration entered is distinct from validated.

### 4.2.1 Interface languages

The owner delegated the language decision on 2026-10-04 and approved the
researched independent language-pack proposal
on 2026-10-05. English (`en`) is the default interface. Ship complete English
and Simplified Chinese (`zh-Hans`) resources. An explicit language selector
remembers the browser choice; browser language detection does not override it.
Map the unpublished `zh-CN` preference to `zh-Hans`; no business migration.

Navigation, actions, state labels, help/validation, accessibility labels and
builtin Catalog descriptions follow the selected language consistently. Set
`html.lang` and display dates without changing the timezone or exact data.
Switching preserves drafts, invalid inputs, undo, tenant, connections, active
executions and metadata evidence; it performs no business operation.

Keep protocol names, configuration keys/enums, SQL/CEL, user names/data and
original diagnostics intact. Translate local summaries at render time. The
single Engine Catalog owns builtin vocabulary and legal text locations;
Designer applies a generic display projection without changing original
metadata or evidence fingerprints. External self-descriptions remain intact.

Use stable semantic UI message IDs and local UTF-8 JSON resources with
`formatVersion`, `locale`, `name`, `direction`, `packVersion`, separate UI/Catalog
`sourceRevision` summaries, `ui` and `catalog`. Packs contain text only. First
release supports tested LTR layouts. Complete local resources remain embedded;
valid installed packs replace a locale as a whole. Reject missing/empty messages,
parameter/plural mismatches, illegal Catalog locations and incompatible summaries.
Use locale-specific plural categories for bounded UI counts; preserve business
Int64/Decimal/counters as exact text. Do not mix languages through per-key fallback.

UI messages use named interpolation: `{{name}}`, with identifiers matching
`[A-Za-z][A-Za-z0-9_.]*` and optional ASCII space, tab, CR or LF around the
identifier. Compare unique parameter names, allowing repetition and reordering.
Reject malformed delimiters, unescaped interpolation and nested `$t(...)` calls.
Every English plural branch requires `count` and the same parameter names;
translations provide the selected locale's complete categories. Whitespace-only
text includes Unicode White_Space and U+FEFF. Catalog help remains plain display
text, with its recognized parameter names preserved. The explicit
[Go/TypeScript message check](scripts/check-language-message-contract.mjs) uses
[one acceptance table](testdata/language-message-contract.json); ordinary owning
module builds and tests remain independent of this integration check.

Read-only `/api/languages` and `/api/languages/{locale}` use the existing management
boundary. Read installed resources only for language requests, with size and
path bounds. Directory updates use atomic replacement. Return the actual valid
package, source and safe fallback reason; bad candidates must not appear enabled.
Browsers validate their compiled UI summary and ignore late switch responses.
Updating text requires neither application/image rebuild nor Engine restart;
existing pages retain validated resources. No watcher, automatic updater,
marketplace, translation service, runtime LLM or network dependency is required.
See the approved proposal for installation, compatibility and acceptance details.

### 4.3 Operation logic

The target database journey is: choose or create a Connection, explore objects
and fields, configure Source, add needed processors/Lookup, configure Sink,
check and run.

The current workbench already provides shared component forms, previews and
execution linkage. Complete connection-first entry with one structured
configuration form and user-managed credentials; adding a database or HTTP
connection must not require redeployment or Engine restart. Interim DSN
references are a one-time migration concern, not a second visible mode.

Editing a form does not stop work. Applying changed runtime connection parameters
first rejects stale expected revisions without stopping/cancelling anything, then
shows affected saved references, active execution bindings and independent resource
operations under the shared change barrier. Stop related executions, cancel/wait
for related probes/previews, and confirm release before an atomic save. Failure or
uncertain cleanup prevents it. Do not use whole-Engine shutdown or silently restart
stopped/inactive tasks.

Same-kind parameter updates follow this lifecycle. Connection kind/protocol changes
use a new resource and explicit task rebinding/validation, not reinterpretation of
old SQL or component IDs. Display-only labels and exact no-ops do not stop tasks.
Successful semantic changes invalidate all affected evidence. Restart is explicit
and subject to recovery eligibility, not rollback, checkpoint reset or proof that
a replacement target received historical data. Execution details retain the
non-secret configuration/resource binding actually used by that execution.

Table and view exploration/preview must cover every supported SQL Source database,
not only Oracle. Connection/discovery work and actual support limits are owned
by [database integration](db-connectors-design.md) and
[data exploration](discover-schema-design.md).

Saving a new or existing definition and starting execution must be distinct.
Current POST /api/pipelines and PUT save definitions without starting execution;
the explicit pipeline Run operation alone creates an execution.
Persist bounded incomplete drafts without resource I/O, preserving their authored
topology and showing validation separately. Starting requires full validation,
a confirmed saved revision/resource binding and a stable run-request identity;
a lost response must not turn a repeated intent into another execution.

Execution details offer Stop only for PENDING/RUNNING executions, with one brief
confirmation. A 202 response means Stop requested; keep polling the existing
execution state for the actual result. Preserve committed data and delivery,
checkpoint, unsafe and cleanup evidence. A terminal result is not overwritten.

The approved manual replay recovery
keeps definite `409/recovery_blocked` rejection separate from uncertain responses.
Failed execution details show local recovery facts, require scoped manual
reconciliation and a second confirmation, and retain the original failed record.
Reposting an unresolved submission keeps its complete original intent.

Validate, test connection, read sample, process sample and check compatibility
are distinct explicit operations. Show each action's scope; successful samples
do not authorize writes or prove complete-source delivery. Current source and
historical delivery evidence remain separate from these remaining requirements.

Mapping, CEL, Lookup, Validate and Filter are reusable nodes, not a mandatory
fixed sequence for every pipeline. Lookup remains an auxiliary resource, not
another main Source.

### 4.3.1 Target selection and field mapping

The default Sink journey selects an existing target. A SQL Sink selects a
Connection and existing table. An HTTP Sink selects a Connection, endpoint path
and method, then declares the request contract supported by that Sink. A message
Sink selects its destination and message format. The target selector must follow
the component's declared capabilities; it must not present every target as a
database table. The current HTTP Sink sends JSON arrays of records; a declared
request contract does not add arbitrary nested request binding.

For each Sink, show the output fields of its actual upstream DAG path beside the
selected target's fields or request paths. The comparison view edits the existing
Mapping node operations and Sink configuration. It does not save a second mapping
model or infer a linear path from canvas position. Keep target-specific settings,
such as SQL write mode, HTTP response conditions and message routing, in their
own Sink forms. A direct compatible edge needs no mandatory Mapping node.

Label each structure as discovered from the target, declared by the user,
derived from component configuration or observed in a bounded sample. A sample
does not establish a durable output contract. Show static match, incompatible,
needs user choice and insufficient evidence separately. Field type/nullability,
field presence, target constraints, write mode, source progress and replay safety
are separate checks; a static field match is not a delivery guarantee. A remote
HTTP request contract is not marked verified merely because its declared fields
match, and a connection HEAD probe does not test a business write.

For the builtin HTTP Sink, the comparison shows the actual upstream declared or sampled
fields beside the optional expected `record.Schema` declared in that Sink's
existing configuration. It labels the outgoing body as a JSON array of records,
shows the configured method, relative path and accepted status codes, and never
claims that the schema came from the remote API. Without an expected schema,
the remote request contract remains unknown. The backend static check covers
the local JSON encoder and exact equality to an expected schema when one is
declared; it does not send a business request or prove remote acceptance.
The shared declared-schema comparison highlights missing, extra, type metadata,
nullability and field-order differences in the selected upstream evidence. It is
only a top-level local display; nested structure and values remain subject to
the backend check.

For the builtin RabbitMQ Sink, the same comparison shows upstream declared or sampled
fields beside the required `record.Schema` declared in the existing Sink
configuration. It shows the configured message format, exchange and routing
key without claiming broker-side schema discovery. The backend requires exact
schema equality and validates encoded values and message bounds at runtime.
Publisher confirmation does not prove routing, consumer receipt or downstream
commit. The comparison does not add a separate message mapping model.

For SQL targets, the comparison explicitly reads an existing target's columns and places
them beside fields derived from configuration or observed in a bounded Source
or processed sample. An explicit backend static check can attach field and schema-level issues
to that view; the discovery and check are separate metadata reads. Optional SQL
target metadata displays discovered default/generated/identity policy and, for
PostgreSQL, usable upsert key sets when completeness is reported. Missing
metadata stays unknown. For a PostgreSQL Sink configured for upsert, the view
compares `conflict_keys` with a complete discovered key set by exact column set
and labels the result as a read-only target-key hint tied to the last discovery.
Incomplete key discovery cannot produce a positive or negative hint. Changing
Sink configuration invalidates the discovered evidence. The hint does not
establish input key presence, non-NULL values or write success; the backend
static check remains authoritative. For a builtin PostgreSQL Sink in upsert
mode, the user may select one key from a complete discovered usable-key list
for the existing `conflict_keys` config. An explicit Sink `columns` list must
include every chosen key column. This invalidates target discovery and
compatibility evidence; it does not choose a key automatically or prove input
key values. Equal names are candidates only. The separate **推导上游结构** action
submits the entire canonical DAG to `/api/pipeline-schema` and selects this
Sink's input contract. Pure owners include Influx, declared HTTP JSON/SOAP and RabbitMQ Source contracts, Typed Records and Lookup. Undescribed external
components and unproved schemas remain unknown. Incompatible known input
schemas return `invalid/input_schemas_differ` with the merge `nodeId` and its
conflicting `sourceNodeIds`, retained through downstream nodes. Unknown inputs
do not hide an incompatibility already proved between known inputs. The UI
shows that origin and lets the user select the affected node. The same pure
analysis rejects known invalid schemas before run admission/resource opening;
incomplete drafts can still be saved. Runtime schema checks remain mandatory.
Known results need no source row and explicitly label configuration provenance,
NULL allowance and separate guaranteed/unknown field presence. The action does
not inspect a remote source schema or prove that source data exists. Target
discovery, compatibility and runtime delivery remain separate actions.

There is no automatic schema request. The client validates the result's scope,
tenant, fingerprint, complete Sink set and contract shape. Tenant, pipeline
name, path/config, Catalog, observed Connection revision or input evidence changes
discard old results, cancel outstanding requests and clear compatibility.
Unknown/invalid derivation does not become a positive result; a separately valid
sample can still be used with its own sample label.

When the last processor on the resolved single configuration path is a builtin Mapping
node, the view may append a user-chosen `rename` operation for a field in the
current declared or sampled input schema and a currently unmatched target field.
Target fields come from discovered SQL metadata or the HTTP/message Sink's existing
user-declared schema. Preview capability is not a prerequisite. This writes to
that Mapping node's existing `operations` config. It does not infer a conversion, add a
Mapping node automatically, or claim the field type is accepted by the
target. If the resolved path is a direct Source-to-Sink edge and the Catalog
confirms a builtin Mapping component with `rename`, a user-selected field pair
may insert a configured Mapping node on that edge in one undoable graph edit.
Other edges remain intact; a direct compatible edge stays direct. Changing the
Mapping config or path invalidates the processed sample and target evidence.

For builtin SQL Sinks whose Catalog declares an array `columns` field, the
comparison also shows each target column's explicit Sink selection. For insert
and upsert, an omitted non-null target column is flagged as required only
when complete discovered write-policy metadata shows no default, identity or
generation. Update mode leaves unselected target columns unchanged. Missing
policy metadata stays unknown. Configured names absent from the discovered
target are shown exactly; an absent or empty `columns` list retains the
component's runtime default rather than implying that all target columns are
selected. For update and upsert, conflict keys absent from an explicit
`columns` selection are reported separately from target unique-key
availability. After explicitly discovering the existing table, the user may
stage a manual target-column selection and apply it to this Sink's existing
`columns` configuration. The view does not fill columns from a bounded sample.
Configured names absent from the discovered table must be removed before
applying; an empty explicit selection cannot replace the component's input-field
default, which remains available as a separate choice.
Before appending a Mapping rename, an explicit Sink selection must include the
new target name and omit the old source name. Applying a selection invalidates
discovery and compatibility evidence. These are configuration and
target-metadata hints, not a replacement for the explicit backend compatibility
check or runtime value validation.

Only a database Sink that declares target-creation support may show an optional
"Create new table" choice. "Use existing table" stays selected by default. The
creation choice requires a concrete read-only plan, the target account's required
DDL privileges, user authorization and a modal second confirmation of the shown
table, fields, keys, indexes and DDL. After creation, read back and verify the
actual target before allowing data writes. Saving, previewing and ordinary Run
never create or alter a target. This authorization does not cover ALTER, TRUNCATE
or DROP. Target and Connection changes invalidate the plan and its confirmation.

### 4.4 Behavioral details

Keep the existing brand mark, theme choices and translated controls. On desktop
the navigation can collapse to labelled icons. On small screens it remains a
drawer. A compact header separates saved state, local checks, run confirmation
and automatic runs. Let authors open a list of outstanding items and go to the
affected field or node without discarding draft input. Local checks never stand
in for server validation or a successful write.

The graph can fit horizontally or vertically. Respect manual positioning and
preserve branches and joins. Show short, non-sensitive node summaries. Offer
component selection at a node or on an edge using the same graph operations as
the configuration panel. Keep the current node when switching to samples and
structure. Let users select another node even in the expanded data view. Report
panel widths during resize and support double-click reset as well as keyboard
controls. Group configuration fields, keep the editor mode and principal actions
reachable while scrolling and preserve access to raw JSON. Link mapping issues
to the relevant input. Navigation and layout changes never initiate a sample
read, a compatibility check or an execution.

- The right data area shows actual current-stage input/output, exact values,
  NULL/presence, field metadata and scoped diagnostics.
- Connection, configuration and relevant upstream changes invalidate affected
  evidence; layout changes do not. Preserve drafts and reject late responses.
- Driver/role and operation support control available actions. An arbitrary
  table field or database name does not prove discovery/preview support.
- Users configure credentials in the UI. Ship the safe encrypted backend
  persistence and key lifecycle with the form, not as an indefinite deferral.
  Configuration exports, diagnostics and read responses exclude secret values;
  indicate whether a secret is set and provide explicit keep/replace/clear.
  Credential inputs must not enter global draft/undo persistence. Local management
  and any existing protected remote entry follow the trusted-boundary contract in
  the database design; a tenant selector is not authentication.
- Show failed, unsupported, stale and unknown states distinctly. Unsupported
  actions explain their limits rather than returning invented success.
- Keep keyboard/focus, responsive layout and reduced-motion behavior usable.
  Preserve the accepted palette instead of requiring a new theme project.
- Execution evidence distinguishes target commits, source confirmation,
  checkpoints/recovery conditions and InFlight release. A retry-looking button
  must not conceal uncertain delivery or imply rollback of prior commits.

### 4.5 Editing a list or reviewing a change

Show ordered operations in execution order. Give each row a stable editing
identity and show its position, operation and affected field names. Keep
literal values, expressions and credentials out of summaries. Offer only
the operations advertised by the current component. Keep conditional
fields and validation under the existing schema and form hints.

Let users type exact field names or pick names already configured on the
directly connected source or target. Show names from earlier mapping steps as
references only. Do not merge different target branches or offer columns the
sink supplies itself. Missing suggestions never block a new name. Selecting a
name does not discover metadata, derive a schema or validate a mapping.

Use the same disclosure pattern for record fields, including the declared
type and nullability when present. Preserve exact numbers, nested fields,
extensions and unset values. Searching and expanding rows must preserve
unapplied input and make errors reachable. Do not reorder a filtered subset.
Keep the raw editor available. Show the active serialization and local
validation separately in the specification preview.

Keep each parallel lookup's settings separate from the shared limits.
Make credential choices and the affected resources visible before applying
a connection change. Keep field selection, preview limits and execution
confirmation distinct. Reviewing or filtering a selection does not apply it.
Keep recovery evidence and required operator acknowledgements visible before
an operator can proceed.

For [window publication](adr/022-window-publication.md), show the original
batch ID, exact range and count separately from the most recent verification.
Distinguish a verification-only execution from a new extraction. A confirmed
receipt requires only progress confirmation. An ambiguous receipt requires an
explicit choice and evidence. Explain when a new batch will be written. Never
preselect a verdict. Explain why editing a protected task or changing its
connection must wait.

## 5. Acceptance

Exercise the same user workflow with approved real database environments.
Retain existing save/run, exact-number, temporal, processed-preview and delivery
regressions. Oracle priority is 11.2.0.4.0; unavailable environments remain
BLOCKED or UNVERIFIED, not certified by another database.

Useful chronological design and delivery evidence stays in its existing plans.
Old audits describe their observed dates; they are not instructions to restore
obsolete navigation, credentials, deployments or runtime behavior.


## 6. Review-derived acceptance requirements

Implement these requirements through the existing control plane and runtime,
not a new frontend product. Exercise incomplete-draft save without execution,
same-intent response recovery, stale edits with no stop side effects, two different
run intents sharing a checkpoint, edits while old task versions or independent
previews still use a connection, and failed/cancelled edits without hidden restart.
Known partial commits, commit-before-ACK and unknown outcomes all require the
explicit replay-eligibility gate; do not replace it with a generic retry action.

Every database view operation needs its own real metadata/read evidence. Maintain
exact values, NULL/presence, keyboard/focus and responsive layout regressions.
A closed design review is not a passed runtime, usability or connector test.

Independent exploration/preview capacity errors remain explicit, without an
automatic retry queue or falsely successful empty data.
