declare module "asl-validator" {
  type AslValidationResult = {
    isValid: boolean;
    errors: { message: string }[];
    errorsText: (separator?: string) => string;
  };

  function validateStateMachine(definition: object): AslValidationResult;

  export = validateStateMachine;
}
