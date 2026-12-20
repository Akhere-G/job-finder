import { type EmployerBoard } from "@/db/employer-schema";
import { type NormalisedJob } from "./job-schema";

export type BoardReference = Pick<
  EmployerBoard,
  "provider" | "region" | "boardToken"
>;

export interface JobApi {
  fetchBoard(board: BoardReference): Promise<BoardSnapshot>;
}

export type BoardAdapters = Record<BoardReference["provider"], JobApi>;

export interface BoardSnapshot {
  complete: boolean;
  jobs: NormalisedJob[];
}
