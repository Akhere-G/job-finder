import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

export const WORKFLOW_FUNCTIONS = [
  "PrepareDailyRun",
  "IngestBoard",
  "EvaluateIngestion",
  "ExtractJobInsights",
  "ListEmbeddingBatches",
  "EmbedJobs",
  "RunScheduledSearch",
  "ReconcileNotifications",
  "SummariseDailyRun",
] as const;

export type WorkflowFunction = (typeof WORKFLOW_FUNCTIONS)[number];

const DEFINITION_PATH = path.join(
  process.cwd(),
  "infrastructure",
  "step-functions",
  "daily-workflow.asl.json",
);

export function placeholderFor(workflowFunction: WorkflowFunction): string {
  return "${" + workflowFunction + "FunctionArn}";
}

export function fakeArnFor(workflowFunction: WorkflowFunction): string {
  return `arn:aws:lambda:eu-west-2:123456789012:function:${workflowFunction}`;
}

export function readDefinitionText(): string {
  return readFileSync(DEFINITION_PATH, "utf8");
}

export function substitutedDefinitionText(): string {
  let text = readDefinitionText();
  for (const workflowFunction of WORKFLOW_FUNCTIONS) {
    text = text
      .split(placeholderFor(workflowFunction))
      .join(fakeArnFor(workflowFunction));
  }
  return text;
}

export type AslRetrier = {
  ErrorEquals: string[];
  IntervalSeconds?: number;
  BackoffRate?: number;
  MaxAttempts?: number;
  JitterStrategy?: string;
};

export type AslCatcher = {
  ErrorEquals: string[];
  Next: string;
  ResultPath?: string | null;
};

export type AslState = {
  Type: string;
  Next?: string;
  End?: boolean;
  TimeoutSeconds?: number;
  MaxConcurrency?: number;
  ItemsPath?: string;
  ItemSelector?: Record<string, unknown>;
  Parameters?: Record<string, unknown>;
  ResultPath?: string | null;
  ResultSelector?: Record<string, unknown>;
  OutputPath?: string | null;
  Retry?: AslRetrier[];
  Catch?: AslCatcher[];
  Branches?: AslMachine[];
  ItemProcessor?: AslMachine;
  Iterator?: AslMachine;
};

export type AslMachine = {
  StartAt: string;
  States: Record<string, AslState>;
  TimeoutSeconds?: number;
};

const retrierSchema = z.object({
  ErrorEquals: z.array(z.string()),
  IntervalSeconds: z.number().optional(),
  BackoffRate: z.number().optional(),
  MaxAttempts: z.number().optional(),
  JitterStrategy: z.string().optional(),
});

const catcherSchema = z.object({
  ErrorEquals: z.array(z.string()),
  Next: z.string(),
  ResultPath: z.string().nullable().optional(),
});

const machineSchema: z.ZodType<AslMachine> = z.lazy(() =>
  z.object({
    StartAt: z.string(),
    States: z.record(z.string(), stateSchema),
    TimeoutSeconds: z.number().optional(),
  }),
);

const stateSchema: z.ZodType<AslState> = z.lazy(() =>
  z.looseObject({
    Type: z.string(),
    Next: z.string().optional(),
    End: z.boolean().optional(),
    TimeoutSeconds: z.number().optional(),
    MaxConcurrency: z.number().optional(),
    ItemsPath: z.string().optional(),
    ItemSelector: z.record(z.string(), z.unknown()).optional(),
    Parameters: z.record(z.string(), z.unknown()).optional(),
    ResultPath: z.string().nullable().optional(),
    ResultSelector: z.record(z.string(), z.unknown()).optional(),
    OutputPath: z.string().nullable().optional(),
    Retry: z.array(retrierSchema).optional(),
    Catch: z.array(catcherSchema).optional(),
    Branches: z.array(machineSchema).optional(),
    ItemProcessor: machineSchema.optional(),
    Iterator: machineSchema.optional(),
  }),
);

export function parseDefinition(text: string): AslMachine {
  return machineSchema.parse(JSON.parse(text));
}

export function loadDefinition(): AslMachine {
  return parseDefinition(substitutedDefinitionText());
}

export type NamedState = { name: string; state: AslState };

export function namedStates(machine: AslMachine): NamedState[] {
  return Object.entries(machine.States).map(([name, state]) => ({
    name,
    state,
  }));
}

export function iteratorOf(state: AslState): AslMachine {
  const iterator = state.ItemProcessor ?? state.Iterator;
  if (!iterator) throw new Error("Map state has no iterator");
  return iterator;
}

export function itemPayloadOf(state: AslState): Record<string, unknown> {
  const payload = state.ItemSelector ?? state.Parameters;
  if (!payload) throw new Error("Map state has no item payload");
  return payload;
}

export function payloadKeys(payload: Record<string, unknown>): string[] {
  return Object.keys(payload)
    .map((key) => key.replace(/\.\$$/, ""))
    .sort();
}

export function functionOf(state: AslState): WorkflowFunction | null {
  const serialised = JSON.stringify(state);
  for (const workflowFunction of WORKFLOW_FUNCTIONS) {
    if (serialised.includes(`"${fakeArnFor(workflowFunction)}"`)) {
      return workflowFunction;
    }
  }
  return null;
}

export function nestedMachines(state: AslState): AslMachine[] {
  if (state.Type === "Parallel") return state.Branches ?? [];
  if (state.Type === "Map") return [iteratorOf(state)];
  return [];
}

export function allStates(machine: AslMachine): NamedState[] {
  const collected: NamedState[] = [];
  for (const entry of namedStates(machine)) {
    collected.push(entry);
    for (const nested of nestedMachines(entry.state)) {
      collected.push(...allStates(nested));
    }
  }
  return collected;
}

export function mapStates(machine: AslMachine): NamedState[] {
  return allStates(machine).filter(({ state }) => state.Type === "Map");
}

export function tasksIn(machine: AslMachine): NamedState[] {
  return allStates(machine).filter(({ state }) => state.Type === "Task");
}

export function mainPath(machine: AslMachine): NamedState[] {
  const path: NamedState[] = [];
  let name: string | undefined = machine.StartAt;
  while (name) {
    const state: AslState | undefined = machine.States[name];
    if (!state) throw new Error(`Unknown state ${name}`);
    path.push({ name, state });
    name = state.Next;
  }
  return path;
}

export function reachesWithoutFailing(
  machine: AslMachine,
  from: string,
  targets: string[],
): boolean {
  let name: string | undefined = from;
  const visited = new Set<string>();
  while (name && !visited.has(name)) {
    if (targets.includes(name)) return true;
    visited.add(name);
    const state: AslState | undefined = machine.States[name];
    if (!state || state.Type === "Fail") return false;
    name = state.Next;
  }
  return false;
}

export function reachableFrom(machine: AslMachine, from: string): NamedState[] {
  const visited = new Set<string>();
  const pending = [from];
  const reached: NamedState[] = [];
  while (pending.length > 0) {
    const name = pending.pop();
    if (!name || visited.has(name)) continue;
    visited.add(name);
    const state = machine.States[name];
    if (!state) throw new Error(`Unknown state ${name}`);
    reached.push({ name, state });
    if (state.Next) pending.push(state.Next);
    for (const catcher of state.Catch ?? []) pending.push(catcher.Next);
  }
  return reached;
}

export function endStateNames(machine: AslMachine): string[] {
  return namedStates(machine)
    .filter(({ state }) => state.End === true || state.Type === "Succeed")
    .map(({ name }) => name);
}
