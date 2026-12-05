---
name: ngx-urlik
description: ngx-urlik AppRouter workflow. Use when editing routes, links, guards, resolvers, URL parameter reads or patches, query-bound forms, or replacing ActivatedRoute or Router.
---

# ngx-urlik

Each route declares its path and query parameters once with **codecs** in `defineAppRouter()`. Code uses a **typed route** (`appRouter.routes.NAME`) to read parameters as signals, build checked links, apply query **patches**, and bind forms that store unwritten **draft** edits.

Read the matching section of `node_modules/ngx-urlik/README.md` before using an API for the first time in a task.

## 1. Declare the route

Reference: README “Declare routes and codecs”, “Adopt one feature at a time”.

- Declare every route inline as a literal inside the single `defineAppRouter()` call so TypeScript infers parameter types. Passing or spreading a `Routes`-typed array strips compile-time checks.
- Add each route name to the unexported `RouteNames` enum in the router file and set `routeName: RouteNames.NAME`. Access routes everywhere else through `appRouter.routes.NAME`.
- Assign codecs in `pathParams` and declare query parameters in `queryParams` with `queryParam()`. Assign optional query parameters a static `defaultValue`; resolve service-backed fallbacks (such as user locale) in `computed(() => route.params().query.locale ?? settings.locale())`.
- Write a custom codec for structured formats (such as date ranges) so pages read typed values directly.
- Lazy-load pages under named routes with `loadComponent` (use `loadComponent` instead of `loadChildren` on or above named routes) and place feature `providers` on the parent route.
- Annotate any `redirectTo` function that builds a typed link with `: UrlTree`.
- Edit routes inside `defineAppRouter()` only; the route table is fixed at startup.
- Convert existing apps one feature or page at a time: `ActivatedRoute` and `AppRouter` read the same URL side by side.

**Done when** every path and query parameter the feature uses has a codec on its route, and `grep -wE 'ActivatedRoute|Router'` on changed component files matches only imports marked with an `eslint-disable-next-line` comment stating the reason.

## 2. Read, link, and patch

Reference: README “Read the URL”, “Navigate and update query parameters”, “Working with Angular Router and the escape hatch”.

- **Naming**: suffix variables and class fields storing a typed route with `Route`, such as `studioRoute` or `episodeRoute`.
- **Page reads**: read `route.params()` inside `computed()` or a template. Inside a constructor, call `route.params()` directly because a cached `computed()` returns the previous URL until `NavigationEnd`.
- **Shared routes**: guard reads with `route.ifActive()` and read through the route it returns (check nested routes deepest first). Calling `params()` on an inactive route throws.
- **Shared query parameters**: declare them on the parent route and read or patch them through the parent.
- **Guards and resolvers**: read destination values with `appRouter.paramsSnapshot(appRouter.routes.NAME, route)`.
- **Code that doesn't know which route is active** (analytics, breadcrumbs, logging): read `appRouter.activeRoutes()`, which returns one `ActiveRoute` (`{ name, route, params, urlWithDefaults }`) per active named route in the primary outlet, parent first (`at(-1)` is deepest). `urlWithDefaults` is a `UrlTree` with every defaulted query parameter written out. When code knows its route, use `route.ifActive()` and `route.params()` for full types.
- **Cross-page reads and persistence**: use `appRouter.globalParams()` (or `globalParamsSnapshot()` in guards). Omit `defaultValue` on remembered query parameters so the URL distinguishes an explicit choice from a blank visit.
- **Links and navigation**: build links with `route.createUrlTree({ path, query })` or `route.navigate(...)`. Spread `...route.params().query` when preserving current query parameters, and validate untrusted IDs before passing path parameters because unserializable path values throw.
- **Query updates**: call `route.patchQuery(patch)` with only the changed keys; combine dependent resets in one call (such as `patchQuery({ search, minRating: 0 })`). Don't pass `state` just to keep the current `history.state`; a patch without `state` copies it.
- **Immutability**: copy objects or arrays returned by `params()` before mutating them because readers share references.
- **Untyped or relative URLs**: use `appRouter.escapeHatch`.

**Done when** every URL parameter read in changed files uses a typed route signal or snapshot, and every navigation or query update uses `createUrlTree()`, `navigate()`, `patchQuery()`, or `escapeHatch`.

## 3. Bind forms

Take this step only when an input edits a query parameter. Reference: README “Bind forms to query parameters”.

- Create bindings with `createQueryParamsSignalForm(route)` or `createQueryParamsFormGroup(route)`. For Reactive Forms with control validators, build the `FormGroup` and call `bindQueryParamsToFormGroup(route, form, options)`.
- Pick write timing by request cost: immediate (`writeOn: 'change'`) for in-memory filtering; debounced typing (`debounce()` schema rule in Signal Forms, `debounce` option in Reactive Forms) when changes fetch data; or `writeOn: 'submit'` for explicit submission.
- Gate invalid drafts (such as too-short searches) with field validators; bindings write a field only once its validators pass.
- Reset dependent query parameters in `beforeWrite` (for example `(patch) => ('search' in patch ? { minRating: 0, ...patch } : patch)`). Write user input verbatim to the URL and trim strings where you build API requests.
- Attach Reactive `writeOn: 'submit'` bindings to the root `<form [formGroup]>`. For a custom Signal Form, wire `submission: { action: () => this.binding.write() }` and type the binding as `QueryParamsBinding`.
- For a remembered query parameter with a saved fallback, don't attach `[formField]` or `[formControl]` to that input: bind `[value]` to `computed(() => route.params().query.x ?? saved() ?? fallback)` and write user selections into the form. Reference: README “Show a remembered fallback”.
- Pass `onWriteFailure` whenever the UI should react to guard-declined writes; without it, declines are silent.
- Await `write()` when code must wait for a draft to commit to the URL (a Signal Form's `submitting()` resets as soon as the write starts).
- Test debounced forms on Vitest's fake clock (`vi.useFakeTimers()`), advancing by the exact delay and simulating typing with `{ emitModelToViewChange: false }` (Reactive) or `form.field().controlValue` (Signal).

**Done when** every query-editing input runs through a bound form with appropriate timing, validation, and fake-clock tests where debounced.

## 4. Verify

Reference: README “Diagnostics and startup checks”, “Working with Angular Router and the escape hatch”.

**Done when** all checks pass:

- `RouteNames` appears only in the router file, and every `ActivatedRoute` or `Router` import in changed files carries an explaining `eslint-disable-next-line` comment.
- The app builds and boots cleanly past `defineAppRouter()` startup validation.
- App-built URLs emit zero `PARAM_DESERIALIZE_FAILED` or `PARAM_SERIALIZE_FAILED` warnings.
