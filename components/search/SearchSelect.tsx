import type { UseFormRegisterReturn } from "react-hook-form";
import FormField from "@/components/FormField";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

export default function SearchSelect({
  registration,
  label,
  options,
  error,
  required = true,
}: {
  registration: UseFormRegisterReturn;
  label: string;
  options: Record<string, string>;
  error?: string;
  required?: boolean;
}) {
  return (
    <FormField id={registration.name} label={label} error={error}>
      {(props) => (
        <NativeSelect {...registration} {...props} required={required}>
          {Object.entries(options).map(([value, text]) => (
            <NativeSelectOption key={value} value={value}>
              {text}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
    </FormField>
  );
}
