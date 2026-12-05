<h1 align="center">ngx-urlik — URL Is King</h1>

<p align="center">
  <img src="docs/banner.gif" alt="A howling mouse with the Angular logo on its body" width="240">
</p>

<p align="center">
  <em>Type-safe URL parameters and navigation for Angular Router. Read parameters as signals and bind Reactive or Signal Forms to query parameters.</em>
</p>

Declare a route's path and query parameters once with codecs:

```ts
// app-router.ts
import { defineAppRouter, numberCodec, queryParam, stringCodec } from 'ngx-urlik';

enum RouteNames {
  STUDIO = 'STUDIO',
}

export const { AppRouter, provideAppRouter } = defineAppRouter(RouteNames, {
  routes: [
    {
      path: 'studios/:studioId',
      routeName: RouteNames.STUDIO,
      pathParams: { studioId: numberCodec() },
      queryParams: {
        search: queryParam({ codec: stringCodec(), defaultValue: '' }),
        minRating: queryParam({ codec: numberCodec(), defaultValue: 0 }),
      },
      loadComponent: () => import('./studio-page').then((m) => m.StudioPage),
    },
  ],
});
```

Read those typed parameters in the feature page and bind a form directly to the query:

```ts
// studio-page.ts
import { httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { createQueryParamsFormGroup } from 'ngx-urlik/forms';
import { AppRouter } from './app-router';
import { Movie } from './movie';

@Component({
  imports: [ReactiveFormsModule],
  template: `
    <form [formGroup]="filters">
      <input [formControl]="filters.controls.search" />
      <input [formControl]="filters.controls.minRating" type="number" />
    </form>

    @for (movie of movies.value(); track movie.id) {
      <p>{{ movie.title }}</p>
    }
  `,
})
export class StudioPage {
  readonly #studioRoute = inject(AppRouter).routes.STUDIO;

  readonly filters = createQueryParamsFormGroup(this.#studioRoute, {
    debounce: { search: 300 },
  }).form;

  readonly movies = httpResource<Movie[]>(
    () => {
      const { path, query } = this.#studioRoute.params();
      return { url: `/api/studios/${path.studioId}/movies`, params: query };
    },
    { defaultValue: [] },
  );
}
```

---

## Why the URL is king

Storing view state in the URL unlocks browser features you otherwise have to rebuild by hand:

- **Reloading preserves state.** Filters, sorting, pagination, and active tabs survive a refresh.
- **Every view is a link.** Users can bookmark a filtered list or paste it into chat and land on the exact same page.
- **History navigation works natively.** Pressing Back returns to the previous view with its form inputs and data intact.

Plain Angular Router makes this painful because it treats the URL as untyped text. `ActivatedRoute` returns every path and query parameter as `string | null`, so each page parses its own numbers and invents its own fallbacks. `Router.navigate()` and `routerLink` accept arbitrary string arrays, so renaming a route or changing a parameter type compiles cleanly and breaks at runtime. Angular also ships no API to sync form controls with query parameters.

**ngx-urlik** puts one typed contract between the URL and your app:

- **One declaration.** You declare each route's path and query parameters with codecs inside `defineAppRouter()`. TypeScript infers every parameter type from that literal tree, with no manual type annotations or codegen.
- **Typed reads and writes.** Components read typed signals, guards read typed snapshots, and every link, patch, and form binding serializes through the exact same codecs.
- **Standard Angular Router underneath.** `provideAppRouter()` calls `provideRouter()`, so guards, resolvers, `routerLink`, `routerLinkActive`, and server rendering work unchanged.

## Try the live demo

Open **[TasteTrack](https://tsopeh.github.io/ngx-urlik)** to try `ngx-urlik` in the browser, or run `npm ci && npm start` locally. The demo app includes its own inspector panel—built solely on `ngx-urlik`'s public APIs (`params()`, `escapeHatch.events`, and `diagnostics`)—so you can trigger common use cases and watch active routes, decoded parameters, reference stability, debounced form writes, guard declines, and codec warnings in real time. See [TasteTrack demo](#tastetrack-demo) for what each page demonstrates.

## Install

```sh
npm install ngx-urlik
```

Provide the router in your app config wherever you call `provideRouter()`:

```ts
// main.ts
bootstrapApplication(App, {
  providers: [
    provideAppRouter(
      // Optional: pass any Angular router feature, such as anchor scrolling
      withInMemoryScrolling({ anchorScrolling: 'enabled' }),
    ),
  ],
});
```

## Declare routes and codecs

Every route in `defineAppRouter()` is a standard Angular `Route` with three optional fields:

| Field         | Purpose                                                                                |
| ------------- | -------------------------------------------------------------------------------------- |
| `routeName`   | Registers the route on `AppRouter.routes` under the matching enum member               |
| `pathParams`  | Assigns a codec to a `:placeholder` in `path`; unlisted placeholders parse as strings  |
| `queryParams` | Declares query parameters with `queryParam()`; child routes inherit and can write them |

Leave `RouteNames` unexported in the router file so IDE **Go to Definition**, **Find References**, and **Rename** jump straight between components and route definitions.

Write every route inline as literals inside the single `defineAppRouter()` call so TypeScript can infer every route's parameters. Passing or spreading an array typed as Angular's `Routes` compiles, but strips compile-time checks for those entries.

### Nested routes and path matching

```ts
{
  path: 'shows/:showId',
  routeName: RouteNames.SHOW,
  component: ShowLayout,
  children: [
    { path: '', routeName: RouteNames.SHOW_OVERVIEW, component: ShowOverview },
    {
      path: 'seasons/:season',
      routeName: RouteNames.SEASON,
      pathParams: { season: numberCodec() },
      loadComponent: () => import('./season-page').then((m) => m.SeasonPage),
    },
  ],
}
```

`AppRouter.routes` is flat: `routes.SEASON.params().path` contains both `showId` and `season`. Because parent and child parameters share one object, a parameter name can appear only once along a route chain. A path parameter and a query parameter may still share a name because you read them from separate properties.

Path codecs also act as matchers. `/shows/tv_1/seasons/abc` fails `numberCodec()` before `canMatch` guards run, so Angular falls through to the next route.

### Lazy loading

Lazy-load pages with `loadComponent`. Named routes and their ancestors can't use `loadChildren` because `routerLink` needs every named route's path and codecs in the main bundle to build URLs before a feature loads. Move feature-level `providers` onto the parent route; Angular instantiates them on the first visit. Never call `Router.resetConfig()` after `defineAppRouter()` runs.

### Codecs

A codec is an object with `serialize(value)` and `deserialize(raw)`. It returns `null` when conversion fails, and the library treats `undefined` the same way. Because `null` and `undefined` signal failure, a codec's value type can't include them.

When a codec returns `null`, a query parameter is omitted from links with a warning or reads as its default. A path parameter throws when building a link, or causes Angular to skip the route before `canMatch`. The same codec works in paths, query parameters, and lists.

| Codec                        | Values accepted                                                               |
| ---------------------------- | ----------------------------------------------------------------------------- |
| `stringCodec()`              | Any string, including `''`                                                    |
| `numberCodec()`              | Any number except `NaN`, such as `4.5`, `-3`, or `Infinity`                   |
| `booleanCodec()`             | `true` or `false`                                                             |
| `enumCodec(values)`          | Array, record, or string/numeric/mixed enum; `Status.Archived = 1` writes `1` |
| `listCodec(item, separator)` | Items joined by a single-character `separator` other than `\`, such as `,`    |

A few codec rules to know:

- **`enumCodec()`** skips TypeScript's numeric reverse-mapping keys. It throws at creation if a value isn't a string or finite number, or if two values write the same text like `1` and `'1'`. For plain records with numeric keys such as `{ '1': 'one', one: 1 }`, pass an array of values instead.
- **`listCodec()`** writes an empty list as `?tags=`, distinguishing "selected none" from a missing key. It backslash-escapes separators and backslashes inside items (`['red, green', 'blue']` writes `red\, green,blue`), rejects empty items like `['']`, and throws at creation if `separator` isn't one character other than `\`.
- **Path segments** can't serialize to `''`, `.`, or `..`.
- **Repeated query keys** use last-one-wins: `?minRating=1&minRating=4.5` parses as `4.5`. The property name in `queryParams` is always the URL key.

Write a custom codec whenever a parameter has its own wire format:

```ts
const pagingCodec = {
  serialize: ({ page, size }: { readonly page: number; readonly size: number }) => `${page},${size}`,
  deserialize: (raw: string) => {
    const match = /^(\d+),(\d+)$/.exec(raw);
    return match ? { page: Number(match[1]), size: Number(match[2]) } : null;
  },
};

// In queryParams:
paging: queryParam({ codec: pagingCodec }),
```

Every custom codec has three rules:

- Return one canonical string per value, because the library compares serialized text to detect changes.
- Round-trip losslessly so `deserialize(serialize(value))` equals `value`.
- Stay pure and never call `inject()`, because codecs often run outside injection contexts.

### Defaults and required query parameters

Every declared query parameter is always present in `params().query`:

- **With `defaultValue`**: missing or unparseable query parameters return the default. Writing a value whose serialized text matches the default removes the key from the URL. A defaulted parameter doesn't accept `null`; pass the default value to clear it.
- **Without `defaultValue`**: missing or unparseable query parameters return `null`. Pass `null` to remove the key from the URL.
- **`required: true`**: TypeScript requires the parameter whenever you call `createUrlTree()` or `navigate()`. A manually edited URL can still omit it.
- **Dynamic fallbacks**: `defaultValue` must be a static value so `/studios/7` renders identically for every user. For a service-backed fallback such as a user's locale, omit `defaultValue` and resolve it in `computed(() => studioRoute.params().query.locale ?? settings.locale())`.

## Read the URL

### Active route signals (`params` and `ifActive`)

Every named route exposes a `params` signal returning `{ path, query }`.

- **Stable references.** Each parameter returns a new reference only when its URL text changes. Going from `?sort=title&minRating=1` to `?sort=title&minRating=4` preserves the exact `sort` object (`===`), so `computed()` expressions reading only `sort` don't rerun. Treat returned objects as read-only.
- **Active routes only.** Calling `params()` on an inactive route throws. Inside a component constructor, call `params()` directly rather than reading a pre-cached `computed()`, which returns the previous URL until `NavigationEnd`.

When one component renders on multiple routes, check `ifActive()` first and read through the route it returns:

```ts
const { MOVIE, EPISODE } = inject(AppRouter).routes;

const request = computed(() => {
  const episodeRoute = EPISODE.ifActive();
  if (episodeRoute) {
    return { episode: episodeRoute.params().path.episodeId };
  }
  return { movie: MOVIE.params().path.movieId };
});
```

`ifActive()` returns the route while it or any child route is active, and `null` otherwise. On a `**` fallback or any unnamed route, every route's `ifActive()` returns `null`. Check nested routes deepest first.

Pass `{ path, query }` to match parameter values too, which works well for saved searches or sidebar shortcuts:

```html
@for (saved of savedSearches; track saved.name) {
<a
  [routerLink]="studioRoute.createUrlTree(saved.values)"
  [class.current]="studioRoute.ifActive(saved.values)"
>
  {{ saved.name }}
</a>
}
```

How `ifActive(values)` matches and tracks signals:

- Only passed parameters count. An omitted parameter matches any value, so a link and `ifActive()` can disagree on an omitted query parameter: the link writes its default, while the check accepts any value.
- A default is matched like any other value, so `{ search: '' }` matches only an empty search. Undeclared query keys are ignored.
- Values compare by serialized URL text, so lists match item by item and old links that explicitly include a default still match. A value that fails to serialize never matches and emits a warning.
- `ifActive()` reads signals, so templates and `computed()` track it. Without values, a `computed()` reruns only when active status changes. With values, it also reads `params()` and reruns on any path or query change. Wrap it in `computed(() => studioRoute.ifActive())` when passing it to an API that expects a `Signal` object, such as `toObservable()`.

### Guards and resolvers (`paramsSnapshot`)

Guards and resolvers run before the URL commits, so `params()` still returns the page the user is leaving. Read the destination from Angular's snapshot instead:

```ts
export const seasonResolver: ResolveFn<Season> = (route) => {
  const appRouter = inject(AppRouter);
  const { path } = appRouter.paramsSnapshot(appRouter.routes.SEASON, route);
  return inject(SeasonApi).load(path.showId, path.season);
};
```

Any snapshot from the same navigation works, so a child guard can read its parent's parameters. `paramsSnapshot()` throws if the route isn't in the snapshot.

### Read on any page (`globalParams`)

Services that track a workspace ID or campaign tag across every page can read parameters without tying themselves to one named route:

```ts
const current = appRouter.globalParams({
  path: { workspaceId: stringCodec() },
  query: { source: queryParam({ codec: stringCodec() }) },
});
// On /w/acme/reports?source=newsletter -> { path: { workspaceId: 'acme' }, query: { source: 'newsletter' } }
// On /settings                         -> { path: { workspaceId: null }, query: { source: null } }
```

`globalParams()` reads each path parameter from whichever active route owns that placeholder, named or not, and returns `null` when it's absent or undecodable. Query parameters work as on routes except `required` has no effect. Before the first navigation finishes, `globalParams()` reads the current snapshot. It never throws, requires no cleanup, and works outside an injection context. Use `globalParamsSnapshot(definitions, route)` inside guards or resolvers. Warnings from either function report `'globalParams'` or `'globalParamsSnapshot'` as `route`.

`ngx-urlik` doesn't persist parameters across visits itself, but your app can save them with `globalParams()`. Under SSR, guard `localStorage` with a browser check:

```ts
const current = appRouter.globalParams({ path: { workspaceId: stringCodec() } });
effect(() => {
  const { workspaceId } = current().path;
  if (workspaceId) {
    localStorage.setItem('lastWorkspace', workspaceId);
  }
});
```

Omit `defaultValue` on remembered query parameters so the URL distinguishes an explicit choice from a blank visit, and resolve the fallback in `computed(() => studioRoute.params().query.view ?? saved.view() ?? 'grid')`. Restore a remembered path parameter in a redirect:

```ts
{
  path: '',
  pathMatch: 'full',
  redirectTo: (): UrlTree => {
    const { routes } = inject(AppRouter);
    const last = localStorage.getItem('lastWorkspace');
    return last
      ? routes.REPORTS.createUrlTree({ path: { workspaceId: last } })
      : routes.WORKSPACES.createUrlTree();
  },
}
```

Annotate `redirectTo` with `: UrlTree` so TypeScript can break the circular reference back to `AppRouter`.

### Read all active named routes (`activeRoutes`)

`appRouter.activeRoutes` is a `Signal<readonly ActiveRoute[]>` on `AppRouter`. Calling `appRouter.activeRoutes()` returns an array with one `ActiveRoute` object for each route with a `routeName` active in Angular's primary outlet, ordered from parent to child, so `at(-1)` is the deepest active named route.

```ts
// On /studios/7?minRating=4&utm_source=newsletter
// where STUDIO declares search (default '') and minRating (default 0):
appRouter.activeRoutes();
// [
//   {
//     name: 'STUDIO',
//     route: appRouter.routes.STUDIO,
//     params: { path: { studioId: 7 }, query: { search: '', minRating: 4 } },
//     urlWithDefaults: UrlTree, // `${urlWithDefaults}` is '/studios/7?search=&minRating=4'
//   },
// ]
```

Each `ActiveRoute` object has four properties:

- `name`: the route's key in `AppRouter.routes`, such as `'STUDIO'`.
- `route`: the route object at `AppRouter.routes[name]`.
- `params`: the `{ path, query }` object `route.params()` returns, including parameters from parent routes. Its values are typed as `Record<string, unknown>`, so code that knows its route reads `route.ifActive()` and `route.params()` for full types.
- `urlWithDefaults`: an Angular `UrlTree` built from `params` like `createUrlTree()`, except that query parameters equal to their `defaultValue` are written into the tree instead of omitted. `${urlWithDefaults}` produces `'/studios/7?search=&minRating=4'` through Angular's default `UrlTree.toString()`, and `urlWithDefaults.queryParams` is `{ search: '', minRating: '4' }`.

Use `appRouter.activeRoutes()` in cross-cutting code that doesn't know which route is active, such as analytics, breadcrumbs, or logging:

```ts
effect(() => {
  const deepestRoute = appRouter.activeRoutes().at(-1);
  if (deepestRoute) {
    analytics.track(deepestRoute.name, `${deepestRoute.urlWithDefaults}`);
    // 'STUDIO', '/studios/7?search=&minRating=4'
  }
});
```

How `appRouter.activeRoutes()` behaves:

- **Declared values only.** `urlWithDefaults` writes the path segments and declared query parameters of the route and its parents in declaration order, so identical values always serialize to the same string regardless of address-bar order. It omits undeclared keys like `utm_source`, the fragment, `null` query parameters, and values whose codec fails (which report `PARAM_SERIALIZE_FAILED`).
- **Custom `UrlSerializer`.** `${urlWithDefaults}` calls `UrlTree.toString()`. If your app provides a custom `UrlSerializer`, serialize the tree with `appRouter.escapeHatch.serializeUrl(deepestRoute.urlWithDefaults)` instead.
- **Named routes only.** Unnamed routes don't appear in the array, so `appRouter.activeRoutes()` returns `[]` when the URL matches no named route. Read parameters on unnamed routes with `appRouter.globalParams()`.
- **Reference stability and timing.** `appRouter.activeRoutes()` returns the same array until an active named route or one of its `params()` values changes, and unchanged parent entries reuse their previous `ActiveRoute` objects, so an `effect()` runs once per change. Reading `appRouter.activeRoutes()` in a `NavigationEnd` listener or a newly activated component's constructor already returns the new URL's entries.
- **No snapshot variant.** Guards and resolvers know their route and read it with `appRouter.paramsSnapshot()`, or read any route with `appRouter.globalParamsSnapshot()`.

## Navigate and update query parameters

### Build links and navigate (`createUrlTree` and `navigate`)

```ts
const seasonRoute = inject(AppRouter).routes.SEASON;

const link = seasonRoute.createUrlTree({
  path: { showId: 'tv_1', season: 2 },
  fragment: 'episodes',
});
await seasonRoute.navigate({ path: { showId: 'tv_1', season: 2 } }, { replaceUrl: true });
```

- **Explicit and absolute.** A link contains only the path parameters, query parameters, and `fragment` you pass. It ignores Angular's `defaultQueryParamsHandling` and never inherits the current query automatically. Parent query parameters come first in declaration order, and `undefined` query values are omitted. To preserve the current query parameters, spread them in: `{ path: { studioId: 7 }, query: { ...studioRoute.params().query, minRating: 4 } }`.
- **Options.** `navigate()` takes the parameters first and Angular's `navigateByUrl()` options second: `replaceUrl`, `state`, and `skipLocationChange`. Passing `browserUrl` is a compile error because it could put a URL in the address bar that the typed route didn't build. Link-building options like `queryParamsHandling` and `relativeTo` don't exist here. Pass `{}` first when a route has no required parameters, as in `homeRoute.navigate({}, { replaceUrl: true })`.
- **Invalid values.** An unserializable query value is omitted with a warning. An unserializable path value—`null`, `''`, `.`, `..`, or a codec error—throws in `createUrlTree()` and rejects in `navigate()`. Validate IDs from untrusted data before building links.
- **In-page fragments.** For section links on the current page, use Angular's `<a [routerLink]="[]" fragment="credits" queryParamsHandling="preserve">`. With `withInMemoryScrolling({ anchorScrolling: 'enabled' })`, Angular scrolls at `NavigationEnd`, before asynchronously loaded sections render. To read the fragment once, call `appRouter.escapeHatch.parseUrl(appRouter.escapeHatch.url).fragment`; this value isn't a signal.

### Update query parameters (`patchQuery`)

`patchQuery()` updates only the query parameters you pass and leaves every other query key, the path, and the fragment untouched. Undeclared keys, child keys, and keys passed as `undefined` stay unchanged. Passing an unserializable value removes the key from the URL with a warning. `patchQuery()` accepts the same options as `navigate()`: `replaceUrl`, `state`, and `skipLocationChange`.

```ts
// On /studios/7?sort=new&search=oak&minRating=4
await studioRoute.patchQuery({ search: 'elm', minRating: 0 });
// -> /studios/7?sort=new&search=elm  (minRating removed because 0 is its default)
```

- **Merges concurrent patches.** Calling `patchQuery({ search: 'elm' })` followed immediately by `patchQuery({ minRating: 4.5 })` cancels the first navigation and runs one combined navigation. The later patch wins on shared keys, and the combined navigation uses the later patch's options, except that a later patch without `state` copies the running patch's `state`. The first patch's promise resolves with the second navigation's result, so a guard decline resolves both to `false`. If either patch adds a history entry, the combined navigation preserves it. A patch ending at the same URL as a running patch resolves with that running patch's promise without changing its options. A no-op patch resolves `true` without navigating.
- **Copies `history.state`.** Angular Router builds each navigation's `history.state` only from `options.state`, so omitting `state` on a query write wipes custom keys. When `patchQuery()` receives no `options.state`, it reads the current history entry with `Location.getState()`, removes Angular's router keys, and passes the remaining keys to Angular's navigation on both replaced (`replaceUrl: true`) and pushed (`replaceUrl: false`) entries. State from `navigate(..., { state })`, state written directly to the entry with `Location.replaceState()`, and state restored by Back or a reload all survive query and form writes. After navigating to `/b` with `{ state: { backUrl: '/a' } }`, `history.state.backUrl` still reads `'/a'` after any number of query or form writes on `/b`. Pass `{ state: { ... } }` to replace the user keys, or `{ state: {} }` to clear them when the patch navigates.
- **Yields to user navigation.** If a link click, `navigate()`, or Back is already running, `patchQuery()` resolves `false` instead of cancelling where the user chose to go. That way a debounced form write firing mid-navigation never traps the user on the old page.

| Outcome                                                           | Returned promise |
| ----------------------------------------------------------------- | ---------------- |
| Navigation succeeded, or the URL already matched                  | Resolves `true`  |
| A guard declined the navigation                                   | Resolves `false` |
| A link click, `navigate()`, or Back was running or interrupted it | Resolves `false` |
| The route wasn't active, or Angular threw                         | Rejects          |

## Bind forms to query parameters

Import form helpers from `ngx-urlik/forms`. Both Reactive Forms and Signal Forms sync flat query parameter fields two ways with the URL:

```ts
// Reactive Forms
import { createQueryParamsFormGroup } from 'ngx-urlik/forms';
const { form, write } = createQueryParamsFormGroup(studioRoute, { debounce: { search: 300 } });

// Signal Forms
import { debounce } from '@angular/forms/signals';
import { createQueryParamsSignalForm } from 'ngx-urlik/forms';
const { model, form, write } = createQueryParamsSignalForm(studioRoute, {
  schema: (fields) => debounce(fields.search, 300),
});
```

`createQueryParamsFormGroup()` builds a flat `FormGroup` with one non-nullable `FormControl` per query parameter and no validators. Nested groups and `FormArray` aren't supported; list parameters use array-valued controls. Each control resets to its parameter's default or `null`, so `form.reset()` clears every filter.

To bring your own form, such as a Reactive `FormGroup` with validators or a Signal Form you constructed yourself, call `bindQueryParamsToFormGroup(route, form, options)` or `bindQueryParamsToSignalForm(route, form, options)`. A Reactive group you build yourself resets to the values its controls were created with.

Create every binding inside an injection context while its route is active. Destroying the injection context cancels pending debounce timers and drops unwritten edits, while any navigation already started still runs. If the route becomes inactive while the binding is still alive, the binding leaves form values unchanged and reports the next edit as an error.

### How the draft model works

The form stores **draft** edits until the binding writes them via `patchQuery()`:

- Each write replaces the current history entry by default (`replaceUrl: true`) so typing doesn't pollute Back.
- Batch updates like `form.patchValue({ search: 'elm', minRating: 0 })` trigger one navigation, not two.
- Every write includes every field whose draft currently differs from its query parameter. If a link click cancels one write, the next write includes what the user typed.
- URL changes update only the field whose query parameter changed. Changing `minRating` won't wipe a half-typed `search`, and URL sync never marks controls touched or dirty.
- After a write succeeds, any field whose value differs from the URL—while its model and draft still match what was written—syncs back to the URL's value. This covers keys modified or set to `undefined` in `beforeWrite`, unserializable values, and defaulted fields cleared to `null`. Clearing a defaulted number input restores the default once the write or its debounce finishes.
- Values write verbatim as typed; trim strings where you build API requests.

| Option           | Default    | Purpose                                                                                 |
| ---------------- | ---------- | --------------------------------------------------------------------------------------- |
| `replaceUrl`     | `true`     | Whether writes replace the current history entry                                        |
| `writeOn`        | `'change'` | `'change'` writes each valid edit; `'submit'` writes all edits on submit without errors |
| `debounce`       | none       | Reactive Forms only: per-field delay in ms after the last keystroke                     |
| `schema`         | none       | Signal Forms only: Angular validators and `debounce()` rules                            |
| `beforeWrite`    | none       | `(patch, draft) => nextPatch` modifies a patch right before navigation                  |
| `onWriteFailure` | none       | Called with `{ kind: 'declined' }` or `{ kind: 'error', error }` when a write fails     |

### Common form patterns

**Debounce typing.** Only user typing waits for `debounce`. Programmatic updates like `patchValue()` or `model.update()`, as well as form submission, write immediately. Pressing Back while a debounced edit is waiting updates the input to the URL's value and cancels the pending edit. Navigations changing only other parameters don't cancel the wait.

**Validate before writing.** Each field checks its own validators, including async validators that write once they pass, so an invalid `search` doesn't block writing `minRating`:

```ts
createQueryParamsSignalForm(studioRoute, { schema: (fields) => minLength(fields.search, 3) });
```

Clearing the box still writes `''` because Angular's length validators accept empty strings. While a field is invalid, URL changes to that parameter don't overwrite the user's input until the user edits it or the form is destroyed.

**Write only on submit.** Pass `writeOn: 'submit'` to let the form react locally while deferring navigation, including programmatic updates, until submission. If a field's query parameter changes from the URL first, such as via Back, the binding updates that field and drops its pending edit while preserving other edits.

Angular reports `FormSubmittedEvent` only to the root `<form [formGroup]>`, so bind that root group. If you bind a nested group instead, call `write()` from `(ngSubmit)`. `createQueryParamsSignalForm()` wires `write()` into the form's submit action automatically for `<form [formRoot]>` and Angular's `submit()`. For a custom Signal Form, wire it manually:

```ts
// Custom Signal Form: wire write() into submission.action
readonly filters = form(this.model, { submission: { action: () => this.binding.write() } });
readonly binding: QueryParamsBinding = bindQueryParamsToSignalForm(studioRoute, this.filters, {
  writeOn: 'submit',
});
```

All four binding functions return `write()` for programmatic submission. It flushes pending debounces, writes every valid field under `'change'`, writes nothing if the form has errors under `'submit'`, and resolves once the newest write settles. Pending async validators don't count as errors. Inside Angular's `submit()`, the Signal Form's submission options such as `ignoreValidators` decide whether errors block the write, and `write()` resolves as soon as the write starts so Angular won't ignore a second Enter press while a slow page loads. That also means `submitting()` resets immediately and doesn't indicate whether the URL write is still running.

**Reset dependent query parameters.** Put cross-field rules in `beforeWrite`, which runs right before navigation with only valid edited fields in `patch` and the full form state in `draft`:

```ts
createQueryParamsFormGroup(studioRoute, {
  debounce: { search: 300 },
  beforeWrite: (patch) => ('search' in patch ? { minRating: 0, ...patch } : patch),
});
```

Setting a key to `undefined` inside `beforeWrite` omits it from the write. Keys added by `beforeWrite` aren't drafts, so the binding syncs their fields from the URL after navigation. `beforeWrite` doesn't run for an edit that already matches the URL. If `beforeWrite` throws, the error goes to `ErrorHandler`, the URL doesn't change, and drafts remain.

**Show a remembered fallback.** A [remembered query parameter](#read-on-any-page-globalparams) has no `defaultValue`, so it reads as `null` when absent from the URL. Binding a `<select>` directly with `[formField]` or `[formControl]` displays its empty placeholder while the page renders the saved fallback. Instead, don't attach `[formField]` or `[formControl]` to that `<select>`: bind `[value]` to a `computed()` fallback and write user selections into the form:

```ts
readonly filters = createQueryParamsSignalForm(this.#studioRoute);
readonly view = computed(
  () => this.#studioRoute.params().query.view ?? this.#saved.view() ?? 'grid',
);

setView(view: View) {
  this.filters.model.update((query) => ({ ...query, view }));
}
```

```html
<select [value]="view()" (change)="setView($any($event.target).value)">
  <option value="grid">Grid</option>
  <option value="list">List</option>
</select>
```

On `/studios/7` with no `view` key in the URL, the form's `view` value stays `null` while `view()` resolves to `#saved.view() ?? 'grid'`, so the `<select>` displays the fallback without writing it to the URL when other fields change. Picking another option writes `?view=...` through the form, and picking the option already displayed fires no `change` event. With Reactive Forms, keep the same `view` computed and write with `form.controls.view.setValue(view)`. Because `view()` reads the URL rather than the draft, under `writeOn: 'submit'` `view()` updates only after the submit writes the URL.

**Handle declined or failed writes.** When a guard declines a write or navigation throws, the user's draft stays in the form and retries on the next write. Pass `onWriteFailure` to notify the user; without it, declines are silent and errors go to Angular's `ErrorHandler`. Selecting the already-active value doesn't write and is never a decline. A write cancelled by the form's own newer write isn't reported as a failure either.

<details>
<summary>Testing bound forms deterministically on a fake clock</summary>

Run debounced form tests under `vi.useFakeTimers()` and advance by the exact delay so tests never flake on loaded machines. Pass `{ emitModelToViewChange: false }` for Reactive Forms, or set `form.search().controlValue` for Signal Forms, to simulate typing instead of programmatic updates:

```ts
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const elapse = async (ms = 0) => {
  await vi.advanceTimersByTimeAsync(ms);
  TestBed.tick();
  await vi.advanceTimersByTimeAsync(0);
};

it('writes the search 300 ms after the last keystroke', async () => {
  const { form } = TestBed.runInInjectionContext(() =>
    createQueryParamsFormGroup(studioRoute, { debounce: { search: 300 } }),
  );

  form.controls.search.setValue('elm', { emitModelToViewChange: false });
  await elapse(299);
  expect(router.url).toBe('/studios/7');
  await elapse(1);
  expect(router.url).toBe('/studios/7?search=elm');
});
```

</details>

## Adopt incrementally, escape hatch, and diagnostics

### Adopt one feature at a time

You can migrate an existing Angular app, including lazy NgModules, step by step without breaking existing routes:

1. Wrap your existing `routes` in `defineAppRouter(RouteNames, { routes })` with an empty `enum RouteNames {}`, and swap `provideRouter(routes)` or `RouterModule.forRoot(routes)` for `provideAppRouter()`. Everything runs unchanged.
2. Convert one feature at a time: inline its routes in the router file, add `routeName` values, switch its pages to `loadComponent`, and move module providers onto the parent route. Unconverted features continue using `loadChildren`.
3. Update components to inject `AppRouter` instead of `ActivatedRoute` and `Router`. Both APIs read the same URL side by side.

### Working with Angular Router and the escape hatch

`provideAppRouter(...features)` passes every router feature straight to Angular's `provideRouter()`. Typed routes read ancestor parameters themselves, so any `paramsInheritanceStrategy` works, and route order still decides matching as in Angular. Server rendering works too: `params()` returns the requested URL's values.

For untyped URLs or relative navigation, inject `AppRouter` and use `appRouter.escapeHatch`. It exposes Angular's `createUrlTree`, `navigate`, `navigateByUrl`, `parseUrl`, `serializeUrl`, a Signal-returning `isActive(url, matchOptions?)`, and read-only `url`, `events`, `navigated`, `currentNavigation`, `lastSuccessfulNavigation`, and `componentInputBindingEnabled`. It omits `resetConfig()`, `config`, `routerState`, `initialNavigation()`, `setUpLocationChangeListener()`, `dispose()`, and the deprecated settable `onSameUrlNavigation` and `routeReuseStrategy`.

<details>
<summary>ESLint rule to flag direct Router and ActivatedRoute imports</summary>

```js
// eslint.config.js
export default [
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'warn',
        {
          paths: [
            {
              name: '@angular/router',
              importNames: ['ActivatedRoute', 'Router'],
              message:
                'Read and write the URL through AppRouter routes. Use AppRouter.escapeHatch for anything else.',
            },
          ],
        },
      ],
    },
  },
];
```

`RouterLink`, `RouterOutlet`, `ResolveFn`, and `ActivatedRouteSnapshot` remain allowed. When an import of `Router` or `ActivatedRoute` is intentional, add an `eslint-disable-next-line` comment stating the reason.

</details>

### Diagnostics and startup checks

When a codec fails to parse or serialize a query parameter, `ngx-urlik` falls back safely and emits a `PARAM_DESERIALIZE_FAILED` or `PARAM_SERIALIZE_FAILED` diagnostic:

```ts
{
  code: 'PARAM_DESERIALIZE_FAILED',
  route: 'STUDIO',
  parameter: 'minRating',
  operation: 'deserialize',
  message: '…',
}
```

If the codec threw, its error sits in `cause`. `route` names the route that declares the parameter, which may be a parent; an unnamed route appears by position, such as `routes[0].children[1]`. By default, `message` logs to `console.warn`. Pass `diagnostics: { warn }` to `defineAppRouter()` to inspect or forward the full object.

At startup, `defineAppRouter()` validates the entire route tree once and throws a single error listing every misconfiguration.

<details>
<summary>Full list of startup checks</summary>

- Empty or duplicate `routeName`, a `routeName` outside the enum, or an unused enum member.
- `routeName` on a redirect, wildcard (`**`), matcher, or named outlet.
- `loadChildren` on a named route or any route above one.
- A path on or above a named route that isn't a plain primary-outlet string, or contains empty segments or reserved characters (`: ? # ; ( )`).
- A `pathParams` key that doesn't match a `:placeholder` in `path`, or a value that isn't a codec.
- A `queryParams` entry not created with `queryParam()`, or `queryParams` on a branch with no named route.
- Duplicate path placeholder or query parameter names along a route and its ancestors.
- Non-object routes or non-array `children`.

</details>

### Extracting inferred types

When helper functions or services outside a component need a route's inferred types, extract them with `RoutesOf<typeof AppRouter>`, `PathParamsOf<Route>`, `QueryParamsOf<Route>`, `ParamsOf<Route>`, or `QueryPatchOf<Route>`:

```ts
type Routes = RoutesOf<typeof AppRouter>;
type StudioQuery = QueryParamsOf<Routes['STUDIO']>; // { search: string; minRating: number }
```

`ngx-urlik` also exports `ActiveRoute`, `RouteNode`, `TypedAppRouter`, `RouteDefinition`, `RouteDefinitions`, `UrlParamCodec`, `AppRouterDiagnostic`, `AppRouterDiagnosticCode`, and `AppRouterDiagnostics`. `ngx-urlik/forms` exports `QueryParamsBinding`, `QueryParamsFormControls`, `QueryWriteFailure`, and the binding option types.

### Not supported

| Limitation                                                          | Alternative                                                              |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Named routes on or under redirects, wildcards, matchers, or outlets | Use plain primary-outlet paths for named route chains                    |
| Splitting typed route arrays across files                           | Declare routes inline in one `defineAppRouter()` call                    |
| Named routes inside `loadChildren`                                  | Inline route definitions; lazy-load with `loadComponent`                 |
| Query property names that differ from URL keys                      | The property name is the URL key                                         |
| Built-in date or object codecs                                      | Write a custom codec                                                     |
| Writing global parameters or reading fragments as signals           | Write through a route; read fragments via `escapeHatch`                  |
| Typed relative navigation                                           | Use `appRouter.escapeHatch`                                              |
| Remembering values across visits                                    | Save and restore with [`globalParams()`](#read-on-any-page-globalparams) |
| An app-wide default for form `replaceUrl`                           | Pass `replaceUrl` to each binding, or wrap the binding in a function     |

## Coding agents

The package ships an agent skill at `node_modules/ngx-urlik/skills/ngx-urlik/SKILL.md`. Point your coding assistant to it in `AGENTS.md` or `CLAUDE.md`:

```md
This app uses ngx-urlik's `AppRouter` for routing. Before editing routes, links, guards, resolvers,
URL parameter reads or patches, query-bound forms, or `ActivatedRoute`/`Router` imports, read
`node_modules/ngx-urlik/skills/ngx-urlik/SKILL.md` and follow it.
```

In Claude Code, you can symlink it into `.claude/skills` so it always reads the installed version:

```sh
mkdir -p .claude/skills && ln -s ../../node_modules/ngx-urlik/skills/ngx-urlik .claude/skills/ngx-urlik
```

## TasteTrack demo

The [demo app](https://github.com/tsopeh/ngx-urlik/tree/master/projects/demo-app) is a movie and TV journal built with `ngx-urlik` ([live demo](https://tsopeh.github.io/ngx-urlik)). Change the movie genres, sort order, and page size, then reload: every filter survives because the URL owns it. Open _Brambleworth Manor_, season 2, episode 1: the URL reads `/tv/brambleworth-manor/s/2/e/1` while the app receives `tv_brambleworth-manor` through a custom codec.

| Page                      | Demonstrates                                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Movie & TV browsing       | Inherited parent query parameters, genre `listCodec`, sorting, pagination                                            |
| Show → season → episode   | Inherited path parameters, custom codecs                                                                             |
| Detail pages              | Shared component across routes (`ifActive`), section fragments                                                       |
| Library                   | Signal Forms validation, guard-declined writes, `onWriteFailure`                                                     |
| Viewing history           | Reactive Forms with debounced, validated search                                                                      |
| People & studios          | `writeOn: 'submit'` search form                                                                                      |
| Person page               | Direct `patchQuery()` updates from buttons without a form                                                            |
| Sidebar                   | `ifActive()` with query parameter matching                                                                           |
| Tab titles                | `paramsSnapshot()` in title resolvers                                                                                |
| Settings & demo inspector | Simulated latency, guard toggles, one-click use cases, `activeRoutes`, `escapeHatch.events`, `diagnostics: { warn }` |

## Develop

```sh
npm ci
npm run build          # library, then demo
npm test               # unit tests for both
npm run typecheck      # builds the library, then runs type tests and a 201-route app
npm run e2e            # Playwright tests against the demo
npm run release:check  # clean, format check, lint, build, all test suites, and pack dry-run
```

See [Design decisions](https://github.com/tsopeh/ngx-urlik/blob/master/docs/decisions.md) for trade-offs and [Reading the code](https://github.com/tsopeh/ngx-urlik/blob/master/docs/implementation.md) for a map of the implementation.

## Why the howling mouse

"URL Is King" shortens to _urlik_, which means "howl" in Serbian. The mouse comes from [this legendary video](https://www.youtube.com/watch?v=Bkq1PAyGuZY).

## License

[MIT](https://github.com/tsopeh/ngx-urlik/blob/master/LICENSE)
