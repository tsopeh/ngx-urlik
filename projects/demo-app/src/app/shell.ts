import { DOCUMENT } from '@angular/common';
import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink, RouterOutlet, Scroll } from '@angular/router';
import { filter } from 'rxjs';
import { AppRouter } from './app-router';
import { Inspector } from './inspector/inspector';
import { type LibraryStatus, TasteTrackRepository } from './backend';
import { statusLabels } from './status-labels';
import { type ThemePreference, ThemeService } from './theme';

@Component({
  imports: [Inspector, RouterLink, RouterOutlet],
  template: `
    <div class="workspace">
      <div class="app-frame">
        <aside class="sidebar">
          <a class="brand" [routerLink]="navigation[0].url">
            <span class="brand-mark" aria-hidden="true">T</span>
            <span><strong>TasteTrack</strong><small>Movies, shows, and you</small></span>
          </a>
          <nav aria-label="Primary navigation">
            @for (item of navigation; track item.label) {
              <a
                [routerLink]="item.url"
                [class.active]="item.route.ifActive()"
                [attr.aria-current]="item.route.ifActive() ? 'page' : null"
                >{{ item.icon }} <span>{{ item.label }}</span></a
              >
              @if (item.route === routes.LIBRARY) {
                @for (shortcut of libraryShortcuts; track shortcut.label) {
                  <a
                    class="shortcut"
                    [routerLink]="shortcut.url"
                    [class.active]="routes.LIBRARY.ifActive(shortcut.values)"
                    [attr.aria-current]="routes.LIBRARY.ifActive(shortcut.values) ? 'page' : null"
                    >{{ shortcut.label }}</a
                  >
                }
              }
            }
          </nav>
          <fieldset class="theme-switcher">
            <legend>Appearance</legend>
            @for (choice of themes; track choice) {
              <button
                type="button"
                [class.selected]="theme.preference() === choice"
                (click)="theme.select(choice)"
              >
                {{ choice }}
              </button>
            }
          </fieldset>
        </aside>
        <main id="main-content">
          @if (repository.error(); as error) {
            <p class="panel" role="alert">{{ error }}</p>
          }
          <!-- A journal that never opened has nothing to show, so pages would wait forever. -->
          @if (!repository.failedToOpen()) {
            <router-outlet />
          }
        </main>
      </div>
      <app-inspector />
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
    }
    .workspace {
      --stage-gap: 0px;
      --drawer-space: 0px;
      height: 100vh;
      overflow: hidden;
      padding: var(--stage-gap) calc(var(--stage-gap) + var(--drawer-space)) var(--stage-gap)
        var(--stage-gap);
      background: var(--surface-page);
      transition:
        padding 320ms cubic-bezier(0.22, 1, 0.36, 1),
        background-color 320ms ease;
    }
    .app-frame {
      display: grid;
      grid-template-columns: 16rem minmax(0, 1fr);
      height: 100%;
      overflow: hidden;
      background: var(--surface-page);
      border-radius: 0;
      box-shadow: 0 0 0 1px transparent;
      transform-origin: center;
      transition:
        transform 320ms cubic-bezier(0.22, 1, 0.36, 1),
        border-radius 320ms cubic-bezier(0.22, 1, 0.36, 1),
        box-shadow 320ms ease;
    }
    .sidebar {
      height: 100%;
      overflow-y: auto;
      padding: 1.5rem 1rem;
      border-right: 1px solid var(--border-subtle);
      background: var(--surface-sidebar);
      display: flex;
      flex-direction: column;
      gap: 2rem;
    }
    main {
      height: 100%;
      overflow-y: auto;
      scroll-behavior: smooth;
      scrollbar-gutter: stable;
      container-type: inline-size;
    }
    /* When the inspector opens above phone widths, inset and subtly scale the app frame. */
    @media (min-width: 761px) {
      .workspace:has(app-inspector.open) {
        --stage-gap: 1.75rem;
        background: var(--inspector-stage);
      }
      .workspace:has(app-inspector.open) .app-frame {
        border-radius: 1.25rem;
        transform: scale(0.985);
        box-shadow:
          0 0 0 1px rgb(255 255 255 / 12%),
          0 1.5rem 3.5rem rgb(0 0 0 / 48%);
      }
    }
    /* On wide screens, reserve room for the right drawer so it pushes the app frame left. */
    @media (min-width: 1200px) {
      .workspace:has(app-inspector.open) {
        --drawer-space: 24rem;
      }
    }
    .brand {
      display: flex;
      gap: 0.75rem;
      align-items: center;
      color: var(--text-strong);
      text-decoration: none;
      padding: 0.25rem 0.5rem;
    }
    .brand span:last-child {
      display: grid;
    }
    .brand strong {
      font-size: 1.15rem;
      letter-spacing: -0.03em;
    }
    .brand small {
      color: var(--text-muted);
      font-size: 0.72rem;
    }
    .brand-mark {
      width: 2.2rem;
      aspect-ratio: 1;
      border-radius: 0.75rem;
      display: grid;
      place-items: center;
      color: var(--text-on-accent);
      background: var(--accent-primary);
      font-weight: 800;
    }
    nav {
      display: grid;
      gap: 0.25rem;
    }
    nav a {
      padding: 0.72rem 0.8rem;
      border-radius: 0.7rem;
      color: var(--text-muted);
      text-decoration: none;
      display: flex;
      gap: 0.7rem;
    }
    nav a:hover,
    nav a.active {
      color: var(--text-strong);
      background: var(--surface-selected);
    }
    nav a.shortcut {
      padding: 0.4rem 0.8rem 0.4rem 2.6rem;
      font-size: 0.85rem;
    }
    .theme-switcher {
      margin-top: auto;
      border: 0;
      padding: 0 0.5rem;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.25rem;
    }
    legend {
      color: var(--text-muted);
      font-size: 0.72rem;
      margin-bottom: 0.5rem;
    }
    button {
      border: 1px solid var(--border-subtle);
      color: var(--text-muted);
      background: var(--surface-raised);
      border-radius: 0.5rem;
      padding: 0.4rem;
      text-transform: capitalize;
    }
    button.selected {
      color: var(--text-strong);
      border-color: var(--accent-primary);
    }
    @media (max-width: 760px) {
      .workspace {
        height: auto;
        min-height: 100vh;
        overflow: visible;
      }
      .app-frame {
        height: auto;
        min-height: 100vh;
        overflow: visible;
        grid-template-columns: 1fr;
        padding-bottom: 4.5rem;
      }
      main {
        height: auto;
        overflow: visible;
      }
      .sidebar {
        position: fixed;
        z-index: 10;
        inset: auto 0 0;
        height: auto;
        padding: 0.5rem;
        border: 0;
        border-top: 1px solid var(--border-subtle);
      }
      .brand,
      .theme-switcher,
      nav a.shortcut {
        display: none;
      }
      nav {
        grid-template-columns: repeat(6, 1fr);
      }
      nav a {
        justify-content: center;
        font-size: 1.1rem;
      }
      nav a {
        flex-direction: column;
        align-items: center;
        gap: 0.2rem;
        padding: 0.4rem 0.1rem;
      }
      nav a span {
        font-size: 0.6rem;
      }
    }
  `,
})
export class Shell {
  private readonly document = inject(DOCUMENT);
  private readonly appRouter = inject(AppRouter);
  protected readonly repository = inject(TasteTrackRepository);
  protected readonly routes = this.appRouter.routes;
  protected readonly theme = inject(ThemeService);
  protected readonly themes: readonly ThemePreference[] = ['system', 'light', 'dark'];

  constructor() {
    // Desktop pages scroll inside <main>, so scroll fragment anchors via scrollIntoView().
    this.appRouter.escapeHatch.events
      .pipe(
        filter((event): event is Scroll => event instanceof Scroll && Boolean(event.anchor)),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        const target = this.document.getElementById(event.anchor!);
        if (target) {
          target.scrollIntoView({ block: 'start' });
          target.focus({ preventScroll: true });
        }
      });
  }
  // Each shortcut is active only while the status filter is exactly its status. The other
  // Library filters, like the search, don't count.
  protected readonly libraryShortcuts = (['saved', 'in-progress', 'completed'] as const).map(
    (status: LibraryStatus) => {
      const values = { query: { statuses: [status] } };
      return {
        label: statusLabels[status],
        url: this.routes.LIBRARY.createUrlTree(values),
        values,
      };
    },
  );
  protected readonly navigation = [
    // Browse opens movies, and stays highlighted on every movie and TV page.
    {
      label: 'Browse',
      icon: '◉',
      route: this.routes.BROWSE,
      url: this.routes.MOVIES.createUrlTree(),
    },
    {
      label: 'Library',
      icon: '♥',
      route: this.routes.LIBRARY,
      url: this.routes.LIBRARY.createUrlTree(),
    },
    {
      label: 'History',
      icon: '↻',
      route: this.routes.HISTORY,
      url: this.routes.HISTORY.createUrlTree(),
    },
    {
      label: 'People',
      icon: '◎',
      route: this.routes.PEOPLE,
      url: this.routes.PEOPLE.createUrlTree(),
    },
    {
      label: 'Studios',
      icon: '▣',
      route: this.routes.STUDIOS,
      url: this.routes.STUDIOS.createUrlTree(),
    },
    {
      label: 'Settings',
      icon: '⚙',
      route: this.routes.SETTINGS,
      url: this.routes.SETTINGS.createUrlTree(),
    },
  ];
}
