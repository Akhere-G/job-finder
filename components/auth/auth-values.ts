import type { Resolver } from "react-hook-form";
import { flattenError, z } from "zod";

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

export const AGE_REQUIRED_MESSAGE =
  "Confirm you are 16 or over to create an account.";

export type AuthMode = "sign-up" | "sign-in";

const email = z.email({
  error: (issue) =>
    issue.input === ""
      ? "Enter your email address."
      : "Enter an email address like name@example.com.",
});

const newPassword = z
  .string()
  .min(1, { error: "Enter a password.", abort: true })
  .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
  .max(
    MAX_PASSWORD_LENGTH,
    `Use no more than ${MAX_PASSWORD_LENGTH} characters.`,
  );

const schemas = {
  "sign-up": z.object({
    email,
    password: newPassword,
    isOver16: z.boolean().refine(Boolean, AGE_REQUIRED_MESSAGE),
  }),
  "sign-in": z.object({
    email,
    password: z.string().min(1, "Enter your password."),
    isOver16: z.boolean(),
  }),
};

export type AuthValues = z.infer<(typeof schemas)[AuthMode]>;

const forgotPasswordSchema = z.object({ email });
const resetPasswordSchema = z.object({ newPassword });

export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

function validationErrors<Values extends Record<string, unknown>>(
  error: z.ZodError<Values>,
) {
  const { fieldErrors } = flattenError(error);
  return Object.fromEntries(
    Object.entries(fieldErrors).map(([name, messages]) => [
      name,
      { type: "validation", message: (messages ?? []).join(" ") },
    ]),
  );
}

export function authResolver(mode: AuthMode): Resolver<AuthValues> {
  return (values) => {
    const result = schemas[mode].safeParse(values);
    if (result.success) return { values: result.data, errors: {} };
    return { values: {}, errors: validationErrors(result.error) };
  };
}

export const forgotPasswordResolver: Resolver<ForgotPasswordValues> = (
  values,
) => {
  const result = forgotPasswordSchema.safeParse(values);
  if (result.success) return { values: result.data, errors: {} };
  return { values: {}, errors: validationErrors(result.error) };
};

export const resetPasswordResolver: Resolver<ResetPasswordValues> = (
  values,
) => {
  const result = resetPasswordSchema.safeParse(values);
  if (result.success) return { values: result.data, errors: {} };
  return { values: {}, errors: validationErrors(result.error) };
};
