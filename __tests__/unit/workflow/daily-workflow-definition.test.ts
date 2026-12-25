import validateStateMachine from "asl-validator";
import { describe, expect, it } from "vitest";
import seedData from "@/lib/employers/seed-data.json";
import { parseSeedData } from "@/lib/employers/seed";
import {
  WORKFLOW_FUNCTIONS,
  endStateNames,
  functionOf,
  itemPayloadOf,
  iteratorOf,
  loadDefinition,
  mainPath,
  mapStates,
  namedStates,
  payloadKeys,
  placeholderFor,
  reachableFrom,
  reachesWithoutFailing,
  readDefinitionText,
  substitutedDefinitionText,
  tasksIn,
  type AslMachine,
  type AslRetrier,
  type AslState,
  type NamedState,
  type WorkflowFunction,
} from "./daily-workflow-asl";

const PROVIDERS = ["greenhouse", "lever", "ashby"];
const INGEST_MAX_CONCURRENCY = 4;
const EMBED_MAX_CONCURRENCY = 1;
const MATCH_MAX_CONCURRENCY = 10;
const OVERALL_TIMEOUT_SECONDS = 14400;
const LAMBDA_MAX_TIMEOUT_SECONDS = 900;
const MIN_BACKOFF_RATE = 2;
const MAX_RETRY_ATTEMPTS = 3;
const ITERATION_RETRY_ATTEMPTS = 2;
const ALLOWED_ITEM_KEYS = ["boardId", "savedSearchId", "jobIds", "runDate"];

const HISTORY_EVENT_LIMIT = 25000;
const ALARM_THRESHOLD_FRACTION = 0.7;
const ALARM_THRESHOLD_EVENTS = HISTORY_EVENT_LIMIT * ALARM_THRESHOLD_FRACTION;
const EVENTS_PER_TASK = 5;
const EVENTS_PER_PASS = 2;
const EVENTS_PER_ITERATION_START_AND_END = 2;
const EVENTS_PER_MAP_OR_PARALLEL = 2;
const EVENTS_PER_BRANCH = 2;
const EVENTS_PER_OTHER_STATE = 2;
const BETA_BOARDS_PER_PROVIDER = 100;
const BETA_EMBEDDING_BATCHES = 40;
const BETA_SAVED_SEARCHES = 3000;
const MIN_SEARCH_RETRY_INTERVAL_SECONDS = 60;
const THROTTLE_ERRORS = [
  "Lambda.ServiceException",
  "Lambda.TooManyRequestsException",
];
const MIN_THROTTLE_INTERVAL_SECONDS = 10;
const MIN_THROTTLE_ATTEMPTS = 5;
const CATCH_ALL_ERROR = "States.ALL";
const MAX_THROTTLE_ATTEMPTS = 10;
const CONCURRENCY_LIMITED_TASKS: [WorkflowFunction, number][] = [
  ["IngestBoard", PROVIDERS.length],
  ["EmbedJobs", 1],
  ["RunScheduledSearch", 1],
];

const EXPECTED_STAGES = [
  "PrepareDailyRun",
  "Parallel",
  "EvaluateIngestion",
  "ExtractJobInsights",
  "ListEmbeddingBatches",
  "Map:EmbedJobs",
  "Map:RunScheduledSearch",
  "ReconcileNotifications",
  "SummariseDailyRun",
];

function mapFunctionOf(state: AslState): WorkflowFunction | null {
  const [first] = tasksIn(iteratorOf(state));
  return first ? functionOf(first.state) : null;
}

function stageKind(entry: NamedState): string | null {
  const { state } = entry;
  if (state.Type === "Task") return functionOf(state);
  if (state.Type === "Parallel") return "Parallel";
  if (state.Type === "Map") return `Map:${mapFunctionOf(state)}`;
  return null;
}

function stages(definition: AslMachine): NamedState[] {
  return mainPath(definition).filter((entry) => stageKind(entry) !== null);
}

function stageByKind(definition: AslMachine, kind: string): NamedState {
  const found = stages(definition).find((entry) => stageKind(entry) === kind);
  if (!found) throw new Error(`No stage ${kind}`);
  return found;
}

function ingestMaps(definition: AslMachine): NamedState[] {
  return mapStates(definition).filter(
    ({ state }) => mapFunctionOf(state) === "IngestBoard",
  );
}

function isConcurrencyLimited(state: AslState): boolean {
  return CONCURRENCY_LIMITED_TASKS.some(
    ([workflowFunction]) => functionOf(state) === workflowFunction,
  );
}

function genericRetriers(state: AslState): AslRetrier[] {
  return (state.Retry ?? []).filter(({ ErrorEquals }) =>
    ErrorEquals.includes(CATCH_ALL_ERROR),
  );
}

function stateLeadsToNormalEnd(machine: AslMachine, from: string): boolean {
  return reachesWithoutFailing(machine, from, endStateNames(machine));
}

function eventsOfState(state: AslState): number {
  if (state.Type === "Task") return EVENTS_PER_TASK;
  if (state.Type === "Pass") return EVENTS_PER_PASS;
  return EVENTS_PER_OTHER_STATE;
}

function eventsPerIteration(iterator: AslMachine): number {
  let events = EVENTS_PER_ITERATION_START_AND_END;
  for (const { state } of mainPath(iterator)) {
    events += eventsOfState(state);
  }
  return events;
}

function fixedEvents(machine: AslMachine): number {
  let events = 0;
  for (const { state } of namedStates(machine)) {
    if (state.Type === "Map") {
      events += EVENTS_PER_MAP_OR_PARALLEL;
    } else if (state.Type === "Parallel") {
      events += EVENTS_PER_MAP_OR_PARALLEL;
      for (const branch of state.Branches ?? []) {
        events += EVENTS_PER_BRANCH + fixedEvents(branch);
      }
    } else {
      events += eventsOfState(state);
    }
  }
  return events;
}

function iterationsFor(workflowFunction: WorkflowFunction | null): number {
  if (workflowFunction === "IngestBoard") return BETA_BOARDS_PER_PROVIDER;
  if (workflowFunction === "EmbedJobs") return BETA_EMBEDDING_BATCHES;
  if (workflowFunction === "RunScheduledSearch") return BETA_SAVED_SEARCHES;
  throw new Error("Unexpected Map iterator");
}

function worstCaseHistoryEvents(
  definition: AslMachine,
  stageFunctions: WorkflowFunction[] = [
    "IngestBoard",
    "EmbedJobs",
    "RunScheduledSearch",
  ],
): number {
  let events = fixedEvents(definition);
  for (const { state } of mapStates(definition)) {
    const workflowFunction = mapFunctionOf(state);
    if (!workflowFunction || !stageFunctions.includes(workflowFunction)) {
      continue;
    }
    events +=
      iterationsFor(workflowFunction) * eventsPerIteration(iteratorOf(state));
  }
  return events;
}

describe("daily workflow definition", () => {
  it("is valid Amazon States Language once the Lambda placeholders are substituted", () => {
    const result = validateStateMachine(
      JSON.parse(substitutedDefinitionText()),
    );

    expect(result.isValid, result.errorsText("\n")).toBe(true);
  });

  it("uses each of the nine Lambda function placeholders and no other placeholder", () => {
    const text = readDefinitionText();

    for (const workflowFunction of WORKFLOW_FUNCTIONS) {
      expect(text).toContain(placeholderFor(workflowFunction));
    }
    expect(substitutedDefinitionText()).not.toContain("${");
  });

  it("runs prepare, ingest, evaluate, extract insights, embed, match, reconcile and summarise in that order and ends at summarise", () => {
    const definition = loadDefinition();

    const path = stages(definition);

    expect(path.map(stageKind)).toEqual(EXPECTED_STAGES);
    expect(path[path.length - 1].state.End).toBe(true);
  });

  it("ingests each provider in its own branch over that provider's board IDs, four at a time", () => {
    const definition = loadDefinition();
    const { state: parallel } = stageByKind(definition, "Parallel");

    const branches = parallel.Branches ?? [];

    expect(branches).toHaveLength(PROVIDERS.length);
    branches.forEach((branch, index) => {
      const maps = mapStates(branch);
      expect(maps).toHaveLength(1);
      expect(maps[0].state.ItemsPath).toContain(
        `boardIdsByProvider.${PROVIDERS[index]}`,
      );
      expect(maps[0].state.MaxConcurrency).toBe(INGEST_MAX_CONCURRENCY);
      expect(mapFunctionOf(maps[0].state)).toBe("IngestBoard");
    });
  });

  it("embeds batches one at a time and matches saved searches ten at a time", () => {
    const definition = loadDefinition();

    const embed = stageByKind(definition, "Map:EmbedJobs").state;
    const match = stageByKind(definition, "Map:RunScheduledSearch").state;

    expect(embed.ItemsPath).toContain("batches");
    expect(embed.MaxConcurrency).toBe(EMBED_MAX_CONCURRENCY);
    expect(match.ItemsPath).toContain("savedSearchIds");
    expect(match.MaxConcurrency).toBe(MATCH_MAX_CONCURRENCY);
  });

  it("gives each iteration only IDs and the run date as its payload", () => {
    const definition = loadDefinition();
    const ingestPayloads = ingestMaps(definition).map(({ state }) =>
      payloadKeys(itemPayloadOf(state)),
    );

    const embed = stageByKind(definition, "Map:EmbedJobs").state;
    const match = stageByKind(definition, "Map:RunScheduledSearch").state;

    expect(ingestPayloads).toEqual([
      ["boardId", "runDate"],
      ["boardId", "runDate"],
      ["boardId", "runDate"],
    ]);
    expect(payloadKeys(itemPayloadOf(embed))).toEqual(["jobIds"]);
    expect(payloadKeys(itemPayloadOf(match))).toEqual([
      "runDate",
      "savedSearchId",
    ]);
    for (const { state } of mapStates(definition)) {
      for (const key of payloadKeys(itemPayloadOf(state))) {
        expect(ALLOWED_ITEM_KEYS).toContain(key);
      }
    }
  });

  it("extracts job insights in one bounded call that keeps the state as it was", () => {
    const definition = loadDefinition();

    const { state } = stageByKind(definition, "ExtractJobInsights");

    expect(state.ResultPath).toBeNull();
    expect(state.Parameters?.Payload).toEqual({});
    expect(state.Catch?.every(({ ResultPath }) => ResultPath === null)).toBe(
      true,
    );
    expect(state.TimeoutSeconds).toBeLessThanOrEqual(
      LAMBDA_MAX_TIMEOUT_SECONDS,
    );
  });

  it("does not collect the results of the saved search iterations in the state", () => {
    const definition = loadDefinition();

    const match = stageByKind(definition, "Map:RunScheduledSearch").state;

    expect(match.ResultPath).toBeNull();
  });

  it("retries every iteration task twice with jittered exponential backoff and catches every failure so the other items go on", () => {
    const definition = loadDefinition();

    for (const { state: map } of mapStates(definition)) {
      const iterator = iteratorOf(map);
      const iterationTasks = namedStates(iterator).filter(
        ({ state }) => state.Type === "Task",
      );
      expect(iterationTasks).toHaveLength(1);
      for (const { state: task } of iterationTasks) {
        expect(task.Retry?.length).toBeGreaterThan(0);
        expect(genericRetriers(task)).toHaveLength(1);
        for (const retrier of task.Retry ?? []) {
          expect(retrier.JitterStrategy).toBe("FULL");
          expect(retrier.BackoffRate).toBeGreaterThanOrEqual(MIN_BACKOFF_RATE);
        }
        for (const retrier of genericRetriers(task)) {
          expect(retrier.MaxAttempts).toBe(ITERATION_RETRY_ATTEMPTS);
        }
        const catcher = task.Catch?.find(({ ErrorEquals }) =>
          ErrorEquals.includes("States.ALL"),
        );
        if (!catcher) throw new Error("Iteration task has no States.ALL catch");
        expect(iterator.States[catcher.Next]?.Type).not.toBe("Fail");
        expect(stateLeadsToNormalEnd(iterator, catcher.Next)).toBe(true);
      }
    }
  });

  it("turns a failed board iteration into a failed outcome with zero counts", () => {
    const definition = loadDefinition();

    for (const { state: map } of ingestMaps(definition)) {
      const iterator = iteratorOf(map);
      const [{ state: task }] = tasksIn(iterator);
      const catcher = task.Catch?.find(({ ErrorEquals }) =>
        ErrorEquals.includes("States.ALL"),
      );
      if (!catcher) throw new Error("Ingest task has no States.ALL catch");
      const handler = iterator.States[catcher.Next];

      expect(handler.Type).toBe("Pass");
      expect(handler.Parameters).toMatchObject({
        "boardId.$": expect.stringContaining("boardId"),
        outcome: "failed",
        jobsUpserted: 0,
        jobsClosed: 0,
        jobsFiltered: 0,
        jobsDeleted: 0,
      });
    }
  });

  it("continues past a failure of every stage task and the embed stage, and stops only for prepare and summarise", () => {
    const definition = loadDefinition();
    const path = mainPath(definition);
    const continuing = stages(definition).filter((entry) => {
      const kind = stageKind(entry);
      return (
        kind === "EvaluateIngestion" ||
        kind === "ExtractJobInsights" ||
        kind === "ListEmbeddingBatches" ||
        kind === "Map:EmbedJobs" ||
        kind === "ReconcileNotifications"
      );
    });
    const pathNames = path.map(({ name }) => name);

    expect(continuing).toHaveLength(5);
    for (const { name, state } of continuing) {
      const catcher = state.Catch?.find(({ ErrorEquals }) =>
        ErrorEquals.includes("States.ALL"),
      );
      if (!catcher) throw new Error(`${name} has no States.ALL catch`);
      const laterStages = pathNames.slice(pathNames.indexOf(name) + 1);
      expect(definition.States[catcher.Next].Type).not.toBe("Fail");
      expect(reachesWithoutFailing(definition, catcher.Next, laterStages)).toBe(
        true,
      );
    }
  });

  it("sends a prepare or summarise failure to a Fail state so the execution fails and alarms", () => {
    const definition = loadDefinition();

    const prepare = stageByKind(definition, "PrepareDailyRun").state;
    const summarise = stageByKind(definition, "SummariseDailyRun").state;

    for (const catcher of prepare.Catch ?? []) {
      expect(definition.States[catcher.Next].Type).toBe("Fail");
    }
    expect(summarise.Catch?.length).toBeGreaterThan(0);
    for (const catcher of summarise.Catch ?? []) {
      expect(definition.States[catcher.Next].Type).toBe("Fail");
    }
  });

  it("gives every task a timeout and a bounded retry with jittered exponential backoff, and the execution a four hour limit", () => {
    const definition = loadDefinition();

    const tasks = tasksIn(definition);

    expect(definition.TimeoutSeconds).toBe(OVERALL_TIMEOUT_SECONDS);
    const usedFunctions = new Set(tasks.map(({ state }) => functionOf(state)));
    expect([...usedFunctions].sort()).toEqual([...WORKFLOW_FUNCTIONS].sort());
    for (const { state } of tasks) {
      expect(state.TimeoutSeconds).toBeGreaterThan(0);
      expect(state.Retry?.length).toBeGreaterThan(0);
      for (const retrier of state.Retry ?? []) {
        expect(retrier.JitterStrategy).toBe("FULL");
        expect(retrier.BackoffRate).toBeGreaterThanOrEqual(MIN_BACKOFF_RATE);
        expect(retrier.MaxAttempts).toBeGreaterThanOrEqual(1);
      }
      expect(genericRetriers(state)).toHaveLength(1);
      for (const retrier of genericRetriers(state)) {
        expect(retrier.MaxAttempts).toBeLessThanOrEqual(MAX_RETRY_ATTEMPTS);
      }
    }
  });

  it("does not mention the board IDs or ingestion results after embedding starts, nor the batches once matching starts", () => {
    const definition = loadDefinition();
    const { name: listName } = stageByKind(definition, "ListEmbeddingBatches");
    const { name: matchName } = stageByKind(
      definition,
      "Map:RunScheduledSearch",
    );

    const afterIngestion = JSON.stringify(reachableFrom(definition, listName));
    const afterEmbedding = JSON.stringify(reachableFrom(definition, matchName));

    expect(afterIngestion).not.toContain("boardIdsByProvider");
    expect(afterIngestion).not.toContain("jobsUpserted");
    expect(afterEmbedding).not.toContain("batches");
  });

  it("stays within the 25,000 event history limit at the expected beta volume", () => {
    const definition = loadDefinition();

    const events = worstCaseHistoryEvents(definition);

    expect(
      events,
      `${events} events against a limit of ${HISTORY_EVENT_LIMIT} and an alarm at ${ALARM_THRESHOLD_EVENTS}`,
    ).toBeLessThanOrEqual(HISTORY_EVENT_LIMIT);
  });

  it("estimates history for at least as many boards per provider as the catalogue seeds", () => {
    const boardsPerProvider = new Map<string, number>();
    for (const employer of parseSeedData(seedData)) {
      for (const board of employer.boards) {
        if (board.disabledReason) continue;
        boardsPerProvider.set(
          board.provider,
          (boardsPerProvider.get(board.provider) ?? 0) + 1,
        );
      }
    }

    for (const [provider, count] of boardsPerProvider) {
      expect(count, provider).toBeLessThanOrEqual(BETA_BOARDS_PER_PROVIDER);
    }
  });

  it("keeps the ingest and embed stages alone below the history alarm threshold", () => {
    const definition = loadDefinition();

    const events = worstCaseHistoryEvents(definition, [
      "IngestBoard",
      "EmbedJobs",
    ]);

    expect(events).toBeLessThan(ALARM_THRESHOLD_EVENTS);
  });

  it.each(["EmbedJobs", "RunScheduledSearch"] as const)(
    "returns an empty object from every %s iteration, including a failed one",
    (workflowFunction) => {
      const definition = loadDefinition();
      const maps = mapStates(definition).filter(
        ({ state }) => mapFunctionOf(state) === workflowFunction,
      );

      expect(maps).toHaveLength(1);
      for (const { state: map } of maps) {
        const iterator = iteratorOf(map);
        const [{ state: task }] = tasksIn(iterator);
        const catcher = task.Catch?.find(({ ErrorEquals }) =>
          ErrorEquals.includes("States.ALL"),
        );
        if (!catcher) throw new Error("Iteration task has no States.ALL catch");
        const handler = iterator.States[catcher.Next];

        expect(task.OutputPath).toBeNull();
        expect(handler.Type).toBe("Pass");
        expect(handler.Parameters).toEqual({});
      }
    },
  );

  it("waits at least as long as the run lease before retrying a saved search", () => {
    const definition = loadDefinition();
    const [searchTask] = tasksIn(definition).filter(
      ({ state }) => functionOf(state) === "RunScheduledSearch",
    );

    expect(genericRetriers(searchTask.state)).toHaveLength(1);
    for (const retrier of genericRetriers(searchTask.state)) {
      expect(retrier.IntervalSeconds).toBeGreaterThanOrEqual(
        MIN_SEARCH_RETRY_INTERVAL_SECONDS,
      );
    }
  });

  it.each(CONCURRENCY_LIMITED_TASKS)(
    "retries a throttled or unavailable %s invoke first, for longer and with more attempts than a generic failure (%i tasks)",
    (workflowFunction, expectedTasks) => {
      const definition = loadDefinition();
      const tasks = tasksIn(definition).filter(
        ({ state }) => functionOf(state) === workflowFunction,
      );

      expect(tasks).toHaveLength(expectedTasks);
      for (const { name, state } of tasks) {
        const [first, ...rest] = state.Retry ?? [];
        expect(first, `${name} has no retrier`).toBeDefined();
        expect([...first.ErrorEquals].sort()).toEqual(THROTTLE_ERRORS);
        expect(first.IntervalSeconds).toBeGreaterThanOrEqual(
          MIN_THROTTLE_INTERVAL_SECONDS,
        );
        expect(first.BackoffRate).toBeGreaterThanOrEqual(MIN_BACKOFF_RATE);
        expect(first.MaxAttempts).toBeGreaterThanOrEqual(MIN_THROTTLE_ATTEMPTS);
        expect(first.MaxAttempts).toBeLessThanOrEqual(MAX_THROTTLE_ATTEMPTS);
        expect(first.JitterStrategy).toBe("FULL");
        expect(rest.map(({ ErrorEquals }) => ErrorEquals)).toEqual([
          [CATCH_ALL_ERROR],
        ]);
      }
    },
  );

  it("leaves the retry of every other task as a single generic retrier", () => {
    const definition = loadDefinition();

    const others = tasksIn(definition).filter(
      ({ state }) => !isConcurrencyLimited(state),
    );

    expect(others.length).toBeGreaterThan(0);
    for (const { state } of others) {
      expect(state.Retry).toHaveLength(1);
      expect(state.Retry?.[0].ErrorEquals).toEqual([CATCH_ALL_ERROR]);
    }
  });
});
