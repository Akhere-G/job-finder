import { AshbyAdapter } from "./ashby";
import { GreenhouseAdapter } from "./greenhouse";
import type { BoardAdapters } from "./job-api";
import { LeverAdapter } from "./lever";

export const boardAdapters: BoardAdapters = {
  ashby: new AshbyAdapter(),
  greenhouse: new GreenhouseAdapter(),
  lever: new LeverAdapter(),
};
