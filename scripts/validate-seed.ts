import { boardAdapters } from "../lib/ats/board-adapters";
import seedData from "../lib/employers/seed-data.json";
import { parseSeedData } from "../lib/employers/seed";
import { validateSeedBoards } from "../lib/employers/validate-seed";

async function main() {
  const boards = await validateSeedBoards(
    parseSeedData(seedData),
    boardAdapters,
  );
  const passed = boards.filter(({ status }) => status === "ok").length;
  const failed = boards.length - passed;

  console.log(JSON.stringify({ passed, failed, boards }, null, 2));
  if (failed > 0 || boards.length === 0) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
