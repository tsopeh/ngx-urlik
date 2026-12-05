import { Location } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CanActivateFn, NavigationEnd, NavigationStart, Router } from '@angular/router';
import { defineAppRouter } from './app-router';
import { numberCodec, queryParam, stringCodec } from './params';

@Component({ template: '' })
class Page {}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

function setup(guard: CanActivateFn = () => true) {
  const definition = defineAppRouter(
    { ROOT: RouteNames.ROOT, RESULTS: RouteNames.RESULTS, OTHER: RouteNames.OTHER },
    {
      routes: [
        {
          path: '',
          routeName: RouteNames.ROOT,
          queryParams: { locale: queryParam({ codec: stringCodec() }) },
          children: [
            {
              path: 'results',
              routeName: RouteNames.RESULTS,
              queryParams: { search: queryParam({ codec: stringCodec() }) },
              component: Page,
              canActivate: [guard],
              runGuardsAndResolvers: 'always' as const,
            },
            { path: 'other', routeName: RouteNames.OTHER, component: Page },
          ],
        },
      ],
    },
  );
  TestBed.configureTestingModule({ providers: [definition.provideAppRouter()] });
  return { appRouter: TestBed.inject(definition.AppRouter), router: TestBed.inject(Router) };
}

enum RouteNames {
  A = 'A',
  ABOUT = 'ABOUT',
  B = 'B',
  CATALOG = 'CATALOG',
  CHILD = 'CHILD',
  HOME = 'HOME',
  ITEM = 'ITEM',
  ITEMS = 'ITEMS',
  MOVIES = 'MOVIES',
  OTHER = 'OTHER',
  RESULTS = 'RESULTS',
  ROOT = 'ROOT',
  SEASONS = 'SEASONS',
}

describe('query writes', () => {
  it('patches declared fields in one navigation and keeps unrelated URL state', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results?locale=en&search=old&campaign=summer#section');
    const starts: string[] = [];
    router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        starts.push(event.url);
      }
    });

    expect(await appRouter.routes.RESULTS.patchQuery({ locale: 'fr', search: 'new' })).toBe(true);
    expect(starts).toEqual(['/results?locale=fr&search=new&campaign=summer#section']);
    await appRouter.routes.RESULTS.patchQuery({ search: undefined });
    expect(router.url).toContain('search=new');
    await appRouter.routes.RESULTS.patchQuery({ search: null });
    expect(router.url).toBe('/results?locale=fr&campaign=summer#section');
  });

  it('resolves true without navigating when the URL would stay the same', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results?search=elm');
    const starts: string[] = [];
    router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        starts.push(event.url);
      }
    });

    expect(await appRouter.routes.RESULTS.patchQuery({ search: 'elm' })).toBe(true);
    expect(await appRouter.routes.RESULTS.patchQuery({ locale: null })).toBe(true);
    expect(starts).toEqual([]);
  });

  it("doesn't change params() for a patch the URL already holds", async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results?search=elm');
    const resultsRoute = appRouter.routes.RESULTS;
    let runs = 0;
    const query = computed(() => {
      runs++;
      return resultsRoute.params().query;
    });
    const before = resultsRoute.params();
    query();

    await resultsRoute.patchQuery({ search: 'elm' });
    expect(resultsRoute.params()).toBe(before);
    query();
    expect(runs).toBe(1);
  });

  // A navigation that no patch started is the user's, like a link or Back, so a patch never
  // cancels it.
  it("resolves false without navigating while a navigation it didn't start runs", async () => {
    const release = deferred<boolean>();
    const { appRouter, router } = setup((route) =>
      route.queryParamMap.get('search') === 'oak' ? release.promise : true,
    );
    await router.navigateByUrl('/results?search=elm');

    const away = router.navigateByUrl('/results?search=oak');
    const patch = appRouter.routes.RESULTS.patchQuery({ search: 'fir' });
    const back = appRouter.routes.RESULTS.patchQuery({ search: 'elm' });
    release.resolve(true);

    expect(await Promise.all([away, patch, back])).toEqual([true, false, false]);
    expect(router.url).toBe('/results?search=oak');
  });

  it('leaves a typed navigation running', async () => {
    const release = deferred<boolean>();
    const { appRouter, router } = setup((route) =>
      route.queryParamMap.get('search') === 'oak' ? release.promise : true,
    );
    await router.navigateByUrl('/results');
    const resultsRoute = appRouter.routes.RESULTS;

    const away = resultsRoute.navigate({ query: { search: 'oak' } });
    const patch = resultsRoute.patchQuery({ search: 'fir' });
    release.resolve(true);

    expect(await Promise.all([away, patch])).toEqual([true, false]);
    expect(router.url).toBe('/results?search=oak');
  });

  // A query write stays on the same route, so it writes the history entry's state, like a back
  // link, into the entry it writes, unless the write passes its own.
  it('writes the history state into the entry a replacing write leaves', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results', { state: { backUrl: '/other' } });

    await appRouter.routes.RESULTS.patchQuery({ search: 'elm' }, { replaceUrl: true });

    expect(router.url).toBe('/results?search=elm');
    expect(TestBed.inject(Location).getState()).toEqual(
      expect.objectContaining({ backUrl: '/other' }),
    );
  });

  it('copies the history state into the entry a write adds', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results', { state: { backUrl: '/other' } });

    await appRouter.routes.RESULTS.patchQuery({ search: 'elm' });
    await appRouter.routes.RESULTS.patchQuery({ search: 'oak' });

    expect(router.url).toBe('/results?search=oak');
    expect(TestBed.inject(Location).getState()).toEqual(
      expect.objectContaining({ backUrl: '/other' }),
    );
  });

  it('copies state the app wrote into the current entry', async () => {
    const { appRouter, router } = setup();
    const location = TestBed.inject(Location);
    await router.navigateByUrl('/results', { state: { backUrl: '/other' } });
    location.replaceState('/results', '', { ...(location.getState() as object), scrollTop: 120 });

    await appRouter.routes.RESULTS.patchQuery({ search: 'elm' });

    expect(location.getState()).toEqual(
      expect.objectContaining({ backUrl: '/other', scrollTop: 120 }),
    );
  });

  it('copies the state of the entry that Back returns to', async () => {
    const { appRouter, router } = setup();
    const location = TestBed.inject(Location);
    router.setUpLocationChangeListener();
    await router.navigateByUrl('/results', { state: { backUrl: '/other' } });
    await router.navigateByUrl('/other', { state: { backUrl: '/results' } });

    const returned = new Promise<void>((resolve) => {
      const subscription = router.events.subscribe((event) => {
        if (event instanceof NavigationEnd) {
          subscription.unsubscribe();
          resolve();
        }
      });
    });
    location.back();
    await returned;
    await appRouter.routes.RESULTS.patchQuery({ search: 'elm' });

    expect(router.url).toBe('/results?search=elm');
    expect(location.getState()).toEqual(expect.objectContaining({ backUrl: '/other' }));
  });

  it('copies the state of the entry the app starts on, as after a reload', async () => {
    const { appRouter, router } = setup();
    const location = TestBed.inject(Location);
    location.replaceState('/results', '', { backUrl: '/other' });

    router.initialNavigation();
    await new Promise<void>((resolve) => {
      const subscription = router.events.subscribe((event) => {
        if (event instanceof NavigationEnd) {
          subscription.unsubscribe();
          resolve();
        }
      });
    });
    await appRouter.routes.RESULTS.patchQuery({ search: 'elm' });

    expect(router.url).toBe('/results?search=elm');
    expect(location.getState()).toEqual(expect.objectContaining({ backUrl: '/other' }));
  });

  it('writes the state a patch passes in place of the current one', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results', { state: { backUrl: '/other' } });

    await appRouter.routes.RESULTS.patchQuery({ search: 'elm' }, { state: { from: 'sidebar' } });
    const replaced = TestBed.inject(Location).getState();
    await appRouter.routes.RESULTS.patchQuery({ search: 'oak' }, { state: {} });
    const cleared = TestBed.inject(Location).getState();

    expect(replaced).toEqual(expect.objectContaining({ from: 'sidebar' }));
    expect(replaced).not.toHaveProperty('backUrl');
    expect(cleared).not.toHaveProperty('from');
    expect(cleared).not.toHaveProperty('backUrl');
  });

  it("writes the running patch's state when a later patch passes none", async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results', { state: { backUrl: '/other' } });

    const first = appRouter.routes.RESULTS.patchQuery(
      { search: 'elm' },
      { state: { from: 'sidebar' } },
    );
    const second = appRouter.routes.ROOT.patchQuery({ locale: 'fr' });
    await Promise.all([first, second]);

    expect(router.url).toBe('/results?search=elm&locale=fr');
    expect(TestBed.inject(Location).getState()).toEqual(
      expect.objectContaining({ from: 'sidebar' }),
    );
    expect(TestBed.inject(Location).getState()).not.toHaveProperty('backUrl');
  });

  it('keeps state cleared when a running patch passed {} and a later patch passes none', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results', { state: { backUrl: '/other' } });

    const first = appRouter.routes.RESULTS.patchQuery({ search: 'elm' }, { state: {} });
    const second = appRouter.routes.ROOT.patchQuery({ locale: 'fr' });
    await Promise.all([first, second]);

    expect(router.url).toBe('/results?search=elm&locale=fr');
    expect(TestBed.inject(Location).getState()).not.toHaveProperty('backUrl');
  });

  it('ignores a non-object or array history.state instead of copying index keys', async () => {
    const { appRouter, router } = setup();
    const location = TestBed.inject(Location);
    await router.navigateByUrl('/results');
    location.replaceState('/results', '', ['not-a-record']);

    await appRouter.routes.RESULTS.patchQuery({ search: 'elm' });

    expect(router.url).toBe('/results?search=elm');
    expect(location.getState()).not.toHaveProperty('0');
  });

  it("passes navigation options through to Angular's router", async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results');
    const extras: unknown[] = [];
    router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        extras.push(router.currentNavigation()?.extras);
      }
    });

    await appRouter.routes.RESULTS.patchQuery(
      { search: 'elm' },
      { replaceUrl: true, state: { from: 'sidebar' }, info: 'filters' },
    );
    expect(extras).toEqual([
      expect.objectContaining({ replaceUrl: true, state: { from: 'sidebar' }, info: 'filters' }),
    ]);
  });

  it('adds the history entry a carried write asked for, and takes the other options from the later write', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results');
    const extras: unknown[] = [];
    router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        extras.push(router.currentNavigation()?.extras);
      }
    });

    // Both writes replace, so the second replaces too.
    const first = appRouter.routes.RESULTS.patchQuery({ search: 'elm' }, { replaceUrl: true });
    const second = appRouter.routes.ROOT.patchQuery({ locale: 'fr' }, { replaceUrl: true });
    await Promise.all([first, second]);
    // The first write adds an entry, so the second, which carries it, adds one too.
    const third = appRouter.routes.RESULTS.patchQuery({ search: 'oak' });
    const fourth = appRouter.routes.ROOT.patchQuery(
      { locale: 'de' },
      { replaceUrl: true, state: { from: 'sidebar' } },
    );
    await Promise.all([third, fourth]);

    expect(extras).toEqual([
      expect.objectContaining({ replaceUrl: true }),
      expect.objectContaining({ replaceUrl: true }),
      expect.not.objectContaining({ replaceUrl: true }),
      expect.objectContaining({ replaceUrl: false, state: { from: 'sidebar' } }),
    ]);
    expect(router.url).toBe('/results?search=oak&locale=de');
  });

  // A patch made while another runs builds on where that one is going, so patches add up, and the
  // later one wins on a field they share.
  it('lets the later of two writes in the same turn win on a field they share', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results?search=a');
    const resultsRoute = appRouter.routes.RESULTS;
    const first = resultsRoute.patchQuery({ search: `${resultsRoute.params().query.search}b` });
    const second = resultsRoute.patchQuery({ search: `${resultsRoute.params().query.search}c` });

    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(router.url).toBe('/results?search=ac');
  });

  it('fails an overtaken write when a guard declines the write that carried it', async () => {
    const { appRouter, router } = setup((route) => route.queryParamMap.get('locale') !== 'fr');
    await router.navigateByUrl('/results?search=old');
    const first = appRouter.routes.RESULTS.patchQuery({ search: 'new' });
    const second = appRouter.routes.ROOT.patchQuery({ locale: 'fr' });

    // The guard declines the second write, so the search it carried doesn't reach the URL either.
    expect(await Promise.all([first, second])).toEqual([false, false]);
    expect(router.url).toBe('/results?search=old');
  });

  it('writes a field back to its URL value while another write runs', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results?search=old');
    const resultsRoute = appRouter.routes.RESULTS;
    const first = resultsRoute.patchQuery({ search: 'new' });
    const second = resultsRoute.patchQuery({ search: 'old' });

    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(router.url).toBe('/results?search=old');
  });

  it('joins a running write that goes to the same URL', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results');
    const starts: string[] = [];
    router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        starts.push(event.url);
      }
    });
    const resultsRoute = appRouter.routes.RESULTS;
    const first = resultsRoute.patchQuery({ search: 'new' });
    const second = resultsRoute.patchQuery({ search: 'new' });

    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(starts).toEqual(['/results?search=new']);
  });

  it('adds up a child route write and a parent route write in the same turn', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/results?locale=en&search=old');
    const first = appRouter.routes.RESULTS.patchQuery({ search: 'new' });
    const second = appRouter.routes.ROOT.patchQuery({ locale: 'fr' });

    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(router.url).toBe('/results?locale=fr&search=new');
  });

  it('cancels running writes when a router navigation starts', async () => {
    const entered = deferred<void>();
    const release = deferred<boolean>();
    let hold = false;
    const { appRouter, router } = setup(() => {
      if (!hold) {
        return true;
      }
      entered.resolve();
      return release.promise;
    });
    await router.navigateByUrl('/results?search=old');
    hold = true;
    const active = appRouter.routes.RESULTS.patchQuery({ search: 'new' });
    await entered.promise;
    const second = appRouter.routes.ROOT.patchQuery({ locale: 'fr' });
    const leaving = router.navigateByUrl('/other');
    release.resolve(true);

    expect(await Promise.all([active, second, leaving])).toEqual([false, false, true]);
    expect(router.url).toBe('/other');
  });

  it('carries a redirected write into a later write, which the guard redirects too', async () => {
    const { appRouter, router } = setup((route) =>
      route.queryParamMap.get('search') === 'redirect' ? inject(Router).parseUrl('/other') : true,
    );
    await router.navigateByUrl('/results?search=old');
    const redirected = appRouter.routes.RESULTS.patchQuery({ search: 'redirect' });
    const second = appRouter.routes.ROOT.patchQuery({ locale: 'fr' });

    // Angular resolves a redirected navigation as the redirect resolves.
    expect(await Promise.all([redirected, second])).toEqual([true, true]);
    expect(router.url).toBe('/other');
  });

  it("doesn't decode or warn on untouched query parameters", async () => {
    const diagnostics: unknown[] = [];
    const definition = defineAppRouter(
      { RESULTS: RouteNames.RESULTS },
      {
        diagnostics: { warn: (diagnostic) => diagnostics.push(diagnostic) },
        routes: [
          {
            path: 'results',
            routeName: RouteNames.RESULTS,
            queryParams: {
              search: queryParam({ codec: stringCodec() }),
              page: queryParam({ codec: numberCodec(), defaultValue: 1 }),
            },
            component: Page,
          },
        ],
      },
    );
    TestBed.configureTestingModule({ providers: [definition.provideAppRouter()] });
    const router = TestBed.inject(Router);
    const resultsRoute = TestBed.inject(definition.AppRouter).routes.RESULTS;
    await router.navigateByUrl('/results?page=bad&search=old');

    expect(await resultsRoute.patchQuery({ search: 'new' })).toBe(true);
    expect(router.url).toBe('/results?page=bad&search=new');
    expect(diagnostics).toEqual([]);
  });

  it('allows a follow-up patchQuery after a navigation rejects', async () => {
    const { appRouter, router } = setup((route) => {
      if (route.queryParamMap.get('search') === 'boom') {
        throw new Error('guard failed');
      }
      return true;
    });
    await router.navigateByUrl('/results?search=old');
    const resultsRoute = appRouter.routes.RESULTS;

    await expect(resultsRoute.patchQuery({ search: 'boom' })).rejects.toThrow('guard failed');
    expect(await resultsRoute.patchQuery({ search: 'ok' })).toBe(true);
    expect(router.url).toBe('/results?search=ok');
  });
});
