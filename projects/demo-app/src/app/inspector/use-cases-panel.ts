import { Component, inject, input, output } from '@angular/core';
import { backendSpeeds, DemoLab } from '../demo-lab';
import type { InspectorUseCase } from './use-cases';

@Component({
  selector: 'app-inspector-use-cases',
  template: `
    <div class="case-list">
      @for (useCase of useCases(); track useCase.id) {
        <button
          type="button"
          class="use-case"
          [class.active]="activeCaseId() === useCase.id"
          (click)="runCase.emit(useCase)"
        >
          <strong>{{ useCase.title }}</strong>
          <span>{{ useCase.summary }}</span>
        </button>
      }
    </div>

    <div class="speed-row">
      <span class="speed-label">Backend</span>
      <div class="speeds" role="group" aria-label="Backend speed">
        @for (speed of speeds; track speed.value) {
          <button
            type="button"
            class="small"
            [class.selected]="lab.backendSpeed() === speed.value"
            [attr.aria-pressed]="lab.backendSpeed() === speed.value"
            (click)="lab.backendSpeed.set(speed.value)"
          >
            {{ speed.label }}
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.65rem;
      align-content: start;
    }
    .case-list {
      display: grid;
      gap: 0.45rem;
    }
    .use-case {
      display: grid;
      gap: 0.2rem;
      text-align: left;
      padding: 0.55rem 0.65rem;
      border: 1px solid var(--inspector-border);
      border-radius: 0.5rem;
      background: var(--inspector-surface);
      color: var(--inspector-text);
    }
    .use-case:hover,
    .use-case.active {
      border-color: var(--inspector-teal);
    }
    .use-case strong {
      font-size: 0.8rem;
    }
    .use-case span {
      color: var(--inspector-muted);
      font-size: 0.74rem;
      line-height: 1.35;
    }
    .speed-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding-top: 0.5rem;
      border-top: 1px solid var(--inspector-border);
    }
    .speed-label {
      color: var(--inspector-muted);
      font-size: 0.72rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .speeds {
      display: flex;
      gap: 0.25rem;
    }
    button.small {
      border: 1px solid var(--inspector-border);
      background: var(--inspector-surface);
      color: var(--inspector-text);
      border-radius: 99rem;
      padding: 0.25rem 0.55rem;
      font-size: 0.73rem;
    }
    button.small.selected {
      border-color: var(--inspector-teal);
      color: var(--inspector-teal);
    }
  `,
})
export class InspectorUseCasesPanel {
  protected readonly lab = inject(DemoLab);
  protected readonly speeds = backendSpeeds;

  readonly useCases = input.required<readonly InspectorUseCase[]>();
  readonly activeCaseId = input<string | null>(null);
  readonly runCase = output<InspectorUseCase>();
}
