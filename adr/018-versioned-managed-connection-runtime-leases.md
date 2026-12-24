# ADR-018: Versioned managed PostgreSQL runtime leases

**Status:** ACCEPTED
**Date:** 2026-10-01
**Deciders:** Project owner, approved 2026-10-02
**Extends:** ADR-017 managed Connection lifecycle
**Scope:** Engine builtin SQL Source, Sink, discovery, preview and compatibility operations using managed PostgreSQL Connections

## Context

Before this implementation, PostgreSQL Source, Sink, discovery, preview and
compatibility paths opened, pinged and closed a new `*sql.DB` for each component
operation. The raw-to-standard fixture measured about 1,810 Source/Sink pool
lifecycles for 905 short stage-two executions. Repeated authentication and
session setup were the targeted costs.

A package-global DSN cache would put credentials into process-wide identity,
cross tenant and Connection revision boundaries, and bypass the existing
stop-before-change barrier. The generic DAG Runtime must also remain unaware of
SQL drivers.

The current Resource Store already pins tenant, Connection ID, resolved
credentials and runtime revision before component I/O. It also owns the
Connection change barrier and knows when every admitted operation has released
its resource lease. This decision extends that owner instead of adding a second
lifecycle coordinator.

## Decision

### 1. One optional runtime factory on the existing Connection profile

The Resource Store owns a bounded cache of opaque Connection runtimes. The
owning builtin supplies one optional factory through its existing Catalog
`ConnectionProfile`:

```go
type ConnectionRuntime interface {
    Close(context.Context) error
}

type ConnectionRuntimeLease interface {
    Runtime() ConnectionRuntime
    Release()
}

type ConnectionRuntimeFactory func(resolved string) (ConnectionRuntime, error)

type ConnectionProfile struct {
    // existing fields remain
    RuntimeFactory ConnectionRuntimeFactory
}

type Context struct {
    // existing fields remain
    AcquireConnectionRuntime func(
        context.Context,
        string, // declared Connection reference
    ) (ConnectionRuntimeLease, error)
}
```

There is no runtime-class registry. PostgreSQL is the only first-slice profile
with a factory. MySQL, SQL Server, Oracle and openGauss keep their current
per-operation open/close behavior until their own session and cleanup behavior
has real-driver evidence.

The PostgreSQL factory performs only local parsing and constructs a
`pgxstdlib` connector plus `*sql.DB`; it does not call `Ping` or perform network
I/O. The normal SQL `connect` path still executes its pinned
`ResolveConnection` callback and then calls `PingContext` after acquiring the
shared handle. Preserving that resolve call retains Source namespace and
checkpoint identity. Resource admission remains local-only and needs no partial
asynchronous opener protocol.

The pinned pgx stdlib has a no-op reset hook by default, which is unsafe for
shared sessions. The factory installs `pgxstdlib.OptionResetSession`. After
stdlib has established that the connection is outside a transaction, the hook:

1. executes `DISCARD ALL` through the low-level connection, clearing GUCs,
   `search_path`, temporary objects, LISTEN state, session advisory locks and
   server prepared statements;
2. calls `DeallocateAll` to synchronize pgx's client statement and description
   caches with the server;
3. reapplies the declared runtime parameters in stable key order with
   parameterized `set_config` calls.

Any reset or baseline-restoration failure returns `driver.ErrBadConn`, so
`database/sql` discards that physical connection instead of reusing uncertain
state. Reset driver details are sanitized like other connection errors.

`TestConnection` always opens, pings and closes an independent pool. It must
prove a fresh login and cannot succeed because a shared session is alive.
`processors/lookup-enrich` keeps its current per-instance PostgreSQL connection
and is outside this first slice.

### 2. Exact sharing identity

An entry is keyed by:

```text
tenant ID
Connection ID
Connection runtime revision
```

The Resource Store has already verified the declared driver and pinned the
resolved configuration for that revision. Every semantic parameter or secret
change creates a new runtime revision. The resolved DSN and credential bytes
are never persisted, logged, exported, used as labels or used as cache keys.

### 3. Bounded cache without a new queue

The default limits are:

| Limit | Default |
| --- | ---: |
| cached PostgreSQL runtimes | 64 |
| maximum physical connections per active SQL handle | 2 |
| idle physical connections per runtime | 1 |
| physical connection idle timeout | 1 minute |
| runtime close deadline | 5 seconds |

The factory is local and cheap, so entry creation is serialized under the
manager lock. There is no opener singleflight state, waiter queue, waiter limit,
background reaper or new scheduler.

Each entry records the pool, reference count, last release sequence and one of:

```text
ready -> draining -> removed
                  \-> close-uncertain
```

At capacity the manager closes the least-recently-released ready entry with
zero references. If every entry is referenced, or the selected runtime close
fails or times out, acquisition returns a stable capacity error.

One fixed two-connection pool for every user of a Connection would regress
valid DAGs: cursor Sources retain dedicated connections and could starve a Sink.
The PostgreSQL runtime therefore tracks active SQL handles and sets
`MaxOpenConns` to two per active handle, with a minimum of two, while keeping one
idle connection for the shared runtime. Capacity grows only with already
admitted handles and never exceeds the previous per-component allowance. This
preserves two-Source-plus-Sink and overlapping-execution behavior while still
collapsing idle authenticated sessions. Existing execution, node/resource and
independent-operation admission bounds the handle count.

### 4. Handle and component lifetime

A PostgreSQL component holds a domain handle containing the concrete pool and
its runtime lease. Statements, rows, transactions and dedicated `*sql.Conn`
values close before the handle releases its runtime reference. Component
`Close` releases the handle exactly once and does not close the shared pool.
The existing ephemeral path continues to close the pool it owns.

The resource `Lease` records component handles acquired through its component
context. If `Lease.Finish` finds an active handle, it immediately returns the
existing `component.ErrCleanupUncertain` and keeps the Lease registered; it does
not add another wait or condition variable. After all SQL objects close, handle
release deterministically returns its SQL capacity and decrements the manager
reference under the manager lock, then removes the handle from the owning
resource Lease. This local reference update cannot fail; only closing a
zero-reference runtime can fail or time out. `Lease.Done`, Connection mutation
and shutdown cannot pass an active-handle boundary.

### 5. Connection mutation

A semantic Connection change keeps the existing order:

1. establish the Connection change barrier and reject new dependent admission;
2. cancel admitted execution and independent-operation leases;
3. wait for their existing `Lease.Done` signals;
4. drain and close the old runtime revision;
5. only after confirmed close, commit new ciphertext, metadata, runtime revision
   and version;
6. reopen admission.

If runtime close is unconfirmed, old metadata remains authoritative and the
barrier remains closed in this process. If the later metadata commit fails, a
subsequent use may open the still-authoritative old revision. No business
operation is replayed automatically.

Display-only changes and no-ops do not rotate the runtime revision. Every
runtime-revision change invalidates the old entry.

### 6. One-shot close and shutdown

`postgresRuntime.Close` starts `(*sql.DB).Close` once. All callers wait for the
same completion channel or their own context. A caller timeout does not call
`DB.Close` again; the original close continues. Its final error is sticky. A
completed successful close removes the entry; a timed-out or failed close keeps
the entry unavailable and marked `close-uncertain`.

`Store.Shutdown(ctx)` reuses existing ownership. Under the Store lock it marks
the Store stopping, rejects new `Acquire` and `Apply` calls, snapshots and
cancels current leases, and snapshots the existing Connection change barriers.
An already-started `Apply` rechecks stopping before runtime invalidation or
metadata commit and closes its barrier completion signal on return. Shutdown
waits for both the current `Lease.Done` signals and those barrier completions
before closing the manager; it does not introduce another operation registry.

If the cleanup context expires while an admitted lease is still active,
shutdown returns a joined cleanup error and leaves runtime entries owned and
unavailable until process exit. A zero-reference runtime close failure has the
same ownership result. Shutdown never closes a pool under a live handle.

`Store.Close` remains the compatibility cleanup for tests and direct owners. It
idempotently attempts the same shutdown with the fixed runtime close deadline,
and closes SQLite only when the Store owns that database and runtime cleanup is
confirmed. A borrowed Store never closes its borrowed database.

Normal process shutdown uses separate bounded contexts:

1. stop HTTP acceptance and wait for the server;
2. cancel normal work;
3. call `Store.Shutdown` with a fresh resource-cleanup context;
4. close the shared SQLite/execution owner only if server shutdown and
   `Store.Shutdown` both succeed.

If server or resource cleanup is uncertain, the existing fatal process-exit
path skips the deferred owner close and lets process termination release the
remaining resources. It does not close SQLite while a live lease may still use
it.

Cleanup errors are joined and do not rewrite target commit, source ACK,
checkpoint or recovery facts.

### 7. Evidence

Shared SQL instances report exactly
`connection_runtime_handle_active=1` while their handle is held and `0` after
release, using concurrency-safe state. They omit the five physical pool counters
because those sessions are not owned by one node. Ephemeral instances retain
the existing five pool statistics. This slice adds no new OpenTelemetry metric
family. Package tests may inspect manager counters, and real PostgreSQL
acceptance uses `pg_stat_activity` and backend identities to prove reuse,
rotation, reset and shutdown.

## Consequences

- Short PostgreSQL operations can reuse authenticated sessions within one
  tenant and immutable Connection revision.
- Generic scheduling, the public SDK and external plugin SPI do not change.
- The Resource Store gains bounded runtime state and must finish it before
  relinquishing local state ownership.
- Non-PostgreSQL drivers and PostgreSQL Lookup remain per-instance.
- There is no runtime-class platform, acquisition queue, background reaper or
  new telemetry subsystem in this slice.

## Rejected alternatives

- **Package-global DSN cache:** exposes credential-bearing identity and bypasses
  tenant/revision/change ownership.
- **Cache in the DAG Runtime:** teaches generic scheduling about databases and
  misses independent Connection operations.
- **Pool per pipeline:** duplicates one Connection across pipeline revisions.
- **Share every SQL driver immediately:** assumes cleanup and session reset
  behavior that has not been verified.
- **General runtime classes and waiter queues:** solve no first-slice problem
  once factory construction is local-only.

## Approval and implementation

The project owner approved this decision and its implementation plan on
2026-10-02 after the overdesign and correctness review. Implementation must stay
within this accepted scope.

## References

- [ADR-017](017-builtin-typed-data-integration.md)
- [Builtin Connection and SQL design](../db-connectors-design.md)
