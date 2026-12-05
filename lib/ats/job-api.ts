import { type EmployerBoard } from "@/db/employer-schema";
import { type NormalisedJob } from "./job-schema";

export interface JobApi {
  fetchBoard(board: EmployerBoard): Promise<BoardSnapshot>;
}

export interface BoardSnapshot {
  complete: boolean;
  jobs: NormalisedJob[];
}
