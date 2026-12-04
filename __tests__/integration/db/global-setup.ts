import { endConnection, resetTestDatabase } from "./index";

export default async function rebuildTestDatabase(): Promise<void> {
  try {
    await resetTestDatabase();
  } finally {
    await endConnection();
  }
}
