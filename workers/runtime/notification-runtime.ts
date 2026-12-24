import { loadSsmSecrets } from "@/lib/config/load-ssm-secrets";
import {
  NOTIFICATION_WORKER_SECRET_NAMES,
  parseNotificationWorkerConfig,
} from "@/lib/config/parse-worker-config";
import { createEmailSender, type EmailSender } from "@/lib/email/send-email";
import {
  cachedLoader,
  createWorkerDatabase,
  parameterPrefixOf,
  type WorkerDatabase,
  type WorkerRuntimeLoaderOptions,
} from "./worker-runtime";

export type NotificationRuntime = {
  db: WorkerDatabase;
  now: () => Date;
  emailSender: Pick<EmailSender, "deliver">;
  links: { appUrl: string; unsubscribeSecret: string };
};

async function createNotificationRuntime({
  env,
  secretReader,
}: WorkerRuntimeLoaderOptions): Promise<NotificationRuntime> {
  const secrets = await loadSsmSecrets(secretReader, {
    prefix: parameterPrefixOf(env),
    names: NOTIFICATION_WORKER_SECRET_NAMES,
  });
  const config = parseNotificationWorkerConfig(secrets);
  return {
    db: createWorkerDatabase(config.DATABASE_URL),
    now: () => new Date(),
    emailSender: createEmailSender({
      apiKey: config.RESEND_API_KEY,
      from: config.EMAIL_FROM,
    }),
    links: {
      appUrl: config.APP_URL,
      unsubscribeSecret: config.UNSUBSCRIBE_SECRET,
    },
  };
}

export function createNotificationRuntimeLoader(
  options: WorkerRuntimeLoaderOptions,
): () => Promise<NotificationRuntime> {
  return cachedLoader(() => createNotificationRuntime(options));
}
