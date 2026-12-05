export {
  booleanCodec,
  enumCodec,
  listCodec,
  numberCodec,
  queryParam,
  stringCodec,
  type UrlParamCodec,
} from './lib/params';
export {
  defineAppRouter,
  type ActiveRoute,
  type AppRouterDiagnostic,
  type AppRouterDiagnosticCode,
  type AppRouterDiagnostics,
  type TypedAppRouter,
  type PathParamsOf,
  type QueryParamsOf,
  type RouteDefinition,
  type RouteDefinitions,
  type RouteNode,
  type QueryPatchOf,
  type RoutesOf,
  type ParamsOf,
} from './lib/app-router';
export { ɵqueryRouteSupport, type ɵQueryRouteSupport } from './lib/route-node';
