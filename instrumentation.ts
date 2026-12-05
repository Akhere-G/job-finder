export async function register() {
  try {
    await import("@/lib/config");
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
}
