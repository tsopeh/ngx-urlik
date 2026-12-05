import { Component, effect, inject, InjectionToken, isSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AppRouterDiagnostic, defineAppRouter } from './app-router';
import { listCodec, numberCodec, queryParam, stringCodec, UrlParamCodec } from './params';

const OnConstruct = new InjectionToken<() => void>('OnConstruct');

@Component({ selector: 'test-page', template: '' })
class Page {}

@Component({ selector: 'test-reading-page', template: '' })
class ReadingPage {
  constructor() {
    inject(OnConstruct, { optional: true })?.();
  }
}

// Reads numbers, but can't write any.
const readOnlyNumberCodec: UrlParamCodec<number> = {
  serialize: () => null,
  deserialize: (raw) => Number(raw),
};

function setup(onBrokenConstruct?: () => void) {
  const diagnostics: AppRouterDiagnostic[] = [];
  const definition = defineAppRouter(
    {
      WORKSPACE: RouteNames.WORKSPACE,
      STUDIOS: RouteNames.STUDIOS,
      STUDIO: RouteNames.STUDIO,
      BROKEN: RouteNames.BROKEN,
    },
    {
      diagnostics: { warn: (diagnostic) => diagnostics.push(diagnostic) },
      routes: [
        {
          path: 'w/:workspaceId',
          routeName: RouteNames.WORKSPACE,
          queryParams: { locale: queryParam({ codec: stringCodec(), defaultValue: 'en' }) },
          component: Page,
          children: [
            {
              path: 'studios',
              routeName: RouteNames.STUDIOS,
              queryParams: {
                search: queryParam({ codec: stringCodec(), defaultValue: '' }),
                minRating: queryParam({ codec: numberCodec(), defaultValue: 0 }),
              },
              component: Page,
              children: [
                // A layout route without a name, between two named routes.
                {
                  path: '',
                  component: Page,
                  children: [
                    {
                      path: ':studioId',
                      routeName: RouteNames.STUDIO,
                      pathParams: { studioId: numberCodec() },
                      queryParams: {
                        tags: queryParam({
                          codec: listCodec(stringCodec(), ','),
                          defaultValue: ['new', 'open'],
                        }),
                        note: queryParam({ codec: stringCodec() }),
                      },
                      component: Page,
                    },
                  ],
                },
              ],
            },
          ],
        },
        { path: 'settings', component: Page },
        {
          path: 'broken',
          routeName: RouteNames.BROKEN,
          queryParams: { level: queryParam({ codec: readOnlyNumberCodec, defaultValue: 1 }) },
          component: onBrokenConstruct ? ReadingPage : Page,
        },
      ],
    },
  );
  TestBed.configureTestingModule({
    providers: [
      definition.provideAppRouter(),
      ...(onBrokenConstruct ? [{ provide: OnConstruct, useValue: onBrokenConstruct }] : []),
    ],
  });
  return {
    appRouter: TestBed.inject(definition.AppRouter),
    router: TestBed.inject(Router),
    diagnostics,
  };
}

enum RouteNames {
  BROKEN = 'BROKEN',
  STUDIO = 'STUDIO',
  STUDIOS = 'STUDIOS',
  WORKSPACE = 'WORKSPACE',
}

describe('activeRoutes()', () => {
  it('is a signal', () => {
    const { appRouter } = setup();

    expect(isSignal(appRouter.activeRoutes)).toBe(true);
  });

  it('lists the named routes that are showing, parent first, as the same route objects', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/w/acme/studios/7');
    const { WORKSPACE, STUDIOS, STUDIO } = appRouter.routes;

    const active = appRouter.activeRoutes();

    expect(active.map((entry) => entry.name)).toEqual(['WORKSPACE', 'STUDIOS', 'STUDIO']);
    expect(active.map((entry) => entry.route)).toEqual([WORKSPACE, STUDIOS, STUDIO]);
    expect(active[0].route).toBe(WORKSPACE);
    expect(active[1].route).toBe(STUDIOS);
    expect(active[2].route).toBe(STUDIO);
  });

  it("returns each route's params() object, with its parents' values", async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/w/acme/studios/7?minRating=4');

    const deepestRoute = appRouter.activeRoutes().at(-1);

    expect(deepestRoute?.params).toBe(appRouter.routes.STUDIO.params());
    expect(deepestRoute?.params).toEqual({
      path: { workspaceId: 'acme', studioId: 7 },
      query: { locale: 'en', search: '', minRating: 4, tags: ['new', 'open'], note: null },
    });
  });

  it("builds each route's URL from its values, defaults included, and leaves out null", async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/w/acme/studios/7?minRating=4');

    const urls = appRouter.activeRoutes().map((entry) => `${entry.urlWithDefaults}`);

    expect(urls).toEqual([
      '/w/acme?locale=en',
      '/w/acme/studios?locale=en&search=&minRating=4',
      '/w/acme/studios/7?locale=en&search=&minRating=4&tags=new,open',
    ]);
  });

  it('maps each query parameter to its URL text', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/w/acme/studios/7?minRating=4');

    const deepestRoute = appRouter.activeRoutes().at(-1);

    expect(deepestRoute?.urlWithDefaults.queryParams).toEqual({
      locale: 'en',
      search: '',
      minRating: '4',
      tags: 'new,open',
    });
  });

  // The URL is built from the declared values, like a link, so the same values serialize to the
  // same text however the address bar orders them.
  it('leaves out undeclared keys and the fragment, and writes keys in declaration order', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl(
      '/w/acme/studios/7?utm_source=newsletter&minRating=4&search=elm#cast',
    );

    const deepestRoute = appRouter.activeRoutes().at(-1);

    expect(`${deepestRoute?.urlWithDefaults}`).toBe(
      '/w/acme/studios/7?locale=en&search=elm&minRating=4&tags=new,open',
    );
  });

  it('runs an effect once per URL, with the new URL', async () => {
    const { appRouter, router } = setup();
    const urls: string[] = [];
    TestBed.runInInjectionContext(() =>
      effect(() => {
        const deepestRoute = appRouter.activeRoutes().at(-1);
        if (deepestRoute) {
          urls.push(`${deepestRoute.urlWithDefaults}`);
        }
      }),
    );

    await router.navigateByUrl('/w/acme/studios?minRating=4');
    TestBed.tick();
    await router.navigateByUrl('/w/acme/studios?minRating=4&utm_source=newsletter');
    TestBed.tick();
    await router.navigateByUrl('/w/acme/studios/7?minRating=4');
    TestBed.tick();

    expect(urls).toEqual([
      '/w/acme/studios?locale=en&search=&minRating=4',
      '/w/acme/studios/7?locale=en&search=&minRating=4&tags=new,open',
    ]);
  });

  it('is empty on a URL that matches no named route', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/settings');

    expect(appRouter.activeRoutes()).toEqual([]);
  });

  it('lists the new routes when NavigationEnd fires', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/w/acme/studios');
    const namesAtEnd: string[][] = [];
    router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) {
        namesAtEnd.push(appRouter.activeRoutes().map((entry) => entry.name));
      }
    });

    await router.navigateByUrl('/w/acme/studios/7');
    await router.navigateByUrl('/settings');

    expect(namesAtEnd).toEqual([['WORKSPACE', 'STUDIOS', 'STUDIO'], []]);
  });

  it("lists the new routes in a new route's component constructor, before NavigationEnd", async () => {
    const namesInConstructor: string[][] = [];
    const { appRouter } = setup(() => {
      namesInConstructor.push(appRouter.activeRoutes().map((entry) => entry.name));
    });
    const harness = await RouterTestingHarness.create('/w/acme/studios');

    await harness.navigateByUrl('/broken?level=3');

    expect(namesInConstructor).toEqual([['BROKEN']]);
  });

  it('returns the same array while no route or value in it changes, and reuses unchanged parent entries', async () => {
    const { appRouter, router } = setup();
    await router.navigateByUrl('/w/acme/studios/7?minRating=4');
    const before = appRouter.activeRoutes();

    // utm_source isn't declared on any route, so no value in the list changes.
    await router.navigateByUrl('/w/acme/studios/7?minRating=4&utm_source=newsletter');
    const afterUndeclared = appRouter.activeRoutes();
    await router.navigateByUrl('/w/acme/studios/7?minRating=5');
    const afterChange = appRouter.activeRoutes();

    expect(afterUndeclared).toBe(before);
    expect(afterChange).not.toBe(before);
    expect(afterChange[0]).toBe(before[0]);
    expect(afterChange[1]).not.toBe(before[1]);
    expect(afterChange.at(-1)?.urlWithDefaults.queryParams['minRating']).toBe('5');
  });

  it("leaves out a value its codec can't write, and reports it only when the route's values change", async () => {
    const { appRouter, router, diagnostics } = setup();
    await router.navigateByUrl('/broken?level=3');

    const [broken] = appRouter.activeRoutes();
    // Unrelated query keys leave BROKEN's values unchanged, so the broken codec isn't reported again.
    await router.navigateByUrl('/broken?level=3&utm_source=newsletter');
    appRouter.activeRoutes();
    await router.navigateByUrl('/broken?level=4');
    appRouter.activeRoutes();

    expect(broken.params.query).toEqual({ level: 3 });
    expect(`${broken.urlWithDefaults}`).toBe('/broken');
    expect(diagnostics).toEqual([
      expect.objectContaining({ code: 'PARAM_SERIALIZE_FAILED', parameter: 'level' }),
      expect.objectContaining({ code: 'PARAM_SERIALIZE_FAILED', parameter: 'level' }),
    ]);
  });
});
