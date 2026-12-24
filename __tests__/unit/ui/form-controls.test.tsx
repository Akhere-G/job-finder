import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

type ControlProps = {
  id: string;
  invalid?: boolean;
  disabled?: boolean;
};

type ControlCase = {
  name: string;
  role: "textbox" | "combobox" | "checkbox";
  renderControl: (props: ControlProps) => ReactElement;
};

const CONTROLS: ControlCase[] = [
  {
    name: "Input",
    role: "textbox",
    renderControl: ({ id, invalid, disabled }) => (
      <Input id={id} aria-invalid={invalid} disabled={disabled} />
    ),
  },
  {
    name: "Textarea",
    role: "textbox",
    renderControl: ({ id, invalid, disabled }) => (
      <Textarea id={id} aria-invalid={invalid} disabled={disabled} />
    ),
  },
  {
    name: "NativeSelect",
    role: "combobox",
    renderControl: ({ id, invalid, disabled }) => (
      <NativeSelect id={id} aria-invalid={invalid} disabled={disabled}>
        <NativeSelectOption value="remote">Remote</NativeSelectOption>
      </NativeSelect>
    ),
  },
  {
    name: "Checkbox",
    role: "checkbox",
    renderControl: ({ id, invalid, disabled }) => (
      <Checkbox id={id} aria-invalid={invalid} disabled={disabled} />
    ),
  },
];

function renderLabelled(control: ControlCase, props: Omit<ControlProps, "id">) {
  render(
    <>
      <label htmlFor="field">Role</label>
      {control.renderControl({ id: "field", ...props })}
    </>,
  );
  return screen.getByRole(control.role, { name: "Role" });
}

afterEach(() => {
  cleanup();
});

describe.each(CONTROLS)("$name", (control) => {
  it("is named by its label", () => {
    expect(renderLabelled(control, {}).id).toBe("field");
  });

  it("passes aria-invalid through to the control", () => {
    expect(
      renderLabelled(control, { invalid: true }).getAttribute("aria-invalid"),
    ).toBe("true");
  });

  it("keeps the native disabled attribute", () => {
    expect(
      renderLabelled(control, { disabled: true }).hasAttribute("disabled"),
    ).toBe(true);
  });
});
