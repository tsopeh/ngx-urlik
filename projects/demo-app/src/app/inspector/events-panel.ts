import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { EventLog } from './event-log';

@Component({
  selector: 'app-inspector-events',
  imports: [DatePipe],
  template: `
    <header>
      <h3>Events</h3>
      <button type="button" class="small" (click)="log.clear()">Clear events</button>
    </header>
    <ol>
      @for (event of log.entries(); track event.id) {
        <li [class]="event.kind">
          <time>{{ origin + event.at | date: 'HH:mm:ss.SSS' }}</time>
          <span class="kind"
            >{{ event.source }}
            @if (event.repeats > 1) {
              <small>×{{ event.repeats }}</small>
            }
          </span>
          <span class="text">{{ event.text }}</span>
        </li>
      } @empty {
        <li class="muted">Nothing yet. Run a use case or interact with TasteTrack.</li>
      }
    </ol>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      gap: 0.4rem;
      padding: 0.65rem 1rem 0.85rem;
      border-top: 1px solid var(--inspector-border);
      min-height: 0;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
    }
    h3 {
      margin: 0;
      font-size: 0.72rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--inspector-muted);
    }
    button.small {
      border: 1px solid var(--inspector-border);
      background: var(--inspector-surface);
      color: var(--inspector-text);
      border-radius: 99rem;
      padding: 0.25rem 0.55rem;
      font-size: 0.73rem;
    }
    ol {
      list-style: none;
      margin: 0;
      padding: 0;
      overflow-y: auto;
      display: grid;
      align-content: start;
      gap: 0.15rem;
    }
    li {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 0 0.45rem;
      padding: 0.32rem 0.4rem;
      border-left: 3px solid var(--inspector-border);
      border-radius: 0.25rem;
      background: var(--inspector-surface);
      animation: inspector-arrive 1.6s ease-out;
    }
    li.router {
      border-left-color: var(--inspector-teal);
    }
    li.form {
      border-left-color: var(--inspector-pink);
    }
    li.warning {
      border-left-color: var(--inspector-red);
    }
    li.app {
      border-left-color: var(--inspector-amber);
    }
    li.muted {
      background: none;
      border-left-color: transparent;
      color: var(--inspector-muted);
    }
    time {
      color: var(--inspector-muted);
      font-variant-numeric: tabular-nums;
    }
    .kind {
      font-weight: 600;
    }
    .text {
      grid-column: 1 / -1;
      overflow-wrap: anywhere;
    }
    @media (max-width: 760px) {
      ol {
        overflow: visible;
      }
    }
  `,
})
export class InspectorEventsPanel {
  protected readonly log = inject(EventLog);
  protected readonly origin = performance.timeOrigin;
}
