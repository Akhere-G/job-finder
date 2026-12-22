export type RouteHandler = (request: Request) => Promise<Response>;

export type SearchRouteContext = { params: Promise<{ searchId: string }> };

export type RunRouteContext = {
  params: Promise<{ searchId: string; runId: string }>;
};
