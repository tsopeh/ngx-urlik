import { inject } from '@angular/core';
import { AppRouter } from '../app-router';

export interface InspectorUseCase {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  run(): Promise<void> | void;
}

/**
 * Curated TasteTrack navigations that exercise ngx-urlik features in one click so visitors can
 * watch the URL, decoded parameters, and event log react.
 */
export function createInspectorUseCases(): readonly InspectorUseCase[] {
  const { routes, escapeHatch } = inject(AppRouter);
  const moviesRoute = routes.MOVIES;
  const movieRoute = routes.MOVIE_DETAIL;
  const episodeRoute = routes.EPISODE_DETAIL;
  const libraryRoute = routes.LIBRARY;
  const historyRoute = routes.HISTORY;

  return [
    {
      id: 'nested-codecs',
      title: 'Nested path & custom codecs',
      summary:
        'Opens EPISODE_DETAIL. Codecs strip the tv_ prefix in the URL, parse sort as an object, and save the season via globalParams().',
      run: async () => {
        await episodeRoute.navigate({
          path: { showId: 'tv_brambleworth-manor', seasonNumber: 2, episodeNumber: 1 },
          query: { sort: { field: 'year', direction: 'desc' } },
        });
      },
    },
    {
      id: 'library-signal-form',
      title: 'Signal Form & list codecs',
      summary:
        'Opens Library with list, enum, and custom codecs. Hydrates the Signal Form, highlights the sidebar shortcut, and updates the tab title.',
      run: async () => {
        await libraryRoute.navigate({
          query: {
            media: ['movie', 'show'],
            statuses: ['completed'],
            replayCount: { kind: 'countless' },
            sort: { field: 'rating', direction: 'desc' },
          },
        });
      },
    },
    {
      id: 'history-reactive-form',
      title: 'Reactive Form with date codecs',
      summary:
        'Opens History with custom date and sort codecs that hydrate the Reactive FormGroup directly from the URL.',
      run: async () => {
        await historyRoute.navigate({
          query: {
            from: '2026-06-01',
            to: '2026-07-31',
            sort: { field: 'rating', direction: 'desc' },
          },
        });
      },
    },
    {
      id: 'global-params-persistence',
      title: 'Global parameter persistence',
      summary:
        'Opens Movies with pageSize=12 so Preferences saves it from globalParams(), then opens History where page size 12 carries over.',
      run: async () => {
        await moviesRoute.navigate({ query: { pageSize: 12 } });
        await historyRoute.navigate();
      },
    },
    {
      id: 'detail-fragment',
      title: 'Parent query & fragment scroll',
      summary:
        'Opens MOVIE_DETAIL with parent BROWSE genres=Drama and #credits, scrolling to Credits after async data loads.',
      run: async () => {
        await movieRoute.navigate({
          path: { movieId: 'mov_quillons-last-inference' },
          query: { genres: ['Drama'] },
          fragment: 'credits',
        });
      },
    },
    {
      id: 'invalid-query',
      title: 'Broken query parameter fallback',
      summary:
        'Opens /library?minRating=abc. numberCodec() rejects abc, falls back to null, and emits PARAM_DESERIALIZE_FAILED.',
      run: async () => {
        await escapeHatch.navigateByUrl('/library?minRating=abc');
      },
    },
    {
      id: 'unmatched-path',
      title: 'Unmatched path segment',
      summary:
        'Opens /tv/brambleworth-manor/s/two. positiveIntegerCodec() rejects two before canMatch, falling through to the ** route.',
      run: async () => {
        await escapeHatch.navigateByUrl('/tv/brambleworth-manor/s/two');
      },
    },
  ];
}
