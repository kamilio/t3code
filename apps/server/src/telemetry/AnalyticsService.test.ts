import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as AnalyticsService from "./AnalyticsService.ts";

it.effect("discards analytics without an identity store or network client", () =>
  Effect.gen(function* () {
    const analytics = yield* AnalyticsService.AnalyticsService;
    assert.isFalse(yield* analytics.record("server.started"));
    assert.isFalse(yield* analytics.record("anonymous", {}, { anonymous: true }));
    yield* analytics.flush;
  }).pipe(Effect.provide(AnalyticsService.layer)),
);
