import { Location } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  type Signal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd } from '@angular/router';
import { filter, map } from 'rxjs';
import { AppRouter } from '../app-router';
import { describe, EventLog } from './event-log';
import { InspectorEventsPanel } from './events-panel';
import { ReplayAnimation } from './replay-animation';
import { createInspectorUseCases, type InspectorUseCase } from './use-cases';
import { InspectorUseCasesPanel } from './use-cases-panel';

/** The part of a typed route the inspector reads. Every route in `AppRouter.routes` has it. */
interface InspectedRoute {
  ifActive(): unknown;
  readonly params: Signal<{ readonly path: object; readonly query: object }>;
}

interface ParamRow {
  readonly name: string;
  readonly value: string;
  /** Where the value comes from: the path, the URL's query text, or the default. */
  readonly source: string;
  /** Whether `params()` returned a new value since the last URL on the same route. */
  readonly changed: boolean;
}

type InspectorTab = 'params' | 'use-cases';

const openKey = 'taste-track:inspector';

// Starts open on first visit; remembers once the visitor hides or opens it.
function readOpen(): boolean {
  try {
    const stored = localStorage.getItem(openKey);
    if (stored !== null) {
      return stored === 'open';
    }
  } catch {
    // Storage is blocked, so start open.
  }
  return true;
}

function writeOpen(open: boolean): void {
  try {
    localStorage.setItem(openKey, open ? 'open' : 'closed');
  } catch {
    // Not remembered.
  }
}

/**
 * Demo-only tool built on ngx-urlik's public APIs: active routes, decoded `params()` values and
 * reference changes, one-click use cases, and a live event log.
 */
@Component({
  selector: 'app-inspector',
  imports: [InspectorEventsPanel, InspectorUseCasesPanel, ReplayAnimation],
  host: { '[class.open]': 'open()' },
  template: `
    @if (open()) {
      <aside
        class="panel-body"
        aria-labelledby="inspector-title"
        animate.enter="inspector-drawer-enter"
        animate.leave="inspector-drawer-leave"
      >
        <div class="top">
          <header class="title-bar">
            <h2 id="inspector-title">
              <span class="live" aria-hidden="true" [appReplayAnimation]="log.added()"></span>
              <span class="library">ngx-urlik</span> inspector
              <span class="demo-pill">demo</span>
            </h2>
            <button type="button" class="small" (click)="setOpen(false)">Hide</button>
          </header>

          <div class="location-card">
            <div class="url-row">
              <code class="url">{{ url() }}</code>
              <a
                class="open-tab"
                [href]="externalUrl()"
                target="_blank"
                rel="noopener"
                aria-label="Open this URL in a new tab"
                title="Open this URL in a new tab"
                >↗</a
              >
            </div>
            @if (activeNames().length) {
              <p class="routes">
                @for (name of activeNames(); track $index; let last = $last) {
                  <code [class.deepest]="last">{{ name }}</code>
                  @if (!last) {
                    <span aria-hidden="true">›</span>
                  }
                }
              </p>
            } @else {
              <p class="muted">No named route matches this URL.</p>
            }
          </div>

          <div class="tabs" role="tablist" aria-label="Inspector views">
            <button
              type="button"
              role="tab"
              [class.active]="tab() === 'params'"
              [attr.aria-selected]="tab() === 'params'"
              (click)="tab.set('params')"
            >
              Params
              @if (changedCount() > 0) {
                <span class="pill">{{ changedCount() }} new</span>
              }
            </button>
            <button
              type="button"
              role="tab"
              [class.active]="tab() === 'use-cases'"
              [attr.aria-selected]="tab() === 'use-cases'"
              (click)="tab.set('use-cases')"
            >
              Use cases
              <span class="count">{{ useCases.length }}</span>
            </button>
          </div>
        </div>

        <div class="middle" role="tabpanel">
          @if (tab() === 'params') {
            @if (deepestName(); as name) {
              <section>
                <h3>
                  <code>{{ name }}.params()</code>
                </h3>
                <dl class="params">
                  @for (row of rows(); track row.name) {
                    <div [class.changed]="row.changed">
                      <dt>{{ row.name }}</dt>
                      <dd>
                        <code>{{ row.value }}</code>
                        <small>{{ row.source }}</small>
                        @if (row.changed) {
                          <small class="tag">new value</small>
                        }
                      </dd>
                    </div>
                  }
                </dl>
                <p class="muted">
                  Rows marked “new value” returned a new reference since the last URL. Every other
                  row preserves <code>===</code> identity so downstream <code>computed()</code>
                  signals skip reruns.
                </p>
              </section>
            } @else {
              <p class="muted">
                No named route is active on this URL, so <code>params()</code> is unavailable.
              </p>
            }
          } @else {
            <app-inspector-use-cases
              [useCases]="useCases"
              [activeCaseId]="activeCaseId()"
              (runCase)="runUseCase($event)"
            />
          }
        </div>

        <app-inspector-events />
      </aside>
    } @else {
      <button
        type="button"
        class="opener"
        animate.enter="inspector-opener-enter"
        (click)="setOpen(true)"
      >
        <span class="live" aria-hidden="true"></span>
        <span><span class="library">ngx-urlik</span> inspector</span>
        @if (unseen() > 0) {
          <span class="badge" [appReplayAnimation]="log.added()"
            >{{ unseen() }}<span class="visually-hidden"> new events</span></span
          >
        }
      </button>
    }
  `,
  styles: `
    :host {
      display: block;
      color: var(--inspector-text);
    }
    .panel-body {
      position: fixed;
      z-index: 20;
      inset: 0 0 0 auto;
      width: min(24rem, 100%);
      border-left: 3px solid var(--inspector-teal);
      background: var(--inspector-bg);
      box-shadow: -0.75rem 0 2.5rem rgb(0 0 0 / 35%);
      display: grid;
      grid-template-rows: auto minmax(0, 1fr) minmax(11rem, 38%);
      font-size: 0.8rem;
    }
    .top {
      display: grid;
      gap: 0.65rem;
      padding: 0.85rem 1rem 0.65rem;
      border-bottom: 1px solid var(--inspector-border);
    }
    .middle {
      overflow-y: auto;
      padding: 0.85rem 1rem;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
    }
    h2,
    h3 {
      margin: 0;
      letter-spacing: 0;
    }
    h2 {
      font-size: 0.95rem;
      display: flex;
      align-items: center;
      gap: 0.45rem;
      color: var(--inspector-text);
    }
    .library,
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .library,
    h3 code,
    .routes code.deepest {
      color: var(--inspector-teal);
    }
    .demo-pill,
    .pill,
    .count,
    button.small,
    .opener,
    .badge {
      border-radius: 99rem;
    }
    .demo-pill {
      font-size: 0.65rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding: 0.1rem 0.4rem;
      border: 1px solid var(--inspector-border);
      color: var(--inspector-muted);
    }
    .location-card {
      display: grid;
      gap: 0.4rem;
      padding: 0.5rem 0.6rem;
      background: var(--inspector-surface);
      border: 1px solid var(--inspector-border);
      border-radius: 0.5rem;
    }
    .url-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.4rem;
      align-items: start;
    }
    .url {
      overflow-wrap: anywhere;
      color: var(--inspector-text);
      font-size: 0.76rem;
    }
    .open-tab {
      color: var(--inspector-teal);
      text-decoration: none;
      line-height: 1.2;
      padding: 0 0.2rem;
    }
    .routes {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
      align-items: center;
      margin: 0;
      color: var(--inspector-muted);
      font-size: 0.74rem;
    }
    .routes code.deepest,
    .params dt,
    .params .tag,
    .tabs button,
    .opener {
      font-weight: 600;
    }
    .tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.3rem;
      padding: 0.2rem;
      border-radius: 0.5rem;
      background: var(--inspector-surface);
    }
    .tabs button {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 0.35rem;
      border: 1px solid transparent;
      border-radius: 0.38rem;
      padding: 0.35rem 0.5rem;
      background: none;
      color: var(--inspector-muted);
    }
    .tabs button.active {
      background: var(--inspector-bg);
      border-color: var(--inspector-border);
      color: var(--inspector-text);
    }
    .pill,
    .count {
      font-size: 0.68rem;
      padding: 0.05rem 0.38rem;
    }
    .pill {
      background: var(--inspector-mark);
      color: var(--inspector-amber);
    }
    .count {
      background: var(--inspector-border);
      color: var(--inspector-text);
    }
    h3 {
      font-size: 0.72rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--inspector-muted);
    }
    h3 code {
      text-transform: none;
      letter-spacing: 0;
      font-size: 0.8rem;
    }
    section {
      display: grid;
      gap: 0.55rem;
      align-content: start;
    }
    code {
      font-size: 0.76rem;
    }
    .muted,
    .params small {
      color: var(--inspector-muted);
    }
    .muted {
      margin: 0;
    }
    .params {
      margin: 0;
      display: grid;
      gap: 0.3rem;
    }
    .params div {
      display: grid;
      grid-template-columns: 6.2rem minmax(0, 1fr);
      gap: 0.5rem;
      padding: 0.3rem 0.4rem;
      border-radius: 0.4rem;
    }
    .params div.changed {
      background: var(--inspector-mark);
    }
    .params dt,
    .params dd {
      overflow-wrap: anywhere;
    }
    .params dd {
      margin: 0;
      display: grid;
      gap: 0.1rem;
    }
    .params .tag {
      color: var(--inspector-amber);
    }
    button.small {
      border: 1px solid var(--inspector-border);
      background: var(--inspector-surface);
      color: var(--inspector-text);
      padding: 0.25rem 0.55rem;
      font-size: 0.73rem;
    }
    .live {
      width: 0.55rem;
      aspect-ratio: 1;
      border-radius: 50%;
      background: var(--inspector-teal);
      animation: inspector-blink 0.9s ease-out;
    }
    .opener {
      position: fixed;
      z-index: 20;
      right: 1rem;
      bottom: 1rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
      border: 1px solid var(--inspector-teal);
      padding: 0.6rem 1rem;
      background: var(--inspector-bg);
      color: var(--inspector-text);
      box-shadow: var(--shadow-card);
      transition: transform 180ms ease;
    }
    .opener:hover {
      transform: translateY(-2px);
    }
    .badge {
      min-width: 1.4rem;
      padding: 0.1rem 0.4rem;
      background: var(--inspector-amber);
      color: var(--inspector-bg);
      font-size: 0.75rem;
      text-align: center;
      animation: inspector-pop 0.6s ease-out;
    }
    @media (max-width: 760px) {
      .panel-body {
        --drawer-hidden: translateY(100%);
        inset: auto 0 4.5rem;
        width: 100%;
        height: 55vh;
        overflow-y: auto;
        grid-template-rows: auto auto auto;
        border-left: 0;
        border-top: 3px solid var(--inspector-teal);
      }
      .middle {
        overflow: visible;
      }
      .opener {
        bottom: 5.5rem;
      }
    }
  `,
})
export class Inspector {
  private readonly appRouter = inject(AppRouter);
  private readonly location = inject(Location);
  protected readonly log = inject(EventLog);
  protected readonly useCases = createInspectorUseCases();

  protected readonly open = signal(readOpen());
  protected readonly tab = signal<InspectorTab>('params');
  protected readonly activeCaseId = signal<string | null>(null);
  // How many events had been added when the inspector was last open.
  private readonly seen = signal(this.log.added());
  protected readonly unseen = computed(() => this.log.added() - this.seen());

  protected readonly url = toSignal(
    this.appRouter.escapeHatch.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.appRouter.escapeHatch.url },
  );
  protected readonly externalUrl = computed(() => this.location.prepareExternalUrl(this.url()));

  // The keys of AppRouter.routes follow the RouteNames enum, which lists each parent before its
  // children. So the active routes come out parent first, and the last one is the deepest.
  private readonly routes: readonly [string, InspectedRoute][] = Object.entries(
    this.appRouter.routes,
  );
  private readonly active = computed(() =>
    this.routes.filter(([, route]) => route.ifActive() !== null),
  );
  // The template tracks these by position. Going from one page to another often changes every
  // name, and tracking by name would then re-create each item, which NG0956 warns about.
  protected readonly activeNames = computed(() => this.active().map(([name]) => name));
  private readonly deepest = computed(() => this.active().at(-1));
  protected readonly deepestName = computed(() => this.deepest()?.[0]);

  protected readonly rows = linkedSignal<
    { name: string; params: { path: object; query: object } } | undefined,
    readonly ParamRow[]
  >({
    source: () => {
      const deepest = this.deepest();
      return deepest && { name: deepest[0], params: deepest[1].params() };
    },
    computation: (current, previous) => {
      if (!current) {
        return [];
      }
      const before = previous?.source?.name === current.name ? previous.source.params : undefined;
      const rawQuery = this.appRouter.escapeHatch.parseUrl(this.url()).queryParams;
      const row = (group: 'path' | 'query', name: string, value: unknown): ParamRow => ({
        name,
        value: describe(value),
        source:
          group === 'path'
            ? 'from the path'
            : name in rawQuery
              ? `from ?${name}=${String(rawQuery[name])}`
              : value === null
                ? 'not in the URL, no default'
                : 'the default, left out of the URL',
        changed: before !== undefined && (before[group] as Record<string, unknown>)[name] !== value,
      });
      return [
        ...Object.entries(current.params.path).map(([name, value]) => row('path', name, value)),
        ...Object.entries(current.params.query).map(([name, value]) => row('query', name, value)),
      ];
    },
  });
  protected readonly changedCount = computed(() => this.rows().filter((row) => row.changed).length);

  constructor() {
    // `rows` compares with the previous URL it computed. The template reads it only while the
    // panel is open, so this effect reads it after every URL change, open or not.
    effect(() => this.rows());
    // While the inspector is open, every event counts as seen.
    effect(() => {
      if (this.open()) {
        this.seen.set(this.log.added());
      }
    });
  }

  protected setOpen(open: boolean) {
    this.open.set(open);
    writeOpen(open);
  }

  protected runUseCase(useCase: InspectorUseCase) {
    this.activeCaseId.set(useCase.id);
    this.log.add('app', 'Use case', useCase.title);
    void useCase.run();
  }
}
